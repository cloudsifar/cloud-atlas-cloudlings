// Overlapping rules: the least-privilege star judges what a scene allows, not which rule
// happened to decide (ADR 0041). Two scenes that allow the same traffic get the same
// verdict, whatever the rule numbers or the order of the rules; a rule that only repeats
// another costs no star, and is noted instead.
//
// AWS documentation these tests are based on:
// - Network ACL rules are evaluated starting with the lowest numbered rule; as soon as a
//   rule matches traffic, it's applied regardless of any higher-numbered rule that might
//   contradict it. Give a deny a lower number than the allow it is an exception to:
//   https://docs.aws.amazon.com/vpc/latest/userguide/nacl-rules.html
// - Security groups hold allow rules only, and all of a resource's rules are evaluated
//   together, as one set; the order of the rules plays no part:
//   https://docs.aws.amazon.com/vpc/latest/userguide/vpc-security-groups.html
//   https://docs.aws.amazon.com/vpc/latest/userguide/security-group-rules.html
// - IAM: an explicit deny overrides any allow; otherwise one allow in an applicable
//   policy is enough:
//   https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic.html
// - Grant least privilege: only the permissions required to perform a task:
//   https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html#grant-least-privilege

import { describe, expect, it } from 'vitest'
import {
  evaluateFlow,
  evaluateNetworkAcl,
  scoreScene,
  tidyUpNotes,
  type Flow,
  type FlowRun,
  type NetworkAcl,
  type NetworkAclRule,
  type PolicyStatement,
  type Scene,
  type SecurityGroupRule,
} from '../../src/engine'
import { byId, sceneWith, uploadRequest, webRequest } from './fixtures'

/** Every ordering of a short list. */
function orderings<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items]
  return items.flatMap((item, index) =>
    orderings([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [item, ...rest]),
  )
}

const visitorsAndUploads: Flow[] = [
  webRequest({ id: 'g1', sequence: 0 }),
  webRequest({ id: 'g2', sequence: 1 }),
  uploadRequest({ id: 'u1', sequence: 2 }),
  uploadRequest({ id: 'u2', sequence: 3 }),
]
const runs = (scene: Scene, flows = visitorsAndUploads): FlowRun[] =>
  flows.map((flow) => ({ flow, result: evaluateFlow(scene, flow) }))
const everyFriendDelivered = (scene: Scene) =>
  runs(scene).every((run) => run.result.outcome === 'delivered')
const messages = (scene: Scene, locked: string[] = []) =>
  scoreScene(scene, runs(scene), locked).map((finding) => finding.message)
const notes = (scene: Scene, locked: string[] = []) =>
  tidyUpNotes(scene, locked, scoreScene(scene, runs(scene), locked)).map((note) => note.message)

// Level 7's edge: a custom network ACL on both public subnets, as its reference does it.
// Nothing here needs ephemeral ports from the internet: the only replies coming in are
// the web servers', from inside the VPC.
const deny90: NetworkAclRule = {
  number: 90,
  action: 'deny',
  ports: 'all',
  peer: { kind: 'cidr', cidr: '198.51.100.0/24' },
}
const https100: NetworkAclRule = {
  number: 100,
  action: 'allow',
  ports: 'https',
  peer: { kind: 'anywhere' },
}
const vpcReplies200: NetworkAclRule = {
  number: 200,
  action: 'allow',
  ports: 'ephemeral',
  peer: { kind: 'cidr', cidr: '10.0.0.0/16' },
}
const anyReplies = (number: number): NetworkAclRule => ({
  number,
  action: 'allow',
  ports: 'ephemeral',
  peer: { kind: 'anywhere' },
})
const edge = (inbound: NetworkAclRule[], outbound?: NetworkAclRule[]): Scene =>
  sceneWith((s) => {
    const acl: NetworkAcl = {
      id: 'edge',
      name: 'edge-acl',
      inbound,
      outbound: outbound ?? [
        { number: 100, action: 'allow', ports: 'ephemeral', peer: { kind: 'anywhere' } },
        {
          number: 200,
          action: 'allow',
          ports: 'http',
          peer: { kind: 'cidr', cidr: '10.0.0.0/16' },
        },
      ],
    }
    s.networkAcls.push(acl)
    byId(s.subnets, 'public-a').networkAclId = 'edge'
    byId(s.subnets, 'public-b').networkAclId = 'edge'
  })
