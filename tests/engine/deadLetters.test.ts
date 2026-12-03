// Level 11, rebuilt (ADR 0030): a function that saves its output to a second bucket, a
// frame that can never be processed, and a dead-letter queue that sets it aside.
//
// AWS documentation these tests are based on:
// - A dead-letter queue: after maxReceiveCount receives without being processed and
//   deleted, SQS moves a message to the queue a redrive policy names:
//   https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html
// - For a queue Lambda reads, AWS recommends a maxReceiveCount of at least 5, so a failure
//   is retried a few times before a message is set aside:
//   https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-configure.html
//   https://repost.aws/knowledge-center/lambda-retrying-valid-sqs-messages
// - Redrive moves messages from a dead-letter queue back to their source queue once the
//   consumer is fixed:
//   https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-configure-dead-letter-queue-redrive.html
// - AWS's thumbnail tutorial saves each thumbnail to a different bucket from the one that
//   triggers the function:
//   https://docs.aws.amazon.com/lambda/latest/dg/with-s3-tutorial.html
// - A function writing to the resource that triggers it is a recursive loop; Lambda
//   detects loops between functions, SQS, S3 and SNS and stops them:
//   https://docs.aws.amazon.com/lambda/latest/dg/invocation-recursion.html
// - The fan-out pattern: one SNS topic, one SQS queue per consumer:
//   https://docs.aws.amazon.com/sns/latest/dg/sns-sqs-as-subscriber.html
// - A received message stays hidden for the queue's visibility timeout (30 seconds by
//   default, up to 12 hours); not deleted by then, it becomes visible again and is
//   received again. For a queue Lambda reads, AWS recommends at least six times the
//   function's timeout:
//   https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html
//   https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-configure.html

import { describe, expect, it } from 'vitest'
import {
  clockAt,
  evaluatePredicate,
  scoreScene,
  simulatePipeline,
  validateScene,
  type FlowResult,
  type IamRole,
  type LambdaFunction,
  type NightSchedule,
  type S3Bucket,
  type Scene,
  type SqsQueue,
} from '../../src/engine'

const delivered: FlowResult = { outcome: 'delivered', trace: [] }

/**
 * The rebuilt studio pipeline: frames → topic → thumbnail queue (with a dead-letter
 * queue) and frame-log queue; the thumbnail function saves to the thumbnails bucket, the
 * frame-log function writes to the table.
 */
function studio(
  change: (parts: {
    thumbnailQueue: SqsQueue
    thumbnailFunction: LambdaFunction
    thumbnailRole: IamRole
    frames: S3Bucket
    scene: Scene
  }) => void = () => {},
): Scene {
  const frames: S3Bucket = {
    kind: 's3-bucket',
    id: 'frames',
    name: 'animation-frames-bucket',
    blockPublicAccess: true,
    policy: [],
    dataClass: 'sensitive',
    encryption: { kind: 'sse-s3' },
    notifications: [{ destinationId: 'uploads' }],
  }
  const thumbnailQueue: SqsQueue = {
    kind: 'sqs-queue',
    id: 'thumbnail-queue',
    name: 'thumbnail-queue',
    redrive: { deadLetterQueueId: 'thumbnail-dlq', maxReceiveCount: 5 },
  }
  const thumbnailFunction: LambdaFunction = {
    kind: 'lambda-function',
    id: 'thumbnail-function',
    name: 'thumbnail-function',
    roleId: 'thumbnail-role',
    triggerQueueId: 'thumbnail-queue',
    outputBucketId: 'thumbnails',
    concurrency: 4,
  }
  const thumbnailRole: IamRole = {
    kind: 'iam-role',
    id: 'thumbnail-role',
    name: 'thumbnail-role',
    statements: [
      { effect: 'allow', actions: ['sqs:Receive'], resource: 'thumbnail-queue' },
      { effect: 'allow', actions: ['s3:Read'], resource: 'frames' },
      { effect: 'allow', actions: ['s3:Write'], resource: 'thumbnails' },
    ],
  }
  const scene: Scene = {
    vpc: { cidr: '10.0.0.0/16' },
    subnets: [],
    routeTables: [],
    networkAcls: [],
    securityGroups: [],
    resources: [
      frames,
      {
        kind: 's3-bucket',
        id: 'thumbnails',
        name: 'thumbnails-bucket',
        blockPublicAccess: true,
        policy: [],
        dataClass: 'sensitive',
        encryption: { kind: 'sse-s3' },
      },
      {
        kind: 'sns-topic',
        id: 'uploads',
        name: 'uploads-topic',
        subscriptionIds: ['thumbnail-queue', 'frame-log-queue'],
      },
      thumbnailQueue,
      { kind: 'sqs-queue', id: 'thumbnail-dlq', name: 'thumbnail-dlq', readBy: 'the producer' },
      { kind: 'sqs-queue', id: 'frame-log-queue', name: 'frame-log-queue' },
      thumbnailFunction,
      {
        kind: 'lambda-function',
        id: 'frame-log-function',
        name: 'frame-log-function',
        roleId: 'frame-log-role',
        triggerQueueId: 'frame-log-queue',
        tableId: 'frame-log',
        readsObject: false,
        concurrency: 4,
      },
      { kind: 'dynamodb-table', id: 'frame-log', name: 'frame-log-table' },
      thumbnailRole,
      {
        kind: 'iam-role',
        id: 'frame-log-role',
        name: 'frame-log-role',
        statements: [
          { effect: 'allow', actions: ['sqs:Receive'], resource: 'frame-log-queue' },
          { effect: 'allow', actions: ['dynamodb:Write'], resource: 'frame-log' },
        ],
      },
      {
        kind: 'sns-topic',
        id: 'night-shift',
        name: 'night-shift-topic',
        subscriptionIds: [],
        subscribedPeople: ['the night shift'],
      },
    ],
  }
  change({ thumbnailQueue, thumbnailFunction, thumbnailRole, frames, scene })
  return scene
}

