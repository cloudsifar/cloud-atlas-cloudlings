// The AWS model: plain data describing everything the player can build.
//
// A `Scene` is the whole sky at one moment. It is ordinary JSON-compatible data
// (no classes, no functions), so a scene can be stored in a level file, copied
// for undo, and compared in tests. Every engine function takes a scene and
// returns a new value; nothing in here is ever mutated by the engine.

// ---------------------------------------------------------------------------
// Network building blocks
// ---------------------------------------------------------------------------

export type AvailabilityZone = 'a' | 'b'

/** Which band of sky a subnet cell is drawn in. The altitude rule: low = edge, mid = private tiers. */
export type Band = 'low' | 'mid'

/**
 * The named port choices offered to the player (brief, Section 7).
 * Rules never hold raw numbers, so a rule can only ever say something the game teaches.
 */
export type PortOption =
  'http' | 'https' | 'ssh' | 'mysql' | 'postgresql' | 'nfs' | 'ephemeral' | 'all'

/** An address range a rule can name. */
export type CidrPeer = { kind: 'anywhere' } | { kind: 'cidr'; cidr: string }

/**
 * AWS-managed prefix lists a security group rule can name: the published address ranges
 * of a service in the Region (com.amazonaws.<region>.s3). AWS recommends naming the
 * prefix list, not a range, for traffic to S3 through a gateway endpoint; AWS keeps the
 * list's ranges up to date. Network ACL rules can't reference a prefix list.
 * https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html
 */
export type PrefixListService = 's3'

/**
 * Security group rules can additionally point at another security group, or at an AWS
 * service's prefix list. NACL rules can do neither.
 */
export type SecurityGroupPeer =
  | CidrPeer
  | { kind: 'security-group'; securityGroupId: string }
  | { kind: 'prefix-list'; service: PrefixListService }

export type Vpc = { cidr: string }

export type Subnet = {
  id: string
  name: string
  availabilityZone: AvailabilityZone
  band: Band
  cidr: string
  /** Exactly one route table per subnet. */
  routeTableId: string
  /** Exactly one network ACL per subnet. */
  networkAclId: string
}

/** Route destinations are named options, not free-form CIDRs. The VPC-local route is implicit. */
export type RouteDestination = 'internet' | 's3' | 'dynamodb'

export type RouteTarget =
  | { kind: 'internet-gateway' }
  | { kind: 'nat-gateway'; natGatewayId: string }
  | { kind: 'gateway-endpoint'; service: 's3' | 'dynamodb' }

export type Route = { destination: RouteDestination; target: RouteTarget }

export type RouteTable = { id: string; name: string; routes: Route[] }

export type NetworkAclRule = {
  number: number
  action: 'allow' | 'deny'
  /** Inbound rules match the packet's source; outbound rules match its destination. */
  peer: CidrPeer
  ports: PortOption
}

export type NetworkAcl = {
  id: string
  name: string
  /**
   * The VPC's default network ACL: it allows everything both ways until changed, and a
   * subnet uses it until another is associated. A custom one denies everything it has no
   * rule for (AWS: "a new custom NACL denies everything until rules are added").
   */
  isDefault?: boolean
  inbound: NetworkAclRule[]
  outbound: NetworkAclRule[]
}

/** Security group rules only ever allow; there is no `action` field because deny does not exist. */
export type SecurityGroupRule = { ports: PortOption; peer: SecurityGroupPeer }

export type SecurityGroup = {
  id: string
  name: string
  inbound: SecurityGroupRule[]
  outbound: SecurityGroupRule[]
}

// ---------------------------------------------------------------------------
// IAM
// ---------------------------------------------------------------------------

/** Policies are simplified to action families (brief, Section 7). */
export type ServiceAction =
  | 's3:Read'
  | 's3:Write'
  | 's3:Delete'
  /**
   * s3:ListBucket: list a bucket's files (Level 12). Without it, S3 answers a request for
   * a file that isn't there with 403 Access Denied, not 404 Not Found, so the caller
   * can't tell whether the file exists.
   */
  | 's3:List'
  | 'dynamodb:Read'
  | 'dynamodb:Write'
  | 'sqs:Send'
  | 'sqs:Receive'
  | 'sns:Publish'
  | 'kms:Use'
  | 'ssm:ManagedInstance'

