import { cleanup, render, screen, within } from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { ItemPicker } from '../../ui/ItemPicker'
import { entryFor, ITEM_TYPES } from '../registry'
import { photoAnswerEntry } from './entry'

beforeEach(async () => {
  await i18next.changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
})

const FIRST = '0b9a6d0e-3f5c-4c4e-9c2a-7d1e5f6a8b90'
const SECOND = '1c9d1054-7b67-4b4a-8e1f-3b4d5e6f7081'

test.each([
  {
    ui: 'en',
    names: [
      'Photo',
      'Photo answer',
      'The student sends photos of written work.',
    ],
    prompt: 'Describe what students should photograph.',
    group: 'Recorded answers',
    voice: 'Voice recording',
  },
  {
    ui: 'ru',
    names: [
      'Фото',
      'Ответ фотографией',
      'Ученик присылает фотографии письменной работы.',
    ],
    prompt: 'Опишите, что ученикам нужно сфотографировать.',
    group: 'Ответ записью',
    voice: 'Запись голоса',
  },
])(
  '[web-item-photo-answer/R1-S1] The registry entry of the type, UI language $ui',
  async ({ ui, names, prompt, group, voice }) => {
    // given the registry and the UI language, when the entry is read
    await i18next.changeLanguage(ui)
    const entry = entryFor('photo-answer')

    // then it is the nineteenth entry (the twentieth, Word list, follows), with the catalogue's names and icon
    expect(entry).toBe(photoAnswerEntry)
    expect(ITEM_TYPES).toHaveLength(20)
    expect(ITEM_TYPES[18]).toBe(photoAnswerEntry)
    expect(ITEM_TYPES.at(-2)).toBe(photoAnswerEntry)
    expect(entry?.names).toEqual({
      short: 'items.types.photoAnswer.short',
      full: 'items.types.photoAnswer.full',
      description: 'items.types.photoAnswer.description',
    })
    expect([
      i18next.t(entry!.names.short),
      i18next.t(entry!.names.full),
      i18next.t(entry!.names.description),
    ]).toEqual(names)
    expect(entry?.icon).toBe('tPhotoAnswer')

    // and initialPayload returns a new object each call, in the UI language whatever `lang` is
    for (const lang of ['en', 'ru']) {
      const first = entry?.initialPayload(lang)
      const second = entry?.initialPayload(lang)
      expect(first).toEqual({ prompt, maxPhotos: 1 })
      expect(second).toEqual(first)
      expect(second).not.toBe(first)
    }

    // and there is no draftPayload or draftFocus (image stays the only entry with draftFocus),
    // and there are answerBody, check and AnswerResult
    expect('draftPayload' in photoAnswerEntry).toBe(false)
    expect('draftFocus' in photoAnswerEntry).toBe(false)
    expect(
      ITEM_TYPES.filter((each) => 'draftFocus' in each).map(
        (each) => each.code,
      ),
    ).toEqual(['image'])
    expect(entry?.check).toBeTypeOf('function')
    expect(entry?.AnswerResult).toBeTypeOf('function')
    expect(entry?.answerBody?.({ mediaIds: [FIRST, SECOND] })).toEqual({
      mediaIds: [FIRST, SECOND],
    })
    expect(
      Object.keys(
        entry?.answerBody?.({ mediaIds: [FIRST], pending: true }) as object,
      ),
    ).toEqual(['mediaIds'])

    // and the outline text is the first non-blank line as written, "" for a blank or non-string
    // prompt and for null
    expect(
      entry?.outlineText({
        prompt: '\n\nFirst line\nSecond line',
        maxPhotos: 1,
      }),
    ).toBe('First line')
    for (const payload of [{ prompt: '  \n ' }, { prompt: 5 }, {}, null]) {
      expect(entry?.outlineText(payload)).toBe('')
    }

    // and the picker lists it under "Recorded answers" after "Voice recording", last of all
    Element.prototype.scrollIntoView = vi.fn()
    render(<ItemPicker open onOpenChange={() => {}} onPick={() => {}} />)
    const recorded = within(screen.getByRole('list', { name: group }))
      .getAllByRole('button')
      .map((button) => button.textContent)
    expect(recorded).toEqual([
      expect.stringContaining(voice),
      expect.stringContaining(names[1]),
    ])
    const all = within(
      screen.getByRole('list', { name: i18next.t('items.picker.label') }),
    ).getAllByRole('button')
    expect(all).toHaveLength(19)
    expect(all.at(-1)?.textContent).toContain(names[1])
  },
)
