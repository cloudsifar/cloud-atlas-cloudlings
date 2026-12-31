# Writing a level

A level is one JSON file in `levels/`. It contains no code. The type that describes it
is `Level` in [`src/levels/schema.ts`](../src/levels/schema.ts); that file is the
reference, and this guide is the tour.

## The quick way

1. Copy the level closest to what you want, e.g. `levels/03-the-rain-store.json`, to
   `levels/04-skyway.json`. Change `id`, `slug`, `title`, `concept`.
2. Import it in [`src/levels/loader.ts`](../src/levels/loader.ts) and add it to the
   `LEVELS` list. Ids must run from 1 with no gaps.
3. Run the tests (`npm test`). The level tests pick the new file up automatically and
   tell you, by field name, what is wrong.

## Pacing: a level is not a race

Simon's lesson from Level 5 (25 November 2026), for every level from here on: **leave
enough time between events for the player to see each one, work out what it meant, and
read the cards.** A level could be completed in ten seconds. It should instead invite
the player to linger: let the run play out, watch the cause and its effect, and open
the clouds' cards before and after.

In practice:

- **One thing at a time.** Space events so each has finished, and its effect is visible,
  before the next begins. In Level 5, groups arrive four minutes (5 s) apart, so the
  dial can climb, the bell ring, instances launch and the dial fall back in between.
- **Show cause, then effect.** The thing that happens (a group arrives, an Availability
  Zone fails) comes first; its consequences (CPU rises, the alarm rings, the fleet grows)
  follow visibly, a moment later, in the order AWS does them.
- **Slow is fine.** A minute lasts 1.25 s on screen (`TICK_DURATION`), and a crowd run
  about 30 s. Minutes in which a storm's story happens (a zone fails, a database fails
  over, a group replaces what it lost) play three times slower, automatically
  (`heldMinutes` in `src/game/crowdPlayback.ts`, ADR 0014); Level 6's storm takes 15 s. Start with a calm stretch, so the player sees the normal working state
  before anything changes, and end with one, so the final state can be read.
- **Make every change readable without the animation.** CloudWatch's log in the side
  panel, the captions on clouds and the trace say in words what the sky showed, for a
  player who missed it or wants to check.
- **Invite reading.** The first narrator step can say the cards are worth opening before
  the first run. The results card waits until the run has played out (ADR 0009).
- **Do not make the player wait for nothing.** Once a crowd run has settled with nothing
  answered and nothing left to change (a storm took everything down), it ends two
  minutes later, on its own, and the narrator moves on (`playedTicks`, ADR 0015). Simon,
  25 November 2026: "after the kites drop to the ground the simulation is over anyway".
- **Fit the narrator's box.** It shows three lines of text and the step count, about 340
  characters; a longer step scrolls, and a player may never see its end. A last step
  that tells the player how to earn a missing star must fit.

## Fields

| Field                            | What goes in it                                                                                                                                                                                                                                                                                                               |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `slug`, `title`, `concept` | Number, file-name slug, display title, one line on what the level teaches                                                                                                                                                                                                                                                     |
| `guidance`                       | `"full"`, `"hints"` or `"minimal"`                                                                                                                                                                                                                                                                                            |
| `professor`                      | `"tells"`, `"points"` or `"asks"`: how Professor Oktas answers when the player clicks him on a step (Levels 1–3 tell, 4–9 point, 10–12 ask; ADR 0047)                                                                                                                                                                         |
| `judgeOutboundRules` (optional)  | `true` from Level 10 on: the least-privilege star judges security groups' outbound rules as well as inbound (ADR 0024). Leave out for earlier levels, which keep AWS's default outbound rule                                                                                                                                  |
| `region`                         | `"us-east-1"`, `"eu-central-1"`, `"sa-east-1"` or `"ap-northeast-1"`: scenery only                                                                                                                                                                                                                                            |
| `azs`                            | `1` or `2`                                                                                                                                                                                                                                                                                                                    |
| `narration`                      | Narrator steps, in order. May be `[]`                                                                                                                                                                                                                                                                                         |
| `initialScene`                   | The scene the player starts from: a complete engine `Scene`                                                                                                                                                                                                                                                                   |
| `lockedIds`                      | Ids of anything the player may not change (resources, security groups, route tables, network ACLs)                                                                                                                                                                                                                            |
| `palette`                        | Clouds the player may add, each written out in full with a fixed id                                                                                                                                                                                                                                                           |
| `removableIds`                   | Optional. Ids of initial-scene resources the player may remove (e.g. `["nat"]`). Taken out, each goes into the tray as it started (ADR 0044). Not palette ids, which are always removable                                                                                                                                     |
| `removalWarnings`                | Optional. A warning shown before the player removes a cloud, by resource id, e.g. `{ "alb": "If you remove the load balancer…" }`. The player chooses Keep it or Remove anyway. Only for removable clouds                                                                                                                     |
| `gatewayEndpoints`               | Optional. `["s3"]` and/or `["dynamodb"]`: offers that gateway endpoint as a route on route cards. It is a route, not a palette cloud                                                                                                                                                                                          |
| `population`                     | The Cloudlings and their kites                                                                                                                                                                                                                                                                                                |
| `crowd`                          | Optional. The usual crowd: `{ loadBalancerId, ip, kitesPerTick, ticks }`. Simulated tick by tick, flown in the sky and shown on the weather station. The named kites in `population` are its regulars. `onlyAsking` (Level 4): how many of them, its last members, make no back-end call; only for a crowd that never changes |
| `crowdLooks`                     | Optional (Levels 5, 6 and 12). Who the crowd's anonymous Cloudlings are: looks, as a kite's `look`, for everyone in the crowd who is not a regular (ADR 0057): in this order while the crowd is small, then each again in another colour, well away from the last (ADR 0066). They say nothing, so need no faces (ADR 0060)   |
| `crowdFrom`                      | Optional (Level 12). The narrator step from which flights play the crowd, its events and the audience; before it, flights are the named Cloudlings alone. Reaching it marks the last flight out of date                                                                                                                       |
| `audience`                       | Optional (Level 12). Viewers of a CloudFront distribution, counted over the crowd's minutes rather than flown (see "The edge" below)                                                                                                                                                                                          |
| `timeOfDay`                      | Optional (Levels 11 and 12). `[{ fromStep, time }]`: the time of day from each narrator step on ("16:00"), for the light over the sky. During a flight with a clock, the clock decides                                                                                                                                        |
| `offersSpot`                     | Optional (Level 12). `true`: the Auto Scaling group card offers purchase options, an On-Demand base and Spot above it                                                                                                                                                                                                         |
| `resizableIds`                   | Optional (Level 4). EC2 instances in the initial scene whose size the player may change on their cards. Cost and room follow the size. Left out, sizes are fixed                                                                                                                                                              |
| `flyOutsideCrowd`                | Optional (Level 4). `true`: during a crowd's flight, the named Cloudlings outside the crowd fly their own journeys too. Left out, they stand with their kites in hand                                                                                                                                                         |
| `trustedAdvisor`                 | Optional (Level 4). `true`: Trusted Advisor checks the sky after every flight, its report in the side panel, for predicate `advisor-checks-at-least`. Needs a `crowd`                                                                                                                                                         |
| `advisorNotes`                   | Optional (Level 4). By check id: what the level offers of that check's advice, after "In this level:" under it while it isn't green. Starts in lower case. Needs `trustedAdvisor`                                                                                                                                             |
| `events`                         | Scripted events on the crowd's timeline: crowd waves and crowd surges (see below); both need a `crowd`. `[]` for levels without                                                                                                                                                                                               |
| `objectives`                     | Goals, each a machine-checkable predicate with player-facing text                                                                                                                                                                                                                                                             |
| `stars.wellArchitected`          | The third star: its text, the predicates that must all hold, and what Professor Oktas says of it: `hint`, where to look for it, and `earned`, what it means (see "Stars")                                                                                                                                                     |
| `hints`                          | One entry per objective, three tiers each                                                                                                                                                                                                                                                                                     |
| `factCards`                      | Ids from `content/fact-cards.json`, offered as small cards in the results                                                                                                                                                                                                                                                     |
| `logCards`                       | Optional. Cards hidden in the Cloudlings' logs (ADR 0074): see "Hiding a card"                                                                                                                                                                                                                                                |
| `footnote`                       | Optional. A line under "What you learned" in the results: see "Hiding a card"                                                                                                                                                                                                                                                 |
| `aside`                          | Optional. What Professor Oktas adds once all three stars are won: see "Hiding a card"                                                                                                                                                                                                                                         |
| `referenceSolution`              | The intended finished scene. Never shown to players; the tests use it                                                                                                                                                                                                                                                         |

