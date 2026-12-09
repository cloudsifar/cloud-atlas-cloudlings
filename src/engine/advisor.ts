// Trusted Advisor (Level 4): four of its checks, run over a scene and its last flight.
//
// AWS Trusted Advisor inspects an account against best practices in six categories: cost
// optimization, performance, resilience (fault tolerance), security, operational
// excellence and service limits. Each check is green (no problem detected), yellow
// (investigation recommended) or red (action recommended). Every account gets some
// checks; the full set needs a Business Support+, Enterprise or Unified Operations plan.
// https://docs.aws.amazon.com/awssupport/latest/user/trusted-advisor.html
// https://docs.aws.amazon.com/awssupport/latest/user/get-started-with-aws-trusted-advisor.html
//
// The game runs four real checks under their real names, after every flight. AWS refreshes
// its checks on their own schedule and judges days of data; here each minute of the flight
// stands for a day (docs/SIMPLIFICATIONS.md).
//
// - Inactive NAT Gateways (cost optimization): yellow when a NAT gateway processed 0 bytes
//   in the last 30 days, green when it processed more. The game counts the connections it
//   carried in the flight.
// - Low utilization Amazon EC2 instances (cost optimization): yellow when an instance had
//   10% or less daily average CPU utilization, and 5 MB or less network I/O, on at least 4
//   of the previous 14 days. The game reads CPU only. AWS now calls it a legacy check and
//   recommends its Cost Optimization Hub check instead. Its recommended action is to stop
//   or terminate such instances, or to scale their number with Auto Scaling; its
//   description adds that "you can often lower your costs by managing the number and size
//   of your instances", and Cost Optimization Hub's "Rightsize" moves an instance to a
//   smaller type. The game's advice names all three.
//   https://docs.aws.amazon.com/awssupport/latest/user/cost-optimization-checks.html
//   https://docs.aws.amazon.com/cost-management/latest/userguide/coh-optimization-strategies.html
// - Amazon EC2 Availability Zone Balance (fault tolerance): red when the Region has
//   instances in a single Availability Zone; yellow when they are in several, unevenly (the
//   highest and lowest counts in the zones used differ by more than 20%). Its recommended
//   action: balance them, by launching instances yourself or letting Auto Scaling do it.
//   https://docs.aws.amazon.com/awssupport/latest/user/fault-tolerance-checks.html
//
// A level that offers only some of these remedies (Level 4 has no Auto Scaling, and its
// servers stay) says which, in a note under the advice (`Level.advisorNotes`).
// - Amazon S3 Bucket Permissions (security): red when a bucket policy allows public access
//   and Block Public Access is off; yellow when a policy allows it but Block Public Access
//   restricts it, or when the bucket allows no public access but lacks Block Public Access;
//   green when it allows none and Block Public Access is on. (The game's buckets have no
//   ACLs, and its Block Public Access is all four settings at once.)
//   https://docs.aws.amazon.com/awssupport/latest/user/security-checks.html

import { expandAutoScalingGroups } from './autoScaling'
import type { CrowdRecord } from './crowd'
import { resourcesOfKind, type AvailabilityZone, type Scene } from './model'
import { hasPublicStatement } from './s3'
import { natGatewaysCrossed, type FlowResult } from './trace'

export type AdvisorStatus = 'green' | 'yellow' | 'red'

export type AdvisorCategory = 'cost-optimization' | 'fault-tolerance' | 'security'

/** The four checks, in the order the report lists them. */
export const ADVISOR_CHECK_IDS = [
  'inactive-nat-gateways',
  'low-utilization-ec2',
  'ec2-az-balance',
  's3-bucket-permissions',
] as const

export type AdvisorCheckId = (typeof ADVISOR_CHECK_IDS)[number]

export type AdvisorFinding = { resourceIds: string[]; status: AdvisorStatus; text: string }

export type AdvisorCheck = {
  id: AdvisorCheckId
  /** The check's name in Trusted Advisor. */
  name: string
  category: AdvisorCategory
  /** The worst of its findings; green when it found nothing to check. */
  status: AdvisorStatus
  /** What it found, one line per resource it looked at (one for the Region's balance). */
  findings: AdvisorFinding[]
  /** What the check reference recommends doing about a yellow or red finding, in brief. */
  action: string
}

/** What the last flight measured, for the checks that need more than the scene. */
export type AdvisorUsage = {
  /** Connections each NAT Gateway carried in the flight, by its id. */
  natCarried: Record<string, number>
  /**
   * Each instance's CPU in each minute of the flight, by its id: a minute stands for a
   * day. Null when the flight had no crowd, so CloudWatch measured no CPU.
   */
  cpu: Record<string, number[]> | null
}

