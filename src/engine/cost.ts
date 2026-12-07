// Cost: what a scene costs to run, in coins.
//
// Coins are illustrative relative units, not real prices, and the game says so
// wherever it shows them. What they preserve is the *ordering* that matters at
// Cloud Practitioner level:
//
// - A NAT Gateway is charged for every hour it exists (plus data processed), so
//   it is one of the dearer things in a small architecture.
// - A gateway endpoint (S3, DynamoDB) has no charge. It is a route, not a
//   resource, so it does not appear in this table at all.
// - An Internet Gateway and an IAM role have no charge.
// - A larger instance costs more whether or not the extra capacity is used.
// - A Multi-AZ database costs about twice a single-AZ one: you pay for the standby too.
// - An AWS WAF web ACL is charged by the month, plus a little per rule and per million
//   requests: much less than the load balancer it protects.
// - A customer managed KMS key is charged by the month (about a dollar), plus a little
//   per request; AWS managed keys (aws/s3, aws/rds) have no monthly charge, and SSE-S3
//   costs nothing extra. Encrypting an RDS database adds nothing to its price.
// - Session Manager has no charge for EC2 instances; a bastion host is an instance,
//   charged like any other.
// - EBS is charged for the storage provisioned, EFS for the storage used; EFS mount
//   targets cost nothing themselves.
// - A Spot Instance costs much less than the same On-Demand Instance (AWS: up to 90%
//   less); the game charges a third. Level 12 counts its bookings fleet minute by minute
//   (`fleetCostOfRun`), because the fleet grows for the rush and loses its Spot Instances.
// - A Route 53 hosted zone costs cents a month, and CloudFront charges for what it serves
//   and by request, with no fixed charge: neither has a running cost here. Level 12 counts
//   what the edge served instead (edge.ts).

import { runningCount } from './autoScaling'
import type { CrowdRecord } from './crowd'
import { findResourceOfKind, type Ec2Instance, type Resource, type Scene } from './model'

const INSTANCE_COINS = { small: 2, medium: 4, large: 8 } as const

/**
 * Connections a NAT Gateway carries for one coin of its data processing charge (Level 4).
 * AWS charges a NAT gateway for each hour it exists and for each GB it processes; the game
 * counts uploads instead of bytes, a coin for every four.
 * https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-pricing.html
 */
export const NAT_CONNECTIONS_PER_COIN = 4

/** A NAT Gateway's data processing charge for this many connections, in coins. */
export function natDataCoins(connections: number): number {
  return Math.floor(connections / NAT_CONNECTIONS_PER_COIN)
}

/** What an instance costs an hour, in coins: On-Demand, or Spot at a third of that. */
export function instanceCoins(size: Ec2Instance['size'], spot = false): number {
  return spot ? INSTANCE_COINS[size] / 3 : INSTANCE_COINS[size]
}

/** The running cost of one resource, in coins. */
export function coinsFor(resource: Resource): number {
  switch (resource.kind) {
    case 'nat-gateway':
      return 8
    case 'load-balancer':
      return 4
    case 'ec2-instance':
      return INSTANCE_COINS[resource.size]
    case 'auto-scaling-group':
      // The group itself is free; you pay for the instances it is running.
      return runningCount(resource) * INSTANCE_COINS[resource.size]
    case 's3-bucket':
      return 1
    case 'rds-database':
      return resource.multiAz ? 12 : 6
    case 'waf-web-acl':
      return 1 + Math.ceil(resource.rules.length / 2)
    case 'kms-key':
      return 1
    case 'ebs-volume':
      return 1
    case 'efs-file-system':
      // Charged for what it stores, not for its mount targets.
      return 2
    // A Cognito user pool charges by monthly active users; the game leaves that out
    // (SIMPLIFICATIONS). SNS, SQS, Lambda and DynamoDB (on demand) charge per request,
    // and CloudWatch per alarm: at a studio's volume each rounds to nothing here.
    case 'internet-gateway':
    case 'iam-role':
    case 'session-manager':
    case 'cognito-user-pool':
    case 'sns-topic':
    case 'sqs-queue':
    case 'lambda-function':
    case 'dynamodb-table':
    case 'cloudwatch-alarm':
    case 'route53-zone':
    case 'cloudfront-distribution':
      return 0
  }
}

/**
 * What the Auto Scaling groups' instances cost over a crowd's run (Level 12, ★3), in
 * coins: each tick is a minute, and an instance is paid for from its launch, On-Demand or
 * Spot. Coins are an hourly rate, so a minute costs a sixtieth.
 */
export function fleetCostOfRun(
  scene: Scene,
  record: CrowdRecord,
): { coins: number; onDemandHours: number; spotHours: number } {
  let coins = 0
  let onDemandMinutes = 0
  let spotMinutes = 0
  for (const tick of record.ticks) {
    for (const fleet of tick.fleets) {
      const group = findResourceOfKind(scene, 'auto-scaling-group', fleet.groupId)
      if (!group) continue
      const running = fleet.inService + fleet.launching
      const spot = Math.min(fleet.spot, running)
      onDemandMinutes += running - spot
      spotMinutes += spot
      coins +=
        ((running - spot) * instanceCoins(group.size) + spot * instanceCoins(group.size, true)) / 60
    }
  }
  return {
    coins: Math.round(coins * 10) / 10,
    onDemandHours: Math.round((onDemandMinutes / 60) * 10) / 10,
    spotHours: Math.round((spotMinutes / 60) * 10) / 10,
  }
}

export type CostLine = { resourceId: string; name: string; coins: number }

export type SceneCost = {
  total: number
  /** One line per resource that costs something, dearest first. */
  lines: CostLine[]
}

export function costOfScene(scene: Scene): SceneCost {
  const lines = scene.resources
    .map((resource) => ({
      resourceId: resource.id,
      name: resource.name,
      coins: coinsFor(resource),
    }))
    .filter((line) => line.coins > 0)
    .sort((first, second) => second.coins - first.coins)
  return { total: lines.reduce((sum, line) => sum + line.coins, 0), lines }
}
