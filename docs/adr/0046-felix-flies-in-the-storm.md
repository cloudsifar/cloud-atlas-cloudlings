# 0046 — Felix flies in the storm: a named kite at a minute of the crowd's run

**Context.** Simon, 10 December 2026: "Germany stages have lena felix hannah and jonas but
they are not all named on every stage. in fact there are one or 2 anonymous ones on 4 an
5 and on 6 felix is not present. I want to give Felix something to do on level 6, that is
more interesting than the anonymous cloudling. that way the couple we introduce on level 4
join the couple from level 5 and all 4 German cloudling characters are present in level 6.
I haven't tested level 6 yet so narrative changes are fine to implement now. Level 5 works
well".

Level 6's fourth regular was an anonymous Cloudling who "checks a booking". In a crowd
level, a named Cloudling is a regular: it stands in the crowd, and its trace is its own
journey, evaluated on the sky as built. So after the first flight, in which AZ a took the
fleet and the only copy of the database down, all four traces said the database answered
in AZ a. Giving Felix the anonymous Cloudling's place and words would have changed a name
and nothing else.

**Decision.**

1. **Felix takes the anonymous Cloudling's place** (`green-4`, ground position 3), with
   his Level 4 name, role and address (203.0.113.24): the poet with a small press in
   Hamburg, whose reading at the fair is at four. Level 6 now has all four of the
   chapter's Cloudlings and no anonymous regular (tests/game/names.test.ts).
2. **A kite can fly at a minute of the crowd's run** (`atMinute`, on a population kite).
   Its journey meets the sky as the run has left it at that minute: a failed zone's
   instances down, a database failing over or answering from its promoted standby, the
   load balancer's targets as their health checks have them. In the engine,
   `simulateCrowd` takes a list of flights, `{ tick, fly }`, calls each `fly` with that
   tick's live scene, and returns the results in `flights` (null for a tick the run never
   reaches). `runLevel` passes `evaluateFlow` on the kite's flow, so the engine stays pure
   and the crowd's run is unchanged by it. The validator wants a crowd and a whole minute
   from 0 to `ticks` − 1. The trace's small print ends "· minute 10".
3. **Felix checks his reading at minute 10**, two minutes after AZ a fails (minute 8). His
   trace walks the player through the level's three fixes, one failure at a time:

   | The sky                              | Felix's trace                                                          |
   | ------------------------------------ | ---------------------------------------------------------------------- |
   | As it starts                         | Sent to a fleet instance in AZ a, which is down; the request times out |
   | Fleet spread to AZ b                 | Answered in AZ b, then turned away by rds-db-sg's 10.0.11.0/24 rule    |
   | Spread and chained, without Multi-AZ | The database is down: it ran only in AZ a                              |
   | All three fixes (and the reference)  | Answered from the database's primary in AZ b, the promoted standby     |

   Why minute 10: a Multi-AZ database fails over during minutes 8 and 9
   (`FAILOVER_TICKS`, about AWS's typical 60–120 seconds) and answers from AZ b from
   minute 10, so at minute 9 even the finished sky shows the failover in progress. Minute
   11 was tried first, with the same story at every stage, but a run that settles with
   nothing answered plays only two minutes past the minute it settled in (`playedTicks`,
   ADR 0015), so the first run plays minutes 0 to 10, and his trace would have named a
   minute the player never saw. A test holds every timed kite's minute inside the minutes
   each stage's run plays.

4. **Lena, Hannah and Jonas fly before the storm**, at minutes 2, 4 and 6, and their labels
   end "before the storm". Their traces are exactly what they were (the database answering
   in AZ a, at every stage of the fixes; checked trace by trace), but they now say when
   they flew, so beside Felix's they tell the story rather than contradicting it.
5. **His words follow his kite.** Before the flight he says "Meine Lesung um vier: my
   reading's at four. I'll check it's still booked once the storm hits." Once the run has
   landed: "Two minutes after the storm hit, the bookings won't load. Is my reading still
   on?", or "Still booked for four, though AZ a went down: the standby had every
   booking." A regular has no script of its own, so until now its bubble always said
   `says`; the sky view now passes each kite's outcome from the last run (`outcomes` on
   `SkyViewModel`), and a regular's `saysAfter` is used once a crowd run has landed. His
   label after the run says the same in brief ("finds his reading still booked" / "can't
   reach the bookings", "just after the storm").
6. **The narrator and the hints point at him.** The brief says he checks just after AZ a
   fails; the step after the first flight sends the player to his kite; the second flight
   asks them to click him again; the wrap says his reading is still on. Both hints follow
   his kite (to the fleet or the database, then from AZ b to the database). Every step is
   within the narrator's 330 characters.

**Alternatives considered.**

- **Felix as a regular with no minute,** like the other three were. Rejected: his trace
  would show the sky as built, so his part would differ from the anonymous Cloudling's in
  name only.
- **Felix flying outside the crowd** (`flyOutsideCrowd`, Level 4's hooded Cloudling). His
  journey would be drawn during the run, but still evaluated on the sky as built.
- **Keeping minute 11 and playing the first run a minute longer.** It would tie the
  playback's cut to the level's kites to save one minute; moving him to minute 10 tells
  the same story with nothing new in the playback.
- **Spreading the four across the storm** (one during the failover, say). The narrator
  asks the player to follow one kite, and one is enough; the other three show the morning.

**Consequences.**

- Level 6's population is Lena, Hannah, Jonas and Felix; Level 5 is unchanged.
- A level author can time any regular (LEVEL_AUTHORING, "Kites"; ENGINE section 13).
  Level 12 also has an AZ failure, and its regulars still meet the sky as built, but its
  story never asks the player to read one of their traces after an event.
- To verify by a person (PROGRESS, "Not verified"): Level 6 played through with Felix: his
  trace at each fix, his bubble before and after each flight, the trace headers' minutes,
  and whether the narrator's pointers to him read well.
