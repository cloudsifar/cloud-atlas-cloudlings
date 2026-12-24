# 0066 — A crowd of different people

**Context.** Simon, 24 December 2026:

> I'm looking at the crown pictures for anonymous cloudlings and wondering if you could alter
> one thing in each one to multiply the number of unique people in the crowd. For instance,
> tall German man could have a blue scarf, a green scarf, a yellow scarf and his default scarf.
> The Man with the flat cap and mustache could have a red coat in addition to his navy coat.
> The portly bald man could have different coloured jumpers (he appears 5 times in the crowd).
> The older lady could have different coloured coats. Let me know if you can change the colour
> of a conspicuous garment for each anonymous cloudling. If it's too tricky or pollutes the
> graphics then I'll generate a few more anonymous cloudlings.

Fourteen anonymous Cloudlings were painted, eight for Frankfurt and six for Tokyo. Level 5's
crowd is 40 strong and Level 12's 36, so each face was there five or six times, at worst 30
pixels from its double.

**Decision.**

1. **One garment of each is dyed, in the sheet at its full size, before it is cut** (the method
   is in `public/art/README.md`). Each pixel keeps how much lighter or darker it is than the
   cloth round it, so the folds, the quilting and the ink are Simon's. Nothing outside the
   garment changes: skin, hair, bags, books, and the flat-cap visitor's newspaper.
2. **As many colours as it takes for nobody to be there twice**: four besides the painted one,
   five for three of Tokyo's, two for the flat-cap visitor, who stands only on the left. That
   makes 71 people of the 14. Strong colours are held back towards the muted cloth of the
   originals, but for the tall man's scarf and the Tokyo teenager's jacket.
3. **The Tokyo teenager's hair changes with his jacket.** It is bright blue, and would have
   given him away whatever he wore.
4. **The manifest says which colours a picture comes in** (`"colours": ["green", "blue"]`).
   Each is a look of its own to the rest of the code, `visitor-man-green`, with everything but
   its picture the same (`withColours` in `src/game/art.ts`). They load last, and until one
   arrives the picture it was dyed from is drawn.
5. **A place in the crowd goes to whoever's double is furthest from it** (`dealLooks` in
   `src/game/crowdLooks.ts`), not by the golden ratio (ADR 0057), which put doubles side by
   side and some faces there twice as often as others. The first of a face to come is as
   painted, the next in its next colour. `crowdLooks` in a level's file is the order they come
   in while the crowd is small.

**Alternatives.** Dyeing in the browser from a mask of each garment would load less, and any
colour would be a line in the manifest; but it is code to go wrong on every machine, where a
picture can be looked at once and is then right. Painting more characters, as Simon offered,
is still the way to more faces, and each new one can be dyed the same.

**Consequences.**

- 171 more pictures, 1 MB in all, about six kilobytes each.
- Two of a face are never nearer than a hundred pixels at a crowd's fullest.
- `tests/game/crowdLooks.test.ts` flies each crowd at its fullest and finds nobody drawn twice
  in any frame, the same faces a hundred pixels apart, and every picture used by somebody.
