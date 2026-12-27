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
import { readFileSync } from 'node:fs'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import { leaves } from '../i18n/bundleTools'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { expectLanguageRetry, languageRequests } from '../test-language-retry'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(Intl, 'supportedValuesOf').mockReturnValue([
    'Europe/Moscow',
    'Europe/Berlin',
  ])
  const real = Intl.DateTimeFormat.prototype.resolvedOptions
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(
    function (this: Intl.DateTimeFormat) {
      return { ...real.call(this), timeZone: 'Europe/Moscow' }
    },
  )
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  window.history.pushState({}, '', '/')
  localStorage.clear()
  await i18next.changeLanguage('en')
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const anna = {
  id: '10',
  name: 'Anna Smith',
  email: 'anna@example.com',
  timeZone: 'Europe/Berlin',
  active: true,
  nativeLanguage: 'en',
}

const never = () => new Promise<Response>(() => undefined)

type Handler = () => Response | Promise<Response>

function backend(routes: Record<string, Handler> = {}) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url.replace('/api/', '').split('?')[0]}`
    const handler = routes[key]
    if (handler) return Promise.resolve(handler())
    if (key === 'GET me') {
      return Promise.resolve(
        json({
          id: '1',
          name: 'Tina Teacher',
          email: 'tina@example.com',
          role: 'TEACHER',
          timeZone: 'UTC',
        }),
      )
    }
    if (key === 'GET teacher/students') {
      return Promise.resolve(json({ items: [anna], total: 1 }))
    }
    if (key === 'GET teacher/homework/waiting') {
      return Promise.resolve(json({ total: 0, students: [] }))
    }
    if (key === 'GET languages') {
      return Promise.resolve(
        json(['de', 'en', 'ru'].map((code) => ({ code, content: false }))),
      )
    }
    if (key === 'POST teacher/students/bulk') {
      const sent = JSON.parse(String(init!.body)) as { students: unknown[] }
      return Promise.resolve(
        json({
          results: sent.students.map((_, index) => ({
            index,
            status: 'created',
            id: `n${index}`,
          })),
        }),
      )
    }
    return Promise.resolve(json({ status: 404, code: 'NOT_FOUND' }, 404))
  })
}

const requests = () =>
  fetchMock.mock.calls.map((call) => {
    const init = call[1] as RequestInit | undefined
    return {
      key: `${init?.method ?? 'GET'} ${String(call[0]).replace('/api/', '').split('?')[0]}`,
      body: init?.body,
    }
  })

const studentsRequests = () =>
  requests().filter(({ key }) => key.includes('teacher/students'))

const sent = () =>
  requests()
    .filter(({ key }) => key === 'POST teacher/students/bulk')
    .map(
      ({ body }) =>
        JSON.parse(String(body)) as {
          timeZone: string
          nativeLanguage: string
          students: { name: string; email: string }[]
        },
    )

function open() {
  window.history.pushState({}, '', '/teacher/students')
  render(
    <MemoryRouter initialEntries={['/teacher/students']}>
      <App />
    </MemoryRouter>,
  )
}

const openButton = (copy: typeof en = en) =>
  screen.findByRole('button', { name: copy.students.bulk.open })

async function openDialog(copy: typeof en = en) {
  const button = await openButton(copy)
  button.focus()
  fireEvent.click(button)
  const dialog = screen.getByRole('dialog', { name: copy.students.bulk.title })
  const field = within(dialog).getByRole<HTMLTextAreaElement>('textbox', {
    name: copy.students.bulk.lines,
  })
  const language = within(dialog).getByRole<HTMLSelectElement>('combobox', {
    name: copy.students.create.nativeLanguage,
  })
  const submit = within(dialog).getByRole<HTMLButtonElement>('button', {
    name: copy.students.bulk.submit,
  })
  return { button, dialog, field, language, submit }
}

async function choose(language: HTMLSelectElement, code = 'de') {
  await waitFor(() => expect(language.options.length).toBeGreaterThan(1))
  fireEvent.change(language, { target: { value: code } })
}

// Opens the dialog, types the lines, chooses a language and submits.
async function submit(
  lines: string,
  { copy = en, language = 'de' as string | null } = {},
) {
  backend()
  await i18next.changeLanguage(copy === ru ? 'ru' : 'en')
  open()
  const form = await openDialog(copy)
  fireEvent.change(form.field, { target: { value: lines } })
  if (language !== null) await choose(form.language, language)
  form.submit.focus()
  fireEvent.click(form.submit)
  return form
}

const described = (element: Element) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => document.getElementById(id)!)

// The messages under the field, as its description names them.
const messages = (field: Element) =>
  described(field)
    .flatMap((node) => Array.from(node.querySelectorAll('li')))
    .map((item) => item.textContent)

function expectRefused(field: HTMLTextAreaElement, expected: string[]) {
  expect(messages(field)).toEqual(expected)
  expect(field.getAttribute('aria-invalid')).toBe('true')
  expect(document.activeElement).toBe(field)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(sent()).toEqual([])
}

const precedes = (first: Node, second: Node) =>
  Boolean(
    first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  )

test.each(
  (['en', 'ru'] as const).flatMap((code) =>
    (['loaded', 'loading', 'failed', 'row busy', 'panel busy'] as const).map(
      (state) => [code, state] as const,
    ),
  ),
)(
  '[web-teacher-students/R9-S1] The header button in %s, %s',
  async (code, state) => {
    // given
    const copy = code === 'ru' ? ru : en
    await i18next.changeLanguage(code)
    backend({
      ...(state === 'loading' ? { 'GET teacher/students': never } : {}),
      ...(state === 'failed'
        ? { 'GET teacher/students': () => json({ code: 'X' }, 500) }
        : {}),
      'POST teacher/students/10/reset-link': never,
      'GET teacher/join-link': never,
    })
    open()
    const button = await openButton(copy)
    if (state === 'loaded') await screen.findByText(anna.name)
    if (state === 'failed') await screen.findByText(copy.students.loadFailed)
    if (state === 'row busy') {
      fireEvent.click(
        await screen.findByRole('button', {
          name: copy.students.resetLink.aria.replace('{{name}}', anna.name),
        }),
      )
      expect(
        screen.getByRole('table').querySelector('[aria-busy]'),
      ).toBeTruthy()
    }
    if (state === 'panel busy') {
      fireEvent.click(
        screen.getByRole('button', { name: copy.students.joinLink.open }),
      )
    }
    const join = screen.getByRole<HTMLButtonElement>('button', {
      name: copy.students.joinLink.open,
    })
    const add = screen.getByRole('button', { name: copy.students.add })
    if (state === 'panel busy') expect(join.disabled).toBe(true)

    // then
    expect(button.textContent).toBe(
      code === 'ru' ? 'Добавить несколько' : 'Add several',
    )
    expect(precedes(join, button)).toBe(true)
    expect(precedes(button, add)).toBe(true)
    expect(button.querySelector('svg')!.getAttribute('aria-hidden')).toBe(
      'true',
    )
    expect(button.querySelector('path')!.getAttribute('d')).toBe(
      add.querySelector('path')!.getAttribute('d'),
    )
    expect(button.className).toMatch(/quiet/)
    const primary = screen
      .getAllByRole('button')
      .filter((item) => /primary/.test(item.className))
    expect(primary).toEqual([add])
    expect((button as HTMLButtonElement).disabled).toBe(false)

    // when
    const before = studentsRequests().length
    fireEvent.click(button)

    // then
    expect(
      screen.getByRole('dialog', { name: copy.students.bulk.title }),
    ).toBeTruthy()
    expect(studentsRequests()).toHaveLength(before)
  },
)

test("[web-teacher-students/R9-S2] The dialog's starting state", async () => {
  // given
  backend()
  open()

  // when
  const { dialog, field, language, submit: add } = await openDialog()
  await waitFor(() => expect(language.options.length).toBe(4))

  // then
  const zone = within(dialog).getByRole<HTMLSelectElement>('combobox', {
    name: en.students.create.timeZone,
  })
  const search = within(dialog).getByLabelText(en.timeZone.search)
  const cancel = within(dialog).getByRole('button', {
    name: en.students.create.cancel,
  })
  const order = [field, search, zone, language, cancel, add]
  order.slice(1).forEach((element, index) => {
    expect(precedes(order[index], element)).toBe(true)
  })
  expect(order.every((element) => element.tabIndex === 0)).toBe(true)
  expect(field.value).toBe('')
  expect(field.tagName).toBe('TEXTAREA')
  expect(field.getAttribute('spellcheck')).toBe('false')
  expect(described(field).map((node) => node.textContent)).toEqual([
    'Name and email on each line, for example: Anna Smith, anna@example.com. You can paste from a spreadsheet.',
  ])
  expect(zone.value).toBe('Europe/Moscow')
  expect(language.value).toBe('')
  expect(language.getAttribute('aria-required')).toBe('true')
  expect(within(dialog).getByText(en.students.create.languageHint)).toBeTruthy()
  expect(add.disabled).toBe(false)
  expect(add.className).toMatch(/primary/)
  expect(document.activeElement).toBe(field)
  // Enter keeps its native meaning, a new line.
  expect(fireEvent.keyDown(field, { key: 'Enter' })).toBe(true)
  expect(sent()).toEqual([])
})

test.each(['\n', '\r\n'])(
  '[web-teacher-students/R9-S3] Every separator form is read and sent, lines ending in %j',
  async (end) => {
    await submit(
      [
        'Anna Smith, anna@example.com',
        'boris@example.com;Boris Ivanov',
        'Carol White <carol@example.com>',
        'Dina Roe\tdina@example.com',
        'eve@example.com Eve Black',
        'Fred Fox<fred@example.com>',
      ].join(end),
    )

    await waitFor(() => expect(sent()).toHaveLength(1))
    expect(sent()[0].students).toEqual([
      { name: 'Anna Smith', email: 'anna@example.com' },
      { name: 'Boris Ivanov', email: 'boris@example.com' },
      { name: 'Carol White', email: 'carol@example.com' },
      { name: 'Dina Roe', email: 'dina@example.com' },
      { name: 'Eve Black', email: 'eve@example.com' },
      { name: 'Fred Fox', email: 'fred@example.com' },
    ])
  },
)

test('[web-teacher-students/R9-S4] The name is the rest of the line, cleaned', async () => {
  await submit(
    [
      'Anna\tSmith\tanna@example.com',
      'Boris\u00a0  Ivanov boris@example.com',
      'Smith, Carol, carol@example.com',
      '<dina@example.com>; Dina Roe;',
      'Eve, eve@example.com, Berlin',
      '"Fox, Gina" <gina@example.com>',
    ].join('\n'),
  )

  await waitFor(() => expect(sent()).toHaveLength(1))
  expect(sent()[0].students.map((student) => student.name)).toEqual([
    'Anna Smith',
    'Boris Ivanov',
    'Smith, Carol',
    'Dina Roe',
    'Eve, , Berlin',
    'Fox, Gina',
  ])
})

test('[web-teacher-students/R9-S5] Blank lines are ignored and still numbered', async () => {
  // given, when
  const { field, submit: add } = await submit(
    '\nAnna Smith, anna@example.com\n  \t\nBoris Ivanov',
  )

  // then
  expectRefused(field, ['Line 4: no email address. “Boris Ivanov”'])

  // when
  fireEvent.change(field, {
    target: {
      value:
        '\nAnna Smith, anna@example.com\n  \t\nBoris Ivanov, boris@example.com',
    },
  })
  fireEvent.click(add)

  // then
  await waitFor(() => expect(sent()).toHaveLength(1))
  expect(sent()[0].students).toEqual([
    { name: 'Anna Smith', email: 'anna@example.com' },
    { name: 'Boris Ivanov', email: 'boris@example.com' },
  ])
})

test('[web-teacher-students/R9-S6] Address and name rules are left to the backend', async () => {
  const long = 'N'.repeat(300)

  await submit(`Anna anna@nowhere\nBoris @\n${long} long@example.com`)

  await waitFor(() => expect(sent()).toHaveLength(1))
  expect(sent()[0].students).toEqual([
    { name: 'Anna', email: 'anna@nowhere' },
    { name: 'Boris', email: '@' },
    { name: long, email: 'long@example.com' },
  ])
  expect(document.querySelector('li svg')).toBeNull()
})

const TWO = 'Carol carol@example.com carl@example.com'

test.each([
  [
    en,
    [
      'Line 1: no email address. “Anna Smith”',
      'Line 2: no name. “boris@example.com”',
      `Line 3: more than one email address. “${TWO}”`,
    ],
  ],
  [
    ru,
    [
      'Строка 1: нет адреса электронной почты. «Anna Smith»',
      'Строка 2: нет имени. «boris@example.com»',
      `Строка 3: больше одного адреса электронной почты. «${TWO}»`,
    ],
  ],
])(
  '[web-teacher-students/R9-S7] A line without an email, without a name or with two emails',
  async (copy, expected) => {
    const { field } = await submit(`Anna Smith\nboris@example.com\n${TWO}`, {
      copy,
    })

    expectRefused(field, expected)
  },
)

test.each([
  [en, 'Line 3: the same email address as line 1. “Ann ANNA@Example.com”'],
  [ru, 'Строка 3: тот же адрес, что и в строке 1. «Ann ANNA@Example.com»'],
])(
  '[web-teacher-students/R9-S8] The same email twice',
  async (copy, expected) => {
    const { field } = await submit(
      'Anna anna@example.com\nBoris boris@example.com\nAnn ANNA@Example.com',
      { copy },
    )

    expectRefused(field, [expected])
  },
)

test('[web-teacher-students/R9-S9] One message for one line', async () => {
  const { field } = await submit(
    ',\na@example.com b@example.com\nAnna anna@example.com\nanna@example.com',
  )

  expectRefused(field, [
    'Line 1: no email address. “,”',
    'Line 2: more than one email address. “a@example.com b@example.com”',
    'Line 4: no name. “anna@example.com”',
  ])
})

const valid = (count: number) =>
  Array.from({ length: count }, (_, index) => `Anna a${index}@example.com`)

test('[web-teacher-students/R9-S10] Thirty lines pass', async () => {
  await submit(valid(30).join('\n\n'))

  await waitFor(() => expect(sent()).toHaveLength(1))
  expect(sent()[0].students).toHaveLength(30)
})

test.each([
  [en, 'Add up to 30 students at once.'],
  [ru, 'За один раз можно добавить не более 30\u00a0учеников.'],
])(
  '[web-teacher-students/R9-S10] Thirty-one lines do not',
  async (copy, expected) => {
    const { field } = await submit(valid(31).join('\n'), { copy })

    expectRefused(field, [expected])
  },
)

const unreadable = (count: number) =>
  Array.from({ length: count }, (_, index) => `Line${index + 1}`).join('\n')
const noEmail = (count: number) =>
  Array.from(
    { length: count },
    (_, index) => `Line ${index + 1}: no email address. “Line${index + 1}”`,
  )

test('[web-teacher-students/R9-S11] Only ten line messages are shown', async () => {
  // given, when
  const { field, submit: add } = await submit(unreadable(35))

  // then
  expectRefused(field, [
    'Add up to 30 students at once.',
    ...noEmail(10),
    'More lines to fix: 25.',
  ])

  // when exactly ten lines fail
  fireEvent.change(field, { target: { value: unreadable(10) } })
  fireEvent.click(add)

  // then
  expect(messages(field)).toEqual(noEmail(10))
})

test('[web-teacher-students/R9-S11] The count of further lines in Russian', async () => {
  const { field } = await submit(unreadable(11), { copy: ru })

  expect(messages(field).at(-1)).toBe('Ещё строк с ошибками: 1.')
})

test.each([
  ['empty', '', 'de'],
  ['spaces and line breaks', '  \n\n \t ', 'de'],
  ['empty with no language', '', null],
])(
  '[web-teacher-students/R9-S12] An empty field: %s',
  async (_, lines, chosen) => {
    const { field, language } = await submit(lines, { language: chosen })

    expectRefused(field, [en.fieldErrors.REQUIRED])
    expect(screen.queryByText(en.languages.required) !== null).toBe(
      chosen === null,
    )
    expect(language.getAttribute('aria-invalid') === 'true').toBe(
      chosen === null,
    )
  },
)

test('[web-teacher-students/R9-S13] A missing language', async () => {
  // given, when
  const {
    field,
    language,
    submit: add,
  } = await submit('Anna anna@example.com', { language: null })

  // then
  expect(described(language).map((node) => node.textContent)).toContain(
    en.languages.required,
  )
  expect(document.activeElement).toBe(language)
  expect(messages(field)).toEqual([])
  expect(sent()).toEqual([])

  // when a line is wrong too
  fireEvent.change(field, { target: { value: 'Anna' } })
  add.focus()
  fireEvent.click(add)

  // then
  expectRefused(field, ['Line 1: no email address. “Anna”'])
  expect(screen.getByText(en.languages.required)).toBeTruthy()
})

test('[web-teacher-students/R9-S13] No language while the list loads or after it failed', async () => {
  // given
  const load = languageRequests(
    () => json([{ code: 'de', content: false }]),
    () => json({ code: 'X' }, 500),
  )
  let release: (response: Response) => void = () => undefined
  let first = true
  backend({
    'GET languages': () => {
      if (!first) return load.handler()
      first = false
      return new Promise<Response>((resolve) => {
        release = resolve
      })
    },
  })
  open()
  const { dialog, field, language, submit: add } = await openDialog()
  fireEvent.change(field, { target: { value: 'Anna anna@example.com' } })

  // when the list is still loading, then when it failed
  for (const state of ['loading', 'failed']) {
    if (state === 'failed') {
      release(load.handler() as Response)
      await within(dialog).findByText(en.languages.loadFailed)
      fireEvent.change(field, { target: { value: 'Anna anna@example.com ' } })
    }
    add.focus()
    fireEvent.click(add)

    // then
    expect(Array.from(language.options).map((option) => option.value)).toEqual([
      '',
    ])
    expect(within(dialog).getByText(en.languages.required)).toBeTruthy()
    expect(sent()).toEqual([])
  }

  // and a retry offers the languages, with the focus on the select and the lines kept
  await expectLanguageRetry(load, {
    scope: () => dialog,
    select: () => language,
  })
  expect(Array.from(language.options).map((option) => option.value)).toContain(
    'de',
  )
  expect(field.value).toBe('Anna anna@example.com ')
})

test('[web-teacher-students/R9-S14] Editing takes the messages away', async () => {
  // given
  const { field, language } = await submit(
    `Anna Smith\nboris@example.com\n${TWO}`,
    { language: null },
  )
  expect(messages(field)).toHaveLength(3)
  expect(screen.getByText(en.languages.required)).toBeTruthy()

  // when
  fireEvent.change(field, { target: { value: 'Anna' } })

  // then
  expect(messages(field)).toEqual([])
  expect(field.getAttribute('aria-invalid')).toBeNull()
  expect(screen.getByText(en.languages.required)).toBeTruthy()

  // when
  await choose(language)

  // then
  expect(screen.queryByText(en.languages.required)).toBeNull()
  expect(sent()).toEqual([])
})

test.each(['Cancel', 'Escape', 'the close button'])(
  '[web-teacher-students/R9-S15] %s sends nothing',
  async (way) => {
    // given
    backend()
    open()
    const form = await openDialog()
    await choose(form.language)
    fireEvent.change(form.field, { target: { value: 'Anna a@example.com' } })
    const zone = within(form.dialog).getByRole<HTMLSelectElement>('combobox', {
      name: en.students.create.timeZone,
    })
    fireEvent.change(zone, { target: { value: 'Europe/Berlin' } })

    // when
    if (way === 'Escape') {
      fireEvent(form.dialog, new Event('cancel', { cancelable: true }))
    } else {
      fireEvent.click(
        within(form.dialog).getByRole('button', {
          name:
            way === 'Cancel' ? en.students.create.cancel : en.ui.closeDialog,
        }),
      )
    }

    // then
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(form.button)
    expect(sent()).toEqual([])

    // when
    const again = await openDialog()

    // then
    expect(again.field.value).toBe('')
    expect(again.language.value).toBe('')
    expect(
      within(again.dialog).getByRole<HTMLSelectElement>('combobox', {
        name: en.students.create.timeZone,
      }).value,
    ).toBe('Europe/Moscow')
  },
)

function problem(status: number, code: string, errors?: unknown[]) {
  return new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

// A bulk answer with these entries, one per sent line, in order.
const answered = (...entries: object[]) =>
  json({ results: entries.map((entry, index) => ({ index, ...entry })) })
const mailed = (id: string) => ({
  status: 'created',
  id,
  mailedTo: `${id}@example.com`,
})
const linked = (id: string) => ({
  status: 'created',
  id,
  setPasswordLink: `https://x.test/set#token=secret-${id}`,
})
const refused = (code: string, ...fields: string[]) => ({
  status: 'failed',
  code,
  ...(fields.length > 0
    ? { errors: fields.map((field) => ({ field, code: 'INVALID' })) }
    : {}),
})

