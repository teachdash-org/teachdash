import { expect, test } from 'vitest'
import { isBlank, matchingErrors, matchingMessages } from './messages'

// The check and the mapper of the matching Editor (web-item-matching R2), without the page.

// The characters `Character.isWhitespace` of Java reads as whitespace (what `String.isBlank` uses).
const JAVA_WHITESPACE = [
  ...range(0x09, 0x0d),
  ...range(0x1c, 0x20),
  0x1680,
  ...range(0x2000, 0x2006),
  ...range(0x2008, 0x200a),
  0x2028,
  0x2029,
  0x205f,
  0x3000,
]

function range(from: number, to: number) {
  return Array.from({ length: to - from + 1 }, (_, at) => from + at)
}

test('The blank test is that of String.isBlank for every UTF-16 code unit', () => {
  const blank = range(0, 0xffff).filter((code) =>
    isBlank(String.fromCharCode(code)),
  )
  expect(blank).toEqual(JAVA_WHITESPACE)
  // not whitespace there: the no-break space, the figure space, the narrow no-break space and
  // the byte-order mark; `trim()` would read all four as blank
  for (const code of [0xa0, 0x2007, 0x202f, 0xfeff]) {
    expect(isBlank(String.fromCharCode(code))).toBe(false)
  }
  expect(isBlank('')).toBe(true)
  expect(isBlank(' \t\u001f　')).toBe(true)
  expect(isBlank(' a ')).toBe(false)
})

const rows = (...pairs: [string, string][]) =>
  pairs.map(([left, right], at) => ({ id: at + 10, left, right }))

test('The check gives the count alone, then the blank and the repeat rules', () => {
  expect(matchingErrors(rows())).toEqual({ 'payload.pairs': ['REQUIRED'] })
  expect(matchingErrors(rows(['', '']))).toEqual({
    'payload.pairs': ['TOO_SHORT'],
  })
  expect(matchingErrors(rows(['a', 'x'], ['a', ' '], ['b', 'x']))).toEqual({
    'payload.pairs[1].left': ['INVALID_FORMAT'],
    'payload.pairs[1].right': ['REQUIRED'],
    'payload.pairs[2].right': ['INVALID_FORMAT'],
  })
  expect(matchingErrors(rows(['a', 'b'], ['b', 'a']))).toBeNull()
})

test('An over-long text is compared for no repeat and gives no message of its own', () => {
  const long = 'a'.repeat(101)
  expect(matchingErrors(rows([long, 'x'], [long, 'y']))).toBeNull()
  // 100 characters are not over-long and repeat
  const edge = 'a'.repeat(100)
  expect(matchingErrors(rows([edge, 'x'], [edge, 'y']))).toEqual({
    'payload.pairs[1].left': ['INVALID_FORMAT'],
  })
})

test('The mapper gives one message for an input, by row id, and none for a key it cannot place', () => {
  const snapshot = rows(['a', 'b'], ['c', 'd'])
  const placed = matchingMessages(
    {
      'payload.pairs[0].left': ['INVALID_FORMAT', 'REQUIRED'],
      'payload.pairs[0]': ['INVALID_TYPE'],
      'payload.pairs[1]': ['REQUIRED'],
      'payload.pairs[1].right': ['TOO_SHORT'],
      'payload.pairs[5].left': ['REQUIRED'],
      'payload.pairs[0].extra': ['UNKNOWN_FIELD'],
      payload: ['INVALID_FORMAT'],
      'payload.pairs': ['REQUIRED', 'TOO_SHORT', 'TOO_LONG'],
    },
    snapshot,
  )
  // the first code of the path in the order REQUIRED, TOO_LONG, INVALID_FORMAT; the side
  // message wins over the pair-level one
  expect(placed.left.get(10)?.key).toBe('items.matching.errors.left.REQUIRED')
  // the pair-level message goes under the left input that has none of its own
  expect(placed.left.get(11)).toEqual({
    key: 'fieldErrors.REQUIRED',
    values: {},
  })
  // a code with no message of its own falls back to the generic text
  expect(placed.right.get(11)?.key).toBe('fieldErrors.TOO_SHORT')
  expect([...placed.left.keys(), ...placed.right.keys()].sort()).toEqual([
    10, 11, 11,
  ])
  // the list: one message for the two count codes, one for too many
  expect(placed.list.map((message) => message.key)).toEqual([
    'items.matching.errors.tooFew',
    'items.matching.errors.tooMany',
  ])
})

