/**
 * "Keep {name} inside Minute Jar" (critique B4): Minute Jar only controls itself, so setup
 * ends with the platform's own lock: Screen Time's allowed-websites list (stays on, no daily
 * triple-click) or Guided Access on iPhone/iPad, App pinning on Android. Used by onboarding
 * step 5 and the child's Devices page.
 */
import { esc } from '../../../shared/dom'
import { bindRadioGroup, chip, segmented, sectionFooter, sectionLabel } from '../../../shared/ui'
import type { Scope } from '../../app/scope'
import { can } from '../../lib/access'
import type { ChildToday } from '../../lib/model'
import { kidUrl } from './linkDevice'

type Platform = 'ios' | 'android'

const KEY = 'mj.lockdown.'

/** The parent said they set it up (kept on this phone; the device can't report it). */
export function lockdownDone(childId: string): boolean {
  try {
    return localStorage.getItem(KEY + childId) === '1'
  } catch {
    return false
  }
}

export function setLockdownDone(childId: string, done: boolean): void {
  try {
    if (done) localStorage.setItem(KEY + childId, '1')
    else localStorage.removeItem(KEY + childId)
  } catch {
    /* the reminder just shows again */
  }
}

const appHost = (): string => new URL(kidUrl()).host

function steps(items: readonly string[]): string {
  return `<ol class="list pp-numbered" role="list">${items.map((t, i) => `<li><div class="pp-numbered__row"><span class="pp-numbered__n" aria-hidden="true">${i + 1}</span><span class="pp-numbered__text">${t}</span></div></li>`).join('')}</ol>`
}

/** A settings path in regular weight, "Settings › Screen Time" (visual finding 16). */
const path = (...parts: string[]) => `<span class="pp-path">${parts.map(esc).join(' › ')}</span>`
const code = (s: string) => `<span class="pp-domain">${esc(s)}</span>`

function iosSteps(name: string): string {
  const screenTime = [
    `On ${esc(name)}’s iPad or iPhone, open ${path('Settings', 'Screen Time', 'Content & Privacy Restrictions')} and turn it on.`,
    `Open ${path('App Store, Media, Web & Games', 'Web Content')} and pick ${path('Allowed Websites Only')}.`,
    `Tap ${path('Add Website')} and add ${code(appHost())}, ${code('www.youtube-nocookie.com')} and ${code('i.ytimg.com')}.`,
    `Back in Screen Time, use ${path('App Limits')} or ${path('Downtime')} for other apps, and set a Screen Time passcode ${esc(name)} doesn’t know.`,
  ]
  const guided = [
    `Open ${path('Settings', 'Accessibility', 'Guided Access')}, turn it on and set a passcode.`,
    `Open Minute Jar, triple-click the side (or top) button, then tap ${path('Start')}.`,
    `To end it, triple-click again and enter the passcode.`,
  ]
  return (
    `<section class="section pp-group">${sectionLabel('Screen Time')}<div class="pp-optionhead">${chip('Recommended')}<span>Stays on, nothing to do each day</span></div>${steps(screenTime)}` +
    // Critique L21: say what adding youtube.com costs instead of suggesting it in passing.
    sectionFooter(`If videos won’t play, you can also allow www.youtube.com. That lets ${name} open all of YouTube in Safari, so only do it if you need to.`) +
    `</section>` +
    `<section class="section pp-group">${sectionLabel('Guided Access')}${steps(guided)}${sectionFooter('Locks the device to Minute Jar until you enter the passcode. Good for a shared iPad.')}</section>`
  )
}

function androidSteps(name: string): string {
  const pinning = [
    `On ${esc(name)}’s device open ${path('Settings', 'Security', 'App pinning')} and turn it on (with “Ask for PIN before unpinning”).`,
    `Open Minute Jar, open ${path('Recent apps')}, tap the Minute Jar icon, then tap ${path('Pin')}.`,
    `To unpin, hold ${path('Back')} and ${path('Overview')} together, then enter your PIN.`,
  ]
  return (
    `<section class="section pp-group">${sectionLabel('App pinning')}${steps(pinning)}${sectionFooter('Google Family Link can also block other apps and set a daily limit for the whole device.')}</section>`
  )
}

/** Markup for the steps with an iPhone/iPad | Android switcher. */
export function lockdownMarkup(name: string, platform: Platform): string {
  return (
    `<div class="pp-lock">` +
    segmented({ label: 'Device type', value: platform, options: [{ value: 'ios', label: 'iPhone or iPad' }, { value: 'android', label: 'Android' }], className: 'pp-lock__seg' }) +
    `<div data-lock-steps>${platform === 'ios' ? iosSteps(name) : androidSteps(name)}</div></div>`
  )
}

export function defaultPlatform(): Platform {
  return /android/i.test(navigator.userAgent) ? 'android' : 'ios'
}

/** Wire the platform switcher inside `root`. */
export function bindLockdown(root: HTMLElement, name: string, scope: Scope): void {
  const group = root.querySelector<HTMLElement>('.pp-lock__seg')
  if (!group) return
  scope.add(
    bindRadioGroup(group, (v) => {
      const host = root.querySelector<HTMLElement>('[data-lock-steps]')
      if (host) host.innerHTML = v === 'android' ? androidSteps(name) : iosSteps(name)
    }),
  )
}

/**
 * A quiet line on Today while a linked device isn't locked down yet (critique L21). Only for the
 * grown-up who manages devices; it goes away once they mark it done on the Devices page.
 */
export function lockdownHint(children: readonly ChildToday[]): string {
  const open = children.filter((c) => c.status !== 'no_device' && can(c, 'devices') && !lockdownDone(c.id))
  const first = open[0]
  if (!first) return ''
  const who = open.length === 1 ? `${first.nickname}’s device isn’t` : 'Some devices aren’t'
  return `<p class="section-footer pp-lockhint">${esc(who)} locked to Minute Jar yet. <a href="#child/${esc(first.id)}/devices">Show me how</a></p>`
}
