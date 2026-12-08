// validateScene: structural problems in a scene, found without flying any kites.

import { cidrContains } from './address'
import { resourcesOfKind, type Scene, type SecurityGroupRule } from './model'
import { NETWORK_ACL_RULE_QUOTA } from './networkAcls'
import { isPublicSubnet } from './routing'
import { LOWEST_RATE_LIMIT } from './waf'

export type SceneProblem = {
  /**
   * 'broken-reference': the data points at something that does not exist. A level
   *   file with one of these is malformed, and evaluation may throw.
   * 'misconfiguration': valid data describing an architecture that cannot work in AWS.
   *   The game shows these to the player.
   */
  severity: 'broken-reference' | 'misconfiguration'
  /** The id of the thing the problem is about. */
  subjectId: string
  message: string
}

export function validateScene(scene: Scene): SceneProblem[] {
  const problems: SceneProblem[] = []
  const broken = (subjectId: string, message: string) =>
    problems.push({ severity: 'broken-reference', subjectId, message })
  const misconfigured = (subjectId: string, message: string) =>
    problems.push({ severity: 'misconfiguration', subjectId, message })

  const subnetIds = new Set(scene.subnets.map((subnet) => subnet.id))
  const routeTableIds = new Set(scene.routeTables.map((table) => table.id))
  const aclIds = new Set(scene.networkAcls.map((acl) => acl.id))
  const groupIds = new Set(scene.securityGroups.map((group) => group.id))
  const resourceIds = new Set(scene.resources.map((resource) => resource.id))

  // Every id must be unique across the whole scene, so a bare id is never ambiguous.
  const allIds = [
    ...scene.subnets,
    ...scene.routeTables,
    ...scene.networkAcls,
    ...scene.securityGroups,
    ...scene.resources,
  ].map((item) => item.id)
  for (const id of new Set(allIds.filter((id, index) => allIds.indexOf(id) !== index))) {
    broken(id, `The id "${id}" is used more than once.`)
  }

  for (const subnet of scene.subnets) {
    if (!routeTableIds.has(subnet.routeTableId)) {
      broken(subnet.id, `Subnet "${subnet.name}" names a route table that does not exist.`)
    }
    if (!aclIds.has(subnet.networkAclId)) {
      broken(subnet.id, `Subnet "${subnet.name}" names a network ACL that does not exist.`)
    }
  }

  for (const table of scene.routeTables) {
    const destinations = table.routes.map((route) => route.destination)
    if (new Set(destinations).size !== destinations.length) {
      misconfigured(
        table.id,
        `Route table "${table.name}" has two routes for the same destination.`,
      )
    }
    for (const route of table.routes) {
      if (route.target.kind === 'nat-gateway' && !resourceIds.has(route.target.natGatewayId)) {
        misconfigured(
          table.id,
          `Route table "${table.name}" points at a NAT Gateway that no longer exists.`,
        )
      }
      if (
        route.target.kind === 'internet-gateway' &&
        resourcesOfKind(scene, 'internet-gateway').length === 0
      ) {
        misconfigured(
          table.id,
          `Route table "${table.name}" points at an Internet Gateway, but none is attached.`,
        )
      }
      // A gateway endpoint is reached through its own service's prefix list and nothing else.
      const endpointMismatch =
        (route.target.kind === 'gateway-endpoint') !== (route.destination !== 'internet') ||
        (route.target.kind === 'gateway-endpoint' && route.target.service !== route.destination)
      if (endpointMismatch) {
        misconfigured(
          table.id,
          `Route table "${table.name}" pairs a destination with the wrong kind of target.`,
        )
      }
    }
  }

  for (const acl of scene.networkAcls) {
    for (const direction of ['inbound', 'outbound'] as const) {
      const numbers = acl[direction].map((rule) => rule.number)
      // AWS behaviour modelled: rule numbers are whole numbers from 1 to 32766.
      if (numbers.some((number) => !Number.isInteger(number) || number < 1 || number > 32766)) {
        misconfigured(
          acl.id,
          `Network ACL "${acl.name}" has a ${direction} rule numbered outside 1 to 32766.`,
        )
      }
      if (new Set(numbers).size !== numbers.length) {
        misconfigured(
          acl.id,
          `Network ACL "${acl.name}" has two ${direction} rules with the same number.`,
        )
      }
      // AWS's default quota counts the final * rule, which every ACL has.
      if (numbers.length + 1 > NETWORK_ACL_RULE_QUOTA) {
        misconfigured(
          acl.id,
          `Network ACL "${acl.name}" has more than ${NETWORK_ACL_RULE_QUOTA} ${direction} rules, counting the final * rule: AWS's default quota.`,
        )
      }
    }
  }

  const checkRules = (groupId: string, rules: SecurityGroupRule[]) => {
    for (const rule of rules) {
      if (rule.peer.kind === 'security-group' && !groupIds.has(rule.peer.securityGroupId)) {
        broken(
          groupId,
          `A rule in security group "${groupId}" names a security group that does not exist.`,
        )
      }
    }
  }
  for (const group of scene.securityGroups) {
    checkRules(group.id, group.inbound)
    checkRules(group.id, group.outbound)
  }

  if (resourcesOfKind(scene, 'internet-gateway').length > 1) {
    misconfigured('vpc', 'A VPC can have only one Internet Gateway attached.')
  }

  for (const resource of scene.resources) {
    // AWS behaviour modelled: data encrypted under a KMS key names that key, which must
    // exist in the account (and Region).
    const requireKey = (subjectId: string, name: string, keyId: string) => {
      if (
        !scene.resources.some((candidate) => candidate.kind === 'kms-key' && candidate.id === keyId)
      )
        broken(subjectId, `"${name}" is encrypted with a KMS key that does not exist.`)
    }
    const requireGroups = (ids: string[]) => {
      for (const id of ids) {
        if (!groupIds.has(id))
          broken(resource.id, `"${resource.name}" wears a security group that does not exist.`)
      }
    }
    switch (resource.kind) {
      case 'nat-gateway': {
        const subnet = scene.subnets.find((candidate) => candidate.id === resource.subnetId)
        if (!subnet) broken(resource.id, `"${resource.name}" is in a subnet that does not exist.`)
        else if (!isPublicSubnet(scene, subnet)) {
          misconfigured(
            resource.id,
            `"${resource.name}" must sit in a public subnet: it needs a route to the Internet Gateway to do its job.`,
          )
        }
        break
      }
      case 'load-balancer': {
        requireGroups(resource.securityGroupIds)
        const subnets = scene.subnets.filter((subnet) => resource.subnetIds.includes(subnet.id))
        if (subnets.length !== resource.subnetIds.length) {
          broken(resource.id, `"${resource.name}" is in a subnet that does not exist.`)
        }
        if (new Set(subnets.map((subnet) => subnet.availabilityZone)).size < 2) {
          misconfigured(
            resource.id,
            `"${resource.name}" needs subnets in at least two Availability Zones.`,
          )
        }
        for (const targetId of resource.targetIds) {
          if (!resourceIds.has(targetId))
            broken(resource.id, `"${resource.name}" has a target that does not exist.`)
        }
        if (resource.signInUserPoolId !== undefined) {
          if (
            !scene.resources.some(
              (each) => each.id === resource.signInUserPoolId && each.kind === 'cognito-user-pool',
            )
          )
            broken(
              resource.id,
              `"${resource.name}" signs visitors in with a user pool that does not exist.`,
            )
          if (resource.listener !== 'https')
            misconfigured(
              resource.id,
              `"${resource.name}" can only sign visitors in on an HTTPS listener.`,
            )
        }
        break
      }
      case 'ec2-instance':
        requireGroups(resource.securityGroupIds)
        if (!subnetIds.has(resource.subnetId))
          broken(resource.id, `"${resource.name}" is in a subnet that does not exist.`)
        if (resource.roleId !== null && !resourceIds.has(resource.roleId)) {
          broken(resource.id, `"${resource.name}" has a role that does not exist.`)
        }
        if (
          resource.sharedFolderId !== undefined &&
          !scene.resources.some(
            (each) => each.id === resource.sharedFolderId && each.kind === 'efs-file-system',
          )
        )
          broken(resource.id, `"${resource.name}" mounts a file system that does not exist.`)
        break
      case 'ebs-volume':
        if (
          !scene.resources.some(
            (each) => each.id === resource.instanceId && each.kind === 'ec2-instance',
          )
        )
          broken(resource.id, `"${resource.name}" is attached to an instance that does not exist.`)
        break
      case 'efs-file-system': {
        const zones = new Set<string>()
        for (const target of resource.mountTargets) {
          requireGroups(target.securityGroupIds)
          const subnet = scene.subnets.find((each) => each.id === target.subnetId)
          if (!subnet) {
            broken(
              resource.id,
              `"${resource.name}" has a mount target in a subnet that does not exist.`,
            )
            continue
          }
          if (zones.has(subnet.availabilityZone))
            misconfigured(
              resource.id,
              `"${resource.name}" has two mount targets in zone ${subnet.availabilityZone}: EFS allows one per Availability Zone.`,
            )
          zones.add(subnet.availabilityZone)
        }
        break
      }
      case 'auto-scaling-group':
        requireGroups(resource.securityGroupIds)
        if (resource.subnetIds.length === 0 || !resource.subnetIds.every((id) => subnetIds.has(id)))
          broken(resource.id, `"${resource.name}" names a subnet that does not exist.`)
        if (resource.roleId !== null && !resourceIds.has(resource.roleId)) {
          broken(resource.id, `"${resource.name}" has a role that does not exist.`)
        }
        // AWS behaviour modelled: desired capacity must lie between the minimum and the maximum.
        if (!(resource.min <= resource.desired && resource.desired <= resource.max)) {
          broken(
            resource.id,
            `"${resource.name}" needs minimum ≤ desired ≤ maximum (it has ${resource.min}, ${resource.desired}, ${resource.max}).`,
          )
        }
        // An On-Demand base from none to the group's maximum (Level 12).
        if (
          resource.purchase !== undefined &&
          (!Number.isInteger(resource.purchase.onDemandBase) ||
            resource.purchase.onDemandBase < 0 ||
            resource.purchase.onDemandBase > resource.max)
        )
          broken(
            resource.id,
            `"${resource.name}" needs an On-Demand base from 0 to its maximum (${resource.max}).`,
          )
        break
      case 's3-bucket':
        for (const statement of resource.policy) {
          if (statement.principal.kind === 'role' && !resourceIds.has(statement.principal.roleId)) {
            broken(
              resource.id,
              `The bucket policy of "${resource.name}" names a role that does not exist.`,
            )
          }
          if (
            statement.principal.kind === 'distribution' &&
            !scene.resources.some(
              (each) =>
                statement.principal.kind === 'distribution' &&
                each.id === statement.principal.distributionId &&
                each.kind === 'cloudfront-distribution',
            )
          )
            broken(
              resource.id,
              `The bucket policy of "${resource.name}" names a CloudFront distribution that does not exist.`,
            )
        }
        if (resource.encryption.kind === 'sse-kms' && resource.encryption.keyId !== null)
          requireKey(resource.id, resource.name, resource.encryption.keyId)
        for (const notification of resource.notifications ?? []) {
          const destination = scene.resources.find((each) => each.id === notification.destinationId)
          if (
            !destination ||
            !['sns-topic', 'sqs-queue', 'lambda-function'].includes(destination.kind)
          )
            broken(
              resource.id,
              `"${resource.name}" sends its events to something that is not a topic, queue or function.`,
            )
        }
        // AWS behaviour modelled: notifications for the same event type can't overlap, and
        // the game's have no filters, so a bucket has at most one (docs/ENGINE.md, section 21).
        if ((resource.notifications ?? []).length > 1)
          misconfigured(
            resource.id,
            `"${resource.name}" has two event notifications for new objects. S3 refuses overlapping notifications: send them to one SNS topic and let it fan out.`,
          )
        break
      case 'sns-topic':
        for (const id of resource.subscriptionIds) {
          const endpoint = scene.resources.find((each) => each.id === id)
          if (!endpoint || (endpoint.kind !== 'sqs-queue' && endpoint.kind !== 'lambda-function'))
            broken(
              resource.id,
              `Topic "${resource.name}" has a subscription to something that is not a queue or a function.`,
            )
        }
        break
      case 'lambda-function':
        if (resource.roleId !== null && !resourceIds.has(resource.roleId))
          broken(resource.id, `"${resource.name}" has an execution role that does not exist.`)
        if (
          resource.triggerQueueId !== undefined &&
          !scene.resources.some(
            (each) => each.id === resource.triggerQueueId && each.kind === 'sqs-queue',
          )
        )
          broken(resource.id, `"${resource.name}" polls a queue that does not exist.`)
        if (
          resource.tableId !== undefined &&
          !scene.resources.some(
            (each) => each.id === resource.tableId && each.kind === 'dynamodb-table',
          )
        )
          broken(resource.id, `"${resource.name}" writes to a table that does not exist.`)
        if (
          resource.outputBucketId !== undefined &&
          !scene.resources.some(
            (each) => each.id === resource.outputBucketId && each.kind === 's3-bucket',
          )
        )
          broken(resource.id, `"${resource.name}" saves to a bucket that does not exist.`)
        if (!Number.isInteger(resource.concurrency) || resource.concurrency < 1)
          broken(resource.id, `"${resource.name}" needs a concurrency of at least 1.`)
        break
      case 'route53-zone': {
        // Records: a label each, unique; an alias to a load balancer or a distribution;
        // a failover target that is a distribution (Level 12).
        const names = new Set<string>()
        for (const record of resource.records) {
          if (!/^[a-z0-9-]{1,63}$/.test(record.name))
            broken(
              resource.id,
              `A record name in "${resource.name}" must be one label, like "seats".`,
            )
          if (names.has(record.name))
            broken(resource.id, `"${resource.name}" has two records named "${record.name}".`)
          names.add(record.name)
          const target =
            record.targetId === null
              ? undefined
              : scene.resources.find((each) => each.id === record.targetId)
          if (
            record.targetId !== null &&
            (!target || !['load-balancer', 'cloudfront-distribution'].includes(target.kind))
          )
            broken(
              resource.id,
              `The record "${record.name}" must point at a load balancer or a CloudFront distribution.`,
            )
          if (record.failoverTargetId !== undefined && record.failoverTargetId !== null) {
            const failover = scene.resources.find((each) => each.id === record.failoverTargetId)
            if (failover?.kind !== 'cloudfront-distribution')
              broken(
                resource.id,
                `The record "${record.name}" must fail over to a CloudFront distribution.`,
              )
            // AWS: a failover pair can't have a distribution as both primary and secondary.
            else if (target?.kind === 'cloudfront-distribution')
              broken(
                resource.id,
                `The record "${record.name}" can't have a CloudFront distribution as both its primary and its secondary.`,
              )
          }
        }
        break
      }
      case 'cloudfront-distribution':
        if (
          resource.originBucketId !== null &&
          !scene.resources.some(
            (each) => each.id === resource.originBucketId && each.kind === 's3-bucket',
          )
        )
          broken(resource.id, `"${resource.name}" serves from a bucket that does not exist.`)
        break
      case 'cloudwatch-alarm':
        if (
          resource.queueId !== null &&
          !scene.resources.some((each) => each.id === resource.queueId && each.kind === 'sqs-queue')
        )
          broken(resource.id, `Alarm "${resource.name}" watches a queue that does not exist.`)
        if (
          resource.topicId !== null &&
          !scene.resources.some((each) => each.id === resource.topicId && each.kind === 'sns-topic')
        )
          broken(resource.id, `Alarm "${resource.name}" notifies a topic that does not exist.`)
        if (!Number.isInteger(resource.threshold) || resource.threshold < 1)
          broken(resource.id, `Alarm "${resource.name}" needs a threshold of at least 1 message.`)
        break
      case 'iam-role':
        for (const statement of resource.statements) {
          if (statement.resource !== '*' && !resourceIds.has(statement.resource)) {
            misconfigured(
              resource.id,
              `Role "${resource.name}" has a statement about a resource that no longer exists.`,
            )
          }
        }
        break
      case 'rds-database': {
        requireGroups(resource.securityGroupIds)
        const subnets = scene.subnets.filter((subnet) => resource.subnetIds.includes(subnet.id))
        if (subnets.length !== resource.subnetIds.length) {
          broken(resource.id, `"${resource.name}" names a subnet that does not exist.`)
        }
        // AWS behaviour modelled: a DB subnet group must cover at least two Availability
        // Zones, even for a single-AZ database, and RDS lives in private subnets.
        if (new Set(subnets.map((subnet) => subnet.availabilityZone)).size < 2) {
          misconfigured(
            resource.id,
            `The DB subnet group of "${resource.name}" needs subnets in at least two Availability Zones.`,
          )
        }
        if (subnets.some((subnet) => subnet.band !== 'mid' || isPublicSubnet(scene, subnet))) {
          misconfigured(resource.id, `"${resource.name}" must be in private subnets only.`)
        }
        if (!resource.subnetIds.includes(resource.primarySubnetId)) {
          broken(
            resource.id,
            `The primary of "${resource.name}" must run in a subnet of its DB subnet group.`,
          )
        }
        if (resource.encryption.kind === 'kms' && resource.encryption.keyId !== null)
          requireKey(resource.id, resource.name, resource.encryption.keyId)
        break
      }
      case 'waf-web-acl': {
        // AWS behaviour modelled: a web ACL protects a load balancer here, a resource
        // has at most one web ACL, and a rate-based rule's limit is at least 10.
        if (resource.loadBalancerId !== null) {
          const protectedOne = scene.resources.find(
            (candidate) => candidate.id === resource.loadBalancerId,
          )
          if (protectedOne?.kind !== 'load-balancer')
            broken(resource.id, `"${resource.name}" protects a load balancer that does not exist.`)
          const sharing = scene.resources.filter(
            (candidate) =>
              candidate.kind === 'waf-web-acl' &&
              candidate.loadBalancerId === resource.loadBalancerId,
          )
          if (sharing.length > 1)
            misconfigured(
              resource.id,
              `A load balancer can have only one web ACL; "${resource.name}" is one of ${sharing.length}.`,
            )
        }
        for (const rule of resource.rules) {
          if (
            rule.kind === 'rate-based' &&
            !(Number.isInteger(rule.limit) && rule.limit >= LOWEST_RATE_LIMIT)
          )
            misconfigured(
              resource.id,
              `A rate-based rule's limit must be a whole number of at least ${LOWEST_RATE_LIMIT}.`,
            )
          if (rule.kind === 'ip-set')
            for (const cidr of rule.cidrs) {
              try {
                cidrContains(cidr, '0.0.0.0')
              } catch {
                broken(
                  resource.id,
                  `The IP set of "${resource.name}" has "${cidr}", which is not an address range.`,
                )
              }
            }
        }
        if (new Set(resource.rules.map((rule) => rule.kind)).size !== resource.rules.length)
          misconfigured(resource.id, `"${resource.name}" has the same kind of rule twice.`)
        break
      }
      case 'session-manager':
        if (scene.resources.filter((candidate) => candidate.kind === 'session-manager').length > 1)
          misconfigured(resource.id, 'Session Manager is one service per Region: place it once.')
        break
      case 'internet-gateway':
        break
      case 'sqs-queue':
        if (resource.redrive) {
          const target = resource.redrive.deadLetterQueueId
          if (target === resource.id)
            broken(resource.id, `Queue "${resource.name}" can't be its own dead-letter queue.`)
          else if (!scene.resources.some((each) => each.id === target && each.kind === 'sqs-queue'))
            broken(resource.id, `Queue "${resource.name}" redrives to a queue that does not exist.`)
          // SQS allows 1 to 1,000 receives before a message moves to the dead-letter queue.
          const count = resource.redrive.maxReceiveCount
          if (!Number.isInteger(count) || count < 1 || count > 1000)
            broken(resource.id, `Queue "${resource.name}" needs a maxReceiveCount from 1 to 1,000.`)
        }
        // A visibility timeout of up to 12 hours, in the night's whole minutes.
        if (resource.visibilityTimeoutMinutes !== undefined) {
          const minutes = resource.visibilityTimeoutMinutes
          if (!Number.isInteger(minutes) || minutes < 1 || minutes > 720)
            broken(
              resource.id,
              `Queue "${resource.name}" needs a visibility timeout from 1 to 720 minutes (12 hours).`,
            )
        }
        break
      case 'kms-key':
      case 'cognito-user-pool':
      case 'dynamodb-table':
        break
    }
  }

  return problems
}
