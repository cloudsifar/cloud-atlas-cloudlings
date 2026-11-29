# 0002 — Vite and Vitest, with an offline fallback

**Context.** The brief requires Vite, Vitest, ESLint and Prettier. The first build
session ran in a sandbox with no access to the npm registry. TypeScript, tsx, esbuild
and Prettier were present; Vite, Vitest and typescript-eslint were not and could not be
installed.

**Decision.** The project is configured for Vite and Vitest exactly as the brief asks
(`package.json`, `vite.config.ts`, `eslint.config.js`). Tests are written against
Vitest's API. So that everything could still be run and verified in the sandbox, two
small fallbacks live in `tools/offline/`:

- `npm run offline:test` runs the same test files on Node's built-in test runner, with
  the import `vitest` mapped to `tools/offline/vitest-shim.ts` (a ~90-line stand-in for
  `describe`, `it` and the handful of `expect` matchers the suite uses).
- `npm run offline:build` bundles the game with esbuild into `dist/`.

**Consequences.**

- **Not yet verified:** `npm install`, `npm test` (real Vitest), `npm run build` (real
  Vite) and `npm run lint` (ESLint) have never been run. Version ranges in
  `package.json` are best guesses and there is no `package-lock.json`. The first job on
  a machine with network access is to run those four commands and fix whatever they report.
  _Update:_ the first install showed the guesses were stale (Vitest 3 and ESLint 9 when
  Vitest 4 and ESLint 10 were current) and pulled in vulnerable packages. ADR 0006 records
  the fix and the lockfile.
- Tests may only use matchers that the shim implements, or the shim must grow. Once
  Vitest is confirmed working, `tools/offline/` can be deleted.
  _Update:_ Vitest 4 now runs the whole suite (ADR 0006), and it is the authority: a
  test counts as passing when `npm test` passes. `tools/offline/` is kept because the
  cloud sandbox where the game is being built still cannot reach the npm registry, and
  the runner is how tests are run there between real runs. Delete it once that sandbox
  can install packages, or once a CI job runs `npm test` on every push.
- `@types/node` is a dev dependency only because tests read files from disk.

**Addendum, 29 November 2026: the stand-in let a failure through.** Simon's `npm test`
on 3f15e48 failed one test that the offline runner passed: `expect(undefined).toMatch(/\S/)`.
Vitest throws a TypeError for a `toMatch` on anything but a string; the stand-in turned
undefined into the text "undefined", which matches. Reading Vitest 4.1.12's matcher
source (`@vitest/expect` and chai 6.3.0) found more of the same kind, each a check the
stand-in could pass and Vitest fail: the number comparisons, `toHaveLength` and
`toContain` on values of the wrong type (most of all under `.not`); `toThrow` on a value
that is not a function; `toContain` comparing array items deeply where Vitest uses `===`;
`toEqual` comparing strictly where Vitest ignores undefined properties, which inverts
under `.not`; and `toMatchObject` ignoring an array's extra items.

- **The stand-in now follows Vitest**, case by case, and says so in its header.
- **A parity test**, `tests/tooling/vitest-shim.test.ts`, lists 40 cases with what
  Vitest does in each, and runs each through the stand-in and through the `expect`
  imported from "vitest". Under `npm test` that is real Vitest, so the table itself is
  checked on every real run.
- **Vitest's own matchers offline.** `chai` and `@vitest/expect` are plain JavaScript,
  so they run here even though Vitest's bundler binaries do not. With `VITEST_MATCHERS`
  set to a `node_modules` folder holding them (copied from Simon's install),
  `tools/offline/run-tests.mjs` maps "vitest" to `tools/offline/vitest-real.mjs`, built
  as Vitest's `createExpect` builds `expect`. On 3f15e48 that run fails the same one test
  `npm test` failed, and nothing else. Prefer it to the stand-in whenever the packages
  can be copied in; the remaining difference from `npm test` is the runner (Node's test
  runner, not Vitest's), not the matchers.
