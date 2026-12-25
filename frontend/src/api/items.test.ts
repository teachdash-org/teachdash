import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ApiError } from './client'
import {
  createItem,
  deleteItem,
  listItems,
  moveItem,
  setItemAttempts,
  setItemHint,
  updateItem,
} from './items'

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
  type: 'theory',
  title: null,
  payload: { text: 'Use **do/does**.' },
  position: 2,
  version: 1,
  createdAt: '2026-01-01T10:00:00Z',
  updatedAt: '2026-01-02T10:00:00Z',
  teacherOnly: false,
  hint: null,
  maxAttempts: null,
}

const base = '/api/teacher/courses/c%201/lessons/l1/parts/p2/items'

function lastCall() {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit]
  return { url, method: init.method ?? 'GET', body: init.body as string }
}

test('items are listed from the part path with string ids', async () => {
  answer([valid])
  const items = await listItems('c 1', 'l1', 'p2')
  expect(items).toEqual([{ ...valid, id: '7' }])
  expect(lastCall()).toMatchObject({ url: base, method: 'GET' })
})

test('an item without a title keeps a null title and a title is kept', async () => {
  answer([valid, { ...valid, id: 8, title: 'Rules' }])
  const items = await listItems('c 1', 'l1', 'p2')
  expect(items.map((item) => item.title)).toEqual([null, 'Rules'])
})

test('an item list answer that is not a list is rejected', async () => {
  answer({ items: [] })
  await expect(listItems('1', '2', '3')).rejects.toThrow('not a list')
})

test.each([
  ['no id', { ...valid, id: undefined }],
  ['no type', { ...valid, type: 5 }],
  ['no position', { ...valid, position: '1' }],
])('an item with %s is rejected', async (_name, item) => {
  answer([valid, item])
  await expect(listItems('1', '2', '3')).rejects.toThrow('not an item')
})

test('an item is created with a POST of the type and the payload and no title', async () => {
  answer(valid, 201)
  const item = await createItem('c 1', 'l1', 'p2', 'theory', {
    text: 'Theory text goes here.',
  })
  expect(item.position).toBe(2)
  expect(lastCall()).toMatchObject({ url: base, method: 'POST' })
  expect(JSON.parse(lastCall().body)).toEqual({
    type: 'theory',
    payload: { text: 'Theory text goes here.' },
  })
})

test('a create with a null title or none keeps the body {type, payload}, a title is sent as given', async () => {
  answer(valid, 201)
  await createItem('c 1', 'l1', 'p2', 'theory', { text: 'x' }, null)
  expect(JSON.parse(lastCall().body)).toEqual({
    type: 'theory',
    payload: { text: 'x' },
  })
  expect(Object.keys(JSON.parse(lastCall().body))).toEqual(['type', 'payload'])
  answer(valid, 201)
  await createItem('c 1', 'l1', 'p2', 'stub-draft', { value: 'x' }, 'Intro')
  expect(JSON.parse(lastCall().body)).toEqual({
    type: 'stub-draft',
    payload: { value: 'x' },
    title: 'Intro',
  })
})

test('an item is moved with a PATCH of the position and the moved item is returned', async () => {
  answer(valid)
  const moved = await moveItem('c 1', 'l1', 'p2', '7', 3)
  expect(moved.id).toBe('7')
  expect(lastCall()).toMatchObject({
    url: `${base}/7/position`,
    method: 'PATCH',
  })
  expect(JSON.parse(lastCall().body)).toEqual({ position: 3 })
})

test('an item is deleted with a DELETE and a 204 answer', async () => {
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
  await expect(deleteItem('c 1', 'l1', 'p2', '7')).resolves.toBeUndefined()
  expect(lastCall()).toMatchObject({ url: `${base}/7`, method: 'DELETE' })
})

test('an item is saved with a PATCH of the version, the title and the whole payload, and the saved item is returned', async () => {
  answer({ ...valid, title: 'Rules', version: 2 })
  const saved = await updateItem('c 1', 'l1', 'p2', '7', {
    version: 1,
    title: 'Rules',
    payload: { text: 'Use **do/does**.' },
  })
  expect(saved).toEqual({ ...valid, id: '7', title: 'Rules', version: 2 })
  expect(lastCall()).toMatchObject({ url: `${base}/7`, method: 'PATCH' })
  expect(JSON.parse(lastCall().body)).toEqual({
    version: 1,
    title: 'Rules',
    payload: { text: 'Use **do/does**.' },
  })
})

