import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import en from '../i18n/en.json'
import { setWide } from '../test-viewport'
import { find } from '../ui/translateTestSupport'
import { SETTLE_DELAY } from '../ui/useTranslateSelection'

// The three pages that offer translation (web-translate R1-R3), with the backend stubbed at
// `fetch`. jsdom lays nothing out, so the rectangles of a range are stubbed.

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  Range.prototype.getBoundingClientRect = () => new DOMRect()
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList
  setWide(true)
})

afterEach(() => {
  cleanup()
  document.getSelection()!.removeAllRanges()
  localStorage.clear()
  sessionStorage.clear()
  fetchMock.mockReset()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

type Handler = () => Response | Promise<Response>

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

const THEORY = 'I like green apples.\n\nThey are sweet.'
const theory = (id: string, text: string, fields = {}) => ({
  id,
  type: 'theory',
  title: null,
  content: { text },
  ...fields,
})
const gapFill = (id: string, fields = {}) => ({
  id,
  type: 'gap-fill',
  title: null,
  content: {
    segments: [{ type: 'text', text: 'I have a ' }, { type: 'gap' }],
  },
  ...fields,
})

const homeworkItem = (lessonId: string) => ({
  lessonId,
  lessonTitle: 'Past',
  available: true,
  state: 'todo',
  locked: false,
  answer: null,
})

const ANSWERED = {
  translation: 'зелёные яблоки',
  sourceLanguage: 'en',
  targetLanguage: 'ru',
}

const translatePath = (lesson: string, item: string) =>
  `POST student/courses/c1/lessons/${lesson}/items/${item}/translate`
const PREVIEW_TRANSLATE =
  'POST teacher/courses/c1/lessons/l1/parts/p2/items/i1/translate'
const ADD = 'POST student/vocabulary'

type World = {
  role?: 'STUDENT' | 'TEACHER'
  // `null`: a user with none, as an admin has.
  native?: string | null
  target?: string | null
  lessonItems?: unknown[]
  homeworkItems?: unknown[]
  routes?: Record<string, Handler>
}

// The paths whose answer bodies the page has read, for the current `backend`.
let answered: string[] = []

function backend({
  role = 'STUDENT',
  native = 'ru',
  target = 'en',
  lessonItems = [theory('i1', THEORY), gapFill('i2')],
  homeworkItems = [
    theory('i2', 'Green pears.', homeworkItem('l2')),
    theory('i3', 'Red plums.', homeworkItem('l3')),
    gapFill('i4', homeworkItem('l3')),
  ],
  routes = {},
}: World = {}) {
  const course = {
    id: 'c1',
    title: 'English B1',
    instructionLanguage: 'en',
    targetLanguage: target,
  }
  const at = '2026-03-09T12:00:00Z'
  const all: Record<string, Handler> = {
    'GET me': () =>
      Response.json({
        id: '1',
        name: 'Sam',
        email: 's@example.com',
        role,
        timeZone: 'UTC',
        ...(native === null ? {} : { nativeLanguage: native }),
      }),
    'GET languages': () => Response.json([{ code: 'en', content: false }]),
    'GET student/courses': () => Response.json([course]),
    'GET student/courses/c1/lessons/l1': () =>
      Response.json({
        id: 'l1',
        title: 'Food',
        parts: [{ id: 'p1', title: 'Read', items: lessonItems }],
      }),
    'GET student/courses/c1/lessons/l1/answers': () => Response.json([]),
    'GET student/homework/5': () =>
      Response.json({
        id: '5',
        courseId: 'c1',
        courseTitle: 'English B1',
        teacherName: 'Anna',
        title: 'Week 1',
        instruction: null,
        dueDate: null,
        status: 'new',
        createdAt: at,
        sentAt: null,
        reviewComment: null,
        reviewCommentAt: null,
        items: homeworkItems,
      }),
    'GET teacher/courses/c1': () => Response.json(course),
    'GET teacher/courses/c1/lessons': () =>
      Response.json([{ id: 'l1', title: 'Food', position: 1 }]),
    'GET teacher/courses/c1/lessons/l1/parts': () =>
      Response.json([
        { id: 'p2', title: 'Read', position: 1, createdAt: at, updatedAt: at },
      ]),
    'GET teacher/courses/c1/lessons/l1/parts/p2/items': () =>
      Response.json([
        {
          id: 'i1',
          type: 'theory',
          title: null,
          payload: { text: THEORY },
          position: 1,
          version: 1,
          createdAt: at,
          updatedAt: at,
        },
      ]),
    [translatePath('l1', 'i1')]: () => Response.json(ANSWERED),
    [translatePath('l1', 'i2')]: () => Response.json(ANSWERED),
    [translatePath('l2', 'i2')]: () => Response.json(ANSWERED),
    [translatePath('l3', 'i3')]: () => Response.json(ANSWERED),
    [translatePath('l3', 'i4')]: () => Response.json(ANSWERED),
    [PREVIEW_TRANSLATE]: () => Response.json(ANSWERED),
    [ADD]: () => Response.json({}, { status: 201 }),
    ...routes,
  }
  const mine: string[] = []
  answered = mine
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const path = String(url).replace('/api/', '').split('?')[0]
    const handler = all[`${init?.method ?? 'GET'} ${path}`]
    return Promise.resolve(
      handler ? handler() : problem(401, 'UNAUTHENTICATED'),
    ).then((response) => {
      for (const kind of ['json', 'text'] as const) {
        const read = response[kind].bind(response)
        response[kind] = async () => {
          const body = await read()
          mine.push(path)
          return body
        }
      }
      return response
    })
  })
}

