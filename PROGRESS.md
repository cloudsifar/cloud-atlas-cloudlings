# Progress

Running log. Newest state first; updated at the end of every milestone.

## Status

- [x] **Milestone 0** — plan, core types, ADRs
- [x] **Milestone 1** — engine core (routing, security groups, network ACLs, IAM, S3, load
      balancer target selection) with tests citing AWS docs; `docs/ENGINE.md`,
      `docs/SIMPLIFICATIONS.md`
- [x] **Milestone 2** — Levels 1–3 playable with placeholder art
- [ ] **Milestone 3** — all twelve levels built: Levels 4 (Skyway), 5 (Crowd Day), 6
      (Storm Front), 7 (The Wrong Kite), 8 (Under Lock), 9 (No Keys at the Door), 10
      (Shared Ground), 11 (Rain on Demand) and 12 (Opening Night, ADR 0036, 5 December
      2026). Level 12 awaits a person's play. See "Handover: what to build next" below
- [ ] Milestone 4 — shell (partly started: start screen, level select with ticks and stars,
      Guided Run from Level 1 with "Next level", settings)
- [ ] Milestone 5 — finish

## What was verified, and how

- **The real toolchain on Windows, on Level 12** (Simon, 5 December 2026, the code of
  43ec6e2: Level 12 and the audited lockfile):
  - `npm ci --ignore-scripts` installed cleanly but for 2 audit findings in ESLint's
    tooling; `npm audit fix` cleared them, and that lockfile is committed (ADR 0006).
  - `npm test`: Vitest 4.1.12, **45 test files, 769 passed**, the same count as the
    offline runs.
  - `npm run build` completed. It warned that the chunk was over Vite's 500 kB default;
    the limit is now 700 kB (7697305, see "Not started", weight budget).
  - `npm run lint`: ESLint reported nothing, and Prettier found every file formatted.
- **Level 12, Opening Night** (ADR 0036, 5 December 2026), in the cloud sandbox:
  - **Tests:** 769 pass offline in 45 files, both on the stand-in and with Vitest's own
    matchers (`VITEST_MATCHERS`). New: `tests/engine/edge.test.ts` and
    `tests/engine/festival-night.test.ts` (the engine, citing AWS documentation);
    `tests/game/openingNight.test.ts`, a playthrough with the game's own edits to three
    stars, with the third star's failures (all On-Demand over budget, all Spot selling
    nothing in the reclaim) and the narrator's figures against the night;
    `tests/game/openingNightSky.test.ts` (the cards' edits, the edge column, the night's
    pacing); 11 festival tests in `tests/levels/levels.test.ts`, and a check there that
    every level's narrator steps fit the box. The type-check is clean and the offline
    build succeeds.
  - **A mutation check:** with the "no CPU data, no scaling" rule removed from
    `crowd.ts`, the new all-Spot test fails, so the test pins the rule.
  - **In headless Chromium,** played through with the cards to three stars, no console
    errors: the preview through CloudFront with origin access control, the hooded
    Cloudling's 403 and the lessons after each flight, the bookings, the failover record,
    Spot, the night from dusk to dark (Route 53 swinging the crowd to CloudFront when the
    app fails), and the morning's figures (1,998 seats, 660 back-soon visits). Screenshots
    checked at the Spot reclaim and the app failure: the station's badge, the no-room
    note beside the load balancer, the database caption and CloudWatch's log with clock
    times, after fixes to each.
  - **Lint:** ESLint, Prettier (after formatting 14 files) and the project `tsc` pass
    against Simon's installed packages, run on a copy of the tree from the sandbox.
  - **On Windows** since: see the entry above.
- **Level 11, Rain on Demand** (ADR 0027, 30 November 2026), in the cloud sandbox:
  - **Tests:** 581 pass offline, including `tests/engine/pipeline.test.ts` (18) and
    `tests/game/rainOnDemand.test.ts`, a playthrough with the game's own edits: the
    upload path; one server's role missing (half the frames fail); the fan-out; S3
    refusing a second notification; the function on the topic losing 8 frames on the
    night; the queue fix; the alarm on the wrong queue, then the right one.
  - **In headless Chromium,** played through with the cards: three stars, no console
    errors. Screenshots checked: the Regional column, the narrowed VPC, the night with
    rain on the links, queue badges, the grey failing function, the station's gauge and
    bell, and the frames in Kaito's trace.
  - **On Windows:** covered by the Level 12 run above.
- **Vitest on Windows, on 3f15e48** (Simon, 29 November 2026): `npm test`, Vitest
  4.1.12, 32 test files, **501 of 502 passed**. The failure was real: a Level 10 test
  looped over every Cloudling, and the stranger has no second job. The offline stand-in
  had passed it (ADR 0002 addendum). Fixed in the test, and the stand-in now follows
  Vitest. On the fix, the suite was run offline with **Vitest's own matchers**
  (`VITEST_MATCHERS`, packages copied from Simon's install): 34 files, 549 passed. The
  same run on d631837 fails exactly the test `npm test` failed, so it tracks Vitest.
  Superseded by the Windows run on Level 12 above.
- **The first playtest changes** (ADR 0007, 19 November 2026), in the cloud sandbox:
  202 tests pass with `npm run offline:test` (15 new: drop zones, narration rewind,
  `says` and `removalWarnings` validation), and the type-check is clean. ESLint,
  Prettier and the project `tsc` were run against the installed packages (see below).
  In headless Chromium on the esbuild bundle: Level 1 played with every new behaviour
  (speech bubbles; a mouse click on a tray card does not place it; a drop over the mid
  band sends the gateway back to the tray with its explanation; the low band lights up
  and takes it; subnet tint and card header turn public when the route is added; the
  removal warning appears, "Keep it" keeps the load balancer, "Remove anyway" removes it
  and the narrator returns to "place the load balancer"; the CIDR card; Menu then Resume
  keeps the scene and the narrator step). Levels 2–5 replayed to three stars. A flight
  paused for five seconds in the menu carried on from where it was. Enter on a tray card
  still places the cloud. No console errors. **Not yet run on these changes:** Vitest
  and the Vite build on Windows (`npm test`, `npm run build`).
- **The real toolchain** (Windows, Node 26.13.1, npm 11.20.0, from the committed
  lockfile, 18 November 2026). Each step's output was read, not just its exit code, and
  a deliberately failing command confirmed that failures are reported:
  - `npm ci --ignore-scripts` installs cleanly, and `npx esbuild --version` then
    answers `0.28.2`: esbuild works without its install script (ADR 0006).
  - `npm test`: Vitest 4.1.12, **14 test files, 187 tests passed**.
  - `npm run build`: `tsc --noEmit` is clean, then Vite 7.3.8 writes `dist/`
    (`index.html`, one CSS file, one 169 kB JS bundle).
  - `npm run lint`: ESLint reports nothing; Prettier reports every file formatted.
  - `npm audit`: 0 vulnerabilities. `npm ls` shows vitest and `@vitest/mocker` at
    4.1.12 and no tinypool.
- **Offline runner** (the cloud build sandbox, which has no npm registry): the same 187
  tests pass with `npm run offline:test`, and the type-check with
  `tools/offline/tsconfig.json` is clean. See ADR 0002 for why it is kept.
- **In a browser (headless Chromium, 1280×720):** the Vite build above was played
  through Levels 1–5 to their objectives, three stars on each, no console errors. The
  detailed runs below were on the earlier esbuild bundle:
  - Levels 1 to 4 played from start to their objectives through the real interface
    (dragging clouds from the tray, routes and rules on config cards, targets, roles,
    flying the kites, the trace inspector), and replayed after the Level 5 changes.
    Three stars were read off the side panel for Levels 1–3.
  - Level 5, rebuilt (ADR 0012), on the esbuild bundle, 25 November 2026:
    - The unsolved run: 34 of 40 Cloudlings timed out; the worst minute had 30 of 40
      kites with no room.
    - Simon's case: a group of eight large instances with a 50% policy, never ticked as
      a target. Its card warned, the sky captioned it, the dots went only to the fixed
      instances, and the result was the same as with no group at all.
    - The guided solution through the interface: place the group, minimum 2, maximum 16,
      50%, tick it as a target, remove both fixed instances. The fleet was seen at 2, 4,
      8 and 16 and back down, with the log reading as expected minute by minute. The
      level was completed with three stars, and every narrator step advanced.
    - No console errors in any of these runs.
  - Level 8, Under Lock (ADR 0018), on the esbuild bundle, 26 November 2026, every
    step through the interface:
    - The first run: the red Cloudling reads the receipts, a breach; the bucket stays
      red with the string attached.
    - Block Public Access switched on: the string snapped before any flight (seen at
      250 and 850 ms); the public statement unticked; the Fly button pointed.
    - The KMS key dragged in; the bucket set to SSE-KMS with it: both uploads fizzled
      at the key, order lookups answered.
    - `kms:Use` on the bucket refused on the role's card, with its reason; on the key,
      accepted: every visitor answered.
    - The database replaced with an aws/rds copy: two stars and the hint; then with a
      `shop-key` copy: three stars, three matching halos.
    - The key's card refused removal while in use. No console errors.
    - Level 7's first steps replayed: switching Public subnet A to `edge-acl` snapped
      the one attacker whose path it closed.
  - Level 7, The Wrong Kite (ADR 0017), on the esbuild bundle, 26 November 2026,
    every step through the interface:
    - The first run: three breaches (both web servers marked compromised).
    - Both public subnets switched to `edge-acl` on their cards: every kite tangled at
      the edge, one label per stop.
    - Inbound 100 HTTPS added: requests in, every reply dropped, drawn on the public
      subnets' bottom edge.
    - Outbound 100 ephemeral added: visitors answered. An inbound deny at 110 left the
      step where it was; removed and re-added at 90, the range was turned away at the
      edge and the narrator moved on.
    - The WAF web ACL dragged from the tray: the placement tip stayed clear of its card,
      both rules ticked, the net caught the script and the flood. All four objectives and
      three stars; all nine narrator steps advanced.
    - Levels 2, 3, 5 and 6 opened and flown afterwards, to check the moved captions and
      the new path placement.
    - No console errors in any of these runs.
  - Level 6 after the first-play changes (ADR 0015), on the esbuild bundle, 25 November
    2026:
    - The unsolved run ended on its own after minute 10 (17.7 s), the clock showing
      minute 10. The narrator moved to step 2 with Next showing, and the weather
      station said the run stopped early.
    - Bold letters: in narration, the fleet card's subnet checkboxes ("Private subnet
      **A** (Availability Zone **a**)", spacing unchanged), the stars and the sky's
      captions.
    - Fixed with the guided minimum of 2: both objectives, two stars, and the last step
      in three lines with "Minimum instances" pulsing on the fleet card.
    - The fleet drew one cloudlet per instance: 2, then 2 grey after the strike. In
      Level 5, a fleet of 7 drew 4 and 3.
    - No console errors in any of these runs.
  - Level 6, Storm Front (ADR 0014), on the esbuild bundle, 25 November 2026:
    - The unsolved run: 8 of 8 Cloudlings timed out from minute 8. The weather station
      said no healthy targets, that the fleet had nowhere to launch replacements, and
      that the database went down with its zone. "Follow a kite with no healthy
      instance to answer it" opened a trace ending "is in Availability Zone a, which is
      down … times out".
    - The fleet spread to both subnets, nothing else: AZ b's instance was turned away by
      the database's 10.0.11.0/24 rule from the first minute ("✕ turned away here" at
      the database), and the database went down with AZ a at minute 8.
    - The guided fix through the interface: Private subnet B ticked on the fleet card,
      minimum raised to 4, Multi-AZ ticked, MySQL from `ec2-app-sg` added on
      `rds-db-sg` and the address-range rule removed. Every narrator step advanced. The
      storm played over minutes 8–11 in slow motion (the run took 44 s): lightning
      over AZ a, the database failing over with lightning between primary and standby,
      replacements launching in AZ b. Only the two failover minutes failed. Both
      objectives and all three stars, and the completion card listed the four fact
      cards.
    - Level 5 replayed to minute 10 afterwards: unchanged.
    - No console errors in any of these runs.
  - No console errors in any of the earlier runs.

## Not verified — do these first

1. **The toolchain on Windows after each milestone.** It last ran on Level 12 (5
   December 2026, above): all 769 tests, the build and lint passed. After the next
   change, on Windows, after `git pull`: `npm ci --ignore-scripts` (expect no audit
   findings), then `npm test` (68 test files and **1000 passed** today, including the 40
   cases in `tests/tooling/vitest-shim.test.ts`), `npm run build` (writes `dist/`,
   including `dist/sounds/README.md`, and should no longer warn about chunk size) and
   `npm run lint`. Read each output, not only the exit code.
2. **Level 10 replayed by a person** after the revision (ADR 0022):
   - whether the two security group stops (out from `ec2-app-sg`, then in to `efs-sg`)
     read as one connection with two ends;
   - whether the cross-zone trace and the wrap step lead to the second mount target;
   - whether the bubbles now read as their speaker's, and the words after a flight;
   - the story between steps (ADR 0023): the artists' next jobs from step 3, the copy
     of each server's disk, and traces staying readable after a change;
   - the second star's outbound rules (ADR 0024): whether the findings make narrowing
     `alb-sg` and removing `efs-sg`'s default rule clear enough;
   - the evening (ADR 0025): the stranger's breach, placing the user pool, the listener's
     Sign-in setting, the thread from the pool to the load balancer, and the artists'
     names and jobs (each name under its Cloudling, at the top of its bubble and in its
     trace's heading);
   - delivered kites coming back to hand, in Level 10 and one earlier level;
3. **Level 11 played by a person** (ADR 0027):
   - whether the upload step's three fixes (route, rule, role on both servers) are
     findable from Kaito's trace;
   - whether the fan-out comes across: S3 refusing a second notification, the topic's
     subscriptions;
   - whether losing 8 frames on the night, and their traces ("discarded after 2
     retries"), lead to the queue;
   - the night on screen: about 13 seconds of kites, then 10 of night. Too slow?
   - the third star's alarm: the card, the station's gauge and bell, and the plate;
   - the narrowed VPC and the Regional column, and the tray's compact cards;
   - the side panel keeping its stars when a level completes (Level 9 too);
   - how the mist, the wisps and the mount target markers read.
     **Level 8 played by a person** (ADR 0018): whether the eight steps leave time to
     see each result; whether the snapped string reads as "fixed"; whether the halos and
     their captions make "one key, both stores" clear; the placeholder `string-snap`
     sound. **Level 7 played by a person** (ADR 0017): whether the nine steps read clearly and
     leave time to see each result; whether the reply drop on the bottom edge is easy to
     find; whether the WAF net and the netted kites read as caught; the new `blocked-waf`
     placeholder sound. Then **Level 6 replayed** after Simon's first-play changes (ADR 0015): the
     unsolved run now ends on its own after minute 10; zone and subnet letters are bold
     everywhere; the last step hints at the third star; a fleet draws one cloudlet per
     instance. Still open from the first play: whether the storm's slow-motion minutes
     are slow enough to follow, whether the database's primary, standby and failover
     read clearly, whether the security group trap is fair, and how the new `thunder`
     and `failover` placeholder sounds land. Level 5 (ADR 0012) was played by Simon on
     25 November and works.
     **Level 12 played by a person** (ADR 0036 and its addendum):
   - whether 30 steps feel long, and whether the familiar services' requirements-only
     steps give enough to go on;
   - the edge column beside the VPC: Route 53's fog at its foot, CloudFront just above it
     in the public band, the origin link climbing to the bucket, which now spans its
     column, with CloudWatch's readout on a board beside the station (ADR 0042);
   - the anonymous Cloudling: whether each try and its lesson read clearly (403 not 404,
     the list, SSH), and her reveal at the night: hood down, green kite, her name, Akane
     (a placeholder look, `cloudling.hood-down.*`, until there is art);
   - the night on screen, about 38 seconds: too fast, too slow, and whether the slow
     moments (the reclaim, zone a, the failover) can be followed;
   - the light from dusk to night in code, until the paintings arrive;
   - the third star's explanation for all On-Demand and for all Spot;
   - whether the morning's figures match what the weather station showed;
   - the weather station's log (click the station after a flight), and the link from a
     stopped security group step to its card (ADR 0037), in Level 12 and one of Levels 5,
     6 or 11.
     **The regional colours, by Simon's eye** (ADR 0038): one level in each region, the
     menu and its tiles, the title card between levels, and the Start button. It's now ink
     over his key art, where it was blue.
   - whether each region's fill, halftone and pop sit well with his paintings once they
     arrive;
   - whether Germany's warm grey fill reads as a region of its own beside the neutral
     menu.
     **Simon's first clouds** (ADR 0045, ADR 0016 addendum): the Internet Gateway, the load
     balancer, the EC2 instances (and fleet cloudlets) and the S3 bucket (Level 11's pair
     too) in Levels 1, 4, 5, 8, 11 and 12, at full size in a real browser: how the band's blue tints them, whether they read flatter than
     the boxes around them (security-group outlines, captions), and the gold and white
     flashes cut to their shapes.
     **Level 4 rebuilt** (ADR 0040), played from the start:
   - whether twelve steps read well, and whether the two goal steps (the skyway, the
     report) give enough to go on, with their hints;
   - the sky in a flight: the dots of the uploads' road (out through the NAT Gateway and
     the Internet Gateway, then along the skyway), the coins falling at the NAT Gateway,
     and the hooded Cloudling flying beside the crowd;
   - Trusted Advisor's section and its report: the marks, the wording, and whether
     "every check green" beside the cost star is clear;
   - the report's "In this level:" notes under the low-utilization and zone-balance advice
     (ADR 0043): whether they make clear that Auto Scaling comes later and what is left to
     change, without giving the step away;
   - the instance size dropdown and dragging a server into Private subnet B;
   - dragging the NAT Gateway onto the tray and back (ADR 0044): how the lit tray, its
     "Let go here" banner and the message after feel with a real mouse; the same drag in
     Level 1 (the warning card opens) and Level 5 (a server comes back from the tray);
   - the bucket the full height of the S3 column, and CloudWatch's readout on its board
     beside the station's post (ADR 0042): whether the board reads as part of the station,
     and whether its two-row alarms read as well as the open sky's.
     **Levels 5 and 6** (ADR 0040): whether Hannah, Jonas and Lena read as the same
     people from level to level, and whether Level 6's two goal steps (spread the fleet;
     admit the app tier wherever it runs) are clear without the pulse.
     **The flight between Regions** (ADR 0039), after "Next level" on Level 3, 6 and 9
     (played once in headless Chromium after Level 3: it flies, lands and hands over to
     Level 4's title card):
   - whether 8 seconds is right, and whether the plane, the route and the captions read;
   - a click or a key skipping it, and the still map with reduced motion;
   - the placeholder `flight` sound.
4. **A person playing it again.** Simon played Levels 1–5 in a real browser on
   18–19 November; his changes are in ADR 0007. They need his eye: how dragging feels
   now, the sound levels, the subnet tints, the speech bubbles, Resume.
5. Firefox, Safari and Edge. Only Chromium was tried.
6. Window sizes other than 1280×720. The game is a desktop application for now (Simon,
   5 December 2026): tablets and the phone path are not goals yet.
7. Sound. The synthesised placeholders exist but headless testing cannot hear them.
   The new `level-dissolve` placeholder (ADR 0011) and the per-objective tick sounds
   have not been heard by anyone. Playing a recording from `public/sounds/` is written
   but untested with a real file: when Simon's dissolve recording arrives, set its
   `file`, run `npm run dev`, press "Next level" and listen; the console warns if it
   fails to load.
   Simon heard them in the first playtest: the click and card sounds were too quiet and
   the level-complete jingle too loud, now adjusted (ADR 0007). Level 5's four crowd
   cues and their blending have only been checked in code.
8. Frame rate with a crowd of 40 on a modest laptop or tablet. Chromium on the build
   machine was smooth; nothing was measured.
9. The AWS documentation links cited in the test files. Five behaviours were re-checked
   against the current AWS docs during the build (ALB health checks and fail-open, S3
   Block Public Access, network ACLs and ephemeral ports, IAM policy evaluation, route
   priority and gateway endpoints), and for Level 5: target tracking scaling, Auto
   Scaling capacity limits (desired between minimum and maximum), and ALB HTTP 504
   when a busy target does not answer in time. The other links were not each opened:
   click through them once. The fact cards' links to the AWS docs (83 with ADR 0039, 99
   on 9 December 2026, 91 different pages) were chosen from those citations and from
   searches, and none could be opened from the sandbox: run `npm run check:links` where
   there is network, and replace any page that fails or redirects to a landing page.
