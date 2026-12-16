// Playback: turns the engine's traces into a timetable for the animation.
//
// Nothing here decides what happens to a kite; the engine already did. This file
// only answers "where is each kite at time t?", as a pure function of the trace,
// so the same run always plays the same way and reduced-motion mode can simply
// ask for the final frame.

import { failingStep, type CheckKind, type Scene, type TraceStep } from '../engine'
import type { KiteRun, LevelRun } from '../levels'
import {
  borderCrossing,
  centreOf,
  cloudlingPosition,
  holdUnder,
  kiteRestPosition,
  positionOfRef,
  SKY,
  type Point,
  type SceneLayout,
} from './layout'
import type { SoundId } from './sound'

/**
 * How a run is drawn.
 *
 * - `carriers`, every level but the prototype: the kite carries the request all the way
 *   to the cloud that answers it, and the answer rains back down to its Cloudling.
 * - `connections`, the prototype on Level 1 (ADR 0054): a kite flies only as far as its
 *   own connection reaches, and holds on there. A load balancer ends the connection and
 *   opens its own to the target, so what it sends on, and what comes back, travels inside
 *   the VPC as droplets. The answer rains from the load balancer down through the internet
 *   gateway to the horizon, and a second later a shower falls on its Cloudling.
 */
export type PlaybackStyle = 'carriers' | 'connections'

/** The levels that play the connections prototype (Simon, 16 December 2026: "prototype one level"). */
export const CONNECTION_PROTOTYPE: ReadonlySet<string> = new Set(['first-kite'])

export function playbackStyleOf(levelSlug: string): PlaybackStyle {
  return CONNECTION_PROTOTYPE.has(levelSlug) ? 'connections' : 'carriers'
}

/**
 * What travels between checks.
 *
 * - `kite`: the request, on its Cloudling's string.
 * - `rain`: backend calls and answers, in the `carriers` style.
 * - `drops`: in the `connections` style, the traffic inside the VPC once the kite holds
 *   on: what a load balancer sends on, and the answers coming back to it. Blue for a green
 *   kite's, grey for a red kite's.
 * - `fall`: in the `connections` style, the answer raining down from the load balancer
 *   through the internet gateway to the horizon.
 */
export type Carrier = 'kite' | 'rain' | 'drops' | 'fall'

/** One trace step, placed on the stage and on the clock. */
export type Beat = {
  step: TraceStep
  position: Point
  /**
   * A place passed on the way to this beat that has no check of its own: a reply
   * crossing a subnet passes back through the load balancer between the subnet's two
   * checks (in, then out).
   */
  via?: Point
  /** What travels to this beat (Carrier). */
  carrier: Carrier
  /** Milliseconds after the kite's own start at which the carrier sets off for, and reaches, this beat. */
  departAt: number
  arriveAt: number
}

export type Ending =
  | 'delivered' // green kite got through: burst, rain on the Cloudling, a cheer
  | 'foiled' // red kite stopped: a success, and it must look like one
  | 'failed' // green kite stopped: the player's misconfiguration
  | 'breach' // red kite got in

export type KiteScript = {
  kiteRun: KiteRun
  cloudling: Point
  rest: Point
  /** When this kite launches, in milliseconds from the start of the run. */
  startAt: number
  beats: Beat[]
  ending: Ending
  /** The control that stopped the kite, if one did. */
  stoppedBy?: CheckKind
  /** Local time at which the ending animation begins, and how long the whole script lasts. */
  endingAt: number
  duration: number
  /** How long the ending animation lasts. */
  endingLength: number
  /** Sounds to play, at local times. */
  cues: { at: number; sound: SoundId }[]
  style: PlaybackStyle
  /**
   * The `connections` style only: where the kite holds on once its connection is open,
   * under the load balancer that ends it.
   */
  hold?: Point
  /** The `connections` style only: where the answer starts to fall, the load balancer's underside. */
  fallFrom?: Point
  /**
   * The `connections` style only, for a delivered kite: the local time the shower on its
   * Cloudling begins, a second after its own answer reaches the horizon.
   */
  showerStart?: number
}

