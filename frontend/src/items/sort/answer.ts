import { isBlank } from '../isBlank'
import { isAcceptedList, isMarkList } from '../resultUnits'
import type { SortContent } from './entry'

const objectOf = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : null

// What the View shows of a received content: the titles (a title that is not a text reads "")
// and the words that are non-blank texts, in the received order. Fewer than 2 titles or no word
// is no usable content.
export function usable(content: unknown): SortContent | null {
  const fields = objectOf(content)
  const titles = Array.isArray(fields?.titles)
    ? fields.titles.map((title) => (typeof title === 'string' ? title : ''))
    : []
  const words = Array.isArray(fields?.words)
    ? fields.words.filter(
        (word): word is string => typeof word === 'string' && !isBlank(word),
      )
    : []
  return titles.length < 2 || words.length === 0 ? null : { titles, words }
}

// An answer as the content can hold it: one list per column (padded with `[]`, extra lists
// dropped, a non-list reads `[]`) of words of the content, each at its first place only, column
// by column. A word is found by its text: the words of a sort item are distinct.
export function fit(
  answer: unknown,
  columns: number,
  words: readonly string[],
): string[][] {
  const given: unknown[] = Array.isArray(answer) ? answer : []
  const free = new Set(words)
  return Array.from({ length: columns }, (_, column) => {
    const list = given[column]
    if (!Array.isArray(list)) return []
    // `delete` is true once for each known word, so a repeat and an unknown word drop.
    return list.filter(
      (word): word is string => typeof word === 'string' && free.delete(word),
    )
  })
}

// A sent or stored answer as the words it placed, column by column in its order: `null` when
// it is not a list of at most `columns` lists of texts (a `null` column has no word). Nothing is
// dropped or moved, so the positions line up with the marks of the result.
export function placedWords(
  answer: unknown,
  columns: number,
): { word: string; column: number }[] | null {
  if (!Array.isArray(answer) || answer.length > columns) return null
  const placed: { word: string; column: number }[] = []
  for (const [column, list] of (answer as unknown[]).entries()) {
    if (list === null) continue
    if (!Array.isArray(list)) return null
    for (const word of list as unknown[]) {
      if (typeof word !== 'string') return null
      placed.push({ word, column })
    }
  }
  return placed
}

export type WordMark = {
  mark: 'correct' | 'wrong'
  // The column the word was checked in.
  column: number
  // The title of the right column, for a wrong word that has one to show.
  right?: string
}

// The mark of each word of a checked answer, known by the word and never by its place, as a
// placed word moves. A word the data repeats gets none; lists that do not line up give none.
// It never throws: the View calls it.
export function wordMarks(
  checked:
    { answer: unknown; marks: unknown; acceptedAnswers: unknown } | undefined,
  columns: number,
): Map<string, WordMark> {
  const found = new Map<string, WordMark>()
  if (!checked) return found
  const { answer, marks, acceptedAnswers } = checked
  const placed = placedWords(answer, columns)
  if (
    placed === null ||
    !isMarkList(marks, placed.length) ||
    !isAcceptedList(acceptedAnswers, placed.length)
  ) {
    return found
  }
  const seen = new Set<string>()
  for (const [at, { word, column }] of placed.entries()) {
    if (seen.has(word)) {
      found.delete(word)
      continue
    }
    seen.add(word)
    const title = acceptedAnswers[at][0]
    const shown =
      marks[at] === 'wrong' && title !== undefined && !isBlank(title)
    found.set(word, {
      mark: marks[at],
      column,
      right: shown ? title : undefined,
    })
  }
  return found
}

// The client check before a send (web-item-sort R5-S4): `REQUIRED` under the index of each
// loose word in the content's words as shown. A backend error at `answer[i]` uses the same
// map with a column index, and is told apart by its code, never `REQUIRED` (design.md 6).
export function check(
  value: unknown,
  content: unknown,
): Record<number, string[]> {
  const shown = usable(content)
  if (shown === null) return {}
  const placed = new Set(
    fit(value, shown.titles.length, shown.words).flatMap((list) => list),
  )
  return Object.fromEntries(
    shown.words.flatMap((word, slot) =>
      placed.has(word) ? [] : [[slot, ['REQUIRED']]],
    ),
  )
}
