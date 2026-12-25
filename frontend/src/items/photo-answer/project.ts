import { firstLine } from '../text'
import { MAX_PHOTOS, MIN_PHOTOS } from './limits'

// The payload of a photo answer item as the Editor holds it.
export type PhotoAnswerPayload = {
  prompt?: unknown
  maxPhotos?: unknown
}

// The content of a photo answer item for a student (item-photo-answer R1): the prompt and the
// most photos a student may send, the last only when usable.
export type PhotoAnswerContent = {
  prompt: string
  maxPhotos?: number
}

const objectOf = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}

const promptOf = (value: unknown): string =>
  typeof value === 'string' ? value : ''

// Total over `null` and unknown shapes, never throwing: the prompt as written (never trimmed),
// `maxPhotos` only when it is a JSON integer from 1 to 5.
export function project(payload: unknown): PhotoAnswerContent {
  const fields = objectOf(payload)
  const { maxPhotos } = fields
  return {
    prompt: promptOf(fields.prompt),
    ...(typeof maxPhotos === 'number' &&
    Number.isInteger(maxPhotos) &&
    maxPhotos >= MIN_PHOTOS &&
    maxPhotos <= MAX_PHOTOS
      ? { maxPhotos }
      : {}),
  }
}

// The row's text: the first non-blank line of the prompt as written (no Markdown); empty for a
// blank or non-string prompt and for `null`.
export const outlineText = (payload: unknown): string =>
  firstLine(promptOf(objectOf(payload).prompt))
