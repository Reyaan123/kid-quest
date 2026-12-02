export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.round(value)))
}

/** Plain text only: strips control characters (keeps newlines when asked), trims and caps length. */
export function cleanText(value: unknown, maxLength: number, keepNewlines = false): string {
  if (typeof value !== 'string') return ''
  const pattern = keepNewlines ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g
  return value.replace(pattern, '').trim().slice(0, maxLength)
}
