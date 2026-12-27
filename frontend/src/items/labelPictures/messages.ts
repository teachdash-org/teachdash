import { isBlank } from '../isBlank'
import { addOnce, firstCode, generic } from '../rowList/messageHelpers'
import {
  MAX_ALT_LENGTH,
  MAX_CAPTION_LENGTH,
  MAX_EXTRA_LABELS,
  MAX_OTHER_ANSWERS,
  MAX_PICTURES,
  MAX_TEXT_LENGTH,
  MIN_PICTURES,
} from './limits'
import type { LabelPicturesMode } from './project'

// The check and the messages of the picture labels Editor (web-item-label-pictures R2, R8): one
// mapper for the errors of the registered check and for a backend 400, built once, when the
// errors arrive, from the snapshot the Editor took when the Save was pressed (design.md
// decisions 6 and 7).

// The rows as they stood at the Save press, so a message goes to a row by its id.
export type Snapshot = {
  mode: LabelPicturesMode
  pictures: readonly {
    id: number
    mediaId: string
    label: string
    caption?: string
    // only in the typing mode: the other modes send none
    otherAnswers?: readonly { id: number; text: string }[]
    // an open replacement that ended without a new file
    notReplaced: boolean
  }[]
  extraLabels: readonly { id: number; text: string }[]
  // taken by an Editor mounted after the press, so the rows of the press are not known
  remounted?: boolean
}

// The client's own code for that; the backend never sends it.
const NOT_REPLACED = 'NOT_REPLACED'

export type Message = { key: string; values: Record<string, string> }

export type Placed = {
  mode?: Message
  // by the id of a picture row
  media: Map<number, Message>
  label: Map<number, Message>
  alt: Map<number, Message>
  caption: Map<number, Message>
  // by the id of an other accepted answer, and its picture's list messages by the picture's id
  answer: Map<number, Message>
  answerList: Map<number, Message[]>
  list: Message[]
  // by the id of an extra label row
  extra: Map<number, Message>
  extraList: Message[]
}

// The codes the check finds in the payload Save would send, under the backend's paths. Fewer
// than 2 pictures: the list alone. Otherwise a row without a file or with a failed open
// replacement, a blank label, other accepted answer or extra label, and an exact repeat (no
// trim, no case fold) of an earlier one, at the later one: in the typing mode within one
// picture (its label, then its answers), so two pictures may share a label; in the other modes
// among all labels and extra labels. A text over 100 UTF-16 units has the server's error and is
// neither compared nor kept for later.
export function labelPicturesErrors({
  mode,
  pictures,
  extraLabels,
}: Snapshot): Record<string, string[]> | null {
  if (pictures.length < MIN_PICTURES) {
    return {
      'payload.pictures': [pictures.length === 0 ? 'REQUIRED' : 'TOO_SHORT'],
    }
  }
  const found: Record<string, string[]> = {}
  const seen = new Set<string>()
  function text(path: string, value: string, seenIn = seen) {
    if (isBlank(value)) found[path] = ['REQUIRED']
    else if (value.length > MAX_TEXT_LENGTH) return
    else if (seenIn.has(value)) found[path] = ['INVALID_FORMAT']
    else seenIn.add(value)
  }
  pictures.forEach(({ mediaId, label, otherAnswers, notReplaced }, index) => {
    const path = `payload.pictures[${index}]`
    if (mediaId === '') found[`${path}.mediaId`] = ['REQUIRED']
    else if (notReplaced) found[`${path}.mediaId`] = [NOT_REPLACED]
    // the typing mode compares within one picture only
    const inPicture = mode === 'type' ? new Set<string>() : seen
    text(`${path}.label`, label, inPicture)
    otherAnswers?.forEach((answer, at) =>
      text(`${path}.otherAnswers[${at}]`, answer.text, inPicture),
    )
  })
  // the typing mode sends no extra labels
  if (mode !== 'type') {
    extraLabels.forEach((extra, index) =>
      text(`payload.extraLabels[${index}]`, extra.text),
    )
  }
  return Object.keys(found).length > 0 ? found : null
}

const PATH =
  /^payload\.(?:(mode)|pictures(?:\[(\d+)\](?:\.(?:(mediaId|label|alt|caption)|(otherAnswers)(?:\[(\d+)\])?))?)?|extraLabels(?:\[(\d+)\])?)$/

const KEY = 'items.labelPictures.errors.'
const TEXT_CODES = ['REQUIRED', 'TOO_LONG', 'INVALID_FORMAT']

