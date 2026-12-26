import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import '../i18n'
import en from '../i18n/en.json'
import { setWide } from '../test-viewport'

const fetchMock = vi.fn()

beforeEach(() => {
  // Only the timers: the answers of `fetch` arrive by real turns of the event loop.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  vi.stubGlobal('fetch', fetchMock)
  HTMLElement.prototype.scrollIntoView = vi.fn()
  HTMLElement.prototype.setPointerCapture = vi.fn()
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

const course = {
  id: 'c1',
  title: 'English B1',
  instructionLanguage: 'en',
  targetLanguage: 'ru',
}

const course2 = { ...course, id: 'c2', title: 'Russian A2' }
const course3 = { ...course, id: 'c3', title: 'German C1' }

const unit = {
  id: 'l1',
  title: 'Unit 1',
  position: 1,
  partCount: 0,
  itemCount: 0,
}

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

const problem = (status: number) => json({ status, code: 'X' }, status)

type Answer = Response | Promise<Response>

const summary = (draftId: string, status = 'running') => ({
  draftId,
  courseId: 'c1',
  lessonId: 'l1',
  status,
  createdAt: '2026-03-01T11:00:00Z',
})

const draftList = (
  drafts: ReturnType<typeof summary>[] = [],
  draftedPages: number[] = [],
) => json({ drafts, draftedPages })

type PageOver = {
  items?: { saved: number; asImage: number; failed: number }
  partId?: string
  failureCode?: string
  images?: number
}

const page = (n: number, status: string, over: PageOver = {}) => ({
  n,
  status,
  partId: over.partId ?? (status === 'done' ? `p${n}` : null),
  items: over.items ?? { saved: 0, asImage: 0, failed: 0 },
  imageItemIds: Array.from({ length: over.images ?? 0 }, (_, at) => `im${at}`),
  failureCode: over.failureCode ?? null,
})

const read =
  (status: string, ...pages: ReturnType<typeof page>[]) =>
  () =>
    json({ status, pages })

type Backend = {
  pages?: number
  // The answers in turn; the last one repeats.
  lists?: (() => Answer)[]
  reads?: Record<string, (() => Answer)[]>
  imports?: (() => Answer)[]
  courses?: (typeof course)[]
  lessons?: (courseId: string) => Answer
  create?: () => Answer
}

function inTurn(answers: (() => Answer)[]) {
  let at = 0
  return () => answers[Math.min(at++, answers.length - 1)]()
}

const lesson2 = { ...unit, id: 'l2', title: 'Unit 2' }
const part = (n: number) => ({ id: `p${n}`, title: `Part ${n}`, position: n })

function backend({
  pages = 3,
  lists = [() => draftList()],
  reads = {},
  imports = [() => json(detail(pages))],
  courses = [course],
  lessons = () => json([unit, lesson2]),
  create = () =>
    json({ id: 'i9', type: 'theory', position: 1, payload: {} }, 201),
}: Backend = {}) {
  const list = inTurn(lists)
  const importRead = inTurn(imports)
  const draftAnswers = Object.fromEntries(
    Object.entries(reads).map(([id, answers]) => [id, inTurn(answers)]),
  )
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const path = url.replace('/api/', '').split('?')[0]
    const method = init?.method ?? 'GET'
    if (path === 'me') return Promise.resolve(json(teacher))
    if (path === 'teacher/imports/extractors') {
      return Promise.resolve(json({ types: ['theory'] }))
    }
    if (path === 'teacher/courses') {
      return Promise.resolve(json({ items: courses, total: courses.length }))
    }
    if (path.endsWith('/items') && method === 'POST') {
      return Promise.resolve(create())
    }
    if (path.endsWith('/parts')) {
      return Promise.resolve(json([part(1), part(2), part(3)]))
    }
    const lessonList = /^teacher\/courses\/([^/]+)\/lessons$/.exec(path)
    if (lessonList) return Promise.resolve(lessons(lessonList[1]))
    if (path.endsWith('/extract')) {
      return Promise.resolve(
        json({
          type: 'theory',
          payload: { text: 'A river.' },
          answerSource: null,
        }),
      )
    }
    if (path.endsWith('/draft') && method === 'POST') {
      return Promise.resolve(json({ draftId: 'd2' }, 202))
    }
    if (path.endsWith('/drafts')) return Promise.resolve(list())
    const one = /\/drafts\/([^/]+)$/.exec(path)
    if (one) {
      return Promise.resolve(
        draftAnswers[one[1]]?.() ?? new Promise<Response>(() => {}),
      )
    }
    if (path === 'teacher/imports/i1') return Promise.resolve(importRead())
    return Promise.resolve(problem(404))
  })
}

