// scoreScene: the least-privilege star. Does anything open more than the level needs?
//
// "Needs" is measured, not guessed. A friendly kite's trace records, at each step, every
// rule and statement that would have allowed it on its own (`TraceStep.allowedBy`): a
// network ACL's allow rules that match before any matching deny, every matching rule of
// the security groups, every allow statement that applies. Each of those is needed. A
// rule the player may edit is a finding if it allowed nothing a friendly kite did, or if
// it is wider than everything it allowed.
//
// Which rule decided (the first match, which the trace shows) does not matter here: two
// scenes that allow the same traffic get the same verdict, whatever the rule numbers or
// the order of the rules (ADR 0041). A rule that only repeats another opens nothing more,
// so it costs no star; tidy.ts notes it instead.

import { cidrContains } from './address'
import { resourcesOfKind, type Scene } from './model'
import { describeNetworkAclRule } from './networkAcls'
import { PORT_OPTIONS } from './ports'
import type { FlowRun } from './predicates'
import { hasPublicStatement } from './s3'
import { describeSecurityGroupPeer, describeSecurityGroupRule } from './securityGroups'
import type { RuleMatch } from './trace'

/** Which rule or statement of its subject a finding or a tidy-up note is about. */
export type RuleRef =
  | { kind: 'nacl-rule'; direction: 'inbound' | 'outbound'; number: number }
  | { kind: 'security-group-rule'; direction: 'inbound' | 'outbound'; index: number }
  | { kind: 'role-statement'; index: number }
  | { kind: 'bucket-statement'; index: number }

export function sameRule(first: RuleRef, second: RuleRef): boolean {
  if (first.kind === 'nacl-rule')
    return (
      second.kind === 'nacl-rule' &&
      first.direction === second.direction &&
      first.number === second.number
    )
  if (first.kind === 'security-group-rule')
    return (
      second.kind === 'security-group-rule' &&
      first.direction === second.direction &&
      first.index === second.index
    )
  return first.kind === second.kind && first.index === second.index
}

export type Finding = {
  /** The security group, network ACL, role or bucket the finding is about. */
  subjectId: string
  message: string
  /** The rule or statement it is about, when it is about one. */
  rule?: RuleRef
}

function matchesUsedByFriendlyKites(runs: FlowRun[]): RuleMatch[] {
  return runs
    .filter((run) => run.flow.intent === 'legitimate' && run.result.outcome === 'delivered')
    .flatMap((run) => [...run.result.trace, ...(run.result.responseTrace ?? [])])
    .flatMap((step) => step.allowedBy ?? (step.matched ? [step.matched] : []))
}

export type ScoringOptions = {
  /**
   * Judge security groups' outbound rules too (Levels 10 on, ADR 0024). Earlier levels
   * keep AWS's default "all traffic out" rule, which would otherwise always be a finding.
   */
  judgeOutbound?: boolean
  /**
   * Rules the night's pipeline relied on (Level 11, pipeline.ts): a Lambda function's
   * execution role is used there, not by any kite.
   */
  pipelineMatches?: RuleMatch[]
}

/**
 * `lockedIds` are things the level does not let the player change; they are
 * never reported, because the player could not fix them.
 */
