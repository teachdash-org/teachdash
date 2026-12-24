import { expect, test } from 'vitest'
import { voiceRecordingCheck } from './check'

test('the check of the value protocol: REQUIRED, NOT_ATTACHED, nothing', () => {
  const ID = '0b9a6d0e-3f5c-4c4e-9c2a-7d1e5f6a8b90'
  for (const value of [null, undefined, {}, 'x', 5, { mediaId: 5 }]) {
    expect(voiceRecordingCheck(value)).toEqual({ 0: ['REQUIRED'] })
  }
  expect(voiceRecordingCheck({ pending: true })).toEqual({
    0: ['NOT_ATTACHED'],
  })
  expect(voiceRecordingCheck({ mediaId: ID })).toBeUndefined()
})
