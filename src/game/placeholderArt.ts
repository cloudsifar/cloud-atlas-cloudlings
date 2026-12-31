// Placeholder art, drawn in code until the final illustrations arrive.
//
// Clouds follow the two-layer scheme the final art will use (docs/ASSET_LIST.md):
//  - a light, near-neutral BASE layer (shape, pencil outline, hatching) that code tints, and
//  - a HIGHLIGHT layer (a soft inner glow) that carries golden sunlight.
// Tinting is done by multiplying the base with a colour, so the pencil texture survives.
// Each genus has its own silhouette so service families can be told apart by shape alone.

import {
  ART,
  artEmblem,
  artGeneration,
  artHighlight,
  artPicture,
  artPoint,
  cloudlingArtId,
  drawArtAt,
  kiteArtId,
  regionArtId,
  type ArtId,
  type CloudlingSide,
  type KiteSide,
} from './art'
import { kiteOf } from './kites'
import { CLOUDLING_HEIGHT, type CloudGenus } from './layout'

export const PENCIL = '#55525f'
/**
 * Captions drawn in the sky: band names, subnet and cloud labels. Upright, in the same
 * readable face as the interface (ADR 0009). A handwritten face fell back to Segoe
 * Print on Windows, which read as italic.
 */
export const CAPTION_FONT =
  '"Atkinson Hyperlegible", "Segoe UI", "Helvetica Neue", Arial, sans-serif'

/** An ellipse as [centre x, centre y, radius x, radius y], in fractions of the sprite's width and height. */
type Ellipse = [number, number, number, number]

/**
 * What a sprite can be drawn as: a genus, or a `cloudlet`, one instance in an Auto
 * Scaling group's fleet.
 */
export type SpriteShape = CloudGenus | 'cloudlet' | 'cumulonimbusPair'

/**
 * Each genus is a list of puff groups. A group is outlined as one shape;
 * separate groups stay separate (altocumulus is a patch of small cloudlets).
 */
