// The flight between Regions (Simon, 7 December 2026). Between Levels 3 and 4, 6 and 7,
// and 9 and 10, a Cloudling engineer and the professor fly on to the next Region: a plane
// crosses a map of the world along a dotted route, as between levels in 1990s games. It
// lasts about eight seconds, and a click or a key skips it. With reduced motion it's a
// still title card: the route drawn, the plane landed.
//
// The opening's flight is the same, from the professor's airfield in England to N. Virginia (ADR
// 0077).
//
// The map and the plane are Simon's paintings (`segue.world-map`, `segue.plane` in
// assets/manifest.json, 24 December 2026, ADR 0067); until they load, or if they can't, a
// rough map and plane are drawn here.

import { REGION_NAMES, type Level, type RegionCode } from '../levels'
import { artPicture, drawArt, drawArtAt } from './art'
import type { Point } from './layout'
import { CAPTION_FONT, PENCIL } from './placeholderArt'
import { INK, INK_SOFT, PAPER } from './uiTheme'

/** The whole flight, from the map fading in to the last moment on the landed plane. */
export const FLIGHT_MS = 8000
/** When the plane leaves and lands, within the flight. */
export const TAKE_OFF_MS = 600
export const LANDING_MS = 6600
/** How long the still title card stays up with reduced motion. */
export const FLIGHT_STILL_MS = 2600

/** The title font of the interface, for the map's captions. */
const TITLE_FONT = '"Lambda", "Atkinson Hyperlegible", sans-serif'

/** Where each Region's city is, as longitude and latitude (degrees). */
export const REGION_PLACES: Record<RegionCode, { longitude: number; latitude: number }> = {
  'us-east-1': { longitude: -77.5, latitude: 39.0 },
  'eu-central-1': { longitude: 8.7, latitude: 50.1 },
  'sa-east-1': { longitude: -46.6, latitude: -23.5 },
  'ap-northeast-1': { longitude: 139.7, latitude: 35.7 },
}

/** The map: the whole world, equirectangular, 1280 by 640, with 40 above and below. */
export function project(longitude: number, latitude: number): Point {
  return { x: ((longitude + 180) / 360) * 1280, y: 40 + ((90 - latitude) / 180) * 640 }
}

/**
 * Where each city is on Simon's painted map, on the stage. A painting has no projection, so
 * they are placed by its own coasts: the Chesapeake, the Rhine, the bend of the Brazilian
 * coast below Rio, Tokyo Bay.
 */
export const PAINTED_PLACES: Record<RegionCode, Point> = {
  'us-east-1': { x: 367, y: 286 },
  'eu-central-1': { x: 669, y: 237 },
  'sa-east-1': { x: 471, y: 506 },
  'ap-northeast-1': { x: 1133, y: 298 },
}

/** Where a Region's city, or home, is on the map on show: the painting, once it has loaded. */
export function placeOf(place: Departure): Point {
  if (artPicture('segue.world-map')) return place === 'home' ? HOME.painted : PAINTED_PLACES[place]
  const { longitude, latitude } = place === 'home' ? HOME.place : REGION_PLACES[place]
  return project(longitude, latitude)
}

/** Where the opening's flight leaves from: the professor's airfield, near Oxford (ADR 0077). */
export const HOME = {
  name: 'England',
  place: { longitude: -1.3, latitude: 51.8 },
  painted: { x: 636, y: 231 },
}
/** Somewhere the plane can leave from: a Region, or the professor's home. */
export type Departure = RegionCode | 'home'

export function nameOf(place: Departure): string {
  return place === 'home' ? HOME.name : REGION_NAMES[place]
}

/** Is there a flight between these two levels? Only when "Next level" crosses Regions. */
export function flightBetween(from: Level | undefined, to: Level): boolean {
  return from !== undefined && from.region !== to.region
}

export type Route = { start: Point; control: Point; end: Point }

/** The dotted route: a curve bowed to the north, as a great circle looks on this map. */
export function routeBetween(from: Departure, to: RegionCode): Route {
  const start = placeOf(from)
  const end = placeOf(to)
  const middle = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
  const length = Math.hypot(end.x - start.x, end.y - start.y)
  // The perpendicular that points up the map, a quarter of the distance away.
  let normal = { x: -(end.y - start.y) / length, y: (end.x - start.x) / length }
  if (normal.y > 0) normal = { x: -normal.x, y: -normal.y }
  return {
    start,
    end,
    control: { x: middle.x + normal.x * length * 0.25, y: middle.y + normal.y * length * 0.25 },
  }
}

