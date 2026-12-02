/** Sheets on the child page: remove with typed nickname (P9.2) and join a class by code (T1.6). */
import { esc } from '../../../shared/dom'
import { bindCodeInput, button, codeField, openSheet, setBusy, showToast, textField } from '../../../shared/ui'
import * as api from '../../data/api'
import type { ChildRecord } from '../../lib/model'

function sheetError(body: HTMLElement, text: string): void {
  const el = body.querySelector<HTMLElement>('.pp-sheet-error')
  if (!el) return
  el.textContent = text
  el.hidden = false
}

/** Resolves true once the child is deleted. */
export function removeChildSheet(child: ChildRecord): Promise<boolean> {
  return new Promise((resolve) => {
    let removed = false
    const sheet = openSheet({
      title: `Remove ${child.nickname}?`,
      body:
        `<p class="sheet__line">This deletes ${esc(child.nickname)}’s profile, history and minutes, and unlinks their devices. It can’t be undone.</p>` +
        textField({ label: `Type ${child.nickname} to confirm`, name: 'confirm', autocomplete: 'off', attrs: { autocapitalize: 'off', spellcheck: 'false' } }) +
        `<p class="pp-sheet-error" role="alert" hidden></p>` +
        `<div class="btn-stack btn-stack--row sheet__actions">` +
        button({ label: `Remove ${child.nickname}`, variant: 'danger', size: 'L', block: 'phone', disabled: true, attrs: { 'data-confirm': '' } }) +
        button({ label: 'Keep', variant: 'secondary', size: 'L', block: 'phone', attrs: { 'data-sheet-close': '' } }) +
        `</div>`,
      onClose: () => resolve(removed),
    })
    const input = sheet.body.querySelector<HTMLInputElement>('input[name="confirm"]')
    const confirm = sheet.body.querySelector<HTMLElement>('[data-confirm]')
    const matches = () => (input?.value.trim().toLowerCase() ?? '') === child.nickname.trim().toLowerCase()
    input?.addEventListener('input', () => {
      if (matches()) confirm?.removeAttribute('aria-disabled')
      else confirm?.setAttribute('aria-disabled', 'true')
    })
    confirm?.addEventListener('click', async () => {
      if (!matches() || !confirm) return
      setBusy(confirm, true)
      const r = await api.deleteChild(child.id)
      setBusy(confirm, false)
      if (!r.ok) {
        sheetError(sheet.body, r.error)
        return
      }
      removed = true
      showToast(`Removed ${child.nickname}.`)
      await sheet.close()
    })
  })
}

/** Resolves true when the child joined a class. */
export function joinClassSheet(child: ChildRecord): Promise<boolean> {
  return new Promise((resolve) => {
    let joined = false
    const sheet = openSheet({
      title: `Join a class for ${child.nickname}`,
      body:
        `<p class="sheet__line">Ask the teacher for the 8-character class code. Lessons they add show up on ${esc(child.nickname)}’s device.</p>` +
        codeField({ label: 'Class code', name: 'class-code' }) +
        `<p class="pp-sheet-error" role="alert" hidden></p>` +
        `<div class="sheet__actions">${button({ label: 'Join class', variant: 'primary', size: 'L', block: true, attrs: { 'data-join-go': '' } })}</div>`,
      onClose: () => resolve(joined),
    })
    const input = sheet.body.querySelector<HTMLInputElement>('input[name="class-code"]')
    const go = sheet.body.querySelector<HTMLElement>('[data-join-go]')
    const submit = async () => {
      const code = (input?.value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
      if (code.length !== 8) {
        sheetError(sheet.body, 'Class codes have 8 letters and numbers. Check it with the teacher.')
        return
      }
      if (go) setBusy(go, true)
      const r = await api.joinClass(code, child.id)
      if (go) setBusy(go, false)
      if (!r.ok) {
        sheetError(sheet.body, r.error)
        return
      }
      joined = true
      showToast(`${child.nickname} joined ${r.data.name}.`)
      await sheet.close()
    }
    if (input) bindCodeInput(input, 8, () => void submit())
    go?.addEventListener('click', () => void submit())
  })
}
