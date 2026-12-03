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
/**
 * A time zone where it is daytime right now. New children get a default bedtime, so a run at 2 am local
 * time would land every kid screen on "It's bedtime". Both apps take the family's zone from the browser
 * at sign-up, so giving every context the same daytime zone keeps the flows on their normal screens.
 */
const ZONES = ['Pacific/Kiritimati', 'Pacific/Auckland', 'Asia/Tokyo', 'Asia/Shanghai', 'Asia/Kolkata', 'Asia/Dubai', 'Europe/Moscow', 'Europe/Berlin', 'Europe/London', 'Atlantic/Azores', 'America/Sao_Paulo', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu']
export const DAYTIME_ZONE: string = (() => {
  const hourIn = (zone: string) => Number(new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', hourCycle: 'h23' }).format(new Date()))
  return ZONES.find((z) => hourIn(z) >= 10 && hourIn(z) <= 15) ?? ZONES.find((z) => hourIn(z) >= 9 && hourIn(z) <= 17) ?? 'UTC'
})()

export async function newDeviceContext(browser: Browser, testInfo: TestInfo, extra: Record<string, unknown> = {}): Promise<BrowserContext> {
  const context = await browser.newContext({ timezoneId: DAYTIME_ZONE, ...testInfo.project.use, ...extra })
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
  await page.getByRole('link', { name: /create an account/i }).click()
  await expect(page.getByRole('heading', { name: /create your account/i })).toBeVisible()
  await expect(page.getByLabel(/^email/i)).toBeVisible()
}

/** Signs up a new grown-up; ends on onboarding step 1 ("Who's going to use Minute Jar?"). */
export async function parentSignUp(page: Page, creds: ParentCreds): Promise<void> {
  await page.goto('/parent/#signup')
  await expect(page.getByRole('heading', { name: /create your account/i })).toBeVisible()
  await page.getByLabel(/your name/i).fill(creds.name)
  await page.getByLabel(/^email/i).fill(creds.email)
  await page.getByLabel(/^password/i).fill(creds.password)
  await page.getByRole('button', { name: /^create account$/i }).click()
  await expect(page.getByRole('heading', { name: /who.s going to use minute jar/i })).toBeVisible({ timeout: 20_000 })
}

export async function parentSignIn(page: Page, email: string, password: string): Promise<void> {
  await openParentApp(page)
  await page.getByLabel(/^email/i).fill(email)
  await page.getByLabel(/^password/i).fill(password)
  await page.getByRole('button', { name: /^sign in$/i }).click()
}

/**
 * Adds a child. A new parent goes through onboarding steps 1-3 (who, the deal, videos); later
 * children use Family -> "Add a child". Either way the page ends on "Link {name}'s device" / the
 * child's Devices page.
 */
export async function addStudent(page: Page, nickname: string): Promise<void> {
  const onboarding = page.getByRole('heading', { name: /who.s going to use minute jar/i })
  if (await onboarding.isVisible()) {
    await page.getByLabel(/first name or nickname/i).fill(nickname)
    await page.getByRole('button', { name: /^continue$/i }).click()
    await expect(page.getByRole('heading', { name: new RegExp(`set the deal for ${nickname}`, 'i') })).toBeVisible({ timeout: 15_000 })
    // Play hours off so flows don't depend on the time of day (bedtime blocks practice).
    const hours = page.getByRole('switch', { name: /turn on play hours/i })
    if ((await hours.getAttribute('aria-checked')) === 'true') await hours.click()
    await expect(hours).toHaveAttribute('aria-checked', 'false')
    await page.getByRole('button', { name: /^continue$/i }).click()
    // Step 3: band videos are already ticked; keep them.
    await expect(page.getByRole('heading', { name: new RegExp(`pick videos ${nickname} can watch`, 'i') })).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: /^continue$/i }).click()
    await expect(page.getByRole('heading', { name: new RegExp(`link ${nickname}.s device`, 'i') })).toBeVisible({ timeout: 15_000 })
    return
  }
  await page.goto('/parent/#family')
  await page.getByRole('button', { name: /add a child/i }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/first name or nickname/i).fill(nickname)
  await dialog.getByRole('button', { name: /^add child$/i }).click()
  await expect(page.getByRole('heading', { name: /^devices$/i })).toBeVisible({ timeout: 15_000 })
}

const CODE_RE = /\b([A-HJ-NP-Z2-9]{4})[\s-]?([A-HJ-NP-Z2-9]{4})\b/

/**
 * Returns the 8-character pairing code. On onboarding step 3 the code is on the page; on a
 * child's Devices page it opens the "Link a device" sheet (which stays open).
 */
