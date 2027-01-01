// The bucket behind glass (ADR 0068). Simon, 24 December 2026: "Visually it's as though S3 is
// behind thick impenetrable glass, and theres another glass tube acting as a conduit to the
// vpc."
//
// What the picture must not get wrong about AWS:
// - Block Public Access turns away public access. It doesn't stop requests signed for a
//   principal the account's policies allow, wherever they come from:
//   https://docs.aws.amazon.com/AmazonS3/latest/userguide/access-control-block-public-access.html
// - A gateway endpoint is a route in a subnet's route table. It gives no permission, and has
//   nothing to do with Block Public Access:
//   https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html

import { describe, expect, it } from 'vitest'
import { resourcesOfKind, type Scene } from '../../src/engine'
import { removeRoute, setBlockPublicAccess, setPublicRead, setRoute } from '../../src/game/edits'
import { JAR_MOVES, jarAt } from '../../src/game/glass'
import {
  contains,
  isShortBucket,
  jarAround,
  jarOver,
  layoutScene,
  SKY,
  tubeOf,
  endpointLabel,
} from '../../src/game/layout'
import { buildScript, type KiteScript } from '../../src/game/playback'
import { createStore } from '../../src/game/store'
import { LEVELS, runLevel, type Level } from '../../src/levels'
import { openSky, picturesIn, withPictures } from './skyRecorder'

const levelOf = (slug: string): Level => LEVELS.find((each) => each.slug === slug)!
const skyway = levelOf('skyway')
const underLock = levelOf('under-lock')

/** Every kite's flight over a scene of a level's. */
function scriptsOver(level: Level, scene: Scene): Map<string, KiteScript> {
  const layout = layoutScene(scene)
  const run = runLevel(level, scene)
  return new Map(
    run.kiteRuns.map((kiteRun, index) => [
      kiteRun.kite.id,
      buildScript(kiteRun, scene, layout, index),
    ]),
  )
}
const bucketBeats = (script: KiteScript, bucketId: string) =>
  script.beats.filter(({ step }) => step.at.kind === 'resource' && step.at.id === bucketId)
/** On the outline of a rectangle, to the pixel. */
const onEdge = (rect: ReturnType<typeof jarAround>, { x, y }: { x: number; y: number }) =>
  contains(rect, { x, y }) &&
  [x - rect.x, rect.x + rect.width - x, y - rect.y, rect.y + rect.height - y].some(
    (gap) => Math.abs(gap) < 0.5,
  )

describe('the bell jar', () => {
  it('stands over a bucket exactly when Block Public Access is on, in every level', () => {
    let buckets = 0
    for (const level of LEVELS)
      for (const scene of [level.initialScene, level.referenceSolution])
        for (const bucket of resourcesOfKind(scene, 's3-bucket')) {
          buckets++
          for (const on of [true, false]) {
            const changed = setBlockPublicAccess(scene, bucket.id, on)
            const layout = layoutScene(changed)
            const cloud = layout.clouds[bucket.id]!
            expect(jarOver(changed, layout, bucket.id)).toEqual(on ? jarAround(cloud) : null)
          }
        }
    expect(buckets).toBeGreaterThan(8)
  })

  it('holds its whole cloud, stays on the sky, and leaves room for the jar below it', () => {
    for (const level of LEVELS) {
      const layout = layoutScene(level.referenceSolution)
      const jars = resourcesOfKind(level.referenceSolution, 's3-bucket').map((bucket) => {
        const cloud = layout.clouds[bucket.id]!
        const jar = jarAround(cloud)
        expect(jar.x).toBeLessThan(cloud.x)
        expect(jar.x + jar.width).toBeGreaterThan(cloud.x + cloud.width)
        expect(jar.y).toBeLessThan(cloud.y)
        expect(jar.x + jar.width).toBeLessThanOrEqual(SKY.right)
        return { jar, short: isShortBucket(cloud) }
      })
      for (const { short } of jars) expect(short).toBe(level.id === 11)
      const [first, second] = jars
      // The upper one's name and its encryption are lettered between the two.
      if (first && second)
        expect(second.jar.y - (first.jar.y + first.jar.height)).toBeGreaterThan(20)
    }
  })

  it('comes down slowing as it lands, and lifts away until it is gone', () => {
    expect(jarAt(true, 0)).toEqual({ lifted: 1, alpha: 0 })
    expect(jarAt(true, JAR_MOVES)).toEqual({ lifted: 0, alpha: 1 })
    expect(jarAt(true, Infinity)).toEqual({ lifted: 0, alpha: 1 })
    expect(jarAt(false, 0)).toEqual({ lifted: 0, alpha: 1 })
    expect(jarAt(false, JAR_MOVES)).toBeNull()
    expect(jarAt(false, Infinity)).toBeNull()
    for (let since = 0; since < JAR_MOVES - 50; since += 50) {
      expect(jarAt(true, since + 50)!.lifted).toBeLessThan(jarAt(true, since)!.lifted)
      expect(jarAt(false, since + 50)!.lifted).toBeGreaterThan(jarAt(false, since)!.lifted)
    }
  })

  it('is lowered on Level 8 when its switch is turned on, and gone again after a reset', () =>
    withPictures((frames) => {
      const store = createStore(underLock)
      const sky = openSky(store, frames)
      const jarIn = (calls: string[]) => picturesIn(calls, 'construct.bell-jar').length > 0
      const flangeIn = (calls: string[]) => picturesIn(calls, 'construct.tube-flange').length > 0
      expect(jarIn(sky.draw(1000))).toBe(false)
      store.applyEdit((scene) => setBlockPublicAccess(scene, 'receipts', true))
      sky.draw(1000)
      expect(jarIn(sky.draw(1000 + JAR_MOVES / 2))).toBe(true)
      // The flange closes round the pipe only once the jar has landed.
      expect(flangeIn(sky.draw(1000 + JAR_MOVES / 2))).toBe(false)
      const down = sky.draw(1100 + JAR_MOVES)
      expect(jarIn(down)).toBe(true)
      expect(flangeIn(down)).toBe(true)
      store.reset()
      expect(jarIn(sky.draw(1200 + JAR_MOVES))).toBe(false)
      // Even in the middle of its fall: a reset puts it back at once, it doesn't lift away.
      store.applyEdit((scene) => setBlockPublicAccess(scene, 'receipts', true))
      sky.draw(3000)
      expect(jarIn(sky.draw(3000 + JAR_MOVES / 3))).toBe(true)
      store.reset()
      expect(jarIn(sky.draw(3010 + JAR_MOVES / 3))).toBe(false)
    }))
})

