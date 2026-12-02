import { describe, expect, it, vi } from 'vitest'
import { createDemoClient } from './client'
import { createDemoStore, DEMO_DOC_KEY, memoryStorage } from './store'
import { busNetwork, flush, harness, LA, T0, last } from './testkit'
import type { ChangePayload } from './realtime'

describe('realtime postgres_changes', () => {
  it('delivers a kid request to the parent and the approval back to the kid, across tabs', async () => {
    const storage = memoryStorage()
    const network = busNetwork()
    const now = () => T0
    const parentTab = createDemoStore({ storage, now, timeZone: () => LA, bus: network() })
    const kidTab = createDemoStore({ storage, now, timeZone: () => LA, bus: network() })
    const parent = createDemoClient({ store: parentTab, app: 'grownup' })
    const kid = createDemoClient({ store: kidTab, app: 'kid' })
    const mayaId = parentTab.read().tables.children[0].id

    const parentSaw: ChangePayload[] = []
    const kidSaw: ChangePayload[] = []
    const status = vi.fn()
    parent.channel('parent').on('postgres_changes', { event: '*', schema: 'public', table: 'time_requests' }, (p) => parentSaw.push(p)).subscribe(status)
    kid.channel('kid')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'children', filter: `id=eq.${mayaId}` }, (p) => kidSaw.push(p))
      .subscribe()

    // The seeded pending request first has to go: cancel it from the kid tab.
    const pending = (await kid.rpc('kid_state')).data as { pending_request: { id: string } }
    await kid.rpc('cancel_request', { p_id: pending.pending_request.id })
    await flush()
    expect(status).toHaveBeenCalledWith('SUBSCRIBED')
    expect(parentSaw.map((p) => [p.eventType, p.new.status])).toEqual([['UPDATE', 'cancelled']])

    const req = (await kid.rpc('request_time', { p_minutes: 10, p_reason: 'finish_game' })).data as { id: string }
    await flush()
    expect(last(parentSaw)).toMatchObject({ eventType: 'INSERT', table: 'time_requests', schema: 'public', new: { id: req.id, status: 'pending' } })
    expect(String(last(parentSaw)?.new.created_at)).toMatch(/\+00:00$/)

    await parent.rpc('decide_request', { p_id: req.id, p_approve: true })
    await flush()
    expect(last(kidSaw)).toMatchObject({ eventType: 'UPDATE', new: { id: mayaId, balance_seconds: 140 + 600 } })
    expect(last(kidSaw)?.old).toEqual({ id: mayaId })
  })

  it('applies RLS: a kid never hears another child’s row or any activity', async () => {
    const h = harness()
    const heard: ChangePayload[] = []
    h.kid.channel('k').on('postgres_changes', { event: '*', schema: 'public', table: 'children' }, (p) => heard.push(p))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity_events' }, (p) => heard.push(p))
      .subscribe()
    await h.parent.rpc('add_bonus', { p_child: h.ids.theo, p_minutes: 5 })
    await flush()
    expect(heard).toEqual([])
    await h.parent.rpc('add_bonus', { p_child: h.ids.maya, p_minutes: 5 })
    await flush()
    expect(heard.map((p) => [p.table, p.new.nickname])).toEqual([['children', 'Maya']])
  })

  it('stops after removeChannel and reports DELETE with the primary key only', async () => {
    const h = harness()
    const heard: ChangePayload[] = []
    const ch = h.parent.channel('devices').on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'devices' }, (p) => heard.push(p)).subscribe()
    await h.parent.from('devices').delete().eq('user_id', h.ids.theoDevice)
    await flush()
    expect(heard.map((p) => [p.eventType, p.old, p.new])).toEqual([['DELETE', { user_id: h.ids.theoDevice }, {}]])
    await h.parent.removeChannel(ch)
    await h.parent.from('devices').delete().eq('user_id', h.ids.mayaDevice)
    await flush()
    expect(heard).toHaveLength(1)
    expect(h.parent.getChannels()).toEqual([])
  })

  it('reloads other tabs on reset', async () => {
    const storage = memoryStorage()
    const network = busNetwork()
    const a = createDemoStore({ storage, now: () => T0, timeZone: () => LA, bus: network() })
    const b = createDemoStore({ storage, now: () => T0, timeZone: () => LA, bus: network() })
    const onA = vi.fn()
    const onB = vi.fn()
    a.onReset(onA)
    b.onReset(onB)
    a.transact((doc) => { doc.tables.children[0].nickname = 'Changed' })
    a.reset()
    await flush()
    expect([onA.mock.calls.length, onB.mock.calls.length]).toEqual([1, 1])
    expect(b.read().tables.children[0].nickname).toBe('Maya')
  })
})

