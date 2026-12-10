// Simon's EFS mist came with five filing cabinets standing in it (ADR 0051). The game
// stretches the mist to the length of both zones, so the cabinets were cut out and stand
// in it at their own proportions, in the stretches its labels leave free.

import { describe, expect, it } from 'vitest'
import { cabinetSpots } from '../../src/game/layout'

const MIST = { x: 268, width: 580 }
const WIDTH = 13

/** Level 10's labels, roughly: two mount targets with their captions, and the name. */
const LABELS: [number, number][] = [
  [319, 432],
  [505, 611],
  [643, 756],
]

const clear = (spot: number, [start, end]: [number, number]) =>
  spot + WIDTH / 2 <= start || spot - WIDTH / 2 >= end

describe('where the filing cabinets stand in the mist', () => {
  it('stands one in each stretch between the labels', () => {
    const spots = cabinetSpots(MIST, LABELS, WIDTH)
    expect(spots).toHaveLength(4)
    for (const spot of spots)
      for (const label of LABELS) expect(clear(spot, label), `${spot}`).toBe(true)
  })

  it('keeps off the mist’s thin ends and stays on it', () => {
    for (const spot of cabinetSpots(MIST, LABELS, WIDTH)) {
      expect(spot - WIDTH / 2).toBeGreaterThanOrEqual(MIST.x + 14)
      expect(spot + WIDTH / 2).toBeLessThanOrEqual(MIST.x + MIST.width - 14)
    }
  })

  it('leaves a stretch too narrow for a cabinet empty', () => {
    // Level 11's narrower mist: only 18 pixels between two labels, and 38 at the end.
    const spots = cabinetSpots(
      { x: 268, width: 360 },
      [
        [264, 377],
        [395, 590],
      ],
      WIDTH,
    )
    expect(spots).toHaveLength(1)
    expect(spots[0]).toBeGreaterThan(590)
  })

  it('stands one every 110 pixels or so along a long unlabelled stretch', () => {
    const spots = cabinetSpots(MIST, [[505, 611]], WIDTH)
    expect(spots).toHaveLength(4)
    expect(spots[1]! - spots[0]!).toBeGreaterThanOrEqual(110)
    expect(spots[3]! - spots[2]!).toBeGreaterThanOrEqual(110)
  })

  it('copes with labels given in any order, overlapping or off the mist', () => {
    const shuffled: [number, number][] = [
      [643, 756],
      [200, 300],
      [432, 319],
      [600, 520],
      [900, 1000],
    ]
    for (const spot of cabinetSpots(MIST, shuffled, WIDTH))
      for (const [a, b] of shuffled)
        expect(clear(spot, [Math.min(a, b), Math.max(a, b)]), `${spot}`).toBe(true)
  })
})
