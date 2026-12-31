# 0072 — Professor Oktas shows you round, and Level 1 is the training level

**Context.** Level 1 opened on a full screen and a paragraph of text. Simon asked for a guided tour on
25 December 2026, and set it out on 29 December:

> We fade into the level using the same pixelated animation as present. We are then presented with a
> darkened view of the level and menus, and Professor Oktas in the middle sat in his cloud in the
> middle of the screen. He is quite large - as tall as one of the subnets. He is at full brightness,
> and so are his speech bubbles.

> He will tell the player really obvious things in level 1, like click x here to close the window

> steps 1 -4 Oktas can be in his big cloud hovering in the high-account zone. Step 5, he can say you
> can tap me if you need more hints. He then dissolves and the full screen is illuminated as normal.

> On level 1 let's not have step 5 of 10 or step 8 of 13 or whatever. The player is simply following
> instructions, pressing next and being told explicitly what to do and how to operate the interface.
> Numbering the steps can begin on level 2. Level 1 is basically the training stage now.

**Decision.**

1. **The tour has two halves and a goodbye.**
   - _In the middle._ Once the level has come into view the screen goes dark, and he goes through it in
     eight stops: a welcome to the Region, the VPC, the Cloudlings, the tray, the objectives, the stars,
     the buttons and the banner. Each is lit through the dark as he comes to it. Nothing else can be
     clicked or tabbed to. Next moves him on.
   - _In the high band._ He glides up there, a little smaller, for the player's first seven steps. The
     banner gives the instruction; he adds how to do it. What the step needs is lit. Nothing is
     blocked, and any card the player opens is lit, in front of the dark.
   - _His goodbye_ comes at the load balancer: "If you need a hint, tap me in the banner, down there."
     Answered, or passed by, he dissolves into the pixels the levels change with, the lights come up,
     and he is back in the narrator's window. Until then his place there is empty: there is only one
     of him.
2. **Level 1 has thirteen steps where it had ten.** The new ones are close the note, open the subnet's
   card, and close it. Placing the load balancer is the eighth, as Simon guessed. The tests pin it.
3. **Steps can wait for a window to be closed** (`window-closed`), and the × itself pulses
   (`button:close`). Nobody is asked to do what is done already: a card that is open needn't be opened,
   and a player who adds the route from Public subnet B's card goes on.
4. **Level 1's steps aren't counted.** A level with a tour has no "Step 1 of 13" (`stepCount`).
5. **It is shown once,** and "Skip the tour" is on every one of his bubbles. The menu offers it again
   once it has been seen, and Reset progress forgets it. As agreed on 25 December.
6. **Cloudspotter cards.** Simon's name for the "What is this?" cards. The professor uses it, so every
   card now carries it, above its title, in every level.
7. **What he says is in the level file** (`tour`), beside the steps it goes with, and the validator
   refuses a tour that skips one of the narrator's steps, which would leave it dark.

**Consequences.**

- `src/game/tour.ts` decides, without a screen, what is on show; `src/ui/tour.ts` draws it. The dark is
  one SVG with a mask, so lights can fade, overlap and move.
- While the kites fly during the tour, the lights come up, and go down again when they land.
- His three poses were cut again from Simon's sheets, large (`ui.guide.*`, 97 kB together).
- The narrator goes back past window steps when something is taken away, as it does past building
  steps (ADR 0032): take the gateway out, and Level 1 asks for it again.
- Not done: his single screen after Start, which comes next. (Done, as a scene: ADR 0077.)
- Tests: `tests/game/tour.test.ts`. How it looks was checked in headless Chromium, from the first word
  to three stars, with the mouse and with the keyboard, and with reduced motion.
