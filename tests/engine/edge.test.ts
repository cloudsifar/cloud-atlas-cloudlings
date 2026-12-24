// Amazon CloudFront, Amazon Route 53 and the private bucket behind them (Level 12, ADR 0036).
//
// AWS documentation these rules follow:
// - Origin access control: CloudFront signs its requests to a regular S3 bucket (not a
//   website endpoint); the bucket policy allows the CloudFront service principal, with a
//   condition naming the distribution, to get objects; the bucket stays private:
//   https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html
// - A request for an object that isn't there: 404 Not Found to a caller with s3:ListBucket,
//   403 Access Denied to one without it:
//   https://aws.amazon.com/premiumsupport/knowledge-center/404-error-nosuchkey-s3
//   https://aws.amazon.com/premiumsupport/knowledge-center/s3-troubleshoot-403
// - Denying public listing of a bucket is a security best practice:
//   https://www.repost.aws/knowledge-center/s3-rest-api-cloudfront-error-403
// - A default root object answers a request for the root, "to avoid exposing the contents
//   of your distribution"; without one, a GET to the bucket's REST endpoint lists its objects:
//   https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/DefaultRootObject.html
//   https://repost.aws/knowledge-center/s3-returns-objects
// - Route 53 failover (active-passive): the primary while it is healthy, the secondary
//   while it isn't; an alias to a load balancer can evaluate target health:
//   https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-types.html
//   https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-values-alias.html
// - An alias to a CloudFront distribution can't evaluate target health, and a failover
//   pair can't have a distribution as both primary and secondary:
//   https://docs.aws.amazon.com/Route53/latest/APIReference/API_AliasTarget.html

import { describe, expect, it } from 'vitest'
import {
  aliasTargetHealthy,
  EDGE_LOCATIONS,
  evaluateFlow,
  failingStep,
  hasPublicStatement,
  hostOf,
  isBucketPublic,
  scoreScene,
  simulateAudience,
  validateScene,
  type BucketPolicyStatement,
  type CloudFrontDistribution,
  type Flow,
  type Route53Record,
  type Route53Zone,
  type S3Bucket,
  type Scene,
} from '../../src/engine'
import { BAD_RANGE_IP, byId, GREEN_IP, sceneWith } from './fixtures'

const PREVIEW_FILES = [
  'index.html',
  'extended-trailer-1080p.mp4',
  'extended-trailer-2160p.mp4',
  'opening-scene-1080p.mp4',
  'opening-scene-2160p.mp4',
  'back-soon.html',
]

const readByDistribution: BucketPolicyStatement = {
  effect: 'allow',
  principal: { kind: 'distribution', distributionId: 'cdn' },
  actions: ['s3:Read'],
}

const previewBucket = (overrides: Partial<S3Bucket> = {}): S3Bucket => ({
  kind: 's3-bucket',
  id: 'preview',
  name: 'preview-bucket',
  blockPublicAccess: true,
  policy: [readByDistribution],
  dataClass: 'sensitive',
  encryption: { kind: 'sse-s3' },
  files: PREVIEW_FILES,
  ...overrides,
})

const distribution = (overrides: Partial<CloudFrontDistribution> = {}): CloudFrontDistribution => ({
  kind: 'cloudfront-distribution',
  id: 'cdn',
  name: 'preview distribution',
  originBucketId: 'preview',
  originAccessControl: true,
  defaultRootObject: 'index.html',
  ...overrides,
})

const WATCH: Route53Record = { name: 'watch', targetId: 'cdn' }
const SEATS: Route53Record = {
  name: 'seats',
  targetId: 'alb',
  failoverTargetId: 'cdn',
  failoverPage: 'back-soon.html',
}

const zone = (records: Route53Record[] = [WATCH, SEATS]): Route53Zone => ({
  kind: 'route53-zone',
  id: 'zone',
  name: 'yukidako.jp',
  records,
})

