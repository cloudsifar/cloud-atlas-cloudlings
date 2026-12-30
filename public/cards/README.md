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

**Made from other cards' paintings, and the first to repaint:** `route-table` (Route 53's signpost),
`transit-gateway`, `vpc-peering`, `site-to-site-vpn`, `direct-connect`, `concept-cost`,
`concept-spot`, `interface-endpoint`, `cloudtrail` (the field guide), `dead-letter-queue`.
