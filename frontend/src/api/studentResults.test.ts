import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { listStudentResults } from './studentResults'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

function reply(body: unknown) {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

test('the answers are read from the teacher path with the ids encoded', async () => {
  reply([])
  await listStudentResults('c 1', 's/2', 'l3')
  expect(fetchMock.mock.calls[0][0]).toBe(
    '/api/teacher/courses/c%201/students/s%2F2/lessons/l3/answers',
  )
})

test.each([null, {}, { answers: [] }, 'x', 3])(
  'a body %j that is not a list throws, never "no answers"',
  async (body) => {
    reply(body)
    await expect(listStudentResults('c', 's', 'l')).rejects.toThrow()
  },
)

test('an entry that is not an object, an item that is null and a numeric title map to the fallbacks', async () => {
  reply([
    null,
    'x',
    { itemId: 'i1', result: 'wrong', answer: ['a'], item: null },
    {
      itemId: 'i2',
      result: 'correct',
      item: { type: 'gap-fill', title: 7, payload: { segments: [] } },
    },
    {
      itemId: 5,
      result: null,
      marks: ['wrong'],
      acceptedAnswers: [['b']],
      item: { type: 3, title: 'Gaps', payload: 1 },
    },
  ])
  const results = await listStudentResults('c', 's', 'l')
  const noItem = { type: '', title: null, payload: undefined }
  expect(results).toEqual([
    {
      itemId: '',
      result: '',
      answer: undefined,
      marks: undefined,
      acceptedAnswers: undefined,
      attempts: null,
      maxAttempts: null,
      teacherOnly: false,
      item: noItem,
    },
    {
      itemId: '',
      result: '',
      answer: undefined,
      marks: undefined,
      acceptedAnswers: undefined,
      attempts: null,
      maxAttempts: null,
      teacherOnly: false,
      item: noItem,
    },
    {
      itemId: 'i1',
      result: 'wrong',
      answer: ['a'],
      marks: undefined,
      acceptedAnswers: undefined,
      attempts: null,
      maxAttempts: null,
      teacherOnly: false,
      item: noItem,
    },
    {
      itemId: 'i2',
      result: 'correct',
      answer: undefined,
      marks: undefined,
      acceptedAnswers: undefined,
      attempts: null,
      maxAttempts: null,
      teacherOnly: false,
      item: { type: 'gap-fill', title: null, payload: { segments: [] } },
    },
    {
      itemId: '',
      result: '',
      answer: undefined,
      marks: ['wrong'],
      acceptedAnswers: [['b']],
      attempts: null,
      maxAttempts: null,
      teacherOnly: false,
      item: { type: '', title: 'Gaps', payload: 1 },
    },
  ])
})
