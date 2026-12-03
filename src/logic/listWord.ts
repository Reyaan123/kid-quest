/**
 * The grown-up's word-list entry rule (API 14.4, `valid_word_list`): one or two words (one space at
 * most) of letters with ' and - inside, 2..30 characters, starting and ending with a letter, no space
 * next to punctuation, capitals kept. Entries saved under the older rule (lowercase, one word,
 * 2..20 characters) stay valid. Kept dependency-free: the child app's first load uses it.
 */
const NEW_RULE = /^[A-Za-z][A-Za-z' -]{0,28}[A-Za-z]$/
const SPACE_BY_PUNCT = /[ ][ '-]|[ '-][ ]/
const OLD_RULE = /^[a-z][a-z'-]{1,19}$/

export function isListWord(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false
  if (OLD_RULE.test(raw)) return true
  return NEW_RULE.test(raw) && !SPACE_BY_PUNCT.test(raw) && raw.split(' ').length <= 2
}

/** Two list entries are the same word when they match ignoring case ("Wednesday" = "wednesday"). */
export const sameListWord = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()
