// The Cloudspotter cards as a deck to collect (ADR 0074). Simon, 30 December 2026: "Some
// cloudspotter cards are only accessible within the text of other cards, so players have to
// read thoroughly and go in search of them."
//
// Where a card is found is worked out from the content itself, so the deck can't disagree
// with the levels: a level offers it, or its words link to it, or a Cloudling's log does, or
// only another card does. A card found in one of the last two ways alone is a hidden one.

import type { TraceStep } from '../engine'
import { FACT_CARDS, LEVELS, type FactCard } from './loader'
import { textSegments } from './markup'
import type { LogCard } from './schema'

export type DeckCard = {
  id: string
  /** Its place in the deck, from 1: the number in its corners. */
  number: number
  title: string
  /** Found only through another card's text or in a Cloudling's log. */
  hidden: boolean
  /** Where to look for it, for a player who hasn't found it. */
  where: string
}

/**
 * Cards opened from a subnet's own card or a cloud's, by the first level that has it. A cloud's
 * "What is this?" needs no line here: its card has the name of its kind.
 */
export const LINKED_ON_SCREEN: Record<string, number> = {
  subnet: 1,
  'route-table': 1,
  'concept-listener': 1,
}

/** The cards a text links to, in order. */
export function linkedCards(text: string): string[] {
  return textSegments(text).flatMap((segment) =>
    segment.factCardId === undefined ? [] : [segment.factCardId],
  )
}

/** The cards another card's own text leads to. */
export function cardsLinkedFrom(card: FactCard): string[] {
  return [card.body, ...(card.points ?? []), ...card.simplifications].flatMap(linkedCards)
}

/** The first level in which a card can be opened without hunting for it. */
function firstLevelWith(id: string): number | undefined {
  const offered = LEVELS.find(
    (level) =>
      level.factCards.includes(id) ||
      level.initialScene.resources.some((resource) => resource.kind === id) ||
      level.palette.some((entry) => entry.resource.kind === id) ||
      level.narration.some((step) => linkedCards(step.text).includes(id)),
  )?.id
  const linked = LINKED_ON_SCREEN[id]
  return offered === undefined || linked === undefined
    ? (offered ?? linked)
    : Math.min(offered, linked)
}

/** Which step of a log a hidden card's link is under: the last that fits, or -1. */
export function stepOfLogCard(entry: LogCard, steps: readonly TraceStep[]): number {
  return steps
    .map(
      (step) =>
        step.leg === entry.leg &&
        step.check === entry.check &&
        (entry.result === undefined || step.result === entry.result),
    )
    .lastIndexOf(true)
}

const placed = Object.entries(FACT_CARDS).map(([id, card]) => {
  const level = firstLevelWith(id)
  const logs = LEVELS.find((each) => each.logCards?.some((entry) => entry.factCardId === id))
  return {
    id,
    title: card.title,
    hidden: level === undefined,
    where:
      level !== undefined
        ? `Level ${level}`
        : logs
          ? `In a Cloudling's log, Level ${logs.id}`
          : 'Named on another card',
  }
})

/** Every card there is: those the levels offer first, then the hidden ones. */
export const DECK: DeckCard[] = [
  ...placed.filter((card) => !card.hidden),
  ...placed.filter((card) => card.hidden),
].map((card, index) => ({ ...card, number: index + 1 }))

export function deckCard(id: string): DeckCard | undefined {
  return DECK.find((card) => card.id === id)
}
