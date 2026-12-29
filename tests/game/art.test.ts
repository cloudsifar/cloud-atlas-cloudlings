// The art substitution framework (ADR 0016): every visual the game draws has an entry
// in assets/manifest.json, the code asks for every entry it draws, and the list of art
// to make (docs/ASSET_LIST.md) is generated from the same manifest. So final art can be
// dropped in, one picture at a time, without a code change.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { renderAssetList } from '../../tools/asset-list.mjs'
import manifest from '../../assets/manifest.json'
import {
  ART,
  artPoint,
  loadArt,
  cloudlingArtId,
  faceArtId,
  frameIndex,
  isArtId,
  kiteArtId,
  regionArtId,
  versionsOf,
  type ArtId,
} from '../../src/game/art'
import { CLOUDLING_HEIGHT, GENUS_OF, spriteIdOf } from '../../src/game/layout'
import { LEVELS, populationAt, REGION_CODES } from '../../src/levels'

const ids = Object.keys(ART) as ArtId[]
const drawn = ids.filter((id) => ART[id].status !== 'planned')
const planned = ids.filter((id) => ART[id].status === 'planned')

/** Every source file of the game and its interface, as text. */
const sources = ['src/game', 'src/ui']
  .flatMap((dir) => readdirSync(dir).map((name) => join(dir, name)))
  .filter((path) => path.endsWith('.ts'))
  .map((path) => readFileSync(path, 'utf8'))
  .join('\n')
/** The stylesheet, where interface art is a custom property: `--art-ui-narrator-idle`. */
const stylesheet = readFileSync('src/ui/styles.css', 'utf8')
const askedFor = (id: string) =>
  sources.includes(`'${id}'`) || stylesheet.includes(`--art-${id.replaceAll('.', '-')}`)

/** Every kite there is (ADR 0067): `kite.<design>.flying`. */
const KITES = ids.flatMap((id) => /^kite\.(.+)\.flying$/.exec(id)?.[1] ?? [])
const MOODS = {
  friendly: ['idle', 'cheer', 'droop'],
  hostile: ['idle', 'stamp', 'snicker'],
  // The operator (Level 9): answered or turned away, like a friendly Cloudling.
  operator: ['idle', 'cheer', 'droop'],
  // Level 12's anonymous Cloudling, Akane, with her hood down, booking like anyone.
  'hood-down': ['idle', 'cheer', 'droop'],
}
/** The pictures a side's moods are drawn with: a stamp has two, its foot up and down again. */
const POSES = { ...MOODS, hostile: [...MOODS.hostile, 'stand'] }
/**
 * The looks of the Cloudlings who fly kites, and so speak (ADR 0057, 0060), with the side
 * whose moods each shows: a kite's own look, and any it takes on later in its level, with
 * the side it is on by then (Akane: hooded on a red kite, then her hood down on a green).
 */
const SPEAKERS = new Map<string, keyof typeof MOODS>()
for (const level of LEVELS) {
  for (const kite of level.population) {
    if (kite.look) SPEAKERS.set(kite.look, kite.kind)
    let side = kite.kind
    for (const turn of kite.then ?? []) {
      side = turn.kind ?? side
      if (turn.look) SPEAKERS.set(turn.look, side)
    }
  }
}
/**
 * Every look a level gives a Cloudling (ADR 0057): the speakers', and the anonymous
 * Cloudlings of a level's crowd, who fly green kites but say nothing, in every colour
 * their garment comes in (ADR 0066).
 */
const LOOKS = new Map<string, keyof typeof MOODS>(SPEAKERS)
const paintedAs = new Map<string, string>()
for (const level of LEVELS)
  for (const look of level.crowdLooks ?? [])
    for (const version of versionsOf(look)) {
      LOOKS.set(version, 'friendly')
      paintedAs.set(version, look)
    }
/** A look's pictures: `cloudling.<look>.<mood>`, not a side's own or a costume overlay. */
const castIds = ids.filter((id) => {
  const look = /^cloudling\.([^.]+)\./.exec(id)?.[1]
  return look !== undefined && !(look in MOODS) && look !== 'costume'
})

