// Minute Jar service worker (kid app and grown-ups app share one worker and one scope).
//
// The build step (scripts/build/swPlugin.mjs) fills in BUILD, BUILT_AT, KILL and PRECACHE. Everything the apps
// need to start offline is fetched into a per-build cache at install, so the first offline launch works too.
//
//   navigations     network first, 3 s timeout, then the cached page, then the right app shell
//   assets          stale-while-revalidate (hashed files are content-addressed, so they skip the revalidation)
//   not handled     cross-origin (Supabase, YouTube, fonts CDNs), non-GET, Range, Authorization, auth / API paths
//
// Updates: a new worker installs its own cache, then takes over at once and tells every open page
// ({type: 'mj:sw-activated'}). The previous build's cache is kept for one generation so a page that is still
// open can load its lazy chunks. Kill switch: a worker built with SW_KILL=1 (or any worker that sees
// version.json say kill) unregisters itself, empties every cache and tells the pages to reload.
const BUILD = "__BUILD_ID__"
const BUILT_AT = "__BUILT_AT__"
const KILL = "__KILL__" === true
const PRECACHE = ["__PRECACHE__"]

const DEV = typeof BUILD !== 'string' || BUILD.startsWith('__')
const PREFIX = 'minutejar-'
const CACHE = `${PREFIX}${BUILT_AT}-${BUILD}`
const NAV_TIMEOUT_MS = 3000
const KEEP_CACHES = 2
const NEVER_CACHE = /\/(rest|auth|realtime|functions|storage|graphql)\/v\d+\//

const scopeUrl = (path) => new URL(path, self.registration.scope).href

/** Broadcast to every page of this scope, controlled or not. */
async function tellClients(message) {
  const clients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' })
  for (const client of clients) client.postMessage(message)
}

async function killEverything() {
  const keys = await caches.keys()
  await Promise.all(keys.filter((k) => k.startsWith(PREFIX)).map((k) => caches.delete(k)))
  await self.registration.unregister()
  await tellClients({ type: 'mj:sw-killed' })
}

/** True when the deployed version.json asks installed workers to remove themselves. */
async function remoteKill() {
  try {
    const res = await fetch(scopeUrl('version.json'), { cache: 'no-store' })
    if (!res.ok) return false
    const info = await res.json()
    return info && info.kill === true
  } catch {
    return false
  }
}

self.addEventListener('install', (event) => {
  if (DEV || KILL) {
    self.skipWaiting()
    return
  }
  event.waitUntil(
    caches
      .open(CACHE)
      // 'reload' skips the HTTP cache so the precache can never hold half of an old deploy.
      // One failed file fails the install on purpose: the previous worker keeps serving until a clean one arrives.
      .then((cache) => Promise.all(PRECACHE.map((url) => cache.add(new Request(scopeUrl(url), { cache: 'reload' })))))
      .then(() => self.skipWaiting())
      // Never leave a half-filled cache behind: global cache matching could serve from it.
      .catch((error) => caches.delete(CACHE).then(() => Promise.reject(error))),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      if (DEV) {
        // The dev server never needs a worker; do not leave one behind.
        await self.registration.unregister()
        return
      }
      if (KILL || (await remoteKill())) {
        await killEverything()
        return
      }
      const keys = (await caches.keys()).filter((k) => k.startsWith(PREFIX)).sort().reverse()
      await Promise.all(keys.slice(KEEP_CACHES).map((k) => caches.delete(k)))
      await self.clients.claim()
      await tellClients({ type: 'mj:sw-activated', build: BUILD })
    })(),
  )
})

self.addEventListener('message', (event) => {
  const data = event.data || {}
  if (data.type === 'mj:version' && event.ports[0]) event.ports[0].postMessage({ build: BUILD, kill: KILL })
  else if (data.type === 'mj:skip-waiting') self.skipWaiting()
  else if (data.type === 'mj:check-kill') event.waitUntil(remoteKill().then((kill) => (kill ? killEverything() : undefined)))
})

/** The page to show when a navigation fails offline: the one for that app, not always the landing page. */
function shellFor(url) {
  if (/\/kid(\/|$)/.test(url.pathname)) return scopeUrl('kid/index.html')
  if (/\/parent(\/|$)/.test(url.pathname)) return scopeUrl('parent/index.html')
  return scopeUrl('index.html')
}

