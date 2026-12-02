/** Standalone Parent controls: lessons stored on this device. */
import { LIMITS, generateLessonQuestions, newLessonId, upsertLesson } from '../logic/lessons'
import { decodeLesson, extractCode } from '../logic/share'
import { cleanText } from '../logic/store'
import { icon } from '../shared/art'
import { esc, find, toast } from '../shared/dom'
import type { App } from './app'

const QUESTIONS_PER_LESSON = 8

export function lessonsSectionHtml(app: App): string {
  const lessons = app.local?.state().lessons ?? []
  const rows = lessons
    .map(
      (l) => `<li class="list-item">
        <span class="list-icon">${icon('school', 20)}</span>
        <span class="grow"><span class="title">${esc(l.title)}</span><span class="sub">${l.questions.length} questions${l.teacher ? ` · ${esc(l.teacher)}` : ''}</span></span>
        <button class="icon-btn" data-remove-lesson="${esc(l.id)}" aria-label="Remove ${esc(l.title)}">${icon('trash', 18)}</button>
      </li>`,
    )
    .join('')
  return `
    <section class="card stack">
      <h2>Lessons</h2>
      <p class="muted">Add a lesson from a teacher. Your child reads it, then answers questions about it.</p>
      <form class="stack" data-lesson-code>
        <label class="field">Share code from the Parent app
          <textarea name="code" rows="3" placeholder="Paste the code or link here"></textarea>
        </label>
        <div class="row"><button class="btn btn--green btn--sm" type="submit">Add lesson from code</button></div>
      </form>
      <form class="stack" data-lesson-write>
        <h3>Or write one</h3>
        <label class="field">Title <input name="title" maxlength="${LIMITS.title}" required /></label>
        <label class="field">Text to read <textarea name="text" maxlength="${LIMITS.text}" placeholder="Write a few sentences. Questions are made for you." required></textarea></label>
        <div class="row"><button class="btn btn--primary btn--sm" type="submit">Make lesson</button></div>
      </form>
      ${rows ? `<ul class="list list--plain">${rows}</ul>` : ''}
    </section>`
}

export function wireLessons(app: App, view: HTMLElement, refresh: () => void): void {
  const local = app.local
  if (!local) return
  const save = (lesson: Parameters<typeof upsertLesson>[1]) => {
    local.update((s) => ({ ...s, lessons: upsertLesson(s.lessons, lesson) }))
    toast(`Added “${lesson.title}”`, 'good')
    refresh()
  }

  const codeForm = find<HTMLFormElement>(view, '[data-lesson-code]')
  codeForm.addEventListener('submit', (e) => {
    e.preventDefault()
    const code = extractCode(String(new FormData(codeForm).get('code') ?? ''))
    if (!code) return toast('That doesn’t look like a lesson code.', 'warn')
    decodeLesson(code, newLessonId(new Date(), Math.random)).then(save, (err: unknown) =>
      toast(err instanceof Error ? err.message : 'Could not read that code.', 'warn'),
    )
  })

  const writeForm = find<HTMLFormElement>(view, '[data-lesson-write]')
  writeForm.addEventListener('submit', (e) => {
    e.preventDefault()
    const data = new FormData(writeForm)
    const title = cleanText(data.get('title'), LIMITS.title)
    const text = cleanText(data.get('text'), LIMITS.text, true)
    const questions = generateLessonQuestions(text, QUESTIONS_PER_LESSON, Math.random)
    if (!title || questions.length === 0) return toast('Add a title and a few more sentences.', 'warn')
    save({ id: newLessonId(new Date(), Math.random), title, teacher: '', text, questions })
  })

  view.querySelectorAll<HTMLButtonElement>('[data-remove-lesson]').forEach((btn) =>
    btn.addEventListener('click', () => {
      local.update((s) => ({ ...s, lessons: s.lessons.filter((l) => l.id !== btn.dataset.removeLesson) }))
      refresh()
    }),
  )
}
