# 0056 — Watercolour landscapes, São Paulo, and the start screen

**Context.** Simon, 17 December 2026, four pictures in `verify-logs`: "replacements for
the start screen and virginia and frankfurt", and a first one for São Paulo, painted from
the prompt for the height of summer (Ibirapuera Park's lawn, flame trees in bloom, the
city's towers and radio masts in a heat haze). "the start screen is the same image but
rendered in a watercolour style, so no need to move the start button".

| Picture      | Painting, as drawn  | Horizon (first row of ground) | Highest landmark      |
| ------------ | ------------------- | ----------------------------- | --------------------- |
| N. Virginia  | 1672 × 941, 1.78:1  | row 745                       | 101 px above, a tree  |
| Frankfurt    | 1672 × 941, 1.78:1  | row 788, below the river      | 167 px above, a spire |
| São Paulo    | 2562 × 1420, 1.80:1 | row 1105                      | 140 px above, a mast  |
| Start screen | 2636 × 1472, 1.79:1 | —                             | —                     |

Heights above the horizon are in stage pixels, once the painting is as wide as the stage.
The new N. Virginia and São Paulo skies are clear blue, where the old N. Virginia sky was
pale cream.

**Decision.**

1. **The three landscapes are cut as ADR 0053's were**: each scaled to the stage's width,
   its horizon on the game's, cut into a skyline layer and a ground layer, stored at
   twice the stage's size. The ground's last rows are mirrored where the painting ends
   first (14, 47 and 6 pixels, all under the narrator's banner).
2. **Each skyline layer is as tall as its highest landmark, plus room to fade**: 135
   pixels for N. Virginia (was 120), 200 for Frankfurt (was 150) and 175 for São Paulo,
   each fading out over its top 30 or 32 pixels, so the fade never cuts a spire or mast
   off. Taller landmarks stand behind the VPC's lowest band, seen through its subnets'
   tints, as Frankfurt's towers already were.
3. **The game's sky takes each painting's colours** (ADR 0053), now blue: N. Virginia
   `#b4dffd` to `#ccecfd`, Frankfurt `#dce7f5` to `#e8edf5`, São Paulo `#9ed7fd` overhead
   to `#fffae4` at the horizon. The straight gradient meets the painted sky where each
   skyline layer fades out. Checked on screen in Levels 1, 3, 4, 6, 7, 8 and 9: the
   clouds still stand out against the bluer skies, through their own shading, and the
   subnets' tints become cooler over them.
4. **São Paulo's scenery is no longer drawn in code**: its manifest entries now name the
   pictures. The code's boxes stay as the fallback, for when a picture fails to load.
5. **The start screen's picture is replaced at its drawn size.** Matched against the old
   one, feature by feature, its figures are within 1.3 stage pixels of where they were,
   so the Start button's place in the stylesheet stands.
6. Every picture is opaque, and stored as WebP without an alpha channel, except the
   skyline layers, whose fade needs one.

**Consequences.**

- São Paulo's flame trees stand at the painting's far left and right, which the tray and
  the objectives panel cover: in play, the season shows in the palms, the lawn and the
  hot sky rather than in the scarlet trees. A painting with the trees further in would
  show them.
- The download grows by about 0.3 MB: São Paulo's two layers (288 kB) and a larger start
  screen picture (127 kB more), less N. Virginia's and Frankfurt's smaller layers (124 kB
  less).
- Tokyo in winter is the last Region drawn in code.
