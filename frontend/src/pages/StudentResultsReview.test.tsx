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
import { onCaughtError } from '../caughtError'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import {
  ItemTypesContext,
  type AnyItemTypeEntry,
  type ItemTypeEntry,
} from '../items/registry'
import { freeTextEntry } from '../items/free-text/entry'
import { gapFillEntry } from '../items/gapFill/entry'
import { setWide } from '../test-viewport'
import { waitForFocus } from '../test-focus'

// The review actions of the teacher's results page (web-course-students R7, and R9 on a
// re-read), against a stubbed backend.

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  await setUiLanguage('en')
})

type Route = () => Response | Promise<Response>

const review = en.lessonResults.review

function problem(status: number, code = 'X') {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}
const failing = () => problem(500, 'INTERNAL_ERROR')
const noContent = () => new Response(null, { status: 204 })
const json = (body: unknown) => () => Response.json(body)

// A route that answers when the test says so; every call is held on its own.
function held() {
  const waiting: ((response: Response) => void)[] = []
  return {
    route: () => new Promise<Response>((resolve) => waiting.push(resolve)),
    calls: () => waiting.length,
    answer: (response: Route, at = 0) =>
      act(async () => {
        waiting[at](await response())
      }),
  }
}

// The first call takes the first route, and so on; the last one stays.
function inTurn(...routes: Route[]): Route {
  let at = 0
  return () => routes[Math.min(at++, routes.length - 1)]()
}

const SENT = '2026-12-02T10:00:00.1234567Z'
const LATER = '2026-12-03T09:00:00Z'

function entry(
  itemId: string,
  title: string,
  extra: Record<string, unknown> = {},
) {
  return {
    itemId,
    result: 'unchecked',
    answer: 'A small room.',
    submittedAt: SENT,
    checkedAt: null,
    comment: null,
    commentedAt: null,
    item: { type: 'free-text', title, payload: { prompt: 'Write.' } },
    ...extra,
  }
}
const checked = (result: string) => ({
  result,
  checkedAt: '2026-12-04T10:00:00Z',
})

const room = entry('i1', 'Your room')
const day = entry('i2', 'Your day')
const roomRight = entry('i1', 'Your room', checked('correct'))

const inList = (itemId: string, title: string) => ({
  lessonId: 'l1',
  lessonTitle: 'Greetings',
  itemId,
  itemType: 'free-text',
  itemTitle: title,
  submittedAt: SENT,
})

const paths = {
  answers: 'teacher/courses/c1/students/s1/lessons/l1/answers',
  list: 'teacher/courses/c1/students/s1/answers/unchecked',
}
const verdict = (itemId: string) =>
  `teacher/courses/c1/students/s1/lessons/l1/items/${itemId}/answer/verdict`
const put = (itemId: string) => `PUT ${verdict(itemId)}`
const remove = (itemId: string) => `DELETE ${verdict(itemId)}`

let routes: Record<string, Route> = {}

