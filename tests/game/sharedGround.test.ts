// Level 10, Shared Ground (ADR 0021): played through the way a player plays it, with the
// game's own edits and flights, step by step.
//
// AWS behaviour behind the steps (tests/engine/storage.test.ts has the rules):
// - An EBS volume is in one Availability Zone and is attached to one instance there, so
//   servers behind a load balancer do not see each other's files.
//   https://docs.aws.amazon.com/ebs/latest/userguide/ebs-attaching-volume.html
// - EFS is mounted by instances in every zone at once, through a mount target per zone.
//   The file system's DNS name gives each instance the mount target in its own zone;
//   one in another zone works, at a cross-zone data charge.
//   https://docs.aws.amazon.com/efs/latest/ug/how-it-works.html
//   https://docs.aws.amazon.com/efs/latest/ug/mount-helper-prerequisites.html
// - The instances' security group must allow NFS (TCP 2049) out to the mount target,
//   and the mount target's group must allow it in from the instances' group.
//   https://docs.aws.amazon.com/efs/latest/ug/network-access.html

import { describe, expect, it } from 'vitest'
import type { Scene } from '../../src/engine'
import {
  addMountTarget,
  addSecurityGroupRule,
  mountedBy,
  placeFromPalette,
  removeResource,
  setSharedFolder,
  validSubnetsFor,
} from '../../src/game/edits'
import { layoutScene, SKY } from '../../src/game/layout'
import { createStore, type Store } from '../../src/game/store'
import { LEVELS, runLevel } from '../../src/levels'

const level = LEVELS.find((candidate) => candidate.slug === 'shared-ground')
if (!level) throw new Error('Level 10 is missing')
const ARTISTS = ['green-1', 'green-2', 'green-3', 'green-4', 'green-5']

const entry = (id: string) => {
  const found = level.palette.find((candidate) => candidate.resource.id === id)
  if (!found) throw new Error(`no "${id}" in the tray`)
  return found
}
const stepId = (store: Store) => level.narration[store.getState().narrationIndex]?.id
const fly = (store: Store) => {
  const run = store.startRun()
  store.finishRun()
  return run
}
type Run = ReturnType<Store['startRun']>
const outcomes = (run: Run) =>
  Object.fromEntries(run.kiteRuns.map((each) => [each.kite.id, each.result.outcome]))
const stop = (run: Run, id: string) =>
  run.kiteRuns.find((candidate) => candidate.kite.id === id)?.result.trace.at(-1)
const served = (run: Run, id: string) =>
  run.kiteRuns
    .find((candidate) => candidate.kite.id === id)
    ?.result.trace.find((step) => step.at.kind === 'resource' && step.at.id.startsWith('asset-'))
    ?.at

