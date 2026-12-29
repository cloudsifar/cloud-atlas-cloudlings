# 0070 — Professor Oktas has the last word, and more after it

**Context.** The results opened by themselves once the objectives had ticked, over a dimmed screen,
at the moment Professor Oktas began the level's last step. Simon, 29 December 2026, at the end of
Level 2:

> I don't like the current system where educational text is dimmed and the player is being pushed on
> to the next stage without the opportunity to read Oktas and absorb his lesson

and, the same day, on what to do about it:

> yes oktas first then summary. if they keep building Oktas can say "Ah I see you're a
> perfectionist! Good, keep exploring!". That can align with other options where Oktas might provide
> hints on how to obtain a third star. He isn't mute and absent once a player has completed a level.
> If they then achieve a third star he says "Outstanding work!" Again there may be opportunities in
> later and more complex levels to expand on these dialogue options where he can say something
> explicit about the third star the player has just obtained.

**Decision.**

1. **The results never open by themselves.** The fanfare plays and the stars light up as before,
   nothing is dimmed, and Professor Oktas gives his closing words. His "See results" button opens
   the results, with Keep building, Level select and Next level as they were. This goes for later
   flights too: Claude had suggested that the results open at once when a level is completed again,
   and that no longer fits now that he has something to say each time.
2. **A story is read to its end first.** Level 12 is complete three steps before its last. Where the
   next step is one to read, the button waits; where it asks for something more, the button is there
   beside the step, so nobody is held back.
3. **From then on he answers every flight** (`src/game/lastWords.ts`, pure). What he says depends on
   the stars of each flight that completed the level (`GameState.completions`):
   - staying to build: "Ah, I see you're a perfectionist! Good, keep exploring!", and where the next
     star is to be found, least privilege first;
   - the third star: "Outstanding work!", and what it means in this level;
   - least privilege last of the three: "Outstanding work!", and what that means;
   - a star that has slipped away: that it still works, that the best is kept, and how to get it
     back;
   - an objective missed: the list on the right shows which, and Undo takes a change back;
   - nothing new: that it still works, and the same advice.
     Until the results have been opened once, a flight with nothing new to say leaves his closing
     words up, so that flying again too soon doesn't lose the lesson.
4. **He gives nothing away early.** While the kites fly and the objectives tick, he says "Let's see
   what that changes."
5. **Each level file holds two lines about its third star:** `hint` and `earned`, beside the star's
   text. The last steps of Levels 6 to 12 used to end with advice for a player without the star,
   shown whether or not it was missing; that advice is now the hint. For least privilege he uses
   what the flight found: read out in Levels 1 to 3, and after that only the name of the thing to
   look at (ADR 0047's tones).
6. **The fanfare is for a flight with more stars than any before it.** The results used to bring it
   every time.
7. **The stars stand by the button,** which leaves four lines for his words. The level's summary,
   which the narrator's window showed past the last step, is on the results, under "What you
   learned".

**Consequences.**

- What a level can still ask for depends on what it lets the player change. Level 1 can't be
  completed without HTTPS, so its third star comes with it; Level 2's story waits for a target in
  both zones, so its star can only be lost later; Level 4 has nothing that can be opened too far;
  and in Level 3 a public policy costs both stars at once. The tests say so.
- The results describe the last flight that completed the level, though the sky may have changed.
- Every line he can say was put into his window in headless Chromium and measured: none scrolls.
  Level 2's three long steps were shortened for it, and `LONG_STEPS_TO_SHORTEN` is gone from the
  tests, so all narration now keeps to 330 characters.
- Found on the way: in Levels 4 to 12 the Cloudlings' closing lines (`saysAtEnd`, ADR 0059) waited
  for a second flight, because the narrator only passes his last step there at the next one. They
  now come as soon as the level is complete.
- `tests/game/lastWords.test.ts` plays every level to its end through the store.
