import { isBlank } from '../isBlank'
import { DIGITS, MAX_LIMIT, MAX_TEXT, MIN_LIMIT } from './limits'

// The check and the messages of the Voice recording Editor (web-item-voice-recording R1-S5,
// R1-S6): one mapper for the errors of the registered check and for a backend 400, built once,
// when the errors arrive, from the snapshot the Editor took when Save was pressed.

// What Save would send, as the three field texts as typed.
export type Snapshot = { prompt: string; text: string; limit: string }

export type Message = { key: string; values: Record<string, number> }

// The message of each field; a field with none has no entry.
export type Placed = { prompt?: Message; text?: Message; limit?: Message }

const PROMPT = 'payload.prompt'
const TEXT = 'payload.text'
const LIMIT = 'payload.timeLimitSeconds'

// The codes the registered check finds in the payload Save would send, under the backend's
// paths: a blank prompt (the shared `isBlank`) is `REQUIRED`; a blank time limit is `REQUIRED`;
// a limit of ASCII digits only outside 1 to 180 is `INVALID_FORMAT`; any other text that is not
// blank (spaces, a sign, a point, an exponent, non-ASCII digits; never trimmed) is
// `INVALID_TYPE`. Lengths are the backend's. `null` when nothing is found.
export function voiceRecordingErrors(
  snapshot: Snapshot,
): Record<string, string[]> | null {
  const found: Record<string, string[]> = {}
  if (isBlank(snapshot.prompt)) found[PROMPT] = ['REQUIRED']
  const { limit } = snapshot
  if (isBlank(limit)) found[LIMIT] = ['REQUIRED']
  else if (!DIGITS.test(limit)) found[LIMIT] = ['INVALID_TYPE']
  else {
    const value = Number(limit)
    if (!(value >= MIN_LIMIT && value <= MAX_LIMIT)) {
      found[LIMIT] = ['INVALID_FORMAT']
    }
  }
  return Object.keys(found).length > 0 ? found : null
}

const KEY = 'items.voiceRecording.errors.'

const generic = (code: string): Message => ({
  key: `fieldErrors.${code}`,
  values: {},
})

// The messages for `errors` (backend paths to codes): one for each of the three paths, from
// the first code of the path. A path no field shows (the bare `payload`, `payload.extra`) gives
// none, so the footer banner says it.
export function voiceRecordingMessages(
  errors: Readonly<Record<string, readonly string[]>>,
): Placed {
  const placed: Placed = {}
  for (const [path, codes] of Object.entries(errors)) {
    const code = codes[0]
    if (code === undefined) continue
    if (path === PROMPT) {
      placed.prompt =
        code === 'REQUIRED'
          ? { key: `${KEY}prompt.REQUIRED`, values: {} }
          : code === 'TOO_LONG'
            ? { key: `${KEY}prompt.TOO_LONG`, values: { max: MAX_TEXT } }
            : generic(code)
    } else if (path === TEXT) {
      placed.text =
        code === 'TOO_LONG'
          ? { key: `${KEY}text.TOO_LONG`, values: { max: MAX_TEXT } }
          : generic(code)
    } else if (path === LIMIT) {
      placed.limit =
        code === 'REQUIRED'
          ? { key: `${KEY}timeLimitSeconds.REQUIRED`, values: {} }
          : code === 'INVALID_FORMAT' || code === 'INVALID_TYPE'
            ? {
                key: `${KEY}timeLimitSeconds.INVALID_FORMAT`,
                values: { min: MIN_LIMIT, max: MAX_LIMIT },
              }
            : generic(code)
    }
  }
  return placed
}
