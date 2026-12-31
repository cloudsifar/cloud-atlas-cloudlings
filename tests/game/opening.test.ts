// The opening (ADR 0077): Professor Oktas in his office and at the airfield, and the flight to
// Level 1. Simon, 31 December 2026: "it plays every time the player presses start and can be
// skipped by pressing a skip button in the bottom right of the screen". How it looks was checked in
// the browser; what is said, shown and lit is checked here.

import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ART } from '../../src/game/art'
import { STAGE } from '../../src/game/layout'
import {
  cameraView,
  CITY_SCREENS,
  CLOCK_AFTER,
  CLOCK_BEFORE,
  CLOCK_FACE,
  atTheDesk,
  clockHands,
  DESK_SCREENS,
  DESK_Y,
  FACING,
  JET_BOX,
  musings,
  ontoGlass,
  OPENING,
  OPENING_PLACES,
  OPENING_POSES,
  RACK_SCREENS,
  TURNING,
  WIDE,
} from '../../src/game/opening'
import { HOME, nameOf, placeOf, pointOnRoute, routeBetween } from '../../src/game/segue'
import { forgetTours, hasProgress, rememberTour, resetProgress } from '../../src/game/storage'
import { FACT_CARDS, LEVELS, REGION_NAMES } from '../../src/levels'

const said = OPENING.map((stop) => stop.says).join(' ')

