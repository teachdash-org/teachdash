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

// The gap-fill Editor over the application's registry (web-content-items R9-S4 to R9-S6, R9-S9,
// R10, R30 and R31-S1): the lesson page with the backend answered by `fetch` stubs.

const fetchMock = vi.fn()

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
const invalid = (errors: { field: string; code: string }[]) =>
  new Response(
    JSON.stringify({ status: 400, code: 'VALIDATION_FAILED', errors }),
    { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
  )

const itemsPath = 'teacher/courses/c1/lessons/l1/parts/p1/items'
type Seg = Record<string, unknown>
const text = (value: string): Seg => ({ type: 'text', text: value })
const gap = (...answers: string[]): Seg => ({ type: 'gap', answers })

function itemOf(segments: unknown[], version = 1) {
  return {
    id: 'g1',
    type: 'gap-fill',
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
    <MemoryRouter initialEntries={[`/teacher/courses/c1/lessons/l1${query}`]}>
      <App />
    </MemoryRouter>,
  )
}

const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const bundle = () => (i18next.language === 'ru' ? ru : en)
const textArea = () =>
  within(pane()).getByRole('textbox', {
    name: bundle().items.gapFill.label,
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

async function openSaved(
  segments: unknown[],
  routes: Record<string, Route> = {},
  targetLanguage: string | null = null,
) {
  backend([itemOf(segments)], routes, targetLanguage)
  open('?item=g1')
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('textbox', { name: bundle().items.gapFill.label })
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
      name: new RegExp(
        `${en.items.types.gapFill.description}|${ru.items.types.gapFill.description}`,
      ),
    }),
  )
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('textbox', { name: bundle().items.gapFill.label })
}

const kitty = [text('I have a '), gap('kitty', 'cat'), text('.')]

test.each([
  { ui: 'en', target: null, segments: kitty, markup: 'I have a [kitty/cat].' },
  {
    ui: 'ru',
    target: 'ru',
    segments: [text('У меня есть '), gap('котёнок', 'кот'), text('.')],
    markup: 'У меня есть [котёнок/кот].',
  },
])(
  '[web-content-items/R9-S4] The editor is a labelled text area of markup with a hint, UI language $ui',
  async ({ ui, target, segments, markup }) => {
    await i18next.changeLanguage(ui)
    await openSaved(segments, {}, target)
    const area = textArea()
    expect(area.tagName).toBe('TEXTAREA')
    expect(area.rows).toBe(12)
    expect(area.hasAttribute('maxlength')).toBe(false)
    expect(area.value).toBe(markup)
    expect(area.lang).toBe(target ?? 'en')
    const hint = document.getElementById(
      area.getAttribute('aria-describedby')!.split(' ')[0],
    )!
    expect(hint.textContent).toBe(bundle().items.gapFill.hint)
    expect(area.getAttribute('aria-invalid')).toBeNull()
    expect(hint.previousElementSibling).toBe(area)
  },
)

test('[web-content-items/R9-S5] Typing emits the parsed segments, mounting emits nothing', async () => {
  await openSaved(kitty)
  expect(note().textContent).toBe(en.items.editor.note.saved)
  expect(discardButton().disabled).toBe(true)
  type('I have a [kitty/cat]. Go')
  expect(note().textContent).toBe(en.items.editor.note.unsaved)
  type('I have a [kitty/cat].')
  expect(note().textContent).toBe(en.items.editor.note.saved)
  expect(discardButton().disabled).toBe(true)
  // a change of the space around a slash changes no payload
  type('I have a [kitty / cat].')
  expect(note().textContent).toBe(en.items.editor.note.saved)
  expect(textArea().value).toBe('I have a [kitty / cat].')
})

test('[web-content-items/R9-S6] The text area keeps what was typed and is rewritten only when the payload no longer matches', async () => {
  // a Save keeps the typed spaces and the caret
  const saved = vi.fn<Route>((init) =>
    json(itemOf(JSON.parse(String(init?.body)).payload.segments, 2)),
  )
  await openSaved(kitty, { [`PATCH ${itemsPath}/g1`]: saved })
  type('I have a [kitty / cat].')
  textArea().setSelectionRange(5, 5)
  type('I have a [kitty / cat].!')
  textArea().setSelectionRange(7, 7)
  fireEvent.click(saveButton())
  await waitFor(() =>
    expect(note().textContent).toBe(en.items.editor.note.saved),
  )
  expect(textArea().value).toBe('I have a [kitty / cat].!')
  expect(textArea().selectionStart).toBe(7)

  // "Discard changes" shows toMarkup of the saved payload
  type('I have a [kitty / cat].!!')
  fireEvent.click(discardButton())
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )
  await waitFor(() => expect(textArea().value).toBe('I have a [kitty/cat].!'))
})

test('[web-content-items/R9-S6] "Load saved version" shows toMarkup of the saved payload', async () => {
  let patches = 0
  await openSaved(kitty, {
    [`PATCH ${itemsPath}/g1`]: () => {
      patches++
      return problem(409, 'VERSION_CONFLICT')
    },
    [`GET ${itemsPath}`]: () => json([itemOf([text('Other '), gap('x')], 4)]),
  })
  type('I have a [kitty / cat].!')
  fireEvent.click(saveButton())
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.editor.conflict.load }),
  )
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )
  await waitFor(() => expect(textArea().value).toBe('Other [x]'))
  expect(patches).toBe(1)
})

test('[web-content-items/R9-S9] An answer stored with edge spaces opens untouched and is trimmed by the first edit', async () => {
  const stored = [text('I '), gap(' go ', 'GO')]
  const patched = vi.fn<Route>(() => json(itemOf(stored, 2)))
  await openSaved(stored, { [`PATCH ${itemsPath}/g1`]: patched })
  expect(textArea().value).toBe('I [ go /GO]')
  expect(note().textContent).toBe(en.items.editor.note.saved)
  expect(discardButton().disabled).toBe(true)

  // an edit and its deletion leave trimmed answers: the payload differs from the stored one
  type('I [ go /GO]x')
  type('I [ go /GO]')
  expect(note().textContent).toBe(en.items.editor.note.unsaved)
  fireEvent.click(discardButton())
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )
  await waitFor(() =>
    expect(note().textContent).toBe(en.items.editor.note.saved),
  )
  expect(textArea().value).toBe('I [ go /GO]')

  // Save with no edit sends the payload as stored
  fireEvent.click(saveButton())
  await waitFor(() => expect(patched).toHaveBeenCalled())
  expect(bodies.at(-1)).toMatchObject({ payload: { segments: stored } })
})

