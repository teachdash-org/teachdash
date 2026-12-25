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
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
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

// The teacher's page of one homework (web-homework R7, R8).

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
// The browser's Back.
let goBack: () => void = () => undefined

function Probe() {
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    go = (path, state) => void navigate(path, { state })
    goBack = () => void navigate(-1)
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
  // given the student's homework list, where the teacher follows the link "Week 1"
  backend({
    [LIST.slice(1)]: () =>
      Response.json([
        {
          id: 'h1',
          title: 'Week 1',
          dueDate: '2026-03-20',
          status: 'returned',
          itemCount: 2,
          createdAt: '2026-12-03T10:00:00Z',
        },
      ]),
  })
  open(named, { path: LIST })
  const link = await screen.findByRole('link', { name: 'Week 1' })
  // the list's own course read is not one of the page's
  await waitFor(() => expect(calls(COURSE)).toHaveLength(1))
  fetchMock.mockClear()
  fireEvent.click(link)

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
  // a returned homework marks nothing
  expect(screen.queryByRole('button', { name: /^(Done|Send back):/ })).toBe(
    null,
  )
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
      `${name}Lesson: GreetingsNot markedNot answeredDoneSend back`,
    )
  }
  expect(section('3. Hidden one').textContent).toContain(en.items.hidden.label)
  expect(section('3. Hidden one').textContent).toContain('A text')
  expect(screen.getAllByText(en.items.hidden.label)).toHaveLength(1)
  // every item keeps "Done" and "Send back"; the unanswered ones have no other control
  for (const name of h2s() as string[]) {
    expect(button(`Done: ${name}`)).toBeTruthy()
    expect(button(`Send back: ${name}`)).toBeTruthy()
  }
  for (const name of ['1. Open one', '2. Hidden unanswered']) {
    expect(within(section(name)).queryAllByRole('button')).toHaveLength(2)
  }
  for (const name of h2s().slice(2) as string[]) {
    expect(button(`Mark correct: ${name}`)).toBeTruthy()
    expect(button(`Mark not correct: ${name}`)).toBeTruthy()
    expect(button(`Add comment: ${name}`)).toBeTruthy()
  }
  for (const name of ['6. Other item', '7. Result throws']) {
    expect(section(name).textContent).toBe(
      `${name}Lesson: GreetingsNot markedWaiting for the teacher` +
        'Mark correctMark not correctAdd commentDoneSend back',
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
  // nor the answers, the item titles and the lesson titles
  for (const text of ['dog', 'cat']) {
    expect(screen.getByText(text).closest('main [lang]')).toBeNull()
  }
  const [titled] = screen.getAllByRole('heading', { level: 2 })
  expect(titled.textContent).toBe('1. Fill the gaps')
  expect(titled.querySelector('[lang]')).toBeNull()
  expect(titled.closest('main [lang]')).toBeNull()
  for (const node of screen.getAllByText('Greetings')) {
    expect(node.closest('main [lang]')).toBeNull()
  }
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
// The status line of the review of an answer; the mark's own stands after it.
const status = (name: string) =>
  within(section(name)).getAllByRole('status')[0].textContent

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

test.each([['is in its editor'], ['has moved on'], ['is on its "Done"']])(
  '[web-homework/R7-S13] A restarted answer is announced while the teacher %s',
  async (where) => {
    await openItems([A, B, C, D])
    draft('2. Beta', 'For B')
    draft('3. Gamma', 'For C')
    const reread = await markAlpha()
    const back = screen.getByRole('link', { name: 'Back: Homework' })
    const done = button('Done: 2. Beta')
    if (where === 'has moved on') back.focus()
    else if (where === 'is on its "Done"') done.focus()
    else field('2. Beta').focus()
    await reread.release(
      onReview([A, unanswered('b', 'Beta'), C, unanswered('d', 'Delta')])(),
    )

    await waitFor(() => expect(alerts()).toEqual([review.answerGone]))
    expect(section('2. Beta').textContent).toContain('Not answered')
    expect(section('4. Delta').textContent).toContain('Not answered')
    // only "Done" and "Send back" are left, the very buttons that were there
    expect(within(section('2. Beta')).queryAllByRole('button')).toHaveLength(2)
    expect(button('Done: 2. Beta')).toBe(done)
    expect(field('3. Gamma').value).toBe('For C')
    expect(document.activeElement).toBe(
      where === 'has moved on'
        ? back
        : where === 'is on its "Done"'
          ? done
          : h1(),
    )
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
      // at most "Done" and "Send back" are left for it
      expect(
        screen.queryByRole('button', { name: /^(Mark|Add comment).*Alpha/ }),
      ).toBeNull()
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

// The marks of the items (R8).

const stateOf = (itemId: string) => `${HOMEWORK}/items/${itemId}/state`
const putState = (itemId: string) => `PUT ${stateOf(itemId)}`
const badge = (name: string) =>
  section(name).querySelector('span[class*="badge"]')?.textContent
// The status line of the mark, the last one of an item.
const markStatus = (name: string) =>
  within(section(name)).getAllByRole('status').at(-1)!.textContent
const h2Of = (name: string) => screen.getByRole('heading', { level: 2, name })
const itemAlerts = (name: string) =>
  within(section(name))
    .queryAllByRole('alert')
    .map((node) => node.textContent)
const failing = () => problem(500, 'INTERNAL_ERROR')
const read =
  (items: unknown[], status = 'on review') =>
  () =>
    Response.json(homework({ status, items }))
const inState = <T extends object>(entry: T, state: string) => ({
  ...entry,
  state,
})
const RETURN = 'Send back to the student'
const closingAlone = (name: string) =>
  screen.queryByRole('button', { name }) as HTMLButtonElement | null
// Held: the button whose condition is met ignores presses and keeps focus; the other one stays
// natively disabled with its reason.
function expectHeld(held: boolean) {
  expect(button(RETURN).getAttribute('aria-disabled')).toBe(
    held ? 'true' : null,
  )
  expect(button(RETURN).hasAttribute('disabled')).toBe(false)
  expectDisabled('Complete', en.homeworkReview.needDone)
  expect(button('Complete').hasAttribute('aria-disabled')).toBe(false)
}
function expectDisabled(name: string, reason: string) {
  expect(button(name).hasAttribute('disabled')).toBe(true)
  const described = button(name).getAttribute('aria-describedby')!
  expect(document.getElementById(described)?.textContent).toBe(reason)
}
// Waits until the mark's write and re-read have ended.
const settled = (name: string) =>
  waitFor(() =>
    expect(button(`Done: ${name}`).getAttribute('aria-disabled')).toBeNull(),
  )

test.each([['new'], ['on review'], ['returned'], ['completed']])(
  '[web-homework/R8-S1] States, buttons and the note follow the status %s',
  async (homeworkStatus) => {
    backend({
      [HOMEWORK]: read(
        [A, inState(B, 'done'), inState(unanswered('c', 'Gamma'), 'redo')],
        homeworkStatus,
      ),
    })
    open()
    await h2('3. Gamma')
    const names = ['1. Alpha', '2. Beta', '3. Gamma']

    expect(names.map(badge)).toEqual(
      homeworkStatus === 'new'
        ? [undefined, undefined, undefined]
        : ['Not marked', 'Done', 'Sent back'],
    )
    if (homeworkStatus !== 'new') {
      const tone = (name: string) =>
        section(name).querySelector('span[class*="badge"]')!.className
      expect(tone('1. Alpha')).toContain('neutral')
      expect(tone('2. Beta')).toContain('success')
      expect(tone('3. Gamma')).toContain('neutral')
      // `todo` (a dashed circle) for not marked and sent back, `right` for done
      const [todo, right, redo] = names.map(
        (name) =>
          section(name).querySelector('span[class*="badge"] svg')!.innerHTML,
      )
      expect(redo).toBe(todo)
      expect(todo).toContain('stroke-dasharray')
      expect(right).not.toBe(todo)
      expect(right).toContain('M7 10.2l2 2 4-4.4')
    }

    const buttons = screen.queryAllByRole('button', {
      name: /^(Done|Send back):/,
    })
    expect(buttons.map((node) => node.getAttribute('aria-label'))).toEqual(
      homeworkStatus === 'on review'
        ? names.flatMap((name) => [`Done: ${name}`, `Send back: ${name}`])
        : [],
    )
    for (const node of buttons) {
      expect(node.hasAttribute('aria-pressed')).toBe(false)
      expect(node.className).toContain('secondary')
    }
    if (homeworkStatus === 'on review') {
      // after the answer and its controls
      expect(
        button('Add comment: 1. Alpha').compareDocumentPosition(
          button('Done: 1. Alpha'),
        ) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    }

    const review = homeworkStatus === 'on review'
    expect(closingAlone(RETURN) !== null).toBe(review)
    expect(closingAlone('Complete') !== null).toBe(review)
    expect(screen.queryByText(/^Items done:/) !== null).toBe(review)

    const notes: Record<string, string> = en.homeworkReview.note
    for (const [key, note] of Object.entries(notes)) {
      expect(screen.queryByText(note) !== null).toBe(key === homeworkStatus)
    }
  },
)

test('[web-homework/R8-S2] Marking an item, while pending and after', async () => {
  const put = gate()
  await openItems([A, B], { [putState('a')]: put.route })
  const reread = gate()
  change({ [HOMEWORK]: reread.route })

  press('Done: 1. Alpha')
  fireEvent.click(button('Done: 1. Alpha'))
  fireEvent.click(button('Send back: 1. Alpha'))
  const pending = () => {
    for (const name of ['Done: 1. Alpha', 'Send back: 1. Alpha']) {
      expect(button(name).getAttribute('aria-disabled')).toBe('true')
      expect(button(name).hasAttribute('disabled')).toBe(false)
      expect(button(name).hasAttribute('aria-busy')).toBe(false)
    }
    expect(button('Done: 1. Alpha').textContent).toBe('Done')
    expect(button('Send back: 1. Alpha').textContent).toBe('Send back')
    expect(document.activeElement).toBe(button('Done: 1. Alpha'))
    expect(markStatus('1. Alpha')).toBe('Saving…')
  }
  pending()
  expect(sent('PUT', stateOf('a'))).toEqual([{ state: 'done' }])

  // still pending until the re-read ends
  await put.release(noContent())
  await waitFor(() => expect(calls(HOMEWORK)).toHaveLength(2))
  pending()
  expect(badge('1. Alpha')).toBe('Not marked')

  await reread.release(read([inState(A, 'done'), B])())
  await waitFor(() => expect(markStatus('1. Alpha')).toBe('Saved.'))
  expect(badge('1. Alpha')).toBe('Done')
  expect(document.activeElement).toBe(button('Done: 1. Alpha'))
  expect(button('Done: 1. Alpha').getAttribute('aria-disabled')).toBeNull()
  expect(screen.queryByText(en.ui.loading)).toBeNull()
  expect(writes()).toBe(1)
})

test('[web-homework/R8-S2] A press of a state button removes the page alert', async () => {
  await openItems([A, B], {
    [POST_RETURN]: () => problem(409, 'HOMEWORK_ITEMS_ALL_DONE'),
    [putState('a')]: noContent,
  })
  await confirmIn('return')
  await waitFor(() =>
    expect(alerts()).toEqual([en.errors.HOMEWORK_ITEMS_ALL_DONE]),
  )

  press('Done: 1. Alpha')

  expect(alerts()).toEqual([])
  await settled('1. Alpha')
})

test('[web-homework/R8-S3] A state is changed and sent again', async () => {
  await openItems([inState(A, 'done')], { [putState('a')]: noContent })
  press('Done: 1. Alpha')
  await waitFor(() => expect(markStatus('1. Alpha')).toBe('Saved.'))

  change({ [HOMEWORK]: read([inState(A, 'redo')]) })
  press('Send back: 1. Alpha')
  await waitFor(() => expect(badge('1. Alpha')).toBe('Sent back'))

  expect(sent('PUT', stateOf('a'))).toEqual([
    { state: 'done' },
    { state: 'redo' },
  ])
  expect(screen.queryByRole('dialog')).toBeNull()
  // no control of the item takes the mark back
  expect(
    within(section('1. Alpha'))
      .getAllByRole('button')
      .map((node) => node.textContent),
  ).toEqual([
    'Mark correct',
    'Mark not correct',
    'Add comment',
    'Done',
    'Send back',
  ])
})

test.each([['newest first'], ['oldest first']])(
  '[web-homework/R8-S4] Items are independent and the newest read wins, %s',
  async (order) => {
    await openItems([A, B], {
      [putState('a')]: noContent,
      [putState('b')]: noContent,
    })
    draft('2. Beta', 'For B')
    const reads = [gate(), gate()]
    let next = 0
    change({ [HOMEWORK]: () => reads[next++].route() })

    press('Done: 1. Alpha')
    await waitFor(() => expect(calls(HOMEWORK)).toHaveLength(2))
    press('Send back: 2. Beta')
    await waitFor(() => expect(calls(HOMEWORK)).toHaveLength(3))

    const older = read([inState(A, 'done'), B])
    const newer = read([inState(A, 'done'), inState(B, 'redo')])
    const pending = () => {
      for (const name of ['Done: 1. Alpha', 'Done: 2. Beta']) {
        expect(button(name).getAttribute('aria-disabled')).toBe('true')
      }
    }
    if (order === 'newest first') {
      await reads[1].release(newer())
    } else {
      await reads[0].release(older())
      pending()
      expect(badge('1. Alpha')).toBe('Not marked')
      await reads[1].release(newer())
    }
    await settled('1. Alpha')
    await settled('2. Beta')
    if (order === 'newest first') await reads[0].release(older())

    expect(badge('1. Alpha')).toBe('Done')
    expect(badge('2. Beta')).toBe('Sent back')
    expect(field('2. Beta').value).toBe('For B')
  },
)

test.each([['stays'], ['has moved']])(
  '[web-homework/R8-S5] The homework is no longer on review, focus %s',
  async (focus) => {
    await openItems([A, B], {
      [putState('a')]: () => problem(409, 'HOMEWORK_NOT_ON_REVIEW'),
    })
    const reread = gate()
    change({ [HOMEWORK]: reread.route })
    press('Done: 1. Alpha')
    await waitFor(() => expect(calls(HOMEWORK)).toHaveLength(2))
    const back = screen.getByRole('link', { name: 'Back: Homework' })
    if (focus === 'has moved') back.focus()
    await reread.release(read([A, B], 'returned')())

    await waitFor(() =>
      expect(alerts()).toEqual(['This homework is no longer on review.']),
    )
    expect(itemAlerts('1. Alpha')).toEqual(alerts())
    expect(screen.queryByRole('button', { name: /^(Done|Send back):/ })).toBe(
      null,
    )
    expect(closingAlone(RETURN)).toBeNull()
    expect(closingAlone('Complete')).toBeNull()
    expect(screen.queryByText(/^Items done:/)).toBeNull()
    expect(document.activeElement).toBe(
      focus === 'has moved' ? back : h2Of('1. Alpha'),
    )
  },
)

test.each([
  ['the homework is gone', 'stays'],
  ['the item is gone', 'stays'],
  ['the item is gone', 'has moved'],
  ['the item is there', 'stays'],
])(
  '[web-homework/R8-S6] A state write that finds nothing: %s, focus %s',
  async (run, focus) => {
    await openItems([A, unanswered('b', 'Beta')], {
      [putState('a')]: () => problem(404, 'NOT_FOUND'),
    })
    const reread = gate()
    change({ [HOMEWORK]: reread.route })
    press('Send back: 1. Alpha')
    await waitFor(() => expect(calls(HOMEWORK)).toHaveLength(2))
    const back = screen.getByRole('link', { name: 'Back: Homework' })
    if (focus === 'has moved') back.focus()
    await reread.release(
      run === 'the homework is gone'
        ? problem(404, 'NOT_FOUND')
        : read(
            run === 'the item is gone'
              ? [unanswered('b', 'Beta')]
              : [A, unanswered('b', 'Beta')],
          )(),
    )

    if (run === 'the homework is gone') {
      await waitFor(() =>
        expect(alerts()).toEqual([en.homeworkReview.notFound]),
      )
      expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
      expect(document.activeElement).toBe(h1())
    } else if (run === 'the item is gone') {
      await waitFor(() =>
        expect(alerts()).toEqual([
          'This item is no longer in this homework. The page has been updated.',
        ]),
      )
      expect(h2s()).toEqual(['1. Beta'])
      expect(document.activeElement).toBe(focus === 'has moved' ? back : h1())
    } else {
      await waitFor(() => expect(alerts()).toEqual([en.errors.generic]))
      expect(itemAlerts('1. Alpha')).toEqual([en.errors.generic])
      expect(
        button('Send back: 1. Alpha').compareDocumentPosition(
          screen.getByRole('alert'),
        ) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    }
    expect(writes()).toBe(1)
  },
)

// An item removed by another row's read, not by a state write of its own, says nothing.
test('[web-homework/R8-S6] A removed item with the focus goes to the h1', async () => {
  await openItems([A, unanswered('b', 'Beta')])
  const reread = await markAlpha()
  button('Done: 2. Beta').focus()
  await reread.release(read([A])())
  await waitFor(() => expect(status('1. Alpha')).toBe(review.saved))

  expect(h2s()).toEqual(['1. Alpha'])
  expect(alerts()).toEqual([])
  expect(document.activeElement).toBe(h1())
})

test.each([
  [
    'saved',
    noContent,
    ['Your change is saved, but the homework could not be reloaded.'],
  ],
  [
    'refused',
    () => problem(409, 'HOMEWORK_NOT_ON_REVIEW'),
    [
      'This homework is no longer on review.',
      'The homework could not be reloaded.',
    ],
  ],
  [
    'not found',
    () => problem(404, 'NOT_FOUND'),
    ['The homework could not be reloaded.'],
  ],
] as [string, Route, string[]][])(
  '[web-homework/R8-S7] The homework cannot be read back after a mark is %s',
  async (run, answerOf, messages) => {
    await openItems([A, B], { [putState('a')]: answerOf })
    change({ [HOMEWORK]: failing })
    press('Done: 1. Alpha')
    await waitFor(() => expect(alerts()).toEqual(messages))
    expect(itemAlerts('1. Alpha')).toEqual(messages)
    if (run === 'not found') {
      expect(main().textContent!.toLowerCase()).not.toContain('saved')
    }
    expect(h2s()).toEqual(['1. Alpha', '2. Beta'])
    expectHeld(true)

    // "Try again" reads only, and keeps focus while pending
    const again = gate()
    change({ [HOMEWORK]: again.route })
    press('Try again: mark of 1. Alpha')
    const retry = button('Try again: mark of 1. Alpha')
    expect(retry.getAttribute('aria-disabled')).toBe('true')
    expect(retry.hasAttribute('disabled')).toBe(false)
    expect(document.activeElement).toBe(retry)
    fireEvent.click(retry)
    expect(calls(HOMEWORK)).toHaveLength(3)

    const items = [inState(A, 'done'), B]
    await again.release(
      read(items, run === 'refused' ? 'returned' : 'on review')(),
    )
    await waitFor(() => expect(badge('1. Alpha')).toBe('Done'))
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^Try again/ })).toBeNull(),
    )
    expect(writes()).toBe(1)
    if (run !== 'refused') expectHeld(false)
    // the button that had focus is gone: the item's heading takes it
    expect(document.activeElement).toBe(h2Of('1. Alpha'))
    expect(alerts()).toEqual(
      run === 'saved'
        ? []
        : run === 'refused'
          ? ['This homework is no longer on review.']
          : [en.errors.generic],
    )
  },
)

test('[web-homework/R8-S7] A newer read ends the reload alert with no press', async () => {
  await openItems([A, B], {
    [putState('a')]: noContent,
    [`PUT ${write('b', 'verdict')}`]: noContent,
  })
  change({ [HOMEWORK]: failing })
  press('Done: 1. Alpha')
  await waitFor(() => expect(alerts()).toHaveLength(1))
  expectHeld(true)

  change({ [HOMEWORK]: read([inState(A, 'done'), B]) })
  press('Mark correct: 2. Beta')
  await waitFor(() => expect(alerts()).toEqual([]))
  expect(badge('1. Alpha')).toBe('Done')
  expect(markStatus('1. Alpha')).toBe('Saved.')
  await waitFor(() => expectHeld(false))
  expect(sent('PUT', stateOf('a'))).toHaveLength(1)
  expect(document.activeElement).toBe(button('Mark correct: 2. Beta'))
})

test.each([
  ['403', () => problem(403, 'FORBIDDEN_OTHER')],
  ['500', failing],
  ['no response', () => Promise.reject(new TypeError('offline'))],
] as [string, Route][])(
  '[web-homework/R8-S8] A refused or failed state write: %s',
  async (_, answerOf) => {
    await openItems([A], { [putState('a')]: answerOf })
    press('Done: 1. Alpha')

    await waitFor(() => expect(alerts()).toEqual([en.errors.generic]))
    expect(itemAlerts('1. Alpha')).toEqual([en.errors.generic])
    expect(
      button('Send back: 1. Alpha').compareDocumentPosition(
        screen.getByRole('alert'),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(badge('1. Alpha')).toBe('Not marked')
    expect(calls(HOMEWORK)).toHaveLength(1)
    await settled('1. Alpha')
    expect(document.activeElement).toBe(button('Done: 1. Alpha'))

    const held = gate()
    change({ [putState('a')]: held.route })
    press('Done: 1. Alpha')
    expect(alerts()).toEqual([])
  },
)

test.each([['the write'], ['the re-read']])(
  '[web-homework/R8-S9] The session ends during %s',
  async (run) => {
    const signedOut = () => problem(401, 'UNAUTHENTICATED')
    await openItems([A], {
      [putState('a')]: run === 'the write' ? signedOut : noContent,
    })
    if (run === 'the re-read') change({ [HOMEWORK]: signedOut })
    press('Done: 1. Alpha')

    await heading(en.login.title)
    expect(where()).toBe('/login')
    expect(screen.queryByText(en.errors.generic)).toBeNull()
    expect(screen.queryByText(/could not be reloaded/)).toBeNull()
  },
)

test('[web-homework/R8-S9] The teacher leaves during a state write', async () => {
  const put = gate()
  backend({ [HOMEWORK]: read([A]), [putState('a')]: put.route })
  open(null, { path: '/profile' })
  await heading(en.profile.title)
  await act(async () => go(PATH, named))
  await h2('1. Alpha')

  press('Done: 1. Alpha')
  await act(async () => goBack())
  await heading(en.profile.title)
  const focused = document.activeElement
  const messages = () =>
    [...screen.queryAllByRole('status'), ...screen.queryAllByRole('alert')].map(
      (node) => node.textContent,
    )
  const before = messages()
  await put.release(problem(500, 'INTERNAL_ERROR'))

  expect(messages()).toEqual(before)
  expect(document.activeElement).toBe(focused)
})

test('[web-homework/R8-S10] The last open item is marked while focus moves to the closing button', async () => {
  const marked = [inState(A, 'done'), unanswered('b', 'Beta')]
  await openItems(marked, { [putState('b')]: noContent })
  const reread = gate()
  change({ [HOMEWORK]: reread.route })
  press('Done: 2. Beta')
  await waitFor(() => expect(calls(HOMEWORK)).toHaveLength(2))
  button(RETURN).focus()
  expect(document.activeElement).toBe(button(RETURN))

  await reread.release(read([marked[0], inState(marked[1], 'done')])())

  await waitFor(() => expectDisabled(RETURN, en.homeworkReview.needOpen))
  expect(document.activeElement).toBe(h1())
})

test.each([
  ['on the "Done" of an unanswered item'],
  ['on "Send back to the student"'],
  ['on the back link'],
])(
  '[web-homework/R8-S10] A re-read brings returned while focus is %s',
  async (run) => {
    await openItems([A, unanswered('b', 'Beta')])
    const reread = await markAlpha()
    const focused =
      run === 'on the back link'
        ? screen.getByRole('link', { name: 'Back: Homework' })
        : run === 'on "Send back to the student"'
          ? button(RETURN)
          : button('Done: 2. Beta')
    focused.focus()
    await reread.release(read([A, unanswered('b', 'Beta')], 'returned')())
    await waitFor(() => expect(status('1. Alpha')).toBe(review.saved))

    expect(screen.queryByRole('button', { name: /^Done:/ })).toBeNull()
    expect(closingAlone(RETURN)).toBeNull()
    expect(document.activeElement).toBe(
      run === 'on the back link'
        ? focused
        : run === 'on "Send back to the student"'
          ? h1()
          : h2Of('2. Beta'),
    )
  },
)

test.each([
  ['one item done', ['done', 'todo', 'redo'], '1 of 3'],
  ['every item done', ['done', 'done', 'done'], '3 of 3'],
  ['all but a hidden one done', ['done', 'done', 'todo'], '2 of 3'],
])(
  '[web-homework/R9-S1] The closing block says what is missing, %s',
  async (_, states, progress) => {
    const items = [A, B, answered('c', 'Gamma', { teacherOnly: true })]
    await openItems(items.map((entry, index) => inState(entry, states[index])))

    const counted = screen.getByText(`Items done: ${progress}`)
    const sendBack = button(RETURN)
    const complete = button('Complete')
    const after = (first: Element, second: Element) =>
      first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING
    expect(after(button('Send back: 3. Gamma'), counted)).toBeTruthy()
    expect(after(counted, sendBack)).toBeTruthy()
    expect(after(sendBack, complete)).toBeTruthy()
    expect(sendBack.className).toContain('secondary')
    expect(complete.className).toContain('primary')

    const allDone = progress === '3 of 3'
    const [open, shut] = allDone ? [complete, sendBack] : [sendBack, complete]
    expectDisabled(
      shut.textContent!,
      allDone
        ? 'To send back, at least one item must not be done.'
        : 'To complete, mark every item done.',
    )
    expect(open.hasAttribute('disabled')).toBe(false)
    expect(open.hasAttribute('aria-disabled')).toBe(false)
    expect(open.hasAttribute('aria-describedby')).toBe(false)
  },
)

test('[web-homework/R9-S14] A state write holds the closing buttons until it is read back', async () => {
  const put = gate()
  await openItems([A, B], { [putState('a')]: put.route })
  const reread = gate()
  change({ [HOMEWORK]: reread.route })
  press('Done: 1. Alpha')

  const ignored = () => {
    expectHeld(true)
    press(RETURN)
    expect(document.activeElement).toBe(button(RETURN))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(writes()).toBe(1)
  }
  ignored()
  await put.release(noContent())
  await waitFor(() => expect(calls(HOMEWORK)).toHaveLength(2))
  ignored()

  await reread.release(read([inState(A, 'done'), B])())
  await waitFor(() => expectHeld(false))
})

test('[web-homework/R9-S14] The closing buttons stay held while a mark cannot be read back', async () => {
  await openItems([A, B], { [putState('a')]: noContent })
  change({ [HOMEWORK]: failing })
  press('Done: 1. Alpha')
  await waitFor(() => expect(alerts()).toHaveLength(1))
  await waitFor(() =>
    expect(button('Done: 1. Alpha').getAttribute('aria-disabled')).toBeNull(),
  )
  expectHeld(true)

  press(RETURN)
  expect(screen.queryByRole('dialog')).toBeNull()

  change({ [HOMEWORK]: read([inState(A, 'done'), B]) })
  press('Try again: mark of 1. Alpha')
  await waitFor(() => expectHeld(false))
  press(RETURN)
  expect(screen.getByRole('dialog')).toBeTruthy()
})

// Return and complete (R9).

const closingDialog = en.homeworkReview.dialog
const post = (action: 'return' | 'complete') => `${HOMEWORK}/${action}`
const POST_RETURN = `POST ${post('return')}`
const DONE = [inState(A, 'done'), inState(B, 'done')]
const dialog = () => screen.getByRole('dialog')
const noDialog = () => expect(screen.queryByRole('dialog')).toBeNull()
const inDialog = (name: string) =>
  within(dialog()).getByRole('button', { name }) as HTMLButtonElement
const commentField = () =>
  within(dialog()).getByRole('textbox', {
    name: closingDialog.field,
  }) as HTMLTextAreaElement
const type = (text: string) =>
  fireEvent.change(commentField(), { target: { value: text } })
const label = (closing: 'return' | 'complete') =>
  closing === 'return' ? RETURN : 'Complete'
// Opens the dialog, types and confirms.
async function confirmIn(closing: 'return' | 'complete', text = '') {
  press(label(closing))
  if (text) type(text)
  const confirm = inDialog(label(closing))
  confirm.focus()
  await act(async () => void fireEvent.click(confirm))
}
// The status line at the top: the first status of the page.
const topStatus = () => within(main()).getAllByRole('status')[0].textContent
const closed = () => waitFor(noDialog)
const onHeading = () => waitFor(() => expect(document.activeElement).toBe(h1()))
const sentBack = 'Homework sent back to the student.'
const noAnswer = () => Promise.reject(new TypeError('Failed to fetch'))
const stateButtons = () =>
  screen.queryAllByRole('button', { name: /^(Done|Send back):/ })
const expectLocked = () => {
  expect(stateButtons()).toHaveLength(4)
  for (const node of stateButtons()) {
    expect(node.getAttribute('aria-disabled')).toBe('true')
    expect(node.hasAttribute('disabled')).toBe(false)
  }
}
// The verdict write of the first item, whose re-read is what `change` set.
async function markAnswer() {
  change({ [`PUT ${write('a', 'verdict')}`]: noContent })
  await act(async () => press('Mark correct: 1. Alpha'))
}

test.each([
  ['with neither', false],
  ['with an earlier comment and an unsaved one', true],
])('[web-homework/R9-S2] The return dialog, %s', async (_, more) => {
  backend({
    [HOMEWORK]: () =>
      Response.json(
        homework({
          status: 'on review',
          reviewComment: more ? 'Fix two' : null,
          items: [A, B, inState(C, 'done')],
        }),
      ),
  })
  open()
  await h2('3. Gamma')
  if (more) draft('1. Alpha', 'Typed')

  press(RETURN)

  expect(dialog().querySelector('h2')!.textContent).toBe(
    'Send the homework back?',
  )
  expect(
    within(dialog()).getByText(
      'Items to redo: 2. The student can change those answers and send the homework again.',
    ),
  ).toBeTruthy()
  expect(commentField().hasAttribute('maxlength')).toBe(false)
  expect(within(dialog()).getByText('0 of 2,000')).toBeTruthy()
  expect(document.activeElement).toBe(commentField())
  expect(
    inDialog('Keep reviewing').compareDocumentPosition(inDialog(RETURN)) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  for (const line of [closingDialog.replaces, closingDialog.unsaved]) {
    expect(within(dialog()).queryByText(line) !== null).toBe(more)
  }
  expect(writes()).toBe(0)
})

test.each([
  ['with neither', false],
  ['with an earlier comment and an unsaved one', true],
])('[web-homework/R9-S3] The complete dialog, %s', async (_, more) => {
  backend({
    [HOMEWORK]: () =>
      Response.json(
        homework({
          status: 'on review',
          reviewComment: more ? 'Fix two' : null,
          items: DONE,
        }),
      ),
  })
  open()
  await h2('2. Beta')
  if (more) draft('1. Alpha', 'Typed')

  press('Complete')

  expect(dialog().querySelector('h2')!.textContent).toBe(
    'Complete the homework?',
  )
  expect(
    within(dialog()).getByText(
      'The student can no longer send this homework. This cannot be undone.',
    ),
  ).toBeTruthy()
  expect(within(dialog()).getByText('0 of 2,000')).toBeTruthy()
  expect(document.activeElement).toBe(commentField())
  const confirm = inDialog('Complete')
  expect(confirm.className).toContain('primary')
  expect(confirm.className).not.toContain('danger')
  expect(
    inDialog('Keep reviewing').compareDocumentPosition(confirm) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  for (const line of [closingDialog.replaces, closingDialog.unsaved]) {
    expect(within(dialog()).queryByText(line) !== null).toBe(more)
  }
  expect(writes()).toBe(0)
})

test.each([
  ['return', '', {}],
  ['return', '   ', {}],
  ['return', ' First line\nsecond', { comment: ' First line\nsecond' }],
  ['complete', '', {}],
  ['complete', 'Well done', { comment: 'Well done' }],
] as const)(
  '[web-homework/R9-S4] Sending a %s with the comment %j',
  async (closing, text, body) => {
    const items = closing === 'return' ? [A, B] : DONE
    const target = closing === 'return' ? 'returned' : 'completed'
    await openItems(items, { [`POST ${post(closing)}`]: noContent })
    draft('2. Beta', 'Kept')
    change({
      [HOMEWORK]: () =>
        Response.json(
          homework({ status: target, reviewComment: 'As read', items }),
        ),
    })

    await confirmIn(closing, text)

    await closed()
    expect(sent('POST', post(closing))).toEqual([body])
    expect(topStatus()).toBe(
      closing === 'return' ? sentBack : 'Homework completed.',
    )
    expect(screen.getByText(en.homeworkReview.note[target])).toBeTruthy()
    expect(screen.getByText('As read')).toBeTruthy()
    expect(stateButtons()).toHaveLength(0)
    expect(closingAlone(RETURN)).toBeNull()
    expect(closingAlone('Complete')).toBeNull()
    await onHeading()
    expect(field('2. Beta').value).toBe('Kept')

    // the sent comment is gone: a later review starts with an empty field
    change({ [HOMEWORK]: read(items) })
    await markAnswer()
    await waitFor(() => expect(closingAlone(label(closing))).toBeTruthy())
    press(label(closing))
    expect(commentField().value).toBe('')
  },
)

test('[web-homework/R9-S4] A sent comment is not asked about on leaving', async () => {
  await openItems([A, B], { [POST_RETURN]: noContent })
  change({ [HOMEWORK]: read([A, B], 'returned') })
  await confirmIn('return', 'Sent')
  await closed()
  expect(unloadPrevented()).toBe(false)
})

test.each([
  ['return', 204, 'Sending back…'],
  ['complete', 502, 'Completing…'],
] as const)(
  '[web-homework/R9-S5] While a %s answered %i is sent, the dialog is locked',
  async (closing, answered, busy) => {
    const items = closing === 'return' ? [A, B] : DONE
    const target = closing === 'return' ? 'returned' : 'completed'
    const request = gate()
    await openItems(items, { [`POST ${post(closing)}`]: request.route })
    // a verdict re-read begun before the dialog
    const early = await markAlpha()
    press(label(closing))
    const confirm = inDialog(label(closing))
    fireEvent.click(confirm)

    const locked = () => {
      expect(confirm.getAttribute('aria-busy')).toBe('true')
      expect(confirm.disabled).toBe(true)
      // both labels share the button's cell, so it keeps its width
      expect(confirm.textContent).toContain(label(closing))
      expect(confirm.textContent).toContain(busy)
      expect(commentField().disabled).toBe(true)
      expect(inDialog('Keep reviewing').disabled).toBe(true)
      expect(inDialog(en.ui.closeDialog).disabled).toBe(true)
      fireEvent.click(confirm)
      fireEvent.click(inDialog(en.ui.closeDialog))
      const escape = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      })
      act(() => void document.body.dispatchEvent(escape))
      expect(escape.defaultPrevented).toBe(true)
      expect(sent('POST', post(closing))).toHaveLength(1)
      expect(screen.queryByText(sentBack)).toBeNull()
      expect(screen.queryByText('Homework completed.')).toBeNull()
    }
    locked()
    await early.release(read(items, 'returned')())
    // the closing block went with that read; the dialog stays
    expect(screen.queryByText(/^Items done:/)).toBeNull()
    locked()

    const late = gate()
    change({ [HOMEWORK]: late.route })
    await request.release(
      answered === 204 ? noContent() : problem(502, 'INTERNAL_ERROR'),
    )
    locked()
    await late.release(read(items, target)())
    await closed()
  },
)

test.each([
  ['TOO_LONG', 'x'.repeat(2001), 'Use at most 2,000 characters.', '2,001'],
  ['INVALID_FORMAT', 'a\u0007b', 'This value is not valid. Check it.', '3'],
])(
  '[web-homework/R9-S6] The backend refuses the comment with %s',
  async (code, text, message, length) => {
    await openItems([A, B], {
      [POST_RETURN]: () =>
        new Response(
          JSON.stringify({
            status: 400,
            code: 'VALIDATION_FAILED',
            errors: [{ field: 'comment', code }],
          }),
          {
            status: 400,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
    })

    await confirmIn('return', text)

    await waitFor(() => expect(document.activeElement).toBe(commentField()))
    expect(sent('POST', post('return'))).toEqual([{ comment: text }])
    expect(commentField().getAttribute('aria-invalid')).toBe('true')
    const described = commentField()
      .getAttribute('aria-describedby')!
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent)
    expect(described).toContain(message)
    expect(commentField().value).toBe(text)
    expect(within(dialog()).getByText(`${length} of 2,000`)).toBeTruthy()
    expect(calls(HOMEWORK)).toHaveLength(1)
  },
)

test.each([['Keep reviewing'], ['Escape'], ['the close button']])(
  '[web-homework/R9-S7] Closing with %s keeps the typed comment',
  async (way) => {
    await openItems([A, B], { [putState('a')]: noContent })
    change({ [putState('b')]: noContent })
    press(RETURN)
    type('Typed text')

    if (way === 'Escape') {
      fireEvent(dialog(), new Event('cancel', { cancelable: true }))
    } else {
      fireEvent.click(
        inDialog(way === 'Keep reviewing' ? way : en.ui.closeDialog),
      )
    }

    noDialog()
    expect(writes()).toBe(0)
    expect(document.activeElement).toBe(button(RETURN))
    press(RETURN)
    expect(commentField().value).toBe('Typed text')
    fireEvent.click(inDialog('Keep reviewing'))

    // the other dialog holds it too
    change({ [HOMEWORK]: read(DONE) })
    press('Done: 1. Alpha')
    await waitFor(() =>
      expect(button('Complete').hasAttribute('disabled')).toBe(false),
    )
    press('Complete')
    expect(commentField().value).toBe('Typed text')
    fireEvent.click(inDialog('Keep reviewing'))

    expect(unloadPrevented()).toBe(true)
    fireEvent.click(screen.getByRole('link', { name: 'Back: Homework' }))
    expect(inDialog(en.items.discard.confirm)).toBeTruthy()
    expect(where()).toBe(PATH)
  },
)

test.each([
  ['return', 'HOMEWORK_NOT_ON_REVIEW', 'returned'],
  ['return', 'HOMEWORK_ITEMS_ALL_DONE', 'on review'],
  ['complete', 'HOMEWORK_ITEMS_OPEN', 'on review'],
] as const)(
  '[web-homework/R9-S8] A %s refused with %s',
  async (closing, code, status) => {
    const before = closing === 'return' ? [A, B] : DONE
    // what the refusal's re-read finds: the other closing is now the one to use
    const after = closing === 'return' ? DONE : [A, B]
    const request = gate()
    await openItems(before, {
      [`POST ${post(closing)}`]: request.route,
      [putState('a')]: noContent,
    })
    await confirmIn(closing, 'Typed text')
    const reread = gate()
    change({ [HOMEWORK]: reread.route })
    await request.release(problem(409, code))
    expect(dialog()).toBeTruthy()

    await reread.release(read(after, status)())

    await closed()
    await onHeading()
    expect(alerts()).toEqual([en.errors[code]])

    if (code === 'HOMEWORK_NOT_ON_REVIEW') {
      expect(unloadPrevented()).toBe(false)
      change({ [HOMEWORK]: read(before) })
      await markAnswer()
      await waitFor(() => expect(closingAlone(RETURN)).toBeTruthy())
      press(RETURN)
      expect(commentField().value).toBe('Typed text')
      return
    }
    const other = closing === 'return' ? 'complete' : 'return'
    press(label(other))
    expect(commentField().value).toBe('Typed text')
    expect(alerts()).toEqual([])
    fireEvent.click(inDialog('Keep reviewing'))
  },
)

test('[web-homework/R9-S8] A mark or a success removes the refusal, which is shown again', async () => {
  const refused = () => problem(409, 'HOMEWORK_ITEMS_ALL_DONE')
  await openItems([A, B], {
    [POST_RETURN]: refused,
    [putState('a')]: noContent,
  })
  const alertNode = () => screen.getByRole('alert')
  await confirmIn('return')
  await waitFor(() => expect(alerts()).toHaveLength(1))
  const first = alertNode()

  // the same refusal again is a new alert, so it is announced again
  await confirmIn('return')
  await closed()
  await waitFor(() => expect(alerts()).toHaveLength(1))
  expect(alertNode()).not.toBe(first)

  press('Done: 1. Alpha')
  expect(alerts()).toEqual([])
  await settled('1. Alpha')

  await confirmIn('return')
  await waitFor(() => expect(alerts()).toHaveLength(1))
  change({ [POST_RETURN]: noContent, [HOMEWORK]: read([A, B], 'returned') })
  await confirmIn('return')
  await closed()
  expect(alerts()).toEqual([])
  expect(topStatus()).toBe(sentBack)
})

const unanswering: [string, Route][] = [
  ['no response', noAnswer],
  ['502', () => problem(502, 'INTERNAL_ERROR')],
]

describe.each(unanswering)('after %s', (_, route) => {
  test.each(['return', 'complete'] as const)(
    '[web-homework/R9-S9] A %s that was done ends as success',
    async (closing) => {
      const items = closing === 'return' ? [A, B] : DONE
      await openItems(items, { [`POST ${post(closing)}`]: route })
      change({
        [HOMEWORK]: read(
          items,
          closing === 'return' ? 'returned' : 'completed',
        ),
      })
      await confirmIn(closing, 'Typed text')
      await closed()
      expect(topStatus()).toBe(
        closing === 'return' ? sentBack : 'Homework completed.',
      )
      await onHeading()
      expect(unloadPrevented()).toBe(false)
    },
  )

  test.each([
    ['return', 'on review', closingDialog.returnFailed],
    ['complete', 'on review', closingDialog.completeFailed],
    ['return', 'unreadable', closingDialog.returnUnknown],
    ['complete', 'unreadable', closingDialog.completeUnknown],
  ] as const)(
    '[web-homework/R9-S9] A %s with the homework %s stays in the dialog',
    async (closing, found, message) => {
      const items = closing === 'return' ? [A, B] : DONE
      await openItems(items, { [`POST ${post(closing)}`]: route })
      if (found === 'unreadable') change({ [HOMEWORK]: failing })

      await confirmIn(closing, 'Typed text')

      await waitFor(() =>
        expect(within(dialog()).getByRole('alert').textContent).toBe(message),
      )
      expect(calls(HOMEWORK)).toHaveLength(2)
      expect(commentField().value).toBe('Typed text')
      expect(document.activeElement).toBe(inDialog(label(closing)))
      expect(screen.queryByText(sentBack)).toBeNull()
      expect(screen.queryByText('Homework completed.')).toBeNull()
    },
  )

  test('[web-homework/R9-S9] Another status ends as not on review', async () => {
    await openItems([A, B], { [POST_RETURN]: route })
    change({ [HOMEWORK]: read([A, B], 'completed') })
    await confirmIn('return', 'Typed text')
    await closed()
    await onHeading()
    expect(alerts()).toEqual([en.errors.HOMEWORK_NOT_ON_REVIEW])
  })
})

test('[web-homework/R9-S10] Another failure stays in the dialog', async () => {
  await openItems([A, B], {
    [POST_RETURN]: () => problem(403, 'FORBIDDEN'),
  })
  await confirmIn('return', 'Typed text')
  await waitFor(() =>
    expect(within(dialog()).getByRole('alert').textContent).toBe(
      en.errors.FORBIDDEN,
    ),
  )
  expect(commentField().value).toBe('Typed text')
  expect(document.activeElement).toBe(inDialog(RETURN))
  expect(calls(HOMEWORK)).toHaveLength(1)
})

test('[web-homework/R9-S11] A 404 of a homework that is gone shows not found', async () => {
  const gone = () => problem(404, 'NOT_FOUND')
  await openItems([A, B], { [POST_RETURN]: gone })
  change({ [HOMEWORK]: gone })
  await confirmIn('return', 'Typed text')
  await closed()
  expect(alerts()).toEqual([en.homeworkReview.notFound])
  await onHeading()
  expect(unloadPrevented()).toBe(false)
})

test('[web-homework/R9-S11] A 404 of a homework on review stays in the dialog', async () => {
  await openItems([A, B], {
    [POST_RETURN]: () => problem(404, 'NOT_FOUND'),
  })
  await confirmIn('return', 'Typed text')
  await waitFor(() =>
    expect(within(dialog()).getByRole('alert').textContent).toBe(
      en.errors.NOT_FOUND,
    ),
  )
  expect(calls(HOMEWORK)).toHaveLength(2)
  expect(commentField().value).toBe('Typed text')
  expect(document.activeElement).toBe(inDialog(RETURN))
})

test('[web-homework/R9-S11] A 404 that cannot be read back holds the page', async () => {
  await openItems([A, B], {
    [POST_RETURN]: () => problem(404, 'NOT_FOUND'),
  })
  change({ [HOMEWORK]: failing })
  await confirmIn('return', 'Typed text')
  await closed()
  await onHeading()
  expect(alerts()).toEqual(['The homework could not be reloaded.'])
  expect(button(en.ui.tryAgain)).toBeTruthy()
  expectLocked()
  expectHeld(true)
  expect(screen.queryByText(sentBack)).toBeNull()
  expect(topStatus()).toBe('')
})

const SAVED_UNREAD =
  'Your change is saved, but the homework could not be reloaded.'

async function sentUnread() {
  await openItems([A, B], { [POST_RETURN]: noContent })
  change({ [HOMEWORK]: failing })
  const opener = button(RETURN)
  press(RETURN)
  fireEvent.click(inDialog(RETURN))
  await closed()
  return opener
}

test('[web-homework/R9-S12] Sent but not read back: held until "Try again"', async () => {
  const opener = await sentUnread()

  expect(document.activeElement).toBe(opener)
  expect(alerts()).toEqual([SAVED_UNREAD])
  const retry = button('Try again: homework')
  expect(retry.textContent).toBe(en.ui.tryAgain)
  expectLocked()
  await act(async () => press('Done: 1. Alpha'))
  expectHeld(true)
  press(RETURN)
  noDialog()
  expect(writes()).toBe(1)
  // verdict and comment still work
  for (const name of ['Mark correct: 1. Alpha', 'Add comment: 1. Alpha']) {
    expect(button(name).hasAttribute('aria-disabled')).toBe(false)
  }

  const reread = gate()
  change({ [HOMEWORK]: reread.route })
  press('Try again: homework')
  expect(retry.getAttribute('aria-disabled')).toBe('true')
  await reread.release(read([A, B], 'returned')())

  await waitFor(() => expect(alerts()).toEqual([]))
  expect(topStatus()).toBe(sentBack)
  expect(screen.getByText(en.homeworkReview.note.returned)).toBeTruthy()
  expect(writes()).toBe(1)
  await onHeading()
})

test('[web-homework/R9-S12] A verdict’s read ends the hold', async () => {
  await sentUnread()
  change({ [HOMEWORK]: read([A, B], 'returned') })
  const add = button('Add comment: 2. Beta')

  await markAnswer()

  await waitFor(() => expect(topStatus()).toBe(sentBack))
  expect(alerts()).toEqual([])
  // the opener, which had focus, was left for the verdict button: nothing moves
  expect(document.activeElement).toBe(button('Mark correct: 1. Alpha'))
  expect(add.isConnected).toBe(true)
})

test('[web-homework/R9-S12] The success line wins when the read that ends the hold removes an answer', async () => {
  await openItems([A, B], { [POST_RETURN]: noContent })
  draft('1. Alpha', 'Typed')
  change({ [HOMEWORK]: failing })
  press(RETURN)
  fireEvent.click(inDialog(RETURN))
  await closed()
  change({ [HOMEWORK]: read([unanswered('a', 'Alpha'), B], 'returned') })

  await act(async () => press('Try again: homework'))

  await waitFor(() => expect(topStatus()).toBe(sentBack))
  expect(alerts()).toEqual([])
  expect(screen.getByText(en.homeworkPage.state.notAnswered)).toBeTruthy()
  await onHeading()
})

test('[web-homework/R9-S17] The refusal stays when the read that ends the hold removes an answer', async () => {
  await openItems([A, B], {
    [POST_RETURN]: () => problem(409, 'HOMEWORK_ITEMS_ALL_DONE'),
  })
  draft('1. Alpha', 'Typed')
  change({ [HOMEWORK]: failing })
  press(RETURN)
  fireEvent.click(inDialog(RETURN))
  await closed()
  change({ [HOMEWORK]: read([unanswered('a', 'Alpha'), B]) })

  await act(async () =>
    fireEvent.click(
      screen.getByRole('button', { name: en.ui.tryAgain, exact: true }),
    ),
  )

  await waitFor(() =>
    expect(alerts()).toEqual([en.errors.HOMEWORK_ITEMS_ALL_DONE]),
  )
  expect(screen.getByText(en.homeworkPage.state.notAnswered)).toBeTruthy()
  await onHeading()
})

test.each([['the request'], ['the re-read']])(
  '[web-homework/R9-S13] The session ends on %s',
  async (where401) => {
    const ended = () => problem(401, 'UNAUTHENTICATED')
    await openItems([A, B], {
      [POST_RETURN]: where401 === 'the request' ? ended : noContent,
    })
    change({ [HOMEWORK]: ended })
    await confirmIn('return', 'Typed text')
    await heading(en.login.title)
    noDialog()
  },
)

test.each([['verdict'], ['comment']])(
  '[web-homework/R9-S14] A pending %s does not hold the closing buttons',
  async (what) => {
    const pending = gate()
    await openItems([A, B], {
      [`PUT ${write('a', what as 'verdict' | 'comment')}`]: pending.route,
    })
    if (what === 'verdict') {
      press('Mark correct: 1. Alpha')
    } else {
      draft('1. Alpha', 'Typed')
      press('Save: 1. Alpha')
    }
    expect(button(RETURN).hasAttribute('aria-disabled')).toBe(false)
    press(RETURN)
    expect(dialog()).toBeTruthy()
  },
)

test('[web-homework/R9-S15] Leaving while a return is pending', async () => {
  const request = gate()
  backend({ [HOMEWORK]: read([A]), [POST_RETURN]: request.route })
  open(null, { path: '/profile' })
  await heading(en.profile.title)
  await act(async () => go(PATH, named))
  await h2('1. Alpha')
  await confirmIn('return')

  await act(async () => goBack())
  await heading(en.profile.title)
  const focused = document.activeElement
  const messages = () =>
    [...screen.queryAllByRole('status'), ...screen.queryAllByRole('alert')].map(
      (node) => node.textContent,
    )
  const before = messages()
  await request.release(noContent())

  noDialog()
  expect(messages()).toEqual(before)
  expect(document.activeElement).toBe(focused)
  expect(calls(HOMEWORK)).toHaveLength(1)
})

test.each([
  ['return', 'HOMEWORK_NOT_ON_REVIEW'],
  ['return', 'HOMEWORK_ITEMS_ALL_DONE'],
  ['complete', 'HOMEWORK_ITEMS_OPEN'],
] as const)(
  '[web-homework/R9-S17] A %s refused with %s that cannot be read back',
  async (closing, code) => {
    const items = closing === 'return' ? [A, B] : DONE
    await openItems(items, {
      [`POST ${post(closing)}`]: () => problem(409, code),
    })
    change({ [HOMEWORK]: failing })

    await confirmIn(closing, 'Typed text')

    await closed()
    await onHeading()
    expect(alerts()).toEqual([
      en.errors[code],
      'The homework could not be reloaded.',
    ])
    expectLocked()
    const other = closing === 'return' ? 'Complete' : RETURN
    expect(button(label(closing)).getAttribute('aria-disabled')).toBe('true')
    expect(button(other).hasAttribute('disabled')).toBe(true)
    expect(button(other).hasAttribute('aria-disabled')).toBe(false)
    press(label(closing))
    noDialog()
    expect(button('Mark correct: 1. Alpha').hasAttribute('aria-disabled')).toBe(
      false,
    )

    change({ [HOMEWORK]: read(items, 'returned') })
    press(en.ui.tryAgain)

    await waitFor(() => expect(alerts()).toEqual([en.errors[code]]))
    expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
    expect(screen.getByText(en.homeworkReview.note.returned)).toBeTruthy()
    expect(writes()).toBe(1)
    await onHeading()
  },
)

// web-homework R10-S1: the same page and states in Russian. The data is Cyrillic too, so that
// any Latin letter in the page or a dialog is UI text left in English.
const RU_TITLE = 'Неделя 1'
const ruAnswered = (
  itemId: string,
  title: string,
  extra: Record<string, unknown> = {},
) => ({
  ...answered(itemId, title, { answer: 'Мой ответ', ...extra }),
  lessonTitle: 'Приветствия',
})
const ruItems = [
  ruAnswered('a', 'Альфа'),
  inState(ruAnswered('b', 'Бета'), 'done'),
  inState({ ...unanswered('c', 'Гамма'), lessonTitle: 'Приветствия' }, 'redo'),
]
const ruHomework =
  (extra: Record<string, unknown> = {}) =>
  () =>
    Response.json(
      homework({
        title: RU_TITLE,
        instruction: 'Сделайте всё',
        reviewComment: 'Исправьте два ответа',
        status: 'on review',
        items: ruItems,
        ...extra,
      }),
    )
const noLatin = (node: HTMLElement) =>
  expect(node.textContent).not.toMatch(/[A-Za-z]/)
const inMain = (text: string) =>
  expect(within(main()).getAllByText(text).length).toBeGreaterThan(0)

async function openRu(
  extra: Record<string, unknown> = {},
  own: Record<string, Route> = {},
) {
  await setUiLanguage('ru')
  backend({
    [HOMEWORK]: ruHomework(extra),
    [COURSE]: () =>
      Response.json(
        course({ title: 'Литература 9 класс', targetLanguage: null }),
      ),
    ...own,
  })
  open({ studentName: 'Анна Иванова', userId: '1' })
  await screen.findByRole('heading', { level: 2, name: '1. Альфа' })
}

async function ruConfirm(opener: string, text = '') {
  press(opener)
  if (text) {
    fireEvent.change(
      within(dialog()).getByRole('textbox', {
        name: 'Комментарий для ученика (необязательно)',
      }),
      { target: { value: text } },
    )
  }
  const confirm = inDialog(opener)
  confirm.focus()
  await act(async () => void fireEvent.click(confirm))
}

test('[web-homework/R10-S1] The page reads in Russian while loading, failed and not found', async () => {
  await setUiLanguage('ru')
  const first = gate()
  backend({ [HOMEWORK]: first.route })
  open({ studentName: 'Анна Иванова', userId: '1' })

  await heading('Задание')
  inMain('Загрузка…')
  expect(screen.getByRole('link', { name: 'Назад: Задания' })).toBeTruthy()

  await first.release(failing())
  await screen.findByText('Не удалось загрузить задание.')
  change({ [HOMEWORK]: () => problem(404, 'NOT_FOUND') })
  await act(async () => press('Повторить попытку'))

  await screen.findByText(
    'Это задание недоступно. Возможно, его удалили или ученика открепили.',
  )
  expect(screen.getByRole('link', { name: 'К заданиям' })).toBeTruthy()
  noLatin(main())
})

test.each([
  ['new', 'Ученик ещё не отправил это задание.', '2026-03-18T10:00:00Z'],
  [
    'returned',
    'Задание возвращено ученику. Отмечать элементы можно после повторной отправки.',
    null,
  ],
  [
    'completed',
    'Задание выполнено. Здесь текущие ответы ученика, они могут отличаться от проверенных вами.',
    '2026-03-18T10:00:00Z',
  ],
])(
  '[web-homework/R10-S1] The note and the overall comment of a %s homework read in Russian',
  async (status, note, commentedAt) => {
    await openRu({
      status,
      title: status === 'returned' ? null : RU_TITLE,
      reviewCommentAt: commentedAt,
    })

    inMain(note)
    inMain('Ученик: Анна Иванова')
    if (commentedAt) {
      expect(main().textContent).toContain('Общий комментарий от 18 марта')
    } else {
      inMain('Общий комментарий')
    }
    if (status === 'returned') {
      expect(h1().textContent).toContain('Задание от 3 декабря')
    }
    noLatin(main())
  },
)

test('[web-homework/R10-S1] The page on review and a mark read in Russian', async () => {
  const put = gate()
  await openRu({}, { [putState('a')]: put.route })

  expect(section('1. Альфа').textContent).toContain('Урок: Приветствия')
  inMain('Нет ответа')
  expect(['1. Альфа', '2. Бета', '3. Гамма'].map(badge)).toEqual([
    'Не отмечено',
    'Принято',
    'На доработку',
  ])
  expect(button('Принять: 1. Альфа').textContent).toBe('Принять')
  expect(button('Вернуть на доработку: 1. Альфа').textContent).toBe(
    'Вернуть на доработку',
  )
  inMain('Принято элементов: 1 из 3')
  expectDisabled('Завершить', 'Чтобы завершить, примите все элементы.')
  expect(button('Вернуть ученику')).toBeTruthy()

  press('Принять: 1. Альфа')
  expect(markStatus('1. Альфа')).toBe('Сохранение…')
  await put.release(noContent())
  await waitFor(() => expect(markStatus('1. Альфа')).toBe('Сохранено.'))
  noLatin(main())

  cleanup()
  await openRu({ items: ruItems.slice(0, 2).map((e) => inState(e, 'done')) })
  inMain('Принято элементов: 2 из 2')
  expectDisabled(
    'Вернуть ученику',
    'Чтобы вернуть, хотя бы один элемент не должен быть принят.',
  )
  noLatin(main())
})

test.each([
  [
    'return',
    'Вернуть задание?',
    'Элементов на доработку: 2. Ученик сможет изменить эти ответы и отправить задание снова.',
    'Вернуть ученику',
    'Возврат…',
    'returned',
    'Задание возвращено ученику.',
  ],
  [
    'complete',
    'Завершить задание?',
    'Ученик больше не сможет отправить это задание. Отменить это нельзя.',
    'Завершить',
    'Завершение…',
    'completed',
    'Задание выполнено.',
  ],
])(
  '[web-homework/R10-S1] The %s dialog and its success read in Russian',
  async (closing, title, body, opener, busy, after, success) => {
    const items =
      closing === 'return' ? ruItems : ruItems.map((e) => inState(e, 'done'))
    const request = gate()
    await openRu(
      { items },
      { [`POST ${post(closing as 'return' | 'complete')}`]: request.route },
    )
    // an item comment typed and not saved
    press('Добавить комментарий: 1. Альфа')
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Комментарий: 1. Альфа' }),
      { target: { value: 'Черновик' } },
    )

    press(opener)
    const shown = dialog()
    for (const text of [
      title,
      'Прежний общий комментарий будет удалён, если не написать новый.',
      'Часть комментариев к элементам не сохранена. Ученик их не увидит.',
    ]) {
      expect(shown.textContent).toContain(text)
    }
    expect(shown.textContent).toContain(body)
    expect(
      within(shown).getByRole('textbox', {
        name: 'Комментарий для ученика (необязательно)',
      }),
    ).toBeTruthy()
    expect(inDialog('Продолжить проверку')).toBeTruthy()
    noLatin(shown)

    change({ [HOMEWORK]: ruHomework({ items, status: after }) })
    const confirm = inDialog(opener)
    confirm.focus()
    await act(async () => void fireEvent.click(confirm))
    expect(dialog().textContent).toContain(busy)
    await request.release(noContent())
    await closed()

    inMain(success)
    noLatin(main())
  },
)

test.each([
  ['return', 'on review', 'Не удалось вернуть задание. Попробуйте ещё раз.'],
  [
    'complete',
    'on review',
    'Не удалось завершить задание. Попробуйте ещё раз.',
  ],
  [
    'return',
    'unreadable',
    'Сервер не ответил. Возможно, задание уже возвращено. Повторить безопасно.',
  ],
  [
    'complete',
    'unreadable',
    'Сервер не ответил. Возможно, задание уже выполнено. Повторить безопасно.',
  ],
])(
  '[web-homework/R10-S1] An unanswered %s with the homework %s reads in Russian',
  async (closing, found, message) => {
    const items =
      closing === 'return' ? ruItems : ruItems.map((e) => inState(e, 'done'))
    await openRu(
      { items },
      { [`POST ${post(closing as 'return' | 'complete')}`]: noAnswer },
    )
    if (found === 'unreadable') change({ [HOMEWORK]: failing })

    await ruConfirm(closing === 'return' ? 'Вернуть ученику' : 'Завершить')

    await waitFor(() =>
      expect(within(dialog()).getByRole('alert').textContent).toBe(message),
    )
    noLatin(dialog())
  },
)

test.each([
  ['return', 'HOMEWORK_NOT_ON_REVIEW', 'Задание больше не на проверке.'],
  [
    'return',
    'HOMEWORK_ITEMS_ALL_DONE',
    'Все элементы приняты, поэтому вернуть задание нельзя.',
  ],
  [
    'complete',
    'HOMEWORK_ITEMS_OPEN',
    'Не все элементы приняты, поэтому завершить задание нельзя.',
  ],
])(
  '[web-homework/R10-S1] A %s refused with %s and not read back reads in Russian',
  async (closing, code, message) => {
    const items =
      closing === 'return' ? ruItems : ruItems.map((e) => inState(e, 'done'))
    await openRu(
      { items },
      {
        [`POST ${post(closing as 'return' | 'complete')}`]: () =>
          problem(409, code),
      },
    )
    change({ [HOMEWORK]: failing })

    await ruConfirm(closing === 'return' ? 'Вернуть ученику' : 'Завершить')
    await closed()

    expect(alerts()).toEqual([message, 'Не удалось обновить задание.'])
    expect(button('Повторить попытку')).toBeTruthy()
    noLatin(main())
  },
)

test('[web-homework/R10-S1] A mark that is not read back and a sent return read in Russian', async () => {
  await openRu({}, { [putState('a')]: noContent })
  change({ [HOMEWORK]: failing })
  await act(async () => press('Принять: 1. Альфа'))

  await waitFor(() =>
    expect(itemAlerts('1. Альфа')).toEqual([
      'Изменение сохранено, но обновить задание не удалось.',
    ]),
  )
  expect(button('Повторить попытку: отметка, 1. Альфа').textContent).toBe(
    'Повторить попытку',
  )
  noLatin(main())

  cleanup()
  await openRu({}, { [`POST ${post('return')}`]: noContent })
  change({ [HOMEWORK]: failing })
  await ruConfirm('Вернуть ученику')
  await closed()

  expect(alerts()).toEqual([
    'Изменение сохранено, но обновить задание не удалось.',
  ])
  expect(button('Повторить попытку: задание').textContent).toBe(
    'Повторить попытку',
  )
  noLatin(main())
})

test('[web-homework/R10-S1] A gone item reads in Russian', async () => {
  await openRu({}, { [putState('a')]: () => problem(404, 'NOT_FOUND') })
  change({ [HOMEWORK]: ruHomework({ items: ruItems.slice(1) }) })
  await act(async () => press('Принять: 1. Альфа'))

  await waitFor(() =>
    expect(alerts()).toEqual([
      'Этого элемента больше нет в задании. Страница обновлена.',
    ]),
  )
  noLatin(main())
})
