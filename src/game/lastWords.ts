// What Professor Oktas says once the level is complete (ADR 0070). Simon, 29 December 2026:
// "yes oktas first then summary. if they keep building Oktas can say 'Ah I see you're a
// perfectionist! Good, keep exploring!'. [...] He isn't mute and absent once a player has
// completed a level. If they then achieve a third star he says 'Outstanding work!'"
//
// First come the level's own closing words, with nothing over them; the results open from his
// "See results" button. If the player stays to build, he says where the next star is to be
// found, and answers every flight.
//
// `verdictIn` below is false while the kites fly and the objectives tick, so that he never
// gives a flight's result away before the player has watched it.

import type { Scene } from '../engine'
import { plainText, type Level, type LevelRun, type Stars } from '../levels'
import { narrationTextFor, type GameState } from './store'

export const PERFECTIONIST = "Ah, I see you're a perfectionist! Good, keep exploring!"
export const OUTSTANDING = 'Outstanding work!'
export const ALL_YOURS = 'All three stars are yours, whatever you try now.'
export const STILL = 'Still outstanding!'
export const LETS_SEE = "Let's see what that changes."
export const FELL_SHORT =
  "That flight missed an objective: the list on the right shows which. Undo takes a change back, and the stars you've earned are safe."
export const TIGHT_NOW = 'Nothing opens more than it needs to now: that is least privilege.'

/** As many shown characters as his window holds without scrolling (the narration's limit). */
export const WORDS_LIMIT = 330

export const starCountOf = (stars: Stars): number =>
  Number(stars.works) + Number(stars.leastPrivilege) + Number(stars.wellArchitected)

const bestOf = (completions: readonly Stars[]): number =>
  Math.max(0, ...completions.map(starCountOf))

/**
 * The level is complete, and the narrator has no step left but the one he is on. A level can
 * be completed before its story ends (Level 12's night comes three steps early): until then
 * his steps go on as they were.
 */
export function atTheEnd({
  level,
  narrationIndex,
  completions,
}: Pick<GameState, 'level' | 'narrationIndex' | 'completions'>): boolean {
  return completions.length > 0 && narrationIndex >= level.narration.length - 1
}

/**
 * Whether the results can be opened from his window: the level has been completed, the
 * flight's verdict is in, and there is no step to read first. They stay to hand from then on,
 * so a player who keeps building can always go on to the next level.
 */
export function resultsToHand(state: GameState, verdictIn: boolean): boolean {
  if (state.completed === null || !verdictIn || state.phase === 'flying') return false
  const step = state.level.narration[state.narrationIndex]
  return atTheEnd(state) || step?.advanceWhen.kind !== 'acknowledged'
}

/**
 * Whether the flight just landed has something to celebrate: the first to complete the
 * level, or one with more stars than any before it.
 */
export function earnedMore(completions: readonly Stars[]): boolean {
  const last = completions.at(-1)
  return last !== undefined && starCountOf(last) > bestOf(completions.slice(0, -1))
}

const nameIn = (scene: Scene, id: string): string | undefined =>
  [...scene.securityGroups, ...scene.networkAcls, ...scene.resources].find((each) => each.id === id)
    ?.name

/**
 * Nothing is left to earn, so he has time for something else: the level's `aside`, if it has
 * one, which may lead to a hidden card (ADR 0074).
 */
export const allYours = (level: Level): string => join(ALL_YOURS, level.aside ?? null)

const join = (...parts: (string | null)[]): string => parts.filter(Boolean).join(' ')

/** `greeting`, then the first of `rest` that his window has room for. */
function fitting(greeting: string, ...rest: [string, ...string[]]): string {
  const all = rest.map((words) => join(greeting, words))
  return all.find((words) => plainText(words).length <= WORDS_LIMIT) ?? all[all.length - 1]!
}

/**
 * `greeting`, and where to look for the next star; null when there is none to look for. Least
 * privilege comes first, as it does on the results. In the first levels he reads out what the
 * flight found; later he names the thing to look at, and the results say the rest.
 */
