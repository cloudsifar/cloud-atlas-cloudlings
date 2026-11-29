// Level 10, Shared Ground (ADR 0021): played through the way a player plays it, with the
// game's own edits and flights, step by step.
//
// AWS behaviour behind the steps (tests/engine/storage.test.ts has the rules):
// - An EBS volume is in one Availability Zone and is attached to one instance there, so
//   servers behind a load balancer do not see each other's files.
//   https://docs.aws.amazon.com/ebs/latest/userguide/ebs-attaching-volume.html
// - EFS is mounted by instances in every zone at once, through a mount target per zone,
//   over NFS (TCP 2049) that the mount target's security groups must allow in.
//   https://docs.aws.amazon.com/efs/latest/ug/how-it-works.html
//   https://docs.aws.amazon.com/efs/latest/ug/network-access.html
// - Network ACLs are stateless and only check traffic entering or leaving a subnet.
//   https://docs.aws.amazon.com/vpc/latest/userguide/vpc-network-acls.html

import { describe, expect, it } from 'vitest'
import type { Scene } from '../../src/engine'
import {
  addMountTarget,
  addNetworkAclRule,
  addSecurityGroupRule,
  mountedBy,
  placeFromPalette,
  removeNetworkAclRule,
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

    // efs-sg arrives with no inbound rules: every connection to the mount target is refused.
    run = fly(store)
    for (const id of ARTISTS) expect(outcomes(run)[id]).not.toBe('delivered')
    expect(stop(run, 'green-1')?.check).toBe('security-group')
    expect(stop(run, 'green-1')?.at).toEqual({ kind: 'resource', id: 'studio-files' })
    expect(stepId(store)).toBe('investigate')

    // The player reads the trace and works the rest out: NFS from the servers' group.
    edit((scene) =>
      addSecurityGroupRule(scene, 'sg-efs', 'inbound', {
        ports: 'nfs',
        peer: { kind: 'security-group', securityGroupId: 'sg-app' },
      }),
    )
    run = fly(store)
    // Server A shares a subnet with the mount target. Server B crosses into Private
    // subnet A, and app-acl lets nothing but web requests in.
    expect(outcomes(run)['green-1']).toBe('delivered')
    expect(outcomes(run)['green-2']).toBe('delivered')
    expect(outcomes(run)['green-3']).toBe('blocked')
    expect(stop(run, 'green-3')?.check).toBe('nacl')
    expect(stop(run, 'green-3')?.at).toEqual({ kind: 'subnet', id: 'private-a' })
    expect(run.stars.works).toBe(false)
    expect(stepId(store)).toBe('investigate')

    // A mount target in Private subnet B keeps server B's traffic in its own zone.
    edit((scene) => addMountTarget(scene, 'studio-files', 'private-b'))
    run = fly(store)
    expect(outcomes(run)).toEqual(Object.fromEntries(ARTISTS.map((id) => [id, 'delivered'])))
    expect(run.stars).toEqual({ works: true, leastPrivilege: true, wellArchitected: true })
    expect(stepId(store)).toBe('wrap')
    expect(store.getState().scene).toEqual(level.referenceSolution)
  })

  it('earns two stars, not three, for opening app-acl instead of adding a mount target', () => {
    const store = createStore({ ...level, narration: [] })
    const edit = (change: (scene: Scene) => Scene) => store.applyEdit(change)
    edit((scene) => placeFromPalette(scene, entry('studio-files'), 'private-a'))
    edit((scene) => setSharedFolder(scene, 'asset-a', 'studio-files'))
    edit((scene) => setSharedFolder(scene, 'asset-b', 'studio-files'))
    edit((scene) =>
      addSecurityGroupRule(scene, 'sg-efs', 'inbound', {
        ports: 'nfs',
        peer: { kind: 'security-group', securityGroupId: 'sg-app' },
      }),
    )
    // NFS in to Private subnet A. 2049 is inside the ephemeral range, so app-acl's
    // existing outbound rule already lets it leave Private subnet B.
    const vpc = { kind: 'cidr' as const, cidr: '10.0.0.0/16' }
    edit((scene) =>
      addNetworkAclRule(scene, 'app-acl', 'inbound', {
        number: 110,
        action: 'allow',
        ports: 'nfs',
        peer: vpc,
      }),
    )
    let run = fly(store)
    // Stateless: the reply comes back to server B on its ephemeral port, and is refused.
    expect(outcomes(run)['green-3']).toBe('blocked')
    expect(stop(run, 'green-3')?.at).toEqual({ kind: 'subnet', id: 'private-b' })
    edit((scene) =>
      addNetworkAclRule(scene, 'app-acl', 'inbound', {
        number: 120,
        action: 'allow',
        ports: 'ephemeral',
        peer: vpc,
      }),
    )
    run = fly(store)
    expect(outcomes(run)).toEqual(Object.fromEntries(ARTISTS.map((id) => [id, 'delivered'])))
    expect(run.stars).toEqual({ works: true, leastPrivilege: true, wellArchitected: false })

    // Adding the mount target afterwards leaves the two rules with nothing relying on them.
    edit((scene) => addMountTarget(scene, 'studio-files', 'private-b'))
    run = fly(store)
    expect(run.stars).toEqual({ works: true, leastPrivilege: false, wellArchitected: true })
    edit((scene) => removeNetworkAclRule(scene, 'app-acl', 'inbound', 110))
    edit((scene) => removeNetworkAclRule(scene, 'app-acl', 'inbound', 120))
    run = fly(store)
    expect(run.stars).toEqual({ works: true, leastPrivilege: true, wellArchitected: true })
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