10. **Overlapping rules, as a player sees them** (ADR 0041, 8 December 2026). Checked in
    tests, and Level 9 played through in headless Chromium with the broad rule at 129
    (three stars, the note in the star panel and on the results card):
    - Level 9 with the inbound "ephemeral from anywhere" numbered 129: three stars, and
      under "Tidy-up (no star lost)" a note that rule 200 is never reached;
    - Level 7 with an extra "ephemeral from anywhere" at any number: the star is lost
      with a finding asking for the VPC's range, and kept once it names 10.0.0.0/16;
    - whether the finding texts, which now quote the rule, read well in the star panel
      and on the results card, and whether the dashed tidy-up list reads as costing
      nothing.
11. **Level 6 with Felix** (ADR 0046, 10 December 2026). Checked in tests, and in
    headless Chromium: the first flight's narration and Felix's trace header, and his
    bubble after the first flight and in the finished sky. Still to see in a real
    browser:
    - his trace at each fix: a fleet instance in AZ a that is down; then rds-db-sg's
      address range; then the database down without Multi-AZ; then answered in AZ b;
    - his bubble before a flight, after each flight, and back to his first words after
      a change to the sky;
    - "· minute 10" in his trace's small print, and minutes 2, 4 and 6 in Lena's,
      Hannah's and Jonas's, beside the weather station's minutes;
    - whether the narrator's pointers to him (steps 1, 2, 6 and 7, and both hints) read
      well.
12. **Professor Oktas** (ADR 0047, 10 December 2026). Checked in tests, and in headless
    Chromium on Level 1's third step: his picture in the window, the "?", hovering, the
    bubble and its tail, closing by a click on it or on him, Escape and Enter. Still to
    see on Simon's screen, in Segoe UI rather than the test machine's font:
    - his picture at 68 × 54 beside the words, and the placeholder circle never showing
      once the picture has loaded;
    - his bubble in a level where he tells (1–3), points (4–9) and asks (10–12): Level
      12's front door and fleet are the steps of several parts he was asked for;
    - the bubble keeping up while it is open (build a part and it joins his list), and
      closing when the step moves on;
    - whether his lines read well, and whether the pointers say less than the hints.
13. **Level 1's instances let in the load balancer alone** (ADR 0048, 10 December 2026).
    Checked in tests, and in headless Chromium: step 2's new words fit the window,
    EC2 instance A's card reads
    `HTTP 80 from security group "alb-sg" (worn by nothing yet)` before the load
    balancer and `(worn by Application Load Balancer)` after, and taking the load
    balancer out says alb-sg stays. Still to see on Simon's screen: step 2, the card,
    and that message.
14. **The weather station's picture** (ADR 0049, 10 December 2026). Checked in tests,
    and in headless Chromium in Levels 4, 5, 6, 11 and 12: the dial's bands, tick and
    hand on the painted face, at rest and in an alarm, the bell and "ding!", the wind
    round the cups, Level 11's queue on the dial, the readout clear of the anemometer,
    and the station's log opening from a click. Still to see on Simon's screen:
    - whether the dial, about half the placeholder's size, reads well enough during a
      flight;
    - the bell swinging (the headless checks ran with reduced motion), and the wind;
    - Level 11's dial in place of the bar beside the post.
15. **The first service clouds** (ADR 0050, 10 December 2026): the NAT Gateway, IAM
    role, RDS database, WAF net, KMS key and Cognito user pool, and the Auto Scaling
    group's tray picture. Checked in tests, and in headless Chromium in Levels 3, 4 and
    6 to 12: in the sky at rest and in every look (sunlight, burst, compromised,
    failing), in the tray, and dragged. Still to see on Simon's screen:
    - whether the hard hat, the key and the Cognito figure read at the game's size;
    - the brass key, bronze-olive under the high band's blue;
    - the tray, where flat clouds (the load balancer, the database) are now thin strips.
16. **The second service clouds** (ADR 0051, 10 December 2026): Session Manager, the
    EFS mist and its filing cabinets, the EBS wisp, and the SNS and SQS rain clouds.
    Checked in tests, and in headless Chromium in Levels 9, 10 and 11, in the tray and
    dragged. Still to see on Simon's screen:
    - the cabinets in Level 10's mist (four) and Level 11's (two), between its labels;
    - the EBS wisp, now 40 × 26, at its instance's lower right, and its disc;
    - whether the SNS topics and SQS queues read as different kinds of rain cloud.
17. **The KMS key's brass** (ADR 0052, 14 December 2026): cut out as an emblem and drawn
    over its veil untinted, in Levels 8 and 9. Checked in tests, and in headless Chromium
    in every look: brass at rest, red when compromised, grey when failing. Still to see
    on Simon's screen.
18. **The last service clouds and the first two landscapes** (ADR 0053, 15 December
    2026): Lambda (its yellow bolt an emblem), DynamoDB, the CloudWatch alarm plate (in
    its own colours), Route 53's phone booth and CloudFront's lanterns (an emblem); and
    N. Virginia's and Frankfurt's skylines and ground, with the game's sky for those
    Regions in the paintings' colours. Checked in headless Chromium in Levels 1, 3, 4, 6,
    11 and 12, the game screen included. Still to see on Simon's screen:
    - the seam, if any, where each painted sky fades into the game's;
    - the alarm plate's two lines of writing, close to its rim;
    - the phone booth and the lanterns at the game's size.
19. **Kites fly as far as their connections, on Level 1** (ADR 0054, 16 December 2026).
    Checked in tests, and in headless Chromium: a film of the reference run, drawn by the
    game's own renderer frame by frame; stills of four mistakes (no inbound rule, an HTTP
    listener, no targets, SSH 22 opened); and the level played to three stars in the
    game, the green kites still up behind the results card. Still to do:
    - Simon plays it in a browser, at the game's real speed;
    - listen to the sounds' new moments: "rain" as the answer falls, "delivered" and the
      cheer as the shower starts;
    - judge the run's length: 10.4 seconds, not 8.1, then the results;
    - the other levels play it too since 23 December (ADR 0061; item 26).
20. **Lambda for titles, with Press Start 2P for the game's name** (ADR 0055 and its
    addendum, 17 December 2026). Checked in tests, and in headless Chromium on the menu,
    the game's title bar and panels, a card, the results, the level intro and the flight
    between Regions. Still to see on Simon's screen: the titles' new sizes (a quarter
    larger than Press Start 2P's; the level's name 26 px), and how Windows draws them.
21. **Watercolour landscapes, São Paulo, and the start screen** (ADR 0056, 17 December
    2026). Checked in tests, and in headless Chromium on the start screen and in Levels 1,
    3, 4, 6, 7, 8 and 9. Still to see on Simon's screen: the bluer skies for N. Virginia
    and São Paulo, the taller skylines behind the VPC's lowest band, and São Paulo's
    flame trees, which the side panels cover.
22. **The Cloudlings of Levels 1–9** (ADR 0057, 22 December 2026). Checked in tests, and
    in headless Chromium in Levels 1, 4, 5, 7, 8 and 9: every character standing, Level
    5's crowd at its peak, and cheers and droops in flight (and, in a scratch build with
    the moods cycling, every character in every mood). Still to see on Simon's screen:
    whether 58 pixels is tall enough for his figures (their faces are small, and the kites
    large beside them), how the hands hold the strings, the bounce, Gabriel kneeling and
    lying down, and Level 5's crowd of two faces.
23. **Taller Cloudlings, their shadows, and Akane** (ADR 0058, 23 December 2026). Checked
    in tests, and in headless Chromium in Levels 1, 4, 5, 7, 9, 10 and 12 (Level 12 at
    16:00, and in scratch builds at 17:40 and 19:00: the shadows fade and are gone), and
    with speech bubbles in Levels 4 and 7. Still to see on Simon's screen: 72 pixels, each
    Region's shadow (Frankfurt's is faint on purpose), the kites at the taller
    Cloudlings' shoulders, the closer crowds, and Akane's lines in Level 12.
24. **Faces in the speech bubbles** (ADR 0059, 23 December 2026). Checked in tests, and in
    headless Chromium: the bubbles in Levels 1, 4, 7, 9 and 10 (Tokyo's, without a face);
    the faces for a stopped kite, a breach and the level's end in a scratch build that
    forces them; and the bubble's life in Level 4 (five seconds, dissolving, closed by
    clicking the ground, the same Cloudling, or the Fly button, and handed to another
    Cloudling). Still to see on Simon's screen: the bubble's size and place, the faces
    after real flights and at a real level end, and the 94 new lines: 54 for the end of
    each level and 40 for after a flight.
25. **Tokyo's Cloudlings and landscapes, and the book fair's crowd** (ADR 0060, 23
    December 2026). Checked in tests, and in headless Chromium: Levels 10–12 standing;
    Level 5's crowd at its peak, with the eight book-fair faces; the bubbles' faces in
    Levels 10, 11 and 12; and in scratch builds, Levels 10 and 12 with every Cloudling
    cheering and drooping (Akane hooded, and with her hood down; the hooded stranger
    snickering and stamping), Tokyo's crowd lent to Level 5, and Level 12 at 17:00, 18:30,
    19:10 and 20:30. Still to see on Simon's screen: the night fading in during a real
    flight (from 18:00 to 19:45 on the night's clock; the two paintings'
    leaves and lamps are not all in the same places; it is no longer warped, item 27), the moon's new
    place below the top bar, Akane's hood coming down at the night, the standing cheers,
    and the eight faces in the book fair's crowds.
26. **Every kite as far as its connection, and a proper reset** (ADR 0061, 23 December
    2026). Checked in tests over every flight in every sky of every level, and in headless
    Chromium: Levels 3, 7, 8, 9 (bastion host and Session Manager), 10, 11 and 12 (preview
    and bookings) in flight, and Reset level in 4, 7 and 8 after a flight, with a log open.
    Still to see on Simon's screen: the flights at full speed (about two seconds longer),
    the rain on an attacker who gets in, the operator's kite up at Session Manager, green
    kites staying at the load balancer while Level 11's night plays, and the sound of it.
27. **Demeanours by the last flight, the crowds' showers, and the city in front of the
    clouds** (ADR 0062, 23 December 2026). Checked in tests, and in headless Chromium: Level
    10 flown, changed and flown again; Level 7's attackers staying in after the way in is
    closed, then their strings snapping as the next flight begins; the crowds of Levels 4, 5,
    6 and 12's night, wet and dry, through the Spot reclaim and the zone's failure; the city
    over the clouds in all four Regions, and from dusk to night in Tokyo, whose night
    painting is as Simon painted it, no longer warped; and Reset level in 5, 7 and 10
    after a flight. Level 12's busiest minutes draw at 48 to 60 frames a second there with no
    graphics card. Still to see on Simon's screen: whether a crowd's showers are too much or
    too little, the hops after the rain, the 1.5 seconds before a flight in which a string
    snaps, how faintly the internet gateway shows through the city, and the softer buckets of
    Levels 3, 8, 11 and 12.
28. **Bookings that need the booking app, and Professor Oktas speaking up** (ADR 0063, 24
    December 2026). Checked in tests, and in headless Chromium on Level 12: `seats` pointed at
    the preview, three flights, his bubble on the third and the fourth, closed by a click, by
    Escape and by flying, Aoi's bubble and trace, and the step passed once the record was put
    right. Still to see on Simon's screen: whether three flights is the right number, whether
    he is a help or a nag from the fourth on, and how his advice reads in the other levels.
29. **Speech bubbles clear of the logs** (ADR 0064, 24 December 2026). Checked in tests for
    every Cloudling, and in headless Chromium for everyone from 626 pixels across in all
    twelve levels. Still to see on Simon's screen: whether the curved pointers read at a
    glance, and whether the shorter logs of the Cloudlings on the right scroll comfortably.
30. **Everyone facing the middle** (ADR 0065, 24 December 2026). Checked in tests for every
    level, and in headless Chromium in Levels 1, 4, 5, 7, 8, 9, 10 and 12. Still to see on
    Simon's screen: how the attackers look, facing the visitors, and whether the face at the
    right end of a bubble reads well for a Cloudling on the right.
31. **A crowd of different people** (ADR 0066, 24 December 2026). Every dyed picture was looked
    at, and Levels 5, 6 and 12 flown in headless Chromium. Still to see on Simon's screen:
    whether he likes the colours, and how long 171 more small pictures take to load.
32. **Everyone's own kite, the bucket behind glass, and the painted map** (ADRs 0067 and 0068, 24
    December 2026). Checked in tests, and in headless Chromium: Levels 3 to 12 flown, Block
    Public Access switched on, off and reset on Level 8, the flights of 6 to 7 and 9 to 10, and
    Professor Oktas's poses. Still to see on Simon's screen: whether the ripples in the glass
    are noticed, whether the ribbon round a subnet now reads as a ribbon, the lightning's flash
    at full speed, the sizes of the crowd's kites, and the map (Simon's less saturated version)
    after Frankfurt's pale sky.
33. **The eleven recorded sounds** (ADR 0069, 28 December 2026). Their pitches, lengths and loudness
    are measured, and Chromium was seen to play them at the right moments. Nobody has listened to
    them yet: whether they are pleasant, and still are at the fiftieth hearing, is for Simon.
34. **Professor Oktas after the end of a level** (ADR 0070, 29 December 2026). Checked in tests for
    every level, and in headless Chromium: Levels 2, 3, 4, 6 and 12 played to the end, and on from
    there. Still to see on Simon's screen: whether the "See results" button is noticed without the
    dimmed screen, whether his hints say too much or too little, and how the ending feels in the
    levels where all three stars come at once.
35. **Honest endings, Level 10's new lesson and clearer captions** (ADR 0071, 29 December 2026).
    Checked in tests for every level. In headless Chromium: Level 10 played from its opening sky,
    through the lock-out, to three stars; Level 5 with a failed flight and a good one; Levels 7 and
    8 with a wrong setting; Levels 9, 11 and 12 flown with the finished sky. Still to see on Simon's
    screen: whether Level 10's lock-out can be worked out from the log alone, and whether the
    pale captions suit his Tokyo night painting.
36. **The attackers' stamp every 2.6 seconds** (ADR 0062's addendum, 29 December 2026). Simon has seen
    the first three stamps and likes them. Still to see: whether the one after them, for as long as he
    stands there, is angry or merely restless.
37. **The tour of the screen** (ADR 0072, 29 December 2026). Played in headless Chromium from the first
    word to three stars, by mouse and by keyboard, and by Simon on 30 December, who wants no changes.
    Still to see: how a person new to the game gets on with it, which is the test that matters.
38. **The cards and the deck** (ADR 0074, 30 December 2026). Checked in headless Chromium at 1280 by 720:
    a new card, its turn, the trail from the VPC card to Direct Connect, both cards in the logs, the
    results of Level 12, the deck empty and part full, reduced motion, and a card opened during the tour.
    Not seen: another browser, a real scroll bar, a touch screen, or how the turn feels at full speed.
    `npm run build` hasn't been run with `public/cards/` (6 MB, loaded a picture at a time). The later
    ten were seen in Levels 2, 3 and 4, played to the end; those in Levels 5 to 10 only by the tests.
39. **The new pace** (ADR 0075, 31 December 2026). Level 4 was played in headless Chromium from step 1 to its
    fanfare, and timed. In the other levels the two-second verdict is checked by the tests only, and how it
    feels is for Simon to say. Not heard: whether a tick every half second runs into the next.
40. **The welcomes** (ADR 0076, 31 December 2026). Every stop of all three seen in headless Chromium, with the
    mouse and with Enter, skipped, not shown twice, and after the flight from Level 3 to Level 4. Not seen: the
    ones after the flights from Levels 6 and 9, which go the same way.
41. **The opening** (ADR 0077, 31 December 2026). Played in headless Chromium from Start to Level 1.
    In Simon's paintings of the office he turns in his chair without the room moving, and the close-up at his desk takes
    over from the wide shot without a jump. The clock's hands sit on its face. Not seen: another browser, or how long it takes to come up on a slow connection.

## Known issues

- **ESLint 9 is past end of life** (6 August 2026). Upgrading to ESLint 10 and
  `@eslint/js` 10 is a separate major change; not needed for any advisory.
- **Label overlaps** in the low band: the load balancer's caption runs into the
  "public: routes to the Internet Gateway" notes and sits close to the gateway cloud.
  In Level 12's rush the crowd stands over "Ground – the internet", at the left margin
  since 8 December.
- New security group rules default to HTTPS 443 in the port dropdown; Level 2 needs
  HTTP 80, which is easy to miss. The narrator names the port, and the step does not
  advance until the right rule exists.
- Level 5: while the two fixed EC2 instances are still in the sky, the fleet sits
  between them and its instances are drawn small; removing the fixed instances (as the
  narrator asks) gives it both subnets. During a crowd run the kites cover the Internet
  Gateway's label.
- Level 5: clicking one of the four named Cloudlings after a crowd run opens _its own_
  journey, flown at a quiet moment, so it is always delivered when the network is
  right. The crowd's journeys (timed out, or got through at the busiest tick) are
  opened from the weather station's "Follow a kite…" links. The same holds in Level 6:
  a named Cloudling's own journey is flown before the storm.
- A standalone EC2 instance (Levels 2–5) is drawn as a patch of four cloudlets, while
  each instance in a fleet is one cloudlet (ADR 0015). Simon, 25 November 2026: the
  patch stays, since it reads as one cloud. When the final art arrives, one EC2
  instance is one EC2 graphic, and a fleet is made of the smaller cluster graphic, one
  per instance (4 = 4, 8 = 8).