/** The fixture's three tiers, with the festival's bucket, distribution and hosted zone. */
const festivalScene = (
  options: {
    bucket?: Partial<S3Bucket>
    distribution?: Partial<CloudFrontDistribution>
    records?: Route53Record[]
    change?: (scene: Scene) => void
  } = {},
): Scene =>
  sceneWith((scene) => {
    scene.resources.push(
      previewBucket(options.bucket),
      distribution(options.distribution),
      zone(options.records),
    )
    options.change?.(scene)
  })

/** A viewer asking for an address in the hosted zone, and a file there. */
const viewer = (object?: string, overrides: Partial<Flow> = {}): Flow => ({
  id: 'viewer',
  source: { kind: 'internet', ip: GREEN_IP },
  destination: { kind: 'resource', id: 'zone' },
  address: 'watch',
  ...(object === undefined ? {} : { object }),
  port: 443,
  payload: 'clean',
  intent: 'legitimate',
  ...overrides,
})

/** The anonymous Cloudling, asking for something she shouldn't have. */
const anonymous = (object?: string, overrides: Partial<Flow> = {}): Flow =>
  viewer(object, {
    id: 'anonymous',
    source: { kind: 'internet', ip: BAD_RANGE_IP },
    intent: 'hostile',
    ...overrides,
  })

const bucketOf = (scene: Scene): S3Bucket => {
  const bucket = byId(scene.resources, 'preview')
  if (bucket.kind !== 's3-bucket') throw new Error('fixture changed')
  return bucket
}

const unhealthyApp = (scene: Scene) => {
  for (const resource of scene.resources)
    if (resource.kind === 'ec2-instance') resource.healthy = false
}

describe('CloudFront with origin access control', () => {
  it('serves a file from a private bucket whose policy admits the distribution', () => {
    const scene = festivalScene()
    const result = evaluateFlow(scene, viewer('opening-scene-2160p.mp4'))
    expect(result.outcome).toBe('delivered')
    expect(result.trace.map((step) => step.check)).toEqual([
      'dns',
      'edge',
      'bucket-policy',
      'delivery',
    ])
    // The bucket policy's statement is what let the distribution in.
    expect(result.trace[2]?.matched).toEqual({
      kind: 'bucket-statement',
      bucketId: 'preview',
      index: 0,
      action: 's3:Read',
    })
    // ...and the bucket is still private.
    expect(isBucketPublic(bucketOf(scene))).toBe(false)
    expect(hasPublicStatement(bucketOf(scene))).toBe(false)
  })

  it('is refused when the bucket policy does not name the distribution', () => {
    const result = evaluateFlow(festivalScene({ bucket: { policy: [] } }), viewer('index.html'))
    expect(result.outcome).toBe('blocked')
    const stop = failingStep(result)
    expect(stop?.check).toBe('bucket-policy')
    expect(stop?.explanation).toMatch('must name the distribution')
  })

  it('is refused when the policy names a different distribution', () => {
    const other: BucketPolicyStatement = {
      ...readByDistribution,
      principal: { kind: 'distribution', distributionId: 'some-other-cdn' },
    }
    const result = evaluateFlow(
      festivalScene({ bucket: { policy: [other] } }),
      viewer('index.html'),
    )
    expect(failingStep(result)?.check).toBe('bucket-policy')
  })

  it('without origin access control, asks as anyone, and Block Public Access refuses', () => {
    const result = evaluateFlow(
      festivalScene({ distribution: { originAccessControl: false } }),
      viewer('index.html'),
    )
    expect(result.outcome).toBe('blocked')
    const stop = failingStep(result)
    expect(stop?.check).toBe('block-public-access')
    expect(stop?.explanation).toMatch('Turn on origin access control')
  })

  it('an explicit deny for the distribution wins over an allow', () => {
    const deny: BucketPolicyStatement = { ...readByDistribution, effect: 'deny' }
    const result = evaluateFlow(
      festivalScene({ bucket: { policy: [readByDistribution, deny] } }),
      viewer('index.html'),
    )
    expect(failingStep(result)?.ruleRef).toBe('bucket policy: explicit deny')
  })

  it('a distribution with no origin yet answers nothing', () => {
    const result = evaluateFlow(
      festivalScene({ distribution: { originBucketId: null } }),
      viewer('index.html'),
    )
    expect(result.outcome).toBe('blocked')
    expect(failingStep(result)).toMatchObject({ check: 'edge', ruleRef: 'no origin' })
  })
})

