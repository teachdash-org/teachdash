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
import { catalogueRowOf } from '../catalogue'
import { parseGapMarkup } from '../gapFill/markup'
import {
  ITEM_TYPES,
  ItemTypesContext,
  type AnyItemTypeEntry,
  type EditorProps,
  type PayloadErrors,
} from '../registry'
import { WordBoxEditor, type WordBoxPayload } from './Editor'

// The word-box Editor's check, mapper and lines (web-item-word-box R2-S8 to R2-S17): the lesson
// page with the backend answered by `fetch` stubs; the errors of a 400 given straight to the
// Editor where the spec says so (no Save press, no request).

const fetchMock = vi.fn()
const checks: (PayloadErrors | null | undefined)[] = []

// The Editor with a spy on the result of the registered check.
function SpiedEditor(props: EditorProps<WordBoxPayload>) {
  return (
    <WordBoxEditor
      {...props}
      registerCheck={(check) =>
        props.registerCheck(
          check
            ? () => {
                const found = check()
                checks.push(found)
                return found
              }
            : null,
        )
      }
    />
  )
}

const row = catalogueRowOf('gap-fill-word-box')
const testEntry: AnyItemTypeEntry = {
  code: row.code,
  names: row.names,
  icon: row.icon,
  initialPayload: () => null,
  draftPayload: () => ({ segments: [], extraWords: [] }),
  outlineText: () => '',
  Editor: SpiedEditor,
  project: (payload: unknown) => payload,
  View: () => null,
}
const registry = [
  ...ITEM_TYPES.filter((type) => type.code !== row.code),
  testEntry,
]

