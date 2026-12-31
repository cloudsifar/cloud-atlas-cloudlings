// Final art: the pictures that will replace the placeholders, and how they are drawn.
//
// Every visual the game draws has an entry in assets/manifest.json: its picture (none
// yet), its size and anchor, its frames and its named points. Each drawing function
// asks here first and draws the picture if it has loaded; otherwise it draws its
// placeholder, as it always has. So swapping in final art is a file in public/art/ and
// a `file` name in the manifest, never a code change (brief, Section 11).
//
// docs/ASSET_LIST.md, the list of art to make, is generated from the same manifest
// (`npm run assets:list`), and tests/game/art.test.ts checks that every drawn entry is
// asked for by the code and every resource, region, mood and kite state has an entry.

import manifest from '../../assets/manifest.json'
import type { Point, Rect } from './layout'

export type ArtId = keyof typeof manifest.sprites

export type ArtEntry = {
  /** The picture, a file name in public/art/; null until the final art exists. */
  file: string | null
  /** A cloud's highlight layer (golden sunlight), if it has its own picture. */
  highlight?: string | null
  /**
   * A cloud's emblem in its own colours (the KMS key's brass, the Lambda bolt's yellow):
   * cut out of its picture, the same size, and drawn over the tinted cloud without its
   * band's blue. Grey and red, for failing and compromised, still tint it (ADR 0052).
   */
  emblem?: string | null
  width: number
  height: number
  /** The point of the sprite placed on its position, as fractions of its width and height. */
  anchor: [number, number]
  /** Frames side by side in one strip, and how fast they play. */
  frames?: number
  fps?: number
  /** Named places on the sprite, as fractions: a Cloudling's hand. */
  points?: Record<string, [number, number]>
  /**
   * Bounced up and down in code while it shows: a Cloudling jumping for joy, painted in
   * the air in one picture (ADR 0057). Left out, it stays where it is put.
   */
  bounce?: boolean
  /**
   * Has words on it, which would read backwards turned round: its Cloudling only ever
   * stands left of the middle, where nobody is turned (ADR 0065). Or a flag, on a kite,
   * which is never turned with its Cloudling (ADR 0067).
   */
  oneWay?: boolean
  /**
   * The other colours its garment comes in, each a picture of its own the same size: a
   * crowd's anonymous Cloudling in `green` is the look `visitor-man-green` (ADR 0066), and
   * a plain kite in `mint` is `leaf-mint` (ADR 0067).
   */
  colours?: string[]
  /** In one of those colours: the picture it was dyed from, drawn until its own arrives. */
  plain?: string | null
  /**
   * Holds its string in the hand that hangs at its side, so the string goes up behind it and
   * not across its face: the man visitor, whose other hand is showing his thumb (ADR 0075).
   */
  stringBehind?: boolean
  /** Between two points: stretched (default) or tiled along the way. */
  repeat?: 'stretch' | 'tile'
  states?: string
  /** Not drawn yet: listed so the art can be made, hooked up with its feature. */
  status?: 'planned'
  group: string
  priority: 1 | 2 | 3
  description: string
}

export const ART = withColours(manifest.sprites as unknown as Record<ArtId, ArtEntry>)

/**
 * The manifest's entries, and after them one for each other colour a Cloudling's garment
 * comes in: `cloudling.visitor-man.idle` in green is `cloudling.visitor-man-green.idle`,
 * the same but for its picture. They come last, so they are the last to load.
 */
function withColours(sprites: Record<ArtId, ArtEntry>): Record<ArtId, ArtEntry> {
  const all: Record<string, ArtEntry> = { ...sprites }
  for (const [id, entry] of Object.entries(sprites)) {
    const [kind, look, mood] = id.split('.')
    for (const colour of entry.colours ?? []) {
      const file = `${kind}-${look}-${colour}-${mood}.webp`
      const dyed: ArtEntry = { ...entry, file, plain: entry.file }
      delete dyed.colours
      all[`${kind}.${look}-${colour}.${mood}`] = dyed
    }
  }
  return all
}

