/**
 * "Keep {name} inside Minute Jar" (critique B4): Minute Jar only controls itself, so setup
 * ends with the platform's own lock: Screen Time's allowed-websites list (stays on, no daily
 * triple-click) or Guided Access on iPhone/iPad, App pinning on Android. Used by onboarding
 * step 5 and the child's Devices page.
 */
import { esc } from '../../../shared/dom'
import { bindRadioGroup, chip, segmented, sectionFooter, sectionLabel } from '../../../shared/ui'
import type { Scope } from '../../app/scope'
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

const b = (s: string) => `<strong>${esc(s)}</strong>`
const code = (s: string) => `<span class="pp-domain">${esc(s)}</span>`

function iosSteps(name: string): string {
  const screenTime = [
    `On ${esc(name)}’s iPad or iPhone, open ${b('Settings')} → ${b('Screen Time')} → ${b('Content & Privacy Restrictions')} and turn it on.`,
    `Tap ${b('App Store, Media, Web & Games')} → ${b('Web Content')} → ${b('Allowed Websites Only')}.`,
    `Tap ${b('Add Website')} and add ${code(appHost())}, ${code('www.youtube-nocookie.com')} and ${code('i.ytimg.com')}. If a video won’t start, add ${code('www.youtube.com')} too.`,
    `Back in Screen Time, use ${b('App Limits')} or ${b('Downtime')} for other apps, and set a Screen Time passcode ${esc(name)} doesn’t know.`,
  ]
  const guided = [
    `Open ${b('Settings')} → ${b('Accessibility')} → ${b('Guided Access')}, turn it on and set a passcode.`,
    `Open Minute Jar, triple-click the side (or top) button, then tap ${b('Start')}.`,
    `To end it, triple-click again and enter the passcode.`,
  ]
  return (
    `<section class="section pp-group">${sectionLabel('Screen Time')}<div class="pp-optionhead">${chip('Recommended')}<span>Stays on, nothing to do each day</span></div>${steps(screenTime)}</section>` +
    `<section class="section pp-group">${sectionLabel('Guided Access')}${steps(guided)}${sectionFooter('Locks the device to Minute Jar until you enter the passcode. Good for a shared iPad.')}</section>`
  )
}

function androidSteps(name: string): string {
  const pinning = [
    `On ${esc(name)}’s device open ${b('Settings')} → ${b('Security')} → ${b('App pinning')} and turn it on (with “Ask for PIN before unpinning”).`,
    `Open Minute Jar, open ${b('Recent apps')}, tap the Minute Jar icon, then tap ${b('Pin')}.`,
    `To unpin, hold ${b('Back')} and ${b('Overview')} together, then enter your PIN.`,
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
