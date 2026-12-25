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
import { wordBoxEntry } from './entry'

// The preview of a word-box item in the editor (web-item-word-box R4-S2 and R4-S3), over a registry that
// holds the entry (it is registered in group 5), with the backend answered by `fetch` stubs. The
// preview shows the words shuffled, so the tests find a word by its text.

const fetchMock = vi.fn()
const registry = [
  ...ITEM_TYPES.filter((type) => type.code !== wordBoxEntry.code),
  wordBoxEntry,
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
const text = (value: string) => ({ type: 'text', text: value })
const gap = (answer: string) => ({ type: 'gap', answer })
const R2S1 = {
  segments: [
    text('I have a '),
    gap('cat'),
    text(' and a '),
    gap('dog'),
    text('.'),
  ],
  extraWords: ['bird', 'fish'],
}
const itemOf = (id: string, payload: unknown, position = 1) => ({
  id,
  type: 'gap-fill-word-box',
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

const wb = en.items.wordBox
const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const textArea = () =>
  within(pane()).getByRole('textbox', { name: wb.label }) as HTMLTextAreaElement
const extraArea = () =>
  within(pane()).getByRole('textbox', {
    name: wb.extraLabel,
  }) as HTMLTextAreaElement
const type = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } })
const button = (name: string | RegExp, scope: HTMLElement = pane()) =>
  within(scope).getByRole('button', { name }) as HTMLButtonElement

// The View in the preview box (the editor holds a list named "Word box" too).
const previewBox = () =>
  within(pane()).getByRole('heading', { name: en.items.editor.preview.heading })
    .parentElement!.parentElement as HTMLElement
const box = () =>
  within(previewBox()).queryByRole('list', { name: wb.view.boxName })
const boxTexts = () =>
  box()
    ? within(box()!)
        .getAllByRole('button')
        .map((b) => b.textContent)
    : []
const gaps = () =>
  within(previewBox())
    .queryAllByRole('button')
    .filter((b) => /^Gap \d/.test(b.textContent ?? ''))
    .map((b) => b.textContent)
const pick = (word: string) =>
  fireEvent.click(within(box()!).getByRole('button', { name: word }))
const pressGap = (name: string) =>
  fireEvent.click(within(previewBox()).getByRole('button', { name }))
const place = (word: string, gapName: string) => {
  pick(word)
  pressGap(gapName)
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
  ).findByRole('textbox', { name: wb.label })
}

// The preview follows the typing after the editor's 300 ms debounce, many times in a row: the
// wait is real time, so the default 5 s is too close on a slow runner (15 s).
test('[web-item-word-box/R4-S2] The preview follows the typed item and keeps the placements while the received box is unchanged', async () => {
  // given the payload of R2-S1 with "dog" placed in the first gap of the preview
  await open([itemOf('w1', R2S1)], 'w1')
  expect(gaps()).toEqual(['Gap 1, empty', 'Gap 2, empty'])
  expect([...boxTexts()].sort()).toEqual(['bird', 'cat', 'dog', 'fish'])
  // and the preview never shows an answer as the answer of a gap: one box, no gap filled
  place('dog', 'Gap 1, empty')
  expect(gaps()).toEqual(['Gap 1: dog', 'Gap 2, empty'])

  // when the teacher types a letter into the text before the first gap, then the placement stays
  type(textArea(), 'I have a really [cat] and a [dog].')
  await waitFor(() =>
    expect(previewBox().textContent).toContain('I have a really '),
  )
  expect(gaps()).toEqual(['Gap 1: dog', 'Gap 2, empty'])

  // and a text added after the last gap keeps it
  type(textArea(), 'I have a really [cat] and a [dog]. Bye.')
  await waitFor(() => expect(previewBox().textContent).toContain('. Bye.'))
  expect(gaps()).toEqual(['Gap 1: dog', 'Gap 2, empty'])

  // and the changed answer `cat` to `cats` drops every placement and the pick
  type(textArea(), 'I have a really [cats] and a [dog]. Bye.')
  await waitFor(() => expect(boxTexts()).toContain('cats'))
  expect(gaps()).toEqual(['Gap 1, empty', 'Gap 2, empty'])
  expect(boxTexts().every((word) => !word.endsWith(', used'))).toBe(true)

  // and an added extra word drops them too
  place('dog', 'Gap 1, empty')
  expect(gaps()).toEqual(['Gap 1: dog', 'Gap 2, empty'])
  type(extraArea(), 'bird\nfish\nfox')
  await waitFor(() => expect(boxTexts()).toHaveLength(5))
  expect(gaps()).toEqual(['Gap 1, empty', 'Gap 2, empty'])

  // and the cleared text and extra words leave no usable content: the muted line, no box
  type(textArea(), '')
  type(extraArea(), '')
  await waitFor(() =>
    expect(
      within(previewBox()).getByText(en.items.editor.preview.empty),
    ).toBeTruthy(),
  )
  expect(box()).toBeNull()

  // and the preview holds no result, no mark and no Check, and nothing was saved
  expect(
    within(previewBox()).queryByRole('button', { name: /check|send/i }),
  ).toBeNull()
  expect(previewBox().querySelector('[aria-invalid]')).toBeNull()
  expect(writes()).toEqual([])
}, 15_000)

