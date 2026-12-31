# The engine, read top to bottom

The engine (`src/engine/`) is the game's model of AWS. It is pure TypeScript over plain
data: no DOM, no randomness, no dependencies. Everything the player sees a kite do is
decided here and reported as a **verdict plus a trace**.

This document walks the engine in reading order. Each rule section says what is
modelled, the AWS behaviour it reflects, where the code is, and which tests cover it.
It covers everything Levels 1–6 need: routing, security groups, network ACLs, IAM, S3,
the load balancer, cost, Auto Scaling and crowds, the timeline, RDS and Availability
Zone failure.

## 1. The data: `model.ts`

A `Scene` is the whole sky: one VPC, its subnets, route tables, network ACLs, security
groups and `resources` (the clouds). It is JSON-compatible, so the same shape is used in
level files, in undo history and in tests.

Things worth noticing in the types:

- Rules hold a `PortOption` (`'https'`, `'ssh'`, `'ephemeral'`…), never a number, so a
  rule can only say what the game teaches. `ports.ts` maps options to ranges.
- `SecurityGroupRule` has no `action` field: security groups cannot deny.
  `NetworkAclRule` has one.
- A NACL rule's peer is a `CidrPeer`; a security group rule's peer is a
  `SecurityGroupPeer`, which adds "another security group" and an AWS-managed prefix
  list (`{ kind: 'prefix-list', service: 's3' }`). The types make it impossible to
  write a NACL rule that names either, as AWS doesn't allow it.
- The VPC-local route is not stored in a `RouteTable`. It always exists and cannot be
  removed, so there is nothing to store.
- An Internet Gateway is "attached" by being present in `resources`.
- Positions are not stored. Where a cloud is drawn is derived from its subnet and band.

## 2. The contract: `trace.ts`

```ts
evaluateFlow(scene: Scene, flow: Flow): FlowResult
```

A `Flow` is one kite: where it starts, what it aims at, on which port, what it carries
(`payload`), who flies it (`intent`), and optionally a `backendCall` the application
makes when the request arrives (for example "store this upload in S3").

A `FlowResult` is an `outcome` (`delivered`, `blocked`, `dropped`, `breach`), a `trace`
of the way in, and a `responseTrace` of the way back. Each `TraceStep` records where it
happened (`at`), which kind of check it was (`check`), pass or fail, the rule that
decided (`ruleRef` for display, `matched` for code) and a plain-English `explanation`.
A security group check that refuses also records `refusedBy`, the groups it checked and
the direction. The trace panel uses it to name the card those groups are on, since a
group's name needn't match its card (ADR 0037).
`leg` says which part of the journey the step belongs to: `request`,
`backend-request`, `backend-response` or `response`.

`failingStep(result)` returns the step that stopped the flow.

## 3. The evaluator: `flow.ts`

`evaluateFlow` chooses one of four journeys by looking at the source and destination,
then walks it. A journey is a list of small functions (`PendingCheck`), each returning
one `TraceStep`; `runChecks` runs them in order and stops at the first failure. Reading
a journey function top to bottom is reading the order AWS applies its controls.

**Journey 1: ground → load balancer → target.** In order:

1. Route: the kite must enter through the Internet Gateway into a public subnet.
2. Inbound NACL of the load balancer node's subnet.
3. The load balancer's security group (inbound).
4. The listener: is anything listening on that port?
5. Target selection among healthy targets.
6. The load balancer's security group (outbound, towards the target).
7. Outbound NACL of the load balancer's subnet, then inbound NACL of the target's subnet.
8. The target's security group (inbound).
9. Delivery at the target, then the backend call if the flow has one.
10. Response: security groups are noted as stateful and not evaluated; every NACL on the
    way back is evaluated again.

Covered by `tests/engine/flow.test.ts` ("request path order"), which pins the exact
sequence.

**Journey 2: instance → S3**, as a backend call or on its own: outbound security group,
outbound NACL, the route table's choice (gateway endpoint, NAT Gateway, or failure),
the NAT Gateway's subnet NACLs where relevant, then the S3 access decision, then the
reply through the NACLs. When the route table has no path to S3, the failure suggests
only what the player can build (`RouteOffers`, passed by `runLevel`): the S3 gateway
endpoint if the level's route table card offers it, a route to a NAT gateway if one is
in the sky or the tray. Left out, it names both, noting the endpoint's lack of charge
and the NAT gateway's per-gigabyte one.

**Journey 3: ground → bucket.** S3 is outside the VPC, so no VPC control takes part;
only the S3 access decision applies.

**Journey 4: ground → anything with a private address.** Always stopped at routing.

## 4. Routing: `routing.ts`

- **Modelled.** Each subnet has one route table. Every table has the implicit local
  route. The most specific matching route wins: a prefix-list route (gateway endpoint)
  beats `0.0.0.0/0`. A subnet is public if and only if its table sends `0.0.0.0/0` to an
  attached Internet Gateway. A NAT Gateway works only from a public subnet and only for
  connections that start inside the VPC. Gateway endpoints exist for S3 and DynamoDB.
