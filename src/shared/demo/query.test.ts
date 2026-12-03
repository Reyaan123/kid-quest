import { describe, expect, it } from 'vitest'
import { harness, last } from './testkit'

type Row = Record<string, unknown>

describe('from(): reads with RLS', () => {
  it('filters, orders, limits and counts like PostgREST', async () => {
    const h = harness()
    const { data, count, error } = await h.parent.from('quest_log').select('id, subject, correct', { count: 'exact' })
      .eq('child_id', h.ids.maya).gte('correct', 4).order('created_at', { ascending: false }).limit(3)
    expect(error).toBeNull()
    expect((data as Row[]).length).toBe(3)
    expect((data as Row[]).every((r) => Number(r.correct) >= 4)).toBe(true)
    expect(count).toBeGreaterThan(3)
    const ids = (data as Row[]).map((r) => Number(r.id))
    expect(ids).toEqual([...ids].sort((a, b) => b - a))
    const subjects = await h.parent.from('quest_log').select('subject').in('subject', ['reading', 'patterns'])
    expect((subjects.data as Row[]).every((r) => ['reading', 'patterns'].includes(String(r.subject)))).toBe(true)
    const either = await h.parent.from('children').select('nickname').or('nickname.eq.Theo,avatar.eq.purple')
    expect(either.data).toEqual([{ nickname: 'Theo' }])
    const head = await h.parent.from('children').select('*', { count: 'exact', head: true })
    expect([head.data, head.count]).toEqual([null, 2])
  })

  it('renders timestamps as PostgREST does and supports single/maybeSingle', async () => {
    const h = harness()
    const one = await h.parent.from('children').select('*').eq('id', h.ids.maya).single()
    expect((one.data as Row).created_at).toMatch(/\+00:00$/)
    const none = await h.parent.from('children').select('id').eq('nickname', 'Nobody').maybeSingle()
    expect([none.data, none.error]).toEqual([null, null])
    const bad = await h.parent.from('children').select('id').single()
    expect(bad.error?.code).toBe('PGRST116')
    const missing = await h.parent.from('children').select('nope')
    expect(missing.error?.code).toBe('42703')
    const noTable = await h.parent.from('nope').select('*')
    expect(noTable.error?.code).toBe('PGRST205')
  })

  it('embeds relations (to-one, to-many, counts) through the caller’s RLS', async () => {
    const h = harness()
    const members = await h.parent.from('class_members').select('classes(id, name, join_code)').eq('child_id', h.ids.maya)
    expect(members.data).toEqual([{ classes: { id: h.ids.classId, name: 'Room 12', join_code: h.doc().tables.classes[0].join_code } }])
    const kids = await h.parent.from('children').select('nickname, devices(label), lessons:assignments(id)').order('created_at')
    expect((kids.data as Row[]).map((k) => k.devices)).toEqual([[{ label: 'Maya’s iPad' }], [{ label: 'Family iPhone' }]])
    const counts = await h.parent.from('children').select('nickname, quest_log(count)').eq('id', h.ids.theo).single()
    expect(((counts.data as Row).quest_log as Row[])[0].count).toBeGreaterThan(0)
    const lesson = await h.parent.from('lessons').select('title, status').eq('id', h.ids.lesson).single()
    expect(lesson.data).toEqual({ title: 'Frogs grow up', status: 'published' })
  })

  it('shows a device only its own child and nothing of activity or the quest log', async () => {
    const h = harness()
    expect((await h.kid.from('children').select('nickname')).data).toEqual([{ nickname: 'Maya' }])
    expect((await h.kid.from('activity_events').select('id')).data).toEqual([])
    expect((await h.kid.from('quest_log').select('id')).data).toEqual([])
    expect(((await h.kid.from('time_requests').select('child_id')).data as Row[]).every((r) => r.child_id === h.ids.maya)).toBe(true)
    expect((await h.kid.from('quest_tokens').select('*')).error?.code).toBe('42501')
    expect((await h.kid.from('profiles').select('*')).data).toEqual([])
  })
})

