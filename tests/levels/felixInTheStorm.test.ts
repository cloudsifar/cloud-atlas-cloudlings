// Level 6, Storm Front: Felix, back from Level 4, checks his reading two minutes after
// AZ a fails, through the sky as the storm has left it (ADR 0046). Simon, 10 December
// 2026: "I want to give Felix something to do on level 6, that is more interesting than
// the anonymous cloudling."
//
// AWS documentation this rests on (also tests/engine/storm.test.ts):
// - With no healthy target, an Application Load Balancer fails open, routing to every
//   registered target: https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html
// - A Multi-AZ DB instance fails over to its standby in another AZ, typically in 60–120
//   seconds, and the endpoint follows: https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZ.Failover.html
// - A security group rule naming another security group admits that group's members
//   wherever they run: https://docs.aws.amazon.com/vpc/latest/userguide/security-group-rules.html

import { describe, expect, it } from 'vitest'
import { failingStep, type Scene } from '../../src/engine'
import {
  addSecurityGroupRule,
  removeSecurityGroupRule,
  setDatabaseMultiAz,
  setGroupSubnets,
} from '../../src/game/edits'
import { playedTicks } from '../../src/game/crowdPlayback'
import { LEVELS, runLevel, validateLevel, FACT_CARDS } from '../../src/levels'

const storm = LEVELS.find((level) => level.slug === 'storm-front')
if (!storm) throw new Error('Level 6 is missing')
const felixOf = (scene: Scene) => {
  const run = runLevel(storm, scene).kiteRuns.find((each) => each.kite.id === 'green-4')
  if (!run) throw new Error('Felix is missing')
  return run
}

// The three fixes the narrator asks for, one at a time.
const spread = (scene: Scene) => setGroupSubnets(scene, 'asg', ['private-a', 'private-b'])
const multiAz = (scene: Scene) => setDatabaseMultiAz(scene, 'db', true)
const chained = (scene: Scene) =>
  removeSecurityGroupRule(
    addSecurityGroupRule(scene, 'sg-db', 'inbound', {
      ports: 'mysql',
      peer: { kind: 'security-group', securityGroupId: 'sg-app' },
    }),
    'sg-db',
    'inbound',
    0,
  )

describe('Felix in Level 6', () => {
  it('is Level 4’s Felix, and flies at minute 10, two minutes after AZ a fails', () => {
    const felix = storm.population.find((kite) => kite.id === 'green-4')
    expect(felix?.name).toBe('Felix, poet with a small press in Hamburg')
    expect(felix?.atMinute).toBe(10)
    expect(storm.events).toEqual([{ kind: 'az-failure', atTick: 8, zone: 'a' }])
  })

  it('first flight: sent to a fleet instance in AZ a, which is down, and times out', () => {
    const { result } = felixOf(storm.initialScene)
    expect(result.outcome).toBe('dropped')
    expect(failingStep(result)?.explanation).toMatch(/in Availability Zone a, which is down/)
  })

  it('fleet spread: answered in AZ b, then turned away by rds-db-sg’s address range', () => {
    const step = failingStep(felixOf(spread(storm.initialScene)).result)
    expect(step?.check).toBe('security-group')
    expect(step?.explanation).toMatch(/rds-db-sg/)
  })

  it('fleet spread and the group chained, without Multi-AZ: the database is down', () => {
    const step = failingStep(felixOf(chained(spread(storm.initialScene))).result)
    expect(step?.explanation).toMatch(/is down: it ran only in AZ a/)
  })

  it('all three fixes: answered by the database’s standby, promoted in AZ b', () => {
    for (const scene of [chained(multiAz(spread(storm.initialScene))), storm.referenceSolution]) {
      const { result } = felixOf(scene)
      expect(result.outcome).toBe('delivered')
      expect(result.trace.at(-1)?.explanation).toMatch(/from its primary in AZ b/)
    }
  })

  it('flies after Lena, Hannah and Jonas, who check theirs before the storm in AZ a', () => {
    // Their traces once showed the sky as built, so after the first flight they said the
    // database answered in AZ a, in a run where AZ a had gone down. Now each names the
    // minute it flew, and those minutes come before the storm.
    const failsAt = storm.events?.[0]?.atTick ?? 0
    const run = runLevel(storm, storm.initialScene)
    for (const id of ['green-1', 'green-2', 'green-3']) {
      const each = run.kiteRuns.find((kiteRun) => kiteRun.kite.id === id)
      expect(each?.kite.atMinute).toBeLessThan(failsAt)
      expect(each?.kite.label).toMatch(/before the storm$/)
      expect(each?.result.outcome).toBe('delivered')
      expect(each?.result.trace.at(-1)?.explanation).toMatch(/from its primary in AZ a/)
    }
  })

  it('flies, as the other three do, in a minute every run plays on screen', () => {
    // A run that settles with nothing answered stops a few minutes after it settles
    // (crowdPlayback's playedTicks): Level 6's first run plays minutes 0 to 10. A trace
    // names its kite's minute, so it must be one the player saw.
    const minutes = storm.population.flatMap((kite) => kite.atMinute ?? [])
    expect(minutes).toHaveLength(4)
    const minute = Math.max(...minutes)
    const stages = [
      storm.initialScene,
      spread(storm.initialScene),
      multiAz(storm.initialScene),
      chained(spread(storm.initialScene)),
      storm.referenceSolution,
    ]
    for (const scene of stages) {
      const { crowd } = runLevel(storm, scene)
      expect(crowd).toBeDefined()
      if (crowd) expect(minute).toBeLessThan(playedTicks(crowd))
    }
  })

  it('leaves the reference solution with every star, and nothing to tidy', () => {
    const run = runLevel(storm, storm.referenceSolution)
    expect([run.starCount, run.findings, run.notes]).toEqual([3, [], []])
  })
})

describe('a kite’s minute, as a level states it', () => {
  const withFelixAt = (minute: number, crowd = true) => {
    const copy = structuredClone(storm) as unknown as Record<string, unknown>
    const population = copy.population as Record<string, unknown>[]
    const felix = population.find((kite) => kite.id === 'green-4')
    if (felix) felix.atMinute = minute
    if (!crowd) delete copy.crowd
    return validateLevel(copy, Object.keys(FACT_CARDS))
  }

  it('must fall within the crowd’s run, in whole minutes', () => {
    expect(withFelixAt(25)).toEqual([])
    expect(withFelixAt(26)).toContain(
      'population[3].atMinute: expected a whole minute from 0 to 25',
    )
    expect(withFelixAt(2.5)).toContain(
      'population[3].atMinute: expected a whole minute from 0 to 25',
    )
  })

  it('needs a crowd whose run it flies in', () => {
    expect(withFelixAt(11, false)).toContain(
      'population[3].atMinute: the level has no crowd whose run it could fly in',
    )
  })
})
