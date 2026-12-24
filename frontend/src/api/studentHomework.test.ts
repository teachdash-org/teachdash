import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { listMyHomework } from './studentHomework'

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
])('listMyHomework rejects the whole list for %s', async (_name, entry) => {
  fetchMock.mockResolvedValueOnce(Response.json([HOMEWORK, entry]))

  await expect(listMyHomework()).rejects.toThrow('Response is not a homework')
})
