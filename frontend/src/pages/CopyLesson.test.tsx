import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { useLayoutEffect } from 'react'
import {
  MemoryRouter,
  useLocation,
  useNavigate,
  type NavigateFunction,
} from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import i18n from '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import { waitForFocus } from '../test-focus'
import { statusTexts } from '../test-status'
import { setWide } from '../test-viewport'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  setWide(true)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  await i18n.changeLanguage('en')
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

function held() {
  let release: (response: Response) => void = () => undefined
  const response = new Promise<Response>((resolve) => {
    release = resolve
  })
  return { response, release }
}

const teacher = {
  id: '1',
  name: 'Anna Smith',
  email: 'anna@example.com',
  role: 'TEACHER',
  timeZone: 'UTC',
}

function course(
  id: string,
  title: string,
  instructionLanguage = 'en',
  targetLanguage: string | null = 'en',
) {
  return { id, title, instructionLanguage, targetLanguage }
}

const b1 = course('c1', 'English B1')
const b2 = course('c2', 'English B2')
const b3 = course('c3', 'English B3')

function lesson(id: string, title: string, position: number) {
  return { id, title, position, createdAt: '', updatedAt: '' }
}

const greetings = lesson('l1', 'Greetings', 1)
const market = lesson('l2', 'At the market', 2)
const past = lesson('l3', 'Past simple', 3)

const LESSONS = 'teacher/courses/c1/lessons'
const COURSES = 'teacher/courses?page=0&size=100'
const COPY_1 = 'teacher/courses/c1/lessons/copy'
const COPY_2 = 'teacher/courses/c2/lessons/copy'

type Route = (init: RequestInit) => Response | Promise<Response>

function courseList(...courses: unknown[]) {
  return () => json({ items: courses, total: courses.length })
}

// Answers in turn; the last one repeats.
function inTurn(...answers: Route[]): Route {
  let index = 0
  return (init) => answers[Math.min(index++, answers.length - 1)](init)
}

const notFound = () => problem(404, 'NOT_FOUND')
const serverError = () => problem(500, 'INTERNAL_ERROR')
const copied = (position = 4) => json(lesson('new', 'Greetings', position), 201)

function backend(routes: Record<string, Route> = {}) {
  fetchMock.mockImplementation((url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    if (routes[key]) {
      return Promise.resolve(routes[key](init))
    }
    const defaults: Record<string, unknown> = {
      'GET me': teacher,
      'GET teacher/courses/c1': b1,
      [`GET ${LESSONS}`]: [greetings, market],
      'GET teacher/courses/c1/students': [],
      [`GET ${COURSES}`]: { items: [b2, b1], total: 2 },
    }
    return Promise.resolve(
      key in defaults ? json(defaults[key]) : problem(500, 'INTERNAL_ERROR'),
    )
  })
}

function calls(method: string, path: string) {
  return fetchMock.mock.calls.filter(
    (call: unknown[]) =>
      String(call[0]) === `/api/${path}` &&
      ((call[1] as RequestInit | undefined)?.method ?? 'GET') === method,
  )
}

function copyCalls() {
  return fetchMock.mock.calls.filter((call: unknown[]) =>
    String(call[0]).endsWith('/lessons/copy'),
  )
}

function bodyOf(call: unknown[]) {
  return JSON.parse((call[1] as RequestInit).body as string) as unknown
}

let pathname = ''
let navigate: NavigateFunction

function Probe() {
  const location = useLocation()
  const go = useNavigate()
  useLayoutEffect(() => {
    pathname = location.pathname
    navigate = go
  })
  return null
}

function open(entries = ['/teacher/courses/c1']) {
  window.history.replaceState(null, '', '/teacher/courses/c1')
  return render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <App />
      <Probe />
    </MemoryRouter>,
  )
}

// Runs the next scenario variant on a clean page.
function reset() {
  cleanup()
  fetchMock.mockReset()
}

function button(name: string) {
  return screen.getByRole<HTMLButtonElement>('button', { name })
}

function rowButton(title = 'Greetings', kind = 'Copy') {
  return button(`${kind}: ${title}`)
}

function rowTitles() {
  return within(screen.getByRole('table', { name: en.lessons.tableLabel }))
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].textContent)
}

async function loaded() {
  await screen.findByRole('table', { name: en.lessons.tableLabel })
}

async function openCopy(title = 'Greetings') {
  await loaded()
  const opener = rowButton(title)
  fireEvent.click(opener)
  return { dialog: await screen.findByRole('dialog'), opener }
}

function select() {
  return screen.getByRole<HTMLSelectElement>('combobox', {
    name: en.coursePicker.field,
  })
}

async function ready() {
  return screen.findByRole<HTMLSelectElement>('combobox', {
    name: en.coursePicker.field,
  })
}

