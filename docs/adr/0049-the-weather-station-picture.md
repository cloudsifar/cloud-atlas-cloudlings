# 0049 — The weather station: Simon's picture, with the dial drawn on it

**Context.** Simon, 10 December 2026: "Now we have the professor I would like to add the
weather station. It's not just the design but the fact that the clock is dynamic and
fluctuates according to traffic and ec2 health." He generated a picture to a prompt
asking for a blank, front-on dial with nothing on its face, a bell hanging clear of
everything, and a transparent background, then: "It's added to verify logs. Please
substitute for existing art".

The manifest had planned the station as five pictures: body, anemometer (six frames),
dial, needle and bell. One generated picture can't give them separately, and its
proportions are not the placeholder's: tall and narrow (1356 × 2421, the painting
954 × 2368), with a long mast and tripod, so at the same height its dial is about half
the placeholder's.

**Decision.**

1. **The picture is `station.body`, whole but for its bell** (`weather-station.webp`),
   at 52 × 128. 128 is as tall as the station can stand: in Levels 4 and 12 a bucket's
   caption ends 132 pixels above the ground, right above it. It stands on the ground as
   the pencil station did, at the same place.
2. **Its parts are found by named points**, measured on the painting: `dial` (the face's
   centre: a radial scan found the face's edge at 247 and the bezel's at 303 original
   pixels, all the way round), `dial-face`, `dial-rim`, `bell`, `cups` and `cups-end`.
   The game places everything at these points when the picture is there, and at the
   placeholder's places when it isn't (`stationParts` in render.ts).
3. **The game draws on the blank face**: the green, amber and red bands, the scaling
   target's tick and the hand, sized to the painted face (13.4 pixels across the radius,
   where the placeholder's was 24), with a brass cap at the pivot. A `station.needle`
   picture, if one is drawn, is scaled to the dial.
4. **The bell is cut out** (`weather-station-bell.webp`, `station.bell`), below the steel
   loop it hangs from, with its brass link and clapper, and hung back at `bell`. It still
   swings while CloudWatch's alarm rings, and "ding!" still appears beside it.
5. **The painted cups don't spin**, so while kites fly the wind is drawn round them: one
   arc for a few kites, two from 8, three from 24.
6. **Level 11's queue goes on the dial too**, instead of the bar beside the post: blue up
   to the alarm's threshold, red above it, the threshold ticked, the hand at the minute's
   depth (red at or above the threshold) and the count beside the bezel. Without the
   picture, the bar stays.
7. **The readout in the open sky (Levels 5 and 6) stands 12 pixels higher**
   (`READOUT_RISE`), so its last row clears the taller painted anemometer, and the area a
   click opens the station's log from rises with it.

**Alternatives considered.**

- **A bigger station**, for a bigger dial. It would reach into the bucket's caption in
  Levels 4 and 12, which ADR 0042 keeps at the top of its column.
- **Asking for five separate pictures.** A generator can't keep five pictures in one
  style and to one geometry, nor draw an anemometer's turn in frames.
- **Turning the cups by squashing the picture.** Cups seen from the side turn in depth,
  not in the picture's plane; squashing reads as wobbling.
- **Keeping Level 11's bar beside the painted dial**: a blank dial beside a working gauge
  reads as a broken one.

**Consequences.**

- The About text says the weather station is final art; `public/art/README.md` has "The
  weather station".
- Tests: `tests/game/s3Column.test.ts` checks the board, the buckets' captions and the
  open-sky readout against the painted station's box as well as the placeholder's parts,
  and that its points and hung bell lie inside its picture.
- To verify by a person (PROGRESS, "Not verified"): the station in Levels 4, 5, 6, 11
  and 12 on Simon's screen, its dial during a flight, the bell's swing and the wind.
