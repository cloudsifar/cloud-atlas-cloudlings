// Who makes up a crowd: a level's anonymous Cloudlings (`crowdLooks`), dealt out among the
// places its regulars leave (ADR 0057, 0066). Their kites are dealt the same way (kites.ts).

import { isOneWay, versionsOf } from './art'
import { facesLeft, type Point } from './layout'

/**
 * The look at each place in a crowd, in the order the places fill up. A regular keeps its
 * own. Everywhere else stands whichever of `looks` has its nearest double furthest away (the
 * first listed, while there are some not there yet), so the same face is never close by. The
 * first of a face to arrive is as painted, the second in its next colour, and so on, so
 * nobody in the crowd looks the same as anybody else until the colours run out.
 *
 * One with words on it (the flat-cap visitor's Frankfurt Today) stands only where nobody is
 * turned round: left of the middle (Simon, 24 December 2026).
 */
export function dealLooks(
  looks: readonly string[],
  regulars: readonly (string | undefined)[],
  spots: readonly Point[],
): (string | undefined)[] {
  return dealOut(looks, regulars, spots, {
    fits: (look, spot) => !(facesLeft(spot.x) && isOneWay(look)),
    versions: (look) => versionsOf(look),
  })
}

/**
 * Deals `kinds` out among `spots`, after the regulars, who have their own (undefined for
 * one with none of its own): to each spot, of the kinds that fit there, the one whose
 * nearest double is furthest away, in its next version. For a crowd's people, and for
 * their kites (kites.ts).
 */
export function dealOut(
  kinds: readonly string[],
  regulars: readonly (string | undefined)[],
  spots: readonly Point[],
  rules: {
    fits?: (kind: string, spot: Point) => boolean
    /** A kind as painted, then in its other colours. */
    versions: (kind: string) => string[]
  },
): (string | undefined)[] {
  const standing = new Map<string, Point[]>()
  const stand = (kind: string, spot: Point): number => {
    const doubles = standing.get(kind) ?? []
    standing.set(kind, [...doubles, spot])
    return doubles.length
  }
  const nearestDouble = (kind: string, spot: Point): number =>
    Math.min(
      ...(standing.get(kind) ?? []).map((other) => Math.hypot(other.x - spot.x, other.y - spot.y)),
    )
  return spots.map((spot, member) => {
    if (member < regulars.length) {
      const own = regulars[member]
      if (own) stand(own, spot)
      return own
    }
    let chosen: string | undefined
    let distance = -1
    for (const kind of kinds) {
      if (rules.fits && !rules.fits(kind, spot)) continue
      const away = nearestDouble(kind, spot)
      if (away > distance) [chosen, distance] = [kind, away]
    }
    if (chosen === undefined) return undefined
    const versions = rules.versions(chosen)
    return versions[stand(chosen, spot) % versions.length]
  })
}
