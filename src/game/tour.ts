// Professor Oktas shows a new player round the screen as Level 1 opens (ADR 0072). Simon, 29
// December 2026: "We are then presented with a darkened view of the level and menus, and
// Professor Oktas in the middle sat in his cloud". He goes through each part of the screen,
// lit through the dark; stays up in the high band while the player takes the first steps; then
// says goodbye and dissolves, and the lights come up. What he says is the level's (`Level.tour`).
// Pure: src/ui/tour.ts draws it.

import type { Level, TourStop } from '../levels'

/** Where the tour has got to. */
export type TourPlace =
  /** The level is still coming into view: he hasn't appeared yet. */
  | { at: 'waiting' }
  /** In the middle of the dark screen, at this stop; the player can do nothing else. */
  | { at: 'opening'; stop: number }
  /** In the high band, beside the narrator's steps, which the player follows in the dark. */
  | { at: 'beside' }
  /** Over, skipped, or never due. */
  | { at: 'over' }

/** What is on show: his words, what is lit, and whether he waits to be answered. */
export type TourView = {
  stop: TourStop
  place: 'middle' | 'high'
  /** What his button says: none while the narrator's steps move him on. */
  answer: string | null
}

/** Where the tour starts: only in a level that has one, for a player who hasn't had it. */
export function tourFor(level: Level, seen: boolean): TourPlace {
  return level.tour && !seen ? { at: 'waiting' } : { at: 'over' }
}

/** The level has come into view. */
export function tourOpens(place: TourPlace): TourPlace {
  return place.at === 'waiting' ? { at: 'opening', stop: 0 } : place
}

/** The player has answered him: on to the next thing, and after his goodbye, over. */
export function tourAnswered(level: Level, place: TourPlace): TourPlace {
  if (place.at === 'beside') return { at: 'over' }
  if (place.at !== 'opening' || !level.tour) return place
  const stop = place.stop + 1
  return stop < level.tour.opening.length ? { at: 'opening', stop } : { at: 'beside' }
}

/** He goes when the player has got past his goodbye without answering it, too. */
export function tourAt(level: Level, place: TourPlace, narrationIndex: number): TourPlace {
  if (place.at !== 'beside') return place
  const goodbye = level.narration.findIndex((step) => step.id === level.tour?.farewell.step)
  return narrationIndex > goodbye ? { at: 'over' } : place
}

export function tourView(level: Level, place: TourPlace, narrationIndex: number): TourView | null {
  const { tour } = level
  if (!tour) return null
  if (place.at === 'opening') {
    const stop = tour.opening[place.stop]
    if (!stop) return null
    const last = place.stop === tour.opening.length - 1
    return { stop, place: 'middle', answer: last ? "Let's begin" : 'Next' }
  }
  if (place.at !== 'beside') return null
  const id = level.narration[narrationIndex]?.id
  if (id === tour.farewell.step)
    return { stop: tour.farewell, place: 'high', answer: 'Thanks, Professor' }
  const stop = tour.steps.find((each) => each.step === id)
  return stop ? { stop, place: 'high', answer: null } : null
}

/** Until he has said goodbye he isn't in the narrator's window: there is only one of him. */
export function onTour(place: TourPlace): boolean {
  return place.at !== 'over'
}
