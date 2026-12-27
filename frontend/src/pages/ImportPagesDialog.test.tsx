import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { waitForFocus } from '../test-focus'
import { statusTexts } from '../test-status'
import { setWide } from '../test-viewport'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  HTMLElement.prototype.scrollIntoView = vi.fn()
  HTMLElement.prototype.setPointerCapture = vi.fn()
  document.cookie = 'XSRF-TOKEN=token-1'
  setWide(true)
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  await i18next.changeLanguage('en')
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  window.history.pushState({}, '', '/')
})

const teacher = {
  id: '1',
  name: 'Tina Teacher',
  email: 'tina@example.com',
  role: 'TEACHER',
  timeZone: 'UTC',
}

const course = (id: string, title: string, targetLanguage: string) => ({
  id,
  title,
  instructionLanguage: 'en',
  targetLanguage,
})
const english = course('c1', 'English B1', 'en')
const russian = course('c2', 'Russian A2', 'ru')

const lesson = (id: string, title: string, partCount = 0) => ({
  id,
  title,
  position: 1,
  partCount,
  itemCount: 0,
})
const unit = lesson('l1', 'Unit 1')
const full = lesson('l20', 'Full lesson', 20)
const almostFull = lesson('l18', 'Almost full', 18)

function detail(count: number) {
  return {
    id: 'i1',
    status: 'ready',
    pageCount: count,
    pages: Array.from({ length: count }, (_, at) => ({
      n: at + 1,
      width: 1000,
      height: 2000,
    })),
    createdAt: '2026-03-01T10:00:00Z',
    expiresAt: '2026-03-31T10:00:00Z',
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problem(status: number, code = 'X') {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

function held() {
  let resolve!: (response: Response) => void
  let reject!: (error: Error) => void
  const promise = new Promise<Response>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

type Answer = Response | Promise<Response>

const summary = (draftId: string, status = 'running', lessonId = 'l1') => ({
  draftId,
  courseId: 'c1',
  lessonId,
  status,
  createdAt: '2026-03-01T11:00:00Z',
})

const draftList = (
  drafts: ReturnType<typeof summary>[] = [],
  draftedPages: number[] = [],
) => json({ drafts, draftedPages })

const draftRead = (pages: number[], status = 'running') =>
  json({
    status,
    pages: pages.map((n, at) => ({
      n,
      status: at === 0 ? 'failed' : 'running',
      partId: null,
      items: { saved: 0, asImage: 0, failed: 0 },
      imageItemIds: [],
      failureCode: at === 0 ? 'LLM_TIMEOUT' : null,
    })),
  })

// `d0` is the ended draft of the runs that have one.
const readOf = (pages: number[]) => (draftId: string) =>
  draftRead(pages, draftId === 'd0' ? 'done' : 'running')

const accepted = () => json({ draftId: 'd1' }, 202)

type Backend = {
  pages?: number
  courses?: () => Answer
  lessons?: (courseId: string) => Answer
  // The answer of the list read before the start, then of the reads after it.
  lists?: (() => Answer)[]
  draft?: (draftId: string) => Answer
  start?: () => Answer
  read?: () => Answer
}

const courseList = (...courses: unknown[]) =>
  json({ items: courses, total: courses.length })

function backend({
  pages = 4,
  courses = () => courseList(english),
  lessons = () => json([unit]),
  lists = [() => draftList()],
  draft = () => new Promise<Response>(() => {}),
  start = accepted,
  read = () => json(detail(pages)),
}: Backend = {}) {
  let listReads = 0
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const path = url.replace('/api/', '').split('?')[0]
    const method = init?.method ?? 'GET'
    if (path === 'me') return Promise.resolve(json(teacher))
    if (path === 'teacher/courses') return Promise.resolve(courses())
    const lessonList = /^teacher\/courses\/([^/]+)\/lessons$/.exec(path)
    if (lessonList) return Promise.resolve(lessons(lessonList[1]))
    if (path === 'teacher/imports/i1/draft' && method === 'POST') {
      return Promise.resolve(start())
    }
    if (path === 'teacher/imports/i1/drafts') {
      const answer = lists[Math.min(listReads++, lists.length - 1)]
      return Promise.resolve(answer())
    }
    const one = /^teacher\/imports\/i1\/drafts\/([^/]+)$/.exec(path)
    if (one) return Promise.resolve(draft(one[1]))
    if (path === 'teacher/imports/i1') return Promise.resolve(read())
    return Promise.resolve(problem(404))
  })
}

const calls = (pattern: RegExp, method = 'GET') =>
  fetchMock.mock.calls.filter(
    ([url, init]) =>
      pattern.test(String(url).split('?')[0]) &&
      ((init as RequestInit | undefined)?.method ?? 'GET') === method,
  )
const starts = () => calls(/\/draft$/, 'POST')
const sentPages = (index: number) =>
  JSON.parse(String((starts()[index][1] as RequestInit).body)).pages

const settle = () => act(() => new Promise((done) => setTimeout(done, 0)))

async function openViewer(address = '') {
  window.history.pushState({}, '', `/teacher/imports/i1${address}`)
  render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )
  await screen.findByRole('img')
  await settle()
}

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name })
const queryButton = (name: string) => screen.queryByRole('button', { name })
const press = (element: HTMLElement) => {
  element.focus()
  fireEvent.click(element)
}
const dialog = () => screen.getByRole<HTMLDialogElement>('dialog')
const queryDialog = () => screen.queryByRole('dialog')
const combo = (name: string) =>
  within(dialog()).getByRole<HTMLSelectElement>('combobox', { name })
