// Objectives (predicates), least-privilege scoring and scene validation.
//
// AWS documentation these tests are based on:
// - Grant least privilege (IAM security best practices):
//   https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html#grant-least-privilege
// - Security group rules referencing another group to chain tiers:
//   https://docs.aws.amazon.com/vpc/latest/userguide/security-group-rules.html
// - NAT gateways must be created in a public subnet for internet access:
//   https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html
// - Load balancer subnets in at least two Availability Zones:
//   https://docs.aws.amazon.com/elasticloadbalancing/latest/application/application-load-balancers.html

import { describe, expect, it } from 'vitest'
import {
  evaluateFlow,
  evaluatePredicate,
  scoreScene,
  validateScene,
  type Flow,
  type FlowRun,
  type Scene,
} from '../../src/engine'
import {
  anonymousBucketRead,
  byId,
  sceneWith,
  uploadRequest,
  webRequest,
  workingScene,
} from './fixtures'

const flows: Flow[] = [
  uploadRequest({ id: 'g1', sequence: 0 }),
  uploadRequest({ id: 'g2', sequence: 1 }),
  uploadRequest({ id: 'g3', sequence: 2 }),
  uploadRequest({ id: 'g4', sequence: 3 }),
  anonymousBucketRead(),
]
const run = (scene: Scene): FlowRun[] =>
  flows.map((flow) => ({ flow, result: evaluateFlow(scene, flow) }))
const findings = (scene: Scene, locked: string[] = []) =>
  scoreScene(scene, run(scene), locked).map((f) => f.subjectId)

describe('least privilege', () => {
  it('finds nothing to trim in the working scene', () => {
    expect(scoreScene(workingScene(), run(workingScene()), [])).toEqual([])
  })

  it('flags a security group rule no friendly kite needs', () => {
    const scene = sceneWith((s) =>
      byId(s.securityGroups, 'sg-alb').inbound.push({ ports: 'ssh', peer: { kind: 'anywhere' } }),
    )
    expect(findings(scene)).toEqual(['sg-alb'])
  })

  it('flags an address range where a security group reference would do', () => {
    const scene = sceneWith(
      (s) =>
        (byId(s.securityGroups, 'sg-app').inbound = [
          { ports: 'http', peer: { kind: 'anywhere' } },
        ]),
    )
    expect(findings(scene)).toEqual(['sg-app'])
  })

  it('flags "all traffic" where one port is used', () => {
    const scene = sceneWith(
      (s) =>
        (byId(s.securityGroups, 'sg-alb').inbound = [{ ports: 'all', peer: { kind: 'anywhere' } }]),
    )
    expect(findings(scene)).toEqual(['sg-alb'])
  })

  it('flags a role action the application never uses, and a * resource', () => {
    const extraAction = sceneWith((s) => {
      const role = byId(s.resources, 'app-role')
      if (role.kind === 'iam-role') role.statements[0]?.actions.push('s3:Delete')
    })
    expect(findings(extraAction)).toEqual(['app-role'])
    const star = sceneWith((s) => {
      const role = byId(s.resources, 'app-role')
      if (role.kind === 'iam-role')
        role.statements = [{ effect: 'allow', actions: ['s3:Write'], resource: '*' }]
    })
    expect(findings(star)).toEqual(['app-role'])
  })

  it('flags Block Public Access switched off on a sensitive bucket', () => {
    const scene = sceneWith((s) => {
      const bucket = byId(s.resources, 'photos')
      if (bucket.kind === 's3-bucket') bucket.blockPublicAccess = false
    })
    expect(findings(scene)).toEqual(['photos'])
  })

  it('never reports something the player is not allowed to edit', () => {
    const scene = sceneWith(
      (s) =>
        (byId(s.securityGroups, 'sg-app').inbound = [
          { ports: 'http', peer: { kind: 'anywhere' } },
        ]),
    )
    expect(findings(scene, ['sg-app'])).toEqual([])
  })
})

