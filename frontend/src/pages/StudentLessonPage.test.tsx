import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { useLayoutEffect } from 'react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest'
import { App } from '../App'
import { onCaughtError } from '../caughtError'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import {
  ITEM_TYPES,
  ItemTypesContext,
  type AnyItemTypeEntry,
} from '../items/registry'
import { theoryEntry } from '../items/theory/entry'
import { longDate } from '../test-dates'
import { attachPhoto, attachRecording, fakeMedia, MEDIA } from '../test-media'
import frameStyles from '../ui/AnswerFrame.module.css'
import { setWide } from '../test-viewport'
import { waitForFocus } from '../test-focus'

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
// jsdom has no scrollIntoView
Element.prototype.scrollIntoView = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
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

const failing = () => problem(500, 'INTERNAL_ERROR')

const theoryItem = {
  id: 'i1',
  type: 'theory',
  title: 'Hello',
  content: { text: 'Say **hello**.' },
}
const gapContent = (gaps: number) => ({
  segments: [
    { type: 'text', text: 'I have a ' },
    ...Array.from({ length: gaps }, () => ({ type: 'gap' })),
    { type: 'text', text: '.' },
  ],
})
const lessonBody = {
  id: '5',
  title: 'Greetings',
  parts: [
    {
      id: 'p1',
      title: 'Warm-up',
      items: [
        theoryItem,
        { id: 'i2', type: 'gap-fill', title: null, content: gapContent(1) },
      ],
    },
    {
      id: 'p2',
      title: 'Practice',
      items: [
        {
          id: 'i3',
          type: 'gap-fill',
          title: 'Colours',
          content: gapContent(2),
        },
      ],
    },
  ],
}
const lesson = () => Response.json(lessonBody)
const answers = () => Response.json([])
const courses = () =>
  Response.json([
    {
      id: '11',
      title: 'English B1',
      instructionLanguage: 'ru',
      targetLanguage: 'en',
    },
  ])

const LESSON = 'student/courses/11/lessons/5'
const ANSWERS = `${LESSON}/answers`
const COURSE_LINK = '/student/courses/11'

// Answers each API path; anything else is a 401 problem.
function backend(
  lessonHandler: Handler = lesson,
  routes: Record<string, Handler> = {},
  role = 'STUDENT',
) {
  const all: Record<string, Handler> = {
    me: () => user(role),
    languages: () => Response.json([{ code: 'en', content: false }]),
    'student/courses': courses,
    // the course page's progress request; nothing to show
    'student/courses/11/progress': () =>
      Response.json({
        lessons: [],
        total: {
          answerable: 0,
          correct: 0,
          wrong: 0,
          unchecked: 0,
          unanswered: 0,
        },
      }),
    [LESSON]: lessonHandler,
    [ANSWERS]: answers,
    ...routes,
  }
  fetchMock.mockImplementation((url: string) => {
    const handler = all[url.replace('/api/', '').split('?')[0]]
    return Promise.resolve(
      handler ? handler() : problem(401, 'UNAUTHENTICATED'),
    )
  })
}

function calls(path: string) {
  return fetchMock.mock.calls.filter(
    (call) => String(call[0]).split('?')[0] === `/api/${path}`,
  )
}

function Where() {
  const location = useLocation()
  return <p data-testid="where">{location.pathname}</p>
}

const fromLink = {
  pathname: `${COURSE_LINK}/lessons/5`,
  state: { title: 'Greetings', courseTitle: 'English B1', userId: '1' },
}

function open(
  entry: string | { pathname: string; state: unknown } = fromLink,
  { wide = true, types }: { wide?: boolean; types?: AnyItemTypeEntry[] } = {},
) {
  setWide(wide)
  const app = (
    <MemoryRouter initialEntries={[entry]}>
      <App />
      <Where />
    </MemoryRouter>
  )
  return render(
    types ? <ItemTypesContext value={types}>{app}</ItemTypesContext> : app,
    { onCaughtError },
  )
}

// A plain object is shown with JSON.stringify (String gives `[object Object]`); a value
// JSON cannot serialise (a cycle) falls back to String.
function stringify(value: object) {
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

// Everything a console spy was given, with the message and stack of an Error (JSON.stringify
// would show an Error as `{}`).
function consoleText(spy: { mock: { calls: unknown[][] } }) {
  return spy.mock.calls
    .flat()
    .map((arg) =>
      arg instanceof Error
        ? `${arg}${arg.message}${arg.stack}`
        : typeof arg === 'object' && arg !== null
          ? stringify(arg)
          : String(arg),
    )
    .join('\n')
}

const direct = `${COURSE_LINK}/lessons/5`
const h1 = (name: string) => screen.findByRole('heading', { level: 1, name })
const tryAgain = () =>
  screen.getByRole('button', { name: en.ui.tryAgain }) as HTMLButtonElement

test('[web-student-content/R3-S1] The lesson is shown in order through the registry views', async () => {
  // given
  backend()

  // when
  open()

  // then the h1 and the sections in the response's order
  await h1('Greetings')
  await screen.findByText('Warm-up')
  const headings = screen
    .getAllByRole('heading')
    .map((heading) => [heading.tagName, heading.textContent])
  expect(headings).toEqual([
    ['H1', 'Greetings'],
    ['H2', 'Warm-up'],
    ['H3', 'Hello'],
    ['H2', 'Practice'],
    ['H3', 'Colours'],
  ])

  // and the registry views: Markdown, one input, two inputs
  expect(screen.getByText('hello').tagName).toBe('STRONG')
  const inputs = screen.getAllByRole('textbox')
  expect(inputs.map((input) => input.getAttribute('aria-label'))).toEqual([
    'Gap 1',
    'Gap 1',
    'Gap 2',
  ])

  // and one request of each, no accepted answer on the page
  expect(calls(LESSON)).toHaveLength(1)
  expect(calls(ANSWERS)).toHaveLength(1)
  expect(calls('student/courses')).toHaveLength(1)
  expect(screen.queryByText(/acceptedAnswers/)).toBeNull()
})

test('[web-student-content/R3-S2] An untitled item, an empty part and an empty lesson', async () => {
  for (const language of ['en', 'ru'] as const) {
    // given a part with no item and an item with a null title
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)
    backend(() =>
      Response.json({
        id: '5',
        title: 'Greetings',
        parts: [
          { id: 'p1', title: 'Empty part', items: [] },
          {
            id: 'p2',
            title: 'Full part',
            items: [{ ...theoryItem, title: null }],
          },
        ],
      }),
    )

    // when
    const view = open()

    // then
    await screen.findByText(copy.studentLesson.partEmpty)
    expect(
      screen.getByRole('heading', { level: 2, name: 'Empty part' }),
    ).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull()
    view.unmount()
    fetchMock.mockReset()

    // and a lesson with no part
    backend(() => Response.json({ id: '5', title: 'Greetings', parts: [] }))
    open()
    await screen.findByText(copy.studentLesson.empty)
    expect(screen.queryByRole('list')).toBeNull()
    expect(within(screen.getByRole('main')).queryByRole('button')).toBeNull()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-student-content/R3-S3] An item of an unregistered type is a muted line', async () => {
  // given
  backend(() =>
    Response.json({
      id: '5',
      title: 'Greetings',
      parts: [
        {
          id: 'p1',
          title: 'Part',
          items: [
            { id: 'a', type: 'unregistered-type', title: 'Odd', content: {} },
            {
              id: 'b',
              type: 'theory',
              title: 'Plain',
              content: { text: 'Hi' },
            },
          ],
        },
      ],
    }),
  )

  // when
  open()

  // then the unregistered item has its title and the line, no button
  await screen.findByRole('heading', { level: 3, name: 'Odd' })
  expect(screen.getByText(en.studentLesson.unsupported)).toBeTruthy()
  expect(screen.queryByRole('button', { name: /check|send/i })).toBeNull()

  // and the item after it is shown as usual, through its View with no send button
  expect(screen.getByText('Hi')).toBeTruthy()
  expect(theoryEntry.AnswerResult).toBeUndefined()
  expect(screen.getAllByText(en.studentLesson.unsupported)).toHaveLength(1)
})

test('[web-student-content/R3-S4] A view that throws does not take the page down', async () => {
  // given a registry with a View that throws and the working theory entry
  const boom = 'a secret student text'
  const throwing = {
    ...theoryEntry,
    code: 'boom',
    View: () => {
      throw new Error('broken view')
    },
  } as AnyItemTypeEntry
  backend(() =>
    Response.json({
      id: '5',
      title: 'Greetings',
      parts: [
        {
          id: 'p1',
          title: 'Part',
          items: [
            { id: 'a', type: 'boom', title: 'Broken', content: { text: boom } },
            { id: 'b', type: 'theory', title: 'Fine', content: { text: 'Hi' } },
          ],
        },
      ],
    }),
  )
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {})

  // when
  open(fromLink, { types: [...ITEM_TYPES, throwing] })

  // then the broken item has its title and the line, the other is shown, h1 and back stay
  await screen.findByRole('heading', { level: 3, name: 'Broken' })
  expect(screen.getByText(en.studentLesson.unsupported)).toBeTruthy()
  expect(screen.getByText('Hi')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    'Greetings',
  )
  expect(
    screen.getByRole('link', {
      name: en.studentLesson.back.replace('{{course}}', 'English B1'),
    }),
  ).toBeTruthy()

  // and nothing of the item content is written to the console
  expect(consoleText(logged)).not.toContain(boom)
  logged.mockRestore()
})

test('[web-student-content/R3-S5] The content language is the course target language, else its instruction language', async () => {
  for (const [target, expected] of [
    ['en', 'en'],
    [null, 'ru'],
  ] as const) {
    // given
    backend(lesson, {
      'student/courses': () =>
        Response.json([
          {
            id: '11',
            title: 'English B1',
            instructionLanguage: 'ru',
            targetLanguage: target,
          },
        ]),
    })

    // when
    const view = open(direct)

    // then the content carries the course language, the page text the UI language
    await screen.findByText('Warm-up')
    await waitFor(() =>
      expect(screen.getAllByRole('textbox')[0].getAttribute('lang')).toBe(
        expected,
      ),
    )
    expect(
      screen.getByText('hello').closest('[lang]')!.getAttribute('lang'),
    ).toBe(expected)
    // and so does the gap-fill text, while its Check button stays in the UI language
    for (const text of screen.getAllByText(/I have a/)) {
      expect(text.closest('[lang]')!.getAttribute('lang')).toBe(expected)
    }
    expect(
      screen
        .getAllByRole('button', { name: en.studentLesson.check })[0]
        .closest('[lang]')
        ?.getAttribute('lang') ?? 'en',
    ).toBe('en')
    expect(
      screen.getByText('Warm-up').closest('[lang]')?.getAttribute('lang') ??
        'en',
    ).toBe('en')
    // and the course title and the languages come from one request
    expect(calls('student/courses')).toHaveLength(1)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-student-content/R3-S6] A slow or failing courses lookup never blocks the page', async () => {
  // given the lookup is held
  const held = pending()
  backend(lesson, { 'student/courses': () => held.promise })

  // when the page is opened directly
  open(direct)

  // then the lesson shows at once with the UI language and the fallback back label
  await screen.findByText('Warm-up')
  expect(screen.getAllByRole('textbox')[0].getAttribute('lang')).toBe('en')
  expect(
    screen.getByRole('link', {
      name: en.studentLesson.back.replace(
        '{{course}}',
        en.lessons.pageTitleFallback,
      ),
    }),
  ).toBeTruthy()

  // when the lookup answers the page updates
  held.finish(courses())
  await screen.findByRole('link', { name: 'Back: English B1' })
  await waitFor(() =>
    expect(screen.getAllByRole('textbox')[0].getAttribute('lang')).toBe('en'),
  )
  cleanup()
  fetchMock.mockReset()

  // and a failing lookup and one without the course add nothing and show no message;
  // a malformed entry fails the lookup, though the opened course is well formed
  const malformed = () =>
    Response.json([
      {
        id: '11',
        title: 'English B1',
        instructionLanguage: 'ru',
        targetLanguage: 'ru',
      },
      { id: '12' },
    ])
  for (const lookup of [failing, () => Response.json([]), malformed]) {
    backend(lesson, { 'student/courses': lookup })
    const view = open(direct)
    await screen.findByText('Warm-up')
    await waitFor(() => expect(calls('student/courses')).toHaveLength(1))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('link', { name: 'Back: Course' })).toBeTruthy()
    expect(screen.getAllByRole('textbox')[0].getAttribute('lang')).toBe('en')
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-student-content/R3-S7] The back link, the title bar and the title', async () => {
  // given the open from the link, wide
  backend()
  let view = open()

  // then a back link above the h1, no title-bar button, the h1 from the state at once
  await screen.findByText('Warm-up')
  const back = screen.getByRole('link', { name: 'Back: English B1' })
  expect(back.getAttribute('href')).toBe(COURSE_LINK)
  expect(
    back.compareDocumentPosition(screen.getByRole('heading', { level: 1 })) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(document.querySelector('[data-frame-back]')).toBeNull()
  expect(
    document.querySelector('[aria-current="page"]')?.textContent,
  ).toContain(en.rail.home)
  view.unmount()
  fetchMock.mockReset()

  // and narrow: the title bar's button and the parent line, no wide link
  backend()
  view = open(fromLink, { wide: false })
  await screen.findByText('Warm-up')
  expect(screen.queryByRole('link', { name: /^Back/ })).toBeNull()
  const button = document.querySelector<HTMLButtonElement>('[data-frame-back]')!
  expect(button.getAttribute('aria-label')).toBe('Back: English B1')
  expect(screen.getByText('English B1', { selector: 'p' })).toBeTruthy()
  fireEvent.click(button)
  await waitFor(() =>
    expect(screen.getByTestId('where').textContent).toBe(COURSE_LINK),
  )
  view.unmount()
  fetchMock.mockReset()

  // and opened directly: the h1 is "Lesson" while loading, then the response title
  const held = pending()
  backend(() => held.promise)
  open(direct)
  await h1(en.parts.pageTitleFallback)
  held.finish(lesson())
  await h1('Greetings')
  await screen.findByRole('link', { name: 'Back: English B1' })

  // and a state without a non-empty string title is ignored
  cleanup()
  fetchMock.mockReset()
  backend()
  open({ pathname: direct, state: { title: '', courseTitle: 5, userId: '1' } })
  await h1('Greetings')
  await screen.findByRole('link', { name: 'Back: English B1' })
})

test('[web-student-content/R3-S8] The page waits for the lesson and the answers', async () => {
  for (const held of ['lesson', 'answers'] as const) {
    // given one response held
    const wait = pending()
    backend(held === 'lesson' ? () => wait.promise : lesson, {
      [ANSWERS]: held === 'answers' ? () => wait.promise : answers,
    })

    // when
    const view = open()

    // then the title and the loading text, nothing else
    await h1('Greetings')
    await screen.findByText(en.ui.loading)
    await waitFor(() => expect(calls(ANSWERS)).toHaveLength(1))
    expect(screen.queryByText('Warm-up')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByText(en.studentLesson.empty)).toBeNull()
    expect(screen.queryByText(en.studentLesson.notFound)).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()

    // when both have answered
    wait.finish(held === 'lesson' ? lesson() : answers())

    // then the lesson shows
    await screen.findByText('Warm-up')
    expect(screen.queryByText(en.ui.loading)).toBeNull()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-student-content/R3-S9] A closed or unknown lesson is not available', async () => {
  for (const language of ['en', 'ru'] as const) {
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)
    for (const which of ['lesson', 'answers'] as const) {
      // given a 404 of one of the two requests
      backend(which === 'lesson' ? () => problem(404, 'NOT_FOUND') : lesson, {
        [ANSWERS]:
          which === 'answers' ? () => problem(404, 'NOT_FOUND') : answers,
      })

      // when, with a title in the state
      const view = open()

      // then
      const alert = await screen.findByRole('alert')
      expect(alert.textContent).toBe(copy.studentLesson.notFound)
      expect(
        screen.getByRole('heading', {
          level: 1,
          name: copy.parts.pageTitleFallback,
        }),
      ).toBeTruthy()
      expect(screen.queryByText('Greetings')).toBeNull()
      expect(
        screen
          .getByRole('link', { name: copy.studentLesson.toCourse })
          .getAttribute('href'),
      ).toBe(COURSE_LINK)
      expect(screen.queryByText('Warm-up')).toBeNull()
      view.unmount()
      fetchMock.mockReset()
    }
  }

  // and a retry that answers 404 shows the same state with focus on the h1
  await setUiLanguage('en')
  backend(failing)
  open()
  await screen.findByText(en.studentLesson.loadFailed)
  backend(() => problem(404, 'NOT_FOUND'))
  fireEvent.click(tryAgain())
  await screen.findByText(en.studentLesson.notFound)
  await waitForFocus(() =>
    screen.getByRole('heading', { level: 1, name: en.parts.pageTitleFallback }),
  )
})

test('[web-student-content/R3-S10] The lesson fails to load and Try again works', async () => {
  for (const failure of [failing, () => Response.json('not a lesson')]) {
    // given a failed first load
    backend(failure)
    const view = open()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(en.studentLesson.loadFailed)
    expect(screen.queryByText('Warm-up')).toBeNull()
    expect(tryAgain().className).toContain('secondary')

    // when the retry is pending
    const held = pending()
    backend(() => held.promise)
    tryAgain().focus()
    fireEvent.click(tryAgain())

    // then the button keeps its label and focus, is aria-disabled, and sends no second request
    await waitFor(() =>
      expect(tryAgain().getAttribute('aria-disabled')).toBe('true'),
    )
    expect(tryAgain().disabled).toBe(false)
    expect(document.activeElement).toBe(tryAgain())
    const sent = calls(LESSON).length
    fireEvent.click(tryAgain())
    expect(calls(LESSON)).toHaveLength(sent)

    // when the retry fails, focus stays on the button and the alert stays
    held.finish(failing())
    await waitFor(() =>
      expect(tryAgain().getAttribute('aria-disabled')).toBeNull(),
    )
    expect(document.activeElement).toBe(tryAgain())
    expect(screen.getByRole('alert')).toBeTruthy()

    // when the next retry works, the lesson shows and the h1 has focus
    backend()
    fireEvent.click(tryAgain())
    await screen.findByText('Warm-up')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { level: 1 }),
    )
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-student-content/R3-S10] A retry answering a lesson with no parts while the answers fail moves focus to the h1', async () => {
  for (const moved of [false, true]) {
    // given a failed first load
    backend(failing)
    const view = open()
    await screen.findByRole('alert')

    // when the retry answers a lesson with no parts and the answers request fails
    const held = pending()
    backend(() => held.promise, { [ANSWERS]: failing })
    tryAgain().focus()
    fireEvent.click(tryAgain())
    const teachers = screen.getByRole('link', { name: en.rail.teachers })
    if (moved) teachers.focus()
    held.finish(Response.json({ ...lessonBody, parts: [] }))
    await screen.findByText(en.studentLesson.empty)

    // then no button is left and focus is on the h1, or where the student moved it
    expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
    expect(document.activeElement).toBe(
      moved ? teachers : screen.getByRole('heading', { level: 1 }),
    )
    view.unmount()
    fetchMock.mockReset()
  }
})

test.each([
  ['lesson', 200],
  ['lesson', 500],
  ['lesson', 404],
  ['answers', 200],
  ['answers', 500],
  ['answers', 404],
] as const)(
  '[web-student-content/R3-S15] A retry of the %s button answering %i leaves focus where the student moved it',
  async (button, status) => {
    // given a failed lesson read or a failed answers read
    if (button === 'lesson') backend(failing)
    else backend(lesson, { [ANSWERS]: failing })
    open()
    const message =
      button === 'lesson'
        ? en.studentLesson.loadFailed
        : en.studentLesson.answersFailed
    await screen.findByText(message)

    // when the student presses "Try again" and moves focus while the request runs
    const held = pending()
    const heldRoute = () => held.promise
    const stored = () => Response.json([entryOf('i3', { answer: ['a', 'b'] })])
    if (button === 'lesson') backend(heldRoute, { [ANSWERS]: stored })
    else backend(lesson, { [ANSWERS]: heldRoute })
    tryAgain().focus()
    fireEvent.click(tryAgain())
    await waitFor(() =>
      expect(tryAgain().getAttribute('aria-disabled')).toBe('true'),
    )
    const teachers = screen.getByRole('link', { name: en.rail.teachers })
    teachers.focus()
    held.finish(
      status === 200
        ? button === 'lesson'
          ? lesson()
          : stored()
        : problem(status, status === 404 ? 'NOT_FOUND' : 'INTERNAL_ERROR'),
    )

    // then the answer is shown and focus stays on "Teachers"
    if (status === 200) {
      await screen.findByText('Warm-up')
      await waitFor(() => expect(screen.queryByText(message)).toBeNull())
      await waitFor(() =>
        expect(
          (screen.getAllByRole('textbox') as HTMLInputElement[]).map(
            (input) => input.value,
          ),
        ).toEqual(['', 'a', 'b']),
      )
    } else if (status === 500) {
      await waitFor(() =>
        expect(tryAgain().getAttribute('aria-disabled')).toBeNull(),
      )
      expect(screen.getByText(message)).toBeTruthy()
    } else {
      await screen.findByText(en.studentLesson.notFound)
    }
    expect(document.activeElement).toBe(teachers)

    // and the next press, with focus not moved, takes focus as before
    if (status === 500) {
      backend()
      tryAgain().focus()
      fireEvent.click(tryAgain())
      await waitFor(() => expect(screen.queryByText(message)).toBeNull())
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 1 }),
      )
    }
  },
)

test('[web-student-content/R3-S11] The reading area is white and holds one centred column of the reading width', () => {
  // the numbers at 1280 and 1920 are measured in the browser (studentLesson.spec.ts)
  const css = readFileSync(
    join(import.meta.dirname, '../ui/Page.module.css'),
    'utf8',
  )
  const lesson = /\n\.lesson \{([^}]*)\}/.exec(css)![1]
  expect(lesson).toContain('background: var(--color-surface)')
  expect(lesson).toContain('var(--reading-width)')
})

test('[web-student-content/R3-S13] Only a student reaches the page, and a session end is handled', async () => {
  for (const [role, landing] of [
    ['ADMIN', en.rail.teachers],
    ['TEACHER', en.rail.courses],
  ] as const) {
    backend(lesson, {}, role)
    const view = open()
    await screen.findByRole('heading', { level: 1, name: landing })
    expect(calls(LESSON)).toHaveLength(0)
    view.unmount()
    fetchMock.mockReset()
  }

  // a signed-out visitor goes to the login page
  backend(lesson, { me: () => problem(401, 'UNAUTHENTICATED') })
  const visitor = open()
  await screen.findByRole('heading', { level: 1, name: en.login.title })
  expect(calls(LESSON)).toHaveLength(0)
  visitor.unmount()

  // the student's 401 on Try again shows the login page and its message
  backend(failing)
  open()
  await screen.findByRole('alert')
  backend(() => problem(401, 'UNAUTHENTICATED'), {
    me: () => problem(401, 'UNAUTHENTICATED'),
  })
  fireEvent.click(tryAgain())
  await screen.findByRole('heading', { level: 1, name: en.login.title })
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
})

