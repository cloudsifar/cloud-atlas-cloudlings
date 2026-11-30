// The frames pipeline (Level 11, docs/ENGINE.md section 21): what happens to each new
// object after S3 has stored it, minute by minute through one night.
//
// AWS behaviour modelled:
// - S3 sends an event for a new object to the destination of its event notification:
//   an SNS topic, an SQS queue or a Lambda function, one destination per notification.
//   https://docs.aws.amazon.com/AmazonS3/latest/userguide/notification-how-to-event-types-and-destinations.html
// - An SNS topic delivers a copy to every subscriber (the fan-out pattern).
// - An SQS queue keeps a message until a consumer receives and deletes it; a message the
//   consumer fails on becomes visible again and is received again. Retention is 4 days
//   by default, far longer than a night.
//   https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-messages.html
// - S3 and SNS invoke Lambda asynchronously. A function error is retried twice, about a
//   minute and then two minutes later, and then the event is discarded. A throttled
//   event waits in the function's own queue, for up to 6 hours.
//   https://docs.aws.amazon.com/lambda/latest/dg/invocation-retries.html
//   https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-error-handling.html
// - With an event source mapping, Lambda polls the queue using the function's execution
//   role, which needs permission to receive from it.
//   https://docs.aws.amazon.com/lambda/latest/dg/with-sqs.html
// - A CloudWatch alarm compares a metric with a threshold each period and goes into
//   ALARM when it is breached; its action can publish to an SNS topic. SQS reports
//   ApproximateNumberOfMessagesVisible to CloudWatch.
//   https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/AlarmThatSendsEmail.html
//
// The resource policies AWS needs between the services (S3 publishing to SNS, SNS
// sending to SQS, S3 or SNS invoking Lambda) are taken as written when the player
// connects them, as the AWS console writes them (SIMPLIFICATIONS).

import { evaluateIdentityPolicy } from './iam'
import {
  findResource,
  findResourceOfKind,
  resourcesOfKind,
  type IamRole,
  type LambdaFunction,
  type S3Bucket,
  type Scene,
  type ServiceAction,
} from './model'
import { evaluateBucketAccess } from './s3'
import type { CheckKind, CheckOutcome, FlowResult, RuleMatch, TraceStep } from './trace'

/** Frames approved together: they reach the bucket at `atTick`, one upload each. */
export type UploadBatch = { atTick: number; count: number; label: string }

/** A function that fails every event from `fromTick` until just before `toTick`. */
export type FunctionFailure = {
  functionId: string
  fromTick: number
  toTick: number
  /** Why, in the trace: "the preview renderer it calls is down". */
  reason?: string
}

/** One night: how many minutes it lasts, what arrives, and what goes wrong. */
export type NightSchedule = { ticks: number; uploads: UploadBatch[]; failures: FunctionFailure[] }

/** Lambda's two retries of a failed asynchronous event: a minute, then two more. */
export const ASYNC_RETRY_DELAYS = [1, 2] as const

export type AlarmStatus = 'OK' | 'ALARM'

export type PipelineTick = {
  tick: number
  /** Frames that reached the bucket this minute. */
  arrived: number
  /** Messages waiting in each queue at the end of the minute, by queue id. */
  depths: Record<string, number>
  /** Functions failing this minute. */
  failing: string[]
  /** Records written this minute, by table id. */
  written: Record<string, number>
  /** Events discarded this minute after their retries. */
  discarded: number
  /** Each alarm's state at the end of the minute, by alarm id. */
  alarms: Record<string, AlarmStatus>
  /** Alarms that went from OK to ALARM this minute: the weather station's bell rings. */
  rang: string[]
}

export type FrameRecord = {
  index: number
  label: string
  arrivedAt: number
  /** The approval's journey to the bucket: the kite's trace. */
  upload: FlowResult
  /** Whether the frame reached the bucket. */
  uploaded: boolean
  /** The minute each table got the frame's record, by table id. */
  recordedAt: Record<string, number>
  /** Queues still holding a message for the frame when the night ends. */
  waitingIn: string[]
  /** Functions that discarded the frame's event after their retries. */
  lostBy: string[]
  /** The minute each of those functions discarded it, by function id. */
  lostAt: Record<string, number>
  /** From the bucket on: the frame's events, in the order they happened. */
  trace: TraceStep[]
}

