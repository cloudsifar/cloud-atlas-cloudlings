# 0067 — Everyone's own kite, and the rest of the painted art

**Context.** Simon, 24 December 2026:

> I want to generate 6 different types of green kite, so maybe they can go across two sheets.
> I don't want the cloudlings to be carrying all identical kites. Shapes can alter, shade can
> alter (although we have discovered you can do that easily in code), and trailing ribbon can
> alter. Also some can have patterns but still be recognisable green kites. Suggest a starred
> kite for US, a kite with some sort of teutonic symbol for Frankfurt, a literal brazilian flag
> kite since its already green, and a white spot with white radiating beams for japan. [...]
> Also want 3 types of red flag, all different birds of prey. One can be a red bird of prey on a
> black diamond.

That evening he painted them, with the lightning, the smoke, the standby's wisp, the network
ACL's ribbon, the plane, the world map, two more poses for Professor Oktas and the Field Guide's
cover. The glass jar and pipe of the same evening are ADR 0068's.

**Decision.**

1. **A kite is somebody's.** `src/game/kites.ts` says whose is whose, by the Cloudling's look,
   so everyone has the same kite in every level they are in. On any one lawn exactly one friend
   flies the Region's, and no two friends fly the same shape.
2. **Only attackers' kites are birds.** All three are, and nobody else's is; the operator's is a
   box. So the sides can be told apart by shape, without colour. Frankfurt's symbol is an oak
   leaf, not an eagle, for this reason.
3. **The six plain ones come in three shades** (`"colours": ["fern", "mint"]`, as the crowd's
   clothes do, ADR 0066), dyed by hue so that a pattern's white and the ink are untouched. A
   crowd's kites are dealt out as its people are, the furthest double first, among them the
   Region's; and each is a little larger or smaller than the next.
4. **A kite is turned with its Cloudling** (ADR 0065), but for Brazil's, whose motto would read
   backwards (`oneWay`).
5. **What happens to a kite is drawn over it.** The ribbon and the net that catch it are drawn in
   code over its flying picture. Only an attacker's has a second picture, wrecked.
6. **The load balancer's name is drawn over the kites that hold on to it** where a WAF net leaves
   it no room below the cloud, and kites hold on 12 pixels higher elsewhere: painted kites have
   tails, which hung over the name.
7. **The cities are pinned to the painted map by hand** (`PAINTED_PLACES` in
   `src/game/segue.ts`). It is no known projection. The placeholder, which is, keeps its own
   sums for as long as the painting has not loaded. The route, the names and the title have a
   halo of paper, since the sea is a deep blue.
8. **Professor Oktas has three poses:** a finger raised when there is only something to read,
   pointing up at the sky when it is the player's turn (a change or a flight), and thumbs up once
   the level is done.
9. **The Field Guide's cover is beside "What you learned"** in a level's results, as the Field
   Guide is not built yet.
10. **The lightning was given its ink outline here**, dark indigo with a blue glow. It was painted
    without one, and white on Frankfurt's pale sky it hardly showed.
11. **The network ACL's ribbon is drawn at half its painted thickness**, or a little over when a
    custom ACL is on a subnet. At full size it read as ship's rope and was the heaviest thing in
    the sky.

**Consequences.**

- 29 kite pictures (126 kB) and ten others; with ADR 0068's four, 1.1 MB, half of it the map.
- Every picture the game shows is now Simon's but for the wind, the VPC's dashed border, the
  Availability Zones' divider, the role's thread, the KMS ring and the padlock, which are lines
  and look right as lines. `tokyo-dusk` is optional and still open.
- `tests/game/kites.test.ts`, `tests/game/segue.test.ts` and `tests/ui/professorPose.test.ts`.
  The tests' record of what is drawn now follows `save` and `restore`: until a kite was painted
  and turned, nothing had shown that it didn't.

**Addendum, 24 December 2026, late.** The map's colours were much stronger than anything else in
the game, and Simon made a less saturated version of the same painting, which replaces it. The two
were compared round each city: nothing had moved, so `PAINTED_PLACES` stands. The halos stay, since
the sea is still dark.
