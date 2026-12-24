// Edits: every change the player can make to a scene, as a pure function.
//
// Each function takes a scene and returns a new one; the input is never touched.
// That is what makes undo trivial (keep the old scenes) and keeps the engine's
// inputs trustworthy. The UI never changes a scene any other way.

import type {
  BucketEncryption,
  Ec2Instance,
  LoadBalancer,
  NetworkAclRule,
  PolicyStatement,
  Resource,
  ResourceKind,
  Route,
  RouteDestination,
  Scene,
  SecurityGroupRule,
  Subnet,
  AutoScalingGroup,
  WafRule,
} from '../engine'
import { NETWORK_ACL_RULE_QUOTA, resourcesOfKind, securityGroupIdsOf } from '../engine'
import type { PaletteEntry } from '../levels'

function edit(scene: Scene, change: (draft: Scene) => void): Scene {
  const draft = structuredClone(scene)
  change(draft)
  return draft
}

function changeResource<K extends ResourceKind>(
  scene: Scene,
  kind: K,
  id: string,
  change: (resource: Extract<Resource, { kind: K }>) => void,
): Scene {
  return edit(scene, (draft) => {
    const resource = draft.resources.find((candidate) => candidate.id === id)
    if (resource?.kind === kind) change(resource as Extract<Resource, { kind: K }>)
  })
}

/**
 * The subnets a resource may sit in. Empty for resources that are not in a subnet. An
 * instance with a public address (a bastion host) goes in a public subnet, in the low
 * band; every other instance in a private one.
 */
export function validSubnetsFor(scene: Scene, of: ResourceKind | Resource): Subnet[] {
  const kind = typeof of === 'string' ? of : of.kind
  const publicInstance = typeof of !== 'string' && of.kind === 'ec2-instance' && of.publicAddress
  if (kind === 'nat-gateway' || publicInstance)
    return scene.subnets.filter((subnet) => subnet.band === 'low')
  // An EFS file system dropped in a private subnet gets its first mount target there.
  if (kind === 'ec2-instance' || kind === 'efs-file-system')
    return scene.subnets.filter((subnet) => subnet.band === 'mid')
  return []
}

/** Adds a cloud from the palette. `subnetId` is needed only for subnet-bound kinds. */
export function placeFromPalette(scene: Scene, entry: PaletteEntry, subnetId?: string): Scene {
  return edit(scene, (draft) => {
    const resource = structuredClone(entry.resource)
    if (resource.kind === 'load-balancer') {
      // A load balancer takes one subnet per Availability Zone: every low-band subnet.
      resource.subnetIds = draft.subnets
        .filter((subnet) => subnet.band === 'low')
        .map((subnet) => subnet.id)
      // A web ACL already hanging there with nothing to protect is associated with it, as
      // when the web ACL goes in second: the two look the same in either order, so they
      // must be the same (Simon, stuck on Level 12's step 14, 24 December 2026).
      const waiting = draft.resources.find(
        (each) => each.kind === 'waf-web-acl' && each.loadBalancerId === null,
      )
      if (waiting?.kind === 'waf-web-acl') waiting.loadBalancerId = resource.id
    }
    if (resource.kind === 'nat-gateway' || resource.kind === 'ec2-instance') {
      resource.subnetId = subnetId ?? validSubnetsFor(draft, resource)[0]?.id ?? ''
    }
    if (resource.kind === 'efs-file-system' && resource.mountTargets.length === 0) {
      // Its first mount target goes where it was dropped, wearing the tray's group.
      const where = subnetId ?? validSubnetsFor(draft, resource)[0]?.id
      const groupIds = (entry.securityGroups ?? []).map((group) => group.id)
      if (where) resource.mountTargets = [{ subnetId: where, securityGroupIds: groupIds }]
    }
    if (resource.kind === 'waf-web-acl') {
      // Dropped in the low band, a web ACL is associated with the load balancer there.
      resource.loadBalancerId =
        draft.resources.find((candidate) => candidate.kind === 'load-balancer')?.id ?? null
    }
    draft.resources.push(resource)
    for (const group of entry.securityGroups ?? []) {
      if (!draft.securityGroups.some((existing) => existing.id === group.id)) {
        draft.securityGroups.push(structuredClone(group))
      }
    }
  })
}

/**
 * Adds a mount target in a subnet, wearing the same security groups as the file system's
 * other mount targets. Refused (no change) where a zone already has one: EFS allows one
 * mount target per Availability Zone.
 */
export function addMountTarget(scene: Scene, fileSystemId: string, subnetId: string): Scene {
  return edit(scene, (draft) => {
    const fileSystem = draft.resources.find((each) => each.id === fileSystemId)
    const subnet = draft.subnets.find((each) => each.id === subnetId)
    if (fileSystem?.kind !== 'efs-file-system' || !subnet) return
    const zoneTaken = fileSystem.mountTargets.some(
      (target) =>
        draft.subnets.find((each) => each.id === target.subnetId)?.availabilityZone ===
        subnet.availabilityZone,
    )
    if (zoneTaken) return
    const groupIds = fileSystem.mountTargets[0]?.securityGroupIds ?? []
    fileSystem.mountTargets.push({ subnetId, securityGroupIds: [...groupIds] })
  })
}

