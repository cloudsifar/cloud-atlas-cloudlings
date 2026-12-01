# 0029 — Level 11: names that say what things are, the producer's queue, and the night as a requirement

**Context.** Simon, 30 November 2026, after playing Level 11 through:

- **The alarm.** He put the alarm on the audit queue. At the end of the night it showed
  30 of 30 in red, so he assumed something was wrong, and there was no third star.
  Moving the alarm to the previews queue earned it, though the audit queue still showed 30.
  "I'm not entirely clear on what the previews queue and the audit queue are doing. Is
  one a dead letter queue?"
- **The names.** "frame, studio-frame, frame record in frame previews. There are too many
  variations of frame and preview." The instructions should say "the Lambda function
  needs an execution role to write to the DynamoDB table", not "make-preview needs
  preview-role permissions to write to frame-previews": that "is going to confuse … a
  beginner and exasperate someone who knows what they are doing".
- **Finished at step 3.** He built the queue in front of the function before the night,
  and the evening, which has no failure, completed the level with one star. The level
  summary that then showed read like a step.

**Decision.**

- **Names say what each thing is.** animation-frames-bucket (S3), uploads-topic and
  night-shift-topic (SNS), thumbnail-queue and producer-queue (SQS), thumbnail-function
  (Lambda), catalogue-table (DynamoDB), ec2-app-role and lambda-exec-role (IAM, named
  like Level 10's ec2-app-sg), backlog-alarm (CloudWatch). The bucket was frames-bucket at
  first; Simon renamed it animation-frames-bucket on 1 December, and asked that the text
  make plain the frames are the animators' animation frames. "Frame" means only the image;
  the function makes a thumbnail. Names are kept to 15 characters or so in the Regional
  column, where neighbouring labels sit about 107 px apart.
- **The text names the service first.** Narration, hints, objectives and the star say
  "the Lambda function", "the DynamoDB table", "its execution role". The pipeline's trace
  says it too: `typed()` gives "the SQS queue "thumbnail-queue"", and a role check reads
  "The execution role "lambda-exec-role" of the Lambda function "thumbnail-function" does
  not allow dynamodb:Write on the DynamoDB table "catalogue-table"". S3's role checks
  in every level now say "the IAM role" and "the S3 bucket".
- **The producer's queue is visibly meant to fill.** `SqsQueue.readBy` (here "the
  producer, each morning") names a reader outside the sky. The trace says the message is
  kept for them, the badge reads "30 kept" in blue instead of an amber 30, and the card
  says the queue fills all night by design and that a dead-letter queue is something
  else. An alarm watching it says on its card why it rings on every night, even a calm
  one, and where a backlog really builds.
- **The night is a requirement.** `pipeline-none-lost` gains `throughFailure`: the night
  must have had a function failing. "No frame is lost on the night the Lambda function
  fails" can no longer be met on the evening, so Level 11 can't be finished before the
  night is flown.
- **The summary is labelled.** Past the last step, the narrator shows the level's concept
  with "Level summary" under it, not a bare paragraph.

**Not decided here.** Whether any level should be finishable before its last narrator
step. Ten of the eleven levels can be completed on the first flight by a player who
builds the answer straight away; Level 10 can't, because its objectives depend on later
steps. Simon's options: a barrier (the results wait until the narrator reaches the last
step), or letting a player page back and forward through the steps they've seen. See
PROGRESS, "Known issues".

**Consequences.**

- Tests: `tests/engine/pipeline.test.ts` covers `throughFailure`;
  `tests/game/rainOnDemand.test.ts` covers the evening not completing the level, the
  producer's queue in the trace, and the typed role check.
- Existing assertions on changed wording were updated to the new text, with the same
  meaning: an event sent to the SNS topic, a role's finding with the role's new name.
