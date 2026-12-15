# 0053 — The last service clouds, and the first two landscapes

**Context.** Simon, 14 and 15 December 2026, seven pictures: the last five services'
clouds and the landscapes for N. Virginia (Levels 1–3) and Frankfurt (Levels 4–6). He
redesigned two of the clouds from their prompts:

- **Lambda**: "a thick yellow lightning bolt sat within the cloud ... the same shape as
  the greek letter lambda". On lightning, which in the sky means a zone failing: "This is
  more symbolic - a quick flash process inside the cloud, rather than the catastrophic
  weather event outage".
- **Route 53**: a phone booth with a street sign, as on a New York crossroads in the
  1990s: "The wooden signpost doesn't quite convey the records idea. Whereas a phonebooth
  with a phone book giving the name and adress is more indicative".

On the landscapes' proportions, he corrected the prompt: the ground is the bottom quarter
of the picture, the tallest building a third of the way up, the rest sky. He agreed that
the game keeps painting the sky for now ("we will stick with this for now"), adding that
"the regular sky may need adjusting once the new landscapes are added".

| Picture                 | Painting, as drawn  | Box                   | Box shape |
| ----------------------- | ------------------- | --------------------- | --------- |
| Lambda function         | 2641 × 947, 2.79:1  | 96 × 40               | 2.40:1    |
| DynamoDB table          | 2744 × 776, 3.54:1  | 110 × 32              | 3.44:1    |
| CloudWatch alarm plate  | 3015 × 759, 3.97:1  | 108 × 36              | 3.00:1    |
| Route 53 hosted zone    | 3912 × 937, 4.18:1  | 196 × 46              | 4.26:1    |
| CloudFront distribution | 3552 × 795, 4.47:1  | 186 × 50              | 3.72:1    |
| N. Virginia             | 2688 × 1281, 2.10:1 | the stage, 1280 × 720 | 1.78:1    |
| Frankfurt               | 2403 × 1269, 1.89:1 | the stage, 1280 × 720 | 1.78:1    |

Neither landscape has a transparent sky: both are painted all over, sky included.

**Decision.**

1. **The five clouds are fitted as the others were** (ADR 0050): inside twice their boxes
   without stretching, centred.
2. **The Lambda bolt and the CloudFront lanterns are emblems** (ADR 0052), so the yellow
   and the lanterns' glow survive their bands' blue. Every hole in the bolt is filled,
   since it has none of its own: its white sparks are part of it.
3. **The alarm plate is drawn in its own colours**, cream and brass, as the weather
   station it hangs on is, rather than in the mid band's blue (`tintFor` in
   `src/game/render.ts`).
4. **Each landscape is cut into the two layers the game already draws**, skyline and
   ground (the art README, "The landscapes"):
   - scaled so its width is the stage's, its horizon (its first row of ground) on the
     game's, 556 pixels down;
   - the skyline layer is the painting above the horizon, with its painted sky, fading
     out over the top of the layer (34 pixels in N. Virginia, 38 in Frankfurt) into the
     sky the game paints, above the tallest landmark;
   - the ground layer is the painting below the horizon; where the painting ends first
     (40 pixels short in N. Virginia, 25 in Frankfurt), its last rows are mirrored, under
     the narrator's banner;
   - Frankfurt's skyline layer is 150 high, not 120: its towers rise 104 pixels.
5. **The game's sky for the two Regions takes its colours from the paintings**: the colour
   at the top of each, and just above its landmarks. N. Virginia's goes from pale blue to
   the warm cream of the haze; Frankfurt's is a misty light grey. So the painted sky fades
   into the game's without a seam.

**Alternatives considered.**

- **Keying the sky out of the paintings**, leaving only the buildings: a faint skyline on
  a painted sky of nearly the same colour does not separate cleanly, and the haze around
  the landmarks is part of the painting.
- **Using each painting whole, sky included, as the backdrop**: it would look as Simon
  painted it, but the game paints the sky so that Level 12's dusk and night can change
  it, and Simon chose to keep that for now. It stays open (PROGRESS, "Also waiting on
  Simon").
- **Scaling the paintings up to fill the ground**: their sides would be cut off and their
  grass enlarged, for rows the banner hides anyway.

**Consequences.**

- Every service in the game now has its final art.
- The two Regions' skies are paler and warmer than before, as in the paintings.
- The landscapes add about 520 kB to the game's download.
- The alarm plate is slimmer than its box, so its two lines of writing sit close to its
  rim.
- To verify by a person (PROGRESS, "Not verified"): the seven on Simon's screen.
