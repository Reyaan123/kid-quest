/**
 * Word list (P10, DESIGN 14.12, v2): this week's spelling words from school, up to 30. Pasting a
 * school handout works (numbering and headings are skipped). Clearing the list can be undone.
 */
import { esc } from '../../shared/dom'
import { Info, icon } from '../../shared/icons'
import { bindTextareaCounter, button, chip, sectionFooter, sectionLabel, setBusy, showToast, textareaField } from '../../shared/ui'
import * as api from '../data/api'
import { MAX_WORDS, differsFromTyped, invalidLine, multiLine, parseWords, sameWords, wordRulesFor } from '../lib/words'
import type { ChildMount } from './child'
import { backLink, header } from './common'

const MAX_CHARS = 1500

export const mountChildWords: ChildMount = (host, session, child, scope) => {
  const rules = wordRulesFor(session.store.child(child.id)?.features ?? [])
  const parse = (t: string) => parseWords(t, rules)
  let saved = [...child.wordList]
  let text = saved.join('\n')

  host.innerHTML =
    backLink(child.nickname, `#child/${child.id}`) +
    header('Word list', `<span class="tnum" data-count></span>`) +
    `<section class="pp-group">${sectionLabel('This week’s words')}` +
    textareaField({ id: 'words-input', label: 'Words', name: 'words', value: text, maxlength: MAX_CHARS, rows: 7, placeholder: 'because\nfriend\nWednesday', attrs: { autocapitalize: 'off', spellcheck: 'false', autocomplete: 'off' } }) +
    sectionFooter(
      `Paste the list from school, one ${rules.multi ? 'word or two-word item (like ice cream)' : 'word'} per line or separated by commas. Up to ${MAX_WORDS}. Most Words questions for ${child.nickname} then use them.`,
    ) +
    `</section>` +
    `<div class="pp-words" data-parsed aria-live="polite"></div>` +
    `<p class="pp-words__status" data-status role="status"></p>` +
    `<div class="btn-row pp-words__actions">` +
    button({ label: 'Save list', variant: 'primary', attrs: { 'data-save': '' } }) +
    button({ label: 'Clear list', variant: 'danger-quiet', attrs: { 'data-clear': '' } }) +
    `</div>`

  const area = host.querySelector<HTMLTextAreaElement>('#words-input') as HTMLTextAreaElement
  const field = area.closest<HTMLElement>('.field')
  if (field) {
    scope.add(bindTextareaCounter(field))
    field.querySelector('.field__label')?.classList.add('visually-hidden')
  }

  const draw = () => {
    const parsed = parse(text)
    const count = host.querySelector('[data-count]')
    if (count) count.textContent = `${parsed.words.length} of ${MAX_WORDS}`
    const notes: string[] = []
    // Show the cleaned list only when it differs from what was typed (critique visual 57).
    if (parsed.words.length && differsFromTyped(text, parsed)) notes.push(`<p class="pp-words__count">Will be saved as</p><div class="pp-chips">${parsed.words.map((w) => chip(w)).join('')}</div>`)
    const note = (t: string) => `<p class="pp-words__skipped">${icon(Info, { size: 16 })}<span>${esc(t)}</span></p>`
    if (parsed.skipped) notes.push(note('Numbering and headings were left out.'))
    if (parsed.sentences.length) notes.push(note(`Notes like “${parsed.sentences[0]?.slice(0, 40) ?? ''}” were left out. Each line should be one word or two.`))
    if (parsed.multi.length) notes.push(note(multiLine(parsed.multi)))
    if (parsed.invalid.length) notes.push(note(invalidLine(parsed.invalid, rules)))
    if (parsed.overflow) notes.push(note(`${parsed.overflow} more ${parsed.overflow === 1 ? 'word goes' : 'words go'} past the ${MAX_WORDS}-word limit and won’t be saved.`))
    if (!rules.caps && /[A-Z]/.test(text) && parsed.words.length) notes.push(note('Words are saved in lowercase for now. Capitals don’t count against your child.'))
    const parsedHost = host.querySelector<HTMLElement>('[data-parsed]')
    if (parsedHost) parsedHost.innerHTML = notes.join('')
    const unchanged = sameWords(parsed.words, saved)
    const saveBtn = host.querySelector<HTMLElement>('[data-save]')
    if (saveBtn) {
      if (unchanged || !session.store.online) saveBtn.setAttribute('aria-disabled', 'true')
      else saveBtn.removeAttribute('aria-disabled')
    }
    host.querySelector<HTMLElement>('[data-clear]')?.toggleAttribute('hidden', saved.length === 0)
    const status = host.querySelector<HTMLElement>('[data-status]')
    if (status && !session.store.online) status.textContent = 'You’re offline. Connect to save the list.'
  }

  const persist = async (words: string[], btn: HTMLElement | null): Promise<boolean> => {
    if (btn) setBusy(btn, true)
    const r = await api.updateChild(child.id, { word_list: words })
    if (scope.dead) return r.ok
    if (btn) setBusy(btn, false)
    const status = host.querySelector<HTMLElement>('[data-status]')
    if (!r.ok) {
      if (status) status.textContent = 'Couldn’t save. Your words are still here. Try again.'
      return false
    }
    saved = words
    if (status) status.textContent = ''
    draw()
    return true
  }

  scope.listen(area, 'input', () => {
    text = area.value
    draw()
  })
  scope.listen(host, 'click', async (e) => {
    const t = e.target as HTMLElement
    const save = t.closest<HTMLElement>('[data-save]')
    if (save && save.getAttribute('aria-disabled') !== 'true' && save.getAttribute('aria-busy') !== 'true') {
      const words = [...parse(text).words]
      if (await persist(words, save)) {
        text = words.join('\n')
        area.value = text
        draw()
        showToast(`Saved ${words.length} ${words.length === 1 ? 'word' : 'words'} for ${child.nickname}.`)
      }
    }
    const clear = t.closest<HTMLElement>('[data-clear]')
    if (clear && clear.getAttribute('aria-busy') !== 'true') {
      const before = [...saved]
      const typed = text
      text = ''
      area.value = ''
      if (!(await persist([], clear))) {
        text = typed
        area.value = typed
        draw()
        return
      }
      // Critique M3: clearing is one tap, so it gets an Undo.
      showToast(`Cleared ${child.nickname}’s word list.`, {
        action: {
          label: 'Undo',
          onClick: () =>
            void persist(before, null).then((ok) => {
              if (!ok || scope.dead) return
              text = before.join('\n')
              area.value = text
              draw()
              showToast(`Put back ${before.length} ${before.length === 1 ? 'word' : 'words'}.`)
            }),
        },
      })
    }
  })
  draw()
  return { isDirty: () => !sameWords(parse(text).words, saved) }
}