export const SILHOUETTES: Record<Exclude<SpriteShape, 'cirrus' | 'net'>, Ellipse[][]> = {
  // The classic puffy cloud with a flat base.
  cumulus: [
    [
      [0.5, 0.72, 0.44, 0.24],
      [0.14, 0.62, 0.11, 0.3],
      [0.3, 0.42, 0.13, 0.36],
      [0.5, 0.34, 0.14, 0.32],
      [0.7, 0.42, 0.13, 0.36],
      [0.86, 0.62, 0.11, 0.3],
    ],
  ],
  // A low layer of lumps.
  stratocumulus: [
    [
      [0.5, 0.7, 0.44, 0.24],
      [0.22, 0.52, 0.17, 0.3],
      [0.5, 0.44, 0.19, 0.34],
      [0.78, 0.52, 0.17, 0.3],
    ],
  ],
  // Patches of many small cloudlets: a fleet.
  altocumulus: [
    [
      [0.24, 0.3, 0.17, 0.2],
      [0.36, 0.26, 0.12, 0.17],
    ],
    [
      [0.7, 0.28, 0.17, 0.2],
      [0.82, 0.33, 0.11, 0.15],
    ],
    [
      [0.38, 0.7, 0.19, 0.21],
      [0.24, 0.74, 0.11, 0.15],
    ],
    [[0.78, 0.72, 0.16, 0.19]],
  ],
  // One cloudlet of an altocumulus patch: one instance in a fleet, one shape, so a
  // fleet of four instances is four cloudlets (Simon, 25 November 2026).
  cloudlet: [
    [
      [0.5, 0.66, 0.42, 0.26],
      [0.3, 0.52, 0.2, 0.28],
      [0.58, 0.4, 0.27, 0.34],
    ],
  ],
  // Flat, layered and steady: structured, persistent data. Two long, low sheets.
  altostratus: [
    [
      [0.5, 0.34, 0.47, 0.2],
      [0.24, 0.3, 0.2, 0.22],
      [0.72, 0.28, 0.24, 0.2],
    ],
    [
      [0.5, 0.72, 0.48, 0.2],
      [0.3, 0.7, 0.24, 0.22],
      [0.76, 0.74, 0.2, 0.2],
    ],
  ],
  // A thin, smooth veil, high up: the cloud that forms halos. One long sheet.
  cirrostratus: [
    [
      [0.5, 0.52, 0.48, 0.26],
      [0.28, 0.48, 0.24, 0.3],
      [0.72, 0.5, 0.25, 0.28],
    ],
  ],
  // Not a cloud: an EBS volume, a small dense wisp tied beneath its instance.
  wisp: [
    [
      [0.3, 0.6, 0.26, 0.32],
      [0.55, 0.45, 0.28, 0.4],
      [0.76, 0.62, 0.22, 0.3],
    ],
  ],
  // Not a cloud: an EFS file system, a long low mist the instances in both zones dip into.
  mist: [
    [
      [0.06, 0.55, 0.09, 0.36],
      [0.15, 0.63, 0.09, 0.3],
      [0.24, 0.55, 0.09, 0.36],
      [0.32, 0.63, 0.09, 0.3],
      [0.41, 0.55, 0.09, 0.36],
      [0.5, 0.63, 0.09, 0.3],
      [0.59, 0.55, 0.09, 0.36],
      [0.68, 0.63, 0.09, 0.3],
      [0.76, 0.55, 0.09, 0.36],
      [0.85, 0.63, 0.09, 0.3],
      [0.94, 0.55, 0.09, 0.36],
    ],
  ],
  // A thick, dark, flat-based layer of steady rain: messages in motion (SNS, SQS). Wider
  // than it is tall, with a ragged underside where the rain falls from.
  nimbostratus: [
    [
      [0.5, 0.42, 0.46, 0.3],
      [0.2, 0.5, 0.18, 0.3],
      [0.8, 0.5, 0.18, 0.3],
      [0.36, 0.3, 0.16, 0.26],
      [0.64, 0.3, 0.16, 0.26],
      [0.3, 0.72, 0.14, 0.2],
      [0.5, 0.74, 0.14, 0.2],
      [0.7, 0.72, 0.14, 0.2],
    ],
  ],
  // Not a cloud: a CloudWatch alarm, a small round plate beside the weather station's bell.
  bell: [[[0.5, 0.5, 0.48, 0.46]]],
  // Fog: a long, flat, featureless layer lying low, with a soft top and a level base
  // (Route 53 and CloudFront, the edge nearest the visitors, Level 12).
  stratus: [
    [
      [0.5, 0.58, 0.49, 0.3],
      [0.15, 0.52, 0.15, 0.3],
      [0.37, 0.47, 0.19, 0.3],
      [0.62, 0.48, 0.19, 0.3],
      [0.85, 0.52, 0.15, 0.3],
    ],
  ],
  // High rippled "mackerel sky": rows of small, regular puffs, the control layer
  // above everything (Session Manager).
  cirrocumulus: [
    [[0.1, 0.24, 0.07, 0.11]],
    [[0.26, 0.24, 0.07, 0.11]],
    [[0.42, 0.24, 0.07, 0.11]],
    [[0.58, 0.24, 0.07, 0.11]],
    [[0.74, 0.24, 0.07, 0.11]],
    [[0.9, 0.24, 0.07, 0.11]],
    [[0.18, 0.52, 0.07, 0.11]],
    [[0.34, 0.52, 0.07, 0.11]],
    [[0.5, 0.52, 0.07, 0.11]],
    [[0.66, 0.52, 0.07, 0.11]],
    [[0.82, 0.52, 0.07, 0.11]],
    [[0.1, 0.8, 0.07, 0.11]],
    [[0.26, 0.8, 0.07, 0.11]],
    [[0.42, 0.8, 0.07, 0.11]],
    [[0.58, 0.8, 0.07, 0.11]],
    [[0.74, 0.8, 0.07, 0.11]],
  ],
  // One of two buckets stacked in the S3 column (Level 11): a shorter tower, its anvil
  // broad and its base flat, so two read as two clouds rather than one cut in half.
  cumulonimbusPair: [
    [
      [0.5, 0.11, 0.48, 0.085],
      [0.5, 0.25, 0.3, 0.11],
      [0.42, 0.43, 0.3, 0.14],
      [0.6, 0.47, 0.28, 0.14],
      [0.5, 0.66, 0.38, 0.14],
      [0.5, 0.84, 0.47, 0.11],
    ],
  ],
  // Enormous and vertical: a tower with an anvil top.
  cumulonimbus: [
    [
      [0.5, 0.07, 0.48, 0.055],
      [0.5, 0.16, 0.32, 0.08],
      [0.46, 0.3, 0.3, 0.1],
      [0.54, 0.44, 0.33, 0.1],
      [0.47, 0.58, 0.34, 0.1],
      [0.53, 0.72, 0.38, 0.1],
      [0.5, 0.88, 0.46, 0.1],
    ],
  ],
}

function tracePuffs(
  context: CanvasRenderingContext2D,
  puffs: Ellipse[],
  width: number,
  height: number,
): void {
  context.beginPath()
  for (const [cx, cy, rx, ry] of puffs) {
    context.moveTo(cx * width + rx * width, cy * height)
    context.ellipse(cx * width, cy * height, rx * width, ry * height, 0, 0, Math.PI * 2)
  }
}

function newCanvas(
  width: number,
  height: number,
): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width)
  canvas.height = Math.ceil(height)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas 2D is not available')
  return { canvas, context }
}