/** A point on the route, from 0 (leaving) to 1 (landed). */
export function pointOnRoute(route: Route, t: number): Point {
  const u = 1 - t
  return {
    x: u * u * route.start.x + 2 * u * t * route.control.x + t * t * route.end.x,
    y: u * u * route.start.y + 2 * u * t * route.control.y + t * t * route.end.y,
  }
}

/** Which way the plane points along the route at `t`, in radians. */
export function headingOnRoute(route: Route, t: number): number {
  const dx =
    2 * (1 - t) * (route.control.x - route.start.x) + 2 * t * (route.end.x - route.control.x)
  const dy =
    2 * (1 - t) * (route.control.y - route.start.y) + 2 * t * (route.end.y - route.control.y)
  return Math.atan2(dy, dx)
}

/** How far along the route the plane is at `time` into the flight: eased off and on. */
export function flightProgress(time: number): number {
  const t = Math.min(1, Math.max(0, (time - TAKE_OFF_MS) / (LANDING_MS - TAKE_OFF_MS)))
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
}

// The continents, roughly, for the placeholder map: longitude and latitude in degrees.
// prettier-ignore
const LAND: [number, number][][] = [
  // North America.
  [
    [-168, 66], [-160, 70], [-140, 70], [-125, 72], [-100, 73], [-82, 72], [-75, 66], [-62, 60],
    [-56, 52], [-66, 45], [-70, 42], [-76, 38], [-81, 32], [-80, 26], [-82, 30], [-90, 29],
    [-97, 26], [-97, 22], [-92, 18], [-87, 21], [-88, 16], [-83, 10], [-79, 9], [-80, 7],
    [-86, 12], [-92, 15], [-105, 20], [-110, 24], [-115, 31], [-118, 34], [-123, 39],
    [-124, 46], [-130, 54], [-140, 59], [-152, 58], [-160, 56], [-166, 60],
  ],
  // Greenland.
  [[-50, 60], [-44, 60], [-30, 68], [-20, 72], [-22, 80], [-40, 83], [-60, 82], [-70, 78], [-58, 75], [-52, 68]],
  // South America.
  [
    [-80, 8], [-73, 12], [-62, 11], [-52, 5], [-50, 0], [-44, -2], [-35, -6], [-37, -12],
    [-39, -18], [-41, -22], [-48, -26], [-53, -33], [-58, -38], [-65, -42], [-67, -48],
    [-69, -52], [-72, -54], [-75, -50], [-74, -40], [-72, -30], [-71, -18], [-76, -14],
    [-81, -6], [-80, 0], [-78, 4],
  ],
  // Europe and Asia.
  [
    [-10, 36], [-9, 43], [-2, 44], [-4, 48], [2, 51], [8, 54], [10, 57], [12, 56], [18, 55],
    [22, 58], [28, 60], [22, 64], [18, 69], [26, 71], [40, 68], [60, 70], [70, 73], [90, 76],
    [110, 77], [130, 72], [150, 71], [170, 70], [180, 66], [178, 62], [162, 58], [156, 51],
    [142, 52], [140, 46], [132, 43], [128, 38], [126, 35], [121, 31], [121, 28], [118, 24],
    [110, 20], [108, 16], [109, 12], [105, 9], [100, 13], [99, 8], [103, 2], [100, 4], [98, 9],
    [98, 16], [94, 17], [92, 22], [88, 22], [80, 15], [77, 8], [73, 16], [72, 22], [67, 25],
    [60, 25], [57, 26], [59, 22], [55, 17], [44, 12], [43, 16], [39, 22], [35, 28], [34, 31],
    [36, 36], [28, 37], [26, 40], [23, 38], [22, 40], [19, 40], [16, 38], [12, 44], [8, 44],
    [3, 43], [-1, 38], [-5, 36],
  ],
  // Britain and Ireland.
  [[-6, 50], [1, 51], [2, 53], [-2, 56], [-3, 58], [-6, 58], [-5, 55], [-3, 54], [-5, 52]],
  // Africa.
  [
    [-17, 15], [-17, 21], [-13, 27], [-9, 30], [-6, 35], [10, 37], [11, 33], [20, 31], [32, 31],
    [34, 28], [39, 18], [43, 12], [51, 12], [50, 6], [40, -2], [40, -10], [36, -20], [33, -26],
    [28, -33], [20, -35], [18, -30], [12, -17], [13, -8], [9, -1], [9, 4], [3, 6], [-5, 5],
    [-10, 6], [-15, 11],
  ],
  // Madagascar.
  [[44, -25], [47, -25], [50, -15], [49, -12], [44, -17]],
  // Japan.
  [[130, 31], [132, 34], [135, 34], [139, 35], [141, 38], [142, 42], [145, 44], [141, 45], [140, 41], [139, 38], [136, 36], [132, 35], [130, 33]],
  // Australia.
  [[114, -22], [122, -18], [130, -12], [137, -12], [142, -11], [146, -19], [153, -26], [150, -37], [141, -38], [131, -31], [116, -35], [114, -29]],
]

