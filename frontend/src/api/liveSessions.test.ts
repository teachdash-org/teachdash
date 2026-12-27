import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  addLiveParticipants,
  endLiveSession,
  getCurrentLiveSession,
  getLivePresence,
  getLiveSession,
  getLiveState,
  getStudentLiveSession,
  putLiveState,
  startLiveSession,
} from './liveSessions'

// The real read, not the default of `test-setup.ts`.
vi.unmock('./liveSessions')

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

const PARTICIPANT = { studentId: 'u1', name: 'Анна Петрова' }
const SESSION = {
  id: 's1',
  courseId: 'c1',
  lessonId: 'l1',
  startedAt: '2026-03-02T09:00:00Z',
  endedAt: null,
  participants: [PARTICIPANT],
}

function answer(body: unknown) {
  fetchMock.mockResolvedValueOnce(Response.json(body))
}

// Answers the next request after its caller cancels it in flight, and keeps what the signal
// given to `fetch` says then.
function cancelInFlight(response: Response) {
  const controller = new AbortController()
  const reason = new Error('route changed')
  const seen: { aborted?: boolean; reason?: unknown } = {}
  fetchMock.mockImplementationOnce(async (_url: string, init: RequestInit) => {
    controller.abort(reason)
    seen.aborted = init.signal?.aborted
    seen.reason = init.signal?.reason
    return response
  })
  return {
    signal: controller.signal,
    expectForwarded() {
      expect(seen.aborted).toBe(true)
      expect(seen.reason).toBe(reason)
    },
  }
}

test('getLiveSession reads the session by its encoded id and passes the signal', async () => {
  const caller = cancelInFlight(Response.json(SESSION))
  const { signal } = caller

  expect(await getLiveSession('s 1', signal)).toEqual(SESSION)

  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  expect(url).toBe('/api/teacher/live-sessions/s%201')
  expect(init.method).toBe('GET')
  caller.expectForwarded()
})

test('getLiveSession keeps the end time of an ended session', async () => {
  answer({ ...SESSION, endedAt: '2026-03-02T10:00:00Z' })

  expect((await getLiveSession('s1')).endedAt).toBe('2026-03-02T10:00:00Z')
})

test.each<[string, unknown]>([
  ['a body that is null', null],
  ['a body that is a list', [SESSION]],
  ['no id', { ...SESSION, id: undefined }],
  ['no course id', { ...SESSION, courseId: '' }],
  ['no lesson id', { ...SESSION, lessonId: undefined }],
  ['no start time', { ...SESSION, startedAt: undefined }],
  ['a start time that is no time', { ...SESSION, startedAt: 'soon' }],
  ['no end time field', { ...SESSION, endedAt: undefined }],
  ['an end time that is no time', { ...SESSION, endedAt: true }],
  ['no participants', { ...SESSION, participants: undefined }],
])('getLiveSession rejects %s', async (_name, body) => {
  answer(body)

  await expect(getLiveSession('s1')).rejects.toThrow(
    new Error('Response is not a live session'),
  )
})

test.each<[string, unknown]>([
  ['that is null', null],
  ['with no student id', { ...PARTICIPANT, studentId: undefined }],
  ['with no name', { ...PARTICIPANT, name: undefined }],
])('getLiveSession rejects a participant %s', async (_name, entry) => {
  answer({ ...SESSION, participants: [PARTICIPANT, entry] })

  await expect(getLiveSession('s1')).rejects.toThrow(
    new Error('Response is not a participant'),
  )
})

test('endLiveSession posts to the end path and takes a 204 with no body', async () => {
  const response = new Response(null, { status: 204 })
  const json = vi.spyOn(response, 'json')
  fetchMock.mockResolvedValueOnce(response)

  await expect(endLiveSession('s 1')).resolves.toBeUndefined()

  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  expect(url).toBe('/api/teacher/live-sessions/s%201/end')
  expect(init.method).toBe('POST')
  expect(json).not.toHaveBeenCalled()
})

