import { apiRequest } from './client'

// One answered item of one student's lesson, as the teacher reads it: the answer and its
// result, plus the item as it was answered (web-course-students R5, R6). Fields the page
// does not show (comment, checkedAt, previous, itemChanged) are not read.
export type StudentResult = {
  itemId: string
  result: string
  answer: unknown
  marks: unknown
  acceptedAnswers: unknown
  attempts: number | null
  maxAttempts: number | null
  teacherOnly: boolean
  item: { type: string; title: string | null; payload: unknown }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

// A count the server sends: a positive integer, else nothing is shown.
function toCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
    ? value
    : null
}

function toResult(raw: unknown): StudentResult {
  const entry = isRecord(raw) ? raw : {}
  const item = isRecord(entry.item) ? entry.item : {}
  return {
    itemId: typeof entry.itemId === 'string' ? entry.itemId : '',
    result: typeof entry.result === 'string' ? entry.result : '',
    answer: entry.answer,
    marks: entry.marks,
    acceptedAnswers: entry.acceptedAnswers,
    attempts: toCount(entry.attempts),
    maxAttempts: toCount(entry.maxAttempts),
    teacherOnly: entry.teacherOnly === true,
    item: {
      type: typeof item.type === 'string' ? item.type : '',
      title: typeof item.title === 'string' ? item.title : null,
      payload: item.payload,
    },
  }
}

// The answered items in part then item order. A body that is not a list throws, so it is never
// read as "no answers". The teacher's own data only: any other address answers 404.
export async function listStudentResults(
  courseId: string,
  studentId: string,
  lessonId: string,
  signal?: AbortSignal,
): Promise<StudentResult[]> {
  const response = await apiRequest(
    `teacher/courses/${encodeURIComponent(courseId)}/students/${encodeURIComponent(studentId)}/lessons/${encodeURIComponent(lessonId)}/answers`,
    { signal },
  )
  const body = (await response.json()) as unknown
  if (!Array.isArray(body)) {
    throw new Error('Response is not a list')
  }
  return body.map(toResult)
}
