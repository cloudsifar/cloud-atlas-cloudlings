// tidyUpNotes: rules that only repeat another rule. They cost no star (ADR 0041).
//
// A rule that another rule already covers opens nothing more: removing it changes nothing
// any kite can do, so the least-privilege star has nothing to say about it. It is still
// worth knowing, above all in a network ACL, where a rule numbered after a broader one is
// never read: "As soon as a rule matches traffic, it's applied regardless of any
// higher-numbered rule that might contradict it."
// https://docs.aws.amazon.com/vpc/latest/userguide/nacl-rules.html
//
// Pure and static: the notes read the rules alone, not the kites.

import { cidrPeerCovers } from './address'
import { resourcesOfKind, type Scene, type SecurityGroupPeer } from './model'
import { portOptionContains } from './ports'
import { sameRule, type Finding, type RuleRef } from './scoring'
import { describeSecurityGroupRule } from './securityGroups'

export type TidyNote = {
  /** The network ACL, security group or role the note is about. */
  subjectId: string
  message: string
  /** The rule that adds nothing. */
  rule: RuleRef
  /** The rule that already covers it. */
  coveredBy: RuleRef
}

/**
 * Does one rule's other end hold everything another's does? A group reference only holds
 * the same group: an address range that happens to contain a tier is the wider rule, which
 * scoring judges, so a note never suggests dropping the group rule for the range.
 */
function securityGroupPeerCovers(outer: SecurityGroupPeer, inner: SecurityGroupPeer): boolean {
  if (outer.kind === 'security-group' || inner.kind === 'security-group')
    return (
      outer.kind === 'security-group' &&
      inner.kind === 'security-group' &&
      outer.securityGroupId === inner.securityGroupId
    )
  if (outer.kind === 'prefix-list' || inner.kind === 'prefix-list')
    return (
      outer.kind === 'prefix-list' &&
      inner.kind === 'prefix-list' &&
      outer.service === inner.service
    )
  return cidrPeerCovers(outer, inner)
}

/**
 * Of two rules that cover each other (the same rule twice), the later one is the repeat.
 * Otherwise a rule is noted when another covers it.
 */
function coveringIndex<T>(items: T[], index: number, covers: (outer: T, inner: T) => boolean) {
  const item = items[index] as T
  return items.findIndex(
    (other, otherIndex) =>
      otherIndex !== index && covers(other, item) && !(covers(item, other) && otherIndex > index),
  )
}

/**
 * `lockedIds` are never noted: the player could not change them. Nor is a rule that a
 * least-privilege finding already names, or that sits inside a rule one does: the wider
 * rule is the one to fix first, and the note would only point the other way.
 */
export function tidyUpNotes(
  scene: Scene,
  lockedIds: string[],
  findings: Finding[] = [],
): TidyNote[] {
  const notes: TidyNote[] = []
  const editable = (id: string) => !lockedIds.includes(id)

  // Network ACLs: a rule is never reached when a lower-numbered rule matches all of its
  // traffic. An allow behind a deny that covers it allows nothing at all; scoring reports
  // that one, as a rule no kite needs.
  for (const acl of scene.networkAcls.filter(
    (candidate) => editable(candidate.id) && !candidate.isDefault,
  )) {
    for (const direction of ['inbound', 'outbound'] as const) {
      const ordered = [...acl[direction]].sort((first, second) => first.number - second.number)
      ordered.forEach((rule, position) => {
        const earlier = ordered
          .slice(0, position)
          .find(
            (candidate) =>
              portOptionContains(candidate.ports, rule.ports) &&
              cidrPeerCovers(candidate.peer, rule.peer),
          )
        if (!earlier || (earlier.action === 'deny' && rule.action === 'allow')) return
        const opening = `Network ACL "${acl.name}": ${direction} rule ${rule.number} is never reached. Rule ${earlier.number} comes first and`
        notes.push({
          subjectId: acl.id,
          rule: { kind: 'nacl-rule', direction, number: rule.number },
          coveredBy: { kind: 'nacl-rule', direction, number: earlier.number },
          message:
            rule.action === 'deny' && earlier.action === 'allow'
              ? `${opening} allows everything ${rule.number} would deny, so ${rule.number} stops nothing: a deny needs a lower number than the allow it is an exception to.`
              : `${opening} already ${rule.action === 'allow' ? 'allows' : 'denies'} everything ${rule.number} would, so removing ${rule.number} changes nothing.`,
        })
      })
    }
  }

  // Security groups: AWS evaluates all of a group's rules together, so a rule inside
  // another of the same group adds nothing.
  for (const group of scene.securityGroups.filter((candidate) => editable(candidate.id))) {
    for (const direction of ['inbound', 'outbound'] as const) {
      const rules = group[direction]
      const covers = (outer: (typeof rules)[number], inner: (typeof rules)[number]) =>
        portOptionContains(outer.ports, inner.ports) &&
        securityGroupPeerCovers(outer.peer, inner.peer)
      rules.forEach((rule, index) => {
        const container = coveringIndex(rules, index, covers)
        const outer = rules[container]
        if (!outer) return
        const words = describeSecurityGroupRule(scene, rule, direction)
        const same = covers(rule, outer)
        notes.push({
          subjectId: group.id,
          rule: { kind: 'security-group-rule', direction, index },
          coveredBy: { kind: 'security-group-rule', direction, index: container },
          message: same
            ? `Security group "${group.name}" has the same ${direction} rule twice: ${words}. Removing one changes nothing.`
            : `Security group "${group.name}" has an ${direction} rule that another already covers: ${words}, inside ${describeSecurityGroupRule(scene, outer, direction)}. Removing it changes nothing.`,
        })
      })
    }
  }

  // Roles: one allow statement is enough, so a statement inside another adds nothing.
  const nameOf = (id: string) =>
    id === '*'
      ? 'every resource (*)'
      : `"${scene.resources.find((resource) => resource.id === id)?.name ?? id}"`
  for (const role of resourcesOfKind(scene, 'iam-role').filter((candidate) =>
    editable(candidate.id),
  )) {
    const statements = role.statements
    const words = (statement: (typeof statements)[number]) =>
      `Allow ${statement.actions.join(', ')} on ${nameOf(statement.resource)}`
    const covers = (outer: (typeof statements)[number], inner: (typeof statements)[number]) =>
      outer.effect === 'allow' &&
      inner.effect === 'allow' &&
      inner.actions.every((action) => outer.actions.includes(action)) &&
      (outer.resource === '*' || outer.resource === inner.resource)
    statements.forEach((statement, index) => {
      if (statement.effect !== 'allow') return
      const container = coveringIndex(statements, index, covers)
      const outer = statements[container]
      if (!outer) return
      notes.push({
        subjectId: role.id,
        rule: { kind: 'role-statement', index },
        coveredBy: { kind: 'role-statement', index: container },
        message: covers(statement, outer)
          ? `Role "${role.name}" has the same statement twice: ${words(statement)}. Removing one changes nothing.`
          : `Role "${role.name}" has a statement that another already covers: ${words(statement)}, inside ${words(outer)}. Removing it changes nothing.`,
      })
    })
  }

  const named = (subjectId: string, rule: RuleRef) =>
    findings.some(
      (finding) =>
        finding.subjectId === subjectId &&
        finding.rule !== undefined &&
        sameRule(finding.rule, rule),
    )
  return notes.filter(
    (note) => !named(note.subjectId, note.rule) && !named(note.subjectId, note.coveredBy),
  )
}
