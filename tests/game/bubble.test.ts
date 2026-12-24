// Speech bubbles beside open logs (ADR 0064). Simon, 24 December 2026: "The speech bubbles
// for some cloudlings on the right side of the ground have speech bubbles obscured by their
// logs ... speech bubbles need to be adjusted, with longer pointers for some cloudlings.
// That's the 2 red kite hackers on level 12, but I'm sure it shows up on other levels too."

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { placeBubble, pointerSides, standsUnderLog } from '../../src/game/bubble'
import { CLOUDLING_HEIGHT, cloudlingPosition, SKY, STAGE, type Rect } from '../../src/game/layout'
import { createStore } from '../../src/game/store'
import { LEVELS, populationAt } from '../../src/levels'
import { flyAndLand, openSky, picturesIn, withPictures } from './skyRecorder'

// The log as the stylesheet places it, at its tallest.
const css = readFileSync('src/ui/styles.css', 'utf8')
const pixels = (selector: string, property: string): number => {
  const block = css.slice(css.indexOf(`\n${selector} {`))
  const found = new RegExp(`\\b${property}: (\\d+)px`).exec(block.slice(0, block.indexOf('}')))
  if (!found) throw new Error(`no ${property} for ${selector}`)
  return Number(found[1])
}
const LOG_WIDTH = pixels('.trace-card', 'width')
const LOG_LEFT = STAGE.width - pixels('.config-card.on-right', 'right') - LOG_WIDTH
const LOG_TOP = pixels('.config-card', 'top')
const SHADOW = 5
const logFor = (x: number): Rect => ({
  x: LOG_LEFT,
  y: LOG_TOP,
  width: LOG_WIDTH,
  height: standsUnderLog({ x, y: SKY.groundY }, LOG_LEFT)
    ? pixels('.trace-card.above-speaker', 'max-height')
    : pixels('.config-card', 'max-height'),
})
const apart = (a: Rect, b: Rect) =>
  a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y

/** The widest and tallest bubble: a portrait, and its words at their full width and length. */
const LARGEST = { width: 8 + 90 + 4 + 190 + 22, height: 25 + 7 * 18 + 14 }

const everyone = LEVELS.flatMap((level) =>
  [...new Set(level.narration.flatMap((_, step) => populationAt(level, step)))].map((kite) => ({
    who: `Level ${level.id}, ${kite.name ?? kite.id}`,
    feet: cloudlingPosition(kite.groundPosition),
  })),
)

describe('a speech bubble beside an open log', () => {
  it('is clear of the log, whoever speaks, on every level', () => {
    for (const { who, feet } of everyone) {
      const log = logFor(feet.x)
      const { x, y } = placeBubble(feet, LARGEST, log)
      expect(`${who}: ${apart({ x, y, ...LARGEST }, log)}`).toBe(`${who}: true`)
      expect(x).toBeGreaterThan(SKY.left)
      expect(y).toBeGreaterThan(44) // below the top bar
    }
  })

  it('has a pointer that can be seen all the way to the speaker’s head', () => {
    let long = 0
    for (const { who, feet } of everyone) {
      const log = logFor(feet.x)
      const bubble = placeBubble(feet, LARGEST, log)
      expect(bubble.tip).toEqual({ x: feet.x, y: feet.y - CLOUDLING_HEIGHT - 14 })
      const shadowed = { ...log, width: log.width + SHADOW, height: log.height + SHADOW }
      for (const side of pointerSides(bubble)) {
        expect(side.at(-1)).toEqual(bubble.tip)
        for (const point of side) {
          const seen = apart({ ...point, width: 0.01, height: 0.01 }, shadowed)
          expect(`${who}: ${seen}`).toBe(`${who}: true`)
          // Over the heads of those between, not through them.
          expect(point.y).toBeLessThan(feet.y - CLOUDLING_HEIGHT - 8)
        }
      }
      if (Math.abs(bubble.tip.x - bubble.from.x) > 100) long++
    }
    expect(long).toBeGreaterThan(5)
  })

  it('leaves the speaker’s head in sight below the log', () => {
    for (const { feet } of everyone) {
      if (!standsUnderLog(feet, LOG_LEFT)) continue
      const log = logFor(feet.x)
      expect(log.y + log.height + SHADOW).toBeLessThan(feet.y - CLOUDLING_HEIGHT - 14)
    }
  })

  it('stands where it always did when no log is open, or the log is nowhere near', () => {
    for (const { feet } of everyone) {
      const free = placeBubble(feet, LARGEST, null)
      const centred = feet.x - LARGEST.width / 2
      expect(free.x).toBe(Math.min(Math.max(centred, SKY.left + 6), SKY.right - LARGEST.width - 6))
      if (feet.x < 560) expect(placeBubble(feet, LARGEST, logFor(feet.x))).toEqual(free)
    }
  })
})

describe('the sky, with a log open', () => {
  const opening = LEVELS.find((each) => each.slug === 'opening-night')!
  /** Where the speaker's face starts, turned round or not (ADR 0065). */
  const faceIn = (calls: string[]) => {
    const [face] = picturesIn(calls, 'face.')
    if (!face) return null
    const numbers = calls[face.order]!.split(',')
      .slice(-4)
      .map((each) => parseFloat(each))
    return face.mirrored ? face.at.x - numbers[0]! - 90 : numbers[0]!
  }

  it('moves the bubble for the log, and leaves it there while both close', () =>
    withPictures((frames) => {
      const store = createStore(opening)
      store.applyEdit(() => structuredClone(opening.referenceSolution))
      const sky = openSky(store, frames)
      sky.draw(1000)
      flyAndLand(store, sky, 1000)
      const kite = populationAt(opening, store.getState().narrationIndex).at(-1)!
      const feet = cloudlingPosition(kite.groundPosition)
      const log = logFor(feet.x)
      const click = () => sky.click({ x: feet.x, y: feet.y - 30 })

      sky.draw(10_000)
      click()
      const alone = faceIn(sky.draw(10_300))!
      click() // closed again
      sky.draw(20_000)
      click()
      sky.view.setOpenCard(log)
      const beside = faceIn(sky.draw(20_300))!
      expect(beside).toBeLessThan(alone)
      expect(beside + 90).toBeLessThan(log.x)
      // A click on the open sky closes the log and the bubble: it fades where it is.
      sky.click({ x: 1040, y: 60 })
      sky.view.setOpenCard(null)
      expect(faceIn(sky.draw(20_350))).toBe(beside)
      expect(faceIn(sky.draw(21_000))).toBeNull()
      // And the next one, with no log, is over its speaker.
      sky.draw(30_000)
      click()
      sky.view.setOpenCard(null)
      expect(faceIn(sky.draw(30_300))).toBe(alone)
      // Closed by a click on the speaker, its log still open, it fades in place too.
      sky.view.setOpenCard(log)
      sky.draw(30_400)
      click()
      sky.view.setOpenCard(log)
      expect(faceIn(sky.draw(30_450))).toBe(beside)
    }))
})
