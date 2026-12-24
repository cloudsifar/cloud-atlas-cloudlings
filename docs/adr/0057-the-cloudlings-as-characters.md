# 0057 — The Cloudlings as characters

**Context.** Simon, 22 December 2026: sixteen character sheets in `verify-logs`, each a
2688 × 1512 PNG with a transparent background and one Cloudling in three poses, side by
side: holding the kite, cheering and drooping (the hooded Cloudling: holding, snickering
and stamping). They are everyone on the ground in Levels 1–9:

| Where          | Sheets                                                                  |
| -------------- | ----------------------------------------------------------------------- |
| Every red kite | the hooded Cloudling                                                    |
| N. Virginia    | three Cloudlings the story doesn't name                                 |
| Frankfurt      | Lena, Felix, Hannah, Jonas, and two unnamed visitors to the book fair   |
| São Paulo      | Beatriz, Larissa, Camila, Rafael, Gabriel, and Thiago, the shop's admin |

His notes on the poses: "Jonas doesn't jump in the air, and neither does the male
anonymous visitor. They just gesture success with arms up" (18 December), and "gabriel
is kneeling in celebration and laying down in disappointed pose" (22 December).

Until now the game had one picture for each side and mood (`cloudling.friendly.cheer`):
every friendly Cloudling the same body, in a costume overlay for its Region (ADR 0016).
None had been drawn; the placeholders were drawn in code.

**Decision.**

1. **A Cloudling can have a look of its own**: `look` in its level (Lena is `"lena"`),
   the middle of its pictures' ids, `cloudling.lena.idle`, `.cheer` and `.droop`. It is
   the same in every level the character is in. N. Virginia's three are `virginia-1` to
   `virginia-3`, left to right in Levels 1–3, and the visitors are `visitor-woman` and
   `visitor-man`. Without a look, a Cloudling has its side's pictures.
2. **The hooded Cloudling's pictures are the hostile side's, and Thiago's the
   operator's.** Every red kite is the hooded Cloudling's for now, and the game has one
   operator, so neither needs a look. Tokyo's hooded Cloudling, once painted, will be a
   look on the red kites it flies in Levels 10 and 12.
3. **A look keeps its character**: for a mood it has no picture for, it shows its own
   idle picture, not its side's (`cloudlingArtId`).
4. **A crowd's anonymous Cloudlings are its level's `crowdLooks`**: in Levels 4–6, the
   two visitors to the book fair. They are dealt out by the golden ratio, as the crowd's
   kites are spread. Strict turns would put one look in each row, because the crowd's
   places alternate between the two rows. The field is the level's, not the engine's
   crowd: who the crowd looks like is no business of the simulation. Level 12 has none
   yet, so its crowd is the shared friendly Cloudling until Tokyo's faces arrive.
5. **Someone in particular wears their own clothes**: the Region's costume overlay is
   drawn only over the shared friendly body. It used to go over the operator's picture
   too.
6. **Each pose is cut out as its own picture, at its own size**, not in the 34 × 58 box:
   the poses differ too much in shape (arms up; Gabriel lying down, 47 × 33).
   - Every pose of every sheet is scaled by one factor. A standing figure, about 1280 of
     a sheet's 1512 pixels, becomes 58 stage pixels tall, the placeholder's height. So a
     character keeps its size from pose to pose, and the speech bubbles, the click area
     and the kites' resting place, all set for 58, stay where they are.
   - Each picture is stored at twice its size.
   - Its anchor is the feet: the figure's centre of mass across, its lowest point down.
   - Its hand was placed by eye on the hand that holds the string: the raised one when
     idle or cheering, the hanging one when drooping.
7. **A cheer painted in mid-air is bounced in code.** It is marked `bounce: true` in the
   manifest, and bounced as the placeholder jumps: 9 pixels high, its feet on the ground
   at the bottom of each bounce. The mark belongs to the picture, since it is the picture
   that is in the air or not. Jonas and the male visitor cheer with their feet on the
   ground, and Gabriel kneels to celebrate, so their cheers are not bounced. A stamping
   picture shakes from side to side as the placeholder does. Reduced motion still shows
   a Cloudling's idle picture in place of its cheer.

**Consequences.**

- 48 pictures, 0.39 MB. The hostile and operator entries lose their four-frame strips:
  each pose is one picture.
- The painted figures have regular proportions, slimmer than the placeholders' and with
  smaller heads. At 58 pixels a face is about 9 pixels tall, and the kites look large
  beside them. A taller Cloudling would move the speech bubbles, the click area (66
  pixels tall) and the kites' resting place with it.
- Level 5's crowd is 40 people at its peak, from two faces. More Frankfurt faces would
  go into `crowdLooks`.
- The shared friendly body and the costume overlays stay, for Cloudlings with no
  pictures yet: Tokyo's cast in Levels 10–12 and Level 12's crowd. They go once every
  friendly Cloudling has pictures.
- Hannah's and Rafael's drooping poses are angry rather than sad: her arms thrown out,
  his fist raised. They play the same moment, a kite stopped or timed out.
- The levels' validator checks that a look is lower-case words joined by hyphens, and
  not a side's own name or `costume`. The art tests check that every look in a level has
  a picture for each mood, with a hand, at twice its box. They also check that no
  picture is of someone no level uses, and that only the airborne cheers bounce.

**Superseded in part by ADR 0058 (23 December 2026).** Cloudlings stand 72 pixels tall,
each sheet cut to its character's own height (a crowd's faces from 58 to 80), and every
Cloudling casts a shadow.

**Addendum, 24 December 2026 (ADR 0066).** A crowd's anonymous Cloudlings are no longer dealt by
the golden ratio: each place goes to whoever's double is furthest from it, and each face comes
in several colours, so that nobody in a crowd is there twice.
