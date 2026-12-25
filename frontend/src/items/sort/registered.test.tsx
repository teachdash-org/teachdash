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
import { sortEntry } from './entry'

// web-item-sort R1-S1 (the entry's place) and R4-S1 (the picker part) over the application's
// registry: the entry's own parts are tested in `entry.test.tsx`; the picker at 80rem and at
// 360 px is a browser test of `e2e/itemSort.spec.ts`.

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
  '[web-item-sort/R1-S1] The registry holds the sort entry as the tenth, after Ordering, UI language $ui',
  async ({ ui, texts }) => {
    // given the application's registry
    await i18next.changeLanguage(ui)

    // when the entry of the code sort is read
    const entry = entryFor('sort')

    // then it is the tenth entry (index 9), after Ordering, with the names of the catalogue
    expect(entry).toBe(sortEntry)
    expect(ITEM_TYPES.at(9)).toBe(sortEntry)
    expect(ITEM_TYPES).toHaveLength(19)
    expect(ITEM_TYPES.at(8)?.code).toBe('reorder')
    expect(sortEntry.names).toEqual({
      short: 'items.types.sort.short',
      full: 'items.types.sort.full',
      description: 'items.types.sort.description',
    })
    expect(sortEntry.icon).toBe('tSort')
    expect(texts.items.types.sort.full).toBe(
      ui === 'en' ? 'Sorting into columns' : 'Сортировка по столбцам',
    )
    expect(texts.items.types.sort.description).toBe(
      ui === 'en'
        ? 'The student sorts words into columns.'
        : 'Ученик раскладывает слова по столбцам.',
    )

    // and the draft: no initial payload, two empty columns, a new object on each call
    for (const lang of ['en', 'ru']) {
      expect(sortEntry.initialPayload(lang)).toBeNull()
      expect(sortEntry.draftPayload?.(lang)).toEqual({
        columns: [
          { title: '', words: [] },
          { title: '', words: [] },
        ],
      })
    }
    expect(sortEntry.draftPayload?.('en')).not.toBe(
      sortEntry.draftPayload?.('en'),
    )

    // and the entry has an AnswerResult and a check, and no answerBody
    expect(sortEntry.AnswerResult).toBeTypeOf('function')
    expect(sortEntry.check).toBeTypeOf('function')
    expect(sortEntry.answerBody).toBeUndefined()
  },
)

test.each([
  { ui: 'en', texts: en },
  { ui: 'ru', texts: ru },
])(
  '[web-item-sort/R4-S1] The picker lists "Sorting into columns" after "Ordering" in the group "Order and match", UI language $ui',
  async ({ ui, texts }) => {
    // given the application's registry, which holds the entry as the tenth
    await i18next.changeLanguage(ui)
    Element.prototype.scrollIntoView = vi.fn()
    render(<Harness />)

    // when the picker is opened
    fireEvent.click(
      within(screen.getByRole('region', { name: 'part' })).getByRole('button', {
        name: texts.items.add,
      }),
    )

    // then the group "Order and match" lists Matching, Ordering, Sorting into columns and Picture labels,
    // each with an icon
    const list = screen.getByRole('list', { name: texts.items.picker.label })
    const group = within(list).getByRole('list', {
      name: texts.items.groups.orderMatch,
    })
    const buttons = within(group).getAllByRole('button')
    expect(buttons.map((button) => button.textContent)).toEqual(
      [
        texts.items.types.matching,
        texts.items.types.reorder,
        texts.items.types.sort,
        texts.items.types.labelPictures,
      ].map((type) => `${type.full}${type.description}`),
    )
    expect(buttons[2].textContent).toContain(
      ui === 'en'
        ? 'The student sorts words into columns.'
        : 'Ученик раскладывает слова по столбцам.',
    )
    for (const button of buttons) {
      expect(button.querySelector('svg')).not.toBeNull()
    }

    // and "Questions" keeps its four entries, Sorting into columns is followed by Picture labels, Voice recording and Photo answer following
    expect(
      within(
        within(list).getByRole('list', { name: texts.items.groups.questions }),
      ).getAllByRole('button'),
    ).toHaveLength(4)
    const all = within(list).getAllByRole('button')
    expect(all).toHaveLength(19)
    expect(all[15]).toBe(buttons[2])
    expect(all[16]).toBe(buttons[3])
    expect(all[17].textContent).toContain(texts.items.types.voiceRecording.full)
    expect(all[18].textContent).toContain(texts.items.types.photoAnswer.full)

    // and a pick of Sorting into columns reports its code and its button
    fireEvent.click(buttons[2])
    expect(picked).toHaveBeenCalledWith('sort', buttons[2])
  },
)
