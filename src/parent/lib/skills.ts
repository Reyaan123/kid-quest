/**
 * Parent-facing skill names (PRODUCT 14.2). Uses src/logic/bank/skills.ts when the content track
 * has shipped it (SKILL_NAMES / SKILL_HINTS); until then this local copy of the catalogue names.
 */
type SkillModule = { SKILL_NAMES?: Record<string, string>; SKILL_HINTS?: Record<string, string> }

const shared: SkillModule = Object.values(import.meta.glob<SkillModule>('../../logic/bank/skills.ts', { eager: true }))[0] ?? {}

const FALLBACK_NAMES: Record<string, string> = {
  'math.count': 'Counting to 20',
  'math.add10': 'Adding within 10',
  'math.sub10': 'Subtracting within 10',
  'math.make10': 'Making 10',
  'math.compare': 'Comparing numbers',
  'math.beforeafter': 'Numbers before and after',
  'math.add20': 'Adding within 20',
  'math.shapes': 'Naming shapes',
  'math.add100': 'Adding 2-digit numbers',
  'math.add100r': 'Adding 2-digit numbers with regrouping',
  'math.sub100': 'Subtracting 2-digit numbers',
  'math.sub100r': 'Subtracting with regrouping',
  'math.place': 'Place value',
  'math.skip': 'Skip counting by 2s, 5s, 10s',
  'math.time': 'Telling time to 5 minutes',
  'math.mult5': 'Multiplying by 2, 5 and 10',
  'math.mult10': 'Multiplication facts to 10 × 10',
  'math.frac1': 'Halves, thirds and fourths',
  'math.evenodd': 'Even and odd',
  'math.word1': 'One-step word problems',
  'math.mult12': 'Multiplication facts to 12 × 12',
  'math.mult2x1': '2-digit × 1-digit',
  'math.div': 'Division facts',
  'math.fracequiv': 'Equivalent fractions',
  'math.fraccomp': 'Comparing fractions',
  'math.decimal': 'Tenths and hundredths',
  'math.round': 'Rounding to 10 and 100',
  'math.area': 'Area and perimeter',
  'math.word2': 'Two-step word problems',
  'words.sight': 'Sight words',
  'words.spell': 'Spelling',
  'words.list': 'Word list from home',
  'words.rhyme': 'Rhyming words',
  'words.plural': 'Plurals',
  'words.synonym': 'Words that mean the same',
  'words.antonym': 'Words that mean the opposite',
  'words.homophone': 'Sound-alike words (there/their)',
  'words.prefix': 'Prefixes and suffixes',
  'words.context': 'Word meaning from a sentence',
  'read.detail': 'Finding details',
  'read.sequence': 'Order of events',
  'read.feel': 'How characters feel',
  'read.infer': 'Reading between the lines',
  'read.vocab': 'Words in context',
  'read.main': 'Main idea',
  'read.fact': 'Facts from nonfiction',
  'logic.pattern': 'Shape patterns',
  'logic.numseq': 'Number patterns',
  'logic.odd': 'Odd one out',
  'logic.grid': 'Completing a grid',
  'logic.balance': 'Balance puzzles',
  'logic.deduce': 'If–then reasoning',
  lesson: 'Teacher lesson',
}

export function skillName(id: string): string {
  return shared.SKILL_NAMES?.[id] ?? FALLBACK_NAMES[id] ?? 'Other practice'
}

/** One at-home tip per skill, or null when the catalogue has none yet. */
export function skillHint(id: string): string | null {
  return shared.SKILL_HINTS?.[id] ?? null
}
