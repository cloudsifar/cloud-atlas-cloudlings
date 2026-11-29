// The offline stand-in for Vitest (tools/offline/vitest-shim.ts, ADR 0002) must never
// pass a check that Vitest fails, or a test passes in the sandbox and fails on `npm test`.
// That happened on 29 November 2026: `expect(undefined).toMatch(/\S/)` passed offline,
// because the stand-in turned undefined into the text "undefined".
//
// Each case below says what Vitest 4.1.12 does, read from its source
// (node_modules/@vitest/expect/dist/index.js and the chai assertions it calls). Every
// case is run through the stand-in and through the `expect` imported from "vitest".
// Under `npm test` that is real Vitest, so this file also checks the table itself;
// offline, "vitest" is the stand-in, and the table is what holds it to Vitest.

import { describe, expect, it } from 'vitest'
import { expect as standIn } from '../../tools/offline/vitest-shim'

type Expect = typeof standIn
type Case = { name: string; run: (check: Expect) => void; vitest: 'pass' | 'fail' }

const outcome = (run: () => void): 'pass' | 'fail' => {
  try {
    run()
    return 'pass'
  } catch {
    return 'fail'
  }
}

const cases: Case[] = [
  // toMatch takes only a string, even under .not.
  { name: 'toMatch on a string', run: (c) => c('abc').toMatch(/b/), vitest: 'pass' },
  { name: 'toMatch on undefined', run: (c) => c(undefined).toMatch(/\S/), vitest: 'fail' },
  { name: '.not.toMatch on undefined', run: (c) => c(undefined).not.toMatch(/x/), vitest: 'fail' },
  { name: 'toMatch on a number', run: (c) => c(5).toMatch(/5/), vitest: 'fail' },

  // toContain compares array items with ===; toContainEqual compares them deeply.
  {
    name: 'toContain an equal object',
    run: (c) => c([{ a: 1 }]).toContain({ a: 1 }),
    vitest: 'fail',
  },
  { name: 'toContain a number', run: (c) => c([1, 2]).toContain(2), vitest: 'pass' },
  { name: 'toContain in a string', run: (c) => c('abc').toContain('b'), vitest: 'pass' },
  { name: 'toContain in a Set', run: (c) => c(new Set([1])).toContain(1), vitest: 'pass' },
  { name: 'toContain in null', run: (c) => c(null).toContain(1), vitest: 'fail' },
  { name: '.not.toContain in null', run: (c) => c(null).not.toContain(1), vitest: 'fail' },
  {
    name: 'toContainEqual an equal object',
    run: (c) => c([{ a: 1, b: undefined }]).toContainEqual({ a: 1 }),
    vitest: 'pass',
  },

  // toEqual treats a property set to undefined as absent; arrays must be the same length.
  {
    name: 'toEqual ignores undefined properties',
    run: (c) => c({ a: 1, b: undefined }).toEqual({ a: 1 }),
    vitest: 'pass',
  },
  {
    name: '.not.toEqual with only an undefined property different',
    run: (c) => c({ a: 1, b: undefined }).not.toEqual({ a: 1 }),
    vitest: 'fail',
  },
  {
    name: 'toEqual arrays of different length',
    run: (c) => c([1]).toEqual([1, undefined]),
    vitest: 'fail',
  },
  {
    name: 'toEqual Sets in another order',
    run: (c) => c(new Set([1, 2])).toEqual(new Set([2, 1])),
    vitest: 'pass',
  },
  {
    name: 'toEqual Maps with a different value',
    run: (c) => c(new Map([['a', 1]])).toEqual(new Map([['a', 2]])),
    vitest: 'fail',
  },
  { name: 'toEqual an array and an object', run: (c) => c([]).toEqual({}), vitest: 'fail' },

  // toHaveLength needs a length (or a Set's or Map's size), even under .not.
  { name: 'toHaveLength on an array', run: (c) => c([1, 2]).toHaveLength(2), vitest: 'pass' },
  { name: 'toHaveLength on a string', run: (c) => c('ab').toHaveLength(2), vitest: 'pass' },
  { name: 'toHaveLength on a Set', run: (c) => c(new Set([1])).toHaveLength(1), vitest: 'pass' },
  { name: 'toHaveLength on a number', run: (c) => c(5).toHaveLength(1), vitest: 'fail' },
  { name: '.not.toHaveLength on a number', run: (c) => c(5).not.toHaveLength(1), vitest: 'fail' },
  { name: 'toHaveLength on undefined', run: (c) => c(undefined).toHaveLength(0), vitest: 'fail' },

  // The number comparisons take only numbers, even under .not.
  { name: 'toBeGreaterThan on numbers', run: (c) => c(2).toBeGreaterThan(1), vitest: 'pass' },
  {
    name: 'toBeGreaterThan on undefined',
    run: (c) => c(undefined).toBeGreaterThan(0),
    vitest: 'fail',
  },
  {
    name: '.not.toBeGreaterThan on undefined',
    run: (c) => c(undefined).not.toBeGreaterThan(0),
    vitest: 'fail',
  },
  { name: 'toBeLessThan on a string', run: (c) => c('1').toBeLessThan(2), vitest: 'fail' },
  {
    name: '.not.toBeLessThanOrEqual on undefined',
    run: (c) => c(undefined).not.toBeLessThanOrEqual(0),
    vitest: 'fail',
  },
  {
    name: '.not.toBeGreaterThanOrEqual on null',
    run: (c) => c(null).not.toBeGreaterThanOrEqual(0),
    vitest: 'fail',
  },

  // toBeCloseTo: within half of 10^-digits, and equal infinities pass.
  { name: 'toBeCloseTo 0.1 + 0.2', run: (c) => c(0.1 + 0.2).toBeCloseTo(0.3), vitest: 'pass' },
  { name: 'toBeCloseTo infinity', run: (c) => c(Infinity).toBeCloseTo(Infinity), vitest: 'pass' },
  { name: 'toBeCloseTo 1 and 2', run: (c) => c(1).toBeCloseTo(2), vitest: 'fail' },

  // toMatchObject: a subset of an object's properties, but arrays match whole.
  {
    name: 'toMatchObject a subset',
    run: (c) => c({ a: 1, b: 2 }).toMatchObject({ a: 1 }),
    vitest: 'pass',
  },
  {
    name: 'toMatchObject an array with an item missing',
    run: (c) => c({ list: [1, 2, 3] }).toMatchObject({ list: [1, 2] }),
    vitest: 'fail',
  },
  {
    name: 'toMatchObject items of an array as subsets',
    run: (c) => c({ list: [{ a: 1, b: 2 }] }).toMatchObject({ list: [{ a: 1 }] }),
    vitest: 'pass',
  },
  {
    name: 'toMatchObject a property that is absent',
    run: (c) => c({}).toMatchObject({ a: undefined }),
    vitest: 'fail',
  },

  // toThrow needs a function.
  {
    name: 'toThrow a matching message',
    run: (c) =>
      c(() => {
        throw new Error('boom')
      }).toThrow('boo'),
    vitest: 'pass',
  },
  {
    name: 'toThrow a message that does not match',
    run: (c) =>
      c(() => {
        throw new Error('boom')
      }).toThrow(/bang/),
    vitest: 'fail',
  },
  {
    name: 'toThrow from a function that returns',
    run: (c) => c(() => 1).toThrow(),
    vitest: 'fail',
  },
  { name: 'toThrow on a value that is not a function', run: (c) => c(5).toThrow(), vitest: 'fail' },
]

describe('the offline stand-in for Vitest', () => {
  for (const each of cases) {
    it(`${each.name}: Vitest and the stand-in both ${each.vitest}`, () => {
      expect(outcome(() => each.run(expect as unknown as Expect))).toBe(each.vitest)
      expect(outcome(() => each.run(standIn))).toBe(each.vitest)
    })
  }
})
