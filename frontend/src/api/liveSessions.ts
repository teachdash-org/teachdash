import { apiRequest } from './client'
import { toId } from './toId'

// The teacher's live session (web-live-lesson R1, R2, R3, R15).

export type LiveParticipant = { studentId: string; name: string }

export type LiveSession = {
  id: string
  courseId: string
  lessonId: string
  startedAt: string
  // Set once the session has ended.
  endedAt: string | null
  participants: LiveParticipant[]
}

// Who is in the running session and connected, with names (web-live-lesson R18).
export type LivePresence = {
  participants: { studentId: string; name: string; connected: boolean }[]
  teacherConnected: boolean
}

// The running live session as its student reads it (web-live-lesson R5): nothing about
// other participants.
export type StudentLiveSession = {
  id: string
  courseId: string
  lessonId: string
  lessonTitle: string
  teacherName: string
  startedAt: string
}

const session = (id: string) =>
  `teacher/live-sessions/${encodeURIComponent(id)}`

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// A time the page can format.
function isTime(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
}

function readParticipant(raw: unknown): LiveParticipant {
  const studentId = isRecord(raw) ? toId(raw.studentId) : undefined
  if (
    !isRecord(raw) ||
    studentId === undefined ||
    typeof raw.name !== 'string'
  ) {
    throw new Error('Response is not a participant')
  }
  return { studentId, name: raw.name }
}

// A body of another shape throws, so it is never read as a running or an ended session.
async function readSession(response: Response): Promise<LiveSession> {
  const body = (await response.json()) as unknown
  const raw = isRecord(body) ? body : {}
  const { startedAt, endedAt, participants } = raw
  const id = toId(raw.id)
  const courseId = toId(raw.courseId)
  const lessonId = toId(raw.lessonId)
  if (
    id === undefined ||
    courseId === undefined ||
    lessonId === undefined ||
    !isTime(startedAt) ||
    (endedAt !== null && !isTime(endedAt)) ||
    !Array.isArray(participants)
  ) {
    throw new Error('Response is not a live session')
  }
  return {
    id,
    courseId,
    lessonId,
    startedAt,
    endedAt,
    participants: participants.map(readParticipant),
  }
}

export async function getLiveSession(
  sessionId: string,
  signal?: AbortSignal,
): Promise<LiveSession> {
  return readSession(await apiRequest(session(sessionId), { signal }))
}

// 201 with the new session.
export async function startLiveSession(
  courseId: string,
  lessonId: string,
  studentIds: string[],
): Promise<LiveSession> {
  return readSession(
    await apiRequest('teacher/live-sessions', {
      method: 'POST',
      body: { courseId, lessonId, studentIds },
    }),
  )
}

// Adds students to the running session and gives it with all participants (web-live-lesson
// R17).
export async function addLiveParticipants(
  sessionId: string,
  studentIds: string[],
): Promise<LiveSession> {
  return readSession(
    await apiRequest(`${session(sessionId)}/participants`, {
      method: 'POST',
      body: { studentIds },
    }),
  )
}

export async function getLivePresence(
  sessionId: string,
  signal?: AbortSignal,
): Promise<LivePresence> {
  const response = await apiRequest(`${session(sessionId)}/presence`, {
    signal,
  })
  const body = (await response.json()) as unknown
  const raw = isRecord(body) ? body : {}
  const { participants, teacherConnected } = raw
  if (!Array.isArray(participants) || typeof teacherConnected !== 'boolean') {
    throw new Error('Response is not a live presence')
  }
  return {
    participants: participants.map((entry: unknown) => {
      const connected = isRecord(entry) ? entry.connected : undefined
      if (typeof connected !== 'boolean') {
        throw new Error('Response is not a participant')
      }
      return { ...readParticipant(entry), connected }
    }),
    teacherConnected,
  }
}

// The teacher's running session; 204 with no body when there is none.
export async function getCurrentLiveSession(
  signal?: AbortSignal,
): Promise<LiveSession | null> {
  const response = await apiRequest('teacher/live-sessions/current', { signal })
  return response.status === 204 ? null : readSession(response)
}

// Answers 204 with no body, also for a session that has already ended.
export async function endLiveSession(sessionId: string): Promise<void> {
  await apiRequest(`${session(sessionId)}/end`, { method: 'POST' })
}

// The student's running session; 204 with no body when there is none. Built field by field,
// so whatever else the body carries never reaches the page.
export async function getStudentLiveSession(
  signal?: AbortSignal,
): Promise<StudentLiveSession | null> {
  const response = await apiRequest('student/live-session', { signal })
  if (response.status === 204) return null
  const body = (await response.json()) as unknown
  const raw = isRecord(body) ? body : {}
  const { lessonTitle, teacherName, startedAt } = raw
  const id = toId(raw.id)
  const courseId = toId(raw.courseId)
  const lessonId = toId(raw.lessonId)
  if (
    id === undefined ||
    courseId === undefined ||
    lessonId === undefined ||
    typeof lessonTitle !== 'string' ||
    typeof teacherName !== 'string' ||
    !isTime(startedAt)
  ) {
    throw new Error('Response is not a live session')
  }
  return { id, courseId, lessonId, lessonTitle, teacherName, startedAt }
}

// The part and item the session is at (web-live-lesson R10).
export type LiveState = { partId: string | null; itemId: string | null }

// 204 with no body. Both keys are always sent.
export async function putLiveState(
  sessionId: string,
  { partId, itemId }: LiveState,
  signal?: AbortSignal,
): Promise<void> {
  await apiRequest(`${session(sessionId)}/state`, {
    method: 'PUT',
    body: { partId, itemId },
    signal,
  })
}

export async function getLiveState(
  sessionId: string,
  signal?: AbortSignal,
): Promise<LiveState> {
  const response = await apiRequest(`${session(sessionId)}/state`, { signal })
  const body = (await response.json()) as unknown
  const raw = isRecord(body) ? body : {}
  const partId = raw.partId === null ? null : toId(raw.partId)
  const itemId = raw.itemId === null ? null : toId(raw.itemId)
  if (partId === undefined || itemId === undefined) {
    throw new Error('Response is not a live state')
  }
  return { partId, itemId }
}
