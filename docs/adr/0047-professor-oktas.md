# 0047 — Professor Oktas: the narrator's portrait, and what he says when asked

**Context.** Simon, 10 December 2026, as a note for the next day: "The window underneath
the sky which displays the text for each step has a symbol on the left hand side next to
text. I want to replace that symbol with the icon for the professor "guide" character. On
steps where you have to do several things to proceed to the next step (such as level 12
step 14/15), I want to give the player the option to click on the professor. When you do
he will say, so you have done a,b,c, what else do you need to do? That forces the player
to reread the text and think ok, well I have done those steps, what else, then they look
at the menus, and think (for example) "oh yes I need to set a scaling policy for the
CPU". In early levels he might say it explicitly "Don't forget to set the security group
on the private ec2s to receive traffic from the load balancer on port 80" or whatever it
is they need to do. It's not as detailed as the hints they get in the right column - it's
more "check the NAT" or "check the role permissions...""

The plan put to him: in Levels 1–3 he says it outright, in 4–9 he points, in 10–12 he only
lists what's done and asks what else the step needs; he can be clicked on every step that
waits for the sky, and on reading and flying steps he stays a portrait. Simon, the same
afternoon: "He is called Professor Oktas. I have put an image in verify logs. Just one
image for now. Please implement. There should be a small icon next to the text in the
steps banner. Speech bubble when you click on him. I agree with the nudges fade plan".
(An okta is the unit of cloud cover: eighths of the sky.)

**Decision.**

1. **His portrait** is Simon's picture, `public/art/professor-oktas.webp` in
   `ui.narrator.idle`: the professor rising from his cloud with a finger raised. It was
   drawn at 2208 × 1743 and is kept whole, trimmed to the painting and fitted without
   stretching into twice its 68 × 54 box. 68 px is the widest that leaves every step's
   words as they were: measured on all 155 narrator texts in headless Chromium, the three
   long Level 2 steps already scroll, and at 71 px Level 11's steps 20 and 22 would scroll
   too. The old face in a circle stays as the placeholder until the picture loads. The
   two planned poses, pointing and pleased, take the same box.
2. **He can be asked on every step that waits for the sky** (`advanceWhen` kind
   `"scene"`): 35 steps, 12 in Levels 1–3, 11 in 4–9 and 12 in 10–12. There his portrait
   is a button, with a "?" at his shoulder; on any other step (Next, a flight, a card) he
   is only his picture, and while the kites fly he waits, as the cards do. Asking costs
   nothing, as hints cost nothing.
3. **He answers in a speech bubble** like the Cloudlings': paper, ink, his name on a plate
   of the region's fill, the halftone behind, a tail down to him. It sits above the
   narrator's window, so the step's words stay in view to reread, which is the point. He
   lists the parts of the step's goal that are done, "So you've a, b and c.", then:
   - **tells** (Levels 1–3): the whole instruction, in the cards' own words ("Click
     app-role and press Add statement: Allow, s3:Write, on photo-bucket.").
   - **points** (4–9): "Check …", at most 72 characters ("Check the web fleet's
     subnets."): less than the hints say.
   - **asks** (10–12): "What else do you need to do?"; with nothing done yet, "Read the
     step again. What do you need to do first?", or on a step with one thing to do, "What
     does it ask you to do?".

   The bubble follows the sky while it is open: build a part and it joins his list; build
   the last and the step moves on, and the bubble closes with it. A click anywhere on the
   bubble, a click on him again, or Escape closes it, and keyboard focus comes back to
   him. It has no close button: Simon, the same day, after seeing the first one, "get rid
   of the X to close to speech bubble. instead it closes if you click anywhere on the
   bubble or on the professor himself".

4. **The data.** A level states how he answers (`professor`: `"tells"`, `"points"` or
   `"asks"`). A scene step carries his lines, one for each part of its goal, in order (the
   parts of an `all-of`, or the goal itself): `done`, after "So you've", where the goal
   has several parts; `nudge` where he tells or points, and none where he asks. The
   validator holds these, and the level tests try every combination of parts done on
   every step against the narrator's 330 characters.
5. **Two goals are written as their parts**, so he can say which settings are done:
   Level 11's `thumbnail-poll` (the function polls thumbnail-queue; it saves to
   thumbnails-bucket) and Level 12's `place-cdn` (the distribution is in the sky; its
   origin; origin access control; the default root object). Each is the same test as
   before, because `function-set-up` and `distribution-serves` check every field they
   name: a test tries both forms on every way of half-finishing them, and the walkthroughs
   of both levels (tests/game/rainOnDemand.test.ts, openingNight.test.ts) still stop and
   move on at the same edits.

**Alternatives considered.**

- **A round crop of his head**, as the old placeholder was round. The picture is landscape
  and the cloud is half of it; at 44 px a crop keeps a face and loses the cloud and the
  raised finger.
- **A bigger picture** (82 px): six steps' words would scroll in the window, and the window
  can't grow taller without covering the Cloudlings above it.
- **His words in the window instead of the step's.** The point is to reread the step.
- **Writing "done" lines from the predicates themselves.** The English would be clumsy
  ("route-present rt-public"); each part has its own line, in the step's words.
- **Splitting every goal with several settings into parts** (Level 5's scaling policy,
  minimum and maximum, say). Only where he asks does a list of parts matter: in Levels 1–9
  every goal is one part, and his nudge covers it.

**Consequences.**

- The About text says the start screen, Professor Oktas and the first few clouds are final
  art. The card collection's name (Field Guide to the Sky, or another: LEVEL_PLANS, "Part
  3") is a separate question, still open.
- LEVEL_AUTHORING ("Fields", "Narration") documents both fields; the art README has "The
  narrator".
- To verify by a person (PROGRESS, "Not verified"): Professor Oktas in a real browser on
  Simon's screen, his bubble in each kind of level, and whether his lines read well.

**Addendum, 24 December 2026 (ADR 0063).** He also speaks unasked, in any level and on any
step, as the third flight in a row with something wrong lands: what went wrong, and which
setting to look at.