/** The highest daily CPU the low-utilization check flags, and on how many of 14 days. */
export const LOW_UTILIZATION_CPU = 10
export const LOW_UTILIZATION_DAYS = 4
const DAYS_JUDGED = 14

const RANK: Record<AdvisorStatus, number> = { green: 0, yellow: 1, red: 2 }

/** The worse of two statuses. */
export function worseStatus(first: AdvisorStatus, second: AdvisorStatus): AdvisorStatus {
  return RANK[first] >= RANK[second] ? first : second
}

/** Whether a status is at least as good as another: green is better than yellow. */
export function statusAtLeast(status: AdvisorStatus, bar: AdvisorStatus): boolean {
  return RANK[status] <= RANK[bar]
}

const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`

/**
 * What the flight measured: what went through each NAT Gateway, and each instance's CPU
 * minute by minute. With a crowd, the crowd's numbers are the flight's: the named
 * Cloudlings in it are its regulars, already counted among its kites. Without one, the
 * named kites' own journeys are. An instance a load balancer sends nothing to, in a
 * minute, idles at 0% then.
 */
export function advisorUsage(
  authoredScene: Scene,
  runs: { result: FlowResult }[],
  crowd: CrowdRecord | null,
): AdvisorUsage {
  const scene = expandAutoScalingGroups(authoredScene)
  const natCarried: Record<string, number> = {}
  for (const nat of resourcesOfKind(scene, 'nat-gateway')) natCarried[nat.id] = 0
  const carry = (id: string, count: number) => {
    natCarried[id] = (natCarried[id] ?? 0) + count
  }
  if (!crowd) {
    for (const run of runs) for (const id of natGatewaysCrossed(scene, run.result)) carry(id, 1)
    return { natCarried, cpu: null }
  }
  const cpu: Record<string, number[]> = {}
  for (const instance of resourcesOfKind(scene, 'ec2-instance')) cpu[instance.id] = []
  for (const tick of crowd.ticks) {
    for (const entry of tick.natCarried) carry(entry.natGatewayId, entry.kites)
    for (const [id, minutes] of Object.entries(cpu)) {
      // A group's instances are "asg#1", "asg#2"…; the tick counts them under the group.
      const owner = id.split('#')[0] ?? id
      const serving = tick.serving.some((entry) => entry.resourceId === owner)
      minutes.push(serving ? tick.cpuPercent : 0)
    }
  }
  return { natCarried, cpu }
}

function inactiveNatGateways(scene: Scene, usage: AdvisorUsage): AdvisorCheck {
  const findings = resourcesOfKind(scene, 'nat-gateway').map((nat): AdvisorFinding => {
    const carried = usage.natCarried[nat.id] ?? 0
    return carried === 0
      ? {
          resourceIds: [nat.id],
          status: 'yellow',
          text: `"${nat.name}" processed nothing in the last flight. It is charged for every hour it exists, whether or not it carries anything.`,
        }
      : {
          resourceIds: [nat.id],
          status: 'green',
          text: `"${nat.name}" carried ${plural(carried, 'connection')} in the last flight.`,
        }
  })
  return {
    id: 'inactive-nat-gateways',
    name: 'Inactive NAT Gateways',
    category: 'cost-optimization',
    status: findings.reduce<AdvisorStatus>(
      (worst, each) => worseStatus(worst, each.status),
      'green',
    ),
    findings,
    action:
      'Delete a NAT Gateway that nothing has used for 30 days, unless something still needs it to reach outside the VPC.',
  }
}

function lowUtilizationInstances(scene: Scene, usage: AdvisorUsage): AdvisorCheck {
  const findings: AdvisorFinding[] = []
  // With no CPU figures (no crowd flew), there is nothing to judge.
  if (usage.cpu) {
    for (const instance of resourcesOfKind(scene, 'ec2-instance')) {
      const days = (usage.cpu[instance.id] ?? []).slice(-DAYS_JUDGED)
      if (days.length === 0) continue
      const low = days.filter((percent) => percent <= LOW_UTILIZATION_CPU).length
      const average = Math.round(days.reduce((sum, percent) => sum + percent, 0) / days.length)
      findings.push(
        low >= LOW_UTILIZATION_DAYS
          ? {
              resourceIds: [instance.id],
              status: 'yellow',
              text: `"${instance.name}" (${instance.size}) ran at ${LOW_UTILIZATION_CPU}% CPU or less on ${low} of the flight's ${plural(days.length, 'minute')}: ${average}% on average.`,
            }
          : {
              resourceIds: [instance.id],
              status: 'green',
              text: `"${instance.name}" (${instance.size}) averaged ${average}% CPU in the last flight.`,
            },
      )
    }
  }
  return {
    id: 'low-utilization-ec2',
    name: 'Low utilization Amazon EC2 instances',
    category: 'cost-optimization',
    status: findings.reduce<AdvisorStatus>(
      (worst, each) => worseStatus(worst, each.status),
      'green',
    ),
    findings,
    action:
      'Manage the number and size of your instances: stop or terminate those with low utilization, scale how many there are with Auto Scaling, or choose a smaller size.',
  }
}

