// Who may call a level's servers (ADR 0048). Simon, 10 December 2026, on Level 1's
// instances: "It allows port 80 traffic from anywhere, which is a security risk. If any
// attacker were to compromise anything inside the vpc then it could move laterally and
// connect with those servers. Using 0.0.0.0/0 is always a red flag in security audits."
//
// AWS documentation this rests on:
// - A load balancer's targets accept traffic from it alone: "To ensure your targets
//   receive traffic exclusively from the load balancer, restrict the security groups
//   associated with your targets to accept traffic solely from the load balancer."
//   https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-update-security-groups.html
// - A security group can't be deleted while a rule in another security group references
//   it (the call fails with DependencyViolation):
//   https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/deleting-security-group.html

import { describe, expect, it } from 'vitest'
import {
  evaluateSecurityGroups,
  securityGroupIdsOf,
  type ConnectionPeer,
  type Scene,
  type SecurityGroupPeer,
} from '../../src/engine'
import { placeFromPalette, removeResource } from '../../src/game/edits'
import { LEVELS, runLevel, type Level } from '../../src/levels'

const levelCalled = (slug: string): Level => {
  const level = LEVELS.find((each) => each.slug === slug)
  if (!level) throw new Error(`no level ${slug}`)
  return level
}
const isEverywhere = (peer: SecurityGroupPeer) =>
  peer.kind === 'anywhere' || (peer.kind === 'cidr' && peer.cidr === '0.0.0.0/0')

/** Every group that lets something in from anywhere, with what wears it. */
function openToAnywhere(scene: Scene) {
  return scene.securityGroups
    .filter((group) => group.inbound.some((rule) => isEverywhere(rule.peer)))
    .map((group) => ({
      group: group.name,
      wornBy: scene.resources
        .filter((resource) => securityGroupIdsOf(resource).includes(group.id))
        .map((resource) =>
          resource.kind === 'load-balancer' ? `${resource.scheme} load balancer` : resource.kind,
        ),
    }))
}

describe('what lets anything in from anywhere', () => {
  it('in every finished sky, an internet-facing load balancer and nothing else', () => {
    for (const level of LEVELS)
      for (const open of openToAnywhere(level.referenceSolution))
        expect(open.wornBy, `Level ${level.id}: ${open.group}`).toEqual([
          'internet-facing load balancer',
        ])
  })

  it('in every starting sky too, but for Level 2’s ec2-app-sg, which its lesson closes', () => {
    for (const level of LEVELS)
      for (const open of openToAnywhere(level.initialScene)) {
        if (level.slug === 'into-the-middle' && open.group === 'ec2-app-sg') continue
        expect(open.wornBy, `Level ${level.id}: ${open.group}`).toEqual([
          'internet-facing load balancer',
        ])
      }
    // Level 2's lesson is still there to learn.
    expect(openToAnywhere(levelCalled('into-the-middle').initialScene)).toContainEqual({
      group: 'ec2-app-sg',
      wornBy: ['ec2-instance', 'ec2-instance'],
    })
  })
})

describe('Level 1: the instances let in the load balancer alone', () => {
  const first = levelCalled('first-kite')
  const groupOf = (scene: Scene, id: string) => {
    const group = scene.securityGroups.find((each) => each.id === id)
    if (!group) throw new Error(`no group ${id}`)
    return group
  }
  const balancer = () => {
    const entry = first.palette.find((each) => each.resource.id === 'alb')
    if (!entry) throw new Error('no load balancer in the tray')
    return entry
  }

  it('ec2-app-sg admits HTTP 80 from alb-sg and nothing else, from the start', () => {
    for (const scene of [first.initialScene, first.referenceSolution])
      expect(groupOf(scene, 'sg-app').inbound).toEqual([
        { ports: 'http', peer: { kind: 'security-group', securityGroupId: 'sg-alb' } },
      ])
  })

  it('alb-sg is in the sky from the start, worn by nothing until the load balancer comes', () => {
    const start = first.initialScene
    expect(groupOf(start, 'sg-alb').inbound).toEqual([])
    expect(start.resources.some((each) => securityGroupIdsOf(each).includes('sg-alb'))).toBe(false)
    const placed = placeFromPalette(start, balancer())
    expect(placed.securityGroups.filter((each) => each.id === 'sg-alb')).toHaveLength(1)
    const alb = placed.resources.find((each) => each.id === 'alb')
    expect(alb && securityGroupIdsOf(alb)).toEqual(['sg-alb'])
  })

  it('the green kites reach the instances through it, for every star', () => {
    const run = runLevel(first, first.referenceSolution)
    for (const each of run.kiteRuns.filter((kiteRun) => kiteRun.kite.kind === 'friendly')) {
      expect(each.result.outcome, each.kite.id).toBe('delivered')
      const atInstance = each.result.trace.filter(
        (step) => step.check === 'security-group' && step.explanation.includes('ec2-app-sg'),
      )
      expect(atInstance.length, each.kite.id).toBeGreaterThan(0)
      expect(atInstance.every((step) => step.explanation.includes('alb-sg'))).toBe(true)
    }
    expect(run.starCount).toBe(3)
  })

  it('anything else in the VPC is turned away: one instance can’t call the other', () => {
    const scene = first.referenceSolution
    // The engine's own check, the one every flow makes at a security group.
    const from = (id: string, ip: string): ConnectionPeer => {
      const resource = scene.resources.find((each) => each.id === id)
      if (!resource) throw new Error(`no ${id}`)
      return { ip, securityGroupIds: securityGroupIdsOf(resource), description: id }
    }
    const intoInstanceA = (sky: Scene, peer: ConnectionPeer) =>
      evaluateSecurityGroups(sky, ['sg-app'], 'inbound', peer, 80).result
    // EC2 instance B, in Private subnet B, calling A on HTTP 80: refused.
    expect(intoInstanceA(scene, from('app-b', '10.0.12.10'))).toBe('fail')
    // The load balancer, which wears alb-sg: allowed.
    expect(intoInstanceA(scene, from('alb', '10.0.1.10'))).toBe('pass')
    // Under the old rule, HTTP 80 from Anywhere, instance B would have got in.
    const before: Scene = {
      ...scene,
      securityGroups: scene.securityGroups.map((group) =>
        group.id === 'sg-app'
          ? { ...group, inbound: [{ ports: 'http', peer: { kind: 'anywhere' } }] }
          : group,
      ),
    }
    expect(intoInstanceA(before, from('app-b', '10.0.12.10'))).toBe('pass')
  })

  it('taking the load balancer out leaves alb-sg in the sky, rules and all, as AWS would', () => {
    const out = removeResource(first.referenceSolution, 'alb')
    expect(out.resources.some((each) => each.id === 'alb')).toBe(false)
    // A rule in ec2-app-sg names it, so it stays, with the HTTPS rule the player added.
    expect(groupOf(out, 'sg-alb').inbound).toEqual([{ ports: 'https', peer: { kind: 'anywhere' } }])
    // Put back, the load balancer wears the same group again.
    const again = placeFromPalette(out, balancer())
    expect(again.securityGroups.filter((each) => each.id === 'sg-alb')).toHaveLength(1)
    expect(groupOf(again, 'sg-alb').inbound).toEqual(groupOf(out, 'sg-alb').inbound)
  })
})
