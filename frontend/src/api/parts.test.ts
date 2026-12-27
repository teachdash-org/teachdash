import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  createPart,
  deletePart,
  listParts,
  movePart,
  renamePart,
  setPartHidden,
  showAllParts,
} from './parts'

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
  title: 'Warm-up',
  position: 2,
  createdAt: '2026-01-01T10:00:00Z',
  updatedAt: '2026-01-02T10:00:00Z',
}

function lastCall() {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit]
  return { url, method: init.method ?? 'GET', body: init.body as string }
}

test('parts are listed from the lesson path with string ids', async () => {
  answer([valid])
  const parts = await listParts('c 1', 'l1')
  expect(parts).toEqual([{ ...valid, id: '7', hidden: false }])
  expect(lastCall()).toMatchObject({
    url: '/api/teacher/courses/c%201/lessons/l1/parts',
    method: 'GET',
  })
})

test('a part list answer that is not a list is rejected', async () => {
  answer({ parts: [] })
  await expect(listParts('1', '2')).rejects.toThrow('not a list')
})

test.each([
  ['no id', { ...valid, id: undefined }],
  ['no title', { ...valid, title: 5 }],
  ['no position', { ...valid, position: '1' }],
])('a part with %s is rejected', async (_name, item) => {
  answer([valid, item])
  await expect(listParts('1', '2')).rejects.toThrow('not a part')
})

test('a part is created with a POST of the title', async () => {
  answer(valid, 201)
  const part = await createPart('1', '2', 'Warm-up')
  expect(part.position).toBe(2)
  expect(lastCall()).toMatchObject({
    url: '/api/teacher/courses/1/lessons/2/parts',
    method: 'POST',
  })
  expect(JSON.parse(lastCall().body)).toEqual({ title: 'Warm-up' })
})

test('a part is renamed with a PATCH of the title', async () => {
  answer(valid)
  await renamePart('1', '2', '7', 'New')
  expect(lastCall()).toMatchObject({
    url: '/api/teacher/courses/1/lessons/2/parts/7',
    method: 'PATCH',
  })
  expect(JSON.parse(lastCall().body)).toEqual({ title: 'New' })
})

test('a part is moved with a PATCH of the position', async () => {
  answer(valid)
  const moved = await movePart('1', '2', '7', 3)
  expect(moved.id).toBe('7')
  expect(lastCall()).toMatchObject({
    url: '/api/teacher/courses/1/lessons/2/parts/7/position',
    method: 'PATCH',
  })
  expect(JSON.parse(lastCall().body)).toEqual({ position: 3 })
})

test('a part is deleted with a DELETE and a 204 answer', async () => {
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
  await expect(deletePart('1', '2', '7')).resolves.toBeUndefined()
  expect(lastCall()).toMatchObject({
    url: '/api/teacher/courses/1/lessons/2/parts/7',
    method: 'DELETE',
  })
})

test('a part with an empty id is rejected', async () => {
  answer([{ ...valid, id: '' }])
  await expect(listParts('c1', 'l1')).rejects.toThrow('not a part')
})

test.each([
  ['true', true, true],
  ['false', false, false],
  ['missing', undefined, false],
  ['not a boolean', 'true', false],
])('a part with `hidden` %s reads as hidden: %s', async (_, sent, read) => {
  answer([{ ...valid, hidden: sent }])
  const [part] = await listParts('1', '2')
  expect(part.hidden).toBe(read)
})

test.each([
  [true, 'PUT'],
  [false, 'DELETE'],
])(
  'hiding %s sends %s with no body and reads the part',
  async (hidden, method) => {
    answer({ ...valid, hidden })
    const part = await setPartHidden('c 1', 'l1', '7', hidden)
    expect(part).toMatchObject({ id: '7', hidden })
    expect(lastCall()).toEqual({
      url: '/api/teacher/courses/c%201/lessons/l1/parts/7/hidden',
      method,
      body: undefined,
    })
  },
)

test('show all posts to the lesson and reads its parts', async () => {
  answer([{ ...valid, hidden: false }])
  const parts = await showAllParts('c1', 'l1')
  expect(parts).toEqual([{ ...valid, id: '7', hidden: false }])
  expect(lastCall()).toEqual({
    url: '/api/teacher/courses/c1/lessons/l1/parts/show-all',
    method: 'POST',
    body: undefined,
  })
})

test('a show-all answer that is not a list is rejected', async () => {
  answer({ parts: [] })
  await expect(showAllParts('1', '2')).rejects.toThrow('not a list')
})
