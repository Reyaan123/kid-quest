/**
 * Toggle (K7.2, DESIGN 15.10, v2): tap a square to flip it and the squares next to it; turn every square
 * off. The rule is written on screen, the first board shows which squares a tap flips, a hint appears
 * after two restarts, and each level shows how few taps it can take (child critique 19). "On" cells
 * use the content palette, never the minutes orange.
 */
import { esc, find, html } from '../shared/dom'
import { icon, Lightbulb, Volume2 } from '../shared/icons'
import { sound } from '../shared/sound'
import { button } from '../shared/ui'
import type { App, Cleanup } from './app'
import { mountFunShell } from './funShell'
import { loadGames, saveGames } from './gameStore'
import { dealToggle, press, pressCells, remainingPresses, solved, toggleSpec } from './pairsLogic'

const HINT_AFTER_RESTARTS = 2
const SKIP_AFTER_RESTARTS = 4
const DEMO_MS = 1400
const HINT_MS = 2400

function cellLabel(i: number, size: number, on: boolean): string {
  return `Row ${Math.floor(i / size) + 1}, column ${(i % size) + 1}, ${on ? 'on' : 'off'}`
}

const tapsText = (n: number): string => (n === 1 ? '1 tap' : `${n} taps`)

const RULE = 'Tap a square. It flips, and so do the squares next to it. Turn every square off.'

/** K-1 hears the rule (child critique N9): a speaker beside it, and it is read once per level. */
function sayRule(): void {
  void import('./speech').then((s) => {
    if (s.canSpeak()) s.speak(RULE)
  })
}

export function renderToggle(app: App): Cleanup {
  const childId = app.store.model().childId
  let frozen = false
  let timers: number[] = []
  const shell = mountFunShell(app, { title: 'Toggle', kind: 'game', ref: 'toggle', idle: true, isActive: () => !frozen })
  const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms))

  const band1 = app.store.model().settings.difficulty === 1
  const play = (level: number) => {
    timers.forEach((t) => window.clearTimeout(t))
    timers = []
    const { size } = toggleSpec(level)
    const deal = dealToggle(Math.random, level)
    const start = [...deal.board]
    let board = [...start]
    let taps: number[] = []
    let restarts = 0
    frozen = false
    const view = html(`
      <div class="kid-game kid-toggle-game">
        <div class="kid-game__head">
          <p class="kid-game__level">Level ${level}</p>
          <div class="kid-game__rule-row">
            <p class="kid-game__rule">${RULE}</p>
            ${band1 ? `<button type="button" class="kid-say kid-game__say" data-say-rule aria-label="Hear the rule">${icon(Volume2, { size: 22 })}</button>` : ''}
          </div>
          <p class="kid-game__score tnum" data-score>Taps 0 · Try it in ${tapsText(deal.solution.length)}</p>
        </div>
        <div class="kid-toggle" style="--size:${size}" role="group" aria-label="Board, ${size} by ${size}">
          ${board.map((on, i) => `<button type="button" class="kid-toggle__cell" data-cell="${i}" aria-pressed="${on}" aria-label="${cellLabel(i, size, on)}"></button>`).join('')}
        </div>
        <div class="btn-row kid-toggle__actions" data-actions>
          ${button({ label: 'Restart', variant: 'gray', size: 'M', attrs: { 'data-restart': '' } })}
          <span data-hint-slot></span>
          <span data-skip></span>
        </div>
        <div class="kid-game__done" data-done></div>
      </div>`)
    const cells = [...view.querySelectorAll<HTMLElement>('[data-cell]')]
    const score = find(view, '[data-score]')
    const paint = () => {
      cells.forEach((c, i) => {
        const on = board[i] === true
        c.setAttribute('aria-pressed', String(on))
        c.setAttribute('aria-label', cellLabel(i, size, on))
      })
      score.textContent = `Taps ${taps.length} · Try it in ${tapsText(deal.solution.length)}`
    }
    const flash = (indices: readonly number[], cls: string, ms: number) => {
      indices.forEach((k) => cells[k]?.classList.add(cls))
      later(() => indices.forEach((k) => cells[k]?.classList.remove(cls)), ms)
    }
    const next = () => {
      const saved = saveGames(childId, (g) => ({ ...g, toggleLevel: level + 1 }))
      play(saved.toggleLevel)
    }
    const done = () => {
      frozen = true
      sound.play('solved')
      find(view, '[data-actions]').hidden = true
      const best = taps.length <= deal.solution.length
      const panel = find(view, '[data-done]')
      panel.innerHTML = `
        <div class="kid-card kid-win" role="status">
          <p class="kid-win__title">Level ${level} done in ${esc(tapsText(taps.length))}</p>
          <p class="kid-win__line">${best ? 'That’s the fewest taps.' : `It can be done in ${esc(tapsText(deal.solution.length))}.`}</p>
          ${button({ label: 'Next level', variant: 'primary', size: 'L', block: true, attrs: { 'data-next-level': '' } })}
        </div>`
      find(panel, '[data-next-level]').addEventListener('click', next)
    }
    const showHint = () => {
      const need = remainingPresses(deal.solution, taps)
      const cell = need[0]
      if (cell === undefined) return
      flash([cell], 'is-hint', HINT_MS)
      cells[cell]?.focus({ preventScroll: true })
    }
    view.addEventListener('click', (e) => {
      const t = e.target as HTMLElement
      shell.poke()
      const cell = t.closest<HTMLElement>('[data-cell]')
      if (cell && !frozen) {
        const i = Number(cell.dataset.cell)
        board = press(board, i, size)
        taps = [...taps, i]
        sound.play('flip')
        paint()
        flash(pressCells(i, size), 'is-flipped', 260)
        if (solved(board)) done()
        return
      }
      if (t.closest('[data-say-rule]')) return sayRule()
      if (t.closest('[data-hint]')) return showHint()
      if (t.closest('[data-restart]')) {
        board = [...start]
        taps = []
        restarts += 1
        paint()
        if (restarts >= HINT_AFTER_RESTARTS) {
          const slot = find(view, '[data-hint-slot]')
          if (!slot.firstElementChild) slot.innerHTML = button({ label: 'Hint', variant: 'secondary', size: 'M', icon: Lightbulb, attrs: { 'data-hint': '' } })
        }
        if (restarts >= SKIP_AFTER_RESTARTS) {
          const slot = find(view, '[data-skip]')
          if (!slot.firstElementChild) slot.innerHTML = button({ label: 'Skip level', variant: 'quiet', size: 'M', attrs: { 'data-skip-level': '' } })
        }
        return
      }
      if (t.closest('[data-skip-level]')) next()
    })
    shell.body.replaceChildren(view)
    if (band1) later(sayRule, 300)
    // First level: show once which squares a tap flips (the middle one and its neighbours).
    if (level === 1) {
      const middle = Math.floor((size * size) / 2)
      later(() => flash(pressCells(middle, size), 'is-demo', DEMO_MS), 400)
    }
  }

  play(loadGames(childId).toggleLevel)
  return () => {
    timers.forEach((t) => window.clearTimeout(t))
    shell.stop()
  }
}