test('[web-content-items/R9-S9] A payload with a null and an unknown segment shows its text area without throwing', async () => {
  await openSaved([null, gap('a'), { type: 'other' }])
  expect(textArea().value).toBe('[a]')
})

const syntax = [
  {
    ui: 'en',
    markup: 'I have a [kitty/cat. Go now.',
    draft: false,
    message: 'Gap 1 “[kitty/cat. Go now.” is not closed. Add ] after it.',
  },
  {
    ui: 'en',
    markup: 'A] b',
    draft: true,
    message: 'A ] after “A” has no [ before it. Write \\] to use it as text.',
  },
  {
    ui: 'en',
    markup: '[a [b]',
    draft: false,
    message: 'Gap 1 “[a [b]” has a second [. Write \\[ to use it as text.',
  },
  {
    ui: 'ru',
    markup: 'I have a [kitty/cat. Go now.',
    draft: false,
    message:
      'Пропуск 1 «[kitty/cat. Go now.» не закрыт. Добавьте ] после него.',
  },
  {
    ui: 'ru',
    markup: 'A] b',
    draft: true,
    message:
      'После «A» стоит ] без парной [. Напишите \\], чтобы использовать её как текст.',
  },
  {
    ui: 'ru',
    markup: '[a [b]',
    draft: false,
    message:
      'В пропуске 1 «[a [b]» есть вторая [. Напишите \\[, чтобы использовать её как текст.',
  },
]

test.each(syntax)(
  '[web-content-items/R10-S1] A syntax error stops the Save and shows its message at the text area ($ui, $markup)',
  async ({ ui, markup, draft, message }) => {
    await i18next.changeLanguage(ui)
    if (draft) await openDraft()
    else await openSaved(kitty)
    type(markup)
    saveButton().focus()
    fireEvent.click(saveButton())
    await waitFor(() =>
      expect(textArea().getAttribute('aria-invalid')).toBe('true'),
    )
    expect(writes()).toEqual([])
    expect(document.activeElement).toBe(textArea())
    expect(messages()).toEqual([message])
    expect(list()!.querySelector('li svg')).not.toBeNull()
    expect(list()!.getAttribute('role')).toBeNull()
    expect(within(pane()).queryByRole('alert')).toBeNull()
    expect(textArea().value).toBe(markup)
    expect(saveButton().disabled).toBe(false)
    expect(saveButton().textContent).toBe(bundle().items.editor.save)
    expect(note().textContent).toBe(
      draft
        ? bundle().items.draft.notSaved
        : bundle().items.editor.note.unsaved,
    )
  },
)

test('[web-content-items/R10-S2] Several syntax errors are listed in text order', async () => {
  await openSaved(kitty)
  type('[a] x] y [b')
  fireEvent.click(saveButton())
  await waitFor(() => expect(messages()).toHaveLength(2))
  expect(messages()).toEqual([
    'A ] after “[a] x” has no [ before it. Write \\] to use it as text.',
    'Gap 2 “[b” is not closed. Add ] after it.',
  ])
  expect(list()!.tagName).toBe('UL')
  const described = textArea().getAttribute('aria-describedby')!.split(' ')
  expect(described).toContain(list()!.id)
  expect(described).toHaveLength(2)
})

test('[web-content-items/R10-S9] After Save the first message is scrolled into view with "nearest", so the sticky footer does not cover it', async () => {
  await openSaved(kitty)
  type('[a] x] y [b')
  fireEvent.click(saveButton())
  await waitFor(() => expect(messages()).toHaveLength(2))
  const scroll = vi.mocked(Element.prototype.scrollIntoView)
  const first = list()!.firstElementChild!
  await waitFor(() => expect(scroll.mock.contexts).toContain(first))
  expect(scroll.mock.calls[scroll.mock.contexts.indexOf(first)]).toEqual([
    { block: 'nearest' },
  ])
})

// R10-S4: the text of an item whose gaps are 1 to 5 and whose segments 1, 3, 5, 7, 9 are gaps.
const long = 'a'.repeat(101)
const s4Markup = `I [go/] to [school/school] with [a/b/c/d/e/f], then [${long}] and [x].`

function s4Segments() {
  return [
    text('I '),
    gap('go', ''),
    text(' to '),
    gap('school', 'school'),
    text(' with '),
    gap('a', 'b', 'c', 'd', 'e', 'f'),
    text(', then '),
    gap(long),
    text(' and '),
    gap('x'),
    text('.'),
  ]
}

const s4 = [
  {
    field: 'payload.segments[1].answers[1]',
    code: 'REQUIRED',
    en: 'Gap 1 “[go/]” has an empty answer. Write the answer or remove the extra slash.',
    ru: 'В пропуске 1 «[go/]» есть пустой ответ. Напишите ответ или уберите лишнюю косую черту.',
  },
  {
    field: 'payload.segments[3].answers[1]',
    code: 'INVALID_FORMAT',
    en: 'Gap 2 “[school/school]” lists an answer twice. List each answer once.',
    ru: 'В пропуске 2 «[school/school]» ответ указан дважды. Укажите каждый ответ один раз.',
  },
  {
    field: 'payload.segments[5].answers',
    code: 'TOO_LONG',
    en: 'Gap 3 “[a/b/c/d/e/f]” has more than 5 answers.',
    ru: 'В пропуске 3 «[a/b/c/d/e/f]» больше 5\u00a0ответов.',
  },
  {
    field: 'payload.segments[7].answers[0]',
    code: 'TOO_LONG',
    en: `An answer in gap 4 “[${long}]” is longer than 100 characters.`,
    ru: `Ответ в пропуске 4 «[${long}]» длиннее 100\u00a0символов.`,
  },
  {
    field: 'payload.segments',
    code: 'REQUIRED',
    en: 'Add at least one gap, for example [kitty/cat].',
    ru: 'Добавьте хотя бы один пропуск, например [котёнок/кот].',
  },
  {
    field: 'payload.segments',
    code: 'TOO_LONG',
    en: 'Use at most 25 gaps.',
    ru: 'Допускается не больше 25\u00a0пропусков.',
  },
  {
    field: 'payload.segments[0].text',
    code: 'TOO_LONG',
    en: 'The text before gap 1 is longer than 500 characters. Add a gap or shorten it.',
    ru: 'Текст перед пропуском 1 длиннее 500\u00a0символов. Добавьте пропуск или сократите текст.',
  },
  {
    field: 'payload.segments[10].text',
    code: 'TOO_LONG',
    en: 'The text after the last gap is longer than 500 characters. Add a gap or shorten it.',
    ru: 'Текст после последнего пропуска длиннее 500\u00a0символов. Добавьте пропуск или сократите текст.',
  },
]