export function removeMountTarget(scene: Scene, fileSystemId: string, subnetId: string): Scene {
  return edit(scene, (draft) => {
    const fileSystem = draft.resources.find((each) => each.id === fileSystemId)
    if (fileSystem?.kind !== 'efs-file-system') return
    fileSystem.mountTargets = fileSystem.mountTargets.filter(
      (target) => target.subnetId !== subnetId,
    )
  })
}

/**
 * Where an instance's application keeps its shared folder: an EFS file system it mounts,
 * or (null) its own EBS volume.
 */
export function setSharedFolder(
  scene: Scene,
  instanceId: string,
  fileSystemId: string | null,
): Scene {
  return edit(scene, (draft) => {
    const instance = draft.resources.find((each) => each.id === instanceId)
    if (instance?.kind !== 'ec2-instance') return
    if (fileSystemId === null) {
      // Back on its own disk, there is nothing to copy anywhere.
      delete instance.sharedFolderId
      delete instance.copiesDiskToSharedFolder
    } else instance.sharedFolderId = fileSystemId
  })
}

/**
 * Level 10: whether a server copies the files on its own EBS volume into the file system
 * it mounts before the artists arrive. Only a server that mounts a file system can.
 */
export function setCopiesDisk(scene: Scene, instanceId: string, copies: boolean): Scene {
  return edit(scene, (draft) => {
    const instance = draft.resources.find((each) => each.id === instanceId)
    if (instance?.kind !== 'ec2-instance' || instance.sharedFolderId === undefined) return
    if (copies) instance.copiesDiskToSharedFolder = true
    else delete instance.copiesDiskToSharedFolder
  })
}

/** An EC2 instance's size: its room for kites, and its cost, follow (Level 4). */
export function setInstanceSize(
  scene: Scene,
  instanceId: string,
  size: Ec2Instance['size'],
): Scene {
  return changeResource(scene, 'ec2-instance', instanceId, (instance) => {
    instance.size = size
  })
}

export function moveToSubnet(scene: Scene, resourceId: string, subnetId: string): Scene {
  return edit(scene, (draft) => {
    const resource = draft.resources.find((candidate) => candidate.id === resourceId)
    if (resource?.kind === 'nat-gateway' || resource?.kind === 'ec2-instance')
      resource.subnetId = subnetId
  })
}

/** Removes a cloud and everything that only made sense while it existed. */
/** The instances whose shared folder is on this EFS file system. */
export function mountedBy(scene: Scene, fileSystemId: string): string[] {
  return scene.resources
    .filter(
      (resource) => resource.kind === 'ec2-instance' && resource.sharedFolderId === fileSystemId,
    )
    .map((resource) => resource.name)
}

export function removeResource(scene: Scene, id: string): Scene {
  // A key that still encrypts something stays: AWS only schedules a key's deletion
  // (7 to 30 days), and data under a deleted key can never be read again.
  if (keyUsers(scene, id).length > 0) return scene
  // A file system still mounted stays: unmount it from each server first.
  if (mountedBy(scene, id).length > 0) return scene
  return edit(scene, (draft) => {
    const removed = draft.resources.find((resource) => resource.id === id)
    if (!removed) return
    draft.resources = draft.resources.filter((resource) => resource.id !== id)

    for (const resource of draft.resources) {
      if (resource.kind === 'load-balancer') {
        resource.targetIds = resource.targetIds.filter((target) => target !== id)
        // Without its user pool, the listener has nobody to sign in with: it forwards again.
        if (resource.signInUserPoolId === id) delete resource.signInUserPoolId
      }
      if (resource.kind === 'ec2-instance' && resource.roleId === id) resource.roleId = null
      if (resource.kind === 'waf-web-acl' && resource.loadBalancerId === id)
        resource.loadBalancerId = null
      if (resource.kind === 'iam-role') {
        resource.statements = resource.statements.filter((statement) => statement.resource !== id)
      }
      // The pipeline's connections to a removed cloud go with it (Level 11).
      // A queue whose dead-letter queue is removed loses its redrive policy.
      if (resource.kind === 'sqs-queue' && resource.redrive?.deadLetterQueueId === id)
        delete resource.redrive
      if (resource.kind === 's3-bucket' && resource.notifications) {
        resource.notifications = resource.notifications.filter(
          (notification) => notification.destinationId !== id,
        )
        if (resource.notifications.length === 0) delete resource.notifications
      }
      if (resource.kind === 'sns-topic')
        resource.subscriptionIds = resource.subscriptionIds.filter((each) => each !== id)
      if (resource.kind === 'lambda-function') {
        if (resource.roleId === id) resource.roleId = null
        if (resource.triggerQueueId === id) delete resource.triggerQueueId
        if (resource.tableId === id) delete resource.tableId
        if (resource.outputBucketId === id) delete resource.outputBucketId
      }
      if (resource.kind === 'cloudwatch-alarm') {
        if (resource.queueId === id) resource.queueId = null
        if (resource.topicId === id) resource.topicId = null
      }
    }
    for (const table of draft.routeTables) {
      table.routes = table.routes.filter(
        (route) =>
          !(removed.kind === 'internet-gateway' && route.target.kind === 'internet-gateway') &&
          !(route.target.kind === 'nat-gateway' && route.target.natGatewayId === id),
      )
    }
    // Security groups that nothing wears and no rule mentions go with their cloud.
    {
      for (const groupId of securityGroupIdsOf(removed)) {
        const worn = draft.resources.some((resource) =>
          securityGroupIdsOf(resource).includes(groupId),
        )
        const mentioned = draft.securityGroups.some((group) =>
          [...group.inbound, ...group.outbound].some(
            (rule) => rule.peer.kind === 'security-group' && rule.peer.securityGroupId === groupId,
          ),
        )
        if (!worn && !mentioned) {
          draft.securityGroups = draft.securityGroups.filter((group) => group.id !== groupId)
        }
      }
    }
  })
}

