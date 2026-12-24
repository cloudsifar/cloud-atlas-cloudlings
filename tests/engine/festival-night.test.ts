// The festival's night (Level 12, ADR 0036): bookings at an address, Spot Instances, an
// application failure, failover to the back-soon page, and what the fleet cost.
//
// AWS documentation these rules follow:
// - Spot Instances: Amazon EC2 can interrupt them when it needs the capacity back, with a
//   two-minute interruption notice:
//   https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-instance-termination-notices.html
// - A mixed instances group: an On-Demand base, then the share of On-Demand and Spot
//   above it:
//   https://docs.aws.amazon.com/autoscaling/ec2/userguide/mixed-instances-groups-set-up-overview.html
// - A group keeps its desired capacity, and attempts to replace a terminated Spot
//   Instance; without Capacity Rebalancing it replaces Spot Instances only after they are
//   interrupted:
//   https://docs.aws.amazon.com/autoscaling/ec2/userguide/auto-scaling-groups.html
//   https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-capacity-rebalancing.html
// - Route 53 failover, and an alias to a load balancer evaluating its target health:
//   https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-types.html
//   https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-values-alias.html
// - Target health: a load balancer stops routing to targets that fail its health checks;
//   EC2 Auto Scaling replaces only instances its own (EC2) health checks find impaired,
//   unless the group also uses the load balancer's health checks:
//   https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html
//   https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-health-checks.html
// - Target tracking can't scale a group while its metric is missing data points (the alarm
//   is INSUFFICIENT_DATA), so a group with no instance running keeps its desired capacity:
//   https://docs.aws.amazon.com/autoscaling/ec2/userguide/as-scaling-target-tracking.html

import { describe, expect, it } from 'vitest'
import {
  crowdTimeline,
  evaluatePredicate,
  fleetCostOfRun,
  instanceCoins,
  LAUNCH_TICKS,
  REQUESTS_PER_TICK,
  simulateCrowd,
  validateScene,
  waveCrowdAt,
  type AutoScalingGroup,
  type BucketPolicyStatement,
  type Crowd,
  type CrowdRecord,
  type Predicate,
  type Route53Record,
  type S3Bucket,
  type Scene,
  type ScenarioEvent,
} from '../../src/engine'
import { byId, GREEN_IP, sceneWith } from './fixtures'

const SMALL = REQUESTS_PER_TICK.small

const readByDistribution: BucketPolicyStatement = {
  effect: 'allow',
  principal: { kind: 'distribution', distributionId: 'cdn' },
  actions: ['s3:Read'],
}

const SEATS: Route53Record = {
  name: 'seats',
  targetId: 'alb',
  failoverTargetId: 'cdn',
  failoverPage: 'back-soon.html',
}

const group = (overrides: Partial<AutoScalingGroup> = {}): AutoScalingGroup => ({
  kind: 'auto-scaling-group',
  id: 'asg',
  name: 'bookings fleet',
  subnetIds: ['private-a', 'private-b'],
  securityGroupIds: ['sg-app'],
  roleId: null,
  size: 'small',
  min: 4,
  desired: 4,
  max: 8,
  scaling: null,
  ...overrides,
})

/**
 * The fixture's three tiers with the fixed instances replaced by the bookings fleet, and
 * the festival's bucket, distribution and hosted zone.
 */
