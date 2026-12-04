/**
 * Onboarding step 3 (critique B3): "Pick videos {name} can watch". The band's curated videos are
 * shown with the defaults already ticked; one tap adds or removes. Saved on Continue.
 */
import { esc } from '../../shared/dom'
import { button, setBusy } from '../../shared/ui'
import type { Scope } from '../app/scope'
import type { Session } from '../app/session'
import * as api from '../data/api'
import type { ChildRecord, Video } from '../lib/model'
import { BAND_NAMES } from '../lib/rules'
import { LIBRARY, MAX_VIDEOS, defaultVideos } from '../lib/videos'
import { frame, saveProgress, showStepError } from './onboarding'
import { setCard, videoCard } from './parts/videoCard'

export function mountStepVideos(host: HTMLElement, session: Session, child: ChildRecord, scope: Scope): void {
  const band = child.rules.difficulty
  const offered = LIBRARY.filter((v) => v.bands.includes(band))
  const start: Video[] = child.videos.length ? [...child.videos] : defaultVideos(band)
  let chosen = new Map(start.map((v) => [v.id, v]))

  const names = [...new Set(offered.map((v) => v.channel).filter((c): c is string => Boolean(c)))].slice(0, 3)
  const channels = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? 'SciShow Kids')
  const countLine = () => `${chosen.size} picked · ${child.nickname} can only watch these`
  const body =
    `<p class="pp-onb__help">Short videos for grades ${esc(BAND_NAMES[band])} from channels like ${esc(channels)}. The checked ones are a good start.</p>` +
    `<p class="section-label pp-onb__count" data-count aria-live="polite">${esc(countLine())}</p>` +
    `<ul class="pp-vgrid" role="list">${offered.map((v) => videoCard(v, chosen.has(v.id))).join('')}</ul>` +
    `<p class="section-footer pp-onb__foot">You can add more, or paste any YouTube link, from ${esc(child.nickname)}’s Videos page later.</p>`
  const bar = `<p class="pp-onb__error" role="alert" hidden></p>` + button({ label: 'Continue', variant: 'primary', size: 'L', block: true, attrs: { 'data-continue': '' } })
  host.innerHTML = frame(3, `Pick videos ${child.nickname} can watch`, body, bar)

  scope.listen(host, 'click', async (e) => {
    const t = e.target as HTMLElement
    const tile = t.closest<HTMLElement>('[data-lib]')
    if (tile) {
      const id = tile.dataset.lib ?? ''
      const item = offered.find((v) => v.id === id)
      if (!item) return
      const next = new Map(chosen)
      if (next.has(id)) next.delete(id)
      else if (next.size < MAX_VIDEOS) next.set(id, { id, title: item.title })
      chosen = next
      setCard(tile, chosen.has(id))
      const count = host.querySelector('[data-count]')
      if (count) count.textContent = countLine()
      return
    }
    const go = t.closest<HTMLElement>('[data-continue]')
    if (!go || go.getAttribute('aria-busy') === 'true') return
    // Keep the library order so the Play tab reads the same as this grid.
    const list = [...offered.filter((v) => chosen.has(v.id)).map((v) => ({ id: v.id, title: v.title })), ...[...chosen.values()].filter((v) => !offered.some((o) => o.id === v.id))]
    setBusy(go, true)
    const r = await api.updateChild(child.id, { videos: list })
    if (scope.dead) return
    setBusy(go, false)
    if (!r.ok) {
      showStepError(host, r.code === 'network' ? r.error : 'Couldn’t save the videos. Try again.')
      return
    }
    saveProgress(session.userId, { childId: child.id, step: 4 })
    session.go('#onboarding/4')
  })
}
