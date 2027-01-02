// Level 4, Skyway (ADR 0040), played through with the game's own edits: CloudWatch's
// first reading, the red Cloudling at the NAT Gateway's door, the skyway, and Trusted
// Advisor's report cleared to three stars. Then the ways it can fall short.
//
// AWS behaviour this rests on (each tested in tests/engine/advisor.test.ts):
// - A NAT gateway lets instances in private subnets connect out, but "external services
//   can't initiate a connection with those instances"; it is charged by the hour and by
//   the GB processed:
//   https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html
//   https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-pricing.html
// - A gateway endpoint for S3 is a prefix-list route, with no additional charge:
//   https://docs.aws.amazon.com/vpc/latest/privatelink/gateway-endpoints.html
// - Trusted Advisor's checks and their statuses:
//   https://docs.aws.amazon.com/awssupport/latest/user/cost-optimization-checks.html
//   https://docs.aws.amazon.com/awssupport/latest/user/fault-tolerance-checks.html
//   https://docs.aws.amazon.com/awssupport/latest/user/security-checks.html

import { describe, expect, it } from 'vitest'
import { costOfScene, failingStep, type Scene } from '../../src/engine'
import { moveToSubnet, removeResource, setInstanceSize, setRoute } from '../../src/game/edits'
import { fateOf, STATION_BOARD } from '../../src/game/crowdPlayback'
import { layoutScene, readoutOnBoard, skyExtrasOf } from '../../src/game/layout'
import { whoUses } from '../../src/game/labels'
import { wellArchitectedShortfalls } from '../../src/game/starShortfalls'
import { createStore, narrationTextFor, type Store } from '../../src/game/store'
import { FACT_CARDS, inCrowd, LEVELS, runLevel } from '../../src/levels'
import { openSky, withPictures } from './skyRecorder'

const level = LEVELS.find((candidate) => candidate.slug === 'skyway')
if (!level) throw new Error('Level 4 is missing')

const stepId = (store: Store) => level.narration[store.getState().narrationIndex]?.id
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
const check = (run: Run, id: string) => run.advisor?.find((each) => each.id === id)?.status
const redStop = (run: Run) => {
  const result = run.kiteRuns.find((each) => each.kite.id === 'red-1')?.result
  return result ? failingStep(result) : undefined
}

const skyway = (scene: Scene) =>
  setRoute(scene, 'rt-private', {
    destination: 's3',
    target: { kind: 'gateway-endpoint', service: 's3' },
  })
const small = (scene: Scene) =>
  setInstanceSize(setInstanceSize(scene, 'upload-1', 'small'), 'upload-2', 'small')
const spread = (scene: Scene) => moveToSubnet(scene, 'upload-2', 'private-b')
const noNat = (scene: Scene) => removeResource(scene, 'nat')

