// The frames pipeline (Level 11, docs/ENGINE.md section 21, ADR 0027): S3 event
// notifications, an SNS fan-out to SQS queues, a Lambda function writing to DynamoDB,
// retries, and a CloudWatch alarm on a queue's depth.
//
// AWS documentation these tests are based on:
// - S3 sends event notifications to SNS topics, SQS queues or Lambda functions, one
//   destination per notification:
//   https://docs.aws.amazon.com/AmazonS3/latest/userguide/notification-how-to-event-types-and-destinations.html
// - Notifications for the same event type can't have overlapping filters:
//   https://docs.aws.amazon.com/AmazonS3/latest/userguide/notification-how-to-filtering.html
// - Asynchronous invocation (S3, SNS): Lambda retries function errors twice, then
//   discards the event; throttled events wait for up to 6 hours:
//   https://docs.aws.amazon.com/lambda/latest/dg/invocation-retries.html
//   https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-error-handling.html
// - SQS keeps a message for 4 days by default (up to 14); a message that isn't deleted
//   becomes visible again:
//   https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-messages.html
// - Lambda polls an SQS queue with the function's execution role:
//   https://docs.aws.amazon.com/lambda/latest/dg/with-sqs.html
// - A CloudWatch alarm goes into ALARM when its metric breaches the threshold, and can
//   publish to an SNS topic:
//   https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/AlarmThatSendsEmail.html

import { describe, expect, it } from 'vitest'
import {
  evaluatePredicate,
  scoreScene,
  simulatePipeline,
  validateScene,
  type CloudWatchAlarm,
  type FlowResult,
  type IamRole,
  type LambdaFunction,
  type NightSchedule,
  type S3Bucket,
  type Scene,
  type SnsTopic,
} from '../../src/engine'

const delivered: FlowResult = { outcome: 'delivered', trace: [] }
const stopped: FlowResult = { outcome: 'blocked', trace: [] }

const previewRole = (statements: IamRole['statements']): IamRole => ({
  kind: 'iam-role',
  id: 'preview-role',
  name: 'preview-role',
  statements,
})
// A fresh role for every scene: tests change its statements.
const fullRole = () =>
  previewRole([
    { effect: 'allow', actions: ['sqs:Receive'], resource: 'previews' },
    { effect: 'allow', actions: ['s3:Read'], resource: 'frames' },
    { effect: 'allow', actions: ['dynamodb:Write'], resource: 'table' },
  ])

/**
 * The studio's pipeline, as solved by default: bucket → topic → previews and audit
 * queues, the function polling the previews queue and writing to the table.
 */
function pipelineScene(
  change: (parts: {
    bucket: S3Bucket
    topic: SnsTopic
    fn: LambdaFunction
    scene: Scene
  }) => void = () => {},
): Scene {
  const bucket: S3Bucket = {
    kind: 's3-bucket',
    id: 'frames',
    name: 'studio-frames',
    blockPublicAccess: true,
    policy: [],
    dataClass: 'sensitive',
    encryption: { kind: 'sse-s3' },
    notifications: [{ destinationId: 'topic' }],
  }
  const topic: SnsTopic = {
    kind: 'sns-topic',
    id: 'topic',
    name: 'frame-approved',
    subscriptionIds: ['previews', 'audit'],
  }
  const fn: LambdaFunction = {
    kind: 'lambda-function',
    id: 'make-preview',
    name: 'make-preview',
    roleId: 'preview-role',
    triggerQueueId: 'previews',
    tableId: 'table',
    concurrency: 4,
  }
  const scene: Scene = {
    vpc: { cidr: '10.0.0.0/16' },
    subnets: [],
    routeTables: [],
    networkAcls: [],
    securityGroups: [],
    resources: [
      bucket,
      topic,
      { kind: 'sqs-queue', id: 'previews', name: 'previews-queue' },
      { kind: 'sqs-queue', id: 'audit', name: 'audit-queue' },
      fn,
      { kind: 'dynamodb-table', id: 'table', name: 'frame-previews' },
      fullRole(),
      {
        kind: 'sns-topic',
        id: 'night-shift',
        name: 'night-shift',
        subscriptionIds: [],
        subscribedPeople: ['the night shift'],
      },
    ],
  }
  change({ bucket, topic, fn, scene })
  return scene
}

