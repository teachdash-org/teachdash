import { isCalendarDate } from '../calendarDate'
import { apiRequest, discardBody } from './client'
import type { HomeworkItemState, HomeworkStatus } from './studentHomework'
import { toResult, type StudentResult } from './studentResults'
import { toId } from './toId'

// A homework of one student as the list shows it.
export type HomeworkSummary = {
  id: string
  title: string | null
  status: string
  // The ISO instant the backend stored.
  createdAt: string
}

// A homework of one student as the teacher's homework page lists it.
export type HomeworkEntry = {
  id: string
  title: string | null
  // "yyyy-mm-dd".
  dueDate: string | null
  status: HomeworkStatus
  itemCount: number
  // The ISO instant the backend stored.
  createdAt: string
}

export type NewHomework = {
  title: string
  instruction: string
  // "yyyy-mm-dd", or blank.
  dueDate: string
  itemIds: string[]
}

function homeworkPath(courseId: string, studentId: string) {
  return (
    `teacher/courses/${encodeURIComponent(courseId)}` +
    `/students/${encodeURIComponent(studentId)}/homework`
  )
}

function toSummary(raw: unknown): HomeworkSummary {
  const item = raw as Record<string, unknown> | null
  const id = toId(item?.id)
  if (
    id === undefined ||
    typeof item?.status !== 'string' ||
    typeof item.createdAt !== 'string'
  ) {
    throw new Error('Response is not a homework')
  }
  return {
    id,
    title: typeof item.title === 'string' ? item.title : null,
    status: item.status,
    createdAt: item.createdAt,
  }
}

// Every homework of the student in this course, in the backend's order.
export async function listHomework(
  courseId: string,
  studentId: string,
): Promise<HomeworkSummary[]> {
  const response = await apiRequest(homeworkPath(courseId, studentId))
  const body = (await response.json()) as unknown
  if (!Array.isArray(body)) {
    throw new Error('Response is not a list')
  }
  return body.map(toSummary)
}

const STATUSES: readonly HomeworkStatus[] = [
  'new',
  'on review',
  'returned',
  'completed',
]

function toEntry(raw: unknown): HomeworkEntry {
  const item = raw as Record<string, unknown> | null
  const id = toId(item?.id)
  const status = STATUSES.find((known) => known === item?.status)
  if (
    id === undefined ||
    status === undefined ||
    (item?.title !== null && typeof item?.title !== 'string') ||
    (item.dueDate !== null && !isCalendarDate(item.dueDate)) ||
    typeof item.itemCount !== 'number' ||
    !Number.isInteger(item.itemCount) ||
    item.itemCount < 0 ||
    typeof item.createdAt !== 'string'
  ) {
    throw new Error('Response is not a homework')
  }
  return {
    id,
    title: item.title,
    dueDate: item.dueDate,
    status,
    itemCount: item.itemCount,
    createdAt: item.createdAt,
  }
}

// The same list, read strictly for the homework page: a malformed entry fails the whole read.
export async function listHomeworkEntries(
  courseId: string,
  studentId: string,
): Promise<HomeworkEntry[]> {
  const response = await apiRequest(homeworkPath(courseId, studentId))
  const body = (await response.json()) as unknown
  if (!Array.isArray(body)) {
    throw new Error('Response is not a list')
  }
  return body.map(toEntry)
}

// One homework as the edit dialog reads it.
export type HomeworkDetail = {
  title: string | null
  instruction: string | null
  // "yyyy-mm-dd".
  dueDate: string | null
  status: HomeworkStatus
  items: HomeworkDetailItem[]
}

export type HomeworkDetailItem = {
  id: string
  lessonTitle: string
  type: string
  title: string | null
}

// The three fields a `PATCH` needs, as typed.
export type HomeworkFields = {
  title: string
  instruction: string
  // "yyyy-mm-dd", or blank.
  dueDate: string
}

function homeworkItemPath(
  courseId: string,
  studentId: string,
  homeworkId: string,
  itemId?: string,
) {
  const homework = `${homeworkPath(courseId, studentId)}/${encodeURIComponent(homeworkId)}`
  return itemId === undefined
    ? homework
    : `${homework}/items/${encodeURIComponent(itemId)}`
}