/** Thin strands with hooked ends: cirrus has no body to fill, only threads. */
function drawCirrusBase(context: CanvasRenderingContext2D, width: number, height: number): void {
  context.strokeStyle = '#8f8c99'
  context.lineCap = 'round'
  for (let strand = 0; strand < 5; strand++) {
    const y = height * (0.2 + strand * 0.15)
    const startX = width * (0.06 + (strand % 2) * 0.08)
    context.lineWidth = 2.6 - strand * 0.25
    context.beginPath()
    context.moveTo(startX, y + 6)
    context.bezierCurveTo(width * 0.3, y - 8, width * 0.62, y + 8, width * 0.9, y - 4)
    context.quadraticCurveTo(width * 0.97, y - 9, width * 0.93, y - 13) // the hook
    context.stroke()
  }
}

/**
 * AWS WAF's net: a shallow hammock of woven mesh, slung from both ends, pale enough to
 * tint like a cloud. Drawn on the base and the highlight layer alike.
 */
function drawNetBase(context: CanvasRenderingContext2D, width: number, height: number): void {
  const sag = (x: number) => height * 0.18 + Math.sin((x / width) * Math.PI) * height * 0.55
  context.strokeStyle = '#8f8c99'
  context.lineCap = 'round'
  // The rim and the lower edge.
  for (const [lineWidth, offset] of [
    [2.4, 0],
    [1.6, height * 0.24],
  ] as const) {
    context.lineWidth = lineWidth
    context.beginPath()
    for (let x = 0; x <= width; x += 4) {
      const y = sag(x) + offset * Math.sin((x / width) * Math.PI)
      if (x === 0) context.moveTo(x, y)
      else context.lineTo(x, y)
    }
    context.stroke()
  }
  // The mesh: diagonals between the rim and the lower edge.
  context.lineWidth = 1
  context.beginPath()
  for (let x = 0; x < width; x += 12) {
    const depth = height * 0.24 * Math.sin(((x + 6) / width) * Math.PI)
    context.moveTo(x, sag(x))
    context.lineTo(x + 12, sag(x + 12) + depth)
    context.moveTo(x + 12, sag(x + 12))
    context.lineTo(x, sag(x) + depth)
  }
  context.stroke()
}

function drawPuffBase(
  context: CanvasRenderingContext2D,
  groups: Ellipse[][],
  width: number,
  height: number,
): void {
  for (const puffs of groups) {
    // Outline trick: stroke every ellipse, then fill them all. The fill hides the
    // strokes that fall inside the shape, leaving one pencil line around the union.
    tracePuffs(context, puffs, width, height)
    context.lineWidth = 3.4
    context.strokeStyle = PENCIL
    context.stroke()
    context.fillStyle = '#fcfcfc'
    context.fill()

    // Diagonal hatching inside the shape, for a pencil feel.
    context.save()
    tracePuffs(context, puffs, width, height)
    context.clip()
    context.strokeStyle = 'rgba(70, 70, 90, 0.16)'
    context.lineWidth = 1
    for (let offset = -height; offset < width + height; offset += 7) {
      context.beginPath()
      context.moveTo(offset, height)
      context.lineTo(offset + height * 0.8, height * 0.45)
      context.stroke()
    }
    context.restore()
  }
}

export type CloudSprite = {
  width: number
  height: number
  /** Near-neutral shape + outline + hatching, to be tinted. */
  base: HTMLCanvasElement
  /** Soft inner glow in white, coloured gold (sunlight). */
  highlight: HTMLCanvasElement
  /** The picture's emblem in its own colours, drawn over the tinted base (ADR 0052). */
  emblem?: HTMLCanvasElement
}

const PADDING = 4
const spriteCache = new Map<string, CloudSprite>()

/** The cache key of a sprite: its shape and size, and its final art once that has arrived. */
function spriteKey(genus: SpriteShape, width: number, height: number, art?: ArtId): string {
  const picture = art ? artPicture(art) : null
  return `${genus}:${width}x${height}${picture ? `:${art}:${artGeneration()}` : ''}`
}

/**
 * A cloud's two layers. With final art (`art`, once its picture has loaded) the base is
 * the picture and the highlight its own highlight picture, or else a glow cut to the
 * picture's shape; otherwise both are drawn from the genus's placeholder silhouette.
 */
