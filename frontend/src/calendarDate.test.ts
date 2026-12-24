import { afterEach, expect, test, vi } from 'vitest'
import {
  formatCalendarDate,
  isBeforeToday,
  isCalendarDate,
} from './calendarDate'

afterEach(() => {
  vi.unstubAllEnvs()
})

test.each([
  ['2026-03-20', true],
  ['2028-02-29', true],
  ['2026-02-29', false],
  ['2026-02-30', false],
  ['2026-13-01', false],
  ['2026-3-5', false],
  ['20.03.2026', false],
  ['2026-03-20T00:00:00Z', false],
  ['', false],
])('isCalendarDate(%j) is %s', (value, expected) => {
  expect(isCalendarDate(value)).toBe(expected)
})

test('a calendar date keeps its day west and east of UTC', () => {
  for (const zone of ['America/New_York', 'Pacific/Auckland']) {
    vi.stubEnv('TZ', zone)
    expect(formatCalendarDate('2026-03-20', 'en'), zone).toBe('March 20, 2026')
  }
})

test('today is the day of the browser zone, not the UTC day', () => {
  const now = new Date('2026-03-21T02:00:00Z')
  vi.stubEnv('TZ', 'America/New_York')
  expect(isBeforeToday('2026-03-20', now)).toBe(false)
  expect(isBeforeToday('2026-03-19', now)).toBe(true)
  vi.stubEnv('TZ', 'UTC')
  expect(isBeforeToday('2026-03-20', now)).toBe(true)
  expect(isBeforeToday('2026-03-21', now)).toBe(false)
})
