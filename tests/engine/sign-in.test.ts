// Signing visitors in at the load balancer with an Amazon Cognito user pool (Level 10).
//
// AWS documentation these tests are based on:
// - Authenticate users using an Application Load Balancer: an authenticate action on a
//   listener rule, with an OIDC identity provider or an Amazon Cognito user pool; the
//   authenticate-cognito and authenticate-oidc actions work only on HTTPS listeners; a
//   visitor who is not signed in is sent to sign in (or refused) before any forwarding:
//   https://docs.aws.amazon.com/elasticloadbalancing/latest/application/listener-authenticate-users.html
// - The same page: once the visitor has signed in, the load balancer itself presents the code
//   to the token endpoint, and its security groups and the VPC's network ACLs must allow that.
// - Troubleshooting: it answers HTTP 500 when it can't. Rules for HTTPS 443 out and ephemeral
//   ports in: https://repost.aws/knowledge-center/elb-configure-authentication-alb

import { describe, expect, it } from 'vitest'
import {
  evaluateFlow,
  failingStep,
  scoreScene,
  validateScene,
  type Flow,
  type LoadBalancer,
  type NetworkAcl,
  type Scene,
  type SecurityGroupRule,
} from '../../src/engine'
import { byId, sceneWith, webRequest } from './fixtures'

const withPool = (signIn: boolean, change: (scene: Scene) => void = () => {}) =>
  sceneWith((scene) => {
    scene.resources.push({ kind: 'cognito-user-pool', id: 'pool', name: 'studio-artists' })
    const alb = byId(scene.resources, 'alb') as LoadBalancer
    alb.listener = 'https'
    if (signIn) alb.signInUserPoolId = 'pool'
    change(scene)
  })
const artist = (sequence = 0): Flow => ({ ...webRequest({ sequence }), port: 443, signedIn: true })
const stranger = (sequence = 0): Flow => ({
  ...webRequest({ sequence }),
  port: 443,
  intent: 'hostile',
})

