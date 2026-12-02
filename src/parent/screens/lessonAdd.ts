/**
 * Add a lesson (T1.4, DESIGN 14.14): title, reading text, make questions with the free generator,
 * review and fix them, then publish to the class in one step. Add-only: no editing afterwards.
 */
import { esc } from '../../shared/dom'
import { Plus, Trash2 } from '../../shared/icons'
import { bindRadioGroup, bindTextareaCounter, button, iconButton, segmented, setBusy, showToast, textField, textareaField } from '../../shared/ui'
import { LIMITS, generateLessonQuestions } from '../../logic/lessons'
import type { Scope } from '../app/scope'
import type { ScreenHandle, Session } from '../app/session'
import * as teach from '../data/teach'
import type { ClassRow } from '../lib/model'
import {
  MAX_CHOICES,
  addChoice,
  emptyDraft,
  removeChoice,
  removeQuestion,
  replaceQuestions,
  setChoice,
  setCorrect,
  setPrompt,
  setText,
  setTitle,
  toPayload,
  validateDraft,
  type Draft,
} from '../draft'
import { backLink, header } from './common'

const COUNTS = ['3', '5', '8', '10']

function questionBlock(q: Draft['questions'][number], qi: number): string {
  const choices = q.choices
    .map(
      (c, ci) =>
        `<div class="pp-choice"><input type="radio" class="radio" name="correct-${qi}" id="q${qi}-c${ci}" aria-label="Mark as correct answer" data-correct="${qi}:${ci}"${ci === q.correct ? ' checked' : ''}>` +
        `<label class="visually-hidden" for="q${qi}-t${ci}">Choice ${ci + 1}</label>` +
        `<input class="input" id="q${qi}-t${ci}" value="${esc(c)}" maxlength="${LIMITS.choice}" data-choice="${qi}:${ci}" autocomplete="off">` +
        (q.choices.length > 2 ? iconButton({ icon: Trash2, label: `Remove choice ${ci + 1}`, attrs: { 'data-drop-choice': `${qi}:${ci}` } }) : '') +
        `</div>`,
    )
    .join('')
  return (
    `<li class="pp-qblock"><div class="pp-qblock__head"><h3 class="t-h3">Question ${qi + 1}</h3>${iconButton({ icon: Trash2, label: `Delete question ${qi + 1}`, attrs: { 'data-drop-q': String(qi) } })}</div>` +
    `<div class="field"><label class="field__label" for="q${qi}-p">Question</label><textarea class="input input--textarea pp-qprompt" id="q${qi}-p" rows="2" maxlength="${LIMITS.prompt}" data-prompt="${qi}">${esc(q.prompt)}</textarea></div>` +
    `<fieldset class="pp-fieldset"><legend class="field__label">Choices · pick the correct one</legend>${choices}</fieldset>` +
    (q.choices.length < MAX_CHOICES ? button({ label: 'Add choice', variant: 'quiet', size: 'S', icon: Plus, flush: true, attrs: { 'data-add-choice': String(qi) } }) : '') +
    `</li>`
  )
}

