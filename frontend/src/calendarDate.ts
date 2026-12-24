// A calendar date (`YYYY-MM-DD`, such as a homework's due date): a day, not an instant, so it
// is the same day in every time zone.

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }
  const date = new Date(`${value}T00:00:00Z`)
  // Some engines roll "2026-02-30" over to March, so the day is compared back.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

export function formatCalendarDate(value: string, language: string) {
  return new Intl.DateTimeFormat(language, {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`))
}

// Whether the date is before today in the browser's time zone.
export function isBeforeToday(value: string, now = new Date()) {
  const pad = (part: number) => String(part).padStart(2, '0')
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  return value < today
}
