// Level 12, Opening Night (ADR 0036): played through the way a player plays it, with the
// game's own edits and flights, step by step. The preview goes out through CloudFront
// from a private bucket; bookings open behind a load balancer; seats fails over to the
// back-soon page; and the night, 18:00 to 01:00, brings a Spot reclaim, the loss of zone
// a and a hasty fix that takes the booking app down.
//
// AWS behaviour behind the steps (tests/engine/edge.test.ts and festival-night.test.ts
// have the rules):
// - CloudFront origin access control, with a bucket policy naming the distribution:
//   https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html
// - 403, not 404, for a missing object without s3:ListBucket:
//   https://aws.amazon.com/premiumsupport/knowledge-center/404-error-nosuchkey-s3
// - Route 53 failover with an alias that evaluates the load balancer's target health:
//   https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-types.html
// - Spot interruptions, and an On-Demand base with Spot above it:
//   https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-instance-termination-notices.html
//   https://docs.aws.amazon.com/autoscaling/ec2/userguide/mixed-instances-groups-set-up-overview.html

import { describe, expect, it } from 'vitest'
import {
  clockAt,
  evaluatePredicate,
  failingStep,
  fleetCostOfRun,
  type Scene,
} from '../../src/engine'
import {
  addSecurityGroupRule,
  placeFromPalette,
  removeResource,
  removeSecurityGroupRule,
  setDatabaseMultiAz,
  setDistribution,
  setDistributionAccess,
  setGroupPurchase,
  setGroupSettings,
  setListener,
  setRecordFailover,
  setRecordTarget,
  setRoute,
  setTargetRegistered,
  setWebAclRule,
} from '../../src/game/edits'
import { minutesOfDay, lightAt, shadowStrength, timeOfDayAt } from '../../src/game/light'
import { wellArchitectedShortfalls } from '../../src/game/starShortfalls'
import { createStore, narrationTextFor, type Store } from '../../src/game/store'
import { LEVELS, narrationFigures, runLevel } from '../../src/levels'

const level = LEVELS.find((candidate) => candidate.slug === 'opening-night')
if (!level) throw new Error('Level 12 is missing')

const entry = (id: string) => {
  const found = level.palette.find((candidate) => candidate.resource.id === id)
  if (!found) throw new Error(`no "${id}" in the tray`)
  return found
}
const stepId = (store: Store) => level.narration[store.getState().narrationIndex]?.id
const stepIndex = (id: string) => level.narration.findIndex((step) => step.id === id)
const fly = (store: Store) => {
  const run = store.startRun()
  store.finishRun()
  return run
}
const read = (store: Store, ...ids: string[]) => {
  for (const id of ids) {
    expect(stepId(store)).toBe(id)
    store.acknowledgeNarration()
  }
}
type Run = ReturnType<Store['startRun']>
const outcome = (run: Run, id: string) =>
  run.kiteRuns.find((each) => each.kite.id === id)?.result.outcome
const stopOf = (run: Run, id: string) => {
  const result = run.kiteRuns.find((each) => each.kite.id === id)?.result
  return result ? failingStep(result) : undefined
}
const event = <K extends string>(kind: K) => {
  const found = level.events.find((each) => each.kind === kind)
  if (!found) throw new Error(`no ${kind} on the night`)
  return found as Extract<(typeof level.events)[number], { kind: K }>
}