// Every request as 'METHOD path' with its body.
const sent = () =>
  fetchMock.mock.calls.map(([url, init]) => {
    const { method = 'GET', body } = (init ?? {}) as RequestInit
    return {
      what: `${method} ${String(url).replace('/api/', '')}`,
      body: typeof body === 'string' ? (JSON.parse(body) as unknown) : body,
    }
  })
const posts = () => sent().filter((call) => call.what.startsWith('POST '))

const PAGES = {
  lesson: '/student/courses/c1/lessons/l1',
  homework: '/student/homework/5',
  preview: '/teacher/courses/c1/lessons/l1/preview',
}
type PageName = keyof typeof PAGES
const FIRST_TEXT: Record<PageName, RegExp> = {
  lesson: /I like green apples/,
  homework: /Green pears/,
  preview: /I like green apples/,
}

// Every address the router showed.
const addresses: unknown[] = []
function Address() {
  addresses.push(useLocation())
  return null
}

async function open(page: PageName, world: World = {}, text?: RegExp) {
  addresses.length = 0
  backend({
    ...(page === 'preview' ? { role: 'TEACHER' as const } : {}),
    ...world,
  })
  const view = render(
    <MemoryRouter initialEntries={[PAGES[page]]}>
      <App />
      <Address />
    </MemoryRouter>,
  )
  await screen.findByText(text ?? FIRST_TEXT[page])
  // The course, which decides whether translation is offered, can answer after the text.
  if (
    world.target !== null &&
    world.native !== null &&
    world.native !== 'en' &&
    !world.routes?.['GET student/courses'] &&
    !world.routes?.['GET teacher/courses/c1']
  )
    await waitFor(() =>
      expect(document.querySelector('[data-translate]')).not.toBeNull(),
    )
  return view
}

/** Selects from the start of `from` to the end of `to` and lets the selection rest. */
async function choose(from: string, to = from) {
  const main = screen.getByRole('main')
  const [startNode, start] = find(main, from)
  const [endNode, end] = find(main, to)
  const range = document.createRange()
  range.setStart(startNode, start)
  range.setEnd(endNode, end + to.length)
  const selection = document.getSelection()!
  selection.removeAllRanges()
  selection.addRange(range)
  await act(async () => {
    fireEvent(document, new Event('selectionchange'))
    // jsdom sends its own `selectionchange` from a `setImmediate`; it goes first.
    await new Promise((resolve) => setImmediate(resolve))
    await new Promise((resolve) => setTimeout(resolve, SETTLE_DELAY + 30))
  })
}