export function cloudSprite(
  genus: SpriteShape,
  width: number,
  height: number,
  art?: ArtId,
): CloudSprite {
  const key = spriteKey(genus, width, height, art)
  const cached = spriteCache.get(key)
  if (cached) return cached

  const base = newCanvas(width + PADDING * 2, height + PADDING * 2)
  base.context.translate(PADDING, PADDING)
  const highlight = newCanvas(width + PADDING * 2, height + PADDING * 2)
  highlight.context.translate(PADDING, PADDING)

  const picture = art ? artPicture(art) : null
  if (art && picture) {
    base.context.drawImage(picture, 0, 0, width, height)
    const own = artHighlight(art)
    if (own) highlight.context.drawImage(own, 0, 0, width, height)
    else {
      const glow = highlight.context.createRadialGradient(
        width / 2,
        height / 2,
        0,
        width / 2,
        height / 2,
        Math.max(width, height) / 2,
      )
      glow.addColorStop(0, 'rgba(255,255,255,1)')
      glow.addColorStop(1, 'rgba(255,255,255,0.25)')
      highlight.context.fillStyle = glow
      highlight.context.fillRect(0, 0, width, height)
      highlight.context.globalCompositeOperation = 'destination-in'
      highlight.context.drawImage(picture, 0, 0, width, height)
    }
  } else if (genus === 'net') {
    drawNetBase(base.context, width, height)
    drawNetBase(highlight.context, width, height)
  } else if (genus === 'cirrus') {
    drawCirrusBase(base.context, width, height)
    drawCirrusBase(highlight.context, width, height)
  } else {
    const groups = SILHOUETTES[genus]
    drawPuffBase(base.context, groups, width, height)
    const glow = highlight.context.createRadialGradient(
      width / 2,
      height / 2,
      0,
      width / 2,
      height / 2,
      Math.max(width, height) / 2,
    )
    glow.addColorStop(0, 'rgba(255,255,255,1)')
    glow.addColorStop(1, 'rgba(255,255,255,0.25)')
    highlight.context.fillStyle = glow
    for (const puffs of groups) {
      tracePuffs(highlight.context, puffs, width, height)
      highlight.context.fill()
    }
  }

  const emblemPicture = art && picture ? artEmblem(art) : null
  let emblem: HTMLCanvasElement | undefined
  if (emblemPicture) {
    const layer = newCanvas(width + PADDING * 2, height + PADDING * 2)
    layer.context.drawImage(emblemPicture, PADDING, PADDING, width, height)
    emblem = layer.canvas
  }

  const sprite = { width, height, base: base.canvas, highlight: highlight.canvas, emblem }
  spriteCache.set(key, sprite)
  return sprite
}

const tintCache = new Map<string, HTMLCanvasElement>()

/** A layer multiplied by a colour (or vertical gradient of colours), keeping the layer's own transparency. */
function tinted(
  layer: HTMLCanvasElement,
  key: string,
  colours: string[],
  mode: 'multiply' | 'source-in',
): HTMLCanvasElement {
  const cacheKey = `${key}:${mode}:${colours.join(',')}`
  const cached = tintCache.get(cacheKey)
  if (cached) return cached
  const { canvas, context } = newCanvas(layer.width, layer.height)
  context.drawImage(layer, 0, 0)
  context.globalCompositeOperation = mode
  const gradient = context.createLinearGradient(0, 0, 0, layer.height)
  colours.forEach((colour, index) =>
    gradient.addColorStop(colours.length === 1 ? 0 : index / (colours.length - 1), colour),
  )
  context.fillStyle = gradient
  context.fillRect(0, 0, layer.width, layer.height)
  // Multiply paints over transparent pixels too; cut the result back to the layer's shape.
  context.globalCompositeOperation = 'destination-in'
  context.drawImage(layer, 0, 0)
  tintCache.set(cacheKey, canvas)
  return canvas
}

export type CloudLook = {
  /** One colour, or several for a top-to-bottom gradient (the S3 cloud shades through every band). */
  tint: string[]
  /** 0 to 1: golden sunlight, shown briefly when a change takes effect. */
  sunlight: number
  opacity: number
  /** The final art to draw, once it has arrived (assets/manifest.json); else the placeholder. */
  art?: ArtId
  /**
   * The grey or red of a failing or compromised cloud, which tints its emblem too. Without
   * it the emblem keeps its own colours (ADR 0052).
   */
  emblemTint?: string[]
}

export function drawCloud(
  context: CanvasRenderingContext2D,
  genus: SpriteShape,
  x: number,
  y: number,
  width: number,
  height: number,
  look: CloudLook,
): void {
  const sprite = cloudSprite(genus, width, height, look.art)
  const key = spriteKey(genus, width, height, look.art)
  context.save()
  context.globalAlpha = look.opacity
  context.drawImage(tinted(sprite.base, key, look.tint, 'multiply'), x - PADDING, y - PADDING)
  if (sprite.emblem) {
    const emblem = look.emblemTint
      ? tinted(sprite.emblem, key + ':emblem', look.emblemTint, 'multiply')
      : sprite.emblem
    context.drawImage(emblem, x - PADDING, y - PADDING)
  }
  if (look.sunlight > 0) {
    context.globalAlpha = look.opacity * look.sunlight * 0.85
    context.drawImage(
      tinted(sprite.highlight, key + ':hl', ['#f5c542'], 'source-in'),
      x - PADDING,
      y - PADDING,
    )
  }
  context.restore()
}