describe('from(): writes with grants, checks and triggers', () => {
  it('lets the owner edit rules and logs one rules event, words get a count', async () => {
    const h = harness()
    const before = h.doc().tables.children[0]
    const res = await h.parent.from('children').update({ settings: { ...before.settings, dailyMaxMinutes: 45 } }).eq('id', h.ids.maya).select().single()
    expect(res.error).toBeNull()
    expect((res.data as Row).settings).toMatchObject({ dailyMaxMinutes: 45 })
    await h.parent.from('children').update({ word_list: ['cat', 'dog'] }).eq('id', h.ids.maya)
    await h.parent.from('children').update({ nickname: 'May' }).eq('id', h.ids.maya)
    const events = h.doc().tables.activity_events.filter((e) => e.child_id === h.ids.maya).slice(-2)
    expect(events.map((e) => [e.kind, e.actor, e.data])).toEqual([
      ['rules', 'parent', { changes: [{ key: 'dailyMaxMinutes', from: 60, to: 45 }] }],
      ['words', 'parent', { count: 2 }],
    ])
  })

  it('refuses jar, ledger and pause columns, invalid schedules and devices', async () => {
    const h = harness()
    expect((await h.parent.from('children').update({ balance_seconds: 86400 }).eq('id', h.ids.maya)).error?.code).toBe('42501')
    expect((await h.parent.from('children').update({ locked: true }).eq('id', h.ids.maya)).error?.code).toBe('42501')
    const badSchedule = { ...h.doc().tables.children[0].schedule, wake: '04:00' }
    expect((await h.parent.from('children').update({ schedule: badSchedule }).eq('id', h.ids.maya)).error?.code).toBe('23514')
    expect((await h.parent.from('children').update({ word_list: ['Bad Word!'] }).eq('id', h.ids.maya)).error?.code).toBe('23514')
    const asKid = await h.kid.from('children').update({ nickname: 'Hacker' }).eq('id', h.ids.maya).select()
    expect(asKid.data).toEqual([])
    expect(h.doc().tables.children[0].nickname).toBe('Maya')
    expect((await h.parent.from('time_requests').update({ status: 'approved' }).eq('child_id', h.ids.maya)).error?.code).toBe('42501')
    expect((await h.kid.from('time_requests').insert({ child_id: h.ids.maya, minutes: 5, reason: 'weekend' })).error?.code).toBe('42501')
  })

  it('inserts a child with defaults owned by the caller only', async () => {
    const h = harness()
    const res = await h.parent.from('children').insert({ owner_id: h.ids.parent, nickname: 'Ivy', avatar: 'purple' }).select().single()
    expect(res.status).toBe(201)
    expect(res.data).toMatchObject({ nickname: 'Ivy', balance_seconds: 0, locked: false, videos: [], word_list: [], schedule: { enabled: false } })
    expect((await h.parent.from('children').insert({ owner_id: h.ids.teacher, nickname: 'X' })).error?.code).toBe('42501')
    expect((await h.parent.from('children').insert({ owner_id: h.ids.parent, nickname: 'X', balance_seconds: 5 })).error?.code).toBe('42501')
    expect((await h.parent.from('children').insert({ owner_id: h.ids.parent, nickname: ' ' })).error?.code).toBe('23514')
    expect((await h.kid.from('children').insert({ owner_id: h.ids.mayaDevice, nickname: 'X' })).error?.code).toBe('42501')
  })

  it('cascades a child delete and logs device_unlinked when a device is removed', async () => {
    const h = harness()
    const unlink = await h.parent.from('devices').delete().eq('user_id', h.ids.theoDevice)
    expect(unlink.error).toBeNull()
    expect(last(h.doc().tables.activity_events)).toMatchObject({ kind: 'device_unlinked', child_id: h.ids.theo, data: { label: 'Family iPhone' } })
    const gone = await h.parent.from('children').delete().eq('id', h.ids.maya).select('id')
    expect(gone.data).toEqual([{ id: h.ids.maya }])
    const t = h.doc().tables
    expect([t.devices.some((d) => d.child_id === h.ids.maya), t.quest_log.some((q) => q.child_id === h.ids.maya),
      t.time_requests.some((r) => r.child_id === h.ids.maya), t.activity_events.some((e) => e.child_id === h.ids.maya)]).toEqual([false, false, false, false])
    expect((await h.kid.rpc('kid_state')).error?.message).toBe('not_paired')
  })

  it('updates only the four profile columns and validates the time zone', async () => {
    const h = harness()
    const ok = await h.parent.from('profiles').update({ timezone: 'Europe/London', display_name: 'Alex R' }).eq('id', h.ids.parent).select('display_name, timezone').single()
    expect(ok.data).toEqual({ display_name: 'Alex R', timezone: 'Europe/London' })
    expect((await h.parent.from('profiles').update({ timezone: 'Mars/Base' }).eq('id', h.ids.parent)).error?.message).toBe('invalid_timezone')
    expect((await h.parent.from('profiles').update({ display_name: '<b>' }).eq('id', h.ids.parent)).error?.code).toBe('23514')
    expect((await h.parent.from('profiles').update({ id: h.ids.teacher }).eq('id', h.ids.parent)).error?.code).toBe('42501')
    const kid = await h.kid.rpc('kid_state')
    expect((kid.data as Row).family).toEqual({ timezone: 'Europe/London', parent_name: 'Alex R' })
  })

  it('creates and assigns lessons as a teacher; the parent sees published ones', async () => {
    const h = harness()
    h.parent.auth._signInAs(h.ids.teacher)
    const lesson = await h.parent.from('lessons').insert({ author_id: h.ids.teacher, title: 'Moon', questions: [{ prompt: 'Is it round?', choices: ['Yes', 'No'], answer: 'Yes' }] })
      .select('id, title, status').single()
    expect(lesson.data).toMatchObject({ title: 'Moon', status: 'draft' })
    const id = (lesson.data as Row).id
    expect((await h.parent.from('lessons').insert({ author_id: h.ids.teacher, title: 'Bad', questions: [{ prompt: 'x', choices: ['a'], answer: 'a' }] })).error?.code).toBe('23514')
    await h.parent.from('lessons').update({ status: 'published' }).eq('id', id)
    await h.parent.from('assignments').insert({ lesson_id: id, class_id: h.ids.classId, assigned_by: h.ids.teacher })
    const titles = ((await h.kid.rpc('kid_state')).data as { lessons: Row[] }).lessons.map((l) => l.title)
    expect(titles).toEqual(['Moon', 'Frogs grow up'])
  })
})
