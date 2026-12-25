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
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { App } from '../../App'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { setWide } from '../../test-viewport'
import styles from '../../ui/Field.module.css'
import { catalogueRowOf } from '../catalogue'
import { parseGapMarkup } from '../gapFill/markup'
import {
  ITEM_TYPES,
  ItemTypesContext,
  type AnyItemTypeEntry,
  type EditorProps,
  type PayloadErrors,
} from '../registry'
import { DropdownEditor, type DropdownPayload } from './Editor'

// The dropdown Editor over a test registry (web-item-dropdown R1 and R2): the lesson page with
// the backend answered by `fetch` stubs. The tests swap the application's entry for a
// spied one through `ItemTypesContext`.

const fetchMock = vi.fn()

const emitted: DropdownPayload[] = []
const checks: (PayloadErrors | null | undefined)[] = []

// The Editor with a spy on `onChange` and on the result of the registered check.
function SpiedEditor(props: EditorProps<DropdownPayload>) {
  return (
    <DropdownEditor
      {...props}
      onChange={(payload) => {
        emitted.push(payload)
        props.onChange(payload)
      }}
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

const row = catalogueRowOf('dropdown')
const testEntry: AnyItemTypeEntry = {
  code: row.code,
  names: row.names,
  icon: row.icon,
  initialPayload: () => null,
  draftPayload: () => ({ segments: [] }),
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
  emitted.length = 0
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
type Seg = Record<string, unknown>
const text = (value: string): Seg => ({ type: 'text', text: value })
const gap = (options: string[], correct = 0): Seg => ({
  type: 'gap',
  options,
  correct,
})

function itemOf(segments: unknown[], version = 1) {
  return {
    id: 'd1',
    type: 'dropdown',
    title: null,
    payload: { segments },
    position: 1,
    version,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }
}

type Route = (init?: RequestInit) => Response | Promise<Response>
const bodies: unknown[] = []

function backend(
  items: unknown[],
  routes: Record<string, Route> = {},
  targetLanguage: string | null = null,
) {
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
        targetLanguage,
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
    if (init?.method && init.method !== 'GET' && init.body) {
      bodies.push(JSON.parse(String(init.body)))
    }
    const handler = all[key]
    return Promise.resolve(handler ? handler(init) : problem(404, 'NOT_FOUND'))
  })
  bodies.length = 0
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
    name: bundle().items.dropdown.label,
  }) as HTMLTextAreaElement
const saveButton = () =>
  within(pane()).getByRole('button', {
    name: bundle().items.editor.save,
  }) as HTMLButtonElement
const discardButton = () =>
  within(pane()).getByRole('button', {
    name: bundle().items.editor.discard,
  }) as HTMLButtonElement
const note = () =>
  saveButton().closest('footer')!.lastElementChild as HTMLElement
const type = (value: string) =>
  fireEvent.change(textArea(), { target: { value } })
const list = () => pane().querySelector('ul[id]')
const messages = () =>
  Array.from(list()?.querySelectorAll('li') ?? []).map((li) => li.textContent)
const describedBy = () =>
  textArea()
    .getAttribute('aria-describedby')!
    .split(' ')
    .map((id) => document.getElementById(id)!)
const limitsLine = () => describedBy()[1]
const NBSP = ' '

async function openSaved(
  segments: unknown[],
  routes: Record<string, Route> = {},
  targetLanguage: string | null = null,
) {
  backend([itemOf(segments)], routes, targetLanguage)
  open('?item=d1')
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('textbox', { name: bundle().items.dropdown.label })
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
      name: new RegExp(bundle().items.types.dropdown.full),
    }),
  )
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('textbox', { name: bundle().items.dropdown.label })
}

const cat = [text('The cat '), gap(['is', 'was', 'are'], 1), text(' here.')]
const catRu = [
  text('Кошка '),
  gap(['спят', 'спит', 'спать'], 1),
  text(' дома.'),
]