- Level 6: the load balancer is one cloud across both zones, so in the storm only its
  left half is greyed; its node in AZ a is out of service, which the CloudWatch log and
  the trace say in words.
- **The skyline hides Level 11's Internet Gateway in places** (29 December 2026). Simon is
  thinking about it; nothing to do until he has.
- Small wording faults seen while playing (29 December 2026), not fixed: "2 healthy target(s)";
  "dead-letter-alarm watches nothing, not thumbnail-dlq"; a Cloudling whose bubble says "Click me"
  when they have been clicked. Level 10's evening still has a daytime sky.

- Level 9: the private route table is unlocked and starts with an S3 gateway endpoint
  route, which the player can remove but not add back (the level offers no gateway
  endpoints), short of Undo or Reset level. The trace then suggests a NAT gateway, which
  does fix S3 too.

## Not started (from the brief)

- Engine: instance failure outside an AZ failure, RDS read replicas, CloudWatch alarms
  on metrics other than CPU and queue depth, DynamoDB gateway endpoint flows, and the
  cost penalty for idle oversized instances.
- Demo Mode, Field Guide, About screen, link preview tags, regional scenes beyond N.
  Virginia, costumes. The phone path waits: the game is a desktop application for now
  (Simon, 5 December 2026).
- `docs/ASSET_LIST.md`, `CREDITS.md`, font choice ADR (the game currently uses system
  font stacks; no font files are bundled).
- A smoke test that the production build renders the start screen.
- Weight budget check. On 5 December 2026 the bundle was one chunk of the game's own code
  and data, no libraries: 597 kB minified, 162 kB gzipped, a third of it the level files.
  Vite's chunk size warning is set at 700 kB (`vite.config.ts`) so it still flags a jump.
  The first fix, if size ever matters: load each level file with `import()` when it
  opens, keeping a small index for the level select. Measure the whole page once the
  paintings are in (the start screen's alone is 592 kB).

## Handover: what to build next

Work in this order. Each item is complete only when its tests pass under `npm test`,
or offline under `npm run offline:test` with `VITEST_MATCHERS` set to a `node_modules`
folder holding `chai` and `@vitest/expect` (Vitest's own matchers; ADR 0002 addendum),
and the level has been played through in a browser. The stand-in alone has let a
failure through before.

**Done 30 December 2026: Cloudspotter cards to collect (ADR 0074).** Two-sided playing cards that turn
over, a picture on every one, and a deck on the menu, closed from the start. Seventy-two cards, eighteen
of them hidden: behind other cards, in logs, in third hints, in the results and in what Professor Oktas says
to a player who keeps building. The results say how many a level still hides.

**Done 30 and 31 December 2026: twenty-four card paintings by Simon,** in `public/cards/`: every hidden card but "HTTP
status codes", and five others.

**To do: the card book, and the reward for finding every card (Simon, 30 December 2026).** A field guide with nine
slots to a page, eight pages for 72 cards, each slot filled as its card is found; and an animated sequence with
Professor Oktas for the last one. Noted, not to be started yet: `docs/LEVEL_PLANS.md`, "The card book and the
reward". The deck grows nine cards at a time.

**To do: the ending, after Level 12 (Simon, 1 January 2027).** Back in the office, with Professor Oktas in souvenirs of the
trip: an engineer can deploy to the whole world from a laptop, without the jet. Noted, not to be started yet:
`docs/LEVEL_PLANS.md`, "The ending, after Level 12". Two facts to settle first: China needs an account of its own, and
how the UAE Region stands.

**Playtest, Levels 1 to 3 (Simon, 30 December 2026).** "Scrolling, card behaviour all superb." "I'm very happy with
region 1." He finished Level 3 and still had to hunt for its hidden card, "which is perfect level design".

**Done 31 December 2026: Level 4's playtest (ADR 0075).** Flights land as the rain ends, the verdict comes two
seconds later in every level, Visitor A and Visitor B are there from the start, and Visitor B's thumb shows.

**To do: repaint some of the ordinary cards (Simon, 30 December 2026).** "Yes we will change some I think." Next to
his 22 paintings, the pictures put together from game art look plain. Which ones is for him to choose, and he
may have a scene in mind; prompts to be written then. Suggested to him, because their ideas are abstract:

- `concept-retries-and-queues`, Retries, and why a queue keeps what a retry loses
- `concept-public-subnet`, What makes a subnet public?
- `concept-spot`, Paying for EC2
- `concept-moving-to-shared-storage`, Moving files to shared storage
- `concept-status-codes`, HTTP status codes, the only hidden card without a painting of its own

**To check: a new name in the AWS docs (seen 30 December 2026).** They now say "Lambda Event Functions, formerly
called Lambda functions". The game says "Lambda function" throughout. Look at the exam guide before changing any.

**To settle before launch: saved progress (Simon asked, 30 December 2026).** Progress is in the browser's
`localStorage`, not in cookies, and nothing is sent anywhere. So it belongs to one browser on one address:

- Settle the address before giving it out. Progress made at one address isn't seen at another, `www.` or not.
- Safari clears a site's storage after seven days of use without a visit to that site.
- Suggested to him: a progress code to copy and paste into another browser, which needs no server. Accounts
  only if players ask for them.
- The privacy page should say what is stored and why: the ICO's guidance covers local storage as well as cookies.

**Done 29 December 2026: what playing Levels 5 to 11 to the end turned up (ADR 0071).** Professor
Oktas closes a level only after a flight that completed it. Level 10 has a new last lesson: the
load balancer needs its own way out to Cognito over HTTPS 443. Level 5's streaks and dots are gone,
and captions no longer cover one another.

**Done 29 December 2026: Professor Oktas first, then the results (ADR 0070).** The results open from
his "See results" button, and he has something to say about every flight after that: where the next
star is to be found, "Outstanding work!" and what the star means, or what went missing. Each level
file has a `hint` and an `earned` line for its third star, which are the place to say more in the
later levels.

**Done 29 December 2026: what a break-in leaves behind (ADR 0073).** Level 7 now says what the shop does
about the stolen password that worked and the script that was saved, to a player on whose sky they did.
Attackers who were turned away stamp again every 2.6 seconds, and the numbered marks of a journey stand
where its log says.

**Done 29 December 2026: Professor Oktas shows you round (ADR 0072).** Level 1 is the training level:
a dark screen, him large in the middle going through each part of it, then above the player's first
seven steps, then gone at the load balancer. Its steps aren't counted. "What is this?" cards are
called Cloudspotter cards.

**Done 31 December 2026: Professor Oktas welcomes the player to each new Region (ADR 0076).** Large, in the high
band of a dark screen, before the first step of Levels 4, 7 and 10: the Region, what its three levels teach, what
is new on the screen, more Cloudspotter cards, and what is going on. Once in each Region.

**Built 31 December 2026: the opening (ADR 0077).** Professor Oktas in his office, then at the airfield, then the
flight to Level 1, at every Start. It takes the place of the one screen after Start that Simon wanted on 25 December.
All of its art is Simon's. A pose is what is different between two paintings of a set, cut out with soft edges, in its
place's box (`POSE_BOXES`). A knotted cord on the coat stand in `office£` was painted out, the moustache in
`oktas-office-3£`, and the clock's hands in `oktas-rack-1£`. The start screen is the last picture in the older, rounder
style.

**To do: our levels against the exam guide (offered to Simon, 31 December 2026).** The CLF-C02 guide's four domains
are cloud concepts, security, technology, and billing and support. The twelve levels haven't been compared with it
line by line. Billing and support is likely to be the thinnest. For when he asks for it.

**Done 29 December 2026: the attackers' fourth pose (ADR 0062's addendum).** Simon's four new sheets. A
stopped attacker stamps three times and is left standing on both feet, still furious.

**Done 28 December 2026: the first eleven recorded sounds (ADR 0069).** Chimes, bells, glass,
clarinet and brass, played on CC0 recordings. Putting a cloud in and taking it out sound different,
a setting clicks unless it is what the step asked for, and three stars have their own fanfare.

**Hosting (Simon, 28 December 2026):** Cloudflare, to keep running costs minimal, on a domain he
will buy; not S3 and CloudFront, unless he is persuaded back.

**Done 24 December 2026: the bucket behind glass (ADR 0068).** Simon's idea. A bell jar stands
over a bucket while Block Public Access is on, and the S3 gateway endpoint is a glass pipe into
its side. Strangers stop at the glass; signed requests ripple through it.

**Done 24 December 2026: everyone's own kite, and the rest of the painted art (ADR 0067).** Fourteen
kites, the Region's among them; three birds of prey for the attackers alone; the lightning, smoke,
mist and ribbon; the world map and the plane; two more poses for Professor Oktas.

**Done 24 December 2026: São Paulo's own hackers (ADR 0060's addendum).** Simon's two sheets, in
Levels 7, 8 and 9, so no two attackers on Level 7 are the same person.

**Done 24 December 2026: a crowd of different people (ADR 0066).** Simon's idea: one garment of
each anonymous Cloudling in several colours, so that the 14 painted are 71, and nobody is in a
crowd twice. More faces are welcome, and can be dyed the same.

**Done 24 December 2026: everyone faces the middle (ADR 0065).** Simon's idea: whoever stands
right of the middle of the ground is turned round, in every pose, so most of the attackers now
face the visitors. The visitor reading Frankfurt Today is always on the left.

**Done 24 December 2026: speech bubbles clear of the logs (ADR 0064).** Simon's note of the
night before: bubbles on the right of the ground were hidden behind the logs. A bubble a log
would cover stands beside it, with a pointer that curves under the log to its speaker, and a
log over its own speaker stops above the speaker's head.

**Done 23 December 2026: faces in the speech bubbles (ADR 0059).** Simon's note of the
night before, and that evening: "If a player clicks a cloudling the bubble and headshot
appears at any time and closes with another click. If the player clicks nothing it
dissolves after 5 seconds."

- A portrait for every pose of every sheet, head and shoulders, 100 pixels tall, in a
  bigger bubble beside the name and words.
- Happy by default; disappointed or angry when the Cloudling's kite did not get through;
  celebrating once the level is done and the player keeps building. The hooded Cloudling
  glares, snickers, or is furious.
- Words for every Cloudling after a flight and at the level's end (Lena, Level 4: "Ja!
  Mein Katalog ist hochgeladen: my catalogue has uploaded!").
- A click on the Cloudling opens it at any time; another click closes it; untouched, it
  dissolves after five seconds.

**Done 6 December 2026 (ADR 0037):** the three items agreed with Simon that morning.