function isText(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

function toDetailItem(raw: unknown): HomeworkDetailItem {
  const item = raw as Record<string, unknown> | null
  const id = toId(item?.itemId)
  if (
    id === undefined ||
    typeof item?.lessonTitle !== 'string' ||
    typeof item.type !== 'string' ||
    !isText(item.title)
  ) {
    throw new Error('Response is not a homework item')
  }
  return {
    id,
    lessonTitle: item.lessonTitle,
    type: item.type,
    title: item.title,
  }
}

// Strict: a malformed body fails the whole read. An item type the client does not know and
// null fields are legal.
function toDetail(body: Record<string, unknown> | null): HomeworkDetail {
  const status = STATUSES.find((known) => known === body?.status)
  if (
    toId(body?.id) === undefined ||
    status === undefined ||
    !isText(body?.title) ||
    !isText(body.instruction) ||
    (body.dueDate !== null && !isCalendarDate(body.dueDate)) ||
    !Array.isArray(body.items)
  ) {
    throw new Error('Response is not a homework')
  }
  return {
    title: body.title,
    instruction: body.instruction,
    dueDate: body.dueDate,
    status,
    items: body.items.map(toDetailItem),
  }
}

async function readDetail(response: Response): Promise<HomeworkDetail> {
  return toDetail((await response.json()) as Record<string, unknown> | null)
}

export async function getHomework(
  courseId: string,
  studentId: string,
  homeworkId: string,
): Promise<HomeworkDetail> {
  return readDetail(
    await apiRequest(homeworkItemPath(courseId, studentId, homeworkId)),
  )
}

// One homework as the teacher's review page reads it.
export type HomeworkReview = Omit<HomeworkDetail, 'items'> & {
  // The ISO instant the backend stored: it names an untitled homework.
  createdAt: string
  reviewComment: string | null
  reviewCommentAt: unknown
  items: HomeworkReviewItem[]
}

export type HomeworkReviewItem = HomeworkDetailItem & {
  lessonId: string
  state: HomeworkItemState
  // The student's current answer, or null when there is none.
  answer: StudentResult | null
}

const ITEM_STATES: readonly HomeworkItemState[] = ['todo', 'done', 'redo']

// Beyond the shared item fields: a `PATCH` and an item `DELETE` answer without an answer, so
// only the review page asks for one.
function toReviewItem(raw: unknown): HomeworkReviewItem {
  const shared = toDetailItem(raw)
  const item = raw as Record<string, unknown>
  const lessonId = toId(item.lessonId)
  const state = ITEM_STATES.find((known) => known === item.state)
  const { answer } = item
  if (
    lessonId === undefined ||
    state === undefined ||
    (answer !== null && (typeof answer !== 'object' || Array.isArray(answer)))
  ) {
    throw new Error('Response is not a homework item')
  }
  return {
    ...shared,
    lessonId,
    state,
    answer: answer === null ? null : toResult(answer),
  }
}

export async function getHomeworkReview(
  courseId: string,
  studentId: string,
  homeworkId: string,
): Promise<HomeworkReview> {
  const response = await apiRequest(
    homeworkItemPath(courseId, studentId, homeworkId),
  )
  const body = (await response.json()) as Record<string, unknown> | null
  const detail = toDetail(body)
  const { createdAt, reviewComment, reviewCommentAt, items } = body!
  if (typeof createdAt !== 'string' || !isText(reviewComment)) {
    throw new Error('Response is not a homework')
  }
  return {
    ...detail,
    createdAt,
    reviewComment,
    reviewCommentAt,
    items: (items as unknown[]).map(toReviewItem),
  }
}

// The teacher's mark of one item of a homework on review; no control sends `todo`.
export async function setHomeworkItemState(
  courseId: string,
  studentId: string,
  homeworkId: string,
  itemId: string,
  state: Exclude<HomeworkItemState, 'todo'>,
): Promise<void> {
  const item = homeworkItemPath(courseId, studentId, homeworkId, itemId)
  discardBody(
    await apiRequest(`${item}/state`, { method: 'PUT', body: { state } }),
  )
}

// The teacher returns or completes a homework on review. A blank comment is not sent; any
// other goes as typed.
async function closeHomework(
  action: 'return' | 'complete',
  courseId: string,
  studentId: string,
  homeworkId: string,
  comment: string,
): Promise<void> {
  const homework = homeworkItemPath(courseId, studentId, homeworkId)
  discardBody(
    await apiRequest(`${homework}/${action}`, {
      method: 'POST',
      body: comment.trim() === '' ? {} : { comment },
    }),
  )
}

export function returnHomework(
  courseId: string,
  studentId: string,
  homeworkId: string,
  comment: string,
): Promise<void> {
  return closeHomework('return', courseId, studentId, homeworkId, comment)
}

export function completeHomework(
  courseId: string,
  studentId: string,
  homeworkId: string,
  comment: string,
): Promise<void> {
  return closeHomework('complete', courseId, studentId, homeworkId, comment)
}

// Resolves to the homework as the backend stored it.
export async function updateHomework(
  courseId: string,
  studentId: string,
  homeworkId: string,
  fields: HomeworkFields,
): Promise<HomeworkDetail> {
  return readDetail(
    await apiRequest(homeworkItemPath(courseId, studentId, homeworkId), {
      method: 'PATCH',
      body: {
        title: orNull(fields.title),
        instruction: orNull(fields.instruction),
        dueDate: orNull(fields.dueDate),
      },
    }),
  )
}

// 'deleted': it was the last item, and the homework went with it (204). Else resolves to the
// homework as it is now.
export async function deleteHomeworkItem(
  courseId: string,
  studentId: string,
  homeworkId: string,
  itemId: string,
): Promise<HomeworkDetail | 'deleted'> {
  const response = await apiRequest(
    homeworkItemPath(courseId, studentId, homeworkId, itemId),
    { method: 'DELETE' },
  )
  if (response.status !== 204) return readDetail(response)
  discardBody(response)
  return 'deleted'
}

export async function deleteHomework(
  courseId: string,
  studentId: string,
  homeworkId: string,
): Promise<void> {
  discardBody(
    await apiRequest(homeworkItemPath(courseId, studentId, homeworkId), {
      method: 'DELETE',
    }),
  )
}

// The backend refuses a blank string (400 `REQUIRED`): a blank field is sent as null.
export function orNull(value: string) {
  return value.trim() === '' ? null : value
}

export async function createHomework(
  courseId: string,
  studentId: string,
  homework: NewHomework,
): Promise<void> {
  await apiRequest(homeworkPath(courseId, studentId), {
    method: 'POST',
    body: {
      title: orNull(homework.title),
      instruction: orNull(homework.instruction),
      dueDate: orNull(homework.dueDate),
      itemIds: homework.itemIds,
    },
  })
}

// Answers 200 also when the homework already holds the item.
export async function addHomeworkItem(
  courseId: string,
  studentId: string,
  homeworkId: string,
  itemId: string,
): Promise<void> {
  await apiRequest(homeworkItemPath(courseId, studentId, homeworkId, itemId), {
    method: 'PUT',
  })
}

// Homework on review, grouped by student and then by course, in the backend's order.
export type WaitingCourse = {
  courseId: string
  courseTitle: string
  count: number
}

export type WaitingStudent = {
  studentId: string
  count: number
  courses: WaitingCourse[]
}

export type WaitingHomework = {
  total: number
  students: WaitingStudent[]
}

const malformedCounts = () => new Error('Response is not homework counts')

function toRecord(raw: unknown): Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw malformedCounts()
  }
  return raw as Record<string, unknown>
}

