import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { endLiveSession, getLiveSession } from './liveSessions'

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

test('getLiveSession reads the session by its encoded id and passes the signal', async () => {
  answer(SESSION)
  const { signal } = new AbortController()

  expect(await getLiveSession('s 1', signal)).toEqual(SESSION)

  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  expect(url).toBe('/api/teacher/live-sessions/s%201')
  expect(init.method).toBe('GET')
  expect(init.signal).toBe(signal)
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