export type PolicyStatement = {
  effect: 'allow' | 'deny'
  actions: ServiceAction[]
  /** The id of one resource, or '*' for every resource. */
  resource: string
}

export type BucketPolicyStatement = {
  effect: 'allow' | 'deny'
  /**
   * 'everyone' is the public principal ("Principal": "*"). 'distribution' is the CloudFront
   * service principal, allowed only for requests on behalf of one distribution (a
   * condition on its ARN): how origin access control is granted (Level 12).
   */
  principal:
    | { kind: 'everyone' }
    | { kind: 'role'; roleId: string }
    | { kind: 'distribution'; distributionId: string }
  actions: ServiceAction[]
}

// ---------------------------------------------------------------------------
// Resources (the clouds)
// ---------------------------------------------------------------------------

/** Present in the scene = attached to the VPC. */
export type InternetGateway = { kind: 'internet-gateway'; id: string; name: string }

export type NatGateway = { kind: 'nat-gateway'; id: string; name: string; subnetId: string }

export type LoadBalancer = {
  kind: 'load-balancer'
  id: string
  name: string
  scheme: 'internet-facing' | 'internal'
  /** The subnets holding the load balancer's nodes: one per Availability Zone. */
  subnetIds: string[]
  securityGroupIds: string[]
  /** HTTP listens on port 80, HTTPS on port 443 (certificates assumed). */
  listener: 'http' | 'https'
  /** Ids of registered EC2 instances. */
  targetIds: string[]
  /**
   * Level 10: the listener's default rule authenticates first (`authenticate-cognito`),
   * with this Amazon Cognito user pool, and forwards only signed-in users. HTTPS
   * listeners only, as in AWS.
   */
  signInUserPoolId?: string
}

export type Ec2Instance = {
  kind: 'ec2-instance'
  id: string
  name: string
  subnetId: string
  securityGroupIds: string[]
  /** The IAM role attached through an instance profile, if any. */
  roleId: string | null
  size: 'small' | 'medium' | 'large'
  /** False when the instance has failed; events flip this. */
  healthy: boolean
  /**
   * True for an instance with a public IPv4 address as well as its private one. In the
   * game only a bastion host has one, and it sits in a public subnet (Level 9). Leave it
   * out for an instance with a private address only, like every web server.
   */
  publicAddress?: boolean
  /**
   * Where the application's shared folder lives (Level 10): the id of an EFS file system
   * this instance mounts there. Left out, the folder is on the instance's own EBS volume.
   */
  sharedFolderId?: string
  /**
   * Level 10: before the flight, the instance copies the files on its own EBS volume into
   * the file system it mounts (rsync from the volume to the mounted folder). The copy runs
   * over the instance's own NFS connection, so it needs the same rules as any file
   * traffic. Only meaningful with `sharedFolderId` and an EBS volume.
   */
  copiesDiskToSharedFolder?: boolean
}

/**
 * An EBS volume: block storage in one Availability Zone, attached to one instance in
 * that zone (Multi-Attach is left out). Only that instance can see what is on it.
 */
export type EbsVolume = { kind: 'ebs-volume'; id: string; name: string; instanceId: string }

/** Where an EFS file system can be reached from: one subnet, with its own security groups. */
export type MountTarget = { subnetId: string; securityGroupIds: string[] }

/**
 * An EFS file system: Regional, mountable by many instances in every zone at once. Each
 * zone reaches it through a mount target in one of its subnets (at most one per zone),
 * over NFS (TCP 2049), allowed by the mount target's security groups.
 */
export type EfsFileSystem = {
  kind: 'efs-file-system'
  id: string
  name: string
  mountTargets: MountTarget[]
}

