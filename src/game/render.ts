// Drawing the sky. One function, `drawSky`, paints a whole frame from a view
// model; it keeps no state of its own and decides nothing about the game.
//
// The visual grammar (brief, Section 5) is fixed: altitude means distance from
// the internet, each control blocks with its own object, gold means only "a
// change took effect", red-with-smoke means compromised.

import {
  clockAt,
  isPublicSubnet,
  natDataCoins,
  ORDINARY_RATE,
  resourcesOfKind,
  securityGroupIdsOf,
  groupInstances,
  runningCount,
  type AutoScalingGroup,
  type AvailabilityZone,
  type CheckKind,
  type CrowdRecord,
  type EfsFileSystem,
  type FlowOutcome,
  type PipelineRecord,
  type RdsDatabase,
  type Resource,
  type ResourceKind,
  type Scene,
  type TickRecord,
  type AudienceRecord,
} from '../engine'
import {
  gotThrough,
  inCrowd,
  letterSegments,
  type Kite,
  type Level,
  type RegionCode,
} from '../levels'
import {
  ART,
  artGeneration,
  artPicture,
  artPoint,
  drawArt,
  drawArtAt,
  drawArtBetween,
  faceArtId,
  regionArtId,
  type ArtId,
  type CloudlingSide,
} from './art'
import { lightAt, shadowStrength } from './light'
import { moodAfter, type Standing } from './aftermath'
import { placeBubble, pointerSides } from './bubble'
import { speechOf } from './speech'
import { canStartConnection } from './edits'
import { CHECK_LABELS, splitName } from './labels'
import { HALFTONE_OPACITY, INK, PAPER as UI_PAPER, REGION_UI, withOpacity } from './uiTheme'
import {
  bandOf,
  borderCrossing,
  cabinetSpots,
  captionRoom,
  centreOf,
  cloudlingPosition,
  contains,
  databaseCaptionSide,
  databaseRect,
  EDGE_COLUMN,
  facesLeft,
  FLEET_INSTANCE_SIZE,
  GENUS_OF,
  handlePosition,
  hasEdge,
  hasRegionColumn,
  holdUnder,
  isShortBucket,
  jarAround,
  jarOver,
  kiteRestFrom,
  kiteSide,
  readoutOnBoard,
  REGION_COLUMN,
  shapeFor,
  SKY,
  skyExtrasOf,
  spriteIdFor,
  spriteIdOf,
  spriteSize,
  STAGE,
  tubeOf,
  endpointLabel,
  zoneAt,
  type DropZone,
  type Point,
  type Rect,
  type SceneLayout,
} from './layout'
import {
  CAPTION_FONT,
  drawCloud,
  drawCloudling,
  drawKite,
  drawString,
  PENCIL,
  type CloudLook,
  type KiteState,
  type Mood,
  JUMP,
  STAMPED,
  STAMPING,
} from './placeholderArt'
import {
  alarmAt,
  alongPath,
  bellRingingAt,
  crowdFrameAt,
  crowdSpots,
  crowdStream,
  databaseViewAt,
  dialCpuAt,
  fleetMembers,
  fleetViewAt,
  memberViewAt,
  outageAt,
  SETTLE,
  STATION_BOARD,
  READOUT_LAST_ROW,
  READOUT_RISE,
  WEATHER_STATION,
  type CrowdFrame,
  type FleetView,
  crowdShower,
  rainEasing,
  rainWeight,
  RISE_TICKS,
} from './crowdPlayback'
import { dealLooks } from './crowdLooks'
import { drawBellJar, drawFlange, drawRipple, drawTube, JAR_MOVES, jarAt, RIPPLE_MS } from './glass'
import { dealKites, kiteOf, kiteSizeOf } from './kites'
import { frameAt, runDuration, showerStrength, type KiteFrame, type KiteScript } from './playback'
import {
  bellRinging,
  linkKey,
  linkTraffic,
  nightFrameAt,
  pipelineLinks,
  totalsUpTo,
  type NightFrame,
  type PipelineLink,
} from './pipelinePlayback'

const PAPER = '#f6efdc'

/** Cloud blues by altitude: palest low, deepest high. The shade carries no other meaning. */
const BAND_TINT = { low: '#d6e8f6', mid: '#aecfeb', high: '#86b4dc' }
const GREY_TINT = '#c4c4c8'
const RAIN_TINT = '#9fb0c4'
/** The service under a Regional cloud's name: the column holds several kinds that look alike. */
const SERVICE_CAPTIONS: Partial<Record<ResourceKind, string>> = {
  'sns-topic': 'SNS topic',
  'sqs-queue': 'SQS queue',
  'lambda-function': 'Lambda function',
  'dynamodb-table': 'DynamoDB table',
}

/** Subnet cells: an open meadow green for public, a shaded lavender for private. Never gold. */
export const SUBNET_TINT = {
  public: 'rgba(206, 238, 212, 0.55)',
  private: 'rgba(204, 199, 232, 0.5)',
}

/** The band names lettered up the left margin of the sky. */
export const BAND_LABELS = {
  high: 'High – account',
  mid: 'Mid – private',
  low: 'Low – public',
}
const RED_TINT = '#eba5a0'
/** Multiplying by white changes nothing: a picture in its own colours. */
const UNTINTED = '#ffffff'

type RegionTheme = {
  skyTop: string
  skyBottom: string
  groundTop: string
  groundBottom: string
  /** The colour of the regional costume (the costume itself is an overlay in the final art). */
  costume: string
  skyline: (context: CanvasRenderingContext2D, baseY: number) => void
}

function boxes(
  context: CanvasRenderingContext2D,
  baseY: number,
  shapes: [number, number, number][],
): void {
  for (const [x, width, height] of shapes) context.fillRect(x, baseY - height, width, height)
}

const REGION_THEMES: Record<RegionCode, RegionTheme> = {
  // N. Virginia in spring: data-centre sheds, the Washington Monument and Capitol dome far off.
  // The sky is Simon's watercolour painting's clear spring blue, paler towards the
  // horizon, so it meets his skyline where that fades out (ADRs 0053, 0056).
  'us-east-1': {
    skyTop: '#b4dffd',
    skyBottom: '#ccecfd',
    groundTop: '#a9d18e',
    groundBottom: '#86b96c',
    costume: '#e8bd3f', // raincoat yellow
    skyline(context, baseY) {
      boxes(context, baseY, [
        [230, 120, 18],
        [370, 90, 24],
        [480, 140, 16],
        [820, 110, 20],
        [950, 90, 15],
      ])
      context.fillRect(668, baseY - 62, 7, 62) // the monument
      context.beginPath()
      context.moveTo(668, baseY - 62)
      context.lineTo(671.5, baseY - 72)
      context.lineTo(675, baseY - 62)
      context.fill()
      context.fillRect(720, baseY - 16, 70, 16) // the Capitol
      context.beginPath()
      context.arc(755, baseY - 16, 15, Math.PI, 0)
      context.fill()
      context.fillRect(753, baseY - 40, 4, 10)
    },
  },
  // Frankfurt in deep autumn: Simon's misty grey-blue October sky (ADRs 0053, 0056).
  'eu-central-1': {
    skyTop: '#dce7f5',
    skyBottom: '#e8edf5',
    groundTop: '#8fbf7a',
    groundBottom: '#6fa35f',
    costume: '#b5553c',
    skyline: (context, baseY) =>
      boxes(context, baseY, [
        [300, 26, 70],
        [340, 30, 92],
        [384, 24, 60],
        [520, 8, 84],
        [700, 60, 22],
      ]),
  },
  // São Paulo in high summer: Simon's hot blue sky overhead, melting into a creamy haze
  // over the city (ADR 0056).
  'sa-east-1': {
    skyTop: '#9ed7fd',
    skyBottom: '#fffae4',
    groundTop: '#b7b36a',
    groundBottom: '#a39a52',
    costume: '#4fa3a0',
    skyline: (context, baseY) =>
      boxes(context, baseY, [
        [240, 30, 50],
        [276, 26, 66],
        [308, 34, 44],
        [420, 28, 72],
        [454, 30, 54],
        [640, 26, 62],
        [672, 34, 48],
        [800, 30, 58],
      ]),
  },
  // Tokyo in winter: Simon's clear blue December sky over the park (ADR 0060).
  'ap-northeast-1': {
    skyTop: '#7fc4fd',
    skyBottom: '#d9effd',
    groundTop: '#e5db9d',
    groundBottom: '#a6ad61',
    costume: '#5a6fb0',
    skyline: (context, baseY) =>
      boxes(context, baseY, [
        [300, 30, 48],
        [338, 26, 64],
        [520, 6, 110],
        [511, 24, 40],
        [700, 32, 56],
        [740, 26, 40],
      ]),
  },
}

export type DragView =
  | { kind: 'place'; resourceKind: ResourceKind; point: Point; zones: DropZone[] }
  | { kind: 'connect'; from: Point; to: Point }

export type SkyViewModel = {
  level: Level
  /** The Cloudlings as they stand at the narrator's step (a moving one may have moved). */
  population: Kite[]
  scene: Scene
  layout: SceneLayout
  /** Animation clock, in milliseconds. */
  time: number
  lockedIds: string[]
  editable: boolean
  /** The kites' timetable, read by `elapsed`. Empty when there is no run to show. */
  scripts: KiteScript[]
  /**
   * How far into the run we are: `elapsed`, or in a crowd level the crowd's own clock, whose
   * minutes don't all last as long as each other (crowdPlayback.ts). Infinity once landed.
   */
  runTime: number
  /** Real milliseconds since the kites went up; Infinity once they have landed. */
  elapsed: number
  /** For crowd levels: the crowd simulation on show, played on the same clock. Null otherwise. */
  crowd: CrowdRecord | null
  /**
   * The last flight's people stay as it left them until the next, whatever is built since
   * (ADR 0062): the crowd that flew, if one did (`crowd`, or an earlier flight's); the sky
   * it flew in, each cloud where it stands now; and whether that sky has changed since, so
   * that its checks no longer mean anything.
   */
  people: CrowdRecord | null
  flown: { scene: Scene; layout: SceneLayout }
  stale: boolean
  /** How each named Cloudling's last flight went (`standingResults`); empty while they fly. */
  results: Readonly<Record<string, Standing>>
  /** For Level 11: the night's pipeline on show, played after the kites. Null otherwise. */
  pipeline: PipelineRecord | null
  /** For Level 12: the preview's viewers over the crowd's run. Null otherwise. */
  audience: AudienceRecord | null
  /** For Level 12: the time of day, in minutes since its start, for the light. Null: daylight. */
  minutesOfDay: number | null
  /** Milliseconds into the night: negative before it starts, Infinity once it is over. */
  nightTime: number
  /** Resources a hostile kite got into on the last flight; they stay red until the next. */
  compromisedIds: string[]
  /**
   * Attackers inside after the last flight whom this one turns away: as it begins their
   * strings snap and their kites tumble home, before anyone's goes up (ADR 0062).
   */
  snapping: readonly Snap[]
  /** When each recently changed resource began to glow gold (animation-clock time). */
  sunlightStartedAt: Record<string, number>
  /** When Block Public Access was last switched on each bucket, on or off (animation clock). */
  jarsMoved: Record<string, number>
  /** The clouds or subnets the narrator is pointing at: 'resource:<id>' or 'subnet:<id>'. */
  highlights: readonly string[]
  selectedKiteId: string | null
  drag: DragView | null
  /** The Cloudling saying what it wants, and how opaque its bubble is (src/game/speech.ts). */
  speech: { kiteId: string; opacity: number } | null
  /** Where the log beside that bubble is on the stage, if one is open (bubble.ts). */
  log?: Rect | null
  /** The level done, the player still building: its Cloudlings celebrate (ADR 0059). */
  levelDone?: boolean
  reducedMotion: boolean
}

const SUNLIGHT_DURATION = 1100

/** A kite in a crowd beside one flown alone: forty have to fit under one cloud. */
const CROWD_KITE = 0.6

/** An attacker's string snapping: whose, where its kite was, and when it broke (animation clock). */
export type Snap = { kiteId: string; at: Point; startedAt: number }

/** How long a snapped string takes to fall away (brief, Section 6: "the snapped string when a breach is fixed"). */
export const SNAP_DURATION = 1500

/**
 * Where each caption of the frame has been written so far, so that a kite's marker can put
 * its words where there are none yet (`clearOf`). Emptied as each frame begins.
 */
const written = new WeakMap<CanvasRenderingContext2D, Rect[]>()

/**
 * Whether the frame is lettered for the night: pale ink with a dark edge, where the day has
 * dark ink with a pale one. By Level 11's night the smallest captions could hardly be read.
 */
let lampLit = false
/** How dark it has to be: past the height of dusk (light.ts). */
const LAMPS_ON = 0.5

const nightInks = new Map<string, string>()
/** An ink of the day, as pale as the night needs it, keeping its colour. */
export function nightInk(ink: string): string {
  const known = nightInks.get(ink)
  if (known !== undefined) return known
  const parts = /^#(..)(..)(..)$/.exec(ink)
  if (!parts) return ink
  const [red, green, blue] = parts.slice(1).map((part) => parseInt(part, 16)) as [
    number,
    number,
    number,
  ]
  // Towards white, far enough to read; an ink that is nearly grey goes further.
  const strong = Math.max(red, green, blue) - Math.min(red, green, blue) > 60
  const peak = Math.max(red, green, blue, 1)
  const pale = [red, green, blue].map((part) => {
    const bright = (part / peak) * 255
    return Math.round(bright + (255 - bright) * (strong ? 0.55 : 0.8))
  })
  const made = `#${pale.map((part) => part.toString(16).padStart(2, '0')).join('')}`
  nightInks.set(ink, made)
  return made
}

/** The place words would take up, written as `caption` writes them. */
function captionRect(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  align: 'left' | 'right',
): Rect {
  const width = captionWidth(context, text, size)
  return { x: align === 'left' ? x : x - width, y: y - size / 2 - 1, width, height: size + 2 }
}

/** How much of `rect` other captions already cover, in square pixels. */
function coveredBy(context: CanvasRenderingContext2D, rect: Rect): number {
  return (written.get(context) ?? []).reduce((sum, other) => {
    const wide = Math.min(rect.x + rect.width, other.x + other.width) - Math.max(rect.x, other.x)
    const high = Math.min(rect.y + rect.height, other.y + other.height) - Math.max(rect.y, other.y)
    return sum + Math.max(0, wide) * Math.max(0, high)
  }, 0)
}

function caption(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size = 13,
  align: CanvasTextAlign = 'center',
  colour = '#3d3a48',
  maxWidth = Infinity,
): void {
  context.save()
  context.textBaseline = 'middle'
  // A paper-coloured halo keeps hand-lettered captions legible over the sky.
  context.lineWidth = 3
  context.strokeStyle = lampLit ? 'rgba(14, 20, 46, 0.85)' : 'rgba(246, 239, 220, 0.85)'
  context.lineJoin = 'round'
  context.fillStyle = lampLit ? nightInk(colour) : colour
  // Zone and subnet letters are bold, as everywhere (letterSegments): laid out piece by
  // piece from the left, halos first so none covers a neighbour's letters.
  const measure = (at: number) =>
    letterSegments(text).map((segment) => {
      context.font = `${segment.bold ? 'bold ' : ''}${at}px ${CAPTION_FONT}`
      return { ...segment, width: context.measureText(segment.text).width }
    })
  let pieces = measure(size)
  let total = pieces.reduce((sum, piece) => sum + piece.width, 0)
  // Too wide for the room beside a neighbour's caption (captionRoom): smaller, down to 9 px.
  if (total > maxWidth) {
    size = Math.max(9, Math.floor((size * maxWidth) / total))
    pieces = measure(size)
    total = pieces.reduce((sum, piece) => sum + piece.width, 0)
  }
  const regular = `${size}px ${CAPTION_FONT}`
  const bold = `bold ${size}px ${CAPTION_FONT}`
  const start =
    align === 'center' ? x - total / 2 : align === 'right' || align === 'end' ? x - total : x
  context.textAlign = 'left'
  written.get(context)?.push({ x: start, y: y - size / 2 - 1, width: total, height: size + 2 })
  for (const pass of ['halo', 'ink'] as const) {
    let cursor = start
    for (const piece of pieces) {
      context.font = piece.bold ? bold : regular
      if (pass === 'halo') context.strokeText(piece.text, cursor, y)
      else context.fillText(piece.text, cursor, y)
      cursor += piece.width
    }
  }
  context.restore()
}

/** How wide caption() writes `text` at `size`, zone and subnet letters in bold. */
function captionWidth(context: CanvasRenderingContext2D, text: string, size: number): number {
  context.save()
  let total = 0
  for (const segment of letterSegments(text)) {
    context.font = `${segment.bold ? 'bold ' : ''}${size}px ${CAPTION_FONT}`
    total += context.measureText(segment.text).width
  }
  context.restore()
  return total
}

/** A group's instances by zone when it is not flying: spread evenly across its subnets. */
function restingZones(group: AutoScalingGroup, scene: Scene): FleetView['zones'] {
  const zones: FleetView['zones'] = {
    a: { serving: 0, launching: 0, leaving: 0, failed: 0, terminating: 0 },
    b: { serving: 0, launching: 0, leaving: 0, failed: 0, terminating: 0 },
  }
  for (const instance of groupInstances(group)) {
    const zone = scene.subnets.find((subnet) => subnet.id === instance.subnetId)?.availabilityZone
    if (zone) zones[zone].serving += 1
  }
  return zones
}

/** Whether any load balancer sends requests to this cloud. */
function isAttached(scene: Scene, resourceId: string): boolean {
  return resourcesOfKind(scene, 'load-balancer').some((loadBalancer) =>
    loadBalancer.targetIds.includes(resourceId),
  )
}

function roundedRectPath(
  context: CanvasRenderingContext2D,
  rect: Rect,
  radius: number,
  grow = 0,
): void {
  context.beginPath()
  context.roundRect(
    rect.x - grow,
    rect.y - grow,
    rect.width + grow * 2,
    rect.height + grow * 2,
    radius,
  )
}

// ---------------------------------------------------------------------------
// Backdrop: paper, sky, horizon, ground
// ---------------------------------------------------------------------------

function drawBackdrop(
  context: CanvasRenderingContext2D,
  theme: RegionTheme,
  region: RegionCode,
): void {
  // Paper, then the sky, which is a gradient in code in the final art too (brief, Section 11).
  if (!drawArt(context, 'ui.paper', { x: 0, y: 0, ...STAGE })) {
    context.fillStyle = PAPER
    context.fillRect(0, 0, STAGE.width, STAGE.height)
  }

  const sky = context.createLinearGradient(0, 0, 0, SKY.horizonY)
  sky.addColorStop(0, theme.skyTop)
  sky.addColorStop(1, theme.skyBottom)
  context.fillStyle = sky
  context.fillRect(0, 0, STAGE.width, SKY.horizonY)

  // The skyline is distant scenery: low contrast, never competing with the game.
  const skyline = regionArtId(region, 'skyline')
  if (!skyline || !drawArtAt(context, skyline, { x: 0, y: SKY.horizonY })) {
    context.fillStyle = 'rgba(96, 108, 138, 0.2)'
    theme.skyline(context, SKY.horizonY)
  }
  const groundArt = regionArtId(region, 'ground')
  if (groundArt && drawArtAt(context, groundArt, { x: 0, y: SKY.horizonY })) return

  const ground = context.createLinearGradient(0, SKY.horizonY, 0, STAGE.height)
  ground.addColorStop(0, theme.groundTop)
  ground.addColorStop(1, theme.groundBottom)
  context.fillStyle = ground
  context.fillRect(0, SKY.horizonY, STAGE.width, STAGE.height - SKY.horizonY)

  // Pencilled grass tufts, in fixed places so they do not shimmer.
  context.strokeStyle = 'rgba(60, 90, 50, 0.45)'
  context.lineWidth = 1
  for (let index = 0; index < 60; index++) {
    const x = SKY.left + ((index * 97) % (SKY.right - SKY.left))
    const y = SKY.horizonY + 8 + ((index * 53) % 70)
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(x - 2, y - 6)
    context.moveTo(x + 3, y)
    context.lineTo(x + 4, y - 7)
    context.stroke()
  }
}

/**
 * The skyline's buildings and trees again, cut out of their sky, over the clouds: the city
 * is nearer than they are (Simon, 23 December 2026: "Cloud need to sit behind any buildings
 * on the horizon"; ADR 0062). Drawn over the painting they were cut from, they change
 * nothing where there is no cloud.
 */
function drawSkylineFront(context: CanvasRenderingContext2D, model: SkyViewModel): void {
  const region = model.level.region
  const front = regionArtId(region, 'front')
  if (!front || !artPicture(front)) return
  const { dusk, night } =
    model.minutesOfDay === null ? { dusk: 0, night: 0 } : lightAt(model.minutesOfDay)
  if (dusk === 0 && night === 0) {
    drawArtAt(context, front, { x: 0, y: SKY.horizonY })
    return
  }
  const { width, height } = ART[front]
  const picture = eveningFront(model, front, dusk, night)
  if (picture) context.drawImage(picture, 0, SKY.horizonY - height, width, height)
}

let evening: { key: string; canvas: HTMLCanvasElement } | null = null

/**
 * The same in the evening (Level 12). The cut-outs are only a stencil here, the day's giving
 * way to the night's; what shows through it is the backdrop itself, as it is lit at this
 * moment. So where there is no cloud nothing changes, however little the day's painting and
 * the night's agree: two trees or towers a few pixels apart have no pale edge between them.
 */
function eveningFront(
  model: SkyViewModel,
  front: ArtId,
  dusk: number,
  night: number,
): HTMLCanvasElement | null {
  const { region } = model.level
  // A dusk painting would need a cut-out of its own; without one, there is no stencil.
  const painted = regionArtId(region, 'dusk')
  if (painted && artPicture(painted)) return null
  // Repainted for each fiftieth of the way into the evening, not for every frame of it.
  const step = (light: number) => Math.round(light * 50)
  const key = `${region} ${step(dusk)} ${step(night)} ${artGeneration()}`
  if (evening?.key === key) return evening.canvas
  const { width, height } = ART[front]
  const canvas = evening?.canvas ?? document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return null
  const box = { x: 0, y: 0, width, height }
  const dark = regionArtId(region, 'night-front')
  const lit = dark !== null && artPicture(dark) !== null
  // Whichever is the stronger is solid, so no cloud shows through what both have.
  drawArt(context, front, box, { alpha: lit ? Math.min(1, 2 * (1 - night)) : 1 })
  if (lit && night > 0) drawArt(context, dark, box, { alpha: Math.min(1, 2 * night) })
  context.globalCompositeOperation = 'source-atop'
  context.translate(0, height - SKY.horizonY)
  drawBackdrop(context, REGION_THEMES[region], region)
  drawLight(context, model)
  evening = { key, canvas }
  return canvas
}

/** The glow of sunset, violet overhead and orange at the horizon. */
function duskGlow(context: CanvasRenderingContext2D, dusk: number): CanvasGradient {
  const glow = context.createLinearGradient(0, 0, 0, SKY.horizonY)
  glow.addColorStop(0, `rgba(120, 92, 160, ${0.35 * dusk})`)
  glow.addColorStop(0.65, `rgba(214, 132, 128, ${0.3 * dusk})`)
  glow.addColorStop(1, `rgba(250, 168, 100, ${0.5 * dusk})`)
  return glow
}

/**
 * Dusk turning to night (Level 12, ADR 0036). With paintings of both, the night's faded in
 * over the dusk's as the clock runs. With a night painting alone (Tokyo's, ADR 0060), the
 * glow at dusk drawn here, and the night painting faded in over the day's backdrop. With
 * neither, all drawn here: a violet and orange glow at dusk, a deep blue night with stars,
 * a moon and the city's windows lit along the skyline. The clouds stay pale, lit from below
 * by the city.
 */
