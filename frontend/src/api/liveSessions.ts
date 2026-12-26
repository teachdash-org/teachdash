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