const translateButton = () =>
  screen.queryByRole('button', { name: 'Translate' })
const addButton = () =>
  screen.queryByRole('button', { name: 'Add to dictionary' })
const press = async (name: string) => {
  const button = await screen.findByRole('button', { name })
  await act(async () => fireEvent.click(button))
}

async function translate(from: string, to?: string) {
  await choose(from, to)
  await press('Translate')
  return screen.getByRole('dialog')
}

test('[web-translate/R1-S2] The lesson page sends the selection and its context to the student endpoint', async () => {
  await open('lesson')
  await translate('en app')

  expect(posts()).toEqual([
    {
      what: translatePath('l1', 'i1'),
      body: { selection: 'green apples', context: 'I like green apples.' },
    },
  ])
})

test('[web-translate/R1-S2] Runs of whitespace are sent as one space', async () => {
  await open(
    'lesson',
    { lessonItems: [theory('i1', 'I  like\n \ngreen   apples.')] },
    /apples/,
  )
  await translate('green', 'apples')

  expect(posts()[0].body).toEqual({
    selection: 'green apples',
    context: 'green apples.',
  })
})

test('[web-translate/R1-S3] The homework page uses the lesson of the item', async () => {
  await open('homework')
  await translate('pears')
  await press('Close translation')
  await translate('plums')

  expect(posts().map((call) => call.what)).toEqual([
    translatePath('l2', 'i2'),
    translatePath('l3', 'i3'),
  ])
})

test('[web-translate/R1-S4] The teacher preview sends to the teacher endpoint with the part', async () => {
  await open('preview')
  const panel = await translate('apples')

  expect(await within(panel).findByText('зелёные яблоки')).not.toBeNull()
  expect(posts()).toEqual([
    {
      what: PREVIEW_TRANSLATE,
      body: { selection: 'apples', context: 'I like green apples.' },
    },
  ])
})

const HIDDEN: [string, World][] = [
  ['the course has no target language', { target: null }],
  ['the reader speaks the target language', { native: 'en' }],
  ['the reader has no native language', { native: null }],
]
const HIDDEN_RUNS = [
  ...(Object.keys(PAGES) as PageName[]).flatMap((page) =>
    HIDDEN.map(([name, world]) => [page, name, world] as const),
  ),
  ...(['lesson', 'homework'] as const).map(
    (page) =>
      [
        page,
        'the course list fails',
        {
          routes: {
            'GET student/courses': () => problem(500, 'INTERNAL_ERROR'),
          },
        } satisfies World,
      ] as const,
  ),
  [
    'preview',
    'the course read fails',
    {
      routes: {
        'GET teacher/courses/c1': () => problem(500, 'INTERNAL_ERROR'),
      },
    } satisfies World,
  ] as const,
]

test.each(HIDDEN_RUNS)(
  '[web-translate/R1-S17] No button on the %s page where %s',
  async (page, _name, world) => {
    await open(page, world)
    // Nothing shows that nothing is offered, so wait for the course answer itself.
    await waitFor(() =>
      expect(answered).toContain(
        page === 'preview' ? 'teacher/courses/c1' : 'student/courses',
      ),
    )
    await choose(page === 'homework' ? 'pears' : 'apples')

    expect(translateButton()).toBeNull()
    expect(posts()).toEqual([])
    expect(screen.queryByRole('alert')).toBeNull()
  },
)

test.each(['translate', 'add'])(
  '[web-translate/R2-S9] A 401 of the %s request ends the session',
  async (request) => {
    const path = request === 'add' ? ADD : translatePath('l1', 'i1')
    await open('lesson', {
      routes: { [path]: () => problem(401, 'UNAUTHENTICATED') },
    })
    await choose('apples')
    await press('Translate')
    if (request === 'add') await press('Add to dictionary')

    expect(await screen.findByText(en.login.sessionEnded)).not.toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
  },
)

