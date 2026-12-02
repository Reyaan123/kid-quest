import type { Subject } from '../logic/types'
import { formatClock, remainingDailySeconds } from '../logic/rewards'
import type { App, Cleanup, GameName } from './app'
import { esc, find, html, onLongPress, toast } from './dom'

interface QuestCard {
  readonly subject: Subject
  readonly title: string
  readonly blurb: string
  readonly emoji: string
  readonly tone: string
}

const QUESTS: readonly QuestCard[] = [
  { subject: 'math', title: 'Number Ninja', blurb: 'Add, take away, times!', emoji: '🔢', tone: 'sun' },
  { subject: 'spelling', title: 'Word Wizard', blurb: 'Spot the right spelling', emoji: '🪄', tone: 'mint' },
  { subject: 'reading', title: 'Story Time', blurb: 'Read & answer', emoji: '📖', tone: 'sky' },
  { subject: 'patterns', title: 'Pattern Pals', blurb: 'What comes next?', emoji: '🧩', tone: 'berry' },
]

type FunTarget = { kind: 'videos' } | { kind: 'game'; game: GameName }

const FUN: readonly { readonly title: string; readonly emoji: string; readonly target: FunTarget; readonly tone: string }[] = [
  { title: 'Videos', emoji: '📺', target: { kind: 'videos' }, tone: 'coral' },
  { title: 'Bubble Pop', emoji: '🫧', target: { kind: 'game', game: 'bubbles' }, tone: 'sky' },
  { title: 'Memory Match', emoji: '🃏', target: { kind: 'game', game: 'memory' }, tone: 'grape' },
]

function greeting(hour: number): string {
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

export function renderHub(app: App): Cleanup {
  const state = app.getState()
  const now = new Date()
  const unlocked = state.balanceSeconds > 0
  const dailyLeft = remainingDailySeconds(state, now)
  const minutes = state.settings.minutesPerQuest
  const name = state.childName ? `, ${esc(state.childName)}` : ''

  const view = html(`
    <main class="screen hub">
      <header class="hub-top">
        <div class="hello">
          <span class="mascot" aria-hidden="true">🦊</span>
          <div>
            <p class="hello-small">${greeting(now.getHours())}${name}!</p>
            <h1 class="hello-big">Ready for a quest?</h1>
          </div>
        </div>
        <div class="stats">
          <span class="pill pill--star" title="Stars earned">⭐ ${esc(state.stars)}</span>
          <span class="pill pill--time ${unlocked ? 'is-on' : ''}" title="Play time saved up">⏱ ${formatClock(state.balanceSeconds)}</span>
        </div>
      </header>

      <section aria-labelledby="quests-h">
        <div class="section-head">
          <h2 id="quests-h">Quests</h2>
          <p>${dailyLeft > 0 ? `Pass a quest to earn <b>${esc(minutes)} min</b> of play time` : 'You earned all your play time today! 🌙 Quests still give stars.'}</p>
        </div>
        <div class="quest-grid">
          ${QUESTS.map(
            (q, i) => `
            <button class="quest-card tone-${q.tone}" data-subject="${q.subject}" style="--i:${i}">
              <span class="quest-emoji" aria-hidden="true">${q.emoji}</span>
              <span class="quest-title">${q.title}</span>
              <span class="quest-blurb">${q.blurb}</span>
              <span class="quest-reward">${dailyLeft > 0 ? `+${esc(minutes)} min` : '+⭐'}</span>
            </button>`,
          ).join('')}
        </div>
      </section>

      <section aria-labelledby="fun-h">
        <div class="section-head">
          <h2 id="fun-h">Fun Zone</h2>
          <p>${unlocked ? 'Unlocked! Have fun 🎉' : 'Locked — finish a quest to open it'}</p>
        </div>
        <div class="fun-grid">
          ${FUN.map(
            (f, i) => `
            <button class="fun-tile tone-${f.tone} ${unlocked ? '' : 'is-locked'}" data-fun="${i}" aria-label="${f.title}${unlocked ? '' : ' (locked)'}">
              <span class="fun-emoji" aria-hidden="true">${f.emoji}</span>
              <span class="fun-title">${f.title}</span>
              ${unlocked ? '' : '<span class="lock-badge" aria-hidden="true">🔒</span>'}
            </button>`,
          ).join('')}
        </div>
      </section>

      <footer class="hub-foot">
        <button class="grownup-btn" aria-label="Grown-ups: press and hold">
          <span class="hold-ring" aria-hidden="true"></span>👪 Grown-ups <small>(hold)</small>
        </button>
      </footer>
    </main>`)

  view.querySelectorAll<HTMLButtonElement>('[data-subject]').forEach((btn) => {
    btn.addEventListener('click', () => app.go({ name: 'quest', subject: btn.dataset.subject as Subject }))
  })

  view.querySelectorAll<HTMLButtonElement>('[data-fun]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (app.getState().balanceSeconds <= 0) {
        btn.classList.remove('wiggle')
        void btn.offsetWidth
        btn.classList.add('wiggle')
        toast('Finish a quest to unlock this! 💪', 'warn')
        return
      }
      const target = FUN[Number(btn.dataset.fun)]?.target
      if (!target) return
      app.go(target.kind === 'videos' ? { name: 'videos' } : { name: 'game', game: target.game })
    })
  })

  const stopHold = onLongPress(find(view, '.grownup-btn'), 1200, () => app.go({ name: 'parent' }))
  app.root.replaceChildren(view)
  return stopHold
}
