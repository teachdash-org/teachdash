import {
  act,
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
import { PREVIEW_DEBOUNCE_MS } from '../../ui/useDebouncedCallback'
import { ITEM_TYPES, ItemTypesContext } from '../registry'

// The preview of a test item in the editor (web-item-test R4-S1 and R4-S2), the keyboard order
// of R3-S7 and the lesson preview page of R3-S3, over the application's registry, with the
// backend answered by `fetch` stubs.

const fetchMock = vi.fn()
const registry = ITEM_TYPES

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
type Opt = [text: string, correct?: boolean]
const q = (text: string, options: Opt[], multiple = false) => ({
  text,
  multiple,
  options: options.map(([optionText, correct]) => ({
    text: optionText,
    correct: correct === true,
  })),
})
const itemOf = (id: string, questions: unknown, position = 1) => ({
  id,
  type: 'test',
  title: null,
  payload: { questions },
  position,
  version: 1,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
})
const R1S2 = [
  q('Which word is a verb?', [['run', true], ['table'], ['blue']]),
  q('Pick the colours', [['red', true], ['dog'], ['blue', true]], true),
]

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
  i18next.t(`items.test.${key}`, values) as string
const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const groupEl = () => within(pane()).getByRole('group', { name: tr('label') })
const inner = (number: number) =>
  (
    groupEl().querySelectorAll(':scope > div > ol > li')[number - 1] as Element
  ).querySelector('[role="group"]') as HTMLElement
const optionInput = (question: number, number: number) =>
  within(inner(question)).getByRole('textbox', {
    name: tr('optionName', { question, number }),
  }) as HTMLInputElement
const areaOf = (number: number) =>
  within(inner(number)).getByRole('textbox', {
    name: tr('questionName', { number }),
  }) as HTMLTextAreaElement
const type = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } })
const button = (name: string | RegExp, scope: HTMLElement = pane()) =>
  within(scope).getByRole('button', { name }) as HTMLButtonElement

// The View's fieldsets in the preview (the editor's own group is a fieldset too).
const sets = () =>
  (Array.from(pane().querySelectorAll('fieldset')) as HTMLElement[]).filter(
    (set) => set !== groupEl(),
  )
const texts = (set: HTMLElement) =>
  Array.from(set.querySelectorAll('li > label')).map((l) => l.textContent)
const checked = (set: HTMLElement) =>
  (Array.from(set.querySelectorAll('input')) as HTMLInputElement[])
    .filter((input) => input.checked)
    .map((input) => input.closest('label')!.textContent)
const pick = (set: HTMLElement, text: string) =>
  fireEvent.click(
    Array.from(set.querySelectorAll('li > label span')).find(
      (span) => span.textContent === text,
    )!,
  )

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

const move = (direction: 'up' | 'down', number: number) =>
  fireEvent.click(
    button(
      i18next.t(`items.move.${direction}For`, {
        title: tr('questionHeading', { number }),
      }),
    ),
  )
// Lets the preview delay pass, for the checks that something stays.
const settle = () =>
  act(
    () =>
      new Promise<void>((resolve) =>
        setTimeout(resolve, PREVIEW_DEBOUNCE_MS + 50),
      ),
  )
const legends = () =>
  sets().map((set) => set.querySelector('legend')!.textContent)

// The item of the questions of R1-S2 with the picks of R4-S1 made in the preview.
async function openWithPicks() {
  await open([itemOf('t1', R1S2)], 't1')
  pick(sets()[0], 'run')
  pick(sets()[1], 'red')
  pick(sets()[1], 'blue')
  expect(checked(sets()[0])).toEqual(['run'])
  expect(checked(sets()[1])).toEqual(['red', 'blue'])
}

test('[web-item-test/R4-S1] The preview follows the typed option and the pick stays on the same option', async () => {
  // given the questions of R1-S2 with "run" picked and "red" and "blue" checked in the preview
  await openWithPicks()

  // when the teacher types "s" at the end of the text of the option "run"
  type(optionInput(1, 1), 'runs')

  // then the option reads "runs", still checked, and the other picks stay
  await waitFor(() => expect(texts(sets()[0])[0]).toBe('runs'))
  expect(checked(sets()[0])).toEqual(['runs'])
  expect(checked(sets()[1])).toEqual(['red', 'blue'])
  expect(writes()).toEqual([])
})

