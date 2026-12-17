# 0055 — Lambda for titles

**Context.** Simon, 17 December 2026: "The feel of the game has changed so I want to change
the retro font we use for titles to this free one: https://ggbot.itch.io/lambda-font".
Titles had been set in Press Start 2P, a 1990s pixel face (ADRs 0008 and 0009). Since
then the game has his painted clouds and landscapes, and the pixel face no longer
matches them. He downloaded the font's zip (version 0.25) into the project's
`verify-logs` folder.

Lambda is by GGBotNet, a sans-serif with a Regular and an Italic. Its licence is the SIL
Open Font License 1.1, as Press Start 2P's was, with the Reserved Font Name "Lambda".

**Decision.**

1. **Titles are set in Lambda**: panel tabs, card and level titles, the game's title bar,
   the level tiles and their numbers, the level intro, the logo, and the captions of the
   flight between Regions. Body text, the narrator and the sky's labels keep Atkinson
   Hyperlegible.
2. **Only the Regular ships**, as WOFF2 (45 KB; Press Start 2P's TTF was 115 KB). The
   game sets nothing in italics (ADR 0009). Titles are never bold: the font has one
   weight, and a bold would be faked.
3. **Unmodified, with its licence.** `assets/fonts/Lambda-OFL.txt` is the zip's
   `License.txt`. Its byte-order mark and Windows line endings were removed, and its
   words are unchanged. The font is not subset: under the licence, a changed copy may not
   be called Lambda. `tests/ui/titleFont.test.ts` checks that the file is the one
   GGBotNet publishes, and that every bundled font has its licence beside it.
4. **Titles are a quarter larger.** Press Start 2P's capitals are seven-eighths of its
   size, and its letters are as wide as they are tall. Lambda's capitals are two-thirds of
   its size, and its letters are narrower. At the old sizes, titles shrank to the size of
   the text under them. The new sizes:
   - 16 → 20 px: panel tabs, card titles, the title bar, level tiles and their numbers;
   - 32 → 40 px: the menu's logo and the intro's level number;
   - 48 → 60 px: the intro's level name;
   - 64 → 80 px: the start screen's logo, seen only without the key art;
   - flight captions: 16 → 20 px and 28 → 36 px.

   The "multiples of 8" rule went with the pixel face. Titles still take less room than
   before: "Level 1 complete: First Kite" now fits on one line.

5. **Missing glyphs come from the body face.** Lambda has every letter the game's
   titles use, São Paulo's ã included, but no arrows, stars or ticks. Those come from the
   next font in the title stack. In "N. Virginia → Frankfurt", for example, the arrow is
   drawn in another face.
6. **Press Start 2P is removed** from `assets/fonts`, with its licence. The About text now
   credits Lambda by GGBotNet.

This replaces the title face of ADRs 0008, 0009 and 0038, and the intro's 48 px in ADR 0010.

**Consequences.** Checked in headless Chromium: the menu, the game's title bar and
panels, a card, the results, the level intro, and the flight's captions. Still to see on
Simon's screen, where Windows draws type a little differently from headless Chromium.

## Addendum: both faces, the same night

Simon, after seeing it: "Actually it needs a mixture of both. Cloudlings, play, and choose
a level should be press start 2p. the level titles and settings should be the new lambda
font. WIthin each level, the top banner showing the level and level title needs to be a
larger font or in bold. It should be larger than Clouds, Objectives and Stars in the
table headings".

1. **Press Start 2P is back**, for the game's name (the menu's logo, and the start
   screen's when there is no key art) and the menu's "Play" and "Choose a level" headings
   (`--retro-font`, class `retro-heading`). It is at its old sizes, multiples of 8: 64 and
   32 px for the name, 16 px for the headings. Its licence is now
   `assets/fonts/PressStart2P-OFL.txt`, beside the font.
2. **Lambda keeps everything else**: the level tiles' names and numbers, "Settings", and
   "About", which shares Settings' column; and in the game, the panel tabs, cards, results,
   level intro and flight captions.
3. **The level's name in the title bar is 26 px**, against 20 px for the panel tabs. The
   font has no bold to use.
4. The About text credits both faces. `tests/ui/titleFont.test.ts` checks both: each
   bundled whole, each beside its licence.

Decision 6 above, removing Press Start 2P, is reversed.