const calls = (pattern: RegExp, method = 'GET') =>
  fetchMock.mock.calls.filter(
    ([url, init]) =>
      pattern.test(String(url).split('?')[0]) &&
      ((init as RequestInit | undefined)?.method ?? 'GET') === method,
  )

// Lets the answers that are there arrive.
async function settle() {
  for (let turn = 0; turn < 5; turn++) {
    await act(() => new Promise<void>((done) => setImmediate(done)))
  }
}

async function wait(ms: number) {
  await act(() => vi.advanceTimersByTimeAsync(ms))
  await settle()
}

async function goTo(address: string) {
  await act(async () => {
    window.history.pushState({}, '', address)
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await settle()
}

async function open(address = '/teacher/imports/i1') {
  window.history.pushState({}, '', address)
  const view = render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )
  await settle()
  await settle()
  return view
}

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name })
const queryButton = (name: string) => screen.queryByRole('button', { name })
const press = (element: HTMLElement) => {
  element.focus()
  fireEvent.click(element)
}
const startButton = () => button(en.imports.pages.start)
const panelHeading = () => screen.getByRole('heading', { level: 2 })
const queryPanelHeading = () => screen.queryByRole('heading', { level: 2 })
const panel = () => panelHeading().closest('section')!
const rows = () => within(panel()).getAllByRole('listitem')
const rowTexts = () => rows().map((row) => row.textContent)
const slot = (n: number) => button(`Page ${n}`).closest('li')!
const marks = (count: number) =>
  Array.from({ length: count }, (_, at) => slot(at + 1).textContent)
const area = () => screen.getByRole('group', { name: /^Page \d+ of \d+$/ })
const liveStatus = () => document.querySelector('main > [role="status"]')!

// Every message the page's live region gets from now on.
function listen() {
  const said: string[] = []
  const region = liveStatus()
  new MutationObserver(() => {
    if (region.textContent) said.push(region.textContent)
  }).observe(region, { childList: true, characterData: true, subtree: true })
  return said
}

const picture = () =>
  screen.getByRole<HTMLImageElement>('img', { name: /^Page \d+ of \d+$/ })
const surface = () => screen.queryByRole('application')
const loadImage = async () => {
  fireEvent.load(picture())
  await settle()
}
const combo = (name: string) =>
  screen.getByRole<HTMLSelectElement>('combobox', { name })
const choose = (select: HTMLSelectElement, value: string) =>
  fireEvent.change(select, { target: { value } })
const courseSelect = () => combo(en.imports.region.course)
const lessonSelect = () => combo(en.items.moveTo.lesson)
const partSelect = () => combo(en.items.moveTo.part)
const query = () => new URLSearchParams(window.location.search)
const openLink = () =>
  within(panel()).queryByRole<HTMLAnchorElement>('link', {
    name: en.imports.region.openLesson,
  })
const convertLink = (n: number) =>
  screen.getByRole<HTMLAnchorElement>('link', {
    name: `Convert by region: page ${n}`,
  })
const banner = () =>
  within(panel())
    .getAllByRole('status')
    .find((region) => region.textContent !== '')!
const checkbox = (n: number) =>
  screen.queryByRole<HTMLInputElement>('checkbox', { name: `Add page ${n}` })
const modeStarted = () => queryButton(en.imports.region.done) !== null

