# 0054 — Kites fly as far as their connections: a prototype on Level 1

**Context.** Simon, 16 December 2026, asked for a better rain effect when an answer
reaches the Cloudlings, and redesigned what a kite means while doing so. A kite's height
shows where its connection ends. Visitors' kites stop at the load balancer (or a
CloudFront distribution), because a proxy ends the connection, and stay up there while
connected. Inside the VPC, traffic moves as droplets between the clouds. The load
balancer rains onto the Internet Gateway, which rains onto the horizon, and a second
later a shower falls on the Cloudlings who got an answer. The red Cloudling stays dry.
Kites whose connection never opens fall to the ground. When the attacker gets in, the
rain falls on everyone. "You can try animating this and I could maybe insert artefacts
to replace whatever image you conjure".

On the details he added:

- "The admin kite goes very high up to the session manager, then droplets or lightning
  between session manager and the ec2."
- "Rain should fall for each cloudling as soon as their own reply comes back. That is
  important as in later levels some cloudlings receive while others don't. We are going
  for a more accurate presentation."
- Data to and from the red kites gets its own colour inside the VPC: "grey instead of
  blue raindrops, a visual signifier".
- "For now let's just focus on one prototype level."

The rule matches AWS. An Application Load Balancer ends the client's connection and
makes its own to the target: "Because load balancers intercept traffic between clients
and servers, your server access logs only contain the IP address of the load balancer"
([X-Forwarded headers][xff]); "requests from multiple clients on multiple front-end
connections can be routed to a given target through a single backend connection"
([How ELB works][how]).

[xff]: https://docs.aws.amazon.com/elasticloadbalancing/latest/application/x-forwarded-headers.html
[how]: https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html

**Decision.** Playback gets a second style, `connections`, used by Level 1 alone
(`CONNECTION_PROTOTYPE` in `src/game/playback.ts`). Every other level keeps the
`carriers` style unchanged. The engine is untouched: this is drawing only.

1. **The kite carries the client's connection.** It flies to the first load balancer on
   its way and holds on there through every check made for the client: the security
   group, the listener and the choice of target. It hangs under the cloud, spread out by
   its Cloudling's place as a crowd's kites are (`holdUnder`). The marks for those checks
   are drawn at the cloud's centre, as in every other level, so they never land on one
   another.
2. **Droplets carry the load balancer's own connection.** From its outbound security
   group check on, the request travels to the instance as a short stream of teardrops,
   and the answer comes back the same way to its own kite. They are blue for a green
   kite's traffic and grey for a red kite's.
3. **The answer falls through the gateway.** From its kite, the answer leaves the public
   subnet by the edge nearest the Internet Gateway, where the network ACL lets it out.
   Then rain falls from the load balancer's underside through the gateway to the
   horizon. The delivery mark is drawn there. It is faint rain in the distance, in thin
   pale streaks with no whole drops, after Simon saw the first cut: "When the alb rains
   and the internet gateway rains it should be faint rain in the distance, as thin or
   thinner than the rain which the cloudlings receive in the foreground." The droplets
   between the instances and the load balancer stay as they are ("perfect").
4. **Each Cloudling's shower is its own.** A second after its own answer reaches the
   horizon (`SHOWER_DELAY`), rain falls on that Cloudling, in front of everything. The
   shower is a soft-edged column, faint over the sky and heaviest on the ground, with
   splashes at its feet. The Cloudling cheers in it until the run ends. Neighbours'
   showers run together. A Cloudling with no answer, like the red one, stays dry
   (`showerStrength`). The last shower lasts at least `SHOWER_LENGTH`.
5. **Connected kites stay up.** Once the run has landed, the green kites still fly at
   the load balancer, and kites that were stopped lie on the ground. Before, a delivered
   kite came back to its Cloudling's hand (ADR 0022). Now up means connected, and on the
   ground means no connection.
6. **Kites that never connect** (stopped at the gateway, a network ACL, the load
   balancer's security group, its listener or its choice of target) play as before: they
   bounce, tangle or drift, then fall.
7. **Sounds move with the pictures.** "Rain" plays as the answer starts to fall.
   "Delivered" and the cheer play when the Cloudling's shower starts.

**Not in the prototype, noted for later** (Simon, 16 December 2026):

- Session Manager: the operator's kite flies very high, to Session Manager's cloud, and
  droplets or lightning run between it and the instance (Level 9).
- An SSH session through a bastion host ends there: the kite stops at the bastion, with a
  second hop drawn on to the instance (Level 9, before Session Manager replaces the
  bastion).
- CloudFront ends the connection too (Level 12).
- A breach rains on everyone, and the red kite stays up.
- A red kite refused by S3 still flies to the bucket: "the red kite would still go the s3
  bucket when its trying to access without permission".
- Kites in crowd levels (Levels 4, 5, 6 and 12) already stay attached to the load
  balancer. Their rain is still the old short column.

**Consequences.**

- Level 1's run lasts about 10.4 seconds, not 8.1, so each Cloudling gets its shower and
  the last gets its full rain.
- A Cloudling's mood follows its shower, not its ending.
- The white burst on delivery is not drawn in the prototype, since the kite stays
  outside the cloud.
- Placeholder drawing only: the droplets, the falling rain, the shower and the splashes
  are drawn in code, ready for Simon's own artwork when he makes it.
- Tests: `tests/game/connectionPlayback.test.ts`. A film of the reference run, and stills
  of four mistakes (no inbound rule, an HTTP listener, no targets, SSH open), were
  checked in headless Chromium.

**Addendum, 23 December 2026 (ADR 0061).** No longer a prototype: every level plays this,
and the list above is done, bar the crowds' rain, which is still the old short column. An
attacker who gets in is the exception: its kite goes all the way in.