const SPEED = 0.45 // stage pixels per millisecond
const PAUSE_AT_CHECK = 230
const LAUNCH_INTERVAL = 700
export const ENDING_DURATION = 1400
/** The answer falling from the load balancer to the horizon: slower than a kite, so it reads as rain. */
const FALL_SPEED = 0.2
/** From an answer reaching the horizon to the shower on its Cloudling (Simon: "a second later"). */
export const SHOWER_DELAY = 1000
/** The least a shower lasts: the last Cloudling's, which ends with the run. */
export const SHOWER_LENGTH = 2400
/** A shower comes on, and stops when the run ends, this gradually. */
const SHOWER_FADE = 400

const BLOCK_SOUND: Record<CheckKind, SoundId> = {
  'security-group': 'blocked-security-group',
  nacl: 'blocked-nacl',
  route: 'no-route',
  iam: 'blocked-iam',
  // Blocked by IAM or KMS: the same fizz (brief, Section 5).
  kms: 'blocked-iam',
  'bucket-policy': 'blocked-iam',
  'block-public-access': 'blocked-public-access',
  listener: 'timed-out',
  waf: 'blocked-waf',
  // Turned away at sign-in: an identity check, so the same fizz as IAM.
  'sign-in': 'blocked-iam',
  'target-selection': 'timed-out',
  delivery: 'timed-out',
  capacity: 'timed-out',
  // The pipeline's messages are never flown as kites; these only complete the record.
  notification: 'timed-out',
  subscription: 'timed-out',
  queue: 'timed-out',
  invocation: 'timed-out',
  // An address that answers nothing, or a distribution with no origin: nowhere to go.
  dns: 'no-route',
  edge: 'no-route',
}

function endingOf(kiteRun: KiteRun): Ending {
  const hostile = kiteRun.kite.kind === 'hostile'
  switch (kiteRun.result.outcome) {
    case 'delivered':
      return hostile ? 'breach' : 'delivered'
    case 'breach':
      return 'breach'
    case 'blocked':
    case 'dropped':
      return hostile ? 'foiled' : 'failed'
  }
}

