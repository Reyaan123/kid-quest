/**
 * Practice set (K3): one question per screen, instant feedback on every tap, an explanation for
 * wrong answers, sounds, segments, Next (or Enter). The result goes to the store with per-question detail.
 */
import { makeSet, type Answer } from '../logic/bank/select'
import { shuffle } from '../logic/questions'
import type { Question, Subject } from '../logic/types'
import { find, html } from '../shared/dom'
import { sound } from '../shared/sound'
import { banner, bindChoices, clearFeedback, confirmSheet, correctHeadline, feedbackRegion, markAnswer, progressSegments, showFeedback, showToast, wrongHeadline, type SegmentState } from '../shared/ui'
import { goLearn, type App, type Cleanup, type QuestSource } from './app'
import { cleanDetail, type QuestDetail } from './cache'
import { SUBJECT_NAMES } from './copy'
import { mountFrame } from './frame'
import type { QuestStart } from './model'
import { detailPrompt, practiceTopBar, questionHtml, subjectLine, wantsReadAloud } from './practiceView'
import { afterSet, loadProgress, recentPassages, saveProgress } from './progress'
import { renderResults, type SetSummary } from './results'
import { speak, stopSpeaking } from './speech'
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
  const progress = loadProgress(window.localStorage, m.childId)
  const sp = progress.subjects[source.subject]
  const questions = makeSet({
    subject: source.subject,
    band: m.settings.difficulty,
    count: total,
    rng: Math.random,
    level: sp.level,
    history: sp.history,
    recentPassages: recentPassages(progress),
    wordList: m.wordList,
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
  dirty: boolean
}

interface Ctx {
  readonly app: App
  readonly source: QuestSource
  readonly plan: Plan
  readonly start: QuestStart
  readonly isDisposed: () => boolean
  readonly addCleanup: (fn: () => void) => void
}

function runSet(ctx: Ctx): void {
  const { app, plan, source } = ctx
  const band1 = app.store.model().settings.difficulty === 1
  const lesson = source.kind === 'lesson'
  const run: RunState = { index: 0, correct: 0, streak: 0, states: plan.questions.map((_, i) => (i === 0 ? 'current' : 'upcoming')), answers: [], detail: [], dirty: false }
  const notice = ctx.start.notice ? `<div class="kid-notice">${banner({ kind: 'offline', text: ctx.start.notice })}</div>` : ''
  const body = html(`
    <div class="kid-practice has-feedback-space">
      ${subjectLine(source, plan.lessonTitle, true)}
      ${notice}
      <div data-question></div>
      ${feedbackRegion(FEEDBACK_ID)}
    </div>`)
  const { frame, cleanup } = mountFrame(app, body, { topBar: practiceTopBar(run.states, 0), pageClass: 'kid-page--practice' })
  ctx.addCleanup(cleanup)
  const slot = find(body, '[data-question]')
  const feedback = find(body, `#${FEEDBACK_ID}`)
  let unbindChoices: () => void = () => undefined

  const paintBar = () => {
    find(frame, '[data-segments]').innerHTML = progressSegments(run.states, Math.min(run.index + 1, run.states.length))
    find(frame, '[data-count]').textContent = `${Math.min(run.index + 1, run.states.length)}/${run.states.length}`
  }

  const show = () => {
    const q = plan.questions[run.index] as Question
    const prev = plan.questions[run.index - 1]
    clearFeedback(feedback)
    slot.innerHTML = questionHtml(q, { band1, lesson, passageOpen: !prev || prev.passageId !== q.passageId })
    slot.classList.remove('fade-in')
    void slot.offsetWidth
    slot.classList.add('fade-in')
    window.scrollTo(0, 0)
    paintBar()
    slot.querySelector('[data-read]')?.addEventListener('click', () => speak(q.speak ?? q.prompt))
    slot.querySelector('[data-read-passage]')?.addEventListener('click', () => speak(q.passage ?? ''))
    if (q.autoSpeak && wantsReadAloud(q, { band1, lesson, passageOpen: true })) speak(q.speak ?? q.prompt)
    const group = find(slot, '[role="group"]')
    unbindChoices()
    unbindChoices = bindChoices(group, (i) => answer(q, group, i))
  }

  const answer = (q: Question, group: HTMLElement, picked: number) => {
    stopSpeaking()
    const correctIndex = q.choices.indexOf(q.answer)
    const right = picked === correctIndex
    run.dirty = true
    markAnswer(group, picked, correctIndex, FEEDBACK_ID)
    run.streak = right ? run.streak + 1 : 0
    if (right) run.correct += 1
    run.states = run.states.map((s, i) => (i === run.index ? (right ? 'right' : 'wrong') : s))
    run.answers.push({ skill: q.skill ?? 'lesson', ok: right })
    run.detail.push({ s: q.skill ?? 'lesson', ok: right, q: detailPrompt(q, q.visual ? visualWords(q.visual) : ''), a: q.choices[picked] ?? '', c: q.answer })
    sound.play(right ? (run.streak === 3 || run.streak === 5 ? 'streak3' : 'correct') : 'wrong')
    paintBar()
    const last = run.index + 1 >= plan.questions.length
    const headline = right ? correctHeadline(run.correct - 1, run.streak, q.restate ?? q.answer) : wrongHeadline(q.answer, lesson)
    const next = showFeedback(feedback, { right, headline, explanation: lesson ? undefined : q.explain, nextLabel: last ? 'See my score' : 'Next' })
    next?.addEventListener('click', () => advance(), { once: true })
  }

  const advance = () => {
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
    const total = plan.questions.length
    const m = app.store.model()
    if (source.kind === 'subject') {
      const ids = [...new Set(plan.questions.map((q) => q.passageId).filter((id): id is string => Boolean(id)))]
      saveProgress(window.localStorage, m.childId, afterSet(loadProgress(window.localStorage, m.childId), source.subject, run.answers, ids))
    }
    const summary: SetSummary = { source, lessonTitle: plan.lessonTitle, questions: plan.questions, detail: run.detail, correct: run.correct, total, balanceBefore: m.balanceSeconds }
    const results = renderResults(app, summary)
    ctx.addCleanup(results.cleanup)
    const outcome = await app.store
      .completeQuest({ questId: ctx.start.questId, subject: plan.subject, correct: run.correct, total, lessonId: plan.lessonId, detail: cleanDetail(run.detail) })
      .catch(() => null)
    if (!ctx.isDisposed()) results.settle(outcome)
  }

  const leave = () => {
    if (!run.dirty) return goLearn(app)
    void confirmSheet({ title: 'Leave this set?', line: 'Your answers so far won’t count.', confirmLabel: 'Leave', cancelLabel: 'Keep going' }).then((yes) => {
      if (yes && !ctx.isDisposed()) goLearn(app)
    })
  }
  const onEnter = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || !feedback.querySelector('[data-next]') || document.activeElement?.closest('[data-next]')) return
    e.preventDefault()
    find<HTMLButtonElement>(feedback, '[data-next]').click()
  }
  find(frame, '[data-leave]').addEventListener('click', leave)
  document.addEventListener('keydown', onEnter)
  ctx.addCleanup(() => {
    unbindChoices()
    document.removeEventListener('keydown', onEnter)
    clearFeedback(feedback)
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

export function renderPractice(app: App, source: QuestSource): Cleanup {
  let disposed = false
  const cleanups: (() => void)[] = []
  const cleanup = () => {
    disposed = true
    stopSpeaking()
    cleanups.splice(0).forEach((fn) => fn())
  }
  const m = app.store.model()
  if (source.kind === 'lesson' && !m.lessons.some((l) => l.id === source.lessonId)) {
    showToast('That lesson isn’t here any more.')
    queueMicrotask(() => goLearn(app))
    return cleanup
  }
  const stopLoading = loading(app)
  const subject = source.kind === 'subject' ? source.subject : 'lesson'
  void app.store
    .startQuest(subject, source.kind === 'lesson' ? source.lessonId : null)
    .catch((): QuestStart => ({ questId: null, total: m.settings.questionsPerQuest, notice: null }))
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
      runSet({ app, source, plan, start, isDisposed: () => disposed, addCleanup: (fn) => cleanups.push(fn) })
    })
  return cleanup
}

