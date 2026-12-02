import { Copy, Eye, Pause, Plus, RotateCw, Settings, Trash2, X } from '../shared/icons'
import {
  bindChipToggles,
  bindCodeInput,
  bindRadioGroup,
  bindStepper,
  bindSwitch,
  bindTextareaCounter,
  button,
  checkLine,
  chipChoices,
  chipToggles,
  codeField,
  iconButton,
  segmented,
  selectField,
  setBusy,
  showToast,
  stepper,
  switchRow,
  textField,
  textareaField,
  timeField,
  type ButtonVariant,
} from '../shared/ui'
import { demo, grid, onAction, sub, type SectionDef } from './kit'

const VARIANTS: Array<[ButtonVariant, string]> = [
  ['primary', 'Give 10 min'],
  ['secondary', 'Pause'],
  ['quiet', "I'll do this later"],
  ['danger', 'Delete account'],
  ['danger-quiet', 'Remove Maya'],
]

function buttons(): string {
  const sizes = VARIANTS.map(([variant, label]) =>
    demo(`${variant} · L / M / S`, ['L', 'M', 'S'].map((size) => button({ label, variant, size: size as 'L' | 'M' | 'S' })).join(''), true),
  )
  const states = [
    demo('with icon', button({ label: '+10 min', icon: Plus }) + button({ label: 'Pause', icon: Pause })),
    demo('disabled (aria-disabled, still focusable)', button({ label: 'Waiting for the device…', variant: 'primary', disabled: true, describedBy: 'sg-why' }) + `<span class="t-small ink-2" id="sg-why">Link the device first.</span>`),
    demo('busy (tap to toggle)', button({ label: 'Save changes', variant: 'primary', attrs: { 'data-sg': 'busy' } }) + button({ label: 'Give 5 min', attrs: { 'data-sg': 'busy' } })),
    demo('block on phone (sheets, sticky bars)', button({ label: 'Send to Alex', variant: 'primary', size: 'L', block: true }), true),
    demo('confirm stack: action on top', `<div class="btn-stack btn-stack--row">${button({ label: 'Unlink', variant: 'danger', size: 'L', block: 'phone' })}${button({ label: 'Cancel', size: 'L', block: 'phone' })}</div>`, true),
  ]
  return sub('Buttons', grid(sizes) + `<div style="margin-top:var(--s-6)">${grid(states)}</div>`)
}

function iconButtons(): string {
  return sub(
    'Icon buttons',
    grid([
      demo('plain (hover shows --sunken)', [iconButton({ icon: X, label: 'Close' }), iconButton({ icon: RotateCw, label: 'Refresh' }), iconButton({ icon: Settings, label: 'Grown-up settings' })].join('')),
      demo('secondary, disabled', iconButton({ icon: Copy, label: 'Copy link', variant: 'secondary' }) + iconButton({ icon: Trash2, label: 'Remove video', disabled: true })),
    ]),
  )
}