test('[web-student-content/R3-S14] An answers entry of an item that is not in the lesson is ignored', async () => {
  // given an entry of an item of the lesson and one of an item that is in no part
  backend(
    () =>
      Response.json({
        id: '5',
        title: 'Greetings',
        parts: [
          {
            id: 'p1',
            title: 'Part',
            items: [
              theoryItem,
              'not an item',
              { id: 'x', type: 'unregistered-type', title: 'Odd' },
            ],
          },
        ],
      }),
    {
      [ANSWERS]: () =>
        Response.json([
          { itemId: 'i1', result: 'correct', answer: ['a'] },
          { itemId: 'nowhere', result: 'wrong', answer: ['b'] },
        ]),
    },
  )

  // when
  open()

  // then the page shows no error and nothing of the stray entry
  await screen.findByText('Part')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByText(en.studentLesson.result.wrong)).toBeNull()

  // and the items of an unknown shape are kept as unregistered items
  expect(screen.getByRole('heading', { level: 3, name: 'Odd' })).toBeTruthy()
  expect(screen.getAllByText(en.studentLesson.unsupported)).toHaveLength(2)
})

// --- The answer frame and the result block (tasks 4.1 and 4.3) ---

const PUT_I2 = `${LESSON}/items/i2/answer`
const PUT_I3 = `${LESSON}/items/i3/answer`

// The `submittedAt` of a stored answer: the `PUT` and the listed entry give the same one.
const SENT = '2026-01-01T00:00:00Z'

function entryOf(
  itemId: string,
  fields: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    itemId,
    result: 'wrong',
    answer: ['go'],
    submittedAt: SENT,
    itemChanged: false,
    marks: ['wrong'],
    acceptedAnswers: [['went']],
    ...fields,
  }
}

function puts() {
  return fetchMock.mock.calls.filter(
    (call) => (call[1] as RequestInit | undefined)?.method === 'PUT',
  )
}

const sendButtons = () =>
  screen.getAllByRole('button', { name: en.studentLesson.check })

// The gap-fill View reports its fitted answer in an effect after it mounts: let it settle.
async function ready() {
  await screen.findByText('Practice')
  await act(async () => {})
}

test('[web-student-content/R4-S1] An answerable item has a form with one Send button', async () => {
  // given a lesson of a theory item, two gap-fill items and an unregistered item
  backend(() =>
    Response.json({
      ...lessonBody,
      parts: [
        {
          ...lessonBody.parts[0],
          items: [
            ...lessonBody.parts[0].items,
            { id: 'u', type: 'odd', title: 'Odd', content: null },
          ],
        },
        lessonBody.parts[1],
      ],
    }),
  )

  // when
  const { container } = open()
  await ready()

  // then each gap-fill item is a form with its inputs, one submit button and a live region
  const forms = container.querySelectorAll('form')
  expect(forms).toHaveLength(2)
  for (const form of forms) {
    const buttons = within(form).getAllByRole('button')
    expect(buttons.map((button) => button.textContent)).toEqual(['Check'])
    expect((buttons[0] as HTMLButtonElement).type).toBe('submit')
    expect(buttons[0].querySelector('[data-label]')).toHaveProperty(
      'dataset.label',
      'Checking…',
    )
    expect(within(form).getAllByRole('status')).toHaveLength(1)
    expect(within(form).getAllByRole('textbox').length).toBeGreaterThan(0)
  }

  // and the theory item and the unregistered item have none of it
  expect(sendButtons()).toHaveLength(2)
  // (the two frames' regions, the page's own region of R9-S3 and the live lesson bar's,
  // outside `main`, no other)
  expect(container.querySelectorAll('[role="status"]')).toHaveLength(4)
  expect(container.querySelectorAll('form [role="status"]')).toHaveLength(2)
  const odd = screen.getByRole('heading', { level: 3, name: 'Odd' })
  expect(odd.parentElement?.querySelector('form, button')).toBeNull()
})

test('[web-student-content/R4-S1] The send button reads «Проверить» in Russian', async () => {
  // given
  await setUiLanguage('ru')
  backend()

  // when
  open()
  await ready()

  // then
  expect(
    screen.getAllByRole('button', { name: ru.studentLesson.check }),
  ).toHaveLength(2)
})

test.each([
  { ui: 'en', label: 'Send', busy: 'Sending…' },
  { ui: 'ru', label: 'Отправить', busy: 'Отправка…' },
] as const)(
  '[web-student-content/R4-S1] The button of a teacher-checked item reads "$label" with the busy label "$busy"',
  async ({ ui, label, busy }) => {
    // given unanswered items of the three types the teacher checks
    await setUiLanguage(ui)
    const types = ['free-text', 'voice-recording', 'photo-answer']
    backend(() =>
      Response.json({
        ...lessonBody,
        parts: [
          {
            id: 'p1',
            title: 'Practice',
            items: types.map((type) => ({
              id: type,
              type,
              title: null,
              content: { prompt: 'Tell me.' },
            })),
          },
        ],
      }),
    )

    // when
    const { container } = open()
    await ready()

    // then the submit button of each says "Send" and holds the width of "Sending…"
    const buttons = [...container.querySelectorAll('form [type="submit"]')]
    expect(buttons.map((button) => button.textContent)).toEqual([
      label,
      label,
      label,
    ])
    expect(
      buttons.map(
        (button) =>
          button.querySelector<HTMLElement>('[data-label]')?.dataset.label,
      ),
    ).toEqual([busy, busy, busy])
  },
)

test('[web-student-content/R4-S3] Stored answers fill the inputs after a reload', async () => {
  // given a stored wrong answer of the two-gap item and none for the other
  backend(lesson, {
    [ANSWERS]: () =>
      Response.json([entryOf('i3', { answer: ['go', 'walk'], marks: null })]),
  })

  // when
  open()
  await ready()

  // then the first item's inputs hold the stored answer, the other is empty, no marker
  const inputs = screen.getAllByRole('textbox') as HTMLInputElement[]
  expect(inputs.map((input) => input.value)).toEqual(['', 'go', 'walk'])
  expect(screen.queryByText(/unsaved/i)).toBeNull()
  expect(calls(ANSWERS)).toHaveLength(1)
})

test('[web-student-content/R4-S3] An empty answers list gives empty inputs and no result', async () => {
  // given
  backend()

  // when
  open()
  await ready()

  // then
  const inputs = screen.getAllByRole('textbox') as HTMLInputElement[]
  expect(inputs.map((input) => input.value)).toEqual(['', '', ''])
  expect(screen.queryByText(en.studentLesson.result.wrong)).toBeNull()
  expect(calls(ANSWERS)).toHaveLength(1)
})

test('[web-student-content/R4-S4] Send sends the answer in gap order, blanks as empty strings', async () => {
  // given a two-gap item with "kitty" typed into "Gap 1" and "Gap 2" left empty
  backend(lesson, {
    [PUT_I3]: () =>
      Response.json({ itemId: 'i3', result: 'wrong', submittedAt: SENT }),
  })
  open()
  await ready()
  const inputs = screen.getAllByRole('textbox')
  fireEvent.change(inputs[1], { target: { value: 'kitty' } })

  // when
  fireEvent.click(sendButtons()[1])

  // then exactly one PUT with the default body, the text as typed
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(String(puts()[0][0])).toBe(`/api/${PUT_I3}`)
  expect(JSON.parse((puts()[0][1] as RequestInit).body as string)).toEqual({
    answer: ['kitty', ''],
  })
})

test('[web-student-content/R4-S4] The button is enabled with every gap empty and sends empty strings', async () => {
  // given
  backend(lesson, {
    [PUT_I3]: () =>
      Response.json({ itemId: 'i3', result: 'wrong', submittedAt: SENT }),
  })
  open()
  await ready()

  // when
  const button = sendButtons()[1] as HTMLButtonElement
  expect(button.disabled).toBe(false)
  fireEvent.click(button)

  // then nothing else is sent for another item
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(JSON.parse((puts()[0][1] as RequestInit).body as string)).toEqual({
    answer: ['', ''],
  })
  expect(calls(PUT_I2)).toHaveLength(0)
})

test('[web-student-content/R4-S5] The frame is busy until the answers are read again', async () => {
  // given the PUT held, and a stored result under the form
  const held = pending()
  backend(lesson, {
    [ANSWERS]: () => Response.json([entryOf('i3', { answer: ['a', 'b'] })]),
    [PUT_I3]: () => held.promise as unknown as Response,
  })
  const { container } = open()
  await ready()
  fireEvent.change(screen.getAllByRole('textbox')[1], {
    target: { value: 'x' },
  })

  // when the student sends and a second submit is dispatched in code
  fireEvent.click(sendButtons()[1])
  const form = container.querySelectorAll('form')[1]
  await waitFor(() => expect(screen.getByText('Checking…')).toBeTruthy())
  fireEvent.submit(form)

  // then the button is busy, natively disabled and the View is disabled
  const busy = screen.getByRole('button', {
    name: en.studentLesson.checking,
  }) as HTMLButtonElement
  expect(busy.disabled).toBe(true)
  expect(busy.getAttribute('aria-busy')).toBe('true')
  const inputs = within(form).getAllByRole('textbox') as HTMLInputElement[]
  expect(inputs.every((input) => input.disabled)).toBe(true)

  // and the old result block stays under aria-busy
  expect(resultBlock(form).getAttribute('aria-busy')).toBe('true')

  // and only one PUT was sent
  expect(puts()).toHaveLength(1)
  held.finish(
    Response.json({ itemId: 'i3', result: 'wrong', submittedAt: SENT }),
  )
  await waitFor(() => expect(screen.queryByText('Checking…')).toBeNull())
})

test('[web-student-content/R4-S5] The frame stays busy through the re-read', async () => {
  // given the PUT answered and the re-read held
  const held = pending()
  let reads = 0
  backend(lesson, {
    [ANSWERS]: () => {
      reads += 1
      return reads === 1 ? Response.json([]) : (held.promise as never)
    },
    [PUT_I3]: () =>
      Response.json({ itemId: 'i3', result: 'wrong', submittedAt: SENT }),
  })
  open()
  await ready()

  // when
  fireEvent.click(sendButtons()[1])
  await waitFor(() => expect(reads).toBe(2))

  // then the button still reads "Checking…" until the re-read has answered
  expect(screen.getByText('Checking…')).toBeTruthy()
  held.finish(Response.json([entryOf('i3', { answer: ['', ''] })]))
  await waitFor(() => expect(screen.queryByText('Checking…')).toBeNull())
  expect(puts()).toHaveLength(1)
})

test('[web-student-content/R4-S6] Enter in a gap sends the form once, with no key handler', async () => {
  // given a form whose submit is the native one (jsdom does not turn Enter into a submit;
  // the real key is in the Playwright run)
  const held = pending()
  backend(lesson, { [PUT_I3]: () => held.promise as unknown as Response })
  const { container } = open()
  await ready()
  const form = container.querySelectorAll('form')[1]

  // when the form submits twice, as a second Enter would
  fireEvent.submit(form)
  fireEvent.submit(form)

  // then one PUT; the button and inputs carry no key handler of the frame
  await waitFor(() => expect(puts()).toHaveLength(1))
  const source = readFileSync(
    join(process.cwd(), 'src/ui/AnswerFrame.tsx'),
    'utf8',
  )
  expect(source).not.toMatch(/onKey(Down|Up|Press)/)
  held.finish(
    Response.json({ itemId: 'i3', result: 'wrong', submittedAt: SENT }),
  )
  await waitFor(() => expect(screen.queryByText('Checking…')).toBeNull())
})

test('[web-student-content/R4-S7] After a 200 the answers are read again, focus returns and the result is announced', async () => {
  // given a send answered 200 and a re-read with a wrong result, twice
  let stored: unknown[] = []
  backend(lesson, {
    [ANSWERS]: () => Response.json(stored),
    [PUT_I3]: () => {
      stored = [
        entryOf('i3', {
          answer: ['', ''],
          marks: ['wrong', 'wrong'],
          acceptedAnswers: [['a'], ['b']],
        }),
      ]
      return Response.json({ itemId: 'i3', result: 'wrong', submittedAt: SENT })
    },
  })
  const { container } = open()
  await ready()
  const form = container.querySelectorAll('form')[1]
  const status = within(form).getByRole('status')
  const writes: string[] = []
  new MutationObserver(() => writes.push(status.textContent ?? '')).observe(
    status,
    { childList: true, characterData: true, subtree: true },
  )

  // when the student sends with focus on "Check"
  const button = within(form).getByRole('button', { name: 'Check' })
  button.focus()
  fireEvent.click(button)
  await waitFor(() => expect(status.textContent).toBe('Not correct'))

  // then the result comes from the re-read, focus is back on "Check" and the region was
  // written with the word
  expect(calls(ANSWERS)).toHaveLength(2)
  await waitFor(() => expect(document.activeElement).toBe(button))
  expect(marksOf(form)).toEqual([wrong('a'), wrong('b')])

  // and the same result again clears the region first, then writes it
  writes.length = 0
  fireEvent.click(button)
  await waitFor(() => expect(writes).toContain(''))
  await waitFor(() => expect(status.textContent).toBe('Not correct'))
  expect(writes.indexOf('')).toBeLessThan(writes.lastIndexOf('Not correct'))
})

test('[web-student-content/R4-S7] Focus returns to the gap that had it and stays where the student moved it', async () => {
  // given a held send started from "Gap 2" of the two-gap item
  const held = pending()
  backend(lesson, { [PUT_I3]: () => held.promise as unknown as Response })
  const { container } = open()
  await ready()
  const form = container.querySelectorAll('form')[1]
  const gap2 = within(form).getByRole('textbox', { name: 'Gap 2' })
  gap2.focus()
  fireEvent.submit(form)
  await waitFor(() => expect(puts()).toHaveLength(1))

  // when it ends
  held.finish(
    Response.json({ itemId: 'i3', result: 'wrong', submittedAt: SENT }),
  )

  // then focus is on "Gap 2"
  await waitFor(() => expect(document.activeElement).toBe(gap2))
})

test('[web-student-content/R4-S7] Nothing is restored when the student moved focus to another control', async () => {
  // given a held send
  const held = pending()
  backend(lesson, { [PUT_I3]: () => held.promise as unknown as Response })
  const { container } = open()
  await ready()
  const form = container.querySelectorAll('form')[1]
  const other = within(container.querySelectorAll('form')[0]).getByRole(
    'textbox',
  )
  fireEvent.submit(form)
  await waitFor(() => expect(puts()).toHaveLength(1))

  // when focus moves to the other item's input before the request ends
  other.focus()
  held.finish(
    Response.json({ itemId: 'i3', result: 'wrong', submittedAt: SENT }),
  )
  await waitFor(() => expect(screen.queryByText('Checking…')).toBeNull())

  // then it stays there
  expect(document.activeElement).toBe(other)
})

test('[web-student-content/R4-S7] Focus on a tabindex -1 ancestor of the form at the end still restores focus to Send', async () => {
  // given a send held, as after a mouse click in Safari (focus on a region, not a control)
  const held = pending()
  backend(lesson, { [PUT_I3]: () => held.promise as unknown as Response })
  const { container } = open()
  await ready()
  const form = container.querySelectorAll('form')[1]
  const button = within(form).getByRole('button', { name: 'Check' })
  const region = container
  region.tabIndex = -1
  region.focus()
  fireEvent.submit(form)
  await waitFor(() => expect(puts()).toHaveLength(1))
  region.focus()

  // when it ends
  held.finish(
    Response.json({ itemId: 'i3', result: 'wrong', submittedAt: SENT }),
  )

  // then focus is on "Check"
  await waitFor(() => expect(document.activeElement).toBe(button))
})

test('[web-student-content/R4-S8] After a result the View stays editable and a new send replaces the answer', async () => {
  // given a stored wrong answer
  let stored = [
    entryOf('i3', {
      answer: ['a', 'b'],
      marks: ['wrong', 'wrong'],
      acceptedAnswers: [['a'], ['b']],
    }),
  ]
  const held = pending()
  let reads = 0
  backend(lesson, {
    [ANSWERS]: () => {
      reads += 1
      return reads === 1 ? Response.json(stored) : (held.promise as never)
    },
    [PUT_I3]: () =>
      Response.json({ itemId: 'i3', result: 'correct', submittedAt: SENT }),
  })
  const { container } = open()
  await ready()
  const form = container.querySelectorAll('form')[1]
  const gap2 = within(form).getByRole('textbox', {
    name: 'Gap 2',
  }) as HTMLInputElement
  expect(gap2.disabled).toBe(false)

  // when "Gap 2" is changed and "Check" pressed again, with the re-read held
  fireEvent.change(gap2, { target: { value: 'c' } })
  fireEvent.click(within(form).getByRole('button', { name: 'Check' }))
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(JSON.parse((puts()[0][1] as RequestInit).body as string)).toEqual({
    answer: ['a', 'c'],
  })

  // then the result block of the last stored answer stays while it is held
  expect(
    within(form).getAllByText(en.studentLesson.result.wrong).length,
  ).toBeGreaterThan(0)
  expect(marksOf(form)).toEqual([wrong('a'), ''])

  // and the re-read replaces result, marks and right answers together
  stored = [
    entryOf('i3', {
      result: 'correct',
      answer: ['a', 'c'],
      marks: ['correct', 'correct'],
      acceptedAnswers: [['a'], ['c']],
    }),
  ]
  held.finish(Response.json(stored))
  await waitFor(() =>
    expect(
      within(form)
        .queryAllByText(en.studentLesson.result.correct)
        .filter(
          (node) =>
            !node.hasAttribute('lang') && !node.closest('[role="status"]'),
        ),
    ).toHaveLength(1),
  )
  expect(within(form).queryByText(en.studentLesson.result.wrong)).toBeNull()
  expect(
    (within(form).getByRole('textbox', { name: 'Gap 2' }) as HTMLInputElement)
      .value,
  ).toBe('c')
  expect(marksOf(form)).toEqual([right, right])
})

// What each gap of a form is described by: '' for a gap with no mark.
const marksOf = (form: Element) =>
  within(form as HTMLElement)
    .getAllByRole('textbox')
    .map((input) =>
      (input.getAttribute('aria-describedby') ?? '')
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join('')
        .trim(),
    )
const right = 'Correct'
const wrong = (answer: string) => `Not correct Right answer: ${answer}`

// A stand-in answerable type: the theory view with an `AnswerResult` of its own.
function answerable(AnswerResult: AnyItemTypeEntry['AnswerResult']) {
  return {
    ...theoryEntry,
    code: 'quiz',
    View: () => <p>Quiz view</p>,
    AnswerResult,
  } as AnyItemTypeEntry
}

function Rows() {
  return (
    <ol aria-label="Rows">
      <li>one</li>
    </ol>
  )
}

function quizLesson(count = 3) {
  return () =>
    Response.json({
      id: '5',
      title: 'Greetings',
      parts: [
        {
          id: 'p1',
          title: 'Quiz part',
          items: Array.from({ length: count }, (_, at) => ({
            id: `q${at + 1}`,
            type: 'quiz',
            title: `Quiz ${at + 1}`,
            content: {},
          })),
        },
      ],
    })
}

test('[web-student-content/R5-S1] The three results are an icon and a word', async () => {
  // given three stored answers of an answerable type, one of each result
  const type = answerable(() => null)
  const stored = () =>
    Response.json([
      entryOf('q1', { result: 'correct' }),
      entryOf('q2', { result: 'wrong' }),
      entryOf('q3', { result: 'unchecked' }),
    ])
  for (const [language, bundle] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    await setUiLanguage(language)
    backend(quizLesson(), { [ANSWERS]: stored })

    // when
    const { container, unmount } = open(fromLink, { types: [type] })
    await screen.findByText('Quiz part')

    // then each result is visible once, as an icon and a word, under its send row
    const lines = [...container.querySelectorAll('form')].map(
      (form) => form.querySelector('svg')?.parentElement?.textContent,
    )
    expect(lines).toEqual([
      bundle.studentLesson.result.correct,
      bundle.studentLesson.result.wrong,
      bundle.studentLesson.result.unchecked,
    ])
    for (const word of Object.values(bundle.studentLesson.result)) {
      expect(screen.getAllByText(word)).toHaveLength(1)
    }
    unmount()
    cleanup()
  }
})

test('[web-student-content/R5-S1] A result block follows the send row, with no second word of a unit mark', async () => {
  // given a gap-fill answer, correct, with its marks
  backend(lesson, {
    [ANSWERS]: () =>
      Response.json([
        entryOf('i3', {
          result: 'correct',
          answer: ['a', 'b'],
          marks: ['correct', 'correct'],
          acceptedAnswers: [['a'], ['b']],
        }),
      ]),
  })

  // when
  const { container } = open()
  await ready()

  // then the item result word is visible once and the marks carry hidden words only
  const form = container.querySelectorAll('form')[1]
  const children = [...form.children].map((child) => child.tagName)
  expect(children.indexOf('DIV')).toBeGreaterThan(-1)
  expect(
    within(form).getAllByText(en.studentLesson.result.correct, {
      selector: 'span',
    }).length,
  ).toBeGreaterThanOrEqual(1)
  const visible = within(form)
    .getAllByText(en.studentLesson.result.correct)
    .filter((node) => !node.hasAttribute('lang'))
  expect(visible).toHaveLength(1)
  expect(marksOf(form)).toEqual([right, right])
})

test('[web-student-content/R5-S5] A changed item shows a note', async () => {
  // given an entry of one gap with itemChanged, while the item now has two gaps
  backend(lesson, {
    [ANSWERS]: () =>
      Response.json([
        entryOf('i3', { itemChanged: true, answer: ['old'], marks: ['wrong'] }),
        entryOf('i2', { itemChanged: true, answer: ['old'], marks: ['wrong'] }),
      ]),
  })

  // when
  const { container } = open()
  await ready()

  // then both runs show the note as a neutral status above the result block
  const note = screen.getAllByText(en.studentLesson.itemChanged)
  expect(note).toHaveLength(2)
  expect(note[0].closest('[role="status"]')).toBeTruthy()
  const [oneGap, twoGaps] = [...container.querySelectorAll('form')]

  // and the two-gap item shows the item result alone and the stored answer fitted
  expect(within(twoGaps).queryByRole('list')).toBeNull()
  expect(within(twoGaps).getByText(en.studentLesson.result.wrong)).toBeTruthy()
  expect(
    (within(twoGaps).getAllByRole('textbox') as HTMLInputElement[]).map(
      (input) => input.value,
    ),
  ).toEqual(['old', ''])

  // and the one-gap item, whose units still line up, shows the item result, no rows and no mark
  expect(within(oneGap).getByText(en.studentLesson.result.wrong)).toBeTruthy()
  expect(within(oneGap).queryByRole('list')).toBeNull()
  expect(marksOf(oneGap)).toEqual([''])
  expect(marksOf(twoGaps)).toEqual(['', ''])
  expect(screen.queryByText(/Right answer/)).toBeNull()
  expect((within(oneGap).getByRole('textbox') as HTMLInputElement).value).toBe(
    'old',
  )
})

test('[web-student-content/R5-S5] With itemChanged false no note is shown', async () => {
  // given
  backend(lesson, { [ANSWERS]: () => Response.json([entryOf('i2')]) })

  // when
  open()
  await ready()

  // then
  expect(screen.queryByText(en.studentLesson.itemChanged)).toBeNull()
})

