# 0032 — Level 11's thumbnail chain, one link at a time

**Context.** Simon, 3 December 2026, playing Level 11's step 11 ("Build it: drag in
thumbnails-bucket, thumbnail-queue and thumbnail-function. Send the frames bucket's events
to the queue. Set the function to poll the queue and save to thumbnails-bucket, with
thumbnail-role as its execution role, allowed only what it uses."):

- "It is unclear which queue is being mentioned": the frame log's queue is in the sky too.
- "That is wholly inadequate. I would rather add another step with extra instructions."
  A player might give the function permission to receive from the queue and write to the
  thumbnails bucket, and miss that it also has to read the frame from the frames bucket.
- Without an output bucket, the trace said the function "has nowhere to save the result:
  no output bucket and no DynamoDB table", which read as though it needed a table.

**Decision.**

- **Six steps where there was one.** A reading step lays out the chain end to end. Then
  four build steps (scene steps that move on by themselves), one per link: place the three
  clouds; the bucket's event notification to thumbnail-queue, not frame-log-queue; the
  function polls thumbnail-queue and saves to thumbnails-bucket ("files go in a bucket and
  records in a table: this job makes files"); thumbnail-role as its execution role, with
  sqs:Receive on the queue, s3:Read on the frames bucket ("the event names the frame; the
  code fetches it") and s3:Write on the thumbnails bucket. Then the flight, with "not yet"
  words (ADR 0031). Level 11 has 26 steps.
- **The card fields pulse.** New pulse sections `notification`, `function-trigger`,
  `function-output` and `function-role` light the field each step names.
- **Two predicates for the build steps.** `bucket-events-reach` (directly, or through a
  topic or a queue) still holds once the fan-out puts a topic in front, so that step
  doesn't come undone. `function-set-up` checks the trigger, output bucket and role.
- **The narrator goes back no further than the last step read or flown.** Rewiring the
  bucket at the fan-out, before the queue is subscribed, would otherwise have sent it back
  to "First link", and on the way forward asked again for the flight and two steps of
  reading; at the dead-letter queue it would have rolled the night back to the evening.
  The rule was already that read and flown steps "stay done"; now they do. Levels 3 and
  5–9 also have build steps before a flight; with all their tests passing unchanged, a
  player there who removes something after the flight now stays at the current step, and
  the kites' logs say what broke.
- **The "nowhere to save" trace** now says a function saves a file, such as a thumbnail,
  to an S3 bucket, and a record to a DynamoDB table, and asks where this one saves.
- **The thumbnail function writes no DynamoDB record.** The frame log is the record of
  each frame, and it is the producer's job, with its own queue: a second writer to its
  table would blur the one-queue-per-job lesson. The narrator says so in its words about
  files and records.
- **Captions shrink to fit their row.** `captionRoom` gives a caption the gap to its
  neighbour's centre, less 8 px; the renderer shrinks one that is wider, down to 9 px.
  Only Level 11's two function names are affected (12 px to 11 px).

**Consequences.**

- `tests/game/rainOnDemand.test.ts` walks each build step; `tests/game/store.test.ts`
  checks the narrator goes back within the build steps but not past a flight;
  `tests/game/layout.test.ts` checks the caption room.
- The headless playthrough reaches three stars through the new steps.
