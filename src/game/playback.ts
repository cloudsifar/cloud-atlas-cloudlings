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
  holdInside,
  holdUnder,
  jarOver,
  kiteRestPosition,
  positionOfRef,
  SKY,
  tubeOf,
  usesS3Endpoint,
  type Point,
  type SceneLayout,
} from './layout'
import { placeMarks } from './marks'
import type { SoundId } from './sound'

// How high a kite goes (ADRs 0054 and 0061, in every level): as far as its own connection
// reaches, and it holds on there. A load balancer, a CloudFront distribution, Session
// Manager or a bastion host ends its client's connection and opens its own to whatever
// answers, so what it sends on, and what comes back, travels as droplets. The answer rains
// down to the horizon, through the internet gateway if it comes out of the VPC, and a
// second later a shower falls on its Cloudling. An attacker who gets in is the exception:
// its kite goes all the way to what it got into (Simon, 23 December 2026).

/**
 * What travels between checks.
 *
 * - `kite`: the client's own connection, on its Cloudling's string.
 * - `drops`: the traffic beyond it, once the kite holds on: what a load balancer sends on,
 *   the calls a server makes, and the answers coming back. Blue for a green kite's, grey
 *   for a red kite's.
 * - `fall`: the answer raining down to the horizon.
 */
export type Carrier = 'kite' | 'drops' | 'fall'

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
  /**
   * Where this check's mark is drawn, when that is not where the carrier is: a kite holds
   * on under a cloud, spread out from its neighbours, while the cloud's checks are marked
   * at its centre, so their labels never land on one another.
   */
  markAt?: Point
  /**
   * Where its mark stands: there, or where the carrier is, beside the journey's other marks
   * and never over one, and inside the subnet whose check it is (`placeMarks`).
   */
  mark: Point
  /**
   * A stretch of the way with no check of its own, which the droplets cover before the
   * answer can fall: back to the distribution, or on to the internet gateway. No mark.
   */
  unmarked?: true
  /** What travels to this beat (Carrier). */
  carrier: Carrier
  /** Milliseconds after the kite's own start at which the carrier sets off for, and reaches, this beat. */
  departAt: number
  arriveAt: number
}

