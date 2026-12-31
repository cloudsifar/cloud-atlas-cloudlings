# 0074 — Cards to collect

**Context.** The 54 fact cards opened as small windows of text, and a level's results listed them in
full. Simon, 30 December 2026:

> I want the cloudspotter cards to become collectible features. Some cloudspotter cards are only
> accessible within the text of other cards, so players have to read thoroughly and go in search of
> them.

And, asked whether the deck should be open from the start, as it was planned on 27 November:

> No I think keep the deck closed from the start. The purpose of the game is to educate, but I do want
> people to play it and to have a reward for playing it.
>
> I want the cloudspotter cards to resemble an actual deck of cards in the menu. They can sit bottom
> right next to the menu screen for level 12. In the game I want cards to have 2 sides and they rotate
> when a player taps clicks them. On one side is a large icon [...] There is a slight cheat in that all
> of the cards are conventional playing card side, however when you flip them over you get a long body
> of text, sometimes so long you have to scroll. It's a compromise but I would rather have more
> information than try to condense it onto one playing card.

**Decision.**

1. **A card is a playing card with two sides** (`src/ui/cardView.ts`), five by seven with rounded
   corners: a picture and a name on one, the words on the other. A click turns it over. With reduced
   motion it changes sides without turning. It is drawn over everything and outside the panels'
   redraws, so it keeps its side and its place.
2. **Every card has a picture,** 720 by 860, in `public/cards/`, made from Simon's original paintings.
   They replace the 20-pixel picture some cards had beside their titles. Each is loaded when its card is
   shown.
3. **Opening a card collects it.** Not reading to its end: the game can't tell reading from scrolling.
   Collected cards are kept beside the stars, and Reset progress clears both.
4. **A new card opens picture side up; one the player has opens on its words** when it is met in play,
   because they came to read it. In the deck, always the picture.
5. **Finishing a level offers its cards.** The results show them as small cards to open, in place of
   their full text. So no card that isn't hidden can be missed for good.
6. **Hidden cards** are found in two ways only, and are worked out from the content (`src/levels/deck.ts`),
   not marked by hand:
   - in the words of another card, `[phrase](card:id)`, as narration has had since ADR 0011. The link
     sits below what shows before scrolling, and a test holds it there;
   - in a Cloudling's log, under one step of it, by a level's `logCards`.
7. **Six new cards, all hidden.** VPC peering, Transit Gateway, Site-to-Site VPN and Direct Connect make a
   trail from the VPC card, each named on the last. "Stateful and stateless" is in Camila's log in Level
   7, at the last network ACL her reply passes. "HTTP status codes" is in the log of Level 12's first
   attacker, at the web ACL that answers 403. That is 60; ten more are proposed.
8. **The deck is a pile of cards at the bottom right of the menu** (`src/ui/deck.ts`). Spread out, a card
   not yet found is grey. It says which level has it; a hidden one is unnamed, and says only what kind
   of place to look in.
9. **A test follows every link from the levels** and fails if any card can't be reached, since that would
   make the deck impossible to complete.

**Consequences.** The deck no longer serves for revision before playing. The AWS documentation for each
card is still linked from it, and a level's cards come with the level. A player who had finished levels
before this starts with an empty deck, and fills it from the results of a level played again, or by
opening the cards in play.

