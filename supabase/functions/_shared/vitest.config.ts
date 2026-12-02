import { defineConfig } from 'vitest/config'

// Run with: npx vitest run --root supabase/functions/_shared (the root config only covers src/).
export default defineConfig({ test: { include: ['*.test.ts'] } })