export type Ending =
  | 'delivered' // green kite got through: rain on the Cloudling, a cheer, the kite stays up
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
  /** Where the kite holds on, under the cloud that ends its connection (`connectionOf`). */
  hold?: Point
  /** The cloud a kite stays at once it has landed: the one it holds on to, or got into. */
  staysAt?: string
  /** Where the answer starts to fall: the load balancer's underside, say. */
  fallFrom?: Point
  /** A Session Manager session: the thread from its cloud to the server, and when it opens. */
  session?: { from: Point; to: Point; openAt: number }
  /**
   * The local time the shower on its Cloudling begins: a second after its own answer
   * reaches the horizon; for an attacker, a second after it gets in (Simon, 16 December
   * 2026: "the rain falls on everyone"). None for a kite that was stopped.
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
export const SHOWER_FADE = 400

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
): KiteScript {
  const cloudling = cloudlingPosition(kiteRun.kite.groundPosition)
  const rest = kiteRestPosition(kiteRun.kite.groundPosition)
  const steps = [...kiteRun.result.trace, ...(kiteRun.result.responseTrace ?? [])]
  const failed = failingStep(kiteRun.result)
  // Nothing is animated after the step that stopped the flow.
  const shown = failed ? steps.slice(0, steps.indexOf(failed) + 1) : steps
  const ending = endingOf(kiteRun)

  // An attacker who gets in goes in: no connection to hold on to.
  const connection =
    ending === 'breach' ? null : connectionOf(steps, scene, layout, kiteRun.kite.groundPosition)
  const held = (index: number) =>
    connection !== null && index >= connection.first && index <= connection.last
  const places = placeSteps(steps, scene, layout, cloudling, rest, (index) =>
    held(index) ? holdFor(steps[index], connection!.hold, layout) : undefined,
  )
  if (connection) sendAnswerDown(steps, places, layout, connection)
  // An attacker's kite stays where it got in, beside any other that got in there.
  const taken = ending === 'breach' ? steps[shown.length - 1] : undefined
  const takenCloud = taken?.at.kind === 'resource' ? layout.clouds[taken.at.id] : undefined
  if (takenCloud)
    places[shown.length - 1] = { position: holdInside(takenCloud, kiteRun.kite.groundPosition) }
  const beats: Beat[] = []
  let clock = 0
  let previous = rest
  const travel = (beat: Omit<Beat, 'departAt' | 'arriveAt' | 'mark'>) => {
    const { via, position, carrier } = beat
    const distance = pathLength(via ? [previous, via, position] : [previous, position])
    const departAt = clock
    const arriveAt = departAt + distance / (carrier === 'fall' ? FALL_SPEED : SPEED)
    beats.push({ ...beat, mark: beat.markAt ?? position, departAt, arriveAt })
    clock = arriveAt + PAUSE_AT_CHECK
    previous = position
  }
  shown.forEach((step, index) => {
    const { position, via } = places[index] ?? { position: previous }
    const falls = connection !== null && index >= connection.fallsAt
    const carrier: Carrier = falls
      ? 'fall'
      : step.leg === 'request' && (connection === null || index <= connection.last)
        ? 'kite'
        : 'drops'
    // Where the answer falls from is not where the last check was made: the droplets go
    // there first.
    if (falls && connection.fallsAfter)
      travel({ step, position: connection.fallsAfter, carrier: 'drops', unmarked: true })
    const cloud = step.at.kind === 'resource' ? layout.clouds[step.at.id] : undefined
    const spreadOut = held(index) || (takenCloud !== undefined && step === taken)
    travel({
      step,
      position,
      ...(via ? { via } : {}),
      ...(spreadOut && cloud ? { markAt: centreOf(cloud) } : {}),
      carrier,
    })
  })

  const marked = beats.filter((beat) => !beat.unmarked)
  const marks = placeMarks(
    marked.map(({ step, position, markAt }) => {
      const within = step.at.kind === 'subnet' ? layout.subnets[step.at.id] : undefined
      return {
        at: JSON.stringify(step.at),
        point: markAt ?? position,
        ...(within ? { within } : {}),
      }
    }),
  )
  marked.forEach((beat, index) => (beat.mark = marks[index]!))

  const cues: KiteScript['cues'] = []
  for (const beat of beats) {
    if (beat.step.check === 'target-selection' && beat.step.result === 'pass') {
      cues.push({ at: beat.arriveAt, sound: 'forwarded' })
    }
  }
  // The answer's rain, as it starts to fall.
  const falling = beats.find((beat) => beat.carrier === 'fall')
  if (falling) cues.push({ at: falling.departAt, sound: 'rain' })
  // The Cloudling's shower comes a second after its answer, and it cheers in it.
  const showerStart =
    ending === 'delivered' || ending === 'breach'
      ? clock - PAUSE_AT_CHECK + SHOWER_DELAY
      : undefined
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
  // With no cloud on the way to end its connection, an answered kite holds on at the cloud
  // that answered it.
  const lastFlown = [...beats].reverse().find((beat) => beat.carrier === 'kite')
  const hold = connection?.hold ?? (ending === 'delivered' ? lastFlown?.position : undefined)
  const end = lastFlown?.step.at
  const staysAt =
    ending === 'delivered' || ending === 'breach'
      ? (connection?.at ?? (end?.kind === 'resource' ? end.id : undefined))
      : undefined
  // A session opens when the droplets first reach the server.
  const session = connection?.session
  const opened = session
    ? beats.find((beat) => beat.step === steps[connection.last + 1])
    : undefined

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
    ...(hold ? { hold } : {}),
    ...(staysAt ? { staysAt } : {}),
    ...(connection?.fallFrom ? { fallFrom: connection.fallFrom } : {}),
    ...(session && opened && opened.step.result === 'pass'
      ? { session: { ...session, openAt: opened.arriveAt } }
      : {}),
    ...(showerStart !== undefined ? { showerStart } : {}),
  }
}

type Connection = {
  /** The cloud that ends it. */
  at: string
  /**
   * The checks made for the client where its connection ends, first to last: the kite
   * holds on through them, and every step up to the last is the kite's.
   */
  first: number
  last: number
  /** Where the kite holds on: under the cloud that ends its connection. */
  hold: Point
  /** Where the answer starts to fall, and where it lands on the horizon. None for a session. */
  fallFrom?: Point
  /** Where the droplets take the answer before it can fall, if its last check was elsewhere. */
  fallsAfter?: Point
  /** The internet gateway's centre, if the answer leaves the VPC through it. */
  gate?: Point
  /** The answer's last fence on its way out, crossed on the side facing the gateway (-1 if none). */
  leavesAt: number
  /** The answer's fall to the horizon: its delivery to the ground (past the trace's end if none). */
  fallsAt: number
  /** Session Manager only: its cloud, and the server the session is with. */
  session?: { from: Point; to: Point }
}

