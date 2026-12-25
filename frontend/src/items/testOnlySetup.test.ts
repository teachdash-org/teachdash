import { expect, test } from 'vitest'
import { ITEM_TYPES } from './registry'

// The marker string of the fixture registry (e2e/fixtures/typeCatalogue/entry.tsx); task 3.2
// searches `frontend/dist` for it after the build.
const MARKER = 'teachdash-fixture-type-catalogue-registry'

const sources = import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/*.test.*'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>
const fixture = import.meta.glob('/e2e/fixtures/typeCatalogue/entry.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

test('[web-content-items/R13-S4] The test-only setup does not reach production', () => {
  // the production registry holds the nineteen codes only
  expect(ITEM_TYPES.map((entry) => entry.code)).toEqual([
    'theory',
    'gap-fill',
    'dropdown',
    'matching',
    'test',
    'numeric',
    'free-text',
    'true-false',
    'reorder',
    'sort',
    'gap-fill-word-box',
    'video',
    'link',
    'embed',
    'label-pictures',
    'image',
    'audio',
    'voice-recording',
    'photo-answer',
    'wordlist',
  ])

  // no file under src imports from the e2e folder
  const importing = Object.entries(sources)
    .filter(([, source]) =>
      /(?:from|import)\s*\(?\s*['"][^'"]*\be2e\//.test(source),
    )
    .map(([path]) => path)
  expect(Object.keys(sources).length).toBeGreaterThan(50)
  expect(importing).toEqual([])

  // the fixture registry carries the marker (the grep of `dist` after the build finds none)
  const entry = Object.values(fixture)
  expect(entry).toHaveLength(1)
  expect(entry[0]).toContain(MARKER)
  // and no source of the application knows the marker
  expect(
    Object.entries(sources)
      .filter(([, source]) => source.includes(MARKER))
      .map(([path]) => path),
  ).toEqual([])
})
