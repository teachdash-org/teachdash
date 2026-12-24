import { apiRequest } from './client'

export type Lesson = {
  id: string
  title: string
  position: number
  createdAt: string
  updatedAt: string
}

// Only the list answers the counts.
export type ListedLesson = Lesson & {
  partCount?: number
  itemCount?: number
}

function toLesson(raw: unknown): Lesson {
  const item = raw as Record<string, unknown> | null
  if (
    (typeof item?.id !== 'string' && typeof item?.id !== 'number') ||
    typeof item.title !== 'string' ||
    typeof item.position !== 'number'
  ) {
    throw new Error('Response is not a lesson')
  }
  return {
    id: String(item.id),
    title: item.title,
    position: item.position,
    createdAt: typeof item.createdAt === 'string' ? item.createdAt : '',
    updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : '',
  }
}

function isCount(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0
}

// A bad count must not fail the list: the lesson is kept without both counts.
function toListedLesson(raw: unknown): ListedLesson {
  const lesson = toLesson(raw)
  const { partCount, itemCount } = raw as Record<string, unknown>
  return isCount(partCount) && isCount(itemCount)
    ? { ...lesson, partCount, itemCount }
    : lesson
}

function lessonsPath(courseId: string) {
  return `teacher/courses/${encodeURIComponent(courseId)}/lessons`
}

function lessonPath(courseId: string, lessonId: string) {
  return `${lessonsPath(courseId)}/${encodeURIComponent(lessonId)}`
}

// The backend returns the lessons in position order.
export async function listLessons(
  courseId: string,
  signal?: AbortSignal,
): Promise<ListedLesson[]> {
  const response = await apiRequest(lessonsPath(courseId), { signal })
  const body = (await response.json()) as unknown
  if (!Array.isArray(body)) {
    throw new Error('Response is not a list')
  }
  return body.map(toListedLesson)
}

export async function createLesson(
  courseId: string,
  title: string,
): Promise<Lesson> {
  const response = await apiRequest(lessonsPath(courseId), {
    method: 'POST',
    body: { title },
  })
  return toLesson(await response.json())
}

export async function renameLesson(
  courseId: string,
  lessonId: string,
  title: string,
): Promise<Lesson> {
  const response = await apiRequest(lessonPath(courseId, lessonId), {
    method: 'PATCH',
    body: { title },
  })
  return toLesson(await response.json())
}

// The copy goes to the end of the target course, which may be the source's own.
export async function copyLesson(
  targetCourseId: string,
  sourceLessonId: string,
): Promise<Lesson> {
  const response = await apiRequest(`${lessonsPath(targetCourseId)}/copy`, {
    method: 'POST',
    body: { sourceLessonId },
  })
  return toLesson(await response.json())
}

// The backend clamps the position and returns only the moved lesson.
export async function moveLesson(
  courseId: string,
  lessonId: string,
  position: number,
): Promise<Lesson> {
  const response = await apiRequest(
    `${lessonPath(courseId, lessonId)}/position`,
    { method: 'PATCH', body: { position } },
  )
  return toLesson(await response.json())
}

export async function deleteLesson(
  courseId: string,
  lessonId: string,
): Promise<void> {
  await apiRequest(lessonPath(courseId, lessonId), { method: 'DELETE' })
}
