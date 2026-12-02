/** Parse and apply PostgREST `select=` strings: columns, aliases, casts, JSON paths and embedded relations. */
import type { Ctx } from './access'
import { POLICIES, type Row } from './policies'
import { COLUMNS, formatRow, RELATIONS } from './schema'
import { DbError, type TableName } from './types'

export type SelectItem =
  | { readonly kind: 'star' }
  | { readonly kind: 'column'; readonly alias: string; readonly column: string; readonly path: readonly string[] }
  | { readonly kind: 'count'; readonly alias: string }
  | { readonly kind: 'embed'; readonly alias: string; readonly name: string; readonly inner: boolean; readonly items: readonly SelectItem[] }

function splitTop(s: string): string[] {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of s) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) {
      out.push(cur)
      cur = ''
    } else {
      cur += ch
    }
  }
  if (depth !== 0) throw new DbError('PGRST100', `"failed to parse select parameter (${s})"`)
  out.push(cur)
  return out.map((x) => x.trim()).filter((x) => x.length > 0)
}

export function parseSelect(s: string): SelectItem[] {
  const text = s.replace(/\s+/g, ' ').trim() || '*'
  return splitTop(text).map((raw): SelectItem => {
    if (raw === '*') return { kind: 'star' }
    const open = raw.indexOf('(')
    const head = (open >= 0 ? raw.slice(0, open) : raw).trim()
    const [aliasPart, namePart] = head.includes(':') && !head.includes('::') ? head.split(':') : [null, head]
    if (open >= 0) {
      if (!raw.endsWith(')')) throw new DbError('PGRST100', `failed to parse select parameter (${s})`)
      const [name, hint] = (namePart ?? '').trim().split('!')
      const inner = raw.slice(open + 1, -1)
      return {
        kind: 'embed', alias: (aliasPart ?? name).trim(), name: name.trim(), inner: hint?.trim() === 'inner',
        items: inner.trim() === '' ? [{ kind: 'star' }] : parseSelect(inner),
      }
    }
    const noCast = (namePart ?? '').split('::')[0].trim()
    if (noCast === 'count' || noCast === 'count()') return { kind: 'count', alias: aliasPart?.trim() ?? 'count' }
    const [column, ...path] = noCast.split(/->>?/)
    const alias = aliasPart?.trim() ?? (path.length > 0 ? path[path.length - 1] : column)
    return { kind: 'column', alias, column: column.trim(), path: path.map((p) => p.trim()) }
  })
}

export function assertColumn(table: TableName, column: string): void {
  if (!COLUMNS[table].includes(column)) throw new DbError('42703', `column ${table}.${column} does not exist`)
}

export function visibleRows(ctx: Ctx, table: TableName): Row[] {
  const select = POLICIES[table].select
  if (!select) throw new DbError('42501', `permission denied for table ${table}`)
  return (ctx.doc.tables[table] as unknown as Row[]).filter((r) => select(ctx, r))
}

function resolveRelation(table: TableName, name: string) {
  const rel = RELATIONS[table]?.[name]
  if (!rel) {
    throw new DbError('PGRST200', `Could not find a relationship between '${table}' and '${name}' in the schema cache`)
  }
  return rel
}

export interface EmbedOptions {
  readonly order?: (path: string, rows: Row[]) => Row[]
}

/** Project one row through the select items (embedded relations resolved with the caller's RLS). */
export function project(ctx: Ctx, table: TableName, row: Row, items: readonly SelectItem[], opts: EmbedOptions = {}, path = ''): Row | null {
  const formatted = formatRow(table, row)
  const out: Row = {}
  for (const item of items) {
    if (item.kind === 'star') {
      Object.assign(out, formatted)
    } else if (item.kind === 'column') {
      assertColumn(table, item.column)
      let v: unknown = formatted[item.column]
      for (const key of item.path) v = v !== null && typeof v === 'object' ? (v as Record<string, unknown>)[key] ?? null : null
      out[item.alias] = v
    } else if (item.kind === 'count') {
      throw new DbError('PGRST100', 'count() is only supported inside an embedded resource in the demo')
    } else {
      const rel = resolveRelation(table, item.name)
      const target = visibleRows(ctx, rel.target).filter((r) => r[rel.foreign] === row[rel.local] && row[rel.local] !== null)
      const childPath = path ? `${path}.${item.alias}` : item.alias
      if (item.items.length === 1 && item.items[0].kind === 'count') {
        out[item.alias] = rel.kind === 'many' ? [{ [item.items[0].alias]: target.length }] : { count: target.length }
        if (item.inner && target.length === 0) return null
        continue
      }
      const projected = (opts.order ? opts.order(childPath, target) : target)
        .map((r) => project(ctx, rel.target, r, item.items, opts, childPath))
        .filter((r): r is Row => r !== null)
      if (rel.kind === 'one') {
        out[item.alias] = projected[0] ?? null
        if (item.inner && projected.length === 0) return null
      } else {
        out[item.alias] = projected
        if (item.inner && projected.length === 0) return null
      }
    }
  }
  return out
}
