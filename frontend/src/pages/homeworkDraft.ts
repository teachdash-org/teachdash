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
// read the same (also the same as "New homework") add the creation date and time, with the
// seconds where the minutes still do not tell them apart.
export function homeworkLabels(
  list: HomeworkSummary[],
  language: string | undefined,
  newLabel: string,
  untitled: (date: string) => string,
): Record<string, string> {
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'long' })
  const time = new Intl.DateTimeFormat(language, { timeStyle: 'short' })
  const seconds = new Intl.DateTimeFormat(language, { timeStyle: 'medium' })
  const entries = list.map((homework) => {
    const created = new Date(homework.createdAt)
    const known = !Number.isNaN(created.getTime())
    const day = known ? date.format(created) : ''
    const stamped = (format: Intl.DateTimeFormat) =>
      known ? `${day}, ${format.format(created)}` : ''
    return {
      id: homework.id,
      label: homework.title ?? untitled(day),
      short: stamped(time),
      precise: stamped(seconds),
    }
  })
  const repeated = (labels: string[]) =>
    new Set(labels.filter((label, index) => labels.indexOf(label) !== index))
  const plain = repeated([newLabel, ...entries.map((entry) => entry.label)])
  const withStamp = (label: string, stamp: string) =>
    plain.has(label) && stamp ? `${label} (${stamp})` : label
  const same = repeated(
    entries.map(({ label, short }) => withStamp(label, short)),
  )
  return Object.fromEntries(
    entries.map(({ id, label, short, precise }) => {
      const stamp = same.has(withStamp(label, short)) ? precise : short
      return [id, withStamp(label, stamp)]
    }),
  )
}
