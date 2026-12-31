// The Cloudspotter cards as a deck to collect (ADR 0074). Simon, 30 December 2026: "Some
// cloudspotter cards are only accessible within the text of other cards, so players have to
// read thoroughly and go in search of them", and "I would also hide a couple of cards inside an
// individual cloudling's traffic history, especially in later levels".

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { collectCard, loadSavedData, resetProgress } from '../../src/game/storage'
import {
  cardsFromLevel,
  cardsLinkedFrom,
  DECK,
  FACT_CARDS,
  hiddenIn,
  LEVELS,
  linkedCards,
  LINKED_ON_SCREEN,
  plainText,
  runLevel,
  stepOfLogCard,
  validateLevel,
} from '../../src/levels'
import { offersHint } from '../../src/ui/panels'

const where = (id: string) => DECK.find((card) => card.id === id)?.where
const hidden = DECK.filter((card) => card.hidden).map((card) => card.id)

/** The finished level's log for one Cloudling, as the trace inspector lists it. */
const logOf = (levelId: number, kiteId: string) => {
  const level = LEVELS.find((each) => each.id === levelId)!
  const { result } = runLevel(level, level.referenceSolution).kiteRuns.find(
    (run) => run.kite.id === kiteId,
  )!
  return [...result.trace, ...(result.responseTrace ?? [])]
}

describe('the deck', () => {
  it('holds every card once, numbered from 1', () => {
    expect(DECK.map((card) => card.id).sort()).toEqual(Object.keys(FACT_CARDS).sort())
    expect(DECK.map((card) => card.number)).toEqual(DECK.map((_, index) => index + 1))
  })

  it('fills whole pages of nine', () => {
    // Simon, 30 December 2026: "The cloud spotter book will have 9 empty slots on each page ...
    // So 72 for now. If we add more it will increase in multiples of 9."
    expect(DECK.length % 9).toBe(0)
  })

  it('has every card within reach', () => {
    // From what the levels offer, their logs and the links on the clouds' own cards, then on
    // from card to card.
    const found = new Set<string>([
      ...LEVELS.flatMap((level) => [
        ...level.factCards,
        ...level.narration.flatMap((step) => linkedCards(step.text)),
        ...(level.logCards ?? []).map((entry) => entry.factCardId),
        ...level.hints.flatMap((hint) => linkedCards(hint.nearAnswer)),
        ...linkedCards(level.footnote ?? ''),
        ...linkedCards(level.aside ?? ''),
        // "What is this?" on each cloud the level has, or has in its tray.
        ...[...level.initialScene.resources, ...level.palette.map((entry) => entry.resource)]
          .map((resource) => resource.kind)
          .filter((kind) => kind in FACT_CARDS),
      ]),
      ...Object.keys(LINKED_ON_SCREEN),
    ])
    for (const id of found) for (const next of cardsLinkedFrom(FACT_CARDS[id]!)) found.add(next)
    expect(Object.keys(FACT_CARDS).filter((id) => !found.has(id))).toEqual([])
  })

  it('links only to cards that exist, and never to the card itself', () => {
    for (const [id, card] of Object.entries(FACT_CARDS))
      for (const next of cardsLinkedFrom(card)) {
        expect(FACT_CARDS[next], `${id} links to ${next}`).toBeDefined()
        expect(next).not.toBe(id)
      }
  })

  it('says where each of the rest is, the hidden ones less plainly', () => {
    expect(where('load-balancer')).toBe('Level 1')
    // Its card is a click away as soon as there is a subnet to click, though Level 2 teaches it.
    expect(where('subnet')).toBe('Level 1')
    expect(where('network-acl')).toMatch(/^Level \d+$/)
    expect(where('transit-gateway')).toBe('Named on another card')
    expect(where('concept-stateful')).toBe("In a Cloudling's log, Level 7")
    expect(where('concept-ephemeral-ports')).toBe('In a hint, Level 9')
    expect(where('concept-six-pillars')).toBe('In the results, Level 4')
    expect(where('aws-shield')).toBe('From Professor Oktas, Level 5')
  })

  it('keeps its word about the links on the clouds’ own cards', () => {
    const source = readFileSync('src/ui/configCards.ts', 'utf8')
    for (const id of Object.keys(LINKED_ON_SCREEN))
      expect(source, id).toMatch(new RegExp(`openFactCard\\('${id}'\\)|^    '${id}',$`, 'm'))
  })
})