const nightScene = (
  options: {
    group?: Partial<AutoScalingGroup>
    records?: Route53Record[]
    bucket?: Partial<S3Bucket>
  } = {},
): Scene =>
  sceneWith((scene) => {
    scene.resources = scene.resources.filter((resource) => resource.kind !== 'ec2-instance')
    const loadBalancer = byId(scene.resources, 'alb')
    if (loadBalancer.kind === 'load-balancer') loadBalancer.targetIds = ['asg']
    scene.resources.push(
      group(options.group),
      {
        kind: 's3-bucket',
        id: 'preview',
        name: 'preview-bucket',
        blockPublicAccess: true,
        policy: [readByDistribution],
        dataClass: 'sensitive',
        encryption: { kind: 'sse-s3' },
        files: ['index.html', 'back-soon.html'],
        ...options.bucket,
      },
      {
        kind: 'cloudfront-distribution',
        id: 'cdn',
        name: 'preview distribution',
        originBucketId: 'preview',
        originAccessControl: true,
        defaultRootObject: 'index.html',
      },
      {
        kind: 'route53-zone',
        id: 'zone',
        name: 'yukidako.jp',
        records: options.records ?? [{ name: 'watch', targetId: 'cdn' }, SEATS],
      },
    )
  })

const BASE_AND_SPOT = { purchase: { onDemandBase: 2, spotAboveBase: true } }
const ALL_SPOT = { purchase: { onDemandBase: 0, spotAboveBase: true } }

/** The bookings crowd: at the seats address, or straight at the load balancer. */
const crowd = (ticks: number, kitesPerTick: number, atAddress = true): Crowd => ({
  loadBalancerId: 'alb',
  ip: GREEN_IP,
  kitesPerTick,
  ticks,
  ...(atAddress ? { address: { zoneId: 'zone', name: 'seats' } } : {}),
})

const night = (scene: Scene, bookings: Crowd, events: ScenarioEvent[] = []): CrowdRecord =>
  simulateCrowd(scene, bookings, crowdTimeline(bookings, events))

const holds = (predicate: Predicate, scene: Scene, record: CrowdRecord) =>
  evaluatePredicate(scene, [], predicate, record)

const RECLAIM: ScenarioEvent = { kind: 'spot-reclaim', atTick: 2, ticks: 4 }
const APP_DOWN: ScenarioEvent = { kind: 'app-failure', atTick: 3, loadBalancerId: 'alb' }

describe('the timeline’s new events', () => {
  it('an application failure lasts from its tick until its end, or the end of the run', () => {
    const moments = crowdTimeline(crowd(8, 4), [
      { kind: 'app-failure', atTick: 2, untilTick: 5, loadBalancerId: 'alb' },
    ])
    expect(moments.map((moment) => moment.appDown?.length ?? 0)).toEqual([0, 0, 1, 1, 1, 0, 0, 0])
    const toTheEnd = crowdTimeline(crowd(5, 4), [APP_DOWN])
    expect(toTheEnd.map((moment) => moment.appDown ?? [])).toEqual([[], [], [], ['alb'], ['alb']])
  })

  it('a Spot reclaim interrupts once, and leaves no Spot capacity for its window', () => {
    const moments = crowdTimeline(crowd(8, 4), [RECLAIM])
    expect(moments.map((moment) => moment.spotReclaimed === true)).toEqual([
      false,
      false,
      true,
      false,
      false,
      false,
      false,
      false,
    ])
    expect(moments.map((moment) => moment.spotUnavailable === true)).toEqual([
      false,
      false,
      true,
      true,
      true,
      true,
      false,
      false,
    ])
  })

  it('neither changes how many Cloudlings are in the crowd', () => {
    for (const tick of [0, 3, 7]) expect(waveCrowdAt(4, [RECLAIM, APP_DOWN], tick)).toBe(4)
  })
})

