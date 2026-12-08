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

import { allowingStatements, evaluateIdentityPolicy } from './iam'
import {
  findResource,
  findResourceOfKind,
  resourcesOfKind,
  type IamRole,
  type LambdaFunction,
  type Resource,
  type S3Bucket,
  type Scene,
  type ServiceAction,
} from './model'
import { evaluateBucketAccess } from './s3'
import type { CheckKind, CheckOutcome, FlowResult, RuleMatch, TraceStep } from './trace'

/** Frames approved together: they reach the bucket at `atTick`, one upload each. */
/**
 * Frames that reach the bucket: `count` of them from `atTick`, all at once, or with
 * `perTick` spread over the minutes, that many a minute (Level 11's night: one a minute
 * for eight hours).
 */
export type UploadBatch = { atTick: number; count: number; label: string; perTick?: number }

/** A function that fails every event from `fromTick` until just before `toTick`. */
export type FunctionFailure = {
  functionId: string
  fromTick: number
  toTick: number
  /** Why, in the trace: "the preview renderer it calls is down". */
  reason?: string
}

/** One night: how many minutes it lasts, what arrives, and what goes wrong. */
export type NightSchedule = {
  ticks: number
  uploads: UploadBatch[]
  failures: FunctionFailure[]
  /**
   * Frames that can never be processed, by number in the night (1 is the first): a
   * function that reads one fails on it every time, however often it tries. A queue's
   * redrive policy can set such a message aside in a dead-letter queue.
   */
  corruptFrames?: number[]
  /** Why, in the trace: "the file was exported half-finished". */
  corruptReason?: string
  /**
   * The clock time of the night's first minute, "22:00": with it, the trace and the sky
   * say "01:07" rather than "minute 187".
   */
  startsAt?: string
}

/** When a minute of the night was, as the trace and the sky say it: "01:07", or "minute 5". */
export function clockAt(startsAt: string | undefined, tick: number): string {
  const match = startsAt === undefined ? null : /^(\d{1,2}):(\d{2})$/.exec(startsAt)
  if (!match) return `minute ${tick}`
  const total = (Number(match[1]) * 60 + Number(match[2]) + tick) % (24 * 60)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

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
  /** Outputs saved this minute: records by table id, objects by bucket id. */
  written: Record<string, number>
  /** Messages moved to each dead-letter queue this minute, by its id. */
  moved: Record<string, number>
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
  /** The frame can never be processed by a function that reads it (`corruptFrames`). */
  corrupt: boolean
  /** The minute each table got the frame's record, by table id. */
  recordedAt: Record<string, number>
  /** The minute each output bucket got the frame's result, by bucket id. */
  storedAt: Record<string, number>
  /** The minute each function finished processing the frame, by function id. */
  processedBy: Record<string, number>
  /** The minute the frame's message was moved to each dead-letter queue, by its id. */
  deadLetteredAt: Record<string, number>
  /** Queues still holding a message for the frame when the night ends. */
  waitingIn: string[]
  /** Functions that discarded one of the frame's events after their retries. */
  lostBy: string[]
  /** The minute each of those functions discarded it, by function id. */
  lostAt: Record<string, number>
  /**
   * The frame is lost: a function's event for it was discarded, and that function never
   * processed it from another copy, has none waiting in its queue, and has none set aside
   * in its queue's dead-letter queue. A function subscribed to a topic directly and
   * through a queue loses the direct copy while it fails, but the queued copy still gets
   * processed: the frame is not lost (Simon, 1 December 2026).
   */
  lost: boolean
  /** From the bucket on: the frame's events, in the order they happened. */
  trace: TraceStep[]
}

export type PipelineRecord = {
  ticks: PipelineTick[]
  frames: FrameRecord[]
  /** The night's clock, for saying when a minute was (clockAt). */
  startsAt?: string
  /** Rule matches the night relied on, for the least-privilege star (scoring.ts). */
  matches: RuleMatch[]
}

