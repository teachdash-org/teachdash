import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  courseDeleteImpact,
  itemDeleteImpact,
  lessonDeleteImpact,
  partDeleteImpact,
} from './deleteImpact'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

function answer(body: unknown, status = 200) {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

function lastCall() {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit]
  return { url, method: init.method ?? 'GET' }
}

// Answers the next request after its caller cancels it in flight, and keeps what the signal
// given to `fetch` says then.
function cancelInFlight(body: unknown) {
  const controller = new AbortController()
  const reason = new Error('route changed')
  const seen: { aborted?: boolean; reason?: unknown } = {}
  fetchMock.mockImplementationOnce(async (_url: string, init: RequestInit) => {
    controller.abort(reason)
    seen.aborted = init.signal?.aborted
    seen.reason = init.signal?.reason
    return Response.json(body)
  })
  return {
    signal: controller.signal,
    expectForwarded() {
      expect(seen.aborted).toBe(true)
      expect(seen.reason).toBe(reason)
    },
  }
}

test('the lesson, part and item counts are read from their delete-impact paths with the signal', async () => {
  const lesson = cancelInFlight({ affectedStudents: 3 })

  expect(await lessonDeleteImpact('c 1', 'l1', lesson.signal)).toBe(3)
  expect(lastCall()).toEqual({
    url: '/api/teacher/courses/c%201/lessons/l1/delete-impact',
    method: 'GET',
  })
  lesson.expectForwarded()

  const part = cancelInFlight({ affectedStudents: 0 })
  expect(await partDeleteImpact('c1', 'l1', 'p/1', part.signal)).toBe(0)
  expect(lastCall()).toEqual({
    url: '/api/teacher/courses/c1/lessons/l1/parts/p%2F1/delete-impact',
    method: 'GET',
  })
  part.expectForwarded()

  const item = cancelInFlight({ affectedStudents: 21 })
  expect(await itemDeleteImpact('c1', 'l1', 'p1', 'i1', item.signal)).toBe(21)
  expect(lastCall()).toEqual({
    url: '/api/teacher/courses/c1/lessons/l1/parts/p1/items/i1/delete-impact',
    method: 'GET',
  })
  item.expectForwarded()
})

test.each([
  ['no count', {}],
  ['a negative count', { affectedStudents: -1 }],
  ['a count as a string', { affectedStudents: '3' }],
  ['a fractional count', { affectedStudents: 1.5 }],
  ['no object', null],
])(
  '[web-content-structure/R13-S6] a 200 body with %s is a failed read',
  async (_name, body) => {
    const signal = new AbortController().signal
    answer(body)
    await expect(lessonDeleteImpact('c1', 'l1', signal)).rejects.toThrow(
      'not a delete impact',
    )
    answer(body)
    await expect(partDeleteImpact('c1', 'l1', 'p1', signal)).rejects.toThrow(
      'not a delete impact',
    )
    answer(body)
    await expect(
      itemDeleteImpact('c1', 'l1', 'p1', 'i1', signal),
    ).rejects.toThrow('not a delete impact')
  },
)

test('an aborted read rejects with the abort, not as a failed count', async () => {
  const controller = new AbortController()
  fetchMock.mockImplementation(
    (_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () =>
          reject(new DOMException('Aborted', 'AbortError')),
        )
      }),
  )
  const read = lessonDeleteImpact('c1', 'l1', controller.signal)
  controller.abort()
  await expect(read).rejects.toMatchObject({ name: 'AbortError' })
})

test('the course count is read from its delete-impact path with the signal', async () => {
  const signal = new AbortController().signal
  const course = cancelInFlight({ affectedStudents: 5 })

  expect(await courseDeleteImpact('c 1', course.signal)).toBe(5)
  expect(lastCall()).toEqual({
    url: '/api/teacher/courses/c%201/delete-impact',
    method: 'GET',
  })
  course.expectForwarded()

  answer({ affectedStudents: -1 })
  await expect(courseDeleteImpact('c1', signal)).rejects.toThrow(
    'not a delete impact',
  )
})
