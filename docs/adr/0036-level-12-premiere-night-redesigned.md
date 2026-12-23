# 0036 — Level 12 redesigned: a festival preview, 5,000 seats, and Spot for the rush

**Context.** ADR 0026 planned Level 12 (29 November 2026) before Level 11 showed what the
game needs: reading steps, a story that carries the build, explicit lessons, "not yet"
words and explained stars. Simon reviewed the plan on 4 December 2026.

**Decisions** (Simon, 4 December 2026):

1. **The story.** Hatsuyuki Studio's short opens a film festival. The studio has
   block-booked screening rooms in cinemas across Tokyo and sells the tickets itself
   ("a bit implausible but good enough for the lesson"): 5,000 seats for the opening
   weekend. Nothing is released free: CloudFront serves an **extended preview**, the
   trailer and the opening scene, as MP4 files with H.265 video and AAC audio, in 1080p
   and 4K. The preview goes live first and bookings open after it, deliberately staggered,
   as a studio builds momentum.
2. **The day and the night.**
   - 16:00, dusk: the site goes live; the artists test the preview by name.
   - 18:00: bookings open; the artists book seats.
   - The night, one flight with the clock from 18:00 to 01:00: the preview is watched tens
     of thousands of times and bookings come thick and fast; during the rush AWS reclaims
     the Spot Instances; zone a goes down; a hasty fix takes the whole booking app down,
     and Route 53 sends visitors to "Seats are back soon", a page with the preview on it.
     2,000 seats are sold before the site goes down, all in the first hours.
   - The morning: the outage is the story, an unprecedented rush, and the other 3,000
     seats sell out over the weekend (told, not simulated).
3. **CloudFront is needed for the first star** (change 1): the preview's bucket stays
   private behind Block Public Access, and the viewers need HTTPS, so the only way to
   serve it is CloudFront with origin access control. The scale shows in the morning's
   numbers: the edge served terabytes; the bucket served each file a handful of times.
4. **No S3 website endpoint trap** (change 2). An S3 website needs a public bucket,
   which the game refuses since Block Public Access was fixed across the levels. A
   reading step and a fact card say why S3 websites (HTTP only, public) don't do here.
5. **Built in phases, then one night** (change 3): the preview, a flight; the bookings,
   a flight; the back-soon page and failover; then the night.
6. **Dusk to night.** The level starts at 16:00 in dim light and turns to night as the
   clock runs. Simon paints two backdrops for it (dusk and night, a different part of
   Tokyo from Levels 10 and 11); the code lights everything else: the sky's colour
   follows the clock, clouds darken and are lit from below by the city and at the edge
   by the moon, stars come out, kites and Cloudlings dim. The interface stays readable.
7. **★3: a cost-optimised bookings fleet with EC2 pricing options**, not ECS (ECS and EKS
   are for later expansions). The Auto Scaling group takes an On-Demand base and Spot
   above it. During the rush AWS reclaims the Spot Instances (a two-minute notice), and
   none come back for a while. All On-Demand breaks the night's budget; all Spot stops
   selling seats when they are reclaimed; an On-Demand base for the steady load and Spot
   for the surge earns the star. The star's explanation says which one was missed.
