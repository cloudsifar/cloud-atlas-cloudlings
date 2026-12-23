# 0061 — Every kite as far as its connection, and a proper reset

**Context.** Simon, 23 December 2026, after playing Level 7:

> When I ran level 7 first step the green kites ascended to the private ec2. Remember we
> agreed that logically green kites should stop at the alb. The other problem is that
> clicking reset level does not reset the character poses. On level 7 the hackers are still
> laughing and their red kites have reached the web servers (which is visually correct in
> their case). We need to make sure that reset level is a proper reset so all cloudlings are
> restored to their starting position. Secondly, all kites ascend to the height that is
> appropriate for what they are doing. I've seen this error on level 7 - there could be
> errors on other levels.

**What was happening.**

- **The kites.** The rule he means is ADR 0054's, but it was built as a prototype on Level 1
  alone, at his word ("For now let's just focus on one prototype level"), and never carried
  to the others. Every flight in every sky the levels hold was listed. Green kites flew past
  the load balancer to the servers in Levels 2, 3 and 7 to 12. In Level 12 the preview's
  viewers also flew through CloudFront into the private bucket, and in Level 9 the operator
  flew past the bastion host, and past Session Manager, down to the server. The crowds
  (Levels 4 to 6, and Level 12's night) were already right.
- **Reset.** The store did start again. The sky view keeps a list of its own, the attackers
  still inside after a flight (brief, Section 6), and dropped one only when the sky as it
  stands would turn him away. Level 7's opening sky lets all three in, so nothing ever did.
  Level 8's reader and Level 10's stranger had the same fault. An open CloudWatch log or
  Trusted Advisor report, a message, and a speech bubble also outlived a reset.

**Decision.**

1. **One rule for every level**, in place of the prototype and its switch
   (`connectionOf` in `src/game/playback.ts`). A kite flies as far as its own connection
   reaches and holds on there; droplets carry the rest, the answer rains to the horizon, and
   a second later a shower falls on its Cloudling. A client's connection ends at:
   - a load balancer, which holds the kite through every check it makes for the client, a
     web ACL's among them;
   - a CloudFront distribution: it "terminates TLS connections at CloudFront edge
     locations" and keeps its own to the origin ([AWS][edge]). The droplets bring the answer
     back to it, and it falls straight down, not through the VPC's gateway;
   - Session Manager: "the AWS CLI and SSM Agent create secure WebSocket connections over
     TLS to Session Manager endpoints" ([AWS][ssm]). The operator's kite flies high up to
     it, as Simon asked on 16 December, with a dashed thread from there to the server while
     the session is open;
   - a bastion host: an instance passed on the way to another. The droplets take its answer
     to the internet gateway before it falls, since the host does not stand above it.
2. **An attacker who gets in goes all the way in** ("visually correct in their case"). Its
   kite stays there in sight, and the rain falls on him too (16 December: "When the attacker
   gets in, the rain falls on everyone"). Two in one server stand apart, left to right as
   they stand on the ground.
3. **A kite aimed straight at a bucket** flies to the bucket, refused or not (Levels 3, 4, 8
   and 12), as he asked on 16 December.
4. **Trouble behind the kite does not catch the kite.** If a network ACL deep in the VPC stops
   the droplets, they evaporate there; the kite goes slack and falls, and is no longer drawn
   tangled in a fence it never reached. Turned away by a web ACL, it is caught in the net
   itself.
5. **Reset level counts.** `GameState.attempt` is 1, and one more after each reset. The sky
   and the screen each compare it with the one they last showed, and forget everything they
   remember when it changes. Nothing has to remember to tell them.

**Consequences.**

- ADR 0022's "back in the hand" is over: an answered kite stays up at the end of its
  connection in every level, and up means answered, on the ground means not.
- Flights last about two seconds longer, for the last Cloudling's shower.
- The white burst on a cloud, for a kite delivered into it, is gone: none is any more.
- Found on the way: the shower's streaks fell at evenly stepped speeds, so they drew
  together into rows of hatching once the page had been open for a while, on Level 1 too.
  Their speeds are now scattered.
- The test that pinned every other level to the old flight (`connectionPlayback.test.ts`,
  "every other level plays as it did") pinned what Simon reports here as a fault. It is
  replaced by checks over every flight in every sky of every level. `playbackPlaces.test.ts`
  now expects a dropped reply to pass by the kite under the load balancer, not by the
  cloud's centre.
- `tests/game/reset.test.ts` runs the sky view on a canvas that writes down every call: in
  each level, straight after a flight and straight after a change, the first frame after a
  reset must be, call for call, the frame of a level just opened.

**Addendum, 23 December 2026 (ADR 0062).** The crowds of Levels 4, 5, 6 and 12 have the same
showers now. A flight stays on show after a change, so an attacker inside is no longer a list
of the sky view's own but part of the last flight.

[edge]: https://aws.amazon.com/blogs/networking-and-content-delivery/amazon-cloudfront-delivering-millisecond-performance-to-global-audiences/
[ssm]: https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-getting-started-enable-ssh-connections.html
