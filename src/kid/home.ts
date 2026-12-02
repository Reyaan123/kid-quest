/** Learn tab (DESIGN 15.4): the jar, today's earning, the streak row, practice and teacher lessons. */
import type { Subject } from '../logic/types'
import { esc, html } from '../shared/dom'
import { BookOpen, Calculator, Clock, icon, Lock, Moon, Pause, Play, School, Shapes, SpellCheck, Users, type IconNode } from '../shared/icons'
import { chip, iconSquare, jar, jarGlyph, list, listRow, progressBar, sectionHeader, streakRow } from '../shared/ui'
import type { App, Cleanup, QuestSource } from './app'
import { blockCopy, SUBJECT_NAMES } from './copy'
import { mountFrame } from './frame'
import { bindGrownup, grownupButton } from './grownup'
import { capReached, type KidModel } from './model'

const SUBJECT_ICONS: Record<Subject, IconNode> = { math: Calculator, spelling: SpellCheck, reading: BookOpen, patterns: Shapes }
const SUBJECT_TONE = { math: 'math', spelling: 'words', reading: 'reading', patterns: 'logic' } as const
/** Children take about 35 s per question. */
const SECONDS_PER_QUESTION = 35
const BLOCK_ICONS: Record<string, IconNode> = { paused: Pause, before_window: Clock, after_window: Lock, empty: Lock, bedtime: Moon }

function header(m: KidModel): string {
  const first = m.name.trim().split(/\s+/)[0] ?? ''
  return `
    <header class="kid-head">
      <h1 class="k-title" tabindex="-1">${first ? `Hi, ${esc(first)}` : 'Hi there'}</h1>
      ${grownupButton()}
    </header>`
}

function earnedBlock(m: KidModel): string {
  const cap = m.settings.dailyMaxMinutes
  const earned = Math.floor(m.earnedTodaySeconds / 60)
  if (capReached(m)) return `<p class="k-small ink-2 kid-jar__line">You’ve earned today’s ${cap} minutes. Practice still counts for your streak.</p>`
  return `
    <p class="k-small ink-2 kid-jar__line">Earned ${earned} of ${cap} today</p>
    ${progressBar({ value: earned, max: cap, label: 'Earned today', earned: true, valueText: `${earned} of ${cap} minutes` })}`
}

function blockLine(m: KidModel): string {
  const copy = blockCopy(m.playState, m.parentName, m.timeZone, m.settings.minutesPerQuest)
  if (!copy || m.playState.block === 'empty') return ''
  return `<p class="kid-note">${icon(BLOCK_ICONS[m.playState.block] ?? Lock, { size: 16 })}<span>${esc(copy.homeLine)}</span></p>`
}

function jarBlock(m: KidModel): string {
  const cap = m.settings.dailyMaxMinutes
  return `
    <section class="kid-jar" aria-label="Your jar">
      ${jar({ balance: m.balanceSeconds / 60, cap, withCap: true, seconds: m.balanceSeconds })}
      <div class="kid-jar__meta">${earnedBlock(m)}${blockLine(m)}</div>
    </section>`
}

function streakBlock(m: KidModel): string {
  const n = m.streakDays
  const lead = n === 1 ? '1 day in a row' : n === 0 ? 'Start a streak today' : `${n} days in a row`
  return `
    <section class="kid-streak" aria-label="Streak">
      <p class="k-row">${esc(lead)}</p>
      ${streakRow(n, [...m.streakWeek], m.settings.difficulty === 1)}
    </section>`
}

function introCard(): string {
  const line = (glyph: string, text: string) => `<li class="kid-intro__line">${glyph}<span>${text}</span></li>`
  return `
    <section class="panel kid-intro" aria-labelledby="intro-h">
      <h2 class="k-h2" id="intro-h">How it works</h2>
      <ul class="kid-intro__lines" role="list">
        ${line(jarGlyph(0.56, 24), 'Practice adds minutes to your jar.')}
        ${line(icon(Play, { size: 24 }), 'Videos and games use them up.')}
        ${line(icon(Users, { size: 24 }), 'Your grown-up sets the rules.')}
      </ul>
      <button type="button" class="btn btn--quiet btn--flush" data-intro-done><span class="btn__label">Got it</span></button>
    </section>`
}

function practiceSub(m: KidModel, subject: Subject): string {
  const n = m.settings.questionsPerQuest
  const base = `${n} questions`
  if (subject === 'spelling' && m.wordList.length > 0) {
    const fromList = Math.min(m.wordList.length, Math.round(n * 0.6))
    return `${base} · ${fromList} from your list`
  }
  return `${base} · about ${Math.max(1, Math.round((n * SECONDS_PER_QUESTION) / 60))} min`
}

function practiceList(m: KidModel): string {
  const reward = capReached(m) ? chip('Cap reached') : chip(`+${m.settings.minutesPerQuest} min`, 'minutes')
  const rows = m.subjects.map((s) =>
    listRow({
      title: SUBJECT_NAMES[s],
      sub: practiceSub(m, s),
      lead: iconSquare(SUBJECT_ICONS[s], { subject: SUBJECT_TONE[s], size: 48 }),
      trail: reward,
      action: true,
      chevron: true,
      attrs: { 'data-subject': s },
    }),
  )
  return `<section class="section" aria-labelledby="practice-h">${sectionHeader({ title: 'Practice', id: 'practice-h' })}${list(rows)}</section>`
}

function lessonList(m: KidModel): string {
  if (m.lessons.length === 0) return ''
  const rows = m.lessons.map((l) =>
    listRow({
      title: l.title,
      sub: `${l.teacher ? `${l.teacher} · ` : ''}${l.questions.length === 1 ? '1 question' : `${l.questions.length} questions`}`,
      lead: iconSquare(School, { size: 48 }),
      action: true,
      chevron: true,
      attrs: { 'data-lesson': l.id },
    }),
  )
  return `<section class="section" aria-labelledby="lessons-h">${sectionHeader({ title: 'From your teacher', id: 'lessons-h' })}${list(rows)}</section>`
}

export function renderHome(app: App): Cleanup {
  const m = app.store.model()
  const intro = app.device.get().seenIntro ? '' : introCard()
  const view = html(`
    <div class="kid-home">
      ${header(m)}
      <div class="kid-home__grid">
        <div class="kid-home__side">${jarBlock(m)}${streakBlock(m)}</div>
        <div class="kid-home__main">${intro}${practiceList(m)}${lessonList(m)}</div>
      </div>
    </div>`)
  const onClick = (e: Event) => {
    const target = e.target as HTMLElement
    const subject = target.closest<HTMLElement>('[data-subject]')?.dataset.subject as Subject | undefined
    const lesson = target.closest<HTMLElement>('[data-lesson]')?.dataset.lesson
    const source: QuestSource | null = subject ? { kind: 'subject', subject } : lesson ? { kind: 'lesson', lessonId: lesson } : null
    if (source) return app.go({ name: 'practice', source })
    if (target.closest('[data-intro-done]')) {
      app.device.set((d) => ({ ...d, seenIntro: true }))
      target.closest('.kid-intro')?.remove()
    }
  }
  view.addEventListener('click', onClick)
  const { cleanup } = mountFrame(app, view, { tab: 'learn', offlineBanner: true })
  const stopHold = bindGrownup(view, app)
  return () => {
    view.removeEventListener('click', onClick)
    stopHold()
    cleanup()
  }
}
