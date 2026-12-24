// Professor Oktas speaks up when flight after flight goes wrong (ADR 0063). Simon, 24
// December 2026, stuck on Level 12 with seats.yukidako.jp pointing at the preview: "The
// problem here is that it was easy to miss. I think professor Oktas ought to tell the player
// to change a setting if 3 successive flights produce a failure."

import { describe, expect, it } from 'vitest'
import type { Scene } from '../../src/engine'
import { adviceAfter, FLIGHTS_BEFORE_ADVICE, troubleIn } from '../../src/game/advice'
import {
  addSecurityGroupRule,
  removeResource,
  setGroupSettings,
  setRecordTarget,
} from '../../src/game/edits'
import { ASK_AGAIN, professorAdvises } from '../../src/game/professor'
import { createStore, type Store } from '../../src/game/store'
import { gotThrough, LEVELS, runLevel, type Level } from '../../src/levels'

const levelCalled = (slug: string): Level => LEVELS.find((each) => each.slug === slug)!
const openingNight = levelCalled('opening-night')
const stepId = (store: Store) => {
  const { level, narrationIndex } = store.getState()
  return level.narration[narrationIndex]?.id
}
const fly = (store: Store) => {
  store.startRun()
  store.finishRun()
}
const advice = (store: Store) => professorAdvises(store.getState())

/** Level 12 read and flown on to a step, the finished sky already built. */
function openingNightAt(id: string): Store {
  const store = createStore(openingNight)
  store.applyEdit(() => structuredClone(openingNight.referenceSolution))
  for (let turn = 0; turn < 60 && stepId(store) !== id; turn++) {
    const before = stepId(store)
    store.acknowledgeNarration()
    if (stepId(store) === before) fly(store)
  }
  expect(stepId(store)).toBe(id)
  return store
}

describe('Level 12, as Simon was stuck on it', () => {
  /** Everything right but one record: seats leads to the preview, not the load balancer. */
  const stuck = () => {
    const store = openingNightAt('bookings-fly')
    store.applyEdit((scene) =>
      setRecordTarget(scene, 'studio-zone', 'seats', 'yukidako-preview-distribution'),
    )
    return store
  }
  const outcomes = (store: Store) =>
    Object.fromEntries(
      store.getState().lastRun!.kiteRuns.map(({ kite, result }) => [kite.id, result.outcome]),
    )

  it('shows who is wronged by it: Aoi has not booked, and neither attacker got in', () => {
    const store = stuck()
    fly(store)
    expect(outcomes(store)).toEqual({
      aoi: 'blocked',
      mei: 'delivered',
      kaito: 'delivered',
      anonymous: 'blocked',
      'red-script': 'blocked',
      'red-flood': 'blocked',
    })
  })

  it('has Professor Oktas name the record as the third flight lands, and not before', () => {
    const store = stuck()
    fly(store)
    expect(advice(store)).toBeNull()
    fly(store)
    expect(advice(store)).toBeNull()
    fly(store)
    expect(advice(store)).toMatch(/^Three flights in a row with something wrong\. /)
    expect(advice(store)).toMatch(
      "Aoi's kite asked for seats.yukidako.jp, and was sent to yukidako-preview-distribution. Check where seats leads, on yukidako.jp's card.",
    )
    fly(store)
    expect(advice(store)).toMatch(/^Four flights in a row/)
    // Put right, the flight goes as it should, and the count is over.
    store.applyEdit((scene) => setRecordTarget(scene, 'studio-zone', 'seats', 'bookings-alb'))
    fly(store)
    expect(advice(store)).toBeNull()
    expect(store.getState().troubledFlights).toBe(0)
  })

  it('says so on a step that waits for a change, too, and that he can be asked about it', () => {
    const store = openingNightAt('bookings-fly')
    // Back at the fleet's step, its security group's rule taken away: Simon's step 15.
    store.applyEdit((scene) => ({
      ...setRecordTarget(scene, 'studio-zone', 'seats', 'yukidako-preview-distribution'),
      securityGroups: scene.securityGroups.map((group) =>
        group.id === 'bookings-fleet-sg' ? { ...group, inbound: [] } : group,
      ),
    }))
    expect(stepId(store)).toBe('fleet')
    for (let flight = 0; flight < FLIGHTS_BEFORE_ADVICE; flight++) fly(store)
    expect(advice(store)).toMatch('Check where seats leads')
    expect(advice(store)?.endsWith(ASK_AGAIN)).toBe(true)
  })
})

describe('the count of flights with something wrong', () => {
  const crowdDay = levelCalled('crowd-day')

  it('goes on through changes to the sky, and starts again with the level', () => {
    const store = createStore(openingNight)
    fly(store)
    store.applyEdit((scene) => setRecordTarget(scene, 'studio-zone', 'watch', null))
    fly(store)
    expect(store.getState().troubledFlights).toBe(2)
    store.reset()
    expect(store.getState().troubledFlights).toBe(0)
  })

  it('leaves out trouble the narrator was waiting for: it belongs to the story', () => {
    // Level 7 opens with three attackers getting in, and asks for the flight that shows it.
    const store = createStore(levelCalled('the-wrong-kite'))
    fly(store)
    expect(stepId(store)).toBe('what-happened')
    expect(
      store.getState().lastRun!.kiteRuns.some((each) => each.result.outcome === 'breach'),
    ).toBe(true)
    expect(store.getState().troubledFlights).toBe(0)
  })

  it('counts a crowd left without answers, though every named kite got through', () => {
    const fleet = crowdDay.referenceSolution.resources.find(
      (each) => each.kind === 'auto-scaling-group',
    )!
    const scene = setGroupSettings(structuredClone(crowdDay.referenceSolution), fleet.id, {
      scaling: null,
    })
    const at = crowdDay.narration.length
    const run = runLevel(crowdDay, scene, at)
    const sound = runLevel(crowdDay, crowdDay.referenceSolution, at)
    expect(troubleIn(crowdDay, scene, run, sound)?.check).toMatch('grow with the crowd')
  })

  it('finds nothing wrong with any level’s own solution, at any step', () => {
    for (const level of LEVELS)
      level.narration.forEach((_, index) => {
        const run = runLevel(level, level.referenceSolution, index)
        expect(troubleIn(level, level.referenceSolution, run, run)).toBeNull()
      })
  })
})

