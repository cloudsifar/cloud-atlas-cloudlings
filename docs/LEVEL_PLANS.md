# Level plans: the regional stories, Levels 9–12, and Frankfurt rebuilt

Agreed with Simon on 26 November 2026, before Level 9 was built. This file is the
starting point for the remaining levels. ADR 0019 records what was changed in
Levels 1–8; PROGRESS.md points here.

## The four regions

Each region has one business and one season. The levels don't run in date order: the
seasons are there for visual variety and match the costumes in the brief (Section 13).

| Levels | Region                   | Season | Business                                                  |
| ------ | ------------------------ | ------ | --------------------------------------------------------- |
| 1–3    | N. Virginia (us-east-1)  | Spring | Kitepost, a new photo-sharing app (cherry blossom photos) |
| 4–6    | Frankfurt (eu-central-1) | Autumn | The Mainufer Book Fair                                    |
| 7–9    | São Paulo (sa-east-1)    | Summer | Pé na Areia, a beachwear shop                             |
| 10–12  | Tokyo (ap-northeast-1)   | Winter | Hatsuyuki Studio, a small animation studio (ADR 0021)     |

How each region's levels use its business:

- **N. Virginia.** Kitepost goes live (1), its servers move behind the load balancer
  (2), and users post photos to S3 (3).
- **Frankfurt.**
  - 4: publishers upload catalogues and cover images, and the red Cloudling wants next
    season's covers early.
  - 5: the ticket rush on opening morning.
  - 6: the bookings database survives a zone failure.
- **São Paulo.** One security arc in one shop:
  - 7: who gets in at the edge;
  - 8: who can read the data;
  - 9: how the shop's own staff get in.

Every story name is invented: no real brand or event. Havaianas is out because it is a
trademark, and the real Frankfurt book fair's name is out too.

**Continuity.** Within São Paulo, each level starts from the previous level's solved
state, locked:

- Level 8 carries Level 7's `edge-acl` (on the public subnets) and `shop-web-acl`
  (Core rule set plus rate-based, on the load balancer). A test checks they match
  Level 7's reference solution.
- Level 9 should carry Level 7's edge and Level 8's closed, encrypted stores.

Levels 1–3 already build one app step by step. In Frankfurt, each level is a different
part of the same fair's systems.

**The scenery.** São Paulo is inland: the beach city is Rio. The brief's São Paulo
horizon is a dense high-rise skyline. Keep that skyline; the shop's products (flip-flops,
bikinis, sunglasses, beach towels) carry the beach theme. The Cloudlings' summer costume
already includes flip-flops and a sun hat.

## Frankfurt rebuilt: the Mainufer Book Fair (Levels 4–6)

Agreed with Simon on 6 December 2026. **Built on 7 December 2026 (ADR 0040): Level 4
rebuilt, and Levels 5 and 6 given the cast, the continuity lines and the goal steps
below.** Level 4 differs from the plan in three ways, each from the AWS documentation or
the build:

- Trusted Advisor's Inactive NAT Gateways and Low utilization checks are yellow, not
  red, so the objective is every check green rather than no red check.
- The NAT Gateway's data coins are shown beside the hourly cost, not counted in the third
  star (which no sky with a NAT Gateway can meet anyway).
- The level finishes at the hooded Cloudling's second try, which waits for the report.

**Why.** Levels 1–5 were built in one block; Levels 6–12 were built one at a time with
Simon. Levels 1–3 can stay light, but the Frankfurt chapter should be as substantial as
Tokyo's, with an identity of its own.

- Level 4 is the thinnest level in the game: two reading steps, then two clicks (add a
  route, remove the NAT Gateway).
