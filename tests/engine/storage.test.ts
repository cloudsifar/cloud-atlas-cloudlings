// The application's shared folder: on each instance's own EBS volume, or on one EFS file
// system that every instance mounts (docs/ENGINE.md, section 19; ADR 0021).
//
// AWS documentation this file is based on:
// - An EBS volume is created in one Availability Zone and can be attached only to
//   instances in that zone; without Multi-Attach, to one instance at a time.
//   https://docs.aws.amazon.com/ebs/latest/userguide/ebs-attaching-volume.html
//   https://docs.aws.amazon.com/ebs/latest/userguide/EBSFeatures.html
// - An EFS file system is Regional: instances in every zone can mount it at once, each
//   through a mount target, at most one per zone. The file system's DNS name resolves to
//   the mount target in the instance's own zone; mounting through another zone's works,
//   but costs cross-zone data transfer, and the folder then fails with that zone.
//   https://docs.aws.amazon.com/efs/latest/ug/how-it-works.html
//   https://docs.aws.amazon.com/efs/latest/ug/manage-fs-access-create-delete-mount-targets.html
// - The instance's security group must allow NFS (TCP 2049) out to the mount target,
//   and the mount target's security group must allow it in from the instance; network
//   ACLs apply to traffic from outside the mount target's subnet, both ways: "the client
//   must be able to make a TCP connection to NFS port 2049 of a mount target and
//   receive return traffic". So a connection whose replies are turned away never opens,
//   and nothing is written.
//   https://docs.aws.amazon.com/efs/latest/ug/network-access.html
// - Network ACL rules are evaluated when traffic enters and leaves a subnet, not as it
//   is routed within one.
//   https://docs.aws.amazon.com/vpc/latest/userguide/vpc-network-acls.html

import { describe, expect, it } from 'vitest'
import {
  coinsFor,
  evaluateFlow,
  evaluatePredicate,
  failingStep,
  validateScene,
  type EbsVolume,
  type EfsFileSystem,
  type FileLedger,
  type Flow,
  type FlowResult,
  type NetworkAcl,
  type Predicate,
  type Scene,
} from '../../src/engine'
import { byId, sceneWith, webRequest } from './fixtures'

const FILE = 'storyboard frame 12'

function volumes(scene: Scene): void {
  const disks: EbsVolume[] = [
    { kind: 'ebs-volume', id: 'disk-a', name: 'disk-a', instanceId: 'app-a' },
    { kind: 'ebs-volume', id: 'disk-b', name: 'disk-b', instanceId: 'app-b' },
  ]
  scene.resources.push(...disks)
}

/** An EFS file system with mount targets in the given subnets, wearing efs-sg. */
function fileSystem(scene: Scene, subnetIds: string[], allowNfs = true): void {
  const efs: EfsFileSystem = {
    kind: 'efs-file-system',
    id: 'studio-files',
    name: 'studio-files',
    mountTargets: subnetIds.map((subnetId) => ({ subnetId, securityGroupIds: ['sg-efs'] })),
  }
  scene.resources.push(efs)
  scene.securityGroups.push({
    id: 'sg-efs',
    name: 'efs-sg',
    inbound: allowNfs
      ? [{ ports: 'nfs', peer: { kind: 'security-group', securityGroupId: 'sg-app' } }]
      : [],
    outbound: [],
  })
  for (const id of ['app-a', 'app-b']) {
    const instance = byId(scene.resources, id)
    if (instance.kind === 'ec2-instance') instance.sharedFolderId = 'studio-files'
  }
}

/** A locked-down app tier: HTTP in from the VPC, replies out to it, nothing else. */
function appAcl(scene: Scene): void {
  const acl: NetworkAcl = {
    id: 'app-acl',
    name: 'app-acl',
    inbound: [
      { number: 100, action: 'allow', ports: 'http', peer: { kind: 'cidr', cidr: '10.0.0.0/16' } },
    ],
    outbound: [
      {
        number: 100,
        action: 'allow',
        ports: 'ephemeral',
        peer: { kind: 'cidr', cidr: '10.0.0.0/16' },
      },
    ],
  }
  scene.networkAcls.push(acl)
  for (const subnet of scene.subnets) if (subnet.band === 'mid') subnet.networkAclId = acl.id
}

const save = (sequence: number): Flow =>
  webRequest({ id: `save-${sequence}`, sequence, file: { action: 'write', name: FILE } })
const fetch = (sequence: number): Flow =>
  webRequest({ id: `fetch-${sequence}`, sequence, file: { action: 'read', name: FILE } })

/** Flies the flows in order through one ledger, as a run does. */
function fly(scene: Scene, flows: Flow[]): FlowResult[] {
  const files: FileLedger = new Map()
  return flows.map((flow) => evaluateFlow(scene, flow, files))
}

