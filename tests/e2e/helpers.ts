/**
 * Shared steps for the Kid Quest end-to-end flows.
 *
 * The UI is being redesigned, so everything here finds elements by accessible
 * role / name / label / visible text, never by CSS class or DOM structure.
 * When the redesign lands, fix a step HERE once and every spec follows.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, type Browser, type BrowserContext, type Locator, type Page, type TestInfo } from '@playwright/test'
import { randomBytes } from 'node:crypto'

/** The server refuses practice sets finished faster than 3 s per question. */
export const SERVER_MIN_SECONDS_PER_QUESTION = 3
export const PACE_MS = 3200
export const DEVICE_PIN = '2468'
export const WRONG_PIN = '9753'

export interface ParentCreds {
  readonly name: string
  readonly email: string
  readonly password: string
}

/** Throwaway grown-up: unique per call so reruns never collide. */
export function uniqueParent(): ParentCreds {
  const stamp = Date.now()
  const suffix = randomBytes(3).toString('hex')
  return {
    name: 'E2E Parent',
    email: `e2e+${stamp}-${suffix}@example.test`,
    password: `Pw-${randomBytes(9).toString('base64url')}1a`,
  }
}

export const uniqueStudentName = (): string => `Kid${randomBytes(2).toString('hex')}`

// ---------------------------------------------------------------- contexts

/** A fresh isolated browser context with the project's device emulation (separate storage = separate "device"). */
export async function newDeviceContext(browser: Browser, testInfo: TestInfo, extra: Record<string, unknown> = {}): Promise<BrowserContext> {
  const context = await browser.newContext({ ...testInfo.project.use, ...extra })
  // Web fonts / YouTube are external and irrelevant here: block them so runs are fast and offline-safe.
  await context.route(/fonts\.(googleapis|gstatic)\.com|youtube\.com|ytimg\.com/, (route) => route.abort())
  return context
}

/** Something that is a button today but may become a tab or link after a redesign. */
const control = (scope: Page | Locator, name: string | RegExp): Locator =>
  scope
    .getByRole('button', { name })
    .or(scope.getByRole('tab', { name }))
    .or(scope.getByRole('link', { name }))

// ------------------------------------------------------------------ parent

