/**
 * Smoke test for the build users actually get: when the suite runs against `vite preview` (the default), the
 * apps must register the REAL service worker with a filled precache. Skipped on the dev server, where the
 * worker deliberately removes itself.
 */
import { expect, test } from '@playwright/test'

const DEV_SERVER = process.env.E2E_DEV === '1'

test.describe('production build', () => {
  test.skip(DEV_SERVER, 'dev server: the worker unregisters itself on purpose')

  for (const app of ['kid', 'parent']) {
    test(`${app} app is controlled by the real worker with both apps precached`, async ({ page, baseURL }) => {
      await page.goto(`/${app}/`)
      await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, { timeout: 30_000 })
      const version = await (await page.request.get(`${baseURL}/version.json`)).json()
      expect(version.kill).toBe(false)
      expect(version.build).toMatch(/^[0-9a-f]{12}$/)
      await expect
        .poll(
          () =>
            page.evaluate(async () => {
              const names = (await caches.keys()).filter((k) => k.startsWith('minutejar-'))
              const kid = await caches.match(new URL('kid/', location.origin + '/').href)
              const parent = await caches.match(new URL('parent/', location.origin + '/').href)
              return { caches: names.length > 0, kid: Boolean(kid), parent: Boolean(parent) }
            }),
          { timeout: 30_000 },
        )
        .toEqual({ caches: true, kid: true, parent: true })
    })
  }
})
