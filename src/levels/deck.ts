// The Cloudspotter cards as a deck to collect (ADR 0074). Simon, 30 December 2026: "Some
// cloudspotter cards are only accessible within the text of other cards, so players have to
// read thoroughly and go in search of them."
//
// Where a card is found is worked out from the content itself, so the deck can't disagree
// with the levels. A level offers a card in its results, or links to it in its narration, or has
// the thing itself in its sky. A card that none of them has is a hidden one: it is linked only
// from a third hint, a results footnote, Professor Oktas's aside, a log or another card.

import type { TraceStep } from '../engine'
import { FACT_CARDS, LEVELS, type FactCard } from './loader'
import { textSegments } from './markup'
import type { Level, LogCard } from './schema'

export type DeckCard = {
  id: string
  /** Its place in the deck, from 1: the number in its corners. */
  number: number
  title: string
  /** Found only by reading closely: hints, results, logs, Professor Oktas or another card. */
  hidden: boolean
  /** The level it belongs to. */
  level: number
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

/** The hiding places a level has of its own, and how the deck speaks of each. */
const HIDING_PLACES: { says: string; cardsIn(level: Level): string[] }[] = [
  {
    says: 'In a hint',
    cardsIn: (level) => level.hints.flatMap((hint) => linkedCards(hint.nearAnswer)),
  },
  { says: 'In the results', cardsIn: (level) => linkedCards(level.footnote ?? '') },
  { says: 'From Professor Oktas', cardsIn: (level) => linkedCards(level.aside ?? '') },
  {
    says: "In a Cloudling's log",
    cardsIn: (level) => (level.logCards ?? []).map((entry) => entry.factCardId),
  },
]

/** Where a card is, and the level it belongs to: for one named on another card, that card's. */
function placeOf(
  id: string,
  seen: string[] = [],
): { level: number; where: string; hidden: boolean } {
  const offered = firstLevelWith(id)
  if (offered !== undefined) return { level: offered, where: `Level ${offered}`, hidden: false }
  for (const level of LEVELS)
    for (const place of HIDING_PLACES)
      if (place.cardsIn(level).includes(id))
        return { level: level.id, where: `${place.says}, Level ${level.id}`, hidden: true }
  const parent = Object.keys(FACT_CARDS).find(
    (other) => !seen.includes(other) && cardsLinkedFrom(FACT_CARDS[other]!).includes(id),
  )
  // A card nothing leads to has no level: a test fails before a player could miss it.
  const level = parent === undefined ? 0 : placeOf(parent, [...seen, id]).level
  return { level, where: 'Named on another card', hidden: true }
}

const placed = Object.entries(FACT_CARDS).map(([id, card]) => ({
  id,
  title: card.title,
  ...placeOf(id),
}))

/** Every card there is: those the levels offer first, then the hidden ones. */
export const DECK: DeckCard[] = [
  ...placed.filter((card) => !card.hidden),
  ...placed.filter((card) => card.hidden),
].map((card, index) => ({ ...card, number: index + 1 }))

export function deckCard(id: string): DeckCard | undefined {
  return DECK.find((card) => card.id === id)
}

/** The cards hidden in a level, those on its own cards included. */
export function hiddenIn(levelId: number): DeckCard[] {
  return DECK.filter((card) => card.hidden && card.level === levelId)
}

/**
 * The cards a level's results show: those it hands to whoever finishes it, then the ones hidden in it
 * that the player has found, in the order they were found. Simon, 31 December 2026: "Each time a card
 * is found it should update the display of 'Cards from this level'".
 */
export function cardsFromLevel(
  level: Pick<Level, 'id' | 'factCards'>,
  found: readonly string[],
): DeckCard[] {
  const hidden = hiddenIn(level.id)
  return [
    ...level.factCards.flatMap((id) => deckCard(id) ?? []),
    ...found.flatMap((id) => hidden.find((card) => card.id === id) ?? []),
  ]
}