function drawLight(context: CanvasRenderingContext2D, model: SkyViewModel): void {
  if (model.minutesOfDay === null) return
  const { dusk, night } = lightAt(model.minutesOfDay)
  const region = model.level.region
  const painted = regionArtId(region, 'dusk')
  const dark = regionArtId(region, 'night')
  if (painted && drawArt(context, painted, { x: 0, y: 0, ...STAGE })) {
    if (night > 0 && dark) drawArt(context, dark, { x: 0, y: 0, ...STAGE }, { alpha: night })
    return
  }
  context.save()
  if (dusk > 0) {
    context.fillStyle = duskGlow(context, dusk)
    context.fillRect(0, 0, STAGE.width, SKY.horizonY)
  }
  // A night painting without a dusk one (Tokyo's, ADR 0060) fades in over the day's
  // backdrop and the evening's glow: the stars, the moon and the lit windows are its own.
  if (night > 0 && dark && drawArt(context, dark, { x: 0, y: 0, ...STAGE }, { alpha: night })) {
    context.restore()
    return
  }
  if (night > 0) {
    const shade = context.createLinearGradient(0, 0, 0, SKY.horizonY)
    shade.addColorStop(0, `rgba(14, 20, 54, ${0.78 * night})`)
    shade.addColorStop(1, `rgba(44, 48, 92, ${0.6 * night})`)
    context.fillStyle = shade
    context.fillRect(0, 0, STAGE.width, SKY.horizonY)
    context.fillStyle = `rgba(16, 26, 36, ${0.5 * night})`
    context.fillRect(0, SKY.horizonY, STAGE.width, STAGE.height - SKY.horizonY)
  }
  // Stars, in fixed places, as it gets dark; a crescent moon above the middle of the sky.
  const stars = Math.max(0, (night - 0.3) / 0.7)
  if (stars > 0) {
    context.fillStyle = `rgba(255, 250, 228, ${0.85 * stars})`
    for (let index = 0; index < 70; index++) {
      const x = SKY.left + ((index * 137) % (SKY.right - SKY.left))
      const y = 8 + ((index * 61) % 150)
      context.beginPath()
      context.arc(x, y, index % 7 === 0 ? 1.6 : 0.9, 0, Math.PI * 2)
      context.fill()
    }
    context.fillStyle = `rgba(250, 244, 214, ${0.95 * stars})`
    // Above the VPC's border, below the top bar, behind any cloud in the high band.
    context.beginPath()
    context.arc(600, 98, 15, 0, Math.PI * 2)
    context.fill()
    context.fillStyle = `rgba(22, 28, 64, ${0.95 * stars})`
    context.beginPath()
    context.arc(607, 93, 13, 0, Math.PI * 2)
    context.fill()
  }
  // The city's windows along the skyline.
  if (night > 0.2) {
    context.fillStyle = `rgba(255, 214, 140, ${0.75 * Math.min(1, (night - 0.2) / 0.5)})`
    for (let index = 0; index < 90; index++) {
      const x = SKY.left + 6 + ((index * 89) % (SKY.right - SKY.left - 12))
      const y = SKY.horizonY - 6 - ((index * 37) % 64)
      context.fillRect(x, y, 2, 3)
    }
  }
  context.restore()
}

// ---------------------------------------------------------------------------
// Containers: regions of sky, not clouds
// ---------------------------------------------------------------------------

/** What the columns beside the VPC hold (Levels 11 and 12), under each. */
function drawColumnCaptions(context: CanvasRenderingContext2D, scene: Scene): void {
  const under = (column: Rect, text: string) =>
    caption(
      context,
      text,
      column.x + column.width / 2,
      column.y + column.height + 12,
      11,
      'center',
      '#57536a',
    )
  if (hasEdge(scene)) under(EDGE_COLUMN, 'Outside the VPC · global: the edge')
  if (hasRegionColumn(scene)) under(REGION_COLUMN, 'Outside the VPC · in the Region')
}

function drawContainers(context: CanvasRenderingContext2D, model: SkyViewModel): void {
  const { scene, layout } = model
  const vpc = layout.vpc

  // The edge column (Level 12): global services, outside the VPC and every Region.
  if (hasEdge(scene)) {
    context.save()
    context.strokeStyle = 'rgba(87, 83, 106, 0.55)'
    context.lineWidth = 1.2
    context.setLineDash([2, 5])
    roundedRectPath(context, EDGE_COLUMN, 12)
    context.stroke()
    context.restore()
  }
  // The Regional column (Level 11, ADR 0027): services outside the VPC, in the Region.
  if (hasRegionColumn(scene)) {
    context.save()
    context.strokeStyle = 'rgba(87, 83, 106, 0.55)'
    context.lineWidth = 1.2
    context.setLineDash([2, 5])
    roundedRectPath(context, REGION_COLUMN, 12)
    context.stroke()
    context.restore()
  }

  // Band labels at the edge of the sky, in plain words, lettered up the margin.
  // Each one is shrunk if need be so it never runs past its own band.
  const bandLabel = (text: string, top: number, bottom: number) => {
    context.save()
    context.font = `12px ${CAPTION_FONT}`
    const room = bottom - top - 8
    const size = Math.max(9, Math.min(12, (12 * room) / context.measureText(text).width))
    context.translate(SKY.left + 14, (top + bottom) / 2)
    context.rotate(-Math.PI / 2)
    caption(context, text, 0, 0, size, 'center', '#4c5878')
    context.restore()
  }
  bandLabel(BAND_LABELS.high, SKY.high.top, SKY.high.bottom)
  bandLabel(BAND_LABELS.mid, SKY.mid.top, SKY.mid.bottom)
  bandLabel(BAND_LABELS.low, SKY.low.top, SKY.low.bottom)
  // The ground has no label (Simon, 16 December 2026): Professor Oktas's introduction will
  // say that the Cloudlings on it are the internet, as Level 1's first step does.

  // The VPC: an atlas-style dashed border with a hand-lettered caption and leader line.
  context.save()
  context.strokeStyle = '#6a6578'
  context.lineWidth = 1.8
  context.setLineDash([9, 6])
  roundedRectPath(context, vpc, 14)
  context.stroke()
  context.setLineDash([])
  context.lineWidth = 1
  context.beginPath()
  // From the caption to the border. One that has moved to clear another has no room for it.
  const { vpcLabel } = layout
  if (vpcLabel.x + vpcLabel.width === vpc.x + vpc.width - 82) {
    context.moveTo(vpc.x + vpc.width - 74, vpc.y - 11)
    context.lineTo(vpc.x + vpc.width - 48, vpc.y)
  }
  context.stroke()
  context.restore()
  // The address range can be clicked to learn what the /16 means: dotted underline and an "i".
  const cidrText = `VPC ${scene.vpc.cidr}`
  const cidrRight = vpcLabel.x + vpcLabel.width - 18
  caption(context, cidrText, cidrRight, vpc.y - 14, 13, 'right')
  context.save()
  context.font = `13px ${CAPTION_FONT}`
  const cidrWidth = context.measureText(cidrText).width
  context.strokeStyle = lampLit ? 'rgba(214, 220, 240, 0.7)' : 'rgba(61, 58, 72, 0.6)'
  context.lineWidth = 1
  context.setLineDash([2, 2])
  context.beginPath()
  context.moveTo(cidrRight - cidrWidth, vpc.y - 5)
  context.lineTo(cidrRight, vpc.y - 5)
  context.stroke()
  context.setLineDash([])
  context.beginPath()
  context.arc(cidrRight + 10, vpc.y - 14, 6.5, 0, Math.PI * 2)
  context.fillStyle = lampLit ? 'rgba(14, 20, 46, 0.85)' : 'rgba(246, 239, 220, 0.95)'
  context.fill()
  context.stroke()
  context.restore()
  caption(context, 'i', cidrRight + 10, vpc.y - 14, 11, 'center')

  // Availability Zones: two columns separated by a faint dotted line.
  context.save()
  context.strokeStyle = 'rgba(90, 86, 104, 0.45)'
  context.setLineDash([2, 5])
  context.beginPath()
  context.moveTo(vpc.x + vpc.width / 2, vpc.y + 8)
  context.lineTo(vpc.x + vpc.width / 2, vpc.y + vpc.height - 8)
  context.stroke()
  context.restore()
  caption(context, 'Availability Zone a', vpc.x + vpc.width * 0.25, vpc.y, 11)
  caption(context, 'Availability Zone b', vpc.x + vpc.width * 0.75, vpc.y, 11)

  for (const subnet of scene.subnets) {
    const rect = layout.subnets[subnet.id]
    if (!rect) continue
    // Public and private subnets are tinted differently. "Public" follows the route
    // table, so a low-band subnet takes the public tint the moment its route is added.
    const isPublic = isPublicSubnet(scene, subnet)
    context.save()
    context.fillStyle = isPublic ? SUBNET_TINT.public : SUBNET_TINT.private
    roundedRectPath(context, rect, 9)
    context.fill()
    // The NACL: a ribbon on the boundary of the subnet cell it guards. A custom ACL's
    // ribbon is drawn stronger than the default ACL's, so its subnets can be seen.
    const acl = scene.networkAcls.find((candidate) => candidate.id === subnet.networkAclId)
    const custom = acl !== undefined && !acl.isDefault
    const corners: Point[] = [
      { x: rect.x, y: rect.y },
      { x: rect.x + rect.width, y: rect.y },
      { x: rect.x + rect.width, y: rect.y + rect.height },
      { x: rect.x, y: rect.y + rect.height },
    ]
    const ribbon = corners.every((corner, index) =>
      drawArtBetween(context, 'construct.nacl-ribbon', corner, corners[(index + 1) % 4]!, {
        // The default ACL's lets everything through: a thread, not a rope.
        alpha: custom ? 0.85 : 0.45,
        scale: custom ? 0.75 : 0.5,
      }),
    )
    if (!ribbon) {
      context.strokeStyle = custom ? 'rgba(176, 96, 24, 0.95)' : 'rgba(166, 112, 44, 0.55)'
      context.lineWidth = custom ? 3 : 2
      context.setLineDash(custom ? [14, 3, 3, 3] : [12, 3, 2, 3])
      context.stroke()
    }
    context.restore()
  }
}

/**
 * Each subnet's name, and its custom network ACL's name, along the top of its cell, and
 * whether it is public along the bottom. They are drawn after the clouds and the city, so a security group's outline that reaches the top of a
 * busy cell (Level 10's servers, sitting high above their storage) passes under the
 * labels' halo instead of through the letters.
 */
function drawSubnetLabels(context: CanvasRenderingContext2D, model: SkyViewModel): void {
  const { scene, layout } = model
  for (const subnet of scene.subnets) {
    const rect = layout.subnets[subnet.id]
    if (!rect) continue
    const acl = scene.networkAcls.find((candidate) => candidate.id === subnet.networkAclId)
    if (acl !== undefined && !acl.isDefault)
      caption(
        context,
        `network ACL: ${acl.name}`,
        rect.x + rect.width - 8,
        rect.y + 10,
        10,
        'right',
        '#8a4b12',
      )
    caption(context, subnet.name, rect.x + 8, rect.y + 10, 11, 'left', '#57536a')
    // A road to S3 is a fact about routing too: every private subnet whose table has it says so.
    const endpoint = endpointLabel(scene, layout, subnet)
    if (endpoint)
      caption(
        context,
        endpoint,
        rect.x + rect.width - 8,
        rect.y + (acl !== undefined && !acl.isDefault ? 23 : 10),
        10,
        'right',
        '#3c4a78',
      )
    if (subnet.band === 'low') {
      // "Public" is a fact about routing, so the label follows the route table. It sits
      // in the corner away from the middle of the VPC, where a load balancer spanning
      // both zones keeps its own caption.
      const outerRight = rect.x + rect.width / 2 > layout.vpc.x + layout.vpc.width / 2
      const narrow = layout.vpc.width < SKY.vpc.width
      caption(
        context,
        isPublicSubnet(scene, subnet)
          ? narrow
            ? '✓ public'
            : '✓ public: routes to the Internet Gateway'
          : narrow
            ? 'not public yet'
            : 'not public yet: no internet route',
        outerRight ? rect.x + rect.width - 8 : rect.x + 8,
        rect.y + rect.height - 9,
        10,
        outerRight ? 'right' : 'left',
        isPublicSubnet(scene, subnet) ? '#2f6b3a' : '#8a5a2b',
      )
    }
  }
}

// ---------------------------------------------------------------------------
// Connections between clouds
// ---------------------------------------------------------------------------

/**
 * The pipe's caption, drawn after the clouds: under its mouth, on two lines, clear of a server
 * in the middle of the subnet beside it; or, on the long pipe that crosses Level 11's middle
 * column, lettered on the glass itself.
 */
function drawTubeCaption(context: CanvasRenderingContext2D, model: SkyViewModel): void {
  const tube = tubeOf(model.scene, model.layout)
  if (!tube) return
  const { x, y } = tube.from
  const colour = '#3c4a78'
  if (tube.to.x - x > 200) caption(context, 'S3 gateway endpoint', x + 118, y, 11, 'center', colour)
  else
    ['S3 gateway', 'endpoint'].forEach((line, index) =>
      caption(context, line, x - 16, y + 24 + index * 13, 11, 'right', colour),
    )
}

/**
 * The buckets' glass (ADR 0068), over their clouds: the gateway endpoint's pipe, and a bell
 * jar over each bucket with Block Public Access on.
 */
function drawGlass(context: CanvasRenderingContext2D, model: SkyViewModel): void {
  const { scene, layout } = model
  const buckets = resourcesOfKind(scene, 's3-bucket')
  const tube = tubeOf(scene, layout)
  const down = buckets[0] ? jarOver(scene, layout, buckets[0].id) : null
  // The jar is lowered over the pipe and seals round it as it lands.
  const landed = (id: string) =>
    model.reducedMotion || model.time - (model.jarsMoved[id] ?? -Infinity) >= JAR_MOVES
  if (tube) drawTube(context, tube)
  for (const bucket of buckets) {
    const rect = layout.clouds[bucket.id]
    if (!rect) continue
    const since = model.reducedMotion
      ? Infinity
      : model.time - (model.jarsMoved[bucket.id] ?? -Infinity)
    const at = jarAt(bucket.blockPublicAccess, since)
    if (!at) continue
    const jar = jarAround(rect)
    drawBellJar(
      context,
      { ...jar, y: jar.y - at.lifted * 130 },
      { alpha: at.alpha, glow: jarGlow(model, bucket.id), knob: !isShortBucket(rect) },
    )
  }
  // The flange is outside the glass.
  if (tube && down && buckets[0] && landed(buckets[0].id)) drawFlange(context, tube, down)
}

/** How brightly a bucket's jar shines: it has just turned an anonymous kite away. */
function jarGlow(model: SkyViewModel, bucketId: string): number {
  let glow = 0
  if (model.reducedMotion) return glow
  for (const script of model.scripts) {
    if (script.stoppedBy !== 'block-public-access') continue
    if (script.kiteRun.kite.destinationId !== bucketId) continue
    const since = model.elapsed - script.startAt - script.endingAt + JAR_GLOW_LEAD
    if (since >= 0 && since < JAR_GLOW) glow = Math.max(glow, 1 - since / JAR_GLOW)
  }
  return glow
}
/** The jar lights up as the kite reaches it, a moment before the ending starts. */
const JAR_GLOW_LEAD = 230
const JAR_GLOW = 900

/** Ripples where this kite's traffic has just gone through a jar's glass, not by the pipe. */
function drawRipples(context: CanvasRenderingContext2D, model: SkyViewModel, script: KiteScript) {
  if (model.reducedMotion || !Number.isFinite(model.elapsed)) return
  const { scene, layout } = model.flown
  const jars = resourcesOfKind(scene, 's3-bucket').flatMap((bucket) => {
    const jar = jarOver(scene, layout, bucket.id)
    return jar ? [jar] : []
  })
  if (jars.length === 0) return
  const tube = tubeOf(scene, layout)
  let after = frameAt(script, model.elapsed)
  if (after.phase === 'done' && after.endingProgress >= 1) return
  for (let ago = RIPPLE_STEP; ago <= RIPPLE_MS; ago += RIPPLE_STEP) {
    const before = frameAt(script, model.elapsed - ago)
    if (before.phase === 'waiting') return
    for (const jar of jars) {
      if (contains(jar, before.position) === contains(jar, after.position)) continue
      if (before.carrier === 'kite' && after.carrier === 'kite') continue
      const at = borderCrossing(jar, before.position, after.position, 'enter')
      if (tube && Math.abs(at.y - tube.from.y) < 14) continue
      drawRipple(context, at, ago / RIPPLE_MS)
    }
    after = before
  }
}
const RIPPLE_STEP = 40

function drawConnections(context: CanvasRenderingContext2D, model: SkyViewModel): void {
  const { scene, layout } = model
  context.save()
  context.lineCap = 'round'
  for (const loadBalancer of resourcesOfKind(scene, 'load-balancer')) {
    const from = layout.clouds[loadBalancer.id]
    for (const targetId of loadBalancer.targetIds) {
      const to = layout.clouds[targetId]
      if (!from || !to) continue
      // A wisp bridge: the two clouds are joined.
      const start = {
        x: Math.min(Math.max(centreOf(to).x, from.x + 30), from.x + from.width - 30),
        y: from.y + 14,
      }
      const end = { x: centreOf(to).x, y: to.y + to.height - 6 }
      for (const [width, colour] of [
        [9, 'rgba(255,255,255,0.75)'],
        [1.2, 'rgba(85,82,95,0.5)'],
      ] as const) {
        context.lineWidth = width
        context.strokeStyle = colour
        context.setLineDash(width > 2 ? [] : [3, 5])
        context.beginPath()
        context.moveTo(start.x, start.y)
        context.bezierCurveTo(start.x - 14, start.y - 20, end.x + 14, end.y + 20, end.x, end.y)
        context.stroke()
      }
    }
  }
  // The edge's origin (Level 12): a fine line from a distribution up to the bucket it
  // serves from, solid with origin access control, dashed and faint without it.
  for (const distribution of resourcesOfKind(scene, 'cloudfront-distribution')) {
    const from = layout.clouds[distribution.id]
    const to = distribution.originBucketId ? layout.clouds[distribution.originBucketId] : undefined
    if (!from || !to) continue
    // From the top of the distribution up to the bucket's left side, a little above it:
    // the edge asks the origin from below. The caption sits above the distribution, clear
    // of the bucket's.
    const start = { x: from.x + from.width * 0.7, y: from.y + 6 }
    const end = {
      x: to.x + 16,
      y: Math.min(to.y + to.height - 14, Math.max(to.y + 20, from.y - 30)),
    }
    context.lineWidth = distribution.originAccessControl ? 1.6 : 1.2
    context.strokeStyle = distribution.originAccessControl
      ? 'rgba(63, 111, 181, 0.7)'
      : 'rgba(85, 82, 95, 0.4)'
    context.setLineDash(distribution.originAccessControl ? [] : [3, 5])
    context.beginPath()
    context.moveTo(start.x, start.y)
    context.bezierCurveTo(start.x, start.y - 40, end.x - 40, end.y, end.x, end.y)
    context.stroke()
    context.setLineDash([])
    caption(
      context,
      distribution.originAccessControl ? 'origin access control' : 'no origin access control',
      from.x + from.width / 2 - 16,
      from.y - 10,
      10,
      'center',
      distribution.originAccessControl ? '#2f5d93' : '#7a6f62',
    )
  }
  // A cirrus thread from a role down to whatever wears it.
  context.setLineDash([])
  context.lineWidth = 1.3
  context.strokeStyle = 'rgba(96, 116, 176, 0.9)'
  // And from a user pool down to the load balancer that signs people in with it (Level 10).
  for (const loadBalancer of resourcesOfKind(scene, 'load-balancer')) {
    const pool = loadBalancer.signInUserPoolId
      ? layout.clouds[loadBalancer.signInUserPoolId]
      : undefined
    const to = layout.clouds[loadBalancer.id]
    if (!pool || !to) continue
    const start = { x: centreOf(pool).x, y: pool.y + pool.height - 6 }
    const end = { x: centreOf(to).x + 40, y: to.y + 8 }
    if (drawArtBetween(context, 'construct.cirrus-thread', start, end)) continue
    context.beginPath()
    context.moveTo(start.x, start.y)
    context.bezierCurveTo(start.x + 10, start.y + 40, end.x - 20, end.y - 40, end.x, end.y)
    context.stroke()
  }
  for (const instance of resourcesOfKind(scene, 'ec2-instance')) {
    const role = instance.roleId ? layout.clouds[instance.roleId] : undefined
    const to = layout.clouds[instance.id]
    if (!role || !to) continue
    const start = { x: centreOf(role).x, y: role.y + role.height - 6 }
    const end = { x: centreOf(to).x, y: to.y + 6 }
    if (drawArtBetween(context, 'construct.cirrus-thread', start, end)) continue
    context.beginPath()
    context.moveTo(start.x, start.y)
    context.bezierCurveTo(start.x + 10, start.y + 30, end.x - 20, end.y - 30, end.x, end.y)
    context.stroke()
  }
  context.restore()
}

// ---------------------------------------------------------------------------
// Clouds
// ---------------------------------------------------------------------------

const OUTLINE_STYLES: { colour: string; dash: number[] }[] = [
  { colour: '#3f6fb5', dash: [6, 4] },
  { colour: '#b0622f', dash: [2, 4] },
  { colour: '#3f8a52', dash: [11, 3, 2, 3] },
  { colour: '#8a4fa0', dash: [1, 3] },
]

/** A cloud's red when compromised, or grey when failing: these tint its emblem too. */
function stateTint(
  resource: Resource,
  compromised: boolean,
  failing = false,
): string[] | undefined {
  if (compromised) return [RED_TINT]
  if (resource.kind === 'ec2-instance' && !resource.healthy) return [GREY_TINT]
  if (failing) return [GREY_TINT]
  return undefined
}

function tintFor(resource: Resource, compromised: boolean, failing = false): string[] {
  const state = stateTint(resource, compromised, failing)
  if (state) return state
  const band = bandOf(resource)
  // The S3 cloud shades through all three blues, top to bottom.
  if (band === 'vertical') return [BAND_TINT.high, BAND_TINT.mid, BAND_TINT.low]
  // Messaging is rain cloud: a slate grey-blue (brief, Section 6: nimbostratus).
  if (resource.kind === 'sns-topic' || resource.kind === 'sqs-queue') return [RAIN_TINT]
  // The alarm's plate hangs on the weather station's post, so it keeps its own colours,
  // as the station does: Simon's cream enamel and brass (ADR 0053).
  if (band === 'station') return [UNTINTED]
  // The rest of the Regional column: the mid band's blue.
  if (band === 'regional') return [BAND_TINT.mid]
  // The edge's fog: the palest blue, nearest the ground.
  if (band === 'edge') return [BAND_TINT.low]
  return [BAND_TINT[band]]
}

function drawPadlock(context: CanvasRenderingContext2D, x: number, y: number): void {
  if (drawArtAt(context, 'ui.padlock', { x, y })) return
  context.save()
  context.strokeStyle = PENCIL
  context.fillStyle = '#e9e2cf'
  context.lineWidth = 1.3
  context.beginPath()
  context.arc(x, y - 4, 4, Math.PI, 0)
  context.stroke()
  context.beginPath()
  context.roundRect(x - 6, y - 4, 12, 9, 2)
  context.fill()
  context.stroke()
  context.restore()
}

