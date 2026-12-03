/**
 * Service worker: precache, offline launch, update path, kill switch and "a broken deploy cannot brick an
 * installed app". Runs the real public/sw.js and public/sw-register.js against a tiny site (swSite.ts), so it
 * does not depend on the state of the app code. Chromium only (Playwright's WebKit has no usable offline mode
 * for service workers).
 *
 *   npx playwright test tests/e2e/sw.spec.ts --project=desktop-chromium
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { startSite, type TestSite } from './swSite'

interface SwClient {
  updateReady: boolean
  check(): Promise<void>
}

test.describe('Service worker', () => {
  test.describe.configure({ mode: 'serial' })
  test.skip(({ browserName }) => browserName !== 'chromium', 'service worker offline tests run on Chromium')

  let site: TestSite
  let context: BrowserContext
  let page: Page

  test.beforeEach(async ({ browser }) => {
    site = await startSite()
    context = await browser.newContext()
    page = await context.newPage()
  })

  test.afterEach(async () => {
    await context.close()
    await site.close()
  })

  const controlled = (p: Page) => p.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, { timeout: 15_000 })
  const cached = (p: Page, path: string) =>
    expect.poll(() => p.evaluate(async (u) => Boolean(await caches.match(new URL(u, location.origin + '/').href)), path), { timeout: 15_000 }).toBe(true)
  const cacheNames = (p: Page) => p.evaluate(() => caches.keys().then((k) => k.sort()))
  const heading = (p: Page) => p.locator('#app')
  const updateReady = (p: Page) => p.evaluate(() => (window as unknown as { minuteJarSw: SwClient }).minuteJarSw.updateReady)
  const waitForUpdate = (p: Page) => p.waitForFunction(() => (window as unknown as { minuteJarSw: SwClient }).minuteJarSw.updateReady, undefined, { timeout: 15_000 })
  const check = (p: Page) => p.evaluate(() => (window as unknown as { minuteJarSw: SwClient }).minuteJarSw.check())
  // The page reloads itself when the kill switch fires, so a poll may land mid-navigation: report that as "not yet".
  const gone = (p: Page) =>
    p
      .evaluate(async () => ({ reg: Boolean(await navigator.serviceWorker.getRegistration()), caches: (await caches.keys()).length }))
      .catch(() => null)

  async function install(version = 'A'): Promise<void> {
    site.deploy(version)
    await page.goto(`${site.origin}/kid/`)
    await expect(heading(page)).toHaveText(`kid ${version}`)
    await controlled(page)
    await cached(page, `assets/app-${version}.js`)
  }

  test('the first launch works offline, for both apps, with every entry bundle precached', async () => {
    await install('A')
    // Nothing was visited but /kid/ and its script, yet the grown-ups shell and the landing page are cached too.
    await cached(page, 'parent/')
    await cached(page, 'index.html')
    await cached(page, 'icon.svg')
    await context.setOffline(true)

    const fresh = await context.newPage()
    await fresh.goto(`${site.origin}/kid/`)
    await expect(heading(fresh)).toHaveText('kid A')
    await fresh.goto(`${site.origin}/parent/`)
    await expect(heading(fresh)).toHaveText('parent A')
    // A route the server would 404 offline falls back to the shell of the right app.
    await fresh.goto(`${site.origin}/parent/anything-else`)
    await expect(heading(fresh)).toHaveText('parent A')
  })

  test('a new deploy installs its own cache, takes over, notifies the page and prunes old builds', async () => {
    await install('A')
    const [first] = await cacheNames(page)
    expect(first).toMatch(/^minutejar-\d+-[0-9a-f]{12}$/)

    site.deploy('B')
    await check(page)
    await waitForUpdate(page)
    const afterB = await cacheNames(page)
    expect(afterB, 'the previous build is kept for one generation (open pages still need its chunks)').toHaveLength(2)
    expect(afterB).toContain(first)

    await page.reload()
    await expect(heading(page)).toHaveText('kid B')
    await cached(page, 'assets/app-B.js')

    // A third deploy drops the oldest cache.
    site.deploy('C')
    await check(page)
    await expect
      .poll(() => page.evaluate(async () => (await caches.keys()).length === 2 && Boolean(await caches.match(new URL('assets/app-C.js', location.origin + '/').href))), { timeout: 15_000 })
      .toBe(true)
    expect(await cacheNames(page)).not.toContain(first)
    await context.setOffline(true)
    await page.reload()
    await expect(heading(page)).toHaveText('kid C')
  })

  test('the very first install is not reported as an update', async () => {
    await install('A')
    expect(await updateReady(page)).toBe(false)
  })

  test('a deploy whose precache cannot be fetched never activates, and the installed app keeps working offline', async () => {
    await install('A')
    const before = await cacheNames(page)
    site.deploy('B', { brokenPrecache: true })
    await check(page)
    await page.waitForTimeout(2_000)
    expect(await updateReady(page)).toBe(false)
    expect(await cacheNames(page), 'the half-fetched cache is discarded').toEqual(before)
    await context.setOffline(true)
    await page.reload()
    await expect(heading(page)).toHaveText('kid A')
  })

  test('a kill-switch build removes the worker and every cache, and the page falls back to the network', async () => {
    await install('A')
    site.deploy('B', { kill: true })
    await check(page)
    await expect.poll(() => gone(page), { timeout: 15_000 }).toEqual({ reg: false, caches: 0 })
    await expect(heading(page)).toHaveText('kid B') // reloaded by itself, now served straight from the network
  })

  test('version.json can switch an installed worker off without shipping a new worker file', async () => {
    await install('A')
    site.writeVersionFile({ build: 'whatever', kill: true })
    await check(page)
    await expect.poll(() => gone(page), { timeout: 15_000 }).toEqual({ reg: false, caches: 0 })
  })

  test('Supabase-style API calls, authorised requests and non-GET requests are never cached', async () => {
    await install('A')
    await page.evaluate(async () => {
      await fetch('/rest/v1/rpc/kid_state')
      await fetch('/rest/v1/profiles?select=*', { headers: { Authorization: 'Bearer secret' } })
      await fetch('/rest/v1/rpc/spend_time', { method: 'POST', body: '{}' })
    })
    const urls = await page.evaluate(async () => {
      const out: string[] = []
      for (const name of await caches.keys()) for (const req of await (await caches.open(name)).keys()) out.push(new URL(req.url).pathname)
      return out
    })
    expect(urls.filter((u) => u.startsWith('/rest/'))).toEqual([])
    expect(site.hits.filter((h) => h === 'POST /rest/v1/rpc/spend_time')).toHaveLength(1)
  })

  test('a slow network falls back to the cache after 3 seconds instead of a blank screen', async () => {
    await install('A')
    site.slow('/kid/', 6_000)
    const started = Date.now()
    const fresh = await context.newPage()
    await fresh.goto(`${site.origin}/kid/`)
    await expect(heading(fresh)).toHaveText('kid A')
    expect(Date.now() - started).toBeLessThan(5_500)
  })
})
