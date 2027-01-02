// Crowd playback: turns the engine's crowd record into what the sky shows at time t.
//
// Nothing here decides what happens to a kite. The engine's record says, for every
// tick (one CloudWatch minute), how many Cloudlings are there, how many kites were
// answered or timed out, how many instances are serving or launching, and what the
// alarms did. This file only places those numbers on the ground and on the clock, as
// pure functions, so the same run always plays the same way and reduced-motion mode
// can simply ask for the last frame.
//
// The pace is deliberately slow (ADR 0012): a minute lasts 1.25 s on screen, and the
// level's groups arrive four minutes (5 s) apart. Each Cloudling keeps one kite up for
// as long as it stays, on a long string all the way to the load balancer, as kites
// reach their cloud in every other level (ADR 0013). First come, first served: a kite that
// connects stays connected, and rain falls on its Cloudling for as long as it does; one that
// arrives to no room is turned away, falls to the ground, and rises again if room is made
// (ADR 0078). New arrivals walk on and send their kites up as their first minute begins;
// leavers reel their kites in and walk off.

import {
  clockAt,
  failingStep,
  LAUNCH_TICKS,
  type AvailabilityZone,
  type CrowdRecord,
  type FlowOutcome,
  type Scene,
  type TickRecord,
} from '../engine'
import type { Kite } from '../levels'
import {
  cloudlingPosition,
  databaseRect,
  positionOfRef,
  SKY,
  type Point,
  type Rect,
  type SceneLayout,
} from './layout'
import { SHOWER_DELAY, SHOWER_FADE, SHOWER_LENGTH } from './playback'
import type { SoundId } from './sound'

/** How long one simulation tick (one CloudWatch minute) lasts on screen, in milliseconds. */
export const TICK_DURATION = 1250
/** A pause after the last minute, so the final state can be seen before the run ends. */
const SETTLE_DURATION = 1500
/** The same after a day that never changed: its first minute showed it all (`isSteady`). */
const STEADY_SETTLE = 300
/** Minutes a newcomer spends walking on and sending its kite up before it counts. */
export const WALK_TICKS = 2
/** Minutes a kite takes to float from its Cloudling's hand up to the load balancer, or to be reeled in. */
export const RISE_TICKS = 0.6
/** Share of a minute a kite takes to fall when it is knocked loose, or to rise again. */
export const FALL = 0.5
/**
 * A group comes and goes together, but not in step: each of its kites goes up, and is reeled
 * in, up to this share of a minute after the first, so the rain swells and thins.
 */
const STRAGGLE = 0.4
const straggle = (member: number): number => ((member * 0.618034) % 1) * STRAGGLE
/** Within a minute: kites rise or sag, and the dial's needle moves, until this fraction. */
export const SETTLE = 0.35
/**
 * Within a minute: when CloudWatch's alarm changes state, the bell rings and the group
 * starts or removes instances. Its decisions are taken on the minute's CPU.
 */
export const ALARM_AT = 0.55

export type CrowdFate = 'delivered' | 'timed-out' | 'blocked'

export function crowdRunDuration(record: CrowdRecord): number {
  return playedTicks(record) * TICK_DURATION + settleOf(record)
}

const settleOf = (record: CrowdRecord): number =>
  isSteady(record) ? STEADY_SETTLE : SETTLE_DURATION

/**
 * Once the day has settled, the minutes still shown: the one it settled in, when the
 * kites fall, and this many more, so they are seen to stay down.
 */
export const SETTLED_TICKS = 2
/** A day is cut short only when that saves at least this many minutes. */
const SHORTEST_CUT = 4

/** A minute's state, without the journeys (which take turns between targets). */
const stateOf = (tick: TickRecord): string =>
  JSON.stringify({
    ...tick,
    tick: 0,
    served: tick.served.outcome,
    stopped: tick.stopped?.outcome ?? null,
    timedOut: tick.timedOut !== null,
  })

/**
 * The minute from which the day has settled: no kite is answered, and nothing changes
 * from then to the end (no zone, database, fleet or crowd change, no new outcome).
 * Null if the day never settles.
 */
export function settledFrom(record: CrowdRecord): number | null {
  const last = record.ticks.at(-1)
  // The back-soon page answers too (Level 12): a night that ends on it isn't over.
  if (!last || last.delivered > 0 || last.backSoon > 0 || last.demand === 0) return null
  const state = stateOf(last)
  let from = record.ticks.length - 1
  while (from > 0 && stateOf(record.ticks[from - 1]!) === state) from--
  return from
}

/**
 * How many minutes of the day are played on screen (Simon, 25 November 2026): "after
 * the kites drop to the ground the simulation is over anyway". When the day settles
 * with nothing answered (a storm took everything down and nothing can come back), the
 * run ends SETTLED_TICKS after it settled, and the narrator moves on. The engine's
 * record, and every objective judged on it, still covers the whole day; the weather
 * station says that the rest of the day went the same way.
 */
export function playedTicks(record: CrowdRecord): number {
  // Asked every frame by the clock; a record never changes, so remember the answer.
  const known = playedCache.get(record)
  if (known !== undefined) return known
  const from = settledFrom(record)
  const cut = from === null ? record.ticks.length : from + 1 + SETTLED_TICKS
  const played = record.ticks.length - cut >= SHORTEST_CUT ? cut : record.ticks.length
  playedCache.set(record, played)
  return played
}
const playedCache = new WeakMap<CrowdRecord, number>()

/**
 * Whether a day is the same from its first minute to its last, its kites answered (Level
 * 4's week of uploads). One shower tells its whole story, so its other minutes hurry by, and
 * the run lands as that shower ends (ADR 0075). Simon, 31 December 2026: "Rain from internet
 * gateway, then deluge, celebration, done."
 */
export function isSteady(record: CrowdRecord): boolean {
  const known = steadyCache.get(record)
  if (known !== undefined) return known
  const [first, ...rest] = record.ticks
  const steady =
    first !== undefined &&
    rest.length > 0 &&
    first.delivered > 0 &&
    !isLongNight(record) &&
    rest.every((tick) => stateOf(tick) === stateOf(first))
  steadyCache.set(record, steady)
  return steady
}
const steadyCache = new WeakMap<CrowdRecord, boolean>()

/** When the first shower of a crowd's run ends, its kites having gone up with the first minute. */
const FIRST_SHOWER_ENDS = RISE_TICKS * TICK_DURATION + SHOWER_DELAY + SHOWER_LENGTH

/**
 * How long an eventful minute lasts on screen. A storm's story (the zone fails, the
 * database fails over, the group replaces what it lost) happens in a few minutes, and
 * at one minute every 1.25 s it would be over before it could be read. So those
 * minutes play slower, like a replay: the level is not a race.
 */
export const HELD_MINUTE_DURATION = 3 * TICK_DURATION

/**
 * The minutes that play slower (HELD_MINUTE_DURATION): a zone fails, a database changes
 * state or is failing over, or, during a storm, a group launches replacements or its
 * serving instances change. A day with no storm and no database has none.
 */
export function heldMinutes(record: CrowdRecord): number[] {
  const played = playedTicks(record)
  const serving = (tick: TickRecord) =>
    tick.fleets.map((fleet) => fleet.zones.a.serving + fleet.zones.b.serving).join(',')
  return record.ticks
    .filter((tick, index) => {
      const previous = index > 0 ? record.ticks[index - 1] : undefined
      if (!previous) return false
      const zonesChanged = tick.failedZones.join() !== previous.failedZones.join()
      const databaseChanged = tick.databases.some(
        (database, at) =>
          database.status === 'failing-over' || database.status !== previous.databases[at]?.status,
      )
      const storm = tick.failedZones.length > 0
      const replacing =
        storm &&
        (tick.fleets.some((fleet) => fleet.replaced > 0) || serving(tick) !== serving(previous))
      return (zonesChanged || databaseChanged || replacing) && tick.tick < played
    })
    .map((tick) => tick.tick)
}