export function buildScript(
  kiteRun: KiteRun,
  scene: Scene,
  layout: SceneLayout,
  launchIndex: number,
  style: PlaybackStyle = 'carriers',
): KiteScript {
  const cloudling = cloudlingPosition(kiteRun.kite.groundPosition)
  const rest = kiteRestPosition(kiteRun.kite.groundPosition)
  const steps = [...kiteRun.result.trace, ...(kiteRun.result.responseTrace ?? [])]
  const failed = failingStep(kiteRun.result)
  // Nothing is animated after the step that stopped the flow.
  const shown = failed ? steps.slice(0, steps.indexOf(failed) + 1) : steps

  const connection = style === 'connections' ? connectionOf(steps, scene, layout, kiteRun) : null
  const places = placeSteps(
    steps,
    scene,
    layout,
    cloudling,
    rest,
    connection
      ? (index) =>
          index >= connection.first && index <= connection.last ? connection.hold : undefined
      : undefined,
  )
  if (connection) fallThroughGateway(steps, places, layout, connection)
  const beats: Beat[] = []
  let clock = 0
  let previous = rest
  shown.forEach((step, index) => {
    const { position, via } = places[index] ?? { position: previous }
    const carrier: Carrier = !connection
      ? step.leg === 'request'
        ? 'kite'
        : 'rain'
      : index <= connection.last
        ? 'kite'
        : index >= connection.fallsAt
          ? 'fall'
          : 'drops'
    const distance = pathLength(via ? [previous, via, position] : [previous, position])
    const departAt = clock
    const arriveAt = departAt + distance / (carrier === 'fall' ? FALL_SPEED : SPEED)
    beats.push({
      step,
      position,
      ...(via ? { via } : {}),
      carrier,
      departAt,
      arriveAt,
    })
    clock = arriveAt + PAUSE_AT_CHECK
    previous = position
  })

  const ending = endingOf(kiteRun)
  const cues: KiteScript['cues'] = []
  for (const beat of beats) {
    if (beat.step.check === 'target-selection' && beat.step.result === 'pass') {
      cues.push({ at: beat.arriveAt, sound: 'forwarded' })
    }
  }
  // The answer's rain: as it sets off in the carriers style, as it falls in the prototype.
  const firstRain = beats.find((beat) => beat.carrier === (connection ? 'fall' : 'rain'))
  if (firstRain) cues.push({ at: firstRain.departAt, sound: 'rain' })
  // In the prototype, the delivered Cloudling's shower comes a second after its answer
  // reaches the horizon, and it cheers in it.
  const showerStart =
    connection && ending === 'delivered' ? clock - PAUSE_AT_CHECK + SHOWER_DELAY : undefined
  if (ending === 'delivered') {
    const at = showerStart ?? clock
    cues.push({ at, sound: 'delivered' }, { at: at + 250, sound: 'cheer' })
  } else if (ending === 'breach') {
    cues.push({ at: clock, sound: 'breach' })
  } else {
    if (failed) cues.push({ at: clock - PAUSE_AT_CHECK, sound: BLOCK_SOUND[failed.check] })
    cues.push({
      at: clock + 350,
      sound: ending === 'foiled' ? 'hostile-foiled' : 'friendly-failed',
    })
  }
  const endingLength =
    showerStart !== undefined ? showerStart - clock + SHOWER_LENGTH : ENDING_DURATION

  return {
    kiteRun,
    cloudling,
    rest,
    startAt: launchIndex * LAUNCH_INTERVAL,
    beats,
    ending,
    stoppedBy: failed?.check,
    endingAt: clock,
    duration: clock + endingLength,
    endingLength,
    cues,
    style,
    ...(connection ? { hold: connection.hold, fallFrom: connection.fallFrom } : {}),
    ...(showerStart !== undefined ? { showerStart } : {}),
  }
}

/** Kinds of cloud that end a client's connection and open their own to the target. */
const PROXY_KINDS: ReadonlySet<string> = new Set(['load-balancer'])

type Connection = {
  /**
   * The checks the proxy makes for the client, first to last: the kite holds on through
   * them, and every step up to the last is the kite's.
   */
  first: number
  last: number
  /** Where the kite holds on: under the proxy. */
  hold: Point
  /** Where the answer starts to fall: the proxy's underside, above the internet gateway. */
  fallFrom: Point
  /** The internet gateway's centre, if there is one: the answer falls through it. */
  gate?: Point
  /** The answer's last fence on its way out, crossed on the side facing the gateway (-1 if none). */
  leavesAt: number
  /** The answer's fall to the horizon: its delivery to the ground (past the trace's end if none). */
  fallsAt: number
}

/**
 * How far a kite's own connection reaches, in the `connections` style (ADR 0054). A load
 * balancer ends the client's connection and makes its own to the target: the target sees
 * the load balancer, not the client ("Because load balancers intercept traffic between
 * clients and servers, your server access logs only contain the IP address of the load
 * balancer", Elastic Load Balancing, X-Forwarded-For). So the kite flies to the first load
 * balancer on its way and holds on there through every check made for the client, up to
 * the load balancer choosing a target. Its outbound security group check, and all that
 * follows, belong to the load balancer's own connection. With no load balancer on the way
 * there is no prototype for the flow yet, and it plays as before.
 */
