// Amazon Route 53: answering an address (Level 12).
//
// AWS behaviour modelled:
// - A public hosted zone holds the records for one domain. An alias record answers with
//   the address of an AWS resource: here a load balancer or a CloudFront distribution.
// - Failover (active-passive): a primary and a secondary record of the same name. Route
//   53 answers with the primary while it is healthy, and with the secondary while it
//   isn't.
// - An alias to a load balancer can evaluate target health instead of using a separate
//   health check: the record is healthy while the load balancer has at least one healthy
//   target. An alias to a CloudFront distribution can't evaluate health, so the game
//   counts a distribution as always healthy.
// - A record with nothing better to answer with is answered even when unhealthy.
//
// https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-types.html
// https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-values-alias.html

import { findResource, type Route53Record, type Route53Zone, type Scene } from './model'
import type { CheckOutcome } from './trace'

/** The full address a record answers: "seats" in "hatsuyuki.example" is seats.hatsuyuki.example. */
export function hostOf(zone: Route53Zone, name: string): string {
  return `${name}.${zone.name}`
}

export type AddressAnswer = CheckOutcome &
  (
    | { result: 'fail' }
    | {
        result: 'pass'
        /** The resource the visitor goes on to. */
        targetId: string
        /** Which of a failover pair answered; 'primary' for a simple record. */
        via: 'primary' | 'secondary'
        /** The file a failover distribution serves at this address. */
        page?: string
      }
  )

/**
 * What Route 53 answers for `name` in `zone`. `healthy` says whether a target is healthy
 * this moment (a load balancer with healthy targets; a distribution always): the caller
 * knows the state of the run, which this module doesn't.
 */
export function answerAddress(
  scene: Scene,
  zone: Route53Zone,
  name: string,
  healthy: (targetId: string) => boolean,
): AddressAnswer {
  const host = hostOf(zone, name)
  const record: Route53Record | undefined = zone.records.find((each) => each.name === name)
  if (!record)
    return {
      result: 'fail',
      ruleRef: 'no record',
      explanation: `Route 53 has no record for "${host}", so the address answers nothing: add a record named "${name}" to the hosted zone "${zone.name}".`,
    }
  const target = record.targetId === null ? undefined : findResource(scene, record.targetId)
  if (!target)
    return {
      result: 'fail',
      ruleRef: 'no alias target',
      explanation: `The record "${host}" points nowhere yet: choose its alias target in the hosted zone "${zone.name}".`,
    }
  const describe = (id: string) => {
    const resource = findResource(scene, id)
    if (resource?.kind === 'load-balancer') return `the load balancer "${resource.name}"`
    if (resource?.kind === 'cloudfront-distribution')
      return `the CloudFront distribution "${resource.name}"`
    return `"${resource?.name ?? id}"`
  }
  const failover =
    record.failoverTargetId === undefined || record.failoverTargetId === null
      ? undefined
      : findResource(scene, record.failoverTargetId)

  if (healthy(target.id))
    return {
      result: 'pass',
      targetId: target.id,
      via: 'primary',
      ruleRef: failover ? 'failover: primary' : 'alias',
      explanation: failover
        ? `Route 53 answers "${host}" with ${describe(target.id)}: the primary of a failover pair, healthy ${target.kind === 'load-balancer' ? 'because it has healthy targets' : 'because Route 53 counts a distribution as healthy'}.`
        : `Route 53 answers "${host}" with ${describe(target.id)} (an alias record).`,
    }
  if (failover)
    return {
      result: 'pass',
      targetId: failover.id,
      via: 'secondary',
      ...(record.failoverPage ? { page: record.failoverPage } : {}),
      ruleRef: 'failover: secondary',
      explanation: `${capital(describe(target.id))} has no healthy targets, so the primary record is unhealthy, and Route 53 answers "${host}" with the secondary: ${describe(failover.id)}${record.failoverPage ? `, serving "${record.failoverPage}"` : ''}.`,
    }
  return {
    result: 'pass',
    targetId: target.id,
    via: 'primary',
    ruleRef: 'alias (unhealthy)',
    explanation: `${capital(describe(target.id))} has no healthy targets. With no failover record to answer instead, Route 53 answers "${host}" with it anyway.`,
  }
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
