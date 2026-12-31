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

  it('says the minute of the crowd’s run a kite flies at (ADR 0046)', () => {
    const felix: Kite = {
      id: 'green-4',
      kind: 'friendly',
      name: 'Felix, poet with a small press in Hamburg',
      groundPosition: 3,
      ip: '203.0.113.24',
      destinationId: 'alb',
      port: 443,
      payload: 'clean',
      atMinute: 10,
      label: 'checks his reading',
      says: 'Still booked?',
    }
    expect(traceTitles(felix, 'checks his reading').subtitle).toBe(
      'Poet with a small press in Hamburg · green kite from 203.0.113.24 · port 443 · minute 10',
    )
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

describe('each chapter’s cast', () => {
  const firstNames = (slug: string) => {
    const level = LEVELS.find((candidate) => candidate.slug === slug)
    if (!level) throw new Error(`no level "${slug}"`)
    return level.population.flatMap((kite) => (kite.name ? [splitName(kite.name).first] : []))
  }

  it('brings Frankfurt’s cast back through its chapter (ADR 0040)', () => {
    // The other two in the queue are known by what they are (Simon, 29 December 2026), and so
    // are the two at the Skyway, there from the start (31 December).
    expect(firstNames('skyway')).toEqual(['Lena', 'Felix', 'Visitor A', 'Visitor B'])
    expect(firstNames('crowd-day')).toEqual(['Hannah', 'Jonas', 'Visitor A', 'Visitor B'])
    expect(firstNames('storm-front')).toEqual(['Lena', 'Hannah', 'Jonas', 'Felix'])
  })

  it('gathers all four in Level 6: the couple from Level 4 joins the couple from Level 5 (ADR 0046)', () => {
    // Simon: "all 4 German cloudling characters are present in level 6".
    const finale = firstNames('storm-front')
    const cast = [...firstNames('skyway'), ...firstNames('crowd-day')]
    for (const name of cast.filter((each) => !each.startsWith('Visitor ')))
      expect(finale, name).toContain(name)
    // And none of Level 6's regulars is left anonymous.
    const level = LEVELS.find((candidate) => candidate.slug === 'storm-front')
    expect(level?.population.every((kite) => kite.name !== undefined)).toBe(true)
  })

  it('names São Paulo’s Cloudlings, and leaves N. Virginia’s unnamed (ADR 0039)', () => {
    expect(firstNames('the-wrong-kite')).toEqual(['Beatriz', 'Larissa', 'Camila'])
    expect(firstNames('under-lock')).toEqual(['Beatriz', 'Larissa', 'Rafael', 'Gabriel'])
    expect(firstNames('no-keys-at-the-door')).toEqual(['Beatriz', 'Camila', 'Gabriel', 'Thiago'])
    for (const slug of ['first-kite', 'into-the-middle', 'the-rain-store'])
      expect(firstNames(slug)).toEqual([])
  })

  it('gives a Cloudling who comes back the same name and role every time', () => {
    const known = new Map<string, string>()
    for (const level of LEVELS)
      for (const kite of level.population) {
        if (!kite.name) continue
        const first = splitName(kite.name).first
        expect(known.get(first) ?? kite.name, `${first} in Level ${level.id}`).toBe(kite.name)
        known.set(first, kite.name)
      }
  })
})
