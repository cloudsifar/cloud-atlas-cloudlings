// Everyone right of the middle faces it (ADR 0065). Simon, 24 December 2026: "Work out where
// the middle of the ground/sky is. Every cloudling standing to the right of centre is
// reversed, facing the other way. The only character I think this might affect is the German
// carrying Frankfurt Today, so make sure he is always on the left hand side ... The reversal
// applies to all of their poses."

import { describe, expect, it } from 'vitest'
import { ART, artPoint, isOneWay, versionsOf as coloursOf, type ArtId } from '../../src/game/art'
import { crowdRunDuration } from '../../src/game/crowdPlayback'
import {
  cloudlingPosition,
  facesLeft,
  KITE_REST,
  kiteRestPosition,
  SKY_MIDDLE,
} from '../../src/game/layout'
import { createStore, type Store } from '../../src/game/store'
import { LEVELS, populationAt, type Level } from '../../src/levels'
import { flyAndLand, openSky, picturesIn, withPictures, type Sky } from './skyRecorder'

const NEWSPAPER_MAN = 'visitor-flat-cap'
const cloudlings = (calls: string[]) =>
  picturesIn(calls, 'cloudling.').filter(({ id }) => !id.startsWith('cloudling.costume.'))

/**
 * A level at its opening; then with everything built, at each step of its story that changes
 * who is on the ground, and at its end.
 */
function* versionsOf(level: Level, frames: Set<FrameRequestCallback>): Generator<[Store, Sky]> {
  const opening = createStore(level)
  yield [opening, openSky(opening, frames)]
  const built = createStore(level)
  built.applyEdit(() => structuredClone(level.referenceSolution))
  const cast = (step: number) =>
    populationAt(level, step)
      .map((kite) => `${kite.id} ${kite.look}`)
      .join()
  let seen = cast(0)
  for (let turn = 0; turn < 60; turn++) {
    const before = built.getState().narrationIndex
    if (before === level.narration.length - 1) break
    if (cast(before) !== seen) {
      seen = cast(before)
      yield [built, openSky(built, frames)]
    }
    built.acknowledgeNarration()
    if (built.getState().narrationIndex > before) continue
    built.startRun()
    built.finishRun()
  }
  yield [built, openSky(built, frames)]
}

describe('the middle of the ground', () => {
  it('is halfway between the panels, with four places to its left and three to its right', () => {
    expect(SKY_MIDDLE).toBe(640)
    expect([0, 1, 2, 3, 4, 5, 6].map((place) => facesLeft(cloudlingPosition(place).x))).toEqual([
      false,
      false,
      false,
      false,
      true,
      true,
      true,
    ])
  })
})

describe('which way a Cloudling faces', () => {
  for (const level of LEVELS)
    it(`is towards the middle on Level ${level.id}, in every pose, before a flight and after`, () =>
      withPictures((frames) => {
        const posed = new Set<string>()
        for (const [store, sky] of versionsOf(level, frames)) {
          const before = sky.draw(1000)
          const landed = flyAndLand(store, sky, 1000)
          for (const { id, at, mirrored } of [...cloudlings(before), ...cloudlings(landed)]) {
            expect(`${id} at ${Math.round(at.x)}: ${mirrored}`).toBe(
              `${id} at ${Math.round(at.x)}: ${facesLeft(at.x)}`,
            )
            if (mirrored) posed.add(id.split('.').at(-1)!)
          }
        }
        // Somebody stands on the right in more than one pose: in every level but Level 6,
        // whose four stand on the left with the crowd behind them, and 11, whose cast is three.
        const onTheRight = level.narration.some((_, step) =>
          populationAt(level, step).some((kite) => kite.groundPosition > 3),
        )
        if (onTheRight) expect(posed.size).toBeGreaterThan(1)
      }))

  it('holds in flight, too, and for the attackers most of all', () =>
    withPictures((frames) => {
      const store = createStore(LEVELS.find((each) => each.slug === 'the-wrong-kite')!)
      const sky = openSky(store, frames)
      sky.draw(1000)
      store.startRun()
      sky.view.play()
      for (const time of [1100, 2500, 5000, 9000])
        for (const { at, mirrored } of cloudlings(sky.draw(time)))
          expect(mirrored).toBe(facesLeft(at.x))
    }))
})