/** Twelve frames at minute 2, the function failing from minute 2 to minute 8. */
const night: NightSchedule = {
  ticks: 20,
  uploads: [{ atTick: 2, count: 12, label: 'scene 4' }],
  failures: [
    {
      functionId: 'make-preview',
      fromTick: 2,
      toTick: 8,
      reason: 'the preview renderer it calls is down',
    },
  ],
}
const calm: NightSchedule = {
  ticks: 6,
  uploads: [{ atTick: 0, count: 3, label: 'scene 3' }],
  failures: [],
}
const uploadsFor = (schedule: NightSchedule, journey = delivered) =>
  Array.from({ length: schedule.uploads.reduce((sum, each) => sum + each.count, 0) }, () => journey)
const fly = (scene: Scene, schedule: NightSchedule, journey = delivered) =>
  simulatePipeline(scene, 'frames', schedule, uploadsFor(schedule, journey))
const holds = (scene: Scene, record: ReturnType<typeof fly>, predicate: object) =>
  evaluatePredicate(scene, [], predicate as never, null, record)

describe('the fan-out: one event, two queues', () => {
  it('numbers frames within their scene across batches', () => {
    const record = fly(pipelineScene(), {
      ticks: 4,
      uploads: [
        { atTick: 0, count: 2, label: 'scene 4' },
        { atTick: 1, count: 2, label: 'scene 4' },
      ],
      failures: [],
    })
    expect(record.frames.map((frame) => frame.label)).toEqual([
      'scene 4, frame 1',
      'scene 4, frame 2',
      'scene 4, frame 3',
      'scene 4, frame 4',
    ])
  })

  it('records every frame and keeps one audit message for each', () => {
    const scene = pipelineScene()
    const record = fly(scene, calm)
    expect(record.frames.map((frame) => frame.recordedAt.table)).toEqual([0, 0, 0])
    expect(record.frames.every((frame) => frame.waitingIn.includes('audit'))).toBe(true)
    expect(holds(scene, record, { kind: 'pipeline-frames-recorded', tableId: 'table' })).toBe(true)
    expect(holds(scene, record, { kind: 'pipeline-frames-kept', queueId: 'audit' })).toBe(true)
    expect(holds(scene, record, { kind: 'pipeline-none-lost' })).toBe(true)
    const trace = record.frames[0]?.trace ?? []
    expect(trace.map((step) => step.check)).toEqual([
      'notification',
      'subscription',
      'queue',
      'subscription',
      'queue',
      'iam',
      'iam',
      'iam',
      'delivery',
      'queue',
    ])
    expect(trace[0]?.explanation).toContain('sent an event to the SNS topic "frame-approved"')
    expect(trace.at(-1)?.explanation).toContain('Nothing in the sky receives from this queue')
  })

  it('tells nobody when the bucket has no event notification', () => {
    const scene = pipelineScene(({ bucket }) => delete bucket.notifications)
    const record = fly(scene, calm)
    expect(record.frames[0]?.trace).toHaveLength(1)
    expect(record.frames[0]?.trace[0]?.result).toBe('fail')
    expect(record.frames[0]?.trace[0]?.explanation).toContain('nothing hears about it')
    expect(holds(scene, record, { kind: 'pipeline-frames-recorded', tableId: 'table' })).toBe(false)
  })

  it('delivers to nobody when the topic has no subscribers', () => {
    const scene = pipelineScene(({ topic }) => (topic.subscriptionIds = []))
    const step = fly(scene, calm).frames[0]?.trace[1]
    expect(step?.check).toBe('subscription')
    expect(step?.result).toBe('fail')
    expect(step?.explanation).toContain('delivered to nobody')
  })

  it('refuses a second notification on the bucket: S3 does not allow them to overlap', () => {
    const scene = pipelineScene(({ bucket }) =>
      bucket.notifications?.push({ destinationId: 'audit' }),
    )
    const problems = validateScene(scene)
    expect(problems.some((problem) => problem.severity === 'misconfiguration')).toBe(true)
    expect(problems.map((problem) => problem.message).join(' ')).toContain('let it fan out')
  })

  it('sends nothing for a frame whose upload never reached the bucket', () => {
    const scene = pipelineScene()
    const record = fly(scene, calm, stopped)
    expect(record.frames.every((frame) => !frame.uploaded && frame.trace.length === 0)).toBe(true)
    expect(holds(scene, record, { kind: 'pipeline-frames-uploaded' })).toBe(false)
    expect(holds(scene, record, { kind: 'pipeline-none-lost' })).toBe(false)
  })
})