// The visitors only: the uploads would cross the edge by the NAT gateway, which this edge
// has no rules for, and the app role is not what these tests judge.
const visitors: Flow[] = [
  webRequest({ id: 'g1', sequence: 0 }),
  webRequest({ id: 'g2', sequence: 1 }),
]
const everyVisitorDelivered = (scene: Scene) =>
  runs(scene, visitors).every((run) => run.result.outcome === 'delivered')
const edgeMessages = (scene: Scene) =>
  scoreScene(scene, runs(scene, visitors), ['app-role', 'sg-alb', 'sg-app']).map(
    (finding) => finding.message,
  )
const edgeNotes = (scene: Scene) => {
  const locked = ['app-role', 'sg-alb', 'sg-app']
  return tidyUpNotes(scene, locked, scoreScene(scene, runs(scene, visitors), locked)).map(
    (note) => note.message,
  )
}

describe('a network ACL: every allow rule that would let a kite through on its own is needed', () => {
  it('reports each allow rule matching before the first matching deny, the deciding one first', () => {
    const acl: NetworkAcl = {
      id: 'edge',
      name: 'edge-acl',
      inbound: [anyReplies(150), vpcReplies200, { ...vpcReplies200, number: 250, action: 'deny' }],
      outbound: [],
    }
    const reply = evaluateNetworkAcl(acl, 'inbound', '10.0.11.10', 49152)
    expect(reply.matched).toMatchObject({ number: 150 })
    expect(reply.allowedBy?.map((match) => match.kind === 'nacl-rule' && match.number)).toEqual([
      150, 200,
    ])
    // A deny that matches first stops the packet: no allow rule covers it.
    const denied = evaluateNetworkAcl(
      { ...acl, inbound: [{ ...vpcReplies200, number: 120, action: 'deny' }, anyReplies(150)] },
      'inbound',
      '10.0.11.10',
      49152,
    )
    expect(denied.result).toBe('fail')
    expect(denied.allowedBy).toBeUndefined()
  })

  it('finds nothing to trim in the tight edge, and nothing to tidy', () => {
    const scene = edge([deny90, https100, vpcReplies200])
    expect(everyVisitorDelivered(scene)).toBe(true)
    expect(edgeMessages(scene)).toEqual([])
    expect(edgeNotes(scene)).toEqual([])
  })

  it('judges a broad rule the same whether it is numbered before or after the narrow one', () => {
    // Ephemeral ports from anywhere, where every reply comes from inside the VPC: too wide,
    // at 150 (read before rule 200) just as at 300 (read after it).
    for (const number of [150, 300]) {
      const scene = edge([deny90, https100, vpcReplies200, anyReplies(number)])
      expect(everyVisitorDelivered(scene)).toBe(true)
      expect(edgeMessages(scene)).toEqual([
        `Network ACL "edge-acl" rule ${number} lets in Ephemeral 1024–65535 from anywhere, but everything it lets in comes from inside the VPC: name the VPC's range (10.0.0.0/16) instead.`,
      ])
    }
  })

  it('keeps the broad rule a finding when the narrow one is removed', () => {
    // The old scoring flagged rule 200 here, and removing it earned the star with inbound
    // ephemeral open to the internet.
    const scene = edge([deny90, https100, anyReplies(150)])
    expect(everyVisitorDelivered(scene)).toBe(true)
    expect(edgeMessages(scene)).toHaveLength(1)
    expect(edgeMessages(scene)[0]).toContain('rule 150 lets in Ephemeral 1024–65535 from anywhere')
  })

  it('notes a rule that is never reached once the broad rule is narrowed, at no cost', () => {
    const scene = edge([deny90, https100, { ...vpcReplies200, number: 150 }, vpcReplies200])
    expect(edgeMessages(scene)).toEqual([])
    expect(edgeNotes(scene)).toEqual([
      'Network ACL "edge-acl": inbound rule 200 is never reached. Rule 150 comes first and already allows everything 200 would, so removing 200 changes nothing.',
    ])
  })

  it('hides that note while the rule covering it is itself a finding: the wide rule comes first', () => {
    const scene = edge([deny90, https100, anyReplies(150), vpcReplies200])
    expect(edgeNotes(scene)).toEqual([])
  })

  it('counts nothing for an allow that a lower-numbered deny always beats', () => {
    // The block-listed range may not send HTTPS: rule 90 denies everything from it first.
    const scene = edge([
      deny90,
      https100,
      vpcReplies200,
      {
        number: 300,
        action: 'allow',
        ports: 'https',
        peer: { kind: 'cidr', cidr: '198.51.100.0/24' },
      },
    ])
    expect(edgeMessages(scene)).toEqual([
      `Network ACL "edge-acl" has an inbound allow rule that no visitor's kite needs: rule 300 (HTTPS 443 from 198.51.100.0/24).`,
    ])
    expect(edgeNotes(scene)).toEqual([])
  })

  it('notes a deny numbered after an allow that covers it: it stops nothing', () => {
    const lateDeny: NetworkAclRule = {
      number: 150,
      action: 'deny',
      ports: 'https',
      peer: { kind: 'cidr', cidr: '198.51.100.0/24' },
    }
    const scene = edge([https100, lateDeny, vpcReplies200])
    expect(edgeNotes(scene)).toEqual([
      'Network ACL "edge-acl": inbound rule 150 is never reached. Rule 100 comes first and allows everything 150 would deny, so 150 stops nothing: a deny needs a lower number than the allow it is an exception to.',
    ])
    const doubled = edge([
      deny90,
      { ...deny90, number: 95, ports: 'https' },
      https100,
      vpcReplies200,
    ])
    expect(edgeNotes(doubled)).toEqual([
      'Network ACL "edge-acl": inbound rule 95 is never reached. Rule 90 comes first and already denies everything 95 would, so removing 95 changes nothing.',
    ])
  })

  it('asks for the VPC range when an outbound rule open to anywhere only reaches the VPC', () => {
    const scene = edge(
      [deny90, https100, vpcReplies200],
      [
        { number: 100, action: 'allow', ports: 'ephemeral', peer: { kind: 'anywhere' } },
        { number: 200, action: 'allow', ports: 'http', peer: { kind: 'anywhere' } },
      ],
    )
    expect(everyVisitorDelivered(scene)).toBe(true)
    // Rule 100 carries the replies to the visitors, on the internet: it may stay open.
    expect(edgeMessages(scene)).toEqual([
      `Network ACL "edge-acl" rule 200 lets out HTTP 80 to anywhere, but everything it lets out goes to an address inside the VPC: name the VPC's range (10.0.0.0/16) instead.`,
    ])
  })
})

