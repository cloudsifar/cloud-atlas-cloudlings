// A tiny stand-in for the parts of Vitest's API that the test suite uses.
//
// Why this exists: the game was first built in a sandbox with no access to the
// npm registry, so Vitest itself could not be installed. `npm run offline:test`
// maps the import "vitest" to this file and runs the same test files on Node's
// built-in test runner. With a normal `npm install`, use `npm test` (real Vitest)
// and ignore this file. See docs/adr/0002-tooling-and-offline-fallback.md.
import assert from 'node:assert/strict'
export { describe, it, test, beforeEach } from 'node:test'

type Matchers = {
  toBe(expected: unknown): void
  toEqual(expected: unknown): void
  toContain(expected: unknown): void
  toContainEqual(expected: unknown): void
  toHaveLength(expected: number): void
  toMatch(expected: RegExp | string): void
  toBeUndefined(): void
  toBeNull(): void
  toBeDefined(): void
  toBeGreaterThan(expected: number): void
  toBeGreaterThanOrEqual(expected: number): void
  toBeLessThan(expected: number): void
  toBeLessThanOrEqual(expected: number): void
  toBeCloseTo(expected: number, digits?: number): void
  toMatchObject(expected: Record<string, unknown>): void
  toThrow(expected?: RegExp | string): void
}

// Every matcher follows Vitest 4.1.12 (node_modules/@vitest/expect/dist/index.js) and the
// chai 6.3.0 assertions it calls, including when it throws instead of failing: a value
// of the wrong type is an error even under `.not`. A stand-in that is more lenient than
// Vitest lets a test pass here and fail on `npm test` (Simon, 29 November 2026: a
// `toMatch` on undefined passed here, because String(undefined) is "undefined").
// tests/tooling/vitest-shim.test.ts runs each case through both and compares.
function buildMatchers(actual: unknown, negate: boolean, message?: string): Matchers {
  const check = (pass: boolean, description: string) => {
    if (pass === negate) {
      assert.fail(
        `${message ? message + ': ' : ''}expected ${format(actual)} ${negate ? 'not ' : ''}${description}`,
      )
    }
  }
  const numbers = (expected: unknown) => {
    assertTypes(actual, 'actual', ['number', 'bigint'])
    assertTypes(expected, 'expected', ['number', 'bigint'])
    return actual as number
  }
  return {
    toBe: (expected) => check(Object.is(actual, expected), `to be ${format(expected)}`),
    toEqual: (expected) => check(equals(actual, expected), `to equal ${format(expected)}`),
    // Items are compared with ===, as chai's include does; toContainEqual compares deeply.
    toContain: (expected) => {
      if (typeof actual === 'string') {
        check(actual.includes(String(expected)), `to contain ${format(expected)}`)
        return
      }
      if (actual === null || actual === undefined)
        throw new TypeError(`toContain() expects a string or a collection, but got ${actual}`)
      const items = Array.from(actual as Iterable<unknown>)
      check(items.indexOf(expected) !== -1, `to contain ${format(expected)}`)
    },
    toContainEqual: (expected) =>
      check(
        Array.from(actual as Iterable<unknown>).some((item) => equals(item, expected)),
        `to contain an item equal to ${format(expected)}`,
      ),
    toHaveLength: (expected) => {
      if (actual === null || actual === undefined)
        throw new TypeError(`toHaveLength() expects a value with a length, but got ${actual}`)
      let count: unknown
      if (actual instanceof Map || actual instanceof Set) count = actual.size
      else if ('length' in Object(actual)) count = (actual as { length: unknown }).length
      else
        throw new TypeError(
          `toHaveLength() expects a value with a length, but got ${format(actual)}`,
        )
      check(count === expected, `to have length ${expected}`)
    },
    toMatch: (expected) => {
      if (typeof actual !== 'string')
        throw new TypeError(`.toMatch() expects to receive a string, but got ${typeof actual}`)
      check(
        typeof expected === 'string' ? actual.includes(expected) : actual.match(expected) !== null,
        `to match ${String(expected)}`,
      )
    },
    toBeUndefined: () => check(actual === undefined, 'to be undefined'),
    toBeNull: () => check(actual === null, 'to be null'),
    toBeDefined: () => check(actual !== undefined, 'to be defined'),
    toBeGreaterThan: (expected) => check(numbers(expected) > expected, `to be > ${expected}`),
    toBeGreaterThanOrEqual: (expected) =>
      check(numbers(expected) >= expected, `to be >= ${expected}`),
    toBeLessThan: (expected) => check(numbers(expected) < expected, `to be < ${expected}`),
    toBeLessThanOrEqual: (expected) => check(numbers(expected) <= expected, `to be <= ${expected}`),
    // |actual - expected| < 10^-digits / 2, digits defaulting to 2; two equal infinities pass.
    toBeCloseTo: (expected, digits = 2) =>
      check(
        (Math.abs(expected) === Infinity && actual === expected) ||
          Math.abs((actual as number) - expected) < 10 ** -digits / 2,
        `to be close to ${expected} (${digits} digits)`,
      ),
    toMatchObject: (expected) =>
      check(matchesObject(actual, expected), `to match object ${format(expected)}`),
    toThrow: (expected) => {
      if (typeof actual !== 'function')
        throw new TypeError(`toThrow() expects a function, but got ${typeof actual}`)
      let thrown: unknown
      let threw = false
      try {
        ;(actual as () => unknown)()
      } catch (error) {
        threw = true
        thrown = error
      }
      const text = thrown instanceof Error ? thrown.message : String(thrown)
      const matches =
        threw &&
        (expected === undefined ||
          (typeof expected === 'string' ? text.includes(expected) : expected.test(text)))
      check(matches, `to throw ${expected ? String(expected) : ''}`)
    },
  }
}

