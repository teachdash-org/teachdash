import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  correctTeacherEmail,
  createTeacher,
  issueResetLink,
  LinkNotShownError,
  listTeachers,
  listTeacherStudents,
  listTeachersPage,
  reactivateTeacher,
} from './adminTeachers'
import { ApiError } from './client'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const teacher = {
  id: '10',
  name: 'Anna Smith',
  email: 'anna@example.com',
  role: 'TEACHER',
  timeZone: 'UTC',
  active: true,
  hasPassword: true,
}

const newTeacher = {
  name: 'Zoe Young',
  email: 'zoe@example.com',
  timeZone: 'UTC',
  nativeLanguage: 'de',
}

function listPage(body: unknown) {
  fetchMock.mockResolvedValueOnce(reply(body))
  return listTeachersPage({ page: 0, size: 20 })
}

const badItems: [string, unknown][] = [
  ['a null item', null],
  ['an empty id', { ...teacher, id: '' }],
  ['a boolean id', { ...teacher, id: true }],
  ...(
    ['id', 'name', 'email', 'timeZone', 'active', 'hasPassword'] as const
  ).map((field): [string, unknown] => [
    `no ${field}`,
    { ...teacher, [field]: undefined },
  ]),
  ['a number as name', { ...teacher, name: 1 }],
  ['a number as email', { ...teacher, email: 1 }],
  ['a null time zone', { ...teacher, timeZone: null }],
  ['a string as active', { ...teacher, active: 'true' }],
  ['a number as hasPassword', { ...teacher, hasPassword: 1 }],
]

test.each(badItems)(
  '[web-admin-teachers/R1-S13] A teacher item with %s makes the answer malformed',
  async (_name, item) => {
    await expect(
      listPage({ items: [teacher, item], total: 2 }),
    ).rejects.toThrow('Response is not a teacher')
  },
)

test.each([
  ['no total', { items: [teacher] }],
  ['total as a string', { items: [teacher], total: '5' }],
])(
  '[web-admin-teachers/R1-S13] A page with %s is malformed',
  async (_name, body) => {
    await expect(listPage(body)).rejects.toThrow('Response is not a page')
  },
)

test('[web-admin-teachers/R1-S13] A numeric id and a missing role are accepted', async () => {
  const { items } = await listPage({
    items: [{ ...teacher, id: 10, role: undefined }],
    total: 1,
  })

  expect(items).toHaveLength(1)
  expect(items[0].id).toBe('10')
})

test('[web-admin-teachers/R1-S13] listTeachers rejects a malformed item', async () => {
  fetchMock.mockResolvedValueOnce(
    reply({ items: [{ ...teacher, name: undefined }], total: 1 }),
  )

  await expect(listTeachers()).rejects.toThrow('Response is not a teacher')
})

test.each([
  ['no id', { setPasswordLink: 'https://x.test/a' }],
  ['an empty id', { id: '', setPasswordLink: 'https://x.test/a' }],
  ['a boolean id', { id: true, setPasswordLink: 'https://x.test/a' }],
])(
  '[web-admin-teachers/R2-S23] A create answer with a link and %s keeps the link only',
  async (_name, body) => {
    fetchMock.mockResolvedValueOnce(reply(body, 201))

    const created = await createTeacher(newTeacher)

    expect(created).toStrictEqual({ link: 'https://x.test/a' })
  },
)

test('[web-admin-teachers/R2-S23] A numeric id is returned as a string', async () => {
  fetchMock.mockResolvedValueOnce(
    reply({ id: 7, setPasswordLink: 'https://x.test/a' }, 201),
  )

  expect(await createTeacher(newTeacher)).toStrictEqual({
    id: '7',
    link: 'https://x.test/a',
  })
})

test.each([
  ['no link', reply({ id: '9' }, 201), { id: '9' }],
  ['an empty link', reply({ id: '9', setPasswordLink: '' }, 201), { id: '9' }],
  [
    'a number as link',
    reply({ id: '9', setPasswordLink: 1 }, 201),
    { id: '9' },
  ],
  ['neither', reply({}, 201), {}],
  ['a null body', reply(null, 201), {}],
  ['a body that is not JSON', new Response('<html>', { status: 201 }), {}],
])(
  '[web-admin-teachers/R2-S24] A success answer with %s does not fail the create',
  async (_name, response, expected) => {
    fetchMock.mockResolvedValueOnce(response)

    expect(await createTeacher(newTeacher)).toStrictEqual(expected)
  },
)

