import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { getStudent } from './teacherStudents'
import { listStudentVocabularyCourses } from './vocabulary'

// The two reads of the teacher's dictionary page refuse a malformed body.

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

function answer(body: unknown) {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

const ANNA = {
  id: '10',
  name: 'Anna Smith',
  email: 'anna@example.com',
  timeZone: 'UTC',
  active: false,
}
const COURSE = { id: 'c1', title: 'English B1', targetLanguage: 'en' }

test('getStudent reads the student with the active flag', async () => {
  answer(ANNA)

  expect(await getStudent('10')).toEqual(ANNA)
})

test.each([
  null,
  { ...ANNA, active: undefined },
  { ...ANNA, active: 'false' },
  { ...ANNA, name: undefined },
])('getStudent fails on the body %j', async (body) => {
  answer(body)

  await expect(getStudent('10')).rejects.toThrow('Response is not a student')
})

test('listStudentVocabularyCourses reads the courses and the language', async () => {
  answer({ nativeLanguage: 'ru', courses: [COURSE] })

  expect(await listStudentVocabularyCourses('10')).toEqual({
    nativeLanguage: 'ru',
    courses: [COURSE],
  })
})

test('listStudentVocabularyCourses reads a course without a target', async () => {
  const course = { ...COURSE, targetLanguage: null }
  answer({ nativeLanguage: 'ru', courses: [course] })

  expect((await listStudentVocabularyCourses('10')).courses).toEqual([course])
  expect(fetchMock.mock.calls[0][0]).toBe(
    '/api/teacher/students/10/vocabulary/courses?kind=ALL',
  )
})

test.each([null, {}, { courses: 'no' }])(
  'listStudentVocabularyCourses fails on the body %j',
  async (body) => {
    answer(body)

    await expect(listStudentVocabularyCourses('10')).rejects.toThrow(
      'Response is not a list of courses',
    )
  },
)

test.each([
  null,
  { ...COURSE, id: undefined },
  { ...COURSE, title: 7 },
  { ...COURSE, targetLanguage: 7 },
  { ...COURSE, targetLanguage: undefined },
])('listStudentVocabularyCourses fails on the course %j', async (course) => {
  answer({ nativeLanguage: 'ru', courses: [course] })

  await expect(listStudentVocabularyCourses('10')).rejects.toThrow(
    'Response is not a course',
  )
})
