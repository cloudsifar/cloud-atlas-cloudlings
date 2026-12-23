// How high a kite goes, in every level (ADRs 0054 and 0061): as far as its own connection
// reaches, and it holds on there. Only an attacker who gets in goes further, all the way
// to what it got into. Simon, 23 December 2026: "logically green kites should stop at the
// alb ... all kites ascend to the height that is appropriate for what they are doing".
//
// An Application Load Balancer ends the client's connection and opens its own to the
// target. "Because load balancers intercept traffic between clients and servers, your
// server access logs only contain the IP address of the load balancer."
// https://docs.aws.amazon.com/elasticloadbalancing/latest/application/x-forwarded-headers.html
// "Both Classic Load Balancers and Application Load Balancers use connection multiplexing.
// This means that requests from multiple clients on multiple front-end connections can be
// routed to a given target through a single backend connection."
// https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html
//
// The answer leaves the VPC through the internet gateway, the public subnets' route to the
// internet. https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Internet_Gateway.html
//
// CloudFront "terminates TLS connections at CloudFront edge locations", and "maintains
// secure persistent connections to your origins".
// https://aws.amazon.com/blogs/networking-and-content-delivery/amazon-cloudfront-delivering-millisecond-performance-to-global-audiences/
//
// Session Manager: "the AWS CLI and SSM Agent create secure WebSocket connections over TLS
// to Session Manager endpoints", each its own; "SSM Agent initiates all connections to the
// Systems Manager service in the cloud".
// https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-getting-started-enable-ssh-connections.html
// https://docs.aws.amazon.com/systems-manager/latest/userguide/troubleshooting-ssm-agent.html
//
// A bastion host is an instance the operator signs in to, and connects onward from.
// https://aws.amazon.com/solutions/implementations/linux-bastion/

import { describe, expect, it } from 'vitest'
import type { Scene, TraceStep } from '../../src/engine'
import {
  centreOf,
  contains,
  holdUnder,
  layoutScene,
  SKY,
  skyExtrasOf,
  type Rect,
} from '../../src/game/layout'
import {
  buildScripts,
  ENDING_DURATION,
  frameAt,
  runDuration,
  SHOWER_DELAY,
  showerStrength,
  type KiteScript,
} from '../../src/game/playback'
import { LEVELS, runLevel } from '../../src/levels'

const level = LEVELS.find((candidate) => candidate.slug === 'first-kite')
if (!level) throw new Error('Level 1 is missing')

const scriptsFor = (scene: typeof level.referenceSolution, slug = level.slug) => {
  const subject = LEVELS.find((candidate) => candidate.slug === slug)
  if (!subject) throw new Error(`no level ${slug}`)
  const layout = layoutScene(scene, skyExtrasOf(subject))
  return {
    layout,
    scripts: buildScripts(runLevel(subject, scene), scene, layout),
  }
}

const { layout, scripts } = scriptsFor(level.referenceSolution)
const balancer = layout.clouds['alb'] as Rect
const gateway = layout.clouds['igw'] as Rect
const greens = scripts.filter((script) => script.kiteRun.kite.kind === 'friendly')
const red = scripts.find((script) => script.kiteRun.kite.kind === 'hostile') as KiteScript
const runEnd = runDuration(scripts)

