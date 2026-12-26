import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { onCaughtError } from '../caughtError'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import {
  ItemTypesContext,
  type AnyItemTypeEntry,
  type ItemTypeEntry,
} from '../items/registry'
import { freeTextEntry } from '../items/free-text/entry'
import { gapFillEntry } from '../items/gapFill/entry'
import { setWide } from '../test-viewport'

// The earlier check on the teacher's results and homework review pages
// (web-course-students R14), against a stubbed backend.

// jsdom lays nothing out, so the Profile menu would find its trigger hidden and close.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => undefined,
}))

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('TZ', 'UTC')
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  await setUiLanguage('en')
})

type Route = () => Response | Promise<Response>

const earlier = {
  result: 'wrong',
  checkedAt: '2026-12-21T09:30:00Z',
  comment: 'Say it slowly',
  commentedAt: '2026-12-22T18:00:00Z',
  answerSubmittedAt: '2026-12-20T08:00:00Z',
}
const undated = {
  ...earlier,
  checkedAt: 'soon',
  comment: 'Kept',
  commentedAt: 'later',
  answerSubmittedAt: 'then',
}
// What the group of `earlier` reads, line by line.
const earlierLines = [
  'Earlier check',
  'For the answer sent December 20, 2026',
  'Not correctChecked on December 21, 2026',
  'Comment from December 22, 2026',
  'Say it slowly',
]

const json = (body: unknown) => () => Response.json(body)
const noContent = () => new Response(null, { status: 204 })
const inTurn = (...routes: Route[]): Route => {
  let at = 0
  return () => routes[Math.min(at++, routes.length - 1)]()
}

function entry(
  itemId: string,
  title: string,
  extra: Record<string, unknown> = {},
) {
  return {
    itemId,
    result: 'unchecked',
    answer: 'A small room.',
    submittedAt: '2026-12-23T10:00:00Z',
    checkedAt: null,
    comment: null,
    commentedAt: null,
    previous: null,
    item: { type: 'free-text', title, payload: { prompt: 'Write.' } },
    ...extra,
  }
}

const RESULTS = '/teacher/courses/c1/students/s1/lessons/l1'
const ANSWERS = 'teacher/courses/c1/students/s1/lessons/l1/answers'
const HOMEWORK = 'teacher/courses/c1/students/s1/homework/h1'

function backend(own: Record<string, Route>) {
  const routes: Record<string, Route> = {
    me: json({
      id: '1',
      name: 'Tess Teacher',
      email: 't@example.com',
      role: 'TEACHER',
      timeZone: 'UTC',
      nativeLanguage: 'en',
    }),
    languages: json([{ code: 'en', content: false }]),
    'teacher/courses/c1': json({
      id: 'c1',
      title: 'English B1',
      instructionLanguage: 'en',
      targetLanguage: null,
    }),
    'teacher/courses/c1/students': json([
      { id: 's1', name: 'Anna Smith', assignedAt: '2026-03-01T10:00:00Z' },
    ]),
    'teacher/courses/c1/students/s1/answers/unchecked': json([]),
    ...own,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const path = String(url).replace('/api/', '').split('?')[0]
    const method = init?.method ?? 'GET'
    const handler = routes[method === 'GET' ? path : `${method} ${path}`]
    return Promise.resolve(
      handler ? handler() : new Response(null, { status: 500 }),
    )
  })
  return routes
}

function open(path: string, types?: AnyItemTypeEntry[]) {
  setWide(true)
  const app = (
    <MemoryRouter
      initialEntries={[
        {
          pathname: path,
          state: {
            lessonTitle: 'Greetings',
            studentName: 'Anna Smith',
            userId: '1',
          },
        },
      ]}
    >
      <App />
    </MemoryRouter>
  )
  return render(
    types ? <ItemTypesContext value={types}>{app}</ItemTypesContext> : app,
    { onCaughtError },
  )
}

async function openResults(entries: unknown[], types?: AnyItemTypeEntry[]) {
  const routes = backend({ [ANSWERS]: json(entries) })
  open(RESULTS, types)
  await screen.findByRole('heading', { level: 2, name: 'Your room' })
  return routes
}