/** Adds a route, replacing any existing route for the same destination. */
export function setRoute(scene: Scene, routeTableId: string, route: Route): Scene {
  return edit(scene, (draft) => {
    const table = draft.routeTables.find((candidate) => candidate.id === routeTableId)
    if (!table) return
    table.routes = [
      ...table.routes.filter((existing) => existing.destination !== route.destination),
      route,
    ]
  })
}

export function removeRoute(
  scene: Scene,
  routeTableId: string,
  destination: RouteDestination,
): Scene {
  return edit(scene, (draft) => {
    const table = draft.routeTables.find((candidate) => candidate.id === routeTableId)
    if (table) table.routes = table.routes.filter((route) => route.destination !== destination)
  })
}

export function addSecurityGroupRule(
  scene: Scene,
  groupId: string,
  direction: 'inbound' | 'outbound',
  rule: SecurityGroupRule,
): Scene {
  return edit(scene, (draft) => {
    const rules = draft.securityGroups.find((group) => group.id === groupId)?.[direction]
    const duplicate = rules?.some((existing) => JSON.stringify(existing) === JSON.stringify(rule))
    if (rules && !duplicate) rules.push(rule)
  })
}

export function removeSecurityGroupRule(
  scene: Scene,
  groupId: string,
  direction: 'inbound' | 'outbound',
  index: number,
): Scene {
  return edit(scene, (draft) => {
    const [removed] =
      draft.securityGroups.find((group) => group.id === groupId)?.[direction].splice(index, 1) ?? []
    // A group this rule named, that nothing wears and no other rule names, has nothing
    // left to do: it goes, as it would have with its cloud (removeResource). Otherwise a
    // removed bastion host's group would linger with no card to open it by (Level 9).
    if (removed?.peer.kind !== 'security-group') return
    const named = removed.peer.securityGroupId
    const worn = draft.resources.some((resource) => securityGroupIdsOf(resource).includes(named))
    const mentioned = draft.securityGroups.some((group) =>
      [...group.inbound, ...group.outbound].some(
        (rule) => rule.peer.kind === 'security-group' && rule.peer.securityGroupId === named,
      ),
    )
    if (!worn && !mentioned)
      draft.securityGroups = draft.securityGroups.filter((group) => group.id !== named)
  })
}

export function setListener(
  scene: Scene,
  loadBalancerId: string,
  listener: LoadBalancer['listener'],
): Scene {
  return changeResource(scene, 'load-balancer', loadBalancerId, (loadBalancer) => {
    loadBalancer.listener = listener
    // AWS only authenticates on HTTPS listeners: plain HTTP loses the sign-in.
    if (listener !== 'https') delete loadBalancer.signInUserPoolId
  })
}

/**
 * Level 10: the load balancer's listener signs visitors in with this Amazon Cognito user
 * pool before forwarding (`authenticate-cognito`), or `null` for nobody signing in. Only
 * an HTTPS listener can.
 */
export function setSignIn(scene: Scene, loadBalancerId: string, userPoolId: string | null): Scene {
  return changeResource(scene, 'load-balancer', loadBalancerId, (loadBalancer) => {
    if (userPoolId === null) delete loadBalancer.signInUserPoolId
    else if (loadBalancer.listener === 'https') loadBalancer.signInUserPoolId = userPoolId
  })
}

/** The load balancers that sign visitors in with this user pool. */
export function signInsWith(scene: Scene, userPoolId: string): string[] {
  return resourcesOfKind(scene, 'load-balancer')
    .filter((loadBalancer) => loadBalancer.signInUserPoolId === userPoolId)
    .map((loadBalancer) => loadBalancer.name)
}