/** The ids the code builds from game state rather than writing out. */
const built = new Set<string>([
  ...Object.keys(GENUS_OF).map((kind) => spriteIdOf(kind as keyof typeof GENUS_OF)),
  ...REGION_CODES.flatMap((region) =>
    (['skyline', 'ground', 'costume'] as const).map((part) => regionArtId(region, part) ?? ''),
  ),
  // A level's painted backdrops at dusk and at night (Level 12), where a region has them.
  ...REGION_CODES.flatMap((region) =>
    (['dusk', 'night'] as const).map((part) => regionArtId(region, part) ?? ''),
  ),
  // The city cut out of its painting, to stand in front of the clouds (ADR 0062).
  ...REGION_CODES.flatMap((region) =>
    (['front', 'night-front'] as const).map((part) => regionArtId(region, part) ?? ''),
  ),
  ...Object.entries(POSES).flatMap(([side, poses]) =>
    poses.map((pose) => cloudlingArtId(side as keyof typeof POSES, pose)),
  ),
  // Everyone's kite (kites.ts), as it flies and once it has been cut down.
  ...KITES.flatMap((kite) => (['flying', 'crumpled'] as const).map((s) => kiteArtId(kite, s))),
  // The cast's pictures, asked for by the looks the levels give their Cloudlings, and
  // their faces in their speech bubbles (ADR 0059): theirs, the hooded Cloudling's,
  // Thiago's.
  ...[...LOOKS].flatMap(([look, side]) =>
    POSES[side].map((pose) => cloudlingArtId(side, pose, look)),
  ),
  ...[...SPEAKERS].flatMap(([look, side]) =>
    MOODS[side].map((mood) => faceArtId(side, mood, look) ?? ''),
  ),
  ...(['hostile', 'operator'] as const).flatMap((side) =>
    MOODS[side].map((mood) => faceArtId(side, mood) ?? ''),
  ),
])

/** A WebP picture's width and height, read from its header (lossy, lossless or extended). */
function webpSize(data: Buffer): { width: number; height: number } {
  const chunk = data.toString('ascii', 12, 16)
  if (chunk === 'VP8X')
    return { width: data.readUIntLE(24, 3) + 1, height: data.readUIntLE(27, 3) + 1 }
  if (chunk === 'VP8L') {
    const bits = data.readUInt32LE(21)
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }
  }
  return { width: data.readUInt16LE(26) & 0x3fff, height: data.readUInt16LE(28) & 0x3fff }
}

describe('the manifest covers everything the game draws', () => {
  it('has a picture entry for every kind of cloud, drawn, not planned', () => {
    for (const kind of Object.keys(GENUS_OF)) {
      const id = spriteIdOf(kind as keyof typeof GENUS_OF)
      expect(isArtId(id)).toBe(true)
      expect(ART[id].status).toBeUndefined()
    }
  })

  it('has a skyline, its cut-out, a ground strip and a costume overlay for every region', () => {
    for (const region of REGION_CODES)
      for (const part of ['skyline', 'front', 'ground', 'costume'] as const)
        expect(regionArtId(region, part)).not.toBeNull()
  })

  it('has a Cloudling for every mood the game shows, and a kite for every state', () => {
    for (const [side, moods] of Object.entries(MOODS))
      for (const mood of moods) expect(isArtId(`cloudling.${side}.${mood}`)).toBe(true)
    // A kite caught in a ribbon or a net is its flying picture with that drawn over it; only
    // an attacker's has a picture of its own for having been cut down.
    expect(KITES.length).toBeGreaterThan(20)
    for (const kite of KITES)
      for (const state of ['flying', 'tangled', 'netted', 'crumpled'] as const) {
        const id = kiteArtId(kite, state)
        expect(isArtId(id), id).toBe(true)
        expect(ART[id].file, id).toBe(
          `kite-${kite}-${id.endsWith('.crumpled') ? 'crumpled' : 'flying'}.webp`,
        )
      }
    // A Cloudling with a hand to hold the string: every side's, and everyone in the cast.
    for (const id of ids.filter((candidate) =>
      /^cloudling\.(friendly|hostile|operator|hood-down)\./.test(candidate),
    ))
      expect(ART[id].points?.hand).toBeDefined()
    for (const id of castIds) expect(ART[id].points?.hand, id).toBeDefined()
  })

  it('has the weather station in parts, so its hand can turn and its bell swing', () => {
    for (const part of ['body', 'anemometer', 'dial', 'needle', 'bell'])
      expect(isArtId(`station.${part}`)).toBe(true)
  })
})

