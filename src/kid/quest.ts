/** Quest flow: questions one at a time, then the result. Rewards come from the store. */
import { makeQuest, shuffle } from '../logic/questions'
import { questPassed, starsFor } from '../logic/rewards'
import type { Question, Subject } from '../logic/types'
import { icon } from '../shared/art'
import { esc, find, html, toast } from '../shared/dom'
import { goHome, goPlay, type App, type Cleanup, type QuestSource } from './app'
import { extraIcon } from './kidArt'
import { SUBJECT_TITLES } from './subjects'
import type { QuestOutcome, QuestStart } from './model'
import { lessonIntroHtml, questionHtml, resultHtml } from './questView'
import { choiceText } from './visuals'

const canSpeak = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'

function speak(word: string): void {
  if (!canSpeak()) return
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(word)
  utterance.rate = 0.8
  utterance.lang = 'en-US'
  window.speechSynthesis.speak(utterance)
}

interface Plan {
  readonly title: string
  readonly questions: Question[]
  readonly subject: Subject | 'lesson'
  readonly lessonId: string | null
  readonly intro: string | null
}

/** Build the question set. `total` is what the server said to ask (built-ins generate exactly that many). */
function buildPlan(app: App, source: QuestSource, total: number): Plan | null {
  const { settings, lessons } = app.store.model()
  if (source.kind === 'subject') {
    const questions = makeQuest(source.subject, total, settings.difficulty, Math.random)
    return { title: SUBJECT_TITLES[source.subject], questions, subject: source.subject, lessonId: null, intro: null }
  }
  const lesson = lessons.find((l) => l.id === source.lessonId)
  if (!lesson) return null
  const questions = shuffle(Math.random, lesson.questions).slice(0, Math.min(total, lesson.questions.length))
  return { title: lesson.title, questions, subject: 'lesson', lessonId: lesson.id, intro: lessonIntroHtml(lesson.title, lesson.text, lesson.teacher) }
}

const CHEERS = ['Nice work!', 'Correct!', 'You got it!', 'Great job!']

interface Frame {
  readonly view: HTMLElement
  readonly card: HTMLElement
  readonly bar: HTMLElement
  readonly feedback: HTMLElement
  readonly checkBtn: HTMLButtonElement
  readonly count: HTMLElement
  readonly dots: Element[]
}

function buildFrame(plan: Plan, notice: string | null): Frame {
  const view = html(`
    <main class="shell shell--plain quest">
      <header class="quest-top">
        <button class="icon-btn" data-back aria-label="Leave practice">${icon('close', 20)}</button>
        <ol class="seg" aria-label="Progress">${plan.questions.map(() => '<li></li>').join('')}</ol>
        <span class="q-count" data-count></span>
      </header>
      ${notice ? `<p class="chip chip--warn" role="status">${extraIcon('cloud', 16)}${esc(notice)}</p>` : ''}
      <p class="q-subject">${esc(plan.title)}</p>
      <section class="q-card card" aria-live="polite"></section>
      <footer class="check-bar">
        <div class="check-inner">
          <div class="feedback" aria-live="assertive"></div>
          <button class="btn btn--primary check-btn" data-check disabled>Check</button>
        </div>
      </footer>
    </main>`)
  return {
    view,
    card: find(view, '.q-card'),
    bar: find(view, '.check-bar'),
    feedback: find(view, '.feedback'),
    checkBtn: find<HTMLButtonElement>(view, '[data-check]'),
    count: find(view, '[data-count]'),
    dots: Array.from(view.querySelectorAll('.seg li')),
  }
}

function popIn(card: HTMLElement): void {
  card.classList.remove('pop-in')
  void card.offsetWidth
  card.classList.add('pop-in')
}

/** Shown while the server hands out a quest token. */
function loadingView(app: App): HTMLElement {
  const view = html(`
    <main class="shell shell--plain quest">
      <header class="quest-top"><button class="icon-btn" data-back aria-label="Leave practice">${icon('close', 20)}</button></header>
      <section class="q-card card"><p class="muted center">${extraIcon('cloud', 18)} Getting your questions ready...</p></section>
    </main>`)
  find(view, '[data-back]').addEventListener('click', () => goHome(app))
  return view
}

/** What the child sees if saving the result fails in some unexpected way: stars only, never a stuck screen. */
function fallbackOutcome(app: App, correct: number, total: number): QuestOutcome {
  const { settings } = app.store.model()
  return {
    passed: questPassed(correct, total, settings),
    stars: starsFor(correct, total),
    secondsAwarded: 0,
    capped: false,
    queued: false,
    rejected: false,
    unrewarded: true,
    tooFast: false,
  }
}

interface RunOptions {
  readonly app: App
  readonly source: QuestSource
  readonly plan: Plan
  readonly start: QuestStart
  readonly isDisposed: () => boolean
}

