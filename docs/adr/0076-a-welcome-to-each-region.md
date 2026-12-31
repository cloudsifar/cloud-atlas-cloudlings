# 0076 — Professor Oktas welcomes the player to each new Region

**Context.** After playing Level 1's tour (ADR 0072), Simon wanted more of Professor Oktas at his larger
size: "he can pop up briefly at the beginning of other regions, addressing the player personally". On 31
December 2026 he set it out:

> do the new player greetings in levels 4, 7 and 10. Level starts dimmed with Oktas hovering in the high
> cloud region. If there is something new like the weather station in level 4 he highlights it and talks
> about it. He could say something about the region itself such as it being a major AWS hub for this
> geographical area, this country and surrounding countries etc. He will talk about the learning
> objectives for the next 3 levels, remind the player about collecting more cards for his Cloudspotter
> guide and set up what's going on in level 4, 7 and 10, so when we move down to the banner we are
> getting close to player action. During these sections (and level 1) his speech should be round corner
> speech bubble […]. Level 10 can make clear that this region is more challenging, but that he is still
> on hand to offer support and guidance.

**Decision.**

1. **A level can have a `greeting`:** a list of the same stops as the tour's, each with his words, what is
   lit and his pose. Levels 4, 7 and 10 have one, the first in Frankfurt, São Paulo and Tokyo, of seven, six
   and seven stops. A level has a tour or a greeting, never both.
2. **He stays in the high band,** over a dark screen, and has the floor: nothing else can be clicked or tabbed
   to. His words are in a wide, shallow bubble with the button beside them, so that it ends above the names
   of the Availability Zones and never covers what he lights. Three lines is the most that fits, and a test
   holds every stop to 222 characters.
3. **Two new things can be lit:** the weather station (`station`), and any one cloud with its name
   (`cloud:<id>`), which Level 10 uses for the two EBS volumes.
4. **Once in each Region.** What he has said is remembered by Region (`greeted`), and Skip is on every bubble.
   "Take the tour of the screen again" on the menu brings his welcomes back too, and so does Reset progress.
   He calls the player "you": the game asks nobody's name.
5. **Level 4 loses its first two steps.** What a Region and its zones are, and why the fair builds in Frankfurt,
   was in the banner, and is now in his welcome. The banner's first step names the Region, with the link to its
   card, and the people; the second is the first flight. Levels 7 and 10 already began with their first flight.
6. **Rounder bubbles.** They had rounded corners in Level 1 already, of 12 pixels. They are 18 now, in the tour
   as well.

**What he says about the Regions,** checked on 31 December 2026:

- Frankfurt opened in 2014, São Paulo and Tokyo in 2011, and São Paulo was then AWS's only Region in South
  America (AWS's global infrastructure page, as archived in January 2017). It isn't the only one now: a Region in
  Chile opened to everybody in December 2026. So he says "AWS's first in South America".
- Frankfurt has three Availability Zones and Tokyo four, and Japan's other Region is Osaka
  ([AWS](https://docs.aws.amazon.com/global-infrastructure/latest/regions/aws-regions.html)).
- The four reasons to choose a Region are the ones on the "Regions and Availability Zones" card.
- N. Virginia is about 7,700 km from São Paulo in a straight line; he says "more than 7,000".
- "One of AWS's main hubs" is Simon's description and not a rank that AWS publishes.

**Consequences.**

- `src/game/tour.ts` decides and `src/ui/tour.ts` draws, for both. A greeting is a tour with an opening and
  nothing after it.
- A new kind of thing in a Region's first level should get a stop of its own, with its light.
- The numbers of Level 4's steps have moved down by two since Simon's notes of the morning.
