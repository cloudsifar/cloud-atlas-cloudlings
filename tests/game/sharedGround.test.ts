// Level 10, Shared Ground (ADRs 0021-0025): played through the way a player plays it,
// with the game's own edits and flights, step by step. Hatsuyuki Studio's artists share
// files through the studio's web app; in the evening a stranger comes looking.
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
// - An Application Load Balancer can sign visitors in with an Amazon Cognito user pool
//   before forwarding, on an HTTPS listener only (tests/engine/sign-in.test.ts).
//   https://docs.aws.amazon.com/elasticloadbalancing/latest/application/listener-authenticate-users.html

import { describe, expect, it } from 'vitest'
import type { Scene } from '../../src/engine'
import {
  addMountTarget,
  addSecurityGroupRule,
  mountedBy,
  placeFromPalette,
  removeResource,
  removeSecurityGroupRule,
  setCopiesDisk,
  setSharedFolder,
  setSignIn,
  validSubnetsFor,
} from '../../src/game/edits'
import { sharedFolderReachable } from '../../src/engine'
import { layoutScene, SKY } from '../../src/game/layout'
import { createStore, narrationTextFor, type Store } from '../../src/game/store'
import { filesSavedBefore, landedLabel, LEVELS, populationAt, runLevel } from '../../src/levels'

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

    // By the afternoon the artists have moved on to their next jobs, so the morning's
    // flight is out of date. What they saved in the morning is still on the disks.
    expect(stepId(store)).toBe('efs')
    expect(store.getState().lastRunIsCurrent).toBe(false)
    expect(
      level.population.filter((kite) => kite.kind === 'friendly').map((k) => k.changes?.atStep),
    ).toEqual(ARTISTS.map(() => 'efs'))
    // The stranger isn't here yet: they turn up in the evening.
    expect(populationAt(level, store.getState().narrationIndex).map((k) => k.id)).toEqual(ARTISTS)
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
      'Studio app A',
      'Studio app B',
    ])
    // A file system that servers mount cannot be taken away under them.
    expect(removeResource(store.getState().scene, 'studio-files')).toBe(store.getState().scene)

    // The studio's app tier lets nothing out: every NFS connection is refused at the
    // servers' own security group, so no artist gets anything, reads and writes alike.
    // The copies the servers are set to make can't get through either.
    edit((scene) => setCopiesDisk(scene, 'asset-a', true))
    run = fly(store)
    edit((scene) => setCopiesDisk(scene, 'asset-a', false))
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

    // NFS in from the servers' group: the connection opens at both ends. The afternoon's
    // work goes through, but the two artists still waiting for the morning's files find
    // they are only on the servers' own disks.
    edit((scene) =>
      addSecurityGroupRule(scene, 'sg-efs', 'inbound', {
        ports: 'nfs',
        peer: { kind: 'security-group', securityGroupId: 'sg-app' },
      }),
    )
    run = fly(store)
    expect(outcomes(run)).toEqual({
      'green-1': 'delivered', // Aoi uploads key frame 13
      'green-2': 'delivered', // Haruto fetches key frame 13, just uploaded
      'green-3': 'dropped', // Mei: key frame 12 is still only on disk-a
      'green-4': 'delivered', // Ren uploads colour key 4
      'green-5': 'dropped', // Sora: colour key 3 is still only on disk-b
    })
    expect(stop(run, 'green-3')?.explanation).toMatch(
      /still only on "disk-a", "Studio app A"'s own disk: nobody has copied it/,
    )
    expect(stop(run, 'green-5')?.explanation).toMatch(/still only on "disk-b"/)

    // Server A copies its disk across: frame 12 reaches the artist on server B.
    edit((scene) => setCopiesDisk(scene, 'asset-a', true))
    run = fly(store)
    expect(outcomes(run)['green-3']).toBe('delivered')
    expect(outcomes(run)['green-5']).toBe('dropped')
    // And server B: colour key 3 reaches the artist on server A. Every artist is served.
    edit((scene) => setCopiesDisk(scene, 'asset-b', true))
    run = fly(store)
    expect(outcomes(run)).toEqual(Object.fromEntries(ARTISTS.map((id) => [id, 'delivered'])))
    const route = (id: string) =>
      run.kiteRuns
        .find((each) => each.kite.id === id)
        ?.result.trace.find((step) => step.leg === 'backend-request')?.ruleRef
    expect(route('green-1')).toBe('mount target in this zone')
    expect(route('green-3')).toBe('mount target in another zone')
    // Every artist is served, but the winter short isn't safe yet: the level isn't done.
    expect(run.stars.works).toBe(false)
    expect(run.objectives.map((objective) => objective.met)).toEqual([true, false])

    // Evening: a stranger has found the app's address, and the load balancer forwards
    // anyone. Their kite reaches Studio app A: a breach.
    expect(stepId(store)).toBe('leak')
    expect(store.getState().lastRunIsCurrent).toBe(false)
    run = fly(store)
    expect(outcomes(run)['red-1']).toBe('breach')
    expect(served(run, 'red-1')).toEqual({ kind: 'resource', id: 'asset-a' })
    expect(stop(run, 'red-1')?.explanation).toMatch(/nothing on the way asked who they were/)
    const breach = run.kiteRuns.find((each) => each.kite.id === 'red-1')
    expect(breach && landedLabel(breach.kite, breach.result.outcome)).toBe(
      'got into the studio app, weeks before the premiere',
    )
    expect(stepId(store)).toBe('leak')

    // The studio's user pool, and sign-in on the listener: the artists sign in and go
    // through; the stranger has no account and never gets past the sign-in page.
    edit((scene) => placeFromPalette(scene, entry('studio-artists')))
    edit((scene) => setSignIn(scene, 'alb', 'studio-artists'))
    run = fly(store)
    // The stranger is stopped, and so are the artists (ADR 0071): they sign in, but the load
    // balancer's group lets it reach only the servers, so it can't ask Cognito who they are.
    expect(stop(run, 'red-1')?.check).toBe('sign-in')
    for (const id of ARTISTS) {
      expect(outcomes(run)[id]).toBe('blocked')
      expect(stop(run, id)?.check).toBe('security-group')
      expect(stop(run, id)?.at).toEqual({ kind: 'resource', id: 'alb' })
      expect(stop(run, id)?.explanation).toMatch(/alb-sg.*HTTPS 443 to Amazon Cognito.*HTTP 500/)
    }
    expect(stepId(store)).toBe('locked-out')
    expect(run.stars.works).toBe(false)
    // Flying again without a change moves nothing on, and he says where to look.
    fly(store)
    expect(stepId(store)).toBe('locked-out')
    expect(narrationTextFor(store.getState())).toMatch(/^Not yet/)

    // Everything out, anywhere, works, but it's more than the job needs. Least privilege
    // judges outbound rules from this level on (ADR 0024); and efs-sg kept AWS's default
    // outbound rule, which a mount target never uses.
    const letOut = (ports: 'all' | 'https') =>
      edit((scene) =>
        addSecurityGroupRule(scene, 'sg-alb', 'outbound', { ports, peer: { kind: 'anywhere' } }),
      )
    letOut('all')
    run = fly(store)
    const safe = {
      ...Object.fromEntries(ARTISTS.map((id) => [id, 'delivered'])),
      'red-1': 'blocked',
    }
    expect(outcomes(run)).toEqual(safe)
    expect(stepId(store)).toBe('wrap')
    expect(run.stars).toEqual({ works: true, leastPrivilege: false, wellArchitected: false })
    expect(run.findings.map((finding) => finding.message)).toEqual([
      'Security group "alb-sg" allows all traffic out to anywhere (0.0.0.0/0) where one port would do.',
      'Security group "efs-sg" has an outbound rule that no friendly kite needs: All traffic to anywhere (0.0.0.0/0). Security groups are stateful: replies need no outbound rule.',
    ])
    edit((scene) => removeSecurityGroupRule(scene, 'sg-alb', 'outbound', 1))
    letOut('https')
    edit((scene) => removeSecurityGroupRule(scene, 'sg-efs', 'outbound', 0))
    run = fly(store)
    expect(outcomes(run)).toEqual(safe)
    expect(run.stars).toEqual({ works: true, leastPrivilege: true, wellArchitected: false })

    // A mount target in Private subnet B keeps server B's traffic in its own zone. No
    // rule the player added becomes unnecessary: there is nothing to take away again.
    edit((scene) => addMountTarget(scene, 'studio-files', 'private-b'))
    run = fly(store)
    expect(outcomes(run)).toEqual(safe)
    expect(route('green-3')).toBe('mount target in this zone')
    expect(run.stars).toEqual({ works: true, leastPrivilege: true, wellArchitected: true })
    expect(store.getState().scene).toEqual(level.referenceSolution)
  })

  it('doesn’t send a player who saw the outbound rule coming round again', () => {
    const store = createStore({
      ...level,
      narration: level.narration.slice(level.narration.findIndex((step) => step.id === 'leak')),
      initialScene: level.referenceSolution,
    })
    expect(store.getState().level.narration.map((step) => step.id)).toEqual([
      'leak',
      'locked-out',
      'wrap',
    ])
    fly(store)
    // Nobody was ever locked out, so he doesn't say that they were.
    expect(narrationTextFor(store.getState())).toBe(level.narration.at(-1)!.text)
  })

  it('gives every artist words for after the flight, for both jobs', () => {
    const artists = level.population.filter((kite) => kite.kind === 'friendly')
    expect(artists.map((kite) => kite.id)).toEqual([
      'green-1',
      'green-2',
      'green-3',
      'green-4',
      'green-5',
    ])
    for (const kite of artists) {
      expect(kite.saysAfter?.delivered).toMatch(/\S/)
      expect(kite.saysAfter?.failed).toMatch(/\S/)
      expect(kite.changes?.saysAfter?.delivered).toMatch(/\S/)
      expect(kite.changes?.saysAfter?.failed).toMatch(/\S/)
    }
  })

  // The stranger is not an artist and has one job: it arrives at the evening step, after
  // the artists' second jobs have begun, so there is nothing for it to change into.
  it('gives the stranger words for after its one flight, in the evening', () => {
    const strangers = level.population.filter((kite) => kite.kind !== 'friendly')
    expect(strangers.map((kite) => kite.id)).toEqual(['red-1'])
    const stranger = strangers[0]
    expect(stranger?.appearsAt).toBe('leak')
    expect(stranger?.saysAfter?.delivered).toMatch(/\S/)
    expect(stranger?.saysAfter?.failed).toMatch(/\S/)
    expect(stranger?.changes).toBeUndefined()
  })

  it('labels each trace by how the flight went', () => {
    // Simon: once the artist waiting for frame 12 has it, its trace should say so.
    const end = level.narration.length
    const run = runLevel(level, level.referenceSolution, end)
    const labels = Object.fromEntries(
      run.kiteRuns.map((each) => [each.kite.id, landedLabel(each.kite, each.result.outcome)]),
    )
    expect(labels['green-3']).toBe('has key frame 12 at last, for the in-betweens')
    expect(labels['green-5']).toBe('has colour key 3 at last, for the backgrounds')
    expect(labels['green-1']).toBe('uploaded key frame 13')
    expect(labels['red-1']).toBe('stopped at the sign-in page')
    // And while it is still waiting, it says so.
    const waiting = runLevel(level, setCopiesDisk(level.referenceSolution, 'asset-a', false), end)
    const third = waiting.kiteRuns.find((each) => each.kite.id === 'green-3')
    expect(third && landedLabel(third.kite, third.result.outcome)).toBe(
      'still needs key frame 12 for the in-betweens',
    )
  })

  it('lists what the level teaches, and not a zone outage it never has', () => {
    expect(level.factCards).toContain('concept-moving-to-shared-storage')
    expect(level.factCards).toContain('concept-security-group-chaining')
    expect(level.factCards).not.toContain('concept-static-stability')
    expect(level.events).toEqual([])
  })

  it('remembers the morning: from step 3, what the morning saved is on the disks', () => {
    const efs = level.narration.findIndex((step) => step.id === 'efs')
    expect([...filesSavedBefore(level, efs - 1)]).toEqual([])
    const saved = filesSavedBefore(level, efs)
    expect(Object.fromEntries([...saved].map(([store, names]) => [store, [...names]]))).toEqual({
      'disk-a': ['key frame 12'],
      'disk-b': ['colour key 3'],
    })
    // The afternoon's jobs: two artists still wait for the morning's files.
    expect(populationAt(level, efs).map((kite) => kite.file)).toEqual([
      { action: 'write', name: 'key frame 13' },
      { action: 'read', name: 'key frame 13' },
      { action: 'read', name: 'key frame 12' },
      { action: 'write', name: 'colour key 4' },
      { action: 'read', name: 'colour key 3' },
    ])
  })

  it('copies a disk only over a working NFS connection, and afresh for each flight', () => {
    const scene = structuredClone(level.referenceSolution)
    const server = (id: string) => {
      const found = scene.resources.find((each) => each.id === id)
      if (found?.kind !== 'ec2-instance') throw new Error(`no ${id}`)
      return found
    }
    expect(sharedFolderReachable(scene, server('asset-a'))).toBe(true)
    // Without efs-sg's inbound rule, the copy can't reach the file system.
    const closed = structuredClone(scene)
    const group = closed.securityGroups.find((each) => each.id === 'sg-efs')
    if (group) group.inbound = []
    const closedServer = closed.resources.find((each) => each.id === 'asset-a')
    expect(
      closedServer?.kind === 'ec2-instance' && sharedFolderReachable(closed, closedServer),
    ).toBe(false)
    // Untick server A's copy, and frame 12 is no longer in the shared folder.
    const run = runLevel(level, setCopiesDisk(scene, 'asset-a', false))
    expect(run.kiteRuns.find((each) => each.kite.id === 'green-3')?.result.outcome).toBe('dropped')
    // A server back on its own disk has nothing to copy.
    const back = setSharedFolder(scene, 'asset-a', null)
    const backServer = back.resources.find((each) => each.id === 'asset-a')
    expect(backServer?.kind === 'ec2-instance' && backServer.copiesDiskToSharedFolder).toBe(
      undefined,
    )
  })

  it('leaves the network ACLs out of it: the private subnets use the default one', () => {
    for (const subnet of level.initialScene.subnets)
      expect(subnet.networkAclId).toBe('nacl-default')
    expect(level.initialScene.networkAcls.map((acl) => acl.id)).toEqual(['nacl-default'])
  })

  it('judges the servers’ outbound rule too: one port, to the mount target’s group', () => {
    const withOutbound = (rule: Scene['securityGroups'][number]['outbound'][number]) => {
      const scene = structuredClone(level.referenceSolution)
      const group = scene.securityGroups.find((each) => each.id === 'sg-app')
      if (group) group.outbound = [rule]
      return runLevel(level, scene)
    }
    const allOut = withOutbound({ ports: 'all', peer: { kind: 'anywhere' } })
    expect(allOut.stars.works).toBe(true)
    expect(allOut.findings.map((f) => f.message)).toEqual([
      'Security group "ec2-app-sg" allows all traffic out to anywhere (0.0.0.0/0) where one port would do.',
    ])
    const range = withOutbound({ ports: 'nfs', peer: { kind: 'cidr', cidr: '10.0.0.0/16' } })
    expect(range.stars.works).toBe(true)
    expect(range.findings.map((f) => f.subjectId)).toEqual(['sg-app'])
    expect(runLevel(level, level.referenceSolution).findings).toEqual([])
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