beforeEach(async () => {
  await i18next.changeLanguage('en')
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
  checks.length = 0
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
const invalid = (errors: { field: string; code: string }[]) =>
  new Response(
    JSON.stringify({ status: 400, code: 'VALIDATION_FAILED', errors }),
    { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
  )

const itemsPath = 'teacher/courses/c1/lessons/l1/parts/p1/items'
const patchPath = `PATCH ${itemsPath}/w1`
type Seg = Record<string, unknown>
const text = (value: string): Seg => ({ type: 'text', text: value })
const gap = (answer: string): Seg => ({ type: 'gap', answer })
const NBSP = '\u00a0'

function itemOf(
  segments: unknown[],
  extraWords: unknown,
  version = 1,
): Record<string, unknown> {
  const payload: Record<string, unknown> = { segments }
  if (extraWords !== undefined) payload.extraWords = extraWords
  return {
    id: 'w1',
    type: 'gap-fill-word-box',
    title: null,
    payload,
    position: 1,
    version,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }
}

type Route = (init?: RequestInit) => Response | Promise<Response>

function backend(items: unknown[], routes: Record<string, Route> = {}) {
  const all: Record<string, Route> = {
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
    ...routes,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    const handler = all[key]
    return Promise.resolve(handler ? handler(init) : problem(404, 'NOT_FOUND'))
  })
}

const writes = () =>
  (fetchMock.mock.calls as [string, RequestInit | undefined][])
    .map(
      ([url, init]) =>
        `${init?.method ?? 'GET'} ${String(url).replace('/api/', '')}`,
    )
    .filter((call) => !call.startsWith('GET '))

function open(query: string) {
  return render(
    <ItemTypesContext value={registry}>
      <MemoryRouter initialEntries={[`/teacher/courses/c1/lessons/l1${query}`]}>
        <App />
      </MemoryRouter>
    </ItemTypesContext>,
  )
}

const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const bundle = () => (i18next.language === 'ru' ? ru : en)
const textArea = () =>
  within(pane()).getByRole('textbox', {
    name: bundle().items.wordBox.label,
  }) as HTMLTextAreaElement
const extraArea = () =>
  within(pane()).getByRole('textbox', {
    name: bundle().items.wordBox.extraLabel,
  }) as HTMLTextAreaElement
const saveButton = () =>
  within(pane()).getByRole('button', {
    name: bundle().items.editor.save,
  }) as HTMLButtonElement
const note = () =>
  saveButton().closest('footer')!.lastElementChild as HTMLElement
const type = (value: string) =>
  fireEvent.change(textArea(), { target: { value } })
const typeExtras = (value: string) =>
  fireEvent.change(extraArea(), { target: { value } })
const listOf = (area: HTMLElement) =>
  area.parentElement!.querySelector('ul[id]')
const linesOf = (area: HTMLElement) =>
  Array.from(listOf(area)?.querySelectorAll('li') ?? []).map(
    (li) => li.textContent,
  )
const textLines = () => linesOf(textArea())
const extraLines = () => linesOf(extraArea())
const banner = () => within(pane()).queryByRole('alert')
const marked = (area: HTMLElement) => area.getAttribute('aria-invalid')

async function openSaved(
  segments: unknown[],
  extraWords: unknown,
  routes: Record<string, Route> = {},
) {
  backend([itemOf(segments, extraWords)], routes)
  open('?item=w1')
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('textbox', { name: bundle().items.wordBox.label })
}

async function openDraft() {
  backend([])
  open('')
  fireEvent.click(
    await screen.findByRole('button', { name: bundle().items.add }),
  )
  fireEvent.click(
    within(
      screen.getByRole('list', { name: bundle().items.picker.label }),
    ).getByRole('button', {
      name: new RegExp(bundle().items.types.gapFillWordBox.full),
    }),
  )
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('textbox', { name: bundle().items.wordBox.label })
}

const saved = (segments: unknown[], extraWords: unknown) => ({
  [patchPath]: () => json(itemOf(segments, extraWords, 2)),
})

// Presses "Save" and waits until the check has run and its lines have rendered.
async function press() {
  const before = checks.length
  saveButton().focus()
  fireEvent.click(saveButton())
  await waitFor(() => expect(checks.length).toBe(before + 1))
  await act(() => Promise.resolve())
}

// Presses "Save" and waits for the request of a Save that passed the check.
async function pressSending() {
  fireEvent.click(saveButton())
  await waitFor(() => expect(writes()).toEqual([patchPath]))
}

const tr = (key: string, values: Record<string, unknown> = {}) =>
  i18next.t(key, values) as string
// a Russian text read after the language is switched
const lz =
  (key: string, values: Record<string, unknown> = {}) =>
  () =>
    tr(key, values)
type Lazy = string | string[] | (() => string) | (() => string)[]
const now = (value: Lazy): string[] =>
  (Array.isArray(value) ? value : [value]).map((one) =>
    typeof one === 'function' ? one() : one,
  )

// the item of the most scenarios: the text `I [go] home`
const goHome = [text('I '), gap('go'), text(' home')]

const syntaxCases = [
  {
    ui: 'en',
    markup: 'I have a [cat. Go now.',
    code: 'UNCLOSED',
    draft: false,
    line: 'Gap 1 “[cat. Go now.” is not closed. Add ] after it.',
  },
  {
    ui: 'en',
    markup: 'A] b',
    code: 'STRAY',
    draft: false,
    line: 'A ] after “A” has no [ before it. Write \\] to use it as text.',
  },
  {
    ui: 'en',
    markup: '[a [b]',
    code: 'NESTED',
    draft: false,
    line: 'Gap 1 “[a [b]” has a second [. Write \\[ to use it as text.',
  },
  {
    ui: 'en',
    markup: 'A] b',
    code: 'STRAY',
    draft: true,
    line: 'A ] after “A” has no [ before it. Write \\] to use it as text.',
  },
  {
    ui: 'ru',
    markup: 'I have a [cat. Go now.',
    code: 'UNCLOSED',
    draft: false,
    line: 'Пропуск 1 «[cat. Go now.» не закрыт. Добавьте ] после него.',
  },
  {
    ui: 'ru',
    markup: 'A] b',
    code: 'STRAY',
    draft: false,
    line: 'После «A» стоит ] без парной [. Напишите \\], чтобы использовать её как текст.',
  },
]

test.each(syntaxCases)(
  '[web-item-word-box/R2-S8] A markup syntax error stops the Save and shows its message at the text area ($ui, $markup, draft $draft)',
  async ({ ui, markup, code, draft, line }) => {
    await i18next.changeLanguage(ui)
    if (draft) await openDraft()
    else await openSaved(goHome, ['walk'])
    type(markup)
    await press()
    expect(writes()).toEqual([])
    expect(checks.at(-1)).toEqual({ 'payload.segments': [code] })
    expect(marked(textArea())).toBe('true')
    expect(document.activeElement).toBe(textArea())
    expect(textLines()).toEqual([line])
    expect(listOf(textArea())!.querySelectorAll('li svg')).toHaveLength(1)
    // under the hint and the limits line, described by the list
    const ids = textArea().getAttribute('aria-describedby')!.split(' ')
    expect(ids).toHaveLength(3)
    expect(document.getElementById(ids[2])).toBe(listOf(textArea()))
    expect(listOf(textArea())!.getAttribute('role')).toBeNull()
    expect(listOf(textArea())!.getAttribute('aria-live')).toBeNull()
    expect(banner()).toBeNull()
    expect(textArea().value).toBe(markup)
    expect(saveButton().textContent).toBe(bundle().items.editor.save)
    expect(note().textContent).toBe(
      draft
        ? bundle().items.draft.notSaved
        : bundle().items.editor.note.unsaved,
    )
  },
)

test('[web-item-word-box/R2-S8] A syntax error and a blank answer return the one key with the syntax code, and the blank answer shows after the fix', async () => {
  await openSaved(goHome, [])
  type('[] x]')
  await press()
  expect(checks.at(-1)).toEqual({ 'payload.segments': ['STRAY'] })
  expect(textLines()).toHaveLength(1)
  expect(textLines()[0]).not.toContain('no answer')
  type('[] x')
  await press()
  expect(checks.at(-1)).toEqual({ 'payload.segments[0].answer': ['REQUIRED'] })
  expect(textLines()).toEqual([
    'Gap 1 “[]” has no answer. Write the word inside the brackets.',
  ])
})

const blankLine = (n: number) =>
  tr('items.wordBox.errors.emptyAnswer', { number: n, snippet: '[]' })

test.each(['en', 'ru'])(
  '[web-item-word-box/R2-S9] A blank answer stops the Save with a line for each blank gap (a, b: %s)',
  async (ui) => {
    await i18next.changeLanguage(ui)
    await openSaved(goHome, [])
    type('I have a [] and a [dog].')
    await press()
    expect(writes()).toEqual([])
    expect(checks.at(-1)).toEqual({
      'payload.segments[1].answer': ['REQUIRED'],
    })
    expect(textLines()).toEqual([blankLine(1)])
    if (ui === 'en') {
      expect(textLines()[0]).toBe(
        'Gap 1 “[]” has no answer. Write the word inside the brackets.',
      )
    } else {
      expect(textLines()[0]).toBe(
        'В пропуске 1 «[]» нет ответа. Напишите слово внутри скобок.',
      )
    }
    expect(marked(textArea())).toBe('true')
    expect(document.activeElement).toBe(textArea())

    type('[ ] and [] and [cat]')
    await press()
    expect(checks.at(-1)).toEqual({
      'payload.segments[0].answer': ['REQUIRED'],
    })
    expect(textLines()).toEqual([blankLine(1), blankLine(2)])
    expect(banner()).toBeNull()
  },
)

test('[web-item-word-box/R2-S9] A text with no blank answer sends one request, and a stored blank answer is flagged the same way', async () => {
  await openSaved(goHome, [], saved(goHome, []))
  type('[go] and [dog]')
  await pressSending()
  expect(textLines()).toEqual([])
  expect(checks.at(-1)).toBeNull()
  cleanup()
  fetchMock.mockReset()
  checks.length = 0

  // (d) a stored item whose gap has the answer "   ": the Title-only Save is stopped
  const stored = [text('a '), gap('   ')]
  await openSaved(stored, [], saved(stored, []))
  fireEvent.change(
    within(pane()).getByRole('textbox', { name: en.items.editor.titleLabel }),
    { target: { value: 'New title' } },
  )
  await press()
  expect(writes()).toEqual([])
  expect(checks.at(-1)).toEqual({ 'payload.segments[1].answer': ['REQUIRED'] })
  expect(textLines()).toEqual([
    'Gap 1 “[   ]” has no answer. Write the word inside the brackets.',
  ])
  expect(document.activeElement).toBe(textArea())
})

test('[web-item-word-box/R2-S9] The word box has its own message for no gap, not the gap-fill one', async () => {
  await openSaved(goHome, [], {
    [patchPath]: () =>
      invalid([{ field: 'payload.segments', code: 'REQUIRED' }]),
  })
  type('only text')
  await pressSending()
  await waitFor(() =>
    expect(textLines()).toEqual(['Add at least one gap, for example [cat].']),
  )
  expect(textLines()[0]).not.toContain('kitty')
})

const extraCases = [
  {
    id: 'a',
    markup: 'I [go] home',
    extras: 'walk\nrun\nwalk',
    key: { 'payload.extraWords[2]': ['INVALID_FORMAT'] },
    en: ['“walk” is listed twice in the extra words. List each word once.'],
    ru: [lz('items.wordBox.errors.extraRepeatOne', { word: 'walk' })],
  },
  {
    id: 'b',
    markup: 'I [go] home',
    extras: 'x\nx\nx',
    key: { 'payload.extraWords[1]': ['INVALID_FORMAT'] },
    en: [
      `2${NBSP}extra words are listed twice, for example “x”. List each word once.`,
    ],
    ru: [lz('items.wordBox.errors.extraRepeat', { count: 2, word: 'x' })],
  },
  {
    id: 'c',
    markup: 'I [go] home',
    extras: 'go\nrun',
    key: { 'payload.extraWords[0]': ['INVALID_FORMAT'] },
    en: ['“go” is the answer in gap 1. Remove it from the extra words.'],
    ru: [
      lz('items.wordBox.errors.extraIsAnswerOne', {
        word: 'go',
        number: 1,
      }),
    ],
  },
  {
    id: 'f',
    markup: 'I [go] home',
    extras: 'dog \ndog',
    key: { 'payload.extraWords[1]': ['INVALID_FORMAT'] },
    en: ['“dog” is listed twice in the extra words. List each word once.'],
    ru: [lz('items.wordBox.errors.extraRepeatOne', { word: 'dog' })],
  },
  {
    id: 'g',
    markup: '[go] and [x]',
    extras: 'go\nwalk\nwalk',
    key: { 'payload.extraWords[0]': ['INVALID_FORMAT'] },
    en: [
      '“walk” is listed twice in the extra words. List each word once.',
      '“go” is the answer in gap 1. Remove it from the extra words.',
    ],
    ru: [
      lz('items.wordBox.errors.extraRepeatOne', { word: 'walk' }),
      lz('items.wordBox.errors.extraIsAnswerOne', {
        word: 'go',
        number: 1,
      }),
    ],
  },
  {
    id: 'h',
    markup: '[<b>x</b>] home',
    extras: '**a**\n**a**',
    key: { 'payload.extraWords[1]': ['INVALID_FORMAT'] },
    en: ['“**a**” is listed twice in the extra words. List each word once.'],
    ru: [lz('items.wordBox.errors.extraRepeatOne', { word: '**a**' })],
  },
]

test.each(
  ['en', 'ru'].flatMap((ui) =>
    extraCases.map((entry) => ({
      ui,
      ...entry,
      lines: entry[ui as 'en' | 'ru'],
    })),
  ),
)(
  '[web-item-word-box/R2-S10] A repeated extra word and an extra word equal to an answer are flagged at the later one ($ui, $id)',
  async ({ ui, markup, extras, key, lines }) => {
    await i18next.changeLanguage(ui)
    await openSaved(goHome, [])
    type(markup)
    typeExtras(extras)
    await press()
    expect(writes()).toEqual([])
    expect(checks.at(-1)).toEqual(key)
    expect(extraLines()).toEqual(now(lines))
    expect(marked(extraArea())).toBe('true')
    expect(document.activeElement).toBe(extraArea())
    // the text area of the markup is not marked by these keys
    expect(marked(textArea())).toBeNull()
    expect(textLines()).toEqual([])
    expect(listOf(extraArea())!.querySelector('b')).toBeNull()
    expect(banner()).toBeNull()
  },
)

test.each([
  { id: 'd', markup: '[go] and [go]', extras: 'run' },
  { id: 'e', markup: 'I [go] home', extras: 'Go\nGO' },
])(
  '[web-item-word-box/R2-S10] No error: the same answer in two gaps, and words that differ by case, send one request ($id)',
  async ({ markup, extras }) => {
    await openSaved(goHome, [], saved(goHome, []))
    type(markup)
    typeExtras(extras)
    await pressSending()
    expect(checks.at(-1)).toBeNull()
    expect(extraLines()).toEqual([])
  },
)

test.each([
  {
    id: 'a',
    markup: 'A] b',
    extras: 'x\nx',
    keys: {
      'payload.segments': ['STRAY'],
      'payload.extraWords[1]': ['INVALID_FORMAT'],
    },
    both: true,
  },
  {
    id: 'b',
    markup: '[] and [dog]',
    extras: 'dog\ny\ny',
    keys: {
      'payload.segments[0].answer': ['REQUIRED'],
      'payload.extraWords[0]': ['INVALID_FORMAT'],
    },
    both: true,
  },
])(
  '[web-item-word-box/R2-S11] Everything the check finds is shown at once, and focus goes to the first marked control ($id)',
  async ({ markup, extras, keys }) => {
    await openSaved(goHome, [])
    type(markup)
    typeExtras(extras)
    await press()
    expect(writes()).toEqual([])
    expect(checks.at(-1)).toEqual(keys)
    expect(textLines().length).toBeGreaterThan(0)
    expect(extraLines().length).toBeGreaterThan(0)
    expect(marked(textArea())).toBe('true')
    expect(marked(extraArea())).toBe('true')
    expect(document.activeElement).toBe(textArea())
    expect(banner()).toBeNull()
  },
)

test.each([
  { id: 'c', markup: '[cat]', extras: 'cat', key: 'payload.extraWords[0]' },
  { id: 'd', markup: '[] x', extras: 'v', key: 'payload.segments[0].answer' },
])(
  '[web-item-word-box/R2-S11] Only the faulty area is marked and takes focus ($id)',
  async ({ id, markup, extras, key }) => {
    await openSaved(goHome, [])
    type(markup)
    typeExtras(extras)
    await press()
    expect(Object.keys(checks.at(-1)!)).toEqual([key])
    const faulty = id === 'c' ? extraArea() : textArea()
    const clean = id === 'c' ? textArea() : extraArea()
    expect(marked(faulty)).toBe('true')
    expect(marked(clean)).toBeNull()
    expect(document.activeElement).toBe(faulty)
    expect(banner()).toBeNull()
    expect(within(pane()).queryByRole('alertdialog')).toBeNull()
  },
)

test('[web-item-word-box/R2-S11] The lines of a Russian run stand under their own controls at once', async () => {
  await i18next.changeLanguage('ru')
  await openSaved(goHome, [])
  type('A] b')
  typeExtras('x\nx')
  await press()
  expect(textLines()).toHaveLength(1)
  expect(extraLines()).toEqual([
    tr('items.wordBox.errors.extraRepeatOne', { word: 'x' }),
  ])
  expect(document.activeElement).toBe(textArea())
})

test('[web-item-word-box/R2-S12] One control carries one mark for one key, whatever the number of lines it shows', async () => {
  await openSaved(goHome, [])
  type('[go] and [x]')
  typeExtras('go\nwalk\nwalk')
  await press()
  expect(Object.keys(checks.at(-1)!)).toEqual(['payload.extraWords[0]'])
  expect(extraLines()).toHaveLength(2)
  expect(marked(extraArea())).toBe('true')
  expect(marked(textArea())).toBeNull()
  const ids = extraArea().getAttribute('aria-describedby')!.split(' ')
  // the hint, the count line, then the one list that holds both lines
  expect(ids).toHaveLength(3)
  expect(document.getElementById(ids[2])).toBe(listOf(extraArea()))
  expect(listOf(extraArea())!.getAttribute('role')).toBeNull()
  expect(listOf(extraArea())!.getAttribute('aria-live')).toBeNull()
  expect(banner()).toBeNull()
  expect(document.activeElement).toBe(extraArea())
  expect(pane().querySelectorAll('[aria-invalid="true"]')).toHaveLength(1)

  // two blank gaps: one key at the text area, two lines, one mark
  type('[ ] and [] and [cat]')
  typeExtras('ok')
  await press()
  expect(Object.keys(checks.at(-1)!)).toEqual(['payload.segments[0].answer'])
  expect(textLines()).toHaveLength(2)
  expect(pane().querySelectorAll('[aria-invalid="true"]')).toHaveLength(1)
  expect(marked(extraArea())).toBeNull()
  expect(banner()).toBeNull()
  expect(document.activeElement).toBe(textArea())
})

test('[web-item-word-box/R2-S13] The lines are built once when the errors arrive and stay until the next Save', async () => {
  await openSaved(goHome, [], saved(goHome, []))
  type('I [go] home')
  typeExtras('walk\nrun\nwalk')
  await press()
  const before = extraLines()
  const describedBefore = extraArea().getAttribute('aria-describedby')
  expect(before).toEqual([
    '“walk” is listed twice in the extra words. List each word once.',
  ])
  typeExtras('walk\nrun\nwalks')
  type('I [go] home again')
  expect(extraLines()).toEqual(before)
  expect(marked(extraArea())).toBe('true')
  expect(extraArea().getAttribute('aria-describedby')).toBe(describedBefore)
  expect(listOf(extraArea())!.getAttribute('role')).toBeNull()
  expect(listOf(extraArea())!.getAttribute('aria-live')).toBeNull()

  // the next Save clears the lines before the check runs; the valid text sends the request
  await pressSending()
  expect(extraLines()).toEqual([])
  expect(marked(extraArea())).toBeNull()
  expect(extraArea().hasAttribute('aria-invalid')).toBe(false)
  cleanup()
  fetchMock.mockReset()

  // a text area with a blank-answer line keeps it while typing, with the numbers of the press
  await openSaved(goHome, [])
  type('I have a [] and a [dog].')
  await press()
  const first = textLines()
  type('[x] and [y]')
  expect(textLines()).toEqual(first)
  expect(first).toEqual([blankLine(1)])
  expect(marked(extraArea())).toBeNull()
})

// the text of R2-S14 and its gaps 1 to 4 at the segments 1, 3, 5 and 7
const long = 'a'.repeat(101)
const s14Markup = `I [go] to [school] with [${long}] and [x].`
const s14Segments = [
  text('I '),
  gap('go'),
  text(' to '),
  gap('school'),
  text(' with '),
  gap(long),
  text(' and '),
  gap('x'),
  text('.'),
]
const s14 = [
  {
    field: 'payload.segments',
    code: 'REQUIRED',
    en: 'Add at least one gap, for example [cat].',
    ru: lz('items.wordBox.errors.noGap'),
  },
  {
    field: 'payload.segments',
    code: 'TOO_LONG',
    en: 'Use at most 25 gaps.',
    ru: lz('items.gapFill.errors.tooManyGaps', { max: 25 }),
  },
  {
    field: 'payload.segments[0].text',
    code: 'TOO_LONG',
    en: 'The text before gap 1 is longer than 500 characters. Add a gap or shorten it.',
    ru: lz('items.gapFill.errors.textTooLong', { number: 1, max: 500 }),
  },
  {
    field: 'payload.segments[8].text',
    code: 'TOO_LONG',
    en: 'The text after the last gap is longer than 500 characters. Add a gap or shorten it.',
    ru: lz('items.gapFill.errors.textTooLongLast', { max: 500 }),
  },
  {
    field: 'payload.segments[5].answer',
    code: 'TOO_LONG',
    en: `An answer in gap 3 “[${long}]” is longer than 100 characters.`,
    ru: lz('items.gapFill.errors.answerTooLong', {
      number: 3,
      snippet: `[${long}]`,
      max: 100,
    }),
  },
  {
    field: 'payload.segments[2].text',
    code: 'REQUIRED',
    en: en.fieldErrors.REQUIRED,
    ru: ru.fieldErrors.REQUIRED,
  },
  {
    field: 'payload.segments[2]',
    code: 'INVALID_FORMAT',
    en: en.fieldErrors.INVALID_FORMAT,
    ru: ru.fieldErrors.INVALID_FORMAT,
  },
  {
    field: 'payload.segments[0]',
    code: 'INVALID_TYPE',
    en: en.fieldErrors.INVALID_TYPE,
    ru: ru.fieldErrors.INVALID_TYPE,
  },
  {
    field: 'payload.segments[3].answer',
    code: 'REQUIRED',
    en: 'Gap 2 “[school]” has no answer. Write the word inside the brackets.',
    ru: lz('items.wordBox.errors.emptyAnswer', {
      number: 2,
      snippet: '[school]',
    }),
  },
]

test.each(
  ['en', 'ru'].flatMap((ui) =>
    s14.map((entry) => ({ ui, ...entry, line: entry[ui as 'en' | 'ru'] })),
  ),
)(
  '[web-item-word-box/R2-S14] A backend 400 is mapped to the text area and a message ($ui, $field $code)',
  async ({ ui, field, code, line }) => {
    await i18next.changeLanguage(ui)
    await openSaved(goHome, [], {
      [patchPath]: () => invalid([{ field, code }]),
    })
    type(s14Markup)
    saveButton().focus()
    fireEvent.click(saveButton())
    await waitFor(() => expect(textLines()).toHaveLength(1))
    expect(writes()).toEqual([patchPath])
    expect(checks.at(-1)).toBeNull()
    expect(textLines()).toEqual(now(line))
    expect(marked(textArea())).toBe('true')
    await waitFor(() => expect(document.activeElement).toBe(textArea()))
    expect(textArea().value).toBe(s14Markup)
    expect(banner()).toBeNull()
    const body = JSON.parse(
      String(
        (fetchMock.mock.calls as [string, RequestInit][]).find(
          ([, init]) => init?.method === 'PATCH',
        )![1].body,
      ),
    )
    expect(body.payload.segments).toEqual(s14Segments)
  },
)

function renderEditor(
  markup: string,
  extraWords: string[],
  errors: PayloadErrors,
) {
  return render(
    <WordBoxEditor
      payload={{
        segments: parseGapMarkup(markup, 'word-box').segments,
        extraWords,
      }}
      onChange={() => {}}
      errors={errors}
      lang="en"
      onBusy={() => {}}
      registerCheck={() => {}}
    />,
  )
}

const areaOf = (label: string) =>
  screen.getByRole('textbox', { name: label }) as HTMLTextAreaElement
const extraOf = () => areaOf(bundle().items.wordBox.extraLabel)
const textOf = () => areaOf(bundle().items.wordBox.label)

const s15Words = ['walk', 'run', 'walk', long, 'go']
const s15 = [
  {
    key: 'payload.extraWords',
    code: 'TOO_LONG',
    en: `Use at most 10${NBSP}extra words.`,
    ru: lz('items.wordBox.errors.extraTooMany', { max: 10 }),
  },
  {
    key: 'payload.extraWords[3]',
    code: 'TOO_LONG',
    en: `1${NBSP}extra word is longer than 100${NBSP}characters. Shorten it.`,
    ru: lz('items.wordBox.errors.extraTooLong', { count: 1, max: 100 }),
  },
  {
    key: 'payload.extraWords[2]',
    code: 'INVALID_FORMAT',
    en: '“walk” is listed twice in the extra words. List each word once.',
    ru: lz('items.wordBox.errors.extraRepeatOne', { word: 'walk' }),
  },
  {
    key: 'payload.extraWords[4]',
    code: 'INVALID_FORMAT',
    en: '“go” is the answer in gap 1. Remove it from the extra words.',
    ru: lz('items.wordBox.errors.extraIsAnswerOne', {
      word: 'go',
      number: 1,
    }),
  },
  {
    key: 'payload.extraWords[0]',
    code: 'INVALID_FORMAT',
    en: en.fieldErrors.INVALID_FORMAT,
    ru: ru.fieldErrors.INVALID_FORMAT,
  },
  {
    key: 'payload.extraWords[1]',
    code: 'REQUIRED',
    en: en.fieldErrors.REQUIRED,
    ru: ru.fieldErrors.REQUIRED,
  },
  {
    key: 'payload.extraWords',
    code: 'INVALID_TYPE',
    en: en.fieldErrors.INVALID_TYPE,
    ru: ru.fieldErrors.INVALID_TYPE,
  },
  {
    key: 'payload.extraWords[0]',
    code: 'INVALID_TYPE',
    en: en.fieldErrors.INVALID_TYPE,
    ru: ru.fieldErrors.INVALID_TYPE,
  },
]

test.each(
  ['en', 'ru'].flatMap((ui) =>
    s15.map((entry) => ({ ui, ...entry, line: entry[ui as 'en' | 'ru'] })),
  ),
)(
  '[web-item-word-box/R2-S15] A backend 400 is mapped to the extra words and a message ($ui, $key $code)',
  async ({ ui, key, code, line }) => {
    await i18next.changeLanguage(ui)
    renderEditor('I [go] home', s15Words, { [key]: [code] })
    expect(linesOf(extraOf())).toEqual(now(line))
    expect(marked(extraOf())).toBe('true')
    expect(marked(textOf())).toBeNull()
    expect(linesOf(textOf())).toEqual([])
    // the count line stays the second description, the list the third
    expect(extraOf().getAttribute('aria-describedby')!.split(' ')).toHaveLength(
      3,
    )
    expect(extraOf().value).toBe(s15Words.join('\n'))
  },
)

test.each(['en', 'ru'])(
  '[web-item-word-box/R2-S15] A stored blank extra word is flagged at its own line (%s)',
  async (ui) => {
    await i18next.changeLanguage(ui)
    renderEditor('[go]', ['x', '', 'y'], {
      'payload.extraWords[1]': ['REQUIRED'],
    })
    expect(linesOf(extraOf())).toEqual([
      ui === 'en'
        ? 'An extra word is empty. Remove the empty line.'
        : 'Одно из лишних слов пустое. Удалите пустую строку.',
    ])
    expect(marked(extraOf())).toBe('true')
  },
)

test('[web-item-word-box/R2-S15] Through the page the extra words area takes the focus, for a stored blank word and for a count', async () => {
  const stored = [text('a '), gap('go')]
  await openSaved(stored, ['x', '', 'y'], {
    [patchPath]: () =>
      invalid([{ field: 'payload.extraWords[1]', code: 'REQUIRED' }]),
  })
  fireEvent.change(
    within(pane()).getByRole('textbox', { name: en.items.editor.titleLabel }),
    { target: { value: 'New title' } },
  )
  fireEvent.click(saveButton())
  await waitFor(() =>
    expect(extraLines()).toEqual([
      'An extra word is empty. Remove the empty line.',
    ]),
  )
  expect(checks.at(-1)).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(extraArea()))
  expect(marked(extraArea())).toBe('true')
  expect(extraArea().value).toBe('x\n\ny')
  cleanup()
  fetchMock.mockReset()

  await openSaved(goHome, ['walk'], {
    [patchPath]: () =>
      invalid([{ field: 'payload.extraWords', code: 'TOO_LONG' }]),
  })
  typeExtras('a\nb')
  fireEvent.click(saveButton())
  await waitFor(() =>
    expect(extraLines()).toEqual([`Use at most 10${NBSP}extra words.`]),
  )
  await waitFor(() => expect(document.activeElement).toBe(extraArea()))
})

test('[web-item-word-box/R2-S16] Two overlong answers give two lines at the text area, one mark and the banner', async () => {
  const segments = [text('I '), gap('a'), text(' and '), gap('b')]
  const markup = `I [${long}] and [${long.replace(/a/g, 'b')}]`
  await openSaved(segments, [], {
    [patchPath]: () =>
      invalid([
        { field: 'payload.segments[1].answer', code: 'TOO_LONG' },
        { field: 'payload.segments[3].answer', code: 'TOO_LONG' },
      ]),
  })
  type(markup)
  saveButton().focus()
  fireEvent.click(saveButton())
  await waitFor(() => expect(textLines()).toHaveLength(2))
  expect(checks.at(-1)).toBeNull()
  expect(textLines()).toEqual([
    `An answer in gap 1 “[${long}]” is longer than 100 characters.`,
    `An answer in gap 2 “[${long.replace(/a/g, 'b')}]” is longer than 100 characters.`,
  ])
  expect(pane().querySelectorAll('[aria-invalid="true"]')).toHaveLength(1)
  expect(marked(textArea())).toBe('true')
  expect((await within(pane()).findByRole('alert')).textContent).toBe(
    en.errors.VALIDATION_FAILED,
  )
  await waitFor(() => expect(document.activeElement).toBe(textArea()))
})

test('[web-item-word-box/R2-S16] Two overlong extra words give one counted line at the extra words, one mark and the banner', async () => {
  await openSaved([text('x '), gap('a')], [], {
    [patchPath]: () =>
      invalid([
        { field: 'payload.extraWords[1]', code: 'TOO_LONG' },
        { field: 'payload.extraWords[2]', code: 'TOO_LONG' },
      ]),
  })
  type('[a]')
  typeExtras(`x\n${long}\n${long}b\ny`)
  saveButton().focus()
  fireEvent.click(saveButton())
  await waitFor(() => expect(extraLines()).toHaveLength(1))
  expect(checks.at(-1)).toBeNull()
  expect(extraLines()).toEqual([
    `2${NBSP}extra words are longer than 100${NBSP}characters. Shorten it.`,
  ])
  expect(pane().querySelectorAll('[aria-invalid="true"]')).toHaveLength(1)
  expect((await within(pane()).findByRole('alert')).textContent).toBe(
    en.errors.VALIDATION_FAILED,
  )
  await waitFor(() => expect(document.activeElement).toBe(extraArea()))
})

test('[web-item-word-box/R2-S16] Several keys given straight to the Editor: one line for each blank gap, one counted line for a cause, and no line for what the text lacks', () => {
  // two blank answers
  const first = renderEditor('[] [] [dog]', ['walk', 'walk', 'walk'], {
    'payload.segments[0].answer': ['REQUIRED'],
    'payload.segments[2].answer': ['REQUIRED'],
  })
  expect(linesOf(textOf())).toEqual([blankLine(1), blankLine(2)])
  expect(marked(textOf())).toBe('true')
  expect(marked(extraOf())).toBeNull()
  first.unmount()

  // two repeats
  const second = renderEditor('[] [] [dog]', ['walk', 'walk', 'walk'], {
    'payload.extraWords[1]': ['INVALID_FORMAT'],
    'payload.extraWords[2]': ['INVALID_FORMAT'],
  })
  expect(linesOf(extraOf())).toEqual([
    `2${NBSP}extra words are listed twice, for example “walk”. List each word once.`,
  ])
  expect(marked(extraOf())).toBe('true')
  second.unmount()

  // a segment index the text lacks, and a bare `payload`: no line, no mark
  const unplaced: PayloadErrors[] = [
    { 'payload.segments[9].answer': ['REQUIRED'] },
    { payload: ['UNKNOWN_FIELD'] },
    { payload: ['INVALID_FORMAT'] },
  ]
  for (const errors of unplaced) {
    const run = renderEditor('[] [] [dog]', ['walk', 'walk', 'walk'], errors)
    expect(linesOf(textOf())).toEqual([])
    expect(linesOf(extraOf())).toEqual([])
    expect(marked(textOf())).toBeNull()
    expect(marked(extraOf())).toBeNull()
    expect(run.container.querySelector('ul[id]')).toBeNull()
    run.unmount()
  }

  // two keys at two areas: both marked
  renderEditor('[] [] [dog]', ['walk', 'walk', 'walk'], {
    'payload.segments[0].answer': ['REQUIRED'],
    'payload.extraWords[0]': ['INVALID_FORMAT'],
  })
  expect(marked(textOf())).toBe('true')
  expect(marked(extraOf())).toBe('true')
})

test('[web-item-word-box/R2-S16] A key the Editor cannot place falls back to the banner with focus on "Save"', async () => {
  await openSaved(goHome, [], {
    [patchPath]: () =>
      invalid([{ field: 'payload.segments[9].answer', code: 'REQUIRED' }]),
  })
  type('I [go] there')
  fireEvent.click(saveButton())
  expect((await within(pane()).findByRole('alert')).textContent).toBe(
    en.errors.VALIDATION_FAILED,
  )
  expect(marked(textArea())).toBeNull()
  expect(marked(extraArea())).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(saveButton()))
})

