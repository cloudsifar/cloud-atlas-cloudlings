// A Cloudspotter card in the hand (ADR 0074). Simon, 30 December 2026: "I want cards to have 2
// sides and they rotate when a player taps clicks them. On one side is a large icon ... when you
// flip them over you get a long body of text, sometimes so long you have to scroll."
//
// A card is opened over whatever is on the screen: from a level's words, a cloud's own card, a
// log, the results, another card, or the deck. Opening it puts it in the player's deck. One
// that is new to the player comes picture side up; one they have already, opened in play,
// comes text side up, since they are there to read it.

import { collectCard, loadSavedData, playSound, prefersReducedMotion } from '../game'
import {
  cloudAtlasPage,
  DECK,
  deckCard,
  FACT_CARDS,
  textSegments,
  type DeckCard,
  type FactCard,
} from '../levels'
import { button, h } from './dom'

type Child = HTMLElement | string | null

/** Where a card's picture is: public/cards/, one for every card (a test holds it to that). */
export function cardPicture(id: string): string {
  return `cards/${id}.webp`
}

/**
 * Text with any `[phrase](card:id)` links drawn as links that open the fact card: the longer
 * explanation, one click away (ADR 0011).
 */
export function linkedText(
  tag: 'p' | 'li',
  text: string,
  onOpenCard: (factCardId: string) => void,
): HTMLElement {
  const element = h(tag, null)
  for (const segment of textSegments(text)) {
    const cardId = segment.factCardId
    if (cardId === undefined) element.append(segment.text)
    else
      element.append(
        button(segment.text, () => onOpenCard(cardId), `narration-card-${cardId}`, 'inline-link'),
      )
  }
  return element
}

/** A card's name on its picture side: what comes before any colon. The text side has it all. */
const nameOf = (card: DeckCard): string => card.title.split(':')[0] ?? card.title

/** The window in a card's picture side, with its number in two corners as a playing card's is. */
function cardWindow(card: DeckCard, lazily = false): HTMLElement {
  const picture = h('img', {
    alt: '',
    loading: lazily ? 'lazy' : 'eager',
    draggable: false,
  })
  picture.src = cardPicture(card.id)
  const corner = (place: string) =>
    h('span', {
      class: `card-number ${place}`,
      textContent: String(card.number),
      attrs: { 'aria-hidden': 'true' },
    })
  return h(
    'span',
    { class: 'card-window' },
    picture,
    corner('first'),
    lazily ? null : corner('last'),
  )
}

/**
 * A card at a few centimetres tall, picture side up, as the deck and a level's results show it.
 * One the player hasn't found is grey, and can be opened only where `offered` (the results,
 * which hand a level's cards to whoever finished it).
 */
export function miniCard(
  card: DeckCard,
  found: boolean,
  onOpen: (id: string) => void,
  offered = false,
): HTMLElement {
  const named = found || offered || !card.hidden
  const title = named ? card.title : 'Hidden card'
  const name = named ? nameOf(card) : title
  const openable = found || offered
  return h(
    'button',
    {
      type: 'button',
      class: `mini-card${openable ? '' : ' unfound'}`,
      disabled: !openable,
      onclick: () => onOpen(card.id),
      attrs: {
        'data-focus-key': `deck-card-${card.id}`,
        'aria-label': openable
          ? `${title}${found ? '' : ', a new card'}`
          : `${title}, not found yet. ${card.where}`,
      },
    },
    cardWindow(card, true),
    h('span', { class: `mini-name${name.length > 36 ? ' long' : ''}`, textContent: name }),
    offered && !found ? h('span', { class: 'new-mark', textContent: 'New' }) : null,
  )
}

/** The text side: everything the card has to say, however far down it goes. */
function cardWords(card: FactCard, onOpenCard: (id: string) => void): Child[] {
  const atlasPage = cloudAtlasPage(card)
  const list = (texts: readonly string[], className = '') =>
    h('ul', { class: className }, ...texts.map((text) => linkedText('li', text, onOpenCard)))
  return [
    linkedText('p', card.body, onOpenCard),
    card.points && card.points.length > 0 ? list(card.points, 'fact-points') : null,
    card.simplifications.length > 0 ? h('h4', { textContent: 'Simplified in this game' }) : null,
    card.simplifications.length > 0 ? list(card.simplifications) : null,
    h('h4', { textContent: 'In the AWS docs' }),
    h(
      'ul',
      { class: 'aws-docs' },
      ...card.awsDocs.map((page) =>
        h(
          'li',
          null,
          h('a', { href: page.url, textContent: page.title, target: '_blank', rel: 'noopener' }),
        ),
      ),
    ),
    atlasPage === undefined
      ? null
      : h('p', { class: 'atlas-ref', textContent: `Read more in Cloud Atlas, p. ${atlasPage}` }),
  ]
}

export type CardView = {
  /** The card that is open, if one is. */
  readonly openId: string | null
  /** `among`: the cards to leaf through, in order, when it is opened from the deck. */
  open(id: string, among?: readonly string[]): void
  close(): void
}

