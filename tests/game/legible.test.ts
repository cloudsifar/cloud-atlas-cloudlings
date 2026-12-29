// What the sky shows can be read, and nothing is left where it shouldn't be (ADR 0071). Each
// of these was found playing Levels 5 to 11 on 29 December 2026: yellow streaks across Level
// 5's sky and two blue dots that never left it, names struck through by the frame that points
// at them, and captions written over one another. No AWS behaviour here, only drawing.

import { describe, expect, it } from 'vitest'
import type { Scene } from '../../src/engine'
import { placeFromPalette } from '../../src/game/edits'
import { dropZones, layoutScene, SKY, skyExtrasOf, type Rect } from '../../src/game/layout'
import { nightInk, sunRays } from '../../src/game/render'
import { createStore } from '../../src/game/store'
import { LEVELS, type Level } from '../../src/levels'
import { openSky, withBrowser } from './skyRecorder'

const levelCalled = (slug: string): Level => LEVELS.find((each) => each.slug === slug)!
const layoutOf = (level: Level, scene: Scene) => layoutScene(scene, skyExtrasOf(level))

describe('the rays round a cloud that has just changed', () => {
  const reach = (rect: Rect) =>
    Math.max(
      ...sunRays(rect).flatMap(({ from, towards }) => {
        const tip = { x: from.x + towards.x * 20, y: from.y + towards.y * 20 }
        return [from, tip].map((at) =>
          Math.max(
            rect.x - at.x,
            at.x - rect.x - rect.width,
            rect.y - at.y,
            at.y - rect.y - rect.height,
          ),
        )
      }),
    )

  it('stay beside it, however long it is', () => {
    // Level 5's fleet across both zones: its rays used to reach 150 pixels past its ends.
    for (const level of LEVELS)
      for (const rect of Object.values(layoutOf(level, level.referenceSolution).clouds))
        expect(reach(rect), `Level ${level.id}`).toBeLessThanOrEqual(24)
  })

  it('go all the way round it', () => {
    const fleet = { x: 250, y: 190, width: 620, height: 108 }
    const ways = sunRays(fleet).map(({ towards }) => `${towards.x},${towards.y}`)
    for (const way of ['0,1', '0,-1', '1,0', '-1,0']) expect(ways).toContain(way)
    expect(sunRays({ x: 0, y: 0, width: 120, height: 70 })).toHaveLength(10)
  })
})

describe('the sky after a flight has landed', () => {
  it('has no crowd left on the road from the load balancer', () =>
    withBrowser((frames) => {
      // The dots of the crowd's traffic: whole circles, 2.6 pixels in radius. Their place is a remainder of the
      // flight's clock, which reads Infinity once it has landed.
      const dots = (calls: string[]) =>
        calls.filter((call) => /^arc\([^)]*,2\.6,0,6\.28/.test(call))
      for (const level of LEVELS.filter((each) => each.crowd)) {
        const store = createStore({
          ...level,
          // Level 12's crowd comes once the story has reached its night.
          narration: level.narration.filter((step) => step.id === level.crowdFrom),
          initialScene: level.referenceSolution,
        })
        const sky = openSky(store, frames)
        sky.draw(1000)
        store.startRun()
        sky.view.play()
        sky.draw(1100)
        // Look in every half second for the first dots.
        let now = 1100
        while (now < 90_000 && dots(sky.draw(now)).length === 0) now += 500
        expect(dots(sky.draw(now)).length, `Level ${level.id}, flying`).toBeGreaterThan(0)
        store.finishRun()
        expect(dots(sky.draw(now + 100)), `Level ${level.id}, landed`).toEqual([])
      }
    }))
})

/** The words written on the sky, and where: a caption's halo is written before its ink. */
function captionsIn(calls: string[]): { words: string; x: number; y: number }[] {
  return calls.flatMap((call) => {
    const found = /^fillText\((.*),(-?[\d.]+),(-?[\d.]+)\)$/.exec(call)
    return found ? [{ words: found[1]!, x: Number(found[2]), y: Number(found[3]) }] : []
  })
}

describe('the frame that points at a cloud', () => {
  it('goes round its name, not through it', () =>
    withBrowser((frames) => {
      let framed = 0
      for (const level of LEVELS)
        for (const step of level.narration) {
          const id = [step.highlight ?? []]
            .flat()
            .find((each) => each.startsWith('resource:'))
            ?.slice(9)
          const scene = level.referenceSolution
          const name = scene.resources.find((each) => each.id === id)?.name
          if (!id || !name) continue
          const store = createStore({ ...level, narration: [], initialScene: scene })
          const sky = openSky(store, frames)
          sky.view.setHighlights([`resource:${id}`])
          const calls = sky.draw(1000)
          const cloud = layoutOf(level, scene).clouds[id]!
          const stroke = calls.indexOf('strokeStyle=#c86a1c')
          const box = calls
            .slice(stroke)
            .map((call) => /^roundRect\(([^)]*)\)/.exec(call))
            .find(Boolean)?.[1]
          if (!box) throw new Error(`no frame at step "${step.id}" of Level ${level.id}`)
          const [, y, , height] = box.split(',').map(Number) as [number, number, number, number]
          const written = captionsIn(calls).find(
            (each) =>
              each.words === name &&
              Math.abs(each.x + (name.length * 6) / 2 - cloud.x - cloud.width / 2) < 40,
          )
          // A name beside its cloud, or on it, is nowhere near the frame's lower edge.
          if (!written || written.y < cloud.y + cloud.height) continue
          framed++
          expect(y + height, `"${name}", step "${step.id}" of Level ${level.id}`).toBeGreaterThan(
            written.y + 6,
          )
        }
      expect(framed).toBeGreaterThan(10)
    }))
})

