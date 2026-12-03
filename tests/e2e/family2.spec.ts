/**
 * Family layer 2 in the grown-up app (docs/overhaul/API.md 14), against the live local backend:
 * answering with a note, Undo after Give (take the minutes back), the new rules (daily play limit,
 * carry-over, no-school days), and a second grown-up with "requests only" access.
 *
 *   npx playwright test tests/e2e/family2.spec.ts
 */
import { expect, test, type Page } from '@playwright/test'
import { addStudent, closeSetup, isBlocking, kidTab, newDeviceContext, parentSignUp, scanScreen, setupPairedStudent, uniqueParent, uniqueStudentName } from './helpers'

/** No serious or critical axe findings on this screen. */
async function accessible(page: Page, screen: string): Promise<void> {
  expect((await scanScreen(page, screen)).filter(isBlocking)).toEqual([])
}

async function askForTime(kid: Page, minutes: 5 | 10 | 15 = 10): Promise<void> {
  await kidTab(kid, 'Play')
  await expect(kid.getByText(/your jar is empty/i).first()).toBeVisible({ timeout: 20_000 })
  await kid.getByRole('button', { name: /^ask for more time$/i }).click()
  const sheet = kid.getByRole('dialog')
  await sheet.getByRole('radio', { name: `${minutes} minutes`, exact: true }).click()
  await sheet.getByRole('radio', { name: /to finish my video/i }).click()
  await sheet.getByRole('button', { name: /^send to /i }).click()
  await expect(sheet.getByRole('button', { name: /^cancel request$/i })).toBeVisible({ timeout: 15_000 })
}

async function requestCard(parent: Page, student: string) {
  await parent.goto('/parent/#today')
  const card = parent.getByRole('region', { name: `Request from ${student}` })
  await expect(card).toBeVisible({ timeout: 20_000 })
  return card
}

