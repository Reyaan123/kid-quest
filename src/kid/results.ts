/**
 * Results (K4, DESIGN 15.6, v2): one centred column. The score, then the moment the product exists
 * for: a "+10 min" chip drops onto the ring, the ring fills and the number counts up by exactly the
 * minutes granted. One honest outcome line, the streak, and the next step.
 */
import type { Question } from '../logic/types'
import { esc, find, html } from '../shared/dom'
import { Check, ChevronDown, icon, X } from '../shared/icons'
import { sound } from '../shared/sound'
import { animateJar, button, chip, streakRow } from '../shared/ui'
import { goLearn, goPlay, type App, type QuestSource } from './app'
import type { QuestDetail } from './cache'
import { blockCopy, minutesText, streakText, SUBJECT_NAMES } from './copy'
import { mountFrame } from './frame'
import { jarName, kidJar, setJarUnit } from './jarKit'
import { capReached, serverNow, type KidModel, type QuestOutcome } from './model'
import { subjectLine } from './practiceView'
import { speak } from './speech'

export interface SetSummary {
  readonly source: QuestSource
  readonly lessonTitle: string | null
  readonly questions: readonly Question[]
  readonly detail: readonly QuestDetail[]
  readonly correct: number
  readonly total: number
  readonly balanceBefore: number
}

/** quest_replaced (round 2 `one_open_quest`). */
export const REPLACED_LINE = 'This set was opened on another screen. Start a new one.'

/** DESIGN 3.4 results lines. Never mentions minutes that weren't granted. */
export function outcomeLine(o: QuestOutcome | null, correct: number, total: number, passMark: number, _cap?: number): string {
  if (!o) return 'This set couldn’t be saved, so it didn’t add minutes.'
  if (o.tooFast) return 'That was too quick to count. Take your time and try another set.'
  if (o.unrewarded) return 'This set was practice only, so it doesn’t add minutes.'
  if (o.replaced) return REPLACED_LINE
  if (o.rejected) return 'This set couldn’t be saved, so it didn’t add minutes.'
  if (!o.passed) return `You need ${Math.min(passMark, total)} right to add minutes. Try again.`
  if (o.queued) return 'That’s a pass. Your minutes will be added when this device is online again.'
  const added = Math.floor(o.secondsAwarded / 60)
  if (o.capped && added > 0) return `That’s a pass. ${minutesText(added)} added. That’s all you can add today.`
  if (o.capped || added === 0) return `That’s a pass. You already added all your minutes today. It still counts for your streak.`
  return `${correct === total ? 'Every one right.' : 'That’s a pass.'} ${minutesText(added)} added to your jar.`
}

/** Pass and play allowed: Go play. A miss: Try again. Always a quiet way back to the subject list. */
export function resultActions(o: { passed: boolean; canGo: boolean; subjectName: string; lesson: boolean }): { primary: string; secondary: string | null } {
  const again = o.lesson ? 'Do it again' : `Another ${o.subjectName} set`
  if (!o.passed) return { primary: 'Try again', secondary: o.canGo ? 'Go play' : null }
  if (o.canGo) return { primary: 'Go play', secondary: again }
  return { primary: again, secondary: null }
}

function answersList(s: SetSummary): string {
  const rows = s.detail
    .map((d, i) => {
      const q = s.questions[i]
      const mark = d.ok ? `<span class="kid-mark kid-mark--right">${icon(Check, { size: 14, label: 'Right' })}</span>` : `<span class="kid-mark kid-mark--miss">${icon(X, { size: 14, label: 'Not this one' })}</span>`
      const picked = d.ok ? `You picked ${d.a}` : `You picked ${d.a}. The answer is ${d.c}.`
      // Fill-in items show their sentence too, so the child can tell which question it was (N16).
      const sentence = q?.sentence ? `<p class="kid-answer__sentence">${esc(q.sentence)}</p>` : ''
      return `<li class="kid-answer">${mark}<div class="kid-answer__text"><p class="kid-answer__q">${esc(q?.prompt ?? d.q)}</p>${sentence}<p class="k-small ink-2">${esc(picked)}</p></div></li>`
    })
    .join('')
  return `
    <details class="kid-answers">
      <summary class="kid-answers__summary"><span>See my answers</span>${icon(ChevronDown, { size: 20 })}</summary>
      <ol class="kid-answers__list" role="list">${rows}</ol>
    </details>`
}

/**
 * When play is closed, say why there is no "Go play" (child critique N12): "Play opens at 3:00 pm."
 * An empty jar is not a reason here (the set may just have filled it).
 */
export function playClosedLine(m: KidModel): string {
  if (m.playState.canPlay || m.playState.block === 'empty') return ''
  const copy = blockCopy(m.playState, { parentName: m.parentName, timeZone: m.timeZone, minutesPerSet: m.settings.minutesPerQuest, band1: m.settings.difficulty === 1, now: serverNow(m), capped: capReached(m) })
  return copy ? copy.homeLine : ''
}

