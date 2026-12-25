import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { HomeworkLayout } from './HomeworkLayout'

const original = Element.prototype.scrollIntoView

afterEach(() => {
  cleanup()
  Element.prototype.scrollIntoView = original
})

test('a field focused by key is scrolled into the clear, one focused by a press is not', () => {
  const scroll = vi.fn()
  Element.prototype.scrollIntoView = scroll
  render(
    <HomeworkLayout head={null}>
      <input aria-label="Field" />
    </HomeworkLayout>,
  )
  const field = screen.getByRole('textbox')

  fireEvent.focus(field)
  expect(scroll).toHaveBeenCalledWith({ block: 'nearest' })

  // a press gives focus before its click
  scroll.mockClear()
  fireEvent.pointerDown(field)
  fireEvent.focus(field)
  expect(scroll).not.toHaveBeenCalled()

  // and the next key ends a press that had no click
  fireEvent.keyDown(document.body, { key: 'Tab' })
  fireEvent.focus(field)
  expect(scroll).toHaveBeenCalledTimes(1)
})

test.each([
  ['the window', () => fireEvent.blur(window)],
  [
    'the tab',
    () => {
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
      fireEvent(document, new Event('visibilitychange'))
      vi.restoreAllMocks()
    },
  ],
])(
  'a field that gets the focus back with %s is not scrolled to',
  (_, leave) => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    render(
      <HomeworkLayout head={null}>
        <input aria-label="Field" />
      </HomeworkLayout>,
    )
    const field = screen.getByRole('textbox')
    act(() => field.focus())
    scroll.mockClear()

    leave()
    fireEvent.focus(field)
    expect(scroll).not.toHaveBeenCalled()

    // only that return: the next focus reveals the field again
    fireEvent.focus(field)
    expect(scroll).toHaveBeenCalledTimes(1)
  },
)