function connectionOf(
  steps: TraceStep[],
  scene: Scene,
  layout: SceneLayout,
  kiteRun: KiteRun,
): Connection | null {
  const atProxy = (step: TraceStep | undefined, id?: string): boolean => {
    if (step?.leg !== 'request' || step.at.kind !== 'resource') return false
    const at = step.at.id
    return id === undefined
      ? scene.resources.some((each) => each.id === at && PROXY_KINDS.has(each.kind))
      : at === id
  }
  const first = steps.findIndex((step) => atProxy(step))
  const firstStep = steps[first]
  if (!firstStep || firstStep.at.kind !== 'resource') return null
  const proxyId = firstStep.at.id
  const rect = layout.clouds[proxyId]
  if (!rect) return null
  let last = first
  while (steps[last]?.check !== 'target-selection' && atProxy(steps[last + 1], proxyId)) last++

  const gateway = scene.resources.find((resource) => resource.kind === 'internet-gateway')
  const gateRect = gateway ? layout.clouds[gateway.id] : undefined
  const gate = gateRect ? centreOf(gateRect) : undefined
  const fallX = Math.min(
    Math.max(gate?.x ?? centreOf(rect).x, rect.x + 14),
    rect.x + rect.width - 14,
  )
  // The answer's way out: the last fence it crosses, then its fall to the ground.
  const delivery = steps.length - 1
  const answered = steps[delivery]?.leg === 'response' && steps[delivery]?.at.kind === 'ground'
  const leaving = steps[delivery - 1]
  return {
    first,
    last,
    hold: holdUnder(rect, kiteRun.kite.groundPosition),
    fallFrom: { x: fallX, y: rect.y + rect.height - 10 },
    ...(gate ? { gate } : {}),
    leavesAt: answered && leaving?.leg === 'response' && isCrossing(leaving) ? delivery - 1 : -1,
    fallsAt: answered ? delivery : steps.length,
  }
}

/**
 * The answer's way out, in the `connections` style: back to its kite under the load
 * balancer, then down through the subnet's fence and the internet gateway to the horizon.
 * The subnet's check stays where the answer crosses its fence, on the side facing the
 * gateway; the delivery is drawn where the answer meets the horizon below the gateway.
 */
function fallThroughGateway(
  steps: TraceStep[],
  places: { position: Point; via?: Point }[],
  layout: SceneLayout,
  connection: Connection,
): void {
  const below = connection.gate ?? { x: connection.fallFrom.x, y: SKY.horizonY }
  const leaving = steps[connection.leavesAt]
  const leavingPlace = places[connection.leavesAt]
  const fence = leaving?.at.kind === 'subnet' ? layout.subnets[leaving.at.id] : undefined
  if (fence && leavingPlace) {
    // Out through the stretch of fence nearest the gateway, straight down towards it. The
    // gateway straddles both public subnets, so every answer leaves by the same corner of
    // its own subnet, and their checks share a label there.
    leavingPlace.via = connection.hold
    leavingPlace.position = borderCrossing(fence, { x: below.x, y: fence.y }, below, 'exit')
  }
  const delivery = places[connection.fallsAt]
  if (delivery) {
    delivery.position = { x: below.x, y: SKY.horizonY }
    if (connection.gate) delivery.via = connection.gate
    else delete delivery.via
  }
}

/**
 * A kite or its reply crossing a subnet's fence: a network ACL check on the main path.
 * Backend calls keep their simpler placement (the nearest stretch of fence), since the
 * NAT gateway or endpoint they pass has no step of its own to steer by.
 */
const isCrossing = (step: TraceStep | undefined): boolean =>
  step?.at.kind === 'subnet' &&
  step.check === 'nacl' &&
  (step.leg === 'request' || step.leg === 'response')

/** Two crossings of one subnet in a row: in, then straight back out. */
const sameSubnet = (first: TraceStep | undefined, second: TraceStep | undefined): boolean =>
  isCrossing(first) &&
  isCrossing(second) &&
  first?.at.kind === 'subnet' &&
  second?.at.kind === 'subnet' &&
  first.at.id === second.at.id

/**
 * Places every step of a trace on the stage. Resources are their cloud's centre; a
 * subnet's check is the point where the path crosses that subnet's fence, going in
 * towards the resource the flow visits there or coming out towards wherever it goes
 * next. Whether a check is going in or coming out follows the path: the flow is inside
 * a subnet from the check that lets it in (or from a resource it starts at there) until
 * the check that lets it out. A reply's two checks at one subnet (in, then out) pass
 * through the resource the request visited there, which has no check on the way back.
 */