test('[web-item-test/R4-S1] A changed question text and a new question keep the picks, the new one unpicked', async () => {
  // given the picks of R1-S2
  await openWithPicks()

  // when the text of question 1 changes
  type(areaOf(1), 'Which word is an action?')

  // then the preview shows it and the picks stay
  await waitFor(() =>
    expect(sets()[0].querySelector('legend')!.textContent).toBe(
      'Which word is an action?',
    ),
  )
  expect(checked(sets()[0])).toEqual(['run'])

  // and when a question is added and filled it appears unpicked and the picks stay
  fireEvent.click(button(tr('addQuestion'), groupEl()))
  type(areaOf(3), 'Say hello')
  type(optionInput(3, 1), 'hi')
  type(optionInput(3, 2), 'bye')
  await waitFor(() => expect(sets()).toHaveLength(3))
  expect(texts(sets()[2])).toEqual(['hi', 'bye'])
  expect(checked(sets()[2])).toEqual([])
  expect(checked(sets()[0])).toEqual(['run'])
  expect(checked(sets()[1])).toEqual(['red', 'blue'])
})

test('[web-item-test/R4-S1] After "Down: Question 1" the picks follow their question', async () => {
  // given the picks of R1-S2
  await openWithPicks()

  const verb = sets()[0]
  const nameOf = (set: HTMLElement) => set.querySelector('input')!.name
  const verbName = nameOf(verb)

  // when question 1 is moved down
  move('down', 1)

  // then the colours question is first, each pick is on its own question, the options still
  // in the stored order, and the moved question keeps its radio name and its DOM node
  await waitFor(() =>
    expect(sets()[0].querySelector('legend')!.textContent).toBe(
      'Pick the colours',
    ),
  )
  expect(texts(sets()[0])).toEqual(['red', 'dog', 'blue'])
  expect(checked(sets()[0])).toEqual(['red', 'blue'])
  expect(texts(sets()[1])).toEqual(['run', 'table', 'blue'])
  expect(checked(sets()[1])).toEqual(['run'])
  expect(nameOf(sets()[1])).toBe(verbName)
  expect(sets()[1]).toBe(verb)

  // and after "Up" of the second question they are back
  move('up', 2)
  await waitFor(() =>
    expect(sets()[0].querySelector('legend')!.textContent).toBe(
      'Which word is a verb?',
    ),
  )
  expect(checked(sets()[0])).toEqual(['run'])
  expect(checked(sets()[1])).toEqual(['red', 'blue'])
  expect(nameOf(sets()[0])).toBe(verbName)
  expect(sets()[0]).toBe(verb)
  expect(writes()).toEqual([])
})

test('[web-item-test/R4-S1] A removed option drops its pick and an option typed again at that index is unchecked', async () => {
  // given the picks of R1-S2
  await openWithPicks()

  // when the option "blue" of question 2 is removed
  fireEvent.click(button(`${tr('removeOption')}: blue`, inner(2)))

  // then its pick is dropped and the others stay
  await waitFor(() => expect(texts(sets()[1])).toEqual(['red', 'dog']))
  expect(checked(sets()[1])).toEqual(['red'])
  expect(checked(sets()[0])).toEqual(['run'])

  // and an option added and typed "blue" at that index shows unchecked
  fireEvent.click(button(tr('addOption'), inner(2)))
  type(optionInput(2, 3), 'blue')
  await waitFor(() => expect(texts(sets()[1])).toEqual(['red', 'dog', 'blue']))
  expect(checked(sets()[1])).toEqual(['red'])
})

test('[web-item-test/R4-S1] A question with a cleared text is left out and the others stay', async () => {
  // given the picks of R1-S2
  await openWithPicks()

  // when the text of question 2 is cleared
  type(areaOf(2), '')

  // then the preview shows question 1 only, with its pick
  await waitFor(() => expect(sets()).toHaveLength(1))
  expect(checked(sets()[0])).toEqual(['run'])
})