function homework(items: unknown[]) {
  return {
    id: 'h1',
    title: 'Week 1',
    instruction: 'Do both',
    dueDate: '2026-12-30',
    status: 'on review',
    createdAt: '2026-12-03T10:00:00Z',
    sentAt: '2026-12-23T10:00:00Z',
    completedAt: null,
    reviewComment: null,
    reviewCommentAt: null,
    items,
  }
}

function homeworkItem(
  itemId: string,
  title: string,
  previous?: unknown,
  answered = true,
) {
  return {
    itemId,
    lessonId: 'l1',
    lessonTitle: 'Greetings',
    type: 'free-text',
    title,
    state: 'todo',
    answer: answered
      ? {
          ...entry(itemId, title, { previous }),
          itemChanged: false,
          teacherOnly: false,
          attempts: 1,
          maxAttempts: null,
        }
      : null,
  }
}

async function openHomework(items: unknown[]) {
  backend({ [HOMEWORK]: json(homework(items)) })
  open('/teacher/courses/c1/students/s1/homework/h1')
  await screen.findByRole('heading', { level: 2, name: '1. Your room' })
}

const section = (name: string) =>
  screen.getByRole('heading', { level: 2, name }).closest('section')!
const row = (name: string) => within(section(name))
const group = (name: string, title = en.earlierCheck.title) =>
  row(name).getByRole('group', { name: title })
const noGroup = (name: string) =>
  expect(row(name).queryByRole('group', { name: 'Earlier check' })).toBeNull()
const lines = (element: HTMLElement) =>
  [...element.children].map((child) => child.textContent)
const button = (scope: string, name: string, title = scope) =>
  row(scope).getByRole('button', { name: `${name}: ${title}` })
const review = en.lessonResults.review

// Each node stands before the next one in the document.
function inOrder(...nodes: Element[]) {
  for (const [at, node] of nodes.slice(1).entries()) {
    expect(
      nodes[at].compareDocumentPosition(node) &
        Node.DOCUMENT_POSITION_FOLLOWING,
      `node ${at} stands before node ${at + 1}`,
    ).toBeTruthy()
  }
}

test('[web-course-students/R14-S1] A waiting answer shows the earlier check before the buttons', async () => {
  await openResults([entry('i1', 'Your room', { previous: earlier })])
  const block = group('Your room')
  expect(lines(block)).toEqual(earlierLines)
  expect(block.querySelector('svg')).not.toBeNull()
  inOrder(
    screen.getByRole('heading', { level: 2, name: 'Your room' }),
    row('Your room').getByText(en.studentLesson.result.unchecked),
    row('Your room').getByText('A small room.'),
    block,
    button('Your room', review.markCorrect),
    button('Your room', review.markWrong),
    row('Your room').getByRole('button', { name: /^Add comment/ }),
  )
})

test('[web-course-students/R14-S2] A verdict only and a comment only', async () => {
  await openResults([
    entry('i1', 'Your room', {
      previous: {
        ...earlier,
        result: 'correct',
        comment: null,
        commentedAt: null,
      },
    }),
    entry('i2', 'Your day', {
      previous: {
        ...earlier,
        result: null,
        checkedAt: null,
        comment: 'Repeat the ending',
      },
    }),
  ])
  expect(lines(group('Your room'))).toEqual([
    'Earlier check',
    'For the answer sent December 20, 2026',
    'CorrectChecked on December 21, 2026',
  ])
  expect(lines(group('Your day'))).toEqual([
    'Earlier check',
    'For the answer sent December 20, 2026',
    'Comment from December 22, 2026',
    'Repeat the ending',
  ])
  expect(group('Your day').querySelector('svg')).toBeNull()
})

test('[web-course-students/R14-S3] A missing or unusable earlier review shows nothing', async () => {
  const unusable: unknown[] = [
    null,
    undefined,
    'wrong',
    7,
    [earlier],
    {},
    { result: 'unchecked', comment: '  ' },
    { result: 'other', comment: 7 },
  ]
  await openResults([
    entry('i1', 'Your room', { previous: undated }),
    ...unusable.map((previous, at) =>
      entry(`u${at}`, `Item ${at}`, { previous }),
    ),
  ])
  for (const at of unusable.keys()) {
    noGroup(`Item ${at}`)
    expect(
      button(`Item ${at}`, review.markCorrect).hasAttribute('disabled'),
    ).toBe(false)
  }
  expect(screen.queryByRole('alert')).toBeNull()
  expect(lines(group('Your room'))).toEqual([
    'Earlier check',
    'Not correct',
    'Comment',
    'Kept',
  ])
  expect(document.body.textContent).not.toContain('Invalid Date')
})

