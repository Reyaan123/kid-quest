/**
 * Unit tests for the service worker: push and notificationclick handlers, and that the finalized file
 * (placeholders filled by scripts/build/swPlugin.mjs) still carries every handler and the kill flag.
 * Runs the real public/sw.js in a vm sandbox with a minimal ServiceWorkerGlobalScope.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { afterEach, describe, expect, it, vi } from 'vitest'
// @ts-expect-error plain .mjs build helper without type declarations
import { finalizeSw } from '../../scripts/build/swPlugin.mjs'

type Listener = (event: Record<string, unknown>) => void

interface FakeClient {
  url: string
  focus: ReturnType<typeof vi.fn>
  navigate?: ReturnType<typeof vi.fn>
}

const SCOPE = 'https://example.github.io/kid-quest/'
const TODAY = `${SCOPE}parent/#today`

function load(source: string, clients: FakeClient[] = []) {
  const listeners = new Map<string, Listener>()
  const shown: Array<{ title: string; options: Record<string, unknown> }> = []
  const opened: string[] = []
  const self = {
    location: new URL(`${SCOPE}sw.js`),
    registration: {
      scope: SCOPE,
      showNotification: (title: string, options: Record<string, unknown>) => {
        shown.push({ title, options })
        return Promise.resolve()
      },
      unregister: () => Promise.resolve(true),
    },
    clients: {
      matchAll: () => Promise.resolve(clients),
      openWindow: (url: string) => {
        opened.push(url)
        return Promise.resolve(null)
      },
      claim: () => Promise.resolve(),
    },
    skipWaiting: () => undefined,
    addEventListener: (name: string, fn: Listener) => listeners.set(name, fn),
  }
  runInNewContext(source, { self, URL, Request, Response, fetch: () => Promise.reject(new Error('offline')), caches: {}, console, setTimeout, clearTimeout })
  const dispatch = async (name: string, event: Record<string, unknown>) => {
    const waits: Promise<unknown>[] = []
    listeners.get(name)?.({ ...event, waitUntil: (p: Promise<unknown>) => waits.push(p) })
    await Promise.all(waits)
  }
  return { listeners, shown, opened, dispatch }
}

const source = readFileSync(join(import.meta.dirname, '../../public/sw.js'), 'utf8')
const json = (value: unknown) => ({ json: () => value, text: () => JSON.stringify(value) })
const notification = (data: unknown) => ({ close: vi.fn(), data })

describe('service worker push', () => {
  it('shows the notification from the JSON payload, keyed by its tag', async () => {
    const sw = load(source)
    await sw.dispatch('push', {
      data: json({ title: 'Minute Jar', body: 'Maya asks for 10 more minutes', url: '/kid-quest/parent/#today', tag: 'mj-request-1', request_id: '1' }),
    })
    expect(sw.shown).toHaveLength(1)
    expect(sw.shown[0]!.title).toBe('Minute Jar')
    expect(sw.shown[0]!.options.body).toBe('Maya asks for 10 more minutes')
    expect(sw.shown[0]!.options.tag).toBe('mj-request-1')
    expect(sw.shown[0]!.options.data).toEqual({ url: '/kid-quest/parent/#today' })
  })

  it('still shows a calm notification for an empty, plain-text or malformed payload', async () => {
    const sw = load(source)
    await sw.dispatch('push', { data: null })
    await sw.dispatch('push', {
      data: {
        json: () => {
          throw new SyntaxError('bad')
        },
        text: () => 'Maya asks for time',
      },
    })
    await sw.dispatch('push', { data: json('just a string') })
    expect(sw.shown.map((s) => s.title)).toEqual(['Minute Jar', 'Minute Jar', 'Minute Jar'])
    expect(sw.shown[1]!.options.body).toBe('Maya asks for time')
    expect(sw.shown[0]!.options.data).toEqual({ url: TODAY })
  })
})

describe('service worker notificationclick', () => {
  it('opens the grown-ups app on #today by default when no window is open', async () => {
    const sw = load(source)
    const n = notification(undefined)
    await sw.dispatch('notificationclick', { notification: n })
    expect(n.close).toHaveBeenCalled()
    expect(sw.opened).toEqual([TODAY])
  })

  it('focuses an open grown-ups window and moves it to the target instead of opening another', async () => {
    const navigate = vi.fn(() => Promise.resolve(null))
    const client: FakeClient = { url: `${SCOPE}parent/#week`, focus: vi.fn(), navigate }
    client.focus.mockResolvedValue(client)
    const sw = load(source, [client])
    await sw.dispatch('notificationclick', { notification: notification({ url: '/kid-quest/parent/#today' }) })
    expect(client.focus).toHaveBeenCalled()
    expect(navigate).toHaveBeenCalledWith(TODAY)
    expect(sw.opened).toEqual([])
  })

  it('falls back to a new window when navigate is refused', async () => {
    const client: FakeClient = { url: `${SCOPE}parent/`, focus: vi.fn(), navigate: vi.fn(() => Promise.reject(new Error('no'))) }
    client.focus.mockResolvedValue(client)
    const sw = load(source, [client])
    await sw.dispatch('notificationclick', { notification: notification({ url: TODAY }) })
    expect(sw.opened).toEqual([TODAY])
  })

  it('never follows a payload url to another origin', async () => {
    const sw = load(source)
    await sw.dispatch('notificationclick', { notification: notification({ url: 'https://evil.example/phish' }) })
    expect(sw.opened).toEqual([TODAY])
  })
})

describe('finalized service worker keeps its build behaviour', () => {
  let dir = ''
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  it('fills precache and kill flag and still registers every handler', () => {
    dir = mkdtempSync(join(tmpdir(), 'mj-sw-'))
    mkdirSync(join(dir, 'kid'))
    writeFileSync(join(dir, 'index.html'), '<html></html>')
    writeFileSync(join(dir, 'kid/index.html'), '<html></html>')
    writeFileSync(join(dir, 'sw.js'), source)
    const result = finalizeSw(dir, { kill: false, builtAt: 1 }) as { urls: string[]; build: string }
    expect(result.urls).toEqual(expect.arrayContaining(['index.html', 'kid/', 'kid/index.html']))
    const sw = load(readFileSync(join(dir, 'sw.js'), 'utf8'))
    for (const name of ['install', 'activate', 'fetch', 'message', 'push', 'notificationclick']) expect(sw.listeners.has(name), name).toBe(true)
    expect(JSON.parse(readFileSync(join(dir, 'version.json'), 'utf8'))).toMatchObject({ build: result.build, kill: false })
  })
})
