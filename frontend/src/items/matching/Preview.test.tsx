import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { App } from '../../App'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { setWide } from '../../test-viewport'
import { ITEM_TYPES, ItemTypesContext } from '../registry'
import { matchingEntry } from './entry'

// The preview of a matching item in the editor (web-item-matching R4-S1 and R4-S2), the extras in
// both previews (R7-S11) and the keyboard order through the editor and the box (R3-S8, R8-S4),
// over the application's registry, with the backend answered by `fetch` stubs.

const fetchMock = vi.fn()
const registry = ITEM_TYPES

beforeEach(async () => {
  await i18next.changeLanguage('en')
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
const problem = (status: number, code: string) =>
  new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })

const itemsPath = 'teacher/courses/c1/lessons/l1/parts/p1/items'
type Pair = { left: string; right: string }
const pair = (left: string, right: string): Pair => ({ left, right })

function itemOf(id: string, pairs: unknown, position = 1) {
  return {
    id,
    type: 'matching',
    title: null,
    payload: { pairs },
    position,
    version: 1,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }
}

function backend(
  items: unknown[],
  extra: Record<string, () => Response> = {},
  targetLanguage: string | null = null,
) {
  const all: Record<string, () => Response> = {
    'GET me': () =>
      json({
        id: '1',
        name: 'Anna Smith',
        email: 'anna@example.com',
        role: 'TEACHER',
        timeZone: 'UTC',
      }),
    'GET teacher/courses/c1': () =>
      json({
        id: 'c1',
        title: 'English B1',
        instructionLanguage: 'en',
        targetLanguage,
      }),
    'GET teacher/courses/c1/lessons': () =>
      json([{ id: 'l1', title: 'Greetings', position: 1 }]),
    'GET teacher/courses/c1/lessons/l1/parts': () =>
      json([{ id: 'p1', title: 'Vocabulary', position: 1 }]),
    [`GET ${itemsPath}`]: () => json(items),
    ...extra,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    const handler = all[key]
    return Promise.resolve(handler ? handler() : problem(404, 'NOT_FOUND'))
  })
}

const writes = () =>
  (fetchMock.mock.calls as [string, RequestInit | undefined][]).filter(
    ([, init]) => init?.method && init.method !== 'GET',
  )

const bundle = () => (i18next.language === 'ru' ? ru : en)
const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const nameOf = (side: 'left' | 'right', number: number) =>
  i18next.t(`items.matching.${side}Name`, { number })
const input = (side: 'left' | 'right', number: number) =>
  within(pane()).getByRole('textbox', {
    name: nameOf(side, number),
  }) as HTMLInputElement
const type = (side: 'left' | 'right', number: number, value: string) =>
  fireEvent.change(input(side, number), { target: { value } })
const button = (name: string) =>
  within(pane()).getByRole('button', { name }) as HTMLButtonElement
const view = (name: string) =>
  within(pane()).getByRole('list', { name }) as HTMLElement
const lefts = () =>
  within(view('Items')).queryAllByRole('button') as HTMLButtonElement[]
const rights = () =>
  within(view('Matches')).queryAllByRole('button') as HTMLButtonElement[]
// The texts of the items, without the badge.
const labels = (list: HTMLButtonElement[]) =>
  list.map((b) => b.querySelector('[lang]')?.textContent)
const press = (name: string) => fireEvent.click(button(name))
const pressed = (name: string) => button(name).getAttribute('aria-pressed')
const hasView = () => within(pane()).queryByRole('list', { name: 'Items' })

async function open(
  items: unknown[],
  first: string,
  extra: Record<string, () => Response> = {},
  target: string | null = null,
) {
  backend(items, extra, target)
  render(
    <ItemTypesContext value={registry}>
      <MemoryRouter
        initialEntries={[`/teacher/courses/c1/lessons/l1?item=${first}`]}
      >
        <App />
      </MemoryRouter>
    </ItemTypesContext>,
  )
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('group', { name: bundle().items.matching.label })
}

const three = [
  pair('apple', 'яблоко'),
  pair('dog', 'собака'),
  pair('house', 'дом'),
]
// The pairs of the first and second item made in the preview, as the issue's examples.
const makeTwo = () => {
  press('apple')
  press('яблоко')
  press('dog')
  press('собака')
}