- Its premise was wrong. It said uploads through the NAT Gateway "cross the ground", but
  AWS says traffic from a private subnet through a NAT gateway and the internet gateway
  to an AWS service "does not leave the AWS network"
  ([PrivateLink guide](https://docs.aws.amazon.com/vpc/latest/privatelink/privatelink-access-aws-services.html)).
  The wording was corrected on 6 December; the rebuild rests the lesson on what a gateway
  endpoint really buys:
  - no NAT charges (per hour and per GB);
  - private subnets that need no route to the internet at all.
- It opened with "From here on you get a goal and hints, not steps", which Levels 5 and 6
  contradict with explicit instructions. The line is gone.
- Tokyo has a cast (Aoi, Mei, Kaito, Akane). No Frankfurt Cloudling has a name.

### The chapter

**The lesson, across three levels:** what you pay for, and what you can lose.

- Level 4: a steady load. Measure it, size for it, and pay nothing for what isn't used.
- Level 5: a changing load. Capacity follows the crowd (elasticity).
- Level 6: losing a zone. Pay for resilience: two zones, Multi-AZ, and capacity to spare
  (static stability).

That's the Well-Architected trade between cost optimisation and reliability. Level 5
already leans on Level 4: "Large instances all day would make room, but before and after
the crowd they would sit almost idle, and you would pay for every one."

**The week of the fair:**

- Level 4, a week before: exhibitors upload their catalogues, and the fair's systems are
  checked before opening.
- Level 5, opening morning: the ticket rush.
- Level 6, day three: a storm takes out AZ a while visitors check their bookings.

**The cast.** German names, recurring across the three levels as Tokyo's do. First names
only, so no invented publisher can be mistaken for a real one.

- **Lena**, a children's book publisher from Leipzig. She uploads her autumn catalogue
  (Level 4). Her picture-book signing in Hall 3 is what the opening-morning crowd is
  queueing for (Level 5), and she checks its bookings during the storm (Level 6).
- **Felix**, a poet with a small press in Hamburg. He uploads his cover images (Level 4).
- **Hannah**, a visitor from Sachsenhausen. She buys a ticket (Level 5) and checks her
  booking for Lena's signing (Level 6).
- **Jonas**, a student from Mainz. He buys a ticket (Level 5) and checks it (Level 6).
- The hooded red Cloudling, unnamed. Level 4 gives him two tries (below).

**The place:**

- Frankfurt am Main in autumn: the river Main and the Mainufer (the fair takes its name
  from the river bank), the Eiserner Steg footbridge, the Römer, and apple wine in
  Sachsenhausen. The skyline and the season are Simon's paintings.
- Landmarks are fine; brands aren't. The real book fair's name stays out (above).
- A German word or phrase where its meaning is clear from the scene ("Guten Morgen",
  "Halle 3", "Herbstkatalog"), with English carrying the meaning.
- Identity comes from the place and the people, never from a joke about national
  character.

### Level 4, Skyway: the plan

**Concept.** A new Region, measured:

- CloudWatch shows what the servers are doing;
- a gateway endpoint gives S3 a private road;
- Trusted Advisor finds what costs money for nothing, and what one zone's failure would
  take down.

**The starting scene:**

- the VPC across AZ a and AZ b, and the Internet Gateway;
- the load balancer, across both public subnets;
- the NAT Gateway in Public subnet A (zonal);
- both upload servers in Private subnet A, as large instances;
- catalogue-bucket, with Block Public Access on;
- app-role, allowing `s3:Write`;
- the weather station: CloudWatch, CPU of the upload servers.

**The kites:**

- a steady trickle of exhibitors uploading, a crowd with an `s3:Write` back-end call: about
  four kites a minute, so two large servers (room for 40) sit at 10% CPU;
- Lena and Felix, named, among them;
- Visitor A and Visitor B, there from the start, who only want to know something about the
  fair: the server answers them with no call to S3 (ADR 0075);
- the red Cloudling.

**The steps.** These are intents; the words come with the build. Narration teaches;
the tasks are goals, and the hints carry the answer (Simon, 6 December). Since 31 December
steps 1 and 2 are in Professor Oktas's welcome to Frankfurt (ADR 0076), and the banner
starts with the people.

1. **Arrival** (read). The Region: what a Region is, its zones (Frankfurt has three; the
   sky shows two), and why the fair builds here: it keeps exhibitors' and visitors'
   details in the EU, its visitors are close by, and prices differ between Regions.
   No Region choice: the journey to Frankfurt is the segue before the level (open
   decision 4).
2. **The fair** (read). What's happening this week, and why it matters. Unreleased
   catalogues and covers go to the bucket through the upload servers, so cost and privacy
   are both at stake.
3. **First flight** (fly). The weather station's first appearance: what CloudWatch
   measures. Watch the CPU dial, and the coins the NAT Gateway takes for every catalogue
   it carries. The red Cloudling's first try: he aims at the NAT Gateway's public address
   ("if the servers get out through that door, I'll get in through it"). He's refused:
   a NAT gateway carries only connections started inside the VPC.
4. **What the flight showed** (read):
   - CPU about 10% on two large servers;
   - the NAT Gateway charges by the hour and by the GB;
   - S3 is reached by the public road, NAT Gateway then Internet Gateway, which stays on
     AWS's network but needs that road;
   - the red Cloudling's trace: a one-way door.
5. **The skyway** (goal). Uploads keep landing, with no public road for S3.
6. **Fly.** The uploads take the skyway, and no coins fall at the NAT Gateway.
7. **Trusted Advisor** (read):
   - what it is: checks in six categories: cost optimisation, performance, resilience
     (fault tolerance), security, operational excellence and service limits;
   - every account gets some checks, and the full set needs a higher support plan.
     Support plans are changing (Business Support+; Developer Support ends on 1 January
     2027), so confirm the names and numbers when building
     ([check reference](https://docs.aws.amazon.com/awssupport/latest/user/trusted-advisor-check-reference.html)).
8. **The report** (goal). Clear every red check without turning an exhibitor away.
   Real check names:
   - Cost optimisation: _Inactive NAT Gateways_ (red now that S3 takes the skyway), and
     _Low utilization Amazon EC2 instances_ (red at 10% CPU). Its real advice points at
     Level 5: stop the instances, "or scale your instances using Amazon EC2 Auto Scaling".
   - Fault tolerance: _Amazon EC2 Availability Zone Balance_ (red: both servers in AZ a).
     This is the bridge to Level 6.
   - Security: _Amazon S3 Bucket Permissions_ (green: Block Public Access is on).

   The fixes: remove the NAT Gateway, resize the servers to small, and drag one server to
   Private subnet B.

9. **The red Cloudling's second try.** He arrives once the NAT Gateway is gone (a kite
   turn). Its address no longer exists, so he goes for the covers in the bucket directly.
   Block Public Access stops him, and the green security check says why.
10. **The last flight** (level complete).
11. **Wrap** (read):
    - the cost before and after;
    - the private subnets now have no way out to the internet at all;
    - the servers stand in both zones, and a zonal NAT Gateway would have tied AZ b's
      server to AZ a;
    - looking ahead: on opening morning the crowd is far bigger, and Trusted Advisor has
      already named the tool, Auto Scaling.

**The objectives:**

1. Every upload lands in the bucket.
2. Uploads reach S3 by gateway endpoint, not through the NAT Gateway.
3. Trusted Advisor shows no red check.
4. The red Cloudling gets nothing.

**The stars:**

- It works.
- Least privilege: inbound rules, as now.
- Well architected: a running cost of 10 coins or less, counting the NAT Gateway's
  per-GB coins over the flight. The start costs 29 coins an hour plus the per-GB coins
  (NAT Gateway 8, load balancer 4, two large servers 16, bucket 1). After all three fixes
  it costs 9 (load balancer 4, two small servers 4, bucket 1). Medium servers would cost 13. Removing a server instead of resizing turns the zone check red, so cost can't be
  bought with resilience.

**Fact cards:**

- new: Regions and Availability Zones (and choosing a Region); Trusted Advisor;
- updated: CloudWatch (first met here now), NAT Gateway (one-way, zonal by default,
  charged by the hour and the GB), gateway endpoint (what it really buys), cost (per-GB
  charges, and right-sizing).

**To disclose in SIMPLIFICATIONS:**

- Trusted Advisor checks after every flight. The real checks refresh on their own
  schedule and judge days of data: low utilisation means CPU at 10% or less on 4 of 14
  days.
- Only four checks are shown.
- A minute of the steady crowd stands for a working day.
- The NAT Gateway's per-GB charge is coins per upload.

**What to build (each with tests citing AWS docs):**

1. An instance size control on the EC2 card: small, medium or large. Cost and capacity by
   size already exist (`cost.ts`, `REQUESTS_PER_TICK`).
2. A steady crowd in Level 4 with uploads to S3 (`crowd.backendCall`), and the weather
   station showing the servers' CPU.
3. The NAT Gateway's data processing: coins per upload it carries in a flight, drawn as
   coins at the NAT Gateway. The running cost panel and the third star count them.
4. Trusted Advisor:
   - pure checks over the scene and the last flight, in a new `src/engine/advisor.ts`;
   - a side panel section with each check's colour;
   - a card with the check's real name, what it found and the recommended action.
5. A journey to a NAT Gateway's public address, refused because the connection didn't
   start inside the VPC. THREATS.md's rule (red kites aim only at what the internet can
   reach) and its level test gain the NAT Gateway, which has a public address.
6. A kite turn for the red Cloudling once the NAT Gateway is gone. Turns already exist
   (Level 12).
7. Moving a server between subnets already works by dragging; unlock the servers.

### Levels 5 and 6: what changes

**Level 5, Crowd Day:**

- **Cast.** Hannah and Jonas are named in the crowd, as Level 12 names Aoi, Mei and Kaito.
  The queue is for Lena's signing in Hall 3.
- **Continuity:**
  - "the weather station you met at the upload desk";
  - "a small instance has room for five kites: the size you chose for the upload
    servers";
  - Trusted Advisor's advice, Auto Scaling, is taken.
- **Guidance.** The Auto Scaling group is new, so its placement and the idea of target
  tracking stay explained. The configure step becomes a requirement: CPU near 50%, an
  instance in each zone, and room for the whole crowd. The hints give the numbers (two,
  sixteen, 50%).
- **Shorten** `brief`, one character over 330, and take it off `LONG_STEPS_TO_SHORTEN`.

**Level 6, Storm Front:**

- **Cast.** Lena checks her signing's bookings, and Hannah and Jonas check theirs.
- **Continuity.** "You spread the upload servers across zones; the web fleet lives only
  in AZ a."
- **Guidance:**
  - Spreading the fleet is the second encounter, so its step becomes a goal.
  - Multi-AZ is new, so it stays explained.
  - Chaining the database's security group to the app tier's was taught in Level 2, so
    it becomes a goal with hints.

## Level 9, No Keys at the Door (São Paulo)

**Built, 27 November 2026 (ADR 0020).** What follows is the plan it was built from. The
level differs from it in two ways:

- the NAT Gateway's subnet network ACL is a deliberate trap (step 6 of the ADR);
- the "In the real world" card is a fact card of its own (`session-manager-real-world`).

The brief starts with a leftover SSH 22 rule from anywhere. Simon's version tells how
that rule comes about, so the player feels why Session Manager is better.

**The scene.** Level 8's solved shop (Level 7's edge, the closed and encrypted stores),
with the web servers in private subnets. There is no SSH rule anywhere at the start, and
no NAT Gateway. Pé na Areia's admin, the operator Cloudling (distinct hat, box-shaped
kite), needs a shell on a web server: after the breach in Level 8, to check logs and
patch it.

