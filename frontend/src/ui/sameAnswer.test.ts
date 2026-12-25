import { expect, test } from 'vitest'
import { sameAnswer } from './sameAnswer'

const plain = {}
const upload = {
  answerBody: (value: { mediaId?: string } | null) => ({
    mediaId: value?.mediaId,
  }),
}

test('equal values are the same answer and different values are not', () => {
  expect(sameAnswer(plain, ['go', ''], ['go', ''])).toBe(true)
  expect(sameAnswer(plain, ['go', ''], ['go', 'x'])).toBe(false)
  expect(sameAnswer(plain, ['go', 'x'], ['x', 'go'])).toBe(false)
})

test('a trailing space makes another answer', () => {
  expect(sameAnswer(plain, 'go', 'go ')).toBe(false)
})

test('the body of the entry is compared, not the value', () => {
  expect(
    sameAnswer(upload, { mediaId: 'a', name: 'one' }, { mediaId: 'a' }),
  ).toBe(true)
  expect(sameAnswer(upload, { mediaId: 'a' }, { mediaId: 'b' })).toBe(false)
  expect(sameAnswer(upload, { mediaId: 'a' }, null)).toBe(false)
})

test('undefined is read as null', () => {
  expect(sameAnswer(plain, undefined, null)).toBe(true)
  expect(sameAnswer(upload, undefined, null)).toBe(true)
  expect(sameAnswer(plain, undefined, '')).toBe(false)
})

test('a take in progress equals nothing, itself included', () => {
  const pending = { pending: true }
  expect(sameAnswer(upload, pending, null)).toBe(false)
  expect(sameAnswer(upload, null, pending)).toBe(false)
  expect(sameAnswer(plain, pending, pending)).toBe(false)
})
