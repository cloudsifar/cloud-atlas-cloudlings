// Layout: where everything is drawn. Positions are derived from the scene's
// structure (which band, which subnet), never stored in it, so a scene written
// by hand in JSON always draws correctly and "snapping" is just choosing a subnet.
//
// All coordinates are in stage pixels: the game is designed at 1280×720 and the
// whole stage is scaled to fit the window.

import {
  resolveRoute,
  resourcesOfKind,
  type Resource,
  type ResourceKind,
  type ResourceRef,
  type Scene,
  type Subnet,
  type AvailabilityZone,
} from '../engine'
import manifest from '../../assets/manifest.json'
import type { SpriteShape } from './placeholderArt'

export type Point = { x: number; y: number }
export type Rect = { x: number; y: number; width: number; height: number }

export const STAGE = { width: 1280, height: 720 }

/** The ten cloud genera are the internal vocabulary for service families (brief, Section 6). */
export type CloudGenus =
  | 'stratocumulus'
  | 'cumulus'
  | 'altocumulus'
  | 'altostratus'
  | 'cumulonimbus'
  | 'cirrus'
  /** A thin veil that forms halos: a KMS key (brief, Section 6). */
  | 'cirrostratus'
  /** High rippled "mackerel sky", the control layer above everything: SSM (brief, Section 6). */
  | 'cirrocumulus'
  /** Not a cloud: AWS WAF is a woven net slung beneath the load balancer (brief, Section 6). */
  | 'net'
  /** Not a cloud: an EBS volume is a small dense wisp beneath its instance (brief, Section 6). */
  | 'wisp'
  /** Not a cloud: an EFS file system is a shared mist the instances dip into (brief, Section 6). */
  | 'mist'
  /** Steady, continuous rain: messages in motion, SNS and SQS (brief, Section 6). */
  | 'nimbostratus'
  /** Not a cloud: a CloudWatch alarm is the bell on the weather station (brief, Section 6). */
  | 'bell'
  /**
   * Fog: the cloud that sits closest to the ground, where visitors first touch the system
   * (brief, Section 6): Route 53, and CloudFront's edge beside it (Level 12, ADR 0036).
   */
  | 'stratus'

export const GENUS_OF: Record<ResourceKind, CloudGenus> = {
  // Simon's correspondence for his art (10 December 2026, ADR 0045): the Internet Gateway
  // is stratus, the low cloud where kites come in from the ground; the load balancer is
  // stratocumulus, a broad sheet across both public subnets.
  'internet-gateway': 'stratus',
  // A small fair-weather cumulus: Simon, the same evening, "cumulus for the nat gateway
  // is a good idea", so every one of the ten genera has a service (ADR 0045, addendum).
  'nat-gateway': 'cumulus',
  'load-balancer': 'stratocumulus',
  'ec2-instance': 'altocumulus',
  'auto-scaling-group': 'altocumulus',
  's3-bucket': 'cumulonimbus',
  'iam-role': 'cirrus',
  // Flat, layered, steady: structured, persistent data (brief, Section 6).
  'rds-database': 'altostratus',
  'waf-web-acl': 'net',
  'kms-key': 'cirrostratus',
  'session-manager': 'cirrocumulus',
  'ebs-volume': 'wisp',
  'efs-file-system': 'mist',
  // Identity, like IAM: who you are lives in the cirrus at the top of the sky.
  'cognito-user-pool': 'cirrus',
  // Messaging: steady rain (brief, Section 6). A function is compute, like an instance;
  // a DynamoDB table is structured data, like a database.
  'sns-topic': 'nimbostratus',
  'sqs-queue': 'nimbostratus',
  'lambda-function': 'altocumulus',
  'dynamodb-table': 'altostratus',
  'cloudwatch-alarm': 'bell',
  // The edge: DNS and the CDN, nearest the visitors (brief, Section 6: stratus).
  'route53-zone': 'stratus',
  'cloudfront-distribution': 'stratus',
}

/**
 * Which band of sky each kind of cloud belongs to. 'vertical' spans every band; 'edge' is
 * the column of global services beside the VPC (Level 12).
 */
export type SkyBand = 'low' | 'mid' | 'high' | 'vertical' | 'regional' | 'station' | 'edge'

export const BAND_OF: Record<ResourceKind, SkyBand> = {
  'internet-gateway': 'low',
  'nat-gateway': 'low',
  'load-balancer': 'low',
  'ec2-instance': 'mid',
  'auto-scaling-group': 'mid',
  's3-bucket': 'vertical',
  'iam-role': 'high',
  'rds-database': 'mid',
  'waf-web-acl': 'low',
  'kms-key': 'high',
  'session-manager': 'high',
  'ebs-volume': 'mid',
  'efs-file-system': 'mid',
  'cognito-user-pool': 'high',
  // Regional services outside the VPC, in their own column beside it (ADR 0027).
  'sns-topic': 'regional',
  'sqs-queue': 'regional',
  'lambda-function': 'regional',
  'dynamodb-table': 'regional',
  // CloudWatch is the weather station on the ground (brief, Section 6).
  'cloudwatch-alarm': 'station',
  // Global services outside the VPC and the Region, between the visitors and everything
  // else: every kite asks Route 53 first (ADR 0036).
  'route53-zone': 'edge',
  'cloudfront-distribution': 'edge',
}

/**
 * The band one particular cloud belongs to. An instance with a public address (a
 * bastion host) faces the internet, so it sits in a public subnet in the low band;
 * every other instance is in the mid band.
 */
export function bandOf(resource: Resource): SkyBand {
  if (resource.kind === 'ec2-instance' && resource.publicAddress === true) return 'low'
  return BAND_OF[resource.kind]
}

// The fixed geometry of the sky. Altitude means distance from the internet:
// the ground is at the bottom, then low (public), mid (private), high (managed).
export const SKY = {
  /** The playfield between the palette tray (left) and the objectives panel (right). */
  left: 196,
  right: 1084,
  high: { top: 52, bottom: 152 },
  vpc: { x: 228, y: 162, width: 660, height: 312 } satisfies Rect,
  mid: { top: 174, bottom: 310 },
  low: { top: 322, bottom: 462 },
  s3Column: { x: 908, y: 64, width: 160, height: 410 } satisfies Rect,

  /** The y of the Cloudlings' feet. */
  groundY: 612,
  horizonY: 556,
}

