# 0071 — No victory before it is won, and a way out for sign-in

**Context.** Claude played Levels 5, 7, 8, 9, 10 and 11 through to the end on 29 December 2026, at
Simon's request, and reported what it found. Simon, the same day:

> Yes for level 10 make the fix a player requirement and another lesson for the player. Well done on
> identifying the other flaws. Declaring victory after a failed flight is especially bad. I have
> notice on level 5 we have Hannah and Joseph, and no identifier for the other 2. Call them Visitor
> A and Visitor B. In level 12 the anonymous cloudling should simply be called Anonymous. Later her
> name is revealed. I will think about the skyling obscuring the internet gateway. Leave it for now.
> Fix the other issues please. Your suggested fixes are all fine. Many of these require logical
> fixes or changes to level rules. You can execute those. The visual ones are trickier. if you can
> move labels for affectte levels then do. The level 5 visual glitch is peculiar. Let me know if you
> can diagnose the problem and arrive at a fix

**Decision: AWS.**

1. **The load balancer needs a way out to Cognito.** Once a visitor has signed in, an Application
   Load Balancer asks the user pool who they are, over a connection of its own: HTTPS 443, out
   through its security groups and its subnets' network ACLs. Without it the visitor gets an HTTP
   500 error ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html)).
   The game had left the journey out, and its scoring called the rule for it unnecessary: a player
   who knew AWS lost a star for being right. The engine now flies that journey
   (`docs/ENGINE.md`, section 20).
2. **It is Level 10's last lesson.** The load balancer's group starts with one way out, HTTP 80 to
   the app servers. Turning sign-in on stops the stranger, and the artists with her. A new step,
   `locked-out`, says that a journey is missing and that the kite's log shows where it stopped. A
   player who adds the rule before being told goes straight on.
3. **Level 11 starts with the rule,** since it carries on from Level 10's finished studio.

**Decision: what Professor Oktas may say.**

4. **He closes a level only after a flight that completed it.** Seven levels moved on to their
   last step after any flight. The step before it now waits for `level-complete`, says what is
   wrong after a flight that falls short (`notYet`), and the validator refuses a level that ends any
   other way. A flight that completed the level before the step began still counts, so nobody
   has to fly twice.
5. **Level 5's `configure` step waits for all three settings it asks for,** with a line for each.
   It used to move on while the maximum was still 2.
6. **Level 11's closing words count the player's own night** (`FRAME_FIGURES`). They used
   to say 479 thumbnails and one frame set aside, whatever the sky showed.
7. **Words that were wrong:** Level 10 spoke of a mount target in each zone, which two stars do not
   need. Level 9 said every rule named the old address, when two of the four do, and its log gave
   port 22 for a journey over Session Manager, which is HTTPS 443.

**Decision: what the player sees.**

8. **A kite's log opens where the kite stopped,** not at its first step, and its heading stays in
   view. The results' buttons stay in view as well, however long the results are: ADR 0070's extra
   paragraph had pushed them off the card in Levels 10 to 12.
9. **"Fly kites" stops pointing itself out** after a flight that fell short. The next thing to do is
   to read the log.
10. **Level 5's streaks and dots.** Two separate faults:
    - The gold rays that mark a change stood on a circle as wide as the cloud's longest side. Round
      a cloud of ordinary shape that is close to its edge; round the 620-pixel fleet it threw them
      far across the sky. They now follow the cloud's own edge.
    - The blue dots are the crowd's traffic. Their place along the road is a remainder of the
      flight's clock, and a landed flight's clock reads Infinity, which has no remainder. Each road's
      dots were drawn one on top of another at its end. They are now drawn only while kites fly.
11. **Captions keep clear of one another.** The frame that points at a cloud goes round its name;
    what stopped a kite is written in the first clear place; the VPC's address range moves along its
    edge when another caption is on its line. Where nothing is in the way, all stay where they were.
12. **Level 11's night is a night,** with Simon's painting of Tokyo by night. Dark captions could not
    be read on it, so after dark they are pale with a dark edge. This applies to Level 12 too.
13. **The top band takes a role dropped anywhere along it.** It used to end where the VPC does.
14. **Names.** Level 5's two crowd members are Visitor A and Visitor B. Level 12's hooded visitor is
    "Anonymous" until she buys her ticket and turns out to be Akane.

**Left as they are.** The skyline still hides Level 11's Internet Gateway in places: Simon is
thinking about it. Level 5's other named visitor is Jonas in the game, and stays so.

**Consequences.**

- Level 10 has seven steps and takes one more flight.
- Stars already earned in Level 10 are kept: the game saves stars, not skies.
- `tests/engine/sign-in.test.ts` covers the journey; `tests/game/lastWords.test.ts` holds every
  level to rule 4; `tests/game/crowdDay.test.ts` and `tests/game/sharedGround.test.ts` play the two
  changed levels; `tests/game/legible.test.ts` covers what is drawn. Each drawing fault was put back
  in turn to see its test fail.

**Addendum, the same evening: the numbered marks.** Simon, on Level 7: "if I click camilla it shows the
number 13 in private subnet B, however the traffic event was actually in public subnet B if you look at
her logs." Each mark was nudged by its number alone, to keep it off its neighbours. That slid check 13
off its subnet's fence and next door, and put it exactly on top of check 7; 14 hid 2, and 6 hid 3. The
marks of a journey the player follows are now placed together (`src/game/marks.ts`): a subnet's check
inside that subnet, checks made one after another at the same cloud in a row, and no mark over another.
`tests/game/marks.test.ts` holds every journey in every level to it. What stopped a kite nobody has
clicked is still marked at the fence, where it was stopped.
