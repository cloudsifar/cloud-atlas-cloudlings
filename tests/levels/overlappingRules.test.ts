// Overlapping network ACL rules in Levels 7 and 9 (ADR 0041). The least-privilege star
// judges what edge-acl allows, not which of its rules decided: a broad rule earns or loses
// the star the same at any number, and a narrow rule behind it is a tidy-up note, not a
// finding.
//
// AWS documentation these tests are based on:
// - Network ACL rules are evaluated starting with the lowest numbered rule; as soon as a
//   rule matches traffic, it's applied regardless of any higher-numbered rule that might
//   contradict it:
//   https://docs.aws.amazon.com/vpc/latest/userguide/nacl-rules.html
// - A custom network ACL allows inbound return traffic from the internet (0.0.0.0/0) on
//   ephemeral ports for requests that start in the subnet, and a NAT gateway uses ports
//   1024-65535:
//   https://docs.aws.amazon.com/vpc/latest/userguide/custom-network-acl.html

import { describe, expect, it } from 'vitest'
import type { NetworkAclRule, Scene } from '../../src/engine'
import { LEVELS, runLevel } from '../../src/levels'

const level = (slug: string) => {
  const found = LEVELS.find((each) => each.slug === slug)
  if (!found) throw new Error(`no level ${slug}`)
  return found
}
const edgeInbound = (scene: Scene): NetworkAclRule[] => {
  const acl = scene.networkAcls.find((each) => each.id === 'edge-acl')
  if (!acl) throw new Error('no edge-acl')
  return acl.inbound
}
const withInbound = (slug: string, change: (inbound: NetworkAclRule[]) => void) => {
  const scene = structuredClone(level(slug).referenceSolution)
  change(edgeInbound(scene))
  return runLevel(level(slug), scene)
}
const anyReplies = (number: number): NetworkAclRule => ({
  number,
  action: 'allow',
  ports: 'ephemeral',
  peer: { kind: 'anywhere' },
})
const without = (inbound: NetworkAclRule[], number: number) =>
  inbound.splice(
    inbound.findIndex((rule) => rule.number === number),
    1,
  )

describe('Level 9: the NAT gateway needs ephemeral ports from anywhere, at any number', () => {
  it('gives three stars with the broad rule read before rule 200, and notes 200 at no cost', () => {
    // Simon, 8 December 2026: rule 129 instead of the reference's 300 lost the star, though
    // both allow the same traffic.
    const run = withInbound('no-keys-at-the-door', (inbound) => {
      without(inbound, 300)
      inbound.push(anyReplies(129))
    })
    expect(run.findings).toEqual([])
    expect(run.stars).toEqual({ works: true, leastPrivilege: true, wellArchitected: true })
    expect(run.notes.map((note) => note.message)).toEqual([
      'Network ACL "edge-acl": inbound rule 200 is never reached. Rule 129 comes first and already allows everything 200 would, so removing 200 changes nothing.',
    ])
  })

  it('gives three stars with or without rule 200: it adds nothing either way', () => {
    const run = withInbound('no-keys-at-the-door', (inbound) => without(inbound, 200))
    expect(run.starCount).toBe(3)
    expect(run.notes).toEqual([])
  })
})

describe('Level 7: nothing needs ephemeral ports from the internet', () => {
  for (const number of [150, 300]) {
    it(`costs the star for ephemeral ports from anywhere numbered ${number}`, () => {
      const run = withInbound('the-wrong-kite', (inbound) => inbound.push(anyReplies(number)))
      expect(run.stars).toEqual({ works: true, leastPrivilege: false, wellArchitected: true })
      expect(run.findings.map((finding) => finding.message)).toEqual([
        `Network ACL "edge-acl" rule ${number} lets in Ephemeral 1024–65535 from anywhere, but everything it lets in comes from inside the VPC: name the VPC's range (10.0.0.0/16) instead.`,
      ])
    })
  }

  it('still costs the star once rule 200 is removed', () => {
    const run = withInbound('the-wrong-kite', (inbound) => {
      inbound.push(anyReplies(150))
      without(inbound, 200)
    })
    expect(run.stars.leastPrivilege).toBe(false)
  })

  it('gives three stars once the broad rule names the VPC, and notes rule 200', () => {
    const run = withInbound('the-wrong-kite', (inbound) =>
      inbound.push({ ...anyReplies(150), peer: { kind: 'cidr', cidr: '10.0.0.0/16' } }),
    )
    expect(run.starCount).toBe(3)
    expect(run.notes.map((note) => note.message)).toEqual([
      'Network ACL "edge-acl": inbound rule 200 is never reached. Rule 150 comes first and already allows everything 200 would, so removing 200 changes nothing.',
    ])
  })
})
