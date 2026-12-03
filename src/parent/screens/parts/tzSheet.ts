/**
 * Time zone picker (DESIGN 14.3 step 2, 14.13; critique visual 39): a "Suggested" group with
 * friendly names ("Eastern Time · New York") and UTC offsets, then a search over every zone.
 */
import { esc } from '../../../shared/dom'
import { Check, icon } from '../../../shared/icons'
import { openSheet, sectionLabel, textField } from '../../../shared/ui'

const MAX_SHOWN = 50
const COMMON = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Phoenix', 'America/Anchorage', 'Pacific/Honolulu', 'Europe/London', 'America/Toronto', 'Australia/Sydney']

function allZones(): string[] {
  try {
    const fn = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf
    const zones = fn ? fn('timeZone') : []
    return zones.length ? zones : ['UTC']
  } catch {
    return ['UTC']
  }
}

const city = (tz: string): string => (tz.split('/').pop() ?? tz).replace(/_/g, ' ')

function zonePart(tz: string, style: 'longGeneric' | 'shortOffset'): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: style }).formatToParts(new Date())
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? ''
  } catch {
    return ''
  }
}

/** "Eastern Time · New York"; falls back to the city alone. */
export function tzFriendly(tz: string): string {
  const name = zonePart(tz, 'longGeneric')
  const c = city(tz)
  return name && !/^GMT/.test(name) && name !== c ? `${name} · ${c}` : c
}

/** Kept for callers that show the zone in a sentence. */
export const tzLabel = tzFriendly

function row(z: string, current: string): string {
  const offset = zonePart(z, 'shortOffset').replace('GMT', 'UTC')
  return (
    `<li><button type="button" class="list-row list-row--action" data-tz="${esc(z)}"${z === current ? ' aria-current="true"' : ''}>` +
    `<span class="list-row__main"><span class="list-row__text"><span class="list-row__title">${esc(tzFriendly(z))}</span><span class="list-row__sub">${esc(offset)}</span></span>` +
    (z === current ? `<span class="list-row__trail pp-select__check">${icon(Check, { size: 20, label: 'Current' })}</span>` : '') +
    `</span></button></li>`
  )
}

function rows(zones: string[], current: string): string {
  if (zones.length === 0) return `<p class="section-footer">No time zone matches that. Try a city, like Chicago or London.</p>`
  const more = zones.length > MAX_SHOWN ? `<p class="section-footer">Showing ${MAX_SHOWN} of ${zones.length}. Type to narrow the list.</p>` : ''
  return `<ul class="list" role="list">${zones.slice(0, MAX_SHOWN).map((z) => row(z, current)).join('')}</ul>${more}`
}

function suggested(current: string, zones: readonly string[]): string[] {
  const device = Intl.DateTimeFormat().resolvedOptions().timeZone
  return [...new Set([current, device, ...COMMON])].filter((z) => z && zones.includes(z))
}

/** Resolves with the picked zone, or null when closed without picking. */
export function pickTimeZone(current: string): Promise<string | null> {
  const zones = allZones()
  const start = `${sectionLabel('Suggested')}${rows(suggested(current, zones), current)}`
  return new Promise((resolve) => {
    let picked: string | null = null
    const sheet = openSheet({
      title: 'Family time zone',
      wide: true,
      body:
        `<p class="sheet__line">Play hours, bedtime and the daily limit all follow this clock.</p>` +
        textField({ label: 'Search', type: 'search', name: 'tz-search', autocomplete: 'off', placeholder: 'City, like Chicago' }) +
        `<div class="pp-tz-results" data-results>${start}</div>`,
      onClose: () => resolve(picked),
    })
    const input = sheet.body.querySelector<HTMLInputElement>('input[name="tz-search"]')
    const results = sheet.body.querySelector<HTMLElement>('[data-results]')
    input?.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase()
      if (!results) return
      if (!q) {
        results.innerHTML = start
        return
      }
      const found = zones.filter((z) => z.toLowerCase().replace(/_/g, ' ').includes(q) || tzFriendly(z).toLowerCase().includes(q))
      results.innerHTML = rows(found, current)
    })
    sheet.body.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-tz]')
      if (!btn) return
      picked = btn.dataset.tz ?? null
      void sheet.close()
    })
  })
}
