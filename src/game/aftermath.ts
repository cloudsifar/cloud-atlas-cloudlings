// What the last flight leaves on the ground (ADR 0062). A Cloudling's demeanour says how
// its last flight went, and only another flight changes it. Pure: the sky asks.
//
// Simon, 23 December 2026: "Their demeanour should not change until I fly a kite. For
// example, all 4 are disappointed, I change one thing - all 4 are still disappointed. I fly
// kites and 1 cloudling is now happy while the other 3 are disappointed ... So they go from
// pose 3 to pose 1 while kites are in flight, then either pose 2 or pose 3 depending on the
// result."

import type { FlowOutcome } from '../engine'
import { gotThrough, populationAt, type Kite } from '../levels'
import type { Mood } from './placeholderArt'
import type { GameState } from './store'

/** How a Cloudling stands once its kite's flight is over: pose 2 or pose 3. */
export function moodAfter(kind: Kite['kind'], outcome: FlowOutcome): Mood {
  const through = gotThrough(outcome)
  if (kind === 'hostile') return through ? 'snicker' : 'stamp'
  return through ? 'cheer' : 'droop'
}

/** A Cloudling's last flight, as it still bears on it. */
export type Standing = {
  outcome: FlowOutcome
  /**
   * It is still about the business it flew on. If not (Level 10's artists take up the next
   * frame, Level 9's operator moves to the coast), its mood stays, but its kite is back in
   * its hand and its words are the new business's.
   */
  sameBusiness: boolean
}

/**
 * How each named Cloudling's last flight went, whatever has been built since. None for one
 * that has not flown: it arrived since, or it has changed sides (Level 12's Akane, booking
 * a ticket).
 */
export function standingResults(state: GameState): Record<string, Standing> {
  const { level, lastRun, flown } = state
  if (!lastRun || !flown) return {}
  const then = new Map(populationAt(level, flown.narrationIndex).map((kite) => [kite.id, kite]))
  const results: Record<string, Standing> = {}
  for (const kite of populationAt(level, state.narrationIndex)) {
    const before = then.get(kite.id)
    const run = lastRun.kiteRuns.find((each) => each.kite.id === kite.id)
    if (!before || !run || before.kind !== kite.kind) continue
    results[kite.id] = {
      outcome: run.result.outcome,
      sameBusiness: JSON.stringify(before) === JSON.stringify(kite),
    }
  }
  return results
}
