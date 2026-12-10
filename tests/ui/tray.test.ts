// What the tray and the cards say about taking a cloud out of the sky (ADR 0044). Simon,
// 9 December 2026: "If you remove them from the sky then they lose whatever settings you
// have configured and return to their defaults that were in place at the start of the
// level."

import { describe, expect, it } from 'vitest'
import type { Scene } from '../../src/engine'
import { removeResource } from '../../src/game/edits'
import { LEVELS, type Level } from '../../src/levels'
import { removalBlocker, TAKE_OUT_TIP } from '../../src/ui/configCards'
import { backInTray, cloudName, DRIFT_BACK_TIP, trayNote } from '../../src/ui/panels'

const levelCalled = (slug: string): Level => {
  const level = LEVELS.find((each) => each.slug === slug)
  if (!level) throw new Error(`no level ${slug}`)
  return level
}
const cloud = (scene: Scene, id: string) => {
  const resource = scene.resources.find((each) => each.id === id)
  if (!resource) throw new Error(`no cloud ${id}`)
  return resource
}

describe('the tray’s note', () => {
  it('Level 4: nothing to add, until the NAT Gateway is taken out', () => {
    const skyway = levelCalled('skyway')
    expect(trayNote(skyway, skyway.initialScene)).toBe(
      'Nothing to add in this level: everything you need is already in the sky.',
    )
    expect(trayNote(skyway, removeResource(skyway.initialScene, 'nat'))).toBeNull()
  })

  it('Level 1: none while the tray holds clouds, then every cloud is in the sky', () => {
    const firstKite = levelCalled('first-kite')
    expect(trayNote(firstKite, firstKite.initialScene)).toBeNull()
    expect(trayNote(firstKite, firstKite.referenceSolution)).toBe('Every cloud is in the sky.')
  })
})

describe('what the player is told', () => {
  it('names a cloud by its kind, or by its own name in quotes', () => {
    const skyway = levelCalled('skyway')
    expect(cloudName(cloud(skyway.initialScene, 'nat'))).toBe('the NAT Gateway')
    const rainStore = levelCalled('the-rain-store')
    expect(cloudName(cloud(rainStore.referenceSolution, 'photos'))).toBe('"photo-bucket"')
  })

  it('says, once it is out, that its settings went back to the start of the level', () => {
    const skyway = levelCalled('skyway')
    expect(backInTray(cloud(skyway.initialScene, 'nat'))).toBe(
      'The NAT Gateway is back in the tray, with its settings from the start of the level.',
    )
    // The card says so before, under its remove button.
    expect(TAKE_OUT_TIP).toMatch(/drag it onto the tray/)
    expect(TAKE_OUT_TIP).toMatch(/settings from the start of the level/)
    // And a cloud let go anywhere else in the sky says where the tray is.
    expect(DRIFT_BACK_TIP).toBe('To take it out of the sky, let go over the tray.')
  })

  it('says when a security group it wore stays in the sky, and why (ADR 0048)', () => {
    // Level 1's ec2-app-sg lets in HTTP 80 from alb-sg, so alb-sg stays when the load
    // balancer goes: AWS refuses to delete a group another group's rule references.
    const firstKite = levelCalled('first-kite')
    const built = firstKite.referenceSolution
    const after = removeResource(built, 'alb')
    expect(backInTray(cloud(built, 'alb'), after)).toBe(
      'The Application Load Balancer is back in the tray, with its settings from the start of' +
        ' the level. Its security group, alb-sg, stays in the sky with its rules: a rule in' +
        ' ec2-app-sg names it.',
    )
    // A group nothing names goes with its cloud, and the message says no more.
    const skyway = levelCalled('skyway')
    const nat = cloud(skyway.initialScene, 'nat')
    expect(backInTray(nat, removeResource(skyway.initialScene, 'nat'))).toBe(
      'The NAT Gateway is back in the tray, with its settings from the start of the level.',
    )
  })

  it('says why a key still encrypting, or a file system still mounted, cannot go yet', () => {
    const underLock = levelCalled('under-lock')
    const key = underLock.referenceSolution.resources.find((each) => each.kind === 'kms-key')
    if (!key) throw new Error('Level 8 has no key')
    expect(removalBlocker(underLock.referenceSolution, key)).toMatch(/^Still encrypting /)
    const sharedGround = levelCalled('shared-ground')
    const files = cloud(sharedGround.referenceSolution, 'studio-files')
    expect(removalBlocker(sharedGround.referenceSolution, files)).toMatch(/^Still mounted by /)
    const skyway = levelCalled('skyway')
    expect(removalBlocker(skyway.initialScene, cloud(skyway.initialScene, 'nat'))).toBeNull()
  })
})
