export type Subject = 'math' | 'spelling' | 'reading' | 'patterns'
export type Difficulty = 1 | 2 | 3
export type Rng = () => number

export interface Question {
  readonly prompt: string
  readonly choices: readonly string[]
  readonly answer: string
  /** Big emoji / picture line shown above the prompt. */
  readonly visual?: string
  /** Short story shown before a reading question. */
  readonly passage?: string
}

export interface Video {
  readonly id: string
  readonly title: string
}

export interface Settings {
  readonly minutesPerQuest: number
  readonly dailyMaxMinutes: number
  readonly questionsPerQuest: number
  readonly passMark: number
  readonly difficulty: Difficulty
}

export interface DailyLedger {
  /** Local date, YYYY-MM-DD. */
  readonly date: string
  readonly seconds: number
}

/** A teacher-made lesson: the text to read plus its quiz. */
export interface Lesson {
  readonly id: string
  readonly title: string
  readonly teacher: string
  readonly text: string
  readonly questions: readonly Question[]
}

export interface AppState {
  readonly version: 1
  readonly childName: string
  readonly pinHash: string | null
  readonly settings: Settings
  readonly videos: readonly Video[]
  readonly lessons: readonly Lesson[]
  readonly balanceSeconds: number
  readonly earnedToday: DailyLedger
  readonly stars: number
  readonly questsDone: number
}
