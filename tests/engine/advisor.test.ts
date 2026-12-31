// Level 4 (Skyway): a NAT Gateway's public address, what it carries, and Trusted Advisor.
//
// AWS behaviour these rest on:
// - A NAT gateway lets instances in private subnets "connect to services outside your VPC
//   but external services can't initiate a connection with those instances"; a public NAT
//   gateway has an Elastic IP address:
//   https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html
// - "You can't associate a security group with a NAT gateway":
//   https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-basics.html
// - A NAT gateway is charged for each hour it is provisioned and each GB it processes:
//   https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-pricing.html
// - Trusted Advisor's statuses: red, action recommended; yellow, investigation
//   recommended; green, no problem detected:
//   https://docs.aws.amazon.com/awssupport/latest/user/get-started-with-aws-trusted-advisor.html
// - Inactive NAT Gateways (yellow: processed 0 bytes in the last 30 days) and Low
//   utilization Amazon EC2 instances (yellow: 10% or less daily average CPU, and 5 MB or
//   less network I/O, on at least 4 of the previous 14 days):
//   https://docs.aws.amazon.com/awssupport/latest/user/cost-optimization-checks.html
// - Low utilization's recommended action: "Consider stopping or terminating instances that
//   have low utilization, or scale the number of instances by using Auto Scaling." Its
//   description: "you can often lower your costs by managing the number and size of your
//   instances" (same page). Cost Optimization Hub's "Rightsize": "Move to a smaller EC2
//   instance type of the same CPU architecture":
//   https://docs.aws.amazon.com/cost-management/latest/userguide/coh-optimization-strategies.html
// - Amazon EC2 Availability Zone Balance (red: instances in a single zone; yellow: in
//   several, but the highest and lowest counts differ by more than 20%). Recommended
//   action: balance them "by launching instances manually or by using Auto Scaling to do it
//   automatically":
//   https://docs.aws.amazon.com/awssupport/latest/user/fault-tolerance-checks.html
// - Amazon S3 Bucket Permissions (red: a policy allows public access and Block Public
//   Access is off; yellow: allowed but restricted by Block Public Access, or compliant
//   without full Block Public Access; green: compliant with Block Public Access on):
//   https://docs.aws.amazon.com/awssupport/latest/user/security-checks.html

import { describe, expect, it } from 'vitest'
import {
  advisorUsage,
  evaluateFlow,
  evaluatePredicate,
  failingStep,
  natDataCoins,
  natGatewaysCrossed,
  REQUESTS_PER_TICK,
  simulateCrowd,
  trustedAdvisor,
  type AdvisorCheckId,
  type CrowdMoment,
  type Flow,
  type Scene,
} from '../../src/engine'
import { BAD_RANGE_IP, byId, GREEN_IP, sceneWith, uploadRequest, workingScene } from './fixtures'

/** The red Cloudling aiming at the NAT Gateway's public address. */
const natProbe = (overrides: Partial<Flow> = {}): Flow => ({
  id: 'red-1',
  source: { kind: 'internet', ip: BAD_RANGE_IP },
  destination: { kind: 'resource', id: 'nat' },
  port: 443,
  payload: 'clean',
  intent: 'hostile',
  ...overrides,
})

/** The private subnets reach S3 by the gateway endpoint as well. */
const withEndpoint = (scene: Scene) => {
  byId(scene.routeTables, 'rt-private').routes.push({
    destination: 's3',
    target: { kind: 'gateway-endpoint', service: 's3' },
  })
}

/** The private subnets have no way out at all. */
const withoutRoad = (scene: Scene) => {
  byId(scene.routeTables, 'rt-private').routes = []
}

/** Uploads to the bucket, steady, for this many minutes. */
const UPLOADS = { loadBalancerId: 'alb', ip: GREEN_IP, backendCall: uploadRequest().backendCall }
const steady = (ticks: number, kites: number): CrowdMoment[] =>
  Array.from({ length: ticks }, () => ({ kites, surge: false }))

/** Both servers in one zone, as large instances: Level 4's starting sky. */
const crowded = (change: (scene: Scene) => void = () => {}) =>
  sceneWith((scene) => {
    for (const id of ['app-a', 'app-b']) {
      const instance = byId(scene.resources, id)
      if (instance.kind === 'ec2-instance') {
        instance.subnetId = 'private-a'
        instance.size = 'large'
      }
    }
    change(scene)
  })

const check = (scene: Scene, id: AdvisorCheckId, ticks = 8, kites = 4) => {
  const crowd = simulateCrowd(scene, UPLOADS, steady(ticks, kites))
  const found = trustedAdvisor(scene, advisorUsage(scene, [], crowd)).find((each) => each.id === id)
  if (!found) throw new Error(`no check "${id}"`)
  return found
}