// ---------------------------------------------------------------------------
// Cloudlings and kites
// ---------------------------------------------------------------------------

export type Mood = 'idle' | 'cheer' | 'droop' | 'stamp' | 'snicker'

const SKIN = '#bdb6d0' // soft cloud grey-lilac: belongs to no region and suits them all
const HAIR = '#5b5470'

/** The placeholder Cloudling is drawn 58 pixels tall, and scaled to the cast's height. */
const PLACEHOLDER_HEIGHT = 58
const GROWN = CLOUDLING_HEIGHT / PLACEHOLDER_HEIGHT

/** How high a cheering Cloudling jumps, in pixels, and how fast (milliseconds a radian). */
export const JUMP = { height: 9 * GROWN, pace: 110 }
/** How far a stamping Cloudling shudders from side to side as its foot lands, and how fast. */
export const SHAKE = { width: 1.5 * GROWN, pace: 20, fades: 160 }
/**
 * An attacker who has been stopped stamps a foot this many times, up then down (in
 * milliseconds), and is left standing on both, still furious. Simon, 25 December 2026: "he
 * needs to bring it down afterwards so he is standing on both feet. Remaining on one foot
 * makes him look odd, like a statue". Shorter than what follows a stopped kite
 * (`ENDING_DURATION`), so the last one always lands.
 */
export const STAMPING = { times: 3, up: 250, down: 190 }
/** When the last stamp and its shudder are over: how a stopped attacker stands from then on. */
export const STAMPED = STAMPING.times * (STAMPING.up + STAMPING.down)

/** Which foot `since` milliseconds of stamping has reached, and the shudder as it lands. */
export function stampAt(since: number): { foot: 'up' | 'down'; shake: number } {
  if (since >= STAMPED) return { foot: 'down', shake: 0 }
  const landed = (since % (STAMPING.up + STAMPING.down)) - STAMPING.up
  if (landed < 0) return { foot: 'up', shake: 0 }
  const left = Math.max(0, 1 - landed / SHAKE.fades)
  return { foot: 'down', shake: Math.sin(landed / SHAKE.pace) * SHAKE.width * left }
}

/**
 * A Cloudling's shadow (Simon, 23 December 2026: "just an oblong underneath will do,
 * assuming mid day sun"): a soft oval on the ground under its feet, the width and depth
 * of it, `strength` as dark as it gets at its middle (`shadowStrength`, by the Region's
 * light and the time of day). `stands` is how tall the Cloudling stands; one lying down
 * (`lying`, its picture's width) casts a longer one. Off the ground, mid-jump (`air`, 0 to
 * 1), it is smaller and fainter.
 */
export function shadowOf(
  stands: number,
  strength: number,
  options: { lying?: number; air?: number } = {},
): { width: number; depth: number; strength: number } {
  const air = options.air ?? 0
  const width = options.lying ? options.lying * 0.9 : stands * 0.38
  const depth = stands * (options.lying ? 0.13 : 0.09)
  return { width: width * (1 - 0.2 * air), depth, strength: strength * (1 - 0.35 * air) }
}

function drawShadow(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  shadow: { width: number; depth: number; strength: number },
): void {
  if (shadow.strength <= 0) return
  const radius = shadow.width / 2
  context.save()
  context.translate(x, y)
  context.scale(1, shadow.depth / shadow.width)
  const shade = context.createRadialGradient(0, 0, 0, 0, 0, radius)
  shade.addColorStop(0, `rgba(24, 30, 18, ${shadow.strength})`)
  shade.addColorStop(0.55, `rgba(24, 30, 18, ${shadow.strength * 0.8})`)
  shade.addColorStop(1, 'rgba(24, 30, 18, 0)')
  context.fillStyle = shade
  context.fillRect(-radius, -radius, radius * 2, radius * 2)
  context.restore()
}

/**
 * Draws a Cloudling with its feet at (x, y) and returns the hand that holds the string.
 * `costume` is the colour of the regional outfit; hostile Cloudlings always wear the black
 * hoodie, and so does a Cloudling with its hood down (`hood-down`), its face now showing.
 * Painted facing right; `mirrored`, it faces left, its string in the other hand (ADR 0065).
 * `time` is the clock its pose moves by: for a stamp, how long it has been stamping.
 * `behind` draws its string, for a picture whose string goes up behind it (`stringBehind`).
 */
