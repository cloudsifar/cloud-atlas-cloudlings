// When the kites land, the objectives tick one at a time rather than all at once (ADR 0011).
//
// The run lands only after every kite's ending has played, its rain among them (ADR 0054),
// so the first tick coincides with the last animation finishing. The others follow evenly,
// in the order the level file lists them, so a level's final objective ticks last. Then
// comes the verdict: the fanfare, and Professor Oktas's button to the results.

/**
 * From the landing to the verdict, however many objectives there are (ADR 0075). Simon, 31
 * December 2026: "I think 2 seconds of celebration max before either a fanfare or another
 * block of text from Oktas."
 */
export const VERDICT_MS = 2000

/** The longest gap between one objective ticking and the next. */
export const OBJECTIVE_TICK_MS = 1000

/** The moments, in milliseconds after landing, at which each objective ticks. */
export function objectiveTickTimes(objectiveCount: number): number[] {
  const gap = Math.min(OBJECTIVE_TICK_MS, VERDICT_MS / Math.max(1, objectiveCount))
  return Array.from({ length: objectiveCount }, (_, index) => index * gap)
}

/** How many objectives have ticked a given number of milliseconds after landing. */
export function objectivesTickedBy(elapsedMs: number, objectiveCount: number): number {
  return objectiveTickTimes(objectiveCount).filter((at) => at <= elapsedMs).length
}