type Pending = { frame: number; attempts: number; dueAt: number; throttledNoted: boolean }
/** A message in a queue: how often it failed, and the last kind of failure its story told. */
type Waiting = { frame: number; failures: number; told?: string; visibleAt: number }

/** A failure's kind, without its time: "function error", "can't process the object". */
const failureKind = (steps: TraceStep[]) =>
  steps
    .find((each) => each.result === 'fail')
    ?.ruleRef?.replace(/ \((minute \d+|\d{2}:\d{2})\)$/, '')

const atResource = (id: string) => ({ kind: 'resource' as const, id })
const step = (at: string, check: CheckKind, outcome: CheckOutcome): TraceStep => ({
  leg: 'event',
  at: atResource(at),
  check,
  ...outcome,
})

const nameOf = (scene: Scene, id: string) => findResource(scene, id)?.name ?? id

const SERVICE_NAMES: Partial<Record<Resource['kind'], string>> = {
  's3-bucket': 'S3 bucket',
  'sns-topic': 'SNS topic',
  'sqs-queue': 'SQS queue',
  'lambda-function': 'Lambda function',
  'dynamodb-table': 'DynamoDB table',
  'iam-role': 'IAM role',
}

/**
 * A resource named with its service, as the trace says it: the SQS queue "thumbnail-queue".
 * A beginner reads what the thing is; the name says which one.
 */