export async function openParentApp(page: Page): Promise<void> {
  await page.goto('/parent/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

export async function showSignUp(page: Page): Promise<void> {
  await control(page, /^sign up$/i).first().click()
  await expect(page.getByLabel(/^email/i)).toBeVisible()
}

export async function parentSignUp(page: Page, creds: ParentCreds): Promise<void> {
  await openParentApp(page)
  await showSignUp(page)
  const name = page.getByLabel(/your name/i)
  if (await name.count()) await name.fill(creds.name)
  await page.getByLabel(/^email/i).fill(creds.email)
  await page.getByLabel(/^password/i).fill(creds.password)
  await page.getByRole('button', { name: /create account|sign up/i }).last().click()
  await expect(page.getByRole('heading', { name: /^students$/i })).toBeVisible({ timeout: 20_000 })
}

export async function parentSignIn(page: Page, email: string, password: string): Promise<void> {
  await openParentApp(page)
  await page.getByLabel(/^email/i).fill(email)
  await page.getByLabel(/^password/i).fill(password)
  await page.getByRole('button', { name: /^sign in$/i }).last().click()
}

/** Adds a student from the Students list and lands on the new student's page. */
export async function addStudent(page: Page, nickname: string): Promise<void> {
  await page.getByRole('button', { name: /add (a )?student/i }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/first name|nickname/i).fill(nickname)
  await dialog.getByRole('button', { name: /add student/i }).click()
  await expect(page.getByRole('heading', { name: nickname }).first()).toBeVisible({ timeout: 15_000 })
}

const CODE_RE = /\b([A-HJ-NP-Z2-9]{4})[\s-]?([A-HJ-NP-Z2-9]{4})\b/

/** Opens the "link a device" sheet on the student page and returns the 8-character code (sheet stays open). */
export async function openPairingSheet(page: Page): Promise<string> {
  await page.getByRole('button', { name: /link a student device/i }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText(CODE_RE)
  const match = CODE_RE.exec(await dialog.innerText())
  if (!match) throw new Error('pairing code not found in dialog')
  return `${match[1]}${match[2]}`
}

export async function closeDialog(page: Page): Promise<void> {
  const dialog = page.getByRole('dialog')
  if (await dialog.count()) {
    await dialog.getByRole('button', { name: /close|cancel/i }).first().click()
    await expect(dialog).toHaveCount(0)
  }
}

export async function setPause(page: Page, paused: boolean): Promise<void> {
  const toggle = page.getByRole('switch', { name: /pause play time/i })
  await expect(toggle).toBeVisible()
  if ((await toggle.getAttribute('aria-checked')) !== String(paused)) await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', String(paused))
}

// ---------------------------------------------------------------------- kid

export async function openKidApp(page: Page): Promise<void> {
  await page.goto('/kid/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

export async function enterCode(page: Page, code: string): Promise<void> {
  await page.getByLabel(/^code/i).fill(code)
  await page.getByRole('button', { name: /link this device|link|connect/i }).first().click()
}

export async function tapPin(page: Page, pin: string): Promise<void> {
  for (const digit of pin) await page.getByRole('button', { name: digit, exact: true }).click()
}

/** Pair step on the kid app: code, then the two-step device PIN. Ends on the kid home screen. */
export async function kidPairWithCode(page: Page, code: string, pin: string = DEVICE_PIN): Promise<void> {
  await openKidApp(page)
  await enterCode(page, code)
  await expect(page.getByText(/pick a device pin/i)).toBeVisible({ timeout: 20_000 })
  await tapPin(page, pin)
  await expect(page.getByText(/type the pin again/i)).toBeVisible()
  await tapPin(page, pin)
  await expect(page.getByRole('button', { name: /^math/i })).toBeVisible({ timeout: 20_000 })
}

export async function kidTab(page: Page, name: 'Home' | 'Play' | 'Assigned'): Promise<void> {
  await control(page.getByRole('navigation', { name: /main/i }), name).click()
}

const MATH_RE = /(\d+)\s*([+−×x*-])\s*(\d+)\s*=\s*\?/

export function solveMath(prompt: string): number {
  const m = MATH_RE.exec(prompt)
  if (!m) throw new Error(`not a math prompt: ${prompt}`)
  const a = Number(m[1])
  const b = Number(m[3])
  if (m[2] === '+') return a + b
  if (m[2] === '×' || m[2] === 'x' || m[2] === '*') return a * b
  return a - b
}

export interface SetResult {
  readonly questions: number
  readonly minutes: number
  readonly resultText: string
}

/** Walks a practice set; `onQuestion` runs on every question screen (e.g. an a11y scan). Ends on the results screen. */
export async function completeMathSet(page: Page, onQuestion?: (index: number) => Promise<void>): Promise<SetResult> {
  await page.getByRole('button', { name: /^math/i }).click()
  const prompt = page.getByText(MATH_RE)
  const results = page.getByText(/minutes earned/i)
  let questions = 0
  for (let guard = 0; guard < 25; guard++) {
    await prompt.or(results).first().waitFor({ timeout: 20_000 })
    if (await results.isVisible()) break
    if (questions === 0 && onQuestion) await onQuestion(questions)
    await page.waitForTimeout(PACE_MS) // realistic pacing: the server rejects < 3 s per question
    const answer = String(solveMath((await prompt.first().innerText()).trim()))
    const label = new RegExp(`^(?:[A-F]\\s*)?${answer}$`)
    await page.getByRole('radio', { name: label }).or(page.getByRole('button', { name: label })).first().click()
    await page.getByRole('button', { name: /^check$/i }).click()
    await page.getByRole('button', { name: /^(continue|finish)$/i }).click()
    questions++
  }
  await expect(results).toBeVisible({ timeout: 30_000 })
  const resultText = await page.locator('body').innerText()
  const minutes = Number(/\+\s*(\d+)\s*minutes earned/i.exec(resultText)?.[1] ?? Number.NaN)
  return { questions, minutes, resultText }
}

/** Press and hold the "Parent" control, then type a PIN on the pad. */
export async function openParentZone(page: Page, pin: string): Promise<void> {
  const hold = page.getByRole('button', { name: /parent controls|parent/i }).first()
  await hold.scrollIntoViewIfNeeded()
  const box = await hold.boundingBox()
  if (!box) throw new Error('parent control has no box')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(1600)
  await page.mouse.up()
  await expect(page.getByText(/parent pin/i)).toBeVisible()
  await tapPin(page, pin)
}

/** Live updates should arrive on their own; if they do not within `waitMs`, reload once and re-check (and say so). */
export async function eventually(page: Page, check: (timeout: number) => Promise<void>, waitMs = 15_000): Promise<{ reloaded: boolean }> {
  try {
    await check(waitMs)
    return { reloaded: false }
  } catch {
    await page.reload()
    await check(15_000)
    return { reloaded: true }
  }
}

// ------------------------------------------------------------ paired setup

export interface PairedSetup {
  readonly parent: Page
  readonly kid: Page
  readonly parentContext: BrowserContext
  readonly kidContext: BrowserContext
  readonly creds: ParentCreds
  readonly student: string
  readonly code: string
  readonly pin: string
}

/** Parent signs up, adds a student, pairs a second (kid) context with the code. Parent page ends on the student's page. */
export async function setupPairedStudent(browser: Browser, testInfo: TestInfo): Promise<PairedSetup> {
  const parentContext = await newDeviceContext(browser, testInfo)
  const kidContext = await newDeviceContext(browser, testInfo)
  const parent = await parentContext.newPage()
  const kid = await kidContext.newPage()
  const creds = uniqueParent()
  const student = uniqueStudentName()
  await parentSignUp(parent, creds)
  await addStudent(parent, student)
  const code = await openPairingSheet(parent)
  await kidPairWithCode(kid, code)
  // The sheet closes itself once the parent app notices the link (polls every few seconds).
  await expect(parent.getByRole('dialog')).toHaveCount(0, { timeout: 20_000 })
  return { parent, kid, parentContext, kidContext, creds, student, code, pin: DEVICE_PIN }
}

export async function closeSetup(setup: PairedSetup): Promise<void> {
  await setup.kidContext.close()
  await setup.parentContext.close()
}

// -------------------------------------------------------------------- a11y

export interface A11yFinding {
  readonly screen: string
  readonly id: string
  readonly impact: string
  readonly help: string
  readonly nodes: number
  readonly target: string
}

/** Runs axe on the current screen. Callers decide what to do with serious/critical vs. moderate/minor. */
export async function scanScreen(page: Page, screen: string): Promise<A11yFinding[]> {
  await page.waitForTimeout(700) // let entry animations settle so contrast is measured on final colours
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze()
  return violations.map((v) => ({
    screen,
    id: v.id,
    impact: v.impact ?? 'minor',
    help: v.help,
    nodes: v.nodes.length,
    target: v.nodes[0]?.target.join(' ') ?? '',
  }))
}

export const isBlocking = (f: A11yFinding): boolean => f.impact === 'serious' || f.impact === 'critical'
