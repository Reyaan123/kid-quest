/**
 * Spoken forms for "Read to me" and screen readers (DESIGN 16.6): "52 − 17 = ?" becomes
 * "52 minus 17 equals what?".
 */
const DENOMINATORS: Readonly<Record<number, [string, string]>> = {
  2: ['half', 'halves'],
  3: ['third', 'thirds'],
  4: ['fourth', 'fourths'],
  5: ['fifth', 'fifths'],
  6: ['sixth', 'sixths'],
  8: ['eighth', 'eighths'],
  10: ['tenth', 'tenths'],
  12: ['twelfth', 'twelfths'],
}

function fraction(n: number, d: number): string {
  const name = DENOMINATORS[d]
  if (!name) return `${n} over ${d}`
  return n === 1 ? `1 ${name[0]}` : `${n} ${name[1]}`
}

export function spokenMath(text: string): string {
  return text
    .replace(/(\d+)\/(\d+)/g, (_, n: string, d: string) => fraction(Number(n), Number(d)))
    .replace(/\s*−\s*/g, ' minus ')
    .replace(/\s*×\s*/g, ' times ')
    .replace(/\s*÷\s*/g, ' divided by ')
    .replace(/\s*=\s*\?/g, ' equals what?')
    .replace(/\s*=\s*/g, ' equals ')
    .replace(/\+\s*\?/g, 'plus what')
    .replace(/\s*\+\s*/g, ' plus ')
    .replace(/,\s*\?$/, ', what comes next?')
    .replace(/\s{2,}/g, ' ')
    .trim()
}
