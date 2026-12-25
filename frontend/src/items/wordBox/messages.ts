import { parseGapMarkup, toMarkup, type MarkupError } from '../gapFill/markup'
import { isBlank } from '../isBlank'
import {
  MAX_ANSWER_LENGTH,
  MAX_EXTRA_LENGTH,
  MAX_EXTRA_WORDS,
  MAX_GAPS,
  MAX_TEXT_LENGTH,
} from './limits'

// The messages of the word-box Editor (web-item-word-box R2, design.md decision 5): one mapper
// for the errors of the registered check and for a backend 400, built once, when the errors
// arrive, from the snapshot the Editor took when the Save was pressed. The check returns at
// most one key for each area (the text area and the extra words); the lines are derived from
// the snapshot, never from the typed text of a later moment.

// The text and the payload of the Save press; `segments` and `extraWords` are what the request
// carries. `fromCheck` is set by the Editor when the errors are those its own check returned:
// the lines are then built for every cause the snapshot holds (one key stands for the area),
// while the errors of a 400 give a line for each key it names.
export type Snapshot = {
  text: string
  segments: unknown[]
  extraWords: string[]
  errors: MarkupError[]
  fromCheck?: boolean
}

// The values hold raw numbers for the `{{x, number}}` placeholders of `items.wordBox.*` and
// strings for the plain ones of the shared `items.gapFill.*` keys; the Editor formats those.
export type Message = {
  key: string
  values: Record<string, string | number>
}

// The lines of the two areas, each in the order they are shown.
export type Lines = { text: Message[]; extra: Message[] }

export const SYNTAX_CODES = ['UNCLOSED', 'NESTED', 'STRAY']

const KEY = 'items.wordBox.errors.'
// Syntax, no-gap-count and text-length messages are those of the gap-fill editor.
const SHARED = 'items.gapFill.errors.'

const SEGMENTS = /^payload\.segments(?:\[(\d+)\](.*))?$/
const EXTRAS = /^payload\.extraWords(?:\[(\d+)\])?$/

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

function answerOf(segment: unknown): string {
  const answer = (segment as { answer?: unknown } | null)?.answer
  return typeof answer === 'string' ? answer : ''
}

// The answers of the gaps in the snapshot, in gap order.
function answersOf(segments: unknown[]): string[] {
  return segments.filter(isGap).map(answerOf)
}

// The 1-based number of the gap at or before `index`.
function gapNumber(segments: unknown[], index: number): number {
  return segments.slice(0, index + 1).filter(isGap).length
}

// The offsets of the `[` of each closed gap of `text`, in order. An unclosed `[` is no gap.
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

const generic = (code: string): Message => ({
  key: `fieldErrors.${code}`,
  values: {},
})

type Placed = { at: number; message: Message }

// The line of one gap whose answer is blank, from the markup of the snapshot's gap.
function blankLine(segments: unknown[], index: number): Message {
  return {
    key: `${KEY}emptyAnswer`,
    values: {
      number: gapNumber(segments, index),
      snippet: toMarkup({ segments: [segments[index]] }, 'word-box'),
    },
  }
}

// The line of one backend error at a segment path, or `undefined` for none (a segment the
// snapshot does not have: the footer banner then says it). `blank` collects the gaps whose
// blank-answer line is wanted, so each shows once.
function segmentLine(
  snapshot: Snapshot,
  offsets: number[],
  index: number,
  rest: string,
  code: string,
  blank: Map<number, number>,
): Placed | undefined {
  const { segments } = snapshot
  const segment = segments[index]
  if (segment === undefined) return undefined
  const number = gapNumber(segments, index)
  const at = offsets[number - 1] ?? END
  if (isGap(segment) && rest === '.answer') {
    if (code === 'REQUIRED') {
      blank.set(index, at)
      return undefined
    }
    if (code === 'TOO_LONG') {
      return {
        at,
        message: {
          key: `${SHARED}answerTooLong`,
          values: {
            number: String(number),
            snippet: toMarkup({ segments: [segment] }, 'word-box'),
            max: String(MAX_ANSWER_LENGTH),
          },
        },
      }
    }
    return { at, message: generic(code) }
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
  if (rest === '' || (isText(segment) && rest === '.text')) {
    return { at: isText(segment) ? at - 0.5 : at, message: generic(code) }
  }
  return undefined
}

// The cause an extra word is flagged for by the client and by the backend: it repeats an
// earlier extra word, or equals an answer; a blank or an overlong word gets no such check.
type Cause = 'repeat' | 'answer' | null

function causeOf(words: string[], answers: string[], at: number): Cause {
  const word = words[at]
  if (word === undefined || isBlank(word) || word.length > MAX_EXTRA_LENGTH) {
    return null
  }
  if (words.indexOf(word) < at) return 'repeat'
  return answers.includes(word) ? 'answer' : null
}

// The keys the registered check finds in the payload Save would send: at most one for each
// area (design.md decision 5), `null` for none.
export function wordBoxCheck(
  snapshot: Snapshot,
): Record<string, string[]> | null {
  const found: Record<string, string[]> = {}
  const codes = snapshot.errors
    .map((error) => error.code)
    .filter((code) => SYNTAX_CODES.includes(code))
  if (codes.length > 0) {
    found['payload.segments'] = [...new Set(codes)]
  } else {
    const blank = snapshot.segments.findIndex(
      (segment) => isGap(segment) && isBlank(answerOf(segment)),
    )
    if (blank !== -1) found[`payload.segments[${blank}].answer`] = ['REQUIRED']
  }
  const answers = answersOf(snapshot.segments)
  const flagged = snapshot.extraWords.findIndex(
    (_, at) => causeOf(snapshot.extraWords, answers, at) !== null,
  )
  if (flagged !== -1)
    found[`payload.extraWords[${flagged}]`] = ['INVALID_FORMAT']
  return Object.keys(found).length > 0 ? found : null
}

function textLines(
  errors: Readonly<Record<string, readonly string[]>>,
  snapshot: Snapshot,
): Message[] {
  const offsets = gapOffsets(snapshot.text)
  const ordered: Placed[] = []
  const blank = new Map<number, number>()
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
              key: `${SHARED}tooManyGaps`,
              values: { max: String(MAX_GAPS) },
            },
          })
        } else {
          ordered.push({ at: -1, message: generic(code) })
        }
        continue
      }
      const placed = segmentLine(
        snapshot,
        offsets,
        Number(match[1]),
        match[2],
        code,
        blank,
      )
      if (placed) ordered.push(placed)
    }
  }
  if (snapshot.fromCheck === true && blank.size > 0) {
    // one key stands for the text area: a line for each blank gap
    snapshot.segments.forEach((segment, index) => {
      if (isGap(segment) && isBlank(answerOf(segment))) {
        blank.set(
          index,
          offsets[gapNumber(snapshot.segments, index) - 1] ?? END,
        )
      }
    })
  }
  for (const [index, at] of blank) {
    ordered.push({ at, message: blankLine(snapshot.segments, index) })
  }
  // stable: equal offsets keep the order of the keys
  return ordered.sort((a, b) => a.at - b.at).map((item) => item.message)
}

