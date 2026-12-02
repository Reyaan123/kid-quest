/** Time zone picker sheet: searchable list of IANA zones (DESIGN 14.3 step 2, 14.13). */
import { esc } from '../../../shared/dom'
import { Check, icon } from '../../../shared/icons'
import { openSheet, textField } from '../../../shared/ui'

const MAX_SHOWN = 60

function allZones(): string[] {
  try {
    const fn = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf
    const zones = fn ? fn('timeZone') : []
    return zones.length ? zones : ['UTC']
  } catch {
    return ['UTC']
  }
}

/** "America/New_York" -> "America / New York". */
export const tzLabel = (tz: string): string => tz.replace(/_/g, ' ').replace(/\//g, ' / ')
const label = tzLabel

function rows(zones: string[], current: string): string {
  if (zones.length === 0) return `<p class="t-small ink-2">No time zone matches that. Try a city, like Chicago or London.</p>`
  return (
    `<ul class="list pp-sheet-list" role="list">` +
    zones
      .slice(0, MAX_SHOWN)
      .map(
        (z) =>
          `<li><button type="button" class="list-row list-row--action" data-tz="${esc(z)}"${z === current ? ' aria-current="true"' : ''}>` +
          `<span class="list-row__text"><span class="list-row__title">${esc(label(z))}</span></span>` +
          (z === current ? `<span class="list-row__trail">${icon(Check, { size: 20, label: 'Current' })}</span>` : '') +
          `</button></li>`,
      )
      .join('') +
    `</ul>` +
    (zones.length > MAX_SHOWN ? `<p class="t-small ink-2">Showing ${MAX_SHOWN} of ${zones.length}. Type to narrow the list.</p>` : '')
  )
}

/** Resolves with the picked zone, or null when closed without picking. */
export function pickTimeZone(current: string): Promise<string | null> {
  const zones = allZones()
  const startList = [current, ...zones.filter((z) => z !== current)]
  return new Promise((resolve) => {
    let picked: string | null = null
    const sheet = openSheet({
      title: 'Family time zone',
      wide: true,
      body:
        `<p class="sheet__line">Play hours, bedtime and the daily limit all follow this clock.</p>` +
        textField({ label: 'Search', type: 'search', name: 'tz-search', autocomplete: 'off', placeholder: 'City or region' }) +
        `<div class="pp-tz-results" data-results>${rows(startList, current)}</div>`,
      onClose: () => resolve(picked),
    })
    const input = sheet.body.querySelector<HTMLInputElement>('input[name="tz-search"]')
    const results = sheet.body.querySelector<HTMLElement>('[data-results]')
    input?.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase().replace(/\s+/g, '_')
      const list = q ? zones.filter((z) => z.toLowerCase().includes(q)) : startList
      if (results) results.innerHTML = rows(list, current)
    })
    sheet.body.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-tz]')
      if (!btn) return
      picked = btn.dataset.tz ?? null
      void sheet.close()
    })
  })
}
