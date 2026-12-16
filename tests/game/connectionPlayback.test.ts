// The connections prototype on Level 1 (ADR 0054): a kite flies only as far as its own
// connection reaches, and holds on there.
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

import { describe, expect, it } from 'vitest'
import {
  centreOf,
  holdUnder,
  layoutScene,
  SKY,
  skyExtrasOf,
  type Rect,
} from '../../src/game/layout'
import {
  buildScripts,
  CONNECTION_PROTOTYPE,
  ENDING_DURATION,
  frameAt,
  playbackStyleOf,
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
    scripts: buildScripts(runLevel(subject, scene), scene, layout, playbackStyleOf(slug)),
  }
}

const { layout, scripts } = scriptsFor(level.referenceSolution)
const balancer = layout.clouds['alb'] as Rect
const gateway = layout.clouds['igw'] as Rect
const greens = scripts.filter((script) => script.kiteRun.kite.kind === 'friendly')
const red = scripts.find((script) => script.kiteRun.kite.kind === 'hostile') as KiteScript
const runEnd = runDuration(scripts)

const inside = (rect: Rect, point: { x: number; y: number }) =>
  point.x >= rect.x &&
  point.x <= rect.x + rect.width &&
  point.y >= rect.y &&
  point.y <= rect.y + rect.height

describe('the connections prototype', () => {
  it('plays on Level 1 only, for now', () => {
    expect([...CONNECTION_PROTOTYPE]).toEqual(['first-kite'])
    for (const other of LEVELS.filter((candidate) => candidate.slug !== 'first-kite'))
      expect(playbackStyleOf(other.slug)).toBe('carriers')
    expect(greens).toHaveLength(3)
    for (const script of scripts) expect(script.style).toBe('connections')
  })

  it('flies each green kite to the load balancer and no further', () => {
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
      expect(inside(balancer, script.hold ?? { x: 0, y: 0 })).toBe(true)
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
      expect(inside(balancer, script.fallFrom ?? { x: 0, y: 0 })).toBe(true)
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

  it('plays a kite that never reaches the load balancer as before', () => {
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

describe('every other level', () => {
  it('plays as it did: kites and rain, no droplets, no showers', () => {
    const other = LEVELS.find((candidate) => candidate.slug === 'into-the-middle')
    if (!other) throw new Error('Level 2 is missing')
    const { scripts: seconds } = scriptsFor(other.referenceSolution, other.slug)
    expect(seconds.length).toBeGreaterThan(0)
    for (const script of seconds) {
      expect(script.style).toBe('carriers')
      expect(script.hold).toBeUndefined()
      expect(script.showerStart).toBeUndefined()
      expect(script.endingLength).toBe(ENDING_DURATION)
      for (const beat of script.beats)
        expect(beat.carrier).toBe(beat.step.leg === 'request' ? 'kite' : 'rain')
    }
  })
})