// Simon's character sheets (22 December 2026, ADR 0057): each Cloudling of Levels 1–9 in
// three poses, cut apart, each pose its own picture in its own box.
describe('the cast: Cloudlings with pictures of their own', () => {
  it('gives every look a level uses a picture for each mood its side shows', () => {
    expect(LOOKS.size).toBeGreaterThan(0)
    for (const [look, side] of LOOKS)
      for (const mood of MOODS[side]) {
        const id = `cloudling.${look}.${mood}`
        expect(isArtId(id), id).toBe(true)
        expect(ART[id as ArtId].file, id).toMatch(/^cloudling-.+\.webp$/)
      }
  })

  // Simon, 23 December 2026: "there are three hackers on level 7 ... we need to make sure
  // there is variety for every clickable cloudling" (ADR 0060).
  it('never has two of the same person to click on in a level', () => {
    for (const level of LEVELS)
      for (const [step, { id }] of level.narration.entries()) {
        const people = populationAt(level, step).map((kite) => kite.look ?? kite.kind)
        expect({ level: level.id, step: id, twice: people.length - new Set(people).size }).toEqual({
          level: level.id,
          step: id,
          twice: 0,
        })
      }
  })

  it('paints no one no level puts on the ground', () => {
    for (const id of castIds) expect(LOOKS.has(id.split('.')[1]!), id).toBe(true)
  })

  it('gives the red kites the hooded Cloudling and the operator Thiago', () => {
    for (const mood of MOODS.hostile)
      expect(ART[`cloudling.hostile.${mood}` as ArtId].file).toBe(`cloudling-hooded-${mood}.webp`)
    for (const mood of MOODS.operator)
      expect(ART[`cloudling.operator.${mood}` as ArtId].file).toBe(`cloudling-thiago-${mood}.webp`)
  })

  // A cheer painted in mid-air is bounced in code; Simon: "Jonas doesn't jump in the air,
  // and neither does the male anonymous visitor. They just gesture success with arms up."
  // Gabriel kneels to celebrate, his football beside him. Simon, 23 December 2026: "A
  // couple are standing instead of jumping in celebration": the sheets of that day show
  // Akane, Kaito, Sora, both grandmothers, the teenage girl at the book fair, its tall man
  // and Tokyo's young woman (a high kick) with their feet on the ground (ADR 0060).
  it('bounces a cheer painted in mid-air, and no one who cheers with a foot on the ground', () => {
    const grounded = [
      'jonas',
      'visitor-man',
      'gabriel',
      'akane',
      'kaito',
      'sora',
      'visitor-grandmother',
      'tokyo-grandmother',
      'visitor-teen',
      'visitor-tall-man',
      'tokyo-woman',
    ]
    for (const id of [...castIds, 'cloudling.operator.cheer' as ArtId].filter((candidate) =>
      candidate.endsWith('.cheer'),
    )) {
      const look = id.split('.')[1]!
      expect({ id, bounce: ART[id].bounce === true }).toEqual({
        id,
        bounce: !grounded.includes(paintedAs.get(look) ?? look),
      })
    }
    for (const id of ids.filter((candidate) => !candidate.endsWith('.cheer')))
      expect(ART[id].bounce, id).toBeUndefined()
  })

  it('stores each pose at twice its box, the feet on its anchor', () => {
    const posed = [...castIds, ...ids.filter((id) => /^cloudling\.(hostile|operator)\./.test(id))]
    for (const id of posed) {
      const entry = ART[id]
      expect(webpSize(readFileSync(join('public/art', entry.file!))), id).toEqual({
        width: entry.width * 2,
        height: entry.height * 2,
      })
      // The anchor at the figure's lowest point, its feet (Gabriel lying down: his hand
      // and the ball), at the foot of the picture but for a margin.
      expect(entry.anchor[1], id).toBeGreaterThan(0.95)
    }
  })

  // Simon, 23 December 2026: 72 pixels tall, and in the crowd "some are as much as 80
  // pixels (tall men) and some only 58 pixels (short women or children)" (ADR 0058).
  it('stands the cast at the Cloudlings’ height, and the crowds’ faces from 58 to 80', () => {
    const crowds = new Set(paintedAs.keys())
    // A standing picture is the figure and a pixel of margin above and below it.
    const stands = (look: string) => ART[`cloudling.${look}.idle` as ArtId].height - 2
    for (const [look] of LOOKS) {
      if (!crowds.has(look)) expect({ look, stands: stands(look) }).toEqual({ look, stands: 72 })
      else {
        expect(stands(look), look).toBeGreaterThanOrEqual(58)
        expect(stands(look), look).toBeLessThanOrEqual(80)
      }
    }
    for (const side of ['hostile', 'operator']) expect(stands(side), side).toBe(CLOUDLING_HEIGHT)
    // The placeholder and its costume overlays, until their pictures come, at the same height.
    for (const id of ids.filter((candidate) =>
      /^cloudling\.(friendly|hood-down|costume)\./.test(candidate),
    ))
      expect(ART[id].height, id).toBe(CLOUDLING_HEIGHT)
  })

  // Simon, 23 December 2026: "a larger speech bubble with their face inside the bubble
  // next to their words. The face should be 100 pixels tall and changes according to
  // their posture" (ADR 0059). Only those who fly kites speak: a crowd's anonymous
  // Cloudlings say nothing, so have no faces to load (ADR 0060).
  it('gives everyone who speaks a face for each mood, 100 pixels tall', () => {
    const faces = [
      ...[...SPEAKERS].flatMap(([look, side]) => MOODS[side].map((mood) => `face.${look}.${mood}`)),
      ...MOODS.hostile.map((mood) => `face.hostile.${mood}`),
      ...MOODS.operator.map((mood) => `face.operator.${mood}`),
    ]
    for (const id of faces) {
      expect(isArtId(id), id).toBe(true)
      const entry = ART[id as ArtId]
      expect({ id, height: entry.height }).toEqual({ id, height: 100 })
      expect(webpSize(readFileSync(join('public/art', entry.file!))), id).toEqual({
        width: entry.width * 2,
        height: entry.height * 2,
      })
    }
    // Only those: no face for anyone without pictures, or who never speaks.
    expect(ids.filter((id) => id.startsWith('face.')).sort()).toEqual([...new Set(faces)].sort())
  })

  it('finds a face as it finds a picture, and none for a Cloudling with no portrait yet', () => {
    expect(faceArtId('friendly', 'droop', 'hannah')).toBe('face.hannah.droop')
    expect(faceArtId('friendly', 'stamp', 'hannah')).toBe('face.hannah.idle')
    expect(faceArtId('hostile', 'snicker')).toBe('face.hostile.snicker')
    expect(faceArtId('operator', 'cheer')).toBe('face.operator.cheer')
    // Akane: her hooded face for every mood on a red kite, her own once her hood is down.
    expect(faceArtId('hostile', 'stamp', 'akane-hooded')).toBe('face.akane-hooded.stamp')
    expect(faceArtId('hood-down', 'cheer', 'akane')).toBe('face.akane.cheer')
    // The shared friendly Cloudling, the hood-down side without a look, a crowd's: none.
    expect(faceArtId('friendly', 'idle')).toBeNull()
    expect(faceArtId('hood-down', 'cheer')).toBeNull()
    expect(faceArtId('friendly', 'idle', 'tokyo-girl')).toBeNull()
  })

  it('finds a look’s own pictures, its idle one for a mood it has none for, else its side’s', () => {
    expect(cloudlingArtId('friendly', 'cheer', 'lena')).toBe('cloudling.lena.cheer')
    expect(cloudlingArtId('friendly', 'stamp', 'lena')).toBe('cloudling.lena.idle')
    expect(cloudlingArtId('friendly', 'cheer', 'nobody-yet')).toBe('cloudling.friendly.cheer')
    expect(cloudlingArtId('operator', 'droop')).toBe('cloudling.operator.droop')
  })
})

