import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import i18n from '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import buttonStyles from '../ui/Button.module.css'
import { expectLanguageRetry, languageRequests } from '../test-language-retry'
import { setWide } from '../test-viewport'
import { dropFocus, waitForFocus } from '../test-focus'
import { emptyStatuses, statusTexts } from '../test-status'
import { unanswered } from '../test-unanswered'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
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

function problem(status: number, code: string, errors?: unknown[]) {
  return new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

const teacher = {
  id: '1',
  name: 'Anna Smith',
  email: 'anna@example.com',
  role: 'TEACHER',
  timeZone: 'UTC',
}

function course(over: Record<string, unknown> = {}) {
  return {
    id: '100',
    title: 'English B1',
    instructionLanguage: 'en',
    targetLanguage: null,
    ...over,
  }
}

type Route = (init: RequestInit) => Response | Promise<Response>

const contentLanguages = [
  { code: 'de', content: false },
  { code: 'en', content: true },
  { code: 'ru', content: true },
]

// Answers by "METHOD path" (a PATCH on a course is "PATCH teacher/courses/<id>").
function backend(routes: Record<string, Route> = {}) {
  fetchMock.mockImplementation((url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${String(url).replace('/api/', '').split('?')[0]}`
    if (routes[key]) {
      return Promise.resolve(routes[key](init))
    }
    if (key === 'GET me') {
      return Promise.resolve(json(teacher))
    }
    if (key === 'GET languages') {
      return Promise.resolve(json(contentLanguages))
    }
    if (key === 'GET teacher/courses') {
      return Promise.resolve(jsonPage([course()]))
    }
    return Promise.resolve(problem(500, 'INTERNAL_ERROR'))
  })
}

function calls(method: string, path: string) {
  return fetchMock.mock.calls.filter(
    (call: unknown[]) =>
      String(call[0]).split('?')[0] === `/api/${path}` &&
      ((call[1] as RequestInit | undefined)?.method ?? 'GET') === method,
  )
}

function bodyOf(call: unknown[]) {
  return JSON.parse((call[1] as RequestInit).body as string) as unknown
}

function open() {
  window.history.replaceState(null, '', '/teacher')
  return render(
    <MemoryRouter initialEntries={['/teacher']}>
      <App />
    </MemoryRouter>,
  )
}

async function addButton() {
  return screen.findByRole<HTMLButtonElement>('button', {
    name: en.courses.add,
  })
}

async function openCreate() {
  fireEvent.click(await addButton())
  const dialog = await screen.findByRole('dialog')
  await within(dialog).findAllByRole('option', { name: 'Russian' })
  return dialog
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

function submitCreate() {
  fireEvent.click(
    screen.getByRole('button', { name: en.courses.create.submit }),
  )
}

function titleField() {
  return screen.getByLabelText<HTMLInputElement>(en.courses.create.titleLabel)
}

function rows() {
  const table = screen.getByRole('table', { name: en.courses.tableLabel })
  return within(table).getAllByRole('row').slice(1)
}

function rowTitles() {
  return rows().map((row) => within(row).getAllByRole('cell')[0].textContent)
}

async function rowTitlesLoaded() {
  await screen.findByRole('table', { name: en.courses.tableLabel })
  return rowTitles()
}

function held() {
  let release: (response: Response) => void = () => undefined
  const response = new Promise<Response>((resolve) => {
    release = resolve
  })
  return { response, release }
}

test('[web-content-structure/R1-S1] Each course is shown with its title and language', async () => {
  setWide(true)
  backend({
    'GET teacher/courses': () =>
      jsonPage([
        course(),
        course({
          id: '101',
          title: 'Russian for beginners',
          targetLanguage: 'ru',
        }),
      ]),
  })
  open()

  const table = await screen.findByRole('table', {
    name: en.courses.tableLabel,
  })
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(
    screen.getByRole('heading', { level: 1, name: en.courses.tableLabel }),
  ).toBeTruthy()
  expect(await addButton()).toBeTruthy()
  expect(
    within(table)
      .getAllByRole('columnheader')
      .map((header) => header.textContent),
  ).toEqual([
    en.courses.columns.title,
    en.courses.columns.language,
    en.courses.columns.actions,
  ])
  const [first, second] = rows()
  expect(within(first).getAllByRole('cell')[0].textContent).toBe('English B1')
  expect(
    within(first)
      .getByRole('link', { name: 'English B1' })
      .getAttribute('href'),
  ).toBe('/teacher/courses/100')
  expect(
    within(second)
      .getByRole('link', { name: 'Russian for beginners' })
      .getAttribute('href'),
  ).toBe('/teacher/courses/101')
  expect(within(first).getAllByRole('cell')[1].textContent).toBe('English')
  expect(within(second).getAllByRole('cell')[1].textContent).toBe(
    'EnglishTarget language: Russian',
  )
  expect(
    within(first).getByRole('button', { name: 'Rename: English B1' }),
  ).toBeTruthy()
  expect(
    within(second).getByRole('button', {
      name: 'Rename: Russian for beginners',
    }),
  ).toBeTruthy()
  expect(
    screen
      .getByRole('link', { name: en.rail.courses })
      .getAttribute('aria-current'),
  ).toBe('page')
})

test('[web-content-structure/R5-S1] A course title opens the course page', async () => {
  setWide(true)
  backend({
    'GET teacher/courses/100': () => json(course()),
    'GET teacher/courses/100/lessons': () => json([]),
  })
  open()

  const link = await screen.findByRole('link', { name: 'English B1' })
  fireEvent.click(link)

  const heading = await screen.findByRole('heading', {
    level: 1,
    name: 'English B1',
  })
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  await waitFor(() => expect(document.activeElement).toBe(heading))
  expect(
    await screen.findByRole('button', { name: en.lessons.add }),
  ).toBeTruthy()
  expect(
    screen
      .getByRole('link', { name: en.rail.courses })
      .getAttribute('aria-current'),
  ).toBe('page')
})

test('[web-content-structure/R1-S3] No courses yet', async () => {
  backend({ 'GET teacher/courses': () => jsonPage([]) })
  open()

  expect(await screen.findByText(en.courses.empty)).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.getAllByRole('button', { name: en.courses.add })).toHaveLength(
    1,
  )
})

test('[web-content-structure/R1-S4] The courses are loaded page by page until the total, in the order received; a response that is not a page is a failed load', async () => {
  // given two courses that arrive on two pages
  const pages = [
    course({ id: '1', title: 'Zulu' }),
    course({ id: '2', title: 'Alpha' }),
  ]
  let next = 0
  backend({
    'GET teacher/courses': () => json({ items: [pages[next++]], total: 2 }),
  })
  const view = open()

  // then both are asked for and shown as received
  expect(await rowTitlesLoaded()).toEqual(['Zulu', 'Alpha'])
  expect(
    fetchMock.mock.calls
      .map((call: unknown[]) => String(call[0]))
      .filter((url) => url.includes('teacher/courses')),
  ).toEqual([
    '/api/teacher/courses?page=0&size=100',
    '/api/teacher/courses?page=1&size=100',
  ])
  view.unmount()

  // given an answer that is not {items, total}
  backend({ 'GET teacher/courses': () => json([course()]) })
  open()

  // then
  expect((await screen.findByRole('alert')).textContent).toContain(
    en.courses.loadFailed,
  )
  expect(screen.queryByRole('table')).toBeNull()
})

test('[web-content-structure/R1-S4] Loading and a failed load', async () => {
  const list = held()
  backend({ 'GET teacher/courses': () => list.response })
  const view = open()

  expect(await screen.findByText(en.ui.loading)).toBeTruthy()
  expect(await addButton()).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
  list.release(jsonPage([course()]))
  await rowTitlesLoaded()
  view.unmount()
  fetchMock.mockReset()

  let failing = true
  backend({
    'GET teacher/courses': () =>
      failing ? problem(500, 'INTERNAL_ERROR') : jsonPage([course()]),
  })
  open()
  expect((await screen.findByRole('alert')).textContent).toContain(
    en.courses.loadFailed,
  )
  expect(await addButton()).toBeTruthy()
  failing = false
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  expect(await rowTitlesLoaded()).toEqual(['English B1'])
  cleanup()
  fetchMock.mockReset()

  // a retry is pending, fails again, then succeeds
  const retries = [held(), held()]
  let lists = 0
  backend({
    'GET teacher/courses': () =>
      lists++ === 0
        ? problem(500, 'INTERNAL_ERROR')
        : retries[lists - 2].response,
  })
  const again = open()
  const retry = await screen.findByRole<HTMLButtonElement>('button', {
    name: en.ui.tryAgain,
  })
  for (const [index, pending] of retries.entries()) {
    retry.focus()
    fireEvent.click(retry)
    await waitFor(() =>
      expect(retry.getAttribute('aria-disabled')).toBe('true'),
    )
    expect(retry.disabled).toBe(false)
    expect(screen.getByRole('alert').textContent).toContain(
      en.courses.loadFailed,
    )
    expect(screen.queryByText(en.ui.loading)).toBeNull()
    fireEvent.click(retry)
    expect(lists).toBe(index + 2)
    expect(document.activeElement).toBe(retry)
    if (index === 0) {
      pending.release(problem(500, 'INTERNAL_ERROR'))
      await waitFor(() =>
        expect(retry.getAttribute('aria-disabled')).toBeNull(),
      )
      expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBe(retry)
      expect(screen.getByRole('alert')).toBeTruthy()
      expect(document.activeElement).toBe(retry)
    } else {
      pending.release(jsonPage([course()]))
    }
  }
  await rowTitlesLoaded()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
  again.unmount()
  fetchMock.mockReset()

  // focus moved while the retry is pending stays where it is
  const last = held()
  let count = 0
  backend({
    'GET teacher/courses': () =>
      count++ === 0 ? problem(500, 'INTERNAL_ERROR') : last.response,
  })
  open()
  const pressed = await screen.findByRole('button', { name: en.ui.tryAgain })
  pressed.focus()
  fireEvent.click(pressed)
  const add = await addButton()
  add.focus()
  last.release(jsonPage([course()]))
  await rowTitlesLoaded()
  expect(document.activeElement).toBe(add)
})

test('[web-content-structure/R1-S5] The session ends during a request', async () => {
  backend({ 'GET teacher/courses': () => problem(401, 'UNAUTHENTICATED') })
  open()
  expect(
    await screen.findByRole('heading', { name: en.login.title }),
  ).toBeTruthy()

  cleanup()
  fetchMock.mockReset()
  backend({ 'POST teacher/courses': () => problem(401, 'UNAUTHENTICATED') })
  open()
  await openCreate()
  type(en.courses.create.titleLabel, 'Reading club')
  type(en.courses.create.language, 'en')
  submitCreate()
  expect(
    await screen.findByRole('heading', { name: en.login.title }),
  ).toBeTruthy()

  cleanup()
  fetchMock.mockReset()
  backend({
    'PATCH teacher/courses/100': () => problem(401, 'UNAUTHENTICATED'),
  })
  open()
  fireEvent.click(
    await screen.findByRole('button', { name: 'Rename: English B1' }),
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Rename' }))
  expect(
    await screen.findByRole('heading', { name: en.login.title }),
  ).toBeTruthy()
})

test('[web-content-structure/R1-S8] A failed re-read of an empty list shows no empty text', async () => {
  // given the empty state is shown, and the next list request fails
  let list: Route = () => jsonPage([])
  backend({ 'GET teacher/courses': (init) => list(init) })
  open()
  await screen.findByText(en.courses.empty)
  list = () => problem(500, 'INTERNAL_ERROR')

  try {
    // when the UI language changes, which reads the list again
    await act(() => i18n.changeLanguage('ru'))

    // then
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Не удалось загрузить курсы.',
    )
    expect(screen.getByRole('button', { name: ru.ui.tryAgain })).toBeTruthy()
    expect(screen.queryByText(en.courses.empty)).toBeNull()
    expect(screen.queryByText(ru.courses.empty)).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()

    // and "Try again" answered with an empty page brings the empty text back
    list = () => jsonPage([])
    fireEvent.click(screen.getByRole('button', { name: ru.ui.tryAgain }))
    expect(
      await screen.findByText(
        'Курсов пока нет. Добавьте первый курс кнопкой выше.',
      ),
    ).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  } finally {
    await act(() => i18n.changeLanguage('en'))
  }
})

test('[web-content-structure/R2-S1] The dialog offers only content languages', async () => {
  backend()
  open()
  const dialog = await openCreate()

  expect(within(dialog).getByText(en.courses.create.title)).toBeTruthy()
  expect(document.activeElement).toBe(titleField())
  const instruction = within(dialog).getByLabelText<HTMLSelectElement>(
    en.courses.create.language,
  )
  expect(instruction.value).toBe('')
  const names = (select: HTMLElement) =>
    within(select)
      .getAllByRole('option')
      .filter((option) => !(option as HTMLOptionElement).hidden)
      .map((option) => option.textContent)
  expect(names(instruction)).toEqual(['English', 'Russian'])
  const target = within(dialog).getByLabelText<HTMLSelectElement>(
    en.courses.create.targetLanguage,
  )
  expect(target.value).toBe('')
  expect(names(target)).toEqual(['None', 'English', 'Russian'])
  const hint = within(dialog).getByText(en.courses.create.languageHint)
  for (const select of [instruction, target]) {
    expect(select.getAttribute('aria-describedby')).toContain(hint.id)
  }
  const submit = within(dialog).getByRole('button', {
    name: en.courses.create.submit,
  })
  expect(submit.querySelector('svg')).toBeNull()
  expect(
    within(dialog).getByRole('button', { name: en.courses.create.cancel }),
  ).toBeTruthy()
})

test('[web-content-structure/R2-S2] A course is created without a target language', async () => {
  backend({
    'POST teacher/courses': () =>
      json(course({ id: '102', title: 'Reading club' }), 201),
  })
  open()
  await rowTitlesLoaded()
  const add = await addButton()
  await openCreate()
  type(en.courses.create.titleLabel, 'Reading club')
  type(en.courses.create.language, 'en')
  submitCreate()

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(bodyOf(calls('POST', 'teacher/courses')[0])).toEqual({
    title: 'Reading club',
    instructionLanguage: 'en',
    targetLanguage: null,
  })
  expect(rowTitles()).toEqual(['Reading club', 'English B1'])
  expect(calls('GET', 'teacher/courses')).toHaveLength(1)
  expect(statusTexts()).toEqual(['Course “Reading club” added.'])
  await waitForFocus(add)
  expect(document.activeElement).toBe(add)
})

test('A course created before the first list answers is not overwritten by the late answer', async () => {
  const first = held()
  let lists = 0
  backend({
    'GET teacher/courses': () =>
      ++lists === 1
        ? first.response
        : jsonPage([course({ id: '102', title: 'Reading club' }), course()]),
    'POST teacher/courses': () =>
      json(course({ id: '102', title: 'Reading club' }), 201),
  })
  open()
  await openCreate()
  type(en.courses.create.titleLabel, 'Reading club')
  type(en.courses.create.language, 'en')
  submitCreate()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  first.release(jsonPage([course()]))

  await waitFor(() =>
    expect(rowTitles()).toEqual(['Reading club', 'English B1']),
  )
  expect(statusTexts()).toEqual(['Course “Reading club” added.'])
})

test('A course created after a failed first load reloads the list instead of showing one row', async () => {
  let lists = 0
  backend({
    'GET teacher/courses': () =>
      ++lists === 1
        ? problem(500, 'INTERNAL_ERROR')
        : jsonPage([course({ id: '102', title: 'Reading club' }), course()]),
    'POST teacher/courses': () =>
      json(course({ id: '102', title: 'Reading club' }), 201),
  })
  open()
  expect((await screen.findByRole('alert')).textContent).toContain(
    en.courses.loadFailed,
  )
  await openCreate()
  type(en.courses.create.titleLabel, 'Reading club')
  type(en.courses.create.language, 'en')
  submitCreate()

  await waitFor(() =>
    expect(rowTitles()).toEqual(['Reading club', 'English B1']),
  )
  expect(screen.queryByText(en.courses.loadFailed)).toBeNull()
})

test('[web-content-structure/R2-S3] A course is created with a target language', async () => {
  backend({
    'POST teacher/courses': () =>
      json(
        course({
          id: '102',
          title: 'Russian for beginners',
          targetLanguage: 'ru',
        }),
        201,
      ),
  })
  open()
  await openCreate()
  type(en.courses.create.titleLabel, 'Russian for beginners')
  type(en.courses.create.language, 'en')
  type(en.courses.create.targetLanguage, 'ru')
  submitCreate()

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(bodyOf(calls('POST', 'teacher/courses')[0])).toMatchObject({
    instructionLanguage: 'en',
    targetLanguage: 'ru',
  })
  expect(within(rows()[0]).getAllByRole('cell')[1].textContent).toBe(
    'EnglishTarget language: Russian',
  )
})

test('[web-content-structure/R2-S4] Missing fields are reported by the backend under their fields', async () => {
  backend({
    'POST teacher/courses': () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'title', code: 'REQUIRED' },
        { field: 'instructionLanguage', code: 'REQUIRED' },
      ]),
  })
  open()
  const dialog = await openCreate()
  submitCreate()

  expect(await within(dialog).findByText(en.fieldErrors.REQUIRED)).toBeTruthy()
  expect(
    within(dialog).getByText(en.courses.errors.languageRequired),
  ).toBeTruthy()
  expect(calls('POST', 'teacher/courses')).toHaveLength(1)
  const language = within(dialog).getByLabelText(en.courses.create.language)
  expect(titleField().getAttribute('aria-invalid')).toBe('true')
  expect(language.getAttribute('aria-invalid')).toBe('true')
  expect(language.getAttribute('aria-describedby')).toContain(
    within(dialog).getByText(en.courses.errors.languageRequired).id,
  )
  expect(within(dialog).queryByRole('alert')).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(titleField()))
})

test('[web-content-structure/R2-S5] A title the teacher already uses', async () => {
  backend({
    'POST teacher/courses': () =>
      problem(409, 'TITLE_TAKEN', [{ field: 'title', code: 'TITLE_TAKEN' }]),
  })
  open()
  const dialog = await openCreate()
  type(en.courses.create.titleLabel, 'English B1')
  type(en.courses.create.language, 'en')
  submitCreate()

  expect(
    await within(dialog).findByText(en.courses.errors.titleTaken),
  ).toBeTruthy()
  expect(titleField().getAttribute('aria-invalid')).toBe('true')
  await waitFor(() => expect(document.activeElement).toBe(titleField()))
  expect(titleField().value).toBe('English B1')
  expect(
    within(dialog).getByLabelText<HTMLSelectElement>(en.courses.create.language)
      .value,
  ).toBe('en')
  expect(within(dialog).queryByRole('alert')).toBeNull()
})

test.each(['instructionLanguage', 'targetLanguage'])(
  '[web-content-structure/R2-S6] A language the backend rejects is shown on the language field (%s)',
  async (field) => {
    backend({
      'POST teacher/courses': () =>
        problem(400, 'VALIDATION_FAILED', [
          { field, code: 'UNSUPPORTED_COURSE_LANGUAGE' },
        ]),
    })
    open()
    const dialog = await openCreate()
    type(en.courses.create.titleLabel, 'Reading club')
    type(en.courses.create.language, 'en')
    type(en.courses.create.targetLanguage, 'ru')
    submitCreate()

    expect(
      await within(dialog).findByText(en.courses.errors.languageUnsupported),
    ).toBeTruthy()
    const label =
      field === 'instructionLanguage'
        ? en.courses.create.language
        : en.courses.create.targetLanguage
    const select = within(dialog).getByLabelText(label)
    expect(select.getAttribute('aria-invalid')).toBe('true')
    await waitFor(() => expect(document.activeElement).toBe(select))
    expect(within(dialog).queryByRole('alert')).toBeNull()
    expect(titleField().value).toBe('Reading club')
  },
)

test('[web-content-structure/R2-S7] The course limit is shown as a banner', async () => {
  const twenty = Array.from({ length: 20 }, (_, index) =>
    course({ id: String(index), title: `Course ${index + 1}` }),
  )
  backend({
    'GET teacher/courses': () => jsonPage(twenty),
    'POST teacher/courses': () => problem(409, 'COURSE_LIMIT_REACHED'),
  })
  open()
  await rowTitlesLoaded()
  const dialog = await openCreate()
  type(en.courses.create.titleLabel, 'Course 21')
  type(en.courses.create.language, 'en')
  const submit = screen.getByRole<HTMLButtonElement>('button', {
    name: en.courses.create.submit,
  })
  expect(submit.disabled).toBe(false)
  submitCreate()

  expect((await within(dialog).findByRole('alert')).textContent).toBe(
    en.errors.COURSE_LIMIT_REACHED,
  )
  expect(dialog.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(titleField().value).toBe('Course 21')
  expect(rows()).toHaveLength(20)
})

test('[web-content-structure/R2-S8] Another failure shows the generic banner', async () => {
  backend({ 'POST teacher/courses': () => problem(500, 'INTERNAL_ERROR') })
  open()
  const dialog = await openCreate()
  type(en.courses.create.titleLabel, 'Reading club')
  type(en.courses.create.language, 'en')
  submitCreate()

  expect((await within(dialog).findByRole('alert')).textContent).toBe(
    en.errors.INTERNAL_ERROR,
  )
  expect(dialog.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(titleField().value).toBe('Reading club')
})

test('[web-content-structure/R2-S9] The dialog is locked while the request runs', async () => {
  const create = held()
  backend({ 'POST teacher/courses': () => create.response })
  open()
  const dialog = await openCreate()
  type(en.courses.create.titleLabel, 'Reading club')
  type(en.courses.create.language, 'en')
  submitCreate()

  const submit = await within(dialog).findByRole<HTMLButtonElement>('button', {
    name: en.courses.create.submitting,
  })
  expect(submit.disabled).toBe(true)
  expect(submit.getAttribute('aria-busy')).toBe('true')
  expect(
    within(dialog).getByRole<HTMLButtonElement>('button', {
      name: en.courses.create.cancel,
    }).disabled,
  ).toBe(true)
  expect(
    within(dialog).getByRole<HTMLButtonElement>('button', {
      name: en.ui.closeDialog,
    }).disabled,
  ).toBe(true)
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  expect(screen.queryByRole('dialog')).toBeTruthy()
  create.release(json(course({ id: '102', title: 'Reading club' }), 201))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

test('[web-content-structure/R2-S10] The language list fails to load', async () => {
  let failing = true
  backend({
    'GET languages': () =>
      failing ? problem(500, 'INTERNAL_ERROR') : json(contentLanguages),
  })
  open()
  fireEvent.click(await addButton())
  const dialog = await screen.findByRole('dialog')

  expect(await within(dialog).findByText(en.languages.loadFailed)).toBeTruthy()
  expect(within(dialog).getAllByText(en.languages.loadFailed)).toHaveLength(1)
  expect(
    within(dialog).getAllByRole('button', { name: en.ui.tryAgain }),
  ).toHaveLength(1)
  expect(calls('GET', 'languages')).toHaveLength(1)
  expect(titleField().disabled).toBe(false)
  failing = false
  fireEvent.click(within(dialog).getByRole('button', { name: en.ui.tryAgain }))
  await within(dialog).findAllByRole('option', { name: 'Russian' })
  expect(calls('GET', 'languages')).toHaveLength(2)
  expect(
    within(dialog).getAllByRole('option', { name: 'Russian' }),
  ).toHaveLength(2)
})

test('[web-content-structure/R2-S11] Cancel and Escape close the dialog without a request', async () => {
  backend()
  open()
  await rowTitlesLoaded()
  const add = await addButton()

  for (const close of ['cancel', 'escape']) {
    const dialog = await openCreate()
    type(en.courses.create.titleLabel, 'Reading club')
    if (close === 'cancel') {
      fireEvent.click(
        within(dialog).getByRole('button', { name: en.courses.create.cancel }),
      )
    } else {
      fireEvent(dialog, new Event('cancel', { cancelable: true }))
    }
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitForFocus(add)
    expect(document.activeElement).toBe(add)
  }
  expect(calls('POST', 'teacher/courses')).toHaveLength(0)
  expect(rowTitles()).toEqual(['English B1'])
  await openCreate()
  expect(titleField().value).toBe('')
})

test.each([
  [[{ field: 'title', code: 'SOMETHING_NEW' }]],
  [[{ field: 'color', code: 'REQUIRED' }]],
])(
  '[web-content-structure/R2-S13] A field error the form cannot place shows the form-level banner',
  async (errors) => {
    backend({
      'POST teacher/courses': () => problem(400, 'VALIDATION_FAILED', errors),
    })
    open()
    const dialog = await openCreate()
    type(en.courses.create.titleLabel, 'Reading club')
    type(en.courses.create.language, 'en')
    submitCreate()

    expect((await within(dialog).findByRole('alert')).textContent).toBe(
      en.errors.VALIDATION_FAILED,
    )
    expect(dialog.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(titleField().value).toBe('Reading club')
  },
)

async function openRename(title = 'English B1') {
  const opener = await screen.findByRole<HTMLButtonElement>('button', {
    name: `Rename: ${title}`,
  })
  fireEvent.click(opener)
  return { dialog: await screen.findByRole('dialog'), opener }
}

function submitRename() {
  fireEvent.click(
    screen.getByRole('button', { name: en.courses.rename.submit }),
  )
}

test('[web-content-structure/R3-S1] The rename dialog starts with the current title', async () => {
  backend({
    'GET teacher/courses': () =>
      jsonPage([course({ id: '101', title: 'Reading club' }), course()]),
  })
  open()
  const { dialog } = await openRename()

  expect(within(dialog).getByText(en.courses.rename.title)).toBeTruthy()
  expect(titleField().value).toBe('English B1')
  expect(within(dialog).queryByLabelText(en.courses.create.language)).toBeNull()
  expect(within(dialog).getAllByRole('textbox')).toHaveLength(1)
  expect(
    within(dialog).getByRole('button', { name: en.courses.create.cancel }),
  ).toBeTruthy()
  expect(
    within(dialog).getByRole('button', { name: en.courses.rename.submit }),
  ).toBeTruthy()
  expect(document.activeElement).toBe(titleField())
})

test('[web-content-structure/R3-S2] A renamed course changes in place', async () => {
  backend({
    'GET teacher/courses': () =>
      jsonPage([course({ id: '101', title: 'Reading club' }), course()]),
    'PATCH teacher/courses/100': () => json(course({ title: 'English B2' })),
  })
  open()
  const { opener } = await openRename()
  type(en.courses.create.titleLabel, 'English B2')
  submitRename()

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  // The dialog leaves the DOM before its effect hands focus back to the opener.
  await waitFor(() => expect(document.activeElement).toBe(opener))
  expect(bodyOf(calls('PATCH', 'teacher/courses/100')[0])).toEqual({
    title: 'English B2',
  })
  expect(rowTitles()).toEqual(['Reading club', 'English B2'])
  expect(calls('GET', 'teacher/courses')).toHaveLength(1)
  expect(statusTexts()).toEqual(['Course renamed to “English B2”.'])
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Rename: English B2' }),
  )
  expect(opener.isConnected).toBe(true)
})

test('[web-content-structure/R3-S3] A title the teacher already uses', async () => {
  backend({
    'PATCH teacher/courses/100': () =>
      problem(409, 'TITLE_TAKEN', [{ field: 'title', code: 'TITLE_TAKEN' }]),
  })
  open()
  const { dialog } = await openRename()
  type(en.courses.create.titleLabel, 'Reading club')
  submitRename()

  expect(
    await within(dialog).findByText(en.courses.errors.titleTaken),
  ).toBeTruthy()
  expect(titleField().getAttribute('aria-invalid')).toBe('true')
  await waitFor(() => expect(document.activeElement).toBe(titleField()))
  expect(titleField().value).toBe('Reading club')
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(rowTitles()).toEqual(['English B1'])
})

test('[web-content-structure/R3-S5] Rename failures and the busy state', async () => {
  const patch = held()
  let first = true
  backend({
    'PATCH teacher/courses/100': () => {
      if (first) {
        first = false
        return patch.response
      }
      return problem(500, 'INTERNAL_ERROR')
    },
  })
  open()
  const { dialog } = await openRename()
  type(en.courses.create.titleLabel, 'English B2')
  submitRename()

  const submit = await within(dialog).findByRole<HTMLButtonElement>('button', {
    name: en.courses.rename.submitting,
  })
  expect(submit.disabled).toBe(true)
  expect(submit.getAttribute('aria-busy')).toBe('true')
  expect(
    within(dialog).getByRole<HTMLButtonElement>('button', {
      name: en.courses.create.cancel,
    }).disabled,
  ).toBe(true)
  expect(
    within(dialog).getByRole<HTMLButtonElement>('button', {
      name: en.ui.closeDialog,
    }).disabled,
  ).toBe(true)
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  expect(screen.queryByRole('dialog')).toBeTruthy()
  patch.release(problem(500, 'INTERNAL_ERROR'))

  expect((await within(dialog).findByRole('alert')).textContent).toBe(
    en.errors.INTERNAL_ERROR,
  )
  expect(titleField().value).toBe('English B2')
  expect(dialog.querySelector('[aria-invalid="true"]')).toBeNull()
})

test('[web-client/R51-S8] A form dialog keeps what was typed', async () => {
  for (const by of ['Enter', 'Save'] as const) {
    // given the rename dialog with a new title, and a save that is never answered
    backend({
      'PATCH teacher/courses/100': (init) => unanswered(init.signal),
    })
    const view = open()
    const { dialog } = await openRename()
    type(en.courses.create.titleLabel, 'English B2')
    const save = within(dialog).getByRole<HTMLButtonElement>('button', {
      name: en.courses.rename.submit,
    })
    const control = by === 'Enter' ? titleField() : save
    control.focus()
    vi.useFakeTimers()
    // jsdom sends no submit for the Enter key: the form's submit is what Enter does.
    if (by === 'Enter') fireEvent.submit(titleField().closest('form')!)
    else fireEvent.click(save)
    dropFocus()
    expect(document.activeElement, by).not.toBe(control)
    await act(() => vi.advanceTimersByTimeAsync(29_999))
    expect(within(dialog).queryByRole('alert'), by).toBeNull()
    expect(save.disabled, by).toBe(true)

    // when 30 seconds pass
    await act(() => vi.advanceTimersByTimeAsync(1))

    // then the dialog stays, with the typed title, enabled controls and the alert
    expect(screen.getByRole('dialog'), by).toBe(dialog)
    expect(titleField().value, by).toBe('English B2')
    expect(titleField().disabled, by).toBe(false)
    expect(save.disabled, by).toBe(false)
    for (const name of [en.courses.create.cancel, en.ui.closeDialog]) {
      expect(
        within(dialog).getByRole<HTMLButtonElement>('button', { name })
          .disabled,
        by,
      ).toBe(false)
    }
    const alert = within(dialog).getByRole('alert')
    expect(alert.textContent, by).toBe(en.errors.timeout)
    expect(
      alert.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING,
      by,
    ).toBeTruthy()
    expect(document.activeElement, by).toBe(control)
    vi.useRealTimers()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R3-S6] The status is replaced by the next action', async () => {
  backend({
    'POST teacher/courses': () =>
      json(course({ id: '102', title: 'Reading club' }), 201),
    'PATCH teacher/courses/100': () => json(course({ title: 'English B2' })),
  })
  open()
  await openCreate()
  type(en.courses.create.titleLabel, 'Reading club')
  type(en.courses.create.language, 'en')
  submitCreate()
  expect(await screen.findByText('Course “Reading club” added.')).toBeTruthy()

  await openRename()
  type(en.courses.create.titleLabel, 'English B2')
  submitRename()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(statusTexts()).toEqual(['Course renamed to “English B2”.'])
  expect(screen.queryByText('Course “Reading club” added.')).toBeNull()

  fireEvent.click(await addButton())
  await screen.findByRole('dialog')
  expect(statusTexts()).toEqual([])
})

test('A two-page course list shows every row', async () => {
  const requested: string[] = []
  fetchMock.mockImplementation((url: string) => {
    const [path, query = ''] = String(url).replace('/api/', '').split('?')
    if (path === 'me') {
      return Promise.resolve(json(teacher))
    }
    if (path === 'languages') {
      return Promise.resolve(json(contentLanguages))
    }
    if (path === 'teacher/courses') {
      const page = new URLSearchParams(query).get('page') ?? '0'
      requested.push(page)
      return Promise.resolve(
        page === '0'
          ? json({ items: [course()], total: 2 })
          : json({
              items: [course({ id: '101', title: 'English B2' })],
              total: 2,
            }),
      )
    }
    return Promise.resolve(problem(500, 'INTERNAL_ERROR'))
  })
  open()

  expect(await rowTitlesLoaded()).toEqual(['English B1', 'English B2'])
  expect(requested).toEqual(['0', '1'])
})

test('A bare-array course list answer shows the load-error state, not the empty state', async () => {
  backend({ 'GET teacher/courses': () => json([course()]) })
  open()

  expect(await screen.findByText(en.courses.loadFailed)).toBeTruthy()
  expect(screen.queryByText(en.courses.empty)).toBeNull()
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
})

test('[web-client/R31-S7] The Courses status is in the page before its message, also after a second rename', async () => {
  // given a page whose status region is empty
  backend({
    'POST teacher/courses': () =>
      json(course({ id: '102', title: 'Reading club' }), 201),
    'PATCH teacher/courses/100': () => json(course({ title: 'English B2' })),
  })
  open()
  await rowTitlesLoaded()
  const before = emptyStatuses()
  expect(before).toHaveLength(2)
  // The first is the live-session banner's region, which stands before the content.
  const [, region] = before

  // when a course is created
  await openCreate()
  type(en.courses.create.titleLabel, 'Reading club')
  type(en.courses.create.language, 'en')
  submitCreate()

  // then that element holds the message
  const added = await screen.findByText('Course “Reading club” added.')
  expect(added.closest('[role="status"]')).toBe(region)

  // when a course is renamed
  await openRename()
  type(en.courses.create.titleLabel, 'English B2')
  submitRename()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

  // then
  const renamed = 'Course renamed to “English B2”.'
  expect(screen.getByText(renamed).closest('[role="status"]')).toBe(region)

  // when "Rename" is pressed again, the element is empty while the dialog is open
  await openRename('English B2')
  expect(region.isConnected).toBe(true)
  expect(region.childNodes).toHaveLength(0)

  // and a rename with the same title puts the same text into it again
  submitRename()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(screen.getByText(renamed).closest('[role="status"]')).toBe(region)
  expect(region.textContent).toBe(renamed)
})

test.each([false, true])(
  '[web-admin-teachers/R2-S13] "Add course": the retry of the shared language list keeps the error while pending; the success goes to the instruction language (focus moved: %s)',
  async (moved) => {
    const requests = languageRequests(
      () => json(contentLanguages),
      () => problem(500, 'INTERNAL_ERROR'),
    )
    backend({ 'GET languages': requests.handler })
    open()
    fireEvent.click(await addButton())
    const dialog = await screen.findByRole('dialog')

    await expectLanguageRetry(requests, {
      scope: () => dialog,
      select: () => within(dialog).getByLabelText(en.courses.create.language),
      other: moved ? titleField : undefined,
    })
  },
)

const grammar = course({ id: 'c0', title: 'Grammar' })
const english = course({ id: 'c1', title: 'English B1' })
const reading = course({ id: 'c2', title: 'Reading club' })
const GONE = 'This course no longer exists. The list has been updated.'
const BODY =
  "The course and everything in it are deleted, including students' answers. Every student assigned to it loses access. This cannot be undone."

const impact = (id: string) => `GET teacher/courses/${id}/delete-impact`
const remove = (id: string) => `DELETE teacher/courses/${id}`
const noContent = () => new Response(null, { status: 204 })
const count = (affectedStudents: number) => () => json({ affectedStudents })

function deleteCalls() {
  return fetchMock.mock.calls.filter(
    (call: unknown[]) =>
      (call[1] as RequestInit | undefined)?.method === 'DELETE',
  )
}

function countCalls(id: string) {
  return calls('GET', `teacher/courses/${id}/delete-impact`)
}

// A backend with these courses, a count of 0 for each and a delete that succeeds.
function deleteBackend(
  list: ReturnType<typeof course>[],
  routes: Record<string, Route> = {},
) {
  const defaults: Record<string, Route> = {
    'GET teacher/courses': () => jsonPage(list),
  }
  for (const { id } of list) {
    defaults[impact(id as string)] = count(0)
    defaults[remove(id as string)] = noContent
  }
  backend({ ...defaults, ...routes })
}

function rowButton(action: 'Rename' | 'Delete', title: string) {
  return screen.getByRole<HTMLButtonElement>('button', {
    name: `${action}: ${title}`,
  })
}

async function openDelete(title: string) {
  await rowTitlesLoaded()
  const opener = rowButton('Delete', title)
  fireEvent.click(opener)
  return { dialog: await screen.findByRole('dialog'), opener }
}

function inDialog(dialog: HTMLElement, name: string) {
  return within(dialog).getByRole<HTMLButtonElement>('button', { name })
}

function confirmDelete(dialog: HTMLElement) {
  fireEvent.click(inDialog(dialog, en.courses.delete.confirm))
}

async function deleteCourse(title: string) {
  const { dialog } = await openDelete(title)
  confirmDelete(dialog)
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

function alertTexts() {
  return screen.queryAllByRole('alert').map((alert) => alert.textContent)
}

function countLine(dialog: HTMLElement) {
  return within(dialog).getByRole('status')
}

test('[web-content-structure/R22-S1] Every row has Delete after Rename', async () => {
  deleteBackend([english, reading])
  open()
  await rowTitlesLoaded()

  for (const [index, title] of ['English B1', 'Reading club'].entries()) {
    const buttons = within(rows()[index]).getAllByRole('button')
    expect(buttons.map((button) => button.textContent)).toEqual([
      'Rename',
      'Delete',
    ])
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      `Rename: ${title}`,
      `Delete: ${title}`,
    ])
    for (const button of buttons) {
      expect(button.querySelector('svg')).toBeTruthy()
    }
    expect(buttons[1].className).toBe(buttons[0].className)
    expect(buttons[1].classList.contains(buttonStyles.quiet)).toBe(true)
    expect(buttons[1].classList.contains(buttonStyles.danger)).toBe(false)
    expect(buttons[1].classList.contains(buttonStyles.dangerText)).toBe(false)
  }
})

test('[web-content-structure/R22-S2] The dialog states what is lost and puts the safe choice first', async () => {
  deleteBackend([english], { [impact('c1')]: count(3) })
  open()
  const { dialog } = await openDelete('English B1')

  expect(screen.getByRole('dialog', { name: 'Delete “English B1”?' })).toBe(
    dialog,
  )
  expect(within(dialog).getByText(BODY)).toBeTruthy()
  await waitFor(() =>
    expect(countLine(dialog).textContent).toContain('open lesson'),
  )
  const footer = within(dialog)
    .getAllByRole('button')
    .filter((button) => button.getAttribute('aria-label') !== en.ui.closeDialog)
  expect(footer.map((button) => button.textContent)).toEqual([
    'Keep course',
    'Delete course',
  ])
  expect(footer[0].classList.contains(buttonStyles.secondary)).toBe(true)
  expect([...dialog.querySelectorAll('[class*="danger"]')]).toEqual([footer[1]])
  expect(document.activeElement).toBe(footer[0])
  expect(deleteCalls()).toHaveLength(0)
})

test('[web-content-structure/R22-S3] Keeping the course closes the dialog without a request', async () => {
  deleteBackend([english, reading])
  open()
  await rowTitlesLoaded()

  for (const close of ['keep', 'escape', 'close']) {
    const { dialog, opener } = await openDelete('Reading club')
    if (close === 'escape') {
      fireEvent(dialog, new Event('cancel', { cancelable: true }))
    } else {
      fireEvent.click(
        inDialog(
          dialog,
          close === 'keep' ? en.courses.delete.cancel : en.ui.closeDialog,
        ),
      )
    }
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitForFocus(opener)
    expect(rowTitles()).toEqual(['English B1', 'Reading club'])
  }
  expect(deleteCalls()).toHaveLength(0)
})

test('[web-content-structure/R22-S4] Confirming sends one request and locks the dialog', async () => {
  const pending = held()
  deleteBackend([english], { [remove('c1')]: () => pending.response })
  open()
  const { dialog } = await openDelete('English B1')
  const confirm = inDialog(dialog, en.courses.delete.confirm)

  fireEvent.click(confirm)
  fireEvent.click(confirm)

  await waitFor(() => expect(confirm.disabled).toBe(true))
  expect(deleteCalls()).toHaveLength(1)
  expect(calls('DELETE', 'teacher/courses/c1')).toHaveLength(1)
  expect(inDialog(dialog, 'Deleting…')).toBe(confirm)
  expect(confirm.getAttribute('aria-busy')).toBe('true')
  expect(inDialog(dialog, en.courses.delete.cancel).disabled).toBe(true)
  expect(inDialog(dialog, en.ui.closeDialog).disabled).toBe(true)
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  expect(screen.queryByRole('dialog')).toBeTruthy()
  pending.release(noContent())
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

test('[web-content-structure/R23-S1] The count is read on every open', async () => {
  deleteBackend([english], { [impact('c1')]: () => held().response })
  open()

  for (const opening of [1, 2]) {
    const { dialog } = await openDelete('English B1')
    const reads = countCalls('c1')
    expect(reads).toHaveLength(opening)
    const signal = (reads[opening - 1][1] as RequestInit).signal!
    expect(countLine(dialog).textContent).toBe('Counting students…')
    expect(
      within(dialog)
        .getByText(BODY)
        .compareDocumentPosition(countLine(dialog)) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(inDialog(dialog, en.courses.delete.confirm).disabled).toBe(false)
    expect(document.activeElement).toBe(
      inDialog(dialog, en.courses.delete.cancel),
    )
    expect(signal.aborted).toBe(false)
    fireEvent.click(inDialog(dialog, en.courses.delete.cancel))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(signal.aborted).toBe(true)
  }
})

test.each([
  [1, '1\u00a0student with an open lesson loses access to this course.'],
  [3, '3\u00a0students with an open lesson lose access to this course.'],
])(
  '[web-content-structure/R23-S2] One and several students (%i)',
  async (affected, sentence) => {
    deleteBackend([english], { [impact('c1')]: count(affected) })
    open()
    const { dialog } = await openDelete('English B1')

    await waitFor(() => expect(countLine(dialog).textContent).toBe(sentence))
    expect(document.activeElement).toBe(
      inDialog(dialog, en.courses.delete.cancel),
    )
    expect(inDialog(dialog, en.courses.delete.confirm).disabled).toBe(false)
  },
)

test('[web-content-structure/R23-S3] No student with an open lesson', async () => {
  deleteBackend([english])
  open()
  const { dialog } = await openDelete('English B1')

  await waitFor(() => expect(countLine(dialog).textContent).toBe(''))
  expect(countLine(dialog).childNodes).toHaveLength(0)
  expect(within(dialog).getByText(BODY).textContent).toContain(
    'Every student assigned to it loses access.',
  )
  expect(inDialog(dialog, en.courses.delete.confirm).disabled).toBe(false)
})

test.each([
  ['500', () => problem(500, 'INTERNAL_ERROR')],
  ['a network failure', () => Promise.reject(new TypeError('offline'))],
  ['200 without a count', () => json({})],
])(
  '[web-content-structure/R23-S4] A failed count does not block the delete (%s)',
  async (_name, answer) => {
    deleteBackend([english], { [impact('c1')]: answer })
    open()
    const { dialog } = await openDelete('English B1')

    await waitFor(() =>
      expect(countLine(dialog).textContent).toBe(en.deleteImpact.failed),
    )
    expect(within(dialog).queryByRole('alert')).toBeNull()
    expect(countCalls('c1')).toHaveLength(1)
    confirmDelete(dialog)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(deleteCalls()).toHaveLength(1)
  },
)

test('[web-content-structure/R23-S5] A count answered 404 means the course is already gone', async () => {
  deleteBackend([english, reading], {
    [impact('c1')]: () => problem(404, 'NOT_FOUND'),
  })
  open()
  await rowTitlesLoaded()
  fireEvent.click(rowButton('Delete', 'English B1'))

  expect((await screen.findByRole('alert')).textContent).toBe(GONE)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(deleteCalls()).toHaveLength(0)
  expect(rowTitles()).toEqual(['Reading club'])
  expect(alertTexts()).toEqual([GONE])
  expect(calls('GET', 'teacher/courses')).toHaveLength(1)
  await waitForFocus(() => rowButton('Rename', 'Reading club'))
})

test('[web-content-structure/R23-S6] The session ends during the count read', async () => {
  const pending = held()
  deleteBackend([english], { [impact('c1')]: () => pending.response })
  open()
  const { dialog } = await openDelete('English B1')
  const failedShown: boolean[] = []
  const observer = new MutationObserver(() =>
    failedShown.push(
      document.body.textContent?.includes(en.deleteImpact.failed) ?? false,
    ),
  )
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  })
  expect(countLine(dialog).textContent).toBe(en.deleteImpact.loading)

  await act(async () => pending.release(problem(401, 'UNAUTHENTICATED')))

  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
  expect(screen.getByRole('heading', { name: en.login.title })).toBeTruthy()
  observer.disconnect()
  expect(failedShown).not.toContain(true)
  expect(deleteCalls()).toHaveLength(0)
})

test.each([
  ['a count of 3, then 204', 200, 204],
  ['a count of 3, then 500', 200, 500],
  ['a count 404, then 500', 404, 500],
  ['a count 404, then 404', 404, 404],
])(
  '[web-content-structure/R23-S7] A count that answers while the delete runs: %s',
  async (_name, countStatus, deleteStatus) => {
    const counted = held()
    const deleted = held()
    deleteBackend([english, reading], {
      [impact('c1')]: () => counted.response,
      [remove('c1')]: () => deleted.response,
    })
    open()
    const { dialog } = await openDelete('English B1')
    const shown: string[] = []
    const observer = new MutationObserver(() =>
      shown.push(document.body.textContent ?? ''),
    )
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    })
    confirmDelete(dialog)
    await act(async () =>
      counted.release(
        countStatus === 200
          ? json({ affectedStudents: 3 })
          : problem(404, 'NOT_FOUND'),
      ),
    )

    expect(countLine(dialog).textContent).toBe('Counting students…')
    expect(screen.getByRole('dialog')).toBe(dialog)
    expect(alertTexts()).toEqual([])

    await act(async () =>
      deleted.release(
        deleteStatus === 204
          ? noContent()
          : problem(
              deleteStatus,
              deleteStatus === 404 ? 'NOT_FOUND' : 'INTERNAL_ERROR',
            ),
      ),
    )

    if (deleteStatus === 204) {
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(statusTexts()).toEqual(['Course “English B1” deleted.'])
      expect(shown.join()).not.toContain('open lesson lose')
    } else if (countStatus === 200) {
      await waitFor(() =>
        expect(countLine(dialog).textContent).toBe(
          '3\u00a0students with an open lesson lose access to this course.',
        ),
      )
      expect(screen.getByRole('dialog')).toBeTruthy()
    } else {
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(alertTexts()).toEqual([GONE])
      expect(rowTitles()).toEqual(['Reading club'])
    }
    observer.disconnect()
  },
)

test.each([200, 404])(
  '[web-content-structure/R23-S8] A count that answers after the dialog closed is dropped (%i)',
  async (status) => {
    const first = held()
    deleteBackend([english, reading], {
      [impact('c1')]: () => first.response,
      [impact('c2')]: () => held().response,
    })
    open()
    const { dialog } = await openDelete('English B1')
    fireEvent.click(inDialog(dialog, en.courses.delete.cancel))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const { dialog: second } = await openDelete('Reading club')

    await act(async () =>
      first.release(
        status === 200
          ? json({ affectedStudents: 3 })
          : problem(404, 'NOT_FOUND'),
      ),
    )

    expect(countLine(second).textContent).toBe('Counting students…')
    expect(rowTitles()).toEqual(['English B1', 'Reading club'])
    expect(alertTexts()).toEqual([])
    expect(statusTexts()).toEqual(['Counting students…'])
  },
)

test('[web-content-structure/R24-S1] A deleted course leaves the list and focus moves to the next row', async () => {
  deleteBackend([grammar, english, reading])
  open()
  await deleteCourse('English B1')

  expect(rowTitles()).toEqual(['Grammar', 'Reading club'])
  expect(calls('GET', 'teacher/courses')).toHaveLength(1)
  expect(statusTexts()).toEqual(['Course “English B1” deleted.'])
  await waitForFocus(() => rowButton('Rename', 'Reading club'))
})

test('[web-content-structure/R24-S2] Deleting the last row or the only course', async () => {
  deleteBackend([english, reading])
  open()
  await deleteCourse('Reading club')
  await waitForFocus(() => rowButton('Rename', 'English B1'))

  await deleteCourse('English B1')
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.getByText(en.courses.empty)).toBeTruthy()
  expect(statusTexts()).toEqual(['Course “English B1” deleted.'])
  await waitForFocus(await addButton())
})

test('[web-content-structure/R24-S3] A course that is already gone', async () => {
  deleteBackend([grammar, english, reading], {
    [remove('c1')]: () => problem(404, 'NOT_FOUND'),
  })
  open()
  await deleteCourse('English B1')

  expect(rowTitles()).toEqual(['Grammar', 'Reading club'])
  expect(calls('GET', 'teacher/courses')).toHaveLength(1)
  expect(alertTexts()).toEqual([GONE])
  expect(statusTexts()).toEqual([])
  await waitForFocus(() => rowButton('Rename', 'Reading club'))
})

test.each([
  ['500', () => problem(500, 'INTERNAL_ERROR'), en.errors.INTERNAL_ERROR],
  ['403 FORBIDDEN', () => problem(403, 'FORBIDDEN'), en.errors.FORBIDDEN],
  [
    '403 CSRF_INVALID',
    () => problem(403, 'CSRF_INVALID'),
    en.errors.CSRF_INVALID,
  ],
  [
    'a network failure',
    () => Promise.reject(new TypeError('offline')),
    en.errors.generic,
  ],
])(
  '[web-content-structure/R24-S4] Other failures stay in the dialog and can be retried (%s)',
  async (_name, failure, banner) => {
    let failing = true
    deleteBackend([english, reading], {
      [remove('c1')]: () => (failing ? failure() : noContent()),
    })
    open()
    const { dialog } = await openDelete('English B1')
    confirmDelete(dialog)

    expect((await within(dialog).findByRole('alert')).textContent).toBe(banner)
    await waitForFocus(inDialog(dialog, en.courses.delete.cancel))
    expect(inDialog(dialog, en.courses.delete.cancel).disabled).toBe(false)
    expect(inDialog(dialog, en.courses.delete.confirm).disabled).toBe(false)
    expect(rowTitles()).toEqual(['English B1', 'Reading club'])
    expect(alertTexts()).toEqual([banner])
    expect(statusTexts()).toEqual([])

    failing = false
    const sent = deleteCalls().length
    confirmDelete(dialog)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(deleteCalls()).toHaveLength(sent + 1)
    expect(countCalls('c1')).toHaveLength(1)
    expect(statusTexts()).toEqual(['Course “English B1” deleted.'])
    expect(rowTitles()).toEqual(['Reading club'])
  },
)

test('[web-content-structure/R24-S5] The session ends during the delete', async () => {
  deleteBackend([english], {
    [remove('c1')]: () => problem(401, 'UNAUTHENTICATED'),
  })
  open()
  const { dialog } = await openDelete('English B1')
  confirmDelete(dialog)

  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
  expect(screen.getByRole('heading', { name: en.login.title })).toBeTruthy()
})

// The list is read again by a switch of the interface language, which leaves the page in
// Russian; `answers` gives the list reads after the first one.
async function switchLanguage(
  answers: Array<() => Response | Promise<Response>>,
  routes: Record<string, Route> = {},
  first = [english, reading],
) {
  let reads = 0
  deleteBackend(first, {
    'GET teacher/courses': () =>
      reads++ === 0 ? jsonPage(first) : answers[reads - 2](),
    ...routes,
  })
  open()
  await rowTitlesLoaded()
  await act(() => i18n.changeLanguage('ru'))
}

function ruRows() {
  const table = screen.getByRole('table', { name: ru.courses.tableLabel })
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].textContent)
}

async function ruDelete(confirmed = true) {
  fireEvent.click(screen.getByRole('button', { name: 'Удалить: English B1' }))
  const dialog = await screen.findByRole('dialog')
  fireEvent.click(inDialog(dialog, ru.courses.delete.confirm))
  if (confirmed) {
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }
}

const oldList = () => jsonPage([english, reading])

test.each([204, 404])(
  '[web-content-structure/R24-S6] A list read in flight does not bring the row back (delete %i)',
  async (status) => {
    const read = held()
    try {
      await switchLanguage([() => read.response], {
        [remove('c1')]: () =>
          status === 204 ? noContent() : problem(404, 'NOT_FOUND'),
      })
      await ruDelete()
      await act(async () => read.release(oldList()))

      expect(ruRows()).toEqual(['Reading club'])
    } finally {
      await i18n.changeLanguage('en')
    }
  },
)

test('[web-content-structure/R24-S6] A list read that answers while the delete runs does not bring the row back', async () => {
  const read = held()
  const deleted = held()
  try {
    await switchLanguage([() => read.response], {
      [remove('c1')]: () => deleted.response,
    })
    await ruDelete(false)
    await act(async () => read.release(oldList()))
    await act(async () => deleted.release(noContent()))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(ruRows()).toEqual(['Reading club'])
  } finally {
    await i18n.changeLanguage('en')
  }
})

test('[web-content-structure/R24-S6] Focus after a delete follows a list read during it', async () => {
  const read = held()
  const deleted = held()
  const added = course({ id: 'c9', title: 'Writing' })
  try {
    await switchLanguage([() => read.response], {
      [remove('c1')]: () => deleted.response,
    })
    await ruDelete(false)
    // the neighbour is gone elsewhere and another course has its place
    await act(async () => read.release(jsonPage([english, added])))
    await act(async () => deleted.release(noContent()))

    await waitForFocus(() =>
      screen.getByRole('button', {
        name: `${ru.courses.rename.action}: Writing`,
      }),
    )
  } finally {
    await i18n.changeLanguage('en')
  }
})

const writing = course({ id: 'c3', title: 'Writing' })

test.each([
  {
    row: 'the next row',
    before: [grammar, english, reading],
    during: [grammar, reading],
    focused: 'Reading club',
  },
  {
    row: 'the nearest preceding row',
    before: [reading, grammar, english, writing],
    during: [reading, grammar],
    focused: 'Grammar',
  },
])(
  '[web-content-structure/R24-S6] A list read during the delete that lacks the deleted course: focus goes to $row',
  async ({ before, during, focused }) => {
    const read = held()
    const deleted = held()
    try {
      await switchLanguage(
        [() => read.response],
        { [remove('c1')]: () => deleted.response },
        before,
      )
      await ruDelete(false)
      await act(async () => read.release(jsonPage(during)))
      await act(async () => deleted.release(noContent()))

      await waitForFocus(() =>
        screen.getByRole('button', {
          name: `${ru.courses.rename.action}: ${focused}`,
        }),
      )
    } finally {
      await i18n.changeLanguage('en')
    }
  },
)

// The re-read after the language switch failed and its "Try again" is pending; `act` then
// changes the list, and the button has to be free and working.
async function supersededRetry(
  change: () => Promise<void>,
  expected: string[],
  routes: Record<string, Route> = {},
) {
  const retry = held()
  try {
    await switchLanguage(
      [
        () => problem(500, 'INTERNAL_ERROR'),
        () => retry.response,
        () => held().response,
      ],
      routes,
    )
    const again = await screen.findByRole('button', { name: ru.ui.tryAgain })
    fireEvent.click(again)
    await waitFor(() =>
      expect(again.getAttribute('aria-disabled')).toBe('true'),
    )

    await change()

    expect(ruRows()).toEqual(expected)
    expect(
      screen.getAllByRole('alert').map((alert) => alert.textContent),
    ).toEqual([expect.stringContaining(ru.courses.loadFailed)])
    expect(screen.getByRole('button', { name: ru.ui.tryAgain })).toBe(again)
    expect(again.getAttribute('aria-disabled')).toBeNull()

    // The retry that was pending answers with the old list, before any newer request.
    await act(async () => retry.release(oldList()))
    expect(ruRows()).toEqual(expected)

    const reads = calls('GET', 'teacher/courses').length
    fireEvent.click(again)
    expect(calls('GET', 'teacher/courses')).toHaveLength(reads + 1)
  } finally {
    await i18n.changeLanguage('en')
  }
}

test('[web-content-structure/R24-S6] A delete supersedes a pending "Try again"', async () => {
  await supersededRetry(() => ruDelete(), ['Reading club'])
})

test('[web-content-structure/R24-S6] An added course supersedes a pending "Try again"', async () => {
  const added = course({ id: 'c9', title: 'Writing' })
  await supersededRetry(
    async () => {
      fireEvent.click(screen.getByRole('button', { name: ru.courses.add }))
      const dialog = await screen.findByRole('dialog')
      await within(dialog).findAllByRole('option', { name: ru.languages.ru })
      type(ru.courses.create.titleLabel, 'Writing')
      type(ru.courses.create.language, 'en')
      fireEvent.click(inDialog(dialog, ru.courses.create.submit))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    },
    ['Writing', 'English B1', 'Reading club'],
    { 'POST teacher/courses': () => json(added, 201) },
  )
})

test('[web-content-structure/R24-S6] A renamed course supersedes a pending "Try again"', async () => {
  await supersededRetry(
    async () => {
      fireEvent.click(
        screen.getByRole('button', {
          name: `${ru.courses.rename.action}: English B1`,
        }),
      )
      const dialog = await screen.findByRole('dialog')
      fireEvent.click(inDialog(dialog, ru.courses.rename.submit))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    },
    ['English B2', 'Reading club'],
    {
      'PATCH teacher/courses/c1': () =>
        json(course({ id: 'c1', title: 'English B2' })),
    },
  )
})

// The deleted last course leaves no rows, so only the load error keeps the empty text away.
function expectNoRowsAndNoEmptyText() {
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.queryByText(en.courses.empty)).toBeNull()
  expect(screen.queryByText(ru.courses.empty)).toBeNull()
  expect(alertTexts()).toEqual([expect.stringContaining(ru.courses.loadFailed)])
  expect(statusTexts()).toEqual(['Курс «English B1» удалён.'])
}

const ruAddButton = () => screen.getByRole('button', { name: ru.courses.add })

test('[web-content-structure/R1-S8] A failed re-read after the last course was deleted shows no empty text', async () => {
  let list: Route = () => jsonPage([english])
  deleteBackend([english], { 'GET teacher/courses': (init) => list(init) })
  open()
  await deleteCourse('English B1')
  expect(screen.getByText(en.courses.empty)).toBeTruthy()
  await waitForFocus(await addButton())
  list = () => problem(500, 'INTERNAL_ERROR')

  try {
    await act(() => i18n.changeLanguage('ru'))

    const again = await screen.findByRole('button', { name: ru.ui.tryAgain })
    expectNoRowsAndNoEmptyText()
    expect(document.activeElement).toBe(ruAddButton())

    list = () => jsonPage([])
    fireEvent.click(again)
    expect(await screen.findByText(ru.courses.empty)).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  } finally {
    await act(() => i18n.changeLanguage('en'))
  }
})

test('[web-content-structure/R24-S6] Deleting the only course while "Try again" is pending keeps the error and shows no empty text', async () => {
  const retry = held()
  try {
    await switchLanguage(
      [
        () => problem(500, 'INTERNAL_ERROR'),
        () => retry.response,
        () => held().response,
      ],
      {},
      [english],
    )
    const again = await screen.findByRole('button', { name: ru.ui.tryAgain })
    fireEvent.click(again)
    await waitFor(() =>
      expect(again.getAttribute('aria-disabled')).toBe('true'),
    )

    await ruDelete()

    expectNoRowsAndNoEmptyText()
    expect(screen.getByRole('button', { name: ru.ui.tryAgain })).toBe(again)
    expect(again.getAttribute('aria-disabled')).toBeNull()
    await waitForFocus(ruAddButton)

    await act(async () => retry.release(jsonPage([english])))
    expectNoRowsAndNoEmptyText()

    const reads = calls('GET', 'teacher/courses').length
    fireEvent.click(again)
    expect(calls('GET', 'teacher/courses')).toHaveLength(reads + 1)
  } finally {
    await i18n.changeLanguage('en')
  }
})

test.each([
  ['a success', 204],
  ['a gone alert', 404],
])(
  '[web-content-structure/R24-S7] The message is replaced by the next action: %s',
  async (_name, status) => {
    for (const action of ['add', 'rename', 'delete']) {
      deleteBackend([grammar, english, reading], {
        [remove('c2')]: () =>
          status === 204 ? noContent() : problem(404, 'NOT_FOUND'),
      })
      open()
      await deleteCourse('Reading club')
      const message = status === 204 ? 'Course “Reading club” deleted.' : GONE
      expect(screen.getByText(message)).toBeTruthy()

      if (action === 'add') {
        fireEvent.click(await addButton())
      } else {
        fireEvent.click(
          rowButton(action === 'rename' ? 'Rename' : 'Delete', 'English B1'),
        )
      }
      const dialog = await screen.findByRole('dialog')
      expect(screen.queryByText(message)).toBeNull()

      fireEvent(dialog, new Event('cancel', { cancelable: true }))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      await deleteCourse('Grammar')
      expect(statusTexts()).toEqual(['Course “Grammar” deleted.'])
      expect(alertTexts()).toEqual([])
      cleanup()
      fetchMock.mockReset()
    }
  },
)

test('[web-content-structure/R25-S7] The results are announced', async () => {
  deleteBackend([grammar, english, reading], {
    [remove('c1')]: () => problem(404, 'NOT_FOUND'),
    [remove('c2')]: () => problem(500, 'INTERNAL_ERROR'),
  })
  open()

  await deleteCourse('Grammar')
  const success = screen.getByText('Course “Grammar” deleted.')
  expect(success.closest('[role="status"]')).toBeTruthy()
  expect(success.parentElement!.querySelector('svg')).toBeTruthy()

  await deleteCourse('English B1')
  const gone = screen.getByRole('alert')
  expect(gone.textContent).toBe(GONE)
  expect(gone.querySelector('svg')).toBeTruthy()

  const { dialog } = await openDelete('Reading club')
  confirmDelete(dialog)
  const banner = await within(dialog).findByRole('alert')
  expect(banner.textContent).toBe(en.errors.INTERNAL_ERROR)
  expect(banner.querySelector('svg')).toBeTruthy()
})