describe('Level 1: kites as far as their connections', () => {
  it('flies each green kite to the load balancer and no further', () => {
    expect(greens).toHaveLength(3)
    for (const script of greens) {
      const carried = script.beats.filter((beat) => beat.carrier === 'kite')
      // The client's checks: the way in, then the load balancer's own, up to its choice of
      // target. Nothing the kite carries reaches an instance.
      expect(carried.map((beat) => beat.step.check)).toEqual([
        'route',
        'nacl',
        'security-group',
        'listener',
        'target-selection',
      ])
      expect(carried.at(-1)?.step.at).toEqual({ kind: 'resource', id: 'alb' })
      // It holds on under the load balancer, each kite at its own place there.
      expect(script.hold).toEqual(holdUnder(balancer, script.kiteRun.kite.groundPosition))
      expect(contains(balancer, script.hold ?? { x: 0, y: 0 })).toBe(true)
      expect(carried.at(-1)?.position).toEqual(script.hold)
    }
    const places = new Set(greens.map((script) => `${script.hold?.x},${script.hold?.y}`))
    expect(places.size).toBe(greens.length)
  })

  it('carries the load balancer’s own connection, and the answer back to it, as droplets', () => {
    for (const script of greens) {
      const first = script.beats.findIndex((beat) => beat.carrier !== 'kite')
      const forwarded = script.beats[first]
      // The load balancer's outbound security group check opens its connection to the target.
      expect(forwarded?.step).toMatchObject({
        leg: 'request',
        check: 'security-group',
        at: { kind: 'resource', id: 'alb' },
      })
      expect(forwarded?.carrier).toBe('drops')
      const delivered = script.beats.find(
        (beat) => beat.step.check === 'delivery' && beat.step.leg === 'request',
      )
      expect(delivered?.step.at).toMatchObject({ kind: 'resource' })
      expect(delivered?.carrier).toBe('drops')
      // Every step of the answer but its fall to the ground travels as droplets.
      const answer = script.beats.filter((beat) => beat.step.leg === 'response')
      expect(answer.slice(0, -1).every((beat) => beat.carrier === 'drops')).toBe(true)
      // And the answer comes back to its own kite before it leaves.
      expect(answer.at(-2)?.via).toEqual(script.hold)
    }
  })

  it('rains the answer down through the internet gateway to the horizon', () => {
    for (const script of greens) {
      const fall = script.beats.at(-1)
      expect(fall?.carrier).toBe('fall')
      expect(fall?.step).toMatchObject({
        leg: 'response',
        check: 'delivery',
        at: { kind: 'ground' },
      })
      expect(fall?.via).toEqual(centreOf(gateway))
      expect(fall?.position).toEqual({ x: centreOf(gateway).x, y: SKY.horizonY })
      // It leaves its public subnet by the edge facing the gateway, where that subnet's
      // network ACL lets it out.
      const leaving = script.beats.at(-2)
      expect(leaving?.step).toMatchObject({
        leg: 'response',
        check: 'nacl',
        at: { kind: 'subnet' },
      })
      const subnet =
        leaving?.step.at.kind === 'subnet' ? layout.subnets[leaving.step.at.id] : undefined
      expect(leaving?.position.y).toBe((subnet?.y ?? 0) + (subnet?.height ?? 0))
      // The rain starts at the load balancer's underside, above the gateway.
      expect(script.fallFrom?.x).toBe(centreOf(gateway).x)
      expect(contains(balancer, script.fallFrom ?? { x: 0, y: 0 })).toBe(true)
    }
  })

  it('rains on each Cloudling a second after its own answer reaches the horizon', () => {
    for (const script of greens) {
      const landed = script.beats.at(-1)?.arriveAt ?? 0
      expect(script.showerStart).toBe(landed + SHOWER_DELAY)
      const start = script.startAt + (script.showerStart ?? 0)
      expect(showerStrength(script, start - 1, runEnd)).toBe(0)
      expect(showerStrength(script, start + 600, runEnd)).toBe(1)
      // Until the run ends; once it has landed it is dry again.
      expect(showerStrength(script, runEnd, runEnd)).toBe(0)
      expect(showerStrength(script, Infinity, runEnd)).toBe(0)
    }
    // Each in its own time: while the first is being rained on, the last is not yet.
    const starts = greens.map((script) => script.startAt + (script.showerStart ?? 0))
    expect(new Set(starts).size).toBe(greens.length)
    const first = Math.min(...starts)
    const wet = greens.filter((script) => showerStrength(script, first + 100, runEnd) > 0)
    expect(wet.length).toBeLessThan(greens.length)
    // The last Cloudling still gets its rain before the run ends.
    expect(Math.max(...starts)).toBeLessThan(runEnd - 1000)
  })

  it('keeps the red kite dry and sends it to the ground', () => {
    expect(red.ending).toBe('foiled')
    expect(red.stoppedBy).toBe('security-group')
    expect(red.showerStart).toBeUndefined()
    for (let time = 0; time <= runEnd; time += 250)
      expect(showerStrength(red, time, runEnd)).toBe(0)
    expect(red.beats.every((beat) => beat.carrier === 'kite')).toBe(true)
    expect(red.endingLength).toBe(ENDING_DURATION)
  })

  it('leaves the green kites flying once the run has landed', () => {
    for (const script of greens) {
      const frame = frameAt(script, Infinity)
      expect(frame.phase).toBe('done')
      expect(frame.kitePosition).toEqual(script.hold)
    }
  })

  it('flies a kite that never reaches the load balancer as far as it gets', () => {
    // Before the gateway and the load balancer are placed, every kite stops at the border.
    const { scripts: early } = scriptsFor(level.initialScene)
    for (const script of early) {
      expect(script.hold).toBeUndefined()
      expect(script.beats.every((beat) => beat.carrier === 'kite')).toBe(true)
      expect(['failed', 'foiled']).toContain(script.ending)
      expect(script.endingLength).toBe(ENDING_DURATION)
    }
  })
})

