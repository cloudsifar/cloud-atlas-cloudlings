# The game's sounds

A recording here is named in `assets/sounds.json` (`"file": "placed.mp3"`). Vite copies this
folder to the top of `dist/` unchanged, and the game fetches `sounds/<file>` relative to the page.
Until an effect names a file, or if its file fails to load, the game plays the tones listed for it
in `assets/sounds.json`. MP3 and WAV decode in every current browser.

## Where each one comes from

**Every sound here has a line in this table**, with its source and licence, and a test checks it.

| File                   | What it is                                                     | Played on |
| ---------------------- | -------------------------------------------------------------- | --------- |
| `placed.mp3`           | four tuned chimes rising, with wind chimes behind them         | VCSL      |
| `removed.mp3`          | the same chimes falling                                        | VCSL      |
| `change-applied.mp3`   | clarinet, three notes up, with a flute on the last             | VSCO 2 CE |
| `hint.mp3`             | two small chimes                                               | VCSL      |
| `objective-ticked.mp3` | two notes on a tubular glockenspiel, and a triangle            | VCSL      |
| `connected.mp3`        | two low chimes: a server joins, or the database is back        | VCSL      |
| `alarm-bell.mp3`       | a Nepalese hand bell, shaken                                   | VCSL      |
| `jar.mp3`              | a finger cymbal against glass, and two wine glasses ringing    | VCSL      |
| `hostile-foiled.mp3`   | horn, trombone and trumpet, two short notes                    | VSCO 2 CE |
| `level-complete.mp3`   | a trumpet call, with horns, trombones and timpani              | VSCO 2 CE |
| `three-stars.mp3`      | a longer fanfare for the whole brass, with timpani and cymbals | VSCO 2 CE |

- **VCSL:** the Versilian Community Sample Library, <https://github.com/sgossner/VCSL>, CC0 1.0.
- **VSCO 2 CE:** Versilian Studios Chamber Orchestra 2, Community Edition,
  <https://github.com/sgossner/VSCO-2-CE>, CC0 1.0. Its authors ask for a credit, which the About
  screen gives, for both.

These eleven are single recorded notes from the two libraries, arranged by
`tools/sounds/make.py`, which says which note goes where. All are in B flat major, so that any two
can sound together. New ones should be CC0 as well: this repository is public, and many "free"
libraries let a game use a sound but not hand out the file.

`level-dissolve` plays while the screen dissolves between levels and should last 2.0 seconds, the
length of the dissolve (ADRs 0010 and 0011).