describe('Level 12 played through', () => {
  it('starts from an empty VPC, with the studio’s domain and the private preview bucket', () => {
    const start = level.initialScene
    expect(start.resources.map((resource) => resource.kind).sort()).toEqual([
      'route53-zone',
      's3-bucket',
    ])
    const zone = start.resources.find((resource) => resource.kind === 'route53-zone')
    expect(zone?.kind === 'route53-zone' && zone.records).toEqual([
      { name: 'watch', targetId: null },
      { name: 'seats', targetId: null },
    ])
    const bucket = start.resources.find((resource) => resource.kind === 's3-bucket')
    expect(bucket?.kind === 's3-bucket' && bucket.blockPublicAccess).toBe(true)
    expect(bucket?.kind === 's3-bucket' && bucket.policy).toEqual([])
    expect(start.securityGroups).toEqual([])
    // The night's flights play the crowd only from the night's step.
    expect(runLevel(level, level.referenceSolution, stepIndex('night') - 1).crowd).toBeNull()
    expect(runLevel(level, level.referenceSolution, stepIndex('night')).crowd).not.toBeNull()
  })

  it('builds the preview, the bookings, the failover and the night, and earns three stars', () => {
    const store = createStore(level)
    const edit = (change: (scene: Scene) => Scene) => store.applyEdit(change)

    // The story, and the edge: CloudFront and origin access control.
    read(store, 'welcome', 'preview', 'no-website', 'cloudfront', 'oac')
    expect(stepId(store)).toBe('place-cdn')
    edit((scene) => placeFromPalette(scene, entry('yukidako-preview-distribution')))
    edit((scene) =>
      setDistribution(scene, 'yukidako-preview-distribution', {
        originBucketId: 'preview-bucket',
        originAccessControl: true,
      }),
    )
    // Not yet: without a default root object, the address itself would ask for a list.
    expect(stepId(store)).toBe('place-cdn')
    edit((scene) =>
      setDistribution(scene, 'yukidako-preview-distribution', { defaultRootObject: 'index.html' }),
    )
    expect(stepId(store)).toBe('bucket-policy')
    // Reading and listing is more than the step asks: it waits for reading alone.
    edit((scene) =>
      setDistributionAccess(scene, 'preview-bucket', 'yukidako-preview-distribution', [
        's3:Read',
        's3:List',
      ]),
    )
    expect(stepId(store)).toBe('bucket-policy')
    edit((scene) =>
      setDistributionAccess(scene, 'preview-bucket', 'yukidako-preview-distribution', ['s3:Read']),
    )
    read(store, 'route53')
    edit((scene) => setRecordTarget(scene, 'studio-zone', 'watch', 'yukidako-preview-distribution'))
    expect(stepId(store)).toBe('preview-fly')

    // The artists watch; the anonymous Cloudling asks for the full film and gets 403.
    let run = fly(store)
    expect(['aoi', 'mei', 'kaito'].map((id) => outcome(run, id))).toEqual([
      'delivered',
      'delivered',
      'delivered',
    ])
    expect(stopOf(run, 'anonymous')?.ruleRef).toBe('403 Access Denied')
    expect(run.crowd).toBeNull()
    read(store, 'full-film')

    // 18:00: the bookings, from the requirements alone.
    read(store, 'bookings', 'requirements')
    expect(stepId(store)).toBe('front-door')
    edit((scene) => placeFromPalette(scene, entry('igw')))
    edit((scene) =>
      setRoute(scene, 'rt-public', {
        destination: 'internet',
        target: { kind: 'internet-gateway' },
      }),
    )
    edit((scene) => placeFromPalette(scene, entry('bookings-alb')))
    edit((scene) => setListener(scene, 'bookings-alb', 'https'))
    edit((scene) => placeFromPalette(scene, entry('bookings-waf')))
    edit((scene) =>
      setWebAclRule(scene, 'bookings-waf', 'core-rule-set', { kind: 'core-rule-set' }),
    )
    edit((scene) =>
      setWebAclRule(scene, 'bookings-waf', 'rate-based', { kind: 'rate-based', limit: 100 }),
    )
    edit((scene) =>
      addSecurityGroupRule(scene, 'bookings-alb-sg', 'inbound', {
        ports: 'https',
        peer: { kind: 'anywhere' },
      }),
    )
    expect(stepId(store)).toBe('fleet')
    edit((scene) => placeFromPalette(scene, entry('bookings-fleet')))
    edit((scene) => setTargetRegistered(scene, 'bookings-alb', 'bookings-fleet', true))
    edit((scene) =>
      setGroupSettings(scene, 'bookings-fleet', {
        max: 10,
        scaling: { targetCpuPercent: 70 },
      }),
    )
    edit((scene) =>
      addSecurityGroupRule(scene, 'bookings-fleet-sg', 'inbound', {
        ports: 'http',
        peer: { kind: 'security-group', securityGroupId: 'bookings-alb-sg' },
      }),
    )
    expect(stepId(store)).toBe('database')
    edit((scene) => placeFromPalette(scene, entry('bookings-db')))
    edit((scene) => setDatabaseMultiAz(scene, 'bookings-db', true))
    edit((scene) =>
      addSecurityGroupRule(scene, 'bookings-db-sg', 'inbound', {
        ports: 'mysql',
        peer: { kind: 'security-group', securityGroupId: 'bookings-fleet-sg' },
      }),
    )
    expect(stepId(store)).toBe('seats-record')
    edit((scene) => setRecordTarget(scene, 'studio-zone', 'seats', 'bookings-alb'))
    expect(stepId(store)).toBe('bookings-fly')

    // Aoi books; the red kites are caught by the web ACL; the anonymous Cloudling asks the
    // bucket for a list, which Block Public Access refuses.
    run = fly(store)
    expect(outcome(run, 'aoi')).toBe('delivered')
    expect(stopOf(run, 'red-script')?.check).toBe('waf')
    expect(stopOf(run, 'red-flood')?.check).toBe('waf')
    expect(stopOf(run, 'anonymous')?.check).toBe('block-public-access')
    expect(stopOf(run, 'anonymous')?.explanation).toContain('best practice')
    read(store, 'list-lesson', 'failover')

    // The back-soon page.
    expect(stepId(store)).toBe('back-soon')
    edit((scene) =>
      setRecordFailover(scene, 'studio-zone', 'seats', {
        distributionId: 'yukidako-preview-distribution',
        page: 'back-soon.html',
      }),
    )
    expect(stepId(store)).toBe('failover-fly')
    run = fly(store)
    // SSH on port 22, turned away by the load balancer's security group.
    expect(stopOf(run, 'anonymous')?.check).toBe('security-group')
    read(store, 'ssh-lesson', 'pricing')

    // Spot: an On-Demand base of 2, Spot above it.
    expect(stepId(store)).toBe('spot')
    edit((scene) =>
      setGroupPurchase(scene, 'bookings-fleet', { onDemandBase: 2, spotAboveBase: true }),
    )
    read(store, 'spot', 'night')

    // The night.
    expect(stepId(store)).toBe('night-flight')
    run = fly(store)
    expect(run.crowd).not.toBeNull()
    expect(outcome(run, 'anonymous')).toBe('delivered') // He books a ticket.
    expect(run.objectives.every((objective) => objective.met)).toBe(true)
    expect(stepId(store)).toBe('morning')
    // The morning quotes this player's own night.
    const figures = narrationFigures(run)
    const morning = narrationTextFor(store.getState())
    expect(morning).toContain(`${figures['seats-sold']} seats were sold`)
    expect(morning).toContain(`${figures['back-soon-visitors']} visits got the back-soon page`)
    expect(morning).not.toMatch(/\{[a-z-]+\}/)

    // Least privilege: this VPC's groups still allow all traffic out.
    expect(run.stars.leastPrivilege).toBe(false)
    expect(run.findings.every((finding) => finding.message.includes('out'))).toBe(true)
    edit((scene) => removeSecurityGroupRule(scene, 'bookings-alb-sg', 'outbound', 0))
    edit((scene) =>
      addSecurityGroupRule(scene, 'bookings-alb-sg', 'outbound', {
        ports: 'http',
        peer: { kind: 'security-group', securityGroupId: 'bookings-fleet-sg' },
      }),
    )
    edit((scene) => removeSecurityGroupRule(scene, 'bookings-fleet-sg', 'outbound', 0))
    edit((scene) =>
      addSecurityGroupRule(scene, 'bookings-fleet-sg', 'outbound', {
        ports: 'mysql',
        peer: { kind: 'security-group', securityGroupId: 'bookings-db-sg' },
      }),
    )
    edit((scene) => removeSecurityGroupRule(scene, 'bookings-db-sg', 'outbound', 0))
    run = fly(store)
    expect(run.findings).toEqual([])
    expect(run.starCount).toBe(3)
    read(store, 'morning', 'edge-numbers')
    expect(narrationTextFor(store.getState())).toBe(level.narration[stepIndex('finale')]?.text)
  })
})