test.each([
  {
    ui: 'en',
    target: null,
    segments: cat,
    markup: 'The cat [is/was*/are] here.',
    limits:
      'Gaps: 1 of 25. Each gap has 2 to 5 options of up to 100 characters. Text between gaps: up to 500 characters.',
  },
  {
    ui: 'ru',
    target: 'ru',
    segments: catRu,
    markup: 'Кошка [спят/спит*/спать] дома.',
    limits: `Пропусков: 1 из${NBSP}25. В каждом пропуске от 2 до 5${NBSP}вариантов, каждый не длиннее 100${NBSP}символов. Текст между пропусками: не больше 500${NBSP}символов.`,
  },
])(
  '[web-item-dropdown/R1-S2] The editor is a labelled text area of markup with a hint and a limits line, UI language $ui',
  async ({ ui, target, segments, markup, limits }) => {
    await i18next.changeLanguage(ui)
    await openSaved(segments, {}, target)
    const area = textArea()
    expect(area.tagName).toBe('TEXTAREA')
    expect(area.rows).toBe(12)
    expect(area.hasAttribute('maxlength')).toBe(false)
    expect(area.value).toBe(markup)
    expect(area.lang).toBe(target ?? 'en')

    const [hint, line] = describedBy()
    expect(hint.textContent).toBe(bundle().items.dropdown.hint)
    expect(hint.previousElementSibling).toBe(area)
    expect(line.textContent).toBe(limits)
    expect(hint.nextElementSibling).toBe(line)
    expect(line.tagName).toBe('P')
    expect(line.className).toContain(styles.limits)
    expect(line.hasAttribute('role')).toBe(false)
    expect(line.hasAttribute('aria-live')).toBe(false)
    expect(line.textContent).not.toContain('51')
    expect(area.getAttribute('aria-invalid')).toBeNull()
    expect(area.getAttribute('aria-describedby')!.split(' ')).toHaveLength(2)
  },
)

test.each([
  {
    ui: 'en',
    counts: ['0 of 25', '2 of 25', '2 of 25', '25 of 25', '26 of 25'],
  },
  {
    ui: 'ru',
    counts: [
      `0 из${NBSP}25`,
      `2 из${NBSP}25`,
      `2 из${NBSP}25`,
      `25 из${NBSP}25`,
      `26 из${NBSP}25`,
    ],
  },
])(
  '[web-item-dropdown/R1-S3] The gap counter follows the typed text, UI language $ui',
  async ({ ui, counts }) => {
    await i18next.changeLanguage(ui)
    await openSaved(cat, {}, ui === 'ru' ? 'ru' : null)
    const lead = ui === 'ru' ? 'Пропусков: ' : 'Gaps: '
    const counter = () => limitsLine().textContent!.split('.')[0]
    type('')
    expect(counter()).toBe(`${lead}${counts[0]}`)
    type('a [b*/c] [d*/e]')
    expect(counter()).toBe(`${lead}${counts[1]}`)
    type('a [b*/c] [d*/e] [x')
    expect(counter()).toBe(`${lead}${counts[2]}`)
    const line = limitsLine()
    const class25 = (type('[a*/b]'.repeat(25)), line.className)
    expect(counter()).toBe(`${lead}${counts[3]}`)
    type('[a*/b]'.repeat(26))
    expect(counter()).toBe(`${lead}${counts[4]}`)

    // at 26 the line looks as at 25: no role, no live region, no extra class, and Save is not stopped
    expect(limitsLine()).toBe(line)
    expect(line.className).toBe(class25)
    expect(line.hasAttribute('role')).toBe(false)
    expect(line.hasAttribute('aria-live')).toBe(false)
    expect(line.querySelector('svg')).toBeNull()
    expect(textArea().value).toBe('[a*/b]'.repeat(26))
    expect(textArea().getAttribute('aria-invalid')).toBeNull()
    expect(saveButton().disabled).toBe(false)
    fireEvent.click(saveButton())
    await waitFor(() => expect(writes()).toEqual([`PATCH ${itemsPath}/d1`]))
    expect(checks.at(-1)).toBeNull()
  },
)

