import type { VocabularyEntry, VocabularyRef } from '../api/vocabulary'

export type EntryGroup = {
  // Stable across removals of rows, so a group is never remounted.
  key: string
  // Set for the entries of one lesson.
  lesson: VocabularyRef | null
  // Set for the terms of one course that are in no lesson.
  course: VocabularyRef | null
  rows: VocabularyEntry[]
}

// One page of entries in the shown order. The entries of lessons and the words without one are
// cut into runs as received; after them come the terms without a lesson, gathered by course,
// then those of no course. Inside a group the received order stays; every entry is in exactly
// one group.
export function groupEntries(entries: VocabularyEntry[]): EntryGroup[] {
  const runs: EntryGroup[] = []
  const courses = new Map<string, EntryGroup>()
  const noCourse: VocabularyEntry[] = []
  const seen = new Map<string, number>()
  // A key that came before gets a number, so that no two groups share one.
  const unique = (key: string) => {
    const count = (seen.get(key) ?? 0) + 1
    seen.set(key, count)
    return count === 1 ? key : `${key}:${count}`
  }
  for (const entry of entries) {
    const { kind, lesson, course } = entry
    if (!lesson && kind === 'TERM') {
      if (!course) {
        noCourse.push(entry)
        continue
      }
      const group = courses.get(course.id)
      if (group) {
        group.rows.push(entry)
      } else {
        const key = `course:${course.id}`
        courses.set(course.id, { key, lesson: null, course, rows: [entry] })
      }
      continue
    }
    const run = runs.at(-1)
    if (run && run.lesson?.id === lesson?.id) {
      run.rows.push(entry)
    } else {
      const key = unique(lesson ? `lesson:${lesson.id}` : 'words')
      runs.push({ key, lesson, course: null, rows: [entry] })
    }
  }
  return [
    ...runs,
    ...courses.values(),
    ...(noCourse.length
      ? [{ key: 'no-course', lesson: null, course: null, rows: noCourse }]
      : []),
  ]
}
