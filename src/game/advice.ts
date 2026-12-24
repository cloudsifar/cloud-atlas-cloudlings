// Professor Oktas speaks up unasked when flight after flight goes wrong (ADR 0063). Simon,
// 24 December 2026, after a record pointed at the wrong place on Level 12: "The problem here
// is that it was easy to miss. I think professor Oktas ought to tell the player to change a
// setting if 3 successive flights produce a failure."
//
// Which setting comes from the flight itself, against the one the level's reference solution
// would have at the same step: the first kite that did not do as it should, and where. The
// engine's trace says where; nothing here works out AWS behaviour for itself. Pure.

import {
  evaluateFlow,
  failingStep,
  hostOf,
  type FlowResult,
  type ResourceRef,
  type Scene,
  type TraceStep,
} from '../engine'
import { gotThrough, kiteToFlow, type Kite, type Level, type LevelRun } from '../levels'
import { splitName } from './labels'

/** After this many flights in a row with something wrong, he speaks up. */
export const FLIGHTS_BEFORE_ADVICE = 3

/** What went wrong in a flight, in his words, and the setting to look at. */
export type Trouble = { what: string; check: string }

const withoutTurn = (id: string) => id.split('#')[0] ?? id

function nameOf(scene: Scene, at: ResourceRef): string {
  if (at.kind === 'resource') {
    const id = withoutTurn(at.id)
    return scene.resources.find((each) => each.id === id)?.name ?? id
  }
  if (at.kind === 'subnet')
    return scene.subnets.find((each) => each.id === at.id)?.name ?? 'the subnet'
  return 'the VPC'
}

/** "Aoi's kite"; or, for a Cloudling with no name, "The red kite that floods the shop". */
export function whoseKite(kite: Kite): string {
  if (kite.name) return `${splitName(kite.name).first}'s kite`
  const colour = kite.kind === 'hostile' ? 'red' : 'green'
  // The label's gist: "hides a script in a product review (cross-site scripting)".
  return `The ${colour} kite that ${kite.label.split(/ \(|: |, /)[0]}`
}

const inSky = (scene: Scene, id: string) => scene.resources.some((each) => each.id === id)
const notBuilt = (reference: Scene, id: string) =>
  `${nameOf(reference, { kind: 'resource', id })} isn't in the sky yet: is it on the tray?`

/** The last server on a journey: whose role a call to another service is made with. */
function serverOn(trace: readonly TraceStep[], scene: Scene): string | null {
  for (const step of [...trace].reverse()) {
    if (step.at.kind !== 'resource') continue
    const id = withoutTurn(step.at.id)
    const kind = scene.resources.find((each) => each.id === id)?.kind
    if (kind === 'ec2-instance' || kind === 'auto-scaling-group')
      return nameOf(scene, { kind: 'resource', id })
  }
  return null
}

/**
 * Where to look, for a check that turned a kite away or should have: "Check ...". `trace` is
 * the journey the step is on.
 */
