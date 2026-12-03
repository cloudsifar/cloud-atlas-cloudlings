// The night on screen (Level 11, ADR 0033): eight hours can't play at the pace of a few
// minutes, so a long night plays its quiet minutes fast and slows down around anything
// that happens. A short night keeps every minute at full length.
//
// No AWS behaviour is modelled here; this is the game's presentation, so there is no
// documentation page to cite.

import { describe, expect, it } from 'vitest'
import { NIGHT_MINUTE, nightDuration, nightFrameAt } from '../../src/game/pipelinePlayback'
import { LEVELS, runLevel } from '../../src/levels'

const level = LEVELS.find((candidate) => candidate.slug === 'rain-on-demand')!
const stepIndex = (id: string) => level.narration.findIndex((step) => step.id === id)

describe('the night on screen', () => {
  it('plays a short night at full length, minute by minute', () => {
    const evening = runLevel(level, level.referenceSolution, stepIndex('fan-out-build')).pipeline!
    expect(evening.ticks).toHaveLength(10)
    expect(nightDuration(evening, level.referenceSolution)).toBe(10 * NIGHT_MINUTE + 1400)
    expect(nightFrameAt(evening, NIGHT_MINUTE * 3.5, level.referenceSolution)?.minute).toBe(3)
  })

  it('plays eight hours in under half a minute, slowing for the outage', () => {
    const scene = level.referenceSolution
    const night = runLevel(level, scene, stepIndex('night-flight')).pipeline!
    expect(night.ticks).toHaveLength(490)
    const total = nightDuration(night, scene)
    expect(total).toBeGreaterThan(15000)
    expect(total).toBeLessThan(30000)
    // Find when each minute starts on screen, and check the outage (2:00 to 2:15) plays
    // at full length while a quiet hour before it passes in a few seconds.
    const startOf = (minute: number) => {
      let low = 0
      let high = total
      while (high - low > 1) {
        const middle = (low + high) / 2
        if ((nightFrameAt(night, middle, scene)?.minute ?? 0) < minute) low = middle
        else high = middle
      }
      return high
    }
    expect(startOf(250) - startOf(245)).toBeCloseTo(5 * NIGHT_MINUTE, -1)
    expect(startOf(180) - startOf(120)).toBeLessThan(5000)
  })

  it('moves forward minute by minute and ends with the night over', () => {
    const scene = level.referenceSolution
    const night = runLevel(level, scene, stepIndex('night-flight')).pipeline!
    const total = nightDuration(night, scene)
    let previous = -1
    for (let time = 0; time < total; time += 97) {
      const minute = nightFrameAt(night, time, scene)?.minute ?? -1
      expect(minute).toBeGreaterThanOrEqual(previous)
      previous = minute
    }
    expect(nightFrameAt(night, total, scene)?.done).toBe(true)
    expect(nightFrameAt(night, Infinity, scene)?.minute).toBe(489)
  })
})
