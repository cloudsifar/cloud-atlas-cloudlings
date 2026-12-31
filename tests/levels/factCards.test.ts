// Every fact card links to the official AWS documentation (Simon, 7 December 2026: "links to
// official AWS docs throughout the game"), and no player sees a page number still to come.

import { describe, expect, it } from 'vitest'
import { cloudAtlasPage, FACT_CARDS, LEVELS, plainText, type FactCard } from '../../src/levels'

describe('fact cards', () => {
  const cards = Object.entries(FACT_CARDS)

  it('each links to at least one page of the official AWS docs', () => {
    for (const [id, card] of cards) {
      expect(card.awsDocs.length, id).toBeGreaterThan(0)
      for (const page of card.awsDocs) {
        expect(page.url, id).toMatch(/^https:\/\/docs\.aws\.amazon\.com\/\S+\.html$/)
        expect(page.title.trim().length, id).toBeGreaterThan(0)
      }
      const urls = card.awsDocs.map((page) => page.url)
      expect(new Set(urls).size, `${id} links a page twice`).toBe(urls.length)
    }
  })

  it('shows a Cloud Atlas page only once Simon has given it', () => {
    for (const [id, card] of cards) {
      if (card.atlasPage.startsWith('TODO')) expect(cloudAtlasPage(card), id).toBeUndefined()
      else expect(cloudAtlasPage(card), id).toBe(card.atlasPage)
    }
    expect(cloudAtlasPage({ ...FACT_CARDS['vpc']!, atlasPage: '12' })).toBe('12')
  })

  it('covers every card a level offers', () => {
    for (const level of LEVELS)
      for (const id of level.factCards)
        expect(FACT_CARDS[id], `Level ${level.id}: ${id}`).toBeDefined()
  })

  it('each have enough to say to fill the back of the card', () => {
    // Simon, 30 December 2026: "Every card should at minimum have enough text to fill the back
    // of the card. Otherwise it feels underwritten."
    //
    // The back shows 512 px of text. This works out a card's height from its letters, which was
    // fitted to the measured heights of all 72 cards before and after the short ones were
    // filled out: every card that fell short came to 515 or less, every full one to 538 or more.
    const height = (card: FactCard): number => {
      const lines = (text: string, letters: number) =>
        Math.ceil(plainText(text).length / letters) * 22
      const listed = [...(card.points ?? []), ...card.simplifications]
      return (
        lines(card.body, 50) +
        listed.reduce((sum, text) => sum + lines(text, 48) + 7, 0) +
        (card.simplifications.length > 0 ? 40 : 0) +
        card.awsDocs.length * 26 +
        43
      )
    }
    for (const [id, card] of Object.entries(FACT_CARDS))
      expect(height(card), id).toBeGreaterThan(525)
  })
})
