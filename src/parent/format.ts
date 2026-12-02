/** Pure view-model helpers for the Grown-ups app (no DOM, no network). */
import type { ChildRow } from '../shared/backend'
import { sanitizeSettings } from '../logic/store'

export const ACCENTS = ['blue', 'purple', 'teal', 'green', 'gold', 'red'] as const
export type Accent = (typeof ACCENTS)[number]
export const NICKNAME_MAX = 20
export const PAIRING_TTL_SECONDS = 15 * 60
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/** Student avatar color. Unknown or legacy values fall back to blue. */
export function asAccent(value: string): Accent {
  return (ACCENTS as readonly string[]).includes(value) ? (value as Accent) : 'blue'
}

/** One or two capital letters for a monogram avatar. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  const letters = parts.length === 1 ? [...(parts[0] ?? '')].slice(0, 1) : [...(parts[0] ?? '')].slice(0, 1).concat([...(parts[parts.length - 1] ?? '')].slice(0, 1))
  return letters.join('').toUpperCase()
}

export function cleanNickname(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, NICKNAME_MAX)
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
  if (s === 0) return '0 min'
  if (s < 60) return 'Under 1 min'
  const minutes = Math.floor(s / 60)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest ? `${hours} h ${rest} min` : `${hours} h`
}

export function todayUtc(now: Date): string {
  return now.toISOString().slice(0, 10)
}

export interface DailyProgress {
  readonly earned: number
  readonly cap: number
  readonly percent: number
}

export function dailyProgress(child: ChildRow, now: Date): DailyProgress {
  const cap = sanitizeSettings(child.settings).dailyMaxMinutes * 60
  const earned = child.earned_date === todayUtc(now) ? Math.max(0, child.earned_seconds) : 0
  return { earned, cap, percent: Math.min(100, Math.round((earned / cap) * 100)) }
}

export function timeAgo(iso: string | null | undefined, now: Date): string {
  const then = iso ? Date.parse(iso) : Number.NaN
  if (Number.isNaN(then)) return ''
  const minutes = Math.floor((now.getTime() - then) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.floor(hours / 24)
  return days === 1 ? 'yesterday' : days < 14 ? `${days} days ago` : new Date(then).toLocaleDateString()
}

export interface Countdown {
  readonly remaining: number
  readonly expired: boolean
  readonly label: string
}

export function countdown(expiresAtMs: number, nowMs: number): Countdown {
  const remaining = Math.max(0, Math.ceil((expiresAtMs - nowMs) / 1000))
  const label = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`
  return { remaining, expired: remaining === 0, label }
}

/** Uppercase letters and digits only, at most 8 (codes are typed by hand). */
export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
}

/** "ABCD EFGH" for easy reading aloud. */
export function formatCode(code: string): string {
  const clean = normalizeCode(code)
  return clean.length > 4 ? `${clean.slice(0, 4)} ${clean.slice(4)}` : clean
}

/** 8-character join code from 8 random bytes (32-letter alphabet, so no modulo bias). */
export function makeJoinCode(bytes: Uint8Array): string {
  return Array.from(bytes.slice(0, 8), (b) => CODE_ALPHABET.charAt(b % CODE_ALPHABET.length)).join('')
}

export function capitalize(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text
}

export function minutesLabel(seconds: number): string {
  const m = Math.round(seconds / 60)
  return m <= 0 ? 'no time' : `${m} min`
}
