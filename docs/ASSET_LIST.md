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
  golden sunlight; without one, a soft glow cut to the base's shape is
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
| `cloudling.friendly.idle` | 42 × 72 | 0.5, 1 | 1 | hand at 0.85, 0.52 | A friendly Cloudling, standing, holding the string. The costume is a separate overlay per region. | placeholder |
| `cloudling.friendly.cheer` | 42 × 72 | 0.5, 1 | 4 at 8 fps | hand at 0.85, 0.52 | A friendly Cloudling, jumping and cheering: its kite was answered. The costume is a separate overlay per region. | placeholder |
| `cloudling.friendly.droop` | 42 × 72 | 0.5, 1 | 1 | hand at 0.85, 0.52 | A friendly Cloudling, drooping sadly: its kite was stopped or timed out. The costume is a separate overlay per region. | placeholder |
| `cloudling.hostile.idle` | 32 × 74 | 0.42, 0.99 | 1 | hand at 0.9, 0.29 | The hooded Cloudling, who flies the red kites: a black hoodie with the hood up, his face in shadow but for scowling eyes, black joggers and trainers, holding the string, glaring. Simon's sheet of 22 December 2026, cut by pose (ADR 0057). | `cloudling-hooded-idle.webp` |
| `cloudling.hostile.stamp` | 38 × 71 | 0.5, 0.98 | 1 | hand at 0.91, 0.51 | The hooded Cloudling, who flies the red kites, stamping, fists clenched and teeth gritted: his kite was stopped. Shaken in code, as the placeholder is. | `cloudling-hooded-stamp.webp` |
| `cloudling.hostile.snicker` | 27 × 69 | 0.52, 0.98 | 1 | hand at 0.8, 0.62 | The hooded Cloudling, who flies the red kites, snickering behind his hand, bent double: his kite got in (a breach). | `cloudling-hooded-snicker.webp` |
| `cloudling.operator.idle` | 33 × 74 | 0.47, 0.99 | 1 | hand at 0.91, 0.27 | Thiago, the shop's admin (Level 9) and the game's only operator: a broad-brimmed straw field hat with a dark band, the same in every region, a pale-teal shirt open over his chest, an ID badge on a lanyard, beige cargo shorts and flip-flops, holding the string of his box kite. Simon's sheet of 22 December 2026, cut by pose (ADR 0057). | `cloudling-thiago-idle.webp` |
| `cloudling.operator.cheer` | 41 × 73 | 0.44, 0.98 | 1 | hand at 0.88, 0.05 | Thiago, the shop's admin (Level 9) and the game's only operator, jumping for joy, arms up: his shell opened. Bounced in code while it shows. | `cloudling-thiago-cheer.webp` |
| `cloudling.operator.droop` | 28 × 71 | 0.6, 0.98 | 1 | hand at 0.87, 0.57 | Thiago, the shop's admin (Level 9) and the game's only operator, drooping, head down: he could not get in. | `cloudling-thiago-droop.webp` |

### Cloudlings: the cast

