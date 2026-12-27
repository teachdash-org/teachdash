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
import { MemoryRouter, useLocation, useNavigationType } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import i18n from '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { waitForFocus } from '../test-focus'
import { statusTexts } from '../test-status'

// The move of an item (web-content-structure R17): the dialog's selects and a move inside the
// lesson, on the real lesson page.

// The builder reads two widths: 64rem and 80rem (the tree in place).
const realMatchMedia = window.matchMedia
const mediaListeners = new Set<() => void>()
let viewport = 1280

function matchMediaStub(query: string): MediaQueryList {
  const rem = Number(/min-width: (\d+)rem/.exec(query)?.[1] ?? NaN)
  return {
    media: query,
    onchange: null,
    get matches() {
      return Number.isNaN(rem) ? false : viewport >= rem * 16
    },
    addEventListener: (_type: string, listener: () => void) =>
      mediaListeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) =>
      mediaListeners.delete(listener),
    dispatchEvent: () => false,
    addListener() {},
    removeListener() {},
  } as unknown as MediaQueryList
}

function setViewport(width: number) {
  viewport = width
  act(() => mediaListeners.forEach((listener) => listener()))
}

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  window.matchMedia = matchMediaStub
  viewport = 1280
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
})

afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  window.matchMedia = realMatchMedia
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problem(status: number, code = 'NOT_FOUND') {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

const serverError = () => problem(500, 'INTERNAL_ERROR')

function row(id: string, title: string, position: number) {
  return { id, title, position, createdAt: '', updatedAt: '' }
}

function theory(id: string, title: string | null, position = 1) {
  return {
    id,
    type: 'theory',
    title,
    payload: { text: `Text of ${id}` },
    position,
    version: 1,
    createdAt: '',
    updatedAt: '',
  }
}

function course(
  id: string,
  title: string,
  instructionLanguage = 'en',
  targetLanguage: string | null = 'en',
) {
  return { id, title, instructionLanguage, targetLanguage }
}

const teacher = {
  id: '1',
  name: 'Anna Smith',
  email: 'anna@example.com',
  role: 'TEACHER',
  timeZone: 'UTC',
}

const b1 = course('c1', 'English B1')
const b2 = course('c2', 'English B2')

const greetings = row('l1', 'Greetings', 1)
const market = row('l2', 'At the market', 2)

const vocabulary = row('p1', 'Vocabulary', 1)
const dialogues = row('p2', 'Dialogues', 2)
const quiz = row('p3', 'Quiz', 3)
const prices = row('p9', 'Prices', 1)
const bargaining = row('p10', 'Bargaining', 2)

const COURSES = 'GET teacher/courses?page=0&size=100'
const LESSONS_GET = 'GET teacher/courses/c1/lessons'
const lessonsOf = (courseId: string) =>
  `GET teacher/courses/${courseId}/lessons`
const partsOf = (courseId: string, lessonId: string) =>
  `GET teacher/courses/${courseId}/lessons/${lessonId}/parts`
const PARTS = partsOf('c1', 'l1')
const itemsKey = (partId: string) => `${PARTS}/${partId}/items`
const itemPath = (partId: string, itemId: string) =>
  `teacher/courses/c1/lessons/l1/parts/${partId}/items/${itemId}`
const MOVE = `POST ${itemPath('p1', 'i1')}/move`

type Route = (init: RequestInit) => Response | Promise<Response>

function courseList(...courses: unknown[]) {
  return () => json({ items: courses, total: courses.length })
}

// The items of each part of the lesson as the backend holds them.
let stored: Record<string, ReturnType<typeof theory>[]>
let routes: Record<string, Route>

// Answers by "METHOD path"; a later call adds to (and replaces) the routes.
function backend(more: Record<string, Route> = {}) {
  Object.assign(routes, more)
}

function reset() {
  cleanup()
  fetchMock.mockReset()
  stored = {
    p1: [theory('i1', 'Theory'), theory('i3', 'Rules', 2)],
    p2: [theory('i2', 'Small talk')],
    p3: [],
  }
  routes = {
    'GET me': () => json(teacher),
    'GET teacher/courses/c1': () => json(b1),
    [COURSES]: courseList(b2, b1),
    [LESSONS_GET]: () =>
      json([
        { ...greetings, partCount: 3, itemCount: 3 },
        { ...market, partCount: 2, itemCount: 0 },
      ]),
    [lessonsOf('c2')]: () => json([row('l7', 'Travel', 1)]),
    [PARTS]: () => json([vocabulary, dialogues, quiz]),
    [partsOf('c1', 'l2')]: () => json([prices, bargaining]),
    [partsOf('c2', 'l7')]: () => json([row('p70', 'Words', 1)]),
    ...Object.fromEntries(
      ['p1', 'p2', 'p3'].map((id) => [itemsKey(id), () => json(stored[id])]),
    ),
  }
  fetchMock.mockImplementation((url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    const route = routes[key]
    return Promise.resolve(route ? route(init) : serverError())
  })
}

beforeEach(reset)

// A move of i1 to `partId` that the backend carries out.
function moveTo(partId: string): Route {
  return () => {
    const item = stored.p1.find((entry) => entry.id === 'i1')!
    stored.p1 = stored.p1.filter((entry) => entry !== item)
    const moved = { ...item, position: stored[partId].length + 1 }
    stored[partId] = [...stored[partId], moved]
    return json(moved)
  }
}

// A request that answers when `release` is called.
function held(answer: Route) {
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  return {
    route: (async (init) => {
      await gate
      return answer(init)
    }) as Route,
    release: () => act(async () => release()),
  }
}

function calls(key: string) {
  return fetchMock.mock.calls.filter(
    (call) =>
      `${(call[1] as RequestInit | undefined)?.method ?? 'GET'} ${String(call[0]).replace('/api/', '')}` ===
      key,
  )
}

function moveCalls() {
  return fetchMock.mock.calls.filter((call) =>
    String(call[0]).endsWith('/move'),
  )
}

const seen: { search?: string; navigation?: string } = {}
function Probe() {
  const location = useLocation()
  const navigation = useNavigationType()
  useLayoutEffect(() => {
    seen.search = location.search
    seen.navigation = navigation
  })
  return null
}

// The router applies a new address as a React transition, so it can lag behind the rows,
// the dialog and the status of the same answer: wait for it before reading it or acting.
const addressBecomes = (search: string) =>
  waitFor(() => expect(seen.search).toBe(search))

function open(itemId: string | null = 'i1') {
  const query = itemId === null ? '' : `?item=${itemId}`
  return render(
    <MemoryRouter initialEntries={[`/teacher/courses/c1/lessons/l1${query}`]}>
      <App />
      <Probe />
    </MemoryRouter>,
  )
}

const main = () => screen.getByRole('main')
const moveButton = (title = 'Theory') =>
  screen.getByRole<HTMLButtonElement>('button', { name: `Move: ${title}` })
const itemRow = (id: string) =>
  document.querySelector<HTMLButtonElement>(`[data-item-id="${id}"]`)!
const rowsOf = (partId: string) =>
  Array.from(
    document.querySelectorAll<HTMLElement>(
      `[data-part-id="${partId}"] [data-item-id]`,
    ),
    (element) => element.dataset.itemId,
  )

// The page with the item's head and the rows of every part that answers.
async function loaded(title = 'Theory') {
  await screen.findByRole('button', { name: `Move: ${title}` })
}

// The count line of the open lesson's row in the tree.
function lessonCounts(title = 'Greetings') {
  const tree = screen.getByRole('navigation', { name: en.tree.label })
  const link = within(tree).getByRole('link', { name: title })
  return link
    .closest('li')!
    .querySelector(':scope > p')
    ?.textContent.replaceAll('\u00a0', ' ')
}

const dialog = () =>
  screen.getByRole('dialog', { name: /^Move “/ }) as HTMLDialogElement
const noMoveDialog = () =>
  expect(screen.queryByRole('dialog', { name: /^Move “/ })).toBeNull()
const select = (name: string) =>
  within(dialog()).getByRole<HTMLSelectElement>('combobox', { name })
const courseSelect = () => select(en.coursePicker.field)
const lessonSelect = () => select(en.items.moveTo.lesson)
const partSelect = () => select(en.items.moveTo.part)
const options = (element: HTMLSelectElement) =>
  Array.from(element.options)
    .filter((option) => option.value !== '')
    .map((option) => option.textContent)
const chosen = (element: HTMLSelectElement) =>
  element.options[element.selectedIndex]?.textContent
const dialogButton = (name: string) =>
  within(dialog()).getByRole<HTMLButtonElement>('button', { name })
const cancel = () => dialogButton(en.items.moveTo.cancel)
const submit = () => dialogButton(en.items.moveTo.submit)
const choose = (element: HTMLSelectElement, value: string) =>
  fireEvent.change(element, { target: { value } })

function escape() {
  fireEvent(dialog(), new Event('cancel', { cancelable: true }))
}

async function openDialog(title = 'Theory') {
  fireEvent.click(moveButton(title))
  await waitFor(() => expect(courseSelect().disabled).toBe(false))
  await waitFor(() => expect(partSelect().disabled).toBe(false))
}

test('[web-content-structure/R17-S1] "Move" opens the dialog with the current course and lesson chosen', async () => {
  // run 1: a titled item; run 2: an item with no title of the type Theory
  for (const title of ['Theory', null]) {
    reset()
    stored.p1 = [theory('i1', title)]
    open()
    await loaded()

    // when
    await openDialog()

    // then
    expect(dialog()).toBe(screen.getByRole('dialog', { name: 'Move “Theory”' }))
    for (const element of [courseSelect(), lessonSelect(), partSelect()]) {
      expect(element.tagName).toBe('SELECT')
    }
    expect(chosen(courseSelect())).toBe('English B1 (this course)')
    expect(chosen(lessonSelect())).toBe('Greetings (this lesson)')
    expect(chosen(partSelect())).toBe('Choose a part…')
    expect(options(partSelect())).toEqual(['Dialogues', 'Quiz'])
    expect(cancel()).toBeTruthy()
    expect(submit().type).toBe('submit')
    expect(moveCalls()).toEqual([])
  }
})

test('[web-content-structure/R17-S2] The selects depend on one another', async () => {
  // given a course en/ru with courses of other language pairs beside it
  const ru = course('c1', 'Русский для начинающих', 'en', 'ru')
  const ru2 = course('c2', 'Русский 2', 'en', 'ru')
  const others = [
    course('c3', 'English B1', 'en', 'en'),
    course('c4', 'Литература 9 класс', 'ru', null),
    course('c5', 'Reading', 'en', null),
  ]
  const slow = held(() => json([row('p70', 'Разминка', 1)]))
  backend({
    'GET teacher/courses/c1': () => json(ru),
    [COURSES]: courseList(...others, ru2, ru),
    [LESSONS_GET]: () => json([greetings, market]),
    [lessonsOf('c2')]: () =>
      json([row('l7', 'Падежи', 1), row('l8', 'Слова', 2)]),
    [partsOf('c2', 'l7')]: () =>
      json([row('p71', 'Разминка', 1), row('p72', 'Итоги', 2)]),
    [partsOf('c2', 'l8')]: () => json([row('p81', 'Новые', 1)]),
  })
  open()
  await loaded()
  await openDialog()

  // then only the current course and the one with the same pair are offered
  expect(options(courseSelect())).toEqual([
    'Русский для начинающих (this course)',
    'Русский 2',
  ])

  // when another course is chosen: its lessons load, "Lesson" and "Part" are reset
  choose(courseSelect(), 'c2')
  await waitFor(() => expect(lessonSelect().disabled).toBe(false))
  expect(calls(lessonsOf('c2'))).toHaveLength(1)
  expect(chosen(lessonSelect())).toBe('Choose a lesson…')
  expect(partSelect().disabled).toBe(true)
  expect(chosen(partSelect())).toBe('Choose a part…')
  expect(dialogButton(en.items.moveTo.continue)).toBeTruthy()

  // when a lesson with two parts is chosen: nothing is preselected
  choose(lessonSelect(), 'l7')
  await waitFor(() => expect(partSelect().disabled).toBe(false))
  expect(chosen(partSelect())).toBe('Choose a part…')
  expect(options(partSelect())).toEqual(['Разминка', 'Итоги'])

  // when another lesson with one part: that part is preselected
  choose(lessonSelect(), 'l8')
  await waitFor(() => expect(chosen(partSelect())).toBe('Новые'))
  expect(dialogButton(en.items.moveTo.continue)).toBeTruthy()

  // when the current course again: the lesson is reset, two candidates
  choose(courseSelect(), 'c1')
  await waitFor(() => expect(lessonSelect().disabled).toBe(false))
  expect(chosen(lessonSelect())).toBe('Choose a lesson…')
  expect(partSelect().disabled).toBe(true)
  expect(dialogButton(en.items.moveTo.continue)).toBeTruthy()
  // and the current lesson sends at once
  choose(lessonSelect(), 'l1')
  await waitFor(() => expect(partSelect().disabled).toBe(false))
  expect(submit()).toBeTruthy()

  // and a late answer for a lesson no longer chosen changes nothing
  backend({ [partsOf('c1', 'l2')]: slow.route })
  choose(lessonSelect(), 'l2')
  expect(chosen(partSelect())).toBe(en.ui.loading)
  choose(lessonSelect(), 'l1')
  await waitFor(() => expect(partSelect().disabled).toBe(false))
  await slow.release()
  expect(options(partSelect())).toEqual(['Dialogues', 'Quiz'])
  expect(chosen(partSelect())).toBe('Choose a part…')

  // nor does a late lessons answer of a course no longer chosen
  const lateLessons = held(() => json([row('l7', 'Падежи', 1)]))
  backend({ [lessonsOf('c2')]: lateLessons.route })
  choose(courseSelect(), 'c2')
  choose(courseSelect(), 'c1')
  await waitFor(() => expect(lessonSelect().disabled).toBe(false))
  await lateLessons.release()
  expect(options(lessonSelect())).toEqual([
    'Greetings (this lesson)',
    'At the market',
  ])

  // nor a late parts answer of the course left, also one that says its lesson is gone
  const lateParts = held(() => problem(404))
  backend({
    [lessonsOf('c2')]: () =>
      json([row('l7', 'Падежи', 1), row('l8', 'Слова', 2)]),
    [partsOf('c2', 'l7')]: lateParts.route,
  })
  choose(courseSelect(), 'c2')
  await waitFor(() => expect(lessonSelect().disabled).toBe(false))
  choose(lessonSelect(), 'l7')
  choose(courseSelect(), 'c1')
  await waitFor(() => expect(lessonSelect().disabled).toBe(false))
  await lateParts.release()
  expect(within(dialog()).queryByRole('alert')).toBeNull()
  expect(chosen(courseSelect())).toBe('Русский для начинающих (this course)')

  // run 2: a course with no target matches only courses without one
  reset()
  const literature = course('c1', 'Литература 9 класс', 'ru', null)
  backend({
    'GET teacher/courses/c1': () => json(literature),
    [COURSES]: courseList(
      course('c2', 'Литература 10 класс', 'ru', null),
      course('c3', 'Russian', 'en', 'ru'),
      course('c5', 'Reading', 'en', null),
      literature,
    ),
  })
  open()
  await loaded()
  await openDialog()
  expect(options(courseSelect())).toEqual([
    'Литература 9 класс (this course)',
    'Литература 10 класс',
  ])
})

test('[web-content-structure/R17-S3] Lists that are loading', async () => {
  // run 1: all three requests held
  open()
  await loaded()
  const courses = held(courseList(b2, b1))
  const lessons = held(() => json([greetings, market]))
  const parts = held(() => json([vocabulary, dialogues, quiz]))
  backend({
    [COURSES]: courses.route,
    [LESSONS_GET]: lessons.route,
    [PARTS]: parts.route,
  })
  fireEvent.click(moveButton())

  // then all three selects are there, disabled with "Loading…", the primary disabled
  for (const element of [courseSelect(), lessonSelect(), partSelect()]) {
    expect(element.disabled).toBe(true)
    expect(chosen(element)).toBe(en.ui.loading)
  }
  expect(submit().disabled).toBe(true)
  expect(document.activeElement).toBe(cancel())

  // focus on "Cancel" moves to "Course" once it is loaded
  await courses.release()
  await waitForFocus(() => courseSelect())
  expect(chosen(lessonSelect())).toBe(en.ui.loading)
  expect(submit().disabled).toBe(true)
  await lessons.release()
  await parts.release()
  await waitFor(() => expect(submit().disabled).toBe(false))

  // else it stays
  fireEvent.click(cancel())
  const again = held(courseList(b2, b1))
  backend({ [COURSES]: again.route })
  fireEvent.click(moveButton())
  dialogButton(en.ui.closeDialog).focus()
  await again.release()
  await waitFor(() => expect(courseSelect().disabled).toBe(false))
  expect(document.activeElement).toBe(dialogButton(en.ui.closeDialog))

  // run 2: only the lessons of a newly chosen course held
  const travel = held(() => json([row('l7', 'Travel', 1)]))
  backend({ [lessonsOf('c2')]: travel.route })
  choose(courseSelect(), 'c2')
  expect(lessonSelect().disabled).toBe(true)
  expect(chosen(lessonSelect())).toBe(en.ui.loading)
  expect(partSelect().disabled).toBe(true)
  expect(chosen(partSelect())).toBe('Choose a part…')
  expect(dialogButton(en.items.moveTo.continue).disabled).toBe(true)
})

test('[web-content-structure/R17-S4] A list that fails to load can be retried', async () => {
  const runs = [
    {
      key: COURSES,
      message: 'Your courses could not be loaded.',
      select: courseSelect,
      placeholder: 'Choose a course…',
      ok: courseList(b2, b1),
    },
    {
      key: LESSONS_GET,
      message: 'Lessons and parts could not be loaded.',
      select: lessonSelect,
      placeholder: 'Choose a lesson…',
      ok: () => json([greetings, market]),
    },
    {
      key: PARTS,
      message: 'Lessons and parts could not be loaded.',
      select: partSelect,
      placeholder: 'Choose a part…',
      ok: () => json([vocabulary, dialogues, quiz]),
    },
  ]
  for (const run of runs) {
    reset()
    open()
    await loaded()
    backend({ [run.key]: serverError })

    // when the dialog is opened
    fireEvent.click(moveButton())

    // then the alert, "Try again" in the primary's place and the failed select disabled
    const alert = await within(dialog()).findByRole('alert')
    expect(alert.textContent).toBe(run.message)
    const retry = dialogButton(en.ui.tryAgain)
    expect(
      alert.compareDocumentPosition(retry) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      within(dialog()).queryByRole('button', {
        name: en.items.moveTo.submit,
      }),
    ).toBeNull()
    expect(run.select().disabled).toBe(true)
    expect(chosen(run.select())).toBe(run.placeholder)
    if (run.key !== PARTS) {
      await waitFor(() => expect(partSelect().disabled).toBe(true))
      expect(chosen(partSelect())).toBe('Choose a part…')
    }

    // a pending retry keeps focus and ignores presses; a failed one keeps the alert
    const failing = held(serverError)
    backend({ [run.key]: failing.route })
    const before = calls(run.key).length
    retry.focus()
    fireEvent.click(retry)
    expect(retry.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(retry)
    expect(calls(run.key)).toHaveLength(before + 1)
    expect(document.activeElement).toBe(retry)
    await failing.release()
    await waitFor(() => expect(retry.getAttribute('aria-disabled')).toBeNull())
    expect(within(dialog()).getByRole('alert').textContent).toBe(run.message)

    // a successful retry: no alert, the primary back, focus on "Course"
    backend({ [run.key]: run.ok })
    fireEvent.click(retry)
    await waitFor(() =>
      expect(within(dialog()).queryByRole('alert')).toBeNull(),
    )
    await waitForFocus(() => courseSelect())
    expect(submit().disabled).toBe(false)
  }

  // and choosing another lesson or course removes the alert and loads that choice
  reset()
  open()
  await loaded()
  backend({ [PARTS]: serverError })
  fireEvent.click(moveButton())
  await within(dialog()).findByRole('alert')
  await waitFor(() => expect(lessonSelect().disabled).toBe(false))
  choose(lessonSelect(), 'l2')
  await waitFor(() => expect(options(partSelect())).toHaveLength(2))
  expect(within(dialog()).queryByRole('alert')).toBeNull()
  cleanup()

  reset()
  open()
  await loaded()
  backend({ [LESSONS_GET]: serverError })
  fireEvent.click(moveButton())
  await within(dialog()).findByRole('alert')
  await waitFor(() => expect(courseSelect().disabled).toBe(false))
  choose(courseSelect(), 'c2')
  await waitFor(() => expect(chosen(lessonSelect())).toBe('Travel'))
  expect(within(dialog()).queryByRole('alert')).toBeNull()
})

test('[web-content-structure/R17-S5] No other part, no lesson, and a press with nothing chosen', async () => {
  // given the current lesson with only the item's part, a lesson with no part and a matching
  // course with no lesson
  backend({
    [PARTS]: () => json([vocabulary]),
    [partsOf('c1', 'l2')]: () => json([]),
    [lessonsOf('c2')]: () => json([]),
  })
  open()
  await loaded()
  await openDialog()

  const pressed = async (element: HTMLSelectElement, message: string) => {
    fireEvent.click(
      within(dialog()).getByRole('button', {
        name: /^(Move item|Continue)$/,
      }),
    )
    await waitForFocus(element)
    expect(element.getAttribute('aria-invalid')).toBe('true')
    expect(element).toBe(
      within(dialog()).getByRole('combobox', { description: message }),
    )
    expect(moveCalls()).toEqual([])
  }
  const described = (element: HTMLSelectElement) =>
    (element.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent)

  // the current lesson has no other part
  expect(described(partSelect())).toEqual(['This lesson has no other part.'])
  fireEvent.click(submit())
  await waitForFocus(partSelect())
  expect(partSelect().getAttribute('aria-invalid')).toBe('true')
  expect(described(partSelect())).toEqual([
    'Choose a part.',
    'This lesson has no other part.',
  ])

  // another lesson with no part; the new choice removes the field error
  choose(lessonSelect(), 'l2')
  expect(partSelect().getAttribute('aria-invalid')).toBeNull()
  await waitFor(() => expect(partSelect().disabled).toBe(false))
  expect(described(partSelect())).toEqual(['This lesson has no other part.'])

  // a course with no lessons
  choose(courseSelect(), 'c2')
  await waitFor(() => expect(lessonSelect().disabled).toBe(false))
  expect(described(lessonSelect())).toEqual(['This course has no lessons.'])
  fireEvent.click(dialogButton(en.items.moveTo.continue))
  await waitForFocus(lessonSelect())
  expect(lessonSelect().getAttribute('aria-invalid')).toBe('true')
  expect(described(lessonSelect())).toEqual([
    'Choose a lesson.',
    'This course has no lessons.',
  ])
  expect(moveCalls()).toEqual([])
  choose(courseSelect(), 'c1')
  expect(lessonSelect().getAttribute('aria-invalid')).toBeNull()

  // several candidates and none chosen
  reset()
  open()
  await loaded()
  await openDialog()
  await pressed(partSelect(), 'Choose a part.')
  choose(partSelect(), 'p2')
  expect(partSelect().getAttribute('aria-invalid')).toBeNull()
})

test('[web-content-structure/R17-S6] The move is a POST of the three target ids, with no position', async () => {
  backend({ [MOVE]: moveTo('p2') })
  open()
  await loaded()
  await openDialog()
  choose(partSelect(), 'p2')
  fireEvent.click(submit())

  await waitFor(() => expect(moveCalls()).toHaveLength(1))
  const [url, init] = moveCalls()[0] as [string, RequestInit]
  expect(url).toBe(`/api/${itemPath('p1', 'i1')}/move`)
  expect(init.method).toBe('POST')
  expect(JSON.parse(init.body as string)).toEqual({
    targetCourseId: 'c1',
    targetLessonId: 'l1',
    targetPartId: 'p2',
  })
})

test('[web-content-structure/R17-S6] A move to another part of the same lesson keeps the item selected', async () => {
  backend({ [MOVE]: moveTo('p2') })
  open()
  await loaded()
  await waitFor(() => expect(rowsOf('p2')).toEqual(['i2']))
  expect(lessonCounts()).toBe('3 parts, 3 items')
  await openDialog()
  choose(partSelect(), 'p2')
  const reads = [itemsKey('p1'), itemsKey('p2')].map((key) => calls(key).length)

  fireEvent.click(submit())

  // then no confirm step, the dialog closes and the row is last in "Dialogues"
  await waitFor(noMoveDialog)
  expect(rowsOf('p1')).toEqual(['i3'])
  expect(rowsOf('p2')).toEqual(['i2', 'i1'])
  expect(
    Array.from(
      main().querySelectorAll('[data-part-id]'),
      (part) => /\d\u00a0items?/.exec(part.textContent)?.[0],
    ).slice(0, 2),
  ).toEqual(['1\u00a0item', '2\u00a0items'])
  // the item stays selected with the same title and text
  expect(itemRow('i1').getAttribute('aria-current')).toBeTruthy()
  expect(seen.search).toBe('?item=i1')
  expect(screen.getByText('Item 2 of 2 in “Dialogues”')).toBeTruthy()
  expect(
    screen.getByLabelText<HTMLInputElement>(en.items.editor.titleLabel).value,
  ).toBe('Theory')
  expect(screen.getByDisplayValue('Text of i1')).toBeTruthy()
  // both parts' items are requested again
  expect(
    [itemsKey('p1'), itemsKey('p2')].map((key) => calls(key).length),
  ).toEqual(reads.map((count) => count + 1))
  // the status is announced with no visible banner, and focus is on "Move"
  const said = screen
    .getAllByRole('status')
    .filter((status) => status.textContent === 'Item moved to “Dialogues”.')
  expect(said).toHaveLength(1)
  expect(said[0].querySelector('svg, p')).toBeNull()
  await waitForFocus(() => moveButton())
})

test('[web-content-structure/R17-S9] From the first step, leaving the dialog sends nothing', async () => {
  const leave = [
    () => fireEvent.click(cancel()),
    escape,
    () => fireEvent.click(dialogButton(en.ui.closeDialog)),
  ]
  for (const close of leave) {
    reset()
    open()
    await loaded()
    moveButton().focus()
    await openDialog()
    choose(partSelect(), 'p2')

    close()

    noMoveDialog()
    expect(moveCalls()).toEqual([])
    expect(rowsOf('p1')).toEqual(['i1', 'i3'])
    expect(document.activeElement).toBe(moveButton())
  }

  // the window crosses 64rem while the dialog is open: the head is built again
  reset()
  open()
  await loaded()
  const before = moveButton()
  before.focus()
  await openDialog()
  setViewport(400)
  fireEvent.click(cancel())
  await waitForFocus(() => moveButton())
  expect(moveButton()).not.toBe(before)
})

test('[web-content-structure/R17-S10] From the first step, the dialog is locked while the move runs', async () => {
  const move = held(moveTo('p2'))
  backend({ [MOVE]: move.route })
  open()
  await loaded()
  await openDialog()
  choose(partSelect(), 'p2')
  const button = submit()

  // when pressed twice, then Escape and the close button
  fireEvent.click(button)
  fireEvent.click(button)
  escape()
  fireEvent.click(dialogButton(en.ui.closeDialog))

  // then one request, the busy primary and everything disabled
  expect(moveCalls()).toHaveLength(1)
  expect(button.disabled).toBe(true)
  expect(button.getAttribute('aria-busy')).toBe('true')
  expect(within(button).getByText('Moving…')).toBeTruthy()
  for (const element of [courseSelect(), lessonSelect(), partSelect()]) {
    expect(element.disabled).toBe(true)
  }
  expect(cancel().disabled).toBe(true)
  expect(dialogButton(en.ui.closeDialog).disabled).toBe(true)

  await move.release()
  await waitFor(noMoveDialog)
})

test('[web-content-structure/R17-S14] Unsaved changes are asked about first', async () => {
  open()
  await loaded()
  const title = () =>
    screen.getByLabelText<HTMLInputElement>(en.items.editor.titleLabel)
  const text = () =>
    screen.getByLabelText<HTMLTextAreaElement>(en.items.theory.textLabel)
  fireEvent.change(title(), { target: { value: 'Changed' } })
  fireEvent.change(text(), { target: { value: 'New text' } })
  const ask = () => screen.getByRole('dialog', { name: en.items.discard.title })

  // the first press asks, with no move dialog; "Keep editing" keeps the typed values
  moveButton().focus()
  fireEvent.click(moveButton())
  expect(ask()).toBeTruthy()
  noMoveDialog()
  fireEvent.click(
    within(ask()).getByRole('button', { name: en.items.discard.cancel }),
  )
  expect(title().value).toBe('Changed')
  expect(text().value).toBe('New text')
  await waitForFocus(() => moveButton())

  // "Discard changes" shows the saved version and opens the move dialog
  fireEvent.click(moveButton())
  fireEvent.click(
    within(ask()).getByRole('button', { name: en.items.discard.confirm }),
  )
  await waitFor(() => expect(dialog()).toBeTruthy())
  expect(title().value).toBe('Theory')
  expect(text().value).toBe('Text of i1')
  fireEvent.click(cancel())
  expect(title().value).toBe('Theory')
  await waitForFocus(() => moveButton())
})

test('[web-content-structure/R17-S23] A move into a part whose items are not loaded takes the row away, with a status', async () => {
  for (const state of ['loading', 'failed'] as const) {
    reset()
    stored.p1 = [theory('i3', 'A'), theory('i1', 'B', 2), theory('i4', 'C', 3)]
    stored.p2 = []
    const slow = held(() => json(stored.p2))
    backend({
      [itemsKey('p2')]: state === 'loading' ? slow.route : serverError,
      [MOVE]: moveTo('p2'),
    })
    open()
    await loaded('B')
    await waitFor(() => expect(rowsOf('p1')).toEqual(['i3', 'i1', 'i4']))
    const counts = lessonCounts()
    expect(counts).toBe('3 parts, 3 items')
    await openDialog('B')
    choose(partSelect(), 'p2')
    const reads = [itemsKey('p1'), itemsKey('p2')].map(
      (key) => calls(key).length,
    )
    // the items of "Dialogues" requested after the move are held too
    const after = held(() => json(stored.p2))
    backend({ [itemsKey('p2')]: after.route })

    fireEvent.click(submit())

    await waitFor(noMoveDialog)
    await waitFor(() => expect(rowsOf('p1')).toEqual(['i3', 'i4']))
    await addressBecomes('')
    expect(seen.navigation).toBe('REPLACE')
    expect(screen.queryByRole('button', { name: /^Move: / })).toBeNull()
    expect(statusTexts()).not.toContain(en.items.deleted)
    expect(
      [itemsKey('p1'), itemsKey('p2')].map((key) => calls(key).length),
    ).toEqual(reads.map((count) => count + 1))
    // a visible status in the outline, with no link
    await waitFor(() =>
      expect(statusTexts()).toContain('Item moved to “Dialogues”.'),
    )
    const status = screen
      .getAllByRole('status')
      .find((element) => element.textContent === 'Item moved to “Dialogues”.')!
    expect(status.querySelector('p svg')).toBeTruthy()
    expect(within(status).queryByRole('link')).toBeNull()
    await waitForFocus(() => itemRow('i4'))
    expect(lessonCounts()).toBe(counts)

    await after.release()
    await waitFor(() => expect(rowsOf('p2')).toContain('i1'))
    expect(lessonCounts()).toBe(counts)
  }
})

test('[web-content-structure/R17-S24] A reload that fails after a move inside the lesson keeps the rows', async () => {
  backend({
    [MOVE]: (init) => {
      const answer = moveTo('p2')(init)
      backend({ [itemsKey('p1')]: serverError, [itemsKey('p2')]: serverError })
      return answer
    },
  })
  open()
  await loaded()
  await waitFor(() => expect(rowsOf('p2')).toEqual(['i2']))
  await openDialog()
  choose(partSelect(), 'p2')

  fireEvent.click(submit())

  await waitFor(() =>
    expect(within(main()).getAllByRole('alert')).toHaveLength(2),
  )
  for (const alert of within(main()).getAllByRole('alert')) {
    expect(alert.textContent).toBe('The items could not be loaded.')
  }
  expect(
    within(main()).getAllByRole('button', { name: en.ui.tryAgain }),
  ).toHaveLength(2)
  expect(rowsOf('p1')).toEqual(['i3'])
  expect(rowsOf('p2')).toEqual(['i2', 'i1'])
  expect(itemRow('i1').getAttribute('aria-current')).toBeTruthy()
  await waitForFocus(() => moveButton())
})

test('[web-content-items/R3-S33] "Move" is ignored while another request of the page runs', async () => {
  const save = `PATCH ${itemPath('p1', 'i1')}`
  const create = 'POST teacher/courses/c1/lessons/l1/parts/p2/items'
  const partMove = 'PATCH teacher/courses/c1/lessons/l1/parts/p1/position'
  const runs: [
    string,
    (gate: ReturnType<typeof held>) => Promise<string> | string,
  ][] = [
    [
      'save',
      (gate) => {
        backend({ [save]: gate.route })
        fireEvent.change(screen.getByLabelText(en.items.editor.titleLabel), {
          target: { value: 'Changed' },
        })
        fireEvent.click(
          screen.getByRole('button', { name: en.items.editor.save }),
        )
        return 'Theory'
      },
    ],
    [
      'create',
      (gate) => {
        backend({ [create]: gate.route })
        fireEvent.click(
          within(
            main().querySelector<HTMLElement>('[data-part-id="p2"]')!,
          ).getByRole('button', { name: en.items.add }),
        )
        fireEvent.click(
          screen.getByRole('button', { name: /Explanation or text/ }),
        )
        return 'Theory'
      },
    ],
    [
      'delete',
      async (gate) => {
        backend({
          [`DELETE ${itemPath('p1', 'i1')}`]: () => {
            stored.p1 = stored.p1.filter((entry) => entry.id !== 'i1')
            backend({ [itemsKey('p1')]: gate.route })
            return new Response(null, { status: 204 })
          },
          [`GET ${itemPath('p1', 'i1')}/delete-impact`]: () =>
            json({ affectedStudents: 0 }),
        })
        fireEvent.click(screen.getByRole('button', { name: 'Delete: Theory' }))
        fireEvent.click(
          screen.getByRole('button', { name: en.items.delete.confirm }),
        )
        await waitFor(() => expect(itemRow('i1')).toBeNull())
        await addressBecomes('')
        fireEvent.click(itemRow('i3'))
        return 'Rules'
      },
    ],
    [
      'part move',
      (gate) => {
        backend({ [partMove]: gate.route })
        fireEvent.click(
          screen.getByRole('button', { name: 'Down: Vocabulary' }),
        )
        return 'Theory'
      },
    ],
  ]
  for (const [name, start] of runs) {
    // given the run's request held
    reset()
    open()
    await loaded()
    await waitFor(() => expect(rowsOf('p3')).toEqual([]))
    const gate = held(() =>
      name === 'delete'
        ? json(stored.p1)
        : name === 'part move'
          ? json(vocabulary)
          : name === 'create'
            ? json(theory('i9', null, 2), 201)
            : json({ ...theory('i1', 'Changed'), version: 2 }),
    )
    const title = await start(gate)
    const button = await screen.findByRole<HTMLButtonElement>('button', {
      name: `Move: ${title}`,
    })
    const reads = [COURSES, LESSONS_GET, PARTS].map((key) => calls(key).length)

    // when
    button.focus()
    fireEvent.click(button)

    // then nothing is asked or requested; the button stays enabled and keeps focus
    expect(screen.queryByRole('dialog'), name).toBeNull()
    expect(
      [COURSES, LESSONS_GET, PARTS].map((key) => calls(key).length),
      name,
    ).toEqual(reads)
    expect(button.disabled).toBe(false)
    expect(document.activeElement).toBe(button)

    // and once the request and the list request after it have answered, "Move" acts again
    await gate.release()
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    fireEvent.click(screen.getAllByRole('button', { name: /^Move: / }).at(-1)!)
    expect(dialog(), name).toBeTruthy()
  }
})

test('[web-content-items/R3-S34] "Move" is ignored on an item that is gone', async () => {
  for (const run of ['row removed', 'row listed'] as const) {
    reset()
    open('i3')
    await loaded('Rules')
    await waitFor(() => expect(rowsOf('p1')).toEqual(['i1', 'i3']))
    const title = () =>
      screen.getByLabelText<HTMLInputElement>(en.items.editor.titleLabel)
    fireEvent.change(title(), { target: { value: 'Typed' } })
    if (run === 'row removed') {
      // the page's own gone path: a move up answered 404
      backend({
        [`PATCH ${itemPath('p1', 'i3')}/position`]: () => {
          stored.p1 = [theory('i1', 'Theory')]
          return problem(404)
        },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Up: Rules' }))
    } else {
      backend({ [`PATCH ${itemPath('p1', 'i3')}`]: () => problem(404) })
      fireEvent.click(
        screen.getByRole('button', { name: en.items.editor.save }),
      )
    }
    await screen.findByRole('button', { name: en.items.editor.gone.close })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(rowsOf('p1'), run).toEqual(
      run === 'row removed' ? ['i1'] : ['i1', 'i3'],
    )
    const button = screen.getByRole<HTMLButtonElement>('button', {
      name: /^Move: /,
    })
    const requests = fetchMock.mock.calls.length

    // when
    button.focus()
    fireEvent.click(button)

    // then nothing happens and the typed text stays
    expect(screen.queryByRole('dialog'), run).toBeNull()
    expect(fetchMock.mock.calls, run).toHaveLength(requests)
    expect(title().value).toBe('Typed')
    expect(button.disabled).toBe(false)
    expect(document.activeElement).toBe(button)
  }
})

const IMPACT = `GET ${itemPath('p1', 'i1')}/delete-impact`
const impact = (affectedStudents: number) => () => json({ affectedStudents })
const plain = (text: string | null | undefined) =>
  (text ?? '').replaceAll('\u00a0', ' ')

const lessonList = (marketItems: number | null = 1) => {
  return () =>
    json([
      { ...greetings, partCount: 2, itemCount: 3 },
      marketItems === null
        ? market
        : { ...market, partCount: 1, itemCount: marketItems },
    ])
}

// A move of i1 out of the lesson that the backend carries out.
const moveAway: Route = () => {
  const item = stored.p1.find((entry) => entry.id === 'i1')!
  stored.p1 = stored.p1.filter((entry) => entry !== item)
  return json(item)
}

const back = () => dialogButton(en.items.moveTo.back)
const proceed = () => dialogButton(en.items.moveTo.continue)
const closeGone = () => dialogButton(en.items.moveTo.close)
const alertIn = () => within(dialog()).getByRole('alert')
const noDialog = () => expect(screen.queryByRole('dialog')).toBeNull()
const lessonNotFound = async () => {
  await screen.findByText(en.parts.lessonNotFound)
  noDialog()
  await waitForFocus(() => screen.getByRole('heading', { level: 1 }))
}
const flush = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

// The confirm step of a move to "Prices" of "At the market" (or to the named place).
async function toConfirm(
  place: { course?: string; lesson?: string; part?: string } = {},
) {
  await openDialog()
  if (place.course) {
    choose(courseSelect(), place.course)
    await waitFor(() => expect(lessonSelect().disabled).toBe(false))
  }
  choose(lessonSelect(), place.lesson ?? 'l2')
  await waitFor(() => expect(partSelect().disabled).toBe(false))
  if (chosen(partSelect()) === 'Choose a part…') {
    choose(partSelect(), place.part ?? 'p9')
  }
  fireEvent.click(proceed())
  await waitFor(() => expect(back()).toBeTruthy())
}

// The page with the parts of the lesson loaded and the item selected.
async function ready() {
  open()
  await loaded()
  await waitFor(() => expect(rowsOf('p2')).toEqual(['i2']))
}

test('[web-content-structure/R17-S7] [web-client/R50-S1] A move to another lesson asks to confirm', async () => {
  const runs = [
    { count: 3, sentence: 'The lesson is open for 3 students.' },
    { count: 1, sentence: 'The lesson is open for 1 student.' },
    { count: 3, sentence: 'The lesson is open for 3 students.', other: true },
  ]
  for (const run of runs) {
    reset()
    backend({ [IMPACT]: impact(run.count) })
    await ready()
    await toConfirm(
      run.other ? { course: 'c2', lesson: 'l7', part: 'p70' } : {},
    )

    const question = run.other
      ? 'Move to “Words” in “Travel” (English B2)?'
      : 'Move to “Prices” in “At the market” (English B1)?'
    const warning =
      'Moving to another lesson deletes the answers to this item, also of students whose lesson is closed, and removes it from homework.'
    expect(dialog()).toBe(screen.getByRole('dialog', { name: 'Move “Theory”' }))
    const description = document.getElementById(
      dialog().getAttribute('aria-describedby')!,
    )!
    expect(
      Array.from(description.children, (child) => child.textContent),
    ).toEqual([question, warning])
    await within(dialog()).findByText(
      `${run.sentence} Their answers to this item will be deleted.`,
    )
    expect(document.activeElement).toBe(back())
    expect(back().className).not.toBe(submit().className)
    expect(submit().type).toBe('submit')
    expect(calls(IMPACT)).toHaveLength(1)
    expect(moveCalls()).toEqual([])
  }
})

test('[web-content-structure/R17-S8] The count never blocks the move', async () => {
  const count = held(impact(3))
  const runs = [
    { route: count.route, line: 'Counting students…' },
    { route: impact(0), line: '' },
    { route: serverError, line: 'Could not count the students who see this.' },
  ]
  for (const run of runs) {
    reset()
    backend({ [IMPACT]: run.route })
    await ready()
    await toConfirm()
    await flush()

    // the status region is there from the first frame, outside the description
    const region = submit()
      .closest('form')!
      .querySelector<HTMLElement>('[role="status"]')!
    // the count's height is kept in every state, so the buttons do not move
    expect(region.parentElement!.dataset.reserve).toContain('88')
    const shown = () => region.querySelector('p')?.textContent ?? ''
    await waitFor(() => {
      if (run.line === '') expect(region.textContent).toBe('')
      else expect(shown()).toContain(run.line)
    })
    expect(within(dialog()).getByText(/removes it from homework/)).toBeTruthy()
    expect(submit().disabled).toBe(false)
    expect(document.activeElement).toBe(back())
    if (run.route === count.route) {
      await count.release()
      await within(dialog()).findByText(/open for 3 students/)
      expect(submit().disabled).toBe(false)
      expect(document.activeElement).toBe(back())
    }
  }
})

test('[web-content-structure/R17-S9] From the confirm step, "Back" keeps the choices and leaving sends nothing', async () => {
  backend({ [IMPACT]: impact(3) })
  await ready()
  moveButton().focus()
  await toConfirm()

  fireEvent.click(back())

  expect(chosen(courseSelect())).toBe('English B1 (this course)')
  expect(chosen(lessonSelect())).toBe('At the market')
  expect(chosen(partSelect())).toBe('Prices')
  await waitForFocus(() => proceed())
  fireEvent.click(proceed())
  await waitFor(() => expect(calls(IMPACT)).toHaveLength(2))

  const leave = [
    escape,
    () => fireEvent.click(dialogButton(en.ui.closeDialog)),
    () => {
      fireEvent.click(back())
      fireEvent.click(cancel())
    },
  ]
  for (const close of leave) {
    reset()
    backend({ [IMPACT]: impact(3) })
    await ready()
    moveButton().focus()
    await toConfirm()

    close()

    noDialog()
    expect(moveCalls()).toEqual([])
    expect(rowsOf('p1')).toEqual(['i1', 'i3'])
    await waitForFocus(() => moveButton())
  }

  // the window crosses 64rem while the confirm step is open
  reset()
  backend({ [IMPACT]: impact(3) })
  await ready()
  const before = moveButton()
  await toConfirm()
  setViewport(400)
  escape()
  await waitForFocus(() => moveButton())
  expect(moveButton()).not.toBe(before)

  // on a phone the browser's Back takes the head away under the open dialog
  const runs = [
    { move: undefined, focus: 'i1' },
    { move: 'same lesson', focus: 'i3' },
    { move: 'another lesson', focus: 'i3' },
  ]
  for (const run of runs) {
    reset()
    viewport = 400
    backend({
      [IMPACT]: impact(0),
      [MOVE]: run.move === 'same lesson' ? moveTo('p2') : moveAway,
    })
    open(null)
    await waitFor(() => expect(rowsOf('p2')).toEqual(['i2']))
    fireEvent.click(itemRow('i1'))
    await loaded()
    if (run.move === 'another lesson') {
      await toConfirm()
    } else {
      await openDialog()
    }
    fireEvent.click(screen.getByRole('button', { name: 'Back: Greetings' }))
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^Move: / })).toBeNull(),
    )

    // a press focuses the button, which then goes with the dialog
    if (run.move === 'same lesson') choose(partSelect(), 'p2')
    const pressed = run.move === undefined ? cancel() : submit()
    pressed.focus()
    fireEvent.click(pressed)

    await waitFor(noMoveDialog)
    await waitForFocus(() => itemRow(run.focus))
  }
})

