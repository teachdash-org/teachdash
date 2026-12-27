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
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest'
import { App } from '../App'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import { waitForFocus } from '../test-focus'
import { statusTexts } from '../test-status'
import { setWide } from '../test-viewport'
import { FakeXhr } from '../items/photo-answer/testKit'
import { icons, type IconName } from '../ui/icons'
import frameStyles from '../ui/AnswerFrame.module.css'

// jsdom has no layout: the menu's placement would find its opener off screen.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

vi.mock('../media/prepareImage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../media/prepareImage')>()),
  prepareImage: vi.fn(() => Promise.resolve(new Blob(['x']))),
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

const panel = () => screen.getByRole('complementary')
// The state words of the panel, in the order of the questions.
const panelStates = () =>
  within(panel())
    .getAllByRole('link')
    .map((link) => link.lastElementChild!.textContent)
const box = (number: number) =>
  question(number).getByRole('textbox') as HTMLInputElement
const type = (number: number, value: string) =>
  fireEvent.change(box(number), { target: { value } })
const saveButton = (number: number) =>
  question(number).getByRole('button', { name: 'Save' }) as HTMLButtonElement
// A browser focuses a pressed button; `fireEvent.click` alone does not.
function press(button: HTMLElement) {
  button.focus()
  fireEvent.click(button)
}
const answerPath = (lessonId: string, itemId: string) =>
  `student/courses/7/lessons/${lessonId}/items/${itemId}/answer`
const calls = (method: string) =>
  fetchMock.mock.calls.filter(
    (call) => (call[1] as RequestInit | undefined)?.method === method,
  )
const counts = () =>
  within(main())
    .queryAllByText(/^(Answered|Not saved): /)
    .map((line) => line.textContent)
const lockedLine = () => within(main()).queryByText(en.studentLesson.locked)
const lockFrame = () => lockedLine()?.closest('[tabindex]') ?? null
const heading = (number: number) =>
  screen.getByRole('heading', { level: 2, name: `Question ${number}` })

const sendTo = () =>
  screen.getByRole('button', { name: 'Send to Anna' }) as HTMLButtonElement
const confirmation = () =>
  screen.getByRole('dialog', { name: en.homeworkPage.confirm.title })
const dialogButton = (name: string) =>
  within(confirmation()).getByRole('button', { name }) as HTMLButtonElement
// The lines of the open dialog's description after what a send means.
const dialogLines = () => {
  const description = document.getElementById(
    confirmation().getAttribute('aria-describedby')!,
  )!
  const [body, ...lines] = [...description.children].map(
    (line) => line.textContent,
  )
  expect(body).toBe(en.homeworkPage.confirm.body)
  return lines
}
// Opens the confirmation, reads its lines and goes back.
function confirmationLines() {
  press(sendTo())
  const lines = dialogLines()
  fireEvent.click(dialogButton(en.homeworkPage.confirm.keep))
  expect(screen.queryByRole('dialog')).toBeNull()
  return lines
}
async function confirmSend() {
  press(sendTo())
  await act(async () => {
    press(dialogButton(en.homeworkPage.confirm.send))
  })
}

function noPanelNoBar() {
  expect(screen.queryByRole('complementary')).toBeNull()
  expect(screen.queryByRole('button', { name: /^Send to/ })).toBeNull()
  expect(counts()).toEqual([])
}

// A homework the test changes between reads, as the backend would.
function server(fields: Record<string, unknown>) {
  const state = { homework: homework(fields), answer: undefined as unknown }
  return {
    state,
    read: () => Response.json(state.homework),
    set(next: Record<string, unknown>) {
      state.homework = { ...state.homework, ...next }
    },
    // Replaces fields of one item.
    setItem(id: string, next: Record<string, unknown>) {
      state.homework = {
        ...state.homework,
        items: state.homework.items.map((one) =>
          one.id === id ? { ...one, ...next } : one,
        ),
      }
    },
  }
}

const saved = (itemId: string) => () =>
  Response.json({
    itemId,
    result: 'correct',
    submittedAt: '2026-03-21T12:00:00Z',
  })
const noContent = () => new Response(null, { status: 204 })
const notFound = () => problem(404, 'NOT_FOUND')
const locked = () => problem(409, 'HOMEWORK_LOCKED')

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
      .flatMap((heading) => heading.querySelector('[aria-hidden]') ?? [])
      .map((number) => number.textContent),
  ).toEqual(['1', '2', '3'])
  for (const [index, text] of ['First', 'Second', 'Third'].entries()) {
    expect(question(index + 1).getByText(text, { exact: false })).toBeTruthy()
    expect(question(index + 1).getAllByRole('textbox')).toHaveLength(1)
  }
  expect(
    question(1).getByRole('heading', { level: 3, name: 'Verbs' }),
  ).toBeTruthy()

  type(3, 'typed')
  expect(box(3).value).toBe('typed')
  expect(box(1).value).toBe('')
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
  expect(panelStates()).toEqual(['Answered', 'Answered', 'Not answered'])
  expect(within(document.body).queryByText(/Done|To redo/)).toBeNull()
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
          answer: answer('b'),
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
  expect(closed.queryByText(en.studentLesson.result.correct)).toBeNull()
  expect(
    within(panel())
      .getByRole('link', { name: /Question 2/ })
      .getAttribute('href'),
  ).toBe('#question-2')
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
  noPanelNoBar()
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
  type(1, 'one')
  type(3, 'three')
  expect([box(1).value, box(3).value]).toEqual(['one', 'three'])
  expect(saveButton(1)).toBeTruthy()
  expect(panelStates()[1]).toBe('Not answered')
})

test('[web-homework/R13-S18] The homework is loading', async () => {
  const held = pending()
  backend(() => held.promise)
  open()

  const title = await h1('Homework')
  const loading = await screen.findByText('Loading…')
  expect(
    title.compareDocumentPosition(loading) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(within(main()).queryByRole('textbox')).toBeNull()
  expect(within(main()).queryByRole('button')).toBeNull()
  expect(within(main()).queryByRole('heading', { level: 2 })).toBeNull()
  noPanelNoBar()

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
  noPanelNoBar()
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
  const visitor = open()
  await h1(en.login.title)
  expect(reads()).toHaveLength(0)
  visitor.unmount()
  fetchMock.mockReset()

  backend(serves(), {
    [answerPath('11', 'i1')]: () => problem(401, 'UNAUTHENTICATED'),
  })
  open()
  await h1('Week 1')
  type(1, 'cat')
  press(saveButton(1))
  await h1(en.login.title)
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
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

test('[web-homework/R13-S5] Each item is saved to its own lesson', async () => {
  const held = pending()
  const data = server({
    items: [
      item({ id: 'a', lessonId: '11' }),
      item({ id: 'b', lessonId: '12' }),
    ],
  })
  backend(data.read, { [answerPath('12', 'b')]: () => held.promise })
  open()
  await h1('Week 1')

  type(2, 'cat')
  const button = saveButton(2)
  press(button)
  await waitFor(() => expect(button.disabled).toBe(true))
  expect(button.getAttribute('aria-busy')).toBe('true')
  // the hidden "Save" holds the width beside "Saving…"
  expect(button.textContent).toBe('SaveSaving…')
  expect(calls('PUT').map((call) => call[0])).toEqual([
    `/api/${answerPath('12', 'b')}`,
  ])

  data.setItem('b', { answer: answer('b', { result: 'wrong' }) })
  held.finish(saved('b')())
  expect(
    await question(2).findByText(en.studentLesson.result.wrong, {
      selector: 'p *, p',
    }),
  ).toBeTruthy()
  expect(panelStates()).toEqual(['Not answered', 'Answered'])
  expect(counts()).toEqual(['Answered: 1 of 2'])
  expect(saveButton(2).className).toContain('secondary')
  expect(question(2).queryByRole('button', { name: 'Send' })).toBeNull()
  expect(
    screen.getByRole('button', { name: 'Send to Anna' }).className,
  ).toContain('primary')
})

const previousLine = () =>
  within(main()).queryByText(en.studentLesson.previousResult)
const noSaveButton = (number: number) =>
  expect(question(number).queryByRole('button', { name: 'Save' })).toBeNull()

test('a saved right answer has no "Save" until an edit, and focus goes to its result line', async () => {
  const data = server({ items: [item({ id: 'a' })] })
  backend(data.read, {
    [answerPath('11', 'a')]: () => {
      data.setItem('a', { answer: answer('a') })
      return saved('a')()
    },
  })
  open()
  await h1('Week 1')
  type(1, 'cat')
  press(saveButton(1))

  const result = await question(1).findByText(en.studentLesson.result.correct, {
    selector: 'p *, p',
  })
  await waitForFocus(result.closest('[tabindex="-1"]')!)
  noSaveButton(1)
  expect(previousLine()).toBeNull()
  expect(panelStates()).toEqual(['Answered'])
  expect(counts()).toEqual(['Answered: 1 of 1'])

  type(1, 'dog')
  expect(saveButton(1).disabled).toBe(false)
  expect(previousLine()).not.toBeNull()
  expect(panelStates()).toEqual(['Not saved'])
  expect(counts()).toEqual(['Answered: 1 of 1', 'Not saved: 1'])

  type(1, 'cat')
  noSaveButton(1)
  expect(previousLine()).toBeNull()
  expect(panelStates()).toEqual(['Answered'])
  expect(counts()).toEqual(['Answered: 1 of 1'])
  expect(calls('PUT')).toHaveLength(1)
})

test('the panel and the bar are current in the commit that shows the result', async () => {
  const held = pending()
  const data = server({ items: [item({ id: 'a' })] })
  backend(data.read, { [answerPath('11', 'a')]: () => held.promise })
  open()
  await h1('Week 1')
  type(1, 'cat')
  press(saveButton(1))

  // the observer runs after a commit and before its passive effects
  let atResult: unknown
  const observer = new MutationObserver(() => {
    if (
      !screen.queryByText(en.studentLesson.result.correct, {
        selector: 'p *, p',
      })
    )
      return
    atResult ??= [panelStates(), counts()]
  })
  observer.observe(main().ownerDocument.body, {
    subtree: true,
    childList: true,
    characterData: true,
  })
  data.setItem('a', { answer: answer('a') })
  held.finish(saved('a')())
  await waitFor(() => expect(atResult).toBeDefined())
  observer.disconnect()
  expect(atResult).toEqual([['Answered'], ['Answered: 1 of 1']])
})

class FakeTrack extends EventTarget {
  stop = vi.fn()
}

class FakeRecorder extends EventTarget {
  static isTypeSupported = (type: string) => type === 'audio/webm;codecs=opus'
  state: 'inactive' | 'recording' = 'inactive'
  mimeType: string
  constructor(_stream: MediaStream, options: { mimeType: string }) {
    super()
    this.mimeType = options.mimeType
  }
  start() {
    this.state = 'recording'
    this.dispatchEvent(new Event('start'))
  }
  stop() {
    this.state = 'inactive'
    const event = new Event('dataavailable')
    Object.defineProperty(event, 'data', {
      value: new Blob([new Uint8Array(1000)]),
    })
    this.dispatchEvent(event)
    this.dispatchEvent(new Event('stop'))
  }
}

// Held: the permission prompt is still open, the recording is not yet made.
let permissionHeld = false

function fakeMedia() {
  permissionHeld = false
  FakeXhr.instances = []
  vi.stubGlobal('MediaRecorder', FakeRecorder)
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
  Object.assign(URL, {
    createObjectURL: () => 'blob:fake',
    revokeObjectURL: () => undefined,
  })
  Object.defineProperty(navigator, 'mediaDevices', {
    value: {
      getUserMedia: () =>
        permissionHeld
          ? new Promise(() => {})
          : Promise.resolve({ getTracks: () => [new FakeTrack()] }),
    },
    configurable: true,
  })
}

const settle = () => act(async () => {})
const pressIn = async (number: number, name: string) => {
  await act(async () => {
    press(question(number).getByRole('button', { name }))
  })
}
const pickPhoto = async (number: number) => {
  const input =
    heading(number).parentElement!.querySelectorAll<HTMLInputElement>(
      'input[type="file"]',
    )[1]
  await act(async () => {
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] },
    })
  })
  await settle()
}
const uploaded = async (kind: 'audio' | 'image') => {
  await act(async () => {
    FakeXhr.instances.at(-1)!.answer(
      201,
      JSON.stringify({
        id: MEDIA,
        kind,
        contentType: kind === 'audio' ? 'audio/webm' : 'image/jpeg',
        sizeBytes: 5,
      }),
    )
  })
}

