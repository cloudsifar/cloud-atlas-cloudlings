// Signing visitors in at the load balancer with an Amazon Cognito user pool (Level 10).
//
// AWS documentation these tests are based on:
// - Authenticate users using an Application Load Balancer: an authenticate action on a
//   listener rule, with an OIDC identity provider or an Amazon Cognito user pool; the
//   authenticate-cognito and authenticate-oidc actions work only on HTTPS listeners; a
//   visitor who is not signed in is sent to sign in (or refused) before any forwarding:
//   https://docs.aws.amazon.com/elasticloadbalancing/latest/application/listener-authenticate-users.html

import { describe, expect, it } from 'vitest'
import {
  evaluateFlow,
  failingStep,
  validateScene,
  type Flow,
  type LoadBalancer,
  type Scene,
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
