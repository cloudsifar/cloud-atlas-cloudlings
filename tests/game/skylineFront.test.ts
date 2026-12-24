// The city stands in front of the clouds (ADR 0062). Simon, 23 December 2026: "Cloud need
// to sit behind any buildings on the horizon as well, so these layers need adjusting." And
// a bucket is as soft in Tokyo as in São Paulo: "Its saturation level in sao paolo looks
// better."

import { describe, expect, it } from 'vitest'
import { ART, regionArtId } from '../../src/game/art'
import { layoutScene, SKY, skyExtrasOf, STAGE } from '../../src/game/layout'
import { createStore } from '../../src/game/store'
import { LEVELS, REGION_CODES } from '../../src/levels'
import { madeCanvases, openSky, picturesIn, withPictures } from './skyRecorder'

/** A cloud is drawn to its place alone, from a picture made ready: `drawImage(·,x,y)`. */
const cloudsDrawn = (calls: readonly string[]) => {
  const clouds: { x: number; y: number; opacity: number; order: number }[] = []
  let opacity = 1
  calls.forEach((call, order) => {
    const alpha = /^globalAlpha=(.*)$/.exec(call)
    if (alpha) opacity = Number(alpha[1])
    const drawn = /^drawImage\(·,(-?[\d.]+),(-?[\d.]+)\)$/.exec(call)
    if (drawn) clouds.push({ x: Number(drawn[1]), y: Number(drawn[2]), opacity, order })
  })
  return clouds
}

describe('the city in front of the clouds', () => {
  it('has a cut-out for every Region, on its horizon, as wide as the stage', () => {
    for (const region of REGION_CODES) {
      const front = regionArtId(region, 'front')!
      expect(ART[front].width).toBe(STAGE.width)
      expect(ART[front].anchor).toEqual([0, 1])
      expect(ART[front].height).toBeLessThan(SKY.horizonY)
    }
    // Tokyo's is lit at night, as its painting is.
    const night = regionArtId('ap-northeast-1', 'night-front')!
    expect(ART[night].height).toBe(ART[regionArtId('ap-northeast-1', 'front')!].height)
  })

  for (const level of LEVELS)
    it(`covers Level ${level.id}'s clouds, and none of their names`, () =>
      withPictures((frames) => {
        const store = createStore(level)
        store.applyEdit(() => structuredClone(level.referenceSolution))
        const calls = openSky(store, frames).draw(1000)
        const fronts = picturesIn(calls, `scene.${level.region}.front`)
        // By day it is drawn as it is; in the evening (Level 12), lit, from its own canvas.
        const lit = `drawImage(·,0,${SKY.horizonY - ART[regionArtId(level.region, 'front')!].height}`
        const front =
          fronts.length > 0 ? fronts[0]!.order : calls.findIndex((call) => call.startsWith(lit))
        expect(fronts.length).toBeLessThanOrEqual(1)
        expect(front).toBeGreaterThan(-1)

        const gateways = store
          .getState()
          .scene.resources.filter((each) => each.kind === 'internet-gateway')
        const after = cloudsDrawn(calls).filter(({ order }) => order > front)
        // Only the gateway, faintly, so that it can still be found and clicked.
        expect(after.length).toBeLessThanOrEqual(2 * gateways.length)
        for (const each of after) expect(each.opacity).toBeLessThan(0.5)
        expect(cloudsDrawn(calls).filter(({ order }) => order < front).length).toBeGreaterThan(2)

        // No building hides a word: each is written over the city, or above its tallest roof.
        const { height } = ART[regionArtId(level.region, 'front')!]
        const written = calls.flatMap((call, order) => {
          const [, text, y] = /^fillText\((.*),-?[\d.]+,(-?[\d.]+)(?:,\d+)?\)$/.exec(call) ?? []
          return text === undefined ? [] : [{ text, y: Number(y), order }]
        })
        expect(written.filter(({ order }) => order > front).length).toBeGreaterThan(5)
        for (const { text, y, order } of written)
          if (order < front) expect(`${text}: ${y < SKY.horizonY - height}`).toBe(`${text}: true`)
      }))
})

describe('the city in the evening', () => {
  it('is the backdrop drawn again through a stencil, not the day’s city over a darker sky', () =>
    withPictures((frames) => {
      const level = LEVELS.find((each) => each.slug === 'opening-night')!
      const store = createStore(level)
      store.applyEdit(() => structuredClone(level.referenceSolution))
      const bookings = level.narration.findIndex((step) => step.id === 'bookings')
      // Read on, flying wherever a step waits for a flight.
      for (let step = 0; step < bookings; step++) {
        const before = store.getState().narrationIndex
        if (before >= bookings) break
        store.acknowledgeNarration()
        if (store.getState().narrationIndex > before) continue
        store.startRun()
        store.finishRun()
      }
      expect(store.getState().narrationIndex).toBe(bookings) // six in the evening
      const calls = openSky(store, frames).draw(1000)
      expect(picturesIn(calls, 'scene.ap-northeast-1.front')).toEqual([])
      expect(picturesIn(calls, 'scene.ap-northeast-1.night-front')).toEqual([])
      const { width, height } = ART[regionArtId('ap-northeast-1', 'front')!]
      const lit = `drawImage(·,0,${SKY.horizonY - height},${width},${height})`
      expect(calls.filter((call) => call === lit)).toHaveLength(1)
      // On its own canvas: the cut-out, then the whole backdrop over it, inside its outline.
      const city = madeCanvases.filter(
        (each) => picturesIn(each, 'scene.ap-northeast-1.front').length > 0,
      )
      expect(city).toHaveLength(1)
      const [stencil] = picturesIn(city[0]!, 'scene.ap-northeast-1.front')
      const inside = city[0]!.indexOf('globalCompositeOperation=source-atop')
      const [skyline] = picturesIn(city[0]!, 'scene.ap-northeast-1.skyline')
      expect(inside).toBeGreaterThan(stencil!.order)
      expect(skyline!.order).toBeGreaterThan(inside)
      expect(city[0]).not.toContain('globalCompositeOperation=source-over')
    }))
})

describe('an S3 bucket', () => {
  it('is drawn as softly whether or not the level lets the player change it', () => {
    const softness = new Map<number, Set<number>>()
    for (const level of LEVELS)
      withPictures((frames) => {
        const store = createStore(level)
        store.applyEdit(() => structuredClone(level.referenceSolution))
        const { scene } = store.getState()
        const layout = layoutScene(scene, skyExtrasOf(level))
        const drawn = cloudsDrawn(openSky(store, frames).draw(1000))
        for (const bucket of scene.resources.filter((each) => each.kind === 's3-bucket')) {
          const rect = layout.clouds[bucket.id]!
          // Its picture has a margin around it, and it bobs a pixel or two.
          const own = drawn.filter(
            ({ x, y }) => Math.abs(x - rect.x) < 40 && x < rect.x && Math.abs(y - rect.y) < 40,
          )
          expect(own.length).toBeGreaterThan(0)
          const locked = level.lockedIds.includes(bucket.id) ? 1 : 0
          softness.set(
            locked,
            new Set([...(softness.get(locked) ?? []), ...own.map(({ opacity }) => opacity)]),
          )
        }
      })
    expect(softness.get(0)).toEqual(new Set([0.62]))
    expect(softness.get(1)).toEqual(new Set([0.62]))
  })
})
