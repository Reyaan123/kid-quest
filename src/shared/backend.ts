/**
 * Thin typed wrapper around Supabase used by both apps (see docs/ARCHITECTURE.md).
 * UI code never sees thrown errors: every call returns Result<T>.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Question, Settings, Video } from '../logic/types'
type DemoModule = typeof import('./demo')
type CreateClient = typeof import('@supabase/supabase-js').createClient

/** Loaded by initBackend(): the demo backend or the supabase-js factory (kept out of the first download). */
let demoMod: DemoModule | null = null
let createClientFn: CreateClient | null = null

/**
 * `code` is set when the server answered with one of the contract's coded errors; `details` carries the extra
 * data a few codes have (for `not_pending`: the request's current status).
 */
export type Result<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: string; readonly code?: string; readonly details?: string }

export interface ChildRow {
  readonly id: string
  readonly nickname: string
  readonly avatar: string
  readonly settings: Settings
  readonly videos: readonly Video[]
  readonly balance_seconds: number
  readonly earned_date: string | null
  readonly earned_seconds: number
  readonly stars: number
  readonly quests_done: number
  readonly locked: boolean
}

export interface KidLesson {
  readonly id: string
  readonly title: string
  readonly text: string
  readonly questions: readonly Question[]
  readonly teacher: string
}

export interface KidState {
  readonly child: ChildRow
  readonly lessons: readonly KidLesson[]
}

/** `start_quest` answer: the token a finished quest is redeemed with, and how many questions to ask. */
export interface QuestStartInfo {
  readonly quest_id: string
  readonly total: number
}

export interface QuestAward {
  readonly passed: boolean
  readonly stars: number
  readonly seconds_awarded: number
  readonly capped: boolean
  readonly balance_seconds: number
}

/** Business errors the server raises on purpose. Anything else is a transport problem. */
export const PERMANENT_CODES = [
  'invalid_input',
  'rate_limited',
  'not_paired',
  'too_fast',
  'invalid_code',
  // a quest token the server will never accept again (see award_quest / start_quest)
  'invalid_quest',
  'quest_expired',
  'not_assigned',
  // family layer (docs/overhaul/API.md section 9)
  'bedtime',
  'subject_off',
  'not_now',
  'daily_limit',
  'not_pending',
  'not_found',
  'not_owner',
  'invalid_timezone',
  'try_again',
] as const

/** The coded error inside a raw or friendly message, if there is one. */
export function codeOf(text: string): string | null {
  for (const code of PERMANENT_CODES) if (text.includes(code)) return code
  for (const [code, message] of Object.entries(FRIENDLY)) if (text === message && (PERMANENT_CODES as readonly string[]).includes(code)) return code
  return null
}

/** Seconds a single backend call may take before it counts as a (retryable) network failure. */
export const REQUEST_TIMEOUT_MS = 9_000
export const TIMEOUT_MESSAGE = 'Can’t reach the server. Check the internet connection.'

const FRIENDLY: Record<string, string> = {
  quest_expired: 'That practice set expired. Start a new one.',
  invalid_quest: 'That practice set isn’t valid any more. Start a new one.',
  ai_daily_limit: 'The AI question writer has reached its daily limit. Using the free question maker, or try again tomorrow.',
  too_fast: 'Take your time — that was too fast to count.',
  invalid_input: 'That result couldn’t be saved.',
  invalid_code: 'That code didn’t work. Check it and try again.',
  rate_limited: 'Too many tries. Please wait a little and try again.',
  not_paired: 'This device isn’t linked to a child yet.',
  not_owner: 'You don’t have access to that.',
  ai_not_configured: 'AI question writing is turned off. Using the free question maker instead.',
  bedtime: 'It’s bedtime. Practice opens again in the morning.',
  subject_off: 'That subject is switched off right now.',
  not_now: 'You can’t ask for more time right now.',
  daily_limit: 'That’s 5 asks today. Try again tomorrow.',
  not_pending: 'That request was already answered or has expired.',
  not_found: 'That couldn’t be found. It may have been removed.',
  invalid_timezone: 'That time zone isn’t recognised.',
  try_again: 'Please try again.',
}

/** The database says exactly `auth` when a request arrives with no signed-in user (a lost session, not an unlinked device). */
const isAuthMessage = (text: string): boolean => /^(P0001: )?auth$/.test(text.trim())
const AUTH_COPY = 'Your session ended. Reconnecting…'