/**
 * Where the rays of a changed cloud start, and which way each points: all round it, just
 * outside its edge, however long it is. They used to stand on a circle as wide as the cloud's
 * longest side, which for a fleet across both zones threw them over the whole sky (Simon's
 * "peculiar" glitch on Level 5, 29 December 2026).
 */
export function sunRays(rect: Rect): { from: Point; towards: Point }[] {
  const centre = centreOf(rect)
  const long = Math.max(rect.width, rect.height) > 2.2 * Math.min(rect.width, rect.height)
  if (!long) {
    // Round a cloud of ordinary shape, ten rays on an ellipse.
    return Array.from({ length: 10 }, (_, ray) => {
      const angle = (ray / 10) * Math.PI * 2
      const towards = { x: Math.cos(angle), y: Math.sin(angle) }
      return {
        from: {
          x: centre.x + towards.x * (rect.width / 2 + 2),
          y: centre.y + towards.y * (rect.height / 2 + 2),
        },
        towards,
      }
    })
  }
  // Along the sides of a long one, about one every 60 pixels, and out from its corners.
  const rays: { from: Point; towards: Point }[] = []
  const across = Math.max(1, Math.round(rect.width / 60))
  const down = Math.max(1, Math.round(rect.height / 60))
  for (const side of [-1, 1]) {
    for (let index = 0; index < across; index++) {
      const x = rect.x + ((index + 0.5) / across) * rect.width
      rays.push({
        from: { x, y: centre.y + side * (rect.height / 2 + 4) },
        towards: { x: 0, y: side },
      })
    }
    for (let index = 0; index < down; index++) {
      const y = rect.y + ((index + 0.5) / down) * rect.height
      rays.push({
        from: { x: centre.x + side * (rect.width / 2 + 4), y },
        towards: { x: side, y: 0 },
      })
    }
    for (const end of [-1, 1])
      rays.push({
        from: {
          x: centre.x + side * (rect.width / 2 + 2),
          y: centre.y + end * (rect.height / 2 + 2),
        },
        towards: { x: side * Math.SQRT1_2, y: end * Math.SQRT1_2 },
      })
  }
  return rays
}

function drawSunRays(context: CanvasRenderingContext2D, rect: Rect, strength: number): void {
  // Rays make the "change took effect" cue readable without relying on its gold colour.
  context.save()
  context.strokeStyle = `rgba(214, 160, 30, ${0.8 * strength})`
  context.lineWidth = 2
  context.lineCap = 'round'
  const length = 10 + 10 * strength
  for (const { from, towards } of sunRays(rect)) {
    context.beginPath()
    context.moveTo(from.x, from.y)
    context.lineTo(from.x + towards.x * length, from.y + towards.y * length)
    context.stroke()
  }
  context.restore()
}

/**
 * An Auto Scaling group: one small cloud per instance, each half of the fleet in its
 * own Availability Zone, as AWS balances them. Instances still launching are drawn
 * dashed and faint, filling in as they start; instances being removed fade away;
 * instances in a failed zone are grey and droop until they are replaced. Every instance
 * has its own place, so the fleet can be counted as it grows: 2, 4, 8, 16 (ADR 0012).
 * `slotsPerZone` is how many places each half keeps: enough for the most instances a
 * zone can hold in this level.
 */
function drawFleet(
  context: CanvasRenderingContext2D,
  rect: Rect,
  view: FleetView,
  slotsPerZone: number,
  look: { tint: string[]; sunlight: number; opacity: number },
  time: number,
): void {
  // The fleet's outline: a soft rounded patch, so an empty-looking fleet still reads as one.
  context.save()
  context.strokeStyle = 'rgba(60, 74, 120, 0.35)'
  context.setLineDash([3, 4])
  context.lineWidth = 1.2
  roundedRectPath(context, rect, 14, 0)
  context.stroke()
  context.restore()

  // Never fewer places than instances, so every instance is drawn.
  const perHalf = Math.max(
    1,
    slotsPerZone,
    fleetMembers(view.zones.a).length,
    fleetMembers(view.zones.b).length,
  )
  const halfWidth = rect.width / 2 - 8
  const aspect = FLEET_INSTANCE_SIZE.height / FLEET_INSTANCE_SIZE.width
  let best = { columns: 1, rows: perHalf, width: 0, height: 0 }
  for (let columns = 1; columns <= perHalf; columns++) {
    const rows = Math.ceil(perHalf / columns)
    const width = Math.floor(
      Math.min(FLEET_INSTANCE_SIZE.width, (halfWidth - (columns - 1) * 6) / columns),
    )
    const height = Math.floor(Math.min(width * aspect, (rect.height - 10 - (rows - 1) * 4) / rows))
    if (Math.min(width, height / aspect) > Math.min(best.width, best.height / aspect))
      best = { columns, rows, width, height }
  }
  const { columns, rows, width, height } = best
  const gridWidth = columns * width + (columns - 1) * 6
  const gridHeight = rows * height + (rows - 1) * 4
  for (const zone of ['a', 'b'] as const) {
    // One cloudlet per instance (fleetMembers): the picture counts what the group counts.
    fleetMembers(view.zones[zone]).forEach((kind, slot) => {
      const halfLeft = zone === 'a' ? rect.x + 4 : rect.x + rect.width / 2 + 4
      const x = halfLeft + (halfWidth - gridWidth) / 2 + (slot % columns) * (width + 6)
      const y = rect.y + (rect.height - gridHeight) / 2 + Math.floor(slot / columns) * (height + 4)
      if (kind === 'launching') {
        context.save()
        context.strokeStyle = 'rgba(60, 74, 120, 0.8)'
        context.setLineDash([3, 3])
        context.lineWidth = 1.2
        roundedRectPath(context, { x, y, width, height }, 8, 0)
        context.stroke()
        context.restore()
        drawCloud(context, 'cloudlet', x, y, width, height, {
          ...look,
          art: 'cloud.altocumulus.fleet-instance',
          opacity: look.opacity * (0.15 + 0.45 * view.launchProgress),
        })
      } else if (kind === 'failed' || kind === 'terminating') {
        // Unhealthy in a failed zone: grey and drooping, until the group replaces it.
        const droop = 4 + (time > 0 ? Math.sin(time / 700 + slot) : 0)
        drawCloud(context, 'cloudlet', x, y + droop, width, height, {
          ...look,
          art: 'cloud.altocumulus.fleet-instance',
          tint: [GREY_TINT],
          opacity: look.opacity * (kind === 'terminating' ? 1 - view.leaveFade : 0.85),
        })
      } else {
        drawCloud(context, 'cloudlet', x, y, width, height, {
          ...look,
          art: 'cloud.altocumulus.fleet-instance',
          opacity: look.opacity * (kind === 'leaving' ? 1 - view.leaveFade : 1),
        })
      }
    })
  }
}

/** A database copy's two-line caption, beside its cloud on the side away from the zone divider. */
function databaseCaption(
  context: CanvasRenderingContext2D,
  rect: Rect,
  zone: AvailabilityZone,
  lines: [string, string],
  colour: string,
  secondColour: string = colour,
): void {
  const side = databaseCaptionSide(zone)
  let x = side === 'left' ? rect.x - 14 : rect.x + rect.width + 14
  const align = side === 'left' ? 'right' : 'left'
  const middle = rect.y + rect.height / 2
  let sizes = [12, 11]
  // Zone a's caption reads leftwards. In a narrowed VPC (Level 12's edge column) the sky's
  // edge comes close: there it is a size smaller, and moves in, up to the cloud's side.
  if (side === 'left') {
    const widest = (size: number) => {
      context.save()
      context.font = `${size}px ${CAPTION_FONT}`
      const width = Math.max(...lines.map((line) => context.measureText(line).width))
      context.restore()
      return width
    }
    const edge = SKY.left + 4
    if (x - widest(12) < edge) {
      sizes = [10, 10]
      x = Math.min(rect.x - 2, Math.max(x, edge + widest(10)))
    }
  }
  caption(context, lines[0], x, middle - 7, sizes[0], align, colour)
  caption(context, lines[1], x, middle + 8, sizes[1], align, secondColour)
}

/**
 * An RDS database (ADR 0014): its primary as a flat altostratus in its subnet and, with
 * Multi-AZ, its standby as a fainter one in the other zone, joined by a wisp bridge (the
 * grammar's "connected"). During a failover, lightning arcs from the failed primary to
 * the standby, which wakes up as it takes over (the grammar's "failover"). A copy in a
 * failed zone is grey and droops.
 */
function drawDatabase(
  context: CanvasRenderingContext2D,
  model: SkyViewModel,
  database: RdsDatabase,
  locked: boolean,
): void {
  const { scene, layout } = model
  const record = model.crowd
  const flying = record !== null && model.crowd !== null && crowdFrameAt(record, model.runTime)
  const view = flying && record ? databaseViewAt(record, database.id, model.runTime) : null
  const authoredZone =
    scene.subnets.find((subnet) => subnet.id === database.primarySubnetId)?.availabilityZone ?? 'a'
  const otherZone: AvailabilityZone = authoredZone === 'a' ? 'b' : 'a'
  const primaryZone = view?.primaryZone ?? authoredZone
  const standbyZone = view ? view.standbyZone : database.multiAz ? otherZone : null
  const lostZone = view?.lostZone ?? null
  const down = outageZones(model)
  const bob = model.reducedMotion ? 0 : Math.sin(model.time / 900 + 3) * 1.5
  const look = {
    tint: [BAND_TINT.mid],
    sunlight: 0,
    opacity: locked ? 0.62 : 1,
    art: 'cloud.altostratus.rds-database' as const,
  }
  const primary = databaseRect(scene, layout, database, primaryZone)
  const standby = standbyZone ? databaseRect(scene, layout, database, standbyZone) : null
  const lost =
    lostZone && lostZone !== primaryZone ? databaseRect(scene, layout, database, lostZone) : null
  const failingOver = view?.status === 'failing-over'
  const waking = failingOver ? (view?.failover ?? 0) : 0

  // Encrypted at rest: primary and standby wear the key's halo (their storage both is).
  const protection = protectionOf(scene, database)
  if (protection)
    for (const copy of [primary, standby])
      if (copy) drawHalo(context, copy, protection, model.time, model.reducedMotion)

  // The wisp bridge between primary and standby: they are kept in step.
  if (primary && standby && !failingOver) {
    drawWispBridge(context, centreOf(primary), centreOf(standby), model.time, model.reducedMotion)
  }

  // A copy that was lost with its zone: grey and drooping.
  if (lost) {
    drawCloud(context, 'altostratus', lost.x, lost.y + 6, lost.width, lost.height, {
      ...look,
      tint: [GREY_TINT],
    })
    databaseCaption(context, lost, lostZone!, ['lost with', `AZ ${lostZone!}`], '#57536a')
  }

  if (standby) {
    // During a failover the standby wakes: from faint to solid as it takes over.
    drawCloud(context, 'altostratus', standby.x, standby.y + bob, standby.width, standby.height, {
      ...look,
      opacity: look.opacity * (0.42 + 0.58 * waking),
    })
    databaseCaption(
      context,
      standby,
      standbyZone!,
      failingOver ? ['standby:', 'taking over…'] : ['standby', '(Multi-AZ)'],
      failingOver ? '#7a5a12' : '#3c4a78',
    )
  }

  if (primary) {
    const primaryDown =
      view?.status === 'unavailable' || failingOver || (down.includes(primaryZone) && !view)
    const y = primary.y + (primaryDown ? 6 : bob)
    drawCloud(context, 'altostratus', primary.x, y, primary.width, primary.height, {
      ...look,
      tint: primaryDown ? [GREY_TINT] : look.tint,
    })
    // Its security group's pencilled outline goes where the primary is.
    database.securityGroupIds.forEach((groupId: string, layer: number) => {
      const style =
        OUTLINE_STYLES[
          scene.securityGroups.findIndex((group) => group.id === groupId) % OUTLINE_STYLES.length
        ]
      if (!style) return
      context.save()
      context.strokeStyle = style.colour
      context.lineWidth = 1.7
      context.setLineDash(style.dash)
      roundedRectPath(context, { ...primary, y }, 14, 6 + layer * 5)
      context.stroke()
      context.restore()
    })
    const state =
      view?.status === 'unavailable'
        ? 'down'
        : failingOver
          ? 'failing over'
          : database.multiAz || standbyZone
            ? 'primary'
            : 'single-AZ'
    // A level about zones failing says how the database survives one; any other says
    // how its data is protected at rest.
    const aboutZones = model.level.events.some((event) => event.kind === 'az-failure')
    databaseCaption(
      context,
      { ...primary, y },
      primaryZone,
      [database.name, aboutZones ? state : (encryptionCaption(scene, database) ?? state)],
      primaryDown ? '#9b2c22' : PENCIL,
      aboutZones ? undefined : protection?.text,
    )
    if (locked) drawPadlock(context, primary.x + primary.width - 2, y + 4)
  }

  // Failover: lightning arcs between the clouds, from the failed primary to the standby.
  if (failingOver && primary && standby && !model.reducedMotion) {
    const flicker = Math.sin(model.time / 37) > -0.2
    if (flicker)
      drawLightning(context, centreOf(primary), centreOf(standby), model.time, 0.9, 'cloud')
  }
}

/** A wisp bridge: a soft, slightly wavy band joining two clouds that are connected. */
function drawWispBridge(
  context: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  time: number,
  still: boolean,
): void {
  if (drawArtBetween(context, 'construct.wisp-bridge', from, to, { time: still ? 0 : time })) return
  context.save()
  context.strokeStyle = 'rgba(255, 255, 255, 0.75)'
  context.lineCap = 'round'
  for (let strand = 0; strand < 3; strand++) {
    const wave = still ? 0 : Math.sin(time / 800 + strand * 2) * 4
    context.lineWidth = 4 - strand
    context.beginPath()
    context.moveTo(from.x, from.y + strand * 3)
    context.quadraticCurveTo(
      (from.x + to.x) / 2,
      (from.y + to.y) / 2 - 16 + wave + strand * 4,
      to.x,
      to.y + strand * 3,
    )
    context.stroke()
  }
  context.restore()
}

/** A jagged lightning bolt from one point to another, with a soft glow. Deterministic. */
function drawLightning(
  context: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  time: number,
  strength: number,
  /** Sky to ground (an Availability Zone failing) or cloud to cloud (a failover). */
  kind: 'ground' | 'cloud',
): void {
  const art = kind === 'ground' ? 'effect.lightning.ground' : 'effect.lightning.cloud'
  if (drawArtBetween(context, art, from, to, { time, alpha: strength })) return
  const steps = 9
  const points: Point[] = [from]
  const seed = Math.floor(time / 90)
  for (let step = 1; step < steps; step++) {
    const along = step / steps
    const jitter = Math.sin(seed * 12.9898 + step * 78.233) * 43758.5453
    const offset = (jitter - Math.floor(jitter) - 0.5) * 26
    const dx = to.x - from.x
    const dy = to.y - from.y
    const length = Math.hypot(dx, dy) || 1
    points.push({
      x: from.x + dx * along + (-dy / length) * offset,
      y: from.y + dy * along + (dx / length) * offset,
    })
  }
  points.push(to)
  context.save()
  context.lineJoin = 'round'
  for (const [width, colour] of [
    [9, `rgba(255, 244, 170, ${0.35 * strength})`],
    [3.2, `rgba(255, 250, 220, ${strength})`],
  ] as const) {
    context.strokeStyle = colour
    context.lineWidth = width
    context.beginPath()
    points.forEach((point, index) =>
      index === 0 ? context.moveTo(point.x, point.y) : context.lineTo(point.x, point.y),
    )
    context.stroke()
  }
  context.restore()
}

/** The zones down at this moment of a crowd run; none outside a run. */
function outageZones(model: SkyViewModel): AvailabilityZone[] {
  return model.crowd && crowdFrameAt(model.crowd, model.runTime)
    ? outageAt(model.crowd, model.runTime).zones
    : []
}

/**
 * An Availability Zone failing (ADR 0014): lightning strikes the ground over its column
 * as it fails, and while it is down the column is washed grey, its clouds greyed, with
 * a caption in words. The grammar's "outage or AZ failure".
 */
function drawOutage(context: CanvasRenderingContext2D, model: SkyViewModel): void {
  if (!model.crowd || !crowdFrameAt(model.crowd, model.runTime)) return
  const { zones, strike, struck } = outageAt(model.crowd, model.runTime)
  for (const zone of zones) {
    const cells = model.scene.subnets
      .filter((subnet) => subnet.availabilityZone === zone)
      .map((subnet) => model.layout.subnets[subnet.id])
      .filter((rect): rect is Rect => rect !== undefined)
    if (cells.length === 0) continue
    const left = Math.min(...cells.map((rect) => rect.x))
    const right = Math.max(...cells.map((rect) => rect.x + rect.width))
    const top = Math.min(...cells.map((rect) => rect.y))
    const bottom = Math.max(...cells.map((rect) => rect.y + rect.height))
    context.save()
    context.fillStyle = 'rgba(96, 98, 112, 0.36)'
    context.fillRect(left, top, right - left, bottom - top)
    context.restore()
    // Above the VPC, over its column, where it does not cover the clouds it is about.
    caption(
      context,
      `⚡ Availability Zone ${zone} is down`,
      (left + right) / 2,
      model.layout.vpc.y - 20,
      14,
      'center',
      '#2b2b38',
    )
    if (struck.includes(zone) && strike > 0 && !model.reducedMotion) {
      // Cloud to ground: from the sky above the column down to the ground.
      const x = (left + right) / 2
      drawLightning(
        context,
        { x: x - 30, y: SKY.high.top },
        { x: x + 20, y: SKY.groundY - 40 },
        model.time,
        strike,
        'ground',
      )
      drawLightning(
        context,
        { x: x + 40, y: top },
        { x: x - 50, y: SKY.groundY - 60 },
        model.time + 300,
        strike * 0.7,
        'ground',
      )
      context.save()
      context.fillStyle = `rgba(255, 255, 240, ${0.22 * strike})`
      context.fillRect(SKY.left, 0, SKY.right - SKY.left, SKY.groundY)
      context.restore()
    }
  }
}

/**
 * KMS halos (brief, Section 6: "resources encrypted with a key show a matching faint
 * halo"). Each customer managed key has its own colour, worn by the key itself and by
 * every bucket or database encrypted with it, so one key protecting two stores reads as
 * two matching halos. An AWS managed key (aws/s3, aws/rds) gives a fainter, dashed grey
 * halo; SSE-S3 and an unencrypted database give none. The caption under each says the
 * same in words, so colour is never the only signal.
 */
const KEY_COLOURS = [
  { halo: '#c08a1e', text: '#7a5410' },
  { halo: '#7b5fc4', text: '#4f3a8f' },
  { halo: '#2f8a7a', text: '#1f5d52' },
] as const
const AWS_MANAGED = { halo: '#6f7784', text: '#57536a' } as const

type Protection = { colour: string; text: string; customer: boolean; keyName: string }

export function protectionOf(scene: Scene, resource: Resource): Protection | null {
  const keyId =
    resource.kind === 's3-bucket'
      ? resource.encryption.kind === 'sse-kms'
        ? resource.encryption.keyId
        : undefined
      : resource.kind === 'rds-database'
        ? resource.encryption.kind === 'kms'
          ? resource.encryption.keyId
          : undefined
        : resource.kind === 'kms-key'
          ? resource.id
          : undefined
  if (keyId === undefined) return null
  if (keyId === null)
    return {
      colour: AWS_MANAGED.halo,
      text: AWS_MANAGED.text,
      customer: false,
      keyName: resource.kind === 's3-bucket' ? 'aws/s3' : 'aws/rds',
    }
  const keys = resourcesOfKind(scene, 'kms-key')
  const index = keys.findIndex((key) => key.id === keyId)
  const key = keys[index]
  const colours = KEY_COLOURS[index % KEY_COLOURS.length]
  if (!key || !colours) return null
  return { colour: colours.halo, text: colours.text, customer: true, keyName: key.name }
}

/** What a bucket's or database's encryption caption says. */
export function encryptionCaption(scene: Scene, resource: Resource): string | null {
  const protection = protectionOf(scene, resource)
  if (resource.kind === 's3-bucket')
    return protection ? `SSE-KMS · ${protection.keyName}` : 'SSE-S3 (S3 managed keys)'
  if (resource.kind === 'rds-database')
    return protection ? `encrypted: ${protection.keyName}` : 'not encrypted'
  return null
}

function drawHalo(
  context: CanvasRenderingContext2D,
  rect: Rect,
  protection: Protection,
  time: number,
  reducedMotion: boolean,
): void {
  const pad = 10
  const around = {
    x: rect.x - pad,
    y: rect.y - pad,
    width: rect.width + pad * 2,
    height: rect.height + pad * 2,
  }
  const breathe = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(time / 1400)
  if (
    drawArt(context, 'construct.kms-halo', around, {
      alpha: (protection.customer ? 0.9 : 0.55) * breathe,
    })
  )
    return
  context.save()
  context.strokeStyle = protection.colour
  context.globalAlpha = (protection.customer ? 0.8 : 0.75) * breathe
  context.lineWidth = protection.customer ? 3 : 2
  if (!protection.customer) context.setLineDash([5, 4])
  context.shadowColor = protection.colour
  context.shadowBlur = protection.customer ? 10 : 0
  const centre = centreOf(around)
  context.beginPath()
  context.ellipse(centre.x, centre.y, around.width / 2, around.height / 2, 0, 0, Math.PI * 2)
  context.stroke()
  context.restore()
}

/** A small key drawn on a KMS key's veil, so it reads as a key before the final art. */
function drawKeyGlyph(context: CanvasRenderingContext2D, at: Point, colour: string): void {
  context.save()
  context.strokeStyle = colour
  context.lineWidth = 2.4
  context.lineCap = 'round'
  context.beginPath()
  context.arc(at.x - 12, at.y, 6, 0, Math.PI * 2)
  context.moveTo(at.x - 6, at.y)
  context.lineTo(at.x + 14, at.y)
  context.moveTo(at.x + 8, at.y)
  context.lineTo(at.x + 8, at.y + 6)
  context.moveTo(at.x + 13, at.y)
  context.lineTo(at.x + 13, at.y + 5)
  context.stroke()
  context.restore()
}

/**
 * Where the smoke lies round a compromised cloud: a little outside it. It is painted as a
 * wide ring, so round a tower (a bucket) it lies about the foot instead of being stretched up.
 */
function smokeRound(rect: Rect): Rect {
  const width = rect.width * 1.24
  const height = Math.min(rect.height * 1.3, width * 0.75)
  const middle = rect.height > rect.width * 1.5 ? rect.y + rect.height * 0.8 : centreOf(rect).y
  return { x: rect.x - rect.width * 0.12, y: middle - height / 2, width, height }
}

