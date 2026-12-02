import { shuffle } from '../logic/questions'
import { icon, type IconName } from '../shared/art'
import { find, html } from '../shared/dom'
import type { App, Cleanup, GameName } from './app'
import { starSolid } from './kidArt'
import { mountFunShell } from './funShell'

const BUBBLE_EVERY_MS = 650
const MAX_BUBBLES = 14
const GOLD_CHANCE = 0.08
const BUBBLE_TONES = ['blue', 'green', 'orange', 'purple'] as const
const MEMORY_FACES: readonly IconName[] = ['star', 'book', 'clock', 'bubble', 'puzzle', 'calc']
const MEMORY_PAIRS = MEMORY_FACES.length
const FLIP_BACK_MS = 800
const POP_MS = 220

export function renderGame(app: App, game: GameName): Cleanup {
  return game === 'bubbles' ? renderBubbles(app) : renderMemory(app)
}

function renderBubbles(app: App): Cleanup {
  const shell = mountFunShell(app, { title: 'Bubble Pop', isActive: () => true })
  let score = 0
  const board = html(`
    <div class="bubble-game">
      <p class="game-score">Popped <b data-score>0</b></p>
      <div class="bubble-sky" aria-label="Tap the bubbles"></div>
    </div>`)
  const sky = find(board, '.bubble-sky')
  const scoreEl = find(board, '[data-score]')
  shell.body.append(board)

  const spawn = () => {
    if (sky.childElementCount >= MAX_BUBBLES) return
    const gold = Math.random() < GOLD_CHANCE
    const tone = BUBBLE_TONES[Math.floor(Math.random() * BUBBLE_TONES.length)]
    const size = 54 + Math.random() * 56
    const bubble = document.createElement('button')
    bubble.className = `bubble ${gold ? 'bubble--gold' : `bubble--${tone}`}`
    bubble.setAttribute('aria-label', gold ? 'Golden bubble' : 'Bubble')
    bubble.style.width = bubble.style.height = `${size}px`
    bubble.style.left = `${Math.random() * 88}%`
    bubble.style.animationDuration = `${5 + Math.random() * 4}s`
    if (gold) bubble.innerHTML = starSolid(Math.round(size * 0.5))
    bubble.addEventListener('animationend', (e) => e.animationName === 'float-up' && bubble.remove())
    bubble.addEventListener('pointerdown', () => {
      if (bubble.classList.contains('is-popped')) return
      bubble.classList.add('is-popped')
      score += gold ? 5 : 1
      scoreEl.textContent = String(score)
      window.setTimeout(() => bubble.remove(), POP_MS)
    })
    sky.append(bubble)
  }

  spawn()
  const timer = window.setInterval(spawn, BUBBLE_EVERY_MS)
  return () => {
    window.clearInterval(timer)
    shell.stop()
  }
}

function renderMemory(app: App): Cleanup {
  const shell = mountFunShell(app, { title: 'Memory Match', isActive: () => true })
  let flipTimer = 0

  const deal = () => {
    window.clearTimeout(flipTimer)
    const faces = shuffle(Math.random, MEMORY_FACES).slice(0, MEMORY_PAIRS)
    const cards = shuffle(Math.random, [...faces, ...faces])
    let open: HTMLButtonElement[] = []
    let moves = 0
    let matched = 0

    const board = html(`
      <div class="memory-game">
        <p class="game-score">Moves <b data-moves>0</b></p>
        <div class="memory-grid">
          ${cards
            .map(
              (face, i) => `
            <button class="mem-card" data-face="${face}" aria-label="Card ${i + 1}">
              <span class="mem-inner"><span class="mem-back">${icon('star', 26)}</span><span class="mem-front mem-f-${face}">${icon(face, 40)}</span></span>
            </button>`,
            )
            .join('')}
        </div>
      </div>`)
    const movesEl = find(board, '[data-moves]')

    board.querySelectorAll<HTMLButtonElement>('.mem-card').forEach((card) => {
      card.addEventListener('click', () => {
        if (open.length === 2 || card.classList.contains('is-open') || card.classList.contains('is-matched')) return
        card.classList.add('is-open')
        open = [...open, card]
        if (open.length < 2) return
        moves++
        movesEl.textContent = String(moves)
        const [a, b] = open as [HTMLButtonElement, HTMLButtonElement]
        if (a.dataset.face === b.dataset.face) {
          a.classList.add('is-matched')
          b.classList.add('is-matched')
          open = []
          matched++
          if (matched === MEMORY_PAIRS) win(moves)
          return
        }
        flipTimer = window.setTimeout(() => {
          a.classList.remove('is-open')
          b.classList.remove('is-open')
          open = []
        }, FLIP_BACK_MS)
      })
    })
    shell.body.replaceChildren(board)
  }

  const win = (moves: number) => {
    const card = html(`
      <div class="card win-banner pop-in center">
        <h2>You matched them all</h2>
        <p class="muted">Finished in ${moves} moves. Nice memory.</p>
        <button class="btn btn--primary" data-again>Play again</button>
      </div>`)
    find(card, '[data-again]').addEventListener('click', deal)
    shell.body.append(card)
  }

  deal()
  return () => {
    window.clearTimeout(flipTimer)
    shell.stop()
  }
}