const listRequests = () =>
  requests().filter(({ key }) => key === 'GET teacher/students').length

// A browser takes the focus off a button that becomes disabled; jsdom leaves it there.
function dropFocus(button: HTMLButtonElement) {
  button.disabled = false
  button.blur()
  button.disabled = true
}

// Opens the dialog over a loaded list, types the lines, chooses German and submits; the
// bulk answer is held until `release`.
async function submitHeld(
  lines: string,
  { copy = en, routes = {} as Record<string, Handler> } = {},
) {
  let release: (response: Response | Promise<Response>) => void = () =>
    undefined
  backend({
    ...routes,
    'POST teacher/students/bulk': () =>
      new Promise<Response>((resolve) => {
        release = resolve
      }),
  })
  await i18next.changeLanguage(copy === ru ? 'ru' : 'en')
  open()
  await screen.findByText(anna.name)
  const form = await openDialog(copy)
  fireEvent.change(form.field, { target: { value: lines } })
  await choose(form.language)
  form.submit.focus()
  fireEvent.click(form.submit)
  const zone = within(form.dialog).getByRole<HTMLSelectElement>('combobox', {
    name: copy.students.create.timeZone,
  })
  return {
    ...form,
    zone,
    lists: listRequests(),
    release: async (response: Response | Promise<Response>) => {
      dropFocus(form.submit)
      await act(async () => release(response))
    },
  }
}

