import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  addHomeworkItem,
  completeHomework,
  createHomework,
  deleteHomeworkItem,
  getHomework,
  getHomeworkReview,
  getWaitingHomework,
  listHomework,
  listHomeworkEntries,
  returnHomework,
  updateHomework,
} from './homework'

const fetchMock = vi.fn()

beforeEach(() => vi.stubGlobal('fetch', fetchMock))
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

const sent = () => {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  return {
    url,
    method: init.method,
    body: init.body ? (JSON.parse(init.body as string) as unknown) : undefined,
  }
}

test('lists the homework of one student', async () => {
  answer([
    {
      id: 'h1',
      title: null,
      dueDate: null,
      status: 'new',
      itemCount: 1,
      createdAt: '2026-12-03T10:00:00Z',
    },
  ])

  expect(await listHomework('c1', 's/1')).toEqual([
    {
      id: 'h1',
      title: null,
      status: 'new',
      createdAt: '2026-12-03T10:00:00Z',
    },
  ])
  expect(sent().url).toBe('/api/teacher/courses/c1/students/s%2F1/homework')
})

test('refuses a list that is not homework', async () => {
  answer({ items: [] })
  await expect(listHomework('c1', 's1')).rejects.toThrow()
  answer([{ id: 'h1' }])
  await expect(listHomework('c1', 's1')).rejects.toThrow()
})

test('creates with one POST, a blank field sent as null', async () => {
  answer({}, 201)

  await createHomework('c1', 's1', {
    title: '  ',
    instruction: 'Do both',
    dueDate: '',
    itemIds: ['i2', 'i1'],
  })

  expect(sent()).toEqual({
    url: '/api/teacher/courses/c1/students/s1/homework',
    method: 'POST',
    body: {
      title: null,
      instruction: 'Do both',
      dueDate: null,
      itemIds: ['i2', 'i1'],
    },
  })
})

test('adds one item with a PUT and no body', async () => {
  answer({})

  await addHomeworkItem('c1', 's1', 'h1', 'i1')

  expect(sent()).toEqual({
    url: '/api/teacher/courses/c1/students/s1/homework/h1/items/i1',
    method: 'PUT',
    body: undefined,
  })
})

const entry = {
  id: 'h1',
  title: 'Week 1',
  dueDate: '2026-03-20',
  status: 'on review',
  itemCount: 3,
  createdAt: '2026-12-03T10:00:00Z',
}

test('reads the list strictly for the homework page', async () => {
  answer([entry, { ...entry, id: 7, title: null, dueDate: null }])

  expect(await listHomeworkEntries('c1', 's1')).toEqual([
    entry,
    { ...entry, id: '7', title: null, dueDate: null },
  ])
  expect(sent().url).toBe('/api/teacher/courses/c1/students/s1/homework')
})

test.each([
  ['null entry', null],
  ['no usable id', { ...entry, id: '' }],
  ['a missing title', { ...entry, title: undefined }],
  ['a numeric title', { ...entry, title: 1 }],
  ['an impossible due date', { ...entry, dueDate: '2026-02-30' }],
  ['an unknown status', { ...entry, status: 'lost' }],
  ['a negative item count', { ...entry, itemCount: -1 }],
  ['a fractional item count', { ...entry, itemCount: 1.5 }],
  ['a numeric creation instant', { ...entry, createdAt: 5 }],
])('refuses a list holding %s', async (_name, bad) => {
  answer([entry, bad])

  await expect(listHomeworkEntries('c1', 's1')).rejects.toThrow()
})

test('refuses a homework list that is not an array', async () => {
  answer({ items: [] })

  await expect(listHomeworkEntries('c1', 's1')).rejects.toThrow()
})

const one = {
  id: 'h1',
  title: null,
  instruction: 'Do both',
  dueDate: '2026-03-20',
  status: 'new',
  items: [
    {
      itemId: 7,
      lessonId: 'l1',
      lessonTitle: 'Greetings',
      type: 'hologram',
      title: null,
      state: 'open',
    },
  ],
}
const read = {
  title: null,
  instruction: 'Do both',
  dueDate: '2026-03-20',
  status: 'new',
  items: [{ id: '7', lessonTitle: 'Greetings', type: 'hologram', title: null }],
}
const HOMEWORK_URL = '/api/teacher/courses/c1/students/s1/homework/h%2F1'

test('reads one homework', async () => {
  answer(one)

  expect(await getHomework('c1', 's1', 'h/1')).toEqual(read)
  expect(sent()).toMatchObject({ url: HOMEWORK_URL, method: 'GET' })
})

test.each([
  ['not an object', null],
  ['no usable id', { ...one, id: '' }],
  ['a numeric instruction', { ...one, instruction: 1 }],
  ['an impossible due date', { ...one, dueDate: '2026-02-30' }],
  ['an unknown status', { ...one, status: 'lost' }],
  ['items that are no list', { ...one, items: null }],
  ['an item without a lesson title', { ...one, items: [{ itemId: 'i1' }] }],
])('refuses a homework that is %s', async (_name, bad) => {
  answer(bad)

  await expect(getHomework('c1', 's1', 'h1')).rejects.toThrow()
})

test('changes a homework with one PATCH of the three fields, blank as null', async () => {
  answer(one)

  expect(
    await updateHomework('c1', 's1', 'h/1', {
      title: ' ',
      instruction: 'Do both',
      dueDate: '',
    }),
  ).toEqual(read)
  expect(sent()).toEqual({
    url: HOMEWORK_URL,
    method: 'PATCH',
    body: { title: null, instruction: 'Do both', dueDate: null },
  })
})