/**
 * A night with a clock longer than two hours (Level 12's 18:00 to 01:00): it plays fast
 * through its quiet minutes (ADR 0036), as Level 11's night does (ADR 0033).
 */
export function isLongNight(record: CrowdRecord): boolean {
  return record.startsAt !== undefined && record.ticks.length > 120
}

/** In a long night: how long a minute lasts when something happens, at full pace. */
const KEY_MINUTE = TICK_DURATION
/** In a long night: a busy minute (the crowd changes, kites fall, the fleet moves). */
const BUSY_MINUTE = 300
/** In a long night: the quickest a quiet minute passes, and about how long they all take. */
const QUIET_MINUTE_FLOOR = 30
const QUIET_NIGHT = 12000
/** In a long night: minutes after a key moment that still play at full pace. */
const KEY_LEAD_OUT = 1

/**
 * How long each played minute lasts on screen, and when each starts. A day that never
 * changes hurries through all but its first (`isSteady`). A short day plays
 * every minute at TICK_DURATION, its held minutes at HELD_MINUTE_DURATION. A long night
 * plays its key moments at full pace (Spot reclaimed, a zone failing, the app failing,
 * Route 53 failing over, a database changing state), its busy minutes faster, and its
 * quiet ones fast. Kept per record: the clock asks every frame.
 */
function minuteLengths(record: CrowdRecord): { each: number[]; starts: number[] } {
  const known = lengthsCache.get(record)
  if (known) return known
  const played = record.ticks.slice(0, playedTicks(record))
  let each: number[]
  if (isSteady(record)) {
    const hurried = (FIRST_SHOWER_ENDS - STEADY_SETTLE - TICK_DURATION) / (played.length - 1)
    each = played.map((_, index) =>
      index === 0 ? TICK_DURATION : Math.min(TICK_DURATION, hurried),
    )
  } else if (!isLongNight(record)) {
    const held = new Set(heldMinutes(record))
    each = played.map((tick) => (held.has(tick.tick) ? HELD_MINUTE_DURATION : TICK_DURATION))
  } else {
    const quiet = Math.min(
      BUSY_MINUTE,
      Math.max(QUIET_MINUTE_FLOOR, QUIET_NIGHT / Math.max(1, played.length)),
    )
    const key = played.map((tick, index) => {
      const previous = index > 0 ? played[index - 1] : undefined
      if (!previous) return false
      return (
        tick.spotReclaimed > 0 ||
        tick.failedZones.join() !== previous.failedZones.join() ||
        tick.appDown !== previous.appDown ||
        tick.answeredBy !== previous.answeredBy ||
        tick.databases.some(
          (database, at) =>
            database.status === 'failing-over' ||
            database.status !== previous.databases[at]?.status,
        )
      )
    })
    each = played.map((tick, index) => {
      for (let near = index - KEY_LEAD_OUT; near <= index; near++) if (key[near]) return KEY_MINUTE
      const previous = index > 0 ? played[index - 1] : undefined
      const busy =
        tick.dropped > 0 ||
        (previous !== undefined && tick.demand !== previous.demand) ||
        tick.fleets.some((fleet) => fleet.started > 0 || fleet.stopped > 0 || fleet.replaced > 0)
      return busy ? BUSY_MINUTE : quiet
    })
  }
  const starts: number[] = []
  let total = 0
  for (const length of each) {
    starts.push(total)
    total += length
  }
  const result = { each, starts }
  lengthsCache.set(record, result)
  return result
}
const lengthsCache = new WeakMap<CrowdRecord, { each: number[]; starts: number[] }>()

/**
 * The crowd's clock: from the time since the run started to the time every other
 * function here reads (minute m starts at m × TICK_DURATION). Each minute takes its own
 * time on screen (`minuteLengths`); the pause after the last minute runs as it is.
 */
export function crowdClock(record: CrowdRecord, elapsed: number): number {
  const { each, starts } = minuteLengths(record)
  const played = each.length
  const end = played > 0 ? starts[played - 1]! + each[played - 1]! : 0
  if (elapsed >= end) return played * TICK_DURATION + (elapsed - end)
  // The last minute starting at or before `elapsed` (a binary search: 420 minutes, every frame).
  let low = 0
  let high = played - 1
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (starts[middle]! <= elapsed) low = middle
    else high = middle - 1
  }
  return (low + (elapsed - starts[low]!) / each[low]!) * TICK_DURATION
}

/** The clock read the other way: when, since the run started, the crowd's `time` comes round. */
export function crowdRealTime(record: CrowdRecord, time: number): number {
  const { each, starts } = minuteLengths(record)
  const played = each.length
  if (played === 0) return time
  const minute = Math.max(0, time / TICK_DURATION)
  if (minute >= played)
    return starts[played - 1]! + each[played - 1]! + time - played * TICK_DURATION
  const index = Math.floor(minute)
  return starts[index]! + (minute - index) * each[index]!
}

/** How long a crowd run takes on screen, held minutes included, a settled day cut short. */
export function crowdRealDuration(record: CrowdRecord): number {
  const { each, starts } = minuteLengths(record)
  const end = each.length > 0 ? starts[each.length - 1]! + each[each.length - 1]! : 0
  return end + (crowdRunDuration(record) - playedTicks(record) * TICK_DURATION)
}

export type CrowdFrame = {
  /** Which minute is on show. */
  index: number
  tick: TickRecord
  /** The minute before this one; null on the first. */
  previous: TickRecord | null
  /** 0 to 1 through the current minute; 1 once the run is over. */
  progress: number
}

/** Which minute is on show at `time` (milliseconds since the run began), and how far through it. */
export function crowdFrameAt(record: CrowdRecord, time: number): CrowdFrame | null {
  // A day cut short (playedTicks) ends on its last played minute: the clock shows that.
  const played = playedTicks(record)
  const last = played - 1
  if (last < 0) return null
  const index = Math.min(last, Math.max(0, Math.floor(time / TICK_DURATION)))
  const progress = time >= played * TICK_DURATION ? 1 : (time / TICK_DURATION) % 1
  return {
    index,
    tick: record.ticks[index]!,
    previous: index > 0 ? record.ticks[index - 1]! : null,
    progress,
  }
}

const ease = (amount: number): number => {
  const clamped = Math.min(1, Math.max(0, amount))
  return clamped * clamped * (3 - 2 * clamped)
}

/**
 * The fate of crowd member `member` in the record's minute `index`, or null if they are not
 * there. Members 0 to demand - 1 are present, in the order they came.
 *
 * The engine counts how many kites were answered each minute; whose they were is settled
 * here, first come, first served (Simon, 2 January 2027: "successful kites should remain up.
 * They have a connection so the data is flowing"). Whoever was answered the minute before
 * still is, as long as the count allows, and any room left goes to those who have waited
 * longest. Until then the failures were dealt out afresh every minute, so kites that had got
 * through fell, and rose again, for no reason a player could see.
 */
export function fateOf(record: CrowdRecord, member: number, index: number): CrowdFate | null {
  return fatesOf(record)[index]?.[member] ?? null
}

