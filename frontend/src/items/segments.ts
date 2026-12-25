import { firstLine } from './text'

// Helpers over the `segments` of a gap-style payload (gap fill and the dropdown), total over a
// corrupt payload: nothing here throws.

export function segmentsOf(payload: unknown): unknown[] {
  const segments =
    typeof payload === 'object' && payload !== null
      ? (payload as { segments?: unknown }).segments
      : undefined
  return Array.isArray(segments) ? segments : []
}

export function typeOf(segment: unknown): unknown {
  return typeof segment === 'object' && segment !== null
    ? (segment as { type?: unknown }).type
    : undefined
}

// Whether the segment at `index` starts the text or a line: nothing stands before it, or the
// text before it ends with a line break.
export function atLineStart(segments: unknown[], index: number): boolean {
  if (index === 0) return true
  const before = segments[index - 1]
  if (typeOf(before) !== 'text') return false
  const { text } = before as { text?: unknown }
  return typeof text === 'string' && text.endsWith('\n')
}

// Whether the text after the segment at `index` starts with whitespace; false before
// punctuation, another gap or the end.
export function spaceFollows(segments: unknown[], index: number): boolean {
  const after = segments[index + 1]
  if (typeOf(after) !== 'text') return false
  const { text } = after as { text?: unknown }
  return typeof text === 'string' && /^\s/.test(text)
}

// The row's text: the segments joined with each gap as `___`, then the first non-blank line;
// a corrupt payload or segment never throws (web-content-items R11-S6).
export function outlineText(payload: unknown): string {
  return firstLine(
    segmentsOf(payload)
      .map((segment) =>
        typeOf(segment) === 'gap'
          ? '___'
          : typeOf(segment) === 'text' &&
              typeof (segment as { text?: unknown }).text === 'string'
            ? (segment as { text: string }).text
            : '',
      )
      .join(''),
  )
}
