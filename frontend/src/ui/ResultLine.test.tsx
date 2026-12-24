import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import '../i18n'
import en from '../i18n/en.json'
import { longDate } from '../test-dates'
import { ResultLine } from './ResultLine'

afterEach(cleanup)

test.each([
  ['correct', en.studentLesson.result.correct, 'success-text'],
  ['wrong', en.studentLesson.result.wrong, 'danger-text'],
  ['unchecked', en.studentLesson.result.unchecked, 'neutral-text'],
])('The result %s is an icon and its word', (result, word) => {
  // when
  const { container } = render(<ResultLine result={result} />)

  // then the word and a decorative icon, so colour is never the only carrier
  expect(screen.getByText(word)).toBeTruthy()
  expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
    'true',
  )
})

test('An unknown result shows no line', () => {
  const { container } = render(<ResultLine result="surprising" />)
  expect(container.textContent).toBe('')
})

const checked = '2026-12-21T12:00:00Z'

test.each(['correct', 'wrong'])(
  '[web-student-content/R6-S1] A checked %s result shows the dated verdict line once',
  (result) => {
    const { container } = render(
      <ResultLine result={result} checkedAt={checked} />,
    )
    const line = screen.getByText(
      `Checked by your teacher on ${longDate(checked, 'en')}`,
    )
    expect(line.tagName).toBe('P')
    expect(line.textContent).not.toMatch(/Correct|Not correct/)
    expect(
      screen.getAllByText(
        result === 'correct'
          ? en.studentLesson.result.correct
          : en.studentLesson.result.wrong,
      ),
    ).toHaveLength(1)
    expect(container.querySelector('[role]')).toBeNull()
  },
)

test('[web-student-content/R6-S5] An invalid checkedAt shows the line without a date', () => {
  render(<ResultLine result="wrong" checkedAt="not a date" />)
  expect(screen.getByText('Checked by your teacher')).toBeTruthy()
})

test.each([
  ['correct', null],
  ['unchecked', checked],
  ['wrong', ''],
  ['wrong', 5],
  ['wrong', undefined],
  ['other', checked],
])(
  '[web-student-content/R6-S3] The result %s with checkedAt %j shows no verdict line',
  (result, checkedAt) => {
    const { container } = render(
      <ResultLine result={result} checkedAt={checkedAt} />,
    )
    expect(container.textContent).not.toMatch(/Checked by your teacher/)
    if (result === 'other') expect(container.textContent).toBe('')
    if (result === 'unchecked')
      expect(screen.getByText(en.studentLesson.result.unchecked)).toBeTruthy()
  },
)
