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
import {
  ITEM_TYPES,
  ItemTypesContext,
  type AnyItemTypeEntry,
} from '../registry'

// The preview of a numeric item in the editor (web-item-numeric R4-S1 and R4-S2) and the
// keyboard order of R3-S2 (the unit part), over a test registry with the numeric entry through
// `ItemTypesContext`, with the backend answered by `fetch` stubs.

const fetchMock = vi.fn()
const registry: readonly AnyItemTypeEntry[] = ITEM_TYPES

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
const q = (text: string, answer = '1', tolerance = '0', unit?: string) => ({
  text,
  answer,
  tolerance,
  ...(unit === undefined ? {} : { unit }),
})
const itemOf = (id: string, questions: unknown, position = 1) => ({
  id,
  type: 'numeric',
  title: null,
  payload: { questions },
  position,
  version: 1,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
})
const TRAIN = 'A train covers 120 km in 2 hours. How fast is it?'
const FREEZE = 'Freezing point of the solution?'
const R1S2 = [q(TRAIN, '60', '0', 'km/h'), q(FREEZE, '-0.5', '0.1')]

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
const tr = (key: string, values?: Record<string, unknown>) =>
  i18next.t(`items.numeric.${key}`, values) as string
const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const groupEl = () => within(pane()).getByRole('group', { name: tr('label') })
const inner = (number: number) =>
  (
    groupEl().querySelectorAll(':scope > div > ol > li')[number - 1] as Element
  ).querySelector('[role="group"]') as HTMLElement
const areaOf = (number: number) =>
  within(inner(number)).getByRole('textbox', {
    name: tr('questionName', { number }),
  }) as HTMLTextAreaElement
const unitOf = (number: number) =>
  within(inner(number)).getByRole('textbox', {
    name: tr('unitLabel'),
  }) as HTMLInputElement
const type = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } })
const button = (name: string | RegExp, scope: HTMLElement = pane()) =>
  within(scope).getByRole('button', { name }) as HTMLButtonElement

// The View's labels and inputs in the preview (the editor's own labels are inside its group).
const labels = () =>
  (
    Array.from(pane().querySelectorAll('label[for]')) as HTMLLabelElement[]
  ).filter(
    (label) =>
      !groupEl().contains(label) &&
      document.getElementById(label.htmlFor)?.hasAttribute('aria-labelledby'),
  )
const viewInputs = () =>
  labels().map(
    (label) => document.getElementById(label.htmlFor) as HTMLInputElement,
  )
const texts = () => labels().map((label) => label.textContent)
const values = () => viewInputs().map((input) => input.value)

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
  ).findByRole('group', { name: tr('label') })
}

// The item of the questions of R1-S2 with 42 and -1,5 typed in the preview.
async function openWithTyped() {
  await open([itemOf('n1', R1S2)], 'n1')
  fireEvent.change(viewInputs()[0], { target: { value: '42' } })
  fireEvent.change(viewInputs()[1], { target: { value: '-1,5' } })
  expect(values()).toEqual(['42', '-1,5'])
}

test('[web-item-numeric/R4-S1] The preview follows the typed text and the typed values stay', async () => {
  // given the questions of R1-S2 with 42 and -1,5 typed in the preview
  await openWithTyped()
  expect(viewInputs()[0].getAttribute('aria-labelledby')).toBeTruthy()
  expect(screen.getByRole('textbox', { name: `${TRAIN} km/h` })).toBe(
    viewInputs()[0],
  )

  // when "s" is typed at the end of the text of question 1
  type(areaOf(1), `${TRAIN}s`)

  // then the preview shows it and the typed 42 stays in question 1's input
  await waitFor(() => expect(texts()[0]).toBe(`${TRAIN}s`))
  expect(values()).toEqual(['42', '-1,5'])

  // and the preview never shows the answer or the tolerance
  const view = labels()[0].closest('div')!.parentElement!
  expect(view.textContent).not.toMatch(/60|0\.1|-0\.5/)
  expect(writes()).toEqual([])
})

test('[web-item-numeric/R4-S1] A changed unit and a new question keep the typed values, the new one empty', async () => {
  // given the typed values
  await openWithTyped()

  // when the unit of question 1 changes
  type(unitOf(1), 'm/s')

  // then the preview shows the new unit and the values stay
  await waitFor(() =>
    expect(screen.getByRole('textbox', { name: `${TRAIN} m/s` })).toBeTruthy(),
  )
  expect(values()).toEqual(['42', '-1,5'])

  // and a question added and filled appears empty, the values staying
  fireEvent.click(button(tr('addQuestion'), groupEl()))
  type(areaOf(3), 'Speed of light?')
  await waitFor(() => expect(labels()).toHaveLength(3))
  expect(texts()[2]).toBe('Speed of light?')
  expect(values()).toEqual(['42', '-1,5', ''])
})

test('[web-item-numeric/R4-S1] After "Down: Question 1" the typed values follow their question index', async () => {
  // given the typed values
  await openWithTyped()

  // when question 1 is moved down
  fireEvent.click(
    button(
      i18next.t('items.move.downFor', {
        title: tr('questionHeading', { number: 1 }),
      }),
    ),
  )

  // then the freezing question is first and the value of index 0 is now in it
  await waitFor(() => expect(texts()).toEqual([FREEZE, TRAIN]))
  expect(values()).toEqual(['42', '-1,5'])
  expect(writes()).toEqual([])
})

test('[web-item-numeric/R4-S1] A question with a cleared text is left out and the others stay', async () => {
  // given the typed values
  await openWithTyped()

  // when the text of question 2 is cleared
  type(areaOf(2), '')

  // then the preview shows question 1 only, with its typed value
  await waitFor(() => expect(labels()).toHaveLength(1))
  expect(texts()).toEqual([TRAIN])
  expect(values()).toEqual(['42'])
})

