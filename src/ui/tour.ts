// Professor Oktas's tour of the screen, drawn (ADR 0072): the whole screen in the dark but for
// what he is talking about, and himself, large, on his cloud, at full brightness with his
// speech bubble beside him. In a new Region he greets the player the same way (ADR 0076). What he
// says, and when, is src/game/tour.ts's.

import { prefersReducedMotion, PROFESSOR_NAME, STAGE, type Rect, type TourView } from '../game'
import { h } from './dom'
import { DISSOLVE_AWAY_MS, dissolveAway } from './transition'

const SVG_NS = 'http://www.w3.org/2000/svg'
const MASK_ID = 'cloudlings-tour-lights'
/** How long a light takes to come up or go down (styles.css, `.tour-light`). */
const LIGHT_MS = 350
/** How far a light reaches past what it lights. */
const LIGHT_MARGIN = 4

export type Lit = { key: string; rect: Rect }

export type TourScreen = {
  /**
   * Draws what is on show. `lifted` brings the lights up without ending the tour, while the
   * kites fly.
   */
  show(view: TourView, lit: Lit[], lifted: boolean): void
  /**
   * The end: he dissolves where he is, and the lights come up, while he fades in down in the
   * `narrator`'s window.
   */
  end(narrator: HTMLElement): void
  /** Before he appears, and while he waits to be answered in the middle of the screen. */
  readonly blocking: boolean
  destroy(): void
}

export type TourActions = { onAnswer(): void; onSkip(): void }

/**
 * Puts the tour's layers into `root`: the dark over everything on the screen, then him, under
 * `cards`, so a card the player opens is lit and in front.
 */
export function mountTour(
  root: HTMLElement,
  cards: HTMLElement,
  /** He is only welcoming the player to a Region, up in the high band from the start. */
  greeting: boolean,
  actions: TourActions,
): TourScreen {
  const make = (name: string, attributes: Record<string, string>) => {
    const node = document.createElementNS(SVG_NS, name)
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value)
    return node
  }
  const { width, height } = STAGE
  const whole = { x: '0', y: '0', width: String(width), height: String(height) }
  const dark = make('svg', { viewBox: `0 0 ${width} ${height}`, class: 'tour-dark waiting' })
  dark.setAttribute('aria-hidden', 'true')
  const mask = make('mask', { id: MASK_ID, maskUnits: 'userSpaceOnUse', ...whole })
  mask.append(make('rect', { ...whole, fill: '#fff' }))
  const rims = make('g', { class: 'tour-rims' })
  dark.append(mask, make('rect', { ...whole, class: 'tour-shade', mask: `url(#${MASK_ID})` }), rims)

  const picture = h('div', { class: 'tour-oktas', attrs: { 'aria-hidden': 'true' } })
  const words = h('p', { class: 'tour-words', attrs: { 'aria-live': 'polite' } })
  const skip = h('button', {
    type: 'button',
    class: 'link tour-skip',
    textContent: greeting ? 'Skip' : 'Skip the tour',
    onclick: actions.onSkip,
    attrs: { 'data-focus-key': 'tour-skip' },
  })
  const answer = h('button', {
    type: 'button',
    class: 'primary',
    onclick: actions.onAnswer,
    attrs: { 'data-focus-key': 'tour-answer' },
  })
  const bubble = h(
    'div',
    { class: 'tour-bubble', attrs: { role: 'dialog', 'aria-label': PROFESSOR_NAME } },
    h('p', { class: 'tour-name' }, h('span', { textContent: PROFESSOR_NAME }), skip),
    h('div', { class: 'tour-says' }, words, answer),
  )
  const guide = h(
    'div',
    { class: `tour-guide waiting${greeting ? ' high greeting' : ''}` },
    picture,
    bubble,
  )
  // The game's own setting, which the stylesheet can't read, as well as the system's.
  if (prefersReducedMotion()) for (const layer of [dark, guide]) layer.classList.add('still')
  root.insertBefore(dark, cards)
  root.insertBefore(guide, cards)

  /** Every light that is up, with the rim round it. */
  const lights = new Map<string, Element[]>()
  function light(lit: Lit[]): void {
    const wanted = new Map(lit.map((each) => [each.key, each.rect]))
    for (const [key, parts] of lights) {
      if (wanted.has(key)) continue
      lights.delete(key)
      for (const part of parts) part.classList.remove('up')
      window.setTimeout(() => parts.forEach((part) => part.remove()), LIGHT_MS)
    }
    for (const [key, rect] of wanted) {
      let parts = lights.get(key)
      if (!parts) {
        parts = [
          make('rect', { rx: '10', fill: '#000', class: 'tour-light' }),
          make('rect', { rx: '10', class: 'tour-light tour-rim' }),
        ]
        mask.append(parts[0]!)
        rims.append(parts[1]!)
        lights.set(key, parts)
        // A new light starts down and comes up: its first style has to be taken in before.
        void dark.getBoundingClientRect()
      }
      const x = Math.max(1, rect.x - LIGHT_MARGIN)
      const y = Math.max(1, rect.y - LIGHT_MARGIN)
      for (const part of parts) {
        part.setAttribute('x', String(x))
        part.setAttribute('y', String(y))
        part.setAttribute(
          'width',
          String(Math.min(width - 1, rect.x + rect.width + LIGHT_MARGIN) - x),
        )
        part.setAttribute(
          'height',
          String(Math.min(height - 1, rect.y + rect.height + LIGHT_MARGIN) - y),
        )
        part.classList.add('up')
      }
    }
  }

  let ended = false
  let blocking = true
  let said: string | null = null
  return {
    get blocking() {
      return blocking
    },
    show(view, lit, lifted) {
      if (ended) return
      // He has the floor, but for when he is only beside the narrator's steps.
      blocking = view.place !== 'high'
      dark.classList.remove('waiting')
      dark.classList.toggle('blocking', blocking)
      dark.classList.toggle('lifted', lifted)
      guide.classList.remove('waiting')
      guide.classList.toggle('high', view.place !== 'middle')
      guide.classList.toggle('greeting', view.place === 'greeting')
      guide.classList.toggle('lifted', lifted)
      picture.className = `tour-oktas ${view.stop.pose ?? 'idle'}`
      light(lit)
      answer.hidden = view.answer === null
      answer.textContent = view.answer ?? ''
      if (said === view.stop.says) return
      said = view.stop.says
      words.textContent = said
      // While he has the floor, Enter moves him on. Beside the steps the player is busy with
      // something else, and keeps their place.
      if (blocking) answer.focus()
    },
    end(narrator) {
      if (ended) return
      ended = true
      narrator.classList.add('arriving')
      window.setTimeout(() => narrator.classList.remove('arriving'), DISSOLVE_AWAY_MS)
      blocking = false
      dark.classList.remove('blocking')
      dark.classList.add('lifted')
      light([])
      bubble.remove()
      window.setTimeout(() => dark.remove(), LIGHT_MS * 2)
      if (guide.classList.contains('waiting')) guide.remove()
      else void dissolveAway(picture).then(() => guide.remove())
    },
    destroy() {
      ended = true
      dark.remove()
      guide.remove()
    },
  }
}