function drawClouds(
  context: CanvasRenderingContext2D,
  model: SkyViewModel,
  crowdFrame: CrowdFrame | null,
): void {
  const { scene, layout, time } = model
  // A function failing in this minute of the night is grey (Level 11).
  const night = model.pipeline ? nightFrameAt(model.pipeline, model.nightTime, model.scene) : null
  const failingIds = new Set(night && !night.done ? night.tick.failing : [])
  for (const resource of scene.resources) {
    const rect = layout.clouds[resource.id]
    if (!rect) continue
    const locked = model.lockedIds.includes(resource.id)
    const protection = protectionOf(scene, resource)
    if (resource.kind === 'rds-database') {
      drawDatabase(context, model, resource, locked)
      continue
    }
    if (protection) {
      // Round the cloud, and inside its bell jar if it has one.
      const jar = jarOver(scene, layout, resource.id)
      const ring = jar
        ? { x: jar.x + 18, y: rect.y + 4, width: jar.width - 36, height: rect.height - 16 }
        : rect
      drawHalo(context, ring, protection, time, model.reducedMotion)
    }
    const compromised = model.compromisedIds.includes(resource.id)
    const y = cloudTop(model, resource, rect)

    const started = model.sunlightStartedAt[resource.id]
    const age = started === undefined ? Infinity : time - started
    const sunlight = age < SUNLIGHT_DURATION ? Math.sin((age / SUNLIGHT_DURATION) * Math.PI) : 0
    if (sunlight > 0) drawSunRays(context, jarOver(scene, layout, resource.id) ?? rect, sunlight)

    context.save()
    // Dark, smoky edges, so "compromised" does not depend on the red tint alone: the
    // final art's smoke overlay once it exists, a dark blur until then.
    const smoke =
      compromised && drawArt(context, 'overlay.compromised-smoke', smokeRound({ ...rect, y }))
    if (compromised && !smoke) {
      context.shadowColor = 'rgba(40, 18, 18, 0.9)'
      context.shadowBlur = 16
    }
    const look = {
      tint: tintFor(resource, compromised, failingIds.has(resource.id)),
      emblemTint: stateTint(resource, compromised, failingIds.has(resource.id)),
      sunlight,
      opacity: cloudOpacity(resource, locked),
      art: spriteIdFor(resource, scene, skyExtrasOf(model.level)),
    }
    if (resource.kind === 'auto-scaling-group') {
      // A fleet is a patch of clouds, one per instance, that grows and shrinks. During a
      // crowd run the engine's record says how many are serving, launching and leaving.
      const zones = resource.subnetIds.map(
        (id) => scene.subnets.find((subnet) => subnet.id === id)?.availabilityZone ?? 'a',
      )
      const view = (crowdFrame && model.crowd
        ? fleetViewAt(model.crowd, resource.id, model.runTime)
        : null) ?? {
        serving: runningCount(resource),
        launching: 0,
        launchProgress: 0,
        leaving: 0,
        leaveFade: 0,
        attached: isAttached(scene, resource.id),
        zones: restingZones(resource, scene),
      }
      // Each half keeps room for its share of the maximum; in a level with a storm, for
      // the whole maximum, since every instance may end up in the zone that is left.
      const storm = model.level.events.some((event) => event.kind === 'az-failure')
      const slots = storm ? resource.max : Math.ceil(resource.max / Math.max(1, zones.length))
      drawFleet(context, { ...rect, y }, view, slots, look, model.reducedMotion ? 0 : time)
    } else {
      if (resource.kind === 'efs-file-system') drawMountDips(context, scene, layout, resource, y)
      drawCloud(
        context,
        shapeFor(resource, scene, skyExtrasOf(model.level)),
        rect.x,
        y,
        rect.width,
        rect.height,
        look,
      )
      if (resource.kind === 'efs-file-system')
        drawFilingCabinets(context, scene, layout, resource, { ...rect, y }, look)
    }
    context.restore()
    if (resource.kind === 'efs-file-system')
      drawMountTargets(context, scene, layout, resource, y, rect.height)
    // Until the final art arrives: its key is painted on the veil (ADR 0050).
    if (resource.kind === 'kms-key' && protection && !artPicture(look.art))
      drawKeyGlyph(context, { x: centreOf(rect).x, y: y + rect.height / 2 }, protection.colour)

    // Security groups: a pencilled outline traced around each cloud that wears one.
    {
      securityGroupIdsOf(resource).forEach((groupId, layer) => {
        const style =
          OUTLINE_STYLES[
            scene.securityGroups.findIndex((group) => group.id === groupId) % OUTLINE_STYLES.length
          ]
        if (!style) return
        context.save()
        context.strokeStyle = style.colour
        context.lineWidth = 1.7
        context.setLineDash(style.dash)
        roundedRectPath(context, { ...rect, y }, 18, 6 + layer * 5)
        context.stroke()
        context.restore()
      })
    }
  }
}

/** How strongly a cloud is drawn: faint if the level doesn't let the player change it. */
const LOCKED_OPACITY = 0.62
/**
 * A bucket's tower is drawn as softly as a locked cloud's, locked or not. At full strength,
 * the height of the sky and nearly black at its foot, it outweighed everything else in it
 * (Simon, 23 December 2026: "Its saturation level in sao paolo looks better", where it was
 * locked). Its padlock says which it is.
 */
const cloudOpacity = (resource: Resource, locked: boolean): number =>
  locked || resource.kind === 's3-bucket' ? LOCKED_OPACITY : 1

/** How much of the internet gateway shows through the city in front of it. */
const GATEWAY_GLIMPSE = 0.45

/**
 * The internet gateway hangs so low that Frankfurt's towers hide three quarters of it, and
 * São Paulo's half. It is behind them like every other cloud, but the way in and out of the
 * VPC has to be seen, clicked and rained through, so it shows faintly through the city.
 */
function drawGatewayGlimpse(context: CanvasRenderingContext2D, model: SkyViewModel): void {
  const front = regionArtId(model.level.region, 'front')
  if (!front || !artPicture(front)) return
  for (const gateway of resourcesOfKind(model.scene, 'internet-gateway')) {
    const rect = model.layout.clouds[gateway.id]
    if (!rect) continue
    const extras = skyExtrasOf(model.level)
    const compromised = model.compromisedIds.includes(gateway.id)
    drawCloud(
      context,
      shapeFor(gateway, model.scene, extras),
      rect.x,
      cloudTop(model, gateway, rect),
      rect.width,
      rect.height,
      {
        tint: tintFor(gateway, compromised),
        emblemTint: stateTint(gateway, compromised),
        sunlight: 0,
        opacity: GATEWAY_GLIMPSE,
        art: spriteIdFor(gateway, model.scene, extras),
      },
    )
  }
}

/** A cloud bobs a pixel or two, and an unhealthy server sits lower: where its top is now. */
function cloudTop(model: SkyViewModel, resource: Resource, rect: Rect): number {
  const unhealthy = resource.kind === 'ec2-instance' && !resource.healthy
  const bob = model.reducedMotion ? 0 : Math.sin(model.time / 900 + rect.x * 0.05) * 1.5
  return rect.y + bob + (unhealthy ? 6 : 0)
}

/** The clouds' names, padlocks and handles: in front of the skyline, so always legible. */
function drawCloudCaptions(
  context: CanvasRenderingContext2D,
  model: SkyViewModel,
  crowdFrame: CrowdFrame | null,
): void {
  const { scene, layout } = model
  for (const resource of scene.resources) {
    const rect = layout.clouds[resource.id]
    if (!rect || resource.kind === 'rds-database') continue
    const locked = model.lockedIds.includes(resource.id)
    const protection = protectionOf(scene, resource)
    const compromised = model.compromisedIds.includes(resource.id)
    const y = cloudTop(model, resource, rect)
    const labelY =
      resource.kind === 's3-bucket'
        ? rect.y + rect.height + 12
        : y + rect.height + ('securityGroupIds' in resource ? 16 : 10)
    if (resource.kind === 'auto-scaling-group') {
      // The fleet's name and what it is doing, one line, so it stays in the mid band.
      const view =
        crowdFrame && model.crowd ? fleetViewAt(model.crowd, resource.id, model.runTime) : null
      const policy = resource.scaling
        ? `CPU target ${resource.scaling.targetCpuPercent}%`
        : 'no scaling policy'
      const status = view
        ? `${view.serving - view.leaving} ${resource.size} serving${view.launching > 0 ? ` · ${view.launching} launching` : ''}${view.leaving > 0 ? ` · ${view.leaving} leaving` : ''}`
        : `${resource.min}–${resource.max} instances · ${policy}`
      caption(context, `${resource.name} · ${status}`, centreOf(rect).x, y + rect.height + 9, 12)
      if (!isAttached(scene, resource.id)) {
        caption(
          context,
          'no load balancer sends it kites',
          centreOf(rect).x,
          y + rect.height + 22,
          11,
          'center',
          '#8a4b12',
        )
      }
    } else if (resource.kind === 'efs-file-system') {
      // On the mist itself, so nothing hangs below the mid band.
      const words = `${resource.name} · EFS`
      caption(
        context,
        words,
        mistNameX(context, model, resource, words),
        y + rect.height / 2 + 4,
        12,
      )
    } else if (resource.kind === 'ebs-volume') {
      caption(context, `${resource.name} · EBS`, centreOf(rect).x + 4, y + rect.height + 9, 10)
    } else if (resource.kind === 'cloudwatch-alarm') {
      // Lettered on its plate instead (drawPipelineStatus).
    } else if (resource.kind === 'waf-web-acl') {
      // Beside the net's end, inside the public subnet, above its route label. A narrowed
      // VPC (Level 12's edge column) leaves no room there: then inside the load balancer's
      // cloud, above its name.
      const words = `AWS WAF · ${resource.name}`
      context.save()
      context.font = `11px ${CAPTION_FONT}`
      const wide = context.measureText(words).width
      context.restore()
      const balancer = resource.loadBalancerId ? layout.clouds[resource.loadBalancerId] : undefined
      if (!balancer || rect.x + rect.width + 8 + wide <= layout.vpc.x + layout.vpc.width - 4)
        caption(context, words, rect.x + rect.width + 8, y + rect.height / 2, 11, 'left', '#3c4a78')
    } else if (!nettedBy(scene, resource)) {
      caption(
        context,
        resource.name,
        centreOf(rect).x,
        labelY,
        12,
        'center',
        undefined,
        captionRoom(scene, layout, resource.id),
      )
    }
    const encryption = encryptionCaption(scene, resource)
    if (encryption)
      caption(
        context,
        encryption,
        centreOf(rect).x,
        labelY + 14,
        11,
        'center',
        protection?.text ?? '#57536a',
      )
    const serviceName = SERVICE_CAPTIONS[resource.kind]
    if (serviceName)
      caption(context, serviceName, centreOf(rect).x, labelY + 13, 10, 'center', '#57536a')
    if (resource.kind === 'cognito-user-pool')
      caption(
        context,
        'Amazon Cognito user pool',
        centreOf(rect).x,
        labelY + 13,
        10,
        'center',
        '#57536a',
      )
    if (resource.kind === 'kms-key')
      caption(
        context,
        'customer managed key',
        centreOf(rect).x,
        labelY + 13,
        10,
        'center',
        '#57536a',
      )
    if (compromised)
      caption(
        context,
        '⚡ compromised',
        centreOf(rect).x,
        labelY + (encryption ? 28 : 14),
        11,
        'center',
        '#8c1f1f',
      )
    if (locked) drawPadlock(context, rect.x + rect.width - 2, y + 4)

    if (model.editable && !locked && canStartConnection(resource.kind)) {
      const handle = handlePosition({ ...rect, y })
      context.save()
      context.fillStyle = '#fffdf5'
      context.strokeStyle = PENCIL
      context.lineWidth = 1.5
      context.beginPath()
      context.arc(handle.x, handle.y, 7, 0, Math.PI * 2)
      context.fill()
      context.stroke()
      context.beginPath()
      context.moveTo(handle.x - 3, handle.y)
      context.lineTo(handle.x + 3, handle.y)
      context.moveTo(handle.x, handle.y - 3)
      context.lineTo(handle.x, handle.y + 3)
      context.stroke()
      context.restore()
    }
  }
}

/** The WAF whose net is slung beneath a load balancer. */
function nettedBy(scene: Scene, resource: Resource): Resource | undefined {
  if (resource.kind !== 'load-balancer') return undefined
  return scene.resources.find(
    (each) => each.kind === 'waf-web-acl' && each.loadBalancerId === resource.id,
  )
}

/**
 * The names of a load balancer with a WAF net slung beneath it, and of the net if a
 * narrowed VPC (Level 12) leaves no room beside it: inside the cloud, near the bottom, so
 * the net has the space below to itself. The kites hold on just there, so these are drawn
 * after them.
 */
function drawNettedNames(context: CanvasRenderingContext2D, model: SkyViewModel): void {
  const { scene, layout } = model
  for (const balancer of scene.resources) {
    const waf = nettedBy(scene, balancer)
    const rect = layout.clouds[balancer.id]
    if (!waf || !rect) continue
    const { x } = centreOf(rect)
    const y = cloudTop(model, balancer, rect) + rect.height - 13
    const room = captionRoom(scene, layout, balancer.id)
    caption(context, balancer.name, x, y, 12, 'center', undefined, room)
    const net = layout.clouds[waf.id]
    if (!net) continue
    const words = `AWS WAF · ${waf.name}`
    context.save()
    context.font = `11px ${CAPTION_FONT}`
    const wide = context.measureText(words).width
    context.restore()
    if (net.x + net.width + 8 + wide > layout.vpc.x + layout.vpc.width - 4)
      caption(context, words, x, rect.y + rect.height - 27, 11, 'center', '#3c4a78')
  }
}

/**
 * How far below a cloud its captions reach (drawCloudCaptions): its name, and the line under
 * it for some. Nought for one whose name is beside it, or on it.
 */
function captionsBelow(model: SkyViewModel, id: string): number {
  const { scene, layout } = model
  const resource = scene.resources.find((each) => each.id === id)
  const rect = layout.clouds[id]
  if (!resource || !rect || nettedBy(scene, resource)) return 0
  const half = 7
  switch (resource.kind) {
    case 'rds-database':
    case 'efs-file-system':
    case 'waf-web-acl':
    case 'cloudwatch-alarm':
      return 0
    case 'ebs-volume':
      return 9 + half
    case 'auto-scaling-group':
      return (isAttached(scene, id) ? 9 : 22) + half
    default: {
      const name = resource.kind === 's3-bucket' ? 12 : 'securityGroupIds' in resource ? 16 : 10
      const twoLines =
        encryptionCaption(scene, resource) !== null ||
        SERVICE_CAPTIONS[resource.kind] !== undefined ||
        resource.kind === 'cognito-user-pool' ||
        resource.kind === 'kms-key'
      const compromised = model.compromisedIds.includes(id)
      return name + (twoLines ? 14 : 0) + (compromised ? 14 : 0) + half
    }
  }
}

function drawHighlight(context: CanvasRenderingContext2D, model: SkyViewModel): void {
  for (const highlight of model.highlights) {
    const [kind, id] = highlight.split(':')
    const rect =
      kind === 'resource'
        ? model.layout.clouds[id ?? '']
        : kind === 'subnet'
          ? model.layout.subnets[id ?? '']
          : undefined
    if (!rect) continue
    const pulse = model.reducedMotion ? 0 : Math.sin(model.time / 260) * 3
    // Round the cloud's name as well: the frame used to run straight through it.
    const names = kind === 'resource' ? captionsBelow(model, id ?? '') : 0
    const framed = { ...rect, height: rect.height + Math.max(0, names + 5 - 12) }
    context.save()
    context.strokeStyle = '#c86a1c'
    context.lineWidth = 3
    context.setLineDash([10, 6])
    roundedRectPath(context, framed, 20, 12 + pulse)
    context.stroke()
    context.restore()
  }
}

// ---------------------------------------------------------------------------
// Cloudlings, kites and what happens to them
// ---------------------------------------------------------------------------

/**
 * What a check mark says: a pass, a fault the player should fix, or a red kite blocked
 * by a defence that is doing its job.
 */
type MarkKind = 'pass' | 'fail' | 'blocked'

function marker(
  context: CanvasRenderingContext2D,
  at: Point,
  kind: MarkKind,
  label?: string,
): void {
  // Shape as well as colour: a round tick for a pass, a square cross for a fault, a
  // shield for a red kite turned away. Only faults are red (ADR 0009).
  context.save()
  context.lineWidth = 1.6
  context.strokeStyle = '#ffffff'
  context.fillStyle = kind === 'fail' ? '#b3342c' : '#3c8a4a'
  context.beginPath()
  if (kind === 'pass') context.arc(at.x, at.y, 6, 0, Math.PI * 2)
  else if (kind === 'fail') context.rect(at.x - 7, at.y - 7, 14, 14)
  else {
    context.moveTo(at.x - 7, at.y - 7)
    context.lineTo(at.x + 7, at.y - 7)
    context.lineTo(at.x + 7, at.y)
    context.quadraticCurveTo(at.x + 6, at.y + 6, at.x, at.y + 9)
    context.quadraticCurveTo(at.x - 6, at.y + 6, at.x - 7, at.y)
    context.closePath()
  }
  context.fill()
  if (kind === 'blocked') context.stroke()
  context.beginPath()
  if (kind === 'fail') {
    context.moveTo(at.x - 3.5, at.y - 3.5)
    context.lineTo(at.x + 3.5, at.y + 3.5)
    context.moveTo(at.x + 3.5, at.y - 3.5)
    context.lineTo(at.x - 3.5, at.y + 3.5)
  } else {
    context.moveTo(at.x - 3, at.y)
    context.lineTo(at.x - 1, at.y + 2.5)
    context.lineTo(at.x + 3.5, at.y - 2.5)
  }
  context.stroke()
  context.restore()
  if (!label) return
  // A blocked red kite's label goes to the left, so it never sits on top of a green
  // kite's label at the same cloud. If other words are there already ("AWS WAF · shop-web-acl"
  // under "Block Public Access: blocked", Level 8), the first place round the mark that is
  // clear, or failing that the clearest.
  const [near, far] =
    kind === 'blocked' ? (['right', 'left'] as const) : (['left', 'right'] as const)
  const spots = [-12, 14, -26, 28, -40, 42].flatMap((dy) =>
    [near, far].map((align) => ({ align, x: at.x + (align === 'left' ? 12 : -12), y: at.y + dy })),
  )
  let best = spots[0]!
  let least = Infinity
  // A number, on a kite the player follows step by step, stays beside its mark.
  for (const spot of /^\d+$/.test(label) ? [] : spots) {
    const rect = captionRect(context, label, spot.x, spot.y, 12, spot.align)
    if (rect.x < SKY.left || rect.x + rect.width > SKY.right) continue
    const covered = coveredBy(context, rect)
    if (covered < least) {
      least = covered
      best = spot
    }
    if (covered === 0) break
  }
  const colour = kind === 'fail' ? '#8c1f1f' : '#255c31'
  caption(context, label, best.x, best.y, 12, best.align, colour)
}

// ---------------------------------------------------------------------------
// Beyond the kite (ADRs 0054 and 0061): droplets, the answer's fall, showers
// ---------------------------------------------------------------------------

/** Rain's colours: a green kite's traffic is blue, a red kite's grey (Simon, 16 December). */
const DROP_BLUE = [52, 104, 176] as const
const DROP_GREY = [118, 124, 134] as const
/** How long the answer's fall takes to clear once it has reached the horizon. */
const FALL_FADE = 700
/** How long the sky flashes when an attacker gets in. */
const BREACH_FLASH = 250

function rgba(colour: readonly [number, number, number], alpha: number): string {
  return `rgba(${colour[0]}, ${colour[1]}, ${colour[2]}, ${Math.max(0, Math.min(1, alpha))})`
}

/** One teardrop, its round end leading, its point trailing behind along `heading`. */
function drawTeardrop(
  context: CanvasRenderingContext2D,
  at: Point,
  heading: Point,
  radius: number,
  colour: readonly [number, number, number],
  alpha: number,
): void {
  const length = Math.hypot(heading.x, heading.y) || 1
  const ux = heading.x / length
  const uy = heading.y / length
  const tail = { x: at.x - ux * radius * 2.6, y: at.y - uy * radius * 2.6 }
  const side = Math.asin(1 / 2.6)
  const angle = Math.atan2(uy, ux)
  context.save()
  context.fillStyle = rgba(colour, alpha)
  context.strokeStyle = `rgba(255, 255, 255, ${0.85 * alpha})`
  context.lineWidth = 1.2
  context.beginPath()
  context.moveTo(tail.x, tail.y)
  context.arc(at.x, at.y, radius, angle - Math.PI / 2 - side, angle + Math.PI / 2 + side)
  context.closePath()
  context.stroke()
  context.fill()
  // A glint, so a drop reads as water and not as a dot.
  context.fillStyle = `rgba(255, 255, 255, ${0.75 * alpha})`
  context.beginPath()
  context.arc(at.x - radius * 0.35, at.y - radius * 0.35, radius * 0.32, 0, Math.PI * 2)
  context.fill()
  context.restore()
}

/**
 * Traffic beyond a kite that holds on: a short stream of droplets following the
 * path, each a moment behind the one before, so they bunch up while a check is made.
 */
function drawDrops(
  context: CanvasRenderingContext2D,
  script: KiteScript,
  elapsed: number,
  hostile: boolean,
): void {
  const colour = hostile ? DROP_GREY : DROP_BLUE
  for (let behind = 2; behind >= 0; behind--) {
    const time = elapsed - behind * 55
    const frame = frameAt(script, time)
    if (frame.phase !== 'flying' || frame.carrier !== 'drops') continue
    const earlier = frameAt(script, time - 30).position
    const moved = { x: frame.position.x - earlier.x, y: frame.position.y - earlier.y }
    const heading = Math.hypot(moved.x, moved.y) < 0.5 ? { x: 0, y: 1 } : moved
    drawTeardrop(context, frame.position, heading, 4.6 - behind * 0.9, colour, 1 - behind * 0.3)
  }
}

/**
 * Falling streaks of rain in a column centred on `x`, from `top` to `bottom`: each streak
 * keeps its place across the column and falls at its own pace, so the rain moves without
 * flickering. The paces are scattered, not stepped: evenly stepped ones fell into rows of
 * hatching once the clock had run a while. `weight` (0 to 1) is how much each streak shows at a given height, which a
 * shower uses to soften its top; `spread` is the column's half-width. A column still
 * growing downwards passes the full drop it will have (`period`), so the streaks already
 * falling keep their places as it grows.
 */
function drawStreaks(
  context: CanvasRenderingContext2D,
  options: {
    x: number
    top: number
    bottom: number
    spread: number
    count: number
    time: number
    colour: readonly [number, number, number]
    alpha: number
    length: number
    slant: number
    speed: number
    flecks: boolean
    weight?: (y: number) => number
    period?: number
    /** How thick each streak is: thinner for rain further away. */
    width?: number
  },
): void {
  const { x, top, bottom, spread, count, time, colour, alpha, length, slant, speed } = options
  const height = options.period ?? bottom - top
  if (bottom <= top || height <= 0 || alpha <= 0) return
  context.save()
  context.lineCap = 'round'
  context.lineWidth = options.width ?? 1.3
  for (let streak = 0; streak < count; streak++) {
    const across = ((streak * 0.618034) % 1) * 2 - 1
    const phase = (streak * 0.7548777) % 1
    const scatter = Math.abs(Math.sin(streak * 12.9898 + 4.1414) * 43758.5453) % 1
    const pace = speed * (0.85 + scatter * 0.3)
    const y = top + ((time * pace + phase * height) % height)
    if (y > bottom) continue
    const edge = Math.min(1, (1 - Math.abs(across)) / 0.35)
    const shown = alpha * edge * (options.weight ? options.weight(y) : 1)
    if (shown <= 0.02) continue
    const head = { x: x + across * spread, y }
    const end = Math.min(length * (0.6 + ((streak * 0.5698403) % 1) * 0.7), y - top)
    context.strokeStyle = rgba(colour, shown * (0.65 + ((streak * 0.4142136) % 1) * 0.35))
    context.beginPath()
    context.moveTo(head.x - slant * end, head.y - end)
    context.lineTo(head.x, head.y)
    context.stroke()
    if (options.flecks && streak % 5 === 0) {
      context.fillStyle = `rgba(255, 255, 255, ${Math.min(1, shown * 1.3)})`
      context.beginPath()
      context.arc(head.x, head.y, 1.3, 0, Math.PI * 2)
      context.fill()
    }
  }
  context.restore()
}