export interface ResultsHandle {
  settle(outcome: QuestOutcome | null): void
  cleanup(): void
}

export function renderResults(app: App, s: SetSummary): ResultsHandle {
  const m = app.store.model()
  const cap = m.settings.dailyMaxMinutes
  const band1 = m.settings.difficulty === 1
  const name = s.source.kind === 'lesson' ? (s.lessonTitle ?? 'Lesson') : SUBJECT_NAMES[s.source.subject]
  const view = html(`
    <div class="kid-results" data-view="results">
      ${subjectLine(s.source, s.lessonTitle)}
      <h1 class="kid-results__score tnum" tabindex="-1">${s.correct} of ${s.total} right</h1>
      <div class="kid-results__jar" data-jar>
        <span class="kid-results__gain" data-gain aria-hidden="true"></span>
        ${kidJar({ balance: s.balanceBefore / 60, cap, size: 'results', seconds: s.balanceBefore })}
      </div>
      <p class="kid-results__line" role="status" data-line>Saving…</p>
      <p class="kid-results__closed" data-closed hidden></p>
      <div class="kid-results__streak" data-streak></div>
      <div class="kid-results__actions" data-actions hidden></div>
      ${answersList(s)}
    </div>`)
  const { cleanup } = mountFrame(app, view, { pageClass: 'kid-page--results' })
  find<HTMLElement>(view, 'h1').focus({ preventScroll: true })
  const abort = new AbortController()
  // Saving can take up to 4 s; after that the store settles for "saved, will sync".
  const slow = window.setTimeout(() => {
    const line = view.querySelector('[data-line]')
    if (line && line.textContent === 'Saving…') line.textContent = 'Saving… This is taking a moment.'
  }, 4000)

  const actions = (passed: boolean) => {
    const now = app.store.model()
    const canGo = now.playState.canPlay && now.balanceSeconds > 0
    const plan = resultActions({ passed, canGo, subjectName: name, lesson: s.source.kind === 'lesson' })
    const attr = (label: string) => (label === 'Go play' ? { 'data-go': '' } : { 'data-again': '' })
    const box = find(view, '[data-actions]')
    box.innerHTML =
      button({ label: plan.primary, variant: 'primary', size: 'L', block: true, attrs: attr(plan.primary) }) +
      (plan.secondary ? button({ label: plan.secondary, variant: 'gray', size: 'L', block: true, attrs: attr(plan.secondary) }) : '') +
      button({ label: 'Choose a subject', variant: 'quiet', size: 'M', attrs: { 'data-back': '' } })
    box.hidden = false
    box.querySelector('[data-go]')?.addEventListener('click', () => goPlay(app))
    box.querySelectorAll('[data-again]').forEach((b) => b.addEventListener('click', () => app.go({ name: 'practice', source: s.source })))
    box.querySelector('[data-back]')?.addEventListener('click', () => goLearn(app))
  }

  const fill = (outcome: QuestOutcome) => {
    const after = app.store.model().balanceSeconds
    const added = Math.floor(outcome.secondsAwarded / 60)
    if (added <= 0 || after <= s.balanceBefore) return
    const jarEl = find(view, '[data-jar]')
    const gain = find(view, '[data-gain]')
    gain.innerHTML = chip(`+${added} min`, 'minutes')
    gain.classList.add('is-in')
    const from = Math.floor(s.balanceBefore / 60)
    const to = Math.floor(after / 60)
    // The chip lands first, then the ring fills.
    window.setTimeout(() => {
      if (abort.signal.aborted) return
      void animateJar(jarEl, {
        from,
        to,
        cap,
        signal: abort.signal,
        onTick: (i) => sound.tick(i),
        onFrame: (minutes) => setJarUnit(jarEl, minutes),
      }).then(() => {
        jarEl.querySelector('svg.jar__svg')?.setAttribute('aria-label', jarName(to, cap, false))
        gain.classList.add('is-done')
      })
    }, 380)
  }

  return {
    settle(outcome) {
      window.clearTimeout(slow)
      const now = app.store.model()
      const line = outcomeLine(outcome, s.correct, s.total, now.settings.passMark, cap)
      find(view, '[data-line]').textContent = line
      const days = outcome?.streakDays ?? now.streakDays
      find(view, '[data-streak]').innerHTML = now.streakWeek.length
        ? `<p class="kid-results__streak-line">${esc(streakText(days))}</p>${streakRow(days, [...now.streakWeek], band1)}`
        : ''
      const passed = Boolean(outcome?.passed && !outcome.tooFast && !outcome.rejected)
      sound.play(passed ? 'pass' : 'noPass')
      if (outcome) fill(outcome)
      actions(passed)
      const closed = playClosedLine(app.store.model())
      const closedEl = find(view, '[data-closed]')
      closedEl.textContent = closed
      closedEl.hidden = closed === ''
      if (band1) speak([`${s.correct} of ${s.total} right.`, line, closed].filter(Boolean).join(' '))
    },
    cleanup() {
      window.clearTimeout(slow)
      abort.abort()
      cleanup()
    },
  }
}