export function setTargetRegistered(
  scene: Scene,
  loadBalancerId: string,
  instanceId: string,
  registered: boolean,
): Scene {
  return changeResource(scene, 'load-balancer', loadBalancerId, (loadBalancer) => {
    const others = loadBalancer.targetIds.filter((target) => target !== instanceId)
    loadBalancer.targetIds = registered ? [...others, instanceId] : others
  })
}

/**
 * Changes an Auto Scaling group's settings. As in AWS, desired capacity always lies
 * between the minimum and the maximum, so changing one limit can move it. The game
 * keeps at least one instance (a minimum of 0 is left out; docs/SIMPLIFICATIONS.md).
 */
/**
 * The most instances a group may have in the game, so the sky can draw every one
 * (render.ts, drawFleet). Real groups can be far larger.
 */
export const MAX_GROUP_SIZE = 16

export function setGroupSettings(
  scene: Scene,
  groupId: string,
  change: Partial<
    Pick<AutoScalingGroup, 'min' | 'desired' | 'max' | 'size' | 'scaling' | 'roleId'>
  >,
): Scene {
  return changeResource(scene, 'auto-scaling-group', groupId, (group) => {
    Object.assign(group, change)
    group.min = Math.min(MAX_GROUP_SIZE, Math.max(1, group.min))
    group.max = Math.min(MAX_GROUP_SIZE, Math.max(1, group.max))
    // Raising the minimum past the maximum lifts the maximum, and lowering the maximum
    // below the minimum lowers the minimum: whichever limit the player moved wins.
    if (change.max !== undefined) group.min = Math.min(group.min, group.max)
    else group.max = Math.max(group.min, group.max)
    group.desired = Math.min(Math.max(group.desired, group.min), group.max)
    // An On-Demand base can't be bigger than the group (Level 12).
    if (group.purchase)
      group.purchase.onDemandBase = Math.min(group.purchase.onDemandBase, group.max)
  })
}

/**
 * Which subnets an Auto Scaling group spreads its instances across, and so which
 * Availability Zones. A group always keeps at least one subnet.
 */
export function setGroupSubnets(scene: Scene, groupId: string, subnetIds: string[]): Scene {
  if (subnetIds.length === 0) return scene
  return changeResource(scene, 'auto-scaling-group', groupId, (group) => {
    // Keep the scene's own order, so "A then B" never depends on the order of clicks.
    group.subnetIds = scene.subnets
      .map((subnet) => subnet.id)
      .filter((id) => subnetIds.includes(id))
  })
}

/** Switch an RDS database's Multi-AZ standby on or off. */
export function setDatabaseMultiAz(scene: Scene, databaseId: string, on: boolean): Scene {
  return changeResource(scene, 'rds-database', databaseId, (database) => {
    database.multiAz = on
  })
}

/** Associates a subnet with a network ACL. A subnet has exactly one at a time. */
export function setSubnetNetworkAcl(scene: Scene, subnetId: string, networkAclId: string): Scene {
  return edit(scene, (draft) => {
    const subnet = draft.subnets.find((candidate) => candidate.id === subnetId)
    if (subnet && draft.networkAcls.some((acl) => acl.id === networkAclId))
      subnet.networkAclId = networkAclId
  })
}

/** Why a network ACL rule cannot be added, or null if it can (AWS: numbers 1–32766, unique). */
export function networkAclRuleProblem(
  scene: Scene,
  networkAclId: string,
  direction: 'inbound' | 'outbound',
  number: number,
): string | null {
  const acl = scene.networkAcls.find((candidate) => candidate.id === networkAclId)
  if (!acl) return 'That network ACL does not exist.'
  if (!Number.isInteger(number) || number < 1 || number > 32766)
    return 'A rule number is a whole number from 1 to 32766.'
  if (acl[direction].some((rule) => rule.number === number))
    return `There is already a ${direction} rule ${number}. Each number is used once.`
  if (acl[direction].length + 1 >= NETWORK_ACL_RULE_QUOTA)
    return `"${acl.name}" already has ${NETWORK_ACL_RULE_QUOTA} ${direction} rules, counting the final * rule: AWS's default quota for a network ACL. Remove one first.`
  return null
}

/** Adds a numbered rule to a network ACL; nothing changes if the number is not free. */
export function addNetworkAclRule(
  scene: Scene,
  networkAclId: string,
  direction: 'inbound' | 'outbound',
  rule: NetworkAclRule,
): Scene {
  if (networkAclRuleProblem(scene, networkAclId, direction, rule.number)) return scene
  return edit(scene, (draft) => {
    const acl = draft.networkAcls.find((candidate) => candidate.id === networkAclId)
    acl?.[direction].push(structuredClone(rule))
  })
}

export function removeNetworkAclRule(
  scene: Scene,
  networkAclId: string,
  direction: 'inbound' | 'outbound',
  number: number,
): Scene {
  return edit(scene, (draft) => {
    const acl = draft.networkAcls.find((candidate) => candidate.id === networkAclId)
    if (acl) acl[direction] = acl[direction].filter((rule) => rule.number !== number)
  })
}

