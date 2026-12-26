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

// The preview of a dropdown item in the editor (web-item-dropdown R4-S1 and R4-S2) over the
// application registry, with the backend answered by `fetch` stubs.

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
type Seg = Record<string, unknown>
const text = (value: string): Seg => ({ type: 'text', text: value })
const gap = (options: string[], correct = 0): Seg => ({
  type: 'gap',
  options,
  correct,
})

function itemOf(id: string, segments: unknown[], position = 1) {
  return {
    id,
    type: 'dropdown',
    title: null,
    payload: { segments },
    position,
    version: 1,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }
}

function backend(items: unknown[], extra: Record<string, () => Response> = {}) {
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
        targetLanguage: null,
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

const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const textArea = () =>
  within(pane()).getByRole('textbox', {
    name: en.items.dropdown.label,
  }) as HTMLTextAreaElement
const type = (value: string) =>
  fireEvent.change(textArea(), { target: { value } })
// The box of "How students see it": the pane also holds the select of the attempts.
const previewBox = () =>
  within(pane()).getByRole('heading', {
    name: new RegExp(
      `^(${en.items.editor.preview.heading}|${ru.items.editor.preview.heading})$`,
    ),
  }).parentElement!.nextElementSibling as HTMLElement
const selects = () =>
  within(previewBox()).queryAllByRole('combobox') as HTMLSelectElement[]
const select = (n: number) =>
  within(pane()).getByRole('combobox', {
    name: `Gap ${n}`,
  }) as HTMLSelectElement
const shown = (n: number) => select(n).selectedOptions[0].textContent
const pick = (n: number, value: string) =>
  fireEvent.change(select(n), { target: { value } })

function openItems(items: unknown[], first: string, extra = {}) {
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
}

const cat = [
  text('The cat '),
  gap(['is', 'was', 'are']),
  text(' here and the '),
  gap(['dog', 'cat']),
  text('.'),
]
const catMarkup = 'The cat [is*/was/are] here and the [dog*/cat].'

test('[web-item-dropdown/R4-S1] The preview follows the typed text and keeps the picks by gap index', async () => {
  // given the item with "was" picked in the first preview select
  openItems([itemOf('d1', cat)], 'd1')
  await waitFor(() => expect(selects()).toHaveLength(2))
  expect(textArea().value).toBe(catMarkup)
  pick(1, '1')
  expect(shown(1)).toBe('was')

  // when a gap is added at the end, three selects show and "was" stays in Gap 1
  type(`${catMarkup} [x*/y]`)
  await waitFor(() => expect(selects()).toHaveLength(3))
  expect(shown(1)).toBe('was')
  expect(shown(3)).toBe('Choose')

  // and when a gap is added before the first one, the pick stays with its select's index
  type(`[new*/other] ${catMarkup} [x*/y]`)
  await waitFor(() => expect(selects()).toHaveLength(4))
  expect(shown(1)).toBe('other')
  expect(shown(2)).toBe('Choose')

  // and a new first gap with one option at that index only counts it as no pick
  type(`[solo*/two] ${catMarkup}`)
  await waitFor(() => expect(selects()).toHaveLength(3))
  expect(shown(1)).toBe('two')
  expect(writes()).toEqual([])
})

test('[web-item-dropdown/R4-S1] A changed gap whose option is gone shows Choose, not another option', async () => {
  // given "are" (index 2) picked in Gap 1
  openItems([itemOf('d1', cat)], 'd1')
  await waitFor(() => expect(selects()).toHaveLength(2))
  pick(1, '2')
  expect(shown(1)).toBe('are')

  // when the first gap becomes [is*/was]
  type('The cat [is*/was] here and the [dog*/cat].')
  await waitFor(() => expect(select(1).options).toHaveLength(3))

  // then Gap 1 shows Choose
  expect(shown(1)).toBe('Choose')
})

test('[web-item-dropdown/R4-S1] "Load saved version" clears the picks', async () => {
  // given an item whose Save answers 409, with a pick made and the text edited
  openItems([itemOf('d1', cat)], 'd1', {
    [`PATCH ${itemsPath}/d1`]: () => problem(409, 'VERSION_CONFLICT'),
  })
  await waitFor(() => expect(selects()).toHaveLength(2))
  pick(1, '1')
  type(`${catMarkup} Edited`)
  expect(shown(1)).toBe('was')

  // when the teacher saves, gets the conflict and loads the saved version
  fireEvent.click(
    within(pane()).getByRole('button', { name: en.items.editor.save }),
  )
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.editor.conflict.load }),
  )
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )

  // then the text is the saved one and the picks are gone
  await waitFor(() => expect(textArea().value).toBe(catMarkup))
  await waitFor(() => expect(shown(1)).toBe('Choose'))
})