const COLUMN_GAP = 10

/**
 * Regional services drawn outside the VPC, in a column of their own between it and the
 * S3 column (Level 11, ADR 0027). SNS, SQS, Lambda (by default) and DynamoDB are
 * Regional services outside any VPC; the brief draws them in the mid band, but Level
 * 11's private subnets have no room, and outside the VPC is where they are.
 */
export const REGION_COLUMN: Rect = { x: 682, y: 162, width: 214, height: 312 }
const REGIONAL_KINDS: ResourceKind[] = [
  'sns-topic',
  'sqs-queue',
  'lambda-function',
  'dynamodb-table',
]

/** A scene with Regional services outside the VPC draws them in REGION_COLUMN. */
export function hasRegionColumn(scene: Scene): boolean {
  return scene.resources.some((resource) => REGIONAL_KINDS.includes(resource.kind))
}

/**
 * The edge (Level 12): Route 53 and CloudFront, global services outside the VPC and every
 * Region, in a column of their own beside the VPC, where the Regional column goes in
 * Level 11. The strip below the VPC was tried first: the Cloudlings' kites hang there.
 */
export const EDGE_COLUMN: Rect = REGION_COLUMN

/** The VPC's border: narrowed to make room for the Regional or the edge column. */
export function vpcRectFor(scene: Scene): Rect {
  return hasRegionColumn(scene) || hasEdge(scene)
    ? { ...SKY.vpc, width: REGION_COLUMN.x - 14 - SKY.vpc.x }
    : SKY.vpc
}

function subnetRect(subnet: Subnet, vpc: Rect): Rect {
  const band = SKY[subnet.band]
  const columnWidth = (vpc.width - 2 * 12 - COLUMN_GAP) / 2
  const x = vpc.x + 12 + (subnet.availabilityZone === 'a' ? 0 : columnWidth + COLUMN_GAP)
  return { x, y: band.top, width: columnWidth, height: band.bottom - band.top }
}

/** The final-art entry (assets/manifest.json) a resource is drawn with. */
export function spriteIdOf(kind: ResourceKind): keyof typeof manifest.sprites {
  if (kind === 'waf-web-acl') return 'construct.waf-net'
  if (kind === 'ebs-volume') return 'construct.ebs-wisp'
  if (kind === 'efs-file-system') return 'construct.efs-mist'
  return `cloud.${GENUS_OF[kind]}.${kind}` as keyof typeof manifest.sprites
}

/** A scene with the edge in it (Level 12): a hosted zone or a distribution. */
export function hasEdge(scene: Scene): boolean {
  return scene.resources.some(
    (resource) => resource.kind === 'route53-zone' || resource.kind === 'cloudfront-distribution',
  )
}

/**
 * What a level adds to its sky that the scene doesn't say: a weather station (a crowd's,
 * or Level 11's night), and whether the level ends with two buckets sharing the S3
 * column (Level 11).
 */
export type SkyExtras = { station: boolean; pairedBuckets: boolean }

export const NO_EXTRAS: SkyExtras = { station: false, pairedBuckets: false }

const extrasOfLevel = new WeakMap<object, SkyExtras>()

/**
 * A level's extras: a weather station if it has a crowd or a night's pipeline, and paired
 * buckets if its reference solution has two, so they keep one size from the start.
 */
export function skyExtrasOf(level: {
  crowd?: unknown
  pipeline?: unknown
  referenceSolution?: Scene
}): SkyExtras {
  // Asked for every cloud on every frame: a level's answer is worked out once.
  const known = extrasOfLevel.get(level)
  if (known) return known
  const extras = {
    station: level.crowd !== undefined || level.pipeline !== undefined,
    pairedBuckets:
      level.referenceSolution !== undefined &&
      resourcesOfKind(level.referenceSolution, 's3-bucket').length >= 2,
  }
  extrasOfLevel.set(level, extras)
  return extras
}

/**
 * Whether the S3 column's buckets are drawn short, one above the other: only in the level
 * with two buckets (Level 11), and in any scene that holds two. A lone bucket otherwise
 * spans the whole column, every band, as its cumulonimbus does (Simon, 9 December 2026).
 */
function bucketsShort(scene: Scene, extras: SkyExtras): boolean {
  return extras.pairedBuckets || resourcesOfKind(scene, 's3-bucket').length >= 2
}

/**
 * Whether the weather station's readout goes on a board beside its post: when a bucket
 * fills the S3 column above the station (Levels 4 and 12). Otherwise it stands in the
 * open sky at the foot of the column, as it was first drawn (ADR 0012).
 */
export function readoutOnBoard(scene: Scene, extras: SkyExtras): boolean {
  return (
    extras.station && resourcesOfKind(scene, 's3-bucket').length > 0 && !bucketsShort(scene, extras)
  )
}

/**
 * The art a resource in the sky is drawn with: its kind's, except an S3 bucket drawn short
 * (bucketsShort), which has a shorter one of its own.
 */
export function spriteIdFor(
  resource: Resource,
  scene: Scene,
  extras: SkyExtras = NO_EXTRAS,
): keyof typeof manifest.sprites {
  if (resource.kind === 's3-bucket' && bucketsShort(scene, extras))
    return 'cloud.cumulonimbus.s3-bucket-pair'
  return spriteIdOf(resource.kind)
}

/** The placeholder shape for a resource in the sky (see spriteIdFor). */
export function shapeFor(
  resource: Resource,
  scene: Scene,
  extras: SkyExtras = NO_EXTRAS,
): SpriteShape {
  return spriteIdFor(resource, scene, extras) === 'cloud.cumulonimbus.s3-bucket-pair'
    ? 'cumulonimbusPair'
    : GENUS_OF[resource.kind]
}

export function spriteSize(kind: ResourceKind): { width: number; height: number } {
  const sprite = manifest.sprites[spriteIdOf(kind)]
  return { width: sprite.width, height: sprite.height }
}

/**
 * One instance in an Auto Scaling group's fleet: a single cloudlet, drawn once per
 * instance. This is its largest size; a crowded fleet draws it smaller to fit.
 */