function drawPlaceholderMap(context: CanvasRenderingContext2D): void {
  context.fillStyle = '#e8eef0'
  context.fillRect(0, 0, 1280, 720)
  // The lines of latitude and longitude, every 30 degrees.
  context.strokeStyle = 'rgba(85, 82, 95, 0.18)'
  context.lineWidth = 1
  for (let longitude = -150; longitude <= 150; longitude += 30) {
    const top = project(longitude, 90)
    context.beginPath()
    context.moveTo(top.x, top.y)
    context.lineTo(top.x, project(longitude, -90).y)
    context.stroke()
  }
  for (let latitude = -60; latitude <= 60; latitude += 30) {
    const left = project(-180, latitude)
    context.beginPath()
    context.moveTo(left.x, left.y)
    context.lineTo(project(180, latitude).x, left.y)
    context.stroke()
  }
  context.fillStyle = '#efe3c4'
  context.strokeStyle = PENCIL
  context.lineWidth = 1.4
  for (const outline of LAND) {
    context.beginPath()
    outline.forEach(([longitude, latitude], index) => {
      const point = project(longitude, latitude)
      if (index === 0) context.moveTo(point.x, point.y)
      else context.lineTo(point.x, point.y)
    })
    context.closePath()
    context.fill()
    context.stroke()
  }
}

/** The placeholder plane, nose to the right, centred on the origin: 96 by 48. */
function drawPlaceholderPlane(context: CanvasRenderingContext2D, time: number): void {
  context.fillStyle = PAPER
  context.strokeStyle = INK
  context.lineWidth = 1.6
  // Wing, under the body.
  context.beginPath()
  context.moveTo(-6, 2)
  context.lineTo(10, 2)
  context.lineTo(2, 22)
  context.lineTo(-10, 22)
  context.closePath()
  context.fill()
  context.stroke()
  // Tail fin.
  context.beginPath()
  context.moveTo(-40, -4)
  context.lineTo(-46, -20)
  context.lineTo(-34, -20)
  context.lineTo(-28, -4)
  context.closePath()
  context.fill()
  context.stroke()
  // Body.
  context.beginPath()
  context.ellipse(0, 0, 44, 11, 0, 0, Math.PI * 2)
  context.fill()
  context.stroke()
  // Two windows: the engineer and the professor.
  for (const [x, colour] of [
    [8, '#bdb6d0'],
    [-10, '#e8e0cb'],
  ] as const) {
    context.fillStyle = colour
    context.beginPath()
    context.arc(x, -2, 5.5, 0, Math.PI * 2)
    context.fill()
    context.stroke()
    context.fillStyle = INK
    context.beginPath()
    context.arc(x - 1.8, -3, 0.9, 0, Math.PI * 2)
    context.arc(x + 1.8, -3, 0.9, 0, Math.PI * 2)
    context.fill()
  }
  // The propeller, a blur that turns.
  context.strokeStyle = INK_SOFT
  context.lineWidth = 2
  const blade = Math.abs(Math.sin(time / 40)) * 12 + 2
  context.beginPath()
  context.moveTo(46, -blade)
  context.lineTo(46, blade)
  context.stroke()
}

export type FlightFrame = {
  from: Departure
  to: RegionCode
  /** Milliseconds into the flight; FLIGHT_MS or more draws the landed plane. */
  time: number
}

