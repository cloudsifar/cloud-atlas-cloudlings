# 0041 — Least privilege judges what a scene allows, not which rule decided

**Context.** Simon, 8 December 2026, playing Level 9: the least-privilege star asked him
to remove edge-acl's inbound rule 200 (ephemeral ports from 10.0.0.0/16), though the same
ACL allowed ephemeral ports from anywhere. "I think more broadly you need to investigate
overlapping rules and how they are resolved in the game logic." The investigation found
the engine evaluates every rule system as AWS does, but `scoring.ts` counted a rule as
needed only if it was the _first_ match for a friendly kite:

- **Network ACLs.** With his broad rule at 129, every reply matched 129 first, so 200 was
  "unneeded"; the reference solution numbers it 300, after 200, and earns the star. Both
  allow the same traffic. Worse, in Level 7 (no NAT gateway, nothing needs ephemeral ports
  from the internet), an extra "ephemeral from anywhere" numbered 300 was flagged, but
  numbered 150 it had rule 200 flagged instead, and removing 200 as told earned three stars
  with inbound ephemeral open to the internet.
- **Security groups.** AWS evaluates all of a resource's rules as one set; the engine
  named the first in list order, and scoring credited only that one. The same two rules
  listed the other way round reported the correct rule (from the load balancer's group) as
  unneeded, without saying which rule it meant.
- **IAM.** Two statements allowing `s3:Write` gave "allows s3:Write, which the
  application never uses".

On 8 December Simon chose all four proposed fixes: "Yes add all 4 proposed fixes and
change the scoring for the affected levels."

**Decision.**

1. **A rule is needed if it would let a friendly kite through on its own.** Each check
   records `TraceStep.allowedBy` beside `matched`: a network ACL's allow rules that match
   before the first matching deny; every matching rule of every security group on the
   resource; every allow statement of a role, or of a bucket policy, that applies. The
   trace still shows the first match, which is what a network ACL does
   ([network ACL rules](https://docs.aws.amazon.com/vpc/latest/userguide/nacl-rules.html)).
2. **"Too wide" is judged on everything a rule lets through.** The existing checks stay
   (all traffic; an address range where a group would do; a resource of `*`; a range
   where the S3 prefix list would do). New for network ACLs: a rule open to anywhere whose
   traffic all comes from (or goes to) inside the VPC should name the VPC's range. The
   two go together: the first alone would let Level 7's extra rule pass at any number.
3. **Every finding names its rule**, in words close to its card's: "SSH 22 from anywhere
   (0.0.0.0/0)", "rule 300 (HTTPS 443 from 198.51.100.0/24)", "s3:Delete on
   "photo-bucket"". It carries the rule structured too (`Finding.rule`).
4. **A rule that only repeats another is a tidy-up note, at no cost** (`tidy.ts`): a
   network ACL rule that is never reached because a lower-numbered rule covers it; the same
   security group rule or statement twice, or one inside a wider one. The star panel and
   the results list them under "Tidy-up (no star lost)". A note is left out while a
   finding names its rule or the rule covering it, so the wider rule is fixed first.

**Alternatives considered.**

- **Credit the narrowest rule that covers each kite.** It blames the broad rule in an
  overlap without a new breadth check, but "narrower" has no single order across group
  references, prefix lists, ranges and port options, and it would nudge a public load
  balancer towards allowing only the kites' own ranges.
- **A removal test: a rule is unneeded if removing it breaks nothing.** It flags both of
  two identical rules, and it would cost the star for a redundant narrow rule, which
  removes no permission. That was the confusion Simon met.
- **Silence about redundant rules.** The note keeps Level 7's lesson ("a deny after the
  allow is never read") where it shows up in his own rules.

**Consequences.**

- Levels 7 and 9 reward differently. Level 9 earns three stars with the broad inbound
  rule at any number (rule 200 then gets a note if it comes after it). Level 7 costs the
  star for ephemeral ports from anywhere at any number, and still does with rule 200
  removed. Every reference solution still earns three stars, with no findings and no
  notes (tests/levels/levels.test.ts).
- Finding texts changed wherever they name a rule; the tests that quote them were updated
  to the new words, with the same assertions.
- Notes are static, so they could also show on the cards while the player edits. Not
  done: the results are where findings already live.
- Tests: `tests/engine/overlapping-rules.test.ts` (every ordering of a group's rules and
  a role's statements gives the same findings; a network ACL's broad rule is judged the
  same before or after the narrow one), `tests/levels/overlappingRules.test.ts` (Levels 7
  and 9).
