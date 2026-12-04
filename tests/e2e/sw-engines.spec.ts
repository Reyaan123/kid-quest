/**
 * Service worker coverage that runs on EVERY engine, including the iPhone project (WebKit).
 *
 * Playwright's WebKit cannot emulate offline for service workers (context.setOffline does not reach them), so
 * these tests go offline for real instead: the test site's server stops answering (connection refused) and the
 * page is reloaded. That exercises the same worker code path the phone takes in airplane mode.
 *
 * Known limits (not covered anywhere here): push delivery (Playwright cannot deliver Web Push to WebKit; the
 * handlers are unit-tested in tests/unit/sw.test.ts), "Add to Home Screen" standalone mode, and iOS's 7-day
 * storage eviction. Run them on a real iPhone before a release.
 *
 *   npx playwright test tests/e2e/sw-engines.spec.ts
 */
import { expect, test } from '@playwright/test'
import { startSite, type TestSite } from './swSite'

test.describe('Service worker on every engine', () => {
  let site: TestSite

  test.beforeEach(async () => {
    site = await startSite()
    site.deploy('A')
  })

  test.afterEach(async () => {
    await site.close()
  })

  test('installs, precaches both apps, and launches offline with the server really gone', async ({ page }) => {
    await page.goto(`${site.origin}/kid/`)
    await expect(page.locator('#app')).toHaveText('kid A')
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, { timeout: 30_000 })
    await expect
      .poll(() => page.evaluate(async () => Boolean(await caches.match(new URL('parent/', location.origin + '/').href))), { timeout: 30_000 })
      .toBe(true)

    await site.stopServer()
    await page.reload()
    await expect(page.locator('#app')).toHaveText('kid A')
    await page.goto(`${site.origin}/parent/`)
    await expect(page.locator('#app')).toHaveText('parent A')
  })
})