/**
 * Little rings where rain lands: on the horizon below the gateway, or round a Cloudling's
 * feet. `size` scales them: smaller further away.
 */
function drawSplashes(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  spread: number,
  count: number,
  time: number,
  alpha: number,
  depth: number,
  size = 1,
): void {
  context.save()
  context.lineWidth = size < 1 ? 0.8 : 1
  for (let splash = 0; splash < count; splash++) {
    const across = ((splash * 0.618034) % 1) * 2 - 1
    const life = ((time + splash * 173) % 520) / 520
    const at = { x: x + across * spread, y: y + (((splash * 0.381966) % 1) - 0.5) * depth }
    context.strokeStyle = `rgba(70, 118, 188, ${0.8 * alpha * (1 - life)})`
    context.beginPath()
    context.ellipse(
      at.x,
      at.y,
      (1.5 + life * 5) * size,
      (0.6 + life * 1.6) * size,
      0,
      0,
      Math.PI * 2,
    )
    context.stroke()
  }
  context.restore()
}

/**
 * The answer's fall: rain from the load balancer's underside onto the internet gateway,
 * and on through it to the horizon; or from a CloudFront distribution straight down. `to`
 * is how far down it has reached. It is faint rain in the distance, thinner and paler than
 * the shower on the Cloudlings in the foreground (Simon, 16 December 2026), with no whole
 * drops in it: only the droplets carrying traffic between the clouds are drawn whole.
 */
function drawFall(
  context: CanvasRenderingContext2D,
  from: Point | undefined,
  to: Point,
  time: number,
  alpha: number,
  hostile = false,
  /** How many answers are falling together: a crowd's make a wider, thicker fall. */
  answers = 1,
): void {
  if (!from) return
  const more = Math.min(1, Math.max(0, answers - 4) / 16)
  const colour = hostile ? DROP_GREY : DROP_BLUE
  // The whole way down, so the rain keeps its places while the fall reaches the horizon.
  const period = Math.max(1, SKY.horizonY - from.y)
  drawStreaks(context, {
    x: from.x,
    top: from.y,
    bottom: to.y,
    spread: 18 + 14 * more,
    count: Math.round(18 + 34 * more),
    time,
    colour,
    alpha: alpha * 0.5,
    length: 8,
    slant: 0,
    speed: 0.3,
    flecks: false,
    period,
    width: 0.8,
  })
  if (to.y >= SKY.horizonY - 1)
    drawSplashes(context, from.x, SKY.horizonY, 16, 5, time, alpha * 0.5, 3, 0.5)
}

/**
 * A shower on one Cloudling: where it stands, how hard it rains, and how many streaks; and how
 * heavy they are, 0 to 1, in a crowd whose rain is heavier the more of them are connected.
 */
type Shower = { feet: Point; strength: number; streaks: number; weight: number }

/**
 * The showers on answered Cloudlings (ADR 0054), a crowd's among them: each a soft-edged
 * column of rain in front of everything, from the top of the sky to the ground, falling on
 * that Cloudling alone from a second after its own answer has come down to the horizon.
 * Neighbours' columns meet edge to edge. A red kite's Cloudling, turned away, stays dry; one
 * that got in is rained on like everyone else (Simon: "the rain falls on everyone").
 */
function drawShowers(
  context: CanvasRenderingContext2D,
  model: SkyViewModel,
  crowdShowers: readonly Shower[],
): void {
  if (model.reducedMotion) return
  const runEnd = runDuration(model.scripts)
  const showers = [
    ...model.scripts.map((script) => ({
      feet: script.cloudling,
      strength: showerStrength(script, model.elapsed, runEnd),
      streaks: SHOWER_STREAKS,
      weight: 1,
    })),
    ...crowdShowers,
  ]
  const spread = 56
  for (const { feet, strength, streaks, weight: heavy } of showers) {
    if (strength <= 0) continue
    const { x } = feet
    const top = SKY.high.top
    const bottom = feet.y + 6
    // Where many stand close, their washes lie one over another: each is thinner there, so the
    // faces still show through a deluge.
    const close = showers.reduce(
      (sum, other) => sum + (Math.abs(other.feet.x - x) < spread ? other.strength : 0),
      0,
    )
    // A faint grey wash of rain over the Cloudling, heaviest at the ground and fading up
    // into the sky and out to the sides, so neighbouring showers run into one another.
    const washed =
      (strength * Math.min(1, (1.4 * streaks) / SHOWER_STREAKS) * (0.6 + 0.4 * heavy)) /
      Math.max(1, close) ** 0.55
    context.save()
    context.translate(x, bottom)
    context.scale(1, 5.5)
    const wash = context.createRadialGradient(0, 0, 0, 0, 0, spread * 1.5)
    wash.addColorStop(0, `rgba(96, 116, 146, ${0.16 * washed})`)
    wash.addColorStop(1, 'rgba(96, 116, 146, 0)')
    context.fillStyle = wash
    context.fillRect(-spread * 1.5, -spread * 1.5, spread * 3, spread * 1.5)
    context.restore()
    drawStreaks(context, {
      x: x + 8,
      top,
      bottom,
      spread,
      count: streaks,
      time: model.time + x * 7,
      colour: [70, 118, 188],
      alpha: 0.85 * strength,
      length: 11 + 4 * heavy,
      width: 1.1 + 0.2 * heavy,
      slant: 0.22,
      speed: 0.55,
      flecks: true,
      // Faint high up, so the sky's clouds still read through it; heaviest on the ground.
      weight: (y) => {
        const down = Math.min(1, Math.max(0, (y - top) / (SKY.horizonY - top)))
        return 0.06 + 0.94 * down * down * (3 - 2 * down)
      },
    })
    const splashes = Math.max(3, Math.round((9 * streaks) / SHOWER_STREAKS))
    drawSplashes(context, x, feet.y - 4, 46, splashes, model.time + x, strength, 18)
  }
}

/** Streaks of rain in one Cloudling's shower; fewer each where a crowd's run together. */
const SHOWER_STREAKS = 90
/** About as many streaks as a whole crowd's showers draw between them. */
const CROWD_STREAKS = 1300

/**
 * Between the hops of a Cloudling that got its answer, once the rain has stopped; and between
 * the stamps of an attacker who was turned away, who doesn't forget it either (Simon, 29
 * December 2026).
 */
const HOP_EVERY = 2600

/**
 * The clock a Cloudling's pose moves by (drawCloudling). Rained on, it jumps for joy;
 * afterwards, for as long as it stays happy, a hop now and then, each Cloudling in its own
 * time. An attacker who has been stopped stamps by how long ago that was (`stoppedFor`),
 * then stands on both feet, but for one more stamp now and then; and still, with reduced
 * motion.
 */
function poseTime(
  model: SkyViewModel,
  mood: Mood,
  seed: number,
  fresh: boolean,
  stoppedFor = STAMPED,
): number {
  const since = (model.time + seed * 0.618034 * HOP_EVERY) % HOP_EVERY
  if (mood === 'stamp') {
    if (model.reducedMotion) return STAMPED
    if (fresh) return stoppedFor
    return since < STAMPING.up + STAMPING.down ? since : STAMPED
  }
  if (model.reducedMotion) return 0
  if (fresh || mood !== 'cheer') return model.time
  return since < JUMP.pace * Math.PI ? since : 0
}

/** The block animations: each control stops a kite with its own object. */
/** Above this many requests in five minutes, a kite is a flood (as the engine says). */
const FLOOD_RATE = ORDINARY_RATE * 10
/** Where the rest of a flood's flock flies, around the kite on the string. */
const FLOCK: [number, number][] = [
  [-24, 12],
  [22, 14],
  [-14, -18],
  [18, -16],
]
/**
 * ...and while the string is still in the hand: climbing above it, clear of the hand and of
 * the kite of whoever stands opposite (Level 7's two attackers face each other).
 */
const FLOCK_IN_HAND: [number, number][] = [
  [-13, -20],
  [14, -18],
  [-9, -37],
  [11, -36],
]

/**
 * How a Cloudling is drawn: in the black hoodie when it wears one (Level 12's anonymous
 * Cloudling: hood up, then down once she books a ticket), otherwise by its kite's side.
 */
function lookOf(kite: Kite, side: CloudlingSide): CloudlingSide {
  if (kite.hood === 'up') return 'hostile'
  if (kite.hood === 'down') return 'hood-down'
  return side
}

/** How dark the Cloudlings' shadows are: the Region's light, gone at dusk (ADR 0058). */
function cloudlingShadow(model: SkyViewModel): number {
  return shadowStrength(model.level.region, model.minutesOfDay)
}

/** How a stopped kite looks while it is held: tangled in a NACL's ribbon, netted by WAF. */
function caughtState(stoppedBy: CheckKind | undefined): KiteState {
  return stoppedBy === 'nacl' ? 'tangled' : stoppedBy === 'waf' ? 'netted' : 'flying'
}

function blockOffset(stoppedBy: CheckKind | undefined, progress: number): Point {
  const early = Math.min(1, progress / 0.45)
  switch (stoppedBy) {
    case 'security-group': // bumps the outline and bounces off
      return { x: 0, y: Math.abs(Math.sin(early * Math.PI * 2.5)) * 16 }
    case 'route': // drifts along the border, finding no gate
      return { x: early * 70, y: Math.sin(early * Math.PI * 3) * 3 }
    case 'block-public-access': // slides off the shell
      return { x: -early * 26, y: early * 30 }
    case 'nacl': // tangled in the ribbon (the kite itself wobbles)
      return { x: Math.sin(early * Math.PI * 6) * 4, y: 0 }
    case 'waf': // caught in the net beneath the load balancer: it sags into the mesh
      return { x: Math.sin(early * Math.PI * 4) * 2, y: early * 8 }
    default: // timed out: the string goes slack and the kite drifts down
      return { x: 0, y: early * 18 }
  }
}

/**
 * The next flight turns an attacker away who was inside: as it begins the string snaps, the
 * top end whips back into the cloud, the rest falls slack, and the crumpled kite drops to
 * the ground (brief, Section 6; when: ADR 0062). Returns where the kite is.
 */
function drawSnap(
  context: CanvasRenderingContext2D,
  model: SkyViewModel,
  snap: Snap,
  hand: Point,
  feet: Point,
  /** The attacker's own kite (kites.ts). */
  design: string,
): Point {
  const lerp = (from: Point, to: Point, amount: number): Point => ({
    x: from.x + (to.x - from.x) * amount,
    y: from.y + (to.y - from.y) * amount,
  })
  const progress = Math.min(1, (model.time - snap.startedAt) / SNAP_DURATION)
  const brokeAt = lerp(hand, snap.at, 0.55)
  // The top end whips back up into the cloud and fades.
  const top = lerp(brokeAt, snap.at, Math.min(1, progress * 2.2))
  context.save()
  context.globalAlpha = Math.max(0, 1 - progress * 1.6)
  context.strokeStyle = 'rgba(70, 66, 82, 0.75)'
  context.lineWidth = 1
  context.beginPath()
  context.moveTo(snap.at.x, snap.at.y)
  context.lineTo(top.x, top.y)
  context.stroke()
  context.restore()
  // A spark where it broke.
  if (progress < 0.18) {
    context.save()
    context.strokeStyle = `rgba(200, 120, 40, ${1 - progress / 0.18})`
    context.lineWidth = 1.6
    for (let ray = 0; ray < 6; ray++) {
      const angle = (ray / 6) * Math.PI * 2
      context.beginPath()
      context.moveTo(brokeAt.x + Math.cos(angle) * 4, brokeAt.y + Math.sin(angle) * 4)
      context.lineTo(brokeAt.x + Math.cos(angle) * 11, brokeAt.y + Math.sin(angle) * 11)
      context.stroke()
    }
    context.restore()
  }
  // The rest falls slack from the attacker's hand.
  const fallen = { x: brokeAt.x, y: brokeAt.y + (feet.y - 10 - brokeAt.y) * progress * progress }
  drawString(context, hand, fallen, 0.6 + progress, model.time)
  // The kite tumbles out of the cloud to the ground beside its Cloudling.
  const landing = { x: feet.x + kiteSide(feet.x) * 46, y: feet.y - 14 }
  const kiteAt = lerp(snap.at, landing, progress * progress)
  const turned = facesLeft(feet.x)
  drawKite(context, kiteAt.x, kiteAt.y, 'hostile', 'crumpled', model.time, 0.9, design, turned)
  return kiteAt
}

/**
 * An instance that keeps its shared folder on an EFS file system dips into the mist: a
 * fine dashed line from the bottom of its cloud down to its mount target (brief, Section 6).
 */
function drawMountDips(
  context: CanvasRenderingContext2D,
  scene: Scene,
  layout: SceneLayout,
  fileSystem: EfsFileSystem,
  mistY: number,
): void {
  context.save()
  context.strokeStyle = 'rgba(92, 104, 140, 0.8)'
  context.lineWidth = 1.4
  context.setLineDash([3, 3])
  for (const instance of resourcesOfKind(scene, 'ec2-instance')) {
    if (instance.sharedFolderId !== fileSystem.id) continue
    const cloud = layout.clouds[instance.id]
    if (!cloud) continue
    // The dip ends at the mount target the server uses: its own zone's if there is one,
    // so a server reaching across zones shows as a slanted line (the engine's choice in
    // sharedFolderChecks, without the zone outages, which the kites show).
    const zone = scene.subnets.find((each) => each.id === instance.subnetId)?.availabilityZone
    const zoneOf = (subnetId: string) =>
      scene.subnets.find((each) => each.id === subnetId)?.availabilityZone
    const target =
      fileSystem.mountTargets.find((each) => zoneOf(each.subnetId) === zone) ??
      fileSystem.mountTargets[0]
    const cell = target ? layout.subnets[target.subnetId] : undefined
    const end = cell ? mountTargetX(cell) : cloud.x + cloud.width / 2
    context.beginPath()
    context.moveTo(cloud.x + cloud.width / 2, cloud.y + cloud.height - 4)
    context.lineTo(end, mistY + 4)
    context.stroke()
  }
  context.restore()
}

/** Where a subnet's mount target sits along the mist: left of its column's centre. */
function mountTargetX(cell: { x: number; width: number }): number {
  return cell.x + cell.width / 2 - 70
}

/**
 * A mount target is a small marker inside the mist, in its subnet's column, captioned
 * with its zone, so the player can see which zones reach the file system in their own
 * zone.
 */
function drawMountTargets(
  context: CanvasRenderingContext2D,
  scene: Scene,
  layout: SceneLayout,
  fileSystem: EfsFileSystem,
  mistY: number,
  mistHeight: number,
): void {
  const middle = mistY + mistHeight / 2
  for (const target of fileSystem.mountTargets) {
    const subnet = scene.subnets.find((each) => each.id === target.subnetId)
    const cell = layout.subnets[target.subnetId]
    if (!subnet || !cell) continue
    const x = mountTargetX(cell)
    context.save()
    context.fillStyle = '#f3efe3'
    context.strokeStyle = '#4a5578'
    context.lineWidth = 1.5
    context.beginPath()
    context.roundRect(x - 7, middle - 6, 14, 12, 3)
    context.fill()
    context.stroke()
    context.restore()
    caption(context, mountTargetCaption(subnet), x + 11, middle + 1, 10, 'left')
  }
}

/**
 * Where a file system's name goes on its mist: the middle, unless a mount target's own caption
 * is there (Level 11's narrower VPC, where the second began under the end of the name). Then
 * in the middle of the room before it.
 */
function mistNameX(
  context: CanvasRenderingContext2D,
  { scene, layout }: SkyViewModel,
  fileSystem: EfsFileSystem,
  words: string,
): number {
  const middle = centreOf(layout.clouds[fileSystem.id]!).x
  const half = captionRect(context, words, 0, 0, 12, 'left').width / 2
  const ends = fileSystem.mountTargets.flatMap((target) => {
    const cell = layout.subnets[target.subnetId]
    const subnet = scene.subnets.find((each) => each.id === target.subnetId)
    if (!cell || !subnet) return []
    const from = mountTargetX(cell) - 7
    const { width } = captionRect(context, mountTargetCaption(subnet), 0, 0, 10, 'left')
    return [{ from, to: from + 18 + width }]
  })
  const next = ends.find((each) => each.from < middle + half + 4 && each.to > middle)
  if (!next) return middle
  const before = Math.max(
    layout.clouds[fileSystem.id]!.x,
    ...ends.filter((each) => each.to <= next.from).map((each) => each.to),
  )
  return Math.min(middle, (before + next.from) / 2)
}

const mountTargetCaption = (subnet: { availabilityZone: string }) =>
  `mount target · AZ ${subnet.availabilityZone}`

/**
 * Simon's filing cabinets, standing in an EFS file system's mist where its labels leave
 * room (ADR 0051). The mist is stretched to the zones' length, the cabinets drawn at their
 * own proportions, so they never are. None until their picture has arrived.
 */
function drawFilingCabinets(
  context: CanvasRenderingContext2D,
  scene: Scene,
  layout: SceneLayout,
  fileSystem: EfsFileSystem,
  mist: Rect,
  look: CloudLook,
): void {
  if (!artPicture('construct.efs-cabinet')) return
  // The labels on the mist: each mount target's marker and caption, and the file system's
  // own caption in the middle (drawCaptions).
  const taken: [number, number][] = []
  for (const target of fileSystem.mountTargets) {
    const subnet = scene.subnets.find((each) => each.id === target.subnetId)
    const cell = layout.subnets[target.subnetId]
    if (!subnet || !cell) continue
    const x = mountTargetX(cell)
    taken.push([x - 7, x + 11 + captionWidth(context, mountTargetCaption(subnet), 10)])
  }
  const name = captionWidth(context, `${fileSystem.name} · EFS`, 12)
  const middle = centreOf(mist).x
  taken.push([middle - name / 2, middle + name / 2])
  const { width, height } = ART['construct.efs-cabinet']
  for (const x of cabinetSpots(mist, taken, width))
    drawCloud(context, 'mist', x - width / 2, mist.y + mist.height - height, width, height, {
      ...look,
      art: 'construct.efs-cabinet',
    })
}

/** The session's thread from Session Manager down to the instance: fine and dashed. */
function drawSessionThread(context: CanvasRenderingContext2D, from: Point, to: Point): void {
  context.save()
  context.strokeStyle = 'rgba(46, 90, 150, 0.85)'
  context.lineWidth = 1.4
  context.setLineDash([5, 4])
  context.beginPath()
  context.moveTo(from.x, from.y)
  context.lineTo(to.x, to.y)
  context.stroke()
  context.restore()
}

