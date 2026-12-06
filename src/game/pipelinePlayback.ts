// Playing the night's pipeline in the sky (Level 11, ADR 0027): after the kites land,
// the night runs minute by minute. Messages rain along the connections, queues fill and
// drain, a failing function greys, and the weather station's bell rings on an alarm.
// Everything here is read from the engine's PipelineRecord; nothing is re-derived.

import { resourcesOfKind, type PipelineRecord, type PipelineTick, type Scene } from '../engine'

/** How long one minute of the night lasts on screen when something happens, in milliseconds. */
export const NIGHT_MINUTE = 320
/** The quickest a quiet minute passes, in a long night. */
const QUIET_MINUTE_FLOOR = 30
/** About how long a long night's quiet minutes take altogether. */
const QUIET_NIGHT = 12000
/** Minutes before and after something happens that play at full length too. */
const LEAD_IN = 2
const LEAD_OUT = 3
/** A pause after the last minute, so the night's end can be seen before the run ends. */
const NIGHT_SETTLE = 1400

/**
 * How long each minute of the night lasts on screen (ADR 0033). A short night plays every
 * minute at NIGHT_MINUTE. A long one, Level 11's eight hours, plays its quiet minutes fast
 * and slows to NIGHT_MINUTE around anything that happens: a function failing, an event
 * discarded, a message moved to a dead-letter queue, an alarm ringing, or a backlog in a
 * queue a function reads (two or more waiting). Kept per record: render asks every frame.
 */
const durations = new WeakMap<PipelineRecord, { each: number[]; starts: number[] }>()
function minutesOf(record: PipelineRecord, scene: Scene): { each: number[]; starts: number[] } {
  const known = durations.get(record)
  if (known) return known
  const ticks = record.ticks
  const quiet = Math.min(
    NIGHT_MINUTE,
    Math.max(QUIET_MINUTE_FLOOR, QUIET_NIGHT / Math.max(1, ticks.length)),
  )
  const read = new Set(
    resourcesOfKind(scene, 'lambda-function').flatMap((fn) =>
      fn.triggerQueueId === undefined ? [] : [fn.triggerQueueId],
    ),
  )
  const eventful = ticks.map(
    (tick) =>
      tick.failing.length > 0 ||
      tick.discarded > 0 ||
      tick.rang.length > 0 ||
      Object.values(tick.moved).some((count) => count > 0) ||
      Object.entries(tick.depths).some(([id, depth]) => read.has(id) && depth >= 2),
  )
  const each = ticks.map((_, index) => {
    for (let near = index - LEAD_OUT; near <= index + LEAD_IN; near++)
      if (eventful[near]) return NIGHT_MINUTE
    return quiet
  })
  const starts: number[] = []
  let total = 0
  for (const length of each) {
    starts.push(total)
    total += length
  }
  const result = { each, starts }
  durations.set(record, result)
  return result
}

/** How long the night lasts on screen, with the pause at the end. */
export function nightDuration(record: PipelineRecord | null, scene: Scene): number {
  if (!record || record.ticks.length === 0) return 0
  const { each, starts } = minutesOf(record, scene)
  return (starts[starts.length - 1] ?? 0) + (each[each.length - 1] ?? 0) + NIGHT_SETTLE
}

export type NightFrame = {
  minute: number
  /** 0 to 1 through the minute. */
  progress: number
  tick: PipelineTick
  /** The night is over: the sky shows how it ended. */
  done: boolean
}

/**
 * The minute on show `time` milliseconds into the night. Infinity is the night over (a
 * landed run); a negative time, before the night starts, gives null.
 */
export function nightFrameAt(
  record: PipelineRecord,
  time: number,
  scene: Scene,
): NightFrame | null {
  const last = record.ticks.length - 1
  if (last < 0 || time < 0) return null
  const finite = Number.isFinite(time)
  const { each, starts } = minutesOf(record, scene)
  // The last minute starting at or before `time` (a binary search: 490 minutes, every frame).
  let minute = last
  if (finite) {
    let low = 0
    let high = last
    while (low < high) {
      const middle = Math.ceil((low + high) / 2)
      if ((starts[middle] ?? 0) <= time) low = middle
      else high = middle - 1
    }
    minute = low
  }
  const tick = record.ticks[minute]
  if (!tick) return null
  const start = starts[minute] ?? 0
  const length = each[minute] ?? NIGHT_MINUTE
  const end = (starts[last] ?? 0) + (each[last] ?? 0)
  return {
    minute,
    progress: finite ? Math.min(1, (time - start) / length) : 1,
    tick,
    done: !finite || time >= end,
  }
}

