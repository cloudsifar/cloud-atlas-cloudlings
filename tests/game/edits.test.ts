// Player edits to an Auto Scaling group keep its settings legal; an instance's size
// (Level 4) changes only that instance.
//
// AWS behaviour: desired capacity must be at least the minimum and at most the maximum.
// https://docs.aws.amazon.com/autoscaling/ec2/userguide/asg-capacity-limits.html
// An instance's type can be changed (it is stopped, resized and started), and it is
// charged for the type it runs as:
// https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-instance-resize.html
// A network ACL holds 20 inbound and 20 outbound rules by default, the default deny rule
// included: https://docs.aws.amazon.com/general/latest/gr/vpc-service.html

import { describe, expect, it } from 'vitest'
import { costOfScene, type AutoScalingGroup, type Scene } from '../../src/engine'
import {
  addNetworkAclRule,
  MAX_GROUP_SIZE,
  networkAclRuleProblem,
  setGroupSettings,
  setInstanceSize,
} from '../../src/game/edits'
import { byId, sceneWith } from '../engine/fixtures'

const withGroup = (settings: Pick<AutoScalingGroup, 'min' | 'desired' | 'max'>): Scene =>
  sceneWith((scene) => {
    scene.resources.push({
      kind: 'auto-scaling-group',
      id: 'asg',
      name: 'web fleet',
      subnetIds: ['private-a', 'private-b'],
      securityGroupIds: ['sg-app'],
      roleId: null,
      size: 'small',
      scaling: null,
      ...settings,
    })
  })

const settingsAfter = (
  start: Pick<AutoScalingGroup, 'min' | 'desired' | 'max'>,
  change: Parameters<typeof setGroupSettings>[2],
) => {
  const group = byId(setGroupSettings(withGroup(start), 'asg', change).resources, 'asg')
  if (group.kind !== 'auto-scaling-group') throw new Error('expected a group')
  return { min: group.min, desired: group.desired, max: group.max }
}

describe('setGroupSettings', () => {
  it('keeps a desired capacity the player chose within the limits', () => {
    expect(settingsAfter({ min: 2, desired: 2, max: 8 }, { desired: 5 })).toEqual({
      min: 2,
      desired: 5,
      max: 8,
    })
    expect(settingsAfter({ min: 2, desired: 2, max: 8 }, { desired: 12 }).desired).toBe(8)
  })

  it('carries desired up with the minimum', () => {
    expect(settingsAfter({ min: 2, desired: 2, max: 8 }, { min: 4 })).toEqual({
      min: 4,
      desired: 4,
      max: 8,
    })
  })

  it('lifts the maximum when the minimum is raised past it', () => {
    expect(settingsAfter({ min: 2, desired: 2, max: 2 }, { min: 3 })).toEqual({
      min: 3,
      desired: 3,
      max: 3,
    })
  })

  it('lowers the minimum and desired when the maximum is lowered below them', () => {
    expect(settingsAfter({ min: 4, desired: 6, max: 8 }, { max: 3 })).toEqual({
      min: 3,
      desired: 3,
      max: 3,
    })
  })

  it('never goes below one instance', () => {
    expect(settingsAfter({ min: 1, desired: 1, max: 1 }, { min: 0, max: 0 })).toEqual({
      min: 1,
      desired: 1,
      max: 1,
    })
  })

  it('never goes above the most instances the sky can draw', () => {
    // A game limit, not an AWS one: the fleet draws every instance (render.ts, drawFleet).
    expect(settingsAfter({ min: 2, desired: 2, max: 8 }, { max: MAX_GROUP_SIZE + 4 })).toEqual({
      min: 2,
      desired: 2,
      max: MAX_GROUP_SIZE,
    })
    expect(settingsAfter({ min: 2, desired: 2, max: 8 }, { min: 99 }).min).toBe(MAX_GROUP_SIZE)
  })
})

describe('setInstanceSize', () => {
  it('resizes the one instance, and its cost follows', () => {
    const scene = sceneWith(() => {})
    const resized = setInstanceSize(scene, 'app-a', 'large')
    const sizes = (each: Scene) =>
      each.resources.flatMap((resource) =>
        resource.kind === 'ec2-instance' ? [[resource.id, resource.size]] : [],
      )
    expect(sizes(resized)).toEqual([
      ['app-a', 'large'],
      ['app-b', 'small'],
    ])
    expect(costOfScene(resized).total).toBeGreaterThan(costOfScene(scene).total)
    // The scene it was given is left as it was.
    expect(sizes(scene)).toEqual([
      ['app-a', 'small'],
      ['app-b', 'small'],
    ])
  })

  it('changes nothing for something that is not an instance', () => {
    const scene = sceneWith(() => {})
    expect(setInstanceSize(scene, 'photos', 'large')).toEqual(scene)
  })
})

describe('network ACL rules', () => {
  const withRules = (count: number): Scene =>
    sceneWith((scene) => {
      byId(scene.networkAcls, 'nacl-default').inbound = Array.from(
        { length: count },
        (_, index) => ({
          number: (index + 1) * 10,
          action: 'allow' as const,
          ports: 'https' as const,
          peer: { kind: 'anywhere' as const },
        }),
      )
    })

  it('refuses a twentieth numbered rule: with the final * rule, that is the default quota', () => {
    expect(networkAclRuleProblem(withRules(18), 'nacl-default', 'inbound', 500)).toBeNull()
    expect(networkAclRuleProblem(withRules(19), 'nacl-default', 'inbound', 500)).toBe(
      '"Default NACL" already has 20 inbound rules, counting the final * rule: AWS\'s default quota for a network ACL. Remove one first.',
    )
    // Outbound has its own quota.
    expect(networkAclRuleProblem(withRules(19), 'nacl-default', 'outbound', 500)).toBeNull()
    const full = withRules(19)
    const rule = {
      number: 500,
      action: 'deny' as const,
      ports: 'all' as const,
      peer: { kind: 'anywhere' as const },
    }
    expect(addNetworkAclRule(full, 'nacl-default', 'inbound', rule)).toBe(full)
  })
})
