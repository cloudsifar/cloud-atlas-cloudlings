// The game's sounds (ADR 0069): the recordings are there, short and credited, and a change to
// the sky makes the sound that says what it did.

import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import manifest from '../../assets/sounds.json'
import { resourcesOfKind } from '../../src/engine'
import { didWhatWasAsked, soundOfChange, soundOfCompletion } from '../../src/game/changeSounds'
import { moveToSubnet, removeResource, setBlockPublicAccess } from '../../src/game/edits'
import { createStore, readyToFly, type GameState, type Store } from '../../src/game/store'
import { LEVELS } from '../../src/levels'

const effects = Object.entries(manifest.effects) as [
  string,
  { file: string | null; placeholder: { duration: number; gain: number }[] },
][]
const recorded = effects.flatMap(([id, { file }]) => (file ? [{ id, file }] : []))

/** The sound of doing something to a store. */
function soundOf(store: Store, action: () => void) {
  const before = store.getState()
  action()
  return soundOfChange(before, store.getState())
}
const levelOf = (slug: string) => LEVELS.find((each) => each.slug === slug)!

describe('the recordings', () => {
  it('are all in public/sounds, and nothing else is but their credits', () => {
    expect(recorded.length).toBeGreaterThanOrEqual(11)
    const there = readdirSync('public/sounds').filter((file) => file !== 'README.md')
    expect(there.sort()).toEqual(recorded.map(({ file }) => file).sort())
    for (const { id, file } of recorded) {
      const data = readFileSync(`public/sounds/${file}`)
      expect(data.toString('latin1', 0, 3), id).toBe('ID3')
      expect(data.length, id).toBeLessThan(150_000)
    }
  })

  it('each have a line in the credits saying what they are played on', () => {
    const credits = readFileSync('public/sounds/README.md', 'utf8')
    for (const { file } of recorded) expect(credits).toContain(`| \`${file}\``)
  })

  it('and every effect besides has tones to fall back on', () => {
    for (const [id, { placeholder }] of effects) {
      expect(placeholder.length, id).toBeGreaterThan(0)
      for (const tone of placeholder) expect(tone.duration * tone.gain, id).toBeGreaterThan(0)
    }
  })
})

describe('the sound of a change', () => {
  it('is chimes for a cloud taken out, and for one put back', () => {
    const level = LEVELS.find((each) => resourcesOfKind(each.initialScene, 'nat-gateway').length)!
    const store = createStore(level)
    const { id } = resourcesOfKind(store.getState().scene, 'nat-gateway')[0]!
    expect(soundOf(store, () => store.applyEdit((scene) => removeResource(scene, id)))).toBe(
      'removed',
    )
    // Undo and redo sound like what they do.
    expect(soundOf(store, () => store.undo())).toBe('placed')
    expect(soundOf(store, () => store.redo())).toBe('removed')
  })

  it('is chimes for a cloud moved to another subnet', () => {
    const store = createStore(levelOf('under-lock'))
    const { scene } = store.getState()
    const server = resourcesOfKind(scene, 'ec2-instance')[0]!
    const elsewhere = scene.subnets.find(
      (subnet) =>
        subnet.id !== server.subnetId &&
        moveToSubnet(scene, server.id, subnet.id) !== scene &&
        JSON.stringify(moveToSubnet(scene, server.id, subnet.id)) !== JSON.stringify(scene),
    )!
    expect(
      soundOf(store, () => store.applyEdit((now) => moveToSubnet(now, server.id, elsewhere.id))),
    ).toBe('placed')
  })

  it('is a click for a setting nobody asked for, and nothing for no change', () => {
    const store = createStore(levelOf('skyway'))
    const { id, blockPublicAccess } = resourcesOfKind(store.getState().scene, 's3-bucket')[0]!
    const set = (on: boolean) => () =>
      store.applyEdit((scene) => setBlockPublicAccess(scene, id, on))
    expect(soundOf(store, set(blockPublicAccess))).toBeNull()
    expect(soundOf(store, set(!blockPublicAccess))).toBe('click')
  })

  // The step moves on by itself, or waits for a flight that would now satisfy it.
  it('is the woodwind for doing what a step asks, once, in every level that asks', () => {
    let asked = 0
    for (const level of LEVELS) {
      const steps = level.narration.flatMap((step, index) =>
        step.advanceWhen.kind === 'run-finished' && step.advanceWhen.predicate ? [index] : [],
      )
      for (const narrationIndex of steps) {
        const base = createStore(level).getState()
        const before: GameState = { ...base, narrationIndex }
        const after: GameState = { ...before, scene: level.referenceSolution }
        if (readyToFly(before) || !readyToFly(after)) continue
        asked++
        expect(didWhatWasAsked(before, after)).toBe(true)
        // Changing something else afterwards is only a click: it was already done.
        const again: GameState = { ...after, scene: structuredClone(after.scene) }
        expect(soundOfChange(after, again)).toBe('click')
      }
      const settled = { ...createStore(level).getState(), narrationIndex: 1 }
      const next = { ...settled, narrationIndex: 2, scene: structuredClone(settled.scene) }
      expect(soundOfChange(settled, next)).toBe('change-applied')
    }
    expect(asked).toBeGreaterThan(5)
  })
})

describe('the fanfare', () => {
  it('is the whole brass only for all three stars', () => {
    expect([1, 2, 3].map(soundOfCompletion)).toEqual([
      'level-complete',
      'level-complete',
      'three-stars',
    ])
  })
})