8. **The hooded Cloudling** (Level 10's stranger) wants the full film, gently. Each try is
   refused by something the player set up, with a short lesson:
   - he guesses `full-film-2160p.mp4` through CloudFront and gets "access denied", not
     "not found": without s3:ListBucket, S3 won't say whether a file exists;
   - he goes straight to the bucket: Block Public Access, and a policy that admits only
     the distribution;
   - he asks the bucket for a list of everything: the policy grants reading single
     files, not listing (AWS calls denying public listing a best practice);
   - he knocks on a booking server's door: the security groups.
     The full film was never here: it stays in the production VPC. At the end he books a
     ticket: black hood, green kite.
9. **Guidance.** Primers and guided steps only for what is new: CloudFront and origin
   access control, Route 53 and failover, and Spot. Services from Levels 1–11 get the
   requirement and nothing more. The safety net stays: "not yet" words on every flight,
   kite logs, explained stars, hints ending in a near answer. As many steps as it needs.

**The engine** (built first, with tests citing AWS documentation; region-agnostic):

- **Route 53:** a hosted zone with records; an alias to a load balancer or a
  distribution; failover with a primary that evaluates the load balancer's target
  health and a secondary. Kites and crowds aim at an address, not a resource.
- **CloudFront:** a distribution with an S3 origin read through origin access control
  (the bucket policy must name the distribution); the files in a bucket; a missing file
  is 403 without s3:ListBucket. Viewers' requests are counted at the edge; the origin
  sees one request per file per edge location.
- **Crowds:** a crowd can aim at an address and fail over; a whole-app failure event; a
  clock (`startsAt`); preview viewers counted alongside the bookings.
- **Spot:** an Auto Scaling group's On-Demand base and Spot above it; a reclaim event
  that removes Spot Instances and blocks new ones for a while; the night's fleet cost
  counted minute by minute, Spot cheaper than On-Demand.

**Simplifications to record:** one distribution answers both addresses and serves the
back-soon page for the bookings address (in AWS that takes a second distribution or a
CloudFront Function); certificates are assumed (CloudFront's come from US East, a fact
card); Spot prices are a fixed discount; the reclaim takes every Spot Instance at once.

**Supersedes** the parts of ADR 0026 that these change; its AWS facts stand.

## Addendum: built, 5 December 2026

Level 12 is `levels/12-opening-night.json`, "Opening Night": 30 narrator steps, guided
for CloudFront, origin access control, Route 53, failover and Spot, requirements only for
the rest. The engine is `docs/ENGINE.md` section 22; the authoring fields are in
`docs/LEVEL_AUTHORING.md`. Changes from the design above, each made during the build:

1. **The edge has a column of its own.** Route 53 and CloudFront were to sit in a strip
   below the VPC; there they ran into the Cloudlings' resting kites. They sit in a column
   beside the VPC instead (where Level 11's Regional services stand; the VPC narrows),
   Route 53 as fog at its foot and CloudFront above it. In these scenes the bucket is
   drawn short at the top of the S3 column, leaving room for the weather station.
2. **Cross-site scripting, not SQL injection.** The web ACL offers AWS's Core rule set
   and a rate-based rule. The Core rule set covers cross-site scripting; SQL injection is
   a separate AWS managed rule group (the SQL database rule group). So the red kite tries
   a hidden script.
3. **No port scanner.** The ground has room for six named Cloudlings beside the weather
   station. The port scanner's lesson, the security groups, is the hooded Cloudling's SSH
   try instead.
4. **The narrator quotes the player's own night.** The morning's figures (seats sold,
   back-soon visits, views, terabytes, requests per file) come from the player's last
   flight (`{seats-sold}` and the like), so they always match the weather station. With
   the reference solution: 1,998 seats before 21:20, 660 back-soon visits, 68,700 views,
   19.9 TB, and 6 requests per file.
5. **Before the night, flights are the named Cloudlings only** (`crowdFrom`), so the
   build's flights stay short and readable.
6. **An all-Spot fleet keeps its desired capacity through the reclaim.** With no
   instance running there is no CPU to measure, and target tracking can't scale on
   missing data (the alarm is `INSUFFICIENT_DATA`); the group replaces every reclaimed
   instance once Spot is back. Without this an all-Spot fleet would have shrunk to its
   minimum, and its slow recovery would have cost ★1 rather than only ★3.
7. **What "every kite answered" excuses.** The moments the level plans for: the
   database failing over, zone a's replacements, and the Spot reclaim with the launch
   after it. The third star asks separately that seats kept selling through the reclaim.
8. **The night on screen.** 420 minutes play in about 38 seconds: quiet minutes fast,
   busy ones slower, and full pace around each key moment.
9. **The numbers.** A budget of 38 coins. The crowd: 3 kites a minute from 18:00, a surge
   from 18:30 to 36 a minute, the Spot reclaim at 19:05 for 10 minutes, zone a down at
   21:00, and the app down from 21:20 to the end. An On-Demand base of 2 with Spot above:
   31.9 coins, three stars. All On-Demand: 42.4 coins, over budget. All Spot: 13 coins,
   and no seats sold during the reclaim. A base of 1 or 4 also earns ★3 (22.4 and 35.1
   coins). ★1 fails with a maximum of 4 or 6, a target of 80%, no scaling policy, no
   Multi-AZ, or no failover record.
10. **The backdrops wait for Simon's paintings.** `scene.ap-northeast-1.dusk` and
    `scene.ap-northeast-1.night` (1280 × 720) are in the manifest with no file. Until
    they arrive the sky is lit in code: dusk light from 16:30, night from 18:00, full
    night by 19:45, with stars, a moon and the city's lights. The edge clouds are
    placeholders too.
11. **Disclosures.** SIMPLIFICATIONS rows 82–95 are on fact cards (`route53-zone`,
    `cloudfront-distribution`, `concept-spot`, `s3-bucket`, `auto-scaling-group`) and,
    for one seat per booking kite, the night flight's narration. The Auto Scaling card
    now says the group uses EC2 health checks only, AWS's default, which is why the
    broken app's instances aren't replaced.
12. **One more rule from AWS.** A failover record can't have a CloudFront distribution
    as both its primary and its secondary; the scene validator refuses it.
13. **The level tests** now check each "fly" step's words against the Cloudlings as they
    are at that step, because Level 12's Cloudlings change what they do between steps.

14. **The edge sits low** (Simon, 6 December 2026). Altitude means nearness to the
    internet, and CloudFront was drawn level with the private subnets, beside the fleet.
    It now sits in the public band, just above Route 53's fog: the edge nearest the
    viewers, level with the other front door, the load balancer. Route 53 stays lowest,
    because every kite asks it first. The origin link climbs from the edge to the bucket,
    high in the account band, which shows that only the distribution reaches it. The WAF
    caption, which ran into the fog, moves inside the load balancer when the narrowed VPC
    leaves no room beside the net.
15. **The film has a name** (Simon, 6 December 2026): _Yukidako_ (Snow Kite). Its domain
    is yukidako.jp, so viewers type watch.yukidako.jp and book at seats.yukidako.jp; the
    distribution is `yukidako-preview-distribution`. It was hatsuyuki.example, a name
    reserved for documentation, which read as a placeholder. A coined title keeps the
    domain unlikely to be anyone's real site.
16. **The anonymous Cloudling** (Simon, 6 December 2026). The hooded Cloudling is now the
    anonymous Cloudling. At the night his hood comes down, his kite turns green, and his
    name shows on the grass, Kenji, because a paying customer has one. A kite's look is
    `hood: "up" | "down"` (it was `hooded: true`), and a turn can change `hood` and
    `name`. The look with the hood down has manifest entries (`cloudling.hood-down.*`)
    awaiting art; until then it is drawn in code: the black hoodie, the hood lowered
    behind the neck, and his face.

Sources added for these: [target tracking can't scale on missing data](https://docs.aws.amazon.com/autoscaling/ec2/userguide/as-scaling-target-tracking.html);
[Auto Scaling health checks](https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-health-checks.html);
[Route 53 alias targets](https://docs.aws.amazon.com/Route53/latest/APIReference/API_AliasTarget.html).

**Superseded in part by ADR 0042 (9 December 2026).** The bucket spans the full height of
its column, and CloudWatch's readout stands on a board beside the station's post.

**Addendum, 23 December 2026 (ADR 0058).** The anonymous Cloudling is a woman, Akane, not
Kenji (Simon). The night's summary says "She booked a ticket", and her name on the grass
is Akane. She is not Level 10's stranger, who is someone else (Simon: "Level 10's
stranger can be a different person"), so the narrator no longer says the stranger is
back.

**Addendum, 23 December 2026 (ADR 0060).** Simon's night painting is in, of the same park
as Tokyo's day in Levels 10–12, not another part of the city: it fades in over the day as
the clock runs, in place of the night drawn in code. A dusk painting is optional; until one
comes, the code paints the evening's glow over the day.
