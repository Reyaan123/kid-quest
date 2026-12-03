/**
 * Learn tab (DESIGN 15.4, v2). Phone, top to bottom: greeting, a compact jar card (ring with the
 * number and today's earning beside it), Practice (in the first viewport, child critique 8), teacher
 * lessons, the streak and a one-line intro. From 768 px: the jar and streak on the left, Practice as a
 * 2 × 2 grid of large subject tiles on the right.
 */
import type { Subject } from '../logic/types'
import { esc, html } from '../shared/dom'
import { BookOpen, Calculator, ChevronRight, Clock, icon, Lock, Moon, Pause, School, Shapes, SpellCheck, Volume2, X, type IconNode } from '../shared/icons'
import { chip, iconSquare, jarGlyph, list, listRow, progressBar, sectionFooter, sectionHeader, streakRow } from '../shared/ui'
import type { App, Cleanup, QuestSource } from './app'
import { blockCopy, minutesText, minutesUnit, streakText, SUBJECT_NAMES } from './copy'
import { mountFrame } from './frame'
import { bindGrownup, grownupButton } from './grownup'
import { kidJar } from './jarKit'
import { capReached, serverNow, type KidModel } from './model'

const SUBJECT_ICONS: Record<Subject, IconNode> = { math: Calculator, spelling: SpellCheck, reading: BookOpen, patterns: Shapes }
const SUBJECT_TONE = { math: 'math', spelling: 'words', reading: 'reading', patterns: 'logic' } as const
const BLOCK_ICONS: Record<string, IconNode> = { paused: Pause, before_window: Clock, after_window: Lock, empty: Lock, bedtime: Moon }
/** Share of a Words set that comes from the grown-up's spelling list (bank/select.ts LIST_SHARE). */
const LIST_SHARE = 0.6

/** The level the practice memory holds for a subject (read without loading the question banks). */
export function storedLevel(raw: string | null, band: number, subject: Subject): number {
  try {
    const memory = JSON.parse(raw ?? 'null') as { band?: unknown; subjects?: Record<string, { level?: unknown }> } | null
    if (!memory || (memory.band !== undefined && memory.band !== band)) return 1
    const level = memory.subjects?.[subject]?.level
    return level === 2 || level === 3 ? level : 1
  } catch {
    return 1
  }
}

function header(m: KidModel): string {
  const first = m.name.trim().split(/\s+/)[0] ?? ''
  return `
    <header class="kid-head">
      <h1 class="k-title" tabindex="-1">${first ? `Hi, ${esc(first)}` : 'Hi there'}</h1>
      ${grownupButton()}
    </header>`
}

function statusLines(m: KidModel): { earned: string; block: string } {
  const cap = m.settings.dailyMaxMinutes
  const earned = Math.floor(m.earnedTodaySeconds / 60)
  const copy = blockCopy(m.playState, { parentName: m.parentName, timeZone: m.timeZone, minutesPerSet: m.settings.minutesPerQuest, band1: m.settings.difficulty === 1, now: serverNow(m) })
  const earnedLine = capReached(m) ? `You added all ${cap} minutes today.` : `Earned ${earned} of ${cap} today`
  return { earned: earnedLine, block: copy && m.playState.block !== 'empty' ? copy.homeLine : '' }
}

function jarCard(m: KidModel): string {
  const cap = m.settings.dailyMaxMinutes
  const minutes = Math.floor(m.balanceSeconds / 60)
  const lines = statusLines(m)
  const earned = Math.floor(m.earnedTodaySeconds / 60)
  const bar = capReached(m) ? '' : progressBar({ value: earned, max: cap, label: 'Earned today', earned: true, valueText: `${earned} of ${cap} minutes` })
  const blockLine = lines.block
    ? `<p class="kid-jar__note">${icon(BLOCK_ICONS[m.playState.block] ?? Lock, { size: 16 })}<span>${esc(lines.block)}</span></p>`
    : ''
  const say = m.settings.difficulty === 1 ? `<button type="button" class="kid-say kid-jar__say" data-say-status aria-label="Hear this">${icon(Volume2, { size: 22 })}</button>` : ''
  const readout = minutes === 0 && m.balanceSeconds > 0 ? `0:${String(m.balanceSeconds % 60).padStart(2, '0')}` : String(minutes)
  return `
    <section class="kid-card kid-jar" aria-label="Your jar">
      ${kidJar({ balance: m.balanceSeconds / 60, cap, readout: 'none', withCap: true, seconds: m.balanceSeconds })}
      <div class="kid-jar__side">
        <p class="kid-jar__readout" aria-hidden="true"><span class="kid-jar__number tnum">${esc(readout)}</span><span class="kid-jar__unit">${minutesUnit(minutes)}</span></p>
        <p class="kid-jar__earned">${esc(lines.earned)}</p>
        ${bar}
      </div>
      ${say}
      ${blockLine}
    </section>`
}

