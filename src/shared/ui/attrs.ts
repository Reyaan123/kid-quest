import { esc } from '../dom'

export type AttrValue = string | number | boolean | null | undefined
export type Attrs = Record<string, AttrValue>

const NAME = /^[a-zA-Z_:][\w:.-]*$/
/** Event-handler attributes are never set from markup helpers (bind behaviour in TS instead). */
const HANDLER = /^on/i
const URL_ATTRS = new Set(['href', 'src', 'action', 'formaction', 'xlink:href'])
/** Allowed URL forms: relative, hash, query, http(s), mailto, tel. Script/data URLs are dropped. */
const SAFE_URL = /^(?:[#/?.]|https?:|mailto:|tel:|[^:]*$)/i

export function isSafeUrl(value: string): boolean {
  // Strip whitespace and control characters browsers ignore inside schemes (java\tscript:).
  return SAFE_URL.test(value.replace(/[\u0000-\u0020]/g, ''))
}

/**
 * Serialise attributes safely: values are escaped, `false`/`null`/`undefined` are dropped,
 * `true` renders a bare attribute. Unsafe names, on* handlers and script/data URLs are dropped.
 */
export function attrs(map: Attrs = {}): string {
  const out: string[] = []
  for (const [name, value] of Object.entries(map)) {
    if (!NAME.test(name) || HANDLER.test(name) || value === false || value === null || value === undefined) continue
    if (URL_ATTRS.has(name.toLowerCase()) && !isSafeUrl(String(value))) continue
    out.push(value === true ? name : `${name}="${esc(value)}"`)
  }
  return out.length ? ` ${out.join(' ')}` : ''
}

/** Join class names, skipping falsy entries. */
export function cx(...names: Array<string | false | null | undefined>): string {
  return names.filter(Boolean).join(' ')
}

let counter = 0
/** Unique ids for label/description wiring within a page. */
export function uid(prefix = 'mj'): string {
  counter += 1
  return `${prefix}-${counter.toString(36)}`
}

/** Plural-free number formatting used across components: tabular digits, U+2212 minus. */
export function num(value: number): string {
  return value < 0 ? `−${Math.abs(value)}` : String(value)
}

/** Which app's metrics apply (from <html data-app>). Defaults to parent outside a browser. */
export function isKidApp(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.app === 'kid'
}