const queryCombo = (name: string) =>
  within(dialog()).queryByRole('combobox', { name })
const courseSelect = () => combo(en.imports.region.course)
const lessonSelect = () => combo(en.items.moveTo.lesson)
const choose = (select: HTMLSelectElement, value: string) =>
  fireEvent.change(select, { target: { value } })
const submit = () => button(en.imports.pages.submit)
// The select mode behind the dialog has a "Cancel" of its own.
const dialogCancel = (name: string = en.imports.pages.cancel) =>
  within(dialog()).getByRole<HTMLButtonElement>('button', { name })
const description = (element: Element) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ')
    .trim()
const unitHeading = 'Adding pages to “Unit 1”'
const panelHeading = (name: string) =>
  screen.getByRole('heading', { level: 2, name })
// The ended draft is of the lesson chosen in the dialog, so its panel can name it.
const endedPanel = () => panelHeading('Pages for “Unit 1”')
const checkbox = (n: number) =>
  screen.getByRole<HTMLInputElement>('checkbox', {
    name: en.imports.pages.check.replace('{{n}}', String(n)),
  })
const tickedNames = () =>
  screen
    .queryAllByRole<HTMLInputElement>('checkbox')
    .filter((box) => box.checked)
    .map((box) => box.getAttribute('aria-label'))
const area = () => screen.getByRole('group', { name: /^Page \d+ of \d+$/ })
const slot = (n: number) => button(`Page ${n}`).closest('li')!

// Enters the select mode, ticks the pages and opens the dialog, its lists read.
async function chooseFor(...ticked: number[]) {
  press(button(en.imports.pages.start))
  for (const n of ticked) fireEvent.click(checkbox(n))
  press(button(en.imports.pages.choose))
  await settle()
}

async function start(...ticked: number[]) {
  await chooseFor(...ticked)
  press(submit())
  await settle()
}

const addedHidden = {
  en: 'Added pages are hidden from students. Check them, then show them on the lesson page. Exercises that could not be read are added as images, which can show printed answers.',
  ru: 'Добавленные страницы скрыты от учеников. Проверьте их и откройте на странице урока. Упражнения, которые не удалось распознать, добавляются картинками, на них могут быть напечатаны ответы.',
}

const room2 = {
  en: 'This lesson has room for 2 more parts. Later pages will not be added.',
  ru: ru.imports.pages.room_few.replace('{{count, number}}', '2'),
}

