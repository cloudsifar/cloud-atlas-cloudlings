// What Professor Oktas says once a level is complete (ADR 0070). Simon, 29 December 2026:
// "yes oktas first then summary. if they keep building Oktas can say 'Ah I see you're a
// perfectionist! Good, keep exploring!'. That can align with other options where Oktas might
// provide hints on how to obtain a third star. He isn't mute and absent once a player has
// completed a level. If they then achieve a third star he says 'Outstanding work!'"
//
// Every level is played here to its end through the store, as a player would, from a sky that
// works but misses its third star, and then improved. What the third star asks for in each
// level is AWS guidance:
// - HTTPS listeners: https://docs.aws.amazon.com/elasticloadbalancing/latest/application/create-https-listener.html
// - Two Availability Zones, and static stability:
//   https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_withstand_component_failures_static_stability.html
// - Block Public Access: https://docs.aws.amazon.com/AmazonS3/latest/userguide/access-control-block-public-access.html
// - Right sizing: https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/select-the-correct-resource-type-size-and-number.html
// - Gaps between network ACL rule numbers: https://docs.aws.amazon.com/vpc/latest/userguide/nacl-rules.html
// - A mount target in each zone: https://docs.aws.amazon.com/efs/latest/ug/accessing-fs.html

import { describe, expect, it } from 'vitest'
import type { Resource, Scene } from '../../src/engine'
import {
  ALL_YOURS,
  allYours,
  atTheEnd,
  earnedMore,
  FELL_SHORT,
  lastWords,
  LETS_SEE,
  OUTSTANDING,
  PERFECTIONIST,
  resultsToHand,
  standing,
  STILL,
  TIGHT_NOW,
  WORDS_LIMIT,
} from '../../src/game/lastWords'
import { cloudlingPosition } from '../../src/game/layout'
import { createStore, narrationTextFor, type Store } from '../../src/game/store'
import {
  LEVELS,
  narrationFigures,
  plainText,
  populationAt,
  runLevel,
  type Level,
  type Stars,
  withFigures,
} from '../../src/levels'
import { openSky, withBrowser } from './skyRecorder'

type Change = (scene: Scene) => void
const solutionOf = (level: Level, ...changes: Change[]): Scene => {
  const scene = structuredClone(level.referenceSolution)
  for (const change of changes) change(scene)
  return scene
}
function the<K extends Resource['kind']>(scene: Scene, kind: K, id?: string) {
  const found = scene.resources.find(
    (each): each is Extract<Resource, { kind: K }> =>
      each.kind === kind && (id === undefined || each.id === id),
  )
  if (!found) throw new Error(`no ${kind}`)
  return found
}

/**
 * One way to finish each level without its third star, and with the second. Not Levels 1 to 3:
 * Level 1 can't be finished without HTTPS, Level 2's story waits for a target in both zones,
 * and in Level 3 what costs the third star costs the second as well (their own tests below).
 */
const WITHOUT_THE_THIRD: Partial<Record<number, Change>> = {
  4: (scene) => void (the(scene, 'ec2-instance', 'upload-1').size = 'medium'),
  5: (scene) => {
    Object.assign(the(scene, 'auto-scaling-group'), { min: 12, desired: 12 })
  },
  6: (scene) => {
    Object.assign(the(scene, 'auto-scaling-group'), { min: 2, desired: 2 })
  },
  7: (scene) => {
    const acl = scene.networkAcls.find((each) => each.id === 'edge-acl')
    if (acl?.inbound[0]) acl.inbound[0].number = 99
  },
  8: (scene) => void (the(scene, 'rds-database').encryption = { kind: 'kms', keyId: null }),
  9: (scene) => {
    const acl = scene.networkAcls.find((each) => each.id === 'edge-acl')
    acl?.inbound.push({ number: 400, action: 'deny', peer: { kind: 'anywhere' }, ports: 'ssh' })
  },
  10: (scene) => {
    const folder = the(scene, 'efs-file-system')
    folder.mountTargets = folder.mountTargets.slice(0, 1)
  },
  11: (scene) => void (the(scene, 'cloudwatch-alarm').queueId = null),
  12: (scene) => void (the(scene, 'auto-scaling-group').purchase = undefined),
}
/**
 * Something no friendly kite needs, on the first thing the level lets the player change: it
 * costs the least privilege star. What a level locks never does (scoring.ts).
 */