1. Level 12's fleet group is `bookings-fleet-sg`, matching its card.
2. A stopped security group step names the card its group is on, in every level ("Security
   group "bookings-fleet-sg" is on bookings-fleet's card."), with a link that opens the
   card at the group, its heading pulsing and the refusing direction's port focused.
3. Clicking the weather station opens CloudWatch's log, a card-style dialog with every
   event of the last flight. Quiet minutes are left out, and runs of identical minutes
   are folded. It works in Levels 5, 6, 11 and 12. Three untrue lines found on the way
   are corrected (ADR 0037, decision 5).

**Done 6 December 2026: regional colour schemes (ADR 0038).** Simon's manga-style hue
system: warm paper and charcoal-brown ink everywhere, and in each region its own header
fill, halftone and badge pop. The main menu is neutral and each level tile wears its
region. The colours that mean something, the sky and the icons are unchanged.

- One change to his palette: Germany's pop is lightened to `#BD969F`, so that ink on it
  reaches 4.5:1.
- The focus ring and the narrator's outline are a darker orange (`#96490D`), so that they
  show 3:1 against every fill.
- Contrast is tested in every theme (`tests/ui/regionTheme.test.ts`).

**Next: Simon plays all twelve levels and takes notes** (6 December 2026), thinking of
the game as one piece and of how much guidance each level needs. He distinguishes
narration (steps that teach a service and what's happening) from instructions ("on the
private EC2 security group, allow port 80 from alb-sg"). Instructions are fine early but
should fade by about Level 10. The hints must always lead a player to the answer: he'd
rather every player eventually earns all three stars on every level.

**Then: rebuild the Frankfurt chapter** (LEVEL_PLANS, "Frankfurt rebuilt", agreed 6
December):

- Level 4 is redesigned around CloudWatch, the skyway and a Trusted Advisor report, with
  two tries for the red Cloudling;
- a German cast and identity for Levels 4–6;
- Levels 5 and 6 fade the instructions Level 4 now teaches.

Open decisions 4–6 there were settled on 7 December. Level 4's wrong opening ("From here
on you get a goal and hints, not steps") and its inaccurate "crosses the ground" are
already fixed in the current level.

**Noted with Simon on 7 December, to implement next.** All five are done: items 1–4 in
ADR 0039, item 5 in ADR 0040 (7 December 2026).

1. **The title is simply _Cloudlings_.** Remove "Cloud Atlas" from:
   - the main menu's heading and the start screen's logo (`screens.ts`, twice);
   - the small-screen notice (`main.ts`);
   - the page title and its social cards (`index.html`).

   The README and the docs' headings follow. The repository's name is a separate question.

2. **Cloud Atlas and the AWS docs:**
   - the About screen points to Cloud Atlas, Simon's illustrated guide, with links;
   - links to the official AWS docs appear throughout the game. The 47 fact cards' "Read
     more in Cloud Atlas, p. TODO(Simon)" lines become those links. The engine tests
     already cite an AWS doc for each behaviour, so most links exist.
3. **The segue between Regions** (LEVEL_PLANS, open decision 4). Between Levels 3 and 4, 6
   and 7, and 9 and 10: an animation of about 8 seconds of a Cloudling engineer and the
   professor flying to the next Region, or a title card if that's clumsy or heavy. To
   weigh when building:
   - drawn in the canvas (a world map, a plane, a dotted route) it costs a few hundred kB;
     a video costs megabytes;
   - a click or key skips it;
   - with reduced motion it's the title card.
4. **Names for São Paulo's Cloudlings** (Levels 7–9), and possibly N. Virginia's.
5. **The Frankfurt rebuild** as planned, after Simon's play-through notes.

**Kites as far as their connections (ADR 0054, and in every level since ADR 0061, 23
December 2026).** Green kites hold on at the load balancer or CloudFront, the operator's at
the bastion host or Session Manager; droplets do the rest; an attacker who gets in goes all
the way in, and the rain falls on everyone. The crowds of Levels 4, 5, 6 and 12 have had the
same showers since ADR 0062, the same day.

**Sound and music, agreed 16 December 2026 (not started).** Simon: "Wind chimes when
you add a component to the sky. a warm woodwind sound when you configure one of the
components successfully, and something brassy for a success, like a trumpet or a horn."
The plan he liked:

- one family of instruments for each kind of event: chimes when a cloud is placed,
  woodwind when a setting is right, brass for a success;
- a red kite stopped is a success, and sounds like one;
- thunder or a gong when a zone fails;
- a bed of wind under each level, and the weather station's bell;
- repeated sounds played more quietly, so a crowd does not become noise;
- separate volumes for music and effects;
- real recorded instruments, each file's licence tracked;
- "rather than keys for each region I might have some signature instruments which only
  appear in certain regions. We can develop those ideas later."

To do, for the kites' connections (Simon, 16 December 2026; ADRs 0054 and 0061):

- rainfall: faint and distant while an answer falls through the Internet Gateway to the
  horizon, then loud when it arrives on the Cloudlings as their shower;
- a whoosh for kites in flight;
- light droplets for traffic moving between the VPC's clouds.

**The sounds to make, counted 25 December 2026 (eleven made on the 28th, ADR 0069).** Simon: "The start screen and menu
can have the same music. Each region gets its own music. Every cloud event gets a noise, including
moving a component like an internet gateway into the vpc. removing gets a different sound.
notifications and kites have sounds. Multiple kites should have its own flurry sound. Changing a
config in the menu gets a simple click. Lightning gets a crack of thunder. Rain fall. Level
complete. All objectives gets a more triumphant sound. Then things like aircraft engine when in
flight." That makes 41 files: 5 of music and 36 effects.

- **Music (5):** `music-title` (start screen and menu), `music-virginia`, `music-frankfurt`,
  `music-sao-paulo`, `music-tokyo`. Looped; `src/game/sound.ts` has the volume and mute but does
  not play music yet.
- **Effects he has named (13):** `placed`, `removed`, `click`, `change-applied`, `hint`,
  `whoosh`, `flurry`, `forwarded` (the droplets), `rain`, `thunder`, `level-complete`,
  `three-stars`, `flight`.
- **The rest (23):** the other sounds in `assets/sounds.json`, each with a synthesised stand-in,
  and `jar`, for the bell jar.
- **Made (11):** `placed`, `removed`, `change-applied`, `hint`, `objective-ticked`, `connected`,
  `alarm-bell`, `jar`, `hostile-foiled`, `level-complete`, `three-stars`, on CC0 recordings
  (`public/sounds/README.md`). That leaves 25, seven of them named by Simon: `click`, `whoosh`,
  `flurry`, `forwarded`, `rain`, `thunder` and `flight`. `whoosh` and `flurry` are still new ids.
- **For the rest:** Freesound's CC0 sounds, and Kenney's for the clicks; Suno for the music, on a
  paid plan. The repository stays public for now, so whether the music goes in it is to be settled.
- A setting changed is a `click`; the woodwind of 16 December (`change-applied`) is for the change
  that completes what the step asks.
- Meeting every objective is what completes a level, so the more triumphant sound is for all three
  stars.
- One recording of rain does for both: the distant one is the same, quieter and muffled in code.

**Cloudling art, agreed 18 December 2026; Levels 1–9 painted 22 December (ADRs 0057,
0058).**
Simon is painting the Cloudlings as individuals: "cheerful anime characters with regular
proportions", like the start screen and Professor Oktas. They are regional: N.
Virginia's a mix of white and African American; Frankfurt's white northern European;
São Paulo's Brazilian, tan and dark tan; Tokyo's Japanese. The crowds in Levels 4–6 and
12 are anonymous Cloudlings of their Region.

- **In the game:** everyone on the ground in every level. From his sheets of 22
  December: the hooded Cloudling, N. Virginia's three, Lena, Felix, Hannah, Jonas, the two
  visitors to the book fair, and São Paulo's Beatriz, Larissa, Camila, Rafael, Gabriel
  and Thiago. From those of 23 December (ADR 0060): Tokyo's Aoi, Haruto, Mei, Ren, Sora
  and Kaito; Akane, hooded until the night, then with her hood down; Tokyo's hooded
  stranger (Level 10's, and Level 12's script-hider); six more visitors for the book
  fair's crowds in Levels 4–6; and six faces for Level 12's crowd. Each has a `look` in
  its levels (Akane's changes at the night); the hooded Cloudling is the red kites' side
  and Thiago the operator's. They stand 72 pixels tall (Simon, 23 December), the crowds
  58 to 80, and every Cloudling casts a shadow: dark in São Paulo, very light in
  Frankfurt, between the two elsewhere, gone at dusk and night. Only those who fly kites
  have faces: a crowd says nothing.
- **How a sheet is made and cut:** one character per sheet, `cloudling-<name>.png` in
  `verify-logs`, on a transparent background, three poses side by side, not touching
  (holding the kite, cheering, drooping; for a hooded Cloudling, holding, snickering and
  stamping). Each pose is cut out as its own picture, all scaled alike
  (`public/art/README.md`, "The Cloudlings").
- **Animation:** a cheer painted in mid-air is bounced in code. Simon: "Jonas doesn't
  jump in the air, and neither does the male anonymous visitor. They just gesture
  success with arms up"; and Gabriel "is kneeling in celebration and laying down in
  disappointed pose". Theirs are not bounced. Nor, from 23 December's sheets ("A couple
  are standing instead of jumping in celebration"), are Akane's, Kaito's, Sora's, both
  grandmothers', the book fair's teenage girl's and tall man's, and Tokyo's young
  woman's (a high kick, on one foot).
- **Tokyo and the book fair's six, painted 23 December**, are in the game (ADR 0060):
  Simon's last batch of sheets, with Tokyo by day and by night. The flat-cap visitor's
  newspaper, a real paper's look-alike on the sheet, was relettered Frankfurt Today at
  his request.
- **Two São Paulo hackers, painted 24 December**, are in Levels 7, 8 and 9 (ADR 0060's
  addendum). Open: Level 12 stands three dark hooded figures side by side (Akane before the
  night, Tokyo's stranger, the hooded Cloudling); Simon was offered a prompt for a third
  Tokyo attacker, not in black, for its flood.
- **The kites, the glass and the last effects, painted 24 December**, are in the game (ADRs
  0067 and 0068), and so are the world map, the plane, Professor Oktas's two other poses and
  the Field Guide's cover (beside "What you learned" until the Field Guide is built). How each
  was cut is in `public/art/README.md`.
- **Still to come, all optional:** `tokyo-dusk` (Level 12 fades from day to night without it);
  a third attacker for Tokyo, not in black.
- **The shared friendly body, the costume overlays and the hood-down side's
  placeholders** are drawn in no level now that every Cloudling has pictures; they stay as
  the fallback for a Cloudling without a look, and could go.

**Also waiting on Simon:**

- his play of Level 12 ("Not verified" above). Its night is his painting now (ADR 0060);
  a dusk painting of the same park is optional (`scene.ap-northeast-1.dusk`, 1280 × 720);
- the skies, later (Simon, 14 December 2026): the sky stays painted in code for now, but
  "A properly rendered starry night will look far better than current game graphics,
  and even the regular sky may need adjusting once the new landscapes are added".
  Tokyo's night is now his painting, sky, stars and moon included (ADR 0060);
- which earlier level should teach the ⊕ drag handle (not Level 11);
- open questions from earlier: "not yet" words for Levels 7–10, the art variant lookup,
  and whether a level may finish before its last step (Known issues).

Then Milestone 4: the Field Guide to the Sky (LEVEL_PLANS, "After Level 12"), Demo Mode,
the About screen.

**Level 12, Opening Night: built** (ADR 0036 and its addendum). Edit
`levels/12-opening-night.json` by hand; the level tests now check that every narrator
step fits the box (330 characters, a figure counted as seven), with the four older long
steps of Levels 2 and 5 listed until they are shortened. Still open for it: the fact
cards' `atlasPage` links (`TODO(Simon)`), the two paintings, final art for the edge's fog banks
(`cloud.stratus.route53-zone`, `cloud.stratus.cloudfront-distribution`), and a person's
play.

**Rules that still apply (brief, Section 2).** AWS correctness first: check each rule
against the current AWS docs before coding it, and cite the page at the top of the
rule's test file. Never weaken or remove a test to get a pass. Every departure from
AWS goes in `docs/SIMPLIFICATIONS.md` and on a fact card. Levels are data; new logic
goes in the engine as a predicate with a test.

**How Level 4 was added (the pattern to repeat).**

1. Engine rule or model change in `src/engine/`, with a test file in `tests/engine/`.
2. Any new predicate in `src/engine/predicates.ts`, exported through `index.ts`.
3. Level JSON in `levels/`, registered in `src/levels/loader.ts`. The level tests then
   run automatically (validates; starts unsolved; reference solution earns three
   stars; narration completable).
4. UI for any new control in `src/ui/configCards.ts`; drawing in `src/game/render.ts`,
   driven by engine functions, never by re-deriving a rule.
5. Fact cards in `content/fact-cards.json`; docs: `ENGINE.md`, `SIMPLIFICATIONS.md`,
   `LEVEL_AUTHORING.md`, this file.

**Level 5, Crowd Day: rebuilt (ADR 0012, 25 November 2026).** What the level now does:

- Each Cloudling keeps one kite up; the crowd's size is the load. Small, medium and large
  instances have room for 5, 10 and 20 kites; CPU is kites ÷ room.
- The crowd arrives in groups (crowd waves on the timeline): 4 → 9 → 19 → 40 at minutes
  2, 6 and 10, then home the same way. A minute is 1.25 s, so groups are 5 s apart and a
  run lasts about 34 s.
- Target tracking scales out at once in proportion, and scales in after two low minutes,
  at most half the fleet at a time. The reference fleet goes 2 → 4 → 8 → 16 → 8 → 4 → 2.
- A group that is not a load balancer target gets no kites and never scales; its card,
  its caption and the weather station all say so. This was why Simon always saw 226 of
  552 delivered.
- Every kite flies on a long string up to the load balancer (ADR 0013): attached while
  it has room, knocked loose and lying on the ground while it has none, attached again
  when there is room.
- The fleet is drawn instance by instance, half in each Availability Zone, launching ones
  dashed, removed ones fading. CloudWatch stands at the bottom right with a larger dial
  that moves smoothly and marks the target, a bell, and a readout. The side panel shows
  CloudWatch's log live, one line per change.
- Objective: every kite answered all day. This changes the brief's "at least 95% during
  the surge", because a single clear outcome reads better with one kite per Cloudling;
  Simon can revert it (`percent` in the level file). Third star, "sized to demand": CPU
  at least 30% before the crowd, two Availability Zones throughout, and the fleet grows
  and shrinks. Two large instances, or eight of anything, all day pass the objective but
  not the star.
- Narration is guided: eight steps, from the first run to the wrap-up.

Still not done for Level 5, and left for later milestones:

- The regional costumes are no longer drawn: every Cloudling has pictures of its own
  (ADRs 0057, 0060).
- Idle oversized instances now cost the third star (CPU at least 30% before the crowd),
  but not coins: instance-minutes are not costed. That can come with cost scoring
  (Level 12).
- A speed control for crowd runs: the slow pace is deliberate, but a replay at 2× would
  help once the player knows what to watch.
- The Field Guide entries for the new signs (bell, slack string, crowd) — Milestone 4.

**Level 6, Storm Front: built (ADR 0014, 25 November 2026).** What the level does:

- Eight Cloudlings check their book fair bookings: load balancer → web fleet →
  bookings database (RDS for MySQL). The fleet and the database start in AZ a only,
  and AZ a fails at minute 8.
- Three fixes, one narrator step each: spread the fleet over both subnets, make the
  database Multi-AZ, and chain its security group to `ec2-app-sg`. The third is a trap:
  the database starts by allowing MySQL from Private subnet A's range only, so a spread
  fleet's AZ b instances are turned away.
- Objectives: at least 90% answered through the storm, and every kite answered at the
  end. Third star, static stability: no kite fails outside the failover, which needs a
  minimum of 4 (two per zone).
- The storm's minutes play three times slower, so the strike, the failover and the
  replacements can be followed (15 s); the rest keeps Level 5's pace.

Still not done for Level 6, and left for later milestones:

- The four fact cards' `atlasPage` links are `TODO(Simon)`, like every card.
- `thunder` and `failover` are synthesised placeholders.
- A replay speed control would now help on both crowd levels.

**Level 7, The Wrong Kite: done** (ADR 0017). A flood is a kite with a `rate`, not a
hostile crowd. Still open for it: the fact cards' `atlasPage` links (`TODO(Simon)`) and
the `blocked-waf` placeholder sound.

**Level 8, Under Lock: done** (ADR 0018). It starts from Level 7's solved edge, locked
(ADR 0019). Still open for it: the fact cards' `atlasPage` links (`TODO(Simon)`) and the
`string-snap` placeholder sound.

**Stories and continuity (ADR 0019).** Each region has one invented business:

- N. Virginia: Kitepost, a photo-sharing app;
- Frankfurt: the Mainufer Book Fair;
- São Paulo: Pé na Areia, a beachwear shop;
- Tokyo: Hatsuyuki Studio, an animation studio (ADR 0021).

Within São Paulo, each level starts from the previous level's solved state, with the
inherited parts locked. Keep new narrator steps to about 330 characters, so "Step x of
y" stays in view.

**Level 9, No Keys at the Door: done** (ADR 0020). Fifteen narrator steps:

- a closed door;
- a bastion host built rule by rule;
- the operator's address changing;
- Session Manager through a NAT Gateway, with the stateless edge-acl as the trap;
- the door closed.

`narrationCheckpoints` hold the scenes of the bastion steps, and a store playthrough
test checks real edits reach them. Still open for it: the fact cards' `atlasPage`
links (`TODO(Simon)`), and final art for the operator, its box kite and the
cirrocumulus.

**Level 10, Shared Ground: done** (ADRs 0021, 0022). Hatsuyuki Studio's two asset
servers each save to their own EBS volume, so the artists lose frames. The player brings
in EFS, then works out from the traces (the narrator steps back after step 3) that:

- the NFS connection needs a security group rule at each end;
- the second zone needs its own mount target.

In the evening a stranger comes looking for the unreleased short, and the load balancer
must sign visitors in with an Amazon Cognito user pool (ADR 0025).

Still open for it: the fact cards' `atlasPage` links (`TODO(Simon)`), and final art for
the wisp, the mist and the user pool's cirrus.

**Level 11, Rain on Demand: done** (ADRs 0027–0035). See **`docs/LEVEL_PLANS.md`**: it
starts from Level 10's solved studio, and adds:

- the frames bucket and the SNS, SQS, Lambda and DynamoDB pipeline;
- Cognito groups for roles, with only supervisors able to approve;
- a CloudWatch alarm on the queue's backlog.

Those services were new to the engine and were built first, with tests citing the AWS
docs. (Cognito groups became a fact card, ADR 0027.)

**Smaller jobs, any time.**

- Final art: drop pictures into `public/art/` and name them in `assets/manifest.json`
  (ADR 0016); check the first one in a browser.
- Delay the results card until the kites' endings have played.
- Disclose simplifications 11b and 17 on fact cards.
- Label overlaps in the low band: mostly fixed with Level 7 (the "✓ public" labels in
  the outer corners, one label per stop). A failed reply's label at the bottom edge of
  Public subnet **B** can still touch that subnet's "✓ public" label.
- Write `CREDITS.md`; choose and bundle fonts, with an ADR.
- Every Cloudling and every Region's landscape is painted (ADRs 0056, 0057, 0060).

## Conflicts between the brief and AWS documentation

Two, found with Levels 7 and 12:

- **Level 12's HTTPS and its S3 "back soon" page** (ADR 0026; built, ADR 0036). The brief asks
  for HTTPS and for Route 53 failover to an S3 static website page, and Section 16 puts
  CloudFront out of scope. S3 website endpoints do not support HTTPS:
  https://docs.aws.amazon.com/AmazonS3/latest/userguide/WebsiteEndpoints.html. Simon
  added CloudFront (29 November 2026), so the page is served from a private bucket
  through CloudFront with origin access control.

- **Where WAF sits on a load balancer's path.** The brief (Section 7) lists the
  ALB's checks as security group, then WAF web ACL, then listener. The engine reads
  the web ACL after the listener, before a target is chosen. An HTTPS request's
  content cannot be read until the listener has accepted the connection and
  terminated TLS, and a request to a port with no listener is never accepted at all.
  An AWS-reviewed answer on re:Post describes WAF inspection on an ALB as happening
  after listener rules are evaluated, then forwarding to the target if WAF allows it:
  https://repost.aws/questions/QULtY4XatRSjOGLvQk9v7fJg. The order makes no difference
  to any outcome in Level 7. Described in `docs/ENGINE.md`, section 16, and ADR 0017.

Two places where the brief's wording was made more exact:

- A target the load balancer cannot reach (for example, shut out by its security group)
  fails its health check, so the load balancer routes around it; if no target is
  healthy the load balancer fails open and tries one anyway, as the ALB documentation
  describes. Described in `docs/ENGINE.md`, section 9.
- "Blocked by Block Public Access": with it on, the trace reports the anonymous request
  as stopped by Block Public Access even when the bucket policy grants nothing to the
  public (in AWS the request would also fail on the missing grant). Recorded in
  `docs/SIMPLIFICATIONS.md` (11b). **To do:** disclose it on the S3 fact card.

## Log

- **Session 1.** Milestones 0–2. One slip worth knowing about: part-way through, the
  session resumed without its earlier context and began rebuilding the engine on top of
  committed files. The overwritten files were restored from git before anything was
  committed, and the duplicate work was discarded; the history contains only the
  original line of work.
- **Session 1, continued.** Level 4 (Skyway): cost model, two predicates, gateway
  endpoint routes on route cards, `removableIds`, the skyway drawing, running-cost
  panel. Played to three stars in a browser; Levels 1 and 3 replayed as a regression
  check.
- **Session 1, continued.** Level 5 (Crowd Day): Auto Scaling groups, the crowd
  simulation with capacity and target tracking, weather-station panel. Played to a
  met objective in a browser; the reference solution earns three stars in the tests.
- **Session 2 (Claude Opus 5.5, picking up from Fable).** Finished Level 5. Engine: the
  timeline (`timeline.ts`) with crowd-surge events; timed-out kites with their own
  journey and a `capacity` check; per-group fleet sizes per tick; the surge-only
  objective; desired capacity validated. Sky: the crowd, timeouts, the growing fleet,
  the weather station and bell, blended crowd sound. Panels: fleet card (size,
  desired), weather station tidied, follow-a-kite links. Docs: ADR 0005, ENGINE 12–14,
  SIMPLIFICATIONS 24–26 (all crowd simplifications now on fact cards). Found and fixed
  on the way: `validateScene` had no case for Auto Scaling groups, the offline Vitest
  stand-in lacked `toBeNull`, and a doc comment in `flow.ts` sat on the wrong function.
- **Session 2, continued: the first real install.** `npm install` on Windows reported
  13 audit findings with three causes: `@vitest/mocker` and `tinypool` (both through
  Vitest 3) and `picomatch` (through Vite, Vitest and typescript-eslint, no fix
  published). Vitest moved to `^4.1.12`, the smallest change that clears the first two;
  Vite, typescript-eslint and ESLint stay on their majors. picomatch is accepted and
  tracked. Line endings normalised to LF with `.gitattributes`; esbuild's install
  script denied (its binary comes from an optional dependency). ESLint's first run
  found two undeclared `process` globals in the offline tools. ADR 0006.
- **Session 2, continued: the toolchain verified.** On Windows, from the committed
  lockfile: Vitest 4 ran the suite for the first time (187 passed), `npm run build` and
  `npm run lint` passed, esbuild worked with its install script denied. `npm audit`
  now reports nothing: GitHub withdrew the picomatch advisory on 18 November 2026, so
  nothing had to be accepted after all (ADR 0006). The Vite build was played through
  Levels 1–5 in headless Chromium.
- **Session 3: the first playtest.** Simon played Levels 1–5 and asked for changes,
  recorded in ADR 0007: a cloud is placed only if let go over the zone where it
  belongs, which lights up under the pointer (anywhere else it returns to the tray); the
  narrator goes back when a completed step is undone; Level 1 warns before the load
  balancer or gateway is removed; Cloudlings speak in bubbles instead of captions; the
  high band is "High – account"; public and private subnets are tinted; the VPC's range
  opens a CIDR card; the menu can be resumed; three sound levels changed. Level 3's
  narration now says where the bucket and role go.
- **Session 3, continued: "over here" and headings.** In Levels 1–3, the heading of the
  card section the narrator is asking about now pulses until the step is done (route
  table, security group, listener, targets, role statements, instance role), checked
  by a level test. Headings are bold and upright, not the handwritten face, and no
  italics remain. Press Start 2P (OFL) is proposed for headings, waiting on the font
  file. ADR 0008. 206 tests pass offline.
- **Session 3, continued: honest attackers.** Level 2's red kite now tries SSH 22 at the
  load balancer and is turned away by `alb-sg` (it used to aim at a private instance
  address, which no attacker could). `docs/THREATS.md` audits every level's attacker; a
  test checks red kites only aim at public endpoints. A stopped red kite gets a green
  shield, not a red cross. Security groups say who wears them; the instances' group is
  `ec2-app-sg`. Narration says "EC2 instances". A "What is a listener?" card covers
  certificates. Results wait three seconds. The sky's captions are upright. Titles are
  set in Press Start 2P (OFL, bundled in `assets/fonts/`). ADR 0009.
  211 tests pass offline.
- **Session 3, continued: between levels.** "Next level" now dissolves the old sky into
  blurred pixels for two seconds, shows the new level's number and name at 48 px in
  Press Start 2P, then sharpens into the new sky. From the menu a level starts at the
  title. Reduced motion shows the title only. ADR 0010. Checked headlessly: frames
  through the dissolve, title and reveal; the filter is gone afterwards.
- **Session 3, continued: one tick at a time.** When the kites land, the objectives
  now tick one by one, a second apart, in the level's order, the summary objective
  last; the stars wait for the last tick and the results card still opens at 3 s.
  The dissolve has a 2 s placeholder sound, and recorded sounds can now replace any
  placeholder. Narration can link a phrase to a fact card (`[phrase](card:id)`, checked
  by the validator); Level 2's "bastion host" opens a new card on bastion hosts and
  Session Manager. Level 3 says "the S3 cloud"; Level 4's summary line was reworded.
  Long narrator steps scroll. ADR 0011. 225 tests pass offline. Checked headlessly:
  Level 2's link opens the card, ticks land at 0, 1 and 2 s, results at 3 s, and the
  Level 2 → 3 transition runs without console errors. Open question for Simon: how data
  should move between clouds (ADR 0011 does not decide it).
- **Session 3, continued: Crowd Day rebuilt.** Simon found Level 5 broken: always 226 of
  552 kites, whatever the fleet. The cause was a group never attached to the load
  balancer, with nothing saying so; an unattached group also scaled on other targets'
  CPU. Rebuilt around one kite per Cloudling and groups arriving 5 s apart (4 → 9 → 19 →
  40 and back). Scale-in is more gradual than scale-out, at most half the fleet at once.
  The fleet is drawn instance by instance in two Availability Zones; the CloudWatch dial
  moves smoothly and the side panel shows its live log. The third star is "sized to
  demand", and narration is guided. ADR 0012. 266 tests pass offline; played headlessly
  unsolved, unattached and solved.
- **Session 3, continued: kites reach the load balancer.** At Simon's request every crowd
  kite now flies on a long string up to the load balancer: attached means answered;
  knocked loose and fallen means no room, as kites behave in the other levels. Simon's
  own Level 4 summary edit was pulled in first. ADR 0013. 267 tests pass offline; played
  headlessly, unsolved and solved, with no console errors.
- **Session 3, continued: Level 6, Storm Front.** RDS (MySQL/PostgreSQL, DB subnet
  group, Multi-AZ failover in two minutes), an `az-failure` event, health-check
  replacement in a zone that is up, load balancer nodes leaving a failed zone, NAT
  Gateways failing with their zone, and a crowd shared between targets by room. Five
  predicates. The sky draws the storm, the fleet by zone and the database's primary,
  standby and failover; the storm's minutes play slower, after Simon's Level 5 lesson
  that a level is not a race. Fact cards for RDS and static stability. ADR 0014;
  SIMPLIFICATIONS 30–37. 308 tests pass offline; played headlessly unsolved, half
  solved and solved to three stars, no console errors.
- **Session 3, continued: Storm Front, first-play changes (ADR 0015).** A crowd run that
  has settled with nothing answered ends two minutes later and the narrator moves on;
  zone and subnet letters are bold everywhere (interface and sky), with zone letters
  lower case throughout; Level 6's last step hints at the third star and pulses the
  fleet's minimum; a fleet draws exactly one cloudlet per instance. 318 tests pass
  offline.
- **Session 3, continued: Level 7, The Wrong Kite (ADR 0017), and the art framework
  (ADR 0016).** AWS WAF web ACLs (IP set, rate-based, Core rule set; 403 on a block),
  read after the listener; any hostile kite that reaches a target is a breach; custom
  network ACLs associated and edited on a subnet's card, scored for least privilege;
  `run-finished` narrator steps that need the change to have been flown. The third star
  asks for rule numbers with room between them, since deny-before-allow is required by
  an objective. Network ACL checks are drawn where the path crosses the fence, so a
  dropped reply shows on the edge it leaves by. Every visual now has an entry in
  `assets/manifest.json` and a hook in the code, so final art drops into `public/art/`
  with no code changes; `npm run assets:list` writes `docs/ASSET_LIST.md` for the
  artist. SIMPLIFICATIONS 38–44; THREATS rows for Level 7. 367 tests pass offline;
  played headlessly through every step to three stars, no console errors. ESLint,
  Prettier and the project `tsc` are clean against the installed packages (run in the
  desktop workspace VM on 26 November 2026); Vitest and the Vite build are still to run
  on Windows (see "Not verified").
- **Session 3, continued: Level 7, first play (ADR 0017, addendum).** Step 5 now ends
  "Then fly again", and a level test checks that every step that waits for a flight says
  so. When a step waits for a flight of a change and the sky would now satisfy it, the
  Fly button points itself out. 378 tests pass offline; step 5 played headlessly: no
  pointer before the rule, pointer after it, step 6 after the flight.
- **Session 3, continued: Level 8, Under Lock (ADR 0018).** Customer managed KMS keys
  in the high band; bucket default encryption (SSE-S3, SSE-KMS with aws/s3 or a
  customer managed key) with the KMS check after S3 authorises the role; RDS encryption
  at rest set only at creation, with "Replace with an encrypted copy"; halos in each
  key's colour with captions in words; a key in use cannot be removed; the role card
  refuses statements whose action belongs to another service. Breaches now outlast
  their run, and the attacker's string snaps as soon as a rehearsal of the changed sky
  would turn it away (every level). SIMPLIFICATIONS 45–51; THREATS row for Level 8. 419
  tests pass offline; played headlessly through every step to three stars, no console
  errors.
- **Session 3, continued: regional stories and continuity (ADR 0019).**
  - **Levels 1–8 rewritten around one invented business per region:**
    - N. Virginia: Kitepost, a photo-sharing app, in spring;
    - Frankfurt: the Mainufer Book Fair, in autumn;
    - São Paulo: Pé na Areia, a beachwear shop, in summer.
  - **Only text changed.** The text, the Cloudlings' lines and display names were
    rewritten, and ids are unchanged. Every changed step fits in about three lines.
  - **Level 8 inherits Level 7's defences.** It now starts with Level 7's solved
    `edge-acl` and web ACL, locked. The red reader still breaches, because S3 is
    outside the VPC, and a test checks both points.
  - **Plans for Levels 9–12** are in `docs/LEVEL_PLANS.md`.
  - **Checks.** 422 tests pass offline. Played headlessly: the Level 1–7 texts, and
    Level 8 to three stars, with no console errors.
- **Session 3, continued: Level 9, No Keys at the Door (ADR 0020, 27 November 2026).**
  - **Engine** (ENGINE.md section 18):
    - bastion hosts (an instance with a public address, SSH only);
    - the operator's shell, by SSH as two connections through the bastion, or by
      Session Manager: the managed-instance check, then the SSM Agent's HTTPS 443 out
      through a NAT Gateway and its subnet's network ACL, both ways;
    - predicates `session-opened`, `security-groups-closed-to`, `no-rule-names` and
      `all-of`.
  - **Game:**
    - the operator Cloudling (hat, box kite);
    - Cloudlings that move at a narrator step (`moves`, `populationAt`);
    - the bastion in the low band;
    - the session's thread from the cirrocumulus;
    - the operator's /32 in rule dropdowns;
    - the Session Manager card;
    - orphaned groups removed with the rule that named them.
  - **Content:** fact cards `session-manager` and `session-manager-real-world`;
    SIMPLIFICATIONS 53–60; THREATS row.
  - **Tests.** Two generic level tests now accept checkpoints and public-address
    targets (ADR 0020 says why neither is weaker). 457 tests in 28 files pass offline.
    The level was played headlessly to three stars with no console errors.
  - **Notes for later.** `docs/LEVEL_PLANS.md` now also holds Simon's Field Guide notes:
    the ten genera with their places in the sky and the metaphor, and a card deck of
    every fact card, CloudTrail included.
- **Session 3, continued: a fix that stopped Level 9 at step 13 (28 November 2026).**
  - **The bug.** Simon could not get past step 13. The cards remember each dropdown's
    last choice. Step 4 chose "The operator's address (203.0.113.25/32)" as the network
    ACL's inbound Source; after the twist that option no longer existed, so the browser
    showed "Anywhere (0.0.0.0/0)", but "Add rule" used the remembered old address. The
    reply rule came out as "ephemeral from 203.0.113.25/32", and the session could never
    open. The headless runs had missed it, because they always chose every option
    explicitly.
  - **The fix** is in `dropdown` (`src/ui/dom.ts`, `resolveChoice`). A remembered choice
    that is no longer an option is replaced by the option on screen, so what is shown is
    what is added. It covers every dropdown, including a removed security group or key
    in a remembered choice. Tested in `tests/ui/dropdown.test.ts`, and replayed
    headlessly the way a player would, leaving the shown Source as it is.
  - **Also:**
    - "operator" is now "admin" wherever players read it: the dropdown, the trace, the
      objective and Session Manager's card;
    - every network ACL step on the SSM Agent's connection now says which part of it
      it is, and why the reply needs its own rule;
    - `docs/LEVEL_PLANS.md` notes Simon's difficulty goal for Levels 10–12.
  - 460 tests in 29 files pass offline.
- **Session 3, continued: a CloudTrail fact card (27 November 2026).** No level plans
  CloudTrail, and the brief doesn't mention it, but Level 8's auditor asks for "every
  use logged". The new `cloudtrail` card covers:
  - Event history (90 days of management events, with no setup);
  - every KMS call being recorded;
  - S3 object reads and writes, which are data events and not recorded by default;
  - SSE-S3, which leaves no record of key use;
  - how CloudTrail differs from CloudWatch.

  Level 8's step 4 links it, it appears on the results card, and the key's card has a
  CloudTrail link. Level 9's plan reuses it for `StartSession`. Step 6 and the KMS
  check's explanations now say plainly that S3 calls KMS on the role's behalf.
  SIMPLIFICATIONS row 52. 424 tests pass offline; both links were opened headlessly,
  with no console errors.

- **Session 3, continued: Level 10, Shared Ground (ADR 0021, 29 November 2026).** Simon
  asked for a Tokyo deployment that Levels 11 and 12 can keep using, and not another
  shop. Tokyo's business is Hatsuyuki Studio, an animation studio making a winter short.
  - **The engine** (ENGINE section 19):
    - EBS volumes and EFS file systems, with mount targets wearing their own security
      groups;
    - a kite's `file` (write or read) and a per-flight file ledger;
    - the NFS connection to the mount target in the server's zone, or across zones;
    - `mount-targets-in-every-az` and `instances-mount`.
  - **The sky:**
    - a wisp per EBS volume and a mist across both zones for EFS, activated in the
      manifest;
    - mount target markers in the mist, and a dip from each server to the mount
      target it uses;
    - servers sitting high above their storage;
    - subnet and network ACL labels drawn after the clouds, so outlines pass under
      them.
  - **Cards.** The EC2 card has a shared folder setting. The EFS card lists, adds and
    removes mount targets, and refuses removal while servers mount it. A group's
    "worn by" names a file system's mount targets.
  - **The level.** Five narrator steps, then the player infers the rest. The trap is
    opening `app-acl` instead of adding a mount target in zone b; it earns two stars,
    and losing ★2 afterwards shows the rules were unnecessary.
  - **Docs.** SIMPLIFICATIONS rows 61–65, a THREATS row (no hostile kite), and
    LEVEL_AUTHORING entries for storage, `file` and the two predicates. LEVEL_PLANS has
    the studio's three-level arc, and plans Level 11 to start from Level 10's solved
    state.
  - **Checked.** 483 tests in 31 files pass offline, including
    `tests/engine/storage.test.ts` and the playthrough `tests/game/sharedGround.test.ts`.
    The level was played headlessly to three stars, with no console errors, and Level
    9's start screen was rechecked after the label change.
- **Session 3, continued: Level 10 after Simon's first play (ADR 0022, 29 November
  2026).** Simon found the level incoherent: partial results with no reason given, a
  colour key fetched although its upload was blocked, and network ACL rules that the
  traces asked for and the score then marked down.
  - **Engine fix.** A shared folder connection's replies are now checked before the
    file is saved or fetched: NFS runs over TCP, so a connection whose replies are
    turned away never opens. Before, the colour key was recorded as saved. Tested in
    `tests/engine/storage.test.ts`.
  - **The level.** No custom network ACL, and `ec2-app-sg` starts with no outbound
    rules. The NFS connection needs a rule at each end, every artist's result moves
    together, and the second mount target is the only step to infer, with nothing to
    take away afterwards. The hints, narrator steps 3 and 5, and the playthrough test
    were rewritten.
  - **Every level:**
    - a delivered kite comes back to its Cloudling's hand after the rain (the brief's
      Section 5 had it vanish);
    - bubbles are centred above their speaker;
    - kites may have `saysAfter`, words for after their flight.
  - **Store fix, every level since ADR 0020.** The flight that completed a level was
    marked out of date at once, so the side panel's objectives and stars went blank,
    probably the Level 9 "glitch". Tested for Levels 8, 9 and 10.
  - **Docs.** SIMPLIFICATIONS rows 63 and 66, and the EFS and security group cards.
  - **Checked.** 488 tests pass offline. Played headlessly to three stars: every artist
    stopped at `ec2-app-sg`, then at `efs-sg`, then delivered, with server B crossing
    zones. Then the third star, with the side panel keeping it. No console errors.
- **Session 3, continued: a failed kite falls to the ground (ADR 0022, 29 November
  2026).** With delivered kites now back in hand, a failed friendly kite that only
  sagged back to its Cloudling looked like a success, and Simon read step 1 of Level 10
  as five successes. Simon's own build, run headlessly, fails artists 3 and 5 as it
  should, and a rerun showed him the same. A stopped friendly kite now drops to the
  ground beside its Cloudling, in every level. Simon's narrator text for Level 10's step
  4 is kept in the level generator.
- **Session 3, continued: Level 10's story moves on (ADR 0023, 29 November 2026).**
  Simon asked for continuity between steps, a disk copy as a lesson, and traces that
  stay readable after an edit.
  - **Traces.** A Cloudling's last journey still opens after any change, with a note
    that it is from the last flight.
  - **Next jobs.** A kite's `changes` give it its next job from a narrator step. From
    step 3, artists 1, 2 and 4 are on frame 13 and colour key 4, while 3 and 5 still
    need the morning's frame 12 and colour key 3.
  - **The morning's files.** `filesSavedBefore` flies the earlier jobs against the
    starting sky, so those files are on the disks.
  - **The copy.** Each server's card offers to copy its disk into the file system it
    mounts. It is made before each flight over the server's own NFS connection, and the
    narrator mentions it at step 3.
  - **Docs.** SIMPLIFICATIONS rows 64 and 67, ENGINE section 19, LEVEL_AUTHORING and the
    EFS card.
  - **Checked.** 490 tests pass offline. Played headlessly through every stage to three
    stars, with the morning's trace readable at step 3 and again after an edit at
    step 4, and no console errors.
- **Session 3, continued: outbound rules count from Level 10 (ADR 0024, 29 November
  2026).** Simon pointed out that `alb-sg`'s "All traffic to Anywhere" passed least
  privilege; AWS recommends it allow out only to the targets' group, on the listener
  and health check ports.
  - **Scoring.** `scoreScene` judges outbound rules when a level sets
    `judgeOutboundRules`: an unused rule, all traffic, or a range where every
    connection went to another tier. Levels 1–9 are unchanged.
  - **Level 10.** `alb-sg` is now editable (narrow it to HTTP 80 to `ec2-app-sg`), and
    `efs-sg`'s default outbound rule must go. The last narrator step says outbound
    rules now count. A locked cloud's card says when its security group is still open.
  - **Docs.** SIMPLIFICATIONS row 66, the security group card, ENGINE section 10,
    LEVEL_AUTHORING and LEVEL_PLANS.
  - **Checked.** 495 tests pass offline. Played headlessly: one star with both findings
    named, two after fixing them on the cards, three with the second mount target. No
    console errors.
- **Session 3, continued: Level 10's labels and lessons (ADR 0023, 29 November 2026).**
  - **Labels.** A kite's trace label now follows the result (`labelAfter`): "has frame
    12 at last" once the artist has it.
  - **What you learned.** It now lists EBS, EFS, a new "Moving files to shared storage"
    card, Security group and Chaining security groups (now also covering outbound).
    "Surviving the loss of an Availability Zone" is gone, as no zone goes down. 497
    tests pass offline; checked headlessly on the results card and the final traces.
- **Session 3, continued: Level 10's studio, artists and sign-in (ADR 0025, 29 November
  2026).** Simon found the level too simplified: no front end, no authentication, and
  anyone could reach an unreleased film's frames. Agreed split: sign-in and the story
  in Level 10; roles, a workflow database and CloudWatch in Level 11.
  - **Engine.** An Amazon Cognito user pool, and sign-in on an HTTPS listener (a
    `sign-in` check before forwarding, for HTTPS only, health checks untouched). Kites
    gain `name`, `signedIn` and `appearsAt`, and a breach counts as getting through for
    after-flight words and labels.
  - **Sky and cards.** The pool is a cirrus in the top band, with a thread to the load
    balancer. Its card lists the members and what signs in with it. The load
    balancer's card has a Sign-in setting.
  - **The level.**
    - The asset servers are now "Studio app A/B", the studio's web app.
    - Five named artists have jobs and goals: Aoi, Haruto, Mei, Ren and Sora. They work
      on key frames rather than storyboards, for accuracy.
    - A sixth step, the evening: a stranger arrives, breaches, and the player adds
      sign-in.
    - A second objective keeps the short secret. The load balancer is open to edit.
  - **Docs.** ENGINE section 20, SIMPLIFICATIONS rows 68–70, THREATS, LEVEL_AUTHORING,
    and LEVEL_PLANS (Level 11's roles, workflow record and CloudWatch; Level 12's front
    end).
  - **Checked.** 502 tests pass offline, with new `tests/engine/sign-in.test.ts`.
    Played headlessly from the morning to three stars, including the stranger's breach
    and sign-in, with no console errors.
- **Session 3, continued: the artists' names in the sky (ADR 0025 addendum, 29 November
  2026).** Simon: the story named the artists, but the sky only said "green kite".
  - Each named Cloudling has its first name on the grass beneath it ("A stranger" in
    red), its speech bubble starts with the name in bold, and its trace's heading leads
    with it ("Mei: couldn't get key frame 12 for the in-betweens"). The small print
    gives the role and the kite: "In-between animator · green kite from …".
  - Unnamed Cloudlings in the other levels are unchanged.
  - **Checked.** 508 tests in 33 files pass offline, with new `tests/game/names.test.ts`
    (`splitName`, `traceTitles`). Played headlessly to three stars with no console
    errors; the names, the bubble and both traces were checked in screenshots.