// Outbound rules, judged from Level 10 on (ADR 0024). AWS recommends an internet-facing
// load balancer's group allow out only to its targets' security group, on the listener
// and health check ports:
// https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-update-security-groups.html
// For traffic to S3, AWS recommends a rule naming the S3 prefix list, whose ranges AWS
// keeps up to date, rather than 0.0.0.0/0:
// https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html
describe('least privilege, outbound', () => {
  const outboundFindings = (scene: Scene) =>
    scoreScene(scene, run(scene), [], { judgeOutbound: true })
  const narrowed = (change: (s: Scene) => void = () => {}) =>
    sceneWith((s) => {
      byId(s.securityGroups, 'sg-alb').outbound = [
        { ports: 'http', peer: { kind: 'security-group', securityGroupId: 'sg-app' } },
      ]
      byId(s.securityGroups, 'sg-app').outbound = [
        { ports: 'https', peer: { kind: 'prefix-list', service: 's3' } },
      ]
      change(s)
    })

  it('leaves outbound rules alone unless the level judges them', () => {
    expect(findings(workingScene())).toEqual([])
    expect(outboundFindings(workingScene()).map((f) => f.message)).toEqual([
      'Security group "alb-sg" allows all traffic out to anywhere (0.0.0.0/0) where one port would do.',
      'Security group "app-sg" allows all traffic out to anywhere (0.0.0.0/0) where one port would do.',
    ])
  })

  it('accepts a load balancer sending only to its targets, and servers reaching S3 by its prefix list', () => {
    // The app servers' uploads leave through the NAT gateway for S3, outside the VPC:
    // HTTPS to the S3 prefix list covers S3's addresses and nothing else.
    const scene = narrowed()
    const friendly = run(scene).filter((each) => each.flow.intent === 'legitimate')
    expect(friendly.every((each) => each.result.outcome === 'delivered')).toBe(true)
    expect(outboundFindings(scene)).toEqual([])
  })

  it('asks for a security group when a range only ever reaches another tier', () => {
    const scene = narrowed((s) => {
      byId(s.securityGroups, 'sg-alb').outbound = [
        { ports: 'http', peer: { kind: 'cidr', cidr: '10.0.0.0/16' } },
      ]
    })
    expect(outboundFindings(scene).map((f) => f.message)).toEqual([
      'Security group "alb-sg" sends HTTP 80 to 10.0.0.0/16, a whole address range, but only ever to another tier: name that tier\'s security group instead.',
    ])
  })

  it('asks for the S3 prefix list when a range only ever reaches S3', () => {
    for (const [peer, where] of [
      [{ kind: 'anywhere' }, 'anywhere on the internet'],
      [{ kind: 'cidr', cidr: '52.216.0.0/15' }, 'a whole address range (52.216.0.0/15)'],
    ] as const) {
      const scene = narrowed(
        (s) => (byId(s.securityGroups, 'sg-app').outbound = [{ ports: 'https', peer }]),
      )
      const friendly = run(scene).filter((each) => each.flow.intent === 'legitimate')
      expect(friendly.every((each) => each.result.outcome === 'delivered')).toBe(true)
      expect(outboundFindings(scene).map((f) => f.message)).toEqual([
        `Security group "app-sg" sends HTTPS 443 to ${where}, but only ever to Amazon S3: name Amazon S3's prefix list instead, which AWS keeps up to date.`,
      ])
    }
  })

  it('flags an outbound rule nothing uses', () => {
    const scene = narrowed((s) => {
      byId(s.securityGroups, 'sg-alb').outbound.push({ ports: 'ssh', peer: { kind: 'anywhere' } })
    })
    expect(outboundFindings(scene).map((f) => f.subjectId)).toEqual(['sg-alb'])
  })
})

