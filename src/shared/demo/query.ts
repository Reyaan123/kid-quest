/**
 * `from(table)`: the subset of the supabase-js / PostgREST query builder the apps use, applied to the demo
 * document with the same grants, RLS, constraints and triggers as the database (see policies.ts).
 */
import type { Ctx } from './access'
import { FOREIGN_KEYS, POLICIES, type Row } from './policies'
import { assertColumn, parseSelect, project, visibleRows, type SelectItem } from './select'
import { PRIMARY_KEY } from './schema'
import { DbError, type DbErrorShape, type TableName } from './types'

export interface PostgrestResponse {
  readonly data: unknown
  readonly error: DbErrorShape | null
  readonly count: number | null
  readonly status: number
  readonly statusText: string
}

/** Runs one transaction as the current session (rolled back on a thrown DbError). */
export type Exec = <T>(fn: (ctx: Ctx) => T) => T

type Op = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'is' | 'like' | 'ilike' | 'cs' | 'cd'
interface Filter {
  readonly column: string
  readonly op: Op
  readonly value: unknown
  readonly negate: boolean
}
type Condition = { readonly any: readonly Filter[] } | Filter

const TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/

function compare(a: unknown, b: unknown): number {
  if (typeof a === 'number' && (typeof b === 'number' || (typeof b === 'string' && b.trim() !== '' && !Number.isNaN(Number(b))))) return a - Number(b)
  if (typeof a === 'string' && typeof b === 'string' && TIMESTAMP_RE.test(a) && TIMESTAMP_RE.test(b)) return Date.parse(a) - Date.parse(b)
  const [x, y] = [String(a), String(b)]
  return x < y ? -1 : x > y ? 1 : 0
}

const same = (a: unknown, b: unknown) => (a === null || b === null ? false : compare(a, b) === 0)

function likeToRegex(pattern: string, flags: string): RegExp {
  const body = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.')
  return new RegExp(`^${body}$`, flags)
}

function contains(container: unknown, part: unknown): boolean {
  if (Array.isArray(part)) return Array.isArray(container) && part.every((p) => container.some((c) => JSON.stringify(c) === JSON.stringify(p)))
  if (part !== null && typeof part === 'object') {
    return container !== null && typeof container === 'object'
      && Object.entries(part).every(([k, v]) => contains((container as Record<string, unknown>)[k], v))
  }
  return JSON.stringify(container) === JSON.stringify(part)
}

function test(row: Row, f: Filter): boolean {
  const v = row[f.column] ?? null
  let ok: boolean
  switch (f.op) {
    case 'eq': ok = same(v, f.value); break
    case 'neq': ok = v !== null && !same(v, f.value); break
    case 'gt': ok = v !== null && compare(v, f.value) > 0; break
    case 'gte': ok = v !== null && compare(v, f.value) >= 0; break
    case 'lt': ok = v !== null && compare(v, f.value) < 0; break
    case 'lte': ok = v !== null && compare(v, f.value) <= 0; break
    case 'in': ok = Array.isArray(f.value) && f.value.some((x) => same(v, x)); break
    case 'is': ok = f.value === null ? v === null : v === f.value; break
    case 'like': ok = typeof v === 'string' && likeToRegex(String(f.value), '').test(v); break
    case 'ilike': ok = typeof v === 'string' && likeToRegex(String(f.value), 'i').test(v); break
    case 'cs': ok = contains(v, f.value); break
    case 'cd': ok = contains(f.value, v); break
  }
  return f.negate ? !ok : ok
}

const matches = (row: Row, c: Condition) => ('any' in c ? c.any.some((f) => test(row, f)) : test(row, c))

/** `col.op.value` terms of `.or()` / `.filter()` (no nesting). */
function parseTerm(term: string): Filter {
  const m = /^([^.]+)\.(not\.)?([a-z]+)\.(.*)$/s.exec(term.trim())
  if (!m) throw new DbError('PGRST100', `"failed to parse logic tree (${term})"`)
  return { column: m[1], negate: Boolean(m[2]), op: m[3] as Op, value: parseValue(m[3] as Op, m[4]) }
}

function parseValue(op: Op, raw: unknown): unknown {
  if (typeof raw !== 'string') return raw
  if (op === 'in') return raw.replace(/^\(|\)$/g, '').split(',').map((x) => x.trim().replace(/^"|"$/g, ''))
  if (op === 'is') return raw === 'null' ? null : raw === 'true' ? true : raw === 'false' ? false : raw
  if (op === 'cs' || op === 'cd') {
    try {
      return JSON.parse(raw.replace(/^\{(.*)\}$/, '[$1]'))
    } catch {
      return raw
    }
  }
  return raw
}

