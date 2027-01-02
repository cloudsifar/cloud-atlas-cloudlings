# 0062 — Demeanours by the last flight, crowds rained on, and a city before the clouds

**Context.** Simon, 23 December 2026, playing Level 10 after ADR 0061:

> yes give 4 5 6 and 12 the new showers/ Also remind me is there a reason the s3 bucket is
> much darker and more saturated in the tokyo region? Its saturation level in sao paolo
> looks better. Cloud need to sit behind any buildings on the horizon as well, so these
> layers need adjusting. Another adjustment is when the demeanour of the cloudling changes.
> For instance I am playing level 10 shared ground. After step 3 all of the cloudlings are
> disappointed. I just changed the security group to allow NFS outbound to the EFS mount
> targets and the cloudlings all changed immediately. I have only performed one remediation
> and have not flown any kites. Their demeanour should not change until I fly a kite. For
> example, all 4 are disappointed, I change one thing - all 4 are still disappointed. I fly
> kites and 1 cloudling is now happy while the other 3 are disappointed. Their demeanour can
> change briefly during the animation. So they go from pose 3 to pose 1 while kites are in
> flight, then either pose 2 or pose 3 depending on the result.

What was found:

- **Demeanour.** Any change to the sky marks the last flight out of date, so that its trace
  and its figures are not taken for the sky as it stands. The sky view then dropped the whole
  flight: poses, kites, the crowd.
- **The bucket.** Not the Region. A cloud the level does not let the player change is drawn
  at 62% strength. São Paulo's bucket is locked in Level 9; Tokyo's, in Levels 11 and 12, is
  open to change, so it was drawn at full strength. So were N. Virginia's in Level 3 and São
  Paulo's in Level 8.
- **The crowds' rain** was the short column that ADR 0054 replaced elsewhere.

**Decision.**

1. **A Cloudling's demeanour is its last flight's, until the next** (`src/game/aftermath.ts`).
   Pose 1, kite in hand, before it has flown and while its kite is up. Then pose 2 or pose 3
   by its own result, kept whatever is built since. An attacker snickers, or stamps. Its
   speech bubble's face is always the pose's, so a Cloudling whose kite got through
   celebrates in its bubble too, not only at the level's end (ADR 0059).
2. **The kites stay where they came down, too,** and so does a crowd. A Cloudling jumping
   for joy beside a kite back in its hand would say two things at once. Each cloud is drawn
   where it stands now, and a kite whose cloud has been taken away is back in its
   Cloudling's hand. The check marks go: they were the old sky's.
3. **One on to other business** (Level 9's operator, Level 10's artists, as the narrator
   moves on) keeps its mood; its kite is back in its hand, and its words are the new
   business's. One that has changed sides (Level 12's Akane) starts afresh.
4. **An attacker's string snaps as the next flight begins,** not when the way in is closed.
   The brief (Section 6) has a cloud compromised "until the player closes it", and "the
   snapped string when a breach is fixed"; ADR 0018 snapped it at the change. That told the
   player the answer before a kite had flown, which is what Simon asks not to happen, so the
   cloud now stays compromised until a flight shows the way is closed. The strings break over 1.5 seconds, the
   attackers stamp, and then the kites go up. An attacker the new flight lets in again keeps
   his string.
5. **A crowd is rained on like everyone else** (`crowdShower` in `src/game/crowdPlayback.ts`):
   a shower on each Cloudling a second after its own answer, then another now and then, for
   as long as its kite stays up and answered, since a crowd's run goes on for minutes. The
   showers keep real time, not the crowd's: a quiet minute of Level 12's night passes in a
   tenth of a second. The answers fall through the internet gateway to the horizon as faint
   rain, or from CloudFront while Route 53 has failed over to it. A crowd shares about 700
   streaks between its showers, where a Cloudling alone has 90. (Superseded by ADR 0078: it rains
   for as long as the kite is connected.)
6. **After the rain a happy Cloudling hops now and then,** each in its own time. It used to
   go back to pose 1 at the first change; held for minutes, jumping without a pause would be
   tiring to watch. With reduced motion, none.