test('[web-content-structure/R17-S10] From the confirm step, the dialog is locked while the move runs', async () => {
  const move = held(moveAway)
  // the count answers while the move runs: it is held
  const count = held(impact(3))
  backend({ [MOVE]: move.route, [IMPACT]: count.route })
  await ready()
  await toConfirm()
  const button = submit()

  fireEvent.click(button)
  fireEvent.click(button)
  escape()
  fireEvent.click(dialogButton(en.ui.closeDialog))

  expect(moveCalls()).toHaveLength(1)
  expect(button.disabled).toBe(true)
  expect(button.getAttribute('aria-busy')).toBe('true')
  expect(within(button).getByText('Moving…')).toBeTruthy()
  expect(back().disabled).toBe(true)
  expect(dialogButton(en.ui.closeDialog).disabled).toBe(true)
  await count.release()
  expect(within(dialog()).queryByText(/open for 3 students/)).toBeNull()

  await move.release()
  await waitFor(noDialog)
})

const openLink = () =>
  screen.getByRole<HTMLAnchorElement>('link', {
    name: 'Open “At the market”',
  })

// A confirmed move of i1 to "Prices" of "At the market".
async function moveToMarket(more: Record<string, Route> = {}) {
  backend({
    [LESSONS_GET]: lessonList(),
    [IMPACT]: impact(0),
    [MOVE]: moveAway,
    ...more,
  })
  await ready()
  await toConfirm()
  fireEvent.click(submit())
  await waitFor(noDialog)
}