export type PipelineRecord = {
  ticks: PipelineTick[]
  frames: FrameRecord[]
  /** Rule matches the night relied on, for the least-privilege star (scoring.ts). */
  matches: RuleMatch[]
}

type Pending = { frame: number; attempts: number; dueAt: number; throttledNoted: boolean }
type Waiting = { frame: number; failures: number }

const atResource = (id: string) => ({ kind: 'resource' as const, id })
const step = (at: string, check: CheckKind, outcome: CheckOutcome): TraceStep => ({
  leg: 'event',
  at: atResource(at),
  check,
  ...outcome,
})

const nameOf = (scene: Scene, id: string) => findResource(scene, id)?.name ?? id

/**
 * Plays one night through the pipeline. `uploads` is the approval kite's journey for each
 * frame in order (levels/run.ts evaluates them, one turn of the load balancer each); a
 * frame reaches the bucket only if its journey was delivered.
 */
export function simulatePipeline(
  scene: Scene,
  bucketId: string,
  schedule: NightSchedule,
  uploads: FlowResult[],
): PipelineRecord {
  const bucket = findResourceOfKind(scene, 's3-bucket', bucketId)
  const frames: FrameRecord[] = []
  // Frames are numbered within their label across batches: scene 4, frames 1 to 30.
  const numbered = new Map<string, number>()
  for (const batch of [...schedule.uploads].sort((a, b) => a.atTick - b.atTick)) {
    for (let k = 0; k < batch.count; k++) {
      const number = (numbered.get(batch.label) ?? 0) + 1
      numbered.set(batch.label, number)
      const upload = uploads[frames.length]
      if (!upload) throw new Error(`No upload journey for frame ${frames.length + 1}`)
      frames.push({
        index: frames.length,
        label: `${batch.label}, frame ${number}`,
        arrivedAt: batch.atTick,
        upload,
        uploaded: upload.outcome === 'delivered' && bucket !== undefined,
        recordedAt: {},
        waitingIn: [],
        lostBy: [],
        lostAt: {},
        trace: [],
      })
    }
  }
  const note = (frame: number, traceStep: TraceStep) => frames[frame]?.trace.push(traceStep)

  const queues = new Map<string, Waiting[]>()
  for (const queue of resourcesOfKind(scene, 'sqs-queue')) queues.set(queue.id, [])
  const pending = new Map<string, Pending[]>()
  const functions = resourcesOfKind(scene, 'lambda-function').sort((a, b) =>
    a.id.localeCompare(b.id),
  )
  for (const fn of functions) pending.set(fn.id, [])

  // Deliver a frame's event to a topic, queue or function, writing its trace as it goes.
  const deliver = (destinationId: string, frame: number, tick: number, seen: Set<string>) => {
    if (seen.has(destinationId)) return
    seen.add(destinationId)
    const destination = findResource(scene, destinationId)
    if (destination?.kind === 'sns-topic') {
      if (destination.subscriptionIds.length === 0) {
        note(
          frame,
          step(destination.id, 'subscription', {
            result: 'fail',
            ruleRef: 'no subscriptions',
            explanation: `Topic "${destination.name}" has no subscribers, so the message is delivered to nobody.`,
          }),
        )
        return
      }
      for (const subscriberId of destination.subscriptionIds) {
        note(
          frame,
          step(destination.id, 'subscription', {
            result: 'pass',
            ruleRef: `subscription → ${nameOf(scene, subscriberId)}`,
            explanation: `Topic "${destination.name}" delivers a copy to "${nameOf(scene, subscriberId)}". Every subscriber gets its own copy.`,
          }),
        )
        deliver(subscriberId, frame, tick, seen)
      }
    } else if (destination?.kind === 'sqs-queue') {
      queues.get(destination.id)?.push({ frame, failures: 0 })
      note(
        frame,
        step(destination.id, 'queue', {
          result: 'pass',
          ruleRef: 'message waiting',
          explanation: `The message waits in "${destination.name}" until something receives it. A queue keeps a message for 4 days by default.`,
        }),
      )
    } else if (destination?.kind === 'lambda-function') {
      pending.get(destination.id)?.push({ frame, attempts: 0, dueAt: tick, throttledNoted: false })
      note(
        frame,
        step(destination.id, 'invocation', {
          result: 'pass',
          ruleRef: 'asynchronous invocation',
          explanation: `"${destination.name}" is invoked asynchronously: Lambda puts the event in the function's own queue and runs it. If the function fails, Lambda retries twice and then discards the event.`,
        }),
      )
    }
  }

  // One run of a function on one frame: read it, make the preview, write the record. The
  // steps are returned rather than noted, so a message failing again each minute in a
  // queue doesn't repeat its whole story every minute.
  const run = (
    fn: LambdaFunction,
    frame: number,
    tick: number,
  ): { ok: boolean; steps: TraceStep[] } => {
    const steps: TraceStep[] = []
    const role = fn.roleId ? findResourceOfKind(scene, 'iam-role', fn.roleId) : undefined
    const read = readStep(fn, role, bucket)
    steps.push(read)
    if (read.result === 'fail') return { ok: false, steps }
    const failure = schedule.failures.find(
      (each) => each.functionId === fn.id && each.fromTick <= tick && tick < each.toTick,
    )
    if (failure) {
      steps.push(
        step(fn.id, 'invocation', {
          result: 'fail',
          ruleRef: `function error (minute ${tick})`,
          explanation: `"${fn.name}" failed at minute ${tick}: ${failure.reason ?? 'the service it calls is down'}.`,
        }),
      )
      return { ok: false, steps }
    }
    const write = writeStep(scene, fn, role)
    steps.push(write)
    if (write.result === 'fail') return { ok: false, steps }
    const table = fn.tableId ?? ''
    const done = frames[frame]
    if (done) done.recordedAt[table] = tick
    steps.push(
      step(table, 'delivery', {
        result: 'pass',
        ruleRef: `record written (minute ${tick})`,
        explanation: `"${fn.name}" made the preview and wrote the record for ${done?.label ?? 'the frame'} to "${nameOf(scene, table)}" at minute ${tick}.`,
      }),
    )
    return { ok: true, steps }
  }

  const ticks: PipelineTick[] = []
  const alarmState = new Map<string, AlarmStatus>()
  for (const alarm of resourcesOfKind(scene, 'cloudwatch-alarm')) alarmState.set(alarm.id, 'OK')

  for (let tick = 0; tick < schedule.ticks; tick++) {
    const written: Record<string, number> = {}
    let discarded = 0
    const arrivals = frames.filter((frame) => frame.arrivedAt === tick && frame.uploaded)
    for (const frame of arrivals) {
      const notifications = bucket?.notifications ?? []
      const first = notifications[0]
      if (!bucket || !first) {
        note(
          frame.index,
          step(bucketId, 'notification', {
            result: 'fail',
            ruleRef: 'no event notification',
            explanation: `S3 stored ${frame.label}, but "${bucket?.name ?? bucketId}" has no event notification, so nothing hears about it.`,
          }),
        )
        continue
      }
      note(
        frame.index,
        step(bucket.id, 'notification', {
          result: 'pass',
          ruleRef: `event notification → ${nameOf(scene, first.destinationId)}`,
          explanation: `S3 stored ${frame.label} in "${bucket.name}" and sent an event to "${nameOf(scene, first.destinationId)}".`,
        }),
      )
      deliver(first.destinationId, frame.index, tick, new Set())
    }

    const failing: string[] = []
    for (const fn of functions) {
      if (
        schedule.failures.some(
          (each) => each.functionId === fn.id && each.fromTick <= tick && tick < each.toTick,
        )
      )
        failing.push(fn.id)
      let budget = fn.concurrency
      const record = (ok: boolean) => {
        if (ok && fn.tableId) written[fn.tableId] = (written[fn.tableId] ?? 0) + 1
      }

      // Events invoked directly, oldest first, as many as the function's concurrency allows.
      const events = pending.get(fn.id) ?? []
      for (const event of events.filter((each) => each.dueAt <= tick)) {
        if (budget === 0) {
          if (!event.throttledNoted) {
            event.throttledNoted = true
            note(
              event.frame,
              step(fn.id, 'invocation', {
                result: 'pass',
                ruleRef: `throttled (concurrency ${fn.concurrency})`,
                explanation: `"${fn.name}" was busy: its reserved concurrency lets it run ${fn.concurrency} at a time. Lambda keeps a throttled event and tries again, for up to 6 hours.`,
              }),
            )
          }
          event.dueAt = tick + 1
          continue
        }
        budget--
        const { ok, steps } = run(fn, event.frame, tick)
        for (const each of steps) note(event.frame, each)
        record(ok)
        if (ok) {
          events.splice(events.indexOf(event), 1)
          continue
        }
        event.attempts++
        const delay = ASYNC_RETRY_DELAYS[event.attempts - 1]
        if (delay === undefined) {
          events.splice(events.indexOf(event), 1)
          const gone = frames[event.frame]
          if (gone) {
            gone.lostBy.push(fn.id)
            gone.lostAt[fn.id] = tick
          }
          discarded++
          note(
            event.frame,
            step(fn.id, 'invocation', {
              result: 'fail',
              ruleRef: 'discarded after 2 retries',
              explanation: `Lambda tried "${fn.name}" three times on this event (the first try and two retries), then discarded it. With nothing to keep it, ${frames[event.frame]?.label ?? 'the frame'} never gets a preview.`,
            }),
          )
        } else {
          event.dueAt = tick + delay
          note(
            event.frame,
            step(fn.id, 'invocation', {
              result: 'pass',
              ruleRef: `retry ${event.attempts} at minute ${tick + delay}`,
              explanation: `Lambda will retry the event at minute ${tick + delay}.`,
            }),
          )
        }
      }

      // Messages polled from the function's queue (an event source mapping).
      if (fn.triggerQueueId !== undefined) {
        const waiting = queues.get(fn.triggerQueueId) ?? []
        const role = fn.roleId ? findResourceOfKind(scene, 'iam-role', fn.roleId) : undefined
        const receive = receiveStep(scene, fn, role, fn.triggerQueueId)
        if (receive.result === 'pass') {
          const received = waiting.slice(0, budget)
          budget -= received.length
          for (const message of received) {
            const { ok, steps } = run(fn, message.frame, tick)
            record(ok)
            if (message.failures === 0) {
              // The first time: the whole story, success or failure.
              note(message.frame, receive)
              for (const each of steps) note(message.frame, each)
              if (!ok)
                note(
                  message.frame,
                  step(fn.triggerQueueId, 'queue', {
                    result: 'pass',
                    ruleRef: 'back in the queue',
                    explanation: `"${fn.name}" didn't finish, so it didn't delete the message. It becomes visible in the queue again and is received again.`,
                  }),
                )
            } else if (ok) {
              // After failed tries: only how it ended.
              note(
                message.frame,
                step(fn.triggerQueueId, 'queue', {
                  result: 'pass',
                  ruleRef: `received again (minute ${tick})`,
                  explanation: `"${fn.name}" received the message again at minute ${tick}, after ${message.failures} failed ${message.failures === 1 ? 'try' : 'tries'}.`,
                }),
              )
              for (const each of steps) note(message.frame, each)
            }
            if (ok) waiting.splice(waiting.indexOf(message), 1)
            else message.failures++
          }
        }
      }
    }

    const depths: Record<string, number> = {}
    for (const [id, waiting] of queues) depths[id] = waiting.length
    const alarms: Record<string, AlarmStatus> = {}
    const rang: string[] = []
    for (const alarm of resourcesOfKind(scene, 'cloudwatch-alarm')) {
      const depth = alarm.queueId === null ? 0 : (depths[alarm.queueId] ?? 0)
      const status: AlarmStatus =
        alarm.queueId !== null && depth >= alarm.threshold ? 'ALARM' : 'OK'
      if (status === 'ALARM' && alarmState.get(alarm.id) === 'OK') rang.push(alarm.id)
      alarmState.set(alarm.id, status)
      alarms[alarm.id] = status
    }
    ticks.push({
      tick,
      arrived: arrivals.length,
      depths,
      failing,
      written,
      discarded,
      alarms,
      rang,
    })
  }

  // The night is over: say where each message still waiting is, and why.
  for (const [queueId, waiting] of queues) {
    const consumer = functions.find((fn) => fn.triggerQueueId === queueId)
    for (const message of waiting) {
      const frame = frames[message.frame]
      frame?.waitingIn.push(queueId)
      const role = consumer?.roleId
        ? findResourceOfKind(scene, 'iam-role', consumer.roleId)
        : undefined
      const receive = consumer ? receiveStep(scene, consumer, role, queueId) : undefined
      note(
        message.frame,
        receive && receive.result === 'fail'
          ? receive
          : step(queueId, 'queue', {
              result: 'pass',
              ruleRef: 'still waiting at the end of the night',
              explanation: consumer
                ? `The message is still waiting in "${nameOf(scene, queueId)}" when the night ends: "${consumer.name}" had not got to it yet. Nothing is lost; it will be received.`
                : `The message is still in "${nameOf(scene, queueId)}" when the night ends. Nothing in the sky receives from this queue: it waits for whoever reads it.`,
            }),
      )
    }
  }

  const matches = frames
    .flatMap((frame) => frame.trace)
    .filter((each) => each.result === 'pass' && each.matched !== undefined)
    .map((each) => each.matched as RuleMatch)
  return { ticks, frames, matches }
}

