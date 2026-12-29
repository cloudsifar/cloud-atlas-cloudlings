// How Professor Oktas stands (ADR 0067): a finger raised while he explains, pointing up at the
// sky while it is the player's turn, delighted once the level is done.

import { describe, expect, it } from 'vitest'
import { ART, isArtId } from '../../src/game/art'
import { levelDone } from '../../src/game/speech'
import { LEVELS } from '../../src/levels'
import { professorPose } from '../../src/ui/panels'

describe('Professor Oktas', () => {
  for (const level of LEVELS)
    it(`explains, points and is pleased at the right steps of Level ${level.id}`, () => {
      const poses = level.narration.map((_, index) => professorPose(level, index))
      level.narration.forEach((step, index) => {
        // Not while he tells what a break-in left behind, though the level is won (ADR 0073).
        if (step.ifGotIn) expect(poses[index]).toBe('idle')
        else if (levelDone(level, index)) expect(poses[index]).toBe('pleased')
        else
          expect(poses[index]).toBe(step.advanceWhen.kind === 'acknowledged' ? 'idle' : 'pointing')
      })
      // Every level asks something of the player, and he is pleased when it is all done.
      expect(poses).toContain('pointing')
      expect(professorPose(level, level.narration.length)).toBe('pleased')
      expect(professorPose(level, 0)).not.toBe('pleased')
    })

  it('has a picture for each, all the same size, so he never jumps', () => {
    const sizes = (['idle', 'pointing', 'pleased'] as const).map((pose) => {
      const id = `ui.narrator.${pose}`
      expect(isArtId(id)).toBe(true)
      const { width, height, file } = ART[`ui.narrator.${pose}`]
      expect(typeof file).toBe('string')
      return `${width} by ${height}`
    })
    expect(new Set(sizes).size).toBe(1)
  })
})
