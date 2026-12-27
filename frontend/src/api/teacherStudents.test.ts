import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  addStudent,
  addStudentsBulk,
  correctStudentEmail,
  issueResetLink,
  listStudents,
  listStudentsPage,
} from './teacherStudents'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

function answer(body: unknown, status = 201) {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

const NEW_STUDENT = {
  name: 'Zoe Young',
  email: 'zoe@example.com',
  timeZone: 'UTC',
  nativeLanguage: 'de',
}

test('addStudent returns the link of a response-mode answer', async () => {
  answer({ id: 30, setPasswordLink: 'https://x.test/set#token=zoe' })

  expect(await addStudent(NEW_STUDENT)).toEqual({
    id: '30',
    link: 'https://x.test/set#token=zoe',
  })
})

test('addStudent accepts a mailed answer without a link', async () => {
  answer({ id: 30, mailedTo: 'zoe@example.com' })

  const added = await addStudent(NEW_STUDENT)

  expect(added).toEqual({ id: '30', mailedTo: 'zoe@example.com' })
  expect(added.link).toBeUndefined()
})

test('addStudent fails when the answer has neither a link nor mailedTo', async () => {
  answer({ id: 30 })

  await expect(addStudent(NEW_STUDENT)).rejects.toThrow(
    'Response has no setPasswordLink',
  )
})

test('addStudent fails when the answer has no id', async () => {
  answer({ mailedTo: 'zoe@example.com' })

  await expect(addStudent(NEW_STUDENT)).rejects.toThrow('Response has no id')
})

test('issueResetLink returns the link of a response-mode answer', async () => {
  answer({ link: 'https://x.test/set#token=anna' })

  expect(await issueResetLink('10')).toEqual({
    link: 'https://x.test/set#token=anna',
  })
})

test('issueResetLink accepts a mailed answer without a link', async () => {
  answer({ mailedTo: 'anna@example.com' }, 202)

  expect(await issueResetLink('10')).toEqual({ mailedTo: 'anna@example.com' })
})

test('issueResetLink fails when the answer has neither a link nor mailedTo', async () => {
  answer({}, 202)

  await expect(issueResetLink('10')).rejects.toThrow('Response has no link')
})

test('[web-teacher-students/R6-S22] a usable link wins over mailedTo in both answers', async () => {
  answer({ id: 30, setPasswordLink: 'https://x.test/a', mailedTo: 'z@x.test' })
  answer({ link: 'https://x.test/b', mailedTo: 'a@x.test' }, 202)

  expect(await addStudent(NEW_STUDENT)).toEqual({
    id: '30',
    link: 'https://x.test/a',
  })
  expect(await issueResetLink('10')).toEqual({ link: 'https://x.test/b' })
})

test.each<[string, unknown]>([
  ['an empty string', ''],
  ['a number', 5],
  ['null', null],
  ['an object', { a: 1 }],
])(
  '[web-teacher-students/R6-S22] %s counts as an absent link and an absent mailedTo',
  async (_name, value) => {
    answer({ id: 30, setPasswordLink: value, mailedTo: value })
    await expect(addStudent(NEW_STUDENT)).rejects.toThrow(
      'Response has no setPasswordLink',
    )
    answer({ link: value, mailedTo: value }, 202)
    await expect(issueResetLink('10')).rejects.toThrow('Response has no link')
  },
)

test.each<[string, unknown]>([
  ['an empty string', ''],
  ['a number', 5],
  ['null', null],
  ['an object', { a: 1 }],
])(
  '[web-teacher-students/R6-S22] %s as the link leaves a usable mailedTo to win',
  async (_name, value) => {
    answer({ id: 30, setPasswordLink: value, mailedTo: 'z@x.test' })
    expect(await addStudent(NEW_STUDENT)).toEqual({
      id: '30',
      mailedTo: 'z@x.test',
    })
    answer({ link: value, mailedTo: 'a@x.test' }, 202)
    expect(await issueResetLink('10')).toEqual({ mailedTo: 'a@x.test' })
  },
)

const ANNA = {
  id: '10',
  name: 'Anna Smith',
  email: 'anna@example.com',
  timeZone: 'UTC',
  nativeLanguage: 'en',
}

function answerPage(...items: unknown[]) {
  answer({ items, total: items.length }, 200)
}

test.each<[string, unknown]>([
  ['a null entry', null],
  ['no id', { ...ANNA, id: undefined }],
  ['an empty id', { ...ANNA, id: '' }],
  ['no name', { ...ANNA, name: undefined }],
  ['a name that is not a string', { ...ANNA, name: 5 }],
  ['no email', { ...ANNA, email: undefined }],
  ['an email that is not a string', { ...ANNA, email: null }],
  ['no time zone', { ...ANNA, timeZone: undefined }],
  ['a time zone that is not a string', { ...ANNA, timeZone: {} }],
])('listStudents rejects a student with %s', async (_name, entry) => {
  answerPage(entry)

  const failure = await listStudents().catch((error: unknown) => error)

  expect(failure).not.toBeInstanceOf(TypeError)
  expect(failure).toEqual(new Error('Response is not a student'))
})

test('listStudents rejects the whole list for one bad student', async () => {
  answerPage(ANNA, { ...ANNA, id: '11', name: undefined })

  await expect(listStudents()).rejects.toThrow('Response is not a student')
})

test('listStudents accepts a numeric id and no native language', async () => {
  answerPage({ ...ANNA, id: 10, nativeLanguage: undefined })

  expect(await listStudents()).toEqual([
    { ...ANNA, id: '10', nativeLanguage: undefined },
  ])
})

test('listStudentsPage sends the page, the size and the search, and returns the page', async () => {
  answer({ items: [ANNA], total: 41 }, 200)
  answerPage()

  expect(
    await listStudentsPage({ page: 2, size: 20, q: 'anna smith' }),
  ).toEqual({ items: [ANNA], total: 41 })
  await listStudentsPage({ page: 0, size: 20, q: '' })

  expect(fetchMock.mock.calls.map((call: unknown[]) => call[0])).toEqual([
    '/api/teacher/students?page=2&size=20&q=anna+smith',
    '/api/teacher/students?page=0&size=20',
  ])
})

test.each<[string, unknown]>([
  ['a bare array', [ANNA]],
  ['no items', { total: 1 }],
  ['no total', { items: [ANNA] }],
  ['null', null],
])('listStudentsPage rejects a body that is %s', async (_name, body) => {
  answer(body, 200)

  await expect(listStudentsPage({ page: 0, size: 20 })).rejects.toThrow(
    'Response is not a page',
  )
})

test('[web-teacher-students/R8-S4] correctStudentEmail posts the address to her id and returns mailedTo', async () => {
  answer({ mailedTo: 'anna@example.com' }, 200)

  expect(await correctStudentEmail('10', 'anna@example.com')).toEqual({
    mailedTo: 'anna@example.com',
  })

  expect(fetchMock.mock.calls[0][0]).toBe('/api/teacher/students/10/email')
  const init = fetchMock.mock.calls[0][1] as RequestInit
  expect(init.method).toBe('POST')
  expect(JSON.parse(init.body as string)).toEqual({
    email: 'anna@example.com',
  })
})

test('[web-teacher-students/R8-S5] correctStudentEmail returns the link, and a usable link wins over mailedTo', async () => {
  answer({ setPasswordLink: 'https://x.test/set/abc' }, 200)
  answer(
    { setPasswordLink: 'https://x.test/set/abc', mailedTo: 'a@x.test' },
    200,
  )

  expect(await correctStudentEmail('10', 'a@x.test')).toEqual({
    link: 'https://x.test/set/abc',
  })
  expect(await correctStudentEmail('10', 'a@x.test')).toEqual({
    link: 'https://x.test/set/abc',
  })
})

test.each<[string, unknown]>([
  ['an empty string', ''],
  ['a number', 5],
  ['null', null],
  ['an object', { a: 1 }],
])(
  '[web-teacher-students/R8-S10] %s as the link and as mailedTo is an error',
  async (_name, value) => {
    answer({ setPasswordLink: value, mailedTo: value }, 200)

    await expect(correctStudentEmail('10', 'a@x.test')).rejects.toThrow(
      'Response has no setPasswordLink',
    )
  },
)

test('[web-teacher-students/R8-S10] correctStudentEmail fails on an answer with neither key', async () => {
  answer({}, 200)

  await expect(correctStudentEmail('10', 'a@x.test')).rejects.toThrow(
    'Response has no setPasswordLink',
  )
})

test('[web-teacher-students/R8-S10] correctStudentEmail fails on an answer that is not JSON', async () => {
  fetchMock.mockResolvedValueOnce(new Response('not json', { status: 200 }))

  await expect(correctStudentEmail('10', 'a@x.test')).rejects.toBeInstanceOf(
    SyntaxError,
  )
})

test.each<[string, unknown, boolean | undefined]>([
  ['true', true, true],
  ['false', false, false],
  ['a missing value', undefined, undefined],
  ['a string', 'false', undefined],
  ['a number', 0, undefined],
  ['null', null, undefined],
])(
  '[web-teacher-students/R1-S11] listStudents reads hasPassword from %s',
  async (_name, value, expected) => {
    answerPage({ ...ANNA, hasPassword: value })

    const [listed] = await listStudents()

    expect(listed.hasPassword).toBe(expected)
  },
)

const NEW_STUDENTS = {
  timeZone: 'UTC',
  nativeLanguage: 'de',
  students: [
    { name: 'Zoe Young', email: 'zoe@example.com' },
    { name: 'Max Roe', email: 'max@example.com' },
  ],
}

const created = (index: number, extra: object = {}) => ({
  index,
  status: 'created',
  id: `id${index}`,
  ...extra,
})

test('addStudentsBulk sends the lines and drops the links of response mode', async () => {
  answer(
    {
      results: [
        created(1, { setPasswordLink: 'https://x.test/set#token=max' }),
        created(0, { setPasswordLink: 'https://x.test/set#token=zoe' }),
      ],
    },
    200,
  )

  const results = await addStudentsBulk(NEW_STUDENTS)

  expect(results).toStrictEqual([
    { status: 'created', id: 'id0', mode: 'response' },
    { status: 'created', id: 'id1', mode: 'response' },
  ])
  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe('/api/teacher/students/bulk')
  expect(init.method).toBe('POST')
  expect(JSON.parse(init.body)).toEqual(NEW_STUDENTS)
})

test('addStudentsBulk reads mail mode and a created entry with neither', async () => {
  answer(
    {
      results: [
        created(0, { mailedTo: 'zoe@example.com' }),
        created(1, { mailedTo: '', setPasswordLink: null }),
      ],
    },
    200,
  )

  expect(await addStudentsBulk(NEW_STUDENTS)).toEqual([
    { status: 'created', id: 'id0', mode: 'mail' },
    { status: 'created', id: 'id1', mode: undefined },
  ])
})

test('addStudentsBulk keeps the code and fields of a failed line', async () => {
  answer(
    {
      results: [
        {
          index: 0,
          status: 'failed',
          code: 'VALIDATION_FAILED',
          errors: [
            { field: 'name', code: 'TOO_LONG' },
            null,
            { field: 'email', code: 'INVALID_FORMAT' },
          ],
        },
        { index: 1, status: 'failed' },
      ],
    },
    200,
  )

  expect(await addStudentsBulk(NEW_STUDENTS)).toEqual([
    { status: 'failed', code: 'VALIDATION_FAILED', fields: ['name', 'email'] },
    { status: 'failed', code: undefined, fields: [] },
  ])
})

test.each([
  ['no results', {}],
  ['null', null],
  ['too few entries', { results: [created(0)] }],
  ['too many entries', { results: [created(0), created(1), created(2)] }],
  ['a repeated index', { results: [created(0), created(0)] }],
  ['an index out of range', { results: [created(0), created(2)] }],
  ['a negative index', { results: [created(0), created(-1)] }],
  ['a fractional index', { results: [created(0), created(0.5)] }],
  ['a text index', { results: [created(0), { ...created(1), index: '1' }] }],
  ['no status', { results: [created(0), { index: 1, id: 'x' }] }],
  [
    'an unknown status',
    { results: [created(0), created(1, { status: 'ok' })] },
  ],
  [
    'a created entry without id',
    { results: [created(0), created(1, { id: '' })] },
  ],
  ['an entry that is null', { results: [created(0), null] }],
])('addStudentsBulk fails on an answer with %s', async (_, body) => {
  answer(body, 200)

  await expect(addStudentsBulk(NEW_STUDENTS)).rejects.toThrow(/Response/)
})