test('an empty title is sent as null, never left out', async () => {
  answer(valid)
  await updateItem('c 1', 'l1', 'p2', '7', {
    version: 3,
    title: null,
    payload: { text: 'a' },
  })
  const body = JSON.parse(lastCall().body) as Record<string, unknown>
  expect('title' in body).toBe(true)
  expect(body).toEqual({ version: 3, title: null, payload: { text: 'a' } })
})

test.each([
  [
    'a validation failure keeps its field errors',
    400,
    {
      status: 400,
      code: 'VALIDATION_FAILED',
      errors: [{ field: 'payload.text', code: 'REQUIRED' }],
    },
    'VALIDATION_FAILED',
    [{ field: 'payload.text', code: 'REQUIRED' }],
  ],
  [
    'a version conflict',
    409,
    { status: 409, code: 'VERSION_CONFLICT' },
    'VERSION_CONFLICT',
    [],
  ],
  ['a deleted item', 404, { status: 404, code: 'NOT_FOUND' }, 'NOT_FOUND', []],
])(
  'a save that fails rejects with an ApiError: %s',
  async (_name, status, body, code, fieldErrors) => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/problem+json' },
      }),
    )
    const failure = await updateItem('1', '2', '3', '4', {
      version: 1,
      title: null,
      payload: { text: '' },
    }).catch((caught: unknown) => caught)
    expect(failure).toBeInstanceOf(ApiError)
    expect(failure).toMatchObject({ status, code, fieldErrors })
  },
)

test('a save answer that is not an item is rejected', async () => {
  answer({ saved: true })
  await expect(
    updateItem('1', '2', '3', '4', { version: 1, title: null, payload: {} }),
  ).rejects.toThrow('not an item')
})

test('an item with an empty id is rejected', async () => {
  answer([{ ...valid, id: '' }])
  await expect(listItems('c 1', 'l1', 'p2')).rejects.toThrow('not an item')
})

test('[web-content-items/R25-S5] the hint and the limit of an item are read', async () => {
  answer([{ ...valid, hint: 'Look', maxAttempts: 12 }])
  const [item] = await listItems('1', '2', '3')
  expect(item).toMatchObject({ hint: 'Look', maxAttempts: 12 })
})

test.each([
  ['absent', undefined, undefined],
  ['a number and a string', 5, '3'],
  ['an object and a fraction', {}, 2.5],
])(
  '[web-content-items/R25-S7] a hint and a limit that are %s read as none',
  async (_name, hint, maxAttempts) => {
    answer([{ ...valid, hint, maxAttempts }])
    const [item] = await listItems('1', '2', '3')
    expect(item).toMatchObject({ hint: null, maxAttempts: null })
  },
)

const itemUrl = `${base}/i%207`

test('[web-content-items/R25-S15] a hint is set with a PUT of the text as typed', async () => {
  answer({ ...valid, hint: '  Look\n ' })
  const item = await setItemHint('c 1', 'l1', 'p2', 'i 7', '  Look\n ')
  expect(item.hint).toBe('  Look\n ')
  expect(lastCall()).toEqual({
    url: `${itemUrl}/hint`,
    method: 'PUT',
    body: JSON.stringify({ text: '  Look\n ' }),
  })
})

test('[web-content-items/R25-S13] a hint is removed with a DELETE with no body', async () => {
  answer(valid)
  const item = await setItemHint('c 1', 'l1', 'p2', 'i 7', null)
  expect(item.id).toBe('7')
  expect(lastCall()).toEqual({
    url: `${itemUrl}/hint`,
    method: 'DELETE',
    body: undefined,
  })
})

test('[web-content-items/R25-S10] a limit is set with a PUT of the number', async () => {
  answer({ ...valid, maxAttempts: 3 })
  const item = await setItemAttempts('c 1', 'l1', 'p2', 'i 7', 3)
  expect(item.maxAttempts).toBe(3)
  expect(lastCall()).toEqual({
    url: `${itemUrl}/attempts`,
    method: 'PUT',
    body: '{"maxAttempts":3}',
  })
})

test('[web-content-items/R25-S14] a limit is removed with a DELETE with no body', async () => {
  answer(valid)
  await setItemAttempts('c 1', 'l1', 'p2', 'i 7', null)
  expect(lastCall()).toEqual({
    url: `${itemUrl}/attempts`,
    method: 'DELETE',
    body: undefined,
  })
})

test('[web-content-items/R25-S27] an answer to a hint that is no item is rejected', async () => {
  answer({})
  await expect(setItemHint('1', '2', '3', '4', 'a')).rejects.toThrow(
    'not an item',
  )
})