test.each(
  ['en', 'ru'].flatMap((ui) =>
    s4.map((row) => ({ ui, ...row, message: row[ui as 'en' | 'ru'] })),
  ),
)(
  '[web-content-items/R10-S4] A backend 400 is mapped to a gap number and a message ($ui, $field $code)',
  async ({ ui, field, code, message }) => {
    await i18next.changeLanguage(ui)
    await openSaved(kitty, {
      [`PATCH ${itemsPath}/g1`]: () => invalid([{ field, code }]),
    })
    type(s4Markup)
    expect(JSON.stringify(s4Segments())).toContain('school')
    saveButton().focus()
    fireEvent.click(saveButton())
    await waitFor(() => expect(messages()).toHaveLength(1))
    expect(messages()).toEqual([message])
    expect(textArea().getAttribute('aria-invalid')).toBe('true')
    await waitFor(() => expect(document.activeElement).toBe(textArea()))
    expect(textArea().value).toBe(s4Markup)
    expect(
      (bodies[0] as { payload: { segments: unknown[] } }).payload.segments,
    ).toEqual(s4Segments())
  },
)

test.each([
  {
    ui: 'en',
    message: 'The text is longer than 500 characters. Add a gap or shorten it.',
  },
  {
    ui: 'ru',
    message:
      'Текст длиннее 500\u00a0символов. Добавьте пропуск или сократите текст.',
  },
])(
  '[web-content-items/R10-S4] A 400 for a long text with no gap names no gap ($ui)',
  async ({ ui, message }) => {
    await i18next.changeLanguage(ui)
    await openSaved(kitty, {
      [`PATCH ${itemsPath}/g1`]: () =>
        invalid([{ field: 'payload.segments[0].text', code: 'TOO_LONG' }]),
    })
    type('a'.repeat(501))
    saveButton().focus()
    fireEvent.click(saveButton())
    await waitFor(() => expect(messages()).toEqual([message]))
    expect(textArea().getAttribute('aria-invalid')).toBe('true')
    await waitFor(() => expect(document.activeElement).toBe(textArea()))
    expect(textArea().value).toBe('a'.repeat(501))
  },
)

test('[web-content-items/R10-S5] An error the Editor cannot place falls back to a generic message or the banner', async () => {
  const run = async (field: string, code: string) => {
    cleanup()
    await openSaved(kitty, {
      [`PATCH ${itemsPath}/g1`]: () => invalid([{ field, code }]),
    })
    type('I [go].')
    saveButton().focus()
    fireEvent.click(saveButton())
    await waitFor(() => expect(writes()).toHaveLength(1))
    await act(() => Promise.resolve())
  }
  await run('payload.segments[1].answers[0]', 'INVALID_TYPE')
  await waitFor(() => expect(messages()).toHaveLength(1))
  expect(messages()).toEqual([en.fieldErrors.INVALID_TYPE])
  expect(textArea().getAttribute('aria-invalid')).toBe('true')
  await waitFor(() => expect(document.activeElement).toBe(textArea()))
  for (const [field, code] of [
    ['payload.segments[0].type', 'INVALID_FORMAT'],
    ['payload.segments[0].text', 'UNKNOWN_FIELD'],
    ['payload.segments[9].answers[0]', 'REQUIRED'],
  ]) {
    fetchMock.mockReset()
    await run(field, code)
    const banner = await within(pane()).findByRole('alert')
    expect(banner.textContent).toBe(en.errors.VALIDATION_FAILED)
    expect(textArea().getAttribute('aria-invalid')).toBeNull()
    expect(list()).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(saveButton()))
  }
})

test('[web-content-items/R10-S6] Two or more payload keys add the footer banner, one does not', async () => {
  await openSaved(kitty, {
    [`PATCH ${itemsPath}/g1`]: () =>
      invalid([
        { field: 'payload.segments[0].answers[1]', code: 'INVALID_FORMAT' },
        { field: 'payload.segments[2].answers[1]', code: 'REQUIRED' },
        { field: 'payload.segments[4].answers', code: 'TOO_LONG' },
      ]),
  })
  type('[a/a] [b//c] [d/e/f/g/h/i]')
  saveButton().focus()
  fireEvent.click(saveButton())
  const banner = await within(pane()).findByRole('alert')
  expect(banner.textContent).toBe(en.errors.VALIDATION_FAILED)
  expect(messages()).toEqual([
    'Gap 1 “[a/a]” lists an answer twice. List each answer once.',
    'Gap 2 “[b//c]” has an empty answer. Write the answer or remove the extra slash.',
    'Gap 3 “[d/e/f/g/h/i]” has more than 5 answers.',
  ])
  await waitFor(() => expect(document.activeElement).toBe(textArea()))

  cleanup()
  fetchMock.mockReset()
  await openSaved(kitty, {
    [`PATCH ${itemsPath}/g1`]: () =>
      invalid([
        { field: 'payload.segments[0].answers[1]', code: 'INVALID_FORMAT' },
      ]),
  })
  type('[a/a]')
  fireEvent.click(saveButton())
  await waitFor(() => expect(messages()).toHaveLength(1))
  expect(within(pane()).queryByRole('alert')).toBeNull()
})

test('[web-content-items/R10-S4] A message quotes the gap as the normalized markup, not as typed', async () => {
  await openSaved(kitty, {
    [`PATCH ${itemsPath}/g1`]: () =>
      invalid([
        { field: 'payload.segments[1].answers[1]', code: 'INVALID_FORMAT' },
      ]),
  })
  type('I have a [kitty / cat].')
  saveButton().focus()
  fireEvent.click(saveButton())
  await waitFor(() => expect(messages()).toHaveLength(1))
  expect(messages()[0]).toContain('“[kitty/cat]”')
  expect(messages()[0]).not.toContain('[kitty / cat]')
})