describe('demo store', () => {
  it('rolls back a failed transaction', () => {
    const h = harness()
    const store = createDemoStore({ storage: h.storage, now: h.now, timeZone: () => LA, bus: null })
    expect(() => store.transact((doc) => {
      doc.tables.children[0].nickname = 'Half-done'
      throw new Error('boom')
    })).toThrow('boom')
    expect(store.read().tables.children[0].nickname).toBe('Maya')
  })

  it('reseeds a corrupt or old-version document', () => {
    const storage = memoryStorage()
    storage.setItem(DEMO_DOC_KEY, '{"v":0}')
    const store = createDemoStore({ storage, now: () => T0, timeZone: () => LA, bus: null })
    expect(store.read().v).toBe(1)
    storage.setItem(DEMO_DOC_KEY, 'not json')
    expect(store.read().tables.children).toHaveLength(2)
  })
})

describe('demo auth', () => {
  it('starts signed in on both apps and keeps the sessions apart', async () => {
    const h = harness()
    expect((await h.parent.auth.getSession()).data.session?.user.id).toBe(h.ids.parent)
    expect((await h.kid.auth.getSession()).data.session?.user).toMatchObject({ id: h.ids.mayaDevice, is_anonymous: true })
    await h.kid.auth.signOut()
    expect((await h.kid.auth.getUser()).error?.name).toBe('AuthSessionMissingError')
    expect((await h.parent.auth.getUser()).data.user?.id).toBe(h.ids.parent)
  })

  it('emits INITIAL_SESSION, SIGNED_OUT and SIGNED_IN; any password opens the sample family', async () => {
    const h = harness()
    const events: string[] = []
    const { data } = h.parent.auth.onAuthStateChange((event, session) => events.push(`${event}:${session?.user.id === h.ids.parent}`))
    await flush()
    await h.parent.auth.signOut()
    await flush()
    const res = await h.parent.auth.signInWithPassword({ email: 'someone@example.org', password: 'whatever' })
    await flush()
    expect(res.data.user?.id).toBe(h.ids.parent)
    expect(events).toEqual(['INITIAL_SESSION:true', 'SIGNED_OUT:false', 'SIGNED_IN:true'])
    data.subscription.unsubscribe()
    expect((await h.parent.auth.signInWithOtp()).error).toBeNull()
  })

  it('signs up a brand-new grown-up with an empty family and a profile', async () => {
    const h = harness()
    const res = await h.parent.auth.signUp({ email: 'new@example.org', password: 'secret123', options: { data: { display_name: 'Sam' } } })
    expect(res.error).toBeNull()
    expect((await h.parent.rpc('today_overview')).data).toEqual([])
    expect((await h.parent.from('profiles').select('display_name, onboarded')).data).toEqual([{ display_name: 'Sam', onboarded: false }])
    expect((await h.parent.auth.signUp({ email: 'new@example.org', password: 'secret123' })).error?.code).toBe('user_already_exists')
    expect((await h.parent.auth.signUp({ email: 'x@example.org', password: '1' })).error?.code).toBe('weak_password')
  })
})

describe('demo edge functions', () => {
  it('answers generate-lesson with 503 ai_not_configured and keyword context', async () => {
    const h = harness()
    const m = await h.parent.from('materials').insert({ author_id: h.ids.parent, title: 'Volcanoes', content: 'Volcanoes erupt lava. Magma rises from deep inside the earth.' }).select('id').single()
    const id = (m.data as { id: string }).id
    expect((await h.parent.functions.invoke('ingest-material', { body: { material_id: id } })).data).toEqual({ chunks: 1 })
    const search = await h.parent.functions.invoke('search-materials', { body: { query: 'magma lava', count: 3 } })
    expect((search.data as { results: { title: string }[] }).results[0].title).toBe('Volcanoes')
    const gen = await h.parent.functions.invoke('generate-lesson', { body: { topic: 'volcanoes', count: 5 } })
    expect(gen.data).toBeNull()
    expect(gen.error?.context.status).toBe(503)
    const body = (await gen.error?.context.clone().json()) as { error: string; context: unknown[] }
    expect([body.error, body.context.length]).toEqual(['ai_not_configured', 1])
    expect((await h.kid.functions.invoke('search-materials', { body: { query: 'x' } })).error?.context.status).toBe(401)
  })

  it('delete-account resets the demo for grown-ups only', async () => {
    const h = harness()
    expect((await h.kid.functions.invoke('delete-account')).error?.context.status).toBe(403)
    await h.parent.from('children').update({ nickname: 'Gone' }).eq('id', h.ids.maya)
    expect((await h.parent.functions.invoke('delete-account')).data).toEqual({ ok: true })
    expect(h.doc().tables.children[0].nickname).toBe('Maya')
  })
})
