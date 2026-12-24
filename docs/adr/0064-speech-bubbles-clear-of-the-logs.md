# 0064 — Speech bubbles clear of the logs

**Context.** Simon, 24 December 2026, playing Level 12:

> The speech bubbles for some cloudlings on the right side of the ground have speech bubbles
> obscured by their logs. Logs are always on the right, so speech bubbles need to be adjusted,
> with longer pointers for some cloudlings. That's the 2 red kite hackers on level 12, but I'm
> sure it shows up on other levels too.

After a flight, a click on a Cloudling opens its speech bubble (ADR 0059) and its kite's
journey, the log, together. The log covers the stage from 732 pixels across to 1082, over the
sky; the bubble was centred on its speaker whatever stood in front of it. Every level has
somebody from 626 pixels across, where a bubble reaches under the log, or from 738, where most
of it did.

**Decision.**

1. **A bubble an open log would cover stands beside the log instead** (`placeBubble` in
   `src/game/bubble.ts`). Every other bubble stays where it was, centred over its speaker: a
   bubble to one side once read as the neighbour's (Simon, Level 10). Where a log is short
   enough to leave the bubble alone, so is the bubble.
2. **Its pointer is as long as it has to be.** To a speaker further along it curves: down out
   of the bubble, under the log, over the heads of those between, and down on to the speaker,
   thinning all the way (`pointerSides`). It ends coming down, not across, so it is plain
   whose it is.
3. **A log over its own speaker stops above the speaker's head, and scrolls.** A long one ran
   down over the Cloudlings on the right, so a pointer would have led to somebody the player
   couldn't see. It is 438 pixels tall there at most, rather than 574. A log whose speaker
   stands clear of it keeps its full height.
4. **A bubble fades where it is.** Closing the log closes the bubble too; it does not jump back
   over its speaker on the way out.
5. **A click on a Cloudling closes the weather station's log and Trusted Advisor's report**
   before a flight as well as after one. They open on the left, and could cover a bubble there.

**Alternatives.** Opening the log on the left for a speaker on the right, as a cloud's card
does, would need no pointer. Simon asked for the logs to stay where the player has learnt to
look, and for the pointers.

**Consequences.**

- The screen tells the sky where the open card is (`SkyView.setOpenCard`), measured from the
  page, so a card of another size or place needs nothing more here.
- `tests/game/bubble.test.ts` takes every Cloudling at every step of every level, with the
  largest bubble there can be and the log at its tallest as the stylesheet has it: the bubble
  is clear of the log, the pointer can be seen all the way, and it passes over no one's face.