/** Switches one kind of rule on a web ACL on (with these settings) or off. */
export function setWebAclRule(
  scene: Scene,
  webAclId: string,
  kind: WafRule['kind'],
  rule: WafRule | null,
): Scene {
  return changeResource(scene, 'waf-web-acl', webAclId, (acl) => {
    acl.rules = [...acl.rules.filter((existing) => existing.kind !== kind), ...(rule ? [rule] : [])]
  })
}

export function setInstanceRole(scene: Scene, instanceId: string, roleId: string | null): Scene {
  return changeResource(scene, 'ec2-instance', instanceId, (instance) => {
    instance.roleId = roleId
  })
}

export function addRoleStatement(scene: Scene, roleId: string, statement: PolicyStatement): Scene {
  if (roleStatementProblem(scene, statement)) return scene
  return changeResource(scene, 'iam-role', roleId, (role) => {
    const duplicate = role.statements.some(
      (existing) => JSON.stringify(existing) === JSON.stringify(statement),
    )
    if (!duplicate) role.statements.push(statement)
  })
}

export function removeRoleStatement(scene: Scene, roleId: string, index: number): Scene {
  return changeResource(scene, 'iam-role', roleId, (role) => {
    role.statements.splice(index, 1)
  })
}

export function setBlockPublicAccess(scene: Scene, bucketId: string, on: boolean): Scene {
  return changeResource(scene, 's3-bucket', bucketId, (bucket) => {
    bucket.blockPublicAccess = on
  })
}

/**
 * Why S3 would refuse to add "allow s3:Read to everyone" to a bucket's policy, or null.
 * With Block Public Access on (its BlockPublicPolicy setting), S3 rejects a
 * PutBucketPolicy that grants public access:
 * https://docs.aws.amazon.com/AmazonS3/latest/userguide/access-control-block-public-access.html
 * Turning Block Public Access on over a public policy is allowed; the policy stays, and
 * no longer opens the bucket to the public.
 */
export function publicReadProblem(scene: Scene, bucketId: string): string | null {
  const bucket = scene.resources.find((resource) => resource.id === bucketId)
  if (bucket?.kind !== 's3-bucket') return 'That is not a bucket.'
  if (!bucket.blockPublicAccess) return null
  return `Block Public Access is on for "${bucket.name}", so S3 refuses a bucket policy that grants access to everyone. Turn Block Public Access off first, and only if the bucket is meant to be public.`
}

/**
 * Adds or removes the statement "allow s3:Read to everyone" on a bucket's policy. Adding
 * it while Block Public Access is on is refused, as S3 refuses it (`publicReadProblem`).
 */
export function setPublicRead(scene: Scene, bucketId: string, on: boolean): Scene {
  if (on && publicReadProblem(scene, bucketId) !== null) return scene
  return changeResource(scene, 's3-bucket', bucketId, (bucket) => {
    bucket.policy = bucket.policy.filter(
      (statement) => !(statement.effect === 'allow' && statement.principal.kind === 'everyone'),
    )
    if (on)
      bucket.policy.push({ effect: 'allow', principal: { kind: 'everyone' }, actions: ['s3:Read'] })
  })
}

/** Sets a bucket's default encryption. Objects already stored keep theirs (docs/ENGINE.md, section 17). */
export function setBucketEncryption(
  scene: Scene,
  bucketId: string,
  encryption: BucketEncryption,
): Scene {
  return changeResource(scene, 's3-bucket', bucketId, (bucket) => {
    bucket.encryption = encryption
  })
}

/**
 * Replaces an RDS database with an encrypted copy, which is the only way AWS offers:
 * snapshot it, copy the snapshot with encryption on (choosing the key), restore a new
 * database from the copy, and give it the old name so the application's connection
 * still works. Everything else about the database stays as it was. An encrypted
 * database can also be re-encrypted under another key this way. Encryption is never
 * switched off: RDS cannot decrypt a database either.
 */
export function replaceDatabaseWithEncryptedCopy(
  scene: Scene,
  databaseId: string,
  keyId: string | null,
): Scene {
  return changeResource(scene, 'rds-database', databaseId, (database) => {
    database.encryption = { kind: 'kms', keyId }
  })
}

/** The names of everything a KMS key encrypts: data that would be lost with it. */
export function keyUsers(scene: Scene, keyId: string): string[] {
  return scene.resources
    .filter(
      (resource) =>
        (resource.kind === 's3-bucket' &&
          resource.encryption.kind === 'sse-kms' &&
          resource.encryption.keyId === keyId) ||
        (resource.kind === 'rds-database' &&
          resource.encryption.kind === 'kms' &&
          resource.encryption.keyId === keyId),
    )
    .map((resource) => resource.name)
}

/**
 * Why a role statement makes no sense, or null if it does. IAM itself would accept
 * any of these; the card refuses them so the player learns which actions belong to
 * which service (docs/SIMPLIFICATIONS.md).
 */