describe('the string', () => {
  it('is in the hand on the side the Cloudling faces, its kite waiting on that side', () => {
    for (const place of [0, 3, 4, 6]) {
      const feet = cloudlingPosition(place)
      const side = facesLeft(feet.x) ? -1 : 1
      expect(kiteRestPosition(place)).toEqual({
        x: feet.x + side * KITE_REST.aside,
        y: feet.y - KITE_REST.up,
      })
    }
    // The hand a picture marks goes to the other side with it, at the same height.
    const feet = { x: 850, y: 612 }
    const right = artPoint('cloudling.camila.idle', 'hand', feet)!
    const left = artPoint('cloudling.camila.idle', 'hand', feet, 1, true)!
    expect(right.x).toBeGreaterThan(feet.x)
    expect(left.x - feet.x).toBeCloseTo(feet.x - right.x, 6)
    expect(left.y).toBe(right.y)
  })

  it('leads to a kite waiting there in every level, and not on the other side', () =>
    withPictures((frames) => {
      for (const level of LEVELS) {
        const store = createStore(level)
        const calls = openSky(store, frames).draw(1000)
        // Something is drawn at each kite's place, and nothing at the place on its
        // Cloudling's other side.
        const drawnAt = (x: number, y: number) =>
          calls.some((call) => {
            const [, at, height] = /^translate\((.+),(.+)\)$/.exec(call) ?? []
            return Math.abs(Number(at) - x) < 1 && Math.abs(Number(height) - y) < 8
          })
        for (const kite of populationAt(level, 0)) {
          const feet = cloudlingPosition(kite.groundPosition)
          const { x, y } = kiteRestPosition(kite.groundPosition)
          expect(drawnAt(x, y)).toBe(true)
          expect(drawnAt(2 * feet.x - x, y)).toBe(false)
        }
      }
    }))
})

describe('the man with Frankfurt Today', () => {
  it('is the only one with words on him', () => {
    // (Brazil's flag has words on it, too: kites.test.ts.)
    const marked = (Object.keys(ART) as ArtId[]).filter(
      (id) => ART[id].oneWay && id.startsWith('cloudling.'),
    )
    // In his navy coat, and in his red and his camel ones (ADR 0066).
    expect(new Set(marked)).toEqual(
      new Set(
        coloursOf(NEWSPAPER_MAN).flatMap((look) =>
          ['idle', 'cheer', 'droop'].map((pose) => `cloudling.${look}.${pose}`),
        ),
      ),
    )
    expect(coloursOf(NEWSPAPER_MAN)).toContain('visitor-flat-cap-red')
    for (const look of coloursOf(NEWSPAPER_MAN)) expect(isOneWay(look)).toBe(true)
    expect(isOneWay('visitor-man')).toBe(false)
  })

  it('always stands on the left and is never turned round, all through a crowd’s day', () =>
    withPictures((frames) => {
      const seen: Record<string, number> = {}
      const there = (level: Level) =>
        level.crowdLooks?.includes(NEWSPAPER_MAN) ||
        level.population.some((kite) => kite.look === NEWSPAPER_MAN)
      for (const level of LEVELS.filter(there))
        for (const [store, sky] of versionsOf(level, frames)) {
          sky.draw(1000)
          store.startRun()
          sky.view.play()
          const crowd = store.getState().lastRun?.crowd
          if (!crowd) continue
          for (let time = 1100; time < 1000 + crowdRunDuration(crowd); time += 900)
            for (const { at, mirrored } of picturesIn(
              sky.draw(time),
              `cloudling.${NEWSPAPER_MAN}`,
            )) {
              seen[level.id] = (seen[level.id] ?? 0) + 1
              expect(at.x).toBeLessThanOrEqual(SKY_MIDDLE)
              expect(mirrored).toBe(false)
            }
        }
      // He is there to be seen: at the Skyway's uploads, and on Crowd Day.
      expect(seen[4]).toBeGreaterThan(0)
      expect(seen[5]).toBeGreaterThan(0)
    }))

  it('stands on the left where a level names him', () => {
    let named = 0
    for (const level of LEVELS)
      for (const kite of level.narration.flatMap((_, step) => populationAt(level, step)))
        if (kite.look && isOneWay(kite.look)) {
          named += 1
          expect(facesLeft(cloudlingPosition(kite.groundPosition).x)).toBe(false)
        }
    // Visitor A, at the Skyway (Level 4).
    expect(named).toBeGreaterThan(0)
  })
})

describe('the face in a speech bubble', () => {
  it('is turned as its Cloudling is, and looks in over its words from either end', () =>
    withPictures((frames) => {
      const level = LEVELS.find((each) => each.slug === 'the-wrong-kite')!
      const store = createStore(level)
      const sky = openSky(store, frames)
      let time = 1000
      for (const kite of level.population) {
        const feet = cloudlingPosition(kite.groundPosition)
        sky.draw((time += 1000))
        sky.click({ x: feet.x, y: feet.y - 30 })
        const calls = sky.draw((time += 400))
        const [face] = picturesIn(calls, 'face.')
        expect(face?.mirrored).toBe(facesLeft(feet.x))
        const drawn = Number(calls[face!.order]!.split(',').at(-4))
        const start = face!.mirrored ? face!.at.x - drawn - 90 : drawn
        // The words come after the face, or before it: never under it.
        const words = calls
          .slice(face!.order)
          .flatMap((call) => /^fillText\(.*,(-?[\d.]+),-?[\d.]+\)$/.exec(call)?.[1] ?? [])
          .map(Number)
        expect(words.length).toBeGreaterThan(0)
        for (const x of words)
          if (face!.mirrored) expect(x).toBeLessThan(start)
          else expect(x).toBeGreaterThan(start + 90)
        sky.click({ x: feet.x, y: feet.y - 30 })
      }
    }))
})
