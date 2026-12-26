import { apiRequest } from './client'
import { readPreviousReview, type PreviousReview } from './previousReview'

// One answered item of one student's lesson, as the teacher reads it: the answer and its
// result, its review, the earlier check (R14) and the item as it was answered
// (web-course-students R5 to R8). `itemChanged`, which the page does not show, is not read.
export type StudentResult = {
  itemId: string
  result: string
  answer: unknown
  marks: unknown
  acceptedAnswers: unknown
  // The instant as received: a review write sends it back unchanged.
  submittedAt: string
  checkedAt: string | null
  comment: string | null
  commentedAt: string | null
  previous: PreviousReview | null
  attempts: number | null
  maxAttempts: number | null
  teacherOnly: boolean
  item: { type: string; title: string | null; payload: unknown }
}

// One answer of the student in the course that waits for a check (`answers` R14).
export type UncheckedAnswer = {
  lessonId: string
  lessonTitle: string
  itemId: string
  itemType: string
  itemTitle: string | null
  submittedAt: string
}

// The endpoint returns at most this many entries, the oldest.
export const UNCHECKED_CAP = 200

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

const text = (value: unknown) => (typeof value === 'string' ? value : '')
const textOrNull = (value: unknown) =>
  typeof value === 'string' ? value : null
// A count the server sends: a positive integer, else nothing is shown.
function toCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
    ? value
    : null
}

export function toResult(raw: unknown): StudentResult {
  const entry = isRecord(raw) ? raw : {}
  const item = isRecord(entry.item) ? entry.item : {}
  return {
    itemId: text(entry.itemId),
    result: text(entry.result),
    answer: entry.answer,
    marks: entry.marks,
    acceptedAnswers: entry.acceptedAnswers,
    submittedAt: text(entry.submittedAt),
    checkedAt: textOrNull(entry.checkedAt),
    comment: textOrNull(entry.comment),
    commentedAt: textOrNull(entry.commentedAt),
    previous: readPreviousReview(entry.previous),
    attempts: toCount(entry.attempts),
    maxAttempts: toCount(entry.maxAttempts),
    teacherOnly: entry.teacherOnly === true,
    item: {
      type: text(item.type),
      title: textOrNull(item.title),
      payload: item.payload,
    },
  }
}

function toUnchecked(raw: unknown): UncheckedAnswer {
  const entry = isRecord(raw) ? raw : {}
  return {
    lessonId: text(entry.lessonId),
    lessonTitle: text(entry.lessonTitle),
    itemId: text(entry.itemId),
    itemType: text(entry.itemType),
    itemTitle: textOrNull(entry.itemTitle),
    submittedAt: text(entry.submittedAt),
  }
}

// A body that is not a list throws, so it is never read as an empty one.
async function getList(path: string, signal: AbortSignal | undefined) {
  const response = await apiRequest(path, { signal })
  const body = (await response.json()) as unknown
  if (!Array.isArray(body)) {
    throw new Error('Response is not a list')
  }
  return body as unknown[]
}

const studentPath = (courseId: string, studentId: string) =>
  `teacher/courses/${encodeURIComponent(courseId)}/students/${encodeURIComponent(studentId)}`

// The answered items in part then item order. The teacher's own data only: any other address
// answers 404.
export async function listStudentResults(
  courseId: string,
  studentId: string,
  lessonId: string,
  signal?: AbortSignal,
): Promise<StudentResult[]> {
  const path = `${studentPath(courseId, studentId)}/lessons/${encodeURIComponent(lessonId)}/answers`
  return (await getList(path, signal)).map(toResult)
}

// The student's unchecked answers in the course, all lessons, oldest first.
export async function listUncheckedAnswers(
  courseId: string,
  studentId: string,
  signal?: AbortSignal,
): Promise<UncheckedAnswer[]> {
  const path = `${studentPath(courseId, studentId)}/answers/unchecked`
  return (await getList(path, signal)).map(toUnchecked)
}

const answerPath = (
  courseId: string,
  studentId: string,
  lessonId: string,
  itemId: string,
) =>
  `${studentPath(courseId, studentId)}/lessons/${encodeURIComponent(lessonId)}/items/${encodeURIComponent(itemId)}/answer`

const verdictPath = (...of: Parameters<typeof answerPath>) =>
  `${answerPath(...of)}/verdict`

const commentPath = (...of: Parameters<typeof answerPath>) =>
  `${answerPath(...of)}/comment`

// Sets the teacher's verdict on an answer (`answers` R10). `submittedAt` is the value as it
// was read: an answer sent since is refused with 409 `ANSWER_CHANGED`.
export async function setVerdict(
  courseId: string,
  studentId: string,
  lessonId: string,
  itemId: string,
  verdict: { result: 'correct' | 'wrong'; submittedAt: string },
): Promise<void> {
  await apiRequest(verdictPath(courseId, studentId, lessonId, itemId), {
    method: 'PUT',
    body: { result: verdict.result, submittedAt: verdict.submittedAt },
  })
}

export async function takeBackVerdict(
  courseId: string,
  studentId: string,
  lessonId: string,
  itemId: string,
): Promise<void> {
  await apiRequest(verdictPath(courseId, studentId, lessonId, itemId), {
    method: 'DELETE',
  })
}

// Sets the teacher's comment on an answer (`answers` R12), the text as typed. An answer sent
// since `submittedAt` is refused with 409 `ANSWER_CHANGED`.
export async function saveComment(
  courseId: string,
  studentId: string,
  lessonId: string,
  itemId: string,
  comment: { text: string; submittedAt: string },
): Promise<void> {
  await apiRequest(commentPath(courseId, studentId, lessonId, itemId), {
    method: 'PUT',
    body: { text: comment.text, submittedAt: comment.submittedAt },
  })
}

export async function removeComment(
  courseId: string,
  studentId: string,
  lessonId: string,
  itemId: string,
): Promise<void> {
  await apiRequest(commentPath(courseId, studentId, lessonId, itemId), {
    method: 'DELETE',
  })
}
