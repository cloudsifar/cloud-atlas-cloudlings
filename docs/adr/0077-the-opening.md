# 0077 — The opening: his office, the airfield, and the first flight

**Context.** Start led straight to the menu. On 25 December 2026 Simon wanted one screen after it, with
Professor Oktas saying what the game is. On 31 December that became a scene:

> We fade in to Oktas in his office, a richly detailed rendering, a mixture of old fashioned wood
> panelled Oxbridge Professor private tutor room, and a very modern and sophisticated setup with server
> rack, home lab and multiscreens. […] we fade to black in the office and fade in to an airport runway
> where Oktas is standing next to the plane. […] an animation taking the aircraft from the UK (where we
> begin and meet Oktas) to Virginia. […] it plays every time the player presses start and can be skipped
> by pressing a skip button in the bottom right of the screen. Skip just takes you to the main menu. If
> you let the animation play out it will drop you in level 1 and replay the tutorial.

And, having agreed five changes to it:

> he should say "help to prepare you" and not "prepare you" Playing the game is not sufficient. […] the
> beginning should be him sat in his swivel leather studded chair with his back to us, maybe looking at
> screens so we only see his wild white hair over the top of the chair. Then he swivels and we see him at
> his desk. […] The player clicks and he moves, with new text underneath him.

**Decision.**

1. **Fourteen stops, a click each:** seven in his office, a close-up of his guide, three beside his server rack,
   and three at the airfield. The camera, the turn of his chair, the cities on his screens and the take-off move by
   themselves; his words wait for the player, who reads at their own pace. A click anywhere goes on, and so does
   Enter.
2. **It plays at every Start.** Skip, at the bottom right, and Escape go to the menu. Watched to the end, it flies
   from England to North Virginia on the map the other flights use, and into Level 1, whose tour plays again.
   His welcomes to the other Regions are given again as well: it is the game from the beginning. Stars and cards
   are kept.
3. **"continue..."** beside Start, for a player with any progress, goes straight to the menu: a word to click and
   not a button. It has the keyboard's focus, so Enter carries on.
4. **He doesn't introduce himself twice.** A level's tour can have an `arrival`, said in place of its first stop to
   a player who has just flown in.
5. **The game says it is independent.** A line along the bottom of the start screen, in white straight on the
   painting, and in About, says that it
   isn't affiliated with or endorsed by AWS. So his speech needs no qualifications, but it promises only to "help
   to prepare you".
6. **Pictures and a stylesheet, no canvas.** Each place is a painting under a camera (`cameraView`), with
   whatever moves laid over it: his poses, his four screens, the plane. They are `ui.opening.*` in the
   manifest, and load with the rest of the interface.
7. **His guide is open at blank pages.** The same painting is meant for the reward (`docs/LEVEL_PLANS.md`, "The
   card book and the reward"), with its slots full: the story would end at the desk where it began.

8. **He daydreams until the clock strikes** (added the same evening). Simon had played it, and found the step from
   the guide to the airfield abrupt:

   > He finished his speech about the cloudspotter guide, then wanders to another part of the room holding the
   > guide against his chest, maybe standing next to a giant server rack, leaning his elbow against it. […] He
   > interrupts himself while listing services as he has just noticed the time.

   So there is a third place, `rack`, between the guide and the airfield. The services come a few words at a time
   (`musings`) while the hands of the clock on the rack run from ten to nine round to ten, and the clock strikes
   as he throws his hands up. His guide flies up out of his hands and falls
   out of sight: in the painting it would have been behind his words. A click while he is still listing interrupts him there. The game draws the hands, so
   the painted clock has none. Every service he lists has a card and is in a level.

9. **He says "North Virginia".** Simon: "In speech it's more natural." It is so in everything Oktas says. Labels, the
   map and the cards keep "N. Virginia", as AWS writes it in the console.

10. **Whole paintings, and only what moves is laid over them** (31 December, once Simon's office had come). He
    painted the room once, with Professor Oktas's back to us, and then three times more with only the professor
    changed. The room is in the same place in all four, to the pixel. So the first is the scene, and the others are cut
    down to what is different in them, with soft edges (`POSE_BOXES`). His other scenes are to be painted so too.
11. **A close-up at his desk.** Simon: "we essentially see him at his desk and a couple of screens (the top row should
    be out of sight during the close up". The close-up is a painting of just what the camera sees when it has gone in
    (`DESK_FRAME`), so it takes over without a jump. He names the cities in the wide shot, with all four screens.
    The camera goes in with "Splendid", stays for three stops, and comes out for the cities. Before that he
    turns round, and greets us only once he is facing us: "The text saying 'there you are' shouldn't appear until he
    has completed the rotation."
12. **The screens are laid on the painted glass.** They are painted at an angle, so each picture is given the
    transform that takes its corners to the glass's (`ontoGlass`).

13. **The more serious drawing is the game's from now on** (31 December, once the close-ups had come). Simon had
    weighed a caricature of Professor Oktas in the levels against the more detailed man of the opening: "Yeah new Oktas
    is better", and "tonally the more serious art works better, which is why I'm also going to redo the aircraft, so
    it's more of a private jet than the current illustration." So he is painting
    a jet for the flights and the airfield. The professor in his cloud is cut from three paintings of the opening. A jet has no propeller to mind.

14. **The jet is laid over an empty field** (31 December). Simon painted the airfield four times: twice with Professor
    Oktas on the tarmac, once with the jet shut, and once with nothing there. So the jet, its shadow and the professor
    are cut out and laid over the last. Gemini wouldn't put the right man at the window, so the face there is his own,
    from the close-up at his desk. For "In you get, and mind your head!" he stands in the doorway, at the top of the
    steps. Then the door shuts, the jet taxies off, and it takes off along the runway beyond the grass: it is too long
    for its take-off to be seen close to.

**What he says about AWS.** "Some services belong to the whole world, not to one Region, and many of them are run
from there": the control planes of IAM, Route 53 and CloudFront are in us-east-1
([AWS](https://docs.aws.amazon.com/whitepapers/latest/aws-fault-isolation-boundaries/global-services.html)). It is
true of the ordinary AWS partition, and not of China's or the US government's. An okta is an eighth of the sky
covered by cloud, so eight are an overcast sky, and his name.

**Consequences.**

- **All of the paintings are Simon's.** `CLOCK_FACE`, `CITY_SCREENS`, `RACK_SCREENS`, `JET_BOX` and `DOORWAY` in
  `src/game/opening.ts` are where things are in them.
- With reduced motion each change is a cut, his list of services is there at once, and the plane is simply gone.
- Phones still get the message about a larger screen, as before.
- Tests: `tests/game/opening.test.ts`. Played in headless Chromium, by mouse and by keyboard, slowly and
  as fast as it goes, skipped both ways, and with reduced motion.
