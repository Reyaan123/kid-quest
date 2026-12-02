import { icon } from '../shared/art'
import type { ChildRow } from '../shared/backend'
import { esc, find, html, toast } from '../shared/dom'
import { addBonus, deleteChild, getChild, subscribeChild, updateChild } from './api'
import { mountDevices } from './childDevices'
import { mountLearning } from './childLearning'
import { mountRules } from './childRules'
import { mountVideos } from './childVideos'
import { dailyProgress, formatDuration } from './format'
import { monogram, statRow } from './visuals'
import { confirmDialog, emptyNote, failed, onAction, pageHeader, withBusy, type Cleanup, type Ctx, type Mount } from './ui'

function headMarkup(child: ChildRow): string {
  const p = dailyProgress(child, new Date())
  return `<div class="student-head">${monogram(child.nickname, child.avatar, 'lg')}
      <div class="grow"><h2>${esc(child.nickname)}</h2>
        <div class="muted small">${child.locked ? '<span class="chip chip--berry">Paused</span>' : '<span class="chip chip--sage">Play time on</span>'}</div></div></div>
    ${statRow([
      { label: 'Play time left', value: formatDuration(child.balance_seconds) },
      { label: 'Earned today', value: formatDuration(p.earned), hint: `of ${formatDuration(p.cap)} limit` },
      { label: 'Quests passed', value: String(child.quests_done) },
      { label: 'Stars', value: String(child.stars) },
    ])}`
}

function bankMarkup(child: ChildRow): string {
  const p = dailyProgress(child, new Date())
  return `<div><div class="spread"><h3>Today's limit</h3><span class="muted small num" aria-live="polite">${p.percent}% used</span></div>
      <div class="progress" style="margin-top:8px" role="img" aria-label="${p.percent}% of today's limit earned"><i style="width:${p.percent}%"></i></div></div>
    <div class="row"><span class="muted small">Add bonus time</span><button class="btn btn--soft btn--sm" type="button" data-action="bonus" data-min="5">+5 min</button>
      <button class="btn btn--soft btn--sm" type="button" data-action="bonus" data-min="15">+15 min</button></div>
    <div class="switch-row"><div><b>Pause play time</b><div class="muted small">Videos and games stay locked while this is on.</div></div>
      <button class="switch" type="button" role="switch" aria-label="Pause play time" aria-checked="${child.locked}" data-action="pause"></button></div>`
}

export const mountChild: Mount = (host, ctx, id) => {
  host.innerHTML = pageHeader('Student', { back: '#family' })
  const body = html('<div class="stack"></div>')
  host.append(body)
  const stops: Cleanup[] = []
  let alive = true
  stops.push(() => {
    alive = false
  })

  void (async () => {
    body.innerHTML = emptyNote('Loading...')
    const r = await getChild(id)
    if (!alive) return
    if (failed(r)) return void (body.innerHTML = emptyNote('We could not open this child.'))
    let current = r.data
    find(host, 'h1').textContent = current.nickname
    body.innerHTML = `<div class="stack" id="head"></div><div class="card bank" id="bank"></div>
      <div class="cols"><div class="stack" id="col-a"></div><div class="stack" id="col-b"></div></div>
      <div><button class="btn btn--danger btn--sm" type="button" data-action="remove">${icon('trash', 16)} Remove this student</button></div>`
    const bank = find(body, '#bank')
    const headEl = find(body, '#head')
    const draw = () => {
      headEl.innerHTML = headMarkup(current)
      bank.innerHTML = bankMarkup(current)
    }
    draw()

    const section = (col: string) => {
      const el = html('<div class="card stack"></div>')
      find(body, col).append(el)
      return el
    }
    const mounts: [string, (el: HTMLElement, c: ChildRow, ctx: Ctx) => Cleanup | void][] = [
      ['#col-a', mountDevices], ['#col-a', mountRules], ['#col-b', mountVideos], ['#col-b', mountLearning],
    ]
    for (const [col, mount] of mounts) {
      const stop = mount(section(col), current, ctx)
      if (stop) stops.push(stop)
    }
    onAction(body, {
      bonus: (el) =>
        withBusy(el as HTMLButtonElement, async () => {
          const minutes = Number(el.dataset.min)
          const out = await addBonus(id, minutes)
          if (failed(out)) return
          current = { ...current, balance_seconds: out.data }
          draw()
          toast(`Added ${minutes} minutes.`, 'good')
        }),
      pause: (el) =>
        withBusy(el as HTMLButtonElement, async () => {
          const out = await updateChild(id, { locked: !current.locked })
          if (failed(out)) return
          current = out.data
          draw()
          toast(current.locked ? 'Play time paused.' : 'Play time resumed.', 'good')
        }),
      remove: async () => {
        if (!(await confirmDialog(`Remove ${current.nickname}? Their linked devices, progress and class memberships will be deleted. This cannot be undone.`, 'Remove'))) return
        const out = await deleteChild(id)
        if (failed(out)) return
        toast('Student removed.', 'good')
        ctx.go('#family')
      },
    })
    // Subscribe only after the handlers exist, and merge into the current row so a partial payload can't wipe fields.
    stops.push(subscribeChild(id, (row) => {
      current = { ...current, ...row }
      draw()
    }))
  })()

  return () => stops.forEach((stop) => stop())
}