describe('security groups: one set of rules, in no order', () => {
  const group = (inbound: SecurityGroupRule[]) =>
    sceneWith((s) => (byId(s.securityGroups, 'sg-app').inbound = inbound))
  const fromLoadBalancer: SecurityGroupRule = {
    ports: 'http',
    peer: { kind: 'security-group', securityGroupId: 'sg-alb' },
  }
  const fromVpc: SecurityGroupRule = { ports: 'http', peer: { kind: 'cidr', cidr: '10.0.0.0/16' } }
  const ssh: SecurityGroupRule = { ports: 'ssh', peer: { kind: 'anywhere' } }

  it('reports every matching rule of every group, naming the first in the explanation', () => {
    const scene = group([fromVpc, fromLoadBalancer])
    const step = runs(scene)
      .flatMap((run) => run.result.trace)
      .find(
        (each) =>
          each.check === 'security-group' && each.at.kind === 'resource' && each.at.id === 'app-a',
      )
    expect(
      step?.allowedBy?.map((match) => match.kind === 'security-group-rule' && match.index),
    ).toEqual([0, 1])
  })

  it('gives the same findings in every order of the same rules', () => {
    const verdicts = orderings([fromLoadBalancer, fromVpc, ssh]).map((order) => {
      const scene = group(order)
      expect(everyFriendDelivered(scene)).toBe(true)
      return [...messages(scene)].sort()
    })
    for (const verdict of verdicts) expect(verdict).toEqual(verdicts[0])
    expect(verdicts[0]).toEqual([
      'Security group "app-sg" has an inbound rule that no friendly kite needs: SSH 22 from anywhere (0.0.0.0/0).',
      `Security group "app-sg" lets in HTTP 80 from 10.0.0.0/16, a whole address range, but only another tier talks to it: name that tier's security group instead.`,
    ])
  })

  it('never calls the group rule unneeded because a range listed before it matched first', () => {
    expect(messages(group([fromVpc, fromLoadBalancer])).join(' ')).not.toContain('sg-alb')
  })

  it('notes the same rule twice, and a rule inside a wider one of the same kind', () => {
    const twice = group([fromLoadBalancer, fromLoadBalancer])
    expect(messages(twice)).toEqual([])
    expect(notes(twice)).toEqual([
      'Security group "app-sg" has the same inbound rule twice: HTTP 80 from security group "alb-sg". Removing one changes nothing.',
    ])
    const inside = sceneWith((s) =>
      byId(s.securityGroups, 'sg-alb').inbound.push({
        ports: 'https',
        peer: { kind: 'cidr', cidr: '203.0.113.0/24' },
      }),
    )
    expect(messages(inside)).toEqual([])
    expect(notes(inside)).toEqual([
      'Security group "alb-sg" has an inbound rule that another already covers: HTTPS 443 from 203.0.113.0/24, inside HTTPS 443 from anywhere (0.0.0.0/0). Removing it changes nothing.',
    ])
  })

  it('never notes a group rule as inside an address range: the range is the wider rule', () => {
    expect(notes(group([fromVpc, fromLoadBalancer]))).toEqual([])
  })
})