// Draws the surface one CSS pixel to a page pixel and marks a region on it.
function mark() {
  const selection = screen.getByRole('application')
  vi.spyOn(selection, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 1000,
    height: 2000,
  } as DOMRect)
  fireEvent.click(selection, { clientX: 100, clientY: 200 })
  fireEvent.click(selection, { clientX: 500, clientY: 600 })
}

const region = () => document.querySelector('svg rect')

// A draft of a marked region, in the course given.
async function getDraft(courseId?: string) {
  mark()
  if (courseId) choose(courseSelect(), courseId)
  press(button(en.imports.region.get))
  await settle()
  await settle()
  await settle()
}

async function discardDraft() {
  press(button(en.items.editor.discard))
  await settle()
  const dialog = screen.queryByRole('dialog')
  if (dialog) {
    press(within(dialog).getByRole('button', { name: 'Discard changes' }))
    await settle()
  }
}

const withImages = read(
  'done',
  page(1, 'done', { partId: 'p1', images: 2 }),
  page(2, 'done', { partId: 'p2' }),
  page(3, 'done', { partId: 'p3', images: 1 }),
)

// An ended draft with one image item, on page 2 in part `p2`.
const ended = () => ({
  lists: [() => draftList([summary('d1', 'done')], [1, 2, 3])],
  reads: {
    d1: [
      read(
        'done',
        page(1, 'done'),
        page(2, 'done', { partId: 'p2', images: 1 }),
        page(3, 'done'),
      ),
    ],
  },
})

const running = read(
  'running',
  page(1, 'running'),
  page(2, 'pending'),
  page(3, 'pending'),
)

test('[web-import/R10-S1] the summary of a finished draft', async () => {
  backend({
    lists: [
      () => draftList([summary('d1')], [1, 2, 3]),
      () => draftList([summary('d1', 'done')], [1, 2]),
    ],
    reads: {
      d1: [
        running,
        read(
          'done',
          page(1, 'done', { items: { saved: 3, asImage: 1, failed: 0 } }),
          page(2, 'failed', {
            failureCode: 'LIBRARY_FULL',
            partId: 'p2',
            items: { saved: 2, asImage: 0, failed: 1 },
          }),
          page(3, 'failed', { failureCode: 'LLM_TIMEOUT' }),
        ),
      ],
    },
  })
  await open()
  const said = listen()
  button(en.adminTeachers.pager.next).focus()

  await wait(3000)

  expect(panelHeading().textContent).toBe('Pages for “Unit 1”')
  expect(banner().textContent).toBe(
    'Pages added: 2 of 3.Items: 5, as images: 1, not saved: 1',
  )
  expect(banner().querySelector('[class*="success"]')).toBeTruthy()
  expect(openLink()?.getAttribute('href')).toBe(
    '/teacher/courses/c1/lessons/l1',
  )
  expect(panel().textContent).toContain(
    'Check the new items and their answers, then show the pages to students. You can rename the pages before you show them.',
  )
  expect(said).toEqual([])
  expect(liveStatus().textContent).toBe('')
  expect(document.activeElement).toBe(button(en.adminTeachers.pager.next))
  expect(marks(3)).toEqual([status.done, status.done, ''])
  press(startButton())
  expect(checkbox(3)).toBeTruthy()
  expect(checkbox(2)).toBeNull()

  // and in Russian
  await act(() => i18next.changeLanguage('ru'))
  expect(document.body.textContent).toContain(
    'Проверьте новые элементы и ответы, затем откройте страницы ученикам. До этого страницы можно переименовать.',
  )
})

test('[web-import/R10-S1] with every page failed the summary is neutral', async () => {
  const failed = { failureCode: 'LLM_TIMEOUT' }
  backend({
    lists: [() => draftList([summary('d1', 'done')], [])],
    reads: {
      d1: [
        read(
          'done',
          page(1, 'failed', failed),
          page(2, 'failed', failed),
          page(3, 'failed', failed),
        ),
      ],
    },
  })

  await open()

  expect(banner().textContent).toContain('Pages added: 0 of 3.')
  expect(banner().querySelector('[class*="neutral"]')).toBeTruthy()
  expect(banner().querySelector('[class*="success"]')).toBeNull()
  expect(openLink()).toBeNull()
  expect(panel().textContent).not.toContain(en.imports.pages.checkItems)
})