const TWO_LINES = 'Anna a@example.com\nBoris b@example.com'

// Submits two lines, or `lines`, and waits for the result that `response` gives.
async function result(
  response: Response,
  { lines = TWO_LINES, copy = en } = {},
) {
  const form = await submitHeld(lines, { copy })
  await form.release(response)
  const heading = within(form.dialog).getByRole('heading', { level: 2 })
  return { ...form, heading }
}

const buttonNames = (scope: HTMLElement) =>
  within(scope)
    .getAllByRole('button')
    .map((item) => item.getAttribute('aria-label') ?? item.textContent)

const rowsOf = (scope: HTMLElement) =>
  within(scope)
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      Array.from(row.querySelectorAll('td')).flatMap((cell) =>
        cell.children.length > 0
          ? Array.from(cell.children, (part) => part.textContent)
          : [cell.textContent],
      ),
    )

test('[web-teacher-students/R10-S1] One request with one zone and language', async () => {
  // given
  backend()
  open()
  const form = await openDialog()
  fireEvent.change(form.field, { target: { value: TWO_LINES } })
  fireEvent.change(
    within(form.dialog).getByRole('combobox', {
      name: en.students.create.timeZone,
    }),
    { target: { value: 'Europe/Berlin' } },
  )
  await choose(form.language)

  // when
  fireEvent.click(form.submit)

  // then
  await screen.findByRole('dialog', { name: '2 added, 0 not added' })
  expect(sent()).toEqual([
    {
      timeZone: 'Europe/Berlin',
      nativeLanguage: 'de',
      students: [
        { name: 'Anna', email: 'a@example.com' },
        { name: 'Boris', email: 'b@example.com' },
      ],
    },
  ])
  expect(requests().filter(({ key }) => key.startsWith('POST'))).toHaveLength(1)
})

