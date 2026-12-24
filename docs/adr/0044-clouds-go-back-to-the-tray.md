# 0044 — A cloud can be dragged back to the tray, and goes back as it started

**Context.** Simon, 9 December 2026: "On level 4 when I remove the nat gateway from the
sky I want to be able to pick it up and drop it back on the side panel. right now my
only option is to click 'remove'. i want to provide that option to other levels too.
Things which have been added can be removed. If you remove them from the sky then they
lose whatever settings you have configured and return to their defaults that were in
place at the start of the level."

Until now a cloud left the sky only from its card's "Remove from the sky" button. A
cloud from the palette went back to the tray; one from the starting sky that the level
lets the player remove (Level 4's NAT Gateway, Level 5's two servers) was gone, with no
way to put it back but Undo or Reset.

**Decision.**

1. **Drag it onto the tray.** A press on a cloud the player may take out (placed from the
   palette, or listed in `removableIds`, and not locked) becomes a drag, like a press on
   a cloud that moves between subnets. While it is dragged, the tray on the left lights
   up in the blue "over here" and says what letting go there does; over the tray, the
   outline turns solid. Let go over the tray and the cloud comes out of the sky. A cloud
   that moves (the NAT Gateway, a server) still moves if let go over a subnet of its
   band; one that doesn't (an Internet Gateway, a bucket) drifts back from anywhere but
   the tray, and its note says where the tray is.
2. **The tray holds it as it started.** The tray is the palette plus each removable cloud
   of the starting sky once it is out of the sky, as it was at the start of the level,
   with the security groups it wore (`trayEntries`, `inTray`). A palette cloud already
   went back in with the palette's settings. Either way, what the player set on it is
   gone, and the message says so: "The NAT Gateway is back in the tray, with its
   settings from the start of the level."
3. **The cloud alone comes back.** What pointed at it, a route to the NAT Gateway or a
   load balancer's targets, was taken away with it (`removeResource`) and stays gone. On
   AWS a replacement NAT gateway has a new ID, and the route has to be pointed at it
   again.
4. **Same rules either way.** A drop on the tray asks the level's warning first, on the
   cloud's card (Level 1's load balancer and gateway), and a cloud that can't go yet (a
   key still encrypting, a file system still mounted) drifts back and says why, in the
   words its card uses. The card keeps its button, the keyboard's way out, with a line
   under it about the tray.
5. **Undo is still Undo.** It puts the cloud back as it was just before, settings and all.

**Alternatives considered.**

- **Keep the settings a cloud had when it left.** Simon asked for the opposite, and a
  fresh start is what makes taking a cloud out worth doing.
- **Restore what pointed at it** (the route to the NAT Gateway). The tray holds clouds,
  not the sky around them; Undo already restores everything.
- **Drop onto the objectives panel, on the right.** The tray is where clouds come from,
  so it is where one goes back to.

Simon confirmed both readings the same evening: the tray on the left is the panel he
meant, and what pointed at a cloud stays gone when it is put back.

**Consequences.**

- Level 4's tray, empty at the start ("Nothing to add in this level"), shows the NAT
  Gateway once it is out. Level 5's shows a server once the player takes it out to make
  room for the Auto Scaling group.
- `removableIds` must name clouds of the starting sky and not palette ids, so a cloud has
  one place in the tray (validation).
- Level 4's last hint mentions the drag.
- Tests: `tests/levels/tray.test.ts` (what the tray holds, and what comes back),
  `tests/game/trayDrag.test.ts` (what a press and a drop do, on Level 4's and Level 1's
  layouts), `tests/ui/tray.test.ts` (the tray's note and what the player is told),
  `tests/levels/levels.test.ts` (validation).

**Note (10 December 2026, ADR 0048).** A security group the cloud wore stays in the sky,
with its rules, when a rule in another group names it, as on AWS, which refuses to
delete a referenced group: Level 1's `alb-sg`, which `ec2-app-sg` names, and Level 12's
`bookings-alb-sg`, which the fleet's group names. The message says so after its usual
words: "Its security group, alb-sg, stays in the sky with its rules: a rule in
ec2-app-sg names it." Put back, the cloud wears that group again.

**Addendum, 24 December 2026.** A load balancer taken out left its web ACL protecting
nothing, and put back, it was not protected again: a web ACL was associated only as it was
itself dropped in. The same went for a web ACL dropped in first. Either way it hung under the
load balancer looking just as it should, only a line on its card said otherwise, and Level
12's step 14 could not be passed (Simon: "All settings appear correct but two red kites are
still getting through"). Now whichever of the two is dropped in second makes the association
(`placeFromPalette`), and the web ACL keeps its rules.