export function roleStatementProblem(scene: Scene, statement: PolicyStatement): string | null {
  if (statement.resource === '*') return null
  const target = scene.resources.find((resource) => resource.id === statement.resource)
  if (!target) return 'That resource is not in the sky.'
  for (const action of statement.actions) {
    if (action === 'kms:Use' && target.kind !== 'kms-key')
      return `kms:Use is about a KMS key, and "${target.name}" is not one.`
    if (action.startsWith('s3:') && target.kind !== 's3-bucket')
      return `${action} is about an S3 bucket, and "${target.name}" is not one.`
    if (action.startsWith('sqs:') && target.kind !== 'sqs-queue')
      return `${action} is about an SQS queue, and "${target.name}" is not one.`
    if (action.startsWith('dynamodb:') && target.kind !== 'dynamodb-table')
      return `${action} is about a DynamoDB table, and "${target.name}" is not one.`
    if (action === 'sns:Publish' && target.kind !== 'sns-topic')
      return `sns:Publish is about an SNS topic, and "${target.name}" is not one.`
    if (action === 'ssm:ManagedInstance' && target.kind !== 'session-manager')
      return `ssm:ManagedInstance lets an instance's SSM Agent register with Systems Manager: name Session Manager, not "${target.name}".`
  }
  return null
}

export type ConnectionResult = { ok: true; scene: Scene } | { ok: false; reason: string }

/**
 * Dragging from one cloud's handle to another. Only connections that mean
 * something in AWS are accepted; anything else returns a one-line reason.
 */
export function connect(scene: Scene, fromId: string, toId: string): ConnectionResult {
  const from = scene.resources.find((resource) => resource.id === fromId)
  const to = scene.resources.find((resource) => resource.id === toId)
  if (!from || !to) return { ok: false, reason: 'There is nothing there to connect to.' }

  if (
    from.kind === 'load-balancer' &&
    (to.kind === 'ec2-instance' || to.kind === 'auto-scaling-group')
  ) {
    return { ok: true, scene: setTargetRegistered(scene, from.id, to.id, true) }
  }
  if (from.kind === 'iam-role' && to.kind === 'ec2-instance') {
    return { ok: true, scene: setInstanceRole(scene, to.id, from.id) }
  }
  if (from.kind === 'iam-role' && to.kind === 'lambda-function') {
    return { ok: true, scene: setFunctionRole(scene, to.id, from.id) }
  }
  // The pipeline, in the direction messages travel (Level 11).
  if (from.kind === 's3-bucket') {
    if (to.kind !== 'sns-topic' && to.kind !== 'sqs-queue' && to.kind !== 'lambda-function')
      return {
        ok: false,
        reason: 'A bucket sends its events to an SNS topic, an SQS queue or a Lambda function.',
      }
    const problem = notificationProblem(scene, from.id, to.id)
    if (problem) return { ok: false, reason: problem }
    return { ok: true, scene: setBucketNotification(scene, from.id, to.id) }
  }
  if (from.kind === 'sns-topic') {
    if (to.kind !== 'sqs-queue' && to.kind !== 'lambda-function')
      return {
        ok: false,
        reason: 'A topic delivers to subscribers: an SQS queue or a Lambda function.',
      }
    return { ok: true, scene: setSubscribed(scene, from.id, to.id, true) }
  }
  if (from.kind === 'sqs-queue') {
    if (to.kind === 'sqs-queue')
      // A redrive policy needs a receive count too: a decision, not a default.
      return {
        ok: false,
        reason: `To make ${to.name} a dead-letter queue, open ${from.name}'s card and choose its redrive policy: the dead-letter queue, and after how many receives.`,
      }
    if (to.kind !== 'lambda-function')
      return {
        ok: false,
        reason: 'A queue is read by a consumer: connect it to a Lambda function.',
      }
    return { ok: true, scene: setFunctionTrigger(scene, to.id, from.id) }
  }
  if (from.kind === 'lambda-function') {
    if (to.kind === 's3-bucket')
      return { ok: true, scene: setFunctionOutputBucket(scene, from.id, to.id) }
    if (to.kind !== 'dynamodb-table')
      return {
        ok: false,
        reason:
          'A function saves its results to an S3 bucket or writes records to a DynamoDB table: connect it to one of those.',
      }
    return { ok: true, scene: setFunctionTable(scene, from.id, to.id) }
  }
  if (from.kind === 'cloudwatch-alarm') {
    if (to.kind === 'sqs-queue')
      return { ok: true, scene: setAlarm(scene, from.id, { queueId: to.id }) }
    if (to.kind === 'sns-topic')
      return { ok: true, scene: setAlarm(scene, from.id, { topicId: to.id }) }
    return {
      ok: false,
      reason:
        "An alarm watches a queue's depth and notifies an SNS topic: connect it to one of those.",
    }
  }
  if (from.kind === 'load-balancer') {
    return {
      ok: false,
      reason:
        'A load balancer sends requests to compute: connect it to an EC2 instance or an Auto Scaling group.',
    }
  }
  if (from.kind === 'iam-role') {
    return {
      ok: false,
      reason: 'A role is worn by compute: connect it to an EC2 instance or a Lambda function.',
    }
  }
  return { ok: false, reason: `${from.name} has nothing to connect.` }
}