test('[web-teacher-students/R10-S2] Busy and not sent twice', async () => {
  // given, when
  const form = await submitHeld(TWO_LINES)
  fireEvent.click(form.submit)
  fireEvent.submit(form.field.closest('form')!)
  for (let press = 0; press < 2; press += 1) {
    expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(false)
    // Chrome closes the dialog on a second Escape all the same.
    form.dialog.removeAttribute('open')
    fireEvent(form.dialog, new Event('close'))
  }

  // then
  expect(form.submit.textContent).toContain(en.students.create.submitting)
  expect(form.submit.getAttribute('aria-busy')).toBe('true')
  const search = within(form.dialog).getByLabelText(en.timeZone.search)
  const controls = [
    form.submit,
    form.field,
    search,
    form.zone,
    form.language,
    within(form.dialog).getByRole('button', {
      name: en.students.create.cancel,
    }),
    within(form.dialog).getByRole('button', { name: en.ui.closeDialog }),
  ]
  for (const control of controls) {
    expect((control as HTMLButtonElement).disabled).toBe(true)
  }
  expect(form.dialog.hasAttribute('open')).toBe(true)
  expect(form.dialog.isConnected).toBe(true)
  expect(sent()).toHaveLength(1)
})

test.each([
  ['timeZone', ['timeZone']],
  ['nativeLanguage', ['nativeLanguage']],
  ['both', ['nativeLanguage', 'timeZone']],
])(
  '[web-teacher-students/R10-S13] A rejected time zone or language: %s',
  async (_, fields) => {
    // given
    const form = await submitHeld(TWO_LINES)

    // when
    await form.release(
      problem(
        400,
        'VALIDATION_FAILED',
        fields.map((field) => ({ field, code: 'INVALID_FORMAT' })),
      ),
    )

    // then
    for (const [field, select] of [
      ['timeZone', form.zone],
      ['nativeLanguage', form.language],
    ] as const) {
      const named = fields.includes(field)
      expect(
        described(select)
          .map((node) => node.textContent)
          .includes(en.fieldErrors.INVALID_FORMAT),
      ).toBe(named)
    }
    expect(document.activeElement).toBe(
      fields.includes('timeZone') ? form.zone : form.language,
    )
    expect(screen.queryByRole('alert')).toBeNull()
    expect(form.field.value).toBe(TWO_LINES)
    expect(form.language.value).toBe('de')
    expect(listRequests()).toBe(form.lists)
  },
)

