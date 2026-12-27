import { isBlank } from '../isBlank'
import {
  MAX_EXTRA_RIGHTS,
  MAX_LEFT_LENGTH,
  MAX_PAIRS,
  MAX_RIGHT_LENGTH,
  MIN_PAIRS,
} from './limits'

// `isBlank` lives in `items/isBlank.ts`; the re-export keeps the matching tests as they were.
export { isBlank }

// The check and the messages of the matching Editor (web-item-matching R2): one mapper for the
// errors of the registered check and for a backend 400, built once, when the errors arrive,
// from the snapshot the Editor took when the Save was pressed (design.md decision 5).

// A row of the Editor with its local id; the snapshot is the rows as they stood at the Save
// press, so a message goes to a row by its id, not by its position.
export type Row = { id: number; left: string; right: string }
export type Snapshot = readonly Row[]
// An extra right item of the Editor, with its local id in the same way.
export type ExtraRow = { id: number; text: string }

const MAX_LENGTH = { left: MAX_LEFT_LENGTH, right: MAX_RIGHT_LENGTH }

export type Message = { key: string; values: Record<string, string> }

// The messages of one set of errors: under the left and the right input of a row and the input
// of an extra (by id), and under the Add row of each list.
export type Placed = {
  left: Map<number, Message>
  right: Map<number, Message>
  list: Message[]
  extra: Map<number, Message>
  extraList: Message[]
}

// The codes the registered check finds in the payload Save would send, under the paths the
// backend uses (D3). Fewer than 2 pairs: `payload.pairs` alone, and no pair rule (as the
// backend does). Otherwise, for each side of each pair: a blank text is `REQUIRED`, a text
// equal (exact, no trim, no case fold) to an earlier text of the same side is `INVALID_FORMAT`
// at the later index. The extras follow the pairs and are compared with the rights seen there.
// A text with its own error is neither compared nor kept for later; one over its side's limit
// (100 UTF-16 code units for a left, 500 for a right or an extra) counts as one for this rule
// only (D17), so the client never reports a repeat where the backend says `TOO_LONG`, and it
// gives no length or count message itself.
export function matchingErrors(
  rows: Snapshot,
  extras: readonly ExtraRow[] = [],
): Record<string, string[]> | null {
  if (rows.length < MIN_PAIRS) {
    return { 'payload.pairs': [rows.length === 0 ? 'REQUIRED' : 'TOO_SHORT'] }
  }
  const found: Record<string, string[]> = {}
  const seen = { left: new Set<string>(), right: new Set<string>() }
  const compare = (side: 'left' | 'right', text: string, path: string) => {
    if (isBlank(text)) {
      found[path] = ['REQUIRED']
    } else if (text.length > MAX_LENGTH[side]) {
      // its own error is the backend's
    } else if (seen[side].has(text)) {
      found[path] = ['INVALID_FORMAT']
    } else {
      seen[side].add(text)
    }
  }
  rows.forEach((row, index) => {
    for (const side of ['left', 'right'] as const) {
      compare(side, row[side], `payload.pairs[${index}].${side}`)
    }
  })
  extras.forEach((extra, index) => {
    compare('right', extra.text, `payload.extraRights[${index}]`)
  })
  return Object.keys(found).length > 0 ? found : null
}

// A path of the backend: "payload.pairs", "payload.pairs[3]", "payload.pairs[3].left".
const PATH = /^payload\.pairs(?:\[(\d+)\](?:\.(left|right))?)?$/

// The list of the extras and one of them: "payload.extraRights", "payload.extraRights[2]".
const EXTRA_PATH = /^payload\.extraRights(?:\[(\d+)\])?$/

const KEY = 'items.matching.errors.'
const SIDE_CODES = ['REQUIRED', 'TOO_LONG', 'INVALID_FORMAT']

// The one code an input shows: the first of REQUIRED, TOO_LONG, INVALID_FORMAT, else the first
// given.
function firstCode(codes: readonly string[]): string | undefined {
  return SIDE_CODES.find((code) => codes.includes(code)) ?? codes[0]
}

function sideMessage(side: 'left' | 'right', code: string): Message {
  return SIDE_CODES.includes(code)
    ? {
        key: `${KEY}${side}.${code}`,
        values: { max: String(MAX_LENGTH[side]) },
      }
    : { key: `fieldErrors.${code}`, values: {} }
}

function extraMessage(code: string): Message {
  return SIDE_CODES.includes(code)
    ? {
        key: `${KEY}extra.${code}`,
        values: { max: String(MAX_RIGHT_LENGTH) },
      }
    : { key: `fieldErrors.${code}`, values: {} }
}

function extraListMessage(code: string): Message {
  return code === 'TOO_LONG'
    ? {
        key: `${KEY}extra.tooMany`,
        values: { max: String(MAX_EXTRA_RIGHTS) },
      }
    : { key: `fieldErrors.${code}`, values: {} }
}

// Each message of a list once.
function addOnce(list: Message[], messages: Message[]) {
  for (const message of messages) {
    if (!list.some((other) => other.key === message.key)) list.push(message)
  }
}

function listMessage(code: string): Message {
  if (code === 'REQUIRED' || code === 'TOO_SHORT') {
    return { key: `${KEY}tooFew`, values: { min: String(MIN_PAIRS) } }
  }
  if (code === 'TOO_LONG') {
    return { key: `${KEY}tooMany`, values: { max: String(MAX_PAIRS) } }
  }
  return { key: `fieldErrors.${code}`, values: {} }
}

// The messages for `errors` (backend paths to codes) against `snapshot` and `extras`. It reads
// nothing else (R2-S7). A key it cannot place (a pair or an extra the snapshot does not have, an
// unknown field, the bare `payload`) gives no message, so the footer banner says it (R2-S9). One message for each
// input: the side path first; a pair-level path (`payload.pairs[i]`, a null pair or a wrong
// type) gives the generic text under the left input when that input has none of its own.
export function matchingMessages(
  errors: Readonly<Record<string, readonly string[]>>,
  snapshot: Snapshot,
  extras: readonly ExtraRow[] = [],
): Placed {
  const placed: Placed = {
    left: new Map(),
    right: new Map(),
    list: [],
    extra: new Map(),
    extraList: [],
  }
  const pairLevel = new Map<number, Message>()
  for (const [path, codes] of Object.entries(errors)) {
    const extraMatch = EXTRA_PATH.exec(path)
    if (extraMatch) {
      if (extraMatch[1] === undefined) {
        addOnce(placed.extraList, codes.map(extraListMessage))
        continue
      }
      const extra = extras[Number(extraMatch[1])]
      const code = firstCode(codes)
      if (extra !== undefined && code !== undefined) {
        placed.extra.set(extra.id, extraMessage(code))
      }
      continue
    }
    const match = PATH.exec(path)
    if (!match) continue
    if (match[1] === undefined) {
      addOnce(placed.list, codes.map(listMessage))
      continue
    }
    const row = snapshot[Number(match[1])]
    const code = firstCode(codes)
    if (row === undefined || code === undefined) continue
    if (match[2] === undefined) {
      pairLevel.set(row.id, { key: `fieldErrors.${code}`, values: {} })
    } else {
      placed[match[2] as 'left' | 'right'].set(
        row.id,
        sideMessage(match[2] as 'left' | 'right', code),
      )
    }
  }
  for (const [id, message] of pairLevel) {
    if (!placed.left.has(id)) placed.left.set(id, message)
  }
  return placed
}