describe('a file that is not in the bucket', () => {
  it('is 403 Access Denied, not 404, when the distribution may not list the bucket', () => {
    const result = evaluateFlow(festivalScene(), anonymous('full-film-2160p.mp4'))
    expect(result.outcome).toBe('blocked')
    const stop = failingStep(result)
    expect(stop?.ruleRef).toBe('403 Access Denied')
    // An access decision: without s3:ListBucket, S3 won't say whether the file exists.
    expect(stop?.check).toBe('bucket-policy')
    expect(stop?.explanation).toMatch('s3:ListBucket')
  })

  it('is 404 Not Found when the policy also lets the distribution list the bucket', () => {
    const readAndList: BucketPolicyStatement = {
      ...readByDistribution,
      actions: ['s3:Read', 's3:List'],
    }
    const result = evaluateFlow(
      festivalScene({ bucket: { policy: [readAndList] } }),
      anonymous('full-film-2160p.mp4'),
    )
    expect(failingStep(result)).toMatchObject({ check: 'delivery', ruleRef: '404 Not Found' })
  })
})

describe('a request for the root of the address', () => {
  it('gets the default root object', () => {
    const result = evaluateFlow(festivalScene(), viewer())
    expect(result.outcome).toBe('delivered')
    expect(result.trace.at(-1)?.explanation).toMatch('"index.html"')
  })

  it('with no default root object, asks S3 to list the bucket, which a read-only policy refuses', () => {
    const result = evaluateFlow(
      festivalScene({ distribution: { defaultRootObject: null } }),
      anonymous(),
    )
    expect(result.outcome).toBe('blocked')
    const stop = failingStep(result)
    expect(stop?.check).toBe('bucket-policy')
    expect(stop?.explanation).toMatch('no default root object')
  })

  it('with no default root object and listing allowed, hands the anonymous Cloudling the list: a breach', () => {
    const readAndList: BucketPolicyStatement = {
      ...readByDistribution,
      actions: ['s3:Read', 's3:List'],
    }
    const scene = festivalScene({
      distribution: { defaultRootObject: null },
      bucket: { policy: [readAndList] },
    })
    expect(evaluateFlow(scene, anonymous()).outcome).toBe('breach')
    expect(evaluateFlow(scene, viewer()).outcome).toBe('delivered')
  })
})

describe('the bucket asked directly', () => {
  const direct = (action: 's3:Read' | 's3:List'): Flow => ({
    id: 'anonymous-direct',
    source: { kind: 'internet', ip: BAD_RANGE_IP },
    destination: { kind: 'resource', id: 'preview' },
    port: 443,
    payload: 'clean',
    intent: 'hostile',
    action,
  })

  it('refuses an anonymous request to list it while Block Public Access is on', () => {
    const result = evaluateFlow(festivalScene(), direct('s3:List'))
    expect(result.outcome).toBe('blocked')
    const stop = failingStep(result)
    expect(stop?.check).toBe('block-public-access')
    expect(stop?.explanation).toMatch('s3:ListBucket')
    expect(stop?.explanation).toMatch('best practice')
  })

  it('refuses an anonymous read, though the policy admits the distribution', () => {
    const result = evaluateFlow(festivalScene(), direct('s3:Read'))
    expect(failingStep(result)?.check).toBe('block-public-access')
  })
})