test('startLiveSession posts the course, the lesson and the students and gives the session', async () => {
  fetchMock.mockResolvedValueOnce(Response.json(SESSION, { status: 201 }))

  expect(await startLiveSession('c1', 'l1', ['u1', 'u2'])).toEqual(SESSION)

  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  expect(url).toBe('/api/teacher/live-sessions')
  expect(init.method).toBe('POST')
  expect(JSON.parse(init.body as string)).toEqual({
    courseId: 'c1',
    lessonId: 'l1',
    studentIds: ['u1', 'u2'],
  })
})

test('startLiveSession rejects a body of another shape', async () => {
  answer({ ...SESSION, id: undefined })

  await expect(startLiveSession('c1', 'l1', ['u1'])).rejects.toThrow(
    new Error('Response is not a live session'),
  )
})

test('getCurrentLiveSession reads the running session and passes the signal', async () => {
  const caller = cancelInFlight(Response.json(SESSION))
  const { signal } = caller

  expect(await getCurrentLiveSession(signal)).toEqual(SESSION)

  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  expect(url).toBe('/api/teacher/live-sessions/current')
  expect(init.method).toBe('GET')
  caller.expectForwarded()
})

test('getCurrentLiveSession gives null for a 204 without reading a body', async () => {
  const response = new Response(null, { status: 204 })
  const json = vi.spyOn(response, 'json')
  fetchMock.mockResolvedValueOnce(response)

  await expect(getCurrentLiveSession()).resolves.toBeNull()

  expect(json).not.toHaveBeenCalled()
})

test('getCurrentLiveSession rejects a body of another shape', async () => {
  answer({ ...SESSION, participants: undefined })

  await expect(getCurrentLiveSession()).rejects.toThrow(
    new Error('Response is not a live session'),
  )
})

const STUDENT_SESSION = {
  id: 's1',
  courseId: 'c1',
  lessonId: 'l1',
  lessonTitle: 'Прошедшее время',
  teacherName: 'Анна Петрова',
  startedAt: '2026-03-02T09:00:00Z',
}

test('[web-live-lesson/R5-S4] getStudentLiveSession reads the student path and passes the signal', async () => {
  const caller = cancelInFlight(Response.json(STUDENT_SESSION))
  const { signal } = caller

  expect(await getStudentLiveSession(signal)).toStrictEqual(STUDENT_SESSION)

  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  expect(url).toBe('/api/student/live-session')
  expect(init.method).toBe('GET')
  caller.expectForwarded()
})

test('[web-live-lesson/R5-S4] getStudentLiveSession keeps nothing about other participants', async () => {
  answer({
    ...STUDENT_SESSION,
    participants: [{ studentId: 'u2', name: 'Борис Ёлкин' }],
  })

  const session = await getStudentLiveSession()

  expect(session).not.toHaveProperty('participants')
  expect(session).toStrictEqual(STUDENT_SESSION)
})

test('[web-live-lesson/R5-S4] getStudentLiveSession gives null for a 204 without reading a body', async () => {
  const response = new Response(null, { status: 204 })
  const json = vi.spyOn(response, 'json')
  fetchMock.mockResolvedValueOnce(response)

  await expect(getStudentLiveSession()).resolves.toBeNull()

  expect(json).not.toHaveBeenCalled()
})

test.each<[string, unknown]>([
  ['a body that is null', null],
  ['a body that is a list', [STUDENT_SESSION]],
  ['no id', { ...STUDENT_SESSION, id: undefined }],
  ['no course id', { ...STUDENT_SESSION, courseId: '' }],
  ['no lesson id', { ...STUDENT_SESSION, lessonId: undefined }],
  ['no lesson title', { ...STUDENT_SESSION, lessonTitle: undefined }],
  ['no teacher name', { ...STUDENT_SESSION, teacherName: null }],
  ['a start time that is no time', { ...STUDENT_SESSION, startedAt: 'soon' }],
])(
  '[web-live-lesson/R5-S4] getStudentLiveSession rejects %s',
  async (_name, body) => {
    answer(body)

    await expect(getStudentLiveSession()).rejects.toThrow(
      new Error('Response is not a live session'),
    )
  },
)

