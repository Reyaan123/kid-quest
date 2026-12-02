/** Lesson builder: AI/RAG generation with a free offline fallback, then review, save, publish. */
import { icon } from '../shared/art'
import { esc, find, html, toast } from '../shared/dom'
import { generateLesson, getLesson, listMaterials, saveLesson, searchMaterials } from './apiLessons'
import { openAssignSheet } from './assign'
import {
  buildFallbackDraft, draftFromRow, emptyDraft, isAiOff, parseGenerated, toPayload, validateDraft,
  type Draft, type LessonStatus,
} from './draft'
import { mountDraftEditor, type DraftEditor } from './draftEditor'
import { passagesFor } from './materialRules'
import type { MaterialRow } from './types'
import { previewCard } from './visuals'
import { confirmDialog, emptyNote, failed, field, onAction, pageHeader, withBusy, type Mount } from './ui'

const COUNTS = [3, 5, 8, 10]

function startCard(materials: readonly MaterialRow[]): string {
  const picks = materials.length
    ? `<div class="pill-row">${materials.map((m) => `<label class="pill-check"><input type="checkbox" name="mat" value="${esc(m.id)}"> ${esc(m.title)}</label>`).join('')}</div>`
    : '<p class="muted small">No materials yet. <a href="#lessons/materials">Add some</a> so the AI can use your own content.</p>'
  return `<div><h2>Start a lesson</h2><p class="muted small">Enter a topic, or paste your own reading text. You review every question before students see it.</p></div>
    ${field('Topic', '<input id="topic" maxlength="60" placeholder="How plants make food">')}
    <div class="field">Use these materials (optional)${picks}</div>
    <div class="form-grid">${field('Number of questions', `<select id="count">${COUNTS.map((n) => `<option value="${n}"${n === 5 ? ' selected' : ''}>${n}</option>`).join('')}</select>`)}</div>
    ${field('Or paste the lesson text', '<textarea id="typed" placeholder="Paste or type a short reading passage..."></textarea>', 'The free question maker turns this text into fill-in-the-blank questions.')}
    <div class="row"><button class="btn btn--primary" type="button" data-action="ai">${icon('spark', 18)} Write lesson with AI</button>
      <button class="btn btn--soft" type="button" data-action="offline">Make questions from my text</button></div>`
}

