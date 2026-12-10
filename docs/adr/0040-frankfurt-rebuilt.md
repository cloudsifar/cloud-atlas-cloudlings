# 0040 — Frankfurt rebuilt: Level 4 measured, and a cast for Levels 5 and 6

**Context.** Simon, 6 December 2026, after playing all twelve levels: Level 4 "is
incredibly thin" (two reading steps, then two clicks), because Levels 1–5 were built in
one block, while 6–12 were built with him one at a time. "I do want to make the Frankfurt
chapter more substantial with its own German identity." He liked the outline in
`docs/LEVEL_PLANS.md` ("Frankfurt rebuilt"): CloudWatch first met here, "the trusted
advisor report is a great idea. For a practitioner level guide that's quite an important
inclusion", both optional beats (the bridge to Level 6's zones, and the hooded Cloudling
at the NAT Gateway's public address), the cast Lena, Felix, Hannah and Jonas, and the
title Skyway. On guidance: narration may teach at length; explicit instructions fade by
Level 10; hints must always lead to the answer; every player should be able to earn three
stars. On 7 December: "Ok now implement all of the plans just discussed as well as the
restructuring of levels 4 -6 with the new identity."

**Decision.**

1. **The level, in twelve steps.** Frankfurt am Main a week before the Mainufer Book Fair:
   - three reading steps: the Region and its zones, why the fair builds here (EU data,
     nearness, price), and the week of uploads (Lena, children's book publisher from
     Leipzig; Felix, poet with a small press in Hamburg);
   - the first flight: CloudWatch's dial reads 10% (two large servers have room for 40
     kites, four come), coins fall at the NAT Gateway for each four uploads it carries,
     and the hooded Cloudling aims at the NAT Gateway's public address and is refused;
   - two steps on what the flight showed, and the one-way door;
   - the skyway, as a goal: a private road to S3, every upload still landing;
   - the gateway endpoint explained; then Trusted Advisor;
   - the report, as a goal: every check green;
   - the hooded Cloudling's second try: with the NAT Gateway gone, the bucket itself,
     refused by Block Public Access; then the wrap, pointing at Auto Scaling.
2. **Trusted Advisor's real colours.** The plan had Inactive NAT Gateways and Low
   utilization Amazon EC2 instances red. AWS's check reference says both are yellow
   (investigation recommended); only Amazon EC2 Availability Zone Balance is red with
   every instance in one zone. An objective of "no red check" would have dropped two of
   the report's three fixes, so the objective is **every check green**. The third star
   asks for a running cost of 10 coins or less: two medium servers clear the report (20%
   CPU) but cost 13, and the star's shortfall says where the coins go.
3. **The four checks** (`src/engine/advisor.ts`) run on the scene and the last flight,
   under their real names, with AWS's recommended actions in brief. Low utilization is
   now a legacy check (AWS recommends its Cost Optimization Hub check, which needs an
   opt-in); it stays for its name, which Cloud Practitioner guides use, and both facts are
   on the fact card. A minute of the flight stands for a day (SIMPLIFICATIONS 96–101).
4. **A steady crowd** of four exhibitors' uploads a minute for eight minutes, a day
   each, every upload storing its file in the bucket (`crowd.backendCall`). Lena and Felix
   are among them. Its CPU is what Trusted Advisor reads.
5. **The NAT Gateway's data charge** is a coin for every four connections it carried in
   the last flight, shown in the running cost panel beside the hourly figure, and drawn
   as coins falling at the gateway. The plan counted it in the third star; it isn't, as
   an hourly figure and a flight's charge don't add, and the star can't be met with a
   NAT Gateway anyway (8 + 4 coins an hour already exceed 10).
6. **The level finishes at the second try.** Its fourth objective, "When the hooded
   Cloudling goes for the covers, the bucket turns him away", is met only when Block
   Public Access stops him, which needs his turn at the second-try step: as in Level 10,
   the results wait for the story (PROGRESS, Known issues).
7. **The sky.**
   - During the crowd's flight the hooded Cloudling flies his own journey
     (`flyOutsideCrowd`); before, a red Cloudling outside a crowd only held his kite.
   - The uploads' road is drawn: dots from the servers out through the NAT Gateway and
     the Internet Gateway to the bucket, or along the skyway once there is one.
   - With a weather station in the level, a lone bucket is drawn short at the top of the
     S3 column, as Level 12's is, so the station's readout stays clear of it
     (`SkyExtras` in `layout.ts`).