describe('Level 4 played through', () => {
  it('starts in Frankfurt with both upload servers large, in one zone, and a NAT Gateway', () => {
    const start = level.initialScene
    const servers = start.resources.filter((resource) => resource.kind === 'ec2-instance')
    expect(
      servers.map((each) => each.kind === 'ec2-instance' && [each.subnetId, each.size]),
    ).toEqual([
      ['private-a', 'large'],
      ['private-a', 'large'],
    ])
    expect(level.region).toBe('eu-central-1')
    // NAT Gateway 8, load balancer 4, two large servers 16, bucket 1 (LEVEL_PLANS).
    expect(costOfScene(start).total).toBe(29)
    expect(costOfScene(level.referenceSolution).total).toBe(9)
  })

  it('measures, builds the skyway, clears the report, and earns three stars', () => {
    const store = createStore(level)
    const edit = (change: (scene: Scene) => Scene) => store.applyEdit(change)
    read(store, 'the-week')

    // The first flight: CloudWatch reads 10%; the uploads pay the NAT Gateway; the red
    // Cloudling is refused at its door.
    expect(stepId(store)).toBe('first-flight')
    let run = fly(store)
    expect(run.crowd?.ticks.every((tick) => tick.cpuPercent === 10)).toBe(true)
    // Lena's upload and Felix's, each of eight minutes: the visitors' questions need no road.
    expect(run.usage.natCarried).toEqual({ nat: 16 })
    expect(redStop(run)).toMatchObject({
      check: 'route',
      at: { kind: 'resource', id: 'nat' },
      ruleRef: 'outbound connections only',
    })
    // The report already has something for each colour.
    expect(run.advisor?.map((each) => each.status)).toEqual(['green', 'yellow', 'red', 'green'])
    read(store, 'what-it-showed', 'one-way')

    // The skyway: S3 traffic by the gateway endpoint. The NAT Gateway now carries nothing.
    expect(stepId(store)).toBe('skyway')
    edit(skyway)
    run = fly(store)
    expect(run.usage.natCarried).toEqual({ nat: 0 })
    expect(check(run, 'inactive-nat-gateways')).toBe('yellow')
    read(store, 'skyway-flown', 'trusted-advisor')

    // The report: a flight that falls short keeps the step, with its "not yet" words.
    expect(stepId(store)).toBe('report')
    edit(noNat)
    run = fly(store)
    expect(stepId(store)).toBe('report')
    expect(narrationTextFor(store.getState())).toBe(
      level.narration.find((step) => step.id === 'report')?.notYet,
    )
    expect(check(run, 'inactive-nat-gateways')).toBe('green')
    expect(check(run, 'low-utilization-ec2')).toBe('yellow')
    expect(check(run, 'ec2-az-balance')).toBe('red')
    edit(small)
    edit(spread)
    run = fly(store)
    expect(run.advisor?.every((each) => each.status === 'green')).toBe(true)
    // The level isn't finished yet: the red Cloudling hasn't gone for the covers.
    expect(run.stars.works).toBe(false)

    // His second try: the bucket itself, refused by Block Public Access.
    expect(stepId(store)).toBe('second-try')
    run = fly(store)
    expect(redStop(run)?.check).toBe('block-public-access')
    expect(run.objectives.every((objective) => objective.met)).toBe(true)
    expect(run.starCount).toBe(3)
    expect(stepId(store)).toBe('wrap')
  })

  it('says that one route served both private subnets because they share a route table', () => {
    // Simon, 1 January 2027: "If we make a change to private subnet B it affects private subnet A.
    // This is because they share a route table. But that is not always the case". Each subnet has one
    // table, and an endpoint's route goes into the tables chosen for it:
    // https://docs.aws.amazon.com/vpc/latest/privatelink/gateway-endpoints.html
    const tables = level.initialScene.subnets
      .filter((subnet) => subnet.id.startsWith('private'))
      .map((subnet) => subnet.routeTableId)
    expect(tables).toEqual(['rt-private', 'rt-private'])
    const said = level.narration.find((step) => step.id === 'skyway-flown')!.text
    expect(said).toContain('because here they share a [route table](card:route-table)')
    expect(said).toContain('Where each has its own, each needs the route.')
    // And each subnet's card says so before anything is changed.
    expect(whoUses(['Private subnet A', 'Private subnet B'], false)).toBe(
      'Shared by Private subnet A and Private subnet B: a change here changes both.',
    )
    expect(whoUses(['A', 'B', 'C'], false)).toBe(
      'Shared by A, B and C: a change here changes them all.',
    )
    expect(whoUses(['A', 'B', 'C'], true)).toBe('Shared by A, B and C.')
    expect(whoUses(['Public subnet A'], false)).toBe('Used by Public subnet A alone.')
    expect(FACT_CARDS['gateway-endpoint']!.points!.join(' ')).toContain('a route table each')
  })

  it('keeps the uploads on the public road until the route is added', () => {
    // Removing the NAT Gateway first leaves the private subnets no road to S3 at all.
    const run = runLevel(level, noNat(level.initialScene))
    expect(run.objectives.find((objective) => objective.id === 'uploads-land')?.met).toBe(false)
    for (const tick of run.crowd!.ticks) {
      const asking = tick.asking!
      expect(tick.delivered - asking.delivered).toBe(0)
      // The server answers the two visitors itself, with no road to S3 at all.
      expect(asking).toEqual({ demand: 2, delivered: 2, blocked: 0 })
    }
  })

  it('flies each named Cloudling’s kite in the crowd as its own journey goes', () => {
    const skies: Record<string, Scene> = {
      'as it starts': level.initialScene,
      'the skyway': skyway(level.initialScene),
      'no road at all': noNat(level.initialScene),
      'all built': level.referenceSolution,
    }
    for (const [name, scene] of Object.entries(skies)) {
      const run = runLevel(level, scene)
      const members = run.kiteRuns.filter((each) => inCrowd(each.kite, level.crowd!))
      expect(members.length).toBe(level.crowd!.kitesPerTick)
      for (const index of run.crowd!.ticks.keys())
        members.forEach(({ kite, result }, member) =>
          expect(fateOf(run.crowd!, member, index) === 'delivered', `${name}: ${kite.name}`).toBe(
            result.outcome === 'delivered',
          ),
        )
    }
  })

  it('lands as its rain ends, the red Cloudling’s own journey keeping real time', () =>
    withPictures((frames) => {
      const lands = (scene: Scene, toStep: string) => {
        const store = createStore(level)
        store.applyEdit(() => structuredClone(scene))
        for (let turn = 0; turn < 30 && stepId(store) !== toStep; turn++) {
          const { narrationIndex } = store.getState()
          store.acknowledgeNarration()
          if (store.getState().narrationIndex === narrationIndex) fly(store)
        }
        expect(stepId(store)).toBe(toStep)
        const sky = openSky(store, frames)
        sky.draw(1000)
        store.startRun()
        sky.view.play()
        let time = 1000
        while (store.getState().phase === 'flying' && time < 30000) sky.draw((time += 25))
        return time - 1000
      }
      // It took eleven and a half seconds, with a second downpour (Simon, 31 December 2026).
      for (const [scene, toStep] of [
        [level.initialScene, 'first-flight'],
        [level.referenceSolution, 'skyway'],
        [level.referenceSolution, 'second-try'],
      ] as const) {
        const took = lands(scene, toStep)
        expect(took, toStep).toBeGreaterThan(4000)
        expect(took, toStep).toBeLessThan(5500)
      }
    }))

  it('turns the zone check red if a server is removed instead of resized', () => {
    // One server alone would be cheap, but leaves a single zone: cost can't be bought
    // with resilience.
    const scene = noNat(skyway(level.initialScene))
    const one = {
      ...scene,
      resources: scene.resources.filter((resource) => resource.id !== 'upload-2'),
    }
    const run = runLevel(level, one)
    expect(check(run, 'ec2-az-balance')).toBe('red')
    expect(run.stars.works).toBe(false)
  })

  it('withholds the third star from medium servers, and says why', () => {
    const scene = spread(
      setInstanceSize(
        setInstanceSize(noNat(skyway(level.initialScene)), 'upload-1', 'medium'),
        'upload-2',
        'medium',
      ),
    )
    const run = runLevel(level, scene)
    // Every check is green at 20% CPU, so the level works...
    expect(run.stars.works).toBe(true)
    expect(run.stars.wellArchitected).toBe(false)
    // ...but the bill is 13 coins an hour, and the shortfall names the dearest.
    expect(wellArchitectedShortfalls(level, scene, run)).toEqual([
      'The sky costs 13 coins an hour, over the budget of 10. The dearest: Application Load Balancer (4), Upload server 1 (4), Upload server 2 (4).',
    ])
  })

  it('draws the bucket the full height of its column, and CloudWatch’s readout on its board', () => {
    // Simon, 9 December 2026: "It needs to span the full height of the sky, like its
    // namesake cloud" (tests/game/s3Column.test.ts).
    const extras = skyExtrasOf(level)
    const bucket = layoutScene(level.initialScene, extras).clouds.photos!
    expect(bucket.height).toBe(380)
    expect(readoutOnBoard(level.initialScene, extras)).toBe(true)
    // Its caption runs about 34 pixels below it, and the board starts below that.
    expect(bucket.y + bucket.height + 34).toBeLessThan(STATION_BOARD.y)
  })
})
