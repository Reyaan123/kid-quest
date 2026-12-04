/**
 * Practice set (K3): one question per screen, instant feedback on every tap, a calm explanation for
 * wrong answers, sounds, segments, Next (or Enter). The result goes to the store with per-question detail.
 *
 * Anti-gaming (child critique 6): levels follow src/logic/practiceMemory.ts. Every question shown counts
 * as seen; leaving (or reloading) mid-set brings the unanswered questions back first, so a hard set
 * can't be re-rolled into an easier one.
 */
import type { Answer, Band } from '../logic/bank/select'
import { makeSet } from '../logic/bank/select'
import { shuffle } from '../logic/questions'
import type { Question, Subject } from '../logic/types'
import { esc, find, html } from '../shared/dom'
import { sound } from '../shared/sound'
import { banner, bindChoices, button, clearFeedback, confirmSheet, correctHeadline, feedbackRegion, markAnswer, openSheetCount, progressSegments, setBusy, showFeedback, showToast, type SegmentState } from '../shared/ui'
import { goLearn, type App, type Cleanup, type QuestSource } from './app'
import { cleanDetail, type QuestDetail } from './cache'
import { SUBJECT_NAMES, wrongLine } from './copy'
import { report } from './errors'
import { mountFrame } from './frame'
import type { QuestStart } from './model'
import { memoryInput, recordFinished, recordLeft, saveActiveSet, settleStoppedSet } from './practiceMemoryBridge'
import { browserLockEnv, claimSetLock, setOpenElsewhere, takeSetOver, type HeldLock } from './setLock'
import { detailPrompt, practiceTopBar, questionHtml, readAloudText, storyText, subjectLine, wantsReadAloud, type QuestionViewOptions } from './practiceView'
import { renderResults, type SetSummary } from './results'
import { primeSpeech, speak, stopSpeaking } from './speech'
import { visualWords } from './visuals'

const FEEDBACK_ID = 'q-feedback'

interface Plan {
  readonly questions: Question[]
  readonly subject: Subject | 'lesson'
  readonly lessonId: string | null
  readonly lessonTitle: string | null
}

function buildPlan(app: App, source: QuestSource, total: number): Plan | null {
  const m = app.store.model()
  if (source.kind === 'lesson') {
    const lesson = m.lessons.find((l) => l.id === source.lessonId)
    if (!lesson) return null
    const questions = shuffle(Math.random, lesson.questions)
      .slice(0, Math.min(total, lesson.questions.length))
      .map((q) => ({ ...q, skill: 'lesson', passage: lesson.text || undefined, passageId: lesson.id, passageTitle: lesson.title, speak: q.prompt }))
    return { questions, subject: 'lesson', lessonId: lesson.id, lessonTitle: lesson.title }
  }
  const band: Band = m.settings.difficulty
  const questions = makeSet({
    subject: source.subject,
    band,
    count: total,
    rng: Math.random,
    wordList: m.wordList,
    ...memoryInput(window.localStorage, m.childId, band, source.subject, Date.now()),
  })
  return { questions, subject: source.subject, lessonId: null, lessonTitle: null }
}

interface RunState {
  index: number
  correct: number
  streak: number
  states: SegmentState[]
  answers: Answer[]
  detail: QuestDetail[]
  finished: boolean
}

interface Ctx {
  readonly app: App
  readonly source: QuestSource
  readonly plan: Plan
  readonly start: QuestStart
  readonly isDisposed: () => boolean
  readonly addCleanup: (fn: () => void) => void
  /** What to do when another tab moves this set there (set once the set runs). */
  readonly onTaken: (fn: () => void) => void
  /** Let go of the one-set-per-child lock (the set is finished). */
  readonly releaseLock: () => void
}

/** Keep the answered choices in view above the feedback card (it rises from the bottom). */
function keepChoicesVisible(group: HTMLElement): void {
  const feedbackH = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--feedback-h')) || 0
  const bottom = group.getBoundingClientRect().bottom
  const room = window.innerHeight - feedbackH - 12
  if (bottom > room) window.scrollBy({ top: bottom - room, behavior: 'smooth' })
}