export function drawCloudling(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  side: CloudlingSide,
  mood: Mood,
  costume: string,
  time: number,
  /** The level's region, for the final art's costume overlay. */
  region?: string,
  /** Who the Cloudling is, if it has pictures of its own (`look` in its level: `lena`). */
  look?: string,
  /** How dark its shadow is at its middle (`shadowStrength`); none at 0. */
  shadow = 0,
  mirrored = false,
  behind?: (hand: { x: number; y: number }) => void,
): { x: number; y: number } {
  // Final art first: the Cloudling's own picture for the mood, or its side's; the region's
  // costume over the shared friendly one; and the hand where the picture says it is. A
  // picture painted in mid-air (`bounce`) jumps as the placeholder does (ADR 0057). A
  // stamping one has two: a foot in the air, and both on the ground (`stand`). The two are
  // placed so that the foot he stands on stays where it is.
  const hostile = side === 'hostile'
  // The black hoodie: worn by hostile Cloudlings, hood up, and by one with its hood down.
  const hoodie = hostile || side === 'hood-down'
  const stamping = mood === 'stamp' ? stampAt(time) : null
  const art = cloudlingArtId(side, stamping?.foot === 'down' ? 'stand' : mood, look)
  const jump = mood === 'cheer' ? Math.abs(Math.sin(time / JUMP.pace)) * JUMP.height : 0
  const shake = stamping?.shake ?? 0
  const placed = { x: x + shake, y: ART[art].bounce ? y - jump : y }
  // The shadow first, on the ground under the feet, whether the Cloudling is on the ground
  // or in the air. Its size is the Cloudling's standing height: its idle picture's, which
  // is its own height (a child's, a tall man's), or the cast's, until the picture loads.
  const pictured = artPicture(art) !== null
  const stands = pictured ? ART[cloudlingArtId(side, 'idle', look)].height : CLOUDLING_HEIGHT
  const entry = ART[art]
  drawShadow(
    context,
    x + shake,
    y,
    shadowOf(stands, shadow, {
      lying: pictured && entry.width > entry.height ? entry.width : undefined,
      air: (pictured ? entry.bounce : mood === 'cheer') ? jump / JUMP.height : 0,
    }),
  )
  if (pictured && entry.stringBehind && behind) {
    const hand = artPoint(art, 'hand', placed, 1, mirrored)
    if (hand) behind(hand)
  }
  if (drawArtAt(context, art, placed, { time, mirrored })) {
    // Only the shared friendly body wears the region's costume; a picture of someone
    // in particular (Lena, Thiago, the hooded Cloudling) is painted in their own clothes.
    const shared = art.startsWith('cloudling.friendly.')
    const overlay = shared && region ? regionArtId(region, 'costume') : null
    if (overlay) drawArtAt(context, overlay, placed, { time, mirrored })
    return (
      artPoint(art, 'hand', placed, 1, mirrored) ?? {
        x: placed.x + ART[art].width * 0.35 * (mirrored ? -1 : 1),
        y: placed.y - ART[art].height * 0.48,
      }
    )
  }
  // The placeholder, drawn at its own size about its feet and scaled to the cast's.
  const sag = mood === 'droop' ? 4 : 0
  const feetY = 0
  const centreX = 0

  context.save()
  context.translate(x + shake, y - jump)
  context.scale(mirrored ? -GROWN : GROWN, GROWN)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.strokeStyle = PENCIL
  context.lineWidth = 1.5

  // Legs and boots.
  const stamp = stamping?.foot === 'up' ? -4 : 0
  for (const side of [-1, 1]) {
    context.beginPath()
    context.moveTo(centreX + side * 4, feetY - 20)
    context.lineTo(centreX + side * 4, feetY - 2 + (side === 1 ? stamp : 0))
    context.lineWidth = 4
    context.strokeStyle = hoodie ? '#2a2a30' : '#4d5a78'
    context.stroke()
  }

  // Body: the costume layer.
  context.lineWidth = 1.5
  context.strokeStyle = PENCIL
  context.fillStyle = hoodie ? '#26262c' : costume
  context.beginPath()
  context.roundRect(centreX - 9, feetY - 42 + sag, 18, 24, 6)
  context.fill()
  context.stroke()

  // Arms: one holds the string; both go up in a cheer.
  const hand = { x: centreX + 13, y: feetY - (mood === 'cheer' ? 56 : 46) + sag * 2 }
  context.beginPath()
  context.moveTo(centreX + 7, feetY - 37 + sag)
  context.lineTo(hand.x, hand.y)
  context.moveTo(centreX - 7, feetY - 37 + sag)
  context.lineTo(centreX - 13, feetY - (mood === 'cheer' ? 56 : 26) + sag)
  context.stroke()

  // Head, drawn a little large so the face reads at crowd sizes.
  const headY = feetY - 51 + sag * 1.6
  if (hostile) {
    // Hood up: only the eyes show.
    context.fillStyle = '#26262c'
    context.beginPath()
    context.arc(centreX, headY, 10.5, 0, Math.PI * 2)
    context.fill()
    context.stroke()
    context.fillStyle = '#101014'
    context.beginPath()
    context.ellipse(centreX + 1, headY + 1, 6.5, 5, 0, 0, Math.PI * 2)
    context.fill()
    context.fillStyle = '#ffffff'
    const squint = mood === 'snicker' ? 1.1 : 1.9
    context.beginPath()
    context.ellipse(centreX - 1.8, headY + 0.5, 1.7, squint, 0, 0, Math.PI * 2)
    context.ellipse(centreX + 3.8, headY + 0.5, 1.7, squint, 0, 0, Math.PI * 2)
    context.fill()
  } else {
    if (side === 'hood-down') {
      // The hood, lowered: folds of black cloth behind the neck, on the shoulders.
      context.fillStyle = '#26262c'
      context.beginPath()
      context.ellipse(centreX, headY + 8.5, 12.5, 6, 0, Math.PI * 0.92, Math.PI * 2.08)
      context.closePath()
      context.fill()
      context.stroke()
    }
    context.fillStyle = SKIN
    context.beginPath()
    context.arc(centreX, headY, 9, 0, Math.PI * 2)
    context.fill()
    context.stroke()
    // The short bob everyone shares.
    context.fillStyle = HAIR
    context.beginPath()
    context.arc(centreX, headY - 1, 9.4, Math.PI * 0.95, Math.PI * 2.05)
    context.lineTo(centreX + 9, headY + 4)
    context.lineTo(centreX + 6, headY - 2)
    context.lineTo(centreX - 6, headY - 2)
    context.lineTo(centreX - 9, headY + 4)
    context.closePath()
    context.fill()
    if (side === 'operator') {
      // The operator's hat: a broad-brimmed field hat in ochre with a dark band, the
      // same in every region (brief, Section 8).
      context.fillStyle = '#c8973a'
      context.beginPath()
      context.ellipse(centreX, headY - 6, 15, 3.6, 0, 0, Math.PI * 2)
      context.fill()
      context.stroke()
      context.beginPath()
      context.roundRect(centreX - 8, headY - 15, 16, 10, [5, 5, 1, 1])
      context.fill()
      context.stroke()
      context.fillStyle = '#4a3a22'
      context.fillRect(centreX - 8, headY - 8.5, 16, 2.5)
    }
    // Eyes and mouth carry the mood.
    context.fillStyle = '#2d2a3a'
    context.beginPath()
    context.arc(centreX - 3, headY + 1.5, 1.1, 0, Math.PI * 2)
    context.arc(centreX + 3, headY + 1.5, 1.1, 0, Math.PI * 2)
    context.fill()
    context.beginPath()
    context.lineWidth = 1.1
    if (mood === 'droop') context.arc(centreX, headY + 7, 2.6, Math.PI * 1.15, Math.PI * 1.85)
    else context.arc(centreX, headY + 3.4, 2.8, Math.PI * 0.15, Math.PI * 0.85)
    context.stroke()
  }
  context.restore()
  return { x: x + shake + hand.x * (mirrored ? -GROWN : GROWN), y: y - jump + hand.y * GROWN }
}