test('[web-content-items/R10-S7] The text area is marked only while a message is shown, and the messages live until the next Save', async () => {
  const held = { release: () => {} }
  const gate = new Promise<void>((resolve) => (held.release = resolve))
  let patches = 0
  await openSaved(kitty, {
    [`PATCH ${itemsPath}/g1`]: async () => {
      patches++
      await gate
      return json(itemOf([text('ok '), gap('a')], 2))
    },
  })
  expect(textArea().getAttribute('aria-invalid')).toBeNull()
  type('I have a [kitty/cat. Go now.')
  fireEvent.click(saveButton())
  await waitFor(() => expect(messages()).toHaveLength(1))
  const before = messages()
  const described = textArea().getAttribute('aria-describedby')
  type('I have a [kitty/cat. Go now. More')
  expect(messages()).toEqual(before)
  expect(textArea().getAttribute('aria-invalid')).toBe('true')
  expect(textArea().getAttribute('aria-describedby')).toBe(described)
  expect(list()!.getAttribute('role')).toBeNull()
  expect(list()!.getAttribute('aria-live')).toBeNull()

  // the next Save clears them before the check runs
  type('ok [a]')
  fireEvent.click(saveButton())
  await waitFor(() => expect(patches).toBe(1))
  expect(list()).toBeNull()
  expect(textArea().getAttribute('aria-invalid')).toBeNull()
  held.release()
})

test('[web-content-items/R10-S8] The client checks nothing but the syntax', async () => {
  const held = { release: () => {} }
  const gate = new Promise<void>((resolve) => (held.release = resolve))
  await openSaved(kitty, {
    [`PATCH ${itemsPath}/g1`]: async () => {
      await gate
      return json(itemOf(kitty, 2))
    },
  })
  const markup = `[] [a//b] [a/a] [1/2/3/4/5/6] [${long}] ${'b'.repeat(501)}${' [x]'.repeat(22)}`
  type(markup)
  fireEvent.click(saveButton())
  await waitFor(() => expect(writes()).toEqual([`PATCH ${itemsPath}/g1`]))
  const sent = (bodies[0] as { payload: { segments: Seg[] } }).payload.segments
  expect(sent.filter((segment) => segment.type === 'gap')).toHaveLength(27)
  expect(sent[0]).toEqual(gap(''))
  expect(sent[2]).toEqual(gap('a', '', 'b'))
  expect(sent[4]).toEqual(gap('a', 'a'))
  expect(sent[6]).toEqual(gap('1', '2', '3', '4', '5', '6'))
  expect(sent[8]).toEqual(gap(long))
  expect(list()).toBeNull()
  expect(within(pane()).queryByRole('alert')).toBeNull()
  held.release()
})

test('[web-content-items/R10-S10] The message list is built once when the errors arrive and is not recomputed', async () => {
  await openSaved(kitty, {
    [`PATCH ${itemsPath}/g1`]: () =>
      invalid([
        { field: 'payload.segments[1].answers[1]', code: 'REQUIRED' },
        { field: 'payload.segments[3].answers[1]', code: 'INVALID_FORMAT' },
      ]),
  })
  type('I [go/] to [a/a].')
  fireEvent.click(saveButton())
  const arrived = [
    'Gap 1 “[go/]” has an empty answer. Write the answer or remove the extra slash.',
    'Gap 2 “[a/a]” lists an answer twice. List each answer once.',
  ]
  await waitFor(() => expect(messages()).toEqual(arrived))
  type('[x] I [go/] to [a/a].')
  expect(messages()).toEqual(arrived)
  type('[x] I to [a/a].')
  expect(messages()).toEqual(arrived)
  expect(textArea().getAttribute('aria-invalid')).toBe('true')
})

test('[web-content-items/R10-S10] A list built from a Save held while the teacher edits quotes the text of the Save press', async () => {
  const held = { release: () => {} }
  const gate = new Promise<void>((resolve) => (held.release = resolve))
  await openSaved(kitty, {
    [`PATCH ${itemsPath}/g1`]: async () => {
      await gate
      return invalid([
        { field: 'payload.segments[3].answers[1]', code: 'INVALID_FORMAT' },
      ])
    },
  })
  type('I [go/] to [a/a].')
  fireEvent.click(saveButton())
  await waitFor(() => expect(writes()).toHaveLength(1))
  type('more text')
  held.release()
  await waitFor(() => expect(messages()).toHaveLength(1))
  expect(messages()).toEqual([
    'Gap 2 “[a/a]” lists an answer twice. List each answer once.',
  ])
  expect(textArea().getAttribute('aria-invalid')).toBe('true')
  await waitFor(() => expect(document.activeElement).toBe(textArea()))
  expect(within(pane()).queryByRole('alert')).toBeNull()
})

test('[web-content-items/R10-S10] A path whose segment index the sent payload does not have gives no message and the banner', async () => {
  const held = { release: () => {} }
  const gate = new Promise<void>((resolve) => (held.release = resolve))
  await openSaved(kitty, {
    [`PATCH ${itemsPath}/g1`]: async () => {
      await gate
      return invalid([
        { field: 'payload.segments[3].answers[1]', code: 'INVALID_FORMAT' },
      ])
    },
  })
  type('I [a].')
  fireEvent.click(saveButton())
  await waitFor(() => expect(writes()).toHaveLength(1))
  held.release()
  const banner = await within(pane()).findByRole('alert')
  expect(banner.textContent).toBe(en.errors.VALIDATION_FAILED)
  expect(list()).toBeNull()
})

const atLineStart = {
  en: 'A ] at the start of a line has no [ before it. Write \\] to use it as text.',
  ru: 'В начале строки стоит ] без парной [. Напишите \\], чтобы использовать её как текст.',
}
const afterA = {
  en: 'A ] after “a” has no [ before it. Write \\] to use it as text.',
  ru: 'После «a» стоит ] без парной [. Напишите \\], чтобы использовать её как текст.',
}