/**
 * Twelve frames, two a minute from minute 1; frame 5 is corrupt; the thumbnail function
 * fails from minute 3 to minute 7 (four minutes).
 */
const night: NightSchedule = {
  ticks: 30,
  uploads: [1, 2, 3, 4, 5, 6].map((atTick) => ({ atTick, count: 2, label: 'scene 4' })),
  failures: [{ functionId: 'thumbnail-function', fromTick: 3, toTick: 7, reason: 'a bad update' }],
  corruptFrames: [5],
  corruptReason: 'the file was exported half-finished',
}
const fly = (scene: Scene, schedule = night) =>
  simulatePipeline(
    scene,
    'frames',
    schedule,
    Array.from({ length: 12 }, () => delivered),
  )
const holds = (scene: Scene, record: ReturnType<typeof fly>, predicate: object) =>
  evaluatePredicate(scene, [], predicate as never, null, record)

describe('a function that saves its output to a second bucket', () => {
  it('saves every frame it can process, and logs every frame, corrupt or not', () => {
    const scene = studio()
    const record = fly(scene)
    const thumbnails = record.frames.filter((frame) => frame.storedAt.thumbnails !== undefined)
    expect(thumbnails).toHaveLength(11)
    expect(record.frames[4]?.corrupt).toBe(true)
    expect(record.frames[4]?.storedAt.thumbnails).toBeUndefined()
    // The frame log doesn't read the object, so the corrupt frame is logged too.
    expect(record.frames.every((frame) => frame.recordedAt['frame-log'] !== undefined)).toBe(true)
    expect(holds(scene, record, { kind: 'pipeline-frames-stored', bucketId: 'thumbnails' })).toBe(
      true,
    )
    expect(holds(scene, record, { kind: 'pipeline-frames-recorded', tableId: 'frame-log' })).toBe(
      true,
    )
    expect(record.ticks.reduce((sum, tick) => sum + (tick.written.thumbnails ?? 0), 0)).toBe(11)
  })

  it('needs s3:Write on the output bucket', () => {
    const scene = studio(({ thumbnailRole }) => {
      thumbnailRole.statements = thumbnailRole.statements.filter(
        (each) => !each.actions.includes('s3:Write'),
      )
    })
    const record = fly(scene)
    expect(record.frames.some((frame) => frame.storedAt.thumbnails !== undefined)).toBe(false)
    const refusal = record.frames[0]?.trace.find((step) => step.result === 'fail')
    expect(refusal?.explanation).toBe(
      'The execution role "thumbnail-role" of the Lambda function "thumbnail-function" does not allow s3:Write on the S3 bucket "thumbnails-bucket". IAM denies anything that is not explicitly allowed: add s3:Write on "thumbnails-bucket" to the role.',
    )
  })

  it('refuses to save into the bucket that triggers it: a recursive loop', () => {
    const scene = studio(({ thumbnailFunction, thumbnailRole }) => {
      thumbnailFunction.outputBucketId = 'frames'
      thumbnailRole.statements.push({ effect: 'allow', actions: ['s3:Write'], resource: 'frames' })
    })
    const record = fly(scene)
    expect(record.frames.some((frame) => frame.storedAt.frames !== undefined)).toBe(false)
    const loop = record.frames[0]?.trace.find((step) => step.ruleRef === 'recursive loop')
    expect(loop?.explanation).toContain('a recursive loop')
    expect(loop?.explanation).toContain('Save the result to a different bucket.')
  })

  it('counts the three permissions the thumbnail role used, and the frame log’s two', () => {
    const scene = studio()
    expect(scoreScene(scene, [], [], { pipelineMatches: fly(scene).matches })).toEqual([])
  })
})