describe('Route 53', () => {
  it('answers an alias record with its target', () => {
    const result = evaluateFlow(festivalScene(), viewer('index.html'))
    expect(result.trace[0]).toMatchObject({
      check: 'dns',
      result: 'pass',
      ruleRef: 'alias',
      at: { kind: 'resource', id: 'zone' },
    })
    expect(result.trace[0]?.explanation).toMatch('watch.yukidako.jp')
  })

  it('names the full address: the record, then the domain', () => {
    expect(hostOf(zone(), 'seats')).toBe('seats.yukidako.jp')
  })

  it('answers nothing for a name that has no record', () => {
    const result = evaluateFlow(festivalScene(), viewer('index.html', { address: 'tickets' }))
    expect(result.outcome).toBe('blocked')
    expect(failingStep(result)).toMatchObject({ check: 'dns', ruleRef: 'no record' })
  })

  it('answers nothing for a record with no alias target yet', () => {
    const result = evaluateFlow(
      festivalScene({ records: [{ name: 'watch', targetId: null }] }),
      viewer('index.html'),
    )
    expect(failingStep(result)).toMatchObject({ check: 'dns', ruleRef: 'no alias target' })
  })

  it('failover: answers with the primary load balancer while it has healthy targets', () => {
    const result = evaluateFlow(
      festivalScene(),
      viewer(undefined, { address: 'seats', sequence: 0 }),
    )
    expect(result.outcome).toBe('delivered')
    expect(result.trace[0]?.ruleRef).toBe('failover: primary')
    expect(result.trace.some((step) => step.check === 'listener')).toBe(true)
  })

  it('failover: answers with the secondary, the distribution’s page, when the load balancer has no healthy targets', () => {
    const scene = festivalScene({ change: unhealthyApp })
    const result = evaluateFlow(scene, viewer(undefined, { address: 'seats' }))
    expect(result.outcome).toBe('delivered')
    expect(result.trace[0]).toMatchObject({ check: 'dns', ruleRef: 'failover: secondary' })
    expect(result.trace[0]?.explanation).toMatch('back-soon.html')
    expect(result.trace.at(-1)?.explanation).toMatch('"back-soon.html"')
  })

  it('with no failover record, answers an unhealthy primary anyway', () => {
    const scene = festivalScene({
      records: [WATCH, { name: 'seats', targetId: 'alb' }],
      change: unhealthyApp,
    })
    const result = evaluateFlow(scene, viewer(undefined, { address: 'seats' }))
    expect(result.trace[0]).toMatchObject({
      check: 'dns',
      result: 'pass',
      ruleRef: 'alias (unhealthy)',
    })
    // The load balancer fails open to a target that can't answer.
    expect(result.outcome).not.toBe('delivered')
  })

  // Simon, 24 December 2026, Level 12: with seats pointing at the preview by mistake, a
  // booking "delivered", and so did an attack on the bookings, though CloudFront had only
  // handed back index.html. A distribution's allowed methods are GET and HEAD by default:
  // https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/template-preconfigured-origin-settings.html
  describe('an address that leads to the wrong place', () => {
    const astray = () => festivalScene({ records: [WATCH, { name: 'seats', targetId: 'cdn' }] })
    const booking = (overrides: Partial<Flow> = {}) =>
      viewer(undefined, { address: 'seats', method: 'POST', ...overrides })

    it('takes no booking at a distribution: it hands out files, to GET and HEAD alone', () => {
      const result = evaluateFlow(astray(), booking())
      expect(result.outcome).toBe('blocked')
      expect(failingStep(result)).toMatchObject({
        check: 'edge',
        at: { kind: 'resource', id: 'cdn' },
        ruleRef: '403: GET and HEAD only',
      })
      // The same visitor only reading gets the page there, as before.
      expect(evaluateFlow(astray(), booking({ method: undefined })).outcome).toBe('delivered')
    })

    it('lets no attack on the bookings count as having got in there', () => {
      for (const attack of [{ payload: 'malicious' as const }, { rate: 3000 }])
        expect(evaluateFlow(astray(), booking({ intent: 'hostile', ...attack })).outcome).toBe(
          'blocked',
        )
    })

    it('takes no booking on the failover page either: it is a page to read', () => {
      const result = evaluateFlow(festivalScene({ change: unhealthyApp }), booking())
      expect(result.trace[0]).toMatchObject({ ruleRef: 'failover: secondary' })
      expect(result.outcome).toBe('blocked')
      expect(failingStep(result)?.explanation).toMatch('back-soon.html')
    })

    it('takes a booking at the load balancer, where the application is', () => {
      expect(evaluateFlow(festivalScene(), booking({ sequence: 0 })).outcome).toBe('delivered')
    })

    // https://aws.amazon.com/blogs/networking-and-content-delivery/charting-the-life-of-an-amazon-cloudfront-request/
    it('answers nothing at a distribution but ports 80 and 443: no SSH', () => {
      const result = evaluateFlow(astray(), booking({ method: undefined, port: 22 }))
      expect(result.outcome).toBe('blocked')
      expect(failingStep(result)).toMatchObject({ ruleRef: 'ports 80 and 443 only' })
    })

    it('finds no preview behind the load balancer: neither a film nor the front page', () => {
      const scene = festivalScene({ records: [{ name: 'watch', targetId: 'alb' }] })
      const film = evaluateFlow(scene, viewer('extended-trailer-2160p.mp4'))
      expect(film.outcome).toBe('blocked')
      expect(failingStep(film)).toMatchObject({ check: 'delivery', ruleRef: '404 Not Found' })
      const page = evaluateFlow(scene, viewer('/'))
      expect(page.outcome).toBe('blocked')
      expect(failingStep(page)).toMatchObject({ check: 'delivery', ruleRef: 'another page' })
    })

    it('serves "/" at a distribution as its default root object', () => {
      expect(evaluateFlow(festivalScene(), viewer('/'))).toEqual(
        evaluateFlow(festivalScene(), viewer()),
      )
    })
  })

  it('counts a load balancer healthy while it has a healthy target, and a distribution always', () => {
    expect(aliasTargetHealthy(festivalScene(), 'alb')).toBe(true)
    expect(aliasTargetHealthy(festivalScene({ change: unhealthyApp }), 'alb')).toBe(false)
    expect(aliasTargetHealthy(festivalScene(), 'cdn')).toBe(true)
    expect(aliasTargetHealthy(festivalScene(), 'preview')).toBe(false)
  })
})

