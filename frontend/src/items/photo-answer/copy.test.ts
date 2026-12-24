import { expect, test } from 'vitest'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { leaves } from '../../i18n/bundleTools'

const NBSP = '\u00a0'

const PLURAL = /_(one|few|many|other)$/

function keysOf(bundle: typeof en | typeof ru) {
  return leaves(bundle.items.photoAnswer).map(
    ([key, text]) => [key, text] as const,
  )
}

// Labels and buttons that are not sentences.
const NO_STOP = new Set([
  'promptLabel',
  'maxPhotosLabel',
  'view.previewButton',
  'view.take',
  'view.choose',
  'view.count',
  'tile.name',
  'tile.progress',
  'tile.uploaded',
  'tile.remove',
  'tile.removeNamed',
  'tile.cancelNamed',
  'tile.retryNamed',
  'result.label',
  'result.open',
])

test('[web-item-photo-answer/R3-S12] The strings of the type exist in English and Russian', () => {
  // given the two bundles, when every key under items.photoAnswer is read
  const english = keysOf(en)
  const russian = keysOf(ru)
  const names = (rows: ReadonlyArray<readonly [string, string]>) =>
    rows.map(([key]) => key)

  // then both have the same keys for the non-plural ones, each with a non-empty text
  const plain = (rows: ReadonlyArray<readonly [string, string]>) =>
    names(rows).filter((key) => !PLURAL.test(key))
  expect(plain(russian)).toEqual(plain(english))
  expect(plain(english).length).toBeGreaterThan(30)
  for (const [key, text] of [...english, ...russian]) {
    expect(text.trim(), key).not.toBe('')
  }
  expect(en.items.placeholder['photo-answer']).toBeTruthy()
  expect(ru.items.placeholder['photo-answer']).toBeTruthy()

  // and every message ends with a full stop (labels and buttons excepted)
  for (const rows of [english, russian]) {
    for (const [key, text] of rows) {
      const base = key.replace(PLURAL, '')
      if (NO_STOP.has(base)) continue
      expect(/[.…]$/.test(text), key).toBe(true)
    }
  }
  expect(en.items.placeholder['photo-answer']).toMatch(/\.$/)
  expect(ru.items.placeholder['photo-answer']).toMatch(/\.$/)

  // and the plural keys have one and other in English, one, few, many and other in Russian
  const forms = (rows: ReadonlyArray<readonly [string, string]>, key: string) =>
    names(rows)
      .filter((name) => name.startsWith(`${key}_`))
      .map((name) => name.split('_')[1])
      .sort()
  for (const key of ['view.extra', 'view.overLimit', 'announce.added']) {
    expect(forms(english, key)).toEqual(['one', 'other'])
    expect(forms(russian, key)).toEqual(['few', 'many', 'one', 'other'])
  }

  // and the Russian texts use « » quotes and U+00A0 between a number and its unit
  for (const [key, text] of russian) {
    expect(text, key).not.toMatch(/["“”]/)
  }
  expect(ru.items.photoAnswer.errors.prompt.TOO_LONG).toContain(
    `}}${NBSP}символов`,
  )
  expect(ru.items.photoAnswer.view.overLimit_one).toContain(
    `{{count}}${NBSP}фото`,
  )

  // and the quoted button names are taken from ui.tryAgain, so they never drift: the texts hold
  // the placeholder, not the button words
  for (const bundle of [en, ru]) {
    const own = bundle.items.photoAnswer.errors
    expect(own.network).toContain('{{retry}}')
    expect(own.generic).toContain('{{retry}}')
    expect(own.network).not.toContain(bundle.ui.tryAgain)
    expect(own.generic).not.toContain(bundle.ui.tryAgain)
  }
})