const loosen =
  (level: Level): Change =>
  (scene) => {
    const open = (each: { id: string }) => !level.lockedIds.includes(each.id)
    const from = { kind: 'cidr', cidr: '192.0.2.0/24' } as const
    const group = scene.securityGroups.find(open)
    const acl = scene.networkAcls.find(open)
    const role = scene.resources.filter((each) => each.kind === 'iam-role').find(open)
    if (group) group.inbound.push({ ports: 'mysql', peer: from })
    else if (acl) acl.inbound.push({ number: 500, action: 'allow', peer: from, ports: 'mysql' })
    else if (role) role.statements[0]?.actions.push('s3:List')
  }
/** Nobody can get in, so nothing works. */
const BROKEN: Change = (scene) => {
  for (const group of scene.securityGroups) group.inbound = []
}

function fly(store: Store): void {
  store.startRun()
  store.finishRun()
}
/** Plays the level to its last step over this sky: read, open, fly, as each step asks. */
function toTheEnd(level: Level, scene: Scene): Store {
  const narration = level.narration.map((step) =>
    // The flights the story asks for on its way (a bastion host first, in Level 9) are
    // checked with their levels: here any flight will do.
    step.advanceWhen.kind === 'run-finished'
      ? { ...step, advanceWhen: { kind: 'run-finished' as const } }
      : step,
  )
  const store = createStore({ ...level, narration, initialScene: scene })
  for (let turn = 0; turn < 60 && !atTheEnd(store.getState()); turn++) {
    const wants = level.narration[store.getState().narrationIndex]?.advanceWhen
    if (wants?.kind === 'acknowledged') store.acknowledgeNarration()
    else if (wants?.kind === 'card-opened') store.noteCardOpened(wants.subjectId)
    else fly(store)
  }
  return store
}
const change = (store: Store, scene: Scene) => store.applyEdit(() => scene)
/** The step that waits for the level to be complete. */
const completingStep = (level: Level) =>
  level.narration.findIndex((step) => step.advanceWhen.kind === 'level-complete')
const saysIn = (store: Store, verdictIn = true) => lastWords(store.getState(), verdictIn)
const starsOf = (store: Store) => store.getState().completions.at(-1)
/** The name of what `loosen` opened, as the flight's finding has it. */
const looseIn = (store: Store) => {
  const { run, scene } = store.getState().completed!
  const id = run.findings[0]!.subjectId
  return [...scene.securityGroups, ...scene.networkAcls, ...scene.resources].find(
    (each) => each.id === id,
  )!.name
}
const firstLevel = LEVELS[0]!

describe('before the end of a level, after a flight that fell short', () => {
  for (const level of LEVELS)
    it(`Level ${level.id}: keeps his closing words to himself, and says what to look at`, () => {
      // He used to announce that every kite had been answered when 34 of 40 had timed out
      // (Level 5), and that the flood had been stopped as it compromised a server (Level 7).
      const at = completingStep(level)
      const narration = level.narration.slice(at)
      const store = createStore({ ...level, narration, initialScene: solutionOf(level, BROKEN) })
      const asked = narrationTextFor(store.getState())
      for (let flight = 0; flight < 3; flight++) {
        fly(store)
        expect(store.getState().lastRun?.stars.works).toBe(false)
        expect(store.getState().narrationIndex).toBe(0)
        const says = narrationTextFor(store.getState())
        if (level.id > 3) expect(says).toBe(level.narration[at]!.notYet)
        else expect(says).toBe(asked)
        expect(resultsToHand(store.getState(), true)).toBe(false)
      }
    })
})

