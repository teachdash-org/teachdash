import { ApiError, apiRequest } from './client'
import { readPreviousReview, type PreviousReview } from './previousReview'

// The student's lesson, its stored answers and the send of an answer (web-student-content
// R3, R4; design.md decisions 1 and 2).

export type LessonItem = {
  id: string
  type: string
  title: string | null
  content: unknown
}

export type LessonPart = {
  id: string
  title: string
  items: LessonItem[]
}

export type StudentLessonView = {
  id: string
  title: string
  parts: LessonPart[]
}

// One stored answer of an item. `result`, `marks` and `acceptedAnswers` are kept as sent:
// each type's `AnswerResult` checks its own shapes.
export type StoredAnswer = {
  itemId: string
  result: string
  answer: unknown
  submittedAt: string | null
  itemChanged: boolean
  // The item is in homework the student sent: its answer can no longer change.
  locked: boolean
  acceptedAnswers: unknown
  marks: unknown
  checkedAt: string | null
  comment: string | null
  commentedAt: string | null
  // The teacher's earlier check of the item's answer, or null.
  previous: PreviousReview | null
}

export type SentAnswer = {
  itemId: string
  result: string
  submittedAt: string | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : ''
}

// An item of an unknown shape is kept (an empty type is an unregistered item), never dropped.
function readItem(raw: unknown): LessonItem {
  if (!isRecord(raw)) {
    return { id: '', type: '', title: null, content: null }
  }
  return {
    id: text(raw.id),
    type: typeof raw.type === 'string' ? raw.type : '',
    title: typeof raw.title === 'string' ? raw.title : null,
    content: raw.content,
  }
}

function readPart(raw: unknown): LessonPart {
  const part = isRecord(raw) ? raw : {}
  return {
    id: text(part.id),
    title: text(part.title),
    items: Array.isArray(part.items) ? part.items.map(readItem) : [],
  }
}

const base = (courseId: string, lessonId: string) =>
  `student/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}`

// A body that is not an object with a `parts` list throws, so it is never read as an empty
// lesson.
export async function getLesson(
  courseId: string,
  lessonId: string,
  signal?: AbortSignal,
): Promise<StudentLessonView> {
  const response = await apiRequest(base(courseId, lessonId), { signal })
  const body = (await response.json()) as unknown
  if (!isRecord(body) || !Array.isArray(body.parts)) {
    throw new Error('Response is not a lesson')
  }
  return {
    id: text(body.id),
    title: text(body.title),
    parts: body.parts.map(readPart),
  }
}

export function readStoredAnswer(entry: Record<string, unknown>): StoredAnswer {
  return {
    itemId: text(entry.itemId),
    result: typeof entry.result === 'string' ? entry.result : '',
    answer: entry.answer,
    submittedAt:
      typeof entry.submittedAt === 'string' ? entry.submittedAt : null,
    itemChanged: entry.itemChanged === true,
    locked: entry.locked === true,
    acceptedAnswers: entry.acceptedAnswers,
    marks: entry.marks,
    checkedAt: typeof entry.checkedAt === 'string' ? entry.checkedAt : null,
    comment: typeof entry.comment === 'string' ? entry.comment : null,
    commentedAt:
      typeof entry.commentedAt === 'string' ? entry.commentedAt : null,
    previous: readPreviousReview(entry.previous),
  }
}

// A body that is not a list throws, so it is never read as "no answers".
export async function listAnswers(
  courseId: string,
  lessonId: string,
  signal?: AbortSignal,
): Promise<StoredAnswer[]> {
  const response = await apiRequest(`${base(courseId, lessonId)}/answers`, {
    signal,
  })
  const body = (await response.json()) as unknown
  if (!Array.isArray(body)) {
    throw new Error('Response is not a list')
  }
  return body.filter(isRecord).map(readStoredAnswer)
}

// A failure is an `ApiError` whose status is read first: a 413 from the proxy cap may carry
// a body that is not problem+json (`isProblem` false, no `code`).
export async function submitAnswer(
  courseId: string,
  lessonId: string,
  itemId: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<SentAnswer> {
  const response = await apiRequest(
    `${base(courseId, lessonId)}/items/${encodeURIComponent(itemId)}/answer`,
    { method: 'PUT', body, signal },
  )
  const sent = (await response.json()) as unknown
  const entry = isRecord(sent) ? sent : {}
  return {
    itemId: text(entry.itemId),
    result: typeof entry.result === 'string' ? entry.result : '',
    submittedAt:
      typeof entry.submittedAt === 'string' ? entry.submittedAt : null,
  }
}

// Both deletes answer 204 with no body; a failure is an `ApiError` (409 `HOMEWORK_LOCKED`
// and 404 on the item, 404 on the lesson).
export async function deleteItemAnswer(
  courseId: string,
  lessonId: string,
  itemId: string,
  signal?: AbortSignal,
): Promise<void> {
  await apiRequest(
    `${base(courseId, lessonId)}/items/${encodeURIComponent(itemId)}/answer`,
    { method: 'DELETE', signal },
  )
}

export async function deleteLessonAnswers(
  courseId: string,
  lessonId: string,
  signal?: AbortSignal,
): Promise<void> {
  await apiRequest(`${base(courseId, lessonId)}/answers`, {
    method: 'DELETE',
    signal,
  })
}

// The words of a word list to add to the student's dictionary: some stored words, or all.
export type WordsToAdd = { words: string[] } | { all: true }

// The words the answer names, both as stored in the list.
export type AddedWords = { added: string[]; skipped: string[] }

// A body without both lists throws, so it is never read as "nothing was added".
export async function addWordlistWords(
  courseId: string,
  lessonId: string,
  itemId: string,
  body: WordsToAdd,
): Promise<AddedWords> {
  const response = await apiRequest(
    `${base(courseId, lessonId)}/items/${encodeURIComponent(itemId)}/vocabulary`,
    { method: 'POST', body },
  )
  const sent = (await response.json()) as unknown
  if (
    !isRecord(sent) ||
    !Array.isArray(sent.added) ||
    !Array.isArray(sent.skipped)
  ) {
    throw new Error('Response is not an add result')
  }
  return {
    added: sent.added.filter(isRecord).map((entry) => text(entry.text)),
    skipped: sent.skipped.filter(isRecord).map((entry) => text(entry.word)),
  }
}

// The codes of a 400 by where they belong: the item's `answer` itself, and each unit
// `answer[i]` or `mediaIds[i]` by its index (design.md decision 3; a photo answer's `mediaIds[i]`
// is read exactly as `answer[i]`).
export type AnswerProblem = {
  answer: string[]
  units: Record<number, string[]>
}

export function answerProblem(error: ApiError): AnswerProblem {
  const problem: AnswerProblem = { answer: [], units: {} }
  for (const { field, code } of error.fieldErrors) {
    if (field === 'answer') {
      problem.answer.push(code)
      continue
    }
    const match = /^(?:answer|mediaIds)\[(\d+)\]$/.exec(field)
    if (match) {
      const index = Number(match[1])
      ;(problem.units[index] ??= []).push(code)
    }
  }
  return problem
}