export function settingFor(
  step: TraceStep,
  scene: Scene,
  reference: Scene,
  trace: readonly TraceStep[] = [step],
): string {
  const { at, check } = step
  if (at.kind === 'resource' && !inSky(scene, withoutTurn(at.id)))
    return notBuilt(reference, withoutTurn(at.id))
  const name = nameOf(scene, at)
  switch (check) {
    case 'security-group': {
      const way = step.refusedBy?.direction ?? (step.leg === 'response' ? 'outbound' : 'inbound')
      return `Check the security group on ${name}: what does it let ${way === 'inbound' ? 'in' : 'out'}?`
    }
    case 'nacl': {
      const way = step.matched?.kind === 'nacl-rule' ? step.matched.direction : undefined
      return `Check the network ACL on ${name}${way ? `: what does it let ${way === 'inbound' ? 'in' : 'out'}?` : '.'}`
    }
    case 'route':
      if (at.kind === 'subnet')
        return `Check ${name}'s route table: where does it send this traffic?`
      if (at.kind === 'resource') return `Check how traffic gets to ${name} and back: its routes.`
      return scene.resources.some((each) => each.kind === 'internet-gateway')
        ? "Check the public subnets' route table: does it lead to the Internet Gateway?"
        : 'The VPC has no Internet Gateway yet: is it on the tray?'
    case 'listener':
      return `Check ${name}'s listener: what does it answer?`
    case 'waf': {
      const acl = scene.resources.find((each) => each.id === (at.kind === 'resource' ? at.id : ''))
      return acl?.kind === 'waf-web-acl' && acl.loadBalancerId === null
        ? `${name} protects nothing yet: put it on the load balancer.`
        : `Check ${name}'s rules: which are switched on, and what is the rate limit?`
    }
    case 'sign-in':
      return `Check ${name}'s sign-in: who may come in without it?`
    case 'target-selection':
      return `Check ${name}'s targets: are there any, and are they healthy?`
    case 'capacity':
      return 'Check how many servers there are, how big, and whether they grow with the crowd.'
    case 'iam':
      return `Check the role ${serverOn(trace, scene) ?? name} uses: is there one, and what does it allow?`
    case 'kms':
      return `Check who may use the key that protects ${name}.`
    case 'block-public-access':
      return `Check Block Public Access on ${name}.`
    case 'bucket-policy':
      return `Check ${name}'s bucket policy: whom does it let in?`
    case 'dns':
      return `Check ${name}'s records: does the address lead anywhere?`
    case 'edge':
      return `Check ${name}'s settings: what does it serve, and from where?`
    case 'notification':
      return `Check where ${name} sends its events.`
    case 'subscription':
      return `Check who subscribes to ${name}.`
    case 'queue':
      return `Check ${name}: who reads it, and how long are its messages hidden?`
    case 'invocation':
      return `Check ${name}: what starts it, and what may it do?`
    case 'delivery': {
      const kind = scene.resources.find(
        (each) => at.kind === 'resource' && each.id === withoutTurn(at.id),
      )?.kind
      if (kind === 'ebs-volume' || kind === 'efs-file-system')
        return 'Check where each server keeps its files: do they all share one place?'
      if (kind === 'auto-scaling-group')
        return `Check ${name}: does it run in more than one Availability Zone?`
      if (kind === 'rds-database') return `Check ${name}: what answers if its zone fails?`
      return `Check ${name}: is it healthy?`
    }
  }
}

/** The record a kite's address is answered from, if it flies to an address. */
function recordOf(kite: Kite, scene: Scene) {
  if (kite.address === undefined) return undefined
  const zone = scene.resources.find((each) => each.id === kite.destinationId)
  if (zone?.kind !== 'route53-zone') return undefined
  const record = zone.records.find((each) => each.name === kite.address)
  return record ? { zone, record, host: hostOf(zone, kite.address) } : undefined
}

/** The sky with its failover records gone, so an address always leads to its primary. */
const withoutFailover = (scene: Scene): Scene => ({
  ...scene,
  resources: scene.resources.map((each) =>
    each.kind === 'route53-zone'
      ? {
          ...each,
          records: each.records.map(({ name, targetId }) => ({ name, targetId })),
        }
      : each,
  ),
})

