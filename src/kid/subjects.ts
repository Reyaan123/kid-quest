/** The four practice subjects as the student sees them (internal ids stay the same). */
import type { Subject } from '../logic/types'
import type { IconName } from '../shared/art'

export interface SubjectInfo {
  readonly subject: Subject
  readonly title: string
  readonly blurb: string
  readonly icon: IconName
  readonly tone: 'blue' | 'green' | 'orange' | 'purple'
}

export const SUBJECTS: readonly SubjectInfo[] = [
  { subject: 'math', title: 'Math', blurb: 'Add, subtract and multiply', icon: 'calc', tone: 'blue' },
  { subject: 'spelling', title: 'Vocabulary', blurb: 'Pick the right spelling', icon: 'abc', tone: 'green' },
  { subject: 'reading', title: 'Reading', blurb: 'Read a story, answer questions', icon: 'book', tone: 'orange' },
  { subject: 'patterns', title: 'Logic', blurb: 'Find what comes next', icon: 'puzzle', tone: 'purple' },
]

export const SUBJECT_TITLES: Readonly<Record<Subject, string>> = {
  math: 'Math',
  spelling: 'Vocabulary',
  reading: 'Reading',
  patterns: 'Logic',
}
