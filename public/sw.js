// Minute Jar service worker: keeps the app shells working offline.
// Same-origin GETs are network-first with a cache fallback. Cross-origin
// requests (Supabase, YouTube, fonts), non-GET requests and anything carrying
// an Authorization header go straight to the network and are never cached.
const CACHE = 'minutejar-v1'
const SHELLS = ['./', './index.html', './kid/', './kid/index.html', './parent/', './parent/index.html', './manifest.webmanifest', './icon.svg', './icon-180.png', './icon-192.png', './icon-512.png',
  './fonts/AtkinsonHyperlegibleNext-latin.woff2', './fonts/AtkinsonHyperlegibleNext-latin-ext.woff2', './fonts/AtkinsonHyperlegibleMono-latin.woff2']

self.addEventListener('install', (event) => {
  // Cache what exists; a missing shell (e.g. dev server) must not fail the whole install.
  event.waitUntil(
    caches.open(CACHE).then((cache) => Promise.all(SHELLS.map((url) => cache.add(url).catch(() => undefined)))),
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

/** The page to show when a navigation fails offline: the one for that app, not always the landing page. */
function shellFor(url) {
  if (/\/kid(\/|$)/.test(url.pathname)) return './kid/index.html'
  if (/\/parent(\/|$)/.test(url.pathname)) return './parent/index.html'
  return './index.html'
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('Authorization')) return
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone()
          caches.open(CACHE).then((cache) => cache.put(request, copy))
        }
        return response
      })
      .catch(() =>
        caches.match(request).then((hit) => {
          if (hit) return hit
          return request.mode === 'navigate' ? caches.match(shellFor(url)) : Response.error()
        }),
      ),
  )
})