**Sources for the new cards.**
[How VPC peering connections work](https://docs.aws.amazon.com/vpc/latest/peering/vpc-peering-basics.html).
[What is AWS Transit Gateway?](https://docs.aws.amazon.com/vpc/latest/tgw/what-is-transit-gateway.html)
[How AWS Site-to-Site VPN works](https://docs.aws.amazon.com/vpn/latest/s2svpn/how_it_works.html).
[Encryption in AWS Direct Connect](https://docs.aws.amazon.com/directconnect/latest/UserGuide/encryption-in-transit.html).
[Security group connection tracking](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/security-group-connection-tracking.html).
[Troubleshoot your Application Load Balancers](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html).

## Addendum: ten more hidden cards, and more places to hide them (30 December 2026)

Simon:

> I'm tempted to add all 10. Need to think carefully about where to hide them. Maybe some could go in
> level summaries while others could go in Oktas speeches. I would also hide a few inside the hints at
> the end of a level. [...] Maybe hide a card inside the third hint. Even when the player solves the
> level there are still things for them to look at and read. It gives extra purpose to the keep "keep
> building" option if the player knows there are hidden cards to find.

1. **Three new hiding places:** the third hint of an objective (`nearAnswer`), a line more under "What
   you learned" in the results (`footnote`), and what Professor Oktas adds for a player who has all
   three stars and keeps building (`aside`).
2. **Each card is where its question comes up,** and is linked in one place only. Every level hides one
   at least, so there is always something to stay for. (Level 11 had none until that evening, when Simon
   asked for "Loose coupling" there. It is in Kaito's log, where the bucket takes his frame and his kite
   turns for home without waiting for a thumbnail.)
3. **Nothing hidden is needed to finish a level.** A link sits on words that would be there without it, or
   after the advice, never in place of it.
4. **The results say how many cards the level still hides,** not where. The deck gives the clue. One that is found
   joins the cards the level offers, in the order they are found (`cardsFromLevel`, 31 December).
5. **A hint stays on offer once the level is done.** A met objective used to lose its Hint button, which
   would have shut the card away from the players who had solved it best.
6. **Every one can be reached whatever way a player gets there.** The aside is said on keeping building
   and on every flight after that, however the third star was won; the tests play every level both ways.

| Card                            | Where                                       |
| ------------------------------- | ------------------------------------------- |
| Least privilege                 | third hint, Level 2, on the security groups |
| S3 storage classes              | Professor Oktas's aside, Level 3            |
| The six pillars                 | results, Level 4                            |
| AWS Shield                      | Professor Oktas's aside, Level 5            |
| Read replicas                   | third hint, Level 6, on the failover        |
| Traffic Mirroring               | the VPC Flow Logs card (Level 7)            |
| The shared responsibility model | results, Level 8                            |
| Amazon GuardDuty                | the CloudTrail card (Level 8)               |
| Ephemeral ports                 | third hint, Level 9, on the session         |
| Multi-factor authentication     | Professor Oktas's aside, Level 10           |

Level 11's second, "Serverless compute", is on the Lambda card. It was the seventy-second, and Simon's number:
his card book will have nine slots to a page, so the deck grows nine cards at a time.

Their pictures were stand-ins for a few hours, until Simon painted twenty cards of their own the same day:
these ten, and ten that had been put together from other cards' paintings. Several say what the text says.
In VPC peering the cable passes by both gates; in Traffic Mirroring the tagged kite flies on while its
reflection goes from mirror to mirror to another server.

The same night Simon set a least length: "Every card should at minimum have enough text to fill the back of the
card." A test holds every card to it.

**Sources.** [AWS Shield](https://docs.aws.amazon.com/waf/latest/developerguide/ddos-overview.html).
[GuardDuty](https://docs.aws.amazon.com/guardduty/latest/ug/what-is-guardduty.html).
[S3 storage classes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/storage-class-intro.html).
[Read replicas](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ReadRepl.html).
[Traffic Mirroring](https://docs.aws.amazon.com/vpc/latest/mirroring/what-is-traffic-mirroring.html).
[MFA for the root user](https://docs.aws.amazon.com/IAM/latest/UserGuide/enable-mfa-for-root.html).
[IAM best practices](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html).
[The six pillars](https://docs.aws.amazon.com/wellarchitected/latest/framework/workloads.html).
[Ephemeral ports](https://docs.aws.amazon.com/vpc/latest/userguide/nacl-ephemeral-ports.html).
[Shared responsibility](https://docs.aws.amazon.com/wellarchitected/latest/security-pillar/shared-responsibility.html).
