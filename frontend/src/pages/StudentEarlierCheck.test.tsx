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
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { setWide } from '../test-viewport'

// The earlier check on the student's lesson and homework pages (web-student-content R14 and
// R15), against a stubbed backend.

// jsdom lays nothing out, so the Profile menu would find its trigger hidden and close.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => undefined,
}))

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('TZ', 'UTC')
  // jsdom has no scrollIntoView
  Element.prototype.scrollIntoView = vi.fn()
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
  'Earlier check by your teacher',
  'For the answer sent December 20, 2026',
  'Not correctChecked on December 21, 2026',
  'Comment from December 22, 2026',
  'Say it slowly',
]

const json = (body: unknown) => () => Response.json(body)
const noContent = () => new Response(null, { status: 204 })
const failing = () => new Response(null, { status: 500 })
const inTurn = (...routes: Route[]): Route => {
  let at = 0
  return () => routes[Math.min(at++, routes.length - 1)]()
}

const LESSON = 'student/courses/11/lessons/5'
const ANSWERS = `${LESSON}/answers`
const answerPath = (itemId: string) => `${LESSON}/items/${itemId}/answer`
const HOMEWORK = 'student/homework/5'

function backend(own: Record<string, Route>) {
  const routes: Record<string, Route> = {
    me: json({
      id: '1',
      name: 'Sam Student',
      email: 's@example.com',
      role: 'STUDENT',
      timeZone: 'UTC',
      nativeLanguage: 'en',
    }),
    languages: json([{ code: 'en', content: false }]),
    'student/courses': json([
      {
        id: '11',
        title: 'English B1',
        instructionLanguage: 'ru',
        targetLanguage: 'en',
      },
    ]),
    'student/homework': json([]),
    'student/teachers': json([]),
    ...own,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const path = String(url).replace('/api/', '').split('?')[0]
    const method = init?.method ?? 'GET'
    const handler = routes[method === 'GET' ? path : `${method} ${path}`]
    return Promise.resolve(handler ? handler() : failing())
  })
  return routes
}

const gets = (path: string) =>
  fetchMock.mock.calls.filter(
    ([url, init]) =>
      String(url).split('?')[0] === `/api/${path}` &&
      ((init as RequestInit | undefined)?.method ?? 'GET') === 'GET',
  )

function entry(itemId: string, extra: Record<string, unknown> = {}) {
  return {
    itemId,
    result: 'unchecked',
    answer: 'A small room.',
    submittedAt: '2026-12-23T10:00:00Z',
    itemChanged: false,
    locked: false,
    checkedAt: null,
    comment: null,
    commentedAt: null,
    previous: null,
    ...extra,
  }
}

// A lesson of free-text items i1, i2, ... with the stored answers.
function lessonBackend(
  count: number,
  answers: Route,
  own: Record<string, Route> = {},
) {
  return backend({
    [LESSON]: json({
      id: '5',
      title: 'Greetings',
      parts: [
        {
          id: 'p1',
          title: 'Practice',
          items: Array.from({ length: count }, (_, at) => ({
            id: `i${at + 1}`,
            type: 'free-text',
            title: `Item ${at + 1}`,
            content: { prompt: 'Write.' },
          })),
        },
      ],
    }),
    [ANSWERS]: answers,
    ...own,
  })
}

async function openPage(path: string) {
  setWide(true)
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
  await screen.findByRole('heading', { level: 1 })
  await waitFor(() => expect(view.container.querySelector('form')).toBeTruthy())
  await act(async () => {})
  return view
}
const openLesson = () => openPage('/student/courses/11/lessons/5')
const openHomework = () => openPage('/student/homework/5')

const forms = () => [...document.querySelectorAll('form')]
const form = (number = 1) => forms()[number - 1]
const box = (number = 1) =>
  within(form(number)).getByRole('textbox') as HTMLTextAreaElement
const type = (text: string, number = 1) =>
  fireEvent.change(box(number), { target: { value: text } })
const press = async (button: HTMLElement) => {
  await act(async () => {
    button.focus()
    fireEvent.click(button)
  })
}
const button = (name: string | RegExp, number = 1) =>
  within(form(number)).getByRole('button', { name })
const group = (number = 1, title = en.earlierCheck.titleStudent) =>
  within(form(number)).getByRole('group', { name: title })
