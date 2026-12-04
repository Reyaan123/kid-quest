/**
 * Web Push for grown-ups (critique B1, API.md 15.8): a request reaches the phone even when the app
 * is closed. Everything is feature-checked: the server must announce `push` and a key, the browser
 * must support it, and on iPhone and iPad it works only in the app added to the Home Screen
 * (iOS 16.4 or later). The service worker shows the notification; this file only subscribes.
 */
import * as api from '../data/api'
import { hasFeature } from '../lib/access'
import type { ChildToday } from '../lib/model'

export type PushState =
  /** The demo: nothing leaves the browser, so there is nothing to send notifications from. */
  | 'demo'
  /** Server has no push (old server, or no key set up). */
  | 'server-off'
  /** iPhone/iPad in Safari: works after "Add to Home Screen". */
  | 'needs-install'
  /** This browser can't receive push at all (old iOS, some in-app browsers). */
  | 'unsupported'
  /** The grown-up blocked notifications for this site. */
  | 'denied'
  /** Can be turned on with one tap. */
  | 'off'
  /** This device gets requests as notifications. */
  | 'on'

let cachedKey: string | null | undefined

/** The application server key: server_features() first, the build-time variable second. */
async function vapidKey(): Promise<string | null> {
  if (cachedKey !== undefined) return cachedKey
  const r = await api.serverInfo()
  const fromServer = r.ok ? r.data.vapidPublicKey : null
  const fromBuild = import.meta.env.VITE_VAPID_PUBLIC_KEY
  const key = fromServer ?? (typeof fromBuild === 'string' && fromBuild.length > 0 ? fromBuild : null)
  // Only a real answer is kept: a failed call (offline) is asked again next time.
  if (r.ok || key) cachedKey = key
  return key
}

/** iPhone, iPad (also iPadOS that reports itself as a Mac with touch). */
export function isAppleMobile(nav: Navigator = navigator): boolean {
  const ua = nav.userAgent
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1)
}

/** Opened from the Home Screen (standalone), not in a browser tab. */
export function isInstalled(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  return nav.standalone === true || (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches)
}

const browserCanPush = (): boolean => 'serviceWorker' in navigator && typeof window !== 'undefined' && 'PushManager' in window && 'Notification' in window

/** True when the server can send push at all (feature flag on any child row). */
export function serverHasPush(children: readonly ChildToday[]): boolean {
  return children.some((c) => hasFeature(c, 'push'))
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!browserCanPush()) return null
  try {
    const reg = await navigator.serviceWorker.getRegistration()
    return (await reg?.pushManager.getSubscription()) ?? null
  } catch {
    return null
  }
}

export async function pushState(children: readonly ChildToday[], demo = false): Promise<PushState> {
  if (demo) return 'demo'
  if (!serverHasPush(children) || !(await vapidKey())) return 'server-off'
  if (!browserCanPush()) return isAppleMobile() && !isInstalled() ? 'needs-install' : 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  return (await currentSubscription()) ? 'on' : 'off'
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4)
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

function toBase64url(buf: ArrayBuffer | null): string {
  if (!buf) return ''
  let s = ''
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export type PushResult = { readonly ok: true } | { readonly ok: false; readonly message: string }

const READY_MS = 5000

/** The active service worker, or null when none is registered or it doesn't become ready in time. */
async function readyWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!(await navigator.serviceWorker.getRegistration())) return null
  let timer = 0
  const late = new Promise<null>((resolve) => (timer = window.setTimeout(() => resolve(null), READY_MS)))
  try {
    return await Promise.race([navigator.serviceWorker.ready, late])
  } finally {
    window.clearTimeout(timer)
  }
}

/**
 * Ask for permission and subscribe. Call from a tap (iOS requires a user gesture): the key is
 * normally cached already by pushState(), so the permission prompt still runs inside the tap.
 */
export async function turnOnPush(): Promise<PushResult> {
  const key = await vapidKey()
  if (!key || !browserCanPush()) return { ok: false, message: 'This device can’t get notifications from Minute Jar.' }
  try {
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') {
      return { ok: false, message: permission === 'denied' ? 'Notifications are blocked. Turn them on for Minute Jar in your phone’s Settings.' : 'Notifications stay off.' }
    }
    const reg = await readyWorker()
    if (!reg) return { ok: false, message: 'Minute Jar isn’t fully installed on this device yet. Reload the app and try again.' }
    const existing = await reg.pushManager.getSubscription()
    const sub = existing ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }))
    const saved = await api.savePushSubscription(sub.endpoint, toBase64url(sub.getKey('p256dh')), toBase64url(sub.getKey('auth')))
    if (!saved.ok) {
      // Drop only a subscription made just now; one that already existed may still be on the server.
      if (!existing) await sub.unsubscribe().catch(() => false)
      return { ok: false, message: saved.code === 'network' ? saved.error : 'Couldn’t turn on notifications. Try again.' }
    }
    return { ok: true }
  } catch {
    return { ok: false, message: 'Couldn’t turn on notifications on this device.' }
  }
}

/**
 * On sign-out (and account deletion): tell the server to stop sending to this device, then drop the
 * browser subscription, so the next person on this phone never sees this family's requests.
 * Never blocks signing out: at most a couple of seconds, failures ignored.
 */
export async function forgetPushOnSignOut(): Promise<void> {
  const sub = await currentSubscription()
  if (!sub) return
  let timer = 0
  const timeout = new Promise<void>((resolve) => (timer = window.setTimeout(resolve, 2000)))
  await Promise.race([api.deletePushSubscription(sub.endpoint).then(() => undefined, () => undefined), timeout])
  window.clearTimeout(timer)
  await sub.unsubscribe().catch(() => false)
}

export async function turnOffPush(): Promise<PushResult> {
  const sub = await currentSubscription()
  if (!sub) return { ok: true }
  const r = await api.deletePushSubscription(sub.endpoint)
  if (!r.ok) return { ok: false, message: r.error }
  await sub.unsubscribe().catch(() => false)
  return { ok: true }
}

/** One line per state, for Settings and the Today card. */
export function pushLine(state: PushState): string {
  switch (state) {
    case 'on':
      return 'This phone shows a notification when a child asks for time.'
    case 'off':
      return 'Get a notification on this phone when a child asks for time, even when Minute Jar is closed.'
    case 'needs-install':
      return 'On iPhone and iPad, notifications work only in the app on your Home Screen (iOS 16.4 or later). Add it first, then turn them on there.'
    case 'denied':
      return 'Notifications are blocked for Minute Jar. Turn them on in your phone’s settings, then come back.'
    case 'unsupported':
      return 'This browser can’t show notifications from Minute Jar. Requests still show here and on Today.'
    case 'demo':
      return 'Notifications aren’t available in the demo. In your own family, requests can reach this phone as notifications.'
    case 'server-off':
      return 'Notifications aren’t available yet. Requests show on Today, and the rule for when you can’t answer covers the rest.'
  }
}
