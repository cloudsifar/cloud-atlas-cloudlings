// Level 12 in the sky and on the cards (ADR 0036): the edits for records, the distribution,
// its bucket statement and Spot; where the edge is drawn; the night played fast through
// its quiet minutes; and the figures the morning quotes.

import { describe, expect, it } from 'vitest'
import { validateScene, type Scene } from '../../src/engine'
import {
  crowdClock,
  crowdRealDuration,
  crowdRunDuration,
  heldMinutes,
  HELD_MINUTE_DURATION,
  isLongNight,
  playedTicks,
  STATION_BOARD,
  TICK_DURATION,
} from '../../src/game/crowdPlayback'
import {
  distributionActions,
  placeFromPalette,
  setDistribution,
  setDistributionAccess,
  setGroupPurchase,
  setGroupSettings,
  setRecordFailover,
  setRecordTarget,
} from '../../src/game/edits'
import {
  dropZones,
  EDGE_COLUMN,
  hasEdge,
  layoutScene,
  readoutOnBoard,
  SKY,
  skyExtrasOf,
  spriteIdFor,
  zoneAt,
} from '../../src/game/layout'
import { LEVELS, runLevel, withFigures } from '../../src/levels'

const level = LEVELS.find((candidate) => candidate.slug === 'opening-night')
if (!level) throw new Error('Level 12 is missing')
const reference = level.referenceSolution
const find = (scene: Scene, id: string) => scene.resources.find((resource) => resource.id === id)

describe('the edits for the edge and the fleet', () => {
  const withEverything = () => {
    let scene = structuredClone(level.initialScene)
    for (const entry of level.palette) scene = placeFromPalette(scene, entry)
    return scene
  }

  it('points a record at a target, and gives and takes away its failover', () => {
    let scene = setRecordTarget(withEverything(), 'studio-zone', 'seats', 'bookings-alb')
    scene = setRecordFailover(scene, 'studio-zone', 'seats', {
      distributionId: 'yukidako-preview-distribution',
      page: 'back-soon.html',
    })
    const zone = find(scene, 'studio-zone')
    expect(zone?.kind === 'route53-zone' && zone.records[1]).toEqual({
      name: 'seats',
      targetId: 'bookings-alb',
      failoverTargetId: 'yukidako-preview-distribution',
      failoverPage: 'back-soon.html',
    })
    scene = setRecordFailover(scene, 'studio-zone', 'seats', null)
    const simple = find(scene, 'studio-zone')
    expect(simple?.kind === 'route53-zone' && simple.records[1]).toEqual({
      name: 'seats',
      targetId: 'bookings-alb',
    })
  })

  it('sets a distribution’s origin, origin access control and root object', () => {
    const scene = setDistribution(withEverything(), 'yukidako-preview-distribution', {
      originBucketId: 'preview-bucket',
      originAccessControl: true,
      defaultRootObject: 'index.html',
    })
    expect(find(scene, 'yukidako-preview-distribution')).toMatchObject({
      originBucketId: 'preview-bucket',
      originAccessControl: true,
      defaultRootObject: 'index.html',
    })
  })

  it('keeps one statement per distribution in the bucket policy, in a fixed order', () => {
    let scene = setDistributionAccess(
      withEverything(),
      'preview-bucket',
      'yukidako-preview-distribution',
      ['s3:List', 's3:Read'],
    )
    expect(distributionActions(scene, 'preview-bucket', 'yukidako-preview-distribution')).toEqual([
      's3:Read',
      's3:List',
    ])
    scene = setDistributionAccess(scene, 'preview-bucket', 'yukidako-preview-distribution', [
      's3:Read',
    ])
    const bucket = find(scene, 'preview-bucket')
    expect(bucket?.kind === 's3-bucket' && bucket.policy).toEqual([
      {
        effect: 'allow',
        principal: { kind: 'distribution', distributionId: 'yukidako-preview-distribution' },
        actions: ['s3:Read'],
      },
    ])
    scene = setDistributionAccess(scene, 'preview-bucket', 'yukidako-preview-distribution', [])
    const empty = find(scene, 'preview-bucket')
    expect(empty?.kind === 's3-bucket' && empty.policy).toEqual([])
  })

  it('buys Spot above an On-Demand base, never bigger than the group, and all On-Demand again', () => {
    let scene = setGroupPurchase(withEverything(), 'bookings-fleet', {
      onDemandBase: 9,
      spotAboveBase: true,
    })
    const fleet = () => {
      const found = find(scene, 'bookings-fleet')
      if (found?.kind !== 'auto-scaling-group') throw new Error('no fleet')
      return found
    }
    expect(fleet().purchase).toEqual({ onDemandBase: fleet().max, spotAboveBase: true })
    scene = setGroupSettings(scene, 'bookings-fleet', { max: 10 })
    scene = setGroupPurchase(scene, 'bookings-fleet', { onDemandBase: 6, spotAboveBase: true })
    // Lowering the maximum below the base lowers the base with it.
    scene = setGroupSettings(scene, 'bookings-fleet', { max: 3 })
    expect(fleet().purchase).toEqual({ onDemandBase: 3, spotAboveBase: true })
    expect(
      validateScene(scene).filter((problem) => problem.subjectId === 'bookings-fleet'),
    ).toEqual([])
    scene = setGroupPurchase(scene, 'bookings-fleet', { onDemandBase: 2, spotAboveBase: false })
    expect(fleet().purchase).toBeUndefined()
  })
})

