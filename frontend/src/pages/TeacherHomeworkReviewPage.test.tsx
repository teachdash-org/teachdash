import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { useEffect } from 'react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { onCaughtError } from '../caughtError'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import {
  ItemTypesContext,
  ITEM_TYPES,
  type AnyItemTypeEntry,
  type ItemTypeEntry,
} from '../items/registry'
import { setWide } from '../test-viewport'

// The teacher's page of one homework (web-homework R7).

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-03-21T12:00:00Z'))
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  await setUiLanguage('en')
})

type Route = () => Response | Promise<Response>

function problem(status: number, code = 'X') {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

function gate() {
  let release: (answer: Response) => void = () => undefined
  const response = new Promise<Response>((resolve) => {
    release = resolve
  })
  return {
    route: () => response,
    release: (answer: Response) => act(async () => release(answer)),
  }
}

const LIST = '/teacher/courses/c1/students/s1/homework'
const PATH = `${LIST}/h1`
const HOMEWORK = 'teacher/courses/c1/students/s1/homework/h1'
const COURSE = 'teacher/courses/c1'

const PHOTO = '11111111-1111-4111-8111-111111111111'
const RECORDING = '22222222-2222-4222-8222-222222222222'

const gapPayload = {
  segments: [
    { type: 'text', text: 'The ' },
    { type: 'gap', answers: ['cat'] },
    { type: 'text', text: ' sat.' },
  ],
}

function answer(
  itemId: string,
  type: string,
  title: string | null,
  extra: Record<string, unknown> = {},
) {
  return {
    itemId,
    result: 'unchecked',
    answer: 'A text',
    submittedAt: '2026-03-19T10:00:00Z',
    itemChanged: false,
    teacherOnly: false,
    acceptedAnswers: null,
    marks: null,
    checkedAt: null,
    comment: null,
    commentedAt: null,
    previous: null,
    item: { type, title, payload: {} },
    attempts: 1,
    maxAttempts: null,
    ...extra,
  }
}

function item(
  itemId: string,
  type: string,
  title: string | null,
  extra: Record<string, unknown> = {},
) {
  return {
    itemId,
    lessonId: 'l1',
    lessonTitle: 'Greetings',
    type,
    title,
    state: 'todo',
    answer: null,
    ...extra,
  }
}

function homework(extra: Record<string, unknown> = {}) {
  return {
    id: 'h1',
    title: 'Week 1',
    instruction: 'Do both',
    dueDate: '2026-03-20',
    status: 'returned',
    createdAt: '2026-12-03T10:00:00Z',
    sentAt: null,
    completedAt: null,
    reviewComment: 'Fix two',
    reviewCommentAt: '2026-03-18T10:00:00Z',
    items: [
      item('i1', 'gap-fill', 'Fill the gaps'),
      item('i2', 'free-text', 'Say hi'),
    ],
    ...extra,
  }
}

const course = (extra: Record<string, unknown> = {}) => ({
  id: 'c1',
  title: 'English B1',
  instructionLanguage: 'ru',
  targetLanguage: 'en',
  ...extra,
})

function backend(own: Record<string, Route> = {}, role = 'TEACHER') {
  const all: Record<string, Route> = {
    me: () =>
      Response.json({
        id: '1',
        name: 'Tess Teacher',
        email: 't@example.com',
        role,
        timeZone: 'UTC',
        nativeLanguage: 'en',
      }),
    [HOMEWORK]: () => Response.json(homework()),
    [COURSE]: () => Response.json(course()),
    [LIST.slice(1)]: () => Response.json([]),
    'teacher/courses/c1/students': () =>
      Response.json([
        {
          id: 's1',
          name: 'Anna Smith',
          assignedAt: '2026-03-01T10:00:00Z',
        },
      ]),
    ...own,
  }
  routes = all
  // A route is keyed by its path, or by method and path for a write.
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const path = String(url).replace('/api/', '').split('?')[0]
    const method = init?.method ?? 'GET'
    const handler = routes[method === 'GET' ? path : `${method} ${path}`]
    return Promise.resolve(handler ? handler() : problem(500, 'INTERNAL_ERROR'))
  })
}

let routes: Record<string, Route>
// Replaces routes once the page is up.
const change = (own: Record<string, Route>) => Object.assign(routes, own)

function calls(path: string) {
  return fetchMock.mock.calls.filter(
    (call) => String(call[0]).split('?')[0] === `/api/${path}`,
  )
}

const named = { studentName: 'Anna Smith', userId: '1' }

let go: (path: string, state?: unknown) => void = () => undefined

function Probe() {
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    go = (path, state) => void navigate(path, { state })
  }, [navigate])
  return <p data-testid="where">{location.pathname}</p>
}

