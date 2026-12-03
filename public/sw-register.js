// Minute Jar: register the service worker, keep it fresh and tell the app when an update has landed.
// Plain script (no bundling) so both apps can load it with one line in their HTML:
//     <script src="../sw-register.js" defer></script>
//
//   window.minuteJarSw.updateReady   true once a newer build has taken over this page
//   window.minuteJarSw.check()       look for a newer build now (also runs on focus, on reconnect and hourly)
//   window.minuteJarSw.applyUpdate() reload into the new build (call it at an idle moment, never mid-video or mid-set)
//   'mj:sw-update' event on window   fired when updateReady becomes true; detail.build is the new build id
//   'mj:sw-killed' event on window   fired when the kill switch removed the worker; the page reloads once by itself
(function () {
  if (!('serviceWorker' in navigator) || window.minuteJarSw) return
  var script = document.currentScript
  var swUrl = new URL('sw.js', script && script.src ? script.src : location.href).href
  var HOUR = 60 * 60 * 1000
  var state = { updateReady: false, build: null, check: check, applyUpdate: applyUpdate }
  window.minuteJarSw = state
  var hadController = !!navigator.serviceWorker.controller
  var registration = null

  function check() {
    if (!registration) return Promise.resolve()
    return registration
      .update()
      .then(function () {
        if (registration.active) registration.active.postMessage({ type: 'mj:check-kill' })
      })
      .catch(function () {})
  }

  function applyUpdate() {
    location.reload()
  }

  navigator.serviceWorker.addEventListener('message', function (event) {
    var data = event.data || {}
    if (data.type === 'mj:sw-activated') {
      state.build = data.build
      // The very first install also activates; only a worker replacing a running one is an "update".
      if (hadController && !state.updateReady) {
        state.updateReady = true
        window.dispatchEvent(new CustomEvent('mj:sw-update', { detail: { build: data.build } }))
      }
      hadController = true
    } else if (data.type === 'mj:sw-killed') {
      window.dispatchEvent(new CustomEvent('mj:sw-killed'))
      var flagged = false
      try {
        flagged = sessionStorage.getItem('mj.sw.killed') === '1'
        sessionStorage.setItem('mj.sw.killed', '1')
      } catch (e) {}
      if (!flagged) location.reload()
    }
  })

  function register() {
    navigator.serviceWorker
      .register(swUrl)
      .then(function (reg) {
        registration = reg
      })
      .catch(function () {})
  }

  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register)
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') check()
  })
  window.addEventListener('online', check)
  setInterval(check, HOUR)
})()