describe('where the edge is drawn', () => {
  it('puts Route 53 and CloudFront in the edge column beside the VPC, clear of the kites', () => {
    const layout = layoutScene(reference)
    for (const id of ['studio-zone', 'yukidako-preview-distribution']) {
      const rect = layout.clouds[id]!
      expect(rect.x).toBeGreaterThanOrEqual(EDGE_COLUMN.x)
      expect(rect.x + rect.width).toBeLessThanOrEqual(EDGE_COLUMN.x + EDGE_COLUMN.width)
      expect(rect.y).toBeGreaterThanOrEqual(EDGE_COLUMN.y)
      expect(rect.y + rect.height).toBeLessThanOrEqual(EDGE_COLUMN.y + EDGE_COLUMN.height)
      // Above the Cloudlings' resting kites, which hang 92 px above their feet.
      expect(rect.y + rect.height).toBeLessThan(SKY.groundY - 92 - 15)
    }
    // The VPC is narrowed to make room, as for Level 11's Regional column.
    expect(layout.vpc.x + layout.vpc.width).toBeLessThan(EDGE_COLUMN.x)
  })

  it('draws the edge low, as altitude means nearness to the internet: Route 53 lowest, CloudFront just above', () => {
    const layout = layoutScene(reference)
    const fog = layout.clouds['studio-zone']!
    const edge = layout.clouds['yukidako-preview-distribution']!
    // Route 53 below CloudFront: every kite asks for its address first.
    expect(fog.y).toBeGreaterThan(edge.y + edge.height)
    // CloudFront in the public band, with the load balancer: the edge nearest the viewers,
    // not up among the private subnets.
    const middle = edge.y + edge.height / 2
    expect(middle).toBeGreaterThan(SKY.low.top)
    expect(middle).toBeLessThan(SKY.low.bottom)
    // Its origin, the bucket, is above it: the edge asks the origin from below.
    expect(layout.clouds['preview-bucket']!.y).toBeLessThan(edge.y)
  })

  it('takes a distribution dropped in the edge column, and not in the VPC', () => {
    const layout = layoutScene(reference)
    const zones = dropZones(layout, 'cloudfront-distribution', [])
    const middle = { x: EDGE_COLUMN.x + EDGE_COLUMN.width / 2, y: EDGE_COLUMN.y + 60 }
    expect(zoneAt(zones, middle)).toBeDefined()
    expect(zoneAt(zones, { x: 400, y: (SKY.low.top + SKY.low.bottom) / 2 })).toBeUndefined()
  })

  it('draws the bucket the full height of its column beside the edge, and the readout on its board', () => {
    // Simon, 9 December 2026: only the level with two buckets draws them shorter
    // (tests/game/s3Column.test.ts).
    expect(hasEdge(level.initialScene)).toBe(true)
    const extras = skyExtrasOf(level)
    const bucket = find(reference, 'preview-bucket')!
    expect(spriteIdFor(bucket, reference, extras)).toBe('cloud.cumulonimbus.s3-bucket')
    const rect = layoutScene(reference, extras).clouds['preview-bucket']!
    expect(rect.height).toBe(380)
    expect(readoutOnBoard(reference, extras)).toBe(true)
    // Its caption runs about 34 pixels below it, and the board starts below that.
    expect(rect.y + rect.height + 34).toBeLessThan(STATION_BOARD.y)
  })
})