- **Session 3, continued: a test the offline runner passed and Vitest failed (ADR 0002
  addendum, 29 November 2026).** Simon's `npm test` on 3f15e48 failed "gives every
  artist words for after the flight, for both jobs": it looped over the whole
  population, and the stranger, who arrives only at the evening step, has no second job.
  - **The test** now checks the five artists by id, then the stranger in its own test:
    words after its one flight, arriving at `leak`, and no `changes`.
  - **Why it passed offline.** The stand-in's `toMatch` turned undefined into the text
    "undefined". Nine other gaps of the same kind were found by reading Vitest's matcher
    source, and all are closed. `tests/tooling/vitest-shim.test.ts` holds 40 cases,
    each run through the stand-in and through "vitest".
  - **Vitest's own matchers offline.** `VITEST_MATCHERS=<node_modules>` makes the offline
    runner use `chai` and `@vitest/expect` themselves (`tools/offline/vitest-real.mjs`).
  - **Checked.** 549 tests in 34 files pass on both the stand-in and Vitest's own
    matchers. On Vitest's matchers, d631837 fails the one test `npm test` failed, and
    the stand-in now fails it too, with Vitest's message.
- **Session 3, continued: Level 11, Rain on Demand (ADR 0027, 30 November 2026).**
  Simon's decisions before the build: approvals as story (Cognito groups a fact card),
  ★3 a backlog alarm (the brief's ★3 duplicates ★2), and the player builds the upload
  path.
  - **Engine.** SNS topics, SQS queues, Lambda functions, DynamoDB tables, CloudWatch
    alarms and bucket event notifications; `pipeline.ts` plays a night minute by minute
    (fan-out, queues, retries then discard, throttling, the execution role's three
    permissions, alarms). ENGINE section 21; SIMPLIFICATIONS rows 71–79.
  - **The level.** It starts from Level 10's solved studio, with the old disks retired.
    Kaito, the animation supervisor, approves frames. The player gives the servers a way
    to S3, builds the fan-out, and finds on the night that a function wired straight to
    the topic loses frames.
  - **The sky.** A Regional column outside the VPC (the VPC narrows); links drawn in the
    direction messages travel, with rain during the night; badges for queue depth, losses
    and records; the weather station's gauge, bell and alarm plate; compact tray cards;
    the frames in the approving Cloudling's trace.
  - **Checked.** 581 tests offline; played in headless Chromium to three stars.
- **Session 3, continued: Level 12 planned (ADR 0026, 29 November 2026).** Simon played
  Level 10 through: "brilliant. The best level so far", and the stranger arriving at step
  5 "much better than having him stand there from the start". Level 12 becomes premiere
  night: the short premieres online and a screening's seats go on sale, from a new VPC
  kept apart from the studio's production one. CloudFront is added against brief
  Section 16, because S3 website endpoints serve HTTP only. Audience accounts and signed
  URLs are left as fact cards. Simon plans to release with 12 levels. The plan is in
  LEVEL_PLANS; nothing in the engine has changed. Level 11 is next.
- **Session 3, continued: Amazon S3's prefix list, and clicking a kite (ADR 0028, 30
  November 2026).** Simon, playing Level 11: the upload stopped at `ec2-app-sg` after he
  had added the role and the gateway endpoint, and "adding https 443 to everyone doesn't
  strike me as very secure."
  - **The stop was right; the answer wasn't.** Level 10 narrowed the servers' outbound
    rules to NFS, so S3 traffic needs a rule, in AWS too. AWS recommends that rule name
    the S3 prefix list, not 0.0.0.0/0; the game's hint and reference solution said
    anywhere.
  - **Engine.** Security group rules can name `{ kind: 'prefix-list', service: 's3' }`;
    it matches S3 traffic by either route and nothing else. Network ACL rules can't name
    it, as in AWS. An outbound refusal of S3 traffic explains that a role decides what
    S3 accepts and the group decides what may leave. With `judgeOutboundRules`, a range
    or anywhere used only for S3 is a ★2 finding. ENGINE sections 2, 5 and 10;
    SIMPLIFICATIONS row 80; the security group and gateway endpoint fact cards.
  - **Level 11.** The card offers "Amazon S3 prefix list (pl-…, managed by AWS)" as an
    outbound destination; the reference solution and hints use it. HTTPS to anywhere
    still delivers the frames but costs ★2.
  - **Kites.** Clicking a kite, as well as its Cloudling, opens the Cloudling's card: the
    sky now reports where it drew each kite (`drawSky` returns `SkyHits`).
  - **Checked.** 587 tests offline, on the stand-in and on Vitest's own matchers;
    played in headless Chromium.
