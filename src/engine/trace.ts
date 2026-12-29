// The engine's central contract: every question about a flow is answered with a
// verdict plus a trace. The trace is the single source of truth for playback,
// explanations and hints; nothing downstream re-derives engine logic.

import type { PrefixListService, Scene, ServiceAction } from './model'

/** Where a flow starts or ends. */
export type FlowEndpoint =
  | { kind: 'internet'; ip: string } // a Cloudling on the ground
  | { kind: 'resource'; id: string }

/**
 * A call the serving instance makes on the request's behalf: storing an upload in S3
 * (which names the IAM action), or querying an RDS database (which needs no IAM action:
 * the network and the database's security group decide).
 */
export type BackendCall = { destinationId: string; action?: ServiceAction }

export type Flow = {
  id: string
  source: FlowEndpoint
  destination: { kind: 'resource'; id: string }
  port: number
  payload: 'clean' | 'malicious'
  /** Who is flying the kite. A hostile flow that gets somewhere it should not is a breach. */
  intent: 'legitimate' | 'hostile'
  /**
   * The address asked for, when the destination is a Route 53 hosted zone (Level 12): the
   * record's name ("seats"). Route 53 answers it, and the kite flies on to what it names.
   */
  address?: string
  /**
   * The object asked for, at a CloudFront address or an S3 bucket: "opening-scene-2160p.mp4",
   * or "/" for the front page there, whatever file that is. An application behind a load
   * balancer has no such object.
   */
  object?: string
  /**
   * The request sends a form, for an application to act on (Level 12's bookings): an HTTP
   * POST. Left out, it only reads (GET). A distribution takes GET and HEAD alone (edge.ts).
   */
  method?: 'POST'
  /** For flows that call a service directly (e.g. a kite reading a bucket). */
  action?: ServiceAction
  /** Work the application does once the request reaches it. */
  backendCall?: BackendCall
  /**
   * The request's position in the run. The load balancer uses it for round-robin,
   * so the same scene and the same flow always pick the same node and target.
   */
  sequence?: number
  /**
   * How many requests this address sends in five minutes, the span a WAF rate-based
   * rule counts over. Absent for an ordinary visitor (ORDINARY_RATE in waf.ts); a flood is
   * thousands.
   */
  rate?: number
  /**
   * The Cloudling wants a shell on the destination instance: the operator (Level 9).
   * With Session Manager in the sky it starts a session; without, it connects by SSH
   * on `port`, straight to the instance if it has a public address, otherwise through
   * the bastion host named by `jumpHostId`.
   */
  shell?: { jumpHostId?: string }
  /**
   * The request saves or fetches a named file in the application's shared folder, on
   * whichever instance serves it (Level 10). Reads find only what an earlier flight in
   * the same run saved, in the same place: see `FileLedger`.
   */
  file?: { action: 'write' | 'read'; name: string }
  /**
   * The visitor has an account in the user pool a load balancer signs people in with,
   * and signs in (Level 10's artists). Without it, a load balancer that asks for sign-in
   * never forwards the request.
   */
  signedIn?: boolean
}

/**
 * What the run's earlier kites have saved, by the id of the place it went: an EBS
 * volume or an EFS file system. One run threads one ledger through its flows in order,
 * so a later read can find an earlier write. Each call adds to it; nothing else does.
 */
export type FileLedger = Map<string, Set<string>>

export type FlowOutcome = 'delivered' | 'blocked' | 'dropped' | 'breach'

/** Which part of the journey a step belongs to. Playback uses it to switch between kite and rain. */
export type Leg =
  | 'request'
  | 'backend-request'
  | 'backend-response'
  | 'response'
  /** The load balancer asking Amazon Cognito who has just signed in, and the answer (Level 10). */
  | 'sign-in-request'
  | 'sign-in-response'
  /** What happens to a new object's event after S3 has stored it (Level 11, pipeline.ts). */
  | 'event'

export type ResourceRef =
  | { kind: 'ground' }
  | { kind: 'vpc' }
  | { kind: 'subnet'; id: string }
  | { kind: 'resource'; id: string }