test('[web-item-test/R4-S2] An item whose texts are cleared shows the muted line, an incomplete item shows its complete question only', async () => {
  // given a saved item whose texts are blank
  await open([itemOf('t1', [q('', [[''], ['']])])], 't1')

  // when the preview is shown, then the box holds the muted line and no fieldset
  expect(within(pane()).getByText(en.items.editor.preview.empty)).toBeTruthy()
  expect(sets()).toHaveLength(0)

  // and in a second run one complete question and one whose options are all blank
  cleanup()
  await open(
    [itemOf('t1', [q('Pick', [['a'], ['b']]), q('Empty', [[''], ['']])])],
    't1',
  )
  expect(sets()).toHaveLength(1)
  expect(sets()[0].querySelector('legend')!.textContent).toBe('Pick')
  expect(checked(sets()[0])).toEqual([])
  expect(within(pane()).queryByText(en.items.editor.preview.empty)).toBeNull()
})

test('[web-item-test/R4-S2] The preview of a draft shows the muted line of R15-S2 and no box, whatever is typed', async () => {
  // given a new draft of the test type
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
      { name: new RegExp(en.items.types.test.full) },
    ),
  )
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('group', { name: tr('label') })

  // when a question is typed and the preview delay passes
  type(areaOf(1), 'Which word is a verb?')
  type(optionInput(1, 1), 'run')
  type(optionInput(1, 2), 'table')
  await new Promise((resolve) => setTimeout(resolve, 400))

  // then the draft line shows, with no fieldset
  expect(within(pane()).getByText(en.items.draft.preview)).toBeTruthy()
  expect(sets()).toHaveLength(0)
})

test('[web-item-test/R4-S2] A confirmed Discard clears the picks made in the preview', async () => {
  // given the item with picks made and a text edited
  await openWithPicks()
  type(optionInput(1, 1), 'runs')
  await waitFor(() => expect(texts(sets()[0])[0]).toBe('runs'))

  // when the teacher discards the changes and confirms
  fireEvent.click(button(en.items.editor.discard))
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )

  // then the saved text shows and the picks are gone
  await waitFor(() => expect(optionInput(1, 1).value).toBe('run'))
  await waitFor(() => expect(texts(sets()[0])[0]).toBe('run'))
  expect(checked(sets()[0])).toEqual([])
  expect(checked(sets()[1])).toEqual([])
})

test('[web-item-test/R4-S2] "Load saved version" clears the picks made in the preview', async () => {
  // given an item whose Save answers 409, with picks made and a text edited
  await open([itemOf('t1', R1S2)], 't1', {
    [`PATCH ${itemsPath}/t1`]: () => problem(409, 'VERSION_CONFLICT'),
  })
  pick(sets()[0], 'run')
  type(optionInput(1, 1), 'runs')
  await waitFor(() => expect(texts(sets()[0])[0]).toBe('runs'))

  // when the teacher saves, gets the conflict and loads the saved version
  fireEvent.click(button(en.items.editor.save))
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.editor.conflict.load }),
  )
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )

  // then the saved text shows and the pick is gone
  await waitFor(() => expect(optionInput(1, 1).value).toBe('run'))
  await waitFor(() => expect(checked(sets()[0])).toEqual([]))
})

test('[web-item-test/R4-S2] Another item, another test item too, shows no pick', async () => {
  // given two test items with a pick made in the first
  await open(
    [itemOf('t1', R1S2), itemOf('t2', [q('Say hello', [['hi'], ['bye']])], 2)],
    't1',
  )
  pick(sets()[0], 'run')

  // when another item is opened and the first again
  const rows = within(
    screen.getByRole('list', { name: 'Items in “Vocabulary”' }),
  ).getAllByRole('button')
  fireEvent.click(rows[1])
  await waitFor(() => expect(optionInput(1, 1).value).toBe('hi'))

  // then the other item shows no pick, and the first shows none either
  expect(checked(sets()[0])).toEqual([])
  pick(sets()[0], 'bye')
  fireEvent.click(rows[0])
  await waitFor(() => expect(optionInput(1, 1).value).toBe('run'))
  expect(checked(sets()[0])).toEqual([])
})

// The controls Tab reaches in the pane after the Title field, in document order: the native
// ones that are not disabled and not taken out of the order, a radio group counting once (the
// checked radio, or the first one).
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
  const stops = all.filter((element) => {
    const radio = element as HTMLInputElement
    if (radio.type !== 'radio' || !radio.name) return true
    const group = all.filter(
      (other) =>
        (other as HTMLInputElement).type === 'radio' &&
        (other as HTMLInputElement).name === radio.name,
    ) as HTMLInputElement[]
    return (group.find((other) => other.checked) ?? group[0]) === radio
  })
  const title = within(pane()).getByRole('textbox', {
    name: bundle().items.editor.titleLabel,
  })
  return stops.slice(stops.indexOf(title))
}

