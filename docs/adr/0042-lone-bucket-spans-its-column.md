# 0042 — A lone bucket spans its column; CloudWatch's readout goes on a board

**Context.** Simon, 9 December 2026: "The s3 bucket on level 4 is reduced in size. It
needs to span the full height of the sky, like its namesake cloud. Only in the level with
2 buckets does the pixel size of the cloud need to change." ADR 0040 had drawn a lone
bucket short, at the top of the S3 column, in any level with a weather station (Levels 4
and 12), so that CloudWatch's readout could stand in the open sky at the foot of the
column, where ADR 0012 put it.

**Decision.**

1. **Only the level with two buckets draws them short.** A level whose reference solution
   has two buckets (Level 11) uses the paired art from the start, so its lone first bucket
   does not shrink when the second arrives (`SkyExtras.pairedBuckets`). Any scene holding
   two buckets also stacks them. Every other bucket is the tall cumulonimbus, 150 by 380.
2. **A lone bucket sits at the top of its column,** not centred: its caption then ends
   above a station's anemometer. Levels 3, 8 and 9 move up by 13 pixels.
3. **Where a bucket fills the column above a weather station (Levels 4 and 12),**
   CloudWatch's readout goes on a board beside the post (`STATION_BOARD`, right of the
   bell, below the bucket's caption): the same readings, one short row each, the long ones
   over two rows (the alarm, an event, "no scaling policy"). The clock joins CloudWatch's
   name, and the back-soon page reads "Back-soon: 3". The bell's "ding!" moves to the
   post's other side. Levels 5 and 6, with no bucket, keep the readout in the open sky.
4. **Level 12's origin link** rises from the distribution to the bucket's left side, a
   little above the distribution, instead of to its lower corner, which a tall bucket
   puts below it.

**Alternatives considered.**

- **The readout in the side panel.** It already logs CloudWatch minute by minute, but the
  sky would lose the readings beside the dial that Level 4 asks the player to watch.
- **Moving the station left to make room.** It would crowd Level 4's hooded Cloudling,
  whose resting kite would cover the dial, and shrink Level 12's crowd.
- **The readout over the bucket's foot on a paper plate.** It would hide the part of the
  cloud this change is meant to show.

**Consequences.**

- The readout sits in two places across the levels: on the board where a bucket stands
  above the station, in the open sky where none does. To make it one place, the board
  could serve every crowd level.
- Tests: `tests/game/s3Column.test.ts` (every lone bucket is tall and inside its column;
  the board clears the bucket and its caption, every cloud, the station and every
  Cloudling; Level 11 alone pairs its buckets). The two tests that held Levels 4 and 12 to
  the short bucket now hold them to the tall one.