describe('when the function fails', () => {
  it('loses directly invoked events: tried at once, after a minute and after two more, then discarded', () => {
    const scene = pipelineScene(({ topic, fn }) => {
      topic.subscriptionIds = ['make-preview', 'audit']
      delete fn.triggerQueueId
      // Room to run all twelve at once, so none waits behind another.
      fn.concurrency = 20
    })
    const record = fly(scene, night)
    // Every frame arrives at minute 2; the function fails until minute 8. Attempts at
    // minutes 2, 3 and 5 all fail, so each event is discarded at minute 5.
    expect(record.frames.every((frame) => frame.lostBy.includes('make-preview'))).toBe(true)
    expect(record.frames.every((frame) => frame.lostAt['make-preview'] === 5)).toBe(true)
    expect(record.ticks[5]?.discarded).toBe(12)
    const trace = record.frames[0]?.trace ?? []
    expect(trace.filter((step) => step.ruleRef?.startsWith('function error'))).toHaveLength(3)
    // The discard, then the audit queue's copy waiting, then the frame's verdict: lost.
    expect(trace.at(-3)?.ruleRef).toBe('discarded after 2 retries')
    expect(trace.at(-1)?.ruleRef).toBe('frame lost')
    expect(record.frames.every((frame) => frame.lost)).toBe(true)
    expect(holds(scene, record, { kind: 'pipeline-none-lost' })).toBe(false)
    expect(holds(scene, record, { kind: 'pipeline-frames-recorded', tableId: 'table' })).toBe(false)
  })

  it('does not count a frame lost when a queued copy of its event makes the record', () => {
    // A function subscribed to the topic directly and through its queue: the direct copies
    // are discarded while it fails, but the queue keeps the other copy, and every frame
    // gets its record. In AWS those frames aren't lost (Simon, 1 December 2026).
    const scene = pipelineScene(({ topic }) => {
      topic.subscriptionIds = ['make-preview', 'previews', 'audit']
    })
    const record = fly(scene, night)
    expect(record.frames.some((frame) => frame.lostBy.includes('make-preview'))).toBe(true)
    expect(record.frames.every((frame) => !frame.lost)).toBe(true)
    expect(holds(scene, record, { kind: 'pipeline-none-lost' })).toBe(true)
    expect(holds(scene, record, { kind: 'pipeline-frames-recorded', tableId: 'table' })).toBe(true)
    const discarded = record.frames.find((frame) => frame.lostBy.length > 0)
    expect(discarded?.trace.at(-1)?.ruleRef).toBe('a second copy made the record')
    expect(discarded?.trace.at(-1)?.explanation).toContain('gets every event twice')
  })

  it('keeps an event whose retries outlast the failure', () => {
    const scene = pipelineScene(({ topic, fn }) => {
      topic.subscriptionIds = ['make-preview']
      delete fn.triggerQueueId
    })
    const record = fly(scene, {
      ticks: 10,
      uploads: [{ atTick: 4, count: 1, label: 'scene 4' }],
      failures: [{ functionId: 'make-preview', fromTick: 0, toTick: 6 }],
    })
    // Tried at 4 and 5 (failing), then at 7, after the failure: the record is written.
    expect(record.frames[0]?.recordedAt.table).toBe(7)
    expect(record.frames[0]?.lostBy).toEqual([])
  })

  it('keeps every message in the queue, which fills while the function fails and drains after', () => {
    const scene = pipelineScene()
    const record = fly(scene, night)
    expect(holds(scene, record, { kind: 'pipeline-none-lost' })).toBe(true)
    expect(holds(scene, record, { kind: 'pipeline-frames-recorded', tableId: 'table' })).toBe(true)
    const depth = record.ticks.map((tick) => tick.depths.previews)
    expect(depth.slice(0, 8)).toEqual([0, 0, 12, 12, 12, 12, 12, 12])
    // Four a minute from minute 8 (the function's concurrency).
    expect(depth.slice(8, 12)).toEqual([8, 4, 0, 0])
    expect(record.frames.map((frame) => frame.recordedAt.table)).toEqual([
      8, 8, 8, 8, 9, 9, 9, 9, 10, 10, 10, 10,
    ])
    const trace = record.frames[0]?.trace ?? []
    expect(trace.some((step) => step.ruleRef === 'back in the queue')).toBe(true)
    expect(trace.find((step) => step.ruleRef?.startsWith('received again'))?.explanation).toContain(
      'after 6 failed tries',
    )
    // The failed minute is told once, not once a minute.
    expect(trace.filter((step) => step.ruleRef?.startsWith('function error'))).toHaveLength(1)
  })

  it('does not lose throttled events: they wait for the function', () => {
    const scene = pipelineScene(({ topic, fn }) => {
      topic.subscriptionIds = ['make-preview']
      delete fn.triggerQueueId
    })
    const record = fly(scene, {
      ticks: 6,
      uploads: [{ atTick: 0, count: 8, label: 'scene 4' }],
      failures: [],
    })
    expect(record.frames.map((frame) => frame.recordedAt.table)).toEqual([0, 0, 0, 0, 1, 1, 1, 1])
    expect(
      record.frames[7]?.trace.some((step) => step.ruleRef === 'throttled (concurrency 4)'),
    ).toBe(true)
  })
})