const typed = (scene: Scene, id: string): string => {
  const resource = findResource(scene, id)
  if (!resource) return `"${id}"`
  const service = SERVICE_NAMES[resource.kind]
  return service ? `the ${service} "${resource.name}"` : `"${resource.name}"`
}
const Typed = (scene: Scene, id: string): string => {
  const text = typed(scene, id)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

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
  const corruptNumbers = new Set(schedule.corruptFrames ?? [])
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
        arrivedAt: batch.atTick + (batch.perTick ? Math.floor(k / batch.perTick) : 0),
        upload,
        uploaded: upload.outcome === 'delivered' && bucket !== undefined,
        corrupt: corruptNumbers.has(frames.length + 1),
        recordedAt: {},
        storedAt: {},
        processedBy: {},
        deadLetteredAt: {},
        waitingIn: [],
        lostBy: [],
        lost: false,
        lostAt: {},
        trace: [],
      })
    }
  }
  const note = (frame: number, traceStep: TraceStep) => frames[frame]?.trace.push(traceStep)
  const at = (tick: number) => clockAt(schedule.startsAt, tick)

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
            explanation: `${Typed(scene, destination.id)} has no subscribers, so the message is delivered to nobody.`,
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
            explanation: `${Typed(scene, destination.id)} delivers a copy to ${typed(scene, subscriberId)}. Every subscriber gets its own copy.`,
          }),
        )
        deliver(subscriberId, frame, tick, seen)
      }
    } else if (destination?.kind === 'sqs-queue') {
      queues.get(destination.id)?.push({ frame, failures: 0, visibleAt: tick })
      note(
        frame,
        step(destination.id, 'queue', {
          result: 'pass',
          ruleRef: 'message waiting',
          explanation: destination.readBy
            ? `The message waits in ${typed(scene, destination.id)} for ${destination.readBy}. A queue keeps a message for 4 days by default.`
            : `The message waits in ${typed(scene, destination.id)} until something receives it. A queue keeps a message for 4 days by default.`,
        }),
      )
    } else if (destination?.kind === 'lambda-function') {
      pending.get(destination.id)?.push({ frame, attempts: 0, dueAt: tick, throttledNoted: false })
      note(
        frame,
        step(destination.id, 'invocation', {
          result: 'pass',
          ruleRef: 'asynchronous invocation',
          explanation: `${Typed(scene, destination.id)} is invoked asynchronously: Lambda puts the event in the function's own internal queue and runs it. If the function fails, Lambda retries twice and then discards the event.`,
        }),
      )
    }
  }

  // One run of a function on one frame: read it, process it, save the result to its
  // bucket and/or table. The steps are returned rather than noted, so a message failing
  // again each minute in a queue doesn't repeat its whole story every minute.
  const run = (
    fn: LambdaFunction,
    frame: number,
    tick: number,
  ): { ok: boolean; steps: TraceStep[] } => {
    const steps: TraceStep[] = []
    const role = fn.roleId ? findResourceOfKind(scene, 'iam-role', fn.roleId) : undefined
    const reads = fn.readsObject !== false
    if (reads) {
      const read = readStep(scene, fn, role, bucket)
      steps.push(read)
      if (read.result === 'fail') return { ok: false, steps }
    }
    const failure = schedule.failures.find(
      (each) => each.functionId === fn.id && each.fromTick <= tick && tick < each.toTick,
    )
    if (failure) {
      steps.push(
        step(fn.id, 'invocation', {
          result: 'fail',
          ruleRef: `function error (${at(tick)})`,
          explanation: `${Typed(scene, fn.id)} failed at ${at(tick)}: ${failure.reason ?? 'the service it calls is down'}.`,
        }),
      )
      return { ok: false, steps }
    }
    const done = frames[frame]
    if (reads && done?.corrupt) {
      steps.push(
        step(fn.id, 'invocation', {
          result: 'fail',
          ruleRef: `can't process the object (${at(tick)})`,
          explanation: `${Typed(scene, fn.id)} can't process ${done.label}: ${schedule.corruptReason ?? 'the file is damaged'}. It fails the same way every time.`,
        }),
      )
      return { ok: false, steps }
    }
    if (fn.outputBucketId === undefined && fn.tableId === undefined) {
      steps.push(
        step(fn.id, 'invocation', {
          result: 'fail',
          ruleRef: 'nowhere to save',
          explanation: `${Typed(scene, fn.id)} processed the frame but was given nowhere to save the result. A function saves a file, such as a thumbnail, to an S3 bucket (its output bucket), and a record to a DynamoDB table: choose where this one saves.`,
        }),
      )
      return { ok: false, steps }
    }
    if (fn.outputBucketId !== undefined) {
      const save = saveStep(scene, fn, role, fn.outputBucketId)
      steps.push(save)
      if (save.result === 'fail') return { ok: false, steps }
      if (done) done.storedAt[fn.outputBucketId] = tick
      steps.push(
        step(fn.outputBucketId, 'delivery', {
          result: 'pass',
          ruleRef: `saved (${at(tick)})`,
          explanation: `${Typed(scene, fn.id)} processed ${done?.label ?? 'the frame'} and saved the result to ${typed(scene, fn.outputBucketId)} at ${at(tick)}.`,
        }),
      )
    }
    if (fn.tableId !== undefined) {
      const write = writeStep(scene, fn, role)
      steps.push(write)
      if (write.result === 'fail') return { ok: false, steps }
      if (done) done.recordedAt[fn.tableId] = tick
      steps.push(
        step(fn.tableId, 'delivery', {
          result: 'pass',
          ruleRef: `record written (${at(tick)})`,
          explanation: `${Typed(scene, fn.id)} ${fn.outputBucketId !== undefined ? 'recorded' : 'processed'} ${done?.label ?? 'the frame'} in ${typed(scene, fn.tableId)} at ${at(tick)}.`,
        }),
      )
    }
    if (done) done.processedBy[fn.id] = tick
    return { ok: true, steps }
  }

  const ticks: PipelineTick[] = []
  const alarmState = new Map<string, AlarmStatus>()
  for (const alarm of resourcesOfKind(scene, 'cloudwatch-alarm')) alarmState.set(alarm.id, 'OK')

  for (let tick = 0; tick < schedule.ticks; tick++) {
    const written: Record<string, number> = {}
    const moved: Record<string, number> = {}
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
            explanation: `S3 stored ${frame.label}, but ${typed(scene, bucketId)} has no event notification, so nothing hears about it.`,
          }),
        )
        continue
      }
      note(
        frame.index,
        step(bucket.id, 'notification', {
          result: 'pass',
          ruleRef: `event notification → ${nameOf(scene, first.destinationId)}`,
          explanation: `S3 stored ${frame.label} in ${typed(scene, bucket.id)} and sent an event to ${typed(scene, first.destinationId)}.`,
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
        if (!ok) return
        for (const id of [fn.tableId, fn.outputBucketId])
          if (id !== undefined) written[id] = (written[id] ?? 0) + 1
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
                explanation: `${Typed(scene, fn.id)} was busy: its reserved concurrency lets it run ${fn.concurrency} at a time. Lambda keeps a throttled event and tries again, for up to 6 hours.`,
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
              explanation: `Lambda tried ${typed(scene, fn.id)} three times on this event (the first try and two retries), then discarded it. Nothing keeps an event Lambda gives up on.`,
            }),
          )
        } else {
          event.dueAt = tick + delay
          note(
            event.frame,
            step(fn.id, 'invocation', {
              result: 'pass',
              ruleRef: `retry ${event.attempts} at ${at(tick + delay)}`,
              explanation: `Lambda will retry the event at ${at(tick + delay)}.`,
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
          // Only messages not hidden by an earlier receive's visibility timeout.
          const received = waiting.filter((message) => message.visibleAt <= tick).slice(0, budget)
          budget -= received.length
          const queue = findResourceOfKind(scene, 'sqs-queue', fn.triggerQueueId)
          const hidden = queue?.visibilityTimeoutMinutes ?? 1
          const redrive = queue?.redrive
          const deadLetter = redrive
            ? findResourceOfKind(scene, 'sqs-queue', redrive.deadLetterQueueId)
            : undefined
          for (const message of received) {
            const { ok, steps } = run(fn, message.frame, tick)
            record(ok)
            const first = message.failures === 0
            if (!ok) {
              message.failures++
              message.visibleAt = tick + hidden
            }
            const setAside =
              !ok &&
              redrive !== undefined &&
              deadLetter !== undefined &&
              message.failures >= redrive.maxReceiveCount
            const kind = ok ? undefined : failureKind(steps)
            // A later failure of a new kind (the outage over, the file still broken) is told
            // once, so the story says why the message keeps coming back.
            const newKind = !first && !ok && kind !== message.told
            if (!ok) message.told = kind
            if (newKind) {
              const failed = steps.find((each) => each.result === 'fail')
              if (failed) note(message.frame, failed)
            }
            if (first) {
              // The first time: the whole story, success or failure.
              note(message.frame, receive)
              for (const each of steps) note(message.frame, each)
              if (!ok && !setAside)
                note(
                  message.frame,
                  step(fn.triggerQueueId, 'queue', {
                    result: 'pass',
                    ruleRef: 'back in the queue',
                    explanation: `${Typed(scene, fn.id)} didn't finish, so it didn't delete the message. It becomes visible in the queue again ${hidden === 1 ? 'when its visibility timeout runs out' : `after the queue's visibility timeout, ${hidden} minutes`}, and is received again.`,
                  }),
                )
            } else if (ok) {
              // After failed tries: only how it ended.
              note(
                message.frame,
                step(fn.triggerQueueId, 'queue', {
                  result: 'pass',
                  ruleRef: `received again (${at(tick)})`,
                  explanation: `${Typed(scene, fn.id)} received the message again at ${at(tick)}, after ${message.failures} failed ${message.failures === 1 ? 'try' : 'tries'}.`,
                }),
              )
              for (const each of steps) note(message.frame, each)
            }
            if (ok) waiting.splice(waiting.indexOf(message), 1)
            else if (setAside && redrive && deadLetter) {
              // The redrive policy: received maxReceiveCount times without being processed,
              // the message moves to the dead-letter queue.
              waiting.splice(waiting.indexOf(message), 1)
              queues
                .get(deadLetter.id)
                ?.push({ frame: message.frame, failures: 0, visibleAt: tick })
              moved[deadLetter.id] = (moved[deadLetter.id] ?? 0) + 1
              const kept = frames[message.frame]
              if (kept) kept.deadLetteredAt[deadLetter.id] = tick
              const why = steps.find((each) => each.result === 'fail')?.explanation
              note(
                message.frame,
                step(fn.triggerQueueId, 'queue', {
                  result: 'pass',
                  ruleRef: `moved to the dead-letter queue (${at(tick)})`,
                  explanation: `${first || newKind ? '' : `The last try failed too (${at(tick)}): ${why ?? 'the function failed'} `}Received ${message.failures} ${message.failures === 1 ? 'time' : 'times'} without being processed, so the redrive policy on ${typed(scene, fn.triggerQueueId)} (maxReceiveCount ${redrive.maxReceiveCount}) moves it to the dead-letter queue "${deadLetter.name}".`,
                }),
              )
            }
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
      moved,
      discarded,
      alarms,
      rang,
    })
  }

  // The night is over: say where each message still waiting is, and why.
  const readerOf = (queueId: string) => findResourceOfKind(scene, 'sqs-queue', queueId)?.readBy
  const deadLetterQueues = new Set(
    resourcesOfKind(scene, 'sqs-queue').flatMap((queue) => queue.redrive?.deadLetterQueueId ?? []),
  )
  for (const [queueId, waiting] of queues) {
    const consumer = functions.find((fn) => fn.triggerQueueId === queueId)
    for (const message of waiting) {
      const frame = frames[message.frame]
      frame?.waitingIn.push(queueId)
      if (deadLetterQueues.has(queueId) && !consumer) {
        note(
          message.frame,
          step(queueId, 'queue', {
            result: 'pass',
            ruleRef: 'kept in the dead-letter queue',
            explanation: `The message waits in the dead-letter queue "${nameOf(scene, queueId)}" for ${readerOf(queueId) ?? 'a person'}. Fix what made it fail, then redrive it to its source queue, and it is processed again.`,
          }),
        )
        continue
      }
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
                ? `The message is still waiting in ${typed(scene, queueId)} when the night ends: ${typed(scene, consumer.id)} had not got to it yet. Nothing is lost; it will be received.`
                : readerOf(queueId)
                  ? `The message is kept in ${typed(scene, queueId)} for ${readerOf(queueId)}: nothing in the sky reads this queue, so it fills through the night by design.`
                  : `The message is still in ${typed(scene, queueId)} when the night ends. Nothing in the sky receives from this queue: it waits for whoever reads it.`,
            }),
      )
    }
  }

  // Which frames are lost: a function's event discarded, and no other copy of it was
  // processed by that function, waits in its queue, or was set aside in its dead-letter
  // queue. Each discarded frame's story ends by saying which.
  for (const frame of frames) {
    if (frame.lostBy.length === 0) continue
    const keptFor = (fnId: string): 'processed' | 'waiting' | 'set aside' | null => {
      if (frame.processedBy[fnId] !== undefined) return 'processed'
      const queueId = findResourceOfKind(scene, 'lambda-function', fnId)?.triggerQueueId
      if (queueId === undefined) return null
      if (frame.waitingIn.includes(queueId)) return 'waiting'
      const deadLetterId = findResourceOfKind(scene, 'sqs-queue', queueId)?.redrive
        ?.deadLetterQueueId
      if (deadLetterId !== undefined && frame.deadLetteredAt[deadLetterId] !== undefined)
        return 'set aside'
      return null
    }
    const unkept = frame.lostBy.find((fnId) => keptFor(fnId) === null)
    frame.lost = unkept !== undefined
    const fnId = unkept ?? frame.lostBy[0] ?? ''
    const queueId = findResourceOfKind(scene, 'lambda-function', fnId)?.triggerQueueId
    const kept = keptFor(fnId)
    note(
      frame.index,
      frame.lost
        ? step(fnId, 'invocation', {
            result: 'fail',
            ruleRef: 'frame lost',
            explanation: `${frame.label} is lost: Lambda discarded its event for ${typed(scene, fnId)}, and nothing else kept a copy, so the function never processed it.`,
          })
        : step(fnId, 'invocation', {
            result: 'pass',
            ruleRef: 'a second copy made the record',
            explanation: `${frame.label} is not lost: the copy of its event in ${queueId ? typed(scene, queueId) : 'a queue'} ${kept === 'processed' ? 'was processed' : kept === 'waiting' ? 'is still waiting to be received' : 'was set aside in the dead-letter queue'}. ${Typed(scene, fnId)} gets every event twice, directly from a topic and through its queue: unsubscribe it from the topic, and the queue alone delivers each frame once.`,
          }),
    )
  }

  // Every statement that would have allowed a step on its own counts (ADR 0041).
  const matches = frames
    .flatMap((frame) => frame.trace)
    .filter((each) => each.result === 'pass' && each.matched !== undefined)
    .flatMap((each) => each.allowedBy ?? [each.matched as RuleMatch])
  return { ticks, frames, matches, ...(schedule.startsAt ? { startsAt: schedule.startsAt } : {}) }
}

