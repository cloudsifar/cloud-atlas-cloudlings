// Where a clicked Cloudling's speech bubble goes, and the pointer from it to the speaker
// (ADR 0064). Simon, 24 December 2026: "The speech bubbles for some cloudlings on the right
// side of the ground have speech bubbles obscured by their logs. Logs are always on the
// right, so speech bubbles need to be adjusted, with longer pointers for some cloudlings."
//
// Pure geometry, in stage pixels: the sky's drawing asks where, and draws it there.

import { CLOUDLING_HEIGHT, SKY, type Point, type Rect } from './layout'

/** How far the bubble keeps from the sky's edges, and from an open log and its shadow. */
const EDGE = 6
const CLEAR = 12
/** How near a bubble's corner its pointer may start. */
const CORNER = 21
/** The bubble stands this far above the speaker's feet, over its head and its kite. */
const ABOVE_FEET = 130
/** Half the pointer's width where it leaves the bubble. */
const HALF_WIDTH = 7
/** A speaker further than this to one side of its bubble gets a pointer that curves. */
const STRAIGHT = 40

export type Bubble = {
  x: number
  y: number
  /** The pointer: from the middle of its foot, on the bubble's lower edge, to its tip. */
  from: Point
  tip: Point
}

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

/**
 * Centred over the speaker's head, so that it never seems to be the neighbour's (Simon,
 * Level 10), unless an open log would cover it: then it stands beside the log instead, and
 * the pointer reaches back to the speaker.
 */
export function placeBubble(
  feet: Point,
  size: { width: number; height: number },
  log: Rect | null,
): Bubble {
  const { width, height } = size
  const y = feet.y - ABOVE_FEET - height
  const within = (from: number, to: number) =>
    Math.min(Math.max(feet.x - width / 2, from), to - width)
  let x = within(SKY.left + EDGE, SKY.right - EDGE)
  if (log) {
    const kept = { x: log.x - CLEAR, y: log.y, width: log.width + CLEAR * 2, height: log.height }
    if (overlaps({ x, y, width, height }, kept)) x = within(SKY.left + EDGE, log.x - CLEAR)
  }
  const foot = Math.min(Math.max(feet.x, x + CORNER), x + width - CORNER)
  return {
    x,
    y,
    from: { x: foot, y: y + height },
    // Just above the speaker's head.
    tip: { x: feet.x, y: feet.y - CLOUDLING_HEIGHT - 14 },
  }
}

/**
 * The pointer's two sides, each from the bubble to the tip. Straight to a speaker below.
 * To one further along, it leaves the bubble downwards, runs under the log and over the
 * heads between, and comes down on the speaker, thinning all the way.
 */
export function pointerSides({ from, tip }: Pick<Bubble, 'from' | 'tip'>): [Point[], Point[]] {
  const aside = tip.x - from.x
  if (Math.abs(aside) <= STRAIGHT)
    return [
      [{ x: from.x - HALF_WIDTH, y: from.y }, tip],
      [{ x: from.x + HALF_WIDTH, y: from.y }, tip],
    ]
  const drop = tip.y - from.y
  const first = { x: from.x, y: from.y + drop * 0.95 }
  const second = { x: tip.x - Math.sign(aside) * 6, y: from.y + drop * 0.45 }
  const steps = 28
  const left: Point[] = []
  const right: Point[] = []
  for (let step = 0; step <= steps; step++) {
    const t = step / steps
    const u = 1 - t
    const along = (axis: 'x' | 'y') =>
      u ** 3 * from[axis] +
      3 * u * u * t * first[axis] +
      3 * u * t * t * second[axis] +
      t ** 3 * tip[axis]
    const slope = (axis: 'x' | 'y') =>
      3 * u * u * (first[axis] - from[axis]) +
      6 * u * t * (second[axis] - first[axis]) +
      3 * t * t * (tip[axis] - second[axis])
    const [dx, dy] = [slope('x'), slope('y')]
    const length = Math.hypot(dx, dy) || 1
    const half = HALF_WIDTH * u ** 0.8
    left.push({ x: along('x') - (dy / length) * half, y: along('y') + (dx / length) * half })
    right.push({ x: along('x') + (dy / length) * half, y: along('y') - (dx / length) * half })
  }
  return [left, right]
}

/** Whether an open log at `left` stands over a speaker, so that it must stop above its head. */
export const standsUnderLog = (feet: Point, left: number): boolean => feet.x > left - 30
