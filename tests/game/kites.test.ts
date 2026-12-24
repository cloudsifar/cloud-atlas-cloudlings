// Everyone's own kite (ADR 0067). Simon, 24 December 2026: "I don't want the cloudlings to be
// carrying all identical kites. Shapes can alter, shade can alter ... and trailing ribbon can
// alter ... Suggest a starred kite for US, a kite with some sort of teutonic symbol for
// Frankfurt, a literal brazilian flag kite since its already green, and a white spot with
// white radiating beams for japan ... Also want 3 types of red flag, all different birds of
// prey."

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ART, isArtId, kiteArtId, versionsOf, type ArtId } from '../../src/game/art'
import { crowdSpots } from '../../src/game/crowdPlayback'
import { dealKites, kiteOf, kiteSizeOf, PLAIN_KITES, REGION_KITES } from '../../src/game/kites'
import { cloudlingPosition, facesLeft, kiteRestPosition } from '../../src/game/layout'
import { drawKite } from '../../src/game/placeholderArt'
import { createStore } from '../../src/game/store'
import { LEVELS, populationAt, type Level } from '../../src/levels'
import { openSky, picturesIn, recordingCanvas, withPictures } from './skyRecorder'

/** The birds of prey: only an attacker's kite has one on it, or is one. */
const BIRDS = ['red-kite', 'falcon', 'black-diamond']
/** The operator's: Thiago, the shop's own admin (Level 9). */
const BOX = 'box'
const designs = (Object.keys(ART) as ArtId[]).flatMap(
  (id) => /^kite\.(.+)\.flying$/.exec(id)?.[1] ?? [],
)
/** A kite's shape and pattern, whatever its shade: `leaf` for `leaf-fern`. */
const shapeOf = (kite: string) =>
  PLAIN_KITES.find((plain) => versionsOf(plain, 'kite').includes(kite)) ?? kite

/** Who is on the ground at each step of a level's story, each different cast once. */
function castsOf(level: Level) {
  const casts = level.narration.map((_, step) => populationAt(level, step))
  const seen = new Set<string>()
  return casts.filter((cast) => {
    const key = cast.map((kite) => `${kite.id} ${kite.kind} ${kite.look}`).join()
    return !seen.has(key) && seen.add(key)
  })
}

describe('whose kite is whose', () => {
  it('has a painting for every kite, at twice its size on the stage', () => {
    expect(designs.length).toBe(4 + 6 * 3 + 3 + 1)
    for (const id of (Object.keys(ART) as ArtId[]).filter((each) => each.startsWith('kite.'))) {
      const entry = ART[id]
      const data = readFileSync(join('public/art', entry.file!))
      const extended = data.toString('ascii', 12, 16) === 'VP8X'
      expect(extended, id).toBe(true) // it has transparency
      expect(data.readUIntLE(24, 3) + 1, id).toBe(entry.width * 2)
      expect(data.readUIntLE(27, 3) + 1, id).toBe(entry.height * 2)
    }
  })

  for (const level of LEVELS)
    it(`gives Level ${level.id} its Region’s kite, and no two friends the same`, () => {
      for (const cast of castsOf(level)) {
        const friends = cast.filter((kite) => kite.kind === 'friendly').map(kiteOf)
        expect(new Set(friends.map(shapeOf)).size).toBe(friends.length)
        expect(friends.filter((kite) => kite === REGION_KITES[level.region])).toHaveLength(1)
        for (const kite of cast) expect(isArtId(`kite.${kiteOf(kite)}.flying`)).toBe(true)
      }
    })

  // The sides are told apart without colour: birds against plain shapes and flags.
  it('gives a bird of prey to every attacker, a box to the operator, and neither to a friend', () => {
    for (const level of LEVELS)
      for (const kite of castsOf(level).flat()) {
        const flown = kiteOf(kite)
        expect({ who: kite.id, bird: BIRDS.includes(flown) }).toEqual({
          who: kite.id,
          bird: kite.kind === 'hostile',
        })
        expect({ who: kite.id, box: flown === BOX }).toEqual({
          who: kite.id,
          box: kite.kind === 'operator',
        })
      }
    for (const plain of [...Object.values(REGION_KITES), ...PLAIN_KITES])
      expect(BIRDS).not.toContain(plain)
  })

  it('gives three attackers on one lawn three different birds', () => {
    const level = LEVELS.find((each) => each.slug === 'the-wrong-kite')!
    const attackers = level.population.filter((kite) => kite.kind === 'hostile')
    expect(new Set(attackers.map(kiteOf))).toEqual(new Set(BIRDS))
  })

  it('has a wrecked picture for each attacker’s kite, and only for those', () => {
    for (const design of designs)
      expect(kiteArtId(design, 'crumpled')).toBe(
        `kite.${design}.${BIRDS.includes(design) ? 'crumpled' : 'flying'}`,
      )
  })
})