export async function openPairingSheet(page: Page): Promise<string> {
  const linkButton = page.getByRole('button', { name: /^link a device$/i })
  const scope: Locator = (await linkButton.isVisible()) ? page.getByRole('dialog') : page.locator('main')
  if (await linkButton.isVisible()) await linkButton.click()
  await expect(scope).toBeVisible()
  await expect(scope.getByText(/expires in/i)).toBeVisible({ timeout: 15_000 })
  const match = CODE_RE.exec(await scope.locator('.code-display').first().innerText())
  if (!match) throw new Error('pairing code not found')
  return `${match[1]}${match[2]}`
}

/**
 * After the kid device links: the parent sees "Linked: ...". In onboarding, "Continue" leads to
 * the lock-down step ("Keep {name} inside Minute Jar") and "I've done this" finishes on Today.
 */
export async function finishLinking(page: Page): Promise<void> {
  await expect(page.getByText(/^linked:/i).first()).toBeVisible({ timeout: 20_000 })
  const dialog = page.getByRole('dialog')
  if (await dialog.count()) await expect(dialog).toHaveCount(0, { timeout: 10_000 })
  const next = page.getByRole('button', { name: /^continue$/i })
  if (await next.count()) {
    await next.click()
    await expect(page.getByRole('heading', { name: /inside minute jar/i })).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: /^i.ve done this$/i }).click()
  } else await page.goto('/parent/#today')
  await expect(page.getByRole('heading', { name: /^today$/i })).toBeVisible({ timeout: 15_000 })
}

export async function closeDialog(page: Page): Promise<void> {
  const dialog = page.getByRole('dialog')
  if (await dialog.count()) {
    await dialog.getByRole('button', { name: /close|cancel|keep/i }).first().click()
    await expect(dialog).toHaveCount(0)
  }
}