function options() {
  return within(select())
    .getAllByRole('option')
    .map((option) => option.textContent)
}

function choose(id: string) {
  fireEvent.change(select(), { target: { value: id } })
}

function submitButton() {
  return button(en.lessons.copy.submit)
}

function submit() {
  fireEvent.click(submitButton())
}

function alerts() {
  return screen.queryAllByRole('alert').map((alert) => alert.textContent)
}

function dialogButtons() {
  return within(screen.getByRole('dialog'))
    .getAllByRole('button')
    .map((item) => item.getAttribute('aria-label') ?? item.textContent)
}

function pressEscape() {
  fireEvent(
    screen.getByRole('dialog'),
    new Event('cancel', { cancelable: true }),
  )
}

async function closed() {
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

function heading() {
  return screen.getByRole('heading', { level: 1 })
}

const COPIED_HERE = 'Lesson “Greetings” copied to the end of this course.'
const COPIED_B2 = 'Lesson “Greetings” copied to “English B2”.'
const OPEN_B2 = 'Open “English B2”'

test('[web-content-structure/R16-S1] The dialog lists only same-pair courses, the current one first', async () => {
  backend({
    [`GET ${COURSES}`]: courseList(
      course('c2', 'English B2'),
      course('c3', 'Russian for beginners', 'en', 'ru'),
      b1,
      course('c4', 'Reading', 'en', null),
      course('c5', 'Английский B1', 'ru', 'en'),
      course('c6', 'Speaking club'),
    ),
    [`GET ${LESSONS}`]: () => json([greetings]),
  })
  open()
  await loaded()
  expect(rowButton().textContent).toBe('Copy')

  const { dialog } = await openCopy()
  await ready()

  expect(
    within(dialog).getByRole('heading', { name: 'Copy “Greetings”' }),
  ).toBeTruthy()
  expect(
    within(dialog).getByText(
      'Students do not see the copy until you open it for them.',
    ),
  ).toBeTruthy()
  expect(select().tagName).toBe('SELECT')
  expect(dialogButtons()).toEqual(['Close dialog', 'Cancel', 'Copy lesson'])
  expect(submitButton().querySelector('svg')).toBeNull()
  expect(options()).toEqual([
    'English B1 (this course)',
    'English B2',
    'Speaking club',
  ])
  expect(select().value).toBe('c1')
  await waitForFocus(select)
  expect(copyCalls()).toHaveLength(0)
})

test('[web-content-structure/R16-S2] A course without a target language matches only such courses', async () => {
  const lit9 = course('c1', 'Литература 9 класс', 'ru', null)
  const others = [
    course('c3', 'Английский B1', 'ru', 'en'),
    course('c4', 'Reading', 'en', null),
  ]
  const runs = [
    {
      list: [course('c2', 'Литература 10 класс', 'ru', null), lit9, ...others],
      offered: ['Литература 9 класс (this course)', 'Литература 10 класс'],
    },
    {
      list: [lit9, ...others],
      offered: ['Литература 9 класс (this course)'],
    },
  ]
  for (const { list, offered } of runs) {
    backend({
      'GET teacher/courses/c1': () => json(lit9),
      [`GET ${LESSONS}`]: () => json([lesson('l1', 'Сказуемое', 1)]),
      [`GET ${COURSES}`]: courseList(...list),
    })
    open()
    await openCopy('Сказуемое')
    await ready()
    expect(options()).toEqual(offered)
    expect(select().value).toBe('c1')
    expect(submitButton().disabled).toBe(false)
    reset()
  }
})

test('[web-content-structure/R16-S3] A copy into the current course appears at the end', async () => {
  backend({
    [`GET ${LESSONS}`]: () => json([greetings, market, past]),
    [`POST ${COPY_1}`]: () => copied(),
  })
  open()
  await openCopy()
  await ready()
  submit()
  await closed()

  expect(copyCalls()).toHaveLength(1)
  expect(calls('POST', COPY_1)).toHaveLength(1)
  expect(bodyOf(copyCalls()[0])).toEqual({ sourceLessonId: 'l1' })
  expect(rowTitles()).toEqual([
    '1Greetings',
    '2At the market',
    '3Past simple',
    '4Greetings',
  ])
  expect(calls('GET', LESSONS)).toHaveLength(1)
  expect(statusTexts()).toEqual([COPIED_HERE])
  expect(screen.queryByRole('link', { name: /^Open/ })).toBeNull()
  await waitForFocus(
    screen.getAllByRole('button', { name: 'Copy: Greetings' })[0],
  )
})

test('[web-content-structure/R16-S4] A copy into another course keeps the teacher on the page', async () => {
  const lessonsOfB2 = held()
  const courseB2 = held()
  const routes = {
    [`POST ${COPY_2}`]: () => copied(),
    'GET teacher/courses/c2': () => courseB2.response,
    'GET teacher/courses/c2/lessons': () => lessonsOfB2.response,
    'GET teacher/students?page=0&size=100': () => held().response,
  }
  async function copyIntoB2() {
    backend(routes)
    open()
    await openCopy()
    await ready()
    choose('c2')
    submit()
    await closed()
  }

  await copyIntoB2()
  expect(copyCalls()).toHaveLength(1)
  expect(calls('POST', COPY_2)).toHaveLength(1)
  expect(pathname).toBe('/teacher/courses/c1')
  expect(rowTitles()).toEqual(['1Greetings', '2At the market'])
  await waitForFocus(rowButton)
  expect(statusTexts()).toEqual([COPIED_B2])
  const link = screen.getByRole('link', { name: OPEN_B2 })
  const status = screen.getByText(COPIED_B2)
  const table = screen.getByRole('table', { name: en.lessons.tableLabel })
  expect(
    status.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(
    link.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()

  fireEvent.click(link)
  await waitFor(() => expect(pathname).toBe('/teacher/courses/c2'))
  expect(heading().textContent).toBe('English B2')
  await waitForFocus(heading)
  reset()

  for (const press of [
    () => fireEvent.click(rowButton('Greetings', 'Rename')),
    () => fireEvent.click(button(en.courseStudents.assign)),
    () => fireEvent.click(rowButton()),
  ]) {
    await copyIntoB2()
    expect(screen.getByRole('link', { name: OPEN_B2 })).toBeTruthy()
    press()
    await screen.findByRole('dialog')
    expect(statusTexts()).not.toContain(COPIED_B2)
    expect(screen.queryByRole('link', { name: OPEN_B2 })).toBeNull()
    reset()
  }
})

test('[web-content-structure/R16-S5] The course list is loading or failed to load', async () => {
  // held: the focus follows the select only from "Cancel"
  for (const movedAway of [false, true]) {
    const list = held()
    backend({ [`GET ${COURSES}`]: () => list.response })
    open()
    const { dialog } = await openCopy()
    expect(within(dialog).getByText(en.ui.loading)).toBeTruthy()
    expect(within(dialog).getByText(en.lessons.copy.body)).toBeTruthy()
    expect(submitButton().disabled).toBe(true)
    await waitForFocus(button(en.lessons.copy.cancel))
    const close = button(en.ui.closeDialog)
    if (movedAway) close.focus()
    await act(async () => list.release(json({ items: [b1], total: 1 })))
    await waitForFocus(movedAway ? close : select)
    reset()
  }

  // a server error, and a course with no title
  for (const bad of [serverError, courseList({ ...b1, title: undefined })]) {
    const retried = held()
    const recovered = held()
    backend({
      [`GET ${COURSES}`]: inTurn(
        bad,
        () => retried.response,
        () => recovered.response,
      ),
    })
    open()
    const { dialog } = await openCopy()
    await within(dialog).findByRole('alert')
    expect(alerts()).toEqual(['Your courses could not be loaded.'])
    expect(within(dialog).getByText(en.lessons.copy.body)).toBeTruthy()
    expect(dialogButtons()).toEqual(['Close dialog', 'Cancel', 'Try again'])

    const retry = button(en.ui.tryAgain)
    retry.focus()
    fireEvent.click(retry)
    expect(retry.getAttribute('aria-disabled')).toBe('true')
    expect(retry.disabled).toBe(false)
    expect(document.activeElement).toBe(retry)
    fireEvent.click(retry)
    expect(calls('GET', COURSES)).toHaveLength(2)

    await act(async () => retried.release(serverError()))
    expect(retry.getAttribute('aria-disabled')).toBeNull()
    expect(alerts()).toEqual(['Your courses could not be loaded.'])
    expect(document.activeElement).toBe(retry)

    fireEvent.click(retry)
    await act(async () => recovered.release(json({ items: [b1], total: 1 })))
    await waitForFocus(select)
    reset()
  }
})

test('[web-content-structure/R16-S6] The dialog is locked while the copy runs', async () => {
  const answer = held()
  backend({ [`POST ${COPY_1}`]: () => answer.response })
  open()
  const { dialog } = await openCopy()
  await ready()
  const pressed = submitButton()
  // both presses before React has disabled the button
  act(() => {
    pressed.click()
    pressed.click()
  })
  pressEscape()
  expect(fireEvent.keyDown(document, { key: 'Escape' })).toBe(false)
  fireEvent.click(button(en.ui.closeDialog))

  expect(copyCalls()).toHaveLength(1)
  expect(pressed.disabled).toBe(true)
  expect(pressed.textContent).toContain('Copying…')
  expect(pressed.getAttribute('aria-busy')).toBe('true')
  expect(select().disabled).toBe(true)
  expect(button(en.lessons.copy.cancel).disabled).toBe(true)
  expect(button(en.ui.closeDialog).disabled).toBe(true)
  expect(screen.getByRole('dialog')).toBe(dialog)
})

test('[web-content-structure/R16-S7] The target course is at the lesson limit', async () => {
  backend({
    [`POST ${COPY_2}`]: () => problem(409, 'LESSON_LIMIT_REACHED'),
    [`POST ${COPY_1}`]: () => copied(3),
  })
  open()
  await openCopy()
  await ready()
  choose('c2')
  submit()
  await screen.findByRole('alert')

  expect(alerts()).toEqual([
    '“English B2” has reached the lesson limit. Choose another course or delete a lesson there.',
  ])
  expect(select().value).toBe('c2')
  expect(select().getAttribute('aria-invalid')).toBeNull()
  await waitForFocus(submitButton())
  expect(statusTexts()).toEqual([])

  choose('c1')
  expect(alerts()).toEqual([])
  submit()
  await closed()
  expect(rowTitles()).toEqual(['1Greetings', '2At the market', '3Greetings'])
  expect(statusTexts()).toEqual([COPIED_HERE])
})

// The lesson-gone state of the open dialog.
async function expectLessonGone() {
  await screen.findByText('This lesson no longer exists.')
  expect(alerts()).toEqual(['This lesson no longer exists.'])
  expect(screen.queryByText(en.lessons.copy.body)).toBeNull()
  expect(screen.queryByRole('combobox')).toBeNull()
  expect(dialogButtons()).toEqual(['Close dialog', 'Close'])
  const footClose = button('Close')
  await waitForFocus(footClose)
  return footClose
}

test('[web-content-structure/R16-S8] The source lesson no longer exists', async () => {
  const runs = [
    { list: [greetings, market], title: 'Greetings', focus: 'At the market' },
    { list: [market, greetings], title: 'Greetings', focus: 'At the market' },
    { list: [greetings], title: 'Greetings', focus: undefined },
  ]
  const closers = [
    (footClose: HTMLElement) => fireEvent.click(footClose),
    () => pressEscape(),
    () => fireEvent.click(button(en.ui.closeDialog)),
  ]
  for (const [index, close] of closers.entries()) {
    const { list, title, focus } = runs[index]
    const reread = held()
    const rest = list.filter((item) => item.id !== greetings.id)
    backend({
      [`GET ${LESSONS}`]: inTurn(
        () => json(list),
        () => json(rest),
      ),
      [`GET ${COURSES}`]: inTurn(courseList(b2, b1), () => reread.response),
      [`POST ${COPY_1}`]: notFound,
    })
    open()
    await openCopy(title)
    await ready()
    await act(async () => submit())

    expect(calls('GET', COURSES)).toHaveLength(2)
    expect(
      button(en.lessons.copy.cancel).disabled &&
        select().disabled &&
        screen.getByRole('dialog').textContent.includes('Copying…'),
    ).toBe(true)
    await act(async () => reread.release(json({ items: [b2, b1], total: 2 })))
    const footClose = await expectLessonGone()
    expect(calls('GET', LESSONS)).toHaveLength(1)

    close(footClose)
    await closed()
    await waitFor(() => expect(calls('GET', LESSONS)).toHaveLength(2))
    expect(screen.queryByRole('button', { name: `Copy: ${title}` })).toBeNull()
    expect(alerts()).toEqual([
      'This lesson no longer exists. The list has been updated.',
    ])
    await waitForFocus(() =>
      focus ? rowButton(focus, 'Rename') : button(en.lessons.add),
    )
    reset()
  }
})

// The course-gone state of the open dialog, with "English B2" gone.
async function expectCourseGone(offered: string[]) {
  await screen.findByText(
    '“English B2” no longer exists. The list has been updated.',
  )
  expect(alerts()).toEqual([
    '“English B2” no longer exists. The list has been updated.',
  ])
  expect(options()).toEqual(offered)
  expect(select().value).toBe('')
  expect(select().selectedOptions[0].textContent).toBe('Choose a course…')
  await waitForFocus(select)
}

test('[web-content-structure/R16-S9] The chosen course no longer exists', async () => {
  backend({
    [`GET ${COURSES}`]: inTurn(courseList(b2, b1), courseList(b3, b1)),
    [`POST ${COPY_2}`]: notFound,
    'POST teacher/courses/c3/lessons/copy': () => copied(),
  })
  open()
  const { dialog } = await openCopy()
  await ready()
  choose('c2')
  submitButton().focus()
  submit()
  await expectCourseGone(['English B1 (this course)', 'English B3'])
  expect(screen.getByRole('dialog')).toBe(dialog)

  button(en.lessons.copy.cancel).focus()
  submit()
  expect(copyCalls()).toHaveLength(1)
  expect(within(dialog).getByText('Choose a course.')).toBeTruthy()
  expect(select().getAttribute('aria-invalid')).toBe('true')
  await waitForFocus(select)

  choose('c3')
  expect(screen.queryByText('Choose a course.')).toBeNull()
  expect(alerts()).toEqual([])
  submit()
  await closed()
  expect(calls('POST', 'teacher/courses/c3/lessons/copy')).toHaveLength(1)
})

async function expectCourseNotFound() {
  await screen.findByText(en.lessons.courseNotFound)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('table')).toBeNull()
  await waitForFocus(heading)
}

test('[web-content-structure/R16-S10] The current course no longer exists', async () => {
  backend({ [`GET ${COURSES}`]: courseList(b2) })
  open()
  await openCopy()
  await expectCourseNotFound()
  reset()

  backend({
    [`GET ${COURSES}`]: inTurn(courseList(b2, b1), courseList(b3)),
    [`POST ${COPY_2}`]: notFound,
  })
  open()
  await openCopy()
  await ready()
  choose('c2')
  submit()
  await expectCourseNotFound()
  reset()

  const students = held()
  backend({ 'GET teacher/courses/c1/students': () => students.response })
  open()
  await openCopy()
  await ready()
  await act(async () => students.release(notFound()))
  await expectCourseNotFound()
})

test('[web-content-structure/R16-S11] Another failure shows the generic banner', async () => {
  const failures: Route[] = [
    serverError,
    () => Promise.reject(new TypeError('offline')),
  ]
  for (const [run, failure] of failures.entries()) {
    // the backend's text for a server error, the generic one when nothing answers
    const message = run === 0 ? en.errors.INTERNAL_ERROR : en.errors.generic
    backend({
      [`POST ${COPY_2}`]: inTurn(failure, failure, () => copied()),
    })
    open()
    await openCopy()
    await ready()
    choose('c2')
    submit()
    await screen.findByRole('alert')
    expect(alerts()).toEqual([message])
    expect(select().value).toBe('c2')
    await waitForFocus(submitButton())

    choose('c1')
    expect(alerts()).toEqual([])
    choose('c2')
    submit()
    await screen.findByRole('alert')
    expect(copyCalls()).toHaveLength(2)
    submit()
    await closed()
    expect(copyCalls()).toHaveLength(3)
    reset()
  }
})

test('[web-content-structure/R16-S12] The session ends during a request', async () => {
  const unauthenticated = () => problem(401, 'UNAUTHENTICATED')
  for (const route of [`GET ${COURSES}`, `POST ${COPY_1}`]) {
    backend({ [route]: unauthenticated })
    open()
    await openCopy()
    if (route.startsWith('POST')) {
      await ready()
      submit()
    }
    expect(
      await screen.findByRole('heading', { name: en.login.title }),
    ).toBeTruthy()
    expect(screen.getByText(en.login.sessionEnded)).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    reset()
  }
})

test('[web-content-structure/R16-S13] Cancel, close and Escape send no copy', async () => {
  const closers = [
    () => fireEvent.click(button(en.lessons.copy.cancel)),
    () => fireEvent.click(button(en.ui.closeDialog)),
    () => pressEscape(),
  ]
  for (const whileLoading of [false, true]) {
    for (const close of closers) {
      const late = held()
      backend({
        [`GET ${COURSES}`]: inTurn(
          whileLoading ? () => late.response : courseList(b2, b1),
          courseList(b2, b1),
        ),
      })
      open()
      const { opener } = await openCopy()
      if (!whileLoading) {
        await ready()
        choose('c2')
      }
      close()
      await closed()
      await waitForFocus(opener)
      // the current course is gone in the late answer: it must change nothing
      await act(async () => late.release(json({ items: [], total: 0 })))
      expect(screen.queryByText(en.lessons.courseNotFound)).toBeNull()
      expect(copyCalls()).toHaveLength(0)
      expect(rowTitles()).toEqual(['1Greetings', '2At the market'])
      expect(document.activeElement).toBe(opener)

      await openCopy()
      await ready()
      expect(calls('GET', COURSES)).toHaveLength(2)
      expect(select().value).toBe('c1')
      reset()
    }
  }

  // a pending list reload drops the row while the dialog is open
  for (const close of [closers[0], closers[2]]) {
    const reload = held()
    backend({
      [`GET ${LESSONS}`]: inTurn(
        () => json([greetings, market, past]),
        () => reload.response,
      ),
      [`PATCH ${LESSONS}/l3`]: notFound,
    })
    open()
    await loaded()
    fireEvent.click(rowButton('Past simple', 'Rename'))
    fireEvent.click(
      await screen.findByRole('button', { name: en.lessons.rename.submit }),
    )
    await closed()
    await openCopy()
    await ready()
    await act(async () => reload.release(json([{ ...market, position: 1 }])))
    expect(rowTitles()).toEqual(['1At the market'])
    close()
    await closed()
    await waitForFocus(button(en.lessons.add))
    expect(copyCalls()).toHaveLength(0)
    reset()
  }
})

test('[web-content-structure/R16-S14] The course list cannot be read after a 404', async () => {
  async function failTheReread(...retries: Route[]) {
    backend({
      [`GET ${COURSES}`]: inTurn(courseList(b2, b1), serverError, ...retries),
      [`POST ${COPY_2}`]: notFound,
    })
    open()
    await openCopy()
    await ready()
    choose('c2')
    submit()
    await screen.findByRole('button', { name: en.ui.tryAgain })
    expect(alerts()).toEqual(['Your courses could not be loaded.'])
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(dialogButtons()).toEqual(['Close dialog', 'Cancel', 'Try again'])
    await waitForFocus(button(en.ui.tryAgain))
    expect(rowTitles()).toEqual(['1Greetings', '2At the market'])
  }
  const retry = () => fireEvent.click(button(en.ui.tryAgain))

  await failTheReread(courseList(b2, b1))
  retry()
  await expectLessonGone()
  reset()

  await failTheReread(courseList(b3, b1))
  retry()
  await expectCourseGone(['English B1 (this course)', 'English B3'])
  reset()

  await failTheReread(courseList(b2))
  retry()
  await expectCourseNotFound()
  reset()

  await failTheReread(serverError)
  await act(async () => retry())
  expect(calls('GET', COURSES)).toHaveLength(3)
  expect(alerts()).toEqual(['Your courses could not be loaded.'])
  fireEvent.click(button(en.lessons.copy.cancel))
  await closed()
  expect(rowTitles()).toEqual(['1Greetings', '2At the market'])
  expect(calls('GET', LESSONS)).toHaveLength(1)
})

test('[web-content-structure/R16-S15] The source lesson and the chosen course are both gone', async () => {
  backend({
    [`GET ${COURSES}`]: inTurn(courseList(b2, b1), courseList(b1)),
    [`POST ${COPY_2}`]: notFound,
    [`POST ${COPY_1}`]: notFound,
  })
  open()
  await openCopy()
  await ready()
  choose('c2')
  submit()
  await expectCourseGone(['English B1 (this course)'])
  choose('c1')
  submit()
  await expectLessonGone()
  expect(copyCalls()).toHaveLength(2)
})

test('[web-content-structure/R16-S16] "Copy" is ignored while a row action is finishing', async () => {
  async function ignoredUntil(release: () => void) {
    const copy = rowButton('At the market')
    fireEvent.click(copy)
    expect(copy.disabled).toBe(false)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(calls('GET', COURSES)).toHaveLength(0)
    await act(async () => release())
    fireEvent.click(rowButton('At the market'))
    expect(await screen.findByRole('dialog')).toBeTruthy()
  }

  const move = held()
  backend({ [`PATCH ${LESSONS}/l1/position`]: () => move.response })
  open()
  await loaded()
  fireEvent.click(rowButton('Greetings', 'Down'))
  await ignoredUntil(() => move.release(json(lesson('l1', 'Greetings', 2))))
  reset()

  const reload = held()
  backend({
    [`GET ${LESSONS}`]: inTurn(
      () => json([greetings, market]),
      () => reload.response,
    ),
    [`GET ${LESSONS}/l1/delete-impact`]: () => json({ affectedStudents: 0 }),
    [`DELETE ${LESSONS}/l1`]: () => new Response(null, { status: 204 }),
  })
  open()
  await loaded()
  fireEvent.click(rowButton('Greetings', 'Delete'))
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.lessons.delete.confirm,
    }),
  )
  await closed()
  await ignoredUntil(() => reload.release(json([market])))
})

