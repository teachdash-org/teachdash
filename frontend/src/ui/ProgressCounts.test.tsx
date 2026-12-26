import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, test } from 'vitest'
import i18n from '../i18n'
import { ProgressCounts } from './ProgressCounts'
import { ShortLinkList, ShortLinkStatusRow } from './ShortLinkList'

afterEach(cleanup)

const words = {
  correct: 'Correct',
  wrong: 'Not correct',
  unchecked: 'Waiting for the teacher',
  unanswered: 'Not answered',
}

test('The items come in the order correct, not correct, waiting, not answered', () => {
  render(
    <ProgressCounts
      counts={{ correct: 2, wrong: 1, unchecked: 4, unanswered: 3 }}
      words={words}
    />,
  )

  const items = within(screen.getByRole('list')).getAllByRole('listitem')
  expect(items.map((item) => item.textContent)).toEqual([
    'Correct 2',
    'Not correct 1',
    'Waiting for the teacher 4',
    'Not answered 3',
  ])
})

test('A zero count is shown with its word', () => {
  render(
    <ProgressCounts
      counts={{ correct: 2, wrong: 0, unchecked: 0, unanswered: 0 }}
      words={words}
    />,
  )

  expect(screen.getAllByRole('listitem')).toHaveLength(4)
  expect(screen.getByText('Not correct').closest('li')!.textContent).toBe(
    'Not correct 0',
  )
})

test('Every item has a word and a number as text and a decorative icon of its own shape', () => {
  const { container } = render(
    <ProgressCounts
      counts={{ correct: 1, wrong: 1, unchecked: 1, unanswered: 1 }}
      words={words}
    />,
  )

  const svgs = [...container.querySelectorAll('li svg')]
  expect(svgs).toHaveLength(4)
  for (const svg of svgs) expect(svg.getAttribute('aria-hidden')).toBe('true')
  // the shapes differ, so the items are told apart without colour
  expect(new Set(svgs.map((svg) => svg.innerHTML)).size).toBe(4)
  for (const item of screen.getAllByRole('listitem')) {
    expect(item.textContent).toMatch(/^\D+ \d+$/)
  }
})

test('Numbers are formatted by the UI language and the total list is named by its label', () => {
  render(
    <>
      <p id="total">Total</p>
      <ProgressCounts
        counts={{ correct: 1234, wrong: 0, unchecked: 0, unanswered: 0 }}
        words={words}
        size="base"
        labelledBy="total"
      />
    </>,
  )

  expect(screen.getByRole('list', { name: 'Total' })).toBeTruthy()
  expect(screen.getByText('Correct').closest('li')!.textContent).toBe(
    'Correct 1,234',
  )
})

test('A status row with counts keeps the link name and shows the counts in the same item', () => {
  render(
    <MemoryRouter>
      <ShortLinkList label="Lessons">
        <ShortLinkStatusRow
          to="/lesson/1"
          state="Open"
          counts={
            <ProgressCounts
              counts={{ correct: 2, wrong: 0, unchecked: 0, unanswered: 0 }}
              words={words}
            />
          }
        >
          Greetings
        </ShortLinkStatusRow>
        <ShortLinkStatusRow icon="lock" muted state="Closed">
          Numbers
        </ShortLinkStatusRow>
      </ShortLinkList>
    </MemoryRouter>,
  )

  const link = screen.getByRole('link', { name: 'Greetings Open' })
  const item = link.closest('li')!
  expect(link.contains(screen.getByText('Correct'))).toBe(false)
  expect(within(item).getAllByRole('listitem')).toHaveLength(4)
  expect(
    within(screen.getByText('Numbers').closest('li')!).queryByRole('list'),
  ).toBeNull()
})

test('A count of a thousand or more is grouped by the Russian rules in Russian', async () => {
  await i18n.changeLanguage('ru')
  try {
    render(
      <ProgressCounts
        counts={{ correct: 1234, wrong: 0, unchecked: 0, unanswered: 0 }}
        words={words}
      />,
    )

    // a no-break space between the groups, not the comma of English
    expect(screen.getByText('Correct').closest('li')!.textContent).toMatch(
      /^Correct 1[\u00a0\u202f]234$/,
    )
  } finally {
    await i18n.changeLanguage('en')
  }
})

test('A list of counts to show keeps the fixed order and needs only their words', () => {
  render(
    <ProgressCounts
      counts={{ correct: 2, wrong: 0, unchecked: 1, unanswered: 5 }}
      words={{
        correct: 'Correct',
        wrong: 'Not correct',
        unchecked: 'To check',
      }}
      show={['unchecked', 'correct', 'wrong']}
    />,
  )

  const items = screen.getAllByRole('listitem')
  expect(items.map((item) => item.textContent)).toEqual([
    'Correct 2',
    'Not correct 0',
    'To check 1',
  ])
})
