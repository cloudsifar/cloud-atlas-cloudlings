# Level plans: the regional stories, and Levels 9–12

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

## Level 12, The Grand Atlas (Tokyo)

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

Decided with Simon, 29 November 2026 (ADR 0026): **premiere night**. A plan, not built.

**The story.** On Saturday at 8pm the short premieres online, free to watch, and seats
for one cinema screening go on sale at the same moment. The studio has decided to keep
its production VPC (Levels 10–11: the studio app, the shared folder, the pipeline and
the unreleased masters) apart from the one that serves the public. The narrator says so
at the start: the premiere is built in a new, empty VPC.

**Two halves, and the level shows why they are separate:**

- **The film, the trailer and the stills don't change.** They sit in an S3 bucket behind
  CloudFront. Block Public Access stays on, CloudFront reads the bucket through origin
  access control (OAC), and the bucket policy lets in only that distribution.
- **The bookings change.** A load balancer with WAF, an Auto Scaling group across both
  zones, and an RDS database in two zones, encrypted with KMS. The bookings hold the
  audience's names and email addresses: the brief's customer data.
- **Route 53 in front.** The bookings record fails over: the primary is an alias to the
  load balancer that evaluates its targets' health; the secondary is the back-soon page,
  served through CloudFront.

**Events**, as the brief's:

1. **Afternoon.** The artists test the site as its first audience, by name.
2. **8pm: the crowd.** CloudFront absorbs the viewers; the Auto Scaling group grows for
   the booking rush.
3. **Mid-screening: zone a goes down.** The second zone and the database's standby carry
   it.
4. **Midnight: a bad release takes the whole booking app down.** Route 53 sends visitors
   to "Seats are back soon. The short is still playing." The page keeps working because
   it never depended on the app.

**Kites.** A green crowd with the five artists in it. Red: SQL injection (WAF's Core rule
set), the flood (rate-based rule), the port scanner, the bucket thief, and Level 10's
stranger, now after the masters.

**Continuity.** Level 11's frames bucket stands in the S3 column, locked and private:
where the release came from. The stranger tries it and finds it shut. The artists close
the story from the crowd (Aoi sees frame 12 on the big screen). Outbound rules are judged
(`judgeOutboundRules`), and the new VPC's security groups start with AWS's default
outbound rule, so narrowing them is part of ★2.

**Objectives** are the brief's requirements, each a checkable predicate:

- everyone reaches the premiere over HTTPS, the back-soon page included;
- the premiere survives the crowd and the loss of a zone;
- the audience's bookings and the studio's masters stay private;
- when the booking app fails, visitors get the back-soon page.

**Stars.**

- **★2, least privilege:** the bucket is not public, and its policy names only the
  distribution; outbound rules as in Level 10.
- **★3, within the coin budget with no avoidable drops.** Serving the film from the app
  servers works, but the fleet it needs breaks the budget: CloudFront's caching is what
  makes ★3 possible.

**Left to infer** (per "Difficulty in Levels 10–12"):

- **The back-soon page needs HTTPS too.** The obvious first try, an S3 website endpoint
  as the secondary, passes the failover and fails the HTTPS objective. The trace says
  why (S3 website endpoints serve HTTP only), and the player routes the page through
  CloudFront.
- **A public bucket works, and costs ★2.**

**Left out for now, as fact cards** (open to change after playtesting): audience accounts
(Cognito self-sign-up), and signed URLs or cookies for critics' preview copies (CloudFront
trusted key groups). One more fact card: a certificate for CloudFront comes from US East
(N. Virginia), so a Tokyo studio's premiere depends on Level 1's region.

**The engine** (two passes: the engine and its tests first, then the level). Keep each
addition region-agnostic and reusable: Simon plans to release with 12 levels, and later
levels could use other regions and scenarios.

- **Route 53:** records, alias targets, failover routing, and the primary's health
  (evaluating the load balancer's targets). Stratus, low band (brief, Section 6).
- **CloudFront:** a distribution with origins (an S3 bucket through OAC, or a load
  balancer), HTTPS to viewers, caching as the share of requests that reach the origin,
  and its cost in coins. An edge (stratus) variant beside Route 53. Global, like IAM.
- **S3 website endpoints:** HTTP only, so the HTTPS objective can tell them apart.
- **A whole-application failure:** every target unhealthy at once, as an event beside
  the zone failure.
- **To design:** kites aim at a name that Route 53 resolves, rather than at a resource.

AWS pages to cite in the tests (ADR 0026): S3 website endpoints; restricting access to
an S3 origin (OAC); Route 53 active-passive failover; CloudFront certificate
requirements.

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
  to read a card.
- **The cards stay as they are.** The deck shows the same text the levels open. A card
  means most in the level where it comes up, while the player is looking at the thing
  it describes; the deck is for browsing and revision.
- **Built from the content file.** The deck reads `content/fact-cards.json` directly, so
  a card added for a level appears in it automatically, and a test can check that the
  deck holds every card.
- **A suggestion, not yet agreed:** each card could show where it comes up ("Met in
  Level 8") as a link to play that level, which joins the two ways of reading it.

## Open decisions

1. **Decided: Tokyo's business** is Hatsuyuki Studio (ADR 0021).
2. **Decided in Level 9:** the address change is a per-kite `moves` at a narrator step,
   and the "In the real world" card is a fact card of its own.
3. **Long narrator steps.** Several older steps (Level 2's `explain`, `chain` and `wrap`)
   run past three lines and scroll inside the narrator box. They work, but the step
   counter is hidden until the player scrolls. Shorten them when Level 2 is next
   touched.
