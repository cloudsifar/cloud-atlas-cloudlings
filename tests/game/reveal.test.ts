// When the kites land, the objectives tick one at a time, in the level's order, and the
// verdict follows within two seconds, however many there are (ADRs 0011 and 0075).

import { describe, expect, it } from 'vitest'
import {
  OBJECTIVE_TICK_MS,
  objectiveTickTimes,
  objectivesTickedBy,
  VERDICT_MS,
} from '../../src/game/reveal'
import { LEVELS } from '../../src/levels'

describe('objectiveTickTimes', () => {
  it('ticks the first objective on landing and the others evenly, before the verdict', () => {
    expect(objectiveTickTimes(1)).toEqual([0])
    expect(objectiveTickTimes(2)).toEqual([0, 1000])
    expect(objectiveTickTimes(4)).toEqual([0, 500, 1000, 1500])
    expect(objectiveTickTimes(5)).toEqual([0, 400, 800, 1200, 1600])
  })

  it('has nothing to tick for a level with no objectives', () => {
    expect(objectiveTickTimes(0)).toEqual([])
  })
})

describe('objectivesTickedBy', () => {
  it('counts the objectives that have ticked so far', () => {
    expect(objectivesTickedBy(0, 4)).toBe(1)
    expect(objectivesTickedBy(499, 4)).toBe(1)
    expect(objectivesTickedBy(500, 4)).toBe(2)
    expect(objectivesTickedBy(5000, 4)).toBe(4)
  })
})

describe('the verdict', () => {
  it('comes two seconds after the landing at the most', () => {
    // Simon, 31 December 2026: "2 seconds of celebration max before either a fanfare or
    // another block of text from Oktas".
    expect(VERDICT_MS).toBeLessThanOrEqual(2000)
  })

  it('never comes before the last objective of any shipped level has ticked', () => {
    for (const level of LEVELS) {
      const ticks = objectiveTickTimes(level.objectives.length)
      expect(ticks.length).toBe(level.objectives.length)
      expect(VERDICT_MS).toBeGreaterThan(Math.max(...ticks))
      ticks.slice(1).forEach((at, index) => {
        expect(at - ticks[index]!).toBeGreaterThan(0)
        expect(at - ticks[index]!).toBeLessThanOrEqual(OBJECTIVE_TICK_MS)
      })
    }
  })
})