function extraLines(
  errors: Readonly<Record<string, readonly string[]>>,
  snapshot: Snapshot,
): Message[] {
  const { extraWords } = snapshot
  const answers = answersOf(snapshot.segments)
  const whole: Message[] = []
  const blank = new Set<number>()
  const tooLong = new Set<number>()
  const flagged = new Set<number>()
  const others: Message[] = []
  for (const [path, codes] of Object.entries(errors)) {
    const match = EXTRAS.exec(path)
    if (!match) continue
    for (const code of codes) {
      if (match[1] === undefined) {
        whole.push(
          code === 'TOO_LONG'
            ? {
                key: `${KEY}extraTooMany`,
                values: { max: MAX_EXTRA_WORDS },
              }
            : generic(code),
        )
        continue
      }
      const at = Number(match[1])
      const word = extraWords[at]
      if (word === undefined) continue
      if (code === 'REQUIRED' && isBlank(word)) blank.add(at)
      else if (code === 'TOO_LONG') tooLong.add(at)
      else if (code === 'INVALID_FORMAT' && causeOf(extraWords, answers, at)) {
        flagged.add(at)
      } else others.push(generic(code))
    }
  }
  if (snapshot.fromCheck === true && flagged.size > 0) {
    // one key stands for the area: a counted line for each cause the snapshot holds
    extraWords.forEach((_, at) => {
      if (causeOf(extraWords, answers, at) !== null) flagged.add(at)
    })
  }
  const lines: Message[] = [...whole]
  if (blank.size > 0) lines.push({ key: `${KEY}extraBlank`, values: {} })
  if (tooLong.size > 0) {
    lines.push({
      key: `${KEY}extraTooLong`,
      values: { count: tooLong.size, max: MAX_EXTRA_LENGTH },
    })
  }
  const ordered = [...flagged].sort((a, b) => a - b)
  const repeats = ordered.filter(
    (at) => causeOf(extraWords, answers, at) === 'repeat',
  )
  const equal = ordered.filter(
    (at) => causeOf(extraWords, answers, at) === 'answer',
  )
  if (repeats.length > 0) {
    // exactly one word has its own key: a plural "one" form also covers 21, 31 ...
    const word = extraWords[repeats[0]]
    lines.push(
      repeats.length === 1
        ? { key: `${KEY}extraRepeatOne`, values: { word } }
        : { key: `${KEY}extraRepeat`, values: { count: repeats.length, word } },
    )
  }
  if (equal.length > 0) {
    const word = extraWords[equal[0]]
    const number = answers.indexOf(word) + 1
    lines.push(
      equal.length === 1
        ? { key: `${KEY}extraIsAnswerOne`, values: { word, number } }
        : {
            key: `${KEY}extraIsAnswer`,
            values: { count: equal.length, word, number },
          },
    )
  }
  // one line for each different generic message
  for (const message of others) {
    if (!lines.some((line) => line.key === message.key)) lines.push(message)
  }
  return lines
}

// The lines for `errors` (backend paths to codes) against `snapshot`. A bare `payload`, a
// path the editor does not own and an index the snapshot lacks give no line, so the count rule
// of the footer adds the banner.
export function wordBoxMessages(
  errors: Readonly<Record<string, readonly string[]>>,
  snapshot: Snapshot,
): Lines {
  return {
    text: textLines(errors, snapshot),
    extra: extraLines(errors, snapshot),
  }
}

export function snapshotOf(
  text: string,
  segments: unknown[],
  extraWords: string[],
): Snapshot {
  return {
    text,
    segments,
    extraWords,
    errors: parseGapMarkup(text, 'word-box').errors,
  }
}