/** Every member's fate, minute by minute. Kept per record: the sky asks every frame. */
function fatesOf(record: CrowdRecord): CrowdFate[][] {
  const known = fatesCache.get(record)
  if (known) return known
  const fates: CrowdFate[][] = []
  for (const tick of record.ticks) {
    const before = fates.at(-1) ?? []
    // Those only asking are the crowd's last members (Level 4's two visitors), and their kites
    // can get through while the others' uploads fail: each side's failures stay on its side.
    const asking = tick.asking ?? { demand: 0, delivered: 0, blocked: 0 }
    const others = tick.demand - asking.demand
    const failed = tick.dropped + tick.blocked - (asking.demand - asking.delivered)
    const all = Array.from({ length: tick.demand }, (_, member) => member)
    const now: CrowdFate[] = []
    settle(now, before, all.slice(0, others), others - failed, tick.blocked - asking.blocked)
    settle(now, before, all.slice(others), asking.delivered, asking.blocked)
    fates.push(now)
  }
  fatesCache.set(record, fates)
  return fates
}
const fatesCache = new WeakMap<CrowdRecord, CrowdFate[][]>()

/**
 * Settles who among `members` is answered this minute, given `before`, last minute's fates:
 * `answered` of them are. Of the rest, the first `blocked` were stopped by a control.
 */
function settle(
  fates: CrowdFate[],
  before: CrowdFate[],
  members: number[],
  answered: number,
  blocked: number,
): void {
  const connected = members.filter((member) => before[member] === 'delivered')
  const waiting = members.filter((member) => before[member] !== 'delivered')
  const lost = Math.max(0, connected.length - answered)
  const through = new Set([
    // Room was lost (a zone failed): the kites knocked loose are spread evenly through the
    // connected ones, as their servers were.
    ...connected.filter(
      (_, place) =>
        Math.floor((place * lost) / connected.length) ===
        Math.floor(((place + 1) * lost) / connected.length),
    ),
    ...waiting.slice(0, Math.max(0, answered - connected.length)),
  ])
  let stopped = 0
  for (const member of members)
    fates[member] = through.has(member)
      ? 'delivered'
      : stopped++ < blocked
        ? 'blocked'
        : 'timed-out'
}

/** How many of the crowd are answered in the minute they are most: the rain at its heaviest. */
function mostAnswered(record: CrowdRecord): number {
  const known = mostCache.get(record)
  if (known !== undefined) return known
  const answered = (fates: CrowdFate[]) => fates.filter((fate) => fate === 'delivered').length
  const most = Math.max(0, ...fatesOf(record).map(answered))
  mostCache.set(record, most)
  return most
}
const mostCache = new WeakMap<CrowdRecord, number>()

/**
 * How heavy the rain is over a crowd, 0 to 1, when `raining` of its members are rained on:
 * 1 at the most that are ever connected at once. So it is a shower for the first few, a
 * deluge with no room for more, and a shower again as they leave (Simon, 2 January 2027).
 */
export function rainWeight(record: CrowdRecord, raining: number): number {
  const most = mostAnswered(record)
  return most > 0 ? Math.min(1, raining / most) : 0
}

/**
 * Where the CloudWatch weather station stands: the right-hand end of the ground, below
 * the open sky right of the VPC, where its readout has room.
 */
export const WEATHER_STATION: Point = { x: 940, y: SKY.groundY }

/**
 * How much higher the readout in the open sky stands than it did over the pencil
 * station: clear of Simon's painted one, whose anemometer is taller (ADR 0049).
 */
export const READOUT_RISE = 12

/** The open-sky readout's last row (its healthy hosts), the middle of its line, above the ground. */
export const READOUT_LAST_ROW = 127 + READOUT_RISE

/**
 * The weather station's readout board, where a bucket fills the S3 column above the
 * station (layout.ts, readoutOnBoard): right of the bell, below the bucket's caption,
 * down to the foot of the sky. Nine rows, 15 pixels apart.
 */
export const STATION_BOARD: Rect = {
  x: WEATHER_STATION.x + 28,
  y: WEATHER_STATION.y - 118,
  width: SKY.right - 2 - (WEATHER_STATION.x + 28),
  height: 138,
}

/**
 * Where a click opens the weather station's log: the post, its anemometer and bell, and
 * the readout beside them, up to CloudWatch's heading (render.ts, drawWeatherStation).
 */
export const WEATHER_STATION_AREA: Rect = {
  x: WEATHER_STATION.x - 40,
  y: WEATHER_STATION.y - 212 - READOUT_RISE,
  width: SKY.right - (WEATHER_STATION.x - 40),
  height: 218 + READOUT_RISE,
}

/**
 * Where each crowd member stands. The level's named Cloudlings are the regulars and
 * keep their own places; everyone else fills two rows, from the middle outwards, so
 * the crowd grows around them. Both rows stop short of the weather station on the
 * right. There are places for MAX_CROWD (levels/schema.ts) and a few more.
 *
 * A small crowd, at most twice the regulars at its `peak`, stands in one spaced-out
 * row instead: newcomers take the gaps between the regulars first, then the places
 * beyond the ends, so nobody stands on anybody's feet.
 */
export function crowdSpots(population: Kite[], peak = Number.POSITIVE_INFINITY): Point[] {
  const regulars = population.map((kite) => cloudlingPosition(kite.groundPosition))
  const spread = spreadSpots(regulars, peak)
  const start = SKY.left + 40
  const end = WEATHER_STATION.x - 46
  const middle = (start + end) / 2
  const rows = [
    { row: 0, feetY: SKY.groundY, from: start, to: end },
    { row: 1, feetY: SKY.groundY - 24, from: start + 16, to: end },
  ]
  const candidates: (Point & { order: number })[] = []
  for (const { row, feetY, from, to } of rows) {
    for (let x = from; x <= to; x += 30) {
      if (regulars.some((spot) => Math.abs(spot.x - x) < 28 && spot.y === feetY)) continue
      candidates.push({ x, y: feetY, order: Math.abs(x - middle) + row * 12 })
    }
  }
  candidates.sort((first, second) => first.order - second.order)
  const others = candidates
    .map(({ x, y }) => ({ x, y }))
    .filter(
      (spot) => !spread.some((taken) => Math.abs(taken.x - spot.x) < 28 && taken.y === spot.y),
    )
  return [...regulars, ...spread, ...others]
}

/** The gaps between the regulars, then beyond the ends: for a small crowd (crowdSpots). */
function spreadSpots(regulars: Point[], peak: number): Point[] {
  const row = regulars
    .filter((spot) => spot.y === SKY.groundY)
    .map((spot) => spot.x)
    .sort((first, second) => first - second)
  if (row.length < 2 || peak > regulars.length * 2) return []
  const middle = (row[0]! + row.at(-1)!) / 2
  const step = (row[1]! - row[0]!) / 2
  const gaps = row.slice(1).map((x, index) => (x + row[index]!) / 2)
  const ends = [row.at(-1)! + step, row[0]! - step].filter(
    (x) => x > SKY.left + 30 && x < WEATHER_STATION.x - 46,
  )
  const byMiddle = (first: number, second: number) =>
    Math.abs(first - middle) - Math.abs(second - middle)
  return [...gaps.sort(byMiddle), ...ends.sort(byMiddle)]
    .slice(0, Math.max(0, peak - regulars.length))
    .map((x) => ({ x, y: SKY.groundY }))
}

// ---------------------------------------------------------------------------
// One Cloudling in the crowd
// ---------------------------------------------------------------------------