test('[web-import/R10-S2] the items kept as images are listed', async () => {
  backend({
    lists: [() => draftList([summary('d1', 'done')], [1, 2, 3])],
    reads: { d1: [withImages] },
  })

  await open()

  expect(panel().textContent).toContain('Page 1: images: 2')
  expect(panel().textContent).toContain('Page 3: images: 1')
  expect(panel().textContent).not.toContain('Page 2: images')
  const links = within(panel()).getAllByRole('link', {
    name: /^Convert by region/,
  })
  expect(
    links.map((link) => [
      link.textContent,
      link.getAttribute('aria-label'),
      link.getAttribute('href'),
    ]),
  ).toEqual(
    [1, 3].map((n) => [
      en.imports.pages.convert,
      `Convert by region: page ${n}`,
      `/teacher/imports/i1?n=${n}&courseId=c1&lessonId=l1&partId=p${n}&select=1`,
    ]),
  )
  expect(panel().textContent!.split(en.imports.pages.deleteImage)).toHaveLength(
    2,
  )
})

test('[web-import/R10-S2] a draft with no image item lists none', async () => {
  backend({
    lists: [() => draftList([summary('d1', 'done')], [1, 2, 3])],
    reads: {
      d1: [read('done', page(1, 'done'), page(2, 'done'), page(3, 'done'))],
    },
  })

  await open()

  expect(openLink()).toBeTruthy()
  expect(panel().textContent).not.toContain(': images:')
  expect(panel().textContent).not.toContain(en.imports.pages.deleteImage)
  expect(
    within(panel()).queryByRole('link', { name: /^Convert by region/ }),
  ).toBeNull()
})

test('[web-import/R10-S3] "Convert by region" starts the mode in place over earlier choices', async () => {
  backend({ ...ended(), courses: [course, course2] })
  const view = await open('/teacher/imports/i1')
  await loadImage()
  // Another course, lesson and part, chosen for an earlier draft of a region.
  press(button(en.imports.region.start))
  await settle()
  await getDraft('c2')
  choose(lessonSelect(), 'l2')
  await settle()
  choose(partSelect(), 'p3')
  press(button(en.items.editor.save))
  await settle()
  await settle()
  press(button(en.imports.region.done))
  await settle()
  const entries = window.history.length
  const link = convertLink(2)

  // A modified click is the browser's: a new tab loads the address.
  expect(fireEvent.click(link, { metaKey: true })).toBe(true)
  expect(query().get('n')).toBeNull()

  press(link)
  await settle()

  expect(window.history.length).toBe(entries)
  expect(query().get('n')).toBe('2')
  expect(query().get('select')).toBeNull()
  expect(modeStarted()).toBe(true)
  // The image of page 2 is still loading.
  expect(surface()).toBeNull()
  expect(document.activeElement).toBe(area())
  await loadImage()
  expect(courseSelect().value).toBe('c1')
  await getDraft()
  expect(lessonSelect().value).toBe('l1')
  expect(partSelect().value).toBe('p2')
  expect(calls(/./, 'DELETE')).toHaveLength(0)

  await discardDraft()
  press(button(en.imports.region.done))
  await settle()

  expect(modeStarted()).toBe(false)
  expect(
    screen
      .getByRole('link', { name: en.imports.backToList })
      .getAttribute('href'),
  ).toBe('/teacher/imports?courseId=c1&lessonId=l1')

  const address = window.location.pathname + window.location.search
  view.unmount()
  await open(address)

  expect(modeStarted()).toBe(false)
})

