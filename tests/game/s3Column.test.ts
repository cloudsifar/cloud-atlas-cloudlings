// The S3 column (Simon, 9 December 2026): "The s3 bucket on level 4 is reduced in size.
// It needs to span the full height of the sky, like its namesake cloud. Only in the level
// with 2 buckets does the pixel size of the cloud need to change."
//
// A lone bucket is the tall cumulonimbus at the top of its column in every level. Where a
// weather station stands below it (Levels 4 and 12), CloudWatch's readout goes on a board
// beside the post instead of at the foot of the column, clear of the bucket and its
// caption. Level 11, which ends with two buckets, keeps the shorter art from the start.

import { describe, expect, it } from 'vitest'
import { resourcesOfKind, type Scene } from '../../src/engine'
import { READOUT_LAST_ROW, STATION_BOARD, WEATHER_STATION } from '../../src/game/crowdPlayback'
import {
  cloudlingPosition,
  layoutScene,
  readoutOnBoard,
  SKY,
  skyExtrasOf,
  spriteIdFor,
  type Rect,
} from '../../src/game/layout'
import { LEVELS } from '../../src/levels'
import manifest from '../../assets/manifest.json'

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
const inside = (a: Rect, b: Rect) =>
  a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height

/** A bucket's name and encryption are captioned in about 34 pixels below it. */
const withCaption = (rect: Rect): Rect => ({ ...rect, height: rect.height + 34 })

/**
 * The station's parts: the pencil placeholder's post and tripod, anemometer, dial and bell
 * (render.ts), and Simon's painted station, whose box holds all of it, its bell and the
 * wind drawn round its cups (ADR 0049).
 */
const { x, y } = WEATHER_STATION
const painted = manifest.sprites['station.body']
const PAINTED: Rect = {
  x: x - painted.anchor[0] * painted.width,
  y: y - painted.anchor[1] * painted.height,
  width: painted.width,
  height: painted.height,
}
const STATION_PARTS: Rect[] = [
  { x: x - 14, y: y - 116, width: 28, height: 116 },
  { x: x - 18, y: y - 126, width: 36, height: 12 },
  { x: x - 26, y: y - 96, width: 52, height: 52 },
  { x: x + 10, y: y - 106, width: 16, height: 18 },
  PAINTED,
]
/** The top of the taller of the two stations: the painted anemometer's. */
const STATION_TOP = Math.min(y - 124, PAINTED.y)
/** Where the narrator's box starts to cover the sky. */
const SKY_FOOT = 636

const tall = 'cloud.cumulonimbus.s3-bucket'
const paired = 'cloud.cumulonimbus.s3-bucket-pair'
const scenesOf = (level: (typeof LEVELS)[number]): [string, Scene][] => [
  ['initial', level.initialScene],
  ['reference', level.referenceSolution],
]