- **Session 3, continued: Level 11's names, queues and night (ADR 0029, 30 November
  2026).** Simon put the alarm on the audit queue, saw a red 30 and no star, and found
  the queues opaque and the names ("frame", "studio-frames", "frame-previews") a blur.
  - **Names.** frames-bucket, uploads-topic, night-shift-topic, thumbnail-queue,
    producer-queue, thumbnail-function, catalogue-table, ec2-app-role, lambda-exec-role,
    backlog-alarm. Narration, hints, objectives and the star name the service first.
  - **The trace names services** in the pipeline ("the execution role … of the Lambda
    function … on the DynamoDB table …") and in S3's role checks in every level.
  - **The producer's queue** (`SqsQueue.readBy`) is kept for a reader outside the sky:
    the badge says "30 kept" in blue, the card says it fills by design and isn't a
    dead-letter queue, and an alarm on it explains on its card why it rings every night.
  - **The night is required.** `pipeline-none-lost` with `throughFailure`: the evening
    can't tick "no frame lost on the night the function fails", so building the queue
    early no longer finishes the level at step 3. The narrator labels the level summary.
  - **Checked.** 591 tests offline on both matcher sets; played in headless Chromium.
- **Session 3, continued: route failures suggest only what's on offer (1 December
  2026).** Simon, Level 11 step 2: the trace said "add a gateway endpoint or a route to a
  NAT Gateway", and the level has no NAT gateway. Rather than add one (Level 4 already
  teaches endpoint against NAT, and its concept is to remove the NAT), the suggestion now
  follows the level: `evaluateFlow` takes `RouteOffers` from `runLevel` (the endpoint if
  `gatewayEndpoints` has S3; a NAT gateway if the tray has one or the sky does). Level 11
  says "Add the S3 gateway endpoint to this route table: a private path to S3, at no
  extra charge." Level 3 names only its NAT gateway. 592 tests on both matcher sets.
- **Session 3, continued: an S3 refusal names the role as the fix (1 December 2026).**
  Simon, Level 11 step 3: "Neither the IAM role "lambda-exec-role" nor the bucket policy
  allows s3:Read" sent him to the bucket card, whose only policy is "allow s3:Read to
  everyone". The expected fix was always the role. The implicit deny now reads "The
  execution role "lambda-exec-role" of the Lambda function "thumbnail-function" does not
  allow s3:Read on the S3 bucket "frames-bucket". IAM denies anything that is not
  explicitly allowed: add s3:Read on "frames-bucket" to the role." The bucket policy is
  named only when it has statements (", and nor does its bucket policy"). The pipeline's
  DynamoDB and SQS refusals end the same way. 594 tests on both matcher sets.
- **Session 3, continued: Block Public Access refuses a public policy; Level 11's
  animators and step 4 (1 December 2026).**
  - **Every level.** With Block Public Access on, the bucket card won't tick "allow
    s3:Read to everyone" and says why (`publicReadProblem`; `setPublicRead` refuses it
    too), as S3's BlockPublicPolicy rejects a public PutBucketPolicy. Turning Block
    Public Access on over a stored public policy (Level 8) is still allowed. No level
    starts or is solved with both. SIMPLIFICATIONS row 11 and ENGINE section 6 updated;
    `tests/game/blockPublicAccess.test.ts` checks it in every level.
  - **Level 11.** The bucket is animation-frames-bucket, and the text says Kaito approves
    the animators' animation frames. Every step says "fly the kites". Step 4 now says what
    the third star needs: a CloudWatch alarm on the queue the function reads, publishing
    to night-shift-topic, "the locked SNS topic that texts them"; it highlights the alarm
    in the tray. A locked topic with people subscribed says on its card that an alarm can
    publish to it.
  - **Checked.** 599 tests on both matcher sets; played in headless Chromium.
- **Session 3, continued: a frame is lost only if no copy made its record (1 December
  2026).** Simon had thumbnail-queue subscribed, the trigger and sqs:Receive set and the
  alarm right, and still lost 8 frames: the function was also still subscribed to
  uploads-topic from step 3. The direct copies were discarded while it failed, the queued
  copies made every thumbnail, and the game called the frames lost. In AWS they aren't.
  - **Engine.** `FrameRecord.lost`: an event discarded, and no other copy recorded or
    waiting in a queue a function reads. `pipeline-none-lost` and Kaito's frame groups use
    it. Each discarded frame's story ends by saying whether it was lost or another copy
    made its record; the function's card says when a topic sends it every event twice.
  - **Level 11.** The failure is now a faulty code update that breaks the function until
    it's rolled back (the "thumbnail service" read as the thumbnail queue going down).
    The objective is "No frame is lost while the Lambda function is failing"; the hint
    says "Fly the kites" and to unsubscribe the function from the topic. The function's
    card says the thumbnail image would go to a second bucket in AWS.
  - SIMPLIFICATIONS rows 75 (the thumbnail image isn't stored) and 81 (no dead-letter
    queue or on-failure destination for discarded events). 601 tests on both matcher sets.
- **Session 3, continued: Level 11 rebuilt (ADR 0030, 3 December 2026).** Simon: the
  level showed what the parts do but not why. Rebuilt around his story: the animators'
  frames reach S3; two jobs (thumbnails for the director, the producer's frame log) need
  every frame; a function fails overnight and one frame can never be processed; the
  producer checks in the morning that every gap has a reason.
  - **Engine.** Functions save to an output bucket (`outputBucketId`, `s3:Write`; a loop
    back into the triggering bucket is refused) and may not read the object
    (`readsObject`). Queues get redrive policies (`redrive`: dead-letter queue and
    maxReceiveCount). Nights get `corruptFrames`. Losses are per function. Predicates
    `pipeline-frames-stored`, `-accounted`, `pipeline-dead-lettered`,
    `alarm-warned-of-dead-letters`.
  - **Level.** 21 steps, most of them reading with Next: the story, and primers on S3
    events, Lambda, retries, queues, a second bucket, fan-out, dead-letter queues and
    maxReceiveCount. The frame log is pre-built and locked. Thumbnails first (S3 → SQS
    → Lambda → thumbnails-bucket), then SNS in front for the frame log, then the night,
    then the dead-letter queue. The third star: only frame 23 set aside (5 or 10
    receives; 1 or 3 set good frames aside), and an alarm tells the night shift.
  - **Sky.** Two buckets stack in the S3 column with new paired-cumulonimbus art (a
    placeholder until painted; `docs/ASSET_LIST.md`). Dead-letter queues sit in the
    column's bottom row; a redrive is an amber link round the function. Kaito's card
    opens with the morning check and groups frames by how their night ended.
  - **Checked.** 616 tests offline on both matcher sets; played through in headless
    Chromium to three stars, including the 3-receive night.
- **Session 3, continued: "not yet" words (ADR 0031, 3 December 2026).** Simon, Level 11
  step 5: with the gateway endpoint and the role in, the flight still fails at the
  security group, and the narrator said the same thing as before. A step that waits for a
  flight with a predicate can now have `notYet` words, shown after a flight in that step
  falls short. Step 5's say that something else is in the way and to click Kaito's kite,
  whose log names the stop and the fix. Played in headless Chromium in Simon's order.
- **Session 3, continued: Level 11's thumbnail chain in steps (ADR 0032, 3 December 2026).**
  Simon found step 11 inadequate: which queue, and what the function needs. It is now a
  reading step laying out the chain and four build steps, one per link (place; the
  bucket's event to thumbnail-queue; poll and save; the role with sqs:Receive, s3:Read and
  s3:Write), each pulsing the card field it names, then the flight with "not yet" words.
  New predicates `bucket-events-reach` and `function-set-up`. The narrator goes back no
  further than the last step read or flown. The "nowhere to save" trace says files go in a
  bucket and records in a table. Crowded captions shrink to fit (Level 11's functions).
- **Session 3, continued: Level 11's night of 480 frames (ADR 0033, 3 December 2026).**
  Simon: a frame a minute through an eight-hour night, 20 seconds of film; a 15-minute
  outage. A 15-minute outage would have broken the maxReceiveCount lesson (a receive a
  minute), so queues gained a visibility timeout (`visibilityTimeoutMinutes`, 5 on Level
  11's, as AWS recommends six times the function's timeout): 1 or 3 set good frames
  aside, 5 or 10 don't. Nights gained a clock (`startsAt`, `clockAt`) and spread uploads
  (`perTick`); a long night plays fast and slows for what happens (about 20 seconds). The
  narrator's numbers are tested against the engine. Step 21 says "follow the flight
  path"; step 25 says "configure"; the drag handle is left for an earlier level.
- **Session 3, continued: why a star was withheld (ADR 0034, 3 December 2026).** Simon
  finished Level 11 with every frame in place and no third star, and nothing said why.
  The star also needs the alarm on the dead-letter queue to ring and reach people. The
  objectives panel and results screen now say what the well-architected star still
  needs (`wellArchitectedShortfalls`): the alarm's queue, topic, readers or threshold, or
  which frames are wrongly set aside.
- **Session 3, continued: drawing the sky less often (ADR 0035, 3 December 2026).** Simon's
  laptop fans raced. The sky was redrawn every display refresh even when idle. Now 20
  frames a second while nothing moves, and every refresh during flights, drags, pointer
  movement and changes (`src/game/framePacing.ts`); layouts are kept per scene; the
  reduced-motion query is looked up once. Idle main-thread load in headless Chromium fell
  from 48% to 17%.
- **Session 3, continued: the start screen ready for its art (ADR 0016 addendum, 3
  December 2026).** The key art and title logo are hooked up in the stylesheet (they were
  planned, not drawn). Trying them in a scratch build found that interface pictures were
  looked for in `assets/art/` once built; `loadArt` now resolves them against the page.
  `public/art/README.md` lists the steps for adding a picture.
- **Session 3, continued: the first final art (4 December 2026).** Simon's start screen
  painting (`public/art/start-key-art.webp`, 2752 × 1536), with the title and his credit
  painted in. The title logo entry is gone; the heading is hidden visually; the tagline
  is gone (a prologue page after Start will say what the game is about, not built yet);
  the Start button sits under the Cloudling's front heel, as though his step presses it.
- **Session 3, continued: Level 12 redesigned (ADR 0036, 4 December 2026).** With Simon,
  before the build: a festival preview through CloudFront (needed for ★1), bookings for
  5,000 seats opening after it, a night from 18:00 to 01:00 with a Spot reclaim, a zone
  loss and a hasty fix that fails over to the back-soon page; the hooded Cloudling's
  gentle attempts on the full film, each a lesson, ending with a ticket; ★3 a
  cost-optimised fleet (On-Demand base, Spot for the surge); dusk turning to night with two
  painted backdrops. Primers for new services only. **Later, after all twelve levels:** a
  prologue page between Start and Level 1, with Simon's painting of the cloud professor
  explaining the game and what it teaches for Cloud Practitioner.
- **Session 3, continued: Level 12's engine (ADR 0036, 4 December 2026).** Route 53 hosted
  zones with alias and failover records, answered first on every kite's journey (`dns.ts`);
  CloudFront with origin access control, a bucket policy that names the distribution, and
  S3's 403-not-404 for a missing file without s3:ListBucket (`edge.ts`, `s3.ts`); the
  preview's viewers counted per file, the origin asked once per edge location; Spot above
  an On-Demand base, a reclaim that takes every Spot Instance and replaces them once Spot
  is back; an application failure that fails every target's health check, so Route 53
  fails over to the back-soon page; the night's fleet paid by the minute. Eight
  predicates, validation for the new resources and events, least privilege for the
  distribution's statement. 60 new tests citing AWS documentation
  (`tests/engine/edge.test.ts`, `tests/engine/festival-night.test.ts`). The sky draws the
  edge as a strip of fog below the VPC (stratus, brief Section 6).
- **Session 3, continued: Level 12 built (ADR 0036 addendum, 5 December 2026).** "Opening
  Night": 30 narrator steps; the hosted zone's, distribution's and bucket policy's cards,
  and the fleet's purchase options; the edge in a column of its own beside the VPC; dusk
  to night in code, waiting for Simon's two paintings; a seven-hour night in about 38
  seconds; the hooded Cloudling's turns and his ticket; the morning's figures from the
  player's own night. Engine changes on the way: Spot replacements owed through a reclaim,
  no scaling without CPU data (AWS: target tracking can't scale on missing data), excused
  minutes for the reclaim, and a failover record can't name one distribution twice.
  Cross-site scripting replaced SQL injection (AWS's Core rule set covers the first, not
  the second), and the port scanner's lesson went to the hooded Cloudling. Fact cards
  for Route 53, CloudFront, Spot, S3 websites and the preview's files; SIMPLIFICATIONS
  82–95 disclosed. A new level test holds narrator steps to 330 characters. 769 tests
  pass offline in both modes; played to three stars in headless Chromium.
- **Session 3, continued: two dependency fixes (ADR 0006, 5 December 2026).** `npm ci` on
  Windows reported cross-spawn 7.0.6 (critical, Windows-only command injection through
  batch files) and minimatch 11.0.9 (low), both under ESLint's tooling; `npm audit fix`
  moved them to 7.1.2 and 11.0.10, and that lockfile is committed. Neither ships in the
  game.
- **Session 3, continued: the edge low, the film named, the anonymous Cloudling (ADR 0036
  addendum, 6 December 2026, with Simon).** CloudFront moved down into the public band,
  just above Route 53's fog, as altitude means nearness to the internet; the WAF caption
  moved inside the load balancer where it ran into the fog. The film is _Yukidako_ (Snow
  Kite) at yukidako.jp, and the distribution `yukidako-preview-distribution`. The hooded
  Cloudling became the anonymous Cloudling: at the night his hood comes down, his kite
  turns green and his name shows, Kenji. Kites take `hood: "up" | "down"`, turns can
  change `hood` and `name`, and a new look, `hood-down`, waits for art. Named Cloudlings
  in the crowd now carry their names too. 772 tests pass offline in both modes; played
  through in headless Chromium to three stars.
- **Session 3, continued: traces name the card, and the weather station's log (ADR 0037,
  6 December 2026, with Simon).**
  - Level 12's fleet group is now `bookings-fleet-sg`.
  - The engine records which groups refused a kite (`TraceStep.refusedBy`), and the trace
    panel names their card with a link that opens it at the group.
  - Clicking the weather station opens CloudWatch's log of every event of the last
    flight, in Levels 5, 6, 11 and 12, and more small events are logged.
  - Replaying Simon's slip in the browser showed three untrue log lines, now corrected
    and covered by tests that fail on the old lines.
  - 788 tests pass offline in both modes. ESLint, Prettier and `tsc` pass on Simon's
    machine. The slip was replayed in headless Chromium: the log dialog, the trace's
    card link, and the fleet card opening at its group with the outbound port focused.
- **Session 3, continued: regional colour schemes (ADR 0038, 6 December 2026, with
  Simon).**
  - The interface takes Simon's manga-style hue system: paper `#FAF8F5` and ink
    `#3A3532` everywhere, and each region's fill, halftone and pop. A level's screen
    wears its region; the menu is neutral and its tiles wear theirs.
  - The fill goes on tabs, card headers, the top bar, speech bubble names and the title
    card. The halftone is the shadow behind pop-ups, and a screentone behind fact cards.
    The pop is on active buttons, number badges and ticked boxes, with ink text.
  - One source, `src/game/uiTheme.ts`, for the stylesheet and the speech bubbles.
  - Germany's pop is lightened for 4.5:1 with ink, and the focus ring is darkened for 3:1
    on every fill.
  - 820 tests pass offline in both modes (32 new contrast and palette tests). Checked in
    headless Chromium: the start screen, the menu, Levels 1, 5, 7 and 12, cards, a fact
    card, a trace, the station log, the title card between levels, and Level 12 played to
    three stars.
- **Session 3, continued: the Frankfurt chapter planned (6 December 2026, with Simon).**
  - LEVEL_PLANS gains "Frankfurt rebuilt": the chapter's lesson (a steady load, a
    changing load, losing a zone), the week of the fair, a German cast (Lena, Felix,
    Hannah, Jonas), and Level 4 step by step, with what to build.
  - Fixed now in the current Level 4:
    - the opening introduces the Region, the fair and why it builds in Frankfurt;
    - uploads through the NAT Gateway no longer "cross the ground": AWS says that
      traffic stays on its network;
    - the endpoint's trace step and fact card say what it really buys;
    - the NAT Gateway card says it is zonal by default, since a regional mode arrived in
      November 2025.
- **Session 3, continued: the title, the AWS docs and the flights (ADR 0039, 7 December
  2026, with Simon).**
  - The game is called _Cloudlings_ on every screen, in the page title and in the README.
  - Each of the 47 fact cards links to the AWS docs (83 pages). The placeholder Cloud
    Atlas line is hidden until Simon gives the page. The About screen points to Cloud
    Atlas. `npm run check:links` checks the links where there is network.
  - Between chapters (Levels 3→4, 6→7, 9→10), "Next level" flies the engineer and the
    professor across a world map in 8 seconds. A click or a key skips it; with reduced
    motion it's a still map. Placeholder art and sound until Simon's arrive.
  - São Paulo's Cloudlings have names (Levels 7–9).
  - 831 tests pass offline in both modes (11 new). ESLint, Prettier and `tsc` pass on
    Simon's machine. The flight was checked in drawings from a test page: N. Virginia to
    Frankfurt, Frankfurt to São Paulo, São Paulo to Tokyo.
- **Session 3, continued: Level 4 rebuilt (ADR 0040, 7 December 2026, with Simon).**
  - Twelve steps in Frankfurt a week before the book fair: the Region, why the fair
    builds here, Lena's and Felix's uploads, CloudWatch's first reading (10% on two large
    servers), the NAT Gateway's coins, and the hooded Cloudling refused at its public
    address. Then the skyway, Trusted Advisor's report cleared to every check green, and
    his second try, at the bucket.
  - New in the engine: a kite at a NAT Gateway's public address, what each gateway
    carries, its data charge, and four Trusted Advisor checks (`advisor.ts`) with their
    real names and colours. The plan's two red cost checks are yellow in AWS, so the
    objective is every check green.
  - New in the game: an instance size control, the Trusted Advisor section and report,
    the uploads' road and the coins in the sky, the red Cloudling flying beside a crowd,
    and a short bucket where a weather station needs the room.
  - Two new fact cards (Regions and Availability Zones, Trusted Advisor), four updated,
    and the EC2 card corrected (a bastion host has a public address).
  - 862 tests pass offline in both modes. ESLint, Prettier and `tsc` pass on Simon's
    machine. Played through in headless Chromium to three stars, with no console errors.