// A locked free-text item has a group of its own ("Sent answer"): the block is found by name.
const queryGroups = () =>
  screen.queryAllByRole('group', { name: en.earlierCheck.titleStudent })
const noGroup = (number = 1) =>
  expect(
    within(form(number)).queryByRole('group', {
      name: en.earlierCheck.titleStudent,
    }),
  ).toBeNull()
const lines = (node: Element) =>
  [...node.querySelectorAll('p')].map((line) => line.textContent)
// The block that holds the result of an item: the parent of its group.
const resultBlock = (number = 1) => group(number).parentElement!
// The box of a sent free-text answer, the result rows of that type.
const sentAnswer = (answer: string) =>
  `${en.items.freeText.result.sent}${answer}`
const after = (before: Node, node: Node) =>
  Boolean(
    before.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING,
  )

function deferred() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const saved = (itemId: string) =>
  json({
    itemId,
    result: 'unchecked',
    submittedAt: '2026-12-24T09:00:00Z',
  })

test('[web-student-content/R14-S1] After a resubmit the earlier check shows without a reload', async () => {
  const checked = entry('i1', {
    result: 'wrong',
    checkedAt: earlier.checkedAt,
    comment: earlier.comment,
    commentedAt: earlier.commentedAt,
  })
  lessonBackend(
    1,
    inTurn(
      json([checked]),
      json([entry('i1', { answer: 'A large room.', previous: earlier })]),
    ),
    { [`PUT ${answerPath('i1')}`]: saved('i1') },
  )
  await openLesson()
  noGroup()

  type('A large room.')
  await press(button(en.studentLesson.send))
  await waitFor(() => expect(queryGroups()).toHaveLength(1))

  expect(lines(group())).toEqual(earlierLines)
  expect(group().querySelector('svg')).toBeTruthy()
  const block = resultBlock()
  expect([...block.children].map((child) => child.textContent)).toEqual([
    en.studentLesson.result.unchecked,
    sentAnswer('A large room.'),
    earlierLines.join(''),
  ])
  expect(after(block, button(/^Answer again/))).toBe(true)
  expect(gets(ANSWERS)).toHaveLength(2)
  expect(gets(LESSON)).toHaveLength(1)
})

test('[web-student-content/R14-S2] A verdict only, a comment only, and nothing', async () => {
  const none = { commentedAt: null, comment: null }
  lessonBackend(
    5,
    json([
      entry('i1', { previous: { ...earlier, ...none } }),
      entry('i2', {
        previous: { ...earlier, result: null, checkedAt: null },
      }),
      entry('i3', { previous: null }),
      entry('i4', { previous: 'wrong' }),
      entry('i5', {
        previous: { ...earlier, result: 'other', comment: '  ' },
      }),
    ]),
  )
  await openLesson()

  expect(lines(group(1))).toEqual(earlierLines.slice(0, 3))
  expect(lines(group(2))).toEqual([
    earlierLines[0],
    earlierLines[1],
    earlierLines[3],
    earlierLines[4],
  ])
  expect(group(2).querySelector('svg')).toBeNull()
  for (const number of [3, 4, 5]) {
    noGroup(number)
    expect(
      within(form(number)).getByText(en.studentLesson.result.unchecked),
    ).toBeTruthy()
  }
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-student-content/R14-S3] The earlier check stands beside a new verdict and comment', async () => {
  lessonBackend(
    1,
    json([
      entry('i1', {
        result: 'correct',
        checkedAt: '2026-12-24T09:30:00Z',
        comment: 'Much better',
        commentedAt: '2026-12-24T10:00:00Z',
        previous: earlier,
      }),
    ]),
  )
  await openLesson()

  const block = resultBlock()
  expect([...block.children].map((child) => child.textContent)).toEqual([
    `${en.studentLesson.result.correct}Checked by your teacher on December 24, 2026`,
    sentAnswer('A small room.'),
    'Comment from your teacher on December 24, 2026Much better',
    earlierLines.join(''),
  ])
  expect(block.lastElementChild).toBe(group())
  expect(after(block, button(/^Answer again/))).toBe(true)
})

