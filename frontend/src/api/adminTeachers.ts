import { apiRequest } from './client'
import { fetchAllPages } from './pages'
import { toId } from './toId'

export type TeacherStatus = 'ACTIVE' | 'WAITING' | 'DEACTIVATED'

export type Teacher = {
  id: string
  name: string
  email: string
  timeZone: string
  active: boolean
  hasPassword: boolean
}

export type NewTeacher = {
  name: string
  email: string
  timeZone: string
  nativeLanguage: string
}

async function readJson(response: Response): Promise<unknown> {
  return (await response.json()) as unknown
}

function stringField(body: unknown, key: string): string | undefined {
  if (typeof body === 'object' && body !== null && key in body) {
    const value = (body as Record<string, unknown>)[key]
    return typeof value === 'string' ? value : undefined
  }
  return undefined
}

// A 2xx answer to a link request whose link cannot be shown: the link exists all the same.
// The link is a secret, so this error carries nothing of the body, and no `cause` (a
// `SyntaxError` can quote the body).
export class LinkNotShownError extends Error {}

// What a link request answers: a link to show, or (mail mode) the address the link was sent to.
// A usable link wins over `mailedTo`; a usable `mailedTo` is a non-empty string.
export type LinkAnswer = { link: string } | { mailedTo: string }

async function readLink(response: Response, key: string): Promise<LinkAnswer> {
  const body = await readJson(response).catch(() => undefined)
  const link = stringField(body, key)
  if (link) {
    return { link }
  }
  const mailedTo = stringField(body, 'mailedTo')
  if (mailedTo) {
    return { mailedTo }
  }
  throw new LinkNotShownError()
}

function toTeacher(raw: unknown): Teacher {
  const item = raw as Record<string, unknown> | null
  const id = toId(item?.id)
  if (
    id === undefined ||
    typeof item?.name !== 'string' ||
    typeof item.email !== 'string' ||
    typeof item.timeZone !== 'string' ||
    typeof item.active !== 'boolean' ||
    typeof item.hasPassword !== 'boolean'
  ) {
    throw new Error('Response is not a teacher')
  }
  return {
    id,
    name: item.name,
    email: item.email,
    timeZone: item.timeZone,
    active: item.active,
    hasPassword: item.hasPassword,
  }
}

export function teacherStatus(teacher: Teacher): TeacherStatus {
  if (!teacher.active) {
    return 'DEACTIVATED'
  }
  return teacher.hasPassword ? 'ACTIVE' : 'WAITING'
}

// One student, for the admin's teacher page and the lookup by email. The teacher page does
// not use `active`.
export type TeacherStudent = {
  id: string
  name: string
  email: string
  timeZone: string
  active: boolean
  // Missing when the backend has none stored.
  nativeLanguage?: string
}

function toTeacherStudent(raw: unknown): TeacherStudent {
  const item = raw as Record<string, unknown> | null
  const id = toId(item?.id)
  if (
    id === undefined ||
    typeof item?.name !== 'string' ||
    typeof item.email !== 'string' ||
    typeof item.timeZone !== 'string'
  ) {
    throw new Error('Response is not a teacher student')
  }
  const language = item.nativeLanguage
  return {
    id,
    name: item.name,
    email: item.email,
    timeZone: item.timeZone,
    active: item.active === true,
    nativeLanguage:
      typeof language === 'string' && language !== '' ? language : undefined,
  }
}

export async function listTeachers(signal?: AbortSignal): Promise<Teacher[]> {
  return fetchAllPages('admin/teachers', toTeacher, signal)
}

// One page of the list: `page` is 0-based, `q` (a name or an email) is left out when empty.
// A body that is not `{items, total}` throws, so it is never read as an empty list.
export async function listTeachersPage({
  page,
  size,
  q,
  signal,
}: {
  page: number
  size: number
  q?: string
  signal?: AbortSignal
}): Promise<{ items: Teacher[]; total: number }> {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  if (q) {
    params.set('q', q)
  }
  const response = await apiRequest(`admin/teachers?${params.toString()}`, {
    signal,
  })
  const body = (await readJson(response)) as {
    items?: unknown
    total?: unknown
  } | null
  if (!Array.isArray(body?.items) || typeof body.total !== 'number') {
    throw new Error('Response is not a page')
  }
  return { items: body.items.map(toTeacher), total: body.total }
}