describe('roles: any one allow statement is enough', () => {
  const statements = (list: PolicyStatement[]) =>
    sceneWith((s) => {
      const role = byId(s.resources, 'app-role')
      if (role.kind === 'iam-role') role.statements = list
    })
  const narrow: PolicyStatement = { effect: 'allow', actions: ['s3:Write'], resource: 'photos' }
  const wide: PolicyStatement = {
    effect: 'allow',
    actions: ['s3:Write', 's3:Delete'],
    resource: '*',
  }

  it('gives the same findings in either order, and never says a used action is unused', () => {
    const verdicts = orderings([narrow, wide]).map((order) => {
      const scene = statements(order)
      expect(everyFriendDelivered(scene)).toBe(true)
      return messages(scene)
    })
    expect(verdicts[1]).toEqual(verdicts[0])
    expect(verdicts[0]).toEqual([
      'Role "app-role" grants s3:Write, s3:Delete on every resource (*). Name the one it uses.',
      'Role "app-role" allows s3:Delete on every resource (*), which the application never uses.',
    ])
  })

  it('costs no star for the same statement twice, and notes it', () => {
    const scene = statements([narrow, narrow])
    expect(messages(scene)).toEqual([])
    expect(notes(scene)).toEqual([
      'Role "app-role" has the same statement twice: Allow s3:Write on "photo-bucket". Removing one changes nothing.',
    ])
  })

  it('hides the note while the wider statement is itself a finding', () => {
    expect(notes(statements([narrow, wide]))).toEqual([])
  })

  it('never notes anything the player may not change', () => {
    expect(notes(statements([narrow, narrow]), ['app-role'])).toEqual([])
  })
})