export const FLEET_INSTANCE_SIZE = {
  width: manifest.sprites['cloud.altocumulus.fleet-instance'].width,
  height: manifest.sprites['cloud.altocumulus.fleet-instance'].height,
}

/** How far apart filing cabinets stand along a long, unlabelled stretch of EFS mist. */
const CABINET_SPACING = 110

/**
 * Where an EFS file system's filing cabinets stand along its mist (ADR 0051): in each
 * stretch its labels (`taken`, from and to) leave free, one in the middle if one fits
 * with a few pixels to spare either side, or one every 110 pixels in a long stretch;
 * none on the mist's thin, rounded ends. The centres, left to right.
 */
export function cabinetSpots(
  mist: { x: number; width: number },
  taken: ReadonlyArray<readonly [number, number]>,
  cabinetWidth: number,
): number[] {
  const margin = 4
  const end = 14
  const from = mist.x + end
  const to = mist.x + mist.width - end
  const spans = taken
    .map(([a, b]) => [Math.min(a, b), Math.max(a, b)] as const)
    .sort((first, second) => first[0] - second[0])
  const spots: number[] = []
  let cursor = from
  for (const [start, stop] of [...spans, [to, Infinity] as const]) {
    const room = Math.min(start, to) - cursor
    if (room >= cabinetWidth + margin * 2) {
      const count = Math.max(1, Math.floor(room / CABINET_SPACING))
      for (let index = 0; index < count; index += 1)
        spots.push(Math.round(cursor + (room * (index + 0.5)) / count))
    }
    cursor = Math.max(cursor, stop)
    if (cursor >= to) break
  }
  return spots
}

function centred(centre: Point, kind: ResourceKind): Rect {
  const { width, height } = spriteSize(kind)
  return { x: centre.x - width / 2, y: centre.y - height / 2, width, height }
}

export type SceneLayout = {
  vpc: Rect
  subnets: Record<string, Rect>
  /** The rectangle of every cloud, by resource id. */
  clouds: Record<string, Rect>
  /** The VPC's address range above its top border, which opens the CIDR card (`cidrLabelRect`). */
  vpcLabel: Rect
}

/** Kinds whose caption isn't the plain centred name under the cloud (render.ts). */
const OWN_CAPTIONS: ReadonlySet<string> = new Set([
  'auto-scaling-group',
  'ebs-volume',
  'efs-file-system',
  'rds-database',
  'waf-web-acl',
])

/**
 * How wide a cloud's centred caption may be before it reaches the caption of a neighbour
 * in the same row: the gap between their centres, less a margin. A row is clouds whose
 * bottoms are level within a few pixels, so captions under them share a line. With no
 * neighbour in the row there is no limit. Level 11's two Lambda functions sit 107 px apart
 * in the Regional column, and "frame-log-function" at 12 px is wider than that.
 */
export function captionRoom(scene: Scene, layout: SceneLayout, resourceId: string): number {
  const own = layout.clouds[resourceId]
  if (!own) return Infinity
  const bottom = own.y + own.height
  const centre = own.x + own.width / 2
  let room = Infinity
  for (const [id, rect] of Object.entries(layout.clouds)) {
    if (id === resourceId || Math.abs(rect.y + rect.height - bottom) > 6) continue
    // Clouds captioned their own way (beside, inside, smaller) don't share the line.
    const kind = scene.resources.find((each) => each.id === id)?.kind
    if (kind === undefined || OWN_CAPTIONS.has(kind)) continue
    const gap = Math.abs(rect.x + rect.width / 2 - centre)
    if (gap > 0) room = Math.min(room, gap - 8)
  }
  return room
}

/**
 * Where everything in a scene is drawn. Scenes are never changed in place (every edit
 * makes a new one), so each scene's layout is worked out once and kept: the sky asks for
 * it every frame (ADR 0035).
 */
const layoutsByExtras = new Map<string, WeakMap<Scene, SceneLayout>>()
export function layoutScene(scene: Scene, extras: SkyExtras = NO_EXTRAS): SceneLayout {
  const key = `${extras.station}/${extras.pairedBuckets}`
  const kept = layoutsByExtras.get(key) ?? new WeakMap<Scene, SceneLayout>()
  layoutsByExtras.set(key, kept)
  const known = kept.get(scene)
  if (known) return known
  const layout = computeLayout(scene, extras)
  kept.set(scene, layout)
  return layout
}