test('[web-teacher-students/R10-S14] The backend says there are too many lines', async () => {
  // given
  const form = await submitHeld(TWO_LINES)

  // when
  await form.release(
    problem(400, 'VALIDATION_FAILED', [
      { field: 'students', code: 'TOO_LONG' },
    ]),
  )

  // then
  expect(messages(form.field)).toEqual(['Add up to 30 students at once.'])
  expect(form.field.getAttribute('aria-invalid')).toBe('true')
  expect(document.activeElement).toBe(form.field)
  expect(form.field.value).toBe(TWO_LINES)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(listRequests()).toBe(form.lists)
})

test.each([
  [
    'students[1].name',
    () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'students[1].name', code: 'REQUIRED' },
      ]),
    en.errors.VALIDATION_FAILED,
  ],
  ['CSRF_INVALID', () => problem(403, 'CSRF_INVALID'), en.errors.CSRF_INVALID],
  ['404', () => problem(404, 'NOT_FOUND'), en.errors.NOT_FOUND],
])(
  '[web-teacher-students/R10-S15] Another refusal is a banner: %s',
  async (_, response, text) => {
    // given
    const form = await submitHeld(TWO_LINES)

    // when
    await form.release(response())

    // then
    const alert = within(form.dialog).getByRole('alert')
    expect(alert.textContent).toBe(text)
    expect(document.activeElement).toBe(form.submit)
    expect(form.submit.disabled).toBe(false)
    expect(form.field.value).toBe(TWO_LINES)
    expect(form.field.disabled).toBe(false)
    expect(form.language.value).toBe('de')
    expect(listRequests()).toBe(form.lists)
  },
)

const one = { index: 0, status: 'created', id: '21' }
const other = { index: 1, status: 'created', id: '22' }
const broken = (results: unknown[]) => () => json({ results })

test.each<[string, () => Response | Promise<Response>, string]>([
  [
    'no answer',
    () => Promise.reject(new TypeError('offline')),
    en.errors.generic,
  ],
  ['500', () => problem(500, 'INTERNAL_ERROR'), en.errors.INTERNAL_ERROR],
  [
    'not JSON',
    () => new Response('<html>', { status: 200 }),
    en.errors.generic,
  ],
  ['no results', () => json({}), en.errors.generic],
  ['too few entries', broken([one]), en.errors.generic],
  ['no index', broken([one, { status: 'failed' }]), en.errors.generic],
  ['no status', broken([one, { index: 1, id: '22' }]), en.errors.generic],
  ['no id', broken([one, { index: 1, status: 'created' }]), en.errors.generic],
  ['a repeated index', broken([one, one]), en.errors.generic],
  [
    'an index out of range',
    broken([one, { ...other, index: 2 }]),
    en.errors.generic,
  ],
])(
  '[web-teacher-students/R10-S16] A lost or broken answer reloads the list: %s',
  async (_, response, text) => {
    // given: the answer is lost, but both students were added
    let list = [anna]
    const form = await submitHeld(TWO_LINES, {
      routes: { 'GET teacher/students': () => page(list) },
    })
    list = [anna, student('21', 'Zed One'), student('22', 'Zed Two')]

    // when
    await form.release(response())

    // then
    await screen.findByText('Zed Two')
    await waitFor(() =>
      expect(within(form.dialog).getByRole('alert').textContent).toBe(text),
    )
    expect(document.activeElement).toBe(form.submit)
    expect(form.field.value).toBe(TWO_LINES)
    expect(form.language.value).toBe('de')
    expect(screen.getByRole('dialog', { name: en.students.bulk.title })).toBe(
      form.dialog,
    )
    expect(listRequests()).toBe(form.lists + 1)
    expect(screen.queryByText(en.students.justAdded)).toBeNull()
  },
)

test('[web-teacher-students/R10-S17] The session has ended', async () => {
  // given
  const form = await submitHeld(TWO_LINES)

  // when
  await form.release(problem(401, 'UNAUTHENTICATED'))

  // then
  await screen.findByText(en.login.sessionEnded)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(listRequests()).toBe(form.lists)

  // when
  backend({
    'POST auth/login': () =>
      json({
        id: '1',
        name: 'Tina Teacher',
        email: 'tina@example.com',
        role: 'TEACHER',
        timeZone: 'UTC',
      }),
  })
  fireEvent.change(screen.getByLabelText(en.login.email), {
    target: { value: 'tina@example.com' },
  })
  fireEvent.change(
    screen.getByLabelText(en.login.password, { selector: 'input' }),
    { target: { value: 'a long password' } },
  )
  fireEvent.click(screen.getByRole('button', { name: en.login.submit }))

  // then
  await screen.findByText(anna.name)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByText(en.students.bulk.result.table)).toBeNull()
})

test.each([
  [
    en,
    '3 added, 0 not added',
    'A link is on its way to each address that was added.',
  ],
  [
    ru,
    'Добавлено: 3, не добавлено: 0',
    'Ссылка отправляется на каждый добавленный адрес.',
  ],
])(
  '[web-teacher-students/R10-S3] All added in mail mode',
  async (copy, title, sentence) => {
    // given, when
    const { dialog, heading } = await result(
      answered(mailed('21'), mailed('22'), mailed('23')),
      { lines: `${TWO_LINES}\nCarol c@example.com`, copy },
    )

    // then
    expect(screen.getByRole('dialog', { name: title })).toBe(dialog)
    expect(heading.textContent).toBe(title)
    expect(document.activeElement).toBe(heading)
    expect(described(heading).map((node) => node.textContent)).toEqual([
      sentence,
    ])
    expect(within(dialog).queryByRole('table')).toBeNull()
    expect(within(dialog).queryByRole('textbox')).toBeNull()
    expect(buttonNames(dialog)).toEqual([
      copy.ui.closeDialog,
      copy.students.bulk.result.close,
    ])
    expect(
      within(dialog).getByRole('button', {
        name: copy.students.bulk.result.close,
      }).className,
    ).toMatch(/primary/)
  },
)

test('[web-teacher-students/R10-S4] Response mode shows and keeps no link', async () => {
  // given
  const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
    (method) => vi.spyOn(console, method),
  )
  const kept = () =>
    [
      document.body.innerHTML,
      ...Array.from(document.querySelectorAll('input, textarea'), (field) =>
        String((field as HTMLInputElement).value),
      ),
      JSON.stringify({ ...localStorage, ...sessionStorage }),
      JSON.stringify(logs.flatMap((log) => log.mock.calls)),
    ].join('\n')

  // when
  const { dialog, heading } = await result(answered(linked('21'), linked('22')))

  // then
  expect(described(heading).map((node) => node.textContent)).toEqual([
    'Use “Send invite again” on a row to get the link.',
  ])
  expect(kept()).not.toContain('secret-')

  // when
  fireEvent.click(
    within(dialog).getByRole('button', {
      name: en.students.bulk.result.close,
    }),
  )
  await screen.findByText(anna.name)

  // then
  expect(kept()).not.toContain('secret-')
  expect(screen.queryByDisplayValue(/token=/)).toBeNull()
  // The header row and Anna's: no link row.
  expect(screen.getAllByRole('row')).toHaveLength(2)
})