Every level is self-contained: it starts from its own `initialScene` and never depends
on another level. To build on an earlier level, copy that level's `referenceSolution`
in as the new `initialScene` and change what the story needs.

## Scenes

`initialScene` and `referenceSolution` are engine `Scene` values (`src/engine/model.ts`).
An RDS database is a resource like any other:

```json
{
  "kind": "rds-database",
  "id": "db",
  "name": "orders database",
  "engine": "mysql",
  "subnetIds": ["private-a", "private-b"],
  "securityGroupIds": ["sg-db"],
  "primarySubnetId": "private-a",
  "multiAz": false,
  "status": "available",
  "encryption": { "kind": "kms", "keyId": null }
}
```

Its subnets are its DB subnet group: private, in both zones, with the primary among
them. Its security group should allow the engine's port (`mysql` or `postgresql`).
`encryption` is `{ "kind": "none" }` (created unencrypted, as in Level 8), or
`{ "kind": "kms", "keyId": null }` for the AWS managed key aws/rds (Level 6's
database), or `{ "kind": "kms", "keyId": "<kms-key id>" }`.

A customer managed KMS key (Level 8) is `{ "kind": "kms-key", "id": "shop-key",
"name": "shop-key" }`: it lives in the high band, and in a palette entry it protects
nothing until the player chooses it. A bucket's `encryption` is `{ "kind": "sse-s3" }`,
`{ "kind": "sse-kms", "keyId": null }` (aws/s3) or `{ "kind": "sse-kms", "keyId":
"<kms-key id>" }`. A role that reads or writes a bucket under a customer managed key
needs `kms:Use` on the key. A red kite reading a bucket reads the objects stored before
the level began, which keep SSE-S3 whatever the default says: start every level's
buckets on SSE-S3, or the trace's explanation is wrong.

A bastion host (Level 9) is an `ec2-instance` with `"publicAddress": true`: it goes in a
public subnet, in the low band, and runs only SSH. Offer it in the palette with its own
security group (`securityGroups` on the palette entry), which starts with no inbound
rules. Session Manager is `{ "kind": "session-manager", "id": "ssm", "name": "Session
Manager" }`: it lives in the high band, one per scene, and costs nothing. An instance is
managed once its role allows `ssm:ManagedInstance` on it, and its agent then needs HTTPS
443 out: from a private subnet, through a NAT Gateway, crossing the NAT Gateway's
subnet's network ACL both ways.

Storage (Level 10). An EBS volume is `{ "kind": "ebs-volume", "id": "disk-a", "name":
"disk-a", "instanceId": "asset-a" }`: it hangs beside its instance, in its zone, and is
that instance's shared folder unless the instance mounts a file system. An EFS file
system is Regional:

```json
{
  "kind": "efs-file-system",
  "id": "studio-files",
  "name": "studio-files",
  "mountTargets": [{ "subnetId": "private-a", "securityGroupIds": ["sg-efs"] }]
}
```

At most one mount target per zone, each in an existing subnet and wearing existing
groups. In a palette entry, give it `"mountTargets": []` and its group in the entry's
`securityGroups`: the drop subnet gets the first mount target, wearing those groups.
An instance mounts it with `"sharedFolderId": "studio-files"`, and
`"copiesDiskToSharedFolder": true` copies its own EBS volume's files into it before each
flight (over its NFS connection, so the same rules apply). The mount target's group
must allow `nfs` (2049) in from the instances' group, and the instances' group must let
it out (Level 10 starts `ec2-app-sg` with no outbound rules, so the player adds it); network
ACLs only come into it when a server's mount target is in another subnet, and then both
ways.

Sign-in (Level 10). An Amazon Cognito user pool is `{ "kind": "cognito-user-pool", "id":
"studio-artists", "name": "studio-artists" }`, in the top band. A load balancer signs
visitors in with it when it has `"signInUserPoolId": "studio-artists"`, on an HTTPS
listener only. Kites with `"signedIn": true` get through; the rest are stopped by the
`sign-in` check, so a red kite's objective is `flows-stopped` with `"by": "sign-in"`.
The load balancer must also be able to ask Cognito who signed in (ADR 0071): its security group
needs HTTPS 443 out to anywhere (`0.0.0.0/0`), as well as its rule out to the targets.

An AWS WAF web ACL (Level 7) protects one load balancer:

```json
{
  "kind": "waf-web-acl",
  "id": "shop-waf",
  "name": "shop-web-acl",
  "loadBalancerId": null,
  "defaultAction": "allow",
  "rules": []
}
```

In a palette entry, leave `loadBalancerId` null: placing the web ACL associates it with
the scene's load balancer, and removing it clears the association. Rules are
`{ "kind": "core-rule-set" }`, `{ "kind": "rate-based", "limit": 100 }` (a whole number,
at least 10, per five minutes) and `{ "kind": "ip-set", "cidrs": ["198.51.100.0/24"] }`,
each kind at most once.

