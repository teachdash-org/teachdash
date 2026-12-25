import { MAX_TRANSLATION_LENGTH, MAX_WORD_LENGTH, MAX_WORDS } from './limits'

// A backend 400 of a word list as messages at its fields (web-item-wordlist R1).

// A row of the Editor with its local id; the snapshot is the rows as they stood at the Save
// press, so a message goes to a row by its id, not by its position.
export type Row = { id: number; word: string; translation: string }
export type Side = 'word' | 'translation'

export type Message = { key: string; values: Record<string, number> }

export type Placed = {
  language?: Message
  word: Map<number, Message>
  translation: Map<number, Message>
  list: Message[]
}

const PATH = /^payload\.words(?:\[(\d+)\](?:\.(word|translation))?)?$/
const KEY = 'items.wordlist.errors.'

const generic = (code: string): Message => ({
  key: `fieldErrors.${code}`,
  values: {},
})

// The one code a field shows: REQUIRED, else TOO_LONG, else the first given.
const firstCode = (codes: readonly string[]) =>
  ['REQUIRED', 'TOO_LONG'].find((code) => codes.includes(code)) ?? codes[0]

function sideMessage(side: Side, code: string): Message {
  if (code === 'REQUIRED') return { key: `${KEY}${side}Required`, values: {} }
  if (code === 'TOO_LONG') {
    const max = side === 'word' ? MAX_WORD_LENGTH : MAX_TRANSLATION_LENGTH
    return { key: `${KEY}${side}TooLong`, values: { max } }
  }
  return generic(code)
}

function listMessage(code: string): Message {
  if (code === 'REQUIRED') return { key: `${KEY}wordsRequired`, values: {} }
  if (code === 'TOO_LONG') {
    return { key: `${KEY}wordsTooLong`, values: { max: MAX_WORDS } }
  }
  return generic(code)
}

// A path it cannot place (a row the snapshot does not have, the bare `payload`) gives no
// message, so the footer banner says it.
export function wordlistMessages(
  errors: Readonly<Record<string, readonly string[]>>,
  snapshot: readonly Row[],
): Placed {
  const placed: Placed = { word: new Map(), translation: new Map(), list: [] }
  const rowLevel = new Map<number, Message>()
  for (const [path, codes] of Object.entries(errors)) {
    const code = firstCode(codes)
    if (code === undefined) continue
    if (path === 'payload.translationLanguage') {
      placed.language =
        code === 'REQUIRED' || code === 'INVALID_FORMAT'
          ? { key: `${KEY}language`, values: {} }
          : generic(code)
      continue
    }
    const match = PATH.exec(path)
    if (!match) continue
    if (match[1] === undefined) {
      placed.list.push(listMessage(code))
      continue
    }
    const row = snapshot[Number(match[1])]
    if (row === undefined) continue
    const side = match[2] as Side | undefined
    if (side === undefined) rowLevel.set(row.id, generic(code))
    else placed[side].set(row.id, sideMessage(side, code))
  }
  for (const [id, message] of rowLevel) {
    if (!placed.word.has(id)) placed.word.set(id, message)
  }
  return placed
}