| Id | Size (px) | Anchor | Frames | Notes | Description | File |
| --- | --- | --- | --- | --- | --- | --- |
| `cloudling.virginia-1.idle` | 34 × 74 | 0.47, 0.99 | 1 | hand at 0.91, 0.28 | N. Virginia's first Cloudling (Levels 1–3, on the left): a young woman with a copper-red bob, a yellow raincoat over a striped top, jeans and red wellies, holding the string, smiling. Simon's sheet of 22 December 2026, cut by pose (ADR 0057). | `cloudling-virginia-1-idle.webp` |
| `cloudling.virginia-1.cheer` | 42 × 73 | 0.46, 0.98 | 1 | hand at 0.88, 0.06 | N. Virginia's first Cloudling (Levels 1–3, on the left), jumping for joy, arms up: her kite was answered. Bounced in code while it shows. | `cloudling-virginia-1-cheer.webp` |
| `cloudling.virginia-1.droop` | 26 × 72 | 0.51, 0.98 | 1 | hand at 0.85, 0.58 | N. Virginia's first Cloudling (Levels 1–3, on the left), drooping, head down: her kite was stopped or timed out. | `cloudling-virginia-1-droop.webp` |
| `cloudling.virginia-2.idle` | 34 × 74 | 0.47, 0.99 | 1 | hand at 0.91, 0.28 | N. Virginia's second Cloudling (Levels 1–3, in the middle): a young man with short twists, a navy jacket over a grey hoodie, jeans and white trainers, holding the string, smiling. Simon's sheet of 22 December 2026, cut by pose (ADR 0057). | `cloudling-virginia-2-idle.webp` |
| `cloudling.virginia-2.cheer` | 41 × 72 | 0.46, 0.98 | 1 | hand at 0.88, 0.07 | N. Virginia's second Cloudling (Levels 1–3, in the middle), jumping for joy, arms up: his kite was answered. Bounced in code while it shows. | `cloudling-virginia-2-cheer.webp` |
| `cloudling.virginia-2.droop` | 24 × 71 | 0.54, 0.98 | 1 | hand at 0.88, 0.6 | N. Virginia's second Cloudling (Levels 1–3, in the middle), drooping, head down: his kite was stopped or timed out. | `cloudling-virginia-2-droop.webp` |
| `cloudling.virginia-3.idle` | 32 × 74 | 0.47, 0.99 | 1 | hand at 0.91, 0.28 | N. Virginia's third Cloudling (Levels 1–3, on the right): a young woman with afro puffs, a red leather jacket, a denim skirt, black tights and navy boots, holding the string, smiling. Simon's sheet of 22 December 2026, cut by pose (ADR 0057). | `cloudling-virginia-3-idle.webp` |
| `cloudling.virginia-3.cheer` | 40 × 73 | 0.46, 0.98 | 1 | hand at 0.88, 0.07 | N. Virginia's third Cloudling (Levels 1–3, on the right), jumping for joy, arms up: her kite was answered. Bounced in code while it shows. | `cloudling-virginia-3-cheer.webp` |
| `cloudling.virginia-3.droop` | 27 × 73 | 0.59, 0.98 | 1 | hand at 0.86, 0.57 | N. Virginia's third Cloudling (Levels 1–3, on the right), drooping, head down: her kite was stopped or timed out. | `cloudling-virginia-3-droop.webp` |
| `cloudling.lena.idle` | 33 × 74 | 0.47, 0.99 | 1 | hand at 0.9, 0.28 | Lena, children's book publisher from Leipzig (Levels 4 and 6): her hair in a bun with a pencil through it, round glasses, a mustard scarf, a red cable-knit jumper, a tote bag, jeans and brown boots, holding the string, smiling. Simon's sheet of 22 December 2026, cut by pose (ADR 0057). | `cloudling-lena-idle.webp` |
| `cloudling.lena.cheer` | 41 × 74 | 0.45, 0.98 | 1 | hand at 0.87, 0.06 | Lena, children's book publisher from Leipzig (Levels 4 and 6), jumping for joy, arms up: her kite was answered. Bounced in code while it shows. | `cloudling-lena-cheer.webp` |
| `cloudling.lena.droop` | 24 × 74 | 0.55, 0.98 | 1 | hand at 0.87, 0.6 | Lena, children's book publisher from Leipzig (Levels 4 and 6), drooping, head down: her kite was stopped or timed out. | `cloudling-lena-droop.webp` |
| `cloudling.felix.idle` | 31 × 74 | 0.43, 0.99 | 1 | hand at 0.89, 0.27 | Felix, poet with a small press in Hamburg (Levels 4 and 6): sandy hair and beard, a navy scarf, a green cable-knit jumper, black jeans and boots, a notebook under his arm, holding the string, smiling. Simon's sheet of 22 December 2026, cut by pose (ADR 0057). | `cloudling-felix-idle.webp` |
| `cloudling.felix.cheer` | 39 × 71 | 0.48, 0.98 | 1 | hand at 0.89, 0.06 | Felix, poet with a small press in Hamburg (Levels 4 and 6), jumping for joy, one fist up, the notebook in his other hand: his kite was answered. Bounced in code while it shows. | `cloudling-felix-cheer.webp` |
| `cloudling.felix.droop` | 25 × 72 | 0.53, 0.98 | 1 | hand at 0.86, 0.6 | Felix, poet with a small press in Hamburg (Levels 4 and 6), drooping, eyes closed: his kite was stopped or timed out. | `cloudling-felix-droop.webp` |
| `cloudling.hannah.idle` | 33 × 74 | 0.48, 0.99 | 1 | hand at 0.91, 0.26 | Hannah, visitor from Sachsenhausen (Levels 5 and 6): a blonde braid, a camel coat over a cream jumper, jeans and boots, holding the string, smiling. Simon's sheet of 22 December 2026, cut by pose (ADR 0057). | `cloudling-hannah-idle.webp` |
| `cloudling.hannah.cheer` | 48 × 76 | 0.52, 0.99 | 1 | hand at 0.89, 0.08 | Hannah, visitor from Sachsenhausen (Levels 5 and 6), jumping for joy, arms up: her kite was answered. Bounced in code while it shows. | `cloudling-hannah-cheer.webp` |
| `cloudling.hannah.droop` | 40 × 72 | 0.5, 0.98 | 1 | hand at 0.9, 0.52 | Hannah, visitor from Sachsenhausen (Levels 5 and 6), arms out in exasperation: her kite was stopped or timed out. | `cloudling-hannah-droop.webp` |
| `cloudling.jonas.idle` | 34 × 74 | 0.46, 0.99 | 1 | hand at 0.91, 0.25 | Jonas, student from Mainz (Levels 5 and 6): tousled brown hair, a jumper striped black, red and gold, green cargo trousers, trainers and a rucksack, holding the string, smiling. Simon's sheet of 22 December 2026, cut by pose (ADR 0057). | `cloudling-jonas-idle.webp` |
| `cloudling.jonas.cheer` | 40 × 77 | 0.48, 0.98 | 1 | hand at 0.85, 0.08 | Jonas, student from Mainz (Levels 5 and 6), both fists up, feet on the ground: his kite was answered. Not bounced: Simon, "Jonas doesn't jump in the air". | `cloudling-jonas-cheer.webp` |
| `cloudling.jonas.droop` | 30 × 74 | 0.47, 0.98 | 1 | hand at 0.71, 0.37 | Jonas, student from Mainz (Levels 5 and 6), arms folded, sulking: his kite was stopped or timed out. | `cloudling-jonas-droop.webp` |
| `cloudling.visitor-woman.idle` | 31 × 68 | 0.46, 0.98 | 1 | hand at 0.89, 0.25 | A visitor to the book fair, not named (Level 5; and anyone in the crowds of Levels 4–6): an older woman with a grey bob and glasses, a grey coat and scarf, dark trousers and brown shoes, holding the string, smiling. Simon's sheet of 22 December 2026, cut by pose (ADR 0057). | `cloudling-visitor-woman-idle.webp` |
| `cloudling.visitor-woman.cheer` | 37 × 67 | 0.47, 0.98 | 1 | hand at 0.87, 0.06 | A visitor to the book fair, not named (Level 5; and anyone in the crowds of Levels 4–6), jumping for joy, fists up: her kite was answered. Bounced in code while it shows. | `cloudling-visitor-woman-cheer.webp` |
| `cloudling.visitor-woman.droop` | 24 × 67 | 0.49, 0.98 | 1 | hand at 0.86, 0.6 | A visitor to the book fair, not named (Level 5; and anyone in the crowds of Levels 4–6), drooping, head down: her kite was stopped or timed out. | `cloudling-visitor-woman-droop.webp` |
| `cloudling.visitor-man.idle` | 35 × 72 | 0.44, 0.99 | 1 | hand at 0.91, 0.28 | A visitor to the book fair, not named (Level 5; and anyone in the crowds of Levels 4–6): an older man, bald but for grey sides, with glasses, a brown jumper over a collared shirt, jeans and brown shoes, holding the string, smiling. Simon's sheet of 22 December 2026, cut by pose (ADR 0057). | `cloudling-visitor-man-idle.webp` |
| `cloudling.visitor-man.cheer` | 35 × 72 | 0.47, 0.98 | 1 | hand at 0.8, 0.28 | A visitor to the book fair, not named (Level 5; and anyone in the crowds of Levels 4–6), a thumbs up, feet on the ground: his kite was answered. Not bounced: Simon, "neither does the male anonymous visitor". | `cloudling-visitor-man-cheer.webp` |
| `cloudling.visitor-man.droop` | 30 × 72 | 0.48, 0.98 | 1 | hand at 0.8, 0.52 | A visitor to the book fair, not named (Level 5; and anyone in the crowds of Levels 4–6), hands in his pockets, glum: his kite was stopped or timed out. | `cloudling-visitor-man-droop.webp` |
| `cloudling.beatriz.idle` | 32 × 74 | 0.46, 0.99 | 1 | hand at 0.9, 0.29 | Beatriz, from Pinheiros (Levels 7–9): dark curls tied up in a teal headscarf, sunglasses on her head, gold hoops, a white vest top, teal shorts and flip-flops, holding the string, smiling. Simon's sheet of 22 December 2026, cut by pose (ADR 0057). | `cloudling-beatriz-idle.webp` |
| `cloudling.beatriz.cheer` | 40 × 73 | 0.46, 0.98 | 1 | hand at 0.87, 0.07 | Beatriz, from Pinheiros (Levels 7–9), jumping for joy, arms up: her kite was answered. Bounced in code while it shows. | `cloudling-beatriz-cheer.webp` |
| `cloudling.beatriz.droop` | 24 × 73 | 0.54, 0.98 | 1 | hand at 0.87, 0.6 | Beatriz, from Pinheiros (Levels 7–9), drooping, head down: her kite was stopped or timed out. | `cloudling-beatriz-droop.webp` |
| `cloudling.larissa.idle` | 33 × 74 | 0.47, 0.99 | 1 | hand at 0.91, 0.25 | Larissa, from Mooca (Levels 7 and 8): long wavy hair with sun-lightened ends, a hibiscus behind one ear, sunglasses on her head, a coral bikini top, a turquoise-and-coral sarong and flip-flops, holding the string, smiling. Simon's sheet of 22 December 2026, cut by pose (ADR 0057). | `cloudling-larissa-idle.webp` |
| `cloudling.larissa.cheer` | 41 × 76 | 0.46, 0.98 | 1 | hand at 0.88, 0.07 | Larissa, from Mooca (Levels 7 and 8), jumping for joy, arms up: her kite was answered. Bounced in code while it shows. | `cloudling-larissa-cheer.webp` |
| `cloudling.larissa.droop` | 27 × 72 | 0.51, 0.98 | 1 | hand at 0.86, 0.55 | Larissa, from Mooca (Levels 7 and 8), drooping, head down: her kite was stopped or timed out. | `cloudling-larissa-droop.webp` |
| `cloudling.camila.idle` | 33 × 74 | 0.48, 0.99 | 1 | hand at 0.91, 0.26 | Camila, from Santos (Levels 7 and 9): short silver hair under a straw sun hat with a teal ribbon, sunglasses, a tropical floral sundress, sandals and beaded bracelets, holding the string, smiling. Simon's sheet of 22 December 2026, cut by pose (ADR 0057). | `cloudling-camila-idle.webp` |
| `cloudling.camila.cheer` | 41 × 75 | 0.45, 0.98 | 1 | hand at 0.88, 0.06 | Camila, from Santos (Levels 7 and 9), jumping for joy, arms up: her kite was answered. Bounced in code while it shows. | `cloudling-camila-cheer.webp` |
| `cloudling.camila.droop` | 32 × 72 | 0.56, 0.98 | 1 | hand at 0.88, 0.64 | Camila, from Santos (Levels 7 and 9), drooping, head down: her kite was stopped or timed out. | `cloudling-camila-droop.webp` |
| `cloudling.rafael.idle` | 36 × 74 | 0.43, 0.99 | 1 | hand at 0.91, 0.27 | Rafael, from Vila Madalena (Level 8): a salt-and-pepper beard, a bucket hat, round sunglasses, a tropical-leaf shirt open over a white vest, khaki shorts and flip-flops, holding the string, smiling. Simon's sheet of 22 December 2026, cut by pose (ADR 0057). | `cloudling-rafael-idle.webp` |
| `cloudling.rafael.cheer` | 49 × 73 | 0.51, 0.98 | 1 | hand at 0.88, 0.07 | Rafael, from Vila Madalena (Level 8), jumping for joy, arms and legs out: his kite was answered. Bounced in code while it shows. | `cloudling-rafael-cheer.webp` |
| `cloudling.rafael.droop` | 34 × 72 | 0.53, 0.99 | 1 | hand at 0.86, 0.55 | Rafael, from Vila Madalena (Level 8), shaking his fist, cross: his kite was stopped or timed out. | `cloudling-rafael-droop.webp` |
| `cloudling.gabriel.idle` | 33 × 74 | 0.52, 0.99 | 1 | hand at 0.91, 0.26 | Gabriel, from Campinas (Levels 8 and 9): short black curls, a yellow vest, royal-blue football shorts and flip-flops, his football at his feet, one foot on the ball, holding the string. Simon's sheet of 22 December 2026, cut by pose (ADR 0057). | `cloudling-gabriel-idle.webp` |
| `cloudling.gabriel.cheer` | 39 × 56 | 0.51, 0.98 | 1 | hand at 0.88, 0.43 | Gabriel, from Campinas (Levels 8 and 9), down on one knee, fists up, the ball beside him: his kite was answered. Not bounced: Simon, 22 December 2026, he kneels to celebrate. | `cloudling-gabriel-cheer.webp` |
| `cloudling.gabriel.droop` | 58 × 40 | 0.6, 0.97 | 1 | hand at 0.82, 0.87 | Gabriel, from Campinas (Levels 8 and 9), lying on the ground on his side, the ball beside him: his kite was stopped or timed out. | `cloudling-gabriel-droop.webp` |
| `cloudling.visitor-girl.idle` | 24 × 60 | 0.42, 0.98 | 1 | hand at 0.87, 0.28 | A girl visiting the book fair, not named (anyone in the crowds of Levels 4–6): blonde plaits under a red bobble hat, a green duffel coat over a blue pinafore, red tights and brown boots, a picture book under her arm, holding the string, smiling. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-visitor-girl-idle.webp` |
| `cloudling.visitor-girl.cheer` | 33 × 59 | 0.45, 0.98 | 1 | hand at 0.89, 0.07 | A girl visiting the book fair, not named (anyone in the crowds of Levels 4–6), jumping for joy, arms up: her kite was answered. Bounced in code while it shows. | `cloudling-visitor-girl-cheer.webp` |
| `cloudling.visitor-girl.droop` | 22 × 59 | 0.49, 0.98 | 1 | hand at 0.86, 0.62 | A girl visiting the book fair, not named (anyone in the crowds of Levels 4–6), head down, her book at her side: her kite was stopped or timed out. | `cloudling-visitor-girl-droop.webp` |
| `cloudling.visitor-boy.idle` | 29 × 64 | 0.47, 0.98 | 1 | hand at 0.89, 0.27 | A boy visiting the book fair, not named (anyone in the crowds of Levels 4–6): tousled light-brown hair, round glasses, an orange hoodie under a navy puffer jacket, grey joggers and trainers, holding the string, grinning. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-visitor-boy-idle.webp` |
| `cloudling.visitor-boy.cheer` | 35 × 63 | 0.44, 0.98 | 1 | hand at 0.89, 0.07 | A boy visiting the book fair, not named (anyone in the crowds of Levels 4–6), jumping for joy, arms up: his kite was answered. Bounced in code while it shows. | `cloudling-visitor-boy-cheer.webp` |
| `cloudling.visitor-boy.droop` | 23 × 62 | 0.54, 0.98 | 1 | hand at 0.86, 0.57 | A boy visiting the book fair, not named (anyone in the crowds of Levels 4–6), head down, glum: his kite was stopped or timed out. | `cloudling-visitor-boy-droop.webp` |
| `cloudling.visitor-teen.idle` | 30 × 68 | 0.43, 0.98 | 1 | hand at 0.89, 0.26 | A teenage girl visiting the book fair, not named (anyone in the crowds of Levels 4–6): auburn hair in a high ponytail, a rainbow-striped scarf, a denim jacket over a grey hoodie, a tote bag of books, black jeans and white trainers, holding the string, smiling. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-visitor-teen-idle.webp` |
| `cloudling.visitor-teen.cheer` | 38 × 69 | 0.44, 0.98 | 1 | hand at 0.74, 0.25 | A teenage girl visiting the book fair, not named (anyone in the crowds of Levels 4–6), a peace sign, one foot kicked up behind her: her kite was answered. Not bounced: painted with her feet on the ground. | `cloudling-visitor-teen-cheer.webp` |
| `cloudling.visitor-teen.droop` | 23 × 68 | 0.53, 0.98 | 1 | hand at 0.86, 0.53 | A teenage girl visiting the book fair, not named (anyone in the crowds of Levels 4–6), head down, glum: her kite was stopped or timed out. | `cloudling-visitor-teen-droop.webp` |
| `cloudling.visitor-tall-man.idle` | 34 × 82 | 0.43, 0.99 | 1 | hand at 0.89, 0.29 | A tall man visiting the book fair, not named (anyone in the crowds of Levels 4–6): fair hair and a beard, glasses, a long charcoal coat, a red scarf, a takeaway coffee, jeans and brown boots, holding the string, smiling. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-visitor-tall-man-idle.webp` |
| `cloudling.visitor-tall-man.cheer` | 39 × 72 | 0.52, 0.99 | 1 | hand at 0.11, 0.28 | A tall man visiting the book fair, not named (anyone in the crowds of Levels 4–6), crouched in a fist pump, his coffee still in hand: his kite was answered. Not bounced: painted with his feet on the ground. | `cloudling-visitor-tall-man-cheer.webp` |
| `cloudling.visitor-tall-man.droop` | 40 × 83 | 0.52, 0.98 | 1 | hand at 0.86, 0.31 | A tall man visiting the book fair, not named (anyone in the crowds of Levels 4–6), wailing, his free hand thrown up, his coffee in the other: his kite was stopped or timed out. | `cloudling-visitor-tall-man-droop.webp` |
| `cloudling.visitor-flat-cap.idle` | 38 × 76 | 0.46, 0.99 | 1 | hand at 0.92, 0.27 | An older man in a flat cap visiting the book fair, not named (anyone in the crowds of Levels 4–6): a grey moustache, a navy pea coat over a checked shirt, a folded newspaper under his arm, grey trousers and black shoes, holding the string, smiling. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-visitor-flat-cap-idle.webp` |
| `cloudling.visitor-flat-cap.cheer` | 41 × 74 | 0.46, 0.98 | 1 | hand at 0.88, 0.11 | An older man in a flat cap visiting the book fair, not named (anyone in the crowds of Levels 4–6), jumping, both fists up, his paper under his arm: his kite was answered. Bounced in code while it shows. | `cloudling-visitor-flat-cap-cheer.webp` |
| `cloudling.visitor-flat-cap.droop` | 38 × 75 | 0.54, 0.98 | 1 | hand at 0.78, 0.41 | An older man in a flat cap visiting the book fair, not named (anyone in the crowds of Levels 4–6), scowling over his newspaper, Frankfurt Today, its headline CLOUD BROKEN AGAIN: his kite was stopped or timed out. The masthead was relettered at Simon's request (23 December 2026): the sheet's imitated a real paper's. | `cloudling-visitor-flat-cap-droop.webp` |
| `cloudling.visitor-grandmother.idle` | 28 × 62 | 0.44, 0.98 | 1 | hand at 0.89, 0.28 | A grandmother visiting the book fair, not named (anyone in the crowds of Levels 4–6): white curls under a plum cloche hat, round glasses on a chain, a long plum coat with a brooch, a walking stick and black shoes, holding the string, smiling. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-visitor-grandmother-idle.webp` |
| `cloudling.visitor-grandmother.cheer` | 40 × 67 | 0.56, 0.98 | 1 | hand at 0.87, 0.37 | A grandmother visiting the book fair, not named (anyone in the crowds of Levels 4–6), waving her walking stick in the air: her kite was answered. Not bounced: painted with her feet on the ground. | `cloudling-visitor-grandmother-cheer.webp` |
| `cloudling.visitor-grandmother.droop` | 26 × 59 | 0.52, 0.98 | 1 | hand at 0.33, 0.45 | A grandmother visiting the book fair, not named (anyone in the crowds of Levels 4–6), leaning on her stick with both hands, frowning over her glasses: her kite was stopped or timed out. | `cloudling-visitor-grandmother-droop.webp` |
| `cloudling.aoi.idle` | 34 × 74 | 0.47, 0.99 | 1 | hand at 0.9, 0.26 | Aoi, key animator (Levels 10–12): brown hair in a low ponytail, a pencil behind her ear, a camel duffel coat over a cream jumper, a grey scarf, fingerless gloves, jeans and brown boots, holding the string, smiling. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-aoi-idle.webp` |
| `cloudling.aoi.cheer` | 42 × 74 | 0.46, 0.98 | 1 | hand at 0.88, 0.07 | Aoi, jumping for joy, arms up: her kite was answered. Bounced in code while it shows. | `cloudling-aoi-cheer.webp` |
| `cloudling.aoi.droop` | 28 × 72 | 0.5, 0.98 | 1 | hand at 0.87, 0.62 | Aoi, head down, hands at her sides: her kite was stopped or timed out. | `cloudling-aoi-droop.webp` |
| `cloudling.haruto.idle` | 33 × 74 | 0.47, 0.99 | 1 | hand at 0.9, 0.27 | Haruto, colour artist (Level 10): messy black hair, round glasses, a navy puffer jacket over a mustard hoodie, a blue checked scarf, colour swatches in his pocket, grey jeans and white trainers, holding the string, smiling. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-haruto-idle.webp` |
| `cloudling.haruto.cheer` | 41 × 73 | 0.46, 0.99 | 1 | hand at 0.89, 0.07 | Haruto, jumping for joy, arms up: his kite was answered. Bounced in code while it shows. | `cloudling-haruto-cheer.webp` |
| `cloudling.haruto.droop` | 29 × 71 | 0.49, 0.98 | 1 | hand at 0.86, 0.53 | Haruto, head down, glum: his kite was stopped or timed out. | `cloudling-haruto-droop.webp` |
| `cloudling.mei.idle` | 34 × 74 | 0.47, 0.99 | 1 | hand at 0.9, 0.25 | Mei, in-between animator (Levels 10–12): a black bob with a fringe, a cream puffer jacket, a red scarf and red mittens, a tartan skirt, black tights and black boots, holding the string, smiling. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-mei-idle.webp` |
| `cloudling.mei.cheer` | 41 × 74 | 0.45, 0.98 | 1 | hand at 0.9, 0.08 | Mei, jumping for joy, arms up: her kite was answered. Bounced in code while it shows. | `cloudling-mei-cheer.webp` |
| `cloudling.mei.droop` | 26 × 72 | 0.51, 0.98 | 1 | hand at 0.88, 0.5 | Mei, head down, glum: her kite was stopped or timed out. | `cloudling-mei-droop.webp` |
| `cloudling.ren.idle` | 34 × 74 | 0.47, 0.99 | 1 | hand at 0.9, 0.24 | Ren, colour designer (Level 10): a shaved head under a navy bandana, a goatee, a charcoal jacket over a white T-shirt, black trousers and brown shoes, holding the string, grinning. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-ren-idle.webp` |
| `cloudling.ren.cheer` | 42 × 76 | 0.45, 0.98 | 1 | hand at 0.89, 0.07 | Ren, jumping for joy, arms up: his kite was answered. Bounced in code while it shows. | `cloudling-ren-cheer.webp` |
| `cloudling.ren.droop` | 25 × 72 | 0.49, 0.98 | 1 | hand at 0.88, 0.53 | Ren, head down, glum: his kite was stopped or timed out. | `cloudling-ren-droop.webp` |
| `cloudling.sora.idle` | 34 × 74 | 0.47, 0.99 | 1 | hand at 0.9, 0.25 | Sora, background painter (Level 10): greying hair, round glasses, a rust scarf, an olive quilted jacket over a paint-spattered apron, grey trousers and black shoes, holding the string. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-sora-idle.webp` |
| `cloudling.sora.cheer` | 29 × 75 | 0.5, 0.98 | 1 | hand at 0.76, 0.56 | Sora, smiling quietly, hands in pockets: the kite was answered. Not bounced: painted with their feet on the ground. | `cloudling-sora-cheer.webp` |
| `cloudling.sora.droop` | 24 × 74 | 0.53, 0.98 | 1 | hand at 0.72, 0.39 | Sora, arms folded, frowning: the kite was stopped or timed out. | `cloudling-sora-droop.webp` |
| `cloudling.kaito.idle` | 33 × 74 | 0.46, 0.99 | 1 | hand at 0.9, 0.25 | Kaito, animation supervisor (Levels 11 and 12): swept-back greying hair, rectangular glasses, a long black coat over a dark suit, a burgundy scarf, a tablet under his arm, black shoes, holding the string, smiling. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-kaito-idle.webp` |
| `cloudling.kaito.cheer` | 28 × 75 | 0.48, 0.98 | 1 | hand at 0.75, 0.57 | Kaito, a contented smile, his tablet at his side: his kite was answered. Not bounced: painted with his feet on the ground. | `cloudling-kaito-cheer.webp` |
| `cloudling.kaito.droop` | 28 × 74 | 0.56, 0.98 | 1 | hand at 0.45, 0.43 | Kaito, frowning at his tablet: his kite was stopped or timed out. | `cloudling-kaito-droop.webp` |
| `cloudling.akane.idle` | 34 × 74 | 0.47, 0.99 | 1 | hand at 0.9, 0.26 | Akane, Level 12's anonymous Cloudling once she books a ticket, her hood down: long black hair and a fringe, a black hoodie, a grey scarf, black leggings and red trainers, holding the string of a green kite, smiling. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-akane-idle.webp` |
| `cloudling.akane.cheer` | 42 × 81 | 0.47, 0.99 | 1 | hand at 0.89, 0.07 | Akane, her hood down, arms up, laughing: her ticket is booked. Not bounced: painted with her feet on the ground. | `cloudling-akane-cheer.webp` |
| `cloudling.akane.droop` | 25 × 72 | 0.51, 0.98 | 1 | hand at 0.89, 0.52 | Akane, her hood down, head down: her booking was stopped or timed out. | `cloudling-akane-droop.webp` |
| `cloudling.tokyo-girl.idle` | 24 × 60 | 0.42, 0.98 | 1 | hand at 0.88, 0.27 | A girl in the opening night's crowd, not named (anyone in the crowd of Level 12): black bunches under a cream bobble hat with ear flaps, a red duffel coat, a grey skirt, white tights and black boots, a picture book in her arms, holding the string, smiling. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-tokyo-girl-idle.webp` |
| `cloudling.tokyo-girl.cheer` | 33 × 59 | 0.44, 0.97 | 1 | hand at 0.89, 0.07 | A girl in the opening night's crowd, not named (anyone in the crowd of Level 12), jumping for joy, arms up: her kite was answered. Bounced in code while it shows. | `cloudling-tokyo-girl-cheer.webp` |
| `cloudling.tokyo-girl.droop` | 22 × 59 | 0.49, 0.98 | 1 | hand at 0.86, 0.62 | A girl in the opening night's crowd, not named (anyone in the crowd of Level 12), head down, her book at her side: her kite was stopped or timed out. | `cloudling-tokyo-girl-droop.webp` |
| `cloudling.tokyo-teen.idle` | 30 × 68 | 0.44, 0.98 | 1 | hand at 0.89, 0.26 | A teenage boy in the opening night's crowd, not named (anyone in the crowd of Level 12): spiky blue hair, headphones round his neck, a black-and-yellow puffer jacket over a grey hoodie, a phone, jeans and white trainers, holding the string, grinning. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-tokyo-teen-idle.webp` |
| `cloudling.tokyo-teen.cheer` | 37 × 67 | 0.47, 0.98 | 1 | hand at 0.9, 0.12 | A teenage boy in the opening night's crowd, not named (anyone in the crowd of Level 12), jumping, arms up, his phone in one hand: his kite was answered. Bounced in code while it shows. | `cloudling-tokyo-teen-cheer.webp` |
| `cloudling.tokyo-teen.droop` | 34 × 66 | 0.52, 0.98 | 1 | hand at 0.9, 0.41 | A teenage boy in the opening night's crowd, not named (anyone in the crowd of Level 12), furious, a fist up, teeth gritted: his kite was stopped or timed out. | `cloudling-tokyo-teen-droop.webp` |
| `cloudling.tokyo-woman.idle` | 31 × 66 | 0.49, 0.98 | 1 | hand at 0.91, 0.26 | A young woman in the opening night's crowd, not named (anyone in the crowd of Level 12): her hair in two buns with yellow ribbons, a cream knitted scarf, a camel jacket, a tote bag, a white skirt, white tights and white boots, holding the string, smiling. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-tokyo-woman-idle.webp` |
| `cloudling.tokyo-woman.cheer` | 44 × 65 | 0.43, 0.98 | 1 | hand at 0.86, 0.36 | A young woman in the opening night's crowd, not named (anyone in the crowd of Level 12), a high kick, fists up, one foot on the ground: her kite was answered. Not bounced: painted with her feet on the ground. | `cloudling-tokyo-woman-cheer.webp` |
| `cloudling.tokyo-woman.droop` | 43 × 60 | 0.53, 0.98 | 1 | hand at 0.93, 0.53 | A young woman in the opening night's crowd, not named (anyone in the crowd of Level 12), arms flung wide, crying out: her kite was stopped or timed out. | `cloudling-tokyo-woman-droop.webp` |
| `cloudling.tokyo-office-worker.idle` | 36 × 74 | 0.47, 0.99 | 1 | hand at 0.91, 0.25 | An office worker in the opening night's crowd, not named (anyone in the crowd of Level 12): short black hair, a navy overcoat over a grey suit and black tie, a briefcase, black shoes, holding the string, smiling. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-tokyo-office-worker-idle.webp` |
| `cloudling.tokyo-office-worker.cheer` | 45 × 75 | 0.45, 0.98 | 1 | hand at 0.19, 0.07 | An office worker in the opening night's crowd, not named (anyone in the crowd of Level 12), leaping, one fist punched in the air, his briefcase in the other hand: his kite was answered. Bounced in code while it shows. | `cloudling-tokyo-office-worker-cheer.webp` |
| `cloudling.tokyo-office-worker.droop` | 36 × 57 | 0.52, 0.98 | 1 | hand at 0.56, 0.39 | An office worker in the opening night's crowd, not named (anyone in the crowd of Level 12), slumped on his briefcase, arms folded: his kite was stopped or timed out. | `cloudling-tokyo-office-worker-droop.webp` |
| `cloudling.tokyo-tall-man.idle` | 35 × 82 | 0.43, 0.99 | 1 | hand at 0.9, 0.25 | A tall young man in the opening night's crowd, not named (anyone in the crowd of Level 12): a black beanie, round glasses, an olive parka over a black jumper, a lanyard pass, olive cargo trousers and brown boots, holding the string, smiling. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-tokyo-tall-man-idle.webp` |
| `cloudling.tokyo-tall-man.cheer` | 46 × 82 | 0.45, 0.98 | 1 | hand at 0.89, 0.07 | A tall young man in the opening night's crowd, not named (anyone in the crowd of Level 12), jumping for joy, arms up: his kite was answered. Bounced in code while it shows. | `cloudling-tokyo-tall-man-cheer.webp` |
| `cloudling.tokyo-tall-man.droop` | 28 × 80 | 0.5, 0.98 | 1 | hand at 0.87, 0.58 | A tall young man in the opening night's crowd, not named (anyone in the crowd of Level 12), head down, glum: his kite was stopped or timed out. | `cloudling-tokyo-tall-man-droop.webp` |
| `cloudling.tokyo-grandmother.idle` | 27 × 62 | 0.46, 0.98 | 1 | hand at 0.89, 0.26 | A grandmother in the opening night's crowd, not named (anyone in the crowd of Level 12): grey hair under a lilac knitted hat, a floral scarf, a quilted plum jacket, a handbag over her arm, a long grey skirt and black shoes, holding the string, smiling. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-tokyo-grandmother-idle.webp` |
| `cloudling.tokyo-grandmother.cheer` | 22 × 62 | 0.5, 0.98 | 1 | hand at 0.52, 0.34 | A grandmother in the opening night's crowd, not named (anyone in the crowd of Level 12), clapping, laughing: her kite was answered. Not bounced: painted with her feet on the ground. | `cloudling-tokyo-grandmother-cheer.webp` |
| `cloudling.tokyo-grandmother.droop` | 24 × 60 | 0.51, 0.98 | 1 | hand at 0.42, 0.41 | A grandmother in the opening night's crowd, not named (anyone in the crowd of Level 12), checking her watch, worried: her kite was stopped or timed out. | `cloudling-tokyo-grandmother-droop.webp` |
| `cloudling.hooded-tokyo.idle` | 32 × 74 | 0.43, 0.99 | 1 | hand at 0.9, 0.26 | The stranger who flies Tokyo's red kites (Level 10's, and the one who hides a script in Level 12's bookings): the hood of a black puffer jacket up over a black beanie, a black face mask, black cargo trousers and black-and-white trainers, holding the string, glaring. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). | `cloudling-hooded-tokyo-idle.webp` |
| `cloudling.hooded-tokyo.snicker` | 25 × 70 | 0.51, 0.98 | 1 | hand at 0.55, 0.45 | Tokyo's hooded stranger, snickering behind his hand: his kite got in (a breach). | `cloudling-hooded-tokyo-snicker.webp` |
| `cloudling.hooded-tokyo.stamp` | 33 × 73 | 0.48, 0.98 | 1 | hand at 0.9, 0.51 | Tokyo's hooded stranger, stamping, fists clenched and teeth gritted: his kite was stopped. Shaken in code, as the placeholder is. | `cloudling-hooded-tokyo-stamp.webp` |
| `cloudling.akane-hooded.idle` | 34 × 74 | 0.48, 0.99 | 1 | hand at 0.9, 0.25 | Akane, Level 12's anonymous Cloudling, before she books a ticket: the hood of her black hoodie up over long black hair and a fringe, a grey scarf, black leggings and red trainers, holding the string of a red kite, sullen. Simon's sheet of 23 December 2026, cut by pose (ADR 0057, 0060). One hooded pose on the sheet: it stands for every mood a red kite's Cloudling shows. | `cloudling-akane-hooded.webp` |
| `cloudling.akane-hooded.stamp` | 34 × 74 | 0.48, 0.99 | 1 | hand at 0.9, 0.25 | Akane with her hood up, her kite stopped (shaken in code): the same picture as her idle one, the sheet's one hooded pose. | `cloudling-akane-hooded.webp` |
| `cloudling.akane-hooded.snicker` | 34 × 74 | 0.48, 0.99 | 1 | hand at 0.9, 0.25 | Akane with her hood up, her kite through: the same picture as her idle one, the sheet's one hooded pose. | `cloudling-akane-hooded.webp` |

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
| `construct.kms-halo` | 160 × 90 | 0.5, 0.5 | 1 | between two points, stretched | KMS halo: a faint ring around a cloud whose data is encrypted with a KMS key, in that key's colour (Level 8). Stretched to fit around the cloud: tall round the bucket, flat round the database. | placeholder |