function splitOr(s: string): string[] {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of s) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return out
}

const STATUS_TEXT: Record<number, string> = { 200: 'OK', 201: 'Created', 204: 'No Content', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 406: 'Not Acceptable', 409: 'Conflict' }

export function errorStatus(code: string): number {
  if (code === '42501') return 403
  if (code === '23505' || code === '23503') return 409
  if (code === 'PGRST116') return 406
  if (code === 'PGRST202' || code === 'PGRST205' || code === '42P01') return 404
  return 400
}

export function failureResponse(err: unknown): PostgrestResponse {
  const e = err instanceof DbError ? err : new DbError('XX000', err instanceof Error ? err.message : String(err))
  const status = errorStatus(e.code)
  return { data: null, error: e.toJSON(), count: null, status, statusText: STATUS_TEXT[status] ?? 'Error' }
}

interface Order {
  readonly column: string
  readonly ascending: boolean
  readonly nullsFirst: boolean
  readonly path: string
}

function sortRows(rows: Row[], orders: readonly Order[]): Row[] {
  return [...rows].sort((a, b) => {
    for (const o of orders) {
      const [x, y] = [a[o.column] ?? null, b[o.column] ?? null]
      if (x === null && y === null) continue
      if (x === null || y === null) return (x === null) === o.nullsFirst ? -1 : 1
      const c = compare(x, y)
      if (c !== 0) return o.ascending ? c : -c
    }
    return 0
  })
}

type Mode = 'select' | 'insert' | 'update' | 'delete'

/** A thenable query, like supabase-js' PostgrestFilterBuilder. */
export class DemoQuery implements PromiseLike<PostgrestResponse> {
  private mode: Mode = 'select'
  private columns = '*'
  private returning = false
  private countWanted = false
  private head = false
  private conditions: Condition[] = []
  private orders: Order[] = []
  private limits = new Map<string, number>()
  private rangeFrom: number | null = null
  private rangeTo: number | null = null
  private singleMode: 'single' | 'maybe' | null = null
  private values: Row[] = []
  private patch: Row = {}
  private shouldThrow = false
  private readonly table: string
  private readonly exec: Exec

  constructor(exec: Exec, table: string) {
    this.exec = exec
    this.table = table
  }

  select(columns = '*', options: { count?: 'exact' | 'planned' | 'estimated'; head?: boolean } = {}): this {
    this.columns = columns
    if (this.mode === 'select') {
      this.countWanted = options.count !== undefined
      this.head = options.head === true
    } else {
      this.returning = true
    }
    return this
  }

  insert(values: Row | Row[], options: { count?: string } = {}): this {
    this.mode = 'insert'
    this.values = Array.isArray(values) ? values : [values]
    this.countWanted = options.count !== undefined
    return this
  }

  update(values: Row, options: { count?: string } = {}): this {
    this.mode = 'update'
    this.patch = values
    this.countWanted = options.count !== undefined
    return this
  }

  delete(options: { count?: string } = {}): this {
    this.mode = 'delete'
    this.countWanted = options.count !== undefined
    return this
  }

  upsert(): this {
    throw new Error('Demo mode: upsert() is not supported; use insert() or update().')
  }

  private add(column: string, op: Op, value: unknown, negate = false): this {
    this.conditions.push({ column, op, value, negate })
    return this
  }

  eq(column: string, value: unknown): this { return this.add(column, 'eq', value) }
  neq(column: string, value: unknown): this { return this.add(column, 'neq', value) }
  gt(column: string, value: unknown): this { return this.add(column, 'gt', value) }
  gte(column: string, value: unknown): this { return this.add(column, 'gte', value) }
  lt(column: string, value: unknown): this { return this.add(column, 'lt', value) }
  lte(column: string, value: unknown): this { return this.add(column, 'lte', value) }
  in(column: string, values: readonly unknown[]): this { return this.add(column, 'in', [...values]) }
  is(column: string, value: boolean | null): this { return this.add(column, 'is', value) }
  like(column: string, pattern: string): this { return this.add(column, 'like', pattern) }
  ilike(column: string, pattern: string): this { return this.add(column, 'ilike', pattern) }
  contains(column: string, value: unknown): this { return this.add(column, 'cs', value) }
  containedBy(column: string, value: unknown): this { return this.add(column, 'cd', value) }
  match(query: Row): this {
    for (const [k, v] of Object.entries(query)) this.eq(k, v)
    return this
  }
  not(column: string, op: string, value: unknown): this { return this.add(column, op as Op, parseValue(op as Op, value), true) }
  filter(column: string, op: string, value: unknown): this {
    const negate = op.startsWith('not.')
    const bare = (negate ? op.slice(4) : op) as Op
    return this.add(column, bare, parseValue(bare, value), negate)
  }
  or(filters: string): this {
    this.conditions.push({ any: splitOr(filters).map(parseTerm) })
    return this
  }