function inputs(): string {
  const password = textField({
    id: 'sg-pass',
    label: 'Password',
    type: 'password',
    autocomplete: 'current-password',
    trailing: iconButton({ icon: Eye, label: 'Show password', attrs: { 'data-sg': 'reveal' } }),
  })
  return sub(
    'Inputs',
    grid(
      [
        demo('text · label, help', textField({ label: 'Your name', help: 'What your kids will see, like Alex or Mom', autocomplete: 'name' }), true),
        demo('error', textField({ label: 'Email', type: 'email', value: 'alex@', error: 'Enter a full email address, like alex@example.com.' }), true),
        demo('password with show/hide', password, true),
        demo('select', selectField({ label: 'Time zone', value: 'America/Chicago', options: ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles'].map((v) => ({ value: v, label: v })) }), true),
        demo('code (auto-submits at 8)', codeField({ id: 'sg-code', label: 'Code' }) + `<p class="t-small ink-2" role="status" id="sg-code-status"></p>`, true),
        demo('time (5-minute steps)', timeField({ label: 'Play ends', value: '19:30' }), true),
        demo('textarea · counter within 20% of the limit', textareaField({ id: 'sg-words', label: 'Word list', maxlength: 60, value: 'because\nfriend\nbeautiful\nthrough\nwhich' }), true),
        demo('stepper · long-press repeats', stepper({ id: 'sg-step', label: 'Minutes per set', value: 10, min: 1, max: 60, unit: 'min' }) + stepper({ label: 'Daily limit', value: 300, min: 5, max: 300, step: 5, unit: 'min a day' }), true),
        demo('checkbox and radio', checkLine({ label: 'Show teaching tools', checked: true }) + checkLine({ label: 'Standard', type: 'radio', name: 'sg-r', checked: true }) + checkLine({ label: 'Generous', type: 'radio', name: 'sg-r' }), true),
      ],
      true,
    ),
  )
}

function selection(): string {
  return sub(
    'Selection',
    grid(
      [
        demo('segmented · arrow keys move', segmented({ label: 'Questions per set', value: '5', options: ['3', '5', '8', '10'].map((v) => ({ value: v, label: v })) }), true),
        demo('segmented · appearance', segmented({ label: 'Appearance', value: 'system', options: [{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }] }), true),
        demo('switch rows', switchRow({ label: 'Play hours', checked: true }) + switchRow({ label: 'Reading', help: 'At least one subject stays on', checked: true, disabled: true }) + switchRow({ label: 'Sounds', checked: false }), true),
        demo('selectable chips · single choice', chipChoices({ label: 'Why?', value: 'video', stack: true, options: [{ value: 'video', label: 'To finish my video' }, { value: 'game', label: 'To finish my game' }, { value: 'weekend', label: "It's the weekend" }] }), true),
        demo('chip toggles · school days', chipToggles({ label: 'School days', days: true, values: ['mon', 'tue', 'wed', 'thu', 'fri'], options: [['mon', 'M', 'Monday'], ['tue', 'T', 'Tuesday'], ['wed', 'W', 'Wednesday'], ['thu', 'T', 'Thursday'], ['fri', 'F', 'Friday'], ['sat', 'S', 'Saturday'], ['sun', 'S', 'Sunday']].map(([value, label, ariaLabel]) => ({ value: value ?? '', label: label ?? '', ariaLabel })) }), true),
      ],
      true,
    ),
  )
}

export const controlsSection: SectionDef = {
  id: 'controls',
  title: 'Actions and inputs',
  lede: 'One filled blue button per view. Buttons are verbs that say what happens. Disabled controls stay focusable and say why.',
  render: () => buttons() + iconButtons() + inputs() + selection(),
  bind: (root) => {
    onAction(root, 'busy', (el) => setBusy(el, el.getAttribute('aria-busy') !== 'true'))
    onAction(root, 'reveal', (el) => {
      const input = root.querySelector<HTMLInputElement>('#sg-pass')
      if (!input) return
      const show = input.type === 'password'
      input.type = show ? 'text' : 'password'
      el.setAttribute('aria-label', show ? 'Hide password' : 'Show password')
    })
    root.querySelectorAll<HTMLElement>('[role="radiogroup"]').forEach((g) => bindRadioGroup(g, () => undefined))
    root.querySelectorAll<HTMLElement>('[data-switch-row]').forEach((r) => bindSwitch(r, () => undefined))
    root.querySelectorAll<HTMLElement>('.chip-group[role="group"]').forEach((g) => bindChipToggles(g, () => undefined))
    root.querySelectorAll<HTMLElement>('.stepper').forEach((s) => bindStepper(s, () => undefined, 5))
    root.querySelectorAll<HTMLElement>('.textarea-wrap').forEach((t) => t.parentElement && bindTextareaCounter(t.parentElement))
    const code = root.querySelector<HTMLInputElement>('#sg-code')
    if (code) {
      bindCodeInput(code, 8, (value) => {
        const status = root.querySelector('#sg-code-status')
        if (status) status.textContent = `Checking ${value}`
        showToast(`Code ${value} entered.`)
      })
    }
  },
}
