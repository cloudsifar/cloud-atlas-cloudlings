# 0069 — Recorded sounds, and which change makes which

**Context.** Every sound was synthesised from tones, and Simon wants none of that in the finished
game: chimes for a component, woodwind for a successful configuration, brass for a success (16
December 2026). On 25 December he listed the sounds he wants (`PROGRESS.md`, "The sounds to make"):

> Every cloud event gets a noise, including moving a component like an internet gateway into the
> vpc. removing gets a different sound. [...] Changing a config in the menu gets a simple click.
> [...] Level complete. All objectives gets a more triumphant sound.

and on 28 December asked for the eleven that can be played on instruments, to have while he tests.

**Decision.**

1. **Eleven recordings,** in `public/sounds/`: `placed`, `removed`, `change-applied`, `hint`,
   `objective-ticked`, `connected`, `alarm-bell`, `jar`, `hostile-foiled`, `level-complete` and
   `three-stars`. They are single notes from two libraries by Versilian Studios, arranged by
   `tools/sounds/make.py`.
2. **CC0 only.** The repository is public, so its sounds can be downloaded as files, which many
   free libraries don't allow though they allow a game to play them. Every file has its source and
   licence in `public/sounds/README.md`, and a test checks that.
3. **One key,** B flat major, since these sounds overlap all the time.
4. **The chimes for a cloud put in rise, and for one taken out they fall.** The libraries have
   wind chimes recorded both ways, but the sweeps take over two seconds and are nearly all above
   6 kHz, so cut to one second the two could not be told apart. Tuned chimes carry the direction,
   and the wind chimes shimmer behind the rising ones.
5. **What a change sounds like is worked out from what it did** (`src/game/changeSounds.ts`), so
   undo and redo sound right as well:
   - a cloud put in, or moved to another subnet: `placed`;
   - a cloud taken out: `removed`;
   - a setting that does what the narrator's step asks: `change-applied`, the woodwind. Either the
     step moves on at once, or it waits for a flight that would now satisfy it, which is the rule
     that already lights up the Fly kites button (`readyToFly`);
   - any other setting: `click`.
6. **`three-stars` is for all three stars,** and `level-complete` for one or two. Meeting every
   objective is what completes a level, so "all objectives" can't be told from it.
7. **The bell jar rings as it lands, or as it lifts off.** With reduced motion there is no fall,
   so it rings at once.
8. **Loudness is set by measurement** (the loudest 400 ms, as BS.1770 weighs it): the everyday
   sounds level with the synthesised ones that remain, the two fanfares above them.

**Consequences.**

- 343 kB more to download, once the player has clicked Start.
- `placed` used to be all but inaudible, and played along with `change-applied`.
- The woodwind now tells the player that a setting was the right one, before any flight. That is
  only where a step has asked for something, so nothing is given away in the steps that don't.
- 23 effects are still synthesised, `whoosh` and `flurry` don't exist yet, and there is no music.
- `tests/game/sounds.test.ts`. No test can hear: how they sound is Simon's to judge.
