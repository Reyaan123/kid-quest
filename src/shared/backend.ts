/**
 * Thin typed wrapper around Supabase used by both apps (see docs/ARCHITECTURE.md).
 * UI code never sees thrown errors: every call returns Result<T>.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Question, Settings, Video } from '../logic/types'

/** `code` is set when the server answered with one of the contract's coded errors. */
export type Result<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: string; readonly code?: string }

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
}

export function friendlyError(raw: unknown): string {
  const text = raw instanceof Error ? raw.message : typeof raw === 'string' ? raw : ''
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

export function isConfigured(config: BackendConfig = readConfig()): boolean {
  return Boolean(config.url && config.anonKey)
}

let client: SupabaseClient | null = null

/** Each app keeps its own login so a kid device's anonymous session never clobbers a grown-up's. */
export function authStorageKey(pathname: string = typeof location === 'undefined' ? '/' : location.pathname): string {
  return /\/parent(\/|$)/.test(pathname) ? 'kidquest.auth.grownup' : 'kidquest.auth.kid'
}

/** The shared Supabase client, or null in standalone (offline-only) mode. */
export function supabase(config: BackendConfig = readConfig()): SupabaseClient | null {
  if (!isConfigured(config)) return null
  client ??= createClient(config.url as string, config.anonKey as string, {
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

function failure(raw: unknown): { readonly ok: false; readonly error: string; readonly code?: string } {
  const text = raw instanceof Error ? raw.message : typeof raw === 'string' ? raw : ''
  const code = codeOf(text)
  return code ? { ok: false, error: friendlyError(text), code } : { ok: false, error: friendlyError(raw) }
}

/** Run a Supabase call and turn any failure (including a timeout) into a friendly Result. */
export async function attempt<T>(
  run: (db: SupabaseClient) => PromiseLike<{ data: T | null; error: { message: string } | null }>,
  timeoutMs: number = REQUEST_TIMEOUT_MS,
): Promise<Result<T>> {
  const db = supabase()
  if (!db) return { ok: false, error: 'The app isn’t connected to a server yet.' }
  try {
    const { data, error } = await withTimeout(run(db), timeoutMs)
    if (error) return failure(error.message)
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
