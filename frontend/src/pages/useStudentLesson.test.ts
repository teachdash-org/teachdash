import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { getLesson, listAnswers } from '../api/studentLessons'
import type { StoredAnswer } from '../api/studentLessons'
import { useStudentLesson } from './useStudentLesson'

vi.mock('../api/studentLessons', () => ({
  getLesson: vi.fn(),
  listAnswers: vi.fn(),
}))
vi.mock('../api/studentCourses', () => ({
  listMyCourses: vi.fn(() => Promise.resolve([])),
}))

const lesson = { id: 'l', title: 'Lesson', parts: [] }

function entry(itemId: string, answer: string): StoredAnswer {
  return {
    itemId,
    result: 'unchecked',
    answer,
    submittedAt: null,
    itemChanged: false,
    locked: false,
    acceptedAnswers: null,
    marks: null,
    checkedAt: null,
    comment: null,
    commentedAt: null,
    previous: null,
  }
}

// An answers read that answers when the test says.
function heldRead() {
  let answer: (list: StoredAnswer[]) => void = () => {}
  vi.mocked(listAnswers).mockReturnValueOnce(
    new Promise((resolve) => (answer = resolve)),
  )
  return (list: StoredAnswer[]) => answer(list)
}

const refs = {
  titleRef: { current: null },
  retryRef: { current: null },
}

async function loadedLesson(first: StoredAnswer[]) {
  vi.mocked(listAnswers).mockResolvedValueOnce(first)
  const hook = renderHook(
    ({ identity }) => useStudentLesson('c', 'l', { ...refs, identity }),
    { initialProps: { identity: 'one' } },
  )
  await waitFor(() => expect(hook.result.current.loaded.status).toBe('ready'))
  const ready = () => {
    const { loaded } = hook.result.current
    if (loaded.status !== 'ready') throw new Error(loaded.status)
    return loaded
  }
  return { ...hook, ready }
}

const reread = (apply = vi.fn()) => ({
  signal: new AbortController().signal,
  stale: () => false,
  apply,
})

beforeEach(() => {
  vi.mocked(getLesson).mockResolvedValue(lesson)
  vi.mocked(listAnswers).mockReset()
})

test('a load sent before an own read keeps the newer answer of that item', async () => {
  const { result, ready } = await loadedLesson([entry('i1', 'first')])
  const answer = heldRead()
  let load: Promise<unknown> = Promise.resolve()
  act(() => {
    load = result.current.reload()
  })
  const own = entry('i1', 'own')
  act(() => {
    result.current.recordAnswer('i1', own, result.current.startRead())
  })

  await act(async () => {
    answer([entry('i1', 'older'), entry('i2', 'other')])
    await load
  })

  expect(ready().generation).toBe(1)
  expect(ready().answers.get('i1')).toBe(own)
  expect(ready().answers.get('i2')?.answer).toBe('other')
})

test('a page read sent before an own read leaves that item as it is', async () => {
  const { result, ready } = await loadedLesson([entry('i1', 'first')])
  const answer = heldRead()
  const apply = vi.fn()
  let read: Promise<unknown> = Promise.resolve()
  act(() => {
    read = result.current.refreshAnswers(reread(apply))
  })
  const own = entry('i1', 'own')
  act(() => {
    result.current.recordAnswer('i1', own, result.current.startRead())
  })

  await act(async () => {
    answer([])
    await read
  })

  expect(ready().answers.get('i1')).toBe(own)
  expect(ready().generation).toBe(0)
  // What the page announces from: the refused item shows no change.
  const [before, after, refused] = apply.mock.calls[0]
  expect(after.get('i1')).toBe(before.get('i1'))
  expect(after.get('i1').answer).toBe(own)
  expect(refused).toBe(true)
})

test('an own read sent before an applied page read is not taken', async () => {
  const { result, ready } = await loadedLesson([entry('i1', 'first')])
  const start = result.current.startRead()
  const newer = entry('i1', 'newer')
  vi.mocked(listAnswers).mockResolvedValueOnce([newer])
  await act(async () => {
    await result.current.refreshAnswers(reread())
  })

  act(() => {
    result.current.recordAnswer('i1', entry('i1', 'older'), start)
  })

  expect(ready().answers.get('i1')).toBe(newer)
})

test('a failed answers read writes nothing to the records', async () => {
  const { result, ready } = await loadedLesson([entry('i1', 'first')])
  const start = result.current.startRead()
  vi.mocked(listAnswers).mockRejectedValueOnce(new Error('offline'))
  await act(async () => {
    await result.current.reload()
  })
  expect(ready().answersFailed).toBe(true)

  const own = entry('i1', 'own')
  act(() => {
    result.current.recordAnswer('i1', own, start)
  })

  // A record written by the failed load would refuse this older read.
  expect(ready().answers.get('i1')).toBe(own)
})

test('an own read of an earlier identity writes nothing', async () => {
  const { result, rerender, ready } = await loadedLesson([entry('i1', 'one')])
  const { recordAnswer, startRead } = result.current
  const late = () => recordAnswer('i1', entry('i1', 'late'), startRead())
  const answer = heldRead()

  rerender({ identity: 'two' })
  act(late)
  expect(result.current.loaded.status).toBe('loading')

  await act(async () => answer([entry('i1', 'two')]))
  act(late)

  expect(ready().answers.get('i1')?.answer).toBe('two')
})
