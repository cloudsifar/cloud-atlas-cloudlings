// Runs the Vitest test files on Node's built-in test runner, with "vitest"
// mapped to tools/offline/vitest-shim.ts. Needs a global `tsx`. See ADR 0002.
//
// With VITEST_MATCHERS set to a node_modules folder holding chai and @vitest/expect,
// "vitest" maps to tools/offline/vitest-real.mjs instead: Vitest's own matchers, so a
// check cannot pass here that `npm test` would fail. Prefer it whenever the packages
// can be copied in.
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'

const findTests = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? findTests(join(dir, entry.name))
      : entry.name.endsWith('.test.ts')
        ? [join(dir, entry.name)]
        : [],
  )

const real = Boolean(process.env.VITEST_MATCHERS)
process.stdout.write(
  real
    ? `Vitest's own matchers, from ${process.env.VITEST_MATCHERS}\n`
    : "The stand-in matchers (tools/offline/vitest-shim.ts); set VITEST_MATCHERS to use Vitest's own\n",
)
const result = spawnSync(
  'tsx',
  [
    '--tsconfig',
    real ? 'tools/offline/tsconfig.real.json' : 'tools/offline/tsconfig.json',
    '--test',
    '--test-reporter=spec',
    ...findTests('tests'),
  ],
  { stdio: 'inherit' },
)
process.exit(result.status ?? 1)
