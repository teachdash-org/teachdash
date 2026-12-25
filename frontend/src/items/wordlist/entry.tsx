import { isBlank } from '../isBlank'
import { catalogueRowOf } from '../catalogue'
import type { ItemTypeEntry } from '../registry'
import { firstLine } from '../text'
import { WordlistEditor, type Word, type WordlistPayload } from './Editor'
import { WordlistView, type WordlistContent } from './View'

// The rows of a payload that are objects, over `null` and unknown data.
function rowsOf(payload: unknown): { word?: unknown; translation?: unknown }[] {
  const words =
    typeof payload === 'object' && payload !== null
      ? (payload as { words?: unknown }).words
      : undefined
  return Array.isArray(words)
    ? words.filter((row) => typeof row === 'object' && row !== null)
    : []
}

// The first row as "word - translation" (an ASCII hyphen), each side as its first non-blank
// line; the one non-blank side alone; empty for nothing.
function outlineText(payload: WordlistPayload | null): string {
  const [first] = rowsOf(payload)
  if (!first) return ''
  return [first.word, first.translation]
    .map((side) => (typeof side === 'string' ? firstLine(side) : ''))
    .filter((text) => text !== '')
    .join(' - ')
}

// The student's content: the rows with both sides filled, in stored order.
function project(payload: WordlistPayload | null): WordlistContent {
  const words = rowsOf(payload).filter(
    (row): row is Word =>
      typeof row.word === 'string' &&
      typeof row.translation === 'string' &&
      !isBlank(row.word) &&
      !isBlank(row.translation),
  )
  const language = payload?.translationLanguage
  return {
    translationLanguage: typeof language === 'string' ? language : '',
    words,
  }
}

const WORDLIST = catalogueRowOf('wordlist')

export const wordlistEntry: ItemTypeEntry<
  WordlistPayload,
  WordlistContent,
  unknown
> = {
  code: WORDLIST.code,
  names: WORDLIST.names,
  icon: WORDLIST.icon,
  needsTargetLanguage: true,
  // No valid payload exists before a word is written: the Editor starts from the draft.
  initialPayload: () => null,
  draftPayload: () => ({
    translationLanguage: '',
    words: [{ word: '', translation: '' }],
  }),
  outlineText,
  Editor: WordlistEditor,
  project,
  View: WordlistView,
}
