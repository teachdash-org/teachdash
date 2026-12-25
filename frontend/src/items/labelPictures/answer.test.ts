import i18next from 'i18next'
import { expect, test } from 'vitest'
import '../../i18n'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { check, fit, fits } from './answer'
import { unitMessage } from './answerMessages'
import { project } from './project'

// `fit`, `check` and the unit-error texts of the answer mode (web-item-label-pictures R5 to R7,
// the unit halves).

const pictures = [
  { mediaId: 'm1', label: 'cat' },
  { mediaId: 'm2', label: 'dog' },
  { mediaId: 'm3', label: 'Fox' },
]
const type = project({ mode: 'type', pictures })
// the pool order is made by the projection; pin it as the scenarios give it
const pool = (mode: 'pick' | 'drag') => ({
  ...project({ mode, pictures, extraLabels: ['bird'] }),
  labels: ['dog', 'bird', 'Fox', 'cat'],
})

test('[web-item-label-pictures/R5-S3] check marks every unlabelled picture of a type item, and nothing for a full answer', () => {
  expect(check(['cat', null, '  '], type)).toEqual({
    1: ['REQUIRED'],
    2: ['REQUIRED'],
  })
  expect(check(undefined, type)).toEqual({
    0: ['REQUIRED'],
    1: ['REQUIRED'],
    2: ['REQUIRED'],
  })
  expect(check([], type)).toEqual({
    0: ['REQUIRED'],
    1: ['REQUIRED'],
    2: ['REQUIRED'],
  })
  expect(check(['cat', 'dog', 'Fox'], type)).toBeUndefined()
  // a blank is whitespace in the backend's sense, a no-break space is a text
  expect(check(['cat', '\u00a0', '\t\n'], type)).toEqual({ 2: ['REQUIRED'] })
})

test('[web-item-label-pictures/R5-S3] check refuses a pick text that is not exactly a pool label, so display and refusal agree', () => {
  const content = pool('pick')
  expect(check(['cat', 'zebra', 'Fox'], content)).toEqual({ 1: ['REQUIRED'] })
  expect(check(['cat', 'DOG', 'Fox'], content)).toEqual({ 1: ['REQUIRED'] })
  expect(check(['cat', 'dog', 'Fox'], content)).toBeUndefined()
  expect(check(undefined, content)).toEqual({
    0: ['REQUIRED'],
    1: ['REQUIRED'],
    2: ['REQUIRED'],
  })
})

test('[web-item-label-pictures/R5-S5] check refuses a typed text over 100 UTF-16 units counted raw, never a blank one', () => {
  const two = project({ mode: 'type', pictures: pictures.slice(0, 2) })
  expect(check(['a'.repeat(101), 'a'.repeat(100)], two)).toEqual({
    0: ['TOO_LONG'],
  })
  expect(check(['😀'.repeat(50), 'x'], two)).toBeUndefined()
  expect(check(['😀'.repeat(51), 'x'], two)).toEqual({ 0: ['TOO_LONG'] })
  expect(check([`${'a'.repeat(99)}  `, 'x'], two)).toEqual({ 0: ['TOO_LONG'] })
  // a blank over 100 units is no label, not too long
  expect(check([' '.repeat(150), 'x'], two)).toEqual({ 0: ['REQUIRED'] })
  // the client does not refuse the characters the backend refuses (a 400 marks those)
  expect(check(['a\u0000b', 'a\ud800'], two)).toBeUndefined()
  // the texts: the key, with the limit; Russian keeps the no-break space
  expect(en.items.labelPictures.unitErrors.TOO_LONG).toBe(
    'The label is longer than {{max, number}} characters. Shorten it.',
  )
  expect(ru.items.labelPictures.unitErrors.TOO_LONG).toBe(
    'Подпись длиннее {{max, number}}\u00a0символов. Сократите её.',
  )
  expect(unitMessage('TOO_LONG', () => true)).toEqual({
    key: 'items.labelPictures.unitErrors.TOO_LONG',
    values: { max: 100 },
  })
  expect(
    i18next.t('items.labelPictures.unitErrors.TOO_LONG', { max: 100 }),
  ).toBe('The label is longer than 100 characters. Shorten it.')
})

