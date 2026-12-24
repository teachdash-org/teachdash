import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createCourse, deleteCourse, listCourses } from './courses'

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

const valid = {
  id: '7',
  title: 'Reading',
  instructionLanguage: 'en',
  targetLanguage: null,
}

test('a course list answer that is not a page is rejected', async () => {
  answer({ courses: [] })
  await expect(listCourses()).rejects.toThrow('not a page')
})

test.each([
  ['no id', { ...valid, id: undefined }],
  ['no title', { ...valid, title: 5 }],
  ['no instruction language', { ...valid, instructionLanguage: null }],
])('a list item with %s is rejected', async (_name, item) => {
  answer({ items: [valid, item], total: 2 })
  await expect(listCourses()).rejects.toThrow('not a course')
})

test('a created course without an id is rejected', async () => {
  answer({ ...valid, id: undefined }, 201)
  await expect(
    createCourse({
      title: 'Reading',
      instructionLanguage: 'en',
      targetLanguage: null,
    }),
  ).rejects.toThrow('not a course')
})

test('a numeric id becomes a string and a missing target is null', async () => {
  answer({
    items: [{ ...valid, id: 7, targetLanguage: undefined }],
    total: 1,
  })
  expect(await listCourses()).toEqual([valid])
})

test('a course is deleted by a DELETE on its path', async () => {
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }))

  await deleteCourse('c 1')

  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  expect(url).toBe('/api/teacher/courses/c%201')
  expect(init.method).toBe('DELETE')
})

test('a course with an empty id is rejected', async () => {
  answer({ ...valid, id: '' }, 201)
  await expect(
    createCourse({
      title: 'Reading',
      instructionLanguage: 'en',
      targetLanguage: null,
    }),
  ).rejects.toThrow('not a course')
})