export type S3Bucket = {
  kind: 's3-bucket'
  id: string
  name: string
  /** On by default in AWS, and on by default here. */
  blockPublicAccess: boolean
  policy: BucketPolicyStatement[]
  /** What the bucket holds: decides whether public access is a breach or a legitimate website. */
  dataClass: 'sensitive' | 'public-content'
  /**
   * Default encryption: how S3 encrypts each new object (docs/ENGINE.md, section 17).
   * New objects are always encrypted at rest; SSE-S3 is the default since January 2023.
   * Changing it does not re-encrypt the objects already stored.
   */
  encryption: BucketEncryption
  /**
   * Event notifications (Level 11): where S3 sends an event for every new object. Each
   * notification has one destination (an SNS topic, an SQS queue or a Lambda function),
   * and the game has no key filters, so a second one for the same event would overlap
   * the first, which S3 refuses (docs/ENGINE.md, section 21). Absent means none.
   */
  notifications?: BucketNotification[]
  /**
   * The files the bucket holds, by name (Level 12's preview): asked for a name that isn't
   * here, S3 answers 404 to a caller who may list the bucket, and 403 to anyone else.
   * Absent: the game doesn't track the bucket's files.
   */
  files?: string[]
}

/** One S3 event notification for new objects (`s3:ObjectCreated:*`), with no filters. */
export type BucketNotification = { destinationId: string }

/**
 * - `sse-s3`: keys S3 manages for you; nobody needs a KMS permission.
 * - `sse-kms` with `keyId: null`: the AWS managed key aws/s3, whose key policy lets every
 *   principal in the account use it through S3.
 * - `sse-kms` with a key id: a customer managed key (a `kms-key` resource). The caller
 *   needs permission to use it, from IAM, since the key's default policy delegates to IAM.
 */
export type BucketEncryption = { kind: 'sse-s3' } | { kind: 'sse-kms'; keyId: string | null }

/**
 * Encryption at rest for an RDS database, chosen when the database is created and fixed
 * from then on. `keyId: null` is the AWS managed key aws/rds; otherwise a `kms-key`.
 */
export type DatabaseEncryption = { kind: 'none' } | { kind: 'kms'; keyId: string | null }

/**
 * A customer managed KMS key (brief, Section 7: cirrostratus, the high band). Its key
 * policy is the default one, which lets IAM policies in the account decide who may use
 * it. AWS managed keys (aws/s3, aws/rds) are not resources: a bucket or database names
 * them with `keyId: null`.
 */
export type KmsKey = { kind: 'kms-key'; id: string; name: string }

/**
 * An Amazon Cognito user pool (Level 10): a Regional directory of the people who may
 * sign in. A load balancer can send visitors to sign in with it before it forwards
 * their requests. Who is a member is a property of the Cloudlings (`Flow.signedIn`).
 */
export type CognitoUserPool = { kind: 'cognito-user-pool'; id: string; name: string }

/**
 * AWS Systems Manager Session Manager, in the high band (Level 9). In AWS it is always
 * there in a Region; placing it in the game stands for choosing to use it. An operator
 * then starts sessions through it instead of connecting by SSH, and it can reach any
 * managed instance: one whose SSM Agent has registered with Systems Manager.
 */
export type SessionManager = { kind: 'session-manager'; id: string; name: string }

export type IamRole = { kind: 'iam-role'; id: string; name: string; statements: PolicyStatement[] }

// ---------------------------------------------------------------------------
// Messaging and serverless (Level 11, docs/ENGINE.md section 21). All are Regional
// services outside the VPC: nothing here has a subnet or a security group.
// ---------------------------------------------------------------------------

/**
 * An Amazon SNS topic: publish once, deliver to every subscriber. Subscribers in the game
 * are SQS queues and Lambda functions, by id. `subscribedPeople` names people subscribed
 * by email or SMS (the night shift's phones): shown on the card, never a resource.
 */
export type SnsTopic = {
  kind: 'sns-topic'
  id: string
  name: string
  subscriptionIds: string[]
  subscribedPeople?: string[]
}

/**
 * An Amazon SQS standard queue. Messages wait in it until a consumer receives and deletes
 * them; a message the consumer fails on becomes visible again. Retention is AWS's
 * default, 4 days, far longer than any night in the game.
 */
