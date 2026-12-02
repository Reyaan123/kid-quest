/** Standalone mode: v1 behaviour, everything lives in this browser. */
import { awardQuest, earnedTodaySeconds, spendSeconds } from '../logic/rewards'
import { loadState, saveState, type LoadResult, type StorageLike } from '../logic/store'
import type { AppState } from '../logic/types'
import type { Avatar, KidModel, KidStore, QuestOutcome, QuestResult } from './model'

export interface LocalStore extends KidStore {
  state(): AppState
  /** Apply an immutable update and persist it. */
  update(change: (state: AppState) => AppState): AppState
  readonly recovered: boolean
}

export interface LocalStoreOptions {
  readonly storage: StorageLike
  readonly avatar: () => Avatar
  readonly now?: () => Date
  /** Called once if the browser refuses to save. */
  readonly onSaveFailed?: () => void
}

export function createLocalStore(options: LocalStoreOptions): LocalStore {
  const now = options.now ?? (() => new Date())
  const loaded: LoadResult = loadState(options.storage)
  let state: AppState = loaded.state
  let warned = false

  const update = (change: (s: AppState) => AppState): AppState => {
    state = change(state)
    if (!saveState(options.storage, state) && !warned) {
      warned = true
      options.onSaveFailed?.()
    }
    return state
  }

  const model = (): KidModel => ({
    name: state.childName,
    avatar: options.avatar(),
    stars: state.stars,
    questsDone: state.questsDone,
    balanceSeconds: state.balanceSeconds,
    earnedTodaySeconds: earnedTodaySeconds(state, now()),
    settings: state.settings,
    videos: state.videos,
    lessons: state.lessons,
    locked: false,
    pendingQuests: 0,
  })

  return {
    state: () => state,
    update,
    recovered: loaded.recovered,
    model,
    startQuest: () => Promise.resolve({ questId: null, total: state.settings.questionsPerQuest, notice: null }),
    completeQuest(result: QuestResult): Promise<QuestOutcome> {
      const reward = awardQuest(state, result.correct, result.total, now())
      update(() => reward.state)
      return Promise.resolve({
        passed: reward.passed,
        stars: reward.stars,
        secondsAwarded: reward.secondsAwarded,
        capped: reward.capped,
        queued: false,
        rejected: false,
        unrewarded: false,
        tooFast: false,
      })
    },
    spend(seconds) {
      update((s) => spendSeconds(s, seconds))
    },
    flush: () => Promise.resolve(),
    refresh: () => Promise.resolve(),
    onChange: () => () => undefined,
    stop: () => undefined,
  }
}