describe('Professor Oktas after the end of every level', () => {
  for (const level of LEVELS) {
    const { hint, earned } = level.stars.wellArchitected
    const without = WITHOUT_THE_THIRD[level.id]
    const short = () => solutionOf(level, without!)
    // Level 11's quotes the night just flown: see tests/game/rainOnDemand.test.ts.
    const closing = (store: Store) =>
      withFigures(level.narration.at(-1)!.text, narrationFigures(store.getState().lastRun!))
    const loose = loosen(level)

    if (without)
      it(`Level ${level.id}: his lesson first, then the third star, step by step`, () => {
        const store = toTheEnd(level, short())
        expect(starsOf(store)).toEqual({
          works: true,
          leastPrivilege: true,
          wellArchitected: false,
        })

        // His closing words, whole, before any results; which are his to offer.
        expect(saysIn(store)).toEqual({ words: closing(store), pose: 'pleased' })
        expect(resultsToHand(store.getState(), true)).toBe(true)
        expect(standing(store.getState())).toEqual({ stars: '★★☆', note: '1 star still to earn' })

        store.keepBuilding()
        const staying = saysIn(store)!
        expect(staying.words).toBe(`${PERFECTIONIST} The third star is still to earn. ${hint}`)
        expect(staying.pose).toBe('pointing')
        expect(plainText(staying.words).length).toBeLessThanOrEqual(WORDS_LIMIT)

        // The change by itself earns nothing; the flight does.
        change(store, solutionOf(level))
        expect(saysIn(store)).toEqual(staying)
        store.startRun()
        expect(saysIn(store)).toEqual({ words: LETS_SEE, pose: 'idle' })
        store.finishRun()
        expect(saysIn(store, false)).toEqual({ words: LETS_SEE, pose: 'idle' })
        expect(saysIn(store)).toEqual({ words: `${OUTSTANDING} ${earned}`, pose: 'pleased' })
        expect(standing(store.getState())).toEqual({ stars: '★★★', note: OUTSTANDING })
        expect(earnedMore(store.getState().completions)).toBe(true)

        // And on from there: he is never without a word.
        store.keepBuilding()
        // The level's aside with it, which may be all that leads to a hidden card (ADR 0074).
        expect(saysIn(store)!.words).toBe(`${PERFECTIONIST} ${allYours(level)}`)
        expect(plainText(saysIn(store)!.words).length).toBeLessThanOrEqual(WORDS_LIMIT)
        fly(store)
        expect(saysIn(store)!.words).toBe(`${STILL} ${allYours(level)}`)
        expect(earnedMore(store.getState().completions)).toBe(false)
      })

    // Nothing in Level 4 can be opened too far, and in Level 2 that is an objective.
    if (level.id !== 2 && level.id !== 4)
      it(`Level ${level.id}: the second star last, when the third came with the level`, () => {
        const store = toTheEnd(level, solutionOf(level, loose))
        expect(starsOf(store)).toEqual({
          works: true,
          leastPrivilege: false,
          wellArchitected: true,
        })
        store.keepBuilding()
        const words = saysIn(store)!.words
        expect(words).toMatch(`${PERFECTIONIST} The least privilege star is still to earn.`)
        expect(words).toMatch(looseIn(store))
        expect(plainText(words).length).toBeLessThanOrEqual(WORDS_LIMIT)
        change(store, solutionOf(level))
        fly(store)
        expect(saysIn(store)!.words).toBe(`${OUTSTANDING} ${TIGHT_NOW}`)
      })

    if (without && level.id !== 4)
      it(`Level ${level.id}: names what opens too much, in words his window has room for`, () => {
        const store = toTheEnd(level, solutionOf(level, without, loose))
        expect(starsOf(store)).toEqual({
          works: true,
          leastPrivilege: false,
          wellArchitected: false,
        })
        expect(standing(store.getState())).toEqual({ stars: '★☆☆', note: '2 stars still to earn' })
        const name = looseIn(store)
        store.keepBuilding()
        const words = [saysIn(store)!.words]
        expect(words[0]).toMatch(name)

        // The third star before the second: what it means, and that the other is still to come.
        change(store, solutionOf(level, loose))
        fly(store)
        words.push(saysIn(store)!.words)
        expect(words[1]).toMatch(`${OUTSTANDING} That is the third star. ${earned}`)
        expect(words[1]).toMatch(name)

        // Then the second: the last star left, so he says what that one means.
        change(store, solutionOf(level))
        fly(store)
        expect(saysIn(store)!.words).toBe(`${OUTSTANDING} ${TIGHT_NOW}`)

        // A change that gives a star away says so, and that nothing is lost.
        change(store, short())
        fly(store)
        words.push(saysIn(store)!.words)
        expect(words[2]).toMatch('your best is kept')
        expect(words[2]).toMatch('The third star has slipped away.')
        expect(standing(store.getState())).toEqual({ stars: '★★★', note: 'your best so far' })
        for (const each of words) expect(plainText(each).length).toBeLessThanOrEqual(WORDS_LIMIT)
      })

    it(`Level ${level.id}: after a flight that breaks it, sends the player to the objectives`, () => {
      const store = toTheEnd(level, solutionOf(level))
      const completed = store.getState().completed
      store.keepBuilding()
      change(store, solutionOf(level, BROKEN))
      fly(store)
      expect(store.getState().lastRun?.stars.works).toBe(false)
      expect(saysIn(store)).toEqual({ words: FELL_SHORT, pose: 'pointing' })
      expect(standing(store.getState())).toEqual({ stars: '★★★', note: 'your best so far' })
      // The results are still those of the flight that completed the level.
      expect(resultsToHand(store.getState(), true)).toBe(true)
      expect(store.getState().completed).toBe(completed)
      expect(completed?.scene).toEqual(solutionOf(level))
    })
  }
})

