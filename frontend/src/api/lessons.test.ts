import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { getCourse } from './courses'
import {
  copyLesson,
  createLesson,
  deleteLesson,
  listLessons,
  moveLesson,
  renameLesson,
} from './lessons'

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
  id: 7,
  title: 'Greetings',
  position: 2,
  createdAt: '2026-01-01T10:00:00Z',
  updatedAt: '2026-01-02T10:00:00Z',
}

function lastCall() {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit]
  return { url, method: init.method ?? 'GET', body: init.body as string }
}

test('lessons are listed from the course path with string ids', async () => {
  answer([valid])
  const lessons = await listLessons('c 1')
  expect(lessons).toEqual([{ ...valid, id: '7' }])
  expect(lastCall()).toMatchObject({
    url: '/api/teacher/courses/c%201/lessons',
    method: 'GET',
  })
})

test('the list keeps the counts, zeros included', async () => {
  answer([{ ...valid, partCount: 0, itemCount: 12 }])
  const [lesson] = await listLessons('1')
  expect(lesson).toEqual({ ...valid, id: '7', partCount: 0, itemCount: 12 })
})

test.each([
  ['missing', undefined],
  ['null', null],
  ['negative', -1],
  ['not an integer', 1.5],
  ['not a number', '3'],
])(
  'a count that is %s leaves the lesson without both counts',
  async (_name, bad) => {
    answer([
      { ...valid, partCount: bad, itemCount: 2 },
      { ...valid, id: 8, partCount: 2, itemCount: bad },
    ])
    const lessons = await listLessons('1')
    expect(lessons).toEqual([
      { ...valid, id: '7' },
      { ...valid, id: '8' },
    ])
  },
)

test('a lesson list answer that is not a list is rejected', async () => {
  answer({ lessons: [] })
  await expect(listLessons('1')).rejects.toThrow('not a list')
})

test.each([
  ['no id', { ...valid, id: undefined }],
  ['no title', { ...valid, title: 5 }],
  ['no position', { ...valid, position: '1' }],
])('a lesson with %s is rejected', async (_name, item) => {
  answer([valid, item])
  await expect(listLessons('1')).rejects.toThrow('not a lesson')
})

test('a lesson is created with a POST of the title', async () => {
  answer(valid, 201)
  const lesson = await createLesson('1', 'Greetings')
  expect(lesson.position).toBe(2)
  expect(lastCall()).toMatchObject({
    url: '/api/teacher/courses/1/lessons',
    method: 'POST',
  })
  expect(JSON.parse(lastCall().body)).toEqual({ title: 'Greetings' })
})

test('a lesson is renamed with a PATCH of the title', async () => {
  answer(valid)
  await renameLesson('1', '7', 'New')
  expect(lastCall()).toMatchObject({
    url: '/api/teacher/courses/1/lessons/7',
    method: 'PATCH',
  })
  expect(JSON.parse(lastCall().body)).toEqual({ title: 'New' })
})

test('a lesson is moved with a PATCH of the position', async () => {
  answer(valid)
  const moved = await moveLesson('1', '7', 3)
  expect(moved.id).toBe('7')
  expect(lastCall()).toMatchObject({
    url: '/api/teacher/courses/1/lessons/7/position',
    method: 'PATCH',
  })
  expect(JSON.parse(lastCall().body)).toEqual({ position: 3 })
})

test('a lesson is deleted with a DELETE and a 204 answer', async () => {
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
  await expect(deleteLesson('1', '7')).resolves.toBeUndefined()
  expect(lastCall()).toMatchObject({
    url: '/api/teacher/courses/1/lessons/7',
    method: 'DELETE',
  })
})

test('a course is read by id', async () => {
  answer({
    id: 5,
    title: 'English B1',
    instructionLanguage: 'en',
    targetLanguage: null,
  })
  const course = await getCourse('5')
  expect(course).toMatchObject({ id: '5', title: 'English B1' })
  expect(lastCall()).toMatchObject({
    url: '/api/teacher/courses/5',
    method: 'GET',
  })
})

test('a lesson is copied by a POST to the target course with the source id', async () => {
  answer({ ...valid, id: 9, position: 4 }, 201)
  const copied = await copyLesson('c 2', '7')
  expect(copied).toEqual({ ...valid, id: '9', position: 4 })
  const call = lastCall()
  expect(call).toMatchObject({
    url: '/api/teacher/courses/c%202/lessons/copy',
    method: 'POST',
  })
  expect(JSON.parse(call.body)).toEqual({ sourceLessonId: '7' })
})

test('a lesson with an empty id is rejected', async () => {
  answer([{ ...valid, id: '' }])
  await expect(listLessons('1')).rejects.toThrow('not a lesson')
})