/** Pause ("Until I turn it back on") or resume play from the Today panel. */
export async function setPause(page: Page, paused: boolean): Promise<void> {
  if (!/#today$/.test(page.url())) await page.goto('/parent/#today')
  const pause = page.getByRole('button', { name: /^pause play for /i }).first()
  const resume = page.getByRole('button', { name: /^resume play for /i }).first()
  await expect(pause.or(resume)).toBeVisible({ timeout: 15_000 })
  if (paused && (await pause.isVisible())) {
    await pause.click()
    await page.getByRole('dialog').getByRole('button', { name: /until i turn it back on/i }).click()
  } else if (!paused && (await resume.isVisible())) {
    await resume.click()
  }
  await expect(paused ? resume : pause).toBeVisible({ timeout: 15_000 })
}

// ---------------------------------------------------------------------- kid

/** Opens /kid/. On iPhone Safari (not a Home Screen app) the "Add to Home Screen" screen comes first: continue in Safari. */
export async function openKidApp(page: Page): Promise<void> {
  await page.goto('/kid/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const install = page.getByRole('button', { name: /^continue in safari$/i })
  if (await install.isVisible()) {
    await install.click()
    await expect(page.getByRole('heading', { name: /link this device/i })).toBeVisible()
  }
}

/** Types the code (the field auto-submits at 8 characters); presses "Link this device" when it is still there. */
export async function enterCode(page: Page, code: string): Promise<void> {
  await page.getByLabel(/^code/i).fill(code)
  if (code.length >= 8) return // 8 characters submit on their own
  await page.getByRole('button', { name: /^link this device$/i }).click()
}

export async function tapPin(page: Page, pin: string): Promise<void> {
  for (const digit of pin) await page.getByRole('button', { name: digit, exact: true }).click()
}

/** Pair step on the kid app: code, then the grown-up PIN twice. Ends on the Learn tab. */
export async function kidPairWithCode(page: Page, code: string, pin: string = DEVICE_PIN): Promise<void> {
  await openKidApp(page)
  await enterCode(page, code)
  await expect(page.getByRole('heading', { name: /choose a 4-digit pin/i })).toBeVisible({ timeout: 20_000 })
  await tapPin(page, pin)
  await expect(page.getByRole('heading', { name: /type the pin again/i })).toBeVisible()
  await tapPin(page, pin)
  await expect(page.getByRole('button', { name: /^math/i })).toBeVisible({ timeout: 20_000 })
}

/** The child app has two tabs, Learn and Play ("Home" maps to Learn; lessons now live on Learn). */
export async function kidTab(page: Page, name: 'Home' | 'Play' | 'Assigned'): Promise<void> {
  const label = name === 'Play' ? /^play/i : /^learn$/i
  await page.getByRole('navigation', { name: /main/i }).getByRole('link', { name: label }).click()
}

const MATH_RE = /(\d+)\s*([+−×÷x*-])\s*(\d+)\s*=\s*\?/

export function solveMath(prompt: string): number {
  const m = MATH_RE.exec(prompt)
  if (!m) throw new Error(`not a math prompt: ${prompt}`)
  const a = Number(m[1])
  const b = Number(m[3])
  if (m[2] === '+') return a + b
  if (m[2] === '×' || m[2] === 'x' || m[2] === '*') return a * b
  if (m[2] === '÷') return a / b
  return a - b
}

export interface SetResult {
  readonly questions: number
  readonly minutes: number
  readonly resultText: string
}

/**
 * Walks a Math set at a realistic pace and answers correctly. Not every prompt is an equation (dots, clocks,
 * shapes), so the correct index comes from the dev-only `data-e2e-answer` hook on the choices group.
 * `onQuestion` runs on the first question screen (e.g. an a11y scan). Ends on the results screen.
 */
export async function completeMathSet(page: Page, onQuestion?: (index: number) => Promise<void>): Promise<SetResult> {
  await page.getByRole('button', { name: /^math/i }).click()
  const group = page.locator('[data-e2e-answer]')
  const score = page.getByRole('heading', { name: /^\d+ of \d+ right$/ })
  let questions = 0
  for (let guard = 0; guard < 25; guard++) {
    await group.or(score).first().waitFor({ timeout: 20_000 })
    if (await score.isVisible()) break
    if (questions === 0 && onQuestion) await onQuestion(questions)
    await page.waitForTimeout(PACE_MS) // realistic pacing: the server rejects < 3 s per question
    const index = await group.getAttribute('data-e2e-answer')
    await group.locator(`[data-choice="${index}"]`).click()
    await page.getByRole('button', { name: /^(next|see my score)$/i }).click()
    questions++
  }
  await expect(score).toBeVisible({ timeout: 30_000 })
  const line = page.getByText(/minutes? added|practice only|already earned|need \d+ right|too quick|couldn.t be saved|will be added/i).first()
  await expect(line).toBeVisible({ timeout: 15_000 })
  const resultText = await page.locator('body').innerText()
  const minutes = Number(/(\d+) minutes? added/i.exec(resultText)?.[1] ?? Number.NaN)
  return { questions, minutes, resultText }
}

/** Press and hold the grown-up control (1.5 s), then type the PIN on the pad. */
export async function openParentZone(page: Page, pin: string): Promise<void> {
  const hold = page.getByRole('button', { name: /grown-up settings/i }).first()
  await hold.scrollIntoViewIfNeeded()
  const box = await hold.boundingBox()
  if (!box) throw new Error('grown-up control has no box')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(1800)
  await page.mouse.up()
  await expect(page.getByRole('heading', { name: /grown-up pin/i })).toBeVisible()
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

/** Parent signs up, adds a student, pairs a second (kid) context with the code. Parent page ends on Today. */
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
  // The parent app notices the link (realtime devices INSERT, or its 5 s poll), then goes to Today.
  await finishLinking(parent)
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

/**
 * Waits until the screen holds still: no toast on screen (they fade out on a timer, and axe would measure a
 * half-transparent one) and no finite animation or transition still running (so contrast is measured on final
 * colours). Infinite animations (spinners) are ignored. Every wait is bounded, so a stuck animation cannot hang a scan.
 */
export async function settleScreen(page: Page): Promise<void> {
  await page.waitForFunction(() => !document.querySelector('.toast-region .toast'), undefined, { timeout: 10_000 }).catch(() => undefined)
  await page
    .waitForFunction(
      () =>
        document.getAnimations().every((a) => {
          if (a.playState !== 'running') return true
          return a.effect?.getComputedTiming().iterations === Infinity
        }),
      undefined,
      { timeout: 4_000 },
    )
    .catch(() => undefined)
  // Two frames so the last style change is painted. Bounded like every other wait here: a page whose frames
  // stall (WebKit on a loaded machine) must not hang the scan until the test times out.
  await page
    .evaluate(
      (ms) =>
        new Promise<void>((done) => {
          const timer = setTimeout(done, ms)
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              clearTimeout(timer)
              done()
            }),
          )
        }),
      2_000,
    )
    .catch(() => undefined)
}

/** Runs axe on the current screen. Callers decide what to do with serious/critical vs. moderate/minor. */
export async function scanScreen(page: Page, screen: string): Promise<A11yFinding[]> {
  await settleScreen(page)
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