function drawKiteAndCloudling(
  context: CanvasRenderingContext2D,
  model: SkyViewModel,
  kite: Kite,
  script: KiteScript | undefined,
  costume: string,
  labelled: Set<string>,
  /** Where this kite was drawn this frame, so a click on the kite can find it (SkyHits). */
  hits: SkyHits,
): Mood {
  const hostile = kite.kind === 'hostile'
  const side = kite.kind
  // A flood is a flock of kites from one Cloudling (brief, Section 6): one on the string,
  // the rest flying with it, so a flood looks like many requests, not one.
  const flock = (kite.rate ?? 0) > FLOOD_RATE
  // Its own kite (kites.ts), turned with it, so an attacker's bird looks where he does.
  const design = kiteOf(kite)
  const turned = facesLeft(cloudlingPosition(kite.groundPosition).x)
  const kites = (
    x: number,
    y: number,
    state: KiteState,
    time: number,
    scale = 1,
    around = FLOCK,
  ) => {
    hits.kites[kite.id] = { x, y }
    drawKite(context, x, y, side, state, time, scale, design, turned)
    if (!flock) return
    for (const [dx, dy] of around)
      drawKite(
        context,
        x + dx * scale,
        y + dy * scale,
        side,
        state,
        time + dx * 37,
        scale * 0.75,
        design,
        turned,
      )
  }
  const frame: KiteFrame | undefined = script ? frameAt(script, model.elapsed) : undefined
  const finished = frame?.phase === 'ending' || frame?.phase === 'done'
  const ending = finished ? script?.ending : undefined

  // Pose 1 while its kite flies; then pose 2 or 3, as the flight went, until the next
  // (src/game/aftermath.ts). An answered Cloudling's face lights up with its shower.
  const snap = model.snapping.find((each) => each.kiteId === kite.id)
  const result = model.results[kite.id]
  const rained = script ? showerStrength(script, model.elapsed, runDuration(model.scripts)) : 0
  const answerDue =
    script?.ending === 'delivered' &&
    model.elapsed < script.startAt + (script.showerStart ?? 0) &&
    rained === 0
  let mood: Mood = 'idle'
  if (snap) mood = 'stamp'
  else if (script && finished && !answerDue)
    mood = moodAfter(kite.kind, script.kiteRun.result.outcome)
  else if (!script && result) mood = moodAfter(kite.kind, result.outcome)
  const fresh = snap !== undefined || rained > 0 || frame?.phase === 'ending'
  const stoppedFor = snap
    ? model.time - snap.startedAt
    : script && frame
      ? frame.endingProgress * script.endingLength
      : undefined

  const feet = script?.cloudling ?? { x: 290 + kite.groundPosition * 112, y: SKY.groundY }
  const hand = drawCloudling(
    context,
    feet.x,
    feet.y,
    lookOf(kite, side),
    mood,
    costume,
    poseTime(
      model,
      mood,
      kite.groundPosition,
      fresh && !(mood === 'cheer' && rained === 0),
      stoppedFor,
    ),
    model.level.region,
    kite.look,
    cloudlingShadow(model),
    facesLeft(feet.x),
  )
  // A named Cloudling (Level 10's artists) carries its first name on the grass beneath it,
  // so the player can tell Aoi from Mei without opening a trace (Simon: the story named
  // them, the sky only said "green kite").
  if (kite.name)
    caption(
      context,
      splitName(kite.name).first,
      feet.x,
      feet.y + 13,
      11,
      'center',
      hostile ? '#7c1d1d' : '#2f3b2b',
    )
  const rest = script?.rest ?? kiteRestFrom(feet)
  if (snap) {
    hits.kites[kite.id] = drawSnap(context, model, snap, hand, feet, design)
    return mood
  }
  if (!frame || !script || frame.phase === 'waiting') {
    drawString(context, hand, rest, 0, model.time)
    kites(rest.x, rest.y, 'flying', model.reducedMotion ? 0 : model.time, 1, FLOCK_IN_HAND)
    return mood
  }

  const stopPoint = frame.position
  const progress = frame.endingProgress
  const late = Math.max(0, (progress - 0.45) / 0.55) // the aftermath part of the ending
  const lerp = (from: Point, to: Point, amount: number): Point => ({
    x: from.x + (to.x - from.x) * amount,
    y: from.y + (to.y - from.y) * amount,
  })

  // Markers for the checks reached so far. While flying, the newest carries its name.
  const selected = model.selectedKiteId === kite.id
  let number = 0
  script.beats.forEach((beat, index) => {
    if (index > frame.reached || beat.unmarked || model.stale) return
    number++
    const newest = index === frame.reached && frame.phase === 'flying'
    const failed = beat.step.result === 'fail'
    if (!(newest || failed || selected || model.reducedMotion)) return
    const at = beat.markAt ?? beat.position
    // Followed step by step, each mark stands where its log says (marks.ts). Otherwise only
    // the newest shows, and what stopped a kite, which was at the fence and not inside it: a
    // little apart from the other kites'.
    const spread = { x: ((index % 3) - 1) * 9, y: (((index * 2) % 3) - 1) * 9 }
    const drawnAt =
      selected || model.reducedMotion ? beat.mark : { x: at.x + spread.x, y: at.y + spread.y }
    // A red kite stopped by a check is a defence working: no red cross on a cloud that
    // is configured correctly.
    const kind: MarkKind = !failed ? 'pass' : hostile ? 'blocked' : 'fail'
    // Several kites stopped at one stretch of fence share one label: six "Network ACL"
    // captions on top of each other read as a smudge, not as six stops.
    const spot = `${Math.round(at.x / 24)},${Math.round(at.y / 24)}:${beat.step.check}:${kind}`
    const named = (newest || failed) && !labelled.has(spot)
    if (named) labelled.add(spot)
    const label = named
      ? `${CHECK_LABELS[beat.step.check]}${kind === 'blocked' ? ': blocked' : ''}`
      : selected
        ? String(number)
        : undefined
    marker(context, drawnAt, kind, label)
  })

  // A session runs from Session Manager's cloud to the server, never from the ground
  // (brief, Section 11): a fine thread between them for as long as it is open.
  const { session } = script
  if (
    session &&
    model.elapsed - script.startAt >= session.openAt &&
    (frame.phase === 'flying' || ending === 'delivered')
  )
    drawSessionThread(context, session.from, session.to)

  if (frame.phase === 'flying') {
    // The kite flies as far as its own connection reaches and holds on there, while
    // droplets carry the traffic on beyond it, or the answer falls (ADRs 0054, 0061).
    drawString(context, hand, frame.kitePosition, 0, model.time)
    kites(frame.kitePosition.x, frame.kitePosition.y, 'flying', model.time)
    drawRipples(context, model, script)
    if (frame.carrier === 'drops') drawDrops(context, script, model.elapsed, hostile)
    else if (frame.carrier === 'fall')
      drawFall(context, script.fallFrom, frame.position, model.time, 1, hostile)
    return mood
  }

  switch (ending) {
    case 'delivered': {
      // The kite stays up, its connection still open, and the answer's fall clears from the
      // gateway. The shower comes later (drawShowers). Up is an answer; on the ground is none.
      const held = script.hold ?? frame.kitePosition
      drawString(context, hand, held, 0, model.time)
      kites(held.x, held.y, 'flying', model.reducedMotion ? 0 : model.time)
      const since = model.elapsed - script.startAt - script.endingAt
      if (!model.reducedMotion && since < FALL_FADE)
        drawFall(context, script.fallFrom, frame.position, model.time, 1 - since / FALL_FADE)
      break
    }
    case 'breach': {
      // The string stays attached, and stolen raindrops trickle down it to the attacker.
      drawString(context, hand, frame.kitePosition, 0, model.time)
      const down = { x: hand.x - frame.kitePosition.x, y: hand.y - frame.kitePosition.y }
      for (const share of model.reducedMotion ? [0.3, 0.6] : [0, 0.25, 0.5, 0.75]) {
        const along = model.reducedMotion ? share : (model.time / 3600 + share) % 1
        const drop = lerp(frame.kitePosition, hand, along)
        const alpha = Math.min(1, along * 6, (1 - along) * 6)
        drawTeardrop(context, { x: drop.x + 6, y: drop.y + 6 }, down, 3.6, DROP_BLUE, alpha)
      }
      kites(frame.kitePosition.x, frame.kitePosition.y, 'flying', model.time)
      break
    }
    case 'failed':
    case 'foiled': {
      // Stopped beyond the kite, the droplets never come back: no fence caught the kite
      // itself, so it isn't tangled or netted, and only drifts down.
      const dropsStopped = frame.carrier !== 'kite'
      const caughtBy = dropsStopped ? undefined : script.stoppedBy
      const offset = blockOffset(caughtBy, progress)
      const bumped = { x: frame.kitePosition.x + offset.x, y: frame.kitePosition.y + offset.y }
      if (dropsStopped && progress < 0.6) {
        // Droplets evaporating where they were stopped: puffs rise and fade.
        context.save()
        context.strokeStyle = `rgba(90, 100, 130, ${0.8 - progress})`
        for (let puff = 0; puff < 3; puff++) {
          context.beginPath()
          context.arc(
            stopPoint.x + (puff - 1) * 9,
            stopPoint.y - progress * 40 - puff * 5,
            4 + progress * 8,
            0,
            Math.PI * 2,
          )
          context.stroke()
        }
        context.restore()
      }
      // Turned away at the bell jar: rings in the glass where it hit (its glow: drawGlass).
      if (script.stoppedBy === 'block-public-access' && !model.reducedMotion)
        drawRipple(context, stopPoint, progress / 0.6, true)
      if (ending === 'foiled') {
        // A stopped hostile kite is a success: it crumples and drops to the ground.
        const ground = { x: feet.x + kiteSide(feet.x) * 30, y: feet.y - 6 }
        const position = lerp(bumped, ground, late)
        if (late < 1) drawString(context, hand, position, late, model.time)
        kites(position.x, position.y, late > 0.15 ? 'crumpled' : caughtState(caughtBy), model.time)
      } else {
        // A stopped friendly kite is the player's misconfiguration: it falls to the ground
        // beside its Cloudling, on a slack string, so no one takes it for one that got its
        // answer (Simon, Level 10: "all 5 cloudlings received a response", ADR 0022).
        const ground = { x: rest.x + kiteSide(feet.x) * 8, y: feet.y - 12 }
        const position = lerp(bumped, ground, late)
        drawString(context, hand, position, 0.4 + late * 0.6, model.time)
        kites(
          position.x,
          position.y,
          late === 0 ? caughtState(caughtBy) : 'flying',
          model.reducedMotion || late >= 1 ? 0 : model.time,
          1 - late * 0.15,
        )
      }
      break
    }
  }
  return mood
}

// ---------------------------------------------------------------------------
// Crowds and the weather station
// ---------------------------------------------------------------------------

/**
 * A crowd run, one minute at a time (ADRs 0012 and 0013). Each Cloudling keeps one kite
 * up while it stays, on a long string all the way to the load balancer, as kites reach
 * their cloud in every other level. A kite that connects stays attached there, and rain falls
 * on its Cloudling for as long as it does, heavier the more are connected (ADR 0078). One
 * that finds no room is turned away, falls to the ground beside its Cloudling and lies there
 * until there is room, then rises and attaches; its Cloudling droops meanwhile. Newcomers walk
 * on and send their kites up; leavers reel theirs in and walk off. Who gets which fate comes
 * from the engine's counts (crowdPlayback.ts); nothing is decided here. Returns the showers
 * falling on them, and how each named Cloudling stands, for its bubble's face.
 */
function drawCrowd(
  context: CanvasRenderingContext2D,
  model: SkyViewModel,
  costume: string,
  labelled: Set<string>,
  hits: SkyHits,
): { showers: Shower[]; moods: Record<string, Mood> } {
  const record = model.people
  const crowd = model.level.crowd
  const showers: Shower[] = []
  const moods: Record<string, Mood> = {}
  if (!record || !crowd) return { showers, moods }
  // The sky they flew in, which may have changed since they landed (ADR 0062).
  const { scene, layout } = model.flown
  const landed = model.runTime === Infinity
  // The load balancer taken away since: their kites are back in their hands.
  const stranded = !model.scene.resources.some((each) => each.id === crowd.loadBalancerId)
  const biggest = Math.max(0, ...record.ticks.map((tick) => tick.demand))
  // The regulars whose journey is the crowd's stand in it; any other named Cloudling
  // (Level 12's red kites, or an artist watching the preview) stands at its own place
  // with its kite in hand, and the crowd fills the places around it.
  const allSpots = crowdSpots(model.level.population, biggest)
  const outside = model.population.filter((kite) => !inCrowd(kite, crowd))
  const outsideIds = new Set(outside.map((kite) => kite.id))
  const spots = allSpots.filter(
    (_, index) =>
      index >= model.level.population.length || !outsideIds.has(model.level.population[index]!.id),
  )
  const looks = model.level.population
    .filter((kite) => !outsideIds.has(kite.id))
    .map((kite) => model.population.find((each) => each.id === kite.id) ?? kite)
  // Who stands where: the regulars with their own pictures (Hannah, Jonas), and the
  // level's anonymous Cloudlings everywhere else (ADR 0057, 0066).
  const cast = dealLooks(
    model.level.crowdLooks ?? [],
    looks.map((kite) => kite.look),
    spots.slice(0, biggest),
  )
  const kitesUp = dealKites(
    model.level.region,
    looks.map((kite) => kiteOf(kite)),
    spots.slice(0, biggest),
  )
  const lerp = (from: Point, to: Point, amount: number): Point => ({
    x: from.x + (to.x - from.x) * amount,
    y: from.y + (to.y - from.y) * amount,
  })
  // Where the kites go up to: the underside of the load balancer; while Route 53 fails
  // over (Level 12), the distribution serving the back-soon page; or, if the crowd is
  // stopped before either, the place it is stopped. They swing across as the minute starts.
  const frame = crowdFrameAt(record, model.runTime)
  const targetRect = (tick: TickRecord | null | undefined): Rect | undefined => {
    if (tick?.answeredBy === 'secondary') {
      const failoverId = failoverTargetOf(scene, crowd)
      if (failoverId) return layout.clouds[failoverId]
    }
    return layout.clouds[crowd.loadBalancerId]
  }
  const balancer = targetRect(frame?.tick)
  const before = frame?.previous ? targetRect(frame.previous) : balancer
  const swing = frame && !model.reducedMotion ? Math.min(1, frame.progress / SETTLE) : 1
  const stream = frame
    ? crowdStream(frame.tick, scene, layout, { x: 558, y: SKY.groundY - 102 })
    : null
  const attachTo = (member: number): Point => {
    // Spread the kites out so they overlap as little as they can: two staggered rows.
    if (stream?.stoppedAt || !balancer) {
      const across = (member * 0.618034) % 1
      const row = member % 2
      const at = stream?.stoppedAt ?? { x: 558, y: SKY.groundY - 160 }
      return { x: at.x - 60 + across * 120, y: at.y + 14 + row * 12 }
    }
    // Tucked into the cloud's underside, clear of its name below.
    return before && before !== balancer
      ? lerp(holdUnder(before, member), holdUnder(balancer, member), swing)
      : holdUnder(balancer, member)
  }
  const members = Array.from({ length: Math.min(biggest, spots.length) }, (_, member) => member)
    .map((member) => ({
      member,
      view: memberViewAt(record, member, spots[member]!, model.runTime),
    }))
    .filter((entry) => entry.view !== null)
    // The back row first, so the front row stands in front of it.
    .sort((first, second) => first.view!.feet.y - second.view!.feet.y)

  // Each Cloudling and its string, back row first; then every kite on top, so no string
  // or Cloudling hides a kite.
  const placed = members.map(({ member, view }) => {
    const feet = view!.feet
    // It faces the way of the place it stands at, walking to it and from it too.
    const side = kiteSide(spots[member]!.x)
    const inHand = { x: feet.x + side * 12, y: feet.y - 30 }
    const sway = model.reducedMotion ? 0 : Math.sin(model.time / 900 + member) * 1.5
    const attached = attachTo(member)
    const up = { x: attached.x + sway, y: attached.y }
    const fallen = { x: feet.x + side * 24, y: feet.y - 6 }
    // Once landed, a regular's own journey says how it went: its trace, its words and its
    // pose agree (ADR 0046).
    const regular = looks[member]
    const own = landed && regular ? model.results[regular.id] : undefined
    const rain = crowdShower(record, member, model.elapsed)
    const lost = own ? !gotThrough(own.outcome) : view!.sag > 0.5
    const sag = own ? (lost ? 1 : 0) : view!.sag
    const answered = own
      ? !lost
      : landed
        ? view!.fate === 'delivered'
        : rain.answered && view!.fate === 'delivered'
    const mood: Mood = lost ? 'droop' : answered ? 'cheer' : 'idle'
    if (regular) moods[regular.id] = mood
    if (rain.strength > 0 && !lost)
      showers.push({ feet, strength: rain.strength, streaks: 0, weight: 1 })
    const away = stranded || own?.sameBusiness === false
    const at = away ? inHand : lerp(lerp(inHand, up, view!.aloft), fallen, sag)
    return { member, view: view!, at, sag: away ? 0 : sag, mood, fresh: rain.fresh }
  })
  const raining = showers.reduce((sum, { strength }) => sum + strength, 0)
  const weight = rainWeight(record, raining)
  for (const shower of showers) {
    shower.weight = weight
    shower.streaks = Math.round(
      Math.min(SHOWER_STREAKS * (0.45 + 0.55 * weight), CROWD_STREAKS / Math.max(1, raining)),
    )
  }
  for (const { member, view, at, sag, mood, fresh } of placed) {
    context.save()
    context.globalAlpha = view.opacity
    // A long string, taut while the kite is attached, slack once it has fallen.
    let strung = false
    const string = (from: Point) => {
      drawString(context, from, at, sag * 0.6, model.reducedMotion ? 0 : model.time)
      strung = true
    }
    const hand = drawCloudling(
      context,
      view.feet.x,
      view.feet.y,
      // A regular keeps its own look: Level 12's anonymous Cloudling, booking like anyone.
      looks[member] ? lookOf(looks[member], 'friendly') : 'friendly',
      mood,
      costume,
      // It jumps for joy when its answer comes, then hops now and then in the rain.
      poseTime(model, mood, member, fresh),
      model.level.region,
      cast[member],
      cloudlingShadow(model),
      facesLeft(spots[member]!.x),
      string,
    )
    // ...and its name on the grass, as outside the crowd: Aoi, and Akane once a booking
    // has given her one (Level 12).
    const known = looks[member]?.name
    if (known)
      caption(
        context,
        splitName(known).first,
        view.feet.x,
        view.feet.y + 13,
        11,
        'center',
        '#2f3b2b',
      )
    if (!strung) string(hand)
    context.restore()
  }
  // The named Cloudlings outside the crowd: at their places, kites in hand. In Level 4
  // the red Cloudling flies his own journey while the crowd uploads (flyOutsideCrowd).
  for (const kite of outside) {
    const script = model.level.flyOutsideCrowd
      ? model.scripts.find((each) => each.kiteRun.kite.id === kite.id)
      : undefined
    if (script) {
      moods[kite.id] = drawKiteAndCloudling(context, model, kite, script, costume, labelled, hits)
      continue
    }
    const feet = cloudlingPosition(kite.groundPosition)
    const result = model.results[kite.id]
    const mood = result ? moodAfter(kite.kind, result.outcome) : 'idle'
    moods[kite.id] = mood
    const hand = drawCloudling(
      context,
      feet.x,
      feet.y,
      lookOf(kite, kite.kind),
      mood,
      costume,
      poseTime(model, mood, kite.groundPosition, false),
      model.level.region,
      kite.look,
      cloudlingShadow(model),
      facesLeft(feet.x),
    )
    const rest = kiteRestFrom(feet)
    drawString(context, hand, rest, 0, model.time)
    drawKite(
      context,
      rest.x,
      rest.y,
      kite.kind,
      'flying',
      model.reducedMotion ? 0 : model.time,
      1,
      kiteOf(kite),
      facesLeft(feet.x),
    )
    if (kite.name)
      caption(
        context,
        splitName(kite.name).first,
        feet.x,
        feet.y + 13,
        11,
        'center',
        kite.kind === 'hostile' ? '#7c1d1d' : '#2f3b2b',
      )
  }
  for (const { member, view, at } of placed) {
    context.save()
    context.globalAlpha = view.opacity
    drawKite(
      context,
      at.x,
      at.y,
      'friendly',
      'flying',
      model.reducedMotion ? 0 : model.time,
      CROWD_KITE * kiteSizeOf(member),
      kitesUp[member],
      facesLeft(spots[member]!.x),
    )
    context.restore()
  }
  return { showers, moods }
}

/**
 * The crowd's answers on their way down: faint rain from the load balancer through the
 * internet gateway to the horizon, as in every other level (ADR 0054), for as long as
 * anyone is being answered; from the edge while Route 53 fails over (Level 12).
 */
function drawCrowdFall(
  context: CanvasRenderingContext2D,
  model: SkyViewModel,
  frame: CrowdFrame,
): void {
  const crowd = model.level.crowd
  if (!crowd || model.reducedMotion || !Number.isFinite(model.runTime)) return
  if (frame.index === 0 && frame.progress < RISE_TICKS) return
  const failoverId = frame.tick.backSoon > 0 ? failoverTargetOf(model.scene, crowd) : undefined
  const from = failoverId ?? (frame.tick.delivered > 0 ? crowd.loadBalancerId : undefined)
  const rect = from ? model.layout.clouds[from] : undefined
  if (!rect) return
  const gateway = resourcesOfKind(model.scene, 'internet-gateway')[0]
  const gate = gateway && !failoverId ? model.layout.clouds[gateway.id] : undefined
  const x = centreOf(gate ?? rect).x
  const underside = { x, y: rect.y + rect.height - 10 }
  // Thicker the more are answered, and it eases off with the day's last showers (ADR 0078).
  const easing = model.people ? rainEasing(model.people, model.elapsed) : 1
  const answers = Math.max(frame.tick.delivered, frame.tick.backSoon)
  drawFall(context, underside, { x, y: SKY.horizonY }, model.time, easing, false, answers)
}

/** The distribution the crowd's address fails over to, if its record has one (Level 12). */
function failoverTargetOf(scene: Scene, crowd: NonNullable<Level['crowd']>): string | undefined {
  if (!crowd.address) return undefined
  const zone = scene.resources.find((resource) => resource.id === crowd.address?.zoneId)
  if (zone?.kind !== 'route53-zone') return undefined
  return (
    zone.records.find((record) => record.name === crowd.address?.name)?.failoverTargetId ??
    undefined
  )
}

/**
 * Where the load balancer sends the crowd's kites on to: dots from it to each cloud
 * serving kites, in proportion to its room, so a fleet nobody sends kites to gets none.
 * (The kites' own strings show the way up to it.) Where there is no room, a note at
 * the load balancer says how many timed out; where the crowd is stopped, a note says where.
 */
function drawCrowdStream(
  context: CanvasRenderingContext2D,
  model: SkyViewModel,
  frame: CrowdFrame,
): void {
  const origin = { x: (SKY.left + WEATHER_STATION.x) / 2, y: SKY.groundY - 102 }
  const stream = crowdStream(frame.tick, model.scene, model.layout, origin)
  const seconds = model.reducedMotion ? 0 : model.runTime / 1000
  // Kites on the move, so only while they are: once they have landed the flight's clock reads
  // Infinity, whose remainder is NaN, and each dot was left standing at the end of its road
  // (Level 5's two blue dots, 29 December 2026).
  const moving = Number.isFinite(model.runTime)
  const dots = (path: Point[], count: number, colour: string) => {
    if (!moving || path.length < 2 || count <= 0) return
    const length = path.slice(1).reduce((sum, point, index) => {
      const from = path[index]!
      return sum + Math.hypot(point.x - from.x, point.y - from.y)
    }, 0)
    context.save()
    context.fillStyle = colour
    for (let dot = 0; dot < count; dot++) {
      const amount = ((((seconds * 55) / Math.max(1, length) + dot / count) % 1) + 1) % 1
      const point = alongPath(path, amount)
      context.globalAlpha = Math.min(1, amount * 6, (1 - amount) * 6) * 0.8
      context.beginPath()
      context.arc(point.x, point.y, 2.6, 0, Math.PI * 2)
      context.fill()
    }
    context.restore()
  }
  const tick = frame.tick
  const road = uploadRoad(model, tick)
  // The kites' strings show the way up to the load balancer; dots show where it sends
  // them on, and on again to the database if the application reads one, or to the bucket
  // it stores uploads in. Blue dots get an answer; red ones are turned away where they
  // stop; grey ones get no answer.
  const hub = stream.trunk.at(-1)
  if (hub) {
    const served = Math.min(tick.demand, tick.capacity)
    const turnedAway: Point[] = []
    for (const branch of stream.branches) {
      const count = Math.max(1, Math.round((branch.share * served) / 2))
      const colour =
        branch.outcome === 'delivered'
          ? '#2f6fb3'
          : branch.outcome === 'blocked'
            ? '#b5443a'
            : '#8a8a96'
      dots([hub, branch.to], count, colour)
      if (branch.database) {
        dots([branch.to, branch.database], count, colour)
        if (branch.outcome === 'blocked') turnedAway.push(branch.database)
      } else if (road && branch.outcome === 'delivered') {
        // A long road: enough dots to read as a stream along it.
        dots([branch.to, ...road], Math.max(4, count), colour)
      }
    }
    const noRoom = tick.capacity > 0 ? Math.max(0, tick.demand - tick.capacity) : 0
    if (noRoom > 0) {
      const kites = `${noRoom} kite${noRoom === 1 ? '' : 's'}`
      // A web ACL's caption sits at the right of the net (Level 12), so there the note
      // goes beside the load balancer instead, on two lines.
      const balancerId = model.level.crowd?.loadBalancerId
      const balancer = balancerId ? model.layout.clouds[balancerId] : undefined
      const netCaption = resourcesOfKind(model.scene, 'waf-web-acl').some(
        (acl) => acl.loadBalancerId === balancerId,
      )
      if (netCaption && balancer) {
        const x = balancer.x + balancer.width + 4
        const middle = balancer.y + balancer.height / 2
        caption(context, 'no room for', x, middle - 7, 12, 'left', '#9b2c22')
        caption(context, kites, x, middle + 7, 12, 'left', '#9b2c22')
      } else {
        caption(context, `no room for ${kites}`, hub.x + 96, hub.y - 6, 12, 'left', '#9b2c22')
      }
    }
    const at = turnedAway[0]
    if (at) {
      caption(context, '✕ turned away here', at.x + 70, at.y - 4, 12, 'left', '#9b2c22')
    }
  }
  if (stream.databaseNote) {
    const { at, label } = stream.databaseNote
    caption(context, label, at.x, at.y, 12, 'center', '#9b2c22')
  }
  if (stream.stoppedAt) {
    caption(
      context,
      stream.stoppedLabel,
      stream.stoppedAt.x + 14,
      stream.stoppedAt.y,
      12,
      'left',
      '#9b2c22',
    )
  }
  // Level 12: while Route 53 fails over, everyone at the address gets the back-soon page
  // from the edge.
  const crowd = model.level.crowd
  const failoverId = crowd ? failoverTargetOf(model.scene, crowd) : undefined
  const edge = failoverId ? model.layout.clouds[failoverId] : undefined
  if (tick.backSoon > 0 && edge)
    caption(
      context,
      `“Seats are back soon”: ${tick.backSoon} visitor${tick.backSoon === 1 ? '' : 's'}`,
      edge.x + edge.width / 2,
      // Above the origin's caption, and clear of the database's beside the VPC.
      edge.y - 56,
      12,
      'center',
      '#2f5d93',
    )
  // ...and the preview's viewers, counted at the edge as the night goes on.
  const audience = model.audience
  const watched = audience ? viewersOf(audience) : undefined
  const screen = watched ? model.layout.clouds[watched] : undefined
  if (audience && screen && audience.views > 0) {
    const sofar = audience.perTick.slice(0, frame.index + 1).reduce((sum, each) => sum + each, 0)
    const served = Math.round((sofar * audience.delivered) / audience.views)
    const terabytes = (audience.terabytes * served) / Math.max(1, audience.delivered)
    caption(
      context,
      served > 0
        ? `Preview: ${served.toLocaleString('en-GB')} views · ${terabytes.toFixed(1)} TB`
        : 'Preview: no views served',
      screen.x + screen.width / 2,
      screen.y + screen.height + 26,
      11,
      'center',
      served > 0 ? '#2f5d93' : '#9b2c22',
    )
  }
}

/**
 * Level 4: the road a crowd's uploads take from the servers to the bucket they're stored
 * in. The public road, out through the NAT Gateway and the Internet Gateway, if that's
 * how this minute's uploads went; else along the endpoint's pipe, if there is one. Null for a crowd
 * that stores nothing, or whose uploads have no road.
 */