test('[web-student-content/R14-S4] The block stays while the answer is edited, sent, changed or locked', async () => {
  const request = deferred()
  lessonBackend(
    4,
    json([
      entry('i1', { previous: earlier }),
      entry('i2', { previous: earlier }),
      entry('i3', { previous: earlier, itemChanged: true }),
      entry('i4', { previous: earlier, locked: true }),
    ]),
    { [`PUT ${answerPath('i2')}`]: () => request.promise },
  )
  await openLesson()

  type('A large room.', 1)
  await press(button(en.studentLesson.send, 2))

  expect(resultBlock(1).firstElementChild?.textContent).toBe(
    en.studentLesson.previousResult,
  )
  expect(resultBlock(2).getAttribute('aria-busy')).toBe('true')
  expect(within(form(3)).getByText(en.studentLesson.itemChanged)).toBeTruthy()
  expect(box(4).disabled).toBe(true)
  for (const number of [1, 2, 3, 4]) {
    expect(lines(group(number))).toEqual(earlierLines)
  }
})

test('[web-student-content/R14-S6] A failed re-read shows no earlier check until a retry succeeds', async () => {
  lessonBackend(
    1,
    inTurn(
      json([
        entry('i1', {
          result: 'wrong',
          checkedAt: earlier.checkedAt,
          previous: { ...earlier, comment: 'Older' },
        }),
      ]),
      failing,
      json([entry('i1', { previous: earlier })]),
    ),
    { [`PUT ${answerPath('i1')}`]: saved('i1') },
  )
  await openLesson()

  await press(button(en.studentLesson.send))
  await within(form()).findByText(en.studentLesson.resultLoadFailed)
  expect(
    within(form()).getByText(en.studentLesson.result.unchecked),
  ).toBeTruthy()
  noGroup()

  await press(button(en.ui.tryAgain))
  await waitFor(() => expect(queryGroups()).toHaveLength(1))
  expect(lines(group())).toEqual(earlierLines)
})

test('[web-student-content/R14-S7] Removing the answer removes the earlier check', async () => {
  lessonBackend(1, json([entry('i1', { previous: earlier })]), {
    [`DELETE ${answerPath('i1')}`]: noContent,
  })
  await openLesson()
  expect(lines(group())).toEqual(earlierLines)
  const block = resultBlock()

  await press(button(/^Answer again/))
  await press(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Answer again',
    }),
  )

  await waitFor(() => expect(block.isConnected).toBe(false))
  noGroup()
  expect(
    within(form()).queryByText(en.studentLesson.result.unchecked, {
      ignore: '[role="status"]',
    }),
  ).toBeNull()
  expect(gets(ANSWERS)).toHaveLength(1)
  expect(gets(LESSON)).toHaveLength(1)
})

// --- The homework page ---

function homeworkItem(id: string, fields: Record<string, unknown> = {}) {
  return {
    id,
    type: 'free-text',
    title: null,
    content: { prompt: 'Write.' },
    lessonId: '5',
    lessonTitle: 'Greetings',
    available: true,
    state: 'redo',
    locked: false,
    answer: null,
    ...fields,
  }
}

function homework(status: string, items: unknown[]) {
  return {
    id: '5',
    courseId: '11',
    courseTitle: 'English B1',
    teacherName: 'Anna',
    title: 'Week 1',
    instruction: null,
    dueDate: null,
    status,
    createdAt: '2026-12-09T12:00:00Z',
    sentAt: '2026-12-23T12:00:00Z',
    reviewComment: null,
    reviewCommentAt: null,
    items,
  }
}

const closedItem = homeworkItem('i2', {
  available: false,
  content: null,
  answer: entry('i2', { previous: earlier }),
})

test('[web-student-content/R14-S5] The homework page shows it after a save and on a completed homework', async () => {
  const returned = (answer: unknown) =>
    json(homework('returned', [homeworkItem('i1', { answer }), closedItem]))
  lessonBackend(1, json([]), {
    [HOMEWORK]: inTurn(
      returned(
        entry('i1', {
          result: 'wrong',
          checkedAt: earlier.checkedAt,
          comment: earlier.comment,
          commentedAt: earlier.commentedAt,
        }),
      ),
      returned(entry('i1', { answer: 'A large room.', previous: earlier })),
    ),
    [`PUT ${answerPath('i1')}`]: saved('i1'),
  })
  const view = await openHomework()
  expect(queryGroups()).toHaveLength(0)

  type('A large room.')
  await press(button(en.homeworkPage.save))
  await waitFor(() => expect(queryGroups()).toHaveLength(1))

  expect(lines(group())).toEqual(earlierLines)
  expect(resultBlock().firstElementChild?.textContent).toBe(
    en.studentLesson.result.unchecked,
  )
  // the item of the closed lesson has no frame and no block
  expect(queryGroups()).toHaveLength(1)
  expect(forms()).toHaveLength(1)
  view.unmount()

  backend({
    [HOMEWORK]: json(
      homework('completed', [
        homeworkItem('i1', {
          state: 'done',
          answer: entry('i1', { previous: earlier }),
        }),
      ]),
    ),
  })
  await openHomework()
  expect(lines(group())).toEqual(earlierLines)
})