function open(
  state: unknown = named,
  {
    wide = true,
    path = PATH,
    types,
  }: {
    wide?: boolean
    path?: string
    types?: readonly AnyItemTypeEntry[]
  } = {},
) {
  setWide(wide)
  const app = (
    <MemoryRouter initialEntries={[{ pathname: path, state }]}>
      <App />
      <Probe />
    </MemoryRouter>
  )
  return render(
    types ? <ItemTypesContext value={types}>{app}</ItemTypesContext> : app,
    { onCaughtError },
  )
}

const where = () => screen.getByTestId('where').textContent
const main = () => screen.getByRole('main')
const h1 = () => screen.getByRole('heading', { level: 1 })
const heading = (name: string) =>
  screen.findByRole('heading', { level: 1, name })
const h2 = (name: string) => screen.findByRole('heading', { level: 2, name })
const h2s = () =>
  screen.getAllByRole('heading', { level: 2 }).map((node) => node.textContent)
const section = (name: string) =>
  screen.getByRole('heading', { level: 2, name }).parentElement as HTMLElement
// The head's parts without the dots between them.
const meta = () => {
  const line = Array.from(main().querySelectorAll('p')).find(
    (node) => node.querySelector(':scope > span') !== null,
  )!
  return Array.from(line.children).map((node) =>
    node.textContent?.replace('·', ''),
  )
}

