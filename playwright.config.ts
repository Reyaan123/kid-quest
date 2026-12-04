import { defineConfig, devices } from '@playwright/test'

/**
 * Kid Quest end-to-end config.
 *
 * Needs the local Supabase stack (`npm run db:start`) and a .env.local with
 * VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY. Vite loads .env.local by itself.
 *
 * Port 5199 works because the flows never call edge functions (the only
 * endpoints with an origin allow-list: localhost:5179 / 127.0.0.1:5179).
 * To test lesson/material flows set ALLOWED_ORIGINS to include this port.
 *
 * By default the flows run against the PRODUCTION build (`vite build` + `vite preview`), so CI tests what
 * ships: minified bundles, lazy chunks, the real precache list and the real service worker. It is built with
 * `--mode e2e`, which only turns on the test hook `data-e2e-answer` (see vite.config.ts); Pages never gets it. Set E2E_DEV=1
 * for the fast, unbundled dev server while iterating locally (the worker removes itself there).
 * E2E_SKIP_BUILD=1 reuses an existing dist/ built with the same .env.local.
 */
export const DEV_SERVER = process.env.E2E_DEV === '1'
export const PORT = Number(process.env.E2E_PORT ?? 5199)
export const BASE_URL = `http://localhost:${PORT}`

export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.E2E_WORKERS ? Number(process.env.E2E_WORKERS) : 2,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  outputDir: 'test-results',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    actionTimeout: 10_000,
  },
  projects: [
    // WebKit is the slow engine (axe, realtime, 4-digit PIN taps): give assertions and actions more headroom.
    { name: 'iphone-webkit', use: { ...devices['iPhone 15'], actionTimeout: 20_000 }, expect: { timeout: 20_000 } },
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: DEV_SERVER
      ? `npx vite --port ${PORT} --strictPort`
      : `${process.env.E2E_SKIP_BUILD === '1' ? '' : 'npx vite build --mode e2e && '}npx vite preview --mode e2e --host localhost --port ${PORT} --strictPort`,
    url: `${BASE_URL}/kid/`,
    reuseExistingServer: false,
    timeout: DEV_SERVER ? 60_000 : 240_000,
  },
})
