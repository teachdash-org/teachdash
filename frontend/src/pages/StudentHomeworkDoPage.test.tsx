import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import { waitForFocus } from '../test-focus'
import { statusTexts } from '../test-status'
import { setWide } from '../test-viewport'
import { icons, type IconName } from '../ui/icons'

// jsdom has no layout: the menu's placement would find its opener off screen.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  // only the clock of Date is faked, so `waitFor` and `findBy*` keep their timers
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-03-21T12:00:00Z'))
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  await setUiLanguage('en')
})

type Handler = () => Promise<Response> | Response

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

function user(role: string) {
  return Response.json({
    id: '1',
    name: 'Sam Student',
    email: 's@example.com',
    role,
    timeZone: 'UTC',
    nativeLanguage: 'en',
  })
}

function pending() {
  let finish!: (response: Response) => void
  const promise = new Promise<Response>((resolve) => {
    finish = resolve
  })
  return { promise, finish }
}

const gap = (before: string) => ({
  segments: [{ type: 'text', text: before }, { type: 'gap' }],
})

function item(fields: Record<string, unknown> = {}) {
  return {
    id: 'i1',
    type: 'gap-fill',
    title: null,
    content: gap('I have a '),
    lessonId: '11',
    lessonTitle: 'Past',
    available: true,
    state: 'todo',
    locked: false,
    answer: null,
    ...fields,
  }
}

function answer(itemId: string, fields: Record<string, unknown> = {}) {
  return {
    itemId,
    result: 'correct',
    answer: ['cat'],
    submittedAt: '2026-03-20T10:00:00Z',
    itemChanged: false,
    locked: false,
    ...fields,
  }
}

function homework(fields: Record<string, unknown> = {}) {
  return {
    id: '5',
    courseId: '7',
    courseTitle: 'English B1',
    teacherName: 'Anna',
    title: 'Week 1',
    instruction: null,
    dueDate: null,
    status: 'new',
    createdAt: '2026-03-09T12:00:00Z',
    sentAt: null,
    reviewComment: null,
    reviewCommentAt: null,
    items: [item()],
    ...fields,
  }
}

const serves =
  (fields: Record<string, unknown> = {}) =>
  () =>
    Response.json(homework(fields))
const failing = () => problem(500, 'INTERNAL_ERROR')

const HOMEWORK = 'student/homework/5'

// Answers each API path; anything else is a 401 problem.
function backend(
  read: Handler = serves(),
  routes: Record<string, Handler> = {},
  role = 'STUDENT',
) {
  const all: Record<string, Handler> = {
    me: () => user(role),
    languages: () => Response.json([{ code: 'en', content: false }]),
    [HOMEWORK]: read,
    'student/homework': () => Response.json([]),
    'student/courses': () => Response.json([]),
    'student/teachers': () => Response.json([]),
    ...routes,
  }
  fetchMock.mockImplementation((url: string) => {
    const handler = all[url.replace('/api/', '').split('?')[0]]
    return Promise.resolve(
      handler ? handler() : problem(401, 'UNAUTHENTICATED'),
    )
  })
}

function reads() {
  return fetchMock.mock.calls.filter((call) =>
    String(call[0]).startsWith('/api/student/homework/'),
  )
}

function open(wide = true) {
  setWide(wide)
  return render(
    <MemoryRouter initialEntries={['/student/homework/5']}>
      <App />
    </MemoryRouter>,
  )
}

const h1 = (name: string) => screen.findByRole('heading', { level: 1, name })
const main = () => screen.getByRole('main')
const tryAgain = () =>
  screen.getByRole('button', { name: en.ui.tryAgain }) as HTMLButtonElement
// The question a level 2 heading opens: the heading and what follows it.
const question = (number: number) =>
  within(
    screen.getByRole('heading', { level: 2, name: `Question ${number}` })
      .parentElement!,
  )

function iconMarkup(name: IconName) {
  const Icon = icons[name]
  const view = render(<Icon size="small" />)
  const markup = view.container.innerHTML
  view.unmount()
  return markup
}

