import { expect, test } from 'vitest'
import type { VocabularyEntry, VocabularyRef } from '../api/vocabulary'
import { groupEntries } from './vocabularyGroups'

const ATOMS = { id: 'l1', title: 'Atoms' }
const FOOD = { id: 'l2', title: 'Food' }
// Two courses with one title.
const PHYSICS = { id: 'c1', title: 'Physics' }
const PHYSICS_TOO = { id: 'c2', title: 'Physics' }

function entry(
  id: string,
  kind: 'WORD' | 'TERM',
  lesson: VocabularyRef | null,
  course: VocabularyRef | null,
): VocabularyEntry {
  const common = {
    id,
    text: id,
    translation: id,
    context: null,
    sourceLanguage: 'en',
    course,
    lesson,
    addedBy: 'STUDENT' as const,
    practice: null,
  }
  return kind === 'WORD'
    ? { ...common, kind, translationLanguage: 'ru' }
    : { ...common, kind, translationLanguage: null }
}

const shape = (entries: VocabularyEntry[]) =>
  groupEntries(entries).map((group) => [
    group.key,
    group.rows.map((row) => row.id),
  ])

test('[web-vocabulary/R12-S2] Lessons, then words, then terms by course id, then no course', () => {
  const received = [
    entry('a-word', 'WORD', ATOMS, PHYSICS),
    entry('a-term', 'TERM', ATOMS, PHYSICS),
    entry('f-word', 'WORD', FOOD, PHYSICS),
    entry('w1', 'WORD', null, PHYSICS),
    entry('t1', 'TERM', null, PHYSICS),
    entry('n1', 'TERM', null, null),
    entry('w2', 'WORD', null, null),
    entry('u1', 'TERM', null, PHYSICS_TOO),
    entry('t2', 'TERM', null, PHYSICS),
    entry('n2', 'TERM', null, null),
    entry('u2', 'TERM', null, PHYSICS_TOO),
  ]

  expect(shape(received)).toEqual([
    ['lesson:l1', ['a-word', 'a-term']],
    ['lesson:l2', ['f-word']],
    ['words', ['w1', 'w2']],
    ['course:c1', ['t1', 't2']],
    ['course:c2', ['u1', 'u2']],
    ['no-course', ['n1', 'n2']],
  ])
})

test('[web-vocabulary/R12-S3] Every entry of a page is in exactly one group', () => {
  const courses = [PHYSICS, PHYSICS_TOO, null]
  const received = Array.from({ length: 45 }, (_, index) =>
    entry(
      String(index),
      index % 2 ? 'TERM' : 'WORD',
      index < 8 ? (index < 4 ? ATOMS : FOOD) : null,
      courses[index % 3],
    ),
  )
  const groups = groupEntries(received)

  expect(
    groups
      .flatMap((group) => group.rows.map((row) => Number(row.id)))
      .sort((a, b) => a - b),
  ).toEqual(received.map((_, index) => index))
  expect(new Set(groups.map((group) => group.key)).size).toBe(groups.length)
})
