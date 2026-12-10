// Professor Oktas's lines in the twelve levels (ADR 0047). Simon, 10 December 2026: on a
// step with several things to do, "so you have done a,b,c, what else do you need to do?";
// in early levels "he might say it explicitly"; and "it's not as detailed as the hints
// ... it's more 'check the NAT'". He agreed the fade: Levels 1 to 3 tell, 4 to 9 point,
// 10 to 12 ask.
//
// Two goals are now written as their parts, so he can say which are done: Level 11's
// function (its trigger, then where it saves) and Level 12's distribution (placed, its
// origin, origin access control, the default root object). Each is the same test as
// before, checked here on every way of half-finishing it.

import { describe, expect, it } from 'vitest'
import { evaluatePredicate, type Predicate, type Scene } from '../../src/engine'
import {
  placeFromPalette,
  setDistribution,
  setFunctionOutputBucket,
  setFunctionTrigger,
} from '../../src/game/edits'
import { ALL_DONE, professorSays, WHAT_ELSE, wordsFor } from '../../src/game/professor'
import {
  FACT_CARDS,
  goalParts,
  LEVELS,
  runLevel,
  validateLevel,
  type Level,
  type NarrationStep,
} from '../../src/levels'

const levelCalled = (slug: string): Level => {
  const level = LEVELS.find((each) => each.slug === slug)
  if (!level) throw new Error(`no level ${slug}`)
  return level
}
/** Every step that waits for the sky, with its level and index. */
const askable = LEVELS.flatMap((level) =>
  level.narration.flatMap((step, index) =>
    step.advanceWhen.kind === 'scene' ? [{ level, step, index }] : [],
  ),
)
const partsOf = (step: NarrationStep): Predicate[] =>
  step.advanceWhen.kind === 'scene' ? goalParts(step.advanceWhen.predicate) : []

describe('Professor Oktas in the levels', () => {
  it('tells in Levels 1 to 3, points in 4 to 9 and asks in 10 to 12', () => {
    for (const level of LEVELS)
      expect(level.professor, `Level ${level.id}`).toBe(
        level.id <= 3 ? 'tells' : level.id <= 9 ? 'points' : 'asks',
      )
  })

  it('can be asked on every step that waits for the sky: 35 of them', () => {
    expect(askable).toHaveLength(35)
    const byTone = (tone: Level['professor']) =>
      askable.filter((each) => each.level.professor === tone).length
    expect([byTone('tells'), byTone('points'), byTone('asks')]).toEqual([12, 11, 12])
    for (const level of LEVELS)
      for (const step of level.narration)
        if (step.advanceWhen.kind !== 'scene') expect(step.professor).toBeUndefined()
  })

  it('has something left to say as each level starts, and nothing in its finished sky', () => {
    for (const { level, step, index } of askable) {
      const at = (scene: Scene) =>
        professorSays({
          level,
          narrationIndex: index,
          scene,
          lastRun: runLevel(level, scene, index),
        })
      expect(at(level.initialScene), `${level.slug} ${step.id}`).not.toBe(ALL_DONE)
      // The levels keep their scene steps cumulative: each holds in the reference solution.
      expect(at(level.referenceSolution), `${level.slug} ${step.id}`).toBe(ALL_DONE)
    }
  })

  it('never says more than the narrator may (330 characters), whatever is done', () => {
    for (const { level, step } of askable) {
      const parts = partsOf(step).length
      for (let mask = 0; mask < 2 ** parts - 1; mask++) {
        const done = [...Array(parts).keys()].map((part) => (mask & (1 << part)) !== 0)
        const words = wordsFor(level, step, done)
        expect(words.length, `${level.slug} ${step.id}: ${words}`).toBeLessThanOrEqual(330)
        expect(words).not.toBe(ALL_DONE)
      }
    }
  })

  it('says what is done in its own words for each part, never the same twice', () => {
    for (const { level, step } of askable) {
      const parts = partsOf(step).length
      if (parts < 2) continue
      const done = (step.professor ?? []).map((line) => line.done ?? '')
      expect(new Set(done).size, `${level.slug} ${step.id}`).toBe(parts)
      // Each part done alone, and all but the last: named once each, and only those.
      for (let waiting = 0; waiting < parts; waiting++) {
        const words = wordsFor(
          level,
          step,
          done.map((_, part) => part !== waiting),
        )
        expect(words.startsWith("So you've "), words).toBe(true)
        done.forEach((line, part) =>
          expect(words.split(line).length - 1, `${step.id}: ${line}`).toBe(
            part === waiting ? 0 : 1,
          ),
        )
        if (level.professor === 'asks') expect(words.endsWith(WHAT_ELSE)).toBe(true)
      }
    }
  })
})

