// scoreScene: the least-privilege star. Does anything open more than the level needs?
//
// "Needs" is measured, not guessed: the rules and statements that the friendly
// kites actually relied on are read from their traces (`TraceStep.matched`).
// Anything the player may edit that was not relied on, or is wider than the
// traffic that relied on it, is reported as a finding.

import { resourcesOfKind, type Scene } from './model'
import { hasPublicStatement } from './s3'
import type { FlowRun } from './predicates'
import type { RuleMatch } from './trace'

export type Finding = {
  /** The security group, network ACL, role or bucket the finding is about. */
  subjectId: string
  message: string
}

function matchesUsedByFriendlyKites(runs: FlowRun[]): RuleMatch[] {
  return runs
    .filter((run) => run.flow.intent === 'legitimate' && run.result.outcome === 'delivered')
    .flatMap((run) => [...run.result.trace, ...(run.result.responseTrace ?? [])])
    .map((step) => step.matched)
    .filter((match): match is RuleMatch => match !== undefined)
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
      const relied = used.some(
        (match) =>
          match.kind === 'security-group-rule' &&
          match.securityGroupId === group.id &&
          match.direction === 'inbound' &&
          match.index === index,
      )
      if (!relied) {
        findings.push({
          subjectId: group.id,
          message: `Security group "${group.name}" has an inbound rule that no friendly kite needs.`,
        })
      } else if (rule.ports === 'all') {
        findings.push({
          subjectId: group.id,
          message: `Security group "${group.name}" allows all traffic where one port would do.`,
        })
      } else if (rule.peer.kind !== 'security-group' && !internetFacingGroupIds.has(group.id)) {
        // Nothing outside the VPC can reach this resource, so an address range is
        // wider than needed: naming the sender's security group is exact.
        findings.push({
          subjectId: group.id,
          message: `Security group "${group.name}" allows a whole address range. Only another tier talks to it, so name that tier's security group instead.`,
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
        const relying = used.filter(
          (match) =>
            match.kind === 'security-group-rule' &&
            match.securityGroupId === group.id &&
            match.direction === 'outbound' &&
            match.index === index,
        )
        if (relying.length === 0) {
          findings.push({
            subjectId: group.id,
            message: `Security group "${group.name}" has an outbound rule that no friendly kite needs. Security groups are stateful: replies need no outbound rule.`,
          })
        } else if (rule.ports === 'all') {
          findings.push({
            subjectId: group.id,
            message: `Security group "${group.name}" allows all traffic out where one port would do.`,
          })
        } else if (
          rule.peer.kind !== 'security-group' &&
          relying.every(
            (match) => match.kind === 'security-group-rule' && match.peerWearsGroups === true,
          )
        ) {
          findings.push({
            subjectId: group.id,
            message: `Security group "${group.name}" sends to a whole address range, but only ever to another tier: name that tier's security group instead.`,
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
            subjectId: group.id,
            message: `Security group "${group.name}" sends to ${rule.peer.kind === 'anywhere' ? 'anywhere on the internet' : 'a whole address range'}, but only ever to Amazon S3: name Amazon S3's prefix list instead, which AWS keeps up to date.`,
          })
        }
      })
    }
  }

  // Network ACLs the player may edit (not the VPC's default one): every allow rule
  // should be one a visitor's kite relied on, and none should open all traffic. Deny
  // rules only ever narrow, so they are never a finding.
  for (const acl of scene.networkAcls.filter(
    (candidate) => editable(candidate.id) && !candidate.isDefault,
  )) {
    for (const direction of ['inbound', 'outbound'] as const) {
      for (const rule of acl[direction]) {
        if (rule.action !== 'allow') continue
        const relied = used.some(
          (match) =>
            match.kind === 'nacl-rule' &&
            match.networkAclId === acl.id &&
            match.direction === direction &&
            match.number === rule.number,
        )
        if (!relied) {
          findings.push({
            subjectId: acl.id,
            message: `Network ACL "${acl.name}" has an ${direction} allow rule (${rule.number}) that no visitor's kite needs.`,
          })
        } else if (rule.ports === 'all') {
          findings.push({
            subjectId: acl.id,
            message: `Network ACL "${acl.name}" allows all traffic ${direction === 'inbound' ? 'in' : 'out'} (rule ${rule.number}) where one port range would do.`,
          })
        }
      }
    }
  }

  for (const role of resourcesOfKind(scene, 'iam-role').filter((candidate) =>
    editable(candidate.id),
  )) {
    role.statements.forEach((statement, index) => {
      if (statement.effect !== 'allow') return
      if (statement.resource === '*') {
        findings.push({
          subjectId: role.id,
          message: `Role "${role.name}" grants access to every resource (*). Name the one it uses.`,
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
            subjectId: role.id,
            message: `Role "${role.name}" allows ${action}, which the application never uses.`,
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
            message: `The policy of bucket "${bucket.name}" allows ${action} to the distribution "${distribution?.name ?? principal.distributionId}", which no viewer needs.${action === 's3:List' ? " Listing shows every file's name: viewers only ever ask for one file." : ''}`,
          })
        }
      }
    })
  }

  return findings
}
