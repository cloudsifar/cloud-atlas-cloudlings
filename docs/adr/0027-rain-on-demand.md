# 0027 — Level 11, Rain on Demand: the frames pipeline

**Context.** The brief's Level 11 (Section 11): an S3 upload event, an SNS topic, two SQS
queues (thumbnails, audit), and a Lambda function on the thumbnails queue that writes a
record to DynamoDB, with a least-privilege execution role. The function is unavailable
for a while; the queue fills on the weather station, then drains. Objectives: every
upload produces a DynamoDB record, and no message is lost during the outage. ★3: the
role holds only `sqs:Receive` on the queue, `s3:Read` on the bucket and
`dynamodb:Write` on the table.

For Hatsuyuki Studio (ADR 0021, LEVEL_PLANS): finished frames are approved and go to
the studio's frames bucket; each one needs a preview the director watches in the
morning, and a line in the producer's audit trail.

**Simon's decisions** (29 November 2026, before the build):

1. **Approvals are story only.** Kaito, the animation supervisor, approves frames, and an
   approval is what sends a frame to S3. Cognito groups are a fact card, not a mechanic:
   the check is in the studio's code, with no cloud setting for the player to change.
2. **★3 is a backlog alarm.** The brief's ★3 duplicates ★2, whose least-privilege check
   already flags a role with `*` or an unused action. Instead: a CloudWatch alarm on the
   previews queue's depth tells the night shift when previews back up.
3. **The player builds the upload path.** Level 10's solved studio has no route to S3,
   so the first approvals never leave it: an S3 gateway endpoint, a role that may write
   to the frames bucket, and an outbound HTTPS rule (Levels 3 and 4 again).

**AWS facts the design rests on.**

- **A function triggered directly loses events when it fails.** S3 and SNS invoke Lambda
  asynchronously. Lambda retries a function error twice, then discards the event unless
  a dead-letter queue or an on-failure destination keeps it. Throttling and system
  errors are retried for up to 6 hours
  ([Understanding retry behavior](https://docs.aws.amazon.com/lambda/latest/dg/invocation-retries.html),
  [error handling for asynchronous invocation](https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-error-handling.html)).
- **A queue keeps them.** SQS keeps a message for 4 days by default, up to 14
  ([message quotas](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-messages.html)).
  A message the function fails on returns to the queue and is received again.
- **A bucket can't send one event to two places.** Each event notification has one
  destination, and two notifications for the same event type can't have overlapping
  filters, so sending every new object to two consumers needs a fan-out
  ([event notification types and destinations](https://docs.aws.amazon.com/AmazonS3/latest/userguide/notification-how-to-event-types-and-destinations.html),
  [object key name filtering](https://docs.aws.amazon.com/AmazonS3/latest/userguide/notification-how-to-filtering.html)).
  An SNS topic with two SQS subscriptions is that fan-out.

**Decisions (the build).**

- **Where the new clouds sit.** SNS, SQS, Lambda and DynamoDB are Regional services
  outside the VPC, so they are drawn in a column of their own between the VPC and the
  S3 column, labelled as outside the VPC, with the VPC narrowed to make room. The brief
  draws them in the mid band; outside the VPC is more accurate, and the mid band's
  private subnets have no room left in Level 11's sky.
- **Story beats.** The move to the shared folder is done and the old EBS disks are
  retired, which also frees the subnet cells. A week before the premiere, Kaito
  approves frames through the studio app (signed in, as in Level 10).
- **Time.** The flight plays a night, one tick a minute. Uploads arrive on a schedule,
  and from the night step a big batch arrives (scene 4, approved at once) while the
  preview renderer is down, so `make-preview` fails for a stretch of ticks.
- **The function.** It reads the new frame from the bucket that sent the event and
  writes a record to the table it is connected to. Its reserved concurrency (fixed by
  the level) is how many frames it can preview a minute.
- **Retries, as AWS.** Directly invoked, an event that fails is retried a minute later
  and again two minutes after that, then discarded (lost). From a queue, a failed
  message waits and is received again the next minute, and is never lost within a
  night. A throttled invocation waits (up to 6 hours) and is not lost.
- **Permissions.** The function's execution role needs `sqs:Receive` on its queue (to
  poll it), `s3:Read` on the bucket and `dynamodb:Write` on the table. The resource
  policies AWS needs between services (S3 to SNS, SNS to SQS, S3 or SNS invoking Lambda)
  are written for the player when they connect them, as the AWS console does.
- **The alarm.** A CloudWatch alarm on a queue's visible messages, at or above a
  threshold for one minute, goes into ALARM and publishes to an SNS topic. The
  `night-shift` topic, with the night shift's phones subscribed, is part of the studio.
  ★3: the alarm on the queue the function reads went into ALARM during the night's
  backlog, not before it, and tells the night shift.
- **What is left to infer.** The fan-out is discoverable: a bucket refuses a second
  notification, and its card says why. The queue in front of the function is left to
  infer: wired straight to the topic, the function previews every frame on a calm
  evening; on the night, the frames that arrive while it is down are lost, and their
  traces say they were retried twice and discarded.

**Consequences.**

- **Engine.** New kinds `sns-topic`, `sqs-queue`, `lambda-function`, `dynamodb-table`
  and `cloudwatch-alarm`; bucket `notifications`; `pipeline.ts`, a pure simulation of
  the night; new trace check kinds for the events; predicates for previews, losses,
  audits and the alarm; scoring that counts the pipeline's IAM matches.
- **Simplifications** (SIMPLIFICATIONS): resource policies written on connection; no
  visibility timeout, receive count or dead-letter queue; one notification per bucket,
  with no filters; fixed concurrency; one datapoint per alarm; illustrative costs.
- **Not in this level:** Cognito groups (fact card), dead-letter queues, FIFO queues,
  EventBridge.

**Built** (30 November 2026). As designed, with these details settled in the build:

- **Losses on the night.** With a concurrency of 4, a few of the directly invoked
  retries are throttled to a later minute and outlast the failure: 8 of 30 frames are
  lost, frames 9 to 16 of scene 4.
- **The alarm** in the reference solution watches previews-queue at 10 messages and rings
  once, at minute 9.
- **The approving Cloudling's trace** shows the frames first, grouped by how each ended,
  each group with one frame's whole story; the approval's own journey follows.
- **A bug caught by the playthrough test:** `all-of` and `none-of` dropped the pipeline
  record; fixed, with a test.

**Addendum (30 November 2026, ADR 0029).** Resources renamed so each name says what it
is: animation-frames-bucket (frames-bucket at first), uploads-topic, night-shift-topic, thumbnail-queue, producer-queue,
thumbnail-function, catalogue-table, ec2-app-role, lambda-exec-role and backlog-alarm.
The function makes thumbnails, not previews; the audit queue is the producer's queue,
read each morning. Names above are as built on the day.

**Superseded in part by ADR 0030 (3 December 2026).** The level was rebuilt: a
thumbnails bucket, the producer's frame log (pre-built), a dead-letter queue with a
player-chosen maxReceiveCount, and reading steps that carry the story. The engine
described above still stands, extended.
