import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import type { PreviousReview } from '../api/previousReview'
import { setUiLanguage } from '../i18n'
import { EarlierCheck } from './EarlierCheck'

afterEach(async () => {
  cleanup()
  vi.unstubAllEnvs()
  await setUiLanguage('en')
})

const review = (over: Partial<PreviousReview> = {}): PreviousReview => ({
  result: 'wrong',
  checkedAt: '2026-12-21T09:30:00Z',
  comment: 'Say it slowly',
  commentedAt: '2026-12-22T18:00:00Z',
  answerSubmittedAt: '2026-12-20T08:00:00Z',
  ...over,
})

test('[web-student-content/R15-S2] The three dates are long dates in the browser time zone, with no time', () => {
  vi.stubEnv('TZ', 'Pacific/Auckland')
  const late = '2026-12-21T23:30:00Z'
  render(
    <EarlierCheck
      previous={review({
        answerSubmittedAt: late,
        checkedAt: late,
        commentedAt: late,
      })}
      audience="teacher"
    />,
  )
  const group = screen.getByRole('group', { name: 'Earlier check' })
  expect(screen.getByText('For the answer sent December 22, 2026')).toBeTruthy()
  expect(screen.getByText('Checked on December 22, 2026')).toBeTruthy()
  expect(screen.getByText('Comment from December 22, 2026')).toBeTruthy()
  expect(group.textContent).not.toMatch(/\d:\d\d/)
})

const long =
  `<b>bold</b> **x** https://example.com\n😀\n${'a'.repeat(60)}\n`.padEnd(
    2000,
    'Long comment.\n',
  )

test.each([['teacher' as const], ['student' as const]])(
  '[web-student-content/R15-S3] A long comment is kept whole as plain text for the %s',
  (audience) => {
    expect(long).toHaveLength(2000)
    render(
      <EarlierCheck previous={review({ comment: long })} audience={audience} />,
    )
    const group = screen.getByRole('group')
    const text = [...group.querySelectorAll('p')].at(-1)!
    expect(text.textContent).toBe(long)
    expect(text.children).toHaveLength(0)
    expect(group.querySelector('b, strong, a')).toBeNull()
    expect(group.querySelector('[lang]')).toBeNull()
    expect(group.hasAttribute('lang')).toBe(false)
  },
)

test.each([
  ['teacher' as const, 'Earlier check'],
  ['student' as const, 'Earlier check by your teacher'],
])(
  '[web-student-content/R15-S4] The block of the %s is a named group with no control, tab stop or announcement',
  (audience, name) => {
    render(<EarlierCheck previous={review()} audience={audience} />)
    const group = screen.getByRole('group', { name })
    expect(
      group.querySelectorAll(
        'a, button, input, textarea, select, h1, h2, h3, h4, h5, h6, [role="heading"], [tabindex], [aria-live], [role="status"], [role="alert"]',
      ),
    ).toHaveLength(0)
    expect(group.hasAttribute('tabindex')).toBe(false)
    expect(group.hasAttribute('aria-live')).toBe(false)
    const icons = group.querySelectorAll('svg')
    expect(icons).toHaveLength(1)
    expect(icons[0].getAttribute('aria-hidden')).toBe('true')
  },
)
