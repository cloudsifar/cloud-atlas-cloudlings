# 0043 — Trusted Advisor's report says what the level offers of its advice

**Context.** Simon, 9 December 2026, on Level 4's step 10 ("Make every check green"):
"Two of those suggest autoscaling fixes but there is no autoscaling option in the menus
and the alb is locked on this level." The report gave each check's recommended action as
AWS words it. Two of Level 4's three fixes were not in that advice, or not on its own:

- **Low utilization Amazon EC2 instances.** AWS recommends stopping or terminating idle
  instances, or scaling their number with Auto Scaling. Level 4 offers neither: the fair
  needs both upload servers, and there is no Auto Scaling until Level 5. The level's fix,
  a smaller size, was not mentioned.
- **Amazon EC2 Availability Zone Balance.** AWS recommends launching instances in the
  other zones yourself, or letting Auto Scaling do it. Only the first is open, and the
  game's way of doing it, dragging a server into the other zone's private subnet, was not
  said.

The hint ladder ("each check that isn't green says what it found, and what AWS
recommends") pointed at the same advice, so it led to the same dead end.

**Decision.**

1. **AWS's advice stays whole,** and Low utilization's gains a smaller size: "Manage the
   number and size of your instances: stop or terminate those with low utilization, scale
   how many there are with Auto Scaling, or choose a smaller size." The check's own
   description says "you can often lower your costs by managing the number and size of
   your instances", and the Cost Optimization Hub check that AWS recommends in its place
   includes Rightsize, "Move to a smaller EC2 instance type".
2. **A level can say what it offers of that advice,** in a note shown under it while the
   check isn't green, after "In this level:" (`Level.advisorNotes`, by check id). Level 4's
   two notes say there is no Auto Scaling yet, that the fair needs both servers so their
   size is what can change, and that a server is placed in the other zone by dragging it
   into that zone's private subnet. That note adds that on AWS you would launch a new
   instance there, since an instance can't change zones (SIMPLIFICATIONS row 103).
3. **Step 12's "Trusted Advisor named the tool, Auto Scaling"** stays true: the report
   still names it, now as the tool that comes later.

**Alternatives considered.**

- **Leave Auto Scaling out of Level 4's report.** Simpler to read, but the report would no
  longer say what AWS recommends, and step 12's link to Level 5 would go.
- **Offer Auto Scaling in Level 4.** It is Level 5's subject, and Level 4's servers are
  fixed by design: the lesson is measuring, then sizing and placing what you have.
- **Let a level rewrite a check's advice.** The report would stop being AWS's words, and
  nothing would mark where the game had changed them.

**Consequences.**

- The notes are written per level, so a later level with Trusted Advisor must write its
  own. A test fails if a Trusted Advisor level without Auto Scaling leaves a check that
  names it without a note, or if its servers can't be removed and the low-utilization note
  doesn't name their size.
- Tests: `tests/ui/advisorAdvice.test.ts` (the notes, when they show, and that they name
  only what the reference solution does); `tests/engine/advisor.test.ts` (each check's
  advice names AWS's remedies); `tests/levels/levels.test.ts` (validation).
- Sources: [cost optimization checks](https://docs.aws.amazon.com/awssupport/latest/user/cost-optimization-checks.html),
  [fault tolerance checks](https://docs.aws.amazon.com/awssupport/latest/user/fault-tolerance-checks.html),
  [Cost Optimization Hub's strategies](https://docs.aws.amazon.com/cost-management/latest/userguide/coh-optimization-strategies.html),
  [moving an instance to another subnet or zone](https://docs.aws.amazon.com/systems-manager-automation-runbooks/latest/userguide/automation-awssupport-copyec2instance.html).