test.each(['lesson', 'homework'] as const)(
  '[web-translate/R2-S11] A typed answer stays through the whole flow on the %s page',
  async (page) => {
    let offline = true
    const path =
      page === 'lesson' ? translatePath('l1', 'i2') : translatePath('l3', 'i4')
    await open(page, {
      routes: {
        [path]: () => {
          if (offline) return Promise.reject(new TypeError('offline'))
          return Response.json(ANSWERED)
        },
      },
    })
    const input = screen.getByRole('textbox', {
      name: 'Gap 1',
    }) as HTMLInputElement
    fireEvent.change(input, { target: { value: 'cat' } })
    const reads = () => sent().filter((call) => call.what.startsWith('GET '))
    const before = reads()

    const panel = await translate('have')
    expect((await within(panel).findByRole('alert')).textContent).toBe(
      en.selectionTranslate.network,
    )
    offline = false
    await press('Try again')
    await press('Add to dictionary')
    expect(await within(panel).findByText('In your dictionary')).not.toBeNull()
    await press('Close translation')

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Gap 1' })).toBe(input)
    expect(input.value).toBe('cat')
    expect(reads()).toEqual(before)
    expect(posts().map((call) => call.what)).toEqual([path, path, ADD])
  },
)

test('[web-translate/R2-S12] Nothing of the text is kept or logged', async () => {
  const consoles = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
    (method) => vi.spyOn(console, method),
  )
  let failed = false
  await open(
    'lesson',
    {
      lessonItems: [theory('i1', 'The qqword stands by qqcontext.')],
      routes: {
        [translatePath('l1', 'i1')]: () => {
          if (failed) return Response.json({ translation: 'qqtranslated' })
          failed = true
          return problem(503, 'LLM_UNAVAILABLE')
        },
      },
    },
    /qqword/,
  )
  await translate('qqword')
  await press('Try again')
  await press('Add to dictionary')
  expect(await screen.findByText('In your dictionary')).not.toBeNull()

  expect(addresses.length).toBeGreaterThan(0)
  const kept = JSON.stringify([
    addresses,
    window.location.href,
    window.history.state,
    { ...localStorage },
    { ...sessionStorage },
    document.cookie,
    consoles.map((spy) => spy.mock.calls.map((call) => call.map(String))),
  ])
  expect(kept).not.toMatch(/qq(word|context|translated)/)
  const marked = sent().filter((call) =>
    /qq(word|context|translated)/.test(JSON.stringify(call)),
  )
  expect(marked.map((call) => call.what)).toEqual([
    translatePath('l1', 'i1'),
    translatePath('l1', 'i1'),
    ADD,
  ])
})

async function expectNothingFor(words: string[]) {
  for (const word of words) {
    await choose(word)
    expect(translateButton(), word).toBeNull()
  }
}

test('[web-translate/R1-S9] A teacher comment, the verdict, the result and the titles offer nothing on the lesson page', async () => {
  await open('lesson', {
    routes: {
      'GET student/courses/c1/lessons/l1/answers': () =>
        Response.json([
          {
            itemId: 'i2',
            result: 'wrong',
            answer: ['dog'],
            submittedAt: '2026-03-09T12:00:00Z',
            checkedAt: '2026-03-10T12:00:00Z',
            comment: 'Mind the article',
          },
        ]),
    },
  })
  await screen.findByText('Mind the article')

  await expectNothingFor([
    'Food',
    'Read',
    'Mind',
    'Checked',
    en.studentLesson.result.wrong,
    'Comment from',
  ])
  expect(posts()).toEqual([])
  // The same item offers its own text.
  await choose('have')
  expect(translateButton()).not.toBeNull()
})

test('[web-translate/R1-S9] The title of a closed homework item offers nothing', async () => {
  await open('homework', {
    homeworkItems: [
      theory('i2', 'Green pears.', homeworkItem('l2')),
      theory('i3', 'Red plums.', {
        ...homeworkItem('l3'),
        title: 'Colours',
        available: false,
      }),
    ],
  })

  await expectNothingFor(['Colours', 'Week'])
  expect(posts()).toEqual([])
  await choose('pears')
  expect(translateButton()).not.toBeNull()
})