test('[web-item-numeric/R4-S2] An item whose texts are cleared shows the muted line, an incomplete item its complete question only', async () => {
  // given a saved item whose texts are blank
  await open([itemOf('n1', [q('')])], 'n1')

  // then the box holds the muted line and no View input
  expect(within(pane()).getByText(en.items.editor.preview.empty)).toBeTruthy()
  expect(labels()).toHaveLength(0)

  // and in a second run one complete question and one with a blank text
  cleanup()
  await open([itemOf('n1', [q('Speed?'), q('  ')])], 'n1')
  expect(texts()).toEqual(['Speed?'])
  expect(within(pane()).queryByText(en.items.editor.preview.empty)).toBeNull()
})

test('[web-item-numeric/R4-S2] The preview of a draft shows the muted line of R15-S2 and no box, whatever is typed', async () => {
  // given a new draft of the numeric type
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
      { name: new RegExp(en.items.types.numeric.full) },
    ),
  )
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('group', { name: tr('label') })

  // when a question is typed and the preview delay passes
  type(areaOf(1), 'Speed?')
  await new Promise((resolve) => setTimeout(resolve, 400))

  // then the draft line shows, with no View
  expect(within(pane()).getByText(en.items.draft.preview)).toBeTruthy()
  expect(labels()).toHaveLength(0)
})

test('[web-item-numeric/R4-S2] A confirmed Discard clears the values typed in the preview', async () => {
  // given the typed values and a text edited
  await openWithTyped()
  type(areaOf(1), 'Speed?')
  await waitFor(() => expect(texts()[0]).toBe('Speed?'))

  // when the teacher discards the changes and confirms
  fireEvent.click(button(en.items.editor.discard))
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )

  // then the saved text shows and the typed values are gone
  await waitFor(() => expect(areaOf(1).value).toBe(TRAIN))
  await waitFor(() => expect(texts()[0]).toBe(TRAIN))
  expect(values()).toEqual(['', ''])
})

test('[web-item-numeric/R4-S2] "Load saved version" clears the values typed in the preview', async () => {
  // given an item whose Save answers 409, with values typed and a text edited
  await open([itemOf('n1', R1S2)], 'n1', {
    [`PATCH ${itemsPath}/n1`]: () => problem(409, 'VERSION_CONFLICT'),
  })
  fireEvent.change(viewInputs()[0], { target: { value: '42' } })
  type(areaOf(1), 'Speed?')
  await waitFor(() => expect(texts()[0]).toBe('Speed?'))

  // when the teacher saves, gets the conflict and loads the saved version
  fireEvent.click(button(en.items.editor.save))
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.editor.conflict.load }),
  )
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )

  // then the saved text shows and the typed value is gone
  await waitFor(() => expect(areaOf(1).value).toBe(TRAIN))
  await waitFor(() => expect(values()).toEqual(['', '']))
})

test('[web-item-numeric/R4-S2] Another item, another numeric item too, shows no typed value', async () => {
  // given two numeric items with a value typed in the first
  await open([itemOf('n1', R1S2), itemOf('n2', [q('Say hello?')], 2)], 'n1')
  fireEvent.change(viewInputs()[0], { target: { value: '42' } })

  // when another item is opened and the first again
  const rows = within(
    screen.getByRole('list', { name: 'Items in “Vocabulary”' }),
  ).getAllByRole('button')
  fireEvent.click(rows[1])
  await waitFor(() => expect(areaOf(1).value).toBe('Say hello?'))

  // then the other item shows no typed value, and the first shows none either
  expect(values()).toEqual([''])
  fireEvent.change(viewInputs()[0], { target: { value: '7' } })
  fireEvent.click(rows[0])
  await waitFor(() => expect(areaOf(1).value).toBe(TRAIN))
  expect(values()).toEqual(['', ''])
})

// The controls Tab reaches in the pane after the Title field, in document order: the native
// ones that are not disabled and not taken out of the order.
function tabOrderAfterTitle() {
  const all = Array.from(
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
  return all.slice(all.indexOf(title))
}

test.each([
  { ui: 'en', width: true, target: null },
  { ui: 'en', width: false, target: null },
  { ui: 'ru', width: true, target: 'ru' },
])(
  '[web-item-numeric/R3-S2] The Tab order ends with the editor, then the View inputs in order, the unit no stop, UI language $ui, wide $width',
  async ({ ui, width, target }) => {
    // given the item of two questions in the editor, en and ru, wide and narrow
    await i18next.changeLanguage(ui)
    setWide(width)
    await open([itemOf('n1', R1S2)], 'n1', {}, target)

    // when the Title field is changed (so "Discard" is enabled) and the controls are listed
    fireEvent.change(
      within(pane()).getByRole('textbox', {
        name: bundle().items.editor.titleLabel,
      }),
      { target: { value: 'Speed' } },
    )
    const order = tabOrderAfterTitle()

    // then after "Add question", "Save" and "Discard" the Tab goes through the View inputs
    // in order, one stop each, and the unit is no stop
    const tail = order.slice(
      order.indexOf(button(tr('addQuestion'), groupEl())),
    )
    expect(tail).toEqual([
      button(tr('addQuestion'), groupEl()),
      button(bundle().items.editor.save),
      button(bundle().items.editor.discard),
      within(pane()).getByRole('combobox', {
        name: bundle().items.answering.attempts,
      }),
      within(pane()).getByRole('textbox', {
        name: bundle().items.answering.hint,
      }),
      button(bundle().items.answering.save),
      ...viewInputs(),
    ])
    expect(viewInputs()).toHaveLength(2)
  },
)
