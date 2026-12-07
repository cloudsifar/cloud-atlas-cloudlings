// Every fact card links to the official AWS documentation (Simon, 7 December 2026: "links to
// official AWS docs throughout the game"), and no player sees a page number still to come.

import { describe, expect, it } from 'vitest'
import { cloudAtlasPage, FACT_CARDS, LEVELS } from '../../src/levels'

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
})
