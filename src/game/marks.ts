// Where the numbered marks of a kite's journey stand once the player follows it: on the sky, beside the thing each check
// was made at, as the log says. Simon, 29 December 2026 (Level 7): "if I click camilla it shows
// the number 13 in private subnet B, however the traffic event was actually in public subnet B
// if you look at her logs."
//
// They used to be nudged about by their number alone, so a mark on a subnet's fence could slide
// off it into the subnet next door, and two checks at one place (a kite going in, its answer
// coming out) stood exactly on one another, the later hiding the earlier. Pure.

import type { Point, Rect } from './layout'

/** One check to mark. */
export type Check = {
  /** What it was made at: checks one after another at the same thing stand in a row. */
  at: string
  point: Point
  /** The subnet whose check it is: its mark, number and all, stays inside. */
  within?: Rect
}

/** A mark with its number beside it takes this much room. */
const ACROSS = 26
const DOWN = 22
/**
 * How far inside its subnet a mark stands: clear of the subnet's name along the top. Its number
 * is above it, on its right.
 */
const INSET = { left: 11, right: 27, top: 36, bottom: 11 }

const clear = (spot: Point, taken: readonly Point[]): boolean =>
  taken.every((each) => Math.abs(each.x - spot.x) >= ACROSS || Math.abs(each.y - spot.y) >= DOWN)

const between = (low: number, value: number, high: number): number =>
  Math.min(high, Math.max(low, value))

/** The first clear place for a check of a subnet: along its fence, towards its middle first. */
function insideFence(point: Point, rect: Rect, taken: readonly Point[]): Point {
  const left = rect.x + INSET.left
  const right = rect.x + rect.width - INSET.right
  const top = rect.y + INSET.top
  const bottom = rect.y + rect.height - INSET.bottom
  const from = { x: between(left, point.x, right), y: between(top, point.y, bottom) }
  const inwards = from.x < rect.x + rect.width / 2 ? 1 : -1
  const deeper = from.y < rect.y + rect.height / 2 ? 1 : -1
  for (let row = 0; row < 3; row++)
    for (let step = 0; step * ACROSS < rect.width; step++)
      for (const way of step === 0 ? [1] : [inwards, -inwards]) {
        const spot = { x: from.x + way * step * ACROSS, y: from.y + deeper * row * DOWN }
        if (spot.x >= left && spot.x <= right && clear(spot, taken)) return spot
      }
  return from
}

/** How far a row may be moved off its point, in marks across and down: the nearest first. */
const MOVES = [0, 1, -1, 2, -2, 3, -3]
  .flatMap((across) => [0, 1, -1, 2, -2].map((down) => ({ across, down })))
  .sort((first, second) => far(first) - far(second))
function far({ across, down }: { across: number; down: number }): number {
  return Math.hypot(across * ACROSS, down * DOWN)
}

/** A row of `count` round a point, in reading order, as near to it as there is room. */
function rowAt(point: Point, count: number, taken: readonly Point[]): Point[] {
  const row = (across: number, down: number) =>
    Array.from({ length: count }, (_, index) => ({
      x: point.x + (index - (count - 1) / 2 + across) * ACROSS,
      y: point.y + down * DOWN,
    }))
  for (const { across, down } of MOVES) {
    const spots = row(across, down)
    if (spots.every((spot) => clear(spot, taken))) return spots
  }
  return row(0, 0)
}

/** A place for each check's mark, in the journey's order. */
export function placeMarks(checks: readonly Check[]): Point[] {
  const marks: Point[] = []
  while (marks.length < checks.length) {
    const first = checks[marks.length]!
    if (first.within) {
      marks.push(insideFence(first.point, first.within, marks))
      continue
    }
    let count = 1
    while (checks[marks.length + count]?.at === first.at) count++
    marks.push(...rowAt(first.point, count, marks))
  }
  return marks
}