export type MemberView = {
  /** Where its feet are. */
  feet: Point
  /** Walking on or off: its kite is in its hand. */
  walking: boolean
  /** 0 = kite in hand, 1 = kite up at the load balancer. */
  aloft: number
  /** 0 = attached at the load balancer, 1 = fallen to the ground: a kite with no room falls. */
  sag: number
  /** The fate of its kite this minute, or null while it walks. */
  fate: CrowdFate | null
  /** 0 to 1: faded in from the edge of the field, out as it leaves. */
  opacity: number
}

/** The minutes at which a member arrives and leaves: arrival is the first minute it counts. */
export function memberVisits(
  record: CrowdRecord,
  member: number,
): { arrive: number; leave: number | null }[] {
  const visits: { arrive: number; leave: number | null }[] = []
  record.ticks.forEach((tick, index) => {
    const here = member < tick.demand
    const before = index > 0 && member < record.ticks[index - 1]!.demand
    if (here && !before) visits.push({ arrive: index, leave: null })
    if (!here && before) {
      const visit = visits.at(-1)
      if (visit) visit.leave = index
    }
  })
  return visits
}

/**
 * The stretches of the run in which a member's kite is up and answered, in real
 * milliseconds since the run began: from when it reaches the load balancer, or rises again
 * once there is room, until it is knocked loose or reeled in.
 * `leaves` tells the last from the others: its Cloudling went home connected.
 */
export type AnsweredSpell = { from: number; to: number; leaves: boolean }

export function answeredSpells(record: CrowdRecord, member: number): AnsweredSpell[] {
  let known = spellsCache.get(record)
  if (!known) spellsCache.set(record, (known = new Map()))
  const cached = known.get(member)
  if (cached) return cached
  const played = playedTicks(record)
  const spells: AnsweredSpell[] = []
  for (const { arrive, leave } of memberVisits(record, member)) {
    let from: number | null = null
    const until = Math.min(leave ?? played, played)
    for (let index = arrive; index < until; index++) {
      const answered = fateOf(record, member, index) === 'delivered'
      if (answered && from === null)
        from = index + (index === 0 ? RISE_TICKS : index > arrive ? FALL : straggle(member))
      if (!answered && from !== null) {
        spells.push({ from, to: index, leaves: false })
        from = null
      }
    }
    if (from === null) continue
    const leaves = leave !== null && leave < played
    spells.push({ from, to: leaves ? leave + straggle(member) : Infinity, leaves })
  }
  const real = spells.map(({ from, to, leaves }) => ({
    from: crowdRealTime(record, from * TICK_DURATION),
    to: to === Infinity ? Infinity : crowdRealTime(record, to * TICK_DURATION),
    leaves,
  }))
  known.set(member, real)
  return real
}
const spellsCache = new WeakMap<CrowdRecord, Map<number, AnsweredSpell[]>>()

/** How long the rain takes to thin out over a Cloudling whose kite is being reeled in. */
export const RAIN_TAIL = 900
/** At the end of the day the last of the rain eases off over this long… */
const RAIN_EASES = 1000
/** …and the sky is dry for this long before the run lands. */
const DRY_BEFORE_LANDING = 400

/**
 * How much of its rain a run still has, 1 until the end of the day, `elapsed` real milliseconds
 * in. The day's last rain eases off and stops before the run lands; on a day that never
 * changes it stops as the run lands (ADR 0075).
 */
export function rainEasing(record: CrowdRecord, elapsed: number): number {
  const left = crowdRealDuration(record) - elapsed
  const easing = isSteady(record) ? left / SHOWER_FADE : (left - DRY_BEFORE_LANDING) / RAIN_EASES
  return Math.min(1, Math.max(0, easing))
}

/**
 * The rain on a crowd member `elapsed` real milliseconds into the run, 0 to 1; whether it has
 * had its answer; and whether that is fresh enough to jump for joy about. As for everyone
 * else (ADR 0054), rain starts a second after its answer. Then it goes on for as long as the
 * kite is connected, since the data does (ADR 0078), and thins out as the kite is reeled in
 * or the day ends. Real time, not the crowd's: a quiet minute at the festival goes by in a
 * tenth of a second.
 */
export function crowdShower(
  record: CrowdRecord,
  member: number,
  elapsed: number,
): { strength: number; answered: boolean; fresh: boolean } {
  const spell = answeredSpells(record, member).find(
    ({ from, to, leaves }) => elapsed >= from && elapsed < to + (leaves ? RAIN_TAIL : 0),
  )
  const since = spell ? elapsed - spell.from - SHOWER_DELAY : -1
  // No rain either for one who left before it came.
  if (!spell || since < 0 || spell.to - spell.from <= SHOWER_DELAY)
    return { strength: 0, answered: false, fresh: false }
  const strength = Math.min(
    1,
    since / SHOWER_FADE,
    spell.leaves
      ? (spell.to + RAIN_TAIL - elapsed) / RAIN_TAIL
      : (spell.to - elapsed) / SHOWER_FADE,
    rainEasing(record, elapsed),
  )
  return { strength: Math.max(0, strength), answered: true, fresh: since < SHOWER_LENGTH }
}

/**
 * What one crowd member is doing at `time`, or null if it is not on the field.
 *
 * - The regulars are at their places from the start; their kites float up to the load
 *   balancer during the first minute.
 * - A newcomer walks in from the nearer edge, each a little after the one before, then
 *   sends its kite up, so the kite reaches the load balancer as the first minute it counts
 *   begins, or a little after.
 * - A kite with room is attached, and stays so (`fateOf`). One that finds none is turned away
 *   and falls to the ground beside its Cloudling; if room is made for it, it rises again.
 * - A leaver reels its kite in, then walks back out, fading.
 */
