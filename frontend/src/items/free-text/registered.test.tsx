import { cleanup } from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, expect, test } from 'vitest'
import '../../i18n'
import { ITEM_TYPES, entryFor } from '../registry'
import { freeTextEntry } from './entry'

// web-item-free-text R1-S1 over the application's registry: the entry's own parts are tested
// in `entry.test.tsx`; here is its place among the registered types.

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
})

test.each([
  { ui: 'en', placeholder: 'Write the task for students here.' },
  { ui: 'ru', placeholder: 'Напишите здесь задание для учеников.' },
])(
  '[web-item-free-text/R1-S1] The application registry holds the free-text entry as the seventh, UI language $ui',
  async ({ ui, placeholder }) => {
    await i18next.changeLanguage(ui)

    // the seventh entry (index 6), after the six earlier types in the catalogue's order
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
    expect(ITEM_TYPES[6]).toBe(freeTextEntry)
    expect(entryFor('free-text')).toBe(freeTextEntry)

    // the names are the catalogue's keys and the icon is tFreeText
    const entry = ITEM_TYPES[6]
    expect(entry.names).toEqual({
      short: 'items.types.freeText.short',
      full: 'items.types.freeText.full',
      description: 'items.types.freeText.description',
    })
    expect(entry.icon).toBe('tFreeText')

    // both calls give the starting prompt of the UI language, no limit key, no draft
    expect(entry.initialPayload('en')).toEqual({ prompt: placeholder })
    expect(entry.initialPayload('ru')).toEqual({ prompt: placeholder })
    expect('draftPayload' in entry).toBe(false)
    expect(typeof entry.AnswerResult).toBe('function')
    expect(typeof entry.check).toBe('function')
    expect(entry.answerBody).toBeUndefined()
  },
)