describe('a frame that can never be processed', () => {
  it('fails every try with the same reason', () => {
    const record = fly(studio())
    const corrupt = record.frames[4]
    const failures = corrupt?.trace.filter((step) =>
      step.ruleRef?.startsWith("can't process the object"),
    )
    expect(failures?.[0]?.explanation).toBe(
      'The Lambda function "thumbnail-function" can\'t process scene 4, frame 5: the file was exported half-finished. It fails the same way every time.',
    )
  })

  it('is retried all night with no dead-letter queue, and never leaves the queue', () => {
    const scene = studio(({ thumbnailQueue }) => delete thumbnailQueue.redrive)
    const record = fly(scene)
    expect(record.frames[4]?.waitingIn).toContain('thumbnail-queue')
    expect(record.ticks.at(-1)?.depths['thumbnail-queue']).toBe(1)
    expect(holds(scene, record, { kind: 'pipeline-dead-lettered', queueId: 'thumbnail-dlq' })).toBe(
      false,
    )
    // Not lost: SQS would keep it for its retention period, 4 days by default.
    expect(record.frames[4]?.lost).toBe(false)
  })
})

describe('the dead-letter queue and maxReceiveCount', () => {
  it('sets the corrupt frame aside after 5 receives, and nothing else', () => {
    const scene = studio()
    const record = fly(scene)
    const setAside = record.frames.filter(
      (frame) => frame.deadLetteredAt['thumbnail-dlq'] !== undefined,
    )
    expect(setAside.map((frame) => frame.label)).toEqual(['scene 4, frame 5'])
    expect(record.ticks.reduce((sum, tick) => sum + (tick.moved['thumbnail-dlq'] ?? 0), 0)).toBe(1)
    expect(record.ticks.at(-1)?.depths['thumbnail-dlq']).toBe(1)
    expect(holds(scene, record, { kind: 'pipeline-dead-lettered', queueId: 'thumbnail-dlq' })).toBe(
      true,
    )
    const moved = record.frames[4]?.trace.find((step) =>
      step.ruleRef?.startsWith('moved to the dead-letter queue'),
    )
    expect(moved?.explanation).toContain('Received 5 times without being processed')
    expect(moved?.explanation).toContain('(maxReceiveCount 5)')
    // The night's end: it waits there for a person, who can redrive it once it's fixed.
    expect(record.frames[4]?.trace.at(-1)?.explanation).toContain('redrive it to its source queue')
  })

  it('sets good frames aside too when maxReceiveCount is lower than the failure lasts', () => {
    // AWS recommends at least 5: with 3, frames the four-minute failure only delayed are
    // moved to the dead-letter queue as if they could never be processed.
    const scene = studio(({ thumbnailQueue }) => {
      thumbnailQueue.redrive = { deadLetterQueueId: 'thumbnail-dlq', maxReceiveCount: 3 }
    })
    const record = fly(scene)
    const goodSetAside = record.frames.filter(
      (frame) => !frame.corrupt && frame.deadLetteredAt['thumbnail-dlq'] !== undefined,
    )
    expect(goodSetAside.length).toBeGreaterThan(0)
    expect(holds(scene, record, { kind: 'pipeline-dead-lettered', queueId: 'thumbnail-dlq' })).toBe(
      false,
    )
    expect(holds(scene, record, { kind: 'pipeline-frames-stored', bucketId: 'thumbnails' })).toBe(
      false,
    )
    // Set aside is not lost: they can be redriven.
    expect(record.frames.every((frame) => !frame.lost)).toBe(true)
  })

  it('accounts for every frame only once the broken one is set aside', () => {
    const accounted = { kind: 'pipeline-frames-accounted', bucketId: 'thumbnails' }
    const withQueue = studio()
    expect(holds(withQueue, fly(withQueue), accounted)).toBe(true)
    // Without a dead-letter queue the broken frame is still going round at morning.
    const without = studio(({ thumbnailQueue }) => delete thumbnailQueue.redrive)
    expect(holds(without, fly(without), accounted)).toBe(false)
    // Set aside too soon is still accounted for: the producer can redrive them.
    const tooLow = studio(({ thumbnailQueue }) => {
      thumbnailQueue.redrive = { deadLetterQueueId: 'thumbnail-dlq', maxReceiveCount: 1 }
    })
    expect(holds(tooLow, fly(tooLow), accounted)).toBe(true)
  })

  it('works at 10 too, if the night is long enough to try that often', () => {
    const scene = studio(({ thumbnailQueue }) => {
      thumbnailQueue.redrive = { deadLetterQueueId: 'thumbnail-dlq', maxReceiveCount: 10 }
    })
    expect(
      holds(scene, fly(scene), { kind: 'pipeline-dead-lettered', queueId: 'thumbnail-dlq' }),
    ).toBe(true)
  })

  it('needs an alarm on the dead-letter queue that tells people', () => {
    const withAlarm = (topicId: string | null) =>
      studio(({ scene }) =>
        scene.resources.push({
          kind: 'cloudwatch-alarm',
          id: 'alarm',
          name: 'dead-letter-alarm',
          queueId: 'thumbnail-dlq',
          threshold: 1,
          topicId,
        }),
      )
    const told = withAlarm('night-shift')
    const predicate = { kind: 'alarm-warned-of-dead-letters', queueId: 'thumbnail-dlq' }
    expect(holds(told, fly(told), predicate)).toBe(true)
    const silent = withAlarm(null)
    expect(holds(silent, fly(silent), predicate)).toBe(false)
  })
})