test('[web-course-students/R14-S4] The earlier check stands beside a new review', async () => {
  await openResults([
    entry('i1', 'Your room', {
      result: 'correct',
      checkedAt: '2026-12-24T10:00:00Z',
      comment: 'Much better',
      commentedAt: '2026-12-24T10:00:00Z',
      previous: earlier,
    }),
  ])
  const block = group('Your room')
  const comment = row('Your room').getByText('Much better')
  inOrder(
    screen.getByRole('heading', { level: 2, name: 'Your room' }),
    row('Your room').getAllByText('Correct')[0],
    row('Your room').getByText('A small room.'),
    block,
    button('Your room', review.markCorrect),
    button('Your room', review.markWrong),
    button('Your room', review.takeBack),
    comment,
    row('Your room').getByRole('button', { name: /^Edit comment/ }),
    row('Your room').getByRole('button', { name: /^Remove comment/ }),
  )
  expect(within(block).getByText('Not correct')).toBeTruthy()
  expect(within(block).getByText('Say it slowly')).toBeTruthy()
  expect(block.contains(comment)).toBe(false)
})

test('[web-course-students/R14-S5] The homework review page shows the same', async () => {
  await openHomework([
    homeworkItem('i1', 'Your room', earlier),
    homeworkItem('i2', 'Your day', null),
    homeworkItem('i3', 'Your town', null, false),
  ])
  const block = group('1. Your room')
  expect(lines(block)).toEqual(earlierLines)
  const own = (name: string) => button('1. Your room', name, '1. Your room')
  inOrder(
    row('1. Your room').getByText('A small room.'),
    block,
    own(review.markCorrect),
    own(review.markWrong),
    row('1. Your room').getByRole('button', { name: /^Add comment/ }),
    row('1. Your room').getByRole('button', { name: /^Done/ }),
    row('1. Your room').getByRole('button', { name: /^Send back/ }),
  )
  noGroup('2. Your day')
  noGroup('3. Your town')
})

const stub: ItemTypeEntry = {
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

test('[web-course-students/R14-S6] The block stays when the type draws nothing or has no verdict buttons', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const of = (type: string, title: string) => ({
    item: { type, title, payload: {} },
    previous: earlier,
  })
  await openResults(
    [
      entry('i1', 'Your room', { previous: earlier, teacherOnly: true }),
      entry('i2', 'Unknown', of('x-unknown', 'Unknown')),
      entry('i3', 'Throws', of('resultThrows', 'Throws')),
      entry('i4', 'Auto', {
        result: 'correct',
        answer: ['cat'],
        marks: ['correct'],
        acceptedAnswers: [['cat']],
        previous: earlier,
        item: {
          type: 'gap-fill',
          title: 'Auto',
          payload: { segments: [{ type: 'gap', answers: ['cat'] }] },
        },
      }),
    ],
    [freeTextEntry, gapFillEntry, stub],
  )
  for (const title of ['Your room', 'Unknown', 'Throws', 'Auto']) {
    expect(lines(group(title))).toEqual(earlierLines)
  }
  expect(
    row('Auto').queryByRole('button', { name: /^Mark correct/ }),
  ).toBeNull()
  inOrder(
    group('Auto'),
    row('Auto').getByRole('button', { name: /^Add comment/ }),
  )
})