test('[web-item-label-pictures/R6-S3] check marks every unplaced or not-in-the-pool entry of a drag item', () => {
  const content = pool('drag')
  expect(check(['cat', null, null], content)).toEqual({
    1: ['REQUIRED'],
    2: ['REQUIRED'],
  })
  expect(check(['cat', 'dog', 'Fox'], content)).toBeUndefined()
  expect(check(['cat', 'zebra', 'Fox'], content)).toEqual({ 1: ['REQUIRED'] })
  expect(check(undefined, content)).toEqual({
    0: ['REQUIRED'],
    1: ['REQUIRED'],
    2: ['REQUIRED'],
  })
  // a text used twice is placed once: the pool holds one
  expect(check(['cat', 'cat', 'Fox'], content)).toEqual({ 1: ['REQUIRED'] })
})

test('[web-item-label-pictures/R5-S1] fit pads or cuts to the picture count, keeps a typed text as stored and drops a pick text outside the pool', () => {
  expect(fit(undefined, type)).toEqual([null, null, null])
  expect(fit(['cat'], type)).toEqual(['cat', null, null])
  expect(fit(['cat', null, '  fox', 'x'], type)).toEqual(['cat', null, '  fox'])
  expect(fit(['cat', 5, {}], type)).toEqual(['cat', null, null])
  const content = pool('pick')
  expect(fit(['cat', 'zebra', 'Fox'], content)).toEqual(['cat', null, 'Fox'])
  expect(fit(['CAT', 7, 'Fox', 'x'], content)).toEqual([null, null, 'Fox'])
  expect(fits(['cat', null, 'Fox'], content)).toBe(true)
  expect(fits(['cat', 'zebra', 'Fox'], content)).toBe(false)
  expect(fits(['cat', null, 'Fox', 'x'], content)).toBe(false)
  expect(fits(['cat'], content)).toBe(false)
  expect(fits(undefined, content)).toBe(false)
  // a pool that lost a text: the same answer does not fit any more
  const renamed = { ...content, labels: ['pup', 'bird', 'Fox', 'cat'] }
  expect(fits(['cat', 'dog', 'Fox'], content)).toBe(true)
  expect(fits(['cat', 'dog', 'Fox'], renamed)).toBe(false)
  // a reordered pool of the same texts fits as it did
  expect(
    fits(['cat', 'dog', 'Fox'], {
      ...content,
      labels: ['cat', 'Fox', 'bird', 'dog'],
    }),
  ).toBe(true)
})

test('[web-item-label-pictures/R6-S1] fit places a drag text by an unused pool entry, in picture order, in any pool order', () => {
  const content = pool('drag')
  expect(fit(['cat', null, 'Fox'], content)).toEqual(['cat', null, 'Fox'])
  const other = { ...content, labels: ['cat', 'Fox', 'bird', 'dog'] }
  expect(fit(['cat', null, 'Fox'], other)).toEqual(['cat', null, 'Fox'])
  expect(fit(['cat', 'cat', 'dog'], content)).toEqual(['cat', null, 'dog'])
  expect(fit(['CAT', 'zebra', null], content)).toEqual([null, null, null])
  expect(fit(['cat', null, 'Fox', 'x'], content)).toEqual(['cat', null, 'Fox'])
  // texts that repeat in the pool are consumed one for each picture
  const corrupt = { ...content, labels: ['cat', 'cat', 'bird'] }
  expect(fit(['cat', 'cat', 'cat'], corrupt)).toEqual(['cat', 'cat', null])
  expect(fits(['cat', 'cat', null], corrupt)).toBe(true)
})

test('[web-item-label-pictures/R5-S6] The unit-error texts: own for REQUIRED and TOO_LONG, not-valid for the format codes and unknown ones, fieldErrors for the rest', () => {
  const has = (key: string) => key === 'fieldErrors.TOO_SHORT'
  expect(unitMessage('REQUIRED', has).key).toBe(
    'items.labelPictures.unitErrors.REQUIRED',
  )
  for (const code of ['INVALID_FORMAT', 'INVALID_TYPE', 'NO_SUCH_CODE']) {
    expect(unitMessage(code, has).key).toBe(
      'items.labelPictures.unitErrors.invalid',
    )
  }
  expect(unitMessage('TOO_SHORT', has)).toEqual({
    key: 'fieldErrors.TOO_SHORT',
    values: {},
  })
  expect(en.items.labelPictures.unitErrors.invalid).toBe(
    'This label is not valid. Reload the lesson and label this picture again.',
  )
  expect(ru.items.labelPictures.unitErrors.invalid).toBe(
    'Эта подпись недопустима. Загрузите урок заново и снова подпишите картинку.',
  )
})