**The steps, one change and one flight each, as in Levels 7–8:**

1. **Closed.** The red Cloudling probes port 22 and gets nowhere. Neither does the
   operator: the web servers have only private addresses, and nothing allows port 22.
   - The prober's address must be outside Level 7's block-listed range
     (198.51.100.0/24), or `edge-acl` stops it first and the lesson is lost.
2. **The careful way: a bastion host.** This is a small instance in a public subnet,
   with a public address.
   - **The bastion's security group:** SSH 22 from the operator's address only (a /32).
   - **`edge-acl` inbound:** SSH 22 from that address, numbered below the HTTPS rule's
     neighbours. Replies already leave by the outbound ephemeral rule.
   - **The web servers' security group:** SSH 22 from the bastion's security group (a
     chain, as in Level 2).

   The operator gets in, and the probe is refused at the bastion's security group. The
   narrator points out what is now there: a public machine with an open port, a private
   key to guard, a server to patch, and the probe still knocking.

3. **The twist: the operator's address changes.** The admin works from the coast for a
   weekend, a new address is locked out, and this is where teams widen the rule to
   "anywhere, just for today": which is how the brief's leftover rule comes about.
   - The narrator tells this part. The player is never asked to widen a rule.
   - **New mechanic:** a kite whose address changes between narrator steps (for example
     a per-step population override, or an event that moves the operator).
4. **The better way: Session Manager.**
   - Remove the bastion.
   - Close port 22 in both security groups and in `edge-acl`.
   - Give the web servers' role the Session Manager permission (`ssm:ManagedInstance`,
     standing for the AmazonSSMManagedInstanceCore managed policy).
   - Add a NAT Gateway, so the SSM Agent can reach the SSM endpoints over HTTPS 443.

   The operator's session is drawn from the cirrocumulus (SSM, high band) down to the
   instance. The probe now finds nothing listening anywhere.