test('[web-content-structure/R17-S11] After a move to another lesson the page stays', async () => {
  const runs = [
    { rows: ['i3', 'i1', 'i4'], left: ['i3', 'i4'], next: 'i4' },
    { rows: ['i3', 'i4', 'i1'], left: ['i3', 'i4'], next: 'i4' },
    { rows: ['i1'], left: [], next: undefined },
  ]
  for (const run of runs) {
    reset()
    stored.p1 = run.rows.map((id, index) =>
      theory(id, id === 'i1' ? 'Theory' : id, index + 1),
    )
    backend({
      [LESSONS_GET]: lessonList(),
      [IMPACT]: impact(0),
      [MOVE]: moveAway,
    })
    await ready()
    await waitFor(() => expect(rowsOf('p1')).toEqual(run.rows))
    expect(lessonCounts('At the market')).toBe('1 part, 1 item')
    await toConfirm()
    const reads = calls(itemsKey('p1')).length
    const lessonReads = calls(LESSONS_GET).length

    fireEvent.click(submit())

    await waitFor(noDialog)
    await waitFor(() => expect(rowsOf('p1')).toEqual(run.left))
    await addressBecomes('')
    expect(seen.navigation).toBe('REPLACE')
    expect(screen.queryByRole('button', { name: /^Move: / })).toBeNull()
    expect(calls(itemsKey('p1'))).toHaveLength(reads + 1)
    expect(lessonCounts('At the market')).toBe('1 part, 2 items')
    expect(calls(LESSONS_GET)).toHaveLength(lessonReads)
    await waitFor(() =>
      expect(statusTexts()).toContain('Item moved to “At the market”.'),
    )
    expect(statusTexts()).not.toContain(en.items.deleted)
    const status = screen
      .getAllByRole('status')
      .find(
        (element) => element.textContent === 'Item moved to “At the market”.',
      )!
    expect(status.querySelector('p svg')).toBeTruthy()
    // the link is under the status and above the parts
    expect(
      status.compareDocumentPosition(openLink()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      openLink().compareDocumentPosition(
        main().querySelector('[data-part-id="p1"]')!,
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    await waitForFocus(() =>
      run.next
        ? itemRow(run.next)
        : within(
            main().querySelector<HTMLElement>('[data-part-id="p1"]')!,
          ).getByRole('button', { name: en.items.add }),
    )
  }
})

test('[web-content-structure/R17-S11] Under the load error of the lessons the move is announced and "Try again" has the focus', async () => {
  backend({ [LESSONS_GET]: serverError, [IMPACT]: impact(0), [MOVE]: moveAway })
  open()
  await loaded()
  const retry = await screen.findByRole('button', { name: en.ui.tryAgain })
  backend({ [LESSONS_GET]: lessonList() })
  await toConfirm()

  fireEvent.click(submit())

  await waitFor(noDialog)
  await waitFor(() =>
    expect(statusTexts()).toContain('Item moved to “At the market”.'),
  )
  await waitForFocus(() => retry)
  expect(screen.queryByRole('button', { name: /^Move: / })).toBeNull()
})

test('[web-content-structure/R17-S12] A move to a lesson of another course', async () => {
  backend({
    [IMPACT]: impact(0),
    [MOVE]: moveAway,
    [LESSONS_GET]: lessonList(),
  })
  await ready()
  await toConfirm({ course: 'c2', lesson: 'l7', part: 'p70' })

  fireEvent.click(submit())

  await waitFor(noDialog)
  expect(moveCalls()).toHaveLength(1)
  expect(JSON.parse((moveCalls()[0][1] as RequestInit).body as string)).toEqual(
    { targetCourseId: 'c2', targetLessonId: 'l7', targetPartId: 'p70' },
  )
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    'Greetings',
  )
  expect(rowsOf('p1')).toEqual(['i3'])
  await waitFor(() =>
    expect(statusTexts()).toContain('Item moved to “Travel”.'),
  )
  expect(
    screen.getByRole('link', { name: 'Open “Travel”' }).getAttribute('href'),
  ).toBe('/teacher/courses/c2/lessons/l7?item=i1')
  expect(lessonCounts()).toBe('3 parts, 2 items')
  expect(lessonCounts('At the market')).toBe('1 part, 1 item')
  await waitForFocus(() => itemRow('i3'))
})

test('[web-content-structure/R17-S13] The link of the status', async () => {
  const marketItems: Record<string, Route> = {
    [`${partsOf('c1', 'l2')}/p9/items`]: () => json([theory('i1', 'Theory')]),
    [`${partsOf('c1', 'l2')}/p10/items`]: () => json([]),
  }
  // run 1: nothing unsaved
  await moveToMarket(marketItems)
  await waitFor(() => expect(openLink()).toBeTruthy())
  expect(openLink().getAttribute('href')).toBe(
    '/teacher/courses/c1/lessons/l2?item=i1',
  )
  await addressBecomes('')
  fireEvent.click(openLink())
  noDialog()
  await loaded()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    'At the market',
  )
  expect(seen.search).toBe('?item=i1')
  await waitForFocus(() => screen.getByRole('heading', { level: 1 }))

  // on phones the link opens the editor view of the moved item
  reset()
  viewport = 400
  backend({
    [LESSONS_GET]: lessonList(),
    [IMPACT]: impact(0),
    [MOVE]: moveAway,
    ...marketItems,
  })
  open()
  await loaded()
  await toConfirm()
  fireEvent.click(submit())
  await waitFor(() => expect(openLink()).toBeTruthy())
  await addressBecomes('')
  fireEvent.click(openLink())
  await loaded()
  expect(seen.search).toBe('?item=i1')
  expect(main().querySelector('[data-part-id]')).toBeNull()
  await waitForFocus(() => screen.getByRole('heading', { level: 1 }))
  viewport = 1280

  reset()
  await moveToMarket(marketItems)
  await waitFor(() => expect(openLink()).toBeTruthy())
  await addressBecomes('')
  fireEvent.click(itemRow('i3'))
  fireEvent.change(screen.getByLabelText(en.items.editor.titleLabel), {
    target: { value: 'Changed' },
  })
  // a modified click is the browser's
  fireEvent.click(openLink(), { metaKey: true })
  noDialog()
  fireEvent.click(openLink())
  const ask = screen.getByRole('dialog', { name: en.items.discard.title })
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    'Greetings',
  )
  fireEvent.click(
    within(ask).getByRole('button', { name: en.items.discard.confirm }),
  )
  await loaded()
  await waitForFocus(() => screen.getByRole('heading', { level: 1 }))
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    'At the market',
  )

  // the status and its link go when another status takes their place
  reset()
  await moveToMarket({
    'PATCH teacher/courses/c1/lessons/l1/parts/p1/position': () =>
      problem(500, 'INTERNAL_ERROR'),
  })
  await waitFor(() => expect(openLink()).toBeTruthy())
  fireEvent.click(screen.getByRole('button', { name: 'Down: Vocabulary' }))
  await waitFor(() =>
    expect(screen.queryByRole('link', { name: /^Open “/ })).toBeNull(),
  )
  expect(statusTexts()).not.toContain('Item moved to “At the market”.')

  // and when select mode is entered, where no head is left
  reset()
  await moveToMarket()
  await waitFor(() => expect(openLink()).toBeTruthy())
  fireEvent.click(screen.getByRole('button', { name: en.homeworkSelect.start }))
  expect(
    screen.getByRole('button', { name: en.homeworkSelect.cancel }),
  ).toBeTruthy()
  expect(screen.queryByRole('link', { name: /^Open “/ })).toBeNull()
  expect(statusTexts()).not.toContain('Item moved to “At the market”.')
  expect(screen.queryByRole('button', { name: /^Move: / })).toBeNull()
  expect(screen.getAllByRole('checkbox').length).toBeGreaterThan(0)

  // and when a move dialog is opened again
  reset()
  await moveToMarket()
  await waitFor(() => expect(openLink()).toBeTruthy())
  await addressBecomes('')
  fireEvent.click(itemRow('i3'))
  fireEvent.click(moveButton('Rules'))
  expect(screen.queryByRole('link', { name: /^Open “/ })).toBeNull()
  expect(statusTexts()).not.toContain('Item moved to “At the market”.')
})

