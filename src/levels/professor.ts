// Professor Oktas's lines on a narrator step (ADR 0047): one for each part of the step's
// goal. What he says with them is worked out in src/game/professor.ts.

import type { Predicate } from '../engine'

/**
 * The parts of a step's goal, in order: an `all-of` is its parts, anything else is one
 * part. A step that asks for several things says so with an `all-of`, so the professor
 * can tell the player which of them are done.
 */
export function goalParts(predicate: Predicate): Predicate[] {
  return predicate.kind === 'all-of' ? [...predicate.predicates] : [predicate]
}

/** The longest line he may say about a part once it is done, after "So you've". */
export const MAX_DONE_LENGTH = 72
/** The longest nudge where he points: "Check the web fleet's subnets." */
export const MAX_POINTER_LENGTH = 72