describe('the setting he points at', () => {
  /** Level by level, one thing at a time taken out of the finished sky, and what to look for. */
  function* breakages(level: Level): Generator<{ broken: string; scene: Scene; names: string[] }> {
    const sound = level.referenceSolution
    const nameOf = (id: string) => sound.resources.find((each) => each.id === id)?.name ?? id
    const changed = (change: (scene: Scene) => void) => {
      const scene = structuredClone(sound)
      change(scene)
      return scene
    }
    for (const [index, group] of sound.securityGroups.entries())
      for (const way of ['inbound', 'outbound'] as const)
        for (const rule of group[way].keys())
          yield {
            broken: `${group.id}'s ${way} rule ${rule}`,
            scene: changed((scene) => void scene.securityGroups[index]![way].splice(rule, 1)),
            names: ['security group'],
          }
    for (const [index, table] of sound.routeTables.entries())
      for (const route of table.routes.keys())
        yield {
          broken: `${table.id}'s route ${route}`,
          scene: changed((scene) => void scene.routeTables[index]!.routes.splice(route, 1)),
          names: ['route table'],
        }
    for (const [index, resource] of sound.resources.entries()) {
      if (resource.kind === 'waf-web-acl')
        for (const rule of resource.rules.keys())
          yield {
            broken: `${resource.name}'s rule ${rule}`,
            scene: changed((scene) => {
              const acl = scene.resources[index]
              if (acl?.kind === 'waf-web-acl') acl.rules.splice(rule, 1)
            }),
            names: [resource.name],
          }
      if (resource.kind === 'route53-zone')
        for (const record of resource.records)
          for (const wrong of [null, ...resource.records.map((each) => each.targetId)])
            if (wrong !== record.targetId)
              yield {
                broken: `${record.name} leading to ${wrong}`,
                scene: setRecordTarget(structuredClone(sound), resource.id, record.name, wrong),
                names: [`Check where ${record.name} leads`],
              }
      if (level.lockedIds.includes(resource.id)) continue
      // Taken out: its own name, or what it was for (a load balancer's targets, a role).
      const forIt = {
        'auto-scaling-group': ['targets'],
        'ec2-instance': ['share one place', 'servers'],
        'iam-role': ['the role'],
        'internet-gateway': ['Internet Gateway'],
        'nat-gateway': ['route table'],
        'session-manager': ['what else could let an admin in'],
        'user-pool': ['sign-in'],
        's3-bucket': [nameOf(resource.id), 'what does it serve'],
      } as Partial<Record<typeof resource.kind, string[]>>
      yield {
        broken: `no ${resource.name}`,
        scene: removeResource(structuredClone(sound), resource.id),
        names: forIt[resource.kind] ?? [nameOf(resource.id), 'sign-in'],
      }
    }
  }

  for (const level of LEVELS)
    it(`is the one that is wrong, for every part of Level ${level.id}'s sky`, () => {
      const at = level.narration.length - 1
      const sound = runLevel(level, level.referenceSolution, at)
      let found = 0
      for (const { broken, scene, names } of breakages(level)) {
        const run = runLevel(level, scene, at)
        const trouble = troubleIn(level, scene, run, sound)
        const wronged = run.kiteRuns.some(({ kite, result }) => {
          const should = sound.kiteRuns.find((each) => each.kite.id === kite.id)
          return should && gotThrough(should.result.outcome) !== gotThrough(result.outcome)
        })
        if (wronged) expect(trouble, broken).not.toBeNull()
        if (!trouble) continue
        found++
        const words = `${broken}: ${trouble.check}`
        expect(names.some((name) => trouble.check.includes(name)) ? words : `${words} (!)`).toBe(
          words,
        )
        // In his bubble whole, with room for the line that he can be asked.
        const said = `${adviceAfter(FLIGHTS_BEFORE_ADVICE, trouble)} ${ASK_AGAIN}`
        expect(said.length).toBeLessThanOrEqual(330)
      }
      expect(found).toBeGreaterThan(3)
    })

  it('is the web ACL when it hangs there protecting nothing', () => {
    const scene = structuredClone(openingNight.referenceSolution)
    const acl = scene.resources.find((each) => each.kind === 'waf-web-acl')
    if (acl?.kind === 'waf-web-acl') acl.loadBalancerId = null
    const at = openingNight.narration.length - 1
    const run = runLevel(openingNight, scene, at)
    const sound = runLevel(openingNight, openingNight.referenceSolution, at)
    expect(troubleIn(openingNight, scene, run, sound)?.check).toBe(
      'bookings-web-acl protects nothing yet: put it on the load balancer.',
    )
  })

  it('never blames a rule that opens too much: that is the star’s business', () => {
    const scene = addSecurityGroupRule(
      structuredClone(openingNight.referenceSolution),
      'bookings-db-sg',
      'inbound',
      { ports: 'mysql', peer: { kind: 'anywhere' } },
    )
    const at = openingNight.narration.length - 1
    const run = runLevel(openingNight, scene, at)
    expect(
      troubleIn(
        openingNight,
        scene,
        run,
        runLevel(openingNight, openingNight.referenceSolution, at),
      ),
    ).toBeNull()
  })
})
