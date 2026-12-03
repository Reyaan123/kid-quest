/**
 * High-value end-to-end flows. Few on purpose: each one crosses the real backend.
 * Shared steps live in helpers.ts so a redesign only needs fixes there.
 *
 *   npx playwright test --grep @core
 */
import { expect, test } from '@playwright/test'
import {
  PACE_MS,
  WRONG_PIN,
  closeSetup,
  completeMathSet,
  enterCode,
  eventually,
  kidTab,
  newDeviceContext,
  openKidApp,
  openParentZone,
  parentSignIn,
  parentSignUp,
  setPause,
  setupPairedStudent,
  uniqueParent,
} from './helpers'

test.describe('Kid Quest flows', () => {
  test('@core parent adds a student, student pairs, earns minutes, parent sees it, pause locks play', async ({ browser }, testInfo) => {
    const s = await setupPairedStudent(browser, testInfo)
    try {
      // (a) done by setup: parent signed up, added a student, got a pairing code, the code linked the device.
      await expect(s.kid.getByRole('heading', { level: 1 })).toContainText(s.student, { timeout: 15_000 })
      await expect(s.parent.getByRole('heading', { name: s.student }).first()).toBeVisible()

      // (b) student completes a Math set correctly at a realistic pace and is awarded minutes.
      const started = Date.now()
      const set = await completeMathSet(s.kid)
      expect(set.questions).toBeGreaterThanOrEqual(1)
      expect(Date.now() - started).toBeGreaterThanOrEqual(set.questions * PACE_MS)
      expect(set.minutes, `results screen should show minutes earned:\n${set.resultText}`).toBeGreaterThan(0)
      await s.kid.getByRole('button', { name: /^go play$/i }).click()
      await expect(s.kid.getByRole('heading', { name: /^play$/i })).toBeVisible()
      await expect(s.kid.getByRole('button', { name: /^pairs/i })).not.toHaveAccessibleName(/locked/i)

      // (c) parent sees the activity on Today's panel (live update, with a reload fallback that is reported).
      const panel = s.parent.getByRole('region', { name: s.student, exact: true })
      const { reloaded } = await eventually(s.parent, async (timeout) => {
        await expect(panel).toHaveText(/Practice\s*1\s*set(?!s)/, { timeout })
        await expect(panel).toHaveText(new RegExp(`Earned\\s*${set.minutes}\\s*/\\s*\\d+\\s*min`), { timeout: 1_000 })
        await expect(panel).not.toHaveText(/(^|\s)0 min\s*in the jar/, { timeout: 1_000 })
      })
      if (reloaded) testInfo.annotations.push({ type: 'warning', description: 'parent page needed a reload to show new activity (realtime did not push)' })

      // (d) parent pauses play, student Play tab shows locked.
      await setPause(s.parent, true)
      await kidTab(s.kid, 'Play')
      const pausedCheck = async (timeout: number) => {
        await expect(s.kid.getByText(/paused/i).first()).toBeVisible({ timeout })
        await expect(s.kid.getByRole('button', { name: /^pairs.*locked/i })).toBeVisible({ timeout })
      }
      const pause = await eventually(s.kid, pausedCheck)
      if (pause.reloaded) testInfo.annotations.push({ type: 'warning', description: 'student app needed a reload to notice the pause (realtime did not push)' })

      // ...and resuming unlocks again.
      await setPause(s.parent, false)
      await s.kid.reload()
      await kidTab(s.kid, 'Play')
      await expect(s.kid.getByRole('button', { name: /^pairs/i })).not.toHaveAccessibleName(/locked/i, { timeout: 15_000 })
    } finally {
      await closeSetup(s)
    }
  })

  test('@core @negative wrong pairing code is rejected with an error', async ({ browser }, testInfo) => {
    const context = await newDeviceContext(browser, testInfo)
    const page = await context.newPage()
    try {
      await openKidApp(page)
      await enterCode(page, 'ZZZZ2222')
      // The link screen stays up and tells the student something went wrong.
      await expect(page.getByText(/didn.t work|invalid|not.*valid|expired|wrong|try again|check it/i).first()).toBeVisible({ timeout: 20_000 })
      await expect(page.getByLabel(/^code/i)).toBeVisible()
      await expect(page.getByRole('button', { name: /^math/i })).toHaveCount(0)

      // A code of the wrong length never reaches the server: the button waits for all 8 characters.
      await page.getByLabel(/^code/i).fill('AB2')
      await expect(page.getByRole('button', { name: /^link this device/i })).toHaveAttribute('aria-disabled', 'true')
      await page.getByLabel(/^code/i).press('Enter')
      await expect(page.getByText(/8 letters|check it/i).first()).toBeVisible()
    } finally {
      await context.close()
    }
  })

  test('@core @negative wrong parent PIN on the student device shows an error, right PIN opens it', async ({ browser }, testInfo) => {
    const s = await setupPairedStudent(browser, testInfo)
    try {
      await openParentZone(s.kid, WRONG_PIN)
      await expect(s.kid.getByText(/wrong pin/i).first()).toBeVisible()
      await expect(s.kid.getByRole('heading', { name: /grown-up pin/i })).toBeVisible() // still gated

      // Correct PIN gets in (the pad is replaced by the on-device grown-up panel).
      for (const digit of s.pin) await s.kid.getByRole('button', { name: digit, exact: true }).click()
      await expect(s.kid.getByRole('heading', { name: /this device/i })).toBeVisible({ timeout: 10_000 })
    } finally {
      await closeSetup(s)
    }
  })

  test('@negative grown-up app rejects a wrong password and a malformed email', async ({ browser }, testInfo) => {
    const context = await newDeviceContext(browser, testInfo)
    const page = await context.newPage()
    try {
      const creds = uniqueParent()
      await parentSignUp(page, creds)
      await context.clearCookies()
      await page.evaluate(() => window.localStorage.clear())

      await parentSignIn(page, creds.email, `${creds.password}-nope`)
      await expect(page.getByText(/wrong|incorrect|invalid|didn.t match|don.t match|not match/i).first()).toBeVisible({ timeout: 15_000 })
      await expect(page.getByRole('heading', { name: /^today$|who.s going to use/i })).toHaveCount(0)

      await page.getByLabel(/^email/i).fill('not-an-email')
      await page.getByRole('button', { name: /^sign in$/i }).last().click()
      await expect(page.getByText(/valid email/i).first()).toBeVisible()
    } finally {
      await context.close()
    }
  })
})
