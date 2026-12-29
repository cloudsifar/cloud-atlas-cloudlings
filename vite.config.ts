import { defineConfig } from 'vitest/config'

// `base: './'` makes every asset path relative, so `dist/` can be dropped into
// any S3 prefix behind CloudFront without server-side routing (brief, Section 3).
export default defineConfig({
  base: './',
  // The game is one chunk of its own code and data, no libraries: 597 kB minified, 162 kB
  // gzipped, on 5 December 2026, a third of it the level files. The warning is set above
  // that, so it still fires if the bundle jumps (a library slipping in). If size ever
  // matters, load each level file with import() when it opens (PROGRESS, weight budget).
  build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 700 },
  // The folder Simon's pictures and Claude's check files pass through: 518 MB, none of it the
  // game's, so the development server needn't watch it.
  server: { watch: { ignored: ['**/verify-logs/**'] } },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
})