- **Session 3, continued: Levels 5 and 6 in Frankfurt's identity (ADR 0040, 7 December
  2026, with Simon).**
  - Level 5: Hannah and Jonas are named in the ticket queue for Lena's signing; the
    opening fits the narrator's box; the task step recalls Trusted Advisor; the fleet's
    settings are stated as requirements, with the numbers in the hint.
  - Level 6: day three, with Lena, Hannah and Jonas checking bookings. Spreading the fleet
    and chaining the database's security group are goals now; Multi-AZ stays explained.
  - A test keeps each chapter's cast, and a returning Cloudling's name and role, the
    same. 865 tests pass offline in both modes. Played in headless Chromium: Level 3 to
    its results, then "Next level" and the flight to Frankfurt; the openings and first
    flights of Levels 5 and 6. No console errors.
- **Session 3, continued: resting kites held low (8 December 2026, Simon to judge).**
  - A Cloudling's kite rests beside its shoulder on a short string, instead of above its
    head, so the third Cloudling's kite no longer hides the Internet Gateway's label:
    `KITE_REST = { right: 32, up: 62 }` in `src/game/layout.ts`. To switch back, set it
    to the old `{ right: 22, up: 92 }`: every resting kite (named Cloudlings and the
    crowd) reads it.
  - The ground's label moved with it: "Ground – / the internet" in two lines at the
    left margin, below the bands' labels. It was one line, right-aligned at
    `SKY.right - 10, SKY.horizonY + 12`, where a lowered kite in the seventh place
    covered it.
  - Checked in headless Chromium screenshots (Levels 4, 5 and 9 at rest, and a launch);
    865 tests pass offline.
- **Session 3, continued: overlapping rules (ADR 0041), and the network ACL quota (8
  December 2026).**
  - Simon found Level 9's least-privilege star asking him to remove edge-acl's rule 200
    when his broad rule was numbered 129. The scoring counted only the rule that decided
    each kite; it now counts every rule or statement that would have let a friendly kite
    through on its own (`TraceStep.allowedBy`), so the same traffic earns the same
    verdict at any number and in any order.
  - New: a network ACL rule open to anywhere is too wide when everything it lets through
    stays inside the VPC (closing a Level 7 path to three stars with inbound ephemeral
    open to the internet); every finding names its rule; rules that only repeat another
    are tidy-up notes at no cost (`src/engine/tidy.ts`), shown in the star panel and on
    the results card.
  - Simon's Level 9 played through headless with rule 129: three stars and the note
    about rule 200. Every reference solution still earns three stars, with no findings
    and no notes.
  - The network ACL card now gives AWS's default quota, 20 rules each way counting the
    final `*` rule (raisable to 40), and the game enforces it: the editor refuses a
    twentieth numbered rule, and the validator reports more.
  - The fact cards were audited against the features on the first page of the Amazon VPC
    docs; the proposal for more cards and a guide is in `docs/LEVEL_PLANS.md` ("Part 3"),
    awaiting Simon.
- **Session 3, continued: VPC cards (9 December 2026).**
  - Four new fact cards, each offered in a level's results and linked from its narration:
    Subnet (Level 2; also the subnet card's "What is this?", which used to open the route
    table's card, now linked from the route table section instead), Public IP addresses
    (Level 4, where the hooded Cloudling aims at the NAT Gateway's public address; Level
    9's bastion host), VPC Flow Logs (Level 7's wrap) and Interface endpoint (Level 9's
    NAT step, as the way a real account can skip the NAT Gateway).
  - Two cards longer: the VPC card (one Region across its zones; the default VPC in every
    Region), offered in Level 1 and linked from its first step (no level offered it
    before, and nothing opened it); and `concept-cidr` (the private ranges AWS
    recommends; ranges that must not overlap with networks to be joined).
  - Level 1's first step now says the VPC is "your own part of the AWS network", not
    "region", so it does not blur with an AWS Region.
  - Which services may have cards in the guide, and which may not, is recorded in
    `docs/LEVEL_PLANS.md` ("Part 3"); the guide's name is still open.
- **Session 3, continued: the bucket spans its column (9 December 2026, ADR 0042).**
  - Simon: Level 4's bucket "needs to span the full height of the sky, like its namesake
    cloud. Only in the level with 2 buckets does the pixel size of the cloud need to
    change." A lone bucket is now the tall cumulonimbus in every level (Levels 3, 4, 8, 9
    and 12), at the top of its column; Level 11 alone uses the paired art, from the start.
  - Where a bucket stands above a weather station (Levels 4 and 12), CloudWatch's readout
    moved onto a board beside the post; Levels 5 and 6 keep it in the open sky. Level 12's
    origin link now rises to the bucket's side.
  - Checked by drawing each sky at chosen minutes of its crowd in headless Chromium
    (Level 4's first flight; Level 12's alarm, Spot shortage and app failure; Levels 5, 9
    and 11 for comparison), and in `tests/game/s3Column.test.ts`.
- **Session 3, continued: Trusted Advisor's advice in Level 4 (9 December 2026, ADR 0043).**
  - Simon, on step 10: "Two of those suggest autoscaling fixes but there is no autoscaling
    option in the menus and the alb is locked on this level." The low-utilization advice
    named only stopping, terminating and Auto Scaling, none of them open in Level 4, and
    not the smaller size the level wants; the zone-balance advice didn't say how to place
    a server yourself.
  - The low-utilization advice now names a smaller size as well, from the check's own
    description and Cost Optimization Hub's Rightsize. Under the advice, while a check
    isn't green, the report shows what the level offers of it ("In this level:", from the
    new `advisorNotes` field): no Auto Scaling yet; the fair needs both servers, so their
    size is what can change; drag a server into the other zone's private subnet, where AWS
    would launch a new instance (SIMPLIFICATIONS row 103).
  - Checked in `tests/ui/advisorAdvice.test.ts` (a Trusted Advisor level without Auto
    Scaling must note each check that names it), with the engine's advice and the new
    field's validation tested, and the report seen in headless Chromium after Level 4's
    first flight. 905 tests pass offline.
- **Session 3, continued: clouds go back to the tray (9 December 2026, ADR 0044).**
  - Simon: "On level 4 when I remove the nat gateway from the sky I want to be able to
    pick it up and drop it back on the side panel ... i want to provide that option to
    other levels too ... If you remove them from the sky then they lose whatever settings
    you have configured and return to their defaults that were in place at the start of
    the level."
  - Any cloud the player may take out (placed from the palette, or in `removableIds`, not
    locked) can now be dragged onto the tray on the left, which lights up and says what
    letting go does. The tray now holds each removable cloud of the starting sky once it
    is out, as it was at the start; a palette cloud already went back with the palette's
    settings. What pointed at the cloud (a route, a load balancer's targets) stays gone.
    The card keeps its button, with a line under it about the tray; warnings and refusals
    work the same for a drop.
  - New `src/levels/tray.ts` and `src/game/trayDrag.ts`; validation of `removableIds`;
    Level 4's last hint mentions the drag. Three new test files; the drags played in
    headless Chromium in Levels 1 and 4. 928 tests pass offline.
- **Session 3, continued: Simon's cloud correspondence (10 December 2026, ADR 0045).**
  Ahead of his first cloud pictures: the Internet Gateway is now stratus and the load
  balancer stratocumulus (`GENUS_OF`; manifest entries `cloud.stratus.internet-gateway`
  and `cloud.stratocumulus.load-balancer`; asset list regenerated). The S3 bucket stays
  cumulonimbus and an EC2 instance altocumulus; Auto Scaling fleet cloudlets will name
  his EC2 picture once it is in `public/art/`. The NAT Gateway stays stratocumulus, and
  cumulus now carries no service: Simon to decide.
- **Session 3, continued: Simon's first clouds (10 December 2026, ADR 0016 addendum).**
  His Internet Gateway (a gate in low mist), load balancer (a balance in a broad sheet)
  and EC2 instance (a server rack in its cloud) are in `public/art/`; Auto Scaling fleet
  cloudlets name the EC2 picture. All three were drawn wider than their boxes, so each
  was trimmed and fitted inside its box without stretching. His S3 bucket waits on his
  choice: its PNG had a painted checkerboard, now cut out, and it is far wider than the
  S3 column (its own shape fills half the column; stretched, the whole). The About text
  now says the start screen and the first few clouds are final art. Seen in headless
  Chromium in Levels 1, 4, 5, 9 and 12.
- **Session 3, continued: Simon's S3 bucket (10 December 2026).** Its PNG had a painted
  checkerboard; it was cut out along the drawing's dark outline, and every effect (the
  bands' blue, gold sunlight, the white burst, red with smoke, grey) then followed the
  cloud, checked in headless Chromium. Simon chose to let it stretch to fill its column;
  Level 11's two buckets name the same picture.
- **Session 3, continued: Felix in the storm (10 December 2026, ADR 0046).**
  - Simon: "I want to give Felix something to do on level 6, that is more interesting
    than the anonymous cloudling. that way the couple we introduce on level 4 join the
    couple from level 5 and all 4 German cloudling characters are present in level 6."
  - Felix, the Hamburg poet from Level 4, takes the anonymous regular's place. He checks
    his reading at minute 10, two minutes after AZ a fails, through the sky as the storm
    has left it: a new `atMinute` on a population kite, flown by `simulateCrowd` on that
    minute's live scene. His trace meets each of the three fixes in turn, and his words
    after a flight follow his kite (a regular's `saysAfter` now works once a crowd run
    has landed). Lena, Hannah and Jonas fly at minutes 2, 4 and 6, before the storm:
    their traces are unchanged, but no longer say the database answered in AZ a in a run
    where AZ a went down without saying when.
  - Minute 11 was tried first; the first run stops after minute 10 (ADR 0015), so a test
    now holds every timed kite inside the minutes each run plays. Narration steps 1, 2, 6
    and 7 and both hints point at Felix; Level 5 is unchanged. 942 tests pass offline.
- **Session 3, continued: Professor Oktas (10 December 2026, ADR 0047).**
  - Simon: "He is called Professor Oktas. I have put an image in verify logs. Just one
    image for now. Please implement. There should be a small icon next to the text in the
    steps banner. Speech bubble when you click on him. I agree with the nudges fade plan".
  - His picture replaces the narrator's placeholder circle, whole, at 68 × 54: the widest
    that leaves every step's words as they were in the window.
  - On the 35 steps that wait for the sky he can be clicked. His bubble says what's done
    ("So you've a, b and c.") and then, as the levels go on, tells (Levels 1–3), points
    ("Check the web fleet's subnets.", 4–9) or asks "What else do you need to do?"
    (10–12). Every level states how he answers, every such step has his lines, and the
    validator and level tests hold them to it.
  - Level 11's function step and Level 12's distribution step now write their goals as
    their parts, so he can say which settings are done; a test shows each is the same
    test as before. 962 tests pass offline.
  - Then, Simon: "get rid of the X to close to speech bubble. instead it closes if you
    click anywhere on the bubble or on the professor himself". The bubble has no close
    button now; Escape still closes it.
- **Session 3, continued: Level 1's instances (10 December 2026, ADR 0048).**
  - Simon: "It allows port 80 traffic from anywhere, which is a security risk. If any
    attacked were to compromise anything inside the vpc then it could move laterally and
    connect with those servers. Using 0.0.0.0/0 is always a red flag in security audits."
  - `ec2-app-sg` lets in HTTP 80 from `alb-sg` alone, from the start; `alb-sg` is in the
    starting sky, worn by nothing until the load balancer is placed; step 2 says so, and
    why. An audit found no other such rule: the rest are internet-facing load balancers
    on HTTPS, and Level 2's open `ec2-app-sg` is its lesson.
  - Taken out of the sky, the load balancer leaves `alb-sg` behind with its rules, as
    AWS keeps a group another group's rule names; the tray's message now says so.
  - A level test now holds every level to it: only an internet-facing load balancer lets
    anything in from anywhere, but for Level 2's starting sky. 970 tests pass offline.
- **Session 3, continued: the weather station's picture (10 December 2026, ADR 0049).**
  - Simon: "It's not just the design but the fact that the clock is dynamic and
    fluctuates according to traffic and ec2 health", then, with his picture: "Please
    substitute for existing art".
  - His station replaces the pencil one, at 52 × 128, whole but for its bell, which is
    cut out to keep swinging. The game finds the dial, the bell and the cups by points
    measured on the painting, and draws the bands, the target's tick and the hand on the
    blank face, and wind round the still cups while kites fly.
  - Level 11's queue moves from the bar beside the post onto the dial. The readout in
    the open sky stands 12 pixels higher, clear of the taller anemometer. 972 tests pass
    offline.
- **Session 3, continued: cloud types (10 December 2026, ADR 0045 addendum).** Simon:
  "cumulus for the nat gateway is a good idea. cirrus for roles and cognito is good." The
  NAT Gateway is now `cloud.cumulus.nat-gateway`, so each of the ten genera has a
  service. Simon is generating the remaining cloud pictures in groups of five, from
  prompts given in the chat, and has his own Cognito picture.
- **Session 3, continued: the first service clouds (10 December 2026, ADR 0050).**
  - Simon: "Ok they are there. Now complete the substitutions". His NAT Gateway (a PO
    box, his idea, in place of the turnstile), IAM role, RDS database, WAF net, KMS key
    and Cognito user pool replace their placeholders, fitted inside their boxes without
    stretching, as the first clouds were. No box or position changed.
  - The Auto Scaling group's tray picture is three of the EC2 instance's cloudlets.
  - The tray now keeps each cloud's shape instead of stretching every icon to 60 × 30,
    the cloud being dragged is its picture, and the key drawn in code on the KMS key's
    veil goes once its painted key is there.
  - The art README now says the sky is drawn at 1280 × 720 and enlarged to the window,
    so pictures drawn at twice their size don't show the extra detail yet. 976 tests
    pass offline.
- **Session 3, continued: the second service clouds (10 December 2026, ADR 0051).**
  - Simon's Session Manager (a blank terminal window in a mackerel sky), EFS mist, EBS
    wisp, and SNS and SQS rain clouds replace their placeholders.
  - He gave the EFS mist filing cabinets instead of the prompt's sheets of paper. The
    mist is drawn as long as both zones, so the cabinets were painted out of it and one
    cut out: the mist stretches, and cabinets stand in it at their own proportions
    wherever its labels leave room, four in Level 10 and two in Level 11.
  - The EBS wisp's box is 40 × 26, the picture's shape, centred where the old box was,
    so its caption stays clear of its instance's. 981 tests pass offline.
- **Session 3, continued: dropping the file system in the middle (11 December 2026, ADR
  0007 amendment).** Simon: "If you have an object like efs which bestrides both subs
  then dropping it in the middle should work". Let go between Level 10's private
  subnets, the file system went back to the tray. Its zones now meet halfway across the
  gap, so it can be dropped anywhere across them; the nearer subnet lights up and gets
  its first mount target. Checked in headless Chromium at nine points across the band,
  the middle included. 983 tests pass offline.
- **Session 3, continued: emblems keep their colours (14 December 2026, ADR 0052).**
  Simon: "Ok good idea to cut things out and preserve colour." A cloud's coloured emblem
  is cut out of its picture into a layer drawn over the tinted cloud in its own colours;
  only grey and red tint it. The KMS key is brass again, matching its gold halo. Next:
  the Lambda function's yellow bolt, in Simon's redesign (a thick lightning bolt in the
  shape of a lambda), with the rest of the last five clouds and the N. Virginia and
  Frankfurt backgrounds. 984 tests pass offline.
- **Session 3, continued: the last service clouds and the first landscapes (15 December
  2026, ADR 0053).** Every service now has Simon's art: Lambda's yellow bolt and
  CloudFront's lanterns as emblems, DynamoDB's cubes, Route 53 as his New York phone
  booth at a crossroads, and the alarm plate in cream and brass, untinted like the
  station. His N. Virginia (spring, cherry blossom) and Frankfurt (deep autumn, from the
  south bank of the Main) paintings are cut into each Region's skyline and ground, the
  painted sky fading into the game's, whose colours for those two Regions now come from
  his paintings. 984 tests pass offline.
- **Session 3, continued: the ground's label, and pictures on the cards (16 December
  2026).** Simon: "Remove the label for ground - the internet. We will create an
  introductory screen (skippable) after pressing start, where Professor Oktas explains
  the game and its design". The label is gone. Every fact card about something with a
  picture now shows it at the right of its title, 20 pixels tall, in the tray's blue
  (`factCardArt` in `src/ui/panels.ts`); a dead-letter queue shows the SQS cloud,
  CloudWatch the weather station, EFS its filing cabinet. The VPC, subnets and ideas
  have none. 988 tests pass offline.
- **Session 3, continued: kites fly as far as their connections (16 December 2026, ADR
  0054).** Simon's redesign of the rain, prototyped on Level 1 only ("For now let's just
  focus on one prototype level"). A green kite flies to the load balancer and holds on
  there, since the load balancer ends its connection. Droplets carry the request on to
  an instance and the answer back. The answer rains from the load balancer through the
  Internet Gateway to the horizon, and a second later a shower falls on that Cloudling
  alone, who cheers in it. The red Cloudling stays dry, its kite on the ground. Once the
  run has landed, the green kites are still up. Every other level plays as before. The
  sound and music plan agreed the same day is in the handover. 997 tests pass offline.
  After the first cut, Simon: "It's very good". The rain from the load balancer and the
  gateway is now faint rain in the distance, thinner than the shower on the Cloudlings.
