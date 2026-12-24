import { apiRequest } from './client'

// A course lesson with its access for one student. `openedAt` is the ISO instant the lesson
// was opened for them, or null while it is closed.
export type StudentLesson = {
  id: string
  title: string
  position: number
  open: boolean
  openedAt: string | null
}

function toLesson(raw: unknown): StudentLesson {
  const item = raw as Record<string, unknown> | null
  if (
    (typeof item?.id !== 'string' && typeof item?.id !== 'number') ||
    typeof item.title !== 'string' ||
    typeof item.position !== 'number' ||
    typeof item.open !== 'boolean' ||
    (item.openedAt !== null &&
      item.openedAt !== undefined &&
      typeof item.openedAt !== 'string')
  ) {
    throw new Error('Response is not a student lesson')
  }
  return {
    id: String(item.id),
    title: item.title,
    position: item.position,
    open: item.open,
    openedAt: typeof item.openedAt === 'string' ? item.openedAt : null,
  }
}

function lessonsPath(courseId: string, studentId: string) {
  return `teacher/courses/${encodeURIComponent(courseId)}/students/${encodeURIComponent(studentId)}/lessons`
}

function accessPath(courseId: string, studentId: string, lessonId: string) {
  return `${lessonsPath(courseId, studentId)}/${encodeURIComponent(lessonId)}/access`
}

// The backend returns every lesson of the course in position order, closed ones too.
export async function listStudentLessons(
  courseId: string,
  studentId: string,
  signal?: AbortSignal,
): Promise<StudentLesson[]> {
  const response = await apiRequest(lessonsPath(courseId, studentId), {
    signal,
  })
  const body = (await response.json()) as unknown
  if (!Array.isArray(body)) {
    throw new Error('Response is not a list')
  }
  return body.map(toLesson)
}

// Both answer 204 with no body.
export async function openLesson(
  courseId: string,
  studentId: string,
  lessonId: string,
): Promise<void> {
  await apiRequest(accessPath(courseId, studentId, lessonId), {
    method: 'PUT',
  })
}

export async function closeLesson(
  courseId: string,
  studentId: string,
  lessonId: string,
): Promise<void> {
  await apiRequest(accessPath(courseId, studentId, lessonId), {
    method: 'DELETE',
  })
}

// Every lesson of the course at once, for one student. Both answer 204 with no body.
export async function openAllLessons(
  courseId: string,
  studentId: string,
): Promise<void> {
  await apiRequest(`${lessonsPath(courseId, studentId)}/access`, {
    method: 'PUT',
  })
}

export async function closeAllLessons(
  courseId: string,
  studentId: string,
): Promise<void> {
  await apiRequest(`${lessonsPath(courseId, studentId)}/access`, {
    method: 'DELETE',
  })
}

// One student of the course with the access to one lesson.
export type LessonStudent = { id: string; name: string; open: boolean }

function toLessonStudent(raw: unknown): LessonStudent {
  const item = raw as Record<string, unknown> | null
  if (
    (typeof item?.id !== 'string' && typeof item?.id !== 'number') ||
    typeof item.name !== 'string' ||
    typeof item.open !== 'boolean'
  ) {
    throw new Error('Response is not a student of a lesson')
  }
  return { id: String(item.id), name: item.name, open: item.open }
}

function lessonForAllPath(courseId: string, lessonId: string) {
  return `teacher/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}`
}

// The course's students in name order.
export async function listLessonStudents(
  courseId: string,
  lessonId: string,
  signal?: AbortSignal,
): Promise<LessonStudent[]> {
  const response = await apiRequest(
    `${lessonForAllPath(courseId, lessonId)}/students`,
    { signal },
  )
  const body = (await response.json()) as unknown
  if (!Array.isArray(body)) {
    throw new Error('Response is not a list')
  }
  return body.map(toLessonStudent)
}

// One lesson for every student of the course at once. Both answer 204 with no body.
export async function openLessonForAll(
  courseId: string,
  lessonId: string,
): Promise<void> {
  await apiRequest(`${lessonForAllPath(courseId, lessonId)}/access`, {
    method: 'PUT',
  })
}

export async function closeLessonForAll(
  courseId: string,
  lessonId: string,
): Promise<void> {
  await apiRequest(`${lessonForAllPath(courseId, lessonId)}/access`, {
    method: 'DELETE',
  })
}
