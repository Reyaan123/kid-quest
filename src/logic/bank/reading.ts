/**
 * Reading: whole passages with their questions. A passage does not come back until every other
 * passage in the band has been read (least recently read first), and the questions inside a
 * passage come in a shuffled order, so a returning passage is not a memorized answer sheet.
 */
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
  return mix(rng, p.questions).map((q) => ({
    ...textItem(rng, { skill: q.skill, prompt: q.prompt, answer: q.answer, wrong: [...q.wrong], explain: q.explain, level }),
    passage: p.text,
    passageId: p.id,
    passageTitle: p.title,
    speak: q.prompt,
  }))
}

/**
 * Passages in the order they should be used: never-read ones first (shuffled), then the ones
 * read longest ago. `recent` lists passage ids oldest first (the newest set last).
 */
export function passageOrder(rng: Rng, all: readonly Passage[], recent: readonly string[]): Passage[] {
  const lastSeen = new Map<string, number>()
  recent.forEach((id, i) => lastSeen.set(id, i))
  const shuffled = mix(rng, all)
  return shuffled
    .map((p, i) => ({ p, at: lastSeen.get(p.id) ?? -1, i }))
    .sort((x, y) => x.at - y.at || x.i - y.i)
    .map((x) => x.p)
}

/** Questions for one set: as many whole passages as needed (their questions stay together). */
export function readingSet(rng: Rng, band: 1 | 2 | 3, count: number, recent: readonly string[], level: Level): Question[] {
  const out: Question[] = []
  for (const p of passageOrder(rng, PASSAGES[band], recent)) {
    if (out.length >= count) break
    out.push(...passageQuestions(rng, p, level).slice(0, count - out.length))
  }
  return out
}
