// The tray: the clouds the player can put in the sky, and where a cloud taken out of the
// sky goes back to. Simon, 9 December 2026: "Things which have been added can be removed.
// If you remove them from the sky then they lose whatever settings you have configured
// and return to their defaults that were in place at the start of the level." (ADR 0044)

import { describe, expect, it } from 'vitest'
import { validateScene, type Scene } from '../../src/engine'
import {
  moveToSubnet,
  placeFromPalette,
  removeResource,
  setInstanceSize,
  validSubnetsFor,
} from '../../src/game/edits'
import { canTakeOut, inTray, LEVELS, trayEntries, type Level } from '../../src/levels'

const levelCalled = (slug: string): Level => {
  const level = LEVELS.find((each) => each.slug === slug)
  if (!level) throw new Error(`no level ${slug}`)
  return level
}
const resourceIn = (scene: Scene, id: string) => scene.resources.find((each) => each.id === id)

/** Takes a cloud out, then puts the tray's copy back in its first valid subnet. */
function outAndBack(level: Level, scene: Scene, id: string): Scene {
  const out = removeResource(scene, id)
  const entry = inTray(level, out).find((each) => each.resource.id === id)
  if (!entry) throw new Error(`${id} is not in the tray`)
  return placeFromPalette(out, entry, validSubnetsFor(out, entry.resource)[0]?.id)
}

describe('the tray', () => {
  it('holds the palette, then each removable cloud of the starting sky', () => {
    for (const level of LEVELS) {
      expect(
        trayEntries(level).map((entry) => entry.resource.id),
        level.slug,
      ).toEqual([...level.palette.map((entry) => entry.resource.id), ...(level.removableIds ?? [])])
    }
  })

  it('shows a cloud of the starting sky only once it is out of the sky', () => {
    const skyway = levelCalled('skyway')
    expect(inTray(skyway, skyway.initialScene)).toEqual([])
    const withoutNat = removeResource(skyway.initialScene, 'nat')
    expect(inTray(skyway, withoutNat).map((entry) => entry.resource)).toEqual([
      resourceIn(skyway.initialScene, 'nat'),
    ])
  })

  it('puts a cloud of the starting sky back as it was at the start, not as it left', () => {
    // Level 5: a server made large, then taken out, comes back small.
    const crowdDay = levelCalled('crowd-day')
    const large = setInstanceSize(crowdDay.initialScene, 'app-a', 'large')
    expect(resourceIn(large, 'app-a')).toMatchObject({ size: 'large' })
    const back = outAndBack(crowdDay, large, 'app-a')
    expect(resourceIn(back, 'app-a')).toEqual(resourceIn(crowdDay.initialScene, 'app-a'))
    // Level 4: the NAT Gateway, moved to Public subnet B, comes back in Public subnet A.
    const skyway = levelCalled('skyway')
    const moved = moveToSubnet(skyway.initialScene, 'nat', 'public-b')
    expect(resourceIn(outAndBack(skyway, moved, 'nat'), 'nat')).toEqual(
      resourceIn(skyway.initialScene, 'nat'),
    )
  })

  it('puts a cloud from the palette back with the palette’s settings', () => {
    // Level 9's bastion host, placed and made large, then taken out and placed again.
    const noKeys = levelCalled('no-keys-at-the-door')
    const entry = noKeys.palette.find((each) => each.resource.id === 'bastion')
    if (!entry) throw new Error('no bastion host in the palette')
    const placed = placeFromPalette(noKeys.initialScene, entry, 'public-a')
    const large = setInstanceSize(placed, 'bastion', 'large')
    const back = outAndBack(noKeys, large, 'bastion')
    expect(resourceIn(back, 'bastion')).toEqual(resourceIn(placed, 'bastion'))
    expect(resourceIn(back, 'bastion')).toMatchObject({ size: 'small' })
  })

  it('brings back the cloud alone: what pointed at it stays gone', () => {
    // Level 4's private route table sent the internet to the NAT Gateway. Taken out, the
    // route goes with it (removeResource); put back, the NAT Gateway is a new one, as on
    // AWS, where a replacement has a new ID and the route must be pointed at it again.
    const skyway = levelCalled('skyway')
    const routesToNat = (scene: Scene) =>
      scene.routeTables.flatMap((table) =>
        table.routes.filter((route) => route.target.kind === 'nat-gateway'),
      )
    expect(routesToNat(skyway.initialScene)).toHaveLength(1)
    expect(routesToNat(outAndBack(skyway, skyway.initialScene, 'nat'))).toEqual([])
  })

  it('leaves every reference whole when a removable cloud of any level goes out and back', () => {
    for (const level of LEVELS) {
      for (const id of level.removableIds ?? []) {
        const back = outAndBack(level, level.initialScene, id)
        expect(
          validateScene(back).filter((problem) => problem.severity === 'broken-reference'),
          `${level.slug}: ${id}`,
        ).toEqual([])
      }
    }
  })
})

describe('what the player may take out of the sky', () => {
  it('what they placed from the palette, and what the level lists, but nothing locked', () => {
    const firstKite = levelCalled('first-kite')
    expect(canTakeOut(firstKite, 'igw')).toBe(true)
    expect(canTakeOut(firstKite, 'alb')).toBe(true)
    expect(canTakeOut(firstKite, 'app-a')).toBe(false) // locked
    const skyway = levelCalled('skyway')
    expect(canTakeOut(skyway, 'nat')).toBe(true) // listed
    expect(canTakeOut(skyway, 'upload-1')).toBe(false) // neither listed nor placed
    expect(canTakeOut(skyway, 'alb')).toBe(false) // locked
  })
})
