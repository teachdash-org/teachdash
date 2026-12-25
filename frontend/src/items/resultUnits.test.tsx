import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import {
  isAcceptedList,
  isMarkList,
  SLOT,
  unitMarks,
  withSlot,
} from './resultUnits'

afterEach(cleanup)

test('A mark list has one known mark per unit', () => {
  expect(isMarkList(['correct', 'wrong'], 2)).toBe(true)
  expect(isMarkList(['correct'], 2)).toBe(false)
  expect(isMarkList(['correct', 'unchecked'], 2)).toBe(false)
  expect(isMarkList(null, 0)).toBe(false)
})

test('An accepted list has one list of texts per unit', () => {
  expect(isAcceptedList([['a'], []], 2)).toBe(true)
  expect(isAcceptedList([['a']], 2)).toBe(false)
  expect(isAcceptedList([['a'], [1]], 2)).toBe(false)
  expect(isAcceptedList(['a', 'b'], 2)).toBe(false)
})

test('The node takes the place of the slot in the line', () => {
  const { container } = render(<p>{withSlot(`Right: ${SLOT}.`, <b>was</b>)}</p>)
  expect(container.innerHTML).toBe('<p>Right: <b>was</b>.</p>')
})

const checkedAs = (answer: unknown) => ({
  answer,
  marks: ['correct', 'wrong'],
  acceptedAnswers: [['a'], ['b', 'c']],
})
const first = { mark: 'correct', accepted: ['a'] }
const second = { mark: 'wrong', accepted: ['b', 'c'] }
const none = [undefined, undefined]

test.each([
  ['equal elements', ['a', 'x'], ['a', 'x'], [first, second]],
  ['one different element', ['a', 'x'], ['a', 'y'], [first, undefined]],
  ['a trailing space', ['a', 'x'], ['a ', 'x'], [undefined, second]],
  ['null and undefined', [null, 'x'], [undefined, 'x'], [first, second]],
  ['arrays in the same order', [[0, 1], []], [[0, 1], []], [first, second]],
  ['arrays in another order', [[0, 1], []], [[1, 0], []], [undefined, second]],
  ['a shorter value', ['a', 'x'], ['a'], [first, undefined]],
  ['a value that is not a list', ['a', 'x'], 'a', none],
  ['no value', ['a', 'x'], undefined, none],
  ['an answer of another length', ['a'], ['a', 'x'], none],
  ['an answer that is not a list', 'ax', ['a', 'x'], none],
  ['a null answer', null, ['a', 'x'], none],
])('A unit keeps its mark for %s', (_name, answer, value, marks) => {
  expect(unitMarks(checkedAs(answer), value, 2)).toEqual(marks)
})

test.each([
  ['null marks', { marks: null }],
  ['marks of one unit', { marks: ['correct'] }],
  ['marks of another kind', { marks: 'correct' }],
  ['a malformed mark', { marks: ['correct', 5] }],
  ['null accepted answers', { acceptedAnswers: null }],
  ['accepted answers of three units', { acceptedAnswers: [[], [], []] }],
  ['a malformed accepted list', { acceptedAnswers: [['a'], 'b'] }],
])('No unit is marked for %s', (_name, over) => {
  const checked = { ...checkedAs(['a', 'x']), ...over }
  expect(unitMarks(checked, ['a', 'x'], 2)).toEqual(none)
})

test('No unit is marked without a checked result', () => {
  expect(unitMarks(undefined, ['a', 'x'], 2)).toEqual(none)
})
