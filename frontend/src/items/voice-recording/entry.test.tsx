import { cleanup, render, screen, within } from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { ItemPicker } from '../../ui/ItemPicker'
import { entryFor, ITEM_TYPES } from '../registry'
import { voiceRecordingEntry } from './entry'

beforeEach(async () => {
  await i18next.changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
})

const ID = '0b9a6d0e-3f5c-4c4e-9c2a-7d1e5f6a8b90'

test.each([
  {
    ui: 'en',
    names: [
      'Voice',
      'Voice recording',
      'The student records the answer by voice.',
    ],
    prompt: 'Describe what students should record.',
    group: 'Recorded answers',
    photo: 'Photo answer',
  },
  {
    ui: 'ru',
    names: ['Голос', 'Запись голоса', 'Ученик записывает ответ голосом.'],
    prompt: 'Опишите, что ученикам нужно записать.',
    group: 'Ответ записью',
    photo: 'Ответ фотографией',
  },
])(
  '[web-item-voice-recording/R1-S1] The registry entry of the type, UI language $ui',
  async ({ ui, names, prompt, group, photo }) => {
    // given the registry and the UI language, when the entry is read
    await i18next.changeLanguage(ui)
    const entry = entryFor('voice-recording')

    // then it is the eighteenth entry (the nineteenth, Photo answer, follows), with the catalogue's names and icon
    expect(entry).toBe(voiceRecordingEntry)
    expect(ITEM_TYPES).toHaveLength(19)
    expect(ITEM_TYPES[17]).toBe(voiceRecordingEntry)
    expect(entry?.names).toEqual({
      short: 'items.types.voiceRecording.short',
      full: 'items.types.voiceRecording.full',
      description: 'items.types.voiceRecording.description',
    })
    expect([
      i18next.t(entry!.names.short),
      i18next.t(entry!.names.full),
      i18next.t(entry!.names.description),
    ]).toEqual(names)
    expect(entry?.icon).toBe('tVoiceRecording')

    // and initialPayload returns a new object each call, in the UI language whatever `lang`
    // is, with no `text` key
    for (const lang of ['en', 'ru']) {
      const first = entry?.initialPayload(lang)
      const second = entry?.initialPayload(lang)
      expect(first).toEqual({ prompt, timeLimitSeconds: 60 })
      expect(second).toEqual(first)
      expect(second).not.toBe(first)
      expect(first).not.toHaveProperty('text')
    }

    // and there is no draftPayload or draftFocus (image stays the only entry with draftFocus),
    // and there are answerBody, check and AnswerResult
    expect('draftPayload' in voiceRecordingEntry).toBe(false)
    expect('draftFocus' in voiceRecordingEntry).toBe(false)
    expect(
      ITEM_TYPES.filter((each) => 'draftFocus' in each).map(
        (each) => each.code,
      ),
    ).toEqual(['image'])
    expect(entry?.check).toBeTypeOf('function')
    expect(entry?.AnswerResult).toBeTypeOf('function')
    expect(entry?.answerBody?.({ mediaId: ID })).toEqual({ mediaId: ID })

    // and the outline text is the first non-blank line as written, "" for a blank or non-string
    // prompt and for null
    expect(
      entry?.outlineText({
        prompt: '\n\nFirst line\nSecond line',
        timeLimitSeconds: 60,
      }),
    ).toBe('First line')
    for (const payload of [{ prompt: '  \n ' }, { prompt: 5 }, {}, null]) {
      expect(entry?.outlineText(payload)).toBe('')
    }

    // and the picker lists it under "Recorded answers" first, followed by Photo answer, and as the entry before the last
    Element.prototype.scrollIntoView = vi.fn()
    render(<ItemPicker open onOpenChange={() => {}} onPick={() => {}} />)
    const recorded = within(screen.getByRole('list', { name: group }))
      .getAllByRole('button')
      .map((button) => button.textContent)
    expect(recorded).toEqual([
      expect.stringContaining(names[1]),
      expect.stringContaining(photo),
    ])
    const all = within(
      screen.getByRole('list', { name: i18next.t('items.picker.label') }),
    ).getAllByRole('button')
    expect(all).toHaveLength(19)
    expect(all.at(-2)?.textContent).toContain(names[1])
    expect(all.at(-1)?.textContent).toContain(photo)
  },
)
