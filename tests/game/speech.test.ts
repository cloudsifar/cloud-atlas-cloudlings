// A clicked Cloudling's speech bubble (ADR 0059). Simon, 23 December 2026: "If a player
// clicks a cloudling the bubble and headshot appears at any time and closes with another
// click. If the player clicks nothing it dissolves after 5 seconds." The face is "happy by
// default", "disappointed or angry" when things don't work, and celebrating at the end of
// the level, "if we want to keep building".

import { describe, expect, it } from 'vitest'
import { LEVELS, type Kite } from '../../src/levels'
import {
  clickCloudling,
  closeSpeech,
  levelDone,
  openSpeech,
  SPEECH_TIMING,
  speechOf,
  speechOpacity,
  speechShowing,
} from '../../src/game/speech'

const level = (id: number) => LEVELS.find((each) => each.id === id)!
const kite = (levelId: number, kiteId: string): Kite =>
  level(levelId).population.find((each) => each.id === kiteId)!

describe('a Cloudling’s bubble, opening and closing', () => {
  it('stays five seconds, then dissolves, if nothing is clicked', () => {
    const speech = openSpeech('green-1', 1000)
    expect(speechOpacity(speech, 1000 + SPEECH_TIMING.appear, false)).toBe(1)
    expect(speechOpacity(speech, 1000 + 5000, false)).toBe(1)
    const dissolving = speechOpacity(speech, 1000 + 5000 + SPEECH_TIMING.dissolve / 2, false)
    expect(dissolving).toBeGreaterThan(0)
    expect(dissolving).toBeLessThan(1)
    expect(speechShowing(speech, 1000 + 5000 + SPEECH_TIMING.dissolve)).toBe(false)
  })

  it('appears at once with reduced motion, and fades in otherwise', () => {
    const speech = openSpeech('green-1', 0)
    expect(speechOpacity(speech, 10, false)).toBeLessThan(0.5)
    expect(speechOpacity(speech, 10, true)).toBe(1)
  })

  it('closes when the same Cloudling is clicked again', () => {
    const open = clickCloudling(null, 'green-1', 0)!
    const closed = clickCloudling(open, 'green-1', 2000)
    expect(speechShowing(closed, 2000 + SPEECH_TIMING.close / 2)).toBe(true)
    expect(speechShowing(closed, 2000 + SPEECH_TIMING.close)).toBe(false)
  })

  it('gives way to another Cloudling’s, one speaking at a time', () => {
    const open = clickCloudling(null, 'green-1', 0)
    const next = clickCloudling(open, 'green-2', 2000)
    expect(next?.kiteId).toBe('green-2')
    expect(speechShowing(next, 2000 + 4000)).toBe(true)
  })

  it('opens again if clicked while it fades', () => {
    const open = openSpeech('green-1', 0)
    const again = clickCloudling(open, 'green-1', 5000 + SPEECH_TIMING.dissolve / 2)
    expect(again?.startedAt).toBe(5000 + SPEECH_TIMING.dissolve / 2)
    const closing = closeSpeech(openSpeech('green-1', 0), 1000)
    expect(clickCloudling(closing, 'green-1', 1050)?.startedAt).toBe(1050)
  })

  it('closes quickly at a click anywhere else, and stays closed', () => {
    const closed = closeSpeech(openSpeech('green-1', 0), 1000)
    expect(speechShowing(closed, 1000 + SPEECH_TIMING.close)).toBe(false)
    expect(closeSpeech(closed, 3000)).toBeNull()
    expect(closeSpeech(null, 3000)).toBeNull()
  })
})

describe('what a Cloudling says, and with which face', () => {
  const lena = kite(4, 'green-1')

  it('is happy, saying what it is doing, by default', () => {
    expect(speechOf(lena, undefined, false)).toEqual({ words: lena.says, mood: 'idle' })
  })

  // Simon: "on level 4 Lena says "my catalogue is uploading now". At the end she could say
  // "Ya! my catalogue has uploaded!" Next to her celebration face."
  it('celebrates at the end of the level, in its own words', () => {
    expect(lena.says).toMatch(/uploading now/)
    expect(speechOf(lena, undefined, true)).toEqual({
      words: 'Ja! Mein Katalog ist hochgeladen: my catalogue has uploaded!',
      mood: 'cheer',
    })
    expect(speechOf(lena, 'delivered', true).mood).toBe('cheer')
  })

  it('is disappointed when its kite did not get through, even after the level is done', () => {
    const felix = kite(6, 'green-4')
    expect(speechOf(felix, 'dropped', false)).toEqual({
      words: felix.saysAfter!.failed,
      mood: 'droop',
    })
    expect(speechOf(felix, 'blocked', true).mood).toBe('droop')
    // With no words for it, it says what it was doing.
    const quiet = { ...lena, saysAfter: undefined }
    expect(speechOf(quiet, 'blocked', false)).toEqual({ words: lena.says, mood: 'droop' })
  })

  it('celebrates when its kite got through, with any words for that', () => {
    // Pose 2, and the face that goes with it (Simon, 23 December 2026; ADR 0062).
    const felix = kite(6, 'green-4')
    expect(speechOf(felix, 'delivered', false)).toEqual({
      words: felix.saysAfter!.delivered,
      mood: 'cheer',
    })
  })

  it('keeps its mood, but talks of its new business once it is on to that', () => {
    const felix = kite(6, 'green-4')
    expect(speechOf(felix, 'dropped', false, false)).toEqual({ words: felix.says, mood: 'droop' })
    expect(speechOf(felix, 'delivered', false, false)).toEqual({ words: felix.says, mood: 'cheer' })
  })

  it('snickers on a red kite that got in, and stamps on one stopped or beaten', () => {
    const stranger = kite(10, 'red-1')
    expect(speechOf(stranger, 'breach', false)).toEqual({
      words: stranger.saysAfter!.delivered,
      mood: 'snicker',
    })
    expect(speechOf(stranger, 'blocked', false)).toEqual({
      words: stranger.saysAfter!.failed,
      mood: 'stamp',
    })
    expect(speechOf(stranger, undefined, true)).toEqual({
      words: stranger.saysAtEnd,
      mood: 'stamp',
    })
    expect(speechOf(stranger, undefined, false).mood).toBe('idle')
  })

  it('gives every Cloudling in every level its words after a flight and at the level’s end', () => {
    for (const each of LEVELS)
      for (const cloudling of each.population)
        expect({
          level: each.id,
          kite: cloudling.id,
          after: typeof cloudling.saysAfter,
          end: typeof cloudling.saysAtEnd,
        }).toEqual({ level: each.id, kite: cloudling.id, after: 'object', end: 'string' })
  })
})

describe('the level done', () => {
  it('is done once the narrator passes the step that waits for the level to be complete', () => {
    // Every level has its closing words to read after it (ADR 0071): Level 4 used to end
    // with that step itself.
    const first = level(1)
    const completing = first.narration.findIndex(
      (step) => step.advanceWhen.kind === 'level-complete',
    )
    expect(completing).toBe(first.narration.length - 2)
    expect(levelDone(first, completing)).toBe(false)
    expect(levelDone(first, completing + 1)).toBe(true)
    const skyway = level(4)
    expect(levelDone(skyway, skyway.narration.length - 2)).toBe(false)
    expect(levelDone(skyway, skyway.narration.length - 1)).toBe(true)
    expect(levelDone(skyway, skyway.narration.length)).toBe(true)
  })
})