export function memberViewAt(
  record: CrowdRecord,
  member: number,
  spot: Point,
  time: number,
): MemberView | null {
  const minute = time / TICK_DURATION
  const index = Math.min(record.ticks.length - 1, Math.max(0, Math.floor(minute)))
  const progress = minute - index
  const finished = time >= record.ticks.length * TICK_DURATION
  const edgeX = spot.x < (SKY.left + SKY.right) / 2 ? SKY.left - 24 : SKY.right + 24
  const stagger = ((member * 7) % 5) * 0.08
  const late = straggle(member)
  const walkTo = (from: number, to: number, amount: number): Point => ({
    x: from + (to - from) * ease(amount),
    y: spot.y,
  })
  const sagOf = (fate: CrowdFate | null) => (fate === null || fate === 'delivered' ? 0 : 1)

  for (const visit of memberVisits(record, member)) {
    if (visit.arrive > 0) {
      // Walking on, kite in hand…
      const start = Math.max(0, visit.arrive - WALK_TICKS + stagger)
      const sendUp = visit.arrive - RISE_TICKS + late
      if (minute >= start && minute < sendUp) {
        const amount = (minute - start) / (sendUp - start)
        return {
          feet: walkTo(edgeX, spot.x, amount),
          walking: true,
          aloft: 0,
          sag: 0,
          fate: null,
          opacity: ease(amount / 0.5),
        }
      }
      // …then, standing at its place, sending the kite up to the load balancer.
      if (minute >= sendUp && minute < visit.arrive + late) {
        return {
          feet: spot,
          walking: false,
          aloft: ease((minute - sendUp) / RISE_TICKS),
          sag: 0,
          fate: null,
          opacity: 1,
        }
      }
    }
    // Leaving: the kite is reeled in from wherever it is, then the Cloudling walks off.
    if (visit.leave !== null && minute >= visit.leave) {
      const away = minute - visit.leave
      const walkStart = RISE_TICKS + late
      const walkEnd = WALK_TICKS + RISE_TICKS
      if (away >= walkEnd) continue
      const reel = ease((away - late) / RISE_TICKS)
      const lastSag = sagOf(fateOf(record, member, visit.leave - 1))
      const amount = Math.max(0, (away - walkStart) / (walkEnd - walkStart))
      return {
        feet: walkTo(spot.x, edgeX, amount),
        walking: amount > 0,
        aloft: 1 - reel,
        sag: lastSag * (1 - reel),
        fate: null,
        opacity: 1 - ease((amount - 0.3) / 0.6),
      }
    }
    // Standing at its place with its kite up.
    if (minute >= visit.arrive && (visit.leave === null || minute < visit.leave)) {
      const fate = fateOf(record, member, index) ?? 'delivered'
      // The regulars' kites go up during the first minute; their fate shows once they arrive.
      if (visit.arrive === 0 && index === 0 && !finished && progress < RISE_TICKS) {
        return {
          feet: spot,
          walking: false,
          aloft: ease(progress / RISE_TICKS),
          sag: 0,
          fate,
          opacity: 1,
        }
      }
      // A kite that has just reached the load balancer starts out attached.
      const sagBefore = index > visit.arrive ? sagOf(fateOf(record, member, index - 1)) : 0
      const settleFrom = index > visit.arrive ? 0 : index === 0 ? RISE_TICKS : late
      const settle = finished ? 1 : ease((progress - settleFrom) / FALL)
      return {
        feet: spot,
        walking: false,
        aloft: 1,
        sag: sagBefore + (sagOf(fate) - sagBefore) * settle,
        fate,
        opacity: 1,
      }
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// The fleet and the dial
// ---------------------------------------------------------------------------

export type FleetView = {
  /** Instances serving kites. The last `leaving` of them are being removed. */
  serving: number
  /** Instances launching: started, not serving yet. */
  launching: number
  /** 0 to 1: how far the launching instances are through starting up. */
  launchProgress: number
  /** Instances being removed this minute, and how far they have faded (0 to 1). */
  leaving: number
  leaveFade: number
  /** Whether any load balancer sends this group kites. */
  attached: boolean
  /**
   * The same by Availability Zone, plus instances there that are unhealthy and not yet
   * replaced (`failed`) and failed ones being terminated this minute (`terminating`).
   */
  zones: Record<
    AvailabilityZone,
    { serving: number; launching: number; leaving: number; failed: number; terminating: number }
  >
}

/**
 * An Auto Scaling group at `time`, from the engine's record. Instances the group starts
 * at the end of a minute appear at ALARM_AT, with the alarm; they serve from the minute
 * the record says they do. Instances it removes fade from ALARM_AT to the end of the minute.
 */
export function fleetViewAt(record: CrowdRecord, groupId: string, time: number): FleetView | null {
  const frame = crowdFrameAt(record, time)
  const fleet = frame?.tick.fleets.find((candidate) => candidate.groupId === groupId)
  if (!frame || !fleet) return null
  const acted = frame.progress >= ALARM_AT
  const launching = acted ? fleet.launching : fleet.launching - fleet.started
  // The latest batch of launches: started at ALARM_AT of some minute, serving
  // LAUNCH_TICKS minutes after that minute began.
  let startedAt = -1
  for (let index = frame.index; index >= 0; index--) {
    const earlier = record.ticks[index]?.fleets.find((candidate) => candidate.groupId === groupId)
    if (earlier && earlier.started > 0 && (index < frame.index || acted)) {
      startedAt = index
      break
    }
  }
  const elapsed = startedAt < 0 ? 0 : frame.index + frame.progress - (startedAt + ALARM_AT)
  return {
    serving: fleet.inService,
    launching: Math.max(0, launching),
    launchProgress: Math.min(1, Math.max(0, elapsed / (LAUNCH_TICKS - ALARM_AT))),
    leaving: acted ? fleet.stopped : 0,
    leaveFade: acted ? Math.min(1, (frame.progress - ALARM_AT) / (1 - ALARM_AT)) : 0,
    attached: fleet.attached,
    zones: {
      a: zoneView(fleet.zones.a, acted),
      b: zoneView(fleet.zones.b, acted),
    },
  }
}

function zoneView(
  count: TickRecord['fleets'][number]['zones']['a'],
  acted: boolean,
): FleetView['zones']['a'] {
  // A failed instance is terminated when the group replaces it; one scaled in is leaving.
  const terminatingFailed = acted ? Math.min(count.failed, count.terminated) : 0
  return {
    serving: count.serving,
    launching: Math.max(0, acted ? count.launching : count.launching - count.started),
    leaving: acted ? Math.max(0, count.terminated - terminatingFailed) : 0,
    failed: count.failed,
    terminating: terminatingFailed,
  }
}

/**
 * The CPU the weather station's dial shows at `time`: it moves from the last minute's
 * reading to this minute's over the first part of the minute, rather than jumping.
 */
export function dialCpuAt(record: CrowdRecord, time: number): number {
  const frame = crowdFrameAt(record, time)
  if (!frame) return 0
  const from = frame.previous?.cpuPercent ?? frame.tick.cpuPercent
  return from + (frame.tick.cpuPercent - from) * ease(frame.progress / SETTLE)
}

/**
 * Is the weather station's bell ringing at `time`? It rings when an alarm goes into
 * the ALARM state, at ALARM_AT in the minute that tripped it, for a little under a minute.
 */
export function bellRingingAt(record: CrowdRecord, time: number): boolean {
  return record.ticks.some((tick, index) => {
    const previous = index > 0 ? record.ticks[index - 1]!.alarm : 'ok'
    if (tick.alarm === 'ok' || tick.alarm === previous) return false
    const start = (index + ALARM_AT) * TICK_DURATION
    return time >= start && time < start + 0.8 * TICK_DURATION
  })
}

/** The alarm state on show at `time`: a minute's alarm shows from ALARM_AT, when it is decided. */
export function alarmAt(record: CrowdRecord, time: number): TickRecord['alarm'] {
  const frame = crowdFrameAt(record, time)
  if (!frame) return 'ok'
  if (frame.progress >= ALARM_AT) return frame.tick.alarm
  return frame.previous?.alarm ?? 'ok'
}

// ---------------------------------------------------------------------------
// The storm: an Availability Zone failing, and a database failing over
// ---------------------------------------------------------------------------

/** What one instance in a fleet is doing, for drawing it (drawFleet in render.ts). */
export type FleetMemberKind = 'serving' | 'leaving' | 'failed' | 'terminating' | 'launching'

/**
 * One entry per instance in a zone's half of the fleet, in the order they are drawn:
 * serving (those scaling in last), then failed, then launching. Each is drawn as one
 * cloudlet, so the picture counts what the group counts: four instances, four clouds.
 */
export function fleetMembers(counts: FleetView['zones'][AvailabilityZone]): FleetMemberKind[] {
  return [
    ...Array<FleetMemberKind>(Math.max(0, counts.serving - counts.leaving)).fill('serving'),
    ...Array<FleetMemberKind>(counts.leaving).fill('leaving'),
    ...Array<FleetMemberKind>(Math.max(0, counts.failed - counts.terminating)).fill('failed'),
    ...Array<FleetMemberKind>(counts.terminating).fill('terminating'),
    ...Array<FleetMemberKind>(counts.launching).fill('launching'),
  ]
}

/**
 * The outage on show at `time`: which zones are down, and how bright the lightning over
 * a zone that has just failed is (0 to 1). The strike comes at the very start of the
 * minute the zone fails, flickers twice, and fades within the minute.
 */
export function outageAt(
  record: CrowdRecord,
  time: number,
): { zones: AvailabilityZone[]; strike: number; struck: AvailabilityZone[] } {
  const frame = crowdFrameAt(record, time)
  if (!frame) return { zones: [], strike: 0, struck: [] }
  const zones = frame.tick.failedZones
  const struck = zones.filter((zone) => !(frame.previous?.failedZones ?? []).includes(zone))
  if (struck.length === 0 || frame.progress >= 1) return { zones, strike: 0, struck: [] }
  const flicker =
    frame.progress < 0.08 ? 1 : frame.progress < 0.14 ? 0.3 : frame.progress < 0.22 ? 0.9 : 0
  const fade = frame.progress < 0.22 ? 1 : Math.max(0, 1 - (frame.progress - 0.22) / 0.4)
  return { zones, strike: Math.max(flicker, fade * 0.5), struck }
}

export type DatabaseView = {
  status: TickRecord['databases'][number]['status']
  primaryZone: AvailabilityZone
  standbyZone: AvailabilityZone | null
  /** While failing over: 0 to 1 through the failover; the standby wakes as it rises. */
  failover: number
  /** The zone the database ran in before a failover, now down; null if none. */
  lostZone: AvailabilityZone | null
}

/** A database at `time`, from the engine's record: where its primary and standby are. */
export function databaseViewAt(
  record: CrowdRecord,
  databaseId: string,
  time: number,
): DatabaseView | null {
  const frame = crowdFrameAt(record, time)
  const state = frame?.tick.databases.find((candidate) => candidate.databaseId === databaseId)
  if (!frame || !state) return null
  let failover = 0
  if (state.status === 'failing-over') {
    let first = frame.index
    while (
      first > 0 &&
      record.ticks[first - 1]?.databases.find((candidate) => candidate.databaseId === databaseId)
        ?.status === 'failing-over'
    )
      first -= 1
    let last = frame.index
    while (
      record.ticks[last + 1]?.databases.find((candidate) => candidate.databaseId === databaseId)
        ?.status === 'failing-over'
    )
      last += 1
    failover = (frame.index + frame.progress - first) / (last + 1 - first)
  }
  const initial = record.ticks[0]?.databases.find(
    (candidate) => candidate.databaseId === databaseId,
  )
  const lostZone =
    initial && frame.tick.failedZones.includes(initial.primaryZone) ? initial.primaryZone : null
  return {
    status: state.status,
    primaryZone: state.primaryZone,
    standbyZone: state.standbyZone,
    failover: Math.min(1, failover),
    lostZone,
  }
}

// ---------------------------------------------------------------------------
// Where the crowd's kites go
// ---------------------------------------------------------------------------

/**
 * The places a crowd kite passes on its way in, read from the engine's representative
 * journey: up to the load balancer (the trunk every kite shares), then on to each cloud
 * serving kites this minute, or up to the check that stopped the crowd.
 */
export type CrowdStream = {
  trunk: Point[]
  /**
   * One branch per cloud serving kites (a group counts once per zone), with its share
   * of the room, what happens to kites sent there, and, for an application that reads
   * a database, where it goes on to.
   */
  branches: { to: Point; share: number; outcome: FlowOutcome; database: Point | null }[]
  /** Where the crowd was stopped on its way in, if it was, and what to say there. */
  stoppedAt: Point | null
  stoppedLabel: string
  /**
   * The kites got all the way to the application, but its database could not answer
   * (failing over, or down): where to say so. Turned away by the database's security
   * group shows as red branches instead.
   */
  databaseNote: { at: Point; label: string } | null
}

export function crowdStream(
  tick: TickRecord,
  scene: Scene,
  layout: SceneLayout,
  origin: Point,
): CrowdStream {
  const places: Point[] = [origin]
  let previous = origin
  const failed = failingStep(tick.served)
  // A kite that reached the application but whose database did not answer, or turned
  // it away, still went the whole way: draw its branches, and say so at the database.
  const atDatabase = failed?.leg === 'backend-request' || failed?.leg === 'backend-response'
  const stop = atDatabase ? undefined : failed
  const steps = stop
    ? tick.served.trace.slice(0, tick.served.trace.indexOf(stop) + 1)
    : tick.served.trace
  for (const step of steps) {
    if (step.leg !== 'request') continue
    // The trunk ends at the load balancer; the branches carry kites on from there.
    if (!stop && step.check === 'target-selection') break
    const place = positionOfRef(scene, layout, step.at, previous, previous)
    const last = places[places.length - 1]!
    if (Math.hypot(last.x - place.x, last.y - place.y) > 4) places.push(place)
    previous = place
  }
  const total = tick.serving.reduce((sum, entry) => sum + entry.capacity, 0)
  // The database the application reads, if any: where its primary is this minute.
  const databaseId = tick.databases[0]?.databaseId
  const database = databaseId
    ? scene.resources.find((resource) => resource.id === databaseId)
    : undefined
  const databaseAt =
    database?.kind === 'rds-database'
      ? databaseRect(scene, layout, database, tick.databases[0]?.primaryZone ?? 'a')
      : null
  const branches = stop
    ? []
    : tick.serving.flatMap((entry) => {
        const rect = layout.clouds[entry.resourceId]
        if (!rect || total === 0) return []
        // A group's instances in zone a are in its left half, in zone b its right.
        const resource = scene.resources.find((candidate) => candidate.id === entry.resourceId)
        const x =
          resource?.kind === 'auto-scaling-group'
            ? rect.x + rect.width * (entry.zone === 'a' ? 0.25 : 0.75)
            : rect.x + rect.width / 2
        return [
          {
            to: { x, y: rect.y + rect.height / 2 },
            share: entry.capacity / total,
            outcome: entry.outcome,
            database: databaseAt
              ? { x: databaseAt.x + databaseAt.width / 2, y: databaseAt.y + databaseAt.height / 2 }
              : null,
          },
        ]
      })
  // A database that cannot answer is marked where it is; one that turns kites away is
  // marked by the red branches that end at it (drawCrowdStream).
  const silentDatabase = atDatabase && tick.served.outcome === 'dropped' && databaseAt !== null
  const status = tick.databases[0]?.status
  return {
    trunk: places,
    branches,
    stoppedAt: stop ? (places.at(-1) ?? null) : null,
    // A target that never answers (its zone is down, say) is silent, not a barrier.
    stoppedLabel:
      stop?.check === 'delivery' ? '✕ nothing answers here' : '✕ stopped here: see the trace',
    databaseNote: silentDatabase
      ? {
          // In the gap below the mid band, clear of the fleet's caption above.
          at: { x: databaseAt.x + databaseAt.width / 2, y: databaseAt.y + databaseAt.height + 12 },
          label:
            status === 'failing-over'
              ? '✕ no answer while it fails over'
              : '✕ the database does not answer',
        }
      : null,
  }
}

/** Where along a path the dot is, for `amount` from 0 (its start) to 1 (its end). */
export function alongPath(path: Point[], amount: number): Point {
  if (path.length === 0) return { x: 0, y: 0 }
  if (path.length === 1 || amount <= 0) return path[0]!
  if (amount >= 1) return path[path.length - 1]!
  const lengths = path.slice(1).map((point, index) => {
    const from = path[index]!
    return Math.hypot(point.x - from.x, point.y - from.y)
  })
  let remaining = amount * lengths.reduce((sum, length) => sum + length, 0)
  for (let index = 0; index < lengths.length; index++) {
    const length = lengths[index]!
    const from = path[index]!
    const to = path[index + 1]!
    if (remaining <= length) {
      const fraction = length === 0 ? 1 : remaining / length
      return { x: from.x + (to.x - from.x) * fraction, y: from.y + (to.y - from.y) * fraction }
    }
    remaining -= length
  }
  return path[path.length - 1]!
}

// ---------------------------------------------------------------------------
// The CloudWatch ticker: what happened, minute by minute
// ---------------------------------------------------------------------------

export type LogEntry = {
  minute: number
  text: string
  kind: 'crowd' | 'alarm' | 'fleet' | 'timeout' | 'info' | 'storm' | 'database' | 'queue' | 'work'
}

/** A minute as the log and the panels say it: "19:05" on a night with a clock, else "65′". */
export function minuteLabel(record: { startsAt?: string }, minute: number): string {
  return record.startsAt ? clockAt(record.startsAt, minute) : `${minute}′`
}

const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`

/**
 * CloudWatch's log of the day: one line for each thing that changed, however small, and
 * nothing for a minute in which nothing did. Shown in the side panel as the run plays, and
 * whole in the weather station's log (Simon, Level 12: "every event, however small").
 */
export function crowdLog(
  record: CrowdRecord,
  targetPercent: number | null,
  names: Record<string, string> = {},
): LogEntry[] {
  const entries: LogEntry[] = []
  record.ticks.forEach((tick, index) => {
    const previous = index > 0 ? record.ticks[index - 1]! : null
    const minute = index
    const room = `room for ${tick.capacity}`
    // Level 12's night: Spot taken back, the app failing, Route 53 failing over.
    if (tick.spotReclaimed > 0)
      entries.push({
        minute,
        kind: 'storm',
        text: `AWS takes back ${plural(tick.spotReclaimed, 'Spot Instance')}, after two minutes' notice. No Spot to be had for now`,
      })
    if (previous?.spotUnavailable && !tick.spotUnavailable)
      entries.push({ minute, kind: 'info', text: 'Spot capacity is back: replacements launching' })
    if (tick.appDown && !previous?.appDown)
      entries.push({
        minute,
        kind: 'storm',
        text: 'The booking app fails: every target fails its health check',
      })
    if (previous?.appDown && !tick.appDown)
      entries.push({
        minute,
        kind: 'info',
        text: 'The booking app is fixed: its targets pass their health checks again',
      })
    if (tick.surge && previous && !previous.surge)
      entries.push({ minute, kind: 'crowd', text: 'A rush begins: more Cloudlings on the way' })
    if (!tick.surge && previous?.surge)
      entries.push({ minute, kind: 'crowd', text: 'The rush passes: the crowd thins' })
    // The storm first: it is the cause of everything else that happens this minute.
    for (const zone of tick.failedZones) {
      if (previous?.failedZones.includes(zone)) continue
      entries.push({
        minute,
        kind: 'storm',
        text: `AZ ${zone} fails: everything in it is down. The load balancer stops sending kites there`,
      })
    }
    for (const zone of previous?.failedZones ?? []) {
      if (tick.failedZones.includes(zone)) continue
      entries.push({ minute, kind: 'info', text: `AZ ${zone} is back` })
    }
    for (const database of tick.databases) {
      const before = previous?.databases.find(
        (candidate) => candidate.databaseId === database.databaseId,
      )
      if (!before || before.status === database.status) continue
      const name = names[database.databaseId] ?? 'The database'
      entries.push({
        minute,
        kind: 'database',
        text:
          database.status === 'failing-over'
            ? `${name}: failing over to its standby in AZ ${database.standbyZone ?? '?'}`
            : database.status === 'unavailable'
              ? `${name} is down: it ran in one zone, with no standby`
              : `${name} answering again, from AZ ${database.primaryZone}`,
      })
    }
    const replaced = tick.fleets.reduce((sum, fleet) => sum + fleet.replaced, 0)
    if (replaced > 0) {
      entries.push({
        minute,
        kind: 'fleet',
        text: `Health checks: ${plural(replaced, 'unhealthy instance')} terminated, replacements launching`,
      })
    }
    // No healthy targets makes Route 53's primary record unhealthy (dns.ts), so the failover
    // follows it in the log. With a secondary answering, the kites do not fail: they get
    // the back-soon page.
    const failedOver = tick.answeredBy === 'secondary'
    if (tick.targetsInService === 0 && (previous?.targetsInService ?? 1) > 0 && tick.demand > 0) {
      entries.push({
        minute,
        kind: 'timeout',
        text: failedOver
          ? 'No healthy targets behind the load balancer'
          : 'No healthy targets: every kite fails',
      })
    }
    if (tick.answeredBy !== previous?.answeredBy && tick.answeredBy !== undefined && previous)
      entries.push({
        minute,
        kind: failedOver ? 'timeout' : 'info',
        text: failedOver
          ? 'Route 53 fails over: visitors get the back-soon page from CloudFront'
          : 'Route 53 answers with the load balancer again',
      })
    if (!previous) {
      entries.push({
        minute,
        kind: 'info',
        text: `${plural(tick.demand, 'Cloudling')}, ${room}: CPU ${tick.cpuPercent}%`,
      })
    } else {
      const change = tick.demand - previous.demand
      if (change !== 0) {
        entries.push({
          minute,
          kind: 'crowd',
          text: `${change > 0 ? `${change} more ${change === 1 ? 'arrives' : 'arrive'}` : `${-change} ${change === -1 ? 'goes' : 'go'} home`}: ${plural(tick.demand, 'Cloudling')}, ${room}, CPU ${tick.cpuPercent}%`,
        })
      }
      if (tick.targetsInService > previous.targetsInService) {
        entries.push({
          minute,
          kind: 'fleet',
          text: `${plural(tick.targetsInService - previous.targetsInService, 'new instance')} serving: ${room}, CPU ${tick.cpuPercent}%`,
        })
      }
    }
    // Kites that got no answer: for lack of room, or because the database could not answer.
    const noRoom = tick.capacity > 0 ? Math.max(0, tick.demand - tick.capacity) : 0
    const noAnswer = tick.dropped - noRoom
    if (tick.dropped > 0 && (previous?.dropped ?? 0) !== tick.dropped) {
      if (noRoom > 0) {
        entries.push({
          minute,
          kind: 'timeout',
          text: `${plural(noRoom, 'kite')} timed out: no room (HTTP 504)`,
        })
      }
      if (noAnswer > 0 && tick.targetsInService > 0) {
        entries.push({
          minute,
          kind: 'timeout',
          text: `${plural(noAnswer, 'kite')} failed: the database could not answer`,
        })
      }
    }
    // A new count of kites turned away is news. "No kite can get through" is news once: a
    // crowd growing behind a closed door is not a new event each minute (Simon, Level 12).
    const noneThrough = (each: { blocked: number; demand: number }) =>
      each.blocked > 0 && each.blocked === each.demand
    if (tick.blocked > 0 && (previous?.blocked ?? 0) !== tick.blocked) {
      if (!noneThrough(tick))
        entries.push({
          minute,
          kind: 'timeout',
          text: `${plural(tick.blocked, 'kite')} turned away on the way: see the trace`,
        })
      else if (!previous || !noneThrough(previous))
        entries.push({ minute, kind: 'timeout', text: 'No kite can get through: see the trace' })
    }
    // ...and when they stop: the minute everything is answered again.
    if (previous && previous.dropped > 0 && tick.dropped === 0 && tick.demand > 0)
      entries.push({
        minute,
        kind: 'info',
        // Kites still turned away are not answered: their own line says so.
        text: tick.blocked === 0 ? 'No more timeouts: every kite is answered' : 'No more timeouts',
      })
    if (previous && previous.blocked > 0 && tick.blocked === 0 && tick.demand > 0)
      entries.push({ minute, kind: 'info', text: 'No kite is turned away any more' })
    const started = tick.fleets.reduce((sum, fleet) => sum + fleet.started, 0) - replaced
    const stopped = tick.fleets.reduce((sum, fleet) => sum + fleet.stopped, 0)
    const target = targetPercent === null ? '' : ` ${targetPercent}%`
    if (tick.alarm !== 'ok' && tick.alarm !== previous?.alarm) {
      entries.push({
        minute,
        kind: 'alarm',
        text:
          tick.alarm === 'high-cpu'
            ? `ALARM: CPU above${target}${started > 0 ? `. Launching ${plural(started, 'instance')}` : ''}`
            : `ALARM: CPU below${target}${stopped > 0 ? `. Removing ${plural(stopped, 'instance')}` : ''}`,
      })
    } else if (started > 0) {
      entries.push({ minute, kind: 'fleet', text: `Launching ${plural(started, 'more instance')}` })
    } else if (stopped > 0) {
      entries.push({ minute, kind: 'fleet', text: `Removing ${plural(stopped, 'instance')}` })
    }
    if (tick.alarm === 'ok' && previous && previous.alarm !== 'ok')
      entries.push({ minute, kind: 'alarm', text: `OK: CPU back near the target${target}` })
  })
  return entries
}

