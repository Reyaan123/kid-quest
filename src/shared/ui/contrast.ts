/** WCAG 2.x contrast helpers and a tiny tokens.css reader (used by the contrast unit test). */

export type Rgb = readonly [number, number, number]

/** Parse #rgb, #rrggbb or rgb()/rgba() (alpha ignored) into 0-255 channels. */
export function parseColor(value: string): Rgb {
  const v = value.trim().toLowerCase()
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(v)
  if (hex) {
    const h = hex[1] ?? ''
    const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as unknown as Rgb
  }
  const fn = /^rgba?\(([^)]+)\)$/.exec(v)
  if (fn) {
    const parts = (fn[1] ?? '').split(',').map((p) => Number(p.trim()))
    if (parts.length >= 3 && parts.slice(0, 3).every((n) => Number.isFinite(n))) {
      return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0]
    }
  }
  throw new Error(`Unsupported colour: ${value}`)
}

function channel(c: number): number {
  const s = c / 255
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

export function luminance([r, g, b]: Rgb): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

export function contrast(a: string, b: string): number {
  const la = luminance(parseColor(a))
  const lb = luminance(parseColor(b))
  const [hi, lo] = la > lb ? [la, lb] : [lb, la]
  return (hi + 0.05) / (lo + 0.05)
}

/** Read `--name: value;` declarations from the first block whose selector matches exactly. */
export function readBlock(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`Selector not found: ${selector}`)
  const open = css.indexOf('{', start)
  const close = css.indexOf('}', open)
  const body = css.slice(open + 1, close)
  const out: Record<string, string> = {}
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    const [, name, value] = m
    if (name && value) out[name] = value.trim()
  }
  return out
}

/** Resolve `var(--x)` chains against a token map. */
export function resolveToken(tokens: Record<string, string>, name: string, depth = 0): string {
  const raw = tokens[name]
  if (raw === undefined) throw new Error(`Unknown token ${name}`)
  const ref = /^var\((--[\w-]+)\)$/.exec(raw)
  if (!ref?.[1]) return raw
  if (depth > 8) throw new Error(`Token cycle at ${name}`)
  return resolveToken(tokens, ref[1], depth + 1)
}