test('[web-translate/R1-S9] The preview shows no hidden audio script', async () => {
  const at = '2026-03-09T12:00:00Z'
  await open(
    'preview',
    {
      routes: {
        'GET teacher/courses/c1/lessons/l1/parts/p2/items': () =>
          Response.json(
            [
              {
                type: 'theory',
                title: null,
                payload: { text: THEORY },
              },
              {
                type: 'audio',
                title: null,
                payload: {
                  mediaId: '11111111-1111-4111-8111-111111111111',
                  script: 'Hidden words',
                  scriptHidden: true,
                },
              },
            ].map((item, position) => ({
              ...item,
              id: `i${position + 1}`,
              position,
              version: 1,
              createdAt: at,
              updatedAt: at,
            })),
          ),
      },
    },
    /I like green apples/,
  )

  expect(document.querySelector('audio')).not.toBeNull()
  expect(screen.queryByText('Hidden words')).toBeNull()
})

test('[web-translate/R1-S23] A double click in an option sends no answer until the answer button', async () => {
  const answerPath = 'student/courses/c1/lessons/l1/items/t1/answer'
  await open(
    'lesson',
    {
      lessonItems: [
        theory('i1', THEORY),
        {
          id: 't1',
          type: 'test',
          title: null,
          content: {
            questions: [
              {
                text: 'Which is a fruit?',
                multiple: false,
                options: [{ text: 'A red apple' }, { text: 'A dog' }],
              },
            ],
          },
        },
      ],
      routes: {
        [`PUT ${answerPath}`]: () =>
          Response.json({ itemId: 't1', result: 'correct' }),
      },
    },
    /A red apple/,
  )
  const option = screen.getByText('A red apple')
  const click = async (detail: number) =>
    act(async () => {
      const mouse = { pointerType: 'mouse' }
      fireEvent.pointerDown(option, mouse)
      fireEvent.pointerUp(option, mouse)
      fireEvent.click(option, { detail })
    })
  const puts = () => sent().filter((call) => call.what.startsWith('PUT '))

  await click(1)
  await choose('red')
  await click(2)

  expect(translateButton()).not.toBeNull()
  expect(puts()).toEqual([])
  await press(en.studentLesson.check)
  expect(puts().map((call) => call.what)).toEqual([`PUT ${answerPath}`])
})

test('[web-translate/R3-S1] The teacher gets a translation and no add button', async () => {
  await open('preview')
  const panel = await translate('apples')

  expect(await within(panel).findByText('зелёные яблоки')).not.toBeNull()
  expect(addButton()).toBeNull()
})

test('[web-translate/R3-S2] The add on the lesson page carries the source of the word', async () => {
  await open('lesson')
  await translate('green', 'apples')
  await press('Add to dictionary')

  expect(posts().filter((call) => call.what === ADD)).toEqual([
    {
      what: ADD,
      body: {
        courseId: 'c1',
        lessonId: 'l1',
        itemId: 'i1',
        text: 'green apples',
        translation: 'зелёные яблоки',
        context: 'I like green apples.',
      },
    },
  ])
})

test('[web-translate/R3-S2] The add on the homework page names the lesson of the item, the words in NFC', async () => {
  await open('homework', {
    homeworkItems: [
      theory('i2', 'Green pears.', homeworkItem('l2')),
      theory('i3', 'A cafe\u0301 here.', homeworkItem('l3')),
    ],
  })
  await translate('cafe\u0301')
  await press('Add to dictionary')

  expect(posts().map((call) => call.body)).toEqual([
    { selection: 'cafe\u0301', context: 'A cafe\u0301 here.' },
    {
      courseId: 'c1',
      lessonId: 'l3',
      itemId: 'i3',
      text: 'café',
      translation: 'зелёные яблоки',
      context: 'A cafe\u0301 here.',
    },
  ])
})
