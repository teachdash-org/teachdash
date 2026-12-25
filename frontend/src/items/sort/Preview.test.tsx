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
import { setWide } from '../../test-viewport'
import { ITEM_TYPES, ItemTypesContext } from '../registry'
import { sortEntry } from './entry'

// The preview of a sort item in the editor (web-item-sort R4-S2 and R4-S3), over a registry that
// holds the entry (it is registered in group 5), with the backend answered by `fetch` stubs. The
// preview shows the words shuffled, so the tests find a word by its text.

const fetchMock = vi.fn()
const registry = [
  ...ITEM_TYPES.filter((type) => type.code !== sortEntry.code),
  sortEntry,
]

// jsdom has no layout: the menu's placement would find its opener off screen.
vi.mock('../../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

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
const R2S1 = {
  columns: [
    { title: 'Animals', words: ['cat', 'dog'] },
    { title: 'Fruit', words: ['apple', 'pear', 'ice cream'] },
  ],
}
const itemOf = (id: string, payload: unknown, position = 1) => ({
  id,
  type: 'sort',
  title: null,
  payload,
  position,
  version: 1,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
})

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

const so = en.items.sort
const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const editor = () => within(pane()).getByRole('group', { name: so.label })
const column = (number: number) =>
  within(editor()).getByRole('group', {
    name: so.columnHeading.replace('{{number}}', String(number)),
  })
const titleOf = (number: number) =>
  within(column(number)).getByRole('textbox', {
    name: so.titleLabel,
  }) as HTMLInputElement
const areaOf = (number: number) =>
  within(column(number)).getByRole('textbox', {
    name: so.wordsLabel,
  }) as HTMLTextAreaElement
const type = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } })
const button = (name: string | RegExp, scope: HTMLElement = pane()) =>
  within(scope).getByRole('button', { name }) as HTMLButtonElement

// The View in the preview box (the editor holds groups and lists too).
const previewBox = () =>
  within(pane()).getByRole('heading', { name: en.items.editor.preview.heading })
    .parentElement!.parentElement as HTMLElement
const groups = () => within(previewBox()).queryAllByRole('group')
const headings = () =>
  groups().map((group) => within(group).getByRole('heading').textContent)
const bank = () =>
  within(previewBox()).queryByRole('list', { name: so.view.bankName })
const bankTexts = () =>
  bank()
    ? within(bank()!)
        .getAllByRole('button')
        .map((b) => b.textContent)
    : []
const placed = (index: number) =>
  within(groups()[index])
    .queryAllByRole('listitem')
    .map((item) => item.textContent)
const pick = (word: string) =>
  fireEvent.click(within(bank()!).getByRole('button', { name: word }))
const putIn = (index: number) =>
  fireEvent.click(
    within(groups()[index]).getByRole('button', { name: /^Put here/ }),
  )
const place = (word: string, index: number) => {
  pick(word)
  putIn(index)
}

async function open(
  items: unknown[],
  first: string,
  extra: Record<string, () => Response> = {},
) {
  backend(items, extra)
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
  ).findByRole('group', { name: so.label })
}

// The preview follows the typing after the editor's 300 ms debounce, many times in a row: the
// wait is real time, so the default 5 s is too close on a slow runner (15 s).
test('[web-item-sort/R4-S2] The preview follows the typed columns and keeps the placements while the words are unchanged', async () => {
  // given the columns of R2-S1 with "cat" placed in the first column of the preview
  await open([itemOf('s1', R2S1)], 's1')
  expect(headings()).toEqual(['Animals', 'Fruit'])
  expect([...bankTexts()].sort()).toEqual([
    'apple',
    'cat',
    'dog',
    'ice cream',
    'pear',
  ])
  // and the preview never shows the stored grouping: one bank, no word in a column
  expect(
    groups().map((group) => within(group).queryAllByRole('listitem')),
  ).toEqual([[], []])
  place('cat', 0)
  expect(placed(0)).toEqual(['cat'])

  // when the teacher types in the title of column 1
  type(titleOf(1), 'Pets')
  // then the preview shows the new title and the placement stays (the words are unchanged)
  await waitFor(() => expect(headings()).toEqual(['Pets', 'Fruit']))
  expect(placed(0)).toEqual(['cat'])

  // and when a word is added to column 2 every placement is dropped (the received list changed)
  type(areaOf(2), 'apple\npear\nice cream\nplum')
  await waitFor(() => expect(bankTexts()).toHaveLength(6))
  expect(placed(0)).toEqual([])

  // and when "Add column" is pressed and a word is placed, the placement stays: the new column
  // has no word, so the received words are unchanged
  fireEvent.click(button(so.addColumn, editor()))
  await waitFor(() => expect(groups()).toHaveLength(3))
  expect(headings()).toEqual(['Pets', 'Fruit', 'Column 3'])
  place('cat', 1)
  expect(placed(1)).toEqual(['cat'])
  type(titleOf(3), 'Other')
  await waitFor(() => expect(headings()).toEqual(['Pets', 'Fruit', 'Other']))
  expect(placed(1)).toEqual(['cat'])

  // and when "Down: Column 1" swaps the headings, the placement stays at its column's index
  fireEvent.click(
    button(
      i18next.t('items.move.downFor', {
        title: so.columnHeading.replace('{{number}}', '1'),
      }),
    ),
  )
  await waitFor(() => expect(headings()).toEqual(['Fruit', 'Pets', 'Other']))
  expect(placed(1)).toEqual(['cat'])

  // and when the title of column 2 is cleared the heading reads "Column 2"
  type(titleOf(2), '')
  await waitFor(() =>
    expect(headings()).toEqual(['Fruit', 'Column 2', 'Other']),
  )
  expect(placed(1)).toEqual(['cat'])

  // and when the words of every column are cleared the preview shows the muted line, with no
  // group and no bank
  for (const number of [1, 2, 3]) type(areaOf(number), '')
  await waitFor(() =>
    expect(
      within(previewBox()).getByText(en.items.editor.preview.empty),
    ).toBeTruthy(),
  )
  expect(groups()).toHaveLength(0)
  expect(bank()).toBeNull()

  // and the preview holds no result, no mark and no Check, and nothing was saved
  expect(
    within(previewBox()).queryByRole('button', { name: /check|send/i }),
  ).toBeNull()
  expect(previewBox().querySelector('[aria-invalid]')).toBeNull()
  expect(writes()).toEqual([])
}, 15_000)

