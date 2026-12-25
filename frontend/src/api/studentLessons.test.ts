import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ApiError } from './client'
import {
  answerProblem,
  getLesson,
  deleteItemAnswer,
  deleteLessonAnswers,
  listAnswers,
  submitAnswer,
} from './studentLessons'
import { listMyCourses } from './studentCourses'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

function reply(body: unknown, status = 200, type = 'application/json') {
  fetchMock.mockResolvedValue(
    new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': type },
    }),
  )
}

function lastCall() {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit]
  return { url, method: init.method ?? 'GET', body: init.body as string }
}

test('the courses carry both languages, a missing target language is null', async () => {
  reply([
    { id: 1, title: 'A', instructionLanguage: 'en', targetLanguage: 'de' },
    { id: 2, title: 'B', instructionLanguage: 'ru', targetLanguage: null },
  ])
  expect(await listMyCourses()).toEqual([
    { id: '1', title: 'A', instructionLanguage: 'en', targetLanguage: 'de' },
    { id: '2', title: 'B', instructionLanguage: 'ru', targetLanguage: null },
  ])
})

test('a lesson is read in order with string ids and an item of an unknown shape is kept', async () => {
  reply({
    id: 5,
    title: 'Greetings',
    parts: [
      {
        id: 1,
        title: 'Part',
        items: [
          { id: 3, type: 'gap-fill', title: null, content: { segments: [] } },
          'junk',
          { id: 4, type: 7 },
        ],
      },
    ],
  })
  const lesson = await getLesson('c 1', 'l1')
  expect(lastCall()).toMatchObject({
    url: '/api/student/courses/c%201/lessons/l1',
    method: 'GET',
  })
  expect(lesson.id).toBe('5')
  expect(lesson.parts[0].items).toEqual([
    { id: '3', type: 'gap-fill', title: null, content: { segments: [] } },
    { id: '', type: '', title: null, content: null },
    { id: '4', type: '', title: null, content: undefined },
  ])
})

test.each([null, [], 'x', {}, { parts: 'x' }])(
  'a lesson body %j that is not an object with a parts list throws',
  async (body) => {
    reply(body)
    await expect(getLesson('c', 'l')).rejects.toThrow()
  },
)

test('an empty parts list is an empty lesson, not an error', async () => {
  reply({ id: 1, title: 'T', parts: [] })
  expect((await getLesson('c', 'l')).parts).toEqual([])
})

test('the answers are read from the answers path and a body that is not a list throws', async () => {
  reply([
    {
      itemId: 9,
      result: 'wrong',
      answer: ['a'],
      submittedAt: '2026-01-01T10:00:00Z',
      itemChanged: true,
      locked: true,
      acceptedAnswers: [['b']],
      marks: ['wrong'],
    },
    { itemId: 10, locked: 'yes' },
    { itemId: 11, locked: false },
    null,
  ])
  const answers = await listAnswers('c', 'l')
  expect(lastCall().url).toBe('/api/student/courses/c/lessons/l/answers')
  expect(answers).toEqual([
    {
      itemId: '9',
      result: 'wrong',
      answer: ['a'],
      submittedAt: '2026-01-01T10:00:00Z',
      itemChanged: true,
      locked: true,
      acceptedAnswers: [['b']],
      marks: ['wrong'],
      checkedAt: null,
      comment: null,
      commentedAt: null,
      previous: null,
    },
    expect.objectContaining({ itemId: '10', locked: false }),
    expect.objectContaining({ itemId: '11', locked: false }),
  ])
  reply({ answers: [] })
  await expect(listAnswers('c', 'l')).rejects.toThrow()
})

test('the item delete is a DELETE to the item answer path with the CSRF header and a 204 has no body', async () => {
  document.cookie = 'XSRF-TOKEN=tok; path=/'
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
  await expect(deleteItemAnswer('c', 'l', 'i 4')).resolves.toBeUndefined()
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit]
  expect(url).toBe('/api/student/courses/c/lessons/l/items/i%204/answer')
  expect(init.method).toBe('DELETE')
  expect((init.headers as Record<string, string>)['X-XSRF-TOKEN']).toBe('tok')
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
})

test('the lesson delete is a DELETE to the answers path and a 409 or 404 is an ApiError', async () => {
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
  await expect(deleteLessonAnswers('c', 'l')).resolves.toBeUndefined()
  expect(lastCall()).toMatchObject({
    url: '/api/student/courses/c/lessons/l/answers',
    method: 'DELETE',
  })
  reply({ status: 404, code: 'NOT_FOUND' }, 404, 'application/problem+json')
  const error = await deleteLessonAnswers('c', 'l').catch((e: unknown) => e)
  expect(error).toBeInstanceOf(ApiError)
  expect((error as ApiError).status).toBe(404)
})

test('the answers keep checkedAt, comment and commentedAt as strings and read anything else as null', async () => {
  reply([
    {
      itemId: 1,
      result: 'wrong',
      checkedAt: '2026-03-05T21:30:00Z',
      comment: 'Check the tense.',
      commentedAt: '2026-03-06T08:00:00Z',
    },
    { itemId: 2, result: 'correct' },
    {
      itemId: 3,
      result: 'wrong',
      checkedAt: null,
      comment: null,
      commentedAt: null,
    },
    {
      itemId: 4,
      result: 'wrong',
      checkedAt: 5,
      comment: { a: 1 },
      commentedAt: true,
    },
  ])
  const answers = await listAnswers('c', 'l')
  expect(answers.map((a) => [a.checkedAt, a.comment, a.commentedAt])).toEqual([
    ['2026-03-05T21:30:00Z', 'Check the tense.', '2026-03-06T08:00:00Z'],
    [null, null, null],
    [null, null, null],
    [null, null, null],
  ])
})

