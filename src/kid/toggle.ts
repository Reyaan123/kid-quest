/** Toggle (K7.2, DESIGN 15.10): tap a square to flip it and its neighbours; turn every square off. */
import { find, html } from '../shared/dom'
import { sound } from '../shared/sound'
import { button } from '../shared/ui'
import type { App, Cleanup } from './app'
import { mountFunShell } from './funShell'
import { loadGames, saveGames } from './gameStore'
import { press, solved, toggleBoard, toggleSpec } from './pairsLogic'

const SKIP_AFTER_RESTARTS = 3

function cellLabel(i: number, size: number, on: boolean): string {
  return `Row ${Math.floor(i / size) + 1}, column ${(i % size) + 1}, ${on ? 'on' : 'off'}`
}

export function renderToggle(app: App): Cleanup {
  const childId = app.store.model().childId
  let frozen = false
  const shell = mountFunShell(app, { title: 'Toggle', kind: 'game', ref: 'toggle', idle: true, isActive: () => !frozen })

  const play = (level: number) => {
    const { size } = toggleSpec(level)
    const start = toggleBoard(Math.random, level)
    let board = [...start]
    let taps = 0
    let restarts = 0
    frozen = false
    const view = html(`
      <div class="kid-game">
        <p class="k-small ink-2 tnum">Level ${level} · Turn every square off</p>
        <div class="kid-toggle" style="--size:${size}" role="group" aria-label="Board, ${size} by ${size}">
          ${board.map((on, i) => `<button type="button" class="kid-toggle__cell" data-cell="${i}" aria-pressed="${on}" aria-label="${cellLabel(i, size, on)}"></button>`).join('')}
        </div>
        <div class="btn-row kid-toggle__actions" data-actions>
          ${button({ label: 'Restart', variant: 'secondary', size: 'M', attrs: { 'data-restart': '' } })}
          <span data-skip></span>
        </div>
        <div data-done></div>
      </div>`)
    const cells = [...view.querySelectorAll<HTMLElement>('[data-cell]')]
    const paint = () =>
      cells.forEach((c, i) => {
        const on = board[i] === true
        c.setAttribute('aria-pressed', String(on))
        c.setAttribute('aria-label', cellLabel(i, size, on))
      })
    const next = () => {
      const saved = saveGames(childId, (m) => ({ ...m, toggleLevel: level + 1 }))
      play(saved.toggleLevel)
    }
    const done = () => {
      frozen = true
      sound.play('solved')
      find(view, '[data-actions]').hidden = true
      const panel = find(view, '[data-done]')
      panel.innerHTML = `
        <div class="panel kid-win" role="status">
          <p class="k-h2">Level ${level} done in ${taps} ${taps === 1 ? 'tap' : 'taps'}.</p>
          ${button({ label: 'Next level', variant: 'primary', size: 'L', block: 'phone', attrs: { 'data-next-level': '' } })}
        </div>`
      find(panel, '[data-next-level]').addEventListener('click', next)
    }
    view.addEventListener('click', (e) => {
      const t = e.target as HTMLElement
      shell.poke()
      const cell = t.closest<HTMLElement>('[data-cell]')
      if (cell && !frozen) {
        board = press(board, Number(cell.dataset.cell), size)
        taps += 1
        sound.play('flip')
        paint()
        if (solved(board)) done()
        return
      }
      if (t.closest('[data-restart]')) {
        board = [...start]
        taps = 0
        restarts += 1
        paint()
        if (restarts >= SKIP_AFTER_RESTARTS) {
          const slot = find(view, '[data-skip]')
          if (!slot.firstElementChild) {
            slot.innerHTML = button({ label: 'Skip level', variant: 'quiet', size: 'M', attrs: { 'data-skip-level': '' } })
          }
        }
        return
      }
      if (t.closest('[data-skip-level]')) next()
    })
    shell.body.replaceChildren(view)
  }

  play(loadGames(childId).toggleLevel)
  return () => shell.stop()
}
