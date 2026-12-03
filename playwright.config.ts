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
 */
export const PORT = 5199
export const BASE_URL = `http://localhost:${PORT}`

export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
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
    command: `npx vite --port ${PORT} --strictPort`,
    url: `${BASE_URL}/kid/`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
