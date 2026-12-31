// The opening on the screen (ADR 0077): Professor Oktas in his office and at the airfield, his
// words in a panel underneath him, and Skip at the bottom right. What he says, how he sits and
// where the camera looks are src/game/opening.ts's. Paintings and light only, moved about by the
// stylesheet: nothing here is drawn on a canvas.

import {
  artPicture,
  cameraView,
  CITY_SCREENS,
  CLOCK,
  CLOCK_AFTER,
  CLOCK_BEFORE,
  clockHands,
  musings,
  OPENING,
  OPENING_PLACES,
  OPENING_POSES,
  playSound,
  prefersReducedMotion,
  PROFESSOR_NAME,
  TURNING,
  WIDE,
  type ArtId,
  type Camera,
  type OpeningShot,
} from '../game'
import { REGION_NAMES } from '../levels'
import { h } from './dom'

/** How long the screen takes to go black, or to come up again. */
const FADE_MS = 700
/** How long he is halfway round in his chair. */
const TURNING_MS = 260
/** One city, then the next. */
const CITY_MS = 550
/** One thing he thinks of, then the next, while he daydreams. */
const MUSING_MS = 620
/** Him boarding, and the plane running down the runway and away. */
const BOARDING_MS = 500
const TAKE_OFF_MS = 3000
/** The first words come once the room has been seen. */
const FIRST_WORDS_MS = 1700
/** The longest the dark waits for its first pictures, on a slow connection. */
const PATIENCE_MS = 6000

export type OpeningActions = {
  /** The plane has gone: on to the flight, and Level 1. */
  onEnd(): void
  /** The player has seen enough: to the menu. */
  onSkip(): void
}

