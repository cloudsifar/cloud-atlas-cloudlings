# 0051 — The second service clouds: the EFS mist's filing cabinets, and the EBS wisp

**Context.** Simon, 10 December 2026, five pictures to the second set of prompts:
Session Manager (a rippled cirrocumulus with a blank terminal window in it), an EFS mist,
an EBS wisp holding a silver disc, and the SNS and SQS rain clouds. The prompt asked for
sheets of paper drifting in the EFS mist; he gave it five filing cabinets instead,
evenly spaced, each with a drawer open. All five have real transparency.

| Picture                        | Painting, as drawn  | Box      | Box shape |
| ------------------------------ | ------------------- | -------- | --------- |
| Session Manager (cirrocumulus) | 2558 × 1230, 2.08:1 | 120 × 44 | 2.73:1    |
| EFS mist                       | 5530 × 606, 9.13:1  | 300 × 26 | 11.5:1    |
| EBS volume (a wisp)            | 1417 × 915, 1.55:1  | 64 × 22  | 2.91:1    |
| SNS topic (nimbostratus)       | 2962 × 1152, 2.57:1 | 104 × 40 | 2.60:1    |
| SQS queue (nimbostratus)       | 3006 × 1173, 2.56:1 | 96 × 38  | 2.53:1    |

The EFS mist is not drawn at its box's size. It runs along the bottom of the mid band
across both zones, 26 pixels high: 580 pixels long in Level 10, 360 in Level 11's
narrower VPC. Its picture stretched to that length would make each cabinet two or three
times as wide as Simon drew it. Its two mount targets, each a marker and a caption, and
the file system's name are written on it.

The EBS wisp fitted inside its box without stretching would be 34 × 22, a small cloud
floating beside its instance rather than hanging off it.

**Decision.**

1. **Session Manager, SNS and SQS are fitted as the first clouds were** (ADR 0050): inside
   twice their boxes without stretching, centred. SNS and SQS were drawn almost exactly
   to their boxes' shapes.
2. **The EBS wisp's box is 40 × 26**, the picture's shape, instead of 64 × 22. It is
   centred where the old box was centred, 18 pixels past its instance's edge, so its
   caption stays where it was, clear of the instance's.
3. **The EFS picture is split in two.** The mist, with the cabinets painted out (each
   one's columns refilled from the mist on either side, mirrored at the seams), stretches
   to the zones' length as the placeholder did (`efs-mist.webp`). One cabinet, the last,
   with folders in its open drawer, is cut out along its outline with the mist in front
   of its foot (`construct.efs-cabinet`, 13 × 26, `efs-cabinet.webp`).
4. **The game stands cabinets in the mist where its labels leave room**, at their own
   proportions (`cabinetSpots` in `src/game/layout.ts`): one in the middle of each free
   stretch where a cabinet fits with 4 pixels to spare either side, one every 110 pixels
   along a long stretch, none on the mist's thin ends. That is four in Level 10 and two
   in Level 11. They take the mist's look: its blue, and how faint it is while locked.
5. **The tray's EFS card has one cabinet** in the middle of its mist. The cloud being
   dragged is the mist alone.

**Alternatives considered.**

- **Stretching the whole picture to the zones' length**: the cabinets would be two to
  three times as wide as drawn.
- **Keeping the cabinets where Simon painted them** and stretching only the mist between
  them: three of the five would stand under the labels in Level 10, and most of them in
  Level 11.
- **A picture for each level's length**, as Level 11's pair of buckets has its own entry:
  each would be tied to today's layout and labels, and need redoing when either changed.

**Consequences.**

- Filing cabinets say "file system" better than loose paper, so the description now
  names them. Where a cabinet stands depends on the labels, and it moves if they do.
- The SQS queue's description no longer says it is drawn darker in a backlog: it never
  was. The count beside it is what shows a backlog.
- Tests: `tests/game/filingCabinets.test.ts`.
- To verify by a person (PROGRESS, "Not verified"): the five in Levels 9, 10 and 11 on
  Simon's screen.
