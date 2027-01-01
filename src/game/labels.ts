// Player-facing names for the engine's check kinds. Kept in one place so the
// sky, the trace inspector and the hints all use the same words.

import type { CheckKind, FlowOutcome, Scene } from '../engine'
import type { Kite, KiteRun } from '../levels'
import { listOf } from './professor'

export const CHECK_LABELS: Record<CheckKind, string> = {
  route: 'Route',
  nacl: 'Network ACL',
  'security-group': 'Security group',
  listener: 'Listener',
  waf: 'AWS WAF',
  'sign-in': 'Sign-in',
  'target-selection': 'Target choice',
  iam: 'IAM',
  kms: 'KMS key',
  'block-public-access': 'Block Public Access',
  'bucket-policy': 'Bucket policy',
  delivery: 'Delivery',
  capacity: 'Capacity',
  notification: 'Event notification',
  subscription: 'SNS delivery',
  queue: 'SQS queue',
  invocation: 'Lambda',
  dns: 'Route 53',
  edge: 'CloudFront',
}

export const OUTCOME_LABELS: Record<FlowOutcome, string> = {
  delivered: 'Delivered',
  blocked: 'Blocked',
  dropped: 'Timed out',
  breach: 'Breach',
}

/**
 * A Cloudling's name as the sky shows it. Level 10 names its artists "Aoi, key animator":
 * the part before the first comma goes under the Cloudling and leads the trace heading,
 * the rest is the role, shown in the trace's small print.
 */
export function splitName(name: string): { first: string; role?: string } {
  const comma = name.indexOf(', ')
  if (comma <= 0) return { first: name.trim() }
  const role = name.slice(comma + 2).trim()
  return role
    ? { first: name.slice(0, comma).trim(), role }
    : { first: name.slice(0, comma).trim() }
}

const KIND_NAMES: Record<Kite['kind'], string> = {
  friendly: 'Green kite',
  hostile: 'Red kite',
  operator: 'Box kite',
}

/**
 * The port a kite's journey really used. An admin who sets out for a server's SSH port and
 * is given a session by Session Manager instead never touches it: that runs over HTTPS 443
 * (Level 9; https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager.html).
 */
export function portOfJourney({ kite, result }: KiteRun, scene: Scene): number {
  const bySession = result.trace.some(
    ({ at }) =>
      at.kind === 'resource' &&
      scene.resources.some((each) => each.id === at.id && each.kind === 'session-manager'),
  )
  return bySession ? 443 : kite.port
}

/**
 * The trace inspector's heading and small print for a kite. A named Cloudling's heading
 * leads with its name ("Aoi: uploads key frame 12"); an unnamed one keeps its kite's colour.
 */
export function traceTitles(
  kite: Kite,
  landed: string,
  port = kite.port,
): { heading: string; subtitle: string } {
  const kind = KIND_NAMES[kite.kind]
  // A kite that flies at a minute of the crowd's run says which (ADR 0046).
  const where = `${kite.ip} · port ${port}${kite.payload === 'malicious' ? ' · malicious payload' : ''}${kite.atMinute !== undefined ? ` · minute ${kite.atMinute}` : ''}`
  if (!kite.name) return { heading: `${kind}: ${landed}`, subtitle: `From ${where}` }
  const { first, role } = splitName(kite.name)
  const lead = role
    ? `${role.charAt(0).toUpperCase()}${role.slice(1)} · ${kind.toLowerCase()}`
    : kind
  return { heading: `${first}: ${landed}`, subtitle: `${lead} from ${where}` }
}

/**
 * Whose route table or network ACL this is, for a subnet's card: a change made on one
 * subnet's card changes every subnet that shares it. A locked one only says who shares it.
 */
export function whoUses(subnets: readonly string[], locked: boolean): string {
  if (subnets.length === 1) return `Used by ${listOf(subnets)} alone.`
  const shared = `Shared by ${listOf(subnets)}`
  if (locked) return `${shared}.`
  return `${shared}: a change here changes ${subnets.length === 2 ? 'both' : 'them all'}.`
}
