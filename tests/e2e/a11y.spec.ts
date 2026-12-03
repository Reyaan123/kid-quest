/**
 * Accessibility tour: every screen the flows reach, scanned with axe, one test per screen.
 * serious / critical violations fail that screen's test (soft assertion, so the tour keeps going and every
 * screen reports); moderate / minor are reported as warnings.
 *
 * The tests run in order and share one parent browser and one kid browser (`serial` mode), so each step is
 * short and a timeout can only ever hit one screen. Findings are written to test-results/a11y-<project>.json.
 *
 *   npm run a11y
 */
import { expect, test, type BrowserContext, type Page, type TestInfo } from '@playwright/test'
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

interface Tour {
  parentCtx: BrowserContext
  kidCtx: BrowserContext
  parent: Page
  kid: Page
  student: string
  code: string
  findings: A11yFinding[]
}

let tour: Tour | undefined

const need = (): Tour => {
  if (!tour) throw new Error('a11y tour was not set up')
  return tour
}

function writeReport(projectName: string, findings: readonly A11yFinding[]): void {
  mkdirSync('test-results', { recursive: true })
  writeFileSync(`test-results/a11y-${projectName}.json`, JSON.stringify(findings, null, 2))
  const rows = findings.map((f) => `  [${f.impact}] ${f.screen}: ${f.id} x${f.nodes} (${f.target}) - ${f.help}`)
  console.log(`\naxe findings (${projectName}): ${findings.length}\n${rows.join('\n') || '  none'}\n`)
}

/** Scans one screen, keeps the findings for the report and fails this test (softly) on serious / critical ones. */
async function check(page: Page, screen: string, testInfo: TestInfo): Promise<void> {
  const found = await scanScreen(page, screen)
  need().findings.push(...found)
  for (const f of found.filter((x) => !isBlocking(x))) {
    testInfo.annotations.push({ type: 'a11y-warning', description: `${screen}: ${f.id} (${f.impact}) ${f.target}` })
  }
  expect
    .soft(
      found.filter(isBlocking).map((f) => `[${f.impact}] ${f.id} x${f.nodes} (${f.target}) - ${f.help}`),
      `serious/critical accessibility violations on "${screen}"`,
    )
    .toEqual([])
}

test.describe('Accessibility', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }, testInfo) => {
    // Reduced motion: no entry animations, so contrast is measured on final colours.
    const parentCtx = await newDeviceContext(browser, testInfo, { reducedMotion: 'reduce' })
    const kidCtx = await newDeviceContext(browser, testInfo, { reducedMotion: 'reduce' })
    tour = { parentCtx, kidCtx, parent: await parentCtx.newPage(), kid: await kidCtx.newPage(), student: uniqueStudentName(), code: '', findings: [] }
  })

  test.afterAll(async ({}, testInfo) => {
    if (!tour) return
    writeReport(testInfo.project.name, tour.findings)
    await tour.kidCtx.close()
    await tour.parentCtx.close()
    tour = undefined
  })

  test.beforeEach(({}, testInfo) => {
    // WebKit on a busy machine is the slow one; the steps are short but the headroom costs nothing.
    test.slow(testInfo.project.name === 'iphone-webkit')
  })

  test('@a11y landing page', async ({}, testInfo) => {
    const { parent } = need()
    await parent.goto('/')
    await expect(parent.getByRole('heading', { level: 1 })).toBeVisible()
    await check(parent, 'landing', testInfo)
  })

  test('@a11y grown-ups sign-in', async ({}, testInfo) => {
    const { parent } = need()
    await openParentApp(parent)
    await check(parent, 'parent sign-in', testInfo)
  })

  test('@a11y grown-ups sign-up', async ({}, testInfo) => {
    const { parent } = need()
    await showSignUp(parent)
    await check(parent, 'parent sign-up', testInfo)
  })

  test('@a11y family list before any child', async ({}, testInfo) => {
    const { parent } = need()
    await parentSignUp(parent, uniqueParent())
    await check(parent, 'student list (empty)', testInfo)
  })

  test('@a11y child page', async ({}, testInfo) => {
    const t = need()
    await addStudent(t.parent, t.student)
    await check(t.parent, 'student detail', testInfo)
  })

  test('@a11y pairing sheet', async ({}, testInfo) => {
    const t = need()
    t.code = await openPairingSheet(t.parent)
    await check(t.parent, 'pairing sheet', testInfo)
  })

  test('@a11y kid link screen', async ({}, testInfo) => {
    const { kid } = need()
    await openKidApp(kid)
    await check(kid, 'student link screen', testInfo)
  })

  test('@a11y kid device PIN', async ({}, testInfo) => {
    const { kid, code } = need()
    await enterCode(kid, code)
    await expect(kid.getByRole('heading', { name: /choose a 4-digit pin/i })).toBeVisible({ timeout: 20_000 })
    await check(kid, 'student device PIN', testInfo)
  })

  test('@a11y kid home', async ({}, testInfo) => {
    const { kid } = need()
    await tapPin(kid, DEVICE_PIN)
    await expect(kid.getByRole('heading', { name: /type the pin again/i })).toBeVisible()
    await tapPin(kid, DEVICE_PIN)
    await expect(kid.getByRole('button', { name: /^math/i })).toBeVisible({ timeout: 20_000 })
    await check(kid, 'student home', testInfo)
  })

  test('@a11y grown-ups today', async ({}, testInfo) => {
    const { parent } = need()
    await finishLinking(parent)
    await check(parent, 'parent today', testInfo)
  })

  test('@a11y kid quiz and results', async ({}, testInfo) => {
    const { kid } = need()
    const set = await completeMathSet(kid, async () => check(kid, 'student quiz', testInfo))
    expect(set.questions).toBeGreaterThan(0)
    await check(kid, 'student results', testInfo)
  })

  test('@a11y kid play hub', async ({}, testInfo) => {
    const { kid } = need()
    const goPlay = kid.getByRole('button', { name: /^go play$/i })
    if (await goPlay.isVisible()) await goPlay.click()
    else {
      await kid.getByRole('button', { name: /^back to practice$/i }).click()
      await kidTab(kid, 'Play')
    }
    await expect(kid.getByRole('heading', { name: /^play$/i })).toBeVisible()
    await check(kid, 'student play (unlocked)', testInfo)
  })

  test('@a11y kid play hub while paused', async ({}, testInfo) => {
    const { parent, kid } = need()
    await setPause(parent, true)
    await eventually(kid, async (timeout) => {
      await expect(kid.getByText(/paused/i).first()).toBeVisible({ timeout })
    })
    await kidTab(kid, 'Play').catch(() => undefined)
    await check(kid, 'student play (paused)', testInfo)
  })

  test('@a11y grown-ups today while paused', async ({}, testInfo) => {
    const { parent } = need()
    await parent.goto('/parent/#today')
    await expect(parent.getByRole('heading', { name: /^today$/i })).toBeVisible()
    await check(parent, 'parent today (paused)', testInfo)
  })

  test('@a11y family list with a child', async ({}, testInfo) => {
    const t = need()
    await t.parent.goto('/parent/#family')
    await expect(t.parent.getByRole('heading', { name: /^family$/i })).toBeVisible()
    await expect(t.parent.getByText(t.student).first()).toBeVisible()
    await check(t.parent, 'student list (with student)', testInfo)
  })
})
