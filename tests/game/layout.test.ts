// Placement needs aim (ADR 0007): a cloud dragged from the tray is placed only if it
// is let go over a zone where it belongs; anywhere else it goes back to the tray.
//
// Where each kind belongs follows the AWS rules the bands stand for: an internet-facing
// load balancer and the gateways sit at the edge (public subnets, the VPC border),
// instances in private subnets, S3 outside the VPC.
// https://docs.aws.amazon.com/elasticloadbalancing/latest/application/application-load-balancers.html
// https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Internet_Gateway.html

import { describe, expect, it } from 'vitest'
import { validSubnetsFor } from '../../src/game/edits'
import { captionRoom, dropZones, layoutScene, SKY, zoneAt, type Point } from '../../src/game/layout'
import { LEVELS } from '../../src/levels'

const scene = () => {
  const level = LEVELS.find((candidate) => candidate.id === 1)
  if (!level) throw new Error('Level 1 is missing')
  return structuredClone(level.initialScene)
}

const zonesFor = (kind: Parameters<typeof dropZones>[1]) => {
  const start = scene()
  return dropZones(layoutScene(start), kind, validSubnetsFor(start, kind))
}

const lowBandMiddle: Point = {
  x: SKY.vpc.x + SKY.vpc.width / 2,
  y: (SKY.low.top + SKY.low.bottom) / 2,
}
const midBandMiddle: Point = {
  x: SKY.vpc.x + SKY.vpc.width / 2,
  y: (SKY.mid.top + SKY.mid.bottom) / 2,
}
const highBandMiddle: Point = { x: SKY.vpc.x + 200, y: (SKY.high.top + SKY.high.bottom) / 2 }

describe('drop zones', () => {
  it('accept a load balancer over the low band', () => {
    expect(zoneAt(zonesFor('load-balancer'), lowBandMiddle)).toBeDefined()
  })

  it("accept an Internet Gateway on the VPC's bottom border", () => {
    const border: Point = { x: lowBandMiddle.x, y: SKY.vpc.y + SKY.vpc.height }
    expect(zoneAt(zonesFor('internet-gateway'), border)).toBeDefined()
  })

  it('refuse a load balancer over the mid band, the high band or the ground', () => {
    const zones = zonesFor('load-balancer')
    expect(zoneAt(zones, midBandMiddle)).toBeUndefined()
    expect(zoneAt(zones, highBandMiddle)).toBeUndefined()
    expect(zoneAt(zones, { x: lowBandMiddle.x, y: SKY.groundY })).toBeUndefined()
  })

  it('refuse an Internet Gateway over the mid band', () => {
    expect(zoneAt(zonesFor('internet-gateway'), midBandMiddle)).toBeUndefined()
  })

  it('give an instance the private subnet it was dropped on', () => {
    const zones = zonesFor('ec2-instance')
    const layout = layoutScene(scene())
    const privateB = layout.subnets['private-b']
    if (!privateB) throw new Error('private-b is missing')
    const point = { x: privateB.x + privateB.width / 2, y: privateB.y + privateB.height / 2 }
    expect(zoneAt(zones, point)?.subnetId).toBe('private-b')
    expect(zoneAt(zones, lowBandMiddle)).toBeUndefined()
  })

  it('still ask for an instance to be dropped in one private subnet or the other', () => {
    const layout = layoutScene(scene())
    const a = layout.subnets['private-a']
    const b = layout.subnets['private-b']
    if (!a || !b) throw new Error('the private subnets are missing')
    const between = { x: (a.x + a.width + b.x) / 2, y: a.y + a.height / 2 }
    expect(zoneAt(zonesFor('ec2-instance'), between)).toBeUndefined()
  })

  // Simon, 11 December 2026: "If you have an object like efs which bestrides both subs then
  // dropping it in the middle should work".
  it('accept an EFS file system anywhere across the private subnets, between them too', () => {
    const zones = zonesFor('efs-file-system')
    const layout = layoutScene(scene())
    const a = layout.subnets['private-a']
    const b = layout.subnets['private-b']
    if (!a || !b) throw new Error('the private subnets are missing')
    const y = a.y + a.height / 2
    const gapStart = a.x + a.width
    const gapEnd = b.x
    expect(gapEnd).toBeGreaterThan(gapStart)
    for (let x = a.x; x <= b.x + b.width; x += 1)
      expect(zoneAt(zones, { x, y }), `${x}`).toBeDefined()
    // Its first mount target goes in the subnet nearer the drop.
    expect(zoneAt(zones, { x: gapStart + 1, y })?.subnetId).toBe('private-a')
    expect(zoneAt(zones, { x: gapEnd - 1, y })?.subnetId).toBe('private-b')
    expect(zoneAt(zones, lowBandMiddle)).toBeUndefined()
    expect(zoneAt(zones, highBandMiddle)).toBeUndefined()
  })

  it('accept an Auto Scaling group over the mid band and nowhere else', () => {
    const zones = zonesFor('auto-scaling-group')
    expect(zoneAt(zones, midBandMiddle)).toBeDefined()
    expect(zoneAt(zones, lowBandMiddle)).toBeUndefined()
  })

  it('keep an IAM role to the high band', () => {
    const zones = zonesFor('iam-role')
    expect(zoneAt(zones, highBandMiddle)).toBeDefined()
    expect(zoneAt(zones, lowBandMiddle)).toBeUndefined()
  })
})

describe('a caption has room up to its neighbour in the row', () => {
  // Level 11's two Lambda functions sit side by side in the Regional column, and
  // "frame-log-function" at 12 px (108 px wide in the caption font) ran into
  // "thumbnail-function". The renderer shrinks a caption that is wider than its room.
  const level = (slug: string) => {
    const found = LEVELS.find((candidate) => candidate.slug === slug)
    if (!found) throw new Error(`${slug} is missing`)
    return found
  }

  it('is the gap between the centres, less a margin, beside a neighbour', () => {
    const scene = level('rain-on-demand').referenceSolution
    const layout = layoutScene(scene)
    const room = captionRoom(scene, layout, 'frame-log-function')
    const a = layout.clouds['frame-log-function']!
    const b = layout.clouds['thumbnail-function']!
    expect(room).toBe(Math.abs(a.x + a.width / 2 - (b.x + b.width / 2)) - 8)
    // At 11 px the name is 99 px wide (measured in Chromium): it fits.
    expect(room).toBeGreaterThanOrEqual(99)
    expect(room).toBeLessThan(108)
    expect(captionRoom(scene, layout, 'thumbnail-function')).toBe(room)
  })

  it('has no limit with no neighbour in the row', () => {
    const rain = level('rain-on-demand').referenceSolution
    expect(captionRoom(rain, layoutScene(rain), 'animation-frames-bucket')).toBe(Infinity)
  })

  it('leaves out a neighbour captioned its own way', () => {
    // Level 10: an EBS disk sits 73 px beside each app server, captioned beside itself;
    // the room runs to the other app server instead.
    const studio = LEVELS.find((candidate) => candidate.id === 10)!.referenceSolution
    const layout = layoutScene(studio)
    const a = layout.clouds['asset-a']!
    const b = layout.clouds['asset-b']!
    expect(captionRoom(studio, layout, 'asset-a')).toBe(
      Math.abs(a.x + a.width / 2 - (b.x + b.width / 2)) - 8,
    )
  })
})
