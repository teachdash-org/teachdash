import { apiRequest } from './client'
import { fetchAllPages } from './pages'
import { toId } from './toId'

export type Student = {
  id: string
  name: string
  email: string
  timeZone: string
  // Missing when the backend has none stored.
  nativeLanguage?: string
}

export type NewStudent = {
  name: string
  email: string
  timeZone: string
  nativeLanguage: string
}

async function readJson(response: Response): Promise<unknown> {
  return (await response.json()) as unknown
}

function requireString(body: unknown, key: string): string {
  const value =
    typeof body === 'object' && body !== null
      ? (body as Record<string, unknown>)[key]
      : undefined
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new Error(`Response has no ${key}`)
  }
  return String(value)
}

function toStudent(raw: unknown): Student {
  const item = raw as Record<string, unknown> | null
  const id = toId(item?.id)
  if (
    id === undefined ||
    typeof item?.name !== 'string' ||
    typeof item.email !== 'string' ||
    typeof item.timeZone !== 'string'
  ) {
    throw new Error('Response is not a student')
  }
  const language = item.nativeLanguage
  return {
    id,
    name: item.name,
    email: item.email,
    timeZone: item.timeZone,
    nativeLanguage:
      typeof language === 'string' && language !== '' ? language : undefined,
  }
}

// The teacher's own students, in the backend's order.
export async function listStudents(signal?: AbortSignal): Promise<Student[]> {
  return fetchAllPages('teacher/students', toStudent, signal)
}

// One own student; 404 means the id is not in the teacher's list.
export async function getStudent(
  id: string,
): Promise<Student & { active: boolean }> {
  const response = await apiRequest(
    `teacher/students/${encodeURIComponent(id)}`,
  )
  const body = await readJson(response)
  const student = toStudent(body)
  const { active } = body as Record<string, unknown>
  if (typeof active !== 'boolean') {
    throw new Error('Response is not a student')
  }
  return { ...student, active }
}

function optionalString(body: unknown, key: string): string | undefined {
  const value =
    typeof body === 'object' && body !== null
      ? (body as Record<string, unknown>)[key]
      : undefined
  return typeof value === 'string' ? value : undefined
}

// The link is in the body in `response` mail mode; in `smtp` mode the backend
// mails it and answers `mailedTo` instead. Neither is a real error.
function readLink(body: unknown, linkKey: string): string | undefined {
  const link = optionalString(body, linkKey)
  if (link !== undefined) {
    return link
  }
  if (optionalString(body, 'mailedTo') === undefined) {
    throw new Error(`Response has no ${linkKey}`)
  }
  return undefined
}

// Returns the student's id and the set-password link, if the backend sent one.
export async function addStudent(
  student: NewStudent,
): Promise<{ id: string; link?: string }> {
  const response = await apiRequest('teacher/students', {
    method: 'POST',
    body: student,
  })
  const body = await readJson(response)
  return {
    id: requireString(body, 'id'),
    link: readLink(body, 'setPasswordLink'),
  }
}

// The link, or undefined when the backend mailed it.
export async function issueResetLink(id: string): Promise<string | undefined> {
  const response = await apiRequest(
    `teacher/students/${encodeURIComponent(id)}/reset-link`,
    { method: 'POST' },
  )
  return readLink(await readJson(response), 'link')
}

// Takes the student off the teacher's list; 404 means they are not in it.
export async function removeStudent(id: string): Promise<void> {
  await apiRequest(`teacher/students/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}