describe('Spot Instances in an Auto Scaling group', () => {
  it('keeps its On-Demand base and runs Spot above it', () => {
    const record = night(nightScene({ group: BASE_AND_SPOT }), crowd(3, 10))
    for (const tick of record.ticks) {
      expect(tick.fleets[0]?.inService).toBe(4)
      expect(tick.fleets[0]?.spot).toBe(2)
    }
  })

  it('is all On-Demand without a purchase option', () => {
    const record = night(nightScene(), crowd(3, 10))
    expect(record.ticks.every((tick) => tick.fleets[0]?.spot === 0)).toBe(true)
  })

  it('a reclaim interrupts every Spot Instance at once, and the group replaces them only when Spot is back', () => {
    const record = night(nightScene({ group: BASE_AND_SPOT }), crowd(12, 10), [RECLAIM])
    const fleet = (tick: number) => record.ticks[tick]?.fleets[0]
    expect(record.ticks[2]?.spotReclaimed).toBe(2)
    // Through the window (ticks 2–5): only the On-Demand base, and no Spot launched.
    for (const tick of [2, 3, 4, 5]) {
      expect(fleet(tick)?.inService).toBe(2)
      expect(fleet(tick)?.spot).toBe(0)
      expect(fleet(tick)?.started).toBe(0)
    }
    // The window over, it launches two Spot Instances, which serve once launched.
    expect(fleet(6)?.started).toBe(2)
    expect(fleet(6)?.spot).toBe(2)
    expect(fleet(6 + LAUNCH_TICKS)?.inService).toBe(4)
  })

  it('the On-Demand base keeps the bookings coming through a reclaim', () => {
    const record = night(nightScene({ group: BASE_AND_SPOT }), crowd(8, 10), [RECLAIM])
    for (const tick of record.ticks.filter((each) => each.spotUnavailable)) {
      expect(tick.targetsInService).toBe(2)
      expect(tick.delivered).toBe(2 * SMALL)
      expect(tick.answeredBy).toBe('primary')
    }
  })

  it('all Spot: a reclaim leaves no healthy target, and Route 53 sends everyone to the back-soon page', () => {
    const record = night(nightScene({ group: ALL_SPOT }), crowd(8, 10), [RECLAIM])
    const window = record.ticks.filter((tick) => tick.spotUnavailable)
    expect(window).toHaveLength(4)
    for (const tick of window) {
      expect(tick.answeredBy).toBe('secondary')
      expect(tick.delivered).toBe(0)
      expect(tick.backSoon).toBe(tick.demand)
    }
  })

  it('all Spot: the group comes back once Spot can be had again', () => {
    const record = night(nightScene({ group: ALL_SPOT }), crowd(12, 10), [RECLAIM])
    const after = record.ticks[6 + LAUNCH_TICKS]
    expect(after?.answeredBy).toBe('primary')
    expect(after?.delivered).toBe(10)
  })

  it('all Spot with target tracking: no instance running means no CPU to measure, so the group replaces every one', () => {
    const scaling = { targetCpuPercent: 60 }
    const record = night(
      nightScene({ group: { ...ALL_SPOT, min: 1, desired: 4, max: 8, scaling } }),
      crowd(12, 10),
      [RECLAIM],
    )
    const fleet = (tick: number) => record.ticks[tick]?.fleets[0]
    expect(fleet(1)?.inService).toBe(4)
    // Through the window nothing runs, so there is no data, and target tracking does
    // nothing: it doesn't give up the four replacements the group owes.
    for (const tick of [2, 3, 4, 5]) {
      expect(fleet(tick)?.inService).toBe(0)
      expect(fleet(tick)?.started).toBe(0)
    }
    // Spot is back: all four are launched again, and serve once launched.
    expect(fleet(6)?.started).toBe(4)
    expect(fleet(6 + LAUNCH_TICKS)?.inService).toBe(4)
  })

  it('scaling in removes Spot Instances first, so the On-Demand base stays', () => {
    const record = night(
      nightScene({
        group: { ...BASE_AND_SPOT, min: 2, desired: 6, scaling: { targetCpuPercent: 50 } },
      }),
      crowd(12, 2),
    )
    const last = record.ticks.at(-1)?.fleets[0]
    expect(last?.inService).toBe(2)
    expect(last?.spot).toBe(0)
    for (const tick of record.ticks) {
      const fleet = tick.fleets[0]
      if (fleet) expect(fleet.inService + fleet.launching - fleet.spot).toBeGreaterThanOrEqual(2)
    }
  })
})