const THREE_LINES =
  'Anna anna@example.com\n\nBoris boris@example.com\nCarol carol@example.com'

test('[web-teacher-students/R10-S5] Some lines were not added', async () => {
  // given, when
  const { dialog, heading } = await result(
    answered(mailed('21'), refused('EMAIL_TAKEN'), mailed('23')),
    { lines: THREE_LINES },
  )

  // then
  expect(heading.textContent).toBe('2 added, 1 not added')
  expect(document.activeElement).toBe(heading)
  const table = within(dialog).getByRole('table', { name: 'Not added' })
  expect(
    within(table)
      .getAllByRole('columnheader')
      .map((header) => header.textContent),
  ).toEqual(['Line', 'Student'])
  expect(rowsOf(table)).toEqual([
    [
      '3',
      'Boris',
      'boris@example.com',
      'An account with this email already exists.',
    ],
  ])
  expect(buttonNames(dialog).slice(1)).toEqual([
    'Close',
    'Add the failed lines again',
  ])
  const [, close, again] = within(dialog).getAllByRole('button')
  expect(close.className).toMatch(/secondary/)
  expect(again.className).toMatch(/primary/)
})

test('[web-teacher-students/R10-S6] Nothing was added', async () => {
  const { dialog, heading, lists } = await result(
    answered(refused('EMAIL_TAKEN'), refused('STUDENT_EXISTS')),
  )

  expect(heading.textContent).toBe('0 added, 2 not added')
  expect(heading.getAttribute('aria-describedby')).toBeNull()
  expect(within(dialog).queryByText(en.students.bulk.result.mailed)).toBeNull()
  expect(
    within(dialog).queryByText(en.students.bulk.result.response),
  ).toBeNull()
  expect(rowsOf(dialog).map((row) => row[0])).toEqual(['1', '2'])
  expect(buttonNames(dialog).slice(1)).toEqual([
    'Close',
    'Add the failed lines again',
  ])
  expect(listRequests()).toBe(lists + 1)
})

test('[web-teacher-students/R10-S6] Created entries that say neither mode', async () => {
  const { dialog, heading } = await result(
    answered({ status: 'created', id: '21' }, { status: 'created', id: '22' }),
  )

  expect(heading.textContent).toBe('2 added, 0 not added')
  expect(heading.getAttribute('aria-describedby')).toBeNull()
  expect(within(dialog).queryByText(en.students.bulk.result.mailed)).toBeNull()
  expect(
    within(dialog).queryByText(en.students.bulk.result.response),
  ).toBeNull()
  expect(within(dialog).queryByRole('table')).toBeNull()
})

const CODES = [
  refused('EMAIL_TAKEN'),
  refused('ALREADY_ENROLLED'),
  refused('STUDENT_EXISTS'),
  refused('EMAIL_NOT_DELIVERABLE'),
  refused('VALIDATION_FAILED', 'name'),
  refused('VALIDATION_FAILED', 'email'),
  refused('VALIDATION_FAILED', 'name', 'email'),
  refused('VALIDATION_FAILED'),
  refused('RATE_LIMITED'),
  refused('STUDENT_LIMIT_REACHED'),
  refused('INTERNAL_ERROR'),
  refused('SOMETHING_NEW'),
]

test.each([
  [
    en,
    [
      'The name is not valid.',
      'The email address is not valid.',
      'The name is not valid. The email address is not valid.',
      'Could not be added.',
      'The mail limit is reached. Try again in an hour.',
      'Could not be added.',
    ],
  ],
  [
    ru,
    [
      'Имя недопустимо.',
      'Адрес электронной почты недопустим.',
      'Имя недопустимо. Адрес электронной почты недопустим.',
      'Не удалось добавить.',
      'Достигнут лимит писем. Попробуйте через час.',
      'Не удалось добавить.',
    ],
  ],
])(
  '[web-teacher-students/R10-S7] Each code has its reason',
  async (copy, [name, email, both, other, limited, last]) => {
    const { dialog } = await result(answered(...CODES), {
      lines: valid(CODES.length).join('\n'),
      copy,
    })

    expect(rowsOf(dialog).map((row) => row.at(-1))).toEqual([
      copy.errors.EMAIL_TAKEN,
      copy.errors.ALREADY_ENROLLED,
      copy.errors.STUDENT_EXISTS,
      copy.errors.EMAIL_NOT_DELIVERABLE,
      name,
      email,
      both,
      other,
      limited,
      last,
      last,
      last,
    ])
  },
)

test('[web-teacher-students/R10-S8] Add the failed lines again', async () => {
  // given
  const form = await submitHeld('')
  const lines = [
    'Anna anna@example.com',
    'Boris <boris@example.com>',
    'Carol carol@example.com',
    'dina@example.com;  Dina Roe ',
  ]
  fireEvent.change(form.field, { target: { value: lines.join('\n') } })
  fireEvent.change(form.zone, { target: { value: 'Europe/Berlin' } })
  fireEvent.click(form.submit)
  await form.release(
    answered(
      mailed('21'),
      refused('EMAIL_TAKEN'),
      mailed('23'),
      refused('RATE_LIMITED'),
    ),
  )

  // when
  fireEvent.click(
    within(form.dialog).getByRole('button', {
      name: en.students.bulk.result.retry,
    }),
  )

  // then
  expect(screen.getByRole('dialog', { name: en.students.bulk.title })).toBe(
    form.dialog,
  )
  const field = within(form.dialog).getByRole<HTMLTextAreaElement>('textbox', {
    name: en.students.bulk.lines,
  })
  expect(field.value).toBe(`${lines[1]}\n${lines[3]}`)
  expect(document.activeElement).toBe(field)
  expect(
    within(form.dialog).getByRole<HTMLSelectElement>('combobox', {
      name: en.students.create.timeZone,
    }).value,
  ).toBe('Europe/Berlin')
  const language = within(form.dialog).getByRole<HTMLSelectElement>(
    'combobox',
    { name: en.students.create.nativeLanguage },
  )
  expect(language.value).toBe('de')
  expect(
    form.dialog.querySelector('h2')!.getAttribute('aria-describedby'),
  ).toBeNull()
  expect(sent()).toHaveLength(1)

  // when
  fireEvent.click(
    within(form.dialog).getByRole('button', { name: en.students.bulk.submit }),
  )
  await form.release(answered(mailed('22'), refused('EMAIL_TAKEN')))

  // then
  expect(sent()).toHaveLength(2)
  expect(sent()[1]).toEqual({
    timeZone: 'Europe/Berlin',
    nativeLanguage: 'de',
    students: [
      { name: 'Boris', email: 'boris@example.com' },
      { name: 'Dina Roe', email: 'dina@example.com' },
    ],
  })
  expect(rowsOf(form.dialog).map((row) => row.slice(0, 2))).toEqual([
    ['2', 'Dina Roe'],
  ])
})