test('[web-item-matching/R4-S1] The preview follows the typed pairs and the pair stays when a left text is typed', async () => {
  // given the item of three pairs with the pair "apple" and "яблоко" made in the preview
  await open([itemOf('m1', three)], 'm1')
  expect(labels(lefts())).toEqual(['apple', 'dog', 'house'])
  press('apple')
  press('яблоко')

  // when the teacher types "s" at the end of the left text of pair 1
  type('left', 1, 'apples')

  // then after the preview delay the left item reads "apples" and the pair stays
  await waitFor(() => expect(labels(lefts())[0]).toBe('apples'))
  expect(button('яблоко, pair 1')).toBeTruthy()
  expect(button('apples, pair 1')).toBeTruthy()
  expect(writes()).toEqual([])
})

test('[web-item-matching/R4-S1] A changed right text drops its pair and the others stay', async () => {
  // given two pairs made in the preview
  await open([itemOf('m1', three)], 'm1')
  makeTwo()

  // when the right text "яблоко" becomes "яблоки"
  type('right', 1, 'яблоки')

  // then the pair of "apple" is dropped, the right value being gone, and pair 2 stays
  await waitFor(() => expect(labels(rights())).toContain('яблоки'))
  expect(pressed('apple')).toBe('false')
  expect(pressed('яблоки')).toBe('false')
  expect(button('dog, pair 2')).toBeTruthy()
  expect(button('собака, pair 2')).toBeTruthy()
})

test('[web-item-matching/R4-S1] A pair added at the end appears unpaired and the pair stays', async () => {
  // given the pair "apple" and "яблоко" made
  await open([itemOf('m1', three)], 'm1')
  press('apple')
  press('яблоко')

  // when a pair is added and filled with "fish" and "рыба"
  fireEvent.click(button(en.items.matching.add))
  type('left', 4, 'fish')
  type('right', 4, 'рыба')

  // then the new pair shows as two unpaired items and the pair stays
  await waitFor(() => expect(labels(lefts())).toContain('fish'))
  expect(labels(rights())).toContain('рыба')
  expect(pressed('fish')).toBe('false')
  expect(pressed('рыба')).toBe('false')
  expect(button('apple, pair 1')).toBeTruthy()
})

test('[web-item-matching/R4-S1] After "Down" the pick stays with the left index, now another item', async () => {
  // given the pair "apple" and "яблоко" made
  await open([itemOf('m1', three)], 'm1')
  press('apple')
  press('яблоко')

  // when the teacher presses "Down: Pair 1"
  fireEvent.click(button('Down: Pair 1'))

  // then the pair stays with the left index 0, which is now "dog" (preview only)
  await waitFor(() => expect(labels(lefts())[0]).toBe('dog'))
  expect(labels(lefts())).toEqual(['dog', 'apple', 'house'])
  expect(button('dog, pair 1')).toBeTruthy()
  expect(button('яблоко, pair 1')).toBeTruthy()
  expect(writes()).toEqual([])
})

test('[web-item-matching/R4-S1] A pair with a blank side is left out and a pending pick whose item is gone is dropped', async () => {
  // given the pair "apple" and "яблоко" made and "house" pending
  await open([itemOf('m1', three)], 'm1')
  press('apple')
  press('яблоко')
  press('house')
  expect(pressed('house')).toBe('true')

  // when the left text of pair 3 is cleared
  type('left', 3, '')

  // then its pair is left out of the lists, the other pair stays and nothing is pending
  await waitFor(() => expect(lefts()).toHaveLength(2))
  expect(labels(lefts())).toEqual(['apple', 'dog'])
  expect(button('apple, pair 1')).toBeTruthy()
  expect(labels(rights())).not.toContain('дом')
  expect(
    within(pane()).queryAllByRole('button', { pressed: true }),
  ).toHaveLength(0)
})

test('[web-item-matching/R4-S1] A pending right pick is dropped when its text is gone, and the right order follows the texts', async () => {
  // given "яблоко" pending
  await open([itemOf('m1', three)], 'm1')
  const before = labels(rights())
  press('яблоко')
  expect(pressed('яблоко')).toBe('true')

  // when the right text of pair 1 changes
  type('right', 1, 'яблоки')

  // then nothing is pending and the right list is the order of the current texts
  await waitFor(() => expect(labels(rights())).toContain('яблоки'))
  expect(
    within(pane()).queryAllByRole('button', { pressed: true }),
  ).toHaveLength(0)
  expect(
    matchingEntry.project({
      pairs: [
        pair('apple', 'яблоки'),
        pair('dog', 'собака'),
        pair('house', 'дом'),
      ],
    }).right,
  ).toEqual(labels(rights()))
  expect([...labels(rights())].sort()).not.toEqual([...before].sort())
})

