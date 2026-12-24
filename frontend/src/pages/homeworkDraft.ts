import type { HomeworkSummary } from '../api/homework'

// What the homework dialog holds while select mode is on (web-homework R2-S6): the typed
// values, the choice, and the last read options that name it, so a reopened dialog shows
// and sends them while the lists are read again.
export type HomeworkDraft = {
  // Blank: no student chosen.
  studentId: string
  // Blank: "New homework".
  homeworkId: string
  title: string
  instruction: string
  dueDate: string
  students?: { id: string; name: string; label: string }[]
  // The `new` homework of one student.
  homework?: { studentId: string; list: HomeworkSummary[] }
}

export const EMPTY_HOMEWORK_DRAFT: HomeworkDraft = {
  studentId: '',
  homeworkId: '',
  title: '',
  instruction: '',
  dueDate: '',
}

// The label of each homework option: the title, or "Homework of <date>". Options that would
// read the same (also the same as "New homework") add the creation date and time.
export function homeworkLabels(
  list: HomeworkSummary[],
  language: string | undefined,
  newLabel: string,
  untitled: (date: string) => string,
): Record<string, string> {
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'long' })
  const time = new Intl.DateTimeFormat(language, { timeStyle: 'short' })
  const entries = list.map((homework) => {
    const created = new Date(homework.createdAt)
    const known = !Number.isNaN(created.getTime())
    const day = known ? date.format(created) : ''
    return {
      id: homework.id,
      label: homework.title ?? untitled(day),
      stamp: known ? `${day}, ${time.format(created)}` : '',
    }
  })
  const counts = new Map([[newLabel, 1]])
  for (const { label } of entries) {
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  return Object.fromEntries(
    entries.map(({ id, label, stamp }) => [
      id,
      (counts.get(label) ?? 0) > 1 && stamp ? `${label} (${stamp})` : label,
    ]),
  )
}
