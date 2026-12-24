import { afterEach, expect, test, vi } from 'vitest'
import { listLessonStudents, listStudentLessons } from './lessonAccess'

afterEach(() => {
  vi.unstubAllGlobals()
})

test('[web-course-students/R13-S3] listLessonStudents reads the lesson’s students and refuses a malformed answer', async () => {
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  const answer = (body: unknown) =>
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body)))

  answer([{ id: 's1', name: 'Anna', open: true, openedAt: null }])
  await expect(listLessonStudents('c 1', 'l/1')).resolves.toEqual([
    { id: 's1', name: 'Anna', open: true },
  ])
  expect(fetchMock.mock.calls[0][0]).toBe(
    '/api/teacher/courses/c%201/lessons/l%2F1/students',
  )

  for (const body of [
    { students: [] },
    [null],
    [{ name: 'Anna', open: true }],
    [{ id: 's1', name: 7, open: true }],
    [{ id: 's1', name: 'Anna', open: 'yes' }],
  ]) {
    answer(body)
    await expect(listLessonStudents('c1', 'l1')).rejects.toThrow()
  }
})

test('an empty id is rejected in both lists of lesson access', async () => {
  const answer = (body: unknown) =>
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify(body))),
    )

  answer([
    { id: '', title: 'Greetings', position: 0, open: true, openedAt: null },
  ])
  await expect(listStudentLessons('c1', 's1')).rejects.toThrow(
    'not a student lesson',
  )

  answer([{ id: '', name: 'Anna', open: true }])
  await expect(listLessonStudents('c1', 'l1')).rejects.toThrow(
    'not a student of a lesson',
  )
})
