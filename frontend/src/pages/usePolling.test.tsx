import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { usePolling } from './usePolling'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

// The read here has no guard of its own, so only the hook keeps it from being called.
test.each([
  ['between two reads', false],
  ['while a read is running', true],
])(
  '[web-import/R2-S9] after the unmount %s, no timer is left and nothing is read',
  async (_case, running) => {
    let answer: () => void = () => undefined
    const read = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          answer = resolve
        }),
    )
    const view = renderHook(() => usePolling(true, read))
    await act(() => vi.advanceTimersByTimeAsync(3000))
    expect(read).toHaveBeenCalledTimes(1)
    if (!running) await act(async () => answer())

    view.unmount()
    await act(async () => answer())

    expect(vi.getTimerCount()).toBe(0)
    document.dispatchEvent(new Event('visibilitychange'))
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    expect(read).toHaveBeenCalledTimes(1)
  },
)

test('[web-import/R2-S9] a tab hidden and shown during a read starts no second one', async () => {
  let hidden = false
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  let answer: () => void = () => undefined
  const read = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        answer = resolve
      }),
  )
  renderHook(() => usePolling(true, read))
  await act(() => vi.advanceTimersByTimeAsync(3000))

  hidden = true
  document.dispatchEvent(new Event('visibilitychange'))
  hidden = false
  document.dispatchEvent(new Event('visibilitychange'))
  await act(() => vi.advanceTimersByTimeAsync(10_000))
  expect(read).toHaveBeenCalledTimes(1)

  await act(async () => answer())
  await act(() => vi.advanceTimersByTimeAsync(3000))
  expect(read).toHaveBeenCalledTimes(2)
})

const answered = () => vi.fn(() => Promise.resolve())

function pendingRead() {
  const state: { answer: () => void } = { answer: () => undefined }
  const read = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        state.answer = resolve
      }),
  )
  return { read, state }
}

const focusWindow = () =>
  act(async () => window.dispatchEvent(new Event('focus')))

test('with no options the first read is after 3 s and focus reads nothing', async () => {
  const read = answered()
  renderHook(() => usePolling(true, read))
  await focusWindow()
  expect(read).not.toHaveBeenCalled()

  await act(() => vi.advanceTimersByTimeAsync(2999))
  expect(read).not.toHaveBeenCalled()
  await act(() => vi.advanceTimersByTimeAsync(1))
  expect(read).toHaveBeenCalledTimes(1)

  await focusWindow()
  expect(read).toHaveBeenCalledTimes(1)
})

test('with `now` it reads at the mount, then 15 s after the answer, not after the send', async () => {
  const { read, state } = pendingRead()
  renderHook(() => usePolling(true, read, { intervalMs: 15000, now: true }))
  expect(read).toHaveBeenCalledTimes(1)

  await act(() => vi.advanceTimersByTimeAsync(20_000))
  await act(async () => state.answer())
  await act(() => vi.advanceTimersByTimeAsync(14_999))
  expect(read).toHaveBeenCalledTimes(1)
  await act(() => vi.advanceTimersByTimeAsync(1))
  expect(read).toHaveBeenCalledTimes(2)
})

test('with `now` a window focus reads at once, and not after the unmount', async () => {
  const read = answered()
  const view = renderHook(() =>
    usePolling(true, read, { intervalMs: 15000, now: true }),
  )
  await act(() => vi.advanceTimersByTimeAsync(1000))
  expect(read).toHaveBeenCalledTimes(1)

  await focusWindow()
  expect(read).toHaveBeenCalledTimes(2)

  view.unmount()
  await focusWindow()
  expect(read).toHaveBeenCalledTimes(2)
})

test('with `now` nothing is read while the tab is hidden, at the mount or on focus', async () => {
  let hidden = true
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  const read = answered()
  renderHook(() => usePolling(true, read, { intervalMs: 15000, now: true }))
  expect(read).not.toHaveBeenCalled()
  await focusWindow()
  await act(() => vi.advanceTimersByTimeAsync(60_000))
  expect(read).not.toHaveBeenCalled()

  hidden = false
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  expect(read).toHaveBeenCalledTimes(1)
})

test('with `now` a focus, a return to the tab and the interval start no second read while one runs', async () => {
  const { read } = pendingRead()
  renderHook(() => usePolling(true, read, { intervalMs: 15000, now: true }))

  await focusWindow()
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  await act(() => vi.advanceTimersByTimeAsync(60_000))

  expect(read).toHaveBeenCalledTimes(1)
})
