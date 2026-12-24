import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import styles from './Field.module.css'
import { TextInput } from './TextInput'

afterEach(cleanup)

// The additive props `inputMode`, `hint`, `autoCapitalize` and `autoCorrect`; the existing
// callers' output is checked by TextInput.test.tsx and the form tests, which stay unchanged.

const noop = () => {}

test('inputMode, autoCapitalize and autoCorrect reach the input, and are absent when not given', () => {
  const { rerender } = render(
    <TextInput label="Name" value="" onChange={noop} />,
  )
  const plain = screen.getByLabelText('Name')
  expect(plain.hasAttribute('inputmode')).toBe(false)
  expect(plain.hasAttribute('autocapitalize')).toBe(false)
  expect(plain.hasAttribute('autocorrect')).toBe(false)
  rerender(
    <TextInput
      label="Name"
      value=""
      onChange={noop}
      inputMode="decimal"
      autoCapitalize="off"
      autoCorrect="off"
    />,
  )
  const input = screen.getByLabelText('Name')
  expect(input.getAttribute('inputmode')).toBe('decimal')
  expect(input.getAttribute('autocapitalize')).toBe('off')
  expect(input.getAttribute('autocorrect')).toBe('off')
})

test('a hint is a muted line after the input that describes it', () => {
  render(<TextInput label="Tolerance" value="" onChange={noop} hint="Use 0." />)
  const input = screen.getByLabelText('Tolerance')
  const hint = screen.getByText('Use 0.')
  expect(hint.className).toBe(styles.hint)
  expect(input.getAttribute('aria-describedby')).toBe(hint.id)
  expect(input.hasAttribute('aria-invalid')).toBe(false)
  expect(input.parentElement?.compareDocumentPosition(hint)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  )
})

test('the hint and the message stand in one element after the input, the hint first, both describe the input', () => {
  render(
    <TextInput
      label="Tolerance"
      value=""
      onChange={noop}
      hint="Use 0."
      error="Enter a number."
      describedBy="other"
    />,
  )
  const input = screen.getByLabelText('Tolerance')
  const hint = screen.getByText('Use 0.')
  const message = screen.getByText('Enter a number.')
  const root = input.parentElement?.parentElement as HTMLElement
  const notes = hint.parentElement as HTMLElement
  expect(notes).toBe(message.parentElement)
  expect(notes.className).toBe(styles.notes)
  expect(notes.parentElement).toBe(root)
  // the root holds the label, the input row and the one notes element: three rows
  expect(root.children).toHaveLength(3)
  expect(root.lastElementChild).toBe(notes)
  expect(Array.from(notes.children)).toEqual([hint, message])
  expect(input.getAttribute('aria-describedby')).toBe(
    `${hint.id} ${message.id} other`,
  )
  expect(input.getAttribute('aria-invalid')).toBe('true')
})

test('without a hint the message stays a direct child of the field, as before', () => {
  render(<TextInput label="Name" value="" onChange={noop} error="Bad." />)
  const input = screen.getByLabelText('Name')
  const message = screen.getByText('Bad.')
  const root = input.parentElement?.parentElement as HTMLElement
  expect(message.parentElement).toBe(root)
  expect(root.querySelector(`.${styles.notes}`)).toBeNull()
  expect(input.getAttribute('aria-describedby')).toBe(message.id)
})

test('a date input takes its type and its latest date', () => {
  render(
    <TextInput
      label="Due date"
      type="date"
      max="9999-12-31"
      value="2026-12-31"
      onChange={() => {}}
    />,
  )
  const input = screen.getByLabelText<HTMLInputElement>('Due date')
  expect(input.type).toBe('date')
  expect(input.max).toBe('9999-12-31')
  expect(input.value).toBe('2026-12-31')
})
