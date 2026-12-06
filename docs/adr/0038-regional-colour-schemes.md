# 0038 — Regional colour schemes: a manga-style hue system

**Context.** Simon, 6 December 2026: "I want to implement different colour schemes for
each region." He sent a "Manga UI Hue System":

- warm paper `#FAF8F5` inside bubbles and menus, and charcoal-brown ink `#3A3532` in place
  of black;
- for each region, a header fill, a halftone accent and a badge pop:

  | Region                   | Header and menu fill | Shadow and halftone | Notification and badge pop |
  | ------------------------ | -------------------- | ------------------- | -------------------------- |
  | North America, us-east-1 | `#EBC3B0`            | `#8EA1B2`           | `#D98A76`                  |
  | South America, sa-east-1 | `#F0DCA8`            | `#8BB8AC`           | `#D69378`                  |
  | Japan, ap-northeast-1    | `#F5DCE0`            | `#B3A8C9`           | `#9BB59B`                  |
  | Germany, eu-central-1    | `#E3DDD3`            | `#85998D`           | `#B58994`                  |

- the fill on speaker nameplates, window borders and menu tabs;
- the halftone at 20–30% opacity, as dots or drop shadows behind pop-ups;
- the pop on active buttons, unread markers and choice highlights.

Levels 1–3 are in us-east-1, 4–6 in eu-central-1, 7–9 in sa-east-1 and 10–12 in
ap-northeast-1. Asked four questions, he answered:

1. The main menu is neutral, and each level's tile is in its region's colours.
2. "Meaningful colours the same throughout": green got through, red stopped, gold a
   change took effect, blue the "over here" pulse.
3. "Make changes so the contrast ensures everything is legible."
4. "Keep sky and icons the same. Pointless changing them since I will be inserting custom
   art work for all of those assets."

Until now the interface was a 1990s encyclopedia on cream paper (`#f6efdc`), with
purple-grey ink and a blue primary button.

**Decision.**

1. **One source for the colours: `src/game/uiTheme.ts`.** It holds paper, ink, soft ink
   and each region's theme. `wearRegion` (`src/ui/dom.ts`) sets a theme as CSS custom
   properties (`--fill`, `--fill-soft`, `--halftone`, `--shade`, `--pop`, `--on-pop`) on:
   - the game layer, for a level;
   - the title card between levels;
   - each level tile on the menu.

   `styles.css` starts from the neutral theme, and a test holds its values to
   `uiTheme.ts`. The speech bubbles in the sky read the same module.

2. **Where each hue goes.**
   - Fill: the top bar (the window's title bar), the panels' headings (tabs), card and
     fact card headers (nameplates), the narrator box's top band, a speech bubble's name,
     a level tile's head, and the name on the title card between levels.
   - Soft fill (30% of the fill on paper): form rows in cards, hints, and buttons under
     the pointer.
   - Halftone at 30%: the drop shadow of every card, fact card, note, toast, specimen,
     tile and speech bubble. Behind a fact card or the results, the dimmed sky gets a
     halftone screentone (dots).
   - Pop: active buttons (Fly kites, Next, Next level, Close), the level number on a tile
     and on the title card, and chosen options (ticked boxes, sliders).
3. **Legibility.** Text needs 4.5:1, and a focus ring or outline needs 3:1.
   - Text on a pop is ink. White fails on every pop (2.2–3.0:1). Ink passes on North
     America's (4.52:1), South America's (4.79:1) and Japan's (5.46:1).
   - Germany's pop carries ink at 4.02:1, so it is lightened from `#B58994` to `#BD969F`
     (4.63:1). It's the only change to Simon's palette.
   - Soft ink is `#5A524C`: at least 4.72:1 on every fill, and 7.2:1 on paper.
   - Links are `#24507E`: at least 5.1:1 on every fill, because card headers hold a
     "What is this?" link.
   - The narrator's "look here" outline and the keyboard focus ring darken from `#b85f14`
     to `#96490D`. The old orange was 2.8:1 on North America's top bar; the new one is at
     least 3.98:1 on every fill. It is the same hue in every region.
   - `tests/ui/regionTheme.test.ts` checks each of these, in every theme.
4. **The neutral theme** (start screen and menu) uses paper and ink, warm grey tabs
   (`#E9E4DE`) and shadows (`#9C948D`). Its active buttons are ink with paper text, the
   Start button over Simon's key art included.
5. **Unchanged:**
   - The colours that mean something: `--good`, `--bad`, `--attention`, the gold of a
     change, the red of a stopped step, and a red kite's speaker (red outline and words
     in its bubble).
   - The subnet cards' green and purple headers, which match their subnets in the sky.
   - The sky, the clouds, the Cloudlings, the icons, the narrator's placeholder portrait
     and the placeholder key art.
   - The type: Press Start 2P for titles, Atkinson Hyperlegible for text (ADR 0008).

**Alternatives considered.**

- **The palette in the stylesheet,** as blocks per `[data-region]`. Rejected: the canvas
  bubbles need the same values, and the contrast tests are simpler against one module.
- **Regional colours on the menu as well.** Simon chose a neutral menu with regional
  tiles.
- **The fill as the background of the whole panels.** Rejected: his spec puts paper
  inside menus and the fill on their tabs and borders, and paper keeps every text colour
  above 4.5:1.
- **Halftone dots behind every card.** A card scrolls, so dots behind it need a wrapper
  element around each card. Drop shadows are within the spec ("dots or drop shadows").
  The dots are kept for the screen behind fact cards.

**Consequences.**

- A new region is one entry in `REGION_UI`. The contrast tests cover it the moment it's
  added, and they fail if a pop can't carry its text.
- Simon's art for the sky and icons can arrive without touching the interface's colours.
- Open: the name labels under the Cloudlings on the grass are part of the sky and stay
  as they were. They could become nameplates in the region's fill if Simon wants it.