test('[web-content-structure/R16-S17] A pending list load does not drop the copy', async () => {
  async function copyHere() {
    await openCopy('At the market')
    await ready()
    submit()
    await closed()
    expect(rowTitles()).toEqual([
      '1Greetings',
      '2At the market',
      '3At the market',
    ])
    expect(statusTexts()).toEqual([
      'Lesson “At the market” copied to the end of this course.',
    ])
  }
  const copiedMarket = () => json(lesson('new', 'At the market', 3), 201)

  const retried = held()
  backend({
    [`GET ${LESSONS}`]: inTurn(
      () => json([greetings, market]),
      serverError,
      () => retried.response,
    ),
    [`PATCH ${LESSONS}/l1/position`]: () => json(lesson('l1', 'Greetings', 1)),
    [`POST ${COPY_1}`]: copiedMarket,
  })
  open()
  await loaded()
  fireEvent.click(rowButton('Greetings', 'Down'))
  const retry = await screen.findByRole('button', { name: en.ui.tryAgain })
  fireEvent.click(retry)
  expect(retry.getAttribute('aria-disabled')).toBe('true')
  await copyHere()
  await act(async () => retried.release(json([greetings, market])))
  expect(rowTitles()).toHaveLength(3)
  expect(alerts()).toEqual([en.lessons.loadFailed])
  expect(button(en.ui.tryAgain).getAttribute('aria-disabled')).toBeNull()
  reset()

  const reload = held()
  backend({
    [`GET ${LESSONS}`]: inTurn(
      () => json([greetings, market, past]),
      () => reload.response,
    ),
    [`PATCH ${LESSONS}/l3`]: notFound,
    [`POST ${COPY_1}`]: copiedMarket,
  })
  open()
  await loaded()
  fireEvent.click(rowButton('Past simple', 'Rename'))
  fireEvent.click(
    await screen.findByRole('button', { name: en.lessons.rename.submit }),
  )
  await closed()
  await copyHere()
  await act(async () => reload.release(json([greetings, market])))
  expect(rowTitles()).toHaveLength(3)
  expect(statusTexts()).toHaveLength(1)
  reset()

  // the load answers between the press and the 201, without and with the copy
  const newer = [lesson('l2', 'At the market', 1), lesson('l1', 'Greetings', 2)]
  for (const answered of [
    newer,
    [...newer, lesson('new', 'At the market', 3)],
  ]) {
    const load = held()
    const copy = held()
    backend({
      [`GET ${LESSONS}`]: inTurn(
        () => json([greetings, market]),
        serverError,
        () => load.response,
      ),
      [`PATCH ${LESSONS}/l1/position`]: () =>
        json(lesson('l1', 'Greetings', 1)),
      [`POST ${COPY_1}`]: () => copy.response,
    })
    open()
    await loaded()
    fireEvent.click(rowButton('Greetings', 'Down'))
    fireEvent.click(await screen.findByRole('button', { name: en.ui.tryAgain }))
    await openCopy('At the market')
    await ready()
    submit()
    await act(async () => load.release(json(answered)))
    expect(alerts()).toEqual([])
    await act(async () => copy.release(copiedMarket()))
    await closed()
    expect(rowTitles()).toEqual([
      '1At the market',
      '2Greetings',
      '3At the market',
    ])
    expect(statusTexts()).toEqual([
      'Lesson “At the market” copied to the end of this course.',
    ])
    reset()
  }
})