test('[web-item-matching/R4-S2] An item whose texts are cleared shows the muted line and one complete pair shows two unpaired items', async () => {
  // given a saved item whose pairs are blank
  await open([itemOf('m1', [pair('', ''), pair('', '')])], 'm1')

  // when the preview is shown
  // then the box holds the muted line and no list
  expect(within(pane()).getByText(en.items.editor.preview.empty)).toBeTruthy()
  expect(hasView()).toBeNull()

  // and in a second run one complete pair and one pair with a blank right show the one pair
  cleanup()
  await open([itemOf('m1', [pair('apple', 'яблоко'), pair('dog', '')])], 'm1')
  expect(labels(lefts())).toEqual(['apple'])
  expect(labels(rights())).toEqual(['яблоко'])
  expect(pressed('apple')).toBe('false')
  expect(pressed('яблоко')).toBe('false')
  expect(within(pane()).queryByText(en.items.editor.preview.empty)).toBeNull()
})

test('[web-item-matching/R4-S2] The preview of a draft shows the muted line of R15-S2 and no box, whatever is typed', async () => {
  // given a new draft of the matching type
  backend([])
  render(
    <ItemTypesContext value={registry}>
      <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1']}>
        <App />
      </MemoryRouter>
    </ItemTypesContext>,
  )
  fireEvent.click(await screen.findByRole('button', { name: en.items.add }))
  fireEvent.click(
    within(screen.getByRole('list', { name: en.items.picker.label })).getByRole(
      'button',
      { name: new RegExp(en.items.types.matching.full) },
    ),
  )
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('group', { name: en.items.matching.label })

  // when a pair is typed and the preview delay passes
  type('left', 1, 'apple')
  type('right', 1, 'яблоко')
  await new Promise((resolve) => setTimeout(resolve, 400))

  // then the draft line shows, with no lists
  expect(within(pane()).getByText(en.items.draft.preview)).toBeTruthy()
  expect(hasView()).toBeNull()
})

test('[web-item-matching/R4-S2] A confirmed Discard clears the pairs made in the preview', async () => {
  // given the item with a pair made and the left text edited
  await open([itemOf('m1', three)], 'm1')
  press('apple')
  press('яблоко')
  type('left', 1, 'apples')
  await waitFor(() => expect(labels(lefts())[0]).toBe('apples'))

  // when the teacher discards the changes and confirms
  fireEvent.click(button(en.items.editor.discard))
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )

  // then the saved texts show and the pair is gone
  await waitFor(() => expect(input('left', 1).value).toBe('apple'))
  await waitFor(() => expect(pressed('apple')).toBe('false'))
  expect(pressed('яблоко')).toBe('false')
})

test('[web-item-matching/R4-S2] "Load saved version" clears the pairs made in the preview', async () => {
  // given an item whose Save answers 409, with a pair made and the text edited
  await open([itemOf('m1', three)], 'm1', {
    [`PATCH ${itemsPath}/m1`]: () => problem(409, 'VERSION_CONFLICT'),
  })
  press('apple')
  press('яблоко')
  type('left', 1, 'apples')
  await waitFor(() => expect(labels(lefts())[0]).toBe('apples'))

  // when the teacher saves, gets the conflict and loads the saved version
  fireEvent.click(button(en.items.editor.save))
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.editor.conflict.load }),
  )
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )

  // then the saved text shows and the pair is gone
  await waitFor(() => expect(input('left', 1).value).toBe('apple'))
  await waitFor(() => expect(pressed('apple')).toBe('false'))
})