test('[web-item-dropdown/R1-S4] Typing emits the parsed segments, mounting emits nothing, a gap with no star keeps its text', async () => {
  await openSaved(cat)
  // the mount emits nothing and the note reads "Saved" with "Discard" disabled
  expect(emitted).toEqual([])
  expect(note().textContent).toBe(en.items.editor.note.saved)
  expect(discardButton().disabled).toBe(true)

  // each typed character emits once the parse of the whole text
  type('The cat [is/was*/are] here. Go')
  expect(emitted).toHaveLength(1)
  expect(emitted[0]).toEqual({
    segments: parseGapMarkup('The cat [is/was*/are] here. Go', 'dropdown')
      .segments,
  })
  expect(note().textContent).toBe(en.items.editor.note.unsaved)
  type('The cat [is/was*/are] here.')
  expect(emitted).toHaveLength(2)
  expect(note().textContent).toBe(en.items.editor.note.saved)
  expect(discardButton().disabled).toBe(true)

  // no star: correct 0, and the text is not rewritten
  type('The cat [is/was/are] here.')
  expect(emitted.at(-1)).toEqual({
    segments: [text('The cat '), gap(['is', 'was', 'are'], 0), text(' here.')],
  })
  expect(textArea().value).toBe('The cat [is/was/are] here.')

  // the same payload as the one with the star after "is", and the spaces stay
  type('The cat [ is * / was / are ] here.')
  expect(emitted.at(-1)).toEqual(emitted.at(-2))
  expect(textArea().value).toBe('The cat [ is * / was / are ] here.')
})

test('[web-item-dropdown/R1-S5] The text area keeps what was typed and is rewritten only when the payload no longer matches', async () => {
  const typed = 'The cat [ is / was* / are ] here.'
  // a Save keeps the typed spaces and the caret
  const saved = vi.fn<Route>((init) =>
    json(itemOf(JSON.parse(String(init?.body)).payload.segments, 2)),
  )
  await openSaved(cat, { [`PATCH ${itemsPath}/d1`]: saved })
  type(typed)
  textArea().setSelectionRange(11, 11)
  type(`${typed}!`)
  textArea().setSelectionRange(11, 11)
  fireEvent.click(saveButton())
  await waitFor(() =>
    expect(note().textContent).toBe(en.items.editor.note.saved),
  )
  expect(textArea().value).toBe(`${typed}!`)
  expect(textArea().selectionStart).toBe(11)

  // "Discard changes" shows toMarkup of the saved payload
  type(`${typed}!!`)
  fireEvent.click(discardButton())
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )
  await waitFor(() =>
    expect(textArea().value).toBe('The cat [is/was*/are] here.!'),
  )
})

test('[web-item-dropdown/R1-S5] "Load saved version" shows toMarkup of the saved payload', async () => {
  let patches = 0
  await openSaved(cat, {
    [`PATCH ${itemsPath}/d1`]: () => {
      patches++
      return problem(409, 'VERSION_CONFLICT')
    },
    [`GET ${itemsPath}`]: () =>
      json([itemOf([text('Other '), gap(['x', 'y'], 1)], 4)]),
  })
  type('The cat [ is / was* / are ] here.')
  fireEvent.click(saveButton())
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.editor.conflict.load }),
  )
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )
  await waitFor(() => expect(textArea().value).toBe('Other [x/y*]'))
  expect(patches).toBe(1)
})

async function press() {
  saveButton().focus()
  fireEvent.click(saveButton())
  await waitFor(() =>
    expect(textArea().getAttribute('aria-invalid')).toBe('true'),
  )
}

const r2s1 = 'The cat [is/was] here and [a*] [b*/c*/d]'
const r2s1Messages = {
  en: [
    'Gap 1 “[is/was]” has no correct option. Put a star after the correct one, for example was*.',
    'Gap 2 “[a*]” has fewer than 2 options. Add another option after a slash.',
    'Gap 3 “[b*/c*/d]” has more than one correct option. Keep the star on one option only.',
  ],
  ru: [
    'В пропуске 1 «[is/was]» не отмечен правильный вариант. Поставьте * после правильного, например идёт*.',
    `В пропуске 2 «[a*]» меньше 2${NBSP}вариантов. Добавьте ещё один вариант через косую черту.`,
    'В пропуске 3 «[b*/c*/d]» отмечено несколько правильных вариантов. Оставьте * только у одного.',
  ],
}

