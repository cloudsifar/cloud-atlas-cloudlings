// Level 5, Crowd Day: the narrator waits for all he asks for. On 29 December 2026 Claude chose
// a scaling policy, was sent on to the next step with room for only ten kites, flew, and was
// told that every kite had been answered; 34 of 40 had timed out (ADR 0071).
//
// AWS behaviour behind the step: a group never runs fewer instances than its minimum or more
// than its maximum, whatever its scaling policy asks for, and spreads them over its zones:
// https://docs.aws.amazon.com/autoscaling/ec2/userguide/asg-capacity-limits.html
// https://docs.aws.amazon.com/autoscaling/ec2/userguide/auto-scaling-benefits.html

import { describe, expect, it } from 'vitest'
import type { AutoScalingGroup, Scene } from '../../src/engine'
import { placeFromPalette } from '../../src/game/edits'
import { professorSays } from '../../src/game/professor'
import { createStore, narrationTextFor, type Store } from '../../src/game/store'
import { LEVELS } from '../../src/levels'

const level = LEVELS.find((candidate) => candidate.slug === 'crowd-day')!
const at = (store: Store) => level.narration[store.getState().narrationIndex]?.id
const fly = (store: Store) => {
  store.startRun()
  store.finishRun()
}
const setFleet = (store: Store, change: Partial<AutoScalingGroup>) =>
  store.applyEdit((scene: Scene) => {
    const next = structuredClone(scene)
    Object.assign(
      next.resources.find((each) => each.id === 'asg')!,
      change,
    )
    return next
  })
/** Up to the step that sets the fleet up, with the group fresh from the tray. */
function placed(): Store {
  const store = createStore(level)
  fly(store)
  store.acknowledgeNarration()
  const entry = level.palette.find((each) => each.resource.id === 'asg')!
  store.applyEdit((scene) => placeFromPalette(scene, entry, 'private-a'))
  expect(at(store)).toBe('configure')
  return store
}
const policy = { scaling: { targetCpuPercent: 50 } }

describe('setting the web fleet up', () => {
  it('waits for the policy, an instance in each zone, and room for forty', () => {
    const store = placed()
    setFleet(store, policy)
    expect(at(store)).toBe('configure')
    setFleet(store, { min: 2, desired: 2, max: 7 })
    expect(at(store)).toBe('configure')
    setFleet(store, { max: 8 })
    expect(at(store)).toBe('attach')
    // And goes back to it if that is undone.
    store.undo()
    expect(at(store)).toBe('configure')
  })

  it('says what is done and what is left when Professor Oktas is asked', () => {
    const store = placed()
    setFleet(store, { ...policy, min: 2, desired: 2, max: 3 })
    expect(professorSays(store.getState())).toMatch(/scaling policy.*instance in each/)
    expect(professorSays(store.getState())).toMatch(/is there room for forty kites/)
  })
})

describe('the flight after it', () => {
  it('goes back to the fleet when kites go unanswered, and on only when none does', () => {
    const slow = structuredClone(level.referenceSolution)
    const fleet = slow.resources.find((each) => each.id === 'asg') as AutoScalingGroup
    // A target of 80% leaves the launches too late for the next group.
    fleet.scaling = { targetCpuPercent: 80 }
    const from = level.narration.findIndex((step) => step.id === 'second-run')
    const store = createStore({
      ...level,
      narration: level.narration.slice(from),
      initialScene: slow,
    })
    fly(store)
    expect(store.getState().lastRun?.stars.works).toBe(false)
    expect(narrationTextFor(store.getState())).toMatch(/^Some kites still got no answer/)
    setFleet(store, policy)
    fly(store)
    expect(narrationTextFor(store.getState())).toMatch(/^Capacity followed the ticket rush/)
  })
})
