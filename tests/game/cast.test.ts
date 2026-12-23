// The cast drawn (ADR 0057): a Cloudling with a look of its own is drawn from its own
// pictures, in its own clothes, bounced only if it was painted in mid-air, and its kite's
// string tied where its picture holds it. Drawn on a recording stand-in for a canvas, with
// the pictures "loaded" by a stand-in for Image, so no browser is needed.

import { describe, expect, it } from 'vitest'
import { ART, artPoint, loadArt, type ArtId } from '../../src/game/art'
import { CLOUDLING_HEIGHT } from '../../src/game/layout'
import { drawCloudling, JUMP, SHAKE, shadowOf } from '../../src/game/placeholderArt'

type Drawn = { file: string; x: number; y: number; width: number; height: number }
type Shade = { x: number; y: number; strength: number }

/**
 * A canvas context that records each picture drawn, where its box lands on the stage, and
 * each shadow: where its middle lands, and how dark its middle is.
 */
function recorder() {
  const drawn: Drawn[] = []
  const shadows: Shade[] = []
  let at = { x: 0, y: 0 }
  const saved: { x: number; y: number }[] = []
  let darkest = 0
  const context = {
    globalAlpha: 1,
    fillStyle: '' as unknown,
    save: () => saved.push({ ...at }),
    restore: () => (at = saved.pop() ?? { x: 0, y: 0 }),
    translate: (x: number, y: number) => (at = { x: at.x + x, y: at.y + y }),
    rotate: () => undefined,
    scale: () => undefined,
    createRadialGradient: () => ({
      addColorStop: (stop: number, colour: string) => {
        if (stop === 0) darkest = Number(/([\d.]+)\)$/.exec(colour)?.[1])
      },
    }),
    fillRect: () => shadows.push({ ...at, strength: darkest }),
    drawImage: (picture: { src: string }, ...box: number[]) => {
      const [x, y, width, height] = box.slice(-4) as [number, number, number, number]
      drawn.push({ file: picture.src.split('/').pop()!, x: at.x + x, y: at.y + y, width, height })
    },
  }
  return { context: context as unknown as CanvasRenderingContext2D, drawn, shadows }
}

/** Where a picture's anchor landed: the Cloudling's feet. */
const feetOf = (drawn: Drawn, id: ArtId) => ({
  x: drawn.x + ART[id].anchor[0] * drawn.width,
  y: drawn.y + ART[id].anchor[1] * drawn.height,
})

/** Loads every picture the manifest names, through stand-ins for Image and the page. */
async function loadPictures(): Promise<void> {
  const globals = globalThis as Record<string, unknown>
  const saved = { Image: globals.Image, document: globals.document }
  class FakeImage {
    onload: (() => void) | null = null
    onerror: (() => void) | null = null
    naturalWidth = 100
    naturalHeight = 100
    address = ''
    get src(): string {
      return this.address
    }
    set src(value: string) {
      this.address = value
      queueMicrotask(() => this.onload?.())
    }
  }
  globals.Image = FakeImage
  globals.document = {
    baseURI: 'https://example.org/',
    documentElement: { style: { setProperty: () => undefined }, classList: { add: () => {} } },
  }
  const files = new Set(
    Object.values(ART).flatMap((entry) => [entry.file, entry.highlight, entry.emblem]),
  )
  files.delete(null)
  files.delete(undefined)
  let loaded = 0
  try {
    await new Promise<void>((resolve) => loadArt(() => ++loaded === files.size && resolve()))
  } finally {
    globals.Image = saved.Image
    globals.document = saved.document
  }
}
const ready = loadPictures()

// |sin(t / 110)| is 1 here: a bounced Cloudling is at the top of its jump.
const TOP_OF_JUMP = (110 * Math.PI) / 2
const TOP = 612 - JUMP.height