export function mountAddLesson(host: HTMLElement, session: Session, cls: ClassRow, scope: Scope): Required<ScreenHandle> {
  let draft: Draft = emptyDraft()
  let count = 5
  let made: number | null = null
  let published = false

  host.innerHTML =
    backLink(cls.name, `#classes/${cls.id}`) +
    header('Add a lesson') +
    `<div class="stack pp-lesson">` +
    textField({ id: 'lesson-title', label: 'Title', name: 'title', maxlength: LIMITS.title, autocomplete: 'off', placeholder: 'Plants and light' }) +
    textareaField({ id: 'lesson-text', label: 'Reading text', name: 'text', maxlength: LIMITS.text, rows: 8, help: 'Paste the reading. Full sentences make better questions.' }) +
    `<div class="pp-field"><span class="field__label" id="count-label">Questions</span>${segmented({ labelledBy: 'count-label', value: '5', options: COUNTS.map((c) => ({ value: c, label: c })), className: 'pp-count' })}</div>` +
    button({ label: 'Make questions', attrs: { 'data-make': '' } }) +
    `<p class="t-small ink-2" data-made role="status"></p>` +
    `<ol class="pp-qblocks" data-questions role="list"></ol></div>` +
    `<div class="sticky-bar pp-savebar pp-publishbar"><span class="sticky-bar__text" id="publish-why" data-why></span>${button({ label: `Publish to ${cls.name}`, variant: 'primary', attrs: { 'data-publish': '' } })}</div>`

  const textField_ = host.querySelector<HTMLElement>('#lesson-text')?.closest<HTMLElement>('.field')
  if (textField_) scope.add(bindTextareaCounter(textField_))
  const countGroup = host.querySelector<HTMLElement>('.pp-count')
  if (countGroup) scope.add(bindRadioGroup(countGroup, (v) => (count = Number(v))))

  const drawQuestions = (focusSel?: string) => {
    const list = host.querySelector<HTMLElement>('[data-questions]')
    if (list) list.innerHTML = draft.questions.map(questionBlock).join('')
    if (focusSel) host.querySelector<HTMLElement>(focusSel)?.focus()
    drawBar()
  }

  const drawBar = () => {
    const v = validateDraft(draft, true)
    const why = host.querySelector<HTMLElement>('[data-why]')
    const btn = host.querySelector<HTMLElement>('[data-publish]')
    if (why) why.textContent = v.errors[0] ?? `${draft.questions.length} ${draft.questions.length === 1 ? 'question' : 'questions'} ready`
    if (btn) {
      if (v.errors.length) {
        btn.setAttribute('aria-disabled', 'true')
        btn.setAttribute('aria-describedby', 'publish-why')
      } else {
        btn.removeAttribute('aria-disabled')
        btn.removeAttribute('aria-describedby')
      }
    }
  }

  const make = () => {
    const text = draft.text.trim()
    const madeLine = host.querySelector<HTMLElement>('[data-made]')
    if (text.split(/\s+/).length < 12) {
      if (madeLine) madeLine.textContent = 'Paste a longer reading first. A few full sentences is enough.'
      return
    }
    const questions = generateLessonQuestions(text, count, Math.random)
    draft = replaceQuestions(draft, questions)
    made = questions.length
    if (madeLine)
      madeLine.textContent =
        made === 0
          ? 'Couldn’t make questions from this text. Longer text with full sentences works better.'
          : made < count
            ? `Made ${made} questions from this text. Longer text with full sentences gives more.`
            : `Made ${made} questions. Check each one before publishing.`
    drawQuestions(made ? '#q0-p' : undefined)
  }

  const publish = async (btn: HTMLElement) => {
    const v = validateDraft(draft, true)
    if (v.errors.length) return
    setBusy(btn, true)
    const payload = toPayload(draft, v.questions, 'published')
    const r = await teach.publishLesson(session.userId, cls.id, payload)
    if (scope.dead) return
    setBusy(btn, false)
    if (!r.ok) {
      const why = host.querySelector<HTMLElement>('[data-why]')
      if (why) why.textContent = 'Couldn’t publish. Your lesson is still here. Try again.'
      return
    }
    published = true
    showToast(`Published to ${cls.name}. Children see it next time their device syncs.`)
    session.go(`#classes/${cls.id}`)
  }

  const pair = (v: string | undefined): [number, number] => {
    const [a = 0, b = 0] = (v ?? '').split(':').map(Number)
    return [a, b]
  }

  scope.listen(host, 'input', (e) => {
    const t = e.target as HTMLInputElement
    if (t.id === 'lesson-title') draft = setTitle(draft, t.value)
    else if (t.id === 'lesson-text') draft = setText(draft, t.value)
    else if (t.dataset.prompt !== undefined) draft = setPrompt(draft, Number(t.dataset.prompt), t.value)
    else if (t.dataset.choice !== undefined) draft = setChoice(draft, ...pair(t.dataset.choice), t.value)
    drawBar()
  })
  scope.listen(host, 'change', (e) => {
    const t = e.target as HTMLInputElement
    if (t.dataset.correct !== undefined) {
      draft = setCorrect(draft, ...pair(t.dataset.correct))
      drawBar()
    }
  })
  scope.listen(host, 'click', (e) => {
    const t = e.target as HTMLElement
    if (t.closest('[data-make]')) make()
    const add = t.closest<HTMLElement>('[data-add-choice]')
    if (add) {
      const qi = Number(add.dataset.addChoice)
      draft = addChoice(draft, qi)
      drawQuestions(`#q${qi}-t${(draft.questions[qi]?.choices.length ?? 1) - 1}`)
    }
    const dropC = t.closest<HTMLElement>('[data-drop-choice]')
    if (dropC) {
      const [qi, ci] = pair(dropC.dataset.dropChoice)
      draft = removeChoice(draft, qi, ci)
      drawQuestions(`#q${qi}-t0`)
    }
    const dropQ = t.closest<HTMLElement>('[data-drop-q]')
    if (dropQ) {
      draft = removeQuestion(draft, Number(dropQ.dataset.dropQ))
      drawQuestions(draft.questions.length ? '#q0-p' : '[data-make]')
    }
    const pub = t.closest<HTMLElement>('[data-publish]')
    if (pub && pub.getAttribute('aria-disabled') !== 'true') void publish(pub)
  })
  drawBar()
  return { isDirty: () => !published && (draft.title.trim() !== '' || draft.text.trim() !== '' || draft.questions.length > 0) }
}