describe('a stranger', () => {
  it('is turned away at the glass, never inside it', () => {
    let turnedAway = 0
    for (const level of LEVELS)
      for (const script of scriptsOver(level, level.referenceSolution).values()) {
        const last = script.beats.at(-1)
        if (last?.step.check !== 'block-public-access' || last.step.result !== 'fail') continue
        turnedAway++
        expect(last.step.at.kind).toBe('resource')
        const id = last.step.at.kind === 'resource' ? last.step.at.id : ''
        const layout = layoutScene(level.referenceSolution)
        expect(onEdge(jarOver(level.referenceSolution, layout, id)!, last.position)).toBe(true)
      }
    expect(turnedAway).toBeGreaterThan(2)
  })

  it('gets into the cloud on Level 8, where there is no glass', () => {
    const scene = underLock.initialScene
    const layout = layoutScene(scene)
    const thief = [...scriptsOver(underLock, scene).values()].find(
      (script) => script.kiteRun.kite.destinationId === 'receipts',
    )!
    expect(thief.ending).not.toBe('blocked')
    const inside = bucketBeats(thief, 'receipts').at(-1)!
    expect(onEdge(jarAround(layout.clouds['receipts']!), inside.position)).toBe(false)
    expect(contains(layout.clouds['receipts']!, inside.position)).toBe(true)
  })
})