/** This build's cache first (global matching would return the oldest build's copy), then the previous build's. */
async function fromCache(request, ignoreSearch) {
  const current = await caches.open(CACHE)
  return (await current.match(request, { ignoreSearch })) || caches.match(request, { ignoreSearch })
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

async function putRuntime(request, response) {
  if (!response || !response.ok || response.type === 'opaque') return
  const cache = await caches.open(CACHE)
  await cache.put(request, response)
}

async function navigate(event) {
  const { request } = event
  const url = new URL(request.url)
  const network = fetch(request)
  // A slow network keeps going in the background and refreshes the cache for next time.
  event.waitUntil(network.then((res) => putRuntime(request, res.clone())).catch(() => undefined))
  try {
    return await withTimeout(network, NAV_TIMEOUT_MS)
  } catch {
    const hit = (await fromCache(request, true)) || (await fromCache(shellFor(url), false))
    return hit || (await network.catch(() => Response.error()))
  }
}

async function staleWhileRevalidate(event) {
  const { request } = event
  const cached = await fromCache(request, false)
  // Hashed build output never changes under its name, so a cached copy is final.
  if (cached && /\/assets\//.test(request.url)) return cached
  const refresh = fetch(request)
    .then((res) => {
      putRuntime(request, res.clone())
      return res
    })
    .catch(() => undefined)
  if (cached) {
    event.waitUntil(refresh)
    return cached
  }
  return (await refresh) || Response.error()
}

self.addEventListener('fetch', (event) => {
  if (DEV || KILL) return
  const { request } = event
  const url = new URL(request.url)
  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    request.headers.has('Authorization') ||
    request.headers.has('Range') ||
    NEVER_CACHE.test(url.pathname) ||
    url.pathname.endsWith('/sw.js') ||
    url.pathname.endsWith('/version.json')
  ) {
    return
  }
  event.respondWith(request.mode === 'navigate' ? navigate(event) : staleWhileRevalidate(event))
})

// ---- Web Push (grown-ups app) ---------------------------------------------------------------------------------
// The server sends JSON { title, body, url, tag, request_id }. Anything else (plain text, empty, malformed) still shows a calm
// generic notification, because a push that shows nothing can get the subscription revoked by the browser.
// Resolved against the scope: /kid-quest/parent/#today on Pages, still valid on any other host.
const DEFAULT_PATH = 'parent/#today'
const PUSH_ICON = 'icon-192.png'

/** Parses a push payload defensively; never throws. */
function readPush(event) {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    try {
      data = { body: event.data.text() }
    } catch {
      data = {}
    }
  }
  if (!data || typeof data !== 'object') data = {}
  const text = (v, fallback) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 200) : fallback)
  return { title: text(data.title, 'Minute Jar'), body: text(data.body, 'Something needs a grown-up.'), url: text(data.url, scopeUrl(DEFAULT_PATH)), tag: text(data.tag, typeof data.request_id === 'string' ? `mj-request-${data.request_id}` : 'minutejar-request') }
}

/** Only same-origin targets are allowed, so a bad payload cannot send a grown-up to another site. */
function safeTarget(url) {
  try {
    const target = new URL(url, self.location.origin)
    const inScope = target.href.startsWith(new URL(self.registration.scope).href)
    return inScope ? target.href : scopeUrl(DEFAULT_PATH)
  } catch {
    return scopeUrl(DEFAULT_PATH)
  }
}

self.addEventListener('push', (event) => {
  const { title, body, url, tag } = readPush(event)
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: scopeUrl(PUSH_ICON),
      badge: scopeUrl(PUSH_ICON),
      tag, // same request id replaces its own notification instead of stacking
      data: { url },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = safeTarget((event.notification.data && event.notification.data.url) || scopeUrl(DEFAULT_PATH))
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' })
      const targetPath = new URL(target).pathname
      const open = windows.find((w) => new URL(w.url).pathname === targetPath) || windows.find((w) => /\/parent(\/|$)/.test(new URL(w.url).pathname))
      if (open) {
        // Same app already open: focus it and move it to the right screen without a reload.
        let focused = null
        try {
          focused = await open.focus()
        } catch {
          // focus can be refused; fall through to a new window.
        }
        if (focused) {
          if (!('navigate' in focused) || focused.url === target) return focused
          try {
            return await focused.navigate(target)
          } catch {
            // navigate() can be refused (uncontrolled client); fall through to a new window.
          }
        }
      }
      return self.clients.openWindow(target)
    })(),
  )
})
