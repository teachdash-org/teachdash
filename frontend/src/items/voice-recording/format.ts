import type { TFunction } from 'i18next'

// A length of time in words ("1 minute 30 seconds"), through the plural keys of the UI
// language; the minutes and the seconds that are zero are left out, and 0 reads "0 seconds".
export function durationWords(totalSeconds: number, t: TFunction): string {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  const parts: string[] = []
  if (minutes > 0) {
    parts.push(t('items.voiceRecording.duration.minutes', { count: minutes }))
  }
  if (seconds > 0 || minutes === 0) {
    parts.push(t('items.voiceRecording.duration.seconds', { count: seconds }))
  }
  return parts.join(' ')
}
