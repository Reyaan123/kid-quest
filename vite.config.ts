import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
import { swPrecachePlugin } from './scripts/build/swPlugin.mjs'

const root = import.meta.dirname

// `vite build --mode e2e` is the build the Playwright suite runs against: identical to production (minified,
// real service worker, lazy chunks) except that the test-only hook `data-e2e-answer` (src/kid/practiceView.ts,
// gated on import.meta.env.DEV) is switched on. The Pages artifact is always a normal build and never carries it.
export default defineConfig(({ mode }) => ({
  base: './',
  define: mode === 'e2e' ? { 'import.meta.env.DEV': 'true' } : {},
  plugins: [swPrecachePlugin()],
  build: {
    rollupOptions: {
      input: {
        landing: resolve(root, 'index.html'),
        kid: resolve(root, 'kid/index.html'),
        parent: resolve(root, 'parent/index.html'),
        styleguide: resolve(root, 'styleguide/index.html'),
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'tests/unit/**/*.test.ts'],
    // Robust under load (CI runners, a busy laptop): cold dynamic imports in beforeAll and the 150-question
    // generator sweeps in bank.test.ts routinely cross vitest's 10 s hook / 5 s test defaults when many workers
    // compete for the CPU. Assertions are unchanged; only the time budget is.
    testTimeout: 60_000,
    hookTimeout: 60_000,
    teardownTimeout: 30_000,
    maxWorkers: process.env.CI ? 2 : 4,
    coverage: {
      include: [
        'src/logic/**/*.ts',
        'src/shared/backend.ts',
        'src/parent/lib/**/*.ts',
        'src/kid/{ids,pinLock,playRules,pairsLogic,errors,copy,cache}.ts',
      ],
      exclude: ['src/**/*.test.ts', 'src/logic/types.ts', 'src/logic/testing.ts', 'src/parent/lib/model.ts'],
      // One global gate; see docs/overhaul/TESTING.md notes in the coverage job. Raise as coverage grows.
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
}))
