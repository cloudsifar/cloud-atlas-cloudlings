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
