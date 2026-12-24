// Amazon CloudFront: a viewer's request to a distribution (Level 12).
//
// AWS behaviour modelled:
// - The nearest edge location answers the viewer over HTTPS (certificates assumed; for
//   CloudFront they come from US East (N. Virginia), a fact card). It keeps a copy of
//   what it serves and fetches from the origin only what it doesn't hold yet.
// - The origin here is an S3 bucket's REST endpoint, not a website endpoint: origin
//   access control works only with a regular bucket.
// - With origin access control, CloudFront signs its request to the bucket as the
//   CloudFront service, on behalf of this distribution, and the bucket policy must admit
//   it. The bucket stays private: Block Public Access doesn't stop a signed request that
//   the policy admits. Without origin access control, CloudFront asks as anyone, which a
//   private bucket refuses.
// - Asked for a file it doesn't hold, S3 answers 404 Not Found only to a caller allowed
//   to list the bucket (s3:ListBucket); anyone else gets 403 Access Denied, so they can't
//   tell whether the file exists.
// - With no default root object, a request for "/" asks S3 to list the bucket.
// - A distribution takes GET and HEAD requests unless it is set to take more, so a form sent
//   to it (POST) gets 403: a booking, or an attack on one, gets nowhere at an address that
//   leads to the preview by mistake. And it answers on ports 80 and 443 alone.
//
// https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/template-preconfigured-origin-settings.html
// https://aws.amazon.com/blogs/networking-and-content-delivery/charting-the-life-of-an-amazon-cloudfront-request/
// https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html
// https://aws.amazon.com/premiumsupport/knowledge-center/s3-website-cloudfront-error-403

import { findResourceOfKind, type CloudFrontDistribution, type Scene } from './model'
import { evaluateBucketAccess, type Caller } from './s3'
import type { Flow, FlowResult, TraceStep } from './trace'

/**
 * A viewer's request for `object` (or the distribution's default root object), served by
 * `distribution`. `page` is the file a failover record asks for instead (Route 53).
 * `before` are steps already taken (Route 53's answer), kept at the front of the trace.
 */
export function evaluateDistributionRequest(
  scene: Scene,
  flow: Flow,
  distribution: CloudFrontDistribution,
  page?: string,
  before: TraceStep[] = [],
): FlowResult {
  const at = { kind: 'resource' as const, id: distribution.id }
  const refused = (ruleRef: string, explanation: string): FlowResult => ({
    outcome: 'blocked',
    trace: [...before, { leg: 'request', at, check: 'edge', result: 'fail', ruleRef, explanation }],
  })
  if (flow.port !== 443 && flow.port !== 80)
    return refused(
      'ports 80 and 443 only',
      `The CloudFront distribution "${distribution.name}" answers HTTP and HTTPS, on ports 80 and 443. Nothing there listens on port ${flow.port}.`,
    )
  if (flow.method === 'POST')
    return refused(
      page === undefined ? '403: GET and HEAD only' : `"${page}", not the application`,
      page === undefined
        ? `This address leads to the CloudFront distribution "${distribution.name}", which only hands out files: by default it takes requests to read (GET and HEAD), and refuses a form (POST) with 403 Forbidden. There is no application here to act on what this kite sends. Is this where the address should lead?`
        : `Route 53 has sent this kite to "${page}" on the CloudFront distribution "${distribution.name}", because the application has no healthy targets. It is a page to read, not the application: nothing the kite sends is acted on.`,
    )
  const trace: TraceStep[] = [
    ...before,
    {
      leg: 'request',
      at,
      check: 'edge',
      result: 'pass',
      ruleRef: 'HTTPS at the edge',
      explanation: `The nearest edge location of the CloudFront distribution "${distribution.name}" answers over HTTPS. It keeps copies of what it serves, and asks the origin only for what it doesn't hold yet.`,
    },
  ]
  const bucket =
    distribution.originBucketId === null
      ? undefined
      : findResourceOfKind(scene, 's3-bucket', distribution.originBucketId)
  if (!bucket) {
    trace.push({
      leg: 'request',
      at,
      check: 'edge',
      result: 'fail',
      ruleRef: 'no origin',
      explanation: `The distribution "${distribution.name}" has no origin yet: choose the bucket it serves from.`,
    })
    return { outcome: 'blocked', trace }
  }

  const asked = flow.object === '/' ? undefined : flow.object
  const object = page ?? asked ?? distribution.defaultRootObject
  const caller: Caller = distribution.originAccessControl
    ? { kind: 'distribution', distribution }
    : { kind: 'anonymous' }
  const action = object === null ? 's3:List' : 's3:Read'
  const { check, ...decision } = evaluateBucketAccess(bucket, caller, action)
  const atBucket = { kind: 'resource' as const, id: bucket.id }
  trace.push({
    leg: 'request',
    at: atBucket,
    check,
    ...decision,
    explanation:
      caller.kind === 'anonymous' && decision.result === 'fail'
        ? `Without origin access control, the distribution "${distribution.name}" asks "${bucket.name}" as anyone. ${decision.explanation} Turn on origin access control, and let the distribution in with the bucket policy.`
        : object === null
          ? `The distribution has no default root object, so a request for "/" asks S3 to list "${bucket.name}". ${decision.explanation}`
          : decision.explanation,
  })
  if (decision.result === 'fail') return { outcome: 'blocked', trace }

  if (object === null) {
    // The policy lets the distribution list the bucket: every file's name, through the edge.
    trace.push({
      leg: 'request',
      at: atBucket,
      check: 'delivery',
      result: 'pass',
      ruleRef: 'bucket listed',
      explanation: `S3 lists every file in "${bucket.name}", and the edge passes the list on: anyone can see each file's name and size.`,
    })
    return flow.intent === 'hostile'
      ? { outcome: 'breach', trace }
      : { outcome: 'delivered', trace, responseTrace: answered(distribution, 'the list') }
  }

  if (bucket.files !== undefined && !bucket.files.includes(object)) {
    const mayList = evaluateBucketAccess(bucket, caller, 's3:List').result === 'pass'
    trace.push({
      leg: 'request',
      at: atBucket,
      // 403 is an access decision: the policy grants no listing, so S3 hides the answer.
      check: mayList ? 'delivery' : 'bucket-policy',
      result: 'fail',
      ruleRef: mayList ? '404 Not Found' : '403 Access Denied',
      explanation: mayList
        ? `"${object}" isn't in "${bucket.name}". The distribution may list the bucket, so S3 answers 404 Not Found: the file doesn't exist.`
        : `"${object}" isn't in "${bucket.name}". S3 answers 403 Access Denied, not 404 Not Found: the distribution may not list the bucket (s3:ListBucket), so S3 won't say whether the file exists. Nobody outside can tell what the bucket holds.`,
    })
    return { outcome: 'blocked', trace }
  }
  trace.push({
    leg: 'request',
    at: atBucket,
    check: 'delivery',
    result: 'pass',
    ruleRef: 'served',
    explanation: `S3 returns "${object}" to the edge, which keeps a copy: the next viewers near that edge get the copy without asking the bucket.`,
  })
  return { outcome: 'delivered', trace, responseTrace: answered(distribution, `"${object}"`) }
}

