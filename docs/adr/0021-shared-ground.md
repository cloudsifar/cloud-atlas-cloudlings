# 0021 — Tokyo's studio, and Level 10, Shared Ground: EBS, then EFS

**Status.** The studio and the engine stand. The level's scene, narrator steps 4–5 and
stars were revised the same day after Simon's first play: see ADR 0022. Where this
record describes `app-acl` and the network ACL trap, it describes the first version.

**Context.**

- **The brief's Level 10 (Section 11).** Two instances in different zones each have
  their own EBS volume. A legacy app expects a shared folder, so a file uploaded
  through one instance is missing from the other. The fix is EFS with mount targets in
  both zones and a security group allowing NFS 2049 from the app tier. ★3: mount targets
  in both zones.
- **Simon, 28 November 2026.** "Create level 10, with a view for establishing something
  in Tokyo which will remain relevant for levels 11 and 12. It doesn't have to be
  another shop - in fact a different cloud deployment would be good - just something
  which provides some continuity for the player."
- **Simon, 28 November 2026, on difficulty.** Levels 10–12 can be noticeably harder than
  1–6, with "some of the objectives … hinted at, and others … left for the users to
  infer through investigation" (`docs/LEVEL_PLANS.md`, "Difficulty in Levels 10–12").
- **Tokyo's business was still open** (`docs/LEVEL_PLANS.md`, open decision 1). It needs
  shared files (10), an event-driven upload pipeline (11) and a launch (12).

**Decision.**

**Tokyo's business: Hatsuyuki Studio**, a small animation studio making a winter short
(_hatsuyuki_ is the first snow of the winter). It is not a shop: its cloud is a
production pipeline. One deployment runs through all three levels:

- **Level 10, the asset servers.** The artists swap frames through two asset servers
  behind the load balancer. The player gives them one shared folder on EFS.
- **Level 11, the pipeline.** It starts from Level 10's solved studio (ADR 0019's
  inheritance). Finished frames go from the shared folder to an S3 bucket, and each
  upload fans out: SNS to two SQS queues (previews, and an audit trail), and a Lambda
  function on the previews queue that writes to DynamoDB.
- **Level 12, the premiere.** The short's premiere site launches on Saturday: the
  brief's full build, crowd, zone failure, Route 53 failover to an S3 "back soon" page
  and a coin budget. The studio's name, the winter theme and its artists in the crowd
  tie the finale to the region.

**The level** (`levels/10-shared-ground.json`, Tokyo, hints). It does not inherit from
Level 9: it is a new deployment.

- **The scene.**
  - A load balancer in both public subnets, sending to Asset server A and Asset server
    B, one in each private subnet, each with its own EBS volume (`disk-a`, `disk-b`).
  - The private subnets wear a custom network ACL, `app-acl`: HTTP in from the VPC,
    ephemeral ports out to the VPC, so only web traffic gets into the app tier.
  - The tray holds one EFS file system, `studio-files`, with `efs-sg`, a security group
    with no inbound rules.
  - Open to edit: the servers, `ec2-app-sg`, `app-acl`, the file system and `efs-sg`.
    The rest is locked.
- **The kites.** Five artists. The load balancer takes turns, so artists 1, 2 and 5
  reach server A and 3 and 4 reach server B. Artist 1 saves storyboard frame 12 and
  artist 2 checks it is in (same server, so it is). Artist 3 asks server B for it and
  gets nothing. Artist 4 saves a colour key on B, and artist 5 asks A for it and gets
  nothing.
- **The narrator.** Five steps. It shows the problem (fly, then why an EBS volume
  can't be shared) and the tool (place the file system and set each server's shared
  folder to it, then fly). Then it steps back: "the trace names what stopped it, and
  where". The rest is for the player to find:
  - **Hinted at:** the security group. The trace stops at the file system's security
    group, and the EFS card says a mount target's group must let NFS in from the
    servers.
  - **Left to infer:** the zone. When the player drops the file system, its first
    mount target goes in that subnet. Server B then reaches across into the other
    subnet, and `app-acl` stops it. The trace points at the network ACL, and the
    obvious fix (open NFS on `app-acl`, which then also needs ephemeral ports in for
    the replies) works for ★1. The better fix is a mount target in Private subnet B,
    which keeps each zone's file traffic in its own zone and passes no network ACL at
    all.
  - **Stars.** ★3 asks for a mount target in every zone the servers are in. A player who
    opened `app-acl` and then adds the mount target loses ★2 until the two rules go,
    because nothing relies on them any more. A VPC range on `efs-sg` instead of
    `ec2-app-sg` also costs ★2.
- **One objective:** every artist gets the frame they ask for, whichever server answers.
  The hint ladder ends in a near answer that names both fixes.

**The engine** (`docs/ENGINE.md`, section 19):

- **New resources.** `ebs-volume` (one instance, in its zone) and `efs-file-system`
  (Regional, with at most one mount target per zone, each in a subnet and wearing its
  own security groups). An instance's `sharedFolderId` names the file system it mounts.
- **Files.** A kite may carry a `file` (write or read, with a name). A flight keeps a
  ledger of the files saved on each store, so a read succeeds only where the file was
  written earlier in the same flight.
- **The NFS connection.** It goes from the server to the mount target in its own zone,
  or another zone's if it has none: the server's security group outbound, both network
  ACLs if the subnets differ (both ways, stateless), and the mount target's security
  group inbound.
- **Predicates.** `mount-targets-in-every-az` and `instances-mount`.
- **Cost.** An EBS volume costs 1 coin and a file system 2; mount targets are free.

**The sky.**

- **The two new clouds.**
  - An EBS volume is a small wisp at its server's lower right.
  - The file system is a long mist along the bottom of the private band, across both
    zones, because it is Regional.
- **Mount targets and dips.** Each mount target is a marker in its subnet's column of
  the mist, captioned with its zone. A dashed dip runs from each server down to the
  mount target it uses, so a cross-zone mount shows as a slanted line.
- **Layout changes.** Servers sit high when storage shares the band. Subnet and network
  ACL labels are now drawn after the clouds, so an outline that reaches the top of a
  busy cell passes under them.

**Consequences.**

- **Level 11 builds on the solved studio.** Level 11 should start from Level 10's
  reference solution, as Levels 8 and 9 do, and add the bucket and the pipeline.
- **Simplifications.** Rows 61–65 in `docs/SIMPLIFICATIONS.md`.
- **No hostile kite in this level.** It is about availability and the shape of the
  storage, not an attacker (`docs/THREATS.md`).
- **Tests.** `tests/engine/storage.test.ts` covers the rules and
  `tests/game/sharedGround.test.ts` the playthrough. The playthrough includes the trap
  (two stars, then losing ★2 when the mount target makes the rules unnecessary) and a
  VPC range on `efs-sg` costing ★2.
- **Brand names.** Hatsuyuki Studio is invented. A web search on 29 November 2026 found
  no animation studio of that name.