function computeLayout(scene: Scene, extras: SkyExtras): SceneLayout {
  const vpc = vpcRectFor(scene)
  const subnets: Record<string, Rect> = {}
  for (const subnet of scene.subnets) subnets[subnet.id] = subnetRect(subnet, vpc)

  const clouds: Record<string, Rect> = {}
  const vpcCentreX = vpc.x + vpc.width / 2
  // The high band's roles, keys and pools: closer together beside the Regional column,
  // so none sits above it (Level 11).
  const highX = hasRegionColumn(scene) ? 300 : 330
  const highStep = hasRegionColumn(scene) ? 140 : 170
  const lowCentreY = (SKY.low.top + SKY.low.bottom) / 2
  const midCentreY = (SKY.mid.top + SKY.mid.bottom) / 2

  // Instances sit high in the band when something shares it below them: a database and
  // its caption (Level 8), or their storage (an EBS wisp beside each, an EFS mist along
  // the bottom, Level 10).
  const sharingWithDatabase =
    resourcesOfKind(scene, 'rds-database').length > 0 ||
    resourcesOfKind(scene, 'ebs-volume').length > 0 ||
    resourcesOfKind(scene, 'efs-file-system').length > 0
  // Resources sharing a subnet are spread side by side.
  const placeInSubnet = (kind: 'ec2-instance' | 'nat-gateway') => {
    for (const subnet of scene.subnets) {
      const members = resourcesOfKind(scene, kind).filter(
        (resource) => resource.subnetId === subnet.id,
      )
      const rect = subnets[subnet.id]
      if (!rect) continue
      members.forEach((resource, index) => {
        if (kind === 'ec2-instance' && subnet.band === 'low') {
          // A bastion host: at the outer edge of its public cell, clear of the load
          // balancer in the middle, and below a NAT Gateway if one shares the cell.
          const outerX = subnet.availabilityZone === 'a' ? rect.x + 64 : rect.x + rect.width - 64
          const sharing = resourcesOfKind(scene, 'nat-gateway').some(
            (nat) => nat.subnetId === subnet.id,
          )
          clouds[resource.id] = centred(
            { x: outerX, y: (sharing ? lowCentreY + 34 : lowCentreY - 8) + index * 70 },
            kind,
          )
        } else if (kind === 'ec2-instance') {
          const offset = (index - (members.length - 1) / 2) * 120
          // A server with an EBS wisp at its lower right moves left a little, so the
          // pair sits nearer the middle of the cell.
          const disk = resourcesOfKind(scene, 'ebs-volume').some(
            (volume) => volume.instanceId === resource.id,
          )
          clouds[resource.id] = centred(
            {
              x: rect.x + rect.width / 2 + offset - (disk ? 16 : 0),
              y: sharingWithDatabase ? SKY.mid.top + 36 : midCentreY + 4,
            },
            kind,
          )
        } else {
          // NAT Gateways sit at the outer edge of the public cell, clear of the load balancer.
          const outerX = subnet.availabilityZone === 'a' ? rect.x + 62 : rect.x + rect.width - 62
          clouds[resource.id] = centred({ x: outerX, y: lowCentreY - 26 + index * 54 }, kind)
        }
      })
    }
  }
  placeInSubnet('ec2-instance')
  placeInSubnet('nat-gateway')

  // An EBS volume hangs off the lower right of its instance: tied to it, in its zone.
  // Centred 18 pixels past the instance's edge, where the 64-wide placeholder was, so its
  // caption stays clear of the instance's own (ADR 0051).
  for (const volume of resourcesOfKind(scene, 'ebs-volume')) {
    const instance = clouds[volume.instanceId]
    if (!instance) continue
    const { width, height } = spriteSize('ebs-volume')
    clouds[volume.id] = {
      x: instance.x + instance.width + 18 - width / 2,
      y: instance.y + instance.height - height + 4,
      width,
      height,
    }
  }
  // An EFS file system is a long mist along the bottom of the mid band, across both
  // zones: it is Regional, whichever zones have a mount target.
  for (const fileSystem of resourcesOfKind(scene, 'efs-file-system')) {
    const { height } = spriteSize('efs-file-system')
    clouds[fileSystem.id] = {
      x: vpc.x + 40,
      y: SKY.mid.bottom - height - 4,
      width: vpc.width - 80,
      height,
    }
  }

  scene.resources.forEach((resource) => {
    switch (resource.kind) {
      case 'internet-gateway':
        // On the VPC's bottom border: the gate between the ground and the sky.
        clouds[resource.id] = centred({ x: vpcCentreX, y: vpc.y + vpc.height }, resource.kind)
        break
      case 'load-balancer':
        // One stratocumulus spanning both Availability Zone columns.
        clouds[resource.id] = centred({ x: vpcCentreX, y: lowCentreY + 4 }, resource.kind)
        break
      case 's3-bucket': {
        // One bucket fills the S3 column; two stack in it, the first above (ADR 0030).
        const buckets = resourcesOfKind(scene, 's3-bucket')
        const index = buckets.findIndex((each) => each.id === resource.id)
        const centreX = SKY.s3Column.x + SKY.s3Column.width / 2
        if (bucketsShort(scene, extras)) {
          // Each in its half of the column, at the top of it, leaving room beneath for its
          // name and encryption caption before the next bucket starts.
          const sprite = manifest.sprites[spriteIdFor(resource, scene, extras)]
          const half = SKY.s3Column.height / 2
          clouds[resource.id] = {
            x: centreX - sprite.width / 2,
            y: SKY.s3Column.y + half * (index % 2) + 4,
            width: sprite.width,
            height: sprite.height,
          }
        } else {
          // A lone bucket spans the column, at its top, so its caption ends above a weather
          // station's anemometer (Levels 4 and 12), whose readout is on its board beside it.
          const { width, height } = spriteSize(resource.kind)
          clouds[resource.id] = { x: centreX - width / 2, y: SKY.s3Column.y + 2, width, height }
        }
        break
      }
      case 'iam-role': {
        const index = resourcesOfKind(scene, 'iam-role').indexOf(resource)
        clouds[resource.id] = centred(
          { x: highX + index * highStep, y: (SKY.high.top + SKY.high.bottom) / 2 },
          resource.kind,
        )
        break
      }
      case 'kms-key': {
        // Managed services share the high band: keys after the roles, nearer the bucket.
        const index =
          resourcesOfKind(scene, 'iam-role').length +
          resourcesOfKind(scene, 'kms-key').indexOf(resource)
        clouds[resource.id] = centred(
          { x: highX + index * highStep + 40, y: (SKY.high.top + SKY.high.bottom) / 2 },
          resource.kind,
        )
        break
      }
      case 'cognito-user-pool': {
        // Regional and managed, like the roles and keys: after them in the high band.
        const index =
          resourcesOfKind(scene, 'iam-role').length +
          resourcesOfKind(scene, 'kms-key').length +
          resourcesOfKind(scene, 'cognito-user-pool').indexOf(resource)
        clouds[resource.id] = centred(
          {
            // Beside the Regional column, a little further right, clear of the VPC's label.
            x: highX + index * highStep + (hasRegionColumn(scene) ? 70 : 50),
            y: (SKY.high.top + SKY.high.bottom) / 2,
          },
          resource.kind,
        )
        break
      }
      case 'session-manager': {
        // The control layer above everything: after the roles, keys and pools in the high band.
        const index =
          resourcesOfKind(scene, 'iam-role').length +
          resourcesOfKind(scene, 'kms-key').length +
          resourcesOfKind(scene, 'cognito-user-pool').length
        clouds[resource.id] = centred(
          { x: highX + index * highStep + 60, y: (SKY.high.top + SKY.high.bottom) / 2 },
          resource.kind,
        )
        break
      }
      case 'auto-scaling-group': {
        // A fleet across both Availability Zone columns, one half in each, with room to
        // draw every instance (MAX_GROUP_SIZE). With fixed EC2 instances in its subnets
        // it fits between them; without, it spreads across both private subnets.
        const crowded = resourcesOfKind(scene, 'ec2-instance').some((instance) =>
          resource.subnetIds.includes(instance.subnetId),
        )
        const columns = resource.subnetIds
          .map((id) => subnets[id])
          .filter((rect): rect is Rect => rect !== undefined)
        // Sharing the mid band with a database, the fleet takes its upper part.
        const sharing = resourcesOfKind(scene, 'rds-database').length > 0
        const height = sharing ? 42 : 92
        const y = sharing ? SKY.mid.top + 22 : midCentreY + 4 - height / 2
        if (crowded || columns.length === 0) {
          clouds[resource.id] = { x: vpcCentreX - 105, y, width: 210, height }
        } else {
          const left = Math.min(...columns.map((rect) => rect.x)) + 14
          const right = Math.max(...columns.map((rect) => rect.x + rect.width)) - 14
          clouds[resource.id] = { x: left, y, width: right - left, height }
        }
        break
      }
      case 'rds-database': {
        // In the lower part of its primary's subnet; a standby, if any, sits in the
        // same place in the other zone's subnet (databaseRect).
        const subnet = scene.subnets.find((each) => each.id === resource.primarySubnetId)
        const rect = subnets[resource.primarySubnetId]
        if (rect && subnet) clouds[resource.id] = databaseSpot(rect, subnet.availabilityZone)
        break
      }
      case 'waf-web-acl': {
        // A net slung beneath the load balancer it protects, from just inside the
        // cloud's lower edge (brief, Section 6). The load balancer's caption moves inside
        // its cloud while a net hangs there, so the net has the space below to itself.
        const protectedOne = resourcesOfKind(scene, 'load-balancer').find(
          (loadBalancer) => loadBalancer.id === resource.loadBalancerId,
        )
        const above = protectedOne
          ? centred({ x: vpcCentreX, y: lowCentreY + 4 }, 'load-balancer')
          : null
        const { width, height } = spriteSize('waf-web-acl')
        clouds[resource.id] = above
          ? { x: above.x, y: above.y + above.height - 14, width, height }
          : centred({ x: vpcCentreX, y: lowCentreY + 30 }, resource.kind)
        break
      }
      case 'ec2-instance':
      case 'nat-gateway':
        break // placed above
      case 'sns-topic':
      case 'sqs-queue':
      case 'lambda-function':
      case 'dynamodb-table': {
        // Rows down the Regional column, in the order messages travel: topics, queues,
        // functions, tables. Up to two side by side in a row. A queue read outside the sky
        // (a dead-letter queue, `readBy`) sits in the bottom row, with the tables, where
        // things are kept (ADR 0030).
        const kept = (each: Resource) => each.kind === 'sqs-queue' && each.readBy !== undefined
        const row = kept(resource) ? 3 : REGIONAL_KINDS.indexOf(resource.kind)
        const members =
          row === 3
            ? [
                ...resourcesOfKind(scene, 'dynamodb-table'),
                ...resourcesOfKind(scene, 'sqs-queue').filter(kept),
              ]
            : resourcesOfKind(scene, resource.kind).filter((each) => !kept(each))
        const index = members.findIndex((each) => each.id === resource.id)
        const slots = Math.min(members.length, 2)
        const slotWidth = REGION_COLUMN.width / slots
        const rect = centred(
          {
            x: REGION_COLUMN.x + slotWidth * ((index % 2) + 0.5),
            y: REGION_COLUMN.y + 34 + row * 76,
          },
          resource.kind,
        )
        // A cloud wider than its slot (a table beside a queue) stays inside the column.
        rect.x = Math.min(
          Math.max(rect.x, REGION_COLUMN.x),
          REGION_COLUMN.x + REGION_COLUMN.width - rect.width,
        )
        clouds[resource.id] = rect
        break
      }
      case 'cloudwatch-alarm': {
        // On the weather station, beside the bell: one row per alarm.
        const index = resourcesOfKind(scene, 'cloudwatch-alarm').findIndex(
          (each) => each.id === resource.id,
        )
        // A plate beside the post, below the bell's arm (WEATHER_STATION, crowdPlayback.ts).
        clouds[resource.id] = { x: 966, y: SKY.groundY - 118 - index * 42, width: 108, height: 36 }
        break
      }
      case 'route53-zone':
      case 'cloudfront-distribution': {
        // The edge column (Level 12), low, as everything facing the internet is: Route
        // 53's fog lowest, nearest the ground, where every kite asks first; CloudFront just
        // above it, in the public band, the edge nearest the viewers. Its origin link
        // climbs from there to the bucket, high in the account band.
        const x = EDGE_COLUMN.x + EDGE_COLUMN.width / 2
        const fog = EDGE_COLUMN.y + EDGE_COLUMN.height - 52
        const y = resource.kind === 'route53-zone' ? fog : fog - 88
        clouds[resource.id] = centred({ x, y }, resource.kind)
        break
      }
    }
  })

  return { vpc, subnets, clouds, vpcLabel: cidrLabelRect(vpc, ...topCaptions(scene, clouds)) }
}