7. **The city stands in front of the clouds.** Each skyline's buildings and trees, cut out of
   their sky (`scene.<region>.front`), are drawn again over the clouds. Everything written,
   and everything that flies, is drawn over the city. In Level 12's evening the cut-outs, the
   day's and the night's own (`night-front`), are only a stencil, through which the backdrop
   as it is lit at that moment is drawn again: drawn as pictures, the day's city left a pale
   outline round the night's. Mount Fuji is not in Tokyo's: it is as far away as the sky,
   and a cloud may pass before it.
8. **The internet gateway shows faintly through the city.** It hangs low, so Frankfurt's
   towers hid 72% of it and São Paulo's 53%. It is the way in and out of the VPC, which has
   to be seen, clicked and rained through, so it is drawn again at 45% over the buildings.
9. **Every S3 bucket is drawn at 62%,** locked or not. A tower the height of the sky, nearly
   black at its foot, outweighed everything else at full strength. The padlock still says
   which are locked.

10. **Tokyo's night is as Simon painted it.** ADR 0060 warped it onto the day's painting so
    that the two would dissolve without doubling, which bent the tower. Simon, the same
    evening: "You can't warp the night onto the day it looks terrible. The tower is a wobbly
    mess". It is now scaled evenly (by 0.4% more than the day's, which puts the tower on the
    day's tower) and moved so that its horizon is the game's, and nothing else but the moon's
    move. During the fade, from 18:00 to 19:45 on the night's clock, some branches and lamps
    are briefly seen twice, a few pixels apart. No painting is bent to fit another again.

**Consequences.**

- Nothing in the sky tells the player whether a change was right except the golden light of
  a change taking effect, the side panel's own checks, and the next flight.
- `GameState.flown` keeps the sky and the narrator's step the kites last flew in.
  `lastRunIsCurrent` still says whether the traces and figures are of the sky as it stands.
- Five pictures, 0.6 MB. A new skyline needs a new cut-out (`public/art/README.md`).
- Tests. `tests/game/demeanour.test.ts` runs the sky view on a canvas that writes down which
  pictures are drawn where (`skyRecorder.ts`, shared with the reset tests): Simon's Level 10
  case, change by change; in every level, the poses after a flight held through four changes,
  one of them taking every cloud away, at the opening and at the story's end; pose 1 while
  the kites are up; the bubble's face; and when the string snaps. `skylineFront.test.ts` pins
  the order of the layers and the buckets' strength, and `crowdPlayback.test.ts` the crowds'
  rain. Each fault above, put back in a scratch copy, fails them.
- Two expectations changed with the rule, not to get a pass: a Cloudling whose kite got
  through has the celebrating face in its bubble (`speech.test.ts`), and the pictures the
  code asks for include the cut-outs (`art.test.ts`).

**Addendum, 29 December 2026: the foot comes down.** Simon, on 25 December: "The foot stamp is good,
but he needs to bring it down afterwards so he is standing on both feet. Remaining on one foot makes
him look odd, like a statue, especially when the other cloudlings are jumping up and down in
celebration." He painted a fourth pose for the four attackers who stamp. A stopped attacker now
stamps three times, with a short shudder as each lands, and is left standing on both feet, still
furious (`stampAt`, `STAMPING` in `src/game/placeholderArt.ts`). It is over within the 1.4 seconds
his kite takes to fall. Where motion is reduced he stands at once. Akane's one hooded picture is
unchanged. The poses after a flight in `demeanour.test.ts` are `stand` where they were `stamp`, which
is the change asked for.

**And once more now and then.** Simon, the same evening: "Even after completing successfully beatriz
larissa and camilla still do a little jump every 3 seconds. Lets see how it would look if the hackers
also did an angry foot stomp every 3 seconds, after being thwarted". They do: one stamp every 2.6
seconds, as often as the others hop and each in his own time (`HOP_EVERY`), until the next flight. None
with reduced motion.
