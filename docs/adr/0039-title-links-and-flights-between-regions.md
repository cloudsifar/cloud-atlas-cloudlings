# 0039 — The title, links to the AWS docs, and flights between Regions

**Context.** Simon, 7 December 2026:

- "Remove the Cloud Atlas heading on the menu page. The title is simply Cloudlings. I will
  point to Cloud Atlas in the about and include links as well as links to official AWS docs
  throughout the game."
- "I am planning on inserting a small animation of approximately 8 seconds, where a
  cloudling engineer and the professor get on a plane and fly from one region to another.
  It will echo the flights across the world that featured in 1990s video games between
  levels. If that proves too clumsy or data heavy I will just have a title card for that
  segue between 3 and 4, 6 and 7, and 9 and 10."
- "We will also name cloudlings in Brazil and possibly North Virginia, although NV might be
  kept more abstract and simple."

Until now the start screen's logo and the menu read "Cloud Atlas: Cloudlings", and every
fact card ended "Read more in Cloud Atlas, p. TODO(Simon)". A change of Region showed only
the next level's title card.

**Decision.**

1. **The title is _Cloudlings_** wherever the player sees a name: the start screen's logo,
   the menu's heading, the small-screen notice, the page title and its social cards. The
   README and `package.json` follow. The repository keeps its name.
2. **Every fact card links to the AWS documentation.**
   - Each of the 47 cards has `awsDocs`: one page or more on `docs.aws.amazon.com`, 83 in
     all. They are the pages the engine tests already cite where one fits, and otherwise
     pages found by search.
   - The card lists them under "In the AWS docs". They open in a new tab.
   - The Cloud Atlas line is hidden while its page is a TODO (`cloudAtlasPage` in
     `src/levels/loader.ts`). It appears when Simon gives the page.
   - `tests/levels/factCards.test.ts` checks the links' shape (an `https` page on
     `docs.aws.amazon.com`, none twice on a card) and that a TODO stays hidden. Whether
     AWS still serves each page needs network: `npm run check:links`
     (`tools/check-doc-links.mjs`) fetches them all.
3. **The About screen points to Cloud Atlas,** "Simon's illustrated guide to AWS and
   DevOps", and says each "What is this?" card links to the AWS docs. Cloud Atlas is plain
   text until `CLOUD_ATLAS_URL` in `src/ui/links.ts` is set, and a link after.
4. **A flight between Regions** (`src/game/segue.ts`, `playFlight` in
   `src/ui/transition.ts`).
   - When "Next level" crosses a Region (3→4, 6→7, 9→10), the screen dissolves to a map of
     the world. A plane flies a dotted route from the old Region to the new, bowed north as
     on a globe. In its two windows sit the engineer and the professor.
   - 8 seconds in all: a 0.6-second pause, the flight eased in and out, and from 6.6 seconds
     the arrival caption ("Frankfurt am Main · eu-central-1"). Then the next level's title
     card, as before.
   - A click or a key skips it. With reduced motion it is the title card Simon offered: the
     finished map, the route drawn and the plane landed, for 2.6 seconds.
   - Choosing a level on the menu goes straight there: the flight belongs to the story, and
     a player replaying Level 7 doesn't want it.
   - Drawn in the canvas, not a video. Until Simon's art arrives, the map's continents are
     rough outlines and the plane is drawn in code, which together cost about 13 kB of
     source. His art goes in `segue.world-map` (1280 × 720) and `segue.plane` (96 × 48) in
     `assets/manifest.json`. A sound, `flight`, is synthesised like the others.
5. **São Paulo's Cloudlings have names**, in the style of Levels 10–12 ("Name, from
   place"): Beatriz from Pinheiros, Larissa from Mooca, Camila from Santos, Rafael from
   Vila Madalena and Gabriel from Campinas, who shop at the pharmacy, and Thiago, the
   shop's admin. N. Virginia's stay unnamed, as Simon suggested, so Levels 1–3 stay
   simple. Frankfurt's cast is the Frankfurt rebuild's (ADR 0040).

**Alternatives considered.**

- **A video of the flight.** Megabytes, against kilobytes for a drawing, and it couldn't
  wear the Region's colours or be replaced piece by piece with Simon's art.
- **Only a title card.** Kept for reduced motion. The flight stays because it is skippable
  and short.
- **A flight from the menu too.** Rejected above.
- **Keeping the Cloud Atlas line with its TODO.** It showed players a placeholder.

**Consequences.**

- A new Region needs a place in `REGION_PLACES`, and the tests then check its flights.
- The flight has been checked only in drawings made in a test page; a person should watch
  it after "Next level" on Level 3 (PROGRESS, "Not verified").
- When a doc page moves, `npm run check:links` finds it. Nothing checks offline whether a
  link still answers.