test.each([
  ['en', en],
  ['ru', ru],
] as const)(
  '[web-import/R8-S4] the dialog offers a course and a lesson (%s)',
  async (language, texts) => {
    await i18next.changeLanguage(language)
    backend({
      courses: () => courseList(english, russian),
      // "Empty" has no part.
      lessons: () => json([full, almostFull, lesson('l0', 'Empty')]),
    })
    window.history.pushState(
      {},
      '',
      '/teacher/imports/i1?courseId=c2&lessonId=l18',
    )
    render(
      <BrowserRouter>
        <App />
      </BrowserRouter>,
    )
    await screen.findByRole('img')
    // The drafts of the import are read: only then does the button start the select mode.
    await waitFor(() =>
      expect(button(texts.imports.pages.start).disabled).toBe(false),
    )
    const tick = (n: number) =>
      fireEvent.click(
        screen.getByRole('checkbox', {
          name: texts.imports.pages.check.replace('{{n}}', String(n)),
        }),
      )
    const courseBox = () => combo(texts.imports.region.course)
    const lessonBox = () => combo(texts.items.moveTo.lesson)
    press(button(texts.imports.pages.start))
    await screen.findByRole('checkbox', {
      name: texts.imports.pages.check.replace('{{n}}', '1'),
    })
    for (const n of [1, 2, 3]) tick(n)

    press(button(texts.imports.pages.choose))
    // The lists are read: the address's lesson is chosen.
    await waitFor(() => expect(lessonBox().value).toBe('l18'))
    await settle()

    expect(dialog().textContent).toContain(texts.imports.pages.dialogTitle)
    expect(courseBox().value).toBe('c2')
    expect(lessonBox().value).toBe('l18')
    expect(courseBox().selectedOptions[0].lang).toBe('ru')
    expect(lessonBox().selectedOptions[0].lang).toBe('ru')
    expect(document.activeElement).toBe(courseBox())
    expect(description(lessonBox())).toBe(room2[language])
    // the notice, for a lesson with parts and for one with none
    expect(statusTexts(within(dialog()))).toContain(addedHidden[language])
    choose(lessonBox(), 'l0')
    expect(statusTexts(within(dialog()))).toContain(addedHidden[language])
    choose(lessonBox(), 'l18')

    press(dialogCancel(texts.imports.pages.cancel))
    expect(queryDialog()).toBeNull()
    expect(document.activeElement).toBe(button(texts.imports.pages.choose))
    tick(3)
    press(button(texts.imports.pages.choose))
    await waitFor(() => expect(lessonBox().value).toBe('l18'))

    expect(description(lessonBox())).toBe('')
  },
)

test.each([
  ['en', en],
  ['ru', ru],
] as const)(
  '[web-import/R8-S4] a missing or full choice sends nothing (%s)',
  async (language, texts) => {
    await i18next.changeLanguage(language)
    backend({
      courses: () => courseList(english, russian),
      lessons: () => json([full, almostFull]),
    })
    await openViewer()
    press(button(texts.imports.pages.start))
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: texts.imports.pages.check.replace('{{n}}', '1'),
      }),
    )
    press(button(texts.imports.pages.choose))
    await settle()
    const courseBox = () => combo(texts.imports.region.course)
    const lessonBox = () => combo(texts.items.moveTo.lesson)
    const send = () => press(button(texts.imports.pages.submit))
    expect(courseBox().value).toBe('')

    send()

    expect(description(courseBox())).toBe(texts.coursePicker.required)
    expect(document.activeElement).toBe(courseBox())

    choose(courseBox(), 'c2')
    await settle()
    send()

    expect(description(lessonBox())).toBe(texts.items.moveTo.lessonRequired)
    expect(document.activeElement).toBe(lessonBox())

    choose(lessonBox(), 'l20')
    send()

    expect(description(lessonBox())).toBe(texts.imports.pages.lessonFull)
    expect(document.activeElement).toBe(lessonBox())
    expect(starts()).toHaveLength(0)
  },
)

test('[web-import/R8-S4] an only course and an only lesson are chosen', async () => {
  backend()
  await openViewer()

  await chooseFor(1)

  expect(courseSelect().value).toBe('c1')
  expect(lessonSelect().value).toBe('l1')
  expect(courseSelect().selectedOptions[0].lang).toBe('en')
  expect(lessonSelect().selectedOptions[0].lang).toBe('en')
})

test('[web-import/R8-S4] the address lesson is chosen once a failed read answers', async () => {
  let reads = 0
  backend({
    lessons: () => (reads++ === 0 ? problem(500) : json([unit, almostFull])),
  })
  await openViewer('?courseId=c1&lessonId=l18')
  await chooseFor(1)

  press(button(en.ui.tryAgain))
  await settle()

  expect(lessonSelect().value).toBe('l18')
  expect(document.activeElement).toBe(lessonSelect())
})

test('[web-import/R8-S4] no course says so with a link to the courses', async () => {
  backend({ courses: () => courseList() })
  await openViewer()

  await chooseFor(1)

  expect(dialog().textContent).toContain(en.imports.region.noCourses)
  expect(
    within(dialog())
      .getByRole('link', { name: en.imports.region.toCourses })
      .getAttribute('href'),
  ).toBe('/teacher/courses')
  expect(submit().disabled).toBe(true)
})