test('[web-content-structure/R16-S18] A late copy answer changes no other page', async () => {
  for (const run of ['back', 'students-404']) {
    const answer = held()
    const students = held()
    backend({
      [`POST ${COPY_1}`]: () => answer.response,
      'GET teacher/courses/c1/students': () => students.response,
      [`GET ${COURSES}`]: courseList(b2, b1),
    })
    open(['/teacher', '/teacher/courses/c1'])
    await openCopy()
    await ready()
    submit()
    if (run === 'back') {
      await act(async () => void navigate(-1))
      await waitFor(() => expect(pathname).toBe('/teacher'))
      await screen.findByRole('link', { name: 'English B1' })
    } else {
      await act(async () => students.release(notFound()))
      await screen.findByText(en.lessons.courseNotFound)
    }
    const focused = document.activeElement
    const requests = fetchMock.mock.calls.length
    const statuses = statusTexts()

    await act(async () => answer.release(copied(3)))

    expect(statusTexts()).toEqual(statuses)
    expect(document.body.textContent).not.toContain('copied')
    expect(screen.queryByRole('link', { name: /^Open/ })).toBeNull()
    expect(screen.queryByRole('row', { name: /Greetings/ })).toBeNull()
    expect(document.activeElement).toBe(focused)
    expect(fetchMock.mock.calls).toHaveLength(requests)
    expect(pathname).toBe(run === 'back' ? '/teacher' : '/teacher/courses/c1')
    reset()
  }
})

