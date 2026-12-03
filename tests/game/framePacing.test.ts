// How often the sky is redrawn (ADR 0035). Simon, 3 December 2026: the game made his
// laptop's fans race in any browser. The sky was redrawn every display refresh even when
// nothing moved; now it is redrawn 20 times a second while idle, and at the display's
// rate while anything moves. Each scene's layout is worked out once.
//
// No AWS behaviour is modelled here; there is no documentation page to cite.

import { describe, expect, it } from 'vitest'
import { placeFromPalette } from '../../src/game/edits'
import {
  EFFECT_MS,
  frameDue,
  IDLE_FRAME_MS,
  INPUT_GRACE_MS,
  needsFullRate,
  type SkyActivity,
} from '../../src/game/framePacing'
import { layoutScene } from '../../src/game/layout'
import { LEVELS } from '../../src/levels'

const idle: SkyActivity = {
  changed: false,
  flying: false,
  handling: false,
  sinceInput: 60000,
  animating: false,
  effectAges: [],
}

describe('how often the sky is drawn', () => {
  it('draws 20 times a second while nothing moves', () => {
    expect(needsFullRate(idle)).toBe(false)
    // Display refreshes at 60 Hz: every third is drawn.
    const refreshes = Array.from({ length: 61 }, (_, index) => (index * 1000) / 60)
    let lastDrawnAt = -Infinity
    let drawn = 0
    for (const now of refreshes) {
      if (!frameDue(now, lastDrawnAt, false)) continue
      lastDrawnAt = now
      drawn++
    }
    expect(drawn).toBe(21) // a second's worth, both ends included
    expect(IDLE_FRAME_MS).toBe(50)
  })

  it('draws every refresh during a flight, a drag, or a change just made', () => {
    expect(needsFullRate({ ...idle, flying: true })).toBe(true)
    expect(needsFullRate({ ...idle, handling: true })).toBe(true)
    expect(needsFullRate({ ...idle, changed: true })).toBe(true)
    expect(needsFullRate({ ...idle, animating: true })).toBe(true)
    expect(frameDue(1000, 995, true)).toBe(true)
  })

  it('stays at full rate briefly after the pointer moves or an effect begins', () => {
    expect(needsFullRate({ ...idle, sinceInput: INPUT_GRACE_MS - 1 })).toBe(true)
    expect(needsFullRate({ ...idle, sinceInput: INPUT_GRACE_MS })).toBe(false)
    expect(needsFullRate({ ...idle, effectAges: [EFFECT_MS + 500, EFFECT_MS - 1] })).toBe(true)
    expect(needsFullRate({ ...idle, effectAges: [EFFECT_MS] })).toBe(false)
  })
})

describe('a scene’s layout, worked out once', () => {
  it('gives the same layout for the same scene, and a new one after an edit', () => {
    const level = LEVELS.find((candidate) => candidate.slug === 'rain-on-demand')!
    const scene = level.initialScene
    expect(layoutScene(scene)).toBe(layoutScene(scene))
    const entry = level.palette.find((each) => each.resource.id === 'thumbnail-queue')!
    const edited = placeFromPalette(scene, entry)
    expect(edited).not.toBe(scene)
    expect(layoutScene(edited)).not.toBe(layoutScene(scene))
    expect(layoutScene(edited).clouds['thumbnail-queue']).toBeDefined()
    expect(layoutScene(scene).clouds['thumbnail-queue']).toBeUndefined()
  })
})