/**
 * Where a database is drawn in a subnet: the lower part, clear of a fleet and its caption
 * above, on the side nearest the other zone. Primary and standby then sit either side of
 * the zone divider with a short bridge between them, and their captions go on the outer
 * side (databaseCaptionSide), where nothing crosses them.
 */
function databaseSpot(subnet: Rect, zone: AvailabilityZone): Rect {
  const { width, height } = spriteSize('rds-database')
  return {
    x: zone === 'a' ? subnet.x + subnet.width - width - 26 : subnet.x + 26,
    y: subnet.y + subnet.height - height - 10,
    width,
    height,
  }
}

/** Which side of a database's cloud its caption goes: away from the zone divider. */
export const databaseCaptionSide = (zone: AvailabilityZone): 'left' | 'right' =>
  zone === 'a' ? 'left' : 'right'

/**
 * Where a database's copy in an Availability Zone is drawn: its primary or its
 * standby, in that zone's subnet of its DB subnet group. Null if it has no subnet there.
 */
export function databaseRect(
  scene: Scene,
  layout: SceneLayout,
  database: { subnetIds: string[] },
  zone: AvailabilityZone,
): Rect | null {
  const subnetId = database.subnetIds.find(
    (id) => scene.subnets.find((subnet) => subnet.id === id)?.availabilityZone === zone,
  )
  const rect = subnetId ? layout.subnets[subnetId] : undefined
  return rect ? databaseSpot(rect, zone) : null
}