describe('an application failure', () => {
  it('fails every target’s load balancer health check, while EC2 health checks pass: nothing is replaced', () => {
    const record = night(nightScene(), crowd(6, 10, false), [APP_DOWN])
    for (const tick of record.ticks.slice(3)) {
      expect(tick.appDown).toBe(true)
      expect(tick.targetsInService).toBe(0)
      expect(tick.delivered).toBe(0)
      expect(tick.fleets[0]?.replaced).toBe(0)
      expect(tick.fleets[0]?.inService).toBe(4) // Still running, still paid for.
    }
  })

  it('with failover, Route 53 sends every kite to the back-soon page while the app is down', () => {
    const record = night(nightScene(), crowd(6, 10), [APP_DOWN])
    expect(record.ticks.slice(0, 3).every((tick) => tick.answeredBy === 'primary')).toBe(true)
    for (const tick of record.ticks.slice(3)) {
      expect(tick.answeredBy).toBe('secondary')
      expect(tick.backSoon).toBe(10)
      expect(tick.delivered).toBe(0)
    }
  })

  it('with a simple alias, the crowd keeps reaching the broken app, and gets nothing', () => {
    const scene = nightScene({ records: [{ name: 'seats', targetId: 'alb' }] })
    const record = night(scene, crowd(6, 10), [APP_DOWN])
    for (const tick of record.ticks.slice(3)) {
      expect(tick.backSoon).toBe(0)
      expect(tick.delivered).toBe(0)
    }
  })

  it('once the app is fixed, Route 53 answers with the load balancer again', () => {
    const record = night(nightScene(), crowd(8, 10), [{ ...APP_DOWN, untilTick: 5 }])
    expect(record.ticks[4]?.answeredBy).toBe('secondary')
    expect(record.ticks[5]?.answeredBy).toBe('primary')
    expect(record.ticks[5]?.delivered).toBe(10)
  })

  it('a crowd whose address leads to the preview books nothing, and gets no back-soon page', () => {
    // It is the record itself that is wrong, not a failover (Simon, 24 December 2026).
    const record = night(
      nightScene({ records: [{ name: 'seats', targetId: 'cdn' }] }),
      crowd(3, 10),
    )
    for (const tick of record.ticks)
      expect(tick).toMatchObject({ answeredBy: 'primary', blocked: 10, backSoon: 0, delivered: 0 })
  })

  it('a crowd at an address without a working record is turned away at Route 53', () => {
    const record = night(nightScene({ records: [] }), crowd(3, 10))
    expect(record.ticks.every((tick) => tick.blocked === 10 && tick.answeredBy === undefined)).toBe(
      true,
    )
  })
})

describe('what the fleet costs over the night', () => {
  it('a Spot Instance costs a third of the same On-Demand Instance', () => {
    expect(instanceCoins('small')).toBe(2)
    expect(instanceCoins('small', true)).toBeCloseTo(2 / 3)
    expect(instanceCoins('large', true)).toBeCloseTo(8 / 3)
  })

  it('is counted minute by minute: four small On-Demand Instances for an hour cost 8 coins', () => {
    const record = night(nightScene(), crowd(60, 10))
    expect(fleetCostOfRun(nightScene(), record)).toEqual({
      coins: 8,
      onDemandHours: 4,
      spotHours: 0,
    })
  })

  it('an On-Demand base with Spot above it costs less for the same fleet', () => {
    const scene = nightScene({ group: BASE_AND_SPOT })
    const record = night(scene, crowd(60, 10))
    // Two On-Demand at 2 coins an hour, two Spot at 2/3: 4 + 4/3 = 5.3 coins.
    expect(fleetCostOfRun(scene, record)).toEqual({ coins: 5.3, onDemandHours: 2, spotHours: 2 })
  })

  it('stops counting the Spot Instances AWS reclaimed until their replacements launch', () => {
    const scene = nightScene({ group: BASE_AND_SPOT })
    const calm = fleetCostOfRun(scene, night(scene, crowd(12, 10)))
    const reclaimed = fleetCostOfRun(scene, night(scene, crowd(12, 10), [RECLAIM]))
    expect(reclaimed.onDemandHours).toBe(calm.onDemandHours)
    expect(reclaimed.spotHours).toBeLessThan(calm.spotHours)
  })
})