test('[web-admin-teachers/R2-S26] A create answered with mailedTo returns the address and the id', async () => {
  fetchMock.mockResolvedValueOnce(
    reply({ id: '9', mailedTo: 'zoe@example.com' }, 201),
  )

  expect(await createTeacher(newTeacher)).toStrictEqual({
    id: '9',
    mailedTo: 'zoe@example.com',
  })
})

test('[web-admin-teachers/R8-S8] A create answered with mailedTo and no usable id returns the address only', async () => {
  fetchMock.mockResolvedValueOnce(
    reply({ id: '', mailedTo: 'zoe@example.com' }, 201),
  )

  expect(await createTeacher(newTeacher)).toStrictEqual({
    mailedTo: 'zoe@example.com',
  })
})

test('[web-admin-teachers/R8-S12] A create answer with a link and mailedTo keeps the link only', async () => {
  fetchMock.mockResolvedValueOnce(
    reply(
      {
        id: '9',
        setPasswordLink: 'https://x.test/a',
        mailedTo: 'zoe@example.com',
      },
      201,
    ),
  )

  expect(await createTeacher(newTeacher)).toStrictEqual({
    id: '9',
    link: 'https://x.test/a',
  })
})

test.each([
  ['an empty string', ''],
  ['a number', 7],
  ['null', null],
  ['an object', { address: 'zoe@example.com' }],
])(
  '[web-admin-teachers/R8-S12] A create answer whose mailedTo is %s counts as having none',
  async (_name, mailedTo) => {
    fetchMock.mockResolvedValueOnce(reply({ id: '9', mailedTo }, 201))

    expect(await createTeacher(newTeacher)).toStrictEqual({ id: '9' })
  },
)

test('[web-admin-teachers/R2-S3] A rejected create still rejects with its ApiError', async () => {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify({ status: 409, code: 'EMAIL_TAKEN' }), {
      status: 409,
      headers: { 'Content-Type': 'application/problem+json' },
    }),
  )

  await expect(createTeacher(newTeacher)).rejects.toMatchObject({
    status: 409,
    code: 'EMAIL_TAKEN',
  })
})

test('[web-admin-teachers/R2-S6] A network failure still rejects', async () => {
  fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

  await expect(createTeacher(newTeacher)).rejects.toBeInstanceOf(ApiError)
})

const student = {
  id: 's1',
  name: 'Boris Ivanov',
  email: 'boris@example.com',
  timeZone: 'Europe/Moscow',
  active: true,
  nativeLanguage: 'ru',
}

test.each([
  ['a null item', null],
  ['no id', { ...student, id: undefined }],
  ['an empty id', { ...student, id: '' }],
  ['a number as name', { ...student, name: 5 }],
  ['no email', { ...student, email: undefined }],
  ['no time zone', { ...student, timeZone: undefined }],
])('a student list item with %s is rejected', async (_name, item) => {
  fetchMock.mockResolvedValueOnce(reply([student, item]))

  await expect(listTeacherStudents('10')).rejects.toThrow(
    'Response is not a teacher student',
  )
})

test('a numeric student id without active and native language is accepted', async () => {
  fetchMock.mockResolvedValueOnce(
    reply([
      { ...student, id: 7, active: undefined, nativeLanguage: undefined },
    ]),
  )

  expect(await listTeacherStudents('10')).toEqual([
    {
      id: '7',
      name: student.name,
      email: student.email,
      timeZone: student.timeZone,
      active: false,
    },
  ])
})

const linkRequests = [
  ['a reset link', () => issueResetLink('10')],
  ['a reactivation', () => reactivateTeacher('10')],
] as const

test.each(linkRequests)(
  '[web-admin-teachers/R5-S8] The failure of %s carries nothing of the body',
  async (_name, request) => {
    // given a body that is a bare token, which the parser's own message quotes
    const token = 'tk-s3cr3t-9f'
    expect(() => JSON.parse(token)).toThrow(token)
    fetchMock.mockResolvedValueOnce(new Response(token, { status: 200 }))

    // when
    const failure = await request().catch((error: unknown) => error)

    // then
    expect(failure).toBeInstanceOf(LinkNotShownError)
    const error = failure as Error
    expect(error.message).toBe('')
    expect('cause' in error).toBe(false)
    for (const key of Object.getOwnPropertyNames(error)) {
      expect(String(error[key as keyof Error])).not.toContain(token)
    }
  },
)

test('[web-admin-teachers/R5-S9] A reset link answered 202 with mailedTo returns the address', async () => {
  fetchMock.mockResolvedValueOnce(reply({ mailedTo: 'anna@example.com' }, 202))

  expect(await issueResetLink('10')).toStrictEqual({
    mailedTo: 'anna@example.com',
  })
})

