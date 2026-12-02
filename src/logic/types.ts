export type Subject = 'math' | 'spelling' | 'reading' | 'patterns'
export type Difficulty = 1 | 2 | 3
export type Rng = () => number

export const ALL_SUBJECTS: readonly Subject[] = ['math', 'spelling', 'reading', 'patterns']

/** Shape token for logic visuals and shape answer choices (PRODUCT 14.1). */
export type ShapeKind = 'circle' | 'square' | 'triangle' | 'diamond' | 'hexagon'
export type ShapeTone = 'math' | 'words' | 'reading' | 'logic' | 'ink'
export interface ShapeToken {
  readonly shape: ShapeKind
  readonly tone: ShapeTone
  readonly filled: boolean
}

/** Typed question visuals, drawn as SVG by the child app. */
export type Visual =
  /** `taken` (subtraction): the last `taken` dots of the first group are drawn crossed out or hollow. */
  | { readonly kind: 'dots'; readonly groups: readonly number[]; readonly taken?: number }
  | { readonly kind: 'tenframe'; readonly filled: number }
  | { readonly kind: 'clock'; readonly h: number; readonly m: number }
  | { readonly kind: 'fraction'; readonly shape: 'bar' | 'circle'; readonly parts: number; readonly shaded: number }
  | { readonly kind: 'array'; readonly rows: number; readonly cols: number }
  | { readonly kind: 'numberline'; readonly from: number; readonly to: number; readonly step: number; readonly mark?: number }
  | { readonly kind: 'shapes'; readonly items: readonly ShapeToken[]; readonly blank?: number }
  | { readonly kind: 'grid'; readonly cells: readonly (ShapeToken | null)[]; readonly size: 3 }
  | { readonly kind: 'rect'; readonly w: number; readonly h: number; readonly unit: 'cm' | 'm' | 'in' | 'ft' }
  | { readonly kind: 'balance'; readonly left: string; readonly right: string }

export interface Question {
  readonly prompt: string
  readonly choices: readonly string[]
  readonly answer: string
  /** Skill id from the catalogue (bank/skills.ts), e.g. 'math.sub100r'. */
  readonly skill?: string
  /** One line (≤ 120 chars) shown after a wrong answer. */
  readonly explain?: string
  readonly visual?: Visual
  /** Short story shown with a reading question. */
  readonly passage?: string
  /** Stable passage id (avoid repeats across sets). */
  readonly passageId?: string
  /** Title shown above the passage. */
  readonly passageTitle?: string
  /** Example sentence shown under the prompt (word meaning, spelling in context). */
  readonly sentence?: string
  /** Text for "Read to me" and spelling audio (defaults to the prompt). */
  readonly speak?: string
  /** Spelling items speak `speak` automatically on first display. */
  readonly autoSpeak?: boolean
  /** Choice texts that are shape tokens: index-aligned shape for each choice. */
  readonly shapes?: readonly ShapeToken[]
  /** Restated answer for the "Right: …" line (math: the full equation). */
  readonly restate?: string
  /** Level inside the band (1–3). */
  readonly level?: 1 | 2 | 3
  /** Set when the question comes from the parent's word list. */
  readonly fromList?: boolean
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
  /** Subjects switched on (1–4). Missing means all four. */
  readonly subjects?: readonly Subject[]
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
