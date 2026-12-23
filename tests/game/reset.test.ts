// Reset level starts the level again, exactly as it first opened (ADR 0061). Simon, 23
// December 2026: "clicking reset level does not reset the character poses. On level 7 the
// hackers are still laughing and their red kites have reached the web servers ... We need
// to make sure that reset level is a proper reset so all cloudlings are restored to their
// starting position."
//
// The sky view is run here on a stand-in canvas that writes down every call made on it, so
// "exactly as it first opened" can be checked to the letter: the first frame after a reset
// is the frame a sky opened that moment would draw.

import { describe, expect, it } from 'vitest'
import { createStore, type Store } from '../../src/game/store'
import { LEVELS, type Level } from '../../src/levels'
import { flyAndLand, openSky, withBrowser } from './skyRecorder'

/** Every step passed by Next, so the level is as far on as it goes without building. */
function readOn(store: Store, level: Level): void {
  for (let step = 0; step < level.narration.length; step++) store.acknowledgeNarration()
}

describe('Reset level', () => {
  for (const level of LEVELS)
    it(`draws Level ${level.id} as it first opened, straight after a flight and after a change`, () =>
      withBrowser((frames) => {
        const freshAt = (time: number) => openSky(createStore(level), frames).draw(time)
        expect(freshAt(1300).length).toBeGreaterThan(100)

        // Straight after the first flight, attackers inside and kites holding on.
        const store = createStore(level)
        const sky = openSky(store, frames)
        sky.draw(1000)
        expect(flyAndLand(store, sky, 1000)).not.toEqual(freshAt(1200))
        store.reset()
        expect(sky.draw(1300)).toEqual(freshAt(1300))

        // On with the story, a finished sky, another flight, then straight after a change.
        readOn(store, level)
        store.applyEdit(() => structuredClone(level.referenceSolution))
        readOn(store, level)
        flyAndLand(store, sky, 5000)
        store.undo()
        sky.draw(5250)
        store.reset()
        expect(sky.draw(5300)).toEqual(freshAt(5300))
      }))

  it('sends home Level 7’s attackers, who are still inside when it is pressed', () =>
    withBrowser((frames) => {
      const level = LEVELS.find((each) => each.slug === 'the-wrong-kite')!
      const fresh = openSky(createStore(level), frames).draw(60_000)
      const store = createStore(level)
      const sky = openSky(store, frames)
      sky.draw(1000)
      flyAndLand(store, sky, 1000)
      // The sky as it opens lets all three in, so nothing the player did turned them away.
      const inside = store
        .getState()
        .lastRun!.kiteRuns.filter((each) => each.result.outcome === 'breach')
      expect(inside).toHaveLength(3)
      store.reset()
      expect(sky.draw(60_000)).toEqual(fresh)
      // And they stay home: the next frame is a fresh sky's too.
      expect(sky.draw(61_000)).toEqual(openSky(createStore(level), frames).draw(61_000))
    }))

  it('puts everything in the store back but the count of goes', () => {
    for (const level of LEVELS) {
      const store = createStore(level)
      const opened = store.getState()
      expect(opened.attempt).toBe(1)
      store.startRun()
      store.finishRun()
      store.applyEdit(() => structuredClone(level.referenceSolution))
      store.noteCardOpened('alb')
      store.revealHint(level.objectives[0]!.id)
      store.reset()
      expect(store.getState()).toEqual({ ...opened, attempt: 2 })
      store.reset()
      expect(store.getState().attempt).toBe(3)
    }
  })
})