function runSet(ctx: Ctx): void {
  const { app, plan, source } = ctx
  const m = app.store.model()
  const band: Band = m.settings.difficulty
  const band1 = band === 1
  const lesson = source.kind === 'lesson'
  const subject = source.kind === 'subject' ? source.subject : null
  const run: RunState = { index: 0, correct: 0, streak: 0, states: plan.questions.map((_, i) => (i === 0 ? 'current' : 'upcoming')), answers: [], detail: [], finished: false }
  const notice = ctx.start.notice ? `<div class="kid-notice">${banner({ kind: 'offline', text: ctx.start.notice })}</div>` : ''
  const body = html(`
    <div class="kid-practice has-feedback-space">
      ${subjectLine(source, plan.lessonTitle, true)}
      ${notice}
      <div class="kid-practice__q" data-question></div>
      ${feedbackRegion(FEEDBACK_ID)}
    </div>`)
  const { frame, cleanup } = mountFrame(app, body, { topBar: practiceTopBar(run.states, 0), pageClass: 'kid-page--practice' })
  ctx.addCleanup(cleanup)
  const slot = find(body, '[data-question]')
  const feedback = find(body, `#${FEEDBACK_ID}`)
  let unbindChoices: () => void = () => undefined
  const remember = () => {
    if (subject) saveActiveSet(window.localStorage, m.childId, { subject, questions: plan.questions, answers: run.answers })
  }
  remember()
  primeSpeech()

  const paintBar = () => {
    find(frame, '[data-segments]').innerHTML = progressSegments(run.states, Math.min(run.index + 1, run.states.length))
    find(frame, '[data-count]').textContent = `${Math.min(run.index + 1, run.states.length)} of ${run.states.length}`
  }

  const show = () => {
    const q = plan.questions[run.index] as Question
    const prev = plan.questions[run.index - 1]
    const view: QuestionViewOptions = { band1, lesson, passageOpen: !prev || prev.passageId !== q.passageId }
    clearFeedback(feedback)
    slot.innerHTML = questionHtml(q, view)
    slot.classList.remove('fade-in')
    void slot.offsetWidth
    slot.classList.add('fade-in')
    window.scrollTo(0, 0)
    paintBar()
    slot.querySelector('[data-read]')?.addEventListener('click', () => speak(readAloudText(q, view)))
    slot.querySelector('[data-read-passage]')?.addEventListener('click', () => speak(storyText(q)))
    slot.querySelector('[data-passage-toggle]')?.addEventListener('click', (e) => {
      const btn = e.currentTarget as HTMLElement
      const passage = btn.closest('.kid-passage')
      const open = !passage?.classList.contains('is-open')
      passage?.classList.toggle('is-open', open)
      btn.setAttribute('aria-expanded', String(open))
      const label = btn.querySelector('.btn__label')
      if (label) label.textContent = open ? 'Show less' : 'Show all'
    })
    slot.querySelectorAll<HTMLElement>('[data-say]').forEach((btn) =>
      btn.addEventListener('click', () => speak(q.choices[Number(btn.dataset.say)] ?? '')),
    )
    // Audio items speak on arrival; early readers hear the whole question (answers too).
    if (q.autoSpeak && wantsReadAloud(q, view)) speak(readAloudText(q, view))
    // K–1: the first time a story appears in a set it is read first, then the question (child critique N2).
    else if (band1 && wantsReadAloud(q, view)) speak(readAloudText(q, view, Boolean(q.passage) && view.passageOpen))
    const group = find(slot, '[role="group"]')
    unbindChoices()
    unbindChoices = bindChoices(group, (i) => answer(q, group, i))
  }

  const answer = (q: Question, group: HTMLElement, picked: number) => {
    stopSpeaking()
    const correctIndex = q.choices.indexOf(q.answer)
    const right = picked === correctIndex
    markAnswer(group, picked, correctIndex, FEEDBACK_ID)
    run.streak = right ? run.streak + 1 : 0
    if (right) run.correct += 1
    run.states = run.states.map((s, i) => (i === run.index ? (right ? 'right' : 'wrong') : s))
    run.answers.push({ skill: q.skill ?? 'lesson', ok: right })
    run.detail.push({ s: q.skill ?? 'lesson', ok: right, q: detailPrompt(q, q.visual ? visualWords(q.visual) : ''), a: q.choices[picked] ?? '', c: q.answer })
    remember()
    sound.play(right ? (run.streak === 3 || run.streak === 5 ? 'streak3' : 'correct') : 'wrong')
    paintBar()
    const last = run.index + 1 >= plan.questions.length
    const headline = right ? correctHeadline(run.correct - 1, run.streak, q.restate ?? q.answer) : wrongLine(q.answer, lesson)
    const explanation = lesson ? undefined : q.explain
    const next = showFeedback(feedback, { right, headline, explanation, nextLabel: last ? 'See my score' : 'Next' })
    next?.addEventListener('click', () => advance(), { once: true })
    requestAnimationFrame(() => keepChoicesVisible(group))
    // Early readers hear how it went, and why (child critique 3).
    if (band1) speak(right ? headline : [headline, explanation].filter(Boolean).join(' '))
  }

  const advance = () => {
    stopSpeaking()
    run.index += 1
    if (run.index < plan.questions.length) {
      run.states = run.states.map((s, i) => (i === run.index ? 'current' : s))
      show()
      return
    }
    unbindChoices()
    clearFeedback(feedback)
    void finish()
  }

  const finish = async () => {
    run.finished = true
    ctx.releaseLock()
    const total = plan.questions.length
    const now = app.store.model()
    if (subject) recordFinished(window.localStorage, now.childId, band, subject, plan.questions, run.answers)
    const summary: SetSummary = { source, lessonTitle: plan.lessonTitle, questions: plan.questions, detail: run.detail, correct: run.correct, total, balanceBefore: now.balanceSeconds }
    const results = renderResults(app, summary)
    ctx.addCleanup(results.cleanup)
    const outcome = await app.store
      .completeQuest({ questId: ctx.start.questId, subject: plan.subject, correct: run.correct, total, lessonId: plan.lessonId, detail: cleanDetail(run.detail) })
      .catch((err: unknown) => {
        report('complete-quest', err)
        return null
      })
    if (!ctx.isDisposed()) results.settle(outcome)
  }

  /** Leaving keeps every question "seen" and brings the unanswered ones back first next time. */
  const recordLeaving = () => {
    if (run.finished) return
    run.finished = true
    if (subject) recordLeft(window.localStorage, m.childId, band, subject, plan.questions, run.answers, Date.now())
  }
  const leave = () => {
    if (run.answers.length === 0) {
      recordLeaving()
      return goLearn(app)
    }
    void confirmSheet({ title: 'Leave this set?', line: 'Your answers so far won’t count.', confirmLabel: 'Leave', cancelLabel: 'Keep going', primary: 'cancel' }).then((yes) => {
      if (!yes || ctx.isDisposed()) return
      recordLeaving()
      goLearn(app)
    })
  }
  const onEnter = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || openSheetCount() > 0 || !feedback.querySelector('[data-next]') || document.activeElement?.closest('[data-next]')) return
    e.preventDefault()
    find<HTMLButtonElement>(feedback, '[data-next]').click()
  }
  // Another tab moved this set there (child critique N1): it counts as left here, like the X button.
  ctx.onTaken(() => {
    recordLeaving()
    showToast('This set moved to another screen.')
    goLearn(app)
  })
  find(frame, '[data-leave]').addEventListener('click', leave)
  document.addEventListener('keydown', onEnter)
  ctx.addCleanup(() => {
    unbindChoices()
    document.removeEventListener('keydown', onEnter)
    clearFeedback(feedback)
    // Sent away mid-set (bedtime, a pause): it counts as left, like the X button.
    recordLeaving()
  })
  show()
}

