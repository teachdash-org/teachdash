import { createElement, Fragment, type ReactNode } from 'react'

const MARKS = ['correct', 'wrong']

export function isMarkList(
  value: unknown,
  count: number,
): value is ('correct' | 'wrong')[] {
  return (
    Array.isArray(value) &&
    value.length === count &&
    value.every((mark) => typeof mark === 'string' && MARKS.includes(mark))
  )
}

export function isAcceptedList(
  value: unknown,
  count: number,
): value is string[][] {
  return (
    Array.isArray(value) &&
    value.length === count &&
    value.every(
      (list) =>
        Array.isArray(list) && list.every((word) => typeof word === 'string'),
    )
  )
}

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

export type UnitResult = { mark: 'correct' | 'wrong'; accepted: string[] }

// The result of each unit that still holds the value it was checked for. It never throws:
// a View calls it, and a throw there would drop the whole item.
export function unitMarks(
  checked:
    { answer: unknown; marks: unknown; acceptedAnswers: unknown } | undefined,
  value: unknown,
  count: number,
): (UnitResult | undefined)[] {
  const none = Array.from({ length: count }, () => undefined)
  if (!checked) return none
  const { answer, marks, acceptedAnswers } = checked
  if (
    !isMarkList(marks, count) ||
    !isAcceptedList(acceptedAnswers, count) ||
    !Array.isArray(answer) ||
    answer.length !== count ||
    !Array.isArray(value)
  ) {
    return none
  }
  return marks.map((mark, at) =>
    same(value[at], answer[at])
      ? { mark, accepted: acceptedAnswers[at] }
      : undefined,
  )
}

// Joins the right answers with the format of the content language; a malformed language
// (a RangeError) falls back to the UI language (web-student-content R5-S8).
export function listOf(words: string[], lang: string, ui: string): string {
  try {
    return new Intl.ListFormat(lang, { type: 'disjunction' }).format(words)
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return new Intl.ListFormat(ui, { type: 'disjunction' }).format(words)
  }
}

// A character no text holds: pass it as the interpolated value, then `withSlot` puts a node
// in its place.
export const SLOT = '\u0000'

export function withSlot(line: string, node: ReactNode): ReactNode[] {
  return line
    .split(SLOT)
    .flatMap((part, index) =>
      index === 0
        ? [part]
        : [createElement(Fragment, { key: 'slot' }, node), part],
    )
}
