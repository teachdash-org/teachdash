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
import '../i18n'
import { App } from '../App'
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