describe('sign-in at the load balancer', () => {
  it('lets anyone through when the listener asks nobody to sign in', () => {
    const scene = withPool(false)
    expect(evaluateFlow(scene, artist()).outcome).toBe('delivered')
    const result = evaluateFlow(scene, stranger())
    expect(result.outcome).toBe('breach')
    expect(result.trace.some((step) => step.check === 'sign-in')).toBe(false)
  })

  it('forwards a visitor with an account once they sign in', () => {
    const result = evaluateFlow(withPool(true), artist())
    expect(result.outcome).toBe('delivered')
    const step = result.trace.find((each) => each.check === 'sign-in')
    expect(step?.result).toBe('pass')
    expect(step?.ruleRef).toBe('sign in with studio-artists (Amazon Cognito)')
  })

  it('stops a visitor with no account at the sign-in page, before any target', () => {
    const result = evaluateFlow(withPool(true), stranger())
    expect(result.outcome).toBe('blocked')
    const failed = failingStep(result)
    expect(failed?.check).toBe('sign-in')
    expect(failed?.at).toEqual({ kind: 'resource', id: 'alb' })
    expect(failed?.explanation).toContain('never gets past the sign-in page')
    expect(result.trace.some((step) => step.check === 'target-selection')).toBe(false)
  })

  it('signs in only on HTTPS, and only with a pool that exists', () => {
    const plain = withPool(true, (scene) => {
      ;(byId(scene.resources, 'alb') as LoadBalancer).listener = 'http'
    })
    expect(validateScene(plain).some((problem) => problem.message.includes('HTTPS'))).toBe(true)
    const gone = withPool(true, (scene) => {
      scene.resources = scene.resources.filter((each) => each.id !== 'pool')
    })
    expect(validateScene(gone).some((problem) => problem.severity === 'broken-reference')).toBe(
      true,
    )
    expect(failingStep(evaluateFlow(gone, artist()))?.check).toBe('sign-in')
  })

  describe('and the load balancer’s own trip to Cognito (ADR 0071)', () => {
    const toTargetsOnly: SecurityGroupRule[] = [
      { ports: 'http', peer: { kind: 'cidr', cidr: '10.0.0.0/16' } },
    ]
    const withOutbound = (outbound: SecurityGroupRule[]) =>
      withPool(true, (scene) => {
        const alb = byId(scene.resources, 'alb') as LoadBalancer
        for (const id of alb.securityGroupIds) byId(scene.securityGroups, id).outbound = outbound
      })

    it('locks everyone with an account out when its security group won’t let it ask', () => {
      const result = evaluateFlow(withOutbound(toTargetsOnly), artist())
      expect(result.outcome).toBe('blocked')
      const failed = failingStep(result)
      expect(failed?.check).toBe('security-group')
      expect(failed?.leg).toBe('sign-in-request')
      expect(failed?.at).toEqual({ kind: 'resource', id: 'alb' })
      expect(failed?.refusedBy?.direction).toBe('outbound')
      expect(failed?.explanation).toMatch(/no outbound rule allowing HTTPS 443 to Amazon Cognito/)
      expect(failed?.explanation).toMatch(/HTTP 500/)
      // Nothing was forwarded: no target was even chosen.
      expect(result.trace.some((step) => step.check === 'target-selection')).toBe(false)
    })

    it('still turns a stranger away at the sign-in page, which needs no rule', () => {
      const failed = failingStep(evaluateFlow(withOutbound(toTargetsOnly), stranger()))
      expect(failed?.check).toBe('sign-in')
    })

    it('lets them in once HTTPS 443 may leave, and shows the trip', () => {
      const scene = withOutbound([...toTargetsOnly, { ports: 'https', peer: { kind: 'anywhere' } }])
      const result = evaluateFlow(scene, artist())
      expect(result.outcome).toBe('delivered')
      const trip = result.trace.filter((step) => step.leg.startsWith('sign-in'))
      expect(trip.map((step) => `${step.leg} ${step.check}`)).toEqual([
        'sign-in-request security-group',
        'sign-in-request nacl',
        'sign-in-request sign-in',
        'sign-in-response nacl',
      ])
      // The rule is one the visitors rely on, so least privilege has nothing against it.
      const about = (judged: Scene, flow: Flow) =>
        scoreScene(judged, [{ flow, result: evaluateFlow(judged, flow) }], [], {
          judgeOutbound: true,
        }).filter((finding) => finding.message.includes('HTTPS 443 to anywhere'))
      expect(about(scene, artist())).toEqual([])
      // Without sign-in, nothing needs it.
      const open = structuredClone(scene)
      delete (byId(open.resources, 'alb') as LoadBalancer).signInUserPoolId
      expect(about(open, artist())).toHaveLength(1)
    })

    it('needs its subnet’s network ACL to let it out, and the answer back in', () => {
      const guarded = (change: (acl: NetworkAcl) => void) =>
        withPool(true, (scene) => {
          const alb = byId(scene.resources, 'alb') as LoadBalancer
          const anywhere = { kind: 'anywhere' } as const
          const inside = { kind: 'cidr', cidr: '10.0.0.0/16' } as const
          const acl: NetworkAcl = {
            id: 'edge',
            name: 'edge-acl',
            inbound: [
              { number: 100, action: 'allow', peer: anywhere, ports: 'https' },
              { number: 110, action: 'allow', peer: anywhere, ports: 'ephemeral' },
            ],
            outbound: [
              { number: 100, action: 'allow', peer: anywhere, ports: 'ephemeral' },
              { number: 110, action: 'allow', peer: inside, ports: 'http' },
              { number: 120, action: 'allow', peer: anywhere, ports: 'https' },
            ],
          }
          change(acl)
          scene.networkAcls.push(acl)
          for (const subnet of scene.subnets)
            if (alb.subnetIds.includes(subnet.id)) subnet.networkAclId = 'edge'
        })
      const stop = (change: (acl: NetworkAcl) => void) => {
        const step = failingStep(evaluateFlow(guarded(change), artist()))
        return step && [step.leg, step.check, step.explanation.includes('HTTP 500')]
      }
      expect(stop(() => {})).toBe(undefined)
      expect(stop((acl) => void acl.outbound.pop())).toEqual(['sign-in-request', 'nacl', true])
      expect(stop((acl) => void acl.inbound.pop())).toEqual(['sign-in-response', 'nacl', true])
    })
  })

  it('leaves health checks alone: sign-in is for visitors, not the load balancer', () => {
    // Both targets stay healthy and in rotation: turns 0 and 2 reach different servers.
    const scene = withPool(true)
    const delivered = (flow: Flow) =>
      evaluateFlow(scene, flow).trace.find(
        (step) => step.check === 'delivery' && step.at.kind === 'resource',
      )?.at
    const selection = evaluateFlow(scene, artist(0)).trace.find(
      (step) => step.check === 'target-selection',
    )
    expect(selection?.ruleRef).toBe('2 healthy target(s)')
    expect(delivered(artist(0))).not.toEqual(delivered(artist(2)))
  })
})
