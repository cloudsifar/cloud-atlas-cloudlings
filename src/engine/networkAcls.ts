// Network ACLs: stateless, ordered allow/deny lists on the boundary of a subnet.

import { cidrPeerContains, describeCidrPeer } from './address'
import type { NetworkAcl, NetworkAclRule } from './model'
import { describePort, PORT_OPTIONS, portOptionCovers } from './ports'
import type { CheckOutcome, RuleMatch } from './trace'

/**
 * AWS's default quota of rules in each direction of a network ACL, the final `*` rule
 * included, so 19 numbered rules each way. An account can ask for up to 40, though AWS
 * warns that network performance might be impacted; the game keeps every account at the
 * default.
 * https://docs.aws.amazon.com/general/latest/gr/vpc-service.html
 */
export const NETWORK_ACL_RULE_QUOTA = 20

/**
 * AWS behaviour modelled: rules are evaluated in ascending rule-number order and
 * the first rule that matches decides, whether it allows or denies. If no
 * numbered rule matches, the final '*' rule denies. Inbound and outbound lists
 * are separate and each packet is judged on its own, so a reply needs its own
 * rule (NACLs are stateless).
 *
 * `peerIp` is the packet's source for inbound checks and its destination for outbound checks.
 *
 * When an allow decides, `allowedBy` lists every allow rule that would have let the packet
 * through on its own: those matching before the first matching deny. A later allow only
 * repeats what the first one did, but it covers the packet too (ADR 0041).
 */
export function evaluateNetworkAcl(
  acl: NetworkAcl,
  direction: 'inbound' | 'outbound',
  peerIp: string,
  port: number,
): CheckOutcome {
  const ordered = [...acl[direction]].sort((first, second) => first.number - second.number)
  const matching = ordered.filter(
    (candidate) =>
      portOptionCovers(candidate.ports, port) && cidrPeerContains(candidate.peer, peerIp),
  )
  const rule = matching[0]
  const preposition = direction === 'inbound' ? 'from' : 'to'
  if (!rule) {
    return {
      result: 'fail',
      ruleRef: 'NACL rule * (deny)',
      explanation: `Network ACL "${acl.name}" has no ${direction} rule matching ${describePort(port)} ${preposition} ${peerIp}, so the final * rule denies it.`,
    }
  }
  const summary = `${rule.action} ${PORT_OPTIONS[rule.ports].label} ${preposition} ${describeCidrPeer(rule.peer)}`
  const match = (number: number): RuleMatch => ({
    kind: 'nacl-rule',
    networkAclId: acl.id,
    direction,
    number,
    peerIp,
  })
  const firstDeny = matching.findIndex((candidate) => candidate.action === 'deny')
  const allowing = firstDeny < 0 ? matching : matching.slice(0, firstDeny)
  return {
    result: rule.action === 'allow' ? 'pass' : 'fail',
    ruleRef: `NACL rule ${rule.number} (${rule.action})`,
    matched: match(rule.number),
    ...(rule.action === 'allow' ? { allowedBy: allowing.map((each) => match(each.number)) } : {}),
    explanation: `Network ACL "${acl.name}" ${direction} rule ${rule.number} is the first to match: ${summary}.`,
  }
}

/** A network ACL rule as its card lists it, e.g. `150: allow Ephemeral 1024–65535 from anywhere`. */
export function describeNetworkAclRule(
  rule: NetworkAclRule,
  direction: 'inbound' | 'outbound',
): string {
  const preposition = direction === 'inbound' ? 'from' : 'to'
  const peer = rule.peer.kind === 'anywhere' ? 'anywhere' : rule.peer.cidr
  return `${rule.number}: ${rule.action} ${PORT_OPTIONS[rule.ports].label} ${preposition} ${peer}`
}