test.each([
  ['focus goes to the lesson select', false],
  ['focus moved elsewhere stays', true],
])(
  '[web-import/R8-S4] no lesson offers its link and "Check again": %s',
  async (_, moved) => {
    const answer = held()
    let reads = 0
    backend({ lessons: () => (reads++ === 0 ? json([]) : answer.promise) })
    await openViewer()
    await chooseFor(1)

    expect(dialog().textContent).toContain(en.items.moveTo.noLessons)
    const link = within(dialog()).getByRole('link', {
      name: new RegExp(en.imports.region.addLesson),
    })
    expect(link.getAttribute('href')).toBe('/teacher/courses/c1')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(submit().disabled).toBe(true)

    press(button(en.imports.region.checkAgain))
    if (moved) dialogCancel().focus()
    await act(async () => answer.resolve(json([unit])))
    await settle()

    expect(lessonSelect().value).toBe('l1')
    expect(document.activeElement).toBe(moved ? dialogCancel() : lessonSelect())
  },
)

test.each([
  ['focus goes to the course select', false],
  ['focus moved elsewhere stays', true],
])(
  '[web-import/R8-S4] a failed course read offers "Try again": %s',
  async (_, moved) => {
    const answer = held()
    let reads = 0
    backend({
      courses: () => (reads++ === 0 ? problem(500) : answer.promise),
    })
    await openViewer()
    await chooseFor(1)

    expect(within(dialog()).getByRole('alert').textContent).toContain(
      en.coursePicker.loadFailed,
    )
    expect(queryCombo(en.imports.region.course)).toBeNull()

    press(button(en.ui.tryAgain))
    if (moved) dialogCancel().focus()
    await act(async () => answer.resolve(courseList(english)))
    await settle()

    expect(courseSelect().value).toBe('c1')
    expect(document.activeElement).toBe(moved ? dialogCancel() : courseSelect())
  },
)

test('[web-import/R8-S3] on one page the button opens the dialog with that page', async () => {
  backend({ pages: 1 })
  await openViewer()

  press(button(en.imports.pages.start))
  await settle()

  expect(queryButton(en.imports.pages.choose)).toBeNull()
  press(dialogCancel())
  expect(queryDialog()).toBeNull()
  expect(document.activeElement).toBe(button(en.imports.pages.start))

  press(button(en.imports.pages.start))
  await settle()
  press(submit())
  await settle()

  expect(sentPages(0)).toEqual([1])
})

test('[web-import/R8-S6] the one page stays in the dialog after an unanswered start', async () => {
  backend({
    pages: 1,
    start: () => problem(500),
    lists: [() => draftList(), () => newDraft([1])],
    draft: () => problem(500),
  })
  await openViewer()
  press(button(en.imports.pages.start))
  await settle()
  press(submit())
  await settle()

  press(submit())
  await settle()

  expect(sentPages(1)).toEqual([1])
})

test('[web-import/R8-S5] one press starts one draft', async () => {
  const post = held()
  const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
    (name) => vi.spyOn(console, name),
  )
  const stored = vi.spyOn(Storage.prototype, 'setItem')
  backend({ start: () => post.promise })
  await openViewer()
  await chooseFor(3, 1)

  press(submit())
  fireEvent.click(button(en.imports.pages.submitting))
  fireEvent.submit(dialog().querySelector('form')!)
  const escape = fireEvent.keyDown(document.body, { key: 'Escape' })
  fireEvent(dialog(), new Event('cancel', { cancelable: true }))

  expect(escape).toBe(false)
  expect(button(en.imports.pages.submitting).disabled).toBe(true)
  expect(courseSelect().disabled).toBe(true)
  expect(lessonSelect().disabled).toBe(true)
  expect(dialogCancel().disabled).toBe(true)

  await act(async () => post.resolve(accepted()))
  await settle()

  expect(starts()).toHaveLength(1)
  const [url, init] = starts()[0] as [string, RequestInit]
  expect(url).toBe('/api/teacher/imports/i1/draft')
  expect((init.headers as Record<string, string>)['X-XSRF-TOKEN']).toBe(
    'token-1',
  )
  expect(JSON.parse(String(init.body))).toEqual({
    courseId: 'c1',
    lessonId: 'l1',
    pages: [1, 3],
  })
  expect(queryDialog()).toBeNull()
  expect(queryButton(en.imports.pages.choose)).toBeNull()
  expect(document.activeElement).toBe(panelHeading(unitHeading))
  expect(panelHeading(unitHeading).querySelector('[lang="en"]')).toBeTruthy()
  expect(statusTexts()).toContain(en.imports.pages.running)
  expect(button(en.imports.pages.start).disabled).toBe(true)
  expect(description(button(en.imports.pages.start))).toBe(
    en.imports.pages.running,
  )
  expect(slot(3).textContent).toContain(en.imports.pages.status.pending)
  const written = [...logs, stored].flatMap((spy) => spy.mock.calls)
  expect(JSON.stringify(written)).not.toContain('Unit 1')
})

