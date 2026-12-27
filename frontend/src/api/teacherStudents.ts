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
  // `false`: the student has set no password yet. Only the list and the one-student answers
  // carry it; missing when the answer had no boolean.
  hasPassword?: boolean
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
    hasPassword:
      typeof item.hasPassword === 'boolean' ? item.hasPassword : undefined,
  }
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

// The teacher's own students, in the backend's order.
export async function listStudents(signal?: AbortSignal): Promise<Student[]> {
  return fetchAllPages('teacher/students', toStudent, signal)
}

// One page of the list: `page` is 0-based, `q` (a name or an email) is left out when empty.
// A body that is not `{items, total}` throws, so it is never read as an empty list.
export async function listStudentsPage({
  page,
  size,
  q,
  signal,
}: {
  page: number
  size: number
  q?: string
  signal?: AbortSignal
}): Promise<{ items: Student[]; total: number }> {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  if (q) {
    params.set('q', q)
  }
  const response = await apiRequest(`teacher/students?${params.toString()}`, {
    signal,
  })
  const body = (await readJson(response)) as {
    items?: unknown
    total?: unknown
  } | null
  if (!Array.isArray(body?.items) || typeof body.total !== 'number') {
    throw new Error('Response is not a page')
  }
  return { items: body.items.map(toStudent), total: body.total }
}

// A usable value is a non-empty string; a number, `null` or an object counts as absent.
function usableString(body: unknown, key: string): string | undefined {
  const value =
    typeof body === 'object' && body !== null
      ? (body as Record<string, unknown>)[key]
      : undefined
  return typeof value === 'string' && value !== '' ? value : undefined
}

// What a link request answers: a link to show, or (smtp mail mode) the address the backend
// mailed it to. A usable link wins over `mailedTo`; with neither the answer is an error.
export type LinkAnswer = { link: string } | { mailedTo: string }

function readLink(body: unknown, linkKey: string): LinkAnswer {
  const link = usableString(body, linkKey)
  if (link !== undefined) {
    return { link }
  }
  const mailedTo = usableString(body, 'mailedTo')
  if (mailedTo === undefined) {
    throw new Error(`Response has no ${linkKey}`)
  }
  return { mailedTo }
}

// Returns the student's id and the set-password link or the address it was mailed to.
export async function addStudent(
  student: NewStudent,
): Promise<{ id: string; link?: string; mailedTo?: string }> {
  const response = await apiRequest('teacher/students', {
    method: 'POST',
    body: student,
  })
  const body = await readJson(response)
  const id = requireString(body, 'id')
  const answer = readLink(body, 'setPasswordLink')
  return 'link' in answer
    ? { id, link: answer.link }
    : { id, mailedTo: answer.mailedTo }
}

// The link, or the address the backend mailed it to.
export async function issueResetLink(id: string): Promise<LinkAnswer> {
  const response = await apiRequest(
    `teacher/students/${encodeURIComponent(id)}/reset-link`,
    { method: 'POST' },
  )
  return readLink(await readJson(response), 'link')
}

// Corrects the address of a student who has no password and mails a new link there: the link,
// or the address it was mailed to; with neither the answer is an error.
export async function correctStudentEmail(
  id: string,
  email: string,
): Promise<LinkAnswer> {
  const response = await apiRequest(
    `teacher/students/${encodeURIComponent(id)}/email`,
    { method: 'POST', body: { email } },
  )
  return readLink(await readJson(response), 'setPasswordLink')
}

// Takes the student off the teacher's list; 404 means they are not in it.
export async function removeStudent(id: string): Promise<void> {
  await apiRequest(`teacher/students/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

export type NewStudents = {
  timeZone: string
  nativeLanguage: string
  students: { name: string; email: string }[]
}

// What the backend did with one sent line. `mode`: how a created student gets the link
// (`response`: a row action shows it, `mail`: it was mailed), absent when the answer says
// neither. The link itself is dropped here: a bulk add shows none. `fields`: the fields a
// failed line names.
export type BulkResult =
  | { status: 'created'; id: string; mode?: 'mail' | 'response' }
  | { status: 'failed'; code?: string; fields: string[] }

function toBulkResult(raw: unknown): BulkResult {
  const item = raw as Record<string, unknown> | null
  if (item?.status === 'failed') {
    const errors = Array.isArray(item.errors) ? item.errors : []
    return {
      status: 'failed',
      code: usableString(item, 'code'),
      fields: errors.flatMap((error) => usableString(error, 'field') ?? []),
    }
  }
  const id = toId(item?.id)
  if (item?.status !== 'created' || id === undefined) {
    throw new Error('Response is not a bulk result')
  }
  const mode =
    usableString(item, 'setPasswordLink') !== undefined
      ? 'response'
      : usableString(item, 'mailedTo') !== undefined
        ? 'mail'
        : undefined
  return { status: 'created', id, mode }
}

// Adds the students with one time zone and native language. The answers are in the order of
// the lines sent; an answer that does not have exactly one per line is an error.
export async function addStudentsBulk(
  request: NewStudents,
): Promise<BulkResult[]> {
  const response = await apiRequest('teacher/students/bulk', {
    method: 'POST',
    body: request,
  })
  const body = (await readJson(response)) as { results?: unknown } | null
  const sent = request.students.length
  if (!Array.isArray(body?.results) || body.results.length !== sent) {
    throw new Error('Response has no result for every line')
  }
  const results = new Array<BulkResult | undefined>(sent)
  for (const raw of body.results as unknown[]) {
    const index = (raw as { index?: unknown } | null)?.index
    if (
      typeof index !== 'number' ||
      !Number.isInteger(index) ||
      index < 0 ||
      index >= sent ||
      results[index] !== undefined
    ) {
      throw new Error('Response has a bad line index')
    }
    results[index] = toBulkResult(raw)
  }
  return results as BulkResult[]
}