export function placeSteps(
  steps: TraceStep[],
  scene: Scene,
  layout: SceneLayout,
  cloudling: Point,
  rest: Point,
  /** A place to draw a step's resource at instead of its centre: a kite holding on under it. */
  anchorOf?: (index: number) => Point | undefined,
): { position: Point; via?: Point }[] {
  const centreAt = (index: number, previous: Point) =>
    anchorOf?.(index) ??
    positionOfRef(scene, layout, (steps[index] as TraceStep).at, cloudling, previous)
  const subnetOf = (step: TraceStep): string | undefined => {
    if (step.at.kind !== 'resource') return undefined
    const id = step.at.id.split('#')[0]
    const resource = scene.resources.find((each) => each.id === id)
    return resource && 'subnetId' in resource ? resource.subnetId : undefined
  }
  // The resource the request visits inside each subnet: the one right after the check
  // that lets it in.
  const visited = new Map<string, Point>()
  steps.forEach((step, index) => {
    const next = steps[index + 1]
    if (
      step.leg === 'request' &&
      isCrossing(step) &&
      step.at.kind === 'subnet' &&
      next?.at.kind === 'resource' &&
      !visited.has(step.at.id)
    )
      visited.set(step.at.id, centreAt(index + 1, rest))
  })
  // Where the flow is going after a step on the main path: the next resource, the
  // resource inside the next subnet it passes straight through, or (on the way back)
  // its Cloudling.
  const headingFor = (index: number): Point | undefined => {
    const step = steps[index] as TraceStep
    if (step.at.kind === 'subnet' && sameSubnet(step, steps[index + 1])) {
      const inside = visited.get(step.at.id)
      if (inside) return inside
    }
    for (let next = index + 1; next < steps.length; next++) {
      const later = steps[next] as TraceStep
      if (later.leg !== step.leg) break
      if (later.at.kind !== 'subnet') return centreAt(next, rest)
      const inside = visited.get(later.at.id)
      if (sameSubnet(later, steps[next + 1]) && inside) return inside
    }
    return step.leg === 'response' ? { x: cloudling.x, y: cloudling.y - 60 } : undefined
  }

  const places: { position: Point; via?: Point }[] = []
  let previous = rest
  let inside: string | undefined
  steps.forEach((step, index) => {
    let place: { position: Point; via?: Point } = { position: centreAt(index, previous) }
    const home = subnetOf(step)
    if (home) inside = home
    const rect = step.at.kind === 'subnet' ? layout.subnets[step.at.id] : undefined
    if (isCrossing(step) && step.at.kind === 'subnet' && rect) {
      const entering = inside !== step.at.id
      inside = entering ? step.at.id : undefined
      const via = sameSubnet(steps[index - 1], step) ? visited.get(step.at.id) : undefined
      const from = via ?? previous
      const heading = headingFor(index)
      place = {
        position: heading
          ? borderCrossing(rect, from, heading, entering ? 'enter' : 'exit')
          : borderCrossing(rect, from, from, 'enter'),
        ...(via ? { via } : {}),
      }
    }
    places.push(place)
    previous = place.position
  })
  return places
}

function pathLength(points: Point[]): number {
  let length = 0
  for (let index = 1; index < points.length; index++) {
    const from = points[index - 1] as Point
    const to = points[index] as Point
    length += Math.hypot(to.x - from.x, to.y - from.y)
  }
  return length
}

/** The point a fraction of the way along a path of straight pieces. */
function alongPath(points: Point[], fraction: number): Point {
  const total = pathLength(points)
  let remaining = total * fraction
  for (let index = 1; index < points.length; index++) {
    const from = points[index - 1] as Point
    const to = points[index] as Point
    const piece = Math.hypot(to.x - from.x, to.y - from.y)
    if (remaining <= piece || index === points.length - 1) {
      const part = piece === 0 ? 1 : Math.min(1, remaining / piece)
      return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part }
    }
    remaining -= piece
  }
  return points[points.length - 1] ?? { x: 0, y: 0 }
}