describe('a crowd’s kites', () => {
  it('are the Region’s and every plain shape, in every shade, before any comes round again', () => {
    for (const level of LEVELS.filter((each) => each.crowd)) {
      const spots = crowdSpots(level.population, 40)
      const kites = dealKites(level.region, [], spots)
      expect(kites).toHaveLength(spots.length)
      const shapes = [REGION_KITES[level.region], ...PLAIN_KITES]
      expect(new Set(kites.slice(0, shapes.length).map(shapeOf))).toEqual(new Set(shapes))
      const plain = kites.filter((kite) => kite !== REGION_KITES[level.region])
      if (spots.length >= 25) expect(new Set(plain).size).toBe(PLAIN_KITES.length * 3)
      for (const kite of kites) expect(isArtId(`kite.${kite}.flying`)).toBe(true)
    }
  })

  it('leave the regulars their own', () => {
    const level = LEVELS.find((each) => each.slug === 'crowd-day')!
    const spots = crowdSpots(level.population, 12)
    const kites = dealKites(level.region, ['stripes', 'chevron'], spots)
    expect(kites.slice(0, 2)).toEqual(['stripes', 'chevron'])
  })

  it('vary in size a little: from nine tenths to a fifth more', () => {
    const sizes = Array.from({ length: 40 }, (_, member) => kiteSizeOf(member))
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(0.9)
    expect(Math.max(...sizes)).toBeLessThanOrEqual(1.2)
    expect(new Set(sizes).size).toBe(40)
  })
})

describe('a painted kite in the sky', () => {
  it('waits beside its own Cloudling in every level, turned as the Cloudling is', () =>
    withPictures((frames) => {
      for (const level of LEVELS) {
        const drawn = picturesIn(openSky(createStore(level), frames).draw(1000), 'kite.')
        for (const kite of populationAt(level, 0)) {
          const rest = kiteRestPosition(kite.groundPosition)
          const design = kiteOf(kite)
          const own = drawn.filter(
            ({ id, at }) => id === `kite.${design}.flying` && Math.abs(at.x - rest.x) < 1,
          )
          expect(own.length, `${level.id} ${kite.id}`).toBeGreaterThan(0)
          const turned = facesLeft(cloudlingPosition(kite.groundPosition).x)
          expect(own[0]!.mirrored).toBe(turned && design !== 'brazil')
        }
      }
    }))

  // A flag's motto reads one way round.
  it('is never turned round if it is Brazil’s flag', () =>
    withPictures(() => {
      expect(designs.filter((design) => ART[kiteArtId(design, 'flying')].oneWay)).toEqual([
        'brazil',
      ])
      for (const design of designs) {
        const { canvas, calls } = recordingCanvas()
        const context = canvas.getContext('2d')!
        drawKite(context, 700, 300, 'friendly', 'flying', 0, 1, design, true)
        const [kite] = picturesIn(calls, 'kite.')
        expect(kite?.id).toBe(`kite.${design}.flying`)
        expect(kite?.mirrored, design).toBe(design !== 'brazil')
      }
    }))
})