export function friendlyError(raw: unknown): string {
  const text = raw instanceof Error ? raw.message : typeof raw === 'string' ? raw : ''
  if (isAuthMessage(text)) return AUTH_COPY
  for (const [code, message] of Object.entries(FRIENDLY)) if (text.includes(code)) return message
  if (/fetch|network|Failed to fetch|Load failed|timed out/i.test(text)) return 'Can’t reach the server. Check the internet connection.'
  return text ? `Something went wrong: ${text.slice(0, 140)}` : 'Something went wrong. Please try again.'
}

export interface BackendConfig {
  readonly url?: string
  readonly anonKey?: string
}

export function readConfig(env: Record<string, string | undefined> = import.meta.env): BackendConfig {
  return { url: env.VITE_SUPABASE_URL, anonKey: env.VITE_SUPABASE_ANON_KEY }
}

function hasBackend(config: BackendConfig): boolean {
  return Boolean(config.url && config.anonKey)
}

/** sessionStorage flag set by `?demo=1` (and cleared by `?demo=0`) so the demo survives in-app navigation. */
export const DEMO_FLAG_KEY = 'minutejar.demo.on'

/** Reads `?demo=1` / `?demo=0` (sticky for this tab); false outside a browser. */
function demoRequested(): boolean {
  try {
    const value = new URLSearchParams(location.search).get('demo')
    if (value === '1') sessionStorage.setItem(DEMO_FLAG_KEY, '1')
    if (value === '0') sessionStorage.removeItem(DEMO_FLAG_KEY)
    return sessionStorage.getItem(DEMO_FLAG_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Demo mode: a seeded sample family that lives entirely in this browser (docs/overhaul/DEMO.md). On when the
 * Supabase env vars are missing (the free GitHub Pages build), or when this tab was opened with `?demo=1`.
 */
export function isDemo(config: BackendConfig = readConfig()): boolean {
  return !hasBackend(config) || demoRequested()
}

/** True when the apps can run their connected mode: a real backend, or the demo backend. */
export function isConfigured(config: BackendConfig = readConfig()): boolean {
  return isDemo(config) || hasBackend(config)
}

export interface DemoChild {
  readonly id: string
  readonly nickname: string
  readonly avatar: string
  readonly deviceLabel: string | null
}

/** What the demo strip (DESIGN.md "Demo strip") and the kid app's demo shortcuts need. */
export interface DemoInfo {
  readonly on: true
  readonly app: 'parent' | 'kid'
  /** The strip text for this app, e.g. "Demo · Sample family, saved only in this browser". */
  readonly text: string
  readonly parentName: string
  readonly children: readonly DemoChild[]
  /** Kid app: the sample child this browser's kid session is linked to (null when not linked). */
  readonly childId: string | null
  readonly childName: string | null
  /** The waiting-screen tip for the kid app. */
  readonly tip: string
  /** False when there is no real backend to go back to (exit then opens the landing page). */
  readonly canExit: boolean
  /** Regenerate the sample family and reload every open demo tab. */
  readonly reset: () => void
  /** Leave the demo (reload without it), or open the landing page when no backend exists. */
  readonly exit: () => void
  /** Kid app one-tap ("Use demo child"): sign the kid session in as that child's sample device. */
  readonly useChild: (childId: string) => Promise<boolean>
}

/**
 * Load the backend the page needs (the in-browser demo or supabase-js) before the app mounts.
 * Both apps `await initBackend()` first; until it resolves, supabase() returns null and demoInfo() null.
 */
export async function initBackend(config: BackendConfig = readConfig()): Promise<void> {
  if (isDemo(config)) {
    demoMod ??= await import('./demo')
    return
  }
  if (hasBackend(config) && !createClientFn) createClientFn = (await import('@supabase/supabase-js')).createClient
}

/** True once initBackend() has loaded what this page needs. */
export function backendReady(config: BackendConfig = readConfig()): boolean {
  if (isDemo(config)) return demoMod !== null
  return !hasBackend(config) || createClientFn !== null
}

export const DEMO_TIP = 'Demo tip: open the parent app in another tab to answer.'

function exitDemo(config: BackendConfig): void {
  try {
    sessionStorage.removeItem(DEMO_FLAG_KEY)
    if (!hasBackend(config)) {
      location.assign(new URL('../', location.href).toString())
      return
    }
    const url = new URL(location.href)
    url.searchParams.set('demo', '0')
    location.replace(url.toString())
  } catch {
    /* not in a browser */
  }
}

const demoApp = (): 'grownup' | 'kid' => (authStorageKey() === 'kidquest.auth.grownup' ? 'grownup' : 'kid')

/** Demo details for the strip, or null when the real backend is in use. */
export function demoInfo(config: BackendConfig = readConfig()): DemoInfo | null {
  if (!isDemo(config) || !demoMod) return null
  const demo = demoMod
  const app = demoApp() === 'grownup' ? 'parent' : 'kid'
  const family = demo.demoFamily()
  const child = family.children.find((c) => c.id === family.kidChildId) ?? null
  const text = app === 'parent'
    ? 'Demo · Sample family, saved only in this browser'
    : child ? `Demo · ${child.nickname}’s device` : 'Demo · Sample family'
  return {
    on: true,
    app,
    text,
    parentName: family.parentName,
    children: family.children,
    childId: child?.id ?? null,
    childName: child?.nickname ?? null,
    tip: DEMO_TIP,
    canExit: hasBackend(config),
    reset: () => demo.resetDemo(),
    exit: () => exitDemo(config),
    useChild: (childId) => demo.useDemoChild(childId),
  }
}

let client: SupabaseClient | null = null

/** Each app keeps its own login so a kid device's anonymous session never clobbers a grown-up's. */
export function authStorageKey(pathname: string = typeof location === 'undefined' ? '/' : location.pathname): string {
  return /\/parent(\/|$)/.test(pathname) ? 'kidquest.auth.grownup' : 'kidquest.auth.kid'
}

/** The shared Supabase client: the in-browser demo client in demo mode (see isDemo), else the real one. */
export function supabase(config: BackendConfig = readConfig()): SupabaseClient | null {
  if (isDemo(config)) return demoMod ? demoMod.demoClient(demoApp()) : null
  if (!hasBackend(config) || !createClientFn) return null
  client ??= createClientFn(config.url as string, config.anonKey as string, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: authStorageKey() },
  })
  return client
}

/** Reject after `ms` so a hung request can't freeze the UI. */
function withTimeout<T>(work: PromiseLike<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out')), ms)
    work.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err: unknown) => {
        clearTimeout(timer)
        reject(err instanceof Error ? err : new Error(String(err)))
      },
    )
  })
}