describe("the function's execution role", () => {
  it('leaves the messages waiting when it may not receive from the queue', () => {
    const scene = pipelineScene(({ scene }) => {
      const role = scene.resources.find((each) => each.id === 'preview-role') as IamRole
      role.statements = role.statements.filter((each) => !each.actions.includes('sqs:Receive'))
    })
    const record = fly(scene, calm)
    expect(record.frames.every((frame) => frame.waitingIn.includes('previews'))).toBe(true)
    expect(holds(scene, record, { kind: 'pipeline-none-lost' })).toBe(true)
    const last = record.frames[0]?.trace.find(
      (step) => step.at.kind === 'resource' && step.at.id === 'previews' && step.check === 'iam',
    )
    expect(last?.result).toBe('fail')
    expect(last?.explanation).toContain("can't receive the messages")
  })

  it('fails the run when it may not read the frame, or write the record', () => {
    for (const missing of ['s3:Read', 'dynamodb:Write'] as const) {
      const scene = pipelineScene(({ scene }) => {
        const role = scene.resources.find((each) => each.id === 'preview-role') as IamRole
        role.statements = role.statements.filter((each) => !each.actions.includes(missing))
      })
      const record = fly(scene, calm)
      expect(record.frames.every((frame) => frame.recordedAt.table === undefined)).toBe(true)
      const failed = record.frames[0]?.trace.find((step) => step.result === 'fail')
      expect(failed?.check).toBe('iam')
      expect(failed?.explanation).toContain(missing)
    }
  })

  it('counts the three permissions the night used, and flags one it never used', () => {
    const extra = pipelineScene(({ scene }) => {
      const role = scene.resources.find((each) => each.id === 'preview-role') as IamRole
      role.statements.push({ effect: 'allow', actions: ['s3:Write'], resource: 'frames' })
    })
    const record = fly(extra, calm)
    const findings = scoreScene(extra, [], [], { pipelineMatches: record.matches })
    expect(findings.map((finding) => finding.message)).toEqual([
      'Role "preview-role" allows s3:Write on "studio-frames", which the application never uses.',
    ])
    const solved = pipelineScene()
    expect(scoreScene(solved, [], [], { pipelineMatches: fly(solved, calm).matches })).toEqual([])
  })
})

