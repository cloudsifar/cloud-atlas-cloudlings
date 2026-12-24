// The flight between Regions (Simon, 7 December 2026; ADR 0039): about eight seconds,
// only where "Next level" crosses from one Region to another (Levels 3 to 4, 6 to 7 and
// 9 to 10), along a route that leaves one Region's city and lands at the next.

import { describe, expect, it } from 'vitest'
import { ART } from '../../src/game/art'
import {
  drawFlight,
  FLIGHT_MS,
  flightBetween,
  flightProgress,
  headingOnRoute,
  LANDING_MS,
  PAINTED_PLACES,
  placeOf,
  pointOnRoute,
  project,
  REGION_PLACES,
  routeBetween,
  TAKE_OFF_MS,
} from '../../src/game/segue'
import { LEVELS, REGION_CODES } from '../../src/levels'
import { picturesIn, recordingCanvas, withPictures } from './skyRecorder'

const level = (id: number) => LEVELS.find((candidate) => candidate.id === id)!

describe('when the plane flies', () => {
  it('flies between chapters and nowhere else: 3 to 4, 6 to 7, 9 to 10', () => {
    const flights = LEVELS.slice(1)
      .filter((next, index) => flightBetween(LEVELS[index], next))
      .map((next) => `${next.id - 1} to ${next.id}`)
    expect(flights).toEqual(['3 to 4', '6 to 7', '9 to 10'])
  })

  it("doesn't fly for a level chosen from the menu", () => {
    expect(flightBetween(undefined, level(4))).toBe(false)
  })

  it('lasts about eight seconds, most of it in the air', () => {
    expect(FLIGHT_MS).toBeGreaterThanOrEqual(7000)
    expect(FLIGHT_MS).toBeLessThanOrEqual(9000)
    expect(LANDING_MS - TAKE_OFF_MS).toBeGreaterThan(FLIGHT_MS * 0.6)
  })
})

describe('the route', () => {
  it('puts each Region where it is: Frankfurt north of São Paulo, Tokyo east of both', () => {
    const at = (region: (typeof REGION_CODES)[number]) =>
      project(REGION_PLACES[region].longitude, REGION_PLACES[region].latitude)
    expect(at('eu-central-1').y).toBeLessThan(at('sa-east-1').y)
    expect(at('ap-northeast-1').x).toBeGreaterThan(at('eu-central-1').x)
    expect(at('us-east-1').x).toBeLessThan(at('eu-central-1').x)
    for (const region of REGION_CODES) {
      const point = at(region)
      expect(point.x).toBeGreaterThan(0)
      expect(point.x).toBeLessThan(1280)
      expect(point.y).toBeGreaterThan(40)
      expect(point.y).toBeLessThan(680)
    }
  })

  it("leaves one Region's city, lands at the next, and bows north on the way", () => {
    for (const [from, to] of [
      ['us-east-1', 'eu-central-1'],
      ['eu-central-1', 'sa-east-1'],
      ['sa-east-1', 'ap-northeast-1'],
    ] as const) {
      const route = routeBetween(from, to)
      expect(pointOnRoute(route, 0)).toEqual(route.start)
      expect(pointOnRoute(route, 1)).toEqual(route.end)
      const middle = pointOnRoute(route, 0.5)
      expect(middle.y).toBeLessThan((route.start.y + route.end.y) / 2)
    }
  })

  it('heads east from N. Virginia to Frankfurt, and west from Frankfurt to São Paulo', () => {
    expect(
      Math.cos(headingOnRoute(routeBetween('us-east-1', 'eu-central-1'), 0.5)),
    ).toBeGreaterThan(0)
    expect(Math.cos(headingOnRoute(routeBetween('eu-central-1', 'sa-east-1'), 0.5))).toBeLessThan(0)
  })

  it('takes off, flies and lands: from 0 to 1, never back', () => {
    expect(flightProgress(0)).toBe(0)
    expect(flightProgress(TAKE_OFF_MS)).toBe(0)
    expect(flightProgress(LANDING_MS)).toBe(1)
    expect(flightProgress(FLIGHT_MS)).toBe(1)
    let last = 0
    for (let time = 0; time <= FLIGHT_MS; time += 100) {
      const t = flightProgress(time)
      expect(t).toBeGreaterThanOrEqual(last)
      last = t
    }
  })
})

describe('drawing the flight', () => {
  it('draws every moment of every flight without failing', () => {
    // A context that accepts every call: the drawing is checked in the browser.
    const context = new Proxy(
      {},
      {
        get: (_target, name) => (name === 'measureText' ? () => ({ width: 10 }) : () => undefined),
        set: () => true,
      },
    ) as unknown as CanvasRenderingContext2D
    for (const [from, to] of [
      ['us-east-1', 'eu-central-1'],
      ['eu-central-1', 'sa-east-1'],
      ['sa-east-1', 'ap-northeast-1'],
    ] as const)
      for (let time = 0; time <= FLIGHT_MS; time += 400)
        expect(() => drawFlight(context, { from, to, time })).not.toThrow()
  })
})

// Simon's painted map (24 December 2026, ADR 0067) has its own coasts, not a projection's.
// These run last: once the pictures are loaded, they stay loaded for the file.
describe('the painted map', () => {
  it('pins each city to its own coasts, in the same order, east to west and north to south', () => {
    const by = (axis: 'x' | 'y') =>
      [...REGION_CODES].sort((a, b) => PAINTED_PLACES[a][axis] - PAINTED_PLACES[b][axis])
    expect(by('x')).toEqual(['us-east-1', 'sa-east-1', 'eu-central-1', 'ap-northeast-1'])
    expect(by('y')).toEqual(['eu-central-1', 'us-east-1', 'ap-northeast-1', 'sa-east-1'])
    // Not far from where a projection would put them: it is the same world.
    for (const region of REGION_CODES) {
      const { longitude, latitude } = REGION_PLACES[region]
      const projected = project(longitude, latitude)
      const pinned = PAINTED_PLACES[region]
      expect(Math.hypot(projected.x - pinned.x, projected.y - pinned.y)).toBeLessThan(90)
    }
  })

  it('is what the plane flies over once it has loaded, from pin to pin', () => {
    const projected = project(
      REGION_PLACES['sa-east-1'].longitude,
      REGION_PLACES['sa-east-1'].latitude,
    )
    expect(placeOf('sa-east-1')).toEqual(projected)
    withPictures(() => {
      expect(placeOf('sa-east-1')).toEqual(PAINTED_PLACES['sa-east-1'])
      const route = routeBetween('eu-central-1', 'sa-east-1')
      expect(route.start).toEqual(PAINTED_PLACES['eu-central-1'])
      expect(route.end).toEqual(PAINTED_PLACES['sa-east-1'])
      const { canvas, calls } = recordingCanvas()
      const context = canvas.getContext('2d')!
      drawFlight(context, { from: 'eu-central-1', to: 'sa-east-1', time: FLIGHT_MS })
      const drawn = picturesIn(calls, 'segue.')
      expect(drawn.map(({ id }) => id)).toEqual(['segue.world-map', 'segue.plane'])
      // Landed over the city, facing the way it flew, west, and clear of the name below.
      const { x, y } = PAINTED_PLACES['sa-east-1']
      const landed = calls.indexOf(`translate(${x},${y - 52})`)
      expect(landed).toBeGreaterThan(-1)
      expect(calls[landed + 1]).toBe('scale(-1,1)')
      expect(drawn[1]!.order).toBeGreaterThan(landed)
      expect(ART['segue.plane'].height / 2 + 8).toBeLessThan(52)
    })
  })
})
