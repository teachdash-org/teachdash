import { MAX_SCRIPT_LENGTH } from './limits'

// The check and the messages of the Audio Editor (web-item-audio R2): one mapper for the errors
// of the registered check and for a backend 400 (design.md decision 5).

export type Message = { key: string; values: Record<string, string> }

export type Placed = {
  mediaId?: Message
  script?: Message
  scriptHidden?: Message
}

// The code the check finds: no file yet. The length of the script is the server's to check.
export function audioErrors(mediaId: string): Record<string, string[]> | null {
  return mediaId === '' ? { 'payload.mediaId': ['REQUIRED'] } : null
}

const KEY = 'items.audio.errors.'

// The codes each control has a text of its own for; any other code uses `fieldErrors`. The
// checkbox has none of its own.
const OWN: Record<keyof Placed, { codes: readonly string[]; max?: number }> = {
  mediaId: { codes: ['REQUIRED', 'INVALID_FORMAT'] },
  script: { codes: ['TOO_LONG'], max: MAX_SCRIPT_LENGTH },
  scriptHidden: { codes: [] },
}

function messageOf(field: keyof Placed, codes: readonly string[]): Message {
  const { codes: ownCodes, max } = OWN[field]
  const code = ownCodes.find((each) => codes.includes(each)) ?? codes[0]
  return ownCodes.includes(code)
    ? { key: `${KEY}${field}.${code}`, values: { max: String(max) } }
    : { key: `fieldErrors.${code}`, values: {} }
}

// The messages for `errors` (backend paths to codes). A path the Editor cannot place, or a code
// with no codes, gives no message, so the footer banner says it.
export function audioMessages(
  errors: Readonly<Record<string, readonly string[]>>,
): Placed {
  const placed: Placed = {}
  for (const field of ['mediaId', 'script', 'scriptHidden'] as const) {
    const codes = errors[`payload.${field}`]
    if (codes !== undefined && codes.length > 0) {
      placed[field] = messageOf(field, codes)
    }
  }
  return placed
}
