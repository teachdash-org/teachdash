import { expect, test } from 'vitest'
import { outlineText, project } from './project'

const ID = '0b9a6d0e-3f5c-4c4e-9c2a-7d1e5f6a8b90'

test('[web-item-audio/R4-S1] `project` builds the student content from the payload', () => {
  // given `project` of the entry, when it is called with a full payload
  expect(
    project({ mediaId: ID, script: 'Hello', scriptHidden: false }),
  ).toEqual({ url: `/api/media/${ID}`, script: 'Hello' })

  // then a hidden, absent or blank script gives the url alone, with no `script` key
  for (const payload of [
    { mediaId: ID, script: 'Hello', scriptHidden: true },
    { mediaId: ID },
    { mediaId: ID, script: '' },
    { mediaId: ID, script: '  ' },
  ]) {
    const content = project(payload)
    expect(content).toEqual({ url: `/api/media/${ID}` })
    expect('script' in content).toBe(false)
  }

  // and an upper-case, malformed or path-like id and every other shape give `{}`, none throwing
  for (const payload of [
    { mediaId: ID.toUpperCase(), script: 'Hello' },
    { mediaId: 'not-an-id' },
    { mediaId: `${ID}/x` },
    { mediaId: `../${ID}` },
    { mediaId: `${ID}\n` },
    { mediaId: 5 },
    null,
    undefined,
    'text',
    [ID],
  ]) {
    const content = project(payload)
    expect(content).toEqual({})
    expect('url' in content).toBe(false)
  }

  // and the script is passed as typed, never trimmed, and U+00A0 only is not blank
  expect(project({ mediaId: ID, script: '  Hi \n' })).toEqual({
    url: `/api/media/${ID}`,
    script: '  Hi \n',
  })
  expect(project({ mediaId: ID, script: '\u00a0' })).toEqual({
    url: `/api/media/${ID}`,
    script: '\u00a0',
  })
})

test('[web-item-audio/R4-S5] `outlineText` takes the first non-blank line', () => {
  // given `outlineText`, when it is called with each payload of the scenario
  // then it returns the first non-blank line, cut at both ends
  expect(outlineText({ script: '\n\n  First line \nSecond' })).toBe(
    'First line',
  )

  // and a script of U+00A0 only is not blank (as isBlank says) and is kept, not cut by trim()
  expect(outlineText({ script: '\u00a0' })).toBe('\u00a0')

  // and nothing usable gives "", never throwing
  expect(outlineText({ mediaId: ID })).toBe('')
  expect(outlineText({ script: 5 })).toBe('')
  expect(outlineText(null)).toBe('')
})
