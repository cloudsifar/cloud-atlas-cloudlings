// A crowd of different people (ADR 0066). Simon, 24 December 2026: "wondering if you could
// alter one thing in each one to multiply the number of unique people in the crowd. For
// instance, tall German man could have a blue scarf, a green scarf, a yellow scarf and his
// default scarf. The Man with the flat cap and mustache could have a red coat in addition to
// his navy coat. The portly bald man could have different coloured jumpers (he appears 5
// times in the crowd). The older lady could have different coloured coats."

import { describe, expect, it } from 'vitest'
import { ART, isArtId, loadArt, artPicture, versionsOf, type ArtId } from '../../src/game/art'
import { dealLooks } from '../../src/game/crowdLooks'
import { crowdRunDuration, crowdSpots } from '../../src/game/crowdPlayback'
import { PLAIN_KITES } from '../../src/game/kites'
import { facesLeft } from '../../src/game/layout'
import { createStore, type Store } from '../../src/game/store'
import { inCrowd, LEVELS, type Level } from '../../src/levels'
import { openSky, picturesIn, withBrowser, withPictures } from './skyRecorder'

const CROWDED = LEVELS.filter((level) => level.crowdLooks)
/** A look's painting, whatever colour it is in: `visitor-man` for `visitor-man-green`. */
const paintedAs = new Map(
  CROWDED.flatMap((level) => level.crowdLooks!).flatMap((look) =>
    versionsOf(look).map((version) => [version, look] as const),
  ),
)

const crowdOf = (store: Store) =>
  Math.max(0, ...(store.getState().lastRun?.crowd?.ticks ?? []).map((tick) => tick.demand))

/**
 * A level's story played with everything built, to the end or, given one, to the flight
 * whose crowd is `until` strong, left in the air.
 */
function play(level: Level, until?: number): { store: Store; peak: number } {
  const store = createStore(level)
  store.applyEdit(() => structuredClone(level.referenceSolution))
  let peak = 0
  for (let turn = 0; turn < 60; turn++) {
    const { narrationIndex } = store.getState()
    store.acknowledgeNarration()
    if (store.getState().narrationIndex > narrationIndex) continue
    store.startRun()
    peak = Math.max(peak, crowdOf(store))
    if (peak === until || narrationIndex === level.narration.length - 1) break
    store.finishRun()
  }
  return { store, peak }
}
/** How many are in each level's crowd at its fullest. */
const PEAK = new Map(CROWDED.map((level) => [level, play(level).peak]))

/**
 * Who stands where when a level's crowd is `size` strong. Those apart from it (Level 12's
 * attackers) have places of their own, and leave it one fewer each.
 */
function castOf(level: Level, size: number) {
  const { population } = level
  const joins = population.map((kite) => inCrowd(kite, level.crowd!))
  const spots = crowdSpots(population, size)
    .filter((_, place) => joins[place] ?? true)
    .slice(0, size)
  const regulars = population.filter((_, place) => joins[place]).map((kite) => kite.look)
  return { spots, looks: dealLooks(level.crowdLooks!, regulars, spots) }
}

