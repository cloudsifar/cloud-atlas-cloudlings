# Final art

Put a picture here and name it in `assets/manifest.json` (`"file": "stratocumulus-load-balancer.webp"`).
Vite copies this folder to the top of `dist/` unchanged, and the game loads
`art/<file>` relative to the page. Until an entry names a file, or if its file fails to
load, the game draws its placeholder in code.

What to make, at what size, with which anchor, frames and layers, is listed in
`docs/ASSET_LIST.md`, generated from the manifest (`npm run assets:list`).

## Adding a picture

1. Save it here, in `public/art/`, as WebP (PNG works too), with a lowercase name and
   hyphens: `start-key-art.webp`. Keep transparency where the entry needs it (clouds,
   Cloudlings, kites). Draw at twice the listed size; the game scales it to the listed
   size. The sky is drawn at 1280 × 720 and the page enlarges it to fit the window, so
   today the extra detail is lost on a large screen: it is there for a sharper canvas.
2. In `assets/manifest.json`, find the entry (`"ui.start-key-art"`) and change
   `"file": null` to `"file": "start-key-art.webp"`. Nothing else needs to change.
3. Run `npm run assets:list` to bring `docs/ASSET_LIST.md` up to date (a test checks it,
   and another checks the named file is here).
4. Check it: `npm run dev` and look; then `npm test` and `npm run lint` (run
   `npm run format` if Prettier complains).
5. Commit the picture, the manifest and the asset list together.

## The start screen

- `ui.start-key-art` (`start-key-art.webp`, Simon's painting of 4 December 2026): one
  picture, with the title and the credit painted in, covering the whole screen (about
  16:9). The page's heading stays for screen readers, unseen. The Start button sits in
  the middle, under the Cloudling's front shoe, covering its heel, as though his next step
  presses it; its place follows this painting (`.start-overlay.with-key-art` in
  `src/ui/styles.css`), so a new painting with a different layout may want it moved.

## The narrator

- `professor-oktas.webp`: Professor Oktas (`ui.narrator.idle`), Simon's picture of 10
  December 2026, rising from his cloud with a finger raised, in the narrator's window
  beside each step's words. It was drawn large (2208 × 1743) and is kept whole: trimmed
  to the painting and fitted, without stretching, into twice its 68 × 54 box. 68 is the
  widest that left every step's words as they were in the window (ADR 0047).
- `professor-pointing.webp` and `professor-pleased.webp`: his other two poses, of 24
  December 2026, cut and fitted the same (ADR 0067). He points up at the sky while it is the
  player's turn, and is pleased once the level is done.
- `professor-guide-idle.webp`, `-pointing` and `-pleased` (`ui.guide.*`): the same three poses,
  large, for his tour of the screen on Level 1 (ADR 0072). Each fitted into 180 × 142, about a
  subnet's height, standing on its lower edge, and stored at twice that. His head is the same size
  in all three, so he doesn't jump. He points only to the right; the game turns the picture round
  for the left.
- `field-guide-book.webp` (`ui.field-guide-book`): the Field Guide's cover, beside "What you
  learned" in a level's results until the Field Guide itself is built.

## The weather station

- `weather-station.webp`: CloudWatch's weather station (`station.body`), Simon's picture
  of 10 December 2026: tripod, mast, anemometer, instrument box and a brass-bezelled
  dial with its face left blank. Drawn at 1356 × 2421, it is trimmed to the painting and
  fitted, without stretching, into twice its 52 × 128 box: 128 is as tall as it can stand
  under a bucket's caption (Levels 4 and 12), and the readout in the open sky above it
  (Levels 5 and 6) stands 12 pixels higher than it did over the pencil station.
- `weather-station-bell.webp`: its bell (`station.bell`), cut out below the steel loop it
  hangs from, with its brass link and clapper, so it can still swing when the alarm
  rings. It hangs at the station's `bell` point.
- The game draws on the blank face: the bands, the scaling target's tick and the hand
  (CPU in Levels 4, 5, 6 and 12; the queue in Level 11), at the `dial` point, out to
  `dial-face`. The painted cups can't spin, so while kites fly the wind is drawn round
  them. The points were measured on the painting (ADR 0049); a new picture needs them
  measured again.

## The clouds

Simon's first clouds (10 December 2026), each named for the genus he drew it as (ADR
0045):