export type CheckKind =
  | 'route'
  | 'nacl'
  | 'security-group'
  | 'listener'
  /** An AWS WAF web ACL inspecting the request (waf.ts). */
  | 'waf'
  /** The load balancer's sign-in with an Amazon Cognito user pool (Level 10). */
  | 'sign-in'
  | 'target-selection'
  | 'iam'
  /** AWS KMS: may the caller use the key that protects the data? (kms.ts) */
  | 'kms'
  | 'block-public-access'
  | 'bucket-policy'
  | 'delivery'
  /** Enough healthy targets to serve the request in time? Only crowds can fail it (crowd.ts). */
  | 'capacity'
  /** S3 sends an event for a new object to the destination of its notification (Level 11). */
  | 'notification'
  /** An SNS topic delivers a copy of a message to one of its subscribers. */
  | 'subscription'
  /** A message waits in an SQS queue, or is received from it. */
  | 'queue'
  /** A Lambda function runs on an event: succeeds, fails and is retried, or discards it. */
  | 'invocation'
  /** Route 53 answers an address with a record's target, or its failover target (Level 12). */
  | 'dns'
  /** A CloudFront edge location answers, from its cache or by asking the origin (Level 12). */
  | 'edge'

/**
 * A rule or statement that applies to a check, in a form code can use: the one that
 * decided it (`TraceStep.matched`), or any of those that would have allowed it on their
 * own (`TraceStep.allowedBy`, which scoring reads).
 */
export type RuleMatch =
  | {
      kind: 'security-group-rule'
      securityGroupId: string
      direction: 'inbound' | 'outbound'
      index: number
      /**
       * The other end wears security groups: it is another tier inside the VPC, which a
       * rule could name by its group instead of an address range (outbound scoring).
       */
      peerWearsGroups?: boolean
      /**
       * The other end is an AWS service with a prefix list (Amazon S3), which a rule could
       * name instead of an address range (outbound scoring).
       */
      peerService?: PrefixListService
    }
  | {
      kind: 'nacl-rule'
      networkAclId: string
      direction: 'inbound' | 'outbound'
      number: number
      /**
       * The packet's other end: its source inbound, its destination outbound. Scoring asks
       * whether everything a rule open to anywhere lets through stays inside the VPC.
       */
      peerIp: string
    }
  | {
      kind: 'role-statement'
      roleId: string
      index: number
      action: ServiceAction
      resourceId: string
    }
  | { kind: 'bucket-statement'; bucketId: string; index: number; action: ServiceAction }

export type TraceStep = {
  leg: Leg
  at: ResourceRef
  check: CheckKind
  result: 'pass' | 'fail'
  /** Which rule matched, for display: e.g. 'NACL rule 100 (deny)'. */
  ruleRef?: string
  /** The same rule, structured. */
  matched?: RuleMatch
  /**
   * Every rule or statement that would have allowed this on its own, `matched` included:
   * a network ACL's allow rules that match before any matching deny, every matching rule of
   * the security groups, every allow statement that applies. Only one decides, but each of
   * them covers the traffic, so scoring counts each as needed (ADR 0041). Present when the
   * check passed on a rule.
   */
  allowedBy?: RuleMatch[]
  /**
   * When security groups refused the connection: which groups were asked, and in which
   * direction, so the trace can say where they are kept (the resource wearing them).
   */
  refusedBy?: { securityGroupIds: string[]; direction: 'inbound' | 'outbound' }
  /** Plain English, shown to the player. */
  explanation: string
}

export type FlowResult = {
  outcome: FlowOutcome
  /** Every hop and every check on the way in, in order (including any backend call). */
  trace: TraceStep[]
  /** The return path to the Cloudling. Present only when the request itself got through. */
  responseTrace?: TraceStep[]
}

/** What a single rule module reports; the flow evaluator adds `leg` and `at` to make a TraceStep. */
export type CheckOutcome = Pick<
  TraceStep,
  'result' | 'ruleRef' | 'matched' | 'allowedBy' | 'refusedBy' | 'explanation'
>

/** The step that stopped the flow, if any. */
export function failingStep(result: FlowResult): TraceStep | undefined {
  return [...result.trace, ...(result.responseTrace ?? [])].find((step) => step.result === 'fail')
}

/**
 * The NAT Gateways a flow's own connections went out through (Level 4): each one
 * processed that traffic, and charges for it by the GB. A reply coming back through a
 * gateway belongs to the connection it answers, so it isn't counted again; a connection
 * a gateway refused (one started on the internet) wasn't processed.
 */
export function natGatewaysCrossed(scene: Scene, result: FlowResult): string[] {
  const crossed = new Set<string>()
  for (const step of [...result.trace, ...(result.responseTrace ?? [])]) {
    if (step.result !== 'pass' || step.at.kind !== 'resource') continue
    if (step.leg !== 'request' && step.leg !== 'backend-request') continue
    const id = step.at.id
    if (scene.resources.some((resource) => resource.id === id && resource.kind === 'nat-gateway'))
      crossed.add(id)
  }
  return [...crossed]
}