function uploadRoad(model: SkyViewModel, tick: TickRecord): Point[] | null {
  const call = model.level.crowd?.backendCall
  const bucket = call
    ? model.scene.resources.find((each) => each.id === call.destinationId)
    : undefined
  const rect = bucket?.kind === 's3-bucket' ? model.layout.clouds[bucket.id] : undefined
  if (!rect) return null
  const end = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
  const via = tick.natCarried[0]
  if (via) {
    const centre = (box: Rect) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 })
    const nat = model.layout.clouds[via.natGatewayId]
    const gateway = resourcesOfKind(model.scene, 'internet-gateway')[0]
    const igw = gateway ? model.layout.clouds[gateway.id] : undefined
    return [...(nat ? [centre(nat)] : []), ...(igw ? [centre(igw)] : []), end]
  }
  const tube = tubeOf(model.scene, model.layout)
  return tube ? [tube.from, tube.to] : null
}

/**
 * Level 4: the coins a NAT Gateway takes for the data it carries, a coin for every
 * NAT_CONNECTIONS_PER_COIN connections. Each falls from the gateway in the minute it is
 * earned, and a note beside it keeps the count.
 */
function drawNatCoins(
  context: CanvasRenderingContext2D,
  model: SkyViewModel,
  frame: CrowdFrame,
): void {
  const record = model.crowd
  if (!record) return
  const ids = new Set(
    record.ticks.flatMap((tick) => tick.natCarried.map((each) => each.natGatewayId)),
  )
  for (const id of ids) {
    const rect = model.layout.clouds[id]
    if (!rect) continue
    const carried = (upTo: number) =>
      record.ticks
        .slice(0, upTo)
        .reduce(
          (sum, tick) =>
            sum + (tick.natCarried.find((each) => each.natGatewayId === id)?.kites ?? 0),
          0,
        )
    const before = natDataCoins(carried(frame.index))
    const after = natDataCoins(carried(frame.index + 1))
    // The minute's coins drop once its kites have settled, then fade on the ground below.
    const falling = Math.max(0, (frame.progress - SETTLE) / (1 - SETTLE))
    const shown = falling > 0 || model.reducedMotion ? after : before
    for (let coin = before; coin < after && !model.reducedMotion && falling > 0; coin++) {
      const x = rect.x + rect.width / 2 + (coin - before - (after - before - 1) / 2) * 14
      const y = rect.y + rect.height - 4 + falling * 30
      context.save()
      context.globalAlpha = Math.min(1, (1 - falling) * 4)
      drawCoin(context, x, y)
      context.restore()
    }
    // Under the gateway's name, where the coins fall.
    if (shown > 0)
      caption(
        context,
        `${shown} coin${shown === 1 ? '' : 's'} for data`,
        rect.x + rect.width / 2,
        rect.y + rect.height + 30,
        12,
        'center',
        '#7a5a12',
      )
  }
}

/** A gold coin, 10 pixels across. */
function drawCoin(context: CanvasRenderingContext2D, x: number, y: number): void {
  context.fillStyle = '#e2b23a'
  context.strokeStyle = '#8a6514'
  context.lineWidth = 1.4
  context.beginPath()
  context.arc(x, y, 5, 0, Math.PI * 2)
  context.fill()
  context.stroke()
  context.fillStyle = '#8a6514'
  context.fillRect(x - 0.7, y - 2.5, 1.4, 5)
}

/** The distribution the audience's address leads to, if it leads to one (Level 12). */
function viewersOf(audience: AudienceRecord): string | undefined {
  const result = audience.results[0]?.result
  const edge = result?.trace.find((step) => step.check === 'edge')
  return edge?.at.kind === 'resource' ? edge.at.id : undefined
}

/**
 * CloudWatch, as a weather station on the ground at the right: a dial for the CPU of
 * the load balancer's targets, with the scaling policy's target marked on it; a bell
 * that rings when an alarm goes into ALARM; an anemometer that spins faster as more
 * kites fly; and a readout of the minute, the CPU and the room. Shown in crowd levels.
 */
/**
 * Where the weather station's parts are: on Simon's picture, from its named points
 * (assets/manifest.json, station.body: ADR 0049), or the pencil placeholder's.
 * `dial.r` is the face's radius, `dial.rim` the bezel's outer edge.
 */
type StationParts = {
  painted: boolean
  dial: Point & { r: number; rim: number }
  bell: Point
  cups: Point
  /** How far the anemometer's cups reach either side of its hub. */
  cupsReach: number
}

function stationParts(painted: boolean): StationParts {
  const { x, y } = WEATHER_STATION
  const placeholder: StationParts = {
    painted: false,
    dial: { x, y: y - 70, r: 24, rim: 24 },
    bell: { x: x + 18, y: y - 104 },
    cups: { x, y: y - 120 },
    cupsReach: 14,
  }
  if (!painted) return placeholder
  const at = (name: string) => artPoint('station.body', name, WEATHER_STATION)
  const [dial, face, rim, bell, cups, cupsEnd] = [
    'dial',
    'dial-face',
    'dial-rim',
    'bell',
    'cups',
    'cups-end',
  ].map(at)
  if (!dial || !face || !rim || !bell || !cups || !cupsEnd) return placeholder
  return {
    painted: true,
    dial: { ...dial, r: face.x - dial.x, rim: rim.x - dial.x },
    bell,
    cups,
    cupsReach: cupsEnd.x - cups.x,
  }
}

/**
 * The painted anemometer's cups can't turn, so while kites fly the wind is drawn round
 * them, as a manga draws it: one arc for a few kites, up to three for a crowd (ADR 0049).
 */
function drawWindAround(context: CanvasRenderingContext2D, parts: StationParts, kites: number) {
  if (kites <= 0) return
  const arcs = kites >= 24 ? 3 : kites >= 8 ? 2 : 1
  context.save()
  context.strokeStyle = withOpacity(PENCIL, 0.8)
  context.lineWidth = 1.2
  context.lineCap = 'round'
  for (let arc = 0; arc < arcs; arc++) {
    // The front of the cups' circle, seen from the side: a flat ellipse below the hub.
    context.beginPath()
    context.ellipse(
      parts.cups.x,
      parts.cups.y + 1,
      parts.cupsReach + 3 + arc * 2.5,
      3 + arc * 1.5,
      0,
      Math.PI * 0.12,
      Math.PI * 0.88,
    )
    context.stroke()
  }
  context.restore()
}

/** The dial's hand at `angle`: the final art's needle, or one drawn to the dial's size. */
function drawDialHand(
  context: CanvasRenderingContext2D,
  parts: StationParts,
  angle: number,
  colour: string,
): void {
  const { dial, painted } = parts
  if (drawArtAt(context, 'station.needle', dial, { angle, scale: dial.r / 24 })) return
  const length = dial.r - (painted ? 3.2 : 6)
  context.save()
  context.beginPath()
  context.moveTo(dial.x, dial.y)
  context.lineTo(dial.x + Math.cos(angle) * length, dial.y + Math.sin(angle) * length)
  context.strokeStyle = colour
  context.lineWidth = painted ? 1.5 : 2.2
  context.lineCap = 'round'
  context.stroke()
  // Its pivot: a pencil dot, or on the painted dial a brass cap like its bezel.
  context.beginPath()
  context.arc(dial.x, dial.y, painted ? 1.9 : 2.5, 0, Math.PI * 2)
  context.fillStyle = painted ? '#c9a24a' : PENCIL
  context.fill()
  if (painted) {
    context.strokeStyle = INK
    context.lineWidth = 0.8
    context.stroke()
  }
  context.restore()
}

function drawWeatherStation(
  context: CanvasRenderingContext2D,
  model: SkyViewModel,
  frame: CrowdFrame | null,
): void {
  const { x, y } = WEATHER_STATION
  const tick = frame?.tick
  const record = model.crowd
  const policyGroup = resourcesOfKind(model.scene, 'auto-scaling-group').find(
    (group) => group.scaling !== null,
  )
  const target = policyGroup?.scaling?.targetCpuPercent
  // A group nobody sends kites to runs at 0%, whatever the dial shows for the targets.
  const policyIdle = policyGroup !== undefined && !isAttached(model.scene, policyGroup.id)
  context.save()
  context.strokeStyle = PENCIL
  context.lineCap = 'round'
  context.lineWidth = 2

  // Post, tripod feet and the bell's arm: the final art's body, or pencil lines.
  const body = drawArtAt(context, 'station.body', { x, y })
  if (!body) {
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(x, y - 116)
    context.moveTo(x - 12, y)
    context.lineTo(x, y - 16)
    context.lineTo(x + 12, y)
    context.moveTo(x, y - 104)
    context.lineTo(x + 18, y - 104)
    context.stroke()
  }
  const parts = stationParts(body)

  // Anemometer at the top: three cups, spinning with the number of kites in the air. The
  // painted cups stay still, and the wind is drawn round them while kites fly.
  const flying = tick !== undefined && (frame?.progress ?? 1) < 1
  if (parts.painted) drawWindAround(context, parts, flying ? tick.demand : 0)
  const spin =
    model.reducedMotion || !tick || (frame?.progress ?? 1) >= 1
      ? 0.4
      : (model.time / 1000) * (0.6 + tick.demand / 10)
  context.lineWidth = 1.4
  const cupFrames = 6 // assets/manifest.json: station.anemometer, one turn
  const cups =
    parts.painted ||
    drawArtAt(
      context,
      'station.anemometer',
      { x, y: y - 120 },
      {
        frame: Math.floor(((((spin / (Math.PI * 2)) % 1) + 1) % 1) * cupFrames),
      },
    )
  for (let arm = 0; arm < (cups ? 0 : 3); arm++) {
    const angle = spin + (arm * Math.PI * 2) / 3
    const cup = { x: x + Math.cos(angle) * 14, y: y - 120 + Math.sin(angle) * 4 }
    context.beginPath()
    context.moveTo(x, y - 120)
    context.lineTo(cup.x, cup.y)
    context.stroke()
    context.beginPath()
    context.arc(cup.x, cup.y, 3, 0, Math.PI * 2)
    context.fillStyle = '#e9e2cf'
    context.fill()
    context.stroke()
  }

  // The dial: CPU from 0% (lower left) round to 100% (lower right). The painted face is
  // smaller than the placeholder's, so the bands, tick and needle are drawn to its size.
  const dial = parts.dial
  const painted = parts.painted
  const angleOf = (percent: number) => Math.PI * 0.75 + (percent / 100) * Math.PI * 1.5
  if (!painted && !drawArtAt(context, 'station.dial', dial)) {
    context.beginPath()
    context.arc(dial.x, dial.y, dial.r, 0, Math.PI * 2)
    context.fillStyle = '#fffdf5'
    context.fill()
    context.lineWidth = 2
    context.stroke()
  }
  // Scale: green while there is headroom, amber above the target, red near full.
  const band = (from: number, to: number, colour: string) => {
    context.beginPath()
    context.arc(dial.x, dial.y, dial.r - (painted ? 2.2 : 4), angleOf(from), angleOf(to))
    context.strokeStyle = colour
    context.lineWidth = painted ? 2.6 : 4
    context.stroke()
  }
  band(0, target ?? 70, '#7fb685')
  band(target ?? 70, 90, '#e0b54a')
  band(90, 100, '#c4553f')
  if (target !== undefined) {
    // The policy's target, as a pencil tick across the scale.
    const angle = angleOf(target)
    const [inner, outer] = painted ? [dial.r - 5.5, dial.r + 1.5] : [dial.r - 9, dial.r + 3]
    context.beginPath()
    context.moveTo(dial.x + Math.cos(angle) * inner, dial.y + Math.sin(angle) * inner)
    context.lineTo(dial.x + Math.cos(angle) * outer, dial.y + Math.sin(angle) * outer)
    context.strokeStyle = PENCIL
    context.lineWidth = painted ? 1.4 : 2
    context.stroke()
  }
  const cpu = record && frame ? dialCpuAt(record, model.runTime) : 0
  const alarm = record && frame ? alarmAt(record, model.runTime) : 'ok'
  const needle = angleOf(cpu)
  // The hand turns about its pivot: the final art's needle, or one drawn here.
  drawDialHand(context, parts, needle, alarm !== 'ok' ? '#9b2c22' : PENCIL)

  // The bell, which swings while it rings.
  const ringing = record !== null && bellRingingAt(record, model.runTime)
  const swing = ringing && !model.reducedMotion ? Math.sin(model.time / 55) * 0.55 : 0
  context.strokeStyle = PENCIL
  context.lineWidth = 2
  if (!drawArtAt(context, 'station.bell', parts.bell, { angle: swing })) {
    context.save()
    context.translate(parts.bell.x, parts.bell.y)
    context.rotate(swing)
    context.beginPath()
    context.moveTo(-7, 13)
    context.quadraticCurveTo(-6, 1, 0, 1)
    context.quadraticCurveTo(6, 1, 7, 13)
    context.closePath()
    context.fillStyle = '#d9b44a'
    context.fill()
    context.stroke()
    context.restore()
  }
  context.restore()
  // Where a bucket fills the S3 column above (Levels 4 and 12), the readout goes on a
  // board beside the post, and the bell's "ding!" moves to the post's other side.
  const onBoard = readoutOnBoard(model.scene, skyExtrasOf(model.level))
  if (ringing)
    caption(
      context,
      'ding!',
      onBoard ? x - 22 : parts.bell.x + 12,
      parts.bell.y - 8,
      12,
      onBoard ? 'right' : 'left',
      '#7a5a12',
    )
  const bookings = model.level.crowd?.address !== undefined
  if (onBoard) {
    drawReadoutBoard(context, model, frame, { cpu, alarm, target, policyIdle, bookings })
    return
  }

  // The readout, in the open sky above: minute, CPU against the target, alarm, room. A
  // crowd at an address (Level 12) adds the seats sold so far and the back-soon page,
  // above the rest.
  const left = x - 28
  const top = y - 216 - READOUT_RISE - (bookings ? 18 : 0)
  // A night with a clock gives the time beside the name; a day gives the minute below it.
  const clock = tick && record?.startsAt ? ` · ${clockAt(record.startsAt, frame.index)}` : ''
  caption(context, `CloudWatch${clock}`, left, top, 14, 'left')
  if (!tick) {
    caption(context, 'CPU of the targets', left, top + 18, 11, 'left', '#57536a')
    return
  }
  if (bookings && record) {
    const sofar = record.ticks.slice(0, frame.index + 1)
    const sold = sofar.reduce((sum, each) => sum + each.delivered, 0)
    const backSoon = sofar.reduce((sum, each) => sum + each.backSoon, 0)
    caption(context, `Seats sold: ${sold.toLocaleString('en-GB')}`, left, top + 18, 13, 'left')
    caption(
      context,
      backSoon > 0 ? `Back-soon page: ${backSoon.toLocaleString('en-GB')} visitors` : ' ',
      left,
      y - 198 - READOUT_RISE,
      11,
      'left',
      '#57536a',
    )
  } else {
    caption(
      context,
      record?.startsAt ? clockAt(record.startsAt, frame.index) : `Minute ${frame.index}`,
      left,
      y - 198 - READOUT_RISE,
      12,
      'left',
      '#57536a',
    )
  }
  caption(
    context,
    `CPU ${Math.round(cpu)}%${target !== undefined ? ` · target ${target}%` : ''}`,
    left,
    y - 180 - READOUT_RISE,
    14,
    'left',
  )
  // Level 12's night: the app failing, or Spot reclaimed, matters more than an alarm.
  const event = tick.appDown
    ? 'App failing: Route 53 fails over'
    : tick.spotUnavailable
      ? 'Spot reclaimed: none to be had'
      : null
  if (event !== null) {
    context.save()
    context.font = `11px ${CAPTION_FONT}`
    const width = context.measureText(event).width + 12
    // Kept inside the sky: the readout's column is close to its right edge.
    const badgeX = Math.min(left, SKY.right - 2 - width)
    context.fillStyle = '#7a3b12'
    context.fillRect(badgeX, y - 170 - READOUT_RISE, width, 17)
    context.fillStyle = '#ffffff'
    context.textBaseline = 'middle'
    context.fillText(event, badgeX + 6, y - 161.5 - READOUT_RISE)
    context.restore()
  } else if (alarm !== 'ok') {
    // A square red badge with words, so the alarm never depends on colour alone.
    const text =
      alarm === 'high-cpu' ? 'ALARM: CPU high, scaling out' : 'ALARM: CPU low, scaling in'
    context.save()
    context.font = `11px ${CAPTION_FONT}`
    const width = context.measureText(text).width + 12
    context.fillStyle = '#9b2c22'
    context.fillRect(left, y - 170 - READOUT_RISE, width, 17)
    context.fillStyle = '#ffffff'
    context.textBaseline = 'middle'
    context.fillText(text, left + 6, y - 161.5 - READOUT_RISE)
    context.restore()
  } else if (target === undefined) {
    // No scaling policy, so no alarm: CloudWatch measures, but nothing acts on it.
    caption(
      context,
      'No alarm: no scaling policy',
      left,
      y - 161 - READOUT_RISE,
      11,
      'left',
      '#57536a',
    )
  } else if (policyIdle) {
    caption(
      context,
      `${policyGroup.name}: 0%, gets no kites`,
      left,
      y - 161 - READOUT_RISE,
      11,
      'left',
      '#8a4b12',
    )
  } else {
    caption(context, 'OK', left, y - 161 - READOUT_RISE, 12, 'left', '#2f5f34')
  }
  caption(
    context,
    `${tick.demand} kites · room for ${tick.capacity}`,
    left,
    y - 143 - READOUT_RISE,
    12,
    'left',
  )
  caption(
    context,
    `${tick.targetsInService} healthy host${tick.targetsInService === 1 ? '' : 's'}`,
    left,
    y - READOUT_LAST_ROW,
    12,
    'left',
    tick.targetsInService === 0 ? '#9b2c22' : '#57536a',
  )
}

/**
 * The weather station's readout on its board (STATION_BOARD), beside the post: the same
 * readings as in the open sky, one short row each, the long ones over two rows. The
 * board is narrower than the open sky, so the clock joins CloudWatch's name, and the
 * back-soon page and the alarm are put in fewer words.
 */
function drawReadoutBoard(
  context: CanvasRenderingContext2D,
  model: SkyViewModel,
  frame: CrowdFrame | null,
  reading: {
    cpu: number
    alarm: ReturnType<typeof alarmAt>
    target: number | undefined
    policyIdle: boolean
    bookings: boolean
  },
): void {
  const { cpu, alarm, target, policyIdle, bookings } = reading
  const tick = frame?.tick
  const record = model.crowd
  const { x: left, width } = STATION_BOARD
  let row = STATION_BOARD.y + 10
  const line = (text: string, size = 11, colour = '#57536a') => {
    caption(context, text, left, row, size, 'left', colour, width)
    row += 15
  }
  // A filled badge with words, so an alarm or an event never depends on colour alone.
  const badge = (lines: string[], colour: string) => {
    context.save()
    context.font = `11px ${CAPTION_FONT}`
    const widest = Math.max(...lines.map((text) => context.measureText(text).width))
    context.fillStyle = colour
    context.fillRect(left, row - 8, Math.min(width, widest + 12), lines.length * 15 + 1)
    context.fillStyle = '#ffffff'
    context.textBaseline = 'middle'
    lines.forEach((text, index) => context.fillText(text, left + 6, row + index * 15, width - 12))
    context.restore()
    row += lines.length * 15
  }

  const clock = tick && record?.startsAt ? ` · ${clockAt(record.startsAt, frame.index)}` : ''
  line(`CloudWatch${clock}`, clock ? 12 : 13, '#3d3a48')
  if (!tick || !frame) {
    line('CPU of the targets')
    return
  }
  if (bookings && record) {
    const sofar = record.ticks.slice(0, frame.index + 1)
    const sold = sofar.reduce((sum, each) => sum + each.delivered, 0)
    const backSoon = sofar.reduce((sum, each) => sum + each.backSoon, 0)
    line(`Seats sold: ${sold.toLocaleString('en-GB')}`, 11, '#3d3a48')
    line(backSoon > 0 ? `Back-soon: ${backSoon.toLocaleString('en-GB')}` : ' ')
  } else line(record?.startsAt ? clockAt(record.startsAt, frame.index) : `Minute ${frame.index}`)
  line(`CPU ${Math.round(cpu)}%`, 14, '#3d3a48')
  if (target !== undefined) line(`target ${target}%`)
  const policyGroup = resourcesOfKind(model.scene, 'auto-scaling-group').find(
    (group) => group.scaling !== null,
  )
  if (tick.appDown) badge(['App failing:', 'Route 53 fails over'], '#7a3b12')
  else if (tick.spotUnavailable) badge(['Spot reclaimed:', 'none to be had'], '#7a3b12')
  else if (alarm !== 'ok')
    badge(
      alarm === 'high-cpu' ? ['ALARM: CPU high', 'scaling out'] : ['ALARM: CPU low', 'scaling in'],
      '#9b2c22',
    )
  else if (target === undefined) {
    // No scaling policy, so no alarm: CloudWatch measures, but nothing acts on it.
    line('No alarm:')
    line('no scaling policy')
  } else if (policyIdle && policyGroup) {
    line(`${policyGroup.name}: 0%`, 11, '#8a4b12')
    line('gets no kites', 11, '#8a4b12')
  } else line('OK', 12, '#2f5f34')
  line(`${tick.demand} kites · room for ${tick.capacity}`, 11, '#3d3a48')
  line(
    `${tick.targetsInService} healthy host${tick.targetsInService === 1 ? '' : 's'}`,
    11,
    tick.targetsInService === 0 ? '#9b2c22' : '#57536a',
  )
}

/** Splits text into lines no wider than `maxWidth` at the current font. */
function wrapText(context: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const attempt = line ? `${line} ${word}` : word
    if (line && context.measureText(attempt).width > maxWidth) {
      lines.push(line)
      line = word
    } else line = attempt
  }
  if (line) lines.push(line)
  return lines
}

/** How a flight must have gone for a Cloudling to be in a pose: none yet, in pose 1. */
const POSED: Partial<Record<Mood, FlowOutcome>> = {
  cheer: 'delivered',
  droop: 'dropped',
  snicker: 'breach',
  stamp: 'blocked',
}

/**
 * A clicked Cloudling says what it wants in a speech bubble above its head. It
 * replaces the caption that used to sit under every Cloudling.
 */
