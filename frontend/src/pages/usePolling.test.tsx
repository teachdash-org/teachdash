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