/** `onChange` is told when a card has been opened (it may be new to the deck) or closed. */
export function mountCardView(parent: HTMLElement, onChange: () => void = () => {}): CardView {
  let view: HTMLElement | null = null
  let openId: string | null = null
  /** The cards read on the way to this one, each opened by a link in the last. */
  let trail: string[] = []
  /** The control that opened the first card: focus goes back to it. */
  let openedFrom: string | undefined

  function close(): void {
    if (openId === null) return
    openId = null
    trail = []
    view?.remove()
    view = null
    onChange()
    if (openedFrom)
      parent
        .querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(openedFrom)}"]`)
        ?.focus({ preventScroll: true })
    openedFrom = undefined
  }

  function show(id: string, among: readonly string[]): void {
    const card = deckCard(id)
    const content = FACT_CARDS[id]
    if (!card || !content) return
    if (openId === null) {
      const from = document.activeElement
      openedFrom = from instanceof HTMLElement ? from.dataset.focusKey : undefined
    }
    openId = id
    const isNew = collectCard(id)
    let turned = !isNew && among.length === 0

    const front = h(
      'button',
      {
        type: 'button',
        class: 'card-side card-front',
        attrs: {
          'data-focus-key': 'card-front',
          'aria-label': `${card.title}. Turn the card over to read it`,
        },
      },
      cardWindow(card),
      h(
        'span',
        { class: 'card-name' },
        nameOf(card),
        isNew
          ? h('span', {
              class: 'new-mark',
              textContent: `New card: ${loadSavedData().cards.length} of ${DECK.length}`,
            })
          : null,
      ),
    )
    // The name stays put; the words scroll under it, and fade at the foot while there are more.
    const words = h(
      'div',
      {
        class: 'card-words',
        tabIndex: 0,
        attrs: { role: 'document', 'aria-label': card.title, 'data-focus-key': 'card-words' },
      },
      ...cardWords(content, (next) => {
        trail = [...trail, id]
        show(next, [])
      }),
    )
    const back = h(
      'div',
      { class: 'card-side card-back' },
      h(
        'h3',
        null,
        // The name Professor Oktas gives them (ADR 0072).
        h('span', { class: 'fact-kind', textContent: 'Cloudspotter card' }),
        card.title,
      ),
      words,
    )
    const markMore = () =>
      back.classList.toggle('more', words.scrollTop + words.clientHeight < words.scrollHeight - 4)
    words.onscroll = markMore
    const faces = h('div', { class: 'card-faces' }, front, back)

    const faceUp = (): void => {
      faces.classList.toggle('turned', turned)
      // The side that is face down can't be clicked, focused or read out.
      front.inert = turned
      back.inert = !turned
    }
    const turn = (): void => {
      turned = !turned
      playSound('click')
      faceUp()
      ;(turned ? words : front).focus({ preventScroll: true })
    }
    front.onclick = turn
    back.onclick = (event) => {
      // A click on the text turns it back, but not one on a link, nor the end of a selection.
      const target = event.target
      if (target instanceof Element && target.closest('a, button')) return
      if (window.getSelection()?.toString()) return
      turn()
    }

    const at = among.indexOf(id)
    const leaf = (step: number, text: string, key: string) => {
      const next = among[at + step]
      return among.length > 1
        ? button(text, () => next && show(next, among), key, 'quiet', next === undefined)
        : null
    }
    const before = trail.at(-1)
    const opened = h(
      'div',
      {
        class: `card-view${prefersReducedMotion() ? ' still' : ''}`,
        attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': card.title },
      },
      faces,
      h(
        'div',
        { class: 'card-controls' },
        leaf(-1, 'Previous', 'card-previous'),
        before === undefined
          ? null
          : button(
              `Back to ${FACT_CARDS[before]?.title ?? 'the last card'}`,
              () => {
                trail = trail.slice(0, -1)
                show(before, [])
              },
              'card-back-to',
              'quiet',
            ),
        button('Turn over', turn, 'card-turn', 'quiet'),
        button('Close', close, 'fact-close', 'primary'),
        leaf(1, 'Next', 'card-next'),
      ),
    )
    // A click on the dimmed screen around the card puts it away.
    opened.onclick = (event) => {
      if (event.target === opened) close()
    }
    opened.onkeydown = (event) => {
      const next =
        event.key === 'ArrowRight'
          ? among[at + 1]
          : event.key === 'ArrowLeft'
            ? among[at - 1]
            : undefined
      if (next !== undefined) show(next, among)
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close()
    }
    faceUp()
    if (view) view.replaceWith(opened)
    else parent.append(opened)
    view = opened
    playSound('card-open')
    markMore()
    ;(turned ? words : front).focus({ preventScroll: true })
    onChange()
  }

  return {
    get openId() {
      return openId
    },
    open(id, among = []) {
      trail = []
      show(id, among)
    },
    close,
  }
}