### Cloudlings

| Id | Size (px) | Anchor | Frames | Notes | Description | File |
| --- | --- | --- | --- | --- | --- | --- |
| `cloudling.hood-down.idle` | 42 × 72 | 0.5, 1 | 1 | hand at 0.85, 0.52 | Level 12's anonymous Cloudling, Akane, once she books a ticket: the black hoodie, hood down, her face showing, holding the string of a green kite. | placeholder |
| `cloudling.hood-down.cheer` | 42 × 72 | 0.5, 1 | 4 at 8 fps | hand at 0.85, 0.52 | Akane, the anonymous Cloudling, with her hood down, jumping and cheering: her ticket is booked. | placeholder |
| `cloudling.hood-down.droop` | 42 × 72 | 0.5, 1 | 1 | hand at 0.85, 0.52 | Akane, the anonymous Cloudling, with her hood down, drooping: her booking was stopped or timed out. | placeholder |
| `cloudling.costume.us-east-1` | 42 × 72 | 0.5, 1 | 1 |  | N. Virginia costume overlay (raincoat yellow), drawn over the shared friendly Cloudling in Levels set in N. Virginia: over any friendly Cloudling without pictures of its own (ADR 0057). | placeholder |
| `cloudling.costume.eu-central-1` | 42 × 72 | 0.5, 1 | 1 |  | Frankfurt costume overlay (brick red), drawn over the shared friendly Cloudling in Levels set in Frankfurt: over any friendly Cloudling without pictures of its own (ADR 0057). | placeholder |
| `cloudling.costume.sa-east-1` | 42 × 72 | 0.5, 1 | 1 |  | São Paulo costume overlay (teal), drawn over the shared friendly Cloudling in Levels set in São Paulo: over any friendly Cloudling without pictures of its own (ADR 0057). | placeholder |
| `cloudling.costume.ap-northeast-1` | 42 × 72 | 0.5, 1 | 1 |  | Tokyo costume overlay (indigo), drawn over the shared friendly Cloudling in Levels set in Tokyo: over any friendly Cloudling without pictures of its own (ADR 0057). | placeholder |

