/** Word list (P10, DESIGN 14.12): this week's spelling words from school, up to 30. */
import { esc } from '../../shared/dom'
import { ListChecks, TriangleAlert, icon } from '../../shared/icons'
import { bindTextareaCounter, button, chip, emptyState, setBusy, showToast, textareaField } from '../../shared/ui'
import * as api from '../data/api'
import { MAX_WORDS, invalidLine, parseWords, sameWords } from '../lib/words'
import type { ChildMount } from './child'
import { backLink, header } from './common'

const MAX_CHARS = 1500

export const mountChildWords: ChildMount = (host, session, child, scope) => {
  let saved = [...child.wordList]
  let text = saved.join('\n')

  host.innerHTML =
    backLink(child.nickname, `#child/${child.id}`) +
    header('Word list') +
    `<p class="ink-2 pp-lead">Paste this week’s spelling words from school. Up to ${MAX_WORDS}. When there’s a list, most Words questions use it.</p>` +
    `<div data-empty></div>` +
    textareaField({ id: 'words-input', label: 'Words', name: 'words', value: text, maxlength: MAX_CHARS, rows: 6, help: 'One word per line, or separate them with commas.', attrs: { autocapitalize: 'off', spellcheck: 'false', autocomplete: 'off' } }) +
    `<div class="pp-words" data-parsed aria-live="polite"></div>` +
    `<p class="pp-words__status" data-status role="status"></p>` +
    `<div class="btn-row pp-words__actions">` +
    button({ label: 'Save list', variant: 'primary', attrs: { 'data-save': '' } }) +
    button({ label: 'Clear list', variant: 'danger-quiet', attrs: { 'data-clear': '' } }) +
    `</div>`

  const area = host.querySelector<HTMLTextAreaElement>('#words-input') as HTMLTextAreaElement
  const field = area.closest<HTMLElement>('.field')
  if (field) scope.add(bindTextareaCounter(field))

  const draw = () => {
    const parsed = parseWords(text)
    const chips = parsed.words.map((w) => chip(w)).join('')
    const count = `<p class="t-small ink-2 tnum">${parsed.words.length} of ${MAX_WORDS}</p>`
    const invalid = parsed.invalid.length ? `<p class="pp-words__invalid">${icon(TriangleAlert, { size: 16 })}<span>${esc(invalidLine(parsed.invalid))}</span></p>` : ''
    const overflow = parsed.overflow ? `<p class="pp-words__invalid">${icon(TriangleAlert, { size: 16 })}<span>${parsed.overflow} more ${parsed.overflow === 1 ? 'word goes' : 'words go'} past the ${MAX_WORDS}-word limit and won’t be saved.</span></p>` : ''
    const parsedHost = host.querySelector<HTMLElement>('[data-parsed]')
    if (parsedHost) parsedHost.innerHTML = (parsed.words.length ? `${count}<div class="pp-chips">${chips}</div>` : '') + invalid + overflow
    const empty = host.querySelector<HTMLElement>('[data-empty]')
    if (empty) empty.innerHTML = saved.length === 0 && !text.trim() ? emptyState({ icon: ListChecks, title: 'No word list yet.', line: 'Add this week’s spelling words from school.' }) : ''
    const unchanged = sameWords(parsed.words, saved)
    const saveBtn = host.querySelector<HTMLElement>('[data-save]')
    saveBtn?.toggleAttribute('aria-disabled', unchanged || !session.store.online)
    if (saveBtn && (unchanged || !session.store.online)) saveBtn.setAttribute('aria-disabled', 'true')
    host.querySelector<HTMLElement>('[data-clear]')?.toggleAttribute('hidden', saved.length === 0)
    const status = host.querySelector<HTMLElement>('[data-status]')
    if (status && !session.store.online) status.textContent = 'You’re offline. Connect to save the list.'
  }

  const persist = async (words: string[], btn: HTMLElement, done: string) => {
    setBusy(btn, true)
    const r = await api.updateChild(child.id, { word_list: words })
    if (scope.dead) return
    setBusy(btn, false)
    const status = host.querySelector<HTMLElement>('[data-status]')
    if (!r.ok) {
      if (status) status.textContent = 'Couldn’t save. Your words are still here. Try again.'
      return
    }
    saved = words
    if (status) status.textContent = ''
    showToast(done)
    draw()
  }

  scope.listen(area, 'input', () => {
    text = area.value
    draw()
  })
  scope.listen(host, 'click', (e) => {
    const t = e.target as HTMLElement
    const save = t.closest<HTMLElement>('[data-save]')
    if (save && save.getAttribute('aria-disabled') !== 'true') {
      const words = [...parseWords(text).words]
      void persist(words, save, `Saved ${words.length} ${words.length === 1 ? 'word' : 'words'} for ${child.nickname}.`)
    }
    const clear = t.closest<HTMLElement>('[data-clear]')
    if (clear) {
      text = ''
      area.value = ''
      void persist([], clear, `Cleared ${child.nickname}’s word list.`)
    }
  })
  draw()
  return { isDirty: () => !sameWords(parseWords(text).words, saved) }
}