describe('validating redrive policies and output buckets', () => {
  it('reports a missing dead-letter queue, a bad count, and a missing output bucket', () => {
    const scene = studio(({ thumbnailQueue, thumbnailFunction }) => {
      thumbnailQueue.redrive = { deadLetterQueueId: 'nowhere', maxReceiveCount: 0 }
      thumbnailFunction.outputBucketId = 'nothing'
    })
    const messages = validateScene(scene).map((problem) => problem.message)
    expect(messages).toContain('Queue "thumbnail-queue" redrives to a queue that does not exist.')
    expect(messages).toContain('Queue "thumbnail-queue" needs a maxReceiveCount from 1 to 1,000.')
    expect(messages).toContain('"thumbnail-function" saves to a bucket that does not exist.')
  })
})

describe('the visibility timeout: when a failed message comes back (ADR 0033)', () => {
  /** One frame at minute 0, while the thumbnail function fails for 15 minutes. */
  const outage: NightSchedule = {
    ticks: 30,
    uploads: [{ atTick: 0, count: 1, label: 'scene 4' }],
    failures: [
      { functionId: 'thumbnail-function', fromTick: 0, toTick: 15, reason: 'a bad update' },
    ],
  }
  const one = (scene: Scene, schedule: NightSchedule) =>
    simulatePipeline(scene, 'frames', schedule, [delivered])
  const hiddenFor = (minutes: number | undefined, maxReceiveCount = 5) =>
    studio(({ thumbnailQueue }) => {
      thumbnailQueue.redrive = { deadLetterQueueId: 'thumbnail-dlq', maxReceiveCount }
      if (minutes !== undefined) thumbnailQueue.visibilityTimeoutMinutes = minutes
    })

  it('hides a failed message for 5 minutes: three tries outlast a 15-minute outage', () => {
    const frame = one(hiddenFor(5), outage).frames[0]
    expect(frame?.storedAt.thumbnails).toBe(15)
    expect(frame?.deadLetteredAt).toEqual({})
    expect(
      frame?.trace.find((step) => step.ruleRef === 'received again (minute 15)')?.explanation,
    ).toBe(
      'The Lambda function "thumbnail-function" received the message again at minute 15, after 3 failed tries.',
    )
    expect(
      frame?.trace.find((step) => step.ruleRef === 'back in the queue')?.explanation,
    ).toContain("after the queue's visibility timeout, 5 minutes")
  })

  it('without one, receives it every minute: five tries are spent in five minutes', () => {
    const frame = one(hiddenFor(undefined), outage).frames[0]
    expect(frame?.deadLetteredAt['thumbnail-dlq']).toBe(4)
    expect(frame?.storedAt.thumbnails).toBeUndefined()
  })

  it('sets the message aside if maxReceiveCount runs out first', () => {
    // 5 minutes hidden, 3 receives allowed: the third fails at minute 10, inside the outage.
    const frame = one(hiddenFor(5, 3), outage).frames[0]
    expect(frame?.deadLetteredAt['thumbnail-dlq']).toBe(10)
  })

  it('receives other messages while one is hidden', () => {
    // One run at a time: frame 1 fails at minute 0 and hides until 5; frame 2, arriving
    // at minute 1, doesn't wait behind it.
    const scene = studio(({ thumbnailQueue, thumbnailFunction }) => {
      thumbnailQueue.visibilityTimeoutMinutes = 5
      thumbnailFunction.concurrency = 1
    })
    const record = simulatePipeline(
      scene,
      'frames',
      {
        ticks: 10,
        uploads: [
          { atTick: 0, count: 1, label: 'scene 4' },
          { atTick: 1, count: 1, label: 'scene 4' },
        ],
        failures: [{ functionId: 'thumbnail-function', fromTick: 0, toTick: 1 }],
      },
      [delivered, delivered],
    )
    expect(record.frames.map((frame) => frame.storedAt.thumbnails)).toEqual([5, 1])
  })

  it('accepts 1 to 720 minutes (12 hours)', () => {
    const problems = (minutes: number) =>
      validateScene(hiddenFor(minutes)).map((problem) => problem.message)
    expect(problems(5)).toEqual([])
    expect(problems(720)).toEqual([])
    for (const minutes of [0, 721, 2.5])
      expect(problems(minutes), String(minutes)).toContain(
        'Queue "thumbnail-queue" needs a visibility timeout from 1 to 720 minutes (12 hours).',
      )
  })
})