test.each([
  { ui: 'en', draft: false },
  { ui: 'en', draft: true },
  { ui: 'ru', draft: false },
])(
  '[web-item-dropdown/R2-S1] Wrong star and option count stop the Save, with a message for each gap ($ui, draft $draft)',
  async ({ ui, draft }) => {
    await i18next.changeLanguage(ui)
    if (draft) await openDraft()
    else await openSaved(cat)
    type(r2s1)
    await press()
    expect(writes()).toEqual([])
    expect(checks.at(-1)).toEqual({
      'payload.segments': ['NO_CORRECT', 'TWO_CORRECT'],
      'payload.segments[3].options': ['TOO_SHORT'],
    })
    expect(document.activeElement).toBe(textArea())
    expect(messages()).toEqual(r2s1Messages[ui as 'en' | 'ru'])
    expect(list()!.querySelectorAll('li svg')).toHaveLength(3)
    expect(list()!.getAttribute('role')).toBeNull()
    const banner = within(pane()).getByRole('alert')
    expect(banner.textContent).toBe(bundle().errors.VALIDATION_FAILED)
    expect(textArea().value).toBe(r2s1)
    expect(saveButton().disabled).toBe(false)
    expect(saveButton().textContent).toBe(bundle().items.editor.save)
    expect(note().textContent).toBe(
      draft
        ? bundle().items.draft.notSaved
        : bundle().items.editor.note.unsaved,
    )
  },
)

test('[web-item-dropdown/R2-S1] Two gaps with the same parser code give that code once and one message each', async () => {
  await openSaved(cat)
  type('[a/b] [c/d]')
  await press()
  expect(checks.at(-1)).toEqual({ 'payload.segments': ['NO_CORRECT'] })
  expect(messages()).toEqual([
    'Gap 1 “[a/b]” has no correct option. Put a star after the correct one, for example was*.',
    'Gap 2 “[c/d]” has no correct option. Put a star after the correct one, for example was*.',
  ])
})

const r2s2 = [
  {
    markup: '[a*/b/c/d/e/f]',
    errors: { 'payload.segments[0].options': ['TOO_LONG'] },
    en: 'Gap 1 “[a*/b/c/d/e/f]” has more than 5 options. Remove the extra ones.',
    ru: `В пропуске 1 «[a*/b/c/d/e/f]» больше 5${NBSP}вариантов. Уберите лишние.`,
  },
  {
    markup: '[a*//b]',
    errors: { 'payload.segments[0].options[1]': ['REQUIRED'] },
    en: 'Gap 1 “[a*//b]” has an empty option. Write the option or remove the extra slash.',
    ru: 'В пропуске 1 «[a*//b]» есть пустой вариант. Напишите вариант или уберите лишнюю косую черту.',
  },
  {
    markup: '[ a* / a ]',
    errors: { 'payload.segments[0].options[1]': ['INVALID_FORMAT'] },
    en: 'Gap 1 “[a*/a]” lists an option twice. List each option once.',
    ru: 'В пропуске 1 «[a*/a]» вариант указан дважды. Укажите каждый вариант один раз.',
  },
  {
    // six options and a repeat: only the count is reported
    markup: '[a*/b/c/d/e/f/f]',
    errors: { 'payload.segments[0].options': ['TOO_LONG'] },
    en: 'Gap 1 “[a*/b/c/d/e/f/f]” has more than 5 options. Remove the extra ones.',
    ru: `В пропуске 1 «[a*/b/c/d/e/f/f]» больше 5${NBSP}вариантов. Уберите лишние.`,
  },
  {
    markup: '[<b>a*/$$a$$/$$a$$]',
    errors: { 'payload.segments[0].options[2]': ['INVALID_FORMAT'] },
    en: 'Gap 1 “[<b>a*/$$a$$/$$a$$]” lists an option twice. List each option once.',
    ru: 'В пропуске 1 «[<b>a*/$$a$$/$$a$$]» вариант указан дважды. Укажите каждый вариант один раз.',
  },
]

test.each(
  ['en', 'ru'].flatMap((ui) =>
    r2s2.map((entry) => ({ ui, ...entry, message: entry[ui as 'en' | 'ru'] })),
  ),
)(
  '[web-item-dropdown/R2-S2] The count, blank and repeat checks stop the Save ($ui, $markup)',
  async ({ ui, markup, errors, message }) => {
    await i18next.changeLanguage(ui)
    await openSaved(cat)
    type(markup)
    await press()
    expect(writes()).toEqual([])
    expect(checks.at(-1)).toEqual(errors)
    expect(messages()).toEqual([message])
    // the quote is plain text: no element is made from the characters
    expect(list()!.querySelector('b')).toBeNull()
    expect(list()!.querySelector('b, math, .katex')).toBeNull()
    expect(within(pane()).queryByRole('alert')).toBeNull()
  },
)