export type SqsQueue = {
  kind: 'sqs-queue'
  id: string
  name: string
  /**
   * Someone outside the sky who reads the queue, e.g. "the producer, each morning"
   * (Level 11's dead-letter queue). Its messages are meant to wait through the night: the
   * sky draws them as kept, not as a backlog, and draws the queue in the Regional column's
   * bottom row, where things are kept.
   */
  readBy?: string
  /**
   * A redrive policy: after `maxReceiveCount` receives without being processed, SQS moves
   * a message to the dead-letter queue. AWS recommends at least 5 for a queue Lambda
   * reads, so a short failure is retried rather than set aside.
   * https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html
   * https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-configure.html
   */
  redrive?: { deadLetterQueueId: string; maxReceiveCount: number }
  /**
   * How long a received message stays hidden before it can be received again, if it isn't
   * deleted: a failed run's message comes back when this runs out. In whole minutes, the
   * night's step (SQS: 0 seconds to 12 hours, 30 seconds by default; for a queue Lambda
   * reads AWS recommends at least six times the function's timeout). Unset: 1 minute, so
   * a failed message is received again the next minute.
   * https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html
   * https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-configure.html
   */
  visibilityTimeoutMinutes?: number
}

/**
 * An AWS Lambda function, outside the VPC (AWS's default). Its code is the level's:
 * it reads the new object from the bucket that sent the event and writes a record to the
 * table it is connected to (`tableId`).
 */
export type LambdaFunction = {
  kind: 'lambda-function'
  id: string
  name: string
  /** The execution role: what the function may do, and how it polls its queue. */
  roleId: string | null
  /** An event source mapping: the function polls this SQS queue for messages. */
  triggerQueueId?: string
  /** The DynamoDB table its code writes each record to. */
  tableId?: string
  /**
   * The S3 bucket its code saves each output to (Level 11's thumbnails). Never the bucket
   * whose events trigger it: each save would trigger it again, a recursive loop.
   */
  outputBucketId?: string
  /**
   * Whether its code reads the new object from the bucket that sent the event (true when
   * left out). A function that only logs the event, like Level 11's frame log, doesn't.
   */
  readsObject?: boolean
  /** Reserved concurrency, set by the level: how many events it handles a minute. */
  concurrency: number
}

/** An Amazon DynamoDB table. Always encrypted at rest (an AWS owned key by default). */
export type DynamoDbTable = { kind: 'dynamodb-table'; id: string; name: string }

/**
 * An Amazon CloudWatch alarm on one queue's ApproximateNumberOfMessagesVisible: at or
 * above `threshold` for one minute it goes into ALARM, and its action publishes to an SNS
 * topic. Drawn on the weather station, not as a cloud.
 */
export type CloudWatchAlarm = {
  kind: 'cloudwatch-alarm'
  id: string
  name: string
  queueId: string | null
  threshold: number
  topicId: string | null
}

/**
 * A target tracking scaling policy: "keep average CPU near this percentage".
 * EC2 Auto Scaling creates and manages the CloudWatch alarms for it.
 */
export type TargetTrackingPolicy = { targetCpuPercent: number }

/**
 * An Auto Scaling group: a fleet of identical instances whose size can change.
 * Its instances are not stored; they are derived from `desired` (see autoScaling.ts),
 * which is what makes "replace the fixed instances with a group" a small edit.
 */
export type AutoScalingGroup = {
  kind: 'auto-scaling-group'
  id: string
  name: string
  /** The subnets (and so the Availability Zones) instances are spread across. */
  subnetIds: string[]
  securityGroupIds: string[]
  roleId: string | null
  size: Ec2Instance['size']
  min: number
  /** How many instances the group is trying to keep running. Always within min..max. */
  desired: number
  max: number
  /** null means the group never changes size by itself. */
  scaling: TargetTrackingPolicy | null
  /**
   * How the group buys its instances (Level 12): the first `onDemandBase` are On-Demand,
   * and above them Spot (`spotAboveBase`) or On-Demand. Spot Instances cost much less and
   * can be reclaimed by AWS with two minutes' notice. Absent: all On-Demand. AWS allows
   * any percentage of On-Demand above the base; the game offers all or none.
   */
  purchase?: { onDemandBase: number; spotAboveBase: boolean }
}

/**
 * An RDS database (a DB instance). AWS behaviour modelled (docs/ENGINE.md, "Databases"):
 * - It lives in private subnets: its DB subnet group must cover at least two
 *   Availability Zones, even when it runs in one, so that it can become Multi-AZ.
 * - Its security group must allow the engine port (MySQL 3306, PostgreSQL 5432) from
 *   whatever calls it, ideally by naming the application tier's security group.
 * - Multi-AZ keeps a synchronous standby in another Availability Zone. The standby
 *   serves nothing until the primary's AZ fails; then RDS fails over to it, which takes
 *   a couple of minutes, and the database's endpoint follows the new primary.
 * - Without Multi-AZ, a failure of the primary's AZ takes the database down.
 */
