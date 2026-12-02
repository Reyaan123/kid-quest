/**
 * `channel(name).on('postgres_changes', {...}, cb).subscribe()` over the demo store's change feed. Each delivery
 * is checked against the subscriber's row-level security, so a kid tab never sees another child's rows.
 */
import type { Ctx } from './access'
import { POLICIES } from './policies'
import { formatRow } from './schema'
import type { RowChange } from './store'
import type { TableName } from './types'

export interface ChangeFilter {
  readonly event: '*' | 'INSERT' | 'UPDATE' | 'DELETE'
  readonly schema?: string
  readonly table?: string
  readonly filter?: string
}

export interface ChangePayload {
  readonly schema: 'public'
  readonly table: string
  readonly commit_timestamp: string
  readonly eventType: 'INSERT' | 'UPDATE' | 'DELETE'
  readonly new: Record<string, unknown>
  readonly old: Record<string, unknown>
  readonly errors: null
}

type Status = 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED'

/** Evaluate an RLS check for this tab's session against the current document. */
export type Visibility = (fn: (ctx: Ctx) => boolean) => boolean

interface Binding {
  readonly filter: ChangeFilter
  readonly callback: (payload: ChangePayload) => void
}

function parseFilter(filter: string | undefined): ((row: Record<string, unknown>) => boolean) | null {
  if (!filter) return null
  const m = /^([a-z_]+)=(eq|neq|lt|lte|gt|gte|in)\.(.*)$/.exec(filter)
  if (!m) return () => false
  const [, column, op, raw] = m
  const values = op === 'in' ? raw.replace(/^\(|\)$/g, '').split(',').map((s) => s.trim()) : [raw]
  return (row) => {
    if (!(column in row)) return true // DELETE payloads carry only the primary key: they cannot be filtered
    const v = String(row[column])
    switch (op) {
      case 'eq': return v === raw
      case 'neq': return v !== raw
      case 'in': return values.includes(v)
      case 'lt': return v < raw
      case 'lte': return v <= raw
      case 'gt': return v > raw
      default: return v >= raw
    }
  }
}

export class DemoChannel {
  readonly topic: string
  state: 'closed' | 'joined' = 'closed'
  private readonly bindings: Binding[] = []
  private readonly visible: Visibility
  private readonly listen: (cb: (changes: readonly RowChange[]) => void) => () => void
  private stop: (() => void) | null = null

  constructor(name: string, visible: Visibility, listen: (cb: (changes: readonly RowChange[]) => void) => () => void) {
    this.topic = `realtime:${name}`
    this.visible = visible
    this.listen = listen
  }

  on(type: string, filter: ChangeFilter, callback: (payload: ChangePayload) => void): this {
    // Broadcast and presence are not used by the apps; they are accepted and never fire.
    if (type === 'postgres_changes') this.bindings.push({ filter, callback })
    return this
  }

  subscribe(callback?: (status: Status, err?: Error) => void): this {
    if (this.state !== 'joined') {
      this.state = 'joined'
      this.stop = this.listen((changes) => this.deliver(changes))
    }
    setTimeout(() => callback?.('SUBSCRIBED'), 0)
    return this
  }

  unsubscribe(): Promise<'ok'> {
    this.stop?.()
    this.stop = null
    this.state = 'closed'
    return Promise.resolve('ok')
  }

  private deliver(changes: readonly RowChange[]): void {
    if (this.state !== 'joined') return
    for (const change of changes) {
      for (const b of this.bindings) {
        if (b.filter.table && b.filter.table !== change.table) continue
        if (b.filter.schema && b.filter.schema !== 'public' && b.filter.schema !== '*') continue
        if (b.filter.event !== '*' && b.filter.event !== change.eventType) continue
        const row = change.eventType === 'DELETE' ? change.old : change.new
        const pass = parseFilter(b.filter.filter)
        if (pass && !pass(row)) continue
        if (change.eventType !== 'DELETE' && !this.canSee(change.table, change.new)) continue
        b.callback({
          schema: 'public', table: change.table, commit_timestamp: change.commit_timestamp, eventType: change.eventType,
          new: change.eventType === 'DELETE' ? {} : formatRow(change.table, change.new),
          old: change.old, errors: null,
        })
      }
    }
  }

  private canSee(table: TableName, row: Record<string, unknown>): boolean {
    const select = POLICIES[table].select
    return select !== undefined && this.visible((ctx) => select(ctx, row))
  }
}