// Returns the new teacher's id, and the set-password link or (mail mode) the address it was
// sent to, each only if usable. A link wins over `mailedTo`. A 2xx answer means the teacher
// exists, so an unreadable or incomplete body does not reject.
export async function createTeacher(
  teacher: NewTeacher,
): Promise<{ id?: string; link?: string; mailedTo?: string }> {
  const response = await apiRequest('admin/teachers', {
    method: 'POST',
    body: teacher,
  })
  const body = await readJson(response).catch(() => undefined)
  const id = toId((body as Record<string, unknown> | null | undefined)?.id)
  const link = stringField(body, 'setPasswordLink')
  const mailedTo = stringField(body, 'mailedTo')
  return {
    ...(id && { id }),
    ...(link ? { link } : mailedTo ? { mailedTo } : {}),
  }
}

export async function deactivateTeacher(id: string): Promise<void> {
  await apiRequest(`admin/teachers/${encodeURIComponent(id)}/deactivate`, {
    method: 'POST',
  })
}

// Returns a link or a mail answer only when the backend answers 200; 204 has no body.
export async function reactivateTeacher(
  id: string,
): Promise<LinkAnswer | null> {
  const response = await apiRequest(
    `admin/teachers/${encodeURIComponent(id)}/reactivate`,
    { method: 'POST' },
  )
  if (response.status === 204) {
    return null
  }
  return readLink(response, 'setPasswordLink')
}

export async function issueResetLink(id: string): Promise<LinkAnswer> {
  const response = await apiRequest(
    `admin/users/${encodeURIComponent(id)}/reset-link`,
    { method: 'POST' },
  )
  return readLink(response, 'link')
}

// Corrects the address of a teacher who has no password and mails a new link there. Answers a
// link to show or the address the link went to, as the other link requests do; neither throws.
export async function correctTeacherEmail(
  id: string,
  email: string,
): Promise<LinkAnswer> {
  const response = await apiRequest(
    `admin/teachers/${encodeURIComponent(id)}/email`,
    { method: 'POST', body: { email } },
  )
  return readLink(response, 'setPasswordLink')
}

// The teacher's students in the backend's order: a plain list, not paged. A body that is not a
// list throws, so it is never read as "no students". A 404 is an ApiError.
export async function listTeacherStudents(
  id: string,
  signal?: AbortSignal,
): Promise<TeacherStudent[]> {
  const response = await apiRequest(
    `admin/teachers/${encodeURIComponent(id)}/students`,
    { signal },
  )
  const body = await readJson(response)
  if (!Array.isArray(body)) {
    throw new Error('Response is not a list')
  }
  return body.map(toTeacherStudent)
}

// The student's teacher: a list of at most one. A body that is not a list throws, so it is
// never read as "no teacher". A 404 is an ApiError.
export async function listStudentTeachers(
  id: string,
): Promise<TeacherStudent[]> {
  const response = await apiRequest(
    `admin/students/${encodeURIComponent(id)}/teachers`,
  )
  const body = await readJson(response)
  if (!Array.isArray(body)) {
    throw new Error('Response is not a list')
  }
  return body.map(toTeacherStudent)
}

// The student with this address. A 404 is an ApiError. `active` must be a boolean here: a
// missing one must not read as a deactivated student.
export async function lookupStudent(email: string): Promise<TeacherStudent> {
  const response = await apiRequest('admin/students/lookup', {
    method: 'POST',
    body: { email },
  })
  const body = (await readJson(response)) as { active?: unknown } | null
  if (typeof body?.active !== 'boolean') {
    throw new Error('Response is not a student')
  }
  return toTeacherStudent(body)
}