test('[web-student-content/R5-S6] The result belongs to the stored answer, not to what is typed', async () => {
  // given the item of two gaps shown with its result
  const held = pending()
  let sent = false
  const stored = (answer: string[]) =>
    Response.json([
      entryOf('i3', {
        answer,
        marks: ['correct', 'wrong'],
        acceptedAnswers: [
          ['cat', 'kitty'],
          ['mat', 'rug'],
        ],
      }),
    ])
  backend(lesson, {
    [ANSWERS]: () => stored(sent ? ['cats', 'dogs'] : ['cat', 'dog']),
    [PUT_I3]: () => held.promise as unknown as Response,
  })
  const { container } = open()
  await ready()
  const form = container.querySelectorAll('form')[1]
  // A copy without the typed values; `isEqualNode` ignores the order of the attributes.
  const shape = (node: Element) => {
    const copy = node.cloneNode(true) as Element
    for (const input of copy.querySelectorAll('input')) {
      input.removeAttribute('value')
    }
    return copy
  }
  const before = shape(form)
  const blockBefore = shape(resultBlock(form))
  const status = within(form).getByRole('status')
  const gap1 = within(form).getByRole('textbox', { name: 'Gap 1' })
  const gap2 = within(form).getByRole('textbox', { name: 'Gap 2' })
  const marked = [right, wrong('mat or rug')]
  expect(marksOf(form)).toEqual(marked)

  // when "dogs" is typed into "Gap 2" without sending
  fireEvent.change(gap2, { target: { value: 'dogs' } })

  // then that gap alone loses its mark and right answer, and the status stays empty
  expect(marksOf(form)).toEqual([right, ''])
  expect(within(form).queryByText(/Right answer/)).toBeNull()
  expect(status.textContent).toBe('')

  // and the first line of the result block is the previous-answer line, with no role; the
  // rest of the block is as it was
  const line = within(form).getByText(en.studentLesson.previousResult)
  expect(resultBlock(form).firstElementChild).toBe(line)
  expect(line.getAttribute('role')).toBeNull()
  expect(line.closest('[role], [aria-live]')).toBeNull()
  const without = resultBlock(form).cloneNode(true) as HTMLElement
  without.querySelector('[class*="previous"]')!.remove()
  expect(shape(without).isEqualNode(blockBefore)).toBe(true)

  // and restoring "dog" brings the mark back and removes the line, with no request
  fireEvent.change(gap2, { target: { value: 'dog' } })
  expect(within(form).queryByText(en.studentLesson.previousResult)).toBeNull()
  expect(marksOf(form)).toEqual(marked)
  expect(shape(form).isEqualNode(before)).toBe(true)
  expect(puts()).toHaveLength(0)

  // and a trailing space is a different text
  fireEvent.change(gap2, { target: { value: 'dog ' } })
  expect(marksOf(form)).toEqual([right, ''])
  expect(within(form).getByText(en.studentLesson.previousResult)).toBeTruthy()

  // and each gap keeps or loses its own mark
  fireEvent.change(gap2, { target: { value: 'dog' } })
  fireEvent.change(gap1, { target: { value: 'cats' } })
  expect(marksOf(form)).toEqual(['', wrong('mat or rug')])
  fireEvent.change(gap2, { target: { value: 'dogs' } })
  expect(marksOf(form)).toEqual(['', ''])

  // and after a press of "Check" the line stays with the old block while in flight
  fireEvent.click(within(form).getByRole('button', { name: 'Check' }))
  await screen.findByText(en.studentLesson.checking)
  expect(within(form).getByText(en.studentLesson.previousResult)).toBeTruthy()

  // and is gone when the new result is shown
  sent = true
  held.finish(
    Response.json({ itemId: 'i3', result: 'wrong', submittedAt: SENT }),
  )
  await waitFor(() => expect(screen.queryByText('Checking…')).toBeNull())
  expect(within(form).queryByText(en.studentLesson.previousResult)).toBeNull()
})

test('[web-student-content/R3-S4] An AnswerResult that throws drops only the per-unit result', async () => {
  // given an answerable type whose AnswerResult throws, with a stored answer
  const boom = 'a secret answer'
  const type = answerable(() => {
    throw new Error(boom)
  })
  backend(quizLesson(1), {
    [ANSWERS]: () => Response.json([entryOf('q1', { answer: [boom] })]),
  })
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {})

  // when
  open(fromLink, { types: [type] })
  await screen.findByText('Quiz part')

  // then the View and the item result stay, the page is not empty
  expect(screen.getByText('Quiz view')).toBeTruthy()
  expect(screen.getByText(en.studentLesson.result.wrong)).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    'Greetings',
  )
  expect(consoleText(logged)).not.toContain(boom)
  logged.mockRestore()
})

test('[web-student-content/R3-S14] A stored answer of an item of the lesson is shown', async () => {
  // given an entry of an item of the lesson and a stray one
  backend(lesson, {
    [ANSWERS]: () =>
      Response.json([entryOf('i2'), entryOf('nowhere', { result: 'correct' })]),
  })

  // when
  open()
  await ready()

  // then the item's result is shown once and the stray entry shows nothing
  const shown = (word: string) =>
    screen.queryAllByText(word).filter((node) => !node.hasAttribute('lang'))
  expect(shown(en.studentLesson.result.wrong)).toHaveLength(1)
  expect(shown(en.studentLesson.result.correct)).toHaveLength(0)
})

// The error paths of a send (task 4.2).
function withErrors(
  status: number,
  code: string,
  errors?: { field: string; code: string }[],
) {
  return new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

const banner = (text: string) =>
  screen.findByText(text).then((node) => node.closest('[role="alert"]'))

const sendOfSecond = () => sendButtons()[1] as HTMLButtonElement

test('[web-student-content/R4-S9] The re-read fails after a 200: the result alone and Try again', async () => {
  // given a 200 and a failing re-read, then a held retry
  let reads = 0
  const held = pending()
  backend(lesson, {
    [ANSWERS]: () => {
      reads += 1
      if (reads === 1) return Response.json([])
      if (reads === 2) return failing()
      return held.promise as unknown as Response
    },
    [PUT_I3]: () =>
      Response.json({ itemId: 'i3', result: 'wrong', submittedAt: SENT }),
  })
  open()
  await ready()

  // when
  fireEvent.click(sendOfSecond())

  // then the item result of the PUT stands alone with the text and a secondary Try again
  const text = await screen.findByText(en.studentLesson.resultLoadFailed)
  expect(text.closest('[role="alert"]')).toBeTruthy()
  expect(screen.getByText(en.studentLesson.result.wrong)).toBeTruthy()
  expect(
    screen.queryByRole('list', { name: en.items.gapFill.result.perGap }),
  ).toBeNull()
  const form = sendOfSecond().closest('form')!
  expect(marksOf(form)).toEqual(['', ''])
  expect(sendOfSecond().disabled).toBe(false)
  expect(screen.queryByText(en.studentLesson.checking)).toBeNull()

  // and a pending retry keeps label and focus, is aria-disabled and sends nothing twice
  const retry = tryAgain()
  retry.focus()
  fireEvent.click(retry)
  fireEvent.click(retry)
  await waitFor(() => expect(reads).toBe(3))
  expect(retry.getAttribute('aria-disabled')).toBe('true')
  expect(retry.textContent).toBe(en.ui.tryAgain)
  expect(document.activeElement).toBe(retry)
  expect(calls(ANSWERS)).toHaveLength(3)

  // and a successful retry shows the stored result and marks, with focus on "Check"
  held.finish(
    Response.json([
      entryOf('i3', {
        answer: ['', ''],
        marks: ['wrong', 'wrong'],
        acceptedAnswers: [['a'], ['b']],
      }),
    ]),
  )
  await waitFor(() => expect(marksOf(form)).toEqual([wrong('a'), wrong('b')]))
  expect(screen.queryByText(en.studentLesson.resultLoadFailed)).toBeNull()
  expect(document.activeElement).toBe(sendOfSecond())
  expect(sendOfSecond().disabled).toBe(false)
})

test('[web-student-content/R4-S9] A right answer to a changed item loses Check though the re-read fails', async () => {
  // given a changed item, a `correct` PUT and a failing re-read
  let reads = 0
  backend(lesson, {
    [ANSWERS]: () => {
      reads += 1
      return reads === 1
        ? Response.json([
            entryOf('i3', { itemChanged: true, answer: ['a', 'b'] }),
          ])
        : failing()
    },
    [PUT_I3]: () =>
      Response.json({ itemId: 'i3', result: 'correct', submittedAt: SENT }),
  })
  open()
  await ready()
  const form = sendOfSecond().closest('form')!

  // when
  fireEvent.click(sendOfSecond())
  await screen.findByText(en.studentLesson.resultLoadFailed)

  // then the partial result counts as not changed: no button
  expect(within(form).queryByRole('button', { name: 'Check' })).toBeNull()

  // and an edit brings the button and the previous-answer line
  fireEvent.change(within(form).getAllByRole('textbox')[0], {
    target: { value: 'c' },
  })
  expect(within(form).getByRole('button', { name: 'Check' })).toBeTruthy()
  expect(within(form).getByText(en.studentLesson.previousResult)).toBeTruthy()
})

test('[web-student-content/R4-S9] A failed retry keeps the text and focus; a 404 retry is not available', async () => {
  // given a re-read that fails again on the retry
  let reads = 0
  backend(lesson, {
    [ANSWERS]: () => {
      reads += 1
      return reads === 1 ? Response.json([]) : failing()
    },
    [PUT_I3]: () =>
      Response.json({ itemId: 'i3', result: 'correct', submittedAt: SENT }),
  })
  const view = open()
  await ready()
  fireEvent.click(sendOfSecond())
  await screen.findByText(en.studentLesson.resultLoadFailed)

  // when the retry fails
  const retry = tryAgain()
  retry.focus()
  fireEvent.click(retry)
  await waitFor(() => expect(reads).toBe(3))
  await waitFor(() => expect(retry.getAttribute('aria-disabled')).toBeNull())

  // then the text and focus stay
  expect(screen.getByText(en.studentLesson.resultLoadFailed)).toBeTruthy()
  expect(document.activeElement).toBe(retry)
  view.unmount()
  fetchMock.mockReset()

  // and in a second run a retry answering 404 shows the not-available state, focus on the h1
  reads = 0
  backend(lesson, {
    [ANSWERS]: () => {
      reads += 1
      if (reads === 1) return Response.json([])
      return reads === 2 ? failing() : problem(404, 'NOT_FOUND')
    },
    [PUT_I3]: () =>
      Response.json({ itemId: 'i3', result: 'correct', submittedAt: SENT }),
  })
  open()
  await ready()
  fireEvent.click(sendOfSecond())
  await screen.findByText(en.studentLesson.resultLoadFailed)
  fireEvent.click(tryAgain())
  expect((await banner(en.studentLesson.notFound))?.textContent).toBe(
    en.studentLesson.notFound,
  )
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
})

// jsdom has no layout and no `offsetHeight`: it is defined here to record the order of a
// layout read, made while a mark is drawn, the `focus()` of a marked unit and the
// `scrollIntoView` of that focused unit. It proves the calls only, never the scroll.
function traceMarkedFocus() {
  const events: string[] = []
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get() {
      if (document.querySelector('[aria-invalid="true"]')) events.push('read')
      return 0
    },
  })
  const focus = HTMLElement.prototype.focus
  const spy = vi
    .spyOn(HTMLElement.prototype, 'focus')
    .mockImplementation(function (this: HTMLElement, options) {
      if (this.getAttribute('aria-invalid') === 'true') events.push('focus')
      focus.call(this, options)
    })
  const scroll = vi
    .spyOn(Element.prototype, 'scrollIntoView')
    .mockImplementation(function (this: Element, options) {
      if (
        this === document.activeElement &&
        this.getAttribute('aria-invalid') === 'true'
      ) {
        events.push(`scroll ${JSON.stringify(options)}`)
      }
    })
  onTestFinished(() => {
    spy.mockRestore()
    scroll.mockRestore()
    Reflect.deleteProperty(HTMLElement.prototype, 'offsetHeight')
  })
  return events
}

test('[web-student-content/R4-S10] A 400 at a gap marks it, shows its message and focuses it', async () => {
  // given three gaps and a 400 at two of them
  const three = {
    ...lessonBody,
    parts: [
      {
        id: 'p1',
        title: 'Practice',
        items: [
          { id: 'i3', type: 'gap-fill', title: null, content: gapContent(3) },
        ],
      },
    ],
  }
  let reply: () => Response = () =>
    withErrors(400, 'VALIDATION_FAILED', [
      { field: 'answer[1]', code: 'TOO_LONG' },
      { field: 'answer[2]', code: 'INVALID_FORMAT' },
    ])
  backend(() => Response.json(three), { [PUT_I3]: () => reply() })
  open()
  await screen.findByText('Practice')
  await act(async () => {})
  const inputs = screen.getAllByRole('textbox') as HTMLInputElement[]
  fireEvent.change(inputs[1], { target: { value: 'kept' } })

  // when
  fireEvent.click(sendButtons()[0])

  // then the two inputs are marked with their messages, focus on "Gap 2", the answer kept
  const first = await screen.findByText(
    'Gap 2: the answer is too long: at most 200 characters.',
  )
  const second = screen.getByText('Gap 3: This value is not valid. Check it.')
  expect(inputs[1].getAttribute('aria-invalid')).toBe('true')
  expect(inputs[2].getAttribute('aria-invalid')).toBe('true')
  expect(inputs[0].getAttribute('aria-invalid')).toBeNull()
  expect(inputs[1].getAttribute('aria-describedby')).toContain(first.id)
  expect(inputs[2].getAttribute('aria-describedby')).toContain(second.id)
  expect(document.activeElement).toBe(inputs[1])
  expect(inputs[1].value).toBe('kept')

  // and no banner, no alert role on the messages
  expect(screen.queryByRole('alert')).toBeNull()
  expect(first.closest('[role="alert"]')).toBeNull()

  // and the marks clear when the next send starts
  const held = pending()
  reply = () => held.promise as unknown as Response
  fireEvent.click(sendButtons()[0])
  await waitFor(() => expect(inputs[1].getAttribute('aria-invalid')).toBeNull())
  expect(screen.queryByText(/Gap 2: the answer/)).toBeNull()
  held.finish(
    Response.json({ itemId: 'i3', result: 'wrong', submittedAt: SENT }),
  )
})

test('[web-student-content/R4-S10] The layout is read before the focus of the first marked gap', async () => {
  // given a 400 at a gap
  backend(lesson, {
    [PUT_I3]: () =>
      withErrors(400, 'VALIDATION_FAILED', [
        { field: 'answer[1]', code: 'TOO_LONG' },
      ]),
  })
  open()
  await screen.findByText('Practice')
  await act(async () => {})
  const events = traceMarkedFocus()

  // when
  fireEvent.click(sendButtons()[1])

  // then the read comes first, then the focus of the marked gap, then its scroll
  await waitFor(() => expect(events).toContain('focus'))
  expect(events[0]).toBe('read')
  expect(events.slice(events.indexOf('focus'))).toContain(
    'scroll {"block":"nearest"}',
  )
})

test('[web-student-content/R4-S11] A 400 at the answer is the changed item with Reload', async () => {
  for (const code of ['TOO_SHORT', 'TOO_LONG']) {
    // given a 400 at `answer`, and a lesson whose reload has other content
    let loads = 0
    let reads = 0
    backend(
      () => {
        loads += 1
        return loads === 1
          ? lesson()
          : Response.json({
              ...lessonBody,
              parts: [
                {
                  id: 'p2',
                  title: 'Practice',
                  items: [
                    {
                      id: 'i3',
                      type: 'gap-fill',
                      title: 'Colours',
                      content: gapContent(3),
                    },
                  ],
                },
              ],
            })
      },
      {
        [ANSWERS]: () => {
          reads += 1
          return Response.json(
            reads === 1 ? [] : [entryOf('i3', { answer: ['a', 'b', 'c'] })],
          )
        },
        [PUT_I3]: () =>
          withErrors(400, 'VALIDATION_FAILED', [{ field: 'answer', code }]),
      },
    )
    const view = open()
    await ready()
    const input = screen.getAllByRole('textbox')[1] as HTMLInputElement
    fireEvent.change(input, { target: { value: 'typed' } })
    const send = sendOfSecond()
    send.focus()

    // when
    fireEvent.click(send)

    // then the danger banner and Reload, focus on "Check", the typed answer kept
    const alert = await banner(en.studentLesson.answerInvalid)
    expect(alert).toBeTruthy()
    const reload = screen.getByRole('button', { name: en.studentLesson.reload })
    expect(
      screen.getAllByRole('textbox')[1].getAttribute('aria-invalid'),
    ).toBeNull()
    expect(document.activeElement).toBe(sendOfSecond())
    expect((screen.getAllByRole('textbox')[1] as HTMLInputElement).value).toBe(
      'typed',
    )

    // and Reload reads both again, shows the new content and stored answers, focus on the h1
    fireEvent.click(reload)
    await waitFor(() => expect(screen.getAllByRole('textbox')).toHaveLength(3))
    expect(
      (screen.getAllByRole('textbox') as HTMLInputElement[]).map(
        (i) => i.value,
      ),
    ).toEqual(['a', 'b', 'c'])
    expect(screen.queryByText(en.studentLesson.answerInvalid)).toBeNull()
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { level: 1 }),
    )
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-student-content/R4-S10] Unit marks drawn while focus was elsewhere do not leave a banner after the next success', async () => {
  // given a 400 at a gap that lands while the student has focused a control outside the form
  const one = {
    ...lessonBody,
    parts: [
      {
        id: 'p1',
        title: 'Practice',
        items: [
          { id: 'i3', type: 'gap-fill', title: null, content: gapContent(3) },
        ],
      },
    ],
  }
  const first = pending()
  let sends = 0
  let stored = false
  backend(() => Response.json(one), {
    [PUT_I3]: () => {
      sends += 1
      return sends === 1
        ? (first.promise as unknown as Response)
        : Response.json({ itemId: 'i3', result: 'correct', submittedAt: SENT })
    },
    [ANSWERS]: () =>
      Response.json(
        stored
          ? [
              entryOf('i3', {
                result: 'correct',
                answer: ['a', 'b', 'c'],
                marks: ['correct', 'correct', 'correct'],
                acceptedAnswers: [[], [], []],
              }),
            ]
          : [],
      ),
  })
  open()
  await ready()
  fireEvent.click(sendButtons()[0])
  const outside = screen.getAllByRole('link')[0]
  outside.focus()
  vi.mocked(Element.prototype.scrollIntoView).mockClear()
  first.finish(
    withErrors(400, 'VALIDATION_FAILED', [
      { field: 'answer[1]', code: 'TOO_LONG' },
    ]) as Response,
  )
  await screen.findByText(
    'Gap 2: the answer is too long: at most 200 characters.',
  )
  expect(document.activeElement).toBe(outside)
  expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()

  // when the student sends again and it succeeds
  stored = true
  screen.getAllByRole('textbox')[1].focus()
  fireEvent.click(sendButtons()[0])

  // then the result shows and no "could not be sent" banner appears
  await waitFor(() => expect(puts()).toHaveLength(2))
  await screen.findAllByText(en.studentLesson.result.correct)
  await act(async () => {})
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByText(en.studentLesson.sendFailed)).toBeNull()
})

test('[web-student-content/R4-S11] Send is held while Reload runs', async () => {
  // given the changed-item banner and a Reload that stays pending
  const slow = pending()
  let loads = 0
  backend(
    () => {
      loads += 1
      return loads === 1 ? lesson() : (slow.promise as unknown as Response)
    },
    {
      [PUT_I3]: () =>
        withErrors(400, 'VALIDATION_FAILED', [
          { field: 'answer', code: 'TOO_SHORT' },
        ]),
    },
  )
  open()
  await ready()
  fireEvent.click(sendOfSecond())
  await banner(en.studentLesson.answerInvalid)
  expect(puts()).toHaveLength(1)

  // when Reload is pressed
  fireEvent.click(screen.getByRole('button', { name: en.studentLesson.reload }))
  await waitFor(() => expect(loads).toBe(2))

  // then Check is disabled and a submit sends nothing
  expect(sendOfSecond().disabled).toBe(true)
  const form = sendOfSecond().closest('form') as HTMLFormElement
  fireEvent.submit(form)
  await act(async () => {})
  expect(puts()).toHaveLength(1)
  slow.finish(lesson())
})

test('[web-student-content/R4-S12] A 404 on send reads the lesson again', async () => {
  for (const run of ['gone', 'there', 'failed'] as const) {
    // given a 404 on send and a re-read of the lesson by the run
    let loads = 0
    backend(
      () => {
        loads += 1
        if (loads === 1) return lesson()
        if (run === 'gone') return problem(404, 'NOT_FOUND')
        return run === 'there' ? lesson() : failing()
      },
      { [PUT_I3]: () => problem(404, 'NOT_FOUND') },
    )
    const view = open()
    await ready()
    fireEvent.change(screen.getAllByRole('textbox')[1], {
      target: { value: 'typed' },
    })
    const send = sendOfSecond()
    send.focus()

    // when
    fireEvent.click(send)

    if (run === 'gone') {
      // then the not-available state, focus on the h1
      await banner(en.studentLesson.notFound)
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 1 }),
      )
      expect(screen.queryAllByRole('textbox')).toHaveLength(0)
    } else {
      // then the banner, the typed answer kept, focus on "Check"
      expect((await banner(en.studentLesson.sendFailed))?.textContent).toBe(
        en.studentLesson.sendFailed,
      )
      expect(screen.queryByText(en.studentLesson.notFound)).toBeNull()
      expect(
        (screen.getAllByRole('textbox')[1] as HTMLInputElement).value,
      ).toBe('typed')
      expect(document.activeElement).toBe(sendOfSecond())
      expect(sendOfSecond().disabled).toBe(false)
    }
    expect(loads).toBe(2)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-student-content/R4-S13] A locked answer, a too large body and other failures are banners', async () => {
  // the 409 run is the locked state of R8-S8, with no banner (R8-S9)
  {
    backend(lesson, { [PUT_I3]: () => problem(409, 'HOMEWORK_LOCKED') })
    const view = open()
    await ready()
    fireEvent.change(screen.getAllByRole('textbox')[1], {
      target: { value: 'typed' },
    })
    const send = sendOfSecond()
    send.focus()

    fireEvent.click(send)

    const line = await screen.findByText(en.studentLesson.locked)
    expect(line.closest('[role="status"]')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(sendButtons()).toHaveLength(1)
    const input = screen.getAllByRole('textbox')[1] as HTMLInputElement
    expect(input.value).toBe('typed')
    expect(input.disabled).toBe(true)
    expect(document.activeElement).toBe(line.closest('[tabindex="-1"]'))
    expect(document.activeElement).not.toBe(document.body)
    view.unmount()
    fetchMock.mockReset()
  }
  const runs: [() => Response | Promise<Response>, string][] = [
    [() => problem(413, 'FILE_TOO_LARGE'), en.studentLesson.tooLarge],
    [failing, en.studentLesson.sendFailed],
    [
      () => Promise.reject(new TypeError('network')),
      en.studentLesson.sendFailed,
    ],
  ]
  for (const [reply, text] of runs) {
    // given
    backend(lesson, { [PUT_I3]: reply as () => Response })
    const view = open()
    await ready()
    fireEvent.change(screen.getAllByRole('textbox')[1], {
      target: { value: 'typed' },
    })
    const send = sendOfSecond()
    send.focus()

    // when
    fireEvent.click(send)

    // then the banner sits between the View and the send row; the answer stays
    const alert = await banner(text)
    expect(alert).toBeTruthy()
    const form = alert!.closest('form')!
    const nodes = Array.from(
      form.querySelectorAll('input, [role="alert"], button'),
    )
    expect(nodes.indexOf(alert!)).toBeGreaterThan(
      nodes.indexOf(form.querySelectorAll('input')[1]),
    )
    expect(nodes.indexOf(alert!)).toBeLessThan(
      nodes.indexOf(within(form).getByRole('button', { name: 'Check' })),
    )
    expect((screen.getAllByRole('textbox')[1] as HTMLInputElement).value).toBe(
      'typed',
    )
    expect(document.activeElement).toBe(sendOfSecond())
    expect(sendOfSecond().disabled).toBe(false)

    // and the banner clears when the next send starts
    const held = pending()
    backend(lesson, { [PUT_I3]: () => held.promise as unknown as Response })
    fireEvent.click(sendOfSecond())
    await waitFor(() => expect(screen.queryByText(text)).toBeNull())
    held.finish(
      Response.json({ itemId: 'i3', result: 'wrong', submittedAt: SENT }),
    )
    await waitFor(() => expect(screen.queryByText('Checking…')).toBeNull())
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-student-content/R4-S14] A failed answers read holds the frames', async () => {
  // given the lesson read, the answers failing, then a held retry
  let reads = 0
  const held = pending()
  backend(lesson, {
    [ANSWERS]: () => {
      reads += 1
      if (reads === 1) return failing()
      if (reads === 2) return held.promise as unknown as Response
      return failing()
    },
  })

  // when
  open()
  await ready()

  // then the lesson text, the alert with Try again and every frame held
  expect(screen.getByText('hello')).toBeTruthy()
  const alert = screen
    .getByText(en.studentLesson.answersFailed)
    .closest('[role="alert"]')
  expect(alert).toBeTruthy()
  const inputs = screen.getAllByRole('textbox') as HTMLInputElement[]
  expect(inputs.every((input) => input.disabled)).toBe(true)
  for (const button of sendButtons() as HTMLButtonElement[]) {
    expect(button.disabled).toBe(true)
    expect(button.getAttribute('aria-busy')).toBeNull()
    expect(button.textContent).toBe('Check')
  }
  fireEvent.click(sendButtons()[0])
  fireEvent.submit(document.querySelector('form')!)
  expect(puts()).toHaveLength(0)

  // and while the retry is pending focus stays on Try again
  const retry = tryAgain()
  retry.focus()
  fireEvent.click(retry)
  await waitFor(() => expect(reads).toBe(2))
  expect(document.activeElement).toBe(retry)
  expect(retry.getAttribute('aria-disabled')).toBe('true')

  // and a successful retry fills the inputs, releases the frames, focus on the h1
  held.finish(Response.json([entryOf('i3', { answer: ['a', 'b'] })]))
  await waitFor(() =>
    expect(
      (screen.getAllByRole('textbox') as HTMLInputElement[]).map(
        (i) => i.value,
      ),
    ).toEqual(['', 'a', 'b']),
  )
  expect(screen.queryByText(en.studentLesson.answersFailed)).toBeNull()
  expect((sendButtons() as HTMLButtonElement[]).every((b) => !b.disabled)).toBe(
    true,
  )
  expect(
    (screen.getAllByRole('textbox') as HTMLInputElement[]).every(
      (i) => !i.disabled,
    ),
  ).toBe(true)
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
})

