import { parseGapMarkup, toMarkup, type MarkupError } from '../gapFill/markup'
import {
  MAX_GAPS,
  MAX_OPTION_LENGTH,
  MAX_OPTIONS,
  MAX_TEXT_LENGTH,
  MIN_OPTIONS,
} from './limits'

// The messages of the dropdown text area (web-item-dropdown R2): one mapper for the errors of
// the registered check and for a backend 400, built once, when the errors arrive, from the
// snapshot the Editor took when the Save was pressed (design.md decision 4).

// The text and the payload of the Save press; the payload is what the request carries.
export type Snapshot = {
  text: string
  segments: unknown[]
  errors: MarkupError[]
}

export type Message = { key: string; values: Record<string, string> }

// The path of an error of the backend: "payload.segments", "payload.segments[3]" and the
// rest after it (".options", ".options[1]", ".correct", ".text").
const SEGMENTS = /^payload\.segments(?:\[(\d+)\](.*))?$/

export const SYNTAX_CODES = ['UNCLOSED', 'NESTED', 'STRAY']
export const STAR_CODES = ['NO_CORRECT', 'TWO_CORRECT']

const KEY = 'items.dropdown.errors.'
// Syntax and text-length messages are those of the gap-fill editor (design.md "Copy").
const SHARED = 'items.gapFill.errors.'

const END = Number.MAX_SAFE_INTEGER

function isKind(segment: unknown, kind: string): boolean {
  return (
    typeof segment === 'object' &&
    segment !== null &&
    (segment as { type?: unknown }).type === kind
  )
}

const isGap = (segment: unknown) => isKind(segment, 'gap')
const isText = (segment: unknown) => isKind(segment, 'text')

// The 1-based number of the gap at or before `index`.
function gapNumber(segments: unknown[], index: number): number {
  return segments.slice(0, index + 1).filter(isGap).length
}

// The offsets of the `[` of each closed gap of `text`, in order: the gap numbers of the
// parsed text. An unclosed `[` is no gap.
function gapOffsets(text: string): number[] {
  const offsets: number[] = []
  let at = 0
  while (at < text.length) {
    if (text[at] === '\\') {
      at += 2
    } else if (text[at] === '[') {
      const open = at
      at += 1
      while (at < text.length && text[at] !== ']') {
        at += text[at] === '\\' ? 2 : 1
      }
      if (at >= text.length) break
      offsets.push(open)
      at += 1
    } else {
      at += 1
    }
  }
  return offsets
}

// The gap as typed, from its `[` to its `]`.
function typedSlice(text: string, open: number): string {
  let at = open + 1
  while (at < text.length && text[at] !== ']') {
    at += text[at] === '\\' ? 2 : 1
  }
  return text.slice(open, at + 1).trim()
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
      ? { key: `${SHARED}strayAtLineStart`, values: {} }
      : { key: `${SHARED}stray`, values: { snippet } }
  }
  const open = openingBracket(text, error)
  return {
    key: `${SHARED}${error.code === 'NESTED' ? 'nested' : 'unclosed'}`,
    values: {
      number: String(error.gap ?? 0),
      snippet: text.slice(open, lineEnd(text, open)).trim(),
    },
  }
}

function starMessage(text: string, error: MarkupError): Message {
  return {
    key: `${KEY}${error.code === 'NO_CORRECT' ? 'noCorrect' : 'twoCorrect'}`,
    values: {
      number: String(error.gap ?? 0),
      snippet: typedSlice(text, error.index),
    },
  }
}