describe('a kite aimed at the NAT Gateway’s public address', () => {
  it('reaches the gateway through the Internet Gateway, and is refused there', () => {
    const result = evaluateFlow(workingScene(), natProbe())
    expect(result.outcome).toBe('blocked')
    expect(result.trace.map((step) => [step.check, step.result])).toEqual([
      ['route', 'pass'],
      ['nacl', 'pass'],
      ['route', 'fail'],
    ])
    const stop = failingStep(result)!
    expect(stop.at).toEqual({ kind: 'resource', id: 'nat' })
    expect(stop.explanation).toMatch(/started on the internet/)
    // A NAT gateway has no security group to check.
    expect(result.trace.some((step) => step.check === 'security-group')).toBe(false)
  })

  it('is stopped first by a network ACL that denies it', () => {
    const scene = sceneWith((scene) => {
      byId(scene.networkAcls, 'nacl-default').inbound.unshift({
        number: 50,
        action: 'deny',
        peer: { kind: 'cidr', cidr: '198.51.100.0/24' },
        ports: 'all',
      })
    })
    const stop = failingStep(evaluateFlow(scene, natProbe()))!
    expect(stop.check).toBe('nacl')
  })

  it('finds no way in when the gateway’s subnet has no route to an Internet Gateway', () => {
    const scene = sceneWith((scene) => {
      byId(scene.routeTables, 'rt-public').routes = []
    })
    const stop = failingStep(evaluateFlow(scene, natProbe()))!
    expect([stop.check, stop.at.kind]).toEqual(['route', 'vpc'])
  })

  it('finds nothing to reach once the gateway is removed', () => {
    const scene = sceneWith((scene) => {
      scene.resources = scene.resources.filter((resource) => resource.id !== 'nat')
    })
    const result = evaluateFlow(scene, natProbe())
    expect(result.outcome).toBe('blocked')
    expect(failingStep(result)?.explanation).toMatch(/nothing there to reach/)
  })

  it('is not counted as traffic the gateway processed', () => {
    const scene = workingScene()
    expect(natGatewaysCrossed(scene, evaluateFlow(scene, natProbe()))).toEqual([])
  })
})

describe('what a NAT Gateway carries', () => {
  it('counts an upload that goes out through it, and none that takes the gateway endpoint', () => {
    const scene = workingScene()
    expect(natGatewaysCrossed(scene, evaluateFlow(scene, uploadRequest()))).toEqual(['nat'])
    const private_ = sceneWith(withEndpoint)
    expect(natGatewaysCrossed(private_, evaluateFlow(private_, uploadRequest()))).toEqual([])
  })

  it('counts a crowd’s served uploads tick by tick, and only those that had room', () => {
    const record = simulateCrowd(workingScene(), UPLOADS, steady(3, 4))
    expect(record.ticks.map((tick) => tick.natCarried)).toEqual([
      [{ natGatewayId: 'nat', kites: 4 }],
      [{ natGatewayId: 'nat', kites: 4 }],
      [{ natGatewayId: 'nat', kites: 4 }],
    ])
    // Two small instances have room for ten: the other kites time out and call nothing.
    const busy = simulateCrowd(workingScene(), UPLOADS, steady(1, 25))
    expect(busy.ticks[0]?.natCarried).toEqual([
      { natGatewayId: 'nat', kites: 2 * REQUESTS_PER_TICK.small },
    ])
    const endpoint = simulateCrowd(sceneWith(withEndpoint), UPLOADS, steady(3, 4))
    expect(endpoint.ticks.every((tick) => tick.natCarried.length === 0)).toBe(true)
  })

  it('answers those only asking from the server itself, so their kites need no road (Level 4)', () => {
    const mixed = { ...UPLOADS, onlyAsking: 2 }
    const record = simulateCrowd(workingScene(), mixed, steady(3, 4))
    for (const tick of record.ticks) {
      expect(tick).toMatchObject({ demand: 4, delivered: 4, cpuPercent: 40 })
      expect(tick.asking).toEqual({ demand: 2, delivered: 2, blocked: 0 })
      expect(tick.natCarried).toEqual([{ natGatewayId: 'nat', kites: 2 }])
    }
    // No route out of the private subnets: the uploads stop, the questions are answered.
    const roadless = simulateCrowd(sceneWith(withoutRoad), mixed, steady(3, 4))
    for (const tick of roadless.ticks) {
      expect(tick).toMatchObject({ delivered: 2, blocked: 2, dropped: 0 })
      expect(tick.asking).toEqual({ demand: 2, delivered: 2, blocked: 0 })
      expect(tick.natCarried).toEqual([])
    }
    // With room for ten of 25, each side gets its share of the room.
    const busy = simulateCrowd(workingScene(), { ...UPLOADS, onlyAsking: 5 }, steady(1, 25))
    expect(busy.ticks[0]).toMatchObject({
      delivered: 10,
      dropped: 15,
      asking: { demand: 5, delivered: 2, blocked: 0 },
    })
    expect(busy.ticks[0]?.natCarried).toEqual([{ natGatewayId: 'nat', kites: 8 }])
    // A crowd with nobody only asking says nothing of them.
    expect(simulateCrowd(workingScene(), UPLOADS, steady(1, 4)).ticks[0]!.asking).toBeUndefined()
  })

  it('charges a coin of data processing for every four connections', () => {
    expect([0, 3, 4, 7, 8, 34].map(natDataCoins)).toEqual([0, 0, 1, 1, 2, 8])
  })
})