export const centreOf = (rect: Rect): Point => ({
  x: rect.x + rect.width / 2,
  y: rect.y + rect.height / 2,
})

export const contains = (rect: Rect, point: Point): boolean =>
  point.x >= rect.x &&
  point.x <= rect.x + rect.width &&
  point.y >= rect.y &&
  point.y <= rect.y + rect.height

/**
 * Where the captions of the top band's clouds can be: the second line that some have under
 * their name, level with the VPC's address range, and the names just above it.
 */
function topCaptions(scene: Scene, clouds: Record<string, Rect>): [Rect[], Rect[]] {
  const top = scene.resources.flatMap((resource) => {
    const cloud = clouds[resource.id]
    return cloud && cloud.y + cloud.height < SKY.high.bottom ? [{ resource, cloud }] : []
  })
  const under = (cloud: Rect, down: number, width: number): Rect => ({
    x: cloud.x + cloud.width / 2 - width / 2,
    y: cloud.y + cloud.height + down,
    width,
    height: 14,
  })
  return [
    top
      .filter(({ resource: { kind } }) => kind === 'cognito-user-pool' || kind === 'kms-key')
      .map(({ cloud }) => under(cloud, 16, 136)),
    top.map(({ resource, cloud }) => under(cloud, 3, resource.name.length * 6.6)),
  ]
}

/**
 * The VPC's address-range caption above its top border ("VPC 10.0.0.0/16" and its
 * "i"), near the right-hand end. Where another caption is already on that line (Level 11's
 * user pool, over a narrower VPC), it moves along the border to the nearest clear place,
 * clear of the names just above that line too if it can be.
 */
export function cidrLabelRect(
  vpc: Rect = SKY.vpc,
  taken: readonly Rect[] = [],
  names: readonly Rect[] = [],
): Rect {
  const at = (x: number): Rect => ({ x, y: vpc.y - 26, width: 168, height: 22 })
  // The words are at the right-hand end of the area that can be clicked.
  const clear = (label: Rect, of: readonly Rect[]) =>
    of.every(
      (each) =>
        each.y > label.y + label.height ||
        each.y + each.height < label.y ||
        each.x >= label.x + label.width + 4 ||
        each.x + each.width <= label.x + 46,
    )
  const usual = at(vpc.x + vpc.width - 250)
  if (clear(usual, taken)) return usual
  const others: Rect[] = []
  for (let shift = 4; shift < vpc.width; shift += 4)
    for (const label of [at(usual.x - shift), at(usual.x + shift)])
      if (label.x >= vpc.x - 40 && label.x + label.width <= vpc.x + vpc.width + 40)
        if (clear(label, taken)) others.push(label)
  return others.find((label) => clear(label, names)) ?? others[0] ?? usual
}

/**
 * How tall a Cloudling stands, feet to the top of its head (Simon, 23 December 2026: 72,
 * up from the placeholder's 58, so his painted faces read). Anonymous Cloudlings in a
 * crowd stand between 58 and 80, a child to a tall man, each cut to its own height
 * (ADR 0058). The speech bubbles' tails and the area a click finds a Cloudling in follow
 * this height.
 */
export const CLOUDLING_HEIGHT = 72

/** Where a Cloudling stands, for ground positions 0 (left) to 6 (right). */
export function cloudlingPosition(groundPosition: number): Point {
  return { x: 290 + groundPosition * 112, y: SKY.groundY }
}

/** The middle of the sky, and of the ground below it. */
export const SKY_MIDDLE = (SKY.left + SKY.right) / 2

/**
 * Which way a Cloudling standing at `x` faces (Simon, 24 December 2026; ADR 0065): everyone
 * is painted facing right, the string in the hand on that side, and anyone right of the
 * middle is turned to face it, in every pose.
 */
export const facesLeft = (x: number): boolean => x > SKY_MIDDLE

/** The side a Cloudling's hand and kite are on: 1 to its right on the stage, -1 to its left. */
export const kiteSide = (x: number): 1 | -1 => (facesLeft(x) ? -1 : 1)

/**
 * Where a Cloudling's kite rests before it flies, from its feet: held low beside its
 * shoulder on a short string (Simon, 8 December 2026). It used to float above the head,
 * `{ aside: 22, up: 92 }`, where the third Cloudling's kite hid the Internet Gateway's
 * label. To switch back, put those numbers here: everything that draws a resting kite
 * reads them.
 */
export const KITE_REST = { aside: 32, up: 62 }

/** Where the kite of a Cloudling with its feet at `feet` rests, on the side it faces. */
export function kiteRestFrom(feet: Point): Point {
  return { x: feet.x + kiteSide(feet.x) * KITE_REST.aside, y: feet.y - KITE_REST.up }
}

/** Where a Cloudling's kite rests before it flies (KITE_REST). */
export function kiteRestPosition(groundPosition: number): Point {
  return kiteRestFrom(cloudlingPosition(groundPosition))
}

/**
 * Where a kite holds on to a cloud it stays attached to: tucked into the cloud's
 * underside, high enough that a painted kite's tail clears the name below (ADR 0067).
 * Kites are spread across the underside in two staggered rows by the golden ratio, so they
 * overlap as little as they can, whatever their number: a crowd's kites at the load
 * balancer (ADR 0012), and every other kite at the end of its connection (ADRs 0054 and
 * 0061).
 */
export function holdUnder(rect: Rect, index: number): Point {
  const across = (index * 0.618034) % 1
  const row = index % 2
  return { x: rect.x + 14 + across * (rect.width - 28), y: rect.y + rect.height - 34 + row * 10 }
}

/**
 * Where an attacker's kite stays once it has got into a cloud: in the thick of it, left to
 * right as the attackers stand on the ground (0 to 6), so that two in one server both show
 * and their strings don't cross. A bucket's cloud is a tower with a narrow trunk, so there
 * they stay close to its middle.
 */
export function holdInside(rect: Rect, groundPosition: number): Point {
  const room = rect.width * (rect.height > rect.width ? 0.2 : 0.6)
  return {
    x: rect.x + rect.width / 2 + (groundPosition / 6 - 0.5) * room,
    y: rect.y + rect.height / 2,
  }
}

