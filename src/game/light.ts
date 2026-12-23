// The light over the sky at a time of day (Level 12, ADR 0036): the festival starts at
// 16:00 in dim afternoon light, glows at dusk, and is night by the time the rush comes.
// And the Cloudlings' shadows in each Region's light (ADR 0058).
// Pure: the sky's drawing asks what the light is, never decides it itself.

import type { RegionCode } from '../levels'

/**
 * Minutes since the start of the day, from "18:00". A time before 06:00 belongs to the
 * night before: 00:30 comes after 23:30, not before 16:00. From 06:00 it is morning.
 */
export function minutesOfDay(clock: string): number {
  const [hours, minutes] = clock.split(':').map(Number)
  const at = (hours ?? 0) * 60 + (minutes ?? 0)
  return at < 6 * 60 ? at + 24 * 60 : at
}

export type Light = {
  /** 0 to 1: the warm glow of sunset, strongest about 18:15. */
  dusk: number
  /** 0 to 1: how dark it is; full night from about 19:45. */
  night: number
  /**
   * 0 to 1: how much of the day's shadow is left. All of it until dusk begins, fading as
   * the sun goes down, and none from the height of dusk on, through the night.
   */
  shadow: number
}

const DUSK_FROM = 16 * 60 + 30
const DUSK_PEAK = 18 * 60 + 15
const DUSK_TO = 19 * 60 + 30
const NIGHT_FROM = 18 * 60
const NIGHT_FULL = 19 * 60 + 45

const ramp = (value: number, from: number, to: number) =>
  Math.min(1, Math.max(0, (value - from) / (to - from)))

/** The light at `minutes` since the start of the day (`minutesOfDay`). */
export function lightAt(minutes: number): Light {
  const dusk =
    minutes <= DUSK_PEAK
      ? ramp(minutes, DUSK_FROM, DUSK_PEAK)
      : 1 - ramp(minutes, DUSK_PEAK, DUSK_TO)
  return {
    dusk,
    night: ramp(minutes, NIGHT_FROM, NIGHT_FULL),
    shadow: 1 - ramp(minutes, DUSK_FROM, DUSK_PEAK),
  }
}

/**
 * How dark a Cloudling's shadow is at its middle, in each Region's light at midday
 * (Simon, 23 December 2026): "dark shadow for brazil, very light shadow for frankfurt
 * since it's overcast in october, and mid range for the others".
 */
export const SHADOW_STRENGTH: Record<RegionCode, number> = {
  'us-east-1': 0.32,
  'eu-central-1': 0.17,
  'sa-east-1': 0.55,
  'ap-northeast-1': 0.32,
}

/**
 * A Cloudling's shadow in `region` at a time of day (`minutesOfDay`; null for a level
 * that keeps no time, in daylight): "when it's dusk and night time the shadow disappears".
 */
export function shadowStrength(region: RegionCode, minutes: number | null): number {
  return SHADOW_STRENGTH[region] * (minutes === null ? 1 : lightAt(minutes).shadow)
}

/**
 * The time of day on show: the night's clock during a flight that has one, otherwise the
 * time the level gives the narrator's step (`timeOfDay`), the latest step reached.
 */
export function timeOfDayAt(
  timeOfDay: { fromStep: string; time: string }[] | undefined,
  narration: { id: string }[],
  narrationIndex: number,
  clock: string | null,
): number | null {
  if (clock !== null) return minutesOfDay(clock)
  if (!timeOfDay || timeOfDay.length === 0) return null
  let time: string | null = null
  for (const entry of timeOfDay) {
    const step = narration.findIndex((each) => each.id === entry.fromStep)
    if (step >= 0 && narrationIndex >= step) time = entry.time
  }
  return time === null ? null : minutesOfDay(time)
}