describe('Trusted Advisor', () => {
  it('runs the four checks, in their categories, with their real names', () => {
    const scene = crowded()
    const checks = trustedAdvisor(scene, advisorUsage(scene, [], null))
    expect(checks.map((each) => [each.name, each.category])).toEqual([
      ['Inactive NAT Gateways', 'cost-optimization'],
      ['Low utilization Amazon EC2 instances', 'cost-optimization'],
      ['Amazon EC2 Availability Zone Balance', 'fault-tolerance'],
      ['Amazon S3 Bucket Permissions', 'security'],
    ])
  })

  describe('Inactive NAT Gateways', () => {
    it('is green while the gateway carries uploads, and yellow once it carries nothing', () => {
      expect(check(crowded(), 'inactive-nat-gateways').status).toBe('green')
      const idle = check(crowded(withEndpoint), 'inactive-nat-gateways')
      expect(idle.status).toBe('yellow')
      expect(idle.findings[0]?.resourceIds).toEqual(['nat'])
    })

    it('counts the named kites’ uploads without a crowd, and the crowd’s with one', () => {
      const scene = crowded()
      const runs = [{ result: evaluateFlow(scene, uploadRequest()) }]
      expect(advisorUsage(scene, runs, null).natCarried).toEqual({ nat: 1 })
      // The named Cloudlings are the crowd's regulars, already among its kites.
      const crowd = simulateCrowd(scene, UPLOADS, steady(8, 4))
      expect(advisorUsage(scene, runs, crowd).natCarried).toEqual({ nat: 32 })
    })

    it('has nothing to check once the gateway is gone', () => {
      const gone = crowded((scene) => {
        withEndpoint(scene)
        scene.resources = scene.resources.filter((resource) => resource.id !== 'nat')
        byId(scene.routeTables, 'rt-private').routes = byId(
          scene.routeTables,
          'rt-private',
        ).routes.filter((route) => route.target.kind !== 'nat-gateway')
      })
      const result = check(gone, 'inactive-nat-gateways')
      expect([result.status, result.findings]).toEqual(['green', []])
    })
  })

  describe('Low utilization Amazon EC2 instances', () => {
    it('flags two large servers at 10% CPU, and is green once they are small', () => {
      // Four kites a minute; two large instances have room for 40: 10%.
      const large = check(crowded(), 'low-utilization-ec2')
      expect(large.status).toBe('yellow')
      expect(large.findings.map((each) => each.status)).toEqual(['yellow', 'yellow'])
      const small = crowded((scene) => {
        for (const id of ['app-a', 'app-b']) {
          const instance = byId(scene.resources, id)
          if (instance.kind === 'ec2-instance') instance.size = 'small'
        }
      })
      expect(check(small, 'low-utilization-ec2').status).toBe('green')
    })

    it('flags 10% or less, but not more', () => {
      // Two large instances have room for 40: 4 kites is 10%, 5 is 13%.
      expect(check(crowded(), 'low-utilization-ec2', 8, 4).status).toBe('yellow')
      expect(check(crowded(), 'low-utilization-ec2', 8, 5).status).toBe('green')
    })

    it('needs at least four low days (minutes) to flag an instance', () => {
      expect(check(crowded(), 'low-utilization-ec2', 3).status).toBe('green')
      expect(check(crowded(), 'low-utilization-ec2', 4).status).toBe('yellow')
    })

    it('counts an instance that serves nothing as idle', () => {
      const scene = crowded((scene) => {
        const loadBalancer = byId(scene.resources, 'alb')
        if (loadBalancer.kind === 'load-balancer') loadBalancer.targetIds = ['app-a']
        const instance = byId(scene.resources, 'app-a')
        if (instance.kind === 'ec2-instance') instance.size = 'small'
      })
      // app-a serves the crowd at 80%; app-b serves nobody.
      const result = check(scene, 'low-utilization-ec2')
      expect(result.findings.map((each) => [each.resourceIds[0], each.status])).toEqual([
        ['app-a', 'green'],
        ['app-b', 'yellow'],
      ])
    })

    it('judges nothing without CPU figures from a crowd', () => {
      const scene = crowded()
      const result = trustedAdvisor(scene, advisorUsage(scene, [], null)).find(
        (each) => each.id === 'low-utilization-ec2',
      )
      expect([result?.status, result?.findings]).toEqual(['green', []])
    })

    it('recommends managing their number and size: stop or terminate, Auto Scaling, or smaller', () => {
      // The check's recommended action names the first two; its description adds size,
      // and Cost Optimization Hub's check, which AWS recommends instead, rightsizes.
      const { action } = check(crowded(), 'low-utilization-ec2')
      expect(action).toMatch(/number and size/)
      expect(action).toMatch(/stop or terminate/)
      expect(action).toMatch(/Auto Scaling/)
      expect(action).toMatch(/smaller size/)
    })
  })

  describe('Amazon EC2 Availability Zone Balance', () => {
    it('is red with every instance in one zone, and green with one in each', () => {
      const red = check(crowded(), 'ec2-az-balance')
      expect(red.status).toBe('red')
      expect(red.findings[0]?.text).toMatch(/Availability Zone a/)
      const spread = crowded((scene) => {
        const instance = byId(scene.resources, 'app-b')
        if (instance.kind === 'ec2-instance') instance.subnetId = 'private-b'
      })
      expect(check(spread, 'ec2-az-balance').status).toBe('green')
    })

    it('is yellow when the zones are used unevenly', () => {
      const uneven = sceneWith((scene) => {
        const third = byId(scene.resources, 'app-a')
        scene.resources.push({ ...third, id: 'app-c', name: 'EC2 instance C' })
      })
      // Two in AZ a, one in AZ b: they differ by half.
      expect(check(uneven, 'ec2-az-balance').status).toBe('yellow')
    })

    it('recommends launching instances in the other zones yourself, or Auto Scaling', () => {
      const { action } = check(crowded(), 'ec2-az-balance')
      expect(action).toMatch(/launch them there yourself/)
      expect(action).toMatch(/Auto Scaling/)
    })
  })

  describe('Amazon S3 Bucket Permissions', () => {
    const bucket = (blockPublicAccess: boolean, publicRead: boolean) =>
      sceneWith((scene) => {
        const photos = byId(scene.resources, 'photos')
        if (photos.kind !== 's3-bucket') return
        photos.blockPublicAccess = blockPublicAccess
        if (publicRead)
          photos.policy.push({
            effect: 'allow',
            principal: { kind: 'everyone' },
            actions: ['s3:Read'],
          })
      })

    it('is green for a private bucket with Block Public Access on', () => {
      expect(check(bucket(true, false), 's3-bucket-permissions').status).toBe('green')
    })

    it('is red for a public policy with Block Public Access off', () => {
      expect(check(bucket(false, true), 's3-bucket-permissions').status).toBe('red')
    })

    it('is yellow for a public policy that Block Public Access overrides, or no protection', () => {
      expect(check(bucket(true, true), 's3-bucket-permissions').status).toBe('yellow')
      expect(check(bucket(false, false), 's3-bucket-permissions').status).toBe('yellow')
    })
  })

  describe('as a predicate', () => {
    const judged = (scene: Scene, status: 'yellow' | 'green') =>
      evaluatePredicate(
        scene,
        [],
        { kind: 'advisor-checks-at-least', status },
        simulateCrowd(scene, UPLOADS, steady(8, 4)),
      )

    it('holds for "no red" once the servers are spread, and for "every check green" once nothing is idle', () => {
      const start = crowded()
      expect(judged(start, 'yellow')).toBe(false)
      const spread = crowded((scene) => {
        const instance = byId(scene.resources, 'app-b')
        if (instance.kind === 'ec2-instance') instance.subnetId = 'private-b'
      })
      expect(judged(spread, 'yellow')).toBe(true)
      expect(judged(spread, 'green')).toBe(false)
      const fixed = crowded((scene) => {
        withEndpoint(scene)
        scene.resources = scene.resources.filter((resource) => resource.id !== 'nat')
        const table = byId(scene.routeTables, 'rt-private')
        table.routes = table.routes.filter((route) => route.target.kind !== 'nat-gateway')
        for (const id of ['app-a', 'app-b']) {
          const instance = byId(scene.resources, id)
          if (instance.kind === 'ec2-instance') instance.size = 'small'
        }
        const instance = byId(scene.resources, 'app-b')
        if (instance.kind === 'ec2-instance') instance.subnetId = 'private-b'
      })
      expect(judged(fixed, 'green')).toBe(true)
    })
  })
})