describe('a Cloudling with a look of its own', () => {
  it('is drawn from its own picture for the mood, feet on its place', async () => {
    await ready
    const { context, drawn } = recorder()
    drawCloudling(context, 400, 612, 'friendly', 'droop', '#b5533c', 0, 'eu-central-1', 'lena')
    expect(drawn.map((each) => each.file)).toEqual(['cloudling-lena-droop.webp'])
    const feet = feetOf(drawn[0]!, 'cloudling.lena.droop')
    expect(feet.x).toBeCloseTo(400, 6)
    expect(feet.y).toBeCloseTo(612, 6)
  })

  it('wears its own clothes: the region’s costume goes only over the shared body', async () => {
    await ready
    // The shared friendly body and Frankfurt's costume overlay have no pictures yet: here
    // they are given stand-ins, so the costume can be seen going over the one and not
    // over anyone in particular.
    const standIns = ['cloudling.friendly.idle', 'cloudling.costume.eu-central-1'] as const
    const before = standIns.map((id) => ART[id].file)
    standIns.forEach((id) => (ART[id].file = `stand-in-${id}.webp`))
    try {
      await loadPictures()
      const own = recorder()
      drawCloudling(own.context, 400, 612, 'friendly', 'idle', '#b5533c', 0, 'eu-central-1', 'lena')
      expect(own.drawn.map((each) => each.file)).toEqual(['cloudling-lena-idle.webp'])
      // Thiago, the operator, is painted in his own clothes too.
      const thiago = recorder()
      drawCloudling(thiago.context, 400, 612, 'operator', 'idle', '#b5533c', 0, 'eu-central-1')
      expect(thiago.drawn.map((each) => each.file)).toEqual(['cloudling-thiago-idle.webp'])
      const shared = recorder()
      drawCloudling(shared.context, 400, 612, 'friendly', 'idle', '#b5533c', 0, 'eu-central-1')
      expect(shared.drawn.map((each) => each.file)).toEqual([
        'stand-in-cloudling.friendly.idle.webp',
        'stand-in-cloudling.costume.eu-central-1.webp',
      ])
    } finally {
      standIns.forEach((id, index) => (ART[id].file = before[index]!))
    }
  })

  it('jumps as it cheers if painted in mid-air, and not with a foot on the ground', async () => {
    await ready
    for (const [look, lift] of [
      ['lena', JUMP.height],
      ['beatriz', JUMP.height],
      ['aoi', JUMP.height],
      ['tokyo-office-worker', JUMP.height],
      ['jonas', 0],
      ['visitor-man', 0],
      ['gabriel', 0],
      ['kaito', 0],
      ['visitor-grandmother', 0],
      ['tokyo-woman', 0],
    ] as const) {
      const { context, drawn } = recorder()
      drawCloudling(context, 400, 612, 'friendly', 'cheer', '#fff', TOP_OF_JUMP, 'x', look)
      const id = `cloudling.${look}.cheer` as ArtId
      expect({ look, feet: Math.round(feetOf(drawn[0]!, id).y * 1000) / 1000 }).toEqual({
        look,
        feet: Math.round((612 - lift) * 1000) / 1000,
      })
    }
    // Thiago, the operator, jumps for joy too.
    const { context, drawn } = recorder()
    drawCloudling(context, 400, 612, 'operator', 'cheer', '#fff', TOP_OF_JUMP)
    expect(feetOf(drawn[0]!, 'cloudling.operator.cheer').y).toBeCloseTo(TOP, 6)
  })

  it('holds the string where its picture’s hand is, up in the air with it', async () => {
    await ready
    const { context } = recorder()
    const hand = drawCloudling(
      context,
      400,
      612,
      'friendly',
      'cheer',
      '#fff',
      TOP_OF_JUMP,
      'x',
      'lena',
    )
    expect(hand).toEqual(artPoint('cloudling.lena.cheer', 'hand', { x: 400, y: TOP }))
    // Gabriel lying on the ground: the string tied to the hand he has on the grass.
    const lying = drawCloudling(context, 400, 612, 'friendly', 'droop', '#fff', 0, 'x', 'gabriel')
    expect(lying).toEqual(artPoint('cloudling.gabriel.droop', 'hand', { x: 400, y: 612 }))
    expect(lying.y).toBeGreaterThan(612 - 8)
  })

  it('shakes the hooded Cloudling as he stamps, as the placeholder does', async () => {
    await ready
    const time = (35 * Math.PI) / 2 // sin(t / 35) is 1: all the way to the right
    const { context, drawn } = recorder()
    drawCloudling(context, 400, 612, 'hostile', 'stamp', '#fff', time)
    expect(drawn.map((each) => each.file)).toEqual(['cloudling-hooded-stamp.webp'])
    expect(feetOf(drawn[0]!, 'cloudling.hostile.stamp').x).toBeCloseTo(400 + SHAKE.width, 6)
  })
})

// Simon, 23 December 2026: "they all need a small spot of shadow underneath them,
// otherwise they look disconnected from landscape". An oblong under the feet, as the sun
// casts at midday; how dark is the Region's light (tests/game/openingNight.test.ts has the
// light at dusk and at night).
describe('a Cloudling’s shadow', () => {
  it('lies on the ground under its feet, as dark as it is given, even as it jumps', async () => {
    await ready
    for (const [look, time] of [
      ['lena', 0],
      ['lena', TOP_OF_JUMP],
    ] as const) {
      const { context, shadows } = recorder()
      drawCloudling(context, 400, 612, 'friendly', 'cheer', '#fff', time, 'x', look, 0.5)
      expect(shadows).toHaveLength(1)
      expect(shadows[0]!.x).toBeCloseTo(400, 6)
      expect(shadows[0]!.y).toBeCloseTo(612, 6)
    }
    const { context, shadows } = recorder()
    drawCloudling(context, 400, 612, 'friendly', 'idle', '#fff', 0, 'x', 'lena', 0.5)
    expect(shadows[0]!.strength).toBeCloseTo(0.5, 6)
  })

  it('is not drawn when there is none: at dusk and at night, or where none is asked for', async () => {
    await ready
    const { context, shadows } = recorder()
    drawCloudling(context, 400, 612, 'friendly', 'idle', '#fff', 0, 'x', 'lena', 0)
    drawCloudling(context, 400, 612, 'hostile', 'idle', '#fff', 0)
    expect(shadows).toEqual([])
  })

  it('is an oblong the size of the Cloudling, longer for one lying down, smaller off the ground', () => {
    const standing = shadowOf(CLOUDLING_HEIGHT, 0.5)
    expect(standing.width).toBeGreaterThan(standing.depth * 3)
    expect(standing.width).toBeLessThan(CLOUDLING_HEIGHT / 2)
    // A child's is smaller than a tall man's.
    expect(shadowOf(58, 0.5).width).toBeLessThan(shadowOf(80, 0.5).width)
    // Gabriel lying on the grass, 58 pixels long.
    expect(shadowOf(CLOUDLING_HEIGHT, 0.5, { lying: 58 }).width).toBeGreaterThan(50)
    const jumping = shadowOf(CLOUDLING_HEIGHT, 0.5, { air: 1 })
    expect(jumping.width).toBeLessThan(standing.width)
    expect(jumping.strength).toBeLessThan(standing.strength)
  })
})
