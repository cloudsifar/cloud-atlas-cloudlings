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
   Cloudlings, kites). Drawing at twice the listed size keeps it sharp on high-density
   screens; the game scales it to the listed size.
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
  widest that left every step's words as they were in the window (ADR 0047). Two more
  poses are listed for later, `ui.narrator.pointing` and `ui.narrator.pleased`.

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

A cloud's colours are multiplied by its band's blue, grey when it fails and red when it
is compromised, so near-neutral pencil work keeps its look. A PNG that shows a
checkerboard where it should be transparent has the checkerboard painted in: it needs
cutting out first, or every cloud effect (the tint, the gold and white flashes, the red
and smoke) fills its rectangle. The S3 bucket's was cut out along its dark outline.