test('[web-student-content/R4-S14] A failed retry keeps the alert and focus; a 404 retry is not available', async () => {
  // given the answers failing on the open and on the first retry
  let reads = 0
  backend(lesson, {
    [ANSWERS]: () => {
      reads += 1
      return reads <= 2 ? failing() : problem(404, 'NOT_FOUND')
    },
  })
  open()
  await ready()

  // when the retry fails
  const retry = tryAgain()
  retry.focus()
  fireEvent.click(retry)
  await waitFor(() => expect(reads).toBe(2))
  await waitFor(() => expect(retry.getAttribute('aria-disabled')).toBeNull())

  // then the alert and the held frames stay, focus on Try again
  expect(screen.getByText(en.studentLesson.answersFailed)).toBeTruthy()
  expect(document.activeElement).toBe(tryAgain())
  expect((sendButtons()[0] as HTMLButtonElement).disabled).toBe(true)

  // and a retry answering 404 is the not-available state, focus on the h1
  fireEvent.click(tryAgain())
  await banner(en.studentLesson.notFound)
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
})

test('[web-student-content/R4-S16] An answer code with unit codes is the changed item', async () => {
  // given three gaps and a 400 with a code at the answer and one at a unit
  backend(
    () =>
      Response.json({
        ...lessonBody,
        parts: [
          {
            id: 'p1',
            title: 'Practice',
            items: [
              {
                id: 'i3',
                type: 'gap-fill',
                title: null,
                content: gapContent(3),
              },
            ],
          },
        ],
      }),
    {
      [PUT_I3]: () =>
        withErrors(400, 'VALIDATION_FAILED', [
          { field: 'answer', code: 'TOO_SHORT' },
          { field: 'answer[1]', code: 'TOO_LONG' },
        ]),
    },
  )
  open()
  await screen.findByText('Practice')
  await act(async () => {})
  fireEvent.change(screen.getAllByRole('textbox')[0], {
    target: { value: 'typed' },
  })
  sendButtons()[0].focus()

  // when
  fireEvent.click(sendButtons()[0])

  // then the banner with Reload, no mark, no unit message, focus on "Check", answers kept
  await banner(en.studentLesson.answerInvalid)
  expect(
    screen.getByRole('button', { name: en.studentLesson.reload }),
  ).toBeTruthy()
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(screen.queryByText(/Gap 2: the answer/)).toBeNull()
  expect(document.activeElement).toBe(sendButtons()[0])
  expect((screen.getAllByRole('textbox')[0] as HTMLInputElement).value).toBe(
    'typed',
  )
})

test('[web-student-content/R4-S17] A 400 that maps to nothing is the generic banner', async () => {
  const runs = [
    () =>
      withErrors(400, 'VALIDATION_FAILED', [
        { field: 'answer[5]', code: 'TOO_LONG' },
      ]),
    () => problem(400, 'VALIDATION_FAILED'),
  ]
  for (const reply of runs) {
    // given two gaps and a 400 at a unit past them, or with no list
    backend(lesson, { [PUT_I3]: reply })
    const view = open()
    await ready()
    fireEvent.change(screen.getAllByRole('textbox')[1], {
      target: { value: 'typed' },
    })
    sendOfSecond().focus()

    // when
    fireEvent.click(sendOfSecond())

    // then the generic banner, nothing marked, focus on "Check", answer kept, button idle
    expect((await banner(en.studentLesson.sendFailed))?.textContent).toBe(
      en.studentLesson.sendFailed,
    )
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(document.activeElement).toBe(sendOfSecond())
    expect((screen.getAllByRole('textbox')[1] as HTMLInputElement).value).toBe(
      'typed',
    )
    expect(sendOfSecond().disabled).toBe(false)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-student-content/R4-S17] A 400 that maps to nothing is the generic banner even when the student has focused another control', async () => {
  // given a held send, and focus moved outside the form before the 400 at a unit past the gaps
  const first = pending()
  backend(lesson, { [PUT_I3]: () => first.promise as unknown as Response })
  open()
  await ready()
  const send = sendOfSecond()
  fireEvent.click(send)
  const outside = screen.getAllByRole('link')[0]
  outside.focus()

  // when the 400 lands
  first.finish(
    withErrors(400, 'VALIDATION_FAILED', [
      { field: 'answer[5]', code: 'TOO_LONG' },
    ]) as Response,
  )

  // then the generic banner is shown, nothing is marked, focus stays where the student put it
  expect((await banner(en.studentLesson.sendFailed))?.textContent).toBe(
    en.studentLesson.sendFailed,
  )
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(document.activeElement).toBe(outside)
  expect(sendOfSecond().disabled).toBe(false)
})

// A stand-in entry whose answer is `{mediaIds}` and whose View marks the unit of each index it
// receives in `errors` (web-student-content R4-S20).
const mediaEntry = {
  ...theoryEntry,
  code: 'media-units',
  project: () => ({}),
  View: ({
    answer,
    onAnswer,
    errors,
  }: {
    answer?: string[]
    onAnswer?: (value: string[]) => void
    errors?: Readonly<Record<number, readonly string[]>>
  }) => {
    const value = answer ?? ['', '', '']
    return (
      <div>
        {value.map((text, at) => (
          <input
            key={at}
            aria-label={`Unit ${at + 1}`}
            value={text}
            aria-invalid={errors?.[at] ? true : undefined}
            onChange={(event) =>
              onAnswer?.(
                value.map((old, to) => (to === at ? event.target.value : old)),
              )
            }
          />
        ))}
      </div>
    )
  },
  AnswerResult: () => null,
  answerBody: (value: string[]) => ({ mediaIds: value }),
} as unknown as AnyItemTypeEntry

test('[web-student-content/R4-S20] A 400 at mediaIds[i] is shown at unit i like a 400 at answer[i]', async () => {
  const runs = [
    {
      errors: [{ field: 'mediaIds[1]', code: 'INVALID_FORMAT' }],
      marked: 1,
      banner: null,
    },
    {
      errors: [{ field: 'mediaIds[5]', code: 'INVALID_FORMAT' }],
      marked: null,
      banner: en.studentLesson.sendFailed,
    },
    {
      errors: [{ field: 'mediaIds', code: 'TOO_LONG' }],
      marked: null,
      banner: en.studentLesson.sendFailed,
    },
    {
      errors: [
        { field: 'mediaIds[1]', code: 'INVALID_FORMAT' },
        { field: 'answer', code: 'TOO_SHORT' },
      ],
      marked: null,
      banner: en.studentLesson.answerInvalid,
    },
  ]
  for (const run of runs) {
    // given an item of the stub entry whose three units hold typed text, and a 400 at `run`
    const body = {
      id: '5',
      title: 'Greetings',
      parts: [
        {
          id: 'p1',
          title: 'Practice',
          items: [{ id: 'a1', type: 'media-units', title: null, content: {} }],
        },
      ],
    }
    let reply: () => Response = () =>
      withErrors(400, 'VALIDATION_FAILED', run.errors)
    backend(() => Response.json(body), {
      [`${LESSON}/items/a1/answer`]: () => reply(),
    })
    const view = open(fromLink, { types: [...ITEM_TYPES, mediaEntry] })
    await ready()
    const units = () =>
      ['Unit 1', 'Unit 2', 'Unit 3'].map(
        (name) => screen.getByRole('textbox', { name }) as HTMLInputElement,
      )
    fireEvent.change(units()[0], { target: { value: 'kept' } })
    sendButtons()[0].focus()

    // when the student sends
    fireEvent.click(sendButtons()[0])

    // then the PUT body is `{mediaIds}` and the 400 is read as the spec says
    await waitFor(() => expect(puts()).toHaveLength(1))
    expect(JSON.parse((puts()[0][1] as RequestInit).body as string)).toEqual({
      mediaIds: ['kept', '', ''],
    })
    const at = run.marked
    if (at !== null) {
      // the View received `{1: ['INVALID_FORMAT']}`: unit 2 is marked and focused, no banner
      await waitFor(() =>
        expect(units()[at].getAttribute('aria-invalid')).toBe('true'),
      )
      expect(document.querySelectorAll('[aria-invalid="true"]')).toHaveLength(1)
      expect(document.activeElement).toBe(units()[at])
      expect(screen.queryByRole('alert')).toBeNull()
      expect(units()[0].value).toBe('kept')

      // and the mark leaves when the next send starts
      const held = pending()
      reply = () => held.promise as unknown as Response
      fireEvent.click(sendButtons()[0])
      await waitFor(() =>
        expect(units()[at].getAttribute('aria-invalid')).toBeNull(),
      )
      held.finish(
        Response.json({ itemId: 'a1', result: 'unchecked', submittedAt: SENT }),
      )
    } else {
      // nothing is drawn: the banner of the run is shown, no unit is marked, the answer stays
      expect((await banner(run.banner!))?.textContent).toBe(run.banner)
      expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
      expect(units()[0].value).toBe('kept')
      if (run.banner === en.studentLesson.sendFailed) {
        expect(document.activeElement).toBe(sendButtons()[0])
      }
    }
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-student-content/R4-S5] The result of a PUT alone stays with aria-busy and a held Try again while the next send runs', async () => {
  // given a 200 whose re-read failed, so the item result stands alone with "Try again"
  let reads = 0
  const second = pending()
  let sends = 0
  backend(lesson, {
    [ANSWERS]: () => {
      reads += 1
      return reads === 2 ? failing() : Response.json([])
    },
    [PUT_I3]: () => {
      sends += 1
      return sends === 1
        ? Response.json({ itemId: 'i3', result: 'correct', submittedAt: SENT })
        : (second.promise as unknown as Response)
    },
  })
  open()
  await ready()
  fireEvent.click(sendOfSecond())
  const text = await screen.findByText(en.studentLesson.resultLoadFailed)
  const block = text.closest('[aria-busy], div')!.parentElement!
  expect(block.hasAttribute('aria-busy')).toBe(false)

  // when the student edits the answer, which brings the button back, sends again and the
  // PUT is held
  const form = text.closest('form')!
  fireEvent.change(within(form).getAllByRole('textbox')[0], {
    target: { value: 'x' },
  })
  fireEvent.click(sendOfSecond())
  await screen.findByText(en.studentLesson.checking)

  // then the block has aria-busy and "Try again" ignores presses
  const retry = tryAgain()
  expect(block.getAttribute('aria-busy')).toBe('true')
  expect(retry.getAttribute('aria-disabled')).toBe('true')
  fireEvent.click(retry)
  expect(reads).toBe(2)
  second.finish(
    Response.json({
      itemId: 'i3',
      result: 'correct',
      submittedAt: SENT,
    }) as Response,
  )
  await waitFor(() => expect(reads).toBe(3))
})

test('[web-student-content/R5-S8] An unknown result shows no item result line and the rest of the item stays', async () => {
  // given an answers entry whose result is the string "other"
  backend(lesson, {
    [ANSWERS]: () =>
      Response.json([
        entryOf('i3', {
          result: 'other',
          answer: ['a', 'b'],
          marks: ['correct', 'wrong'],
          acceptedAnswers: [['a'], ['c']],
        }),
      ]),
  })
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {})

  // when
  open()
  await ready()

  // then no item result line, the inputs, "Check" and the marks are shown, nothing throws
  for (const word of Object.values(en.studentLesson.result)) {
    // (the visually hidden words of the marks are not the item line)
    expect(
      screen
        .queryAllByText(word)
        .filter((node) => node.parentElement?.tagName === 'P'),
    ).toHaveLength(0)
  }
  expect((screen.getAllByRole('textbox')[2] as HTMLInputElement).value).toBe(
    'b',
  )
  expect(sendOfSecond().disabled).toBe(false)
  expect(marksOf(sendOfSecond().closest('form')!)).toEqual([right, wrong('c')])
  expect(screen.queryByText(en.studentLesson.unsupported)).toBeNull()
  expect(logged).not.toHaveBeenCalled()
  logged.mockRestore()
})

// The item of R5-S2: "cat" is right, "dog" is not.
const catDog = (over: Record<string, unknown> = {}) =>
  entryOf('i3', {
    answer: ['cat', 'dog'],
    marks: ['correct', 'wrong'],
    acceptedAnswers: [
      ['cat', 'kitty'],
      ['mat', 'rug'],
    ],
    ...over,
  })
const catDogMarks = [right, wrong('mat or rug')]

const gapsOf = (form: Element) =>
  within(form as HTMLElement).getAllByRole('textbox') as HTMLInputElement[]

async function openSecond(routes: Record<string, Handler>) {
  backend(lesson, routes)
  const view = open()
  await ready()
  return view.container.querySelectorAll('form')[1]
}

test('[web-student-content/R5-S11] Only the edited gap loses its mark after a right answer', async () => {
  // given a gap fill of two right gaps
  const form = await openSecond({
    [ANSWERS]: () =>
      Response.json([
        catDog({
          result: 'correct',
          marks: ['correct', 'correct'],
          acceptedAnswers: [['cat'], ['dog']],
        }),
      ]),
  })
  expect(marksOf(form)).toEqual([right, right])

  // when one gap is edited
  fireEvent.change(gapsOf(form)[1], { target: { value: 'do' } })

  // then it alone loses the mark, under the previous-answer line and "Check"
  expect(marksOf(form)).toEqual([right, ''])
  expect(resultBlock(form).firstElementChild?.textContent).toBe(
    en.studentLesson.previousResult,
  )
  expect(within(form).getByRole('button', { name: 'Check' })).toBeTruthy()
})

test('[web-student-content/R5-S12] A unit error wins over the mark until the next send', async () => {
  // given the item with its marks and a PUT answering 400 at the second gap, then held
  const held = pending()
  let sends = 0
  const form = await openSecond({
    [ANSWERS]: () => Response.json([catDog()]),
    [PUT_I3]: () => {
      sends += 1
      return sends === 1
        ? withErrors(400, 'VALIDATION_FAILED', [
            { field: 'answer[1]', code: 'TOO_LONG' },
          ])
        : (held.promise as never)
    },
  })
  const gap2 = gapsOf(form)[1]
  const check = () => within(form).getByRole('button', { name: 'Check' })

  // when
  fireEvent.click(check())
  await waitFor(() => expect(gap2.getAttribute('aria-invalid')).toBe('true'))

  // then the second gap shows the error and no mark, the first keeps its own
  await waitFor(() => expect(document.activeElement).toBe(gap2))
  const marks = marksOf(form)
  expect(marks[0]).toBe(right)
  expect(marks[1]).toContain('Gap 2')
  expect(marks[1]).not.toContain('Not correct')
  expect(within(form).queryByText(/Right answer/)).toBeNull()
  expect(gap2.parentElement!.querySelector('svg')).toBeNull()

  // and the same text again leaves the error and no mark
  fireEvent.change(gap2, { target: { value: 'dogs' } })
  fireEvent.change(gap2, { target: { value: 'dog' } })
  expect(gap2.getAttribute('aria-invalid')).toBe('true')
  expect(within(form).queryByText(/Right answer/)).toBeNull()

  // and the next send drops the error: the mark is back
  fireEvent.click(check())
  await waitFor(() => expect(gap2.getAttribute('aria-invalid')).toBeNull())
  expect(marksOf(form)).toEqual(catDogMarks)
})

test('[web-student-content/R5-S13] Marks held back by the backend show nothing', async () => {
  // given an answered item whose marks and right answers are null
  const form = await openSecond({
    [ANSWERS]: () =>
      Response.json([catDog({ marks: null, acceptedAnswers: null })]),
  })

  // then no gap has a mark, an icon or a right answer, and the result line stands alone
  expect(marksOf(form)).toEqual(['', ''])
  expect(gapsOf(form)[0].closest('p')!.querySelector('svg')).toBeNull()
  expect(within(form).queryByText(/Right answer/)).toBeNull()
  expect(resultBlock(form).textContent).toBe(en.studentLesson.result.wrong)
  expect(within(form).queryByRole('list')).toBeNull()
})

test('[web-student-content/R5-S13] A partial result shows no mark until the answers are read', async () => {
  // given marks on the page, a new send answering 200 and a re-read failing once
  let reads = 0
  const form = await openSecond({
    [ANSWERS]: () => {
      reads += 1
      return reads === 2 ? failing() : Response.json([catDog()])
    },
    [PUT_I3]: () =>
      Response.json({ itemId: 'i3', result: 'wrong', submittedAt: SENT }),
  })
  expect(marksOf(form)).toEqual(catDogMarks)

  // when
  fireEvent.click(within(form).getByRole('button', { name: 'Check' }))
  await screen.findByText(en.studentLesson.resultLoadFailed)

  // then no gap is marked, the older marks belonging to an older send
  expect(marksOf(form)).toEqual(['', ''])
  expect(within(form).queryByText(/Right answer/)).toBeNull()

  // and a successful retry shows the marks of the new read
  fireEvent.click(tryAgain())
  await waitFor(() => expect(marksOf(form)).toEqual(catDogMarks))
})

test.each(['held', 'failed'] as const)(
  '[web-student-content/R5-S14] A send that is %s keeps the marks of the unchanged gaps',
  async (outcome) => {
    // given the second gap changed
    const held = pending()
    const form = await openSecond({
      [ANSWERS]: () => Response.json([catDog()]),
      [PUT_I3]: () =>
        outcome === 'held' ? (held.promise as never) : failing(),
    })
    fireEvent.change(gapsOf(form)[1], { target: { value: 'dogs' } })

    // when
    fireEvent.click(within(form).getByRole('button', { name: 'Check' }))

    // then the first gap keeps its mark and the second has none
    if (outcome === 'held') {
      await screen.findByText(en.studentLesson.checking)
    } else {
      await screen.findByText(en.studentLesson.sendFailed)
    }
    expect(marksOf(form)).toEqual([right, ''])
  },
)

test('[web-student-content/R5-S14] After a 200 and the re-read both gaps are marked from the new read', async () => {
  let sent = false
  const form = await openSecond({
    [ANSWERS]: () =>
      Response.json([
        sent
          ? catDog({
              result: 'correct',
              answer: ['cat', 'dogs'],
              marks: ['correct', 'correct'],
              acceptedAnswers: [['cat'], ['dogs']],
            })
          : catDog(),
      ]),
    [PUT_I3]: () => {
      sent = true
      return Response.json({
        itemId: 'i3',
        result: 'correct',
        submittedAt: SENT,
      })
    },
  })
  fireEvent.change(gapsOf(form)[1], { target: { value: 'dogs' } })
  fireEvent.click(within(form).getByRole('button', { name: 'Check' }))
  await waitFor(() => expect(marksOf(form)).toEqual([right, right]))
})

test('[web-student-content/R5-S15] "Answer again" clears the marks', async () => {
  // given the item with its marks
  const form = await openSecond({
    [ANSWERS]: () => Response.json([catDog()]),
    [PUT_I3]: () => new Response(null, { status: 204 }),
  })
  expect(marksOf(form)).toEqual(catDogMarks)

  // when the restart is confirmed
  fireEvent.click(within(form).getByRole('button', { name: /^Answer again/ }))
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Answer again',
    }),
  )
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

  // then the empty gaps have no mark, icon, right answer or description
  const again = document.querySelectorAll('form')[1]
  expect(gapsOf(again).map((input) => input.value)).toEqual(['', ''])
  expect(
    gapsOf(again).map((input) => input.getAttribute('aria-describedby')),
  ).toEqual([null, null])
  expect(gapsOf(again)[0].closest('p')!.querySelector('svg')).toBeNull()
  expect(within(again).queryByText(/Right answer/)).toBeNull()
})

test('[web-student-content/R5-S15] A locked item keeps its marks', async () => {
  const form = await openSecond({
    [ANSWERS]: () => Response.json([catDog({ locked: true })]),
  })
  expect(gapsOf(form).map((input) => input.disabled)).toEqual([true, true])
  expect(marksOf(form)).toEqual(catDogMarks)
  expect(gapsOf(form)[0].closest('p')!.querySelectorAll('svg')).toHaveLength(2)
})

test('[web-student-content/R5-S19] A type that does not mark in place keeps its list and gets no checked result', async () => {
  // given a stub type with a list and no `marksInView`, and gap fill, on one page
  const seen: unknown[] = []
  const stub = {
    ...theoryEntry,
    code: 'quiz',
    View: (props: { checked?: unknown }) => {
      seen.push(props.checked)
      return <p>Quiz view</p>
    },
    AnswerResult: Rows,
  } as AnyItemTypeEntry
  const gapFill = ITEM_TYPES.find((type) => type.code === 'gap-fill')!
  backend(
    () =>
      Response.json({
        id: '5',
        title: 'Greetings',
        parts: [
          {
            id: 'p1',
            title: 'Practice',
            items: [
              { id: 'q1', type: 'quiz', title: 'Quiz', content: {} },
              {
                id: 'i3',
                type: 'gap-fill',
                title: 'Gaps',
                content: gapContent(2),
              },
            ],
          },
        ],
      }),
    { [ANSWERS]: () => Response.json([entryOf('q1'), catDog()]) },
  )

  // when
  const { container } = open(fromLink, { types: [stub, gapFill] })
  await screen.findByText('Practice')
  await act(async () => {})

  // then the stub shows its list under the word and its View is given no checked result
  const [quiz, gaps] = forms(container)
  expect([...resultBlock(quiz).children].map((child) => child.tagName)).toEqual(
    ['DIV', 'OL'],
  )
  expect(seen.length).toBeGreaterThan(0)
  expect(seen.every((checked) => checked === undefined)).toBe(true)
  // and gap fill shows marks and no list
  expect(marksOf(gaps)).toEqual(catDogMarks)
  expect(within(gaps).queryByRole('list')).toBeNull()
})

