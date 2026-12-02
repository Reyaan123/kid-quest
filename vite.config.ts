import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  test: {
    include: ['src/**/*.test.ts'],
    coverage: {
      include: ['src/logic/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/logic/types.ts', 'src/logic/testing.ts'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
})