describe('every drawn entry is asked for by the code', () => {
  it('finds each drawn id built from game state or written in the drawing code', () => {
    for (const id of drawn) {
      const asked = built.has(id) || askedFor(id)
      expect({ id, asked }).toEqual({ id, asked: true })
    }
  })

  it('draws nothing marked planned: an entry is planned until its hook exists', () => {
    for (const id of planned) expect(askedFor(id)).toBe(false)
  })
})

describe('every entry is complete', () => {
  it('has a size, an anchor inside the picture, a group, a priority and a description', () => {
    for (const id of ids) {
      const entry = ART[id]
      expect(entry.width).toBeGreaterThan(0)
      expect(entry.height).toBeGreaterThan(0)
      for (const fraction of entry.anchor) {
        expect(fraction).toBeGreaterThanOrEqual(0)
        expect(fraction).toBeLessThanOrEqual(1)
      }
      expect(entry.group.length).toBeGreaterThan(0)
      expect([1, 2, 3]).toContain(entry.priority)
      expect(entry.description.length).toBeGreaterThan(20)
    }
  })

  it('names only pictures that are really in public/art/', () => {
    for (const id of ids)
      for (const file of [ART[id].file, ART[id].highlight, ART[id].emblem])
        if (file) expect(existsSync(join('public/art', file))).toBe(true)
  })

  // An emblem is drawn over its cloud's picture in the same box (ADR 0052): it only lines up
  // if it was cut from that picture at the same size.
  it('gives an emblem only to a cloud with a picture, the same size as the picture', () => {
    for (const id of ids) {
      const { file, emblem } = ART[id]
      if (!emblem) continue
      expect(id.startsWith('cloud.'), id).toBe(true)
      expect(typeof file, id).toBe('string')
      const size = (name: string) => webpSize(readFileSync(join('public/art', name)))
      expect(size(emblem), id).toEqual(size(file!))
    }
  })

  it('keeps docs/ASSET_LIST.md in step with the manifest (npm run assets:list)', () => {
    expect(readFileSync('docs/ASSET_LIST.md', 'utf8')).toBe(renderAssetList(manifest))
  })
})