function runQuest({ app, source, plan, start, isDisposed }: RunOptions): void {
  const { questions } = plan
  const frame = buildFrame(plan, start.notice)
  const { view, card, bar, feedback, checkBtn, count, dots } = frame
  let index = 0
  let correct = 0
  let selected: HTMLButtonElement | null = null
  let checked = false
  find(view, '[data-back]').addEventListener('click', () => goHome(app))

  const resetBar = () => {
    selected = null
    checked = false
    bar.className = 'check-bar'
    feedback.innerHTML = ''
    checkBtn.disabled = true
    checkBtn.textContent = 'Check'
  }

  const showQuestion = (q: Question) => {
    resetBar()
    dots[index]?.classList.add('is-current')
    count.textContent = `${index + 1} of ${questions.length}`
    popIn(card)
    const spelling = source.kind === 'subject' && source.subject === 'spelling'
    card.innerHTML = questionHtml(q, spelling && canSpeak())
    card.querySelectorAll<HTMLButtonElement>('.opt').forEach((btn) => btn.addEventListener('click', () => choose(btn)))
    card.querySelector('[data-hear]')?.addEventListener('click', () => speak(q.answer))
  }

  const choose = (btn: HTMLButtonElement) => {
    if (checked) return
    selected?.classList.remove('is-selected')
    selected?.setAttribute('aria-checked', 'false')
    selected = btn
    btn.classList.add('is-selected')
    btn.setAttribute('aria-checked', 'true')
    checkBtn.disabled = false
  }

  const markAnswer = (q: Question, pick: HTMLButtonElement, buttons: NodeListOf<HTMLButtonElement>) => {
    const right = pick.dataset.choice === q.answer
    const dot = dots[index]
    dot?.classList.remove('is-current')
    pick.classList.remove('is-selected')
    if (right) {
      correct++
      pick.classList.add('is-right')
      dot?.classList.add('is-right')
      feedback.innerHTML = `<span class="fb-icon">${icon('check', 22)}</span><b>${CHEERS[index % CHEERS.length]}</b>`
      bar.classList.add('is-right')
      return
    }
    pick.classList.add('is-wrong')
    dot?.classList.add('is-wrong')
    buttons.forEach((b) => b.dataset.choice === q.answer && b.classList.add('is-right'))
    feedback.innerHTML = `<span class="fb-icon">${icon('close', 22)}</span><span><b>Not quite</b><span class="fb-detail">Correct answer: ${esc(choiceText(q.answer))}</span></span>`
    bar.classList.add('is-wrong')
  }

  const check = (q: Question) => {
    if (!selected) return
    checked = true
    const buttons = card.querySelectorAll<HTMLButtonElement>('.opt')
    buttons.forEach((b) => (b.disabled = true))
    markAnswer(q, selected, buttons)
    checkBtn.textContent = index + 1 < questions.length ? 'Continue' : 'Finish'
    checkBtn.focus()
  }

  const showResult = (outcome: QuestOutcome) => {
    const needed = Math.min(app.store.model().settings.passMark, questions.length)
    popIn(card)
    card.classList.add('result')
    card.innerHTML = resultHtml(outcome, correct, questions.length, needed)
    find(card, '[data-again]').addEventListener('click', () => app.go({ name: 'quest', source }))
    find(card, '[data-next]').addEventListener('click', () => (outcome.passed && outcome.secondsAwarded > 0 ? goPlay(app) : goHome(app)))
  }

  const finish = async () => {
    bar.hidden = true
    count.textContent = 'Done'
    card.innerHTML = `<p class="muted center">${extraIcon('cloud', 18)} Saving your results...</p>`
    let outcome: QuestOutcome
    try {
      outcome = await app.store.completeQuest({ questId: start.questId, subject: plan.subject, correct, total: questions.length, lessonId: plan.lessonId })
    } catch {
      outcome = fallbackOutcome(app, correct, questions.length)
    }
    if (!isDisposed()) showResult(outcome)
  }

  const next = () => {
    index++
    const q = questions[index]
    if (q) showQuestion(q)
    else void finish()
  }

  checkBtn.addEventListener('click', () => {
    const q = questions[index]
    if (!q) return
    if (checked) next()
    else check(q)
  })

  const begin = () => {
    const first = questions[0]
    if (first) showQuestion(first)
  }

  if (plan.intro) {
    bar.hidden = true
    card.innerHTML = plan.intro
    find(card, '[data-start]').addEventListener('click', () => {
      bar.hidden = false
      begin()
    })
  } else {
    begin()
  }
  app.root.replaceChildren(view)
}

export function renderQuest(app: App, source: QuestSource): Cleanup {
  let disposed = false
  const cleanup = () => {
    disposed = true
    if (canSpeak()) window.speechSynthesis.cancel()
  }
  if (source.kind === 'lesson' && !app.store.model().lessons.some((l) => l.id === source.lessonId)) {
    toast('That lesson isn’t available any more.', 'warn')
    goHome(app)
    return cleanup
  }
  app.root.replaceChildren(loadingView(app))
  const subject = source.kind === 'subject' ? source.subject : 'lesson'
  const lessonId = source.kind === 'lesson' ? source.lessonId : null
  void app.store
    .startQuest(subject, lessonId)
    .catch((): QuestStart => ({ questId: null, total: app.store.model().settings.questionsPerQuest, notice: null }))
    .then((start) => {
      if (disposed) return
      const plan = buildPlan(app, source, start.total)
      if (!plan || plan.questions.length === 0) {
        toast('That lesson isn’t available any more.', 'warn')
        goHome(app)
        return
      }
      runQuest({ app, source, plan, start, isDisposed: () => disposed })
    })
  return cleanup
}