describe('predicates', () => {
  const scene = workingScene()
  const runs = run(scene)

  it('checks deliveries and stops by intent', () => {
    expect(
      evaluatePredicate(scene, runs, { kind: 'flows-delivered', flows: { intent: 'legitimate' } }),
    ).toBe(true)
    expect(
      evaluatePredicate(scene, runs, {
        kind: 'flows-stopped',
        flows: { intent: 'hostile' },
        by: 'block-public-access',
      }),
    ).toBe(true)
    expect(
      evaluatePredicate(scene, runs, {
        kind: 'flows-stopped',
        flows: { intent: 'hostile' },
        by: 'nacl',
      }),
    ).toBe(false)
  })

  it('does not count an empty selection as success', () => {
    expect(
      evaluatePredicate(scene, [], { kind: 'flows-delivered', flows: { intent: 'legitimate' } }),
    ).toBe(false)
  })

  it('does not count a breach as stopped', () => {
    const open = sceneWith((s) => {
      const bucket = byId(s.resources, 'photos')
      if (bucket.kind === 's3-bucket') {
        bucket.blockPublicAccess = false
        bucket.policy = [{ effect: 'allow', principal: { kind: 'everyone' }, actions: ['s3:Read'] }]
      }
    })
    expect(
      evaluatePredicate(open, run(open), { kind: 'flows-stopped', flows: { intent: 'hostile' } }),
    ).toBe(false)
    expect(evaluatePredicate(open, [], { kind: 'bucket-locked-down', bucketId: 'photos' })).toBe(
      false,
    )
  })

  it('checks the structure of the scene', () => {
    const yes = (predicate: Parameters<typeof evaluatePredicate>[2]) =>
      evaluatePredicate(scene, runs, predicate)
    expect(yes({ kind: 'resource-exists', resourceId: 'igw' })).toBe(true)
    expect(
      yes({
        kind: 'route-present',
        routeTableId: 'rt-public',
        destination: 'internet',
        target: 'internet-gateway',
      }),
    ).toBe(true)
    expect(
      yes({
        kind: 'security-group-allows',
        securityGroupId: 'sg-alb',
        ports: 'https',
        peer: { kind: 'anywhere' },
      }),
    ).toBe(true)
    expect(yes({ kind: 'listener-is', loadBalancerId: 'alb', listener: 'https' })).toBe(true)
    expect(yes({ kind: 'targets-registered', loadBalancerId: 'alb', atLeast: 2 })).toBe(true)
    expect(yes({ kind: 'targets-in-both-azs', loadBalancerId: 'alb' })).toBe(true)
    expect(yes({ kind: 'targets-accept-only-load-balancer', loadBalancerId: 'alb' })).toBe(true)
    expect(yes({ kind: 'role-attached', instanceIds: ['app-a', 'app-b'] })).toBe(true)
    expect(
      yes({ kind: 'role-allows', roleId: 'app-role', action: 's3:Write', resourceId: 'photos' }),
    ).toBe(true)
    expect(yes({ kind: 'bucket-locked-down', bucketId: 'photos' })).toBe(true)
    expect(
      yes({ kind: 'role-allows', roleId: 'app-role', action: 's3:Read', resourceId: 'photos' }),
    ).toBe(false)
  })

  it('notices targets that accept more than the load balancer', () => {
    const open = sceneWith((s) =>
      byId(s.securityGroups, 'sg-app').inbound.push({ ports: 'http', peer: { kind: 'anywhere' } }),
    )
    expect(
      evaluatePredicate(open, [], {
        kind: 'targets-accept-only-load-balancer',
        loadBalancerId: 'alb',
      }),
    ).toBe(false)
  })
})

describe('validateScene', () => {
  it('finds no problems in the working scene', () => {
    expect(validateScene(workingScene())).toEqual([])
  })

  it('reports a NAT Gateway outside a public subnet', () => {
    const scene = sceneWith((s) => {
      const nat = byId(s.resources, 'nat')
      if (nat.kind === 'nat-gateway') nat.subnetId = 'private-a'
    })
    expect(validateScene(scene).map((p) => [p.severity, p.subjectId])).toEqual([
      ['misconfiguration', 'nat'],
    ])
  })

  it('reports a load balancer in fewer than two Availability Zones', () => {
    const scene = sceneWith((s) => {
      const alb = byId(s.resources, 'alb')
      if (alb.kind === 'load-balancer') alb.subnetIds = ['public-a']
    })
    expect(validateScene(scene).map((p) => p.subjectId)).toEqual(['alb'])
  })

  it('reports references to things that do not exist', () => {
    const scene = sceneWith((s) => (byId(s.subnets, 'private-a').routeTableId = 'missing'))
    expect(validateScene(scene)[0]?.severity).toBe('broken-reference')
  })

  it('still evaluates a web request in a scene with no problems', () => {
    expect(evaluateFlow(workingScene(), webRequest()).outcome).toBe('delivered')
  })
})