test('[web-homework/R7-S1] The page opens from the list with its head and items', async () => {
  // given a teacher elsewhere in the app, who follows the list's link to the homework
  backend()
  open(null, { path: '/profile' })
  await heading(en.profile.title)
  await act(async () => go(PATH, named))

  // then the address, the h1 with focus, the current rail item and one read of each
  await heading('Week 1')
  await h2('1. Fill the gaps')
  expect(where()).toBe(PATH)
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(document.activeElement).toBe(h1())
  expect(
    screen
      .getByRole('link', { name: en.rail.courses })
      .getAttribute('aria-current'),
  ).toBe('page')
  expect(calls(HOMEWORK)).toHaveLength(1)
  expect(calls(COURSE)).toHaveLength(1)
  expect(calls('teacher/courses/c1/students')).toHaveLength(0)
  expect(
    calls('teacher/courses/c1/students/s1/lessons/l1/answers'),
  ).toHaveLength(0)

  // and the way back stands above the h1, the head under it
  const back = screen.getByRole('link', { name: 'Back: Homework' })
  expect(
    back.compareDocumentPosition(h1()) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(meta()).toEqual([
    'Student: Anna Smith',
    'English B1',
    'Overdue: was due March 20, 2026',
    'Returned',
  ])
  const text = main().textContent!
  const order = [
    'Returned',
    'Sent back to the student. You can mark items again after they send it.',
    'Overall comment from March 18, 2026',
    'Fix two',
    'Do both',
    'Fill the gaps',
  ].map((part) => text.indexOf(part, text.indexOf('Week 1')))
  expect(order).toEqual([...order].sort((a, b) => a - b))
  expect(order[0]).toBeGreaterThan(-1)

  // and the numbered items with their lesson lines
  expect(h2s()).toEqual(['1. Fill the gaps', '2. Say hi'])
  // neither is answered, so neither has a verdict or comment control
  expect(screen.queryByRole('button', { name: /^(Mark|Add comment)/ })).toBe(
    null,
  )
  for (const name of h2s()) {
    expect(
      within(section(name!)).getByText(
        (_, node) =>
          node?.tagName === 'P' && node.textContent === 'Lesson: Greetings',
      ),
    ).toBeTruthy()
  }
})

test('[web-homework/R7-S2] Each answered item shows the answer as it was answered', async () => {
  const items = [
    item('v', 'voice-recording', null, {
      answer: answer('v', 'voice-recording', null, {
        answer: { mediaId: RECORDING },
      }),
    }),
    item('p', 'photo-answer', null, {
      answer: answer('p', 'photo-answer', null, {
        answer: { mediaIds: [PHOTO] },
      }),
    }),
    item('f', 'free-text', 'Describe', {
      answer: answer('f', 'free-text', 'Describe', { answer: 'My room' }),
    }),
    // edited since it was answered: the current title and type differ
    item('g', 'free-text', 'Edited title', {
      answer: answer('g', 'gap-fill', null, {
        result: 'wrong',
        answer: ['dog'],
        marks: ['wrong'],
        acceptedAnswers: [['cat']],
        attempts: 2,
        maxAttempts: 3,
        item: { type: 'gap-fill', title: null, payload: gapPayload },
      }),
    }),
  ]
  backend({ [HOMEWORK]: () => Response.json(homework({ items })) })
  open()
  await h2('4. Gap fill')
  expect(h2s()).toEqual([
    '1. Voice recording',
    '2. Photo answer',
    '3. Describe',
    '4. Gap fill',
  ])
  // result lines, the attempts line only where both numbers came, and the answers
  expect(
    within(section('1. Voice recording')).getByLabelText(
      en.items.voiceRecording.result.sent,
      { selector: 'audio' },
    ),
  ).toBeTruthy()
  expect(
    within(section('2. Photo answer')).getByRole('group', {
      name: en.items.photoAnswer.result.label,
    }),
  ).toBeTruthy()
  expect(section('3. Describe').textContent).toContain('My room')
  const gaps = section('4. Gap fill')
  expect(gaps.textContent).toContain('Not correct')
  expect(gaps.textContent).toContain('Attempts: 2 of 3')
  expect(
    within(gaps).getByRole('list', { name: 'Result per gap' }),
  ).toBeTruthy()
  expect(section('3. Describe').textContent).not.toContain('Attempts')

  const addresses = Array.from(
    main().querySelectorAll('audio, img, article a, section a'),
  ).map((node) => node.getAttribute('src') ?? node.getAttribute('href'))
  expect(addresses.length).toBeGreaterThanOrEqual(2)
  for (const address of addresses) {
    expect(address).toMatch(/^\/api\/media\//)
  }
})

test('[web-homework/R7-S3] Unanswered, hidden, unknown, failing and untitled items', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
  const resultThrows: ItemTypeEntry = {
    names: { short: 'x', full: 'x', description: 'x' },
    icon: 'tTheory',
    initialPayload: () => ({}),
    outlineText: () => '',
    Editor: () => null,
    View: () => null,
    code: 'resultThrows',
    project: (payload) => payload,
    AnswerResult: () => {
      throw new Error('boom')
    },
  }
  const answered = (
    id: string,
    type: string,
    title: string | null,
    extra: Record<string, unknown> = {},
  ) => item(id, type, title, { answer: answer(id, type, title, extra) })
  const items = [
    item('a', 'free-text', 'Open one'),
    // the item's own hidden flag is not known without an answer
    item('b', 'free-text', 'Hidden unanswered'),
    answered('c', 'free-text', 'Hidden one', { teacherOnly: true }),
    answered('d', 'free-text', null),
    answered('e', 'free-text', ''),
    answered('f', 'x-unknown', null),
    answered('g', 'resultThrows', 'Result throws'),
  ]
  backend({
    [HOMEWORK]: () => Response.json(homework({ status: 'on review', items })),
  })
  open(named, { types: [...ITEM_TYPES, resultThrows] })
  await h2('1. Open one')

  expect(h2s()).toEqual([
    '1. Open one',
    '2. Hidden unanswered',
    '3. Hidden one',
    '4. Written answer',
    '5. Written answer',
    '6. Other item',
    '7. Result throws',
  ])
  for (const name of ['1. Open one', '2. Hidden unanswered']) {
    expect(section(name).textContent).toBe(
      `${name}Lesson: GreetingsNot answered`,
    )
  }
  expect(section('3. Hidden one').textContent).toContain(en.items.hidden.label)
  expect(section('3. Hidden one').textContent).toContain('A text')
  expect(screen.getAllByText(en.items.hidden.label)).toHaveLength(1)
  // the unanswered ones have no control, every answered one keeps its own
  for (const name of ['1. Open one', '2. Hidden unanswered']) {
    expect(within(section(name)).queryAllByRole('button')).toHaveLength(0)
  }
  for (const name of h2s().slice(2) as string[]) {
    expect(button(`Mark correct: ${name}`)).toBeTruthy()
    expect(button(`Mark not correct: ${name}`)).toBeTruthy()
    expect(button(`Add comment: ${name}`)).toBeTruthy()
  }
  for (const name of ['6. Other item', '7. Result throws']) {
    expect(section(name).textContent).toBe(
      `${name}Lesson: GreetingsWaiting for the teacher` +
        'Mark correctMark not correctAdd comment',
    )
  }
  expect(screen.queryByRole('alert')).toBeNull()
  logged.mockRestore()
})

test('[web-homework/R7-S4] Homework with no title, date, instruction or comment', async () => {
  backend({
    [HOMEWORK]: () =>
      Response.json(
        homework({
          title: null,
          dueDate: null,
          instruction: null,
          reviewComment: null,
          reviewCommentAt: null,
        }),
      ),
  })
  const view = open()
  await heading('Homework of December 3, 2026')
  expect(meta()).toEqual(['Student: Anna Smith', 'English B1', 'Returned'])
  expect(main().textContent).not.toContain('Overall comment')
  expect(main().textContent).not.toContain('Do both')
  view.unmount()

  for (const [status, due] of [
    ['new', 'Overdue: was due March 20, 2026'],
    ['returned', 'Overdue: was due March 20, 2026'],
    ['on review', 'Due March 20, 2026'],
    ['completed', 'Due March 20, 2026'],
  ]) {
    backend({ [HOMEWORK]: () => Response.json(homework({ status })) })
    const run = open()
    await heading('Week 1')
    expect(meta()).toContain(due)
    expect(screen.getByText('Fix two')).toBeTruthy()
    run.unmount()
  }
})

test('[web-homework/R7-S5] The content language comes from the course', async () => {
  const items = [
    item('i1', 'gap-fill', 'Fill the gaps', {
      answer: answer('i1', 'gap-fill', 'Fill the gaps', {
        result: 'wrong',
        answer: ['dog'],
        marks: ['wrong'],
        acceptedAnswers: [['cat']],
        item: { type: 'gap-fill', title: 'Fill the gaps', payload: gapPayload },
      }),
    }),
    item('i2', 'free-text', null),
  ]
  const reply = { [HOMEWORK]: () => Response.json(homework({ items })) }
  const lang = (text: string) =>
    screen.getByText(text).closest('[lang]')?.getAttribute('lang')

  for (const [ui, courseBody, content] of [
    ['en', course({ targetLanguage: null }), 'ru'],
    ['ru', course(), 'en'],
  ] as const) {
    await setUiLanguage(ui)
    backend({ ...reply, [COURSE]: () => Response.json(courseBody) })
    const view = open()
    await heading('Week 1')
    expect(lang('Do both')).toBe(content)
    expect(lang('Week 1')).toBe(content)
    expect(lang('Fill the gaps')).toBe(content)
    for (const node of screen.getAllByText('Greetings')) {
      expect(node.getAttribute('lang')).toBe(content)
    }
    // the sent and the right answer
    expect(lang('dog')).toBe(content)
    expect(lang('cat')).toBe(content)
    // fallback names, numbers and labels carry none of their own
    const fallback = screen.getAllByRole('heading', { level: 2 })[1]
    expect(fallback.querySelector('[lang]')).toBeNull()
    expect(fallback.closest('main [lang]')).toBeNull()
    view.unmount()
  }

  await setUiLanguage('en')
  backend({ ...reply, [COURSE]: () => problem(500, 'INTERNAL_ERROR') })
  open()
  await heading('Week 1')
  expect(main().textContent).not.toContain('English B1')
  expect(screen.getByText('Do both').closest('main [lang]')).toBeNull()
  expect(h1().querySelector('[lang]')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-homework/R7-S6] Loading, a pasted address and another user’s link state', async () => {
  for (const state of [null, { studentName: 'Boris', userId: '2' }]) {
    fetchMock.mockReset()
    const held = gate()
    backend({ [HOMEWORK]: held.route })
    const view = open(state)
    await heading('Homework')
    expect(screen.getByRole('link', { name: 'Back: Homework' })).toBeTruthy()
    expect(screen.getByText(en.ui.loading)).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
    expect(screen.queryByRole('button', { name: /Send back|Complete/ })).toBe(
      null,
    )

    await held.release(Response.json(homework()))
    await heading('Week 1')
    expect(main().textContent).not.toContain('Student:')
    expect(document.body.textContent).not.toContain('Boris')
    expect(calls('teacher/courses/c1/students')).toHaveLength(0)
    expect(document.activeElement).toBe(document.body)
    view.unmount()
  }
})

test('[web-homework/R7-S7] A failed or unusable response is a load error', async () => {
  const good = () => Response.json(homework())
  const failures: Route[] = [
    () => problem(500, 'INTERNAL_ERROR'),
    () => Response.json(homework({ items: {} })),
    () =>
      Response.json(
        homework({ items: [item('i1', 'x', null, { state: 'open' })] }),
      ),
  ]
  for (const failure of failures) {
    backend({ [HOMEWORK]: failure })
    const view = open()
    expect((await screen.findByRole('alert')).textContent).toBe(
      'The homework could not be loaded.',
    )
    expect(h1().textContent).toBe('Homework')
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
    expect(main().textContent).not.toContain('Do both')

    const again = gate()
    backend({ [HOMEWORK]: again.route })
    fetchMock.mockClear()
    const button = screen.getByRole('button', { name: en.ui.tryAgain })
    button.focus()
    fireEvent.click(button)
    await waitFor(() =>
      expect(button.getAttribute('aria-disabled')).toBe('true'),
    )
    expect(document.activeElement).toBe(button)
    fireEvent.click(button)
    expect(calls(HOMEWORK)).toHaveLength(1)

    // another failure keeps focus on "Try again", a success moves it to the h1
    await again.release(problem(500, 'INTERNAL_ERROR'))
    await waitFor(() => expect(button.getAttribute('aria-disabled')).toBeNull())
    expect(document.activeElement).toBe(button)
    backend({ [HOMEWORK]: good })
    fireEvent.click(button)
    await h2('1. Fill the gaps')
    expect(document.activeElement).toBe(h1())
    view.unmount()
  }

  // focus the teacher moved meanwhile stays where it is
  backend({ [HOMEWORK]: () => problem(500, 'INTERNAL_ERROR') })
  open()
  await screen.findByRole('alert')
  const again = gate()
  backend({ [HOMEWORK]: again.route })
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  const back = screen.getByRole('link', { name: 'Back: Homework' })
  back.focus()
  await again.release(good())
  await h2('1. Fill the gaps')
  expect(document.activeElement).toBe(back)
})

test('[web-homework/R7-S8] A homework that is not found on the first load', async () => {
  backend({ [HOMEWORK]: () => problem(404, 'NOT_FOUND') })
  open(null, { path: '/profile' })
  await heading(en.profile.title)
  await act(async () => go(PATH, named))

  expect((await screen.findByRole('alert')).textContent).toBe(
    'This homework is not available. It may have been deleted, or the student unassigned.',
  )
  expect(screen.getAllByRole('alert')).toHaveLength(1)
  expect(h1().textContent).toBe('Homework')
  expect(document.activeElement).toBe(h1())
  expect(
    screen.getByRole('link', { name: 'Go to homework' }).getAttribute('href'),
  ).toBe(LIST)
  expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(main().textContent).not.toContain('Anna Smith')
  const unload = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(unload)
  expect(unload.defaultPrevented).toBe(false)
})

test('[web-homework/R7-S9] Only a teacher gets the page', async () => {
  for (const [role, home] of [
    ['ADMIN', '/admin'],
    ['STUDENT', '/student'],
  ]) {
    fetchMock.mockReset()
    backend({}, role)
    const view = open()
    await waitFor(() => expect(where()).toBe(home))
    expect(calls(HOMEWORK)).toHaveLength(0)
    view.unmount()
  }

  fetchMock.mockReset()
  backend({ me: () => problem(401, 'UNAUTHENTICATED') })
  const signedOut = open()
  await heading(en.login.title)
  expect(where()).toBe('/login')
  expect(calls(HOMEWORK)).toHaveLength(0)
  signedOut.unmount()

  // a 401 of the homework runs the session-ended flow
  fetchMock.mockReset()
  backend({ [HOMEWORK]: () => problem(401, 'UNAUTHENTICATED') })
  open()
  await heading(en.login.title)
  expect(screen.queryByText('The homework could not be loaded.')).toBeNull()
})

test('[web-homework/R7-S10] The way back to the list', async () => {
  for (const wide of [true, false]) {
    fetchMock.mockReset()
    backend()
    const view = open(named, { wide })
    await heading('Week 1')
    await h2('1. Fill the gaps')
    if (wide) {
      fireEvent.click(screen.getByRole('link', { name: 'Back: Homework' }))
    } else {
      expect(screen.queryByRole('link', { name: /^Back/ })).toBeNull()
      expect(screen.getByText('Homework', { selector: 'p' })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Back: Homework' }))
    }
    // the list gets the name in the link state, so it asks for no students
    await heading('Homework for Anna Smith')
    expect(where()).toBe(LIST)
    expect(calls('teacher/courses/c1/students')).toHaveLength(0)
    await waitFor(() => expect(document.activeElement).toBe(h1()))
    view.unmount()
  }
})

// The verdict and comment writes (R7-S8, S11 to S15).

const review = en.lessonResults.review
const SENT = '2026-03-19T10:00:00Z'
const LATER = '2026-03-20T09:00:00Z'
const noContent = () => new Response(null, { status: 204 })

const button = (name: string) => screen.getByRole('button', { name })
// A press of the teacher focuses the button.
function press(name: string) {
  const pressed = button(name)
  pressed.focus()
  fireEvent.click(pressed)
}
const field = (name: string) =>
  screen.getByRole('textbox', {
    name: `Comment: ${name}`,
  }) as HTMLTextAreaElement
function draft(name: string, text: string) {
  press(`Add comment: ${name}`)
  fireEvent.change(field(name), { target: { value: text } })
}
const alerts = () =>
  screen.queryAllByRole('alert').map((node) => node.textContent)
const status = (name: string) =>
  within(section(name)).getByRole('status').textContent

const write = (itemId: string, what: 'verdict' | 'comment', lessonId = 'l1') =>
  `teacher/courses/c1/students/s1/lessons/${lessonId}/items/${itemId}/answer/${what}`

function sent(method: string, path: string) {
  return fetchMock.mock.calls
    .filter(
      (call) =>
        String(call[0]) === `/api/${path}` &&
        ((call[1] as RequestInit | undefined)?.method ?? 'GET') === method,
    )
    .map((call) =>
      JSON.parse(String((call[1] as RequestInit).body ?? 'null') || 'null'),
    )
}
const writes = () =>
  fetchMock.mock.calls.filter(
    (call) => ((call[1] as RequestInit | undefined)?.method ?? 'GET') !== 'GET',
  ).length

function answered(
  itemId: string,
  title: string,
  extra: Record<string, unknown> = {},
) {
  return item(itemId, 'free-text', title, {
    answer: answer(itemId, 'free-text', title, extra),
  })
}
const unanswered = (itemId: string, title: string) =>
  item(itemId, 'free-text', title)

const onReview = (items: unknown[]) => () =>
  Response.json(homework({ status: 'on review', items }))

const A = answered('a', 'Alpha')
const B = answered('b', 'Beta')
const C = answered('c', 'Gamma')
const D = answered('d', 'Delta')

async function openItems(
  items: unknown[],
  own: Record<string, Route> = {},
  { wide = true }: { wide?: boolean } = {},
) {
  backend({ [HOMEWORK]: onReview(items), ...own })
  const view = open(named, { wide })
  await heading('Week 1')
  await screen.findAllByRole('heading', { level: 2 })
  return view
}

const unloadPrevented = () => {
  const unload = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(unload)
  return unload.defaultPrevented
}

test.each([['new'], ['on review'], ['returned'], ['completed']])(
  '[web-homework/R7-S11] Verdict and comment write to the item’s lesson while %s',
  async (homeworkStatus) => {
    const other = { lessonId: 'l2', lessonTitle: 'Numbers' }
    const unchecked = answered('a', 'Alpha')
    const mine = (extra: Record<string, unknown> = {}) => ({
      ...answered('b', 'Beta', extra),
      ...other,
    })
    const auto = {
      ...answered('c', 'Gamma', { result: 'correct' }),
      ...other,
    }
    const read = (b: unknown) => () =>
      Response.json(
        homework({ status: homeworkStatus, items: [unchecked, b, auto] }),
      )
    const checked = { result: 'correct', checkedAt: LATER }
    const commented = { comment: 'Good.', commentedAt: LATER }
    backend({
      [HOMEWORK]: read(mine()),
      [`PUT ${write('b', 'verdict', 'l2')}`]: noContent,
      [`DELETE ${write('b', 'verdict', 'l2')}`]: noContent,
      [`PUT ${write('b', 'comment', 'l2')}`]: noContent,
      [`DELETE ${write('b', 'comment', 'l2')}`]: noContent,
    })
    open()
    await h2('2. Beta')

    // the verdict buttons only for an answer that waits or was checked by the teacher
    expect(button('Mark correct: 1. Alpha')).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Mark correct: 3. Gamma' }),
    ).toBeNull()
    expect(button('Add comment: 3. Gamma')).toBeTruthy()

    // pending: the button keeps focus and sends nothing more
    const reread = gate()
    change({ [HOMEWORK]: reread.route })
    press('Mark correct: 2. Beta')
    await waitFor(() => expect(calls(HOMEWORK)).toHaveLength(2))
    const mark = button('Mark correct: 2. Beta')
    expect(mark.getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(mark)
    fireEvent.click(mark)
    expect(status('2. Beta')).toBe(review.saving)
    expect(screen.queryByText(en.ui.loading)).toBeNull()
    await reread.release(read(mine(checked))())
    await waitFor(() => expect(status('2. Beta')).toBe(review.saved))
    expect(sent('PUT', write('b', 'verdict', 'l2'))).toEqual([
      { result: 'correct', submittedAt: SENT },
    ])

    change({ [HOMEWORK]: read(mine()) })
    press('Take back verdict: 2. Beta')
    await waitFor(() => expect(calls(HOMEWORK)).toHaveLength(3))
    await waitFor(() => expect(status('2. Beta')).toBe(review.saved))
    expect(sent('DELETE', write('b', 'verdict', 'l2'))).toHaveLength(1)

    change({ [HOMEWORK]: read(mine(commented)) })
    draft('2. Beta', 'Good.')
    press('Save: 2. Beta')
    await waitFor(() => expect(calls(HOMEWORK)).toHaveLength(4))
    await waitFor(() => expect(status('2. Beta')).toBe(review.saved))
    expect(sent('PUT', write('b', 'comment', 'l2'))).toEqual([
      { text: 'Good.', submittedAt: SENT },
    ])
    expect(document.activeElement).toBe(button('Edit comment: 2. Beta'))

    change({ [HOMEWORK]: read(mine()) })
    press('Remove comment: 2. Beta')
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: review.removeComment,
      }),
    )
    await waitFor(() => expect(calls(HOMEWORK)).toHaveLength(5))
    await waitFor(() => expect(status('2. Beta')).toBe(review.saved))
    expect(sent('DELETE', write('b', 'comment', 'l2'))).toHaveLength(1)
    expect(button('Add comment: 2. Beta')).toBeTruthy()
    expect(screen.queryByText(en.ui.loading)).toBeNull()
    expect(writes()).toBe(4)
  },
)