describe('the first three levels, where the third star comes with the level', () => {
  const [first, second, third] = LEVELS as [Level, Level, Level]

  it('says "Outstanding work!" beside his closing words when all three come at once', () => {
    for (const level of [first, second, third]) {
      const store = toTheEnd(level, solutionOf(level))
      expect(saysIn(store)).toEqual({ words: level.narration.at(-1)!.text, pose: 'pleased' })
      expect(standing(store.getState())).toEqual({ stars: '★★★', note: OUTSTANDING })
      store.keepBuilding()
      expect(saysIn(store)).toEqual({
        words: `${PERFECTIONIST} ${allYours(level)}`,
        pose: 'pleased',
      })
    }
  })

  it('Level 1: nobody arrives over HTTP, so the level is not complete without its third star', () => {
    const run = runLevel(
      first,
      solutionOf(first, (scene) => {
        the(scene, 'load-balancer').listener = 'http'
        scene.securityGroups[0]!.inbound = [{ ports: 'http', peer: { kind: 'anywhere' } }]
      }),
    )
    expect(run.stars.works).toBe(false)
  })

  it('Level 2: a target taken away afterwards costs the star, and he says how to get it back', () => {
    const store = toTheEnd(second, solutionOf(second))
    change(
      store,
      solutionOf(second, (scene) => void (the(scene, 'load-balancer').targetIds = ['app-a'])),
    )
    fly(store)
    expect(starsOf(store)).toEqual({ works: true, leastPrivilege: true, wellArchitected: false })
    expect(saysIn(store)!.words).toBe(
      `It still works, and your best is kept. The third star has slipped away. ${second.stars.wellArchitected.hint}`,
    )
  })

  it('Level 3: a public policy costs both stars, and putting it right earns both', () => {
    const store = toTheEnd(
      third,
      solutionOf(third, (scene) => {
        the(scene, 's3-bucket').policy = [
          { effect: 'allow', principal: { kind: 'everyone' }, actions: ['s3:Read'] },
        ]
      }),
    )
    expect(starsOf(store)).toEqual({ works: true, leastPrivilege: false, wellArchitected: false })
    store.keepBuilding()
    // In the first levels he reads out what the flight found.
    expect(saysIn(store)!.words).toMatch(store.getState().completed!.run.findings[0]!.message)
    change(store, solutionOf(third))
    fly(store)
    expect(saysIn(store)!.words).toBe(`${OUTSTANDING} ${third.stars.wellArchitected.earned}`)
  })
})

describe('the Cloudlings at the end of a level', () => {
  for (const level of LEVELS) {
    const kite = populationAt(level, level.narration.length - 1).find(
      (each) => each.kind !== 'hostile' && each.saysAtEnd !== undefined,
    )
    if (!kite) continue
    // In Levels 4 to 12 they used to wait for a second flight: the narrator's last step is the
    // one that waits for the level to be complete, and he only passes it at the next.
    it(`Level ${level.id}: ${kite.name ?? kite.id} has a closing line as soon as it is complete`, () =>
      withBrowser((frames) => {
        const store = toTheEnd(level, solutionOf(level))
        const sky = openSky(store, frames)
        sky.draw(1000)
        const feet = cloudlingPosition(kite.groundPosition)
        sky.click({ x: feet.x, y: feet.y - 30 })
        const drawn = sky.draw(1400).join(' ')
        for (const word of kite.saysAtEnd!.split(' ')) expect(drawn).toContain(word)
      }))
  }
})