export type RdsDatabase = {
  kind: 'rds-database'
  id: string
  name: string
  engine: 'mysql' | 'postgresql'
  /** The DB subnet group: private subnets in at least two Availability Zones. */
  subnetIds: string[]
  securityGroupIds: string[]
  /** The subnet the primary runs in: one of `subnetIds`. */
  primarySubnetId: string
  /** A standby in another Availability Zone of the subnet group, ready to take over. */
  multiAz: boolean
  /**
   * Set by events, never by the player: 'failing-over' while the standby takes over,
   * 'unavailable' when the primary's AZ has failed and there is no standby.
   */
  status: 'available' | 'failing-over' | 'unavailable'
  /**
   * Encryption at rest: set only when a database is created. An unencrypted database is
   * replaced by an encrypted copy (snapshot, encrypted copy, restore), never changed.
   */
  encryption: DatabaseEncryption
}

/**
 * A rule an AWS WAF web ACL can hold (brief, Section 7). A web ACL runs its rules in
 * this order, and the first that blocks decides: an IP set, a rate-based rule, then the
 * AWS managed Core rule set (waf.ts).
 */
export type WafRule =
  /** Block requests from these address ranges. */
  | { kind: 'ip-set'; cidrs: string[] }
  /**
   * Block an address while it sends more than `limit` requests in five minutes (the
   * span AWS counts over by default; AWS accepts limits from 10).
   */
  | { kind: 'rate-based'; limit: number }
  /**
   * The AWS managed Core rule set (AWSManagedRulesCommonRuleSet): blocks requests
   * carrying common exploits, such as cross-site scripting and file inclusion.
   */
  | { kind: 'core-rule-set' }

/**
 * An AWS WAF web ACL, associated with a load balancer: it inspects each web request the
 * load balancer accepts and blocks it, or lets it on, before a target is chosen. Drawn
 * as a net slung beneath the load balancer.
 */
export type WafWebAcl = {
  kind: 'waf-web-acl'
  id: string
  name: string
  /** The load balancer it protects; null while it is not associated with one. */
  loadBalancerId: string | null
  /** What happens to a request no rule blocks. */
  defaultAction: 'allow' | 'block'
  rules: WafRule[]
}

/**
 * An Amazon Route 53 public hosted zone (Level 12): the records that answer the
 * domain's addresses. Global, like IAM: it sits outside the VPC and the Region.
 */
export type Route53Zone = {
  kind: 'route53-zone'
  id: string
  /** The domain, e.g. "hatsuyuki.example". */
  name: string
  records: Route53Record[]
}

/**
 * One record: an alias to a load balancer or a CloudFront distribution. With a failover
 * target it is a failover pair: Route 53 answers with the target while it is healthy,
 * and with the failover target otherwise. A load balancer is healthy while it has at
 * least one healthy target (the alias evaluates target health); Route 53 can't evaluate
 * a distribution's health, so a distribution always counts as healthy.
 */
export type Route53Record = {
  /** The address's first label: "seats" answers seats.hatsuyuki.example. */
  name: string
  /** The alias target: a load balancer or a distribution; null until chosen. */
  targetId: string | null
  /** The secondary of a failover pair: a distribution; absent for a simple record. */
  failoverTargetId?: string | null
  /** The file the failover distribution serves at this address, e.g. "back-soon.html". */
  failoverPage?: string
}

/**
 * An Amazon CloudFront distribution (Level 12): edge locations that answer viewers over
 * HTTPS and keep copies of what they serve, fetching from the origin only what they
 * don't hold yet. Global, like IAM.
 */
export type CloudFrontDistribution = {
  kind: 'cloudfront-distribution'
  id: string
  name: string
  /** The origin: an S3 bucket (its REST endpoint, not a website endpoint); null until chosen. */
  originBucketId: string | null
  /**
   * Origin access control: CloudFront signs its requests to the bucket as itself, so a
   * bucket policy can admit it while the bucket stays private. Without it CloudFront asks
   * as anyone, which a private bucket refuses.
   */
  originAccessControl: boolean
  /** The file served for the root of the address ("/"); null: S3 is asked to list the bucket. */
  defaultRootObject: string | null
}