describe('the glass pipe', () => {
  it('is there exactly while a private subnet routes S3 traffic to the endpoint', () => {
    const start = skyway.initialScene
    expect(tubeOf(start, layoutScene(start))).toBeNull()
    const built = setRoute(start, 'rt-private', {
      destination: 's3',
      target: { kind: 'gateway-endpoint', service: 's3' },
    })
    const layout = layoutScene(built)
    const tube = tubeOf(built, layout)!
    // From the edge of the VPC, level, into the bucket's cloud. It was the edge of private
    // subnet B, as if the endpoint were B's (Simon, 1 January 2027).
    expect(tube.from.x).toBe(layout.vpc.x + layout.vpc.width)
    for (const subnet of built.subnets)
      expect(contains(layout.subnets[subnet.id]!, tube.from)).toBe(false)
    expect(tube.to.y).toBe(tube.from.y)
    expect(contains(layout.clouds['photos']!, tube.to)).toBe(true)
    const gone = removeRoute(built, 'rt-private', 's3')
    expect(tubeOf(gone, layoutScene(gone))).toBeNull()
  })

  // "Each subnet route table must have a route that sends traffic destined for the service to
  // the gateway endpoint": https://docs.aws.amazon.com/vpc/latest/privatelink/gateway-endpoints.html
  it('is named in every subnet whose route table uses it, and in no other', () => {
    const labels = (scene: Scene) => {
      const layout = layoutScene(scene)
      return Object.fromEntries(
        scene.subnets.map((subnet) => [subnet.id, endpointLabel(scene, layout, subnet)]),
      )
    }
    const none = { 'public-a': null, 'public-b': null, 'private-a': null, 'private-b': null }
    expect(labels(skyway.initialScene)).toEqual(none)
    // One table, so one route names both.
    const words = '✓ S3: routes to the gateway endpoint'
    expect(labels(skyway.referenceSolution)).toEqual({
      ...none,
      'private-a': words,
      'private-b': words,
    })
    // Were the two to have a table each, only the one with the route would be named.
    const apart = structuredClone(skyway.referenceSolution)
    apart.routeTables.push({ id: 'rt-private-b', name: 'Private route table B', routes: [] })
    apart.subnets.find((subnet) => subnet.id === 'private-b')!.routeTableId = 'rt-private-b'
    expect(labels(apart)).toEqual({ ...none, 'private-a': words })
    expect(tubeOf(apart, layoutScene(apart))).toEqual(
      tubeOf(skyway.referenceSolution, layoutScene(skyway.referenceSolution)),
    )
    // Level 11's VPC is narrow, and so are its words.
    expect(labels(levelOf('rain-on-demand').referenceSolution)['private-a']).toBe('✓ S3 endpoint')
  })

  // Simon: "Does the skyway connect after s3 public access has been turned off?" It does.
  it('has nothing to do with Block Public Access: an endpoint is a road, not a permission', () => {
    for (const level of LEVELS)
      for (const scene of [level.initialScene, level.referenceSolution])
        for (const { id } of resourcesOfKind(scene, 's3-bucket')) {
          const [on, off] = [true, false].map((each) => setBlockPublicAccess(scene, id, each))
          expect(tubeOf(on!, layoutScene(on!))).toEqual(tubeOf(off!, layoutScene(off!)))
        }
  })

  it('carries the uploads from its mouth to the bucket, with the jar on or off', () => {
    for (const on of [true, false]) {
      const scene = setBlockPublicAccess(skyway.referenceSolution, 'photos', on)
      const tube = tubeOf(scene, layoutScene(scene))!
      const upload = scriptsOver(skyway, scene).get('green-1')!
      const [arrival] = bucketBeats(upload, 'photos')
      expect(arrival?.via).toEqual(tube.from)
      expect(arrival?.position).toEqual(tube.to)
      expect(upload.ending).toBe('delivered')
    }
  })

  it('takes a server with no permission only as far as the glass', () => {
    const scene = structuredClone(skyway.referenceSolution)
    for (const role of resourcesOfKind(scene, 'iam-role')) role.statements = []
    const layout = layoutScene(scene)
    const refused = scriptsOver(skyway, scene).get('green-1')!
    const last = refused.beats.at(-1)!
    expect(last.step.check).toBe('iam')
    expect(last.step.result).toBe('fail')
    expect(last.position).toEqual({
      x: jarOver(scene, layout, 'photos')!.x,
      y: tubeOf(scene, layout)!.to.y,
    })
  })

  it('is not used by traffic that goes round by the NAT Gateway, which passes the glass', () => {
    const level = levelOf('the-rain-store')
    const scene = level.referenceSolution
    expect(tubeOf(scene, layoutScene(scene))).toBeNull()
    const layout = layoutScene(scene)
    const bucket = resourcesOfKind(scene, 's3-bucket')[0]!
    expect(bucket.blockPublicAccess).toBe(true)
    const uploads = [...scriptsOver(level, scene).values()].filter(
      (script) => script.kiteRun.kite.kind === 'friendly' && bucketBeats(script, bucket.id).length,
    )
    expect(uploads.length).toBeGreaterThan(0)
    for (const upload of uploads) {
      // Signed for its role, it gets inside the jar.
      expect(contains(layout.clouds[bucket.id]!, bucketBeats(upload, bucket.id)[0]!.position)).toBe(
        true,
      )
      expect(upload.ending).toBe('delivered')
    }
  })
})

describe('a public policy', () => {
  it('can’t be added under the jar: S3 refuses it', () => {
    const scene = setBlockPublicAccess(skyway.referenceSolution, 'photos', true)
    expect(setPublicRead(scene, 'photos', true)).toEqual(scene)
  })
})