  order(column: string, options: { ascending?: boolean; nullsFirst?: boolean; referencedTable?: string; foreignTable?: string } = {}): this {
    const ascending = options.ascending ?? true
    this.orders.push({ column, ascending, nullsFirst: options.nullsFirst ?? !ascending, path: options.referencedTable ?? options.foreignTable ?? '' })
    return this
  }

  limit(count: number, options: { referencedTable?: string; foreignTable?: string } = {}): this {
    this.limits.set(options.referencedTable ?? options.foreignTable ?? '', count)
    return this
  }

  range(from: number, to: number): this {
    this.rangeFrom = from
    this.rangeTo = to
    return this
  }

  single(): this {
    this.singleMode = 'single'
    return this
  }

  maybeSingle(): this {
    this.singleMode = 'maybe'
    return this
  }

  abortSignal(): this { return this }
  returns(): this { return this }
  throwOnError(): this {
    this.shouldThrow = true
    return this
  }

  then<A = PostgrestResponse, B = never>(
    onfulfilled?: ((value: PostgrestResponse) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    return Promise.resolve()
      .then(() => this.run())
      .then((res) => {
        if (this.shouldThrow && res.error) throw Object.assign(new Error(res.error.message), res.error)
        return res
      })
      .then(onfulfilled, onrejected)
  }

  private run(): PostgrestResponse {
    try {
      return this.exec((ctx) => this.execute(ctx))
    } catch (err) {
      return failureResponse(err)
    }
  }

  private tableName(): TableName {
    if (!Object.prototype.hasOwnProperty.call(POLICIES, this.table)) {
      throw new DbError('PGRST205', `Could not find the table 'public.${this.table}' in the schema cache`)
    }
    return this.table as TableName
  }

  private filtered(table: TableName, rows: Row[]): Row[] {
    for (const c of this.conditions) for (const f of 'any' in c ? c.any : [c]) assertColumn(table, f.column)
    return rows.filter((r) => this.conditions.every((c) => matches(r, c)))
  }

  private shape(ctx: Ctx, table: TableName, rows: Row[], items: readonly SelectItem[]): Row[] {
    const embedOrder = (path: string, target: Row[]) => {
      const sorted = sortRows(target, this.orders.filter((o) => o.path === path))
      const lim = this.limits.get(path)
      return lim === undefined ? sorted : sorted.slice(0, lim)
    }
    return rows.map((r) => project(ctx, table, r, items, { order: embedOrder })).filter((r): r is Row => r !== null)
  }

  private finish(data: Row[] | null, count: number | null, status: number): PostgrestResponse {
    if (this.singleMode && data !== null) {
      if (data.length === 1) return { data: data[0], error: null, count, status, statusText: STATUS_TEXT[status] }
      if (data.length === 0 && this.singleMode === 'maybe') return { data: null, error: null, count, status, statusText: STATUS_TEXT[status] }
      throw new DbError('PGRST116', 'JSON object requested, multiple (or no) rows returned', `The result contains ${data.length} rows`)
    }
    return { data, error: null, count, status, statusText: STATUS_TEXT[status] }
  }

  private execute(ctx: Ctx): PostgrestResponse {
    const table = this.tableName()
    const items = parseSelect(this.columns)
    if (this.mode === 'select') return this.runSelect(ctx, table, items)
    if (this.mode === 'insert') return this.runInsert(ctx, table, items)
    if (this.mode === 'update') return this.runUpdate(ctx, table, items)
    return this.runDelete(ctx, table, items)
  }

  private runSelect(ctx: Ctx, table: TableName, items: readonly SelectItem[]): PostgrestResponse {
    for (const o of this.orders) if (o.path === '') assertColumn(table, o.column)
    let rows = this.shape(ctx, table, sortRows(this.filtered(table, visibleRows(ctx, table)), this.orders.filter((o) => o.path === '')), items)
    const count = this.countWanted ? rows.length : null
    if (this.rangeFrom !== null && this.rangeTo !== null) rows = rows.slice(this.rangeFrom, this.rangeTo + 1)
    const lim = this.limits.get('')
    if (lim !== undefined) rows = rows.slice(0, lim)
    return this.finish(this.head ? null : rows, count, 200)
  }

  private runInsert(ctx: Ctx, table: TableName, items: readonly SelectItem[]): PostgrestResponse {
    const policy = POLICIES[table].insert
    if (!policy) throw new DbError('42501', `permission denied for table ${table}`)
    const stored = ctx.doc.tables[table] as unknown as Row[]
    const inserted: Row[] = []
    for (const value of this.values) {
      if (Object.keys(value).some((k) => !policy.columns.includes(k))) throw new DbError('42501', `permission denied for table ${table}`)
      const row: Row = { ...policy.defaults(ctx), ...JSON.parse(JSON.stringify(value)) as Row }
      if (!policy.check(ctx, row)) throw new DbError('42501', `new row violates row-level security policy for table "${table}"`)
      policy.validate?.(row)
      for (const [col, target, key] of FOREIGN_KEYS[table] ?? []) {
        if (row[col] !== null && row[col] !== undefined && !(ctx.doc.tables[target] as unknown as Row[]).some((r) => r[key] === row[col])) {
          throw new DbError('23503', `insert or update on table "${table}" violates foreign key constraint "${table}_${col}_fkey"`)
        }
      }
      const pk = PRIMARY_KEY[table]
      if ([...stored, ...inserted].some((r) => pk.every((k) => r[k] === row[k]))) {
        throw new DbError('23505', `duplicate key value violates unique constraint "${table}_pkey"`)
      }
      inserted.push(row)
    }
    stored.push(...inserted)
    const count = this.countWanted ? inserted.length : null
    if (!this.returning) return { data: null, error: null, count, status: 201, statusText: STATUS_TEXT[201] }
    const select = POLICIES[table].select
    if (select && inserted.some((r) => !select(ctx, r))) {
      throw new DbError('42501', `new row violates row-level security policy for table "${table}"`)
    }
    return this.finish(this.shape(ctx, table, inserted, items), count, 201)
  }

  private runUpdate(ctx: Ctx, table: TableName, items: readonly SelectItem[]): PostgrestResponse {
    const policy = POLICIES[table].update
    if (!policy) throw new DbError('42501', `permission denied for table ${table}`)
    if (Object.keys(this.patch).some((k) => !policy.columns.includes(k))) throw new DbError('42501', `permission denied for table ${table}`)
    const select = POLICIES[table].select
    const stored = ctx.doc.tables[table] as unknown as Row[]
    const targets = this.filtered(table, stored.filter((r) => policy.using(ctx, r) && (!select || select(ctx, r))))
    const changes = targets.map((prev) => {
      const next: Row = { ...prev, ...JSON.parse(JSON.stringify(this.patch)) as Row }
      if (policy.check && !policy.check(ctx, next)) throw new DbError('42501', `new row violates row-level security policy for table "${table}"`)
      policy.validate?.(next)
      policy.before?.(ctx, next)
      return { prev, next }
    })
    const prevCopies = changes.map(({ prev }) => JSON.parse(JSON.stringify(prev)) as Row)
    changes.forEach(({ prev, next }, i) => {
      Object.assign(prev, next)
      policy.after?.(ctx, prevCopies[i], prev)
    })
    const updated = changes.map(({ prev }) => prev)
    const count = this.countWanted ? updated.length : null
    if (!this.returning) return { data: null, error: null, count, status: 204, statusText: STATUS_TEXT[204] }
    return this.finish(this.shape(ctx, table, updated, items), count, 200)
  }

  private runDelete(ctx: Ctx, table: TableName, items: readonly SelectItem[]): PostgrestResponse {
    const policy = POLICIES[table].delete
    if (!policy) throw new DbError('42501', `permission denied for table ${table}`)
    const select = POLICIES[table].select
    const stored = ctx.doc.tables[table] as unknown as Row[]
    const targets = this.filtered(table, stored.filter((r) => policy.using(ctx, r) && (!select || select(ctx, r))))
    const shaped = this.returning ? this.shape(ctx, table, targets, items) : null
    if (policy.remove) {
      policy.remove(ctx, targets)
    } else {
      ;(ctx.doc.tables as unknown as Record<string, Row[]>)[table] = stored.filter((r) => !targets.includes(r))
    }
    const count = this.countWanted ? targets.length : null
    if (!this.returning) return { data: null, error: null, count, status: 204, statusText: STATUS_TEXT[204] }
    return this.finish(shaped, count, 200)
  }
}
