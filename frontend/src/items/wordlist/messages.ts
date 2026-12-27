import {
  MAX_DEFINITION_LENGTH,
  MAX_TRANSLATION_LENGTH,
  MAX_WORD_LENGTH,
  MAX_WORDS,
} from './limits'

// A backend 400 of a word list or of a list of terms as messages at its fields
// (web-item-wordlist R1, R4).

// A row of the Editor with its local id; the snapshot is the rows as they stood at the Save
// press, so a message goes to a row by its id, not by its position.
// `grows` marks a row whose translation stands in the growing field whatever the course turns
// out to be (the Editor sets it; it is never sent).
export type Row = {
  id: number
  word: string
  translation: string
  grows?: boolean
}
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

// The keys and the limit of each of the two looks of the list.
const WORDS = {
  word: `${KEY}word`,
  translation: `${KEY}translation`,
  list: `${KEY}words`,
  maxTranslation: MAX_TRANSLATION_LENGTH,
}
const TERMS = {
  word: 'items.wordlist.terms.errors.term',
  translation: 'items.wordlist.terms.errors.definition',
  list: 'items.wordlist.terms.errors.rows',
  maxTranslation: MAX_DEFINITION_LENGTH,
}

const generic = (code: string): Message => ({
  key: `fieldErrors.${code}`,
  values: {},
})

// The one code a field shows: REQUIRED, else TOO_LONG, else the first given.
const firstCode = (codes: readonly string[]) =>
  ['REQUIRED', 'TOO_LONG'].find((code) => codes.includes(code)) ?? codes[0]

function sideMessage(look: typeof WORDS, side: Side, code: string): Message {
  if (code === 'REQUIRED') return { key: `${look[side]}Required`, values: {} }
  if (code === 'TOO_LONG') {
    const max = side === 'word' ? MAX_WORD_LENGTH : look.maxTranslation
    return { key: `${look[side]}TooLong`, values: { max } }
  }
  return generic(code)
}

function listMessage(look: typeof WORDS, code: string): Message {
  if (code === 'REQUIRED') return { key: `${look.list}Required`, values: {} }
  if (code === 'TOO_LONG') {
    return { key: `${look.list}TooLong`, values: { max: MAX_WORDS } }
  }
  return generic(code)
}

// A path it cannot place (a row the snapshot does not have, the bare `payload`) gives no
// message, so the footer banner says it.
export function wordlistMessages(
  errors: Readonly<Record<string, readonly string[]>>,
  snapshot: readonly Row[],
  termList = false,
): Placed {
  const look = termList ? TERMS : WORDS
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
      placed.list.push(listMessage(look, code))
      continue
    }
    const row = snapshot[Number(match[1])]
    if (row === undefined) continue
    const side = match[2] as Side | undefined
    if (side === undefined) rowLevel.set(row.id, generic(code))
    else placed[side].set(row.id, sideMessage(look, side, code))
  }
  for (const [id, message] of rowLevel) {
    if (!placed.word.has(id)) placed.word.set(id, message)
  }
  return placed
}