export function mountOpening(root: HTMLElement, actions: OpeningActions): { destroy(): void } {
  const still = prefersReducedMotion()
  const pictured = (id: ArtId, className: string) =>
    h('div', {
      class: className,
      attrs: { style: `background-image: var(--art-${id.replaceAll('.', '-')}, none)` },
    })

  // ---- the three places, each a painting the size of the stage under a camera
  const cameras = new Map<OpeningShot, HTMLElement>()
  const shots = new Map<OpeningShot, HTMLElement>()
  for (const shot of ['office', 'guide', 'rack', 'airfield'] as const) {
    const camera = h('div', { class: 'opening-camera' }, pictured(OPENING_PLACES[shot], 'painting'))
    cameras.set(shot, camera)
    shots.set(shot, h('div', { class: `opening-shot ${shot}` }, camera))
  }
  const screens = CITY_SCREENS.map(({ region, art, screen }, index) => {
    const { x, y, width, height } = screen
    const node = h(
      'div',
      { class: 'opening-screen' },
      h('div', { class: 'weather' }),
      pictured(art, 'city'),
      h('p', { textContent: REGION_NAMES[region] }),
    )
    Object.assign(node.style, {
      left: `${x}px`,
      top: `${y}px`,
      width: `${width}px`,
      height: `${height}px`,
    })
    // A different cloud going by on each: they are not all looking the same way.
    node.style.setProperty('--since', `${-3 - index * 5.3}s`)
    return node
  })
  const plane = h(
    'div',
    { class: 'opening-plane' },
    pictured('ui.opening.plane-waiting', 'waiting'),
    pictured('ui.opening.plane', 'boarded'),
  )
  const hands = { hour: h('div', { class: 'hour' }), minute: h('div', { class: 'minute' }) }
  const clock = h('div', { class: 'opening-clock' }, hands.hour, hands.minute)
  Object.assign(clock.style, {
    left: `${CLOCK.x - CLOCK.radius}px`,
    top: `${CLOCK.y - CLOCK.radius}px`,
    width: `${CLOCK.radius * 2}px`,
    height: `${CLOCK.radius * 2}px`,
  })
  function tell(time: typeof CLOCK_BEFORE): void {
    const { hour, minute } = clockHands(time)
    hands.hour.style.rotate = `${hour}deg`
    hands.minute.style.rotate = `${minute}deg`
  }
  cameras.get('rack')!.append(clock)
  cameras.get('office')!.append(...screens)
  cameras.get('airfield')!.append(plane)
  const poses = new Map<ArtId, HTMLElement>()
  for (const id of OPENING_POSES) {
    // The one halfway round in his chair is in the office with the others.
    const place = OPENING.find((stop) => stop.pose === id)?.shot ?? 'office'
    const pose = pictured(id, `opening-pose in-${place}`)
    poses.set(id, pose)
    cameras.get(place)!.append(pose)
  }

  // ---- his words, and the two ways on
  const words = h('p', { class: 'opening-words', attrs: { 'aria-live': 'polite' } })
  // No handler of its own: a click anywhere moves him on, this button's among them.
  const next = h('button', {
    type: 'button',
    class: 'primary',
    textContent: 'Next',
    attrs: { 'data-focus-key': 'opening-next' },
  })
  const panel = h(
    'div',
    { class: 'opening-panel away' },
    h('p', { class: 'opening-name', textContent: PROFESSOR_NAME }),
    h('div', { class: 'opening-says' }, words, next),
  )
  const skip = h('button', {
    type: 'button',
    class: 'opening-skip',
    textContent: 'Skip',
    onclick: (event) => {
      event.stopPropagation()
      leave()
    },
    attrs: { 'data-focus-key': 'opening-skip' },
  })
  const black = h('div', { class: 'opening-black' })
  const overlay = h(
    'div',
    {
      class: still ? 'opening still' : 'opening',
      onclick: onward,
      attrs: { role: 'dialog', 'aria-label': `${PROFESSOR_NAME}’s welcome` },
    },
    ...shots.values(),
    black,
    panel,
    skip,
  )
  root.append(overlay)

  let at = -1
  /** Between two places, or before the first, or once the plane is off: a click does nothing. */
  let busy = true
  let over = false
  const timers = new Set<number>()
  /** After a while, unless it is all over by then. At once with reduced motion. */
  function later(ms: number, run: () => void): void {
    const timer = window.setTimeout(
      () => {
        timers.delete(timer)
        if (!over) run()
      },
      still ? 0 : ms,
    )
    timers.add(timer)
  }
  function hurry(): void {
    for (const timer of timers) window.clearTimeout(timer)
    timers.clear()
  }

  function look(shot: OpeningShot, camera: Camera): void {
    const { x, y, zoom } = cameraView(camera)
    cameras.get(shot)!.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`
  }
  /** Puts the camera somewhere at once, for the next move to start from. */
  function jump(shot: OpeningShot, camera: Camera): void {
    const node = cameras.get(shot)!
    node.classList.add('cut')
    look(shot, camera)
    void node.offsetWidth
    node.classList.remove('cut')
  }
  function sit(id: ArtId | null): void {
    for (const [each, pose] of poses) pose.classList.toggle('up', each === id)
  }
  function cut(to: OpeningShot): void {
    for (const [shot, node] of shots) node.classList.toggle('up', shot === to)
  }
  function say(): void {
    const { says, daydream } = OPENING[at]!
    if (daydream)
      words.replaceChildren(
        ...musings(says).map((piece, index) => {
          const node = h('span', { class: 'musing', textContent: `${piece} ` })
          node.style.animationDelay = `${index * MUSING_MS}ms`
          return node
        }),
      )
    else words.textContent = says
    next.textContent = at === OPENING.length - 1 ? "Let's fly" : 'Next'
    panel.classList.remove('away')
    // Its fade starts again with each new thing he says.
    words.classList.remove('new')
    void words.offsetWidth
    words.classList.add('new')
    next.focus()
  }

  /** One stop on: he moves, the camera moves, and there is something new to read. */
  function show(index: number): void {
    const before = OPENING[at]
    const stop = OPENING[index]!
    hurry()
    at = index
    const arrive = () => {
      if (stop.from) jump(stop.shot, stop.from)
      cut(stop.shot)
      look(stop.shot, stop.camera)
      // The clock runs on while he daydreams, and strikes as he looks round.
      clock.classList.toggle('running', stop.daydream === true)
      if (stop.shot === 'rack') tell(stop.daydream || stop.strikes ? CLOCK_AFTER : CLOCK_BEFORE)
      if (stop.strikes) playSound('connected')
      screens.forEach((screen, city) => {
        if (!stop.cities) screen.classList.remove('lit')
        else later(CITY_MS * (city + 1), () => screen.classList.add('lit'))
      })
    }
    if (before && before.shot !== 'airfield' && stop.shot === 'airfield') {
      // "at a suitable point, we fade to black in the office and fade in to an airport runway"
      busy = true
      panel.classList.add('away')
      black.classList.remove('gone')
      later(FADE_MS, () => {
        arrive()
        sit(stop.pose)
        black.classList.add('gone')
        later(FADE_MS, () => {
          busy = false
          say()
        })
      })
      return
    }
    arrive()
    if (before?.pose === 'ui.opening.oktas-back') {
      sit(TURNING)
      later(TURNING_MS, () => sit(stop.pose))
    } else sit(stop.pose)
    say()
  }

  /** He climbs in, and they are away. */
  function takeOff(): void {
    busy = true
    hurry()
    panel.classList.add('away')
    sit(null)
    plane.classList.add('aboard')
    if (!still) playSound('flight')
    later(BOARDING_MS, () => plane.classList.add('taking-off'))
    later(BOARDING_MS + TAKE_OFF_MS, () => {
      over = true
      actions.onEnd()
    })
  }

  function onward(): void {
    if (busy || over) return
    playSound('click')
    if (at === OPENING.length - 1) takeOff()
    else show(at + 1)
  }
  function leave(): void {
    if (over) return
    over = true
    hurry()
    playSound('click')
    actions.onSkip()
  }
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') leave()
  }
  window.addEventListener('keydown', onKeyDown)

  // ---- up out of the dark, once there is something to see
  cut('office')
  look('office', WIDE)
  sit(OPENING[0]!.pose)
  const asked = performance.now()
  function begin(): void {
    const ready = [OPENING_PLACES.office, OPENING[0]!.pose!].every((id) => artPicture(id))
    if (!ready && performance.now() - asked < PATIENCE_MS) {
      const timer = window.setTimeout(begin, 100)
      timers.add(timer)
      return
    }
    black.classList.add('gone')
    look('office', OPENING[0]!.camera)
    later(FIRST_WORDS_MS, () => {
      busy = false
      show(0)
    })
  }
  begin()

  return {
    destroy() {
      over = true
      hurry()
      window.removeEventListener('keydown', onKeyDown)
      overlay.remove()
    },
  }
}
