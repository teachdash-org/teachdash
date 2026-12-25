import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, expect, test, vi } from 'vitest'
import '../../i18n'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { ItemPicker, useItemPicker } from '../../ui/ItemPicker'
import { ITEM_TYPES, entryFor } from '../registry'
import { wordBoxEntry } from './entry'

// web-item-word-box R1-S1 (the entry's place in the application's registry) and R4-S1 (the
// picker part) over the application's registry: the entry's own parts are tested in
// `entry.test.tsx`; the picker at 80rem and at 360 px is a browser test of
// `e2e/itemWordBox.spec.ts`.

const picked = vi.fn()

afterEach(async () => {
  cleanup()
  picked.mockReset()
  vi.restoreAllMocks()
  await i18next.changeLanguage('en')
})

function Harness() {
  const pickers = useItemPicker()
  return (
    <section aria-label="part">
      <ItemPicker {...pickers.propsFor('p1')} onPick={picked} />
    </section>
  )
}

test.each([
  { ui: 'en', texts: en },
  { ui: 'ru', texts: ru },
])(
  '[web-item-word-box/R1-S1] The registry holds the word-box entry as the eleventh, after Sorting into columns, UI language $ui',
  async ({ ui, texts }) => {
    // given the application's registry
    await i18next.changeLanguage(ui)

    // when the entry of the code gap-fill-word-box is read
    const entry = entryFor('gap-fill-word-box')

    // then it is the eleventh entry (index 10), after Sorting into columns, which stays the tenth
    expect(entry).toBe(wordBoxEntry)
    expect(ITEM_TYPES.at(10)).toBe(wordBoxEntry)
    expect(ITEM_TYPES).toHaveLength(20)
    expect(ITEM_TYPES.at(9)?.code).toBe('sort')
    expect(ITEM_TYPES.map((item) => item.code)).toEqual([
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

    // and its names are the catalogue's keys and the texts of the language
    expect(wordBoxEntry.names).toEqual({
      short: 'items.types.gapFillWordBox.short',
      full: 'items.types.gapFillWordBox.full',
      description: 'items.types.gapFillWordBox.description',
    })
    expect(texts.items.types.gapFillWordBox.full).toBe(
      ui === 'en' ? 'Gap fill with a word box' : 'Пропуски со списком слов',
    )
    expect(wordBoxEntry.icon).toBe('tWordBox')
  },
)

test.each([
  { ui: 'en', texts: en },
  { ui: 'ru', texts: ru },
])(
  '[web-item-word-box/R4-S1] The picker lists "Gap fill with a word box" after "List choice" in the group "Gaps", UI language $ui',
  async ({ ui, texts }) => {
    // given the application's registry
    await i18next.changeLanguage(ui)
    Element.prototype.scrollIntoView = vi.fn()
    render(<Harness />)

    // when the picker is opened
    fireEvent.click(
      within(screen.getByRole('region', { name: 'part' })).getByRole('button', {
        name: texts.items.add,
      }),
    )

    // then the group "Gaps" lists Gap fill, List choice and Gap fill with a word box, each with an icon
    const list = screen.getByRole('list', { name: texts.items.picker.label })
    const group = within(list).getByRole('list', {
      name: texts.items.groups.gaps,
    })
    const buttons = within(group).getAllByRole('button')
    expect(buttons.map((button) => button.textContent)).toEqual(
      [
        texts.items.types.gapFill,
        texts.items.types.dropdown,
        texts.items.types.gapFillWordBox,
      ].map((type) => `${type.full}${type.description}`),
    )
    expect(buttons[2].textContent).toContain(
      ui === 'en'
        ? 'The student fills the gaps from a box of words.'
        : 'Ученик заполняет пропуски словами из набора.',
    )
    for (const button of buttons) {
      expect(button.querySelector('svg')).not.toBeNull()
    }

    // and "Questions" keeps its four entries, and the panel has nineteen buttons, Sorting into
    // columns the sixteenth, Picture labels the seventeenth, Voice recording the eighteenth and Photo answer the last
    expect(
      within(
        within(list).getByRole('list', { name: texts.items.groups.questions }),
      ).getAllByRole('button'),
    ).toHaveLength(4)
    const all = within(list).getAllByRole('button')
    expect(all).toHaveLength(19)
    expect(all.indexOf(buttons[2])).toBe(8)
    expect(all[15].textContent).toContain(texts.items.types.sort.full)
    expect(all[16].textContent).toContain(texts.items.types.labelPictures.full)
    expect(all[17].textContent).toContain(texts.items.types.voiceRecording.full)
    expect(all[18].textContent).toContain(texts.items.types.photoAnswer.full)

    // and a pick of the entry reports its code and its button
    fireEvent.click(buttons[2])
    expect(picked).toHaveBeenCalledWith('gap-fill-word-box', buttons[2])
  },
)