function assertTypes(value: unknown, name: string, types: string[]): void {
  if (!types.includes(typeof value))
    throw new TypeError(`${name} value must be ${types.join(' or ')}, received "${typeof value}"`)
}

/**
 * Vitest's toMatchObject: an object in `expected` matches if each of its properties is
 * present in `actual` and matches; an array matches an array of the same length, item
 * by item; anything else must be equal.
 */
function matchesObject(actual: unknown, expected: unknown): boolean {
  if (Array.isArray(expected))
    return (
      Array.isArray(actual) &&
      actual.length === expected.length &&
      expected.every((item, index) => matchesObject(actual[index], item))
    )
  if (!isObjectWithKeys(expected)) return equals(actual, expected)
  return Object.keys(expected).every(
    (key) =>
      hasPropertyInObject(actual, key) &&
      matchesObject((actual as Record<string, unknown>)[key], expected[key]),
  )
}

function isObjectWithKeys(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Error) &&
    !(value instanceof Date) &&
    !(value instanceof Set) &&
    !(value instanceof Map)
  )
}

/** An own or inherited property, but not one from Object.prototype (as Vitest). */
function hasPropertyInObject(value: unknown, key: string): boolean {
  if (!value || typeof value !== 'object' || value === Object.prototype) return false
  return Object.hasOwn(value, key) || hasPropertyInObject(Object.getPrototypeOf(value), key)
}

/**
 * Vitest's `equals` as toEqual uses it: a property whose value is undefined counts as
 * absent, arrays must be the same length, Sets and Maps compare by content, and a
 * class instance equals a plain object with the same properties.
 */
function equals(a: unknown, b: unknown): boolean {
  if (a instanceof Error && b instanceof Error) return a.name === b.name && a.message === b.message
  if (Object.is(a, b)) return true
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false
  const className = Object.prototype.toString.call(a)
  if (className !== Object.prototype.toString.call(b)) return false
  if (a instanceof Date && b instanceof Date) return Object.is(a.getTime(), b.getTime())
  if (a instanceof RegExp && b instanceof RegExp)
    return a.source === b.source && a.flags === b.flags
  if (a instanceof Set && b instanceof Set)
    return (
      a.size === b.size &&
      [...a].every((item) => b.has(item) || [...b].some((other) => equals(item, other)))
    )
  if (a instanceof Map && b instanceof Map)
    return (
      a.size === b.size && [...a].every(([key, value]) => b.has(key) && equals(value, b.get(key)))
    )
  if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) return false
  const definedKeys = (value: object) =>
    Object.keys(value).filter((key) => (value as Record<string, unknown>)[key] !== undefined)
  const aKeys = definedKeys(a)
  const bKeys = definedKeys(b)
  if (aKeys.length !== bKeys.length) return false
  return aKeys.every(
    (key) =>
      (b as Record<string, unknown>)[key] !== undefined &&
      equals((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
  )
}

function format(value: unknown): string {
  const text = JSON.stringify(value)
  return text === undefined ? String(value) : text.length > 300 ? text.slice(0, 300) + '…' : text
}

export function expect(actual: unknown, message?: string): Matchers & { not: Matchers } {
  return { ...buildMatchers(actual, false, message), not: buildMatchers(actual, true, message) }
}
