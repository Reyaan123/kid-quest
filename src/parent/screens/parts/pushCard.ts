/**
 * Getting requests to the phone (critique B1): the notification switch for Settings, a one-time
 * card for Today after the first request, a step in onboarding, and the "Add to Home Screen" guide
 * that iPhone and iPad need before they can show notifications. Every state is said plainly,
 * including "not available on this device".
 */
import { Bell } from 'lucide'
import { esc } from '../../../shared/dom'
import { Share, SquarePlus, X, icon } from '../../../shared/icons'
import { bindSwitch, button, iconButton, iconSquare, list, listRow, openSheet, sectionFooter, sectionLabel, setBusy, showToast, switchRow } from '../../../shared/ui'
import { isAppleMobile, isInstalled, pushLine, pushState, turnOffPush, turnOnPush, type PushState } from '../../app/push'
import type { Scope } from '../../app/scope'
import type { Session } from '../../app/session'

const CARD_KEY = 'mj.parent.pushCardDone'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* the card shows again next time: harmless */
  }
}

function step(n: number, text: string, glyph?: string): string {
  return `<li class="pp-steps__item"><span class="pp-steps__n" aria-hidden="true">${n}</span><span class="pp-steps__text">${text}${glyph ? ` <span class="pp-steps__glyph">${glyph}</span>` : ''}</span></li>`
}

/** The Add to Home Screen guide: iPhone/iPad Safari steps, or the Chrome/Android ones. */
export function openInstallGuide(): void {
  const apple = isAppleMobile()
  const steps = apple
    ? [
        step(1, 'In Safari, tap the Share button at the bottom of the screen.', icon(Share, { size: 18 })),
        step(2, 'Scroll down and tap <b>Add to Home Screen</b>.', icon(SquarePlus, { size: 18 })),
        step(3, 'Tap <b>Add</b>. Minute Jar appears on your Home Screen.'),
        step(4, 'Open it from the Home Screen and sign in once more.'),
        step(5, 'Go to Family › Settings › Notifications and turn them on.'),
      ]
    : [
        step(1, 'Open your browser’s menu (⋮ or the Share button).'),
        step(2, 'Tap <b>Install app</b> or <b>Add to Home screen</b>.'),
        step(3, 'Open Minute Jar from your Home Screen.'),
        step(4, 'Go to Family › Settings › Notifications and turn them on.'),
      ]
  openSheet({
    title: 'Add Minute Jar to your Home Screen',
    body:
      `<p class="sheet__line">${esc(apple ? 'iPhone and iPad show notifications only for apps on the Home Screen (iOS 16.4 or later). It takes about 30 seconds.' : 'It opens like an app and can show notifications.')}</p>` +
      `<ol class="pp-steps" role="list">${steps.join('')}</ol>`,
  })
}

/** Settings → Notifications: a switch when it can work, an honest line when it can't. */
export function mountPushSettings(holder: HTMLElement, session: Session, scope: Scope): void {
  const draw = async () => {
    const state = await pushState(session.store.today ?? [], session.demo)
    if (scope.dead) return
    holder.innerHTML = settingsMarkup(state)
    const row = holder.querySelector<HTMLElement>('[data-push-row]')
    if (row) {
      scope.add(
        bindSwitch(row, (on) => {
          const sw = row.querySelector<HTMLElement>('[role="switch"]')
          sw?.setAttribute('aria-disabled', 'true')
          void (on ? turnOnPush() : turnOffPush()).then((r) => {
            if (!r.ok) showToast(r.message)
            else showToast(on ? 'Notifications are on for this phone.' : 'Notifications are off for this phone.')
            void draw()
          })
        }),
      )
    }
  }
  scope.listen(holder, 'click', (e) => {
    if ((e.target as HTMLElement).closest('[data-install-guide]')) openInstallGuide()
  })
  void draw()
}

function settingsMarkup(state: PushState): string {
  const rows: string[] = []
  if (state === 'on' || state === 'off') {
    rows.push(`<div class="list-row" data-push-row>${switchRow({ id: 'push-on', label: 'Requests for more time', checked: state === 'on' })}</div>`)
  } else {
    rows.push(listRow({ title: 'Time requests', value: state === 'needs-install' ? 'Needs Home Screen' : state === 'demo' ? 'Not in the demo' : 'Not available', lead: iconSquare(Bell) }))
  }
  if (!isInstalled() && state !== 'unsupported' && state !== 'demo') rows.push(listRow({ title: 'Add to Home Screen', lead: iconSquare(SquarePlus), action: true, chevron: true, attrs: { 'data-install-guide': '' } }))
  return `<section class="section">${sectionLabel('Notifications')}${list(rows)}${sectionFooter(pushLine(state))}</section>`
}

/**
 * Today: a one-time card once a child has asked at least once, while push could still be turned on
 * (or needs the Home Screen first). Dismissed for good with the X or by turning it on.
 */
export async function pushCard(session: Session, anyRequest: boolean): Promise<string> {
  if (!anyRequest || read(CARD_KEY) === '1') return ''
  const state = await pushState(session.store.today ?? [], session.demo)
  if (state !== 'off' && state !== 'needs-install') return ''
  const title = state === 'off' ? 'Get requests as notifications' : 'Add Minute Jar to your Home Screen'
  const line =
    state === 'off'
      ? 'Your phone shows each request, even when Minute Jar is closed. You can answer from Today.'
      : 'Then requests can reach you as notifications, even when the app is closed.'
  const action =
    state === 'off'
      ? button({ label: 'Turn on notifications', variant: 'primary', size: 'M', attrs: { 'data-push-go': '' } })
      : button({ label: 'Show me how', variant: 'primary', size: 'M', attrs: { 'data-install-guide': '' } })
  return (
    `<section class="pp-pushcard" aria-labelledby="pushcard-title">` +
    `<div class="pp-pushcard__head">${iconSquare(Bell)}<h2 class="pp-pushcard__title" id="pushcard-title">${esc(title)}</h2>` +
    iconButton({ icon: X, label: 'Not now', attrs: { 'data-push-dismiss': '' } }) +
    `</div><p class="pp-pushcard__line">${esc(line)}</p><div class="pp-pushcard__actions">${action}</div></section>`
  )
}

/** Click handling for the Today card. `redraw` hides it afterwards. */
export function handlePushCard(e: Event, redraw: () => void): boolean {
  const t = e.target as HTMLElement
  if (t.closest('[data-push-dismiss]')) {
    write(CARD_KEY, '1')
    redraw()
    return true
  }
  if (t.closest('[data-install-guide]')) {
    openInstallGuide()
    return true
  }
  const go = t.closest<HTMLElement>('[data-push-go]')
  if (go) {
    if (go.getAttribute('aria-busy') === 'true') return true
    setBusy(go, true)
    void turnOnPush().then((r) => {
      setBusy(go, false)
      showToast(r.ok ? 'Notifications are on. Requests will reach this phone.' : r.message)
      if (r.ok) write(CARD_KEY, '1')
      redraw()
    })
    return true
  }
  return false
}