describe('drawing from a strip of frames', () => {
  it('shows the frame for the time, looping, and the first for a single picture', () => {
    expect(frameIndex({}, 5000)).toBe(0)
    expect(frameIndex({ frames: 4, fps: 8 }, 0)).toBe(0)
    expect(frameIndex({ frames: 4, fps: 8 }, 125)).toBe(1)
    expect(frameIndex({ frames: 4, fps: 8 }, 499)).toBe(3)
    expect(frameIndex({ frames: 4, fps: 8 }, 500)).toBe(0)
    expect(frameIndex({ frames: 4, fps: 8 }, -100)).toBe(0)
  })

  it('places a named point, such as a Cloudling’s hand, from its fractions and the anchor', () => {
    const id: ArtId = 'cloudling.friendly.idle'
    const entry = ART[id]
    const hand = artPoint(id, 'hand', { x: 100, y: 200 })!
    expect(hand.x).toBeCloseTo(100 + (entry.points!.hand![0] - entry.anchor[0]) * entry.width, 6)
    expect(hand.y).toBeCloseTo(200 + (entry.points!.hand![1] - entry.anchor[1]) * entry.height, 6)
    expect(artPoint(id, 'nose', { x: 0, y: 0 })).toBeNull()
  })

  it('falls back to a picture that exists for a mood or state with none of its own', () => {
    expect(cloudlingArtId('hostile', 'cheer')).toBe('cloudling.hostile.idle')
    expect(kiteArtId('friendly', 'spinning')).toBe('kite.friendly.flying')
  })
})

describe('interface pictures reach the stylesheet (the start screen)', () => {
  // A picture named for a `ui.` entry is offered to the stylesheet as --art-<id> and the
  // page gets has-art-<id>. Its address is resolved against the page: a relative url() in
  // a custom property is resolved where the stylesheet uses it, and the built stylesheet
  // sits in assets/, which asked for assets/art/… (found trying the start screen's art,
  // 3 December 2026).
  it('gives the stylesheet the picture’s address from the page, and marks the page', async () => {
    const properties: Record<string, string> = {}
    const classes: string[] = []
    const globals = globalThis as Record<string, unknown>
    const saved = { Image: globals.Image, document: globals.document }
    class FakeImage {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_value: string) {
        queueMicrotask(() => this.onload?.())
      }
    }
    globals.Image = FakeImage
    globals.document = {
      baseURI: 'https://example.org/cloudlings/',
      documentElement: {
        style: { setProperty: (name: string, value: string) => (properties[name] = value) },
        classList: { add: (name: string) => classes.push(name) },
      },
    }
    const entry = ART['ui.start-key-art']
    const before = entry.file
    entry.file = 'start-key-art.webp'
    try {
      await new Promise<void>((resolve) => loadArt(resolve))
    } finally {
      entry.file = before
      globals.Image = saved.Image
      globals.document = saved.document
    }
    expect(properties['--art-ui-start-key-art']).toBe(
      'url("https://example.org/cloudlings/art/start-key-art.webp")',
    )
    expect(classes).toContain('has-art-ui-start-key-art')
  })

  it('shows Simon’s key art on the start screen, with the title painted in', () => {
    // One picture with the title and the credit (4 December 2026): no separate logo, and
    // the page's heading stays for screen readers, unseen.
    expect(stylesheet).toContain('var(--art-ui-start-key-art, none)')
    expect(stylesheet).toContain('.start-overlay.with-key-art .title-logo')
    expect(ART['ui.start-key-art'].file).toBe('start-key-art.webp')
    expect(ART['ui.start-key-art'].status).toBeUndefined()
    expect(isArtId('ui.title-logo')).toBe(false)
  })
})