/** The function's execution role reads the new frame from the bucket that sent the event. */
function readStep(
  scene: Scene,
  fn: LambdaFunction,
  role: IamRole | undefined,
  bucket: S3Bucket | undefined,
): TraceStep {
  if (!bucket)
    return step(fn.id, 'iam', {
      result: 'fail',
      explanation: `${Typed(scene, fn.id)} has no bucket to read the frame from.`,
    })
  if (!role)
    return step(bucket.id, 'iam', {
      result: 'fail',
      ruleRef: 'no execution role',
      explanation: `${Typed(scene, fn.id)} has no execution role, so it has no permission to read the frame from ${typed(scene, bucket.id)}. In AWS a function always runs with one.`,
    })
  const { check, ...outcome } = evaluateBucketAccess(
    bucket,
    {
      kind: 'role',
      role,
      description: `the execution role "${role.name}" of ${typed(scene, fn.id)}`,
    },
    's3:Read',
  )
  return step(bucket.id, check, outcome)
}

/** The function writes the frame's record to its table, with its execution role. */
function writeStep(scene: Scene, fn: LambdaFunction, role: IamRole | undefined): TraceStep {
  const table = fn.tableId ? findResourceOfKind(scene, 'dynamodb-table', fn.tableId) : undefined
  if (!table)
    return step(fn.id, 'invocation', {
      result: 'fail',
      ruleRef: 'no table',
      explanation: `${Typed(scene, fn.id)} processed the frame but has no DynamoDB table to write its record to.`,
    })
  return step(table.id, 'iam', roleAllows(scene, role, fn, 'dynamodb:Write', table.id))
}

