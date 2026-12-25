import { expect, test } from 'vitest'
import { photoAnswerCheck } from './check'

const ID = '0b9a6d0e-3f5c-4c4e-9c2a-7d1e5f6a8b90'
const OTHER = '1c9d1054-7b67-4b4a-8e1f-3b4d5e6f7081'

test('the check of the value protocol: REQUIRED, NOT_ATTACHED, TOO_MANY, nothing', () => {
  const content = { prompt: 'x', maxPhotos: 2 }
  for (const value of [
    undefined,
    null,
    {},
    'x',
    5,
    { mediaIds: [] },
    { mediaIds: 'a' },
  ]) {
    expect(photoAnswerCheck(value, content)).toEqual({ 0: ['REQUIRED'] })
  }
  expect(photoAnswerCheck({ pending: true }, content)).toEqual({
    0: ['NOT_ATTACHED'],
  })
  expect(photoAnswerCheck({ mediaIds: [ID, OTHER, ID] }, content)).toEqual({
    0: ['TOO_MANY'],
  })
  expect(photoAnswerCheck({ mediaIds: [ID] }, content)).toBeUndefined()
  expect(photoAnswerCheck({ mediaIds: [ID, OTHER] }, content)).toBeUndefined()
  // with no usable limit no id count is over it
  expect(photoAnswerCheck({ mediaIds: [ID] }, { prompt: 'x' })).toBeUndefined()
})