test.each(['Close', 'Escape', 'the close button'])(
  '[web-teacher-students/R10-S18] Closing the result with %s',
  async (way) => {
    // given
    const form = await result(answered(mailed('21'), refused('EMAIL_TAKEN')))
    const before = fetchMock.mock.calls.length

    // when
    if (way === 'Escape') {
      fireEvent(form.dialog, new Event('cancel', { cancelable: true }))
    } else {
      fireEvent.click(
        within(form.dialog).getByRole('button', {
          name:
            way === 'Close' ? en.students.bulk.result.close : en.ui.closeDialog,
        }),
      )
    }

    // then
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(fetchMock.mock.calls.length).toBe(before)
    expect(document.activeElement).toBe(form.button)

    // when
    const again = await openDialog()

    // then
    expect(again.field.value).toBe('')
    expect(again.language.value).toBe('')
    expect(within(again.dialog).queryByRole('table')).toBeNull()
  },
)

test('[web-teacher-students/R9-S17] The texts exist in both languages', async () => {
  // given the resources as shipped
  const read = (name: string) =>
    leaves(
      JSON.parse(
        readFileSync(`${import.meta.dirname}/../i18n/${name}.json`, 'utf8'),
      ),
    ).filter(([key]) => key.startsWith('students.bulk.'))
  const rawRu = read('ru')
  expect(rawRu.map(([key]) => key)).toEqual(read('en').map(([key]) => key))
  expect(
    rawRu.filter(([key, text]) =>
      // The hint's example holds text as the teacher types it.
      /(?<![\p{L}\p{N}_-])\p{Script=Cyrillic} /u.test(
        key === 'students.bulk.hint' ? text.split(':')[0] : text,
      ),
    ),
  ).toEqual([])

  // when the dialog, a message and the result are shown in Russian
  const lines = 'Anna'
  const form = await submitHeld(lines, { copy: ru })

  // then
  expect(messages(form.field)).toEqual([
    'Строка 1: нет адреса электронной почты. «Anna»',
  ])
  expect(within(form.dialog).getByText(ru.students.bulk.hint)).toBeTruthy()
  fireEvent.change(form.field, { target: { value: TWO_LINES } })
  fireEvent.click(form.submit)
  await form.release(answered(linked('21'), refused('EMAIL_TAKEN')))
  const shown = ru.students.bulk.result
  expect(
    screen.getByRole('dialog', { name: 'Добавлено: 1, не добавлено: 1' }),
  ).toBe(form.dialog)
  expect(within(form.dialog).getByText(shown.response)).toBeTruthy()
  const table = within(form.dialog).getByRole('table', { name: shown.table })
  expect(
    within(table)
      .getAllByRole('columnheader')
      .map((header) => header.textContent),
  ).toEqual([shown.line, shown.student])
  expect(buttonNames(form.dialog).slice(1)).toEqual([shown.close, shown.retry])
})

const page = (items: unknown[]) => json({ items, total: items.length })

const student = (id: string, name: string) => ({
  ...anna,
  id,
  name,
  email: `${id}@example.com`,
})

const carl = student('11', 'Carl')
const zoe = student('21', 'Zoe')
const bob = student('23', 'Bob')

// A list the test can change, answered again at every load, and the bulk answers in turn.
function listWorld(
  items: (typeof anna)[],
  routes: Record<string, Handler> = {},
) {
  const world = {
    list: items,
    answers: [] as Response[],
    added: [] as (typeof anna)[],
  }
  const removal = (id: string) => () => {
    world.list = world.list.filter((item) => item.id !== id)
    return new Response(null, { status: 204 })
  }
  backend({
    'GET teacher/students': () => page(world.list),
    'POST teacher/students/bulk': () => world.answers.shift()!,
    'POST teacher/students': () => {
      const next = world.added.shift()!
      world.list = [...world.list, next]
      return json({ id: next.id, mailedTo: next.email }, 201)
    },
    'DELETE teacher/students/11': removal('11'),
    'DELETE teacher/students/21': removal('21'),
    ...routes,
  })
  return world
}

const pageRows = () =>
  within(screen.getByRole('table', { name: en.students.table }))
    .getAllByRole('row')
    .slice(1)

const nameIn = (row: HTMLElement) =>
  row.querySelector('td > div > span')?.textContent

// The listed students in order, "*" after a name badged "Just added".
const listedNames = () =>
  pageRows()
    .filter((row) =>
      within(row).queryByRole('button', {
        name: new RegExp(`^${en.students.remove.action}:`),
      }),
    )
    .map((row) =>
      within(row).queryByText(en.students.justAdded)
        ? `${nameIn(row)}*`
        : nameIn(row),
    )

const expectListed = (names: string[]) =>
  waitFor(() => expect(listedNames()).toEqual(names))

const rowAction = (template: string, name: string) =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: template.replace('{{name}}', name),
  })

const removedMessage = (name: string) =>
  en.students.remove.done.replace('{{name}}', name)

