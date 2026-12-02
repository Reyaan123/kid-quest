import { icon } from '../shared/art'
import { esc, find, toast } from '../shared/dom'
import { deleteMaterial, ingestMaterial, insertMaterial, listMaterials, searchMaterials } from './apiLessons'
import { timeAgo } from './format'
import { lessonsNav } from './lessons'
import {
  MATERIAL_MAX_CHARS, MATERIAL_TITLE_MAX, cleanMaterial, excerpt, isTextFile, similarityLabel, titleFromFileName, validateMaterial,
} from './materialRules'
import type { MaterialRow } from './types'
import { confirmDialog, emptyNote, failed, field, onAction, onSubmit, pageHeader, str, withBusy, type Mount } from './ui'

function materialRow(m: MaterialRow, now: Date): string {
  const note = m.chunks > 0 ? `${m.chunks} passage${m.chunks === 1 ? '' : 's'} ready for search` : 'Not indexed yet'
  return `<div class="list-item"><div class="list-icon">${icon('book', 20)}</div>
    <div class="grow"><div class="title">${esc(m.title)}</div><div class="sub">${esc(note)} &middot; ${esc(timeAgo(m.created_at, now))}</div></div>
    ${m.chunks === 0 ? `<button class="btn btn--soft btn--sm" type="button" data-action="index" data-id="${esc(m.id)}">Index</button>` : ''}
    <button class="icon-btn" type="button" data-action="delete" data-id="${esc(m.id)}" aria-label="Delete ${esc(m.title)}">${icon('trash', 18)}</button></div>`
}

const readFile = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(file)
  })

export const mountMaterials: Mount = (host, ctx) => {
  host.innerHTML = `${pageHeader('Lessons')}${lessonsNav('materials')}
    <div class="cols">
      <form class="card stack" id="add" novalidate>
        <div><h2>Add teaching material</h2><p class="muted small">Paste text or upload a .txt or .md file. We split it into passages so the lesson builder can find the right parts.</p></div>
        ${field('Title', `<input name="title" maxlength="${MATERIAL_TITLE_MAX}" placeholder="Chapter 3: Plants">`)}
        ${field('Text', '<textarea name="content" placeholder="Paste your notes here..."></textarea>', `Up to ${MATERIAL_MAX_CHARS.toLocaleString()} characters.`)}
        <div class="row"><button class="btn btn--green" type="submit">Save and index</button>
          <label class="btn btn--soft" style="cursor:pointer">${icon('plus', 16)} Upload file<input id="file" type="file" accept=".txt,.md,.markdown,text/plain,text/markdown" hidden></label></div>
      </form>
      <div class="stack">
        <div class="card stack"><h2>Your library</h2><div id="lib">${emptyNote('Loading...')}</div></div>
        <div class="card stack"><div><h2>Search my materials</h2><p class="muted small">Try a question and see which passages match best.</p></div>
          <form class="row" id="find" novalidate><input name="q" style="flex:1;min-width:160px" placeholder="How do plants get food?" aria-label="Search query">
            <button class="btn btn--soft" type="submit">Search</button></form><div id="hits"></div></div>
      </div>
    </div>`
  const lib = find(host, '#lib')
  const hits = find(host, '#hits')
  const form = find<HTMLFormElement>(host, '#add')

  const load = async () => {
    const r = await listMaterials()
    if (failed(r)) return void (lib.innerHTML = emptyNote('We could not load your library.'))
    const now = new Date()
    lib.innerHTML = r.data.length ? `<div class="list">${r.data.map((m) => materialRow(m, now)).join('')}</div>` : emptyNote('Nothing here yet. Add your first material.')
  }
  const index = async (id: string): Promise<void> => {
    const r = await ingestMaterial(id)
    if (failed(r)) return void toast('Saved, but indexing failed. Use Index to try again.', 'warn')
    toast(`Indexed into ${r.data.chunks} passage${r.data.chunks === 1 ? '' : 's'}.`, 'good')
  }
  load().catch(() => undefined)

  find<HTMLInputElement>(host, '#file').addEventListener('change', async (e) => {
    const input = e.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    if (!isTextFile(file.name)) return void toast('Please choose a .txt or .md file.', 'warn')
    if (file.size > MATERIAL_MAX_CHARS * 4) return void toast('That file is too big.', 'warn')
    try {
      const text = await readFile(file)
      find<HTMLTextAreaElement>(form, 'textarea').value = text.slice(0, MATERIAL_MAX_CHARS)
      const title = find<HTMLInputElement>(form, 'input[name="title"]')
      if (!title.value.trim()) title.value = titleFromFileName(file.name)
      if (text.length > MATERIAL_MAX_CHARS) toast('The file was long, so only the first part was kept.', 'warn')
    } catch {
      toast('We could not read that file.', 'warn')
    }
  })

  onSubmit(form, async (data) => {
    const clean = cleanMaterial(str(data, 'title'), str(data, 'content'))
    const problem = validateMaterial(clean.title, clean.content)
    if (problem) return void toast(problem, 'warn')
    const saved = await insertMaterial(ctx.userId, clean.title, clean.content)
    if (failed(saved)) return
    await index(saved.data.id)
    form.reset()
    await load()
  })

  onSubmit(find<HTMLFormElement>(host, '#find'), async (data) => {
    const q = str(data, 'q').trim()
    if (!q) return void toast('Type something to search for.', 'warn')
    const r = await searchMaterials(q, 6)
    if (failed(r)) return
    hits.innerHTML = r.data.length
      ? `<div class="stack">${r.data.map((p) => `<div class="passage"><div class="spread"><b>${esc(p.title)}</b><span class="chip chip--sage">${esc(similarityLabel(p.similarity))}</span></div>
          <p style="margin-top:6px">${esc(excerpt(p.content))}</p></div>`).join('')}</div>`
      : emptyNote('No matching passages. Add and index some materials first.')
  })

  onAction(host, {
    index: (b) =>
      withBusy(b as HTMLButtonElement, async () => {
        await index(b.dataset.id ?? '')
        await load()
      }),
    delete: async (b) => {
      if (!(await confirmDialog('Delete this material and its searchable passages?'))) return
      await withBusy(b as HTMLButtonElement, async () => {
        if (failed(await deleteMaterial(b.dataset.id ?? ''))) return
        await load()
      })
    },
  })
}