function loading(app: App): () => void {
  const view = html(`<div class="kid-loading" aria-busy="true"><p class="k-body ink-2" data-pending>Getting your questions…</p></div>`)
  const { cleanup } = mountFrame(app, view, { pageClass: 'kid-page--practice' })
  const timer = window.setTimeout(() => view.querySelector('[data-pending]')?.removeAttribute('data-pending'), 150)
  return () => {
    window.clearTimeout(timer)
    cleanup()
  }
}

/** "This set is open on another screen": move it here, or go back (child critique N1). */
function busyScreen(app: App, onMove: () => void): () => void {
  const band1 = app.store.model().settings.difficulty === 1
  const title = 'This set is open on another screen'
  const line = 'Finish it there, or move it to this screen.'
  const view = html(`
    <div class="kid-busy" data-view="set-busy">
      <h1 class="k-title" tabindex="-1">${esc(title)}</h1>
      <p class="k-body ink-2">${esc(line)}</p>
      <div class="btn-stack">
        ${button({ label: 'Move it here', variant: 'primary', size: 'L', block: true, attrs: { 'data-move': '' } })}
        ${button({ label: 'Go back', variant: 'gray', size: 'L', block: true, attrs: { 'data-back': '' } })}
      </div>
    </div>`)
  const { cleanup } = mountFrame(app, view, { pageClass: 'kid-page--narrow kid-center' })
  const move = find<HTMLButtonElement>(view, '[data-move]')
  move.addEventListener(
    'click',
    () => {
      // The other screen saves its set first (up to a second): show that something is happening.
      setBusy(move, true)
      onMove()
    },
    { once: true },
  )
  find(view, '[data-back]').addEventListener('click', () => goLearn(app), { once: true })
  if (band1) speak(`${title}. ${line}`)
  return cleanup
}