describe('the goals written as their parts are the same tests as before', () => {
  const sameAsBefore = (step: NarrationStep, before: Predicate, scenes: Scene[]) => {
    for (const scene of scenes) {
      const parts = partsOf(step).every((part) => evaluatePredicate(scene, [], part))
      expect(parts).toBe(evaluatePredicate(scene, [], before))
    }
  }

  it("Level 11: the function's trigger and where it saves", () => {
    const level = levelCalled('rain-on-demand')
    const step = level.narration.find((each) => each.id === 'thumbnail-poll')
    if (!step) throw new Error('no thumbnail-poll')
    const before: Predicate = {
      kind: 'function-set-up',
      functionId: 'thumbnail-function',
      triggerQueueId: 'thumbnail-queue',
      outputBucketId: 'thumbnails-bucket',
    }
    const placed = ['thumbnails-bucket', 'thumbnail-queue', 'thumbnail-function'].reduce(
      (scene, id) => {
        const entry = level.palette.find((each) => each.resource.id === id)
        if (!entry) throw new Error(`no ${id}`)
        return placeFromPalette(scene, entry)
      },
      level.initialScene,
    )
    const polling = setFunctionTrigger(placed, 'thumbnail-function', 'thumbnail-queue')
    const saving = setFunctionOutputBucket(placed, 'thumbnail-function', 'thumbnails-bucket')
    const both = setFunctionOutputBucket(polling, 'thumbnail-function', 'thumbnails-bucket')
    const wrongQueue = setFunctionTrigger(both, 'thumbnail-function', 'frame-log-queue')
    const wrongBucket = setFunctionOutputBucket(
      both,
      'thumbnail-function',
      'animation-frames-bucket',
    )
    sameAsBefore(step, before, [
      level.initialScene,
      placed,
      polling,
      saving,
      both,
      wrongQueue,
      wrongBucket,
      level.referenceSolution,
    ])
    expect(evaluatePredicate(both, [], before)).toBe(true)
  })

  it('Level 12: the distribution, its origin, origin access control and root object', () => {
    const level = levelCalled('opening-night')
    const step = level.narration.find((each) => each.id === 'place-cdn')
    if (!step) throw new Error('no place-cdn')
    const before: Predicate = {
      kind: 'distribution-serves',
      distributionId: 'yukidako-preview-distribution',
      bucketId: 'preview-bucket',
      originAccessControl: true,
      defaultRootObject: 'index.html',
    }
    const entry = level.palette.find((each) => each.resource.id === 'yukidako-preview-distribution')
    if (!entry) throw new Error('no distribution in the tray')
    const placed = placeFromPalette(level.initialScene, entry)
    const set = (change: Parameters<typeof setDistribution>[2]) =>
      setDistribution(placed, 'yukidako-preview-distribution', change)
    const scenes = [
      level.initialScene,
      placed,
      set({ originBucketId: 'preview-bucket' }),
      set({ originBucketId: 'preview-bucket', originAccessControl: true }),
      set({ originBucketId: 'preview-bucket', defaultRootObject: 'index.html' }),
      set({ originAccessControl: true, defaultRootObject: 'index.html' }),
      set({
        originBucketId: 'preview-bucket',
        originAccessControl: true,
        defaultRootObject: 'index.html',
      }),
      set({
        originBucketId: 'preview-bucket',
        originAccessControl: false,
        defaultRootObject: 'index.html',
      }),
      set({
        originBucketId: 'preview-bucket',
        originAccessControl: true,
        defaultRootObject: 'back-soon.html',
      }),
      level.referenceSolution,
    ]
    sameAsBefore(step, before, scenes)
    expect(evaluatePredicate(scenes[6] ?? placed, [], before)).toBe(true)
  })
})

