import { cleanup, render, screen, within } from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { ItemPicker } from '../../ui/ItemPicker'
import { entryFor, ITEM_TYPES } from '../registry'
import { audioEntry } from './entry'

beforeEach(async () => {
  await i18next.changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
})

test.each([
  {
    ui: 'en',
    names: [
      'Audio',
      'Audio',
      'A recording to listen to, with an optional script.',
    ],
    group: 'Material',
    image: 'Image',
    video: 'Video',
    last: 'Picture labels',
  },
  {
    ui: 'ru',
    names: [
      'Аудио',
      'Аудио',
      'Запись для прослушивания, при желании с текстом.',
    ],
    group: 'Материал',
    image: 'Картинка',
    video: 'Видео',
    last: 'Подписи к картинкам',
  },
])(
  '[web-item-audio/R1-S1] The registry entry of the type, UI language $ui',
  async ({ ui, names, group, image, video, last }) => {
    // given the registry and the UI language, when the entry is read
    await i18next.changeLanguage(ui)
    const entry = entryFor('audio')

    // then it is the seventeenth entry, appended last, with the catalogue's names and icon
    expect(entry).toBe(audioEntry)
    expect(ITEM_TYPES).toHaveLength(17)
    expect(ITEM_TYPES[16]).toBe(audioEntry)
    expect(entry?.names).toEqual({
      short: 'items.types.audio.short',
      full: 'items.types.audio.full',
      description: 'items.types.audio.description',
    })
    expect([
      i18next.t(entry!.names.short),
      i18next.t(entry!.names.full),
      i18next.t(entry!.names.description),
    ]).toEqual(names)
    expect(entry?.icon).toBe('tAudio')

    // and initialPayload is null, each draftPayload call is a new object with no mediaId
    for (const lang of ['en', 'ru']) {
      expect(entry?.initialPayload(lang)).toBeNull()
    }
    const first = audioEntry.draftPayload?.('en')
    const second = audioEntry.draftPayload?.('ru')
    expect(first).toEqual({})
    expect(second).toEqual({})
    expect(second).not.toBe(first)
    expect(first).not.toHaveProperty('mediaId')

    // and the entry has no draftFocus, answerBody, check or AnswerResult; image stays the only
    // entry with draftFocus
    expect('draftFocus' in audioEntry).toBe(false)
    expect(entry?.answerBody).toBeUndefined()
    expect(entry?.check).toBeUndefined()
    expect(entry?.AnswerResult).toBeUndefined()
    expect('answerBody' in audioEntry).toBe(false)
    expect('check' in audioEntry).toBe(false)
    expect('AnswerResult' in audioEntry).toBe(false)
    expect(
      ITEM_TYPES.filter((each) => 'draftFocus' in each).map(
        (each) => each.code,
      ),
    ).toEqual(['image'])

    // and the picker lists it in "Material" after "Image" and before "Video", and not last
    Element.prototype.scrollIntoView = vi.fn()
    render(<ItemPicker open onOpenChange={() => {}} onPick={() => {}} />)
    const material = within(screen.getByRole('list', { name: group }))
      .getAllByRole('button')
      .map((button) => button.textContent)
    expect(material.slice(1, 4)).toEqual([
      expect.stringContaining(image),
      expect.stringContaining(names[1]),
      expect.stringContaining(video),
    ])
    const all = within(
      screen.getByRole('list', { name: i18next.t('items.picker.label') }),
    ).getAllByRole('button')
    expect(all).toHaveLength(17)
    expect(all.at(-1)?.textContent).toContain(last)
  },
)
