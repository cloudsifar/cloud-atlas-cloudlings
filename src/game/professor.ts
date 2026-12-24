// Professor Oktas, the narrator, answers the player who clicks him (ADR 0047). Simon,
// 10 December 2026: on a step where the player has several things to do, "he will say,
// so you have done a,b,c, what else do you need to do? That forces the player to reread
// the text and think". In the first levels he says it outright; later he points ("check
// the NAT"); last, he only asks. It is never as detailed as the hints.

import { evaluatePredicate } from '../engine'
import { goalParts, type Level, type NarrationStep } from '../levels'
import { adviceAfter } from './advice'
import { troubleOnShow, type GameState } from './store'

export const PROFESSOR_NAME = 'Professor Oktas'

/** What he says when everything the step asks for is there (the step moves on at once). */
export const ALL_DONE = "That's everything this step asks for."
/** Where he asks: some of the step is done. */
export const WHAT_ELSE = 'What else do you need to do?'
/** Where he asks and nothing is done yet, on a step of several parts. */
export const WHAT_FIRST = 'Read the step again. What do you need to do first?'
/** Where he asks, on a step with one thing to do. */
export const WHAT_TO_DO = 'Read the step again. What does it ask you to do?'

/** Whether he can be asked on the current step: it waits for the player to change the sky. */
export function canAskProfessor(level: Level, narrationIndex: number): boolean {
  return level.narration[narrationIndex]?.advanceWhen.kind === 'scene'
}

/** "a", "a and b", "a, b and c". */
export function listOf(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1] ?? ''}`
}

/**
 * Which parts of the current step's goal hold, tested as the store tests the whole goal
 * (against the sky and the last flight); null on a step he can't be asked about.
 */
export function partsDone(
  state: Pick<GameState, 'level' | 'narrationIndex' | 'scene' | 'lastRun'>,
): boolean[] | null {
  const trigger = state.level.narration[state.narrationIndex]?.advanceWhen
  if (trigger?.kind !== 'scene') return null
  return goalParts(trigger.predicate).map((part) =>
    evaluatePredicate(
      state.scene,
      state.lastRun?.kiteRuns ?? [],
      part,
      state.lastRun?.crowd ?? null,
      state.lastRun?.pipeline ?? null,
    ),
  )
}

/**
 * What he says on a step, given which parts of its goal are done, in the level's way of
 * answering: the parts done ("So you've added …"), then, where he tells or points, the
 * nudge for the first part that isn't; where he asks, a question.
 */
export function wordsFor(level: Level, step: NarrationStep, done: readonly boolean[]): string {
  const waiting = done.indexOf(false)
  if (waiting < 0) return ALL_DONE
  const lines = step.professor ?? []
  const finished = lines.flatMap((line, part) => (done[part] && line.done ? [line.done] : []))
  const so = finished.length > 0 ? `So you've ${listOf(finished)}. ` : ''
  const nudge = level.professor === 'asks' ? undefined : lines[waiting]?.nudge
  if (nudge !== undefined) return `${so}${nudge}`
  if (finished.length > 0) return `${so}${WHAT_ELSE}`
  return done.length > 1 ? WHAT_FIRST : WHAT_TO_DO
}

/** Where he can be asked about the step as well, after his advice on the flights. */
export const ASK_AGAIN = 'Ask me again for what this step still needs.'

/**
 * What he says unasked as a flight lands, once several in a row have had something wrong
 * (ADR 0063): what went wrong in this one, and the setting to look at. Null otherwise.
 */
export function professorAdvises(
  state: Pick<GameState, 'level' | 'narrationIndex' | 'lastRun' | 'flown' | 'troubledFlights'>,
): string | null {
  const advice = adviceAfter(state.troubledFlights, troubleOnShow(state))
  if (advice === null) return null
  return canAskProfessor(state.level, state.narrationIndex) ? `${advice} ${ASK_AGAIN}` : advice
}

/** What he says on the current step, over the sky as it is; null where he can't be asked. */
export function professorSays(
  state: Pick<GameState, 'level' | 'narrationIndex' | 'scene' | 'lastRun'>,
): string | null {
  const done = partsDone(state)
  const step = state.level.narration[state.narrationIndex]
  return done === null || !step ? null : wordsFor(state.level, step, done)
}
