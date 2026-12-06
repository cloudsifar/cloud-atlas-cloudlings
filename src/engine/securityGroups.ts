// Security groups: stateful, allow-only firewalls worn by individual resources.

import { cidrPeerContains, describeCidrPeer } from './address'
import {
  requireSecurityGroup,
  type PrefixListService,
  type Scene,
  type SecurityGroupPeer,
} from './model'
import { describePort, PORT_OPTIONS, portOptionCovers } from './ports'
import type { CheckOutcome } from './trace'

/** The other end of the connection, as a security group sees it. */
export type ConnectionPeer = {
  ip: string
  /** The security groups the peer wears (empty for anything outside the VPC). */
  securityGroupIds: string[]
  /** An AWS service whose prefix list holds the peer's address (Amazon S3). */
  service?: PrefixListService
  /** For explanations, e.g. 'the load balancer' or 'the Cloudling at 203.0.113.10'. */
  description: string
}

function peerMatches(rulePeer: SecurityGroupPeer, peer: ConnectionPeer): boolean {
  // "Another security group" means: any resource wearing that group.
  if (rulePeer.kind === 'security-group') {
    return peer.securityGroupIds.includes(rulePeer.securityGroupId)
  }
  // A prefix list holds the service's published ranges: it covers the service, whether
  // the traffic goes by a gateway endpoint or a NAT gateway, and nothing else.
  if (rulePeer.kind === 'prefix-list') return peer.service === rulePeer.service
  return cidrPeerContains(rulePeer, peer.ip)
}

export const PREFIX_LIST_NAMES: Record<PrefixListService, string> = {
  s3: "Amazon S3's prefix list",
}

function describePeer(scene: Scene, rulePeer: SecurityGroupPeer): string {
  if (rulePeer.kind === 'security-group')
    return `security group "${requireSecurityGroup(scene, rulePeer.securityGroupId).name}"`
  if (rulePeer.kind === 'prefix-list') return PREFIX_LIST_NAMES[rulePeer.service]
  return describeCidrPeer(rulePeer)
}

/**
 * AWS behaviour modelled: a security group holds allow rules only. All rules of
 * all groups on the resource are evaluated together (order is irrelevant); the
 * connection is allowed if any one rule matches, and denied if none does.
 * With no rules in the given direction, everything in that direction is denied.
 *
 * Statefulness is not decided here: the flow evaluator simply never calls this
 * for return traffic, because return traffic of an allowed connection is always allowed.
 */
export function evaluateSecurityGroups(
  scene: Scene,
  securityGroupIds: string[],
  direction: 'inbound' | 'outbound',
  peer: ConnectionPeer,
  port: number,
): CheckOutcome {
  for (const id of securityGroupIds) {
    const group = requireSecurityGroup(scene, id)
    const rules = group[direction]
    const index = rules.findIndex(
      (rule) => portOptionCovers(rule.ports, port) && peerMatches(rule.peer, peer),
    )
    const rule = rules[index]
    if (rule) {
      const preposition = direction === 'inbound' ? 'from' : 'to'
      return {
        result: 'pass',
        ruleRef: `${group.name}: allow ${PORT_OPTIONS[rule.ports].label} ${preposition} ${describePeer(scene, rule.peer)}`,
        matched: {
          kind: 'security-group-rule',
          securityGroupId: id,
          direction,
          index,
          peerWearsGroups: peer.securityGroupIds.length > 0,
          ...(peer.service ? { peerService: peer.service } : {}),
        },
        explanation: `Security group "${group.name}" has a rule allowing ${PORT_OPTIONS[rule.ports].label} ${preposition} ${describePeer(scene, rule.peer)}, which covers ${peer.description}.`,
      }
    }
  }
  const names = securityGroupIds.map((id) => `"${requireSecurityGroup(scene, id).name}"`).join(', ')
  const preposition = direction === 'inbound' ? 'from' : 'to'
  return {
    result: 'fail',
    ruleRef: 'no matching allow rule',
    refusedBy: { securityGroupIds: [...securityGroupIds], direction },
    explanation:
      securityGroupIds.length === 0
        ? `No security group is attached, so nothing is allowed ${direction}.`
        : `Security group ${names} has no ${direction} rule allowing ${describePort(port)} ${preposition} ${peer.description}. Security groups only allow; anything not allowed is refused.${
            peer.service && direction === 'outbound'
              ? ` A role decides whether ${peer.description} accepts the request; the security group decides whether it may leave the instance at all. A group's default outbound rule allows everything, but this one's rules have been narrowed, so it needs one to ${PREFIX_LIST_NAMES[peer.service]}, which AWS keeps up to date.`
              : ''
          }`,
  }
}