test('[web-student-content/R4-S13] The error copy exists in both languages', () => {
  // the locked key holds the line of R8-S8, not a banner
  expect(en.studentLesson.locked).toBe('This item is in homework you sent')
  // Vitest reads one-letter Russian words with a plain space (vite.config.ts)
  expect(ru.studentLesson.locked).toBe(
    'Этот элемент входит в отправленное домашнее задание',
  )
  for (const key of [
    'answersFailed',
    'sendFailed',
    'tooLarge',
    'locked',
    'answerInvalid',
    'reload',
    'resultLoadFailed',
  ] as const) {
    expect(en.studentLesson[key]).not.toBe('')
    expect(ru.studentLesson[key]).not.toBe('')
  }
})

// --- The locked state (web-student-content R8-S8, R8-S9) ---

// Four gap-fill items of one homework: the first is locked, the second and third are
// answered and not locked (`locked` false, no `locked`), the fourth has no entry.
const fourItems = () =>
  Response.json({
    ...lessonBody,
    parts: [
      {
        id: 'p1',
        title: 'Practice',
        items: ['a', 'b', 'c', 'd'].map((id) => ({
          id,
          type: 'gap-fill',
          title: `Item ${id}`,
          content: gapContent(1),
        })),
      },
    ],
  })

test.each([
  { language: 'en', copy: en },
  { language: 'ru', copy: ru },
])(
  '[web-student-content/R8-S8] A locked item is read-only with one line ($language)',
  async ({ language, copy }) => {
    // given the answers read
    await setUiLanguage(language as 'en' | 'ru')
    const { locked: _drop, ...noLocked } = entryOf('c')
    void _drop
    backend(fourItems, {
      [ANSWERS]: () =>
        Response.json([
          entryOf('a', { locked: true, answer: ['was'] }),
          entryOf('b', { locked: false }),
          noLocked,
        ]),
    })

    // when
    const { container } = open()
    await screen.findByText('Item d')
    await act(async () => {})

    // then the locked item is disabled with its answer, no button, the line and its result
    const [a, b, c, d] = [...container.querySelectorAll('form')]
    const input = within(a).getByRole('textbox') as HTMLInputElement
    expect(input.value).toBe('was')
    expect(input.disabled).toBe(true)
    expect(within(a).queryByRole('button')).toBeNull()
    const line = within(a).getByText(copy.studentLesson.locked)
    expect(line.closest('[role="status"]')).toBeTruthy()
    expect(line.closest('[tabindex="-1"]')).toBeTruthy()
    expect(line.closest('[role="alert"]')).toBeNull()
    expect(
      within(a).getAllByText(copy.studentLesson.result.wrong).length,
    ).toBeGreaterThan(0)
    // and the others are the normal frame, with Check
    for (const form of [b, c, d]) {
      expect(within(form).queryByText(copy.studentLesson.locked)).toBeNull()
      expect(
        (within(form).getByRole('textbox') as HTMLInputElement).disabled,
      ).toBe(false)
      expect(
        within(form).getByRole('button', { name: copy.studentLesson.check }),
      ).toBeTruthy()
    }
    // and the locked item has no tab stop
    expect(a.querySelectorAll('[tabindex]:not([tabindex="-1"])')).toHaveLength(
      0,
    )
  },
)

test('[web-student-content/R8-S8] A failed answers read shows no line', async () => {
  backend(fourItems, { [ANSWERS]: failing })
  open()
  await screen.findByText('Item d')
  expect(screen.queryByText(en.studentLesson.locked)).toBeNull()
})

test.each([
  { name: 'an item with no stored answer', stored: false },
  { name: 'an answered item that was not locked', stored: true },
])(
  '[web-student-content/R8-S9] A 409 on a send switches $name to the locked state',
  async ({ stored }) => {
    // given the item "a" with an answer typed and a PUT answering 409
    backend(fourItems, {
      [ANSWERS]: () => Response.json(stored ? [entryOf('a')] : []),
      [`${LESSON}/items/a/answer`]: () => problem(409, 'HOMEWORK_LOCKED'),
    })
    const { container } = open()
    await screen.findByText('Item d')
    await act(async () => {})
    const form = container.querySelectorAll('form')[0]
    const input = within(form).getByRole('textbox') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'typed' } })
    const reads = calls(ANSWERS).length
    const lessonReads = calls(LESSON).length

    // when
    fireEvent.click(within(form).getByRole('button', { name: 'Check' }))

    // then the locked state at once, the typed text kept, no banner, no read
    const line = await within(form).findByText(en.studentLesson.locked)
    expect(input.value).toBe('typed')
    expect(input.disabled).toBe(true)
    expect(within(form).queryByRole('button')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(calls(ANSWERS)).toHaveLength(reads)
    expect(calls(LESSON)).toHaveLength(lessonReads)
    expect(
      within(form).queryAllByText(en.studentLesson.result.wrong).length > 0,
    ).toBe(stored)
    // and focus is on the line wrapper, not on the body
    expect(document.activeElement).toBe(line.closest('[tabindex="-1"]'))
  },
)

test.each([
  { run: 'the re-read after a 200', failFirst: false },
  { run: 'the Try again re-read of R4-S9', failFirst: true },
])(
  '[web-student-content/R8-S9] $run that returns the entry locked switches the item to the locked state',
  async ({ failFirst }) => {
    // given a send answered 200 and a re-read (or the retry) that holds `locked: true`
    let reads = 0
    backend(fourItems, {
      [ANSWERS]: () => {
        reads += 1
        if (reads === 1) return Response.json([])
        if (failFirst && reads === 2) return failing()
        return Response.json([entryOf('a', { locked: true })])
      },
      [`${LESSON}/items/a/answer`]: () =>
        Response.json({ itemId: 'a', result: 'wrong', submittedAt: SENT }),
    })
    const { container } = open()
    await screen.findByText('Item d')
    await act(async () => {})
    const form = container.querySelectorAll('form')[0]
    const input = within(form).getByRole('textbox') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'typed' } })
    within(form).getByRole('button', { name: 'Check' }).focus()

    // when
    fireEvent.click(within(form).getByRole('button', { name: 'Check' }))
    if (failFirst) {
      fireEvent.click(
        await within(form).findByRole('button', { name: en.ui.tryAgain }),
      )
    }

    // then the locked line, no button, and focus on the line wrapper, not on the body
    const line = await within(form).findByText(en.studentLesson.locked)
    expect(input.disabled).toBe(true)
    expect(within(form).queryByRole('button')).toBeNull()
    expect(document.activeElement).toBe(line.closest('[tabindex="-1"]'))
  },
)

// --- Start one item again (web-student-content R8-S1 to R8-S7) ---

const DELETE_A = `${LESSON}/items/a/answer`

// Answers a `DELETE` with `handler`, any other request as `backend` set it up.
function deleting(handler: Handler) {
  const base = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation((url: string, init?: RequestInit) =>
    init?.method === 'DELETE' ? Promise.resolve(handler()) : base(url, init),
  )
}

const deletes = () =>
  fetchMock.mock.calls.filter(
    (call) => (call[1] as RequestInit | undefined)?.method === 'DELETE',
  )
const noContent = () => new Response(null, { status: 204 })
const startAgain = (form: HTMLElement, name = 'Answer again') =>
  within(form).getByRole('button', { name })
const itemDialog = (copy = en) =>
  screen.getByRole('dialog', { name: copy.studentLesson.restart.item.title })
// The paragraphs that describe a confirmation.
const described = (dialog: HTMLElement) =>
  [
    ...document.getElementById(dialog.getAttribute('aria-describedby')!)!
      .children,
  ].map((paragraph) => paragraph.textContent)

// Items a (titled, answered), b (titled, answered, typed change), c (untitled, answered), d
// (no entry), e (locked) and a theory item.
const restartLesson = () =>
  Response.json({
    ...lessonBody,
    parts: [
      {
        id: 'p1',
        title: 'Practice',
        items: [
          ...['a', 'b', 'c', 'd', 'e'].map((id) => ({
            id,
            type: 'gap-fill',
            title: id === 'c' ? null : `Item ${id}`,
            content: gapContent(1),
          })),
          theoryItem,
        ],
      },
    ],
  })

async function openRestart(
  routes: Record<string, Handler> = {},
  options: Parameters<typeof backend>[0] = restartLesson,
) {
  backend(options, {
    [ANSWERS]: () =>
      Response.json([
        entryOf('a'),
        entryOf('b'),
        entryOf('c'),
        entryOf('e', { locked: true }),
      ]),
    ...routes,
  })
  const { container } = open()
  await screen.findByText('Item d')
  await act(async () => {})
  return [...container.querySelectorAll('form')]
}