test('[web-homework/R13-S1] The page head of a new homework', async () => {
  backend(
    serves({ instruction: 'Do both.\nTake care.', dueDate: '2026-03-20' }),
  )
  const view = open()

  await h1('Week 1')
  expect(reads()).toHaveLength(1)
  expect(within(main()).getByText('English B1')).toBeTruthy()
  const badge = within(main()).getByText('New')
  expect(badge.innerHTML).toContain(iconMarkup('todo'))
  expect(
    within(main()).getByText('Overdue: was due March 20, 2026'),
  ).toBeTruthy()
  const instruction = within(main()).getByText(/Do both/)
  expect(instruction.textContent).toBe('Do both.\nTake care.')
  expect(within(main()).queryByText(en.studentLesson.review.comment)).toBeNull()
  expect(statusTexts(within(main()))).toEqual([])
  view.unmount()

  backend(serves({ dueDate: '2026-03-25' }))
  open()
  await h1('Week 1')
  expect(within(main()).getByText('Due March 25, 2026')).toBeTruthy()
  expect(within(main()).queryByText(/Overdue/)).toBeNull()
})

test('the teacher overall comment shows after a return or completion only', async () => {
  for (const status of ['new', 'on review', 'returned', 'completed']) {
    backend(serves({ status, reviewComment: 'Redo the second one.' }))
    const view = open()
    await h1('Week 1')
    expect(
      within(main()).queryByText('Redo the second one.') !== null,
      status,
    ).toBe(status === 'returned' || status === 'completed')
    view.unmount()
  }
})

test('[web-homework/R13-S2] A homework without a title or instruction', async () => {
  // noon UTC is the same day in every zone the tests run in
  backend(serves({ title: null }))
  open()

  await h1('Homework of March 9, 2026')
  // the head holds the meta line alone: no instruction, due line or placeholder
  const meta = within(main()).getByText('English B1').closest('p')!
  expect(meta.textContent).toBe('English B1New')
  expect(meta.parentElement!.children).toHaveLength(1)
  expect(within(main()).queryByText(/Due|Overdue/)).toBeNull()
})

test('[web-homework/R13-S3] Items are numbered in the order received', async () => {
  backend(
    serves({
      items: [
        item({ id: 'a', title: 'Verbs', content: gap('First ') }),
        item({
          id: 'b',
          lessonId: '12',
          lessonTitle: 'Food',
          content: gap('Second '),
        }),
        item({ id: 'c', content: gap('Third ') }),
      ],
    }),
  )
  open()
  await h1('Week 1')

  expect(
    screen
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.querySelector('[aria-hidden]')!.textContent),
  ).toEqual(['1', '2', '3'])
  for (const [index, text] of ['First', 'Second', 'Third'].entries()) {
    expect(question(index + 1).getByText(text, { exact: false })).toBeTruthy()
    expect(question(index + 1).getAllByRole('textbox')).toHaveLength(1)
  }
  expect(
    question(1).getByRole('heading', { level: 3, name: 'Verbs' }),
  ).toBeTruthy()
})

test('[web-homework/R13-S4] Stored answers, results and the teacher verdict and comment', async () => {
  backend(
    serves({
      items: [
        item({ id: 'a', state: 'done', answer: answer('a') }),
        item({
          id: 'b',
          state: 'redo',
          answer: answer('b', {
            result: 'wrong',
            answer: ['dog'],
            checkedAt: '2026-03-20T12:00:00Z',
            comment: 'Look again.',
          }),
        }),
        item({ id: 'c' }),
      ],
    }),
  )
  open()
  await h1('Week 1')

  const value = (number: number) =>
    (question(number).getByRole('textbox') as HTMLInputElement).value
  expect([value(1), value(2), value(3)]).toEqual(['cat', 'dog', ''])
  expect(question(1).getByText(en.studentLesson.result.correct)).toBeTruthy()
  expect(question(2).getByText(en.studentLesson.result.wrong)).toBeTruthy()
  expect(
    question(2).getByText(en.studentLesson.review.checked, {
      exact: false,
    }),
  ).toBeTruthy()
  expect(question(2).getByText('Look again.')).toBeTruthy()
  expect(within(main()).queryByText(/Done|To redo/)).toBeNull()
  // the items take no answers yet, and say nothing of a lock that is not there
  expect(within(main()).queryByRole('button')).toBeNull()
  expect(within(main()).queryByText(en.studentLesson.locked)).toBeNull()
})