**Objectives.**

- The operator gets a session.
- No inbound port 22 anywhere.
- Every visitor is still answered.

**★3, as in the brief.** No security group or network ACL anywhere references port 22.
After step 2 it is in two security groups and a network ACL, so this is real work.

**Why Session Manager is better** (for the narration and the fact card):

- No inbound port, and no public address or bastion host.
- No SSH keys.
- IAM decides who may start a session.
- Every session start is a `StartSession` call, so CloudTrail records it with the IAM
  identity that made it. An SSH login with a shared key leaves no record in AWS at all.
  Link the `cloudtrail` fact card (added for Level 8) here, and list it on the results
  card.
- What happens inside a session can also be logged, to S3 or CloudWatch Logs. That is a
  setting, not on by default.
- The connection runs outward, from the SSM Agent on the instance to AWS.

**"In the real world" card**, a clickable card for what the player does not configure:

- An AMI with the SSM Agent preinstalled (Amazon Linux 2 and 2023, and others).
- An instance profile whose role has the AmazonSSMManagedInstanceCore policy.
- Outbound HTTPS 443 from the instance to `ssm`, `ssmmessages` and `ec2messages`.
  - Newer agents (3.3.40.0 and later) use `ssmmessages` in place of `ec2messages` where
    they can.
- Either of two routes out:
  - through a NAT Gateway, to the public endpoints: what the game does;
  - through interface VPC endpoints (PrivateLink), out of scope here. These need a
    private DNS name switched on for each endpoint, the VPC's DNS hostnames and DNS
    support settings switched on (hostnames before private DNS), and the endpoints'
    security group allowing 443 in from the instances.

  Simon's own trouble with SSM came from that second route.

- The person starting the session needs permission too (`ssm:StartSession`), and, from
  the command line, the Session Manager plugin.

Sources to cite in the engine tests:

- [Logging session activity](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-auditing.html)
- [Session Manager prerequisites](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-prerequisites.html)
- [VPC endpoints for Systems Manager](https://docs.aws.amazon.com/systems-manager/latest/userguide/setup-create-vpc.html)
- [Session Manager and PrivateLink](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-getting-started-privatelink.html)
- [Connect with Session Manager (AWS Prescriptive Guidance)](https://docs.aws.amazon.com/prescriptive-guidance/latest/patterns/connect-to-an-amazon-ec2-instance-by-using-session-manager.html)
- [Systems Manager connectivity with VPC endpoints (re:Post)](https://repost.aws/knowledge-center/systems-manager-vpc-connectivity)

**Engine work it needs** (none of this exists yet):

- **A bastion host.**
  - EC2 instances can't have a public address yet: every instance is "private address
    only".
  - A flow from the internet to a public instance on port 22: route, network ACL, then
    security group. Journey 4 in `flow.ts` currently refuses every flow from the
    internet to an instance.
  - A flow from the bastion to a private instance on 22.
- **Session Manager.**
  - The operator flow: the SSM Agent goes out on 443 through the NAT Gateway (as for S3)
    and the role has `ssm:ManagedInstance`.
  - A new `ssm` check kind and its fizz sound.
  - Predicates: "no rule references port 22" and "the operator has a session".
- **Art.** Activate the planned `cloudling.operator.idle` and `kite.operator.flying`
  manifest entries. Add a cirrocumulus cloud for SSM and a session thread (ADR 0016).
- **The address-change mechanic** from step 3.

## Difficulty in Levels 10–12

Simon, 28 November 2026, after replaying Level 8: its third star was "very well done. I
know we are aiming at cloud practitioner level but I was stumped for a moment… That's a
great example of the graduated difficulty I want." The star asks for the bucket and the
database under one customer managed key, and the player has to infer that the database
must be replaced with an encrypted copy.

- **Harder than Levels 1–6.** Levels 10–12 can be noticeably harder.
- **Some objectives hinted at, others left to infer.** The narrator and hints point at
  some objectives. Others the player works out by investigating: reading traces, cards
  and the sky, as with Level 8's star.
- **Still fair.** Everything that is left to infer must be discoverable in the game:
  - a trace explanation or a card says what the rule is;
  - the hint ladder still ends in a near answer;
  - the reference solution and the tests prove it can be done.

**Outbound rules count from Level 10** (ADR 0024, Simon, 29 November 2026: "http 80 to
the ec2-sg is the sort of least privilege principle we are trying to teach"). Levels 10
to 12 set `judgeOutboundRules`. A load balancer's group sends only to its targets' group
on the port they listen on, a group whose resource only answers keeps no outbound rule,
and a server reaching another tier names that tier's group. Levels 11 and 12 should
start with AWS's default outbound rules where the story allows, so narrowing them is
part of the second star.

## Tokyo: Hatsuyuki Studio

Decided 29 November 2026 (ADR 0021). Simon asked for "something in Tokyo which will
remain relevant for levels 11 and 12. It doesn't have to be another shop - in fact a
different cloud deployment would be good".

Hatsuyuki Studio is a small animation studio making a winter short (_hatsuyuki_: the
first snow of the winter). Its cloud is a production pipeline, not a shop, and one
deployment runs through the three levels:

- **10:** the artists swap frames through two asset servers, which get one shared
  folder on EFS.
- **11:** finished frames go from the shared folder to S3, and each upload fans out to
  previews and an audit trail.
- **12:** the short premieres, from a new VPC kept apart from the studio's production
  one (ADR 0026).

As a story: Level 10 makes the film, Level 11 finishes it, Level 12 releases it.

## Level 10, Shared Ground (Tokyo): built

Built 29 November 2026 (ADR 0021), and revised the same day after Simon's plays
(ADRs 0022–0025). The brief's version:

- **Scene.** Two instances in different zones, each with its own EBS volume. A legacy
  app expects a shared folder, so a file uploaded through one instance is missing
  from the other.
- **The fix.** EFS with mount targets in both zones, and a security group allowing NFS
  2049 from the app tier.
- **★3.** Mount targets in both zones.

As built, the studio's web app on two app servers ("Studio app A/B"). The artists, each
named and with a job, save and fetch files, and the load balancer's turns show that one
server can't see the other's disk:

- Aoi, key animator;
- Haruto, colour artist;
- Mei, in-between animator;
- Ren, colour designer;
- Sora, background painter.

In the evening a stranger comes looking for the unreleased short (ADR 0025).

- **The narrator.** It explains the problem and the tool, then steps back. The player
  finds the rest from traces, cards and hints.
- **The story moves on** (ADR 0023). Step 1 is the morning: each server saves to its
  own disk. From step 3 the artists are on their next jobs (frame 13, colour key 4),
  two still wait for the morning's frame 12 and colour key 3, and those files are
  still on the disks. The narrator says to copy each server's disk across when
  setting its shared folder.
- **Hinted at:** the NFS connection needs a rule at each end. `ec2-app-sg` starts with
  no outbound rules and `efs-sg` with no inbound rules. The traces stop at each in turn,
  for every artist at once, and the EFS card says what a mount target's group needs.
- **Left to infer:** the second mount target. The first goes in the subnet the file
  system is dropped in, and server B reaches across zones to it. That works (two
  stars), and the trace says so. A mount target in Private subnet B keeps each
  server's traffic in its own zone (three stars), and nothing the player added has to
  be taken away again.
- **The evening: sign-in** (ADR 0025). A red kite arrives at step 5, and the load
  balancer forwards it to the app (a breach). The narrator names Cognito: the player
  places the `studio-artists` user pool and sets the listener's Sign-in. The artists
  have accounts; the stranger never gets past the sign-in page. It is the level's
  second objective.
- **The evening's second lesson: the load balancer's own way out** (ADR 0071, Simon, 29 December
  2026). `alb-sg` starts with one outbound rule, HTTP 80 to the app servers' group. Once sign-in is
  on, the stranger is stopped and so are the artists, with an HTTP 500 error, until the player
  lets the load balancer out to Cognito over HTTPS 443. The narrator says a journey is missing and
  the kite's log says which; neither names the rule before the player has looked.
- **No custom network ACL.** The first version put `app-acl` on the private subnets,
  so the cross-zone mount was blocked. Opening it earned two stars, and then cost ★2
  once the mount target made the rules unnecessary. Simon found that incoherent
  (ADR 0022).

## Level 11, Rain on Demand (Tokyo): built

Built 30 November 2026 (ADR 0027): see the decisions at the end of this section.

From the brief:

- **The flow.** An S3 upload event, an SNS topic, two SQS queues (thumbnails, audit), and
  a Lambda function on the thumbnails queue that writes to DynamoDB, with a
  least-privilege execution role.
- **The event.** Lambda is unavailable for a while. The queue fills on the weather
  station, then drains. This is the showcase level for rain as live data.
- **★3.** The role holds only `sqs:Receive` on the queue, `s3:Read` on the bucket and
  `dynamodb:Write` on the table.

For Hatsuyuki Studio (a plan, not built). It gets the coordination Simon described
(ADR 0025): roles, a workflow record and monitoring.

- **Start from Level 10's solved studio**, as Levels 8 and 9 start from the level
  before: the two app servers, `studio-files` with a mount target in each zone, `efs-sg`,
  and sign-in with `studio-artists`.
- **Roles.** Cognito groups (animators, colour, supervisors) give each sign-in a role,
  and the app decides what each may do. A supervisor approves finished work; an
  artist's "approve" is refused. The same artists return, and a supervisor joins them.
- **The workflow record.** DynamoDB holds each file's metadata and its status (in
  progress, in review, approved).
- **CloudWatch.** An alarm on the queue's backlog when the night's renders pile up, so
  the studio sees the rain building before it floods.
- **The story.** When a frame is approved, the asset servers upload it to the studio's
  frames bucket. Each upload must:
  - make a preview the director reviews in the morning (Lambda writing to DynamoDB);
  - leave a record in the audit queue.
- **The rain.** A night's renders arrive at once while the previews function is
  unavailable: the queue fills, then drains.
- **Difficulty.** Per "Difficulty in Levels 10–12", leave at least one part to infer.
  The least-privilege role, or the second queue's subscription, are candidates.

**Decided with Simon, 29 November 2026, before the build (ADR 0027):**

- **Approvals are story only.** Kaito, the animation supervisor, approves frames;
  Cognito groups become a fact card.
- **★3 is a CloudWatch alarm** on the previews queue's backlog that tells the night
  shift, because the brief's ★3 (the role's three permissions) is already part of ★2.
- **The player builds the upload path** first: a gateway endpoint to S3, a role that may
  write to the frames bucket, and an outbound HTTPS rule.
- **Left to infer:** the queue in front of the function. The fan-out is discoverable
  from the bucket's refusal of a second notification.
- **The new clouds sit outside the VPC,** in a column between it and S3, and the old EBS
  disks are retired in the story to make room.

## Level 12, Opening Night (Tokyo): built

From the brief:

- **The brief.** An empty two-zone VPC, the whole palette, and a small shop launching on
  Saturday. It must:
  - serve customers securely over HTTPS;
  - survive a crowd and the loss of a zone;
  - protect customer data;
  - keep running when the application tier fails entirely, with Route 53 failover to an
    S3 "back soon" page;
  - stay within a coin budget.
- **Kites.** Every red kite seen so far.

Planned with Simon on 29 November 2026 (ADR 0026) and **redesigned on 4 December 2026
(ADR 0036)**, after Level 11. **Built on 5 December 2026** as `levels/12-opening-night.json`,
30 narrator steps. What changed in the build is in ADR 0036's addendum: the edge has a
column of its own beside the VPC; the red kite tries cross-site scripting, which AWS's
Core rule set covers, not SQL injection; the port scanner's lesson went to the hooded
Cloudling's SSH try; the morning's figures are the player's own. On 6 December, with
Simon: the edge moved low (Route 53's fog lowest, CloudFront just above it, in the public
band); the film is named, _Yukidako_ (Snow Kite), at yukidako.jp; and the hooded
Cloudling became the anonymous Cloudling, who at the end lowers his hood and has a name,
Kenji. On 23 December Simon made her a woman, Akane.

**The story.** Hatsuyuki Studio's short, _Yukidako_ (Snow Kite), opens a film festival. Its
domain is yukidako.jp. The studio has block-booked
screening rooms in cinemas across Tokyo and sells the tickets itself: 5,000 seats for the
opening weekend. CloudFront serves a free **extended preview** (the trailer and the opening
scene: MP4 files, H.265 video and AAC audio, in 1080p and 4K). The preview goes live first;
bookings open after it. The premiere is built in a new, empty VPC, apart from the
production VPC of Levels 10–11, where the full film stays.

**Phases:**

1. **16:00, dusk: the preview.** A private bucket (Block Public Access on) holding the
   preview files and a page; a CloudFront distribution reading it through origin access
   control, the bucket policy naming only the distribution; Route 53's `watch` address.
   Fly: the artists watch, by name. The anonymous Cloudling tries for the full film (below).
2. **18:00: bookings open.** A load balancer (HTTPS) with WAF; an Auto Scaling group in
   both zones, with an On-Demand base and Spot above it for ★3; a Multi-AZ RDS database
   encrypted with KMS, holding the audience's names and emails. Route 53's `seats`
   address. Fly: the artists book seats. Red kites: a hidden script (cross-site
   scripting) and a flood; the anonymous Cloudling tries SSH.
3. **The back-soon page.** `seats` fails over: the primary is the load balancer, evaluating
   its targets' health; the secondary is the back-soon page, through CloudFront.
4. **The night, 18:00 to 01:00**, one flight with the clock, fast through quiet stretches:
   - the evening buzz: tens of thousands of preview views, bookings thick and fast;
   - during the rush AWS reclaims the Spot Instances (two minutes' notice), none back for
     a while;
   - zone a goes down; zone b and the database's standby carry on;
   - a hasty fix takes the whole booking app down; Route 53 sends visitors to "Seats are
     back soon", with the preview on it. 2,000 seats sold before the site went down.
5. **Morning** (told): the outage became the story; the other 3,000 sold out over the
   weekend; the edge served terabytes, the bucket each file a handful of times.

**The anonymous Cloudling** (Akane, hood up; not Level 10's stranger), after the full film, gently;
each try teaches a lesson:

- through CloudFront, `full-film-2160p.mp4`: 403, not 404, because without s3:ListBucket
  S3 won't say whether a file exists;
- straight to the bucket: Block Public Access, and a policy that admits only the
  distribution;
- a list of the bucket: the policy grants reading single files, not listing;
- a booking server's SSH door: the security groups.

At the end she books a ticket: her hood comes down, her kite is green, and her name shows,
Akane, because a paying customer has one.

**Objectives (★1):**

- everyone reaches the preview and the bookings over HTTPS, by their addresses;
- the preview's bucket stays private, and the bookings database is encrypted and private;
- bookings keep selling through the crowd and the loss of zone a;
- when the booking app fails, visitors get the back-soon page.

**Stars.**

- **★2, least privilege:** the bucket policy names only the distribution and grants only
  reading files; outbound rules narrowed (`judgeOutboundRules`; the new VPC's groups start
  with AWS's default outbound rule).
- **★3, a cost-optimised bookings fleet:** within the night's budget, and still selling
  seats while the Spot Instances are reclaimed. All On-Demand is over budget; all Spot
  stops selling; an On-Demand base and Spot for the surge earns it.

**Guidance.** Primers and guided steps for CloudFront and origin access control, Route 53
and failover, and Spot. Familiar services get the requirement only. "Not yet" words on
every flight, kite logs, explained stars, hints ending in a near answer.

**Look.** 16:00 in dim light to night as the clock runs; two backdrops Simon paints (dusk
and night, a different part of Tokyo); clouds, kites and Cloudlings lit in code.

**Fact cards.** CloudFront certificates come from US East (N. Virginia); S3 website
endpoints serve HTTP only and need a public bucket; H.265 and AAC; Spot and the other
pricing models (On-Demand, Savings Plans, Reserved Instances).

**The engine** (two passes: the engine and its tests, then the level; region-agnostic):
Route 53 (hosted zone, records, alias, failover, target health); CloudFront (distribution,
S3 origin with OAC, files, edge counting); crowds aimed at an address, a whole-app failure,
a clock, preview viewers; Spot (On-Demand base, reclaim, the night's fleet cost).

AWS pages to cite in the tests: S3 website endpoints; restricting access to an S3 origin
(OAC); Route 53 failover and alias target health; Spot interruption notices; Auto Scaling
mixed instances groups; S3's 403 for a missing object without s3:ListBucket.

## After Level 12: the Field Guide to the Sky

Build this once all 12 levels are complete (brief, Section 12, Milestone 4). Simon's
requirements, 27 November 2026:

**Part 1, the clouds and the metaphor.**

- **One entry for each of the ten cloud genera.** Each names the genus and where it sits
  in the game's sky: low, mid or high band, or the vertical S3 cloud spanning all three.
- **Each entry explains the metaphor:**
  - altitude is distance from the internet;
  - why that genus stands for its service family (the "Why this cloud" column in the
    brief's Section 6).
- **Each entry has one sentence about the real cloud.** It says what the cloud looks
  like and where it forms, checked against the WMO _International Cloud Atlas_, as the
  brief requires.

**Part 2, the card deck.**

- **Every fact card in one deck.** That is every service and concept the game mentions:
  all of `content/fact-cards.json`, including cards with no cloud of their own, such as
  CloudTrail.
- **Open to shuffle through from the start.** The player doesn't have to play a level
  to read a card. _Changed on 30 December 2026: the deck starts closed ("The deck is a
  collection", below)._
- **The same cards everywhere.** The deck shows the same text the levels open. A card
  means most in the level where it comes up, while the player is looking at the thing
  it describes; the deck is for browsing and revision.
- **Built from the content file.** The deck reads `content/fact-cards.json` directly, so
  a card added for a level appears in it automatically, and a test can check that the
  deck holds every card.
- **A suggestion, not yet agreed:** each card could show where it comes up ("Met in
  Level 8") as a link to play that level, which joins the two ways of reading it.

**Part 3: cards beyond the levels (name still to be decided).** Simon, 8 December 2026:
"things like transit gateways and vpc peering connections don't feature in the game, but
an alphabetical card list in the cloud spotter's guide accessed from the main menu could
include additional cards for things which don't feature in the 12 levels." The guide's
name is open: Field Guide to the Sky, Cloud Spotter's Guide, or another (_The
Cloudspotter's Guide_ is already the title of Gavin Pretor-Pinney's 2006 book).

- **Which services get a card** (Simon, 9 December). The networking foundation may have
  cards the levels never use: "networking and content delivery is more fundamental than
  analytics". Every other family gets a card only when a level features it.
  - **Guide-only cards to write:** VPC peering, AWS Transit Gateway, AWS Site-to-Site
    VPN, AWS Direct Connect (the exam's other way in from an office), and Traffic
    Mirroring last.
  - **No cards while no level features them:** Amazon Kinesis, Amazon Redshift, Amazon
    Macie, Amazon Lightsail and Amazon Neptune. Developer tools such as AWS CodePipeline,
    AWS CodeDeploy and AWS X-Ray are "hugely important, but not quite foundational in the
    same way that's required for educating cloud practitioner at the early stages".
  - **An idea for a later level:** CodePipeline, abstracted and gamified ("I am intrigued
    by the challenge of having such a level later on").
- **Where the deck stood against the features on the first page of the Amazon VPC docs**
  (8 December): cards of their own for the VPC, routing (`route-table`) and gateways
  (`internet-gateway`, `nat-gateway`, `gateway-endpoint`); subnets and IP addressing in
  part (`concept-cidr` already gave the size limits and the five reserved addresses of a
  subnet); nothing on VPC peering, Traffic Mirroring, transit gateways, VPC Flow Logs,
  Site-to-Site VPN or the default VPC. The VPC card could not be opened anywhere.
- **Built on 9 December** (Simon: "add those new level cards along with the 2 with longer
  definitions"):
  - new cards, each offered in a level's results and opened from its narration: Subnet
    (Level 2, and the subnet card's "What is this?"), Public IP addresses (Level 4, and
    Level 9's bastion host), VPC Flow Logs (Level 7's wrap) and Interface endpoint (Level
    9, as the other way out for Session Manager);
  - longer: the VPC card (one Region across its zones; the default VPC in every Region),
    now offered in Level 1 and opened from its first step, and `concept-cidr` (the private
    ranges AWS recommends, and ranges that must not overlap with networks to be joined).

**The deck is a collection.** Simon, 30 December 2026:

> I want the cloudspotter cards to become collectible features. Some cloudspotter cards are only
> accessible within the text of other cards, so players have to read thoroughly and go in search of
> them. Collected cards could feature in the "deck" on the menu screen, so players could see what they
> have. Cards they haven't collected yet would be greyed out. The card collection becomes another thing
> to complete, in addition to the levels and their stars.

**Built the same day (ADR 0074).** What was settled:

1. **Closed from the start.** Simon: "The purpose of the game is to educate, but I do want people to play
   it and to have a reward for playing it."
2. **Opening a card collects it,** in play, from a level's results or from another card.
3. **A grey card says where to look:** its level, or, for a hidden one, "Named on another card" or "In a
   Cloudling's log, Level 7". A hidden card's name isn't shown.
4. **Six are hidden:** VPC peering, Transit Gateway, Site-to-Site VPN and Direct Connect, one behind
   another from the VPC card; "Stateful and stateless" and "HTTP status codes" in two logs.
5. **What completing it earns:** Professor Oktas puts the set into his field guide. See below.

**Seventy-two cards, eighteen of them hidden** (the ADR's addendum, the same day), in third hints, results,
logs, other cards and what Professor Oktas says to a player who stays with all three stars. Every level hides
one at least.

**The card book and the reward (a note, not built).** Simon, 30 December 2026:

> I like the idea of Oktas incorporating the set into his field guide. That sequence could be an extra for the
> player, with an animated sequence.
>
> Reward outline sounds good. Save it to notes for now. [...] The cloud spotter book will have 9 empty slots on
> each page inside the cloudspotters guide. When a card is found it goes in the slot. Empty slots are faded grey
> images, like you have already prototyped. So 72 for now. If we add more it will increase in multiples of 9.

- **The book:** nine slots to a page, so 72 cards fill eight pages. A found card sits in its slot in colour. An
  empty slot is the card's picture, faded and grey, as the deck shows it now. A test holds the deck to a multiple
  of nine.
- **The pages:** 54 cards come from the levels and 18 are hidden, so the deck as it is ordered now makes six pages
  and two. A run of nine to be added later would be a page of its own.
- **The outline of the reward,** as he agreed it, adjusted for slots that fill as the player goes:
  1. The last card is found and closed. The screen dims, as in the Level 1 tour, and Professor Oktas comes up on
     his cloud, large, with the blue field guide.
  2. He opens it at the last empty slot, and the card flies into it. The pages turn by themselves, back through
     all eight, every one in colour.
  3. He shuts the book, looks at it for a moment, and hands it over.
  4. The finished book stays on the menu, and the sequence can be watched again from there.
- It must be skippable, and with reduced motion the book simply arrives.
- **Art it needs:** the field guide open at two blank pages, on which the game draws the slots, and Oktas holding
  the book out. The closed book is already painted. The open one is being painted for the opening (ADR 0077), and
  the reward could end at the same desk, with the pages full.
- **To settle with him:** whether the book takes the place of the deck's screen from the first card (suggested), or
  appears only at the end; and what it is called in the game. "The Cloudspotter's Guide" is the title of a book
  published in 2006, so "Professor Oktas's field guide" is safer.

**Twenty of the cards have paintings of their own,** by Simon, the same day (`public/cards/README.md`).

## The ending, after Level 12 (a note, not built)

Simon, 1 January 2027:

> I've thought of an animated sequence at the end of these 12 levels. We're back in Oktas office and Oktas is
> wearing souvenirs from our trip around the world. He congratulates us on all we have learned. He points out that
> riding in the jet was a rare treat, as actually a cloud engineer can deploy all these applications around the
> world without having to travel anywhere. He points to the map on the screen behind him and we zoom in and see all
> these other aws data centres popping up. He then gives a speech on deploying servers and databases and regional
> failures, serving cloudlings around the world. From here we can spin up an EC2 in Australia, in China, in India,
> in Canada, in the UAE and here in the UK, all from the command line. This is the beauty of the cloud. Global
> coverage and scalability, operating workloads that are efficient and optimised, all from one engineer's laptop.
> Flying on the jet is a nice visual for the game, but now we can work as a proper engineer in the cloud, with
> endless possibilities.

**The sequence, in his order:**

1. Back in the office. Professor Oktas is wearing souvenirs of the trip. He congratulates us on what we have learned.
2. The jet was a rare treat: a cloud engineer deploys all over the world without going anywhere.
3. He points to the map on a screen behind him. We go in to it, and AWS's other Regions come up on it.
4. His speech: servers and databases, what happens when a Region fails, serving Cloudlings all over the world. An EC2
   instance in one country after another, from the command line.
5. The beauty of the cloud: global reach and scale, from one engineer's laptop. Now we can work as a proper engineer.

**To check, or for him to settle, before it is written:**

- **China is not like the others.** Its two Regions, Beijing and Ningxia, need an AWS China account of their own: an
  ordinary AWS account doesn't work there ([AWS in China](https://docs.amazonaws.cn/en_us/aws/latest/userguide/accounts-and-credentials.html)).
  So "from here, in China" isn't true of the player's account. Either another country takes its place (Hong Kong,
  Singapore, South Korea), or he says so in a line, which teaches something.
- **The UAE Region was badly damaged in March 2026,** and in September AWS said that it couldn't recover what was held
  only in one of its zones ([InfoQ](https://www.infoq.com/news/2026/09/aws-middle-east-data-loss/)). See how it stands
  when this is built. It is a real case for his part on regional failures: several zones may not be enough, and a
  copy in another Region is. Whether to name it is for him to say.
- **Regions, not data centres.** AWS names its Regions, and doesn't say where the buildings are. The map shows the
  Regions. Take the list from AWS on the day: it grows (Chile opened in December 2026).
- **Newer Regions have to be switched on** for an account before they can be used. Check which of his countries have
  only those.

**Suggested, not agreed:** the twin of the opening (ADR 0077), with the same desk, the same screens and a click for each
thing he says; a command typed on a screen as each Region lights up; one souvenir from each of the four Regions. It is
for finishing Level 12, and the reward above is for finding every card, so the two must fit together whichever comes
first. It must be skippable, and there to watch again.

**Art it needs:** the professor at his desk in his souvenirs, as edits of `oktas-close-1£`. The world map is already
painted, in colour and in grey.

## Open decisions

1. **Decided: Tokyo's business** is Hatsuyuki Studio (ADR 0021).
2. **Decided in Level 9:** the address change is a per-kite `moves` at a narrator step,
   and the "In the real world" card is a fact card of its own.
3. **Done: long narrator steps.** Level 2's `explain`, `chain` and `wrap` ran past the
   narrator's window and had to be scrolled. They were shortened on 29 December 2026
   (ADR 0070), and `tests/levels/levels.test.ts` now holds every step to 330 characters.
4. **Decided (Simon, 7 December): no Region step.** Moving to a new Region is a segue
   between chapters, between Levels 3 and 4, 6 and 7, and 9 and 10:
   - an animation of about 8 seconds: a Cloudling engineer and the professor board a plane
     and fly from one Region to the next, echoing the flights across the world between
     levels in 1990s games;
   - if that proves clumsy or too heavy, a title card instead.

   Level 4's arrival step still introduces the Region in narration (6 December).

5. **Decided: Frankfurt's cast** is Lena, Felix, Hannah and Jonas. São Paulo's Cloudlings
   will be named too, and possibly N. Virginia's, though that chapter may stay more
   abstract and simple.
6. **Decided: Level 4 keeps its title,** _Skyway_.