describe('a night spread over the minutes, told by the clock (ADR 0033)', () => {
  it('spreads a batch: so many a minute from its first minute', () => {
    const arrivals = (perTick: number) =>
      simulatePipeline(
        studio(),
        'frames',
        { ticks: 10, uploads: [{ atTick: 2, count: 5, label: 'scene 4', perTick }], failures: [] },
        Array.from({ length: 5 }, () => delivered),
      ).frames.map((frame) => frame.arrivedAt)
    expect(arrivals(1)).toEqual([2, 3, 4, 5, 6])
    expect(arrivals(2)).toEqual([2, 2, 3, 3, 4])
  })

  it('says a minute by the clock when the night has one, past midnight too', () => {
    expect(clockAt(undefined, 5)).toBe('minute 5')
    expect(clockAt('22:00', 0)).toBe('22:00')
    expect(clockAt('22:00', 240)).toBe('02:00')
    expect(clockAt('23:30', 45)).toBe('00:15')
    const record = simulatePipeline(
      studio(),
      'frames',
      {
        ticks: 5,
        startsAt: '23:58',
        uploads: [{ atTick: 2, count: 1, label: 'scene 4' }],
        failures: [{ functionId: 'thumbnail-function', fromTick: 2, toTick: 3 }],
      },
      [delivered],
    )
    expect(record.startsAt).toBe('23:58')
    const refs = record.frames[0]?.trace.map((step) => step.ruleRef) ?? []
    expect(refs).toContain('function error (00:00)')
    expect(refs).toContain('received again (00:01)')
  })
})
