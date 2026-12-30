// The deck (ADR 0074). Simon, 30 December 2026: "I want the cloudspotter cards to resemble an
// actual deck of cards in the menu. They can sit bottom right next to the menu screen for level
// 12", and "keep the deck closed from the start": a player has the cards they have found, and
// the rest are grey.

import { loadSavedData, playSound } from '../game'
import { DECK, type DeckCard } from '../levels'
import { cardPicture, miniCard, mountCardView } from './cardView'
import { button, h } from './dom'

const isFound = (card: DeckCard): boolean => loadSavedData().cards.includes(card.id)

function countFound(cards: readonly DeckCard[]): string {
  return `${cards.filter(isFound).length} of ${cards.length} found`
}

/** The pile on the menu, face down: a click spreads it out. */
export function renderPile(onOpen: () => void): HTMLElement {
  const cloud = h('img', { class: 'pile-cloud', alt: '', draggable: false })
  cloud.src = cardPicture('ec2-instance')
  return h(
    'section',
    { class: 'deck-corner' },
    h('h2', { textContent: 'Cloudspotter cards' }),
    h(
      'button',
      {
        type: 'button',
        class: 'deck-pile',
        onclick: () => {
          playSound('card-open')
          onOpen()
        },
        attrs: {
          'data-focus-key': 'deck',
          'aria-label': `Open your deck of Cloudspotter cards: ${countFound(DECK)}`,
        },
      },
      h('span', { class: 'pile-card' }),
      h('span', { class: 'pile-card' }),
      h('span', { class: 'pile-card top' }, cloud),
    ),
    h('p', { class: 'deck-count', textContent: countFound(DECK) }),
    h('p', {
      class: 'note',
      textContent:
        'Open a card anywhere in the game and it joins your deck. Some are hidden: in hints, in logs, on other cards, or in something Professor Oktas says.',
    }),
  )
}

/** The deck spread out, in place of the menu. */
export function mountDeck(root: HTMLElement, toMenu: () => void): void {
  const spread = h('div', { class: 'deck-spread' })
  const count = h('p', { class: 'deck-count' })
  const page = h(
    'div',
    { class: 'menu deck-page', tabIndex: -1 },
    h(
      'header',
      { class: 'deck-head' },
      h('h1', { class: 'title-logo small', textContent: 'Your deck' }),
      count,
      button('Back to the menu', toMenu, 'deck-close', 'primary'),
    ),
    spread,
  )
  root.replaceChildren(page)
  const view = mountCardView(root, deal)

  function deal(): void {
    const found = DECK.filter(isFound).map((card) => card.id)
    count.textContent = found.length === DECK.length ? 'Every card found' : countFound(DECK)
    const row = (title: string, cards: DeckCard[]) => [
      h('h2', null, title, h('span', { class: 'deck-count', textContent: countFound(cards) })),
      h(
        'div',
        { class: 'deck-row' },
        ...cards.map((card) =>
          h(
            'div',
            { class: 'deck-place' },
            miniCard(card, isFound(card), (id) => view.open(id, found)),
            h('p', { class: 'where', textContent: isFound(card) ? '' : card.where }),
          ),
        ),
      ),
    ]
    spread.replaceChildren(
      ...row(
        'From the levels',
        DECK.filter((card) => !card.hidden),
      ),
      ...row(
        'Hidden',
        DECK.filter((card) => card.hidden),
      ),
    )
  }

  deal()
  page.onkeydown = (event) => {
    if (event.key === 'Escape') toMenu()
  }
  page.querySelector<HTMLElement>('[data-focus-key="deck-close"]')?.focus()
}