/** The connector handle of a cloud: a small knob on its right edge. */
export function handlePosition(rect: Rect): Point {
  return { x: rect.x + rect.width - 4, y: rect.y + rect.height / 2 }
}

function closestPointOnBorder(rect: Rect, point: Point): Point {
  const x = Math.min(Math.max(point.x, rect.x), rect.x + rect.width)
  const y = Math.min(Math.max(point.y, rect.y), rect.y + rect.height)
  const inside = contains(rect, point)
  if (!inside) return { x, y }
  // Inside the rectangle: snap to the nearest edge.
  const distances = [
    { edge: { x: rect.x, y }, distance: x - rect.x },
    { edge: { x: rect.x + rect.width, y }, distance: rect.x + rect.width - x },
    { edge: { x, y: rect.y }, distance: y - rect.y },
    { edge: { x, y: rect.y + rect.height }, distance: rect.y + rect.height - y },
  ]
  distances.sort((first, second) => first.distance - second.distance)
  return distances[0]?.edge ?? { x, y }
}

/**
 * Where a straight line from `from` to `to` crosses a subnet's fence, going in or coming
 * out. A boundary check belongs on the stretch of fence the kite (or rain) actually
 * crosses: a reply leaving for the internet is stopped at the edge facing the gateway,
 * not at the edge it came in by. When the line misses the rectangle (a load balancer is
 * drawn straddling two subnets, so its centre can sit just outside either), the nearest
 * point of fence to where it is coming from, or going to, stands in.
 */
export function borderCrossing(
  rect: Rect,
  from: Point,
  to: Point,
  direction: 'enter' | 'exit',
): Point {
  const fallback = () =>
    direction === 'enter' ? closestPointOnBorder(rect, from) : closestPointOnBorder(rect, to)
  // Liang–Barsky clipping of the segment against the rectangle.
  const dx = to.x - from.x
  const dy = to.y - from.y
  const sides: [number, number][] = [
    [-dx, from.x - rect.x],
    [dx, rect.x + rect.width - from.x],
    [-dy, from.y - rect.y],
    [dy, rect.y + rect.height - from.y],
  ]
  let enter = 0
  let exit = 1
  for (const [p, q] of sides) {
    if (p === 0) {
      if (q < 0) return fallback()
      continue
    }
    const t = q / p
    if (p < 0) enter = Math.max(enter, t)
    else exit = Math.min(exit, t)
  }
  if (enter > exit) return fallback()
  const at = (t: number): Point => ({ x: from.x + dx * t, y: from.y + dy * t })
  if (direction === 'enter') return enter > 0 || !contains(rect, from) ? at(enter) : fallback()
  return exit < 1 ? at(exit) : fallback()
}

/**
 * Turns a trace step's location into a point on the stage.
 * `previous` is where the kite was, so boundary checks land on the nearest stretch of fence.
 */
export function positionOfRef(
  scene: Scene,
  layout: SceneLayout,
  ref: ResourceRef,
  cloudling: Point,
  previous: Point,
): Point {
  switch (ref.kind) {
    case 'ground':
      return { x: cloudling.x, y: cloudling.y - 60 }
    case 'vpc': {
      // The gate, if there is one; otherwise the stretch of border above the Cloudling.
      const gateway = resourcesOfKind(scene, 'internet-gateway')[0]
      const gate = gateway ? layout.clouds[gateway.id] : undefined
      if (gate) return centreOf(gate)
      const x = Math.min(
        Math.max(cloudling.x, layout.vpc.x + 20),
        layout.vpc.x + layout.vpc.width - 20,
      )
      return { x, y: layout.vpc.y + layout.vpc.height }
    }
    case 'subnet': {
      const rect = layout.subnets[ref.id]
      return rect ? closestPointOnBorder(rect, previous) : previous
    }
    case 'resource': {
      // An Auto Scaling group's instances ("asg#2") are drawn as their group's cloud.
      const rect = layout.clouds[ref.id] ?? layout.clouds[ref.id.split('#')[0] ?? '']
      return rect ? centreOf(rect) : previous
    }
  }
}

// ---------------------------------------------------------------------------
// The bucket behind glass (ADR 0068; drawn by glass.ts)
// ---------------------------------------------------------------------------

/** The gateway endpoint's pipe: level, from the edge of the VPC to the bucket's cloud. */
export type Tube = { from: Point; to: Point }

/** The bell jar round a bucket's cloud: the outside of its glass, from the dome to the rim. */
export function jarAround(bucket: Rect): Rect {
  const top = bucket.y - (isShortBucket(bucket) ? 8 : 10)
  return {
    x: bucket.x - 10,
    y: top,
    width: bucket.width + 20,
    height: bucket.y + bucket.height + 1 - top,
  }
}

/** One of two buckets stacked in the S3 column (Level 11), whose jar has no room for a knob. */
export const isShortBucket = (bucket: Rect): boolean => bucket.height < bucket.width * 1.5

/** The jar over a bucket, if Block Public Access is on. */
export function jarOver(scene: Scene, layout: SceneLayout, bucketId: string): Rect | null {
  const bucket = resourcesOfKind(scene, 's3-bucket').find((each) => each.id === bucketId)
  const rect = layout.clouds[bucketId]
  return bucket?.blockPublicAccess && rect ? jarAround(rect) : null
}

/** Whether a subnet's route table sends traffic for S3 to a gateway endpoint. */
export function usesS3Endpoint(scene: Scene, subnetId: string | undefined): boolean {
  const subnet = scene.subnets.find((each) => each.id === subnetId)
  return subnet !== undefined && resolveRoute(scene, subnet, 's3').kind === 'gateway-endpoint'
}

/**
 * What a private subnet says if it uses the gateway endpoint, as a public one says that it routes to the
 * Internet Gateway: shorter where the VPC is narrow. Null if its route table has no such route.
 */
export function endpointLabel(scene: Scene, layout: SceneLayout, subnet: Subnet): string | null {
  if (subnet.band !== 'mid' || !usesS3Endpoint(scene, subnet.id)) return null
  return layout.vpc.width < SKY.vpc.width ? '✓ S3 endpoint' : '✓ S3: routes to the gateway endpoint'
}

