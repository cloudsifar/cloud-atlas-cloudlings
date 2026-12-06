// The interface's regional colours (Simon, 6 December 2026; ADR 0038): his palette for
// each region, the neutral menu, and the rule he gave with it: "make changes so the
// contrast ensures everything is legible". Text needs 4.5:1 against what it sits on, and
// a focus ring or outline 3:1 (WCAG 2.2, 1.4.3 and 1.4.11).

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  contrastRatio,
  INK,
  INK_SOFT,
  mix,
  NEUTRAL_UI,
  PAPER,
  REGION_UI,
  themeVariables,
} from '../../src/game/uiTheme'
import { LEVELS, REGION_CODES } from '../../src/levels'

const TEXT = 4.5
const MARK = 3

/** The custom properties set in styles.css's `:root`. */
const root = (() => {
  const css = readFileSync('src/ui/styles.css', 'utf8')
  const block = /:root\s*{([^}]*)}/.exec(css)?.[1] ?? ''
  return Object.fromEntries(
    [...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((match) => [match[1], match[2]?.trim()]),
  )
})()
const cssColour = (name: string) => {
  const value = root[name]
  if (!value) throw new Error(`styles.css has no ${name}`)
  return value.toUpperCase()
}

const themes = { ...REGION_UI, neutral: NEUTRAL_UI }

describe('Simon’s palette', () => {
  it('gives each region his fill, halftone and pop', () => {
    expect(REGION_UI['us-east-1']).toMatchObject({
      fill: '#EBC3B0',
      halftone: '#8EA1B2',
      pop: '#D98A76',
    })
    expect(REGION_UI['sa-east-1']).toMatchObject({
      fill: '#F0DCA8',
      halftone: '#8BB8AC',
      pop: '#D69378',
    })
    expect(REGION_UI['ap-northeast-1']).toMatchObject({
      fill: '#F5DCE0',
      halftone: '#B3A8C9',
      pop: '#9BB59B',
    })
    expect(REGION_UI['eu-central-1']).toMatchObject({ fill: '#E3DDD3', halftone: '#85998D' })
    expect([PAPER, INK]).toEqual(['#FAF8F5', '#3A3532'])
  })

  it('lightens only Germany’s pop, which carried ink at 4.02:1, and by little', () => {
    expect(contrastRatio(INK, '#B58994')).toBeLessThan(TEXT)
    expect(REGION_UI['eu-central-1'].pop).toBe('#BD969F')
    expect(contrastRatio(INK, REGION_UI['eu-central-1'].pop)).toBeGreaterThanOrEqual(TEXT)
  })

  it('dresses each level in its region: North America, Germany, South America, Japan', () => {
    const regionOf = (id: number) => LEVELS.find((level) => level.id === id)?.region
    expect([1, 2, 3].map(regionOf)).toEqual(['us-east-1', 'us-east-1', 'us-east-1'])
    expect([4, 5, 6].map(regionOf)).toEqual(['eu-central-1', 'eu-central-1', 'eu-central-1'])
    expect([7, 8, 9].map(regionOf)).toEqual(['sa-east-1', 'sa-east-1', 'sa-east-1'])
    expect([10, 11, 12].map(regionOf)).toEqual([
      'ap-northeast-1',
      'ap-northeast-1',
      'ap-northeast-1',
    ])
    for (const region of REGION_CODES) expect(REGION_UI[region]).toBeDefined()
  })
})

describe('legibility in every theme', () => {
  it('ink and soft ink on paper', () => {
    expect(contrastRatio(INK, PAPER)).toBeGreaterThanOrEqual(TEXT)
    expect(contrastRatio(INK_SOFT, PAPER)).toBeGreaterThanOrEqual(TEXT)
  })

  for (const [name, theme] of Object.entries(themes)) {
    const soft = themeVariables(theme)['--fill-soft']!

    it(`${name}: ink and soft ink on the fill (tabs, card headers, nameplates)`, () => {
      expect(contrastRatio(INK, theme.fill)).toBeGreaterThanOrEqual(TEXT)
      expect(contrastRatio(INK_SOFT, theme.fill)).toBeGreaterThanOrEqual(TEXT)
    })

    it(`${name}: text on the pop (active buttons, number badges)`, () => {
      expect(contrastRatio(theme.onPop, theme.pop)).toBeGreaterThanOrEqual(TEXT)
    })

    it(`${name}: ink and soft ink on the soft fill (form rows, hints)`, () => {
      expect(soft).toBe(mix(theme.fill, PAPER, 0.3))
      expect(contrastRatio(INK, soft)).toBeGreaterThanOrEqual(TEXT)
      expect(contrastRatio(INK_SOFT, soft)).toBeGreaterThanOrEqual(TEXT)
    })

    it(`${name}: links, and the colours that mean something, on paper and on the fill`, () => {
      // A card header (fill) holds a "What is this?" link; panels (paper) hold the rest.
      for (const colour of ['--link', '--good', '--bad'].map(cssColour)) {
        expect(contrastRatio(colour, PAPER), colour).toBeGreaterThanOrEqual(TEXT)
        expect(contrastRatio(colour, theme.fill), colour).toBeGreaterThanOrEqual(TEXT)
      }
      // The blue "over here" pulse is drawn on paper: card sections and field labels.
      expect(contrastRatio(cssColour('--attention'), PAPER)).toBeGreaterThanOrEqual(TEXT)
      // A red kite's speaker, in its bubble: on the nameplate and on paper.
      expect(contrastRatio('#7C1D1D', theme.fill)).toBeGreaterThanOrEqual(TEXT)
    })

    it(`${name}: the focus ring and the narrator's outline show against the fill`, () => {
      const point = cssColour('--point')
      expect(contrastRatio(point, PAPER)).toBeGreaterThanOrEqual(MARK)
      expect(contrastRatio(point, theme.fill)).toBeGreaterThanOrEqual(MARK)
    })
  }
})

describe('one source for the colours', () => {
  it('styles.css starts from the neutral theme, for the start screen and the menu', () => {
    expect(cssColour('--paper')).toBe(PAPER)
    expect(cssColour('--ink')).toBe(INK)
    expect(cssColour('--ink-soft')).toBe(INK_SOFT)
    for (const [name, value] of Object.entries(themeVariables(NEUTRAL_UI)))
      expect(cssColour(name), name).toBe(value.toUpperCase())
  })

  it('a region sets only its fill, halftone and pop: the colours that mean something stay', () => {
    // Green got through, red stopped, blue "over here": never part of a region's theme.
    for (const theme of Object.values(REGION_UI)) {
      expect(Object.keys(themeVariables(theme)).sort()).toEqual([
        '--fill',
        '--fill-soft',
        '--halftone',
        '--on-pop',
        '--pop',
        '--shade',
      ])
    }
    expect(cssColour('--good')).toBe('#23602E')
    expect(cssColour('--bad')).toBe('#8F1F1F')
    expect(cssColour('--attention')).toBe('#2F6FB8')
  })

  it('casts the halftone at 30% behind pop-ups', () => {
    expect(themeVariables(REGION_UI['ap-northeast-1'])['--shade']).toBe('rgba(179, 168, 201, 0.3)')
  })
})
