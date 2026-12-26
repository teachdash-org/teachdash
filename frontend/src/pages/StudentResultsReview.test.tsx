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
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest'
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

// The review actions of the teacher's results page (web-course-students R7, the comment of
// R8, and R9 on a re-read), against a stubbed backend.

// jsdom lays nothing out, so the Profile menu would find its trigger hidden and close.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => undefined,
}))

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
// What a path with no route answers.
let unknown: Route = () => problem(401, 'UNAUTHENTICATED')

// A route is keyed by its path, or by method and path for a write.
function backend(own: Record<string, Route>) {
  unknown = () => problem(401, 'UNAUTHENTICATED')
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
    return Promise.resolve(handler ? handler() : unknown())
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

function Where() {
  return <span data-testid="where">{useLocation().pathname}</span>
}

async function open(
  shown = 'Your room',
  { types, wide = true }: { types?: AnyItemTypeEntry[]; wide?: boolean } = {},
) {
  setWide(wide)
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
      <Where />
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

const putComment = (itemId: string) =>
  `PUT ${verdict(itemId).replace('/verdict', '/comment')}`
const removeComment = (itemId: string) =>
  `DELETE ${verdict(itemId).replace('/verdict', '/comment')}`
const commentUrl = (itemId: string) =>
  verdict(itemId).replace('/verdict', '/comment')
const commented = entry('i1', 'Your room', {
  comment: 'Old comment.',
  commentedAt: '2026-12-05T10:00:00Z',
})

const addComment = (title: string) => button(title, review.addComment)
const editComment = (title: string) => button(title, review.editComment)
const removeButton = (title: string) => button(title, review.removeComment)
const saveButton = (title: string) => button(title, review.save)
const cancelButton = (title: string) => button(title, review.cancel)
const field = (title: string) =>
  row(title).getByRole('textbox', {
    name: `${review.comment}: ${title}`,
  }) as HTMLTextAreaElement
const noField = (title: string) =>
  expect(row(title).queryByRole('textbox')).toBeNull()
const type = (title: string, value: string) =>
  fireEvent.change(field(title), { target: { value } })
const dialog = () => screen.getByRole('dialog') as HTMLDialogElement
const inDialog = (name: string) =>
  within(dialog()).getByRole('button', { name })
const confirmRemove = () => inDialog(review.removeComment)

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
    expect(
      row(title)
        .queryAllByRole('button')
        .map((node) => node.getAttribute('aria-label')),
    ).toEqual([`Add comment: ${title}`])
  }
  // the verdict buttons stand before the comment block
  expect(
    wrong('Written').compareDocumentPosition(addComment('Written')) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()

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
  for (const control of [
    markCorrect,
    wrong('Your room'),
    addComment('Your room'),
  ]) {
    expect(disabledByAria(control)).toBe('true')
    expect(control.disabled).toBe(false)
  }
  expect(markCorrect.textContent).toBe('Mark correct')
  expect(wrong('Your room').textContent).toBe('Mark not correct')
  expect(addComment('Your room').textContent).toBe('Add comment')
  fireEvent.click(addComment('Your room'))
  expect(row('Your room').queryByRole('textbox')).toBeNull()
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

test.each([['holds'], ['lacks']])(
  '[web-course-students/R7-S7] A 404 whose re-read fails never says "saved", the retry read %s the item',
  async (run) => {
    const second = held()
    backend({ [put('i1')]: () => problem(404, 'NOT_FOUND') })
    await open()
    change({ [paths.answers]: inTurn(failing, second.route) })
    press(correct('Your room'))
    await waitFor(() =>
      expect(alerts('Your room')).toEqual([review.answersReloadFailed]),
    )
    expect(document.body.textContent).not.toMatch(/saved/i)
    press(retry('Your room'))
    // the alert is for the missing answer also when the teacher has left the row
    backLink().focus()
    if (run === 'holds') {
      await second.answer(json([room, day]))
      await waitFor(() =>
        expect(alerts('Your room')).toEqual([en.errors.generic]),
      )
    } else {
      await second.answer(json([day]))
      await waitFor(() => expect(pageAlerts()).toEqual([review.answerGone]))
      expect(screen.queryByRole('heading', { name: 'Your room' })).toBeNull()
    }
    expect(document.activeElement).toBe(backLink())
    expect(document.body.textContent).not.toMatch(/saved/i)
    expect(writes()).toBe(1)
  },
)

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

test.each([['stays'], ['moves']])(
  '[web-course-students/R7-S9] Saved, but the answers cannot be reloaded, focus %s during the retry',
  async (focus) => {
    const second = held()
    backend({ [put('i1')]: noContent })
    await open()
    press(addComment('Your day'))
    type('Your day', 'Half a thought')
    change({ [paths.answers]: inTurn(failing, second.route) })
    press(correct('Your room'))
    await waitFor(() =>
      expect(alerts('Your room')).toEqual([review.reloadFailed]),
    )
    expect(disabledByAria(correct('Your room'))).toBeNull()
    expect(status('Your room')).toBe('')
    expect(retry('Your room')).toBeTruthy()
    expect(h2('Your day')).toBeTruthy()
    expect(field('Your day').value).toBe('Half a thought')
    expect(loading()).toBeNull()

    press(retry('Your room'))
    if (focus === 'moves') backLink().focus()
    await second.answer(json([roomRight, day]))
    await saved('Your room')
    expect(row('Your room').getByText('Correct')).toBeTruthy()
    expect(alerts('Your room')).toEqual([])
    if (focus === 'moves') expect(document.activeElement).toBe(backLink())
    else await waitForFocus(correct('Your room'))
    expect(writes()).toBe(1)
    expect(field('Your day').value).toBe('Half a thought')
    expect(loading()).toBeNull()
  },
)

test.each([
  ['saved', 'elsewhere', noContent],
  ['saved', 'on "Try again"', noContent],
  ['changed', 'elsewhere', () => problem(409, 'ANSWER_CHANGED')],
  ['gone', 'elsewhere', () => problem(404, 'NOT_FOUND')],
] as [string, string, Route][])(
  '[web-course-students/R7-S9] A later read ends the reload alert: %s, focus %s',
  async (after, focus, answer) => {
    const later = held()
    backend({ [put('i1')]: answer, [put('i2')]: noContent })
    await open()
    change({ [paths.answers]: failing })
    press(correct('Your room'))
    await waitFor(() => expect(retry('Your room')).toBeTruthy())
    change({ [paths.answers]: later.route })
    press(correct('Your day'))
    await waitFor(() => expect(later.calls()).toBe(1))
    if (focus !== 'elsewhere') retry('Your room').focus()
    const dayRight = entry('i2', 'Your day', checked('correct'))
    await later.answer(
      json([
        after === 'saved'
          ? roomRight
          : after === 'changed'
            ? entry('i1', 'Your room', { submittedAt: LATER })
            : room,
        dayRight,
      ]),
    )
    await saved('Your day')
    expect(
      row('Your room').queryByRole('button', { name: /^Try again/ }),
    ).toBeNull()
    expect(alerts('Your room')).toEqual(
      after === 'saved'
        ? []
        : [after === 'changed' ? review.answerChanged : en.errors.generic],
    )
    expect(status('Your room')).toBe(after === 'saved' ? 'Saved.' : '')
    if (focus === 'elsewhere') {
      expect(document.activeElement).toBe(correct('Your day'))
    } else await waitForFocus(h2('Your room'))
    if (after !== 'gone') return

    // the answer was there after all: removed later, the row goes without a message
    correct('Your day').focus()
    change({ [paths.answers]: json([dayRight]) })
    press(correct('Your day'))
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Your room' })).toBeNull(),
    )
    expect(pageAlerts()).toEqual([])
  },
)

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

test.each([
  ['the verdict PUT'],
  ['the verdict DELETE'],
  ['the comment PUT'],
  ['the comment DELETE'],
  ['the re-read'],
])('[web-course-students/R7-S11] The session ends during %s', async (run) => {
  let ended = false
  const end = () => {
    ended = true
    return problem(401, 'UNAUTHENTICATED')
  }
  backend({
    [paths.answers]: json([
      run === 'the verdict DELETE'
        ? roomRight
        : run === 'the comment DELETE'
          ? commented
          : room,
    ]),
    [put('i1')]: run === 'the re-read' ? noContent : end,
    [remove('i1')]: end,
    [putComment('i1')]: end,
    [removeComment('i1')]: end,
  })
  const me = routes.me
  change({ me: () => (ended ? end() : me()) })
  await open()
  if (run === 'the re-read') change({ [paths.answers]: end })
  if (run === 'the comment PUT') {
    press(addComment('Your room'))
    type('Your room', 'Good.')
    press(saveButton('Your room'))
  } else if (run === 'the comment DELETE') {
    press(removeButton('Your room'))
    press(confirmRemove())
  } else {
    press(
      run === 'the verdict DELETE'
        ? takeBack('Your room')
        : correct('Your room'),
    )
  }
  await screen.findByRole('heading', { level: 1, name: en.login.title })
  expect(screen.getByText(en.login.sessionEnded)).toBeTruthy()
  expect(screen.queryByText(en.errors.generic)).toBeNull()
  expect(screen.queryByText(review.reloadFailed)).toBeNull()
})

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

const PHOTO_A = '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f70'
const PHOTO_B = '1c9d1054-7b67-4b4a-8e1f-3b4d5e6f7081'
const photo = (mediaId: string, submittedAt: string) =>
  entry('i2', 'Your day', {
    answer: { mediaIds: [mediaId] },
    submittedAt,
    item: {
      type: 'photo-answer',
      title: 'Your day',
      payload: { prompt: 'Send a photo.' },
    },
  })

test('[web-course-students/R7-S13] A focused photo link that a new answer removes passes focus to the heading', async () => {
  const reread = held()
  backend({
    [paths.answers]: json([room, photo(PHOTO_A, SENT)]),
    [put('i1')]: noContent,
  })
  await open()
  change({ [paths.answers]: reread.route })
  press(correct('Your room'))
  await waitFor(() => expect(reread.calls()).toBe(1))
  const link = row('Your day').getByRole('link')
  link.focus()
  await reread.answer(json([roomRight, photo(PHOTO_B, LATER)]))
  await saved('Your room')
  expect(link.isConnected).toBe(false)
  await waitForFocus(h2('Your day'))
})

test('[web-course-students/R7-S13] A second removed answer is announced again', async () => {
  backend({
    [paths.answers]: json([room, day, third]),
    [put('i1')]: noContent,
  })
  await open()
  for (const title of ['Your day', 'Your town']) {
    press(addComment(title))
    type(title, 'My draft')
  }
  change({ [paths.answers]: json([roomRight, third]) })
  press(correct('Your room'))
  await waitFor(() => expect(pageAlerts()).toEqual([review.answerGone]))
  await saved('Your room')
  const first = screen.getByRole('alert')
  change({ [paths.answers]: json([roomRight]) })
  press(correct('Your room'))
  await waitFor(() =>
    expect(screen.queryByRole('heading', { name: 'Your town' })).toBeNull(),
  )
  // an alert is announced when it is inserted, so this is another element
  expect(pageAlerts()).toEqual([review.answerGone])
  expect(screen.getByRole('alert')).not.toBe(first)
  expect(document.activeElement).toBe(correct('Your room'))
})

// reviewer F4: the whole of an entry that draws no answer
test('[web-course-students/R6-S2] A stub entry with no AnswerResult and a type with no entry show the heading, the result line and the controls only', async () => {
  const bare: ItemTypeEntry = {
    code: 'bare',
    names: { short: 'x', full: 'x', description: 'x' },
    icon: 'tTheory',
    initialPayload: () => ({}),
    outlineText: () => '',
    Editor: () => null,
    View: () => null,
    project: (payload) => payload,
  }
  const of = (itemId: string, title: string, kind: string) =>
    entry(itemId, title, {
      item: { type: kind, title, payload: { prompt: 'Write.' } },
    })
  backend({
    [paths.answers]: json([
      of('a', 'Stub', 'bare'),
      of('b', 'Photo', 'photo-answer'),
    ]),
  })
  await open('Stub', { types: [bare] })

  for (const title of ['Stub', 'Photo']) {
    const section = h2(title).closest('section') as HTMLElement
    expect(section.textContent).toBe(
      `${title}${en.studentLesson.result.unchecked}Mark correctMark not correctAdd comment`,
    )
    expect(
      row(title)
        .getAllByRole('button')
        .map((node) => node.getAttribute('aria-label')),
    ).toEqual([
      `Mark correct: ${title}`,
      `Mark not correct: ${title}`,
      `Add comment: ${title}`,
    ])
    expect(
      section.querySelectorAll('a, input, textarea, img, audio'),
    ).toHaveLength(0)
  }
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

// Two items, "Your room" with the reload alert of a saved verdict, then the verdict of
// "Your day" with its re-read held; jsdom scrolls nothing, so the scrolls are recorded.
async function markDayUnderAlert() {
  backend({ [put('i1')]: noContent, [put('i2')]: noContent })
  await open()
  change({ [paths.answers]: failing })
  press(correct('Your room'))
  await waitFor(() => expect(retry('Your room')).toBeTruthy())
  const answers = held()
  change({ [paths.answers]: answers.route })
  return answers
}

function recordScrolls(pressed: HTMLElement) {
  const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
  const scrollIntoView = vi.fn()
  const before = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = scrollIntoView
  // The list above the row changes: the button stands 100px higher after the read.
  const at = (top: number) => ({ top }) as DOMRect
  vi.spyOn(pressed, 'getBoundingClientRect')
    .mockReturnValue(at(200))
    .mockReturnValueOnce(at(300))
  onTestFinished(() => {
    scrollBy.mockRestore()
    Element.prototype.scrollIntoView = before
  })
  return { scrollBy, scrollIntoView }
}

const dayRight = entry('i2', 'Your day', checked('correct'))
const keptInPlace = { top: -100, behavior: 'instant' }

test('[web-course-students/R9-S11] Focus moved by a re-read is brought into view after the row is kept in place', async () => {
  const answers = await markDayUnderAlert()
  const { scrollBy, scrollIntoView } = recordScrolls(correct('Your day'))
  press(correct('Your day'))
  await waitFor(() => expect(answers.calls()).toBe(1))
  retry('Your room').focus()
  await answers.answer(json([room, dayRight]))
  await saved('Your day')

  expect(alerts('Your room')).toEqual([])
  expect(document.activeElement).toBe(h2('Your room'))
  expect(scrollBy.mock.calls).toEqual([[keptInPlace]])
  expect(scrollIntoView.mock.calls).toEqual([
    [{ block: 'nearest', behavior: 'instant' }],
  ])
  expect(scrollIntoView.mock.contexts).toEqual([h2('Your room')])
  expect(scrollIntoView.mock.invocationCallOrder[0]).toBeGreaterThan(
    scrollBy.mock.invocationCallOrder[0],
  )
})

test('[web-course-students/R9-S11] A re-read that moves no focus only keeps the row in place', async () => {
  backend({ [put('i2')]: noContent })
  await open()
  const answers = held()
  change({ [paths.answers]: answers.route })
  const { scrollBy, scrollIntoView } = recordScrolls(correct('Your day'))
  press(correct('Your day'))
  await waitFor(() => expect(answers.calls()).toBe(1))
  await answers.answer(json([room, dayRight]))
  await saved('Your day')

  expect(document.activeElement).toBe(correct('Your day'))
  expect(scrollBy.mock.calls).toEqual([[keptInPlace]])
  expect(scrollIntoView).not.toHaveBeenCalled()
})

const gaps = entry('g1', 'Cats', {
  result: 'correct',
  item: { type: 'gap-fill', title: 'Cats', payload: { segments: [] } },
})

test('[web-course-students/R8-S1] Adding a comment opens an editor in the row', async () => {
  backend({ [paths.answers]: json([gaps, room]) })
  await open('Cats')
  for (const title of ['Cats', 'Your room']) {
    expect(addComment(title).textContent).toBe('Add comment')
    expect(addComment(title).className).toContain('quiet')
    noField(title)
  }
  for (const title of ['Cats', 'Your room']) {
    press(addComment(title))
    expect(
      row(title).queryByRole('button', { name: `Add comment: ${title}` }),
    ).toBeNull()
    expect(document.activeElement).toBe(field(title))
    expect(field(title).getAttribute('maxlength')).toBeNull()
    expect(row(title).getByText('Comment')).toBeTruthy()
    expect(row(title).getByText('0 of 2,000')).toBeTruthy()
    expect(saveButton(title).textContent).toBe('Save')
    expect(saveButton(title).disabled).toBe(false)
    expect(disabledByAria(saveButton(title))).toBeNull()
    expect(cancelButton(title).textContent).toBe('Cancel')
  }
  type('Cats', 'Good.')
  expect(field('Your room').value).toBe('')
  expect(row('Cats').getByText('5 of 2,000')).toBeTruthy()
  expect(writes()).toBe(0)
})

test('[web-course-students/R8-S2] A saved comment', async () => {
  const text = 'Well done.\n**a** <b>b</b> https://example.com'
  backend({
    [paths.answers]: json([
      entry('i1', 'Your room', {
        comment: text,
        commentedAt: '2026-12-05T10:00:00Z',
      }),
      entry('i2', 'Your day', { comment: 'Fine.', commentedAt: 'soon' }),
    ]),
  })
  await open()
  expect(
    row('Your room').getByText('Comment from December 5, 2026'),
  ).toBeTruthy()
  const body = row('Your room').getByText(/Well done/)
  expect(body.textContent).toBe(text)
  expect(body.children).toHaveLength(0)
  expect(row('Your room').queryByRole('link')).toBeNull()
  expect(row('Your day').getByText('Comment')).toBeTruthy()
  for (const title of ['Your room', 'Your day']) {
    expect(editComment(title).textContent).toBe('Edit comment')
    expect(editComment(title).className).toContain('muted')
    expect(removeButton(title).textContent).toBe('Remove comment')
    expect(removeButton(title).className).toContain('muted')
  }
  expect(screen.queryByText(/Comment from your teacher/)).toBeNull()
  expect(screen.queryByRole('button', { name: /^Add comment/ })).toBeNull()
})

test.each([['as typed'], ['then typed on'], ['focus moved']])(
  '[web-course-students/R8-S3] Saving a comment, %s',
  async (run) => {
    const saving = held()
    const text = ' First line\nsecond line'
    backend({
      [paths.answers]: json([commented, day]),
      [putComment('i1')]: saving.route,
    })
    await open()
    press(editComment('Your room'))
    expect(field('Your room').value).toBe('Old comment.')
    type('Your room', text)
    const region = row('Your room').getByRole('status')
    const save = saveButton('Your room')
    press(save)
    fireEvent.click(save)
    expect(sent('PUT', commentUrl('i1'))).toEqual([
      JSON.stringify({ text, submittedAt: SENT }),
    ])
    for (const control of [save, cancelButton('Your room')]) {
      expect(disabledByAria(control)).toBe('true')
      expect(control.disabled).toBe(false)
    }
    expect(save.textContent).toBe('Save')
    fireEvent.click(cancelButton('Your room'))
    expect(field('Your room').value).toBe(text)
    expect(document.activeElement).toBe(save)
    expect(disabledByAria(correct('Your room'))).toBe('true')
    expect(status('Your room')).toBe('Saving…')
    expect(disabledByAria(correct('Your day'))).toBeNull()
    expect(disabledByAria(addComment('Your day'))).toBeNull()
    if (run === 'then typed on') type('Your room', 'Later text')
    if (run === 'focus moved') correct('Your day').focus()

    change({
      [paths.answers]: json([
        entry('i1', 'Your room', {
          comment: text,
          commentedAt: '2026-12-06T10:00:00Z',
        }),
        day,
      ]),
    })
    await saving.answer(noContent)
    await saved('Your room')
    // the live region is not remounted with its text, or it would not be announced (D38)
    expect(row('Your room').getByRole('status')).toBe(region)
    if (run === 'then typed on') {
      expect(field('Your room').value).toBe('Later text')
      expect(document.activeElement).toBe(save)
      return
    }
    noField('Your room')
    expect(
      row('Your room').getByText('Comment from December 6, 2026'),
    ).toBeTruthy()
    expect(row('Your room').getByText(/First line/).textContent).toBe(text)
    if (run === 'focus moved') {
      expect(document.activeElement).toBe(correct('Your day'))
    } else await waitForFocus(editComment('Your room'))
  },
)

test.each([
  ['REQUIRED', '   ', 'Fill this in.', '3 of 2,000'],
  [
    'TOO_LONG',
    `😀${'a'.repeat(1999)}`,
    'Use at most 2,000 characters.',
    '2,001 of 2,000',
  ],
  ['INVALID_FORMAT', 'bad', 'This value is not valid. Check it.', '3 of 2,000'],
])(
  '[web-course-students/R8-S4] The backend refuses the text: %s',
  async (code, text, message, counter) => {
    backend({
      [putComment('i1')]: () =>
        Response.json(
          {
            status: 400,
            code: 'VALIDATION_FAILED',
            errors: [{ field: 'text', code }],
          },
          {
            status: 400,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
    })
    await open()
    press(addComment('Your room'))
    type('Your room', text)
    const before = reads()
    press(saveButton('Your room'))
    const shown = await row('Your room').findByText(message)
    expect(sent('PUT', commentUrl('i1'))).toEqual([
      JSON.stringify({ text, submittedAt: SENT }),
    ])
    const input = field('Your room')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    const described = input.getAttribute('aria-describedby')?.split(' ') ?? []
    expect(
      described.some((id) => document.getElementById(id)?.contains(shown)),
    ).toBe(true)
    await waitForFocus(input)
    expect(input.value).toBe(text)
    expect(row('Your room').getByText(counter)).toBeTruthy()
    expect(alerts('Your room')).not.toContain(en.errors.generic)
    expect(reads()).toEqual(before)
  },
)

test('[web-course-students/R8-S5] A comment on a replaced answer keeps the draft', async () => {
  backend({
    [putComment('i1')]: inTurn(
      () => problem(409, 'ANSWER_CHANGED'),
      () => new Promise<Response>(() => undefined),
    ),
  })
  await open()
  press(addComment('Your room'))
  type('Your room', 'My draft')
  change({
    [paths.answers]: json([
      entry('i1', 'Your room', { answer: 'A large room.', submittedAt: LATER }),
      day,
    ]),
  })
  const save = saveButton('Your room')
  press(save)
  await row('Your room').findByText('A large room.')
  await waitFor(() => expect(disabledByAria(save)).toBeNull())
  expect(alerts('Your room')).toEqual([review.answerChanged])
  expect(field('Your room').value).toBe('My draft')
  expect(document.activeElement).toBe(save)
  expect(writes()).toBe(1)
  fireEvent.click(save)
  expect(sent('PUT', commentUrl('i1'))[1]).toBe(
    JSON.stringify({ text: 'My draft', submittedAt: LATER }),
  )
})

test("[web-course-students/R8-S6] A draft survives another row's re-read", async () => {
  backend({ [put('i1')]: noContent })
  await open()
  press(addComment('Your day'))
  type('Your day', 'Keep me')
  change({
    [paths.answers]: json([entry('i0', 'Your street'), roomRight, day]),
  })
  press(correct('Your room'))
  await saved('Your room')
  expect(field('Your day').value).toBe('Keep me')
  noField('Your street')
  expect(addComment('Your street')).toBeTruthy()
})

test.each([['stays'], ['moves']])(
  '[web-course-students/R8-S7] Removing a comment, focus %s',
  async (focus) => {
    const removing = held()
    backend({
      [paths.answers]: json([commented, day]),
      [removeComment('i1')]: removing.route,
    })
    await open()
    const opener = removeButton('Your room')
    for (const leave of ['keep', 'escape']) {
      press(opener)
      expect(
        within(dialog()).getByRole('heading', { name: 'Remove the comment?' }),
      ).toBeTruthy()
      expect(
        within(dialog()).getByText('The student will no longer see it.'),
      ).toBeTruthy()
      const keep = inDialog(review.keep)
      expect(document.activeElement).toBe(keep)
      expect(
        keep.compareDocumentPosition(confirmRemove()) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(confirmRemove().className).toContain('danger')
      if (leave === 'keep') fireEvent.click(keep)
      else fireEvent(dialog(), new Event('cancel', { cancelable: true }))
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(document.activeElement).toBe(opener)
    }
    expect(writes()).toBe(0)

    press(opener)
    press(confirmRemove())
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(sent('DELETE', commentUrl('i1'))).toEqual([undefined])
    expect(status('Your room')).toBe('Saving…')
    expect(document.activeElement).toBe(opener)
    expect(disabledByAria(opener)).toBe('true')
    if (focus === 'moves') backLink().focus()

    change({ [paths.answers]: json([room, day]) })
    await removing.answer(noContent)
    await saved('Your room')
    expect(row('Your room').queryByText('Old comment.')).toBeNull()
    if (focus === 'moves') expect(document.activeElement).toBe(backLink())
    else await waitForFocus(addComment('Your room'))
  },
)

test('[web-course-students/R8-S8] A failed removal shows in the row', async () => {
  backend({
    [paths.answers]: json([commented, day]),
    [removeComment('i1')]: failing,
  })
  await open()
  press(removeButton('Your room'))
  press(confirmRemove())
  await waitFor(() => expect(alerts('Your room')).toEqual([en.errors.generic]))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(row('Your room').getByText('Old comment.')).toBeTruthy()
  expect(document.activeElement).toBe(removeButton('Your room'))
})

test.each([['Add comment'], ['Edit comment']])(
  '[web-course-students/R8-S9] Cancelling the editor opened by "%s"',
  async (how) => {
    const added = how === 'Add comment'
    const opener = () =>
      added ? addComment('Your room') : editComment('Your room')
    const original = added ? '' : 'Old comment.'
    backend({ [paths.answers]: json([added ? room : commented, day]) })
    await open()

    // unchanged, and changed back
    for (const changed of [false, true]) {
      press(opener())
      if (changed) {
        type('Your room', 'Other')
        type('Your room', original)
      }
      press(cancelButton('Your room'))
      expect(screen.queryByRole('dialog')).toBeNull()
      noField('Your room')
      expect(document.activeElement).toBe(opener())
    }

    press(opener())
    type('Your room', 'Other')
    press(cancelButton('Your room'))
    expect(
      within(dialog()).getByRole('heading', { name: 'Discard changes?' }),
    ).toBeTruthy()
    expect(
      within(dialog()).getByText('The unsaved comment will be lost.'),
    ).toBeTruthy()
    fireEvent.click(inDialog(en.items.discard.cancel))
    expect(field('Your room').value).toBe('Other')
    expect(document.activeElement).toBe(cancelButton('Your room'))

    press(cancelButton('Your room'))
    fireEvent.click(inDialog(en.items.discard.confirm))
    expect(screen.queryByRole('dialog')).toBeNull()
    noField('Your room')
    await waitForFocus(opener())
    expect(writes()).toBe(0)
  },
)

const unloadPrevented = () => {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}
const elsewhere = {
  ...inList('i9', 'Your food'),
  lessonId: 'l2',
  lessonTitle: 'Food',
}
const where = () => screen.getByTestId('where').textContent
const RESULTS = '/teacher/courses/c1/students/s1/lessons/l1'

// The in-app ways out: each control, what presses it, and where "Discard changes" leads.
const ways: [string, boolean, () => Promise<HTMLElement>, string][] = [
  [
    'the back link',
    true,
    async () => backLink(),
    '/teacher/courses/c1/students/s1',
  ],
  [
    "the title bar's back button",
    false,
    async () => screen.getByRole('button', { name: 'Back: Anna Smith' }),
    '/teacher/courses/c1/students/s1',
  ],
  [
    'a link of another lesson',
    true,
    async () => toCheck().getByRole('link', { name: 'Your food: Food' }),
    '/teacher/courses/c1/students/s1/lessons/l2',
  ],
  [
    'a rail link',
    true,
    async () => screen.getByRole('link', { name: en.rail.courses }),
    '/teacher',
  ],
  [
    'a tab bar link',
    false,
    async () => screen.getByRole('link', { name: en.rail.courses }),
    '/teacher',
  ],
  [
    'Log out',
    true,
    async () => {
      press(screen.getByRole('button', { name: en.header.profile }))
      return screen.findByRole('menuitem', { name: en.header.logout })
    },
    '',
  ],
]

test.each(ways)(
  '[web-course-students/R8-S10] Leaving with unsaved text by %s',
  async (name, wide, control, to) => {
    backend({ [paths.list]: json([inList('i2', 'Your day'), elsewhere]) })
    await open('Your room', { wide })
    unknown = () => new Promise<Response>(() => undefined)
    const logout = () => sent('POST', 'auth/logout').length
    press(addComment('Your room'))
    type('Your room', 'Draft')
    expect(unloadPrevented()).toBe(true)

    const first = await control()
    // Log out returns focus to the menu's button
    const opener =
      name === 'Log out'
        ? screen.getByRole('button', { name: en.header.profile })
        : first
    if (name !== 'Log out') first.focus()
    fireEvent.click(first)
    expect(
      within(dialog()).getByText('The unsaved comment will be lost.'),
    ).toBeTruthy()
    fireEvent.click(inDialog(en.items.discard.cancel))
    expect(where()).toBe(RESULTS)
    expect(field('Your room').value).toBe('Draft')
    expect(document.activeElement).toBe(opener)
    expect(logout()).toBe(0)

    fireEvent.click(await control())
    fireEvent.click(inDialog(en.items.discard.confirm))
    if (name === 'Log out') {
      await waitFor(() => expect(logout()).toBe(1))
    } else {
      await waitFor(() => expect(where()).toBe(to))
    }
  },
)

test('[web-course-students/R8-S10] A same-lesson link, a modified click and unchanged text ask nothing', async () => {
  backend({
    [paths.answers]: json([commented, day]),
    [paths.list]: json([inList('i2', 'Your day'), elsewhere]),
  })
  await open()
  unknown = () => new Promise<Response>(() => undefined)
  press(editComment('Your room'))
  expect(unloadPrevented()).toBe(false)
  type('Your room', 'Changed')
  expect(unloadPrevented()).toBe(true)
  fireEvent.click(toCheck().getByRole('link', { name: 'Your day: Greetings' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(h2('Your day'))
  for (const link of [
    backLink(),
    toCheck().getByRole('link', { name: 'Your food: Food' }),
    screen.getByRole('link', { name: en.rail.courses }),
  ]) {
    fireEvent.click(link, { ctrlKey: true })
    expect(screen.queryByRole('dialog')).toBeNull()
  }
  expect(where()).toBe(RESULTS)

  // text equal to the saved one is not unsaved
  type('Your room', 'Old comment.')
  expect(unloadPrevented()).toBe(false)
  fireEvent.click(backLink())
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitFor(() => expect(where()).toBe('/teacher/courses/c1/students/s1'))
})

const notFoundRoute = () => problem(404, 'NOT_FOUND')

async function typedOn(own: Record<string, Route>) {
  backend(own)
  await open()
  press(addComment('Your room'))
  type('Your room', 'My draft')
}

test('[web-course-students/R8-S11] A comment that fails keeps the editor and the text', async () => {
  await typedOn({ [putComment('i1')]: failing })
  press(saveButton('Your room'))
  await waitFor(() => expect(alerts('Your room')).toEqual([en.errors.generic]))
  expect(field('Your room').value).toBe('My draft')
  expect(document.activeElement).toBe(saveButton('Your room'))
})

test('[web-course-students/R8-S11] A comment on an answer that is gone', async () => {
  await typedOn({ [putComment('i1')]: notFoundRoute })
  change({ [paths.answers]: json([day]) })
  press(saveButton('Your room'))
  await waitFor(() => expect(pageAlerts()).toEqual([review.answerGone]))
  expect(screen.queryByRole('heading', { name: 'Your room' })).toBeNull()
  expect(unloadPrevented()).toBe(false)
  unknown = () => new Promise<Response>(() => undefined)
  fireEvent.click(backLink())
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('[web-course-students/R8-S11] A saved comment that cannot be reloaded', async () => {
  await typedOn({ [putComment('i1')]: noContent })
  const withComment = entry('i1', 'Your room', {
    comment: 'My draft',
    commentedAt: '2026-12-06T10:00:00Z',
  })
  change({ [paths.answers]: inTurn(failing, json([withComment, day])) })
  press(saveButton('Your room'))
  await waitFor(() =>
    expect(alerts('Your room')).toEqual([review.reloadFailed]),
  )
  expect(field('Your room').value).toBe('My draft')
  expect(unloadPrevented()).toBe(false)
  press(retry('Your room'))
  await waitFor(() => noField('Your room'))
  await waitForFocus(editComment('Your room'))
  await saved('Your room')
  noField('Your room')
  expect(alerts('Your room')).toEqual([])
  expect(row('Your room').getByText('My draft')).toBeTruthy()
  expect(writes()).toBe(1)
})

test('[web-course-students/R8-S11] A 404 whose re-read fails keeps the text unsaved', async () => {
  await typedOn({ [putComment('i1')]: notFoundRoute })
  change({ [paths.answers]: failing })
  press(saveButton('Your room'))
  await waitFor(() =>
    expect(alerts('Your room')).toEqual([review.answersReloadFailed]),
  )
  expect(retry('Your room')).toBeTruthy()
  expect(document.body.textContent).not.toMatch(/saved\./i)
  expect(field('Your room').value).toBe('My draft')
  expect(unloadPrevented()).toBe(true)
  fireEvent.click(backLink())
  expect(dialog()).toBeTruthy()
})

test('[web-course-students/R8-S11] A 404 whose re-read is not found', async () => {
  await typedOn({ [putComment('i1')]: notFoundRoute })
  change({ [paths.answers]: notFoundRoute })
  press(saveButton('Your room'))
  await screen.findByText(en.lessonResults.notFound)
  expect(unloadPrevented()).toBe(false)
  unknown = () => new Promise<Response>(() => undefined)
  fireEvent.click(screen.getByRole('link', { name: 'Back: Lessons' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

const town = entry('i3', 'Your town', {
  comment: 'Town comment.',
  commentedAt: '2026-12-05T10:00:00Z',
})

test('[web-course-students/R8-S13] A new answer under an open editor keeps the draft', async () => {
  backend({
    [paths.answers]: json([room, day]),
    [put('i1')]: noContent,
    [putComment('i2')]: () => new Promise<Response>(() => undefined),
  })
  await open()
  press(addComment('Your day'))
  type('Your day', 'My draft')
  change({
    [paths.answers]: json([
      roomRight,
      entry('i2', 'Your day', { submittedAt: LATER }),
    ]),
  })
  press(correct('Your room'))
  await saved('Your room')
  expect(alerts('Your day')).toEqual([review.answerChanged])
  expect(field('Your day').value).toBe('My draft')
  expect(document.activeElement).toBe(correct('Your room'))
  press(saveButton('Your day'))
  expect(sent('PUT', commentUrl('i2'))).toEqual([
    JSON.stringify({ text: 'My draft', submittedAt: LATER }),
  ])
})

test('[web-course-students/R8-S13] A removed comment finds another answer', async () => {
  backend({
    [paths.answers]: json([room, town]),
    [removeComment('i3')]: noContent,
  })
  await open()
  change({
    [paths.answers]: json([
      room,
      entry('i3', 'Your town', { submittedAt: LATER }),
    ]),
  })
  press(removeButton('Your town'))
  press(confirmRemove())
  await waitFor(() =>
    expect(alerts('Your town')).toEqual([review.answerChanged]),
  )
  await waitFor(() =>
    expect(disabledByAria(addComment('Your town'))).toBeNull(),
  )
  expect(status('Your town')).toBe('')
  await waitForFocus(addComment('Your town'))
})

test.each([['on a button of another row'], ['in the field']])(
  '[web-course-students/R8-S13] A re-read drops a row with a draft, focus %s',
  async (focus) => {
    const reread = held()
    backend({ [put('i1')]: noContent })
    await open()
    press(addComment('Your day'))
    type('Your day', 'My draft')
    change({ [paths.answers]: reread.route })
    press(correct('Your room'))
    await waitFor(() => expect(reread.calls()).toBe(1))
    if (focus === 'in the field') field('Your day').focus()
    await reread.answer(json([roomRight]))
    await saved('Your room')
    expect(screen.queryByRole('heading', { name: 'Your day' })).toBeNull()
    expect(pageAlerts()).toEqual([review.answerGone])
    expect(unloadPrevented()).toBe(false)
    if (focus === 'in the field') await waitForFocus(h1())
    else expect(document.activeElement).toBe(correct('Your room'))
    unknown = () => new Promise<Response>(() => undefined)
    fireEvent.click(backLink())
    expect(screen.queryByRole('dialog')).toBeNull()
  },
)

test('[web-course-students/R8-S13] A focused "Remove comment" that a re-read removes passes focus to "Add comment"', async () => {
  const reread = held()
  backend({ [paths.answers]: json([room, town]), [put('i1')]: noContent })
  await open()
  change({ [paths.answers]: reread.route })
  press(correct('Your room'))
  await waitFor(() => expect(reread.calls()).toBe(1))
  removeButton('Your town').focus()
  await reread.answer(json([roomRight, entry('i3', 'Your town')]))
  await saved('Your room')
  await waitForFocus(addComment('Your town'))
})

test('[web-course-students/R8-S13] A focused editor that a later read closes passes focus to "Edit comment"', async () => {
  const withComment = entry('i2', 'Your day', {
    comment: 'My draft',
    commentedAt: '2026-12-06T10:00:00Z',
  })
  const later = held()
  backend({ [put('i1')]: noContent, [putComment('i2')]: noContent })
  await open()
  press(addComment('Your day'))
  type('Your day', 'My draft')
  change({ [paths.answers]: failing })
  press(saveButton('Your day'))
  await waitFor(() => expect(alerts('Your day')).toEqual([review.reloadFailed]))
  change({ [paths.answers]: later.route })
  press(correct('Your room'))
  await waitFor(() => expect(later.calls()).toBe(1))
  field('Your day').focus()
  await later.answer(json([roomRight, withComment]))
  await saved('Your room')
  noField('Your day')
  expect(alerts('Your day')).toEqual([])
  await waitForFocus(editComment('Your day'))
})