/**
 * Where the gateway endpoint's pipe runs, if a private subnet routes S3 traffic to one. It
 * is worked out from the routing rules, so it is there exactly when the engine would use it,
 * whether or not Block Public Access is on: an endpoint is a road, not a permission.
 *
 * It starts at the VPC's border, not at a subnet's (Simon, 1 January 2027): an endpoint belongs
 * to the VPC, and a subnet uses it if its route table says so. Each that does is labelled
 * (`endpointLabel`, drawn by render.ts).
 */
export function tubeOf(scene: Scene, layout: SceneLayout): Tube | null {
  const bucket = resourcesOfKind(scene, 's3-bucket')[0]
  const cloud = bucket ? layout.clouds[bucket.id] : undefined
  const cells = scene.subnets
    .filter((subnet) => subnet.band === 'mid' && usesS3Endpoint(scene, subnet.id))
    .map((subnet) => layout.subnets[subnet.id])
    .filter((rect): rect is Rect => rect !== undefined)
  const first = cells[0]
  if (!cloud || !first) return null
  // With the Regional column (Level 11), along the top of the mid band, above the column's
  // clouds; otherwise through the private subnets' band, where the storm cloud is narrowest.
  const y = hasRegionColumn(scene) ? SKY.mid.top - 6 : first.y + first.height * 0.3
  return {
    from: { x: layout.vpc.x + layout.vpc.width, y },
    to: { x: cloud.x + cloud.width * 0.32, y },
  }
}

// ---------------------------------------------------------------------------
// Pointer targets and snapping
// ---------------------------------------------------------------------------

export type Target =
  | { kind: 'resource'; id: string }
  | { kind: 'handle'; resourceId: string }
  | { kind: 'subnet'; id: string }
  | { kind: 'kite'; id: string }

export function resourceAt(scene: Scene, layout: SceneLayout, point: Point): Resource | undefined {
  // Later resources are drawn on top, so search from the end.
  return [...scene.resources].reverse().find((resource) => {
    const rect = layout.clouds[resource.id]
    return rect !== undefined && contains(rect, point)
  })
}

export function subnetAt(scene: Scene, layout: SceneLayout, point: Point): Subnet | undefined {
  return scene.subnets.find((subnet) => {
    const rect = layout.subnets[subnet.id]
    return rect !== undefined && contains(rect, point)
  })
}

/**
 * A place a cloud may be dropped: a valid subnet cell for subnet-bound kinds, or the
 * cloud's band of sky for the rest. While a cloud is dragged, the zone under the
 * pointer lights up; letting go anywhere else is not a placement.
 */
export type DropZone = {
  rect: Rect
  /** The subnet a cloud dropped here lands in, for subnet-bound kinds. */
  subnetId?: string
}

/** Every zone a cloud of this kind may be dropped in. */
export function dropZones(
  layout: SceneLayout,
  kind: ResourceKind,
  validSubnets: Subnet[],
): DropZone[] {
  if (validSubnets.length > 0) {
    const zones = validSubnets.flatMap((subnet) => {
      const rect = layout.subnets[subnet.id]
      return rect ? [{ rect, subnetId: subnet.id }] : []
    })
    // A file system's mist stretches across both zones, so it may be dropped anywhere
    // across the private subnets, on the line between them too (Simon, 11 December 2026):
    // each subnet's zone reaches halfway across the gap to the next, and the first mount
    // target goes in the subnet nearer the drop.
    return kind === 'efs-file-system' ? withoutGaps(zones) : zones
  }
  switch (BAND_OF[kind]) {
    case 'low':
      // The low band inside the VPC, down to and including its bottom border.
      return [
        {
          rect: {
            x: layout.vpc.x + 12,
            y: SKY.low.top,
            width: layout.vpc.width - 24,
            height: SKY.low.bottom - SKY.low.top + 34,
          },
        },
      ]
    case 'high': {
      // The whole top band up to the S3 column, though a column beside the VPC has made the
      // VPC narrower: Level 11 refused a role dropped at the band's right-hand end, and said
      // that it belonged in the high band (29 December 2026).
      const left = Math.min(layout.vpc.x, SKY.vpc.x)
      const right = Math.max(layout.vpc.x + layout.vpc.width, SKY.vpc.x + SKY.vpc.width)
      return [
        {
          rect: {
            x: left,
            y: SKY.high.top,
            width: right - left,
            height: SKY.high.bottom - SKY.high.top,
          },
        },
      ]
    }
    case 'mid':
      // The mid band inside the VPC: an Auto Scaling group spans both private subnets.
      return [
        {
          rect: {
            x: layout.vpc.x + 12,
            y: SKY.mid.top,
            width: layout.vpc.width - 24,
            height: SKY.mid.bottom - SKY.mid.top,
          },
        },
      ]
    case 'vertical':
      return [{ rect: SKY.s3Column }]
    case 'regional':
      return [{ rect: REGION_COLUMN }]
    case 'station':
      // The weather station on the ground, and the air just above it.
      return [{ rect: { x: 880, y: SKY.groundY - 190, width: 120, height: 200 } }]
    case 'edge':
      return [{ rect: EDGE_COLUMN }]
  }
}

/**
 * Side-by-side zones (overlapping in height), each widened to meet its neighbour halfway
 * across the gap between them, so a point in the gap is in the nearer zone.
 */
function withoutGaps(zones: DropZone[]): DropZone[] {
  const sorted = [...zones].sort((first, second) => first.rect.x - second.rect.x)
  const rects = sorted.map((zone) => ({ ...zone.rect }))
  for (let index = 1; index < rects.length; index += 1) {
    const left = rects[index - 1]!
    const right = rects[index]!
    const sideBySide = left.y < right.y + right.height && right.y < left.y + left.height
    const gap = right.x - (left.x + left.width)
    if (!sideBySide || gap <= 0) continue
    const middle = left.x + left.width + gap / 2
    left.width = middle - left.x
    right.width = right.x + right.width - middle
    right.x = middle
  }
  return sorted.map((zone, index) => ({ ...zone, rect: rects[index]! }))
}

/** The zone under the pointer, if any. Only a drop inside a zone places a cloud. */
export function zoneAt(zones: DropZone[], point: Point): DropZone | undefined {
  return zones.find((zone) => contains(zone.rect, point))
}