async function bareKeyRun(code: string) {
  await openSaved(goHome, [], {
    [patchPath]: () => invalid([{ field: 'payload', code }]),
  })
  type('I [go] there')
  fireEvent.click(saveButton())
  expect((await within(pane()).findByRole('alert')).textContent).toBe(
    en.errors.VALIDATION_FAILED,
  )
  expect(textLines()).toEqual([])
  expect(extraLines()).toEqual([])
  expect(marked(textArea())).toBeNull()
  expect(marked(extraArea())).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(saveButton()))
}

test('[web-item-word-box/R2-S16] The bare key payload UNKNOWN_FIELD shows no message, marks no control and falls back to the banner with focus on "Save"', async () => {
  await bareKeyRun('UNKNOWN_FIELD')
})

test('[web-item-word-box/R2-S16] The bare key payload INVALID_FORMAT shows no message, marks no control and falls back to the banner with focus on "Save"', async () => {
  await bareKeyRun('INVALID_FORMAT')
})

test('[web-item-word-box/R2-S17] A 400 that arrives after the teacher typed during the Save is mapped by the snapshot of the Save press', async () => {
  const held = { release: () => {} }
  const gate = new Promise<void>((resolve) => (held.release = resolve))
  const segments = [text('I '), gap('go'), text(' to '), gap('school')]
  await openSaved(segments, ['walk', 'run'], {
    [patchPath]: async () => {
      await gate
      return invalid([
        { field: 'payload.segments[3].answer', code: 'TOO_LONG' },
        { field: 'payload.extraWords[0]', code: 'INVALID_FORMAT' },
      ])
    },
  })
  type('I [go] to [school]!')
  saveButton().focus()
  fireEvent.click(saveButton())
  await waitFor(() => expect(writes()).toEqual([patchPath]))
  // while the request is out: the first gap is deleted and `walk` removed
  type('I go to [school]!')
  typeExtras('run')
  expect(textArea().disabled).toBe(false)
  expect(extraArea().disabled).toBe(false)
  held.release()
  await waitFor(() => expect(textLines()).toHaveLength(1))
  expect(textLines()).toEqual([
    'An answer in gap 2 “[school]” is longer than 100 characters.',
  ])
  expect(extraLines()).toEqual([en.fieldErrors.INVALID_FORMAT])
  expect(marked(textArea())).toBe('true')
  expect(marked(extraArea())).toBe('true')
  expect(banner()).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(textArea()))
  expect(textArea().value).toBe('I go to [school]!')
  expect(extraArea().value).toBe('run')
  expect(writes()).toEqual([patchPath])
})