/** Every sky the levels hold (opening, checkpoints, solution), at every narrator step. */
const everyFlight = LEVELS.flatMap((subject) => {
  const skies: [string, Scene][] = [
    ['opening', subject.initialScene],
    ...Object.entries(subject.narrationCheckpoints ?? {}),
    ['solution', subject.referenceSolution],
  ]
  const seen = new Set<string>()
  return skies.flatMap(([sky, scene]) =>
    Array.from({ length: subject.narration.length + 1 }, (_, step) => step).flatMap((step) => {
      const layout = layoutScene(scene, skyExtrasOf(subject))
      return buildScripts(runLevel(subject, scene, step), scene, layout)
        .filter((script) => {
          const key = `${sky} ${JSON.stringify(script.kiteRun)}`
          return !seen.has(key) && seen.add(key)
        })
        .map((script) => ({
          name: `Level ${subject.id}, ${sky} sky, step ${step}, ${script.kiteRun.kite.id}`,
          scene,
          layout,
          script,
        }))
    }),
  )
})
type Flight = (typeof everyFlight)[number]
const kindAt = ({ scene }: Flight, step: TraceStep): string =>
  step.at.kind === 'resource'
    ? (scene.resources.find((each) => each.id === (step.at as { id: string }).id.split('#')[0])
        ?.kind ?? 'unknown')
    : step.at.kind
/** The last place a kite reaches, and the check it meets there. */
const top = ({ script }: Flight) =>
  [...script.beats].reverse().find((beat) => beat.carrier === 'kite')
const flown = (id: number, sky: string, kite: string) => {
  const found = everyFlight.find(
    ({ name }) => name.startsWith(`Level ${id}, ${sky} sky,`) && name.endsWith(`, ${kite}`),
  )
  if (!found) throw new Error(`no flight of ${kite} in Level ${id}'s ${sky} sky`)
  return found
}