export type KiteState = 'flying' | 'crumpled' | 'tangled' | 'netted'

/**
 * Friendly kites are green diamonds; hostile kites are red and shaped like a bird
 * of prey. The shapes differ so the game does not rely on colour.
 */
export function drawKite(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  side: KiteSide,
  state: KiteState,
  time: number,
  scale = 1,
  /** Which kite it is (kites.ts), and whether it is turned with a Cloudling facing left. */
  design = kiteOf({ kind: side }),
  mirrored = false,
): void {
  const hostile = side === 'hostile'
  const sway = state === 'flying' ? Math.sin(time / 420 + x) * 0.12 : 0
  const tangle = state === 'tangled' ? Math.sin(time / 45) * 0.5 : 0
  // Final art first: swaying while it flies, thrashing in a ribbon, on its side once wrecked.
  const art = kiteArtId(design, state)
  const turned = mirrored && !ART[art].oneWay
  const fallen = state === 'crumpled' ? (turned ? -1.1 : 1.1) : 0
  const angle = sway + tangle + fallen
  if (drawArtAt(context, art, { x, y }, { time, scale, angle, mirrored: turned })) {
    drawCaught(context, x, y, state, angle, scale)
    return
  }
  context.save()
  context.translate(x, y)
  context.rotate(sway + tangle + (state === 'crumpled' ? 1.2 : 0))
  context.scale(scale * (state === 'crumpled' ? 0.7 : 1), scale * (state === 'crumpled' ? 0.45 : 1))
  context.strokeStyle = PENCIL
  context.lineWidth = 1.5
  context.lineJoin = 'round'

  if (side === 'operator') {
    // A box kite: two square cells joined by long spars, in ochre, so it reads apart
    // from the green diamonds and the red raptors without relying on colour.
    context.fillStyle = '#e0a83a'
    for (const top of [-17, 3]) {
      context.beginPath()
      context.rect(-10, top, 20, 12)
      context.fill()
      context.stroke()
    }
    context.beginPath()
    context.moveTo(-10, -17)
    context.lineTo(-10, 15)
    context.moveTo(10, -17)
    context.lineTo(10, 15)
    context.moveTo(-10, -17)
    context.lineTo(10, -5)
    context.moveTo(10, -17)
    context.lineTo(-10, -5)
    context.stroke()
    context.restore()
    return
  }
  context.beginPath()
  if (hostile) {
    const outline: [number, number][] = [
      [-23, -5],
      [-11, -11],
      [0, -4],
      [11, -11],
      [23, -5],
      [13, 2],
      [5, 4],
      [0, 13],
      [-5, 4],
      [-13, 2],
    ]
    outline.forEach(([px, py], index) =>
      index === 0 ? context.moveTo(px, py) : context.lineTo(px, py),
    )
    context.closePath()
    context.fillStyle = '#c9463d'
  } else {
    context.moveTo(0, -19)
    context.lineTo(13, -2)
    context.lineTo(0, 19)
    context.lineTo(-13, -2)
    context.closePath()
    context.fillStyle = '#5aa861'
  }
  context.fill()
  context.stroke()

  if (hostile) {
    // A hooked beak and an eye, so the silhouette reads as a raptor.
    context.beginPath()
    context.moveTo(0, -4)
    context.lineTo(3, 0)
    context.lineTo(0, 2)
    context.stroke()
  } else {
    // Cross spars and a bow-tied tail.
    context.beginPath()
    context.moveTo(0, -19)
    context.lineTo(0, 19)
    context.moveTo(-13, -2)
    context.lineTo(13, -2)
    context.moveTo(0, 19)
    context.quadraticCurveTo(7, 27, 0, 34)
    context.stroke()
  }
  if (state === 'netted') {
    // Caught in WAF's net: a few strands of mesh across the kite.
    context.strokeStyle = 'rgba(70, 64, 90, 0.85)'
    context.lineWidth = 1
    context.beginPath()
    for (let offset = -18; offset <= 18; offset += 6) {
      context.moveTo(offset - 6, -14)
      context.lineTo(offset + 6, 14)
      context.moveTo(offset + 6, -14)
      context.lineTo(offset - 6, 14)
    }
    context.stroke()
  }
  context.restore()
}