test('[web-homework/R13-S15] An item of a closed lesson', async () => {
  backend(
    serves({
      items: [
        item({ id: 'a' }),
        item({
          id: 'b',
          title: 'Colours',
          lessonTitle: 'Food',
          available: false,
          content: null,
          state: 'redo',
        }),
      ],
    }),
  )
  open()
  await h1('Week 1')

  const closed = question(2)
  expect(
    closed.getByRole('heading', { level: 3, name: 'Colours' }),
  ).toBeTruthy()
  expect(closed.getByText('Lesson: Food')).toBeTruthy()
  const state = closed.getByText('Not available now')
  expect(state.innerHTML).toContain(iconMarkup('lock'))
  expect(closed.queryByRole('textbox')).toBeNull()
  expect(closed.queryByRole('button')).toBeNull()
  expect(closed.queryByText(/Answered|To redo/)).toBeNull()
})

test('[web-homework/R13-S16] A homework with no items', async () => {
  backend(serves({ items: [] }))
  open()
  await h1('Week 1')

  expect(within(main()).getByText('English B1')).toBeTruthy()
  expect(
    within(main()).getByText('This homework has no questions to show.'),
  ).toBeTruthy()
  expect(within(main()).queryByRole('heading', { level: 2 })).toBeNull()
  expect(within(main()).queryByRole('button')).toBeNull()
})

test('[web-homework/R13-S17] An item of an unsupported type', async () => {
  backend(
    serves({
      items: [
        item({ id: 'a' }),
        item({ id: 'b', type: 'hologram' }),
        item({ id: 'c' }),
      ],
    }),
  )
  open()
  await h1('Week 1')

  expect(question(2).getByText('This item cannot be shown yet.')).toBeTruthy()
  expect(question(1).getByRole('textbox')).toBeTruthy()
  expect(question(3).getByRole('textbox')).toBeTruthy()
})

test('[web-homework/R13-S18] The homework is loading', async () => {
  const held = pending()
  backend(() => held.promise)
  open()

  await h1('Homework')
  expect(await screen.findByText('Loading…')).toBeTruthy()
  expect(within(main()).queryByRole('textbox')).toBeNull()
  expect(within(main()).queryByRole('button')).toBeNull()
  expect(within(main()).queryByRole('heading', { level: 2 })).toBeNull()

  held.finish(serves()())
  await h1('Week 1')
  expect(screen.queryByText('Loading…')).toBeNull()
})

test('[web-homework/R13-S19] The homework fails to load and Try again works', async () => {
  backend(failing)
  const view = open()

  // before the press
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe('The homework could not be loaded.')
  expect(tryAgain().className).toContain('secondary')

  // a pending retry that fails
  let held = pending()
  backend(() => held.promise)
  fetchMock.mockClear()
  tryAgain().focus()
  fireEvent.click(tryAgain())
  expect(tryAgain().getAttribute('aria-disabled')).toBe('true')
  expect(tryAgain().disabled).toBe(false)
  expect(document.activeElement).toBe(tryAgain())
  fireEvent.click(tryAgain())
  expect(reads()).toHaveLength(1)
  held.finish(failing())
  await waitFor(() =>
    expect(tryAgain().getAttribute('aria-disabled')).not.toBe('true'),
  )
  expect(screen.getByRole('alert')).toBeTruthy()
  expect(document.activeElement).toBe(tryAgain())

  // a successful retry
  held = pending()
  backend(() => held.promise)
  fireEvent.click(tryAgain())
  held.finish(serves()())
  const title = await h1('Week 1')
  await waitForFocus(title)
  view.unmount()

  // focus the student has moved meanwhile stays
  backend(failing)
  open()
  await screen.findByRole('alert')
  held = pending()
  backend(() => held.promise)
  tryAgain().focus()
  fireEvent.click(tryAgain())
  const elsewhere = within(
    screen.getByRole('navigation', { name: en.rail.label }),
  ).getByRole('link', { name: en.rail.homework })
  elsewhere.focus()
  held.finish(serves()())
  await h1('Week 1')
  expect(document.activeElement).toBe(elsewhere)
})

