// Playing the night's pipeline in the sky (Level 11, ADR 0027): after the kites land,
// the night runs minute by minute. Messages rain along the connections, queues fill and
// drain, a failing function greys, and the weather station's bell rings on an alarm.
// Everything here is read from the engine's PipelineRecord; nothing is re-derived.

import { resourcesOfKind, type PipelineRecord, type PipelineTick, type Scene } from '../engine'

/** How long one minute of the night lasts on screen, in milliseconds. */
export const NIGHT_MINUTE = 320
/** A pause after the last minute, so the night's end can be seen before the run ends. */
const NIGHT_SETTLE = 1400

export function nightDuration(record: PipelineRecord | null): number {
  return record && record.ticks.length > 0 ? record.ticks.length * NIGHT_MINUTE + NIGHT_SETTLE : 0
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
export function nightFrameAt(record: PipelineRecord, time: number): NightFrame | null {
  const last = record.ticks.length - 1
  if (last < 0 || time < 0) return null
  const finite = Number.isFinite(time)
  const minute = finite ? Math.min(last, Math.floor(time / NIGHT_MINUTE)) : last
  const tick = record.ticks[minute]
  if (!tick) return null
  return {
    minute,
    progress: finite ? Math.min(1, time / NIGHT_MINUTE - minute) : 1,
    tick,
    done: !finite || time >= record.ticks.length * NIGHT_MINUTE,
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
