/** PostgREST-style coercion of RPC arguments to SQL types (bad syntax is error 22P02, like Postgres). */
import { isUuid } from './ids'
import { isDateStr } from './time'
import { DbError, type Json } from './types'

const syntax = (type: string, v: unknown): never => {
  throw new DbError('22P02', `invalid input syntax for type ${type}: "${String(v)}"`)
}

export type Args = Readonly<Record<string, unknown>>

export function int(args: Args, key: string): number | null {
  const v = args[key]
  if (v === undefined || v === null) return null
  if (typeof v === 'number' && Number.isInteger(v)) return v
  if (typeof v === 'string' && /^\s*[+-]?\d+\s*$/.test(v)) return Number.parseInt(v, 10)
  return syntax('integer', v)
}

export function text(args: Args, key: string): string | null {
  const v = args[key]
  if (v === undefined || v === null) return null
  return typeof v === 'string' ? v : JSON.stringify(v)
}

export function uuid(args: Args, key: string): string | null {
  const v = args[key]
  if (v === undefined || v === null) return null
  if (isUuid(v)) return v.toLowerCase()
  return syntax('uuid', v)
}

export function bool(args: Args, key: string): boolean | null {
  const v = args[key]
  if (v === undefined || v === null) return null
  if (typeof v === 'boolean') return v
  if (v === 'true' || v === 't') return true
  if (v === 'false' || v === 'f') return false
  return syntax('boolean', v)
}

export function date(args: Args, key: string): string | null {
  const v = args[key]
  if (v === undefined || v === null) return null
  if (isDateStr(v)) return v
  return syntax('date', v)
}

export function jsonb(args: Args, key: string): Json | undefined {
  const v = args[key]
  if (v === undefined) return undefined
  return JSON.parse(JSON.stringify(v)) as Json
}

const UNIT_MS: Record<string, number> = { second: 1e3, minute: 6e4, hour: 36e5, day: 864e5 }

/** A Postgres interval literal such as `1 hour`, `30 minutes` or `01:00:00`, in ms. */
export function interval(args: Args, key: string): number | null {
  const v = args[key]
  if (v === undefined || v === null) return null
  const s = String(v).trim().toLowerCase()
  const clock = /^(\d+):(\d{2}):(\d{2})$/.exec(s)
  if (clock) return ((Number(clock[1]) * 60 + Number(clock[2])) * 60 + Number(clock[3])) * 1000
  const parts = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(second|minute|hour|day)s?/g)]
  if (parts.length === 0) return syntax('interval', v)
  return parts.reduce((sum, m) => sum + Number(m[1]) * UNIT_MS[m[2]], 0)
}

/** A timestamptz argument (ISO 8601 or Postgres' own output) as epoch milliseconds. */
export function timestamp(args: Args, key: string): number | null {
  const v = args[key]
  if (v === undefined || v === null) return null
  const ms = typeof v === 'string' ? Date.parse(v) : Number.NaN
  return Number.isNaN(ms) ? syntax('timestamp with time zone', v) : ms
}