const own = (name: string, values: Record<string, string> = {}): Message => ({
  key: `${KEY}${name}`,
  values,
})

// The message of a control: its own for a code in `codes`, else the generic one.
function controlMessage(
  name: string,
  codes: readonly string[],
  code: string,
  max = MAX_TEXT_LENGTH,
): Message {
  return codes.includes(code)
    ? own(`${name}.${code}`, { max: String(max) })
    : generic(code)
}

function mediaMessage(code: string): Message {
  if (code === NOT_REPLACED) return own('media.notReplaced')
  if (code === 'INVALID_TYPE') return own('media.INVALID_FORMAT')
  return controlMessage('media', ['REQUIRED', 'INVALID_FORMAT'], code)
}

function listMessage(code: string): Message {
  if (code === 'REQUIRED' || code === 'TOO_SHORT') {
    return own('pictures.tooFew', { min: String(MIN_PICTURES) })
  }
  if (code === 'TOO_LONG') {
    return own('pictures.tooMany', { max: String(MAX_PICTURES) })
  }
  return generic(code)
}

const answerListMessage = (code: string): Message =>
  code === 'TOO_LONG'
    ? own('answers.tooMany', { max: String(MAX_OTHER_ANSWERS) })
    : generic(code)

const extraListMessage = (code: string): Message =>
  code === 'TOO_LONG'
    ? own('extra.tooMany', { max: String(MAX_EXTRA_LABELS) })
    : generic(code)

// The messages for `errors` (backend paths to codes) against `snapshot`. A path the Editor
// cannot place gives no message, so the footer banner says it. A picture-level path (a null
// picture) goes under the label when that has none of its own.
export function labelPicturesMessages(
  errors: Readonly<Record<string, readonly string[]>>,
  snapshot: Snapshot,
): Placed {
  const placed: Placed = {
    media: new Map(),
    label: new Map(),
    alt: new Map(),
    caption: new Map(),
    answer: new Map(),
    answerList: new Map(),
    list: [],
    extra: new Map(),
    extraList: [],
  }
  const pictureLevel = new Map<number, Message>()
  for (const [path, codes] of Object.entries(errors)) {
    const match = PATH.exec(path)
    const code = firstCode(codes, TEXT_CODES)
    if (!match || code === undefined) continue
    const [, mode, pictureAt, field, answers, answerAt, extraAt] = match
    if (mode !== undefined) {
      placed.mode = controlMessage('mode', ['REQUIRED', 'INVALID_FORMAT'], code)
    } else if (pictureAt !== undefined) {
      const row = snapshot.pictures[Number(pictureAt)]
      if (row === undefined) continue
      // after a remount a file message stays only where the row still bears it out
      if (
        field === 'mediaId' &&
        snapshot.remounted &&
        (code === NOT_REPLACED || (code === 'REQUIRED' && row.mediaId !== ''))
      ) {
        continue
      }
      if (answers !== undefined && answerAt === undefined) {
        const messages: Message[] = []
        codes.forEach((each) => addOnce(messages, answerListMessage(each)))
        placed.answerList.set(row.id, messages)
      } else if (answers !== undefined) {
        const answer = row.otherAnswers?.[Number(answerAt)]
        if (answer === undefined) continue
        placed.answer.set(answer.id, controlMessage('answer', TEXT_CODES, code))
      } else if (field === 'mediaId') {
        placed.media.set(row.id, mediaMessage(code))
      } else if (field === 'label') {
        placed.label.set(row.id, controlMessage('label', TEXT_CODES, code))
      } else if (field === 'alt') {
        placed.alt.set(
          row.id,
          controlMessage('alt', ['TOO_LONG'], code, MAX_ALT_LENGTH),
        )
      } else if (field === 'caption') {
        placed.caption.set(
          row.id,
          controlMessage('caption', ['TOO_LONG'], code, MAX_CAPTION_LENGTH),
        )
      } else pictureLevel.set(row.id, generic(code))
    } else if (extraAt !== undefined) {
      const extra = snapshot.extraLabels[Number(extraAt)]
      if (extra === undefined) continue
      placed.extra.set(extra.id, controlMessage('extra', TEXT_CODES, code))
    } else {
      const extras = path === 'payload.extraLabels'
      for (const each of codes) {
        addOnce(
          extras ? placed.extraList : placed.list,
          extras ? extraListMessage(each) : listMessage(each),
        )
      }
    }
  }
  for (const [id, message] of pictureLevel) {
    if (!placed.label.has(id)) placed.label.set(id, message)
  }
  return placed
}
