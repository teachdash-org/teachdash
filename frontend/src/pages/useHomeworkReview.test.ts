import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useHomeworkReview } from './useHomeworkReview'

// The re-read contract the writes of the homework page rest on.

const fetchMock = vi.fn()

beforeEach(() => vi.stubGlobal('fetch', fetchMock))
afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

const homework = (title: string) => () =>
  Response.json({
    id: 'h1',
    title,
    instruction: null,
    dueDate: null,
    status: 'on review',
    createdAt: '2026-12-03T10:00:00Z',
    reviewComment: null,
    reviewCommentAt: null,
    items: [],
  })

const failed = (status: number) => () =>
  Response.json({ status, code: 'X' }, { status })

// The homework answers as the test says, one call at a time; the course always answers.
function backend() {
  const reads: ((answer: () => Response) => void)[] = []
  fetchMock.mockImplementation((url: string) =>
    url.endsWith('/courses/c1')
      ? Promise.resolve(
          Response.json({
            id: 'c1',
            title: 'English B1',
            instructionLanguage: 'en',
            targetLanguage: null,
          }),
        )
      : new Promise<Response>((resolve) =>
          reads.push((answer) => resolve(answer())),
        ),
  )
  return reads
}

async function open(beforeApply?: () => void) {
  const reads = backend()
  const view = renderHook(() =>
    useHomeworkReview('c1', 's1', 'h1', beforeApply),
  )
  await act(async () => reads[0](homework('Week 1')))
  await waitFor(() => expect(view.result.current.page).toBe('ready'))
  return { reads, view }
}

test('[web-homework/R7-S13] A re-read never shows loading, and only the newest read is applied', async () => {
  const applied = vi.fn()
  const { reads, view } = await open(applied)
  const outcomes: string[] = []

  await act(async () => {
    void view.result.current.reread().then((outcome) => outcomes.push(outcome))
    void view.result.current.reread().then((outcome) => outcomes.push(outcome))
  })
  expect(view.result.current.page).toBe('ready')
  await act(async () => reads[2](homework('Newest')))
  await act(async () => reads[1](homework('Older')))

  expect(view.result.current.homework?.title).toBe('Newest')
  expect(applied).toHaveBeenCalledTimes(1)
  expect(outcomes).toEqual(['ok', 'ok'])
})

test('[web-homework/R7-S8] A re-read answered 404 turns the page not found; another failure keeps it', async () => {
  const { reads, view } = await open()
  let outcome: Promise<string> = Promise.resolve('')

  await act(async () => {
    outcome = view.result.current.reread()
  })
  await act(async () => reads[1](failed(500)))
  expect(await outcome).toBe('failed')
  expect(view.result.current.homework?.title).toBe('Week 1')

  await act(async () => {
    outcome = view.result.current.reread()
  })
  await act(async () => reads[2](failed(404)))
  expect(await outcome).toBe('notFound')
  expect(view.result.current.page).toBe('notFound')
  expect(view.result.current.homework).toBeUndefined()
  expect(view.result.current.focus).toBeDefined()
})
