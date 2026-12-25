import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import type { Part } from '../api/parts'
import { useItems } from './useItems'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function part(id: string, title: string, position: number): Part {
  return { id, title, position, createdAt: '', updatedAt: '' }
}

function theory(id: string, position: number) {
  return {
    id,
    type: 'theory',
    title: null,
    payload: { text: 'Hello' },
    position,
    version: 1,
    teacherOnly: false,
    hint: null,
    maxAttempts: null,
    createdAt: '',
    updatedAt: '',
  }
}

const vocabulary = part('p1', 'Vocabulary', 1)
const dialogues = part('p2', 'Dialogues', 2)

// A request that answers when `release` is called.
function gate(answer: () => Response) {
  let release: () => void = () => undefined
  const wait = new Promise<void>((resolve) => {
    release = resolve
  })
  return {
    route: async () => {
      await wait
      return answer()
    },
    release: () => act(() => release()),
  }
}

type Route = () => Response | Promise<Response>

function backend(routes: Record<string, Route>) {
  fetchMock.mockImplementation((url: string) => {
    const handler = routes[String(url).replace('/api/', '')]
    return Promise.resolve(
      handler ? handler() : json({ status: 500, code: 'INTERNAL_ERROR' }, 500),
    )
  })
}

const items = (id: string) => `teacher/courses/c1/lessons/l1/parts/${id}/items`

function hook(initial: Part[] | undefined, partBusy = () => false) {
  return renderHook(
    ({ parts }: { parts: Part[] | undefined }) =>
      useItems('c1', 'l1', parts, partBusy),
    { initialProps: { parts: initial } },
  )
}

function requests(id: string) {
  return fetchMock.mock.calls.filter(
    (call: unknown[]) => String(call[0]) === `/api/${items(id)}`,
  )
}

test('[web-content-items/R1-S5] A part whose items are loading is loading while another is ready', async () => {
  // given the items request of "Vocabulary" held and the one of "Dialogues" answered
  const held = gate(() => json([theory('i1', 1)]))
  backend({
    [items('p1')]: held.route,
    [items('p2')]: () => json([]),
  })

  // when the parts are known
  const { result, rerender } = hook(undefined)
  expect(result.current.of('p1')).toBeUndefined()
  rerender({ parts: [vocabulary, dialogues] })

  // then "Vocabulary" is loading, "Dialogues" is ready, and both were requested at once
  await waitFor(() => expect(result.current.of('p2')?.status).toBe('ready'))
  expect(result.current.of('p1')).toEqual({ status: 'loading' })
  expect(requests('p1')).toHaveLength(1)
  held.release()
  await waitFor(() => expect(result.current.of('p1')?.status).toBe('ready'))
})

test('[web-content-items/R1-S6] A part whose items failed shows failed and recovers on retry', async () => {
  // given the items request of "Vocabulary" failing and the one of "Dialogues" answering
  let recovered = false
  backend({
    [items('p1')]: () =>
      recovered
        ? json([theory('i1', 1)])
        : json({ status: 500, code: 'INTERNAL_ERROR' }, 500),
    [items('p2')]: () => json([]),
  })
  const { result } = hook([vocabulary, dialogues])
  await waitFor(() => expect(result.current.of('p1')?.status).toBe('failed'))
  expect(result.current.of('p2')).toEqual({ status: 'ready', items: [] })

  // when the backend recovers and the teacher retries
  recovered = true
  let loaded = false
  await act(async () => {
    loaded = await result.current.retry('p1')
  })

  // then the items are there and the other part was not requested again
  expect(loaded).toBe(true)
  expect(result.current.of('p1')).toMatchObject({
    status: 'ready',
    items: [{ id: 'i1' }],
  })
  expect(requests('p2')).toHaveLength(1)
})

test('[web-content-items/R1-S6] A retry keeps the failure shown while it runs and a failed retry stays failed', async () => {
  backend({ [items('p1')]: () => json({ status: 500 }, 500) })
  const { result } = hook([vocabulary])
  await waitFor(() => expect(result.current.of('p1')?.status).toBe('failed'))
  const held = gate(() => json({ status: 500 }, 500))
  backend({ [items('p1')]: held.route })

  let outcome: Promise<boolean> | undefined
  act(() => {
    outcome = result.current.retry('p1')
  })

  expect(result.current.of('p1')).toEqual({ status: 'failed', retrying: true })
  held.release()
  await act(async () => {
    expect(await outcome).toBe(false)
  })
  expect(result.current.of('p1')).toEqual({ status: 'failed' })
})