/** The function's execution role reads the new frame from the bucket that sent the event. */
function readStep(
  fn: LambdaFunction,
  role: IamRole | undefined,
  bucket: S3Bucket | undefined,
): TraceStep {
  if (!bucket)
    return step(fn.id, 'iam', {
      result: 'fail',
      explanation: `"${fn.name}" has no bucket to read the frame from.`,
    })
  if (!role)
    return step(bucket.id, 'iam', {
      result: 'fail',
      ruleRef: 'no execution role',
      explanation: `"${fn.name}" has no execution role, so it has no permission to read the frame from "${bucket.name}". In AWS a function always runs with one.`,
    })
  const { check, ...outcome } = evaluateBucketAccess(bucket, { kind: 'role', role }, 's3:Read')
  return step(bucket.id, check, outcome)
}

/** The function writes the frame's record to its table, with its execution role. */
function writeStep(scene: Scene, fn: LambdaFunction, role: IamRole | undefined): TraceStep {
  const table = fn.tableId ? findResourceOfKind(scene, 'dynamodb-table', fn.tableId) : undefined
  if (!table)
    return step(fn.id, 'invocation', {
      result: 'fail',
      ruleRef: 'no table',
      explanation: `"${fn.name}" made the preview but has no table to write the record to.`,
    })
  return step(table.id, 'iam', roleAllows(role, fn, 'dynamodb:Write', table.id, table.name))
}