/** Which instance served a flow: the first instance its trace reaches. */
const servedBy = (result: FlowResult) => {
  const at = result.trace.find(
    (step) => step.at.kind === 'resource' && ['app-a', 'app-b'].includes(step.at.id),
  )?.at
  return at?.kind === 'resource' ? at.id : undefined
}

describe('a shared folder on each instance’s own EBS volume', () => {
  // Turns 0 and 1 go to Web server A, turns 2 and 3 to Web server B (two nodes, two targets).
  it('finds a file only on the server that saved it', () => {
    const [saved, sameServer, otherServer] = fly(sceneWith(volumes), [save(0), fetch(1), fetch(2)])
    expect(servedBy(saved!)).toContain('app-a')
    expect(saved?.outcome).toBe('delivered')
    expect(sameServer?.outcome).toBe('delivered')
    expect(servedBy(otherServer!)).toContain('app-b')
    expect(otherServer?.outcome).toBe('dropped')
    const failed = failingStep(otherServer!)
    expect(failed?.at).toEqual({ kind: 'resource', id: 'disk-b' })
    expect(failed?.explanation).toContain('disk-a')
  })

  it('fails when the server has no disk and mounts nothing', () => {
    const [result] = fly(
      sceneWith(() => {}),
      [save(0)],
    )
    expect(failingStep(result!)?.check).toBe('delivery')
  })
})

describe('a shared folder on one EFS file system', () => {
  it('gives every server the same files, with mount targets in both zones', () => {
    const scene = sceneWith((draft) => {
      volumes(draft)
      fileSystem(draft, ['private-a', 'private-b'])
    })
    const results = fly(scene, [save(0), fetch(1), fetch(2), fetch(3)])
    expect(results.map((result) => result.outcome)).toEqual([
      'delivered',
      'delivered',
      'delivered',
      'delivered',
    ])
    // Each server uses the mount target in its own subnet: no network ACL is crossed.
    for (const result of results) {
      const storage = result.trace.filter((step) => step.leg === 'backend-request')
      expect(storage.some((step) => step.check === 'nacl')).toBe(false)
      expect(storage[0]?.ruleRef).toBe('mount target in this zone')
    }
  })

  it('reaches another zone’s mount target when its own zone has none', () => {
    const scene = sceneWith((draft) => fileSystem(draft, ['private-a']))
    const [, fromB] = fly(scene, [save(0), fetch(2)])
    expect(fromB?.outcome).toBe('delivered')
    expect(fromB?.trace.find((step) => step.leg === 'backend-request')?.ruleRef).toBe(
      'mount target in another zone',
    )
  })

  it('then crosses network ACLs, which a locked-down app tier blocks for NFS', () => {
    const scene = sceneWith((draft) => {
      fileSystem(draft, ['private-a'])
      appAcl(draft)
    })
    const [fromA, fromB] = fly(scene, [save(0), save(2)])
    expect(fromA?.outcome).toBe('delivered') // same subnet: no network ACL
    // NFS 2049 lies inside the ephemeral range, so app-acl lets it out of Private subnet
    // B; it is the mount target's subnet that turns it away on the way in.
    const failed = failingStep(fromB!)
    expect(failed?.check).toBe('nacl')
    expect(failed?.at).toEqual({ kind: 'subnet', id: 'private-a' })
    // A mount target in zone b keeps the traffic in its subnet.
    const both = sceneWith((draft) => {
      fileSystem(draft, ['private-a', 'private-b'])
      appAcl(draft)
    })
    expect(fly(both, [save(0), save(2)]).map((result) => result.outcome)).toEqual([
      'delivered',
      'delivered',
    ])
  })

  it('saves nothing when the mount target’s replies cannot get back', () => {
    // NFS let in to Private subnet A, but not the replies back in to Private subnet B.
    const scene = sceneWith((draft) => {
      fileSystem(draft, ['private-a'])
      appAcl(draft)
      draft.networkAcls
        .find((acl) => acl.id === 'app-acl')
        ?.inbound.push({
          number: 110,
          action: 'allow',
          ports: 'nfs',
          peer: { kind: 'cidr', cidr: '10.0.0.0/16' },
        })
    })
    // Turn 2 saves through Web server B; turn 4 fetches through Web server A.
    const [saved, fetched] = fly(scene, [save(2), fetch(4)])
    expect(saved?.outcome).toBe('blocked')
    const failed = failingStep(saved!)
    expect(failed?.check).toBe('nacl')
    expect(failed?.at).toEqual({ kind: 'subnet', id: 'private-b' })
    expect(failed?.explanation).toContain('the connection never opens')
    // The write never happened, so there is nothing for Web server A to find.
    const atStore = (step: { at: { kind: string; id?: string } }) =>
      step.at.kind === 'resource' && step.at.id === 'studio-files'
    expect(saved?.trace.some((step) => atStore(step) && step.check === 'delivery')).toBe(false)
    expect(servedBy(fetched!)).toBe('app-a')
    expect(fetched?.outcome).toBe('dropped')
    expect(failingStep(fetched!)?.explanation).toContain('nobody has managed to save it')
  })

  it('needs the mount target’s security group to let NFS in from the servers', () => {
    const scene = sceneWith((draft) => fileSystem(draft, ['private-a', 'private-b'], false))
    const failed = failingStep(fly(scene, [save(0)])[0]!)
    expect(failed?.check).toBe('security-group')
    expect(failed?.at).toEqual({ kind: 'resource', id: 'studio-files' })
  })

  it('needs the servers’ own security group to let NFS out', () => {
    const scene = sceneWith((draft) => {
      fileSystem(draft, ['private-a', 'private-b'])
      byId(draft.securityGroups, 'sg-app').outbound = [
        { ports: 'mysql', peer: { kind: 'anywhere' } },
      ]
    })
    const failed = failingStep(fly(scene, [save(0)])[0]!)
    expect(failed?.check).toBe('security-group')
    expect(failed?.at).toEqual({ kind: 'resource', id: 'app-a' })
  })

  it('has nothing to connect to without a mount target', () => {
    const scene = sceneWith((draft) => fileSystem(draft, []))
    expect(failingStep(fly(scene, [save(0)])[0]!)?.check).toBe('route')
  })

  it('finds nothing saved before the folder moved: the old disk is another place', () => {
    const scene = sceneWith((draft) => {
      volumes(draft)
      fileSystem(draft, ['private-a', 'private-b'])
      const b = byId(draft.resources, 'app-b')
      if (b.kind === 'ec2-instance') delete b.sharedFolderId
    })
    // Saved on disk-b by Web server B, fetched from the file system by Web server A.
    const [, fetched] = fly(scene, [save(2), fetch(0)])
    expect(fetched?.outcome).toBe('dropped')
    expect(failingStep(fetched!)?.explanation).toContain('disk-b')
  })
})

