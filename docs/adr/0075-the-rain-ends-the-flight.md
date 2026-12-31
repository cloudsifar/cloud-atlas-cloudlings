# 0075 — The rain ends the flight, and two visitors who were always there

**Context.** Simon played Level 4 on 31 December 2026:

> On level 4 the the 2 older guys, the crowd cloudlings, appear out of nowhere at step 4 when you fly
> kites. It might be better if they were there from the start, as visitor A and visitor B. Step 7 takes
> a little too long to move onto step 8 after getting a success. […] There was also a delay with step 11. […] They received rain and celebrated A pause. nothing. rain dries up to a drizzle, then more
> rain, then a second downpour still celebrating, and then the musical fanfare. This progression needs
> to be much smoother. Rain from internet gateway, then deluge, celebration, done. I think 2 seconds of
> celebration max before either a fanfare or another block of text from Oktas.

He also asked for Visitor B's string to go in his other hand, so that it doesn't cross his face and his
thumb can be seen, and for a line from each of them about what they want to know.

**Why it dragged.** Two waits, one after the other.

- Level 4's flight is a week, eight minutes of 1.25 s, and every minute is the same. A crowd's showers come
  round every 7.2 s (ADR 0062), so the second began just before the flight ended at 11.5 s.
- Then the objectives ticked a second apart, and the verdict waited for them: four objectives, four seconds.

**Decision.**

1. **A week that never changes plays once.** Its first minute lasts as long as ever: the kites go up, the
   rain falls from the gateway, and the shower follows. The other seven hurry by under it, coins and all,
   and the flight lands as the shower ends, after 4.15 s (`isSteady`, `crowdPlayback.ts`). Only Level 4
   has such a week. Levels 5, 6 and 12 have a story to tell in their minutes, and keep their pace.
2. **No shower starts that can't finish.** In those levels a crowd's repeat shower is left out if the
   flight would land in the middle of it.
3. **The verdict comes two seconds after the landing, in every level** (`VERDICT_MS`), however many
   objectives there are. They tick evenly inside it. This replaces ADR 0009's three seconds, which left time
   for rain that now falls before the landing, and ADR 0011's second between ticks.
4. **The red Cloudling keeps real time.** His kite used to fly by the crowd's clock. Hurried minutes would
   have hurried him, so named kites outside the crowd now go by the seconds since take-off.
5. **Visitor A and Visitor B stand on the grass from the start,** the man in the flat cap and the man in the
   brown jumper, with a face and words of their own. Visitor B is the same man as in Level 5.
6. **They are only asking** (`crowd.onlyAsking`): what time the doors open, and which hall has the children's
   books. The upload server answers that itself, with no call to S3. So their kites get through even while the
   uploads have no road, and the NAT Gateway carries two uploads a minute, not four: four coins for the week
   instead of eight. Four kites a minute still reach the servers, so the CPU readings, the costs and Trusted
   Advisor's checks are as they were.
7. **Visitor B holds his string in the hand at his side,** and it goes up behind him (`stringBehind`). In the
   other hand alone it would still have crossed his face whenever his kite was on that side.

**Not chosen.** Cutting the week short after two minutes, as a hopeless day is (`playedTicks`): the coins
would have stopped at one, while the side panel counted the whole week's.

**Checked.** Played in headless Chromium, before and after. Steps 4, 7, 10 and 11 land in 4.2 s, where step 4
took 11.5 s. The fanfare follows step 11's landing by two seconds.
