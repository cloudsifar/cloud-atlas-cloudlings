# 0059 — Faces in the speech bubbles

**Context.** Simon, 23 December 2026 (his note of the night before, in PROGRESS):

> I want to make use of their cloudling faces. At the moment when you click on them you
> get a speech bubble. I want a larger speech bubble with their face inside the bubble
> next to their words. The face should be 100 pixels tall and changes according to their
> posture, so happy by default. in later levels when things don't work and we follow the
> path through the logs we see their disappointed or angry face. At the end of the level,
> if we want to keep building we see their happy face. The basic text can also reflect
> where we are in the level i.e. on level 4 Lena says "my catalogue is uploading now".
> At the end she could say "Ya! my catalogue has uploaded! Next to her celebration face.

And that evening: "If a player clicks a cloudling the bubble and headshot appears at any
time and closes with another click. If the player clicks nothing it dissolves after 5
seconds."

Until now, a clicked Cloudling's bubble held its words alone and stayed 4.2 seconds,
whatever else was clicked. Only a few Cloudlings (Level 6's Felix and Tokyo's) had words
for after a flight, and none for the level's end.

**Decision.**

1. **A portrait for every pose**: head and shoulders, cut from each character's sheet,
   90 × 100 on the stage (100 pixels tall, as Simon asked), stored at twice that:
   `face.<look>.<mood>` in the manifest, the hooded Cloudling's as `face.hostile.*` and
   Thiago's as `face.operator.*` (`faceArtId`, which finds a face as `cloudlingArtId`
   finds a picture). A Cloudling with no portrait yet (Tokyo's, the shared friendly one,
   Akane with her hood down) keeps the smaller bubble of words alone.
2. **The bubble with a portrait is bigger**: the face on the left in a panel of the
   Region's colour, inked round, and beside it the name on its nameplate and the words,
   a point larger. It stands where the old bubble stood, 130 pixels above the feet,
   centred on the speaker, its tail to the head.
3. **The face, and the words, follow what has happened** (`speechOf` in
   `src/game/speech.ts`):
   - its kite stopped, on show from the last flight: disappointed or angry, and
     `saysAfter.failed`, even once the level is done;
   - the level done (the narrator past the step that waits for it to be complete), the
     player still building: celebrating, and the new `saysAtEnd`;
   - its kite through: happy, and `saysAfter.delivered`;
   - otherwise happy, and `says`, what it is doing at this point in the level.

   A red kite's Cloudling snickers when it gets in, and stamps when it is stopped or the
   level is done.

4. **Every Cloudling has words for each of these**: 54 `saysAtEnd` lines, one for every
   Cloudling in every level, and `saysAfter` for the 40 that had none, so that a face
   and its words always agree. Lena's end is Simon's line, in her German: "Ja! Mein
   Katalog ist hochgeladen: my catalogue has uploaded!" The São Paulo cast, like
   Frankfurt's, now and then speaks a word of its own language: "Oba!", "Golaço!",
   "Partiu praia!".
5. **Opening and closing**: a click on a Cloudling opens its bubble at any time, flying or
   not. A second click on it closes the bubble, a click on another Cloudling opens that
   one's instead, and a click anywhere else, on the sky, a panel or a card, closes it
   (`clickCloudling`, `closeSpeech`). Left alone, it stands five seconds, then dissolves
   over 0.6 seconds. Closed by a click, it fades in 0.18 seconds. With reduced motion it
   appears at once.

**Consequences.**

- 48 portraits, 0.7 MB.
- The trace panel is unchanged: "the path through the logs" opens beside the bubble as
  before, and the bubble shows the face for the flight on show.
- Tokyo's Cloudlings get their portraits with their sheets. Their words are already
  written.
- The Cloudling on the ground keeps its own pose: at the level's end it stands holding its
  kite while its bubble celebrates.
- Tests: the bubble's timing and choice of face and words (`tests/game/speech.test.ts`);
  every face present at 100 pixels, at twice its size; every Cloudling with words after a
  flight and at the end.

**Addendum, 23 December 2026 (ADR 0060).** Portraits are cut only for the Cloudlings who
fly kites, and so speak: a crowd's anonymous Cloudlings never open a bubble. Tokyo's cast
has its portraits now, Akane's hooded one standing for all three of a red kite's moods.

**Addendum, 23 December 2026 (ADR 0062).** The face is always the pose's. A Cloudling whose
kite got through celebrates in its bubble as it does on the ground, not only at the level's
end, and both stay as the last flight left them until the next.

**Addendum, 24 December 2026 (ADR 0064).** Beside an open log the bubble moves clear of it, and
its pointer reaches back to the speaker.

**Addendum, 24 December 2026 (ADR 0065).** For a Cloudling standing right of the middle, who
faces left, the face is turned round as well and is at the bubble's right end, looking in over
its words.
