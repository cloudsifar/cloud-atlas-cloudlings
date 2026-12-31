// Entry point: fits the 1280×720 stage to the window and moves between screens.

import './ui/styles.css'
import { forgetTours, loadArt, STAGE, unlockAudio } from './game'
import { LEVELS, type Level } from './levels'
import { mountGameScreen, type GameScreen } from './ui/gameScreen'
import { h, installPlaceLetters } from './ui/dom'
import { mountOpening } from './ui/opening'
import { mountMenu, mountStartScreen } from './ui/screens'
import { FLIGHT_FADE_MS, playLevelChange } from './ui/transition'

const app = document.getElementById('app')
if (!app) throw new Error('index.html is missing #app')

const stage = h('div', { class: 'stage' })
app.append(stage)
// Zone and subnet letters in bold, everywhere in the interface (src/ui/dom.ts).
installPlaceLetters(document.body)

/** Desktop first: the stage is designed at 1280×720 and scaled to fit, never cropped. */
function fitStage(): void {
  const scale = Math.min(window.innerWidth / STAGE.width, window.innerHeight / STAGE.height)
  stage.style.transform = `translate(-50%, -50%) scale(${scale})`
}
window.addEventListener('resize', fitStage)
fitStage()

// The game and the menu each have a layer. Opening the menu from a level hides the
// level and pauses it rather than throwing it away, so the player can change a setting
// and carry on where they were.
const gameLayer = h('div', { class: 'game-layer' })
const menuLayer = h('div', { class: 'menu-layer' })
let game: { level: Level; screen: GameScreen } | null = null

// Final art, wherever assets/manifest.json names a picture; placeholders until then. The
// sky redraws every frame; the panels (the tray's icons) redraw as each picture arrives.
loadArt(() => game?.screen.refresh())

function useLayers(): void {
  if (gameLayer.parentElement !== stage) stage.replaceChildren(gameLayer, menuLayer)
}

function endGame(): void {
  game?.screen.destroy()
  game = null
  gameLayer.replaceChildren()
}

function showMenu(): void {
  useLayers()
  game?.screen.setActive(false)
  gameLayer.hidden = true
  menuLayer.hidden = false
  stage.className = 'stage on-menu'
  const paused = game
  mountMenu(menuLayer, {
    play: (level, guidedRun) => changeLevel(level, guidedRun, false),
    resume: paused
      ? { label: `Resume Level ${paused.level.id} · ${paused.level.title}`, run: resumeGame }
      : null,
  })
}

function resumeGame(): void {
  if (!game) return
  menuLayer.hidden = true
  menuLayer.replaceChildren()
  gameLayer.hidden = false
  stage.className = 'stage in-game'
  game.screen.setActive(true)
}

function showLevel(level: Level, guidedRun: boolean, flownIn = false): void {
  useLayers()
  endGame()
  menuLayer.hidden = true
  menuLayer.replaceChildren()
  gameLayer.hidden = false
  stage.className = 'stage in-game'
  const next = LEVELS.find((candidate) => candidate.id === level.id + 1)
  game = {
    level,
    screen: mountGameScreen(
      gameLayer,
      level,
      {
        toMenu: showMenu,
        toNextLevel: next ? () => changeLevel(next, guidedRun, true, level) : null,
      },
      flownIn,
    ),
  }
}

/**
 * Starts a level with its title card (ADR 0010). From "Next level" the old sky dissolves
 * into pixels first, and into a new Region the plane flies there (`from`, the level left);
 * from the menu the new level starts at the title. From the opening it flies in from home.
 */
function changeLevel(
  level: Level,
  guidedRun: boolean,
  dissolve: boolean,
  from?: Level | 'home',
): void {
  useLayers()
  void playLevelChange(
    stage,
    gameLayer,
    level,
    () => showLevel(level, guidedRun, from === 'home'),
    dissolve,
    from,
  ).then((played) => {
    // The level is in full view: Professor Oktas can begin (ADRs 0072 and 0076).
    if (played) game?.screen.inView()
  })
}

/**
 * Professor Oktas in his office, and off to the airfield (ADR 0077): every time the player
 * presses Start. Watched to the end, it flies them to Level 1 and its tour; skipped, it leaves
 * them at the menu.
 */
function showOpening(): void {
  useLayers()
  gameLayer.hidden = true
  menuLayer.hidden = true
  stage.className = 'stage on-opening'
  const opening = mountOpening(stage, {
    onSkip() {
      opening.destroy()
      showMenu()
    },
    onEnd() {
      const first = LEVELS[0]
      if (!first) return
      // From the beginning means all of it: the tour, and his welcome to each Region after.
      forgetTours()
      changeLevel(first, true, false, 'home')
      // Behind the map as it comes up.
      window.setTimeout(() => opening.destroy(), FLIGHT_FADE_MS + 100)
    },
  })
}

function showStart(): void {
  stage.className = 'stage on-start'
  const enter = (open: () => void) => () => {
    // The player's first click: audio may begin from here on.
    unlockAudio()
    if (window.innerWidth < 768) {
      // Phones are meant to get Demo Mode, which is not built yet.
      stage.replaceChildren(
        h(
          'div',
          { class: 'menu' },
          h('h1', { class: 'title-logo small', textContent: 'Cloudlings' }),
          h('p', {
            textContent:
              'The editor needs a larger screen. A watch-only Demo Mode for phones is planned; for now, please open the game on a tablet or computer.',
          }),
        ),
      )
      return
    }
    open()
  }
  mountStartScreen(stage, { start: enter(showOpening), carryOn: enter(showMenu) })
}

showStart()
