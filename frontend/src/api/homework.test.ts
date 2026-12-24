import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { addHomeworkItem, createHomework, listHomework } from './homework'

const fetchMock = vi.fn()

beforeEach(() => vi.stubGlobal('fetch', fetchMock))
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

const sent = () => {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  return {
    url,
    method: init.method,
    body: init.body ? (JSON.parse(init.body as string) as unknown) : undefined,
  }
}

test('lists the homework of one student', async () => {
  answer([
    {
      id: 'h1',
      title: null,
      dueDate: null,
      status: 'new',
      itemCount: 1,
      createdAt: '2026-12-03T10:00:00Z',
    },
  ])

  expect(await listHomework('c1', 's/1')).toEqual([
    {
      id: 'h1',
      title: null,
      status: 'new',
      createdAt: '2026-12-03T10:00:00Z',
    },
  ])
  expect(sent().url).toBe('/api/teacher/courses/c1/students/s%2F1/homework')
})

test('refuses a list that is not homework', async () => {
  answer({ items: [] })
  await expect(listHomework('c1', 's1')).rejects.toThrow()
  answer([{ id: 'h1' }])
  await expect(listHomework('c1', 's1')).rejects.toThrow()
})

test('creates with one POST, a blank field sent as null', async () => {
  answer({}, 201)

  await createHomework('c1', 's1', {
    title: '  ',
    instruction: 'Do both',
    dueDate: '',
    itemIds: ['i2', 'i1'],
  })

  expect(sent()).toEqual({
    url: '/api/teacher/courses/c1/students/s1/homework',
    method: 'POST',
    body: {
      title: null,
      instruction: 'Do both',
      dueDate: null,
      itemIds: ['i2', 'i1'],
    },
  })
})

test('adds one item with a PUT and no body', async () => {
  answer({})

  await addHomeworkItem('c1', 's1', 'h1', 'i1')

  expect(sent()).toEqual({
    url: '/api/teacher/courses/c1/students/s1/homework/h1/items/i1',
    method: 'PUT',
    body: undefined,
  })
})