export function scoreScene(
  scene: Scene,
  runs: FlowRun[],
  lockedIds: string[],
  options: ScoringOptions = {},
): Finding[] {
  const findings: Finding[] = []
  const used = [...matchesUsedByFriendlyKites(runs), ...(options.pipelineMatches ?? [])]
  const editable = (id: string) => !lockedIds.includes(id)
  const securityGroupMatches = (
    groupId: string,
    direction: 'inbound' | 'outbound',
    index: number,
  ) =>
    used.filter(
      (match) =>
        match.kind === 'security-group-rule' &&
        match.securityGroupId === groupId &&
        match.direction === direction &&
        match.index === index,
    )

  // Security groups worn by an internet-facing load balancer, or by an instance with a
  // public address (a bastion host), legitimately face the internet.
  const internetFacingGroupIds = new Set([
    ...resourcesOfKind(scene, 'load-balancer')
      .filter((loadBalancer) => loadBalancer.scheme === 'internet-facing')
      .flatMap((loadBalancer) => loadBalancer.securityGroupIds),
    ...resourcesOfKind(scene, 'ec2-instance')
      .filter((instance) => instance.publicAddress === true)
      .flatMap((instance) => instance.securityGroupIds),
  ])

  for (const group of scene.securityGroups.filter((candidate) => editable(candidate.id))) {
    group.inbound.forEach((rule, index) => {
      const words = describeSecurityGroupRule(scene, rule, 'inbound')
      const about = {
        subjectId: group.id,
        rule: { kind: 'security-group-rule', direction: 'inbound', index } as const,
      }
      if (securityGroupMatches(group.id, 'inbound', index).length === 0) {
        findings.push({
          ...about,
          message: `Security group "${group.name}" has an inbound rule that no friendly kite needs: ${words}.`,
        })
      } else if (rule.ports === 'all') {
        findings.push({
          ...about,
          message: `Security group "${group.name}" allows all traffic in from ${describeSecurityGroupPeer(scene, rule.peer)} where one port would do.`,
        })
      } else if (rule.peer.kind !== 'security-group' && !internetFacingGroupIds.has(group.id)) {
        // Nothing outside the VPC can reach this resource, so an address range is
        // wider than needed: naming the sender's security group is exact.
        findings.push({
          ...about,
          message: `Security group "${group.name}" lets in ${words}, a whole address range, but only another tier talks to it: name that tier's security group instead.`,
        })
      }
    })
  }

  // Outbound rules, in levels that judge them (ADR 0024). AWS recommends a load
  // balancer's group allow out only to its targets' group, on the listener and health
  // check ports; a group whose resource only answers (a mount target) needs no outbound
  // rule, because security groups are stateful.
  if (options.judgeOutbound) {
    for (const group of scene.securityGroups.filter((candidate) => editable(candidate.id))) {
      group.outbound.forEach((rule, index) => {
        const words = describeSecurityGroupRule(scene, rule, 'outbound')
        const relying = securityGroupMatches(group.id, 'outbound', index)
        const about = {
          subjectId: group.id,
          rule: { kind: 'security-group-rule', direction: 'outbound', index } as const,
        }
        if (relying.length === 0) {
          findings.push({
            ...about,
            message: `Security group "${group.name}" has an outbound rule that no friendly kite needs: ${words}. Security groups are stateful: replies need no outbound rule.`,
          })
        } else if (rule.ports === 'all') {
          findings.push({
            ...about,
            message: `Security group "${group.name}" allows all traffic out to ${describeSecurityGroupPeer(scene, rule.peer)} where one port would do.`,
          })
        } else if (
          rule.peer.kind !== 'security-group' &&
          relying.every(
            (match) => match.kind === 'security-group-rule' && match.peerWearsGroups === true,
          )
        ) {
          findings.push({
            ...about,
            message: `Security group "${group.name}" sends ${words}, a whole address range, but only ever to another tier: name that tier's security group instead.`,
          })
        } else if (
          rule.peer.kind !== 'security-group' &&
          rule.peer.kind !== 'prefix-list' &&
          relying.every(
            (match) => match.kind === 'security-group-rule' && match.peerService === 's3',
          )
        ) {
          // AWS recommends naming the S3 prefix list for traffic to S3, not a range:
          // https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html
          findings.push({
            ...about,
            message: `Security group "${group.name}" sends ${PORT_OPTIONS[rule.ports].label} to ${rule.peer.kind === 'anywhere' ? 'anywhere on the internet' : `a whole address range (${rule.peer.cidr})`}, but only ever to Amazon S3: name Amazon S3's prefix list instead, which AWS keeps up to date.`,
          })
        }
      })
    }
  }

  // Network ACLs the player may edit (not the VPC's default one): every allow rule should
  // let through something a visitor's kite needs, none should open all traffic, and none
  // open to anywhere should carry only traffic that stays inside the VPC. Deny rules only
  // ever narrow, so they are never a finding.
  for (const acl of scene.networkAcls.filter(
    (candidate) => editable(candidate.id) && !candidate.isDefault,
  )) {
    for (const direction of ['inbound', 'outbound'] as const) {
      for (const rule of acl[direction]) {
        if (rule.action !== 'allow') continue
        const covered = used.flatMap((match) =>
          match.kind === 'nacl-rule' &&
          match.networkAclId === acl.id &&
          match.direction === direction &&
          match.number === rule.number
            ? [match]
            : [],
        )
        const way = direction === 'inbound' ? 'in' : 'out'
        const about = {
          subjectId: acl.id,
          rule: { kind: 'nacl-rule', direction, number: rule.number } as const,
        }
        if (covered.length === 0) {
          // "150: allow SSH 22 from anywhere" → "rule 150 (SSH 22 from anywhere)".
          const words = describeNetworkAclRule(rule, direction).replace(
            /^(\d+): allow (.*)$/,
            'rule $1 ($2)',
          )
          findings.push({
            ...about,
            message: `Network ACL "${acl.name}" has an ${direction} allow rule that no visitor's kite needs: ${words}.`,
          })
        } else if (rule.ports === 'all') {
          findings.push({
            ...about,
            message: `Network ACL "${acl.name}" allows all traffic ${way} (rule ${rule.number}) where one port range would do.`,
          })
        } else if (
          rule.peer.kind === 'anywhere' &&
          covered.every((match) => cidrContains(scene.vpc.cidr, match.peerIp))
        ) {
          findings.push({
            ...about,
            message:
              direction === 'inbound'
                ? `Network ACL "${acl.name}" rule ${rule.number} lets in ${PORT_OPTIONS[rule.ports].label} from anywhere, but everything it lets in comes from inside the VPC: name the VPC's range (${scene.vpc.cidr}) instead.`
                : `Network ACL "${acl.name}" rule ${rule.number} lets out ${PORT_OPTIONS[rule.ports].label} to anywhere, but everything it lets out goes to an address inside the VPC: name the VPC's range (${scene.vpc.cidr}) instead.`,
          })
        }
      }
    }
  }

  const nameOf = (id: string) =>
    id === '*'
      ? 'every resource (*)'
      : `"${scene.resources.find((resource) => resource.id === id)?.name ?? id}"`
  for (const role of resourcesOfKind(scene, 'iam-role').filter((candidate) =>
    editable(candidate.id),
  )) {
    role.statements.forEach((statement, index) => {
      if (statement.effect !== 'allow') return
      const about = { subjectId: role.id, rule: { kind: 'role-statement', index } as const }
      if (statement.resource === '*') {
        findings.push({
          ...about,
          message: `Role "${role.name}" grants ${statement.actions.join(', ')} on every resource (*). Name the one it uses.`,
        })
      }
      for (const action of statement.actions) {
        const relied = used.some(
          (match) =>
            match.kind === 'role-statement' &&
            match.roleId === role.id &&
            match.index === index &&
            match.action === action,
        )
        if (!relied) {
          findings.push({
            ...about,
            message: `Role "${role.name}" allows ${action} on ${nameOf(statement.resource)}, which the application never uses.`,
          })
        }
      }
    })
  }

  for (const bucket of resourcesOfKind(scene, 's3-bucket').filter((candidate) =>
    editable(candidate.id),
  )) {
    if (bucket.dataClass === 'sensitive' && !bucket.blockPublicAccess) {
      findings.push({
        subjectId: bucket.id,
        message: `Bucket "${bucket.name}" holds sensitive data but has Block Public Access switched off.`,
      })
    }
    if (bucket.dataClass === 'sensitive' && hasPublicStatement(bucket)) {
      findings.push({
        subjectId: bucket.id,
        message: `The policy of bucket "${bucket.name}" grants access to everyone.`,
      })
    }
    // Statements admitting a CloudFront distribution (Level 12): each action should be one
    // a viewer's request relied on. AWS has the distribution read single files
    // (s3:GetObject) and recommends against public listing.
    // https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html
    bucket.policy.forEach((statement, index) => {
      const principal = statement.principal
      if (statement.effect !== 'allow' || principal.kind !== 'distribution') return
      const distribution = scene.resources.find((each) => each.id === principal.distributionId)
      for (const action of statement.actions) {
        const relied = used.some(
          (match) =>
            match.kind === 'bucket-statement' &&
            match.bucketId === bucket.id &&
            match.index === index &&
            match.action === action,
        )
        if (!relied) {
          findings.push({
            subjectId: bucket.id,
            rule: { kind: 'bucket-statement', index },
            message: `The policy of bucket "${bucket.name}" allows ${action} to the distribution "${distribution?.name ?? principal.distributionId}", which no viewer needs.${action === 's3:List' ? " Listing shows every file's name: viewers only ever ask for one file." : ''}`,
          })
        }
      }
    })
  }

  return findings
}
