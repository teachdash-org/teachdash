import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { getHomework, listMyHomework } from './studentHomework'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

const HOMEWORK = {
  id: '5',
  courseTitle: 'English B1',
  title: 'Week 1',
  dueDate: '2026-03-20',
  status: 'on review',
  createdAt: '2026-03-09T12:00:00Z',
}

test('listMyHomework reads the fields it shows and accepts nulls and a numeric id', async () => {
  fetchMock.mockResolvedValueOnce(
    Response.json([
      { ...HOMEWORK, courseId: '1', itemCount: 3, answeredCount: 0 },
      { ...HOMEWORK, id: 6, title: null, dueDate: null },
    ]),
  )

  expect(await listMyHomework()).toEqual([
    HOMEWORK,
    { ...HOMEWORK, id: '6', title: null, dueDate: null },
  ])
})

test.each<[string, unknown]>([
  ['a null entry', null],
  ['an empty id', { ...HOMEWORK, id: '' }],
  ['no course title', { ...HOMEWORK, courseTitle: null }],
  ['a title that is a number', { ...HOMEWORK, title: 5 }],
  ['no title field', { ...HOMEWORK, title: undefined }],
  ['a due date that rolls over', { ...HOMEWORK, dueDate: '2026-02-30' }],
  ['no due date field', { ...HOMEWORK, dueDate: undefined }],
  ['an unknown status', { ...HOMEWORK, status: 'done' }],
  ['no creation time', { ...HOMEWORK, createdAt: undefined }],
  ['a creation time that is not one', { ...HOMEWORK, createdAt: 'today' }],
])('listMyHomework rejects the whole list for %s', async (_name, entry) => {
  fetchMock.mockResolvedValueOnce(Response.json([HOMEWORK, entry]))

  await expect(listMyHomework()).rejects.toThrow('Response is not a homework')
})

test('getHomework reads the homework of its path and maps each answer as the lesson read does', async () => {
  const item = {
    id: 'i1',
    type: 'gap-fill',
    title: null,
    content: { segments: [] },
    lessonId: 11,
    lessonTitle: 'Food',
    available: true,
    state: 'redo',
    locked: false,
    answer: { itemId: 'i1', result: 'wrong', answer: ['a'], locked: false },
  }
  const details = {
    ...HOMEWORK,
    courseId: 7,
    teacherName: 'Anna',
    instruction: null,
    sentAt: null,
    reviewComment: null,
    reviewCommentAt: null,
  }
  fetchMock.mockResolvedValueOnce(
    Response.json({ ...details, items: [item, { ...item, answer: null }] }),
  )

  const read = await getHomework('5/x')

  expect(fetchMock.mock.calls[0][0]).toBe('/api/student/homework/5%2Fx')
  expect(read).toMatchObject({ ...details, courseId: '7' })
  expect(read.items[0]).toMatchObject({
    lessonId: '11',
    answer: {
      itemId: 'i1',
      result: 'wrong',
      answer: ['a'],
      submittedAt: null,
      comment: null,
    },
  })
  expect(read.items[1].answer).toBeUndefined()
})
