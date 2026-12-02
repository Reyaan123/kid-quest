/** Pairs (K7.1, DESIGN 15.9): a memory game with lucide glyphs on subject tints. Best score kept locally. */
import { find, html } from '../shared/dom'
import { Circle, Hexagon, icon, Leaf, Moon, Square, Star, Sun, Triangle, type IconNode } from '../shared/icons'
import { sound } from '../shared/sound'
import { button, jarGlyph } from '../shared/ui'
import type { App, Cleanup } from './app'
import { mountFunShell } from './funShell'
import { loadGames, saveGames } from './gameStore'
import { dealPairs, pairsSize } from './pairsLogic'

const FLIP_BACK_MS = 800

interface Face {
  readonly glyph: IconNode
  readonly tone: 'math' | 'words' | 'reading' | 'logic'
  readonly name: string
}

const FACES: readonly Face[] = [
  { glyph: Star, tone: 'math', name: 'blue star' },
  { glyph: Leaf, tone: 'words', name: 'green leaf' },
  { glyph: Moon, tone: 'reading', name: 'orange moon' },
  { glyph: Triangle, tone: 'logic', name: 'purple triangle' },
  { glyph: Sun, tone: 'reading', name: 'orange sun' },
  { glyph: Square, tone: 'math', name: 'blue square' },
  { glyph: Circle, tone: 'words', name: 'green circle' },
  { glyph: Hexagon, tone: 'logic', name: 'purple hexagon' },
]

function cardMarkup(face: number, i: number): string {
  const f = FACES[face] as Face
  return `
    <button type="button" class="kid-card" data-card="${i}" data-face="${face}" aria-label="Card ${i + 1}, face down">
      <span class="kid-card__back" aria-hidden="true">${jarGlyph(0, 20)}</span>
      <span class="kid-card__front kid-card__front--${f.tone}" aria-hidden="true">${icon(f.glyph, { size: 32 })}</span>
    </button>`
}

export function renderPairs(app: App): Cleanup {
  const childId = app.store.model().childId
  const size = pairsSize(app.store.model().settings.difficulty)
  let frozen = false
  const shell = mountFunShell(app, {
    title: 'Pairs',
    kind: 'game',
    ref: 'pairs',
    idle: true,
    isActive: () => !frozen,
    onSuspend: () => undefined,
  })
  let timer = 0

  const deal = () => {
    window.clearTimeout(timer)
    frozen = false
    const faces = dealPairs(Math.random, size.pairs)
    let open: HTMLElement[] = []
    let moves = 0
    let matched = 0
    const best = () => loadGames(childId).pairsBest[size.key]
    const board = html(`
      <div class="kid-game">
        <p class="k-small ink-2 tnum" data-moves>Moves 0${best() ? ` · Best ${best()}` : ''}</p>
        <div class="kid-cards" style="--cols:${size.cols}">${faces.map(cardMarkup).join('')}</div>
        <div data-win></div>
      </div>`)
    const movesEl = find(board, '[data-moves]')
    const showFace = (card: HTMLElement, up: boolean) => {
      const face = FACES[Number(card.dataset.face)] as Face
      card.classList.toggle('is-up', up)
      card.setAttribute('aria-label', `Card ${Number(card.dataset.card) + 1}, ${up ? face.name : 'face down'}`)
    }
    const win = () => {
      const previous = best()
      const isBest = !previous || moves < previous
      if (isBest) saveGames(childId, (m) => ({ ...m, pairsBest: { ...m.pairsBest, [size.key]: moves } }))
      sound.play('solved')
      frozen = true
      const panel = find(board, '[data-win]')
      panel.innerHTML = `
        <div class="panel kid-win" role="status">
          <p class="k-h2">All pairs in ${moves} moves.${isBest && previous ? ' New best.' : ''}</p>
          ${button({ label: 'Play again', variant: 'primary', size: 'L', block: 'phone', attrs: { 'data-again': '' } })}
        </div>`
      find(panel, '[data-again]').addEventListener('click', deal)
    }
    board.addEventListener('click', (e) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>('[data-card]')
      shell.poke()
      if (!card || open.length === 2 || card.classList.contains('is-up') || card.getAttribute('aria-disabled') === 'true') return
      sound.play('flip')
      showFace(card, true)
      open = [...open, card]
      if (open.length < 2) return
      moves += 1
      movesEl.textContent = `Moves ${moves}${best() ? ` · Best ${best()}` : ''}`
      const [a, b] = open as [HTMLElement, HTMLElement]
      if (a.dataset.face === b.dataset.face) {
        for (const c of [a, b]) {
          c.classList.add('is-matched')
          c.setAttribute('aria-disabled', 'true')
        }
        open = []
        matched += 1
        sound.play('match')
        if (matched === size.pairs) win()
        return
      }
      timer = window.setTimeout(() => {
        showFace(a, false)
        showFace(b, false)
        open = []
      }, FLIP_BACK_MS)
    })
    shell.body.replaceChildren(board)
  }

  deal()
  return () => {
    window.clearTimeout(timer)
    shell.stop()
  }
}