describe('what he adds once nothing is left to earn', () => {
  it('is the level’s aside, whole, after telling the player that every star is theirs', () => {
    const withAside = LEVELS.filter((level) => level.aside !== undefined)
    expect(withAside.map((level) => level.id)).toEqual([3, 5, 10])
    for (const level of LEVELS)
      expect(allYours(level)).toBe(level.aside ? `${ALL_YOURS} ${level.aside}` : ALL_YOURS)
  })
})

describe('when he speaks, and when the results can be opened', () => {
  it('keeps his closing words up until the results have been read, however often it is flown', () => {
    for (const level of LEVELS.slice(0, 4)) {
      const store = toTheEnd(level, solutionOf(level))
      const closing = saysIn(store)
      fly(store)
      expect(saysIn(store, false)!.words).toBe(LETS_SEE)
      expect(saysIn(store)).toEqual(closing)
      store.keepBuilding()
      fly(store)
      expect(saysIn(store)!.words).toBe(`${STILL} ${allYours(level)}`)
    }
  })

  it('leaves the story alone until the level is complete, and starts it afresh on Reset', () => {
    const store = createStore(firstLevel)
    expect(saysIn(store)).toBe(null)
    expect(resultsToHand(store.getState(), true)).toBe(false)
    store.keepBuilding()
    expect(store.getState().keptBuildingAt).toBe(null)

    const done = toTheEnd(firstLevel, solutionOf(firstLevel))
    done.keepBuilding()
    done.reset()
    expect(done.getState()).toMatchObject({
      completions: [],
      completed: null,
      keptBuildingAt: null,
    })
    expect(saysIn(done)).toBe(null)
  })

  it('gives nothing away, and offers no results, until the objectives have ticked', () => {
    const store = toTheEnd(firstLevel, solutionOf(firstLevel))
    expect(resultsToHand(store.getState(), false)).toBe(false)
    expect(saysIn(store, false)).toEqual({ words: firstLevel.narration.at(-1)!.text, pose: 'idle' })
    store.startRun()
    expect(resultsToHand(store.getState(), true)).toBe(false)
  })

  it('lets Level 12’s story finish: complete three steps early, it still has things to say', () => {
    const last = LEVELS.at(-1)!
    const store = createStore({ ...last, initialScene: solutionOf(last) })
    const at = () => last.narration[store.getState().narrationIndex]!
    for (let turn = 0; turn < 60 && at().id !== 'morning'; turn++) {
      const wants = at().advanceWhen
      if (wants.kind === 'acknowledged') store.acknowledgeNarration()
      else if (wants.kind === 'card-opened') store.noteCardOpened(wants.subjectId)
      else fly(store)
    }
    // The night flew, and completed the level; two steps to read come before his farewell.
    expect(store.getState().completed).not.toBe(null)
    for (const id of ['morning', 'edge-numbers']) {
      expect(at().id).toBe(id)
      expect(saysIn(store)).toBe(null)
      expect(resultsToHand(store.getState(), true)).toBe(false)
      store.acknowledgeNarration()
    }
    expect(saysIn(store)).toEqual({ words: at().text, pose: 'pleased' })
    expect(resultsToHand(store.getState(), true)).toBe(true)
  })

  it('celebrates a flight only when it has more stars than any before', () => {
    const stars = (leastPrivilege: boolean, wellArchitected: boolean): Stars => ({
      works: true,
      leastPrivilege,
      wellArchitected,
    })
    expect(earnedMore([])).toBe(false)
    expect(earnedMore([stars(false, false)])).toBe(true)
    expect(earnedMore([stars(true, false), stars(true, false)])).toBe(false)
    expect(earnedMore([stars(true, false), stars(false, false), stars(true, false)])).toBe(false)
    expect(earnedMore([stars(true, false), stars(true, true)])).toBe(true)
  })

  it('no longer asks after missing stars in his closing words: he does that afterwards', () => {
    for (const level of LEVELS)
      expect(level.narration.at(-1)!.text, `Level ${level.id}`).not.toMatch(
        /third star|missing a star/i,
      )
  })
})
