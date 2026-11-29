// Named Cloudlings (Level 10's artists): the sky and the trace show who each one is,
// not only the colour of their kite. Presentation only; no AWS behaviour here.

import { describe, expect, it } from 'vitest'
import { splitName, traceTitles } from '../../src/game/labels'
import { landedLabel, LEVELS, type Kite } from '../../src/levels'

const base: Kite = {
  id: 'green-1',
  kind: 'friendly',
  groundPosition: 0,
  ip: '198.51.100.10',
  destinationId: 'alb',
  port: 443,
  payload: 'clean',
  label: 'uploads key frame 12',
  says: 'Hello',
}

describe('splitName', () => {
  it('splits a name from its role at the first comma', () => {
    expect(splitName('Aoi, key animator')).toEqual({ first: 'Aoi', role: 'key animator' })
    expect(splitName('A stranger, not from the studio')).toEqual({
      first: 'A stranger',
      role: 'not from the studio',
    })
  })

  it('keeps a name without a role whole', () => {
    expect(splitName('Aoi')).toEqual({ first: 'Aoi' })
    expect(splitName('Aoi, ')).toEqual({ first: 'Aoi' })
  })
})

describe('traceTitles', () => {
  it('leads with the name and puts the role and kite colour in the small print', () => {
    const titles = traceTitles({ ...base, name: 'Aoi, key animator' }, 'uploads key frame 12')
    expect(titles.heading).toBe('Aoi: uploads key frame 12')
    expect(titles.subtitle).toBe('Key animator · green kite from 198.51.100.10 · port 443')
  })

  it('keeps the kite colour as the heading when the Cloudling has no name', () => {
    const titles = traceTitles(base, 'uploads key frame 12')
    expect(titles.heading).toBe('Green kite: uploads key frame 12')
    expect(titles.subtitle).toBe('From 198.51.100.10 · port 443')
  })

  it('marks a malicious payload and names a red kite', () => {
    const titles = traceTitles(
      { ...base, kind: 'hostile', payload: 'malicious', name: 'A stranger, not from the studio' },
      'reached the studio app',
    )
    expect(titles.heading).toBe('A stranger: reached the studio app')
    expect(titles.subtitle).toBe(
      'Not from the studio · red kite from 198.51.100.10 · port 443 · malicious payload',
    )
  })

  it("names every one of Level 10's Cloudlings by first name", () => {
    const level = LEVELS.find((candidate) => candidate.slug === 'shared-ground')
    if (!level) throw new Error('Level 10 is missing')
    const firsts = level.population.map((kite) => (kite.name ? splitName(kite.name).first : ''))
    expect(firsts).toEqual(['Aoi', 'Haruto', 'Mei', 'Ren', 'Sora', 'A stranger'])
    for (const kite of level.population) {
      const heading = traceTitles(kite, landedLabel(kite, 'delivered')).heading
      expect(heading.startsWith(`${splitName(kite.name ?? '').first}: `)).toBe(true)
    }
  })
})