test('an answer is sent with PUT to the item path', async () => {
  reply({ itemId: 4, result: 'correct', submittedAt: '2026-01-01T10:00:00Z' })
  const sent = await submitAnswer('c', 'l', 'i 4', { answer: ['x'] })
  expect(lastCall()).toMatchObject({
    url: '/api/student/courses/c/lessons/l/items/i%204/answer',
    method: 'PUT',
    body: '{"answer":["x"]}',
  })
  expect(sent).toEqual({
    itemId: '4',
    result: 'correct',
    submittedAt: '2026-01-01T10:00:00Z',
  })
})

test('a 400 answer[i] maps to the unit index and an answer code stays apart', async () => {
  reply(
    {
      code: 'VALIDATION_FAILED',
      errors: [
        { field: 'answer[2]', code: 'TOO_LONG' },
        { field: 'answer[0]', code: 'INVALID_TYPE' },
        { field: 'answer[2]', code: 'INVALID_FORMAT' },
        { field: 'answer', code: 'TOO_SHORT' },
        { field: 'other', code: 'REQUIRED' },
      ],
    },
    400,
    'application/problem+json',
  )
  const error = await submitAnswer('c', 'l', 'i', { answer: [] }).catch(
    (failure: unknown) => failure,
  )
  expect(error).toBeInstanceOf(ApiError)
  expect(answerProblem(error as ApiError)).toEqual({
    answer: ['TOO_SHORT'],
    units: { 2: ['TOO_LONG', 'INVALID_FORMAT'], 0: ['INVALID_TYPE'] },
  })
})

test('[web-student-content/R4-S20] answerProblem reads mediaIds[i] exactly as answer[i]', async () => {
  reply(
    {
      code: 'VALIDATION_FAILED',
      errors: [
        { field: 'mediaIds[1]', code: 'INVALID_FORMAT' },
        { field: 'mediaIds[1]', code: 'TOO_LONG' },
        { field: 'answer[1]', code: 'REQUIRED' },
        { field: 'mediaIds[0]', code: 'REQUIRED' },
        { field: 'mediaIds', code: 'TOO_LONG' },
        { field: 'mediaIds[x]', code: 'INVALID_TYPE' },
        { field: 'mediaIds[1].x', code: 'INVALID_TYPE' },
        { field: 'mediaIds[]', code: 'INVALID_TYPE' },
        { field: 'mediaIds[-1]', code: 'INVALID_TYPE' },
        { field: 'xmediaIds[2]', code: 'INVALID_TYPE' },
      ],
    },
    400,
    'application/problem+json',
  )
  const error = await submitAnswer('c', 'l', 'i', { answer: [] }).catch(
    (failure: unknown) => failure,
  )
  expect(error).toBeInstanceOf(ApiError)
  // the index is a decimal integer of the path, any other shape of path maps to nothing
  expect(answerProblem(error as ApiError)).toEqual({
    answer: [],
    units: {
      1: ['INVALID_FORMAT', 'TOO_LONG', 'REQUIRED'],
      0: ['REQUIRED'],
    },
  })
})

test('a 413 whose body is not problem+json is an ApiError with the status and no code', async () => {
  reply('<html>Request Entity Too Large</html>', 413, 'text/html')
  const error = await submitAnswer('c', 'l', 'i', { answer: [] }).catch(
    (failure: unknown) => failure,
  )
  expect(error).toBeInstanceOf(ApiError)
  expect(error).toMatchObject({
    status: 413,
    code: undefined,
    isProblem: false,
  })
  expect(answerProblem(error as ApiError)).toEqual({ answer: [], units: {} })
})

// What `previous` may arrive as, and what is read of it.
const earlier = {
  result: 'wrong',
  checkedAt: '2026-12-21T09:30:00Z',
  comment: 'Say it slowly',
  commentedAt: '2026-12-22T18:00:00Z',
  answerSubmittedAt: '2026-12-20T08:00:00Z',
}
const nothing = {
  result: null,
  checkedAt: null,
  comment: null,
  commentedAt: null,
  answerSubmittedAt: null,
}
const readings: [string, unknown, unknown][] = [
  ['a full review', earlier, earlier],
  ['null', null, null],
  ['absent', undefined, null],
  ['a string', 'wrong', null],
  ['a number', 7, null],
  ['a list', [earlier], null],
  ['an empty object', {}, nothing],
  [
    'an unchecked result and a blank comment',
    { result: 'unchecked', comment: '  ' },
    { ...nothing, result: 'unchecked', comment: '  ' },
  ],
  [
    'an unknown result and a numeric comment',
    { result: 'other', comment: 7 },
    { ...nothing, result: 'other' },
  ],
  [
    'parts of the wrong type',
    {
      result: 1,
      checkedAt: 2,
      comment: {},
      commentedAt: false,
      answerSubmittedAt: [],
    },
    nothing,
  ],
  [
    'dates that are not dates',
    {
      result: 'wrong',
      checkedAt: 'soon',
      comment: 'Kept',
      commentedAt: 'later',
      answerSubmittedAt: 'then',
    },
    {
      result: 'wrong',
      checkedAt: 'soon',
      comment: 'Kept',
      commentedAt: 'later',
      answerSubmittedAt: 'then',
    },
  ],
]

test.each(readings)(
  '[web-course-students/R14-S3] a stored answer reads `previous` given %s',
  async (_name, previous, read) => {
    reply([{ itemId: 'i1', previous }])
    const [answer] = await listAnswers('c', 'l')
    expect(answer.previous).toEqual(read)
  },
)