/** What a painted kite is caught in, drawn over it: a network ACL's ribbon, or WAF's net. */
function drawCaught(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  state: KiteState,
  angle: number,
  scale: number,
): void {
  if (state !== 'tangled' && state !== 'netted') return
  context.save()
  context.translate(x, y)
  context.rotate(angle)
  context.scale(scale, scale)
  context.lineCap = 'round'
  if (state === 'tangled') {
    // Two turns of amber ribbon wound round it.
    for (const [width, colour] of [
      [5, '#7a4a16'],
      [3.4, '#e0a044'],
    ] as const) {
      context.lineWidth = width
      context.strokeStyle = colour
      for (const top of [-7, 4]) {
        context.beginPath()
        context.moveTo(-19, top + 5)
        context.bezierCurveTo(-8, top - 6, 6, top + 9, 19, top - 3)
        context.stroke()
      }
    }
  } else {
    context.strokeStyle = 'rgba(70, 64, 90, 0.85)'
    context.lineWidth = 1
    context.beginPath()
    for (let offset = -20; offset <= 20; offset += 7) {
      context.moveTo(offset - 7, -17)
      context.lineTo(offset + 7, 17)
      context.moveTo(offset + 7, -17)
      context.lineTo(offset - 7, 17)
    }
    context.stroke()
  }
  context.restore()
}

/** The kite string: a gentle curve from the Cloudling's hand to the kite. */
export function drawString(
  context: CanvasRenderingContext2D,
  hand: { x: number; y: number },
  kite: { x: number; y: number },
  slack: number,
  time: number,
): void {
  const middle = { x: (hand.x + kite.x) / 2, y: (hand.y + kite.y) / 2 }
  const sway = Math.sin(time / 600 + hand.x) * 6
  context.save()
  context.strokeStyle = 'rgba(70, 66, 82, 0.75)'
  context.lineWidth = 1
  context.beginPath()
  context.moveTo(hand.x, hand.y)
  context.quadraticCurveTo(middle.x + 14 + sway, middle.y + 10 + slack * 60, kite.x, kite.y)
  context.stroke()
  context.restore()
}