/** Lambda polls the queue with the function's execution role (the event source mapping). */
function receiveStep(
  scene: Scene,
  fn: LambdaFunction,
  role: IamRole | undefined,
  queueId: string,
): TraceStep {
  const outcome = roleAllows(role, fn, 'sqs:Receive', queueId, nameOf(scene, queueId))
  return step(queueId, 'iam', {
    ...outcome,
    explanation:
      outcome.result === 'pass'
        ? `${outcome.explanation} Lambda polls the queue with it and hands the message to "${fn.name}".`
        : `${outcome.explanation} Lambda polls the queue with the function's role, so it can't receive the messages, which wait. (AWS checks this when the trigger is created.)`,
  })
}

/** What the function's execution role says about one action on one resource. */
function roleAllows(
  role: IamRole | undefined,
  fn: LambdaFunction,
  action: ServiceAction,
  resourceId: string,
  resourceName: string,
): CheckOutcome {
  if (!role)
    return {
      result: 'fail',
      ruleRef: 'no execution role',
      explanation: `"${fn.name}" has no execution role, so it may not use ${action} on "${resourceName}".`,
    }
  const decision = evaluateIdentityPolicy(role, action, resourceId)
  if (decision.verdict === 'allow')
    return {
      result: 'pass',
      ruleRef: `role "${role.name}": allow ${action}`,
      matched: {
        kind: 'role-statement',
        roleId: role.id,
        index: decision.index,
        action,
        resourceId,
      },
      explanation: `Role "${role.name}" allows ${action} on "${resourceName}".`,
    }
  if (decision.verdict === 'explicit-deny')
    return {
      result: 'fail',
      ruleRef: `role "${role.name}": explicit deny`,
      explanation: `Role "${role.name}" explicitly denies ${action} on "${resourceName}". An explicit deny overrides every allow.`,
    }
  return {
    result: 'fail',
    ruleRef: 'implicit deny',
    explanation: `Role "${role.name}" does not allow ${action} on "${resourceName}". IAM denies anything that is not explicitly allowed.`,
  }
}
