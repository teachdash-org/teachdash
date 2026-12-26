import { entryFor, type AnyItemTypeEntry } from '../items/registry'
import type { LiveAnswersEntry } from './useLiveAnswers'
import type { PreviewPart } from './useLessonPreview'

// What the teacher's live page counts (web-live-lesson R7): the answerable items it renders,
// each with its part and its number there, and what the participants' answers hold of them.

export type NumberedItem = {
  partId: string
  // Its position among the shown items of its part, theory included, from 1.
  number: number
}

export type RowAnswers =
  | { status: 'loading' }
  | { status: 'failed'; retrying: boolean }
  | {
      status: 'ready'
      answered: number
      // How many items there are to answer.
      answerable: number
      correct: number
      wrong: number
      unchecked: number
    }

export type ItemCounts = {
  number: number
  // null until every listed participant's first read has ended.
  answered: number | null
  notLoaded: number
}

// Empty until every part's items read has settled; a failed part gives no items.
export function numberItems(
  parts: readonly PreviewPart[],
  types: readonly AnyItemTypeEntry[],
) {
  const numbered = new Map<string, NumberedItem>()
  if (parts.some(({ items }) => items.status === 'loading')) return numbered
  for (const { part, items } of parts) {
    if (items.status !== 'ready') continue
    // A hidden item is not rendered: it takes no number.
    const shown = items.items.filter((item) => !item.teacherOnly)
    shown.forEach((item, index) => {
      if (!entryFor(item.type, types)?.AnswerResult) return
      numbered.set(item.id, { partId: part.id, number: index + 1 })
    })
  }
  return numbered
}

export function countAnswers(
  numbered: ReadonlyMap<string, NumberedItem>,
  studentIds: readonly string[],
  entries: ReadonlyMap<string, LiveAnswersEntry>,
) {
  // The answers of one student to the numbered items; an entry of another item is ignored.
  const students = new Map<string, RowAnswers>()
  const answeredItems: string[] = []
  let notLoaded = 0
  let pending = false
  for (const id of studentIds) {
    const entry = entries.get(id)
    if (entry?.failed) {
      notLoaded += 1
      students.set(id, { status: 'failed', retrying: entry.retrying })
      continue
    }
    if (!entry?.answers) {
      pending = true
      students.set(id, { status: 'loading' })
      continue
    }
    const counted = entry.answers.filter((each) => numbered.has(each.itemId))
    answeredItems.push(...counted.map((each) => each.itemId))
    const of = (result: string) =>
      counted.filter((each) => each.result === result).length
    students.set(id, {
      status: 'ready',
      answered: counted.length,
      answerable: numbered.size,
      correct: of('correct'),
      wrong: of('wrong'),
      unchecked: of('unchecked'),
    })
  }
  const items = new Map<string, ItemCounts>()
  for (const [itemId, { number }] of numbered) {
    items.set(itemId, {
      number,
      answered: pending
        ? null
        : answeredItems.filter((each) => each === itemId).length,
      notLoaded,
    })
  }
  return { items, students }
}
