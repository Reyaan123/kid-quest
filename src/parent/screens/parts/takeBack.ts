/**
 * "Take minutes back" (critique M3, H5, API.md 14.3): a consequence or a fix, from Today or the
 * child page. It waits behind Undo for a few seconds before it is sent, so a mis-tap costs nothing.
 * The jar never goes below zero; what practice earned today still counts toward the daily limit.
 */
import { esc } from '../../../shared/dom'
import { bindRadioGroup, button, openSheet, sectionLabel, segmented, showToast } from '../../../shared/ui'
import type { Session } from '../../app/session'
import { undoable } from '../../app/undo'
import * as api from '../../data/api'
import { hasFeature } from '../../lib/access'
import { minutesWord } from '../../lib/format'
import type { ChildToday } from '../../lib/model'
import { jarText } from '../../lib/today'

const AMOUNTS = ['5', '10', '15', '30'] as const
type Reason = 'consequence' | 'mistake'

export function openTakeBack(session: Session, child: ChildToday): void {
  const inJar = Math.floor(child.balanceSeconds / 60)
  let amount = inJar >= 10 ? 10 : 5
  let reason: Reason = 'consequence'
  const empty = child.balanceSeconds < 60
  const label = () => `Take ${minutesWord(Math.min(amount, Math.max(inJar, 1)))} back`
  const sheet = openSheet({
    title: `Take minutes back from ${child.nickname}`,
    body:
      `<p class="sheet__line">${esc(empty ? `${child.nickname}’s jar is empty, so there’s nothing to take back.` : `${child.nickname} has ${jarText(child.balanceSeconds)} in the jar. The jar never goes below zero.`)}</p>` +
      `<section class="pp-group">${sectionLabel('How many minutes', 'take-amount')}<div class="pp-sheet-ctl">${segmented({ labelledBy: 'take-amount', value: String(amount), options: AMOUNTS.map((a) => ({ value: a, label: `${a} min` })), className: 'pp-take-amount' })}</div></section>` +
      `<section class="section pp-group">${sectionLabel('Why', 'take-why')}<div class="pp-sheet-ctl">${segmented({ labelledBy: 'take-why', value: reason, options: [{ value: 'consequence', label: 'Consequence' }, { value: 'mistake', label: 'Fixing a mistake' }], className: 'pp-take-why' })}</div>` +
      `<p class="section-footer">${esc(tellLine(child))}</p></section>` +
      `<p class="pp-sheet-error" role="alert" hidden></p>` +
      `<div class="sheet__actions">${button({ label: label(), variant: 'primary', size: 'L', block: true, disabled: empty, attrs: { 'data-take-go': '' } })}</div>`,
  })
  const go = sheet.body.querySelector<HTMLElement>('[data-take-go]')
  const relabel = () => {
    const text = go?.querySelector('.btn__label')
    if (text) text.textContent = label()
  }
  const amountGroup = sheet.body.querySelector<HTMLElement>('.pp-take-amount')
  const whyGroup = sheet.body.querySelector<HTMLElement>('.pp-take-why')
  const offs = [
    amountGroup ? bindRadioGroup(amountGroup, (v) => ((amount = Number(v)), relabel())) : () => undefined,
    whyGroup ? bindRadioGroup(whyGroup, (v) => (reason = v === 'mistake' ? 'mistake' : 'consequence')) : () => undefined,
  ]
  let sent = false
  go?.addEventListener('click', async () => {
    if (sent || !go || go.getAttribute('aria-disabled') === 'true' || go.getAttribute('aria-busy') === 'true') return
    if (!session.store.online) {
      const err = sheet.body.querySelector<HTMLElement>('.pp-sheet-error')
      if (err) ((err.textContent = 'You’re offline. Connect to change the jar.'), (err.hidden = false))
      return
    }
    sent = true
    offs.forEach((off) => off())
    await sheet.close()
    const name = child.nickname
    const wanted = Math.min(amount, inJar)
    const why = reason
    undoable({
      message: `Taking ${minutesWord(wanted)} back from ${name}.`,
      undoneMessage: `Kept ${name}’s jar as it was.`,
      undo: () => undefined,
      commit: async () => {
        const r = await api.adjustJar(child.id, wanted, why)
        if (!r.ok) showToast(r.code === 'network' ? `You’re offline, so nothing was taken from ${name}.` : r.error)
        else if (r.data <= 0) showToast(`${name}’s jar is empty now.`)
        void session.store.refresh()
      },
    })
  })
}

/** What the child is told (the kid app shows grown-up jar changes when the server sends them, API.md 15.7). */
function tellLine(child: ChildToday): string {
  if (hasFeature(child, 'jar_events')) return `Shown in Activity. ${child.nickname}’s device says who took the minutes and why.`
  return `Shown in Activity. ${child.nickname}’s device shows the new total.`
}
