/**
 * How often the sky is redrawn (ADR 0035). Every display refresh (60 times a second, or
 * 120 on many laptops) while something moves: a flight, a drag, the pointer, a change just
 * made, a brief effect. Otherwise 20 times a second: the idle motion (clouds bobbing a
 * pixel and a half, strings drooping, sunlight waving) moves well under a pixel between
 * frames at that rate. Simon, 3 December 2026: the game made his laptop's fans race.
 */

/** Between idle frames, in milliseconds: 20 a second. */
export const IDLE_FRAME_MS = 1000 / 20
/** For this long after the pointer moves or a key is pressed, frames are drawn at full rate. */
export const INPUT_GRACE_MS = 1500
/** A brief effect after a change (sunlight on a cloud) plays at full rate for this long. */
export const EFFECT_MS = 1200

export type SkyActivity = {
  /** The game's state, the highlights or the selected kite changed since the last frame. */
  changed: boolean
  flying: boolean
  /** A drag, or a press that may become one. */
  handling: boolean
  /** Milliseconds since the pointer last moved or was pressed. */
  sinceInput: number
  /** A Cloudling is speaking, or a breach's string is snapping. */
  animating: boolean
  /** Milliseconds since each brief effect began. */
  effectAges: readonly number[]
}

/** Whether something in the sky moves fast enough to need every display refresh. */
export function needsFullRate(activity: SkyActivity): boolean {
  return (
    activity.changed ||
    activity.flying ||
    activity.handling ||
    activity.sinceInput < INPUT_GRACE_MS ||
    activity.animating ||
    activity.effectAges.some((age) => age < EFFECT_MS)
  )
}

/** Whether to draw this display refresh: always at full rate, else once the idle gap is up. */
export function frameDue(now: number, lastDrawnAt: number, fullRate: boolean): boolean {
  // A millisecond's slack, so a 60 Hz display's 16.7 ms frames land on every third.
  return fullRate || now - lastDrawnAt >= IDLE_FRAME_MS - 1
}