test('[web-content-structure/R17-S24] A reload that fails after a move to another lesson keeps the rows', async () => {
  stored.p1 = [
    theory('i3', 'A'),
    theory('i1', 'Theory', 2),
    theory('i4', 'C', 3),
  ]
  await moveToMarket({
    [MOVE]: (init) => {
      const answer = moveAway(init)
      backend({ [itemsKey('p1')]: serverError })
      return answer
    },
  })

  await waitFor(() =>
    expect(within(main()).getByRole('alert').textContent).toBe(
      'The items could not be loaded.',
    ),
  )
  expect(
    within(main()).getByRole('button', { name: en.ui.tryAgain }),
  ).toBeTruthy()
  expect(rowsOf('p1')).toEqual(['i3', 'i4'])
  await waitFor(() =>
    expect(statusTexts()).toContain('Item moved to “At the market”.'),
  )
  expect(openLink()).toBeTruthy()
  await waitForFocus(() => itemRow('i4'))
})

test('[web-content-structure/R21-S15] A move of an item to another lesson updates both rows', async () => {
  for (const counts of [1, null]) {
    reset()
    backend({
      [LESSONS_GET]: lessonList(counts),
      [PARTS]: () => json([vocabulary, dialogues]),
      [IMPACT]: impact(0),
      [MOVE]: moveAway,
    })
    await ready()
    expect(lessonCounts()).toBe('2 parts, 3 items')
    await toConfirm()
    const reads = calls(LESSONS_GET).length

    fireEvent.click(submit())

    await waitFor(noDialog)
    await waitFor(() => expect(lessonCounts()).toBe('2 parts, 2 items'))
    expect(lessonCounts('At the market')).toBe(
      counts === null ? undefined : '1 part, 2 items',
    )
    expect(calls(LESSONS_GET)).toHaveLength(reads)
  }
})