test.each(
  (['en', 'ru'] as const).flatMap((ui) =>
    [
      { markup: '] b', message: atLineStart[ui] },
      { markup: 'a\n] b', message: atLineStart[ui] },
      { markup: 'a\n  ] b', message: atLineStart[ui] },
      { markup: 'a] b', message: afterA[ui] },
    ].map((run) => ({ ui, ...run })),
  ),
)(
  '[web-content-items/R10-S11] A `]` at the start of a line gets a message with no quote ($ui, $markup)',
  async ({ ui, markup, message }) => {
    await i18next.changeLanguage(ui)
    await openSaved(kitty)
    type(markup)
    saveButton().focus()
    fireEvent.click(saveButton())
    await waitFor(() => expect(messages()).toEqual([message]))
    expect(writes()).toEqual([])
    expect(textArea().getAttribute('aria-invalid')).toBe('true')
    await waitFor(() => expect(document.activeElement).toBe(textArea()))
  },
)

test.each([
  {
    ui: 'en',
    markup: 'I [] and [ ] go.',
    paths: ['payload.segments[1].answers[0]', 'payload.segments[3].answers[0]'],
    expected: [
      'Gap 1 “[]” has no answer. Write the answer inside the brackets.',
      'Gap 2 “[]” has no answer. Write the answer inside the brackets.',
    ],
  },
  {
    ui: 'ru',
    markup: 'I [] and [ ] go.',
    paths: ['payload.segments[1].answers[0]', 'payload.segments[3].answers[0]'],
    expected: [
      'В пропуске 1 «[]» нет ответа. Напишите ответ внутри скобок.',
      'В пропуске 2 «[]» нет ответа. Напишите ответ внутри скобок.',
    ],
  },
  {
    ui: 'en',
    markup: 'I [go/] and [/] go.',
    paths: ['payload.segments[1].answers[1]', 'payload.segments[3].answers[0]'],
    expected: [
      'Gap 1 “[go/]” has an empty answer. Write the answer or remove the extra slash.',
      'Gap 2 “[/]” has an empty answer. Write the answer or remove the extra slash.',
    ],
  },
  {
    ui: 'ru',
    markup: 'I [go/] and [/] go.',
    paths: ['payload.segments[1].answers[1]', 'payload.segments[3].answers[0]'],
    expected: [
      'В пропуске 1 «[go/]» есть пустой ответ. Напишите ответ или уберите лишнюю косую черту.',
      'В пропуске 2 «[/]» есть пустой ответ. Напишите ответ или уберите лишнюю косую черту.',
    ],
  },
])(
  '[web-content-items/R10-S12] A gap with no answer has its own message, without the slash advice ($ui, $markup)',
  async ({ ui, markup, paths, expected }) => {
    await i18next.changeLanguage(ui)
    await openSaved(kitty, {
      [`PATCH ${itemsPath}/g1`]: () =>
        invalid(paths.map((field) => ({ field, code: 'REQUIRED' }))),
    })
    type(markup)
    saveButton().focus()
    fireEvent.click(saveButton())
    await waitFor(() => expect(messages()).toEqual(expected))
    expect(textArea().getAttribute('aria-invalid')).toBe('true')
    await waitFor(() => expect(document.activeElement).toBe(textArea()))
    expect(textArea().value).toBe(markup)
  },
)

// "Ignore punctuation" (web-content-items R30, R31). `flag` `undefined` is no key.

function flagged(
  flag: boolean | null | undefined,
  { segments = kitty as unknown[], id = 'g1', position = 1, version = 1 } = {},
) {
  return {
    ...itemOf(segments, version),
    id,
    position,
    payload:
      flag === undefined ? { segments } : { segments, ignorePunctuation: flag },
  }
}

async function openItems(
  items: unknown[],
  routes: Record<string, Route> = {},
  targetLanguage: string | null = null,
  id = 'g1',
) {
  backend(items, routes, targetLanguage)
  open(`?item=${id}`)
  await within(
    await screen.findByRole('region', { name: /^(Item|Элемент)$/ }),
  ).findByRole('textbox', { name: bundle().items.gapFill.label })
}

const punctuation = () =>
  within(pane()).getByRole('checkbox', {
    name: bundle().items.gapFill.ignorePunctuation,
  }) as HTMLInputElement
const described = (element: Element) =>
  document.getElementById(element.getAttribute('aria-describedby')!)!
const tabbable = () =>
  Array.from(
    pane().querySelectorAll<HTMLElement>(
      'input, textarea, button, select, [tabindex]',
    ),
  ).filter((el) => !(el as HTMLButtonElement).disabled && el.tabIndex >= 0)
const follows = (first: Element, second: Element) =>
  Boolean(
    first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  )
const bodyOf = (index: number) =>
  bodies[index] as {
    version?: number
    title?: string | null
    payload: Record<string, unknown>
  }
const echo =
  (version: number): Route =>
  (init) =>
    json({
      ...itemOf([], version),
      payload: JSON.parse(String(init?.body)).payload,
    })

const HINT =
  'Commas, quotes, dashes and other punctuation marks in answers do not count. Hyphens and apostrophes inside a word, and signs and separators in numbers such as -5 or 0.5, still count.'

test.each([
  { flag: undefined, wide: true, checked: false },
  { flag: undefined, wide: false, checked: false },
  { flag: false, wide: true, checked: false },
  { flag: null, wide: true, checked: false },
  { flag: true, wide: true, checked: true },
])(
  '[web-content-items/R30-S1] The checkbox stands between the text area and the footer (flag $flag, wide $wide)',
  async ({ flag, wide, checked }) => {
    // given a saved gap-fill item
    setWide(wide)

    // when the editor is shown
    await openItems([flagged(flag)])

    // then a native checkbox stands between the text area with its hint and the footer
    const box = punctuation()
    expect(box.tagName).toBe('INPUT')
    expect(box.type).toBe('checkbox')
    expect(box.getAttribute('role')).toBeNull()
    expect(within(pane()).queryByRole('switch')).toBeNull()
    expect(box.checked).toBe(checked)
    expect(box.disabled).toBe(false)
    const areaHint = document.getElementById(
      textArea().getAttribute('aria-describedby')!,
    )!
    expect(follows(areaHint, box)).toBe(true)
    expect(follows(box, saveButton().closest('footer')!)).toBe(true)

    // and its hint is directly under it, describes it, and neither has a content language
    const hint = described(box)
    expect(hint.textContent).toBe(HINT)
    expect(box.closest('label')!.nextElementSibling).toBe(hint)
    expect(hint.getAttribute('lang')).toBeNull()
    expect(box.closest('label')!.querySelector('[lang]')).toBeNull()
    expect(box.closest('label')!.getAttribute('lang')).toBeNull()

    // and Tab goes from the text area to the checkbox and then to "Save"
    const order = tabbable()
    const at = order.indexOf(textArea())
    expect(order[at + 1]).toBe(box)
    expect(order[at + 2]).toBe(saveButton())
  },
)

