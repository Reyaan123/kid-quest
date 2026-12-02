import type { ChildRow } from '../shared/backend'
import { find, toast } from '../shared/dom'
import { sanitizeSettings } from '../logic/store'
import { updateChild } from './api'
import { failed, field, num, onSubmit } from './ui'

function rulesMarkup(child: ChildRow): string {
  const s = sanitizeSettings(child.settings)
  const level = (n: number, label: string) => `<option value="${n}"${s.difficulty === n ? ' selected' : ''}>${label}</option>`
  return `<div><h2>Rules</h2><p class="muted small">How much play time a finished quest earns for this student.</p></div>
    <form class="stack" id="rules" novalidate>
      <div class="form-grid">
        ${field('Minutes earned per quest', `<input name="minutesPerQuest" type="number" min="1" max="60" value="${s.minutesPerQuest}">`, '1 to 60')}
        ${field('Daily limit (minutes)', `<input name="dailyMaxMinutes" type="number" min="5" max="300" value="${s.dailyMaxMinutes}">`, '5 to 300')}
        ${field('Questions per quest', `<input name="questionsPerQuest" type="number" min="3" max="10" value="${s.questionsPerQuest}">`, '3 to 10')}
        ${field('Correct answers to pass', `<input name="passMark" type="number" min="1" max="10" value="${s.passMark}">`, 'Cannot be more than the questions')}
        ${field('Difficulty', `<select name="difficulty">${level(1, 'Grades K–1')}${level(2, 'Grades 2–3')}${level(3, 'Grades 4–5')}</select>`)}
      </div>
      <div><button class="btn btn--green" type="submit">Save rules</button></div>
    </form>`
}

export function mountRules(el: HTMLElement, child: ChildRow): void {
  el.innerHTML = rulesMarkup(child)
  const form = find<HTMLFormElement>(el, '#rules')
  onSubmit(form, async (data) => {
    const next = sanitizeSettings({
      minutesPerQuest: num(data, 'minutesPerQuest'),
      dailyMaxMinutes: num(data, 'dailyMaxMinutes'),
      questionsPerQuest: num(data, 'questionsPerQuest'),
      passMark: num(data, 'passMark'),
      difficulty: num(data, 'difficulty'),
    })
    const r = await updateChild(child.id, { settings: next })
    if (failed(r)) return
    mountRules(el, r.data)
    toast('Rules saved.', 'good')
  })
}
