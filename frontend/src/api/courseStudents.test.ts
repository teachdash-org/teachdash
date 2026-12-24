import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { listCourseStudents } from './courseStudents'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

function answer(body: unknown) {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

const valid = {
  id: 's1',
  name: 'Anna Smith',
  assignedAt: '2026-12-01T10:00:00Z',
}

test('a student list answer that is not a list is rejected', async () => {
  answer({ students: [] })
  await expect(listCourseStudents('c1')).rejects.toThrow('not a list')
})

test.each([
  ['a null item', null],
  ['no id', { ...valid, id: undefined }],
  ['a number as name', { ...valid, name: 5 }],
  ['no assignment date', { ...valid, assignedAt: undefined }],
])('a course student with %s is rejected', async (_name, item) => {
  answer([valid, item])
  await expect(listCourseStudents('c1')).rejects.toThrow('not a course student')
})

test('a numeric id is a string and an unreadable date passes unchanged', async () => {
  answer([{ ...valid, id: 7, assignedAt: 'soon' }])
  expect(await listCourseStudents('c1')).toEqual([
    { ...valid, id: '7', assignedAt: 'soon' },
  ])
})

test('a course student with an empty id is rejected', async () => {
  answer([{ ...valid, id: '' }])
  await expect(listCourseStudents('c1')).rejects.toThrow('not a course student')
})
