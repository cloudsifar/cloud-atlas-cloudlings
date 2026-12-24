# 0063 — A booking needs the booking app, and Professor Oktas speaks up

**Context.** Simon, 24 December 2026, stuck on Level 12 from step 14, with the web ACL
attached, both its rules on, HTTPS on the listener and the routes in place:

> aoi mei and kaito delivered. anonymous cloudling was blocked. css and flood attacker got
> through. ... I am confused by why they were getting through on step 15 and by step 18 they
> weren't. I made just 2 changes: the SG for the bookings fleet and the seats.yukidako.jp
> being pointed at the ALB. So I have experimented further. If I set seats.yukidako.jp to
> point at preview distribution they both get through and are returned index.html from
> cloudfront. So the logic works. They are not sent the the alb so the acl never works. ...
> The problem here is that it was easy to miss. I think professor Oktas ought to tell the
> player to change a setting if 3 successive flights produce a failure. A side question I
> have: is the attacker's plan successful? They want to hide a script in the bookings form
> and flood the bookings.

His side question found the fault. The attackers' plan was not successful, and the game said
it was. The engine counted any answer as the answer a kite came for, so with `seats` leading
to the preview:

- the script "got in", though there was no form to put it in and nothing to keep it;
- the flood "got in", though the bookings never heard of it;
- and Aoi's booking was "delivered": she said "Booked! Row F, seats 11 and 12" and jumped for
  joy at having been sent index.html. She was the one who should have looked wrong, and the
  sky said all was well with her.

The first answer to him, earlier that night, blamed the web ACL's association. That was a real
fault (ADR 0044's addendum), not his. The same symptom had shown while testing it, red kites
answered by CloudFront, and was put down as a known quirk instead of being followed.

**Decision.**

1. **A booking is a form sent (`method: "POST"`), and a distribution takes GET and HEAD
   alone,** which is a CloudFront distribution's default ([AWS][methods]). Aoi's booking,
   Akane's, the crowd's and both attacks on the bookings carry it. Sent to the preview, they
   get 403 at the edge, and the trace asks whether that is where the address should lead. So
   Aoi droops, neither attacker has got in, and WAF, never reached, gets no credit: the step
   that asks for the web ACL to stop them does not pass.
2. **The back-soon page books nothing either.** A named kite sent there by a failover has not
   booked. The crowd's visits to it still count as visits to the page.
3. **The other way round, too.** `watch` leading to the load balancer no longer shows anyone
   the preview: the booking app has no such film (404), nor the preview's front page.
4. **A distribution answers on ports 80 and 443** ([AWS][ports]). The anonymous Cloudling's
   SSH, sent to one by the same mistake, used to report "I'm in!".
5. **Professor Oktas speaks up, unasked, as the third flight in a row with something wrong
   lands,** and after each one that follows until a flight goes right. He says what went
   wrong for one kite and names the setting to look at: "Three flights in a row with something
   wrong. Aoi's kite asked for seats.yukidako.jp, and was sent to yukidako-preview-distribution.
   Check where seats leads, on yukidako.jp's card." It is the same bubble as when he is asked
   (ADR 0047), closed the same ways, or by the next flight. He does this in every level, however
   he answers there: a player who has failed three times has earned more than a question.
6. **What is wrong is worked out, not written.** `src/game/advice.ts` compares the flight with
   the one the level's own solution would have at the same narrator's step. A kite sent to the
   wrong address comes first; then a visitor who got nothing, and the check that stopped them;
   then an attacker who got in, and the check that would have. Then the crowd's first minute
   worse than it should be, and frames lost in the night. A kite that got a failover page is
   followed to where its primary would have failed.
7. **The story's own failures don't count.** Many flights are meant to go wrong (Level 7 opens
   with three attackers getting in). A flight the narrator was waiting for starts the count
   again (`GameState.troubledFlights`), and so does Reset level.

**Consequences.**

- Level 12's Mei asks for `"/"`, the front page, as a value of its own (`object`), so that a
  kite wanting the preview's page is told apart from one wanting an application.
- Row 104 in `docs/SIMPLIFICATIONS.md`, and CloudFront's fact card: a distribution's allowed
  methods can be widened in AWS, and not here.
- Tests. `tests/engine/edge.test.ts` and `festival-night.test.ts` hold the AWS behaviour.
  `tests/game/advice.test.ts` plays Simon's case, and then takes every rule, route, record and
  removable cloud out of every level's solution, one at a time, and checks that he names what
  is missing. Doing that by eye first found seven kinds of wrong or vague advice; the test then
  found an eighth, a failover page hiding the security group behind it.
- `lastRun` and the objectives are judged as before. With `seats` leading to the preview, "every
  red kite gets nothing" is now met, which is true, and bookings still are not.

[methods]: https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/template-preconfigured-origin-settings.html
[ports]: https://aws.amazon.com/blogs/networking-and-content-delivery/charting-the-life-of-an-amazon-cloudfront-request/
