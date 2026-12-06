// Security group rules.
//
// AWS documentation these tests are based on:
// - Security groups (stateful; allow rules only; all rules evaluated):
//   https://docs.aws.amazon.com/vpc/latest/userguide/vpc-security-groups.html
// - Security group rules (sources: CIDR or another security group; defaults):
//   https://docs.aws.amazon.com/vpc/latest/userguide/security-group-rules.html
// - Security groups for an Application Load Balancer and its targets:
//   https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-update-security-groups.html
// - Reaching S3 through a gateway endpoint: the instance's security group must allow the
//   traffic out, and AWS recommends naming the S3 prefix list, not a range; the default
//   outbound rule (0.0.0.0/0) already allows it. Network ACLs can't name prefix lists:
//   https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html
//   https://repost.aws/knowledge-center/connect-s3-vpc-endpoint

import { describe, expect, it } from 'vitest'
import {
  evaluateFlow,
  evaluateSecurityGroups,
  failingStep,
  type ConnectionPeer,
  type SecurityGroupPeer,
} from '../../src/engine'
import { byId, GREEN_IP, sceneWith, uploadRequest, webRequest, workingScene } from './fixtures'

const cloudling: ConnectionPeer = { ip: GREEN_IP, securityGroupIds: [], description: 'a Cloudling' }

describe('allow rules only', () => {
  it('denies all inbound traffic when there are no inbound rules', () => {
    const scene = sceneWith((s) => (byId(s.securityGroups, 'sg-alb').inbound = []))
    const result = evaluateFlow(scene, webRequest())
    expect(result.outcome).toBe('blocked')
    expect(failingStep(result)?.check).toBe('security-group')
    expect(failingStep(result)?.at).toEqual({ kind: 'resource', id: 'alb' })
  })

  it('refuses a port that no rule allows (the red kite aiming at SSH 22)', () => {
    const result = evaluateFlow(workingScene(), webRequest({ port: 22, intent: 'hostile' }))
    expect(result.outcome).toBe('blocked')
    expect(failingStep(result)?.check).toBe('security-group')
  })

  it('evaluates all rules together: order does not matter', () => {
    const https = { ports: 'https', peer: { kind: 'anywhere' } } as const
    const ssh = { ports: 'ssh', peer: { kind: 'cidr', cidr: '192.0.2.0/24' } } as const
    for (const inbound of [
      [https, ssh],
      [ssh, https],
    ]) {
      const scene = sceneWith((s) => (byId(s.securityGroups, 'sg-alb').inbound = [...inbound]))
      expect(evaluateSecurityGroups(scene, ['sg-alb'], 'inbound', cloudling, 443).result).toBe(
        'pass',
      )
      expect(evaluateSecurityGroups(scene, ['sg-alb'], 'inbound', cloudling, 22).result).toBe(
        'fail',
      )
    }
  })

  it('combines the rules of every group a resource wears', () => {
    const scene = sceneWith((s) => {
      s.securityGroups.push({
        id: 'sg-extra',
        name: 'extra',
        inbound: [{ ports: 'http', peer: { kind: 'anywhere' } }],
        outbound: [],
      })
    })
    expect(
      evaluateSecurityGroups(scene, ['sg-alb', 'sg-extra'], 'inbound', cloudling, 80).result,
    ).toBe('pass')
    expect(evaluateSecurityGroups(scene, ['sg-alb'], 'inbound', cloudling, 80).result).toBe('fail')
  })
})

describe('rule sources', () => {
  it('matches a CIDR source only for addresses inside it', () => {
    const scene = sceneWith((s) => {
      byId(s.securityGroups, 'sg-alb').inbound = [
        { ports: 'https', peer: { kind: 'cidr', cidr: '203.0.113.0/24' } },
      ]
    })
    expect(evaluateFlow(scene, webRequest()).outcome).toBe('delivered')
    const outside = evaluateFlow(
      scene,
      webRequest({ source: { kind: 'internet', ip: '192.0.2.5' } }),
    )
    expect(failingStep(outside)?.check).toBe('security-group')
  })

  it('treats a security-group source as "any resource wearing that group"', () => {
    const scene = workingScene()
    const wearer: ConnectionPeer = {
      ip: '10.0.1.10',
      securityGroupIds: ['sg-alb'],
      description: 'the load balancer',
    }
    const stranger: ConnectionPeer = {
      ip: '10.0.1.10',
      securityGroupIds: [],
      description: 'something else in the same subnet',
    }
    expect(evaluateSecurityGroups(scene, ['sg-app'], 'inbound', wearer, 80).result).toBe('pass')
    // Same address, but not wearing the group: a group reference is about identity, not location.
    expect(evaluateSecurityGroups(scene, ['sg-app'], 'inbound', stranger, 80).result).toBe('fail')
  })

  it('stops the request at the target when its group does not admit the load balancer', () => {
    const scene = sceneWith((s) => (byId(s.securityGroups, 'sg-app').inbound = []))
    const result = evaluateFlow(scene, webRequest())
    expect(result.outcome).toBe('blocked')
    expect(failingStep(result)?.check).toBe('security-group')
    expect(failingStep(result)?.at).toEqual({ kind: 'resource', id: 'app-a' })
  })
})