describe('the colours of a crowd’s clothes', () => {
  it('are the ones Simon asked for, and more', () => {
    expect(versionsOf('visitor-tall-man').slice(0, 4)).toEqual([
      'visitor-tall-man',
      'visitor-tall-man-blue',
      'visitor-tall-man-green',
      'visitor-tall-man-yellow',
    ])
    expect(versionsOf('visitor-flat-cap')).toContain('visitor-flat-cap-red')
    // He appears five times, the older lady too.
    expect(versionsOf('visitor-man').length).toBe(5)
    expect(versionsOf('visitor-woman').length).toBe(5)
    // Nobody with a name is dyed.
    expect(versionsOf('hannah')).toEqual(['hannah'])
  })

  it('change nothing else: the same size, anchor, hand and bounce in every pose', () => {
    for (const [version, look] of paintedAs) {
      if (version === look) continue
      for (const pose of ['idle', 'cheer', 'droop']) {
        const id = `cloudling.${version}.${pose}`
        expect(isArtId(id), id).toBe(true)
        const { file, plain, ...rest } = ART[id as ArtId]
        const { file: from, colours, ...painted } = ART[`cloudling.${look}.${pose}` as ArtId]
        expect(rest).toEqual(painted)
        expect(plain).toBe(from)
        expect(file).toBe(`cloudling-${version}-${pose}.webp`)
        expect(colours!.length).toBeGreaterThan(0)
      }
    }
  })

  // Six at a time, with over 450 to fetch: the painting used to be the 260th.
  it('wait behind the start screen’s painting, and the rest of the interface', () => {
    const asked: string[] = []
    withBrowser(() => {
      class Picture {
        set src(address: string) {
          asked.push(address.replace('art/', ''))
        }
      }
      const globals = globalThis as Record<string, unknown>
      globals.Image = Picture
      try {
        loadArt()
      } finally {
        delete globals.Image
      }
    })
    const shown = (Object.keys(ART) as ArtId[]).filter((id) => id.startsWith('ui.'))
    const files = new Set(shown.flatMap((id) => ART[id].file ?? []))
    expect(files.size).toBeGreaterThanOrEqual(5)
    expect(asked[0]).toBe(ART['ui.start-key-art'].file)
    expect(new Set(asked.slice(0, files.size))).toEqual(files)
    expect(new Set(asked).size).toBe(asked.length)
  })

  it('load last, and show the picture they were dyed from until they have', () => {
    const asked: string[] = []
    const waiting: (() => void)[] = []
    withBrowser(() => {
      class SlowPicture {
        onload: () => void = () => undefined
        set src(address: string) {
          asked.push(address)
          if (address.includes('visitor-man-green')) waiting.push(() => this.onload())
          else this.onload()
        }
      }
      const globals = globalThis as Record<string, unknown>
      globals.Image = SlowPicture
      try {
        loadArt()
        const plain = artPicture('cloudling.visitor-man.idle')
        const green = 'cloudling.visitor-man-green.idle' as ArtId
        expect(plain).not.toBeNull()
        expect(artPicture(green)).toBe(plain)
        for (const arrive of waiting) arrive()
        expect(artPicture(green)).not.toBe(plain)
      } finally {
        delete globals.Image
      }
    })
    // The crowd's clothes, three poses each; and the plain kites' other shades (ADR 0067).
    const dyed = [
      ...[...paintedAs]
        .filter(([version, look]) => version !== look)
        .flatMap(([version]) =>
          ['idle', 'cheer', 'droop'].map((pose) => `art/cloudling-${version}-${pose}.webp`),
        ),
      ...PLAIN_KITES.flatMap((kite) =>
        versionsOf(kite, 'kite')
          .filter((version) => version !== kite)
          .map((version) => `art/kite-${version}-flying.webp`),
      ),
    ]
    expect(new Set(asked.slice(-dyed.length))).toEqual(new Set(dyed))
  })
})