test('[web-course-students/R14-S7] A re-read brings the earlier check and a new review keeps it', async () => {
  const verdict = `PUT teacher/courses/c1/students/s1/lessons/l1/items/i1/answer/verdict`
  const routes = await openResults([entry('i1', 'Your room')])
  noGroup('Your room')
  const newer = {
    submittedAt: '2026-12-24T09:00:00Z',
    answer: 'A large room.',
    previous: earlier,
  }
  routes[verdict] = inTurn(
    () =>
      new Response(JSON.stringify({ status: 409, code: 'ANSWER_CHANGED' }), {
        status: 409,
        headers: { 'Content-Type': 'application/problem+json' },
      }),
    noContent,
  )
  routes[ANSWERS] = inTurn(
    json([entry('i1', 'Your room', newer)]),
    json([
      entry('i1', 'Your room', {
        ...newer,
        result: 'correct',
        checkedAt: '2026-12-24T10:00:00Z',
      }),
    ]),
  )
  const mark = () => button('Your room', review.markCorrect)
  mark().focus()
  fireEvent.click(mark())
  await row('Your room').findByText('A large room.')
  await waitFor(() => expect(mark().getAttribute('aria-disabled')).toBeNull())
  inOrder(group('Your room'), mark(), row('Your room').getByRole('alert'))
  expect(row('Your room').getByRole('alert').textContent).toBe(
    review.answerChanged,
  )
  expect(document.activeElement).toBe(mark())

  fireEvent.click(mark())
  await row('Your room').findByText(review.saved)
  expect(row('Your room').getByText('Correct')).toBeTruthy()
  expect(lines(group('Your room'))).toEqual(earlierLines)
})

// The test bundle has plain spaces (vite.config.ts), so the U+00A0 after «К» is read from
// the file as it ships.
const shipped = JSON.parse(
  readFileSync(`${import.meta.dirname}/../i18n/ru.json`, 'utf8'),
) as typeof ru

const ruLines = [
  'Прежняя проверка',
  'К ответу, отправленному 20 декабря 2026 г.',
  'НеверноПроверено: 21 декабря 2026 г.',
  'Комментарий от 22 декабря 2026 г.',
  'Say it slowly',
]
const ruUndatedLines = ['Прежняя проверка', 'Неверно', 'Комментарий', 'Kept']

test.each([['results'], ['homework review']])(
  '[web-student-content/R15-S1] The teacher reads it in Russian on the %s page',
  async (page) => {
    await setUiLanguage('ru')
    if (page === 'results') {
      await openResults([
        entry('i1', 'Your room', { previous: earlier }),
        entry('i2', 'Your day', { previous: undated }),
      ])
    } else {
      await openHomework([
        homeworkItem('i1', 'Your room', earlier),
        homeworkItem('i2', 'Your day', undated),
      ])
    }
    const n = page === 'results' ? ['', ''] : ['1. ', '2. ']
    const title = ru.earlierCheck.title
    expect(shipped.earlierCheck.sent).toBe(
      'К\u00a0ответу, отправленному {{date}}',
    )
    expect(lines(group(`${n[0]}Your room`, title))).toEqual(ruLines)
    expect(lines(group(`${n[1]}Your day`, title))).toEqual(ruUndatedLines)
  },
)

const tabStops = () =>
  [
    ...document.querySelectorAll(
      'a[href], button, input, textarea, select, [tabindex]:not([tabindex="-1"])',
    ),
  ].map((node) => node.getAttribute('aria-label') ?? node.textContent)

test('[web-student-content/R15-S4] The results page gains no tab stop or announcement', async () => {
  await openResults([entry('i1', 'Your room')])
  const without = tabStops()
  cleanup()

  const routes = await openResults([
    entry('i1', 'Your room', { previous: earlier }),
  ])
  expect(group('Your room')).toBeTruthy()
  expect(tabStops()).toEqual(without)
  routes[
    'PUT teacher/courses/c1/students/s1/lessons/l1/items/i1/answer/verdict'
  ] = noContent
  routes[ANSWERS] = json([
    entry('i1', 'Your room', {
      result: 'correct',
      checkedAt: '2026-12-24T10:00:00Z',
      previous: earlier,
    }),
  ])
  fireEvent.click(button('Your room', review.markCorrect))
  await row('Your room').findByText(review.saved)
  const announced = [
    ...section('Your room').querySelectorAll(
      '[role="status"], [role="alert"], [aria-live]',
    ),
  ]
    .map((node) => node.textContent)
    .filter((text) => text !== '')
  expect(announced).toEqual([review.saved])
})