Network ACLs: mark the VPC's default one `"isDefault": true` (every level has one). A
second, custom ACL that the player associates and edits starts with whatever rules the
level gives it; rule numbers run from 1 to 32766. The least-privilege star judges the
allow rules of custom ACLs the player can edit (every allow rule must be one some kite
relied on, and none may open all traffic); it never judges the default ACL.
The simplest way to write `referenceSolution` is to copy `initialScene` and make the
changes the player is meant to make. Two rules the validator enforces:

- the solution may only add resources that the `palette` offers, with the same ids;
- the solution may not change anything listed in `lockedIds`.

Ids matter because kites, objectives and narration refer to things by id, including
things that do not exist until the player places them. That is why a palette entry
carries a complete resource with a fixed id (for example the bucket `photos`).

## Kites

```json
{
  "id": "green-1",
  "kind": "friendly",
  "groundPosition": 0,
  "ip": "203.0.113.10",
  "destinationId": "alb",
  "port": 443,
  "payload": "clean",
  "label": "uploads a photo",
  "says": "I want to upload a photo!",
  "backendCall": { "destinationId": "photos", "action": "s3:Write" }
}
```

- `groundPosition` is 0 (left) to 6 (right). Whoever stands at 4, 5 or 6, right of the
  middle, is turned to face left (ADR 0065). A look with words on it (`"oneWay": true` in the
  art manifest) may stand only at 0 to 3; a crowd sees to that itself.
- Which kite a Cloudling flies goes by its look (`KITE_OF` in `src/game/kites.ts`, ADR 0067), so
  a new look needs a line there. On one lawn one friend has the Region's kite and no two friends
  the same shape; only attackers' are birds.
- `ip` must come from the documentation ranges: `192.0.2.0/24`, `198.51.100.0/24`,
  `203.0.113.0/24`.
- `destinationId` is what the kite aims at: a load balancer, an instance or a bucket.
- `backendCall` is what the application does when the request arrives. The kite only
  counts as delivered if that call succeeds too.
- A kite that calls a service directly (a hostile kite reading a bucket) uses `action`
  instead, e.g. `"action": "s3:Read"`.
- A hostile kite must aim at something the internet can reach: the load balancer, S3
  or a bastion host (an instance with a public address, which may come from the
  palette), never an EC2 instance in a private subnet. Add a row to `docs/THREATS.md`
  saying what it tries and what stops it; a level test checks the target.
- `"kind": "operator"` is the shop's administrator (Level 9): a hat and a box kite. It
  aims at an instance on SSH 22 and wants a shell. With Session Manager in the sky it
  starts a session instead; without, it connects by SSH, through the bastion host named
  by `via` when the instance has only a private address.
- `moves` (optional) moves a Cloudling when the narrator reaches a step:
  `{ "atStep": "twist", "ip": "192.0.2.77", "groundPosition": 5, "says": "…" }`. From
  that step on, and once the narrator has finished, it flies from there. The rule
  dropdowns offer the operator's current address as a /32.
- A `backendCall` to an RDS database (`{ "destinationId": "db" }`, no `action`) is a
  query from the instance that answered the kite: it needs the database's security
  group to allow the engine's port from that instance, and the database to be
  available (Level 6).
- `file` (optional, Level 10): `{ "action": "write", "name": "storyboard frame 12" }` or
  `"read"`. The instance that answers saves or fetches the file in its shared folder
  (its EBS volume, or the file system it mounts). Kites fly in population order, and a
  read finds the file only on the store it was written to earlier in the same flight;
  otherwise the kite is dropped there. A load balancer takes turns through its nodes
  and then its targets (two nodes, two targets: kites 1 and 2 reach the first target,
  3 and 4 the second), so order the writes and reads to show what you mean.
- `changes` (optional, Level 10): `{ "atStep": "efs", "file": {…}, "label": "…", "says":
"…", "saysAfter": {…} }`. The Cloudling's next job from that narrator step on. Its
  earlier job has then happened: whatever it saved is already where it was saved
  (`filesSavedBefore`, flown against `initialScene`), and the last flight is marked out
  of date, as for `moves`.