test('[web-item-word-box/R2-S6] A stored answer with edge spaces and an equal extra word: the check flags the extra word after the first edit', async () => {
  await openSaved([gap(' go ')], ['go'])
  type('[ go ]x')
  await press()
  expect(writes()).toEqual([])
  expect(checks.at(-1)).toEqual({ 'payload.extraWords[0]': ['INVALID_FORMAT'] })
  expect(extraLines()).toEqual([
    '“go” is the answer in gap 1. Remove it from the extra words.',
  ])
  expect(document.activeElement).toBe(extraArea())
})

test.each(
  (['en', 'ru'] as const).flatMap((ui) =>
    ['] b', 'a\n] b'].map((markup) => ({ ui, markup })),
  ),
)(
  '[web-item-word-box/R2-S20] A `]` at the start of a line gets the message with no quote ($ui, $markup)',
  async ({ ui, markup }) => {
    await i18next.changeLanguage(ui)
    await openSaved(goHome, ['walk'])
    type(markup)
    await press()
    expect(writes()).toEqual([])
    expect(marked(textArea())).toBe('true')
    expect(document.activeElement).toBe(textArea())
    expect(textLines()).toEqual([
      {
        en: 'A ] at the start of a line has no [ before it. Write \\] to use it as text.',
        ru: 'В начале строки стоит ] без парной [. Напишите \\], чтобы использовать её как текст.',
      }[ui],
    ])
  },
)
