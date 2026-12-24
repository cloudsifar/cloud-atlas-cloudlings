# 0060 — Tokyo painted, and the last Cloudlings

**Context.** Simon, 23 December 2026, with his last batch of art in `verify-logs`: "Ok all
the files are added. A couple are standing instead of jumping in celebration so you can
adjust the animation accordingly." The batch:

- twenty character sheets: Tokyo's six studio artists (Aoi, Haruto, Mei, Ren, Sora and
  Kaito); Akane, Level 12's anonymous Cloudling, in four poses (hood up and sullen, then
  hood down holding the kite, cheering and drooping); `hooded-tokyo`, a Japanese hooded
  Cloudling (Simon: "Level 10's stranger can be a different person"); six faces for Level
  12's crowd; and six more of the book fair's visitors, for the crowds of Levels 4–6
  (ADR 0058);
- Tokyo by day and by night, two paintings of the same park, the city beyond.

And, after seeing the flat-cap visitor's sheet, whose newspaper's masthead imitated a
real German paper's: "Change it to Frankfurt Today".

Until now Tokyo's Cloudlings were the shared placeholder in the Region's costume, its
landscape boxes drawn in code, and Level 12's dusk and night the code's light.

**Decision.**

1. **Every sheet cut as before** (ADR 0057, 0058): each pose its own picture, scaled so the
   standing pose is the character's height: 72 for the cast and the stranger, the crowds
   from 58 to 80 (the book fair's girl 58, boy 62, teenage girl 66, flat cap 74,
   grandmother 60, tall man 80; Tokyo's girl 58, teenage boy 66, young woman 64, office
   worker 72, grandmother 60, tall man 80). The flat-cap visitor's masthead was relettered
   on the sheet before cutting: Frankfurt Today, in the paper's red box.
2. **Akane is two looks.** Her sheet is cut as `akane-hooded`, its first pose alone, and
   `akane`, the other three, each scaled by its own standing pose. A kite's turn can now
   change its look (`look` in `KiteTurn`, validated like a kite's): at the night, when her
   hood comes down and she turns friendly, her look becomes `akane`. Her one hooded pose
   stands for all three moods a red kite's Cloudling shows: three manifest entries, one
   picture, so the test that every look has a picture for every mood of its side still
   holds as it was.
3. **Who flies Tokyo's red kites.** Level 10's stranger is `hooded-tokyo`; of Level 12's
   two unnamed red kites, the one who hides a script in a booking is `hooded-tokyo` and the
   flood is the hooded Cloudling, as Simon asked ("the current cloudling plus the new
   japanese one").
4. **A cheer is bounced only if it is in the air.** Measured, then checked by eye: a
   cheer's lowest point against its standing pose's (those in the air are about 110 sheet
   pixels higher). Akane, Kaito, Sora, both grandmothers, the book fair's teenage girl and
   tall man, and Tokyo's young woman (a high kick, on one foot) have their feet on the
   ground: theirs are not bounced. The other eleven are.
5. **Faces only for the Cloudlings who speak.** A speech bubble opens on a kite's
   Cloudling (ADR 0059); a crowd's anonymous Cloudlings are never clicked and say nothing.
   So portraits are cut for the looks kites have, at the start or after a turn, and not for
   crowd-only looks: 25 portraits, not 61. Every picture is loaded when the game starts, so
   the other 36 would have been half a megabyte that no player sees. The art test that
   asked for a face for every look now asks it for every look a kite has, and still allows
   no face beyond those.
6. **Tokyo's day is its skyline and ground**, cut like the other Regions' (ADR 0053): the
   skyline layer 200 high, for the tower's spire and the fade; the ground's last 34
   pixels mirrored, under the narrator's banner; the game's sky from `#7fc4fd` to
   `#d9effd`, taken from the painting.
7. **Tokyo's night is the whole stage, faded in over the day.** In Level 12, with a night
   painting and no dusk one, `drawLight` keeps the code's glow at dusk and fades the night
   painting in over the day's layers as the clock runs (opacity the light's `night`: 18:00
   to 19:45), in place of the code's darkening, stars, moon and windows, which the painting
   has. A dusk painting stays possible (the old path, unchanged), now optional.
   - The two paintings were made apart: their trees, lamps and towers stood up to ten
     pixels apart, and a dissolve between them doubled every tree. The night painting was
     warped onto the day's: a smooth dense optical flow between the two in the band of the
     skyline, the horizon's offset (6.5 pixels) elsewhere. After it the edges coincide but
     for some leaves and lamps.
   - Then scaled to the stage, its horizon on the game's, its last rows mirrored, as the
     day's are. That put its moon under the top bar, so the moon and its glow changed
     places with the sky 70 stage pixels below them, and the stars that would have shone
     through the moon's dark side were taken out.
8. **The About text** says the Cloudlings and landscapes of all four Regions are final art.

**Consequences.**

- 61 pictures (63 entries, Akane's hooded one three times) and 25 portraits (27 entries),
  and three landscape layers: 1.3 MB more to load.
- Every Cloudling on the ground has pictures of its own. The shared friendly body, the
  Regions' costume overlays and the hood-down side's placeholders are drawn in no level
  now; they stay as the fallback for a Cloudling without a look (the code and the tests
  still ask for them) and could go in a later change.
- The cutter rounded a picture's size up after scaling, and 1274 × (120 / 1274) is a
  hair over 120: one sheet came out a pixel too tall. It now rounds first.
- Tests: Akane's look before and after the night; a turn to a reserved look rejected;
  the bounced and grounded cheers; faces exactly for the looks kites have; the jump for
  Aoi and Tokyo's office worker and none for Kaito, the book fair's grandmother and
  Tokyo's young woman.
- Not seen by a person yet: the night fading in during a real flight, the moon's new
  place, Akane's hood coming down, and the standing cheers (PROGRESS, "Not verified").

**Addendum, 23 December 2026 (ADR 0062).** The night painting is no longer warped. Simon:
"You can't warp the night onto the day it looks terrible. The tower is a wobbly mess". The
flow had bent the tower. It is his painting as he painted it, scaled and placed; the moon is
still moved, since it would be under the top bar.

**Addendum, 24 December 2026.** São Paulo has red-kite fliers of its own, for the reason Tokyo
has. Simon: "there are three hackers on level 7 ... we need to make sure there is variety for
every clickable cloudling". His two sheets are `sp-hacker-man` (a face mask, a bucket hat and a
rucksack of aerials) and `sp-hacker-woman` (red glasses and a laptop covered in stickers). In
Level 7 he tries the stolen passwords, she hides the script in a review, and the hooded Cloudling
floods; in Level 8 she reads the receipts; in Level 9 he probes SSH. The words of Levels 8 and 9
that said "the hooded Cloudling" now say "the Cloudling in red glasses" and "the masked
Cloudling", and Thiago is "in the straw hat", since he no longer wears the only one.