- **AWS references.**
  [Route tables](https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Route_Tables.html),
  [route priority](https://docs.aws.amazon.com/vpc/latest/userguide/route-tables-priority.html),
  [internet gateways](https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Internet_Gateway.html),
  [NAT gateways](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html),
  [gateway endpoints](https://docs.aws.amazon.com/vpc/latest/privatelink/gateway-endpoints.html).
- **Code.** `resolveRoute` (specificity table `SPECIFICITY`), `isPublicSubnet`; the NAT
  and endpoint paths are in `instanceToBucketChecks` in `flow.ts`; "no way in from the
  ground" is `internetRouteStep` and `evaluateInternetToPrivateResource`.
- **Tests.** `tests/engine/routing.test.ts`.

## 5. Security groups: `securityGroups.ts`

- **Modelled.** Allow rules only. All rules of all groups on a resource are considered
  together, in no order. No inbound rules means no inbound traffic. A rule's source can
  be anywhere, a CIDR, another security group ("any resource wearing that group"), or
  Amazon S3's prefix list. The prefix list matches a connection to S3
  (`ConnectionPeer.service`), whether it goes by a gateway endpoint or a NAT gateway,
  and nothing else. When an outbound check refuses S3 traffic, the explanation says a
  role decides whether S3 accepts the request and the group decides whether it may
  leave. Stateful: the reply to an allowed connection is always allowed.
- **AWS references.**
  [Security groups](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-security-groups.html),
  [security group rules](https://docs.aws.amazon.com/vpc/latest/userguide/security-group-rules.html),
  [S3 gateway endpoints](https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html)
  (security groups, prefix lists).
- **Code.** `evaluateSecurityGroups`. Statefulness is expressed by _absence_: the
  response path in `flow.ts` never calls it, and instead records a passing step that
  says why.
- **Tests.** `tests/engine/security-groups.test.ts`.

## 6. Network ACLs: `networkAcls.ts`

- **Modelled.** Numbered rules, lowest first, first match wins, final `*` deny. Allow
  and deny. Inbound and outbound are separate lists and every packet is judged on its
  own (stateless), so replies need a rule covering ephemeral ports. One NACL per subnet.
  Traffic inside one subnet never meets a NACL.
- **AWS references.**
  [Network ACLs](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-network-acls.html),
  [NACL rules](https://docs.aws.amazon.com/vpc/latest/userguide/nacl-rules.html),
  [ephemeral ports](https://docs.aws.amazon.com/vpc/latest/userguide/nacl-ephemeral-ports.html).
- **Code.** `evaluateNetworkAcl`; the "crosses a boundary?" decision is
  `crossesBoundary` in `flow.ts`. The "default NACL" is simply a NACL whose two lists
  hold rule 100 allow-all; a "new custom NACL" is one with empty lists.
- **Tests.** `tests/engine/network-acls.test.ts`.

## 7. IAM: `iam.ts`

- **Modelled.** Implicit deny; an allow grants; an explicit deny overrides any allow.
  Statements name action families on one resource or `*`. Roles attach to instances;
  there are no access keys.
- **AWS references.**
  [Policy evaluation logic](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic.html),
  [IAM roles for EC2](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/iam-roles-for-amazon-ec2.html).
- **Code.** `evaluateIdentityPolicy` reports what the role's own policy says. Combining
  it with a resource policy is the resource's job (next section).
- **Tests.** `tests/engine/iam.test.ts`.

## 8. S3: `s3.ts`

- **Modelled.** A bucket is public only if Block Public Access is off _and_ its policy
  grants everyone. Block Public Access overrides a public policy. While it is on, the
  game's edits refuse to add a public statement (`publicReadProblem`), as S3's
  BlockPublicPolicy rejects one; turning it on over a stored public policy is allowed,
  and the account's own roles are still covered by that statement. Within one account, an
  allow from the role's policy _or_ the bucket policy is enough; an explicit deny in
  either wins. A hostile kite reading a public bucket marked `sensitive` is a breach; a
  public bucket marked `public-content` is legitimate. Buckets are always encrypted at
  rest (SSE-S3).
- **AWS references.**
  [Blocking public access](https://docs.aws.amazon.com/AmazonS3/latest/userguide/access-control-block-public-access.html),
  [default encryption FAQ](https://docs.aws.amazon.com/AmazonS3/latest/userguide/default-encryption-faq.html).
- **Code.** `evaluateBucketAccess`, `isBucketPublic`; the breach rule is in
  `evaluateInternetToBucket` in `flow.ts`.
- **Tests.** `tests/engine/s3.test.ts`.

## 9. Load balancer: in `flow.ts`

- **Modelled.** Internet-facing or internal; one node per subnet; one listener (HTTP 80
  or HTTPS 443); round robin over healthy targets in every enabled zone. A target is
  healthy if the instance is running _and_ the load balancer can reach it over the
  network. With no healthy targets the load balancer fails open and routes to all of
  them. With no registered targets it answers 503.
- **AWS references.**
  [Application Load Balancers](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/introduction.html),
  [health checks](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html).
- **Code.** `selectTarget`, `targetPassesHealthCheck`, `listenerStep`.
- **Tests.** `tests/engine/load-balancer.test.ts`.

## 10. Objectives, stars and validation

- `predicates.ts`: the vocabulary level files use for objectives, star criteria and
  narrator steps. `evaluatePredicate(scene, runs, predicate)` is one `switch`.
- `scoring.ts`: `scoreScene` returns least-privilege findings (ADR 0041). A friendly
  kite's trace records, at each step, every rule or statement that would have allowed it
  on its own (`TraceStep.allowedBy`; `matched` is only the one that decided). Each of
  those is needed. An editable rule is a finding if it allowed nothing a friendly kite
  did, or if it is wider than everything it allowed. Which rule decided plays no part, so
  scenes that allow the same traffic get the same verdict, whatever the rule numbers or
  the order of the rules. Every finding names its rule (`Finding.rule`, and in its words).
  - **What "on its own" means.** A network ACL: an allow rule matching before the first
    matching deny (a deny numbered lower would stop the packet anyway). Security groups:
    every matching rule of every group, because AWS evaluates them as one set
    ([security groups](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-security-groups.html)).
    Roles and bucket policies: every allow statement that applies, because one allow is
    enough without an explicit deny
    ([policy evaluation logic](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic.html)).
  - **Security groups, inbound:** an unused rule, all traffic, or an address range on a
    group that doesn't face the internet.
  - **Security groups, outbound,** only with `{ judgeOutbound: true }` (a level's
    `judgeOutboundRules`, Levels 10 on, ADR 0024): an unused rule (replies need none,
    because groups are stateful), all traffic, or an address range when every
    connection that relied on it went to another tier. That last case is recorded as
    `peerWearsGroups` on the match. A range, or anywhere, is also a finding when every
    connection that relied on it went to Amazon S3 (`peerService: 's3'` on the match):
    AWS recommends naming the S3 prefix list instead
    ([S3 gateway endpoints](https://docs.aws.amazon.com/vpc/latest/privatelink/vpc-endpoints-s3.html)).
    A rule reaching other places outside the VPC may name a range. AWS recommends a load
    balancer's group allow out only to its targets' group, on the listener and health
    check ports
    ([ALB security groups](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-update-security-groups.html)).
  - **Roles:** a statement on every resource (`*`), or an action a statement allows that
    nothing used through it ("allows s3:Delete on "photo-bucket", which the application
    never uses").
- `tidy.ts`: `tidyUpNotes` lists rules that only repeat another (ADR 0041). They open
  nothing more, so they cost no star; the results show them under "Tidy-up (no star
  lost)". Static: it reads the rules, not the kites.
  - **Network ACLs:** a rule a lower-numbered rule already covers is never reached. An
    allow after an allow changes nothing; a deny after an allow that covers it stops
    nothing, and needs a lower number; a deny after a deny changes nothing. An allow
    after a deny that covers it allows nothing at all, so scoring reports it as unneeded
    instead.
  - **Security groups and roles:** the same rule or statement twice, or one inside a
    wider one of the same group or role. A group reference is never "inside" an address
    range: the range is the wider rule, which scoring judges.
  - A note is left out while a finding names its rule, or the rule covering it: the wider
    rule is the one to fix first.
- `validate.ts`: `validateScene` reports broken references (malformed data) and
  misconfigurations (for example a NAT Gateway outside a public subnet).
- Tests: `tests/engine/scoring.test.ts`, `tests/engine/overlapping-rules.test.ts`,
  `tests/levels/overlappingRules.test.ts`.

## 11. Cost: `cost.ts`

- **Modelled.** Each resource has a fixed running cost in coins. A NAT Gateway costs
  more than a small instance; an Internet Gateway and an IAM role cost nothing; a
  gateway endpoint is a route, not a resource, so it costs nothing either. Larger
  instances cost more. Coins are illustrative units, never prices.
- **AWS references.**
  [Gateway endpoints](https://docs.aws.amazon.com/vpc/latest/privatelink/gateway-endpoints.html)
  (no additional charge),
  [NAT gateway pricing](https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-pricing.html).
- **Code.** `coinsFor`, `costOfScene`. Two predicates use them and the routing rules:
  `cost-at-most` and `service-routed-through-gateway-endpoint` in `predicates.ts`.
- **Tests.** `tests/engine/cost.test.ts`.
- **Not modelled yet.** The brief's penalty for idle oversized instances needs the
  capacity model that arrives with Level 5.

## 12. Auto Scaling groups: `autoScaling.ts`

- **Modelled.** A group runs `desired` instances, held within `min` and `max`, spread
  evenly across its subnets. Desired capacity is where the group starts; a scaling
  policy moves it from there. Its instances are identical. A load balancer that
  targets the group targets its instances. Before any flow is evaluated the group is
  expanded into ordinary instances (`expandAutoScalingGroups`), so every other rule
  (security groups, network ACLs, health checks, IAM) applies to them unchanged.
  `validateScene` reports a group whose settings break minimum ≤ desired ≤ maximum,
  and the fleet card keeps them in that order as the player edits (`setGroupSettings`
  in `src/game/edits.ts`).
  Level 5's narrator waits for three of its settings (ADR 0071): a policy with room to grow
  (`group-can-scale`), a minimum of one instance in each zone (`group-keeps-one-per-zone`) and a
  maximum that can carry the rush (`group-has-room-for`, from the size's capacity).
- **AWS references.**
  [Auto Scaling groups](https://docs.aws.amazon.com/autoscaling/ec2/userguide/auto-scaling-groups.html),
  [scaling limits: desired capacity lies between minimum and maximum](https://docs.aws.amazon.com/autoscaling/ec2/userguide/asg-capacity-limits.html),
  [load balancers and Auto Scaling](https://docs.aws.amazon.com/autoscaling/ec2/userguide/autoscaling-load-balancer.html).
- **Code.** `groupInstances`, `runningCount`, `expandAutoScalingGroups`; the group case
  in `validate.ts`.
- **Tests.** `tests/engine/auto-scaling.test.ts`, "group instances";
  `tests/game/edits.test.ts`.

## 13. Crowds, capacity and scaling: `crowd.ts`

- **Modelled.** `simulateCrowd(scene, crowd, timeline)` steps through one moment per
  tick (section 14). Each tick:
  1. instances that finished launching start serving;
  2. one representative kite is evaluated (`evaluateFlow`), to see whether the crowd
     gets through at all;
  3. capacity is the sum, over the load balancer's healthy targets, of the kites each
     size has room for (each Cloudling keeps one kite up, so the crowd's size is the
     load); kites beyond capacity time out (outcome `dropped`);
  4. CPU is the share of capacity in use, capped at 100%. A group that no load
     balancer targets serves nothing, so its own CPU is 0%;
  5. a target tracking policy decides on the group's CPU: above the target, launch
     enough instances to bring CPU back to it (in proportion), serving after
     `LAUNCH_TICKS`; below it for `SCALE_IN_TICKS` ticks in a row, remove enough to
     bring CPU back up to the target, never more than half the fleet at once and never
     below the minimum (ADR 0012).

  Each tick's record keeps two journeys for playback and the trace inspector: `served`
  (a kite that got a target, or, if the crowd cannot get through, what stopped it) and
  `timedOut` (a kite beyond capacity: the same checks up to the load balancer, then a
  failing `capacity` step at the load balancer, HTTP 504). It also keeps each group's
  own serving and launching instances, and what it started and removed (`fleets`), so
  the fleet can be drawn instance by instance; the room the targets have (`capacity`),
  which clouds they are (`serving`), and how many Availability Zones they span
  (`zonesInService`).

- **AWS references.**
  [Target tracking scaling policies](https://docs.aws.amazon.com/autoscaling/ec2/userguide/as-scaling-target-tracking.html),
  [target tracking for Spot Fleet: "scales out proportionally to the metric as fast as it can, but scales in more gradually"](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-fleet-target-tracking.html),
  [dynamic scaling](https://docs.aws.amazon.com/autoscaling/ec2/userguide/as-scale-based-on-demand.html),
  [Application Load Balancer troubleshooting: HTTP 504 when a target does not answer before the idle timeout; add targets if they are too busy](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html).
- **Code.** `simulateCrowd`, `deliveredShare`; `healthyTargets` in `flow.ts`; the
  `capacity` check kind in `trace.ts`; predicates `crowd-delivered-at-least` (whole run,
  or `during: 'surge'`), `crowd-scaled-out-and-back-in`, `crowd-quiet-cpu-at-least` and
  `crowd-zones-at-least`.
- **Tests.** `tests/engine/auto-scaling.test.ts`: "capacity", "timed-out kites",
  "target tracking scaling", "what each tick records", "crowd predicates";
  `tests/engine/storm.test.ts`: "the crowd through the storm", "predicates for the
  storm", "a named kite flying at a minute of the storm"; Level 6's four Cloudlings in
  `tests/levels/felixInTheStorm.test.ts`.
- **Since Level 6** (ADR 0014), each tick also:
  - builds a live scene for that minute (`liveScene`): the group's instances by zone,
    those in a failed zone unhealthy, the databases' status and primary;
  - evaluates one journey per healthy target (round robin through the load balancer's
    nodes in zones that are up), and shares the crowd between targets by their room, so
    a target whose journey fails costs exactly its share (a target the database turns
    away, say);
  - after `HEALTH_CHECK_TICKS` (2) in a failed zone, terminates a group's lost instances
    and launches replacements in a zone that is up, if it has one;
  - fails a Multi-AZ database over in `FAILOVER_TICKS` (2); a single-AZ database in a
    failed zone is unavailable for the rest of the run.

  The record keeps the failed zones, each database's status and zones, each serving
  target's zone and outcome, each group's instances by zone and its replacements, and
  `stopped`: the first journey that reached a target but failed after it.

- **Flights at a minute** (ADR 0046). `simulateCrowd` takes an optional fourth
  argument, a list of `CrowdFlight`s: `{ tick, fly }`, where `fly` is called with the
  live scene of that tick and returns a `FlowResult`. The record's `flights` holds each
  result, in order, or `null` for a tick the run never reaches; with no flights asked,
  the record has no `flights`. The engine stays pure: `fly` is the caller's evaluation
  (`runLevel` in `src/levels/run.ts` passes `evaluateFlow` on the kite's flow), and a
  flight changes nothing in the crowd's run. This is how Level 6's Felix checks his
  reading two minutes after AZ a fails: his journey meets the zone as it is then (a
  fleet instance there down, the database failing over or answering from AZ b), where a
  kite with no minute meets the sky as built.

- **Those only asking.** `onlyAsking` of the crowd make no `backendCall` (Level 4): the server
  answers them itself. Each tick counts them in `asking`, they share the servers' room like
  everyone else, and nothing of theirs goes through a NAT Gateway (ADR 0075).
- **Not modelled yet.** Instance failure outside an AZ failure; the cost of
  instance-hours over the run; the load balancer's own capacity.

## 14. The timeline: `timeline.ts`

- **Modelled.** Nothing from AWS: this is the level's story. A level states its usual
  crowd (`kitesPerTick`, and how many `ticks` the run lasts) and its scripted events.
  `crowdTimeline(crowd, events)` turns them into one `CrowdMoment` per tick: how many
  kites fly, and whether the crowd is bigger than usual. Crowd waves (`crowd-arrives`,
  `crowd-leaves`) add or take away a group of Cloudlings from a given tick, never below
  the usual crowd (ADR 0012). A crowd surge climbs in a straight line from the usual
  crowd to its peak over `rampTicks`, holds for `holdTicks`, and falls back the same
  way; where surges overlap the bigger crowd wins, and a surge can lift a crowd that
  waves have grown. Why the timeline is
  separate from the simulation: `docs/adr/0005-crowds-and-the-event-timeline.md`.
  An `az-failure` event takes one Availability Zone down from its tick to the end of
  the run; every later moment lists it in `failedZones` (`failedZonesAt`). The scene
  itself is never edited: `simulateCrowd` applies the failure to each tick's live
  scene (section 13), so undo and the authored scene stay as they were.
- **Code.** `crowdTimeline`, `waveCrowdAt`, `surgeKitesAt`, `surgeWindow`,
  `failedZonesAt`.
- **Tests.** `tests/engine/timeline.test.ts`; level-file checks in
  `tests/levels/levels.test.ts`, "crowds and events".

## 15. RDS and Availability Zone failure: `flow.ts`, `crowd.ts`

- **Modelled.** An `rds-database` has a DB subnet group (`subnetIds`: private subnets
  in at least two Availability Zones, checked by `validateScene`), a primary subnet,
  `multiAz`, an engine (MySQL on 3306, PostgreSQL on 5432) and a status. A flow with a
  `backendCall` goes on from the instance that answered it to the database
  (`instanceToDatabaseChecks`): the instance's security group outbound, the VPC-local
  route, the network ACLs when the subnets differ, the database's security group
  inbound on the engine's port, then whether the database is available; the answer
  comes back through the network ACLs. A security group or network ACL that refuses
  gives `blocked`; a database failing over or down gives `dropped`. The endpoint
  follows a failover: after it, calls reach the new primary.

  In a failed zone (`scene.failedZones`, `subnetIsDown`): the load balancer has no
  node there; instances there are unhealthy; a NAT Gateway there carries nothing. With
  no healthy target left, the load balancer fails open (section 9), and a target in a
  failed zone never answers: its trace says the zone is down and the request timed
  out.

- **AWS references.**
  [Multi-AZ DB instance deployments](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZSingleStandby.html),
  [failing over a Multi-AZ DB instance](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZ.Failover.html),
  [DB subnet groups need two Availability Zones](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_VPC.WorkingWithRDSInstanceinaVPC.html),
  [a DB instance accessed by an EC2 instance in the same VPC](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_VPC.Scenarios.html),
  [Auto Scaling launches in an unaffected Availability Zone](https://docs.aws.amazon.com/autoscaling/ec2/userguide/as-add-az-console.html),
  [how Elastic Load Balancing works](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html),
  [ALB fail-open](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html),
  [NAT gateways](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html).
- **Code.** `instanceToDatabaseChecks`, `ENGINE_PORT` in `flow.ts`; `subnetIsDown` in
  `model.ts`; the RDS case in `validate.ts`; `liveScene` and the database states in
  `crowd.ts`; predicates `group-spans-zones`, `database-multi-az`,
  `security-group-allows-group`, `crowd-answered-at-end` and
  `crowd-failures-only-during-failover`.
- **Tests.** `tests/engine/storm.test.ts`.

## 16. AWS WAF web ACLs: `waf.ts`, `flow.ts`

- **Modelled.** A `waf-web-acl` is associated with one load balancer (`loadBalancerId`;
  `null` protects nothing) and has a default action (`allow` or `block`) and up to three
  rules: an IP set (CIDRs), a rate-based rule (a limit per five minutes) and the AWS
  managed Core rule set. `evaluateFlow` reads it after the listener has accepted the
  connection and before a target is chosen (`webAclFor`, `evaluateWebAcl`):
  - **The rules run in a fixed order**: IP set, then rate-based, then the Core rule set.
    The first that blocks decides. A request no rule blocks takes the default action.
  - **A block** is HTTP 403 Forbidden from WAF: the flow is `blocked`, no target sees
    it, and the trace step's check is `waf`.
  - **Rate-based.** A flow's `rate` is how many requests its sender makes in five
    minutes (a kite's `rate` in the level file; an ordinary visitor is `ORDINARY_RATE`,
    20). Over the limit, the request is blocked. AWS accepts limits from 10
    (`LOWEST_RATE_LIMIT`).
  - **Core rule set.** A flow whose `payload` is `malicious` is blocked by it.
  - **Validation.** The load balancer exists; one web ACL per load balancer; a rate limit
    is a whole number of at least 10; IP set entries are valid CIDRs; no rule kind twice.
- **Breach, generalised.** Any hostile kite that reaches a target is now a breach, not
  only one carrying a payload: a flood that gets through has done what it came for.
- **AWS references.**
  [web ACL default action](https://docs.aws.amazon.com/waf/latest/developerguide/web-acl-default-action.html),
  [rate-based rule settings](https://docs.aws.amazon.com/waf/latest/developerguide/waf-rule-statement-type-rate-based-high-level-settings.html),
  [lower rate limits, from 10](https://aws.amazon.com/about-aws/whats-new/2024/08/aws-waf-rate-based-rules-lower-rate-limits),
  [baseline managed rule groups (Core rule set)](https://docs.aws.amazon.com/waf/latest/developerguide/aws-managed-rule-groups-baseline.html),
  [rule actions: Block answers 403](https://docs.aws.amazon.com/waf/latest/developerguide/waf-rule-action.html).
- **Code.** `src/engine/waf.ts`; the web ACL step in `evaluateFlow`; the WAF case in
  `validate.ts`; predicate `web-acl-protects`.
- **Tests.** `tests/engine/waf.test.ts`.

### Network ACLs the player edits

- **Custom ACLs.** A VPC's default network ACL (`isDefault: true`) allows everything; a
  custom one denies whatever it has no rule for. A subnet is associated with exactly one.
  Rule numbers run from 1 to 32766 (validated). Each direction holds at most 20 rules, the
  final `*` rule included: AWS's default quota (`NETWORK_ACL_RULE_QUOTA`), which an account
  may raise to 40. The validator reports more, and the editor refuses a twentieth numbered
  rule ([VPC quotas](https://docs.aws.amazon.com/general/latest/gr/vpc-service.html)).
- **Least privilege** (`scoreScene`, ADR 0041). Each allow rule on an editable,
  non-default ACL must let through something a friendly kite needs, whether or not it was
  the rule that decided. It must not open all traffic, and a rule open to anywhere must
  carry something from (or to) outside the VPC: if everything it lets through stays
  inside, the VPC's range would do. The peer of each match (`peerIp`) records that. Deny
  rules only narrow, so they are never findings. The default ACL is left out: it is
  AWS's, not the player's. A rule that is never reached is a tidy-up note (`tidy.ts`).
- **Predicates.** `network-acl-on-subnets`, `network-acl-allows` and
  `network-acl-rules-spaced` (numbers at least `gap` apart, starting at `gap` or above:
  AWS recommends leaving room, as in 100, 110, 120).
- **AWS references.**
  [network ACL rules](https://docs.aws.amazon.com/vpc/latest/userguide/nacl-rules.html),
  [a new custom network ACL blocks everything until rules are added](https://docs.aws.amazon.com/vpc/latest/userguide/create-network-acl.html),
  [custom network ACL example: a reply rule for every rule](https://docs.aws.amazon.com/vpc/latest/userguide/custom-network-acl.html),
  [the default network ACL allows all traffic](https://docs.aws.amazon.com/vpc/latest/userguide/default-network-acl.html),
  [CreateNetworkAclEntry: rule numbers and leaving room](https://docs.aws.amazon.com/AWSEC2/latest/APIReference/API_CreateNetworkAclEntry.html).

## 17. Encryption at rest with AWS KMS: `kms.ts`, `s3.ts`, `flow.ts`

- **Modelled.**
  - **Keys.** A `kms-key` is a customer managed key with the default key policy, which
    lets IAM policies in the account decide who may use it. AWS managed keys (aws/s3,
    aws/rds) are not resources: a bucket or database names one with `keyId: null`.
  - **Bucket default encryption** (`S3Bucket.encryption`): SSE-S3, or SSE-KMS with the
    AWS managed key or a customer managed key. It applies to new objects only.
  - **The KMS check** (`evaluateKeyUse`, check `kms`). When a role reads or writes an
    object in an SSE-KMS bucket, S3 calls KMS on that role's behalf, after S3 has
    authorised the role for the bucket, and KMS checks whether the role may use the key:
    - storing an object needs kms:GenerateDataKey and reading one needs kms:Decrypt,
      both modelled as `kms:Use`;
    - with the AWS managed key, its key policy already allows every principal in the
      account through S3, so the check passes;
    - with a customer managed key, the role must allow `kms:Use` on the key (or on `*`),
      and an explicit deny wins;
    - deleting an object involves no key;
    - the step is drawn at the bucket: the rain fizzles against the halo.
  - **Anonymous reads** of a public bucket read the objects already stored, which keep
    the SSE-S3 encryption they were written with. Switching the bucket to SSE-KMS does
    not stop them; closing the bucket does. The trace says so.
  - **RDS** (`RdsDatabase.encryption`): none, or encrypted with aws/rds or a customer
    managed key. It is set only when a database is created. The edit
    `replaceDatabaseWithEncryptedCopy` stands for snapshot, encrypted copy and restore.
    Queries need no KMS permission (RDS uses the key itself), and the answer's
    explanation says how the data is protected.
  - **Validation.** A bucket or database must name a key that exists.
  - **Cost.** A customer managed key is 1 coin.
  - **Predicates.** `bucket-encrypted-with-customer-key`, `database-encrypted` and
    `one-customer-key`.
  - **Scoring.** The KMS check records the role statement it relied on, so the
    least-privilege rules for roles apply to `kms:Use`: an unused one, or one on `*`,
    is a finding.
- **AWS references.**
  [SSE-KMS and the KMS permissions it needs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/UsingKMSEncryption.html),
  [changing default encryption leaves existing objects as they are](https://docs.aws.amazon.com/AmazonS3/latest/userguide/UsingEncryption.html),
  [every new object encrypted since January 2023](https://docs.aws.amazon.com/AmazonS3/latest/userguide/default-encryption-faq.html),
  [the default key policy enables IAM policies](https://docs.aws.amazon.com/kms/latest/developerguide/key-policy-default.html),
  [AWS managed key policies (kms:ViaService, kms:CallerAccount)](https://docs.aws.amazon.com/kms/latest/developerguide/conditions-kms.html),
  [RDS encryption only at creation](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Overview.Encryption.html),
  [encrypting an existing database by snapshot copy and restore](https://docs.aws.amazon.com/prescriptive-guidance/latest/patterns/encrypt-an-existing-amazon-rds-for-postgresql-db-instance.html).
- **Code.** `src/engine/kms.ts`; `useKey` in `instanceToBucketChecks`; the anonymous
  read note in `s3.ts`; `atRestNote` in `flow.ts`; the key checks in `validate.ts`.
- **Tests.** `tests/engine/kms.test.ts`, `tests/game/underLock.test.ts`.

## 18. Shell access: bastion hosts and Session Manager: `flow.ts`

- **Modelled.**
  - **Public addresses.** An `ec2-instance` with `publicAddress: true` (a bastion host)
    is reachable from the internet: route (its subnet must be public), the subnet's
    network ACL, then its security group. It runs only SSH 22. A hostile kite that
    reaches it is a breach. Every other instance still has a private address only.
  - **The operator** is a flow with `shell` (the kite kind `operator`). Without Session
    Manager it connects by SSH: straight to an instance with a public address, or
    through the bastion host named by `shell.jumpHostId`, as two connections. The hop
    leaves through the bastion's security group (outbound) and its subnet's network ACL
    (outbound, port 22), enters the instance's subnet (network ACL inbound) and its
    security group, which must allow the bastion (by its group, ideally). Replies cross
    every network ACL again.
  - **Session Manager** (`session-manager`, one per scene). With it in the sky the
    operator starts a session instead:
    1. the request reaches Session Manager (HTTPS, the operator's own identity);
    2. the instance must be managed: its role must allow `ssm:ManagedInstance` on
       Session Manager (an explicit deny wins);
    3. the SSM Agent's own connection: HTTPS 443 out through the instance's security
       group and subnet network ACL, then by the subnet's route to the internet. From a
       private subnet that is a NAT Gateway in a public subnet, whose network ACL it
       crosses in and out; a gateway endpoint does not carry it;
    4. the replies, on an ephemeral port, back through both network ACLs.

    No inbound rule is involved anywhere. The trace shows the operator's request first
    and the agent's connection second, the order a player can follow; in AWS the agent
    connects first (SIMPLIFICATIONS row 59).

  - **Predicates.** `session-opened`, `security-groups-closed-to`, `no-rule-names`,
    and the general `all-of`.
  - **Scoring.** A security group worn by an instance with a public address faces the
    internet, like the load balancer's: an address range there is not a finding. The
    managed-instance check records the role statement, so an unused
    `ssm:ManagedInstance` is a finding.
  - **Cost.** Session Manager is free; a bastion host costs what any instance does.
- **AWS references.**
  [Session Manager](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager.html),
  [its prerequisites: agent, instance profile, HTTPS 443 to ssm, ssmmessages and ec2messages](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-prerequisites.html),
  [no public IP address needed](https://docs.aws.amazon.com/prescriptive-guidance/latest/patterns/connect-to-an-amazon-ec2-instance-by-using-session-manager.html),
  [logging session activity with CloudTrail](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-auditing.html),
  [NAT gateways](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html),
  [network ACL rules are stateless](https://docs.aws.amazon.com/vpc/latest/userguide/nacl-rules.html),
  [Linux bastion hosts on AWS](https://aws.amazon.com/solutions/implementations/linux-bastion/).
- **Code.** Journeys 5 to 7 in `src/engine/flow.ts`: `evaluateInternetToPublicInstance`,
  `evaluateShell`, `evaluateSshThroughBastion`, `evaluateSession`, `agentChannelChecks`.
- **Tests.** `tests/engine/session-manager.test.ts`, `tests/game/noKeys.test.ts`.

## 19. Storage: EBS volumes, EFS file systems and the file ledger: `flow.ts`

- **Modelled.**
  - **EBS** (`ebs-volume`). A volume names the instance it is attached to
    (`instanceId`), so it is in that instance's zone and only that instance sees it.
    One per instance (SIMPLIFICATIONS row 61).
  - **EFS** (`efs-file-system`). A Regional file system with `mountTargets`: at most one
    per Availability Zone, each in a subnet and wearing its own security groups. An
    instance mounts it when its `sharedFolderId` names it; otherwise its shared folder
    is its own EBS volume.
  - **Files.** A kite may carry `file: { action: 'write' | 'read', name }`. One run keeps
    a `FileLedger`: the names saved on each store (a volume or a file system). The kites
    fly in order, so a write before a read on the same store is found, and a read
    anywhere else is not. A failed read is `dropped` at the store, and the explanation
    names where the file was saved, or, for a file still on a server's own disk when the
    reader looks in the shared folder, that nobody copied it (or that the copy could not
    get through).
  - **Files from earlier steps** (`filesSavedBefore` in `src/levels/run.ts`, ADR 0023). A
    kite's `changes` give it its next job from a narrator step on. Once any Cloudling has
    moved on, the run's ledger starts with what the earlier jobs saved, flown once
    against the level's starting sky.
  - **Copying a disk across** (`copiesDiskToSharedFolder` on an instance). Before the
    kites fly, each server set to copy adds its EBS volume's files to the file system it
    mounts, if `sharedFolderReachable` says its NFS connection opens both ways. The copy
    is made afresh for every flight.
  - **The NFS connection** (TCP 2049, `NFS_PORT`), after the request has reached the
    instance:
    1. the mount target in the instance's own zone, or the first in a zone that is up
       (row 63); none at all fails at the file system;
    2. the instance's security group, outbound;
    3. only if the mount target is in another subnet: that subnet's network ACL
       outbound, then the mount target's subnet's network ACL inbound. 2049 is inside
       the ephemeral range, so an ephemeral outbound rule lets it leave;
    4. the mount target's security groups, inbound;
    5. the replies on an ephemeral port, back across both network ACLs if the subnets
       differ. These are checked before the file is touched: NFS runs over TCP, and a
       connection whose replies are turned away never opens, so nothing is saved or
       fetched (ADR 0022). In the trace they still come after the file step when the
       connection opens, as the answer coming back; when they are turned away, the trace
       ends there and says so;
    6. the file itself (`delivery` at the store). A read of a file nobody managed to
       save says that its upload may have been turned away earlier in the flight.

    The route step says whether the mount target is in this zone or another, which is
    how the trace shows a cross-zone mount.

  - **Predicates.** `mount-targets-in-every-az {fileSystemId}` (a mount target in every
    zone that has a subnet in the scene) and `instances-mount {fileSystemId,
instanceIds}`.
  - **Scoring.** The mount targets' security groups are judged like any other inbound
    rules: a CIDR peer is a finding, because a mount target never faces the internet.
    `securityGroupIdsOf` gives a resource's groups, including a file system's mount
    targets', wherever groups are read.
  - **Validation.** `sharedFolderId` must name a file system, a volume's instance must
    exist, and a file system's mount targets need existing subnets and groups, one per
    zone.
  - **Cost.** An EBS volume 1 coin, a file system 2, mount targets free.
- **AWS references.**
  [Amazon EBS features](https://docs.aws.amazon.com/ebs/latest/userguide/EBSFeatures.html),
  [attaching a volume: same Availability Zone as the instance](https://docs.aws.amazon.com/ebs/latest/userguide/ebs-attaching-volume.html),
  [how Amazon EFS works: Regional, mounted from every zone, the DNS name resolving to the mount target in the instance's zone, and access from the same zone recommended](https://docs.aws.amazon.com/efs/latest/ug/how-it-works.html),
  [mount targets, one per zone](https://docs.aws.amazon.com/efs/latest/ug/manage-fs-access-create-delete-mount-targets.html),
  [security groups for EC2 instances and mount targets: NFS 2049](https://docs.aws.amazon.com/efs/latest/ug/network-access.html),
  [EFS pricing: cross-zone access is charged at the EC2 data transfer rate](https://aws.amazon.com/efs/pricing/),
  [network ACLs only check traffic entering or leaving a subnet](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-network-acls.html).
- **Code.** `sharedFolderChecks`, `mountChecks` and `fileStep` in `src/engine/flow.ts`;
  `FileLedger` in `trace.ts`; `securityGroupIdsOf` in `model.ts`.
- **Tests.** `tests/engine/storage.test.ts`, `tests/game/sharedGround.test.ts`.

## 20. Sign-in at the load balancer: Amazon Cognito user pools: `flow.ts`

- **Modelled** (ADR 0025).
  - **The user pool** (`cognito-user-pool`). A Regional directory of the people who may
    sign in. Which Cloudlings have an account is a kite property, `signedIn`.
  - **Sign-in on the listener.** A load balancer's `signInUserPoolId` stands for an
    `authenticate-cognito` action on its HTTPS listener's default rule. A `sign-in` check
    runs after the listener (and any web ACL), before a target is chosen:
    - a flow that is `signedIn` passes;
    - one without an account fails at the load balancer ("never gets past the sign-in
      page"), so a red kite is foiled there;
    - it also fails if the pool is missing or the listener is HTTP.

    Health checks are not affected.

  - **The load balancer's own journey to Cognito** (ADR 0071). After the `sign-in` check passes,
    and before a target is chosen, the load balancer asks Cognito who signed in. That is a new
    connection, on two legs of its own (`sign-in-request`, `sign-in-response`):
    - out through the load balancer's security groups, HTTPS 443 to Cognito;
    - out through its node's subnet's network ACL, and the answer back in on an ephemeral port;
    - no check on the way back at the security group, which is stateful.

    Cognito's addresses are public, so the peer is a stand-in (`COGNITO_ENDPOINT_ADDRESS`,
    52.94.0.30) that only an address range can match, never a security group. A refusal on
    either leg blocks the kite, and the visitor gets an HTTP 500 error.

  - **Validation.** The pool must exist, and the listener must be HTTPS.
  - **Edits.** Setting the listener to HTTP drops the sign-in, and so does removing the
    pool.
  - **Cost.** 0 coins: Cognito bills by monthly active users, which the game leaves out.
- **AWS reference.**
  [Authenticate users using an Application Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/listener-authenticate-users.html).
  It covers the OIDC or Cognito user pool authenticate action, HTTPS listeners only, and
  unauthenticated requests sent to sign in or denied. It also says that the load balancer's
  security groups and its VPC's network ACLs must allow outbound access to the user pool's
  endpoints. Tokyo is among the Regions.
  [Troubleshoot your Application Load Balancers](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html)
  gives the HTTP 500 error when they don't, and AWS re:Post's
  [article on the same errors](https://repost.aws/knowledge-center/elb-configure-authentication-alb)
  says the same.
- **Code.** `signInStep` and `signInExchangeChecks` in `src/engine/flow.ts`; `setSignIn` and `signInsWith` in
  `src/game/edits.ts`.
- **Tests.** `tests/engine/sign-in.test.ts`.

## 21. The frames pipeline: S3 events, SNS, SQS, Lambda, DynamoDB and alarms: `pipeline.ts`

Level 11 (ADR 0027, rebuilt in ADR 0030). A night is played minute by minute after the
kites have flown. Since ADR 0033 the night is eight hours, 480 frames from 22:00, with a
clock (`startsAt`, `clockAt`) and a visibility timeout on its queues.

- **Modelled.**
  - **Uploads.** A level's `pipeline` names the approving kite, whose `backendCall` is an
    `s3:Write`, and a night per narrator step (`nightAt` in `levels/run.ts`). Each frame
    is one upload: `kiteToFlow(kite, index)` takes its own turn at the load balancer, so
    a server that can't reach the bucket loses the frames sent to it.
  - **Event notifications.** A bucket's `notifications` send each new object's event to
    one destination: an SNS topic, an SQS queue or a Lambda function. A second
    notification is a misconfiguration (overlapping notifications for the same event are
    refused), and the game's edits refuse it with the reason.
  - **SNS.** A topic delivers a copy to every subscription (queues and functions); with no
    subscribers the message is delivered to nobody.
  - **SQS.** A queue keeps each message until its function receives it. A message the
    function fails on stays, hidden for the queue's `visibilityTimeoutMinutes` (unset: 1,
    the next minute), and is received again when that runs out; meanwhile the function
    receives the messages that are visible. `depths` records the messages waiting at the
    end of each minute, hidden or not.
  - **Uploads over the night.** An upload batch's `perTick` spreads its frames, so many a
    minute from `atTick`. A night's `startsAt` ("22:00") makes the trace and the sky say
    the time ("02:07") rather than the minute (`clockAt`). A queue's optional `readBy` names
    someone outside the sky who reads it (Level 11's producer, each morning): its
    messages are meant to wait, the trace says so, the sky badges them "kept" rather than
    as a backlog, and the queue is drawn in the Regional column's bottom row.
  - **Dead-letter queues.** A queue's `redrive` (`deadLetterQueueId`, `maxReceiveCount`)
    moves a message to the dead-letter queue once it has been received `maxReceiveCount`
    times without being processed (`deadLetteredAt`, `moved` per minute). Every failed
    receive counts, outage or not: too low a count sets aside messages a short failure
    only delayed; AWS recommends at least 5 for a queue Lambda reads. A message in a
    dead-letter queue waits for a person, who can redrive it to its source queue.
  - **Frames that can never be processed.** A night's `corruptFrames` (by number) fail
    every run of a function that reads them, with `corruptReason`; a function that
    doesn't read the object (`readsObject: false`, Level 11's frame log) handles them.
  - **Lambda.** A function handles up to `concurrency` events a minute. Invoked directly
    (by S3 or SNS), an event that fails is retried a minute later and two minutes after
    that, then discarded (`lostBy`, `lostAt`); a throttled event waits. A frame is `lost`
    only if an event was discarded and no other copy made its record or is waiting in a
    queue a function reads: a function subscribed to a topic directly and through its
    queue loses the direct copies while it fails, but the queued copies still make every
    record, and the trace says it gets every event twice. Losses are per function: the
    frame log processing a frame doesn't save the thumbnail function's discarded copy;
    a copy set aside in a dead-letter queue isn't lost either. Polling a queue
    (`triggerQueueId`), Lambda uses the execution role, which needs `sqs:Receive` on it.
    Each run reads the frame (`s3:Read` on the event's bucket, through
    `evaluateBucketAccess`) unless `readsObject` is false, fails during a
    `FunctionFailure` or on a corrupt frame, then saves its result to `outputBucketId`
    (`s3:Write`, `storedAt`) and/or writes a record to `tableId` (`dynamodb:Write`,
    `recordedAt`); `processedBy` records each function that finished a frame. Saving into
    a bucket whose events reach the function (through topics, queues or directly) is a
    recursive loop, refused with the reason; Lambda detects such loops between functions,
    SQS, S3 and SNS and stops them.
  - **CloudWatch alarms.** An alarm on a queue is in ALARM while the depth is at or
    above its threshold; `rang` records each minute it goes from OK to ALARM. Its
    `topicId` is the SNS topic it publishes to; a topic's `subscribedPeople` are people,
    shown on its card.
  - **Least privilege.** The night's role matches (`PipelineRecord.matches`) are passed to
    `scoreScene` as `pipelineMatches`, so a function's role is judged like an instance's.
  - **The trace names each service** (`typed`): "the execution role "thumbnail-role" of
    the Lambda function "thumbnail-function" does not allow s3:Write on the S3 bucket
    "thumbnails-bucket"". A beginner reads what each thing is; the name says
    which one (ADR 0029).
  - **`pipeline-none-lost` with `throughFailure`** also needs a minute in which a function
    was failing: a night with no failure loses nothing but shows nothing about a
    failure, so it can't tick "nothing lost while the function is down" (ADR 0029).
- **AWS references.**
  [S3 event notification types and destinations](https://docs.aws.amazon.com/AmazonS3/latest/userguide/notification-how-to-event-types-and-destinations.html),
  [object key name filtering](https://docs.aws.amazon.com/AmazonS3/latest/userguide/notification-how-to-filtering.html),
  [SQS message quotas](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-messages.html),
  [Lambda retry behaviour](https://docs.aws.amazon.com/lambda/latest/dg/invocation-retries.html),
  [asynchronous invocation error handling](https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-error-handling.html),
  [Lambda with SQS](https://docs.aws.amazon.com/lambda/latest/dg/with-sqs.html),
  [SQS event source mapping (maxReceiveCount of at least 5)](https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-configure.html),
  [SQS dead-letter queues](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html),
  [dead-letter queue redrive](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-configure-dead-letter-queue-redrive.html),
  [Lambda recursive loop detection](https://docs.aws.amazon.com/lambda/latest/dg/invocation-recursion.html),
  [the S3 thumbnail tutorial (a second bucket)](https://docs.aws.amazon.com/lambda/latest/dg/with-s3-tutorial.html),
  [CloudWatch alarms that send notifications](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/AlarmThatSendsEmail.html).
- **Code.** `simulatePipeline` in `pipeline.ts`; `runPipeline` and `nightAt` in
  `levels/run.ts`; predicates `pipeline-frames-uploaded`, `pipeline-frames-recorded`,
  `pipeline-frames-kept`, `pipeline-frames-stored`, `pipeline-frames-accounted`,
  `pipeline-dead-lettered`, `pipeline-none-lost`, `alarm-warned-of-backlog`,
  `alarm-warned-of-dead-letters`, and for the narrator's build steps `bucket-events-reach`
  (with `eventsReach`, also the loop check) and `function-set-up`; the edits in `game/edits.ts` (`notificationProblem`,
  `setBucketNotification`, `setSubscribed`, `setFunctionTrigger`, `setFunctionTable`,
  `setFunctionOutputBucket`, `setFunctionRole`, `setQueueRedrive`, `setAlarm`, `connect`).
- **Tests.** `tests/engine/pipeline.test.ts`; `tests/engine/deadLetters.test.ts`;
  `tests/game/rainOnDemand.test.ts`.

## 22. The edge and the night: Route 53, CloudFront, Spot and an application failure: `dns.ts`, `edge.ts`, `crowd.ts`

Level 12 (ADR 0036). A festival preview served through CloudFront from a private bucket,
bookings behind a load balancer, and a night with a Spot reclaim, a zone loss and a hasty
fix that takes the booking app down.

- **Modelled.**
  - **Addresses.** A `route53-zone` (a public hosted zone, global, outside the VPC) holds
    `records`: a name ("seats" answers seats.yukidako.jp) and an alias target, a load
    balancer or a CloudFront distribution. A kite or a crowd aims at the zone with an
    `address` (`Flow.address`, `Kite.address`, `Crowd.address`), and Route 53 answers first:
    a `dns` step in the trace, then the journey to whatever it named. No record, or a
    record with no target yet, answers nothing.
  - **Failover.** A record with a `failoverTargetId` (a distribution) and `failoverPage`
    is a failover pair. Route 53 answers the primary while it is healthy and the secondary
    otherwise. A load balancer is healthy while it has at least one healthy target (the
    alias evaluates target health, `aliasTargetHealthy`); Route 53 can't evaluate a
    distribution's health, so a distribution always counts as healthy. An unhealthy
    primary with no failover record is still answered, and the load balancer fails open.
  - **CloudFront.** A `cloudfront-distribution` serves from an S3 bucket's REST endpoint
    (`originBucketId`). The nearest edge answers over HTTPS (an `edge` step) and asks the
    bucket only for what it doesn't hold. With `originAccessControl` it asks as itself, so
    the bucket stays private and its policy admits it with a statement whose principal is
    the distribution (`{ kind: 'distribution', distributionId }`); without it, it asks as
    anyone, and Block Public Access refuses. A request for "/" gets the
    `defaultRootObject`; with none, S3 is asked to list the bucket. It takes GET and HEAD
    alone, so a form (`method: 'POST'`) gets 403, on its own pages and on a failover's; and
    it answers on ports 80 and 443 alone. A request for a file, sent to a load balancer
    instead, gets 404 from the application there (ADR 0063).
  - **Files and listing.** A bucket may track its `files` by name. Asked for a file it
    doesn't hold, S3 answers 404 Not Found to a caller allowed to list the bucket
    (`s3:List`, the game's s3:ListBucket) and 403 Access Denied to anyone else, so they
    can't tell whether it exists. The 403 is an access decision, so its trace step is a
    `bucket-policy` check. A list handed to a hostile kite is a breach. An anonymous
    request to list a bucket with Block Public Access on is refused with its own words:
    AWS calls denying public listing a best practice.
  - **The preview's audience.** `simulateAudience` counts viewers rather than flying them:
    one journey per file decides for every viewer, views a minute step from rate to rate
    (`views`), and the edge fetches each file once per edge location (`EDGE_LOCATIONS`,
    6), so `originRequests` stays a handful however many watch. `terabytes` is what the
    edge served. `runLevel` runs a level's `audience` over the crowd's minutes
    (`LevelRun.audience`).
  - **Spot.** An Auto Scaling group's `purchase` keeps its first `onDemandBase` instances
    On-Demand and buys Spot above them (`spotAboveBase`). A `spot-reclaim` event
    interrupts every Spot Instance at `atTick` (after the two-minute notice) and leaves
    no Spot to be had for `ticks` minutes. The group keeps its desired capacity: the lost
    instances are owed (`toReplace`), and it replaces them as soon as Spot is back,
    without falling back to On-Demand (Capacity Rebalancing is off). Scaling in gives up
    owed replacements first, then removes Spot Instances before On-Demand ones. With no
    instance in service there is no CPU to measure, and target tracking takes no action
    on missing data: an all-Spot group keeps its desired capacity through a reclaim.
  - **An application failure.** An `app-failure` event makes every target of a load
    balancer fail its health check from `atTick` until `untilTick` (or the end). The
    instances keep running and pass EC2 health checks, so the group replaces nothing
    and they are still paid for. Route 53 sees the load balancer as unhealthy and fails
    over. Each tick's record says who answered (`answeredBy`), how many got the failover
    page (`backSoon`), and whether the app was down or Spot reclaimed.
  - **Excused minutes.** `crowd-answered-throughout` takes the moments a level has
    planned for (`excuse`): a database failing over, the minutes a lost zone takes to
    be replaced (the health check, the launch, and the minute the new instances start
    serving), and a Spot reclaim's window plus the launch after it. `excusedTick` decides
    each minute; the results panel lists which excuse applied.
  - **The night's cost.** `fleetCostOfRun` pays for each group's instances minute by
    minute from launch, a Spot Instance at a third of On-Demand (`instanceCoins`). Route 53
    and CloudFront have no running cost here.
  - **Least privilege.** A bucket policy statement admitting a distribution is judged
    action by action: an action no viewer's request relied on (listing, usually) is a
    finding.
- **Sources.**
  [CloudFront origin access control](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html),
  [default root object](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/DefaultRootObject.html),
  [403 without s3:ListBucket](https://aws.amazon.com/premiumsupport/knowledge-center/404-error-nosuchkey-s3),
  [denying public listing](https://www.repost.aws/knowledge-center/s3-rest-api-cloudfront-error-403),
  [Route 53 failover](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-types.html),
  [alias records and target health](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-values-alias.html),
  [Spot interruption notices](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-instance-termination-notices.html),
  [mixed instances groups](https://docs.aws.amazon.com/autoscaling/ec2/userguide/mixed-instances-groups-set-up-overview.html),
  [Auto Scaling groups keep desired capacity](https://docs.aws.amazon.com/autoscaling/ec2/userguide/auto-scaling-groups.html),
  [Capacity Rebalancing](https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-capacity-rebalancing.html),
  [target tracking can't scale on missing data](https://docs.aws.amazon.com/autoscaling/ec2/userguide/as-scaling-target-tracking.html).
- **Code.** `answerAddress`, `hostOf` in `dns.ts`; `evaluateDistributionRequest`,
  `simulateAudience` in `edge.ts`; `aliasTargetHealthy` and the address journey in
  `flow.ts`; `distributionAccess` in `s3.ts`; the reclaim, replacements and failover in
  `crowd.ts`; `AppFailure` and `SpotReclaim` in `timeline.ts`; `fleetCostOfRun` in
  `cost.ts`; `excusedTick` in `predicates.ts`; predicates
  `bucket-admits-only-distribution`, `distribution-serves`, `record-answers`,
  `group-buys-spot`, `crowd-answered-throughout`, `crowd-failed-over-while-app-down`,
  `crowd-sold-through-spot-reclaim`, `crowd-fleet-cost-at-most`.
- **Tests.** `tests/engine/edge.test.ts`; `tests/engine/festival-night.test.ts`.

## 23. A NAT Gateway's door, what it carries, and Trusted Advisor: `flow.ts`, `crowd.ts`, `advisor.ts`

Level 4 (ADR 0040). The upload servers are measured, the uploads take a gateway
endpoint, and Trusted Advisor finds what costs money for nothing.

- **Modelled.**
  - **A kite at a NAT Gateway's public address.** A public NAT gateway has an Elastic IP
    address, so a kite from the internet can be aimed at it
    (`evaluateInternetToNatGateway`). The Internet Gateway lets it into the VPC if the
    gateway's subnet is public, its subnet's network ACL is checked inbound, and then the
    gateway refuses it: it carries only connections that instances in private subnets
    start, and their replies. There is no security group step, since a NAT gateway has
    none. Once the gateway is removed, a red kite aimed at it finds nothing there to reach.
  - **What a NAT Gateway carries.** `natGatewaysCrossed` names the gateways a flow's own
    connections passed (a refused one doesn't count, nor a reply). Each crowd tick records
    `natCarried`: the kites served by a target whose application went out through a
    gateway, shared by room as the deliveries are. A kite with no room is never served and
    makes no call.
  - **Its data charge.** `natDataCoins`: a coin for every four connections
    (`NAT_CONNECTIONS_PER_COIN`), shown beside the hourly cost.
  - **Trusted Advisor.** `advisorUsage` reads what a flight measured: with a crowd, its
    NAT traffic and each instance's CPU minute by minute (0% in a minute it served
    nothing); without one, the named kites' NAT traffic, and no CPU. `trustedAdvisor` runs
    four checks under their real names: Inactive NAT Gateways (yellow at nothing carried),
    Low utilization Amazon EC2 instances (yellow at 10% CPU or less on at least 4 of the
    last 14 minutes, a minute standing for a day), Amazon EC2 Availability Zone Balance
    (red with every instance in one zone, yellow when the zones' counts differ by more than
    20%) and Amazon S3 Bucket Permissions (red for a public policy without Block Public
    Access, yellow for a public policy it overrides or for no Block Public Access, green
    otherwise). Each check's status is its worst finding's. Each carries AWS's recommended
    action in brief (`action`); Low utilization's adds a smaller size, from the check's
    description ("managing the number and size of your instances") and Cost Optimization
    Hub's Rightsize. A level that offers only some of that advice says which in its
    `advisorNotes`, shown under it in the report (ADR 0043).
  - **The predicate** `advisor-checks-at-least` (`yellow`: no red check; `green`: every
    check green). `runLevel` adds the report to `LevelRun.advisor` for a level with
    `trustedAdvisor`, and the flight's `usage` for every level.
- **Simplified.** SIMPLIFICATIONS rows 96–101: four checks, after every flight; CPU
  only for low utilization; no ACLs; the data charge counted in connections. Row 103: a
  server dragged into the other zone moves there, where AWS would launch a new one.
- **Sources.**
  [NAT gateways](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html),
  [NAT gateway basics](https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-basics.html),
  [NAT gateway pricing](https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-pricing.html),
  [Trusted Advisor](https://docs.aws.amazon.com/awssupport/latest/user/trusted-advisor.html),
  [its statuses](https://docs.aws.amazon.com/awssupport/latest/user/get-started-with-aws-trusted-advisor.html),
  [cost optimization checks](https://docs.aws.amazon.com/awssupport/latest/user/cost-optimization-checks.html),
  [Cost Optimization Hub's strategies](https://docs.aws.amazon.com/cost-management/latest/userguide/coh-optimization-strategies.html),
  [fault tolerance checks](https://docs.aws.amazon.com/awssupport/latest/user/fault-tolerance-checks.html),
  [security checks](https://docs.aws.amazon.com/awssupport/latest/user/security-checks.html).
- **Code.** `evaluateInternetToNatGateway` in `flow.ts`; `natGatewaysCrossed` in
  `trace.ts`; `TickRecord.natCarried` in `crowd.ts`; `natDataCoins` in `cost.ts`;
  `advisorUsage`, `trustedAdvisor` in `advisor.ts`; predicate `advisor-checks-at-least`.
- **Tests.** `tests/engine/advisor.test.ts`; the level in `tests/game/skyway.test.ts`; the
  report's notes in `tests/ui/advisorAdvice.test.ts`.

## Not built yet

DynamoDB from instances (gateway endpoint flows), and CloudWatch alarms on other metrics.
See `PROGRESS.md`.
