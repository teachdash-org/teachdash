import { apiRequest } from './client'
import { fetchAllPages } from './pages'
import { toId } from './toId'

export type Course = {
  id: string
  title: string
  instructionLanguage: string
  targetLanguage: string | null
}

export type NewCourse = {
  title: string
  instructionLanguage: string
  targetLanguage: string | null
}

function toCourse(raw: unknown): Course {
  const item = raw as Record<string, unknown> | null
  const id = toId(item?.id)
  if (
    id === undefined ||
    typeof item?.title !== 'string' ||
    typeof item.instructionLanguage !== 'string'
  ) {
    throw new Error('Response is not a course')
  }
  return {
    id,
    title: item.title,
    instructionLanguage: item.instructionLanguage,
    targetLanguage:
      typeof item.targetLanguage === 'string' ? item.targetLanguage : null,
  }
}

// The backend returns the newest course first.
export async function listCourses(signal?: AbortSignal): Promise<Course[]> {
  return fetchAllPages('teacher/courses', toCourse, signal)
}

export async function createCourse(course: NewCourse): Promise<Course> {
  const response = await apiRequest('teacher/courses', {
    method: 'POST',
    body: course,
  })
  return toCourse(await response.json())
}

export async function renameCourse(id: string, title: string): Promise<Course> {
  const response = await apiRequest(
    `teacher/courses/${encodeURIComponent(id)}`,
    { method: 'PATCH', body: { title } },
  )
  return toCourse(await response.json())
}

export async function deleteCourse(id: string): Promise<void> {
  await apiRequest(`teacher/courses/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

export async function getCourse(
  id: string,
  signal?: AbortSignal,
): Promise<Course> {
  const response = await apiRequest(
    `teacher/courses/${encodeURIComponent(id)}`,
    { signal },
  )
  return toCourse(await response.json())
}
