# 0065 — Everyone faces the middle

**Context.** Simon, 24 December 2026:

> Work out where the middle of the ground/sky is. Every cloudling standing to the right of
> centre is reversed, facing the other way. The only character I think this might affect is
> the German carrying Frankfurt Today, so make sure he is always on the left hand side. This
> means most red kite cloudlings face the other way, making them more confrontational. The
> reversal applies to all of their poses.

Every sheet is painted facing right, with the string in the hand on that side, so everybody in
every level looked the same way, the attackers at nobody.

**Decision.**

1. **The middle is x 640**, halfway between the panels (`SKY_MIDDLE` in `src/game/layout.ts`).
   Of the seven places to stand, 0 to 3 are to its left, the last by 14 pixels, and 4 to 6 to
   its right.
2. **Whoever stands right of it is turned left to right, in every pose** (`facesLeft`): the
   named, the hostile and a crowd's anonymous Cloudlings. The code turns the picture about its
   feet, so there is one picture for both ways. Moving a Cloudling in a level's file turns it.
3. **What belongs to the hand goes with it**: the string, the waiting kite, and the kite that
   has fallen, been stamped on or snapped off (`kiteSide`).
4. **The flat-cap visitor is always on the left.** All 109 pictures were looked at: his
   newspaper is the only thing with words on it. His entries are marked `"oneWay": true`, and
   a crowd deals a look marked so only to places left of the middle. So he is never turned and
   his paper always reads. No level places him by hand; a test would catch one that stood him
   on the right.
5. **The face in a speech bubble is turned too, and is at the bubble's right end.** Turned and
   left where it was, it would have looked out of the bubble, away from its words and from the
   Cloudling's own direction. It is also nearer its pointer there when the bubble stands beside
   a log (ADR 0064).
6. **A flood's extra kites climb above its hand until they fly.** In Level 7 the two attackers
   either side of the middle now face each other, and the flock, spread round its kite, covered
   the other one's kite and its own flyer's arm.

**Consequences.**

- In Level 7 the attacker with the range of ports (place 1) and the one with the script
  (place 3) stand on the left, and still face right. In Level 12 Akane does, at place 3. Every
  other attacker is on the right and faces the visitors.
- Someone in a crowd faces the way of the place they stand at while walking to it and from it.
  Everyone comes in from the nearer edge, so nobody crosses the middle.
- The next sheets are painted as before: facing right, the string in the hand on that side.
  Anything with words on it needs `"oneWay": true`.
- `tests/game/facing.test.ts` draws every level at its opening, at each step that changes who
  is on the ground, and at its end, before a flight and after: everyone is turned exactly when
  right of the middle. It follows the crowds with the flat-cap visitor through a whole flight.