test.each([
  { language: 'en', copy: en, name: 'Answer again: Item a' },
  { language: 'ru', copy: ru, name: 'Ответить заново: Item a' },
])(
  '[web-student-content/R8-S1] "Answer again" stands after the result block of an answered item that is not locked ($language)',
  async ({ language, copy, name }) => {
    // given
    await setUiLanguage(language as 'en' | 'ru')
    const word = copy.studentLesson.restart.item.action

    // when the page is shown
    const [a, b, c, d, e] = await openRestart()

    // then the titled and the untitled items have one muted button each, after the result
    const button = within(a).getByRole('button', { name })
    expect(button.textContent).toBe(word)
    expect(button.className).toContain('muted')
    const result = within(a).getAllByText(copy.studentLesson.result.wrong)[0]
    expect(
      result.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(within(c).getByRole('button', { name: word })).toBeTruthy()
    // and "Check" stays the only primary button of the item
    expect(within(a).getAllByRole('button')).toHaveLength(2)
    expect(
      within(a).getByRole('button', { name: copy.studentLesson.check })
        .className,
    ).toContain('primary')
    // and the item with no entry, the locked item and the theory item have none
    expect(within(d).queryByText(word)).toBeNull()
    expect(within(e).queryByText(word)).toBeNull()
    expect(within(b).getByRole('button', { name: /Item b/ })).toBeTruthy()
    expect(screen.getAllByText(word)).toHaveLength(3)
  },
)

test('[web-student-content/R8-S1] An item answered right has "Answer again" after its result and no primary button', async () => {
  // given an item whose stored answer is right
  const [a] = await openRestart({
    [ANSWERS]: () =>
      Response.json([entryOf('a', { result: 'correct', answer: ['go'] })]),
  })

  // then "Answer again" follows the result block and is the only button
  const button = startAgain(a, 'Answer again: Item a')
  const result = within(a).getByText(en.studentLesson.result.correct)
  expect(
    result.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(within(a).getAllByRole('button')).toEqual([button])
  expect(a.querySelector('button[type="submit"]')).toBeNull()
})

test('[web-student-content/R8-S4] After a 204 an item that was answered right has "Check" again, with focus', async () => {
  // given an item answered right, so with no button
  const [a] = await openRestart({
    [ANSWERS]: () =>
      Response.json([entryOf('a', { result: 'correct', answer: ['go'] })]),
  })
  expect(a.querySelector('button[type="submit"]')).toBeNull()
  deleting(noContent)

  // when the restart is confirmed
  fireEvent.click(startAgain(a, 'Answer again: Item a'))
  fireEvent.click(
    within(itemDialog()).getByRole('button', { name: 'Answer again' }),
  )

  // then "Check" is shown again and has focus
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await waitForFocus(within(a).getByRole('button', { name: 'Check' }))
})

test('[web-student-content/R8-S1] No "Answer again" while a send is in flight', async () => {
  // given an answered item
  const held = pending()
  const [a] = await openRestart()
  expect(startAgain(a, 'Answer again: Item a')).toBeTruthy()
  const base = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation((url: string, init?: RequestInit) =>
    init?.method === 'PUT' ? held.promise : base(url, init),
  )

  // when "Check" is pressed and the PUT is pending
  fireEvent.click(within(a).getByRole('button', { name: 'Check' }))

  // then the button is not rendered, and it is back once the send is over
  await waitFor(() =>
    expect(
      within(a).queryByText(en.studentLesson.restart.item.action),
    ).toBeNull(),
  )
  held.finish(
    Response.json({ itemId: 'a', result: 'wrong', submittedAt: SENT }),
  )
  await within(a).findByText(en.studentLesson.restart.item.action)
})

test('[web-student-content/R8-S1] No "Answer again" when the answers read failed', async () => {
  backend(restartLesson, { [ANSWERS]: failing })
  open()
  await screen.findByText('Item d')
  await act(async () => {})
  expect(screen.queryByText(en.studentLesson.restart.item.action)).toBeNull()
})

test('[web-student-content/R8-S1] No "Answer again" while Reload runs', async () => {
  // given an answered item whose send got the changed-item banner, and a Reload held
  const slow = pending()
  let loads = 0
  backend(
    () => {
      loads += 1
      return loads === 1
        ? restartLesson()
        : (slow.promise as unknown as Response)
    },
    {
      [ANSWERS]: () => Response.json([entryOf('a')]),
      [`${LESSON}/items/a/answer`]: () =>
        withErrors(400, 'VALIDATION_FAILED', [
          { field: 'answer', code: 'TOO_SHORT' },
        ]),
    },
  )
  const { container } = open()
  await screen.findByText('Item d')
  await act(async () => {})
  const a = container.querySelectorAll('form')[0]
  fireEvent.click(within(a).getByRole('button', { name: 'Check' }))
  await banner(en.studentLesson.answerInvalid)
  expect(startAgain(a, 'Answer again: Item a')).toBeTruthy()

  // when Reload is pressed and the read is in flight
  fireEvent.click(
    within(a).getByRole('button', { name: en.studentLesson.reload }),
  )
  await waitFor(() => expect(loads).toBe(2))

  // then the button is not rendered
  expect(within(a).queryByText(en.studentLesson.restart.item.action)).toBeNull()
  slow.finish(restartLesson())
  await act(async () => {})
})

async function restartConfirmedDuringReload(answer: () => Response) {
  // given the dialog open on an answered item (the only one) whose send got the banner
  document.cookie = 'XSRF-TOKEN=tok'
  onTestFinished(() => {
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
  })
  const slow = pending()
  const held = pending()
  let loads = 0
  backend(
    () => {
      loads += 1
      return loads === 1
        ? restartLesson()
        : (slow.promise as unknown as Response)
    },
    {
      [ANSWERS]: () => Response.json([entryOf('a')]),
      [`${LESSON}/items/a/answer`]: () =>
        withErrors(400, 'VALIDATION_FAILED', [
          { field: 'answer', code: 'TOO_SHORT' },
        ]),
    },
  )
  const { container } = open()
  await screen.findByText('Item d')
  await act(async () => {})
  const a = container.querySelectorAll('form')[0]
  fireEvent.click(within(a).getByRole('button', { name: 'Check' }))
  await banner(en.studentLesson.answerInvalid)
  deleting(() => held.promise as never)
  fireEvent.click(startAgain(a, 'Answer again: Item a'))

  // when Reload runs, the dialog is confirmed during the read, and the read ends first
  fireEvent.click(
    within(a).getByRole('button', { name: en.studentLesson.reload }),
  )
  await waitFor(() => expect(loads).toBe(2))
  fireEvent.click(
    within(itemDialog()).getByRole('button', { name: 'Answer again' }),
  )
  slow.finish(restartLesson())
  await act(async () => {})
  held.finish(answer())
  await act(async () => {})

  // then the new frame is untouched: the item still has its button and the lesson button stands
  const fresh = container.querySelectorAll('form')[0]
  expect(startAgain(fresh, 'Answer again: Item a')).toBeTruthy()
  expect(
    screen.getByRole('button', {
      name: en.studentLesson.restart.lesson.action,
    }),
  ).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(within(fresh).queryByText(en.studentLesson.locked)).toBeNull()
}

test('[web-student-content/R8-S1] A restart confirmed during Reload reports nothing to the new frame', async () => {
  await restartConfirmedDuringReload(noContent)
})

test('[web-student-content/R8-S1] A restart confirmed during Reload reports nothing to the new frame when the delete answers 409', async () => {
  await restartConfirmedDuringReload(() => problem(409, 'HOMEWORK_LOCKED'))
})

test('[web-student-content/R8-S2] The dialog names what is removed, and Cancel, Escape and close change nothing', async () => {
  const [a] = await openRestart()
  const input = within(a).getByRole('textbox') as HTMLInputElement
  fireEvent.change(input, { target: { value: 'typed' } })
  const resultCount = within(a).getAllByText(
    en.studentLesson.result.wrong,
  ).length
  const closers = [
    () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' })),
    () =>
      fireEvent(
        screen.getByRole('dialog'),
        new Event('cancel', { cancelable: true }),
      ),
    () => fireEvent.click(screen.getByRole('button', { name: 'Close dialog' })),
  ]
  for (const close of closers) {
    // when
    const opener = startAgain(a, 'Answer again: Item a')
    fireEvent.click(opener)

    // then the modal dialog with its text, buttons in order and first focus on Cancel
    const dialog = itemDialog()
    expect(dialog.textContent).toContain(en.studentLesson.restart.item.body)
    expect(described(dialog)).toEqual([
      "Your answer, the teacher's check and the comment will be removed. This cannot be undone. Then you can answer the item again.",
      'Any earlier check by your teacher will be removed too.',
    ])
    const names = within(dialog)
      .getAllByRole('button')
      .map((button) => button.textContent)
    expect(names).toEqual(['', 'Cancel', 'Answer again'])
    expect(
      within(dialog).getByRole('button', { name: 'Answer again' }).className,
    ).toContain('danger')
    expect(
      within(dialog).getByRole('button', { name: 'Cancel' }).className,
    ).toContain('secondary')
    expect(document.activeElement).toBe(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    )
    expect(deletes()).toHaveLength(0)

    // when closed
    close()

    // then it is gone, focus is back, the typed answer and the result are as they were
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitForFocus(opener)
    expect(input.value).toBe('typed')
    expect(within(a).getAllByText(en.studentLesson.result.wrong)).toHaveLength(
      resultCount,
    )
    expect(deletes()).toHaveLength(0)
  }
})

test('[web-student-content/R8-S2] The dialog reads in Russian', async () => {
  await setUiLanguage('ru')
  const [a] = await openRestart()
  fireEvent.click(startAgain(a, 'Ответить заново: Item a'))
  const dialog = itemDialog(ru)
  expect(dialog.textContent).toContain(ru.studentLesson.restart.item.body)
  expect(described(dialog)).toEqual([
    ru.studentLesson.restart.item.body,
    'Прежняя проверка учителя, если она есть, тоже будет удалена.',
  ])
  expect(
    within(dialog).getByRole('button', {
      name: ru.studentLesson.restart.cancel,
    }),
  ).toBeTruthy()
})

test('[web-student-content/R8-S3] While the delete runs the dialog stays open', async () => {
  // given the dialog open and the DELETE held
  const held = pending()
  document.cookie = 'XSRF-TOKEN=tok'
  onTestFinished(() => {
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
  })
  const [a] = await openRestart()
  deleting(() => held.promise as never)
  fireEvent.click(startAgain(a, 'Answer again: Item a'))
  const dialog = itemDialog()
  const confirm = within(dialog).getByRole('button', { name: 'Answer again' })

  // when confirmed, then Escape, then close and Cancel
  fireEvent.click(confirm)
  await waitFor(() => expect(confirm.getAttribute('aria-busy')).toBe('true'))
  const escape = fireEvent.keyDown(document, { key: 'Escape' })
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  fireEvent.click(within(dialog).getByRole('button', { name: 'Close dialog' }))

  // then the busy button, the disabled others, one DELETE with the header and no body
  expect(escape).toBe(false)
  expect(confirm.textContent).toContain('Removing…')
  expect((confirm as HTMLButtonElement).disabled).toBe(true)
  expect(
    (
      within(dialog).getByRole('button', {
        name: 'Cancel',
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true)
  expect(
    (
      within(dialog).getByRole('button', {
        name: 'Close dialog',
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true)
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(deletes()).toHaveLength(1)
  const [url, init] = deletes()[0] as [string, RequestInit]
  expect(url).toBe(`/api/${DELETE_A}`)
  expect(init.body).toBeUndefined()
  expect(new Headers(init.headers).has('X-XSRF-TOKEN')).toBe(true)
  held.finish(noContent())
})

test('[web-student-content/R8-S4] A 204 gives the item back unanswered and leaves the rest of the page as it is', async () => {
  // given the dialog open, a second answered item with a typed change
  const [a, b] = await openRestart()
  deleting(noContent)
  fireEvent.change(within(b).getByRole('textbox'), {
    target: { value: 'typed' },
  })
  const bResults = within(b).getAllByText(en.studentLesson.result.wrong).length
  const reads = calls(ANSWERS).length
  const lessonReads = calls(LESSON).length
  fireEvent.click(startAgain(a, 'Answer again: Item a'))

  // when confirmed
  fireEvent.click(
    within(itemDialog()).getByRole('button', { name: 'Answer again' }),
  )

  // then the dialog closes, the item is empty and answerable, focus on its Check
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  const input = within(a).getByRole('textbox') as HTMLInputElement
  expect(input.value).toBe('')
  expect(input.disabled).toBe(false)
  expect(within(a).queryByText(en.studentLesson.result.wrong)).toBeNull()
  expect(within(a).queryByText('Answer again')).toBeNull()
  const send = within(a).getByRole('button', { name: 'Check' })
  expect((send as HTMLButtonElement).disabled).toBe(false)
  await waitForFocus(send)
  // and the live region announces it
  expect(
    within(a)
      .getByText(en.studentLesson.restart.item.done)
      .getAttribute('role'),
  ).toBe('status')
  // and no read, the second item keeps its text and its result
  expect(calls(ANSWERS)).toHaveLength(reads)
  expect(calls(LESSON)).toHaveLength(lessonReads)
  expect((within(b).getByRole('textbox') as HTMLInputElement).value).toBe(
    'typed',
  )
  expect(within(b).getAllByText(en.studentLesson.result.wrong)).toHaveLength(
    bResults,
  )
  // and sending "Item a" now is a PUT
  fireEvent.change(input, { target: { value: 'x' } })
  fireEvent.click(send)
  await waitFor(() => expect(puts()).toHaveLength(1))
})

test.each([
  { name: 'a server error', handler: failing },
  {
    name: 'a network failure',
    handler: () => {
      throw new TypeError('network')
    },
  },
])(
  '[web-student-content/R8-S5] A failed delete ($name) shows its error in the dialog and keeps focus there',
  async ({ handler }) => {
    // given
    const [a] = await openRestart()
    const results = within(a).getAllByText(en.studentLesson.result.wrong).length
    deleting(handler as Handler)
    fireEvent.click(startAgain(a, 'Answer again: Item a'))
    const dialog = itemDialog()
    const confirm = within(dialog).getByRole('button', { name: 'Answer again' })

    // when confirmed (a click focuses the button in a browser)
    confirm.focus()
    fireEvent.click(confirm)

    // then its own message, no server text, idle button with focus
    const alert = await within(dialog).findByRole('alert')
    expect(alert.textContent).toBe(en.studentLesson.restart.item.failed)
    await waitFor(() =>
      expect((confirm as HTMLButtonElement).disabled).toBe(false),
    )
    expect(confirm.textContent).toBe('Answer again')
    await waitForFocus(confirm)
    expect(
      (
        within(dialog).getByRole('button', {
          name: 'Cancel',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false)
    expect(
      (
        within(dialog).getByRole('button', {
          name: 'Close dialog',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false)
    // and the item behind it is unchanged
    expect(within(a).getAllByText(en.studentLesson.result.wrong)).toHaveLength(
      results,
    )

    // and a second press clears the message and sends again; a 204 ends it
    deleting(noContent)
    fireEvent.click(confirm)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(deletes()).toHaveLength(2)
  },
)

test.each([
  { name: 'the lesson is gone', status: 404, first: 'gone' },
  { name: 'the lesson is there', status: 200, first: 'there' },
  { name: 'the re-read fails', status: 500, first: 'failed' },
])(
  '[web-student-content/R8-S6] A 404 on the delete is read again ($name)',
  async ({ status, first }) => {
    // given the DELETE answering 404 and the re-read answering $status
    let removed = false
    const [a] = await openRestart({}, () =>
      removed && status !== 200
        ? new Response(null, { status })
        : restartLesson(),
    )
    deleting(() => {
      removed = true
      return problem(404, 'NOT_FOUND')
    })
    const reads = calls(ANSWERS).length
    fireEvent.click(startAgain(a, 'Answer again: Item a'))

    // when confirmed
    fireEvent.click(
      within(itemDialog()).getByRole('button', { name: 'Answer again' }),
    )

    if (first === 'gone') {
      // then the not-available state with focus on the h1
      await screen.findByText(en.studentLesson.notFound)
      expect(screen.queryByRole('dialog')).toBeNull()
      await waitForFocus(() => screen.getByRole('heading', { level: 1 }))
    } else if (first === 'there') {
      // then the dialog is gone, the page is read again, focus on the h1
      await waitFor(() => expect(calls(ANSWERS).length).toBeGreaterThan(reads))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      await waitForFocus(() => screen.getByRole('heading', { level: 1 }))
    } else {
      // then the dialog stays open with its message
      const alert = await within(itemDialog()).findByRole('alert')
      expect(alert.textContent).toBe(en.studentLesson.restart.item.failed)
    }
  },
)

test('[web-student-content/R8-S7] A 409 on the delete locks the item', async () => {
  // given
  const [a] = await openRestart()
  deleting(() => problem(409, 'HOMEWORK_LOCKED'))
  const results = within(a).getAllByText(en.studentLesson.result.wrong).length
  const reads = calls(ANSWERS).length
  const lessonReads = calls(LESSON).length
  fireEvent.click(startAgain(a, 'Answer again: Item a'))

  // when confirmed
  fireEvent.click(
    within(itemDialog()).getByRole('button', { name: 'Answer again' }),
  )

  // then the dialog closes, the locked state with the result as it was, focus on the line
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  const line = within(a).getByText(en.studentLesson.locked)
  expect(within(a).getAllByText(en.studentLesson.result.wrong)).toHaveLength(
    results,
  )
  expect(within(a).queryByRole('button')).toBeNull()
  await waitForFocus(line.closest('[tabindex="-1"]')!)
  // and no banner, no other message, no read
  expect(screen.queryByRole('alert')).toBeNull()
  expect(calls(ANSWERS)).toHaveLength(reads)
  expect(calls(LESSON)).toHaveLength(lessonReads)
})

// --- The entry's check before a send (web-student-content R4-S18) ---

// A stand-in entry A: one text input per unit, marked by `errors`, and a `check` that asks
// for every blank unit.
const checkedCheck = vi.fn(
  (value: string[]): Record<number, readonly string[]> | undefined => {
    const errors: Record<number, readonly string[]> = {}
    value.forEach((text, at) => {
      if (text === '') errors[at] = ['REQUIRED']
    })
    return errors
  },
)
const checkedEntry = {
  ...theoryEntry,
  code: 'checked',
  project: () => ({}),
  View: ({
    answer,
    onAnswer,
    errors,
  }: {
    answer?: string[]
    onAnswer?: (value: string[]) => void
    errors?: Readonly<Record<number, readonly string[]>>
  }) => {
    const value = answer ?? ['', '', '']
    return (
      <div>
        {value.map((text, at) => (
          <input
            key={at}
            aria-label={`Unit ${at + 1}`}
            value={text}
            aria-invalid={errors?.[at] ? true : undefined}
            onChange={(event) =>
              onAnswer?.(
                value.map((old, to) => (to === at ? event.target.value : old)),
              )
            }
          />
        ))}
      </div>
    )
  },
  AnswerResult: () => null,
  check: checkedCheck,
} as unknown as AnyItemTypeEntry

test('[web-student-content/R4-S18] An entry check stops the send, marks its units and moves focus; a clean check sends', async () => {
  // given entry A with value ["x", "", ""] and a gap-fill item B with no check
  checkedCheck.mockClear()
  const body = {
    id: '5',
    title: 'Greetings',
    parts: [
      {
        id: 'p1',
        title: 'Practice',
        items: [
          { id: 'a1', type: 'checked', title: null, content: {} },
          { id: 'i3', type: 'gap-fill', title: null, content: gapContent(2) },
        ],
      },
    ],
  }
  backend(() => Response.json(body), {
    [`${LESSON}/items/a1/answer`]: () =>
      Response.json({ itemId: 'a1', result: 'wrong', submittedAt: SENT }),
    [PUT_I3]: () =>
      Response.json({ itemId: 'i3', result: 'wrong', submittedAt: SENT }),
  })
  open(fromLink, { types: [...ITEM_TYPES, checkedEntry] })
  await ready()
  const units = () =>
    ['Unit 1', 'Unit 2', 'Unit 3'].map(
      (name) => screen.getByRole('textbox', { name }) as HTMLInputElement,
    )
  fireEvent.change(units()[0], { target: { value: 'x' } })

  // when "Check" is pressed in A
  fireEvent.click(sendButtons()[0])

  // then no request, units 2 and 3 marked, focus on the first marked one, no banner, idle
  await waitFor(() =>
    expect(units()[1].getAttribute('aria-invalid')).toBe('true'),
  )
  expect(units()[2].getAttribute('aria-invalid')).toBe('true')
  expect(units()[0].getAttribute('aria-invalid')).toBeNull()
  expect(puts()).toHaveLength(0)
  expect(document.activeElement).toBe(units()[1])
  expect(screen.queryByRole('alert')).toBeNull()
  expect(sendButtons()[0].textContent).toBe(en.studentLesson.check)
  expect((sendButtons()[0] as HTMLButtonElement).disabled).toBe(false)
  expect(units()[0].value).toBe('x')
  expect(checkedCheck).toHaveBeenLastCalledWith(['x', '', ''], {})

  // when the blanks are filled and "Check" is pressed again
  fireEvent.change(units()[1], { target: { value: 'y' } })
  fireEvent.change(units()[2], { target: { value: 'z' } })
  fireEvent.click(sendButtons()[0])

  // then check ran with the current value, the errors are gone and the default body is sent
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(checkedCheck).toHaveBeenLastCalledWith(['x', 'y', 'z'], {})
  expect(JSON.parse((puts()[0][1] as RequestInit).body as string)).toEqual({
    answer: ['x', 'y', 'z'],
  })
  await waitFor(() =>
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull(),
  )

  // when "Check" is pressed in B with its inputs empty
  fireEvent.click(sendButtons()[1])

  // then B sends blanks at once
  await waitFor(() => expect(puts()).toHaveLength(2))
  expect(String(puts()[1][0])).toBe(`/api/${PUT_I3}`)
  expect(JSON.parse((puts()[1][1] as RequestInit).body as string)).toEqual({
    answer: ['', ''],
  })
})

test('[web-student-content/R4-S18] The layout is read before the focus of the first unit a check marks', async () => {
  // given an entry whose check asks for every unit
  const body = {
    id: '5',
    title: 'Greetings',
    parts: [
      {
        id: 'p1',
        title: 'Practice',
        items: [{ id: 'a1', type: 'checked', title: null, content: {} }],
      },
    ],
  }
  backend(() => Response.json(body))
  open(fromLink, { types: [...ITEM_TYPES, checkedEntry] })
  await screen.findByText('Practice')
  await act(async () => {})
  fireEvent.change(screen.getByRole('textbox', { name: 'Unit 1' }), {
    target: { value: 'x' },
  })
  const events = traceMarkedFocus()

  // when
  fireEvent.click(sendButtons()[0])

  // then the read comes first, then the focus of the marked unit, then its scroll
  await waitFor(() => expect(events).toContain('focus'))
  expect(events[0]).toBe('read')
  expect(events.slice(events.indexOf('focus'))).toContain(
    'scroll {"block":"nearest"}',
  )
})

test('[web-student-content/R4-S18] A failing check clears an earlier banner, and an empty or undefined result sends', async () => {
  // given a 500 on the first send, leaving the generic banner
  const body = {
    id: '5',
    title: 'Greetings',
    parts: [
      {
        id: 'p1',
        title: 'Practice',
        items: [{ id: 'a1', type: 'checked', title: null, content: {} }],
      },
    ],
  }
  let reply: () => Response = failing
  backend(() => Response.json(body), {
    [`${LESSON}/items/a1/answer`]: () => reply(),
  })
  open(fromLink, { types: [...ITEM_TYPES, checkedEntry] })
  await screen.findByText('Practice')
  const unit = (n: number) =>
    screen.getByRole('textbox', { name: `Unit ${n}` }) as HTMLInputElement
  for (const n of [1, 2, 3]) {
    fireEvent.change(unit(n), { target: { value: 'v' } })
  }
  fireEvent.click(sendButtons()[0])
  await screen.findByText(en.studentLesson.sendFailed)

  // when a blank makes the check fail
  fireEvent.change(unit(2), { target: { value: '' } })
  fireEvent.click(sendButtons()[0])

  // then the old banner is gone and the unit is marked
  await waitFor(() => expect(unit(2).getAttribute('aria-invalid')).toBe('true'))
  expect(screen.queryByText(en.studentLesson.sendFailed)).toBeNull()
  expect(puts()).toHaveLength(1)

  // when the check finds nothing as `{}` and as `undefined`
  reply = () =>
    Response.json({ itemId: 'a1', result: 'wrong', submittedAt: SENT })
  for (const none of [{}, undefined]) {
    checkedCheck.mockReturnValueOnce(none)
    fireEvent.click(sendButtons()[0])
    await waitFor(() => expect(puts().length).toBeGreaterThan(1))
    const sent = puts().length
    await act(async () => {})
    expect(puts()).toHaveLength(sent)
    fireEvent.change(unit(2), { target: { value: '' } })
  }

  // then each send went on with the blank value
  expect(puts()).toHaveLength(3)
  expect(JSON.parse((puts()[2][1] as RequestInit).body as string)).toEqual({
    answer: ['v', '', 'v'],
  })
})

test("[web-client/R49-S3] The lesson page takes nothing from another student's state or a state without a user id", async () => {
  // given the state the lesson link of the course page wrote for student A
  const probe: { state?: unknown } = {}
  function StateProbe() {
    const { pathname, state } = useLocation()
    useLayoutEffect(() => {
      if (pathname !== COURSE_LINK) probe.state = state
    })
    return null
  }
  backend(lesson, {
    'student/courses/11/lessons': () =>
      Response.json([{ id: '5', title: 'Old lesson title', open: true }]),
  })
  setWide(false)
  render(
    <MemoryRouter
      initialEntries={[
        {
          pathname: COURSE_LINK,
          state: { title: 'Old course title', userId: '1' },
        },
      ]}
    >
      <App />
      <StateProbe />
    </MemoryRouter>,
  )
  fireEvent.click(
    await screen.findByRole('link', { name: /^Old lesson title/ }),
  )
  await waitFor(() =>
    expect(probe.state).toEqual({
      title: 'Old lesson title',
      courseTitle: 'Old course title',
      userId: '1',
    }),
  )
  const ofA = probe.state as Record<string, unknown>
  cleanup()
  const unstamped = { ...ofA }
  delete unstamped.userId
  const studentB = () =>
    Response.json({
      id: '2',
      name: 'Bella Student',
      email: 'b@example.com',
      role: 'STUDENT',
      timeZone: 'UTC',
      nativeLanguage: 'en',
    })
  const heading = () => screen.getByRole('heading', { level: 1 })
  const noOldTitle = () => {
    expect(document.body.innerHTML).not.toContain('Old lesson title')
    expect(document.body.innerHTML).not.toContain('Old course title')
  }

  for (const [state, me, status] of [
    [ofA, studentB, 404],
    [unstamped, undefined, 200],
  ] as const) {
    // when the page is mounted with it and its requests are held
    const lessonHeld = pending()
    const coursesHeld = pending()
    const answersHeld = pending()
    backend(() => lessonHeld.promise, {
      ...(me ? { me } : {}),
      'student/courses': () => coursesHeld.promise,
      [ANSWERS]: () => answersHeld.promise,
    })
    const view = open(
      { pathname: `${COURSE_LINK}/lessons/5`, state },
      { wide: false },
    )
    await screen.findByRole('button', { name: 'Back: Course' })

    // then neither title shows
    expect(heading().textContent).toBe('Lesson')
    noOldTitle()

    if (status === 404) {
      lessonHeld.finish(problem(404, 'NOT_FOUND'))
      coursesHeld.finish(courses())
      answersHeld.finish(problem(404, 'NOT_FOUND'))
      await screen.findByRole('alert')
      expect(heading().textContent).toBe('Lesson')
    } else {
      lessonHeld.finish(lesson())
      coursesHeld.finish(courses())
      answersHeld.finish(answers())
      await screen.findByRole('button', { name: 'Back: English B1' })
      await waitFor(() => expect(heading().textContent).toBe('Greetings'))
    }
    noOldTitle()
    view.unmount()
  }
})

// --- Start the lesson again (web-student-content R9) ---

const DELETE_ALL = `${LESSON}/answers`
const PUT_D = `${LESSON}/items/d/answer`
const lessonAction = (copy = en) => copy.studentLesson.restart.lesson.action
const lessonButton = (copy = en) =>
  screen.queryByRole('button', { name: lessonAction(copy) })
const lessonDialog = (copy = en) =>
  screen.getByRole('dialog', { name: copy.studentLesson.restart.lesson.title })
const lessonH1 = () => screen.getByRole('heading', { level: 1 })

// Opens the lesson of `restartLesson` with the given stored entries (a to e as items).
async function openLessonWith(
  entries: () => unknown[] | Response,
  routes: Record<string, Handler> = {},
  options: Parameters<typeof backend>[0] = restartLesson,
  wide = true,
) {
  backend(options, {
    [ANSWERS]: () => {
      const result = entries()
      return result instanceof Response ? result : Response.json(result)
    },
    ...routes,
  })
  const { container } = open(fromLink, { wide })
  await screen.findByText('Item d')
  await act(async () => {})
  return [...container.querySelectorAll('form')]
}

const answeredAB = () => [entryOf('a'), entryOf('b')]

test.each([
  { name: '(a) both unlocked', entries: answeredAB, shown: true },
  {
    name: '(b) one unlocked and one locked',
    entries: () => [entryOf('a'), entryOf('e', { locked: true })],
    shown: true,
  },
  {
    name: '(c) both locked',
    entries: () => [
      entryOf('a', { locked: true }),
      entryOf('e', { locked: true }),
    ],
    shown: false,
  },
  { name: '(d) no stored answer', entries: () => [], shown: false },
])(
  '[web-student-content/R9-S1] The lesson button shows only when an answer can be removed $name',
  async ({ entries, shown }) => {
    // when the page is shown
    await openLessonWith(entries)

    // then
    const button = lessonButton()
    expect(button !== null).toBe(shown)
    if (button) {
      // one muted word button with no icon, after the last part's last item
      expect(button.className).toContain('muted')
      expect(button.querySelector('svg')).toBeNull()
      expect(button.textContent).toBe('Start the lesson again')
      const last = [...document.querySelectorAll('form')].at(-1)!
      expect(
        last.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(button.closest('footer')).toBeTruthy()
      expect(button.closest('section')).toBeNull()
      // and no other button of the page is changed: each answered item keeps its two
      expect(
        screen.getAllByRole('button', { name: /^Answer again/ }),
      ).toHaveLength(
        entries().filter((entry) => !(entry as { locked?: boolean }).locked)
          .length,
      )
    }
  },
)

test('[web-student-content/R9-S1] The button shows at 360 CSS px too, one per page', async () => {
  await openLessonWith(answeredAB, {}, restartLesson, false)
  expect(screen.getAllByRole('button', { name: lessonAction() })).toHaveLength(
    1,
  )
})

test('[web-student-content/R9-S1] The button is not rendered when the answers read failed or the lesson is empty', async () => {
  // given the answers read failing
  backend(restartLesson, { [ANSWERS]: failing })
  const { unmount } = open()
  await screen.findByText('Item d')
  await act(async () => {})
  expect(lessonButton()).toBeNull()
  unmount()

  // and an empty lesson
  backend(() => Response.json({ ...lessonBody, parts: [] }), {
    [ANSWERS]: () => Response.json(answeredAB()),
  })
  open()
  await screen.findByText(en.studentLesson.empty)
  await act(async () => {})
  expect(lessonButton()).toBeNull()
})

test('[web-student-content/R9-S1] (f) The button follows the item restarts: there after the first, gone after the last', async () => {
  // given three answered items
  const forms = await openLessonWith(() => [
    entryOf('a'),
    entryOf('b'),
    entryOf('c'),
  ])
  deleting(noContent)
  const restart = async (form: HTMLElement, name: string) => {
    fireEvent.click(startAgain(form, name))
    fireEvent.click(
      within(itemDialog()).getByRole('button', { name: 'Answer again' }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }
  const reads = calls(ANSWERS).length

  // when each is started again, with no reload
  await restart(forms[0], 'Answer again: Item a')
  expect(lessonButton()).not.toBeNull()
  await restart(forms[1], 'Answer again: Item b')
  expect(lessonButton()).not.toBeNull()
  await restart(forms[2], 'Answer again')

  // then the button is gone after the last one
  expect(lessonButton()).toBeNull()
  expect(calls(ANSWERS)).toHaveLength(reads)
})

test('[web-student-content/R9-S1] (g) An empty lesson shows the button once an answer is sent, and not after its removal', async () => {
  // given no stored answer, a send answering 200 and the answers read then holding it
  let sent = false
  const forms = await openLessonWith(() => (sent ? [entryOf('d')] : []), {
    [PUT_D]: () => {
      sent = true
      return Response.json({ itemId: 'd', result: 'wrong', submittedAt: SENT })
    },
  })
  expect(lessonButton()).toBeNull()

  // when the student sends the item
  fireEvent.change(within(forms[3]).getByRole('textbox'), {
    target: { value: 'go' },
  })
  fireEvent.click(within(forms[3]).getByRole('button', { name: 'Check' }))

  // then the button is there with no reload of the lesson
  await screen.findByRole('button', { name: lessonAction() })
  expect(calls(LESSON)).toHaveLength(1)

  // and gone after the removal of that answer
  deleting(noContent)
  fireEvent.click(startAgain(forms[3], 'Answer again: Item d'))
  fireEvent.click(
    within(itemDialog()).getByRole('button', { name: 'Answer again' }),
  )
  await waitFor(() => expect(lessonButton()).toBeNull())
})

test.each([
  { name: 'on a send', how: 'send' },
  { name: 'on a restart', how: 'restart' },
])(
  '[web-student-content/R9-S1] (h) A 409 $name that locks the last unlocked answer removes the button',
  async ({ how }) => {
    // given one unlocked and one locked answer
    const forms = await openLessonWith(
      () => [entryOf('a'), entryOf('e', { locked: true })],
      { [`${LESSON}/items/a/answer`]: () => problem(409, 'HOMEWORK_LOCKED') },
    )
    expect(lessonButton()).not.toBeNull()

    // when the 409 comes
    if (how === 'send') {
      fireEvent.click(within(forms[0]).getByRole('button', { name: 'Check' }))
    } else {
      deleting(() => problem(409, 'HOMEWORK_LOCKED'))
      fireEvent.click(startAgain(forms[0], 'Answer again: Item a'))
      fireEvent.click(
        within(itemDialog()).getByRole('button', { name: 'Answer again' }),
      )
    }

    // then the button is gone, no reload
    await waitFor(() => expect(lessonButton()).toBeNull())
    expect(within(forms[0]).getByText(en.studentLesson.locked)).toBeTruthy()
    expect(calls(LESSON)).toHaveLength(1)
  },
)

test('[web-student-content/R9-S2] The dialog says what is kept, and Cancel, Escape and close change nothing', async () => {
  // given the lesson of R9-S1 (b)
  await openLessonWith(() => [entryOf('a'), entryOf('e', { locked: true })])
  const closers = [
    () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' })),
    () =>
      fireEvent(
        screen.getByRole('dialog'),
        new Event('cancel', { cancelable: true }),
      ),
    () => fireEvent.click(screen.getByRole('button', { name: 'Close dialog' })),
  ]
  for (const close of closers) {
    // when the lesson button is pressed
    const opener = lessonButton()!
    fireEvent.click(opener)

    // then the modal dialog with its text, close button, Cancel first and the danger button
    const dialog = lessonDialog()
    expect(dialog.textContent).toContain(en.studentLesson.restart.lesson.body)
    expect(described(dialog)).toEqual([
      "All your answers in this lesson, the teacher's checks and comments will be removed. Answers of items in homework you sent are kept. This cannot be undone.",
      'Any earlier check of a removed answer will be removed too.',
    ])
    expect(
      within(dialog)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['', 'Cancel', 'Start the lesson again'])
    expect(
      within(dialog).getByRole('button', { name: lessonAction() }).className,
    ).toContain('danger')
    expect(
      within(dialog).getByRole('button', { name: 'Cancel' }).className,
    ).toContain('secondary')
    expect(document.activeElement).toBe(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    )

    // when closed
    close()

    // then it is gone, focus is back on the lesson button, no request is sent
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitForFocus(opener)
    expect(deletes()).toHaveLength(0)
  }
})

test('[web-student-content/R9-S3] A 204 reads the lesson and the answers again', async () => {
  // given the lesson of R9-S1 (b) with a typed, unsent text, the DELETE held
  const held = pending()
  let removed = false
  document.cookie = 'XSRF-TOKEN=tok'
  onTestFinished(() => {
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
  })
  const forms = await openLessonWith(() =>
    removed
      ? [entryOf('e', { locked: true })]
      : [entryOf('a'), entryOf('e', { locked: true })],
  )
  fireEvent.change(within(forms[3]).getByRole('textbox'), {
    target: { value: 'unsent' },
  })
  deleting(() => {
    removed = true
    return held.promise as never
  })
  fireEvent.click(lessonButton()!)
  const dialog = lessonDialog()
  const confirm = within(dialog).getByRole('button', { name: lessonAction() })

  // when confirmed and held, then Escape and the other closers
  fireEvent.click(confirm)
  await waitFor(() => expect(confirm.getAttribute('aria-busy')).toBe('true'))
  const escape = fireEvent.keyDown(document, { key: 'Escape' })
  fireEvent(dialog, new Event('cancel', { cancelable: true }))

  // then the busy state, disabled others, one DELETE of the lesson answers
  expect(escape).toBe(false)
  expect(confirm.textContent).toContain('Removing…')
  expect((confirm as HTMLButtonElement).disabled).toBe(true)
  for (const name of ['Cancel', 'Close dialog']) {
    expect(
      (within(dialog).getByRole('button', { name }) as HTMLButtonElement)
        .disabled,
    ).toBe(true)
  }
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(deletes()).toHaveLength(1)
  expect((deletes()[0] as [string])[0]).toBe(`/api/${DELETE_ALL}`)
  const lessonReads = calls(LESSON).length
  const answerReads = calls(ANSWERS).length

  // when the 204 comes
  held.finish(noContent())

  // then the dialog closes, one read of each, the frames from them
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await waitFor(() => expect(calls(ANSWERS)).toHaveLength(answerReads + 1))
  expect(calls(LESSON)).toHaveLength(lessonReads + 1)
  const fresh = [...document.querySelectorAll('form')]
  await waitFor(() =>
    expect(within(fresh[0]).queryByText('Answer again')).toBeNull(),
  )
  expect(
    (within(fresh[0]).getByRole('textbox') as HTMLInputElement).value,
  ).toBe('')
  expect(within(fresh[0]).queryByText(en.studentLesson.result.wrong)).toBeNull()
  expect(within(fresh[4]).getByText(en.studentLesson.locked)).toBeTruthy()
  expect(
    within(fresh[4]).getAllByText(en.studentLesson.result.wrong).length,
  ).toBeGreaterThan(0)
  expect(
    (within(fresh[3]).getByRole('textbox') as HTMLInputElement).value,
  ).toBe('')
  // and no unlocked answer is left, so no button; focus on the h1; the page status
  expect(lessonButton()).toBeNull()
  await waitForFocus(lessonH1)
  const status = screen.getByText(en.studentLesson.restart.lesson.done)
  expect(status.getAttribute('role')).toBe('status')
})

test('[web-student-content/R9-S3] A re-read that fails after the 204 shows the failure state with focus on its retry', async () => {
  let removed = false
  await openLessonWith(
    () =>
      removed ? problem(500, 'INTERNAL_ERROR') : Response.json(answeredAB()),
    {},
    () => (removed ? problem(500, 'INTERNAL_ERROR') : restartLesson()),
  )
  deleting(() => {
    removed = true
    return noContent()
  })
  fireEvent.click(lessonButton()!)
  fireEvent.click(
    within(lessonDialog()).getByRole('button', { name: lessonAction() }),
  )
  await screen.findByText(en.studentLesson.loadFailed)
  await waitForFocus(() => screen.getByRole('button', { name: 'Try again' }))
})

test('[web-student-content/R9-S3] A re-read of a lesson with no parts and no answers after the 204 moves focus to the h1', async () => {
  let removed = false
  await openLessonWith(
    () =>
      removed ? problem(500, 'INTERNAL_ERROR') : Response.json(answeredAB()),
    {},
    () =>
      removed ? Response.json({ ...lessonBody, parts: [] }) : restartLesson(),
  )
  deleting(() => {
    removed = true
    return noContent()
  })
  fireEvent.click(lessonButton()!)
  fireEvent.click(
    within(lessonDialog()).getByRole('button', { name: lessonAction() }),
  )
  await screen.findByText(en.studentLesson.empty)
  expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
  await waitForFocus(lessonH1)
})

test.each([
  { name: 'a server error', handler: failing, run: 1 },
  {
    name: 'a network failure',
    handler: () => {
      throw new TypeError('network')
    },
    run: 2,
  },
])(
  '[web-student-content/R9-S4] A failed delete ($name) shows its error in the dialog and keeps focus there',
  async ({ handler }) => {
    // given
    const [a] = await openLessonWith(answeredAB)
    const results = within(a).getAllByText(en.studentLesson.result.wrong).length
    deleting(handler as Handler)
    fireEvent.click(lessonButton()!)
    const dialog = lessonDialog()
    const confirm = within(dialog).getByRole('button', { name: lessonAction() })

    // when confirmed (a click focuses the button in a browser)
    confirm.focus()
    fireEvent.click(confirm)

    // then its own message, below the buttons, idle button with focus
    const alert = await within(dialog).findByRole('alert')
    expect(alert.textContent).toBe(en.studentLesson.restart.lesson.failed)
    const text = within(dialog).getByText(en.studentLesson.restart.lesson.body)
    expect(
      text.compareDocumentPosition(confirm) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      confirm.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    await waitFor(() =>
      expect((confirm as HTMLButtonElement).disabled).toBe(false),
    )
    expect(confirm.textContent).toBe(lessonAction())
    await waitForFocus(confirm)
    expect(within(a).getAllByText(en.studentLesson.result.wrong)).toHaveLength(
      results,
    )

    // and a second press sends the request again
    deleting(noContent)
    fireEvent.click(confirm)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(deletes()).toHaveLength(2)
  },
)

test.each([
  { name: 'the lesson is gone', status: 404, first: 'gone' },
  { name: 'the lesson is there', status: 200, first: 'there' },
  { name: 'the re-read fails', status: 500, first: 'failed' },
])(
  '[web-student-content/R9-S4] A 404 on the delete is read again ($name)',
  async ({ status, first }) => {
    // given the DELETE answering 404 and the lesson read then answering $status
    let removed = false
    await openLessonWith(
      () => Response.json(answeredAB()),
      {},
      () =>
        removed && status !== 200
          ? new Response(null, { status })
          : restartLesson(),
    )
    deleting(() => {
      removed = true
      return problem(404, 'NOT_FOUND')
    })
    const reads = calls(ANSWERS).length
    fireEvent.click(lessonButton()!)
    const dialog = lessonDialog()
    const confirm = within(dialog).getByRole('button', { name: lessonAction() })

    // when confirmed (a click focuses the button in a browser)
    confirm.focus()
    fireEvent.click(confirm)

    if (first === 'gone') {
      // then the not-available state, no dialog, focus on the h1
      await screen.findByText(en.studentLesson.notFound)
      expect(screen.queryByRole('dialog')).toBeNull()
      await waitForFocus(lessonH1)
    } else if (first === 'there') {
      // then the dialog is gone, the page is read again, focus on the h1
      await waitFor(() => expect(calls(ANSWERS).length).toBeGreaterThan(reads))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      await waitForFocus(lessonH1)
    } else {
      // then the dialog stays open with its message and focus on the danger button
      const alert = await within(dialog).findByRole('alert')
      expect(alert.textContent).toBe(en.studentLesson.restart.lesson.failed)
      await waitForFocus(confirm)
    }
  },
)

test('[web-student-content/R9-S5] Both restarts read in Russian', async () => {
  // given the UI in Russian and the answered items of R9-S1 (a)
  await setUiLanguage('ru')
  const [a] = await openLessonWith(answeredAB)
  const item = ru.studentLesson.restart.item
  const lessonText = ru.studentLesson.restart.lesson

  // when the item restart is opened and its DELETE fails
  deleting(failing)
  const itemButton = within(a).getByRole('button', {
    name: 'Ответить заново: Item a',
  })
  expect(itemButton.textContent).toBe('Ответить заново')
  fireEvent.click(itemButton)
  const itemDlg = screen.getByRole('dialog', { name: item.title })

  // then every text of it is Russian (copyRules.test.ts holds the U+00A0)
  expect(itemDlg.textContent).toContain(item.body)
  expect(described(itemDlg)).toEqual([
    item.body,
    'Прежняя проверка учителя, если она есть, тоже будет удалена.',
  ])
  expect(
    within(itemDlg)
      .getAllByRole('button')
      .map((button) => button.textContent),
  ).toEqual(['', 'Отмена', 'Ответить заново'])
  fireEvent.click(
    within(itemDlg).getByRole('button', { name: 'Ответить заново' }),
  )
  expect((await within(itemDlg).findByRole('alert')).textContent).toBe(
    item.failed,
  )

  // when it succeeds, the line is announced in Russian
  deleting(noContent)
  fireEvent.click(
    within(itemDlg).getByRole('button', { name: 'Ответить заново' }),
  )
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(within(a).getByText(item.done).getAttribute('role')).toBe('status')

  // when the lesson restart is opened
  fireEvent.click(screen.getByRole('button', { name: lessonText.action }))
  const lessonDlg = screen.getByRole('dialog', { name: lessonText.title })
  expect(lessonDlg.textContent).toContain(lessonText.body)
  expect(described(lessonDlg)).toEqual([
    lessonText.body,
    'Прежняя проверка удаляемого ответа, если она есть, тоже будет удалена.',
  ])
  expect(
    within(lessonDlg)
      .getAllByRole('button')
      .map((button) => button.textContent),
  ).toEqual(['', 'Отмена', 'Начать урок заново'])
  deleting(failing)
  fireEvent.click(
    within(lessonDlg).getByRole('button', { name: 'Начать урок заново' }),
  )
  expect((await within(lessonDlg).findByRole('alert')).textContent).toBe(
    lessonText.failed,
  )

  // then the busy label and the done text are Russian too
  const held = pending()
  deleting(() => held.promise as never)
  fireEvent.click(
    within(lessonDlg).getByRole('button', { name: 'Начать урок заново' }),
  )
  await waitFor(() =>
    expect(
      within(lessonDlg).getByRole('button', { name: /Удаление/ }),
    ).toBeTruthy(),
  )
  held.finish(noContent())
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect((await screen.findByText(lessonText.done)).getAttribute('role')).toBe(
    'status',
  )
  // and no text of the restarts is English
  for (const text of [
    en.studentLesson.restart.item.body,
    en.studentLesson.restart.item.earlier,
    en.studentLesson.restart.lesson.body,
    en.studentLesson.restart.lesson.earlier,
    en.studentLesson.restart.lesson.done,
  ]) {
    expect(document.body.textContent).not.toContain(text)
  }
})

test('[web-student-content/R9-S5] The Russian copy has its exact text', () => {
  const r = ru.studentLesson.restart
  // The unit tests read U+00A0 as a space; copyRules.test.ts holds the non-breaking spaces.
  const plain = (text: string) => text.replaceAll('\u00a0', ' ')
  expect(plain(r.item.title)).toBe('Ответить на этот элемент заново?')
  expect(plain(r.item.body)).toBe(
    'Ваш ответ, проверка учителя и комментарий будут удалены. Это нельзя отменить. После этого вы сможете ответить на элемент снова.',
  )
  expect(plain(r.lesson.body)).toBe(
    'Все ваши ответы в этом уроке, проверки и комментарии учителя будут удалены. Ответы на элементы из отправленного домашнего задания сохранятся. Это нельзя отменить.',
  )
  expect(plain(r.item.earlier)).toBe(
    'Прежняя проверка учителя, если она есть, тоже будет удалена.',
  )
  expect(plain(r.lesson.earlier)).toBe(
    'Прежняя проверка удаляемого ответа, если она есть, тоже будет удалена.',
  )
  expect(plain(r.item.done)).toBe('Ответ удалён. Вы можете ответить снова.')
  expect(plain(r.lesson.done)).toBe('Ваши ответы удалены.')
  expect(plain(r.item.failed)).toBe(
    'Не удалось удалить ответ. Попробуйте ещё раз.',
  )
  expect(plain(r.lesson.failed)).toBe(
    'Не удалось удалить ответы. Попробуйте ещё раз.',
  )
  expect(r.confirming).toBe('Удаление…')
})

// --- The teacher's verdict and comment on the result (web-student-content R6, R7) ---

const CHECKED = '2026-12-21T09:30:00Z'
const COMMENTED = '2026-12-22T09:00:00Z'
const CHECKED_EN = longDate(CHECKED, 'en')
const COMMENTED_EN = longDate(COMMENTED, 'en')
const CHECKED_RU = longDate(CHECKED, 'ru')
const COMMENTED_RU = longDate(COMMENTED, 'ru')
const forms = (container: HTMLElement) => [
  ...container.querySelectorAll('form'),
]
// The result block is the last child of the form, or the one before the "Answer again" row
// (web-student-content R8) when the item shows it.
const resultBlock = (form: HTMLFormElement) => {
  const children = [...form.children] as HTMLElement[]
  const last = children.at(-1) as HTMLElement
  const restartRow = [en, ru].some(
    (copy) => last.textContent === copy.studentLesson.restart.item.action,
  )
  return restartRow ? (children.at(-2) as HTMLElement) : last
}

test('[web-student-content/R6-S2] A comment follows the rows in a box', async () => {
  // given a two-gap entry, auto-checked, with a comment
  backend(lesson, {
    [ANSWERS]: () =>
      Response.json([
        entryOf('i3', {
          answer: ['cat', 'dog'],
          marks: ['correct', 'wrong'],
          acceptedAnswers: [['cat'], ['mat']],
          checkedAt: null,
          comment: 'Check the second gap',
          commentedAt: COMMENTED,
        }),
      ]),
  })

  // when
  const { container } = open()
  await ready()

  // then the block reads: result word, comment box; the gaps carry the marks
  expect(marksOf(forms(container)[1])).toEqual([right, wrong('mat')])
  const block = resultBlock(forms(container)[1])
  const children = [...block.children]
  expect(children.map((child) => child.tagName)).toEqual(['DIV', 'DIV'])
  expect(children[0].textContent).toBe(en.studentLesson.result.wrong)
  expect(within(block).queryByRole('list')).toBeNull()
  expect(children[1].textContent).toBe(
    `Comment from your teacher on ${COMMENTED_EN}Check the second gap`,
  )
  // and no verdict line
  expect(screen.queryByText(/Checked by your teacher/)).toBeNull()
  cleanup()

  // and on a type that shows rows they stand between the result and the box
  backend(quizLesson(1), {
    [ANSWERS]: () =>
      Response.json([
        entryOf('q1', {
          checkedAt: null,
          comment: 'Check the second gap',
          commentedAt: COMMENTED,
        }),
      ]),
  })
  const rows = open(fromLink, { types: [answerable(Rows)] })
  await screen.findByText('Quiz part')
  expect(
    [...resultBlock(forms(rows.container)[0]).children].map(
      (child) => child.tagName,
    ),
  ).toEqual(['DIV', 'OL', 'DIV'])
})

test('[web-student-content/R6-S4] The comment shows for every result and when the item changed', async () => {
  // given comments on unchecked, correct, wrong, a changed item and an unknown result
  const base = { comment: 'Well done', commentedAt: null, checkedAt: null }
  backend(
    () =>
      Response.json({
        id: '5',
        title: 'Greetings',
        parts: [
          {
            id: 'p1',
            title: 'Practice',
            items: ['a', 'b', 'c', 'd', 'e'].map((id) => ({
              id,
              type: 'gap-fill',
              title: id,
              content: gapContent(1),
            })),
          },
        ],
      }),
    {
      [ANSWERS]: () =>
        Response.json([
          entryOf('a', { ...base, result: 'unchecked', marks: [null] }),
          entryOf('b', { ...base, result: 'correct', marks: ['correct'] }),
          entryOf('c', { ...base, result: 'wrong' }),
          entryOf('d', {
            ...base,
            itemChanged: true,
            checkedAt: CHECKED,
            comment: 'Changed',
          }),
          entryOf('e', { ...base, result: 'other', checkedAt: CHECKED }),
        ]),
    },
  )

  // when
  const { container } = open()
  await screen.findByText('Practice')
  await act(async () => {})
  const [a, b, c, d, e] = forms(container).map(resultBlock)

  // then the first three show the undated box, the unchecked one under the waiting line
  for (const block of [a, b, c]) {
    expect(within(block).getByText('Comment from your teacher')).toBeTruthy()
    expect(within(block).getByText('Well done')).toBeTruthy()
  }
  expect(within(a).getByText(en.studentLesson.result.unchecked)).toBeTruthy()
  expect(screen.queryAllByText(/Checked by your teacher/)).toHaveLength(1)

  // and the changed item: note, result, verdict, no rows, no marks, comment
  expect([...d.children].map((child) => child.textContent)).toEqual([
    en.studentLesson.itemChanged,
    `${en.studentLesson.result.wrong}Checked by your teacher on ${CHECKED_EN}`,
    'Comment from your teacher' + 'Changed',
  ])
  expect(within(d).queryByRole('list')).toBeNull()
  expect(marksOf(forms(container)[3])).toEqual([''])

  // and the unknown result: no result line and no verdict line, the box last
  expect(e.querySelector(':scope > [tabindex="-1"]')?.innerHTML).toBe('')
  expect(e.textContent).not.toContain('Checked by your teacher')
  expect(e.lastElementChild?.textContent).toBe(
    'Comment from your teacherWell done',
  )
})

test.each([['with', true] as const, ['without', false] as const])(
  '[web-student-content/R6-S8] A new send removes the verdict and the comment, %s an earlier check',
  async (_, kept) => {
    // given a checked answer with a comment, a held PUT, then an unchecked re-read
    const held = pending()
    let reads = 0
    backend(lesson, {
      [ANSWERS]: () => {
        reads += 1
        return Response.json([
          reads === 1
            ? entryOf('i3', {
                answer: ['a', 'b'],
                checkedAt: CHECKED,
                comment: 'Look again',
                commentedAt: COMMENTED,
              })
            : entryOf('i3', {
                result: 'unchecked',
                answer: ['a', 'b'],
                marks: [null, null],
                checkedAt: null,
                comment: null,
                commentedAt: null,
                previous: kept
                  ? {
                      result: 'wrong',
                      checkedAt: CHECKED,
                      comment: 'Look again',
                      commentedAt: COMMENTED,
                      answerSubmittedAt: '2026-01-01T00:00:00Z',
                    }
                  : null,
              }),
        ])
      },
      [PUT_I3]: () => held.promise as unknown as Response,
    })
    const { container } = open()
    await ready()
    const form = forms(container)[1]
    expect(within(form).getByText('Look again')).toBeTruthy()

    // when the student sends
    fireEvent.click(sendButtons()[1])
    await waitFor(() => expect(screen.getByText('Checking…')).toBeTruthy())

    // then during the request the old block stays with aria-busy
    expect(resultBlock(form).getAttribute('aria-busy')).toBe('true')
    expect(within(form).getByText('Look again')).toBeTruthy()

    // and after the re-read: the waiting line alone
    held.finish(
      Response.json({ itemId: 'i3', result: 'unchecked', submittedAt: SENT }),
    )
    await waitFor(() => expect(screen.queryByText('Checking…')).toBeNull())
    expect(within(form).queryByText(/Checked by your teacher/)).toBeNull()
    expect(within(form).queryByText(/Comment from your teacher/)).toBeNull()
    const after = [...resultBlock(form).children]
    expect(after[0].textContent).toBe(en.studentLesson.result.unchecked)
    if (!kept) {
      expect(after).toHaveLength(1)
      expect(within(form).queryByText('Look again')).toBeNull()
      return
    }
    // and the old verdict and comment stand in the earlier check, and only there
    const group = within(form).getByRole('group', {
      name: en.earlierCheck.titleStudent,
    })
    expect(after.slice(1)).toEqual([group])
    expect(within(group).getByText(en.studentLesson.result.wrong)).toBeTruthy()
    expect(within(form).getAllByText('Look again')).toEqual([
      within(group).getByText('Look again'),
    ])
  },
)

test('[web-student-content/R6-S8] A failed re-read shows the partial result with no stale verdict or box', async () => {
  // given a checked answer with a comment, a 200 and a failing re-read
  let reads = 0
  backend(lesson, {
    [ANSWERS]: () => {
      reads += 1
      return reads === 1
        ? Response.json([
            entryOf('i3', {
              answer: ['a', 'b'],
              checkedAt: CHECKED,
              comment: 'Look again',
              commentedAt: COMMENTED,
              previous: {
                result: 'wrong',
                checkedAt: CHECKED,
                comment: 'Older',
                commentedAt: COMMENTED,
                answerSubmittedAt: '2025-12-01T00:00:00Z',
              },
            }),
          ])
        : failing()
    },
    [PUT_I3]: () =>
      Response.json({ itemId: 'i3', result: 'correct', submittedAt: SENT }),
  })
  const { container } = open()
  await ready()

  // when
  fireEvent.click(sendButtons()[1])
  await screen.findByText(en.studentLesson.resultLoadFailed)

  // then the result line stands alone
  const form = forms(container)[1]
  expect(within(form).getByText(en.studentLesson.result.correct)).toBeTruthy()
  expect(within(form).queryByText(/Checked by your teacher/)).toBeNull()
  expect(within(form).queryByText('Look again')).toBeNull()
  // and no earlier check
  expect(within(form).queryByRole('group')).toBeNull()
  expect(within(form).queryByText('Older')).toBeNull()
})

test('[web-student-content/R7-S1] The verdict and the comment read in Russian', async () => {
  // given the Russian UI
  await setUiLanguage('ru')
  const fields = {
    checkedAt: CHECKED,
    comment: 'Проверьте второе предложение',
    commentedAt: COMMENTED,
  }
  backend(lesson, {
    [ANSWERS]: () => Response.json([entryOf('i3', { ...fields })]),
  })

  // when
  const { container } = open()
  await screen.findByText('Practice')
  await act(async () => {})

  // then
  const block = resultBlock(forms(container)[1])
  expect(block.textContent).toContain(
    `${ru.studentLesson.result.wrong}Проверено учителем: ${CHECKED_RU}`,
  )
  expect(block.textContent).toContain(
    `Комментарий учителя от ${COMMENTED_RU}Проверьте второе предложение`,
  )
  cleanup()

  // and with malformed dates the lines have no date
  backend(lesson, {
    [ANSWERS]: () =>
      Response.json([
        entryOf('i3', {
          ...fields,
          checkedAt: 'not a date',
          commentedAt: null,
        }),
      ]),
  })
  const second = open()
  await screen.findByText('Practice')
  await act(async () => {})
  const text = resultBlock(forms(second.container)[1]).textContent
  expect(text).toContain(`${ru.studentLesson.result.wrong}Проверено учителем`)
  expect(text).not.toContain('Проверено учителем:')
  expect(text).toContain('Комментарий учителяПроверьте второе предложение')
  expect(text).not.toMatch(/Checked|Comment/)
})

test('[web-student-content/R7-S3] No new tab stop, heading or role, in the order word, verdict, rows, comment', async () => {
  const stops = (container: HTMLElement) =>
    [
      ...container.querySelectorAll(
        'a[href],button,input,select,textarea,[tabindex]',
      ),
    ].map((node) => node.tagName + (node.getAttribute('tabindex') ?? ''))
  const fields = { checkedAt: CHECKED, comment: 'Hi', commentedAt: COMMENTED }

  // given the page without the verdict and the comment
  backend(lesson, { [ANSWERS]: () => Response.json([entryOf('i3')]) })
  const plain = open()
  await ready()
  const without = stops(plain.container)
  const liveWithout = plain.container.querySelectorAll('[aria-live]').length
  cleanup()

  // and with them, the re-read after a send holding them again
  const held = pending()
  backend(lesson, {
    [ANSWERS]: () =>
      Response.json([
        entryOf('i3', {
          ...fields,
          answer: ['a', 'b'],
          marks: ['correct', 'wrong'],
          acceptedAnswers: [['a'], ['c']],
        }),
      ]),
    [PUT_I3]: () => held.promise as unknown as Response,
  })
  const { container } = open()
  await ready()
  const form = forms(container)[1]

  // then the same tab stops, none inside the block
  expect(stops(container)).toEqual(without)
  const block = resultBlock(form)
  expect(
    block.querySelector('a,button,input,[tabindex]:not([tabindex="-1"])'),
  ).toBeNull()

  // and no heading and no role of its own besides the existing ones
  expect(within(block).queryByRole('heading')).toBeNull()
  expect(
    [...block.querySelectorAll('[role]')].map((n) => n.getAttribute('role')),
  ).toEqual([])
  // and the DOM order is word, verdict, comment
  const position = (a: Element, b: Element) =>
    a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
  const verdict = within(block).getByText(
    `Checked by your teacher on ${CHECKED_EN}`,
  )
  expect(position(block.querySelector('p')!, verdict)).toBeTruthy()
  expect(position(verdict, within(block).getByText('Hi'))).toBeTruthy()

  // when a re-send runs and the re-read brings the verdict and the comment again
  fireEvent.click(sendButtons()[1])
  await waitFor(() => expect(screen.getByText('Checking…')).toBeTruthy())
  held.finish(
    Response.json({ itemId: 'i3', result: 'wrong', submittedAt: SENT }),
  )
  await waitFor(() => expect(calls(ANSWERS)).toHaveLength(2))
  await waitFor(() => expect(screen.queryByText('Checking…')).toBeNull())
  expect(within(resultBlock(form)).getByText('Hi')).toBeTruthy()

  // then the live region holds only the result word, no verdict and no comment
  const status = within(form).getByRole('status')
  expect(within(form).getAllByRole('status')).toHaveLength(1)
  await waitFor(() => expect(status.textContent).toBe('Not correct'))
  expect(status.textContent).toBe(en.studentLesson.result.wrong)
  expect(container.querySelectorAll('[aria-live]')).toHaveLength(liveWithout)
  cleanup()

  // and on a type that shows rows the order is word, verdict, rows, comment
  backend(quizLesson(1), {
    [ANSWERS]: () => Response.json([entryOf('q1', fields)]),
  })
  const rows = open(fromLink, { types: [answerable(Rows)] })
  await screen.findByText('Quiz part')
  const quiz = resultBlock(forms(rows.container)[0])
  const list = quiz.querySelector('ol')!
  const word = within(quiz).getByText(
    `Checked by your teacher on ${CHECKED_EN}`,
  )
  expect(position(quiz.querySelector('p')!, word)).toBeTruthy()
  expect(position(word, list)).toBeTruthy()
  expect(position(list, within(quiz).getByText('Hi'))).toBeTruthy()
})

// A lesson of the items `a` and `b`, each one part of its own.
const twoItems = (a: Record<string, unknown>) => () =>
  Response.json({
    ...lessonBody,
    parts: [
      {
        id: 'p1',
        title: 'Practice',
        items: [
          { id: 'a', title: 'Item a', ...a },
          {
            id: 'b',
            title: 'Item b',
            type: 'gap-fill',
            content: gapContent(1),
          },
        ],
      },
    ],
  })
const PUT_A = `${LESSON}/items/a/answer`
const formOf = (at: number) => document.querySelectorAll('form')[at]
const resultIn = (form: HTMLElement) =>
  form.querySelector(`.${frameStyles.resultLine}`)?.textContent
const sentAt = (result: string, submittedAt = SENT) =>
  Response.json({ itemId: 'a', result, submittedAt })

// What the item `a` shows once the read after its send found no answer.
function expectUnanswered(form: HTMLElement) {
  expect(resultIn(form)).toBeUndefined()
  expect(within(form).queryByText(en.studentLesson.resultLoadFailed)).toBeNull()
  expect(
    within(form).queryByRole('button', { name: en.ui.tryAgain }),
  ).toBeNull()
  expect(
    within(form).queryByRole('button', { name: /^Answer again/ }),
  ).toBeNull()
}

const photoContent = {
  type: 'photo-answer',
  content: { prompt: 'Photograph it.', maxPhotos: 3 },
}
const voiceContent = {
  type: 'voice-recording',
  content: { prompt: 'Say it.', timeLimitSeconds: 60 },
}
const removePhotos = (form: HTMLElement) =>
  within(form).queryAllByRole('button', { name: /^Remove photo/ })
const recordIn = (form: HTMLElement) =>
  within(form).queryByRole('button', { name: 'Record' })

async function openWithTake(
  item: Record<string, unknown>,
  attach: (block: HTMLElement) => Promise<void>,
  routes: Record<string, Handler>,
) {
  fakeMedia()
  backend(twoItems(item), {
    [PUT_A]: () => sentAt('unchecked'),
    ...routes,
  })
  open()
  await screen.findByText('Item b')
  await act(async () => {})
  await attach(formOf(0))
}

const send = async (form: HTMLElement) => {
  await act(async () => {
    fireEvent.click(within(form).getByRole('button', { name: 'Send' }))
  })
}

test.each([
  ['photo', photoContent, attachPhoto],
  ['recording', voiceContent, attachRecording],
])(
  '[web-student-content/R4-S29] The read after a send is the first to see a reset: the %s field is left empty',
  async (kind, item, attach) => {
    await openWithTake(item, attach, {})
    const left = () =>
      kind === 'photo'
        ? removePhotos(formOf(0)).length
        : recordIn(formOf(0))
          ? 0
          : 1
    expect(left()).toBe(1)

    await send(formOf(0))

    await waitFor(() => expect(calls(ANSWERS)).toHaveLength(2))
    await waitFor(() => expect(left()).toBe(0))
    expect(puts()).toHaveLength(1)
    expectUnanswered(formOf(0))
  },
)

test('[web-student-content/R4-S29] "Try again" that finds no answer leaves the field empty and focuses "Send"', async () => {
  let reads = 0
  await openWithTake(photoContent, attachPhoto, {
    [ANSWERS]: () => {
      reads += 1
      return reads === 2 ? failing() : Response.json([])
    },
  })
  await send(formOf(0))
  await screen.findByText(en.studentLesson.resultLoadFailed)
  const retry = tryAgain()
  retry.focus()

  await act(async () => {
    fireEvent.click(retry)
  })

  await waitFor(() => expect(removePhotos(formOf(0))).toHaveLength(0))
  expectUnanswered(formOf(0))
  expect(document.activeElement).toBe(
    within(formOf(0)).getByRole('button', { name: 'Send' }),
  )
})

test('[web-student-content/R4-S29] A reset leaves the typed text of a free-text item', async () => {
  backend(
    twoItems({
      type: 'free-text',
      content: { prompt: 'Write.', maxLength: 100 },
    }),
    { [PUT_A]: () => sentAt('unchecked') },
  )
  open()
  await screen.findByText('Item b')
  await act(async () => {})
  const box = () => within(formOf(0)).getByRole('textbox') as HTMLInputElement
  fireEvent.change(box(), { target: { value: 'typed' } })

  await send(formOf(0))

  await waitFor(() => expect(calls(ANSWERS)).toHaveLength(2))
  await act(async () => {})
  expect(box().value).toBe('typed')
  expectUnanswered(formOf(0))
})

test.each(['answers', 'fails'])(
  '[web-student-content/R4-S30] A "Reload" sent before a "Check" whose own read %s first',
  async (outcome) => {
    // given a stored wrong "go" and a second item that offers "Reload"
    const lessonRead = pending()
    const answersRead = pending()
    const old = () =>
      Response.json([entryOf('a', { answer: ['go'], marks: ['wrong'] })])
    const newer = '2026-02-01T00:00:00Z'
    let loads = 0
    let reads = 0
    backend(
      () => {
        loads += 1
        return loads === 1
          ? twoItems({ type: 'gap-fill', content: gapContent(1) })()
          : (lessonRead.promise as unknown as Response)
      },
      {
        [ANSWERS]: () => {
          reads += 1
          if (reads === 1) return old()
          if (reads === 2) {
            return answersRead.promise as unknown as Response
          }
          return outcome === 'fails'
            ? failing()
            : Response.json([
                entryOf('a', {
                  answer: ['gone'],
                  result: 'correct',
                  submittedAt: newer,
                }),
              ])
        },
        [PUT_A]: () => sentAt('correct', newer),
        [`${LESSON}/items/b/answer`]: () =>
          withErrors(400, 'VALIDATION_FAILED', [
            { field: 'answer', code: 'TOO_SHORT' },
          ]),
      },
    )
    open()
    await screen.findByText('Item b')
    await act(async () => {})
    fireEvent.click(within(formOf(1)).getByRole('button', { name: 'Check' }))
    await banner(en.studentLesson.answerInvalid)
    fireEvent.click(
      within(formOf(1)).getByRole('button', {
        name: en.studentLesson.reload,
      }),
    )
    await waitFor(() => expect(reads).toBe(2))

    // when "gone" is sent and its own read ends before the reads of "Reload"
    const box = () => within(formOf(0)).getByRole('textbox') as HTMLInputElement
    fireEvent.change(box(), { target: { value: 'gone' } })
    await act(async () => {
      fireEvent.click(within(formOf(0)).getByRole('button', { name: 'Check' }))
    })
    if (outcome === 'fails') {
      await screen.findByText(en.studentLesson.resultLoadFailed)
    } else {
      await waitFor(() =>
        expect(resultIn(formOf(0))).toBe(en.studentLesson.result.correct),
      )
    }
    const sent = box()
    lessonRead.finish(twoItems({ type: 'gap-fill', content: gapContent(1) })())
    answersRead.finish(old())

    // then the remounted item keeps the newer answer
    await waitFor(() => expect(box()).not.toBe(sent))
    expect(box().value).toBe('gone')
    expect(resultIn(formOf(0))).toBe(en.studentLesson.result.correct)
    expect(
      within(formOf(0)).queryByText(en.studentLesson.previousResult),
    ).toBeNull()
    expect(
      within(formOf(0)).queryByText(en.studentLesson.resultLoadFailed) !== null,
    ).toBe(outcome === 'fails')
    expect(
      within(formOf(0)).queryByRole('button', { name: en.ui.tryAgain }) !==
        null,
    ).toBe(outcome === 'fails')
  },
)

test('[web-student-content/R4-S32] An unchanged answer sent again, and the read after it fails', async () => {
  let reads = 0
  backend(twoItems({ type: 'gap-fill', content: gapContent(1) }), {
    [ANSWERS]: () => {
      reads += 1
      return reads === 1
        ? Response.json([entryOf('a', { answer: ['goed'] })])
        : failing()
    },
    [PUT_A]: () => sentAt('wrong'),
  })
  open()
  await screen.findByText('Item b')
  await act(async () => {})

  await act(async () => {
    fireEvent.click(within(formOf(0)).getByRole('button', { name: 'Check' }))
  })

  await screen.findByText(en.studentLesson.resultLoadFailed)
  expect(resultIn(formOf(0))).toBe(en.studentLesson.result.wrong)
  expect(within(formOf(0)).queryByText(/Right answer/)).toBeNull()
  expect(
    within(formOf(0)).getByRole('button', { name: en.ui.tryAgain }),
  ).toBeTruthy()
  expect(
    within(formOf(0)).queryByText(en.studentLesson.previousResult),
  ).toBeNull()
})

test('[web-student-content/R4-S14] fields held after a "Reload" show nothing of an earlier read', async () => {
  let reads = 0
  backend(twoItems({ type: 'gap-fill', content: gapContent(1) }), {
    [ANSWERS]: () => {
      reads += 1
      return reads === 1 ? Response.json([entryOf('a')]) : failing()
    },
    [`${LESSON}/items/b/answer`]: () =>
      withErrors(400, 'VALIDATION_FAILED', [
        { field: 'answer', code: 'TOO_SHORT' },
      ]),
  })
  open()
  await screen.findByText('Item b')
  await act(async () => {})
  const box = () => within(formOf(0)).getByRole('textbox') as HTMLInputElement
  expect(box().value).toBe('go')
  fireEvent.click(within(formOf(1)).getByRole('button', { name: 'Check' }))
  await banner(en.studentLesson.answerInvalid)

  fireEvent.click(
    within(formOf(1)).getByRole('button', { name: en.studentLesson.reload }),
  )

  await screen.findByText(en.studentLesson.answersFailed)
  expect(box().disabled).toBe(true)
  expect(box().value).toBe('')
  expect(resultIn(formOf(0))).toBeUndefined()
})

// "Reload" remounts the frames while the restart of item `a` is pending: the answers read of
// that load still has the entry, and the 204 comes after it.
async function removedAfterReload({
  item = { type: 'gap-fill', content: gapContent(1) },
  entry = entryOf('a', { answer: ['go'] }),
  afterDelete = () => Response.json([]),
  meanwhile = async () => {},
}: {
  item?: Record<string, unknown>
  entry?: ReturnType<typeof entryOf>
  afterDelete?: Handler
  // Runs on the new frames before the 204.
  meanwhile?: () => Promise<void>
} = {}) {
  const held = pending()
  const slow = pending()
  let loads = 0
  let reads = 0
  backend(
    () => {
      loads += 1
      return loads === 1
        ? twoItems(item)()
        : (slow.promise as unknown as Response)
    },
    {
      [ANSWERS]: () => {
        reads += 1
        return reads < 3 ? Response.json([entry]) : afterDelete()
      },
      [`${LESSON}/items/b/answer`]: () =>
        withErrors(400, 'VALIDATION_FAILED', [
          { field: 'answer', code: 'TOO_SHORT' },
        ]),
    },
  )
  open()
  await screen.findByText('Item b')
  await act(async () => {})
  fireEvent.click(within(formOf(1)).getByRole('button', { name: 'Check' }))
  await banner(en.studentLesson.answerInvalid)
  deleting(() => held.promise as never)
  fireEvent.click(startAgain(formOf(0), 'Answer again: Item a'))
  const before = formOf(0)
  fireEvent.click(
    within(formOf(1)).getByRole('button', { name: en.studentLesson.reload }),
  )
  await waitFor(() => expect(loads).toBe(2))
  fireEvent.click(
    within(itemDialog()).getByRole('button', { name: 'Answer again' }),
  )
  slow.finish(twoItems(item)())
  await waitFor(() => expect(formOf(0)).not.toBe(before))
  expect([loads, reads]).toEqual([2, 2])
  await meanwhile()

  await act(async () => held.finish(noContent()))
  await waitFor(() => expect(reads).toBe(3))
  await act(async () => {})
}

test('[web-student-content/R8-S1] A 204 after a Reload remounted the item: the answers read again decide what it shows', async () => {
  await removedAfterReload()

  await waitFor(() => expectUnanswered(formOf(0)))
  expect(
    (within(formOf(0)).getByRole('textbox') as HTMLInputElement).value,
  ).toBe('go')
  expect(within(formOf(0)).getByRole('button', { name: 'Check' })).toBeTruthy()
  expect(lessonButton()).toBeNull()
  expect(deletes()).toHaveLength(1)
})

test.each([
  ['"Answer again"', () => startAgain(formOf(0), 'Answer again: Item a')],
  [
    'the result line',
    () => formOf(0).querySelector<HTMLElement>(`.${frameStyles.resultLine}`)!,
  ],
])(
  '[web-student-content/R8-S1] Such a read takes %s from under the focus: "Check" takes it',
  async (_, target) => {
    await removedAfterReload({
      meanwhile: async () => {
        act(() => target().focus())
        expect(document.activeElement).toBe(target())
      },
    })

    await waitFor(() => expectUnanswered(formOf(0)))
    expect(document.activeElement).toBe(
      within(formOf(0)).getByRole('button', { name: 'Check' }),
    )
  },
)

test('[web-student-content/R8-S1] Such a read leaves focus that is elsewhere', async () => {
  const other = () => within(formOf(1)).getByRole('textbox')

  await removedAfterReload({
    meanwhile: async () => act(() => other().focus()),
  })

  await waitFor(() => expectUnanswered(formOf(0)))
  expect(document.activeElement).toBe(other())
})

test('[web-student-content/R8-S1] A failed read after such a 204 leaves the page as it was', async () => {
  await removedAfterReload({ afterDelete: failing })

  expect(resultIn(formOf(0))).toBe(en.studentLesson.result.wrong)
  expect(startAgain(formOf(0), 'Answer again: Item a')).toBeTruthy()
  expect(
    (within(formOf(0)).getByRole('textbox') as HTMLInputElement).value,
  ).toBe('go')
  expect(lessonButton()).toBeTruthy()
})

test('[web-student-content/R8-S1] After such a 204 the removed photo leaves the field and a newer unsent one stays', async () => {
  const removed = '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f71'
  fakeMedia()

  await removedAfterReload({
    item: photoContent,
    entry: entryOf('a', {
      answer: { mediaIds: [removed] },
      result: 'unchecked',
    }),
    meanwhile: async () => {
      await attachPhoto(formOf(0))
      expect(removePhotos(formOf(0))).toHaveLength(2)
    },
  })

  await waitFor(() => expect(removePhotos(formOf(0))).toHaveLength(1))
  await send(formOf(0))
  const sent = fetchMock.mock.calls
    .filter((call) => String(call[0]) === `/api/${PUT_A}`)
    .at(-1)![1] as RequestInit
  expect(sent.body).toBe(JSON.stringify({ mediaIds: [MEDIA] }))
})

// "dog" is sent in the free-text item over the stored "cat" with the `PUT` held, and "Reload"
// of the other item remounts both.
async function reloadedDuringSend() {
  const put = pending()
  let listed = entryOf('a', {
    answer: 'cat',
    result: 'unchecked',
    marks: null,
    acceptedAnswers: null,
  })
  backend(twoItems({ type: 'free-text', content: { prompt: 'Write.' } }), {
    [ANSWERS]: () => Response.json([listed]),
    [PUT_A]: () => put.promise as never,
    [`${LESSON}/items/b/answer`]: () =>
      withErrors(400, 'VALIDATION_FAILED', [
        { field: 'answer', code: 'TOO_SHORT' },
      ]),
  })
  open()
  await screen.findByText('Item b')
  await act(async () => {})
  fireEvent.click(within(formOf(1)).getByRole('button', { name: 'Check' }))
  await banner(en.studentLesson.answerInvalid)
  const box = () => within(formOf(0)).getByRole<HTMLTextAreaElement>('textbox')
  fireEvent.change(box(), { target: { value: 'dog' } })
  await send(formOf(0))
  const before = formOf(0)

  await act(async () => {
    fireEvent.click(
      within(formOf(1)).getByRole('button', { name: en.studentLesson.reload }),
    )
  })
  await waitFor(() => expect(formOf(0)).not.toBe(before))
  await act(async () => {})

  expect(box().value).toBe('dog')
  expect(box().matches(':disabled')).toBe(true)
  expect(
    within(formOf(0))
      .getByRole('button', { name: en.studentLesson.sending })
      .matches(':disabled'),
  ).toBe(true)
  await act(async () => void fireEvent.submit(formOf(0)))
  expect(puts().filter((call) => String(call[0]).includes(PUT_A))).toHaveLength(
    1,
  )
  return {
    box,
    answer: async (response: Response) => {
      if (response.ok) listed = { ...listed, answer: 'dog', submittedAt: LATER }
      await act(async () => put.finish(response))
    },
  }
}

const LATER = '2026-01-02T00:00:00Z'

test('[web-student-content/R4-S31] A "Reload" while a send is pending', async () => {
  const { box, answer } = await reloadedDuringSend()

  await answer(sentAt('unchecked', LATER))

  await waitFor(() => expect(box().matches(':disabled')).toBe(false))
  expect(box().value).toBe('dog')
  expect(resultIn(formOf(0))).toBe(en.studentLesson.result.unchecked)
  expect(
    within(formOf(0)).queryByText(en.studentLesson.previousResult),
  ).toBeNull()
  expect(
    within(formOf(0))
      .queryAllByRole('status')
      .map((region) => region.textContent),
  ).toContain(en.studentLesson.result.unchecked)
  expect(document.activeElement).toBe(lessonH1())
})

test('[web-student-content/R4-S31] A "Reload" while a send that then fails is pending', async () => {
  const { box, answer } = await reloadedDuringSend()

  await answer(problem(500, 'INTERNAL_ERROR'))

  await within(formOf(0)).findByText(en.studentLesson.sendFailed)
  expect(box().value).toBe('dog')
  expect(document.activeElement).toBe(lessonH1())
  await send(formOf(0))
  const sent = puts().filter((call) => String(call[0]).includes(PUT_A))
  expect(sent).toHaveLength(2)
  expect(String((sent[1][1] as RequestInit).body)).toContain('dog')
})

test('a send pending while the answers read of a "Reload" fails keeps its value for the fields that open again', async () => {
  const put = pending()
  let reads = 0
  backend(twoItems({ type: 'free-text', content: { prompt: 'Write.' } }), {
    [ANSWERS]: () => {
      reads += 1
      return reads === 2 ? failing() : Response.json([])
    },
    [PUT_A]: () => put.promise as never,
    [`${LESSON}/items/b/answer`]: () =>
      withErrors(400, 'VALIDATION_FAILED', [
        { field: 'answer', code: 'TOO_SHORT' },
      ]),
  })
  open()
  await screen.findByText('Item b')
  await act(async () => {})
  fireEvent.click(within(formOf(1)).getByRole('button', { name: 'Check' }))
  await banner(en.studentLesson.answerInvalid)
  const box = () => within(formOf(0)).getByRole<HTMLTextAreaElement>('textbox')
  fireEvent.change(box(), { target: { value: 'dog' } })
  await send(formOf(0))
  await act(async () => {
    fireEvent.click(
      within(formOf(1)).getByRole('button', { name: en.studentLesson.reload }),
    )
  })
  await screen.findByText(en.studentLesson.answersFailed)

  // Held: empty, and nothing can be sent.
  expect(box().value).toBe('')
  expect(box().matches(':disabled')).toBe(true)
  await act(async () => void fireEvent.submit(formOf(0)))
  expect(puts().filter((call) => String(call[0]).includes(PUT_A))).toHaveLength(
    1,
  )

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  })
  await waitFor(() => expect(box().value).toBe('dog'))
  expect(
    within(formOf(0)).getByRole('button', { name: en.studentLesson.sending }),
  ).toBeTruthy()
})

// "dog" is sent in `a`, the "Reload" of `b` fails on the answers read, the send fails while the
// fields are held, and "Try again" opens them.
async function failedWhileHeld() {
  const put = pending()
  let reads = 0
  let sends = 0
  backend(twoItems({ type: 'free-text', content: { prompt: 'Write.' } }), {
    [ANSWERS]: () => {
      reads += 1
      return reads === 2 ? failing() : Response.json([])
    },
    [PUT_A]: () =>
      (++sends === 1 ? put.promise : new Promise(() => {})) as never,
    [`${LESSON}/items/b/answer`]: () =>
      withErrors(400, 'VALIDATION_FAILED', [
        { field: 'answer', code: 'TOO_SHORT' },
      ]),
  })
  open()
  await screen.findByText('Item b')
  await act(async () => {})
  const reload = async () => {
    fireEvent.click(within(formOf(1)).getByRole('button', { name: 'Check' }))
    await banner(en.studentLesson.answerInvalid)
    await act(async () => {
      fireEvent.click(
        within(formOf(1)).getByRole('button', {
          name: en.studentLesson.reload,
        }),
      )
    })
  }
  const box = () => within(formOf(0)).getByRole<HTMLTextAreaElement>('textbox')
  fireEvent.change(box(), { target: { value: 'dog' } })
  await send(formOf(0))
  await reload()
  await screen.findByText(en.studentLesson.answersFailed)

  await act(async () => put.finish(failing()))
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  })
  await waitFor(() => expect(box().matches(':disabled')).toBe(false))

  expect(box().value).toBe('dog')
  expect(within(formOf(0)).getAllByRole('alert')).toHaveLength(1)
  expect(within(formOf(0)).getByText(en.studentLesson.sendFailed)).toBeTruthy()
  return { box, reload }
}

test('a send that failed while its fields were held leaves its text unsent in the opened field, with the failure, and a press sends it', async () => {
  await failedWhileHeld()

  await send(formOf(0))

  const sent = puts().filter((call) => String(call[0]).includes(PUT_A))
  expect(sent).toHaveLength(2)
  expect(String((sent[1][1] as RequestInit).body)).toContain('dog')
})

test('a failure shown once is gone at the next "Reload", and its text is dropped', async () => {
  const { box, reload } = await failedWhileHeld()
  const before = formOf(0)

  await reload()
  await waitFor(() => expect(formOf(0)).not.toBe(before))
  await act(async () => {})

  expect(box().value).toBe('')
  expect(within(formOf(0)).queryByText(en.studentLesson.sendFailed)).toBeNull()
})
