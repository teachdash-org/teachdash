import type { TFunction } from 'i18next'

// A length of time in words ("1 minute 30 seconds"), through the plural keys of the UI
// language; the minutes and the seconds that are zero are left out, and 0 reads "0 seconds".
// `upTo` takes the keys that follow "up to" («до»), which differ from the plain ones in Russian.
export function durationWords(
  totalSeconds: number,
  t: TFunction,
  upTo = false,
): string {
  const suffix = upTo ? 'UpTo' : ''
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  const parts: string[] = []
  if (minutes > 0) {
    parts.push(
      t(`items.voiceRecording.duration.minutes${suffix}`, { count: minutes }),
    )
  }
  if (seconds > 0 || minutes === 0) {
    parts.push(
      t(`items.voiceRecording.duration.seconds${suffix}`, { count: seconds }),
    )
  }
  return parts.join(' ')
}

// A recording format: the type given to `MediaRecorder` (with its codec), the base type and the
// extension of the File that is uploaded.
export type Format = {
  mime: string
  base: 'audio/webm' | 'audio/mp4'
  extension: 'webm' | 'mp4'
}

// The two formats tried, in this order (design.md D2): no other type, no bitrate.
const FORMATS: readonly Format[] = [
  { mime: 'audio/webm;codecs=opus', base: 'audio/webm', extension: 'webm' },
  { mime: 'audio/mp4', base: 'audio/mp4', extension: 'mp4' },
]

// The format this browser records in, or `null` when it cannot record: no `MediaRecorder`, no
// `getUserMedia`, or neither format supported. `isTypeSupported` is asked for the second
// format only when the first is not supported.
export function pickFormat(): Format | null {
  if (typeof globalThis.MediaRecorder === 'undefined') return null
  if (typeof navigator.mediaDevices?.getUserMedia !== 'function') return null
  const isSupported = globalThis.MediaRecorder.isTypeSupported
  if (typeof isSupported !== 'function') return null
  for (const format of FORMATS) {
    try {
      if (isSupported.call(globalThis.MediaRecorder, format.mime)) return format
    } catch {
      // A browser that throws for a type does not support it.
    }
  }
  return null
}

// Whole seconds as `m:ss` ("0:12", "1:00", "12:05").
export function clock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