describe('a player’s own cards', () => {
  it('are kept in the order they were found, each once, until progress is reset', () => {
    // No browser storage here, so this is what the game remembers for one visit.
    expect(loadSavedData().cards).toEqual([])
    expect(collectCard('vpc')).toBe(true)
    expect(collectCard('direct-connect')).toBe(true)
    expect(collectCard('vpc')).toBe(false)
    expect(loadSavedData().cards).toEqual(['vpc', 'direct-connect'])
    resetProgress()
    expect(loadSavedData().cards).toEqual([])
  })
})

describe('the hidden cards', () => {
  /** Simon, 30 December 2026: in "level summaries", "Oktas speeches" and "the third hint". */
  const HIDDEN_BY_LEVEL: Record<number, string[]> = {
    1: ['vpc-peering', 'transit-gateway', 'site-to-site-vpn', 'direct-connect'],
    2: ['concept-least-privilege'],
    3: ['s3-storage-classes'],
    4: ['concept-six-pillars'],
    5: ['aws-shield'],
    6: ['read-replicas'],
    7: ['concept-stateful', 'traffic-mirroring'],
    8: ['concept-shared-responsibility', 'guardduty'],
    9: ['concept-ephemeral-ports'],
    10: ['concept-mfa'],
    11: ['concept-loose-coupling', 'concept-serverless'],
    12: ['concept-status-codes'],
  }

  it('are eighteen of the seventy-two, with one at least in every level', () => {
    expect(DECK).toHaveLength(72)
    expect(hidden).toHaveLength(18)
    for (const level of LEVELS)
      expect(
        hiddenIn(level.id).map((card) => card.id),
        `Level ${level.id}`,
      ).toEqual(HIDDEN_BY_LEVEL[level.id])
  })

  it('are linked in one place each, so a card found is a place found', () => {
    const links = [
      ...LEVELS.flatMap((level) => [
        ...(level.logCards ?? []).map((entry) => entry.factCardId),
        ...level.hints.flatMap((hint) => linkedCards(hint.nearAnswer)),
        ...linkedCards(level.footnote ?? ''),
        ...linkedCards(level.aside ?? ''),
      ]),
      ...Object.values(FACT_CARDS).flatMap(cardsLinkedFrom),
    ]
    expect(links.filter((id) => hidden.includes(id)).sort()).toEqual([...hidden].sort())
  })

  it('are in a hint only at its last word, never in the two before it', () => {
    for (const level of LEVELS)
      for (const hint of level.hints)
        expect(linkedCards(`${hint.nudge} ${hint.pointer.text}`), level.title).toEqual([])
  })

  it('make a trail from the VPC card, one link at a time', () => {
    expect(cardsLinkedFrom(FACT_CARDS['vpc']!)).toEqual(['vpc-peering'])
    expect(cardsLinkedFrom(FACT_CARDS['vpc-peering']!)).toEqual(['transit-gateway'])
    expect(cardsLinkedFrom(FACT_CARDS['transit-gateway']!)).toEqual(['site-to-site-vpn'])
    expect(cardsLinkedFrom(FACT_CARDS['site-to-site-vpn']!)).toEqual(['direct-connect'])
    // And the two cards about records each lead to one about reading them.
    expect(cardsLinkedFrom(FACT_CARDS['vpc-flow-logs']!)).toEqual(['traffic-mirroring'])
    expect(cardsLinkedFrom(FACT_CARDS['cloudtrail']!)).toEqual(['guardduty'])
    expect(cardsLinkedFrom(FACT_CARDS['lambda-function']!)).toEqual(['concept-serverless'])
  })

  it('are named low on the card that leads to them, below what shows before scrolling', () => {
    for (const card of Object.values(FACT_CARDS)) {
      const texts = [card.body, ...(card.points ?? []), ...card.simplifications]
      texts.forEach((text, index) => {
        if (!linkedCards(text).some((id) => hidden.includes(id))) return
        // The text side shows 512 px of words. Measured in the browser: a link after 761
        // characters is 485 px down, one after 813 is 529.
        const before = texts.slice(0, index).map(plainText).join('').length
        expect(before, `${card.title}: "${plainText(text)}"`).toBeGreaterThan(800)
      })
    }
  })

  it('are in the logs of the finished levels, at the step that raises the question', () => {
    const entries = LEVELS.flatMap((level) =>
      (level.logCards ?? []).map((entry) => ({ level: level.id, entry })),
    )
    expect(entries.map(({ level, entry }) => `${level}:${entry.kiteId}`)).toEqual([
      '7:green-3',
      '11:kaito',
      '12:red-script',
    ])
    const [stateful, coupling, status] = entries.map(({ level, entry }) => {
      const log = logOf(level, entry.kiteId)
      return log[stepOfLogCard(entry, log)]
    })
    // Camila's reply, at the last network ACL on its way out: the ephemeral ports' rule.
    expect(stateful).toMatchObject({ leg: 'response', check: 'nacl', result: 'pass' })
    expect(stateful?.explanation).toContain('Ephemeral 1024–65535 to anywhere')
    // Kaito's upload, where the bucket takes it: his kite goes home, and the queue has the rest.
    expect(coupling).toMatchObject({ leg: 'backend-request', check: 'iam', result: 'pass' })
    expect(coupling?.explanation).toContain('animation-frames-bucket')
    expect(status).toMatchObject({ check: 'waf', result: 'fail' })
    expect(status?.explanation).toContain('403 Forbidden')
  })

  it('can still be reached in a hint once the objective is met, when the level is done', () => {
    // Before that, a met objective offers nothing more, as it always has.
    expect(offersHint(0, true, false)).toBe(false)
    expect(offersHint(1, false, false)).toBe(true)
    for (const tier of [0, 1, 2]) expect(offersHint(tier, true, true)).toBe(true)
    expect(offersHint(3, true, true)).toBe(false)
  })

  it('stay out of a log without that step', () => {
    const level = LEVELS.find((each) => each.id === 12)!
    const entry = level.logCards![0]!
    expect(stepOfLogCard(entry, logOf(12, 'aoi'))).toBe(-1)
    // Before the web ACL is there, the attacker's log says nothing of a 403.
    const early = runLevel(level, level.initialScene).kiteRuns.find(
      (run) => run.kite.id === entry.kiteId,
    )
    if (early) expect(stepOfLogCard(entry, early.result.trace)).toBe(-1)
  })

  it('must name a card, a Cloudling and the words of the link', () => {
    const level = structuredClone(LEVELS.find((each) => each.id === 7)!)
    level.logCards = [
      { kiteId: 'nobody', leg: 'request', check: 'route', factCardId: 'no-such-card', text: ' ' },
    ]
    level.aside = 'See [this](card:no-aside).'
    level.hints[0]!.nearAnswer = 'Try [that](card:no-hint).'
    expect(validateLevel(level, Object.keys(FACT_CARDS))).toEqual([
      'aside: links to a fact card "no-aside" that does not exist',
      'hints[0].nearAnswer: links to a fact card "no-hint" that does not exist',
      'logCards[0].factCardId: there is no fact card "no-such-card"',
      'logCards[0].kiteId: there is no Cloudling "nobody"',
      'logCards[0].text: expected the words of the link',
    ])
  })
})

