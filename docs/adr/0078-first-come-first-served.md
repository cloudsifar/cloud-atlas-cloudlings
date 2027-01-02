# 0078 — First come, first served, and it rains for as long as a kite is connected

**Context.** Simon, 2 January 2027, on the first flight of Level 5:

> The opening of level 5 is a little chaotic. The main characters fly their kites and are successful, then
> more arrive and they get through, then as the crowd swells they are disappointed and leave. During the
> sequence successful kites come down then go up again, and there are bursts of rain, then a deluge then a
> dribble then a deluge. It's not as clear as I would like. I think that successful kites should remain up.
> They have a connection so the data is flowing. As others arrive and connect successfully the flow
> increases - more deluge to maximum capacity. When yet more arrive their kites are turned away but the
> deluge continues for the crowd whose kites have connected. As they disconnect and leave the rain becomes
> less intense. When its just the 4 we start with there is a steady shower which eventually stops before we
> reach step 2.

The engine was right: room for ten, and ten answered every minute. The picture was not. The engine counts
how many kites are answered and not whose, and the sky dealt the failures out afresh each minute, evenly
through the crowd. So one of the first four lost its place at minute 6 and had it back at minute 18. And each
answered Cloudling had a shower of 2.4 seconds in every 7.2 (ADR 0062), on a clock that started with its own
answer. Ten such clocks drifted in and out of step.

**Decision.**

1. **First come, first served** (`fateOf`, `settle` in `src/game/crowdPlayback.ts`). Whoever was answered last
   minute is answered this minute, as long as the engine's count allows. Room that is left goes to those who
   have waited longest. If room is lost, as when a zone fails, the kites knocked loose are spread evenly
   through the connected ones. The counts are the engine's, as before, and so are the objectives.
2. **It rains for as long as a kite is connected** (`crowdShower`), from a second after its answer. It thins
   out over 0.9 seconds as the kite is reeled in, and stops for a kite that is cut off.
3. **The rain is heavier the more are connected** (`rainWeight`): at its heaviest when as many are connected as
   ever will be in that flight. In Level 5's first flight that is ten, and with the fleet it is forty. The faint
   rain through the internet gateway grows with them.
4. **The day's last rain eases off over a second, and the sky is dry before the run lands.** Level 4's week,
   which never changes, still ends with its one shower (ADR 0075).
5. **A group comes and goes together, but not in step.** Its kites go up, and are reeled in, over about half a
   second, so the rain swells and thins.
6. **A Cloudling jumps for joy when it connects, then hops now and then,** or it would jump for half a minute.
7. **The cheer is for those who get through.** It used to greet every group, those turned away too.
8. **Faces show through the deluge.** Where many stand close, each one's grey wash is thinner. A crowd shares
   up to 1,300 streaks, where it was 700: about 5 milliseconds a frame without a graphics card.

**What it says about AWS.** A server that is full goes on with the connections it has while new ones wait and
time out, which is nearer the truth than a full server dropping a different customer every minute. Nearer, not
the same: a server under too much load usually slows down for everyone (docs/SIMPLIFICATIONS.md, 24).

**Consequences.**

- Levels 6 and 12 follow the same rules. In Level 6 it rains until the zone fails and again once they are
  answered. In Level 12 ten of the 36 stay connected when the Spot Instances are taken back.
- The results say that 30 Cloudlings timed out in Level 5's first flight, the thirty who came after the ten.
- Supersedes ADR 0062's item 5 on when a crowd's showers fall, and ADR 0013's on who loses a place.
- Tests: `tests/game/crowdPlayback.test.ts`. Watched in headless Chromium: both flights of Level 5, both of
  Level 6, Level 4's week and Level 12's night.