describe('the preview’s audience', () => {
  const files = [
    { name: 'extended-trailer-1080p.mp4', megabytes: 150, share: 3 },
    { name: 'extended-trailer-2160p.mp4', megabytes: 600, share: 1 },
  ]
  const audience = {
    zoneId: 'zone',
    address: 'watch',
    ip: GREEN_IP,
    files,
    views: [
      { fromTick: 2, perTick: 300 },
      { fromTick: 0, perTick: 100 },
    ],
  }

  it('flies one journey per file, and counts every view by its rate at each tick', () => {
    const scene = festivalScene()
    const record = simulateAudience(audience, 4, (flow) => evaluateFlow(scene, flow))
    expect(record.results.map((each) => each.file)).toEqual(files.map((file) => file.name))
    expect(record.results.every((each) => each.result.outcome === 'delivered')).toBe(true)
    expect(record.perTick).toEqual([100, 100, 300, 300])
    expect(record.views).toBe(800)
    expect(record.delivered).toBe(800)
    // 600 views of 150 MB and 200 of 600 MB: 210,000 MB, which is 0.21 TB, shown to 0.1.
    expect(record.terabytes).toBe(0.2)
  })

  it('asks the bucket for each file once per edge location, however many watch', () => {
    const scene = festivalScene()
    const record = simulateAudience(audience, 4, (flow) => evaluateFlow(scene, flow))
    expect(record.originRequests).toBe(files.length * EDGE_LOCATIONS)
    const busier = simulateAudience(
      { ...audience, views: [{ fromTick: 0, perTick: 50_000 }] },
      4,
      (flow) => evaluateFlow(scene, flow),
    )
    expect(busier.originRequests).toBe(record.originRequests)
  })

  it('serves nothing, and asks the bucket for nothing, when the distribution is refused', () => {
    const scene = festivalScene({ bucket: { policy: [] } })
    const record = simulateAudience(audience, 4, (flow) => evaluateFlow(scene, flow))
    expect(record.delivered).toBe(0)
    expect(record.originRequests).toBe(0)
    expect(record.terabytes).toBe(0)
  })
})

