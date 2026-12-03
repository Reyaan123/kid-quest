// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { html } from '../dom'
import { button, setBusy } from './button'
import { bindChipToggles, bindRadioGroup, bindSwitch, chipToggles, segmented, switchRow } from './controls'
import { bindCodeInput, bindDeferredErrors, bindStepper, bindTextareaCounter, stepper, textareaField, textField } from './forms'
import { jar } from './jar'
import { animateJar, jarChip, updateJarChip } from './jarMotion'
import { answerChoices, bindChoices, markAnswer, showFeedback } from './quiz'
import { requestCard, resolveRequestCard, setRequestBusy } from './request'
import { confirmSheet, openSheet, openSheetCount } from './sheet'
import { applyTheme, initUi, readThemePref } from './theme'
import { dismissToast, showToast } from './toast'

function mount<T extends HTMLElement = HTMLElement>(markup: string): T {
  const el = html<T>(markup)
  document.body.append(el)
  return el
}

const key = (target: EventTarget, k: string, extra: KeyboardEventInit = {}) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...extra }))

beforeEach(() => {
  document.body.innerHTML = ''
  document.documentElement.dataset.app = 'parent'
})

afterEach(() => {
  vi.useRealTimers()
})

describe('sheet', () => {
  it('moves focus to the title, traps Tab, closes on Escape and returns focus', async () => {
    const opener = mount<HTMLButtonElement>(button({ label: 'Pause' }))
    const page = mount('<main><a href="#x">Behind</a></main>')
    opener.focus()
    const ctl = openSheet({ title: 'Pause play for Maya', body: button({ label: 'For 1 hour', attrs: { id: 'first' } }) })
    expect(document.activeElement).toBe(ctl.title)
    expect(ctl.sheet.getAttribute('aria-modal')).toBe('true')
    expect(ctl.sheet.getAttribute('aria-labelledby')).toBe(ctl.title.id)
    expect(page.inert).toBe(true)

    // Order inside the sheet: close (X) in the header, then the body button.
    const close = ctl.sheet.querySelector<HTMLElement>('[data-sheet-close]')
    const last = ctl.sheet.querySelector<HTMLElement>('#first')
    last?.focus()
    key(document, 'Tab')
    expect(document.activeElement).toBe(close)
    key(document, 'Tab', { shiftKey: true })
    expect(document.activeElement).toBe(last)

    key(document, 'Escape')
    await new Promise((r) => setTimeout(r, 400))
    expect(openSheetCount()).toBe(0)
    expect(page.inert).toBe(false)
    expect(document.activeElement).toBe(opener)
  })

  it('ignores Escape and scrim taps when not dismissible', async () => {
    const ctl = openSheet({ title: 'Your jar is empty', body: '<p>Practice to add more minutes.</p>', dismissible: false })
    key(document, 'Escape')
    ctl.root.querySelector<HTMLElement>('[data-sheet-scrim]')?.click()
    expect(openSheetCount()).toBe(1)
    expect(ctl.sheet.querySelector('[data-sheet-close]')).toBeNull()
    await ctl.close()
    expect(openSheetCount()).toBe(0)
  })

  it('resolves confirm sheets', async () => {
    const pending = confirmSheet({ title: "Unlink Maya's iPad?", line: 'It will go back to the link screen.', confirmLabel: 'Unlink', destructive: true })
    const confirm = document.querySelector<HTMLElement>('[data-confirm]')
    expect(confirm?.className).toContain('btn--danger')
    confirm?.click()
    await expect(pending).resolves.toBe(true)
  })

  it('ignores a confirm tap after Cancel started closing', async () => {
    const pending = confirmSheet({ title: 'Remove Maya?', line: 'This deletes her history.', confirmLabel: 'Remove', destructive: true })
    document.querySelector<HTMLElement>('.sheet [data-sheet-close].btn')?.click()
    document.querySelector<HTMLElement>('[data-confirm]')?.click()
    await expect(pending).resolves.toBe(false)
  })
})