/** Which kinds of cloud have a connector handle. */
export function canStartConnection(kind: ResourceKind): boolean {
  return [
    'load-balancer',
    'iam-role',
    's3-bucket',
    'sns-topic',
    'sqs-queue',
    'lambda-function',
    'cloudwatch-alarm',
  ].includes(kind)
}

// ---------------------------------------------------------------------------
// The pipeline (Level 11, docs/ENGINE.md section 21)
// ---------------------------------------------------------------------------

/**
 * Why S3 would refuse this event notification, or null. Each notification has one
 * destination, and two for the same event type can't overlap; the game's have no
 * filters, so a bucket has at most one.
 */
export function notificationProblem(
  scene: Scene,
  bucketId: string,
  destinationId: string,
): string | null {
  const bucket = scene.resources.find((resource) => resource.id === bucketId)
  if (bucket?.kind !== 's3-bucket') return 'That is not a bucket.'
  const existing = bucket.notifications?.[0]
  if (!existing || existing.destinationId === destinationId) return null
  const name =
    scene.resources.find((resource) => resource.id === existing.destinationId)?.name ??
    existing.destinationId
  return `"${bucket.name}" already sends its new-object events to "${name}". S3 refuses a second notification for the same events: send them to one SNS topic and let it fan out.`
}

/** Sends the bucket's new-object events to one destination, or to none (null). */
export function setBucketNotification(
  scene: Scene,
  bucketId: string,
  destinationId: string | null,
): Scene {
  return edit(scene, (draft) => {
    const bucket = draft.resources.find((resource) => resource.id === bucketId)
    if (bucket?.kind !== 's3-bucket') return
    if (destinationId === null) delete bucket.notifications
    else bucket.notifications = [{ destinationId }]
  })
}

export function setSubscribed(
  scene: Scene,
  topicId: string,
  endpointId: string,
  subscribed: boolean,
): Scene {
  return edit(scene, (draft) => {
    const topic = draft.resources.find((resource) => resource.id === topicId)
    if (topic?.kind !== 'sns-topic') return
    const others = topic.subscriptionIds.filter((each) => each !== endpointId)
    topic.subscriptionIds = subscribed ? [...others, endpointId] : others
  })
}

/** The function's event source mapping: the queue it polls, or none. */
export function setFunctionTrigger(
  scene: Scene,
  functionId: string,
  queueId: string | null,
): Scene {
  return editFunction(scene, functionId, (fn) => {
    if (queueId === null) delete fn.triggerQueueId
    else fn.triggerQueueId = queueId
  })
}

export function setFunctionTable(scene: Scene, functionId: string, tableId: string | null): Scene {
  return editFunction(scene, functionId, (fn) => {
    if (tableId === null) delete fn.tableId
    else fn.tableId = tableId
  })
}

/** The S3 bucket the function saves each result to, or none (null). */
export function setFunctionOutputBucket(
  scene: Scene,
  functionId: string,
  bucketId: string | null,
): Scene {
  return editFunction(scene, functionId, (fn) => {
    if (bucketId === null) delete fn.outputBucketId
    else fn.outputBucketId = bucketId
  })
}

/** The receive counts the queue card offers for a redrive policy (SQS allows 1 to 1,000). */
export const MAX_RECEIVE_CHOICES = [1, 3, 5, 10] as const

/**
 * A queue's redrive policy: after `maxReceiveCount` receives without being processed,
 * SQS moves a message to the dead-letter queue. Null removes it. A queue can't be its own
 * dead-letter queue.
 * https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html
 */
export function setQueueRedrive(
  scene: Scene,
  queueId: string,
  redrive: { deadLetterQueueId: string; maxReceiveCount: number } | null,
): Scene {
  if (redrive && redrive.deadLetterQueueId === queueId) return scene
  return edit(scene, (draft) => {
    const queue = draft.resources.find((resource) => resource.id === queueId)
    if (queue?.kind !== 'sqs-queue') return
    if (redrive === null) delete queue.redrive
    else
      queue.redrive = {
        deadLetterQueueId: redrive.deadLetterQueueId,
        maxReceiveCount: Math.max(1, Math.min(1000, Math.round(redrive.maxReceiveCount))),
      }
  })
}

export function setFunctionRole(scene: Scene, functionId: string, roleId: string | null): Scene {
  return editFunction(scene, functionId, (fn) => {
    fn.roleId = roleId
  })
}

function editFunction(
  scene: Scene,
  functionId: string,
  change: (fn: Extract<Scene['resources'][number], { kind: 'lambda-function' }>) => void,
): Scene {
  return edit(scene, (draft) => {
    const fn = draft.resources.find((resource) => resource.id === functionId)
    if (fn?.kind === 'lambda-function') change(fn)
  })
}

