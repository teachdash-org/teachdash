import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { listStudentResults, listUncheckedAnswers } from './studentResults'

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
      submittedAt: '',
      checkedAt: null,
      comment: null,
      commentedAt: null,
      previous: null,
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
      submittedAt: '',
      checkedAt: null,
      comment: null,
      commentedAt: null,
      previous: null,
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
      submittedAt: '',
      checkedAt: null,
      comment: null,
      commentedAt: null,
      previous: null,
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
      submittedAt: '',
      checkedAt: null,
      comment: null,
      commentedAt: null,
      previous: null,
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
      submittedAt: '',
      checkedAt: null,
      comment: null,
      commentedAt: null,
      previous: null,
      attempts: null,
      maxAttempts: null,
      teacherOnly: false,
      item: { type: '', title: 'Gaps', payload: 1 },
    },
  ])
})

test('the review fields are read as sent, and a wrongly typed one takes its fallback', async () => {
  reply([
    {
      submittedAt: '2026-12-02T10:00:00.1234567Z',
      checkedAt: '2026-12-03T10:00:00Z',
      comment: ' Good ',
      commentedAt: '2026-12-04T10:00:00Z',
    },
    { submittedAt: 1, checkedAt: true, comment: {}, commentedAt: 7 },
  ])
  const [sent, odd] = await listStudentResults('c', 's', 'l')
  expect(sent).toMatchObject({
    submittedAt: '2026-12-02T10:00:00.1234567Z',
    checkedAt: '2026-12-03T10:00:00Z',
    comment: ' Good ',
    commentedAt: '2026-12-04T10:00:00Z',
  })
  expect(odd).toMatchObject({
    submittedAt: '',
    checkedAt: null,
    comment: null,
    commentedAt: null,
  })
})

test('the list to check is read from the course path of the student, with fallbacks', async () => {
  reply([
    {
      lessonId: 'l1',
      lessonTitle: 'Food',
      itemId: 'i1',
      itemType: 'free-text',
      itemTitle: 'Diary',
      submittedAt: '2026-12-02T10:00:00Z',
    },
    { itemTitle: 4 },
  ])
  const entries = await listUncheckedAnswers('c 1', 's/2')
  expect(fetchMock.mock.calls[0][0]).toBe(
    '/api/teacher/courses/c%201/students/s%2F2/answers/unchecked',
  )
  expect(entries).toEqual([
    {
      lessonId: 'l1',
      lessonTitle: 'Food',
      itemId: 'i1',
      itemType: 'free-text',
      itemTitle: 'Diary',
      submittedAt: '2026-12-02T10:00:00Z',
    },
    {
      lessonId: '',
      lessonTitle: '',
      itemId: '',
      itemType: '',
      itemTitle: null,
      submittedAt: '',
    },
  ])
})

test('a list to check that is not a list throws, never "nothing to check"', async () => {
  reply({})
  await expect(listUncheckedAnswers('c', 's')).rejects.toThrow()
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
  '[web-course-students/R14-S3] a result reads `previous` given %s',
  async (_name, previous, read) => {
    reply([{ itemId: 'i1', previous }])
    const [result] = await listStudentResults('c', 's', 'l')
    expect(result.previous).toEqual(read)
  },
)