function toList(raw: unknown): unknown[] {
  if (!Array.isArray(raw)) throw malformedCounts()
  return raw
}

function toCount(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0) {
    throw malformedCounts()
  }
  return raw
}

function toWaitingCourse(raw: unknown): WaitingCourse {
  const course = toRecord(raw)
  const courseId = toId(course.courseId)
  if (courseId === undefined || typeof course.courseTitle !== 'string') {
    throw malformedCounts()
  }
  return {
    courseId,
    courseTitle: course.courseTitle,
    count: toCount(course.count),
  }
}

function toWaitingStudent(raw: unknown): WaitingStudent {
  const student = toRecord(raw)
  const studentId = toId(student.studentId)
  if (studentId === undefined) throw malformedCounts()
  return {
    studentId,
    count: toCount(student.count),
    courses: toList(student.courses)
      .map(toWaitingCourse)
      .filter((course) => course.count > 0),
  }
}

// Strict: a malformed part fails the whole read. Sums are not compared; groups of 0 are dropped.
export async function getWaitingHomework(): Promise<WaitingHomework> {
  const response = await apiRequest('teacher/homework/waiting')
  const body = toRecord((await response.json()) as unknown)
  return {
    total: toCount(body.total),
    students: toList(body.students)
      .map(toWaitingStudent)
      .filter((student) => student.count > 0),
  }
}