const syntax = [
  {
    ui: 'en',
    markup: 'The cat [is*/was here.',
    draft: false,
    code: 'UNCLOSED',
    message: 'Gap 1 “[is*/was here.” is not closed. Add ] after it.',
  },
  {
    ui: 'en',
    markup: 'A] b',
    draft: true,
    code: 'STRAY',
    message: 'A ] after “A” has no [ before it. Write \\] to use it as text.',
  },
  {
    ui: 'en',
    markup: '[a*/b [c]',
    draft: false,
    code: 'NESTED',
    message: 'Gap 1 “[a*/b [c]” has a second [. Write \\[ to use it as text.',
  },
  {
    ui: 'ru',
    markup: 'The cat [is*/was here.',
    draft: false,
    code: 'UNCLOSED',
    message: 'Пропуск 1 «[is*/was here.» не закрыт. Добавьте ] после него.',
  },
  {
    ui: 'ru',
    markup: 'A] b',
    draft: true,
    code: 'STRAY',
    message:
      'После «A» стоит ] без парной [. Напишите \\], чтобы использовать её как текст.',
  },
]

test.each(syntax)(
  '[web-item-dropdown/R2-S3] A markup syntax error stops the Save ($ui, $markup)',
  async ({ ui, markup, draft, code, message }) => {
    await i18next.changeLanguage(ui)
    if (draft) await openDraft()
    else await openSaved(cat)
    type(markup)
    await press()
    expect(writes()).toEqual([])
    expect(checks.at(-1)).toEqual({ 'payload.segments': [code] })
    expect(document.activeElement).toBe(textArea())
    expect(messages()).toEqual([message])
    expect(within(pane()).queryByRole('alert')).toBeNull()
    expect(textArea().value).toBe(markup)
  },
)

test('[web-item-dropdown/R2-S3] Several syntax errors are listed in the order of their offsets', async () => {
  await openSaved(cat)
  type('[a*/b] x] y [b')
  fireEvent.click(saveButton())
  await waitFor(() => expect(messages()).toHaveLength(2))
  expect(messages()).toEqual([
    'A ] after “[a*/b] x” has no [ before it. Write \\] to use it as text.',
    'Gap 2 “[b” is not closed. Add ] after it.',
  ])
})

// R2-S5: the gaps 1 to 5 are the segments 1, 3, 5, 7 and 9, the texts the even indexes up to 10.
const s5Markup = 'I [a*/b] go [c*/d] to [e*/f] and [g*/h] with [i*/j].'
const s5Segments = () => [
  text('I '),
  gap(['a', 'b']),
  text(' go '),
  gap(['c', 'd']),
  text(' to '),
  gap(['e', 'f']),
  text(' and '),
  gap(['g', 'h']),
  text(' with '),
  gap(['i', 'j']),
  text('.'),
]
const noCorrect = {
  en: 'Gap 1 “[a*/b]” has no correct option. Put a star after the correct one, for example was*.',
  ru: 'В пропуске 1 «[a*/b]» не отмечен правильный вариант. Поставьте * после правильного, например идёт*.',
}
const s5 = [
  {
    field: 'payload.segments[1].options',
    code: 'TOO_SHORT',
    en: 'Gap 1 “[a*/b]” has fewer than 2 options. Add another option after a slash.',
    ru: `В пропуске 1 «[a*/b]» меньше 2${NBSP}вариантов. Добавьте ещё один вариант через косую черту.`,
  },
  {
    field: 'payload.segments[3].options',
    code: 'TOO_LONG',
    en: 'Gap 2 “[c*/d]” has more than 5 options. Remove the extra ones.',
    ru: `В пропуске 2 «[c*/d]» больше 5${NBSP}вариантов. Уберите лишние.`,
  },
  {
    field: 'payload.segments[5].options[1]',
    code: 'REQUIRED',
    en: 'Gap 3 “[e*/f]” has an empty option. Write the option or remove the extra slash.',
    ru: 'В пропуске 3 «[e*/f]» есть пустой вариант. Напишите вариант или уберите лишнюю косую черту.',
  },
  {
    field: 'payload.segments[7].options[1]',
    code: 'INVALID_FORMAT',
    en: 'Gap 4 “[g*/h]” lists an option twice. List each option once.',
    ru: 'В пропуске 4 «[g*/h]» вариант указан дважды. Укажите каждый вариант один раз.',
  },
  {
    field: 'payload.segments[9].options[0]',
    code: 'TOO_LONG',
    en: 'An option in gap 5 “[i*/j]” is longer than 100 characters. Shorten it.',
    ru: `Вариант в пропуске 5 «[i*/j]» длиннее 100${NBSP}символов. Сократите его.`,
  },
  {
    field: 'payload.segments[1].correct',
    code: 'REQUIRED',
    ...noCorrect,
  },
  {
    field: 'payload.segments[1].correct',
    code: 'INVALID_FORMAT',
    ...noCorrect,
  },
  {
    field: 'payload.segments',
    code: 'REQUIRED',
    en: 'Add at least one gap, for example [is/was*/are].',
    ru: 'Добавьте хотя бы один пропуск, например [идут/идёт*/иду].',
  },
  {
    field: 'payload.segments',
    code: 'TOO_LONG',
    en: 'Use at most 25 gaps.',
    ru: `Допускается не больше 25${NBSP}пропусков.`,
  },
  {
    field: 'payload.segments[0].text',
    code: 'TOO_LONG',
    en: 'The text before gap 1 is longer than 500 characters. Add a gap or shorten it.',
    ru: `Текст перед пропуском 1 длиннее 500${NBSP}символов. Добавьте пропуск или сократите текст.`,
  },
  {
    field: 'payload.segments[10].text',
    code: 'TOO_LONG',
    en: 'The text after the last gap is longer than 500 characters. Add a gap or shorten it.',
    ru: `Текст после последнего пропуска длиннее 500${NBSP}символов. Добавьте пропуск или сократите текст.`,
  },
]