/**
 * Whether a new object in `bucket` would, by its event notifications, end up invoking
 * the function: through topics, queues their functions poll, or directly.
 */
/**
 * Whether the bucket's new-object events reach this resource: directly, through a topic's
 * subscriptions, or through a queue to the functions polling it. Used for the loop check,
 * and for the narrator's "the bucket tells the queue" step (predicate bucket-events-reach).
 */
export function eventsReach(scene: Scene, bucket: S3Bucket, targetId: string): boolean {
  const seen = new Set<string>()
  const queue = (bucket.notifications ?? []).map((each) => each.destinationId)
  while (queue.length > 0) {
    const id = queue.shift() as string
    if (seen.has(id)) continue
    seen.add(id)
    if (id === targetId) return true
    const resource = findResource(scene, id)
    if (resource?.kind === 'sns-topic') queue.push(...resource.subscriptionIds)
    if (resource?.kind === 'sqs-queue')
      for (const fn of resourcesOfKind(scene, 'lambda-function'))
        if (fn.triggerQueueId === id) queue.push(fn.id)
  }
  return false
}

/**
 * The function saves its result to its output bucket, with its execution role. Saving into
 * a bucket whose events trigger the function is a recursive loop: each save triggers it
 * again. Lambda detects such loops between functions, SQS, S3 and SNS and stops them:
 * https://docs.aws.amazon.com/lambda/latest/dg/invocation-recursion.html
 */