describe('Level 10 predicates, cost and validation', () => {
  it('mount-targets-in-every-az holds only with a mount target in each zone', () => {
    const predicate = { kind: 'mount-targets-in-every-az', fileSystemId: 'studio-files' } as const
    expect(
      evaluatePredicate(
        sceneWith((s) => fileSystem(s, ['private-a'])),
        [],
        predicate,
      ),
    ).toBe(false)
    expect(
      evaluatePredicate(
        sceneWith((s) => fileSystem(s, ['private-a', 'private-b'])),
        [],
        predicate,
      ),
    ).toBe(true)
  })

  it('instances-mount holds when every server named keeps its folder there', () => {
    const predicate: Predicate = {
      kind: 'instances-mount',
      fileSystemId: 'studio-files',
      instanceIds: ['app-a', 'app-b'],
    }
    expect(evaluatePredicate(sceneWith(volumes), [], predicate)).toBe(false)
    expect(
      evaluatePredicate(
        sceneWith((s) => fileSystem(s, ['private-a'])),
        [],
        predicate,
      ),
    ).toBe(true)
  })

  it('charges for volumes and the file system, not for mount targets', () => {
    expect(coinsFor({ kind: 'ebs-volume', id: 'v', name: 'v', instanceId: 'app-a' })).toBe(1)
    const efs: EfsFileSystem = { kind: 'efs-file-system', id: 'f', name: 'f', mountTargets: [] }
    expect(coinsFor(efs)).toBe(2)
    expect(
      coinsFor({ ...efs, mountTargets: [{ subnetId: 'private-a', securityGroupIds: [] }] }),
    ).toBe(2)
  })

  it('allows one mount target per zone, and only real instances and file systems', () => {
    const twoInOneZone = sceneWith((draft) => {
      fileSystem(draft, ['private-a'])
      const efs = byId(draft.resources, 'studio-files')
      if (efs.kind === 'efs-file-system')
        efs.mountTargets.push({ subnetId: 'private-a', securityGroupIds: ['sg-efs'] })
    })
    expect(validateScene(twoInOneZone).length).toBeGreaterThan(0)
    const orphanDisk = sceneWith((draft) => {
      draft.resources.push({ kind: 'ebs-volume', id: 'v', name: 'v', instanceId: 'nobody' })
    })
    expect(validateScene(orphanDisk).length).toBeGreaterThan(0)
    const missingFolder = sceneWith((draft) => {
      const a = byId(draft.resources, 'app-a')
      if (a.kind === 'ec2-instance') a.sharedFolderId = 'nothing'
    })
    expect(validateScene(missingFolder).length).toBeGreaterThan(0)
  })
})
