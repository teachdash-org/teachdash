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
import { trueFalseEntry } from './entry'

// web-item-true-false R1-S1 (the entry's place) and R1-S4 (the picker part) over the
// application's registry: the entry's own parts are tested in `entry.test.tsx`; the row of the
// outline is a browser test of `e2e/itemTrueFalse.spec.ts`.

afterEach(async () => {
  cleanup()
  vi.restoreAllMocks()
  await i18next.changeLanguage('en')
})

function Harness() {
  const pickers = useItemPicker()
  return (
    <section aria-label="part">
      <ItemPicker {...pickers.propsFor('p1')} onPick={() => {}} />
    </section>
  )
}

test.each(['en', 'ru'])(
  '[web-item-true-false/R1-S1] The application registry holds the true-false entry as the eighth, UI language %s',
  async (ui) => {
    await i18next.changeLanguage(ui)

    // the eighth entry (index 7), after the seven earlier types, free-text staying the seventh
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
    expect(ITEM_TYPES).toHaveLength(20)
    expect(ITEM_TYPES[7]).toBe(trueFalseEntry)
    expect(ITEM_TYPES[6].code).toBe('free-text')
    expect(entryFor('true-false')).toBe(trueFalseEntry)
    expect(trueFalseEntry.icon).toBe('tTrueFalse')
    expect(trueFalseEntry.names).toEqual({
      short: 'items.types.trueFalse.short',
      full: 'items.types.trueFalse.full',
      description: 'items.types.trueFalse.description',
    })
  },
)

test.each([
  { ui: 'en', texts: en, label: 'Questions' },
  { ui: 'ru', texts: ru, label: 'Вопросы' },
])(
  '[web-item-true-false/R1-S4] The picker lists "True or false" second in the group "Questions", UI language $ui',
  async ({ ui, texts, label }) => {
    // given the application's registry in the picker
    await i18next.changeLanguage(ui)
    Element.prototype.scrollIntoView = vi.fn()
    render(<Harness />)

    // when the picker is opened
    fireEvent.click(
      within(screen.getByRole('region', { name: 'part' })).getByRole('button', {
        name: texts.items.add,
      }),
    )

    // then the group "Questions" holds Multiple choice, True or false, Number answer and
    // Written answer in that order, True or false with its name, its description and its icon
    const list = screen.getByRole('list', { name: texts.items.picker.label })
    const group = within(list).getByRole('list', {
      name: texts.items.groups.questions,
    })
    expect(texts.items.groups.questions).toBe(label)
    const buttons = within(group).getAllByRole('button')
    expect(buttons.map((button) => button.textContent)).toEqual(
      [
        texts.items.types.test,
        texts.items.types.trueFalse,
        texts.items.types.numeric,
        texts.items.types.freeText,
      ].map((type) => `${type.full}${type.description}`),
    )
    expect(buttons[1].textContent).toContain(
      ui === 'en' ? 'True or false' : 'Верно или неверно',
    )
    expect(buttons[1].querySelector('svg')).not.toBeNull()
    // and the group "Order and match" follows it, holding Matching, Ordering, Sorting into columns and Picture labels
    const all = within(list).getAllByRole('button')
    expect(all).toHaveLength(19)
    const orderMatch = within(list).getByRole('list', {
      name: texts.items.groups.orderMatch,
    })
    expect(orderMatch.contains(all[13])).toBe(true)
    expect(orderMatch.contains(all[14])).toBe(true)
    expect(orderMatch.contains(all[15])).toBe(true)
    expect(orderMatch.contains(all[16])).toBe(true)
  },
)