/**
 * Where a kite's own connection ends, and its kite holds on (ADRs 0054 and 0061): the
 * first cloud on its way that answers the client itself and makes its own connection to
 * whatever is behind it.
 *
 * - A load balancer: "Because load balancers intercept traffic between clients and
 *   servers, your server access logs only contain the IP address of the load balancer"
 *   (Elastic Load Balancing, X-Forwarded-For). The kite holds on through every check made
 *   for the client, a web ACL's among them, up to the choice of a target; the outbound
 *   security group check, and all that follows, belong to the load balancer's own
 *   connection.
 * - A CloudFront distribution: it "terminates TLS connections at CloudFront edge
 *   locations", and keeps connections of its own to the origin.
 * - Session Manager: "the AWS CLI and SSM Agent create secure WebSocket connections over
 *   TLS to Session Manager endpoints". The operator never connects to the server.
 * - A bastion host: an instance passed on the way to another. The operator's SSH session is
 *   with the bastion, which opens its own to the server.
 *
 * Null when there is none on the way: a kite stopped before one, or aimed straight at a
 * bucket or a gateway, flies as far as it gets.
 */
function connectionOf(
  steps: TraceStep[],
  scene: Scene,
  layout: SceneLayout,
  /** The kite's place among those holding on: its Cloudling's on the ground. */
  place: number,
): Connection | null {
  const cloudAt = (step: TraceStep | undefined) => {
    const id = step?.leg === 'request' && step.at.kind === 'resource' ? step.at.id : undefined
    return id === undefined ? undefined : scene.resources.find((each) => each.id === id)
  }
  const goesOnFrom = (index: number, id: string) =>
    steps
      .slice(index + 1)
      .some((step) => step.leg === 'request' && step.at.kind === 'resource' && step.at.id !== id)
  const first = steps.findIndex((step, index) => {
    const cloud = cloudAt(step)
    return (
      cloud?.kind === 'load-balancer' ||
      cloud?.kind === 'cloudfront-distribution' ||
      cloud?.kind === 'session-manager' ||
      (cloud?.kind === 'ec2-instance' && goesOnFrom(index, cloud.id)) // a bastion host
    )
  })
  const proxy = cloudAt(steps[first])
  const rect = proxy ? layout.clouds[proxy.id] : undefined
  if (!proxy || !rect) return null
  let last = first
  const forClient = (step: TraceStep | undefined) => {
    const cloud = cloudAt(step)
    return cloud?.id === proxy.id || cloud?.kind === 'waf-web-acl'
  }
  if (proxy.kind === 'load-balancer')
    while (steps[last]?.check !== 'target-selection' && forClient(steps[last + 1])) last++
  const hold = holdUnder(rect, place)

  if (proxy.kind === 'session-manager') {
    // The session stays between Session Manager and the server, outside the gateway's way.
    const server = cloudAt(steps[last + 1])
    const cloud = server ? layout.clouds[server.id] : undefined
    const session = cloud ? { from: centreOf(rect), to: centreOf(cloud) } : undefined
    const none = { leavesAt: -1, fallsAt: steps.length }
    return { at: proxy.id, first, last, hold, ...none, ...(session ? { session } : {}) }
  }

  // The answer's way out: the last fence it crosses, then its fall to the ground.
  const end = steps.length - 1
  const answered = steps[end]?.leg === 'response' && steps[end]?.at.kind === 'ground'
  if (proxy.kind === 'cloudfront-distribution') {
    // From an edge location, outside the VPC: back to the distribution, then straight down.
    const fallFrom = { x: centreOf(rect).x, y: rect.y + rect.height - 10 }
    const fallsAt = answered ? end : steps.length
    const down = { fallFrom, fallsAfter: hold, leavesAt: -1, fallsAt }
    return { at: proxy.id, first, last, hold, ...down }
  }
  const gateway = scene.resources.find((resource) => resource.kind === 'internet-gateway')
  const gateRect = gateway ? layout.clouds[gateway.id] : undefined
  const gate = gateRect ? centreOf(gateRect) : undefined
  const underside = (x: number) => ({ x, y: rect.y + rect.height - 10 })
  // The rain falls from the load balancer onto the gateway below it. From a cloud that is
  // not above the gateway, a bastion host, the droplets take the answer there first.
  const above = !gate || (gate.x >= rect.x + 14 && gate.x <= rect.x + rect.width - 14)
  // A reply turned away at that last fence is drawn where the others leave by it.
  const out = answered ? end - 1 : end
  const leaves =
    steps[out]?.leg === 'response' &&
    isCrossing(steps[out]) &&
    sameSubnet(steps[out - 1], steps[out])
  return {
    at: proxy.id,
    first,
    last,
    hold,
    fallFrom: above ? underside(gate?.x ?? centreOf(rect).x) : gate,
    ...(above ? {} : { fallsAfter: gate }),
    ...(gate ? { gate } : {}),
    leavesAt: leaves ? out : -1,
    fallsAt: answered ? end : steps.length,
  }
}

