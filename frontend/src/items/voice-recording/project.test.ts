import { expect, test } from 'vitest'
import { project } from './project'

test('[web-item-voice-recording/R1-S2] `project` gives the content a student can use and drops the rest', () => {
  // given the payloads, when `project` is called with each, then text is present only when it
  // is a non-blank string and the limit only when it is an integer from 1 to 180
  expect(
    project({ prompt: 'Read.', text: 'The cat sat.', timeLimitSeconds: 90 }),
  ).toEqual({ prompt: 'Read.', text: 'The cat sat.', timeLimitSeconds: 90 })
  const blank = project({
    prompt: 'Read.',
    text: '  \n ',
    timeLimitSeconds: 60,
  })
  expect(blank).toEqual({ prompt: 'Read.', timeLimitSeconds: 60 })
  expect('text' in blank).toBe(false)
  expect(project({ prompt: 5, timeLimitSeconds: 0 })).toEqual({ prompt: '' })
  expect(project({ prompt: 'Read.', timeLimitSeconds: 181 })).toEqual({
    prompt: 'Read.',
  })
  expect(project({ prompt: 'Read.', timeLimitSeconds: '60' })).toEqual({
    prompt: 'Read.',
  })
  expect(project(null)).toEqual({ prompt: '' })

  // and the text is kept as written, the bounds 1 and 180 are usable, a fraction is not
  expect(project({ prompt: 'a', text: '  x ' }).text).toBe('  x ')
  expect(project({ prompt: 'a', timeLimitSeconds: 1 }).timeLimitSeconds).toBe(1)
  expect(project({ prompt: 'a', timeLimitSeconds: 180 }).timeLimitSeconds).toBe(
    180,
  )
  expect(project({ prompt: 'a', timeLimitSeconds: 1.5 })).toEqual({
    prompt: 'a',
  })

  // and no shape throws
  for (const payload of [
    undefined,
    3,
    'x',
    [],
    [1],
    { timeLimitSeconds: NaN },
  ]) {
    expect(() => project(payload)).not.toThrow()
  }
})