const starting = {
  'a network error': () => Promise.reject(new TypeError('offline')),
  'a 500': () => problem(500),
  'an unreadable 202': () => new Response('nothing', { status: 202 }),
  DRAFT_RUNNING: () => problem(409, 'DRAFT_RUNNING'),
  PAGE_ALREADY_DRAFTED: () => problem(409, 'PAGE_ALREADY_DRAFTED'),
}

// Another tab's draft of pages 2 and 3: the failed page 2 is released, page 3 is taken.
const otherPages = () =>
  json({
    status: 'running',
    pages: [2, 3].map((n) => ({
      n,
      status: n === 2 ? 'failed' : 'running',
      partId: null,
      items: { saved: 0, asImage: 0, failed: 0 },
      imageItemIds: [],
      failureCode: n === 2 ? 'LLM_TIMEOUT' : null,
    })),
  })

const newDraft = (drafted: number[]) => draftList([summary('d1')], drafted)

// Each list answers the pages the server would claim for its drafts.
const lookups = {
  'the draft of this press': {
    list: () => newDraft([3]),
    draft: () => draftRead([1, 3]),
  },
  'a new draft of other pages': {
    list: () => newDraft([3]),
    draft: otherPages,
  },
  'no new draft': {
    // The taken page is of an ended draft of another lesson.
    list: (taken: boolean) =>
      draftList([summary('d9', 'done', 'l9')], taken ? [3] : []),
    draft: () => draftRead([3], 'done'),
  },
  'a failing list read': {
    list: () => problem(500),
    draft: () => draftRead([1, 3]),
  },
  'a failing draft read': {
    // For a lost answer, this press's own draft claims both pages.
    list: (taken: boolean) => newDraft(taken ? [3] : [1, 3]),
    draft: () => problem(500),
  },
}

test.each(
  Object.keys(starting).flatMap((post) =>
    Object.keys(lookups).map((lookup) => [post, lookup] as const),
  ),
)('[web-import/R8-S6] after %s the reads find %s', async (post, lookup) => {
  const { list, draft } = lookups[lookup as keyof typeof lookups]
  const refused = post === 'PAGE_ALREADY_DRAFTED'
  backend({
    start: starting[post as keyof typeof starting],
    lists: [() => draftList(), () => list(refused)],
    draft,
  })
  await openViewer()

  await start(1, 3)

  expect(starts()).toHaveLength(1)
  if (lookup === 'the draft of this press') {
    expect(queryDialog()).toBeNull()
    expect(document.activeElement).toBe(panelHeading(unitHeading))
    expect(statusTexts()).toContain(en.imports.pages.running)
    return
  }
  const unread = lookup === 'a failing list read'
  const taken = refused && !unread
  expect(within(dialog()).getByRole('alert').textContent).toBe(
    post === 'DRAFT_RUNNING'
      ? en.imports.pages.errors.DRAFT_RUNNING
      : taken
        ? en.imports.pages.errors.PAGE_ALREADY_DRAFTED
        : en.imports.pages.errors.start,
  )
  expect(courseSelect().value).toBe('c1')
  expect(lessonSelect().value).toBe('l1')
  expect(document.activeElement).toBe(submit())

  press(submit())
  await settle()

  // Only the refusal for drafted pages shortens what the dialog sends.
  expect(sentPages(1)).toEqual(taken ? [1] : [1, 3])
})