/** The fleet's size over the day, one number per change: e.g. 2 → 4 → 8 → 16 → 8 → 4 → 2. */
export function fleetSizes(record: CrowdRecord): number[] {
  const sizes: number[] = []
  for (const tick of record.ticks) {
    if (sizes.at(-1) !== tick.targetsInService) sizes.push(tick.targetsInService)
  }
  return sizes
}

/** How many different crowd members had a kite time out at least once during the day. */
export function membersTimedOut(record: CrowdRecord): number {
  return membersWith(record, (fate) => fate === 'timed-out')
}

/** How many different crowd members had a kite fail at least once, for any reason. */
export function membersFailed(record: CrowdRecord): number {
  return membersWith(record, (fate) => fate === 'timed-out' || fate === 'blocked')
}

function membersWith(record: CrowdRecord, matches: (fate: CrowdFate | null) => boolean): number {
  const biggest = Math.max(0, ...record.ticks.map((tick) => tick.demand))
  let count = 0
  for (let member = 0; member < biggest; member++) {
    if (record.ticks.some((_, index) => matches(fateOf(record, member, index)))) count += 1
  }
  return count
}

// ---------------------------------------------------------------------------
// Sound
// ---------------------------------------------------------------------------

/** A sound and how loud, 0 to 1: a crowd is blended into a few voices, never forty. */
export type CrowdCue = { sound: SoundId; volume: number }