/** Where final pictures are served from: public/art/, copied to the top of dist/ by both builds. */
export const ART_FOLDER = 'art'

export function isArtId(id: string): id is ArtId {
  return Object.prototype.hasOwnProperty.call(ART, id)
}

const pictures = new Map<string, HTMLImageElement>()
let generation = 0

/** Bumps each time a picture arrives, so caches built from pictures know to rebuild. */
export function artGeneration(): number {
  return generation
}

/**
 * How soon a picture is asked for. A browser fetches about six at a time over HTTP/1.1, and
 * there are over 450, so the start screen's painting comes first and the rest of the
 * interface next: by the manifest's own order the painting was the 260th.
 */
function turnOf(ids: readonly ArtId[]): number {
  if (ids.includes('ui.start-key-art')) return 0
  return ids.some((id) => id.startsWith('ui.')) ? 1 : 2
}

/**
 * Loads every picture the manifest names. Each one that arrives is drawn from then on;
 * one that fails to load leaves its placeholder. `onChange` is told when one arrives.
 * Interface pictures (ids starting `ui.`) are also offered to the stylesheet as
 * `--art-<id>` (dots as dashes), e.g. `--art-ui-narrator-idle`, and the page gets the
 * class `has-art-<id>` (`has-art-ui-start-key-art`), for styles that change once the
 * picture is there.
 */
export function loadArt(onChange?: () => void): void {
  if (typeof Image === 'undefined') return
  const wanted = new Map<string, ArtId[]>()
  for (const id of Object.keys(ART) as ArtId[]) {
    for (const file of [ART[id].file, ART[id].highlight, ART[id].emblem]) {
      if (file) wanted.set(file, [...(wanted.get(file) ?? []), id])
    }
  }
  const queue = [...wanted].sort(([, a], [, b]) => turnOf(a) - turnOf(b))
  for (const [file, ids] of queue) {
    const picture = new Image()
    picture.onload = () => {
      pictures.set(file, picture)
      generation++
      // An address resolved against the page: a relative url() in a custom property is
      // resolved where the stylesheet uses it, and the built stylesheet sits in assets/.
      const address = new URL(`${ART_FOLDER}/${file}`, document.baseURI).href
      for (const id of ids.filter((candidate) => candidate.startsWith('ui.'))) {
        const name = id.replaceAll('.', '-')
        document.documentElement.style.setProperty(`--art-${name}`, `url("${address}")`)
        document.documentElement.classList.add(`has-art-${name}`)
      }
      onChange?.()
    }
    picture.onerror = () =>
      console.warn(`Art "${file}" could not load from ${ART_FOLDER}/; its placeholder stays.`)
    picture.src = `${ART_FOLDER}/${file}`
  }
}

/** The picture for an entry, once it has loaded; null while the placeholder is in use. */
export function artPicture(id: ArtId): HTMLImageElement | null {
  const { file, plain } = ART[id]
  return (file && pictures.get(file)) || (plain && pictures.get(plain)) || null
}

/** A cloud's own highlight picture, if it has one and it has loaded. */
export function artHighlight(id: ArtId): HTMLImageElement | null {
  const file = ART[id].highlight
  return file ? (pictures.get(file) ?? null) : null
}

/** A cloud's emblem in its own colours, if it has one and it has loaded (ADR 0052). */
export function artEmblem(id: ArtId): HTMLImageElement | null {
  const file = ART[id].emblem
  return file ? (pictures.get(file) ?? null) : null
}

/** Which frame of a strip is on show at `time` (milliseconds). Frames run left to right. */
export function frameIndex(entry: Pick<ArtEntry, 'frames' | 'fps'>, time: number): number {
  const frames = entry.frames ?? 1
  if (frames <= 1) return 0
  const frame = Math.floor((Math.max(0, time) / 1000) * (entry.fps ?? 8))
  return frame % frames
}