export type PipelineLinkKind =
  'event' | 'subscription' | 'trigger' | 'write' | 'redrive' | 'watch' | 'notify'
export type PipelineLink = { kind: PipelineLinkKind; fromId: string; toId: string }

/** Every connection in the pipeline, in the direction messages travel. */
export function pipelineLinks(scene: Scene): PipelineLink[] {
  const links: PipelineLink[] = []
  for (const bucket of resourcesOfKind(scene, 's3-bucket'))
    for (const notification of bucket.notifications ?? [])
      links.push({ kind: 'event', fromId: bucket.id, toId: notification.destinationId })
  for (const topic of resourcesOfKind(scene, 'sns-topic'))
    for (const id of topic.subscriptionIds)
      links.push({ kind: 'subscription', fromId: topic.id, toId: id })
  for (const queue of resourcesOfKind(scene, 'sqs-queue'))
    if (queue.redrive)
      links.push({ kind: 'redrive', fromId: queue.id, toId: queue.redrive.deadLetterQueueId })
  for (const fn of resourcesOfKind(scene, 'lambda-function')) {
    if (fn.triggerQueueId) links.push({ kind: 'trigger', fromId: fn.triggerQueueId, toId: fn.id })
    if (fn.tableId) links.push({ kind: 'write', fromId: fn.id, toId: fn.tableId })
    if (fn.outputBucketId) links.push({ kind: 'write', fromId: fn.id, toId: fn.outputBucketId })
  }
  for (const alarm of resourcesOfKind(scene, 'cloudwatch-alarm')) {
    if (alarm.queueId) links.push({ kind: 'watch', fromId: alarm.id, toId: alarm.queueId })
    if (alarm.topicId) links.push({ kind: 'notify', fromId: alarm.id, toId: alarm.topicId })
  }
  return links
}

export const linkKey = (link: PipelineLink) => `${link.fromId}>${link.toId}`

/**
 * How many messages travel each link in `minute`, for the rain: the frames that arrived
 * go from the bucket and on through the topic; what a function wrote went from its queue
 * and into its table. Watching and notifying carry no messages.
 */
export function linkTraffic(
  scene: Scene,
  record: PipelineRecord,
  minute: number,
): Map<string, number> {
  const tick = record.ticks[minute]
  const traffic = new Map<string, number>()
  if (!tick) return traffic
  const fanned = new Set<string>()
  for (const link of pipelineLinks(scene)) {
    if (link.kind === 'event') {
      traffic.set(linkKey(link), tick.arrived)
      fanned.add(link.toId)
    }
  }
  for (const link of pipelineLinks(scene)) {
    if (link.kind === 'subscription' && fanned.has(link.fromId))
      traffic.set(linkKey(link), tick.arrived)
    if (link.kind === 'trigger') {
      // What the function finished this minute: one save or record per frame.
      const fn = resourcesOfKind(scene, 'lambda-function').find((each) => each.id === link.toId)
      const target = fn?.outputBucketId ?? fn?.tableId
      traffic.set(linkKey(link), target ? (tick.written[target] ?? 0) : 0)
    }
    if (link.kind === 'write') traffic.set(linkKey(link), tick.written[link.toId] ?? 0)
    if (link.kind === 'redrive') traffic.set(linkKey(link), tick.moved[link.toId] ?? 0)
  }
  return traffic
}

/**
 * Results saved to each table and output bucket, and events discarded, up to and
 * including `minute`.
 */
export function totalsUpTo(
  record: PipelineRecord,
  minute: number,
): { written: Record<string, number>; discarded: number } {
  const written: Record<string, number> = {}
  let discarded = 0
  for (const tick of record.ticks.slice(0, minute + 1)) {
    for (const [table, count] of Object.entries(tick.written))
      written[table] = (written[table] ?? 0) + count
    discarded += tick.discarded
  }
  return { written, discarded }
}

