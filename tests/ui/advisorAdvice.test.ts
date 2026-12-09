// Trusted Advisor's report says what the level offers of AWS's advice. Simon, Level 4:
// "Two of those suggest autoscaling fixes but there is no autoscaling option in the menus
// and the alb is locked on this level." (ADR 0043)
//
// AWS behaviour this rests on (tested in tests/engine/advisor.test.ts):
// - Low utilization Amazon EC2 instances: stop or terminate them, or scale their number
//   with Auto Scaling; its description adds managing their size:
//   https://docs.aws.amazon.com/awssupport/latest/user/cost-optimization-checks.html
// - Amazon EC2 Availability Zone Balance: launch instances in the other zones yourself, or
//   let Auto Scaling do it:
//   https://docs.aws.amazon.com/awssupport/latest/user/fault-tolerance-checks.html
// - An instance can't move to another subnet or Availability Zone: you launch a new one
//   there from an AMI of it:
//   https://docs.aws.amazon.com/systems-manager-automation-runbooks/latest/userguide/automation-awssupport-copyec2instance.html

import { describe, expect, it } from 'vitest'
import type { Scene } from '../../src/engine'
import { LEVELS, runLevel, type Level } from '../../src/levels'
import { advisorAdvice } from '../../src/ui/panels'

const advised = LEVELS.filter((level) => level.trustedAdvisor)
const skyway = LEVELS.find((level) => level.slug === 'skyway')
if (!skyway) throw new Error('Level 4 is missing')

/** Every cloud the player can have in the level: the initial sky's and the palette's. */
const cloudsOf = (level: Level) => [
  ...level.initialScene.resources,
  ...level.palette.map((entry) => entry.resource),
]
const offersAutoScaling = (level: Level) =>
  cloudsOf(level).some((resource) => resource.kind === 'auto-scaling-group')
const canRemoveAnInstance = (level: Level) =>
  level.palette.some((entry) => entry.resource.kind === 'ec2-instance') ||
  level.initialScene.resources.some(
    (resource) => resource.kind === 'ec2-instance' && level.removableIds?.includes(resource.id),
  )

/** The report on a flight of this sky, check by check. */
const report = (level: Level, scene: Scene) => runLevel(level, scene).advisor ?? []

describe('Trusted Advisor’s advice in a level', () => {
  it('runs in Level 4', () => {
    expect(advised.map((level) => level.id)).toEqual([4])
  })

  it('says so wherever AWS’s advice names Auto Scaling and the level has none', () => {
    for (const level of advised.filter((each) => !offersAutoScaling(each))) {
      for (const check of report(level, level.initialScene)) {
        if (!check.action.includes('Auto Scaling')) continue
        expect(level.advisorNotes?.[check.id], `${level.slug}: ${check.id}`).toMatch(
          /no Auto Scaling yet/,
        )
      }
    }
  })

  it('says what is left to change when the level’s instances can’t be stopped or removed', () => {
    for (const level of advised.filter((each) => !canRemoveAnInstance(each))) {
      const note = level.advisorNotes?.['low-utilization-ec2']
      expect(note, level.slug).toMatch(/size/)
      // And the level does let the player change it.
      const instances = level.initialScene.resources.filter(
        (resource) => resource.kind === 'ec2-instance',
      )
      expect(instances.every((each) => level.resizableIds?.includes(each.id))).toBe(true)
    }
  })

  it('in Level 4, names only what the reference solution does', () => {
    const solution = skyway.referenceSolution.resources.flatMap((resource) =>
      resource.kind === 'ec2-instance' ? [resource] : [],
    )
    // A smaller size: both servers end small.
    expect(skyway.advisorNotes?.['low-utilization-ec2']).toMatch(/smaller server/)
    expect(solution.map((each) => each.size)).toEqual(['small', 'small'])
    // One server in the other zone's private subnet.
    expect(skyway.advisorNotes?.['ec2-az-balance']).toMatch(
      /drag one into the private subnet in the other zone/,
    )
    expect(solution.map((each) => each.subnetId)).toEqual(['private-a', 'private-b'])
    // And says that on AWS a server is launched there anew, as it can't change zones.
    expect(skyway.advisorNotes?.['ec2-az-balance']).toMatch(/can't change zones/)
  })

  it('in Level 4, shows a note under AWS’s advice while its check is not green', () => {
    const first = report(skyway, skyway.initialScene)
    expect(first.map((check) => [check.id, check.status])).toEqual([
      ['inactive-nat-gateways', 'green'],
      ['low-utilization-ec2', 'yellow'],
      ['ec2-az-balance', 'red'],
      ['s3-bucket-permissions', 'green'],
    ])
    expect(first.map((check) => advisorAdvice(skyway, check)?.inThisLevel ?? null)).toEqual([
      null,
      skyway.advisorNotes?.['low-utilization-ec2'],
      skyway.advisorNotes?.['ec2-az-balance'],
      null,
    ])
    // AWS's own words come first, whole.
    const lowUtilization = first[1]
    expect(lowUtilization && advisorAdvice(skyway, lowUtilization)?.action).toBe(
      lowUtilization?.action,
    )
  })

  it('in Level 4, advises nothing once every check is green', () => {
    const last = report(skyway, skyway.referenceSolution)
    expect(last.every((check) => check.status === 'green')).toBe(true)
    expect(last.map((check) => advisorAdvice(skyway, check))).toEqual([null, null, null, null])
  })
})