/** Changes what an alarm watches, its threshold (at least 1) or the topic it notifies. */
export function setAlarm(
  scene: Scene,
  alarmId: string,
  settings: { queueId?: string | null; threshold?: number; topicId?: string | null },
): Scene {
  return edit(scene, (draft) => {
    const alarm = draft.resources.find((resource) => resource.id === alarmId)
    if (alarm?.kind !== 'cloudwatch-alarm') return
    if (settings.queueId !== undefined) alarm.queueId = settings.queueId
    if (settings.topicId !== undefined) alarm.topicId = settings.topicId
    if (settings.threshold !== undefined)
      alarm.threshold = Math.max(1, Math.min(999, Math.round(settings.threshold)))
  })
}

// ---------------------------------------------------------------------------
// Level 12: Route 53 records, the CloudFront distribution, its bucket statement, Spot
// ---------------------------------------------------------------------------

/**
 * Where a record in a hosted zone leads: a load balancer or a distribution, or nothing
 * (null). Records belong to the level; the player only chooses their targets.
 */
export function setRecordTarget(
  scene: Scene,
  zoneId: string,
  name: string,
  targetId: string | null,
): Scene {
  return changeResource(scene, 'route53-zone', zoneId, (zone) => {
    const record = zone.records.find((each) => each.name === name)
    if (record) record.targetId = targetId
  })
}

/**
 * A record's failover: the secondary, a distribution serving `page`, that Route 53
 * answers while the primary is unhealthy. null makes it a simple record again.
 */
export function setRecordFailover(
  scene: Scene,
  zoneId: string,
  name: string,
  failover: { distributionId: string; page: string } | null,
): Scene {
  return changeResource(scene, 'route53-zone', zoneId, (zone) => {
    const record = zone.records.find((each) => each.name === name)
    if (!record) return
    if (failover === null) {
      delete record.failoverTargetId
      delete record.failoverPage
    } else {
      record.failoverTargetId = failover.distributionId
      record.failoverPage = failover.page
    }
  })
}

/** A distribution's origin bucket, origin access control and default root object. */
export function setDistribution(
  scene: Scene,
  distributionId: string,
  change: Partial<
    Pick<
      Extract<Resource, { kind: 'cloudfront-distribution' }>,
      'originBucketId' | 'originAccessControl' | 'defaultRootObject'
    >
  >,
): Scene {
  return changeResource(scene, 'cloudfront-distribution', distributionId, (distribution) => {
    Object.assign(distribution, change)
  })
}

/** What a bucket policy lets a distribution do: read single files, list the bucket. */
export function distributionActions(
  scene: Scene,
  bucketId: string,
  distributionId: string,
): ('s3:Read' | 's3:List')[] {
  const bucket = scene.resources.find((resource) => resource.id === bucketId)
  if (bucket?.kind !== 's3-bucket') return []
  const actions = bucket.policy.flatMap((statement) =>
    statement.effect === 'allow' &&
    statement.principal.kind === 'distribution' &&
    statement.principal.distributionId === distributionId
      ? statement.actions
      : [],
  )
  return (['s3:Read', 's3:List'] as const).filter((action) => actions.includes(action))
}

/**
 * The bucket policy's statement for one distribution: allow these actions to it, through
 * origin access control. An empty list takes the statement away. It never makes the
 * bucket public, so Block Public Access doesn't refuse it.
 */
export function setDistributionAccess(
  scene: Scene,
  bucketId: string,
  distributionId: string,
  actions: ('s3:Read' | 's3:List')[],
): Scene {
  return changeResource(scene, 's3-bucket', bucketId, (bucket) => {
    const at = bucket.policy.findIndex(
      (statement) =>
        statement.effect === 'allow' &&
        statement.principal.kind === 'distribution' &&
        statement.principal.distributionId === distributionId,
    )
    const ordered = (['s3:Read', 's3:List'] as const).filter((action) => actions.includes(action))
    if (ordered.length === 0) {
      if (at >= 0) bucket.policy.splice(at, 1)
      return
    }
    const statement = {
      effect: 'allow' as const,
      principal: { kind: 'distribution' as const, distributionId },
      actions: [...ordered],
    }
    if (at >= 0) bucket.policy[at] = statement
    else bucket.policy.push(statement)
  })
}

/**
 * How a group buys its instances: the first `onDemandBase` On-Demand, and above them Spot
 * or On-Demand. The base stays between 0 and the group's maximum. All On-Demand with no
 * base is the same as no purchase option, which is how it is kept.
 */
export function setGroupPurchase(
  scene: Scene,
  groupId: string,
  purchase: { onDemandBase: number; spotAboveBase: boolean },
): Scene {
  return changeResource(scene, 'auto-scaling-group', groupId, (group) => {
    const base = Math.min(group.max, Math.max(0, Math.round(purchase.onDemandBase)))
    if (!purchase.spotAboveBase) delete group.purchase
    else group.purchase = { onDemandBase: base, spotAboveBase: true }
  })
}
