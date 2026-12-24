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
import { reorderEntry } from './entry'

// web-item-reorder R1-S1 (the entry's place) and R4-S1 (the picker part) over the application's
// registry: the entry's own parts are tested in `entry.test.tsx`; the picker at 80rem and at
// 360 px with its widths is a browser test of `e2e/itemReorder.spec.ts`.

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
  '[web-item-reorder/R4-S1] The picker lists "Ordering" after "Matching" in the group "Order and match", UI language $ui',
  async ({ ui, texts }) => {
    // given the application's registry, which holds the entry as the ninth
    await i18next.changeLanguage(ui)
    expect(ITEM_TYPES.at(8)).toBe(reorderEntry)
    expect(entryFor('reorder')).toBe(reorderEntry)
    Element.prototype.scrollIntoView = vi.fn()
    render(<Harness />)

    // when the picker is opened
    fireEvent.click(
      within(screen.getByRole('region', { name: 'part' })).getByRole('button', {
        name: texts.items.add,
      }),
    )

    // then the group "Order and match" lists Matching and then Ordering (Sorting into columns follows, web-item-sort R4-S1), with their names and
    // descriptions and an icon each
    const list = screen.getByRole('list', { name: texts.items.picker.label })
    const group = within(list).getByRole('list', {
      name: texts.items.groups.orderMatch,
    })
    const buttons = within(group).getAllByRole('button')
    expect(buttons.slice(0, 2).map((button) => button.textContent)).toEqual(
      [texts.items.types.matching, texts.items.types.reorder].map(
        (type) => `${type.full}${type.description}`,
      ),
    )
    expect(buttons[1].textContent).toContain(
      ui === 'en'
        ? 'The student puts words, sentences or letters in order.'
        : 'Ученик расставляет слова, предложения или буквы по порядку.',
    )
    expect(buttons[1].querySelector('svg')).not.toBeNull()
    expect(buttons[0].querySelector('svg')).not.toBeNull()

    // and the other groups are as before, "Questions" with its four entries, and Ordering is
    // the fifteenth button of the panel
    expect(
      within(
        within(list).getByRole('list', { name: texts.items.groups.questions }),
      ).getAllByRole('button'),
    ).toHaveLength(4)
    const all = within(list).getAllByRole('button')
    expect(all).toHaveLength(17)
    expect(all[14]).toBe(buttons[1])

    // and a pick of Ordering reports its code and its button
    fireEvent.click(buttons[1])
    expect(picked).toHaveBeenCalledWith('reorder', buttons[1])
  },
)
