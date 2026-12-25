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

function backend(routes: Record<string, Route> = {}, role = 'TEACHER') {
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
    ...routes,
  }
  fetchMock.mockImplementation((url: string) => {
    const handler = all[String(url).replace('/api/', '').split('?')[0]]
    return Promise.resolve(handler ? handler() : problem(500, 'INTERNAL_ERROR'))
  })
}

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
  for (const name of ['6. Other item', '7. Result throws']) {
    expect(section(name).textContent).toBe(
      `${name}Lesson: GreetingsWaiting for the teacher`,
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