describe('Level 12’s third star, and what it costs to miss it', () => {
  const withPurchase = (purchase: { onDemandBase: number; spotAboveBase: boolean } | null) => {
    const scene = structuredClone(level.referenceSolution)
    const fleet = scene.resources.find((resource) => resource.id === 'bookings-fleet')
    if (fleet?.kind !== 'auto-scaling-group') throw new Error('the fleet is missing')
    if (purchase === null) delete fleet.purchase
    else fleet.purchase = purchase
    return { scene, run: runLevel(level, scene) }
  }

  it('the reference, an On-Demand base of 2 with Spot above, earns all three', () => {
    const { run } = withPurchase({ onDemandBase: 2, spotAboveBase: true })
    expect(run.starCount).toBe(3)
  })

  it('all On-Demand works, but the bill is over the budget, and the results say so', () => {
    const { scene, run } = withPurchase(null)
    expect(run.stars.works).toBe(true)
    expect(run.stars.wellArchitected).toBe(false)
    const budget = level.stars.wellArchitected.predicates.find(
      (predicate) => predicate.kind === 'crowd-fleet-cost-at-most',
    )
    expect(budget?.kind === 'crowd-fleet-cost-at-most' && budget.coins).toBeLessThan(
      fleetCostOfRun(scene, run.crowd!).coins,
    )
    const shortfalls = wellArchitectedShortfalls(level, scene, run)
    expect(shortfalls).toHaveLength(1)
    expect(shortfalls[0]).toContain('over the budget')
  })

  it('all Spot is cheapest, but sells nothing while AWS takes the Spot Instances back', () => {
    const { scene, run } = withPurchase({ onDemandBase: 0, spotAboveBase: true })
    expect(run.stars.works).toBe(true)
    expect(run.stars.wellArchitected).toBe(false)
    const reclaim = run.crowd!.ticks.filter((tick) => tick.spotUnavailable)
    expect(reclaim.every((tick) => tick.delivered === 0 && tick.backSoon === tick.demand)).toBe(
      true,
    )
    const shortfalls = wellArchitectedShortfalls(level, scene, run)
    expect(shortfalls).toHaveLength(1)
    expect(shortfalls[0]).toContain('no seats sold')
  })
})