describe('controls behaviour', () => {
  it('moves selection with arrow keys and skips disabled radios', () => {
    const group = mount(
      segmented({
        label: 'Level',
        value: 'a',
        options: [
          { value: 'a', label: 'K–1' },
          { value: 'b', label: '2–3', disabled: true },
          { value: 'c', label: '4–5' },
        ],
      }),
    )
    const onChange = vi.fn()
    bindRadioGroup(group, onChange)
    const first = group.querySelector<HTMLElement>('[data-value="a"]') as HTMLElement
    first.focus()
    key(first, 'ArrowRight')
    expect(onChange).toHaveBeenCalledWith('c')
    expect(document.activeElement?.getAttribute('data-value')).toBe('c')
    expect(first.tabIndex).toBe(-1)
  })

  it('flips a switch from anywhere on its row', () => {
    const row = mount(switchRow({ label: 'Sounds', checked: false }))
    const onChange = vi.fn()
    bindSwitch(row, onChange)
    row.querySelector<HTMLElement>('.switch-row__label')?.click()
    expect(onChange).toHaveBeenLastCalledWith(true)
    expect(row.querySelector('[role="switch"]')?.getAttribute('aria-checked')).toBe('true')
  })

  it('toggles multi-select chips', () => {
    const group = mount(chipToggles({ label: 'School days', values: [], options: [{ value: 'mon', label: 'M' }, { value: 'tue', label: 'T' }] }))
    const onChange = vi.fn()
    bindChipToggles(group, onChange)
    group.querySelector<HTMLElement>('[data-value="tue"]')?.click()
    expect(onChange).toHaveBeenLastCalledWith(['tue'])
  })

  it('steps with keyboard activation and stops at the bounds', () => {
    const root = mount(stepper({ label: 'Minutes per set', value: 59, min: 1, max: 60 }))
    const onChange = vi.fn()
    bindStepper(root, onChange)
    const up = root.querySelector<HTMLElement>('[data-step="up"]') as HTMLElement
    up.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }))
    up.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }))
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(root.querySelector('.stepper__num')?.textContent).toBe('60')
    expect(up.getAttribute('aria-disabled')).toBe('true')
  })

  it('normalises and auto-submits codes, counts textarea characters', () => {
    const input = mount<HTMLInputElement>('<input>')
    const done = vi.fn()
    bindCodeInput(input, 8, done)
    input.value = 'k7mp-2qxr'
    input.dispatchEvent(new Event('input'))
    input.dispatchEvent(new Event('input'))
    expect(done).toHaveBeenCalledTimes(1)
    expect(done).toHaveBeenCalledWith('K7MP2QXR')

    const field = mount(textareaField({ label: 'Reading text', maxlength: 10 }))
    bindTextareaCounter(field)
    const area = field.querySelector('textarea') as HTMLTextAreaElement
    area.value = '123456789'
    area.dispatchEvent(new Event('input'))
    expect(field.querySelector<HTMLElement>('.textarea-count')?.hidden).toBe(false)
  })
})

describe('buttons and guard', () => {
  it('swaps icon for spinner while busy and restores it', () => {
    const btn = mount(button({ label: 'Save changes', icon: undefined }))
    setBusy(btn, true)
    expect(btn.getAttribute('aria-busy')).toBe('true')
    expect(btn.querySelector('.spinner')).not.toBeNull()
    setBusy(btn, false)
    expect(btn.querySelector('.spinner')).toBeNull()
  })

  it('blocks clicks on aria-disabled controls after initUi', () => {
    initUi('parent')
    const btn = mount(button({ label: 'Save changes', disabled: true }))
    const onClick = vi.fn()
    btn.addEventListener('click', onClick)
    btn.click()
    expect(onClick).not.toHaveBeenCalled()
  })
})

