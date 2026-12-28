// Which sound a change to the sky makes (Simon, 25 December 2026, ADR 0069): "Every cloud event
// gets a noise, including moving a component like an internet gateway into the vpc. removing gets
// a different sound. [...] Changing a config in the menu gets a simple click." The woodwind is for
// the change that does what the narrator's step asked.

import type { Resource } from '../engine'
import type { SoundId } from './sound'
import { readyToFly, type GameState } from './store'

const placeOf = (resource: Resource): string | undefined =>
  'subnetId' in resource ? resource.subnetId : undefined

/**
 * Whether the change between two states did what the narrator's step asks: the step moved on
 * at once, or it waits for a flight and the sky as it now stands would satisfy it.
 */
export function didWhatWasAsked(before: GameState, after: GameState): boolean {
  if (after.narrationIndex > before.narrationIndex) return true
  return readyToFly(after) && !readyToFly(before)
}

/**
 * The sound of the change between two states: a cloud put in or moved, one taken out, the
 * setting a step asked for, or any other setting. Undo and redo sound like what they do.
 */
export function soundOfChange(before: GameState, after: GameState): SoundId | null {
  if (before.scene === after.scene) return null
  const had = new Map(before.scene.resources.map((resource) => [resource.id, resource]))
  const has = new Set(after.scene.resources.map((resource) => resource.id))
  const putIn = after.scene.resources.some((resource) => {
    const was = had.get(resource.id)
    return !was || placeOf(was) !== placeOf(resource)
  })
  if (putIn) return 'placed'
  if ([...had.keys()].some((id) => !has.has(id))) return 'removed'
  return didWhatWasAsked(before, after) ? 'change-applied' : 'click'
}

/** The fanfare as the results open: the whole brass only for all three stars. */
export function soundOfCompletion(stars: number): SoundId {
  return stars >= 3 ? 'three-stars' : 'level-complete'
}