test('refuses an unreadable 200 to an item DELETE', async () => {
  fetchMock.mockResolvedValue(new Response(null, { status: 200 }))

  await expect(deleteHomeworkItem('c1', 's1', 'h1', 'i1')).rejects.toThrow()
})

test('removes an item, telling the last one apart by its 204', async () => {
  answer(one)
  expect(await deleteHomeworkItem('c1', 's1', 'h/1', 'i1')).toEqual(read)
  expect(sent()).toMatchObject({
    url: `${HOMEWORK_URL}/items/i1`,
    method: 'DELETE',
  })

  fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
  expect(await deleteHomeworkItem('c1', 's1', 'h1', 'i1')).toBe('deleted')
})

test('reads the homework counts, dropping the groups of 0', async () => {
  answer({
    total: 4,
    students: [
      {
        studentId: 's1',
        count: 4,
        courses: [
          { courseId: 'c2', courseTitle: 'Speaking club', count: 1 },
          { courseId: 'c1', courseTitle: 'English B1', count: 0 },
        ],
      },
      { studentId: 's2', count: 0, courses: [] },
      { studentId: 's3', count: 2, courses: [] },
    ],
  })

  expect(await getWaitingHomework()).toEqual({
    total: 4,
    students: [
      {
        studentId: 's1',
        count: 4,
        courses: [{ courseId: 'c2', courseTitle: 'Speaking club', count: 1 }],
      },
      { studentId: 's3', count: 2, courses: [] },
    ],
  })
  expect(sent().url).toBe('/api/teacher/homework/waiting')
})

test('a malformed group of 0 still fails the counts', async () => {
  answer({
    total: 0,
    students: [{ studentId: 's1', count: 0, courses: [{ count: 0 }] }],
  })

  await expect(getWaitingHomework()).rejects.toThrow('homework counts')
})

const reviewAnswer = {
  itemId: 'i1',
  result: 'unchecked',
  answer: 'A text',
  submittedAt: '2026-03-19T10:00:00Z',
  item: { type: 'free-text', title: 'Say hi', payload: {} },
}
const reviewItem = {
  itemId: 'i1',
  lessonId: 'l1',
  lessonTitle: 'Greetings',
  type: 'free-text',
  title: null,
  state: 'redo',
  answer: reviewAnswer as unknown,
}
const review = {
  id: 'h1',
  title: null,
  instruction: null,
  dueDate: null,
  status: 'on review',
  createdAt: '2026-12-03T10:00:00Z',
  reviewComment: 'Fix two',
  reviewCommentAt: '2026-03-18T10:00:00Z',
  items: [reviewItem],
}

test('[web-homework/R7-S1] reads one homework for review, with each item’s lesson, state and answer', async () => {
  answer({
    ...review,
    items: [reviewItem, { ...reviewItem, itemId: 'i2', answer: null }],
  })

  const read = await getHomeworkReview('c1', 's1', 'h/1')

  expect(sent().url).toBe('/api/teacher/courses/c1/students/s1/homework/h%2F1')
  expect(read.createdAt).toBe(review.createdAt)
  expect(read.reviewComment).toBe('Fix two')
  expect(read.items[0]).toMatchObject({
    id: 'i1',
    lessonId: 'l1',
    state: 'redo',
    answer: { submittedAt: '2026-03-19T10:00:00Z', answer: 'A text' },
  })
  expect(read.items[1].answer).toBeNull()
})

test('[web-homework/R7-S7] refuses a body that is not a homework to review', async () => {
  const items = (changes: Record<string, unknown>) => ({
    items: [{ ...reviewItem, ...changes }],
  })
  const broken: Record<string, unknown>[] = [
    { id: null },
    { status: 'sent' },
    { items: {} },
    items({ itemId: undefined }),
    items({ lessonId: '' }),
    items({ lessonTitle: 3 }),
    items({ type: null }),
    items({ title: 3 }),
    items({ state: 'open' }),
    items({ answer: 'text' }),
    items({ answer: [] }),
    items({ answer: undefined }),
    { instruction: 3 },
    { reviewComment: 3 },
    { dueDate: '2026-02-30' },
    { createdAt: null },
  ]
  for (const changes of broken) {
    answer({ ...review, ...changes })
    await expect(
      getHomeworkReview('c1', 's1', 'h1'),
      JSON.stringify(changes),
    ).rejects.toThrow()
  }
})

test('the reader shared with the edit dialog asks for no answer', async () => {
  answer({
    ...review,
    items: [{ itemId: 'i1', lessonTitle: 'Greetings', type: 'x', title: null }],
  })

  expect((await getHomework('c1', 's1', 'h1')).items).toHaveLength(1)
})

test.each([
  ['return', returnHomework],
  ['complete', completeHomework],
] as const)(
  'posts %s with a comment only when it is not blank',
  async (action, close) => {
    for (const [typed, body] of [
      ['', {}],
      ['  \n ', {}],
      [' Line one\nLine two', { comment: ' Line one\nLine two' }],
    ] as const) {
      fetchMock.mockReset()
      fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
      await close('c1', 's/1', 'h1', typed)
      expect(sent()).toEqual({
        url: `/api/teacher/courses/c1/students/s%2F1/homework/h1/${action}`,
        method: 'POST',
        body,
      })
    }
  },
)
