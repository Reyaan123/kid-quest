/**
 * Child-app wrappers around the shared jar: the readout says "1 minute" (never "1 minutes"), the
 * accessible name reads as two plain sentences (child critique 9, 30), and the jar chip counts in
 * minutes and seconds only ("61:55", never "1:01:55", child critique 23).
 */
import { esc } from '../shared/dom'
import { jar, jarChip, updateJarChip, type JarBlockOptions } from '../shared/ui'
import { kidClock, minutesText, minutesUnit, wholeMinutes } from './copy'

/** Accessible name for the Home jar: "24 minutes in the jar. You can add up to 60 today." */
export function jarName(balanceMinutes: number, cap: number, withCap: boolean): string {
  const base = `${minutesText(Math.floor(Math.max(0, balanceMinutes)))} in the jar.`
  return withCap ? `${base} You can add up to ${cap} today.` : base
}

export function kidJar(o: JarBlockOptions): string {
  const n = Math.floor(Math.max(0, o.seconds !== undefined ? o.seconds / 60 : o.balance))
  return jar(o)
    .replace('<span class="jar__unit">minutes</span>', `<span class="jar__unit" data-jar-unit>${minutesUnit(n)}</span>`)
    .replace(/(<svg class="jar__svg"[^>]*aria-label=")[^"]*"/, `$1${esc(jarName(o.balance, o.cap, o.withCap === true))}"`)
}

/** Keep the unit word right while a count-up runs. */
export function setJarUnit(root: HTMLElement, minutes: number): void {
  const unit = root.querySelector('[data-jar-unit]')
  if (unit) unit.textContent = minutesUnit(minutes)
}

export function kidJarChip(seconds: number, cap: number): string {
  return jarChip(seconds, cap).replace(/(<span class="jar-chip__clock"[^>]*>)[^<]*(<\/span>)/, `$1${kidClock(seconds)}$2`)
}

export function updateKidJarChip(chipEl: HTMLElement, seconds: number, cap: number): void {
  updateJarChip(chipEl, seconds, cap)
  const clock = chipEl.querySelector('.jar-chip__clock')
  if (clock) clock.textContent = kidClock(seconds)
}

export { wholeMinutes }