test.each(
  ['en', 'ru'].flatMap((ui) =>
    s5.map((entry) => ({ ui, ...entry, message: entry[ui as 'en' | 'ru'] })),
  ),
)(
  '[web-item-dropdown/R2-S5] A backend 400 is mapped to a gap number and a message ($ui, $field $code)',
  async ({ ui, field, code, message }) => {
    await i18next.changeLanguage(ui)
    await openSaved(cat, {
      [`PATCH ${itemsPath}/d1`]: () => invalid([{ field, code }]),
    })
    type(s5Markup)
    saveButton().focus()
    fireEvent.click(saveButton())
    await waitFor(() => expect(messages()).toHaveLength(1))
    expect(messages()).toEqual([message])
    expect(textArea().getAttribute('aria-invalid')).toBe('true')
    await waitFor(() => expect(document.activeElement).toBe(textArea()))
    expect(textArea().value).toBe(s5Markup)
    expect(
      (bodies[0] as { payload: { segments: unknown[] } }).payload.segments,
    ).toEqual(s5Segments())
  },
)

test('[web-item-dropdown/R2-S5] A star message under .correct quotes the typed slice, not the normalized gap', async () => {
  // a text that passes the client check, whose typed gap differs from its normalized form
  await openSaved(cat, {
    [`PATCH ${itemsPath}/d1`]: () =>
      invalid([{ field: 'payload.segments[1].correct', code: 'REQUIRED' }]),
  })
  type('I [ a* / b ].')
  saveButton().focus()
  fireEvent.click(saveButton())
  await waitFor(() => expect(messages()).toHaveLength(1))
  expect(writes()).toEqual([`PATCH ${itemsPath}/d1`])
  expect(messages()[0]).toContain('“[ a* / b ]”')
  expect(messages()[0]).not.toContain('[a*/b]')
})

test('[web-item-dropdown/R2-S5] The message names the gap and the slice of the text that was sent, not of the text typed while the request was in flight', async () => {
  const held = { release: () => {} }
  const gate = new Promise<void>((resolve) => (held.release = resolve))
  await openSaved(cat, {
    [`PATCH ${itemsPath}/d1`]: async () => {
      await gate
      return invalid([
        { field: 'payload.segments[1].options', code: 'TOO_SHORT' },
      ])
    },
  })
  type('I [a*/b].')
  saveButton().focus()
  fireEvent.click(saveButton())
  await waitFor(() => expect(writes()).toEqual([`PATCH ${itemsPath}/d1`]))
  // a gap is added in front while the request is out
  type('[x*/y] I [a*/b].')
  held.release()
  await waitFor(() => expect(messages()).toHaveLength(1))
  expect(messages()[0]).toBe(
    'Gap 1 “[a*/b]” has fewer than 2 options. Add another option after a slash.',
  )
})