describe("a level's results", () => {
  const level = LEVELS.find((each) => each.id === 1)!
  const shown = (found: string[]) => cardsFromLevel(level, found).map((card) => card.id)

  it('show the cards it hands out, found or not', () => {
    expect(shown([])).toEqual(level.factCards)
    expect(shown([...level.factCards].reverse())).toEqual(level.factCards)
  })

  it('add each hidden card of the level as it is found, in that order', () => {
    // Simon, 31 December 2026: "I actually found 4 hidden cards by tapping through all the linked
    // cards under the VPC card, but it didn't add the graphic icons for the card."
    const trail = ['vpc-peering', 'transit-gateway', 'site-to-site-vpn', 'direct-connect']
    expect(
      hiddenIn(1)
        .map((card) => card.id)
        .sort(),
    ).toEqual([...trail].sort())
    trail.forEach((_, count) =>
      expect(shown(['vpc', ...trail.slice(0, count + 1)])).toEqual([
        ...level.factCards,
        ...trail.slice(0, count + 1),
      ]),
    )
    // One hidden in another level isn't this one's to show.
    const elsewhere = hiddenIn(2)[0]!.id
    expect(shown([elsewhere])).toEqual(level.factCards)
  })

  it('can come to show every card that belongs to any level, once each', () => {
    for (const each of LEVELS) {
      const all = cardsFromLevel(
        each,
        DECK.map((card) => card.id),
      ).map((card) => card.id)
      expect(new Set(all).size, `Level ${each.id}`).toBe(all.length)
      expect(all).toHaveLength(each.factCards.length + hiddenIn(each.id).length)
    }
  })
})
