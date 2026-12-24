import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Choice, ChoiceInput } from './Choice'

afterEach(() => {
  cleanup()
})

test('A click on the label text changes the input once and the name is the visible text', () => {
  const onChange = vi.fn()
  render(
    <Choice type="checkbox" checked={false} onChange={onChange}>
      Several answers are correct
    </Choice>,
  )
  const box = screen.getByRole('checkbox', {
    name: 'Several answers are correct',
  })
  fireEvent.click(screen.getByText('Several answers are correct'))
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenCalledWith(true)
  expect(box.closest('label')).not.toBeNull()
})

test('With no text the name comes from aria-label and a radio shows its checked state and group', () => {
  render(
    <>
      <Choice
        type="radio"
        name="q"
        checked
        onChange={() => {}}
        ariaLabel="Question 1, option 1 is correct"
      />
      <Choice
        type="radio"
        name="q"
        checked={false}
        onChange={() => {}}
        ariaLabel="Question 1, option 2 is correct"
      />
    </>,
  )
  const first = screen.getByRole('radio', {
    name: 'Question 1, option 1 is correct',
  }) as HTMLInputElement
  const second = screen.getByRole('radio', {
    name: 'Question 1, option 2 is correct',
  }) as HTMLInputElement
  expect(first.checked).toBe(true)
  expect(second.checked).toBe(false)
  expect(first.name).toBe('q')
  expect(second.name).toBe('q')
  expect(first.closest('label')?.textContent).toBe('')
})

test('The bare form is the input alone, with no label and no inline style', () => {
  const onChange = vi.fn()
  const { container } = render(
    <ChoiceInput type="radio" checked={false} onChange={onChange} />,
  )
  expect(container.querySelector('label')).toBeNull()
  const input = container.querySelector('input')!
  fireEvent.click(input)
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(container.querySelector('[style]')).toBeNull()
})

test('No element of the labelled form carries an inline style', () => {
  const { container } = render(
    <Choice type="checkbox" checked onChange={() => {}} lang="ru">
      Верный
    </Choice>,
  )
  expect(container.querySelector('[style]')).toBeNull()
  expect(container.querySelector('[lang="ru"]')?.textContent).toBe('Верный')
})

test('A disabled bare checkbox is natively disabled, and an enabled one is not', () => {
  render(
    <>
      <ChoiceInput
        type="checkbox"
        checked={false}
        disabled
        onChange={() => {}}
        ariaLabel="Off"
      />
      <ChoiceInput
        type="checkbox"
        checked={false}
        onChange={() => {}}
        ariaLabel="On"
      />
    </>,
  )
  expect(screen.getByRole('checkbox', { name: 'Off' })).toHaveProperty(
    'disabled',
    true,
  )
  expect(screen.getByRole('checkbox', { name: 'On' })).toHaveProperty(
    'disabled',
    false,
  )
})