type Failure = { readonly ok: false; readonly error: string; readonly code?: string; readonly details?: string }

function failure(raw: unknown, details?: string | null): Failure {
  const text = raw instanceof Error ? raw.message : typeof raw === 'string' ? raw : ''
  if (isAuthMessage(text)) return { ok: false, error: AUTH_COPY, code: 'auth' }
  const code = codeOf(text)
  if (!code) return { ok: false, error: friendlyError(raw) }
  return details ? { ok: false, error: friendlyError(text), code, details } : { ok: false, error: friendlyError(text), code }
}

/** Run a Supabase call and turn any failure (including a timeout) into a friendly Result. */
export async function attempt<T>(
  run: (db: SupabaseClient) => PromiseLike<{ data: T | null; error: { message: string; details?: string | null } | null }>,
  timeoutMs: number = REQUEST_TIMEOUT_MS,
): Promise<Result<T>> {
  const db = supabase()
  if (!db) return { ok: false, error: 'The app isn’t connected to a server yet.' }
  try {
    const { data, error } = await withTimeout(run(db), timeoutMs)
    if (error) return failure(error.message, error.details)
    return { ok: true, data: data as T }
  } catch (err) {
    return failure(err)
  }
}

/** Call an RPC from the contract. */
export function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<Result<T>> {
  return attempt<T>((db) => db.rpc(name, args))
}

/** Call an edge function with the current session's JWT. */
const FUNCTION_TIMEOUT_MS = 30_000

export type FunctionResult<T> = Result<T> & { readonly status?: number; readonly body?: unknown }

export async function callFunction<T>(name: string, body: Record<string, unknown>): Promise<FunctionResult<T>> {
  const db = supabase()
  if (!db) return { ok: false, error: 'The app isn’t connected to a server yet.' }
  try {
    const { data, error } = await withTimeout(db.functions.invoke(name, { body }), FUNCTION_TIMEOUT_MS)
    if (error) {
      const context = (error as { context?: Response }).context
      const status = context?.status
      let detail = error.message
      let errorBody: unknown
      try {
        errorBody = context ? await context.clone().json() : undefined
        const code = (errorBody as { error?: unknown } | undefined)?.error
        if (typeof code === 'string') detail = code
      } catch {
        /* body was not JSON; keep the generic message */
      }
      return { ok: false, error: friendlyError(detail), status, body: errorBody }
    }
    return { ok: true, data: data as T }
  } catch (err) {
    return { ok: false, error: friendlyError(err) }
  }
}