/** Is an alarm's bell swinging? It rings for the minute it went into ALARM, and the next. */
export function bellRinging(record: PipelineRecord, alarmId: string, minute: number): boolean {
  return [minute, minute - 1].some((each) => record.ticks[each]?.rang.includes(alarmId) ?? false)
}

// ---------------------------------------------------------------------------
// The weather station's log of the night (Simon, Level 12: "every event, however small")
// ---------------------------------------------------------------------------

/** One line of the night's log: the same shape as the crowd's (crowdPlayback.ts, LogEntry). */
export type PipelineLogEntry = {
  minute: number
  text: string
  kind: 'crowd' | 'alarm' | 'timeout' | 'info' | 'queue' | 'work'
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/**
 * CloudWatch's log of the night, minute by minute: frames arriving, queues filling and
 * emptying, functions failing and recovering, results saved, messages moved to a
 * dead-letter queue, events discarded, and alarms changing state. A minute in which
 * nothing changed has no line.
 */
export function pipelineLog(record: PipelineRecord, scene: Scene): PipelineLogEntry[] {
  const nameOf = (id: string) => scene.resources.find((each) => each.id === id)?.name ?? id
  const outputs = new Set(
    resourcesOfKind(scene, 'lambda-function').flatMap((fn) =>
      fn.outputBucketId ? [fn.outputBucketId] : [],
    ),
  )
  const into = pipelineLinks(scene).find((link) => link.kind === 'event')?.fromId
  const entries: PipelineLogEntry[] = []
  record.ticks.forEach((tick, minute) => {
    const previous = minute > 0 ? record.ticks[minute - 1]! : null
    if (tick.arrived > 0)
      entries.push({
        minute,
        kind: 'crowd',
        text: `${count(tick.arrived, 'frame')} arrive${tick.arrived === 1 ? 's' : ''}${into ? ` in ${nameOf(into)}` : ''}`,
      })
    for (const id of tick.failing)
      if (!previous?.failing.includes(id))
        entries.push({ minute, kind: 'timeout', text: `${nameOf(id)} starts failing` })
    for (const id of previous?.failing ?? [])
      if (!tick.failing.includes(id))
        entries.push({ minute, kind: 'info', text: `${nameOf(id)} works again` })
    for (const [id, saved] of Object.entries(tick.written))
      if (saved > 0)
        entries.push({
          minute,
          kind: 'work',
          text: `${count(saved, outputs.has(id) ? 'result' : 'record')} saved to ${nameOf(id)}`,
        })
    for (const [id, moved] of Object.entries(tick.moved))
      if (moved > 0)
        entries.push({
          minute,
          kind: 'timeout',
          text: `${count(moved, 'message')} moved to ${nameOf(id)} after too many failed receives`,
        })
    if (tick.discarded > 0)
      entries.push({
        minute,
        kind: 'timeout',
        text: `${count(tick.discarded, 'event')} discarded after the retries ran out`,
      })
    for (const [id, depth] of Object.entries(tick.depths)) {
      const before = previous?.depths[id] ?? 0
      if (depth === before) continue
      entries.push({
        minute,
        kind: 'queue',
        text:
          depth === 0
            ? `${nameOf(id)} is empty`
            : `${nameOf(id)}: ${count(depth, 'message')} waiting`,
      })
    }
    for (const [id, status] of Object.entries(tick.alarms)) {
      const before = previous?.alarms[id] ?? 'OK'
      if (status === before) continue
      const alarm = resourcesOfKind(scene, 'cloudwatch-alarm').find((each) => each.id === id)
      const topic = alarm?.topicId
        ? resourcesOfKind(scene, 'sns-topic').find((each) => each.id === alarm.topicId)
        : undefined
      const people = topic?.subscribedPeople ?? []
      entries.push({
        minute,
        kind: 'alarm',
        text:
          status === 'ALARM'
            ? `ALARM: ${nameOf(id)}${topic ? `. ${nameOf(topic.id)} notifies its subscribers${people.length > 0 ? `, by text to ${people.join(' and ')}` : ''}` : ''}`
            : `OK: ${nameOf(id)}`,
      })
    }
  })
  return entries
}
