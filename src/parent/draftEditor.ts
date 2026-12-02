/** The lesson draft form: title, reading text and an editable list of questions. */
import { icon } from '../shared/art'
import { esc } from '../shared/dom'
import { LIMITS } from '../logic/lessons'
import {
  MAX_CHOICES, MIN_CHOICES, addChoice, addQuestion, removeChoice, removeQuestion, setChoice, setCorrect, setPrompt,
  setText, setTitle, type Draft, type DraftQuestion,
} from './draft'
import { field, onAction } from './ui'

export interface DraftEditor {
  get(): Draft
  set(next: Draft): void
}

function choiceRow(q: DraftQuestion, qi: number, ci: number): string {
  const remove = q.choices.length > MIN_CHOICES
    ? `<button class="icon-btn" type="button" data-action="c-del" data-q="${qi}" data-c="${ci}" aria-label="Remove answer ${ci + 1}">${icon('close', 16)}</button>`
    : ''
  return `<div class="choice-row"><input type="radio" name="ans-${qi}" data-q="${qi}" data-c="${ci}" ${ci === q.correct ? 'checked' : ''} aria-label="Answer ${ci + 1} is correct">
    <input type="text" data-f="choice" data-q="${qi}" data-c="${ci}" maxlength="${LIMITS.choice}" value="${esc(q.choices[ci] ?? '')}" placeholder="Answer ${ci + 1}" aria-label="Answer ${ci + 1}">${remove}</div>`
}

function questionCard(q: DraftQuestion, qi: number): string {
  const add = q.choices.length < MAX_CHOICES
    ? `<div><button class="btn btn--soft btn--sm" type="button" data-action="c-add" data-q="${qi}">Add an answer</button></div>`
    : ''
  return `<div class="card card--flat q-card"><div class="spread"><h3>Question ${qi + 1}</h3>
      <button class="icon-btn" type="button" data-action="q-del" data-q="${qi}" aria-label="Delete question ${qi + 1}">${icon('trash', 18)}</button></div>
    ${field('Sentence with a blank', `<textarea data-f="prompt" data-q="${qi}" rows="2" maxlength="${LIMITS.prompt}" style="min-height:72px">${esc(q.prompt)}</textarea>`, 'Write ____ where the missing word goes.')}
    <div class="field">Answers <small>Select the round button next to the correct one.</small></div>
    ${q.choices.map((_, ci) => choiceRow(q, qi, ci)).join('')}${add}</div>`
}

export function draftMarkup(d: Draft): string {
  return `${field('Title', `<input data-f="title" maxlength="${LIMITS.title}" value="${esc(d.title)}" placeholder="Parts of a plant">`)}
    ${field('Reading text', `<textarea data-f="text" maxlength="${LIMITS.text}" placeholder="What students read before the quiz...">${esc(d.text)}</textarea>`, `Up to ${LIMITS.text.toLocaleString()} characters.`)}
    <div class="spread"><h2>Questions (${d.questions.length})</h2>
      <button class="btn btn--soft btn--sm" type="button" data-action="q-add">${icon('plus', 16)} Add question</button></div>
    ${d.questions.length ? d.questions.map(questionCard).join('') : '<p class="muted">No questions yet. Add one, or make them from the reading text.</p>'}`
}

const idx = (el: HTMLElement, key: 'q' | 'c'): number => Number(el.dataset[key])

export function mountDraftEditor(host: HTMLElement, initial: Draft): DraftEditor {
  let draft = initial
  const render = () => void (host.innerHTML = draftMarkup(draft))
  render()

  host.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement | HTMLTextAreaElement
    const field = el.dataset.f
    if (field === 'title') draft = setTitle(draft, el.value)
    else if (field === 'text') draft = setText(draft, el.value)
    else if (field === 'prompt') draft = setPrompt(draft, idx(el, 'q'), el.value)
    else if (field === 'choice') draft = setChoice(draft, idx(el, 'q'), idx(el, 'c'), el.value)
  })
  host.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement
    if (el.type === 'radio') draft = setCorrect(draft, idx(el, 'q'), idx(el, 'c'))
  })
  const change = (next: () => Draft) => () => {
    draft = next()
    render()
  }
  onAction(host, {
    'q-add': change(() => addQuestion(draft)),
    'q-del': (el) => change(() => removeQuestion(draft, idx(el, 'q')))(),
    'c-add': (el) => change(() => addChoice(draft, idx(el, 'q')))(),
    'c-del': (el) => change(() => removeChoice(draft, idx(el, 'q'), idx(el, 'c')))(),
  })

  return {
    get: () => draft,
    set: (next) => {
      draft = next
      render()
    },
  }
}