describe('the backlog alarm', () => {
  const withAlarm = (alarm: Partial<CloudWatchAlarm>) =>
    pipelineScene(({ scene }) =>
      scene.resources.push({
        kind: 'cloudwatch-alarm',
        id: 'alarm',
        name: 'previews-backlog',
        queueId: 'previews',
        threshold: 5,
        topicId: 'night-shift',
        ...alarm,
      }),
    )
  const warned = (scene: Scene, queueId = 'previews') =>
    holds(scene, fly(scene, night), { kind: 'alarm-warned-of-backlog', queueId })

  it('rings once when the previews queue backs up, and tells the night shift', () => {
    const scene = withAlarm({})
    const record = fly(scene, night)
    expect(record.ticks.filter((tick) => tick.rang.length > 0).map((tick) => tick.tick)).toEqual([
      2,
    ])
    // Eight still waiting at minute 8 (at or above 5): ALARM; four at minute 9: OK again.
    expect(record.ticks[8]?.alarms.alarm).toBe('ALARM')
    expect(record.ticks[9]?.alarms.alarm).toBe('OK')
    expect(warned(scene)).toBe(true)
  })

  it('does not count an alarm that tells nobody, or one that never rings', () => {
    expect(warned(withAlarm({ topicId: null }))).toBe(false)
    expect(warned(withAlarm({ threshold: 50 }))).toBe(false)
  })

  it('does not count an alarm on the audit queue, which fills all night by design', () => {
    const scene = withAlarm({ queueId: 'audit', threshold: 1 })
    expect(warned(scene, 'previews')).toBe(false)
    expect(warned(scene, 'audit')).toBe(false)
  })

  it('needs a failure for "nothing lost while the function was down"', () => {
    // A calm night loses nothing, but proves nothing about a failure.
    const scene = pipelineScene()
    const throughFailure = { kind: 'pipeline-none-lost', throughFailure: true } as const
    expect(holds(scene, fly(scene, calm), { kind: 'pipeline-none-lost' })).toBe(true)
    expect(holds(scene, fly(scene, calm), throughFailure)).toBe(false)
    expect(holds(scene, fly(scene, night), throughFailure)).toBe(true)
  })

  it('passes the night to predicates combined with all-of and none-of', () => {
    const scene = withAlarm({})
    const record = fly(scene, night)
    const recorded = { kind: 'pipeline-frames-recorded', tableId: 'table' }
    expect(
      holds(scene, record, {
        kind: 'all-of',
        predicates: [recorded, { kind: 'pipeline-none-lost' }],
      }),
    ).toBe(true)
    expect(holds(scene, record, { kind: 'none-of', predicates: [recorded] })).toBe(false)
  })

  it('needs a failure to warn about: a calm night has no backlog', () => {
    const scene = withAlarm({ threshold: 1 })
    expect(
      holds(scene, fly(scene, calm), { kind: 'alarm-warned-of-backlog', queueId: 'previews' }),
    ).toBe(false)
  })
})

describe('validating the new clouds', () => {
  it('reports references to things that do not exist', () => {
    const scene = pipelineScene(({ fn, topic }) => {
      fn.triggerQueueId = 'nowhere'
      fn.tableId = 'nothing'
      topic.subscriptionIds.push('nobody')
    })
    const messages = validateScene(scene).map((problem) => problem.message)
    expect(messages).toContain('"make-preview" polls a queue that does not exist.')
    expect(messages).toContain('"make-preview" writes to a table that does not exist.')
    expect(messages).toContain(
      'Topic "frame-approved" has a subscription to something that is not a queue or a function.',
    )
  })
})
