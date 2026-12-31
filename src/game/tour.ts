// Professor Oktas shows a new player round the screen as Level 1 opens (ADR 0072). Simon, 29
// December 2026: "We are then presented with a darkened view of the level and menus, and
// Professor Oktas in the middle sat in his cloud". He goes through each part of the screen,
// lit through the dark; stays up in the high band while the player takes the first steps; then
// says goodbye and dissolves, and the lights come up. What he says is the level's (`Level.tour`).
// In each Region after that he only greets the player, up in the high band of the dark screen, and
// goes (`Level.greeting`, ADR 0076). Pure: src/ui/tour.ts draws it.

import type { Level, TourStop } from '../levels'
import type { SavedData } from './storage'

/** Where the tour has got to. */
export type TourPlace =
  /** The level is still coming into view: he hasn't appeared yet. */
  | { at: 'waiting'; flownIn: boolean }
  /** Going through his opening or his greeting, at this stop; the player can do nothing else. */
  | { at: 'opening'; stop: number; flownIn: boolean }
  /** In the high band, beside the narrator's steps, which the player follows in the dark. */
  | { at: 'beside' }
  /** Over, skipped, or never due. */
  | { at: 'over' }

/** What is on show: his words, what is lit, and whether he waits to be answered. */
export type TourView = {
  stop: TourStop
  /**
   * In the middle, showing the player round; in the high band, beside the narrator's steps; or
   * up there greeting them, his words in a wider bubble that leaves the VPC clear.
   */
  place: 'middle' | 'high' | 'greeting'
  /** What his button says: none while the narrator's steps move him on. */
  answer: string | null
}

/**
 * Everything he says before the player can do anything: his tour's opening, or his greeting. He
 * doesn't introduce himself again to a player who has just flown in with him (ADR 0077).
 */
function openingOf(level: Level, flownIn: boolean): TourStop[] {
  const { tour } = level
  if (!tour) return level.greeting ?? []
  return flownIn && tour.arrival ? [tour.arrival, ...tour.opening.slice(1)] : tour.opening
}

/** Where he starts: only in a level that has something for him to say, and only once. */
export function tourFor(
  level: Level,
  saved: Pick<SavedData, 'seenTour' | 'greeted'>,
  flownIn = false,
): TourPlace {
  const due = level.tour
    ? !saved.seenTour
    : level.greeting !== undefined && !saved.greeted.includes(level.region)
  return due ? { at: 'waiting', flownIn } : { at: 'over' }
}

/** The level has come into view. */
export function tourOpens(place: TourPlace): TourPlace {
  return place.at === 'waiting' ? { at: 'opening', stop: 0, flownIn: place.flownIn } : place
}

/** The player has answered him: on to the next thing, and after his goodbye or greeting, over. */
export function tourAnswered(level: Level, place: TourPlace): TourPlace {
  if (place.at === 'beside') return { at: 'over' }
  if (place.at !== 'opening') return place
  const stop = place.stop + 1
  if (stop < openingOf(level, place.flownIn).length) return { ...place, stop }
  return level.tour ? { at: 'beside' } : { at: 'over' }
}

/** He goes when the player has got past his goodbye without answering it, too. */
export function tourAt(level: Level, place: TourPlace, narrationIndex: number): TourPlace {
  if (place.at !== 'beside') return place
  const goodbye = level.narration.findIndex((step) => step.id === level.tour?.farewell.step)
  return narrationIndex > goodbye ? { at: 'over' } : place
}

export function tourView(level: Level, place: TourPlace, narrationIndex: number): TourView | null {
  const { tour } = level
  if (place.at === 'opening') {
    const stops = openingOf(level, place.flownIn)
    const stop = stops[place.stop]
    if (!stop) return null
    const answer = place.stop === stops.length - 1 ? "Let's begin" : 'Next'
    return { stop, place: tour ? 'middle' : 'greeting', answer }
  }
  if (place.at !== 'beside' || !tour) return null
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