describe('the opening', () => {
  it('goes from his desk to the airfield, by way of his guide and his server rack', () => {
    const places = OPENING.map((stop) => stop.shot)
    expect(places.filter((place, index) => place !== places[index - 1])).toEqual([
      'office',
      'desk',
      // Out again to all four of his screens, and back.
      'office',
      'desk',
      'guide',
      'rack',
      'airfield',
    ])
    expect(OPENING.find((stop) => stop.shot === 'guide')!.pose).toBeNull()
  })

  it('moves him with every click, and has him say something new', () => {
    // "The player clicks and he moves, with new text underneath him."
    // With no picture laid over it, he is as he is in the painting of the place.
    const seen = OPENING.map(({ pose, shot }) => pose ?? OPENING_PLACES[shot])
    expect(new Set(seen).size).toBe(OPENING.length)
    expect(new Set(OPENING.map((stop) => stop.says)).size).toBe(OPENING.length)
    const poses = OPENING.flatMap((stop) => (stop.pose ? [stop.pose] : []))
    expect(OPENING_POSES.map(({ id }) => id).sort()).toEqual([...poses, TURNING].sort())
    expect(OPENING_POSES.filter(({ shot }) => shot === 'office').map(({ id }) => id)).toEqual([
      TURNING,
      FACING,
      'ui.opening.oktas-showing',
    ])
  })

  it('has him turn to us before he greets us, and only then goes in to his desk', () => {
    // "we click next, he rotates 180 degrees, then welcomes us with 'there you are!' We come in
    // closer with 'splendid...' and stay there until the hands weighing bit, then zoom out a little"
    expect(OPENING.map((stop) => stop.turns ?? false).indexOf(true)).toBe(1)
    expect(OPENING.filter((stop) => stop.turns)).toHaveLength(1)
    expect(OPENING.slice(0, 7).map(({ shot, says }) => [shot, says.split(/[ ,.]/)[0]])).toEqual([
      ['office', 'Come'],
      ['office', 'There'],
      ['desk', 'Splendid'],
      ['desk', 'But'],
      ['desk', 'So'],
      ['office', 'It'],
      ['desk', 'Now'],
    ])
    expect(OPENING[1]!.camera).toEqual(OPENING[0]!.camera)
  })

  it('offers to help the player prepare, and promises no more than that', () => {
    // Simon: "I think he should say 'help to prepare you' and not 'prepare you'. Playing the
    // game is not sufficient." And no formal enrolment.
    expect(said).toContain('So you want to become a Cloud Practitioner, eh?')
    expect(said).toContain('help to prepare you')
    expect(said).not.toMatch(/enrol|certif|guarantee|pass the exam/i)
    // What he thinks the game is good at teaching: "It works doesn't mean it's optimised".
    expect(said).toMatch(/"It works" doesn't mean it's finished/)
  })

  it('names the four Regions in the order they are played, each on a screen of its own', () => {
    const journey = [...new Set(LEVELS.map((level) => level.region))]
    expect(CITY_SCREENS.map(({ region }) => region)).toEqual(journey)
    const stop = OPENING.find((each) => each.cities)!
    // 'He should talk about "North Virginia" instead of "N. Virginia". In speech it's more natural.'
    expect(said).not.toContain('N. Virginia')
    const spoken = (region: (typeof journey)[number]) =>
      REGION_NAMES[region].replace('N. ', 'North ')
    const named = journey.map((region) => stop.says.indexOf(spoken(region)))
    expect(Math.min(...named)).toBeGreaterThan(-1)
    expect([...named].sort((a, b) => a - b)).toEqual(named)
    // The camera has all four in view when he shows them, above his desk and his words.
    const { x, y, zoom } = cameraView(stop.camera)
    for (const corner of CITY_SCREENS.flatMap(({ glass }) => glass)) {
      expect(corner.x * zoom + x).toBeGreaterThan(0)
      expect(corner.x * zoom + x).toBeLessThan(STAGE.width)
      expect(corner.y * zoom + y).toBeGreaterThan(0)
      expect(corner.y).toBeLessThan(DESK_Y.office)
    }
  })

  it('lays each picture on the glass of its screen, corner to corner', () => {
    for (const { glass } of [...CITY_SCREENS, ...DESK_SCREENS, ...RACK_SCREENS]) {
      const matrix = ontoGlass(glass, 160, 100)
      const lands = (x: number, y: number) => {
        // As CSS reads a matrix3d: column by column.
        const row = (at: number) => matrix[at]! * x + matrix[at + 4]! * y + matrix[at + 12]!
        return { x: row(0) / row(3), y: row(1) / row(3) }
      }
      const corners = [lands(0, 0), lands(160, 0), lands(160, 100), lands(0, 100)]
      corners.forEach((corner, index) => {
        expect(corner.x).toBeCloseTo(glass[index]!.x, 6)
        expect(corner.y).toBeCloseTo(glass[index]!.y, 6)
      })
    }
  })

  it('goes in from the office to just what the close-up at his desk is a painting of', () => {
    // "we essentially see him at his desk and a couple of screens (the top row should be out of
    // sight during the close up"
    const inView = CITY_SCREENS.map(({ glass }) =>
      glass.every((corner) => {
        const { x, y } = atTheDesk(corner)
        return x > 0 && x < STAGE.width && y > 0 && y < STAGE.height
      }),
    )
    expect(inView).toEqual([false, false, true, true])
    for (const { glass } of CITY_SCREENS.slice(0, 2))
      for (const corner of glass) expect(atTheDesk(corner).y).toBeLessThan(0)
    expect(DESK_SCREENS.map(({ region }) => region)).toEqual(['sa-east-1', 'ap-northeast-1'])
    // By the rack it is the two on the left, as they hang in the office.
    expect(RACK_SCREENS.map(({ region }) => region)).toEqual(['us-east-1', 'sa-east-1'])
  })

  it('has him daydream about services the levels teach, until the clock strikes', () => {
    const dream = OPENING.findIndex((stop) => stop.daydream)
    const { says } = OPENING[dream]!
    for (const [service, card] of [
      ['S3', 's3-bucket'],
      ['Lambda', 'lambda-function'],
      ['CloudFront', 'cloudfront-distribution'],
      ['DynamoDB', 'dynamodb-table'],
      ['Route 53', 'route53-zone'],
      ['EFS', 'efs-file-system'],
    ] as const) {
      expect(says).toContain(service)
      expect(FACT_CARDS[card], card).toBeDefined()
      expect(
        LEVELS.some((level) => level.factCards.includes(card)),
        card,
      ).toBe(true)
    }
    // His words come a few at a time, and lose nothing on the way.
    expect(musings(says)).toHaveLength(7)
    expect(musings(says).join(' ')).toBe(says)
    expect(says).toMatch(/and then there's\.\.\.$/)
    // He interrupts himself.
    expect(OPENING[dream + 1]).toMatchObject({ shot: 'rack', strikes: true })
    expect(OPENING[dream + 1]!.says).toMatch(/^Goodness, is that the time\?/)
  })

  it('has him say "North Virginia" in the levels too', () => {
    const spoken = JSON.stringify(
      LEVELS.map(({ narration, tour, greeting }) => [narration, tour, greeting]),
    )
    expect(spoken).toContain('North Virginia')
    expect(spoken).not.toContain('N. Virginia')
  })

  it('has a clock whose hands run on to ten while he daydreams', () => {
    expect(clockHands({ hours: 3, minutes: 0 })).toEqual({ hour: 90, minute: 3 * 360 })
    expect(clockHands({ hours: 9, minutes: 30 }).hour).toBe(285)
    const before = clockHands(CLOCK_BEFORE)
    const after = clockHands(CLOCK_AFTER)
    expect(after.minute % 360).toBe(0)
    expect(after.hour).toBe(300)
    // Forwards, and more than once round.
    expect(after.minute - before.minute).toBeGreaterThan(360)
    // The clock is in view each time he stands beside it.
    for (const { camera } of OPENING.filter((stop) => stop.shot === 'rack')) {
      const { x, y, zoom } = cameraView(camera)
      for (const corner of CLOCK_FACE) {
        expect(corner.x * zoom + x).toBeGreaterThan(0)
        expect(corner.x * zoom + x).toBeLessThan(STAGE.width)
        expect(corner.y * zoom + y).toBeGreaterThan(0)
      }
    }
  })

  it('never shows the edge of a painting, and keeps the desk above his words', () => {
    const views = OPENING.flatMap(({ shot, from, camera }) =>
      [from, camera].flatMap((view) => (view ? [{ shot, camera: view }] : [])),
    )
    for (const { camera, shot } of [{ camera: WIDE, shot: 'office' }, ...views]) {
      const { x, y, zoom } = cameraView(camera)
      expect(x).toBeLessThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(0)
      expect(x + STAGE.width * zoom).toBeGreaterThanOrEqual(STAGE.width)
      expect(y + STAGE.height * zoom).toBeGreaterThanOrEqual(STAGE.height)
      // His words take the bottom 126 pixels at the most.
      if (shot === 'office' || shot === 'desk')
        expect(DESK_Y[shot] * zoom + y).toBeLessThan(STAGE.height - 126)
    }
  })

  it('fits his words in their panel: two lines', () => {
    // Measured in the browser: 178 letters take two lines of 19 pixels.
    for (const { says } of OPENING) expect(says.length, says).toBeLessThanOrEqual(180)
  })

  it('has a picture for every place, pose and city', () => {
    for (const id of [
      ...Object.values(OPENING_PLACES),
      ...OPENING_POSES.map(({ id }) => id),
      'ui.opening.book' as const,
      ...CITY_SCREENS.map(({ art }) => art),
    ]) {
      expect(ART[id].file, id).not.toBeNull()
      expect(existsSync(`public/art/${ART[id].file}`), id).toBe(true)
    }
    // Each picture of him is drawn in its place's box.
    for (const { id, box } of OPENING_POSES) {
      const { width, height } = box
      expect([ART[id].width, ART[id].height], id).toEqual([width, height])
    }
    // The door shuts and he is at the window: the two jets are drawn in the same box.
    const box = (id: 'ui.opening.jet' | 'ui.opening.jet-open') => [ART[id].width, ART[id].height]
    expect(box('ui.opening.jet')).toEqual(box('ui.opening.jet-open'))
    expect(box('ui.opening.jet')).toEqual([JET_BOX.width, JET_BOX.height])
  })
})

describe('the flight from home', () => {
  it('leaves England and lands in N. Virginia, flying west', () => {
    const route = routeBetween('home', 'us-east-1')
    expect(pointOnRoute(route, 0)).toEqual(placeOf('home'))
    expect(pointOnRoute(route, 1)).toEqual(placeOf('us-east-1'))
    expect(route.end.x).toBeLessThan(route.start.x)
    expect(nameOf('home')).toBe('England')
    expect(nameOf('us-east-1')).toBe('N. Virginia')
    // West of Frankfurt, a little to the north of it, on the painting as on the globe.
    expect(HOME.painted.x).toBeLessThan(669)
    expect(HOME.painted.y).toBeLessThan(237)
  })
})

describe('the start screen', () => {
  it('offers "continue..." only to a player who has been here before', () => {
    resetProgress()
    expect(hasProgress()).toBe(false)
    rememberTour()
    expect(hasProgress()).toBe(true)
    forgetTours()
    expect(hasProgress()).toBe(false)
  })

  it('says along the bottom that the game is independent of AWS, and so does About', () => {
    const screens = readFileSync('src/ui/screens.ts', 'utf8')
    expect(screens).toMatch(/not affiliated with or endorsed by Amazon Web Services/)
    expect(screens.match(/textContent: INDEPENDENT/g)).toHaveLength(2)
  })
})