8. **The controls.** An instance size dropdown on the upload servers' cards
   (`resizableIds`), each option with its room and its cost, and a note that in AWS an
   instance is stopped to change its type. The servers can be dragged between private
   subnets, and the NAT Gateway removed. A Trusted Advisor section in the side panel
   lists each check with a mark that differs in shape and colour (✔ ▲ ■) and its status
   in words; its report opens beside it.
9. **The engine** gains a kite aimed at a NAT Gateway's public address (refused at the
   gateway; no security group step, since a NAT gateway has none), a count of what each
   NAT Gateway carries per crowd tick, and the advisor predicate
   (`advisor-checks-at-least`). A red kite aimed at a cloud that's gone (Level 4's NAT
   Gateway, Level 9's probe before the bastion host) now finds "nothing there to reach".
   THREATS.md and its level test admit a NAT Gateway's public address as a target, and a
   kite may aim first at a removable cloud of the starting sky.
10. **Fact cards.** New: Regions and Availability Zones, and Trusted Advisor. Updated:
    CloudWatch (first met here), NAT Gateway (its own public address, no security group,
    its data charge, the inactive check), cost (right sizing), and EC2 instance (its size;
    a bastion host is the one with a public address, which the card had wrong).
11. **Levels 5 and 6 carry the chapter on**, with the same AWS lessons and checks:
    - **Level 5, Crowd Day.** Hannah (a visitor from Sachsenhausen) and Jonas (a student
      from Mainz) are named in the crowd, which queues for Lena's signing in Hall 3. The
      opening step says the small servers are the size the upload servers needed, and
      fits the narrator's box now (it was a character over). The task step recalls
      Trusted Advisor's warning about idle instances, and the tool it named. Configuring
      the fleet is stated as requirements: average CPU near 50%, an instance in each zone
      at all times, room for all forty Cloudlings. The objective's hint gives the numbers
      (two, sixteen, 50%). The Auto Scaling group is new, so placing it, attaching it and
      the idea of target tracking stay explained.
    - **Level 6, Storm Front.** Day three: Lena checks the bookings for her signing,
      Hannah and Jonas theirs. Spreading the fleet across zones is the second time the
      player spreads across zones (the first was an upload server in Level 4), so its
      step is a goal, without the pulse on the subnet boxes. Chaining the database's
      security group to the app tier is the second time for chaining (the first was Level
      2), so it is a goal too. Multi-AZ is new and stays explained. The objectives' hints
      still lead to the answer.

**Alternatives considered.**

- **"No red check" as the objective,** as planned. Rejected for the colours above.
- **The newer Cost Optimization Hub check** in place of Low utilization. It needs an
  opt-in and Compute Optimizer, and its name tells a learner less.
- **Two flights a step,** named kites first and the crowd after, to show the red
  Cloudling's journey. Rejected: one flight with him flying beside the crowd shows both.
- **Letting the level finish on the report's flight.** It would open the results before
  the hooded Cloudling's second try, the chapter's security beat.

**Consequences.**

- Level 4 has a weather station now: the tests that list those levels include it, and the
  surge and wave validation tests pick Level 5's crowd by its waves.
- Levels 5 and 6 lean on Level 4: CloudWatch is met, a small instance's room for five
  kites is known, and Trusted Advisor has named Auto Scaling. A name that comes back is
  the same Cloudling, with the same role (tests/game/names.test.ts).
- To verify by a person: whether twelve steps read well, the coins and the road in the
  sky, the report's wording, and whether "every check green" with the cost star beside
  it is clear (PROGRESS, "Not verified").

**Superseded in part by ADR 0042 (9 December 2026).** Level 4's bucket spans the full
height of its column again, and CloudWatch's readout moved onto a board beside the
station's post.

**Extended by ADR 0046 (10 December 2026).** Felix comes back in Level 6 in the anonymous
regular's place, so all four of the chapter's Cloudlings are there. He checks his reading
two minutes after AZ a fails, and Lena, Hannah and Jonas fly before the storm.