export type Resource =
  | InternetGateway
  | NatGateway
  | LoadBalancer
  | Ec2Instance
  | AutoScalingGroup
  | S3Bucket
  | IamRole
  | RdsDatabase
  | WafWebAcl
  | KmsKey
  | SessionManager
  | EbsVolume
  | EfsFileSystem
  | CognitoUserPool
  | SnsTopic
  | SqsQueue
  | LambdaFunction
  | DynamoDbTable
  | CloudWatchAlarm
  | Route53Zone
  | CloudFrontDistribution

export type ResourceKind = Resource['kind']

// ---------------------------------------------------------------------------
// The scene
// ---------------------------------------------------------------------------

export type Scene = {
  vpc: Vpc
  subnets: Subnet[]
  routeTables: RouteTable[]
  networkAcls: NetworkAcl[]
  securityGroups: SecurityGroup[]
  resources: Resource[]
  /**
   * Availability Zones that are down: set by an event during a run (timeline.ts,
   * `az-failure`), never by the player or a level's scene. Absent means none.
   */
  failedZones?: AvailabilityZone[]
}

/** Whether a subnet's Availability Zone is down. */
export function subnetIsDown(scene: Scene, subnet: Subnet): boolean {
  return scene.failedZones?.includes(subnet.availabilityZone) ?? false
}

// ---------------------------------------------------------------------------
// Lookups. Small helpers so rule code reads as rules, not as array searches.
// ---------------------------------------------------------------------------

export function findResource(scene: Scene, id: string): Resource | undefined {
  return scene.resources.find((resource) => resource.id === id)
}

export function findResourceOfKind<K extends ResourceKind>(
  scene: Scene,
  kind: K,
  id: string,
): Extract<Resource, { kind: K }> | undefined {
  const resource = findResource(scene, id)
  return resource?.kind === kind ? (resource as Extract<Resource, { kind: K }>) : undefined
}

export function resourcesOfKind<K extends ResourceKind>(
  scene: Scene,
  kind: K,
): Extract<Resource, { kind: K }>[] {
  return scene.resources.filter(
    (resource): resource is Extract<Resource, { kind: K }> => resource.kind === kind,
  )
}

/**
 * The security groups a resource wears. An EFS file system wears its mount targets'
 * groups; resources that wear none (buckets, roles, keys and the like) return [].
 */
export function securityGroupIdsOf(resource: Resource): string[] {
  if (resource.kind === 'efs-file-system')
    return [...new Set(resource.mountTargets.flatMap((target) => target.securityGroupIds))]
  return 'securityGroupIds' in resource ? resource.securityGroupIds : []
}

/** Throws if the id is unknown: `validateScene` guarantees ids resolve before evaluation. */
export function requireSubnet(scene: Scene, id: string): Subnet {
  const subnet = scene.subnets.find((candidate) => candidate.id === id)
  if (!subnet) throw new Error(`Scene has no subnet "${id}"`)
  return subnet
}

export function requireRouteTable(scene: Scene, id: string): RouteTable {
  const table = scene.routeTables.find((candidate) => candidate.id === id)
  if (!table) throw new Error(`Scene has no route table "${id}"`)
  return table
}

export function requireNetworkAcl(scene: Scene, id: string): NetworkAcl {
  const acl = scene.networkAcls.find((candidate) => candidate.id === id)
  if (!acl) throw new Error(`Scene has no network ACL "${id}"`)
  return acl
}

export function requireSecurityGroup(scene: Scene, id: string): SecurityGroup {
  const group = scene.securityGroups.find((candidate) => candidate.id === id)
  if (!group) throw new Error(`Scene has no security group "${id}"`)
  return group
}

/** The web ACL associated with a load balancer, if any (AWS allows one per resource). */
export function webAclFor(scene: Scene, loadBalancerId: string): WafWebAcl | undefined {
  return scene.resources.find(
    (resource): resource is WafWebAcl =>
      resource.kind === 'waf-web-acl' && resource.loadBalancerId === loadBalancerId,
  )
}