describe('Level 10 played through', () => {
  it('goes from two lonely disks, to one shared folder, to a mount target in each zone', () => {
    const store = createStore(level)
    const edit = (change: (scene: Scene) => Scene) => store.applyEdit(change)
    expect(level.region).toBe('ap-northeast-1')

    // The load balancer takes turns: artists 1 and 2 reach server A, 3 and 4 server B,
    // 5 server A again. Each server saves to its own EBS volume.
    expect(stepId(store)).toBe('brief')
    let run = fly(store)
    expect(served(run, 'green-1')).toEqual({ kind: 'resource', id: 'asset-a' })
    expect(served(run, 'green-3')).toEqual({ kind: 'resource', id: 'asset-b' })
    expect(served(run, 'green-5')).toEqual({ kind: 'resource', id: 'asset-a' })
    expect(outcomes(run)).toEqual({
      'green-1': 'delivered',
      'green-2': 'delivered', // same server: frame 12 is on disk-a
      'green-3': 'dropped', // server B looks on disk-b
      'green-4': 'delivered',
      'green-5': 'dropped', // the colour key is on disk-b, server A looks on disk-a
    })
    expect(stop(run, 'green-3')?.check).toBe('delivery')
    expect(stop(run, 'green-3')?.explanation).toMatch('disk-a')
    expect(stepId(store)).toBe('what-happened')
    store.acknowledgeNarration()

    // The file system goes in a private subnet; its first mount target goes with it.
    expect(stepId(store)).toBe('efs')
    expect(
      validSubnetsFor(store.getState().scene, entry('studio-files').resource).map((s) => s.id),
    ).toEqual(['private-a', 'private-b'])
    edit((scene) => placeFromPalette(scene, entry('studio-files'), 'private-a'))
    const placed = store.getState().scene.resources.find((each) => each.id === 'studio-files')
    expect(placed?.kind === 'efs-file-system' && placed.mountTargets).toEqual([
      { subnetId: 'private-a', securityGroupIds: ['sg-efs'] },
    ])
    edit((scene) => setSharedFolder(scene, 'asset-a', 'studio-files'))
    edit((scene) => setSharedFolder(scene, 'asset-b', 'studio-files'))
    expect(mountedBy(store.getState().scene, 'studio-files')).toEqual([
      'Asset server A',
      'Asset server B',
    ])
    // A file system that servers mount cannot be taken away under them.
    expect(removeResource(store.getState().scene, 'studio-files')).toBe(store.getState().scene)

    // The studio's app tier lets nothing out: every NFS connection is refused at the
    // servers' own security group, so no artist gets anything, reads and writes alike.
    run = fly(store)
    for (const id of ARTISTS) {
      expect(outcomes(run)[id]).toBe('blocked')
      expect(stop(run, id)?.check).toBe('security-group')
      expect(stop(run, id)?.at).toEqual(served(run, id))
    }
    expect(stop(run, 'green-1')?.explanation).toMatch('ec2-app-sg')
    expect(stepId(store)).toBe('investigate')

    // NFS out to the mount target's group. Now the mount target's group refuses it.
    edit((scene) =>
      addSecurityGroupRule(scene, 'sg-app', 'outbound', {
        ports: 'nfs',
        peer: { kind: 'security-group', securityGroupId: 'sg-efs' },
      }),
    )
    run = fly(store)
    for (const id of ARTISTS) {
      expect(outcomes(run)[id]).toBe('blocked')
      expect(stop(run, id)?.check).toBe('security-group')
      expect(stop(run, id)?.at).toEqual({ kind: 'resource', id: 'studio-files' })
    }
    expect(stop(run, 'green-1')?.explanation).toMatch('efs-sg')
    expect(stepId(store)).toBe('investigate')

    // NFS in from the servers' group: the connection opens at both ends, and every
    // artist gets their frame. Server B reaches across to the mount target in zone a.
    edit((scene) =>
      addSecurityGroupRule(scene, 'sg-efs', 'inbound', {
        ports: 'nfs',
        peer: { kind: 'security-group', securityGroupId: 'sg-app' },
      }),
    )
    run = fly(store)
    expect(outcomes(run)).toEqual(Object.fromEntries(ARTISTS.map((id) => [id, 'delivered'])))
    const route = (id: string) =>
      run.kiteRuns
        .find((each) => each.kite.id === id)
        ?.result.trace.find((step) => step.leg === 'backend-request')?.ruleRef
    expect(route('green-1')).toBe('mount target in this zone')
    expect(route('green-3')).toBe('mount target in another zone')
    expect(run.stars).toEqual({ works: true, leastPrivilege: true, wellArchitected: false })
    expect(stepId(store)).toBe('wrap')

    // A mount target in Private subnet B keeps server B's traffic in its own zone. No
    // rule the player added becomes unnecessary: there is nothing to take away again.
    edit((scene) => addMountTarget(scene, 'studio-files', 'private-b'))
    run = fly(store)
    expect(outcomes(run)).toEqual(Object.fromEntries(ARTISTS.map((id) => [id, 'delivered'])))
    expect(route('green-3')).toBe('mount target in this zone')
    expect(run.stars).toEqual({ works: true, leastPrivilege: true, wellArchitected: true })
    expect(store.getState().scene).toEqual(level.referenceSolution)
  })

  it('gives every artist words for after the flight', () => {
    for (const kite of level.population) {
      expect(kite.saysAfter?.delivered).toMatch(/\S/)
      expect(kite.saysAfter?.failed).toMatch(/\S/)
    }
  })

  it('leaves the network ACLs out of it: the private subnets use the default one', () => {
    for (const subnet of level.initialScene.subnets)
      expect(subnet.networkAclId).toBe('nacl-default')
    expect(level.initialScene.networkAcls.map((acl) => acl.id)).toEqual(['nacl-default'])
  })

  it('counts a VPC-wide range on efs-sg against least privilege', () => {
    const scene = structuredClone(level.referenceSolution)
    const group = scene.securityGroups.find((each) => each.id === 'sg-efs')
    if (!group) throw new Error('no efs-sg')
    group.inbound = [{ ports: 'nfs', peer: { kind: 'cidr', cidr: '10.0.0.0/16' } }]
    const run = runLevel(level, scene)
    expect(run.stars.works).toBe(true)
    expect(run.stars.leastPrivilege).toBe(false)
  })
})

describe('Level 10 pieces', () => {
  it('draws the mist in the mid band across both zones, with the servers above it', () => {
    const layout = layoutScene(level.referenceSolution)
    const mist = layout.clouds['studio-files']
    const a = layout.clouds['asset-a']
    const b = layout.clouds['asset-b']
    const diskA = layout.clouds['disk-a']
    if (!mist || !a || !b || !diskA) throw new Error('not laid out')
    expect(mist.y).toBeGreaterThanOrEqual(SKY.mid.top)
    expect(mist.y + mist.height).toBeLessThanOrEqual(SKY.mid.bottom)
    expect(mist.x).toBeLessThan(a.x)
    expect(mist.x + mist.width).toBeGreaterThan(b.x + b.width)
    expect(a.y + a.height).toBeLessThanOrEqual(mist.y)
    expect(diskA.y + diskA.height).toBeLessThanOrEqual(mist.y)
  })
})