test('[web-homework/R7-S12] The student sent a new answer', async () => {
  const PUT = `PUT ${write('a', 'comment')}`
  await openItems([A], { [PUT]: () => problem(409, 'ANSWER_CHANGED') })
  draft('1. Alpha', 'Nearly.')
  change({
    [HOMEWORK]: onReview([
      answered('a', 'Alpha', { answer: 'Another text', submittedAt: LATER }),
    ]),
  })
  press('Save: 1. Alpha')

  await waitFor(() => expect(alerts()).toEqual([review.answerChanged]))
  expect(calls(HOMEWORK)).toHaveLength(2)
  expect(section('1. Alpha').textContent).toContain('Another text')
  expect(field('1. Alpha').value).toBe('Nearly.')
  expect(document.activeElement).toBe(button('Save: 1. Alpha'))
  expect(writes()).toBe(1)

  change({ [PUT]: noContent })
  press('Save: 1. Alpha')
  await waitFor(() =>
    expect(sent('PUT', write('a', 'comment'))).toHaveLength(2),
  )
  expect(sent('PUT', write('a', 'comment'))[1]).toEqual({
    text: 'Nearly.',
    submittedAt: LATER,
  })
  await waitFor(() => expect(status('1. Alpha')).toBe(review.saved))
})

// A write on item A whose re-read is held until the test releases it.
async function markAlpha() {
  const reread = gate()
  change({ [`PUT ${write('a', 'verdict')}`]: noContent })
  change({ [HOMEWORK]: reread.route })
  press('Mark correct: 1. Alpha')
  await waitFor(() => expect(calls(HOMEWORK)).toHaveLength(2))
  return reread
}

