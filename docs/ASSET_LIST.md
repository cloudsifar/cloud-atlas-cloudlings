# Asset list

<!-- Generated from assets/manifest.json by `npm run assets:list`. Do not edit by hand. -->

Every picture the game draws, with the size, anchor and frames the code expects. Each
one is drawn as a placeholder in code until its picture exists. To add one:

1. Draw it as a transparent PNG at the size given (or a multiple of it, same proportions),
   and export it to WebP.
2. Put the WebP in `public/art/`.
3. In `assets/manifest.json`, set the entry's `file` to the file name.

No code changes. If a picture fails to load, its placeholder is drawn instead.

- **Anchor**: the point of the picture placed on its position, as fractions of its width
  and height (`0.5, 1` is the middle of the bottom edge: a Cloudling's feet).
- **Frames**: frames side by side in one strip, left to right, each the size given,
  played at the rate shown.
- **Points**: named places on the picture, as fractions (a Cloudling's hand holds the string).
- **Between two points**: stretched from one to the other, or repeated (tiled) along the way.
- **Clouds come in two layers.** The base layer is light and near-neutral, so code can tint
  it blue by band, grey when unhealthy and red when compromised; the pencil texture must
  survive the tint. An optional highlight layer (`highlight` in the manifest) carries the
  golden sunlight and the white burst; without one, a soft glow cut to the base's shape is
  used. An optional emblem layer (`emblem`) holds a coloured emblem cut out of the picture
  (the KMS key's brass), drawn over the tinted cloud in its own colours: only grey and red
  tint it. All the layers are the same size.
- **The sky itself** is a gradient drawn in code in every region, so it costs no file.

## Priority 1: the essentials (ship with these)

### Clouds

| Id | Size (px) | Anchor | Frames | Notes | Description | File |
| --- | --- | --- | --- | --- | --- | --- |
| `cloud.stratus.internet-gateway` | 120 × 46 | 0.5, 0.5 | 1 | base + highlight layers | Internet Gateway: a low stratus on the VPC's lower edge, where kites come in from the ground. | `stratus-internet-gateway.webp` |
| `cloud.cumulus.nat-gateway` | 104 × 50 | 0.5, 0.5 | 1 | base + highlight layers | NAT Gateway: Simon's small fair-weather cumulus with a red PO box in it, a letter in its slot (10 December 2026), in a public subnet. Private clouds send out through it and the replies come back to the box, but nothing outside can start a conversation with them (ADR 0045, addendum). | `cumulus-nat-gateway.webp` |
| `cloud.stratocumulus.load-balancer` | 300 × 78 | 0.5, 0.5 | 1 | base + highlight layers | Application Load Balancer: a broad stratocumulus across both public subnets; every kite string meets it. | `stratocumulus-load-balancer.webp` |
| `cloud.altocumulus.ec2-instance` | 110 × 66 | 0.5, 0.5 | 1 | base + highlight layers | One EC2 instance: a patch of altocumulus. One instance is one graphic. | `altocumulus-ec2-instance.webp` |
| `cloud.altocumulus.auto-scaling-group` | 150 × 76 | 0.5, 0.5 | 1 | base + highlight layers | An Auto Scaling group, as its tray icon and while it is dragged into place: three of Simon's EC2 instance cloudlets, two behind and one in front, made from altocumulus-ec2-instance.webp (ADR 0050). In the sky, a group is drawn as one fleet-instance cloudlet per instance. | `altocumulus-auto-scaling-group.webp` |
| `cloud.altocumulus.fleet-instance` | 64 × 40 | 0.5, 0.5 | 1 | base + highlight layers | One instance in an Auto Scaling group's fleet: a single small cloudlet, drawn once per instance, so 4 instances are 4 cloudlets and 8 are 8. This is its largest size; a crowded fleet draws it smaller. | `altocumulus-ec2-instance.webp` |
| `cloud.cumulonimbus.s3-bucket` | 150 × 380 | 0.5, 0.5 | 1 | base + highlight layers | S3 bucket: a tall cumulonimbus with an anvil top, spanning every band of sky. | `cumulonimbus-s3-bucket.webp` |
| `cloud.cumulonimbus.s3-bucket-pair` | 150 × 165 | 0.5, 0.5 | 1 | base + highlight layers | S3 bucket, one of two (Level 11): a shorter cumulonimbus with its own anvil, stacked with the other in the S3 column, the animation frames above and the thumbnails below. It should read as two buckets, not one cut in half. | `cumulonimbus-s3-bucket.webp` |
| `cloud.cirrus.iam-role` | 130 × 50 | 0.5, 0.5 | 1 | base + highlight layers | IAM role: Simon's cirrus, its wisps streaming round a hard hat (10 December 2026), since a role is worn for a job. In the high band; a thread runs down from it to the clouds that wear it. | `cirrus-iam-role.webp` |
| `cloud.cirrus.cognito-user-pool` | 130 × 50 | 0.5, 0.5 | 1 | base + highlight layers | Amazon Cognito user pool: Simon's cirrus figure in a hat and turned-up collar, incognito (10 December 2026). In the high band, like IAM, because identity lives at the top of the sky. A thread runs down to the load balancer that signs visitors in with it (Level 10). | `cirrus-cognito-user-pool.webp` |
| `cloud.altostratus.rds-database` | 124 × 34 | 0.5, 0.5 | 1 | base + highlight layers | RDS database: Simon's flat altostratus sheet with a silver stack of disks, the database symbol, standing in it (10 December 2026), in a private subnet. A Multi-AZ standby is the same picture, drawn faint in the other zone. | `altostratus-rds-database.webp` |
| `cloud.cirrostratus.kms-key` | 120 × 40 | 0.5, 0.5 | 1 | base + highlight layers. emblem in its own colours: `cirrostratus-kms-key-emblem.webp` | KMS key (customer managed): Simon's thin cirrostratus veil with a brass key lying in it (10 December 2026), in the high band, with a faint halo in the key's colour. Every cloud encrypted with this key wears the same halo. The key is cut out as an emblem, so it keeps its brass under the band's blue (ADR 0052). | `cirrostratus-kms-key.webp` |
| `cloud.cirrocumulus.session-manager` | 120 × 44 | 0.5, 0.5 | 1 | base + highlight layers | Session Manager (AWS Systems Manager): Simon's high, rippled cirrocumulus, the "mackerel sky", with a blank terminal window set into it, its cursor waiting (10 December 2026). In the high band: the control layer above everything (Level 9). An operator's session comes down from it to the instance. | `cirrocumulus-session-manager.webp` |
| `construct.waf-net` | 300 × 30 | 0.5, 0.5 | 1 | base + highlight layers. Idle and changed (golden sunlight), tinted in code like a cloud. | AWS WAF web ACL: Simon's rope net, tied at each end to a puff of cloud (10 December 2026), slung just beneath the load balancer. Red kites it blocks are caught in it, then fall. | `waf-net.webp` |
| `construct.efs-mist` | 300 × 26 | 0.5, 0.5 | 1 |  | EFS file system: a long low mist across the private subnets of both zones, which the instances dip into (Level 10). Simon's mist (10 December 2026), with his filing cabinets painted out: the game stretches the mist to the zones' length and stands the cabinets (construct.efs-cabinet) in it where its labels leave room (ADR 0051). | `efs-mist.webp` |
| `construct.efs-cabinet` | 13 × 26 | 0.5, 1 | 1 |  | One of Simon's filing cabinets from his EFS mist (10 December 2026), its open drawer full of folders, cut out with the mist in front of its foot. Drawn standing in an EFS file system's mist, at its own proportions, in each stretch the mist's labels leave free (ADR 0051), and on the file system's tray card. | `efs-cabinet.webp` |
| `construct.ebs-wisp` | 40 × 26 | 0.5, 0.5 | 1 |  | EBS volume: Simon's small dense wisp, curled at one end, holding a silver disc (10 December 2026), tied beneath its instance (Level 10). It belongs to one instance in one zone: only that instance can see it. | `ebs-wisp.webp` |
| `cloud.nimbostratus.sns-topic` | 104 × 40 | 0.5, 0.5 | 1 | base + highlight layers | SNS topic: Simon's nimbostratus, the cloud of steady rain, its rain falling in four separate streams (10 December 2026), in the Regional column outside the VPC (Level 11). A message published to it rains down to every subscriber at once: the fan-out. | `nimbostratus-sns-topic.webp` |
| `cloud.nimbostratus.sqs-queue` | 96 × 38 | 0.5, 0.5 | 1 | base + highlight layers | SQS queue: Simon's heavier nimbostratus, its rain hanging beneath it in soft curtains that fade before they land (10 December 2026), in the Regional column. It holds its rain until something receives it; during a backlog, the number of waiting messages is shown beside it. | `nimbostratus-sqs-queue.webp` |
| `cloud.altocumulus.lambda-function` | 96 × 40 | 0.5, 0.5 | 1 | base + highlight layers. emblem in its own colours: `altocumulus-lambda-function-emblem.webp` | Lambda function: Simon's smooth lens of altocumulus lenticularis, a thick yellow lightning bolt in the shape of a lambda flashing through it (15 December 2026): a quick burst of work inside the cloud, not weather. In the Regional column, because Lambda runs outside your VPC by default. The bolt is cut out as an emblem, so it stays yellow under the band's blue (ADR 0052). Grey and drooping while it fails. | `altocumulus-lambda-function.webp` |
| `cloud.altostratus.dynamodb-table` | 110 × 32 | 0.5, 0.5 | 1 | base + highlight layers | DynamoDB table: Simon's altostratus in wavy bands, unlike RDS's smooth sheet, with six dark blue cubes in two rows standing in it, a table's cells (15 December 2026). At the foot of the Regional column. Each record written makes it briefly bright. | `altostratus-dynamodb-table.webp` |
| `cloud.bell.cloudwatch-alarm` | 108 × 36 | 0.5, 0.5 | 1 | base + highlight layers | CloudWatch alarm: not a cloud. Simon's blank nameplate, cream enamel in a brass rim with a steel screw at each end (15 December 2026), on the weather station's post; the game writes on it the queue it watches and its threshold. Drawn in its own colours, as the station is (ADR 0053). The station's bell rings when it goes into ALARM. | `cloudwatch-alarm-plate.webp` |
| `cloud.stratus.route53-zone` | 196 × 46 | 0.5, 0.5 | 1 | base + highlight layers | Route 53 hosted zone (Level 12): Simon's long, low fog bank with a 1990s New York street-corner phone booth rising out of it, its directory hanging on a chain, and a street sign with two blank green blades crossing beside it (15 December 2026): the phone book of the internet, at a crossroads. Low in the edge column beside the VPC, where every kite asks first. | `stratus-route53-zone.webp` |
| `cloud.stratus.cloudfront-distribution` | 186 × 50 | 0.5, 0.5 | 1 | base + highlight layers. emblem in its own colours: `stratus-cloudfront-distribution-emblem.webp` | CloudFront distribution (Level 12): Simon's spread of ragged stratus patches with five glowing paper lanterns floating among them (15 December 2026), the edge's copies lighting the way. A second fog bank in the edge column, above Route 53, towards the bucket it serves from. The lanterns are cut out as an emblem, so they keep their glow (ADR 0052). | `stratus-cloudfront-distribution.webp` |

### Cloudlings

| Id | Size (px) | Anchor | Frames | Notes | Description | File |
| --- | --- | --- | --- | --- | --- | --- |
| `cloudling.friendly.idle` | 34 × 58 | 0.5, 1 | 1 | hand at 0.85, 0.52 | A friendly Cloudling, standing, holding the string. The costume is a separate overlay per region. | placeholder |
| `cloudling.friendly.cheer` | 34 × 58 | 0.5, 1 | 4 at 8 fps | hand at 0.85, 0.52 | A friendly Cloudling, jumping and cheering: its kite was answered. The costume is a separate overlay per region. | placeholder |
| `cloudling.friendly.droop` | 34 × 58 | 0.5, 1 | 1 | hand at 0.85, 0.52 | A friendly Cloudling, drooping sadly: its kite was stopped or timed out. The costume is a separate overlay per region. | placeholder |
| `cloudling.hostile.idle` | 34 × 58 | 0.5, 1 | 1 | hand at 0.85, 0.52 | A hostile Cloudling, in a black hoodie, hood up, only eyes visible, holding the string. | placeholder |
| `cloudling.hostile.stamp` | 34 × 58 | 0.5, 1 | 4 at 10 fps | hand at 0.85, 0.52 | A hostile Cloudling, stamping and huffing: its kite was stopped. | placeholder |
| `cloudling.hostile.snicker` | 34 × 58 | 0.5, 1 | 4 at 10 fps | hand at 0.85, 0.52 | A hostile Cloudling, snickering: its kite got in (a breach). | placeholder |
| `cloudling.operator.idle` | 34 × 58 | 0.5, 1 | 1 | hand at 0.85, 0.52 | The operator Cloudling (Level 9): the shop's administrator, in a distinct broad-brimmed hat that never changes with the region, holding the string of a box kite. | placeholder |
| `cloudling.operator.cheer` | 34 × 58 | 0.5, 1 | 4 at 8 fps | hand at 0.85, 0.52 | The operator Cloudling, jumping and cheering: its shell opened. The hat stays on. | placeholder |
| `cloudling.operator.droop` | 34 × 58 | 0.5, 1 | 1 | hand at 0.85, 0.52 | The operator Cloudling, drooping: it could not get in. The hat stays on. | placeholder |

### Kites

| Id | Size (px) | Anchor | Frames | Notes | Description | File |
| --- | --- | --- | --- | --- | --- | --- |
| `kite.friendly.flying` | 30 × 38 | 0.5, 0.5 | 1 |  | A green diamond kite, flying on its string. | placeholder |
| `kite.friendly.tangled` | 30 × 38 | 0.5, 0.5 | 3 at 8 fps |  | A green diamond kite, tangled in a network ACL's ribbon. | placeholder |
| `kite.friendly.netted` | 30 × 38 | 0.5, 0.5 | 3 at 8 fps |  | A green diamond kite, caught in WAF's net beneath the load balancer. | placeholder |
| `kite.friendly.crumpled` | 30 × 38 | 0.5, 0.5 | 1 |  | A green diamond kite, crumpled, falling to the ground. | placeholder |
| `kite.hostile.flying` | 44 × 26 | 0.5, 0.5 | 1 |  | A red kite shaped like a bird, flying on its string. | placeholder |
| `kite.hostile.tangled` | 44 × 26 | 0.5, 0.5 | 3 at 8 fps |  | A red kite shaped like a bird, tangled in a network ACL's ribbon. | placeholder |
| `kite.hostile.netted` | 44 × 26 | 0.5, 0.5 | 3 at 8 fps |  | A red kite shaped like a bird, caught in WAF's net beneath the load balancer. | placeholder |
| `kite.hostile.crumpled` | 44 × 26 | 0.5, 0.5 | 1 |  | A red kite shaped like a bird, crumpled, falling to the ground. | placeholder |
| `kite.operator.flying` | 30 × 36 | 0.5, 0.5 | 1 |  | The operator's box kite (Level 9): two square cells on long spars, flown to reach an instance by SSH or through Session Manager. | placeholder |
| `kite.operator.tangled` | 30 × 36 | 0.5, 0.5 | 3 at 8 fps |  | The operator's box kite, tangled in a network ACL's ribbon. | placeholder |
| `kite.operator.netted` | 30 × 36 | 0.5, 0.5 | 3 at 8 fps |  | The operator's box kite, caught in a net (not met in Level 9, kept so every kite has every state). | placeholder |
| `kite.operator.crumpled` | 30 × 36 | 0.5, 0.5 | 1 |  | The operator's box kite, crumpled, falling to the ground. | placeholder |

## Priority 2: the full scene

### Sky constructs and effects

| Id | Size (px) | Anchor | Frames | Notes | Description | File |
| --- | --- | --- | --- | --- | --- | --- |
| `construct.nacl-ribbon` | 48 × 8 | 0, 0.5 | 1 | between two points, tiled | Network ACL: a ribbon fence along a subnet's boundary. Repeated along each edge; a custom ACL's ribbon is drawn stronger than the default ACL's. Kites a NACL blocks tangle in it. | placeholder |
| `construct.wisp-bridge` | 120 × 16 | 0, 0.5 | 1 | between two points, stretched | Connected: a wisp bridge grown between two clouds (a Multi-AZ database's primary and standby). Stretched between them. | placeholder |
| `construct.skyway` | 120 × 14 | 0, 0.5 | 1 | between two points, stretched | Skyway: the private path from a subnet to S3 through a gateway endpoint. Stretched between them. | placeholder |
| `construct.cirrus-thread` | 120 × 6 | 0, 0.5 | 1 | between two points, stretched | Cirrus thread: from an IAM role down to each cloud that wears it. Stretched between them. | placeholder |
| `construct.bucket-shell` | 150 × 380 | 0.5, 0.5 | 1 |  | S3 Block Public Access: a pale protective shell that closes over the bucket; kites slide off it. | placeholder |
| `overlay.compromised-smoke` | 160 × 90 | 0.5, 0.5 | 1 |  | Compromised: dark, smoky edges laid over a cloud a hostile kite got into, so the state never depends on the red tint alone. Stretched to the cloud. | placeholder |
| `effect.lightning.ground` | 40 × 220 | 0.5, 0 | 1 | between two points, stretched | Availability Zone failure: lightning from the sky to the ground over the failed zone. Stretched from top to ground. | placeholder |
| `effect.lightning.cloud` | 120 × 30 | 0, 0.5 | 1 | between two points, stretched | Failover: lightning arcing from cloud to cloud (primary to standby). Stretched between them. | placeholder |
| `effect.rain` | 24 × 60 | 0.5, 0 | 4 at 10 fps |  | Response returned: a short column of rain falling from a cloud onto the Cloudling below. | placeholder |
| `construct.kms-halo` | 160 × 90 | 0.5, 0.5 | 1 | between two points, stretched | KMS halo: a faint ring around a cloud whose data is encrypted with a KMS key, in that key's colour (Level 8). Stretched to fit around the cloud: tall round the bucket, flat round the database. | placeholder |

### Cloudlings

| Id | Size (px) | Anchor | Frames | Notes | Description | File |
| --- | --- | --- | --- | --- | --- | --- |
| `cloudling.hood-down.idle` | 34 × 58 | 0.5, 1 | 1 | hand at 0.85, 0.52 | Level 12's anonymous Cloudling, once he books a ticket: the black hoodie, hood down, his face showing, holding the string of a green kite. | placeholder |
| `cloudling.hood-down.cheer` | 34 × 58 | 0.5, 1 | 4 at 8 fps | hand at 0.85, 0.52 | The anonymous Cloudling with his hood down, jumping and cheering: his ticket is booked. | placeholder |
| `cloudling.hood-down.droop` | 34 × 58 | 0.5, 1 | 1 | hand at 0.85, 0.52 | The anonymous Cloudling with his hood down, drooping: his booking was stopped or timed out. | placeholder |
| `cloudling.costume.us-east-1` | 34 × 58 | 0.5, 1 | 1 |  | N. Virginia costume overlay (raincoat yellow), drawn over every friendly Cloudling in Levels set in N. Virginia. | placeholder |
| `cloudling.costume.eu-central-1` | 34 × 58 | 0.5, 1 | 1 |  | Frankfurt costume overlay (brick red), drawn over every friendly Cloudling in Levels set in Frankfurt. | placeholder |
| `cloudling.costume.sa-east-1` | 34 × 58 | 0.5, 1 | 1 |  | São Paulo costume overlay (teal), drawn over every friendly Cloudling in Levels set in São Paulo. | placeholder |
| `cloudling.costume.ap-northeast-1` | 34 × 58 | 0.5, 1 | 1 |  | Tokyo costume overlay (indigo), drawn over every friendly Cloudling in Levels set in Tokyo. | placeholder |

### Weather station (CloudWatch)

| Id | Size (px) | Anchor | Frames | Notes | Description | File |
| --- | --- | --- | --- | --- | --- | --- |
| `station.body` | 52 × 128 | 0.5, 1 | 1 | dial at 0.5, 0.3883; dial-face at 0.7568, 0.3883; dial-rim at 0.815, 0.3883; bell at 0.8087, 0.174; cups at 0.499, 0.0279; cups-end at 0.7526, 0.0279 | Simon's weather station of 10 December 2026, whole but for its bell: tripod, mast, anemometer, instrument box and the brass-bezelled dial, its face left blank. The game draws the dial's bands, tick and hand on the face (points: dial, its centre; dial-face and dial-rim, the face's and the bezel's edges), hangs the bell at bell and draws wind round the cups (cups, cups-end) while kites fly (ADR 0049). | `weather-station.webp` |
| `station.anemometer` | 36 × 14 | 0.5, 0.5 | 6 at 8 fps |  | Three cups at the top of the post, spinning faster with more kites in the air. Frames show one turn. Drawn only without station.body's picture, whose cups are painted in. | placeholder |
| `station.dial` | 52 × 52 | 0.5, 0.5 | 1 |  | The CPU dial's face, 0% at lower left round to 100% at lower right. The coloured bands and the scaling target's tick are drawn over it in code. Drawn only without station.body's picture, whose dial is painted in. | placeholder |
| `station.needle` | 24 × 6 | 0.12, 0.5 | 1 |  | The dial's hand. Turned about its anchor (the pivot) to show CPU, or in Level 11 the queue; it swings up during a CPU spike. Scaled to the dial it is drawn on; until it exists, the game draws one. | placeholder |
| `station.bell` | 10 × 11 | 0.5027, 0 | 1 |  | The alarm bell, hanging from its anchor; it swings while CloudWatch's alarm rings. Cut from Simon's weather station below its steel loop, with its brass link and clapper; hung at station.body's bell point. | `weather-station-bell.webp` |

### Regional scenes

| Id | Size (px) | Anchor | Frames | Notes | Description | File |
| --- | --- | --- | --- | --- | --- | --- |
| `scene.us-east-1.skyline` | 1280 × 135 | 0, 1 | 1 |  | N. Virginia (Levels 1–3): the skyline of Simon's watercolour spring painting (17 December 2026, in place of that of 15 December): cherry trees in blossom along the far edge of the field, a low line of buildings, and the Washington Monument and Capitol dome in the haze. Its bottom sits on the horizon; above the landmarks its painted sky fades out into the sky the game paints, which takes its colours from his (ADR 0053, 0056). 135 high, for the trees and the monument. | `n-virginia-skyline.webp` |
| `scene.us-east-1.ground` | 1280 × 164 | 0, 0 | 1 |  | N. Virginia: the field of Simon's watercolour spring painting (17 December 2026), bright fresh green, from the horizon to the bottom of the stage. The painting ends 14 pixels short of the stage's bottom, under the narrator's banner, where its last rows are mirrored. | `n-virginia-ground.webp` |
| `scene.eu-central-1.skyline` | 1280 × 200 | 0, 1 | 1 |  | Frankfurt (Levels 4–6): the far side of the river Main in Simon's watercolour deep-autumn painting (17 December 2026, in place of that of 15 December), seen from the south bank: the river, a row of trees in russet and gold, the banking district's towers, the cathedral's spire and the television tower. Its bottom sits on the horizon. 200 high, for the tallest tower's spire and the fade above it into the game's sky (ADR 0053, 0056). | `frankfurt-skyline.webp` |
| `scene.eu-central-1.ground` | 1280 × 164 | 0, 0 | 1 |  | Frankfurt: the riverside meadow of Simon's painting (17 December 2026), green touched with ochre and strewn with fallen leaves, from the horizon to the bottom of the stage. Its last 47 pixels, under the narrator's banner, are its own rows mirrored. | `frankfurt-ground.webp` |
| `scene.sa-east-1.skyline` | 1280 × 175 | 0, 1 | 1 |  | São Paulo (Levels 7–9): the city beyond Ibirapuera Park in Simon's watercolour summer painting (17 December 2026): the park's tree line, with flame trees in scarlet bloom and palms at either side and the white dome of the Oca, and the city's pale towers behind, among them a domed tower, a tall slim one, a long banded slab and two red-and-white radio masts. Its bottom sits on the horizon; above the masts its painted sky fades out into the game's, which takes its colours from his. 175 high, for the masts and the fade above them (ADR 0056). | `sao-paulo-skyline.webp` |
| `scene.sa-east-1.ground` | 1280 × 164 | 0, 0 | 1 |  | São Paulo: the lawn of Ibirapuera Park in Simon's summer painting (17 December 2026), lush green in strong sunlight, from the horizon to the bottom of the stage. Its last 6 pixels, under the narrator's banner, are its own rows mirrored. | `sao-paulo-ground.webp` |
| `scene.ap-northeast-1.skyline` | 1280 × 120 | 0, 1 | 1 |  | Tokyo: a faint, low-contrast skyline on the horizon: Tokyo Skytree and the high-rise skyline. Its bottom sits on the horizon. | placeholder |
| `scene.ap-northeast-1.dusk` | 1280 × 720 | 0, 0 | 1 |  | Level 12's backdrop at dusk (16:00 to about 19:00): a different part of Tokyo from Levels 10 and 11, sky, skyline and ground across the whole 1280 × 720 stage, in dim, warm evening light. Low contrast: the clouds and kites must stay the brightest things. Until it is in, the light is drawn in code (src/game/render.ts, drawLight). | placeholder |
| `scene.ap-northeast-1.night` | 1280 × 720 | 0, 0 | 1 |  | Level 12's backdrop at night, faded in over the dusk painting as the clock runs (full night from about 19:45): the same view, dark blue, with stars, a moon and the city's windows lit. The clouds stay pale, lit from below by the city. | placeholder |
| `scene.ap-northeast-1.ground` | 1280 × 164 | 0, 0 | 1 |  | Tokyo: the grassy ground strip, muted sage, from the horizon to the bottom of the stage. | placeholder |

### Narrator and interface

| Id | Size (px) | Anchor | Frames | Notes | Description | File |
| --- | --- | --- | --- | --- | --- | --- |
| `ui.narrator.idle` | 68 × 54 | 0.5, 0.5 | 1 |  | Professor Oktas, the narrator, beside the words in the bottom window: Simon's picture of 10 December 2026, rising from his cloud with a finger raised. Fitted inside the box without stretching. On a step that waits for the sky to change, he can be clicked (ADR 0047). | `professor-oktas.webp` |

### Between Regions

| Id | Size (px) | Anchor | Frames | Notes | Description | File |
| --- | --- | --- | --- | --- | --- | --- |
| `segue.world-map` | 1280 × 720 | 0, 0 | 1 |  | The map of the world the plane crosses between chapters (Levels 3 to 4, 6 to 7, 9 to 10), covering the stage. The four Regions sit where the game marks them: N. Virginia, Frankfurt, São Paulo and Tokyo (REGION_PLACES in src/game/segue.ts, an equirectangular map 1280 × 640 with 40 above and below). A 1990s game's flight map, in coloured pencil. | placeholder |
| `segue.plane` | 96 × 48 | 0.5, 0.5 | 1 |  | The plane, nose to the right, with a Cloudling engineer and the professor at its windows. It turns along the route and is mirrored when it flies west. A strip of frames may turn its propeller. | placeholder |

## Priority 3: finishing touches

### Sky constructs and effects

| Id | Size (px) | Anchor | Frames | Notes | Description | File |
| --- | --- | --- | --- | --- | --- | --- |
| `ui.padlock` | 14 × 16 | 0.5, 0.5 | 1 |  | Locked: this cloud cannot be changed in this level. | placeholder |

### Regional scenes

| Id | Size (px) | Anchor | Frames | Notes | Description | File |
| --- | --- | --- | --- | --- | --- | --- |
| `ui.paper` | 1280 × 720 | 0, 0 | 1 |  | The paper background behind everything. | placeholder |

### Start screen

| Id | Size (px) | Anchor | Frames | Notes | Description | File |
| --- | --- | --- | --- | --- | --- | --- |
| `ui.start-key-art` | 1280 × 720 | 0.5, 0.5 | 1 |  | The start screen: one picture with the title and the credit painted in. The Start button sits in the middle, under the Cloudling's front shoe, covering its heel (its place follows the painting, in src/ui/styles.css). About 16:9, covering the 1280 × 720 stage; drawn at 2636 × 1472. Simon's watercolour version of the same picture (17 December 2026, ADR 0056), its figures where they were, so the Start button stays in place. | `start-key-art.webp` |

## Planned: not drawn yet

These are on the list so they can be made, but the game does not draw them yet. Each one is
hooked up, with its entry checked by the tests, when the feature that shows it is built.

| Id | Size (px) | Description |
| --- | --- | --- |
| `kite.hostile.stolen` | 44 × 40 | A hostile kite carrying stolen raindrops down its string after a breach. |
| `effect.wind-lines` | 120 × 20 | Forwarded: a breeze along visible wind lines to the next cloud. |
| `construct.vpc-border` | 660 × 320 | The VPC's atlas-style dashed border (drawn in code for now). |
| `construct.az-divider` | 4 × 300 | The faint dotted line between Availability Zones (drawn in code for now). |
| `ui.narrator.pointing` | 68 × 54 | Professor Oktas, the narrator, pointing at something in the sky. The same box as ui.narrator.idle. |
| `ui.narrator.pleased` | 68 × 54 | Professor Oktas, the narrator, pleased, for a finished level. The same box as ui.narrator.idle. |
| `ui.link-preview` | 1200 × 630 | The link-preview crop of the key art. |
| `ui.field-guide-book` | 48 × 48 | The Field Guide to the Sky's book icon. |
