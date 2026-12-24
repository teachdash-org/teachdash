import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { getMyProgress, getStudentProgressForTeacher } from './progress'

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

function lastUrl() {
  return (fetchMock.mock.calls.at(-1) as [string])[0]
}

const counts = {
  answerable: 5,
  correct: 2,
  wrong: 1,
  unchecked: 1,
  unanswered: 1,
}

test('The teacher client reads the progress path with encoded ids and keeps the counts', async () => {
  answer({
    lessons: [
      { lessonId: 7, title: 'Greetings', position: 1, open: true, ...counts },
    ],
    total: counts,
  })

  const progress = await getStudentProgressForTeacher('c/1', 's 2')

  expect(lastUrl()).toBe('/api/teacher/courses/c%2F1/students/s%202/progress')
  expect(progress.lessons).toEqual([
    { lessonId: '7', title: 'Greetings', position: 1, open: true, ...counts },
  ])
  expect(progress.total).toEqual(counts)
})

test('The student client reads the own progress path and converts lessonId to a string', async () => {
  answer({
    lessons: [
      { lessonId: 3, title: 'Colours', position: 1, open: true, ...counts },
    ],
    total: counts,
  })

  const progress = await getMyProgress('c1')

  expect(lastUrl()).toBe('/api/student/courses/c1/progress')
  expect(typeof progress.lessons[0].lessonId).toBe('string')
  expect(progress.lessons[0].lessonId).toBe('3')
})

test('A closed lesson of the student answer has no count properties', async () => {
  answer({
    lessons: [{ lessonId: 4, title: 'Numbers', position: 2, open: false }],
    total: counts,
  })

  const progress = await getMyProgress('c1')

  expect(progress.lessons[0]).toEqual({
    lessonId: '4',
    title: 'Numbers',
    position: 2,
    open: false,
  })
  expect('correct' in progress.lessons[0]).toBe(false)
})

test('A body that is not progress throws', async () => {
  answer({ lessons: 'no', total: counts })
  await expect(getMyProgress('c1')).rejects.toThrow()

  answer({ lessons: [], total: { answerable: 1 } })
  await expect(getStudentProgressForTeacher('c1', 's1')).rejects.toThrow()
})

test('A lesson entry that is not valid throws', async () => {
  // the teacher entry misses a count
  answer({
    lessons: [
      {
        lessonId: 7,
        title: 'Greetings',
        position: 1,
        open: true,
        answerable: 5,
        correct: 2,
        unchecked: 1,
        unanswered: 1,
      },
    ],
    total: counts,
  })
  await expect(getStudentProgressForTeacher('c1', 's1')).rejects.toThrow()

  // the open flag is not a boolean
  answer({
    lessons: [{ lessonId: 4, title: 'Numbers', position: 2, open: 'yes' }],
    total: counts,
  })
  await expect(getMyProgress('c1')).rejects.toThrow()
})
