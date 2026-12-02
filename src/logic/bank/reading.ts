/** Reading: whole passages with their questions; a passage never repeats within the last 5 sets. */
import type { Question, Rng } from '../types'
import { textItem } from './item'
import type { Level } from './math1'
import { PASSAGES_1 } from './passages1'
import { PASSAGES_2 } from './passages2'
import { PASSAGES_3A } from './passages3a'
import { PASSAGES_3B } from './passages3b'
import type { Passage } from './types'
import { mix } from './util'

export const PASSAGES: Readonly<Record<1 | 2 | 3, readonly Passage[]>> = {
  1: PASSAGES_1,
  2: PASSAGES_2,
  3: [...PASSAGES_3A, ...PASSAGES_3B],
}

function passageQuestions(rng: Rng, p: Passage, level: Level): Question[] {
  return p.questions.map((q) => ({
    ...textItem(rng, { skill: q.skill, prompt: q.prompt, answer: q.answer, wrong: [...q.wrong], explain: q.explain, level }),
    passage: p.text,
    passageId: p.id,
    passageTitle: p.title,
    speak: q.prompt,
  }))
}

/**
 * Questions for one set: as many whole passages as needed (their questions stay together),
 * avoiding recently used passages while any fresh ones remain.
 */
export function readingSet(rng: Rng, band: 1 | 2 | 3, count: number, recent: readonly string[], level: Level): Question[] {
  const all = PASSAGES[band]
  const fresh = mix(rng, all.filter((p) => !recent.includes(p.id)))
  const used = mix(rng, all.filter((p) => recent.includes(p.id)))
  const out: Question[] = []
  for (const p of [...fresh, ...used]) {
    if (out.length >= count) break
    out.push(...passageQuestions(rng, p, level).slice(0, count - out.length))
  }
  return out
}