- `stratus-internet-gateway.webp`: the Internet Gateway, a gate in low mist.
- `stratocumulus-load-balancer.webp`: the load balancer, a balance in a broad sheet.
- `altocumulus-ec2-instance.webp`: an EC2 instance, a server rack in its cloud. Auto
  Scaling fleet cloudlets (`cloud.altocumulus.fleet-instance`) name the same file.
- `cumulonimbus-s3-bucket.webp`: the S3 bucket, a storm tower with "S3" in its cloud.
  Level 11's two stacked buckets (`cloud.cumulonimbus.s3-bucket-pair`) name the same file.

The gateway, load balancer and instance were drawn wider than their boxes. The game
stretches a picture to fill its box, so each was trimmed to its cloud and fitted inside
the box without stretching (at twice the size, centred, the spare height left
transparent): they read a little flatter than the placeholders. The S3 bucket was drawn
wider too, and Simon chose to let it stretch: it fills its column, as a lone bucket
must (ADR 0042), and squats a little as one of Level 11's pair. **Draw a new cloud at its box's proportions** (the sizes in
`docs/ASSET_LIST.md`) and it fills the box as drawn.

His next six (10 December 2026), five to prompts and his own Cognito picture, each with
the genus he gave its service (ADR 0045, addendum):

- `cumulus-nat-gateway.webp`: the NAT Gateway, a red PO box in a fair-weather cumulus, a
  letter in its slot.
- `cirrus-iam-role.webp`: an IAM role, cirrus wisps streaming round a hard hat.
- `altostratus-rds-database.webp`: an RDS database, a silver stack of disks in a flat
  sheet. A Multi-AZ standby is the same picture, drawn faint.
- `waf-net.webp`: the AWS WAF web ACL, a rope net tied at each end to a puff of cloud.
- `cirrostratus-kms-key.webp`: a KMS key, a brass key lying in a thin veil.
- `cirrus-cognito-user-pool.webp`: a Cognito user pool, a figure of cloud in a hat and
  turned-up collar, incognito.

They were fitted in the same way (ADR 0050), so the RDS sheet and the KMS veil read
flatter than their boxes, the Cognito figure narrower, and the net hangs about 262
pixels wide under the load balancer's 300. The IAM role's and the KMS key's wisps ran
off the sides of their pictures, so their last 4% at each side fades out.
`altocumulus-auto-scaling-group.webp` was made from the EC2 instance's picture: three of
its cloudlets, for the Auto Scaling group in the tray and while it is dragged. In the
sky a group is one fleet cloudlet per instance.

Then five more (10 December 2026), to prompts:

- `cirrocumulus-session-manager.webp`: Session Manager, a blank terminal window set into a
  rippled mackerel sky.
- `efs-mist.webp` and `efs-cabinet.webp`: an EFS file system, a long mist with filing
  cabinets standing in it.
- `ebs-wisp.webp`: an EBS volume, a curled wisp holding a silver disc.
- `nimbostratus-sns-topic.webp`: an SNS topic, a rain cloud whose rain falls in four
  separate streams.
- `nimbostratus-sqs-queue.webp`: an SQS queue, a heavier rain cloud whose rain hangs in
  curtains that fade before they land.

The EFS mist is drawn as long as both zones (580 pixels in Level 10, 360 in Level 11), so
its picture was split (ADR 0051): the mist, with the cabinets painted out, stretches to
that length, and one cabinet, cut out, is stood in it at its own proportions wherever the
mist's labels leave room. The EBS wisp was drawn rounder than its 64 × 22 box, so the box
became 40 × 26.

And the last five (15 December 2026), with Simon's own redesigns of two of them:

- `altocumulus-lambda-function.webp`: a Lambda function, a smooth lens of cloud with a
  thick yellow lightning bolt in the shape of a lambda flashing through it: "a quick
  flash process inside the cloud, rather than the catastrophic weather event outage".
- `altostratus-dynamodb-table.webp`: a DynamoDB table, a wavy sheet with six dark blue
  cubes in it.
- `cloudwatch-alarm-plate.webp`: a CloudWatch alarm, a blank cream and brass nameplate
  for the station's post, which the game writes on.
- `stratus-route53-zone.webp`: a Route 53 hosted zone, a fog bank with a 1990s New York
  phone booth and a crossroads street sign rising out of it. Simon's idea: a phone book
  gives a name's address, where a signpost only points the way.
- `stratus-cloudfront-distribution.webp`: a CloudFront distribution, ragged fog with
  glowing paper lanterns.

The Lambda bolt and the CloudFront lanterns are cut out as emblems (below), and the alarm
plate is drawn in its own colours, as the station it hangs on is (ADR 0053).

