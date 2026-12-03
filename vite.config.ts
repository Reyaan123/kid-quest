import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
import { swPrecachePlugin } from './scripts/build/swPlugin.mjs'

const root = import.meta.dirname

export default defineConfig({
  base: './',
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
    include: ['src/**/*.test.ts'],
    coverage: {
      include: ['src/logic/**/*.ts', 'src/shared/backend.ts'],
      exclude: ['src/**/*.test.ts', 'src/logic/types.ts', 'src/logic/testing.ts'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
})