test('[web-item-dropdown/R4-S1] A confirmed Discard and another item clear the picks', async () => {
  // given two dropdown items with a pick made in the first and the text edited
  openItems(
    [
      itemOf('d1', cat),
      itemOf('d2', [text('Another '), gap(['one', 'two']), text('.')], 2),
    ],
    'd1',
  )
  await waitFor(() => expect(selects()).toHaveLength(2))
  pick(1, '1')
  type(`${catMarkup} Edited`)

  // when the teacher discards the changes and confirms
  fireEvent.click(
    within(pane()).getByRole('button', { name: en.items.editor.discard }),
  )
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )

  // then the picks are gone
  await waitFor(() => expect(textArea().value).toBe(catMarkup))
  await waitFor(() => expect(shown(1)).toBe('Choose'))

  // and another item, including another dropdown item, shows Choose, then the first again
  pick(2, '1')
  const rows = within(
    screen.getByRole('list', { name: 'Items in “Vocabulary”' }),
  ).getAllByRole('button')
  fireEvent.click(rows[1])
  await waitFor(() => expect(textArea().value).toBe('Another [one*/two].'))
  expect(shown(1)).toBe('Choose')
  pick(1, '1')
  fireEvent.click(rows[0])
  await waitFor(() => expect(textArea().value).toBe(catMarkup))
  expect(shown(1)).toBe('Choose')
  expect(shown(2)).toBe('Choose')
})

test('[web-item-dropdown/R4-S2] An empty text shows the muted line and a text with no gap shows no select', async () => {
  // given a saved item of {segments: []}
  openItems([itemOf('d1', [])], 'd1')

  // when the preview is shown
  // then the box holds the muted line and no select
  await waitFor(() =>
    expect(
      within(pane()).getByText(en.items.editor.preview.empty),
    ).toBeTruthy(),
  )
  expect(selects()).toHaveLength(0)

  // and in a second run a text with no gap shows the text and no select
  cleanup()
  openItems([itemOf('d1', [text('Only text')])], 'd1')
  await waitFor(() =>
    expect(
      within(pane())
        .getAllByText('Only text')
        // the text segment stands in a span of its own inside the paragraph
        .some((el) => el.closest('p')?.textContent === 'Only text'),
    ).toBe(true),
  )
  expect(selects()).toHaveLength(0)
  expect(within(pane()).queryByText(en.items.editor.preview.empty)).toBeNull()
})

test('[web-item-dropdown/R4-S2] The preview of a draft shows the muted line of R15-S2 and no box, whatever is typed', async () => {
  // given a new draft of the dropdown type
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
      {
        name: new RegExp(en.items.types.dropdown.full),
      },
    ),
  )
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('textbox', { name: en.items.dropdown.label })

  // when a text with a gap is typed and the preview delay passes
  type('The cat [is*/was].')
  await new Promise((resolve) => setTimeout(resolve, 400))

  // then the draft line shows, with no select
  expect(within(pane()).getByText(en.items.draft.preview)).toBeTruthy()
  expect(selects()).toHaveLength(0)
})
