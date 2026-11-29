// Vitest's own matchers on Node's test runner. For when Vitest itself cannot run here
// (no npm registry, or a node_modules installed for another platform, whose native
// bundler binaries will not load) but its matcher packages, which are plain JavaScript,
// can be copied in. Point VITEST_MATCHERS at a node_modules folder holding chai,
// @vitest/expect and their dependencies; tools/offline/run-tests.mjs then maps the
// import "vitest" here instead of to the stand-in (vitest-shim.ts). See ADR 0002.
//
// Built the way Vitest 4.1's createExpect builds `expect` (vitest/dist/chunks/test.*.js),
// without the parts this suite does not use (snapshots, expect.poll, expect.soft).
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.env.VITEST_MATCHERS
if (!root) throw new Error('VITEST_MATCHERS is not set: see tools/offline/run-tests.mjs')
const load = (path) => import(pathToFileURL(join(root, path)).href)

const chai = await load('chai/index.js')
const {
  ChaiStyleAssertions,
  GLOBAL_EXPECT,
  JestAsymmetricMatchers,
  JestChaiExpect,
  JestExtend,
  getState,
  setState,
} = await load('@vitest/expect/dist/index.js')

chai.use(JestExtend)
chai.use(JestChaiExpect)
chai.use(ChaiStyleAssertions)
chai.use(JestAsymmetricMatchers)

export const expect = (value, message) => {
  const { assertionCalls } = getState(expect)
  setState({ assertionCalls: assertionCalls + 1 }, expect)
  return chai.expect(value, message)
}
Object.assign(expect, chai.expect)
setState(
  { assertionCalls: 0, isExpectingAssertions: false, expectedAssertionsNumber: null },
  expect,
)
globalThis[GLOBAL_EXPECT] = expect

export { describe, it, test, beforeEach } from 'node:test'
