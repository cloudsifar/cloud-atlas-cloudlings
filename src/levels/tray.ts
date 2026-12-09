// The tray: the clouds the player can put in the sky, and where a cloud taken out of the
// sky goes back to (Simon, 9 December 2026, ADR 0044). It holds the level's palette and,
// once taken out, each cloud of the starting sky that the level lets the player remove.
// Either kind goes back in as it was at the start of the level: whatever the player set
// on it is gone.

import { securityGroupIdsOf, type Scene } from '../engine'
import type { Level, PaletteEntry } from './schema'

const entriesOfLevel = new WeakMap<Level, PaletteEntry[]>()

/**
 * Everything the tray can ever hold, in order: the palette, then the removable clouds of
 * the starting sky, each as it was at the start, with the security groups it wore.
 */
export function trayEntries(level: Level): PaletteEntry[] {
  const known = entriesOfLevel.get(level)
  if (known) return known
  const paletteIds = new Set(level.palette.map((entry) => entry.resource.id))
  const returnable = (level.removableIds ?? []).flatMap((id): PaletteEntry[] => {
    const resource = level.initialScene.resources.find((each) => each.id === id)
    if (!resource || paletteIds.has(id)) return []
    const worn = securityGroupIdsOf(resource)
    const securityGroups = level.initialScene.securityGroups.filter((group) =>
      worn.includes(group.id),
    )
    return [
      securityGroups.length > 0
        ? { resource: structuredClone(resource), securityGroups: structuredClone(securityGroups) }
        : { resource: structuredClone(resource) },
    ]
  })
  const entries = [...level.palette, ...returnable]
  entriesOfLevel.set(level, entries)
  return entries
}

/** What the tray holds now: every entry whose cloud is not in the sky. */
export function inTray(level: Level, scene: Scene): PaletteEntry[] {
  return trayEntries(level).filter(
    (entry) => !scene.resources.some((resource) => resource.id === entry.resource.id),
  )
}

/**
 * Whether the player may take this cloud out of the sky: one placed from the palette, or
 * one of the starting sky's that the level lists as removable, and never a locked one.
 */
export function canTakeOut(level: Level, resourceId: string): boolean {
  if (level.lockedIds.includes(resourceId)) return false
  return (
    level.palette.some((entry) => entry.resource.id === resourceId) ||
    (level.removableIds ?? []).includes(resourceId)
  )
}
