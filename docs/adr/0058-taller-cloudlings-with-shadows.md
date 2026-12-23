# 0058 — Taller Cloudlings, with shadows, and Akane

**Context.** Simon, 23 December 2026, on seeing his Cloudlings in the game at the
placeholder's 58 pixels (ADR 0057), where a painted face is about 9 pixels tall:

- "Yes, make them 72 pixels tall."
- "in the crowd lets vary the heights a little so some are as much as 80 pixels (tall
  men) and some only 58 pixels (short women or children)". He asked for six more
  anonymous visitors for the book fair, "wide age range", to paint.
- "they all need a small spot of shadow underneath them, otherwise they look
  disconnected from landscape. I suggest dark shadow for brazil, very light shadow for
  frankfurt since it's overcast in october, and mid range for the others. Also when it's
  dusk and night time the shadow disappears. Not a long overcast shadow, just an oblong
  underneath will do, assuming mid day sun (or overcast in frankfurt)".
- "Give the female cloudling in 12 the name 'Akane'."

**Decision.**

1. **A Cloudling stands 72 pixels tall** (`CLOUDLING_HEIGHT` in `src/game/layout.ts`),
   feet to the top of its head, hat or hair included.
   - Each sheet is now cut so that its standing pose is the character's height (ADR
     0057's cut used one factor for every sheet). So the hooded Cloudling, drawn larger on
     his sheet, stands 72 like everyone else.
   - The placeholder, drawn in code for 58, is scaled to 72, and so are its boxes in the
     manifest (42 × 72), so Tokyo's Cloudlings match until they are painted. Its jump and
     a stamp's shake grow with it: 11 and 3 pixels.
2. **A crowd's anonymous Cloudlings each have their own height, from 58 to 80**, cut into
   their pictures. The two book-fair visitors stand 66 (the woman) and 70 (the man). The
   six to come are planned at 58 (a girl of eight), 60 (a grandmother), 62 (a boy of
   twelve), 66 (a girl of sixteen), 74 (a man in his fifties) and 80 (a tall man). The
   named cast stays at 72. A character's height is its own, the same in every crowd: one
   picture is never drawn at two sizes.
3. **What depends on a Cloudling's height follows it**: a speech bubble's tail ends just
   above the head (14 pixels above 72), and a click finds a Cloudling up to 8 pixels
   above its head. The rain that falls on a Cloudling starts above its head. The bubble
   itself stays where it was, 130 pixels above the feet, so the tails are shorter. The
   kite still rests 62 pixels up and 32 across, at the taller Cloudling's shoulder.
4. **Every Cloudling casts a soft oval shadow** on the ground under its feet: 38% of its
   height across and 9% deep, darkest in the middle (`shadowOf` in
   `src/game/placeholderArt.ts`).
   - One lying down (Gabriel) casts one 90% of its length.
   - One mid-jump leaves its shadow on the ground, a fifth smaller and a third fainter at
     the top of the jump.
   - How dark it is depends on the Region's light (`SHADOW_STRENGTH` in
     `src/game/light.ts`): 0.55 in São Paulo's high summer, 0.32 in N. Virginia and Tokyo,
     0.17 under Frankfurt's overcast October sky.
   - It fades as dusk begins and is gone by dusk's height, 18:15, through the night
     (`Light.shadow`): only Level 12 keeps time.
5. **Level 12's anonymous Cloudling is Akane, a woman.** The narration says she, her trace
   is "Akane, ticket holder", and she says "The name's Akane." ADR 0036's Kenji is
   renamed in an addendum there.

**Consequences.**

- The 48 pictures are cut again, about a quarter larger: 0.40 MB.
- The crowds stand closer together for their size: their places stay 30 pixels apart, and
  the Cloudlings are a quarter wider.
- A tall Cloudling in a crowd's back row reaches up to the Internet Gateway's label, as
  the crowd's kites already did (Known issues).
- Level 12's narration also says the anonymous Cloudling is "Level 10's stranger", come
  back. Simon cast the stranger as a new Japanese hooded Cloudling (22 December): if
  Akane is the stranger, the stranger's picture is hers with the hood up; if not, that
  line changes. Left open for Simon.
- The shadows are drawn in code, under every Cloudling, painted or not.

**Resolved, 23 December 2026.** Simon: "Level 10's stranger can be a different person."
The stranger is the Japanese hooded Cloudling, who is also one of Level 12's two unnamed
red kites; Akane is new in Level 12, and its narrator now says "She's after the full film"
rather than that the stranger is back.
