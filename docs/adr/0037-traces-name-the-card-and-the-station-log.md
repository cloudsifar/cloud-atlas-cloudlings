# 0037 — Traces name the card; the weather station keeps the whole log

**Context.** Simon, 6 December 2026, chasing Level 12's second star. Aoi's trace stopped
at step 13: "Security group "bookings-app-sg" has no outbound rule allowing MySQL 3306 to
the database "bookings-database"." The groups he could see to configure were
`bookings-alb-sg` and `bookings-db-sg`, and both were right. He had removed the fleet's
outbound rule while narrowing rules, and nothing said where that group was kept. It was
on bookings-fleet's card, below the fold, under a name that didn't match the card.

He also asked to "click on weather station and see a full chronological record of all
the events. They appear on screen during the action, but I want to see a log in the
morning." The full list existed only as a collapsed "CloudWatch log" at the foot of the
side panel, which he hadn't found. His answers to the open questions: "Card-style
dialog. Cloudwatch should list every event that happens, however small. Listing every
minute is unnecessary when there is no activity. Other levels should also get this
interactivity with the weather station."

**Decision.**

1. **The fleet's group is `bookings-fleet-sg`,** matching its card, as `bookings-alb-sg`
   and `bookings-db-sg` match theirs.
2. **A refusing security group check records which groups it checked:**
   `TraceStep.refusedBy = { securityGroupIds, direction }`. The engine names no part of
   the interface (its architecture test). The trace panel turns that into the card
   (`refusedGroupsHome` in `panels.ts`). Under a stopped security group step it says
   "Security group "bookings-fleet-sg" is on bookings-fleet's card." and offers "Open
   bookings-fleet's card". The link opens the card scrolled to the group, pulses the
   group's heading, and puts the focus on the port field of the direction that refused.
   This holds in every level. A red kite's steps don't get it, since stopping a red kite
   is the defence working (ADR 0009), and passes don't either.
3. **Clicking the weather station opens CloudWatch's log** (`renderStationLog`). It's a
   card-style dialog with every event of the last flight in time order. Levels 11 and 12
   show clock times ("22:00"); Levels 5 and 6 show minutes ("3′").
   - A minute with no event has no line.
   - A run of adjacent minutes with the same lines is shown once, as "from–to", with
     "Every minute, N minutes in a row:" (`logStretches`).
   - The clickable area (`WEATHER_STATION_AREA`) covers the post, gauge, bell and
     readout, and no Cloudling or cloud.
   - The side panel's collapsed list became a button that opens the same dialog.
   - The levels with a weather station all have it: Levels 5, 6 and 12 (crowds, through
     `crowdLog`) and Level 11 (the pipeline's night, through `pipelineLog`).
4. **More of the small events are logged.**
   - Crowds: the app fixed, a rush beginning and passing, a zone back, the timeouts
     ending, kites no longer turned away, and the alarm back to OK.
   - Level 11's night: frames arriving, the function failing and working again, results
     saved, messages moved to the dead-letter queue, events discarded, the queue emptying
     (or how many messages wait), and the alarm with whom its topic notifies.
5. **Each line says only what is true at its minute.** Simon's slip, replayed in the
   browser, showed three lines that weren't:
   - "No kite can get through" was printed every minute the crowd grew. It's now printed
     once, when it begins.
   - "No more timeouts: every kite is answered" was printed while every kite was still
     refused at the fleet's group. With kites still turned away it's now "No more
     timeouts".
   - "No healthy targets: every kite fails" followed Route 53's failover to the back-soon
     page, so those kites didn't fail. With a secondary answering, the line is now "No
     healthy targets behind the load balancer", and it comes before the failover it
     causes. The order follows `dns.ts`: an alias that evaluates target health is
     unhealthy when its load balancer has no healthy targets.

   Also, "1 more arrives" and "1 goes home" replace "1 more arrive" and "1 go home".

**Alternatives considered.**

- Writing "card" into the engine's explanation. Rejected: the engine stays free of
  interface words. The panel adds the sentence beside the engine's explanation.
- A side panel for the log. Simon chose a card-style dialog.
- A line for every minute. Simon said this was unnecessary when nothing happens. Quiet
  minutes are left out, and identical runs are folded.

**Consequences.**

- During a flight, the side panel's log uses the same lines as the dialog, so the
  corrections in 5 show there too.
- The dialog reads the last flight. After an edit it says the flight is out of date,
  like a stale trace.
- Tests:
  - `tests/engine/security-groups.test.ts`, "what a refusal records";
  - `tests/ui/groupsHome.test.ts`, which names the card and its focus;
  - `tests/game/stationLog.test.ts`: quiet minutes, small events, folded stretches,
    Level 11's night, the station's area, and the three corrections above. Each
    correction's test was run against the old line and failed.