function answered(distribution: CloudFrontDistribution, what: string): TraceStep[] {
  return [
    {
      leg: 'response',
      at: { kind: 'ground' },
      check: 'delivery',
      result: 'pass',
      explanation: `The edge of "${distribution.name}" sends ${what} back over HTTPS.`,
    },
  ]
}

// ---------------------------------------------------------------------------
// The preview's audience: many viewers, counted rather than flown one by one
// ---------------------------------------------------------------------------

/** One file of the preview, and the share of views that ask for it. */
export type PreviewFile = { name: string; megabytes: number; share: number }

/**
 * The people watching the preview (Level 12): how many views a minute, from which tick
 * on, at one address. Every viewer is alike, so one journey per file decides for all.
 */
export type Audience = {
  zoneId: string
  address: string
  /** One representative viewer's address, from a documentation range. */
  ip: string
  files: PreviewFile[]
  /** Views a minute from each tick on: a step from one rate to the next. */
  views: { fromTick: number; perTick: number }[]
}

/**
 * Edge locations that each fetch every file from the bucket once, then serve their own
 * copy. Illustrative: viewers across a city reach a handful of nearby edge locations.
 */
export const EDGE_LOCATIONS = 6

export type AudienceRecord = {
  /** Views asked for each tick. */
  perTick: number[]
  /** Views asked for, and served, over the run. */
  views: number
  delivered: number
  /** What the edge sent, in terabytes (decimal), across the views it served. */
  terabytes: number
  /** Requests that reached the bucket: once per file per edge location, if any were served. */
  originRequests: number
  /** One viewer's journey for each file. */
  results: { file: string; result: FlowResult }[]
}

/** The audience over `ticks` minutes. `evaluate` flies one viewer's journey (flow.ts). */
export function simulateAudience(
  audience: Audience,
  ticks: number,
  evaluate: (flow: Flow) => FlowResult,
): AudienceRecord {
  const results = audience.files.map((file) => ({
    file: file.name,
    result: evaluate({
      id: `viewer ${file.name}`,
      source: { kind: 'internet', ip: audience.ip },
      destination: { kind: 'resource', id: audience.zoneId },
      address: audience.address,
      object: file.name,
      port: 443,
      payload: 'clean',
      intent: 'legitimate',
    }),
  }))
  const steps = [...audience.views].sort((first, second) => first.fromTick - second.fromTick)
  const perTick = Array.from(
    { length: ticks },
    (_, tick) => steps.filter((step) => step.fromTick <= tick).at(-1)?.perTick ?? 0,
  )
  const views = perTick.reduce((sum, count) => sum + count, 0)
  const totalShare = audience.files.reduce((sum, file) => sum + file.share, 0) || 1
  let delivered = 0
  let megabytes = 0
  let servedFiles = 0
  audience.files.forEach((file, index) => {
    if (results[index]?.result.outcome !== 'delivered') return
    const count = Math.round((views * file.share) / totalShare)
    delivered += count
    megabytes += count * file.megabytes
    servedFiles += 1
  })
  return {
    perTick,
    views,
    delivered,
    terabytes: Math.round(megabytes / 1e5) / 10,
    originRequests: servedFiles * EDGE_LOCATIONS,
    results,
  }
}
