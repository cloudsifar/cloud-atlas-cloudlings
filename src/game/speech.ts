// A clicked Cloudling's speech bubble (ADR 0059): when it opens and closes, and what it
// says, with which face. Pure: the sky's drawing asks, and never decides it itself.
//
// Simon, 23 December 2026: "If a player clicks a cloudling the bubble and headshot appears
// at any time and closes with another click. If the player clicks nothing it dissolves
// after 5 seconds." And the face "changes according to their posture, so happy by
// default", "disappointed or angry" when things don't work, celebrating at the level's end.

import type { FlowOutcome } from '../engine'
import { gotThrough, type Kite, type Level } from '../levels'
import { moodAfter } from './aftermath'
import type { Mood } from './placeholderArt'

/** How long a bubble takes to appear, stays, dissolves, and closes when clicked away. */
export const SPEECH_TIMING = { appear: 140, stay: 5000, dissolve: 600, close: 180 }

/** A bubble: whose, when it opened, when it will be gone, and how long its fading takes. */
export type Speech = { kiteId: string; startedAt: number; endsAt: number; fade: number }

/** A bubble opening now: it stays five seconds, then dissolves. */
export function openSpeech(kiteId: string, now: number): Speech {
  const { stay, dissolve } = SPEECH_TIMING
  return { kiteId, startedAt: now, endsAt: now + stay + dissolve, fade: dissolve }
}

/** Is the bubble still on the sky, opening, standing or fading? */
export function speechShowing(speech: Speech | null, now: number): speech is Speech {
  return speech !== null && now < speech.endsAt
}

/** A bubble closed by a click: it fades at once, quickly, unless it was going sooner. */
export function closeSpeech(speech: Speech | null, now: number): Speech | null {
  if (!speechShowing(speech, now)) return null
  const endsAt = now + SPEECH_TIMING.close
  return endsAt < speech.endsAt ? { ...speech, endsAt, fade: SPEECH_TIMING.close } : speech
}

/**
 * A click on a Cloudling: its bubble opens, or closes if it was the one standing open (a
 * bubble already fading opens again). Another Cloudling's bubble gives way to this one:
 * one speaks at a time.
 */
export function clickCloudling(speech: Speech | null, kiteId: string, now: number): Speech | null {
  const standing = speechShowing(speech, now) && now < speech.endsAt - speech.fade
  if (standing && speech.kiteId === kiteId) return closeSpeech(speech, now)
  return openSpeech(kiteId, now)
}

/** How opaque the bubble is now: it fades in (at once with reduced motion) and out. */
export function speechOpacity(speech: Speech, now: number, reducedMotion: boolean): number {
  const fadeIn = reducedMotion ? 1 : Math.min(1, (now - speech.startedAt) / SPEECH_TIMING.appear)
  const fadeOut = Math.min(1, (speech.endsAt - now) / speech.fade)
  return Math.max(0, Math.min(fadeIn, fadeOut))
}

/**
 * What a Cloudling says when clicked, and the face it says it with (its picture's mood):
 * the face of the pose it stands in, from its last flight until the next (ADR 0062).
 *
 * - Its kite stopped: disappointed or angry (`droop`), and `saysAfter.failed`. For a red
 *   kite that is foiled: stamping (`stamp`).
 * - The level done (`levelDone`), the player still building: celebrating (`cheer`), and
 *   `saysAtEnd`. A red kite's Cloudling, beaten, stamps.
 * - Its kite through: celebrating, and `saysAfter.delivered`. A red kite's breach:
 *   snickering.
 * - On to other business since it flew (`sameBusiness` false): the same face still, and
 *   `says`, what it is about now.
 * - Otherwise happy (`idle`), and `says`: what it is doing at this point in the level.
 */
export function speechOf(
  kite: Kite,
  outcome: FlowOutcome | undefined,
  levelDone: boolean,
  sameBusiness = true,
): { words: string; mood: Mood } {
  const hostile = kite.kind === 'hostile'
  const through = outcome !== undefined && gotThrough(outcome)
  if (outcome !== undefined && !sameBusiness)
    return { words: kite.says, mood: moodAfter(kite.kind, outcome) }
  if (outcome !== undefined && !through)
    return { words: kite.saysAfter?.failed ?? kite.says, mood: moodAfter(kite.kind, outcome) }
  if (levelDone && !(hostile && through))
    return {
      words: kite.saysAtEnd ?? (hostile ? kite.saysAfter?.failed : undefined) ?? kite.says,
      mood: hostile ? 'stamp' : 'cheer',
    }
  if (through)
    return { words: kite.saysAfter?.delivered ?? kite.says, mood: moodAfter(kite.kind, outcome) }
  return { words: kite.says, mood: 'idle' }
}

/**
 * Is the level done: has the narrator passed the step that waits for the level to be
 * complete? (Levels 1 to 3 have one more step after it, to read; the others end with it, and
 * pass it only at the next flight: `atTheEnd`, lastWords.ts, is true from the first.)
 */
export function levelDone(level: Level, narrationIndex: number): boolean {
  const completing = level.narration.findIndex((step) => step.advanceWhen.kind === 'level-complete')
  return narrationIndex > (completing === -1 ? level.narration.length - 1 : completing)
}
