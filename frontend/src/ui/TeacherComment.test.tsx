import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import '../i18n'
import { longDate } from '../test-dates'
import { TeacherComment } from './TeacherComment'

afterEach(cleanup)

test('[web-student-content/R6-S2] A comment shows a dated label and its text', () => {
  const { container } = render(
    <TeacherComment
      comment="Check the second gap"
      commentedAt="2026-12-22T12:00:00Z"
    />,
  )
  expect(
    screen.getByText(
      `Comment from your teacher on ${longDate('2026-12-22T12:00:00Z', 'en')}`,
    ),
  ).toBeTruthy()
  expect(screen.getByText('Check the second gap')).toBeTruthy()
  expect(container.querySelector('[role],[tabindex],a,button')).toBeNull()
})

test('[web-student-content/R6-S4] A comment without a date has the plain label', () => {
  render(<TeacherComment comment="Well done" commentedAt={null} />)
  expect(screen.getByText('Comment from your teacher')).toBeTruthy()
  expect(screen.getByText('Well done')).toBeTruthy()
})

test.each([null, undefined, '', '   \n ', 7])(
  '[web-student-content/R6-S5] The comment %j shows no box',
  (comment) => {
    const { container } = render(<TeacherComment comment={comment} />)
    expect(container.textContent).toBe('')
  },
)

test('[web-student-content/R6-S5] A malformed commentedAt leaves the date out', () => {
  render(<TeacherComment comment="Text" commentedAt="31.31.2026" />)
  expect(screen.getByText('Comment from your teacher')).toBeTruthy()
  expect(screen.getByText('Text')).toBeTruthy()
})

test('[web-student-content/R6-S7] The comment is plain text, never markup', () => {
  const text = '<b>bold</b> **x** https://example.com'
  const { container } = render(<TeacherComment comment={text} />)
  expect(screen.getByText(text)).toBeTruthy()
  expect(container.querySelector('b,a,strong')).toBeNull()
  expect(container.querySelector('[lang]')).toBeNull()
})