function saveStep(
  scene: Scene,
  fn: LambdaFunction,
  role: IamRole | undefined,
  bucketId: string,
): TraceStep {
  const bucket = findResourceOfKind(scene, 's3-bucket', bucketId)
  if (!bucket)
    return step(fn.id, 'invocation', {
      result: 'fail',
      ruleRef: 'no output bucket',
      explanation: `${Typed(scene, fn.id)} has no bucket to save its result to.`,
    })
  if (eventsReach(scene, bucket, fn.id))
    return step(bucket.id, 'invocation', {
      result: 'fail',
      ruleRef: 'recursive loop',
      explanation: `Saving into ${typed(scene, bucket.id)} would send a new event that triggers ${typed(scene, fn.id)} again, and again: a recursive loop. Lambda detects a loop like this and stops it after about 16 invocations. Save the result to a different bucket.`,
    })
  if (!role)
    return step(bucket.id, 'iam', {
      result: 'fail',
      ruleRef: 'no execution role',
      explanation: `${Typed(scene, fn.id)} has no execution role, so it has no permission to save to ${typed(scene, bucket.id)}.`,
    })
  const { check, ...outcome } = evaluateBucketAccess(
    bucket,
    {
      kind: 'role',
      role,
      description: `the execution role "${role.name}" of ${typed(scene, fn.id)}`,
    },
    's3:Write',
  )
  return step(bucket.id, check, outcome)
}