export function renderPractice(app: App, source: QuestSource): Cleanup {
  let disposed = false
  let lock: HeldLock | null = null
  let taken: () => void = () => {
    if (!disposed) goLearn(app)
  }
  const cleanups: (() => void)[] = []
  const cleanup = () => {
    disposed = true
    stopSpeaking()
    cleanups.splice(0).forEach((fn) => fn())
    lock?.release()
  }
  const m = app.store.model()
  if (source.kind === 'lesson' && !m.lessons.some((l) => l.id === source.lessonId)) {
    showToast('That lesson isn’t here any more.')
    queueMicrotask(() => goLearn(app))
    return cleanup
  }
  const env = browserLockEnv()
  const subject = source.kind === 'subject' ? source.subject : 'lesson'

  const showBusy = () => {
    cleanups.splice(0).forEach((fn) => fn())
    cleanups.push(
      busyScreen(app, () => {
        void takeSetOver(env, m.childId)
          .catch((err: unknown) => report('set-take', err))
          .then(() => begin(true))
      }),
    )
  }

  const begin = async (moving = false) => {
    if (disposed) return
    // One live set per child: hold the lock from before the deal, so two tabs can't both start one.
    const held = await claimSetLock(env, m.childId, () => taken()).catch((err: unknown) => {
      report('set-lock', err)
      return null
    })
    if (disposed) return held?.release()
    // Lost a same-moment start to another tab. After "Move it here" the other tab has let go, so a lost
    // claim there only means storage is blocked: carry on (the server still allows one open set).
    if (!held && !moving) return showBusy()
    lock = held
    cleanups.splice(0).forEach((fn) => fn())
    // A set left open by a tab that is gone now counts as left (its questions come back first).
    settleStoppedSet(window.localStorage, m.childId, m.settings.difficulty, Date.now())
    const stopLoading = loading(app)
    void app.store
      .startQuest(subject, source.kind === 'lesson' ? source.lessonId : null)
      .catch((err: unknown): QuestStart => {
        report('start-quest', err)
        return { questId: null, total: m.settings.questionsPerQuest, notice: null }
      })
      .then((start) => {
        stopLoading()
        if (disposed) return
        if (start.blocked === 'bedtime') return app.go({ name: 'bedtime' })
        if (start.blocked === 'subject_off') {
          showToast(`${SUBJECT_NAMES[subject]} is off right now. Pick another one.`)
          void app.store.pull()
          return goLearn(app)
        }
        const plan = buildPlan(app, source, start.total)
        if (!plan || plan.questions.length === 0) {
          showToast('That lesson isn’t here any more.')
          return goLearn(app)
        }
        runSet({
          app,
          source,
          plan,
          start,
          isDisposed: () => disposed,
          addCleanup: (fn) => cleanups.push(fn),
          onTaken: (fn) => (taken = fn),
          releaseLock: () => lock?.release(),
        })
      })
      .catch((err: unknown) => {
        report('practice-start', err)
        if (disposed) return
        showToast('Couldn’t start that set. Try again.')
        goLearn(app)
      })
  }

  void setOpenElsewhere(env, m.childId)
    .catch(() => false)
    .then((busy) => (disposed ? undefined : busy ? showBusy() : begin()))
    .catch((err: unknown) => {
      report('practice-lock', err)
      if (!disposed) goLearn(app)
    })
  return cleanup
}