// --- Russian, long text, keyboard ---

// The test bundle has plain spaces (vite.config.ts), so the U+00A0 after «К» is read from
// the file as it ships.
const shipped = JSON.parse(
  readFileSync(`${import.meta.dirname}/../i18n/ru.json`, 'utf8'),
) as typeof ru

test.each([['lesson'], ['homework']])(
  '[web-student-content/R15-S1] The student reads it in Russian on the %s page',
  async (page) => {
    await setUiLanguage('ru')
    const answers = [
      entry('i1', { previous: earlier }),
      entry('i2', { previous: undated }),
    ]
    if (page === 'lesson') {
      lessonBackend(2, json(answers))
      await openLesson()
    } else {
      backend({
        [HOMEWORK]: json(
          homework(
            'returned',
            answers.map((answer) => homeworkItem(answer.itemId, { answer })),
          ),
        ),
      })
      await openHomework()
    }
    const title = ru.earlierCheck.titleStudent
    expect(title).toBe('Прежняя проверка учителя')
    expect(shipped.earlierCheck.sent).toBe(
      'К\u00a0ответу, отправленному {{date}}',
    )
    expect(lines(group(1, title))).toEqual([
      title,
      'К ответу, отправленному 20 декабря 2026 г.',
      'НеверноПроверено: 21 декабря 2026 г.',
      'Комментарий от 22 декабря 2026 г.',
      'Say it slowly',
    ])
    expect(lines(group(2, title))).toEqual([
      title,
      'Неверно',
      'Комментарий',
      'Kept',
    ])
  },
)

test('[web-student-content/R15-S3] A long comment is kept whole as plain text on the lesson page', async () => {
  const long =
    `<b>bold</b> **x** https://example.com\n😀\n${'a'.repeat(60)}\n`.padEnd(
      2000,
      'Long comment.\n',
    )
  lessonBackend(
    1,
    json([entry('i1', { previous: { ...earlier, comment: long } })]),
  )
  await openLesson()

  const text = [...group().querySelectorAll('p')].at(-1)!
  expect(text.textContent).toBe(long)
  expect(text.children).toHaveLength(0)
  expect(group().querySelector('b, strong, a, [lang]')).toBeNull()
  expect(group().hasAttribute('lang')).toBe(false)
})

const tabStops = () =>
  [
    ...document.querySelectorAll(
      'a[href], button, input, textarea, select, [tabindex]:not([tabindex="-1"])',
    ),
  ].map((node) => node.getAttribute('aria-label') ?? node.textContent)

test('[web-student-content/R15-S4] The lesson page gains no tab stop or announcement', async () => {
  lessonBackend(1, json([entry('i1')]))
  await openLesson()
  const without = tabStops()
  cleanup()

  lessonBackend(
    1,
    inTurn(
      json([entry('i1', { previous: earlier })]),
      json([
        entry('i1', {
          previous: earlier,
          submittedAt: '2026-12-24T09:00:00Z',
        }),
      ]),
    ),
    { [`PUT ${answerPath('i1')}`]: saved('i1') },
  )
  await openLesson()
  expect(tabStops()).toEqual(without)
  expect(group().querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')

  await press(button(en.studentLesson.send))
  await waitFor(() => expect(gets(ANSWERS)).toHaveLength(3))
  await act(async () => {})
  const announced = [
    ...document.querySelectorAll(
      '[role="status"], [role="alert"], [aria-live]',
    ),
  ]
    .map((node) => node.textContent)
    .filter((text) => text !== '')
  expect(announced).toEqual([en.studentLesson.result.unchecked])
})