test.each([
  {
    ui: 'en',
    message: 'The text is longer than 500 characters. Add a gap or shorten it.',
  },
  {
    ui: 'ru',
    message: `Текст длиннее 500${NBSP}символов. Добавьте пропуск или сократите текст.`,
  },
])(
  '[web-item-dropdown/R2-S5] A 400 for a long text with no gap names no gap ($ui)',
  async ({ ui, message }) => {
    await i18next.changeLanguage(ui)
    await openSaved(cat, {
      [`PATCH ${itemsPath}/d1`]: () =>
        invalid([{ field: 'payload.segments[0].text', code: 'TOO_LONG' }]),
    })
    type('a'.repeat(501))
    saveButton().focus()
    fireEvent.click(saveButton())
    await waitFor(() => expect(messages()).toEqual([message]))
    expect(textArea().getAttribute('aria-invalid')).toBe('true')
  },
)

function renderEditor(
  props: Partial<EditorProps<DropdownPayload>> & { text: string },
) {
  const parsed = parseGapMarkup(props.text, 'dropdown')
  const wrapper: ReactNode = (
    <DropdownEditor
      payload={{ segments: parsed.segments }}
      onChange={() => {}}
      errors={{}}
      lang="en"
      onBusy={() => {}}
      registerCheck={props.registerCheck ?? (() => {})}
      {...props}
    />
  )
  return render(wrapper)
}

test('[web-item-dropdown/R2-S7] The check and a 400 read the same: the mapper reads only the errors and the snapshot', async () => {
  const expected =
    'Gap 1 “[a*]” has fewer than 2 options. Add another option after a slash.'

  // the check's own errors
  await openSaved([text('Old '), gap(['a', 'b'])])
  type('The cat [a*] here')
  await press()
  expect(checks.at(-1)).toEqual({
    'payload.segments[1].options': ['TOO_SHORT'],
  })
  expect(messages()).toEqual([expected])
  cleanup()

  // the same errors given through the prop, as a stubbed 400 delivers them
  renderEditor({
    text: 'The cat [a*] here',
    errors: { 'payload.segments[1].options': ['TOO_SHORT'] },
  })
  expect(
    Array.from(document.querySelectorAll('ul li')).map((li) => li.textContent),
  ).toEqual([expected])
  cleanup()

  // a code with no message of its own falls back to fieldErrors.<code>
  renderEditor({
    text: 'The cat [a*] here',
    errors: { 'payload.segments[1].options': ['INVALID_TYPE'] },
  })
  expect(
    Array.from(document.querySelectorAll('ul li')).map((li) => li.textContent),
  ).toEqual([en.fieldErrors.INVALID_TYPE])
})

test('[web-item-dropdown/R2-S8] Two payload keys add the footer banner, one does not, and the list lives until the next Save', async () => {
  // one key: one message, no banner
  await openSaved(cat)
  type('[a*/a]')
  await press()
  expect(checks.at(-1)).toEqual({
    'payload.segments[0].options[1]': ['INVALID_FORMAT'],
  })
  expect(messages()).toHaveLength(1)
  expect(within(pane()).queryByRole('alert')).toBeNull()
  expect(document.activeElement).toBe(textArea())

  // typing keeps the messages and the marks, the list is no live region
  const before = messages()
  const described = textArea().getAttribute('aria-describedby')
  type('[a*/a] more')
  expect(messages()).toEqual(before)
  expect(textArea().getAttribute('aria-invalid')).toBe('true')
  expect(textArea().getAttribute('aria-describedby')).toBe(described)
  expect(list()!.getAttribute('role')).toBeNull()
  expect(list()!.getAttribute('aria-live')).toBeNull()

  // the next Save clears them before the check runs; a valid text sends the request
  type('[a*/b]')
  fireEvent.click(saveButton())
  await waitFor(() => expect(writes()).toEqual([`PATCH ${itemsPath}/d1`]))
  expect(list()).toBeNull()
  expect(textArea().getAttribute('aria-invalid')).toBeNull()
  cleanup()

  // two keys: two messages and the banner, focus stays on the text area
  fetchMock.mockReset()
  await openSaved(cat)
  type('[a*/a] [b*]')
  await press()
  expect(checks.at(-1)).toEqual({
    'payload.segments[0].options[1]': ['INVALID_FORMAT'],
    'payload.segments[2].options': ['TOO_SHORT'],
  })
  expect(messages()).toHaveLength(2)
  const banner = within(pane()).getByRole('alert')
  expect(banner.textContent).toBe(en.errors.VALIDATION_FAILED)
  expect(document.activeElement).toBe(textArea())
  expect(list()!.getAttribute('role')).toBeNull()
})

