/**
 * Accessibility tour: one pass over every screen the flows reach, scanned with axe.
 * serious / critical violations fail the test; moderate / minor are reported as warnings.
 *
 *   npm run a11y
 */
import { expect, test } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import {
  addStudent,
  finishLinking,
  completeMathSet,
  enterCode,
  eventually,
  isBlocking,
  kidTab,
  newDeviceContext,
  openKidApp,
  openPairingSheet,
  openParentApp,
  parentSignUp,
  scanScreen,
  setPause,
  showSignUp,
  tapPin,
  DEVICE_PIN,
  uniqueParent,
  uniqueStudentName,
  type A11yFinding,
} from './helpers'

function report(projectName: string, findings: readonly A11yFinding[]): void {
  mkdirSync('test-results', { recursive: true })
  writeFileSync(`test-results/a11y-${projectName}.json`, JSON.stringify(findings, null, 2))
  const rows = findings.map((f) => `  [${f.impact}] ${f.screen}: ${f.id} x${f.nodes} (${f.target}) - ${f.help}`)
  console.log(`\naxe findings (${projectName}): ${findings.length}\n${rows.join('\n') || '  none'}\n`)
}

test.describe('Accessibility', () => {
  test('@a11y axe scan of every screen in the flows', async ({ browser }, testInfo) => {
    // Reduced motion: no entry animations, so contrast is measured on final colours.
    const parentCtx = await newDeviceContext(browser, testInfo, { reducedMotion: 'reduce' })
    const kidCtx = await newDeviceContext(browser, testInfo, { reducedMotion: 'reduce' })
    const parent = await parentCtx.newPage()
    const kid = await kidCtx.newPage()
    const findings: A11yFinding[] = []
    const scan = async (page: typeof parent, screen: string) => {
      findings.push(...(await scanScreen(page, screen)))
    }
    try {
      // Public screens.
      await parent.goto('/')
      await expect(parent.getByRole('heading', { level: 1 })).toBeVisible()
      await scan(parent, 'landing')
      await openParentApp(parent)
      await scan(parent, 'parent sign-in')
      await showSignUp(parent)
      await scan(parent, 'parent sign-up')

      // Parent: list, student page, pairing sheet.
      const creds = uniqueParent()
      await parentSignUp(parent, creds)
      await scan(parent, 'student list (empty)')
      const student = uniqueStudentName()
      await addStudent(parent, student)
      await scan(parent, 'student detail')
      const code = await openPairingSheet(parent)
      await scan(parent, 'pairing sheet')

      // Student device: link screen, device PIN, home.
      await openKidApp(kid)
      await scan(kid, 'student link screen')
      await enterCode(kid, code)
      await expect(kid.getByRole('heading', { name: /choose a 4-digit pin/i })).toBeVisible({ timeout: 20_000 })
      await scan(kid, 'student device PIN')
      await tapPin(kid, DEVICE_PIN)
      await expect(kid.getByRole('heading', { name: /type the pin again/i })).toBeVisible()
      await tapPin(kid, DEVICE_PIN)
      await expect(kid.getByRole('button', { name: /^math/i })).toBeVisible({ timeout: 20_000 })
      await scan(kid, 'student home')
      await finishLinking(parent)
      await scan(parent, 'parent today')

      // Quiz, results, play.
      let sawResults = false
      const set = await completeMathSet(kid, async () => scan(kid, 'student quiz'))
      sawResults = set.questions > 0
      await scan(kid, 'student results')
      expect(sawResults).toBe(true)
      const goPlay = kid.getByRole('button', { name: /^go play$/i })
      if (await goPlay.isVisible()) await goPlay.click()
      else {
        await kid.getByRole('button', { name: /^back to practice$/i }).click()
        await kidTab(kid, 'Play')
      }
      await expect(kid.getByRole('heading', { name: /^play$/i })).toBeVisible()
      await scan(kid, 'student play (unlocked)')

      // Paused play, and the updated student list.
      await setPause(parent, true)
      await eventually(kid, async (timeout) => {
        await expect(kid.getByText(/paused/i).first()).toBeVisible({ timeout })
      })
      await kidTab(kid, 'Play').catch(() => undefined)
      await scan(kid, 'student play (paused)')
      await parent.goBack().catch(() => undefined)
      await scan(parent, 'parent today (paused)')
      await parent.goto('/parent/#family')
      await expect(parent.getByRole('heading', { name: /^family$/i })).toBeVisible()
      await expect(parent.getByText(student).first()).toBeVisible()
      await scan(parent, 'student list (with student)')
    } finally {
      report(testInfo.project.name, findings)
      await kidCtx.close()
      await parentCtx.close()
    }

    for (const f of findings.filter((x) => !isBlocking(x))) {
      testInfo.annotations.push({ type: 'a11y-warning', description: `${f.screen}: ${f.id} (${f.impact}) ${f.target}` })
    }
    const blocking = findings.filter(isBlocking)
    expect(
      blocking.map((f) => `[${f.impact}] ${f.screen}: ${f.id} x${f.nodes} (${f.target}) - ${f.help}`),
      'serious/critical accessibility violations',
    ).toEqual([])
  })
})
