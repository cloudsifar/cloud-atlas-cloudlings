# 0033 — Level 11's night: 480 frames, a 15-minute outage, and a visibility timeout

**Context.** Simon, 3 December 2026: "Tonight scene 4 is finished, and Kaito approves its
30 frames, two a minute" suggests fifteen minutes of uploads, not animators working
through the night. "What if it was a frame a minute, a 15 minute outage, and working
through the night of 8 hours so there are 480 frames, a number that makes more sense for
an animation studio as that is 20 seconds of footage … I think upping the numbers
increases the stakes and the significance." Also: step 21's "watch the night" ("follow
the flight path is better"), and step 25's "drag from it to the queue", where "configure"
is better. The connector handle that drag refers to is to be taught in an earlier level,
where dragging is first met; Simon will say which after replaying from the start.

**The problem the numbers raise.** The engine received a waiting message every minute. In
a 15-minute outage a good frame would be received 15 times, so a maxReceiveCount of 5 or
10, the right answers, would set good frames aside too, and the lesson would invert.

**Decision.**

- **The night.** 22:00 to 6:00, one frame a minute: 480 frames, 20 seconds of film at 24
  frames a second (`perTick` on an upload batch). The night runs to 06:10 (490 minutes).
  At 2:00 a faulty update breaks the thumbnail function until 2:15. Frame 312 (03:11) was
  exported half-finished. The evening's test frames stay as they were, from 20:00.
- **A visibility timeout.** `SqsQueue.visibilityTimeoutMinutes`: a failed message stays
  hidden that long, then comes back, as in SQS. Level 11's queues have 5 minutes: AWS
  recommends at least six times the function's timeout for a queue Lambda reads. So a
  frame caught at the outage's start is received at 2:00, 2:05 and 2:10, and done at
  2:15. At maxReceiveCount 1, 16 frames are set aside; at 3, six (frames 241 to 245 and
  312); at 5 or 10, only frame 312. Unset, the old behaviour stands (the next minute).
  The queue card shows the timeout, and the narrator's step on maxReceiveCount explains it.
- **Invoked straight from the topic**, Lambda's two retries (a minute, then two) lose the
  12 frames from 2:00 to 2:11, half a second of film, and frame 312.
- **A clock.** A night's `startsAt` makes the trace say "function error (02:00)" and
  "received again (02:15)"; the sky shows "Night · 02:07" under the ground's label while
  the night plays; the alarm card says when it rang.
- **Pacing.** Eight hours at 320 ms a minute would take two and a half minutes. A long
  night plays quiet minutes fast (about 30 ms) and slows to 320 ms around anything that
  happens: a function failing, an event discarded, a message moved, an alarm ringing, or
  a backlog in a queue a function reads. The night takes about 20 seconds; a short night
  is unchanged.
- **The narrator's numbers are tested against the engine** (`says the numbers the night
shows`): 480 frames, 20 seconds, 15 minutes, 2:00, 15 frames held, 12 lost without the
  queue, 3 receives, 480 rows and 479 thumbnails. A change to the night that leaves the
  story saying something else fails the tests.
- **Wording.** Step 21: "Fly the kites and follow the flight path. The night plays fast,
  and slows down when something goes wrong." Step 25: "configure it on its card"; no
  "drag from".
- **Smaller.** The "✗ failing" label sits on the greyed function, not above it, where it
  ran into the queue's caption.

**Consequences.**

- `tests/engine/deadLetters.test.ts` covers the visibility timeout, spread uploads and
  the clock; `tests/game/pipelinePlayback.test.ts` the pacing; `tests/levels/levels.test.ts`
  the new night fields' validation.
- A night of 480 frames runs in about 70 ms (480 upload journeys and 490 minutes).
- SIMPLIFICATIONS row 73 now describes the visibility timeout.