function drawSpeech(
  context: CanvasRenderingContext2D,
  model: SkyViewModel,
  moods: Readonly<Record<string, Mood>>,
): void {
  const speech = model.speech
  if (!speech) return
  const index = model.population.findIndex((kite) => kite.id === speech.kiteId)
  const kite = model.population[index]
  if (!kite) return
  // In a crowd level the regulars stand in the crowd once it has gathered.
  const feet =
    model.people && model.level.crowd
      ? (crowdSpots(model.population)[index] ?? cloudlingPosition(kite.groundPosition))
      : cloudlingPosition(kite.groundPosition)
  const hostile = kite.kind === 'hostile'

  // Once its kite has landed, a Cloudling may say something else (Level 10's artists:
  // "Got frame 12" rather than "Is frame 12 in yet?"). While the kites are still up, its
  // face and its words go by the pose it is in at this moment, so the two always agree.
  const result = model.results[kite.id]
  const outcome = result ? result.outcome : POSED[moods[kite.id] ?? 'idle']
  // What it says, and the face it says it with: by its kite's last flight, and the level
  // done (src/game/speech.ts, ADRs 0059 and 0062).
  const { words, mood } = speechOf(
    kite,
    outcome,
    model.levelDone ?? false,
    result?.sameBusiness ?? true,
  )
  const face = faceArtId(lookOf(kite, kite.kind), mood, kite.look)
  const portrait = face !== null && artPicture(face) !== null ? face : null

  context.save()
  // A named speaker's bubble starts with who is talking, in bold, on a nameplate of the
  // region's fill, as in a comic (ADR 0038). Paper inside, ink outlines, and the region's
  // halftone as its shadow; a red kite's speaker keeps its red. A Cloudling with a
  // portrait has a bigger bubble, its face on the left, its name and words beside it
  // (Simon, 23 December 2026).
  const theme = REGION_UI[model.level.region]
  const speaker = kite.name ? splitName(kite.name).first : undefined
  const big = portrait !== null
  const lineHeight = big ? 18 : 17
  context.font = `bold ${big ? 13 : 12}px ${CAPTION_FONT}`
  const speakerWidth = speaker ? context.measureText(speaker).width : 0
  context.font = `${big ? 14 : 13}px ${CAPTION_FONT}`
  const lines = wrapText(context, words, big ? 190 : 170)
  const textWidth = Math.max(speakerWidth, ...lines.map((line) => context.measureText(line).width))
  const plate = speaker ? (big ? 25 : 23) : 0
  const pad = 8
  const frame = portrait ? { width: ART[portrait].width, height: ART[portrait].height } : null
  // The portrait's share of the width. It is at the bubble's left, the words after it; and
  // for a Cloudling facing left, turned as its poses are, at the right: it always looks in
  // over its words (ADR 0065).
  const column = frame ? pad + frame.width + 4 : 0
  const turned = facesLeft(feet.x)
  const width = column + textWidth + 22
  const height = Math.max(
    plate + lines.length * lineHeight + 14,
    frame ? frame.height + pad * 2 : 0,
  )
  // Over the speaker's head and above its kite, or beside its open log (bubble.ts).
  const bubble = placeBubble(feet, { width, height }, model.log ?? null)
  const { x, y } = bubble
  const wordsFrom = turned ? x : x + column
  context.globalAlpha = speech.opacity
  const ink = hostile ? '#7c1d1d' : INK

  context.fillStyle = withOpacity(theme.halftone, HALFTONE_OPACITY)
  roundedRectPath(context, { x: x + 4, y: y + 4, width, height }, 10)
  context.fill()
  context.fillStyle = UI_PAPER
  roundedRectPath(context, { x, y, width, height }, 10)
  context.fill()
  if (speaker) {
    context.save()
    roundedRectPath(context, { x, y, width, height }, 10)
    context.clip()
    context.fillStyle = theme.fill
    context.fillRect(wordsFrom, y, width - column, plate)
    context.restore()
    context.strokeStyle = ink
    context.lineWidth = 1
    context.beginPath()
    context.moveTo(wordsFrom, y + plate)
    context.lineTo(wordsFrom + width - column, y + plate)
    context.stroke()
  }
  // The portrait: the speaker's face, in a panel of the region's fill, inked round.
  if (portrait && frame) {
    const panel = {
      x: turned ? x + width - pad - frame.width : x + pad,
      y: y + (height - frame.height) / 2,
      ...frame,
    }
    context.save()
    roundedRectPath(context, panel, 6)
    context.clip()
    context.fillStyle = withOpacity(theme.fill, 0.45)
    context.fillRect(panel.x, panel.y, panel.width, panel.height)
    if (turned) {
      context.translate(panel.x * 2 + panel.width, 0)
      context.scale(-1, 1)
    }
    drawArt(context, portrait, panel)
    context.restore()
    context.strokeStyle = ink
    context.lineWidth = 1.2
    roundedRectPath(context, panel, 6)
    context.stroke()
  }
  context.fillStyle = UI_PAPER
  context.strokeStyle = ink
  context.lineWidth = 1.6
  roundedRectPath(context, { x, y, width, height }, 10)
  context.stroke()
  // The tail points down at the speaker's head, past its kite. Its paper covers the
  // bubble's outline where they join.
  const [left, right] = pointerSides(bubble)
  const outline = [...left, ...[...right].reverse()]
  const join = [left[0]!, right[0]!]
  context.beginPath()
  outline.forEach((point) => context.lineTo(point.x, point.y - (join.includes(point) ? 1 : 0)))
  context.closePath()
  context.fill()
  context.beginPath()
  outline.forEach((point) => context.lineTo(point.x, point.y))
  context.stroke()

  context.fillStyle = ink
  context.textAlign = 'left'
  context.textBaseline = 'middle'
  if (speaker) {
    context.font = `bold ${big ? 13 : 12}px ${CAPTION_FONT}`
    context.fillText(speaker, wordsFrom + 11, y + plate / 2 + 1)
    context.font = `${big ? 14 : 13}px ${CAPTION_FONT}`
  }
  lines.forEach((line, row) =>
    context.fillText(line, wordsFrom + 11, y + plate + 15 + row * lineHeight),
  )
  context.restore()
}

function drawDrag(context: CanvasRenderingContext2D, model: SkyViewModel): void {
  const drag = model.drag
  if (!drag) return
  context.save()
  if (drag.kind === 'place') {
    // Only the zone under the pointer lights up: the player has to find where the cloud belongs.
    const hovered = zoneAt(drag.zones, drag.point)
    if (hovered) {
      const pulse = model.reducedMotion ? 0.5 : 0.5 + Math.sin(model.time / 220) * 0.15
      context.fillStyle = `rgba(255, 255, 255, ${0.35 + pulse * 0.25})`
      context.strokeStyle = '#3f6fa8'
      context.lineWidth = 2.5
      context.setLineDash([7, 5])
      roundedRectPath(context, hovered.rect, 12)
      context.fill()
      context.stroke()
    }
    // The ghost follows the pointer, in the cloud's final art once it has arrived (ADR 0050).
    // The S3 tower is drawn at half size so it does not hide the sky.
    const size = spriteSize(drag.resourceKind)
    const scale = drag.resourceKind === 's3-bucket' ? 0.5 : 1
    const width = size.width * scale
    const height = size.height * scale
    drawCloud(
      context,
      GENUS_OF[drag.resourceKind],
      drag.point.x - width / 2,
      drag.point.y - height / 2,
      width,
      height,
      {
        tint: ['#dbe9f5'],
        sunlight: 0,
        opacity: 0.75,
        art: spriteIdOf(drag.resourceKind),
      },
    )
  } else {
    context.strokeStyle = '#6a6578'
    context.lineWidth = 2
    context.setLineDash([5, 5])
    context.beginPath()
    context.moveTo(drag.from.x, drag.from.y)
    context.lineTo(drag.to.x, drag.to.y)
    context.stroke()
  }
  context.restore()
}

// ---------------------------------------------------------------------------
// The pipeline (Level 11, ADR 0027)
// ---------------------------------------------------------------------------

/** Where a pipeline link leaves one cloud and reaches the next. */
function linkEnds(layout: SceneLayout, link: PipelineLink): { from: Point; to: Point } | null {
  const from = layout.clouds[link.fromId]
  const to = layout.clouds[link.toId]
  if (!from || !to) return null
  const a = centreOf(from)
  const b = centreOf(to)
  // A redrive (a queue to its dead-letter queue, below it) runs down the right side,
  // round the function between them (ADR 0030).
  if (link.kind === 'redrive')
    return {
      from: { x: from.x + from.width - 4, y: a.y },
      to: { x: to.x + to.width - 4, y: b.y },
    }
  // From the bucket (to the right of the column), leave from its left side.
  if (from.x > to.x + to.width)
    return { from: { x: from.x + 6, y: a.y }, to: { x: to.x + to.width - 6, y: b.y } }
  // To a bucket (a function saving its result), arrive at its left side.
  if (to.x > from.x + from.width)
    return { from: { x: from.x + from.width - 6, y: a.y }, to: { x: to.x + 6, y: b.y } }
  if (to.y > from.y + from.height)
    return { from: { x: a.x, y: from.y + from.height - 4 }, to: { x: b.x, y: to.y + 4 } }
  return { from: a, to: b }
}

/** The bend of a link's curve: above it, or out to the right for a redrive. */
function linkControl(from: Point, to: Point, kind?: PipelineLink['kind']): Point {
  return kind === 'redrive'
    ? { x: Math.max(from.x, to.x) + 48, y: (from.y + to.y) / 2 }
    : { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 18 }
}

function pointOnLink(from: Point, to: Point, t: number, kind?: PipelineLink['kind']): Point {
  const control = linkControl(from, to, kind)
  const u = 1 - t
  return {
    x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
    y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
  }
}

/**
 * The pipeline's connections: a wisp bridge for each, in the direction messages travel,
 * with an arrowhead (brief, Section 5: "Connected: a wisp bridge"). During the night,
 * rain runs along each link that carried messages that minute; an alarm's links are a
 * fine dashed thread.
 */
function drawPipelineLinks(
  context: CanvasRenderingContext2D,
  model: SkyViewModel,
  night: NightFrame | null,
): void {
  const { scene, layout } = model
  const links = pipelineLinks(scene)
  if (links.length === 0) return
  const traffic =
    model.pipeline && night && !night.done ? linkTraffic(scene, model.pipeline, night.minute) : null
  context.save()
  for (const link of links) {
    const ends = linkEnds(layout, link)
    if (!ends) continue
    const { from, to } = ends
    const control = linkControl(from, to, link.kind)
    const alarmLink = link.kind === 'watch' || link.kind === 'notify'
    const redrive = link.kind === 'redrive'
    const trace = () => {
      context.beginPath()
      context.moveTo(from.x, from.y)
      context.quadraticCurveTo(control.x, control.y, to.x, to.y)
    }
    if (!alarmLink) {
      context.setLineDash([])
      context.lineWidth = 7
      context.strokeStyle = 'rgba(255, 255, 255, 0.75)'
      trace()
      context.stroke()
    }
    context.lineWidth = alarmLink ? 1.1 : 1.4
    // Alarms red and fine; a redrive amber, the way set-aside messages go; the rest blue.
    context.strokeStyle = alarmLink
      ? 'rgba(155, 44, 34, 0.7)'
      : redrive
        ? 'rgba(138, 75, 18, 0.85)'
        : 'rgba(70, 90, 130, 0.8)'
    context.setLineDash(alarmLink ? [2, 4] : [5, 4])
    trace()
    context.stroke()
    // The arrowhead, pointing along the curve's end.
    const before = pointOnLink(from, to, 0.92, link.kind)
    const angle = Math.atan2(to.y - before.y, to.x - before.x)
    context.setLineDash([])
    context.fillStyle = alarmLink
      ? 'rgba(155, 44, 34, 0.8)'
      : redrive
        ? 'rgba(138, 75, 18, 0.9)'
        : 'rgba(70, 90, 130, 0.9)'
    context.beginPath()
    context.moveTo(to.x, to.y)
    context.lineTo(to.x - Math.cos(angle - 0.45) * 8, to.y - Math.sin(angle - 0.45) * 8)
    context.lineTo(to.x - Math.cos(angle + 0.45) * 8, to.y - Math.sin(angle + 0.45) * 8)
    context.closePath()
    context.fill()

    // Rain along the link: one drop per message this minute, up to six.
    const count = traffic?.get(linkKey(link)) ?? 0
    if (count > 0 && night && !model.reducedMotion) {
      const drops = Math.min(6, count)
      context.fillStyle = 'rgba(52, 104, 170, 0.9)'
      for (let index = 0; index < drops; index++) {
        const t = (night.progress + index / drops) % 1
        const point = pointOnLink(from, to, t, link.kind)
        context.beginPath()
        context.ellipse(point.x, point.y, 2.2, 3.4, 0, 0, Math.PI * 2)
        context.fill()
      }
    }
  }
  // The execution role's cirrus thread down to its function.
  context.setLineDash([])
  context.lineWidth = 1.3
  context.strokeStyle = 'rgba(96, 116, 176, 0.9)'
  for (const fn of resourcesOfKind(scene, 'lambda-function')) {
    const role = fn.roleId ? layout.clouds[fn.roleId] : undefined
    const to = layout.clouds[fn.id]
    if (!role || !to) continue
    const start = { x: centreOf(role).x, y: role.y + role.height - 6 }
    const end = { x: centreOf(to).x - 20, y: to.y + 6 }
    if (drawArtBetween(context, 'construct.cirrus-thread', start, end)) continue
    context.beginPath()
    context.moveTo(start.x, start.y)
    context.bezierCurveTo(start.x + 10, start.y + 30, end.x - 20, end.y - 30, end.x, end.y)
    context.stroke()
  }
  context.restore()
}

/** A small round count on a cloud's upper right: messages waiting, frames lost, records kept. */
function drawBadge(
  context: CanvasRenderingContext2D,
  rect: Rect,
  text: string,
  colour: string,
  offset = 0,
): void {
  context.save()
  context.font = `bold 11px ${CAPTION_FONT}`
  const width = Math.max(18, context.measureText(text).width + 10)
  const x = rect.x + rect.width - width / 2 - 2 - offset
  const y = rect.y + 2
  context.fillStyle = colour
  roundedRectPath(context, { x: x - width / 2, y: y - 9, width, height: 18 }, 9)
  context.fill()
  context.fillStyle = '#fffdf5'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(text, x, y + 0.5)
  context.restore()
}

/**
 * What the night is doing, on the clouds: how many messages wait in each queue, whether a
 * function is failing, and once the night is over, the records written and frames lost.
 * An alarm's plate says what it watches and when it rings.
 */
function drawPipelineStatus(
  context: CanvasRenderingContext2D,
  model: SkyViewModel,
  night: NightFrame | null,
): void {
  const { scene, layout } = model
  for (const alarm of resourcesOfKind(scene, 'cloudwatch-alarm')) {
    const rect = layout.clouds[alarm.id]
    if (!rect) continue
    const queue = alarm.queueId
      ? scene.resources.find((each) => each.id === alarm.queueId)
      : undefined
    const status = night ? night.tick.alarms[alarm.id] : undefined
    caption(context, alarm.name, centreOf(rect).x, rect.y + 12, 10, 'center', '#3d3a48')
    caption(
      context,
      queue ? `≥ ${alarm.threshold} in ${queue.name}` : 'watches nothing yet',
      centreOf(rect).x,
      rect.y + 25,
      9,
      'center',
      status === 'ALARM' ? '#9b2c22' : '#57536a',
    )
  }
  const record = model.pipeline
  if (!record || !night) return
  // The night's clock, under the ground's label, while the night plays: eight hours pass
  // in seconds, so the player can tell when 2:00 comes (ADR 0033).
  if (!night.done)
    caption(
      context,
      `Night · ${clockAt(record.startsAt, night.minute)}`,
      SKY.right - 10,
      SKY.horizonY + 30,
      13,
      'right',
      '#2f3a5c',
    )
  const totals = totalsUpTo(record, night.minute)
  for (const resource of scene.resources) {
    const rect = layout.clouds[resource.id]
    if (!rect) continue
    if (resource.kind === 'sqs-queue') {
      const depth = night.tick.depths[resource.id] ?? 0
      // A queue read off-sky (the producer's, each morning) is meant to fill: its badge says
      // "kept" in calm blue. A queue a function reads turns amber as a backlog builds.
      if (depth > 0)
        drawBadge(
          context,
          rect,
          resource.readBy ? `${depth} kept` : String(depth),
          !resource.readBy && depth >= 10 ? '#8a4b12' : '#4a6a96',
        )
    }
    if (resource.kind === 'lambda-function') {
      if (!night.done && night.tick.failing.includes(resource.id))
        // On the greyed cloud itself: above it is the queue's caption, in Level 11's column.
        caption(context, '✗ failing', centreOf(rect).x, centreOf(rect).y, 11, 'center', '#9b2c22')
      const lost = record.frames.filter(
        (frame) => frame.lost && (frame.lostAt[resource.id] ?? Infinity) <= night.minute,
      ).length
      if (lost > 0) drawBadge(context, rect, `${lost} lost`, '#9b2c22')
    }
    // A table's records, and a bucket's saved results (Level 11's thumbnails), so far.
    if (resource.kind === 'dynamodb-table' || resource.kind === 's3-bucket') {
      const written = totals.written[resource.id] ?? 0
      if (written > 0) drawBadge(context, rect, String(written), '#3f7a4c')
    }
  }
}

/**
 * CloudWatch, as a weather station, in a level with a pipeline: the post, the bell (it
 * swings when an alarm goes into ALARM), and a gauge of the queue the first alarm
 * watches, with its threshold marked: on the painted station, its dial (ADR 0049).
 */
function drawPipelineStation(
  context: CanvasRenderingContext2D,
  model: SkyViewModel,
  night: NightFrame | null,
): void {
  const { x, y } = WEATHER_STATION
  context.save()
  context.strokeStyle = PENCIL
  context.lineCap = 'round'
  context.lineWidth = 2
  const body = drawArtAt(context, 'station.body', { x, y })
  if (!body) {
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(x, y - 116)
    context.moveTo(x - 12, y)
    context.lineTo(x, y - 16)
    context.lineTo(x + 12, y)
    context.moveTo(x, y - 104)
    context.lineTo(x + 18, y - 104)
    context.stroke()
  }
  const parts = stationParts(body)
  const alarm = resourcesOfKind(model.scene, 'cloudwatch-alarm')[0]
  const ringing =
    alarm !== undefined && model.pipeline !== null && night !== null && !night.done
      ? bellRinging(model.pipeline, alarm.id, night.minute)
      : false
  const swing = ringing && !model.reducedMotion ? Math.sin(model.time / 70) * 0.5 : 0
  const bell = parts.bell
  if (!drawArtAt(context, 'station.bell', bell, { angle: swing })) {
    context.save()
    context.translate(bell.x, bell.y)
    context.rotate(swing)
    context.beginPath()
    context.moveTo(-6, 13)
    context.quadraticCurveTo(-6, 2, 0, 2)
    context.quadraticCurveTo(6, 2, 6, 13)
    context.closePath()
    context.fillStyle = ringing ? '#e0b54a' : '#d8cfb4'
    context.fill()
    context.lineWidth = 1.4
    context.stroke()
    context.restore()
  }
  // The gauge: the watched queue's depth this minute, and the alarm's threshold.
  if (alarm?.queueId && model.pipeline && night) {
    const depth = night.tick.depths[alarm.queueId] ?? 0
    const most = Math.max(
      alarm.threshold * 2,
      ...model.pipeline.ticks.map((tick) => tick.depths[alarm.queueId ?? ''] ?? 0),
    )
    if (parts.painted) {
      // On the dial: blue up to the alarm's threshold, red above it, the threshold ticked,
      // and the hand at this minute's depth, with the count beside the bezel.
      const { dial } = parts
      const angleOf = (count: number) => Math.PI * 0.75 + Math.min(1, count / most) * Math.PI * 1.5
      for (const [from, to, colour] of [
        [0, alarm.threshold, '#6f9bd1'],
        [alarm.threshold, most, '#c4553f'],
      ] as const) {
        context.beginPath()
        context.arc(dial.x, dial.y, dial.r - 2.2, angleOf(from), angleOf(to))
        context.strokeStyle = colour
        context.lineWidth = 2.6
        context.stroke()
      }
      const tick = angleOf(alarm.threshold)
      context.beginPath()
      context.moveTo(
        dial.x + Math.cos(tick) * (dial.r - 5.5),
        dial.y + Math.sin(tick) * (dial.r - 5.5),
      )
      context.lineTo(
        dial.x + Math.cos(tick) * (dial.r + 1.5),
        dial.y + Math.sin(tick) * (dial.r + 1.5),
      )
      context.strokeStyle = '#9b2c22'
      context.lineWidth = 1.4
      context.stroke()
      drawDialHand(context, parts, angleOf(depth), depth >= alarm.threshold ? '#9b2c22' : PENCIL)
      caption(context, String(depth), dial.x - dial.rim - 5, dial.y, 10, 'right')
      context.restore()
      return
    }
    const gauge = { x: x - 30, y: y - 96, width: 10, height: 72 }
    context.fillStyle = '#fffdf5'
    context.lineWidth = 1.4
    roundedRectPath(context, gauge, 3)
    context.fill()
    context.stroke()
    const fill = (depth / most) * gauge.height
    context.fillStyle = depth >= alarm.threshold ? '#c4553f' : '#6f9bd1'
    context.fillRect(gauge.x + 1, gauge.y + gauge.height - fill, gauge.width - 2, fill)
    const line = gauge.y + gauge.height - (alarm.threshold / most) * gauge.height
    context.strokeStyle = '#9b2c22'
    context.beginPath()
    context.moveTo(gauge.x - 4, line)
    context.lineTo(gauge.x + gauge.width + 4, line)
    context.stroke()
    caption(context, String(depth), gauge.x + gauge.width / 2, gauge.y - 9, 10, 'center')
  }
  context.restore()
}

/**
 * What drawSky drew where, for pointer input: each kite's position this frame, so a click
 * on the kite opens its trace, as a click on its Cloudling does (Simon, Level 11).
 */
export type SkyHits = { kites: Record<string, Point> }

export function drawSky(context: CanvasRenderingContext2D, model: SkyViewModel): SkyHits {
  const hits: SkyHits = { kites: {} }
  written.set(context, [])
  lampLit = model.minutesOfDay !== null && lightAt(model.minutesOfDay).night >= LAMPS_ON
  const theme = REGION_THEMES[model.level.region]
  drawBackdrop(context, theme, model.level.region)
  drawLight(context, model)
  drawContainers(context, model)
  drawConnections(context, model)
  const night = model.pipeline ? nightFrameAt(model.pipeline, model.nightTime, model.scene) : null
  drawPipelineLinks(context, model, night)

  const crowdFrame = model.crowd ? crowdFrameAt(model.crowd, model.runTime) : null
  drawClouds(context, model, crowdFrame)
  drawGlass(context, model)
  // The city stands in front of the clouds; their names, and all that flies, before it.
  drawSkylineFront(context, model)
  drawGatewayGlimpse(context, model)
  drawColumnCaptions(context, model.scene)
  drawCloudCaptions(context, model, crowdFrame)
  drawSubnetLabels(context, model)
  drawTubeCaption(context, model)
  drawOutage(context, model)
  drawHighlight(context, model)
  if (crowdFrame) drawCrowdStream(context, model, crowdFrame)
  if (crowdFrame) drawCrowdFall(context, model, crowdFrame)
  if (crowdFrame) drawNatCoins(context, model, crowdFrame)
  if (model.level.crowd) drawWeatherStation(context, model, crowdFrame)
  if (model.level.pipeline) drawPipelineStation(context, model, night)
  drawPipelineStatus(context, model, night)

  const labelled = new Set<string>()
  let crowd: ReturnType<typeof drawCrowd> = { showers: [], moods: {} }
  if (model.people) {
    crowd = drawCrowd(context, model, theme.costume, labelled, hits)
  } else {
    for (const kite of model.population) {
      crowd.moods[kite.id] = drawKiteAndCloudling(
        context,
        model,
        kite,
        model.scripts.find((script) => script.kiteRun.kite.id === kite.id),
        theme.costume,
        labelled,
        hits,
      )
    }
  }
  drawNettedNames(context, model)
  drawShowers(context, model, crowd.showers)
  drawSpeech(context, model, crowd.moods)
  drawDrag(context, model)

  // Lightning belongs to failure: a brief flash when a breach happens.
  for (const script of model.scripts) {
    const since = model.elapsed - script.startAt - script.endingAt
    if (script.ending === 'breach' && since >= 0 && since < BREACH_FLASH && !model.reducedMotion) {
      context.fillStyle = `rgba(255, 255, 255, ${0.7 - (0.63 * since) / BREACH_FLASH})`
      context.fillRect(0, 0, STAGE.width, STAGE.height)
    }
  }
  return hits
}