describe('every level: kites as far as their connections', () => {
  it('covers every level, and every way a flight can end', () => {
    expect(new Set(everyFlight.map(({ name }) => name.split(',')[0])).size).toBe(LEVELS.length)
    expect(new Set(everyFlight.map(({ script }) => script.ending))).toEqual(
      new Set(['delivered', 'failed', 'foiled', 'breach']),
    )
  })

  it('never flies a kite to a server, a database or a private bucket past what stands before it', () => {
    for (const flight of everyFlight.filter(({ script }) => script.ending !== 'breach')) {
      const passed = flight.script.beats
        .filter((beat) => beat.carrier === 'kite')
        .map((beat) => kindAt(flight, beat.step))
      for (const kind of ['auto-scaling-group', 'rds-database', 'efs-file-system', 'unknown'])
        expect(passed, flight.name).not.toContain(kind)
      // Straight from the ground, a bucket is what the kite aims at (the red kites that
      // Block Public Access turns away); through CloudFront, it is behind the edge.
      if (passed.includes('cloudfront-distribution'))
        expect(passed, flight.name).not.toContain('s3-bucket')
      if (passed.includes('load-balancer'))
        expect(passed, flight.name).not.toContain('ec2-instance')
      if (passed.includes('session-manager'))
        expect(passed, flight.name).not.toContain('ec2-instance')
    }
  })

  it('keeps every answered kite up where its connection ends, its Cloudling rained on', () => {
    const answered = everyFlight.filter(({ script }) => script.ending === 'delivered')
    for (const flight of answered) {
      const { script, layout, name } = flight
      const end = top(flight)
      const operator = script.kiteRun.kite.kind === 'operator'
      expect(
        operator
          ? ['ec2-instance', 'session-manager']
          : ['load-balancer', 'cloudfront-distribution'],
        name,
      ).toContain(end && kindAt(flight, end.step))
      const cloud = end?.step.at.kind === 'resource' ? layout.clouds[end.step.at.id] : undefined
      expect(contains(cloud as Rect, script.hold ?? { x: 0, y: 0 }), name).toBe(true)
      expect(frameAt(script, Infinity).kitePosition, name).toEqual(script.hold)
      expect(script.showerStart, name).toBeGreaterThan(0)
    }
  })

  it('lets an attacker who gets in go all the way in, and the rain falls on him too', () => {
    const breaches = everyFlight.filter(({ script }) => script.ending === 'breach')
    // Level 7's three, Level 8's open bucket, Level 10's stranger.
    expect(new Set(breaches.map(({ name }) => name.split(',')[0]))).toEqual(
      new Set(['Level 7', 'Level 8', 'Level 10']),
    )
    for (const { script, layout, name } of breaches) {
      const last = script.beats.at(-1)
      expect(last?.carrier, name).toBe('kite')
      expect(last?.step.check, name).toBe('delivery')
      const cloud = last?.step.at.kind === 'resource' ? layout.clouds[last.step.at.id] : undefined
      expect(contains(cloud as Rect, last?.position ?? { x: 0, y: 0 }), name).toBe(true)
      expect(frameAt(script, Infinity).kitePosition, name).toEqual(last?.position)
      expect(script.showerStart, name).toBeGreaterThan(0)
    }
    // Two in one server stand apart, so both show.
    const [range, flood] = ['red-range', 'red-flood'].map(
      (kite) => flown(7, 'opening', kite).script.beats.at(-1)!.position,
    )
    expect(Math.hypot(range!.x - flood!.x, range!.y - flood!.y)).toBeGreaterThan(20)
  })

  it('keeps a kite that was turned away dry, and out of the sky’s grip', () => {
    for (const { script, name } of everyFlight.filter(({ script: each }) =>
      ['failed', 'foiled'].includes(each.ending),
    )) {
      expect(script.showerStart, name).toBeUndefined()
      expect(script.endingLength, name).toBe(ENDING_DURATION)
    }
  })

  it('stops green at the load balancer and lets red reach the web servers, in Level 7’s first flight', () => {
    for (const kite of ['green-1', 'green-2', 'green-3'])
      expect(top(flown(7, 'opening', kite))?.step.at).toEqual({ kind: 'resource', id: 'alb' })
    for (const [kite, server] of [
      ['red-range', 'app-a'],
      ['red-script', 'app-b'],
      ['red-flood', 'app-a'],
    ] as const)
      expect(top(flown(7, 'opening', kite))?.step.at).toEqual({ kind: 'resource', id: server })
  })

  it('catches a red kite in the web ACL’s net, and holds a green one through the same check', () => {
    const net = flown(7, 'solution', 'red-script')
    const mesh = net.layout.clouds['shop-waf'] as Rect
    const caught = net.script.beats.at(-1)
    expect(caught?.step).toMatchObject({ check: 'waf', result: 'fail' })
    expect(caught?.carrier).toBe('kite')
    expect(contains(mesh, caught?.position ?? { x: 0, y: 0 })).toBe(true)
    const green = flown(7, 'solution', 'green-1').script
    const passed = green.beats.find((beat) => beat.step.check === 'waf')
    expect(passed?.carrier).toBe('kite')
    expect(passed?.position).toEqual(green.hold)
    // Each check is marked on the cloud that made it.
    expect(passed?.markAt).toEqual(centreOf(mesh))
  })

  it('leaves a kite at the load balancer when the trouble is behind it', () => {
    // Mei's frame is not on the disk her server reads (Level 10).
    const { script } = flown(10, 'opening', 'green-3')
    expect(script.ending).toBe('failed')
    expect(script.beats.at(-1)?.carrier).toBe('drops')
    expect(script.beats.at(-1)?.step.at).toEqual({ kind: 'resource', id: 'disk-b' })
    expect(frameAt(script, script.startAt + script.endingAt).kitePosition).toEqual(script.hold)
  })

  it('holds a viewer’s kite at CloudFront, and brings the answer back there before it falls', () => {
    const { script, layout } = flown(12, 'solution', 'aoi')
    const edge = layout.clouds['yukidako-preview-distribution'] as Rect
    expect(contains(edge, script.hold ?? { x: 0, y: 0 })).toBe(true)
    const [back, fall] = script.beats.slice(-2)
    expect(back).toMatchObject({ carrier: 'drops', unmarked: true, position: script.hold })
    // Outside the VPC: straight down, not through its internet gateway.
    expect(fall?.carrier).toBe('fall')
    expect(fall?.via).toBeUndefined()
    expect(fall?.position).toEqual({ x: centreOf(edge).x, y: SKY.horizonY })
    // The private bucket turns the anonymous Cloudling's request away; her kite is at the edge.
    const refused = flown(12, 'solution', 'anonymous').script
    expect(refused.beats.at(-1)).toMatchObject({
      carrier: 'drops',
      step: { check: 'bucket-policy', result: 'fail' },
    })
  })

  it('holds the operator at the bastion host, then high up at Session Manager', () => {
    const bastion = flown(9, 'app-sg', 'operator')
    expect(top(bastion)?.step.at).toEqual({ kind: 'resource', id: 'bastion' })
    expect(bastion.script.session).toBeUndefined()
    const managed = flown(9, 'solution', 'operator')
    expect(top(managed)?.step.at).toEqual({ kind: 'resource', id: 'ssm' })
    // The session runs from Session Manager to the server; nothing falls through the gateway.
    expect(managed.script.session).toMatchObject({
      from: centreOf(managed.layout.clouds['ssm'] as Rect),
      to: centreOf(managed.layout.clouds['app-a'] as Rect),
    })
    expect(managed.script.beats.some((beat) => beat.carrier === 'fall')).toBe(false)
    expect(managed.script.hold!.y).toBeLessThan(bastion.script.hold!.y)
  })
})