test('[web-content-items/R1-S32] A part created later is ready and empty with no items request', async () => {
  backend({ [items('p1')]: () => json([]) })
  const { result, rerender } = hook([vocabulary])
  await waitFor(() => expect(result.current.of('p1')?.status).toBe('ready'))

  // when a part is created and the parts list gains it
  const created = part('p9', 'Quiz', 2)
  act(() => result.current.placeEmpty(created.id))
  rerender({ parts: [vocabulary, created] })

  expect(result.current.of('p9')).toEqual({ status: 'ready', items: [] })
  expect(requests('p9')).toHaveLength(0)
})

test('[web-content-items/R1-S33] Renamed and moved parts keep their items with no new request', async () => {
  backend({
    [items('p1')]: () => json([theory('i1', 1)]),
    [items('p2')]: () => json([theory('i2', 1)]),
  })
  const { result, rerender } = hook([vocabulary, dialogues])
  await waitFor(() => expect(result.current.of('p2')?.status).toBe('ready'))

  // when "Dialogues" is renamed and moved first
  rerender({
    parts: [
      { ...dialogues, title: 'Talks', position: 1 },
      { ...vocabulary, position: 2 },
    ],
  })

  expect(requests('p1')).toHaveLength(1)
  expect(requests('p2')).toHaveLength(1)
  expect(result.current.of('p2')).toMatchObject({
    status: 'ready',
    items: [{ id: 'i2' }],
  })
  expect(result.current.partOfItem('i2')).toBe('p2')
})

test('[web-content-items/R1-S6] A late answer of an older request does not overwrite a newer one', async () => {
  // given a first request held and a retry that answers before it
  const late = gate(() => json([theory('old', 1)]))
  let calls = 0
  backend({
    [items('p1')]: () =>
      ++calls === 1 ? late.route() : json([theory('new', 1)]),
  })
  const { result } = hook([vocabulary])
  await waitFor(() => expect(calls).toBe(1))
  await act(async () => {
    await result.current.retry('p1')
  })
  expect(result.current.of('p1')).toMatchObject({ items: [{ id: 'new' }] })

  // when the first answers afterwards
  late.release()
  await act(async () => undefined)

  // then the newer answer stays
  expect(result.current.of('p1')).toMatchObject({ items: [{ id: 'new' }] })
})

test('[web-content-items/R3-S26] The one guard excludes item requests and part actions of each other', async () => {
  backend({ [items('p1')]: () => json([]) })
  let partHeld = false
  const { result } = hook([vocabulary], () => partHeld)
  await waitFor(() => expect(result.current.of('p1')?.status).toBe('ready'))

  // a part action holds the page: no item request may start
  partHeld = true
  expect(result.current.hold()).toBeUndefined()
  partHeld = false

  // an item request holds the page: a second one and the part actions see it busy
  const release = result.current.hold()
  expect(release).toBeDefined()
  expect(result.current.busy()).toBe(true)
  expect(result.current.hold()).toBeUndefined()
  expect(await result.current.retry('p1')).toBe(false)

  // once released the presses act again
  release?.()
  expect(result.current.busy()).toBe(false)
  expect(result.current.hold()).toBeDefined()
})

test('[web-content-items/R2-S28] A created item appended under the stale-list notice keeps the notice', async () => {
  // given "Vocabulary" with A, B, C whose reload after a move failed: the rows stay under
  // the notice "reloadFailed"
  let failing = false
  backend({
    [items('p1')]: () =>
      failing
        ? json({ status: 500, code: 'INTERNAL_ERROR' }, 500)
        : json([theory('a', 1), theory('b', 2), theory('c', 3)]),
  })
  const { result } = hook([vocabulary])
  await waitFor(() => expect(result.current.of('p1')?.status).toBe('ready'))
  failing = true
  await act(async () => {
    await result.current.reload('p1')
  })
  expect(result.current.of('p1')).toMatchObject({ notice: 'reloadFailed' })

  // when a created item D is appended
  act(() => result.current.append('p1', theory('d', 4)))

  // then the notice stays above the rows and D is the last row
  expect(result.current.of('p1')).toMatchObject({
    status: 'ready',
    notice: 'reloadFailed',
    items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
  })
})

