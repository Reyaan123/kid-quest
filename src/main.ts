import './style.css'
import { loadState, saveState } from './logic/store'
import type { AppState } from './logic/types'
import type { App, Cleanup, View } from './ui/app'
import { find, toast } from './ui/dom'
import { renderGame } from './ui/games'
import { renderHub } from './ui/hub'
import { renderParent } from './ui/parent'
import { renderQuest } from './ui/quest'
import { renderSetup } from './ui/setup'
import { renderPlayer, renderVideoList } from './ui/videos'

function render(app: App, view: View): Cleanup {
  switch (view.name) {
    case 'setup':
      return renderSetup(app)
    case 'hub':
      return renderHub(app)
    case 'quest':
      return renderQuest(app, view.subject)
    case 'videos':
      return renderVideoList(app)
    case 'player':
      return renderPlayer(app, view.video)
    case 'game':
      return renderGame(app, view.game)
    case 'parent':
      return renderParent(app)
  }
}

function start(): void {
  const root = find(document, '#app')
  const loaded = loadState(window.localStorage)
  let state: AppState = loaded.state
  let cleanup: Cleanup = () => undefined
  let warnedSave = false

  const app: App = {
    root,
    getState: () => state,
    update(change) {
      state = change(state)
      if (!saveState(window.localStorage, state) && !warnedSave) {
        warnedSave = true
        toast('This browser isn’t saving progress (private mode?).', 'warn')
      }
      return state
    },
    go(view) {
      cleanup()
      // Fun apps need time and everything needs a parent PIN first; fall back to safe screens.
      const needsSetup = !state.pinHash && view.name !== 'setup'
      const isFun = view.name === 'videos' || view.name === 'player' || view.name === 'game'
      const next: View = needsSetup ? { name: 'setup' } : isFun && state.balanceSeconds <= 0 ? { name: 'hub' } : view
      cleanup = render(app, next)
      window.scrollTo(0, 0)
    },
  }

  if (loaded.recovered) toast('Saved progress couldn’t be read, so we started fresh.', 'warn')
  app.go({ name: 'hub' })
}

function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => toast('Offline mode is not available.', 'warn'))
  })
}

start()
registerServiceWorker()