test('[web-item-matching/R4-S2] Another item, another matching item too, shows no pair', async () => {
  // given two matching items with a pair made in the first
  await open(
    [
      itemOf('m1', three),
      itemOf('m2', [pair('go', 'идти'), pair('see', 'видеть')], 2),
    ],
    'm1',
  )
  press('apple')
  press('яблоко')

  // when another item is opened and the first again
  const rows = within(
    screen.getByRole('list', { name: 'Items in “Vocabulary”' }),
  ).getAllByRole('button')
  fireEvent.click(rows[1])
  await waitFor(() => expect(input('left', 1).value).toBe('go'))

  // then the other item shows no pair, and the first shows none either
  expect(pressed('go')).toBe('false')
  press('go')
  press('идти')
  fireEvent.click(rows[0])
  await waitFor(() => expect(input('left', 1).value).toBe('apple'))
  expect(pressed('apple')).toBe('false')
  expect(pressed('яблоко')).toBe('false')
})

// The controls Tab reaches in the pane after the Title field, in document order: the native
// ones that are not disabled and not taken out of the order.
function tabOrderAfterTitle() {
  const tabbable = Array.from(
    pane().querySelectorAll<HTMLElement>(
      'input, button, select, textarea, a[href], [tabindex]',
    ),
  ).filter(
    (element) =>
      !(element as HTMLButtonElement).disabled &&
      element.getAttribute('tabindex') !== '-1',
  )
  const title = within(pane()).getByRole('textbox', {
    name: bundle().items.editor.titleLabel,
  })
  return tabbable.slice(tabbable.indexOf(title))
}