test('[web-content-items/R30-S1] A markup error list stays under the text area hint and above the checkbox', async () => {
  // given a saved item and a Save with a gap that is not closed
  await openItems([flagged(undefined)])
  type('I have a [kitty')
  fireEvent.click(saveButton())

  // when the list is shown
  await waitFor(() => expect(messages()).toHaveLength(1))

  // then it stands under the text area's hint, the checkbox below it and not marked
  const hint = document.getElementById(
    textArea().getAttribute('aria-describedby')!.split(' ')[0],
  )!
  expect(hint.nextElementSibling).toBe(list())
  expect(follows(list()!, punctuation())).toBe(true)
  expect(punctuation().getAttribute('aria-invalid')).toBeNull()
})

test('[web-content-items/R30-S2] Ticking makes an unsaved change and Save sends the flag', async () => {
  // given the item of the version 3 with no title and the PATCH held
  const held = { release: () => {} }
  const gate = new Promise<void>((resolve) => (held.release = resolve))
  await openItems([flagged(undefined, { version: 3 })], {
    [`PATCH ${itemsPath}/g1`]: async () => {
      await gate
      return json(flagged(true, { version: 4 }))
    },
  })

  // when the teacher ticks the checkbox
  fireEvent.click(punctuation())

  // then no request is sent and there is an unsaved change
  expect(writes()).toEqual([])
  expect(note().textContent).toBe(en.items.editor.note.unsaved)
  expect(discardButton().disabled).toBe(false)

  // and "Save" sends exactly one PATCH with the flag and the stored segments
  fireEvent.click(saveButton())
  await waitFor(() => expect(writes()).toEqual([`PATCH ${itemsPath}/g1`]))
  expect(bodies).toStrictEqual([
    {
      version: 3,
      title: null,
      payload: { segments: kitty, ignorePunctuation: true },
    },
  ])
  expect(punctuation().disabled).toBe(false)

  // and after the answer the box stays ticked and the state is saved
  held.release()
  await waitFor(() =>
    expect(note().textContent).toBe(en.items.editor.note.saved),
  )
  expect(punctuation().checked).toBe(true)
  expect(discardButton().disabled).toBe(true)
  expect(writes()).toHaveLength(1)
})

test('[web-content-items/R30-S2] A tick is asked about before another row is chosen', async () => {
  // given two items and a tick on the first
  await openItems([
    flagged(undefined),
    flagged(undefined, { id: 'g2', position: 2 }),
  ])
  fireEvent.click(punctuation())

  // when another row is chosen
  fireEvent.click(rows()[1])

  // then "Discard changes?" is asked
  expect(
    await screen.findByRole('dialog', { name: en.items.discard.title }),
  ).toBeTruthy()
})

test('[web-content-items/R30-S2] The checkbox stays enabled for an item found gone', async () => {
  // given an item whose PATCH answers 404 and whose list no longer holds it
  let reads = 0
  await openItems([], {
    [`GET ${itemsPath}`]: () => json(reads++ === 0 ? [flagged(undefined)] : []),
    [`PATCH ${itemsPath}/g1`]: () => problem(404, 'NOT_FOUND'),
  })
  fireEvent.click(punctuation())

  // when the teacher saves and the item is found gone
  fireEvent.click(saveButton())
  await within(pane()).findByText(en.items.editor.gone.message)

  // then the checkbox stays enabled, as the text area does
  expect(textArea().disabled).toBe(false)
  expect(punctuation().disabled).toBe(false)
  expect(punctuation().checked).toBe(true)
})

test.each([
  { name: 'no property', flag: undefined, ui: 'en' },
  { name: 'null', flag: null, ui: 'en' },
  { name: 'false', flag: false, ui: 'en' },
  { name: 'true', flag: true, ui: 'en' },
  { name: 'true, Russian', flag: true, ui: 'ru' },
])(
  '[web-content-items/R30-S4] A text edit keeps the property as the payload has it ($name)',
  async ({ flag, ui }) => {
    // given a gap-fill item stored with that property
    await i18next.changeLanguage(ui)
    const russian = ui === 'ru'
    const segments = russian
      ? [text('Я иду в '), gap('школу'), text('.')]
      : kitty
    await openItems(
      [flagged(flag, { segments })],
      { [`PATCH ${itemsPath}/g1`]: echo(2) },
      russian ? 'ru' : null,
    )
    expect(punctuation().checked).toBe(flag === true)

    // when the teacher changes the text and presses "Save"
    type(russian ? 'Я иду в [театр].' : 'I have a [dog].')
    expect(punctuation().checked).toBe(flag === true)
    fireEvent.click(saveButton())
    await waitFor(() => expect(bodies).toHaveLength(1))

    // then the payload holds the new segments and the property as stored
    const sent = russian
      ? [text('Я иду в '), gap('театр'), text('.')]
      : [text('I have a '), gap('dog'), text('.')]
    expect(bodyOf(0).payload).toStrictEqual(
      flag === undefined
        ? { segments: sent }
        : { segments: sent, ignorePunctuation: flag },
    )
  },
)

const spaced = [text('I '), gap(' go ', 'GO')]

test.each([
  { name: 'no property', flag: undefined },
  { name: 'null', flag: null },
  { name: 'false', flag: false },
  { name: 'true', flag: true },
])(
  '[web-content-items/R30-S5] Toggling twice returns to the saved state ($name)',
  async ({ flag }) => {
    // given an item whose gap holds answers with edge spaces
    const stored = flagged(flag, { segments: spaced })
    await openItems([stored], { [`PATCH ${itemsPath}/g1`]: echo(2) })

    // when the checkbox is toggled once
    fireEvent.click(punctuation())
    expect(note().textContent).toBe(en.items.editor.note.unsaved)

    // and again, then the state is saved and nothing was sent
    fireEvent.click(punctuation())
    expect(note().textContent).toBe(en.items.editor.note.saved)
    expect(discardButton().disabled).toBe(true)
    expect(writes()).toEqual([])

    // and "Save" sends the stored payload exactly
    fireEvent.click(saveButton())
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodyOf(0).payload).toStrictEqual(stored.payload)
  },
)