test.each([
  { ui: 'en', width: true, target: null },
  { ui: 'en', width: false, target: null },
  { ui: 'ru', width: true, target: 'ru' },
])(
  '[web-item-test/R3-S7] The Tab order ends with the editor, then the View fieldsets in order, UI language $ui, wide $width',
  async ({ ui, width, target }) => {
    // given the item of two questions in the editor, en and ru, wide and narrow
    await i18next.changeLanguage(ui)
    setWide(width)
    await open([itemOf('t1', R1S2)], 't1', {}, target)

    // when the Title field is changed (so "Discard" is enabled) and the controls are listed
    fireEvent.change(
      within(pane()).getByRole('textbox', {
        name: bundle().items.editor.titleLabel,
      }),
      { target: { value: 'Words' } },
    )
    const order = tabOrderAfterTitle()
    const set = sets()
    const radios = Array.from(set[0].querySelectorAll('input'))

    // then after "Add question", "Save" and "Discard" the Tab goes through the fieldsets in
    // order: question 1 is one stop (its first radio, none being checked), then each checkbox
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
      radios[0],
      ...Array.from(set[1].querySelectorAll('input')),
    ])
    expect(set[1].querySelectorAll('input[type="checkbox"]')).toHaveLength(3)
  },
)

test('[web-item-test/R3-S3] Radio groups of two test items on the lesson preview page never merge', async () => {
  // given two test items of two radio questions each on the lesson preview page
  const two = (a: string, b: string, c: string) => [
    q('Q1', [[a], [b]]),
    q('Q2', [[c], ['other']]),
  ]
  backend(
    [
      itemOf('t1', two('run', 'walk', 'table')),
      itemOf('t2', two('go', 'walk', 'chair'), 2),
    ],
    { 'GET languages': () => json([{ code: 'en', content: false }]) },
  )
  render(
    <ItemTypesContext value={registry}>
      <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1/preview']}>
        <App />
      </MemoryRouter>
    </ItemTypesContext>,
  )
  await waitFor(() =>
    expect(document.querySelectorAll('fieldset')).toHaveLength(4),
  )
  const all = Array.from(document.querySelectorAll('fieldset')) as HTMLElement[]
  const nameOf = (set: HTMLElement) =>
    (set.querySelector('input') as HTMLInputElement).name

  // when "run", then "walk" of the second item, then "table" are picked
  fireEvent.click(screen.getAllByLabelText('run')[0])
  fireEvent.click(screen.getAllByLabelText('walk')[1])
  fireEvent.click(screen.getByLabelText('table'))

  // then the four groups have their own names and every pick stays in its own group
  expect(new Set(all.map(nameOf)).size).toBe(4)
  expect(all.map(checked)).toEqual([['run'], ['table'], ['walk'], []])
  expect(all.map(nameOf).join(' ')).not.toMatch(/run|walk|table|correct/)
  expect(writes()).toEqual([])
})

// A question with a blank text before the two of R1-S2, with the picks of R4-S7 in the preview.
async function openWithBlankFirst() {
  await open([itemOf('t1', [q('', [['hi'], ['bye']]), ...R1S2])], 't1')
  expect(legends()).toEqual(['Which word is a verb?', 'Pick the colours'])
  pick(sets()[0], 'run')
  pick(sets()[1], 'red')
  pick(sets()[1], 'blue')
}

test('[web-item-test/R4-S7] A blank question typed into joins before the others with nothing checked', async () => {
  // given the blank question before the picked ones
  await openWithBlankFirst()
  const [verb, colours] = sets()

  // when a text is typed into the blank question
  type(areaOf(1), 'Say hello')
  await settle()

  // then it joins unpicked and the picks stay on their own questions
  expect(legends()).toEqual([
    'Say hello',
    'Which word is a verb?',
    'Pick the colours',
  ])
  expect(checked(sets()[0])).toEqual([])
  expect(checked(sets()[1])).toEqual(['run'])
  expect(checked(sets()[2])).toEqual(['red', 'blue'])
  expect(sets()[1]).toBe(verb)
  expect(sets()[2]).toBe(colours)
})