function streakCard(m: KidModel): string {
  if (m.streakWeek.length === 0) return ''
  return `
    <section class="kid-card kid-streak" aria-label="Streak">
      <p class="kid-streak__title">${esc(streakText(m.streakDays))}</p>
      ${streakRow(m.streakDays, [...m.streakWeek], m.settings.difficulty === 1)}
    </section>`
}

function introLine(): string {
  return `
    <section class="kid-intro" aria-label="How Minute Jar works">
      <span class="kid-intro__glyph">${jarGlyph(0.56, 28)}</span>
      <p class="kid-intro__text">Practice adds minutes to your jar. Videos and games use them up. Your grown-up sets the rules.</p>
      <button type="button" class="icon-btn kid-intro__done" data-intro-done aria-label="Got it, hide this">${icon(X, { size: 20 })}</button>
    </section>`
}

function rewardChip(app: App, m: KidModel): string {
  if (!app.online()) return chip('Practice only')
  if (capReached(m)) return chip('Done for today')
  return chip(`+${m.settings.minutesPerQuest} min`, 'minutes')
}

function practiceSub(m: KidModel, subject: Subject, level: number): string {
  if (subject === 'spelling' && m.wordList.length > 0) {
    const fromList = Math.min(m.wordList.length, Math.round(m.settings.questionsPerQuest * LIST_SHARE))
    return `Level ${level} · ${fromList} from your spelling list`
  }
  return `Level ${level}`
}

/** Children take about 35 s per question. */
const SECONDS_PER_QUESTION = 35

/** One button per subject: an inset-grouped row on phones, a large tile from 768 px. */
function practiceSection(app: App, m: KidModel): string {
  const reward = rewardChip(app, m)
  const memory = (() => {
    try {
      return window.localStorage.getItem(`mj.skillstats.${m.childId}`)
    } catch {
      return null
    }
  })()
  const items = m.subjects
    .map((s) => {
      const level = storedLevel(memory, m.settings.difficulty, s)
      return `
        <li class="kid-subj">
          <button type="button" class="kid-subj__btn" data-subject="${s}">
            <span class="kid-subj__icon">${iconSquare(SUBJECT_ICONS[s], { subject: SUBJECT_TONE[s], size: 48 })}</span>
            <span class="kid-subj__text"><span class="kid-subj__title">${esc(SUBJECT_NAMES[s])}</span><span class="kid-subj__sub">${esc(practiceSub(m, s, level))}</span></span>
            <span class="kid-subj__trail">${reward}${icon(ChevronRight, { size: 20, className: 'kid-subj__chevron' })}</span>
          </button>
        </li>`
    })
    .join('')
  return `
    <section class="section kid-practice-list" aria-labelledby="practice-h">
      ${sectionHeader({ title: 'Practice', id: 'practice-h' })}
      <ul class="kid-subjects" role="list">${items}</ul>
      ${sectionFooter(`${m.settings.questionsPerQuest} questions in a set. About ${minutesText(Math.max(1, Math.round((m.settings.questionsPerQuest * SECONDS_PER_QUESTION) / 60)))}.`)}
    </section>`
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

/** What the speaker on the jar card says (K–1). */
function statusSpeech(m: KidModel): string {
  const lines = statusLines(m)
  return [`You have ${minutesText(Math.floor(m.balanceSeconds / 60))} in your jar.`, lines.block].filter(Boolean).join(' ')
}

export function renderHome(app: App): Cleanup {
  const m = app.store.model()
  const intro = app.device.get().seenIntro ? '' : introLine()
  const view = html(`
    <div class="kid-home" data-view="learn">
      ${header(m)}
      <div class="kid-home__grid">
        <div class="kid-home__side">${jarCard(m)}<div class="kid-home__streak kid-home__streak--wide">${streakCard(m)}</div></div>
        <div class="kid-home__main">${practiceSection(app, m)}${lessonList(m)}<div class="kid-home__streak kid-home__streak--phone">${streakCard(m)}</div>${intro}</div>
      </div>
    </div>`)
  const onClick = (e: Event) => {
    const target = e.target as HTMLElement
    const subject = target.closest<HTMLElement>('[data-subject]')?.dataset.subject as Subject | undefined
    const lesson = target.closest<HTMLElement>('[data-lesson]')?.dataset.lesson
    const source: QuestSource | null = subject ? { kind: 'subject', subject } : lesson ? { kind: 'lesson', lessonId: lesson } : null
    if (source) return app.go({ name: 'practice', source })
    if (target.closest('[data-say-status]')) {
      void import('./speech').then((s) => s.speak(statusSpeech(app.store.model())))
      return
    }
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
