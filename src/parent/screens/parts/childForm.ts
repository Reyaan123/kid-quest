/**
 * Nickname + grade + colour (P2.2): onboarding step 1 and the "Add a child" sheet.
 * Colour swatches are monograms showing the typed initial, as a radio group.
 */
import { esc } from '../../../shared/dom'
import { TriangleAlert, icon } from '../../../shared/icons'
import { bindRadioGroup, initial, segmented, textField } from '../../../shared/ui'
import type { Scope } from '../../app/scope'
import type { AvatarColor, GradeBand } from '../../lib/model'
import { BAND_NAMES, GRADES, bandForGrade, type Grade } from '../../lib/rules'

const COLORS: readonly { value: AvatarColor; label: string }[] = [
  { value: 'blue', label: 'Blue' },
  { value: 'teal', label: 'Teal' },
  { value: 'green', label: 'Green' },
  { value: 'gold', label: 'Gold' },
  { value: 'purple', label: 'Purple' },
  { value: 'red', label: 'Red' },
]

const GRADE_NAMES: Record<Grade, string> = { K: 'Kindergarten', 1: 'Grade 1', 2: 'Grade 2', 3: 'Grade 3', 4: 'Grade 4', 5: 'Grade 5' }

export interface ChildFormValue {
  readonly nickname: string
  readonly grade: Grade
  readonly avatar: AvatarColor
}

const levelLine = (band: GradeBand) => `Questions and videos for grades ${BAND_NAMES[band]}. You can change this later.`

/** Band -> the grade shown preselected when editing (lowest grade of the band). */
export const gradeForBand = (band: GradeBand): Grade => (band === 1 ? 'K' : band === 2 ? '2' : '4')

function swatches(avatar: AvatarColor, name: string, prefix: string): string {
  const letter = name.trim() ? esc(initial(name)) : ''
  const items = COLORS.map((c) => {
    const on = c.value === avatar
    return `<button type="button" role="radio" class="pp-swatch monogram monogram--44 monogram--${c.value}" aria-checked="${on}" aria-label="${c.label}" tabindex="${on ? 0 : -1}" data-value="${c.value}"><span aria-hidden="true">${letter}</span></button>`
  }).join('')
  return `<div class="pp-field"><span class="field__label" id="${prefix}-colour-label">Color</span><div class="pp-swatches" role="radiogroup" aria-labelledby="${prefix}-colour-label">${items}</div></div>`
}

export function childFormMarkup(v: ChildFormValue, prefix: string): string {
  const band = bandForGrade(v.grade)
  return (
    `<div class="stack pp-childform">` +
    textField({ id: `${prefix}-name`, label: 'First name or nickname', name: 'nickname', value: v.nickname, maxlength: 20, autocomplete: 'off', attrs: { 'data-nickname': '', autocapitalize: 'words', spellcheck: 'false' } }) +
    `<div class="pp-field"><span class="field__label" id="${prefix}-grade-label">Grade</span>` +
    segmented({ labelledBy: `${prefix}-grade-label`, value: v.grade, className: 'pp-grades', options: GRADES.map((g) => ({ value: g, label: g, ariaLabel: GRADE_NAMES[g] })) }) +
    `<p class="field__help" data-level>${esc(levelLine(band))}</p></div>` +
    swatches(v.avatar, v.nickname, prefix) +
    `</div>`
  )
}

/** Wire the form; `get()` reads the current value at any time. */
export function bindChildForm(root: HTMLElement, scope: Scope, start: ChildFormValue): { get: () => ChildFormValue; showError: (msg: string) => void } {
  let value = start
  const input = root.querySelector<HTMLInputElement>('[data-nickname]')
  const grades = root.querySelector<HTMLElement>('.pp-grades')
  const colours = root.querySelector<HTMLElement>('.pp-swatches')
  if (input)
    scope.listen(input, 'input', () => {
      value = { ...value, nickname: input.value }
      const letter = input.value.trim() ? initial(input.value) : ''
      root.querySelectorAll('.pp-swatch span').forEach((s) => (s.textContent = letter))
      if (input.value.trim()) clear()
    })
  if (grades)
    scope.add(
      bindRadioGroup(grades, (g) => {
        value = { ...value, grade: g as Grade }
        const help = root.querySelector('[data-level]')
        if (help) help.textContent = levelLine(bandForGrade(value.grade))
      }),
    )
  if (colours) scope.add(bindRadioGroup(colours, (c) => (value = { ...value, avatar: c as AvatarColor })))
  const clear = () => {
    root.querySelector('.pp-childform .field__error')?.remove()
    input?.removeAttribute('aria-invalid')
  }
  const showError = (msg: string) => {
    clear()
    if (!input) return
    input.setAttribute('aria-invalid', 'true')
    input.setAttribute('aria-describedby', `${input.id}-error`)
    input.insertAdjacentHTML('afterend', `<p class="field__error" id="${esc(input.id)}-error">${icon(TriangleAlert, { size: 16 })}<span>${esc(msg)}</span></p>`)
    input.focus()
  }
  return { get: () => value, showError }
}

/** 1-20 characters after trimming; returns an error sentence or null. */
export function nicknameError(name: string): string | null {
  const n = name.trim()
  if (!n) return 'Type a first name or nickname.'
  if ([...n].length > 20) return 'Keep it to 20 letters or fewer.'
  if (/[<>]/.test(n)) return 'Use letters, numbers and spaces only.'
  return null
}
