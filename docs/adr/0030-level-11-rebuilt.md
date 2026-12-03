# 0030 — Level 11 rebuilt: a thumbnails bucket, the producer's frame log, and a dead-letter queue

**Context.** Simon, 3 December 2026, after the fixes of ADRs 0028 and 0029: "Do you think
the level design is adequate for the purpose of teaching AWS infrastructure? Should this
setup have a second bucket for the thumbnail and a proper dead letter queue … I
understand what the components are doing but I'm not entirely convinced on why."

The review agreed, for four reasons:

- **SNS had no real job.** Fan-out is for several consumers that each need the event,
  each with its own queue. Level 11 had one real consumer; the other was a queue nothing
  read, which SIMPLIFICATIONS itself admitted wasn't how an audit trail would be kept.
  With one consumer the honest design is S3 → SQS → Lambda.
- **The transformation produced nothing.** The thumbnail wasn't stored anywhere; a
  DynamoDB record stood in. AWS's thumbnail tutorial saves to a second bucket.
- **Nothing answered the producer's question, "is anything missing?"** A frame that
  could never be processed would just be retried.
- **The steps taught in a muddled order,** and the step 3 hint gave step 4's answer.

Simon's decisions: rebuild; two buckets stacked in the S3 column, with their own
cumulonimbus art; the frame log pre-built; maxReceiveCount the player's choice, as an
explicit lesson; the third star for the dead-letter queue working properly; keep the
private path to S3. And: "Don't worry so much about each step requiring a player action
… The story you wrote allowed me to understand the full narrative and the player needs
that much if not more. When we introduce lambda the player needs a primer on lambda and
retries."

**Decision.**

- **The story.** The animators finish frames; Kaito approves them; the app uploads each
  to `animation-frames-bucket`. Two jobs need every frame by morning: a thumbnail for the
  director (`thumbnail-queue` → `thumbnail-function` → `thumbnails-bucket`) and a row in
  the producer's frame log (`frame-log-queue` → `frame-log-function` → `frame-log-table`,
  built by the studio's ops team and locked). Tonight a faulty update breaks the
  thumbnail function for four minutes, and frame 23 was exported half-finished. In the
  morning the producer checks: the log has 30, the thumbnails bucket 29, the dead-letter
  queue 1, with its reason.
- **21 narrator steps,** most of them reading steps with a Next button: the story, then
  primers on S3 events, Lambda, retries, queues, why a second bucket, fan-out, the night,
  dead-letter queues and maxReceiveCount. Each is 330 characters or fewer.
- **The order of building** follows the reasons. Thumbnails first, S3 → SQS → Lambda →
  a second bucket. Then the frame log needs the same events, the bucket can send each
  event to one destination only, so SNS goes in front, one queue per job. Then the night,
  which shows the queue riding out the outage and frame 23 going round all night. Then
  the dead-letter queue.
- **Engine.** `LambdaFunction.outputBucketId` (saved with `s3:Write`; saving into a bucket
  whose events reach the function is a recursive loop, refused with the reason) and
  `readsObject`. `SqsQueue.redrive` (`deadLetterQueueId`, `maxReceiveCount`). A night's
  `corruptFrames`. `FrameRecord` gains `corrupt`, `storedAt`, `processedBy` and
  `deadLetteredAt`; a tick gains `moved`. Losses are judged per function. New predicates
  `pipeline-frames-stored`, `pipeline-frames-accounted`, `pipeline-dead-lettered` and
  `alarm-warned-of-dead-letters`.
- **Objectives.** The shared folder; every frame reaches the bucket; every frame in the
  frame log; every frame accounted for by morning (its thumbnail saved, or set aside in a
  dead-letter queue); no frame lost while the thumbnail function fails. The night is the
  first flight that can meet them all, and only with a dead-letter queue.
- **The third star:** only frame 23 is set aside, and an alarm on the dead-letter queue
  tells the night shift. At 1 or 3 receives the four-minute outage sets good frames aside
  too: the level is done, the star isn't. At 5 (AWS's recommended minimum) or 10 it
  works. A redrive policy is one choice of dead-letter queue and count together, with no
  default, so the count is a decision.
- **Layout.** Two buckets stack in the S3 column, each drawn with the new
  `cloud.cumulonimbus.s3-bucket-pair` art (placeholder in code until Simon paints it). A
  queue read outside the sky (`readBy`) sits in the Regional column's bottom row with the
  tables, so the thumbnails chain runs down the right of the column, next to the
  buckets, and the frame log down the left. A redrive is drawn in amber, round the
  function, to its dead-letter queue.
- **Kaito's card** opens the frames with the morning check ("frame-log-table 30 ·
  thumbnails-bucket 29 · thumbnail-dlq 1") and groups each frame once, by how its night
  ended, with runs of frame numbers so a gap shows.

**Consequences.**

- `tests/engine/deadLetters.test.ts` covers the output bucket, the loop, corrupt frames,
  redrive counts and the new predicates; `tests/game/rainOnDemand.test.ts` plays the
  level through with the game's own edits, step by step.
- SIMPLIFICATIONS rows 73, 75, 78 and 81 are rewritten; the dead-letter queue has a fact
  card.
- Level 12 (ADR 0026) doesn't depend on Level 11's resources.
