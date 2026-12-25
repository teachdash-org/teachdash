import { expect, test } from 'vitest'
import { project } from './project'

test('[web-item-photo-answer/R1-S2] `project` gives the student content and drops what a student cannot use', () => {
  // given the payloads, when `project` is called with each
  const prompt = 'Photograph it.'
  expect(project({ prompt, maxPhotos: 3 })).toEqual({ prompt, maxPhotos: 3 })

  // then `maxPhotos` is present only when it is a JSON integer from 1 to 5
  for (const maxPhotos of [0, 6, '3', 2.5]) {
    const content = project({ prompt, maxPhotos })
    expect(content).toEqual({ prompt })
    expect('maxPhotos' in content).toBe(false)
  }
  expect(project({ prompt, maxPhotos: 1 }).maxPhotos).toBe(1)
  expect(project({ prompt, maxPhotos: 5 }).maxPhotos).toBe(5)

  // and a non-string prompt and null give an empty prompt, the call is total
  expect(project({ prompt: 5, maxPhotos: 1 })).toEqual({
    prompt: '',
    maxPhotos: 1,
  })
  expect(project({ prompt: 5 })).toEqual({ prompt: '' })
  expect(project(null)).toEqual({ prompt: '' })
  expect(project([])).toEqual({ prompt: '' })

  // and the prompt is kept as written, never trimmed
  expect(project({ prompt: '  x \n' }).prompt).toBe('  x \n')
})
