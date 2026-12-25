import { isCalendarDate } from '../calendarDate'
import { apiRequest } from './client'
import { readStoredAnswer, type StoredAnswer } from './studentLessons'
import { toId } from './toId'

const STATUSES = ['new', 'on review', 'returned', 'completed'] as const

export type HomeworkStatus = (typeof STATUSES)[number]

export type StudentHomework = {
  id: string
  courseTitle: string
  title: string | null
  // A calendar date, `YYYY-MM-DD`.
  dueDate: string | null
  status: HomeworkStatus
  // The creation instant: it names an untitled homework.
  createdAt: string
}

const ITEM_STATES = ['todo', 'done', 'redo'] as const

export type HomeworkItemState = (typeof ITEM_STATES)[number]

export type StudentHomeworkItem = {
  id: string
  // The registry type; an unknown one is shown as unsupported.
  type: string
  title: string | null
  content: unknown
  lessonId: string
  lessonTitle: string
  // False when the item's lesson is closed: then there is no content and no answer.
  available: boolean
  state: HomeworkItemState
  locked: boolean
  answer: StoredAnswer | undefined
}

export type StudentHomeworkDetails = StudentHomework & {
  courseId: string
  teacherName: string
  instruction: string | null
  sentAt: string | null
  reviewComment: string | null
  reviewCommentAt: unknown
  items: StudentHomeworkItem[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isTextOrNull(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

// The fields the list and the page share; undefined for a malformed one.
function readHead(raw: unknown): StudentHomework | undefined {
  if (!isRecord(raw)) return undefined
  const id = toId(raw.id)
  const status = STATUSES.find((one) => one === raw.status)
  const { courseTitle, title, dueDate, createdAt } = raw
  if (
    id === undefined ||
    typeof courseTitle !== 'string' ||
    !isTextOrNull(title) ||
    (dueDate !== null && !isCalendarDate(dueDate)) ||
    status === undefined ||
    typeof createdAt !== 'string' ||
    Number.isNaN(new Date(createdAt).getTime())
  ) {
    return undefined
  }
  return { id, courseTitle, title, dueDate, status, createdAt }
}

function readItem(raw: unknown): StudentHomeworkItem {
  const item = isRecord(raw) ? raw : {}
  const id = toId(item.id)
  const lessonId = toId(item.lessonId)
  const state = ITEM_STATES.find((one) => one === item.state)
  const { available, locked, answer } = item
  if (
    id === undefined ||
    lessonId === undefined ||
    typeof available !== 'boolean' ||
    typeof locked !== 'boolean' ||
    state === undefined ||
    (answer !== null && !isRecord(answer))
  ) {
    throw new Error('Response is not a homework')
  }
  return {
    id,
    type: typeof item.type === 'string' ? item.type : '',
    title: typeof item.title === 'string' ? item.title : null,
    content: item.content,
    lessonId,
    lessonTitle: typeof item.lessonTitle === 'string' ? item.lessonTitle : '',
    available,
    state,
    locked,
    answer: answer === null ? undefined : readStoredAnswer(answer),
  }
}

// One homework with its items. A malformed head or item throws, so a partial homework is
// never shown.
export async function getHomework(
  homeworkId: string,
  signal?: AbortSignal,
): Promise<StudentHomeworkDetails> {
  const response = await apiRequest(
    `student/homework/${encodeURIComponent(homeworkId)}`,
    { signal },
  )
  const body = (await response.json()) as unknown
  const head = readHead(body)
  const fields = isRecord(body) ? body : {}
  const courseId = toId(fields.courseId)
  const { teacherName, instruction, sentAt, reviewComment, items } = fields
  if (
    head === undefined ||
    courseId === undefined ||
    typeof teacherName !== 'string' ||
    !isTextOrNull(instruction) ||
    !isTextOrNull(sentAt) ||
    !isTextOrNull(reviewComment) ||
    !Array.isArray(items)
  ) {
    throw new Error('Response is not a homework')
  }
  return {
    ...head,
    courseId,
    teacherName,
    instruction,
    sentAt,
    reviewComment,
    reviewCommentAt: fields.reviewCommentAt,
    items: items.map(readItem),
  }
}

// Sends the homework for review; a 204 resolves.
export async function sendHomework(homeworkId: string): Promise<void> {
  await apiRequest(`student/homework/${encodeURIComponent(homeworkId)}/send`, {
    method: 'POST',
  })
}

// The student's homework in the backend's order (newest first). A body that is not a list, or
// one malformed entry, throws: neither "no homework" nor a partial list is ever shown.
export async function listMyHomework(
  signal?: AbortSignal,
): Promise<StudentHomework[]> {
  const response = await apiRequest('student/homework', { signal })
  const body = (await response.json()) as unknown
  if (!Array.isArray(body)) {
    throw new Error('Response is not a list')
  }
  return body.map((raw) => {
    const head = readHead(raw)
    if (head === undefined) {
      throw new Error('Response is not a homework')
    }
    return head
  })
}