test('[web-live-lesson/R10-S2] putLiveState sends both keys and takes the 204', async () => {
  const caller = cancelInFlight(new Response(null, { status: 204 }))
  const { signal } = caller

  await putLiveState('s 1', { partId: 'p1', itemId: null }, signal)

  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  expect(url).toBe('/api/teacher/live-sessions/s%201/state')
  expect(init.method).toBe('PUT')
  expect(init.body).toBe('{"partId":"p1","itemId":null}')
  caller.expectForwarded()
})

test('[web-live-lesson/R10-S22] getLiveState reads both ids and passes the signal', async () => {
  const caller = cancelInFlight(
    Response.json({
      partId: 'p1',
      itemId: null,
      updatedAt: '2026-03-02T09:00:00Z',
    }),
  )
  const { signal } = caller

  expect(await getLiveState('s1', signal)).toEqual({
    partId: 'p1',
    itemId: null,
  })

  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  expect(url).toBe('/api/teacher/live-sessions/s1/state')
  expect(init.method).toBe('GET')
  caller.expectForwarded()
})

test.each<[string, unknown]>([
  ['a body that is null', null],
  ['no partId', { itemId: null }],
  ['no itemId', { partId: 'p1' }],
  ['an id that is no id', { partId: {}, itemId: null }],
])('[web-live-lesson/R10-S8] getLiveState rejects %s', async (_, body) => {
  answer(body)

  await expect(getLiveState('s1')).rejects.toThrow()
})

test('addLiveParticipants posts the students and gives the session with everybody', async () => {
  answer(SESSION)

  expect(await addLiveParticipants('s 1', ['u1', 'u2'])).toEqual(SESSION)

  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  expect(url).toBe('/api/teacher/live-sessions/s%201/participants')
  expect(init.method).toBe('POST')
  expect(JSON.parse(init.body as string)).toEqual({
    studentIds: ['u1', 'u2'],
  })
})

test('addLiveParticipants rejects a body of another shape', async () => {
  answer({ ...SESSION, participants: undefined })

  await expect(addLiveParticipants('s1', ['u1'])).rejects.toThrow(
    new Error('Response is not a live session'),
  )
})

const PRESENT = { ...PARTICIPANT, connected: true }
const PRESENCE = { participants: [PRESENT], teacherConnected: false }

test('getLivePresence reads names and marks and passes the signal', async () => {
  const caller = cancelInFlight(Response.json(PRESENCE))
  const { signal } = caller

  expect(await getLivePresence('s 1', signal)).toEqual(PRESENCE)

  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  expect(url).toBe('/api/teacher/live-sessions/s%201/presence')
  expect(init.method).toBe('GET')
  caller.expectForwarded()
})

test.each<[string, unknown, string]>([
  ['a body that is null', null, 'a live presence'],
  [
    'no participants',
    { ...PRESENCE, participants: undefined },
    'a live presence',
  ],
  [
    'no teacher mark',
    { ...PRESENCE, teacherConnected: undefined },
    'a live presence',
  ],
  [
    'a participant with no mark',
    { ...PRESENCE, participants: [PARTICIPANT] },
    'a participant',
  ],
  [
    'a participant with no name',
    { ...PRESENCE, participants: [{ studentId: 'u1', connected: true }] },
    'a participant',
  ],
])('getLivePresence rejects %s', async (_name, body, what) => {
  answer(body)

  await expect(getLivePresence('s1')).rejects.toThrow(
    new Error(`Response is not ${what}`),
  )
})
