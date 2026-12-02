import type { AppState, Settings } from './types'

export const SECONDS_PER_MINUTE = 60
const MAX_BALANCE_SECONDS = 24 * 60 * 60

export function todayKey(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/**
 * The day never goes backwards: if the clock is set earlier than the last day we
 * recorded, we stay on the recorded day so rolling the clock back can't reset the cap.
 */
export function effectiveDay(state: AppState, now: Date): string {
  const today = todayKey(now)
  return today < state.earnedToday.date ? state.earnedToday.date : today
}

export function earnedTodaySeconds(state: AppState, now: Date): number {
  return state.earnedToday.date === effectiveDay(state, now) ? state.earnedToday.seconds : 0
}

export function remainingDailySeconds(state: AppState, now: Date): number {
  const cap = state.settings.dailyMaxMinutes * SECONDS_PER_MINUTE
  return Math.max(0, cap - earnedTodaySeconds(state, now))
}

export function questPassed(correct: number, total: number, settings: Settings): boolean {
  return total > 0 && correct >= Math.min(settings.passMark, total)
}

export function starsFor(correct: number, total: number): number {
  if (total <= 0) return 0
  const ratio = correct / total
  if (ratio >= 1) return 3
  if (ratio >= 0.8) return 2
  if (ratio >= 0.5) return 1
  return 0
}

export interface QuestReward {
  readonly state: AppState
  readonly passed: boolean
  readonly stars: number
  readonly secondsAwarded: number
  /** True when the daily limit cut the reward short (or to zero). */
  readonly capped: boolean
}

export function awardQuest(state: AppState, correct: number, total: number, now: Date): QuestReward {
  const passed = questPassed(correct, total, state.settings)
  const stars = starsFor(correct, total)
  const full = passed ? state.settings.minutesPerQuest * SECONDS_PER_MINUTE : 0
  const secondsAwarded = Math.min(full, remainingDailySeconds(state, now))
  const next: AppState = {
    ...state,
    stars: state.stars + stars,
    questsDone: state.questsDone + (passed ? 1 : 0),
    balanceSeconds: Math.min(MAX_BALANCE_SECONDS, state.balanceSeconds + secondsAwarded),
    earnedToday: { date: effectiveDay(state, now), seconds: earnedTodaySeconds(state, now) + secondsAwarded },
  }
  return { state: next, passed, stars, secondsAwarded, capped: passed && secondsAwarded < full }
}

export function spendSeconds(state: AppState, seconds: number): AppState {
  if (seconds <= 0) return state
  return { ...state, balanceSeconds: Math.max(0, state.balanceSeconds - seconds) }
}

/** Parent bonus time. Does not count against the daily earning limit. */
export function addBonusMinutes(state: AppState, minutes: number): AppState {
  const added = Math.max(0, Math.round(minutes)) * SECONDS_PER_MINUTE
  return { ...state, balanceSeconds: Math.min(MAX_BALANCE_SECONDS, state.balanceSeconds + added) }
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const minutes = Math.floor(s / 60)
  const seconds = s % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}