// The message of one backend error at a segment path, or `undefined` for none (an unknown key
// or a segment the snapshot does not have: the footer banner then says it, R2-S9).
function segmentMessage(
  snapshot: Snapshot,
  offsets: number[],
  index: number,
  rest: string,
  code: string,
): { at: number; message: Message } | undefined {
  const { segments } = snapshot
  const segment = segments[index]
  if (segment === undefined) return undefined
  const number = gapNumber(segments, index)
  const at = offsets[number - 1] ?? END
  const normalized = () => toMarkup({ segments: [segment] }, 'dropdown')
  const fallback = { at, message: { key: `fieldErrors.${code}`, values: {} } }
  if (isGap(segment) && rest === '.options') {
    if (code === 'TOO_SHORT') {
      return {
        at,
        message: {
          key: `${KEY}tooFewOptions`,
          values: {
            number: String(number),
            snippet: normalized(),
            min: String(MIN_OPTIONS),
          },
        },
      }
    }
    if (code === 'TOO_LONG') {
      return {
        at,
        message: {
          key: `${KEY}tooManyOptions`,
          values: {
            number: String(number),
            snippet: normalized(),
            max: String(MAX_OPTIONS),
          },
        },
      }
    }
    return fallback
  }
  if (isGap(segment) && /^\.options\[\d+\]$/.test(rest)) {
    const keyOf: Record<string, string> = {
      REQUIRED: 'emptyOption',
      INVALID_FORMAT: 'duplicate',
      TOO_LONG: 'optionTooLong',
    }
    const key = keyOf[code]
    return key === undefined
      ? fallback
      : {
          at,
          message: {
            key: `${KEY}${key}`,
            values: {
              number: String(number),
              snippet: normalized(),
              max: String(MAX_OPTION_LENGTH),
            },
          },
        }
  }
  if (isGap(segment) && rest === '.correct') {
    if (code === 'REQUIRED' || code === 'INVALID_FORMAT') {
      const open = offsets[number - 1]
      return {
        at,
        message: {
          key: `${KEY}noCorrect`,
          values: {
            number: String(number),
            snippet:
              open === undefined
                ? normalized()
                : typedSlice(snapshot.text, open),
          },
        },
      }
    }
    return fallback
  }
  if (isText(segment) && rest === '.text' && code === 'TOO_LONG') {
    const max = String(MAX_TEXT_LENGTH)
    if (!segments.some(isGap)) {
      return {
        at: -1,
        message: { key: `${SHARED}textTooLongNoGap`, values: { max } },
      }
    }
    if (!segments.slice(index + 1).some(isGap)) {
      return {
        at: END - 1,
        message: { key: `${SHARED}textTooLongLast`, values: { max } },
      }
    }
    // the text stands just before the next gap
    return {
      at: (offsets[number] ?? END) - 0.5,
      message: {
        key: `${SHARED}textTooLong`,
        values: { number: String(number + 1), max },
      },
    }
  }
  return undefined
}

// The messages for `errors` (backend paths to codes) against `snapshot`, in text order.
export function dropdownMessages(
  errors: Readonly<Record<string, readonly string[]>>,
  snapshot: Snapshot,
): Message[] {
  const offsets = gapOffsets(snapshot.text)
  const ordered: { at: number; message: Message }[] = []
  for (const [path, codes] of Object.entries(errors)) {
    const match = SEGMENTS.exec(path)
    if (!match) continue
    for (const code of codes) {
      if (match[1] === undefined) {
        // `payload.segments` alone: by code
        if (SYNTAX_CODES.includes(code) || STAR_CODES.includes(code)) {
          for (const error of snapshot.errors) {
            if (error.code === code) {
              ordered.push({
                at: error.index,
                message: SYNTAX_CODES.includes(code)
                  ? syntaxMessage(snapshot.text, error)
                  : starMessage(snapshot.text, error),
              })
            }
          }
        } else if (code === 'REQUIRED') {
          ordered.push({ at: -1, message: { key: `${KEY}noGap`, values: {} } })
        } else if (code === 'TOO_LONG') {
          ordered.push({
            at: -1,
            message: {
              key: `${SHARED}tooManyGaps`,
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
      const placed = segmentMessage(
        snapshot,
        offsets,
        Number(match[1]),
        match[2],
        code,
      )
      if (placed) ordered.push(placed)
    }
  }
  // stable: equal offsets keep the order of the keys
  return ordered.sort((a, b) => a.at - b.at).map((item) => item.message)
}

export function snapshotOf(text: string, segments: unknown[]): Snapshot {
  return { text, segments, errors: parseGapMarkup(text, 'dropdown').errors }
}

// The per-gap codes the registered check finds in the payload Save would send (D20): under
// `payload.segments[i].options` the wrong count, and, only when the count is right, under
// `payload.segments[i].options[j]` an empty option and a repeat of an earlier one.
export function optionErrors(segments: unknown[]): Record<string, string[]> {
  const found: Record<string, string[]> = {}
  segments.forEach((segment, index) => {
    if (!isGap(segment)) return
    const raw = (segment as { options?: unknown }).options
    const options = Array.isArray(raw) ? raw : []
    const path = `payload.segments[${index}].options`
    if (options.length < MIN_OPTIONS) {
      found[path] = ['TOO_SHORT']
      return
    }
    if (options.length > MAX_OPTIONS) {
      found[path] = ['TOO_LONG']
      return
    }
    options.forEach((option, at) => {
      if (option === '') {
        found[`${path}[${at}]`] = ['REQUIRED']
      } else if (options.indexOf(option) < at) {
        found[`${path}[${at}]`] = ['INVALID_FORMAT']
      }
    })
  })
  return found
}