test('[web-import/R8-S6] the next press knows the draft an unread lookup left', async () => {
  let posts = 0
  let reads = 0
  backend({
    start: () => (posts++ === 0 ? problem(500) : problem(409, 'DRAFT_RUNNING')),
    lists: [() => draftList(), () => newDraft([1, 3])],
    // The lookup's read fails; the server has the draft for the reads after it.
    draft: () => (reads++ === 0 ? problem(500) : draftRead([1, 3])),
  })
  await openViewer()
  await start(1, 3)
  expect(within(dialog()).getByRole('alert').textContent).toBe(
    en.imports.pages.errors.start,
  )

  press(submit())
  await settle()

  expect(queryDialog()).toBeNull()
  expect(document.activeElement).toBe(panelHeading(unitHeading))
  expect(statusTexts()).toContain(en.imports.pages.running)
})

test('[web-import/R8-S6] a draft known before the press or of another lesson is not read', async () => {
  const old = summary('d0', 'failed')
  backend({
    start: () => problem(500),
    lists: [
      () => draftList([old]),
      () => draftList([summary('d2', 'running', 'l9'), old]),
    ],
    draft: readOf([2]),
  })
  await openViewer()

  await start(1, 3)

  expect(within(dialog()).getByRole('alert').textContent).toBe(
    en.imports.pages.errors.start,
  )
  // Only the read of the shown draft, none by the lookup.
  expect(calls(/\/drafts\/[^/]+$/).map(([url]) => url)).toEqual([
    '/api/teacher/imports/i1/drafts/d0',
  ])
})

