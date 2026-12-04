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
