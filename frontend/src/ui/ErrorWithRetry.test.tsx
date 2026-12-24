import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import '../i18n'
import en from '../i18n/en.json'
import { ErrorWithRetry } from './ErrorWithRetry'

afterEach(cleanup)

test('[web-student-teachers/R1-S4] A mouse press is cancelled only while the retry is pending', () => {
  const onRetry = vi.fn()
  const view = render(
    <ErrorWithRetry message="x" retryVariant="secondary" onRetry={onRetry} />,
  )
  const button = screen.getByRole('button', { name: en.ui.tryAgain })
  // not cancelled while idle: Chromium focuses the pressed button itself
  expect(fireEvent.mouseDown(button)).toBe(true)

  view.rerender(
    <ErrorWithRetry
      message="x"
      retryVariant="secondary"
      busy
      onRetry={onRetry}
    />,
  )
  // cancelled while pending, so WebKit does not take focus off the button
  expect(fireEvent.mouseDown(button)).toBe(false)
  fireEvent.click(button)
  expect(onRetry).not.toHaveBeenCalled()
})

test('[web-student-teachers/R1-S4] A press from nowhere takes focus to the button before the retry starts', () => {
  let focused: Element | null = null
  render(
    <ErrorWithRetry
      message="x"
      retryVariant="secondary"
      onRetry={() => {
        focused = document.activeElement
      }}
    />,
  )
  const button = screen.getByRole('button', { name: en.ui.tryAgain })
  // Safari does not focus a clicked button, and fireEvent does not either
  expect(document.activeElement).toBe(document.body)
  fireEvent.click(button)
  expect(focused).toBe(button)
})

test('[web-student-teachers/R1-S4] A press leaves focus on a heading outside the error', () => {
  const onRetry = vi.fn()
  render(
    <>
      <h1 tabIndex={-1}>Title</h1>
      <ErrorWithRetry message="x" retryVariant="secondary" onRetry={onRetry} />
    </>,
  )
  const heading = screen.getByRole('heading')
  heading.focus()
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  expect(onRetry).toHaveBeenCalledOnce()
  expect(document.activeElement).toBe(heading)
})

test('[web-item-voice-recording/R2-S12] A disabled retry is natively disabled and ignores presses', () => {
  const onRetry = vi.fn()
  render(<ErrorWithRetry message="x" disabled onRetry={onRetry} />)
  const button = screen.getByRole('button', {
    name: en.ui.tryAgain,
  }) as HTMLButtonElement
  expect(button.disabled).toBe(true)
  fireEvent.click(button)
  expect(onRetry).not.toHaveBeenCalled()
})