describe('his lines, as a level states them', () => {
  const storm = levelCalled('storm-front')
  const spread = storm.narration.findIndex((step) => step.id === 'spread')
  const edited = (change: (copy: Record<string, unknown>) => void) => {
    const copy = structuredClone(storm) as unknown as Record<string, unknown>
    change(copy)
    return validateLevel(copy, Object.keys(FACT_CARDS))
  }
  const steps = (copy: Record<string, unknown>) => copy.narration as Record<string, unknown>[]

  it('needs a way of answering', () => {
    expect(edited((copy) => delete copy.professor)).toContain(
      'professor: expected "tells", "points" or "asks"',
    )
  })

  it('belong only to a step that waits for the sky', () => {
    expect(
      edited((copy) => {
        const first = steps(copy)[0]
        if (first) first.professor = [{ nudge: 'Check the sky.' }]
      }),
    ).toContain(
      "narration[0].professor: only a step that waits for the scene has the professor's lines",
    )
  })

  it('where he points: one line per part, each "Check …", and short', () => {
    expect(
      edited((copy) => {
        const step = steps(copy)[spread]
        if (step) delete step.professor
      }),
    ).toContain(
      `narration[${spread}].professor: where he points, a step needs a line for each part of its goal`,
    )
    expect(
      edited((copy) => {
        const step = steps(copy)[spread]
        if (step) step.professor = [{ nudge: 'Spread the fleet across both zones.' }]
      }),
    ).toContain(
      `narration[${spread}].professor[0].nudge: where he points, a nudge starts "Check" and is at most 72 characters`,
    )
    expect(
      edited((copy) => {
        const step = steps(copy)[spread]
        if (step) step.professor = [{ nudge: 'Check the fleet.' }, { nudge: 'Check the zones.' }]
      }),
    ).toContain(`narration[${spread}].professor: expected 1 line(s), one for each part of the goal`)
  })

  it('where he asks: no nudges, and what is done for each part of a goal in parts', () => {
    const night = levelCalled('opening-night')
    const door = night.narration.findIndex((step) => step.id === 'front-door')
    const errors = (change: (step: Record<string, unknown>) => void) => {
      const copy = structuredClone(night) as unknown as Record<string, unknown>
      const step = (copy.narration as Record<string, unknown>[])[door]
      if (step) change(step)
      return validateLevel(copy, Object.keys(FACT_CARDS))
    }
    expect(
      errors((step) => {
        const lines = step.professor as Record<string, unknown>[]
        if (lines[0]) lines[0].nudge = 'Check the route table.'
      }),
    ).toContain(`narration[${door}].professor[0].nudge: where he asks, he doesn't nudge`)
    expect(errors((step) => delete step.professor)).toContain(
      `narration[${door}].professor: a goal in 4 parts needs a line for each, to say what's done`,
    )
    const badDone = `narration[${door}].professor[1].done: expected what's done, to follow "So you've": lower case, no commas or full stop, at most 72 characters`
    for (const done of [
      'Set the listener to HTTPS',
      'set the listener to HTTPS.',
      'set the listener, to HTTPS',
    ])
      expect(
        errors((step) => {
          const lines = step.professor as Record<string, unknown>[]
          if (lines[1]) lines[1].done = done
        }),
      ).toContain(badDone)
  })
})