test('[web-homework/R7-S13] Drafts survive a re-read that changes nothing else', async () => {
  await openItems([A, B, C, D])
  draft('2. Beta', 'For B')
  draft('3. Gamma', 'For C')
  const reread = await markAlpha()
  await reread.release(onReview([A, B, C, D])())
  await waitFor(() => expect(status('1. Alpha')).toBe(review.saved))

  expect(field('2. Beta').value).toBe('For B')
  expect(field('3. Gamma').value).toBe('For C')
  expect(alerts()).toEqual([])
})

test.each([['is in its editor'], ['has moved on']])(
  '[web-homework/R7-S13] A restarted answer is announced while the teacher %s',
  async (where) => {
    await openItems([A, B, C, D])
    draft('2. Beta', 'For B')
    draft('3. Gamma', 'For C')
    const reread = await markAlpha()
    const back = screen.getByRole('link', { name: 'Back: Homework' })
    if (where === 'has moved on') back.focus()
    else field('2. Beta').focus()
    await reread.release(
      onReview([A, unanswered('b', 'Beta'), C, unanswered('d', 'Delta')])(),
    )

    await waitFor(() => expect(alerts()).toEqual([review.answerGone]))
    expect(section('2. Beta').textContent).toContain('Not answered')
    expect(section('4. Delta').textContent).toContain('Not answered')
    expect(within(section('2. Beta')).queryAllByRole('button')).toHaveLength(0)
    expect(field('3. Gamma').value).toBe('For C')
    expect(document.activeElement).toBe(where === 'has moved on' ? back : h1())
  },
)