The tray draws each cloud's box scaled down without stretching (a box flatter than 4:1
at 4:1), so a long, flat cloud is a thin strip there. A cloud being dragged is its
picture, pale.

A cloud's colours are multiplied by its band's blue, grey when it fails and red when it
is compromised, so near-neutral pencil work keeps its look. Strong colours shift: the
NAT Gateway's red PO box stays red under the palest blue, but brass or yellow turns
olive. So a coloured emblem is cut out of its picture into a layer of its own (`emblem`
in the manifest, ADR 0052), drawn over the tinted cloud in its own colours; only grey and
red tint it. The KMS key's brass was the first (`cirrostratus-kms-key-emblem.webp`).

A PNG that shows a checkerboard where it should be transparent has the checkerboard painted in: it needs
cutting out first, or every cloud effect (the tint, the gold and white flashes, the red
and smoke) fills its rectangle. The S3 bucket's was cut out along its dark outline.

## The landscapes

Each Region's scenery is two layers: its skyline, standing on the horizon, and its ground,
from the horizon to the bottom of the stage. The sky above is painted by the game, so
Level 12's dusk and night can change it. Simon paints a Region as one 16:9 picture, the
ground the bottom quarter and the skyline reaching a third of the way up, and it is cut
in two (ADR 0053):

- scaled so its width is the stage's, its horizon on the game's (556 pixels down);
- the skyline layer is the picture above the horizon, its painted sky fading out over the
  top of the layer into the game's sky, which takes its colours from the picture;
- the ground layer is the picture below the horizon. Where the picture ends before the
  stage does, its last rows are mirrored: the narrator's banner covers them.

All four in Simon's watercolours, of 17 December 2026 (ADR 0056) and, for Tokyo, 23
December (ADR 0060):

- N. Virginia in spring (`n-virginia-skyline.webp`, `n-virginia-ground.webp`), with
  cherry trees in blossom, the Washington Monument and the Capitol under a clear blue
  sky; its skyline layer 135 high;
- Frankfurt in deep autumn (`frankfurt-skyline.webp`, `frankfurt-ground.webp`), from the
  south bank of the Main, under a misty grey-blue sky; its skyline layer 200 high, for
  the tallest tower's spire;
- São Paulo in high summer (`sao-paulo-skyline.webp`, `sao-paulo-ground.webp`), from the
  lawn of Ibirapuera Park, the city's towers and radio masts beyond the trees, the sky
  hot blue overhead and hazy over the city; its skyline layer 175 high, for the masts;
- Tokyo in winter (`tokyo-skyline.webp`, `tokyo-ground.webp`), across a park's lawn: bare
  trees, ginkgos and pines, the city's towers and a red-and-white lattice tower, Mount
  Fuji beyond, under a clear blue sky; its skyline layer 200 high, for the tower's spire.

The skyline layer is as tall as the painting's tallest landmark, plus room for the fade
above it, so the fade never cuts a spire off.

Each skyline has a cut-out of its buildings and trees (`<region>-front.webp`,
`scene.<region>.front`; ADR 0062), the same size and in the same place, drawn again over the
clouds so that the city stands in front of them. **A new skyline needs a new cut-out.** It is
the skyline layer with its sky made transparent:

- the sky is found by flooding down from the top of the picture, through haze and paper
  grain, which change gradually, and stopping at drawn edges. By colour alone it fails: São
  Paulo's haze and Tokyo's glow at the horizon are the colours of their buildings;
- between a bare tree's branches, where the flood can't reach, a pixel is sky if it is the
  colour of the sky around the tree;
- its edges are softened by how far each pixel's colour is from the sky's;
- Mount Fuji is left out: it is as far off as the sky, and a cloud can pass in front of it;
- Tokyo's night has its own (`tokyo-night-front.webp`, `scene.ap-northeast-1.night-front`),
  cut from the night painting. In the evening the two are only a stencil: the game draws the
  backdrop, as it is lit at that moment, through them.

Tokyo also has a night (`tokyo-night.webp`, `scene.ap-northeast-1.night`): Simon's
painting of the same park after dark, the whole stage, sky and stars included, which
Level 12 fades in over the day's layers as its clock runs from 18:00 to 19:45. The two
paintings were made apart, so some trees and lamps are up to ten pixels from each other, and
are briefly seen twice in the fade. **Never warp one onto the other**: that was tried, and it
bent the tower (ADR 0062). Like the day, it was scaled evenly to the stage, with its horizon
on the game's and its last rows mirrored; it is 0.4% larger than the day, which puts the
tower on the day's tower. Its moon was moved 70 pixels down, out from under the top bar, by
changing places with the sky beneath it. A dusk painting (`scene.ap-northeast-1.dusk`)
is optional: until one comes, the code paints the evening's glow over the day.