describe('theme', () => {
  it('persists the parent preference and never darkens the child app', () => {
    initUi('parent')
    applyTheme('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(readThemePref()).toBe('dark')
    applyTheme('system')
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
    initUi('kid')
    applyTheme('dark')
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
  })
})

describe('toast', () => {
  it('keeps one toast at a time in a status region', () => {
    showToast('Added 10 minutes for Theo.')
    showToast('Rules saved.', { action: { label: 'Undo', onClick: () => undefined } })
    const region = document.querySelector('.toast-region')
    expect(region?.getAttribute('role')).toBe('status')
    expect(region?.querySelectorAll('.toast')).toHaveLength(1)
    expect(region?.textContent).toContain('Rules saved.')
    dismissToast()
  })
})

describe('quiz behaviour', () => {
  it('marks right, wrong and dims the rest, then focuses Next', () => {
    const group = mount(answerChoices({ promptId: 'p', items: [{ text: '35' }, { text: '45' }, { text: '25' }] }))
    const region = mount('<div class="feedback" id="fb" role="status" aria-live="polite"></div>')
    const picks: number[] = []
    bindChoices(group, (i) => picks.push(i))
    group.querySelector<HTMLElement>('[data-choice="1"]')?.click()
    key(document, '3')
    expect(picks).toEqual([1])
    markAnswer(group, 1, 0, 'fb')
    expect(group.querySelector('[data-choice="0"]')?.classList.contains('choice--right')).toBe(true)
    expect(group.querySelector('[data-choice="1"]')?.getAttribute('aria-describedby')).toBe('fb')
    expect(group.querySelector('[data-choice="2"]')?.classList.contains('choice--dim')).toBe(true)
    const next = showFeedback(region, { right: false, headline: 'Not this one. The answer is 35.', explanation: 'Trade a ten.', nextLabel: 'Next' })
    expect(document.activeElement).toBe(next)
    expect(region.textContent).toContain('Trade a ten.')
  })
})

describe('jar behaviour', () => {
  it('jumps to the final level and value when duration is 0', async () => {
    const root = mount(jar({ balance: 24, cap: 60, withCap: true }))
    const ticks: number[] = []
    await animateJar(root, { from: 24, to: 34, cap: 60, duration: 0, onTick: (i) => ticks.push(i) })
    expect(root.querySelector('[data-jar-number]')?.textContent).toBe('34')
    expect(ticks).toHaveLength(10)
    expect(root.querySelector('svg')?.getAttribute('aria-label')).toBe('34 minutes in the jar out of 60 for today')
  })

  it('announces one minute left once and updates the name per minute', () => {
    const chip = mount(jarChip(125, 60))
    updateJarChip(chip, 61, 60)
    expect(chip.getAttribute('aria-label')).toBe('2 minutes left')
    updateJarChip(chip, 60, 60)
    const live = chip.querySelector('[data-jar-chip-live]')
    expect(live?.textContent).toBe('1 minute left')
    live!.textContent = ''
    updateJarChip(chip, 59, 60)
    expect(live?.textContent).toBe('')
    expect(chip.classList.contains('jar-chip--low')).toBe(true)
  })
})

describe('request card behaviour', () => {
  it('goes busy, collapses to one line and removes itself', async () => {
    vi.useFakeTimers()
    const card = mount(requestCard({ id: 'r', childName: 'Maya', avatar: 'blue', minutes: 10, context: 'x', expiresInMs: 60_000 }))
    const give = card.querySelector<HTMLElement>('[data-give="10"]') as HTMLElement
    setRequestBusy(card, give)
    expect(give.getAttribute('aria-busy')).toBe('true')
    expect(card.querySelector('[data-give="0"]')?.getAttribute('aria-disabled')).toBe('true')
    const done = resolveRequestCard(card, 'Gave Maya 10 minutes.')
    expect(card.textContent).toContain('Gave Maya 10 minutes.')
    await vi.runAllTimersAsync()
    await done
    expect(card.isConnected).toBe(false)
  })
})

describe('deferred errors', () => {
  it('hides an error until the field is left, then keeps it after a re-render', async () => {
    const form = mount(`<form>${textField({ id: 'em', label: 'Email', error: 'Enter a full email.' })}</form>`)
    bindDeferredErrors(form)
    const field = form.querySelector('.field') as HTMLElement
    expect(form.hasAttribute('data-defer-errors')).toBe(true)
    expect(field.hasAttribute('data-touched')).toBe(false)
    field.querySelector('input')?.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
    expect(field.hasAttribute('data-touched')).toBe(true)
    form.innerHTML = textField({ id: 'em', label: 'Email', error: 'Enter a full email.' })
    await new Promise((r) => setTimeout(r, 0))
    expect(form.querySelector('.field')?.hasAttribute('data-touched')).toBe(true)
  })
})