test.each([
  { ui: 'en', width: true, target: null, pairs: three },
  { ui: 'en', width: false, target: null, pairs: three },
  {
    ui: 'ru',
    width: true,
    target: 'ru',
    pairs: [
      pair('Москва', 'Russia'),
      pair('Париж', 'France'),
      pair('Рим', 'Italy'),
    ],
  },
])(
  '[web-item-matching/R3-S8] The Tab order is the editor, then the first list and then the second, UI language $ui, wide $width',
  async ({ ui, width, target, pairs }) => {
    // given the item of three pairs in the editor, in a wide and a narrow run, en and ru
    await i18next.changeLanguage(ui)
    setWide(width)
    await open([itemOf('m1', pairs)], 'm1', {}, target)

    // when the Title field is changed (so "Discard" is enabled) and the controls are listed
    fireEvent.change(
      within(pane()).getByRole('textbox', {
        name: bundle().items.editor.titleLabel,
      }),
      { target: { value: 'Words' } },
    )
    const order = tabOrderAfterTitle()

    // then the order is the Title field, each row's left input, right input, "Up", "Down" and
    // "Remove pair" (the disabled ones skipped), "Add pair", "Add extra item" (R8-S4), "Save",
    // "Discard", then the first
    // list in stored order and the second in the shown order
    const t = bundle().items
    const up = (n: number) =>
      button(
        i18next.t('items.move.upFor', {
          title: i18next.t('items.matching.pairName', { number: n }),
        }),
      )
    const down = (n: number) =>
      button(
        i18next.t('items.move.downFor', {
          title: i18next.t('items.matching.pairName', { number: n }),
        }),
      )
    const remove = (n: number) =>
      button(`${t.matching.remove}: ${pairs[n - 1].left}`)
    const expected = [
      within(pane()).getByRole('textbox', { name: t.editor.titleLabel }),
      input('left', 1),
      input('right', 1),
      down(1),
      remove(1),
      input('left', 2),
      input('right', 2),
      up(2),
      down(2),
      remove(2),
      input('left', 3),
      input('right', 3),
      up(3),
      remove(3),
      button(t.matching.add),
      button(t.matching.extra.add),
      button(t.editor.save),
      button(t.editor.discard),
      within(pane()).getByRole('combobox', {
        name: t.answering.attempts,
      }),
      within(pane()).getByRole('textbox', { name: t.answering.hint }),
      button(t.answering.save),
      ...within(view(t.matching.view.itemsHeading)).getAllByRole('button'),
      ...within(view(t.matching.view.matchesHeading)).getAllByRole('button'),
    ]
    expect(order).toEqual(expected)
    expect(
      within(view(t.matching.view.itemsHeading))
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(pairs.map((p) => p.left))
  },
)

// Three pairs and two extras, as the editor box and the lesson preview page get them.
const itemWithExtras = {
  ...itemOf('m1', three),
  payload: { pairs: three, extraRights: ['cycling', 'cooking'] },
}
const offered = ['cooking', 'cycling', 'дом', 'собака', 'яблоко']

// The two lists of the view in `root` hold three items and the five matches, none told apart.
function expectUnmarkedExtras(root: HTMLElement) {
  const list = (name: string) =>
    Array.from(
      within(root).getByRole('list', { name }).querySelectorAll('button'),
    )
  expect(list('Items')).toHaveLength(3)
  const matches = list('Matches')
  expect(labels(matches).sort()).toEqual(offered)
  const markup = matches.map((b) =>
    b.parentElement!.outerHTML.replaceAll(b.textContent!, ''),
  )
  expect(new Set(markup).size).toBe(1)
  // nothing else is written: the hint, the headings and the texts
  const words = en.items.matching.view
  expect(root.textContent).toBe(
    [
      words.hint,
      words.itemsHeading,
      ...labels(list('Items')),
      words.matchesHeading,
      ...labels(matches),
    ].join(''),
  )
}

test('[web-item-matching/R7-S11] The "How students see it" box offers the extras with nothing that marks them', async () => {
  // given an item with three pairs and two extras
  // when the editor is shown
  await open([itemWithExtras], 'm1')
  const heading = within(pane()).getByRole('heading', { name: 'Items' })

  // then the box holds three items and five unmarked matches
  expectUnmarkedExtras(heading.parentElement!.parentElement!.parentElement!)
})

test('[web-item-matching/R7-S11] The lesson preview page offers the extras with nothing that marks them', async () => {
  // given the lesson preview page over the same item
  backend([itemWithExtras], {
    'GET languages': () => json([{ code: 'en', content: false }]),
  })
  render(
    <ItemTypesContext value={registry}>
      <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1/preview']}>
        <App />
      </MemoryRouter>
    </ItemTypesContext>,
  )

  // when the page is shown
  const heading = await screen.findByRole('heading', { name: 'Items' })

  // then it holds three items and five unmarked matches
  expectUnmarkedExtras(heading.parentElement!.parentElement!.parentElement!)
})

test.each([
  { ui: 'en', target: null, extras: ['cycling', 'cooking'] },
  { ui: 'ru', target: 'ru', extras: ['бег', 'сон'] },
  { ui: 'en', target: null, extras: Array.from('abcdefghij') },
])(
  '[web-item-matching/R8-S4] The Tab order runs through the extras and Enter in one saves, UI language $ui, extras $extras.length',
  async ({ ui, target, extras }) => {
    // given the editor over two pairs and some extras
    await i18next.changeLanguage(ui)
    const pairs = three.slice(0, 2)
    await open(
      [{ ...itemOf('m1', pairs), payload: { pairs, extraRights: extras } }],
      'm1',
      {},
      target,
    )
    const t = bundle().items
    const title = within(pane()).getByRole('textbox', {
      name: t.editor.titleLabel,
    })
    fireEvent.change(title, { target: { value: 'Words' } })

    // when the teacher tabs from the Title field
    const extraInput = (n: number) =>
      within(pane()).getByRole('textbox', {
        name: i18next.t('items.matching.extra.item', { number: n }),
      }) as HTMLInputElement
    const pairName = (number: number) =>
      i18next.t('items.matching.pairName', { number })
    const expected = [
      title,
      input('left', 1),
      input('right', 1),
      button(i18next.t('items.move.downFor', { title: pairName(1) })),
      input('left', 2),
      input('right', 2),
      button(i18next.t('items.move.upFor', { title: pairName(2) })),
      button(t.matching.add),
      ...extras.flatMap((text, at) => [
        extraInput(at + 1),
        button(`${t.matching.extra.remove}: ${text}`),
      ]),
      ...(extras.length < 10 ? [button(t.matching.extra.add)] : []),
      button(t.editor.save),
      button(t.editor.discard),
    ]

    // then the order runs through each extra and its Remove
    expect(tabOrderAfterTitle().slice(0, expected.length)).toEqual(expected)

    // and Enter in an extra input submits the editor form, which runs the check
    fireEvent.change(extraInput(1), { target: { value: '' } })
    expect(extraInput(1).form).toBe(title.closest('form'))
    expect(button(t.editor.save).type).toBe('submit')
    fireEvent.submit(extraInput(1).form!)
    await waitFor(() =>
      expect(extraInput(1).getAttribute('aria-invalid')).toBe('true'),
    )
    expect(writes()).toEqual([])
  },
)