- **Session 3, continued: Lambda for titles (17 December 2026, ADR 0055).** Simon: "The
  feel of the game has changed so I want to change the retro font we use for titles to
  this free one". Titles are set in GGBotNet's Lambda (SIL Open Font License 1.1),
  shipped whole beside its licence, in place of Press Start 2P. They are a quarter
  larger, because Lambda's capitals are smaller for its size. 1000 tests pass offline.
  Then, after seeing it, "a mixture of both": Press Start 2P again for the game's name and
  the menu's "Play" and "Choose a level"; Lambda for the rest, the level's name in the
  title bar now larger than the panels' tabs.
- **Session 3, continued: watercolour landscapes and São Paulo (17 December 2026, ADR
  0056).** Simon's watercolour versions of the N. Virginia and Frankfurt landscapes and of
  the start screen, and his first São Paulo landscape, painted from the summer prompt:
  Ibirapuera Park's lawn, flame trees and palms, the Oca's dome, the city's towers and
  radio masts in a heat haze. The landscapes are cut as before, each skyline layer as
  tall as its highest landmark plus its fade (135, 200 and 175 pixels), and the game's
  sky takes their colours, now blue. The start screen's figures are within 1.3 pixels of
  where they were, so the Start button stays. Tokyo is the last Region drawn in code.
- **Session 3, continued: the Cloudlings of Levels 1–9 (22 December 2026, ADR 0057).**
  Simon's sixteen character sheets: the hooded Cloudling, N. Virginia's three, Lena,
  Felix, Hannah, Jonas, two visitors to the book fair, and São Paulo's six. Each pose is
  cut out as its own picture, all scaled alike so a standing figure is the placeholder's
  58 pixels. A Cloudling now has a look of its own (`look` in its levels), drawn in its
  own clothes, without the Region's costume; the crowds of Levels 4–6 are the two
  visitors (`crowdLooks`). A cheer painted in mid-air is bounced in code; Jonas's, the
  male visitor's and Gabriel's are not. Found on the way: the note of 22 December was
  wrong that Level 12 never gives its anonymous Cloudling a pronoun (it calls him Kenji),
  and a stale known issue said pictures were never loaded. 1014 tests pass offline.
- **Session 3, continued: taller Cloudlings, with shadows, and Akane (23 December 2026,
  ADR 0058).** Simon: "make them 72 pixels tall"; a crowd from 58 pixels ("short women
  or children") to 80 ("tall men"); "a small spot of shadow underneath them" by each
  Region's light, gone at dusk and night; and Level 12's anonymous Cloudling named Akane.
  Every sheet is cut again, to its character's own height (the visitors 66 and 70); the
  placeholder is scaled to match; the speech bubbles' tails, the click area and the rain
  on a Cloudling follow the height. Six more book-fair faces are prompted, 58 to 80
  pixels tall. Open for Simon: whether Akane is Level 10's stranger, as Level 12's
  narration says. 1020 tests pass offline.
- **Session 3, continued: faces in the speech bubbles (23 December 2026, ADR 0059).**
  Simon's note of the night before, done: a portrait cut from each sheet for every pose,
  100 pixels tall, in a bigger bubble; the face follows the last flight and the level's
  end; every Cloudling has words after a flight and at the end (94 new lines). The
  bubble opens at any click on its Cloudling, closes at the next click anywhere, and
  dissolves after five seconds. 1035 tests pass offline.
- **Session 3, continued: Tokyo painted, and the last Cloudlings (23 December 2026, ADR
  0060).** Simon's last batch: twenty sheets and Tokyo by day and by night. Tokyo's six
  studio artists, Akane (hood up, then down: a sheet of four poses, cut as two looks, her
  look changing with a turn at the night), Tokyo's hooded stranger, six faces for Level
  12's crowd and six more for the book fair's. A cheer with a foot on the ground is not
  bounced; portraits only for the Cloudlings who fly kites. Tokyo's day is its skyline
  and ground; its night painting, warped onto the day's and its moon moved out from under
  the top bar, fades in over the day as Level 12's clock runs, in place of the night drawn
  in code. The flat-cap visitor's newspaper relettered Frankfurt Today, at Simon's request.
  Found on the way: the cutter could make a picture a pixel too tall (1274 × 120 / 1274 is
  a hair over 120). 1036 tests pass offline.
- **Session 3, continued: every kite as far as its connection, and a proper reset (23
  December 2026, ADR 0061).** Simon, on Level 7: green kites flew to the private servers,
  not the load balancer, and Reset level left the attackers inside, laughing. The first was
  ADR 0054's rule, still on Level 1 alone: now one rule for every level, with CloudFront,
  Session Manager and the bastion host ending connections as a load balancer does. The
  second was a list the sky view kept to itself: now the store counts each go at a level,
  and the sky and the screen forget everything when it changes. Found on the way: an
  attacker's kite vanished once inside, two in one server overlapped, and the rain drew
  together into hatching after a while. 1058 tests pass offline.
- **Session 3, continued: demeanours by the last flight, crowds rained on, and a city in
  front of the clouds (23 December 2026, ADR 0062).** Simon, on Level 10: one change to a
  security group changed every Cloudling's pose before a kite had flown. Now a pose, a
  bubble's face, a landed kite and a landed crowd stay as the last flight left them until the
  next one, and an attacker's string snaps as that flight begins, not when the hole is
  closed. The crowds of Levels 4, 5, 6 and 12 get the new showers. Each skyline's buildings
  and trees are cut out and drawn over the clouds, with the internet gateway showing faintly
  through. Tokyo's darker bucket was not Tokyo's: a locked cloud is drawn softer, and its
  bucket is not locked; every bucket is that soft now. Found on the way: a bubble's face
  cheered a second before its Cloudling did, and Level 12's evening cut-out was painted again
  for almost every frame. Then, from Simon on the night: "The tower is a wobbly mess". ADR
  0060's warp had bent it; the night is his painting again, only scaled and placed, and the
  evening's cut-outs are a stencil for the backdrop, which took away a pale outline round the
  buildings halfway through the fade. 1112 tests pass offline.
- **Session 3, continued: Level 12's step 14 (24 December 2026).** Simon could not pass it,
  with every setting right and the script and the flood getting in: the web ACL was
  associated with the load balancer only if it was dropped in second. It dates from Level 7,
  whose load balancer is there from the start; Level 12 lets either go first, and since ADR
  0044 the load balancer can go back to the tray. Now either order associates them
  (ADR 0044's addendum), tested in all six orders of the front door's three clouds. Noticed,
  and left as it is: once `seats` has its failover record, a load balancer with no healthy
  target sends red kites, like everyone, to the public back-soon page, and the sky shows them
  as having got through. 1119 tests pass offline.
- **Session 3, continued: a booking needs the booking app, and Professor Oktas speaks up (24
  December 2026, ADR 0063).** Simon found what had held him on Level 12: `seats` pointed at
  the preview, where the script and the flood were answered with index.html and counted as
  having got in, and Aoi's booking as made. The web ACL's association, fixed just before, was
  a different fault. A booking is now a form (POST), which a distribution refuses, and an
  application has none of the preview's files. And, as he asked, Professor Oktas says which
  setting to look at once three flights in a row have had something wrong, worked out from the
  flight against the level's own solution. This also settles what the entry before this one
  left as it was: a red kite sent to the back-soon page no longer shows as having got through.
  1148 tests pass offline.
- **Session 4: speech bubbles clear of the logs (24 December 2026, ADR 0064).** Simon's note
  of the night before. The bubble moves aside for an open log and points back to its speaker,
  under the log and over the heads between; the log stops above the speaker's head. The note
  had it that a crowd level's regulars stand elsewhere: they don't, so they are covered too.
  1153 tests pass offline.
- **Session 4, continued: everyone faces the middle (24 December 2026, ADR 0065).** Simon's
  idea, for variety: whoever stands right of the middle of the ground is drawn turned round, in
  every pose, with their string, kite and face in a speech bubble. The visitor reading
  Frankfurt Today, the only one with words on him, is always on the left. Found on the way:
  with Level 7's two attackers face to face, the flood's extra kites covered the other's kite,
  so they climb above their flyer's hand until they fly. 1173 tests pass offline.
- **Session 4, continued: a crowd of different people (24 December 2026, ADR 0066).** Simon's
  idea: a garment of each anonymous Cloudling dyed in the sheet, folds and ink kept, in four
  other colours or so; the Tokyo teenager's blue hair too. Nobody on Level 5 (40 people) or
  Level 12 (36) is there twice now. Found on the way: the golden ratio put doubles as little as
  30 pixels apart, so a place now goes to whoever's double is furthest from it. 1186 tests
  pass offline.
- **Session 4, continued: São Paulo's own hackers (24 December 2026, ADR 0060's addendum).**
  Simon's two sheets cut and put into Levels 7, 8 and 9, their faces in their speech bubbles,
  and the words of Levels 8 and 9 changed to fit. The kites, the last effects and the flight
  map are prompted. 1187 tests pass offline.
- **Session 4, continued: the last of the painted art (24 December 2026, ADRs 0067 and 0068).**
  Everything Simon painted that evening is in: fourteen kites and twelve shades, dealt out like
  the crowd's clothes; the bell jar and the glass pipe, which show Block Public Access and the
  gateway endpoint for as long as each is there; lightning, smoke, mist and ribbon; the world map,
  its four cities pinned by hand, and the plane; Professor Oktas pointing and pleased. Found on
  the way: the kites' tails covered the load balancer's name, the network ACL's ribbon was far too
  heavy at its painted size, and Level 11's pipe ran under Cognito's caption, so its own is
  lettered on the glass. 1235 tests pass offline.
- **Session 4, continued: a quieter world map (24 December 2026, ADR 0067's addendum).** Simon's
  less saturated version of the same painting. Its coasts match the first one's at all four
  cities, so the pins are unchanged. 1235 tests pass offline.
- **Session 5: the first recorded sounds (28 December 2026, ADR 0069).** Eleven effects played on
  notes from VCSL and VSCO 2 CE (CC0) by `tools/sounds/make.py`, all in B flat major. New sounds for
  taking a cloud out, for the bell jar and for three stars; the woodwind now only for the setting a
  step asked for. 1243 tests pass offline.
- **Session 5, continued: a slow first load (29 December 2026).** Simon waited over a minute for the
  first page after `npm run dev`. On his machine the same server then loads everything in 1.2
  seconds, so the wait is something that happens once, and its cause is not known. Two things that
  could only make it worse are gone: the start screen's painting was the 260th of 455 pictures
  asked for and is now the first (`turnOf` in `src/game/art.ts`), and Vite no longer watches
  `verify-logs`, 518 MB. If it happens again: does the terminal say "ready", and is the page blank
  or only missing its pictures? 1244 tests pass offline.
- **Session 5, continued: Professor Oktas has the last word (29 December 2026, ADR 0070).** The
  results no longer open over his lesson: his button opens them. After that he answers every flight,
  with Simon's "Ah, I see you're a perfectionist!" and "Outstanding work!". The advice about missing
  stars moved out of the last steps of Levels 6 to 12 into two new lines per level. Level 2's three
  long steps were shortened, so nothing he says has to be scrolled. Found on the way: the
  Cloudlings' closing lines in Levels 4 to 12 waited for a second flight. 1307 tests pass
  offline.
- **Session 5, continued: no victory before it is won (29 December 2026, ADR 0071).** What playing
  Levels 5 to 11 to the end turned up, put right. Professor Oktas closes a level only after a flight
  that completed it, and the validator now refuses a level that ends any other way. Level 10 gains a
  last lesson, the load balancer's own way out to Cognito. Level 5's yellow streaks were rays on
  too large a circle, and its two blue dots were traffic drawn after the flight's clock had
  stopped. Captions keep clear of one another, and are pale after dark. 1340 tests pass offline;
  Prettier, the type check and ESLint are clean on Simon's machine.
- **Session 5, continued: the foot comes down (29 December 2026, ADR 0062's addendum).** Simon's fourth
  pose for the hooded Cloudling, Tokyo's stranger and São Paulo's two hackers. They stamp three
  times and are left standing on both feet. The stamping and standing pictures are matched at the foot
  they stand on, so it doesn't slide. 1345 tests pass offline.
- **Session 5, continued: Professor Oktas shows you round (29 December 2026, ADR 0072).** Level 1 opens
  on a dark screen with him in the middle, large, going through each part of it, and he stays above
  the player's first steps until the load balancer. Three new steps teach opening and closing a
  window, and the steps are no longer counted. 1360 tests pass offline.
- **Session 5, continued: what a break-in leaves behind (29 December 2026, ADR 0073).** Two steps and a
  Cloudspotter card in Level 7 on incident response, told only to a player whose defences came too late.
  The attackers' own lines no longer deny what they did, and Level 8's auditor was called in after it.
  Found on the way to Camila's thirteenth check: marks 7 and 13, 2 and 14, and 3 and 6 stood on one
  another. 1382 tests pass offline.
- **Notes, 30 December 2026.** Simon played Level 1 with the tour: "exactly what I had in mind". Two
  ideas recorded, nothing built: Professor Oktas greeting the player in each new Region, and
  Cloudspotter cards to collect.
- **Session 5, continued: cards to collect (30 December 2026, ADR 0074).** The fact cards became playing
  cards with a picture side and a side of words, collected by opening them and kept in a deck on the menu.
  Six new ones are hidden, in other cards' small print and in two logs. The test of the 20-pixel picture
  beside a card's title went with that picture; the one in its place holds every card to a large one.
  1392 tests pass offline.
- **Session 5, continued: somewhere to look (30 December 2026, ADR 0074's addendum).** Ten more hidden
  cards, in third hints, results and Professor Oktas's words after three stars, and a line in the results
  saying how many a level still hides. Hints stay on offer once a level is done. Prompts for twenty card
  paintings given. 1396 tests pass offline.
- **Session 5, continued: Simon's card paintings (30 December 2026).** Twenty, each fitted to its card and
  nothing else done to it. Two cards gained a line about their picture: VPC peering, that nobody lays a
  cable, and Traffic Mirroring, what the tag and the red light stand for. 1396 tests pass offline.
- **Session 5, continued: loose coupling (30 December 2026).** A seventy-first card, hidden in Kaito's log in
  Level 11. "WORKLOAD LOCAL ROUTE" painted out of the route table card, and a line on the Site-to-Site VPN card
  about its two tunnels. The reward and saved progress noted. 1396 tests pass offline.
- **Session 5, continued: seventy-two (30 December 2026).** "Serverless compute", hidden low on the Lambda card, so
  that the cards fill eight pages of nine. The card book and the reward written up as notes. 1397 tests pass
  offline.
- **Session 5, continued: the last two paintings (30 December 2026).** "Loose coupling", on the beach, and
  "Serverless compute". No card has a stand-in now. 1397 tests pass offline.
- **Session 5, continued: no underwritten cards (30 December 2026).** Simon asked for more on "Roles, not keys", and
  for every card to fill its back. 23 of the 72 fell short, the shortest at a third of the space. All were filled
  out, with their heights measured in the browser before and after (553 px at least, in a window of 512), and a test
  holds new cards to it. 1398 tests pass offline.
- **Session 5, continued: the rain ends the flight (31 December 2026, ADR 0075).** From Simon's playtest of Level 4.
  Its flights take 4.2 s instead of 11.5 s, with one shower. The verdict comes two seconds after the landing in
  every level. Visitor A and Visitor B stand there from the start with a question each, and three new portraits
  were cut for Visitor A. 1402 tests pass offline.
- **Session 5, continued: a welcome to each Region (31 December 2026, ADR 0076).** Professor Oktas opens Levels 4, 7
  and 10. Level 4's banner lost two steps to him and has ten. Simon's paintings for "Chaining security groups" and
  "Trusted Advisor" are in, with a line on each card about its picture. 1409 tests pass offline.
- **Session 5, continued: the opening (31 December 2026, ADR 0077).** Twelve clicks with Professor Oktas, in his office
  and at the airfield, and a flight from England into Level 1. "continue..." on the start screen for a player with
  progress, and a line saying that the game is independent of AWS. The pictures are stand-ins until Simon's come.
  1420 tests pass offline.
- **Session 5, continued: he daydreams by his server rack (31 December 2026, ADR 0077).** Simon's notes on the opening.
  Three more clicks between the guide and the airfield, with a mantelpiece clock that runs on and strikes. The start
  screen's line about AWS is white text on the painting. Professor Oktas says "North Virginia". 1423 tests pass offline.
- **Session 5, continued: Simon's office (31 December 2026, ADR 0077).** His three paintings of the room are in. The
  professor turns in his chair, the camera goes in to a close-up at his desk, and comes out again for the four cities on
  his four screens. He greets the player only once he has turned round. 1426 tests pass offline.
- **Session 5, continued: the close-ups and the open guide (31 December 2026, ADR 0077).** Simon's six paintings. The camera
  goes in from the wide shot to the close-up without a jump. In the wide shot he now has the close-up's face.
- **Session 5, continued: the server rack (31 December 2026, ADR 0077).** Simon's painting, cut to 16:9, with the game's own
  hands on the clock on top of it, at the painted angle. The two screens in sight still show their cities. Dreamy and alarmed came the same
  evening. His guide, which falls behind his words in the painting, is thrown in the air by the game instead.
- **Session 5, continued: the new Professor Oktas in the levels (31 December 2026, ADR 0077).** Gemini kept giving back the
  old face, so he is cut from three of Simon's paintings of the opening, with an ink line round him again, and put in the
  cloud of the first pictures. Idle has his hands clasped, pointing is from the four screens, pleased is his welcome.
- **Session 5, continued: the jet and the airfield (31 December 2026, ADR 0077).** Simon's five paintings, which finish the
  opening. The professor asks us aboard from the doorway, the jet taxies off and takes off in the distance, and the same
  jet makes the flights between Regions. A finger that the first cut of him in his cloud had lost is back.
- **Session 5, continued: hidden cards in the results (31 December 2026, ADR 0074).** "Cards from this level" gains each
  hidden card as it is found. Simon had found four from the VPC card and seen none of them there. 1429 tests pass offline.
- **Session 6: one route, two subnets (1 January 2027).** Simon changed private subnet B in Level 4, and the objective was met
  for A. Professor Oktas now says why, and that subnets often have a route table each; so does the gateway endpoint's
  card. A subnet's card says that a shared table or network ACL changes both. 1430 tests pass offline.
- **Session 6: the endpoint belongs to the VPC (1 January 2027, ADR 0068 item 8).** The gateway endpoint's pipe started
  at private subnet B, as if it were B's. It starts at the VPC's border now, and each private subnet whose route table
  uses it says so. The collars are half as wide. Levels 4 and 11. 1431 tests pass offline. The drops of an upload from
  subnet A still fly straight to the pipe, across B: Simon is happy with that, since they are seen to travel.
- **Session 6: first come, first served (2 January 2027, ADR 0078).** Simon found Level 5's first flight chaotic: kites
  that had got through fell and rose again, and the rain came in bursts. A kite that connects now stays up, and it rains
  for as long as it does: a shower for the first four, a deluge when there is no more room, a shower again as they
  leave, and a dry sky before step 2. Levels 6 and 12 follow the same rules. 1434 tests pass offline.
