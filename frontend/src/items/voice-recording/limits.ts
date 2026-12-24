import { isBlank } from '../isBlank'

// The limits of a voice recording item (item-voice-recording R1): the time limit in whole
// seconds and the longest text to read aloud. The prompt's and text's lengths are the
// backend's alone.
export const MIN_LIMIT = 1
export const MAX_LIMIT = 180
export const MAX_TEXT = 20000
export const DEFAULT_LIMIT = 60

// ASCII digits only (JS `[0-9]` is ASCII, so an Arabic-Indic or a full-width digit fails, as it
// does at the backend).
export const DIGITS = /^[0-9]+$/

// The value a typed time limit is emitted as (R1-S4, R1-S9), or `undefined` for a blank one (no
// key): the number the digits read as when every character is an ASCII digit (`007` is 7; a
// string of hundreds of digits is an imprecise number or `Infinity`, which the check refuses and
// Save never sends), the text as typed otherwise. Never trimmed.
export function emittedLimit(text: string): number | string | undefined {
  if (isBlank(text)) return undefined
  return DIGITS.test(text) ? Number(text) : text
}
