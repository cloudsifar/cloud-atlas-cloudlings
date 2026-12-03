# 0034 — Saying why the well-architected star was withheld

**Context.** Simon, 3 December 2026, at the end of Level 11: "It worked properly but I
was denied the 3rd star. According to Kaito's flight record everything was recorded
correctly … the dlq cloud shows it storing 1 frame. The other 479 are in the thumbnail
bucket." The star asks for two things: only the frame that can never be processed in the
dead-letter queue, and an alarm on that queue that rings and tells the night shift. The
first held. The second can fail four ways: the alarm watches another queue (or nothing);
it publishes to nobody; it publishes to a topic no person reads (uploads-topic); or its
threshold is above what the dead-letter queue reached, so it never rings. The results
screen listed the least-privilege findings, but for this star it said only "(not yet)".

**Decision.**

- `wellArchitectedShortfalls(level, scene, run)` (`src/game/starShortfalls.ts`) says, for
  each of the star's predicates that doesn't hold, what is missing and where to change
  it: "dead-letter-alarm publishes to uploads-topic, which no person reads: on its card,
  publish to night-shift-topic." It explains `pipeline-dead-lettered` (the broken frame
  missing from the dead-letter queue; good frames set aside, by number) and
  `alarm-warned-of-dead-letters` (each of the four ways above). Other predicates add
  nothing yet; the star's text still says what it asks.
- The objectives panel and the results screen show the list under the star, as they do
  the least-privilege findings ("For the well-architected star:"). Like those, only once
  the level works: until then the objectives say what's missing.
- The frame-range wording ("scene 4, frames 241–245") moved from the frames panel to
  `src/game/frameLabels.ts`, so both use it.

**Consequences.**

- `tests/game/starShortfalls.test.ts` covers each message, the earned star (none), and an
  unfinished level (none).
- Played in headless Chromium: with the alarm publishing to uploads-topic, the results
  screen names it; publishing to night-shift-topic earns the star.