test('[web-import/R8-S6] a press whose page is left is not looked up', async () => {
  const post = held()
  backend({ start: () => post.promise })
  await openViewer()
  await start(1, 3)

  await act(async () => {
    window.history.pushState({}, '', '/teacher/imports')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await act(async () => post.reject(new TypeError('offline')))
  await settle()

  expect(calls(/\/drafts$/)).toHaveLength(1)
})

const otherTab = () => draftList([summary('d2')], [2])
const ended = summary('d0', 'done')

test('[web-import/R8-S7] a draft found from another tab is shown when the dialog closes', async () => {
  backend({
    start: () => problem(409, 'DRAFT_RUNNING'),
    lists: [() => draftList(), otherTab],
    draft: () => draftRead([2]),
  })
  await openViewer()
  await start(1, 3)

  press(dialogCancel())
  await settle()

  expect(queryDialog()).toBeNull()
  expect(queryButton(en.imports.pages.choose)).toBeNull()
  expect(document.activeElement).toBe(panelHeading(unitHeading))
  expect(button(en.imports.pages.start).disabled).toBe(true)
  expect(description(button(en.imports.pages.start))).toBe(
    en.imports.pages.running,
  )
})

test('[web-import/R8-S7] an ended result stays until the dialog is closed', async () => {
  backend({
    start: () => problem(409, 'DRAFT_RUNNING'),
    lists: [
      () => draftList([ended]),
      () => draftList([summary('d2'), ended], [2]),
    ],
    draft: readOf([2]),
  })
  await openViewer()
  await start(1, 3)

  expect(endedPanel()).toBeTruthy()

  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  press(dialogCancel())
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
  await wait(0)

  expect(document.activeElement).toBe(panelHeading(unitHeading))
  // The lookup read it once, the panel once.
  expect(calls(/\/drafts\/d2$/)).toHaveLength(2)

  await wait(3000)

  expect(calls(/\/drafts\/d2$/)).toHaveLength(3)
})

test('[web-import/R8-S7] after a 500 the ended result stays', async () => {
  backend({
    start: () => problem(500),
    lists: [
      () => draftList([ended]),
      () => draftList([summary('d2'), ended], [2]),
    ],
    draft: readOf([2]),
  })
  await openViewer()
  await start(1, 3)

  press(dialogCancel())
  await settle()

  expect(endedPanel()).toBeTruthy()
  expect(document.activeElement).toBe(button(en.imports.pages.choose))
})

const takenBy = (draftedPages: number[], running = false) =>
  backend({
    pages: 4,
    start: () => problem(409, 'PAGE_ALREADY_DRAFTED'),
    lists: [
      () => draftList(),
      () => draftList(running ? [summary('d2')] : [], draftedPages),
    ],
    draft: () => draftRead([4]),
  })

test('[web-import/R8-S8] a page drafted elsewhere is unticked and the dialog stays', async () => {
  takenBy([1])
  await openViewer()

  await start(1, 2)

  expect(within(dialog()).getByRole('alert').textContent).toBe(
    en.imports.pages.errors.PAGE_ALREADY_DRAFTED,
  )
  expect(document.activeElement).toBe(submit())
  expect(slot(1).textContent).toContain(en.imports.pages.status.done)
  expect(slot(1).querySelector('input')).toBeNull()
  expect(tickedNames()).toEqual(['Add page 2'])

  press(submit())
  await settle()

  expect(sentPages(1)).toEqual([2])
})

test('[web-import/R8-S8] with every chosen page taken the dialog and the mode close', async () => {
  takenBy([1, 2])
  await openViewer()

  await start(1, 2)

  expect(queryDialog()).toBeNull()
  expect(queryButton(en.imports.pages.choose)).toBeNull()
  expect(statusTexts()).toContain(en.imports.pages.errors.PAGE_ALREADY_DRAFTED)
  await waitForFocus(button(en.imports.pages.start))
})

test('[web-import/R8-S8] with no page left to add focus goes to the page area', async () => {
  takenBy([1, 2, 3, 4])
  await openViewer()

  await start(1, 2)

  expect(button(en.imports.pages.start).disabled).toBe(true)
  await waitForFocus(area())
})

test("[web-import/R8-S8] with another tab's running draft its heading takes focus", async () => {
  takenBy([1, 2], true)
  await openViewer()

  await start(1, 2)

  expect(queryDialog()).toBeNull()
  expect(statusTexts()).toContain(en.imports.pages.errors.PAGE_ALREADY_DRAFTED)
  expect(document.activeElement).toBe(panelHeading(unitHeading))
})

test('[web-import/R8-S9] with the import gone the viewer says so and no dialog is left', async () => {
  let reads = 0
  backend({
    start: () => problem(404),
    read: () => (reads++ === 0 ? json(detail(4)) : problem(404)),
  })
  await openViewer()

  await start(1)

  expect(queryDialog()).toBeNull()
  expect(screen.getByText(en.imports.viewer.notAvailable)).toBeTruthy()
  expect(reads).toBe(2)
})

test('[web-import/R8-S9] with the lesson gone the lists are read again and none is chosen', async () => {
  let reads = 0
  let courseReads = 0
  backend({
    start: () => problem(404),
    courses: () => {
      courseReads++
      return courseList(english)
    },
    lessons: () => json(reads++ === 0 ? [unit] : [lesson('l2', 'Unit 2')]),
  })
  await openViewer()

  await start(1)

  expect(courseReads).toBe(2)
  expect(within(dialog()).getByRole('alert').textContent).toBe(
    en.items.moveTo.targetGone,
  )
  expect(courseSelect().value).toBe('c1')
  expect(lessonSelect().value).toBe('')
  expect(document.activeElement).toBe(submit())
})

test('[web-import/R8-S9] with the course gone the lists are read again and nothing is chosen', async () => {
  let reads = 0
  backend({
    start: () => problem(404),
    courses: () => (reads++ === 0 ? courseList(english) : courseList(russian)),
  })
  await openViewer()

  await start(1)

  expect(within(dialog()).getByRole('alert').textContent).toBe(
    en.items.moveTo.targetGone,
  )
  expect(courseSelect().value).toBe('')
  expect(lessonSelect().value).toBe('')
})

test('[web-import/R8-S9] a 404 whose lists cannot be read is still said', async () => {
  let reads = 0
  backend({
    start: () => problem(404),
    courses: () => (reads++ === 0 ? courseList(english) : problem(500)),
  })
  await openViewer()

  await start(1)

  const alerts = within(dialog())
    .getAllByRole('alert')
    .map((alert) => alert.textContent)
  expect(alerts).toEqual([
    en.coursePicker.loadFailed,
    en.imports.pages.errors.start,
  ])
})

test.each([
  [409, 'IMPORT_NOT_READY', en.imports.region.errors.notReady],
  [400, 'VALIDATION_FAILED', en.imports.pages.errors.start],
])(
  '[web-import/R8-S9] a %s %s keeps the values',
  async (status, code, message) => {
    backend({ start: () => problem(status, code) })
    await openViewer()
    await chooseFor(1)

    // Safari gives a clicked button no focus.
    lessonSelect().focus()
    fireEvent.click(submit())
    await settle()

    expect(within(dialog()).getByRole('alert').textContent).toBe(message)
    expect(courseSelect().value).toBe('c1')
    expect(lessonSelect().value).toBe('l1')
    await waitFor(() => expect(document.activeElement).toBe(submit()))
    expect(calls(/\/drafts$/)).toHaveLength(1)
  },
)