test('[web-content-items/R30-S5] A stored false ticked, edited and unticked sends false', async () => {
  await openItems([flagged(false)], { [`PATCH ${itemsPath}/g1`]: echo(2) })
  fireEvent.click(punctuation())
  type('I have a [dog].')
  fireEvent.click(punctuation())
  fireEvent.click(saveButton())
  await waitFor(() => expect(bodies).toHaveLength(1))
  expect(bodyOf(0).payload).toStrictEqual({
    segments: [text('I have a '), gap('dog'), text('.')],
    ignorePunctuation: false,
  })
})

test('[web-content-items/R30-S5] A stored null whose Save answer has no property, ticked and unticked, is saved', async () => {
  // given a stored null, the text edited and saved, the answer without the property
  const segments = [text('I have a '), gap('dog'), text('.')]
  await openItems([flagged(null)], {
    [`PATCH ${itemsPath}/g1`]: () => json(itemOf(segments, 2)),
  })
  type('I have a [dog].')
  fireEvent.click(saveButton())
  await waitFor(() =>
    expect(note().textContent).toBe(en.items.editor.note.saved),
  )

  // when the teacher ticks and unticks
  fireEvent.click(punctuation())
  expect(note().textContent).toBe(en.items.editor.note.unsaved)
  fireEvent.click(punctuation())

  // then the state is the saved one, without the property
  expect(note().textContent).toBe(en.items.editor.note.saved)
  expect(discardButton().disabled).toBe(true)
  expect(writes()).toHaveLength(1)
})

test.each([
  {
    act: 'toggle',
    run: () => fireEvent.click(punctuation()),
    sent: { segments: [], ignorePunctuation: true },
  },
  {
    act: 'text edit',
    run: () => type('[a]'),
    sent: { segments: [gap('a')] },
  },
])(
  '[web-content-items/R9-S9] A null payload opens empty and unticked and a $act sends segments',
  async ({ run, sent }) => {
    // given an item whose payload is null
    await openItems([{ ...itemOf([]), payload: null }], {
      [`PATCH ${itemsPath}/g1`]: echo(2),
    })
    expect(textArea().value).toBe('')
    expect(punctuation().checked).toBe(false)

    // when it is changed and saved
    run()
    fireEvent.click(saveButton())
    await waitFor(() => expect(bodies).toHaveLength(1))

    // then the payload is an object with a segments array
    expect(bodyOf(0).payload).toStrictEqual(sent)
  },
)

test('[web-content-items/R30-S5] A stored true unticked and saved sends no property', async () => {
  await openItems([flagged(true)], { [`PATCH ${itemsPath}/g1`]: echo(2) })
  fireEvent.click(punctuation())
  fireEvent.click(saveButton())
  await waitFor(() => expect(bodies).toHaveLength(1))
  expect(bodyOf(0).payload).toStrictEqual({ segments: kitty })
})

const rows = () =>
  within(
    screen.getByRole('list', { name: 'Items in “Vocabulary”' }),
  ).getAllByRole('button')
const confirmDiscard = async () =>
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )
const pair = () => [
  flagged(true),
  flagged(undefined, { id: 'g2', position: 2 }),
]

test('[web-content-items/R30-S6] "Discard changes" resets the checkbox', async () => {
  await openItems(pair())
  fireEvent.click(punctuation())
  expect(punctuation().checked).toBe(false)
  fireEvent.click(discardButton())
  await confirmDiscard()
  await waitFor(() => expect(punctuation().checked).toBe(true))
  expect(note().textContent).toBe(en.items.editor.note.saved)
})

test('[web-content-items/R30-S6] "Load saved version" resets the checkbox', async () => {
  let reads = 0
  await openItems(
    [],
    {
      [`GET ${itemsPath}`]: () =>
        json(
          reads++ === 0
            ? pair()
            : [
                flagged(true),
                flagged(undefined, { id: 'g2', position: 2, version: 4 }),
              ],
        ),
      [`PATCH ${itemsPath}/g2`]: () => problem(409, 'VERSION_CONFLICT'),
    },
    null,
    'g2',
  )
  fireEvent.click(punctuation())
  fireEvent.click(saveButton())
  const load = await screen.findByRole('button', {
    name: en.items.editor.conflict.load,
  })
  expect(punctuation().checked).toBe(true)
  // the press counts once the list is read after the 409
  await waitFor(() => {
    fireEvent.click(load)
    expect(
      screen.getByRole('button', { name: en.items.discard.confirm }),
    ).toBeTruthy()
  })
  await confirmDiscard()
  await waitFor(() => expect(punctuation().checked).toBe(false))
  expect(note().textContent).toBe(en.items.editor.note.saved)
})

test('[web-content-items/R30-S6] Another item shows its own checkbox, and the first is reset', async () => {
  await openItems(pair())
  fireEvent.click(punctuation())
  fireEvent.click(rows()[1])
  await confirmDiscard()
  await waitFor(() =>
    expect(rows()[1].getAttribute('aria-current')).toBe('true'),
  )
  expect(punctuation().checked).toBe(false)
  fireEvent.click(rows()[0])
  await waitFor(() =>
    expect(rows()[0].getAttribute('aria-current')).toBe('true'),
  )
  expect(punctuation().checked).toBe(true)
})