- `saysAfter` (every Cloudling has one; ADR 0059): `{ "delivered": "Got frame 12.",
"failed": "Still no frame 12." }`. What the Cloudling says when clicked once its kite
  has landed: `delivered` beside its happy face (a red kite's Cloudling, snickering),
  `failed` beside its disappointed or angry one. Until a flight lands, and after any
  change to the sky, it says `says`.
- `saysAtEnd` (every Cloudling has one; ADR 0059): what it says once the level is done
  and the player keeps building, beside its celebrating face (Lena, Level 4: "Ja! Mein
  Katalog ist hochgeladen: my catalogue has uploaded!"). A red kite's Cloudling, beaten,
  says it stamping. A test checks that every Cloudling has both.
- `labelAfter` (optional, Level 10): `{ "delivered": "has frame 12 at last", "failed": "…" }`.
  The kite's label in its trace, which is always of a landed flight, when the result
  changes what it should say. `failed` left out keeps `label`. `changes` may carry its
  own.
- `name` (optional, Level 10): who the Cloudling is, "Aoi, key animator". The part before
  the first comma is the first name: shown on the grass under the Cloudling, at the top of
  its speech bubble and at the start of its trace's heading. The rest is the role, in the
  trace's small print. Also listed in a user pool's members. Keep first names short (a
  word or two) so they fit between neighbours, 112 px apart.
- `signedIn` (optional, Level 10): the Cloudling has an account in the user pool a load
  balancer signs visitors in with.
- `appearsAt` (optional, Level 10): the Cloudling is not in the sky until that narrator
  step (the evening's stranger). Reaching it marks the last flight out of date.
- `atMinute` (optional, Level 6): in a level with a `crowd`, the kite flies at that
  minute of the crowd's run (0 is the first, `ticks` − 1 the last), through the sky as
  the run has left it then: a failed zone's instances down, a database failing over or
  answering from its standby, the load balancer's targets as their health checks have
  them. Left out, a regular's journey meets the sky as built, before any event, even
  after a storm: give a minute to any regular whose trace the story asks the player to
  read once an event has happened, and to those beside it. Its trace's small print ends
  "· minute 10". Pick a minute every run shows: a run that
  settles with nothing answered plays only two minutes past the minute it settled in
  (Level 6's first run plays minutes 0 to 10; `playedTicks` in
  `src/game/crowdPlayback.ts`). Once the run has landed, the Cloudling's `saysAfter`
  follows its own kite. Level 6: Lena, Hannah and Jonas at minutes 2, 4 and 6, before
  the storm; Felix at minute 10, two minutes after it (ADR 0046).
- `address` and `object` (optional, Level 12): a kite aimed at a Route 53 hosted zone
  (`destinationId`) asks for one of its records by name (`"seats"`), and Route 53 answers
  first, as the first step of its journey. `object` is the file it asks a CloudFront
  distribution for (`"opening-scene-1080p.mp4"`), or `"/"` for its front page, the default
  root object. An application behind a load balancer has neither (ADR 0063).
- `method` (optional, Level 12): `"POST"` for a kite that sends a form for an application to
  act on: a booking, or an attack on the bookings. At an address that leads to a CloudFront
  distribution it is refused. Without it a booking would count as made by whatever answered.
- `then` (optional, Level 12): what the Cloudling does from later narrator steps on, in
  step order. Each turn gives `atStep` and the fields that change (`kind`, `destinationId`,
  `address`, `object`, `method`, `port`, `action`, `backendCall`, `label`, `says`, `saysAfter`,
  `labelAfter`, `hood`, `name`, `look`); `null` takes a field away. The anonymous
  Cloudling tries a new trick at each phase and, at the night, turns friendly and books a
  ticket: her hood comes down, her name shows, because a paying customer has one, and her
  look changes from her hooded pictures (`"akane-hooded"`) to her own (`"akane"`, ADR
  0060). Reaching a turn's step marks the last flight out of date.
- `hood` (optional, Level 12): `"up"`, drawn in the black hoodie with only the eyes
  showing, whatever kite it flies; `"down"`, the hoodie with the face showing. Left out,
  the look follows `kind`. A Cloudling with no comma in its `name` ("The anonymous
  Cloudling") has the whole name lettered beneath it; "Akane, ticket holder" shows
  "Akane".
- `look` (optional): who the Cloudling is, when it has pictures of its own, the same in
  every level it is in: `"lena"` draws `cloudling.lena.idle`, `.cheer` and `.droop` from
  `assets/manifest.json`. Lower-case words joined by hyphens; N. Virginia's three, whom
  the story doesn't name, are `"virginia-1"` to `"virginia-3"`. Left out, it has its
  side's pictures: the hooded Cloudling for a red kite, Thiago for the operator, the
  shared friendly Cloudling in its Region's costume for a green kite (ADR 0057). A test
  checks that every look has its pictures, and that every look a kite has, at the start
  or after a turn, has a face for its speech bubble (ADR 0059, 0060).
- `rate` (optional) is how many requests the Cloudling sends in five minutes. Leave it
  out for an ordinary visitor (counted as 20). A flood sets it high (Level 7: 3000);
  above ten times the ordinary rate it is drawn as a flock of kites. Only a WAF
  rate-based rule reads it.
- `label` names what the kite does, for the trace inspector. `says` is what the
  Cloudling says in its speech bubble when clicked, in its own voice, at this point in
  the level: "I want to visit the website!", or for a hostile one, what it is after. A
  Cloudling with a portrait (`face.<look>.<mood>` in the manifest) says it beside its
  face, 100 pixels tall; the bubble stays five seconds, or until the next click.

## Crowds and events

A crowd level states its usual crowd and its events; the engine builds one moment per
tick from them (`src/engine/timeline.ts`). A tick is one CloudWatch minute, 1.25 s on
screen. Each Cloudling keeps one kite up while it stays, so the crowd's size is the
load. Level 5 (ADR 0012):

```json
"crowd": { "loadBalancerId": "alb", "ip": "203.0.113.50", "kitesPerTick": 4, "ticks": 26 },
"events": [
  { "kind": "crowd-arrives", "atTick": 2, "cloudlings": 5 },
  { "kind": "crowd-arrives", "atTick": 6, "cloudlings": 10 },
  { "kind": "crowd-arrives", "atTick": 10, "cloudlings": 21 },
  { "kind": "crowd-leaves", "atTick": 14, "cloudlings": 21 },
  { "kind": "crowd-leaves", "atTick": 18, "cloudlings": 10 },
  { "kind": "crowd-leaves", "atTick": 22, "cloudlings": 5 }
]
```

`kitesPerTick` is the usual crowd: the Cloudlings there all day. Waves add a group from
their tick on and take it away when it leaves. Four ticks apart is 5 s on screen, which
leaves time to see each group arrive, the alarm ring, new instances launch and the dial
fall back. Newcomers walk on over the two ticks before their wave, so leave at least two
ticks before the first. The validator checks that the load balancer exists in the
reference solution and that the address is a documentation address. It also checks that
every wave is inside the run, that nobody leaves who has not arrived, and that the crowd
never exceeds `MAX_CROWD` (40), the places on the ground.

A crowd with no events is the same every minute (Level 4). Its first minute plays at the usual
pace and the rest hurry by, so the flight lands as its one shower ends (ADR 0075).

A `crowd-surge` (`atTick`, `rampTicks`, `holdTicks`, `peakKitesPerTick`) is another
kind of event: a straight-line climb to a peak, a hold, and a fall. It must be over
before the run ends, and its peak must be above the usual crowd.

An `az-failure` (`atTick`, `zone`) takes an Availability Zone down from its tick to the
end of the run (ADR 0014). It must fall inside the run, after the first tick and before
the last, and the level must have both zones. Leave a calm stretch first: in Level 6 the
storm comes at minute 8, 10 s in, so the player sees the application working before it
breaks.

```json
"crowd": { "loadBalancerId": "alb", "ip": "203.0.113.50", "kitesPerTick": 8, "ticks": 26,
           "backendCall": { "destinationId": "db" } },
"events": [{ "kind": "az-failure", "atTick": 8, "zone": "a" }]
```

`crowd.backendCall` is what the application does for each crowd kite, as on a named
kite: here, query the orders database. Each healthy target's journey decides what
happens to its share of the crowd.

**A night with a clock (Level 12, ADR 0036).** `crowd.startsAt` (`"18:00"`) gives the run
a clock: the weather station and CloudWatch's log say times, not minutes, and the run may
last up to 480 ticks (Level 12's 18:00 to 01:00 is 420). Such a night plays fast through
its quiet minutes (about 30 ms each), faster through busy ones (300 ms: the crowd
changing, kites lost, the fleet moving), and at full pace for a minute or two around
each key moment, so seven hours take about 40 seconds on screen. `crowd.address`
(`{ zoneId, name }`) sends the crowd to an address, not straight to the load balancer:
Route 53 answers each tick, and a failover record sends everyone to the back-soon page
while the load balancer has no healthy target. Two more events:

- `app-failure` (`atTick`, optional `untilTick`, `loadBalancerId`, optional `reason`):
  every target of that load balancer fails its health check. The instances keep running
  and pass EC2 health checks, so nothing is replaced.
- `spot-reclaim` (`atTick`, `ticks`): AWS takes back every Spot Instance, and no Spot can
  be had for `ticks` minutes. The group replaces them once it can.

Tune such a night with the engine, as for any crowd: Level 12's generator and its tuning
runs are described in PROGRESS.md.

A crowd of at most twice the named Cloudlings stands in one spaced-out row, the
newcomers between the regulars; a bigger one fills two rows from the middle out.

To tune a crowd level, simulate a few builds before choosing numbers: the reference
solution should pass comfortably, the initial scene should fail clearly, and an
under-built answer (too small a maximum, too high a CPU target) should fall short.

## The edge: Route 53 and CloudFront

Level 12 (ADR 0036, `src/engine/dns.ts` and `edge.ts`). A `route53-zone` holds records,
each with a name and an alias target, and optionally a failover:

```json
{
  "kind": "route53-zone",
  "id": "studio-zone",
  "name": "yukidako.jp",
  "records": [
    { "name": "watch", "targetId": "yukidako-preview-distribution" },
    {
      "name": "seats",
      "targetId": "bookings-alb",
      "failoverTargetId": "yukidako-preview-distribution",
      "failoverPage": "back-soon.html"
    }
  ]
}
```

Records belong to the level: the player chooses where they lead, not their names. A
`cloudfront-distribution` has `originBucketId`, `originAccessControl` and
`defaultRootObject`; its bucket policy statement names it as the principal
(`{ "kind": "distribution", "distributionId": "…" }`). A bucket may list its `files` by
name, for S3's 403-not-404 answer to a file it hasn't got.

The audience counts a distribution's viewers instead of flying them: one journey per file
decides for all, views a minute step from rate to rate, and each edge location asks the
bucket once per file:

```json
"audience": { "zoneId": "studio-zone", "address": "watch", "ip": "203.0.113.60",
  "files": [{ "name": "extended-trailer-1080p.mp4", "megabytes": 110, "share": 4 }],
  "views": [{ "fromTick": 0, "perTick": 60 }, { "fromTick": 30, "perTick": 120 }] }
```

**Figures in the narrator's words.** A step after the night may quote the player's own
night: `{seats-sold}`, `{back-soon-visitors}`, `{preview-views}`, `{edge-terabytes}`,
`{requests-per-file}` (`NARRATION_FIGURES`). The validator refuses an unknown figure, or
one quoted before the crowd's first step. Count a figure as seven characters against
the 330-character limit.

After Level 11's night (`FRAME_FIGURES`): `{frames-logged}`, `{thumbnails-saved}` and
`{frames-set-aside}`. The last is written "frame 312" when there is one and "6 frames" when there
are more, so the sentence round it must read well both ways.

## A night's pipeline

Level 11 (ADRs 0027 and 0030, `src/engine/pipeline.ts`). One Cloudling's approvals upload frames to a
bucket, and each flight then plays a night: what S3, SNS, SQS, Lambda and CloudWatch do with
each frame, minute by minute.

```json
"pipeline": {
  "sourceKiteId": "kaito",
  "nights": [
    { "fromStep": "welcome", "ticks": 10, "failures": [],
      "uploads": [{ "atTick": 1, "count": 2, "label": "scene 3" }] },
    { "fromStep": "night", "ticks": 490, "startsAt": "22:00",
      "uploads": [{ "atTick": 0, "count": 480, "label": "scene 4", "perTick": 1 }],
      "failures": [{ "functionId": "thumbnail-function", "fromTick": 240, "toTick": 255,
                     "reason": "a faulty code update makes every run fail until it is rolled back" }],
      "corruptFrames": [312],
      "corruptReason": "the file was exported half-finished, and cannot be decoded" }
  ]
}
```

- `sourceKiteId`: a kite whose `backendCall` is an `s3:Write` to a bucket. Each frame is
  one upload by it, taking its own turn at the load balancer.
- `nights`: in narrator order. The one in force is the last whose `fromStep` the narrator
  has reached; a new night marks the last flight out of date, as a move does.
- `ticks`: minutes, up to a day (1,440). `startsAt`: optional clock time of the first
  minute; the trace and the sky then say "02:07" rather than "minute 247". A long night
  plays its quiet minutes fast on screen and slows down around anything that happens.
- `uploads`: batches of frames, numbered within their label across batches ("scene 4,
  frame 7"); `perTick` spreads a batch over the minutes, so many a minute. `failures`: a function fails every event from `fromTick` until just before
  `toTick`. `corruptFrames`: frames (by number in the night, 1 first) that every function
  reading the object fails on, every time: what a dead-letter queue is for.
- Functions: `triggerQueueId` (polls a queue), `outputBucketId` (saves each result to a
  bucket; never the bucket whose events trigger it), `tableId` (writes a record),
  `readsObject: false` for a function that only records the event (Level 11's frame log).
- Queues: `visibilityTimeoutMinutes` (how long a failed message stays hidden before it is
  received again; unset, a minute); `redrive` (`deadLetterQueueId`, `maxReceiveCount`) for a dead-letter queue;
  `readBy` for a queue someone outside the sky reads, drawn in the column's bottom row.
- Predicates: `pipeline-frames-uploaded`, `pipeline-frames-recorded` (`tableId`),
  `pipeline-frames-kept` (`queueId`), `pipeline-frames-stored` (`bucketId`: every frame
  that can be processed), `pipeline-frames-accounted` (`bucketId`: stored, or set aside in
  a dead-letter queue), `pipeline-dead-lettered` (`queueId`: the corrupt frames and no
  others), `pipeline-none-lost` (`throughFailure`), `alarm-warned-of-backlog` and
  `alarm-warned-of-dead-letters` (`queueId`). For scene steps that build the chain:
  `bucket-events-reach` (`bucketId`, `targetId`: directly, or through a topic or a queue,
  so it still holds once a topic goes in front) and `function-set-up` (`functionId`, and
  any of `triggerQueueId`, `outputBucketId`, `roleId`).
- The new kinds (`sns-topic`, `sqs-queue`, `lambda-function`, `dynamodb-table`,
  `cloudwatch-alarm`) are drawn in the Regional column outside the VPC, or on the weather
  station, and the VPC narrows when the scene has any of the first four. Rows hold two
  clouds each: topics, queues, functions, then tables and `readBy` queues. Two buckets
  stack in the S3 column, drawn with the shorter paired cumulonimbus. Keep high-band
  clouds to four or fewer in such a level.
- Reading steps (`acknowledged`, a Next button) can carry a level's story and primers;
  keep each step to 330 characters, and every flight step must say to fly.
- A night's length on screen is `ticks` × 320 ms, after the kites land. Keep a long
  night's kites few.

## Objectives and predicates

```json
{
  "id": "red-blocked",
  "text": "The red kite is stopped by Block Public Access",
  "predicate": {
    "kind": "flows-stopped",
    "flows": { "intent": "hostile" },
    "by": "block-public-access"
  }
}
```

The predicates available today (`src/engine/predicates.ts`):

| Predicate                                 | True when                                                                                                                                   |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `flows-delivered`                         | Every selected kite was delivered, response included                                                                                        |
| `flows-stopped` (optional `by`)           | Every selected kite was stopped; with `by`, stopped by that control                                                                         |
| `resource-exists`                         | A resource with that id is in the scene                                                                                                     |
| `route-present`                           | The route table has that destination pointing at that kind of target                                                                        |
| `security-group-allows`                   | The group has exactly that inbound rule                                                                                                     |
| `listener-is`                             | The load balancer's listener is `http` or `https`                                                                                           |
| `targets-registered`                      | The load balancer has at least that many targets                                                                                            |
| `targets-in-both-azs`                     | Its targets cover both Availability Zones                                                                                                   |
| `targets-accept-only-load-balancer`       | Every inbound rule on every target names the load balancer's security group and nothing wider                                               |
| `role-attached`                           | Each listed instance has a role                                                                                                             |
| `role-allows`                             | The role allows that action on that resource                                                                                                |
| `bucket-locked-down`                      | Block Public Access is on and the bucket policy grants nothing to everyone                                                                  |
| `service-routed-through-gateway-endpoint` | Every subnet holding an instance sends that service's traffic to a gateway endpoint                                                         |
| `cost-at-most`                            | The running cost is at most that many coins. Using it anywhere in a level makes the side panel show the running cost                        |
| `crowd-delivered-at-least`                | At least `percent` of the crowd's kites were delivered: over the whole run, or with `"during": "surge"` only on surge ticks (needs `crowd`) |
| `crowd-scaled-out-and-back-in`            | More targets were in service at the busiest tick than at the end (needs `crowd`)                                                            |
| `crowd-quiet-cpu-at-least`                | Before the crowd first grows, CPU is at least `percent`: the fleet is not oversized for the usual crowd (needs a crowd that grows later)    |
| `crowd-zones-at-least`                    | On every tick the healthy targets span at least `zones` Availability Zones (needs `crowd`)                                                  |
| `targets-include`                         | The load balancer sends requests to that cloud (an instance, or a whole Auto Scaling group)                                                 |
| `group-can-scale`                         | The Auto Scaling group has a scaling policy and a maximum above its minimum                                                                 |
| `none-of`                                 | None of the listed `predicates` holds, e.g. neither fixed instance is a target any more                                                     |
| `group-spans-zones`                       | The Auto Scaling group `groupId` has subnets in every one of `zones`                                                                        |
| `group-keeps-one-per-zone`                | The group's minimum covers one instance in each of its zones, and it spans at least `zones` (a number) of them                              |
| `group-has-room-for`                      | At its maximum, the group can carry `kites` at once                                                                                         |
| `database-multi-az`                       | The RDS database `databaseId` is Multi-AZ                                                                                                   |
| `security-group-allows-group`             | The group `securityGroupId` allows `ports` inbound from the group `fromSecurityGroupId` (security group chaining)                           |
| `crowd-answered-at-end`                   | Every crowd kite in the last tick was answered (needs `crowd`)                                                                              |
| `crowd-failures-only-during-failover`     | Every tick was fully answered, or a database was failing over during it: static stability (needs `crowd` and a database)                    |
| `network-acl-on-subnets`                  | Every one of `subnetIds` is associated with the network ACL `networkAclId`                                                                  |
| `network-acl-allows`                      | The network ACL has an allow rule in `direction` for `ports` from (or to) `peer`                                                            |
| `network-acl-rules-spaced`                | The network ACL's rule numbers, in each direction, start at `gap` or above and are at least `gap` apart (AWS: leave room, 100, 110, 120)    |
| `web-acl-protects`                        | A web ACL is associated with the load balancer `loadBalancerId` and has every rule kind in `rules`                                          |
| `bucket-encrypted-with-customer-key`      | The bucket's default encryption is SSE-KMS with a customer managed key that exists                                                          |
| `database-encrypted`                      | The database is encrypted at rest, with any key                                                                                             |
| `one-customer-key`                        | Every one of `resourceIds` (buckets and databases) is encrypted under one and the same customer managed key                                 |
| `all-of`                                  | Every one of the listed `predicates` holds, e.g. a network ACL rule in each direction                                                       |
| `session-opened`                          | Every selected kite got its shell through Session Manager                                                                                   |
| `security-groups-closed-to`               | No security group has an inbound rule letting `ports` in ("All traffic" counts)                                                             |
| `no-rule-names`                           | No security group or network ACL rule, in or out, names `ports`                                                                             |
| `mount-targets-in-every-az`               | The EFS file system `fileSystemId` has a mount target in every Availability Zone that has a subnet                                          |
| `instances-mount`                         | Every one of `instanceIds` keeps its shared folder on the file system `fileSystemId`                                                        |
| `bucket-admits-only-distribution`         | Block Public Access is on, and the bucket policy allows only that CloudFront distribution, to read single files (Level 12)                  |
| `distribution-serves`                     | The distribution serves from the bucket, with `originAccessControl` and `defaultRootObject` as given (Level 12)                             |
| `record-answers`                          | The record `name` in the hosted zone points at `targetId`, failing over to `failoverTargetId` if given (Level 12)                           |
| `group-buys-spot`                         | The group buys Spot above an On-Demand base of at least `onDemandBase` (Level 12)                                                           |
| `crowd-answered-throughout`               | Every crowd kite got an answer, a booking or the failover page, on every tick but those `excuse` covers (Level 12)                          |
| `crowd-failed-over-while-app-down`        | While the application failed, Route 53 sent every kite to the failover page (Level 12)                                                      |
| `crowd-sold-through-spot-reclaim`         | Kites were delivered on every tick of a Spot reclaim (Level 12)                                                                             |
| `crowd-fleet-cost-at-most`                | The night's instances, paid by the minute, cost no more than `coins`; a Spot Instance costs a third (Level 12)                              |

Select kites with `{ "intent": "legitimate" }`, `{ "intent": "hostile" }` or
`{ "flowIds": ["green-1"] }`. Values for `by`: `route`, `nacl`, `security-group`,
`listener`, `waf`, `target-selection`, `iam`, `block-public-access`, `bucket-policy`,
`delivery` (a file not found where the server looked, Level 10), `sign-in` (a visitor with
no account in the load balancer's user pool, Level 10).

**Order matters.** When the kites land, the objectives tick one at a time, a second
apart, in the order they are listed here (ADR 0011). List them in the order the player
sees them happen, and put the level's summary objective (the lesson in one line) last,
so it ticks last.

If a level needs a statement none of these can make, add a predicate to
`predicates.ts` with a test; do not put logic in the level file.

## Stars

- ★ **It works**: every objective met.
- ★ **Least privilege**: computed by the engine for every level (`src/engine/scoring.ts`).
  There is nothing to write in the level file.
- ★ **Well architected**: `stars.wellArchitected`, a line of text and a list of predicates.
  When the level works but this star is withheld, the objectives panel and the results
  screen say what is missing, part by part, where the game can tell
  (`wellArchitectedShortfalls`, `src/game/starShortfalls.ts`, ADR 0034). So far it can for
  `pipeline-dead-lettered` and `alarm-warned-of-dead-letters`; for any other predicate the
  star's text has to say enough on its own, and a new explanation there is welcome.

  `hint` and `earned` are Professor Oktas's words about this star once the level is complete
  (`src/game/lastWords.ts`, ADR 0070). Both may link to fact cards, as narration does.
  - `hint` follows "The third star is still to earn." Say where to look, in the tone of the level's
    `professor`, and make it true however the star was missed. With "Ah, I see you're a
    perfectionist! Good, keep exploring!" before it, the whole must keep to 330 characters.
  - `earned` follows "Outstanding work!". Say what the star means here.

  Leave both out of the last narrator step: its words are read by everyone, with or without the
  star.

## Narration

```json
{
  "id": "place-igw",
  "text": "First, a gate. Drag the Internet Gateway down to the bottom edge of the VPC, in the band marked Low – public. When that part of the sky lights up, let go.",
  "highlight": "palette:igw",
  "advanceWhen": {
    "kind": "scene",
    "predicate": { "kind": "resource-exists", "resourceId": "igw" }
  }
}
```

`advanceWhen` says what moves the narrator on:

| Trigger                                        | Moves on when                                                                                                                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `{ "kind": "acknowledged" }`                   | The player presses Next                                                                                                                                                  |
| `{ "kind": "scene", "predicate": … }`          | The scene satisfies the predicate. If it is already true, the step is skipped, so players who work ahead are not held back                                               |
| `{ "kind": "card-opened", "subjectId": … }`    | The player opens that config card, or it is open already. With `"unless": <predicate>`, a scene that holds it will do instead                                            |
| `{ "kind": "window-closed", "window": … }`     | The player has closed the `"note"` beside a cloud just placed, or whatever config `"card"` is open. Passed at once if there is none (Level 1)                            |
| `{ "kind": "run-finished" }`                   | The kites have flown, whatever happened                                                                                                                                  |
| `{ "kind": "run-finished", "predicate": … }`   | The kites have flown with the scene as it is now, and that scene satisfies the predicate: "make this change, then fly". A run from before the latest edit does not count |
| `{ "kind": "level-complete" }`                 | The kites have flown and every objective was met. Use this before a step that congratulates                                                                              |
| `{ "kind": "level-complete", "predicate": … }` | The same, and the scene also satisfies the predicate                                                                                                                     |

`highlight` can also be `"button:close"`: the × of whatever window is open pulses.

`run-finished` is satisfied by a flight that fails. So **the step before the closing words waits for
`level-complete`**, and the last step is `acknowledged`: Professor Oktas must not declare a victory
that hasn't happened (ADR 0071). The validator refuses a level that ends any other way. A flight that
completed the level before the step began counts, if the sky is still as it was flown.

A step that waits for a flight shows no Next button, so its text must tell the player to
fly (a level test checks for the word). With a predicate, the Fly button also points
itself out once the sky would satisfy it.

`notYet` is optional, on a step that waits for a flight with a predicate, or for
`level-complete`. Once the kites
have flown in that step without satisfying it, the narrator shows `notYet` instead of
`text`, until the step moves on. `text` says what to build; `notYet` says that something
is still in the way and where to look (the kite whose log names the stop), not the
answer. It must also tell the player to fly (the same level test checks it) and fit the
narrator's box. The validator rejects it on any other step (ADR 0031).

`ifGotIn` is optional, on a step there is only to read: a list of red kites, by id. The step is told
only if one of them has got in on some flight since the level began, and is passed over otherwise.
Level 7 uses it for what a break-in leaves behind (ADR 0073). It can't be the last step.

`professor` is on every step that waits for the scene (kind `"scene"`), and on no other:
what Professor Oktas, the narrator, says when the player clicks him (ADR 0047). It is one
line for each part of the step's goal, in order: the parts of an `all-of`, or the goal
itself. So a step that asks for several things writes its goal as an `all-of` of them,
and he can say which are done:

```json
"professor": [
  { "done": "added the public route to the Internet Gateway" },
  { "done": "set bookings-load-balancer to listen on HTTPS" }
]
```

- `done`, needed when the goal has more than one part: what he says once that part is
  there, after "So you've" (lower case, no commas, no full stop, at most 72
  characters). His list joins them: "So you've a, b and c."
- `nudge`, needed where the level's `professor` is `"tells"` or `"points"`, and not
  allowed where it is `"asks"`: what he says while the part isn't there. Where he tells
  (Levels 1–3) it is the whole instruction, on the cards' own words ("Click app-role and
  press Add statement: …"). Where he points (4–9) it starts "Check" and is at most 72
  characters ("Check the web fleet's subnets."): less than a hint says.
- Where he asks (10–12), he lists what's done and asks "What else do you need to do?"
  (or, with nothing done, to read the step again). A step with one part needs no lines
  there.

His longest answer on a step, whatever is done, must fit the narrator's 330 characters
(a level test tries every combination).

`highlight` is optional: `palette:<id>`, `resource:<id>`, `subnet:<id>` or `button:fly`,
or a list of them to point at several things at once (both EC2 instances that share a
security group).

`pulse` is optional: card sections whose headings pulse while the step is current, to
say "over here" (ADR 0008), e.g. `"pulse": ["security-group:sg-alb"]`. The sections are
`security-group:<id>`, `route-table:<id>`, `listener:<load balancer id>`,
`targets:<load balancer id>`, `role-statements:<role id>`, `role-wearers:<role id>`,
`instance-role:<instance id>`, `group-scaling:<group id>`, `group-subnets:<group id>`,
`group-size:<group id>` (the minimum), `database-multi-az:<database id>`,
`network-acl:<network ACL id>` (its heading on a subnet's card),
`subnet-network-acl:<subnet id>` (the subnet's "This subnet uses" choice),
`web-acl-rules:<web ACL id>`, `bucket-bpa:<bucket id>`, `bucket-encryption:<bucket id>`,
`database-encryption:<database id>`, `key-users:<kms-key id>`, and for Level 11
`notification:<bucket id>` (its event notification), `function-trigger:<function id>`,
`function-output:<function id>` and `function-role:<function id>`. In Levels 1–3 every step that asks for a setting to
change must have one; the level tests check it.

**Linking a phrase to a fact card.** A step's text may contain
`[phrase](card:fact-card-id)`, e.g. `something like a [bastion host](card:concept-bastion-host)`.
The narrator shows the phrase as an underlined link that opens the card (ADR 0011). The
validator rejects a link to a card that is not in `content/fact-cards.json`. Nothing
else in a step is markup.

**Scene steps can come back.** If the player undoes what a completed scene step asked
for (removes the load balancer, takes away the route), the narrator returns to the
earliest scene step that no longer holds, and the steps after it follow again as the
player rebuilds. Steps that were acknowledged or saw a run stay done, and the narrator
goes back no further than the last of them (ADR 0032): past a step read or flown, coming
forward again would ask for it a second time. So write scene steps cumulatively: each
one should still hold in the reference solution. The level tests check exactly that, so
a step that would bounce back fails them.

**Steps that build something the level later removes.** Level 9 builds a bastion host
and then takes it away. Its steps are `run-finished` steps (they never come back), and
the level gives each one the scene a player has when its flight shows what it asks for:
`"narrationCheckpoints": { "<step id>": <scene> }`. The level tests fly each such step's
predicate against its checkpoint, with the Cloudlings where they stand at that step; a
playthrough test (`tests/game/noKeys.test.ts`) checks that real edits reach each
checkpoint exactly.

**Say where to drop a cloud.** A cloud is placed only if it is let go over a zone where
it belongs, which lights up under the pointer; anywhere else it goes back to the tray
(ADR 0007). In guided levels, the narration names the band or the spot.

**Taking a cloud out.** A cloud placed from the palette, or listed in `removableIds`,
comes out from its card's button or by dragging it onto the tray. It goes into the tray
as it was at the start of the level, whatever the player set on it; what pointed at it
(a route, a load balancer's targets) stays gone (ADR 0044). A `removalWarnings` entry
asks first either way.

### The tour of the screen

Level 1 only (ADR 0072). `tour` is what Professor Oktas says, large, over a dark screen:

```json
"tour": {
  "opening": [{ "says": "On the left is your tray, …", "light": ["tray"], "pose": "pointing-left" }],
  "steps": [{ "step": "welcome", "says": "I'll stay up here …", "light": ["speech", "banner"] }],
  "farewell": { "step": "place-alb", "says": "… tap me in the banner, down there.", "light": ["banner"] }
}
```

- `opening`: his stops in the middle of the screen, one after another. The player can only answer
  him, or skip the tour.
- `arrival`: optional. Said instead of the first of those to a player who has just flown in with him from the
  opening, and has met him already (ADR 0077).
- `steps`: one for each of the narrator's steps, from the first, missing none. He hovers in the high
  band and says how to do what the banner asks. `farewell` belongs to the step after the last of them.
- `light`: what is lit. `tray`, `objectives`, `stars`, `buttons`, `banner`, `vpc`, `cloudlings`,
  `speech` (the Cloudlings and the room for what they say), or `subnet:<id>`. Light the banner with
  every step.
- `pose`: `idle` (a finger raised; the default), `pointing` (up and to the right), `pointing-left` or
  `pleased`.
- Keep `says` to 230 characters in the middle of the screen, and 150 in the high band.

A level with a tour doesn't count its steps.

### A welcome to a new Region

`greeting` (ADR 0076) is a list of stops like the tour's `opening`: `says`, `light` and, if he isn't only
explaining, `pose`. He says them from the high band before the narrator's first step, once in each Region. The
first level of a Region has one, and a level has a tour or a greeting, not both.

- Say what the Region is, what its levels teach, what is new on the screen (lit), and what is going on.
- Three lines fit: 222 characters at most, and a test checks.
- `light` takes everything the tour's does, and `station` (the weather station) and `cloud:<id>`.
- End on the Cloudlings and the banner, so that the narrator's first step can be close to the first flight.

## Hints

One entry per objective: a `nudge`, a `pointer` (text plus an optional `highlight`),
and a `nearAnswer`. They are revealed one at a time and carry no penalty.

## What the tests check for every level

- the file validates;
- the initial scene fails at least one objective;
- the reference solution meets every objective and earns all three stars;
- the narrator's steps can all be completed by the reference solution, or by their
  checkpoint scene;
- every red kite aims at something the internet can reach;
- every step that waits for a flight says "fly".

## Zone and subnet letters

Zone and subnet letters are always shown in bold, everywhere: in narration, hints, cards,
the weather station, traces and the sky's captions (Simon, 25 November 2026). Write them
as plain text; the game finds and bolds them (`letterSegments` in `src/levels/markup.ts`):

- Availability Zones are lower case, as in eu-central-1a: "AZ a", "Availability Zone b",
  "AZs a and b". A level test rejects "AZ A" in any level or fact card.
- Subnets are upper case: "Private subnet A", "Public subnet B", "subnets A and B".

Only those phrases count, so the article in "each zone a cloud of its own" stays as it
is. Text inside a dropdown option cannot be bold and is left plain.

## Player-facing text elsewhere

- `content/explanations.json`: the box shown when a cloud is placed, one entry per service.
- `content/fact-cards.json`: fact cards. Each has:
  - the service's disclosed simplifications;
  - `awsDocs`, at least one link to the official AWS documentation (a test holds every
    link to `https://docs.aws.amazon.com/`);
  - its Cloud Atlas page, `TODO(Simon)` until he gives it. A TODO is never shown to a
    player;
  - a picture, `public/cards/<id>.webp`, 720 by 860 (`public/cards/README.md`).

A card has to fill its back, 512 px of text: about 1,000 characters in its `body`, `points` and
`simplifications` together. A test works it out and fails if a card is too short (Simon, 30 December
2026: "Otherwise it feels underwritten").

**Hiding a card (ADR 0074).** A card no level offers is a hidden one. A test fails if a card
can't be reached at all, or is linked from two places, and `tests/levels/deck.test.ts` lists
the hidden ones by level. Never hide advice the player needs. The places:

- **On another card.** A card's `body`, `points` and `simplifications` may contain
  `[phrase](card:fact-card-id)`, as narration may. Put it low down: at least 800 characters
  must come before it, so it is out of sight until the player scrolls.
- **In a Cloudling's log.** The level's `logCards`: `kiteId`, then `leg` and `check` (and
  `result`, if only a refusal will do) to say which step, `factCardId`, and `text`, the words of
  the link. Where the log has that check more than once, the link is under the last.
- **In a third hint.** A hint's `nearAnswer` may contain `[phrase](card:fact-card-id)`; the two
  hints before it may not.
- **In the results.** The level's `footnote`, a line under "What you learned".
- **With Professor Oktas.** The level's `aside`, which he adds for a player who has all three
  stars and keeps building. It must fit his window after his greeting: about 200 characters.

## Pictures

Every visual the game draws looks itself up in `assets/manifest.json` by id (ADR 0016).
Until a picture exists, the placeholder drawing stands in. When a level brings in a new
kind of cloud, construct, effect or panel:

1. Add a manifest entry for it, with `"status": "planned"` until it is drawn, and its
   size, anchor, frames and points.
2. Ask for it in the code by that id (`drawArt`, `drawArtAt`, `drawArtBetween`, or an
   `--art-…` custom property for interface pictures), keeping a placeholder.
3. Run `npm run assets:list` to regenerate `docs/ASSET_LIST.md`.

`tests/game/art.test.ts` fails if a drawn id has no entry, if an entry is never asked
for, or if the asset list is out of date.
