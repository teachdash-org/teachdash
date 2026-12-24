// A date string as a long date in the browser's time zone, as the course page shows dates.
// An invalid string gives undefined, so the caller shows its text without a date.
export function formatLongDate(
  value: unknown,
  language: string | undefined,
): string | undefined {
  if (typeof value !== 'string' || value === '') return undefined
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return undefined
  return new Intl.DateTimeFormat(language, { dateStyle: 'long' }).format(date)
}
