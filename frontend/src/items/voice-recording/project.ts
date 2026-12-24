import { isBlank } from '../isBlank'
import { firstLine } from '../text'
import { MAX_LIMIT, MIN_LIMIT } from './limits'

// The payload of a voice recording item as the Editor holds it.
export type VoiceRecordingPayload = {
  prompt?: unknown
  text?: unknown
  timeLimitSeconds?: unknown
}

// The content of a voice recording item for a student (item-voice-recording R1): the prompt,
// the text to read aloud and the time limit, the last two only when usable.
export type VoiceRecordingContent = {
  prompt: string
  text?: string
  timeLimitSeconds?: number
}

const objectOf = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}

const promptOf = (value: unknown): string =>
  typeof value === 'string' ? value : ''

// Total over `null` and unknown shapes, never throwing: `text` only when it is a non-blank
// string (as written, never trimmed), `timeLimitSeconds` only when it is a JSON integer from 1
// to 180.
export function project(payload: unknown): VoiceRecordingContent {
  const fields = objectOf(payload)
  const { text, timeLimitSeconds } = fields
  return {
    prompt: promptOf(fields.prompt),
    ...(typeof text === 'string' && !isBlank(text) ? { text } : {}),
    ...(typeof timeLimitSeconds === 'number' &&
    Number.isInteger(timeLimitSeconds) &&
    timeLimitSeconds >= MIN_LIMIT &&
    timeLimitSeconds <= MAX_LIMIT
      ? { timeLimitSeconds }
      : {}),
  }
}

// The row's text: the first non-blank line of the prompt as written (no Markdown); empty for a
// blank or non-string prompt and for `null`.
export const outlineText = (payload: unknown): string =>
  firstLine(promptOf(objectOf(payload).prompt))
