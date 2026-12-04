/**
 * Pairs (K7.1, DESIGN 15.9, v2): a memory game. Card backs are solid content-palette tiles with the
 * ring mark (never blank form-like boxes, visual critique 30); faces are white with a 40 px glyph in the
 * --play-* palette. Three board sizes with a best score each (child critique 20).
 */
import { esc, find, html } from '../shared/dom'
import { BookOpen, Circle, Clock, Eye, Hand, Hexagon, icon, Leaf, Lightbulb, Moon, School, Shapes, Square, Star, Sun, Triangle, type IconNode } from '../shared/icons'
import { sound } from '../shared/sound'
import { bindRadioGroup, button, jarGlyph, segmented } from '../shared/ui'
import type { App, Cleanup } from './app'
import { mountFunShell } from './funShell'
import { loadGames, saveGames } from './gameStore'
import { dealPairs, pairsSizes, type PairsSize } from './pairsLogic'

const FLIP_BACK_MS = 800

type Tone = 'teal' | 'pink' | 'slate' | 'purple'

interface Face {
  readonly glyph: IconNode
  readonly tone: Tone
  readonly name: string
}

/** Each tone is named for the colour it really is (visual critique 20: the teal face was called "blue"). */
const TONE_WORD: Record<Tone, string> = { teal: 'teal', pink: 'pink', slate: 'gray', purple: 'purple' }
const GLYPHS: readonly [IconNode, string][] = [
  [Star, 'star'],
  [Leaf, 'leaf'],
  [Moon, 'moon'],
  [Sun, 'sun'],
  [Triangle, 'triangle'],
  [Square, 'square'],
  [Circle, 'circle'],
  [Hexagon, 'hexagon'],
  [Lightbulb, 'light bulb'],
  [Clock, 'clock'],
  [BookOpen, 'book'],
  [Hand, 'hand'],
  [School, 'house'],
  [Eye, 'eye'],
  [Shapes, 'shapes'],
]
const TONES: readonly Tone[] = ['teal', 'pink', 'purple', 'slate']
const FACES: readonly Face[] = GLYPHS.map(([glyph, name], i) => {
  const tone = TONES[i % TONES.length] as Tone
  return { glyph, tone, name: `${TONE_WORD[tone]} ${name}` }
})

/** One white jar glyph in the centre of every card back (visual critique 20). */
const CARD_BACK = jarGlyph(0.56, 28)

function cardMarkup(face: number, i: number): string {
  const f = FACES[face] as Face
  return `
    <button type="button" class="kid-card-tile" data-card="${i}" data-face="${face}" aria-label="Card ${i + 1}, face down">
      <span class="kid-card-tile__back" aria-hidden="true">${CARD_BACK}</span>
      <span class="kid-card-tile__front kid-card-tile__front--${f.tone}" aria-hidden="true">${icon(f.glyph, { size: 48, className: 'kid-card-tile__glyph' })}</span>
    </button>`
}

const sizeKey = (childId: string): string => `mj.pairsSize.${childId}`

function savedSize(childId: string, sizes: readonly PairsSize[]): PairsSize {
  try {
    const key = window.localStorage.getItem(sizeKey(childId))
    return sizes.find((s) => s.key === key) ?? (sizes[0] as PairsSize)
  } catch {
    return sizes[0] as PairsSize
  }
}

export function renderPairs(app: App): Cleanup {
  const childId = app.store.model().childId
  const sizes = pairsSizes(app.store.model().settings.difficulty)
  let size = savedSize(childId, sizes)
  let frozen = false
  const shell = mountFunShell(app, { title: 'Pairs', kind: 'game', ref: 'pairs', idle: true, isActive: () => !frozen })
  let timer = 0
  let unbindSize: () => void = () => undefined

  const deal = () => {
    window.clearTimeout(timer)
    unbindSize()
    frozen = false
    const faces = dealPairs(Math.random, size.pairs, FACES.length)
    let open: HTMLElement[] = []
    let moves = 0
    let matched = 0
    const best = () => loadGames(childId).pairsBest[size.key]
    const scoreLine = () => `Moves ${moves}${best() ? ` · Best ${best()}` : ''}`
    const board = html(`
      <div class="kid-game kid-pairs">
        ${segmented({ label: 'Board size', value: size.key, options: sizes.map((s) => ({ value: s.key, label: s.label })), className: 'kid-pairs__sizes' })}
        <p class="kid-game__score tnum" data-moves>${esc(scoreLine())}</p>
        <div class="kid-cards" style="--cols:${size.cols}">${faces.map(cardMarkup).join('')}</div>
        <div class="kid-game__done" data-win></div>
      </div>`)
    const movesEl = find(board, '[data-moves]')
    unbindSize = bindRadioGroup(find(board, '.kid-pairs__sizes'), (key) => {
      const next = sizes.find((s) => s.key === key)
      if (!next || next.key === size.key) return
      size = next
      try {
        window.localStorage.setItem(sizeKey(childId), size.key)
      } catch {
        /* the choice lasts for this visit */
      }
      deal()
    })
    const showFace = (card: HTMLElement, up: boolean) => {
      const face = FACES[Number(card.dataset.face)] as Face
      card.classList.toggle('is-up', up)
      card.setAttribute('aria-label', `Card ${Number(card.dataset.card) + 1}, ${up ? face.name : 'face down'}`)
    }
    const win = () => {
      const previous = best()
      const isBest = !previous || moves < previous
      if (isBest) saveGames(childId, (g) => ({ ...g, pairsBest: { ...g.pairsBest, [size.key]: moves } }))
      sound.play('solved')
      frozen = true
      const note = !previous ? 'Your first score on this board.' : isBest ? `New best. Your old best was ${previous}.` : `Your best is ${previous}.`
      const panel = find(board, '[data-win]')
      panel.innerHTML = `
        <div class="kid-card kid-win" role="status">
          <p class="kid-win__title">All pairs in ${moves} moves</p>
          <p class="kid-win__line">${esc(note)}</p>
          ${button({ label: 'Play again', variant: 'primary', size: 'L', block: true, attrs: { 'data-again': '' } })}
        </div>`
      find(panel, '[data-again]').addEventListener('click', deal)
    }
    board.addEventListener('click', (e) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>('[data-card]')
      shell.poke()
      if (!card || frozen || open.length === 2 || card.classList.contains('is-up') || card.getAttribute('aria-disabled') === 'true') return
      sound.play('flip')
      showFace(card, true)
      open = [...open, card]
      if (open.length < 2) return
      moves += 1
      movesEl.textContent = scoreLine()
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
    unbindSize()
    shell.stop()
  }
}