test('[web-homework/R7-S13] A removed answer with no draft and no focus goes without a word', async () => {
  await openItems([A, D])
  const reread = await markAlpha()
  await reread.release(onReview([A, unanswered('d', 'Delta')])())
  await waitFor(() => expect(status('1. Alpha')).toBe(review.saved))

  expect(section('2. Delta').textContent).toContain('Not answered')
  expect(alerts()).toEqual([])
  expect(document.activeElement).toBe(button('Mark correct: 1. Alpha'))
})

test.each([['is gone'], ['lacks the item'], ['has no answer'], ['holds it']])(
  '[web-homework/R7-S14] A verdict answered 404 and a re-read where the homework %s',
  async (run) => {
    await openItems([A, B], {
      [`PUT ${write('a', 'verdict')}`]: () => problem(404, 'NOT_FOUND'),
    })
    change({
      [HOMEWORK]:
        run === 'is gone'
          ? () => problem(404, 'NOT_FOUND')
          : onReview(
              run === 'lacks the item'
                ? [B]
                : run === 'has no answer'
                  ? [unanswered('a', 'Alpha'), B]
                  : [A, B],
            ),
    })
    press('Mark correct: 1. Alpha')

    if (run === 'is gone') {
      await waitFor(() =>
        expect(alerts()).toEqual([en.homeworkReview.notFound]),
      )
      expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
      expect(document.activeElement).toBe(h1())
    } else if (run === 'holds it') {
      await waitFor(() => expect(alerts()).toEqual([en.errors.generic]))
      expect(within(section('1. Alpha')).getByRole('alert').textContent).toBe(
        en.errors.generic,
      )
    } else {
      await waitFor(() => expect(alerts()).toEqual([review.answerGone]))
      expect(document.activeElement).toBe(h1())
      expect(screen.queryByRole('button', { name: /Alpha/ })).toBeNull()
    }
    expect(writes()).toBe(1)
  },
)