test('[web-admin-teachers/R4-S11] A reactivation answered 200 with mailedTo returns the address', async () => {
  fetchMock.mockResolvedValueOnce(reply({ mailedTo: 'anna@example.com' }))

  expect(await reactivateTeacher('10')).toStrictEqual({
    mailedTo: 'anna@example.com',
  })
})

test('[web-admin-teachers/R4-S4] A reactivation answered 204 returns nothing', async () => {
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

  expect(await reactivateTeacher('10')).toBeNull()
})

test('[web-admin-teachers/R5-S1] A reset link answer returns the link', async () => {
  fetchMock.mockResolvedValueOnce(reply({ link: 'https://x.test/r' }, 201))

  expect(await issueResetLink('10')).toStrictEqual({
    link: 'https://x.test/r',
  })
})

test('[web-admin-teachers/R4-S5] A reactivation answer returns the set-password link', async () => {
  fetchMock.mockResolvedValueOnce(
    reply({ setPasswordLink: 'https://x.test/s' }),
  )

  expect(await reactivateTeacher('10')).toStrictEqual({
    link: 'https://x.test/s',
  })
})

test.each(linkRequests)(
  '[web-admin-teachers/R8-S12] A link wins over mailedTo in the answer to %s',
  async (_name, request) => {
    fetchMock.mockResolvedValueOnce(
      reply({
        link: 'https://x.test/r',
        setPasswordLink: 'https://x.test/r',
        mailedTo: 'a@example.com',
      }),
    )

    expect(await request()).toStrictEqual({ link: 'https://x.test/r' })
  },
)

test.each(linkRequests)(
  '[web-admin-teachers/R8-S12] An answer to %s with neither a link nor a usable mailedTo is not shown',
  async (_name, request) => {
    for (const mailedTo of ['', 7, null, { a: 1 }, undefined]) {
      fetchMock.mockResolvedValueOnce(reply({ mailedTo }))

      await expect(request()).rejects.toBeInstanceOf(LinkNotShownError)
    }
  },
)

function postedBody(): unknown {
  const init = fetchMock.mock.calls[0][1] as RequestInit
  return JSON.parse(init.body as string)
}

test('[web-admin-teachers/R12-S4] correctTeacherEmail posts the address to her id and returns mailedTo', async () => {
  fetchMock.mockResolvedValueOnce(reply({ mailedTo: 'anna@example.com' }))

  expect(await correctTeacherEmail('10', 'anna@example.com')).toStrictEqual({
    mailedTo: 'anna@example.com',
  })

  expect(fetchMock.mock.calls[0][0]).toBe('/api/admin/teachers/10/email')
  expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe('POST')
  expect(postedBody()).toStrictEqual({ email: 'anna@example.com' })
})

test('[web-admin-teachers/R12-S5] correctTeacherEmail returns the link, and a usable link wins over mailedTo', async () => {
  fetchMock.mockResolvedValueOnce(
    reply({ setPasswordLink: 'https://x.test/set/abc' }),
  )
  fetchMock.mockResolvedValueOnce(
    reply({
      setPasswordLink: 'https://x.test/set/abc',
      mailedTo: 'anna@example.com',
    }),
  )

  expect(await correctTeacherEmail('10', 'a@x.test')).toStrictEqual({
    link: 'https://x.test/set/abc',
  })
  expect(await correctTeacherEmail('10', 'a@x.test')).toStrictEqual({
    link: 'https://x.test/set/abc',
  })
})

test('[web-admin-teachers/R12-S11] correctTeacherEmail throws when neither is usable', async () => {
  for (const value of ['', 7, null, { a: 1 }, undefined]) {
    fetchMock.mockResolvedValueOnce(
      reply({ setPasswordLink: value, mailedTo: value }),
    )

    await expect(correctTeacherEmail('10', 'a@x.test')).rejects.toBeInstanceOf(
      LinkNotShownError,
    )
  }
  fetchMock.mockResolvedValueOnce(new Response('not json', { status: 200 }))

  await expect(correctTeacherEmail('10', 'a@x.test')).rejects.toBeInstanceOf(
    LinkNotShownError,
  )
})

test('[web-admin-teachers/R12-S11] correctTeacherEmail keeps an ApiError of a refusal', async () => {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify({ code: 'EMAIL_LOCKED' }), {
      status: 409,
      headers: { 'Content-Type': 'application/problem+json' },
    }),
  )

  const failure = await correctTeacherEmail('10', 'a@x.test').catch(
    (error: unknown) => error,
  )

  expect(failure).toBeInstanceOf(ApiError)
  expect((failure as ApiError).code).toBe('EMAIL_LOCKED')
})
