# The Cloudspotter cards' pictures

One for every card in `content/fact-cards.json`, named by the card's id: `<id>.webp`, 720 by 860, on a
transparent ground (the world map fills its own). The game draws the sky behind it, the frame and the
numbers in its corners (ADR 0074). A test fails if a card has no picture, or a picture no card.

All are made from Simon's original paintings at their full size: the clouds, the weather station, the
field guide, the kites, the Cloudlings and Professor Oktas. Nothing is warped: a painting is only scaled,
turned round, faded at a cut edge, or cropped by the edge of the card. The outlines of VPCs, subnets and
security groups are drawn as the game draws them.

**To replace one,** save a picture of that size over it, keeping the name. Leave the top left and bottom
right corners quiet: the card's number is there.

**Paintings to come** (prompts given on 30 December 2026). Until then these are stand-ins made from other
cards' paintings:

- the ten hidden cards of that day: `concept-shared-responsibility`, `concept-mfa`,
  `concept-least-privilege`, `concept-ephemeral-ports`, `traffic-mirroring`, `guardduty`, `aws-shield`,
  `s3-storage-classes`, `read-replicas`, `concept-six-pillars`;
- and `concept-stateful`, `direct-connect`, `site-to-site-vpn`, `transit-gateway`, `vpc-peering`,
  `route-table`, `cloudtrail`, `interface-endpoint`, `concept-cost`, `dead-letter-queue`.