test('[web-homework/R7-S14] A saved comment whose re-read fails is read again by "Try again"', async () => {
  await openItems([A], { [`PUT ${write('a', 'comment')}`]: noContent })
  draft('1. Alpha', 'Good.')
  change({ [HOMEWORK]: () => problem(500, 'INTERNAL_ERROR') })
  press('Save: 1. Alpha')
  await waitFor(() => expect(alerts()).toEqual([review.reloadFailed]))

  change({
    [HOMEWORK]: onReview([
      answered('a', 'Alpha', { comment: 'Good.', commentedAt: LATER }),
    ]),
  })
  press('Try again: 1. Alpha')
  await waitFor(() => expect(alerts()).toEqual([]))
  expect(calls(HOMEWORK)).toHaveLength(3)
  expect(writes()).toBe(1)
  expect(section('1. Alpha').textContent).toContain('Good.')
  expect(screen.queryByRole('textbox')).toBeNull()
})

test.each([
  ['the back link', true],
  ['a rail link', true],
  ['the title bar’s back button', false],
])(
  '[web-homework/R7-S15] Leaving by %s with an unsaved comment asks first',
  async (way, wide) => {
    await openItems([A], {}, { wide })
    // no typed text yet: a reload asks nothing
    expect(unloadPrevented()).toBe(false)
    draft('1. Alpha', 'Half a thought')
    expect(unloadPrevented()).toBe(true)
    const leave = () =>
      fireEvent.click(
        way === 'the back link'
          ? screen.getByRole('link', { name: 'Back: Homework' })
          : way === 'a rail link'
            ? screen.getByRole('link', { name: en.rail.courses })
            : screen.getByRole('button', { name: 'Back: Homework' }),
      )

    leave()
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('heading').textContent).toBe(
      en.items.discard.title,
    )
    expect(dialog.textContent).toContain(review.discardBody)
    fireEvent.click(
      within(dialog).getByRole('button', { name: en.items.discard.cancel }),
    )
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(where()).toBe(PATH)
    expect(field('1. Alpha').value).toBe('Half a thought')

    leave()
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: en.items.discard.confirm,
      }),
    )
    await waitFor(() => expect(where()).not.toBe(PATH))
    expect(where()).toBe(way === 'a rail link' ? '/teacher' : LIST)
  },
)

test('[web-homework/R7-S8] A re-read finds no homework, with a comment unsaved', async () => {
  await openItems([A, B], { [`PUT ${write('a', 'verdict')}`]: noContent })
  draft('2. Beta', 'Half a thought')
  change({ [HOMEWORK]: () => problem(404, 'NOT_FOUND') })
  press('Mark correct: 1. Alpha')

  await waitFor(() => expect(alerts()).toEqual([en.homeworkReview.notFound]))
  expect(h1().textContent).toBe('Homework')
  expect(document.activeElement).toBe(h1())
  expect(
    screen.getByRole('link', { name: 'Go to homework' }).getAttribute('href'),
  ).toBe(LIST)
  expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(main().textContent).not.toContain('Anna Smith')
  expect(unloadPrevented()).toBe(false)
  fireEvent.click(screen.getByRole('link', { name: 'Back: Homework' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitFor(() => expect(where()).toBe(LIST))
})
