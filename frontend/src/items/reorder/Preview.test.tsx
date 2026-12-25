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
import { reorderEntry } from './entry'

// The preview of a reorder item in the editor (web-item-reorder R4-S2 and R4-S3), over a
// registry that holds the entry (it is registered in group 5), with the backend answered by
// `fetch` stubs. The preview shows the units shuffled, so the tests find a unit by its text.

const fetchMock = vi.fn()
const registry = [
  ...ITEM_TYPES.filter((type) => type.code !== reorderEntry.code),
  reorderEntry,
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
  mode: 'words',
  entries: [
    { units: ['I', 'like', 'green', 'apples'], hint: 'Say what Anna likes' },
    { units: ['She', 'reads', 'books'] },
  ],
}
const itemOf = (id: string, payload: unknown, position = 1) => ({
  id,
  type: 'reorder',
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

const ro = en.items.reorder
const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const groupEl = () => within(pane()).getByRole('group', { name: ro.label })
const entryEl = (number: number) =>
  within(groupEl()).getByRole('group', {
    name: ro.entryHeading.replace('{{number}}', String(number)),
  })
const areaOf = (number: number) =>
  within(entryEl(number)).getByRole('textbox', {
    name: ro.textName.replace('{{number}}', String(number)),
  }) as HTMLTextAreaElement
const hintOf = (number: number) =>
  within(entryEl(number)).getByRole('textbox', {
    name: ro.hintLabel,
  }) as HTMLInputElement
const type = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } })
const button = (name: string | RegExp, scope: HTMLElement = pane()) =>
  within(scope).getByRole('button', { name }) as HTMLButtonElement

// The View in the preview box (the editor's rows hold lists too).
const previewBox = () =>
  within(pane()).getByRole('heading', { name: en.items.editor.preview.heading })
    .parentElement!.parentElement as HTMLElement
const groups = () => within(previewBox()).queryAllByRole('group')
const lines = () =>
  within(previewBox()).queryAllByRole('list', { name: 'Your answer' })
const banks = () =>
  within(previewBox()).queryAllByRole('list', {
    name: /to choose from$/,
  })
const texts = (list: HTMLElement) =>
  within(list)
    .queryAllByRole('button')
    .map((b) => b.textContent)
const sorted = (list: HTMLElement) => texts(list).sort()
const pick = (list: HTMLElement, name: string) =>
  fireEvent.click(within(list).getByRole('button', { name }))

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
  ).findByRole('group', { name: ro.label })
}

// The preview follows the typing after the editor's 300 ms debounce, six times in a row: the wait
// is real time (about 2.2 s locally), so the default 5 s is too close on a slow runner (15 s).
test('[web-item-reorder/R4-S2] The preview follows the typed entries and keeps the picks while an entry units are unchanged', async () => {
  // given the entries of R2-S1 with "green" picked in exercise 1 of the preview
  await open([itemOf('t1', R2S1)], 't1')
  expect(sorted(banks()[0])).toEqual(['I', 'apples', 'green', 'like'])
  // and the preview never shows the stored (correct) order
  expect(texts(banks()[0])).not.toEqual(['I', 'like', 'green', 'apples'])
  expect(texts(banks()[1])).not.toEqual(['She', 'reads', 'books'])
  pick(banks()[0], 'green')
  expect(texts(lines()[0])).toEqual(['green'])

  // when the teacher types in the hint of entry 1
  type(hintOf(1), 'Say what Anna eats')
  // then the preview shows the new hint and the pick stays (the units are unchanged)
  await waitFor(() =>
    expect(within(previewBox()).getByText('Say what Anna eats')).toBeTruthy(),
  )
  expect(texts(lines()[0])).toEqual(['green'])

  // and when the text of entry 2 changes the pick of exercise 1 stays
  type(areaOf(2), 'She reads old books')
  await waitFor(() =>
    expect(sorted(banks()[1])).toEqual(['She', 'books', 'old', 'reads']),
  )
  expect(texts(lines()[0])).toEqual(['green'])

  // and when a word is added to entry 1 its pick is dropped (its list changed)
  type(areaOf(1), 'I like green red apples')
  await waitFor(() => expect(banks()[0].querySelectorAll('li')).toHaveLength(5))
  expect(texts(lines()[0])).toEqual([])

  // and when the mode is changed to letters the units show as tiles with no picks
  fireEvent.click(
    within(groupEl()).getByRole('radio', { name: ro.mode.letters }),
  )
  await waitFor(() =>
    expect(
      within(previewBox()).getAllByRole('list', {
        name: 'Letters to choose from',
      }),
    ).toHaveLength(2),
  )
  expect(lines().map((line) => texts(line))).toEqual([[], []])

  // and when "Down: Entry 1" swaps the exercises the picks stay only where the entry at an
  // index still has the same received units: here none, since the two entries differ
  pick(banks()[0], 'I')
  pick(banks()[1], 'She')
  expect(texts(lines()[0])).toEqual(['I'])
  fireEvent.click(
    button(
      i18next.t('items.move.downFor', {
        title: ro.entryHeading.replace('{{number}}', '1'),
      }),
    ),
  )
  await waitFor(() =>
    expect(sorted(banks()[0])).toEqual(['She', 'books', 'old', 'reads']),
  )
  expect(lines().map((line) => texts(line))).toEqual([[], []])

  // and when the text of entry 2 is cleared it is left out, with no caption left
  type(areaOf(2), '')
  await waitFor(() => expect(banks()).toHaveLength(1))
  expect(groups()).toHaveLength(0)

  // and the preview holds no result, no mark and no Check, and nothing was saved
  expect(
    within(previewBox()).queryByRole('button', { name: /check|send/i }),
  ).toBeNull()
  expect(previewBox().querySelector('[aria-invalid]')).toBeNull()
  expect(writes()).toEqual([])
}, 15_000)