/**
 * Where a kite is held for one of the checks made for it: under the cloud that ends its
 * connection, or, turned away by a web ACL, caught in the net that hangs beneath it.
 */
function holdFor(step: TraceStep | undefined, hold: Point, layout: SceneLayout): Point {
  const net =
    step?.check === 'waf' && step.result === 'fail' && step.at.kind === 'resource'
      ? layout.clouds[step.at.id]
      : undefined
  return net ? { x: hold.x, y: centreOf(net).y } : hold
}

/**
 * The answer's way down: out of the VPC, back to its kite, then down through the subnet's
 * fence and the internet gateway to the horizon. The subnet's check stays where the answer
 * crosses its fence, on the side facing the gateway; the delivery is drawn where the answer
 * meets the horizon. From a distribution, outside the VPC, straight down.
 */
function sendAnswerDown(
  steps: TraceStep[],
  places: { position: Point; via?: Point }[],
  layout: SceneLayout,
  connection: Connection,
): void {
  if (!connection.fallFrom) return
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
    if (connection.gate && !connection.fallsAfter) delivery.via = connection.gate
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
  const tube = tubeOf(scene, layout)
  /** The bucket the traffic has just reached through the endpoint's pipe: it leaves by it too. */
  let throughTube: string | undefined
  let previous = rest
  let inside: string | undefined
  steps.forEach((step, index) => {
    let place: { position: Point; via?: Point } = { position: centreAt(index, previous) }
    const home = subnetOf(step)
    if (home) inside = home
    const bucketId = bucketAt(scene, step)
    if (bucketId) {
      // Behind glass (ADR 0068): a stranger is turned away at the bell jar; what a server
      // sends by the gateway endpoint goes along its pipe, as far as the flange if its role
      // lets it no further.
      const jar = jarOver(scene, layout, bucketId)
      if (jar && step.check === 'block-public-access' && step.result === 'fail')
        place = { position: borderCrossing(jar, previous, place.position, 'enter') }
      else if (tube && step.leg === 'backend-request' && usesS3Endpoint(scene, inside)) {
        const refused = step.result === 'fail'
        const end = { x: refused && jar ? jar.x : tube.to.x, y: tube.to.y }
        place = throughTube === bucketId ? { position: end } : { position: end, via: tube.from }
        throughTube = bucketId
      }
    } else if (throughTube && tube) {
      place.via = tube.from
      throughTube = undefined
    }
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

/** The bucket a step's check is made at, if it is at one. */
function bucketAt(scene: Scene, step: TraceStep): string | undefined {
  const { at } = step
  if (at.kind !== 'resource') return undefined
  const resource = scene.resources.find((each) => each.id === at.id)
  return resource?.kind === 's3-bucket' ? resource.id : undefined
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

export function buildScripts(run: LevelRun, scene: Scene, layout: SceneLayout): KiteScript[] {
  return run.kiteRuns.map((kiteRun, index) => buildScript(kiteRun, scene, layout, index))
}

export function runDuration(scripts: KiteScript[]): number {
  return Math.max(0, ...scripts.map((script) => script.startAt + script.duration))
}

export type KiteFrame = {
  phase: 'waiting' | 'flying' | 'ending' | 'done'
  /** Where the carrier (kite, droplets or falling rain) is. */
  position: Point
  carrier: Carrier
  /** Index of the last beat reached, or -1. Beats up to here show their markers. */
  reached: number
  /** 0 to 1 through the ending animation. */
  endingProgress: number
  /** Where the kite itself is while something else is travelling: the last place it reached. */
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
 * How hard it is raining on a Cloudling at `time`, from 0 to 1 (an answered one, or an
 * attacker who got in): from a second after its own answer reaches the horizon until the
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