/** Draws one moment of the flight across the stage, 1280 by 720. */
export function drawFlight(context: CanvasRenderingContext2D, frame: FlightFrame): void {
  if (!drawArt(context, 'segue.world-map', { x: 0, y: 0, width: 1280, height: 720 }))
    drawPlaceholderMap(context)
  const route = routeBetween(frame.from, frame.to)
  const t = flightProgress(frame.time)

  // The dotted route behind the plane: orange on paper, so it shows on land and sea alike.
  context.save()
  context.setLineDash([2, 11])
  context.lineCap = 'round'
  context.beginPath()
  const steps = 60
  for (let step = 0; step <= Math.round(steps * t); step++) {
    const point = pointOnRoute(route, step / steps)
    if (step === 0) context.moveTo(point.x, point.y)
    else context.lineTo(point.x, point.y)
  }
  const plane = pointOnRoute(route, t)
  context.lineTo(plane.x, plane.y)
  for (const [width, colour] of [
    [8, PAPER],
    [4.4, '#c2551a'],
  ] as const) {
    context.lineWidth = width
    context.strokeStyle = colour
    context.stroke()
  }
  context.restore()

  // The four Regions: where the plane left and where it lands stand out.
  const regions = Object.keys(REGION_PLACES) as RegionCode[]
  const places = regions.map((region) => ({
    region,
    label: `${REGION_NAMES[region]} · ${region}`,
    at: placeOf(region),
    ends: region === frame.from || region === frame.to,
    leftward: false,
    below: 0,
  }))
  // Home, when that is where they leave from; its name to the west, Frankfurt's being to the
  // east, and below the route, which goes the same way.
  const home = {
    region: null,
    label: HOME.name,
    at: placeOf('home'),
    ends: true,
    leftward: true,
    below: 17,
  }
  const pins = frame.from === 'home' ? [...places, home] : places
  for (const { region, at, ends } of pins) {
    context.globalAlpha = ends ? 1 : 0.8
    context.fillStyle = region === frame.to ? '#a8501c' : INK
    context.strokeStyle = PAPER
    context.lineWidth = 2
    context.beginPath()
    context.arc(at.x, at.y, ends ? 6 : 4, 0, Math.PI * 2)
    context.fill()
    context.stroke()
    context.globalAlpha = 1
  }

  // The plane, turned along the route but never steeper than it can fly, and never
  // upside down; landed, it sits level just above the city.
  const landed = t >= 1
  const heading = headingOnRoute(route, Math.min(0.999, Math.max(0.001, t)))
  const leftward = Math.cos(heading) < 0
  // Flying west the plane is mirrored, so it tilts by the heading less a half turn.
  const tilt = leftward ? (heading > 0 ? heading - Math.PI : heading + Math.PI) : heading
  const limit = Math.PI / 4.5
  context.save()
  context.translate(plane.x, landed ? plane.y - 52 : plane.y)
  if (!landed) context.rotate(Math.min(limit, Math.max(-limit, tilt)))
  if (leftward) context.scale(-1, 1)
  if (!drawArtAt(context, 'segue.plane', { x: 0, y: 0 }, { time: frame.time }))
    drawPlaceholderPlane(context, frame.time)
  context.restore()

  // The names last, over the plane, on a halo of paper; to the left near the right edge.
  context.lineJoin = 'round'
  for (const { label, at, ends, leftward, below } of pins) {
    context.globalAlpha = ends ? 1 : 0.8
    context.font = `${ends ? 'bold 15px' : '13px'} ${CAPTION_FONT}`
    context.textBaseline = 'middle'
    const toLeft = leftward || at.x + 10 + context.measureText(label).width > 1270
    context.textAlign = toLeft ? 'right' : 'left'
    const x = toLeft ? at.x - 10 : at.x + 10
    context.lineWidth = 4
    context.strokeStyle = PAPER
    context.strokeText(label, x, at.y + below)
    context.fillStyle = INK
    context.fillText(label, x, at.y + below)
    context.globalAlpha = 1
  }

  // Where they're going, across the top.
  context.textAlign = 'center'
  context.textBaseline = 'alphabetic'
  context.fillStyle = INK
  context.font = `20px ${TITLE_FONT}`
  const journey = `${nameOf(frame.from)} → ${REGION_NAMES[frame.to]}`
  context.lineWidth = 5
  context.strokeStyle = PAPER
  context.strokeText(journey, 640, 34)
  context.fillText(journey, 640, 34)
  if (frame.time >= LANDING_MS) {
    context.font = `36px ${TITLE_FONT}`
    context.lineWidth = 6
    context.strokeStyle = PAPER
    const arrival = `${REGION_NAMES[frame.to]} · ${frame.to}`
    context.strokeText(arrival, 640, 690)
    context.fillText(arrival, 640, 690)
  }
}