test.each([
  { name: 'never ticked', clicks: 0 },
  { name: 'ticked', clicks: 1 },
  { name: 'ticked and unticked', clicks: 2 },
])(
  '[web-content-items/R30-S7] A draft creates the item with the flag only when ticked ($name)',
  async ({ clicks }) => {
    // given a new gap-fill draft with a gap
    backend([], {
      [`POST ${itemsPath}`]: (init) =>
        json(
          {
            ...itemOf([], 1),
            payload: JSON.parse(String(init?.body)).payload,
          },
          201,
        ),
    })
    open('')
    fireEvent.click(await screen.findByRole('button', { name: en.items.add }))
    fireEvent.click(
      within(
        screen.getByRole('list', { name: en.items.picker.label }),
      ).getByRole('button', {
        name: new RegExp(
          `${en.items.types.gapFill.description}|${ru.items.types.gapFill.description}`,
        ),
      }),
    )
    await within(
      await screen.findByRole('region', { name: en.items.editor.label }),
    ).findByRole('textbox', { name: en.items.gapFill.label })
    type('I have a [kitty/cat].')

    // then the checkbox is unticked with the note "Not saved yet"
    expect(punctuation().checked).toBe(false)
    expect(note().textContent).toBe(en.items.draft.notSaved)
    for (let click = 0; click < clicks; click++) {
      fireEvent.click(punctuation())
    }
    expect(writes()).toEqual([])

    // when the teacher presses "Save"
    fireEvent.click(saveButton())
    await waitFor(() => expect(bodies).toHaveLength(1))

    // then the POST holds the flag only when ticked
    const segments = [text('I have a '), gap('kitty', 'cat'), text('.')]
    expect(bodies[0]).toStrictEqual({
      type: 'gap-fill',
      payload:
        clicks === 1 ? { segments, ignorePunctuation: true } : { segments },
    })
    await waitFor(() =>
      expect(note().textContent).toBe(en.items.editor.note.saved),
    )
    expect(punctuation().checked).toBe(clicks === 1)
  },
)

test('[web-content-items/R30-S10] Toggling keeps the typed text', async () => {
  await openItems([flagged(undefined)])
  type('I have a [kitty / cat].')
  fireEvent.click(punctuation())
  expect(punctuation().checked).toBe(true)
  expect(textArea().value).toBe('I have a [kitty / cat].')
})

test('[web-content-items/R30-S10] Toggling keeps the shown messages and the mark', async () => {
  await openItems([flagged(undefined)])
  type('I have a [kitty/cat. Go now.')
  fireEvent.click(saveButton())
  await waitFor(() => expect(messages()).toHaveLength(1))
  const before = messages()
  const described = textArea().getAttribute('aria-describedby')
  fireEvent.click(punctuation())
  expect(punctuation().checked).toBe(true)
  expect(messages()).toEqual(before)
  expect(textArea().getAttribute('aria-invalid')).toBe('true')
  expect(textArea().getAttribute('aria-describedby')).toBe(described)
  expect(textArea().value).toBe('I have a [kitty/cat. Go now.')
})

test('[web-content-items/R30-S11] A 400 at the flag shows the footer banner only', async () => {
  await openItems([flagged(true)], {
    [`PATCH ${itemsPath}/g1`]: () =>
      invalid([{ field: 'payload.ignorePunctuation', code: 'INVALID_TYPE' }]),
  })
  fireEvent.click(saveButton())
  const banner = await within(pane()).findByRole('alert')
  expect(banner.textContent).toBe(en.errors.VALIDATION_FAILED)
  expect(textArea().getAttribute('aria-invalid')).toBeNull()
  expect(list()).toBeNull()
  expect(punctuation().getAttribute('aria-invalid')).toBeNull()
  expect(
    punctuation().getAttribute('aria-describedby')!.split(' '),
  ).toHaveLength(1)
  expect(described(punctuation()).textContent).toBe(HINT)
  expect(within(pane()).queryByText(en.fieldErrors.INVALID_TYPE)).toBeNull()
  expect(punctuation().checked).toBe(true)
})

test('[web-content-items/R30-S12] An untick while the tick is saved is an unsaved change', async () => {
  // given the PATCH held for the first Save
  const held = { release: () => {} }
  const gate = new Promise<void>((resolve) => (held.release = resolve))
  let patches = 0
  await openItems([flagged(undefined, { version: 3 })], {
    [`PATCH ${itemsPath}/g1`]: async () => {
      if (patches++ > 0) return json(flagged(undefined, { version: 5 }))
      await gate
      return json(flagged(true, { version: 4 }))
    },
  })

  // when the teacher ticks, saves and unticks while the request is held
  fireEvent.click(punctuation())
  fireEvent.click(saveButton())
  await waitFor(() => expect(writes()).toHaveLength(1))
  fireEvent.click(punctuation())
  held.release()

  // then after the answer the box is unticked and the change is unsaved
  await waitFor(() => expect(saveButton().disabled).toBe(false))
  expect(punctuation().checked).toBe(false)
  expect(note().textContent).toBe(en.items.editor.note.unsaved)
  expect(discardButton().disabled).toBe(false)

  // and the second PATCH sends the version 4 and no property
  fireEvent.click(saveButton())
  await waitFor(() => expect(bodies).toHaveLength(2))
  expect(bodyOf(1).version).toBe(4)
  expect(bodyOf(1).payload).toStrictEqual({ segments: kitty })
})

test('[web-content-items/R30-S12] An untick after a saved tick sends no property', async () => {
  let patches = 0
  await openItems([flagged(undefined, { version: 3 })], {
    [`PATCH ${itemsPath}/g1`]: () =>
      json(
        patches++ === 0
          ? flagged(true, { version: 4 })
          : flagged(undefined, { version: 5 }),
      ),
  })
  fireEvent.click(punctuation())
  fireEvent.click(saveButton())
  await waitFor(() =>
    expect(note().textContent).toBe(en.items.editor.note.saved),
  )
  fireEvent.click(punctuation())
  expect(note().textContent).toBe(en.items.editor.note.unsaved)
  fireEvent.click(saveButton())
  await waitFor(() => expect(bodies).toHaveLength(2))
  expect(bodyOf(1).version).toBe(4)
  expect(bodyOf(1).payload).toStrictEqual({ segments: kitty })
  await waitFor(() =>
    expect(note().textContent).toBe(en.items.editor.note.saved),
  )
})

test('[web-content-items/R31-S1] The Russian label and hint', async () => {
  await i18next.changeLanguage('ru')
  await openItems(
    [
      flagged(undefined, {
        segments: [text('У меня есть '), gap('котёнок', 'кот'), text('.')],
      }),
    ],
    {},
    'ru',
  )
  const box = within(pane()).getByRole('checkbox', {
    name: 'Не учитывать знаки препинания',
  })
  expect(described(box).textContent).toBe(
    'Запятые, кавычки, тире и другие знаки препинания в ответах не учитываются. Дефис и апостроф внутри слова и знаки в числах, например -5 или 0,5, учитываются.',
  )
})