describe('Level 12’s words match its night', () => {
  const night = level.narration[stepIndex('night')]?.text ?? ''
  const start = level.crowd?.startsAt ?? ''

  it('says when the zone goes down and when the hasty fix takes the app down', () => {
    expect(night).toContain(`at ${clockAt(start, event('az-failure').atTick)} zone a goes down`)
    expect(night).toContain(`at ${clockAt(start, event('app-failure').atTick)} a hasty fix`)
    expect(level.narration[stepIndex('morning')]?.text).toContain(
      `down at ${clockAt(start, event('app-failure').atTick)}`,
    )
  })

  it('runs from 18:00 to 01:00, with the Spot reclaim in the rush', () => {
    expect(night).toContain('18:00 to 01:00')
    expect(clockAt(start, level.crowd?.ticks ?? 0)).toBe('01:00')
    const surge = event('crowd-surge')
    const peakFrom = surge.atTick + surge.rampTicks
    const reclaim = event('spot-reclaim')
    expect(reclaim.atTick).toBeGreaterThanOrEqual(peakFrom)
    expect(reclaim.atTick + reclaim.ticks).toBeLessThanOrEqual(peakFrom + surge.holdTicks)
  })

  it('gives the rush’s real peak, and a small instance’s real room', () => {
    const fleet = level.narration[stepIndex('fleet')]?.text ?? ''
    expect(fleet).toContain(`peaks at ${event('crowd-surge').peakKitesPerTick} kites a minute`)
    expect(fleet).toContain('room for 5')
  })

  it('sells about 2,000 seats before the site goes down in the reference night', () => {
    const run = runLevel(level, level.referenceSolution)
    const sold = Number(narrationFigures(run)['seats-sold'].replace(',', ''))
    expect(sold).toBeGreaterThanOrEqual(1950)
    expect(sold).toBeLessThanOrEqual(2050)
    // The edge served terabytes; the bucket a handful of requests per file.
    expect(Number(narrationFigures(run)['edge-terabytes'])).toBeGreaterThan(1)
    expect(narrationFigures(run)['requests-per-file']).toBe('6')
  })
})

describe('Level 12’s light', () => {
  it('is dim afternoon at 16:00, dusk at 18:00, night in the rush, and day in the morning', () => {
    const at = (id: string) =>
      timeOfDayAt(level.timeOfDay, level.narration, stepIndex(id), null) ?? -1
    expect(at('welcome')).toBe(16 * 60)
    expect(lightAt(at('welcome')).night).toBe(0)
    expect(at('bookings')).toBe(18 * 60)
    expect(lightAt(at('bookings')).dusk).toBeGreaterThan(0.5)
    expect(lightAt(minutesOfDay('19:30')).night).toBeGreaterThan(0.8)
    expect(lightAt(minutesOfDay('00:30')).night).toBe(1)
    // In the morning the sun casts the Cloudlings' shadows again (ADR 0058).
    expect(lightAt(at('morning'))).toEqual({ dusk: 0, night: 0, shadow: 1 })
  })

  // Simon, 23 December 2026: "when it's dusk and night time the shadow disappears".
  it('casts the Cloudlings’ shadows until dusk, and none from its height through the night', () => {
    const shadow = (clock: string) => shadowStrength('ap-northeast-1', minutesOfDay(clock))
    expect(shadow('16:00')).toBe(shadowStrength('ap-northeast-1', null))
    expect(shadow('17:30')).toBeGreaterThan(0)
    expect(shadow('17:30')).toBeLessThan(shadow('16:00'))
    for (const clock of ['18:15', '19:00', '19:30', '22:00', '00:30'])
      expect({ clock, shadow: shadow(clock) }).toEqual({ clock, shadow: 0 })
  })
})

