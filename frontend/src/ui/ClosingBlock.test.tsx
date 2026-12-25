import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import '../i18n'
import { ClosingBlock } from './ClosingBlock'

afterEach(cleanup)

test('[web-homework/R9-S14] A held closing button ignores the press', () => {
  const chosen = vi.fn()
  const block = (held: boolean) => (
    <ClosingBlock
      open
      done={1}
      total={2}
      held={held}
      onChoose={chosen}
      onFocusLost={() => {}}
    />
  )
  const view = render(block(true))
  const pressed = screen.getByRole('button', {
    name: 'Send back to the student',
  })
  fireEvent.click(pressed)
  expect(chosen).not.toHaveBeenCalled()

  view.rerender(block(false))
  fireEvent.click(pressed)
  expect(chosen).toHaveBeenCalledExactlyOnceWith('return', pressed)
  expect(document.activeElement).toBe(pressed)
})