test('[web-item-reorder/R4-S2] An unchanged entry keeps its pick when the other one moves under it', async () => {
  // given two entries with the same units, a pick in exercise 2
  await open(
    [
      itemOf('t1', {
        mode: 'words',
        entries: [{ units: ['a', 'b'] }, { units: ['a', 'b'] }],
      }),
    ],
    't1',
  )
  pick(banks()[1], 'a')

  // when entry 1 moves down
  fireEvent.click(
    button(
      i18next.t('items.move.downFor', {
        title: ro.entryHeading.replace('{{number}}', '1'),
      }),
    ),
  )

  // then the pick of exercise 2 stays: the entry at its index has the same received units
  await waitFor(() => expect(areaOf(1).value).toBe('a b'))
  expect(texts(lines()[1])).toEqual(['a'])
})

test('[web-item-reorder/R4-S3] An item whose texts are cleared shows the muted line, an incomplete item shows its complete entry only', async () => {
  // given a saved item, whose texts the teacher clears
  await open([itemOf('t1', R2S1)], 't1')
  type(areaOf(1), '')
  type(areaOf(2), '')

  // when the preview delay passes, then the box holds the muted line and no group
  await waitFor(() =>
    expect(
      within(previewBox()).getByText(en.items.editor.preview.empty),
    ).toBeTruthy(),
  )
  expect(banks()).toHaveLength(0)
  expect(groups()).toHaveLength(0)

  // and in a second run one complete entry and one with one unit show the complete one only,
  // with no caption
  cleanup()
  await open(
    [
      itemOf('t1', {
        mode: 'words',
        entries: [{ units: ['a', 'b', 'c'] }, { units: ['x'] }],
      }),
    ],
    't1',
  )
  expect(banks()).toHaveLength(1)
  expect(sorted(banks()[0])).toEqual(['a', 'b', 'c'])
  expect(groups()).toHaveLength(0)
  expect(
    within(previewBox()).queryByText(en.items.editor.preview.empty),
  ).toBeNull()
})

test('[web-item-reorder/R4-S3] The preview of a draft shows the muted line of R15-S2 and no box, whatever is typed', async () => {
  // given a new draft of the reorder type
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
      { name: new RegExp(en.items.types.reorder.full) },
    ),
  )
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('group', { name: ro.label })
  expect(within(pane()).getByText(en.items.draft.preview)).toBeTruthy()

  // when text is typed and the preview delay passes
  type(areaOf(1), 'a b c')
  await new Promise((resolve) => setTimeout(resolve, 400))

  // then the draft line shows, with no list
  expect(within(pane()).getByText(en.items.draft.preview)).toBeTruthy()
  expect(
    within(pane()).queryAllByRole('list', { name: 'Your answer' }),
  ).toHaveLength(0)
})

test('[web-item-reorder/R4-S3] A confirmed Discard clears the picks made in the preview', async () => {
  // given a pick and an edit
  await open([itemOf('t1', R2S1)], 't1')
  pick(banks()[0], 'green')
  expect(texts(lines()[0])).toEqual(['green'])
  type(areaOf(2), 'She reads old books')
  await waitFor(() => expect(banks()[1].querySelectorAll('li')).toHaveLength(4))

  // when the teacher discards the changes and confirms
  fireEvent.click(button(en.items.editor.discard))
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )

  // then the saved text shows and the pick is gone
  await waitFor(() => expect(areaOf(2).value).toBe('She reads books'))
  await waitFor(() => expect(banks()[1].querySelectorAll('li')).toHaveLength(3))
  expect(lines().map((line) => texts(line))).toEqual([[], []])
})

test('[web-item-reorder/R4-S3] "Load saved version" clears the picks made in the preview', async () => {
  // given an item whose Save answers 409, with a pick made and a text edited
  await open([itemOf('t1', R2S1)], 't1', {
    [`PATCH ${itemsPath}/t1`]: () => problem(409, 'VERSION_CONFLICT'),
  })
  pick(banks()[0], 'green')
  type(areaOf(2), 'She reads old books')
  await waitFor(() => expect(banks()[1].querySelectorAll('li')).toHaveLength(4))

  // when the teacher saves, gets the conflict and loads the saved version
  fireEvent.click(button(en.items.editor.save))
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.editor.conflict.load }),
  )
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )

  // then the saved text shows and the pick is gone
  await waitFor(() => expect(areaOf(2).value).toBe('She reads books'))
  await waitFor(() => expect(texts(lines()[0])).toEqual([]))
})

test('[web-item-reorder/R4-S3] Another item, another reorder item too, shows no pick', async () => {
  // given two reorder items with a pick made in the first
  await open(
    [
      itemOf('t1', R2S1),
      itemOf('t2', { mode: 'words', entries: [{ units: ['x', 'y'] }] }, 2),
    ],
    't1',
  )
  pick(banks()[0], 'green')

  // when another item is opened and the first again
  const rows = within(
    screen.getByRole('list', { name: 'Items in “Vocabulary”' }),
  ).getAllByRole('button')
  fireEvent.click(rows[1])
  await waitFor(() => expect(areaOf(1).value).toBe('x y'))

  // then the other item shows no pick, and the first shows none either
  expect(lines().map((line) => texts(line))).toEqual([[]])
  fireEvent.click(rows[0])
  await waitFor(() => expect(areaOf(1).value).toBe('I like green apples'))
  expect(lines().map((line) => texts(line))).toEqual([[], []])
})