/** A named point on a sprite placed with its anchor at `at`, at `scale`. */
export function artPoint(
  id: ArtId,
  name: string,
  at: Point,
  scale = 1,
  mirrored = false,
): Point | null {
  const entry = ART[id]
  const point = entry.points?.[name]
  if (!point) return null
  return {
    x: at.x + (point[0] - entry.anchor[0]) * entry.width * scale * (mirrored ? -1 : 1),
    y: at.y + (point[1] - entry.anchor[1]) * entry.height * scale,
  }
}

type DrawOptions = {
  /** Animation time in milliseconds, for a strip of frames. */
  time?: number
  /** A frame to show instead of the one `time` gives. */
  frame?: number
  alpha?: number
}

function drawFrame(
  context: CanvasRenderingContext2D,
  id: ArtId,
  picture: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
  options: DrawOptions,
): void {
  const entry = ART[id]
  const frames = entry.frames ?? 1
  const frame = (options.frame ?? frameIndex(entry, options.time ?? 0)) % frames
  const sourceWidth = picture.naturalWidth / frames
  context.drawImage(
    picture,
    frame * sourceWidth,
    0,
    sourceWidth,
    picture.naturalHeight,
    x,
    y,
    width,
    height,
  )
}

/** Draws an entry's picture filling a box. Returns false, drawing nothing, if there is none yet. */
export function drawArt(
  context: CanvasRenderingContext2D,
  id: ArtId,
  rect: Rect,
  options: DrawOptions = {},
): boolean {
  const picture = artPicture(id)
  if (!picture) return false
  context.save()
  if (options.alpha !== undefined) context.globalAlpha *= options.alpha
  drawFrame(context, id, picture, rect.x, rect.y, rect.width, rect.height, options)
  context.restore()
  return true
}

/**
 * Draws an entry's picture with its anchor on `at`, at its manifest size times `scale`,
 * turned by `angle` (radians) about the anchor, or `mirrored` left to right about it.
 * Returns false if there is no picture yet.
 */
export function drawArtAt(
  context: CanvasRenderingContext2D,
  id: ArtId,
  at: Point,
  options: DrawOptions & { scale?: number; angle?: number; mirrored?: boolean } = {},
): boolean {
  const picture = artPicture(id)
  if (!picture) return false
  const entry = ART[id]
  const scale = options.scale ?? 1
  const width = entry.width * scale
  const height = entry.height * scale
  context.save()
  if (options.alpha !== undefined) context.globalAlpha *= options.alpha
  context.translate(at.x, at.y)
  if (options.angle) context.rotate(options.angle)
  if (options.mirrored) context.scale(-1, 1)
  drawFrame(
    context,
    id,
    picture,
    -entry.anchor[0] * width,
    -entry.anchor[1] * height,
    width,
    height,
    options,
  )
  context.restore()
  return true
}

/**
 * Draws an entry's picture from one point to another, turned to follow the line and
 * centred on it at its manifest height: stretched, or repeated along the way when the
 * entry says `repeat: "tile"`. Returns false if there is no picture yet.
 */
export function drawArtBetween(
  context: CanvasRenderingContext2D,
  id: ArtId,
  from: Point,
  to: Point,
  options: DrawOptions & { /** Thinner or thicker than its manifest size. */ scale?: number } = {},
): boolean {
  const picture = artPicture(id)
  if (!picture) return false
  const entry = ART[id]
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  if (length === 0) return true
  context.save()
  if (options.alpha !== undefined) context.globalAlpha *= options.alpha
  context.translate(from.x, from.y)
  context.rotate(Math.atan2(to.y - from.y, to.x - from.x))
  const height = entry.height * (options.scale ?? 1)
  const top = -entry.anchor[1] * height
  if (entry.repeat === 'tile') {
    const repeat = entry.width * (options.scale ?? 1)
    for (let start = 0; start < length; start += repeat) {
      const width = Math.min(repeat, length - start)
      const share = width / repeat
      context.drawImage(
        picture,
        0,
        0,
        picture.naturalWidth * share,
        picture.naturalHeight,
        start,
        top,
        width,
        height,
      )
    }
  } else {
    drawFrame(context, id, picture, 0, top, length, height, options)
  }
  context.restore()
  return true
}