test('[web-item-sort/R4-S3] An item whose texts are cleared shows the muted line, an incomplete item shows its bank and columns', async () => {
  // given a saved item, whose words the teacher clears
  await open([itemOf('s1', R2S1)], 's1')
  type(areaOf(1), '')
  type(areaOf(2), '')

  // when the preview delay passes, then the box holds the muted line and no group
  await waitFor(() =>
    expect(
      within(previewBox()).getByText(en.items.editor.preview.empty),
    ).toBeTruthy(),
  )
  expect(groups()).toHaveLength(0)

  // and in a second run two titled columns with one word show the bank of one word and both
  // columns
  cleanup()
  await open(
    [
      itemOf('s1', {
        columns: [
          { title: 'Animals', words: ['cat'] },
          { title: 'Fruit', words: [] },
        ],
      }),
    ],
    's1',
  )
  expect(bankTexts()).toEqual(['cat'])
  expect(headings()).toEqual(['Animals', 'Fruit'])
})

test('[web-item-sort/R4-S3] The preview of a draft shows the muted line of R15-S2 and no box, whatever is typed', async () => {
  // given a new draft of the sort type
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
      { name: new RegExp(en.items.types.sort.full) },
    ),
  )
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('group', { name: so.label })
  expect(within(pane()).getByText(en.items.draft.preview)).toBeTruthy()

  // when text is typed and the preview delay passes
  type(areaOf(1), 'a\nb\nc')
  type(titleOf(1), 'Letters')
  await new Promise((resolve) => setTimeout(resolve, 400))

  // then the draft line shows, with no bank and no preview group
  expect(within(pane()).getByText(en.items.draft.preview)).toBeTruthy()
  expect(
    within(pane()).queryByRole('list', { name: so.view.bankName }),
  ).toBeNull()
})

test('[web-item-sort/R4-S3] A confirmed Discard clears the placements made in the preview', async () => {
  // given a placement and an edit
  await open([itemOf('s1', R2S1)], 's1')
  place('cat', 0)
  expect(placed(0)).toEqual(['cat'])
  type(titleOf(2), 'Fruits')
  await waitFor(() => expect(headings()).toEqual(['Animals', 'Fruits']))
  // a title edit keeps the placement (R4-S2): only the reset below can clear it
  expect(placed(0)).toEqual(['cat'])

  // when the teacher discards the changes and confirms
  fireEvent.click(button(en.items.editor.discard))
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )

  // then the saved words show and the placement is gone
  await waitFor(() => expect(titleOf(2).value).toBe('Fruit'))
  await waitFor(() => expect(headings()).toEqual(['Animals', 'Fruit']))
  expect(bankTexts()).toHaveLength(5)
  expect(placed(0)).toEqual([])
})

test('[web-item-sort/R4-S3] "Load saved version" clears the placements made in the preview', async () => {
  // given an item whose Save answers 409, with a placement made and a text edited
  await open([itemOf('s1', R2S1)], 's1', {
    [`PATCH ${itemsPath}/s1`]: () => problem(409, 'VERSION_CONFLICT'),
  })
  place('cat', 0)
  type(titleOf(2), 'Fruits')
  await waitFor(() => expect(headings()).toEqual(['Animals', 'Fruits']))
  expect(placed(0)).toEqual(['cat'])

  // when the teacher saves, gets the conflict and loads the saved version
  fireEvent.click(button(en.items.editor.save))
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.editor.conflict.load }),
  )
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )

  // then the saved words show and the placement is gone
  await waitFor(() => expect(titleOf(2).value).toBe('Fruit'))
  await waitFor(() => expect(headings()).toEqual(['Animals', 'Fruit']))
  expect(placed(0)).toEqual([])
})

test('[web-item-sort/R4-S3] Another item, another sort item too, shows no placement', async () => {
  // given two sort items with a placement made in the first
  await open(
    [
      itemOf('s1', R2S1),
      itemOf(
        's2',
        {
          columns: [
            { title: 'Big', words: ['cat', 'dog'] },
            { title: 'Small', words: ['apple', 'pear', 'ice cream'] },
          ],
        },
        2,
      ),
    ],
    's1',
  )
  place('cat', 0)
  expect(placed(0)).toEqual(['cat'])

  // when another item is opened and the first again
  const rows = within(
    screen.getByRole('list', { name: 'Items in “Vocabulary”' }),
  ).getAllByRole('button')
  fireEvent.click(rows[1])
  await waitFor(() => expect(titleOf(1).value).toBe('Big'))

  // then the other item (the same words, so the content alone would keep a placement) shows no
  // placement, and the first shows none either
  expect(groups().map((_, at) => placed(at))).toEqual([[], []])
  fireEvent.click(rows[0])
  await waitFor(() => expect(titleOf(1).value).toBe('Animals'))
  expect(groups().map((_, at) => placed(at))).toEqual([[], []])
})