test('[web-item-test/R4-S7] A removed question takes only its own pick with it', async () => {
  // given the picks
  await openWithBlankFirst()

  // when the question that holds "run" is removed and confirmed
  fireEvent.click(
    button(tr('removeQuestionFor', { number: 2 }), groupEl() as HTMLElement),
  )
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: tr('removeDialog.confirm'),
    }),
  )
  await settle()

  // then the colours question keeps its picks and nothing else is checked
  expect(legends()).toEqual(['Pick the colours'])
  expect(checked(sets()[0])).toEqual(['red', 'blue'])
})

test('[web-item-test/R4-S7] A removed option before a picked one leaves the pick on its option', async () => {
  // given the picks
  await openWithBlankFirst()
  const blue = sets()[1].querySelectorAll('input')[2]

  // when the option "dog" is removed
  fireEvent.click(button(`${tr('removeOption')}: dog`, inner(3)))
  await settle()

  // then "red" and "blue" stay checked, "blue" still the same input
  expect(texts(sets()[1])).toEqual(['red', 'blue'])
  expect(checked(sets()[1])).toEqual(['red', 'blue'])
  expect(sets()[1].querySelectorAll('input')[1]).toBe(blue)
  expect(checked(sets()[0])).toEqual(['run'])
})

test('[web-item-test/R4-S7] A cleared option drops its pick, which does not come back', async () => {
  // given the picks
  await openWithBlankFirst()

  // when the text of the option "run" is cleared and typed again
  type(optionInput(2, 1), '')
  await settle()
  expect(texts(sets()[0])).toEqual(['table', 'blue'])
  expect(checked(sets()[0])).toEqual([])
  type(optionInput(2, 1), 'run')
  await settle()

  // then it is unchecked and the other picks stay
  expect(texts(sets()[0])).toEqual(['run', 'table', 'blue'])
  expect(checked(sets()[0])).toEqual([])
  expect(checked(sets()[1])).toEqual(['red', 'blue'])
})

test('[web-item-test/R4-S7] A repeated option drops its pick, which does not come back', async () => {
  // given the picks with "table" picked instead of "run"
  await openWithBlankFirst()
  pick(sets()[0], 'table')

  // when "table" is changed to "run" and then back
  type(optionInput(2, 2), 'run')
  await settle()
  expect(texts(sets()[0])).toEqual(['run', 'blue'])
  expect(checked(sets()[0])).toEqual([])
  type(optionInput(2, 2), 'table')
  await settle()

  // then it is unchecked and the other picks stay
  expect(texts(sets()[0])).toEqual(['run', 'table', 'blue'])
  expect(checked(sets()[0])).toEqual([])
  expect(checked(sets()[1])).toEqual(['red', 'blue'])
})

test('[web-item-test/R4-S7] A cleared question drops its picks, which do not come back', async () => {
  // given the picks
  await openWithBlankFirst()

  // when the text of the colours question is cleared and typed again
  type(areaOf(3), '')
  await settle()
  expect(legends()).toEqual(['Which word is a verb?'])
  type(areaOf(3), 'Pick the colours')
  await settle()

  // then it is unchecked and the other pick stays
  expect(legends()).toEqual(['Which word is a verb?', 'Pick the colours'])
  expect(checked(sets()[1])).toEqual([])
  expect(checked(sets()[0])).toEqual(['run'])
})

test('[web-item-test/R4-S7] An earlier option retyped to equal a later one never takes its pick', async () => {
  // given the picks with "table" picked instead of "run"
  await openWithBlankFirst()
  pick(sets()[0], 'table')

  // when the earlier "run" is changed to "table" and then back
  type(optionInput(2, 1), 'table')
  await settle()
  expect(texts(sets()[0])).toEqual(['table', 'blue'])
  expect(checked(sets()[0])).toEqual([])
  type(optionInput(2, 1), 'run')
  await settle()
  expect(texts(sets()[0])).toEqual(['run', 'table', 'blue'])
  expect(checked(sets()[0])).toEqual([])
  expect(checked(sets()[1])).toEqual(['red', 'blue'])

  // and when "run" is picked and changed to "table", it keeps its own pick, also typed back
  pick(sets()[0], 'run')
  type(optionInput(2, 1), 'table')
  await settle()
  expect(texts(sets()[0])).toEqual(['table', 'blue'])
  expect(checked(sets()[0])).toEqual(['table'])
  type(optionInput(2, 1), 'run')
  await settle()
  expect(checked(sets()[0])).toEqual(['run'])
  expect(checked(sets()[1])).toEqual(['red', 'blue'])
})

