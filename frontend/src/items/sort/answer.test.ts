import { expect, test } from 'vitest'
import { check, fit, wordMarks } from './answer'

// The check before a send and the fit of an answer to the content (web-item-sort R5).

const content = {
  titles: ['Animals', 'Fruit'],
  words: ['pear', 'cat', 'apple', 'dog'],
}

test('[web-item-sort/R5-S4] `check` returns REQUIRED under the index of each loose word', () => {
  const required = ['REQUIRED']

  expect(check(undefined, content)).toEqual({
    0: required,
    1: required,
    2: required,
    3: required,
  })
  expect(check([null, ['cat']], content)).toEqual({
    0: required,
    2: required,
    3: required,
  })
  expect(
    check(
      [
        ['cat', 'dog'],
        ['apple', 'pear'],
      ],
      content,
    ),
  ).toEqual({})
  for (const corrupt of [null, 'x', {}, { titles: 5, words: 'y' }]) {
    expect(check([['cat']], corrupt)).toEqual({})
  }
})

test('[web-item-sort/R5-S2] `fit` keeps one list per column, each known word at its first place', () => {
  const words = content.words

  expect(
    fit(
      [
        ['cat', 'bird', 'cat'],
        ['cat', 'dog'],
      ],
      2,
      words,
    ),
  ).toEqual([['cat'], ['dog']])
  expect(fit([['cat']], 2, words)).toEqual([['cat'], []])
  expect(fit([['cat'], ['dog'], ['pear']], 2, words)).toEqual([
    ['cat'],
    ['dog'],
  ])
  expect(fit([null, ['apple']], 2, words)).toEqual([[], ['apple']])
  expect(fit([['pear', 5], 'x'], 2, words)).toEqual([['pear'], []])
})

const checkedOf = (
  answer: unknown,
  marks: unknown,
  acceptedAnswers: unknown,
) => ({ answer, marks, acceptedAnswers })

test('[web-item-sort/R6-S4] `wordMarks` knows a word by its text, with its checked column and right title', () => {
  const marks = wordMarks(
    checkedOf(
      [
        ['cat', 'apple'],
        ['dog', 'pear'],
      ],
      ['correct', 'wrong', 'wrong', 'correct'],
      [['Animals'], ['Fruit'], ['Animals'], ['Fruit']],
    ),
    2,
  )

  expect([...marks]).toEqual([
    ['cat', { mark: 'correct', column: 0 }],
    ['apple', { mark: 'wrong', column: 0, right: 'Fruit' }],
    ['dog', { mark: 'wrong', column: 1, right: 'Animals' }],
    ['pear', { mark: 'correct', column: 1 }],
  ])
  // a `null` column counts no word and keeps the indexes of the columns after it
  expect([
    ...wordMarks(checkedOf([null, ['apple']], ['correct'], [['Fruit']]), 2),
  ]).toEqual([['apple', { mark: 'correct', column: 1 }]])
})

test('[web-item-sort/R6-S5] `wordMarks` gives a repeated word none and a blank or missing title no text', () => {
  const marks = wordMarks(
    checkedOf(
      [['cat', 'cat', 'dog'], ['cat', 'apple'], ['pear']],
      ['wrong', 'correct', 'wrong', 'correct', 'wrong', 'wrong'],
      [['a'], ['a'], ['  '], ['a'], [], ['']],
    ),
    3,
  )

  expect([...marks]).toEqual([
    ['dog', { mark: 'wrong', column: 0 }],
    ['apple', { mark: 'wrong', column: 1 }],
    ['pear', { mark: 'wrong', column: 2 }],
  ])
})

const three = ['correct', 'correct', 'correct']
const threeLists = [['Animals'], ['Animals'], ['Fruit']]

test.each([
  { name: 'no checked answer', checked: undefined },
  { name: 'marks null', marks: null },
  { name: 'marks of one element', marks: ['correct'] },
  { name: 'marks with a number', marks: ['correct', 5] },
  { name: 'acceptedAnswers of three lists', acceptedAnswers: threeLists },
  {
    name: 'acceptedAnswers with a string',
    acceptedAnswers: [['Animals'], 'Fruit'],
  },
  { name: 'answer null', answer: null },
  {
    name: 'answer a string',
    answer: 'cat',
    marks: three,
    acceptedAnswers: threeLists,
  },
  { name: 'a number as a column', answer: [['cat'], 5] },
  {
    name: 'a number as a word',
    answer: [['cat', 5], ['apple']],
    marks: three,
    acceptedAnswers: threeLists,
  },
  {
    name: 'more columns than titles',
    answer: [['cat'], ['apple'], ['pear']],
    marks: three,
    acceptedAnswers: threeLists,
  },
  { name: 'all null', answer: null, marks: null, acceptedAnswers: null },
])(
  '[web-item-sort/R6-S5] `wordMarks` gives nothing and does not throw: $name',
  (row) => {
    const data = {
      answer: [['cat'], ['apple']] as unknown,
      marks: ['correct', 'correct'] as unknown,
      acceptedAnswers: [['Animals'], ['Fruit']] as unknown,
      ...row,
    }
    const checked = 'checked' in row ? undefined : data

    expect(wordMarks(checked, 2).size).toBe(0)
  },
)