test('[web-item-word-box/R4-S3] An item whose texts are cleared shows the muted line, an incomplete item shows its box and gap', async () => {
  // given a saved item, whose text and extra words the teacher clears
  await open([itemOf('w1', R2S1)], 'w1')
  type(textArea(), '')
  type(extraArea(), '')

  // when the preview delay passes, then the box holds the muted line and no gap
  await waitFor(() =>
    expect(
      within(previewBox()).getByText(en.items.editor.preview.empty),
    ).toBeTruthy(),
  )
  expect(gaps()).toEqual([])
  expect(box()).toBeNull()

  // and in a second run a text with one gap and no extra words shows the box of one word and
  // one gap
  cleanup()
  await open(
    [
      itemOf('w1', {
        segments: [text('A '), gap('cat'), text('.')],
        extraWords: [],
      }),
    ],
    'w1',
  )
  expect(boxTexts()).toEqual(['cat'])
  expect(gaps()).toEqual(['Gap 1, empty'])

  // and an item whose payload holds no segment at all shows the muted line
  cleanup()
  await open([itemOf('w1', { segments: [], extraWords: [] })], 'w1')
  expect(
    within(previewBox()).getByText(en.items.editor.preview.empty),
  ).toBeTruthy()
})

test('[web-item-word-box/R4-S3] The preview of a draft shows the muted line of R15-S2 and no box, whatever is typed', async () => {
  // given a new draft of the word-box type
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
      { name: new RegExp(en.items.types.gapFillWordBox.full) },
    ),
  )
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('textbox', { name: wb.label })
  expect(within(pane()).getByText(en.items.draft.preview)).toBeTruthy()

  // when text is typed and the preview delay passes
  type(textArea(), 'I have a [cat] and a [dog].')
  type(extraArea(), 'bird')
  await new Promise((resolve) => setTimeout(resolve, 400))

  // then the draft line shows, with no View: no instruction line and no gap button
  expect(within(pane()).getByText(en.items.draft.preview)).toBeTruthy()
  expect(within(pane()).queryByText(wb.view.hint)).toBeNull()
  expect(
    within(pane()).queryByRole('button', { name: 'Gap 1, empty' }),
  ).toBeNull()
})

test('[web-item-word-box/R4-S3] A confirmed Discard clears the placements made in the preview', async () => {
  // given a placement and an edit
  await open([itemOf('w1', R2S1)], 'w1')
  place('dog', 'Gap 1, empty')
  type(textArea(), 'I have a [cat] and a [dog]!')
  await waitFor(() => expect(previewBox().textContent).toContain('!'))
  // a text edit keeps the placement (R4-S2): only the reset below can clear it
  expect(gaps()).toEqual(['Gap 1: dog', 'Gap 2, empty'])

  // when the teacher discards the changes and confirms
  fireEvent.click(button(en.items.editor.discard))
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )

  // then the saved text shows and the placement is gone
  await waitFor(() =>
    expect(textArea().value).toBe('I have a [cat] and a [dog].'),
  )
  await waitFor(() => expect(gaps()).toEqual(['Gap 1, empty', 'Gap 2, empty']))
  expect(boxTexts()).toHaveLength(4)
})

test('[web-item-word-box/R4-S3] "Load saved version" clears the placements made in the preview', async () => {
  // given an item whose Save answers 409, with a placement made and a text edited
  await open([itemOf('w1', R2S1)], 'w1', {
    [`PATCH ${itemsPath}/w1`]: () => problem(409, 'VERSION_CONFLICT'),
  })
  place('dog', 'Gap 1, empty')
  type(textArea(), 'I have a [cat] and a [dog]!')
  await waitFor(() => expect(previewBox().textContent).toContain('!'))
  expect(gaps()).toEqual(['Gap 1: dog', 'Gap 2, empty'])

  // when the teacher saves, gets the conflict and loads the saved version
  fireEvent.click(button(en.items.editor.save))
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.editor.conflict.load }),
  )
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )

  // then the saved text shows and the placement is gone
  await waitFor(() =>
    expect(textArea().value).toBe('I have a [cat] and a [dog].'),
  )
  await waitFor(() => expect(gaps()).toEqual(['Gap 1, empty', 'Gap 2, empty']))
})

test('[web-item-word-box/R4-S3] Another item, another word-box item too, shows no placement', async () => {
  // given two word-box items with the same words and a placement made in the first
  await open([itemOf('w1', R2S1), itemOf('w2', R2S1, 2)], 'w1')
  place('dog', 'Gap 1, empty')
  expect(gaps()).toEqual(['Gap 1: dog', 'Gap 2, empty'])

  // when the other item is opened and the first again
  const rows = within(
    screen.getByRole('list', { name: 'Items in “Vocabulary”' }),
  ).getAllByRole('button')
  fireEvent.click(rows[1])
  await waitFor(() => expect(rows[1].getAttribute('aria-current')).toBeTruthy())

  // then the other item (the same words, so the content alone would keep a placement) shows no
  // placement, and the first shows none either
  await waitFor(() => expect(gaps()).toEqual(['Gap 1, empty', 'Gap 2, empty']))
  fireEvent.click(rows[0])
  await waitFor(() => expect(rows[0].getAttribute('aria-current')).toBeTruthy())
  expect(gaps()).toEqual(['Gap 1, empty', 'Gap 2, empty'])
})
