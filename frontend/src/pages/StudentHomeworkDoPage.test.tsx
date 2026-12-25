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
import { App } from '../App'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import { waitForFocus } from '../test-focus'
import { statusTexts } from '../test-status'
import { setWide } from '../test-viewport'
import { FakeXhr } from '../items/photo-answer/testKit'
import { icons, type IconName } from '../ui/icons'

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

  await h1('Homework')
  expect(await screen.findByText('Loading…')).toBeTruthy()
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

  data.setItem('b', { answer: answer('b') })
  held.finish(saved('b')())
  expect(
    await question(2).findByText(en.studentLesson.result.correct, {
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
      data.setItem('v', { answer: answer('v', { answer: MEDIA }) })
      return saved('v')()
    },
    [answerPath('12', 'p')]: () => {
      data.setItem('p', { answer: answer('p', { answer: [MEDIA] }) })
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
    voiceItem({ answer: answer('v', { answer: MEDIA }) }),
    photoItem({ answer: answer('p', { answer: [MEDIA] }) }),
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

  // recording not yet made, cancelled
  permissionHeld = true
  await pressIn(1, 'Record')
  await settle()
  expect(states()[0]).toBe('Not saved')
  expect(counts()).toEqual(['Answered: 0 of 2', 'Not saved: 1'])
  await pressIn(1, 'Cancel')
  expect(states()[0]).toBe('Not answered')
  expect(counts()).toEqual(['Answered: 0 of 2'])

  // recording, then stopped and not attached
  permissionHeld = false
  await pressIn(1, 'Record')
  await settle()
  expect(states()[0]).toBe('Not saved')
  await pressIn(1, 'Stop')
  expect(states()[0]).toBe('Not saved')

  // upload running, then failed
  await pressIn(1, 'Use this recording')
  expect(states()[0]).toBe('Not saved')
  await act(async () => FakeXhr.instances.at(-1)!.fail())
  expect(states()[0]).toBe('Not saved')

  // attached and not saved
  await pressIn(1, 'Use this recording')
  await uploaded('audio')
  expect(states()[0]).toBe('Not saved')

  // a photo: upload running, failed, then attached
  await pickPhoto(2)
  expect(states()[1]).toBe('Not saved')
  await act(async () => FakeXhr.instances.at(-1)!.fail())
  expect(states()[1]).toBe('Not saved')
  expect(counts()).toEqual(['Answered: 0 of 2', 'Not saved: 2'])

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
  await settle()
  expect(box(1).value).toBe('kept')
  expect(box(2).value).toBe('changed')
  expect(reloadButton().getAttribute('aria-disabled')).not.toBe('true')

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
  await waitFor(() => expect(hold).toBe(true))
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
  await settle()
  expect(panelStates()).toEqual(['Answered', 'Not answered'])
  expect(counts()).toEqual(['Answered: 1 of 2'])
  expect(box(2).value).toBe('')
  expect(question(2).queryByText(en.studentLesson.result.correct)).toBeNull()
})

test('[web-homework/R13-S34] A label-pictures item has no answer form', async () => {
  const label = item({
    id: 'l',
    type: 'label-pictures',
    content: {
      mode: 'type',
      pictures: [{ url: '/api/media/1', alt: 'A cat' }],
    },
  })
  for (const status of ['new', 'on review']) {
    backend(serves({ status, items: [label] }))
    const view = open()
    await h1('Week 1')
    expect(
      question(1).queryByRole('button', { name: 'Save' }),
      status,
    ).toBeNull()
    expect(
      (question(1).getByRole('textbox') as HTMLInputElement).disabled,
      status,
    ).toBe(false)
    expect(panelStates()).toEqual(['Not answered'])
    view.unmount()
    fetchMock.mockReset()
  }
})