### Faces

| Id | Size (px) | Anchor | Frames | Notes | Description | File |
| --- | --- | --- | --- | --- | --- | --- |
| `face.hostile.idle` | 90 × 100 | 0, 0 | 1 |  | The hooded Cloudling's face for his speech bubble, glaring: shown until his kite flies. Head and shoulders, cut from Simon's sheet of 22 December 2026 (ADR 0059). | `face-hooded-idle.webp` |
| `face.hostile.snicker` | 90 × 100 | 0, 0 | 1 |  | The hooded Cloudling's face, snickering behind his hand: his kite got in. | `face-hooded-snicker.webp` |
| `face.hostile.stamp` | 90 × 100 | 0, 0 | 1 |  | The hooded Cloudling's face, furious, teeth gritted: his kite was stopped, or the level is done. | `face-hooded-stamp.webp` |
| `face.virginia-1.idle` | 90 × 100 | 0, 0 | 1 |  | N. Virginia's first Cloudling's face for her speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 22 December 2026 (ADR 0059). | `face-virginia-1-idle.webp` |
| `face.virginia-1.cheer` | 90 × 100 | 0, 0 | 1 |  | N. Virginia's first Cloudling's face, celebrating: the level done, the player still building. | `face-virginia-1-cheer.webp` |
| `face.virginia-1.droop` | 90 × 100 | 0, 0 | 1 |  | N. Virginia's first Cloudling's face, disappointed: her kite stopped or timed out. | `face-virginia-1-droop.webp` |
| `face.virginia-2.idle` | 90 × 100 | 0, 0 | 1 |  | N. Virginia's second Cloudling's face for his speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 22 December 2026 (ADR 0059). | `face-virginia-2-idle.webp` |
| `face.virginia-2.cheer` | 90 × 100 | 0, 0 | 1 |  | N. Virginia's second Cloudling's face, celebrating: the level done, the player still building. | `face-virginia-2-cheer.webp` |
| `face.virginia-2.droop` | 90 × 100 | 0, 0 | 1 |  | N. Virginia's second Cloudling's face, disappointed: his kite stopped or timed out. | `face-virginia-2-droop.webp` |
| `face.virginia-3.idle` | 90 × 100 | 0, 0 | 1 |  | N. Virginia's third Cloudling's face for her speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 22 December 2026 (ADR 0059). | `face-virginia-3-idle.webp` |
| `face.virginia-3.cheer` | 90 × 100 | 0, 0 | 1 |  | N. Virginia's third Cloudling's face, celebrating: the level done, the player still building. | `face-virginia-3-cheer.webp` |
| `face.virginia-3.droop` | 90 × 100 | 0, 0 | 1 |  | N. Virginia's third Cloudling's face, disappointed: her kite stopped or timed out. | `face-virginia-3-droop.webp` |
| `face.lena.idle` | 90 × 100 | 0, 0 | 1 |  | Lena's face for her speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 22 December 2026 (ADR 0059). | `face-lena-idle.webp` |
| `face.lena.cheer` | 90 × 100 | 0, 0 | 1 |  | Lena's face, celebrating: the level done, the player still building. | `face-lena-cheer.webp` |
| `face.lena.droop` | 90 × 100 | 0, 0 | 1 |  | Lena's face, disappointed: her kite stopped or timed out. | `face-lena-droop.webp` |
| `face.felix.idle` | 90 × 100 | 0, 0 | 1 |  | Felix's face for his speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 22 December 2026 (ADR 0059). | `face-felix-idle.webp` |
| `face.felix.cheer` | 90 × 100 | 0, 0 | 1 |  | Felix's face, celebrating: the level done, the player still building. | `face-felix-cheer.webp` |
| `face.felix.droop` | 90 × 100 | 0, 0 | 1 |  | Felix's face, disappointed: his kite stopped or timed out. | `face-felix-droop.webp` |
| `face.hannah.idle` | 90 × 100 | 0, 0 | 1 |  | Hannah's face for her speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 22 December 2026 (ADR 0059). | `face-hannah-idle.webp` |
| `face.hannah.cheer` | 90 × 100 | 0, 0 | 1 |  | Hannah's face, celebrating: the level done, the player still building. | `face-hannah-cheer.webp` |
| `face.hannah.droop` | 90 × 100 | 0, 0 | 1 |  | Hannah's face, angry: her kite stopped or timed out. | `face-hannah-droop.webp` |
| `face.jonas.idle` | 90 × 100 | 0, 0 | 1 |  | Jonas's face for his speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 22 December 2026 (ADR 0059). | `face-jonas-idle.webp` |
| `face.jonas.cheer` | 90 × 100 | 0, 0 | 1 |  | Jonas's face, celebrating: the level done, the player still building. | `face-jonas-cheer.webp` |
| `face.jonas.droop` | 90 × 100 | 0, 0 | 1 |  | Jonas's face, disappointed: his kite stopped or timed out. | `face-jonas-droop.webp` |
| `face.visitor-woman.idle` | 90 × 100 | 0, 0 | 1 |  | The book fair's woman visitor's face for her speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 22 December 2026 (ADR 0059). | `face-visitor-woman-idle.webp` |
| `face.visitor-woman.cheer` | 90 × 100 | 0, 0 | 1 |  | The book fair's woman visitor's face, celebrating: the level done, the player still building. | `face-visitor-woman-cheer.webp` |
| `face.visitor-woman.droop` | 90 × 100 | 0, 0 | 1 |  | The book fair's woman visitor's face, disappointed: her kite stopped or timed out. | `face-visitor-woman-droop.webp` |
| `face.visitor-man.idle` | 90 × 100 | 0, 0 | 1 |  | The book fair's man visitor's face for his speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 22 December 2026 (ADR 0059). | `face-visitor-man-idle.webp` |
| `face.visitor-man.cheer` | 90 × 100 | 0, 0 | 1 |  | The book fair's man visitor's face, celebrating: the level done, the player still building. | `face-visitor-man-cheer.webp` |
| `face.visitor-man.droop` | 90 × 100 | 0, 0 | 1 |  | The book fair's man visitor's face, disappointed: his kite stopped or timed out. | `face-visitor-man-droop.webp` |
| `face.beatriz.idle` | 90 × 100 | 0, 0 | 1 |  | Beatriz's face for her speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 22 December 2026 (ADR 0059). | `face-beatriz-idle.webp` |
| `face.beatriz.cheer` | 90 × 100 | 0, 0 | 1 |  | Beatriz's face, celebrating: the level done, the player still building. | `face-beatriz-cheer.webp` |
| `face.beatriz.droop` | 90 × 100 | 0, 0 | 1 |  | Beatriz's face, disappointed: her kite stopped or timed out. | `face-beatriz-droop.webp` |
| `face.larissa.idle` | 90 × 100 | 0, 0 | 1 |  | Larissa's face for her speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 22 December 2026 (ADR 0059). | `face-larissa-idle.webp` |
| `face.larissa.cheer` | 90 × 100 | 0, 0 | 1 |  | Larissa's face, celebrating: the level done, the player still building. | `face-larissa-cheer.webp` |
| `face.larissa.droop` | 90 × 100 | 0, 0 | 1 |  | Larissa's face, disappointed: her kite stopped or timed out. | `face-larissa-droop.webp` |
| `face.camila.idle` | 90 × 100 | 0, 0 | 1 |  | Camila's face for her speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 22 December 2026 (ADR 0059). | `face-camila-idle.webp` |
| `face.camila.cheer` | 90 × 100 | 0, 0 | 1 |  | Camila's face, celebrating: the level done, the player still building. | `face-camila-cheer.webp` |
| `face.camila.droop` | 90 × 100 | 0, 0 | 1 |  | Camila's face, disappointed: her kite stopped or timed out. | `face-camila-droop.webp` |
| `face.rafael.idle` | 90 × 100 | 0, 0 | 1 |  | Rafael's face for his speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 22 December 2026 (ADR 0059). | `face-rafael-idle.webp` |
| `face.rafael.cheer` | 90 × 100 | 0, 0 | 1 |  | Rafael's face, celebrating: the level done, the player still building. | `face-rafael-cheer.webp` |
| `face.rafael.droop` | 90 × 100 | 0, 0 | 1 |  | Rafael's face, angry: his kite stopped or timed out. | `face-rafael-droop.webp` |
| `face.gabriel.idle` | 90 × 100 | 0, 0 | 1 |  | Gabriel's face for his speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 22 December 2026 (ADR 0059). | `face-gabriel-idle.webp` |
| `face.gabriel.cheer` | 90 × 100 | 0, 0 | 1 |  | Gabriel's face, celebrating: the level done, the player still building. | `face-gabriel-cheer.webp` |
| `face.gabriel.droop` | 90 × 100 | 0, 0 | 1 |  | Gabriel's face, angry: his kite stopped or timed out. | `face-gabriel-droop.webp` |
| `face.operator.idle` | 90 × 100 | 0, 0 | 1 |  | Thiago's face for his speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 22 December 2026 (ADR 0059). | `face-thiago-idle.webp` |
| `face.operator.cheer` | 90 × 100 | 0, 0 | 1 |  | Thiago's face, celebrating: the level done, the player still building. | `face-thiago-cheer.webp` |
| `face.operator.droop` | 90 × 100 | 0, 0 | 1 |  | Thiago's face, disappointed: his kite stopped or timed out. | `face-thiago-droop.webp` |
| `face.aoi.idle` | 90 × 100 | 0, 0 | 1 |  | Aoi's face for her speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 23 December 2026 (ADR 0059, 0060). | `face-aoi-idle.webp` |
| `face.aoi.cheer` | 90 × 100 | 0, 0 | 1 |  | Aoi's face, celebrating: the level done, the player still building. | `face-aoi-cheer.webp` |
| `face.aoi.droop` | 90 × 100 | 0, 0 | 1 |  | Aoi's face, disappointed: her kite stopped or timed out. | `face-aoi-droop.webp` |
| `face.haruto.idle` | 90 × 100 | 0, 0 | 1 |  | Haruto's face for his speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 23 December 2026 (ADR 0059, 0060). | `face-haruto-idle.webp` |
| `face.haruto.cheer` | 90 × 100 | 0, 0 | 1 |  | Haruto's face, celebrating: the level done, the player still building. | `face-haruto-cheer.webp` |
| `face.haruto.droop` | 90 × 100 | 0, 0 | 1 |  | Haruto's face, disappointed: his kite stopped or timed out. | `face-haruto-droop.webp` |
| `face.mei.idle` | 90 × 100 | 0, 0 | 1 |  | Mei's face for her speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 23 December 2026 (ADR 0059, 0060). | `face-mei-idle.webp` |
| `face.mei.cheer` | 90 × 100 | 0, 0 | 1 |  | Mei's face, celebrating: the level done, the player still building. | `face-mei-cheer.webp` |
| `face.mei.droop` | 90 × 100 | 0, 0 | 1 |  | Mei's face, disappointed: her kite stopped or timed out. | `face-mei-droop.webp` |
| `face.ren.idle` | 90 × 100 | 0, 0 | 1 |  | Ren's face for his speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 23 December 2026 (ADR 0059, 0060). | `face-ren-idle.webp` |
| `face.ren.cheer` | 90 × 100 | 0, 0 | 1 |  | Ren's face, celebrating: the level done, the player still building. | `face-ren-cheer.webp` |
| `face.ren.droop` | 90 × 100 | 0, 0 | 1 |  | Ren's face, disappointed: his kite stopped or timed out. | `face-ren-droop.webp` |
| `face.sora.idle` | 90 × 100 | 0, 0 | 1 |  | Sora's face for the speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 23 December 2026 (ADR 0059, 0060). | `face-sora-idle.webp` |
| `face.sora.cheer` | 90 × 100 | 0, 0 | 1 |  | Sora's face, celebrating: the level done, the player still building. | `face-sora-cheer.webp` |
| `face.sora.droop` | 90 × 100 | 0, 0 | 1 |  | Sora's face, cross: the kite stopped or timed out. | `face-sora-droop.webp` |
| `face.kaito.idle` | 90 × 100 | 0, 0 | 1 |  | Kaito's face for his speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 23 December 2026 (ADR 0059, 0060). | `face-kaito-idle.webp` |
| `face.kaito.cheer` | 90 × 100 | 0, 0 | 1 |  | Kaito's face, celebrating: the level done, the player still building. | `face-kaito-cheer.webp` |
| `face.kaito.droop` | 90 × 100 | 0, 0 | 1 |  | Kaito's face, worried: his kite stopped or timed out. | `face-kaito-droop.webp` |
| `face.akane.idle` | 90 × 100 | 0, 0 | 1 |  | Akane's, her hood down, face for her speech bubble, happy: shown by default. Head and shoulders, cut from Simon's sheet of 23 December 2026 (ADR 0059, 0060). | `face-akane-idle.webp` |
| `face.akane.cheer` | 90 × 100 | 0, 0 | 1 |  | Akane's, her hood down, face, celebrating: the level done, the player still building. | `face-akane-cheer.webp` |
| `face.akane.droop` | 90 × 100 | 0, 0 | 1 |  | Akane's, her hood down, face, disappointed: her kite stopped or timed out. | `face-akane-droop.webp` |
| `face.hooded-tokyo.idle` | 90 × 100 | 0, 0 | 1 |  | Tokyo's hooded stranger's face for his speech bubble, glaring over his mask: shown until his kite flies. Head and shoulders, cut from Simon's sheet of 23 December 2026 (ADR 0059, 0060). | `face-hooded-tokyo-idle.webp` |
| `face.hooded-tokyo.snicker` | 90 × 100 | 0, 0 | 1 |  | Tokyo's hooded stranger's face, snickering behind his hand: his kite got in. | `face-hooded-tokyo-snicker.webp` |
| `face.hooded-tokyo.stamp` | 90 × 100 | 0, 0 | 1 |  | Tokyo's hooded stranger's face, furious, teeth gritted: his kite was stopped, or the level is done. | `face-hooded-tokyo-stamp.webp` |
| `face.akane-hooded.idle` | 90 × 100 | 0, 0 | 1 |  | Akane's face with her hood up, sullen: shown until she books a ticket. Head and shoulders, cut from Simon's sheet of 23 December 2026 (ADR 0059, 0060). One hooded pose on the sheet: it stands for every mood she shows before then. | `face-akane-hooded.webp` |
| `face.akane-hooded.stamp` | 90 × 100 | 0, 0 | 1 |  | Akane's face with her hood up: the same portrait as her idle one, when her kite is stopped. | `face-akane-hooded.webp` |
| `face.akane-hooded.snicker` | 90 × 100 | 0, 0 | 1 |  | Akane's face with her hood up: the same portrait as her idle one, if her kite gets through. | `face-akane-hooded.webp` |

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
| `scene.us-east-1.front` | 1280 × 135 | 0, 1 | 1 |  | N. Virginia: the cherry trees, the Washington Monument, the Capitol and the city, cut out of the same painting as the skyline and drawn again over the clouds, so the clouds pass behind them (ADR 0062). A new skyline painting needs a new cut-out (public/art/README.md). | `n-virginia-front.webp` |
| `scene.us-east-1.ground` | 1280 × 164 | 0, 0 | 1 |  | N. Virginia: the field of Simon's watercolour spring painting (17 December 2026), bright fresh green, from the horizon to the bottom of the stage. The painting ends 14 pixels short of the stage's bottom, under the narrator's banner, where its last rows are mirrored. | `n-virginia-ground.webp` |
| `scene.eu-central-1.skyline` | 1280 × 200 | 0, 1 | 1 |  | Frankfurt (Levels 4–6): the far side of the river Main in Simon's watercolour deep-autumn painting (17 December 2026, in place of that of 15 December), seen from the south bank: the river, a row of trees in russet and gold, the banking district's towers, the cathedral's spire and the television tower. Its bottom sits on the horizon. 200 high, for the tallest tower's spire and the fade above it into the game's sky (ADR 0053, 0056). | `frankfurt-skyline.webp` |
| `scene.eu-central-1.front` | 1280 × 200 | 0, 1 | 1 |  | Frankfurt: the towers, the cathedral, the trees, the far bank and the river, cut out of the same painting as the skyline and drawn again over the clouds, so the clouds pass behind them (ADR 0062). A new skyline painting needs a new cut-out (public/art/README.md). | `frankfurt-front.webp` |
| `scene.eu-central-1.ground` | 1280 × 164 | 0, 0 | 1 |  | Frankfurt: the riverside meadow of Simon's painting (17 December 2026), green touched with ochre and strewn with fallen leaves, from the horizon to the bottom of the stage. Its last 47 pixels, under the narrator's banner, are its own rows mirrored. | `frankfurt-ground.webp` |
| `scene.sa-east-1.skyline` | 1280 × 175 | 0, 1 | 1 |  | São Paulo (Levels 7–9): the city beyond Ibirapuera Park in Simon's watercolour summer painting (17 December 2026): the park's tree line, with flame trees in scarlet bloom and palms at either side and the white dome of the Oca, and the city's pale towers behind, among them a domed tower, a tall slim one, a long banded slab and two red-and-white radio masts. Its bottom sits on the horizon; above the masts its painted sky fades out into the game's, which takes its colours from his. 175 high, for the masts and the fade above them (ADR 0056). | `sao-paulo-skyline.webp` |
| `scene.sa-east-1.front` | 1280 × 175 | 0, 1 | 1 |  | São Paulo: the towers and radio masts, the Oca's dome, the park's trees and palms, cut out of the same painting as the skyline and drawn again over the clouds, so the clouds pass behind them (ADR 0062). A new skyline painting needs a new cut-out (public/art/README.md). | `sao-paulo-front.webp` |
| `scene.sa-east-1.ground` | 1280 × 164 | 0, 0 | 1 |  | São Paulo: the lawn of Ibirapuera Park in Simon's summer painting (17 December 2026), lush green in strong sunlight, from the horizon to the bottom of the stage. Its last 6 pixels, under the narrator's banner, are its own rows mirrored. | `sao-paulo-ground.webp` |
| `scene.ap-northeast-1.skyline` | 1280 × 200 | 0, 1 | 1 |  | Tokyo in winter (Levels 10–12): the far side of a park in Simon's watercolour painting of 23 December 2026: bare trees, ginkgos in gold and pines along a hedge with red camellias, globe lamps, the city's towers and a red-and-white lattice tower, snow-capped Mount Fuji in the distance, under a clear blue sky. Its bottom sits on the horizon. 200 high, for the tower's spire and the fade above it into the game's sky (ADR 0053, 0060). | `tokyo-skyline.webp` |
| `scene.ap-northeast-1.front` | 1280 × 200 | 0, 1 | 1 |  | Tokyo: the towers, the lattice tower, the trees, the hedge and the lamps, but not Mount Fuji, which is as far off as the sky, cut out of the same painting as the skyline and drawn again over the clouds, so the clouds pass behind them (ADR 0062). A new skyline painting needs a new cut-out (public/art/README.md). | `tokyo-front.webp` |
| `scene.ap-northeast-1.night` | 1280 × 720 | 0, 0 | 1 |  | Tokyo at night (Level 12), across the whole 1280 × 720 stage: Simon's night painting of the same park (23 December 2026), deep blue, with stars, a crescent moon, the city's windows and the tower lit, and the park's lamps glowing. Faded in over the day's skyline and ground as the clock runs, full night from about 19:45. As it was painted, only scaled and placed, its horizon on the game's, its last rows mirrored, and its moon moved down out from under the top bar (ADR 0060). | `tokyo-night.webp` |
| `scene.ap-northeast-1.night-front` | 1280 × 200 | 0, 1 | 1 |  | Tokyo at night (Level 12): the same buildings and trees cut out of the night painting. With the day's cut-out it is the stencil through which the evening's backdrop is drawn again over the clouds (ADR 0062). | `tokyo-night-front.webp` |
| `scene.ap-northeast-1.ground` | 1280 × 164 | 0, 0 | 1 |  | Tokyo: the park's lawn in Simon's painting (23 December 2026), winter-gold and green, strewn with fallen leaves, from the horizon to the bottom of the stage. Its last 34 pixels, under the narrator's banner, are its own rows mirrored. | `tokyo-ground.webp` |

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
| `scene.ap-northeast-1.dusk` | 1280 × 720 | 0, 0 | 1 |  | Optional: Level 12's backdrop at dusk (16:00 to about 19:00), the same park as Simon's day and night paintings, sky, skyline and ground across the whole 1280 × 720 stage, in dim, warm evening light. Low contrast: the clouds and kites must stay the brightest things. Until it is in, the code paints the evening's glow over the day's sky (src/game/render.ts, drawLight), and the night painting fades in over both (ADR 0060). | placeholder |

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