/**
 * The sounds of one minute, only for what changed: a cheer as more kites are answered,
 * a groan when more kites time out, the bell when an alarm goes into ALARM, and a
 * shimmer when new instances start serving. A steady minute is quiet, and so is a group
 * that arrives to no room, but for its groan.
 */
export function cuesForTick(
  tick: TickRecord,
  previous: TickRecord | null,
): { at: number; cue: CrowdCue }[] {
  const cues: { at: number; cue: CrowdCue }[] = []
  const share = (count: number) => Math.min(1, 0.35 + count / 30)
  const gained = previous ? answeredIn(tick) - answeredIn(previous) : 0
  if (gained > 0) {
    cues.push({
      at: 0.1,
      cue: { sound: gained >= 6 ? 'crowd-cheer' : 'cheer', volume: share(gained) },
    })
  }
  const newlyDropped = tick.dropped - (previous?.dropped ?? 0)
  if (tick.dropped > 0 && newlyDropped > 0) {
    cues.push({ at: SETTLE * 0.6, cue: { sound: 'timed-out', volume: share(newlyDropped) } })
    cues.push({
      at: SETTLE,
      cue: {
        sound: newlyDropped >= 4 ? 'crowd-groan' : 'friendly-failed',
        volume: share(newlyDropped),
      },
    })
  }
  if (tick.blocked > 0 && (previous?.blocked ?? 0) === 0) {
    cues.push({ at: SETTLE, cue: { sound: 'crowd-groan', volume: share(tick.blocked) } })
  }
  if (previous && tick.targetsInService > previous.targetsInService) {
    cues.push({ at: 0.02, cue: { sound: 'connected', volume: 0.7 } })
  }
  if (tick.alarm !== 'ok' && tick.alarm !== previous?.alarm) {
    cues.push({ at: ALARM_AT, cue: { sound: 'alarm-bell', volume: 0.8 } })
  }
  // The storm: thunder as a zone fails; a crackle as a database starts to fail over,
  // and a shimmer when its standby answers.
  if (tick.failedZones.some((zone) => !(previous?.failedZones ?? []).includes(zone))) {
    cues.push({ at: 0, cue: { sound: 'thunder', volume: 1 } })
  }
  for (const database of tick.databases) {
    const before = previous?.databases.find(
      (candidate) => candidate.databaseId === database.databaseId,
    )
    if (!before || before.status === database.status) continue
    if (database.status === 'failing-over')
      cues.push({ at: 0.3, cue: { sound: 'failover', volume: 0.9 } })
    if (database.status === 'available')
      cues.push({ at: 0.05, cue: { sound: 'connected', volume: 0.8 } })
  }
  // Level 12's night: Spot Instances taken back, and Route 53 failing over or back.
  if (tick.spotReclaimed > 0) cues.push({ at: 0, cue: { sound: 'string-snap', volume: 0.9 } })
  if (previous && tick.answeredBy !== previous.answeredBy && tick.answeredBy !== undefined)
    cues.push({ at: 0.1, cue: { sound: 'failover', volume: 0.9 } })
  return cues
}

