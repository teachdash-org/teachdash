import { isCalendarDate } from '../calendarDate'
import { apiRequest } from './client'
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
    const item = raw as Record<string, unknown> | null
    const id = toId(item?.id)
    const status = STATUSES.find((one) => one === item?.status)
    const title = item?.title
    const dueDate = item?.dueDate
    if (
      id === undefined ||
      typeof item?.courseTitle !== 'string' ||
      (title !== null && typeof title !== 'string') ||
      (dueDate !== null && !isCalendarDate(dueDate)) ||
      status === undefined
    ) {
      throw new Error('Response is not a homework')
    }
    return { id, courseTitle: item.courseTitle, title, dueDate, status }
  })
}