describe('a lone bucket spans the S3 column', () => {
  const lone = LEVELS.filter(
    (level) => resourcesOfKind(level.referenceSolution, 's3-bucket').length === 1,
  )

  it('in every level with one bucket, the station levels among them', () => {
    expect(lone.map((level) => level.id)).toEqual([3, 4, 8, 9, 12])
    for (const level of lone)
      for (const [which, scene] of scenesOf(level))
        for (const bucket of resourcesOfKind(scene, 's3-bucket')) {
          const name = `Level ${level.id} ${which}: ${bucket.id}`
          expect(spriteIdFor(bucket, scene, skyExtrasOf(level)), name).toBe(tall)
          const rect = layoutScene(scene, skyExtrasOf(level)).clouds[bucket.id]!
          expect(rect.height, name).toBe(manifest.sprites[tall].height)
          expect(inside(rect, SKY.s3Column), name).toBe(true)
          // At the top of the column, so its caption ends above a station's anemometer.
          expect(rect.y + rect.height + 34, name).toBeLessThan(STATION_TOP)
        }
  })

  it('and keeps CloudWatch’s readout on a board beside the post where a station stands', () => {
    for (const level of LEVELS) {
      const extras = skyExtrasOf(level)
      for (const [which, scene] of scenesOf(level)) {
        const hasBucket = resourcesOfKind(scene, 's3-bucket').length > 0
        const expected = extras.station && hasBucket && !extras.pairedBuckets
        expect(readoutOnBoard(scene, extras), `Level ${level.id} ${which}`).toBe(expected)
      }
    }
    expect(
      LEVELS.filter((level) => readoutOnBoard(level.referenceSolution, skyExtrasOf(level))).map(
        (level) => level.id,
      ),
    ).toEqual([4, 12])
  })

  it('the board clears the bucket and its caption, every cloud, the station and the Cloudlings', () => {
    expect(STATION_BOARD.x + STATION_BOARD.width).toBeLessThanOrEqual(SKY.right)
    expect(STATION_BOARD.y + STATION_BOARD.height).toBeLessThanOrEqual(SKY_FOOT)
    for (const part of STATION_PARTS) expect(overlaps(STATION_BOARD, part)).toBe(false)
    for (const level of LEVELS.filter((each) =>
      readoutOnBoard(each.referenceSolution, skyExtrasOf(each)),
    )) {
      for (const [which, scene] of scenesOf(level)) {
        const layout = layoutScene(scene, skyExtrasOf(level))
        for (const [id, rect] of Object.entries(layout.clouds)) {
          const shape =
            scene.resources.find((each) => each.id === id)?.kind === 's3-bucket'
              ? withCaption(rect)
              : rect
          expect(overlaps(STATION_BOARD, shape), `Level ${level.id} ${which}: ${id}`).toBe(false)
        }
      }
      for (const kite of level.population) {
        const feet = cloudlingPosition(kite.groundPosition)
        const cloudling = { x: feet.x - 20, y: feet.y - 66, width: 40, height: 88 }
        expect(overlaps(STATION_BOARD, cloudling), `Level ${level.id}: ${kite.id}`).toBe(false)
      }
    }
  })
})

describe('the level with two buckets', () => {
  const level = LEVELS.find((each) => each.slug === 'rain-on-demand')!

  it('draws them with the shorter art from the start, while one bucket stands alone', () => {
    expect(skyExtrasOf(level).pairedBuckets).toBe(true)
    for (const [which, scene] of scenesOf(level))
      for (const bucket of resourcesOfKind(scene, 's3-bucket'))
        expect(spriteIdFor(bucket, scene, skyExtrasOf(level)), `${which}: ${bucket.id}`).toBe(
          paired,
        )
    expect(resourcesOfKind(level.initialScene, 's3-bucket')).toHaveLength(1)
    expect(readoutOnBoard(level.referenceSolution, skyExtrasOf(level))).toBe(false)
  })

  it('is the only level whose buckets change size', () => {
    expect(LEVELS.filter((each) => skyExtrasOf(each).pairedBuckets).map((each) => each.id)).toEqual(
      [11],
    )
  })
})

describe('the painted weather station (ADR 0049)', () => {
  const bell = manifest.sprites['station.bell']
  const at = (name: keyof typeof painted.points) => ({
    x: x + (painted.points[name][0] - painted.anchor[0]) * painted.width,
    y: y + (painted.points[name][1] - painted.anchor[1]) * painted.height,
  })

  it('stands on the ground, with its dial, bell and cups inside its picture', () => {
    expect(PAINTED.y + PAINTED.height).toBe(SKY.groundY)
    for (const name of ['dial', 'dial-face', 'dial-rim', 'bell', 'cups', 'cups-end'] as const)
      expect(inside({ ...at(name), width: 0, height: 0 }, PAINTED), name).toBe(true)
    // The face sits inside the bezel, both centred on the dial's point.
    expect(at('dial-face').x - at('dial').x).toBeGreaterThan(10)
    expect(at('dial-rim').x).toBeGreaterThan(at('dial-face').x)
    // The bell, hung at its point, stays inside the picture's box as it would on its arm.
    const hung = {
      x: at('bell').x - bell.anchor[0] * bell.width,
      y: at('bell').y - bell.anchor[1] * bell.height,
      width: bell.width,
      height: bell.height,
    }
    expect(inside(hung, PAINTED)).toBe(true)
  })

  it('leaves room above for the readout in the open sky, and its last row clears the cups', () => {
    // The last row's middle, less half a 12-pixel line and a pixel, is above the station.
    expect(y - READOUT_LAST_ROW + 7).toBeLessThan(PAINTED.y)
  })
})