// A route is keyed by its path, or by method and path for a write.
function backend(own: Record<string, Route>) {
  routes = {
    me: () =>
      Response.json({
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
    [paths.answers]: json([room, day]),
    [paths.list]: json([]),
    ...own,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const path = String(url).replace('/api/', '').split('?')[0]
    const method = init?.method ?? 'GET'
    const handler = routes[method === 'GET' ? path : `${method} ${path}`]
    return Promise.resolve(
      handler ? handler() : problem(401, 'UNAUTHENTICATED'),
    )
  })
}

// Replaces routes once the page is up.
const change = (own: Record<string, Route>) => Object.assign(routes, own)

function sent(method: string, path: string) {
  return fetchMock.mock.calls
    .filter(
      (call) =>
        String(call[0]) === `/api/${path}` &&
        ((call[1] as RequestInit | undefined)?.method ?? 'GET') === method,
    )
    .map((call) => (call[1] as RequestInit).body)
}
const reads = () => [
  sent('GET', paths.answers).length,
  sent('GET', paths.list).length,
]
const writes = () =>
  fetchMock.mock.calls.filter((call) => {
    const method = (call[1] as RequestInit | undefined)?.method ?? 'GET'
    return method !== 'GET'
  }).length

async function open(
  shown = 'Your room',
  { types }: { types?: AnyItemTypeEntry[] } = {},
) {
  setWide(true)
  const app = (
    <MemoryRouter
      initialEntries={[
        {
          pathname: '/teacher/courses/c1/students/s1/lessons/l1',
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
  const view = render(
    types ? <ItemTypesContext value={types}>{app}</ItemTypesContext> : app,
    { onCaughtError },
  )
  await screen.findByRole('heading', { level: 2, name: shown })
  return view
}

const h2 = (name: string) => screen.getByRole('heading', { level: 2, name })
const row = (title: string) =>
  within(h2(title).closest('section') as HTMLElement)
const button = (title: string, name: string) =>
  row(title).getByRole('button', {
    name: `${name}: ${title}`,
  }) as HTMLButtonElement
const correct = (title: string) => button(title, review.markCorrect)
const wrong = (title: string) => button(title, review.markWrong)
const takeBack = (title: string) => button(title, review.takeBack)
const noTakeBack = (title: string) =>
  expect(
    row(title).queryByRole('button', {
      name: `${review.takeBack}: ${title}`,
    }),
  ).toBeNull()
const retry = (title: string) => button(title, en.ui.tryAgain)
const status = (title: string) => row(title).getByRole('status').textContent
const alerts = (title: string) =>
  row(title)
    .queryAllByRole('alert')
    .map((node) => node.textContent)
const pageAlerts = () =>
  screen.queryAllByRole('alert').map((node) => node.textContent)
const h1 = () => screen.getByRole('heading', { level: 1 })
const backLink = () => screen.getByRole('link', { name: 'Back: Anna Smith' })
const disabledByAria = (node: Element) => node.getAttribute('aria-disabled')
const loading = () => screen.queryByText(en.ui.loading)

function press(control: HTMLElement) {
  control.focus()
  fireEvent.click(control)
}
const saved = (title: string) =>
  waitFor(() => expect(status(title)).toBe('Saved.'))

test('[web-course-students/R7-S1] Which rows have the verdict buttons', async () => {
  const throwing: ItemTypeEntry = {
    code: 'throwing',
    names: { short: 'x', full: 'x', description: 'x' },
    icon: 'tTheory',
    initialPayload: () => ({}),
    outlineText: () => '',
    Editor: () => null,
    View: () => null,
    project: (payload) => payload,
    AnswerResult: () => {
      throw new Error('broken')
    },
  }
  const gap = (itemId: string, title: string, result: string) =>
    entry(itemId, title, {
      result,
      item: { type: 'gap-fill', title, payload: { segments: [] } },
    })
  const of = (itemId: string, title: string, type: string, extra = {}) =>
    entry(itemId, title, {
      item: { type, title, payload: { prompt: 'Write.' } },
      ...extra,
    })
  backend({
    [paths.answers]: json([
      of('a', 'Written', 'free-text'),
      of('b', 'Clip', 'video'),
      of('c', 'Photo', 'photo-answer', checked('correct')),
      gap('d', 'Right gaps', 'correct'),
      gap('e', 'Wrong gaps', 'wrong'),
      of('f', 'Broken', 'throwing'),
    ]),
  })
  await open('Written', { types: [freeTextEntry, gapFillEntry, throwing] })

  for (const title of ['Written', 'Clip', 'Broken', 'Photo']) {
    expect(correct(title).textContent).toBe('Mark correct')
    expect(correct(title).className).toContain('secondary')
    expect(wrong(title).textContent).toBe('Mark not correct')
    expect(wrong(title).className).toContain('secondary')
  }
  for (const title of ['Written', 'Clip', 'Broken']) noTakeBack(title)
  expect(takeBack('Photo').textContent).toBe('Take back verdict')
  expect(takeBack('Photo').className).toContain('muted')
  for (const title of ['Right gaps', 'Wrong gaps']) {
    expect(row(title).queryAllByRole('button')).toEqual([])
  }

  // after the answer
  const answer = row('Written').getByText('A small room.')
  expect(
    answer.compareDocumentPosition(correct('Written')) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(screen.queryByText(/Checked by your teacher/)).toBeNull()
  // the result line of the checked item is the word alone
  expect(row('Photo').getByText('Correct').closest('p')?.parentElement).toBe(
    correct('Photo').closest('section')?.querySelector('h2 + div'),
  )
})

test('[web-course-students/R7-S2] Marking an answer, while pending and after', async () => {
  const written = held()
  const other = held()
  const reread = held()
  backend({ [put('i1')]: written.route, [put('i2')]: other.route })
  await open()
  const before = reads()
  const markCorrect = correct('Your room')
  press(markCorrect)
  fireEvent.click(markCorrect)
  fireEvent.click(wrong('Your room'))

  expect(sent('PUT', verdict('i1'))).toEqual([
    `{"result":"correct","submittedAt":"${SENT}"}`,
  ])
  for (const control of [markCorrect, wrong('Your room')]) {
    expect(disabledByAria(control)).toBe('true')
    expect(control.disabled).toBe(false)
  }
  expect(markCorrect.textContent).toBe('Mark correct')
  expect(wrong('Your room').textContent).toBe('Mark not correct')
  expect(document.activeElement).toBe(markCorrect)
  expect(status('Your room')).toBe('Saving…')

  // the other row is usable
  expect(disabledByAria(correct('Your day'))).toBeNull()
  expect(disabledByAria(wrong('Your day'))).toBeNull()
  fireEvent.click(wrong('Your day'))
  expect(sent('PUT', verdict('i2'))).toHaveLength(1)
  markCorrect.focus()

  change({ [paths.answers]: reread.route })
  await written.answer(noContent)
  await waitFor(() => expect(reads()).toEqual([before[0] + 1, before[1] + 1]))
  expect(disabledByAria(markCorrect)).toBe('true')
  expect(status('Your room')).toBe('Saving…')
  expect(loading()).toBeNull()

  await reread.answer(json([roomRight, day]))
  await saved('Your room')
  expect(row('Your room').getByText('Correct')).toBeTruthy()
  expect(takeBack('Your room')).toBeTruthy()
  expect(disabledByAria(markCorrect)).toBeNull()
  expect(document.activeElement).toBe(markCorrect)
  expect(loading()).toBeNull()
})

test('[web-course-students/R7-S3] A verdict is changed and repeated', async () => {
  backend({
    [put('i1')]: noContent,
    [paths.answers]: inTurn(
      json([roomRight]),
      json([
        entry('i1', 'Your room', { ...checked('correct'), submittedAt: LATER }),
      ]),
      json([
        entry('i1', 'Your room', { ...checked('wrong'), submittedAt: LATER }),
      ]),
    ),
  })
  await open()
  press(correct('Your room'))
  // the first re-read has a later `submittedAt`: the second press sends that one
  await waitFor(() => expect(alerts('Your room')).toHaveLength(1))
  await waitFor(() => expect(disabledByAria(wrong('Your room'))).toBeNull())
  press(wrong('Your room'))
  await waitFor(() =>
    expect(row('Your room').getByText('Not correct')).toBeTruthy(),
  )
  await saved('Your room')
  expect(sent('PUT', verdict('i1'))).toEqual([
    `{"result":"correct","submittedAt":"${SENT}"}`,
    `{"result":"wrong","submittedAt":"${LATER}"}`,
  ])
  expect(screen.queryByRole('dialog')).toBeNull()
})

test.each([['stays'], ['moves']])(
  '[web-course-students/R7-S4] Taking a verdict back, focus %s',
  async (focus) => {
    const removed = held()
    backend({
      [paths.answers]: json([
        roomRight,
        entry('i2', 'Your day', checked('wrong')),
      ]),
      [remove('i1')]: removed.route,
    })
    await open()
    press(takeBack('Your room'))
    expect(sent('DELETE', verdict('i1'))).toEqual([undefined])
    expect(screen.queryByRole('dialog')).toBeNull()
    if (focus === 'moves') backLink().focus()

    change({
      [paths.answers]: json([room, entry('i2', 'Your day', checked('wrong'))]),
    })
    await removed.answer(noContent)
    await saved('Your room')
    expect(
      row('Your room').getByText(en.studentLesson.result.unchecked),
    ).toBeTruthy()
    noTakeBack('Your room')
    if (focus === 'moves') expect(document.activeElement).toBe(backLink())
    else await waitForFocus(correct('Your room'))
  },
)

test.each([['newer first'], ['older first']])(
  '[web-course-students/R7-S5] Overlapping re-reads never show an old answer (%s)',
  async (order) => {
    const reread = held()
    backend({ [put('i1')]: noContent, [put('i2')]: noContent })
    await open()
    change({ [paths.answers]: reread.route })
    press(correct('Your room'))
    await waitFor(() => expect(reread.calls()).toBe(1))
    press(correct('Your day'))
    await waitFor(() => expect(reread.calls()).toBe(2))

    const onlyA = json([roomRight, day])
    const both = json([roomRight, entry('i2', 'Your day', checked('correct'))])
    if (order === 'newer first') {
      await reread.answer(both, 1)
    } else {
      await reread.answer(onlyA, 0)
      for (const title of ['Your room', 'Your day']) {
        expect(disabledByAria(correct(title))).toBe('true')
        expect(status(title)).toBe('Saving…')
      }
      expect(
        row('Your day').getByText(en.studentLesson.result.unchecked),
      ).toBeTruthy()
      await reread.answer(both, 1)
    }
    for (const title of ['Your room', 'Your day']) {
      await saved(title)
      expect(row(title).getByText('Correct')).toBeTruthy()
    }
    if (order === 'newer first') {
      await reread.answer(onlyA, 0)
      expect(row('Your day').getByText('Correct')).toBeTruthy()
    }
  },
)

test('[web-course-students/R7-S6] The student sent a new answer', async () => {
  const newer = entry('i1', 'Your room', {
    answer: 'A large room.',
    submittedAt: LATER,
  })
  backend({
    [put('i1')]: inTurn(
      () => problem(409, 'ANSWER_CHANGED'),
      () => new Promise<Response>(() => undefined),
    ),
  })
  await open()
  const before = reads()
  change({ [paths.answers]: json([newer, day]) })
  press(correct('Your room'))
  await row('Your room').findByText('A large room.')
  await waitFor(() => expect(disabledByAria(correct('Your room'))).toBeNull())
  expect(alerts('Your room')).toEqual([review.answerChanged])
  expect(reads()).toEqual([before[0] + 1, before[1] + 1])
  expect(document.activeElement).toBe(correct('Your room'))
  expect(writes()).toBe(1)

  fireEvent.click(correct('Your room'))
  expect(sent('PUT', verdict('i1'))[1]).toBe(
    `{"result":"correct","submittedAt":"${LATER}"}`,
  )
  expect(alerts('Your room')).toEqual([])
})

test.each([['once'], ['twice']])(
  '[web-course-students/R7-S7] The new answer cannot be read, the retry failing %s',
  async (times) => {
    const second = held()
    backend({ [put('i1')]: () => problem(409, 'ANSWER_CHANGED') })
    await open()
    const newer = json([
      entry('i1', 'Your room', { answer: 'A large room.', submittedAt: LATER }),
      day,
    ])
    change({
      [paths.answers]:
        times === 'once'
          ? inTurn(failing, newer)
          : inTurn(failing, second.route, newer),
    })
    press(correct('Your room'))
    await waitFor(() =>
      expect(alerts('Your room')).toEqual([
        review.answerChanged,
        review.answersReloadFailed,
      ]),
    )
    expect(h2('Your day')).toBeTruthy()
    const again = retry('Your room')
    expect(again.textContent).toBe(en.ui.tryAgain)
    const before = reads()

    press(again)
    if (times === 'twice') {
      expect(disabledByAria(again)).toBe('true')
      expect(document.activeElement).toBe(again)
      fireEvent.click(again)
      expect(reads()).toEqual([before[0] + 1, before[1] + 1])
      await second.answer(failing)
      await waitFor(() => expect(disabledByAria(again)).toBeNull())
      expect(alerts('Your room')).toEqual([
        review.answerChanged,
        review.answersReloadFailed,
      ])
      expect(document.activeElement).toBe(again)
      fireEvent.click(again)
    }
    await row('Your room').findByText('A large room.')
    await waitFor(() =>
      expect(alerts('Your room')).toEqual([review.answerChanged]),
    )
    expect(
      row('Your room').queryByRole('button', { name: /^Try again/ }),
    ).toBeNull()
    await waitForFocus(h2('Your room'))
    expect(writes()).toBe(1)
  },
)

test('[web-course-students/R7-S7] A 404 whose re-read fails never says "saved"', async () => {
  backend({ [put('i1')]: () => problem(404, 'NOT_FOUND') })
  await open()
  change({ [paths.answers]: inTurn(failing, json([room, day])) })
  press(correct('Your room'))
  await waitFor(() =>
    expect(alerts('Your room')).toEqual([review.answersReloadFailed]),
  )
  expect(document.body.textContent).not.toMatch(/saved/i)
  press(retry('Your room'))
  await waitFor(() => expect(alerts('Your room')).toEqual([en.errors.generic]))
  expect(document.body.textContent).not.toMatch(/saved/i)
  expect(writes()).toBe(1)
})

test.each([
  ['is gone with the page'],
  ['lacks the item'],
  ['holds the item'],
  ['lacks the item, the teacher having moved on'],
])(
  '[web-course-students/R7-S8] The answer is not found and the re-read %s',
  async (run) => {
    const reread = held()
    backend({ [put('i1')]: () => problem(404, 'NOT_FOUND') })
    await open()
    change({ [paths.answers]: reread.route })
    press(correct('Your room'))
    await waitFor(() => expect(reread.calls()).toBe(1))
    if (run.endsWith('moved on')) backLink().focus()

    if (run === 'is gone with the page') {
      await reread.answer(() => problem(404, 'NOT_FOUND'))
      await screen.findByText(en.lessonResults.notFound)
      await waitForFocus(h1())
    } else if (run === 'holds the item') {
      await reread.answer(json([room, day]))
      await waitFor(() =>
        expect(alerts('Your room')).toEqual([en.errors.generic]),
      )
      expect(pageAlerts()).toEqual([en.errors.generic])
    } else {
      await reread.answer(json([day]))
      await waitFor(() => expect(pageAlerts()).toEqual([review.answerGone]))
      expect(h2('Your day')).toBeTruthy()
      expect(screen.queryByRole('heading', { name: 'Your room' })).toBeNull()
      if (run.endsWith('moved on')) {
        expect(document.activeElement).toBe(backLink())
      } else await waitForFocus(h1())
    }
  },
)

// The comment editor's text of R7-S9 is asserted with the comments (task 3.3).
test('[web-course-students/R7-S9] Saved, but the answers cannot be reloaded', async () => {
  backend({ [put('i1')]: noContent })
  await open()
  change({ [paths.answers]: inTurn(failing, json([roomRight, day])) })
  press(correct('Your room'))
  await waitFor(() =>
    expect(alerts('Your room')).toEqual([review.reloadFailed]),
  )
  expect(disabledByAria(correct('Your room'))).toBeNull()
  expect(status('Your room')).toBe('')
  expect(retry('Your room')).toBeTruthy()
  expect(h2('Your day')).toBeTruthy()
  expect(loading()).toBeNull()

  press(retry('Your room'))
  await waitFor(() =>
    expect(row('Your room').getByText('Correct')).toBeTruthy(),
  )
  await waitFor(() => expect(alerts('Your room')).toEqual([]))
  await waitForFocus(correct('Your room'))
  expect(writes()).toBe(1)
  expect(loading()).toBeNull()
})

test.each([
  ['PUT', () => problem(409, 'ANSWER_AUTO_CHECKED')],
  ['PUT', () => problem(413, 'PAYLOAD_TOO_LARGE')],
  ['PUT', failing],
  ['PUT', () => Promise.reject(new TypeError('network'))],
  ['DELETE', () => problem(409, 'ANSWER_AUTO_CHECKED')],
  ['DELETE', () => problem(413, 'PAYLOAD_TOO_LARGE')],
  ['DELETE', failing],
  ['DELETE', () => Promise.reject(new TypeError('network'))],
] as [string, Route][])(
  '[web-course-students/R7-S10] A refused or failed verdict %s',
  async (method, answer) => {
    const path = `${method} ${verdict('i1')}`
    backend({
      [paths.answers]: json([method === 'PUT' ? room : roomRight, day]),
      [path]: inTurn(answer, () => new Promise<Response>(() => undefined)),
    })
    await open()
    const before = reads()
    const control = () =>
      method === 'PUT' ? correct('Your room') : takeBack('Your room')
    press(control())
    await waitFor(() =>
      expect(alerts('Your room')).toEqual([
        'Something went wrong. Please try again.',
      ]),
    )
    expect(
      row('Your room').getByText(
        method === 'PUT' ? en.studentLesson.result.unchecked : 'Correct',
      ),
    ).toBeTruthy()
    expect(reads()).toEqual(before)
    expect(disabledByAria(control())).toBeNull()
    expect(disabledByAria(wrong('Your room'))).toBeNull()
    expect(document.activeElement).toBe(control())

    fireEvent.click(control())
    expect(alerts('Your room')).toEqual([])
    expect(writes()).toBe(2)
  },
)

// The comment's `PUT` and `DELETE` runs of R7-S11 are with the comments (task 3.3).
test.each([['the verdict PUT'], ['the verdict DELETE'], ['the re-read']])(
  '[web-course-students/R7-S11] The session ends during %s',
  async (run) => {
    let ended = false
    const end = () => {
      ended = true
      return problem(401, 'UNAUTHENTICATED')
    }
    backend({
      [paths.answers]: json([run === 'the verdict DELETE' ? roomRight : room]),
      [put('i1')]: run === 'the re-read' ? noContent : end,
      [remove('i1')]: end,
    })
    const me = routes.me
    change({ me: () => (ended ? end() : me()) })
    await open()
    if (run === 'the re-read') change({ [paths.answers]: end })
    press(
      run === 'the verdict DELETE'
        ? takeBack('Your room')
        : correct('Your room'),
    )
    await screen.findByRole('heading', { level: 1, name: en.login.title })
    expect(screen.getByText(en.login.sessionEnded)).toBeTruthy()
    expect(screen.queryByText(en.errors.generic)).toBeNull()
    expect(screen.queryByText(review.reloadFailed)).toBeNull()
  },
)

const third = entry('i3', 'Your town', checked('wrong'))

test('[web-course-students/R7-S13] A re-read brings another answer to another row', async () => {
  backend({
    [paths.answers]: json([room, day, third]),
    [put('i1')]: noContent,
    [put('i2')]: () => new Promise<Response>(() => undefined),
  })
  await open()
  change({
    [paths.answers]: json([
      roomRight,
      entry('i2', 'Your day', { answer: 'A long day.', submittedAt: LATER }),
      third,
    ]),
  })
  press(correct('Your room'))
  await saved('Your room')
  expect(row('Your day').getByText('A long day.')).toBeTruthy()
  expect(alerts('Your day')).toEqual([review.answerChanged])
  expect(document.activeElement).toBe(correct('Your room'))
  press(correct('Your day'))
  expect(sent('PUT', verdict('i2'))).toEqual([
    `{"result":"correct","submittedAt":"${LATER}"}`,
  ])
  expect(alerts('Your day')).toEqual([])
})

test('[web-course-students/R7-S13] A take back finds another answer in its own row', async () => {
  backend({
    [paths.answers]: json([room, day, third]),
    [remove('i3')]: noContent,
  })
  await open()
  change({
    [paths.answers]: json([
      room,
      day,
      entry('i3', 'Your town', { submittedAt: LATER }),
    ]),
  })
  press(takeBack('Your town'))
  await waitFor(() =>
    expect(alerts('Your town')).toEqual([review.answerChanged]),
  )
  await waitFor(() => expect(disabledByAria(correct('Your town'))).toBeNull())
  expect(status('Your town')).toBe('')
  noTakeBack('Your town')
  await waitForFocus(correct('Your town'))
})

test.each([['in the row'], ['elsewhere']])(
  '[web-course-students/R7-S13] A re-read drops a row with focus %s',
  async (focus) => {
    const reread = held()
    backend({
      [paths.answers]: json([room, day, third]),
      [put('i1')]: noContent,
    })
    await open()
    change({ [paths.answers]: reread.route })
    press(correct('Your room'))
    await waitFor(() => expect(reread.calls()).toBe(1))
    const elsewhere = correct('Your room')
    if (focus === 'in the row') wrong('Your day').focus()
    await reread.answer(json([roomRight, third]))
    await saved('Your room')
    expect(screen.queryByRole('heading', { name: 'Your day' })).toBeNull()
    if (focus === 'in the row') {
      expect(pageAlerts()).toEqual([review.answerGone])
      await waitForFocus(h1())
    } else {
      expect(pageAlerts()).toEqual([])
      expect(document.activeElement).toBe(elsewhere)
    }
  },
)

test('[web-course-students/R7-S13] A focused control that a re-read removes passes focus on in its row', async () => {
  const reread = held()
  backend({
    [paths.answers]: json([room, day, third]),
    [put('i1')]: noContent,
  })
  await open()
  change({ [paths.answers]: reread.route })
  press(correct('Your room'))
  await waitFor(() => expect(reread.calls()).toBe(1))
  // the teacher tabs to another row's "Take back verdict" while the re-read is held
  takeBack('Your town').focus()
  await reread.answer(json([roomRight, day, entry('i3', 'Your town')]))
  await saved('Your room')
  noTakeBack('Your town')
  await waitForFocus(correct('Your town'))
})

const list = [inList('i1', 'Your room'), inList('i2', 'Your day')]
const toCheck = () => row('To check')
const listFailed = () =>
  waitFor(() =>
    expect(toCheck().getByRole('alert').textContent).toBe(
      review.toCheck.loadFailed,
    ),
  )
const listRetry = () => toCheck().getByRole('button', { name: en.ui.tryAgain })

async function markRoom(listAnswer: Route) {
  backend({ [paths.list]: json(list), [put('i1')]: noContent })
  await open()
  const answers = held()
  change({ [paths.answers]: answers.route, [paths.list]: listAnswer })
  press(correct('Your room'))
  await waitFor(() => expect(answers.calls()).toBe(1))
  return answers
}

test('[web-course-students/R9-S10] The list fails on a re-read', async () => {
  const answers = await markRoom(failing)
  await answers.answer(json([roomRight, day]))
  await saved('Your room')
  expect(row('Your room').getByText('Correct')).toBeTruthy()
  await listFailed()
  expect(toCheck().queryByRole('list')).toBeNull()
  expect(listRetry()).toBeTruthy()
  expect(document.activeElement).toBe(correct('Your room'))
})

test('[web-course-students/R9-S10] A list not found on a re-read, or on its "Try again"', async () => {
  const gone = () => problem(404, 'NOT_FOUND')
  const answers = await markRoom(gone)
  await answers.answer(json([roomRight, day]))
  await screen.findByText(en.lessonResults.notFound)
  expect(pageAlerts()).toEqual([en.lessonResults.notFound])
  cleanup()

  backend({ [paths.list]: failing })
  await open()
  change({ [paths.list]: gone })
  press(listRetry())
  await screen.findByText(en.lessonResults.notFound)
  expect(pageAlerts()).toEqual([en.lessonResults.notFound])
})

test('[web-course-students/R9-S10] An older list answer changes nothing', async () => {
  backend({ [paths.list]: failing, [put('i1')]: noContent })
  await open()
  const older = held()
  change({ [paths.list]: older.route })
  press(listRetry())
  change({
    [paths.list]: json([inList('i2', 'Your day')]),
    [paths.answers]: json([roomRight, day]),
  })
  press(correct('Your room'))
  await saved('Your room')
  expect(toCheck().getAllByRole('listitem')).toHaveLength(1)
  await older.answer(json(list))
  expect(toCheck().getAllByRole('listitem')).toHaveLength(1)
})

test.each([
  ['fails', failing],
  ['drops the entry', json([inList('i2', 'Your day')])],
] as const)(
  '[web-course-students/R9-S10] Focus on a link whose list %s on a re-read',
  async (_, listAnswer) => {
    const answers = await markRoom(listAnswer)
    toCheck().getByRole('link', { name: 'Your room: Greetings' }).focus()
    await answers.answer(json([roomRight, day]))
    await saved('Your room')
    await waitForFocus(h2('To check'))
  },
)

test('[web-course-students/R9-S10] Focus on the section\'s "Try again" that a re-read removes', async () => {
  backend({ [paths.list]: failing, [put('i1')]: noContent })
  await open()
  const answers = held()
  change({ [paths.answers]: answers.route, [paths.list]: json(list) })
  press(correct('Your room'))
  await waitFor(() => expect(answers.calls()).toBe(1))
  listRetry().focus()
  await answers.answer(json([roomRight, day]))
  await saved('Your room')
  await waitForFocus(h2('To check'))
})