test('[web-import/R10-S3] the course of the address is chosen after a course was found gone', async () => {
  let courseGone = false
  backend({
    ...ended(),
    courses: [course, course2, course3],
    lessons: (courseId) =>
      courseGone && courseId === 'c2' ? problem(404) : json([unit, lesson2]),
    create: () => {
      courseGone = true
      return problem(404)
    },
  })
  await open('/teacher/imports/i1?n=2')
  await loadImage()
  press(button(en.imports.region.start))
  await settle()
  await getDraft('c2')
  choose(lessonSelect(), 'l2')
  await settle()
  press(button(en.items.editor.save))
  await settle()
  await settle()
  await discardDraft()
  expect(courseSelect().value).toBe('')
  press(button(en.imports.region.done))
  await settle()

  press(convertLink(2))
  await settle()

  // Page 2 was shown already, so the selection is there to take the focus.
  expect(document.activeElement).toBe(surface())
  expect(courseSelect().value).toBe('c1')
  await getDraft()
  expect(lessonSelect().value).toBe('l1')
  expect(partSelect().value).toBe('p2')
})

test('[web-import/R10-S4] a processing import starts the mode once it is ready', async () => {
  backend({
    imports: [
      () => json({ ...detail(3), status: 'processing', pages: [] }),
      () => json(detail(3)),
    ],
  })
  await open('/teacher/imports/i1?n=2&courseId=c1&select=1')
  expect(query().get('select')).toBe('1')
  expect(query().get('n')).toBe('2')

  await wait(3000)

  expect(modeStarted()).toBe(true)
  expect(window.location.search).toBe('?n=2&courseId=c1')
})

test.each([
  [
    'a page too small to select from',
    {
      imports: [
        () =>
          json({
            ...detail(3),
            pages: [1, 2, 3].map((n) => ({ n, width: 10, height: 10 })),
          }),
      ],
    },
    '?n=2&courseId=c1&select=1',
    '?n=2&courseId=c1',
    en.imports.region.pageTooSmall,
  ],
  [
    'a wrong page number',
    {},
    '?n=9&courseId=c1&select=1',
    '?courseId=c1',
    'Page 1 of 3',
  ],
  [
    'a failed import',
    {
      imports: [() => json({ ...detail(3), status: 'failed', pages: [] })],
    },
    '?n=2&courseId=c1&select=1',
    '?n=2&courseId=c1',
    en.imports.failure.unknown,
  ],
  [
    'a missing import',
    { imports: [() => problem(404)] },
    '?courseId=c1&select=1',
    '?courseId=c1',
    en.imports.viewer.notAvailable,
  ],
])(
  '[web-import/R10-S4] %s only loses the parameter',
  async (_, over, from, to, shown) => {
    backend(over)
    const address = `/teacher/imports/i1${from}`
    const replaced = vi.spyOn(window.history, 'replaceState')

    await open(address)

    // One write of the address, besides what the router writes as it starts.
    expect(
      replaced.mock.calls
        .map(([, , url]) => url)
        .filter((url) => url && url !== address),
    ).toEqual([`/teacher/imports/i1${to}`])
    expect(window.location.search).toBe(to)
    expect(document.body.textContent).toContain(shown)
    expect(modeStarted()).toBe(false)
    expect(calls(/extractors$/)).toHaveLength(0)
  },
)

test('[web-import/R10-S4] without select=1 the mode is not started', async () => {
  backend()

  await open('/teacher/imports/i1?n=2&courseId=c1&lessonId=l1&partId=p2')

  expect(picture().alt).toBe('Page 2 of 3')
  expect(modeStarted()).toBe(false)
})

test.each([
  ['a course the teacher chose', 'c2'],
  ['a course taken from the address', undefined],
])(
  '[web-import/R10-S4] the open mode keeps its region and %s',
  async (_, pickedCourse) => {
    backend({ courses: [course, course2] })
    await open('/teacher/imports/i1?n=2&courseId=c2')
    await loadImage()
    press(button(en.imports.region.start))
    await settle()
    mark()
    if (pickedCourse) choose(courseSelect(), pickedCourse)
    const marked = region()!.outerHTML

    await goTo('/teacher/imports/i1?n=2&courseId=c1&select=1')

    expect(window.location.search).toBe('?n=2&courseId=c1')
    expect(modeStarted()).toBe(true)
    expect(courseSelect().value).toBe('c2')
    expect(region()!.outerHTML).toBe(marked)
  },
)

