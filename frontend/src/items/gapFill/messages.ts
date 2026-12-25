import {
  MAX_ANSWER_LENGTH,
  MAX_ANSWERS,
  MAX_GAPS,
  MAX_TEXT_LENGTH,
} from './limits'
import { isBlank } from '../isBlank'
import { parseGapMarkup, toMarkup, type MarkupError } from './markup'

// The messages of the gap-fill text area (web-content-items R10): a list built once, when the
// errors of a Save arrive, from the snapshot the Editor took when the Save was pressed.

// The text and the payload of the Save press; the payload is what the request carries.
export type Snapshot = {
  text: string
  segments: unknown[]
  errors: MarkupError[]
}

export type Message = { key: string; values: Record<string, string> }

// The path of an error of the backend: "payload.segments", "payload.segments[3]" and the
// rest after it (".answers[1]", ".text").
const SEGMENTS = /^payload\.segments(?:\[(\d+)\](.*))?$/

export const SYNTAX_CODES = ['UNCLOSED', 'NESTED', 'STRAY']

const KEY = 'items.gapFill.errors.'

// The markup of the gap at `index` as `toMarkup` writes it.
function gapMarkup(segments: unknown[], index: number): string {
  return toMarkup({ segments: [segments[index]] }, 'gap-fill')
}

function isGap(segment: unknown): boolean {
  return (
    typeof segment === 'object' &&
    segment !== null &&
    (segment as { type?: unknown }).type === 'gap'
  )
}

function isText(segment: unknown): boolean {
  return (
    typeof segment === 'object' &&
    segment !== null &&
    (segment as { type?: unknown }).type === 'text'
  )
}

// `[]` and `[ ]`: the gap's only answer is blank, so there is no slash to remove.
function hasNoAnswer(segment: unknown): boolean {
  const { answers } = segment as { answers?: unknown }
  return (
    Array.isArray(answers) &&
    answers.length === 1 &&
    isBlank(String(answers[0]))
  )
}

// The 1-based number of the gap at or before `index`.
function gapNumber(segments: unknown[], index: number): number {
  return segments.slice(0, index + 1).filter(isGap).length
}

// The `[` that opens the gap a syntax error is in: the error's own `[` for an unclosed gap,
// the one before it for a second `[`.
function openingBracket(text: string, error: MarkupError): number {
  let open = -1
  for (let at = 0; at < error.index; at += 1) {
    if (text[at] === '\\') {
      at += 1
    } else if (text[at] === '[' && open === -1) {
      open = at
    } else if (text[at] === ']') {
      open = -1
    }
  }
  return error.code === 'NESTED' && open !== -1 ? open : error.index
}

function lineEnd(text: string, from: number): number {
  const end = text.slice(from).search(/\r\n|\r|\n/)
  return end === -1 ? text.length : from + end
}

function syntaxMessage(text: string, error: MarkupError): Message {
  if (error.code === 'STRAY') {
    const before = text.slice(0, error.index)
    const start = Math.max(before.lastIndexOf('\n'), before.lastIndexOf('\r'))
    const snippet = before.slice(start + 1).trim()
    return snippet === ''
      ? { key: `${KEY}strayAtLineStart`, values: {} }
      : { key: `${KEY}stray`, values: { snippet } }
  }
  const open = openingBracket(text, error)
  return {
    key: `${KEY}${error.code === 'NESTED' ? 'nested' : 'unclosed'}`,
    values: {
      number: String(error.gap ?? 0),
      snippet: text.slice(open, lineEnd(text, open)).trim(),
    },
  }
}

// The message of one backend error at a segment path, or `undefined` for none (an unknown key
// or a segment the snapshot does not have: the footer banner then says it, R10-S5).
function segmentMessage(
  segments: unknown[],
  index: number,
  rest: string,
  code: string,
): Message | undefined {
  const segment = segments[index]
  if (segment === undefined) return undefined
  const number = String(gapNumber(segments, index))
  const snippet = () => gapMarkup(segments, index)
  if (isGap(segment) && rest === '.answers') {
    if (code === 'TOO_LONG') {
      return {
        key: `${KEY}tooManyAnswers`,
        values: { number, snippet: snippet(), max: String(MAX_ANSWERS) },
      }
    }
    return { key: `fieldErrors.${code}`, values: {} }
  }
  if (isGap(segment) && /^\.answers\[\d+\]$/.test(rest)) {
    const keyOf: Record<string, string> = {
      REQUIRED: 'emptyAnswer',
      INVALID_FORMAT: 'duplicate',
      TOO_LONG: 'answerTooLong',
    }
    const key =
      code === 'REQUIRED' && hasNoAnswer(segment) ? 'noAnswer' : keyOf[code]
    return key === undefined
      ? { key: `fieldErrors.${code}`, values: {} }
      : {
          key: `${KEY}${key}`,
          values: {
            number,
            snippet: snippet(),
            max: String(MAX_ANSWER_LENGTH),
          },
        }
  }
  if (isText(segment) && rest === '.text' && code === 'TOO_LONG') {
    if (!segments.some(isGap)) {
      return {
        key: `${KEY}textTooLongNoGap`,
        values: { max: String(MAX_TEXT_LENGTH) },
      }
    }
    const last = !segments.slice(index + 1).some(isGap)
    return last
      ? {
          key: `${KEY}textTooLongLast`,
          values: { max: String(MAX_TEXT_LENGTH) },
        }
      : {
          key: `${KEY}textTooLong`,
          values: {
            number: String(gapNumber(segments, index) + 1),
            max: String(MAX_TEXT_LENGTH),
          },
        }
  }
  return undefined
}

// The messages for `errors` (backend paths to codes) against `snapshot`, in text order.
export function gapFillMessages(
  errors: Readonly<Record<string, readonly string[]>>,
  snapshot: Snapshot,
): Message[] {
  const ordered: { at: number; message: Message }[] = []
  for (const [path, codes] of Object.entries(errors)) {
    const match = SEGMENTS.exec(path)
    if (!match) continue
    for (const code of codes) {
      if (match[1] === undefined) {
        // `payload.segments` alone: by code
        if (SYNTAX_CODES.includes(code)) {
          for (const error of snapshot.errors) {
            if (error.code === code) {
              ordered.push({
                at: error.index,
                message: syntaxMessage(snapshot.text, error),
              })
            }
          }
        } else if (code === 'REQUIRED') {
          ordered.push({ at: -1, message: { key: `${KEY}noGap`, values: {} } })
        } else if (code === 'TOO_LONG') {
          ordered.push({
            at: -1,
            message: {
              key: `${KEY}tooManyGaps`,
              values: { max: String(MAX_GAPS) },
            },
          })
        } else {
          ordered.push({
            at: -1,
            message: { key: `fieldErrors.${code}`, values: {} },
          })
        }
        continue
      }
      const index = Number(match[1])
      const message = segmentMessage(snapshot.segments, index, match[2], code)
      if (message) ordered.push({ at: index, message })
    }
  }
  // syntax errors are ordered by offset, backend ones by segment index; the two never meet
  return ordered.sort((a, b) => a.at - b.at).map((item) => item.message)
}

export function snapshotOf(text: string, segments: unknown[]): Snapshot {
  return { text, segments, errors: parseGapMarkup(text, 'gap-fill').errors }
}