describe('statefulness', () => {
  it('always allows the reply to an allowed request, even with no outbound rules on the target', () => {
    const scene = sceneWith((s) => (byId(s.securityGroups, 'sg-app').outbound = []))
    const result = evaluateFlow(scene, webRequest())
    expect(result.outcome).toBe('delivered')
    expect(result.responseTrace?.[0]?.ruleRef).toBe('stateful: return traffic')
  })

  it("does not need an inbound rule on the load balancer for the target's reply", () => {
    // The load balancer's only inbound rule is HTTPS from the internet; the reply
    // from the target arrives on an ephemeral port and is still let in.
    expect(evaluateFlow(workingScene(), webRequest()).outcome).toBe('delivered')
  })

  it('does apply outbound rules to connections the resource itself starts', () => {
    const scene = sceneWith((s) => (byId(s.securityGroups, 'sg-alb').outbound = []))
    const result = evaluateFlow(scene, webRequest())
    expect(result.outcome).toBe('blocked')
    expect(failingStep(result)?.at).toEqual({ kind: 'resource', id: 'alb' })
    expect(failingStep(result)?.explanation).toMatch('outbound')
  })
})

describe('what a refusal records', () => {
  it('names the groups that refused, and the direction, so the trace can say where they are kept', () => {
    const outbound = sceneWith((s) => (byId(s.securityGroups, 'sg-alb').outbound = []))
    expect(failingStep(evaluateFlow(outbound, webRequest()))?.refusedBy).toEqual({
      securityGroupIds: ['sg-alb'],
      direction: 'outbound',
    })
    const inbound = sceneWith((s) => (byId(s.securityGroups, 'sg-app').inbound = []))
    expect(failingStep(evaluateFlow(inbound, webRequest()))?.refusedBy).toEqual({
      securityGroupIds: ['sg-app'],
      direction: 'inbound',
    })
  })

  it('records nothing of the kind when a group allows the connection', () => {
    const pass = evaluateSecurityGroups(workingScene(), ['sg-alb'], 'inbound', cloudling, 443)
    expect(pass.result).toBe('pass')
    expect(pass.refusedBy).toBeUndefined()
  })
})

describe('the S3 prefix list', () => {
  const endpoint = {
    destination: 's3',
    target: { kind: 'gateway-endpoint', service: 's3' },
  } as const
  // The app servers' outbound rules narrowed from "all traffic to anywhere" to one rule.
  const narrowed = (peer: SecurityGroupPeer, viaEndpoint = true) =>
    sceneWith((s) => {
      if (viaEndpoint) byId(s.routeTables, 'rt-private').routes.push(endpoint)
      byId(s.securityGroups, 'sg-app').outbound = [{ ports: 'https', peer }]
    })

  it('needs no rule of its own while the default outbound rule allows all traffic', () => {
    const scene = sceneWith((s) => byId(s.routeTables, 'rt-private').routes.push(endpoint))
    expect(evaluateFlow(scene, uploadRequest()).outcome).toBe('delivered')
  })

  it('refuses S3 traffic once outbound rules are narrowed, whatever the role allows', () => {
    const scene = sceneWith((s) => {
      byId(s.routeTables, 'rt-private').routes.push(endpoint)
      byId(s.securityGroups, 'sg-app').outbound = [
        { ports: 'http', peer: { kind: 'cidr', cidr: '10.0.0.0/16' } },
      ]
    })
    const result = evaluateFlow(scene, uploadRequest())
    expect(failingStep(result)?.check).toBe('security-group')
    expect(failingStep(result)?.explanation).toContain('A role decides whether Amazon S3 accepts')
  })

  it('lets HTTPS out to S3 through the gateway endpoint and the NAT gateway alike', () => {
    for (const viaEndpoint of [true, false]) {
      const scene = narrowed({ kind: 'prefix-list', service: 's3' }, viaEndpoint)
      expect(evaluateFlow(scene, uploadRequest()).outcome).toBe('delivered')
    }
  })

  it('covers S3 and nothing else', () => {
    const scene = narrowed({ kind: 'prefix-list', service: 's3' })
    const s3: ConnectionPeer = {
      ip: '52.216.0.10',
      securityGroupIds: [],
      service: 's3',
      description: 'Amazon S3',
    }
    const elsewhere: ConnectionPeer = { ...s3, service: undefined, description: 'a website' }
    expect(evaluateSecurityGroups(scene, ['sg-app'], 'outbound', s3, 443).result).toBe('pass')
    // The same address, not known to be S3: the prefix list is about the service's ranges.
    expect(evaluateSecurityGroups(scene, ['sg-app'], 'outbound', elsewhere, 443).result).toBe(
      'fail',
    )
    // And on HTTPS only, as the rule says.
    expect(evaluateSecurityGroups(scene, ['sg-app'], 'outbound', s3, 80).result).toBe('fail')
  })
})
