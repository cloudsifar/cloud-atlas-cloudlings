# 0031 — A step's "not yet" words, after a flight that falls short

**Context.** Simon, 3 December 2026, Level 11 step 5: the step names a gateway endpoint
and an IAM role. With both in, the flight still fails, because the app servers' security
group has no rule out to S3. "Either that needs to be mentioned in the instruction, or
there needs to be a text change while still on step 5. What if the player flies the
kites, and if something still needs to be configured then the text changes and tells the
player something is still blocking the route, click on Kaito's kite to see what needs
updating."

A step that waits for a flight with a predicate stays put when the flight doesn't
satisfy it, and until now it said exactly what it said before. A player who did what the
words asked sees no change and no new direction. Kaito's kite log already names the stop
and the fix ("has no outbound rule allowing HTTPS 443 to Amazon S3 … it needs one to
Amazon S3's prefix list").

**Decision.**

- A narrator step may have `notYet`: words shown instead of `text` once the kites have
  flown in that step and the narrator didn't move on (`flownWithoutAdvancing`,
  `narrationTextFor` in `src/game/store.ts`). They stay until the step moves on, through
  later edits, because they describe the last flight.
- Only a `run-finished` step with a predicate can have them; the validator rejects them
  anywhere else, and checks their fact-card links. They must tell the player to fly, as
  the step's text must (tests/levels/levels.test.ts).
- They point at where to look, not at the answer: the log names the stop, and each fix
  moves it on, which is the lesson the trace inspector exists for.
- Level 11 step 5 is the first to use them. Step 5's own text is unchanged: it still
  names the two things the story is about, and the security group is found by following
  the kite.

**Consequences.**

- Any level's flight steps can add `notYet` words. None of the others has them yet.
- `tests/game/rainOnDemand.test.ts` plays Simon's order (endpoint and role, no rule out)
  and checks the words change, the kite's log names the security group and the prefix
  list, and the step moves on once the rule is added and the kites fly.