// The two steps a move can be sent from: the request is one press of "Move item".
const steps = ['first', 'confirm'] as const
async function fromStep(step: (typeof steps)[number]) {
  if (step === 'first') {
    await openDialog()
    choose(partSelect(), 'p2')
  } else {
    await toConfirm()
  }
}

test('[web-content-structure/R17-S15] The target part is full', async () => {
  for (const step of steps) {
    reset()
    backend({
      [IMPACT]: impact(3),
      [MOVE]: () => problem(409, 'ITEM_LIMIT_REACHED'),
    })
    await ready()
    await fromStep(step)

    fireEvent.click(submit())

    const part = step === 'first' ? 'Dialogues' : 'Prices'
    await waitFor(() => expect(partSelect().disabled).toBe(false))
    await waitFor(() =>
      expect(alertIn().textContent).toBe(
        `“${part}” has reached the item limit. Choose another part or delete an item there.`,
      ),
    )
    expect(chosen(courseSelect())).toBe('English B1 (this course)')
    expect(chosen(lessonSelect())).toBe(
      step === 'first' ? 'Greetings (this lesson)' : 'At the market',
    )
    expect(chosen(partSelect())).toBe(part)
    const primary = () => (step === 'first' ? submit() : proceed())
    await waitForFocus(() => primary())
    expect(
      alertIn().compareDocumentPosition(primary()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    choose(partSelect(), step === 'first' ? 'p3' : 'p10')
    expect(within(dialog()).queryByRole('alert')).toBeNull()
  }
})

test('[web-content-structure/R17-S16] The languages do not match', async () => {
  backend({
    [IMPACT]: impact(0),
    [MOVE]: () => problem(409, 'LANGUAGE_PAIR_MISMATCH'),
  })
  await ready()
  await toConfirm()

  fireEvent.click(submit())

  await waitForFocus(() => proceed())
  expect(alertIn().textContent).toBe(
    'The course languages do not match. Choose a course with the same languages.',
  )
  expect(
    alertIn().compareDocumentPosition(proceed()) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(chosen(lessonSelect())).toBe('At the market')
  expect(chosen(partSelect())).toBe('Prices')
})

test('[web-content-structure/R17-S17] The item is no longer where it was', async () => {
  for (const run of ['move', 'count'] as const) {
    for (const close of ['Close', 'Escape', 'close button'] as const) {
      reset()
      const lists = held(() => json([greetings, market]))
      backend({
        [IMPACT]: run === 'count' ? () => problem(404) : impact(0),
        [MOVE]: () => {
          stored.p1 = stored.p1.filter((entry) => entry.id !== 'i1')
          backend({ [LESSONS_GET]: lists.route })
          return problem(404)
        },
      })
      await ready()
      if (run === 'move') {
        await openDialog()
        choose(partSelect(), 'p2')
        const reads = [COURSES, LESSONS_GET, PARTS].map((k) => calls(k).length)
        const button = submit()
        fireEvent.click(button)
        await flush()
        // still busy while the lists are read again
        expect(button.getAttribute('aria-busy')).toBe('true')
        await lists.release()
        await waitFor(() => expect(closeGone()).toBeTruthy())
        expect(
          [COURSES, LESSONS_GET, PARTS].map((k) => calls(k).length),
        ).toEqual(reads.map((count) => count + 1))
      } else {
        stored.p1 = [theory('i1', 'Theory'), theory('i3', 'Rules', 2)]
        await openDialog()
        choose(lessonSelect(), 'l2')
        await waitFor(() => expect(partSelect().disabled).toBe(false))
        choose(partSelect(), 'p9')
        stored.p1 = [theory('i3', 'Rules', 2)]
        fireEvent.click(proceed())
        await waitFor(() => expect(closeGone()).toBeTruthy())
      }
      expect(alertIn().textContent).toBe(
        'This item is no longer in this part. It may have been moved or deleted.',
      )
      expect(within(dialog()).queryByRole('combobox')).toBeNull()
      expect(within(dialog()).getAllByRole('button')).toHaveLength(2)
      await waitForFocus(() => closeGone())
      const reads = calls(itemsKey('p1')).length

      if (close === 'Close') fireEvent.click(closeGone())
      else if (close === 'Escape') escape()
      else fireEvent.click(dialogButton(en.ui.closeDialog))

      noDialog()
      await waitFor(() => expect(rowsOf('p1')).toEqual(['i3']))
      expect(within(main()).getByRole('alert').textContent).toBe(
        en.items.errors.gone,
      )
      expect(calls(itemsKey('p1'))).toHaveLength(reads + 1)
      await addressBecomes('')
      await waitForFocus(() => itemRow('i3'))
    }
  }
})

test('[web-content-structure/R17-S18] The chosen course, lesson or part is gone', async () => {
  const c3 = course('c3', 'English C1')
  const runs = [
    {
      gone: 'course',
      place: { course: 'c2', lesson: 'l7', part: 'p70' },
      after: { [COURSES]: courseList(b1) },
    },
    {
      gone: 'course',
      place: { course: 'c2', lesson: 'l7', part: 'p70' },
      // the course list still has it and its lessons answer 404
      after: { [lessonsOf('c2')]: () => problem(404) },
    },
    {
      gone: 'lesson',
      place: { lesson: 'l2' },
      after: { [LESSONS_GET]: () => json([greetings]) },
    },
    {
      gone: 'lesson',
      place: { course: 'c2', lesson: 'l7', part: 'p70' },
      after: { [lessonsOf('c2')]: () => json([row('l9', 'Food', 1)]) },
    },
    {
      gone: 'part',
      place: { lesson: 'l2' },
      after: { [partsOf('c1', 'l2')]: () => json([bargaining]) },
    },
  ] as const
  for (const run of runs) {
    // a move inside the lesson has no confirm step
    for (const step of ['first', 'confirm'] as const) {
      reset()
      const firstStep = step === 'first'
      // from the first step the target is a part of the current lesson
      if (firstStep && run.gone !== 'part') continue
      backend({
        [IMPACT]: impact(0),
        [MOVE]: () => {
          backend(
            firstStep
              ? { [PARTS]: () => json([vocabulary, quiz]) }
              : (run.after as Record<string, Route>),
          )
          return problem(404)
        },
      })
      await ready()
      await fromPlace(firstStep, run.place)
      fireEvent.click(submit())

      const select =
        run.gone === 'course'
          ? courseSelect
          : run.gone === 'lesson'
            ? lessonSelect
            : partSelect
      await waitFor(() =>
        expect(alertIn().textContent).toBe(
          run.gone === 'course'
            ? '“English B2” no longer exists. The list has been updated.'
            : 'That choice no longer exists. The list has been updated.',
        ),
      )
      await waitForFocus(() => select())
      expect(select().value).toBe('')
      if (run.gone === 'course') {
        expect(options(courseSelect())).not.toContain('English B2')
        expect(lessonSelect().disabled).toBe(true)
        expect(partSelect().disabled).toBe(true)
      } else if (run.gone === 'lesson') {
        expect(partSelect().disabled).toBe(true)
        expect(options(lessonSelect())).not.toContain('Travel')
      } else {
        // one candidate is left, and it is not preselected
        expect(options(partSelect())).toEqual([
          firstStep ? 'Quiz' : 'Bargaining',
        ])
      }
      const moves = moveCalls().length
      fireEvent.click(
        within(dialog()).getByRole('button', {
          name: /^(Move item|Continue)$/,
        }),
      )
      expect(moveCalls()).toHaveLength(moves)
      expect(select().getAttribute('aria-invalid')).toBe('true')
      expect(
        within(dialog()).getByRole('combobox', {
          description: new RegExp(`^Choose a ${run.gone}\\.`),
        }),
      ).toBe(select())
      choose(select(), select().options[select().options.length - 1].value)
      expect(within(dialog()).queryByText(/no longer exists/)).toBeNull()
    }
  }

  // a list of a chosen course or lesson that answers 404 while the dialog loads it
  for (const gone of ['course', 'lesson'] as const) {
    reset()
    backend({
      [COURSES]: courseList(c3, b2, b1),
      [gone === 'course' ? lessonsOf('c2') : partsOf('c1', 'l2')]: () =>
        problem(404),
    })
    await ready()
    await openDialog()
    if (gone === 'course') choose(courseSelect(), 'c2')
    else choose(lessonSelect(), 'l2')
    await waitFor(() =>
      expect(alertIn().textContent).toBe(
        gone === 'course'
          ? '“English B2” no longer exists. The list has been updated.'
          : 'That choice no longer exists. The list has been updated.',
      ),
    )
    const select = gone === 'course' ? courseSelect : lessonSelect
    await waitForFocus(() => select())
    expect(select().value).toBe('')
    expect(options(select())).toEqual(
      gone === 'course'
        ? ['English B1 (this course)', 'English C1']
        : ['Greetings (this lesson)'],
    )
  }
})

// Chooses the target of a run and, for another lesson, goes to the confirm step.
async function fromPlace(
  firstStep: boolean,
  place: { course?: string; lesson?: string; part?: string },
) {
  if (firstStep) {
    await openDialog()
    choose(partSelect(), 'p2')
  } else {
    await toConfirm(place)
  }
}

test('[web-content-structure/R17-S19] The current course or lesson is gone', async () => {
  const gone404: Route = () => problem(404)
  // runs 1 to 3: found while the dialog opens
  const onOpen: Record<string, Route>[] = [
    { [COURSES]: courseList(b2) },
    { [PARTS]: gone404 },
    { [LESSONS_GET]: () => json([market]) },
  ]
  for (const routesOfRun of onOpen) {
    reset()
    await ready()
    backend(routesOfRun)
    fireEvent.click(moveButton())
    await lessonNotFound()
  }

  // run 4: found after the move answered 404
  const afterMove: {
    place?: Parameters<typeof toConfirm>[0]
    routes: Record<string, Route>
  }[] = [
    { routes: { [LESSONS_GET]: () => json([market]) } },
    { routes: { [COURSES]: courseList(b2) } },
    {
      place: { course: 'c2', lesson: 'l7', part: 'p70' },
      routes: { [COURSES]: courseList(b2) },
    },
  ]
  for (const run of afterMove) {
    reset()
    backend({
      [IMPACT]: impact(0),
      [MOVE]: () => {
        backend(run.routes)
        return problem(404)
      },
    })
    await ready()
    await fromPlace(!run.place, run.place ?? {})
    fireEvent.click(submit())
    await lessonNotFound()
  }

  // run 5: the current lesson is gone while the target is in another course
  reset()
  backend({
    [IMPACT]: impact(0),
    [MOVE]: () => {
      backend({ [PARTS]: gone404, [LESSONS_GET]: () => json([market]) })
      backend(
        Object.fromEntries(
          ['p1', 'p2', 'p3'].map((id) => [itemsKey(id), gone404]),
        ),
      )
      return problem(404)
    },
  })
  await ready()
  await toConfirm({ course: 'c2', lesson: 'l7', part: 'p70' })
  fireEvent.click(submit())
  await waitFor(() => expect(closeGone()).toBeTruthy())
  expect(screen.queryByText(en.parts.lessonNotFound)).toBeNull()
  fireEvent.click(closeGone())
  await lessonNotFound()

  // run 6: the page's own parts request, held after "Try again", answers 404
  reset()
  backend({ [LESSONS_GET]: serverError })
  open()
  const retry = await screen.findByRole('button', { name: en.ui.tryAgain })
  const own = held(gone404)
  backend({
    [LESSONS_GET]: () => json([greetings, market]),
    [PARTS]: own.route,
  })
  await loaded()
  fireEvent.click(retry)
  backend({ [PARTS]: () => json([vocabulary, dialogues, quiz]) })
  await openDialog()
  await own.release()
  await lessonNotFound()
})

test('[web-content-structure/R17-S19] A return to the current course whose lessons answer 404 shows the not-found state', async () => {
  // run 7
  await ready()
  await openDialog()
  choose(courseSelect(), 'c2')
  await waitFor(() => expect(chosen(lessonSelect())).toBe('Travel'))
  backend({ [LESSONS_GET]: () => problem(404) })
  choose(courseSelect(), 'c1')
  await lessonNotFound()
})

test('[web-content-structure/R17-S19] After a move answered 404, a lessons 404 of the current course shows the not-found state', async () => {
  // run 8: the course list still holds the current course
  backend({
    [MOVE]: () => {
      backend({ [LESSONS_GET]: () => problem(404) })
      return problem(404)
    },
  })
  await ready()
  await fromPlace(true, {})
  fireEvent.click(submit())
  await lessonNotFound()
})

test('[web-content-structure/R17-S19] A lessons 404 on opening shows the not-found state', async () => {
  // run 9
  await ready()
  backend({ [LESSONS_GET]: () => problem(404) })
  fireEvent.click(moveButton())
  await lessonNotFound()
})

test('[web-content-structure/R17-S19] A lessons 404 after "Try again" shows the not-found state', async () => {
  // run 10
  await ready()
  backend({ [LESSONS_GET]: serverError })
  fireEvent.click(moveButton())
  await waitFor(() => expect(alertIn()).toBeTruthy())
  backend({ [LESSONS_GET]: () => problem(404) })
  fireEvent.click(dialogButton(en.ui.tryAgain))
  await lessonNotFound()
})

// Runs 11 to 13: run 6 with a move sent while the page's parts request is held. The move
// answers after the not-found state and changes nothing.
async function lateMove(send: () => Promise<void>, answer: Route) {
  const move = held(answer)
  backend({ [LESSONS_GET]: serverError, [MOVE]: move.route })
  open()
  const again = await screen.findByRole('button', { name: en.ui.tryAgain })
  const late = held(() => problem(404))
  backend({
    [LESSONS_GET]: () => json([greetings, market]),
    [PARTS]: late.route,
  })
  await loaded()
  fireEvent.click(again)
  backend({ [PARTS]: () => json([vocabulary, dialogues, quiz]) })
  await send()
  expect(moveCalls()).toHaveLength(1)
  await late.release()
  await lessonNotFound()
  await flush()

  const requests = fetchMock.mock.calls.length
  const announced = statusTexts()
  const address = seen.search
  await move.release()
  await flush()
  expect(statusTexts()).toEqual(announced)
  expect(statusTexts().join()).not.toContain('Item moved to')
  expect(fetchMock.mock.calls).toHaveLength(requests)
  expect(seen.search).toBe(address)
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
}

async function sendInside() {
  await openDialog()
  choose(partSelect(), 'p2')
  fireEvent.click(submit())
}

test('[web-content-structure/R17-S19] A move inside the lesson that answers after the not-found state changes nothing', async () => {
  // run 11
  await lateMove(sendInside, moveTo('p2'))
})

test('[web-content-structure/R17-S19] A move to another lesson that answers after the not-found state changes nothing', async () => {
  // run 12
  backend({ [IMPACT]: impact(0) })
  await lateMove(async () => {
    await toConfirm()
    fireEvent.click(submit())
  }, moveAway)
})

test('[web-content-structure/R17-S19] A move answered 404 after the not-found state changes nothing', async () => {
  // run 13
  await lateMove(sendInside, () => problem(404))
})

test('[web-content-structure/R17-S20] The lists cannot be read after a 404', async () => {
  const runs = [
    {
      key: COURSES,
      message: 'Your courses could not be loaded.',
      select: courseSelect,
      ok: courseList(b1),
      told: '“English B2” no longer exists. The list has been updated.',
    },
    {
      key: lessonsOf('c2'),
      message: 'Lessons and parts could not be loaded.',
      select: lessonSelect,
      ok: () => json([row('l9', 'Food', 1)]),
      told: 'That choice no longer exists. The list has been updated.',
    },
    {
      key: partsOf('c2', 'l7'),
      message: 'Lessons and parts could not be loaded.',
      select: partSelect,
      ok: () => json([row('p71', 'Other words', 1)]),
      told: 'That choice no longer exists. The list has been updated.',
    },
    {
      key: partsOf('c2', 'l7'),
      message: 'Lessons and parts could not be loaded.',
      select: partSelect,
      ok: () => json([row('p70', 'Words', 1)]),
      told: en.items.moveTo.gone,
    },
  ]
  for (const run of runs) {
    reset()
    backend({
      [IMPACT]: impact(0),
      [MOVE]: () => {
        backend({ [run.key]: serverError })
        return problem(404)
      },
    })
    await ready()
    await toConfirm({ course: 'c2', lesson: 'l7', part: 'p70' })
    fireEvent.click(submit())

    // the load alert on the first step, "Try again" focused
    await waitFor(() => expect(alertIn().textContent).toBe(run.message))
    await waitForFocus(() => dialogButton(en.ui.tryAgain))
    expect(run.select().disabled).toBe(true)

    // a retry that fails keeps it
    const retry = dialogButton(en.ui.tryAgain)
    fireEvent.click(retry)
    expect(retry.getAttribute('aria-disabled')).toBe('true')
    await waitFor(() => expect(retry.getAttribute('aria-disabled')).toBeNull())
    expect(alertIn().textContent).toBe(run.message)

    backend({ [run.key]: run.ok })
    fireEvent.click(retry)
    await waitFor(() => expect(alertIn().textContent).toBe(run.told))
    if (run.told === en.items.moveTo.gone) {
      await waitForFocus(() => closeGone())
    }
    expect(moveCalls()).toHaveLength(1)
  }
})

// The move to "Words" of "Travel" answers 404 and the read of `key` fails.
async function unreadAfterMove(key: string, more: Record<string, Route> = {}) {
  reset()
  backend({
    [IMPACT]: impact(0),
    [MOVE]: () => {
      backend({ [key]: serverError })
      return problem(404)
    },
    ...more,
  })
  await ready()
  await toConfirm({ course: 'c2', lesson: 'l7', part: 'p70' })
  fireEvent.click(submit())
  await waitFor(() => expect(alertIn()).toBeTruthy())
  await waitForFocus(() => dialogButton(en.ui.tryAgain))
}

test('[web-content-structure/R17-S20] A held "Try again" keeps the error, and a new choice drops its answer', async () => {
  const twoLessons = {
    [lessonsOf('c2')]: () =>
      json([row('l7', 'Travel', 1), row('l8', 'Food', 2)]),
    [partsOf('c2', 'l8')]: () => json([row('p81', 'Fruit', 1)]),
  }

  // the error and "Try again" stay while a later list of the retry is held
  const runs = [
    {
      key: COURSES,
      ok: courseList(b2, b1),
      next: lessonsOf('c2'),
      answer: () => json([row('l7', 'Travel', 1)]),
      message: 'Your courses could not be loaded.',
    },
    {
      key: lessonsOf('c2'),
      ok: () => json([row('l7', 'Travel', 1)]),
      next: partsOf('c2', 'l7'),
      answer: () => json([row('p70', 'Words', 1)]),
      message: 'Lessons and parts could not be loaded.',
    },
  ]
  for (const run of runs) {
    await unreadAfterMove(run.key)
    const later = held(run.answer)
    backend({ [run.key]: run.ok, [run.next]: later.route })
    const retry = dialogButton(en.ui.tryAgain)
    fireEvent.click(retry)
    await flush()

    expect(alertIn().textContent).toBe(run.message)
    expect(dialogButton(en.ui.tryAgain)).toBe(retry)
    expect(retry.getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(retry)
    expect(
      within(dialog()).queryByRole('button', {
        name: en.items.moveTo.continue,
      }),
    ).toBeNull()

    await later.release()
    await waitFor(() => expect(closeGone()).toBeTruthy())
  }

  // another course chosen while the retry is held: its answer changes nothing
  await unreadAfterMove(lessonsOf('c2'))
  const lessons = held(() => json([row('l9', 'Other', 1)]))
  backend({ [lessonsOf('c2')]: lessons.route })
  fireEvent.click(dialogButton(en.ui.tryAgain))
  await flush()
  choose(courseSelect(), 'c1')
  await waitFor(() => expect(lessonSelect().disabled).toBe(false))
  await lessons.release()
  await flush()
  expect(chosen(courseSelect())).toBe('English B1 (this course)')
  expect(options(lessonSelect())).toEqual([
    'Greetings (this lesson)',
    'At the market',
  ])
  expect(within(dialog()).queryByRole('alert')).toBeNull()
  expect(proceed()).toBeTruthy()

  // another lesson chosen while the retry is held
  await unreadAfterMove(partsOf('c2', 'l7'), twoLessons)
  const parts = held(() => json([row('p71', 'Other words', 1)]))
  backend({ [partsOf('c2', 'l7')]: parts.route })
  fireEvent.click(dialogButton(en.ui.tryAgain))
  await flush()
  choose(lessonSelect(), 'l8')
  await waitFor(() => expect(chosen(partSelect())).toBe('Fruit'))
  await parts.release()
  await flush()
  expect(chosen(lessonSelect())).toBe('Food')
  expect(chosen(partSelect())).toBe('Fruit')
  expect(within(dialog()).queryByRole('alert')).toBeNull()
  expect(proceed()).toBeTruthy()
})

// "Try again" after a failed read of `key`, with its course list read held, then a new choice
// made on `used`.
async function chooseDuringHeldCourses(
  key: string,
  answer: Route,
  used: () => HTMLSelectElement,
  value: string,
  more: Record<string, Route> = {},
) {
  await unreadAfterMove(key, more)
  const courses = held(answer)
  backend({ [COURSES]: courses.route })
  fireEvent.click(dialogButton(en.ui.tryAgain))
  await flush()
  used().focus()
  choose(used(), value)
  await flush()
  await courses.release()
  await flush()
}

// The dialog is as for any choice: no alert, the primary button back, the selects enabled.
function expectUsable(used: () => HTMLSelectElement) {
  expect(within(dialog()).queryByRole('alert')).toBeNull()
  expect(proceed()).toBeTruthy()
  expect(courseSelect().disabled).toBe(false)
  expect(lessonSelect().disabled).toBe(false)
  expect(partSelect().disabled).toBe(false)
  expect(document.activeElement).toBe(used())
}

test('[web-content-structure/R17-S20] A dropped course read that fails after a new course changes nothing', async () => {
  await chooseDuringHeldCourses(
    lessonsOf('c2'),
    serverError,
    courseSelect,
    'c1',
  )
  expect(chosen(courseSelect())).toBe('English B1 (this course)')
  expect(options(courseSelect())).toEqual([
    'English B1 (this course)',
    'English B2',
  ])
  expect(options(lessonSelect())).toEqual([
    'Greetings (this lesson)',
    'At the market',
  ])
  // no lesson is chosen, so "Part" waits for one
  expect(within(dialog()).queryByRole('alert')).toBeNull()
  expect(proceed()).toBeTruthy()
  expect(courseSelect().disabled).toBe(false)
  expect(lessonSelect().disabled).toBe(false)
  expect(document.activeElement).toBe(courseSelect())
})

test('[web-content-structure/R17-S20] A dropped course read that fails after a new lesson changes nothing', async () => {
  await chooseDuringHeldCourses(
    partsOf('c2', 'l7'),
    serverError,
    lessonSelect,
    'l8',
    {
      [lessonsOf('c2')]: () =>
        json([row('l7', 'Travel', 1), row('l8', 'Food', 2)]),
      [partsOf('c2', 'l8')]: () => json([row('p81', 'Fruit', 1)]),
    },
  )
  expect(chosen(courseSelect())).toBe('English B2')
  expect(options(courseSelect())).toEqual([
    'English B1 (this course)',
    'English B2',
  ])
  expect(chosen(lessonSelect())).toBe('Food')
  expect(chosen(partSelect())).toBe('Fruit')
  expectUsable(lessonSelect)
})

const c3 = course('c3', 'English C1')

test('[web-content-structure/R17-S20] A dropped course list without the newly chosen course leaves the choice', async () => {
  await chooseDuringHeldCourses(
    lessonsOf('c2'),
    courseList(b2, b1),
    courseSelect,
    'c3',
    {
      [COURSES]: courseList(c3, b2, b1),
      [lessonsOf('c3')]: () => json([row('l30', 'Idioms', 1)]),
      [partsOf('c3', 'l30')]: () => json([row('p30', 'Sayings', 1)]),
    },
  )
  expect(options(courseSelect())).toEqual([
    'English B1 (this course)',
    'English C1',
    'English B2',
  ])
  expect(chosen(courseSelect())).toBe('English C1')
  expect(chosen(lessonSelect())).toBe('Idioms')
  expectUsable(courseSelect)
})

test('[web-content-structure/R17-S20] A dropped course list without the current course shows the not-found state', async () => {
  await unreadAfterMove(lessonsOf('c2'))
  const courses = held(courseList(b2))
  backend({ [COURSES]: courses.route })
  fireEvent.click(dialogButton(en.ui.tryAgain))
  await flush()
  choose(courseSelect(), 'c1')
  await courses.release()
  await lessonNotFound()
})

test('[web-content-structure/R17-S20] A new part chosen while the retry reads the parts stays', async () => {
  const twoParts = () =>
    json([row('p70', 'Words', 1), row('p71', 'Phrases', 2)])
  await unreadAfterMove(lessonsOf('c2'), { [partsOf('c2', 'l7')]: twoParts })
  const parts = held(twoParts)
  backend({
    [lessonsOf('c2')]: () => json([row('l7', 'Travel', 1)]),
    [partsOf('c2', 'l7')]: parts.route,
  })
  fireEvent.click(dialogButton(en.ui.tryAgain))
  await flush()
  choose(partSelect(), 'p71')
  await parts.release()
  await flush()
  expect(chosen(partSelect())).toBe('Phrases')
  expect(within(dialog()).queryByRole('alert')).toBeNull()
  expect(proceed()).toBeTruthy()
})

test('[web-content-structure/R17-S21] [web-client/R50-S4] Other failures stay on their step', async () => {
  const failures: { route: Route; message: string }[] = [
    { route: serverError, message: en.errors.INTERNAL_ERROR },
    {
      route: () => Promise.reject(new TypeError('offline')),
      message: en.errors.generic,
    },
    {
      route: () => problem(403, 'CSRF_INVALID'),
      message: en.errors.CSRF_INVALID,
    },
  ]
  for (const failure of failures) {
    for (const step of steps) {
      reset()
      backend({ [IMPACT]: impact(3), [MOVE]: failure.route })
      await ready()
      await fromStep(step)

      fireEvent.click(submit())

      const alert = await within(dialog()).findByRole('alert')
      expect(alert.textContent).toBe(failure.message)
      await waitForFocus(() => submit())
      const position = submit().compareDocumentPosition(alert)
      if (step === 'first') {
        expect(position & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()
        expect(chosen(partSelect())).toBe('Dialogues')
      } else {
        expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(
          back().compareDocumentPosition(alert) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy()
      }
      // pressing again sends again, with the alert gone while it runs
      const again = held(serverError)
      backend({ [MOVE]: again.route })
      const sent = moveCalls().length
      fireEvent.click(submit())
      await waitFor(() => expect(moveCalls().length).toBeGreaterThan(sent))
      expect(within(dialog()).queryByRole('alert')).toBeNull()
      await again.release()
    }
  }
})

test('[web-content-structure/R17-S21] An ended session leaves no dialog open', async () => {
  const runs = [
    { key: COURSES, from: 'open' },
    { key: IMPACT, from: 'confirm' },
    { key: MOVE, from: 'first' },
  ] as const
  for (const run of runs) {
    reset()
    await ready()
    backend({
      [IMPACT]: impact(0),
      [run.key]: () => problem(401, 'UNAUTHENTICATED'),
    })
    if (run.from === 'open') {
      fireEvent.click(moveButton())
    } else if (run.from === 'confirm') {
      await openDialog()
      choose(lessonSelect(), 'l2')
      await waitFor(() => expect(partSelect().disabled).toBe(false))
      choose(partSelect(), 'p9')
      fireEvent.click(proceed())
    } else {
      await openDialog()
      choose(partSelect(), 'p2')
      fireEvent.click(submit())
    }
    await screen.findByRole('button', { name: en.login.submit })
    noDialog()
  }
})

const RU_LESSONS = () =>
  json([row('l1', 'Приветствия', 1), row('l2', 'На рынке', 2)])
const ruRoutes = (): Record<string, Route> => ({
  'GET teacher/courses/c1': () => json(course('c1', 'Английский B1')),
  [COURSES]: courseList(
    course('c2', 'Английский B2'),
    course('c1', 'Английский B1'),
  ),
  [LESSONS_GET]: RU_LESSONS,
  [PARTS]: () => json([row('p1', 'Лексика', 1), row('p2', 'Диалоги', 2)]),
  [partsOf('c1', 'l2')]: () =>
    json([row('p9', 'Диалоги', 1), row('p10', 'Торг', 2)]),
  [lessonsOf('c2')]: () => json([]),
  [IMPACT]: impact(0),
})

// The dialog in Russian: no English word. (Vitest reads ru.json with plain spaces, so the
// non-breaking spaces are checked on the raw file.)
function expectRussian(element: Element = dialog()) {
  expect(element.textContent).not.toMatch(/[A-Za-z]{2,}/)
  return plain(element.textContent)
}

async function openRussian(more: Record<string, Route> = {}) {
  reset()
  stored = {
    p1: [theory('i1', 'Теория'), theory('i3', 'Правила', 2)],
    p2: [],
    p3: [],
  }
  backend({ ...ruRoutes(), ...more })
  open()
  const button = await screen.findByRole('button', {
    name: 'Переместить: Теория',
  })
  fireEvent.click(button)
}

const ruButton = (name: string) =>
  within(screen.getByRole('dialog')).getByRole<HTMLButtonElement>('button', {
    name,
  })
const ruSelect = (name: string) =>
  within(screen.getByRole('dialog')).getByRole<HTMLSelectElement>('combobox', {
    name,
  })
const ruReady = () =>
  waitFor(() => expect(ruSelect('Часть').disabled).toBe(false))
const ruSays = async (message: string) => {
  await waitFor(() =>
    expect(
      plain(within(screen.getByRole('dialog')).getByRole('alert').textContent),
    ).toBe(message),
  )
  expectRussian(screen.getByRole('dialog'))
}
async function ruConfirm(more: Record<string, Route> = {}) {
  await openRussian(more)
  await ruReady()
  choose(ruSelect('Урок'), 'l2')
  await ruReady()
  choose(ruSelect('Часть'), 'p9')
  fireEvent.click(ruButton('Продолжить'))
}

test('[web-content-structure/R26-S1] The dialog and its results read in Russian', async () => {
  await act(() => i18n.changeLanguage('ru'))
  try {
    const shown = () => expectRussian(screen.getByRole('dialog'))
    // the file as it ships: each one-letter word is followed by U+00A0
    const raw = JSON.parse(
      readFileSync(`${import.meta.dirname}/../i18n/ru.json`, 'utf8'),
    )
    const copy = [
      ...Object.values<string>(raw.items.moveTo),
      raw.items.movedTo,
      raw.items.movedToLesson,
      raw.errors.LANGUAGE_PAIR_MISMATCH,
    ]
    expect(
      copy.filter((text) => /(^|[ \u00a0«(])[вкосуяиа] /i.test(text)),
    ).toEqual([])
    expect(copy.join()).toContain('в\u00a0')

    // loading
    const lists = held(RU_LESSONS)
    await openRussian()
    backend({ [LESSONS_GET]: lists.route })
    fireEvent.click(ruButton('Отмена'))
    fireEvent.click(screen.getByRole('button', { name: 'Переместить: Теория' }))
    expect(
      screen.getByRole('dialog', { name: 'Переместить «Теория»' }),
    ).toBeTruthy()
    expect(shown()).toContain('Загрузка…')
    await lists.release()
    await ruReady()

    // ready, and a press with nothing chosen
    for (const name of ['Курс', 'Урок', 'Часть']) {
      expect(ruSelect(name)).toBeTruthy()
    }
    expect(shown()).toContain('Английский B1 (этот курс)')
    expect(shown()).toContain('Приветствия (этот урок)')
    expect(ruButton('Отмена')).toBeTruthy()
    choose(ruSelect('Курс'), 'c2')
    await waitFor(() => expect(ruSelect('Урок').disabled).toBe(false))
    expect(shown()).toContain('В этом курсе нет уроков.')
    expect(shown()).toContain('Выберите урок…')
    expect(shown()).toContain('Выберите часть…')
    fireEvent.click(ruButton('Продолжить'))
    expect(shown()).toContain('Выберите урок.')
    choose(ruSelect('Курс'), 'c1')
    await waitFor(() => expect(ruSelect('Урок').disabled).toBe(false))
    choose(ruSelect('Урок'), 'l1')
    await ruReady()

    // each failed load, with "Try again"
    for (const [key, message] of [
      [COURSES, 'Не удалось загрузить список курсов.'],
      [LESSONS_GET, 'Не удалось загрузить уроки и части.'],
      [PARTS, 'Не удалось загрузить уроки и части.'],
    ]) {
      await openRussian()
      fireEvent.click(ruButton('Отмена'))
      backend({ [key]: serverError })
      fireEvent.click(
        screen.getByRole('button', { name: 'Переместить: Теория' }),
      )
      await ruSays(message)
      expect(ruButton('Повторить попытку')).toBeTruthy()
      if (key === COURSES) expect(shown()).toContain('Выберите курс…')
    }

    // no other part, then a press with nothing chosen
    await openRussian({
      [PARTS]: () =>
        json([
          row('p1', 'Лексика', 1),
          row('p2', 'Диалоги', 2),
          row('p3', 'Итоги', 3),
        ]),
    })
    await ruReady()
    fireEvent.click(ruButton('Переместить элемент'))
    expect(shown()).toContain('Выберите часть.')
    backend({ [partsOf('c1', 'l2')]: () => json([]) })
    choose(ruSelect('Урок'), 'l2')
    await ruReady()
    expect(shown()).toContain('В этом уроке нет другой части.')
    choose(ruSelect('Курс'), 'c2')
    await waitFor(() => expect(ruSelect('Урок').disabled).toBe(false))
    choose(ruSelect('Курс'), 'c1')
    await waitFor(() => expect(ruSelect('Урок').disabled).toBe(false))

    // the confirm step and a held move
    const move = held(moveAway)
    await ruConfirm({ [MOVE]: move.route })
    expect(shown()).toContain(
      'Переместить в часть «Диалоги» урока «На рынке» (курс «Английский B1»)?',
    )
    expect(shown()).toContain(
      'При переносе в другой урок ответы на этот элемент удаляются, в том числе у учеников с закрытым уроком, а сам элемент убирается из домашних заданий.',
    )
    expect(ruButton('Назад')).toBeTruthy()
    const send = ruButton('Переместить элемент')
    fireEvent.click(send)
    expect(plain(send.textContent)).toContain('Перемещение…')
    await move.release()
    // to another lesson
    await waitFor(() =>
      expect(statusTexts().map(plain)).toContain(
        'Элемент перемещён в урок «На рынке».',
      ),
    )
    expect(
      screen.getByRole('link', { name: 'Открыть урок «На рынке»' }),
    ).toBeTruthy()

    // inside the lesson
    await openRussian({ [MOVE]: moveTo('p2') })
    await ruReady()
    choose(ruSelect('Часть'), 'p2')
    fireEvent.click(ruButton('Переместить элемент'))
    await waitFor(() =>
      expect(statusTexts().map(plain)).toContain(
        'Элемент перемещён в часть «Диалоги».',
      ),
    )

    // the full part and the language mismatch
    for (const [code, message] of [
      [
        'ITEM_LIMIT_REACHED',
        'В части «Диалоги» достигнут предел числа элементов. Выберите другую часть или удалите элемент в этой.',
      ],
      [
        'LANGUAGE_PAIR_MISMATCH',
        'Языки курсов не совпадают. Выберите курс с теми же языками.',
      ],
    ]) {
      await openRussian({ [MOVE]: () => problem(409, code) })
      await ruReady()
      choose(ruSelect('Часть'), 'p2')
      fireEvent.click(ruButton('Переместить элемент'))
      await ruSays(message)
    }

    // the gone states: the item, the course, a part
    await openRussian({ [MOVE]: () => problem(404) })
    await ruReady()
    choose(ruSelect('Часть'), 'p2')
    fireEvent.click(ruButton('Переместить элемент'))
    await ruSays(
      'Этого элемента больше нет в этой части. Возможно, его переместили или удалили.',
    )
    expect(ruButton('Закрыть')).toBeTruthy()
    await openRussian({ [lessonsOf('c2')]: () => problem(404) })
    await ruReady()
    choose(ruSelect('Курс'), 'c2')
    await ruSays('Курса «Английский B2» больше нет. Список обновлён.')
    fireEvent.click(ruButton('Продолжить'))
    expect(plain(screen.getByRole('dialog').textContent)).toContain(
      'Выберите курс.',
    )
    await openRussian({ [partsOf('c1', 'l2')]: () => problem(404) })
    await ruReady()
    choose(ruSelect('Урок'), 'l2')
    await ruSays('Выбранного больше нет. Список обновлён.')
  } finally {
    await act(() => i18n.changeLanguage('en'))
  }
}, 20_000)

test('[web-content-structure/R26-S2] The count sentence in Russian', async () => {
  await act(() => i18n.changeLanguage('ru'))
  try {
    const sentence = (count: number, word: string) =>
      `Урок открыт для ${count} ${word}. Ответы на этот элемент будут удалены.`
    for (const [count, word] of [
      [1, 'ученика'],
      [2, 'учеников'],
      [5, 'учеников'],
      [11, 'учеников'],
      [21, 'ученика'],
    ] as const) {
      const answer = held(impact(count))
      await ruConfirm({ [IMPACT]: answer.route })
      const text = () => plain(screen.getByRole('dialog').textContent)
      expect(text()).toContain('Подсчёт учеников…')
      await answer.release()
      await waitFor(() => expect(text()).toContain(sentence(count, word)))
    }
    await ruConfirm({ [IMPACT]: serverError })
    await waitFor(() =>
      expect(plain(screen.getByRole('dialog').textContent)).toContain(
        'Не удалось подсчитать учеников, которые это видят.',
      ),
    )
  } finally {
    await act(() => i18n.changeLanguage('en'))
  }
}, 20_000)

// A part another tab has hidden, and the move dialog (web-content-structure R31).
const concealed = <T extends object>(part: T) => ({ ...part, hidden: true })

const copies = { en, ru } as const

// The move dialog of the open item, opened and read, in the language of `copy`.
async function openMoveIn(copy: typeof en) {
  open()
  fireEvent.click(
    await screen.findByRole('button', {
      name: copy.items.move.actionFor.replace('{{title}}', 'Theory'),
    }),
  )
  const box = screen.getByRole('dialog')
  const field = (name: string) =>
    within(box).getByRole<HTMLSelectElement>('combobox', { name })
  await waitFor(() =>
    expect(field(copy.items.moveTo.part).disabled).toBe(false),
  )
  return { box, field, partField: () => field(copy.items.moveTo.part) }
}

const describedBy = (element: HTMLElement) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent)

test('[web-content-structure/R31-S3] A move into a hidden part with an item of an unfinished homework', async () => {
  const messages = {
    en: 'An item in a homework that is not finished cannot be moved into a hidden part.',
    ru: 'Элемент из незавершённого домашнего задания нельзя переместить в скрытую часть.',
  }
  try {
    for (const lang of ['en', 'ru'] as const) {
      reset()
      await i18n.changeLanguage(lang)
      const copy = copies[lang] as typeof en
      // given: the page read "Dialogues" as visible, later reads answer it hidden, and the
      // read after the refusal answers another title too
      let reads = 0
      backend({
        [PARTS]: () => {
          reads++
          const second =
            reads === 1
              ? dialogues
              : concealed({
                  ...dialogues,
                  title: reads === 2 ? 'Dialogues' : 'Renamed elsewhere',
                })
          return json([vocabulary, second, quiz])
        },
        [MOVE]: () => problem(409, 'ITEM_IN_HOMEWORK'),
      })
      const { box, partField } = await openMoveIn(copy)
      choose(partField(), 'p2')

      // when
      fireEvent.click(
        within(box).getByRole('button', { name: copy.items.moveTo.submit }),
      )

      // then the dialog stays with its choice and says why
      await within(box).findByText(messages[lang])
      expect(screen.getByRole('dialog')).toBe(box)
      expect(partField().value).toBe('p2')
      // and the item stays in its part
      expect(rowsOf('p1')).toEqual(['i1', 'i3'])
      expect(rowsOf('p2')).toEqual(['i2'])
      // and the read parts mark the part, whose title is not taken over
      const head = () =>
        screen
          .getByRole('heading', { level: 2, name: 'Dialogues', hidden: true })
          .closest('li')!
      await waitFor(() => within(head()).getByText(copy.parts.hidden.mark))
      expect(reads).toBe(3)
      expect(screen.queryByText('Renamed elsewhere')).toBeNull()
    }
  } finally {
    await i18n.changeLanguage('en')
  }
})

// The lines under a field that hold no text and that nothing can point at.
function emptyLines(field: HTMLElement) {
  return [...field.closest('div')!.parentElement!.querySelectorAll('p')]
    .filter((line) => !line.textContent && !line.id)
    .map((line) => line.textContent)
}

test('[web-content-structure/R31-S8] The move dialog says that the chosen part is hidden', async () => {
  try {
    for (const lang of ['en', 'ru'] as const) {
      const copy = copies[lang] as typeof en
      const mark = copy.parts.hidden.mark
      expect(mark).toBe(
        lang === 'en' ? 'Hidden from students' : 'Скрыто от учеников',
      )

      // given a lesson with a hidden and a visible part
      reset()
      await i18n.changeLanguage(lang)
      backend({
        [PARTS]: () => json([vocabulary, concealed(dialogues), quiz]),
      })
      const first = await openMoveIn(copy)
      expect(describedBy(first.partField())).not.toContain(mark)

      // when the hidden part is chosen
      choose(first.partField(), 'p2')

      // then the hint describes the select, and goes with a visible part
      expect(describedBy(first.partField())).toEqual([mark])
      choose(first.partField(), 'p3')
      expect(describedBy(first.partField())).toEqual([])
      expect(within(first.box).queryByText(mark)).toBeNull()
      // and its line stays, empty, without an id, so the buttons do not move
      expect(emptyLines(first.partField())).toEqual([''])

      // and in a lesson whose only part is hidden, and so chosen by itself
      reset()
      backend({ [partsOf('c1', 'l2')]: () => json([concealed(prices)]) })
      const second = await openMoveIn(copy)
      choose(second.field(copy.items.moveTo.lesson), 'l2')
      await waitFor(() => expect(second.partField().value).toBe('p9'))
      expect(describedBy(second.partField())).toEqual([mark])

      // and a lesson without a hidden part has no empty line
      reset()
      backend({ [PARTS]: () => json([vocabulary, dialogues, quiz]) })
      const plain = await openMoveIn(copy)
      choose(plain.partField(), 'p2')
      expect(emptyLines(plain.partField())).toEqual([])
    }
  } finally {
    await i18n.changeLanguage('en')
  }
})