export const mountBuilder: Mount = (host, ctx, id) => {
  host.innerHTML = pageHeader(id ? 'Edit lesson' : 'New lesson', { back: '#lessons' })
  const body = html('<div class="stack"></div>')
  host.append(body)
  let alive = true
  let status: LessonStatus = 'draft'

  const open = async (): Promise<void> => {
    let initial: Draft = emptyDraft()
    let materials: MaterialRow[] = []
    if (id) {
      const r = await getLesson(id)
      if (!alive) return
      if (failed(r)) return void (body.innerHTML = emptyNote('We could not open this lesson.'))
      initial = draftFromRow(r.data)
      status = r.data.status
    } else {
      const m = await listMaterials()
      materials = m.ok ? m.data.filter((x) => x.chunks > 0) : []
      if (!alive) return
    }
    body.innerHTML = `${id ? '' : '<div class="card stack" id="start"></div>'}
      <div class="builder-grid" id="draft-card"${id ? '' : ' hidden'}>
        <div class="card stack"><div id="editor" class="stack"></div><div class="row" id="actions"></div></div>
        <aside class="card preview" id="preview" aria-label="Student preview"></aside></div>`
    const start = id ? null : find(body, '#start')
    if (start) start.innerHTML = startCard(materials)
    const editor = mountDraftEditor(find(body, '#editor'), initial)
    const drawPreview = () => void (find(body, '#preview').innerHTML = previewCard(editor.get()))
    const editorEl = find(body, '#editor')
    editorEl.addEventListener('input', drawPreview)
    new MutationObserver(drawPreview).observe(editorEl, { childList: true })
    drawPreview()
    wire(editor, start)
    drawActions()
  }

  const drawActions = () => {
    const published = status === 'published'
    find(body, '#actions').innerHTML = `<button class="btn btn--green" type="button" data-action="save">Save${published ? '' : ' draft'}</button>
      <button class="btn btn--primary" type="button" data-action="${published ? 'unpublish' : 'publish'}">${published ? 'Unpublish' : 'Publish'}</button>
      <button class="btn btn--soft" type="button" data-action="remake">Remake questions from text</button>
      <button class="btn btn--soft" type="button" data-action="assign">Assign</button>`
  }

  const wire = (editor: DraftEditor, start: HTMLElement | null) => {
    const card = find(body, '#draft-card')
    const show = (d: Draft) => {
      editor.set(d)
      card.hidden = false
      card.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
    const read = () => ({
      topic: find<HTMLInputElement>(start ?? body, '#topic').value.trim(),
      typed: find<HTMLTextAreaElement>(start ?? body, '#typed').value,
      count: Number(find<HTMLSelectElement>(start ?? body, '#count').value) || 5,
      ids: [...(start ?? body).querySelectorAll<HTMLInputElement>('input[name="mat"]:checked')].map((i) => i.value),
    })

    const persist = async (next: LessonStatus): Promise<boolean> => {
      const d = editor.get()
      const v = validateDraft(d, next === 'published')
      if (v.errors.length) {
        toast(v.errors[0] ?? 'Please check the lesson.', 'warn')
        return false
      }
      const r = await saveLesson(ctx.userId, d.id, toPayload(d, v.questions, next))
      if (failed(r)) return false
      status = next
      if (!d.id) ctx.go(`#lessons/edit/${r.data.id}`)
      else drawActions()
      return true
    }

    const aiFlow = async (): Promise<void> => {
      const { topic, typed, count, ids } = read()
      if (!topic && !typed.trim()) return void toast('Enter a topic or paste some lesson text.', 'warn')
      const r = await generateLesson(topic || 'Lesson', count, ids)
      if (r.ok) {
        const d = parseGenerated(r.data, topic)
        if (!d) return void toast('The AI did not return usable questions. Try again or use the free question maker.', 'warn')
        show(d)
        return void toast('Draft ready. Please review every question.', 'good')
      }
      if (!isAiOff(r)) return void toast(r.error, 'warn')
      const found = !typed.trim() && topic ? await searchMaterials(topic, 6) : null
      const passages = found?.ok ? passagesFor(found.data, ids) : []
      const d = buildFallbackDraft({ topic, typedText: typed, passages }, count, Math.random)
      if (!d.text) return void toast('AI writing is off. Paste your lesson text, or add materials about this topic, then try again.', 'warn')
      show(d)
      toast(d.questions.length ? 'AI writing is off. Made questions with the free question maker.' : 'AI writing is off, and the text was too short for questions. Add more text or write questions by hand.', d.questions.length ? 'info' : 'warn')
    }

    /** One flag for Save / Publish / Unpublish so two of them can never be in flight together. */
    let saving = false
    const setSaveButtons = (disabled: boolean) =>
      body.querySelectorAll<HTMLButtonElement>('#actions [data-action="save"], #actions [data-action="publish"], #actions [data-action="unpublish"]').forEach((b) => {
        b.disabled = disabled
      })
    const exclusive = async (run: () => Promise<unknown>): Promise<void> => {
      if (saving) return
      saving = true
      setSaveButtons(true)
      try {
        await run()
      } finally {
        saving = false
        setSaveButtons(false)
      }
    }

    onAction(body, {
      ai: (b) => withBusy(b as HTMLButtonElement, aiFlow),
      offline: () => {
        const { topic, typed, count } = read()
        if (!typed.trim()) return void toast('Paste the lesson text first.', 'warn')
        const d = buildFallbackDraft({ topic, typedText: typed, passages: [] }, count, Math.random)
        show(d)
        toast(d.questions.length ? 'Questions made. Please review them.' : 'We could not find enough full sentences. Try a longer text.', d.questions.length ? 'good' : 'warn')
      },
      remake: async () => {
        const d = editor.get()
        const made = buildFallbackDraft({ topic: d.title, typedText: d.text, passages: [] }, 5, Math.random)
        if (made.questions.length === 0) return void toast('The reading text needs a few full sentences first.', 'warn')
        if (d.questions.length && !(await confirmDialog('Replace the current questions with new ones?', 'Replace'))) return
        editor.set({ ...d, questions: made.questions })
      },
      save: () => exclusive(async () => void ((await persist(status)) && toast('Saved.', 'good'))),
      publish: () => exclusive(async () => void ((await persist('published')) && toast('Published. Assigned students can see it.', 'good'))),
      unpublish: () => exclusive(async () => void ((await persist('draft')) && toast('Moved back to drafts.', 'good'))),
      assign: async () => {
        const d = editor.get()
        if (!d.id) return void toast('Save the lesson first, then assign it.', 'warn')
        await openAssignSheet(ctx, d.id, d.title || 'Lesson', status === 'published')
      },
    })
  }

  open().catch(() => undefined)
  return () => {
    alive = false
  }
}