describe('the night, fast through its quiet minutes', () => {
  const night = runLevel(level, reference).crowd!

  it('is a long night by the clock, and is played to the end: the back-soon page answers', () => {
    expect(isLongNight(night)).toBe(true)
    expect(playedTicks(night)).toBe(night.ticks.length)
  })

  it('lasts about half a minute on screen, not seven hours of minutes at 1.25 s', () => {
    const seconds = crowdRealDuration(night) / 1000
    expect(seconds).toBeGreaterThan(20)
    expect(seconds).toBeLessThan(60)
    expect(crowdRunDuration(night)).toBe(night.ticks.length * TICK_DURATION + 1500)
  })

  it('plays the key moments at full pace: the reclaim, the zone, the app failing, the failover', () => {
    const minuteLength = (minute: number) => {
      // The clock's slope through the minute: how long it lasts on screen.
      let low = 0
      let high = crowdRealDuration(night)
      const target = minute * TICK_DURATION
      for (let step = 0; step < 60; step++) {
        const middle = (low + high) / 2
        if (crowdClock(night, middle) < target) low = middle
        else high = middle
      }
      const start = high
      low = start
      high = crowdRealDuration(night)
      for (let step = 0; step < 60; step++) {
        const middle = (low + high) / 2
        if (crowdClock(night, middle) < target + TICK_DURATION) low = middle
        else high = middle
      }
      return high - start
    }
    const at = (kind: string) => level.events.find((event) => event.kind === kind)!.atTick
    for (const minute of [at('spot-reclaim'), at('az-failure'), at('app-failure')])
      expect(minuteLength(minute)).toBeCloseTo(TICK_DURATION, 0)
    // A quiet minute late in the night, long after the outage, passes in a flash.
    expect(minuteLength(400)).toBeLessThan(100)
  })

  it('moves the clock forward, never back', () => {
    let last = -1
    for (let elapsed = 0; elapsed <= crowdRealDuration(night); elapsed += 53) {
      const time = crowdClock(night, elapsed)
      expect(time).toBeGreaterThanOrEqual(last)
      last = time
    }
    expect(crowdClock(night, crowdRealDuration(night))).toBeCloseTo(crowdRunDuration(night), 6)
  })

  it('leaves a short day as it was: every minute at 1.25 s, a held minute at three times that', () => {
    const storm = LEVELS.find((candidate) => candidate.slug === 'storm-front')!
    const day = runLevel(storm, storm.referenceSolution).crowd!
    expect(isLongNight(day)).toBe(false)
    expect(crowdRealDuration(day)).toBe(
      crowdRunDuration(day) + heldMinutes(day).length * (HELD_MINUTE_DURATION - TICK_DURATION),
    )
  })
})

describe('figures in the narrator’s words', () => {
  const figures = {
    'seats-sold': '1,998',
    'back-soon-visitors': '880',
    'preview-views': '68,700',
    'edge-terabytes': '19.9',
    'requests-per-file': '6',
  }

  it('fills each figure in, and leaves anything else in braces alone', () => {
    expect(withFigures('{seats-sold} seats; {requests-per-file} each; {other}', figures)).toBe(
      '1,998 seats; 6 each; {other}',
    )
  })
})
