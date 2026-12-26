import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import {
  BrowserRouter,
  MemoryRouter,
  useLocation,
  useNavigate,
  useNavigationType,
  type NavigateFunction,
} from 'react-router'
import { useLayoutEffect } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import i18n from '../i18n'
import { App } from '../App'
import { apiRequest } from '../api/client'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import buttonStyles from '../ui/Button.module.css'
import iconStyles from '../ui/icons.module.css'
import linkStyles from '../ui/TextLink.module.css'
import badgeStyles from '../ui/StatusBadge.module.css'
import { readFileSync } from 'node:fs'
import { waitForFocus } from '../test-focus'
import { expectLanguageRetry, languageRequests } from '../test-language-retry'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function jsonPage(items: unknown[]) {
  return json({ items, total: items.length })
}

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

const admin = {
  id: '1',
  name: 'Ada Admin',
  email: 'admin@example.com',
  role: 'ADMIN',
  timeZone: 'UTC',
}

function teacher(over: Record<string, unknown> = {}) {
  return {
    id: '10',
    name: 'Anna Smith',
    email: 'anna@example.com',
    role: 'TEACHER',
    timeZone: 'Europe/Berlin',
    active: true,
    hasPassword: true,
    ...over,
  }
}

type Handler = () => Response | Promise<Response>

function languagesResponse(codes = ['de', 'en', 'ru']) {
  return json(codes.map((code) => ({ code, content: false })))
}

// Answers /api/me as the admin, the teachers list from `list` and create from `create`.
function backend(handlers: {
  list: Handler
  create?: Handler
  languages?: Handler
}) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    if (url.endsWith('/api/me')) {
      return Promise.resolve(json(admin))
    }
    if (url.endsWith('/api/languages')) {
      return Promise.resolve(handlers.languages?.() ?? languagesResponse())
    }
    if (url.split('?')[0].endsWith('/api/admin/teachers')) {
      const handler = method === 'POST' ? handlers.create : handlers.list
      return Promise.resolve(handler?.() ?? problem(500, 'INTERNAL_ERROR'))
    }
    return Promise.resolve(problem(404, 'NOT_FOUND'))
  })
}

function calls(method: string) {
  return fetchMock.mock.calls.filter((call: unknown[]) => {
    const init = call[1] as RequestInit | undefined
    return (
      String(call[0]).split('?')[0].endsWith('/api/admin/teachers') &&
      (init?.method ?? 'GET') === method
    )
  })
}

function open() {
  return render(
    <MemoryRouter initialEntries={['/admin']}>
      <App />
    </MemoryRouter>,
  )
}

function field(label: string) {
  return screen.findByLabelText<HTMLInputElement>(label)
}

function addButton() {
  return screen.findByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.add,
  })
}

async function openDialog() {
  fireEvent.click(await addButton())
  return screen.findByRole('dialog')
}

function languageSelect() {
  return screen.getByLabelText<HTMLSelectElement>(
    en.adminTeachers.create.nativeLanguage,
  )
}

function languageOptions() {
  return within(languageSelect())
    .getAllByRole('option')
    .filter((option) => !(option as HTMLOptionElement).hidden)
    .map((option) => option.textContent)
}

async function fillForm(name: string, email: string, language = 'de') {
  await openDialog()
  fireEvent.change(await field(en.adminTeachers.create.name), {
    target: { value: name },
  })
  fireEvent.change(screen.getByLabelText(en.adminTeachers.create.email), {
    target: { value: email },
  })
  if (language !== '') {
    await screen.findByRole('option', { name: 'German' })
    fireEvent.change(languageSelect(), { target: { value: language } })
  }
}

function sentBody() {
  return JSON.parse(
    (calls('POST')[0][1] as RequestInit).body as string,
  ) as Record<string, unknown>
}

function submitButton() {
  return screen.getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.create.submit,
  })
}

// While the create request runs, the submit button is named by its busy label.
function busySubmitButton() {
  return screen.getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.create.submitting,
  })
}

function expectBadge(label: HTMLElement, tone: string, iconPath: string) {
  const badge = label.parentElement!
  expect(badge.classList.contains(tone)).toBe(true)
  const icon = badge.querySelector('svg')
  expect(icon?.getAttribute('aria-hidden')).toBe('true')
  expect(icon?.getAttribute('focusable')).toBe('false')
  expect(icon?.classList.contains(iconStyles.small)).toBe(true)
  expect(icon?.querySelector('path')?.getAttribute('d')).toBe(iconPath)
}

function pageHeader() {
  const main = screen.getByRole('main')
  return within(main.firstElementChild as HTMLElement)
}

function teacherRows() {
  const table = screen.getByRole('table', { name: en.rail.teachers })
  const rows = table.querySelectorAll<HTMLTableRowElement>('tbody > tr')
  return Array.from(rows).filter((row) => row.cells.length === 4)
}

function teacherRowFor(name: string) {
  const row = screen.getByText(name, { exact: true }).closest('tr')
  expect(row).toBeInstanceOf(HTMLTableRowElement)
  return row as HTMLTableRowElement
}

function followAfter(row: HTMLTableRowElement) {
  const follow = row.nextElementSibling
  expect(follow).toBeInstanceOf(HTMLTableRowElement)
  const cell = within(follow as HTMLElement).getByRole('cell')
  expect(cell.getAttribute('colspan')).toBe('4')
  expect(cell.getAttribute('aria-colspan')).toBe('4')
  return within(follow as HTMLElement)
}

test('[web-admin-teachers/R1-S1] Each teacher is shown with their status', async () => {
  // given
  backend({
    list: () =>
      jsonPage([
        teacher({ id: '1', name: 'Anna Smith' }),
        teacher({
          id: '2',
          name: 'Boris Brown',
          email: 'boris@example.com',
          timeZone: 'UTC',
          hasPassword: false,
        }),
        teacher({
          id: '3',
          name: 'Clara Cole',
          email: 'clara@example.com',
          timeZone: 'Asia/Tokyo',
          active: false,
        }),
      ]),
  })

  // when
  open()

  // then
  const table = await screen.findByRole('table', { name: en.rail.teachers })
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(pageHeader().getByText('3', { exact: true })).toBeTruthy()
  const headers = within(table).getAllByRole('columnheader')
  expect(headers.map((header) => header.textContent)).toEqual(
    Object.values(en.adminTeachers.columns),
  )
  const scopes = headers.map((header) => header.getAttribute('scope'))
  expect(scopes).toEqual(['col', 'col', 'col', 'col'])
  const rows = teacherRows()
  expect(rows).toHaveLength(3)
  const expected = [
    {
      details: [
        'Anna Smith',
        'anna@example.com',
        /^Central European Time \(UTC\+0[12]:00\)$/,
        'Europe/Berlin',
      ],
      label: en.adminTeachers.status.ACTIVE,
      tone: badgeStyles.success,
      path: 'M7 10.2l2 2 4-4.4',
    },
    {
      details: ['Boris Brown', 'boris@example.com', 'UTC+00:00', 'UTC'],
      label: en.adminTeachers.status.WAITING,
      tone: badgeStyles.neutral,
      path: 'M10 6v4l2.5 2',
    },
    {
      details: [
        'Clara Cole',
        'clara@example.com',
        'Japan Standard Time (UTC+09:00)',
        'Asia/Tokyo',
      ],
      label: en.adminTeachers.status.DEACTIVATED,
      tone: badgeStyles.neutral,
      path: 'M5 15L15 5',
    },
  ]
  expected.forEach(({ details, label, tone, path }, index) => {
    const row = within(rows[index])
    details.forEach((part) => {
      expect(row.getByText(part)).toBeTruthy()
    })
    expectBadge(row.getByText(label), tone, path)
  })

  // and each name is a link to the teacher's page, named by the name, first in the row's tab order
  const ids = ['1', '2', '3']
  const names = ['Anna Smith', 'Boris Brown', 'Clara Cole']
  rows.forEach((row, index) => {
    const link = within(row).getByRole('link', { name: names[index] })
    expect(link.getAttribute('href')).toBe(`/admin/teachers/${ids[index]}`)
    expect(link.classList.contains(linkStyles.link)).toBe(true)
    expect(row.querySelector('a, button')).toBe(link)
    // before the row's badge too, and the rest of the row is unchanged: no other link,
    // and the other cells hold plain text and the action buttons
    const badge = within(row).getByText(expected[index].label)
    expect(
      link.compareDocumentPosition(badge) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(row.cells).toHaveLength(4)
    expect(row.querySelectorAll('a')).toHaveLength(1)
    expect(row.cells[1].querySelector('button')).toBeNull()
    expect(row.cells[2].querySelector('button')).toBeNull()
  })

  // and the UI text comes from the translation resources: it follows the UI language
  try {
    await act(() => i18n.changeLanguage('ru'))
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual(Object.values(ru.adminTeachers.columns))
    Object.values(ru.adminTeachers.status).forEach((status) => {
      expect(within(table).getByText(status)).toBeTruthy()
    })
  } finally {
    await act(() => i18n.changeLanguage('en'))
  }
})

test('[web-admin-teachers/R1-S2] No teachers yet', async () => {
  // given
  backend({ list: () => jsonPage([]) })

  // when
  open()

  // then
  expect(await screen.findByText(en.adminTeachers.empty)).toBeTruthy()
  const add = await addButton()
  expect(add.classList.contains(buttonStyles.primary)).toBe(true)
  expect(pageHeader().getByText('0', { exact: true })).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.getByRole('search')).toBeTruthy()
  expect(
    screen.queryByRole('navigation', { name: en.adminTeachers.pager.label }),
  ).toBeNull()
})

test('[web-admin-teachers/R1-S3] List fails to load', async () => {
  // given
  let attempt = 0
  backend({
    list: () =>
      attempt++ === 0 ? problem(500, 'INTERNAL_ERROR') : jsonPage([teacher()]),
  })

  // when
  open()

  // then
  const alert = await screen.findByRole('alert')
  const retry = screen.getByRole('button', { name: en.ui.tryAgain })
  expect(alert.textContent).toBe(en.errors.INTERNAL_ERROR)
  expect(alert.contains(retry)).toBe(false)
  expect(retry.classList.contains(buttonStyles.secondary)).toBe(true)
  expect((await addButton()).disabled).toBe(false)
  expect(pageHeader().queryByText(/^\d+$/)).toBeNull()
  expect(screen.getByRole('search')).toBeTruthy()
  fireEvent.click(retry)
  expect(await screen.findByText('Anna Smith')).toBeTruthy()
  expect(screen.queryByText(en.errors.INTERNAL_ERROR)).toBeNull()
  expect(document.activeElement).toBe(searchBox())
  cleanup()
  fetchMock.mockReset()

  // a retry is pending, fails again, then succeeds; a moved focus is kept
  for (const moved of [false, true]) {
    let list: Handler = () => problem(500, 'INTERNAL_ERROR')
    backend({ list: () => list() })
    open()
    const button = await screen.findByRole<HTMLButtonElement>('button', {
      name: en.ui.tryAgain,
    })
    let release!: (response: Response) => void
    const hold = () =>
      new Promise<Response>((resolve) => {
        release = resolve
      })
    for (const fails of [true, false]) {
      list = hold
      const sent = calls('GET').length
      button.focus()
      fireEvent.click(button)
      await waitFor(() =>
        expect(button.getAttribute('aria-disabled')).toBe('true'),
      )
      expect(button.disabled).toBe(false)
      expect(screen.getByRole('alert').textContent).toBe(
        en.errors.INTERNAL_ERROR,
      )
      expect(screen.queryByText(en.ui.loading)).toBeNull()
      fireEvent.click(button)
      expect(calls('GET')).toHaveLength(sent + 1)
      expect(document.activeElement).toBe(button)
      if (moved && !fails) {
        ;(await addButton()).focus()
      }
      await act(async () =>
        release(fails ? problem(500, 'INTERNAL_ERROR') : jsonPage([teacher()])),
      )
      if (fails) {
        expect(button.getAttribute('aria-disabled')).toBeNull()
        expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBe(
          button,
        )
        expect(document.activeElement).toBe(button)
      }
    }
    expect(await screen.findByText('Anna Smith')).toBeTruthy()
    expect(document.activeElement).toBe(moved ? await addButton() : searchBox())
    cleanup()
    fetchMock.mockReset()
  }
})

test.each([true, false])(
  '[web-admin-teachers/R1-S6] Loading the teacher list before an empty response (%s)',
  async (empty) => {
    // given a held teacher response
    let resolveList!: (response: Response) => void
    const listResponse = new Promise<Response>((resolve) => {
      resolveList = resolve
    })
    backend({ list: () => listResponse })

    // when the admin opens the page
    open()

    // then plain loading text appears alongside the available Add teacher action
    const add = await addButton()
    const main = within(screen.getByRole('main'))
    const loading = main.getByText(en.ui.loading)
    expect(loading.tagName).toBe('P')
    expect(loading.closest('[role="status"], [role="alert"]')).toBeNull()
    expect(add.disabled).toBe(false)
    expect(pageHeader().queryByText(/^\d+$/)).toBeNull()
    expect(main.queryByText(en.adminTeachers.empty)).toBeNull()
    expect(main.getByRole('search')).toBeTruthy()
    expect(
      main.queryByRole('navigation', { name: en.adminTeachers.pager.label }),
    ).toBeNull()
    resolveList(jsonPage(empty ? [] : [teacher()]))
    if (empty) {
      expect(await main.findByText(en.adminTeachers.empty)).toBeTruthy()
    } else {
      expect(await main.findByText('Anna Smith')).toBeTruthy()
      expect(main.queryByText(en.adminTeachers.empty)).toBeNull()
    }
    expect(main.queryByText(en.ui.loading)).toBeNull()
  },
)

test('[web-admin-teachers/R1-S7] The new teacher has a neutral badge', async () => {
  // given a teacher will appear in the list after creation
  let created = false
  backend({
    list: () => jsonPage(created ? [teacher({ hasPassword: false })] : []),
    create: () => {
      created = true
      return json({ id: '10', setPasswordLink: 'https://x.test/s#t=1' }, 201)
    },
  })
  open()
  await fillForm('Anna Smith', 'anna@example.com')

  // when the admin submits the form
  fireEvent.click(submitButton())
  const row = await rowOf('Anna Smith')

  // then Just added uses the neutral check badge next to the teacher's name
  const [nameCell, statusCell] = row.getAllByRole('cell')
  const justAdded = within(nameCell).getByText(en.adminTeachers.justAdded)
  expectBadge(justAdded, badgeStyles.neutral, 'M4.5 10.5l3.5 3.5 7.5-8')
  expect(justAdded.parentElement?.parentElement).toBe(
    // the name is a link inside the name span
    within(nameCell).getByText('Anna Smith').parentElement?.parentElement,
  )
  expect(
    within(statusCell).getByText(en.adminTeachers.status.WAITING),
  ).toBeTruthy()
})

test('[web-admin-teachers/R2-S2] The time zone of the browser is preselected', async () => {
  // given
  const real = Intl.DateTimeFormat
  vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(((
    ...args: ConstructorParameters<typeof Intl.DateTimeFormat>
  ) => {
    const format = new real(...args)
    return {
      resolvedOptions: () => ({
        ...format.resolvedOptions(),
        timeZone: 'Europe/Moscow',
      }),
    }
  }) as unknown as typeof Intl.DateTimeFormat)
  backend({ list: () => jsonPage([]) })

  // when
  open()

  // then
  await openDialog()
  const select = await screen.findByLabelText<HTMLSelectElement>(
    en.adminTeachers.create.timeZone,
  )
  expect(select.value).toBe('Europe/Moscow')
  const options = within(select)
    .getAllByRole('option')
    .map((option) => option.textContent)
  // each option's text ends with the zone's id, after its name and offset
  expect(options).toContainEqual(expect.stringMatching(/(^|, )UTC$/))
  expect(options).toContainEqual(expect.stringMatching(/(^|, )Europe\/Moscow$/))
  const ids = within(select)
    .getAllByRole<HTMLOptionElement>('option')
    .map((option) => option.value)
  const offered = new Set([...Intl.supportedValuesOf('timeZone'), 'UTC'])
  expect(ids.filter((id) => !offered.has(id))).toEqual([])
  expect(ids).toHaveLength(offered.size)
})

test('[web-admin-teachers/R2-S3] Email already in use', async () => {
  // given
  backend({
    list: () => jsonPage([]),
    create: () => problem(409, 'EMAIL_TAKEN'),
  })
  open()
  await fillForm('Anna Smith', 'anna@example.com')
  fireEvent.change(screen.getByLabelText(en.adminTeachers.create.timeZone), {
    target: { value: 'UTC' },
  })

  // when
  fireEvent.click(submitButton())

  // then
  expect(await screen.findByText(en.errors.EMAIL_TAKEN)).toBeTruthy()
  expect(
    screen.getByLabelText<HTMLInputElement>(en.adminTeachers.create.name).value,
  ).toBe('Anna Smith')
  expect(
    screen.getByLabelText<HTMLInputElement>(en.adminTeachers.create.email)
      .value,
  ).toBe('anna@example.com')
  expect(
    screen.getByLabelText<HTMLSelectElement>(en.adminTeachers.create.timeZone)
      .value,
  ).toBe('UTC')
  expect(languageSelect().value).toBe('de')
})

test('[web-admin-teachers/R2-S4] Backend rejects the fields', async () => {
  // given
  backend({
    list: () => jsonPage([]),
    create: () => problem(400, 'VALIDATION_FAILED'),
  })
  open()
  await fillForm('Anna Smith', 'anna@example.com')

  // when
  fireEvent.click(submitButton())

  // then
  expect(
    await screen.findByText(en.adminTeachers.create.validationFailed),
  ).toBeTruthy()
  expect(en.adminTeachers.create.validationFailed).toMatch(/time zone/i)
  expect(en.adminTeachers.create.validationFailed).toMatch(/language/i)
  expect(
    screen.getByLabelText<HTMLInputElement>(en.adminTeachers.create.name).value,
  ).toBe('Anna Smith')
  expect(
    screen.getByLabelText<HTMLInputElement>(en.adminTeachers.create.email)
      .value,
  ).toBe('anna@example.com')
  expect(languageSelect().value).toBe('de')
})

test('[web-admin-teachers/R2-S5] The form is not sent twice', async () => {
  // given
  backend({
    list: () => jsonPage([]),
    create: () => new Promise<Response>(() => {}),
  })
  open()
  await fillForm('Anna Smith', 'anna@example.com')

  // when
  const form = submitButton().closest('form')!
  fireEvent.submit(form)
  await waitFor(() => expect(busySubmitButton().disabled).toBe(true))
  fireEvent.submit(form)
  fireEvent.click(busySubmitButton())

  // then
  expect(calls('POST')).toHaveLength(1)
  expect(busySubmitButton().getAttribute('aria-busy')).toBe('true')
  expect(
    screen.getByRole<HTMLButtonElement>('button', {
      name: en.adminTeachers.create.cancel,
    }).disabled,
  ).toBe(true)
  for (const label of [
    en.adminTeachers.create.name,
    en.adminTeachers.create.email,
    en.adminTeachers.create.nativeLanguage,
    en.timeZone.search,
  ]) {
    expect(screen.getByLabelText<HTMLInputElement>(label).disabled).toBe(true)
  }
  expect(
    screen.getByRole<HTMLSelectElement>('combobox', {
      name: en.adminTeachers.create.timeZone,
    }).disabled,
  ).toBe(true)
})

test('[web-admin-teachers/R2-S6] Network failure on create', async () => {
  // given
  backend({
    list: () => jsonPage([]),
    create: () => {
      throw new TypeError('Failed to fetch')
    },
  })
  open()
  await fillForm('Anna Smith', 'anna@example.com')

  // when
  const form = submitButton().closest('form')!
  // no control has the focus, as after a click in a browser that does not focus a button
  ;(document.activeElement as HTMLElement).blur()
  fireEvent.click(submitButton())

  // then
  expect((await within(form).findByRole('alert')).textContent).toBe(
    en.errors.generic,
  )
  expect(
    screen.getByLabelText<HTMLInputElement>(en.adminTeachers.create.name).value,
  ).toBe('Anna Smith')
  expect(
    screen.getByLabelText<HTMLInputElement>(en.adminTeachers.create.email)
      .value,
  ).toBe('anna@example.com')
  expect(languageSelect().value).toBe('de')
  expect(submitButton().disabled).toBe(false)
  // and focus is on the submit button, not on Name
  await waitFor(() => expect(document.activeElement).toBe(submitButton()))
})

test.each([
  ['no total', { items: [teacher()] }],
  ['total as a string', { items: [teacher()], total: '5' }],
  ['a null item', { items: [null], total: 1 }],
  ...(
    ['id', 'name', 'email', 'timeZone', 'active', 'hasPassword'] as const
  ).flatMap((key): [string, unknown][] => [
    [
      `an item without ${key}`,
      { items: [teacher({ [key]: undefined })], total: 1 },
    ],
    [
      `an item with a wrong ${key}`,
      { items: [teacher({ [key]: [] })], total: 1 },
    ],
  ]),
])(
  '[web-admin-teachers/R1-S13] A malformed answer is a load error (%s)',
  async (_name, body) => {
    // given the first answer is malformed and the next one is well formed
    let attempt = 0
    listBackend(() => (attempt++ === 0 ? json(body) : jsonPage([teacher()])))

    // when
    open()

    // then the generic error with Try again, no row and no empty message
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(en.errors.generic)
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByText(en.adminTeachers.empty)).toBeNull()

    // and Try again shows the list
    fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
    expect(await screen.findByText('Anna Smith')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  },
)

test('[web-admin-teachers/R1-S13] A teacher without a role is shown', async () => {
  // given
  listBackend(() => jsonPage([teacher({ role: undefined })]))

  // when
  open()

  // then
  expect(await screen.findByText('Anna Smith')).toBeTruthy()
  expect(teacherRows()).toHaveLength(1)
  expect(screen.queryByRole('alert')).toBeNull()
  // no value of the row is missing
  for (const value of ['anna@example.com', 'Europe/Berlin']) {
    expect(within(teacherRows()[0]).getByText(value)).toBeTruthy()
  }
  expect(
    within(teacherRows()[0]).getByText(en.adminTeachers.status.ACTIVE),
  ).toBeTruthy()
})

// Zoe is in the list from the moment the create is answered with `body`.
function createAnswers(body: () => Response) {
  let created = false
  pinBackend(() => (created ? [...people(3), ZOE()] : people(3)))
  const original = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    if (url.endsWith('/admin/teachers') && init?.method === 'POST') {
      created = true
      return Promise.resolve(body())
    }
    return original(url, init)
  })
}

test.each([
  ['absent', undefined],
  ['an empty string', ''],
  ['neither a string nor a number', true],
] as const)(
  '[web-admin-teachers/R2-S23] A link without a usable id is still shown (id %s)',
  async (_name, id) => {
    // given the create answers a link with no usable id
    createAnswers(() => json({ id, setPasswordLink: ZOE_LINK }, 201))
    openAt(['/admin'])
    await screen.findByText('Person 01')
    const before = viewRequests().length

    // when
    await createZoe()

    // then the dialog closes and the link is above the list, with her name and the note
    const linkField = await screen.findByDisplayValue(ZOE_LINK)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(linkField.closest('table')).toBeNull()
    expect(
      screen.getByLabelText(
        en.issuedLink.label.replace('{{name}}', 'Zoe Young'),
      ),
    ).toBe(linkField)
    expect(screen.getByText(en.issuedLink.note)).toBeTruthy()

    // and the list reloads with her, with no lookup, badge or error
    await screen.findByText('Zoe Young', { selector: 'a' })
    await pause(50)
    expect(viewRequests().length).toBe(before + 1)
    expect(
      linkField.compareDocumentPosition(screen.getByRole('table')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    // Queried again: a field remounted into her row would leave the old node detached.
    const reloadedField = screen.getByDisplayValue(ZOE_LINK)
    expect(reloadedField.closest('table')).toBeNull()
    expect(
      reloadedField.compareDocumentPosition(screen.getByRole('table')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(lookupRequests()).toHaveLength(0)
    expect(screen.queryByText(en.adminTeachers.justAdded)).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  },
)

test.each([
  [
    'a usable id and no link',
    () => json({ id: ZOE_ID }, 201),
    { id: true, otherLink: false },
  ],
  [
    'a usable id and an empty link',
    () => json({ id: ZOE_ID, setPasswordLink: '' }, 201),
    { id: true, otherLink: false },
  ],
  [
    'a usable id and a link that is not a string',
    () => json({ id: ZOE_ID, setPasswordLink: 1 }, 201),
    { id: true, otherLink: false },
  ],
  ['no id and no link', () => json({}, 201), { id: false, otherLink: false }],
  [
    'a body that is not JSON',
    () => new Response('<html>', { status: 201 }),
    { id: false, otherLink: false },
  ],
  [
    'a usable id while another link is shown',
    () => json({ id: ZOE_ID }, 201),
    { id: true, otherLink: true },
  ],
] as const)(
  '[web-admin-teachers/R2-S24] A success answer without a link is reported (%s)',
  async (_name, answer, has) => {
    // given
    createAnswers(answer)
    alsoAnswer(
      (url) => url.endsWith('/admin/users/100/reset-link'),
      () => json({ link: 'https://x.test/set#token=1' }, 201),
    )
    openAt(['/admin'])
    await screen.findByText('Person 01')
    if (has.otherLink) {
      fireEvent.click(
        (await rowOf('Person 01')).getByRole('button', {
          name: en.adminTeachers.actions.resetLink,
        }),
      )
      await screen.findByDisplayValue('https://x.test/set#token=1')
      await pause(50)
    }
    const before = viewRequests().length

    // when
    await createZoe()

    // then the alert names the email, the dialog is closed and focus is on Add teacher
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(
      'No set-password link was received for zoe@example.com. Search for this address: if the teacher is listed, use “New invite link”.',
    )
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitForFocus(await addButton())

    // and the list reloads with no link box for her; another link stays
    await screen.findByText('Zoe Young', { selector: 'a' })
    await pause(50)
    expect(viewRequests().length).toBe(before + 1)
    expect(
      screen
        .getByRole('alert')
        .compareDocumentPosition(screen.getByRole('table')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      screen.queryByLabelText(
        en.issuedLink.label.replace('{{name}}', 'Zoe Young'),
      ),
    ).toBeNull()
    expect(screen.queryAllByDisplayValue(/^https:/)).toHaveLength(
      has.otherLink ? 1 : 0,
    )

    // and with an id she is looked up and pinned, without one she is not
    if (has.id) {
      await zoeFirst()
      expect(lookupRequests()).toHaveLength(1)
      expect(
        within(teacherRows()[0]).getByText(en.adminTeachers.justAdded),
      ).toBeTruthy()
    } else {
      expect(lookupRequests()).toHaveLength(0)
      expect(screen.queryByText(en.adminTeachers.justAdded)).toBeNull()
    }
  },
)

test('A create that is answered after the session ended sends no more requests', async () => {
  // given the create is held
  const gate = held()
  listBackend(() => jsonPage([]), {
    'POST admin/teachers': () =>
      gate.promise.then(() =>
        json({ id: '900', setPasswordLink: 'https://x.test/s#t=zoe' }, 201),
      ),
    'GET probe': () => problem(401, 'UNAUTHENTICATED'),
  })
  open()
  await fillForm('Zoe Young', 'zoe@example.com')
  fireEvent.click(submitButton())

  // when another request ends the session, and then the create succeeds
  await act(async () => {
    await apiRequest('probe').catch(() => undefined)
  })
  await screen.findByText(en.login.sessionEnded)
  const before = calls('GET').length
  await act(async () => gate.release())
  await pause(50)

  // then no list or lookup request follows, and the login page stays
  expect(calls('GET')).toHaveLength(before)
  expect(screen.getByText(en.login.sessionEnded)).toBeTruthy()
})

test('[web-admin-teachers/R2-S7] Cancelling the dialog', async () => {
  // given
  backend({ list: () => jsonPage([]) })
  open()
  const opener = await addButton()
  for (const cancel of [
    (dialog: HTMLElement) =>
      fireEvent.click(
        within(dialog).getByRole('button', {
          name: en.adminTeachers.create.cancel,
        }),
      ),
    (dialog: HTMLElement) =>
      fireEvent(dialog, new Event('cancel', { cancelable: true })),
  ]) {
    const dialog = await openDialog()
    fireEvent.change(screen.getByLabelText(en.adminTeachers.create.name), {
      target: { value: 'Typed Name' },
    })

    // when
    cancel(dialog)

    // then
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(calls('POST')).toHaveLength(0)
    await waitForFocus(opener)
    expect(document.activeElement).toBe(opener)
    await openDialog()
    expect(
      screen.getByLabelText<HTMLInputElement>(en.adminTeachers.create.name)
        .value,
    ).toBe('')
    fireEvent(
      screen.getByRole('dialog'),
      new Event('cancel', { cancelable: true }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }
})

test('[web-admin-teachers/R2-S7] Cancel and Escape are ignored while creating', async () => {
  // given
  backend({
    list: () => jsonPage([]),
    create: () => new Promise<Response>(() => {}),
  })
  open()
  await fillForm('Anna Smith', 'anna@example.com')
  fireEvent.click(submitButton())
  await waitFor(() => expect(busySubmitButton().disabled).toBe(true))

  // when
  fireEvent(
    screen.getByRole('dialog'),
    new Event('cancel', { cancelable: true }),
  )

  // then
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(
    screen.getByRole<HTMLButtonElement>('button', {
      name: en.adminTeachers.create.cancel,
    }).disabled,
  ).toBe(true)
})

test('[web-admin-teachers/R2-S8] The new teacher stays first until a reload', async () => {
  // given the backend sorts by name, so the new teacher comes last
  const anna = teacher({ id: '1', name: 'Anna Smith' })
  const zoe = teacher({
    id: '2',
    name: 'Zoe Young',
    email: 'zoe@example.com',
  })
  let created = false
  backend({
    list: () => jsonPage(created ? [anna, zoe] : [anna]),
    create: () => {
      created = true
      return json({ id: '2', setPasswordLink: 'https://x.test/s#t=1' }, 201)
    },
  })
  const first = open()
  await fillForm('Zoe Young', 'zoe@example.com')

  // when
  fireEvent.click(submitButton())

  // then
  await screen.findByDisplayValue('https://x.test/s#t=1')
  await waitFor(() => expect(teacherRows()).toHaveLength(2))
  expect(screen.queryByRole('dialog')).toBeNull()
  let rows = teacherRows()
  expect(within(rows[0]).getByText('Zoe Young')).toBeTruthy()
  expect(within(rows[0]).getByText(en.adminTeachers.justAdded)).toBeTruthy()
  expect(within(rows[1]).getByText('Anna Smith')).toBeTruthy()

  // and after a reload the backend's order returns without the label
  first.unmount()
  open()
  await screen.findByRole('table', { name: en.rail.teachers })
  rows = teacherRows()
  expect(within(rows[0]).getByText('Anna Smith')).toBeTruthy()
  expect(within(rows[1]).getByText('Zoe Young')).toBeTruthy()
  expect(screen.queryByText(en.adminTeachers.justAdded)).toBeNull()
})

// A backend whose teacher list is `state.teachers` and whose action requests are answered
// by `actions`, keyed like "POST admin/teachers/10/deactivate".
type Actions = Record<string, () => Response | Promise<Response>>

function world(initial: unknown[], actions: Actions) {
  const state = { teachers: initial }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const path = url.replace('/api/', '').split('?')[0]
    if (path === 'me') {
      return Promise.resolve(json(admin))
    }
    const handler = actions[`${method} ${path}`]
    if (handler) {
      return Promise.resolve(handler())
    }
    if (path === 'admin/teachers' && method === 'GET') {
      return Promise.resolve(jsonPage(state.teachers))
    }
    return Promise.resolve(problem(404, 'NOT_FOUND'))
  })
  return state
}

function actionCalls(key: string) {
  return fetchMock.mock.calls.filter(
    (call: unknown[]) =>
      `${(call[1] as RequestInit | undefined)?.method ?? 'GET'} ${String(call[0]).replace('/api/', '').split('?')[0]}` ===
      key,
  )
}

function listCalls() {
  return calls('GET').length
}

async function rowOf(name: string) {
  await screen.findByText(name, { exact: true })
  return within(teacherRowFor(name))
}

const DEACTIVATE = 'POST admin/teachers/10/deactivate'
const REACTIVATE = 'POST admin/teachers/10/reactivate'
const RESET = 'POST admin/users/10/reset-link'

test('[web-admin-teachers/R1-S8] A failed refresh keeps the last list and count', async () => {
  let issued = false
  world([teacher()], {
    'GET admin/teachers': () =>
      issued ? problem(500, 'INTERNAL_ERROR') : jsonPage([teacher()]),
    [RESET]: () => {
      issued = true
      return json({ link: 'https://x.test/set#token=anna' }, 201)
    },
  })
  open()
  const anna = await rowOf('Anna Smith')
  expect(pageHeader().getByText('1', { exact: true })).toBeTruthy()

  fireEvent.click(
    anna.getByRole('button', { name: en.adminTeachers.actions.resetLink }),
  )

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.errors.INTERNAL_ERROR)
  expect(
    screen.getByRole('button', { name: en.ui.tryAgain }).classList,
  ).toContain(buttonStyles.secondary)
  expect(pageHeader().getByText('1', { exact: true })).toBeTruthy()
  expect(teacherRows()).toHaveLength(1)
  const follow = followAfter(teacherRowFor('Anna Smith'))
  const link = follow.getByDisplayValue('https://x.test/set#token=anna')
  expect(link).toBeTruthy()
})

function deactivateButton(row: ReturnType<typeof within>) {
  return row.getByRole('button', { name: en.adminTeachers.actions.deactivate })
}

test('[web-admin-teachers/R4-S1] Deactivate asks first', async () => {
  // given
  world([teacher()], {})
  open()
  const row = await rowOf('Anna Smith')

  // when
  fireEvent.click(deactivateButton(row))

  // then
  const dialog = await screen.findByRole('dialog')
  expect(
    within(dialog).getByText(/Anna Smith/, { selector: 'h2' }),
  ).toBeTruthy()
  expect(
    within(dialog).getByText(
      "Anna Smith will no longer be able to sign in. All of their students are removed from the teacher, so the students' course assignments, lesson access and answers, with their answer files, are deleted. Share links to Anna Smith's courses and lessons are deleted too. Reactivating the account later does not bring back any of the deleted data.",
    ),
  ).toBeTruthy()
  const keepActive = within(dialog).getByRole('button', {
    name: 'Keep active',
  })
  const confirm = within(dialog).getByRole('button', {
    name: 'Deactivate',
  })
  expect(keepActive.classList).toContain(buttonStyles.secondary)
  expect(confirm.classList).toContain(buttonStyles.danger)
  expect(actionCalls(DEACTIVATE)).toHaveLength(0)
})

test('[web-admin-teachers/R4-S2] Confirming deactivates the teacher once', async () => {
  // given
  let release: () => void = () => {}
  const state = world([teacher()], {
    [DEACTIVATE]: () =>
      new Promise<Response>((resolve) => {
        release = () => {
          state.teachers = [teacher({ active: false })]
          resolve(new Response(null, { status: 204 }))
        }
      }),
  })
  open()
  fireEvent.click(deactivateButton(await rowOf('Anna Smith')))
  const dialog = await screen.findByRole('dialog')
  const confirm = within(dialog).getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.deactivate.confirm,
  })

  // when
  fireEvent.click(confirm)
  fireEvent.click(confirm)

  // then while it runs the same button shows its busy label and Keep active waits
  await waitFor(() =>
    expect(
      within(dialog).getByRole('button', {
        name: en.adminTeachers.deactivate.confirming,
      }),
    ).toBe(confirm),
  )
  expect(confirm.disabled).toBe(true)
  expect(confirm.getAttribute('aria-busy')).toBe('true')
  expect(
    within(dialog).getByRole<HTMLButtonElement>('button', {
      name: en.adminTeachers.deactivate.cancel,
    }).disabled,
  ).toBe(true)
  release()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(actionCalls(DEACTIVATE)).toHaveLength(1)
  expect(await screen.findByText('Deactivated')).toBeTruthy()
})

test.each(['button', 'escape'])(
  '[web-admin-teachers/R4-S3] Cancelling changes nothing (%s)',
  async (how) => {
    // given
    world([teacher()], {})
    open()
    fireEvent.click(deactivateButton(await rowOf('Anna Smith')))
    const dialog = await screen.findByRole('dialog')

    // when
    if (how === 'button') {
      fireEvent.click(
        within(dialog).getByRole('button', {
          name: en.adminTeachers.deactivate.cancel,
        }),
      )
    } else {
      fireEvent(dialog, new Event('cancel', { cancelable: true }))
    }

    // then
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(actionCalls(DEACTIVATE)).toHaveLength(0)
    expect(screen.getByText('Active')).toBeTruthy()
  },
)

test('[web-admin-teachers/R4-S4] Reactivating a teacher who has a password', async () => {
  // given
  const state = world([teacher({ active: false })], {
    [REACTIVATE]: () => {
      state.teachers = [teacher()]
      return new Response(null, { status: 204 })
    },
  })
  open()
  const row = await rowOf('Anna Smith')

  // when
  fireEvent.click(
    row.getByRole('button', { name: en.adminTeachers.actions.reactivate }),
  )

  // then
  expect(await screen.findByText('Active')).toBeTruthy()
  expect(
    screen.queryByLabelText(
      en.issuedLink.label.replace('{{name}}', 'Anna Smith'),
    ),
  ).toBeNull()
})

test('[web-admin-teachers/R4-S5] Reactivating a teacher who never set a password', async () => {
  // given
  const state = world([teacher({ active: false, hasPassword: false })], {
    [REACTIVATE]: () => {
      state.teachers = [teacher({ hasPassword: false })]
      return json({ setPasswordLink: 'https://x.test/set#token=r' })
    },
  })
  open()
  const row = await rowOf('Anna Smith')

  // when
  fireEvent.click(
    row.getByRole('button', { name: en.adminTeachers.actions.reactivate }),
  )

  // then
  const field = await screen.findByLabelText<HTMLInputElement>(
    en.issuedLink.label.replace('{{name}}', 'Anna Smith'),
  )
  expect(field.value).toBe('https://x.test/set#token=r')
  expect(await screen.findByText('Waiting for password')).toBeTruthy()
})

test('[web-admin-teachers/R4-S6] A failed deactivation is reported', async () => {
  // given
  world([teacher()], { [DEACTIVATE]: () => problem(404, 'NOT_FOUND') })
  open()
  fireEvent.click(deactivateButton(await rowOf('Anna Smith')))
  const before = listCalls()

  // when
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.adminTeachers.deactivate.confirm,
    }),
  )

  // then
  const alert = await within(screen.getByRole('main')).findByRole('alert')
  expect(alert.textContent).toBe(en.errors.NOT_FOUND)
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitFor(() => expect(listCalls()).toBe(before + 1))
})

test('[web-admin-teachers/R4-S7] A failed reactivation is reported', async () => {
  // given
  world([teacher({ active: false })], {
    [REACTIVATE]: () => problem(500, 'INTERNAL_ERROR'),
  })
  open()
  const row = await rowOf('Anna Smith')
  const before = listCalls()

  // when
  fireEvent.click(
    row.getByRole('button', { name: en.adminTeachers.actions.reactivate }),
  )

  // then
  expect(await screen.findByText(en.errors.INTERNAL_ERROR)).toBeTruthy()
  await waitFor(() => expect(listCalls()).toBe(before + 1))
  const button = row.getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.actions.reactivate,
  })
  expect(button.disabled).toBe(false)
})

test('[web-admin-teachers/R4-S8] Focus moves into the dialog and back', async () => {
  // given
  world([teacher()], {})
  open()
  const opener = deactivateButton(await rowOf('Anna Smith'))
  // Safari and macOS Firefox do not focus a button on click: focus is on <body>.
  opener.blur()
  expect(document.activeElement).toBe(document.body)

  // when
  fireEvent.click(opener)
  const dialog = await screen.findByRole('dialog')

  // then
  expect(dialog.contains(document.activeElement)).toBe(true)
  fireEvent.click(
    within(dialog).getByRole('button', {
      name: en.adminTeachers.deactivate.cancel,
    }),
  )
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await waitForFocus(opener)
  expect(document.activeElement).toBe(opener)
})

test('[web-admin-teachers/R1-S5] Session ends during an action', async () => {
  // given
  let ended = false
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const path = url.replace('/api/', '').split('?')[0]
    const method = init?.method ?? 'GET'
    if (path === 'auth/login') {
      ended = false
      return Promise.resolve(json(admin))
    }
    if (ended) {
      return Promise.resolve(problem(401, 'UNAUTHENTICATED'))
    }
    if (path === 'me') {
      return Promise.resolve(json(admin))
    }
    if (path === 'languages') {
      return Promise.resolve(languagesResponse())
    }
    if (path === 'admin/teachers' && method === 'GET') {
      return Promise.resolve(jsonPage([teacher()]))
    }
    if (path === 'admin/teachers' && method === 'POST') {
      return Promise.resolve(
        json({ id: '11', setPasswordLink: 'https://x.test/old#token=1' }, 201),
      )
    }
    ended = true
    return Promise.resolve(problem(401, 'UNAUTHENTICATED'))
  })
  window.history.pushState({}, '', '/admin')
  render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )
  await fillForm('Zed Zane', 'zed@example.com')
  fireEvent.click(submitButton())
  await screen.findByDisplayValue('https://x.test/old#token=1')
  fireEvent.click(deactivateButton(await rowOf('Anna Smith')))

  // when
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.adminTeachers.deactivate.confirm,
    }),
  )

  // then
  // the page's own (empty) status region is gone with the page; the login message is one
  expect(
    (await screen.findByText(en.login.sessionEnded)).closest('[role="status"]'),
  ).toBeTruthy()
  fireEvent.change(screen.getByLabelText(en.login.email), {
    target: { value: 'admin@example.com' },
  })
  fireEvent.change(screen.getByLabelText(en.login.password), {
    target: { value: 'secret-pass' },
  })
  fireEvent.click(screen.getByRole('button', { name: en.login.submit }))
  expect(await screen.findByText('Anna Smith')).toBeTruthy()
  expect(window.location.pathname).toBe('/admin')
  expect(screen.queryByDisplayValue('https://x.test/old#token=1')).toBeNull()
})

test('[web-admin-teachers/R5-S1] New invite link for a teacher without a password', async () => {
  // given
  world([teacher({ hasPassword: false })], {
    [RESET]: () => json({ link: 'https://x.test/set#token=n' }, 201),
  })
  open()
  const row = await rowOf('Anna Smith')

  // when
  fireEvent.click(
    row.getByRole('button', { name: en.adminTeachers.actions.inviteLink }),
  )

  // then
  const field = await screen.findByLabelText<HTMLInputElement>(
    en.issuedLink.label.replace('{{name}}', 'Anna Smith'),
  )
  expect(field.value).toBe('https://x.test/set#token=n')
  expect(actionCalls(RESET)).toHaveLength(1)
  expect(
    followAfter(teacherRowFor('Anna Smith')).getByLabelText(
      en.issuedLink.label.replace('{{name}}', 'Anna Smith'),
    ),
  ).toBe(field)
})

test("[web-admin-teachers/R3-S6] A new link moves to its teacher's row", async () => {
  // given a link for Anna is shown in a follow row after hers
  world(
    [
      teacher({ id: '10', name: 'Anna Smith' }),
      teacher({ id: '11', name: 'Bob Brown', email: 'bob@example.com' }),
    ],
    {
      'POST admin/users/10/reset-link': () =>
        json({ link: 'https://x.test/set#token=anna' }, 201),
      'POST admin/users/11/reset-link': () =>
        json({ link: 'https://x.test/set#token=bob' }, 201),
    },
  )
  open()
  const anna = await rowOf('Anna Smith')
  const bob = await rowOf('Bob Brown')
  fireEvent.click(
    anna.getByRole('button', { name: en.adminTeachers.actions.resetLink }),
  )
  await screen.findByDisplayValue('https://x.test/set#token=anna')
  const annaLabel = en.issuedLink.label.replace('{{name}}', 'Anna Smith')
  const bobLabel = en.issuedLink.label.replace('{{name}}', 'Bob Brown')
  const annaRow = teacherRowFor('Anna Smith')
  const bobRow = teacherRowFor('Bob Brown')
  expect(followAfter(annaRow).getByLabelText(annaLabel)).toBeTruthy()

  // when the admin gets a link for Bob
  const bobIssuer = bob.getByRole('button', {
    name: en.adminTeachers.actions.resetLink,
  })
  fireEvent.click(bobIssuer)

  // then it follows Bob's row, and the follow row after Anna is gone
  await screen.findByDisplayValue('https://x.test/set#token=bob')
  const bobFollow = followAfter(bobRow)
  expect(bobFollow.getByLabelText(bobLabel)).toBeTruthy()
  expect(annaRow.nextElementSibling).toBe(bobRow)
  expect(screen.queryByDisplayValue('https://x.test/set#token=anna')).toBeNull()
  // every text field of the page but the student lookup's, which holds no link
  const lookup = screen.getByLabelText(en.studentLookup.email)
  expect(
    screen.getAllByRole('textbox').filter((box) => box !== lookup),
  ).toHaveLength(1)
  fireEvent.click(bobFollow.getByRole('button', { name: en.issuedLink.close }))
  expect(bobRow.nextElementSibling).toBeNull()
  expect(screen.queryByLabelText(bobLabel)).toBeNull()
  expect(document.activeElement).toBe(bobIssuer)
})

test('[web-admin-teachers/R3-S4] Closing the link focuses the issuing row action', async () => {
  // given an issued link and the still-available action that produced it
  world([teacher()], {
    [RESET]: () => json({ link: 'https://x.test/set#token=anna' }, 201),
  })
  open()
  const row = await rowOf('Anna Smith')
  const issuer = row.getByRole('button', {
    name: en.adminTeachers.actions.resetLink,
  })
  fireEvent.click(issuer)
  const close = await screen.findByRole('button', {
    name: en.issuedLink.close,
  })
  close.focus()

  // when the link is closed
  fireEvent.click(close)

  // then the link is removed and focus returns to the issuing action
  expect(
    screen.queryByLabelText(
      en.issuedLink.label.replace('{{name}}', 'Anna Smith'),
    ),
  ).toBeNull()
  expect(document.activeElement).toBe(issuer)
})

test('[web-admin-teachers/R3-S7] Closing the link falls back to Add teacher', async () => {
  // given reactivation gives a link and the list refresh removes Reactivate
  const state = world([teacher({ active: false, hasPassword: false })], {
    [REACTIVATE]: () => {
      state.teachers = [teacher({ hasPassword: false })]
      return json({ setPasswordLink: 'https://x.test/set#token=r' })
    },
  })
  open()
  const row = await rowOf('Anna Smith')
  fireEvent.click(
    row.getByRole('button', { name: en.adminTeachers.actions.reactivate }),
  )
  await row.findByRole('button', { name: en.adminTeachers.actions.inviteLink })
  const close = await screen.findByRole('button', {
    name: en.issuedLink.close,
  })
  close.focus()

  // when the link is closed
  fireEvent.click(close)

  // then the link is removed and focus returns to Add teacher
  expect(
    screen.queryByLabelText(
      en.issuedLink.label.replace('{{name}}', 'Anna Smith'),
    ),
  ).toBeNull()
  expect(document.activeElement).toBe(await addButton())
})

test('[web-admin-teachers/R3-S7] Closing before the reactivated row refresh keeps focus on Add teacher', async () => {
  let refresh!: (response: Response) => void
  const freshList = new Promise<Response>((resolve) => {
    refresh = resolve
  })
  const inactive = teacher({ active: false, hasPassword: false })
  let reactivated = false
  world([inactive], {
    'GET admin/teachers': () =>
      reactivated ? freshList : jsonPage([inactive]),
    [REACTIVATE]: () => {
      reactivated = true
      return json({ setPasswordLink: 'https://x.test/set#token=r' })
    },
  })
  open()
  const row = await rowOf('Anna Smith')
  const reactivation = row.getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.actions.reactivate,
  })
  fireEvent.click(reactivation)
  const close = await screen.findByRole('button', {
    name: en.issuedLink.close,
  })
  await waitFor(() => expect(reactivation.disabled).toBe(false))
  close.focus()

  // Close while the obsolete Reactivate button is still in the row.
  const add = await addButton()
  fireEvent.click(close)
  expect(
    screen.queryByLabelText(
      en.issuedLink.label.replace('{{name}}', 'Anna Smith'),
    ),
  ).toBeNull()
  expect(document.activeElement).toBe(add)

  refresh(jsonPage([teacher({ hasPassword: false })]))
  await row.findByRole('button', { name: en.adminTeachers.actions.inviteLink })
  expect(reactivation.isConnected).toBe(false)
  expect(document.activeElement).toBe(add)
})

test('[web-admin-teachers/R3-S2] A new link clears the Copied message', async () => {
  // given
  let issued = 0
  world([teacher()], {
    [RESET]: () => json({ link: `https://x.test/set#token=${++issued}` }, 201),
  })
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  open()
  const row = await rowOf('Anna Smith')
  const resetLink = () =>
    row.getByRole<HTMLButtonElement>('button', {
      name: en.adminTeachers.actions.resetLink,
    })
  fireEvent.click(resetLink())
  await screen.findByDisplayValue('https://x.test/set#token=1')
  fireEvent.click(screen.getByRole('button', { name: en.issuedLink.copy }))
  await screen.findByText(en.issuedLink.copied)
  await waitFor(() => expect(resetLink().disabled).toBe(false))

  // when
  fireEvent.click(resetLink())

  // then
  await screen.findByDisplayValue('https://x.test/set#token=2')
  expect(screen.queryByText(en.issuedLink.copied)).toBeNull()
  expect(screen.queryByText(en.issuedLink.copyByHand)).toBeNull()
})

test('[web-admin-teachers/R5-S2] Password reset link for a teacher with a password', async () => {
  // given
  world([teacher()], {})

  // when
  open()
  const row = await rowOf('Anna Smith')

  // then
  expect(
    row.getByRole('button', { name: en.adminTeachers.actions.resetLink }),
  ).toBeTruthy()
  expect(
    row.queryByRole('button', { name: en.adminTeachers.actions.inviteLink }),
  ).toBeNull()
})

test('[web-admin-teachers/R5-S3] No link for a deactivated teacher', async () => {
  // given
  world([teacher({ active: false })], {})

  // when
  open()
  const row = await rowOf('Anna Smith')

  // then
  expect(
    row.getByRole('button', { name: en.adminTeachers.actions.reactivate }),
  ).toBeTruthy()
  expect(
    row.queryByRole('button', { name: en.adminTeachers.actions.resetLink }),
  ).toBeNull()
  expect(
    row.queryByRole('button', { name: en.adminTeachers.actions.inviteLink }),
  ).toBeNull()
})

test("[web-admin-teachers/R5-S4] A row's buttons wait for its request", async () => {
  // given
  world([teacher()], { [RESET]: () => new Promise<Response>(() => {}) })
  open()
  const row = await rowOf('Anna Smith')
  const link = row.getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.actions.resetLink,
  })
  const deactivate = deactivateButton(row)
  fireEvent.click(link)
  await waitFor(() => expect(link.disabled).toBe(true))

  // when the same button, now named by its busy label, is pressed again, and Deactivate
  const busy = row.getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.busy.resetLink,
  })
  expect(busy).toBe(link)
  fireEvent.click(busy)
  fireEvent.click(deactivate)

  // then
  expect(actionCalls(RESET)).toHaveLength(1)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(busy.disabled).toBe(true)
  expect(busy.getAttribute('aria-busy')).toBe('true')
  expect(deactivate.disabled).toBe(true)
  expect(deactivate.getAttribute('aria-busy')).toBeNull()
})

test('[web-admin-teachers/R5-S5] A failed link request is reported', async () => {
  // given
  world([teacher()], { [RESET]: () => problem(403, 'CSRF_INVALID') })
  open()
  const row = await rowOf('Anna Smith')

  // when
  fireEvent.click(
    row.getByRole('button', { name: en.adminTeachers.actions.resetLink }),
  )

  // then
  expect(await screen.findByText(en.errors.CSRF_INVALID)).toBeTruthy()
  expect(screen.queryByLabelText(/^Link for/)).toBeNull()
  const button = row.getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.actions.resetLink,
  })
  await waitFor(() => expect(button.disabled).toBe(false))
})

// Regression tests for review findings, not spec scenarios. jsdom has no real modal dialog:
// the "close" a browser sends after an Escape it could not cancel is simulated by hand.
function closeNatively(dialog: HTMLElement) {
  dialog.removeAttribute('open')
  fireEvent(dialog, new Event('close'))
}

test('A native close while creating keeps the dialog open and a failure shows in it', async () => {
  // given a create request that is still running
  let fail: () => void = () => {}
  backend({
    list: () => jsonPage([]),
    create: () =>
      new Promise<Response>((resolve) => {
        fail = () => resolve(problem(400, 'VALIDATION_FAILED'))
      }) as unknown as Response,
  })
  open()
  await fillForm('Anna Smith', 'anna@example.com')
  fireEvent.click(submitButton())
  await waitFor(() => expect(busySubmitButton().disabled).toBe(true))

  // when the browser closes the dialog itself
  const dialog = screen.getByRole('dialog')
  closeNatively(dialog)

  // then it is open again, still busy, and the failure shows in it with the values kept
  expect(dialog.hasAttribute('open')).toBe(true)
  expect(busySubmitButton().disabled).toBe(true)
  fail()
  expect(
    await screen.findByText(en.adminTeachers.create.validationFailed),
  ).toBeTruthy()
  expect(
    screen.getByLabelText<HTMLInputElement>(en.adminTeachers.create.name).value,
  ).toBe('Anna Smith')
  expect(
    screen.getByLabelText<HTMLInputElement>(en.adminTeachers.create.email)
      .value,
  ).toBe('anna@example.com')
})

test('A native close while not creating closes the dialog and Add opens an empty one', async () => {
  // given
  backend({ list: () => jsonPage([]) })
  open()
  await fillForm('Anna Smith', 'anna@example.com')

  // when the browser closes the dialog itself
  closeNatively(screen.getByRole('dialog'))

  // then it is gone and the Add button opens a fresh, empty one
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await openDialog()
  expect(
    screen.getByLabelText<HTMLInputElement>(en.adminTeachers.create.name).value,
  ).toBe('')
})

test('A native close while deactivating keeps the confirm dialog open', async () => {
  // given a deactivate request that is still running
  world([teacher()], { [DEACTIVATE]: () => new Promise<Response>(() => {}) })
  open()
  fireEvent.click(deactivateButton(await rowOf('Anna Smith')))
  const dialog = await screen.findByRole('dialog')
  const confirm = within(dialog).getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.deactivate.confirm,
  })
  fireEvent.click(confirm)
  await waitFor(() => expect(confirm.disabled).toBe(true))

  // when the browser closes the dialog itself
  closeNatively(dialog)

  // then it is open again and still busy, the same button named by its busy label
  expect(dialog.hasAttribute('open')).toBe(true)
  expect(confirm.disabled).toBe(true)
  expect(
    within(dialog).getByRole('button', {
      name: en.adminTeachers.deactivate.confirming,
    }),
  ).toBe(confirm)
})

test('A native close while not deactivating closes the confirm dialog', async () => {
  // given
  world([teacher()], {})
  open()
  const opener = deactivateButton(await rowOf('Anna Smith'))
  fireEvent.click(opener)

  // when
  closeNatively(await screen.findByRole('dialog'))

  // then
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await waitForFocus(opener)
  expect(document.activeElement).toBe(opener)
})

test.each(['link', 'add button', 'document'] as const)(
  '[web-admin-teachers/R3-S8] Copy feedback and focus survive moving a standalone issued link (moved focus: %s)',
  async (focusBeforeMove) => {
    // given a created teacher whose list reload is still pending, and a copied link
    const anna = teacher({ id: '1', name: 'Anna Smith' })
    const zoe = teacher({
      id: '2',
      name: 'Zoe Young',
      email: 'zoe@example.com',
    })
    let created = false
    let finishReload!: (response: Response) => void
    const refresh = new Promise<Response>((resolve) => {
      finishReload = resolve
    })
    backend({
      list: () => (created ? refresh : jsonPage([anna])),
      create: () => {
        created = true
        return json({ id: '2', setPasswordLink: 'https://x.test/s#t=1' }, 201)
      },
    })
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    })
    open()
    await fillForm('Zoe Young', 'zoe@example.com')
    fireEvent.click(submitButton())
    const standalone = await screen.findByDisplayValue('https://x.test/s#t=1')
    expect(standalone.closest('table')).toBeNull()
    const copy = screen.getByRole<HTMLButtonElement>('button', {
      name: en.issuedLink.copy,
    })
    fireEvent.click(copy)
    await screen.findByText(en.issuedLink.copied)
    copy.focus()
    expect(document.activeElement).toBe(copy)
    const add = await addButton()
    if (focusBeforeMove === 'add button') add.focus()
    if (focusBeforeMove === 'document') {
      copy.blur()
      expect(document.activeElement).toBe(document.body)
    }

    // when the list returns and the box moves immediately after Zoe
    finishReload(jsonPage([anna, zoe]))
    await screen.findByText('Zoe Young', { exact: true })

    // then the link and Copied message appear once, and focus follows its owner
    const follow = followAfter(teacherRowFor('Zoe Young'))
    expect(follow.getByDisplayValue('https://x.test/s#t=1')).toBeTruthy()
    expect(screen.getAllByDisplayValue('https://x.test/s#t=1')).toHaveLength(1)
    expect(follow.getByText(en.issuedLink.copied)).toBeTruthy()
    const followCopy = follow.getByRole('button', { name: en.issuedLink.copy })
    const expectedFocus = {
      link: followCopy,
      'add button': add,
      document: document.body,
    }
    expect(document.activeElement).toBe(expectedFocus[focusBeforeMove])
  },
)

test('Focus moves to Reactivate after a successful deactivation', async () => {
  // given
  const state = world([teacher()], {
    [DEACTIVATE]: () => {
      state.teachers = [teacher({ active: false })]
      return new Response(null, { status: 204 })
    },
  })
  open()
  fireEvent.click(deactivateButton(await rowOf('Anna Smith')))
  const dialog = await screen.findByRole('dialog')

  // when
  fireEvent.click(
    within(dialog).getByRole('button', {
      name: en.adminTeachers.deactivate.confirm,
    }),
  )

  // then
  await screen.findByText('Deactivated')
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('button', {
        name: en.adminTeachers.actions.reactivate,
      }),
    ),
  )
})

test('Focus is not stolen by a late reload after a deactivation', async () => {
  // given a deactivation whose list reload is still pending
  let deactivated = false
  let finishReload: () => void = () => {}
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const path = url.replace('/api/', '').split('?')[0]
    if (path === 'me') {
      return Promise.resolve(json(admin))
    }
    if (path === 'admin/teachers' && method === 'GET') {
      if (!deactivated) {
        return Promise.resolve(jsonPage([teacher()]))
      }
      return new Promise<Response>((resolve) => {
        finishReload = () => resolve(jsonPage([teacher({ active: false })]))
      })
    }
    if (`${method} ${path}` === DEACTIVATE) {
      deactivated = true
      return Promise.resolve(new Response(null, { status: 204 }))
    }
    return Promise.resolve(problem(404, 'NOT_FOUND'))
  })
  open()
  fireEvent.click(deactivateButton(await rowOf('Anna Smith')))
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.adminTeachers.deactivate.confirm,
    }),
  )
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await waitFor(() => expect(deactivated).toBe(true))
  await waitFor(() => expect(typeof finishReload).toBe('function'))

  // when the admin moves on before the reload lands
  const add = await addButton()
  add.focus()
  finishReload()

  // then the row shows Reactivate but focus stays where the admin put it
  await screen.findByText('Deactivated')
  await waitForFocus(() => add)
})

function validationFailed(errors: { field: string; code: string }[]) {
  return new Response(
    JSON.stringify({ status: 400, code: 'VALIDATION_FAILED', errors }),
    { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

test('[web-client/R17-S1] Errors are shown under their fields in the Add teacher dialog', async () => {
  // given
  backend({
    list: () => jsonPage([]),
    create: () =>
      validationFailed([
        { field: 'email', code: 'INVALID_FORMAT' },
        { field: 'name', code: 'TOO_LONG' },
        { field: 'name', code: 'INVALID_FORMAT' },
      ]),
  })
  open()
  await fillForm('Anna Smith', 'anna@example.com')

  // when
  fireEvent.click(submitButton())

  // then
  const tooLong = await screen.findByText(en.fieldErrors.TOO_LONG)
  const format = screen.getByText(en.fieldErrors.INVALID_FORMAT)
  const nameInput = screen.getByLabelText<HTMLInputElement>(
    en.adminTeachers.create.name,
  )
  const emailInput = screen.getByLabelText<HTMLInputElement>(
    en.adminTeachers.create.email,
  )
  const zone = screen.getByLabelText<HTMLSelectElement>(
    en.adminTeachers.create.timeZone,
  )
  expect(nameInput.getAttribute('aria-invalid')).toBe('true')
  expect(nameInput.getAttribute('aria-describedby')).toBe(tooLong.id)
  expect(emailInput.getAttribute('aria-invalid')).toBe('true')
  expect(emailInput.getAttribute('aria-describedby')).toBe(format.id)
  expect(zone.getAttribute('aria-invalid')).toBeNull()
  expect(screen.getAllByText(en.fieldErrors.INVALID_FORMAT)).toHaveLength(1)
  expect(
    screen.queryByText(en.adminTeachers.create.validationFailed),
  ).toBeNull()
  expect(
    nameInput.closest('form')?.querySelector('[role="status"], [role="alert"]'),
  ).toBeNull()
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(nameInput.value).toBe('Anna Smith')
  expect(emailInput.value).toBe('anna@example.com')
})

test('[web-client/R17-S3] Focus moves to the first field with an error in the Add teacher dialog', async () => {
  // given
  backend({
    list: () => jsonPage([]),
    create: () =>
      validationFailed([
        { field: 'email', code: 'INVALID_FORMAT' },
        { field: 'name', code: 'REQUIRED' },
      ]),
  })
  open()
  await fillForm('Anna Smith', 'anna@example.com')
  submitButton().focus()
  expect(document.activeElement).toBe(submitButton())

  // when
  fireEvent.click(submitButton())

  // then
  await screen.findByText(en.fieldErrors.REQUIRED)
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByLabelText(en.adminTeachers.create.name),
    ),
  )
})

test('[web-client/R17-S4] The Add teacher dialog keeps its form-level message without field errors', async () => {
  // given
  backend({
    list: () => jsonPage([]),
    create: () => problem(400, 'VALIDATION_FAILED'),
  })
  open()
  await fillForm('Anna Smith', 'anna@example.com')

  // when
  fireEvent.click(submitButton())

  // then
  expect(
    await screen.findByText(en.adminTeachers.create.validationFailed),
  ).toBeTruthy()
  for (const label of [
    en.adminTeachers.create.name,
    en.adminTeachers.create.email,
    en.adminTeachers.create.timeZone,
  ]) {
    expect(screen.getByLabelText(label).getAttribute('aria-invalid')).toBeNull()
  }
})

test('[web-client/R18-S1] Editing a field removes only its error in the Add teacher dialog', async () => {
  // given
  let release: (response: Response) => void = () => {}
  let attempt = 0
  backend({
    list: () => jsonPage([]),
    create: () => {
      attempt += 1
      if (attempt === 1) {
        return validationFailed([
          { field: 'name', code: 'REQUIRED' },
          { field: 'email', code: 'INVALID_FORMAT' },
        ])
      }
      return new Promise<Response>((resolve) => {
        release = resolve
      })
    },
  })
  open()
  await fillForm('Anna Smith', 'anna@example.com')
  fireEvent.click(submitButton())
  await screen.findByText(en.fieldErrors.REQUIRED)
  const nameInput = screen.getByLabelText<HTMLInputElement>(
    en.adminTeachers.create.name,
  )
  const emailInput = screen.getByLabelText<HTMLInputElement>(
    en.adminTeachers.create.email,
  )

  // when
  fireEvent.change(emailInput, { target: { value: 'anna@example.org' } })

  // then
  expect(screen.queryByText(en.fieldErrors.INVALID_FORMAT)).toBeNull()
  expect(emailInput.getAttribute('aria-invalid')).toBeNull()
  expect(screen.getByText(en.fieldErrors.REQUIRED)).toBeTruthy()
  expect(nameInput.getAttribute('aria-invalid')).toBe('true')

  // and when
  fireEvent.click(submitButton())

  // then
  await waitFor(() => expect(calls('POST')).toHaveLength(2))
  expect(screen.queryByText(en.fieldErrors.REQUIRED)).toBeNull()
  expect(nameInput.getAttribute('aria-invalid')).toBeNull()
  release(json({ id: '5', link: 'http://x/y' }, 201))
})

test('[web-admin-teachers/R2-S9] The language select starts empty', async () => {
  // given
  backend({ list: () => jsonPage([]) })
  open()

  // when
  await openDialog()
  await screen.findByRole('option', { name: 'German' })

  // then
  expect(languageSelect().value).toBe('')
  expect(languageSelect().getAttribute('aria-required')).toBe('true')
  expect(languageSelect().required).toBe(false)
  expect(languageOptions()).toEqual(['English', 'German', 'Russian'])

  // and in a second run, in Russian
  cleanup()
  try {
    await i18n.changeLanguage('ru')
    open()
    fireEvent.click(
      await screen.findByRole('button', { name: ru.adminTeachers.add }),
    )
    await screen.findByRole('option', { name: 'Немецкий' })
    const russian = screen.getByLabelText<HTMLSelectElement>(
      ru.adminTeachers.create.nativeLanguage,
    )
    expect(russian.value).toBe('')
    expect(
      within(russian)
        .getAllByRole('option')
        .filter((option) => !(option as HTMLOptionElement).hidden)
        .map((option) => option.textContent),
    ).toEqual(['Английский', 'Немецкий', 'Русский'])
  } finally {
    await i18n.changeLanguage('en')
  }
})

test('[web-admin-teachers/R2-S10] No language, no request', async () => {
  // given
  backend({ list: () => jsonPage([]) })
  open()
  await fillForm('Anna Smith', 'anna@example.com', '')
  await screen.findByRole('option', { name: 'German' })

  // when
  fireEvent.click(submitButton())

  // then
  expect(await screen.findByText(en.languages.required)).toBeTruthy()
  expect(languageSelect().getAttribute('aria-describedby')).toBeTruthy()
  expect(
    document.getElementById(
      languageSelect().getAttribute('aria-describedby') as string,
    )?.textContent,
  ).toBe(en.languages.required)
  expect(screen.queryByText(en.fieldErrors.REQUIRED)).toBeNull()
  expect(calls('POST')).toHaveLength(0)
})

test('Submitting without a language clears the errors of the previous submit', async () => {
  // given a failed submit that left a message and a field error
  backend({
    list: () => jsonPage([]),
    create: () =>
      validationFailed([{ field: 'email', code: 'INVALID_FORMAT' }]),
  })
  open()
  await fillForm('Anna Smith', 'anna@example.com')
  fireEvent.click(submitButton())
  await screen.findByText(en.fieldErrors.INVALID_FORMAT)

  // when the language is cleared and the dialog is submitted again
  fireEvent.change(languageSelect(), { target: { value: '' } })
  fireEvent.click(submitButton())

  // then only the language message is left
  expect(await screen.findByText(en.languages.required)).toBeTruthy()
  expect(screen.queryByText(en.fieldErrors.INVALID_FORMAT)).toBeNull()
  expect(
    screen.queryByText(en.adminTeachers.create.validationFailed),
  ).toBeNull()
  expect(calls('POST')).toHaveLength(1)
})

test('[web-admin-teachers/R2-S11] The request carries the language', async () => {
  // given
  backend({
    list: () => jsonPage([]),
    create: () =>
      json({ id: '2', setPasswordLink: 'https://x.test/s#t=1' }, 201),
  })
  open()
  await fillForm('Anna Smith', 'anna@example.com', 'de')

  // when
  fireEvent.click(submitButton())

  // then
  await waitFor(() => expect(calls('POST')).toHaveLength(1))
  expect(sentBody().nativeLanguage).toBe('de')
})

test('[web-admin-teachers/R2-S12] A language the backend rejects', async () => {
  // given
  backend({
    list: () => jsonPage([]),
    create: () =>
      new Response(
        JSON.stringify({
          status: 400,
          code: 'VALIDATION_FAILED',
          errors: [{ field: 'nativeLanguage', code: 'INVALID_FORMAT' }],
        }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/problem+json' },
        },
      ),
  })
  open()
  await fillForm('Anna Smith', 'anna@example.com', 'de')

  // when
  fireEvent.click(submitButton())

  // then
  expect(await screen.findByText(en.fieldErrors.INVALID_FORMAT)).toBeTruthy()
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(
    document.getElementById(
      languageSelect().getAttribute('aria-describedby') as string,
    )?.textContent,
  ).toBe(en.fieldErrors.INVALID_FORMAT)
  expect(languageSelect().value).toBe('de')
  expect(
    screen.getByLabelText<HTMLInputElement>(en.adminTeachers.create.name).value,
  ).toBe('Anna Smith')
  expect(
    screen.getByLabelText<HTMLInputElement>(en.adminTeachers.create.email)
      .value,
  ).toBe('anna@example.com')
})

test('[web-admin-teachers/R2-S13] The language list does not load', async () => {
  // given
  let attempt = 0
  backend({
    list: () => jsonPage([]),
    languages: () =>
      attempt++ === 0 ? problem(500, 'INTERNAL_ERROR') : languagesResponse(),
  })
  open()

  // when
  await fillForm('Anna Smith', 'anna@example.com', '')
  const dialog = within(screen.getByRole('dialog'))
  const alert = await dialog.findByRole('alert')
  const retry = dialog.getByRole('button', { name: en.ui.tryAgain })
  expect(alert.textContent).toBe(en.languages.loadFailed)
  expect(alert.contains(retry)).toBe(false)
  expect(retry.classList.contains(buttonStyles.secondary)).toBe(true)
  expect(submitButton().classList.contains(buttonStyles.primary)).toBe(true)
  fireEvent.click(submitButton())
  await screen.findByText(en.languages.required)
  fireEvent.click(retry)

  // then
  expect(calls('POST')).toHaveLength(0)
  await screen.findByRole('option', { name: 'German' })
  expect(screen.queryByText(en.languages.loadFailed)).toBeNull()
  expect(
    screen.getByLabelText<HTMLInputElement>(en.adminTeachers.create.name).value,
  ).toBe('Anna Smith')
  expect(
    screen.getByLabelText<HTMLInputElement>(en.adminTeachers.create.email)
      .value,
  ).toBe('anna@example.com')
  expect(languageOptions()).toEqual(['English', 'German', 'Russian'])
})

test('[web-admin-teachers/R2-S14] A language with no name shows its code', async () => {
  // given
  backend({
    list: () => jsonPage([]),
    languages: () => languagesResponse(['de', 'sv']),
  })
  open()

  // when
  await openDialog()
  await screen.findByRole('option', { name: 'German' })

  // then
  expect(languageOptions()).toEqual(['German', 'sv'])
})

test('A blank name and a missing language are shown together', async () => {
  // given
  backend({ list: () => jsonPage([]) })
  open()
  await fillForm('', 'anna@example.com', '')
  await screen.findByRole('option', { name: 'German' })

  // when
  fireEvent.click(submitButton())

  // then both errors are shown and nothing is sent
  expect(await screen.findByText(en.languages.required)).toBeTruthy()
  expect(screen.getByText(en.fieldErrors.REQUIRED)).toBeTruthy()
  expect(calls('POST')).toHaveLength(0)
})

test('[web-client/R23-S1] The plus of Add teacher uses the set plus', async () => {
  // given a logged-in admin on /admin
  backend({ list: () => jsonPage([]) })
  open()

  // when the Add teacher button is read by role and name
  const button = await addButton()

  // then its first child is a hidden svg, followed by the label
  const icon = button.firstElementChild!
  expect(icon.tagName.toLowerCase()).toBe('svg')
  expect(icon.getAttribute('aria-hidden')).toBe('true')
  expect(icon.getAttribute('focusable')).toBe('false')
  expect(button.textContent).toBe(en.adminTeachers.add)
  expect(icon.nextSibling?.textContent).toBe(en.adminTeachers.add)

  // and its path is the set's plus
  expect(icon.querySelector('path')?.getAttribute('d')).toBe('M10 4v12M4 10h12')
})

test('[web-client/R23-S2] Create teacher and the other dialog buttons have no icon', async () => {
  // given a teacher is available and Add teacher is open
  backend({ list: () => jsonPage([teacher()]) })
  open()
  const dialog = await openDialog()

  // when the dialog's buttons are read by role and name,
  // then the header Close has the shared icon and the footer buttons have none
  function expectOnlyCloseIcon(modal: HTMLElement, labels: string[]) {
    const buttons = within(modal)
    const close = buttons.getByRole('button', { name: en.ui.closeDialog })
    const icon = close.querySelector('svg')
    expect(icon?.querySelector('path')?.getAttribute('d')).toBe(
      'M5 5l10 10M15 5L5 15',
    )
    expect(icon?.getAttribute('aria-hidden')).toBe('true')
    expect(icon?.getAttribute('focusable')).toBe('false')
    for (const name of labels) {
      expect(
        buttons.getByRole('button', { name }).querySelector('svg'),
      ).toBeNull()
    }
  }
  expectOnlyCloseIcon(dialog, [
    en.adminTeachers.create.cancel,
    en.adminTeachers.create.submit,
  ])
  const close = within(dialog).getByRole('button', { name: en.ui.closeDialog })
  fireEvent.click(close)
  fireEvent.click(deactivateButton(await rowOf('Anna Smith')))
  expectOnlyCloseIcon(await screen.findByRole('dialog'), [
    en.adminTeachers.deactivate.cancel,
    en.adminTeachers.deactivate.confirm,
  ])
})

test('[web-client/R27-S1] Add teacher and Create teacher are the accent primary', async () => {
  // given a logged-in admin on /admin
  backend({ list: () => jsonPage([]) })
  open()

  // when the two buttons are read by role and name
  const add = await addButton()
  await openDialog()
  const create = submitButton()

  // then each has the primary class of Button and no other variant class
  for (const button of [add, create]) {
    expect(button.className).toContain(buttonStyles.primary)
    expect(button.className).not.toContain(buttonStyles.secondary)
    expect(button.className).not.toContain(buttonStyles.danger)
  }

  // and the primary rule fills with the accent and sets the on-accent text
  const css = readFileSync(
    `${import.meta.dirname}/../ui/Button.module.css`,
    'utf8',
  )
  const primary = /\.primary\s*\{([^}]*)\}/.exec(css)?.[1] ?? ''
  expect(primary).toContain('color: var(--color-on-accent);')
  expect(primary).toContain('background: var(--color-accent);')
})

test('[web-client/R27-S4] Deactivate uses danger text in the row and danger fill in the dialog', async () => {
  // given an admin page with an active teacher
  world([teacher()], {})
  open()
  const row = await rowOf('Anna Smith')

  // when the row action is read by role and name and opens the confirmation
  const button = deactivateButton(row)
  fireEvent.click(button)
  const dialog = await screen.findByRole('dialog')
  const confirm = within(dialog).getByRole('button', {
    name: en.adminTeachers.deactivate.confirm,
  })

  // then the row has the danger text variant and the confirmation has the fill
  expect(button.classList).toContain(buttonStyles.dangerText)
  expect(button.classList).not.toContain(buttonStyles.danger)
  expect(confirm.classList).toContain(buttonStyles.danger)
  expect(confirm.classList).not.toContain(buttonStyles.dangerText)
})

test('[web-client/R28-S3] The time zone select of the Add teacher dialog has the shared chevron', async () => {
  // given the Add teacher dialog is open
  backend({ list: () => jsonPage([]) })
  open()
  const dialog = await openDialog()

  // when the arrow of the time zone select is read
  const select = within(dialog).getByLabelText(en.adminTeachers.create.timeZone)
  const arrow = select.parentElement!.querySelector('[data-select-arrow]')!

  // then it is hidden and holds only the chevron svg of the icon table
  expect(arrow.getAttribute('aria-hidden')).toBe('true')
  expect(arrow.querySelectorAll('svg')).toHaveLength(1)
  expect(arrow.querySelector('svg path')?.getAttribute('d')).toBe(
    'M5 8l5 5 5-5',
  )
  expect(arrow.querySelector('svg')?.getAttribute('class')).toBe(
    iconStyles.default,
  )
})

test('[web-client/R29-S3] Create teacher shows its busy label while the request runs and its idle label after a failure', async () => {
  // given a create request that is held
  let finish: (response: Response) => void = () => {}
  backend({
    list: () => jsonPage([]),
    create: () =>
      new Promise<Response>((resolve) => {
        finish = resolve
      }) as unknown as Response,
  })
  open()
  await fillForm('Anna Smith', 'anna@example.com')
  const idle = submitButton()
  expect(idle.getAttribute('aria-busy')).toBeNull()

  // when the form is submitted
  fireEvent.click(idle)

  // then the same button is found by its busy label, disabled and marked busy
  await waitFor(() => expect(busySubmitButton().disabled).toBe(true))
  const busy = busySubmitButton()
  expect(busy).toBe(idle)
  expect(busy.getAttribute('aria-busy')).toBe('true')
  expect(
    screen.queryByRole('button', { name: en.adminTeachers.create.submit }),
  ).toBeNull()

  // and when the request fails it is found by its idle label again
  finish(problem(500, 'INTERNAL_ERROR'))
  expect(await screen.findByText(en.errors.INTERNAL_ERROR)).toBeTruthy()
  expect(submitButton().disabled).toBe(false)
  expect(submitButton().getAttribute('aria-busy')).toBeNull()
})

test.each([
  ['an invite link', false, 'inviteLink'],
  ['a reset link', true, 'resetLink'],
] as const)(
  '[web-client/R29-S4] The pressed row button shows the busy label of %s and the row waits',
  async (_name, hasPassword, key) => {
    // given a request for a link that is held
    world([teacher({ hasPassword })], {
      [RESET]: () => new Promise<Response>(() => {}),
    })
    open()
    const row = await rowOf('Anna Smith')
    const pressed = row.getByRole<HTMLButtonElement>('button', {
      name: en.adminTeachers.actions[key],
    })

    // when it is pressed
    fireEvent.click(pressed)

    // then it shows its own busy label with aria-busy
    await waitFor(() =>
      expect(
        row.getByRole('button', { name: en.adminTeachers.busy[key] }),
      ).toBe(pressed),
    )
    expect(pressed.disabled).toBe(true)
    expect(pressed.getAttribute('aria-busy')).toBe('true')

    // and the other button of the row keeps its label, is disabled and is not busy
    const other = deactivateButton(row)
    expect(other.disabled).toBe(true)
    expect(other.getAttribute('aria-busy')).toBeNull()
  },
)

test('[web-client/R29-S4] Reactivate shows its busy label and the other row buttons are not busy', async () => {
  // given a deactivated teacher and a reactivate request that is held
  world([teacher({ active: false })], {
    [REACTIVATE]: () => new Promise<Response>(() => {}),
  })
  open()
  const row = await rowOf('Anna Smith')
  const pressed = row.getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.actions.reactivate,
  })

  // when it is pressed
  fireEvent.click(pressed)

  // then it shows its own busy label with aria-busy
  await waitFor(() =>
    expect(
      row.getByRole('button', { name: en.adminTeachers.busy.reactivate }),
    ).toBe(pressed),
  )
  expect(pressed.disabled).toBe(true)
  expect(pressed.getAttribute('aria-busy')).toBe('true')
  expect(
    row
      .getAllByRole('button')
      .filter((button) => button.getAttribute('aria-busy') === 'true'),
  ).toHaveLength(1)
})

test('[web-client/R29-S4] Deactivate shows its busy label, Keep active keeps its label and is disabled', async () => {
  // given the deactivate dialog and a request that is held
  world([teacher()], { [DEACTIVATE]: () => new Promise<Response>(() => {}) })
  open()
  const row = await rowOf('Anna Smith')
  fireEvent.click(deactivateButton(row))
  const dialog = await screen.findByRole('dialog')
  const confirm = within(dialog).getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.deactivate.confirm,
  })

  // when Confirm is pressed
  fireEvent.click(confirm)

  // then it shows its busy label with aria-busy
  await waitFor(() =>
    expect(
      within(dialog).getByRole('button', {
        name: en.adminTeachers.deactivate.confirming,
      }),
    ).toBe(confirm),
  )
  expect(confirm.disabled).toBe(true)
  expect(confirm.getAttribute('aria-busy')).toBe('true')

  // and Cancel keeps its label, is disabled and is not busy
  const cancel = within(dialog).getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.deactivate.cancel,
  })
  expect(cancel.disabled).toBe(true)
  expect(cancel.getAttribute('aria-busy')).toBeNull()
})

test('A bare-array teacher list answer shows the load-error state, not the empty state', async () => {
  listBody(() => json([teacher()]))
  open()

  expect(await screen.findByRole('alert')).toBeTruthy()
  expect(screen.queryByText(en.adminTeachers.empty)).toBeNull()
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
})

// A list stub that answers every list request with `body`.
function listBody(body: () => Response) {
  fetchMock.mockImplementation((url: string) => {
    const path = url.replace('/api/', '').split('?')[0]
    if (path === 'me') {
      return Promise.resolve(json(admin))
    }
    if (path === 'admin/teachers') {
      return Promise.resolve(body())
    }
    return Promise.resolve(problem(404, 'NOT_FOUND'))
  })
}

// ---- Search and the page in the URL (R1-S10 to R1-S12, R6) ----

let navigateTo: NavigateFunction

// Shows the location and how it was reached, and lets a test navigate (Back is `-1`).
function Probe() {
  const location = useLocation()
  const type = useNavigationType()
  const navigate = useNavigate()
  useLayoutEffect(() => {
    navigateTo = navigate
  })
  return (
    <output data-testid="location">{`${location.pathname}${location.search}|${type}`}</output>
  )
}

function openAt(entries: string[], index = entries.length - 1) {
  return render(
    <MemoryRouter initialEntries={entries} initialIndex={index}>
      <App />
      <Probe />
    </MemoryRouter>,
  )
}

function here() {
  return screen.getByTestId('location').textContent
}

async function go(to: string | number) {
  await act(async () => {
    void (typeof to === 'number' ? navigateTo(to) : navigateTo(to))
  })
}

type ListHandler = (params: URLSearchParams) => Response | Promise<Response>

// Answers /api/me as the admin and every list request from `list` (by its query), and other
// requests from `others` (keyed "METHOD path"), else 404.
function listBackend(list: ListHandler, others: Record<string, Handler> = {}) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const [path, query = ''] = url.replace('/api/', '').split('?')
    if (path === 'me') {
      return Promise.resolve(json(admin))
    }
    if (path === 'languages') {
      return Promise.resolve(languagesResponse())
    }
    const other = others[`${method} ${path}`]
    if (other) {
      return Promise.resolve(other())
    }
    if (path === 'admin/teachers' && method === 'GET') {
      return Promise.resolve(list(new URLSearchParams(query)))
    }
    return Promise.resolve(problem(404, 'NOT_FOUND'))
  })
}

function listRequests() {
  return calls('GET').map(
    (call) => new URLSearchParams(String(call[0]).split('?')[1] ?? ''),
  )
}

function lastRequest() {
  return listRequests().at(-1)!
}

function people(count: number, prefix = 'Person') {
  return Array.from({ length: count }, (_, index) =>
    teacher({
      id: String(100 + index),
      name: `${prefix} ${String(index + 1).padStart(2, '0')}`,
      email: `${prefix.toLowerCase()}${index + 1}@example.com`,
    }),
  )
}

// A backend with `all` teachers that pages and filters by `q` (name or email) like the real one.
function searchable(all: ReturnType<typeof teacher>[]) {
  return (params: URLSearchParams) => {
    const q = (params.get('q') ?? '').toLowerCase()
    const matching = all.filter(
      (item) =>
        q === '' ||
        String(item.name).toLowerCase().includes(q) ||
        String(item.email).toLowerCase().includes(q),
    )
    const size = Number(params.get('size'))
    const from = Number(params.get('page')) * size
    return json({
      items: matching.slice(from, from + size),
      total: matching.length,
    })
  }
}

function searchBox() {
  return screen.getByLabelText<HTMLInputElement>(en.adminTeachers.search.label)
}

function type(text: string) {
  fireEvent.change(searchBox(), { target: { value: text } })
}

function enter() {
  return fireEvent.submit(searchBox().closest('form')!)
}

function pause(ms = 400) {
  return act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)))
}

// The page's own status region (the frame and the issued-link box have others). The page's
// second region announces the mailed-link notice (R8-S10) and comes after it.
function statusRegion() {
  const regions = within(screen.getByRole('main'))
    .getAllByRole('status')
    .filter((status) => !status.closest('section'))
  expect(regions).toHaveLength(2)
  return regions[0]
}

function listArea() {
  return screen.getByRole('table').parentElement!
}

test.each(['list', 'create', 'new link', 'reactivate'] as const)(
  '[web-admin-teachers/R1-S5] A 401 on any other request of the page ends the session (%s)',
  async (request) => {
    // given the request of this run is answered with 401
    const expired = () => problem(401, 'UNAUTHENTICATED')
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      const path = url.replace('/api/', '').split('?')[0]
      const method = init?.method ?? 'GET'
      if (path === 'me') {
        return Promise.resolve(json(admin))
      }
      if (path === 'languages') {
        return Promise.resolve(languagesResponse())
      }
      if (path === 'admin/teachers' && method === 'GET') {
        return Promise.resolve(
          request === 'list'
            ? expired()
            : jsonPage([teacher({ active: request !== 'reactivate' })]),
        )
      }
      return Promise.resolve(expired())
    })
    window.history.pushState({}, '', '/admin')
    render(
      <BrowserRouter>
        <App />
      </BrowserRouter>,
    )

    // when
    if (request === 'create') {
      await fillForm('Zed Zane', 'zed@example.com')
      fireEvent.click(submitButton())
    } else if (request !== 'list') {
      const row = await rowOf('Anna Smith')
      fireEvent.click(
        row.getByRole('button', {
          name:
            request === 'new link'
              ? en.adminTeachers.actions.resetLink
              : en.adminTeachers.actions.reactivate,
        }),
      )
    }

    // then
    expect(
      await screen.findByRole('heading', { name: en.login.title }),
    ).toBeTruthy()
    expect(screen.getByText(en.login.sessionEnded)).toBeTruthy()
  },
)

test('[web-admin-teachers/R1-S10] The list is one page and the count is the total', async () => {
  // given 25 teachers
  listBackend(searchable(people(25)))

  // when
  openAt(['/admin'])
  await screen.findByText('Person 01')

  // then one request for the first page, 20 rows, the total as the count
  expect(listRequests()).toHaveLength(1)
  expect(lastRequest().get('page')).toBe('0')
  expect(lastRequest().get('size')).toBe('20')
  expect(lastRequest().has('q')).toBe(false)
  expect(teacherRows()).toHaveLength(20)
  expect(pageHeader().getByText('25', { exact: true })).toBeTruthy()
})

test.each(['reset link', 'deactivate', 'try again'] as const)(
  '[web-admin-teachers/R1-S11] A reload keeps the current search and page (%s)',
  async (how) => {
    // given /admin?q=an&page=2
    let failing = false
    listBackend(
      () =>
        failing
          ? problem(500, 'INTERNAL_ERROR')
          : json({ items: [teacher()], total: 25 }),
      {
        [RESET]: () => {
          failing = how === 'try again'
          return json({ link: 'https://x.test/set#token=anna' }, 201)
        },
        [DEACTIVATE]: () => json({}, 204),
      },
    )
    openAt(['/admin?q=an&page=2'])
    const anna = await rowOf('Anna Smith')

    // when
    if (how === 'deactivate') {
      fireEvent.click(deactivateButton(anna))
      fireEvent.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
          name: en.adminTeachers.deactivate.confirm,
        }),
      )
    } else {
      fireEvent.click(
        anna.getByRole('button', { name: en.adminTeachers.actions.resetLink }),
      )
    }
    if (how === 'try again') {
      await screen.findByRole('alert')
      failing = false
      fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
    }

    // then every list request carries the view and the URL is unchanged
    await waitFor(() => expect(listRequests().length).toBeGreaterThan(1))
    await pause(50)
    for (const params of listRequests()) {
      expect(params.get('q')).toBe('an')
      expect(params.get('page')).toBe('1')
      expect(params.get('size')).toBe('20')
    }
    expect(here()).toBe('/admin?q=an&page=2|POP')
  },
)

test.each([
  ['reset link', 'view'],
  ['create', 'view'],
  ['reset link', 'search'],
] as const)(
  '[web-admin-teachers/R1-S12] A reload after a view change carries the new view (%s, %s)',
  async (action, change) => {
    // given an action held while the page is page 1
    let release!: (response: Response) => void
    const held = new Promise<Response>((resolve) => {
      release = resolve
    })
    const all = people(45)
    const answer = searchable(all)
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      const [path, query = ''] = url.replace('/api/', '').split('?')
      if (path === 'me') return Promise.resolve(json(admin))
      if (path === 'languages') return Promise.resolve(languagesResponse())
      if (path === 'admin/teachers' && method === 'POST') return held
      if (path.endsWith('reset-link')) return held
      if (path === 'admin/teachers') {
        return Promise.resolve(answer(new URLSearchParams(query)))
      }
      return Promise.resolve(problem(404, 'NOT_FOUND'))
    })
    openAt(['/admin?page=1'])
    await screen.findByText('Person 01')
    if (action === 'create') {
      await fillForm('Zoe Young', 'zoe@example.com')
      fireEvent.click(submitButton())
    } else {
      fireEvent.click(
        (await rowOf('Person 01')).getByRole('button', {
          name: en.adminTeachers.actions.resetLink,
        }),
      )
    }

    // when the view changes and then the held request ends
    if (change === 'view') {
      await go('/admin?page=2')
      await screen.findByText('Person 21')
    } else {
      type('person 3')
      await waitFor(() => expect(here()).toContain('q=person+3'))
    }
    const before = listRequests().length
    release(
      action === 'create'
        ? json({ id: '999', setPasswordLink: 'https://x.test/s#t=1' }, 201)
        : json({ link: 'https://x.test/set#token=1' }, 201),
    )

    // then the reload that follows carries the new view
    await waitFor(() => expect(listRequests().length).toBeGreaterThan(before))
    // (a create also sends the by-email lookup, size 100, after the reload)
    const reload = listRequests()
      .filter((params) => params.get('size') === '20')
      .at(-1)!
    if (change === 'view') {
      expect(reload.get('page')).toBe('1')
      expect(reload.has('q')).toBe(false)
      expect(here()).toBe('/admin?page=2|PUSH')
      expect(await screen.findByText('Person 21')).toBeTruthy()
      expect(screen.queryByText('Person 01')).toBeNull()
    } else {
      expect(reload.get('q')).toBe('person 3')
      expect(reload.get('page')).toBe('0')
    }
  },
)

test('[web-admin-teachers/R6-S1] The search field of the list is named for teachers', async () => {
  // given the admin opens /admin
  listBackend(searchable(people(3)))
  openAt(['/admin'])

  // when the page is loaded
  const field = await screen.findByRole<HTMLInputElement>('searchbox', {
    name: 'Search teachers by name or email',
  })

  // then it is the labelled field of the search landmark
  expect(screen.getByRole('search').contains(field)).toBe(true)
  expect(field.hasAttribute('placeholder')).toBe(false)
  expect(field.maxLength).toBe(200)
  try {
    await act(() => i18n.changeLanguage('ru'))
    expect(
      screen.getByRole('searchbox', {
        name: 'Поиск учителей по имени или электронной почте',
      }),
    ).toBe(field)
  } finally {
    await act(() => i18n.changeLanguage('en'))
  }
})

test('[web-admin-teachers/R6-S2] Typing searches after a pause', async () => {
  // given
  listBackend(searchable(people(30)))
  openAt(['/admin'])
  await screen.findByText('Person 01')

  // when the admin types "ann" one character at a time, then pauses
  type('a')
  await pause(100)
  type('an')
  await pause(100)
  type('ann')
  expect(listRequests()).toHaveLength(1)
  await waitFor(() => expect(listRequests()).toHaveLength(2))
  await pause()

  // then one request, with q and page 0, and the URL replaced
  expect(listRequests()).toHaveLength(2)
  expect(lastRequest().get('q')).toBe('ann')
  expect(lastRequest().get('page')).toBe('0')
  expect(here()).toBe('/admin?q=ann|REPLACE')
})

test('[web-admin-teachers/R6-S3] Enter searches at once', async () => {
  // given
  listBackend(searchable(people(30)))
  openAt(['/admin'])
  await screen.findByText('Person 01')
  searchBox().focus()
  type('ann')

  // when
  const notPrevented = enter()

  // then the request is sent at once, once, and focus stays in the field
  expect(notPrevented).toBe(false)
  await waitFor(() => expect(listRequests()).toHaveLength(2))
  expect(lastRequest().get('q')).toBe('ann')
  await pause()
  expect(listRequests()).toHaveLength(2)
  expect(document.activeElement).toBe(searchBox())
})

test('[web-admin-teachers/R6-S4] The search is kept in the URL', async () => {
  // given a search that was left by going forward
  listBackend(searchable(people(30)))

  // when the page is opened with it (a reload), and by going Back to it
  openAt(['/admin?q=person+1', '/admin'], 1)
  await screen.findByText('Person 02')
  await go(-1)

  // then the field holds the text, the request carries it and the rows are its rows
  await waitFor(() => expect(searchBox().value).toBe('person 1'))
  await waitFor(() => expect(lastRequest().get('q')).toBe('person 1'))
  expect(await screen.findByText('Person 10')).toBeTruthy()
  expect(screen.queryByText('Person 02')).toBeNull()
})

test.each([
  ['a blank value', '?q=%20%20', '', '/admin'],
  [
    '250 letters',
    `?q=${'a'.repeat(250)}`,
    'a'.repeat(200),
    `/admin?q=${'a'.repeat(200)}`,
  ],
  [
    '199 letters and an emoji',
    `?q=${'a'.repeat(199)}%F0%9F%98%80`,
    'a'.repeat(199),
    `/admin?q=${'a'.repeat(199)}`,
  ],
])(
  '[web-admin-teachers/R6-S5] The search text is cleaned (%s)',
  async (_name, query, sent, url) => {
    // given
    listBackend(() => json({ items: [teacher()], total: 1 }))

    // when
    openAt([`/admin${query}`])
    await screen.findByText('Anna Smith')

    // then
    expect(listRequests()).toHaveLength(1)
    expect(lastRequest().get('q') ?? '').toBe(sent)
    expect(lastRequest().has('q')).toBe(sent !== '')
    expect(searchBox().value).toBe(sent)
    await waitFor(() => expect(here()).toBe(`${url}|REPLACE`))
    expect(screen.queryByRole('alert')).toBeNull()
  },
)

test.each(['empty', 'error'] as const)(
  '[web-admin-teachers/R6-S6] The field stays when there are no teachers or the load fails (%s)',
  async (state) => {
    // given
    listBackend(() =>
      state === 'empty'
        ? json({ items: [], total: 0 })
        : problem(500, 'INTERNAL_ERROR'),
    )

    // when
    openAt(['/admin'])

    // then
    if (state === 'empty') {
      await screen.findByText(en.adminTeachers.empty)
    } else {
      await screen.findByRole('alert')
    }
    expect(
      within(screen.getByRole('search')).getByLabelText(
        en.adminTeachers.search.label,
      ),
    ).toBeTruthy()
    expect(screen.queryByText(/^No teachers match/)).toBeNull()
  },
)

test('[web-admin-teachers/R6-S7] A search with no result', async () => {
  // given
  listBackend(searchable(people(5)))
  openAt(['/admin'])
  await screen.findByText('Person 01')

  // when
  type('zzz')

  // then
  const message = await screen.findByText('No teachers match “zzz”.')
  const clear = screen.getByRole('button', {
    name: en.adminTeachers.search.clear,
  })
  expect(clear.classList.contains(buttonStyles.secondary)).toBe(true)
  expect(message.closest('[aria-busy]')).toBe(clear.closest('[aria-busy]'))
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.queryByText(en.adminTeachers.empty)).toBeNull()
  expect(pageHeader().getByText('0', { exact: true })).toBeTruthy()
})

test('[web-admin-teachers/R6-S8] Clear search', async () => {
  // given the no-match state of /admin?q=zzz&page=2
  listBackend(searchable(people(5)))
  openAt(['/admin?q=zzz&page=2'])
  const clear = await screen.findByRole('button', {
    name: en.adminTeachers.search.clear,
  })

  // when
  fireEvent.click(clear)

  // then the field is empty and focused, the URL has neither, page 1 without a search loads
  expect(searchBox().value).toBe('')
  expect(document.activeElement).toBe(searchBox())
  await screen.findByText('Person 01')
  expect(here()).toBe('/admin|REPLACE')
  expect(lastRequest().has('q')).toBe(false)
  expect(lastRequest().get('page')).toBe('0')
  expect(
    screen.queryByRole('button', { name: en.adminTeachers.search.clear }),
  ).toBeNull()
  expect(statusRegion().textContent).toBe('5 teachers found')
})

test('[web-admin-teachers/R6-S9] A search is announced once', async () => {
  // given a loaded page with an empty status region
  // a response takes a moment, as on a network: the clear and the message are separate renders
  const answer = searchable(people(8, 'Ann'))
  listBackend(
    (params) =>
      new Promise<Response>((resolve) =>
        setTimeout(() => resolve(answer(params)), 20),
      ),
    {
      'POST admin/users/100/reset-link': () =>
        json({ link: 'https://x.test/set#token=1' }, 201),
    },
  )
  openAt(['/admin'])
  await screen.findByText('Ann 01')
  const region = statusRegion()
  const seen: string[] = []
  new MutationObserver(() => seen.push(region.textContent ?? '')).observe(
    region,
    {
      childList: true,
      characterData: true,
      subtree: true,
    },
  )
  expect(region.textContent).toBe('')
  expect(region.contains(pageHeader().getByText('8', { exact: true }))).toBe(
    false,
  )

  // when a row action runs, nothing is announced
  fireEvent.click(
    (await rowOf('Ann 01')).getByRole('button', {
      name: en.adminTeachers.actions.resetLink,
    }),
  )
  await screen.findByDisplayValue('https://x.test/set#token=1')
  expect(region.textContent).toBe('')

  // and a search with 3 results is announced, then one with none
  type('ann 0')
  await waitFor(() => expect(region.textContent).toBe('8 teachers found'))
  type('zzz')
  await waitFor(() =>
    expect(region.textContent).toBe(en.adminTeachers.search.noMatchStatus),
  )
  const noMatch = screen.getByText('No teachers match “zzz”.')
  expect(region.contains(noMatch)).toBe(false)

  // and the same result twice announces twice
  type('yyy')
  await waitFor(() =>
    expect(
      seen.filter((text) => text === en.adminTeachers.search.noMatchStatus),
    ).toHaveLength(2),
  )
  expect(seen).toContain('')
})

test('[web-admin-teachers/R6-S9] A failed search leaves the region empty and the plural forms follow the language', async () => {
  // given a backend that answers a search by the number of teachers its text names
  let failing = true
  const counts: Record<string, number> = {
    one: 1,
    few: 3,
    many: 5,
    twentyone: 21,
  }
  listBackend((params) => {
    const q = params.get('q') ?? ''
    if (q === 'bad' && failing) return problem(500, 'INTERNAL_ERROR')
    const items = people(q in counts ? counts[q] : 21)
    return json({ items, total: items.length })
  })
  openAt(['/admin'])
  await screen.findByText('Person 01')

  // when a search fails
  type('bad')
  await screen.findByRole('alert')

  // then the region is empty
  expect(statusRegion().textContent).toBe('')

  // and it stays empty after Try again succeeds
  failing = false
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  await screen.findByText('Person 01')
  expect(statusRegion().textContent).toBe('')

  // and in Russian the plural forms of 1, 3, 5 and 21 are used
  await act(async () => {
    await i18n.changeLanguage('ru')
  })
  try {
    const expected: [string, string][] = [
      ['one', 'Найден 1 учитель'],
      ['few', 'Найдено 3 учителя'],
      ['many', 'Найдено 5 учителей'],
      ['twentyone', 'Найден 21 учитель'],
    ]
    for (const [text, message] of expected) {
      fireEvent.change(
        screen.getByLabelText<HTMLInputElement>(ru.adminTeachers.search.label),
        { target: { value: text } },
      )
      await waitFor(() => expect(statusRegion().textContent).toBe(message))
    }
  } finally {
    await act(async () => {
      await i18n.changeLanguage('en')
    })
  }
})

test('[web-admin-teachers/R6-S10] Old content stays while a new search loads', async () => {
  // given the list is shown and the response to a new search is held
  let release!: (response: Response) => void
  const held = new Promise<Response>((resolve) => {
    release = resolve
  })
  const answer = searchable(people(5))
  listBackend((params) =>
    params.get('q') === 'person 3' ? held : answer(params),
  )
  openAt(['/admin'])
  await screen.findByText('Person 01')

  // when
  type('person 3')
  await waitFor(() => expect(listRequests()).toHaveLength(2))

  // then the rows and count stay, busy, with no spinner or loading text
  await waitFor(() => expect(listArea().getAttribute('aria-busy')).toBe('true'))
  expect(teacherRows()).toHaveLength(5)
  expect(pageHeader().getByText('5', { exact: true })).toBeTruthy()
  expect(screen.queryByText(en.ui.loading)).toBeNull()

  // and the response replaces them
  release(json({ items: [people(5)[2]], total: 1 }))
  await waitFor(() => expect(teacherRows()).toHaveLength(1))
  expect(pageHeader().getByText('1', { exact: true })).toBeTruthy()
  expect(document.querySelector('[aria-busy]')).toBeNull()
})

test('[web-admin-teachers/R6-S10] The no-match text stays with its old query while a new search loads', async () => {
  // given the no-match state and a held next search
  let release!: (response: Response) => void
  const held = new Promise<Response>((resolve) => {
    release = resolve
  })
  listBackend((params) =>
    params.get('q') === 'yyy' ? held : json({ items: [], total: 0 }),
  )
  openAt(['/admin?q=zzz'])
  await screen.findByText('No teachers match “zzz”.')

  // when
  type('yyy')
  await waitFor(() => expect(listRequests()).toHaveLength(2))

  // then
  const message = screen.getByText('No teachers match “zzz”.')
  expect(message.closest('[aria-busy]')?.getAttribute('aria-busy')).toBe('true')
  expect(
    screen.getByRole('button', { name: en.adminTeachers.search.clear }),
  ).toBeTruthy()
  release(json({ items: [], total: 0 }))
  expect(await screen.findByText('No teachers match “yyy”.')).toBeTruthy()
})

test('[web-admin-teachers/R6-S11] A failed search removes the stale rows', async () => {
  // given
  let failing = true
  const answer = searchable(people(5))
  listBackend((params) =>
    params.get('q') === 'person 03' && failing
      ? problem(500, 'INTERNAL_ERROR')
      : answer(params),
  )
  openAt(['/admin'])
  await screen.findByText('Person 01')

  // when the search fails
  type('person 03')
  const alert = await screen.findByRole('alert')

  // then the rows and count are gone and the field keeps the text
  expect(alert.textContent).toBe(en.errors.INTERNAL_ERROR)
  expect(screen.queryByRole('table')).toBeNull()
  expect(pageHeader().queryByText(/^\d+$/)).toBeNull()
  expect(searchBox().value).toBe('person 03')

  // and Try again loads the search and moves focus to the field
  failing = false
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  await screen.findByText('Person 03')
  expect(lastRequest().get('q')).toBe('person 03')
  expect(document.activeElement).toBe(searchBox())
})

test('[web-admin-teachers/R6-S12] Searching does not move focus to the heading', async () => {
  // given
  listBackend(searchable(people(5)))
  openAt(['/admin'])
  await screen.findByText('Person 01')
  searchBox().focus()

  // when
  type('person 02')
  enter()
  await waitFor(() => expect(listRequests()).toHaveLength(2))
  await waitFor(() => expect(teacherRows()).toHaveLength(1))

  // then
  await waitForFocus(() => searchBox())
  expect(document.activeElement).not.toBe(
    screen.getByRole('heading', { level: 1 }),
  )
})

test('[web-admin-teachers/R6-S26] Back or the rail link during the typing pause wins', async () => {
  // given the admin types "ann" and the pause has not passed
  listBackend(searchable(people(5)))
  openAt(['/admin?q=person+2', '/admin'], 1)
  await screen.findByText('Person 01')
  type('ann')

  // when the admin goes Back
  await go(-1)
  await pause()

  // then no request with q=ann is sent, the URL is the one navigated to, the field follows
  expect(listRequests().some((params) => params.get('q') === 'ann')).toBe(false)
  expect(here()).toBe('/admin?q=person+2|POP')
  expect(searchBox().value).toBe('person 2')

  // and the rail link cancels it too
  type('bob')
  await go('/admin')
  await pause()
  expect(listRequests().some((params) => params.get('q') === 'bob')).toBe(false)
  expect(here()).toBe('/admin|PUSH')
  expect(searchBox().value).toBe('')
})

test('[web-admin-teachers/R6-S27] The field follows the URL and its own commit leaves it alone', async () => {
  // given a search kept in history
  listBackend(searchable(people(5)))
  openAt(['/admin', '/admin?q=person'], 1)
  await waitFor(() => expect(searchBox().value).toBe('person'))

  // when Back goes to a URL without q, and Forward returns
  await go(-1)
  await waitFor(() => expect(searchBox().value).toBe(''))
  await go(1)

  // then the field follows
  await waitFor(() => expect(searchBox().value).toBe('person'))

  // and the commit of "person " does not trim the text the admin goes on typing
  type('person ')
  await waitFor(() =>
    expect(listRequests().some((p) => p.get('q') === 'person')).toBe(true),
  )
  type('person 3')
  await pause()
  expect(searchBox().value).toBe('person 3')
  expect(lastRequest().get('q')).toBe('person 3')
})

test('[web-admin-teachers/R6-S28] A search equal to the URL does nothing', async () => {
  // given
  listBackend(searchable(people(60, 'Ann')))
  openAt(['/admin?q=ann&page=3'])
  await screen.findByText('Ann 41')
  const requests = listRequests().length

  // when Enter is pressed with "ann", and a character is typed and deleted
  enter()
  type('anna')
  type('ann')
  await pause()

  // then nothing is sent and the URL stays
  expect(listRequests()).toHaveLength(requests)
  expect(here()).toBe('/admin?q=ann&page=3|POP')
})

// ---- The pager (R6-S14 to R6-S25, R6-S29, R6-S30) ----

function pagers() {
  return screen.queryAllByRole('navigation', {
    name: en.adminTeachers.pager.label,
  })
}

function pagerButton(bar: 0 | 1, which: 'previous' | 'next') {
  return within(pagers()[bar]).getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.pager[which],
  })
}

function press(button: HTMLButtonElement, focused = true) {
  if (focused) button.focus()
  fireEvent.click(button)
}

function held() {
  let release!: () => void
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  return { promise, release }
}

test('[web-admin-teachers/R6-S14] The pager shows the page and is hidden for one page', async () => {
  // given 45 teachers
  listBackend(searchable(people(45)))

  // when the admin opens /admin
  openAt(['/admin'])
  await screen.findByText('Person 01')

  // then two pagers read "Page 1 of 3", Previous is disabled and Next is enabled
  expect(pagers()).toHaveLength(2)
  for (const bar of [0, 1] as const) {
    expect(pagers()[bar].textContent).toContain('Page 1 of 3')
    expect(pagerButton(bar, 'previous').disabled).toBe(true)
    expect(pagerButton(bar, 'next').disabled).toBe(false)
  }

  // and a search with 6 results shows no pager
  type('person 4')
  enter()
  await waitFor(() => expect(teacherRows()).toHaveLength(6))
  expect(pagers()).toHaveLength(0)
  expect(screen.queryByText(/Page 1 of/)).toBeNull()
})

test('[web-admin-teachers/R6-S15] Next shows the next page and the URL follows', async () => {
  // given the response for page 2 is held
  const gate = held()
  const answer = searchable(people(45))
  listBackend((params) =>
    params.get('page') === '1'
      ? gate.promise.then(() => answer(params))
      : answer(params),
  )
  openAt(['/admin'])
  await screen.findByText('Person 01')

  // when Next is pressed in the top pager
  press(pagerButton(0, 'next'))

  // then the request, the URL and the text follow at once, and the old rows stay busy
  await waitFor(() => expect(lastRequest().get('page')).toBe('1'))
  expect(lastRequest().get('size')).toBe('20')
  expect(here()).toBe('/admin?page=2|PUSH')
  expect(pagers()[0].textContent).toContain('Page 2 of 3')
  expect(listArea().getAttribute('aria-busy')).toBe('true')
  expect(screen.getByText('Person 01')).toBeTruthy()
  await act(async () => gate.release())
  expect(await screen.findByText('Person 21')).toBeTruthy()
  expect(screen.queryByText('Person 01')).toBeNull()

  // and Back shows page 1 with the URL without page
  await go(-1)
  expect(await screen.findByText('Person 01')).toBeTruthy()
  expect(here()).toBe('/admin|POP')
})

test('[web-admin-teachers/R6-S16] The buttons are disabled at the ends and keep focus', async () => {
  // given page 2 of 3
  listBackend(searchable(people(45)))
  openAt(['/admin?page=2'])
  await screen.findByText('Person 21')

  // when Next is pressed with the keyboard
  press(pagerButton(0, 'next'))

  // then at once Next is disabled with the new text and focus is on Previous
  expect(pagerButton(0, 'next').disabled).toBe(true)
  expect(pagers()[0].textContent).toContain('Page 3 of 3')
  expect(document.activeElement).toBe(pagerButton(0, 'previous'))
  await screen.findByText('Person 41')

  // and Previous from page 3 to 2 keeps focus on it, from page 2 to 1 focus goes to Next
  press(pagerButton(0, 'previous'))
  expect(document.activeElement).toBe(pagerButton(0, 'previous'))
  await screen.findByText('Person 21')
  press(pagerButton(0, 'previous'))
  expect(pagerButton(0, 'previous').disabled).toBe(true)
  expect(document.activeElement).toBe(pagerButton(0, 'next'))
  await screen.findByText('Person 01')

  // and a press that left no focus on the button moves nothing
  ;(document.activeElement as HTMLElement).blur()
  press(pagerButton(0, 'next'), false)
  press(pagerButton(0, 'next'), false)
  await screen.findByText('Person 41')
  expect(pagerButton(0, 'next').disabled).toBe(true)
  expect(document.activeElement).toBe(document.body)
})

test('[web-admin-teachers/R6-S17] A bottom pager press scrolls to the list top', async () => {
  // given
  const scroll = vi.fn()
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    value: scroll,
  })
  try {
    listBackend(searchable(people(45)))
    openAt(['/admin'])
    await screen.findByText('Person 01')

    // when Next is pressed in the bottom pager with the keyboard
    press(pagerButton(1, 'next'))

    // then the list top is scrolled into view with no animation, and focus stays
    expect(scroll).toHaveBeenCalledTimes(1)
    expect(scroll).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' })
    expect(scroll.mock.contexts[0]).toBe(listArea())
    expect(document.activeElement).toBe(pagerButton(1, 'next'))

    // and a top press scrolls nothing
    press(pagerButton(0, 'next'))
    expect(scroll).toHaveBeenCalledTimes(1)
  } finally {
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  }
})

test('[web-admin-teachers/R6-S18] A page change does not move focus to the heading', async () => {
  // given
  listBackend(searchable(people(45)))
  openAt(['/admin'])
  await screen.findByText('Person 01')
  const heading = screen.getByRole('heading', { level: 1 })

  // when Next is pressed, and then Back
  press(pagerButton(0, 'next'))
  await screen.findByText('Person 21')
  expect(document.activeElement).not.toBe(heading)
  await go(-1)
  await screen.findByText('Person 01')

  // then the heading never took focus
  expect(document.activeElement).not.toBe(heading)

  // and another page path focuses its heading
  await go('/profile')
  const profile = await screen.findByRole('heading', { level: 1 })
  await waitFor(() => expect(document.activeElement).toBe(profile))
  expect(profile).not.toBe(heading)
})

test('[web-admin-teachers/R6-S19] A page change is announced', async () => {
  // given page 1 of 5 and an empty status region
  listBackend(searchable(people(100)), {
    'POST admin/users/120/reset-link': () =>
      json({ link: 'https://x.test/set#token=1' }, 201),
  })
  openAt(['/admin'])
  await screen.findByText('Person 01')
  expect(statusRegion().textContent).toBe('')

  // when Next is pressed and the response arrives
  press(pagerButton(0, 'next'))
  await screen.findByText('Person 21')

  // then the region reads "Page 2 of 5"
  await waitFor(() => expect(statusRegion().textContent).toBe('Page 2 of 5'))

  // and a row action afterwards leaves it unchanged
  fireEvent.click(
    (await rowOf('Person 21')).getByRole('button', {
      name: en.adminTeachers.actions.resetLink,
    }),
  )
  await waitFor(() =>
    expect(actionCalls('POST admin/users/120/reset-link')).toHaveLength(1),
  )
  await pause(100)
  expect(statusRegion().textContent).toBe('Page 2 of 5')

  // and in Russian it reads «Страница 3 из 5»
  await act(async () => {
    await i18n.changeLanguage('ru')
  })
  try {
    press(
      within(
        screen.getAllByRole('navigation', {
          name: ru.adminTeachers.pager.label,
        })[0],
      ).getByRole('button', { name: ru.adminTeachers.pager.next }),
    )
    await waitFor(() =>
      expect(statusRegion().textContent).toBe('Страница 3 из 5'),
    )
  } finally {
    await act(async () => {
      await i18n.changeLanguage('en')
    })
  }
})

test('[web-admin-teachers/R6-S19] Back and Forward between pages are announced once', async () => {
  // given page 2 reached with Next
  listBackend(searchable(people(100)))
  openAt(['/admin'])
  await screen.findByText('Person 01')
  expect(statusRegion().textContent).toBe('')
  press(pagerButton(0, 'next'))
  await screen.findByText('Person 21')
  await waitFor(() => expect(statusRegion().textContent).toBe('Page 2 of 5'))
  const region = statusRegion()
  const seen: string[] = []
  new MutationObserver(() => seen.push(region.textContent ?? '')).observe(
    region,
    { childList: true, characterData: true, subtree: true },
  )

  // when Back goes to page 1
  await go(-1)
  await screen.findByText('Person 01')

  // then the region reads "Page 1 of 5" once, after being cleared
  await waitFor(() => expect(region.textContent).toBe('Page 1 of 5'))
  expect(seen.filter((text) => text === 'Page 1 of 5')).toHaveLength(1)
  expect(seen).toContain('')

  // and Forward reads "Page 2 of 5"
  await go(1)
  await screen.findByText('Person 21')
  await waitFor(() => expect(region.textContent).toBe('Page 2 of 5'))
})

test('[web-admin-teachers/R6-S20] A new search goes back to page 1', async () => {
  // given
  listBackend(searchable(people(60)))
  openAt(['/admin?page=3'])
  await screen.findByText('Person 41')

  // when the admin types a search text
  type('person 1')
  await waitFor(() => expect(here()).toBe('/admin?q=person+1|REPLACE'))

  // then the request carries page=0
  await waitFor(() => expect(lastRequest().get('q')).toBe('person 1'))
  expect(lastRequest().get('page')).toBe('0')
})

test.each([
  '?page=abc',
  '?page=0',
  '?page=-1',
  '?page=1.5',
  '?page=%2B2',
  '?page=02',
  '?page=%202',
  '?page=1e2',
  '?page=1234567',
])(
  '[web-admin-teachers/R6-S21] An invalid page reads as page 1 (%s)',
  async (query) => {
    // given
    listBackend(searchable(people(45)))

    // when
    openAt([`/admin${query}`])
    await screen.findByText('Person 01')

    // then page 1 is requested, the URL is rewritten by replace and no error shows
    expect(listRequests()[0].get('page')).toBe('0')
    await waitFor(() => expect(here()).toBe('/admin|REPLACE'))
    expect(screen.queryByRole('alert')).toBeNull()
  },
)

test.each([
  ['2', '1'],
  ['999999', '999998'],
])(
  '[web-admin-teachers/R6-S21] A valid page %s is sent as page=%s',
  async (page, sent) => {
    // given
    listBackend(searchable(people(45)))

    // when
    openAt([`/admin?page=${page}`])
    await waitFor(() => expect(listRequests().length).toBeGreaterThan(0))

    // then
    expect(listRequests()[0].get('page')).toBe(sent)
    expect(screen.queryByRole('alert')).toBeNull()
  },
)

test('[web-admin-teachers/R6-S22] A page past the end goes to the last page', async () => {
  // given page 8 answers with no rows and a total of 45, held
  const gate = held()
  const answer = searchable(people(45))
  listBackend((params) =>
    params.get('page') === '8'
      ? gate.promise.then(() => answer(params))
      : answer(params),
  )

  // when the admin opens /admin?page=9, watching the page for an empty state at any moment
  let emptyShown = false
  const watcher = new MutationObserver(() => {
    if (/No teachers/.test(document.body.textContent ?? '')) emptyShown = true
  })
  watcher.observe(document.body, {
    childList: true,
    characterData: true,
    subtree: true,
  })
  openAt(['/admin?page=9'])
  await waitFor(() => expect(listRequests()).toHaveLength(1))

  // then "Loading…" shows, and the empty states never do
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  await act(async () => gate.release())
  await screen.findByText('Person 41')
  expect(screen.queryByText(en.adminTeachers.empty)).toBeNull()
  expect(screen.queryByText(/No teachers match/)).toBeNull()
  watcher.disconnect()
  expect(emptyShown).toBe(false)

  // and the URL is replaced with ?page=3, page=2 was requested and the last page shows
  expect(here()).toBe('/admin?page=3|REPLACE')
  expect(listRequests().map((params) => params.get('page'))).toEqual(['8', '2'])
  expect(pagers()[0].textContent).toContain('Page 3 of 3')
  expect(statusRegion().textContent).toBe('')
})

test('[web-admin-teachers/R6-S23] A failed page load removes the stale rows', async () => {
  // given page 2 fails
  let failing = true
  const answer = searchable(people(45))
  listBackend((params) =>
    failing && params.get('page') === '1'
      ? problem(500, 'INTERNAL_ERROR')
      : answer(params),
  )
  openAt(['/admin'])
  await screen.findByText('Person 01')

  // when Next is pressed with the keyboard
  press(pagerButton(0, 'next'))

  // then rows and count are gone, the alert and Try again show, and focus is on Try again
  await screen.findByRole('alert')
  expect(screen.queryByText('Person 01')).toBeNull()
  expect(screen.queryByText('45')).toBeNull()
  expect(pagers()).toHaveLength(0)
  expect(searchBox().value).toBe('')
  const retry = screen.getByRole('button', { name: en.ui.tryAgain })
  expect(document.activeElement).toBe(retry)

  // and Try again loads page 2 and focus goes to the search field
  failing = false
  fireEvent.click(retry)
  await screen.findByText('Person 21')
  await waitForFocus(() => searchBox())
})

test('[web-admin-teachers/R6-S23] Focus stays on Try again when the retry fails too', async () => {
  // given page 2 fails and keeps failing
  const answer = searchable(people(45))
  const again = held()
  let holding = false
  const search = held()
  listBackend((params) =>
    params.get('q')
      ? search.promise.then(() => answer(params))
      : params.get('page') === '1'
        ? holding
          ? again.promise.then(() => problem(500, 'INTERNAL_ERROR'))
          : problem(500, 'INTERNAL_ERROR')
        : answer(params),
  )
  openAt(['/admin'])
  await screen.findByText('Person 01')
  press(pagerButton(0, 'next'))
  await screen.findByRole('alert')
  const first = screen.getByRole<HTMLButtonElement>('button', {
    name: en.ui.tryAgain,
  })
  expect(document.activeElement).toBe(first)

  // when Try again is pressed with the keyboard and the request is held
  holding = true
  const before = listRequests().length
  press(first)

  // then the same button stays, focused and aria-disabled, and ignores presses
  await waitFor(() => expect(first.getAttribute('aria-disabled')).toBe('true'))
  expect(first.disabled).toBe(false)
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBe(first)
  expect(screen.getByRole('alert')).toBeTruthy()
  fireEvent.click(first)
  expect(listRequests().length).toBe(before + 1)
  expect(document.activeElement).toBe(first)

  // and when it fails too, focus is still on that same button
  await act(async () => again.release())
  await waitFor(() => expect(first.getAttribute('aria-disabled')).toBeNull())
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBe(first)
  expect(document.activeElement).toBe(first)

  // and a search typed while the alert is shown removes it at once, before its answer
  type('person 0')
  enter()
  await waitFor(() => expect(listRequests().at(-1)?.get('q')).toBe('person 0'))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  await act(async () => search.release())
})

test('[web-admin-teachers/R6-S23] A retry that is followed by a failing last page focuses the new Try again', async () => {
  // given page 8 of 3 fails, then answers empty, and the last page is held
  let failing = true
  const answer = searchable(people(45))
  const last = held()
  listBackend((params) =>
    failing
      ? problem(500, 'INTERNAL_ERROR')
      : params.get('page') === '2'
        ? last.promise.then(() => problem(500, 'INTERNAL_ERROR'))
        : answer(params),
  )
  openAt(['/admin?page=8'])
  await screen.findByRole('alert')

  // when the retry is followed by the load of the last page
  failing = false
  press(screen.getByRole('button', { name: en.ui.tryAgain }))
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  expect(document.activeElement).toBe(document.body)
  await act(async () => last.release())

  // then
  await waitForFocus(() => screen.getByRole('button', { name: en.ui.tryAgain }))
})

test('[web-admin-teachers/R6-S25] Back and Forward keep focus in the pager', async () => {
  // given Next pressed twice with the keyboard, so focus is on Previous of page 3
  listBackend(searchable(people(45)))
  openAt(['/admin'])
  await screen.findByText('Person 01')
  press(pagerButton(0, 'next'))
  await screen.findByText('Person 21')
  press(pagerButton(0, 'next'))
  await screen.findByText('Person 41')
  await waitForFocus(() => pagerButton(0, 'previous'))

  // when Back goes to page 2
  await go(-1)
  await screen.findByText('Person 21')

  // then focus is still on the enabled Previous, and the region says "Page 2 of 3"
  expect(pagerButton(0, 'previous').disabled).toBe(false)
  expect(document.activeElement).toBe(pagerButton(0, 'previous'))
  await waitFor(() => expect(statusRegion().textContent).toBe('Page 2 of 3'))

  // and Back to page 1 disables it and focus is on Next of the same pager
  await go(-1)
  await screen.findByText('Person 01')
  expect(pagerButton(0, 'previous').disabled).toBe(true)
  expect(document.activeElement).toBe(pagerButton(0, 'next'))
  await waitFor(() => expect(statusRegion().textContent).toBe('Page 1 of 3'))
})

test('[web-admin-teachers/R6-S25] Back between searches is announced', async () => {
  // given a search view, then the list without a search (30 teachers, a search for "person 2")
  listBackend(searchable(people(30)))
  openAt(['/admin'])
  await screen.findByText('Person 01')
  expect(statusRegion().textContent).toBe('')
  await go('/admin?q=person+2')
  await screen.findByText('Person 20')

  // when Back goes to the list without a search
  await go(-1)
  await screen.findByText('Person 01')

  // then "30 teachers found" is announced
  await waitFor(() =>
    expect(statusRegion().textContent).toBe('30 teachers found'),
  )

  // and Forward is announced for the search view
  await go(1)
  await screen.findByText('Person 20')
  await waitFor(() =>
    expect(statusRegion().textContent).toMatch(/teachers? found$/),
  )
  expect(statusRegion().textContent).not.toBe('30 teachers found')
})

test('[web-admin-teachers/R6-S26] A pager press during the typing pause wins', async () => {
  // given the admin types "ann" and the pause has not passed
  listBackend(searchable(people(45)))
  openAt(['/admin'])
  await screen.findByText('Person 01')
  type('ann')

  // when Next is pressed
  fireEvent.click(pagerButton(0, 'next'))
  await screen.findByText('Person 21')
  await pause()

  // then the search is cancelled, the URL is ?page=2 and the field is back to the URL's q
  expect(here()).toBe('/admin?page=2|PUSH')
  expect(searchBox().value).toBe('')
  expect(listRequests().some((params) => params.get('q') === 'ann')).toBe(false)
})

test.each([
  ['/admin?page=3&q=zzz', 'zzz'],
  ['/admin?page=3', ''],
])(
  '[web-admin-teachers/R6-S29] A page past the end with no total shows the empty state (%s)',
  async (url, query) => {
    // given the backend answers no rows and a total of 0
    listBackend(() => json({ items: [], total: 0 }))

    // when
    openAt([url])

    // then the URL is replaced without page, page 1 is requested and the empty state shows
    if (query) {
      expect(
        await screen.findByText(`No teachers match “${query}”.`),
      ).toBeTruthy()
      expect(
        screen.getByRole('button', { name: en.adminTeachers.search.clear }),
      ).toBeTruthy()
      expect(here()).toBe('/admin?q=zzz|REPLACE')
    } else {
      expect(await screen.findByText(en.adminTeachers.empty)).toBeTruthy()
      expect(here()).toBe('/admin|REPLACE')
    }
    expect(listRequests().map((params) => params.get('page'))).toEqual([
      '2',
      '0',
    ])
  },
)

test.each([true, false])(
  '[web-admin-teachers/R6-S30] The pager disappears with a named focus (keyboard press: %s)',
  async (keyboard) => {
    // given page 1 of 2, and the answer for page 2 empty with a total of 20, held
    const gate = held()
    const again = held()
    let firstPage = true
    listBackend((params) => {
      if (params.get('page') === '1') {
        return gate.promise.then(() => json({ items: [], total: 20 }))
      }
      if (firstPage) {
        firstPage = false
        return json({ items: people(20), total: 40 })
      }
      return again.promise.then(() => json({ items: people(20), total: 20 }))
    })
    openAt(['/admin'])
    await screen.findByText('Person 01')

    // when Next is pressed and the response arrives
    press(pagerButton(0, 'next'), keyboard)
    await act(async () => gate.release())

    // then "Loading…" replaces the list, both pagers go, and focus is on the field only
    // when the press had focus
    await screen.findByText(en.ui.loading)
    expect(pagers()).toHaveLength(0)
    expect(document.activeElement).toBe(keyboard ? searchBox() : document.body)

    // and after the replace to page 1 focus does not move again
    await act(async () => again.release())
    await screen.findByText('Person 01')
    expect(here()).toBe('/admin|REPLACE')
    expect(document.activeElement).toBe(keyboard ? searchBox() : document.body)
  },
)

// The load-error state of a list answer that is not the page it claims to be.
async function expectPageError() {
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.errors.generic)
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
  expect(screen.queryByText(en.ui.loading)).toBeNull()
  expect(screen.queryByText(en.adminTeachers.empty)).toBeNull()
  expect(screen.queryByText(/No teachers match/)).toBeNull()
}

function expectNoList() {
  expect(screen.queryByRole('table')).toBeNull()
  expect(pageHeader().queryByText(/^\d+$/)).toBeNull()
}

test('[web-admin-teachers/R6-S31] A page the total says exists answers with no rows', async () => {
  // given page 2 answered with no rows and a total of 45, until "Try again"
  let broken = true
  const answer = searchable(people(45))
  listBackend((params) =>
    broken ? json({ items: [], total: 45 }) : answer(params),
  )

  // when
  openAt(['/admin?page=2'])

  // then the error state shows, the URL stays and nothing more is asked for
  await expectPageError()
  expectNoList()
  await pause()
  expect(here()).toBe('/admin?page=2|POP')
  expect(listRequests()).toHaveLength(1)

  // and "Try again" answered with the page's rows shows them
  broken = false
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  await screen.findByText('Person 21')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(teacherRows()).toHaveLength(20)
  expect(listRequests().map((params) => params.get('page'))).toEqual(['1', '1'])
})

test('[web-admin-teachers/R6-S31] A reload after a row action answered with no rows keeps the rows and count', async () => {
  // given page 2 is shown and the reload after a row action has no rows
  let broken = false
  const answer = searchable(people(45))
  listBackend(
    (params) => (broken ? json({ items: [], total: 45 }) : answer(params)),
    {
      'POST admin/users/120/reset-link': () => {
        broken = true
        return json({ link: 'https://x.test/set#token=p21' }, 201)
      },
    },
  )
  openAt(['/admin?page=2'])
  const row = await rowOf('Person 21')

  // when
  fireEvent.click(
    row.getByRole('button', { name: en.adminTeachers.actions.resetLink }),
  )

  // then
  await expectPageError()
  expect(teacherRows()).toHaveLength(20)
  expect(pageHeader().getByText('45', { exact: true })).toBeTruthy()
  expect(here()).toBe('/admin?page=2|POP')
})

test('[web-admin-teachers/R6-S31] A Next press answered with no rows removes the previous page', async () => {
  // given page 2 has no rows
  const answer = searchable(people(45))
  listBackend((params) =>
    params.get('page') === '1'
      ? json({ items: [], total: 45 })
      : answer(params),
  )
  openAt(['/admin'])
  await screen.findByText('Person 01')

  // when
  press(pagerButton(0, 'next'))

  // then
  await expectPageError()
  expectNoList()
  expect(here()).toBe('/admin?page=2|PUSH')
})

test('[web-admin-teachers/R6-S31] Page 1 answered with no rows and a total above 0 is the error state', async () => {
  // given
  listBackend(() => json({ items: [], total: 3 }))

  // when
  openAt(['/admin'])

  // then never "No teachers yet"
  await expectPageError()
  expectNoList()
  expect(listRequests()).toHaveLength(1)
})

test.each([
  [40, true],
  [41, false],
])(
  '[web-admin-teachers/R6-S31] Page 3 with a total of %i: past the end %s',
  async (total, pastTheEnd) => {
    // given page 3 answered with no rows
    const answer = searchable(people(total))
    listBackend((params) =>
      params.get('page') === '2' ? json({ items: [], total }) : answer(params),
    )

    // when
    openAt(['/admin?page=3'])

    // then 40 is past the end and goes to page 2, 41 is the error
    if (pastTheEnd) {
      await screen.findByText('Person 21')
      expect(here()).toBe('/admin?page=2|REPLACE')
      expect(screen.queryByRole('alert')).toBeNull()
    } else {
      await expectPageError()
      expectNoList()
      expect(here()).toBe('/admin?page=3|POP')
      expect(listRequests()).toHaveLength(1)
    }
  },
)

test.each(['a row action', 'a create', 'Try again'] as const)(
  '[web-admin-teachers/R6-S32] A reload of the shown view is not marked busy (after %s)',
  async (run) => {
    // given rows are shown and the next response of the view's list is held
    const gate = held()
    const answer = searchable(people(5))
    let loads = 0
    listBackend(
      (params) => {
        if (params.get('size') === '100') return answer(params)
        loads += 1
        if (run === 'Try again' && loads === 2) {
          return problem(500, 'INTERNAL_ERROR')
        }
        if (loads === (run === 'Try again' ? 3 : 2)) {
          return gate.promise.then(() => answer(params))
        }
        return answer(params)
      },
      {
        'POST admin/users/100/reset-link': () =>
          json({ link: 'https://x.test/set#token=p1' }, 201),
        'POST admin/teachers': () =>
          json({ id: ZOE_ID, setPasswordLink: ZOE_LINK }, 201),
      },
    )
    openAt(['/admin'])
    const row = await rowOf('Person 01')

    // when
    if (run === 'a create') {
      await createZoe()
    } else {
      fireEvent.click(
        row.getByRole('button', { name: en.adminTeachers.actions.resetLink }),
      )
    }
    if (run === 'Try again') {
      fireEvent.click(
        await screen.findByRole('button', { name: en.ui.tryAgain }),
      )
    }
    await waitFor(() => expect(loads).toBe(run === 'Try again' ? 3 : 2))
    await act(async () => {})

    // then the rows and count stay, with nothing marked busy
    expect(teacherRows()).toHaveLength(5)
    expect(pageHeader().getByText('5', { exact: true })).toBeTruthy()
    expect(document.querySelector('[aria-busy]')).toBeNull()
    await act(async () => gate.release())
    expect(document.querySelector('[aria-busy]')).toBeNull()
  },
)

test('[web-admin-teachers/R6-S32] A held new search is marked busy, a held first load is not', async () => {
  // given the first load and a new search are held
  const first = held()
  const search = held()
  const answer = searchable(people(5))
  listBackend((params) =>
    (params.get('q') ? search : first).promise.then(() => answer(params)),
  )
  openAt(['/admin'])
  await waitFor(() => expect(listRequests()).toHaveLength(1))
  await act(async () => {})

  // then the first load marks nothing
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  expect(document.querySelector('[aria-busy]')).toBeNull()
  await act(async () => first.release())
  await screen.findByText('Person 01')

  // when a new search is held
  type('person 03')
  enter()

  // then the list area is busy
  await waitFor(() => expect(listRequests()).toHaveLength(2))
  expect(listArea().getAttribute('aria-busy')).toBe('true')
  await act(async () => search.release())
  expect(document.querySelector('[aria-busy]')).toBeNull()
})

// ---- The new teacher is pinned (R2-S1, R2-S8, R2-S15 to R2-S22, R3-S5, R3-S8 to R3-S10) ----

const ZOE_ID = '900'
const ZOE = () =>
  teacher({ id: ZOE_ID, name: 'Zoe Young', email: 'zoe@example.com' })
const ZOE_LINK = 'https://x.test/s#t=zoe'

function isLookup(params: URLSearchParams) {
  return params.get('size') === '100'
}

function lookupRequests() {
  return listRequests().filter(isLookup)
}

function viewRequests() {
  return listRequests().filter((params) => !isLookup(params))
}

// A backend of `all` teachers (paged and searched like the real one) where the lookup (size
// 100) is answered by `lookup` and the view's list by `list`, by default both from `all`.
function pinBackend(
  all: () => ReturnType<typeof teacher>[],
  options: { lookup?: ListHandler; list?: ListHandler } = {},
) {
  listBackend(
    (params) => {
      if (isLookup(params) && options.lookup) {
        return options.lookup(params)
      }
      if (!isLookup(params) && options.list) {
        return options.list(params)
      }
      return searchable(all())(params)
    },
    {
      'POST admin/teachers': () =>
        json({ id: ZOE_ID, setPasswordLink: ZOE_LINK }, 201),
    },
  )
}

// Adds an answer for one more request to the current backend.
function alsoAnswer(match: (url: string) => boolean, response: () => Response) {
  const original = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation((url: string, init?: RequestInit) =>
    match(url) ? Promise.resolve(response()) : original(url, init),
  )
}

async function createZoe(email = 'zoe@example.com') {
  await fillForm('Zoe Young', email)
  fireEvent.click(submitButton())
}

async function zoeFirst() {
  await waitFor(() =>
    expect(teacherRows()[0].textContent).toContain('Zoe Young'),
  )
}

test('[web-admin-teachers/R2-S1] Admin creates a teacher', async () => {
  // given a list the new teacher joins at the end of the page
  const all = people(5)
  pinBackend(() => [...all, ZOE()])
  openAt(['/admin'])
  await screen.findByText('Person 01')

  // when the admin creates her
  await createZoe()

  // then the dialog closes and she is the first row, after the lookup by her email
  await screen.findByDisplayValue(ZOE_LINK)
  await zoeFirst()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(lookupRequests()).toHaveLength(1)
  const lookup = lookupRequests()[0]
  expect(lookup.get('q')).toBe('zoe@example.com')
  expect(lookup.get('page')).toBe('0')
  expect(lookup.get('size')).toBe('100')
  expect(teacherRows()).toHaveLength(6)

  // and her link is in the adjacent full-span row
  const row = teacherRowFor('Zoe Young')
  expect(
    followAfter(row).getByLabelText(
      en.issuedLink.label.replace('{{name}}', 'Zoe Young'),
    ),
  ).toBeTruthy()
})

test('[web-admin-teachers/R2-S8] The new teacher stays first for a reload of the view', async () => {
  // given the new teacher sorts last
  pinBackend(() => [...people(3), ZOE()])
  openAt(['/admin'])
  await screen.findByText('Person 01')
  await createZoe()
  await screen.findByDisplayValue(ZOE_LINK)
  await zoeFirst()

  // when another reload of the same view runs (a row action)
  alsoAnswer(
    (url) => url.endsWith('/admin/users/100/reset-link'),
    () => json({ link: 'https://x.test/set#token=1' }, 201),
  )
  const before = viewRequests().length
  fireEvent.click(
    (await rowOf('Person 01')).getByRole('button', {
      name: en.adminTeachers.actions.resetLink,
    }),
  )
  await waitFor(() => expect(viewRequests().length).toBeGreaterThan(before))
  await pause(50)

  // then she is still first with the label, once
  const rows = teacherRows()
  expect(rows).toHaveLength(4)
  expect(rows[0].textContent).toContain('Zoe Young')
  expect(within(rows[0]).getByText(en.adminTeachers.justAdded)).toBeTruthy()
  expect(screen.getAllByText(en.adminTeachers.justAdded)).toHaveLength(1)
})

test('[web-admin-teachers/R2-S15] Adding a teacher keeps the search and the page', async () => {
  // given /admin?q=an&page=2 whose results do not hold Zoe, while the lookup returns her
  pinBackend(() => people(45, 'Anna'), {
    lookup: () => json({ items: [ZOE()], total: 1 }),
  })
  openAt(['/admin?q=an&page=2'])
  await screen.findByText('Anna 21')

  // when she is created
  await createZoe()

  // then the URL, the field and the pager are as before
  await zoeFirst()
  expect(here()).toBe('/admin?q=an&page=2|POP')
  expect(searchBox().value).toBe('an')
  expect(pagers()[0].textContent).toContain('Page 2 of 3')

  // and she is first with the badge, then the rows of the response, with the response's count
  const rows = teacherRows()
  expect(within(rows[0]).getByText(en.adminTeachers.justAdded)).toBeTruthy()
  expect(rows[1].textContent).toContain('Anna 21')
  expect(rows).toHaveLength(21)
  expect(pageHeader().getByText('45')).toBeTruthy()
  expect(lookupRequests()[0].get('q')).toBe('zoe@example.com')
})

test.each(['search', 'page'] as const)(
  '[web-admin-teachers/R2-S16] The pin ends on the next search or page change (%s)',
  async (change) => {
    // given Zoe pinned with her link after her row
    pinBackend(() => people(45), {
      lookup: () => json({ items: [ZOE()], total: 1 }),
    })
    openAt(['/admin'])
    await screen.findByText('Person 01')
    await createZoe()
    await zoeFirst()

    // when the search or the page changes
    if (change === 'search') {
      type('person 3')
      await pause()
      await screen.findByText('Person 30')
    } else {
      fireEvent.click(pagerButton(0, 'next'))
      await screen.findByText('Person 21')
    }

    // then the rows are the response's only and no row has the badge
    await waitFor(() =>
      expect(screen.queryByText(en.adminTeachers.justAdded)).toBeNull(),
    )
    expect(teacherRows().some((row) => row.textContent?.includes('Zoe'))).toBe(
      false,
    )
  },
)

test('[web-admin-teachers/R2-S17] A row action on the pinned row shows its new data', async () => {
  // given Zoe pinned, not in the response of the view, her Deactivate available
  let zoe = ZOE()
  pinBackend(() => people(45), {
    lookup: () => json({ items: [zoe], total: 1 }),
  })
  alsoAnswer(
    (url) => url.endsWith(`/admin/teachers/${ZOE_ID}/deactivate`),
    () => {
      zoe = { ...zoe, active: false }
      return new Response(null, { status: 204 })
    },
  )
  openAt(['/admin'])
  await screen.findByText('Person 01')
  await createZoe()
  await zoeFirst()

  // when she is deactivated and the list reloads with the lookup repeated
  const before = lookupRequests().length
  fireEvent.click(deactivateButton(within(teacherRows()[0])))
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.adminTeachers.deactivate.confirm,
    }),
  )

  // then her pinned row shows Deactivated with Reactivate, still first and once, with focus
  const reactivate = await within(teacherRows()[0]).findByRole('button', {
    name: en.adminTeachers.actions.reactivate,
  })
  await waitFor(() => expect(document.activeElement).toBe(reactivate))
  expect(lookupRequests().length).toBe(before + 1)
  expect(screen.getAllByText('Zoe Young')).toHaveLength(1)
  expect(
    within(teacherRows()[0]).getByText(en.adminTeachers.justAdded),
  ).toBeTruthy()
})

test.each([
  ['a server error', () => problem(500, 'INTERNAL_ERROR')],
  ['no matching id', () => json({ items: [teacher({ id: '5' })], total: 1 })],
  ['a malformed answer', () => json({ items: [{ id: ZOE_ID }], total: 1 })],
] as const)(
  '[web-admin-teachers/R2-S18] A lookup that fails or finds nothing leaves no pin and no error (%s)',
  async (_name, lookup) => {
    // given the lookup fails or answers without the created id, and the reload succeeds
    pinBackend(() => people(3), { lookup })
    openAt(['/admin'])
    await screen.findByText('Person 01')

    // when she is created
    await createZoe()

    // then no badge, no alert, no Try again, the link above the list
    const linkField = await screen.findByDisplayValue(ZOE_LINK)
    await waitFor(() => expect(lookupRequests()).toHaveLength(1))
    await pause(50)
    expect(screen.queryByText(en.adminTeachers.justAdded)).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
    expect(linkField.closest('table')).toBeNull()
    expect(teacherRows()).toHaveLength(3)
  },
)

test('[web-admin-teachers/R2-S18] A lookup that answers 401 ends the session', async () => {
  // given the lookup answers 401
  pinBackend(() => people(3), {
    lookup: () => problem(401, 'UNAUTHENTICATED'),
  })
  openAt(['/admin'])
  await screen.findByText('Person 01')

  // when she is created
  await createZoe()

  // then the login page shows the session-ended message
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
})

test('[web-admin-teachers/R2-S19] A colliding email pins the created teacher only', async () => {
  // given Joann Lee exists and the lookup for ann+1@x.com returns both
  const joann = teacher({ id: '1', name: 'Joann Lee', email: 'joann+1@x.com' })
  const ann = teacher({ id: ZOE_ID, name: 'Ann Fox', email: 'ann+1@x.com' })
  pinBackend(() => [joann], {
    lookup: () => json({ items: [joann, ann], total: 2 }),
  })
  openAt(['/admin'])
  await screen.findByText('Joann Lee')

  // when Ann is created
  await fillForm('Ann Fox', 'ann+1@x.com')
  fireEvent.click(submitButton())

  // then Ann is first with the badge and her link, and Joann has none
  await waitFor(() => expect(teacherRows()[0].textContent).toContain('Ann Fox'))
  expect(lookupRequests()[0].get('q')).toBe('ann+1@x.com')
  expect(
    fetchMock.mock.calls.some((call: unknown[]) =>
      String(call[0]).includes('q=ann%2B1%40x.com'),
    ),
  ).toBe(true)
  const rows = teacherRows()
  expect(within(rows[0]).getByText(en.adminTeachers.justAdded)).toBeTruthy()
  expect(rows[1].textContent).toContain('Joann Lee')
  expect(within(rows[1]).queryByText(en.adminTeachers.justAdded)).toBeNull()
  expect(
    followAfter(rows[0]).getByLabelText(
      en.issuedLink.label.replace('{{name}}', 'Ann Fox'),
    ),
  ).toBeTruthy()
})

test.each([
  ['250 characters', `${'a'.repeat(238)}@example.com`],
  // at most 200 code points, over 200 UTF-16 units
  ['over 200 UTF-16 units', `${'😀'.repeat(100)}@example.com`],
])(
  '[web-admin-teachers/R2-S20] A very long email is not looked up (%s)',
  async (_name, email) => {
    // given
    expect(email.length).toBeGreaterThan(200)
    pinBackend(() => people(3))
    openAt(['/admin'])
    await screen.findByText('Person 01')

    // when the teacher is created
    await createZoe(email)

    // then no lookup is sent, no error or badge shows and the link is above the list
    const linkField = await screen.findByDisplayValue(ZOE_LINK)
    await pause(50)
    expect(sentBody().email).toBe(email)
    expect(lookupRequests()).toHaveLength(0)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText(en.adminTeachers.justAdded)).toBeNull()
    expect(linkField.closest('table')).toBeNull()
  },
)

test('[web-admin-teachers/R2-S21] A search before the lookup answers drops the pin', async () => {
  // given the create succeeded and the lookup response is held
  const gate = held()
  pinBackend(() => people(45), {
    lookup: () => gate.promise.then(() => json({ items: [ZOE()], total: 1 })),
  })
  openAt(['/admin'])
  await screen.findByText('Person 01')
  await createZoe()
  await waitFor(() => expect(lookupRequests()).toHaveLength(1))

  // when the admin searches, and then the lookup answers with her
  type('person 3')
  await pause()
  await screen.findByText('Person 30')
  await act(async () => gate.release())
  await pause(50)

  // then she is not pinned and the view shows the new search's rows only
  expect(teacherRows().some((row) => row.textContent?.includes('Zoe'))).toBe(
    false,
  )
  expect(screen.queryByText(en.adminTeachers.justAdded)).toBeNull()
  expect(screen.getByDisplayValue(ZOE_LINK).closest('table')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

test.each([
  ['a server error', () => problem(500, 'INTERNAL_ERROR')],
  ['no created id', () => json({ items: [teacher({ id: '5' })], total: 1 })],
] as const)(
  '[web-admin-teachers/R2-S22] A repeated lookup that fails ends the pin (%s)',
  async (_name, repeated) => {
    // given Zoe pinned, her Deactivate pressed
    let lookups = 0
    pinBackend(() => people(45), {
      lookup: () =>
        lookups++ === 0 ? json({ items: [ZOE()], total: 1 }) : repeated(),
    })
    alsoAnswer(
      (url) => url.endsWith(`/admin/teachers/${ZOE_ID}/deactivate`),
      () => new Response(null, { status: 204 }),
    )
    openAt(['/admin'])
    await screen.findByText('Person 01')
    await createZoe()
    await zoeFirst()
    await screen.findByDisplayValue(ZOE_LINK)

    // when she is deactivated, the reload succeeds and the repeated lookup fails
    fireEvent.click(deactivateButton(within(teacherRows()[0])))
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: en.adminTeachers.deactivate.confirm,
      }),
    )

    // then the pinned row and the badge are gone, no alert, and focus is on Add teacher
    await waitFor(() =>
      expect(screen.queryByText(en.adminTeachers.justAdded)).toBeNull(),
    )
    expect(teacherRows().some((row) => row.textContent?.includes('Zoe'))).toBe(
      false,
    )
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.activeElement).toBe(await addButton())
    // R3-S15: her link is gone with the deactivation
    expect(screen.queryByDisplayValue(ZOE_LINK)).toBeNull()
  },
)

test.each(['list', 'lookup'] as const)(
  '[web-admin-teachers/R2-S25] The lookup and the list load do not cancel each other (%s held)',
  async (slow) => {
    // given the reload holds a row the first load did not, and one answer is held
    const gate = held()
    let loads = 0
    const after = <T,>(response: T) => gate.promise.then(() => response)
    pinBackend(() => [], {
      list: () => {
        if (loads++ === 0) {
          return json({ items: people(3), total: 3 })
        }
        const reload = json({ items: people(4), total: 4 })
        return slow === 'list' ? after(reload) : reload
      },
      lookup: () => {
        const found = json({ items: [ZOE()], total: 1 })
        return slow === 'lookup' ? after(found) : found
      },
    })
    openAt(['/admin'])
    await screen.findByText('Person 01')
    await createZoe()
    await waitFor(() => expect(lookupRequests()).toHaveLength(1))
    await waitFor(() => expect(viewRequests()).toHaveLength(2))
    await pause(50)

    // when the held answer arrives
    await act(async () => gate.release())

    // then she is first with the badge, followed by the rows of the reloaded view
    await screen.findByText('Person 04')
    await zoeFirst()
    const rows = teacherRows()
    expect(within(rows[0]).getByText(en.adminTeachers.justAdded)).toBeTruthy()
    expect(rows).toHaveLength(5)
    people(4).forEach((person, index) =>
      expect(rows[index + 1].textContent).toContain(person.name),
    )
  },
)

test('[web-admin-teachers/R3-S5] Link stays when the list fails to reload', async () => {
  // given the create succeeds with a link, the lookup returns the teacher and the reload fails
  let viewLoads = 0
  let lookups = 0
  const all = people(3)
  pinBackend(() => all, {
    list: (params) =>
      viewLoads++ === 0
        ? searchable(all)(params)
        : problem(500, 'INTERNAL_ERROR'),
    lookup: () =>
      lookups++ === 0
        ? json({ items: [ZOE()], total: 1 })
        : problem(500, 'INTERNAL_ERROR'),
  })
  openAt(['/admin'])
  await screen.findByText('Person 01')

  // when she is created and loading the list again fails
  await createZoe()

  // then her pinned row is first with the rows from before, her link follows her row, and the
  // error with Try again shows
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.errors.INTERNAL_ERROR)
  await zoeFirst()
  expect(teacherRows()).toHaveLength(4)
  const linkField = screen.getByDisplayValue(ZOE_LINK)
  expect(linkField.closest('table')).toBe(
    screen.getByRole('table', { name: en.rail.teachers }),
  )
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()

  // and Try again reloads the view and repeats the lookup; the reload succeeds, the lookup
  // fails: the pin ends without an error and focus is on the search field
  viewLoads = 0
  const retry = screen.getByRole<HTMLButtonElement>('button', {
    name: en.ui.tryAgain,
  })
  retry.focus()
  fireEvent.click(retry)
  await waitFor(() => expect(lookupRequests()).toHaveLength(2))
  await waitFor(() =>
    expect(screen.queryByText(en.adminTeachers.justAdded)).toBeNull(),
  )
  expect(screen.queryByRole('alert')).toBeNull()
  expect(document.activeElement).toBe(searchBox())
  expect(screen.getByDisplayValue(ZOE_LINK).closest('table')).toBeNull()
})

test('[web-admin-teachers/R3-S5] Try again repeats the lookup and the pinned row shows current data', async () => {
  // given the reload after the create fails, and the repeated lookup finds her deactivated
  let viewLoads = 0
  let lookups = 0
  const all = people(3)
  pinBackend(() => all, {
    list: (params) =>
      viewLoads++ === 0
        ? searchable(all)(params)
        : problem(500, 'INTERNAL_ERROR'),
    lookup: () =>
      json(
        {
          items: [lookups++ === 0 ? ZOE() : { ...ZOE(), active: false }],
          total: 1,
        },
        200,
      ),
  })
  openAt(['/admin'])
  await screen.findByText('Person 01')
  await createZoe()
  await screen.findByRole('alert')
  await zoeFirst()

  // when Try again succeeds
  viewLoads = 0
  press(screen.getByRole<HTMLButtonElement>('button', { name: en.ui.tryAgain }))

  // then the pinned row shows the current data
  await within(teacherRows()[0]).findByRole('button', {
    name: en.adminTeachers.actions.reactivate,
  })
  expect(lookupRequests()).toHaveLength(2)
  expect(screen.getAllByText('Zoe Young')).toHaveLength(1)
})

test('[web-admin-teachers/R3-S8] A standalone link keeps its state when its teacher arrives', async () => {
  // given the lookup is held, so the link is above the list, with Copied shown and focus in it
  const gate = held()
  pinBackend(() => people(3), {
    lookup: () => gate.promise.then(() => json({ items: [ZOE()], total: 1 })),
  })
  openAt(['/admin'])
  await screen.findByText('Person 01')
  await createZoe()
  const linkField = await screen.findByDisplayValue(ZOE_LINK)
  expect(linkField.closest('table')).toBeNull()
  Object.assign(navigator, { clipboard: { writeText: vi.fn(async () => {}) } })
  const copy = screen.getByRole('button', { name: en.issuedLink.copy })
  fireEvent.click(copy)
  await screen.findByText(en.issuedLink.copied)
  copy.focus()

  // when the held lookup returns her
  await act(async () => gate.release())

  // then the same link is in the full-span row after her pinned row, the Copied feedback
  // stays and focus is on the equivalent control
  await zoeFirst()
  expect(screen.getAllByDisplayValue(ZOE_LINK)).toHaveLength(1)
  expect(screen.getByDisplayValue(ZOE_LINK).closest('table')).not.toBeNull()
  expect(screen.getByText(en.issuedLink.copied)).toBeTruthy()
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: en.issuedLink.copy }),
  )
})

test('[web-admin-teachers/R3-S8] Add teacher keeps focus when the held lookup arrives', async () => {
  // given the lookup is held and focus is on Add teacher
  const gate = held()
  pinBackend(() => people(3), {
    lookup: () => gate.promise.then(() => json({ items: [ZOE()], total: 1 })),
  })
  openAt(['/admin'])
  await screen.findByText('Person 01')
  await createZoe()
  await screen.findByDisplayValue(ZOE_LINK)
  const add = await addButton()
  add.focus()

  // when the lookup returns her
  await act(async () => gate.release())

  // then Add teacher retains focus
  await zoeFirst()
  expect(document.activeElement).toBe(add)
})

test('[web-admin-teachers/R3-S9] The link stays when the pin ends', async () => {
  // given Zoe pinned with her link after her row and Copied shown
  pinBackend(() => people(45), {
    lookup: () => json({ items: [ZOE()], total: 1 }),
  })
  openAt(['/admin'])
  await screen.findByText('Person 01')
  await createZoe()
  await zoeFirst()
  Object.assign(navigator, { clipboard: { writeText: vi.fn(async () => {}) } })
  fireEvent.click(screen.getByRole('button', { name: en.issuedLink.copy }))
  await screen.findByText(en.issuedLink.copied)

  // when the search changes and the response does not hold her
  type('person 3')
  await pause()
  await screen.findByText('Person 30')

  // then the badge is gone and the same link box, with Copied, is above the list
  expect(screen.queryByText(en.adminTeachers.justAdded)).toBeNull()
  expect(screen.getByDisplayValue(ZOE_LINK).closest('table')).toBeNull()
  expect(screen.getByText(en.issuedLink.copied)).toBeTruthy()
})

test('[web-admin-teachers/R3-S9] The link is after her row when the response holds her', async () => {
  // given Zoe pinned, and the next page's response holds her too
  pinBackend(() => people(45), {
    lookup: () => json({ items: [ZOE()], total: 1 }),
    list: (params) =>
      params.get('page') === '1'
        ? json({ items: [ZOE(), ...people(19)], total: 46 })
        : searchable(people(45))(params),
  })
  openAt(['/admin'])
  await screen.findByText('Person 01')
  await createZoe()
  await zoeFirst()

  // when the page changes
  fireEvent.click(pagerButton(0, 'next'))
  await waitFor(() => expect(here()).toContain('page=2'))
  await waitFor(() =>
    expect(screen.queryByText(en.adminTeachers.justAdded)).toBeNull(),
  )

  // then the link box is in the full-span row after her row
  const row = teacherRowFor('Zoe Young')
  expect(
    followAfter(row).getByLabelText(
      en.issuedLink.label.replace('{{name}}', 'Zoe Young'),
    ),
  ).toBeTruthy()
})

test('[web-admin-teachers/R3-S10] Both the lookup and the reload fail', async () => {
  // given the create succeeds, the lookup fails and the reload fails
  let viewLoads = 0
  const all = people(3)
  pinBackend(() => all, {
    list: (params) =>
      viewLoads++ === 0
        ? searchable(all)(params)
        : problem(500, 'INTERNAL_ERROR'),
    lookup: () => problem(500, 'INTERNAL_ERROR'),
  })
  openAt(['/admin'])
  await screen.findByText('Person 01')

  // when she is created
  await createZoe()

  // then the link is above the list with the error and Try again, and no badge
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.errors.INTERNAL_ERROR)
  expect(screen.getByDisplayValue(ZOE_LINK).closest('table')).toBeNull()
  expect(screen.queryByText(en.adminTeachers.justAdded)).toBeNull()

  // and Try again reloads the view only, with no lookup
  viewLoads = 0
  all.push(people(4)[3])
  const lookups = lookupRequests().length
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  // the fourth person shows only when the reload itself succeeded
  await screen.findByText('Person 04')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(lookupRequests()).toHaveLength(lookups)
  expect(screen.getByDisplayValue(ZOE_LINK).closest('table')).toBeNull()
})

function expectRefreshError(text = en.adminTeachers.refreshFailed) {
  expect(screen.getByRole('alert').textContent).toBe(text)
  expect(screen.queryByText(en.errors.INTERNAL_ERROR)).toBeNull()
  expect(screen.queryByText(en.adminTeachers.empty)).toBeNull()
  expect(screen.queryByText(/No teachers match/)).toBeNull()
  expect(
    screen.queryByRole('button', { name: en.adminTeachers.search.clear }),
  ).toBeNull()
  expect(pageHeader().getByText('0', { exact: true })).toBeTruthy()
}

// An empty list (of `entry`'s view) that fails to reload after a create whose lookup
// answers `found`. `next` answers the view's loads after that.
async function failRefreshOfEmpty(
  entry: string,
  found: ReturnType<typeof teacher>[],
) {
  let loads = 0
  const state = {
    next: (): Response | Promise<Response> => problem(500, 'INTERNAL_ERROR'),
  }
  pinBackend(() => [], {
    lookup: () => jsonPage(found),
    list: () => (loads++ === 0 ? jsonPage([]) : state.next()),
  })
  openAt([entry])
  await screen.findByText(
    entry === '/admin' ? en.adminTeachers.empty : 'No teachers match “zzz”.',
  )
  await createZoe()
  await screen.findByRole('alert')
  return state
}

test('[web-admin-teachers/R1-S14] A failed refresh of an empty list says so', async () => {
  // given an empty list, a create with a link and a lookup that finds nothing
  const state = await failRefreshOfEmpty('/admin', [])

  // then the link is above the list with the refresh alert and no empty text or table
  expectRefreshError()
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
  expect(screen.getByDisplayValue(ZOE_LINK)).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()

  // and a pending "Try again" keeps them, and a successful answer removes the alert
  const retried = heldAnswer()
  state.next = () => retried.answer
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  await act(async () => {})
  expectRefreshError()
  expect(screen.queryByRole('table')).toBeNull()
  await retried.release(jsonPage([]))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByText(en.adminTeachers.empty)).toBeTruthy()
})

test('[web-admin-teachers/R1-S14] The refresh alert in Russian', async () => {
  // given the failed refresh of an empty list
  await failRefreshOfEmpty('/admin', [])

  try {
    // when the language changes, which reloads, and the reload fails too
    await act(() => i18n.changeLanguage('ru'))

    // then
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'Не удалось обновить список учителей.',
      ),
    )
    expect(screen.queryByText(ru.adminTeachers.empty)).toBeNull()
  } finally {
    await act(() => i18n.changeLanguage('en'))
  }
})

test('[web-admin-teachers/R1-S14] A pinned teacher stands under the same alert', async () => {
  // given the lookup finds the teacher
  await failRefreshOfEmpty('/admin', [ZOE()])

  // then her pinned row and link row are shown, and the count stays 0
  await zoeFirst()
  expectRefreshError()
  expect(
    followAfter(teacherRowFor('Zoe Young')).getByDisplayValue(ZOE_LINK),
  ).toBeTruthy()
})

test('[web-admin-teachers/R1-S14] A search with no result shows no no-match text under the alert', async () => {
  // given the shown view is a search with no result
  await failRefreshOfEmpty('/admin?q=zzz', [])

  // then
  expectRefreshError()
  expect(screen.queryByRole('table')).toBeNull()
})

test.each(['first load', 'refresh of a list with teachers'] as const)(
  '[web-admin-teachers/R1-S14] The generic error text stays for a failed %s',
  async (run) => {
    // given
    let loads = 0
    pinBackend(() => [], {
      lookup: () => jsonPage([]),
      list: () =>
        loads++ === 0 && run !== 'first load'
          ? jsonPage([teacher()])
          : problem(500, 'INTERNAL_ERROR'),
    })
    openAt(['/admin'])

    // when
    if (run !== 'first load') {
      await screen.findByText('Anna Smith')
      await createZoe()
    }

    // then
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(en.errors.INTERNAL_ERROR)
    expect(screen.queryByText(en.adminTeachers.refreshFailed)).toBeNull()
  },
)

const teacherSelf = {
  id: '10',
  name: 'Anna Smith',
  email: 'anna@example.com',
  role: 'TEACHER',
  timeZone: 'UTC',
}

// The admin's page whose writes are refused with 403 `FORBIDDEN`. The first `me` is the
// admin; the check after the refusal answers `check`.
function refusing(check: Handler) {
  let reads = 0
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const path = url.replace('/api/', '').split('?')[0]
    if (path === 'me') {
      return Promise.resolve(++reads === 1 ? json(admin) : check())
    }
    if (path === 'languages') {
      return Promise.resolve(languagesResponse())
    }
    if (method === 'GET' && path === 'admin/teachers') {
      return Promise.resolve(jsonPage([teacher()]))
    }
    if (method === 'GET' && path === 'teacher/courses') {
      return Promise.resolve(jsonPage([]))
    }
    return Promise.resolve(problem(403, 'FORBIDDEN'))
  })
}

// A request that answers when `release` is called.
function heldAnswer() {
  let release: (response: Response) => void = () => undefined
  const answer = new Promise<Response>((resolve) => {
    release = resolve
  })
  return {
    answer,
    release: (response: Response) => act(async () => release(response)),
  }
}

async function onTeacherCabinet() {
  const title = await screen.findByRole('heading', {
    level: 1,
    name: en.rail.courses,
  })
  await waitFor(() => expect(document.activeElement).toBe(title))
  expect(await screen.findByText(en.courses.empty)).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByText(en.login.sessionEnded)).toBeNull()
}

test('[web-auth/R2-S9] A 403 after the session became a teacher’s opens the teacher cabinet', async () => {
  // given an admin, a request still running and a check that is held
  const check = heldAnswer()
  const old = heldAnswer()
  refusing(() => check.answer)
  const refused = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation((url: string, init?: RequestInit) =>
    url === '/api/old' ? old.answer : refused(url, init),
  )
  open()
  const row = await rowOf('Anna Smith')
  const late = apiRequest('old').catch((error: unknown) => error)
  const press = row.getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.actions.resetLink,
  })

  // when
  fireEvent.click(press)

  // then while the check is held the button is busy and nothing is reported
  await waitFor(() => expect(actionCalls('GET me')).toHaveLength(2))
  expect(press.disabled).toBe(true)
  expect(press.getAttribute('aria-busy')).toBe('true')
  expect(screen.queryByRole('alert')).toBeNull()

  // and when it answers with the teacher
  await check.release(json(teacherSelf))
  await onTeacherCabinet()

  // and a late 401 of the replaced session changes nothing
  await old.release(problem(401, 'UNAUTHENTICATED'))
  expect(await late).toMatchObject({ status: 401 })
  await onTeacherCabinet()
})

test('[web-admin-teachers/R5-S7] A refused link request shows one message', async () => {
  // given
  refusing(() => json(admin))
  open()
  const row = await rowOf('Anna Smith')
  const press = row.getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.actions.resetLink,
  })

  // when
  fireEvent.click(press)

  // then
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.errors.FORBIDDEN)
  await waitFor(() => expect(document.activeElement).toBe(press))
  expect(press.disabled).toBe(false)
  expect(
    row.getByRole<HTMLButtonElement>('button', {
      name: en.adminTeachers.actions.deactivate,
    }).disabled,
  ).toBe(false)
  expect(screen.getAllByRole('alert')).toHaveLength(1)
  expect(screen.queryByLabelText(/^Link for/)).toBeNull()
  expect(actionCalls('GET me')).toHaveLength(2)
  expect(listCalls()).toBe(1)
})

test('[web-admin-teachers/R5-S7] The focus Safari leaves on the page area goes back to the button', async () => {
  // given a held refusal and a tap that focused <main>, not the button
  const refusal = heldAnswer()
  refusing(() => json(admin))
  const refused = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation((url: string, init?: RequestInit) =>
    url.endsWith('/reset-link') ? refusal.answer : refused(url, init),
  )
  open()
  const row = await rowOf('Anna Smith')
  const press = row.getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.actions.resetLink,
  })
  fireEvent.click(press)
  await waitFor(() => expect(press.disabled).toBe(true))
  screen.getByRole('main').focus()
  expect(document.activeElement).toBe(screen.getByRole('main'))

  // when
  await refusal.release(problem(403, 'FORBIDDEN'))

  // then
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.errors.FORBIDDEN)
  await waitFor(() => expect(document.activeElement).toBe(press))
  expect(press.disabled).toBe(false)
})

test.each(['a teacher', 'an admin'])(
  '[web-auth/R2-S12] The "Add teacher" dialog after a 403 (the check: %s)',
  async (role) => {
    // given a filled dialog whose create request is refused
    refusing(() => json(role === 'an admin' ? admin : teacherSelf))
    open()
    await fillForm('New Teacher', 'new@example.com')

    // when
    fireEvent.click(submitButton())

    // then
    if (role === 'a teacher') {
      await onTeacherCabinet()
      return
    }
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(en.errors.FORBIDDEN)
    await waitFor(() => expect(document.activeElement).toBe(submitButton()))
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(
      screen.getByLabelText<HTMLInputElement>(en.adminTeachers.create.name)
        .value,
    ).toBe('New Teacher')
    expect(
      screen.getByLabelText<HTMLInputElement>(en.adminTeachers.create.email)
        .value,
    ).toBe('new@example.com')
  },
)

test.each([false, true])(
  '[web-admin-teachers/R2-S13] A pending and a repeated language retry keep the error; the success goes to the select (focus moved: %s)',
  async (moved) => {
    const requests = languageRequests(languagesResponse, () =>
      problem(500, 'INTERNAL_ERROR'),
    )
    backend({ list: () => jsonPage([]), languages: requests.handler })
    open()
    await openDialog()

    await expectLanguageRetry(requests, {
      scope: () => screen.getByRole('dialog'),
      select: languageSelect,
      other: moved
        ? () => screen.getByLabelText(en.adminTeachers.create.name)
        : undefined,
    })
  },
)

test('[web-admin-teachers/R2-S13] A language retry with focus left on the dialog frame goes to the select', async () => {
  const requests = languageRequests(languagesResponse, () =>
    problem(500, 'INTERNAL_ERROR'),
  )
  backend({ list: () => jsonPage([]), languages: requests.handler })
  open()
  await openDialog()
  const dialog = screen.getByRole('dialog')
  const retry = await within(dialog).findByRole('button', {
    name: en.ui.tryAgain,
  })
  retry.focus()
  fireEvent.click(retry)
  // as after a click on blank dialog space; jsdom focuses a dialog only with a tabindex
  dialog.tabIndex = -1
  dialog.focus()
  expect(document.activeElement).toBe(dialog)

  await requests.succeed()

  await waitForFocus(languageSelect)
})

// ---- A stale row action error is cleared (R4-S10) ----

type AlertKind = 'failure' | 'rowFailure' | 'noLink' | 'linkNotShown'

function notShown(name: string, action: string) {
  return `${name}: a link was created, but it could not be shown. Earlier links no longer work. To create a new one, use “${action}”.`
}

function noLinkText(email: string) {
  return en.adminTeachers.create.noLink.replace('{{email}}', email)
}

const ALERTS: Record<AlertKind, string> = {
  failure: en.errors.NOT_FOUND,
  rowFailure: en.errors.INTERNAL_ERROR,
  noLink: noLinkText('nolink@example.com'),
  linkNotShown: notShown('Person 01', en.adminTeachers.actions.resetLink),
}

const KINDS = ['failure', 'rowFailure', 'noLink', 'linkNotShown'] as const

// A next-step text, which outlives the view.
const isInstruction = (kind: AlertKind) =>
  kind === 'noLink' || kind === 'linkNotShown'

// The kinds whose alert stands in the row of the teacher; the others stand above the list.
const inRow = (kind: AlertKind) =>
  kind === 'rowFailure' || kind === 'linkNotShown'

function expectAlertPlace(kind: AlertKind, text: string) {
  const alert = screen.getByText(text).closest('[role="alert"]')!
  if (inRow(kind)) {
    expect(alert.closest('tr')).toBe(
      teacherRowFor('Person 01').nextElementSibling,
    )
  } else {
    expect(alert.closest('table')).toBeNull()
  }
}

// 45 teachers where an action of `kind` on the current page leaves its alert. `state.next`
// answers the next load of the view; `state.third` holds Person 03's link request.
function staleBackend(kind: AlertKind, failing = '100') {
  const answer = searchable(people(45))
  const third = heldAnswer()
  const state = {
    next: undefined as (() => Response | Promise<Response>) | undefined,
    third,
    // Holds the second link request of the failing teacher.
    again: undefined as Promise<Response> | undefined,
    created: [] as unknown[],
  }
  state.created =
    kind === 'noLink'
      ? [{ id: ZOE_ID }]
      : [{ id: ZOE_ID, setPasswordLink: 'x' }]
  listBackend(
    (params) => {
      const next = state.next
      if (params.get('size') !== '100' && next) {
        state.next = undefined
        return next()
      }
      return answer(params)
    },
    {
      [`POST admin/users/${failing}/reset-link`]: () => {
        const again = state.again
        if (again) {
          return again
        }
        return kind === 'linkNotShown'
          ? json({}, 201)
          : kind === 'rowFailure'
            ? problem(500, 'INTERNAL_ERROR')
            : problem(404, 'NOT_FOUND')
      },
      'POST admin/users/101/reset-link': () =>
        json({ link: 'https://x.test/set#token=p2' }, 201),
      'POST admin/users/102/reset-link': () => third.answer,
      'POST admin/teachers': () => json(state.created.shift(), 201),
    },
  )
  return state
}

async function settled(loads: number) {
  await waitFor(() => expect(viewRequests().length).toBeGreaterThan(loads))
  await act(async () => {})
}

// Makes the alert of `kind` with a row action (or a create) and waits for its reload.
async function raise(kind: AlertKind, name = 'Person 01') {
  const loads = viewRequests().length
  if (kind === 'noLink') {
    await createZoe('nolink@example.com')
  } else {
    fireEvent.click(
      (await rowOf(name)).getByRole('button', {
        name: en.adminTeachers.actions.resetLink,
      }),
    )
  }
  const text =
    kind === 'linkNotShown'
      ? notShown(name, en.adminTeachers.actions.resetLink)
      : ALERTS[kind]
  await screen.findByText(text)
  await settled(loads)
  return text
}

type Trigger = {
  // An instruction alert stays after it.
  keepsInstruction: boolean
  link?: boolean
  reloadFails?: boolean
  run: (
    state: ReturnType<typeof staleBackend>,
    kind: AlertKind,
  ) => Promise<void>
}

async function loadAfter(action: () => unknown) {
  const loads = viewRequests().length
  await action()
  await settled(loads)
}

const TRIGGERS: Record<string, Trigger> = {
  Close: {
    keepsInstruction: true,
    link: true,
    run: async () => {
      fireEvent.click(screen.getByRole('button', { name: en.issuedLink.close }))
    },
  },
  'Try again': {
    keepsInstruction: true,
    reloadFails: true,
    run: () =>
      loadAfter(() =>
        fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain })),
      ),
  },
  'a search': {
    keepsInstruction: true,
    run: () =>
      loadAfter(() => {
        type('person 3')
        enter()
      }),
  },
  Next: {
    keepsInstruction: true,
    run: () => loadAfter(() => press(pagerButton(0, 'next'))),
  },
  Back: { keepsInstruction: true, run: () => loadAfter(() => go(-1)) },
  Forward: { keepsInstruction: true, run: () => loadAfter(() => go(1)) },
  'another row action': {
    keepsInstruction: false,
    run: async (state, kind) => {
      // of the same row for an alert in a row, of any row for one above the list
      const held = heldAnswer()
      if (inRow(kind)) {
        state.again = held.answer
      }
      fireEvent.click(
        (await rowOf(inRow(kind) ? 'Person 01' : 'Person 03')).getByRole(
          'button',
          { name: en.adminTeachers.actions.resetLink },
        ),
      )
      // gone as soon as the action starts, its request still held
      await act(async () => {})
      expect(screen.queryByRole('alert')).toBeNull()
      await (inRow(kind) ? held : state.third).release(
        json({ link: 'https://x.test/set#p3' }, 201),
      )
    },
  },
  'a create': {
    keepsInstruction: false,
    run: async (state) => {
      state.created = [{ id: ZOE_ID, setPasswordLink: ZOE_LINK }]
      await loadAfter(() => createZoe())
      await screen.findByDisplayValue(ZOE_LINK)
    },
  },
  'a create without a link': {
    keepsInstruction: false,
    run: async (state) => {
      state.created = [{ id: ZOE_ID }]
      await loadAfter(() => createZoe('second@example.com'))
      await screen.findByText(noLinkText('second@example.com'))
    },
  },
}

test.each(
  KINDS.flatMap((kind) =>
    Object.keys(TRIGGERS).map((name) => [kind, name] as const),
  ),
)(
  '[web-admin-teachers/R4-S10] An old action error is cleared (%s, then %s)',
  async (kind, name) => {
    // given a row action failed and the list has loaded again
    const trigger = TRIGGERS[name]
    const state = staleBackend(kind)
    openAt(['/admin?page=2', '/admin', '/admin?page=3'], 1)
    await screen.findByText('Person 01')
    if (trigger.link) {
      fireEvent.click(
        (await rowOf('Person 02')).getByRole('button', {
          name: en.adminTeachers.actions.resetLink,
        }),
      )
      await screen.findByDisplayValue('https://x.test/set#token=p2')
      await act(async () => {})
    }
    if (trigger.reloadFails) {
      // another text than the row's alert, so the two are told apart
      state.next = () =>
        kind === 'rowFailure'
          ? problem(429, 'RATE_LIMITED')
          : problem(500, 'INTERNAL_ERROR')
    }
    const text = await raise(kind)
    expectAlertPlace(kind, text)

    // when
    await trigger.run(state, kind)

    // then a failure is gone, an instruction stays unless a row action or a create came
    if (isInstruction(kind) && trigger.keepsInstruction) {
      expect(screen.getByText(text)).toBeTruthy()
    } else {
      expect(screen.queryByText(text)).toBeNull()
      expect(screen.queryAllByRole('alert')).toHaveLength(
        name === 'a create without a link' ? 1 : 0,
      )
    }
  },
)

test.each(['rowFailure', 'linkNotShown'] as const)(
  "[web-admin-teachers/R4-S10] An alert in a row stays through another row's action (%s)",
  async (kind) => {
    // given the alert in Person 01's row
    const state = staleBackend(kind)
    openAt(['/admin'])
    await screen.findByText('Person 01')
    const text = await raise(kind)

    // when another row's action starts and ends
    fireEvent.click(
      (await rowOf('Person 03')).getByRole('button', {
        name: en.adminTeachers.actions.resetLink,
      }),
    )
    await act(async () => {})
    expectAlertPlace(kind, text)
    await loadAfter(() =>
      state.third.release(json({ link: 'https://x.test/set#p3' }, 201)),
    )

    // then
    expectAlertPlace(kind, text)
  },
)

test.each(KINDS)(
  '[web-admin-teachers/R4-S10] The alert stays when its own reload is past the end (%s)',
  async (kind) => {
    // given page 3, where the reload after the action answers past the end
    const state = staleBackend(kind, '140')
    openAt(['/admin', '/admin?page=3'])
    await screen.findByText('Person 41')
    state.next = () => json({ items: [], total: 40 })

    // when
    const text = await raise(kind, 'Person 41')

    // then the page is replaced by the last one and the alert stays
    await screen.findByText('Person 21')
    expect(here()).toBe('/admin?page=2|REPLACE')
    expect(screen.getByText(text)).toBeTruthy()

    // and a later view change treats it as usual
    await loadAfter(() => press(pagerButton(0, 'previous')))
    expect(screen.queryByText(text) === null).toBe(!isInstruction(kind))
  },
)

test('[web-admin-teachers/R4-S10] After a past-the-end replace a later visit to that page clears again', async () => {
  // given the error kept across the replace to page 2, then page 1
  const state = staleBackend('failure', '140')
  const original = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation((url: string, init?: RequestInit) =>
    url.endsWith('/admin/users/100/reset-link')
      ? Promise.resolve(problem(404, 'NOT_FOUND'))
      : original(url, init),
  )
  openAt(['/admin?page=3'])
  await screen.findByText('Person 41')
  state.next = () => json({ items: [], total: 40 })
  await raise('failure', 'Person 41')
  await screen.findByText('Person 21')
  await loadAfter(() => press(pagerButton(0, 'previous')))
  await raise('failure', 'Person 01')

  // when the admin goes to page 2 again
  await loadAfter(() => press(pagerButton(0, 'next')))

  // then
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-admin-teachers/R4-S10] A Back that overtakes the past-the-end replace clears the error', async () => {
  // given the reload of page 3 is held, to answer past the end
  const state = staleBackend('failure', '140')
  const reload = heldAnswer()
  openAt(['/admin', '/admin?page=3'])
  await screen.findByText('Person 41')
  state.next = () => reload.answer
  await raise('failure', 'Person 41')

  // when Back comes before the replaced page is rendered
  await act(async () => {
    void reload.release(json({ items: [], total: 40 }))
    await new Promise((resolve) => setTimeout(resolve, 0))
    void navigateTo(-1)
  })

  // then
  await screen.findByText('Person 01')
  expect(here()).toBe('/admin|POP')
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-admin-teachers/R4-S10] A language switch leaves the action error', async () => {
  // given
  staleBackend('failure')
  openAt(['/admin'])
  await screen.findByText('Person 01')
  const text = await raise('failure')

  try {
    // when
    await loadAfter(() => act(() => i18n.changeLanguage('ru')))

    // then
    expect(screen.getByText(text)).toBeTruthy()
  } finally {
    await act(() => i18n.changeLanguage('en'))
  }
})

// ---- The link goes with a deactivation (R3-S15) ----

const ANNA_LINK = 'https://x.test/set#token=anna'

async function confirmDeactivation(row: ReturnType<typeof within>) {
  fireEvent.click(deactivateButton(row))
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.adminTeachers.deactivate.confirm,
    }),
  )
}

// Anna and Bob, where a deactivation marks the teacher deactivated, or answers `answer`.
function annaAndBob(answer?: () => Response | Promise<Response>) {
  const state = {
    teachers: [
      teacher(),
      teacher({ id: '11', name: 'Bob Brown', email: 'bob@example.com' }),
    ],
  }
  const deactivate = (id: string) => () => {
    if (answer) return answer()
    state.teachers = state.teachers.map((item) =>
      item.id === id ? { ...item, active: false } : item,
    )
    return new Response(null, { status: 204 })
  }
  world([], {
    'GET admin/teachers': () => jsonPage(state.teachers),
    [RESET]: () => json({ link: ANNA_LINK }, 201),
    [DEACTIVATE]: deactivate('10'),
    'POST admin/teachers/11/deactivate': deactivate('11'),
  })
}

async function annaWithLink() {
  open()
  fireEvent.click(
    (await rowOf('Anna Smith')).getByRole('button', {
      name: en.adminTeachers.actions.resetLink,
    }),
  )
  await screen.findByDisplayValue(ANNA_LINK)
  await waitFor(() => expect(listCalls()).toBe(2))
  await act(async () => {})
}

function expectNoLink(link: string) {
  expect(screen.queryByDisplayValue(link)).toBeNull()
  expect(screen.queryByRole('button', { name: en.issuedLink.close })).toBeNull()
}

test('[web-admin-teachers/R3-S15] Deactivating the teacher removes the link', async () => {
  // given Anna's link after her row, with "Copied"
  vi.stubGlobal('navigator', {
    clipboard: { writeText: vi.fn(async () => {}) },
  })
  annaAndBob()
  await annaWithLink()
  fireEvent.click(screen.getByRole('button', { name: en.issuedLink.copy }))
  await screen.findByText(en.issuedLink.copied)

  // when
  await confirmDeactivation(await rowOf('Anna Smith'))

  // then the box and its row are gone, also after the reload, and focus is on Reactivate
  const reactivate = await (
    await rowOf('Anna Smith')
  ).findByRole('button', { name: en.adminTeachers.actions.reactivate })
  expectNoLink(ANNA_LINK)
  await waitFor(() => expect(document.activeElement).toBe(reactivate))
  expect(listCalls()).toBe(3)
  expect(teacherRowFor('Anna Smith').nextElementSibling).toBe(
    teacherRowFor('Bob Brown'),
  )
})

test.each([
  ['a failed deactivation', 'Anna Smith'],
  ['a deactivation of another teacher', 'Bob Brown'],
])(
  '[web-admin-teachers/R3-S15] The link stays through %s',
  async (run, name) => {
    // given
    annaAndBob(
      run === 'a failed deactivation'
        ? () => problem(500, 'INTERNAL_ERROR')
        : undefined,
    )
    await annaWithLink()

    // when
    await confirmDeactivation(await rowOf(name))
    await waitFor(() => expect(listCalls()).toBe(3))
    await act(async () => {})

    // then
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(
      followAfter(teacherRowFor('Anna Smith')).getByDisplayValue(ANNA_LINK),
    ).toBeTruthy()
  },
)

test('[web-admin-teachers/R3-S15] Deactivating a pinned new teacher removes her link', async () => {
  // given Zoe just created, pinned, with her link
  let zoe = ZOE()
  pinBackend(() => people(3), {
    lookup: () => jsonPage([zoe]),
  })
  alsoAnswer(
    (url) => url.endsWith(`/admin/teachers/${ZOE_ID}/deactivate`),
    () => {
      zoe = { ...zoe, active: false }
      return new Response(null, { status: 204 })
    },
  )
  openAt(['/admin'])
  await screen.findByText('Person 01')
  await createZoe()
  await zoeFirst()
  expect(screen.getByDisplayValue(ZOE_LINK)).toBeTruthy()

  // when
  await confirmDeactivation(within(teacherRows()[0]))

  // then
  const reactivate = await within(teacherRows()[0]).findByRole('button', {
    name: en.adminTeachers.actions.reactivate,
  })
  expectNoLink(ZOE_LINK)
  await waitFor(() => expect(document.activeElement).toBe(reactivate))
})

test.each([true, false])(
  '[web-admin-teachers/R3-S15] A held deactivation from a view left behind focuses Add teacher (link shown above the list: %s)',
  async (linked) => {
    // given a held deactivation and Back to a view without her, with her link or without
    const gate = heldAnswer()
    const answer = searchable(people(45))
    listBackend(answer, {
      'POST admin/users/120/reset-link': () => json({ link: ANNA_LINK }, 201),
      'POST admin/teachers/120/deactivate': () => gate.answer,
    })
    openAt(['/admin', '/admin?page=2'])
    if (linked) {
      fireEvent.click(
        (await rowOf('Person 21')).getByRole('button', {
          name: en.adminTeachers.actions.resetLink,
        }),
      )
      await screen.findByDisplayValue(ANNA_LINK)
      await waitFor(() => expect(listRequests()).toHaveLength(2))
    }
    await confirmDeactivation(await rowOf('Person 21'))
    await go(-1)
    await screen.findByText('Person 01')
    if (linked) {
      expect(screen.getByDisplayValue(ANNA_LINK).closest('table')).toBeNull()
    }
    const loads = listRequests().length

    // when the request succeeds
    await gate.release(new Response(null, { status: 204 }))

    // then the box is gone, and focus is on Add teacher (R4-S17)
    await waitFor(() => expect(listRequests()).toHaveLength(loads + 1))
    await act(async () => {})
    expectNoLink(ANNA_LINK)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(await addButton())
  },
)

test('[web-admin-teachers/R3-S15] A link without a usable id stays through a deactivation', async () => {
  // given a link created without an id
  listBackend(searchable(people(3)), {
    'POST admin/teachers': () => json({ setPasswordLink: ZOE_LINK }, 201),
    'POST admin/teachers/100/deactivate': () =>
      new Response(null, { status: 204 }),
  })
  openAt(['/admin'])
  await screen.findByText('Person 01')
  await createZoe()
  await screen.findByDisplayValue(ZOE_LINK)
  await waitFor(() => expect(listRequests()).toHaveLength(2))

  // when
  await confirmDeactivation(await rowOf('Person 01'))
  await waitFor(() => expect(listRequests()).toHaveLength(3))
  await act(async () => {})

  // then
  expect(screen.getByDisplayValue(ZOE_LINK)).toBeTruthy()
})

// ---- A link that cannot be shown (R5-S8) ----

const BOB_LINK = 'https://x.test/set#token=bob'

// An answer whose body stream fails before its end.
function cutBody() {
  return new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"li'))
        controller.error(new TypeError('network lost'))
      },
    }),
    { status: 200 },
  )
}

const unreadable: [string, (key: string) => Response][] = [
  ['not JSON', () => new Response('<html></html>', { status: 200 })],
  ['cut before its end', () => cutBody()],
  ['without the link', () => json({ id: '10' })],
  ['with a link that is not a string', (key) => json({ [key]: 5 })],
  ['with an empty link', (key) => json({ [key]: '' })],
]

// Anna (and Bob): the first link request of `owner` answers a good link, `answer` is what
// the request under test gets. `deactivated` then makes Anna deactivated in the list.
function linkWorld(options: {
  hasPassword?: boolean
  answer: () => Response | Promise<Response>
  owner?: 'anna' | 'bob'
  deactivated?: boolean
}) {
  const state = {
    anna: teacher({ hasPassword: options.hasPassword ?? true }),
  }
  const bob = teacher({ id: '11', name: 'Bob Brown', email: 'bob@x.test' })
  let issued = false
  const first = () => {
    issued = true
    if (options.deactivated) state.anna = { ...state.anna, active: false }
    return json({ link: options.owner === 'bob' ? BOB_LINK : ANNA_LINK }, 201)
  }
  world([], {
    'GET admin/teachers': () => jsonPage([state.anna, bob]),
    [RESET]: () =>
      !issued && options.owner !== 'bob' ? first() : options.answer(),
    'POST admin/users/11/reset-link': first,
    [REACTIVATE]: options.answer,
  })
}

function rowButton(row: Awaited<ReturnType<typeof rowOf>>, key: ActionKey) {
  return row.getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.actions[key],
  })
}

type ActionKey = 'resetLink' | 'inviteLink' | 'reactivate'

// Shows an earlier link, then presses Anna's `key` button and returns it.
async function pressAfterEarlierLink(
  key: ActionKey,
  owner: 'anna' | 'bob' = 'anna',
  first: ActionKey = key === 'reactivate' ? 'resetLink' : key,
) {
  open()
  const name = owner === 'bob' ? 'Bob Brown' : 'Anna Smith'
  fireEvent.click(
    rowButton(await rowOf(name), owner === 'bob' ? 'resetLink' : first),
  )
  await screen.findByDisplayValue(owner === 'bob' ? BOB_LINK : ANNA_LINK)
  await waitFor(() => expect(listCalls()).toBe(2))
  await act(async () => {})
  const anna = await rowOf('Anna Smith')
  const button = rowButton(anna, key)
  await waitFor(() => expect(button.disabled).toBe(false))
  button.focus()
  fireEvent.click(button)
  return button
}

// jsdom keeps focus on a button that becomes disabled, a browser drops it to the body.
function loseFocus() {
  const elsewhere = document.createElement('button')
  document.body.append(elsewhere)
  elsewhere.focus()
  elsewhere.blur()
  elsewhere.remove()
  expect(document.activeElement).toBe(document.body)
}

async function reloaded() {
  await waitFor(() => expect(listCalls()).toBe(3))
  await act(async () => {})
}

async function expectNotShown(text: string) {
  await reloaded()
  expect(
    screen.getAllByRole('alert').map((alert) => alert.textContent),
  ).toEqual([text])
  expect(screen.queryByDisplayValue(ANNA_LINK)).toBeNull()
  const anna = within(teacherRowFor('Anna Smith'))
  for (const button of anna.getAllByRole<HTMLButtonElement>('button')) {
    expect(button.disabled).toBe(false)
  }
}

test.each(
  unreadable.flatMap(([body, answer]) =>
    (['resetLink', 'inviteLink'] as const).map(
      (key) => [key, body, answer] as const,
    ),
  ),
)(
  '[web-admin-teachers/R5-S8] A link that cannot be shown is reported (%s, %s)',
  async (key, _body, answer) => {
    // given Anna's earlier link and an unreadable answer, held
    const gate = held()
    linkWorld({
      hasPassword: key === 'resetLink',
      answer: () => gate.promise.then(() => answer('link')),
    })
    const button = await pressAfterEarlierLink(key)
    loseFocus()

    // when
    await act(async () => gate.release())

    // then one alert, her earlier link gone, the list reloaded, focus on the pressed button
    await expectNotShown(notShown('Anna Smith', en.adminTeachers.actions[key]))
    expect(document.activeElement).toBe(button)
  },
)

test('[web-admin-teachers/R5-S8] The focus Safari leaves on the page area goes back to the button', async () => {
  // given a tap that focused <main>, not the button
  const gate = held()
  linkWorld({ answer: () => gate.promise.then(() => json({})) })
  const button = await pressAfterEarlierLink('resetLink')
  screen.getByRole('main').focus()
  expect(document.activeElement).toBe(screen.getByRole('main'))

  // when
  await act(async () => gate.release())

  // then
  await expectNotShown(
    notShown('Anna Smith', en.adminTeachers.actions.resetLink),
  )
  expect(document.activeElement).toBe(button)
})

test('[web-admin-teachers/R5-S8] Focus the admin moved is left alone', async () => {
  // given a held request and focus moved to the search field
  const gate = held()
  linkWorld({ answer: () => gate.promise.then(() => json({})) })
  await pressAfterEarlierLink('resetLink')
  searchBox().focus()

  // when
  await act(async () => gate.release())

  // then
  await expectNotShown(
    notShown('Anna Smith', en.adminTeachers.actions.resetLink),
  )
  expect(document.activeElement).toBe(searchBox())
})

test.each(unreadable)(
  '[web-admin-teachers/R5-S8] A reactivation whose link cannot be shown is reported (%s)',
  async (_body, answer) => {
    // given a deactivated Anna whose older link box is shown
    linkWorld({
      deactivated: true,
      answer: () => answer('setPasswordLink'),
    })

    // when
    await pressAfterEarlierLink('reactivate')

    // then
    await expectNotShown(
      notShown('Anna Smith', en.adminTeachers.actions.inviteLink),
    )
  },
)

test.each(['resetLink', 'reactivate'] as const)(
  "[web-admin-teachers/R5-S8] Another teacher's link box stays (%s)",
  async (key) => {
    // given Bob's link is shown
    linkWorld({ owner: 'bob', answer: () => json({}) })
    if (key === 'reactivate') {
      world([], {
        'GET admin/teachers': () =>
          jsonPage([
            teacher({ active: false }),
            teacher({ id: '11', name: 'Bob Brown', email: 'bob@x.test' }),
          ]),
        'POST admin/users/11/reset-link': () => json({ link: BOB_LINK }, 201),
        [REACTIVATE]: () => json({}),
      })
    }

    // when
    await pressAfterEarlierLink(key, 'bob')

    // then
    await reloaded()
    expect(screen.getByRole('alert').textContent).toContain(
      'Anna Smith: a link was created',
    )
    expect(screen.getByDisplayValue(BOB_LINK)).toBeTruthy()
  },
)

test('[web-admin-teachers/R5-S8] The alert in Russian', async () => {
  // given
  await act(() => i18n.changeLanguage('ru'))
  try {
    linkWorld({ answer: () => json({}) })
    open()
    const name = ru.adminTeachers.actions.resetLink
    const press = async () =>
      fireEvent.click((await rowOf('Anna Smith')).getByRole('button', { name }))
    await press()
    await screen.findByDisplayValue(ANNA_LINK)
    await waitFor(() => expect(listCalls()).toBe(2))
    await act(async () => {})

    // when
    await press()

    // then
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Anna Smith: ссылка создана, но показать её не удалось. Прежние ссылки больше не работают. Чтобы создать новую, нажмите «Ссылка для сброса пароля».',
    )
  } finally {
    await act(() => i18n.changeLanguage('en'))
  }
})

const ordinary: [string, () => Response | Promise<Response>, string][] = [
  [
    'a network failure',
    () => Promise.reject(new TypeError('Failed to fetch')),
    en.errors.generic,
  ],
  [
    'a server error',
    () => problem(500, 'INTERNAL_ERROR'),
    en.errors.INTERNAL_ERROR,
  ],
]

test.each(
  ordinary.flatMap(([name, answer, text]) =>
    (['resetLink', 'reactivate'] as const).map(
      (key) => [key, name, answer, text] as const,
    ),
  ),
)(
  '[web-admin-teachers/R5-S8] The ordinary error and the earlier link stay (%s, %s)',
  async (key, _name, answer, text) => {
    // given her earlier link
    linkWorld({ deactivated: key === 'reactivate', answer })

    // when
    await pressAfterEarlierLink(key)

    // then
    await reloaded()
    expect(screen.getByRole('alert').textContent).toBe(text)
    expect(screen.getByDisplayValue(ANNA_LINK)).toBeTruthy()
  },
)

test.each(['resetLink', 'reactivate'] as const)(
  '[web-admin-teachers/R5-S8] A token in an unreadable body is shown and kept nowhere (%s)',
  async (key) => {
    // given a body that is a bare token, which the parser's own message quotes
    const token = 'tk-s3cr3t-9f'
    expect(() => JSON.parse(token)).toThrow(token)
    const output: unknown[][] = []
    for (const method of Object.keys(console) as (keyof Console)[]) {
      if (typeof console[method] === 'function') {
        vi.spyOn(console, method as 'log').mockImplementation((...args) => {
          output.push(args)
        })
      }
    }
    linkWorld({
      deactivated: key === 'reactivate',
      answer: () => new Response(token, { status: 200 }),
    })

    // when
    await pressAfterEarlierLink(key)
    await reloaded()

    // then
    expect(screen.getByRole('alert').textContent).toContain(
      'a link was created',
    )
    expect(document.documentElement.outerHTML).not.toContain(token)
    for (const control of document.querySelectorAll<HTMLInputElement>(
      'input, textarea, select',
    )) {
      expect(control.value).not.toContain(token)
    }
    const printed = output
      .flat()
      .map((value) =>
        value instanceof Error
          ? `${value.message} ${value.stack} ${String(value.cause)}`
          : `${String(value)} ${JSON.stringify(value)}`,
      )
    expect(printed.join(' ')).not.toContain(token)
    for (const storage of [localStorage, sessionStorage]) {
      expect(JSON.stringify({ ...storage })).not.toContain(token)
    }
  },
)

// ---- The mailed-link notice (R2-S26, R4-S11, R5-S9, R8) ----

const NOTICE_ANNA = en.mailedLink.text.replace('{{email}}', 'anna@example.com')
const ANNOUNCE_ANNA = en.mailedLink.announce.replace(
  '{{email}}',
  'anna@example.com',
)

type MailAnswer = () => Response | Promise<Response>

// Anna (and Bob) where each answer is swapped by the test: `reset` is Anna's link request,
// `bob` Bob's, `reactivate` hers after a deactivation; `list` replaces the list answer.
function mailWorld(over: { anna?: Record<string, unknown> } = {}) {
  const state = {
    anna: teacher(over.anna),
    annaListed: true,
    reset: (() => json({ mailedTo: 'anna@example.com' }, 202)) as MailAnswer,
    bob: (() => json({ mailedTo: 'bob@example.com' }, 202)) as MailAnswer,
    reactivate: (() => json({ mailedTo: 'anna@example.com' })) as MailAnswer,
    deactivate: undefined as MailAnswer | undefined,
    list: undefined as MailAnswer | undefined,
  }
  const bob = teacher({ id: '11', name: 'Bob Brown', email: 'bob@example.com' })
  world([], {
    'GET admin/teachers': () =>
      state.list?.() ??
      jsonPage([...(state.annaListed ? [state.anna] : []), bob]),
    [RESET]: () => state.reset(),
    'POST admin/users/11/reset-link': () => state.bob(),
    [REACTIVATE]: () => {
      const answer = state.reactivate()
      state.anna = { ...state.anna, active: true, hasPassword: false }
      return answer
    },
    [DEACTIVATE]: (() =>
      state.deactivate?.() ??
      ((state.anna = { ...state.anna, active: false }),
      new Response(null, { status: 204 }))) as MailAnswer,
  })
  return state
}

function noticeBox(email = 'anna@example.com') {
  const box = screen
    .getByText(en.mailedLink.text.replace('{{email}}', email))
    .closest('section')
  expect(box).toBeInstanceOf(HTMLElement)
  return box as HTMLElement
}

function sendAgainButton() {
  return screen.getByRole<HTMLButtonElement>('button', {
    name: en.mailedLink.sendAgain,
  })
}

function closeNotice() {
  fireEvent.click(
    within(noticeBox()).getByRole('button', { name: en.mailedLink.close }),
  )
}

// The page-level region of the notice's announcement (the page's own status region is first).
function announcementRegion() {
  const regions = within(screen.getByRole('main'))
    .getAllByRole('status')
    .filter((status) => !status.closest('section'))
  expect(regions).toHaveLength(2)
  return regions[1]
}

async function settledAfter(loads: number) {
  await waitFor(() => expect(listCalls()).toBe(loads))
  await act(async () => {})
}

// Presses a link button of Anna and waits for the list to reload.
async function pressLink(
  key: ActionKey = 'resetLink',
  loads = 2,
  shows: () => Promise<unknown> = () => screen.findByText(NOTICE_ANNA),
) {
  const button = rowButton(await rowOf('Anna Smith'), key)
  button.focus()
  fireEvent.click(button)
  await shows()
  await settledAfter(loads)
  return button
}

async function openWithNotice() {
  open()
  return pressLink()
}

// The texts the region goes through while `action` runs.
async function regionTexts(action: () => unknown) {
  const region = announcementRegion()
  const seen: string[] = []
  const observer = new MutationObserver(() => seen.push(region.textContent))
  observer.observe(region, {
    childList: true,
    characterData: true,
    subtree: true,
  })
  await action()
  await act(async () => {})
  observer.disconnect()
  return seen
}

test('[web-admin-teachers/R2-S26] A create answered with mailedTo shows the notice', async () => {
  // given the mail mode answer, and the lookup returns the new teacher
  createAnswers(() => json({ id: ZOE_ID, mailedTo: 'zoe@example.com' }, 201))
  openAt(['/admin'])
  await screen.findByText('Person 01')

  // when
  await createZoe()

  // then she is first with the badge and the notice is in the row after hers
  const text = en.mailedLink.text.replace('{{email}}', 'zoe@example.com')
  await screen.findByText(text)
  await zoeFirst()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(
    within(teacherRows()[0]).getByText(en.adminTeachers.justAdded),
  ).toBeTruthy()
  expect(followAfter(teacherRows()[0]).getByText(text)).toBeTruthy()

  // and no link box, no alert, and focus on Add teacher
  expect(screen.queryAllByDisplayValue(/^https:/)).toHaveLength(0)
  expect(screen.queryByRole('alert')).toBeNull()
  await waitForFocus(await addButton())
})

test('[web-admin-teachers/R4-S11] Reactivating a teacher who never set a password, in mail mode', async () => {
  // given a deactivated teacher and the mail answer without a link or an id
  mailWorld({ anna: { active: false, hasPassword: false } })
  open()

  // when
  fireEvent.click(rowButton(await rowOf('Anna Smith'), 'reactivate'))

  // then the notice is in the row after hers, her status says so and the list loaded again
  await screen.findByText(NOTICE_ANNA)
  await settledAfter(2)
  const anna = teacherRowFor('Anna Smith')
  expect(followAfter(anna).getByText(NOTICE_ANNA)).toBeTruthy()
  expect(within(anna).getByText(en.adminTeachers.status.WAITING)).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryAllByDisplayValue(/^https:/)).toHaveLength(0)

  // and Close removes it and focus goes to Add teacher
  closeNotice()
  expect(screen.queryByText(NOTICE_ANNA)).toBeNull()
  await waitForFocus(await addButton())
})

test.each([
  ['resetLink', true],
  ['inviteLink', false],
] as const)(
  '[web-admin-teachers/R5-S9] A link button answered with mailedTo shows the notice (%s)',
  async (key, hasPassword) => {
    // given an earlier link of hers, then the mail answer
    const state = mailWorld({ anna: { hasPassword } })
    state.reset = () => json({ link: ANNA_LINK }, 201)
    open()
    await pressLink(key, 2, () => screen.findByDisplayValue(ANNA_LINK))
    state.reset = () => json({ mailedTo: 'anna@example.com' }, 202)

    // when
    const pressed = await pressLink(key, 3)

    // then the notice took the place of the link box, with no alert
    expect(screen.queryByDisplayValue(ANNA_LINK)).toBeNull()
    expect(
      followAfter(teacherRowFor('Anna Smith')).getByText(NOTICE_ANNA),
    ).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()

    // and Close returns focus to the pressed link button
    closeNotice()
    expect(document.activeElement).toBe(pressed)
  },
)

test('[web-admin-teachers/R8-S2] The notice takes the place of the link box', async () => {
  // given Anna's notice after her row
  const state = mailWorld()
  await openWithNotice()
  const box = noticeBox()
  expect(
    followAfter(teacherRowFor('Anna Smith')).getByText(NOTICE_ANNA),
  ).toBeTruthy()

  // when her row leaves the view, the notice is above the list, and comes back with the row
  state.annaListed = false
  state.bob = () => problem(500, 'INTERNAL_ERROR')
  fireEvent.click(rowButton(await rowOf('Bob Brown'), 'resetLink'))
  await settledAfter(3)
  expect(noticeBox().closest('table')).toBeNull()
  expect(
    noticeBox().compareDocumentPosition(screen.getByRole('table')) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  state.annaListed = true
  fireEvent.click(rowButton(await rowOf('Bob Brown'), 'resetLink'))
  await settledAfter(4)
  expect(
    followAfter(teacherRowFor('Anna Smith')).getByText(NOTICE_ANNA),
  ).toBeTruthy()
  expect(noticeBox()).toBe(box)

  // and Bob's notice closes hers: one box, no follow row after Anna
  state.bob = () => json({ mailedTo: 'bob@example.com' }, 202)
  fireEvent.click(rowButton(await rowOf('Bob Brown'), 'resetLink'))
  await screen.findByText(
    en.mailedLink.text.replace('{{email}}', 'bob@example.com'),
  )
  await settledAfter(5)
  expect(screen.queryByText(NOTICE_ANNA)).toBeNull()
  expect(
    screen.getAllByRole('button', { name: en.mailedLink.close }),
  ).toHaveLength(1)
  expect(teacherRowFor('Anna Smith').nextElementSibling).toBe(
    teacherRowFor('Bob Brown'),
  )
})

test('[web-admin-teachers/R8-S2] Deactivating the teacher removes her notice for good', async () => {
  // given Anna's notice
  mailWorld()
  await openWithNotice()

  // when she is deactivated
  await confirmDeactivation(await rowOf('Anna Smith'))

  // then the notice is gone, with no follow row, also after the reload
  await waitFor(() => expect(screen.queryByText(NOTICE_ANNA)).toBeNull())
  await settledAfter(3)
  expect(screen.queryByText(NOTICE_ANNA)).toBeNull()
  expect(teacherRowFor('Anna Smith').nextElementSibling).toBe(
    teacherRowFor('Bob Brown'),
  )
})

test.each([
  ['a link button', 'link'],
  ['Reactivate', 'reactivate'],
  ['a create', 'create'],
] as const)(
  '[web-admin-teachers/R8-S3] Closing the notice (%s)',
  async (_name, kind) => {
    // given the notice of this kind
    let pressed: HTMLElement | undefined
    if (kind === 'create') {
      createAnswers(() =>
        json({ id: ZOE_ID, mailedTo: 'anna@example.com' }, 201),
      )
      openAt(['/admin'])
      await screen.findByText('Person 01')
      await createZoe()
      await screen.findByText(NOTICE_ANNA)
    } else if (kind === 'reactivate') {
      mailWorld({ anna: { active: false, hasPassword: false } })
      open()
      fireEvent.click(rowButton(await rowOf('Anna Smith'), 'reactivate'))
      await screen.findByText(NOTICE_ANNA)
    } else {
      mailWorld()
      open()
      pressed = await pressLink()
    }
    expect(announcementRegion().textContent).toBe(ANNOUNCE_ANNA)

    // when
    closeNotice()

    // then it is gone and its text is nowhere else, nor in the storages
    expect(screen.queryByText(NOTICE_ANNA)).toBeNull()
    expect(screen.queryByText(ANNOUNCE_ANNA)).toBeNull()
    expect(announcementRegion().textContent).toBe('')
    for (const storage of [localStorage, sessionStorage]) {
      expect(JSON.stringify({ ...storage })).not.toContain('anna@example.com')
    }

    // and focus goes where R3 sends it
    if (pressed) {
      expect(document.activeElement).toBe(pressed)
    } else {
      await waitForFocus(await addButton())
    }
  },
)

test.each([
  ['absent', undefined],
  ['empty', ''],
  ['an object', {}],
] as const)(
  '[web-admin-teachers/R8-S8] A create answer with no usable id offers Close only (%s)',
  async (_name, id) => {
    // given
    createAnswers(() => json({ id, mailedTo: 'zoe@example.com' }, 201))
    openAt(['/admin'])
    await screen.findByText('Person 01')

    // when
    await createZoe()

    // then the notice is above the list with Close only, and nothing was looked up
    const text = en.mailedLink.text.replace('{{email}}', 'zoe@example.com')
    await screen.findByText(text)
    const box = noticeBox('zoe@example.com')
    expect(box.closest('table')).toBeNull()
    expect(
      box.compareDocumentPosition(screen.getByRole('table')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      within(box)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual([en.mailedLink.close])
    await pause(50)
    expect(lookupRequests()).toHaveLength(0)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()

    // and Close removes it and focus goes to Add teacher
    fireEvent.click(within(box).getByRole('button'))
    expect(screen.queryByText(text)).toBeNull()
    await waitForFocus(await addButton())
  },
)

// Anna's Send again is pressed and held; `release` answers it.
async function holdResend(answer: () => Response | Promise<Response>) {
  const state = mailWorld()
  open()
  const pressed = await pressLink()
  const gate = held()
  state.reset = () => gate.promise.then(answer)
  fireEvent.click(sendAgainButton())
  await screen.findByRole('button', { name: en.mailedLink.sending })
  return { state, gate, pressed }
}

const LATE = [
  ['202', () => json({ mailedTo: 'anna@example.com' }, 202)],
  ['429', () => problem(429, 'RATE_LIMITED')],
  ['a failure', () => problem(500, 'INTERNAL_ERROR')],
  ['201 with a link', () => json({ link: ANNA_LINK }, 201)],
] as const

test.each(
  (['Close', 'Bob link', 'Bob notice'] as const).flatMap((how) =>
    LATE.map(([name, answer]) => [how, name, answer] as const),
  ),
)(
  '[web-admin-teachers/R8-S9] A resend answered after the notice is gone is ignored (%s, %s)',
  async (how, _name, answer) => {
    // given the resend is held
    const { state, gate } = await holdResend(answer)
    let box: HTMLElement | null = null

    // when the notice goes (Close, or Bob's link or notice replaces it) and then the answer comes
    if (how === 'Close') {
      closeNotice()
    } else {
      state.bob =
        how === 'Bob link'
          ? () => json({ link: BOB_LINK }, 201)
          : () => json({ mailedTo: 'bob@example.com' }, 202)
      fireEvent.click(rowButton(await rowOf('Bob Brown'), 'resetLink'))
      await (how === 'Bob link'
        ? screen.findByDisplayValue(BOB_LINK)
        : screen.findByText(
            en.mailedLink.text.replace('{{email}}', 'bob@example.com'),
          ))
      await pause(50)
      box = how === 'Bob notice' ? noticeBox('bob@example.com') : null
    }
    const focused = document.activeElement
    const before = listCalls()
    await act(async () => gate.release())
    await settledAfter(before + 1)

    // then Anna's notice does not return, no message or alert shows, what is shown stays
    expect(screen.queryByText(NOTICE_ANNA)).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText(en.mailedLink.sentAgain)).toBeNull()
    if (how === 'Bob link') {
      expect(screen.getByDisplayValue(BOB_LINK)).toBeTruthy()
      expect(screen.queryByDisplayValue(ANNA_LINK)).toBeNull()
    }
    if (box) expect(noticeBox('bob@example.com')).toBe(box)
    expect(document.activeElement).toBe(focused)
  },
)

test('[web-admin-teachers/R8-S10] The notice is announced once', async () => {
  // given the page has loaded: the region exists, outside the notice, and is empty
  const state = mailWorld()
  open()
  await rowOf('Anna Smith')
  expect(announcementRegion().textContent).toBe('')

  // when a mail answer shows the notice
  const seen = await regionTexts(() => pressLink())

  // then the region gains the text once, and the visible sentence is not a live region
  expect(seen).toEqual([ANNOUNCE_ANNA])
  expect(announcementRegion().textContent).toBe(ANNOUNCE_ANNA)
  const sentence = screen.getByText(NOTICE_ANNA)
  expect(sentence.closest('[role="status"], [aria-live]')).toBeNull()
  expect(announcementRegion().closest('section')).toBeNull()

  // and a failed list load neither clears nor repeats it
  state.list = () => problem(500, 'INTERNAL_ERROR')
  state.bob = () => problem(500, 'INTERNAL_ERROR')
  const failed = await regionTexts(async () => {
    fireEvent.click(rowButton(await rowOf('Bob Brown'), 'resetLink'))
    await screen.findAllByRole('alert')
    await settledAfter(3)
  })
  expect(failed).toEqual([])
  expect(announcementRegion().textContent).toBe(ANNOUNCE_ANNA)

  // and a second notice with the same text is announced again, Close clears the region
  state.list = undefined
  const again = await regionTexts(async () => {
    fireEvent.click(rowButton(await rowOf('Anna Smith'), 'resetLink'))
    await settledAfter(4)
  })
  expect(again).toEqual(['', ANNOUNCE_ANNA])
  closeNotice()
  expect(announcementRegion().textContent).toBe('')
})

test.each([
  ['an empty string', ''],
  ['a number', 1],
  ['null', null],
  ['an object', {}],
] as const)(
  '[web-admin-teachers/R8-S12] A mailedTo that is not usable counts as absent (%s)',
  async (_name, mailedTo) => {
    // given an earlier link of Anna's, a link button answered with a bad mailedTo and no link
    const state = mailWorld()
    state.reset = () => json({ link: ANNA_LINK }, 201)
    open()
    await pressLink('resetLink', 2, () => screen.findByDisplayValue(ANNA_LINK))
    state.reset = () => json({ mailedTo }, 202)

    // when
    fireEvent.click(rowButton(await rowOf('Anna Smith'), 'resetLink'))

    // then the unshowable-link alert shows and no notice appears
    await expectNotShown(
      notShown('Anna Smith', en.adminTeachers.actions.resetLink),
    )
    expect(screen.queryByText(NOTICE_ANNA)).toBeNull()
  },
)

test('[web-admin-teachers/R8-S12] A link wins over mailedTo, and a create with neither is still reported', async () => {
  // given a link button answered with both
  const state = mailWorld()
  state.reset = () =>
    json({ link: ANNA_LINK, mailedTo: 'anna@example.com' }, 201)
  open()

  // when
  await pressLink('resetLink', 2, () => screen.findByDisplayValue(ANNA_LINK))

  // then the link is shown and no notice
  expect(screen.queryByText(NOTICE_ANNA)).toBeNull()
  expect(announcementRegion().textContent).toBe('')
  cleanup()

  // and a create answered with both shows the link, with neither the no-link alert
  createAnswers(() =>
    json(
      { id: ZOE_ID, setPasswordLink: ZOE_LINK, mailedTo: 'zoe@example.com' },
      201,
    ),
  )
  openAt(['/admin'])
  await screen.findByText('Person 01')
  await createZoe()
  await screen.findByDisplayValue(ZOE_LINK)
  expect(
    screen.queryByText(
      en.mailedLink.text.replace('{{email}}', 'zoe@example.com'),
    ),
  ).toBeNull()
  cleanup()
  createAnswers(() => json({ id: ZOE_ID, mailedTo: '' }, 201))
  openAt(['/admin'])
  await screen.findByText('Person 01')
  await createZoe()
  expect((await screen.findByRole('alert')).textContent).toBe(
    noLinkText('zoe@example.com'),
  )
  expect(screen.queryByText(/is on its way/)).toBeNull()
})

test('[web-admin-teachers/R8-S13] The notice keeps its state when it moves', async () => {
  // given Anna's notice with Send again held
  const state = mailWorld()
  open()
  await pressLink()
  const box = noticeBox()
  const gate = held()
  state.reset = () =>
    gate.promise.then(() => json({ mailedTo: 'anna@example.com' }, 202))
  fireEvent.click(sendAgainButton())
  const busy = await screen.findByRole('button', {
    name: en.mailedLink.sending,
  })

  // when her row leaves the view (a reload without her), then comes back
  state.annaListed = false
  state.bob = () => problem(500, 'INTERNAL_ERROR')
  fireEvent.click(rowButton(await rowOf('Bob Brown'), 'resetLink'))
  await settledAfter(3)
  expect(noticeBox().closest('table')).toBeNull()

  // then it is the same element, still busy, and the answer of the held request lands in it
  expect(noticeBox()).toBe(box)
  expect(screen.getByRole('button', { name: en.mailedLink.sending })).toBe(busy)
  await act(async () => gate.release())
  await screen.findByText(en.mailedLink.sentAgain)
  const send = sendAgainButton()
  await waitForFocus(send)

  // and when it moves back into her row the "sent again" line and the focus stay
  state.annaListed = true
  fireEvent.click(rowButton(await rowOf('Bob Brown'), 'resetLink'))
  await settledAfter(5)
  expect(noticeBox()).toBe(box)
  expect(
    followAfter(teacherRowFor('Anna Smith')).getByText(en.mailedLink.sentAgain),
  ).toBeTruthy()
  expect(sendAgainButton()).toBe(send)
  await waitForFocus(send)
})

test.each([
  ['a link', () => json({ link: ANNA_LINK }, 201)],
  ['neither', () => json({}, 202)],
  ['a body that is not JSON', () => new Response('<html>', { status: 200 })],
] as const)(
  '[web-admin-teachers/R8-S14] A resend answer of another shape (%s)',
  async (name, answer) => {
    // given the notice
    const state = mailWorld()
    open()
    await pressLink()
    state.reset = answer

    // when Send again is pressed (a press focuses it)
    sendAgainButton().focus()
    fireEvent.click(sendAgainButton())

    // then with a link the link box replaces the notice, with no "sent again" line
    if (name === 'a link') {
      const field = await screen.findByDisplayValue(ANNA_LINK)
      expect(screen.queryByText(NOTICE_ANNA)).toBeNull()
      expect(screen.queryByText(en.mailedLink.sentAgain)).toBeNull()
      // and focus, which was on Send again, is on the link field and not lost to the body
      await waitForFocus(field)
      return
    }

    // and with neither the alert of R5-S8 shows inside the notice with Try again
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(
      notShown('Anna Smith', en.adminTeachers.actions.resetLink),
    )
    expect(noticeBox().contains(alert)).toBe(true)
    expect(
      within(noticeBox()).getByRole('button', { name: en.ui.tryAgain }),
    ).toBeTruthy()
    expect(sendAgainButton()).toBeTruthy()
    expect(
      within(noticeBox()).getByRole('button', { name: en.mailedLink.close }),
    ).toBeTruthy()
    expect(screen.queryByText(en.mailedLink.sentAgain)).toBeNull()
  },
)

test('[web-admin-teachers/R8-S14] A usable mailedTo in the answer is the success of a resend', async () => {
  // given the notice
  mailWorld()
  open()
  await pressLink()

  // when
  fireEvent.click(sendAgainButton())

  // then
  await screen.findByText(en.mailedLink.sentAgain)
  expect(screen.queryByRole('alert')).toBeNull()
})

test.each([
  ['the lookup failing', 'lookup'],
  ['the reload failing', 'reload'],
  ['a 250-character email', 'long'],
] as const)(
  '[web-admin-teachers/R8-S15] The notice follows the placement rules of the link box (%s)',
  async (_name, kind) => {
    // given a create answered 201 {id, mailedTo}
    const email =
      kind === 'long' ? `${'a'.repeat(238)}@example.com` : 'zoe@example.com'
    let created = false
    pinBackend(() => people(3), {
      lookup: () => problem(500, 'INTERNAL_ERROR'),
      list:
        kind === 'reload'
          ? () =>
              created ? problem(500, 'INTERNAL_ERROR') : jsonPage(people(3))
          : undefined,
    })
    const original = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/admin/teachers') && init?.method === 'POST') {
        created = true
        return Promise.resolve(json({ id: ZOE_ID, mailedTo: email }, 201))
      }
      return original(url, init)
    })
    openAt(['/admin'])
    await screen.findByText('Person 01')

    // when
    await createZoe(email)

    // then it is above the list, with no pin and no lookup error
    const text = en.mailedLink.text.replace('{{email}}', email)
    await screen.findByText(text)
    await pause(50)
    expect(noticeBox(email).closest('table')).toBeNull()
    expect(screen.queryByText(en.adminTeachers.justAdded)).toBeNull()
    expect(
      screen.queryByRole('button', { name: en.mailedLink.sendAgain }),
    ).toBeTruthy()
    if (kind === 'reload') {
      expect(screen.getAllByRole('alert')).toHaveLength(1)
    } else {
      expect(screen.queryByRole('alert')).toBeNull()
    }
    await waitForFocus(await addButton())
  },
)

test('[web-admin-teachers/R8-S16] A resend to a deactivated teacher offers no retry', async () => {
  // given the notice
  const state = mailWorld()
  open()
  await pressLink()
  state.reset = () => {
    state.anna = { ...state.anna, active: false }
    return problem(409, 'TARGET_ACCOUNT_DEACTIVATED')
  }

  // when
  fireEvent.click(sendAgainButton())

  // then the translated error is inside the notice, with no Try again and no Send again
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.errors.TARGET_ACCOUNT_DEACTIVATED)
  const box = noticeBox()
  expect(box.contains(alert)).toBe(true)
  expect(within(box).queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
  expect(
    within(box)
      .getAllByRole('button')
      .map((button) => button.textContent),
  ).toEqual([en.mailedLink.close])

  // and the list loads again, shows her as deactivated, and focus is on Close
  await settledAfter(3)
  expect(
    within(teacherRowFor('Anna Smith')).getByText(
      en.adminTeachers.status.DEACTIVATED,
    ),
  ).toBeTruthy()
  await waitForFocus(
    within(noticeBox()).getByRole('button', { name: en.mailedLink.close }),
  )
})

test('[web-admin-teachers/R8-S16] A new notice for the same teacher starts clean after Reactivate', async () => {
  // given the notice with the 409 error, and the list showing her as deactivated
  const state = mailWorld()
  open()
  await pressLink()
  state.reset = () => {
    state.anna = { ...state.anna, active: false }
    return problem(409, 'TARGET_ACCOUNT_DEACTIVATED')
  }
  fireEvent.click(sendAgainButton())
  await screen.findByText(en.errors.TARGET_ACCOUNT_DEACTIVATED)
  await settledAfter(3)

  // when Reactivate is answered with a new mailedTo
  fireEvent.click(rowButton(await rowOf('Anna Smith'), 'reactivate'))
  await settledAfter(4)
  await act(async () => {})

  // then the notice is fresh: no error, and Send again is back
  expect(screen.queryByRole('alert')).toBeNull()
  expect(
    within(noticeBox()).getByRole('button', { name: en.mailedLink.sendAgain }),
  ).toBeTruthy()
  expect(screen.queryByText(en.errors.TARGET_ACCOUNT_DEACTIVATED)).toBeNull()
})

test('[web-admin-teachers/R8-S16] A Reactivate with nothing to show removes the old notice', async () => {
  // given the notice with the 409 error
  const state = mailWorld()
  open()
  await pressLink()
  state.reset = () => {
    state.anna = { ...state.anna, active: false }
    return problem(409, 'TARGET_ACCOUNT_DEACTIVATED')
  }
  fireEvent.click(sendAgainButton())
  await screen.findByText(en.errors.TARGET_ACCOUNT_DEACTIVATED)
  await settledAfter(3)

  // when Reactivate is answered 204
  state.reactivate = () => new Response(null, { status: 204 })
  fireEvent.click(rowButton(await rowOf('Anna Smith'), 'reactivate'))
  await settledAfter(4)

  // then the notice and its error are gone
  expect(screen.queryByText(NOTICE_ANNA)).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-admin-teachers/R5-S9] A row link button that answers mailedTo starts a notice with no old alert', async () => {
  // given the notice with a 429 alert
  const state = mailWorld()
  open()
  await pressLink()
  state.reset = () => problem(429, 'RATE_LIMITED')
  fireEvent.click(sendAgainButton())
  await screen.findByText(en.errors.RATE_LIMITED)

  // when her link button is pressed and answers mailedTo
  state.reset = () => json({ mailedTo: 'anna@example.com' }, 202)
  fireEvent.click(rowButton(await rowOf('Anna Smith'), 'resetLink'))
  await settledAfter(4)
  await act(async () => {})

  // then the notice is new, with no alert
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByText(en.errors.RATE_LIMITED)).toBeNull()
  expect(noticeBox()).toBeTruthy()
})

test('[web-admin-teachers/R8-S4] Send again waits while her row runs another request', async () => {
  // given the notice, and her link button pressed with its request held
  const state = mailWorld()
  open()
  await pressLink()
  const gate = held()
  state.reset = () =>
    gate.promise.then(() => json({ mailedTo: 'anna@example.com' }, 202))
  fireEvent.click(rowButton(await rowOf('Anna Smith'), 'resetLink'))

  // then Send again is disabled with its own label, and a press sends nothing
  await waitFor(() => expect(sendAgainButton().disabled).toBe(true))
  expect(sendAgainButton().textContent).toBe(en.mailedLink.sendAgain)
  const requests = fetchMock.mock.calls.length
  fireEvent.click(sendAgainButton())
  expect(fetchMock.mock.calls.length).toBe(requests)
  expect(screen.queryByRole('alert')).toBeNull()

  // and it is enabled again when the request ends
  await act(async () => gate.release())
  await settledAfter(3)
  await waitFor(() => expect(sendAgainButton().disabled).toBe(false))
})

test('[web-admin-teachers/R8-S7] A resend that fails on the network has Try again', async () => {
  // given the notice
  const state = mailWorld()
  open()
  await pressLink()
  state.reset = () => Promise.reject(new TypeError('Failed to fetch'))

  // when Send again is pressed
  fireEvent.click(sendAgainButton())

  // then the generic alert with Try again is inside the notice, and the notice stays
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.errors.generic)
  const box = noticeBox()
  expect(box.contains(alert)).toBe(true)
  const retry = within(box).getByRole('button', { name: en.ui.tryAgain })

  // and Try again succeeds: the alert goes and focus is on Send again
  state.reset = () => json({ mailedTo: 'anna@example.com' }, 202)
  retry.focus()
  fireEvent.click(retry)
  await screen.findByText(en.mailedLink.sentAgain)
  expect(screen.queryByRole('alert')).toBeNull()
  await waitForFocus(sendAgainButton())
})

test('[web-admin-teachers/R8-S14] A link answer leaves the focus the admin moved during the request, also after the box moves', async () => {
  // given the notice with Send again held
  const state = mailWorld()
  open()
  await pressLink()
  const gate = held()
  state.reset = () => gate.promise.then(() => json({ link: ANNA_LINK }, 201))
  sendAgainButton().focus()
  fireEvent.click(sendAgainButton())
  await screen.findByRole('button', { name: en.mailedLink.sending })

  // when the admin moves to Search and the link answer arrives
  searchBox().focus()
  await act(async () => gate.release())
  const field = await screen.findByDisplayValue(ANNA_LINK)

  // then focus stays on Search
  expect(document.activeElement).toBe(searchBox())

  // and when her row leaves the view while she types, the box moves and takes no focus
  state.annaListed = false
  type('Bob')
  enter()
  await pause(100)
  expect(screen.getByDisplayValue(ANNA_LINK).closest('table')).toBeNull()
  expect(screen.getByDisplayValue(ANNA_LINK)).not.toBe(field)
  expect(document.activeElement).toBe(searchBox())
})

test('[web-admin-teachers/R8-S14] A link answer takes focus once, on the first mount of its box', async () => {
  // given a resend answered with a link while focus is on Send again
  const state = mailWorld()
  open()
  await pressLink()
  state.reset = () => json({ link: ANNA_LINK }, 201)
  sendAgainButton().focus()
  fireEvent.click(sendAgainButton())
  await waitForFocus(await screen.findByDisplayValue(ANNA_LINK))

  // when the admin moves to Search and her row then leaves the view
  searchBox().focus()
  state.annaListed = false
  type('Bob')
  enter()
  await pause(100)

  // then the box moved above the list and focus stays on Search
  expect(screen.getByDisplayValue(ANNA_LINK).closest('table')).toBeNull()
  expect(document.activeElement).toBe(searchBox())
})

test('[web-admin-teachers/R8-S14] A resend alert of a row-pressed invite link names the invite link once her row is out of view', async () => {
  // given a teacher with no password whose New invite link press shows the notice
  const state = mailWorld({ anna: { hasPassword: false } })
  open()
  await pressLink('inviteLink')
  state.reset = () => json({}, 202)

  // and her row leaves the view, so the notice moves above the list
  state.annaListed = false
  state.bob = () => problem(500, 'INTERNAL_ERROR')
  fireEvent.click(rowButton(await rowOf('Bob Brown'), 'resetLink'))
  await settledAfter(3)
  expect(noticeBox().closest('table')).toBeNull()

  // when Send again is answered with neither a link nor a mailedTo
  fireEvent.click(sendAgainButton())

  // then the alert tells her to use the invite link
  const alert = await within(noticeBox()).findByRole('alert')
  expect(alert.textContent).toBe(
    notShown('Anna Smith', en.adminTeachers.actions.inviteLink),
  )
})

test('[web-admin-teachers/R8-S14] A resend alert of a created teacher names the invite link', async () => {
  // given a created teacher who is not in the view, the notice above the list
  pinBackend(() => people(3), { lookup: () => problem(500, 'INTERNAL_ERROR') })
  const original = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    if (url.endsWith('/admin/teachers') && init?.method === 'POST') {
      return Promise.resolve(
        json({ id: ZOE_ID, mailedTo: 'zoe@example.com' }, 201),
      )
    }
    if (url.endsWith(`/admin/users/${ZOE_ID}/reset-link`)) {
      return Promise.resolve(json({}, 202))
    }
    return original(url, init)
  })
  openAt(['/admin'])
  await screen.findByText('Person 01')
  await createZoe()
  await screen.findByText(
    en.mailedLink.text.replace('{{email}}', 'zoe@example.com'),
  )
  await pause(50)

  // when Send again is answered with neither a link nor a mailedTo
  fireEvent.click(sendAgainButton())

  // then the alert tells her to use the invite link, not the reset link
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(
    notShown('Zoe Young', en.adminTeachers.actions.inviteLink),
  )
})

test.each([
  ['the error with Try again', 'error'],
  ['the sent again line', 'sent'],
] as const)(
  '[web-admin-teachers/R8-S13] The notice keeps %s when the pin ends',
  async (_name, kind) => {
    // given Zoe's notice in her pinned row, with Send again answered
    pinBackend(() => people(45), {
      lookup: () => json({ items: [ZOE()], total: 1 }),
    })
    const original = fetchMock.getMockImplementation()!
    let reset = () =>
      kind === 'error'
        ? problem(500, 'INTERNAL_ERROR')
        : json({ mailedTo: 'zoe@example.com' }, 202)
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/admin/teachers') && init?.method === 'POST') {
        return Promise.resolve(
          json({ id: ZOE_ID, mailedTo: 'zoe@example.com' }, 201),
        )
      }
      if (url.endsWith(`/admin/users/${ZOE_ID}/reset-link`)) {
        return Promise.resolve(reset())
      }
      return original(url, init)
    })
    openAt(['/admin'])
    await screen.findByText('Person 01')
    await createZoe()
    await zoeFirst()
    const text = en.mailedLink.text.replace('{{email}}', 'zoe@example.com')
    await screen.findByText(text)
    fireEvent.click(sendAgainButton())
    await screen.findByText(
      kind === 'error' ? en.errors.INTERNAL_ERROR : en.mailedLink.sentAgain,
    )
    await settledAfter(listCalls())
    const box = noticeBox('zoe@example.com')
    expect(box.closest('table')).not.toBeNull()
    reset = () => json({}, 202)

    // when the search changes and the response does not hold her
    type('person 3')
    await pause()
    await screen.findByText('Person 30')

    // then the same notice is above the list, with the same error or line
    expect(screen.queryByText(en.adminTeachers.justAdded)).toBeNull()
    expect(noticeBox('zoe@example.com')).toBe(box)
    expect(box.closest('table')).toBeNull()
    expect(
      within(box).queryByText(
        kind === 'error' ? en.errors.INTERNAL_ERROR : en.mailedLink.sentAgain,
      ),
    ).toBeTruthy()
    if (kind === 'error') {
      expect(
        within(box).getByRole('button', { name: en.ui.tryAgain }),
      ).toBeTruthy()
    }
  },
)

// ---- Focus after a reactivation (R4-S12 to R4-S16) ----

type Lost = 'body' | 'main' | 'button'
const lostRuns: Lost[] = ['body', 'main', 'button']

// Anna deactivated, her reactivation held; the release makes her active (with `anna`'s
// fields) and answers with `answer`.
function heldReactivation(
  anna: Record<string, unknown>,
  answer: () => Response,
) {
  const gate = heldAnswer()
  const state = world([teacher({ active: false, ...anna })], {
    [REACTIVATE]: () => gate.answer,
  })
  return {
    release: () => {
      state.teachers = [teacher({ active: true, ...anna })]
      return gate.release(answer())
    },
  }
}

// Presses Anna's "Reactivate" with focus on it and waits until it is busy.
async function pressReactivate() {
  open()
  const button = rowButton(await rowOf('Anna Smith'), 'reactivate')
  button.focus()
  fireEvent.click(button)
  await waitFor(() => expect(button.disabled).toBe(true))
  return button
}

// jsdom keeps focus on a disabled button, a browser drops it to the body.
function loseTo(lost: Lost) {
  if (lost === 'body') {
    loseFocus()
  } else if (lost === 'main') {
    screen.getByRole('main').focus()
    expect(document.activeElement).toBe(screen.getByRole('main'))
  }
}

async function reactivationLanded() {
  await waitFor(() => expect(listCalls()).toBe(2))
  await act(async () => {})
}

describe('[web-admin-teachers/R4-S12] Focus after a reactivation answered 204', () => {
  test.each(lostRuns)('lost on %s', async (lost) => {
    // given a held reactivation of a teacher with a password
    const held = heldReactivation({ hasPassword: true }, () => {
      return new Response(null, { status: 204 })
    })
    await pressReactivate()
    loseTo(lost)

    // when the answer is 204 and the row is reloaded
    await held.release()
    await reactivationLanded()

    // then focus is on her "Password reset link"
    const link = rowButton(await rowOf('Anna Smith'), 'resetLink')
    await waitFor(() => expect(document.activeElement).toBe(link))
  })

  test('[web-admin-teachers/R4-S12] Focus the admin moved is kept', async () => {
    // given a held reactivation and focus moved to the search field
    const held = heldReactivation({ hasPassword: true }, () => {
      return new Response(null, { status: 204 })
    })
    await pressReactivate()
    searchBox().focus()

    // when
    await held.release()
    await reactivationLanded()

    // then
    rowButton(await rowOf('Anna Smith'), 'resetLink')
    expect(document.activeElement).toBe(searchBox())
  })
})

describe('[web-admin-teachers/R4-S13] Focus after a reactivation answered with a link', () => {
  test.each(lostRuns)('lost on %s', async (lost) => {
    // given a held reactivation of a teacher without a password
    const held = heldReactivation({ hasPassword: false }, () =>
      json({ id: '10', setPasswordLink: ANNA_LINK }),
    )
    await pressReactivate()
    loseTo(lost)

    // when
    await held.release()
    await reactivationLanded()

    // then focus is on "New invite link" and the box has none
    const invite = rowButton(await rowOf('Anna Smith'), 'inviteLink')
    await waitFor(() => expect(document.activeElement).toBe(invite))
    const box = screen.getByDisplayValue(ANNA_LINK)
    expect(box.contains(document.activeElement)).toBe(false)
    expect(box.closest('tr')?.contains(document.activeElement)).toBe(false)

    // and Close moves focus to Add teacher
    fireEvent.click(screen.getByRole('button', { name: en.issuedLink.close }))
    await waitForFocus(await addButton())
  })

  test('[web-admin-teachers/R4-S13] Focus the admin moved is kept', async () => {
    // given
    const held = heldReactivation({ hasPassword: false }, () =>
      json({ id: '10', setPasswordLink: ANNA_LINK }),
    )
    await pressReactivate()
    searchBox().focus()

    // when
    await held.release()
    await reactivationLanded()

    // then
    await screen.findByDisplayValue(ANNA_LINK)
    expect(document.activeElement).toBe(searchBox())
  })
})

describe('[web-admin-teachers/R4-S14] Focus after a reactivation answered in mail mode', () => {
  const mailed = () => json({ mailedTo: 'anna@example.com' })

  test.each(lostRuns)('lost on %s', async (lost) => {
    // given
    const held = heldReactivation({ hasPassword: false }, mailed)
    await pressReactivate()
    loseTo(lost)

    // when
    await held.release()
    await reactivationLanded()

    // then focus is on "New invite link" and the notice has none
    const invite = rowButton(await rowOf('Anna Smith'), 'inviteLink')
    await waitFor(() => expect(document.activeElement).toBe(invite))
    expect(noticeBox().contains(document.activeElement)).toBe(false)

    // and Close moves focus to Add teacher
    closeNotice()
    await waitForFocus(await addButton())
  })

  test('[web-admin-teachers/R4-S14] Focus the admin moved is kept', async () => {
    // given
    const held = heldReactivation({ hasPassword: false }, mailed)
    await pressReactivate()
    searchBox().focus()

    // when
    await held.release()
    await reactivationLanded()

    // then
    await screen.findByText(NOTICE_ANNA)
    expect(document.activeElement).toBe(searchBox())
  })
})

describe('[web-admin-teachers/R4-S15] Focus after a reactivation whose link cannot be shown', () => {
  const unshowable = () => new Response('<html></html>', { status: 200 })

  test.each(lostRuns)('lost on %s', async (lost) => {
    // given
    const held = heldReactivation({ hasPassword: false }, unshowable)
    await pressReactivate()
    loseTo(lost)

    // when
    await held.release()
    await reactivationLanded()

    // then focus is on "New invite link" and the alert has none
    const invite = rowButton(await rowOf('Anna Smith'), 'inviteLink')
    await waitFor(() => expect(document.activeElement).toBe(invite))
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toBe(
      notShown('Anna Smith', en.adminTeachers.actions.inviteLink),
    )
    expect(alert.contains(document.activeElement)).toBe(false)
  })

  test('[web-admin-teachers/R4-S15] Focus the admin moved is kept', async () => {
    // given
    const held = heldReactivation({ hasPassword: false }, unshowable)
    await pressReactivate()
    searchBox().focus()

    // when
    await held.release()
    await reactivationLanded()

    // then
    await screen.findByRole('alert')
    expect(document.activeElement).toBe(searchBox())
  })
})

// 70 teachers; Person 21 (id 120, first on page 2) is deactivated and her reactivation held.
function heldPersonReactivation(answer: () => Response) {
  const all = people(70)
  all[20] = { ...all[20], active: false }
  const gate = heldAnswer()
  listBackend(searchable(all), {
    'POST admin/teachers/120/reactivate': () => gate.answer,
  })
  return {
    release: () => {
      all[20] = { ...all[20], active: true }
      return gate.release(answer())
    },
  }
}

const answers204 = () => new Response(null, { status: 204 })
const answersLink = () => json({ id: '120', setPasswordLink: ANNA_LINK })

async function pressPersonReactivate(entries: string[]) {
  openAt(entries)
  await screen.findByText('Person 21')
  const button = rowButton(await rowOf('Person 21'), 'reactivate')
  button.focus()
  fireEvent.click(button)
  await waitFor(() => expect(button.disabled).toBe(true))
}

type LeftView = 'search' | 'pager' | 'back'

// Changes the view so that it holds no Person 21, and waits for its list.
async function leaveView(how: LeftView) {
  const loads = listRequests().length
  if (how === 'search') {
    type('Person 01')
    enter()
  } else if (how === 'pager') {
    press(pagerButton(0, 'next'))
  } else {
    await go(-1)
  }
  await waitFor(() => expect(listRequests().length).toBe(loads + 1))
  await screen.findByText(how === 'pager' ? 'Person 41' : 'Person 01')
  await act(async () => {})
  expect(screen.queryByText('Person 21')).toBeNull()
}

// Brings Person 21 back into the view.
async function returnToView(how: LeftView) {
  const loads = listRequests().length
  if (how === 'search') {
    type('Person 21')
    enter()
  } else if (how === 'pager') {
    press(pagerButton(0, 'previous'), false)
  } else {
    await go(1)
  }
  await waitFor(() => expect(listRequests().length).toBe(loads + 1))
  await screen.findByText('Person 21')
  await act(async () => {})
}

const entriesOf = (how: LeftView) =>
  how === 'back' ? ['/admin', '/admin?page=2'] : ['/admin?page=2']

describe('[web-admin-teachers/R4-S16] The reactivated row is no longer in the view', () => {
  test.each(
    (['search', 'pager', 'back'] as const).flatMap((how) =>
      [
        ['204', answers204],
        ['a link', answersLink],
      ].map(([answer, make]) => [how, answer, make] as const),
    ),
  )('left by %s, answered with %s', async (how, _answer, make) => {
    // given a held reactivation and a view without her
    const held = heldPersonReactivation(make as () => Response)
    await pressPersonReactivate(entriesOf(how))
    await leaveView(how)
    loseFocus()
    const loads = listRequests().length

    // when the request is answered and the list loads again
    await held.release()
    await waitFor(() => expect(listRequests().length).toBe(loads + 1))
    await act(async () => {})

    // then focus is on Add teacher, and a link box takes none
    await waitForFocus(await addButton())
    if (make === answersLink) {
      expect(screen.getByDisplayValue(ANNA_LINK).closest('table')).toBeNull()
    }

    // and her row entering the view later takes no focus
    loseFocus()
    await returnToView(how)
    expect(document.activeElement).toBe(document.body)
  })

  test.each(['search', 'pager'] as const)(
    '[web-admin-teachers/R4-S16] The control the admin pressed keeps focus (%s)',
    async (how) => {
      // given a held reactivation, a view without her and focus on the admin's own control
      const held = heldPersonReactivation(answers204)
      await pressPersonReactivate(entriesOf(how))
      await leaveView(how)
      const own = how === 'search' ? searchBox() : pagerButton(0, 'next')
      own.focus()
      const loads = listRequests().length

      // when
      await held.release()
      await waitFor(() => expect(listRequests().length).toBe(loads + 1))
      await act(async () => {})

      // then
      expect(document.activeElement).toBe(own)
    },
  )
})

// ---- Focus after a held deactivation whose row left the view (R4-S17, R4-S18) ----

// Person 21 (page 2) is deactivated and held, with her link shown above the list or not, then
// the admin goes Back to page 1. `release` answers the held request.
async function heldDeactivationLeftBehind(linked: boolean) {
  const gate = heldAnswer()
  const all = people(45)
  listBackend(searchable(all), {
    'POST admin/users/120/reset-link': () => json({ link: ANNA_LINK }, 201),
    'POST admin/teachers/120/deactivate': () => gate.answer,
  })
  openAt(['/admin', '/admin?page=2'])
  if (linked) {
    fireEvent.click(
      (await rowOf('Person 21')).getByRole('button', {
        name: en.adminTeachers.actions.resetLink,
      }),
    )
    await screen.findByDisplayValue(ANNA_LINK)
    await waitFor(() => expect(listRequests()).toHaveLength(2))
  }
  await confirmDeactivation(await rowOf('Person 21'))
  await go(-1)
  await screen.findByText('Person 01')
  loseFocus()
  return {
    release: async (response: Response) => {
      const loads = listRequests().length
      Object.assign(all[20], { active: !response.ok })
      await gate.release(response)
      await waitFor(() => expect(listRequests()).toHaveLength(loads + 1))
      await act(async () => {})
    },
  }
}

describe('[web-admin-teachers/R4-S17] Back from a held deactivation focuses Add teacher', () => {
  test.each([false, true])(
    '[web-admin-teachers/R4-S17] The request succeeds (link shown above the list: %s)',
    async (linked) => {
      // given a held deactivation and Back to a view without her
      const held = await heldDeactivationLeftBehind(linked)

      // when the request succeeds and the dialog closes
      await held.release(new Response(null, { status: 204 }))

      // then focus is on Add teacher, no dialog and no link box are left
      expect(screen.queryByRole('dialog')).toBeNull()
      expectNoLink(ANNA_LINK)
      await waitForFocus(await addButton())
      expect(
        screen.queryByRole('button', {
          name: en.adminTeachers.actions.reactivate,
        }),
      ).toBeNull()

      // and her row entering the view later takes no focus
      loseFocus()
      await go(1)
      const row = await rowOf('Person 21')
      expect(
        row.getByRole('button', { name: en.adminTeachers.actions.reactivate }),
      ).toBeTruthy()
      expect(document.activeElement).toBe(document.body)
    },
  )
})

describe('[web-admin-teachers/R4-S18] Back from a held deactivation that fails', () => {
  test.each([false, true])(
    '[web-admin-teachers/R4-S18] The request fails (link shown above the list: %s)',
    async (linked) => {
      // given a held deactivation and Back to a view without her
      const held = await heldDeactivationLeftBehind(linked)

      // when the request fails and the dialog closes
      await held.release(problem(404, 'NOT_FOUND'))

      // then focus is on Add teacher, not on the body
      expect(screen.queryByRole('dialog')).toBeNull()
      await waitForFocus(await addButton())
      expect(document.activeElement).not.toBe(document.body)
    },
  )

  test('[web-admin-teachers/R4-S18] With her row in the view, focus returns to her Deactivate', async () => {
    // given a held deactivation, her row still in the view
    const gate = heldAnswer()
    world([teacher()], { [DEACTIVATE]: () => gate.answer })
    open()
    await confirmDeactivation(await rowOf('Anna Smith'))

    // when the request fails
    await gate.release(problem(404, 'NOT_FOUND'))
    await within(screen.getByRole('main')).findByRole('alert')
    await act(async () => {})

    // then focus is on her Deactivate
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitForFocus(deactivateButton(await rowOf('Anna Smith')))
  })

  test('[web-admin-teachers/R4-S18] With her row in the view, the intent is dropped: a later view without her takes no focus', async () => {
    // given a held deactivation of Person 21 (page 2), her row in the view, and the request fails
    const gate = heldAnswer()
    listBackend(searchable(people(45)), {
      'POST admin/teachers/120/deactivate': () => gate.answer,
    })
    openAt(['/admin?page=2'])
    await confirmDeactivation(await rowOf('Person 21'))
    const loads = listRequests().length
    await gate.release(problem(404, 'NOT_FOUND'))
    await waitFor(() => expect(listRequests()).toHaveLength(loads + 1))
    await act(async () => {})

    // when focus is lost and a pager click that does not focus loads a page without her
    loseFocus()
    const pages = listRequests().length
    press(pagerButton(0, 'next'), false)
    await waitFor(() => expect(listRequests()).toHaveLength(pages + 1))
    await screen.findByText('Person 41')
    await act(async () => {})
    expect(screen.queryByText('Person 21')).toBeNull()

    // then no intent is left to pull focus to Add teacher
    expect(document.activeElement).toBe(document.body)
  })
})

// ---- Focus when the list of the view left for is slower than the answer (R4-S16 to R4-S18) ----

// A backend with `all` teachers whose list requests for the API page `slow` wait until
// `releaseLists`, once `hold()` was called.
function slowListBackend(
  all: ReturnType<typeof teacher>[],
  slow: string,
  others: Record<string, Handler>,
) {
  const list = searchable(all)
  const waiting: Array<() => void> = []
  let holding = false
  listBackend(
    (params) =>
      holding && params.get('page') === slow
        ? new Promise<Response>((resolve) => {
            waiting.push(() => resolve(list(params)))
          })
        : list(params),
    others,
  )
  return {
    hold: () => {
      holding = true
    },
    waiting: () => waiting.length,
    releaseLists: () =>
      act(async () => {
        waiting.splice(0).forEach((release) => release())
      }),
    releaseFirstList: () => waiting.shift()!(),
  }
}

// One run of a held deactivation answered while the list of the view left for is still on its way.
async function answeredBeforeTheSlowList(
  when: 'before the list' | 'with the list',
  linked: boolean,
  status: number,
) {
  // given a held deactivation, Back to page 1 and the list of page 1 still on its way
  let answer!: (response: Response) => void
  const answered = new Promise<Response>((resolve) => {
    answer = resolve
  })
  const all = people(45)
  const backend = slowListBackend(all, '0', {
    'POST admin/users/120/reset-link': () => json({ link: ANNA_LINK }, 201),
    'POST admin/teachers/120/deactivate': () => answered,
  })
  openAt(['/admin', '/admin?page=2'])
  if (linked) {
    fireEvent.click(
      (await rowOf('Person 21')).getByRole('button', {
        name: en.adminTeachers.actions.resetLink,
      }),
    )
    await screen.findByDisplayValue(ANNA_LINK)
    await waitFor(() => expect(listRequests()).toHaveLength(2))
  }
  await confirmDeactivation(await rowOf('Person 21'))
  backend.hold()
  await go(-1)
  await waitFor(() => expect(backend.waiting()).toBe(1))
  Object.assign(all[20], { active: status !== 204 })

  // when the answer arrives (and, in the second run, the list lands with it)
  await act(async () => {
    answer(
      status === 204
        ? new Response(null, { status })
        : problem(404, 'NOT_FOUND'),
    )
    if (when === 'with the list') {
      backend.releaseFirstList()
    }
  })
  await waitFor(() =>
    expect(backend.waiting()).toBe(when === 'with the list' ? 1 : 2),
  )
  await backend.releaseLists()
  await screen.findByText('Person 01')
  await act(async () => {})

  // then focus is on Add teacher, and the dialog is closed
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitForFocus(await addButton())
  expect(
    screen.queryByRole('button', {
      name: en.adminTeachers.actions.reactivate,
    }),
  ).toBeNull()
}

const SLOW_LIST_RUNS = (['before the list', 'with the list'] as const).flatMap(
  (when) => [false, true].map((linked) => [when, linked] as const),
)

describe('[web-admin-teachers/R4-S17] A held deactivation answered before the list of the view left for', () => {
  test.each(SLOW_LIST_RUNS)(
    '[web-admin-teachers/R4-S17] The answer arrives %s (link shown above the list: %s), the request succeeds',
    (when, linked) => answeredBeforeTheSlowList(when, linked, 204),
  )
})

describe('[web-admin-teachers/R4-S18] A held deactivation that fails, answered before the list of the view left for', () => {
  test.each(SLOW_LIST_RUNS)(
    '[web-admin-teachers/R4-S18] The answer arrives %s (link shown above the list: %s), the request fails',
    (when, linked) => answeredBeforeTheSlowList(when, linked, 404),
  )
})

describe('[web-admin-teachers/R4-S16] The reactivated row returns to the view before the answer', () => {
  test('[web-admin-teachers/R4-S16] The list of her view lands after the answer: her link button takes focus', async () => {
    // given a held reactivation of Person 21 (page 2), page 3 shown, and the list of page 2 on
    // its way again
    const all = people(70)
    all[20] = { ...all[20], active: false }
    const gate = heldAnswer()
    const backend = slowListBackend(all, '1', {
      'POST admin/teachers/120/reactivate': () => gate.answer,
    })
    openAt(['/admin?page=2'])
    await screen.findByText('Person 21')
    const button = rowButton(await rowOf('Person 21'), 'reactivate')
    button.focus()
    fireEvent.click(button)
    await waitFor(() => expect(button.disabled).toBe(true))
    await leaveView('pager')
    backend.hold()
    press(pagerButton(0, 'previous'), false)
    await waitFor(() => expect(backend.waiting()).toBe(1))
    loseFocus()

    // when the answer arrives first, then the lists land
    all[20] = { ...all[20], active: true }
    await gate.release(answers204())
    await waitFor(() => expect(backend.waiting()).toBe(2))
    await backend.releaseLists()
    await screen.findByText('Person 21')
    await act(async () => {})

    // then her link button has focus, not Add teacher
    await waitForFocus(rowButton(await rowOf('Person 21'), 'resetLink'))
  })
})

// ---- "Wrong address?" and the dialog of R12 (R8-S1, R8-S16 to R8-S18, R12-S1 to R12-S13) ----

const WRONG = 'anna@exmple.com'
const RIGHT = 'anna@example.com'
const CORRECT = 'POST admin/teachers/10/email'

type CorrectAnswer = (email: string) => Response | Promise<Response>

function noticeText(email: string) {
  return en.mailedLink.text.replace('{{email}}', email)
}

function fieldProblem(status: number, code: string, field = 'email') {
  return new Response(
    JSON.stringify({ status, code, errors: [{ field, code }] }),
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

// Anna (no password, address WRONG) and Bob. `correct` answers the dialog's request and, by
// default, stores the new address as the backend does; `list` filters by `q` as the real one.
function correctWorld(over: { anna?: Record<string, unknown> } = {}) {
  const state = {
    anna: teacher({ hasPassword: false, email: WRONG, ...over.anna }),
    bob: teacher({ id: '11', name: 'Bob Brown', email: 'bob@example.com' }),
    bodies: [] as unknown[],
    reset: (() => json({ mailedTo: state.anna.email }, 202)) as MailAnswer,
    bobLink: (() => json({ mailedTo: 'bob@example.com' }, 202)) as MailAnswer,
    reactivate: (() => json({ mailedTo: state.anna.email })) as MailAnswer,
    create: (() => json({ id: '10', mailedTo: WRONG }, 201)) as MailAnswer,
    correct: ((email: string) => {
      state.anna = { ...state.anna, email }
      return json({ mailedTo: email })
    }) as CorrectAnswer,
    annaListed: true,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const [path, query = ''] = url.replace('/api/', '').split('?')
    const key = `${method} ${path}`
    if (path === 'me') {
      return Promise.resolve(json(admin))
    }
    if (path === 'languages') {
      return Promise.resolve(languagesResponse())
    }
    if (key === 'GET admin/teachers') {
      const q = (new URLSearchParams(query).get('q') ?? '').toLowerCase()
      const all = [...(state.annaListed ? [state.anna] : []), state.bob]
      return Promise.resolve(
        jsonPage(
          all.filter((item) =>
            `${item.name} ${item.email}`.toLowerCase().includes(q),
          ),
        ),
      )
    }
    if (key === CORRECT) {
      const body = JSON.parse(String(init?.body)) as { email: string }
      state.bodies.push(body)
      return Promise.resolve(state.correct(body.email))
    }
    if (key === RESET) {
      return Promise.resolve(state.reset())
    }
    if (key === 'POST admin/users/11/reset-link') {
      return Promise.resolve(state.bobLink())
    }
    if (key === REACTIVATE) {
      state.anna = { ...state.anna, active: true, hasPassword: false }
      return Promise.resolve(state.reactivate())
    }
    if (key === 'POST admin/teachers') {
      return Promise.resolve(state.create())
    }
    return Promise.resolve(problem(404, 'NOT_FOUND'))
  })
  return state
}

function correctPosts() {
  return actionCalls(CORRECT)
}

// Anna's notice for the wrong address, from her link button.
async function showWrongNotice(path = '/admin') {
  openAt([path])
  const button = rowButton(await rowOf('Anna Smith'), 'inviteLink')
  button.focus()
  fireEvent.click(button)
  await screen.findByText(noticeText(WRONG))
  await settledAfter(2)
  return button
}

function wrongButton() {
  return screen.getByRole<HTMLButtonElement>('button', {
    name: en.emailCorrect.open,
  })
}

function correctDialog() {
  return screen.getByRole('dialog', { name: en.emailCorrect.title })
}

function correctField() {
  return screen.getByLabelText<HTMLInputElement>(en.emailCorrect.field)
}

// Save keeps its place while it is busy and then has another name, so it is found by its type.
function saveButton() {
  return correctDialog().querySelector<HTMLButtonElement>(
    'button[type="submit"]',
  )!
}

function typeAddress(value: string) {
  fireEvent.change(correctField(), { target: { value } })
}

async function openCorrection() {
  const issuer = await showWrongNotice()
  wrongButton().focus()
  fireEvent.click(wrongButton())
  await screen.findByRole('dialog', { name: en.emailCorrect.title })
  return issuer
}

// Types the right address and presses Save (a press, focused as a browser that focuses clicks).
function pressSave(value = RIGHT) {
  typeAddress(value)
  saveButton().focus()
  fireEvent.click(saveButton())
}

// Types the right address and sends it with Enter in the field.
function pressEnter(value = RIGHT) {
  typeAddress(value)
  correctField().focus()
  fireEvent.submit(correctField().closest('form')!)
}

function buttonNames(box: HTMLElement) {
  return within(box)
    .getAllByRole('button')
    .map((button) => button.textContent)
}

test.each([
  ['a link button', 'link'],
  ['a reactivation', 'reactivate'],
  ['a create', 'create'],
] as const)(
  '[web-admin-teachers/R8-S1] The notice has Send again, Wrong address? and Close, all secondary (%s)',
  async (_name, how) => {
    // given the mail answer of this run
    const state = correctWorld({
      anna: how === 'reactivate' ? { active: false } : {},
    })
    openAt(['/admin'])

    // when the notice is shown
    if (how === 'link') {
      fireEvent.click(rowButton(await rowOf('Anna Smith'), 'inviteLink'))
    } else if (how === 'reactivate') {
      fireEvent.click(rowButton(await rowOf('Anna Smith'), 'reactivate'))
    } else {
      await screen.findByText('Anna Smith')
      state.create = () => json({ id: '10', mailedTo: WRONG }, 201)
      await createZoe(WRONG)
    }
    await screen.findByText(noticeText(WRONG))

    // then the three buttons are in this order, a native button each, none primary
    const box = noticeBox(WRONG)
    expect(buttonNames(box)).toEqual([
      en.mailedLink.sendAgain,
      en.emailCorrect.open,
      en.mailedLink.close,
    ])
    const [send, wrong, close] = within(box).getAllByRole('button')
    expect(wrong.className).toBe(send.className)
    expect(close.className).toBe(send.className)
    expect(wrong.getAttribute('type')).toBe('button')
    expect(wrong.hasAttribute('disabled')).toBe(false)
    expect(wrong.getAttribute('aria-disabled')).toBeNull()
  },
)

test('[web-admin-teachers/R8-S1] The notice has the three buttons in Russian', async () => {
  // given Russian and the notice
  await act(() => i18n.changeLanguage('ru'))
  try {
    correctWorld()
    openAt(['/admin'])
    await screen.findByText('Anna Smith', { exact: true })
    fireEvent.click(
      within(teacherRowFor('Anna Smith')).getByRole('button', {
        name: ru.adminTeachers.actions.inviteLink,
      }),
    )
    const sentence = await screen.findByText(/Ссылка отправляется на/)

    // then the buttons are «Отправить ещё раз», «Неверный адрес?» and «Закрыть»
    const box = sentence.closest('section') as HTMLElement
    expect(buttonNames(box)).toEqual([
      ru.mailedLink.sendAgain,
      ru.emailCorrect.open,
      ru.mailedLink.close,
    ])
  } finally {
    await act(() => i18n.changeLanguage('en'))
  }
})

test('[web-admin-teachers/R8-S16] A final resend failure removes Send again and Wrong address?', async () => {
  // given the notice with its Wrong address? button
  const state = correctWorld()
  await showWrongNotice()
  expect(wrongButton()).toBeTruthy()
  state.reset = () => {
    state.anna = { ...state.anna, active: false }
    return problem(409, 'TARGET_ACCOUNT_DEACTIVATED')
  }

  // when Send again is pressed
  fireEvent.click(sendAgainButton())

  // then only Close is left, with the alert and no Try again, and focus is on Close
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.errors.TARGET_ACCOUNT_DEACTIVATED)
  const box = noticeBox(WRONG)
  expect(buttonNames(box)).toEqual([en.mailedLink.close])
  expect(
    screen.queryByRole('button', { name: en.emailCorrect.open }),
  ).toBeNull()
  await waitForFocus(within(box).getByRole('button'))
})

test('[web-admin-teachers/R8-S17] Wrong address? is the second button, opens the dialog and sends nothing', async () => {
  // given the notice for Anna with her account id
  correctWorld()
  await showWrongNotice()
  const posts = fetchMock.mock.calls.length

  // then Tab order is Send again, Wrong address?, Close, and no button has a tab index
  const buttons = within(noticeBox(WRONG)).getAllByRole('button')
  expect(buttons.map((button) => button.textContent)).toEqual([
    en.mailedLink.sendAgain,
    en.emailCorrect.open,
    en.mailedLink.close,
  ])
  expect(buttons.every((button) => !button.hasAttribute('tabindex'))).toBe(true)

  // when it is pressed
  fireEvent.click(buttons[1])

  // then the dialog for her current address opens, and no request was sent
  const dialog = await screen.findByRole('dialog', {
    name: en.emailCorrect.title,
  })
  expect(
    within(dialog).getByText(
      en.emailCorrect.current.replace('{{email}}', WRONG),
    ),
  ).toBeTruthy()
  expect(fetchMock.mock.calls).toHaveLength(posts)
})

test('[web-admin-teachers/R8-S17] The button is not shown when the notice has no usable id', async () => {
  // given a create answered with no id
  const state = correctWorld()
  state.create = () => json({ mailedTo: 'zoe@example.com' }, 201)
  openAt(['/admin'])
  await screen.findByText('Anna Smith')

  // when the notice is shown
  await createZoe('zoe@example.com')
  await screen.findByText(noticeText('zoe@example.com'))

  // then Close only is offered
  expect(buttonNames(noticeBox('zoe@example.com'))).toEqual([
    en.mailedLink.close,
  ])
})

test.each([
  ['429', () => problem(429, 'RATE_LIMITED')],
  ['500', () => problem(500, 'INTERNAL_ERROR')],
] as const)(
  '[web-admin-teachers/R8-S17] The button stays after a resend failure that is not final (%s)',
  async (_name, answer) => {
    // given the notice and a resend that fails
    const state = correctWorld()
    await showWrongNotice()
    state.reset = answer

    // when Send again is pressed
    fireEvent.click(sendAgainButton())
    await screen.findByRole('alert')

    // then the three buttons stay (the 500 adds Try again, which comes last)
    expect(buttonNames(noticeBox(WRONG)).slice(0, 3)).toEqual([
      en.mailedLink.sendAgain,
      en.emailCorrect.open,
      en.mailedLink.close,
    ])
  },
)

test('[web-admin-teachers/R8-S18] While her resend runs Wrong address? is disabled and has no loading state', async () => {
  // given the notice and a held resend
  const state = correctWorld()
  await showWrongNotice()
  const gate = held()
  state.reset = () =>
    gate.promise.then(() => json({ mailedTo: state.anna.email }, 202))
  sendAgainButton().focus()

  // when Send again is pressed
  fireEvent.click(sendAgainButton())
  const busy = await screen.findByRole<HTMLButtonElement>('button', {
    name: en.mailedLink.sending,
  })

  // then Wrong address? is natively disabled, with no busy attribute and no other label
  const wrong = wrongButton()
  expect(wrong.disabled).toBe(true)
  expect(wrong.getAttribute('aria-busy')).toBeNull()
  expect(wrong.getAttribute('aria-disabled')).toBeNull()
  expect(wrong.textContent).toBe(en.emailCorrect.open)

  // and both are enabled again when the request ends, with focus on Send again
  await act(async () => gate.release())
  await screen.findByText(en.mailedLink.sentAgain)
  expect(wrongButton().disabled).toBe(false)
  expect(busy.disabled).toBe(false)
  await waitForFocus(sendAgainButton())
})

test('[web-admin-teachers/R8-S18] While one of her row buttons runs Wrong address? is disabled and Send again keeps its label', async () => {
  // given the notice and a held link button of her row
  const state = correctWorld()
  const link = await showWrongNotice()
  const gate = held()
  state.reset = () =>
    gate.promise.then(() => json({ mailedTo: state.anna.email }, 202))

  // when her link button is pressed
  fireEvent.click(link)
  await waitFor(() => expect(link.disabled).toBe(true))

  // then Wrong address? and Send again are disabled, Send again with its own label
  expect(wrongButton().disabled).toBe(true)
  expect(sendAgainButton().disabled).toBe(true)
  expect(sendAgainButton().getAttribute('aria-busy')).toBeNull()

  // and both are enabled again afterwards
  await act(async () => gate.release())
  await waitFor(() => expect(wrongButton().disabled).toBe(false))
  expect(sendAgainButton().disabled).toBe(false)
})

test('[web-admin-teachers/R8-S18] While the dialog saves, Send again is disabled and keeps its label', async () => {
  // given the dialog with its request held
  const state = correctWorld()
  await openCorrection()
  const gate = held()
  state.correct = (email) =>
    gate.promise.then(() => {
      state.anna = { ...state.anna, email }
      return json({ mailedTo: email })
    })

  // when Save is pressed
  pressSave()
  await waitFor(() => expect(saveButton().disabled).toBe(true))

  // then Send again behind the dialog is natively disabled, with its own label
  const send = screen.getByRole<HTMLButtonElement>('button', {
    name: en.mailedLink.sendAgain,
    hidden: true,
  })
  expect(send.disabled).toBe(true)
  expect(send.getAttribute('aria-busy')).toBeNull()
  expect(send.textContent).toBe(en.mailedLink.sendAgain)
  await act(async () => gate.release())
  await screen.findByText(noticeText(RIGHT))
})

test("[web-admin-teachers/R8-S18] While Bob's request runs Wrong address? is disabled, and enabled again after", async () => {
  // given Anna's notice and Bob's link request held
  const state = correctWorld()
  await showWrongNotice()
  const gate = held()
  state.bobLink = () =>
    gate.promise.then(() => json({ mailedTo: 'bob@example.com' }, 202))

  // when Bob's link button is pressed
  const bob = rowButton(await rowOf('Bob Brown'), 'resetLink')
  fireEvent.click(bob)
  await waitFor(() => expect(bob.disabled).toBe(true))

  // then Anna's Wrong address? is natively disabled and its Send again is not
  expect(wrongButton().disabled).toBe(true)
  expect(sendAgainButton().disabled).toBe(false)

  // and the answer replaces her notice with Bob's, whose button is enabled
  await act(async () => gate.release())
  await screen.findByText(noticeText('bob@example.com'))
  await waitFor(() => expect(wrongButton().disabled).toBe(false))
})

describe('[web-admin-teachers/R12-S1] The dialog opens with the current address', () => {
  test.each([
    ['en', en],
    ['ru', ru],
  ] as const)('in %s', async (language, texts) => {
    // given the notice, in this language
    if (language === 'ru') await act(() => i18n.changeLanguage('ru'))
    try {
      correctWorld()
      openAt(['/admin'])
      await screen.findByText('Anna Smith', { exact: true })
      fireEvent.click(
        within(teacherRowFor('Anna Smith')).getByRole('button', {
          name: texts.adminTeachers.actions.inviteLink,
        }),
      )
      await screen.findByText(
        language === 'ru' ? /Ссылка отправляется на/ : noticeText(WRONG),
      )
      await settledAfter(2)
      const requests = fetchMock.mock.calls.length

      // when Wrong address? is pressed
      fireEvent.click(
        screen.getByRole('button', { name: texts.emailCorrect.open }),
      )

      // then the dialog is named by its title, with the line, the labelled field and Save
      const dialog = await screen.findByRole('dialog', {
        name: texts.emailCorrect.title,
      })
      expect(
        within(dialog).getByText(
          texts.emailCorrect.current.replace('{{email}}', WRONG),
        ),
      ).toBeTruthy()
      const input = within(dialog).getByLabelText<HTMLInputElement>(
        texts.emailCorrect.field,
      )
      expect(input.value).toBe(WRONG)
      expect(input.type).toBe('email')
      expect(input.getAttribute('spellcheck')).toBe('false')
      expect(input.getAttribute('autocapitalize')).toBe('off')
      expect(input.getAttribute('autocorrect')).toBe('off')
      expect(input.hasAttribute('autocomplete')).toBe(false)
      expect(input.hasAttribute('placeholder')).toBe(false)
      expect(dialog.querySelector('form')?.hasAttribute('novalidate')).toBe(
        true,
      )
      // and focus is on the field, Cancel is before Save, Save is disabled, no request went
      await waitForFocus(input)
      const names = within(dialog)
        .getAllByRole('button')
        .map((button) => button.textContent)
      expect(names.slice(-2)).toEqual([
        texts.emailCorrect.cancel,
        texts.emailCorrect.save,
      ])
      expect(
        within(dialog).getByRole<HTMLButtonElement>('button', {
          name: texts.emailCorrect.save,
        }).disabled,
      ).toBe(true)
      expect(fetchMock.mock.calls).toHaveLength(requests)
    } finally {
      await act(() => i18n.changeLanguage('en'))
    }
  })
})

test('[web-admin-teachers/R12-S1] A dialog for another notice starts fresh (one box, one dialog)', async () => {
  // given Anna's dialog with a value typed, cancelled
  const state = correctWorld()
  await openCorrection()
  typeAddress('typed@example.com')
  fireEvent.click(
    within(correctDialog()).getByRole('button', {
      name: en.emailCorrect.cancel,
    }),
  )
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

  // when Bob's link replaces her notice and his dialog is opened
  void state
  fireEvent.click(rowButton(await rowOf('Bob Brown'), 'resetLink'))
  await screen.findByText(noticeText('bob@example.com'))
  await waitFor(() => expect(wrongButton().disabled).toBe(false))
  fireEvent.click(wrongButton())
  await screen.findByRole('dialog', { name: en.emailCorrect.title })

  // then it holds his address, not what was typed for her
  expect(correctField().value).toBe('bob@example.com')
  expect(saveButton().disabled).toBe(true)
})

test('[web-admin-teachers/R12-S3] Save sends one request with the trimmed address and the notice behind is disabled', async () => {
  // given the dialog and a held request
  const state = correctWorld()
  await openCorrection()
  const gate = held()
  state.correct = (email) =>
    gate.promise.then(() => {
      state.anna = { ...state.anna, email }
      return json({ mailedTo: email })
    })
  typeAddress(` ${RIGHT} `)
  saveButton().focus()

  // when Save is pressed twice
  fireEvent.click(saveButton())
  fireEvent.click(saveButton())
  await waitFor(() => expect(saveButton().disabled).toBe(true))

  // then one request with the trimmed address went, to her id, and nothing else
  expect(correctPosts()).toHaveLength(1)
  expect(state.bodies).toEqual([{ email: RIGHT }])
  expect(String(correctPosts()[0][0])).toBe('/api/admin/teachers/10/email')
  // and Save is busy with its label, Cancel is disabled, the field is read-only
  expect(saveButton().getAttribute('aria-busy')).toBe('true')
  expect(
    within(correctDialog()).getByRole('button', {
      name: en.emailCorrect.saving,
    }),
  ).toBe(saveButton())
  expect(
    within(correctDialog()).getByRole<HTMLButtonElement>('button', {
      name: en.emailCorrect.cancel,
    }).disabled,
  ).toBe(true)
  expect(correctField().readOnly).toBe(true)
  expect(document.activeElement).not.toBe(document.body)
  await act(async () => gate.release())
  await screen.findByText(noticeText(RIGHT))
})

describe('[web-admin-teachers/R12-S4] A mailed answer shows the notice for the new address', () => {
  test('replaces the notice, updates the row, announces once and focuses Wrong address?', async () => {
    // given the dialog with the right address typed
    correctWorld()
    const issuer = await openCorrection()
    const region = announcementRegion()

    // when Save is pressed
    const seen = await regionTexts(() => pressSave())
    await screen.findByText(noticeText(RIGHT))

    // then the dialog is gone and the old address is nowhere, not in the storage either
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText(noticeText(WRONG))).toBeNull()
    await settledAfter(3)
    expect(document.body.textContent).not.toContain(WRONG)
    expect(
      JSON.stringify({ ...localStorage, ...sessionStorage }),
    ).not.toContain(WRONG)
    // and the region says it once, and her row shows the new address
    expect(seen.filter((text) => text !== '')).toEqual([
      en.mailedLink.announce.replace('{{email}}', RIGHT),
    ])
    expect(region.textContent).toBe(
      en.mailedLink.announce.replace('{{email}}', RIGHT),
    )
    expect(within(teacherRowFor('Anna Smith')).getByText(RIGHT)).toBeTruthy()
    // and focus is on the new notice's Wrong address?, never on <body>
    await waitForFocus(wrongButton())
    // and Close of the new notice restores focus to the control that issued the old one
    closeNoticeFor(RIGHT)
    await waitForFocus(issuer)
  })

  test('the focus is spent once: a later reload does not take it again', async () => {
    // given the correction done, focus on Wrong address?
    correctWorld()
    await openCorrection()
    pressSave()
    await screen.findByText(noticeText(RIGHT))
    await waitForFocus(wrongButton())

    // when the admin moves on to the search field and another reload runs
    const search = screen.getByRole('searchbox')
    search.focus()
    fireEvent.click(rowButton(await rowOf('Bob Brown'), 'resetLink'))
    await screen.findByText(noticeText('bob@example.com'))
    await settledAfter(listCalls())
    await act(async () => {})

    // then the notice of Bob does not take focus either
    expect(document.activeElement).not.toBe(wrongButton())
  })

  test('focus the admin moved before the button is enabled is not taken', async () => {
    // given the dialog, and a watcher that moves focus to the search field the moment the new
    // notice appears (its Wrong address? is still disabled: the row's request is ending)
    correctWorld()
    await openCorrection()
    const search = screen.getByRole('searchbox')
    const watcher = new MutationObserver(() => {
      if (
        screen.queryByText(noticeText(RIGHT)) &&
        search !== document.activeElement
      ) {
        watcher.disconnect()
        search.focus()
      }
    })
    watcher.observe(document.body, { childList: true, subtree: true })

    // when Save is pressed and the answer lands
    pressSave()
    await screen.findByText(noticeText(RIGHT))
    await waitFor(() => expect(wrongButton().disabled).toBe(false))
    await act(async () => {})
    watcher.disconnect()

    // then focus stays on the search field
    expect(document.activeElement).toBe(search)
  })

  test('with the old opener gone when the answer arrives, focus is still on the new button', async () => {
    // given the dialog, the request held, and the opener removed from the page
    const state = correctWorld()
    await openCorrection()
    const gate = held()
    state.correct = (email) =>
      gate.promise.then(() => {
        state.anna = { ...state.anna, email }
        return json({ mailedTo: email })
      })
    pressSave()
    await waitFor(() => expect(saveButton().disabled).toBe(true))
    screen
      .getByRole('button', { name: en.emailCorrect.open, hidden: true })
      .remove()

    // when the answer arrives
    await act(async () => gate.release())
    await screen.findByText(noticeText(RIGHT))

    // then the new notice's button has focus, not <body>
    await waitForFocus(wrongButton())
  })
})

function closeNoticeFor(email: string) {
  fireEvent.click(
    within(noticeBox(email)).getByRole('button', { name: en.mailedLink.close }),
  )
}

describe('[web-admin-teachers/R12-S5] A link answer shows the link box', () => {
  test.each([
    ['a link', () => json({ setPasswordLink: ANNA_LINK })],
    [
      'a link and mailedTo',
      () => json({ setPasswordLink: ANNA_LINK, mailedTo: RIGHT }),
    ],
  ] as const)('%s', async (_name, answer) => {
    // given the dialog
    const state = correctWorld()
    await openCorrection()
    state.correct = (email) => {
      state.anna = { ...state.anna, email }
      return answer()
    }

    // when Save is pressed
    pressSave()

    // then the link box replaces the notice, with its note and Copy, the link field has focus
    const input = await screen.findByDisplayValue(ANNA_LINK)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText(noticeText(WRONG))).toBeNull()
    expect(screen.queryByText(noticeText(RIGHT))).toBeNull()
    expect(screen.getByText(en.issuedLink.note)).toBeTruthy()
    expect(
      screen.getByRole('button', { name: en.issuedLink.copy }),
    ).toBeTruthy()
    await waitForFocus(input)
    // and her row shows the new address, and the region of the notice is empty
    await settledAfter(3)
    expect(within(teacherRowFor('Anna Smith')).getByText(RIGHT)).toBeTruthy()
    expect(announcementRegion().textContent).toBe('')
    // and a later reload does not take the focus again
    screen.getByRole('searchbox').focus()
    fireEvent.click(rowButton(await rowOf('Bob Brown'), 'resetLink'))
    await settledAfter(listCalls())
    expect(document.activeElement).not.toBe(input)
  })

  test('with the old opener gone when the answer arrives, the link field has focus', async () => {
    // given the dialog, the request held, and the opener removed
    const state = correctWorld()
    await openCorrection()
    const gate = held()
    state.correct = (email) =>
      gate.promise.then(() => {
        state.anna = { ...state.anna, email }
        return json({ setPasswordLink: ANNA_LINK })
      })
    pressSave()
    await waitFor(() => expect(saveButton().disabled).toBe(true))
    screen
      .getByRole('button', { name: en.emailCorrect.open, hidden: true })
      .remove()

    // when the answer arrives
    await act(async () => gate.release())

    // then the link field has focus
    await waitForFocus(await screen.findByDisplayValue(ANNA_LINK))
  })
})

describe('[web-admin-teachers/R12-S6] A just-created teacher stays pinned after the correction', () => {
  test('the pin follows the new address', async () => {
    // given Anna just created, pinned with the badge and her notice
    correctWorld()
    openAt(['/admin'])
    await screen.findByText('Anna Smith')
    await createZoe(WRONG)
    await screen.findByText(noticeText(WRONG))
    await waitFor(() =>
      expect(
        within(teacherRows()[0]).getByText(en.adminTeachers.justAdded),
      ).toBeTruthy(),
    )
    wrongButton().focus()
    fireEvent.click(wrongButton())
    await screen.findByRole('dialog', { name: en.emailCorrect.title })

    // when the correction succeeds and the list loads again
    pressSave()
    await screen.findByText(noticeText(RIGHT))
    await settledAfter(listCalls())
    await act(async () => {})

    // then she is still the first row, with the badge and the new address
    await waitFor(() => {
      expect(teacherRows()[0].textContent).toContain(RIGHT)
      expect(
        within(teacherRows()[0]).getByText(en.adminTeachers.justAdded),
      ).toBeTruthy()
    })
  })

  test('with a search for the old address her row leaves the view and the notice moves above the list', async () => {
    // given a search for the old address shows her, and her notice
    correctWorld()
    const issuer = await showWrongNotice(
      `/admin?q=${encodeURIComponent(WRONG)}`,
    )
    void issuer
    wrongButton().focus()
    fireEvent.click(wrongButton())
    await screen.findByRole('dialog', { name: en.emailCorrect.title })

    // when the correction succeeds and the list loads again
    pressSave()
    await screen.findByText(noticeText(RIGHT))
    await waitFor(() =>
      expect(screen.queryByText('Anna Smith', { exact: true })).toBeNull(),
    )

    // then the notice for the new address is above the list, with its button focused once
    expect(noticeBox(RIGHT).closest('table')).toBeNull()
    expect(buttonNames(noticeBox(RIGHT))).toEqual([
      en.mailedLink.sendAgain,
      en.emailCorrect.open,
      en.mailedLink.close,
    ])
    await waitForFocus(wrongButton())
  })
})

test('[web-admin-teachers/R12-S7] An address that is taken is a field error', async () => {
  // given the dialog and a 409 EMAIL_TAKEN at the field
  const state = correctWorld()
  await openCorrection()
  state.correct = () => fieldProblem(409, 'EMAIL_TAKEN')
  const loads = listCalls()

  // when Save is pressed
  pressSave('bob@example.com')

  // then the message is below the field, which is invalid and described by it, with no banner
  const message = await within(correctDialog()).findByText(
    en.errors.EMAIL_TAKEN,
  )
  expect(correctField().value).toBe('bob@example.com')
  expect(correctField().getAttribute('aria-invalid')).toBe('true')
  expect(correctField().getAttribute('aria-describedby')).toContain(message.id)
  expect(screen.queryByRole('alert')).toBeNull()
  // and focus is on the field, the old notice is behind, Save is enabled, no list request went
  await waitForFocus(correctField())
  expect(screen.getByText(noticeText(WRONG), { exact: true })).toBeTruthy()
  expect(saveButton().disabled).toBe(false)
  await act(async () => {})
  expect(listCalls()).toBe(loads)

  // and typing clears the field error
  typeAddress('bobby@example.com')
  expect(screen.queryByText(en.errors.EMAIL_TAKEN)).toBeNull()
})

test.each([
  ['REQUIRED', () => fieldProblem(400, 'REQUIRED'), en.fieldErrors.REQUIRED],
  ['TOO_LONG', () => fieldProblem(400, 'TOO_LONG'), en.fieldErrors.TOO_LONG],
  [
    'INVALID_FORMAT',
    () => fieldProblem(400, 'INVALID_FORMAT'),
    en.fieldErrors.INVALID_FORMAT,
  ],
  [
    'INVALID_TYPE',
    () => fieldProblem(400, 'INVALID_TYPE'),
    en.fieldErrors.INVALID_TYPE,
  ],
  [
    'EMAIL_NOT_DELIVERABLE',
    () => problem(422, 'EMAIL_NOT_DELIVERABLE'),
    en.errors.EMAIL_NOT_DELIVERABLE,
  ],
] as const)(
  '[web-admin-teachers/R12-S8] A broken value or an undeliverable address is a field error (%s)',
  async (_code, answer, text) => {
    // given the dialog and the answer of this run
    const state = correctWorld()
    await openCorrection()
    state.correct = answer
    const loads = listCalls()

    // when Save is pressed
    pressSave('bad')

    // then the message is below the field and the dialog keeps the typed value
    await within(correctDialog()).findByText(text)
    expect(correctField().value).toBe('bad')
    // and focus is on the field, no banner, no list request
    await waitForFocus(correctField())
    expect(screen.queryByRole('alert')).toBeNull()
    await act(async () => {})
    expect(listCalls()).toBe(loads)
  },
)

test('[web-admin-teachers/R12-S8] A 400 with no field error is the banner of R12-S11', async () => {
  // given the dialog and a 400 MALFORMED_REQUEST
  const state = correctWorld()
  await openCorrection()
  state.correct = () => problem(400, 'MALFORMED_REQUEST')

  // when Save is pressed
  pressSave()

  // then a banner shows, not a field error
  const alert = await within(correctDialog()).findByRole('alert')
  expect(alert.textContent).toBe(en.errors.MALFORMED_REQUEST)
  expect(correctField().getAttribute('aria-invalid')).toBeNull()
})

describe.each([
  ['EMAIL_LOCKED', en.emailCorrect.errors.locked],
  ['TARGET_ACCOUNT_DEACTIVATED', en.emailCorrect.errors.deactivated],
] as const)('[web-admin-teachers/R12-S9] %s is a banner', (code, text) => {
  test.each([
    ['Enter in the field', 'enter'],
    ['pressing Save', 'save'],
  ] as const)('sent by %s', async (_how, how) => {
    // given the dialog and the 409
    const state = correctWorld()
    await openCorrection()
    state.correct = () => problem(409, code)
    const loads = listCalls()

    // when it is sent
    if (how === 'enter') pressEnter()
    else pressSave()

    // then the banner is above the buttons, with no field error, the value is kept
    const alert = await within(correctDialog()).findByRole('alert')
    expect(alert.textContent).toBe(text)
    expect(correctField().getAttribute('aria-invalid')).toBeNull()
    expect(correctField().value).toBe(RIGHT)
    // and Save and Cancel are enabled, the list loads again
    expect(saveButton().disabled).toBe(false)
    await waitFor(() => expect(listCalls()).toBe(loads + 1))
    // and focus is on the control that sent it, never <body>
    await waitForFocus(how === 'enter' ? correctField() : saveButton())
  })

  test('a control the admin moved focus to keeps it, and Cancel leaves the notice as it was', async () => {
    // given the dialog and a held 409
    const state = correctWorld()
    await openCorrection()
    const gate = held()
    state.correct = () => gate.promise.then(() => problem(409, code))
    pressSave()
    await waitFor(() => expect(saveButton().disabled).toBe(true))

    // when the admin moves focus to the field while it runs, then it answers
    correctField().focus()
    await act(async () => gate.release())
    await within(correctDialog()).findByRole('alert')

    // then focus is not taken back from where it was moved
    expect(document.activeElement).toBe(correctField())

    // and after Cancel the notice is unchanged
    fireEvent.click(
      within(correctDialog()).getByRole('button', {
        name: en.emailCorrect.cancel,
      }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByText(noticeText(WRONG))).toBeTruthy()
  })
})

test('[web-admin-teachers/R12-S9] After a deactivated answer and Cancel, Send again answers as R8-S16 does', async () => {
  // given the 409 TARGET_ACCOUNT_DEACTIVATED, then Cancel
  const state = correctWorld()
  await openCorrection()
  state.correct = () => problem(409, 'TARGET_ACCOUNT_DEACTIVATED')
  pressSave()
  await within(correctDialog()).findByRole('alert')
  fireEvent.click(
    within(correctDialog()).getByRole('button', {
      name: en.emailCorrect.cancel,
    }),
  )
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  state.reset = () => problem(409, 'TARGET_ACCOUNT_DEACTIVATED')

  // when Send again is pressed
  fireEvent.click(sendAgainButton())

  // then only Close is left with the alert
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.errors.TARGET_ACCOUNT_DEACTIVATED)
  expect(buttonNames(noticeBox(WRONG))).toEqual([en.mailedLink.close])
})

describe('[web-admin-teachers/R12-S10] A rate-limited correction', () => {
  test.each([
    ['Enter in the field', 'enter'],
    ['pressing Save', 'save'],
  ] as const)('sent by %s', async (_how, how) => {
    // given the dialog and a 429
    const state = correctWorld()
    await openCorrection()
    state.correct = () => problem(429, 'RATE_LIMITED')
    const loads = listCalls()

    // when it is sent
    if (how === 'enter') pressEnter()
    else pressSave()

    // then the banner has no retry button, Save is enabled and the value is kept
    const alert = await within(correctDialog()).findByRole('alert')
    expect(alert.textContent).toBe(en.errors.RATE_LIMITED)
    expect(
      within(correctDialog()).queryByRole('button', { name: en.ui.tryAgain }),
    ).toBeNull()
    expect(saveButton().disabled).toBe(false)
    expect(correctField().value).toBe(RIGHT)
    // and no list request went, and focus is where it was
    await act(async () => {})
    expect(listCalls()).toBe(loads)
    await waitForFocus(how === 'enter' ? correctField() : saveButton())
  })
})

describe('[web-admin-teachers/R12-S11] Any other failure is a banner', () => {
  test.each([
    [
      '403 FORBIDDEN',
      () => problem(403, 'FORBIDDEN'),
      en.errors.FORBIDDEN,
      false,
    ],
    [
      '403 CSRF_INVALID',
      () => problem(403, 'CSRF_INVALID'),
      en.errors.CSRF_INVALID,
      false,
    ],
    [
      '500 INTERNAL_ERROR',
      () => problem(500, 'INTERNAL_ERROR'),
      en.errors.INTERNAL_ERROR,
      true,
    ],
    [
      'a 400 with no field error',
      () => problem(400, 'VALIDATION_FAILED'),
      en.errors.VALIDATION_FAILED,
      true,
    ],
    [
      'a 200 with an empty mailedTo',
      () => json({ mailedTo: '' }),
      en.errors.generic,
      true,
    ],
    [
      'a 200 with a numeric mailedTo',
      () => json({ mailedTo: 7 }),
      en.errors.generic,
      true,
    ],
    [
      'a 200 with a null mailedTo',
      () => json({ mailedTo: null }),
      en.errors.generic,
      true,
    ],
    [
      'a 200 with an object mailedTo',
      () => json({ mailedTo: {} }),
      en.errors.generic,
      true,
    ],
    [
      'a 200 that is not JSON',
      () => new Response('<html>', { status: 200 }),
      en.errors.generic,
      true,
    ],
  ] as const)('%s', async (_name, answer, text, reloads) => {
    // given the dialog and the answer of this run
    const state = correctWorld()
    await openCorrection()
    state.correct = answer
    const loads = listCalls()

    // when Save is pressed
    pressSave()

    // then the banner shows the message and the dialog keeps the value, Save enabled
    const alert = await within(correctDialog()).findByRole('alert')
    expect(alert.textContent).toBe(text)
    expect(correctField().value).toBe(RIGHT)
    expect(saveButton().disabled).toBe(false)
    // and the notice is not replaced, the list loads again except after a 403
    expect(screen.getByText(noticeText(WRONG), { exact: true })).toBeTruthy()
    await act(async () => {})
    if (reloads) await waitFor(() => expect(listCalls()).toBe(loads + 1))
    else expect(listCalls()).toBe(loads)
    // and focus is on Save, never on <body>
    await waitForFocus(saveButton())
  })

  test('a network failure after the account changed shows the old address in the notice and the new one in the row', async () => {
    // given the backend stored the address but the answer never came
    const state = correctWorld()
    await openCorrection()
    const loads = listCalls()
    state.correct = (email) => {
      state.anna = { ...state.anna, email }
      return Promise.reject(new TypeError('Failed to fetch')) as never
    }

    // when Save is pressed
    pressSave()

    // then the generic banner shows, the dialog and the notice still show the old address
    const alert = await within(correctDialog()).findByRole('alert')
    expect(alert.textContent).toBe(en.errors.generic)
    expect(
      within(correctDialog()).getByText(
        en.emailCorrect.current.replace('{{email}}', WRONG),
      ),
    ).toBeTruthy()
    expect(screen.getByText(noticeText(WRONG), { exact: true })).toBeTruthy()
    // and the row shows what the reload returned
    await waitFor(() => expect(listCalls()).toBe(loads + 1))
    expect(within(teacherRowFor('Anna Smith')).getByText(RIGHT)).toBeTruthy()
    await waitForFocus(saveButton())
  })
})

test('[web-admin-teachers/R12-S12] A missing account closes the dialog and the notice, and says so', async () => {
  // given the dialog and a 404, with a value typed
  const state = correctWorld()
  await openCorrection()
  state.correct = () => problem(404, 'NOT_FOUND')
  state.annaListed = false
  const loads = listCalls()

  // when Save is pressed
  pressSave('gone@example.com')

  // then the dialog and the notice are gone, the list loads again, and the alert is above it
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.errors.NOT_FOUND)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByText(noticeText(WRONG))).toBeNull()
  await waitFor(() => expect(listCalls()).toBe(loads + 1))
  expect(
    alert.compareDocumentPosition(screen.getByRole('table')) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  // and focus is on Add teacher, and the typed address is nowhere
  await waitForFocus(await addButton())
  expect(document.body.textContent).not.toContain('gone@example.com')
})

describe('[web-admin-teachers/R12-S13] Cancel and Escape close the dialog', () => {
  test.each([
    ['Cancel', 'cancel'],
    ['Escape', 'escape'],
  ] as const)('%s', async (_name, how) => {
    // given the dialog with a value typed
    correctWorld()
    await openCorrection()
    typeAddress('typed@example.com')
    const requests = fetchMock.mock.calls.length
    const dialog = correctDialog()

    // when it is closed
    if (how === 'cancel') {
      fireEvent.click(
        within(dialog).getByRole('button', { name: en.emailCorrect.cancel }),
      )
    } else {
      fireEvent(dialog, new Event('cancel', { cancelable: true }))
    }

    // then it is gone, no request went, the notice is unchanged, the value is gone
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(fetchMock.mock.calls).toHaveLength(requests)
    expect(screen.getByText(noticeText(WRONG))).toBeTruthy()
    expect(document.body.textContent).not.toContain('typed@example.com')
    // and focus is back on Wrong address?
    await waitForFocus(wrongButton())
  })

  test('with Wrong address? gone when it closes, focus goes to Add teacher', async () => {
    // given the dialog
    correctWorld()
    await openCorrection()
    const dialog = correctDialog()

    // when the opener leaves the page and Escape is pressed
    screen
      .getByRole('button', { name: en.emailCorrect.open, hidden: true })
      .remove()
    fireEvent(dialog, new Event('cancel', { cancelable: true }))

    // then focus is on Add teacher
    await waitForFocus(await addButton())
  })
})

// ---- A row action error stands in its teacher's row (R4-S19 to S23, S30) ----

const BOB_DEACTIVATE = 'POST admin/teachers/11/deactivate'
const BOB_REACTIVATE = 'POST admin/teachers/11/reactivate'
const BOB_RESET = 'POST admin/users/11/reset-link'

// The cell text of each alert in the row after `name`'s, and no other alert anywhere.
function expectOnlyInRowOf(name: string, text: string) {
  const alerts = screen.getAllByRole('alert')
  expect(alerts.map((alert) => alert.textContent)).toEqual([text])
  expect(alerts[0].closest('tr')).toBe(
    teacherRowFor(name).nextElementSibling as HTMLTableRowElement,
  )
  expect(followAfter(teacherRowFor(name)).getByRole('alert')).toBe(alerts[0])
}

function alertInRowOf(name: string) {
  return followAfter(teacherRowFor(name)).getByRole('alert')
}

function expectAboveList(text: string) {
  const alert = screen.getByText(text).closest('[role="alert"]')
  expect(alert).not.toBeNull()
  expect(alert!.closest('table')).toBeNull()
}

const offline = () => Promise.reject(new TypeError('Failed to fetch'))

test.each([
  [
    'Reactivate answered 500',
    'reactivate',
    () => problem(500, 'INTERNAL_ERROR'),
    en.errors.INTERNAL_ERROR,
  ],
  [
    'link 403',
    'resetLink',
    () => problem(403, 'FORBIDDEN'),
    en.errors.FORBIDDEN,
  ],
  [
    'link 409',
    'resetLink',
    () => problem(409, 'LINK_CONFLICT'),
    en.errors.LINK_CONFLICT,
  ],
  [
    'link 422',
    'resetLink',
    () => problem(422, 'EMAIL_NOT_DELIVERABLE'),
    en.errors.EMAIL_NOT_DELIVERABLE,
  ],
  [
    'link 429',
    'resetLink',
    () => problem(429, 'RATE_LIMITED'),
    en.errors.RATE_LIMITED,
  ],
  [
    'link 500',
    'resetLink',
    () => problem(500, 'INTERNAL_ERROR'),
    en.errors.INTERNAL_ERROR,
  ],
  ['link network failure', 'resetLink', offline, en.errors.generic],
  [
    'Reactivate answered 422',
    'reactivate',
    () => problem(422, 'EMAIL_NOT_DELIVERABLE'),
    en.errors.EMAIL_NOT_DELIVERABLE,
  ],
  [
    'Deactivate answered 500',
    'deactivate',
    () => problem(500, 'INTERNAL_ERROR'),
    en.errors.INTERNAL_ERROR,
  ],
  [
    'link that cannot be shown',
    'resetLink',
    () => json({}, 201),
    notShown('Anna Smith', en.adminTeachers.actions.resetLink),
  ],
] as const)(
  "[web-admin-teachers/R4-S19] A row action error stands in its teacher's row (%s)",
  async (_run, key, answer, text) => {
    // given
    const gate = heldAnswer()
    world(
      [
        teacher({ active: key !== 'reactivate' }),
        teacher({ id: '11', name: 'Bob Brown', email: 'bob@example.com' }),
      ],
      {
        [RESET]: () => gate.answer.then(answer),
        [REACTIVATE]: () => gate.answer.then(answer),
        [DEACTIVATE]: () => gate.answer.then(answer),
      },
    )
    open()
    const anna = await rowOf('Anna Smith')
    if (key === 'deactivate') {
      await confirmDeactivation(anna)
    } else {
      fireEvent.click(rowButton(anna, key))
    }

    // when the answer arrives for Anna
    await gate.release(new Response(null))
    await screen.findByRole('alert')
    await act(async () => {})

    // then
    expectOnlyInRowOf('Anna Smith', text)
    expect(teacherRowFor('Bob Brown').nextElementSibling).toBeNull()
  },
)

// Anna and Bob, where the answers of their actions are set per run. Anna's first link request
// fails as `first` says.
function twoRows(first: () => Response, bobActive: boolean) {
  const state = {
    anna: [first] as (() => Response | Promise<Response>)[],
    bob: (() => problem(500, 'INTERNAL_ERROR')) as () =>
      Response | Promise<Response>,
  }
  world(
    [
      teacher(),
      teacher({
        id: '11',
        name: 'Bob Brown',
        email: 'bob@example.com',
        active: bobActive,
      }),
    ],
    {
      [RESET]: () => state.anna.shift()!(),
      [BOB_RESET]: () => state.bob(),
      [BOB_REACTIVATE]: () => state.bob(),
      [BOB_DEACTIVATE]: () => state.bob(),
    },
  )
  return state
}

const ANNA_ALERTS = [
  [
    'failure',
    () => problem(429, 'RATE_LIMITED'),
    en.errors.RATE_LIMITED as string,
  ],
  [
    'cannot be shown',
    () => json({}, 201),
    notShown('Anna Smith', en.adminTeachers.actions.resetLink),
  ],
] as const

test.each(
  ANNA_ALERTS.flatMap(([kind, first, text]) =>
    (['resetLink', 'reactivate', 'deactivate'] as const).flatMap((key) =>
      (['success', 'failure'] as const).map(
        (outcome) => [kind, key, outcome, first, text] as const,
      ),
    ),
  ),
)(
  "[web-admin-teachers/R4-S21] Another row's message stays (%s, %s, %s)",
  async (_kind, key, outcome, first, text) => {
    // given Anna's row shows a message
    const state = twoRows(first, key !== 'reactivate')
    open()
    fireEvent.click(rowButton(await rowOf('Anna Smith'), 'resetLink'))
    await screen.findByRole('alert')
    await act(async () => {})

    // when Bob's action runs
    const gate = heldAnswer()
    state.bob = () => gate.answer
    const bob = await rowOf('Bob Brown')
    if (key === 'deactivate') {
      await confirmDeactivation(bob)
    } else {
      fireEvent.click(rowButton(bob, key))
    }
    await act(async () => {})

    // then Anna's message stays while it runs and after it ends
    expect(alertInRowOf('Anna Smith').textContent).toBe(text)
    await gate.release(
      outcome === 'failure'
        ? problem(500, 'INTERNAL_ERROR')
        : key === 'resetLink'
          ? json({ link: ANNA_LINK }, 201)
          : new Response(null, { status: 204 }),
    )
    await act(async () => {})
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(alertInRowOf('Anna Smith').textContent).toBe(text)
    if (outcome === 'success') {
      expect(screen.getAllByRole('alert')).toHaveLength(1)
      return
    }
    expect(alertInRowOf('Bob Brown').textContent).toBe(en.errors.INTERNAL_ERROR)
    expect(screen.getAllByRole('alert')).toHaveLength(2)

    // and Anna's own button removes her message and leaves Bob's
    const again = heldAnswer()
    state.anna = [() => again.answer]
    const button = rowButton(await rowOf('Anna Smith'), 'resetLink')
    await waitFor(() => expect(button.disabled).toBe(false))
    fireEvent.click(button)
    await act(async () => {})
    expect(screen.queryByText(text)).toBeNull()
    expectOnlyInRowOf('Bob Brown', en.errors.INTERNAL_ERROR)
    await again.release(json({ link: ANNA_LINK }, 201))
  },
)

// Person 01 to 03 (ids 100 to 102), whose action requests are answered by `answers`.
function threePeople(
  answers: Record<string, () => Response | Promise<Response>>,
  list?: (params: URLSearchParams) => Response | undefined,
) {
  const all = searchable(people(3))
  listBackend((params) => list?.(params) ?? all(params), answers)
}

async function searchFor(text: string) {
  const loads = listRequests().length
  type(text)
  enter()
  await waitFor(() => expect(listRequests().length).toBeGreaterThan(loads))
  await act(async () => {})
}

async function pressReset(name: string) {
  fireEvent.click(rowButton(await rowOf(name), 'resetLink'))
  await act(async () => {})
}

test('[web-admin-teachers/R4-S22] A failure answered after its row left the view stands above the list', async () => {
  // given a held link request
  const gate = heldAnswer()
  threePeople({ 'POST admin/users/100/reset-link': () => gate.answer })
  openAt(['/admin'])
  await pressReset('Person 01')
  await searchFor('person 02')
  expect(screen.queryByText('Person 01')).toBeNull()

  // when it fails
  await gate.release(problem(500, 'INTERNAL_ERROR'))

  // then
  await screen.findByRole('alert')
  expectAboveList(en.errors.INTERNAL_ERROR)
  expect(screen.getAllByRole('alert')).toHaveLength(1)
  expect(teacherRowFor('Person 02').nextElementSibling).toBeNull()
})

test.each(
  (['resetLink', 'reactivate', 'deactivate'] as const).flatMap((key) =>
    (['loads', 'fails'] as const).map((reload) => [key, reload] as const),
  ),
)(
  '[web-admin-teachers/R4-S22] A 404 stands above the list (%s, the reload %s)',
  async (key, reload) => {
    // given Anna's row, which the list still holds
    let answered = false
    const listed = [teacher({ active: key !== 'reactivate' })]
    const gone = () => {
      answered = true
      return problem(404, 'NOT_FOUND')
    }
    world([], {
      'GET admin/teachers': () =>
        answered && reload === 'fails'
          ? problem(500, 'INTERNAL_ERROR')
          : jsonPage(listed),
      [RESET]: gone,
      [REACTIVATE]: gone,
      [DEACTIVATE]: gone,
    })
    open()
    const anna = await rowOf('Anna Smith')

    // when
    if (key === 'deactivate') {
      await confirmDeactivation(anna)
    } else {
      fireEvent.click(rowButton(anna, key))
    }
    await screen.findByText(en.errors.NOT_FOUND)
    await waitFor(() => expect(listCalls()).toBe(2))
    await act(async () => {})

    // then
    expectAboveList(en.errors.NOT_FOUND)
    expect(teacherRowFor('Anna Smith').nextElementSibling).toBeNull()
  },
)

test('[web-admin-teachers/R4-S22] A next-step text follows its row out of the view and back, and any row action removes it from above the list', async () => {
  // given Person 01's "could not be shown" text in her row
  threePeople({
    'POST admin/users/100/reset-link': () => json({}, 201),
    'POST admin/users/101/reset-link': () => heldAnswer().answer,
  })
  openAt(['/admin'])
  await pressReset('Person 01')
  const text = notShown('Person 01', en.adminTeachers.actions.resetLink)
  await screen.findByText(text)
  expectOnlyInRowOf('Person 01', text)

  // when a search drops her row
  await searchFor('person 02')

  // then it moves above the list
  expectAboveList(text)

  // and back into her row when a search shows her again
  await searchFor('person 0')
  expectOnlyInRowOf('Person 01', text)

  // and the next row action of any row removes it from above the list
  await searchFor('person 02')
  expectAboveList(text)
  await pressReset('Person 02')
  expect(screen.queryByText(text)).toBeNull()
  await searchFor('person 0')
  expect(screen.queryByText(text)).toBeNull()
})

test.each(['shown again first', 'the latest removed first'] as const)(
  '[web-admin-teachers/R4-S22] Only the latest of two hidden rows is above the list (%s)',
  async (run) => {
    // given next-step texts in the rows of Person 01, then Person 02
    threePeople({
      'POST admin/users/100/reset-link': () => json({}, 201),
      'POST admin/users/101/reset-link': () => json({}, 201),
      'POST admin/users/102/reset-link': () => heldAnswer().answer,
    })
    openAt(['/admin'])
    const first = notShown('Person 01', en.adminTeachers.actions.resetLink)
    const second = notShown('Person 02', en.adminTeachers.actions.resetLink)
    await pressReset('Person 01')
    await screen.findByText(first)
    await pressReset('Person 02')
    await screen.findByText(second)

    // when both rows leave the view
    await searchFor('person 03')

    // then only the latest is above the list
    expectAboveList(second)
    expect(screen.queryByText(first)).toBeNull()
    if (run === 'the latest removed first') {
      // and a press that removes it does not bring the older one up
      await pressReset('Person 03')
      expect(screen.queryAllByRole('alert')).toHaveLength(0)
    }
    await searchFor('person 01')
    expect(alertInRowOf('Person 01').textContent).toBe(first)
  },
)

test.each(['link', 'notice'] as const)(
  "[web-admin-teachers/R4-S23] The message stands above the row's %s",
  async (box) => {
    // given Anna's box after her row
    const state = mailWorld()
    if (box === 'link') {
      state.reset = () => json({ link: ANNA_LINK }, 201)
    }
    open()
    await pressLink('resetLink', 2, () =>
      box === 'link'
        ? screen.findByDisplayValue(ANNA_LINK)
        : screen.findByText(NOTICE_ANNA),
    )
    const content = () =>
      box === 'link' ? screen.getByDisplayValue(ANNA_LINK) : noticeBox()
    const before = content()
    state.reset = () => problem(500, 'INTERNAL_ERROR')

    // when
    await pressReset('Anna Smith')
    const alert = await screen.findByText(en.errors.INTERNAL_ERROR)
    await settledAfter(3)

    // then
    const follow = teacherRowFor('Anna Smith').nextElementSibling!
    expect(follow.contains(alert)).toBe(true)
    expect(follow.contains(before)).toBe(true)
    expect(content()).toBe(before)
    expect(
      alert.compareDocumentPosition(before) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(follow.nextElementSibling).toBe(teacherRowFor('Bob Brown'))
  },
)

// Anna's row with the alert of a failed link press above her notice.
async function noticeWithRowAlert() {
  const state = mailWorld()
  open()
  await pressLink()
  state.reset = () => problem(500, 'INTERNAL_ERROR')
  await pressReset('Anna Smith')
  await screen.findByRole('alert')
  await settledAfter(3)
  return state
}

// The row's alert, apart from the one inside the notice.
function rowAlert() {
  return screen
    .queryAllByRole('alert')
    .find((alert) => !alert.closest('section'))
}

test.each(
  (['Send again', 'Try again'] as const).flatMap((press) =>
    (
      [
        ['202', () => json({ mailedTo: 'anna@example.com' }, 202)],
        ['429', () => problem(429, 'RATE_LIMITED')],
        ['500', () => problem(500, 'INTERNAL_ERROR')],
      ] as const
    ).map(([name, answer]) => [press, name, answer] as const),
  ),
)(
  "[web-admin-teachers/R4-S30] Send again keeps the row's message (%s, %s)",
  async (press, _name, answer) => {
    // given
    const state = await noticeWithRowAlert()
    if (press === 'Try again') {
      fireEvent.click(sendAgainButton())
      await within(noticeBox()).findByRole('button', { name: en.ui.tryAgain })
    }
    const alert = rowAlert()!
    const gate = held()
    state.reset = () => gate.promise.then(answer)

    // when
    fireEvent.click(
      press === 'Send again'
        ? sendAgainButton()
        : within(noticeBox()).getByRole('button', { name: en.ui.tryAgain }),
    )
    await act(async () => {})

    // then the alert stays while the request runs and after it ends
    expect(rowAlert()).toBe(alert)
    await act(async () => gate.release())
    await act(async () => {})
    expect(rowAlert()).toBe(alert)
    expect(
      teacherRowFor('Anna Smith').nextElementSibling!.contains(alert),
    ).toBe(true)
  },
)

test("[web-admin-teachers/R4-S30] A resend answered with a link removes the row's message", async () => {
  // given
  const state = await noticeWithRowAlert()
  state.reset = () => json({ link: ANNA_LINK }, 201)

  // when
  fireEvent.click(sendAgainButton())

  // then
  await screen.findByDisplayValue(ANNA_LINK)
  await act(async () => {})
  expect(screen.queryAllByRole('alert')).toHaveLength(0)
  expect(screen.queryByText(NOTICE_ANNA)).toBeNull()
})

test("[web-admin-teachers/R4-S30] A resend removes another row's message above the list", async () => {
  // given Bob's 404 above the list, after Anna's alert
  const state = await noticeWithRowAlert()
  state.bob = () => problem(404, 'NOT_FOUND')
  await pressReset('Bob Brown')
  await screen.findByText(en.errors.NOT_FOUND)
  await settledAfter(4)
  expectAboveList(en.errors.NOT_FOUND)
  const alert = screen.getByText(en.errors.INTERNAL_ERROR)

  // when
  state.reset = () => json({ mailedTo: 'anna@example.com' }, 202)
  fireEvent.click(sendAgainButton())
  await act(async () => {})

  // then
  expect(screen.queryByText(en.errors.NOT_FOUND)).toBeNull()
  expect(screen.getByText(en.errors.INTERNAL_ERROR)).toBe(alert)
})

test("[web-admin-teachers/R4-S30] Saving a new address removes the row's message", async () => {
  // given Anna's alert above the notice for the wrong address
  const state = correctWorld()
  await showWrongNotice()
  state.reset = () => problem(500, 'INTERNAL_ERROR')
  fireEvent.click(rowButton(await rowOf('Anna Smith'), 'inviteLink'))
  await screen.findByText(en.errors.INTERNAL_ERROR)
  await settledAfter(3)
  wrongButton().focus()
  fireEvent.click(wrongButton())
  await screen.findByRole('dialog', { name: en.emailCorrect.title })

  // when
  pressSave()

  // then
  await screen.findByText(noticeText(RIGHT))
  await act(async () => {})
  expect(screen.queryByText(en.errors.INTERNAL_ERROR)).toBeNull()
})

// ---- Focus after a failed row action (R4-S24 to S28, S31), R8-S20 and R8-S21 ----

const BOB = () =>
  teacher({ id: '11', name: 'Bob Brown', email: 'bob@example.com' })

// Anna (`anna`'s fields) and Bob; her row requests are held until `release`. `state.list`
// replaces the list answer.
function heldRowAction(anna: Record<string, unknown> = {}) {
  const gate = heldAnswer()
  const state = {
    list: undefined as (() => Response | Promise<Response>) | undefined,
    teachers: [teacher(anna), BOB()],
    release: async (response: Response | Error) => {
      await gate.release(response as Response)
      await act(async () => {})
    },
  }
  const answer = () =>
    gate.answer.then((response) =>
      response instanceof Error ? Promise.reject(response) : response,
    )
  world([], {
    'GET admin/teachers': () => state.list?.() ?? jsonPage(state.teachers),
    [RESET]: answer,
    [REACTIVATE]: answer,
    [DEACTIVATE]: answer,
  })
  return state
}

// Presses a row button with focus on it and waits until it is busy.
async function pressFocused(name: string, key: ActionKey) {
  const button = rowButton(await rowOf(name), key)
  button.focus()
  fireEvent.click(button)
  await waitFor(() => expect(button.disabled).toBe(true))
  return button
}

const NETWORK = () => new TypeError('Failed to fetch')

const FAILURES = [
  ['403', () => problem(403, 'FORBIDDEN')],
  ['409', () => problem(409, 'LINK_CONFLICT')],
  ['422', () => problem(422, 'EMAIL_NOT_DELIVERABLE')],
  ['429', () => problem(429, 'RATE_LIMITED')],
  ['500', () => problem(500, 'INTERNAL_ERROR')],
  ['a network failure', NETWORK],
] as const

describe('[web-admin-teachers/R4-S24] Focus after a failed Reactivate or link press', () => {
  test.each(
    (['reactivate', 'resetLink'] as const).flatMap((key) =>
      FAILURES
        // A refused link request is R5-S7.
        .filter(([name]) => key === 'reactivate' || name !== '403')
        .flatMap(([name, failure]) =>
          (['body', 'main'] as const).map(
            (lost) => [key, name, lost, failure] as const,
          ),
        ),
    ),
  )(
    '[web-admin-teachers/R4-S24] %s answered %s, focus lost to %s',
    async (key, _name, lost, failure) => {
      // given a held request and focus lost while the button is disabled
      const held = heldRowAction({ active: key !== 'reactivate' })
      open()
      const button = await pressFocused('Anna Smith', key)
      loseTo(lost)

      // when
      await held.release(failure())
      await screen.findByRole('alert')

      // then
      await waitForFocus(button)
    },
  )

  test.each(
    (['reactivate', 'resetLink'] as const).flatMap((key) =>
      (['403', '500'] as const).map((status) => [key, status] as const),
    ),
  )(
    '[web-admin-teachers/R4-S24] Focus the admin moved during %s answered %s is kept',
    async (key, status) => {
      // given
      const held = heldRowAction({ active: key !== 'reactivate' })
      open()
      await pressFocused('Anna Smith', key)
      searchBox().focus()

      // when the request fails and the list reloads (not after a refused link)
      await held.release(
        status === '403'
          ? problem(403, 'FORBIDDEN')
          : problem(500, 'INTERNAL_ERROR'),
      )
      await screen.findByRole('alert')
      await settledAfter(status === '403' && key === 'resetLink' ? 1 : 2)

      // then
      expect(document.activeElement).toBe(searchBox())
    },
  )

  test.each(
    (['reactivate', 'resetLink'] as const).flatMap((key) =>
      (['body', 'button'] as const).map((lost) => [key, lost] as const),
    ),
  )(
    '[web-admin-teachers/R4-S24] %s: the reload no longer holds her row, focus on %s',
    async (key, lost) => {
      // given
      const held = heldRowAction({ active: key !== 'reactivate' })
      open()
      await pressFocused('Anna Smith', key)
      loseTo(lost)

      // when
      held.teachers = [BOB()]
      await held.release(problem(500, 'INTERNAL_ERROR'))
      await settledAfter(2)

      // then
      await waitForFocus(await addButton())
    },
  )

  test.each(['while the second runs', 'after the second took focus'])(
    '[web-admin-teachers/R4-S24] With two rows in flight the later press wins: the first fails %s',
    async (when) => {
      // given Anna's press, then Bob's while hers is held
      const anna = heldAnswer()
      const bob = heldAnswer()
      world([teacher(), BOB()], {
        [RESET]: () => anna.answer,
        [BOB_RESET]: () => bob.answer,
      })
      open()
      await pressFocused('Anna Smith', 'resetLink')
      const second = await pressFocused('Bob Brown', 'resetLink')
      if (when === 'after the second took focus') {
        loseFocus()
        await bob.release(problem(500, 'INTERNAL_ERROR'))
        await waitForFocus(second)
      }
      loseFocus()

      // when the first fails
      await anna.release(problem(429, 'RATE_LIMITED'))
      await screen.findByText(en.errors.RATE_LIMITED)
      await act(async () => {})

      // then it moves no focus
      expect(document.activeElement).toBe(document.body)

      // and a later failure of the second puts focus on its button
      if (when === 'while the second runs') {
        await bob.release(problem(500, 'INTERNAL_ERROR'))
        await waitForFocus(second)
      }
    },
  )

  // Each press, the fields her row has before it and after the reload, and the button the
  // reloaded row shows instead.
  const SWAPS = [
    ['reactivate', { active: false }, {}, 'resetLink'],
    ['reactivate', { active: false }, { hasPassword: false }, 'inviteLink'],
    ['inviteLink', { hasPassword: false }, {}, 'resetLink'],
    ['resetLink', {}, { active: false }, 'reactivate'],
  ] as const

  test.each(
    SWAPS.flatMap(([key, before, after, shown]) =>
      lostRuns.map((lost) => [key, shown, lost, before, after] as const),
    ),
  )(
    '[web-admin-teachers/R4-S24] %s unanswered, the reload shows %s: focus lost on %s goes to it',
    async (key, shown, lost, before, after) => {
      // given a failed request whose reload is held, the pressed button restored
      const held = heldRowAction(before)
      open()
      const button = await pressFocused('Anna Smith', key)
      loseTo('body')
      const list = heldAnswer()
      held.list = () => list.answer
      await held.release(NETWORK())
      await waitForFocus(button)
      loseTo(lost)

      // when the reload replaces the pressed button
      await list.release(jsonPage([teacher(after), BOB()]))
      await act(async () => {})

      // then
      expect(button.isConnected).toBe(false)
      const row = await rowOf('Anna Smith')
      await waitForFocus(rowButton(row, shown))
    },
  )

  test.each(SWAPS)(
    '[web-admin-teachers/R4-S24] %s unanswered, the reload shows another button: focus the admin moved is kept',
    async (key, before, after) => {
      // given
      const held = heldRowAction(before)
      open()
      await pressFocused('Anna Smith', key)
      const list = heldAnswer()
      held.list = () => list.answer
      await held.release(NETWORK())
      searchBox().focus()

      // when
      await list.release(jsonPage([teacher(after), BOB()]))
      await act(async () => {})

      // then
      expect(document.activeElement).toBe(searchBox())
    },
  )

  test.each(
    (['500', 'a network failure'] as const).flatMap((failed) =>
      (['lost', 'moved'] as const).map((run) => [failed, run] as const),
    ),
  )(
    '[web-admin-teachers/R4-S24] A committed Deactivate answered %s, focus %s: the reload shows Reactivate',
    async (failed, run) => {
      // given a confirmed deactivation whose reload is held
      const held = heldRowAction()
      open()
      const row = await rowOf('Anna Smith')
      deactivateButton(row).focus()
      await confirmDeactivation(row)
      const list = heldAnswer()
      held.list = () => list.answer
      await held.release(
        failed === '500' ? problem(500, 'INTERNAL_ERROR') : NETWORK(),
      )
      await waitForFocus(deactivateButton(row))
      if (run === 'moved') searchBox().focus()

      // when her row is shown deactivated
      await list.release(jsonPage([teacher({ active: false }), BOB()]))
      await act(async () => {})

      // then
      const reloaded = await rowOf('Anna Smith')
      await waitForFocus(
        run === 'moved' ? searchBox() : rowButton(reloaded, 'reactivate'),
      )
    },
  )

  test('[web-admin-teachers/R4-S24] A committed Deactivate on the pinned row: focus goes to Reactivate once the lookup lands', async () => {
    // given Zoe pinned, the repeated lookup after her failed deactivation held
    let zoe = ZOE()
    const lookup = heldAnswer()
    let lookups = 0
    pinBackend(() => people(3), {
      lookup: () =>
        lookups++ === 0 ? json({ items: [zoe], total: 1 }) : lookup.answer,
    })
    alsoAnswer(
      (url) => url.endsWith(`/admin/teachers/${ZOE_ID}/deactivate`),
      () => {
        zoe = { ...zoe, active: false }
        return problem(500, 'INTERNAL_ERROR')
      },
    )
    openAt(['/admin'])
    await screen.findByText('Person 01')
    await createZoe()
    await zoeFirst()
    const opener = deactivateButton(within(teacherRows()[0]))
    opener.focus()
    fireEvent.click(opener)
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: en.adminTeachers.deactivate.confirm,
      }),
    )
    await screen.findByText(en.errors.INTERNAL_ERROR)
    await act(async () => {})
    expect(document.activeElement).toBe(opener)

    // when the lookup lands after the list
    await lookup.release(json({ items: [zoe], total: 1 }))
    await act(async () => {})

    // then
    await waitForFocus(
      within(teacherRows()[0]).getByRole('button', {
        name: en.adminTeachers.actions.reactivate,
      }),
    )
  })

  test.each(['reactivate', 'resetLink'] as const)(
    '[web-admin-teachers/R4-S24] An earlier successful Reactivate moves no focus while a later %s runs',
    async (second) => {
      // given Anna's "Reactivate", then Bob's press while hers is held
      const anna = heldAnswer()
      const bob = heldAnswer()
      const bobRow = teacher({
        id: '11',
        name: 'Bob Brown',
        email: 'bob@example.com',
        active: second !== 'reactivate',
      })
      const state = world([teacher({ active: false }), bobRow], {
        [REACTIVATE]: () => anna.answer,
        [BOB_RESET]: () => bob.answer,
        'POST admin/teachers/11/reactivate': () => bob.answer,
      })
      open()
      await pressFocused('Anna Smith', 'reactivate')
      await pressFocused('Bob Brown', second)
      loseFocus()

      // when hers succeeds and the list reloads
      state.teachers = [teacher(), bobRow]
      await anna.release(new Response(null, { status: 204 }))
      await settledAfter(2)

      // then
      const row = await rowOf('Anna Smith')
      expect(rowButton(row, 'resetLink')).toBeTruthy()
      expect(document.activeElement).toBe(document.body)
    },
  )
})

describe('[web-admin-teachers/R4-S25] Focus after a link press on a deactivated account', () => {
  const deactivated = () => problem(409, 'TARGET_ACCOUNT_DEACTIVATED')

  test.each(lostRuns)(
    '[web-admin-teachers/R4-S25] Focus lost on %s goes to her Reactivate',
    async (lost) => {
      // given
      const held = heldRowAction()
      open()
      await pressFocused('Anna Smith', 'resetLink')
      loseTo(lost)

      // when the reload shows her deactivated
      held.teachers = [teacher({ active: false }), BOB()]
      await held.release(deactivated())
      await settledAfter(2)

      // then
      expect(alertInRowOf('Anna Smith').textContent).toBe(
        en.errors.TARGET_ACCOUNT_DEACTIVATED,
      )
      const row = await rowOf('Anna Smith')
      await waitForFocus(rowButton(row, 'reactivate'))
    },
  )

  test('[web-admin-teachers/R4-S25] Focus the admin moved is kept', async () => {
    // given
    const held = heldRowAction()
    open()
    await pressFocused('Anna Smith', 'resetLink')
    searchBox().focus()

    // when
    held.teachers = [teacher({ active: false }), BOB()]
    await held.release(deactivated())
    await settledAfter(2)

    // then
    expect(document.activeElement).toBe(searchBox())
  })

  test('[web-admin-teachers/R4-S25] A failed reload leaves focus on the link button', async () => {
    // given
    const held = heldRowAction()
    open()
    const button = await pressFocused('Anna Smith', 'resetLink')
    loseTo('body')

    // when
    held.list = () => problem(500, 'INTERNAL_ERROR')
    await held.release(deactivated())
    await screen.findByRole('button', { name: en.ui.tryAgain })

    // then
    await waitForFocus(button)
  })

  test.each(['body', 'button'] as const)(
    '[web-admin-teachers/R4-S25] The reload no longer holds her row, focus on %s goes to Add teacher',
    async (lost) => {
      // given
      const held = heldRowAction()
      open()
      await pressFocused('Anna Smith', 'resetLink')
      loseTo(lost)

      // when
      held.teachers = [BOB()]
      await held.release(deactivated())
      await settledAfter(2)

      // then
      await waitForFocus(await addButton())
    },
  )

  test('[web-admin-teachers/R4-S25] A reload that shows her active ends the move to Reactivate', async () => {
    // given the answer, and a reload that still shows her active
    const held = heldRowAction()
    open()
    const button = await pressFocused('Anna Smith', 'resetLink')
    loseTo('body')
    await held.release(deactivated())
    await settledAfter(2)
    await waitForFocus(button)

    // when a later load shows her deactivated, with focus lost
    held.teachers = [teacher({ active: false }), BOB()]
    type('Anna')
    enter()
    loseFocus()
    await waitFor(() => expect(screen.queryByText('Bob Brown')).not.toBeNull())
    await settledAfter(3)

    // then
    const row = await rowOf('Anna Smith')
    expect(rowButton(row, 'reactivate')).toBeTruthy()
    expect(document.activeElement).toBe(document.body)
  })
})

describe('[web-admin-teachers/R4-S26] Focus after an action on a teacher who is gone', () => {
  const ACTIONS = ['resetLink', 'reactivate', 'deactivate'] as const

  // Presses Anna's action, by focus on the button, and waits for its held request.
  async function start(key: (typeof ACTIONS)[number]) {
    const held = heldRowAction({ active: key !== 'reactivate' })
    open()
    if (key === 'deactivate') {
      const row = await rowOf('Anna Smith')
      deactivateButton(row).focus()
      await confirmDeactivation(row)
    } else {
      await pressFocused('Anna Smith', key)
      loseTo('body')
    }
    return held
  }

  const notFound = () => problem(404, 'NOT_FOUND')

  test.each(ACTIONS)(
    '[web-admin-teachers/R4-S26] %s: focus goes to Add teacher',
    async (key) => {
      // given
      const held = await start(key)

      // when
      held.teachers = [BOB()]
      await held.release(notFound())
      await settledAfter(2)

      // then
      expectAboveList(en.errors.NOT_FOUND)
      await waitForFocus(await addButton())
    },
  )

  test.each(ACTIONS)(
    '[web-admin-teachers/R4-S26] %s: focus the admin moved is kept',
    async (key) => {
      // given a reload held after the answer
      const held = await start(key)
      const list = heldAnswer()
      held.list = () => list.answer
      await held.release(notFound())
      searchBox().focus()

      // when
      await list.release(jsonPage([BOB()]))
      await act(async () => {})

      // then
      expect(screen.queryByText('Anna Smith')).toBeNull()
      expect(document.activeElement).toBe(searchBox())
    },
  )

  test.each(ACTIONS)(
    '[web-admin-teachers/R4-S26] %s: a failed reload keeps her row and focus on the button',
    async (key) => {
      // given
      const held = await start(key)

      // when
      held.list = () => problem(500, 'INTERNAL_ERROR')
      await held.release(notFound())
      await screen.findByRole('button', { name: en.ui.tryAgain })
      await act(async () => {})

      // then
      const row = await rowOf('Anna Smith')
      await waitForFocus(
        key === 'deactivate' ? deactivateButton(row) : rowButton(row, key),
      )
    },
  )
})

describe('[web-admin-teachers/R4-S27] Focus after a reactivation whose reload fails', () => {
  test.each(['body', 'main', 'moved'] as const)(
    '[web-admin-teachers/R4-S27] Focus lost or moved: %s',
    async (run) => {
      // given
      const held = heldRowAction({ active: false })
      open()
      const button = await pressFocused('Anna Smith', 'reactivate')
      if (run === 'moved') searchBox().focus()
      else loseTo(run)

      // when the answer is 204 and the reload fails
      held.list = () => problem(500, 'INTERNAL_ERROR')
      await held.release(new Response(null, { status: 204 }))
      await screen.findByRole('button', { name: en.ui.tryAgain })
      await act(async () => {})

      // then her row still offers Reactivate and shows no message
      expect(teacherRowFor('Anna Smith').nextElementSibling).not.toBe(
        screen.getByRole('alert').closest('tr'),
      )
      expect(screen.getAllByRole('alert')).toHaveLength(1)
      await waitForFocus(run === 'moved' ? searchBox() : button)
    },
  )
})

describe('[web-admin-teachers/R4-S28] Back and Forward from a held deactivation that fails', () => {
  test.each(['lost', 'moved'])(
    '[web-admin-teachers/R4-S28] Focus %s',
    async (run) => {
      // given a held deactivation, Back to a view without her and Forward
      const gate = heldAnswer()
      listBackend(searchable(people(45)), {
        'POST admin/teachers/120/deactivate': () => gate.answer,
      })
      openAt(['/admin', '/admin?page=2'])
      await confirmDeactivation(await rowOf('Person 21'))
      await go(-1)
      await screen.findByText('Person 01')
      await go(1)
      await screen.findByText('Person 21')
      await act(async () => {})
      loseFocus()
      if (run === 'moved') searchBox().focus()

      // when it fails and the dialog closes
      await gate.release(problem(500, 'INTERNAL_ERROR'))
      await act(async () => {})

      // then
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(alertInRowOf('Person 21').textContent).toBe(
        en.errors.INTERNAL_ERROR,
      )
      const row = await rowOf('Person 21')
      await waitForFocus(run === 'moved' ? searchBox() : deactivateButton(row))
    },
  )
})

describe('[web-admin-teachers/R4-S31] Focus after a failure whose row left the view', () => {
  // Person 21 (page 2) with a held "Reactivate" or link request; the list of page 1 can be held.
  async function pressPerson(key: 'reactivate' | 'resetLink') {
    const gate = heldAnswer()
    const all = people(45)
    all[20] = { ...all[20], active: key !== 'reactivate' }
    const backend = slowListBackend(all, '0', {
      'POST admin/teachers/120/reactivate': () => gate.answer,
      'POST admin/users/120/reset-link': () => gate.answer,
    })
    openAt(['/admin', '/admin?page=2'])
    await screen.findByText('Person 21')
    const button = await pressFocused('Person 21', key)
    return { gate, backend, button }
  }

  const RUNS = (['reactivate', 'resetLink'] as const).flatMap((key) =>
    (['500', '403'] as const).map((status) => [key, status] as const),
  )
  const failure = (status: '500' | '403') =>
    status === '403'
      ? problem(403, 'FORBIDDEN')
      : problem(500, 'INTERNAL_ERROR')

  test.each(RUNS)(
    '[web-admin-teachers/R4-S31] %s answered %s after Back: focus goes to Add teacher',
    async (key, status) => {
      // given Back to a view without her
      const { gate } = await pressPerson(key)
      await leaveView('back')
      loseFocus()

      // when
      await gate.release(failure(status))
      await act(async () => {})

      // then
      await waitForFocus(await addButton())
    },
  )

  test.each(RUNS)(
    '[web-admin-teachers/R4-S31] %s answered %s before the list of Back: focus goes to Add teacher',
    async (key, status) => {
      // given Back whose list is still on its way, focus on the pressed button
      const { gate, backend, button } = await pressPerson(key)
      backend.hold()
      await go(-1)
      await waitFor(() => expect(backend.waiting()).toBe(1))

      // when the answer comes first, then the list without her
      await gate.release(failure(status))
      await waitForFocus(button)
      await backend.releaseLists()
      await screen.findByText('Person 01')
      await act(async () => {})
      await backend.releaseLists()

      // then
      await waitForFocus(await addButton())
    },
  )

  // Back from page 2 to a page 1 whose list is held until `fail`, which answers 500.
  async function pressThenHoldFailingList(key: 'reactivate' | 'resetLink') {
    const gate = heldAnswer()
    const all = people(45)
    all[20] = { ...all[20], active: key !== 'reactivate' }
    const list = searchable(all)
    const waiting: Array<() => void> = []
    const failing = { page: undefined as string | undefined }
    listBackend(
      (params) =>
        params.get('page') === failing.page
          ? new Promise<Response>((resolve) => {
              waiting.push(() => resolve(problem(500, 'INTERNAL_ERROR')))
            })
          : list(params),
      {
        'POST admin/teachers/120/reactivate': () => gate.answer,
        'POST admin/users/120/reset-link': () => gate.answer,
        'POST admin/users/121/reset-link': () => problem(500, 'INTERNAL_ERROR'),
      },
    )
    openAt(['/admin', '/admin?page=2'])
    await screen.findByText('Person 21')
    return {
      gate,
      failing,
      waiting: () => waiting.length,
      fail: () =>
        act(async () => {
          waiting.splice(0).forEach((release) => release())
        }),
    }
  }

  test.each(RUNS)(
    '[web-admin-teachers/R4-S31] %s answered %s before the list of Back, list answered 500: focus goes to Add teacher',
    async (key, status) => {
      // given Back whose list is still on its way, focus on the pressed button
      const run = await pressThenHoldFailingList(key)
      const button = await pressFocused('Person 21', key)
      run.failing.page = '0'
      await go(-1)
      await waitFor(() => expect(run.waiting()).toBe(1))
      await run.gate.release(failure(status))
      await waitForFocus(button)

      // when the list fails too
      await run.fail()
      await act(async () => {})

      // then
      expect(screen.queryByText('Person 21')).toBeNull()
      await waitForFocus(await addButton())
    },
  )

  test('[web-admin-teachers/R4-S31] The pressed Try again keeps focus when both fail', async () => {
    // given page 2 with its rows kept after a failed reload, and so a "Try again"
    const run = await pressThenHoldFailingList('resetLink')
    run.failing.page = '1'
    fireEvent.click(rowButton(await rowOf('Person 22'), 'resetLink'))
    await waitFor(() => expect(run.waiting()).toBe(1))
    await run.fail()
    await pressFocused('Person 21', 'resetLink')
    const retry = screen.getByRole('button', { name: en.ui.tryAgain })
    retry.focus()
    fireEvent.click(retry)
    await waitFor(() => expect(run.waiting()).toBe(1))
    run.failing.page = '0'
    await go(-1)
    await waitFor(() => expect(run.waiting()).toBe(2))
    loseFocus()

    // when the request fails, and then every list
    await run.gate.release(failure('500'))
    await waitFor(() => expect(run.waiting()).toBe(3))
    await run.fail()
    await act(async () => {})

    // then
    expect(screen.queryByText('Person 21')).toBeNull()
    await waitForFocus(screen.getByRole('button', { name: en.ui.tryAgain }))
  })

  test.each(RUNS)(
    '[web-admin-teachers/R4-S31] %s answered %s: focus in the search field stays',
    async (key, status) => {
      // given
      const { gate } = await pressPerson(key)
      await leaveView('back')
      searchBox().focus()

      // when
      await gate.release(failure(status))
      await act(async () => {})

      // then
      expect(screen.getByRole('alert')).toBeTruthy()
      expect(document.activeElement).toBe(searchBox())
    },
  )
})

test.each(['lost', 'moved'])(
  '[web-admin-teachers/R8-S21] A link answering Send again takes the focus left on the page area (%s)',
  async (run) => {
    // given a held Send again with focus on <main>
    const { gate } = await holdResend(() => json({ link: ANNA_LINK }, 201))
    loseTo('main')
    if (run === 'moved') searchBox().focus()

    // when
    await act(async () => gate.release())

    // then
    const field = await screen.findByDisplayValue(ANNA_LINK)
    await act(async () => {})
    await waitForFocus(run === 'moved' ? searchBox() : field)
  },
)

test("[web-admin-teachers/R8-S20] Try again of a teacher's notice waits for her row's request", async () => {
  // given a resend error with Try again
  const state = mailWorld()
  await openWithNotice()
  state.reset = () => problem(500, 'INTERNAL_ERROR')
  fireEvent.click(sendAgainButton())
  const retry = await within(noticeBox()).findByRole<HTMLButtonElement>(
    'button',
    { name: en.ui.tryAgain },
  )
  await waitFor(() => expect(retry.disabled).toBe(false))

  // when a request of her link button is held
  const gate = heldAnswer()
  state.reset = () => gate.answer
  fireEvent.click(rowButton(await rowOf('Anna Smith'), 'resetLink'))

  // then Try again is natively disabled, has no busy state and sends nothing
  expect(retry.disabled).toBe(true)
  expect(retry.getAttribute('aria-busy')).toBeNull()
  expect(retry.getAttribute('aria-disabled')).toBeNull()
  const sent = actionCalls(RESET).length
  fireEvent.click(retry)
  expect(actionCalls(RESET)).toHaveLength(sent)

  // and is enabled again when that request fails
  await gate.release(problem(500, 'INTERNAL_ERROR'))
  await waitFor(() => expect(retry.disabled).toBe(false))

  // and during its own retry it stays aria-disabled, not disabled, with focus
  const own = heldAnswer()
  state.reset = () => own.answer
  retry.focus()
  fireEvent.click(retry)
  await act(async () => {})
  expect(retry.getAttribute('aria-disabled')).toBe('true')
  expect(retry.disabled).toBe(false)
  expect(document.activeElement).toBe(retry)
  await own.release(problem(500, 'INTERNAL_ERROR'))
})
