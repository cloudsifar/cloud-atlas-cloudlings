// Dragging a cloud already in the sky: to another subnet of its band, or onto the tray to
// take it out. Simon, 9 December 2026, on Level 4: "when I remove the nat gateway from the
// sky I want to be able to pick it up and drop it back on the side panel. right now my
// only option is to click 'remove'. i want to provide that option to other levels too."
// (ADR 0044)

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Scene } from '../../src/engine'
import { layoutScene, SKY, skyExtrasOf } from '../../src/game/layout'
import { cloudDragFor, cloudDrop, TRAY, trayDragAt } from '../../src/game/trayDrag'
import { LEVELS, type Level } from '../../src/levels'

const levelCalled = (slug: string): Level => {
  const level = LEVELS.find((each) => each.slug === slug)
  if (!level) throw new Error(`no level ${slug}`)
  return level
}
const skyway = levelCalled('skyway')
const firstKite = levelCalled('first-kite')

const dragOf = (level: Level, scene: Scene, id: string, phase: 'editing' | 'flying' = 'editing') =>
  cloudDragFor(level, scene, layoutScene(scene, skyExtrasOf(level)), phase, id)

/** The middle of a subnet as Level 4's sky draws it. */
const middleOf = (scene: Scene, level: Level, subnetId: string) => {
  const rect = layoutScene(scene, skyExtrasOf(level)).subnets[subnetId]
  if (!rect) throw new Error(`no subnet ${subnetId}`)
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
}
const overTray = { x: TRAY.x + TRAY.width / 2, y: 300 }

describe('the tray as a place to drop a cloud', () => {
  it('lies where styles.css puts it: the left margin, below the 44px top bar', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8')
    const panels = css.slice(css.indexOf('.palette,\n.side-panel {'))
    expect(panels).toMatch(/^[^}]*top: 44px;/)
    expect(panels).toMatch(/^[^}]*width: 192px;/)
    expect(TRAY).toMatchObject({ x: 0, y: 44, width: SKY.left })
    expect(TRAY.width).toBeGreaterThanOrEqual(192)
  })
})

describe('a press on a cloud of the sky, dragged', () => {
  it('Level 4: the NAT Gateway can move between public subnets or go onto the tray', () => {
    const drag = dragOf(skyway, skyway.initialScene, 'nat')
    expect(drag?.toTray).toBe(true)
    expect(drag?.zones.map((zone) => zone.subnetId)).toEqual(['public-a', 'public-b'])
  })

  it('Level 4: an upload server can move, but the tray does not take it', () => {
    const drag = dragOf(skyway, skyway.initialScene, 'upload-2')
    expect(drag?.toTray).toBe(false)
    expect(drag?.zones.map((zone) => zone.subnetId)).toEqual(['private-a', 'private-b'])
  })

  it('a locked cloud stays put, and its press is a click', () => {
    expect(dragOf(skyway, skyway.initialScene, 'alb')).toBeNull()
    expect(dragOf(skyway, skyway.initialScene, 'igw')).toBeNull()
  })

  it('Level 1: a gateway placed from the palette does not move, but goes onto the tray', () => {
    const drag = dragOf(firstKite, firstKite.referenceSolution, 'igw')
    expect(drag).toEqual({ zones: [], toTray: true })
  })

  it('nothing is dragged while the kites fly', () => {
    expect(dragOf(skyway, skyway.initialScene, 'nat', 'flying')).toBeNull()
  })
})

describe('letting go of a dragged cloud', () => {
  const scene = skyway.initialScene
  const nat = dragOf(skyway, scene, 'nat')
  const server = dragOf(skyway, scene, 'upload-2')
  if (!nat || !server) throw new Error('Level 4 has changed')

  it('over the tray takes it out of the sky, if the tray takes it', () => {
    expect(cloudDrop(nat, overTray)).toEqual({ kind: 'take-out' })
    expect(cloudDrop(server, overTray)).toEqual({ kind: 'drift-back' })
  })

  it('over a subnet of its band moves it there', () => {
    expect(cloudDrop(nat, middleOf(scene, skyway, 'public-b'))).toEqual({
      kind: 'move',
      subnetId: 'public-b',
    })
    expect(cloudDrop(server, middleOf(scene, skyway, 'private-b'))).toEqual({
      kind: 'move',
      subnetId: 'private-b',
    })
  })

  it('anywhere else lets it drift back', () => {
    // A private subnet is not the NAT Gateway's band; the S3 column is nobody's.
    expect(cloudDrop(nat, middleOf(scene, skyway, 'private-b'))).toEqual({ kind: 'drift-back' })
    expect(cloudDrop(nat, { x: SKY.s3Column.x + 40, y: 200 })).toEqual({ kind: 'drift-back' })
  })

  it('lights the tray while the tray would take it, more strongly over it', () => {
    expect(trayDragAt(nat, middleOf(scene, skyway, 'public-b'))).toBe('open')
    expect(trayDragAt(nat, overTray)).toBe('over')
    expect(trayDragAt(server, overTray)).toBe('off')
  })
})