test.describe('Family layer 2 (API.md 14)', () => {
  test('give then Undo takes the minutes back; answering with a note is logged with the note', async ({ browser }, testInfo) => {
    test.setTimeout(240_000)
    const s = await setupPairedStudent(browser, testInfo)
    try {
      await askForTime(s.kid, 10)
      let card = await requestCard(s.parent, s.student)
      await card.getByRole('button', { name: /^give 10 min$/i }).click()
      const toast = s.parent.getByText(new RegExp(`10 minutes are in ${s.student}.s jar`, 'i'))
      await expect(toast).toBeVisible()
      await s.parent.getByRole('button', { name: /^undo$/i }).click()
      await expect(s.parent.getByText(new RegExp(`took the 10 minutes back from ${s.student}`, 'i'))).toBeVisible({ timeout: 15_000 })

      // The kid closes the answer; with the minutes taken back the jar is empty again, so it can ask once more.
      const kidSheet = s.kid.getByRole('dialog')
      await expect(kidSheet.getByText(/gave you 10 minutes/i)).toBeVisible({ timeout: 20_000 })
      await kidSheet.getByRole('button', { name: /^keep playing$/i }).click()
      await s.kid.reload()
      await askForTime(s.kid, 5)

      card = await requestCard(s.parent, s.student)
      await card.getByRole('button', { name: /answer .* with a note/i }).click()
      await s.parent.getByRole('dialog').getByRole('button', { name: /no · do a set first/i }).click()
      await expect(s.parent.getByText(/you said no to .*do a set first/i).first()).toBeVisible()
      // "No" waits 5 s behind Undo, then goes to the server (the Activity check below waits for it).

      await s.parent.goto('/parent/#activity')
      const log = s.parent.locator('main')
      await expect(log.getByText(/you took 10 minutes back/i)).toBeVisible({ timeout: 15_000 })
      await expect(log.getByText(/you said no · “do a set first”/i)).toBeVisible()

      // Take minutes back on the child page: the jar is empty, so the sheet says so.
      await s.parent.goto('/parent/#family')
      await s.parent.getByRole('link', { name: new RegExp(s.student) }).first().click()
      await s.parent.getByRole('button', { name: new RegExp(`take minutes back from ${s.student}`, 'i') }).click()
      await expect(s.parent.getByRole('dialog').getByText(/jar is empty/i)).toBeVisible()
      await s.parent.keyboard.press('Escape')

      // Rename the linked device.
      await s.parent.getByRole('link', { name: /^devices/i }).click()
      await s.parent.getByRole('button', { name: /^rename /i }).first().click()
      const rename = s.parent.getByRole('dialog')
      await rename.getByLabel(/device name/i).fill('Kitchen tablet')
      await rename.getByRole('button', { name: /^save name$/i }).click()
      await expect(s.parent.getByText(/renamed to kitchen tablet/i)).toBeVisible({ timeout: 15_000 })
      await expect(s.parent.locator('main').getByText('Kitchen tablet', { exact: true })).toBeVisible()
    } finally {
      await closeSetup(s)
    }
  })

  test('new rules save, and a second grown-up with "requests only" joins by link, sees only what they may do, and is removed', async ({ browser }, testInfo) => {
    test.setTimeout(240_000)
    const ownerContext = await newDeviceContext(browser, testInfo)
    const helperContext = await newDeviceContext(browser, testInfo)
    try {
      const owner = await ownerContext.newPage()
      const creds = uniqueParent()
      const student = uniqueStudentName()
      await parentSignUp(owner, creds)
      await addStudent(owner, student)
      await owner.getByRole('button', { name: /i.ll do this later/i }).click()
      await owner.getByRole('button', { name: /^skip for now$/i }).click()
      await expect(owner.getByRole('heading', { name: /^today$/i })).toBeVisible({ timeout: 15_000 })

      // Rules: daily play limit, carry-over and a no-school day survive a reload.
      await owner.goto('/parent/#family')
      await owner.getByRole('link', { name: new RegExp(student) }).first().click()
      await owner.getByRole('link', { name: /rules and schedule/i }).click()
      // Bedtime may already be on after onboarding; no-school days need play hours or bedtime.
      for (const name of [/daily play limit/i, /limit what carries over/i, /^bedtime$/i]) {
        const sw = owner.getByRole('switch', { name })
        if ((await sw.getAttribute('aria-checked')) !== 'true') await sw.click()
        await expect(sw).toHaveAttribute('aria-checked', 'true')
      }
      await owner.getByRole('button', { name: /add no-school days/i }).click()
      await owner.getByRole('dialog').getByRole('button', { name: /^add days$/i }).click()
      await owner.getByRole('button', { name: /^save changes$/i }).click()
      await expect(owner.getByText(/^saved\./i).first()).toBeVisible({ timeout: 15_000 })
      await owner.reload()
      await expect(owner.getByRole('switch', { name: /daily play limit/i })).toHaveAttribute('aria-checked', 'true', { timeout: 15_000 })
      await expect(owner.getByRole('switch', { name: /limit what carries over/i })).toHaveAttribute('aria-checked', 'true')
      await expect(owner.getByRole('button', { name: /^remove /i })).toHaveCount(1)
      await accessible(owner, 'rules with play limit, carry-over and no-school days')

      // Word list keeps capitals and two-word items.
      await owner.goto('/parent/#family')
      await owner.getByRole('link', { name: new RegExp(student) }).first().click()
      await owner.getByRole('link', { name: /word list/i }).click()
      const words = 'Wednesday\nice cream\nfriend'
      await owner.getByLabel(/^words$/i).fill(words)
      await owner.getByRole('button', { name: /^save list$/i }).click()
      await expect(owner.getByText(/saved 3 words/i)).toBeVisible({ timeout: 15_000 })
      await owner.reload()
      await expect(owner.getByLabel(/^words$/i)).toHaveValue(words, { timeout: 15_000 })

      // Invite a "requests only" grown-up.
      await owner.goto('/parent/#family')
      await owner.getByRole('button', { name: /^invite a grown-up$/i }).click()
      const dialog = owner.getByRole('dialog')
      await dialog.getByRole('radio', { name: /requests only/i }).click()
      await dialog.getByRole('button', { name: /create invite code/i }).click()
      const spelled = (await dialog.locator('.code-display .visually-hidden').textContent()) ?? ''
      await accessible(owner, 'invite code sheet')
      const code = spelled.replace(/\s/g, '')
      expect(code).toMatch(/^[A-Z0-9]{8}$/)
      await dialog.getByRole('button', { name: /close/i }).first().click()

      // The helper opens the link signed out, creates an account and joins.
      const helper = await helperContext.newPage()
      await helper.goto(`/parent/#join/${code}`)
      await expect(helper.getByText(/invited to help with a family/i)).toBeVisible()
      const helperCreds = { ...uniqueParent(), name: 'Grandma' }
      await helper.getByLabel(/your name/i).fill(helperCreds.name)
      await helper.getByLabel(/^email/i).fill(helperCreds.email)
      await helper.getByLabel(/^password/i).fill(helperCreds.password)
      await helper.getByRole('button', { name: /^create account$/i }).click()
      await expect(helper.getByRole('heading', { name: /^join a family$/i })).toBeVisible({ timeout: 20_000 })
      await accessible(helper, 'join a family')
      await helper.getByRole('button', { name: /^join family$/i }).click()
      await expect(helper.getByRole('heading', { name: /you joined e2e parent.s family/i })).toBeVisible({ timeout: 15_000 })
      await helper.getByRole('link', { name: /go to today/i }).click()
      await expect(helper.getByRole('heading', { name: student })).toBeVisible({ timeout: 15_000 })

      // Requests only: no rules, no practice details, no remove.
      await helper.goto('/parent/#family')
      await helper.getByRole('link', { name: new RegExp(student) }).first().click()
      await expect(helper.getByText(/practice details are private/i)).toBeVisible({ timeout: 15_000 })
      await expect(helper.getByRole('link', { name: /rules and schedule/i })).toHaveCount(0)
      await expect(helper.getByRole('button', { name: /^remove /i })).toHaveCount(0)
      await accessible(helper, 'child page, requests only')

      // The owner sees Grandma and removes her.
      await owner.reload()
      await expect(owner.getByRole('button', { name: /^grandma/i })).toBeVisible({ timeout: 15_000 })
      await accessible(owner, 'family with grown-ups')
      await owner.getByRole('button', { name: /^grandma/i }).click()
      await owner.getByRole('dialog').getByRole('button', { name: /^remove$/i }).click()
      await expect(owner.getByText(/removed grandma/i)).toBeVisible({ timeout: 15_000 })
    } finally {
      await helperContext.close()
      await ownerContext.close()
    }
  })
})
