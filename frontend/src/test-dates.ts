// The long date the UI shows for an instant, in the machine's own time zone, so a date test
// holds in any zone. The zone is read from the runtime, as the product reads it.
export function longDate(iso: string, language: string): string {
  return new Intl.DateTimeFormat(language, {
    dateStyle: 'long',
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }).format(new Date(iso))
}