describe('captions that used to share a place', () => {
  const overlap = (first: Rect, second: Rect) =>
    first.x < second.x + second.width &&
    second.x < first.x + first.width &&
    first.y < second.y + second.height &&
    second.y < first.y + first.height

  it('keeps the VPC’s address range clear of the user pool’s second line (Level 11)', () => {
    const rain = levelCalled('rain-on-demand')
    for (const scene of [rain.initialScene, rain.referenceSolution]) {
      const { vpcLabel, clouds } = layoutOf(rain, scene)
      const pool = clouds['studio-artists']!
      const line = {
        x: pool.x + pool.width / 2 - 62,
        y: pool.y + pool.height + 18,
        width: 124,
        height: 10,
      }
      const words = { ...vpcLabel, x: vpcLabel.x + 50, width: vpcLabel.width - 50 }
      expect(overlap(words, line)).toBe(false)
    }
    // Where nothing is in its way it stays where it was.
    const first = LEVELS[0]!
    const { vpc, vpcLabel } = layoutOf(first, first.initialScene)
    expect(vpcLabel.x).toBe(vpc.x + vpc.width - 250)
  })

  it('writes what stopped a kite where there are no words yet (Level 8)', () =>
    withBrowser((frames) => {
      const lock = levelCalled('under-lock')
      const store = createStore({ ...lock, narration: [], initialScene: lock.referenceSolution })
      const sky = openSky(store, frames)
      sky.draw(1000)
      store.startRun()
      sky.view.play()
      sky.draw(1100)
      store.finishRun()
      const captions = captionsIn(sky.draw(1200))
      const place = (words: string): Rect => {
        const found = captions.find((each) => each.words === words)
        if (!found) throw new Error(`"${words}" is not on the sky`)
        return { x: found.x, y: found.y - 7, width: words.length * 6, height: 14 }
      }
      expect(overlap(place('Block Public Access: blocked'), place('AWS WAF · shop-web-acl'))).toBe(
        false,
      )
    }))
})

describe('the top band beside a narrower VPC', () => {
  it('takes a role dropped anywhere along it (Level 11)', () => {
    const rain = levelCalled('rain-on-demand')
    const [zone] = dropZones(layoutOf(rain, rain.initialScene), 'iam-role', [])
    expect(zone!.rect.x + zone!.rect.width).toBeGreaterThanOrEqual(880)
    // And not over the bucket.
    expect(zone!.rect.x + zone!.rect.width).toBeLessThanOrEqual(SKY.s3Column.x)
    const role = rain.palette.find((each) => each.resource.id === 'thumbnail-role')!
    expect(placeFromPalette(rain.initialScene, role).resources).toContainEqual(role.resource)
  })
})

describe('lettering at night', () => {
  /** WCAG 2's contrast ratio: https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio */
  const contrast = (first: string, second: string) => {
    const light = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((at) => {
        const part = parseInt(hex.slice(at, at + 2), 16) / 255
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
      }) as [number, number, number]
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const [high, low] = [light(first), light(second)].sort((a, b) => b - a) as [number, number]
    return (high + 0.05) / (low + 0.05)
  }

  it('is pale enough for its dark edge, whatever its colour by day', () => {
    // The inks the sky's captions are written in by day.
    for (const ink of ['#3d3a48', '#57536a', '#3c4a78', '#255c31', '#8c1f1f', '#8a4b12', '#9b2c22'])
      expect(contrast(nightInk(ink), '#0e142e'), ink).toBeGreaterThan(4.5)
  })

  it('is lit while Level 11’s night flies, and in daylight again by the morning', () =>
    withBrowser((frames) => {
      const rain = levelCalled('rain-on-demand')
      const inkAt = (id: string) => {
        const from = rain.narration.findIndex((step) => step.id === id)
        const store = createStore({
          ...rain,
          initialScene: rain.referenceSolution,
          narration: rain.narration.map((step) => ({
            ...step,
            advanceWhen: { kind: 'acknowledged' as const },
          })),
        })
        for (let step = 0; step < from; step++) store.acknowledgeNarration()
        const calls = openSky(store, frames).draw(1000)
        return calls.includes(`fillStyle=${nightInk('#3d3a48')}`)
      }
      expect(inkAt('welcome')).toBe(false)
      expect(inkAt('night-flight')).toBe(true)
      expect(inkAt('dead-letter-build')).toBe(true)
      expect(inkAt('morning')).toBe(false)
    }))
})