/** What went wrong for one kite, given how it should have fared. */
function troubleOf(
  kite: Kite,
  result: FlowResult,
  sound: FlowResult,
  scene: Scene,
  reference: Scene,
): Trouble {
  const who = whoseKite(kite)
  const hostile = kite.kind === 'hostile'
  // Sent to the wrong place before anything could check it: Simon's case.
  const asked = recordOf(kite, scene)
  const leads = asked?.record.targetId ?? null
  const failed = failingStep(result)
  if (asked && leads !== (recordOf(kite, reference)?.record.targetId ?? null)) {
    const { host, zone, record } = asked
    const check = `Check where ${record.name} leads, on ${zone.name}'s card.`
    return leads === null
      ? { what: `${who} asked for ${host}, and that leads nowhere yet.`, check }
      : {
          what: `${who} asked for ${host}, and was sent to ${nameOf(scene, { kind: 'resource', id: leads })}.`,
          check,
        }
  }
  if (asked && leads !== null && !hostile) {
    if (!inSky(scene, leads))
      return { what: `${who} doesn't get through.`, check: notBuilt(reference, leads) }
    // Route 53 sent it to the failover record instead. What is wrong with the primary shows
    // on the journey it would have had there.
    if (failed?.at.kind === 'resource' && failed.at.id === asked.record.failoverTargetId) {
      const primary = nameOf(scene, { kind: 'resource', id: leads })
      const journey = evaluateFlow(withoutFailover(scene), kiteToFlow(kite, 0))
      const cause = failingStep(journey)
      return {
        what: `${who} asked for ${asked.host}, and got the page for when ${primary} can't answer.`,
        check: cause
          ? settingFor(cause, scene, reference, journey.trace)
          : `Check ${primary}'s targets: are there any, and are they healthy?`,
      }
    }
  }
  if (hostile) {
    // It got in: what would have stopped it?
    const stop = failingStep(sound)
    return {
      what: `${who} gets in, and nothing on its way stops it.`,
      check: stop ? settingFor(stop, scene, reference, sound.trace) : 'What could stop it?',
    }
  }
  // What it was flying to, or what its server had to call, hasn't been built.
  const missing = [kite.destinationId, kite.backendCall?.destinationId].find(
    (id) => id !== undefined && !inSky(scene, id),
  )
  if (missing !== undefined && failed?.check === 'route')
    return { what: `${who} doesn't get through.`, check: notBuilt(reference, missing) }
  const what = `${who} doesn't get through${failed && failed.at.kind !== 'ground' ? `: it stops at ${nameOf(scene, failed.at)}` : ''}.`
  if (kite.kind === 'operator' && failed?.check === 'route' && failed.at.kind === 'vpc') {
    const server = nameOf(scene, { kind: 'resource', id: kite.destinationId })
    return { what, check: `${server} has no public address: what else could let an admin in?` }
  }
  return {
    what,
    check: failed
      ? settingFor(failed, scene, reference, result.trace)
      : 'Click it to follow its journey.',
  }
}

/** The first minute more of the crowd went without an answer than would have. */
function firstWorseMinute(run: LevelRun, sound: LevelRun) {
  return run.crowd?.ticks.find((tick, index) => {
    const should = sound.crowd?.ticks[index]
    return tick.dropped + tick.blocked > (should ? should.dropped + should.blocked : 0)
  })
}
const framesLost = (run: LevelRun) => (run.pipeline?.frames ?? []).filter((frame) => frame.lost)

/**
 * What went wrong in a flight, or null if nothing did: every kite, the crowd and the night's
 * frames fared as they would in the level's reference solution (`sound`: that solution's
 * flight at the same narrator's step). Someone sent to the wrong place comes first, then a
 * visitor who got nothing, then an attacker who got in.
 */
export function troubleIn(
  level: Level,
  scene: Scene,
  run: LevelRun,
  sound: LevelRun,
): Trouble | null {
  const reference = level.referenceSolution
  const astray = run.kiteRuns.flatMap(({ kite, result }) => {
    const should = sound.kiteRuns.find((each) => each.kite.id === kite.id)?.result
    if (!should || gotThrough(result.outcome) === gotThrough(should.outcome)) return []
    const record = recordOf(kite, scene)?.record.targetId ?? null
    const right = recordOf(kite, reference)?.record.targetId ?? null
    const order = record !== null && record !== right ? 0 : kite.kind === 'hostile' ? 2 : 1
    return [{ order, trouble: troubleOf(kite, result, should, scene, reference) }]
  })
  astray.sort((first, second) => first.order - second.order)
  if (astray[0]) return astray[0].trouble
  const minute = firstWorseMinute(run, sound)
  if (minute) {
    const stop = minute.stopped ? failingStep(minute.stopped) : undefined
    return {
      what: "Some of the crowd's kites get no answer.",
      check: stop
        ? settingFor(stop, scene, reference, minute.stopped?.trace)
        : 'Check how many servers there are, how big, and whether they grow with the crowd.',
    }
  }
  const lost = framesLost(run)
  if (lost.length > framesLost(sound).length) {
    const loser = lost[0]?.lostBy[0]
    const name = loser ? nameOf(scene, { kind: 'resource', id: loser }) : 'the function'
    return {
      what: `Frames are lost while ${name} fails.`,
      check: `Check what feeds ${name}: does anything keep its events until it is well again?`,
    }
  }
  return null
}

const COUNTS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']

/** His words after a run of flights with something wrong; null while it is too soon. */
export function adviceAfter(flights: number, trouble: Trouble | null): string | null {
  if (flights < FLIGHTS_BEFORE_ADVICE || !trouble) return null
  return `${COUNTS[flights] ?? String(flights)} flights in a row with something wrong. ${trouble.what} ${trouble.check}`
}