test('[web-item-dropdown/R2-S9] An error the Editor cannot place falls back to the banner', async () => {
  const run = async (field: string, code: string) => {
    cleanup()
    fetchMock.mockReset()
    await openSaved(cat, {
      [`PATCH ${itemsPath}/d1`]: () => invalid([{ field, code }]),
    })
    type('The cat [is*/was] here')
    saveButton().focus()
    fireEvent.click(saveButton())
    await waitFor(() => expect(writes()).toHaveLength(1))
    await act(() => Promise.resolve())
  }
  for (const [field, code] of [
    ['payload.segments[1].type', 'INVALID_FORMAT'],
    ['payload.segments[0].text', 'UNKNOWN_FIELD'],
    ['payload.segments[9].options[0]', 'REQUIRED'],
  ]) {
    await run(field, code)
    const banner = await within(pane()).findByRole('alert')
    expect(banner.textContent).toBe(en.errors.VALIDATION_FAILED)
    expect(textArea().getAttribute('aria-invalid')).toBeNull()
    expect(list()).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(saveButton()))
  }
})

const edge = [
  {
    name: 'an edge space',
    segments: [text('Say '), gap(['go', ' go'], 0), text(' now.')],
    message: 'Gap 1 “[go*/go]” lists an option twice. List each option once.',
    errors: { 'payload.segments[1].options[1]': ['INVALID_FORMAT'] },
  },
  {
    name: 'a no-break space',
    segments: [text('Say '), gap([' ', 'go'], 1), text(' now.')],
    message:
      'Gap 1 “[/go*]” has an empty option. Write the option or remove the extra slash.',
    errors: { 'payload.segments[1].options[0]': ['REQUIRED'] },
  },
]

test.each(edge)(
  '[web-item-dropdown/R2-S11] An item stored with $name saves unchanged until its text is edited',
  async ({ segments, message, errors }) => {
    // a Title-only Save sends the stored payload and the check finds nothing
    const patched = vi.fn<Route>(() => json(itemOf(segments, 2)))
    await openSaved(segments, { [`PATCH ${itemsPath}/d1`]: patched })
    fireEvent.change(
      within(pane()).getByRole('textbox', {
        name: en.items.editor.titleLabel,
      }),
      { target: { value: 'New title' } },
    )
    fireEvent.click(saveButton())
    await waitFor(() => expect(patched).toHaveBeenCalledTimes(1))
    expect(checks.at(-1)).toBeNull()
    expect(bodies[0]).toMatchObject({ payload: { segments } })
    await waitFor(() =>
      expect(note().textContent).toBe(en.items.editor.note.saved),
    )
    cleanup()
    fetchMock.mockReset()

    // the first edit trims the options, so the check applies and nothing is sent
    const again = vi.fn<Route>(() => json(itemOf(segments, 2)))
    await openSaved(segments, { [`PATCH ${itemsPath}/d1`]: again })
    const markup = textArea().value
    type(`${markup}x`)
    type(markup)
    await press()
    expect(checks.at(-1)).toEqual(errors)
    expect(messages()).toEqual([message])
    expect(again).not.toHaveBeenCalled()
    expect(writes()).toEqual([])
  },
)

test.each(
  (['en', 'ru'] as const).flatMap((ui) =>
    ['] b', 'a\n] b'].map((markup) => ({ ui, markup })),
  ),
)(
  '[web-item-dropdown/R2-S12] A `]` at the start of a line gets the message with no quote ($ui, $markup)',
  async ({ ui, markup }) => {
    await i18next.changeLanguage(ui)
    await openSaved(cat)
    type(markup)
    await press()
    expect(writes()).toEqual([])
    expect(textArea().getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(textArea())
    expect(messages()).toEqual([
      {
        en: 'A ] at the start of a line has no [ before it. Write \\] to use it as text.',
        ru: 'В начале строки стоит ] без парной [. Напишите \\], чтобы использовать её как текст.',
      }[ui],
    ])
  },
)
