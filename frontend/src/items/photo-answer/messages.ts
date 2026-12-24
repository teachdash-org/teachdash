import { isBlank } from '../isBlank'
import { MAX_PHOTOS, MIN_PHOTOS } from './limits'

// The check and the messages of the Photo answer Editor (web-item-photo-answer R1-S5, R1-S6):
// one mapper for the errors of the registered check and for a backend 400, built once, when
// the errors arrive, from the snapshot the Editor took when Save was pressed.

// What Save would send: the task as typed and the number as the payload holds it (a number
// from the select, or whatever the payload held: absent, `null`, a stub value).
export type Snapshot = { prompt: string; maxPhotos: unknown }

export type Message = { key: string; values: Record<string, number> }

// The message of each field; a field with none has no entry.
export type Placed = { prompt?: Message; maxPhotos?: Message }

const PROMPT = 'payload.prompt'
const MAX = 'payload.maxPhotos'

// The backend's own limit of the task, used only in the message of its `TOO_LONG`.
const MAX_PROMPT_CHARS = 20000

// The codes the registered check finds in the payload Save would send, under the backend's
// paths: a blank task (the shared `isBlank`) is `REQUIRED`; an absent or `null` number is
// `REQUIRED`; an integer outside 1 to 5 is `INVALID_FORMAT`; any other value is `INVALID_TYPE`.
// The task's length is the backend's. `null` when nothing is found.
export function photoAnswerErrors(
  snapshot: Snapshot,
): Record<string, string[]> | null {
  const found: Record<string, string[]> = {}
  if (isBlank(snapshot.prompt)) found[PROMPT] = ['REQUIRED']
  const { maxPhotos } = snapshot
  if (maxPhotos === undefined || maxPhotos === null) found[MAX] = ['REQUIRED']
  else if (typeof maxPhotos !== 'number' || !Number.isInteger(maxPhotos)) {
    found[MAX] = ['INVALID_TYPE']
  } else if (maxPhotos < MIN_PHOTOS || maxPhotos > MAX_PHOTOS) {
    found[MAX] = ['INVALID_FORMAT']
  }
  return Object.keys(found).length > 0 ? found : null
}

const KEY = 'items.photoAnswer.errors.'

const generic = (code: string): Message => ({
  key: `fieldErrors.${code}`,
  values: {},
})

// The messages for `errors` (backend paths to codes): one for each of the two paths, from the
// first code of the path. A path no field shows (the bare `payload`, `payload.extra`) gives
// none, so the footer banner says it.
export function photoAnswerMessages(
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
            ? {
                key: `${KEY}prompt.TOO_LONG`,
                values: { max: MAX_PROMPT_CHARS },
              }
            : generic(code)
    } else if (path === MAX) {
      placed.maxPhotos =
        code === 'REQUIRED'
          ? { key: `${KEY}maxPhotos.REQUIRED`, values: {} }
          : code === 'INVALID_FORMAT' || code === 'INVALID_TYPE'
            ? {
                key: `${KEY}maxPhotos.INVALID_FORMAT`,
                values: { min: MIN_PHOTOS, max: MAX_PHOTOS },
              }
            : generic(code)
    }
  }
  return placed
}
