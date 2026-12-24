import { apiRequest } from './client'
import { toId } from './toId'

// A homework of one student as the list shows it.
export type HomeworkSummary = {
  id: string
  title: string | null
  status: string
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

// The backend refuses a blank string (400 `REQUIRED`): a blank field is sent as null.
function orNull(value: string) {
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
  await apiRequest(
    `${homeworkPath(courseId, studentId)}/${encodeURIComponent(homeworkId)}` +
      `/items/${encodeURIComponent(itemId)}`,
    { method: 'PUT' },
  )
}
