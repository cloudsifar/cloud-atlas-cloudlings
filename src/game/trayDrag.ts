// Dragging a cloud that is already in the sky: to another subnet of its band, or out of
// the sky onto the tray, where it goes back as it was at the start of the level (Simon,
// 9 December 2026, ADR 0044). Pure: the sky view asks what a press becomes and what a
// drop does, and acts on the answer.

import type { Scene } from '../engine'
import { canTakeOut, type Level } from '../levels'
import { validSubnetsFor } from './edits'
import {
  contains,
  dropZones,
  SKY,
  STAGE,
  zoneAt,
  type DropZone,
  type Point,
  type Rect,
  type SceneLayout,
} from './layout'
import type { GameState } from './store'

/**
 * The tray, over the sky's left edge, where styles.css puts `.palette`: the whole height
 * below the top bar (44px), as wide as the sky's margin.
 */
export const TRAY: Rect = { x: 0, y: 44, width: SKY.left, height: STAGE.height - 44 }

export type CloudDrag = {
  /** Where in the sky the cloud may go: its band's subnets, for a cloud that moves. */
  zones: DropZone[]
  /** Whether letting go over the tray takes it out of the sky. */
  toTray: boolean
}

/**
 * What a press on this cloud becomes once the pointer has moved: a drag to another
 * subnet, onto the tray, or both. Null for a cloud that stays put, whose press is a click.
 */
export function cloudDragFor(
  level: Level,
  scene: Scene,
  layout: SceneLayout,
  phase: GameState['phase'],
  resourceId: string,
): CloudDrag | null {
  if (phase === 'flying') return null
  const resource = scene.resources.find((each) => each.id === resourceId)
  if (!resource || level.lockedIds.includes(resource.id)) return null
  const subnets = validSubnetsFor(scene, resource)
  const toTray = canTakeOut(level, resource.id)
  if (subnets.length === 0 && !toTray) return null
  return { zones: subnets.length > 0 ? dropZones(layout, resource.kind, subnets) : [], toTray }
}

export type CloudDrop =
  /** Over the tray: out of the sky. */
  | { kind: 'take-out' }
  /** Over a subnet of its band. */
  | { kind: 'move'; subnetId: string }
  /** Anywhere else: it stays where it was. */
  | { kind: 'drift-back' }

/** What letting go of a dragged cloud at this point does. */
export function cloudDrop(drag: CloudDrag, point: Point): CloudDrop {
  if (drag.toTray && contains(TRAY, point)) return { kind: 'take-out' }
  const subnetId = zoneAt(drag.zones, point)?.subnetId
  return subnetId ? { kind: 'move', subnetId } : { kind: 'drift-back' }
}

/** Whether the tray is lit for a drag: open to the cloud, under the pointer, or neither. */
export type TrayDrag = 'off' | 'open' | 'over'

/** How the tray looks while this cloud is dragged to this point. */
export function trayDragAt(drag: CloudDrag, point: Point): TrayDrag {
  if (!drag.toTray) return 'off'
  return contains(TRAY, point) ? 'over' : 'open'
}
