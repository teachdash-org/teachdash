import { cleanup, render, screen, within } from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { ItemPicker } from '../../ui/ItemPicker'
import { entryFor, ITEM_TYPES } from '../registry'
import { imageEntry } from './entry'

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
    names: ['Image', 'Image', 'A picture with a caption.'],
    group: 'Material',
    theory: 'Theory',
    audio: 'Audio',
  },
  {
    ui: 'ru',
    names: ['Картинка', 'Изображение', 'Картинка с подписью.'],
    group: 'Материал',
    theory: 'Теория',
    audio: 'Аудио',
  },
])(
  '[web-item-image/R1-S1] The registry entry of the type, UI language $ui',
  async ({ ui, names, group, theory, audio }) => {
    // given the registry and the UI language, when the entry is read
    await i18next.changeLanguage(ui)
    const entry = entryFor('image')

    // then it is the sixteenth entry (Audio is appended after it), with the catalogue's names and icon
    expect(entry).toBe(imageEntry)
    expect(ITEM_TYPES).toHaveLength(17)
    expect(ITEM_TYPES[15]).toBe(imageEntry)
    expect(entry?.names).toEqual({
      short: 'items.types.image.short',
      full: 'items.types.image.full',
      description: 'items.types.image.description',
    })
    expect([
      i18next.t(entry!.names.short),
      i18next.t(entry!.names.full),
      i18next.t(entry!.names.description),
    ]).toEqual(names)
    expect(entry?.icon).toBe('tImage')

    // and initialPayload is null, each draftPayload call is a new object with no mediaId
    for (const lang of ['en', 'ru']) {
      expect(entry?.initialPayload(lang)).toBeNull()
    }
    const first = imageEntry.draftPayload?.('en')
    const second = imageEntry.draftPayload?.('ru')
    expect(first).toEqual({})
    expect(second).toEqual({})
    expect(second).not.toBe(first)
    expect(first).not.toHaveProperty('mediaId')
    expect(entry).toHaveProperty('draftFocus', 'editor')
    expect(entry?.answerBody).toBeUndefined()
    expect(entry?.check).toBeUndefined()
    expect(entry?.AnswerResult).toBeUndefined()
    expect('answerBody' in imageEntry).toBe(false)
    expect('check' in imageEntry).toBe(false)
    expect('AnswerResult' in imageEntry).toBe(false)

    // and the picker lists it in "Material" after "Theory" and before "Audio", and not last
    Element.prototype.scrollIntoView = vi.fn()
    render(<ItemPicker open onOpenChange={() => {}} onPick={() => {}} />)
    const material = within(screen.getByRole('list', { name: group }))
      .getAllByRole('button')
      .map((button) => button.textContent)
    expect(material.slice(0, 3)).toEqual([
      expect.stringContaining(theory),
      expect.stringContaining(names[1]),
      expect.stringContaining(audio),
    ])
    const all = within(
      screen.getByRole('list', { name: i18next.t('items.picker.label') }),
    ).getAllByRole('button')
    expect(all).toHaveLength(17)
    expect(all.at(-1)?.textContent).toContain(
      ui === 'en' ? 'Picture labels' : 'Подписи к картинкам',
    )
  },
)