test('[web-homework/R13-S20] A homework that is not available', async () => {
  backend(() => problem(404, 'NOT_FOUND'))
  open()

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(
    'This homework is not available. It may have been deleted.',
  )
  await h1('Homework')
  expect(
    within(main())
      .getByRole('link', { name: 'Go to homework' })
      .getAttribute('href'),
  ).toBe('/student/homework')
  expect(within(main()).queryByRole('button')).toBeNull()
  expect(within(main()).queryByRole('heading', { level: 2 })).toBeNull()
})

test('[web-homework/R13-S21] An unusable response is a load error', async () => {
  const good = item()
  const bodies: [string, unknown][] = [
    ['not an object', [homework()]],
    ['no id', homework({ id: '' })],
    ['no courseId', homework({ courseId: null })],
    ['a courseTitle', homework({ courseTitle: 5 })],
    ['a teacherName', homework({ teacherName: null })],
    ['a title', homework({ title: 5 })],
    ['an instruction', homework({ instruction: 5 })],
    ['a sentAt', homework({ sentAt: 5 })],
    ['a reviewComment', homework({ reviewComment: {} })],
    ['a due date', homework({ dueDate: '2026-02-30' })],
    ['a status', homework({ status: 'done' })],
    ['no createdAt', homework({ createdAt: undefined })],
    ['a createdAt', homework({ createdAt: 'today' })],
    ['items', homework({ items: {} })],
    ['a null item', homework({ items: [good, null] })],
    ['an item id', homework({ items: [good, item({ id: '' })] })],
    ['a lessonId', homework({ items: [good, item({ lessonId: null })] })],
    ['available', homework({ items: [good, item({ available: 'yes' })] })],
    ['locked', homework({ items: [good, item({ locked: undefined })] })],
    ['a state', homework({ items: [good, item({ state: 'new' })] })],
    ['an answer', homework({ items: [good, item({ answer: 'cat' })] })],
  ]
  for (const [name, body] of bodies) {
    backend(() => Response.json(body))
    const view = open()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent, name).toBe(en.homeworkPage.loadFailed)
    expect(tryAgain(), name).toBeTruthy()
    expect(within(main()).queryByRole('heading', { level: 2 }), name).toBeNull()
    expect(within(main()).queryByText('English B1'), name).toBeNull()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-homework/R13-S22] Only a student reaches the page, and a session end is handled', async () => {
  for (const [role, landing] of [
    ['ADMIN', en.rail.teachers],
    ['TEACHER', en.rail.courses],
  ] as const) {
    backend(serves(), {}, role)
    const view = open()
    await h1(landing)
    expect(reads(), role).toHaveLength(0)
    view.unmount()
    fetchMock.mockReset()
  }

  backend(serves(), { me: () => problem(401, 'UNAUTHENTICATED') })
  open()
  await h1(en.login.title)
  expect(reads()).toHaveLength(0)
})

test('[web-homework/R13-S23] A failed Log out shows the banner on the page', async () => {
  for (const wide of [true, false]) {
    backend(serves(), { 'auth/logout': failing })
    const view = open(wide)
    const title = await h1('Week 1')
    const trigger = await screen.findByRole('button', {
      name: en.header.profile,
    })

    fireEvent.click(trigger)
    fireEvent.click(
      within(screen.getByRole('menu')).getByRole('menuitem', {
        name: en.header.logout,
      }),
    )

    const alert = await within(main()).findByRole('alert')
    expect(alert.textContent).toBe(en.header.logoutError)
    expect(
      title.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    await waitForFocus(trigger)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-homework/R13-S24] The item content carries the course language', async () => {
  await setUiLanguage('ru')
  const marked = () => main().querySelector('[lang]')?.getAttribute('lang')
  backend(serves(), {
    'student/courses': () =>
      Response.json([
        {
          id: '7',
          title: 'English B1',
          instructionLanguage: 'ru',
          targetLanguage: 'en',
        },
      ]),
  })
  const view = open()
  await h1('Week 1')
  await waitFor(() => expect(marked()).toBe('en'))
  view.unmount()

  backend(serves(), { 'student/courses': failing })
  open()
  await h1('Week 1')
  expect(marked()).toBe('ru')
  expect(within(main()).queryByRole('alert')).toBeNull()
})