test('[web-content-structure/R18-S1] The dialog and the results read in Russian', async () => {
  await i18n.changeLanguage('ru')
  const source = lesson('l1', 'Приветствия', 1)
  const a1 = course('c1', 'Английский B1', 'ru', 'en')
  const a2 = course('c2', 'Английский B2', 'ru', 'en')
  const english = /Copy|Course|course|lesson|Cancel|Close|Loading|Try again/
  const noEnglish = () => expect(document.body.textContent).not.toMatch(english)
  function setup(routes: Record<string, Route>) {
    backend({
      'GET teacher/courses/c1': () => json(a1),
      [`GET ${LESSONS}`]: () => json([source]),
      [`GET ${COURSES}`]: courseList(a2, a1),
      ...routes,
    })
    open()
  }
  async function openRu() {
    const copy = await screen.findByRole('button', {
      name: 'Копировать: Приветствия',
    })
    expect(copy.textContent).toBe('Копировать')
    fireEvent.click(copy)
    return screen.findByRole('dialog')
  }
  const body = 'Ученики не увидят копию, пока вы не откроете её для них.'
  const field = () =>
    screen.findByRole<HTMLSelectElement>('combobox', { name: 'Курс' })
  const press = () => fireEvent.click(button('Копировать урок'))
  const pick = async (id: string) =>
    fireEvent.change(await field(), { target: { value: id } })

  // loading, ready and a held copy
  const list = held()
  const copyAnswer = held()
  setup({
    [`GET ${COURSES}`]: () => list.response,
    [`POST ${COPY_1}`]: () => copyAnswer.response,
  })
  const dialog = await openRu()
  expect(
    within(dialog).getByRole('heading', {
      name: 'Копировать урок «Приветствия»',
    }),
  ).toBeTruthy()
  expect(within(dialog).getByText('Загрузка…')).toBeTruthy()
  expect(within(dialog).getByText(body)).toBeTruthy()
  noEnglish()
  await act(async () => list.release(json({ items: [a2, a1], total: 2 })))
  expect(
    within(await field())
      .getAllByRole('option')
      .map((option) => option.textContent),
  ).toEqual(['Английский B1 (этот курс)', 'Английский B2'])
  expect(button('Отмена')).toBeTruthy()
  press()
  expect(button('Копирование…')).toBeTruthy()
  noEnglish()
  await act(async () =>
    copyAnswer.release(json(lesson('new', 'Приветствия', 2), 201)),
  )
  expect(statusTexts()).toEqual([
    'Урок «Приветствия» скопирован в конец этого курса.',
  ])
  noEnglish()
  reset()

  // a failed load
  setup({ [`GET ${COURSES}`]: serverError })
  await openRu()
  expect(
    await screen.findByText('Не удалось загрузить список курсов.'),
  ).toBeTruthy()
  expect(button('Повторить попытку')).toBeTruthy()
  noEnglish()
  reset()

  // a copy into the other course, and the limit
  setup({
    [`POST ${COPY_2}`]: inTurn(
      () => problem(409, 'LESSON_LIMIT_REACHED'),
      () => json(lesson('new', 'Приветствия', 1), 201),
    ),
  })
  await openRu()
  await pick('c2')
  press()
  expect(
    await screen.findByText(
      'В курсе «Английский B2» достигнут предел числа уроков. Выберите другой курс или удалите там урок.',
    ),
  ).toBeTruthy()
  noEnglish()
  press()
  await closed()
  expect(statusTexts()).toEqual([
    'Урок «Приветствия» скопирован в курс «Английский B2».',
  ])
  expect(
    screen.getByRole('link', { name: 'Открыть курс «Английский B2»' }),
  ).toBeTruthy()
  noEnglish()
  reset()

  // a gone lesson
  setup({ [`POST ${COPY_1}`]: notFound })
  await openRu()
  await field()
  press()
  expect(await screen.findByText('Этого урока больше нет.')).toBeTruthy()
  expect(screen.queryByText(body)).toBeNull()
  expect(button('Закрыть').textContent).toBe('Закрыть')
  noEnglish()
  reset()

  // a gone course, then a press with no course chosen
  setup({
    [`GET ${COURSES}`]: inTurn(courseList(a2, a1), courseList(a1)),
    [`POST ${COPY_2}`]: notFound,
  })
  await openRu()
  await pick('c2')
  press()
  expect(
    await screen.findByText(
      'Курса «Английский B2» больше нет. Список обновлён.',
    ),
  ).toBeTruthy()
  expect((await field()).selectedOptions[0].textContent).toBe('Выберите курс…')
  press()
  expect(await screen.findByText('Выберите курс.')).toBeTruthy()
  noEnglish()

  // the shipped text keeps each one-letter word with the next (the test import does not)
  const raw = JSON.parse(
    readFileSync(`${import.meta.dirname}/../i18n/ru.json`, 'utf8'),
  ) as { lessons: Record<string, string> & { copy: Record<string, string> } }
  for (const text of [
    raw.lessons.copy.limit,
    raw.lessons.copied,
    raw.lessons.copiedTo,
  ]) {
    expect(text).toMatch(/в\u00a0/i)
    expect(text).not.toMatch(/(?<![\p{L}\p{N}_-])\p{Script=Cyrillic} /u)
  }
})

test('[web-content-structure/R17-S16] A lesson copy refused for the languages says so in the dialog', async () => {
  // the move run of this scenario is in MoveItem.test.tsx
  backend({
    [`POST ${COPY_1}`]: () => problem(409, 'LANGUAGE_PAIR_MISMATCH'),
  })
  open()
  await openCopy()
  await ready()

  submit()

  await waitFor(() =>
    expect(alerts()).toEqual([
      'The course languages do not match. Choose a course with the same languages.',
    ]),
  )
  expect(screen.getByRole('dialog').contains(screen.getByRole('alert'))).toBe(
    true,
  )
})