/** Lambda polls the queue with the function's execution role (the event source mapping). */
function receiveStep(
  scene: Scene,
  fn: LambdaFunction,
  role: IamRole | undefined,
  queueId: string,
): TraceStep {
  const outcome = roleAllows(scene, role, fn, 'sqs:Receive', queueId)
  return step(queueId, 'iam', {
    ...outcome,
    explanation:
      outcome.result === 'pass'
        ? `${outcome.explanation} Lambda polls the queue with it and hands the message to ${typed(scene, fn.id)}.`
        : `${outcome.explanation} Lambda polls the queue with the function's role, so it can't receive the messages, which wait. (AWS checks this when the trigger is created.)`,
  })
}

/** What the function's execution role says about one action on one resource. */
function roleAllows(
  scene: Scene,
  role: IamRole | undefined,
  fn: LambdaFunction,
  action: ServiceAction,
  resourceId: string,
): CheckOutcome {
  const target = typed(scene, resourceId)
  if (!role)
    return {
      result: 'fail',
      ruleRef: 'no execution role',
      explanation: `${Typed(scene, fn.id)} has no execution role, so it may not use ${action} on ${target}.`,
    }
  const theRole = `The execution role "${role.name}" of ${typed(scene, fn.id)}`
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
      allowedBy: allowingStatements(role, decision, action, resourceId),
      explanation: `${theRole} allows ${action} on ${target}.`,
    }
  if (decision.verdict === 'explicit-deny')
    return {
      result: 'fail',
      ruleRef: `role "${role.name}": explicit deny`,
      explanation: `${theRole} explicitly denies ${action} on ${target}. An explicit deny overrides every allow.`,
    }
  return {
    result: 'fail',
    ruleRef: 'implicit deny',
    explanation: `${theRole} does not allow ${action} on ${target}. IAM denies anything that is not explicitly allowed: add ${action} on "${nameOf(scene, resourceId)}" to the role.`,
  }
}
