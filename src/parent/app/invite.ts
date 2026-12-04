/**
 * An invite link opened while signed out (#join/CODE): the code waits here through sign-up or
 * sign-in, then the join screen picks it up. Kept for a day, like the code itself.
 */
import { cleanCode } from '../lib/route'

const KEY = 'mj.parent.invite'
const KEEP_MS = 24 * 3_600_000

export function rememberInvite(code: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() }))
  } catch {
    /* without storage the person types the code on the join screen */
  }
}

export function pendingInvite(): string | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { code?: string; at?: number } | null
    if (!raw || typeof raw.at !== 'number' || Date.now() - raw.at > KEEP_MS) return null
    return cleanCode(raw.code)
  } catch {
    return null
  }
}

export function forgetInvite(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* nothing stored */
  }
}

/** "#join/K7MP2QXR" (or "#join") -> remembers the code; true when the hash is an invite link. */
export function captureInviteHash(hash: string): boolean {
  const m = /^#\/?join(?:\/([^/?#]*))?/.exec(hash)
  if (!m) return false
  const code = cleanCode(m[1])
  if (code) rememberInvite(code)
  return true
}

/** The link another grown-up opens: this app's address with #join/CODE (a demo link stays in the demo, critique L20). */
export function inviteLink(code: string): string {
  const url = new URL(location.href)
  const demo = url.searchParams.get('demo')
  url.search = demo ? `?demo=${encodeURIComponent(demo)}` : ''
  url.hash = `#join/${code}`
  return url.href
}