export function buildScripts(
  run: LevelRun,
  scene: Scene,
  layout: SceneLayout,
  style: PlaybackStyle = 'carriers',
): KiteScript[] {
  return run.kiteRuns.map((kiteRun, index) => buildScript(kiteRun, scene, layout, index, style))
}

export function runDuration(scripts: KiteScript[]): number {
  return Math.max(0, ...scripts.map((script) => script.startAt + script.duration))
}

export type KiteFrame = {
  phase: 'waiting' | 'flying' | 'ending' | 'done'
  /** Where the carrier (kite, rain or droplets) is. */
  position: Point
  carrier: Carrier
  /** Index of the last beat reached, or -1. Beats up to here show their markers. */
  reached: number
  /** 0 to 1 through the ending animation. */
  endingProgress: number
  /** Where the kite itself is while rain is travelling: the last place it reached. */
  kitePosition: Point
}

/** Where is this kite at `time` (milliseconds since the run began)? */
export function frameAt(script: KiteScript, time: number): KiteFrame {
  const local = time - script.startAt
  const lastKiteBeat = [...script.beats].reverse().find((beat) => beat.carrier === 'kite')
  const kiteHome = lastKiteBeat?.position ?? script.rest

  if (local < 0) {
    return {
      phase: 'waiting',
      position: script.rest,
      carrier: 'kite',
      reached: -1,
      endingProgress: 0,
      kitePosition: script.rest,
    }
  }
  if (local >= script.endingAt) {
    const last = script.beats[script.beats.length - 1]
    const endingProgress = Math.min(1, (local - script.endingAt) / script.endingLength)
    return {
      phase: endingProgress >= 1 ? 'done' : 'ending',
      position: last?.position ?? script.rest,
      carrier: last?.carrier ?? 'kite',
      reached: script.beats.length - 1,
      endingProgress,
      kitePosition: kiteHome,
    }
  }

  // Flying: find the beat the carrier is heading for (or pausing at).
  const index = script.beats.findIndex((beat) => local < beat.arriveAt + PAUSE_AT_CHECK)
  const beat = script.beats[index]
  if (!beat) throw new Error('unreachable: local time is before endingAt')
  const from = script.beats[index - 1]?.position ?? script.rest
  const travel = beat.arriveAt - beat.departAt
  const fraction = travel <= 0 ? 1 : Math.min(1, Math.max(0, (local - beat.departAt) / travel))
  const position = alongPath(
    beat.via ? [from, beat.via, beat.position] : [from, beat.position],
    fraction,
  )
  const arrived = local >= beat.arriveAt
  return {
    phase: 'flying',
    position,
    carrier: beat.carrier,
    reached: arrived ? index : index - 1,
    endingProgress: 0,
    kitePosition: beat.carrier === 'kite' ? position : kiteHome,
  }
}

/**
 * How hard it is raining on a delivered Cloudling at `time`, from 0 to 1, in the
 * `connections` style: from a second after its own answer reaches the horizon until the
 * whole run ends at `runEnd`, so each Cloudling is rained on as soon as its own answer
 * comes back, and those answered first celebrate longest. Once the run has landed (time
 * Infinity) it is dry again, the kites still flying.
 */
export function showerStrength(script: KiteScript, time: number, runEnd: number): number {
  if (script.showerStart === undefined || !Number.isFinite(time) || time >= runEnd) return 0
  const since = time - script.startAt - script.showerStart
  if (since < 0) return 0
  return Math.min(1, since / SHOWER_FADE, (runEnd - time) / SHOWER_FADE)
}

/** The sounds whose moment falls in the half-open interval (from, to]. */
export function soundsBetween(scripts: KiteScript[], from: number, to: number): SoundId[] {
  return scripts.flatMap((script) =>
    script.cues
      .filter((cue) => script.startAt + cue.at > from && script.startAt + cue.at <= to)
      .map((cue) => cue.sound),
  )
}