// The sent body of the last write.
const sentBody = () => JSON.parse(String(writes().at(-1)![1]!.body))
const saved = (version: number) =>
  json({ ...itemOf('t1', sentBody().payload.questions), version })

// Every question and option as sent holds only its own fields, and the whole View no `data-*`.
function expectNoEditorIds() {
  const questions = sentBody().payload.questions as { options: object[] }[]
  for (const question of questions) {
    expect(Object.keys(question)).toEqual(['text', 'multiple', 'options'])
    for (const option of question.options) {
      expect(Object.keys(option)).toEqual(['text', 'correct'])
    }
  }
  // the View's root and all below it; the box around the View has its surface only
  const box = sets()[0].closest('[data-surface]')!
  const dataOf = (element: Element) =>
    element.getAttributeNames().filter((name) => name.startsWith('data-'))
  expect(dataOf(box)).toEqual(['data-surface'])
  expect(box.getAttribute('data-surface')).toBe('sunken')
  expect(sets().every((set) => box.contains(set))).toBe(true)
  expect(Array.from(box.querySelectorAll('*')).flatMap(dataOf)).toEqual([])
}

test('[web-item-test/R4-S8] The picks stay over a Save answered with a new payload', async () => {
  // given the picks and a Save that answers 200 with what was sent
  await open([itemOf('t1', R1S2)], 't1', {
    [`PATCH ${itemsPath}/t1`]: () => saved(2),
  })
  pick(sets()[0], 'run')
  pick(sets()[1], 'red')
  pick(sets()[1], 'blue')
  type(areaOf(1), 'Which word is a verb?s')

  // when the teacher saves and the preview delay passes after the answer
  fireEvent.click(button(en.items.editor.save))
  await waitFor(() => expect(writes()).toHaveLength(1))
  await within(pane()).findByText(en.items.editor.note.saved)
  await settle()

  // then every pick is still checked and the sent payload holds no id of the editor
  expect(checked(sets()[0])).toEqual(['run'])
  expect(checked(sets()[1])).toEqual(['red', 'blue'])
  expectNoEditorIds()
})

test('[web-item-test/R4-S8] After the first Save of a draft a pick stays through typing', async () => {
  // given a new draft, typed and marked, whose first Save answers 201 with what was sent
  backend([], {
    [`POST ${itemsPath}`]: () =>
      json(itemOf('t1', sentBody().payload.questions), 201),
  })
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
      { name: new RegExp(en.items.types.test.full) },
    ),
  )
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('group', { name: tr('label') })
  type(areaOf(1), 'Which word is a verb?')
  type(optionInput(1, 1), 'run')
  type(optionInput(1, 2), 'table')
  fireEvent.click(
    within(inner(1)).getByRole('radio', {
      name: tr('markName', { question: 1, number: 1 }),
    }),
  )
  fireEvent.click(button(en.items.editor.save))
  await waitFor(() => expect(sets()).toHaveLength(1))
  expectNoEditorIds()

  // when "run" is picked in the preview that now appears and the question text is typed into
  pick(sets()[0], 'run')
  type(areaOf(1), 'Which word is a verb?s')
  await settle()

  // then "run" stays checked in its question
  expect(legends()).toEqual(['Which word is a verb?s'])
  expect(checked(sets()[0])).toEqual(['run'])
})

test('[web-item-test/R4-S8] After a move and a confirmed Discard a new pick follows its question', async () => {
  // given a moved question, and the changes discarded
  await open([itemOf('t1', R1S2)], 't1')
  move('down', 1)
  await settle()
  fireEvent.click(button(en.items.editor.discard))
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )
  await waitFor(() =>
    expect(legends()).toEqual(['Which word is a verb?', 'Pick the colours']),
  )

  // when "run" is picked and the text of its question is typed into
  pick(sets()[0], 'run')
  type(areaOf(1), 'Which word is a verb?s')
  await settle()

  // then "run" stays checked in its question
  expect(legends()).toEqual(['Which word is a verb?s', 'Pick the colours'])
  expect(checked(sets()[0])).toEqual(['run'])
  expect(checked(sets()[1])).toEqual([])
})