const MEDIA = '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f70'
const voiceItem = (fields: Record<string, unknown> = {}) =>
  item({
    id: 'v',
    type: 'voice-recording',
    lessonId: '11',
    content: { prompt: 'Say it.', timeLimitSeconds: 60 },
    ...fields,
  })
const photoItem = (fields: Record<string, unknown> = {}) =>
  item({
    id: 'p',
    type: 'photo-answer',
    lessonId: '12',
    content: { prompt: 'Photograph it.', maxPhotos: 3 },
    ...fields,
  })

test('[web-homework/R13-S6] Voice and photo answers are recorded and saved on the page', async () => {
  fakeMedia()
  const data = server({ items: [voiceItem(), photoItem()] })
  backend(data.read, {
    [answerPath('11', 'v')]: () => {
      data.setItem('v', { answer: answer('v', { answer: { mediaId: MEDIA } }) })
      return saved('v')()
    },
    [answerPath('12', 'p')]: () => {
      data.setItem('p', {
        answer: answer('p', { answer: { mediaIds: [MEDIA] } }),
      })
      return saved('p')()
    },
  })
  open()
  await h1('Week 1')

  await pressIn(1, 'Record')
  await settle()
  await pressIn(1, 'Stop')
  await pressIn(1, 'Use this recording')
  await uploaded('audio')
  await pickPhoto(2)
  await uploaded('image')

  press(saveButton(1))
  await waitFor(() => expect(panelStates()[0]).toBe('Answered'))
  press(saveButton(2))
  await waitFor(() => expect(panelStates()).toEqual(['Answered', 'Answered']))
  expect(calls('PUT').map((call) => call[0])).toEqual([
    `/api/${answerPath('11', 'v')}`,
    `/api/${answerPath('12', 'p')}`,
  ])
  expect(calls('PUT').map((call) => (call[1] as RequestInit).body)).toEqual([
    JSON.stringify({ mediaId: MEDIA }),
    JSON.stringify({ mediaIds: [MEDIA] }),
  ])
})

const restartDialog = () => within(screen.getByRole('dialog', { name: /./ }))
async function answerAgain(number: number) {
  press(
    question(number).getByRole('button', {
      name: en.studentLesson.restart.item.action,
    }),
  )
  await act(async () => {
    fireEvent.click(
      restartDialog().getByRole('button', {
        name: en.studentLesson.restart.item.action,
      }),
    )
  })
}
const restartButtons = () =>
  screen.queryAllByRole('button', {
    name: en.studentLesson.restart.item.action,
  })

test('[web-homework/R13-S7] An answered item can be answered again', async () => {
  const data = server({
    items: [
      item({ id: 'a', answer: answer('a') }),
      item({ id: 'b', locked: true, answer: answer('b', { locked: true }) }),
    ],
  })
  backend(data.read, {
    [answerPath('11', 'a')]: noContent,
  })
  const view = open()
  await h1('Week 1')
  // the locked item has none
  expect(restartButtons()).toHaveLength(1)

  await answerAgain(1)
  await waitFor(() => expect(box(1).value).toBe(''))
  expect(calls('DELETE').map((call) => call[0])).toEqual([
    `/api/${answerPath('11', 'a')}`,
  ])
  expect(panelStates()[0]).toBe('Not answered')
  view.unmount()

  backend(serves({ status: 'on review', items: data.state.homework.items }))
  const review = open()
  await h1('Week 1')
  expect(restartButtons()).toHaveLength(0)
  review.unmount()

  fakeMedia()
  for (const one of [
    voiceItem({ answer: answer('v', { answer: { mediaId: MEDIA } }) }),
    photoItem({ answer: answer('p', { answer: { mediaIds: [MEDIA] } }) }),
  ]) {
    backend(serves({ items: [one] }), {
      [answerPath(one.lessonId as string, one.id as string)]: noContent,
    })
    const media = open()
    await h1('Week 1')
    await answerAgain(1)
    await waitFor(() => expect(panelStates()).toEqual(['Not answered']))
    media.unmount()
    fetchMock.mockReset()
  }
})