describe('the Cloudlings’ shadows in each Region’s light', () => {
  // "dark shadow for brazil, very light shadow for frankfurt since it's overcast in
  // october, and mid range for the others".
  it('falls darkest in São Paulo, lightest in Frankfurt, between the two elsewhere', () => {
    const [virginia, frankfurt, saoPaulo, tokyo] = (
      ['us-east-1', 'eu-central-1', 'sa-east-1', 'ap-northeast-1'] as const
    ).map((region) => shadowStrength(region, null))
    expect(frankfurt).toBeGreaterThan(0)
    for (const middling of [virginia!, tokyo!]) {
      expect(middling).toBeGreaterThan(frankfurt! * 1.5)
      expect(middling).toBeLessThan(saoPaulo! / 1.3)
    }
  })
})

describe('the front door, in whatever order it is built', () => {
  // Simon, 24 December 2026: "I can't get past step 14 ... All settings appear correct but
  // two red kites are still getting through." The web ACL was associated only as it was
  // dropped in, so one dropped before the load balancer, or one whose load balancer went
  // back to the tray, hung under it protecting nothing. In AWS a web ACL is associated with
  // a resource it protects, and a resource has one web ACL at most:
  // https://docs.aws.amazon.com/waf/latest/developerguide/how-aws-waf-works-resources.html
  const webAcl = (scene: Scene) => {
    const found = scene.resources.find((each) => each.id === 'bookings-waf')
    return found?.kind === 'waf-web-acl' ? found : undefined
  }
  const frontDoor = level.narration.find((step) => step.id === 'front-door')!.advanceWhen
  const passes = (scene: Scene) =>
    frontDoor.kind === 'scene' && evaluatePredicate(scene, [], frontDoor.predicate)
  /** Everything built but the front door, whose clouds are still on the tray. */
  const withoutFrontDoor = ['igw', 'bookings-alb', 'bookings-waf'].reduce(
    (scene, id) => removeResource(scene, id),
    structuredClone(level.referenceSolution),
  )
  /** The settings the step asks for, made on the clouds' own cards. */
  const setUp = (scene: Scene) =>
    [
      (now: Scene) =>
        setRoute(now, 'rt-public', {
          destination: 'internet',
          target: { kind: 'internet-gateway' },
        }),
      (now: Scene) => setListener(now, 'bookings-alb', 'https'),
      (now: Scene) => setTargetRegistered(now, 'bookings-alb', 'bookings-fleet', true),
      (now: Scene) => setRecordTarget(now, 'studio-zone', 'seats', 'bookings-alb'),
      (now: Scene) =>
        setWebAclRule(now, 'bookings-waf', 'core-rule-set', { kind: 'core-rule-set' }),
      (now: Scene) =>
        setWebAclRule(now, 'bookings-waf', 'rate-based', { kind: 'rate-based', limit: 100 }),
    ].reduce((now, change) => change(now), scene)
  const redKites = (scene: Scene) => {
    const run = runLevel(level, scene, stepIndex('bookings-fly'))
    return ['red-script', 'red-flood'].map((id) => stopOf(run, id)?.check)
  }

  for (const order of [
    ['igw', 'bookings-alb', 'bookings-waf'],
    ['igw', 'bookings-waf', 'bookings-alb'],
    ['bookings-alb', 'igw', 'bookings-waf'],
    ['bookings-alb', 'bookings-waf', 'igw'],
    ['bookings-waf', 'igw', 'bookings-alb'],
    ['bookings-waf', 'bookings-alb', 'igw'],
  ])
    it(`passes the step and stops both red kites: ${order.join(', then ')}`, () => {
      const placed = order.reduce(
        (scene, id) => placeFromPalette(scene, entry(id)),
        withoutFrontDoor,
      )
      expect(webAcl(placed)?.loadBalancerId).toBe('bookings-alb')
      const scene = setUp(placed)
      expect(passes(scene)).toBe(true)
      expect(redKites(scene)).toEqual(['waf', 'waf'])
    })

  it('protects a load balancer that went back to the tray and came out again', () => {
    const without = removeResource(structuredClone(level.referenceSolution), 'bookings-alb')
    expect(webAcl(without)?.loadBalancerId).toBeNull()
    expect(passes(without)).toBe(false)
    const back = placeFromPalette(without, entry('bookings-alb'))
    // Its rules never left it.
    expect(webAcl(back)?.rules.map((rule) => rule.kind)).toEqual(['core-rule-set', 'rate-based'])
    const scene = setUp(back)
    expect(passes(scene)).toBe(true)
    expect(redKites(scene)).toEqual(['waf', 'waf'])
  })
})