## The Cloudlings

Simon paints each Cloudling as one sheet: three poses side by side on a transparent
background, not touching (holding the kite, cheering, drooping; the hooded Cloudling
holding, snickering and stamping). Each sheet is cut into three pictures (ADR 0057):

- each pose is the sheet's next shape from the left, cut out on its own: any of another
  pose inside its box is masked out;
- every pose of a sheet is scaled by one factor, the one that makes its standing pose
  the character's height (ADR 0058): 72 pixels, feet to the top of the head, for the
  cast; a crowd's anonymous Cloudlings from 58 (a child) to 80 (a tall man). So a
  character keeps its size from pose to pose;
- each picture is the pose's own size, with a margin of a pixel, stored at twice that;
- its anchor is the feet (the figure's centre of mass across, its lowest point down), and
  its `hand` was placed by eye where the string is held.

A Cloudling's pictures are `cloudling-<look>-<mood>.webp`, its entries
`cloudling.<look>.<mood>`, and its levels give it the look (`"look": "lena"`). The
hooded Cloudling's pictures are the red kites' side's (`cloudling.hostile.*`) and Thiago's
the operator's. Simon's sheets of 22 December 2026:

- the hooded Cloudling, who flies the red kites;
- N. Virginia's three, `virginia-1` to `virginia-3`, left to right in Levels 1–3;
- Frankfurt's Lena, Felix, Hannah and Jonas, and two unnamed visitors to the book fair,
  `visitor-woman` (66 pixels tall) and `visitor-man` (70), who are also everyone else in
  the crowds of Levels 4–6 (`crowdLooks`);
- São Paulo's Beatriz, Larissa, Camila, Rafael, Gabriel and Thiago.

And of 23 December (ADR 0060):

- Tokyo's Aoi, Haruto, Mei, Ren, Sora and Kaito, of Hatsuyuki Studio;
- Akane, Level 12's anonymous Cloudling: a sheet of four poses, hood up and sullen, then
  hood down holding the kite, cheering and drooping. It is cut as two looks, each scaled
  by its own standing pose: `akane-hooded`, the first pose alone, which stands for all
  three of a red kite's moods (three entries, one picture: `cloudling-akane-hooded.webp`),
  and `akane`, the other three. Her look changes at the night, when her hood comes down;
- `hooded-tokyo`, the stranger who flies Tokyo's red kites (Level 10's, and the one who
  hides a script in Level 12's bookings; Level 12's flood is the hooded Cloudling's);
- six more of the book fair's visitors, in the crowds of Levels 4–6 with the first two:
  `visitor-girl` (58 pixels tall), `visitor-boy` (62), `visitor-teen` (66),
  `visitor-tall-man` (80), `visitor-flat-cap` (74) and `visitor-grandmother` (60). The
  flat-cap visitor's newspaper, on the sheet a real paper's look-alike, was relettered
  Frankfurt Today at Simon's request;
- Level 12's crowd: `tokyo-girl` (58), `tokyo-teen` (66), `tokyo-woman` (64),
  `tokyo-office-worker` (72), `tokyo-tall-man` (80) and `tokyo-grandmother` (60).

And of 24 December (ADR 0060): São Paulo's two hackers, `sp-hacker-man` (Levels 7 and 9) and
`sp-hacker-woman` (Levels 7 and 8), each holding, triumphant and stamping, 72 pixels tall by
their standing poses, hats included.

And of 29 December (ADR 0062's addendum): the four who stamp, the hooded Cloudling, Tokyo's
stranger and São Paulo's two, each on a wider sheet with a fourth pose, the stamped foot down
again. Only the fourth is cut from it (`cloudling-<look>-stand.webp`, `cloudling.<look>.stand`),
at the scale that makes the sheet's first pose 72 pixels tall; the other three are the pictures
already here. The game swaps `stamp` and `stand` quickly, so the two are anchored together:

- `stand` by its centre of mass, as every picture is: it is how he is left;
- `stamp` so that the foot he stands on is where it is in `stand`. Matched by the head instead,
  that foot slides along the grass at every stamp. This way it stays put, and his body rocks 3 to 7
  pixels onto the foot that lands.

**Every Cloudling is painted facing right**, the string in the hand on that side. The game
turns the picture left to right for whoever stands right of the middle of the ground
(ADR 0065), so a sheet needs only the one way. Words would read backwards turned round: the
flat-cap visitor's newspaper is the only thing with any, so his three entries are marked
`"oneWay": true`, and he only ever stands on the left.

**The crowds' anonymous Cloudlings come in several colours** (ADR 0066): the painted one, and
those in the `colours` of their entries in the manifest. `cloudling-visitor-man-green-idle.webp`
is `cloudling-visitor-man-idle.webp` in a green jumper, the same size, with the same anchor and
hand. One garment of each is dyed:

| Look                  | What is dyed        | Painted    | Its other colours                   |
| --------------------- | ------------------- | ---------- | ----------------------------------- |
| `visitor-woman`       | coat                | grey       | burgundy, teal, camel, green        |
| `visitor-man`         | jumper              | brown      | green, blue, burgundy, mustard      |
| `visitor-girl`        | duffel coat         | green      | yellow, purple, blue, pink          |
| `visitor-boy`         | jacket              | navy       | red, green, grey, teal              |
| `visitor-teen`        | jacket              | denim blue | pink, olive, mustard, black         |
| `visitor-tall-man`    | scarf               | burgundy   | blue, green, yellow, cream          |
| `visitor-flat-cap`    | coat                | navy       | red, camel                          |
| `visitor-grandmother` | coat and hat        | plum       | blue, green, camel, grey            |
| `tokyo-girl`          | duffel coat         | red        | yellow, blue, pink, green           |
| `tokyo-teen`          | jacket's band, hair | yellow     | red, lime, turquoise, white         |
| `tokyo-woman`         | jacket              | camel      | pink, blue, red, green, navy        |
| `tokyo-office-worker` | overcoat            | navy       | camel, grey, burgundy, green, brown |
| `tokyo-tall-man`      | parka               | olive      | orange, navy, mustard, grey         |
| `tokyo-grandmother`   | jacket              | plum       | blue, green, ochre, red, teal       |

To dye one more:

- work on the sheet at its full size, before it is cut, and cut it as the others were: the cut
  of an undyed sheet comes out the same as the picture here, pixel for pixel;
- the garment is found by its hue where nothing else has it, and otherwise panel by panel, each
  grown out to the ink lines round it (a watershed). Look at the mask over the whole sheet
  first: the first ones caught a mouth, an eye and a book's cover;
- each pixel keeps its lightness as a share of the cloth's middle tone (in Lab), darker or
  lighter, and takes the new hue; the ink stays ink;
- the flat-cap visitor's newspaper is taken from the picture here, not the sheet, whose
  masthead is a real paper's look-alike;
- add the colour to the entry of every pose, then `npm run assets:list`.

A new anonymous Cloudling is painted once, as before, and dyed the same way.

The game draws every Cloudling's shadow itself, a soft oval under the feet, so a sheet
should have none. A cheer painted in mid-air is marked `"bounce": true`, and the game
bounces it. Jonas, the male visitor and Gabriel celebrate with their feet, or a knee, on
the ground, so theirs are not; nor are Akane's, Kaito's, Sora's, the two grandmothers',
the book fair's teenage girl's and tall man's, and Tokyo's young woman's (a high kick, on
one foot). Whether a cheer is in the air was measured (its lowest point against the
standing pose's: those in the air are about 110 sheet pixels higher) and checked by eye. Gabriel kneels to cheer and lies on the ground to droop,
his football with him, so his pictures are shaped differently from everyone else's. A
new sheet drawn like these (three poses not touching, standing figures about 85% of its
height) cuts the same way.

## The faces

Each Cloudling who flies a kite, and so speaks, has a portrait for its speech bubble in
each mood, cut from the same sheet as its pictures (ADR 0059). A crowd's anonymous
Cloudlings say nothing, so have none (ADR 0060): `face-<look>-<mood>.webp`, entries
`face.<look>.<mood>` (the hooded Cloudling's are `face.hostile.*`, Thiago's
`face.operator.*`). A portrait is the head and shoulders, 90 × 100 on the stage, stored
at 180 × 200:

- the head of each pose was placed by eye on the sheet (its middle, the top of its hair or
  hat, its chin); on the sheets of 23 December the top and middle were first found from
  the pose's own pixels, then checked by eye;
- the portrait runs from a little above the head to well below the chin, 1.75 heads tall
  and 0.9 of that wide, centred on the head, the same size for all three poses (the first
  pose's head sets it);
- only its own pose's pixels are kept, on a transparent background: the bubble paints the
  panel behind it in the Region's colour.

Happy (holding the kite) is shown by default, celebrating (cheering) once the level is
done, and disappointed (drooping) when the Cloudling's kite did not get through; Hannah's,
Rafael's and Gabriel's drooping faces are angry, Sora's cross and Kaito's worried. The
hooded Cloudling, and Tokyo's hooded stranger, glare, snicker when they get in, and are
furious when they are stopped. Akane's one hooded portrait stands for all three of a red
kite's moods, as her hooded picture does.

## The kites

Simon's four sheets of 24 December 2026 (ADR 0067): `kite.<design>.flying`, and for the three
birds `kite.<design>.crumpled`. Whose is whose is in `src/game/kites.ts`.

| Design          | What it is                              | Who flies it            |
| --------------- | --------------------------------------- | ----------------------- |
| `star`          | green, white stars                      | a friend in N. Virginia |
| `oak`           | green, a golden oak leaf, a bow tail    | a friend in Frankfurt   |
| `brazil`        | Brazil's flag                           | a friend in São Paulo   |
| `sakura`        | green, a white sun among cherry petals  | a friend in Tokyo       |
| `lime`          | a plain diamond, with a ribbon          | friends anywhere        |
| `emerald`       | a square diamond, pale edges, no tail   | friends anywhere        |
| `chevron`       | a delta in two greens, three ribbons    | friends anywhere        |
| `stripes`       | green and cream, a tail of green flags  | friends anywhere        |
| `leaf`          | a leaf, no tail                         | friends anywhere        |
| `dots`          | a teardrop with pale spots and a tassel | friends anywhere        |
| `red-kite`      | a red kite, fork-tailed                 | attackers               |
| `falcon`        | a falcon                                | attackers               |
| `black-diamond` | a red eagle on a black diamond          | attackers               |
| `box`           | an orange box kite                      | the operator (Level 9)  |

- Painted flying, facing right, with no string and nothing else in the picture. The anchor is
  where the string ties on.
- **Only attackers' kites are birds**, so that the sides can be told apart without colour. No
  bird on a green one.
- The six plain ones come in two more shades each, `fern` and `mint` (`colours` in the
  manifest): the greens are turned in hue and lightened or darkened, the whites and the ink left
  alone. They load last.
- The black diamond was turned round to face right like the rest. Brazil's flag has a motto on
  it, so it is `"oneWay": true` and is never turned round in the game.
- The ribbon and the net that catch a kite are drawn over it in code.

## The glass, the weather and the rest

Simon's pictures of 24 December 2026 (ADRs 0067 and 0068).

- **Painted on a plain background, which becomes transparency.** Glass and mist on black: how
  light a pixel is becomes how solid it is. Smoke on white: how dark. A JPEG does as well as a
  PNG here, since there is no transparency in the file to lose. The brass is kept solid.
- `bell-jar.webp` (`construct.bell-jar`): the whole jar, 178 by 386. The game draws it in four
  parts, whose edges are in `src/game/glass.ts` (`KNOB`, `DOME_TOP`, `SIDES_TOP`, `RIM_TOP`), so
  that only the straight sides are ever stretched. A new jar needs them measured again.
- `glass-tube.webp`, `tube-collar.webp`, `tube-flange.webp`: the gateway endpoint's pipe,
  stretched along its length, the brass at its two ends, and the flange where it goes through the
  jar. The pipe's edges were darkened, or it was lost against Frankfurt's sky. The collar had the
  plain middle cut out on 1 January 2027, which halved its width; its two rims are as painted.
- `nacl-ribbon.webp`: one repeat of the ribbon, tiled round a subnet's fence.
- `lightning-ground.webp`, `lightning-cloud.webp`: they were painted without the ink outline the
  rest has, so a dark indigo one and a stronger blue glow were added.
- `compromised-smoke.webp`, `wisp-bridge.webp`: the breach's smoke (Level 8), and the thread of
  mist to the database's standby (Levels 6 and 12).
- `world-map.webp`, `plane.webp`: the flight between Regions. The cities are pinned to the map by
  hand (`PAINTED_PLACES` in `src/game/segue.ts`, in stage pixels); a new map needs new pins.
  The map is Simon's second, less saturated version of the same painting; its coasts are where
  the first one's were, so the pins are the same.