/** How many kites got an answer in a minute, the back-soon page among them (Level 12). */
const answeredIn = (tick: TickRecord): number => tick.demand - tick.dropped - tick.blocked

/** The cues whose moment falls in the half-open interval (from, to], in run time. */
export function crowdCuesBetween(record: CrowdRecord, from: number, to: number): CrowdCue[] {
  return record.ticks.flatMap((tick, index) =>
    cuesForTick(tick, index > 0 ? record.ticks[index - 1]! : null)
      .filter(({ at }) => {
        const time = (index + at) * TICK_DURATION
        return time > from && time <= to
      })
      .map(({ cue }) => cue),
  )
}

/** A stretch of the log: one minute's lines, or a run of minutes whose lines were the same. */
export type LogStretch<Entry extends { minute: number; text: string }> = {
  from: number
  to: number
  entries: Entry[]
}

/**
 * The log in stretches, for the weather station's log: each minute's lines together, and
 * adjacent minutes whose lines were word for word the same as one stretch, "22:00 to
 * 05:59". Level 11's night has a frame arriving every minute for eight hours: every event
 * is still there, once, with the minutes it covered.
 */
export function logStretches<Entry extends { minute: number; text: string }>(
  entries: Entry[],
): LogStretch<Entry>[] {
  const minutes: LogStretch<Entry>[] = []
  for (const entry of entries) {
    const last = minutes.at(-1)
    if (last && last.from === entry.minute) last.entries.push(entry)
    else minutes.push({ from: entry.minute, to: entry.minute, entries: [entry] })
  }
  const same = (a: Entry[], b: Entry[]) =>
    a.length === b.length && a.every((entry, index) => entry.text === b[index]!.text)
  const stretches: LogStretch<Entry>[] = []
  for (const minute of minutes) {
    const last = stretches.at(-1)
    if (last && last.to + 1 === minute.from && same(last.entries, minute.entries))
      last.to = minute.from
    else stretches.push({ ...minute })
  }
  return stretches
}