test('[web-import/R10-S4] the open mode keeps its draft, lesson and part', async () => {
  backend({ courses: [course, course2] })
  await open('/teacher/imports/i1?n=2')
  await loadImage()
  press(button(en.imports.region.start))
  await settle()
  await getDraft('c2')
  choose(lessonSelect(), 'l2')
  await settle()
  choose(partSelect(), 'p1')

  await goTo(
    '/teacher/imports/i1?n=2&courseId=c1&lessonId=l1&partId=p2&select=1',
  )

  expect(query().get('select')).toBeNull()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(lessonSelect().value).toBe('l2')
  expect(partSelect().value).toBe('p1')
  expect(button(en.items.editor.save).disabled).toBe(false)
})

test('[web-import/R10-S4] the mode started by the address ends the choice of pages', async () => {
  backend()
  await open()
  press(startButton())
  expect(checkbox(1)).toBeTruthy()

  await goTo('/teacher/imports/i1?select=1')

  expect(modeStarted()).toBe(true)
  expect(checkbox(1)).toBeNull()
})

// A draft followed to its end; the list read then holds `others` too.
function followed(others: ReturnType<typeof summary>[]) {
  backend({
    pages: 4,
    lists: [
      () => draftList([summary('d1')], [1]),
      () => draftList([...others, summary('d1', 'done')], [1]),
    ],
    reads: {
      d1: [read('running', page(1, 'running')), read('done', page(1, 'done'))],
      d2: [read('running', page(2, 'running'))],
      d3: [read('running', page(3, 'running'))],
    },
  })
}

const heading = 'Adding pages to “Unit 1”'
const { status } = en.imports.pages
const older = summary('d0', 'done')
const reading = (draftId: string) => calls(new RegExp(`/drafts/${draftId}$`))

async function followToEnd() {
  await open()
  await wait(3000)
  expect(panelHeading().textContent).toBe('Pages for “Unit 1”')
}

async function tickAndCancel() {
  press(startButton())
  fireEvent.click(checkbox(2)!)
  expect(panelHeading().textContent).toBe('Pages for “Unit 1”')
  press(button(en.imports.pages.cancel))
  await settle()
  await wait(30_000)
}

test('[web-import/R10-S5] the result stays until "Close", which shows no older draft', async () => {
  followed([older])
  await followToEnd()
  await tickAndCancel()
  expect(panelHeading().textContent).toBe('Pages for “Unit 1”')

  press(button(en.imports.pages.close))
  await settle()

  expect(queryPanelHeading()).toBeNull()
  expect(document.activeElement).toBe(startButton())
  expect(reading('d0')).toHaveLength(0)
})

test('[web-import/R10-S5] "Close" shows the draft another tab runs', async () => {
  followed([summary('d3'), older])
  await followToEnd()
  await tickAndCancel()
  // Still the result, with another tab's draft running.
  expect(panelHeading().textContent).toBe('Pages for “Unit 1”')
  expect(reading('d3')).toHaveLength(0)

  press(button(en.imports.pages.close))
  await settle()

  expect(panelHeading().textContent).toBe(heading)
  expect(rowTexts()).toEqual([`Page 3${status.running}`])
  expect(startButton().disabled).toBe(true)
  expect(document.activeElement).toBe(area())
  expect(queryButton(en.imports.pages.close)).toBeNull()
  expect(reading('d0')).toHaveLength(0)
})

test('[web-import/R10-S5] a new start replaces the result', async () => {
  followed([older])
  await followToEnd()

  press(startButton())
  fireEvent.click(checkbox(2)!)
  press(button(en.imports.pages.choose))
  await settle()
  await settle()
  const dialog = screen.getByRole('dialog')
  choose(
    within(dialog).getByRole<HTMLSelectElement>('combobox', {
      name: en.items.moveTo.lesson,
    }),
    'l1',
  )
  press(within(dialog).getByRole('button', { name: en.imports.pages.submit }))
  await settle()

  expect(panelHeading().textContent).toBe(heading)
  expect(rowTexts()).toEqual([`Page 2${status.running}`])
  expect(queryButton(en.imports.pages.close)).toBeNull()
  expect(openLink()).toBeNull()
})