test('[web-content-items/R1-S44] A created item appended under the notice of the gone item takes the notice away', async () => {
  // given "Vocabulary" with A and C listed under the notice "gone"
  backend({ [items('p1')]: () => json([theory('a', 1), theory('c', 3)]) })
  const { result } = hook([vocabulary])
  await waitFor(() => expect(result.current.of('p1')?.status).toBe('ready'))
  await act(async () => {
    await result.current.reload('p1', true)
  })
  expect(result.current.of('p1')).toMatchObject({ notice: 'gone' })

  // when a created item D is appended
  act(() => result.current.append('p1', theory('d', 4)))

  // then D is the last row and the notice is gone
  expect(result.current.of('p1')).toEqual({
    status: 'ready',
    items: [theory('a', 1), theory('c', 3), theory('d', 4)],
  })
})

test('A saved item replaces its row in place with no request, and a part without it is left as it is', async () => {
  // given "Vocabulary" with A, B, C and "Dialogues" empty, both loaded
  backend({
    [items('p1')]: () => json([theory('a', 1), theory('b', 2), theory('c', 3)]),
    [items('p2')]: () => json([]),
  })
  const { result } = hook([vocabulary, dialogues])
  await waitFor(() => expect(result.current.of('p1')?.status).toBe('ready'))
  await waitFor(() => expect(result.current.of('p2')?.status).toBe('ready'))
  const before = fetchMock.mock.calls.length
  const saved = {
    ...theory('b', 2),
    title: 'Greetings',
    payload: { text: 'Hello!' },
    version: 2,
  }

  // when the save answer of B is placed, and the same item is placed in "Dialogues"
  act(() => result.current.replaceItem('p1', saved))
  act(() => result.current.replaceItem('p2', saved))

  // then B keeps its place with the saved title, payload and version, the other rows and
  // "Dialogues" are unchanged, and nothing was requested
  expect(result.current.of('p1')).toMatchObject({
    status: 'ready',
    items: [{ id: 'a', version: 1 }, saved, { id: 'c', version: 1 }],
  })
  expect(result.current.of('p2')).toEqual({ status: 'ready', items: [] })
  expect(fetchMock.mock.calls.length).toBe(before)
})

test('The list after a conflict places its rows only when accepted, and a failure keeps the rows with no notice', async () => {
  // given "Vocabulary" with A and B loaded
  let answer: Route = () => json([theory('a', 1), theory('b', 2)])
  backend({ [items('p1')]: () => answer() })
  const { result } = hook([vocabulary])
  await waitFor(() => expect(result.current.of('p1')?.status).toBe('ready'))
  const fresh = { ...theory('b', 2), version: 2 }

  // when the list answers without A and the caller declines it
  answer = () => json([fresh])
  let declined: unknown
  await act(async () => {
    declined = await result.current.relist('p1', () => false)
  })

  // then the list is returned and the rows stay
  expect(declined).toEqual([fresh])
  expect(result.current.of('p1')).toMatchObject({
    items: [{ id: 'a' }, { id: 'b', version: 1 }],
  })

  // when the list answers 500, and then 404
  answer = () => json({ status: 500, code: 'INTERNAL_ERROR' }, 500)
  let failed: unknown
  await act(async () => {
    failed = await result.current.relist('p1', () => true)
  })
  answer = () => json({ status: 404, code: 'NOT_FOUND' }, 404)
  let notFound: unknown
  await act(async () => {
    notFound = await result.current.relist('p1', () => true)
  })

  // then each says how it failed, and the rows stay with no notice
  expect([failed, notFound]).toEqual(['failed', 'notFound'])
  expect(result.current.of('p1')).toEqual({
    status: 'ready',
    items: [theory('a', 1), theory('b', 2)],
  })

  // when the list answers and the caller accepts it
  answer = () => json([theory('a', 1), fresh])
  await act(async () => {
    await result.current.relist('p1', (list) => list.length === 2)
  })

  // then its rows are placed
  expect(result.current.of('p1')).toEqual({
    status: 'ready',
    items: [theory('a', 1), fresh],
  })
})
