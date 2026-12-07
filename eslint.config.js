import js from '@eslint/js'
import tseslint from 'typescript-eslint'

// Layering rule (docs/ARCHITECTURE.md): UI -> game -> levels -> engine, one way only.
// tests/architecture.test.ts enforces the same rule without needing ESLint.
const forbid = (patterns) => ({
  'no-restricted-imports': ['error', { patterns }],
})

export default tseslint.config(
  { ignores: ['dist', '.offline-build', 'node_modules'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { rules: { '@typescript-eslint/no-explicit-any': 'error' } },
  // The tools are plain Node scripts that use a few Node globals. They are declared here
  // rather than adding the `globals` package for four names.
  {
    files: ['tools/**/*.mjs'],
    languageOptions: {
      globals: { process: 'readonly', console: 'readonly', fetch: 'readonly', URL: 'readonly' },
    },
  },
  { files: ['src/engine/**'], rules: forbid(['**/levels/**', '**/game/**', '**/ui/**']) },
  { files: ['src/levels/**'], rules: forbid(['**/game/**', '**/ui/**']) },
  { files: ['src/game/**'], rules: forbid(['**/ui/**']) },
)