describe('the Level 12 predicates', () => {
  const scene = nightScene({ group: BASE_AND_SPOT })
  const record = night(scene, crowd(6, 10), [APP_DOWN])
  const admitsOnly: Predicate = {
    kind: 'bucket-admits-only-distribution',
    bucketId: 'preview',
    distributionId: 'cdn',
  }

  it('the bucket admits only the distribution, to read single files', () => {
    expect(holds(admitsOnly, scene, record)).toBe(true)
    const withPolicy = (policy: BucketPolicyStatement[], blockPublicAccess = true) =>
      holds(admitsOnly, nightScene({ bucket: { policy, blockPublicAccess } }), record)
    expect(withPolicy([{ ...readByDistribution, actions: ['s3:Read', 's3:List'] }])).toBe(false)
    expect(
      withPolicy([
        readByDistribution,
        { effect: 'allow', principal: { kind: 'everyone' }, actions: ['s3:Read'] },
      ]),
    ).toBe(false)
    expect(
      withPolicy([
        readByDistribution,
        { effect: 'allow', principal: { kind: 'role', roleId: 'app-role' }, actions: ['s3:Read'] },
      ]),
    ).toBe(false)
    expect(withPolicy([readByDistribution], false)).toBe(false)
    expect(withPolicy([])).toBe(false)
  })

  it('the distribution serves from the bucket, with origin access control', () => {
    const serves = (originAccessControl?: boolean): Predicate => ({
      kind: 'distribution-serves',
      distributionId: 'cdn',
      bucketId: 'preview',
      ...(originAccessControl === undefined ? {} : { originAccessControl }),
    })
    expect(holds(serves(), scene, record)).toBe(true)
    expect(holds(serves(true), scene, record)).toBe(true)
    expect(holds(serves(false), scene, record)).toBe(false)
    const root = (defaultRootObject: string): Predicate => ({
      kind: 'distribution-serves',
      distributionId: 'cdn',
      bucketId: 'preview',
      defaultRootObject,
    })
    expect(holds(root('index.html'), scene, record)).toBe(true)
    expect(holds(root('back-soon.html'), scene, record)).toBe(false)
  })

  it('a record answers with its target, and fails over as asked', () => {
    const answers = (failoverTargetId?: string): Predicate => ({
      kind: 'record-answers',
      zoneId: 'zone',
      name: 'seats',
      targetId: 'alb',
      ...(failoverTargetId === undefined ? {} : { failoverTargetId }),
    })
    expect(holds(answers('cdn'), scene, record)).toBe(true)
    expect(
      holds(answers(), nightScene({ records: [{ name: 'seats', targetId: 'alb' }] }), record),
    ).toBe(true)
    expect(
      holds(answers('cdn'), nightScene({ records: [{ name: 'seats', targetId: 'alb' }] }), record),
    ).toBe(false)
  })

  it('the group buys Spot above an On-Demand base of at least the number given', () => {
    const buys = (onDemandBase: number): Predicate => ({
      kind: 'group-buys-spot',
      groupId: 'asg',
      onDemandBase,
    })
    expect(holds(buys(2), scene, record)).toBe(true)
    expect(holds(buys(3), scene, record)).toBe(false)
    expect(holds(buys(0), nightScene(), record)).toBe(false)
  })

  it('every kite got an answer, a booking or the back-soon page, on every tick', () => {
    const throughout: Predicate = { kind: 'crowd-answered-throughout', excuse: [] }
    expect(holds(throughout, scene, record)).toBe(true)
    // Without failover, the kites sent to the broken app get nothing.
    const noFailover = nightScene({
      group: BASE_AND_SPOT,
      records: [{ name: 'seats', targetId: 'alb' }],
    })
    expect(holds(throughout, noFailover, night(noFailover, crowd(6, 10), [APP_DOWN]))).toBe(false)
  })

  it('excuses the kites lost while the On-Demand base serves alone through a Spot reclaim, only when asked to', () => {
    const rush = night(scene, crowd(10, 20), [RECLAIM])
    expect(rush.ticks.some((tick) => tick.spotUnavailable && tick.dropped > 0)).toBe(true)
    // The replacements launch on the first tick after the window, and serve two later.
    const firstBack = RECLAIM.atTick + 4 + LAUNCH_TICKS
    expect(rush.ticks[firstBack - 1]?.dropped).toBeGreaterThan(0)
    expect(rush.ticks[firstBack]?.dropped).toBe(0)
    const strict: Predicate = { kind: 'crowd-answered-throughout', excuse: [] }
    const lenient: Predicate = { kind: 'crowd-answered-throughout', excuse: ['spot-reclaim'] }
    expect(holds(strict, scene, rush)).toBe(false)
    expect(holds(lenient, scene, rush)).toBe(true)
    // A kite lost after that is not excused.
    const late = structuredClone(rush)
    const after = late.ticks[firstBack]!
    after.delivered -= 5
    after.dropped += 5
    expect(holds(lenient, scene, late)).toBe(false)
  })

  it('failed over while the app was down: only with a failover record', () => {
    const failedOver: Predicate = { kind: 'crowd-failed-over-while-app-down' }
    expect(holds(failedOver, scene, record)).toBe(true)
    const noFailover = nightScene({ records: [{ name: 'seats', targetId: 'alb' }] })
    expect(holds(failedOver, noFailover, night(noFailover, crowd(6, 10), [APP_DOWN]))).toBe(false)
    // A night with no failure never shows it.
    expect(holds(failedOver, scene, night(scene, crowd(6, 10)))).toBe(false)
  })

  it('sold through the Spot reclaim: with an On-Demand base, not all Spot', () => {
    const sold: Predicate = { kind: 'crowd-sold-through-spot-reclaim' }
    expect(holds(sold, scene, night(scene, crowd(8, 10), [RECLAIM]))).toBe(true)
    const allSpot = nightScene({ group: ALL_SPOT })
    expect(holds(sold, allSpot, night(allSpot, crowd(8, 10), [RECLAIM]))).toBe(false)
    // All On-Demand is never touched by a reclaim.
    expect(holds(sold, nightScene(), night(nightScene(), crowd(8, 10), [RECLAIM]))).toBe(true)
    // A night with no reclaim doesn't show it.
    expect(holds(sold, scene, night(scene, crowd(8, 10)))).toBe(false)
  })

  it('the fleet cost no more than the budget', () => {
    const onDemand = night(nightScene(), crowd(60, 10))
    const mixed = night(scene, crowd(60, 10))
    const budget: Predicate = { kind: 'crowd-fleet-cost-at-most', coins: 6 }
    expect(holds(budget, nightScene(), onDemand)).toBe(false) // 8 coins
    expect(holds(budget, scene, mixed)).toBe(true) // 5.3 coins
  })
})

describe('scene validation for Spot', () => {
  const problems = (scene: Scene) => validateScene(scene).map((problem) => problem.message)

  it('accepts an On-Demand base from none to the group’s maximum', () => {
    for (const onDemandBase of [0, 2, 8])
      expect(
        problems(nightScene({ group: { purchase: { onDemandBase, spotAboveBase: true } } })),
      ).toEqual([])
  })

  it('refuses a base above the maximum, below none, or not whole', () => {
    for (const onDemandBase of [9, -1, 1.5])
      expect(
        problems(nightScene({ group: { purchase: { onDemandBase, spotAboveBase: true } } })),
      ).toEqual(['"bookings fleet" needs an On-Demand base from 0 to its maximum (8).'])
  })
})