describe('least privilege for the distribution’s statement', () => {
  it('finds nothing to narrow when the distribution may only read single files', () => {
    const scene = festivalScene()
    const flow = viewer('index.html')
    const findings = scoreScene(scene, [{ flow, result: evaluateFlow(scene, flow) }], [])
    expect(findings.filter((finding) => finding.subjectId === 'preview')).toEqual([])
  })

  it('finds listing that no viewer needs', () => {
    const readAndList: BucketPolicyStatement = {
      ...readByDistribution,
      actions: ['s3:Read', 's3:List'],
    }
    const scene = festivalScene({ bucket: { policy: [readAndList] } })
    const flow = viewer('index.html')
    const findings = scoreScene(scene, [{ flow, result: evaluateFlow(scene, flow) }], [])
    const about = findings.filter((finding) => finding.subjectId === 'preview')
    expect(about).toHaveLength(1)
    expect(about[0]?.message).toMatch('s3:List')
  })
})

describe('scene validation for the edge', () => {
  const problems = (scene: Scene) => validateScene(scene).map((problem) => problem.message)

  it('accepts the festival’s bucket, distribution and hosted zone', () => {
    expect(problems(festivalScene())).toEqual([])
  })

  it('a record must point at a load balancer or a distribution, and fail over to a distribution', () => {
    expect(problems(festivalScene({ records: [{ name: 'watch', targetId: 'preview' }] }))).toEqual([
      'The record "watch" must point at a load balancer or a CloudFront distribution.',
    ])
    expect(
      problems(
        festivalScene({ records: [{ name: 'seats', targetId: 'cdn', failoverTargetId: 'alb' }] }),
      ),
    ).toEqual(['The record "seats" must fail over to a CloudFront distribution.'])
  })

  it('a failover pair can’t have a distribution as both primary and secondary', () => {
    // https://docs.aws.amazon.com/Route53/latest/APIReference/API_AliasTarget.html
    expect(
      problems(
        festivalScene({
          records: [
            {
              name: 'seats',
              targetId: 'cdn',
              failoverTargetId: 'cdn',
              failoverPage: 'back-soon.html',
            },
          ],
        }),
      ),
    ).toEqual([
      'The record "seats" can\'t have a CloudFront distribution as both its primary and its secondary.',
    ])
  })

  it('a record name is one label, used once', () => {
    expect(problems(festivalScene({ records: [WATCH, { ...WATCH }] }))).toEqual([
      '"yukidako.jp" has two records named "watch".',
    ])
    expect(problems(festivalScene({ records: [{ name: 'watch.now', targetId: 'cdn' }] }))).toEqual([
      'A record name in "yukidako.jp" must be one label, like "seats".',
    ])
  })

  it('a distribution serves from a bucket that exists, and a policy names a distribution that exists', () => {
    expect(problems(festivalScene({ distribution: { originBucketId: 'nowhere' } }))).toEqual([
      '"preview distribution" serves from a bucket that does not exist.',
    ])
    const stray: BucketPolicyStatement = {
      ...readByDistribution,
      principal: { kind: 'distribution', distributionId: 'gone' },
    }
    expect(problems(festivalScene({ bucket: { policy: [stray] } }))).toEqual([
      'The bucket policy of "preview-bucket" names a CloudFront distribution that does not exist.',
    ])
  })
})
