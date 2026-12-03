# 0035 — Drawing the sky less often when nothing moves

**Context.** Simon, 3 December 2026: "When I play the game in any browser or in a window on
VSCode my laptop fans go crazy as my CPU usage spikes. Why is such a simple game so
demanding?"

The sky view redrew the whole 1280×720 canvas on every display refresh, 60 times a
second or 120 on many laptop screens, forever, even with the player reading the
narrator. Each frame also worked out the scene's layout again and asked the browser for
the reduced-motion setting. Profiled in headless Chromium with Level 11 open and idle for
five seconds, the main thread was busy 48% of the time: 10% in the game's drawing code
(about 1.7 ms a frame) and 38% in the browser painting the canvas. No single effect was
expensive (two blurred shadows, both rare); the rate was.

**Decision.**

- **20 frames a second when idle** (`src/game/framePacing.ts`). The idle motion (clouds
  bobbing a pixel and a half, strings drooping, sunlight waving, a pulsing highlight)
  moves well under a pixel, or about a pixel, between frames at that rate.
- **Every refresh when something moves:** a flight (and its night), a drag or press, the
  1.5 seconds after the pointer moves, a change to the game's state, the highlights or
  the selected kite, a Cloudling speaking, a breach's string snapping, or the brief
  sunlight on a changed cloud.
- **A scene's layout is worked out once** (`layoutScene` keeps it per scene; every edit
  makes a new scene, so a kept layout can't go stale).
- **The reduced-motion media query is looked up once;** its `matches` follows changes.

**Measured** (headless Chromium, five seconds idle on Level 11): busy 48% → 17% of the
main thread (drawing code 505 → 160 ms, painting 1,904 → 747 ms); 20 draws a second idle,
62 flying or with the pointer moving, back to 20 within a second of landing. On a 120 Hz
screen the idle saving is six times rather than three.

**Not done, if it's still too much:** a lower idle rate; painting the backdrop, the
containers and their labels once into an offscreen canvas and copying it each frame;
caching caption widths. The browser already stops drawing a hidden tab.

**Consequences.** `tests/game/framePacing.test.ts` covers the rates and the kept layout.
Played Level 11 through in headless Chromium to three stars.