test('[web-homework/R13-S8] A failed save keeps what the student typed', async () => {
  let failure: () => Response = () => problem(500, 'INTERNAL_ERROR')
  backend(serves(), { [answerPath('11', 'i1')]: () => failure() })
  open()
  await h1('Week 1')

  type(1, 'dog')
  press(saveButton(1))
  expect(
    await question(1).findByText('The answer could not be saved. Try again.'),
  ).toBeTruthy()
  expect(box(1).value).toBe('dog')
  expect(saveButton(1).disabled).toBe(false)
  expect(panelStates()).toEqual(['Not saved'])

  for (const [response, text] of [
    [
      () => problem(413, 'PAYLOAD_TOO_LARGE'),
      'The answer is too large to save. Shorten it and save again.',
    ],
    [
      () =>
        new Response(
          JSON.stringify({
            status: 400,
            code: 'VALIDATION_FAILED',
            errors: [{ field: 'answer', code: 'INVALID_FORMAT' }],
          }),
          {
            status: 400,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      'This item changed. Reload it and answer again.',
    ],
  ] as const) {
    failure = response
    press(saveButton(1))
    expect(await question(1).findByText(text)).toBeTruthy()
  }

  // a 200 whose read after it fails
  failure = saved('i1')
  let readFails = false
  backend(() => (readFails ? failing() : serves()()), {
    [answerPath('11', 'i1')]: () => failure(),
  })
  readFails = true
  press(saveButton(1))
  expect(
    await question(1).findByText(
      'Your answer was saved, but the details of the result could not be loaded.',
    ),
  ).toBeTruthy()
})

test('[web-homework/R13-S9] A save answered 404 re-reads the homework', async () => {
  for (const run of ['closed lesson', 'deleted']) {
    const data = server({
      items: [item({ id: 'a' }), item({ id: 'b', lessonId: '12' })],
    })
    let deleted = false
    backend(() => (deleted ? notFound() : data.read()), {
      [answerPath('12', 'b')]: () => {
        if (run === 'deleted') deleted = true
        else data.setItem('b', { available: false, content: null })
        return notFound()
      },
    })
    const view = open()
    await h1('Week 1')
    type(1, 'first')
    type(2, 'second')
    fetchMock.mockClear()
    press(saveButton(2))

    if (run === 'closed lesson') {
      await waitFor(() =>
        expect(question(2).getByText('Not available now')).toBeTruthy(),
      )
      await waitForFocus(heading(2))
      expect(box(1).value).toBe('first')
    } else {
      expect(await screen.findByText(en.homeworkPage.notFound)).toBeTruthy()
      await waitForFocus(await h1('Homework'))
    }
    expect(reads(), run).toHaveLength(1)
    view.unmount()
    fetchMock.mockReset()
  }
})

const statusLine = () =>
  screen.getByText(en.homeworkPage.onReview).closest('[tabindex]')!

test('[web-homework/R13-S10] A save refused because the homework was sent', async () => {
  const data = server({})
  const held = pending()
  let sent = false
  backend(() => (sent ? held.promise : data.read()), {
    [answerPath('11', 'i1')]: () => {
      sent = true
      return locked()
    },
  })
  open()
  await h1('Week 1')
  type(1, 'cat')
  fetchMock.mockClear()
  press(saveButton(1))

  await waitFor(() => expect(lockedLine()).toBeTruthy())
  await waitForFocus(lockFrame)
  expect(reads()).toHaveLength(1)

  held.finish(Response.json(homework({ status: 'on review' })))
  await waitFor(() => expect(lockedLine()).toBeNull())
  await waitForFocus(statusLine)
  expect(box(1).disabled).toBe(true)
  // nothing typed looks sent
  expect(box(1).value).toBe('')
  expect(question(1).queryByRole('button', { name: 'Save' })).toBeNull()
  expect(screen.queryByRole('button', { name: /^Send to/ })).toBeNull()
  expect(screen.queryByText(en.homeworkPage.whenSend.title)).toBeNull()
})

test('[web-homework/R13-S10] A save refused for want of attempts keeps its line after the re-read', async () => {
  const data = server({ items: [item({ answer: answer('i1') })] })
  backend(data.read, {
    [answerPath('11', 'i1')]: () => problem(409, 'NO_ATTEMPTS_LEFT'),
  })
  open()
  await h1('Week 1')
  type(1, 'dog')
  fetchMock.mockClear()
  press(saveButton(1))

  await waitFor(() => expect(reads()).toHaveLength(1))
  await settle()

  expect(lockedLine()).toBeTruthy()
  await waitForFocus(lockFrame)
  expect(box(1).disabled).toBe(true)
  expect(question(1).queryByRole('button', { name: 'Save' })).toBeNull()
})

test('[web-homework/R13-S11] An item locked elsewhere leaves the others as typed', async () => {
  for (const run of ['at load', 'after a save']) {
    const data = server({
      items: [
        item({ id: 'a' }),
        item({ id: 'b', lessonId: '12', locked: run === 'at load' }),
      ],
    })
    backend(data.read, {
      [answerPath('12', 'b')]: () => {
        data.setItem('b', { locked: true })
        return locked()
      },
    })
    const view = open()
    await h1('Week 1')
    type(1, 'kept')
    if (run === 'after a save') {
      type(2, 'x')
      fetchMock.mockClear()
      press(saveButton(2))
      await waitFor(() => expect(reads()).toHaveLength(1))
      await waitForFocus(lockFrame)
      await settle()
      await waitForFocus(lockFrame)
    }
    expect(box(2).disabled).toBe(true)
    expect(question(2).queryByRole('button', { name: 'Save' })).toBeNull()
    expect(question(2).getByText(en.studentLesson.locked)).toBeTruthy()
    expect(box(1).value, run).toBe('kept')
    expect(saveButton(1)).toBeTruthy()
    expect(within(main()).getByText('New')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Send to Anna' })).toBeTruthy()
    // a locked item is not one to save
    expect(panelStates()[1]).toBe('Not answered')
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-homework/R13-S12] The panel states of an editable homework', async () => {
  backend(
    serves({
      items: [
        item({ id: 'a', answer: answer('a') }),
        item({ id: 'b' }),
        item({ id: 'c', available: false, content: null }),
      ],
    }),
  )
  open()
  await h1('Week 1')

  expect(panelStates()).toEqual([
    'Answered',
    'Not answered',
    'Not available now',
  ])
  const shown = within(panel())
    .getAllByRole('link')
    .map((link) => link.querySelector('svg')!.outerHTML)
  expect(shown).toEqual((['check', 'todo', 'lock'] as const).map(iconMarkup))
  expect(within(panel()).queryByText('Not saved')).toBeNull()

  type(1, 'cats')
  type(2, 'dog')
  expect(panelStates()).toEqual(['Not saved', 'Not saved', 'Not available now'])
  expect(
    within(panel()).getAllByRole('link')[0].querySelector('svg')!.outerHTML,
  ).toBe(iconMarkup('info'))

  type(1, 'cat')
  type(2, '')
  expect(panelStates()).toEqual([
    'Answered',
    'Not answered',
    'Not available now',
  ])
})

test('[web-homework/R13-S14] The bar counts saved answers and unsaved changes', async () => {
  const data = server({
    items: [
      item({ id: 'a', answer: answer('a') }),
      item({ id: 'b', answer: answer('b') }),
      item({ id: 'c' }),
      item({ id: 'd', available: false, content: null }),
    ],
  })
  backend(data.read, {
    [answerPath('11', 'c')]: () => {
      data.setItem('c', { answer: answer('c') })
      return saved('c')()
    },
  })
  open()
  await h1('Week 1')
  expect(counts()).toEqual(['Answered: 2 of 3'])

  type(3, 'cat')
  expect(counts()).toEqual(['Answered: 2 of 3', 'Not saved: 1'])

  press(saveButton(3))
  await waitFor(() => expect(counts()).toEqual(['Answered: 3 of 3']))
})

test('[web-homework/R13-S26] A recording or photo not yet saved is unsaved', async () => {
  fakeMedia()
  backend(serves({ items: [voiceItem(), photoItem()] }))
  open()
  await h1('Week 1')
  const states = () => panelStates()
  expect(states()).toEqual(['Not answered', 'Not answered'])
  // the pending item is named as not saved, and it still has no answer
  const oneUnsaved = () =>
    expect(confirmationLines()).toEqual([
      '2 questions have no answer.',
      '1 answer is not saved and will not be sent.',
    ])

  // recording not yet made, cancelled
  permissionHeld = true
  await pressIn(1, 'Record')
  await settle()
  expect(states()[0]).toBe('Not saved')
  expect(counts()).toEqual(['Answered: 0 of 2', 'Not saved: 1'])
  oneUnsaved()
  await pressIn(1, 'Cancel')
  expect(states()[0]).toBe('Not answered')
  expect(counts()).toEqual(['Answered: 0 of 2'])

  // recording, then stopped and not attached
  permissionHeld = false
  await pressIn(1, 'Record')
  await settle()
  expect(states()[0]).toBe('Not saved')
  oneUnsaved()
  await pressIn(1, 'Stop')
  expect(states()[0]).toBe('Not saved')
  oneUnsaved()

  // upload running, then failed
  await pressIn(1, 'Use this recording')
  expect(states()[0]).toBe('Not saved')
  oneUnsaved()
  await act(async () => FakeXhr.instances.at(-1)!.fail())
  expect(states()[0]).toBe('Not saved')
  oneUnsaved()

  // attached and not saved
  await pressIn(1, 'Use this recording')
  await uploaded('audio')
  expect(states()[0]).toBe('Not saved')

  // a photo: upload running, failed, then attached
  const twoUnsaved = () =>
    expect(confirmationLines()).toEqual([
      '2 questions have no answer.',
      '2 answers are not saved and will not be sent.',
    ])
  await pickPhoto(2)
  expect(states()[1]).toBe('Not saved')
  twoUnsaved()
  await act(async () => FakeXhr.instances.at(-1)!.fail())
  expect(states()[1]).toBe('Not saved')
  expect(counts()).toEqual(['Answered: 0 of 2', 'Not saved: 2'])
  twoUnsaved()

  await pressIn(2, 'Try again: photo 1')
  await uploaded('image')
  expect(states()[1]).toBe('Not saved')
  expect(counts()).toEqual(['Answered: 0 of 2', 'Not saved: 2'])
})

test('[web-homework/R13-S27] An item the student did not touch is never "Not saved"', async () => {
  const two = {
    segments: [
      { type: 'text', text: 'I have a ' },
      { type: 'gap' },
      { type: 'gap' },
    ],
  }
  const data = server({
    items: [
      item({ id: 'a', answer: answer('a') }),
      item({ id: 'b' }),
      item({ id: 'c' }),
    ],
  })
  backend(data.read, {
    [answerPath('11', 'c')]: () => {
      data.setItem('a', { content: two, answer: answer('a') })
      data.setItem('b', { content: two })
      data.setItem('c', { answer: answer('c') })
      return saved('c')()
    },
  })
  open()
  await h1('Week 1')
  type(3, 'cat')
  press(saveButton(3))

  await waitFor(() =>
    expect(question(2).getAllByRole('textbox')).toHaveLength(2),
  )
  expect(question(1).getAllByRole('textbox')).toHaveLength(2)
  await waitFor(() => expect(panelStates()[2]).toBe('Answered'))
  expect(panelStates().slice(0, 2)).toEqual(['Answered', 'Not answered'])
  expect(confirmationLines()).toEqual(['1 question has no answer.'])

  for (const number of [1, 2]) {
    fireEvent.change(question(number).getAllByRole('textbox')[1], {
      target: { value: 'more' },
    })
  }
  expect(panelStates().slice(0, 2)).toEqual(['Not saved', 'Not saved'])
})

test('[web-homework/R13-S28] The read after a refused save or restart fails', async () => {
  for (const [response, run] of [
    [notFound, '404'],
    [locked, '409'],
  ] as const) {
    let broken = false
    backend(
      () =>
        broken
          ? failing()
          : serves({ items: [item({ id: 'a' }), item({ id: 'b' })] })(),
      {
        [answerPath('11', 'b')]: () => {
          broken = true
          return response()
        },
        [answerPath('11', 'a')]: saved('a'),
        [SEND]: noContent,
      },
    )
    const view = open()
    await h1('Week 1')
    type(1, 'first')
    type(2, 'second')
    fetchMock.mockClear()
    press(saveButton(2))

    if (run === '404') {
      expect(
        await question(2).findByText(
          'The answer could not be saved. Try again.',
        ),
      ).toBeTruthy()
      expect(saveButton(2).disabled).toBe(false)
    } else {
      await waitFor(() => expect(lockedLine()).toBeTruthy())
      await waitForFocus(lockFrame)
    }
    expect(box(1).value, run).toBe('first')
    expect(box(2).value, run).toBe('second')
    expect(screen.queryByText(en.homeworkPage.loadFailed)).toBeNull()
    expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
    // the next save reads again
    const before = reads().length
    press(saveButton(1))
    await waitFor(() => expect(reads().length).toBeGreaterThan(before))
    // and so does the next send
    const gets = () => reads().filter((call) => call[1]?.method !== 'POST')
    await settle()
    const read = gets().length
    await confirmSend()
    await waitFor(() => expect(gets().length).toBeGreaterThan(read))
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-homework/R13-S29] A restart answered 404', async () => {
  for (const run of ['closed lesson', 'deleted', 'there', 'failed']) {
    const data = server({
      items: [item({ id: 'a' }), item({ id: 'b', answer: answer('b') })],
    })
    let mode = 'ok'
    backend(
      () =>
        mode === 'deleted'
          ? notFound()
          : mode === 'failed'
            ? failing()
            : data.read(),
      {
        [answerPath('11', 'b')]: () => {
          if (run === 'closed lesson') {
            data.setItem('b', { available: false, content: null })
          } else if (run === 'there') {
            data.setItem('b', { answer: answer('b', { answer: ['new'] }) })
          } else mode = run
          return notFound()
        },
      },
    )
    const view = open()
    await h1('Week 1')
    type(1, 'kept')
    await answerAgain(2)

    if (run === 'closed lesson') {
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(question(2).getByText('Not available now')).toBeTruthy()
      await waitForFocus(heading(2))
      expect(box(1).value).toBe('kept')
    } else if (run === 'deleted') {
      expect(await screen.findByText(en.homeworkPage.notFound)).toBeTruthy()
      await waitForFocus(await h1('Homework'))
    } else if (run === 'there') {
      await waitFor(() => expect(box(2).value).toBe('new'))
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(box(1).value).toBe('kept')
    } else {
      expect(
        await restartDialog().findByText(en.studentLesson.restart.item.failed),
      ).toBeTruthy()
    }
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-homework/R13-S30] A restart refused because the homework was sent', async () => {
  const items = [item({ id: 'i1', answer: answer('i1') })]
  const data = server({ items })
  const held = pending()
  let sent = false
  backend(() => (sent ? held.promise : data.read()), {
    [answerPath('11', 'i1')]: () => {
      sent = true
      return locked()
    },
  })
  open()
  await h1('Week 1')
  await answerAgain(1)

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await waitForFocus(lockFrame)
  held.finish(Response.json(homework({ status: 'on review', items })))
  await waitFor(() => expect(lockedLine()).toBeNull())
  await waitForFocus(statusLine)
  expect(box(1).disabled).toBe(true)
  expectReadOnly()
})

const invalidAnswer = () =>
  new Response(
    JSON.stringify({
      status: 400,
      code: 'VALIDATION_FAILED',
      errors: [{ field: 'answer', code: 'INVALID_FORMAT' }],
    }),
    { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
  )

test('[web-homework/R13-S31] Reload starts one item again', async () => {
  const data = server({
    items: [item({ id: 'a' }), item({ id: 'b', answer: answer('b') })],
  })
  let broken = false
  backend(() => (broken ? failing() : data.read()), {
    [answerPath('11', 'b')]: invalidAnswer,
  })
  open()
  await h1('Week 1')
  type(1, 'kept')
  type(2, 'changed')
  press(saveButton(2))
  const reloadButton = () =>
    question(2).getByRole('button', { name: en.studentLesson.reload })
  await waitFor(() => expect(reloadButton()).toBeTruthy())

  broken = true
  fetchMock.mockClear()
  press(reloadButton())
  await waitFor(() => expect(reads()).toHaveLength(1))
  // busy from the press until the failed read is dealt with
  await waitFor(() =>
    expect(reloadButton().getAttribute('aria-disabled')).not.toBe('true'),
  )
  expect(box(1).value).toBe('kept')
  expect(box(2).value).toBe('changed')

  broken = false
  data.setItem('b', { content: gap('New words '), answer: answer('b') })
  press(reloadButton())
  await waitFor(() => expect(box(2).value).toBe('cat'))
  expect(question(2).getByText('New words', { exact: false })).toBeTruthy()
  expect(box(1).value).toBe('kept')
  await waitForFocus(heading(2))
})

test('[web-homework/R13-S32] The retry of the result details finds a change', async () => {
  for (const run of ['deleted', 'closed lesson']) {
    const data = server({
      items: [item({ id: 'a' }), item({ id: 'b' })],
    })
    let mode = 'ok'
    backend(
      () =>
        mode === 'broken'
          ? failing()
          : mode === 'deleted'
            ? notFound()
            : data.read(),
      {
        [answerPath('11', 'b')]: () => {
          mode = 'broken'
          return saved('b')()
        },
      },
    )
    const view = open()
    await h1('Week 1')
    type(1, 'kept')
    type(2, 'cat')
    press(saveButton(2))
    const retry = await question(2).findByRole('button', {
      name: en.ui.tryAgain,
    })

    mode = run === 'deleted' ? 'deleted' : 'ok'
    data.setItem('b', { available: false, content: null })
    press(retry)
    if (run === 'deleted') {
      expect(await screen.findByText(en.homeworkPage.notFound)).toBeTruthy()
      await waitForFocus(await h1('Homework'))
    } else {
      await waitFor(() =>
        expect(question(2).getByText('Not available now')).toBeTruthy(),
      )
      await waitForFocus(heading(2))
      expect(box(1).value).toBe('kept')
    }
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-homework/R13-S33] A change made during a read is not undone', async () => {
  const items = [item({ id: 'a' }), item({ id: 'b', answer: answer('b') })]
  const held = pending()
  let hold = false
  backend(() => (hold ? held.promise : serves({ items })()), {
    [answerPath('11', 'a')]: () => {
      hold = true
      return saved('a')()
    },
    [answerPath('11', 'b')]: noContent,
  })
  open()
  await h1('Week 1')
  type(1, 'cat')
  press(saveButton(1))
  // the read after the save has started, so it is older than the restart
  await waitFor(() => expect(reads()).toHaveLength(2))
  await answerAgain(2)
  await waitFor(() => expect(panelStates()[1]).toBe('Not answered'))

  await act(async () => {
    held.finish(
      Response.json(
        homework({
          items: [item({ id: 'a', answer: answer('a') }), items[1]],
        }),
      ),
    )
  })
  // the old read is applied once item 1 shows its result
  await question(1).findByText(en.studentLesson.result.correct, {
    selector: 'p *, p',
  })
  expect(panelStates()).toEqual(['Answered', 'Not answered'])
  expect(counts()).toEqual(['Answered: 1 of 2'])
  expect(box(2).value).toBe('')
  expect(question(2).queryByText(en.studentLesson.result.correct)).toBeNull()
})

test('[web-homework/R13-S34] A label-pictures item is answered on the page', async () => {
  // jsdom has no scrollIntoView: the refused "Save" focuses a field
  const scroll = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = vi.fn()
  onTestFinished(() => {
    Element.prototype.scrollIntoView = scroll
  })
  const label = item({
    id: 'l',
    type: 'label-pictures',
    content: {
      mode: 'type',
      pictures: [
        { url: '/api/media/1', alt: 'A cat' },
        { url: '/api/media/2', alt: 'A dog' },
      ],
    },
  })
  const stored = answer('l', {
    answer: ['cat', 'dog'],
    marks: ['correct', 'correct'],
    acceptedAnswers: [['cat'], ['dog']],
  })
  const rows = () =>
    Array.from(
      question(1).getByRole('list', { name: 'Result per picture' }).children,
      (row) => row.textContent,
    )
  const bothRows = [
    'CorrectPicture 1Your label: cat',
    'CorrectPicture 2Your label: dog',
  ]
  const inputs = () => question(1).getAllByRole('textbox') as HTMLInputElement[]
  const fill = (at: number, value: string) =>
    fireEvent.change(inputs()[at], { target: { value } })

  const data = server({ items: [label] })
  backend(data.read, {
    [answerPath('11', 'l')]: () => {
      data.setItem('l', { answer: stored })
      return saved('l')()
    },
  })
  const view = open()
  await h1('Week 1')
  expect(panelStates()).toEqual(['Not answered'])

  fill(0, 'cat')
  press(saveButton(1))
  await waitForFocus(inputs()[1])
  expect(inputs()[1].getAttribute('aria-invalid')).toBe('true')
  expect(inputs()[0].getAttribute('aria-invalid')).toBeNull()
  expect(question(1).getAllByText('Label this picture.')).toHaveLength(1)
  expect(calls('PUT')).toHaveLength(0)

  fill(1, 'dog')
  expect(panelStates()).toEqual(['Not saved'])
  press(saveButton(1))
  await waitFor(() => expect(panelStates()).toEqual(['Answered']))
  await question(1).findByRole('list', { name: 'Result per picture' })
  expect(rows()).toEqual(bothRows)
  expect(
    calls('PUT').map((call) => [
      call[0],
      JSON.parse((call[1] as RequestInit).body as string),
    ]),
  ).toEqual([[`/api/${answerPath('11', 'l')}`, { answer: ['cat', 'dog'] }]])
  view.unmount()
  fetchMock.mockReset()

  backend(
    serves({ status: 'on review', items: [{ ...label, answer: stored }] }),
  )
  open()
  await h1('Week 1')
  expect(inputs().map((input) => [input.value, input.disabled])).toEqual([
    ['cat', true],
    ['dog', true],
  ])
  expect(rows()).toEqual(bothRows)
  noSaveButton(1)
})

const SEND = 'student/homework/5/send'
const posts = () => calls('POST').map((call) => call[0])
const networkError = () => Promise.reject(new TypeError('Failed to fetch'))
const announced = (text: string) =>
  expect(statusTexts().filter((status) => status === text)).toEqual([text])
const badges = () =>
  [...main().querySelectorAll('[data-question]')].map(
    (one) => one.querySelector('[class*="badge"] > span')?.textContent ?? '',
  )
const lineOf = (text: string) => () =>
  screen.getByText(text).closest('[tabindex]')

// The page as a sent homework leaves it: nothing to type, press or send.
function expectReadOnly() {
  for (const input of within(main()).queryAllByRole('textbox')) {
    expect((input as HTMLInputElement).disabled).toBe(true)
  }
  expect(within(main()).queryByRole('button', { name: 'Save' })).toBeNull()
  expect(restartButtons()).toHaveLength(0)
  expect(screen.queryByRole('button', { name: /^Send to/ })).toBeNull()
  expect(counts()).toEqual([])
  expect(screen.queryByText(en.homeworkPage.whenSend.title)).toBeNull()
  expect(lockedLine()).toBeNull()
}

test('[web-homework/R14-S1] The confirmation counts unanswered questions', async () => {
  backend(
    serves({
      items: [
        item({ id: 'a', answer: answer('a') }),
        item({ id: 'b' }),
        item({ id: 'c' }),
      ],
    }),
  )
  open()
  await h1('Week 1')
  press(sendTo())

  expect(
    within(confirmation()).getByText(en.homeworkPage.confirm.body),
  ).toBeTruthy()
  expect(dialogLines()).toEqual(['2 questions have no answer.'])
  const keep = dialogButton('Keep editing')
  expect(document.activeElement).toBe(keep)
  expect(dialogButton('Send').className).toContain('primary')
  expect(keep.className).toContain('secondary')
  expect(posts()).toEqual([])
})

test('[web-homework/R14-S2] A complete homework is confirmed without warnings', async () => {
  backend(serves({ items: [item({ id: 'a', answer: answer('a') })] }))
  open()
  await h1('Week 1')
  press(sendTo())
  expect(dialogLines()).toEqual([])
})

test('[web-homework/R14-S3] Unsaved answers are named, a save in flight included', async () => {
  const data = server({
    items: [item({ id: 'a', answer: answer('a') }), item({ id: 'b' })],
  })
  const held = pending()
  backend(data.read, { [answerPath('11', 'b')]: () => held.promise })
  open()
  await h1('Week 1')
  type(1, 'changed')
  type(2, 'new')
  press(saveButton(2))
  press(sendTo())
  expect(dialogLines()).toEqual([
    '1 question has no answer.',
    '2 answers are not saved and will not be sent.',
  ])

  data.setItem('b', { answer: answer('b', { answer: ['new'] }) })
  await act(async () => held.finish(saved('b')()))
  await waitFor(() =>
    expect(dialogLines()).toEqual([
      '1 answer is not saved and will not be sent.',
    ]),
  )
  expect(dialogButton('Send').disabled).toBe(false)
})

test('[web-homework/R14-S4] Items of closed lessons are not counted', async () => {
  backend(
    serves({
      items: [
        item({ id: 'a', answer: answer('a') }),
        item({ id: 'b', available: false, content: null }),
      ],
    }),
  )
  open()
  await h1('Week 1')
  press(sendTo())
  expect(dialogLines()).toEqual([])
  expect(dialogButton('Send').disabled).toBe(false)
})

// A save of item 1 in flight, then a confirmed send answered `response`: its read, and then the
// save's, are held, to be finished in either order. With `saveFirst` the save has answered
// before the send, so its read is the first one held.
async function sendBesideSave(
  response: () => Response,
  saveFirst = false,
  others: ReturnType<typeof item>[] = [],
) {
  const data = server({ items: [item({ id: 'a' }), ...others] })
  const save = pending()
  const reading: ReturnType<typeof pending>[] = []
  let hold = false
  backend(
    () => {
      if (!hold) return data.read()
      reading.push(pending())
      return reading.at(-1)!.promise
    },
    {
      [answerPath('11', 'a')]: () => save.promise,
      [SEND]: () => {
        hold = true
        data.set({ status: 'on review', sentAt: '2026-03-21T12:00:00Z' })
        return response()
      },
    },
  )
  open()
  await h1('Week 1')
  type(1, 'cat')
  press(saveButton(1))
  const answerSave = () => act(async () => save.finish(saved('a')()))
  if (saveFirst) {
    hold = true
    await answerSave()
    await waitFor(() => expect(reading).toHaveLength(1))
  }
  await confirmSend()
  await waitFor(() => expect(reading).toHaveLength(saveFirst ? 2 : 1))
  const finish = async (index: number, next: () => Response) => {
    await act(async () => reading[index].finish(next()))
  }
  return {
    data,
    reading,
    finish,
    saveAnswers: async () => {
      await answerSave()
      await waitFor(() => expect(reading.length).toBeGreaterThan(1))
    },
  }
}

const sendOutcomes = [
  ['204', noContent, 'Homework sent.'],
  [
    '409',
    () => problem(409, 'HOMEWORK_NOT_SENDABLE'),
    'This homework was already sent.',
  ],
] as const

test.each(sendOutcomes)(
  'the read after a %s is applied although a newer read has started and fails',
  async (_, response, message) => {
    const run = await sendBesideSave(response)
    await run.saveAnswers()
    await run.finish(0, run.data.read)
    await run.finish(1, failing)

    await waitForFocus(lineOf(en.homeworkPage.onReview))
    announced(message)
    expectReadOnly()
    expect(screen.queryByText(en.homeworkPage.loadFailed)).toBeNull()
  },
)

test.each(sendOutcomes)(
  'the read after a %s and a newer read both fail: the load error shows',
  async (_, response) => {
    const run = await sendBesideSave(response)
    await run.saveAnswers()
    await run.finish(0, failing)
    await run.finish(1, failing)

    expect(screen.getByText(en.homeworkPage.loadFailed)).toBeTruthy()
    expect(within(main()).queryByRole('textbox')).toBeNull()
  },
)

test('a newer applied read wins over an older one that answers later', async () => {
  const run = await sendBesideSave(noContent)
  await run.saveAnswers()
  await run.finish(1, run.data.read)
  await run.finish(0, () =>
    Response.json(homework({ title: 'Old', items: [item({ id: 'a' })] })),
  )

  expect(screen.queryByRole('heading', { level: 1, name: 'Old' })).toBeNull()
  expect(within(main()).getByText(en.homeworkPage.onReview)).toBeTruthy()
  expectReadOnly()
})

test('a read held from before the send does not replace the load error', async () => {
  const run = await sendBesideSave(noContent, true)
  await run.finish(1, failing)
  await run.finish(0, run.data.read)

  expect(screen.getByText(en.homeworkPage.loadFailed)).toBeTruthy()
  expect(within(main()).queryByRole('textbox')).toBeNull()
})

test('a newer read that succeeds after the load error shows the read-only page', async () => {
  const run = await sendBesideSave(noContent)
  await run.saveAnswers()
  await run.finish(0, failing)
  await run.finish(1, run.data.read)

  await waitForFocus(statusLine)
  expectReadOnly()
  expect(screen.queryByText(en.homeworkPage.loadFailed)).toBeNull()
})

test('a send read that fails after a newer applied read keeps the page', async () => {
  const run = await sendBesideSave(noContent)
  await run.saveAnswers()
  await run.finish(1, run.data.read)
  await run.finish(0, failing)

  expectReadOnly()
  expect(screen.queryByText(en.homeworkPage.loadFailed)).toBeNull()
})

test('a retry overtaken by a read that fails does not stay busy', async () => {
  const run = await sendBesideSave(noContent)
  await run.finish(0, failing)
  press(tryAgain())
  await waitFor(() => expect(run.reading).toHaveLength(2))
  // the save answers during the retry: its read is newer
  await run.saveAnswers()
  await run.finish(1, failing)

  expect(tryAgain().getAttribute('aria-disabled')).toBeNull()
  press(tryAgain())
  await waitFor(() => expect(run.reading).toHaveLength(4))
  await run.finish(3, run.data.read)
  await waitForFocus(await h1('Week 1'))
  expectReadOnly()
})

// The load error of the send's read, then "Try again", whose read is held while the read of
// the save brings the sent homework.
async function retryBesideSave() {
  const run = await sendBesideSave(noContent, false, [
    item({ id: 'b', answer: answer('b') }),
  ])
  await run.finish(0, failing)
  expect(screen.getByText(en.homeworkPage.loadFailed)).toBeTruthy()
  await run.saveAnswers()
  press(tryAgain())
  await waitFor(() => expect(run.reading).toHaveLength(3))
  run.data.setItem('a', { answer: answer('a', { answer: ['cat'] }) })
  await run.finish(1, run.data.read)
  await waitForFocus(statusLine)
  return run
}

test('[web-homework/R14-S15] A failed retry keeps the page that another read brought', async () => {
  const run = await retryBesideSave()

  await run.finish(2, failing)

  expect(screen.queryByText(en.homeworkPage.loadFailed)).toBeNull()
  expect(within(main()).getByText(en.homeworkPage.onReview)).toBeTruthy()
  expect(within(main()).getAllByRole('textbox')).toHaveLength(2)
  expectReadOnly()
  expect(document.activeElement).toBe(statusLine())
})

test('[web-homework/R14-S15] A retry answered 404 shows that the homework is gone', async () => {
  const run = await retryBesideSave()

  await run.finish(2, notFound)

  expect(screen.getByRole('alert').textContent).toBe(en.homeworkPage.notFound)
  expect(
    within(main()).getByRole('link', { name: 'Go to homework' }),
  ).toBeTruthy()
  expect(within(main()).queryByRole('textbox')).toBeNull()
  noPanelNoBar()
  await waitForFocus(await h1('Homework'))
})

// A `new` homework with a saved, an unanswered and a changed item; the send turns it.
function sendable(response: () => Response | Promise<Response> = noContent) {
  const data = server({
    items: [
      item({ id: 'a', answer: answer('a') }),
      item({ id: 'b' }),
      item({ id: 'c', answer: answer('c') }),
    ],
  })
  backend(data.read, {
    [SEND]: () => {
      data.set({ status: 'on review', sentAt: '2026-03-21T12:00:00Z' })
      return response()
    },
  })
  return data
}

async function expectSent() {
  await waitForFocus(statusLine)
  expect(posts()).toEqual([`/api/${SEND}`])
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(within(main()).getByText('On review')).toBeTruthy()
  announced('Homework sent.')
  expectReadOnly()
  expect([box(1).value, box(2).value, box(3).value]).toEqual(['cat', '', 'cat'])
  expect(panelStates()).toEqual(['Answered', 'Not answered', 'Answered'])
}

test('[web-homework/R14-S6] A sent homework becomes read-only', async () => {
  sendable()
  open()
  await h1('Week 1')
  type(3, 'unsaved')
  fetchMock.mockClear()
  await confirmSend()

  await expectSent()
  expect(reads().filter((call) => call[1]?.method !== 'POST')).toHaveLength(1)
})

test('[web-homework/R14-S7] The send is pending', async () => {
  const held = pending()
  backend(serves(), { [SEND]: () => held.promise })
  open()
  await h1('Week 1')
  await confirmSend()

  const dialog = confirmation()
  // the hidden "Send" holds the width beside "Sending…"
  const send = within(dialog).getByText('Sending…').closest('button')!
  expect(send.textContent).toBe('SendSending…')
  expect(send.disabled).toBe(true)
  expect(send.getAttribute('aria-busy')).toBe('true')
  fireEvent.click(send)
  fireEvent.keyDown(dialog, { key: 'Escape' })
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  expect(dialogButton('Keep editing').disabled).toBe(true)
  expect(dialogButton(en.ui.closeDialog).disabled).toBe(true)
  expect(confirmation()).toBe(dialog)
  expect(posts()).toEqual([`/api/${SEND}`])
})

test('[web-homework/R14-S8] A failed send can be retried', async () => {
  for (const run of ['still new', 'read fails too']) {
    const data = server({ items: [item({ id: 'a' })] })
    let broken = false
    backend(() => (broken ? failing() : data.read()), {
      [SEND]: () => {
        broken = run === 'read fails too'
        return failing()
      },
    })
    const view = open()
    await h1('Week 1')
    type(1, 'kept')
    await confirmSend()

    const alert = await within(confirmation()).findByRole('alert')
    expect(alert.textContent, run).toBe(
      'The homework could not be sent. Try again.',
    )
    const send = dialogButton('Send')
    await waitForFocus(send)
    // the alert stands under the buttons
    expect(
      send.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(box(1).value).toBe('kept')
    expect(screen.queryByText(en.homeworkPage.loadFailed)).toBeNull()

    // and the retry sends again
    await act(async () => {
      press(send)
    })
    expect(posts(), run).toHaveLength(2)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-homework/R14-S9] A homework already sent from elsewhere', async () => {
  for (const [status, badge, line] of [
    ['on review', 'On review', en.homeworkPage.onReview],
    ['completed', 'Completed', en.homeworkPage.completed],
  ]) {
    const data = server({ items: [item({ id: 'a' })] })
    backend(data.read, {
      [SEND]: () => {
        data.set({ status })
        return problem(409, 'HOMEWORK_NOT_SENDABLE')
      },
    })
    const view = open()
    await h1('Week 1')
    fetchMock.mockClear()
    await confirmSend()

    await waitForFocus(lineOf(line))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(within(main()).getByText(badge)).toBeTruthy()
    announced('This homework was already sent.')
    expectReadOnly()
    expect(reads().filter((call) => call[1]?.method !== 'POST')).toHaveLength(1)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-homework/R14-S10] A homework deleted before the send', async () => {
  let deleted = false
  backend(() => (deleted ? notFound() : serves()()), {
    [SEND]: () => {
      deleted = true
      return notFound()
    },
  })
  open()
  await h1('Week 1')
  fetchMock.mockClear()
  await confirmSend()

  expect(await screen.findByText(en.homeworkPage.notFound)).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitForFocus(await h1('Homework'))
  expect(reads().filter((call) => call[1]?.method !== 'POST')).toHaveLength(1)
})

test('[web-homework/R14-S11] A lost response of a send that worked', async () => {
  sendable(networkError)
  open()
  await h1('Week 1')
  type(3, 'unsaved')
  await confirmSend()

  await expectSent()
})

test('[web-homework/R14-S12] The read after a send fails', async () => {
  for (const [response, message] of [
    [noContent, 'Homework sent.'],
    [
      () => problem(409, 'HOMEWORK_NOT_SENDABLE'),
      'This homework was already sent.',
    ],
  ] as const) {
    const data = server({ items: [item({ id: 'a' })] })
    let broken = false
    backend(() => (broken ? failing() : data.read()), {
      [SEND]: () => {
        broken = true
        data.set({ status: 'on review' })
        return response()
      },
    })
    const view = open()
    await h1('Week 1')
    type(1, 'typed')
    await confirmSend()

    expect(await screen.findByText(en.homeworkPage.loadFailed)).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitForFocus(tryAgain)
    announced(message)
    expect(within(main()).queryByRole('textbox')).toBeNull()

    broken = false
    await act(async () => {
      press(tryAgain())
    })
    await waitForFocus(await h1('Week 1'))
    expect(within(main()).getByText(en.homeworkPage.onReview)).toBeTruthy()
    expectReadOnly()
    expect(box(1).value).toBe('')
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-homework/R14-S13] A homework on review is read-only without the teacher marks', async () => {
  backend(
    serves({
      status: 'on review',
      sentAt: '2026-03-20T11:00:00Z',
      reviewComment: 'Not yet for you.',
      items: [
        item({ id: 'a' }),
        item({ id: 'b', state: 'done', answer: answer('b') }),
        item({
          id: 'c',
          state: 'redo',
          answer: answer('c', {
            result: 'wrong',
            checkedAt: '2026-03-20T12:00:00Z',
            comment: 'Look again.',
          }),
        }),
      ],
    }),
  )
  open()
  await h1('Week 1')

  expect(within(main()).getByText(en.homeworkPage.onReview)).toBeTruthy()
  expectReadOnly()
  expect(panelStates()).toEqual(['Not answered', 'Answered', 'Answered'])
  expect(within(document.body).queryByText(/Done|To redo|Redone/)).toBeNull()
  expect(question(3).getByText('Look again.')).toBeTruthy()
  expect(screen.queryByText('Not yet for you.')).toBeNull()
})

test('[web-homework/R14-S14] A homework with no available item', async () => {
  backend(
    serves({
      items: [
        item({ id: 'a', available: false, content: null }),
        item({ id: 'b', available: false, content: null }),
      ],
    }),
  )
  open()
  await h1('Week 1')
  expect(sendTo()).toBeTruthy()
  expect(counts()).toEqual([])
  press(sendTo())
  expect(dialogLines()).toEqual([])
  expect(dialogButton('Send').disabled).toBe(false)
})

const SENT_AT = '2026-03-15T10:00:00Z'
const returned = (items: unknown[], fields: Record<string, unknown> = {}) => ({
  status: 'returned',
  sentAt: SENT_AT,
  items,
  ...fields,
})
const before = (itemId: string, fields: Record<string, unknown> = {}) =>
  answer(itemId, { submittedAt: '2026-03-14T10:00:00Z', ...fields })

test('[web-homework/R15-S1] A returned homework says what to do', async () => {
  backend(
    serves(
      returned([item({ state: 'redo' })], {
        reviewComment: 'Check the verbs',
        reviewCommentAt: '2026-03-12T12:00:00Z',
        instruction: 'Do both.',
      }),
    ),
  )
  open()
  await h1('Week 1')

  expect(within(main()).getByText('Returned')).toBeTruthy()
  expect(
    within(main()).getByText(
      'Returned to you. Redo the marked questions and send the homework again.',
    ),
  ).toBeTruthy()
  const label = within(main()).getByText(
    'Comment from your teacher on March 12, 2026',
  )
  const text = within(main()).getByText('Check the verbs')
  const instruction = within(main()).getByText('Do both.')
  for (const above of [label, text]) {
    expect(
      above.compareDocumentPosition(instruction) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  }
})

test('[web-homework/R15-S2] A return without a comment', async () => {
  backend(serves(returned([item({ state: 'redo' })])))
  open()
  await h1('Week 1')
  expect(within(main()).getByText(en.homeworkPage.returned)).toBeTruthy()
  expect(within(main()).queryByText(/Comment from your teacher/)).toBeNull()
})

test('[web-homework/R15-S3] A redo item is marked until it is saved again', async () => {
  const data = server(
    returned([
      item({ id: 'a', state: 'redo', answer: before('a') }),
      item({ id: 'b', state: 'redo' }),
    ]),
  )
  backend(data.read, {
    [answerPath('11', 'a')]: () => {
      data.setItem('a', {
        answer: answer('a', { submittedAt: '2026-03-21T12:00:00Z' }),
      })
      return saved('a')()
    },
  })
  const view = open()
  await h1('Week 1')
  expect(panelStates()).toEqual(['To redo', 'To redo'])
  expect(badges()).toEqual(['To redo', 'To redo'])
  expect(box(1).disabled || box(2).disabled).toBe(false)

  type(1, 'dog')
  press(saveButton(1))
  await waitFor(() => expect(panelStates()).toEqual(['Redone', 'To redo']))
  expect(badges()).toEqual(['Redone', 'To redo'])
  view.unmount()

  open()
  await h1('Week 1')
  expect(panelStates()).toEqual(['Redone', 'To redo'])
  expect(badges()).toEqual(['Redone', 'To redo'])
})

test('a "To redo" item with a right answer has no "Save" until an edit or "Answer again"', async () => {
  const data = server(
    returned([item({ id: 'a', state: 'redo', answer: before('a') })]),
  )
  let restarted = false
  backend(data.read, {
    [answerPath('11', 'a')]: () => {
      // the first call is the restart, the second the save of the same answer
      if (!restarted) {
        restarted = true
        data.setItem('a', { answer: null })
        return noContent()
      }
      data.setItem('a', {
        answer: answer('a', { submittedAt: '2026-03-21T12:00:00Z' }),
      })
      return saved('a')()
    },
  })
  open()
  await h1('Week 1')
  noSaveButton(1)
  expect(badges()).toEqual(['To redo'])
  expect(panelStates()).toEqual(['To redo'])

  type(1, 'dog')
  expect(saveButton(1).disabled).toBe(false)
  type(1, 'cat')
  noSaveButton(1)

  await answerAgain(1)
  await waitFor(() => expect(box(1).value).toBe(''))
  type(1, 'cat')
  press(saveButton(1))
  await waitFor(() => expect(panelStates()).toEqual(['Redone']))
  expect(badges()).toEqual(['Redone'])
  await question(1).findByText(en.studentLesson.result.correct, {
    selector: 'p *, p',
  })
  noSaveButton(1)
})

test('a save counts as redone even when the read after it fails', async () => {
  const data = server(
    returned([item({ id: 'a', state: 'redo', answer: before('a') })]),
  )
  let broken = false
  backend(() => (broken ? failing() : data.read()), {
    [answerPath('11', 'a')]: () => {
      broken = true
      return saved('a')()
    },
  })
  open()
  await h1('Week 1')
  type(1, 'dog')
  press(saveButton(1))
  await waitFor(() => expect(panelStates()).toEqual(['Redone']))
})

test('[web-homework/R15-S4] A done item is read-only', async () => {
  for (const isLocked of [true, false]) {
    backend(
      serves(
        returned([
          item({
            state: 'done',
            locked: isLocked,
            answer: before('i1', { locked: isLocked, result: 'wrong' }),
          }),
        ]),
      ),
    )
    const view = open()
    await h1('Week 1')
    expect(box(1).disabled).toBe(true)
    expect(question(1).queryByRole('button', { name: 'Save' })).toBeNull()
    expect(restartButtons()).toHaveLength(0)
    expect(lockedLine()).toBeNull()
    expect(badges()).toEqual(['Done'])
    expect(panelStates()).toEqual(['Done'])
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-homework/R15-S5] A locked redo item is read-only', async () => {
  backend(
    serves(
      returned([
        item({
          state: 'redo',
          locked: true,
          answer: before('i1', { locked: true, result: 'wrong' }),
        }),
      ]),
    ),
  )
  open()
  await h1('Week 1')
  expect(box(1).disabled).toBe(true)
  expect(question(1).queryByRole('button', { name: 'Save' })).toBeNull()
  expect(lockedLine()).toBeTruthy()
  expect(badges()).toEqual(['To redo'])
  expect(panelStates()).toEqual(['To redo'])
})

test('[web-homework/R15-S6] A closed item in a returned homework', async () => {
  backend(
    serves(
      returned([item({ state: 'redo', available: false, content: null })]),
    ),
  )
  open()
  await h1('Week 1')
  expect(question(1).getByText('Not available now')).toBeTruthy()
  expect(question(1).queryByText('To redo')).toBeNull()
  expect(panelStates()).toEqual(['Not available now'])
})

test('[web-homework/R15-S7] A returned homework is sent again', async () => {
  const data = server(
    returned(
      [
        item({
          id: 'a',
          state: 'redo',
          answer: answer('a', {
            submittedAt: '2026-03-20T10:00:00Z',
            result: 'wrong',
          }),
        }),
      ],
      { reviewComment: 'Check the verbs' },
    ),
  )
  backend(data.read, {
    [SEND]: () => {
      data.set({ status: 'on review', sentAt: '2026-03-21T12:00:00Z' })
      return noContent()
    },
  })
  open()
  await h1('Week 1')
  expect(within(main()).getByText('Check the verbs')).toBeTruthy()
  await confirmSend()

  await waitForFocus(statusLine)
  expect(posts()).toEqual([`/api/${SEND}`])
  expect(within(main()).getByText('On review')).toBeTruthy()
  announced('Homework sent.')
  expectReadOnly()
  expect(panelStates()).toEqual(['Answered'])
  expect(screen.queryByText('Check the verbs')).toBeNull()
})

test('[web-homework/R15-S8] A completed homework is read-only', async () => {
  backend(
    serves({
      status: 'completed',
      sentAt: SENT_AT,
      reviewComment: 'Well done.',
      items: [
        item({
          id: 'a',
          state: 'done',
          locked: true,
          answer: before('a', { locked: true, result: 'wrong' }),
        }),
        item({
          id: 'b',
          state: 'done',
          answer: before('b', { result: 'wrong' }),
        }),
      ],
    }),
  )
  open()
  await h1('Week 1')
  expect(within(main()).getByText('Completed')).toBeTruthy()
  expect(within(main()).getByText(en.homeworkPage.completed)).toBeTruthy()
  expect(within(main()).getByText('Well done.')).toBeTruthy()
  expectReadOnly()
  expect(panelStates()).toEqual(['Done', 'Done'])
  expect(badges()).toEqual(['', ''])
})

test('a restart whose reload fails shows the dialog error and keeps the page', async () => {
  const data = server({
    items: [item({ id: 'a' }), item({ id: 'b', answer: answer('b') })],
  })
  // the probe finds the item, the reload of it fails
  let left: number | undefined
  let breaks = true
  backend(() => (left === undefined || left-- > 0 ? data.read() : failing()), {
    [answerPath('11', 'b')]: () => {
      left = breaks ? 1 : undefined
      return notFound()
    },
  })
  open()
  await h1('Week 1')
  type(1, 'kept')
  await answerAgain(2)

  expect(
    await restartDialog().findByText(en.studentLesson.restart.item.failed),
  ).toBeTruthy()
  const confirm = restartDialog().getByRole('button', {
    name: en.studentLesson.restart.item.action,
  }) as HTMLButtonElement
  expect(confirm.disabled).toBe(false)
  expect(box(1).value).toBe('kept')
  expect(box(2).value).toBe('cat')
  expect(screen.queryByText(en.homeworkPage.loadFailed)).toBeNull()

  // usable again: the retry reads and starts the item from the stored answer
  left = undefined
  breaks = false
  data.setItem('b', { answer: answer('b', { answer: ['new'] }) })
  await act(async () => {
    press(confirm)
  })
  await waitFor(() => expect(box(2).value).toBe('new'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(box(1).value).toBe('kept')
})

const buttonsNamed = (name: string) => screen.queryAllByRole('button', { name })
const ruDialog = () =>
  screen.getByRole('dialog', { name: 'Отправить задание?' })

test('[web-homework/R16-S1] The page reads in Russian', async () => {
  await setUiLanguage('ru')
  const items = (saved: string, open: string) => [
    item({
      id: 'a',
      title: 'Past Simple',
      state: saved,
      answer: answer('a', {
        submittedAt: '2026-03-14T10:00:00Z',
        checkedAt: '2026-03-15T12:00:00Z',
        result: 'wrong',
        comment: 'Look again.',
      }),
    }),
    item({ id: 'b', state: open }),
    item({
      id: 'c',
      title: 'Colours',
      lessonTitle: 'Food',
      available: false,
      content: null,
    }),
  ]
  const fields = {
    title: null,
    teacherName: 'Анна Петрова',
    instruction: 'Do all of it.',
    reviewComment: 'Check the verbs',
    reviewCommentAt: '2026-03-16T12:00:00Z',
    sentAt: '2026-03-15T10:00:00Z',
  }
  const teacherTexts = () => {
    for (const text of [
      'English B1',
      'Do all of it.',
      'Past Simple',
      'Look again.',
      'Colours',
      'Урок: Food',
    ]) {
      expect(within(main()).getByText(text), text).toBeTruthy()
    }
  }

  backend(serves({ ...fields, sentAt: null, items: items('todo', 'todo') }), {
    [answerPath('11', 'b')]: failing,
  })
  const view = open()
  await h1('Задание от 9 марта 2026 г.')

  teacherTexts()
  for (const number of [1, 2, 3]) {
    expect(
      screen.getByRole('heading', { level: 2, name: `Вопрос ${number}` }),
    ).toBeTruthy()
  }
  for (const name of ['Ваши ответы', 'Когда вы отправите']) {
    expect(within(panel()).getByRole('heading', { name }), name).toBeTruthy()
  }
  expect(buttonsNamed('Сохранить')).toHaveLength(2)
  expect(within(main()).getByText('Отвечено: 1 из 2')).toBeTruthy()
  expect(panelStates()).toEqual([
    'Есть ответ',
    'Нет ответа',
    'Сейчас недоступно',
  ])
  press(screen.getByRole('button', { name: 'Отправить: Анна Петрова' }))
  for (const name of ['Продолжить', 'Отправить']) {
    expect(within(ruDialog()).getByRole('button', { name }), name).toBeTruthy()
  }
  fireEvent.click(
    within(ruDialog()).getByRole('button', { name: 'Продолжить' }),
  )

  const question2 = within(
    screen.getByRole('heading', { level: 2, name: 'Вопрос 2' }).parentElement!,
  )
  fireEvent.change(question2.getByRole('textbox'), {
    target: { value: 'cat' },
  })
  press(question2.getByRole('button', { name: 'Сохранить' }))
  expect(
    await question2.findByText(
      'Не удалось сохранить ответ. Попробуйте ещё раз.',
    ),
  ).toBeTruthy()
  view.unmount()

  for (const run of [
    {
      status: 'on review',
      saved: 'done',
      open: 'redo',
      badge: 'На проверке',
      line: 'Отправлено на проверку. Сейчас ответы изменить нельзя.',
      states: ['Есть ответ', 'Нет ответа', 'Сейчас недоступно'],
    },
    {
      status: 'returned',
      saved: 'done',
      open: 'redo',
      badge: 'Возвращено',
      line: 'Задание вернули. Переделайте отмеченные вопросы и отправьте снова.',
      states: ['Принято', 'Переделать', 'Сейчас недоступно'],
    },
    {
      status: 'returned',
      saved: 'redo',
      open: 'done',
      badge: 'Возвращено',
      line: 'Задание вернули. Переделайте отмеченные вопросы и отправьте снова.',
      states: ['Переделать', 'Принято', 'Сейчас недоступно'],
      // answered after the send that was returned
      sentAt: '2026-03-13T10:00:00Z',
      redone: true,
    },
    {
      status: 'completed',
      saved: 'done',
      open: 'todo',
      badge: 'Выполнено',
      line: 'Задание выполнено. Ответы изменить уже нельзя.',
      states: ['Принято', 'Нет ответа', 'Сейчас недоступно'],
    },
  ]) {
    backend(
      serves({
        ...fields,
        status: run.status,
        sentAt: run.sentAt ?? fields.sentAt,
        items: items(run.saved, run.open),
      }),
    )
    const other = open()
    await h1('Задание от 9 марта 2026 г.')
    expect(within(main()).getByText(run.badge), run.status).toBeTruthy()
    expect(within(main()).getByText(run.line), run.status).toBeTruthy()
    expect(panelStates(), run.status).toEqual(
      run.redone ? ['Переделано', ...run.states.slice(1)] : run.states,
    )
    teacherTexts()
    expect(
      within(main()).queryByText('Check the verbs') !== null,
      run.status,
    ).toBe(run.status !== 'on review')
    other.unmount()
  }
})

test('[web-homework/R16-S2] The counts have Russian plural forms', async () => {
  await setUiLanguage('ru')
  for (const [count, unanswered, unsaved] of [
    [
      1,
      'Без ответа остался 1 вопрос.',
      '1 ответ не сохранён и не будет отправлен.',
    ],
    [
      2,
      'Без ответа остались 2 вопроса.',
      '2 ответа не сохранены и не будут отправлены.',
    ],
    [
      5,
      'Без ответа осталось 5 вопросов.',
      '5 ответов не сохранены и не будут отправлены.',
    ],
    [
      21,
      'Без ответа остался 21 вопрос.',
      '21 ответ не сохранён и не будет отправлен.',
    ],
  ] as const) {
    backend(
      serves({
        items: Array.from({ length: count }, (_, index) =>
          item({ id: `i${index}` }),
        ),
      }),
    )
    const view = open()
    await h1('Week 1')
    for (const input of within(main()).getAllByRole('textbox')) {
      fireEvent.change(input, { target: { value: 'cat' } })
    }
    press(screen.getByRole('button', { name: 'Отправить: Anna' }))

    const description = document.getElementById(
      ruDialog().getAttribute('aria-describedby')!,
    )!
    expect(
      [...description.children]
        .slice(1)
        // the one-letter words are followed by a non-breaking space
        .map((line) => line.textContent!.replace(/\s/g, ' ')),
    ).toEqual([unanswered, unsaved])
    view.unmount()
    fetchMock.mockReset()
  }
}, 30_000)

const freeTextItem = (id: string, fields: Record<string, unknown> = {}) =>
  item({
    id,
    type: 'free-text',
    content: { prompt: 'Write.', maxLength: 100 },
    ...fields,
  })
const written = (id: string, fields: Record<string, unknown> = {}) =>
  answer(id, {
    answer: 'My text',
    result: 'unchecked',
    submittedAt: '2026-03-21T12:00:00Z',
    ...fields,
  })

// The first read answers at once; each later one is the handler the test queues for it.
function queuedReads(first: Record<string, unknown>) {
  const queue: Handler[] = []
  let count = 0
  return {
    queue,
    read: () => (++count === 1 ? serves(first)() : queue.shift()!()),
  }
}

// What item 1 shows once nothing of an answer is left.
function expectNoAnswer() {
  expect(question(1).queryByText('Waiting for the teacher')).toBeNull()
  expect(question(1).queryByText('Correct')).toBeNull()
  expect(
    question(1).queryByRole('button', {
      name: en.studentLesson.restart.item.action,
    }),
  ).toBeNull()
  expect(question(1).queryByText(en.homeworkPage.resultLoadFailed)).toBeNull()
  expect(question(1).queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
}

test('[web-homework/R13-S35] An answer saved on another device', async () => {
  const stored = answer('a', { result: 'unchecked' })
  const data = server({
    items: [
      item({ id: 'a', answer: stored }),
      item({ id: 'b' }),
      item({ id: 'c' }),
    ],
  })
  const later = '2026-03-21T11:00:00Z'
  backend(data.read, {
    [answerPath('11', 'b')]: () => {
      data.setItem('a', {
        answer: { ...stored, answer: ['dog'], submittedAt: later },
      })
      data.setItem('b', { answer: answer('b') })
      data.setItem('c', {
        answer: answer('c', { answer: ['fish'], submittedAt: later }),
      })
      return saved('b')()
    },
  })
  open()
  await h1('Week 1')
  type(2, 'cat')
  press(saveButton(2))
  await waitFor(() => expect(panelStates()[1]).toBe('Answered'))
  await settle()

  expect(box(1).value).toBe('cat')
  expect(box(3).value).toBe('')
  for (const number of [1, 3]) {
    expect(
      question(number).getByText(en.studentLesson.previousResult),
    ).toBeTruthy()
  }
  expect(panelStates()).toEqual(['Not saved', 'Answered', 'Answered'])
  expect(counts()).toContain('Not saved: 1')
  expect(confirmationLines()).toEqual([
    '1 answer is not saved and will not be sent.',
  ])
})

test('[web-homework/R13-S39] "Save" of an untouched empty field answered on another device', async () => {
  const testItem = (fields: Record<string, unknown> = {}) =>
    item({
      id: 'a',
      type: 'test',
      content: {
        unchecked: true,
        questions: [
          {
            text: 'Pick one',
            multiple: false,
            options: [{ text: 'run' }, { text: 'table' }],
          },
        ],
      },
      ...fields,
    })
  const data = server({ items: [testItem(), freeTextItem('b')] })
  backend(data.read, {
    [answerPath('11', 'b')]: () => {
      data.setItem('a', {
        answer: written('a', {
          answer: [[0]],
          submittedAt: '2026-03-21T11:00Z',
        }),
      })
      data.setItem('b', { answer: written('b') })
      return saved('b')()
    },
  })
  const first = open()
  await h1('Week 1')
  type(2, 'My text')
  press(saveButton(2))
  await waitFor(() => expect(panelStates()).toEqual(['Answered', 'Answered']))
  await settle()

  await act(async () => press(saveButton(1)))

  expect(calls('PUT')).toHaveLength(1)
  expect(saveButton(1).getAttribute('aria-busy')).toBeNull()
  const line = question(1).getByText('Waiting for the teacher')
  expect(document.activeElement).toBe(line.closest('[tabindex="-1"]'))
  expect(question(1).getByText(en.studentLesson.previousResult)).toBeTruthy()
  expect(panelStates()[0]).toBe('Answered')

  // and in a second run a gap that the student emptied is sent
  first.unmount()
  fetchMock.mockReset()
  backend(serves({ items: [item({ answer: answer('i1') })] }), {
    [answerPath('11', 'i1')]: saved('i1'),
  })
  open()
  await h1('Week 1')
  type(1, '')
  await act(async () => press(saveButton(1)))

  expect(calls('PUT')).toHaveLength(1)
  expect(JSON.parse(calls('PUT')[0][1]?.body as string)).toEqual({
    answer: [''],
  })
})

test('[web-homework/R13-S36] The read after a save fails after a newer read', async () => {
  const items = [freeTextItem('a'), freeTextItem('b')]
  const data = queuedReads({ items })
  const held = pending()
  data.queue.push(
    () => held.promise,
    serves({
      items: [
        freeTextItem('a', {
          answer: written('a', {
            result: 'correct',
            checkedAt: '2026-03-21T12:05:00Z',
          }),
        }),
        freeTextItem('b', { answer: written('b') }),
      ],
    }),
  )
  backend(data.read, {
    [answerPath('11', 'a')]: saved('a'),
    [answerPath('11', 'b')]: saved('b'),
  })
  open()
  await h1('Week 1')
  type(1, 'My text')
  press(saveButton(1))
  await waitFor(() => expect(reads()).toHaveLength(2))
  type(2, 'My text')
  press(saveButton(2))
  await waitFor(() => expect(reads()).toHaveLength(3))
  await settle()

  held.finish(failing())
  await settle()
  await settle()

  expect(question(1).getAllByText('Correct').length).toBeGreaterThan(0)
  expect(question(1).queryByText('Waiting for the teacher')).toBeNull()
  expect(question(1).queryByText(en.homeworkPage.resultLoadFailed)).toBeNull()
  expect(question(1).queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
  expect(panelStates()[0]).toBe('Answered')
})

test.each(['answers', 'fails'])(
  '[web-homework/R13-S37] A reset seen by a newer read before the read after a save %s',
  async (outcome) => {
    const items = [freeTextItem('a'), freeTextItem('b')]
    const data = queuedReads({ items })
    const held = pending()
    data.queue.push(
      () => held.promise,
      serves({
        items: [freeTextItem('a'), freeTextItem('b', { answer: written('b') })],
      }),
    )
    backend(data.read, {
      [answerPath('11', 'a')]: saved('a'),
      [answerPath('11', 'b')]: saved('b'),
    })
    open()
    await h1('Week 1')
    type(1, 'My text')
    press(saveButton(1))
    await waitFor(() => expect(reads()).toHaveLength(2))
    type(2, 'My text')
    press(saveButton(2))
    await waitFor(() => expect(panelStates()[0]).toBe('Not saved'))

    held.finish(
      outcome === 'fails'
        ? failing()
        : serves({
            items: [
              freeTextItem('a', { answer: written('a') }),
              freeTextItem('b'),
            ],
          })(),
    )
    await settle()
    await settle()

    expectNoAnswer()
    expect(box(1).value).toBe('My text')
    expect(panelStates()[0]).toBe('Not saved')
  },
)

test.each(['Answer again', 'Try again'])(
  '[web-homework/R13-S38] A reset removes the focused "%s": the question heading takes focus',
  async (control) => {
    const answered = item({ id: 'a', answer: answer('a') })
    const items = [control === 'Try again' ? item({ id: 'a' }) : answered]
    const second = item({ id: 'b' })
    const data = queuedReads({ items: [...items, second] })
    const held = pending()
    if (control === 'Try again') data.queue.push(failing)
    data.queue.push(() => held.promise)
    backend(data.read, {
      [answerPath('11', 'a')]: saved('a'),
      [answerPath('11', 'b')]: saved('b'),
    })
    open()
    await h1('Week 1')
    if (control === 'Try again') {
      type(1, 'cat')
      press(saveButton(1))
      await question(1).findByText(en.homeworkPage.resultLoadFailed)
    }
    type(2, 'cat')
    press(saveButton(2))
    await waitFor(() =>
      expect(reads()).toHaveLength(control === 'Try again' ? 3 : 2),
    )
    question(1).getByRole('button', { name: control }).focus()

    held.finish(
      serves({
        items: [item({ id: 'a' }), item({ id: 'b', answer: answer('b') })],
      })(),
    )

    await waitForFocus(() => heading(1))
    expectNoAnswer()
  },
)

test('an item first answered on another device shows its answer after a read', async () => {
  const items = [item({ id: 'a' }), item({ id: 'b' })]
  const data = queuedReads({ items })
  data.queue.push(
    serves({
      items: [
        item({ id: 'a', answer: answer('a') }),
        item({ id: 'b', answer: answer('b') }),
      ],
    }),
  )
  backend(data.read, { [answerPath('11', 'a')]: saved('a') })
  open()
  await h1('Week 1')
  type(1, 'cat')
  press(saveButton(1))

  await waitFor(() => expect(panelStates()[1]).toBe('Answered'))
  expect(question(2).getAllByText('Correct').length).toBeGreaterThan(0)
})

// "Reload" remounts item 1 while its restart is pending; the read of the reload still has the
// answer. The test ends the restart.
async function restartPendingOverReload() {
  const data = server({
    items: [
      item({ id: 'a', answer: answer('a', { result: 'wrong' }) }),
      item({ id: 'b' }),
    ],
  })
  const removal = pending()
  const reloaded = pending()
  let hold = false
  backend(() => (hold ? reloaded.promise : data.read()), {
    [answerPath('11', 'a')]: () =>
      calls('DELETE').length > 0 ? removal.promise : invalidAnswer(),
  })
  open()
  await h1('Week 1')
  await act(async () => press(saveButton(1)))
  press(
    question(1).getByRole('button', {
      name: en.studentLesson.restart.item.action,
    }),
  )
  const before = box(1)
  hold = true
  press(question(1).getByRole('button', { name: en.studentLesson.reload }))
  press(
    restartDialog().getByRole('button', {
      name: en.studentLesson.restart.item.action,
    }),
  )
  hold = false
  reloaded.finish(data.read())
  await waitFor(() => expect(box(1)).not.toBe(before))
  expect(panelStates()[0]).toBe('Answered')
  return { data, removal }
}

test('[web-homework/R13-S31] A restart answered after "Reload" remounted the item: the homework is read again', async () => {
  const { data, removal } = await restartPendingOverReload()
  const focused = document.activeElement

  data.setItem('a', { answer: null })
  await act(async () => removal.finish(noContent()))

  await waitFor(() => expect(panelStates()[0]).toBe('Not saved'))
  expectNoAnswer()
  expect(box(1).value).toBe('cat')
  expect(counts()).toEqual(['Answered: 0 of 2', 'Not saved: 1'])
  expect(document.activeElement).toBe(focused)
})

test('a 200 with a failed read counts the item as answered', async () => {
  const data = queuedReads({ items: [item()] })
  data.queue.push(failing)
  backend(data.read, { [answerPath('11', 'i1')]: saved('i1') })
  open()
  await h1('Week 1')
  type(1, 'cat')
  press(saveButton(1))

  await question(1).findByText(en.homeworkPage.resultLoadFailed)
  expect(panelStates()).toEqual(['Answered'])
  expect(counts()).toEqual(['Answered: 1 of 1'])
})

test('the read after such a restart takes the focused "Answer again" and focus goes to the heading', async () => {
  const { data, removal } = await restartPendingOverReload()
  question(1)
    .getByRole('button', { name: en.studentLesson.restart.item.action })
    .focus()

  data.setItem('a', { answer: null })
  await act(async () => removal.finish(noContent()))

  await waitFor(() => expect(panelStates()[0]).toBe('Not saved'))
  expect(restartButtons()).toHaveLength(0)
  expect(document.activeElement).toBe(heading(1))
})

test('a reset that the own read of a save brings, with focus on the old result line, leaves focus on "Save"', async () => {
  const data = server({ items: [item({ answer: answer('i1') })] })
  const put = pending()
  const own = pending()
  let reads = 0
  backend(() => (++reads === 1 ? data.read() : own.promise), {
    [answerPath('11', 'i1')]: () => put.promise,
  })
  open()
  await h1('Week 1')
  type(1, 'dog')
  press(saveButton(1))
  const line = main().querySelector<HTMLElement>(`.${frameStyles.resultLine}`)!
  act(() => line.focus())
  expect(document.activeElement).toBe(line)
  await act(async () => put.finish(saved('i1')()))
  await waitFor(() => expect(reads).toBe(2))

  data.setItem('i1', { answer: null })
  await act(async () => own.finish(data.read()))
  await act(async () => {})

  expect(line.isConnected).toBe(false)
  expect(document.activeElement).toBe(saveButton(1))
})

test.each([
  ['409 HOMEWORK_LOCKED', locked],
  ['500', failing],
])(
  '[web-homework/R14-S16] A save refused after the homework turned read-only, answered %s',
  async (_, refusal) => {
    const data = server({
      items: [item({ answer: answer('i1') }), photoItem({ answer: null })],
    })
    const held = pending()
    fakeMedia()
    backend(data.read, {
      [answerPath('11', 'i1')]: () => held.promise,
      'student/homework/5/send': () => {
        data.set({ status: 'on review' })
        return noContent()
      },
    })
    open()
    await h1('Week 1')
    type(1, 'dog')
    press(saveButton(1))
    await confirmSend()
    await waitFor(() => expect(statusLine()).toBeTruthy())
    await act(async () => {})

    expect(box(1).value).toBe('dog')
    expect(box(1).disabled).toBe(true)
    expect(question(1).queryByRole('button', { name: 'Save' })).toBeNull()
    const focused = document.activeElement

    await act(async () => held.finish(refusal()))
    await act(async () => {})

    expect(box(1).value).toBe('cat')
    expect(box(1).disabled).toBe(true)
    expect(panelStates()).toEqual(['Answered', 'Not answered'])
    expect(counts().join()).not.toContain('Not saved')
    expect(within(main()).queryByRole('alert')).toBeNull()
    expect(statusLine()).toBeTruthy()
    expect(document.activeElement).toBe(focused)
  },
)