describe('who stands in a crowd', () => {
  it('is only named Cloudlings at the Skyway, on the grass from the start', () => {
    // Simon, 31 December 2026: "appear out of nowhere at step 4 when you fly kites. It might
    // be better if they were there from the start, as visitor A and visitor B."
    const level = LEVELS.find((each) => each.slug === 'skyway')!
    const { peak } = play(level)
    const crowd = level.population.filter((kite) => inCrowd(kite, level.crowd!))
    expect(crowd.map((kite) => kite.look)).toEqual([
      'lena',
      'felix',
      'visitor-flat-cap',
      'visitor-man',
    ])
    expect(peak).toBe(crowd.length)
    expect(level.crowdLooks).toBeUndefined()
  })

  it('is forty people, eight or thirty-six at the most, elsewhere', () => {
    expect(CROWDED.map((level) => [level.id, PEAK.get(level)])).toEqual([
      [5, 40],
      [6, 8],
      [12, 36],
    ])
  })

  for (const level of CROWDED)
    it(`is nobody twice, on Level ${level.id} at its fullest, the same faces well apart`, () =>
      withPictures((frames) => {
        const peak = PEAK.get(level)!
        const { store } = play(level, peak)
        const sky = openSky(store, frames)
        sky.draw(1000)
        sky.view.play()
        const crowd = store.getState().lastRun!.crowd!
        let most = 0
        const step = Math.max(700, crowdRunDuration(crowd) / 40)
        for (let time = 1100; time < 1000 + crowdRunDuration(crowd); time += step) {
          const drawn = picturesIn(sky.draw(time), 'cloudling.').filter(({ id }) =>
            paintedAs.has(id.split('.')[1]!),
          )
          const looks = drawn.map(({ id }) => id.split('.')[1]!)
          expect(new Set(looks).size).toBe(looks.length)
          most = Math.max(most, looks.length)
        }
        // All of them were there at once: 38 on Level 5, and 33 on Level 12.
        const { spots, looks } = castOf(level, peak)
        expect(most).toBe(looks.filter((look) => paintedAs.has(look ?? '')).length)
        // The same face, in another colour, is a hundred pixels off at the least.
        looks.forEach((look, member) => {
          looks.forEach((other, double) => {
            if (double <= member || !paintedAs.has(look ?? '')) return
            if (paintedAs.get(look!) !== paintedAs.get(other ?? '')) return
            const [a, b] = [spots[member]!, spots[double]!]
            expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(100)
          })
        })
      }))

  it('is, somewhere, everybody painted: no picture is loaded for nothing', () => {
    const met = new Set(CROWDED.flatMap((level) => castOf(level, PEAK.get(level)!).looks))
    for (const version of paintedAs.keys()) expect(met.has(version), version).toBe(true)
  })

  it('stays the same as more arrive', () => {
    for (const level of CROWDED) {
      const full = castOf(level, 40)
      for (const size of [16, 24, 32]) {
        const { spots, looks } = castOf(level, size)
        expect(looks.length).toBeGreaterThanOrEqual(size)
        expect(spots).toEqual(full.spots.slice(0, looks.length))
        expect(looks).toEqual(full.looks.slice(0, looks.length))
      }
    }
  })

  it('leaves the regulars as they are, and counts them', () => {
    const level = LEVELS.find((each) => each.slug === 'crowd-day')!
    const { looks } = castOf(level, 40)
    expect(looks.slice(0, 4)).toEqual(['hannah', 'jonas', 'visitor-woman', 'visitor-man'])
    // So the next like either of them is in another colour.
    expect(looks.slice(4)).not.toContain('visitor-woman')
    expect(looks.slice(4)).not.toContain('visitor-man')
    expect(looks.slice(4)).toContain('visitor-man-green')
  })

  it('keeps the man with Frankfurt Today on the left, whatever his coat', () => {
    for (const level of CROWDED)
      for (const size of [4, 8, 20, 40]) {
        const { spots, looks } = castOf(level, size)
        looks.forEach((look, member) => {
          if (look?.startsWith('visitor-flat-cap')) expect(facesLeft(spots[member]!.x)).toBe(false)
        })
      }
  })

  it('goes round the colours again if ever there are more people than colours', () => {
    const spots = Array.from({ length: 7 }, (_, index) => ({ x: 100 + index * 30, y: 612 }))
    expect(dealLooks(['visitor-man'], [], spots)).toEqual([
      ...versionsOf('visitor-man'),
      'visitor-man',
      'visitor-man-green',
    ])
    expect(dealLooks([], ['hannah'], spots.slice(0, 2))).toEqual(['hannah', undefined])
  })
})