const extras = (...texts: string[]) =>
  texts.map((text, at) => ({ id: at + 50, text }))

test('[web-item-matching/R2-S2] The repeat rule stops at the limit of its side, 100 for a left and 500 for a right', () => {
  const right = 'a'.repeat(500)
  expect(matchingErrors(rows(['x', right], ['y', right]))).toEqual({
    'payload.pairs[1].right': ['INVALID_FORMAT'],
  })
  const longer = 'a'.repeat(501)
  expect(matchingErrors(rows(['x', longer], ['y', longer]))).toBeNull()
  const rightOf101 = 'a'.repeat(101)
  expect(matchingErrors(rows(['x', rightOf101], ['y', rightOf101]))).toEqual({
    'payload.pairs[1].right': ['INVALID_FORMAT'],
  })
  const leftOf101 = 'a'.repeat(101)
  expect(matchingErrors(rows([leftOf101, 'x'], [leftOf101, 'y']))).toBeNull()
})

test('[web-item-matching/R7-S7] The check walks the extras after the pairs, against the rights seen there', () => {
  const pairs = rows(['go', 'идти'], ['walk', 'ходить'])
  expect(
    matchingErrors(pairs, extras('', 'идти', 'ехать', 'ехать', 'go', '  ')),
  ).toEqual({
    'payload.extraRights[0]': ['REQUIRED'],
    'payload.extraRights[1]': ['INVALID_FORMAT'],
    'payload.extraRights[3]': ['INVALID_FORMAT'],
    'payload.extraRights[5]': ['REQUIRED'],
  })
  // a right of 101 letters is within its limit, so an extra equal to it repeats it
  const within = 'a'.repeat(101)
  expect(
    matchingErrors(rows(['x', within], ['y', 'z']), extras(within)),
  ).toEqual({ 'payload.extraRights[0]': ['INVALID_FORMAT'] })
  // over 500 nothing is compared, and there is no count message for 11 extras
  const long = 'b'.repeat(501)
  expect(matchingErrors(pairs, extras(long, long))).toBeNull()
  expect(matchingErrors(rows(['x', long], ['y', 'z']), extras(long))).toBeNull()
  expect(matchingErrors(pairs, extras(...'abcdefghijk'.split('')))).toBeNull()
  // with one pair the count alone, whatever the extras hold
  expect(matchingErrors(rows(['a', 'b']), extras(''))).toEqual({
    'payload.pairs': ['TOO_SHORT'],
  })
})

test('[web-item-matching/R7-S8] The mapper places an extra by its row id and the list under its Add row', () => {
  const placed = matchingMessages(
    {
      'payload.extraRights[0]': ['REQUIRED'],
      'payload.extraRights[1]': ['INVALID_FORMAT', 'TOO_LONG'],
      'payload.extraRights[2]': ['INVALID_FORMAT'],
      'payload.extraRights[3]': ['INVALID_TYPE'],
      'payload.extraRights[9]': ['REQUIRED'],
      'payload.extraRights': ['TOO_LONG', 'INVALID_TYPE'],
    },
    rows(['a', 'b'], ['c', 'd']),
    extras('w', 'x', 'y', 'z'),
  )
  expect([...placed.extra]).toEqual([
    [
      50,
      { key: 'items.matching.errors.extra.REQUIRED', values: { max: '500' } },
    ],
    [
      51,
      { key: 'items.matching.errors.extra.TOO_LONG', values: { max: '500' } },
    ],
    [
      52,
      {
        key: 'items.matching.errors.extra.INVALID_FORMAT',
        values: { max: '500' },
      },
    ],
    [53, { key: 'fieldErrors.INVALID_TYPE', values: {} }],
  ])
  expect(placed.extraList).toEqual([
    { key: 'items.matching.errors.extra.tooMany', values: { max: '10' } },
    { key: 'fieldErrors.INVALID_TYPE', values: {} },
  ])
  // nothing of the extras lands on a pair
  expect([...placed.left, ...placed.right, ...placed.list]).toEqual([])
})
