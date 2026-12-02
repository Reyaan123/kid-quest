import { makeQuest } from '../logic/questions'
import { awardQuest, type QuestReward } from '../logic/rewards'
import type { Question, Subject } from '../logic/types'
import type { App, Cleanup } from './app'
import { confetti, esc, find, html } from './dom'

const NEXT_DELAY_MS = 1100
const CHEERS = ['Awesome!', 'You got it!', 'Super!', 'Brilliant!', 'Nailed it!', 'Wow!']
const SUBJECT_NAMES: Record<Subject, string> = {
  math: 'Number Ninja',
  spelling: 'Word Wizard',
  reading: 'Story Time',
  patterns: 'Pattern Pals',
}

export function renderQuest(app: App, subject: Subject): Cleanup {
  const { settings } = app.getState()
  const questions = makeQuest(subject, settings.questionsPerQuest, settings.difficulty, Math.random)
  let index = 0
  let correct = 0
  let timer = 0

  const view = html(`
    <main class="screen quest">
      <header class="quest-top">
        <button class="icon-btn" data-back aria-label="Back to home">✕</button>
        <h1>${SUBJECT_NAMES[subject]}</h1>
        <ol class="dots" aria-label="Progress">
          ${questions.map(() => '<li></li>').join('')}
        </ol>
      </header>
      <section class="q-card" aria-live="polite"></section>
    </main>`)
  const card = find(view, '.q-card')
  const dots = Array.from(view.querySelectorAll('.dots li'))
  find(view, '[data-back]').addEventListener('click', () => app.go({ name: 'hub' }))

  const showQuestion = (q: Question) => {
    dots[index]?.classList.add('is-current')
    card.classList.remove('pop-in')
    void card.offsetWidth
    card.classList.add('pop-in')
    card.innerHTML = `
      ${q.passage ? `<p class="passage">${esc(q.passage)}</p>` : ''}
      ${q.visual ? `<div class="visual ${q.visual.length > 24 ? 'visual--long' : ''}">${esc(q.visual)}</div>` : ''}
      <h2 class="prompt">${esc(q.prompt)}</h2>
      <div class="choices ${q.choices.length === 3 ? 'choices--three' : ''}">
        ${q.choices.map((c) => `<button class="choice" data-choice="${esc(c)}">${esc(c)}</button>`).join('')}
      </div>
      <p class="feedback" aria-live="assertive"></p>`
    card.querySelectorAll<HTMLButtonElement>('.choice').forEach((btn) => {
      btn.addEventListener('click', () => answer(q, btn))
    })
  }

  const answer = (q: Question, btn: HTMLButtonElement) => {
    const buttons = card.querySelectorAll<HTMLButtonElement>('.choice')
    buttons.forEach((b) => (b.disabled = true))
    const right = btn.dataset.choice === q.answer
    const feedback = find(card, '.feedback')
    const dot = dots[index]
    dot?.classList.remove('is-current')
    if (right) {
      correct++
      btn.classList.add('is-right')
      dot?.classList.add('is-right')
      feedback.textContent = `${CHEERS[Math.floor(Math.random() * CHEERS.length)]} 🎉`
    } else {
      btn.classList.add('is-wrong')
      dot?.classList.add('is-wrong')
      buttons.forEach((b) => b.dataset.choice === q.answer && b.classList.add('is-right'))
      feedback.textContent = `Nice try! It was “${q.answer}”.`
    }
    timer = window.setTimeout(next, right ? NEXT_DELAY_MS : NEXT_DELAY_MS * 1.6)
  }

  const next = () => {
    index++
    const q = questions[index]
    if (q) showQuestion(q)
    else finish()
  }

  const finish = () => {
    let reward: QuestReward | undefined
    app.update((s) => {
      reward = awardQuest(s, correct, questions.length, new Date())
      return reward.state
    })
    if (!reward) return
    if (reward.passed) confetti(reward.secondsAwarded > 0 ? 90 : 40)
    const mins = Math.round(reward.secondsAwarded / 60)
    const stars = '⭐'.repeat(reward.stars) + '☆'.repeat(3 - reward.stars)
    const headline = reward.passed ? (reward.secondsAwarded > 0 ? `+${mins} minutes unlocked!` : 'Quest complete!') : 'So close!'
    const detail = reward.passed
      ? reward.capped
        ? 'You reached today’s play-time limit, but you still earned stars!'
        : 'The Fun Zone is open. Go have fun!'
      : `You need ${Math.min(settings.passMark, questions.length)} right to earn play time. You can do it!`
    card.classList.remove('pop-in')
    void card.offsetWidth
    card.classList.add('pop-in', 'result')
    card.innerHTML = `
      <div class="result-emoji" aria-hidden="true">${reward.passed ? '🏆' : '💪'}</div>
      <p class="result-score">${correct} of ${questions.length} right</p>
      <div class="result-stars" aria-label="${reward.stars} stars">${stars}</div>
      <h2 class="prompt">${headline}</h2>
      <p class="result-detail">${esc(detail)}</p>
      <div class="result-actions">
        <button class="btn btn--ghost" data-again>${reward.passed ? 'Another quest' : 'Try again'}</button>
        <button class="btn btn--primary" data-home>${reward.passed && reward.secondsAwarded > 0 ? 'Go play! 🎮' : 'Home'}</button>
      </div>`
    find(card, '[data-again]').addEventListener('click', () => app.go({ name: 'quest', subject }))
    find(card, '[data-home]').addEventListener('click', () => app.go({ name: 'hub' }))
  }

  const first = questions[0]
  if (first) showQuestion(first)
  app.root.replaceChildren(view)
  return () => window.clearTimeout(timer)
}
