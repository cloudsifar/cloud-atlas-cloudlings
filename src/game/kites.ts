// Who flies which kite (ADR 0067). Simon, 24 December 2026: "I don't want the cloudlings to
// be carrying all identical kites ... Regional flags would sit alongside generic green flags
// of different shapes and sizes, some with ribbon some without. Also want 3 types of red
// flag, all different birds of prey."
//
// Every kite a friend flies is green and geometric; every attacker's has a bird of prey on
// it, or is one; the operator's is a box. So the sides can be told apart without colour.

import type { RegionCode } from '../levels'
import { versionsOf, type KiteSide } from './art'
import { dealOut } from './crowdLooks'
import type { Point } from './layout'

/** Each Region's own kite. In a crowd it is in the air among the plain ones. */
export const REGION_KITES: Record<RegionCode, string> = {
  'us-east-1': 'star',
  'eu-central-1': 'oak',
  'sa-east-1': 'brazil',
  'ap-northeast-1': 'sakura',
}

/** The plain green ones, flown anywhere, each in three shades. */
export const PLAIN_KITES = ['lime', 'emerald', 'chevron', 'stripes', 'leaf', 'dots'] as const

/** What someone flies who is not listed below. */
const DEFAULT_KITE: Record<KiteSide, string> = {
  friendly: 'lime',
  hostile: 'red-kite',
  operator: 'box',
}

/**
 * Whose kite is whose, by the Cloudling's look: everyone keeps their own from level to
 * level, no two friends on the ground together have the same, and one of them has the
 * Region's.
 */
const KITE_OF: Readonly<Record<string, string>> = {
  'virginia-1': 'star',
  'virginia-2': 'dots',
  'virginia-3': 'lime',
  lena: 'oak',
  felix: 'leaf',
  hannah: 'stripes',
  jonas: 'chevron',
  'visitor-woman': 'oak',
  'visitor-man': 'dots',
  beatriz: 'brazil',
  larissa: 'lime-mint',
  camila: 'dots-fern',
  rafael: 'chevron',
  gabriel: 'emerald',
  aoi: 'sakura',
  haruto: 'leaf',
  mei: 'stripes-mint',
  ren: 'lime',
  sora: 'chevron-mint',
  kaito: 'emerald',
  akane: 'dots-mint',
  'akane-hooded': 'falcon',
  'hooded-tokyo': 'black-diamond',
  'sp-hacker-man': 'black-diamond',
  'sp-hacker-woman': 'falcon',
}

/** The kite a Cloudling flies: its own, or its side's. */
export function kiteOf(flier: { kind: KiteSide; look?: string }): string {
  return (flier.look && KITE_OF[flier.look]) || DEFAULT_KITE[flier.kind]
}

/**
 * The kites of a crowd, in the order its places fill up: the regulars' own, and for everyone
 * else the Region's and the plain ones, dealt out as the people are (crowdLooks.ts), so the
 * same kite is never close by and comes again in another shade.
 */
export function dealKites(
  region: RegionCode,
  regulars: readonly (string | undefined)[],
  spots: readonly Point[],
): string[] {
  return dealOut([REGION_KITES[region], ...PLAIN_KITES], regulars, spots, {
    versions: (design) => versionsOf(design, 'kite'),
  }).map((kite) => kite ?? DEFAULT_KITE.friendly)
}

/** How big a member of a crowd's kite is beside the others': from nine tenths to a fifth more. */
export function kiteSizeOf(member: number): number {
  return 0.9 + ((member * 0.754878) % 1) * 0.3
}