function availabilityZoneBalance(scene: Scene): AdvisorCheck {
  const counts = new Map<AvailabilityZone, string[]>()
  for (const instance of resourcesOfKind(scene, 'ec2-instance')) {
    const zone = scene.subnets.find((subnet) => subnet.id === instance.subnetId)?.availabilityZone
    if (zone) counts.set(zone, [...(counts.get(zone) ?? []), instance.id])
  }
  const zones = [...counts.entries()].sort(([first], [second]) => first.localeCompare(second))
  const ids = zones.flatMap(([, each]) => each)
  const tally = zones.map(([zone, each]) => `${each.length} in AZ ${zone}`).join(' and ')
  let finding: AdvisorFinding | null = null
  if (zones.length === 1) {
    finding = {
      resourceIds: ids,
      status: 'red',
      text: `Every instance is in Availability Zone ${zones[0]?.[0]}: ${plural(ids.length, 'instance')}, and none anywhere else. If that zone fails, they all go with it.`,
    }
  } else if (zones.length > 1) {
    const sizes = zones.map(([, each]) => each.length)
    const highest = Math.max(...sizes)
    const uneven = (highest - Math.min(...sizes)) / highest > 0.2
    finding = uneven
      ? {
          resourceIds: ids,
          status: 'yellow',
          text: `Instances in several zones, unevenly: ${tally}.`,
        }
      : { resourceIds: ids, status: 'green', text: `Instances spread evenly: ${tally}.` }
  }
  return {
    id: 'ec2-az-balance',
    name: 'Amazon EC2 Availability Zone Balance',
    category: 'fault-tolerance',
    status: finding?.status ?? 'green',
    findings: finding ? [finding] : [],
    action:
      'Balance your EC2 instances evenly across several Availability Zones: launch them there yourself, or let Auto Scaling do it.',
  }
}

function bucketPermissions(scene: Scene): AdvisorCheck {
  const findings = resourcesOfKind(scene, 's3-bucket').map((bucket): AdvisorFinding => {
    const open = hasPublicStatement(bucket)
    if (open && !bucket.blockPublicAccess)
      return {
        resourceIds: [bucket.id],
        status: 'red',
        text: `"${bucket.name}" has a bucket policy allowing public access, and Block Public Access is off: anyone can use what it allows.`,
      }
    if (open)
      return {
        resourceIds: [bucket.id],
        status: 'yellow',
        text: `"${bucket.name}" has a bucket policy allowing public access. Block Public Access overrides it, so nobody outside the account gets in.`,
      }
    if (!bucket.blockPublicAccess)
      return {
        resourceIds: [bucket.id],
        status: 'yellow',
        text: `"${bucket.name}" allows no public access, but Block Public Access is off: one policy change would open it.`,
      }
    return {
      resourceIds: [bucket.id],
      status: 'green',
      text: `"${bucket.name}" allows no public access, and Block Public Access is on: an anonymous request is refused.`,
    }
  })
  return {
    id: 's3-bucket-permissions',
    name: 'Amazon S3 Bucket Permissions',
    category: 'security',
    status: findings.reduce<AdvisorStatus>(
      (worst, each) => worseStatus(worst, each.status),
      'green',
    ),
    findings,
    action:
      'If a bucket allows open access, decide whether it truly needs it. Otherwise restrict it to its owner or named users, and turn on Block Public Access.',
  }
}

/** The four checks: the two for cost, then fault tolerance, then security. */
export function trustedAdvisor(authoredScene: Scene, usage: AdvisorUsage): AdvisorCheck[] {
  const scene = expandAutoScalingGroups(authoredScene)
  return [
    inactiveNatGateways(scene, usage),
    lowUtilizationInstances(scene, usage),
    availabilityZoneBalance(scene),
    bucketPermissions(scene),
  ]
}