// ---------------------------------------------------------------------------
// Ids built from game state: the code asks for these, the tests check each exists.
// ---------------------------------------------------------------------------

/**
 * How a Cloudling looks: its kite's side, or `hood-down`, the black hoodie with the hood
 * lowered and the face showing (Level 12's anonymous Cloudling, Akane, once she books a
 * ticket; her own pictures, `akane`, stand in front of the side's: ADR 0060). The hostile
 * side's pictures are the hooded Cloudling's, and the operator's are Thiago's (Level 9),
 * the game's only operator, in a distinct hat with a box kite.
 */
export type CloudlingSide = KiteSide | 'hood-down'

/**
 * A look as painted, then in each other colour its garment comes in (ADR 0066); or a kite,
 * then in its other shades (ADR 0067).
 */
export function versionsOf(look: string, what: 'cloudling' | 'kite' = 'cloudling'): string[] {
  const id = what === 'kite' ? `kite.${look}.flying` : `cloudling.${look}.idle`
  const colours = isArtId(id) ? (ART[id].colours ?? []) : []
  return [look, ...colours.map((colour) => `${look}-${colour}`)]
}

/** Whether a look has words on it, and so stands only where nobody is turned round. */
export function isOneWay(look: string): boolean {
  const id = `cloudling.${look}.idle`
  return isArtId(id) && ART[id].oneWay === true
}

/**
 * A Cloudling's portrait for its speech bubble, in a mood (ADR 0059): its own look's, or
 * its side's (the hooded Cloudling's, Thiago's), or its idle one for a mood it has none
 * for. Null for a Cloudling with no portrait: the shared friendly one, or a crowd's, who
 * never speak (ADR 0060).
 */
export function faceArtId(side: CloudlingSide, mood: string, look?: string): ArtId | null {
  for (const who of look ? [look, side] : [side]) {
    for (const wanted of [`face.${who}.${mood}`, `face.${who}.idle`])
      if (isArtId(wanted)) return wanted
  }
  return null
}

/** A kite's side: green, red, or the operator's box kite. */
export type KiteSide = 'friendly' | 'hostile' | 'operator'

/**
 * A Cloudling's picture for a mood. A Cloudling with a look of its own (`look` in its
 * level: Lena is `lena`) has its own pictures, `cloudling.lena.cheer`, and its idle one
 * for a mood it has none for; without a look, or until its look has pictures, it has its
 * side's, and their idle one likewise (ADR 0057).
 */
export function cloudlingArtId(side: CloudlingSide, mood: string, look?: string): ArtId {
  for (const who of look ? [look, side] : [side]) {
    for (const wanted of [`cloudling.${who}.${mood}`, `cloudling.${who}.idle`])
      if (isArtId(wanted)) return wanted
  }
  return `cloudling.${side}.idle` as ArtId
}

/**
 * A kite's picture (kites.ts says whose is which): flying, or crumpled if it has been
 * wrecked and has a picture for it. Only attackers' kites have: a friend's only drops. What
 * catches a kite, a ribbon or a net, is drawn over it.
 */
export function kiteArtId(design: string, state: string): ArtId {
  const wanted = `kite.${design}.${state}`
  return isArtId(wanted) ? wanted : (`kite.${design}.flying` as ArtId)
}

/**
 * A region's skyline, ground strip or costume overlay; its skyline's buildings and trees,
 * cut out to stand in front of the clouds (`front`, and Tokyo's `night-front`: ADR 0062);
 * or a level's painted backdrop at dusk or at night (Level 12: `scene.ap-northeast-1.night`).
 */
export function regionArtId(
  region: string,
  part: 'skyline' | 'ground' | 'costume' | 'front' | 'dusk' | 'night' | 'night-front',
): ArtId | null {
  const wanted = part === 'costume' ? `cloudling.costume.${region}` : `scene.${region}.${part}`
  return isArtId(wanted) ? wanted : null
}
