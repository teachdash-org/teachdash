import { expect, test } from 'vitest'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { leaves } from '../../i18n/bundleTools'

const NBSP = '\u00a0'

const PLURAL = /_(one|few|many|other)$/

function keysOf(bundle: typeof en | typeof ru) {
  return leaves(bundle.items.voiceRecording).map(
    ([key, text]) => [key, text] as const,
  )
}

// Labels and buttons that are not sentences.
const NO_STOP = new Set([
  'promptLabel',
  'textLabel',
  'limitLabel',
  'view.textLabel',
  'record',
  'stop',
  'cancel',
  'recording.label',
  'recording.left',
  'recording.progress',
  'announce.left',
  'review.label',
  'review.length',
  'use',
  'again',
  'dialog.title',
  'dialog.keep',
  'dialog.confirm',
  'result.sent',
  'uploading',
  'uploadingButton',
])

test('[web-item-voice-recording/R3-S11] The strings of the type exist in English and Russian', () => {
  // given the two bundles, when every key under items.voiceRecording is read
  const english = keysOf(en)
  const russian = keysOf(ru)
  const names = (rows: ReadonlyArray<readonly [string, string]>) =>
    rows.map(([key]) => key)

  // then both have the same keys for the non-plural ones, each with a non-empty text
  const plain = (rows: ReadonlyArray<readonly [string, string]>) =>
    names(rows).filter((key) => !PLURAL.test(key))
  expect(plain(russian)).toEqual(plain(english))
  for (const [key, text] of [...english, ...russian]) {
    expect(text.trim(), key).not.toBe('')
  }
  expect(en.items.placeholder['voice-recording']).toBeTruthy()
  expect(ru.items.placeholder['voice-recording']).toBeTruthy()

  // and every message ends with a full stop (labels and buttons excepted)
  for (const rows of [english, russian]) {
    for (const [key, text] of rows) {
      if (PLURAL.test(key) || NO_STOP.has(key)) continue
      const sentence = /[.…]$/.test(text)
      expect(sentence, key).toBe(true)
    }
  }
  expect(en.items.placeholder['voice-recording']).toMatch(/\.$/)
  expect(ru.items.placeholder['voice-recording']).toMatch(/\.$/)

  // and the Russian plural keys of the time words have one, few, many and other
  const forms = (unit: string) =>
    names(russian)
      .filter((key) => key.startsWith(`duration.${unit}_`))
      .map((key) => key.split('_')[1])
      .sort()
  for (const unit of ['minutes', 'seconds', 'minutesUpTo', 'secondsUpTo']) {
    expect(forms(unit)).toEqual(['few', 'many', 'one', 'other'])
  }

  // and the Russian texts use « » quotes and U+00A0 between a number and its unit
  for (const [key, text] of russian) {
    expect(text, key).not.toMatch(/["“”]/)
    if (/^duration\./.test(key)) expect(text, key).toContain(`}}${NBSP}`)
  }
  const hint = ru.items.voiceRecording.limitHint
  expect(hint).toContain(`3${NBSP}минут`)
  expect(ru.items.voiceRecording.errors.prompt.TOO_LONG).toContain(
    `}}${NBSP}символов`,
  )

  // and the quoted button names are taken from ui.tryAgain and items.voiceRecording.use, so
  // they never drift: the texts hold the placeholders, not the button words
  for (const bundle of [en, ru]) {
    const own = bundle.items.voiceRecording
    expect(own.denied).toContain('{{retry}}')
    expect(own.noMic).toContain('{{retry}}')
    expect(own.errors.network).toContain('{{use}}')
    expect(own.answerErrors.REQUIRED).toContain('{{use}}')
    expect(own.answerErrors.NOT_ATTACHED).toContain('{{use}}')
    expect(own.denied).not.toContain(bundle.ui.tryAgain)
    expect(own.answerErrors.REQUIRED).not.toContain(own.use)
  }
})