function withNextStar(
  greeting: string,
  level: Level,
  { run, scene }: { run: LevelRun; scene: Scene },
  completions: readonly Stars[],
): string | null {
  if (!run.stars.leastPrivilege) {
    const missing = completions.some((stars) => stars.leastPrivilege)
      ? 'The least privilege star has slipped away.'
      : 'The least privilege star is still to earn.'
    const finding = run.findings[0]
    const name = finding && nameIn(scene, finding.subjectId)
    if (!finding || !name) return join(greeting, missing)
    const look = `${missing} Look at ${name}: something there opens more than it needs to.`
    const brief = `${missing} Look at ${name}.`
    return level.professor === 'tells'
      ? fitting(greeting, `${missing} ${finding.message}`, look, brief)
      : fitting(greeting, look, brief)
  }
  if (!run.stars.wellArchitected) {
    const { hint } = level.stars.wellArchitected
    const missing = completions.some((stars) => stars.wellArchitected)
      ? 'The third star has slipped away.'
      : 'The third star is still to earn.'
    return fitting(greeting, `${missing} ${hint}`, hint)
  }
  return null
}

export type LastWords = { words: string; pose: 'idle' | 'pointing' | 'pleased' }

/** His words from the level's end on; null while its steps still speak for themselves. */
export function lastWords(state: GameState, verdictIn: boolean): LastWords | null {
  const { level, completions, completed, lastRun, keptBuildingAt, runCount } = state
  if (!atTheEnd(state) || !completed || !lastRun) return null

  // The level's own closing words, until the player has read the results or flown again:
  // when the story has only now come to its last step, or this flight completed the level.
  const lastStep = level.narration.length - 1
  const justArrived = state.narrationIndex === lastStep && state.narrationRunBaseline === runCount
  const justCompleted = completions.length === 1 && lastRun === completed.run
  const closing: LastWords = {
    words: narrationTextFor({ ...state, narrationIndex: lastStep }) ?? level.concept,
    pose: verdictIn ? 'pleased' : 'idle',
  }
  if (state.phase !== 'flying' && keptBuildingAt !== runCount && (justArrived || justCompleted))
    return closing
  if (state.phase === 'flying' || !verdictIn) return { words: LETS_SEE, pose: 'idle' }

  const nextStarAfter = (greeting: string) => withNextStar(greeting, level, completed, completions)
  // Staying to build, with nothing flown since.
  if (keptBuildingAt === runCount) {
    const words = nextStarAfter(PERFECTIONIST)
    return words === null
      ? { words: join(PERFECTIONIST, allYours(level)), pose: 'pleased' }
      : { words, pose: 'pointing' }
  }
  if (!lastRun.stars.works) return { words: FELL_SHORT, pose: 'pointing' }

  const before = completions.slice(0, -1)
  const now = completed.run.stars
  const { earned } = level.stars.wellArchitected
  const firstThird = now.wellArchitected && !before.some((stars) => stars.wellArchitected)
  const firstTight = now.leastPrivilege && !before.some((stars) => stars.leastPrivilege)
  const { works, leastPrivilege, wellArchitected } = before.at(-1) ?? now
  const sameAgain =
    works === now.works &&
    leastPrivilege === now.leastPrivilege &&
    wellArchitected === now.wellArchitected
  // Flown again before the results were ever opened, with nothing new to say of it: his lesson
  // stays up to be read.
  if (keptBuildingAt === null && sameAgain) return closing
  if (starCountOf(now) === 3) {
    if (bestOf(before) === 3) return { words: join(STILL, allYours(level)), pose: 'pleased' }
    // Which star came last? If the third was here already, it was the second.
    return { words: join(OUTSTANDING, firstThird ? earned : TIGHT_NOW), pose: 'pleased' }
  }
  // A star never earned before, with the other still to come: what it means, then where next.
  if (firstThird)
    return {
      words: nextStarAfter(`${OUTSTANDING} That is the third star. ${earned}`) ?? earned,
      pose: 'pleased',
    }
  if (firstTight)
    return { words: nextStarAfter(`Good work. ${TIGHT_NOW}`) ?? TIGHT_NOW, pose: 'pleased' }
  const lost = starCountOf(now) < bestOf(before)
  const greeting = lost ? 'It still works, and your best is kept.' : 'It still works.'
  return { words: nextStarAfter(greeting) ?? ALL_YOURS, pose: 'pointing' }
}

/**
 * What stands by the "See results" button: the best the player has done, and what is left to
 * earn; or, after a flight that did less, that it is their best.
 */
export function standing(state: GameState): { stars: string; note: string } {
  const best = bestOf(state.completions)
  const left = 3 - best
  const didLess = state.lastRun !== null && starCountOf(state.lastRun.stars) < best
  const note = didLess
    ? 'your best so far'
    : left === 0
      ? OUTSTANDING
      : `${left} ${left === 1 ? 'star' : 'stars'} still to earn`
  return { stars: `${'★'.repeat(best)}${'☆'.repeat(left)}`, note }
}