async function remove(name: string) {
  fireEvent.click(rowAction(en.students.remove.actionFor, name))
  fireEvent.click(
    screen.getByRole('button', { name: en.students.remove.confirm }),
  )
  await screen.findByText(removedMessage(name))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

// A whole bulk add: the dialog, two lines, the answer and "Close".
async function addSeveral() {
  const form = await openDialog()
  fireEvent.change(form.field, { target: { value: TWO_LINES } })
  await choose(form.language)
  fireEvent.click(form.submit)
  fireEvent.click(
    await within(form.dialog).findByRole('button', {
      name: en.students.bulk.result.close,
    }),
  )
}

// A whole single add.
async function addOne() {
  fireEvent.click(screen.getByRole('button', { name: en.students.add }))
  const dialog = screen.getByRole('dialog')
  const fields = en.students.create
  fireEvent.change(within(dialog).getByRole('textbox', { name: fields.name }), {
    target: { value: 'New Student' },
  })
  fireEvent.change(
    within(dialog).getByRole('textbox', { name: fields.email }),
    { target: { value: 'new@example.com' } },
  )
  await choose(
    within(dialog).getByRole<HTMLSelectElement>('combobox', {
      name: fields.nativeLanguage,
    }),
  )
  fireEvent.click(within(dialog).getByRole('button', { name: fields.submit }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

test('[web-teacher-students/R10-S6] Nothing added keeps the badges and the removal message', async () => {
  // given two just added students and a removal message
  const world = listWorld([anna, carl])
  open()
  await screen.findByText(anna.name)
  world.answers.push(answered(mailed('21'), mailed('23')))
  // the list read after the add already holds the two
  world.list = [anna, bob, carl, zoe]
  await addSeveral()
  await remove('Carl')
  await expectListed(['Zoe*', 'Bob*', anna.name])
  world.answers.push(
    answered(refused('EMAIL_TAKEN'), refused('STUDENT_EXISTS')),
  )
  const lists = listRequests()

  // when
  await addSeveral()

  // then
  expect(listRequests()).toBe(lists + 1)
  await expectListed(['Zoe*', 'Bob*', anna.name])
  expect(screen.getByText(removedMessage('Carl'))).toBeTruthy()
})

test('[web-teacher-students/R10-S9] The added students are first in paste order', async () => {
  // given a list sorted by name
  let list = [anna, carl]
  const form = await submitHeld(
    'Zoe zoe@example.com\nMia mia@example.com\nBob bob@example.com',
    { routes: { 'GET teacher/students': () => page(list) } },
  )
  list = [anna, bob, carl, zoe]

  // when
  await form.release(
    answered(mailed('21'), refused('EMAIL_TAKEN'), mailed('23')),
  )

  // then
  expect(listRequests()).toBe(form.lists + 1)
  await expectListed(['Zoe*', 'Bob*', anna.name, 'Carl'])
  expect(screen.getByText('4')).toBeTruthy()
  expect(pageRows()).toHaveLength(4)

  // when the page is loaded again
  cleanup()
  open()

  // then
  await screen.findByText(anna.name)
  expect(listedNames()).toEqual([anna.name, 'Bob', 'Carl', 'Zoe'])
})

test('[web-teacher-students/R10-S10] The latest add keeps the badge', async () => {
  // given a student added with "Add student"
  const world = listWorld([anna])
  open()
  await screen.findByText(anna.name)
  world.added.push(student('30', 'Yuri'))
  await addOne()
  await expectListed(['Yuri*', anna.name])

  // when a bulk add creates two others
  world.answers.push(answered(mailed('21'), mailed('23')))
  world.list = [...world.list, zoe, bob]
  await addSeveral()

  // then
  await expectListed(['Zoe*', 'Bob*', anna.name, 'Yuri'])

  // when a bulk answer has nobody
  world.answers.push(answered(refused('EMAIL_TAKEN'), refused('EMAIL_TAKEN')))
  const lists = listRequests()
  await addSeveral()

  // then
  await waitFor(() => expect(listRequests()).toBe(lists + 1))
  await expectListed(['Zoe*', 'Bob*', anna.name, 'Yuri'])

  // when "Add student" adds one more
  world.added.push(student('31', 'Nina'))
  await addOne()

  // then
  await expectListed(['Nina*', anna.name, 'Yuri', 'Zoe', 'Bob'])
})

test('[web-teacher-students/R10-S10] Removing one bulk-added student leaves the other', async () => {
  // given
  const world = listWorld([anna])
  open()
  await screen.findByText(anna.name)
  world.answers.push(answered(mailed('21'), mailed('23')))
  world.list = [anna, bob, zoe]
  await addSeveral()
  await expectListed(['Zoe*', 'Bob*', anna.name])

  // when
  await remove('Zoe')

  // then
  await expectListed(['Bob*', anna.name])
})

const ANNA_LINK = 'https://x.test/set#token=anna'

test.each(
  (['link box', 'notice'] as const).flatMap((box) =>
    (['removal message', 'link alert'] as const).map(
      (message) => [box, message] as const,
    ),
  ),
)(
  '[web-teacher-students/R10-S11] Earlier boxes stay and messages go: %s, %s',
  async (box, message) => {
    // given the box of Anna and a message
    const world = listWorld([anna, carl], {
      'POST teacher/students/10/reset-link': () =>
        box === 'link box'
          ? json({ link: ANNA_LINK }, 201)
          : json({ mailedTo: anna.email }, 202),
      'POST teacher/students/11/reset-link': () => problem(404, 'NOT_FOUND'),
    })
    open()
    await screen.findByText(anna.name)
    const shownBox = (row: HTMLElement) =>
      box === 'link box'
        ? within(row).queryByDisplayValue(ANNA_LINK)
        : within(row).queryByText(
            en.mailedLink.text.replace('{{email}}', anna.email),
          )
    const afterAnna = () => {
      const rows = pageRows()
      return rows[rows.findIndex((row) => nameIn(row) === anna.name) + 1]
    }
    fireEvent.click(rowAction(en.students.resetLink.aria, anna.name))
    await waitFor(() => expect(shownBox(afterAnna())).toBeTruthy())
    await waitFor(() =>
      expect(rowAction(en.students.remove.actionFor, 'Carl').disabled).toBe(
        false,
      ),
    )
    let text: string
    if (message === 'removal message') {
      text = removedMessage('Carl')
      await remove('Carl')
    } else {
      text = en.errors.NOT_FOUND
      fireEvent.click(rowAction(en.students.resetLink.aria, 'Carl'))
      await screen.findByText(text)
    }
    world.answers.push(answered(mailed('21'), refused('EMAIL_TAKEN')))
    world.list = [...world.list, zoe]

    // when
    await addSeveral()

    // then
    await waitFor(() => expect(listedNames()[0]).toBe('Zoe*'))
    expect(shownBox(afterAnna())).toBeTruthy()
    expect(screen.queryByText(text)).toBeNull()
  },
)

test('[web-teacher-students/R10-S12] The list fails to load after the answer', async () => {
  // given
  let list = [anna]
  let failing = false
  const form = await submitHeld(TWO_LINES, {
    routes: {
      'GET teacher/students': () =>
        failing ? problem(500, 'INTERNAL_ERROR') : page(list),
    },
  })
  failing = true

  // when
  await form.release(answered(mailed('21'), mailed('23')))

  // then: the result shows all the same
  expect(
    screen.getByRole('dialog', { name: '2 added, 0 not added' }),
  ).toBeTruthy()

  // when
  fireEvent.click(
    within(form.dialog).getByRole('button', {
      name: en.students.bulk.result.close,
    }),
  )

  // then
  await screen.findByText(en.students.loadFailed)
  expect(listedNames()).toEqual([anna.name])

  // when
  failing = false
  list = [anna, bob, zoe]
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))

  // then
  await expectListed(['Zoe*', 'Bob*', anna.name])
  expect(screen.queryByText(en.students.loadFailed)).toBeNull()
})
