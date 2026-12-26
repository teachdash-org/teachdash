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
import ru from '../i18n/ru.json'
import { statusTexts } from '../test-status'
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

function held() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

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

// The first item is done, the second runs, the third waits.
const midway = read(
  'running',
  page(1, 'done', { items: { saved: 3, asImage: 1, failed: 0 } }),
  page(2, 'running'),
  page(3, 'pending'),
)

type Backend = {
  pages?: number
  // The answers in turn; the last one repeats.
  lists?: (() => Answer)[]
  reads?: Record<string, (() => Answer)[]>
  imports?: (() => Answer)[]
  lessons?: () => Answer
  courses?: () => Answer
  start?: () => Answer
  stop?: () => Answer
}

function inTurn(answers: (() => Answer)[]) {
  let at = 0
  return () => answers[Math.min(at++, answers.length - 1)]()
}

function backend({
  pages = 4,
  lists = [() => draftList([summary('d1')], [1, 2, 3])],
  reads = { d1: [midway] },
  imports = [() => json(detail(pages))],
  lessons = () => json([unit]),
  courses = () => json({ items: [course], total: 1 }),
  start = () => json({ draftId: 'd2' }, 202),
  stop = () => new Response(null, { status: 204 }),
}: Backend = {}) {
  const list = inTurn(lists)
  const importRead = inTurn(imports)
  const draftReads = Object.fromEntries(
    Object.entries(reads).map(([id, answers]) => [id, inTurn(answers)]),
  )
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const path = url.replace('/api/', '').split('?')[0]
    const method = init?.method ?? 'GET'
    if (path === 'me') return Promise.resolve(json(teacher))
    if (path === 'teacher/imports/extractors') {
      return Promise.resolve(json({ types: ['theory'] }))
    }
    if (path === 'teacher/courses') return Promise.resolve(courses())
    if (path.endsWith('/lessons')) return Promise.resolve(lessons())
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
      return Promise.resolve(start())
    }
    if (path.endsWith('/drafts')) return Promise.resolve(list())
    const one = /\/drafts\/([^/]+)$/.exec(path)
    if (one && method === 'DELETE') return Promise.resolve(stop())
    if (one) {
      return Promise.resolve(
        draftReads[one[1]]?.() ?? new Promise<Response>(() => {}),
      )
    }
    if (path === 'teacher/imports/i1') return Promise.resolve(importRead())
    if (path === 'teacher/imports/i2') {
      return Promise.resolve(json({ ...detail(pages), id: 'i2' }))
    }
    return Promise.resolve(problem(404))
  })
}

const calls = (pattern: RegExp, method = 'GET') =>
  fetchMock.mock.calls.filter(
    ([url, init]) =>
      pattern.test(String(url).split('?')[0]) &&
      ((init as RequestInit | undefined)?.method ?? 'GET') === method,
  )
const listReads = () => calls(/\/drafts$/).length
const draftReads = () => calls(/\/drafts\/[^/]+$/).length
const deletes = () => calls(/\/drafts\/[^/]+$/, 'DELETE').length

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

async function answer(
  request: ReturnType<typeof held>,
  response: () => Response,
) {
  await act(async () => request.resolve(response()))
  await settle()
}

async function goTo(address: string) {
  await act(async () => {
    window.history.pushState({}, '', address)
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await settle()
}

async function openViewer() {
  window.history.pushState({}, '', '/teacher/imports/i1')
  render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )
  await settle()
  await settle()
  expect(screen.getByRole('img')).toBeTruthy()
}

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name })
const queryButton = (name: string) => screen.queryByRole('button', { name })
const press = (element: HTMLElement) => {
  element.focus()
  fireEvent.click(element)
}
const startButton = () => button(en.imports.pages.start)
const stopButton = () => button(en.imports.pages.stop)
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
const description = (element: Element) =>
  document.getElementById(element.getAttribute('aria-describedby') ?? '')
    ?.textContent ?? ''

// Every message the page's live region gets from now on.
function listen() {
  const said: string[] = []
  const region = liveStatus()
  new MutationObserver(() => {
    if (region.textContent) said.push(region.textContent)
  }).observe(region, { childList: true, characterData: true, subtree: true })
  return said
}

const heading = 'Adding pages to “Unit 1”'
const { status } = en.imports.pages

test('[web-import/R9-S1] the progress of a running draft', async () => {
  const unchanged = read(
    'running',
    page(1, 'done', { items: { saved: 3, asImage: 1, failed: 0 } }),
    page(2, 'running'),
    page(3, 'pending'),
  )
  backend({
    pages: 3,
    lists: [() => draftList([summary('d1', 'queued')], [1, 2, 3])],
    reads: {
      d1: [
        read(
          'queued',
          page(1, 'pending'),
          page(2, 'pending'),
          page(3, 'pending'),
        ),
        midway,
        unchanged,
        () => problem(500),
        read(
          'running',
          page(1, 'done', { items: { saved: 3, asImage: 1, failed: 0 } }),
          page(2, 'failed', { failureCode: 'LLM_TIMEOUT' }),
          page(3, 'running'),
        ),
      ],
    },
  })
  await openViewer()
  const said = listen()

  expect(panelHeading().textContent).toBe(heading)
  // Stated, since Safari drops the role of a list without markers.
  expect(panel().querySelector('ul')!.getAttribute('role')).toBe('list')
  expect(panelHeading().querySelector('[lang="ru"]')?.textContent).toBe(
    'Unit 1',
  )
  expect(panel().textContent).toContain(en.imports.pages.queued)
  expect(draftReads()).toBe(1)

  await wait(2999)
  expect(draftReads()).toBe(1)
  await wait(1)
  expect(draftReads()).toBe(2)

  const progress = () => within(panel()).getByRole('progressbar')
  expect(panel().textContent).toContain('Pages processed: 1 of 3')
  expect(progress().getAttribute('aria-label')).toBe('Pages processed: 1 of 3')
  expect(Math.round(Number(progress().getAttribute('value')))).toBe(33)
  expect(rowTexts()).toEqual([
    `Page 1${status.done}Items: 3, as images: 1, not saved: 0`,
    `Page 2${status.running}`,
    `Page 3${status.pending}`,
  ])
  expect(marks(3)).toEqual([status.done, status.running, status.pending])
  expect(said).toEqual(['Pages processed: 1 of 3'])

  // Another message takes the live region, so a repeated one would be seen.
  fireEvent.click(button(en.adminTeachers.pager.next))
  await wait(3000)
  expect(draftReads()).toBe(3)
  await wait(3000)
  expect(draftReads()).toBe(4)
  expect(rowTexts()[1]).toBe(`Page 2${status.running}`)
  expect(said).toEqual(['Pages processed: 1 of 3', 'Page 2 of 3'])

  await wait(3000)

  expect(rowTexts()[1]).toBe(
    `Page 2${status.failed}${en.imports.pages.failure.LLM_TIMEOUT}`,
  )
  expect(marks(3)).toEqual([status.done, status.failed, status.running])
  expect(said).toEqual([
    'Pages processed: 1 of 3',
    'Page 2 of 3',
    'Pages processed: 2 of 3',
  ])
})

const allDone = read('done', page(1, 'done'), page(2, 'done'), page(3, 'done'))

test('[web-import/R9-S2] after the end the list is read once more and no draft read follows', async () => {
  backend({
    lists: [
      () => draftList([summary('d1')], [1, 2, 3]),
      () => draftList([summary('d1', 'done')], [1, 2, 3]),
    ],
    reads: { d1: [midway, allDone] },
  })
  await openViewer()
  const said = listen()
  expect(listReads()).toBe(1)

  await wait(3000)

  expect(listReads()).toBe(2)
  await wait(30_000)
  expect(draftReads()).toBe(2)
  expect(listReads()).toBe(2)
  expect(said).toEqual([])
  expect(panelHeading().textContent).toBe('Pages for “Unit 1”')
  expect(within(panel()).queryByRole('progressbar')).toBeNull()
  expect(queryButton(en.imports.pages.stop)).toBeNull()
  expect(startButton().disabled).toBe(false)
})

test('[web-import/R9-S2] no read is sent while the tab is hidden', async () => {
  let hidden = false
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  backend()
  await openViewer()

  hidden = true
  fireEvent(document, new Event('visibilitychange'))
  await wait(30_000)

  expect(draftReads()).toBe(1)

  hidden = false
  fireEvent(document, new Event('visibilitychange'))
  await settle()
  expect(draftReads()).toBe(2)
})

test.each([
  ['leaving the page', '/teacher/imports'],
  ['another import in the mounted page', '/teacher/imports/i2'],
])(
  '[web-import/R9-S2] after %s no read follows and the late answer changes nothing',
  async (_, address) => {
    const late = held()
    backend({
      lists: [() => draftList([summary('d1')], [1, 2, 3]), () => draftList()],
      reads: { d1: [() => late.promise] },
    })
    await openViewer()

    await goTo(address)
    const lists = listReads()
    await answer(late, () => allDone())
    await wait(30_000)

    expect(draftReads()).toBe(1)
    expect(listReads()).toBe(lists)
    expect(queryPanelHeading()).toBeNull()
  },
)

test('[web-import/R9-S2] a 404 with the import gone says the file is not available', async () => {
  backend({
    reads: { d1: [() => problem(404)] },
    imports: [() => json(detail(4)), () => problem(404)],
  })
  window.history.pushState({}, '', '/teacher/imports/i1')
  render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )
  await settle()
  await settle()

  expect(screen.getByText(en.imports.viewer.notAvailable)).toBeTruthy()
  await wait(30_000)
  expect(draftReads()).toBe(1)
})

test.each([
  ['goes to "Add pages to a lesson"', [] as number[], 'panel', 'button'],
  [
    'goes to the page area when that is disabled',
    [1, 2, 3, 4],
    'panel',
    'area',
  ],
  ['moved elsewhere stays', [] as number[], 'pager', 'pager'],
] as const)(
  '[web-import/R9-S2] a 404 closes the panel, reads the list, and focus %s',
  async (_, drafted, from, to) => {
    const late = held()
    backend({
      lists: [
        () => draftList([summary('d1')], [1, 2, 3]),
        () => draftList([summary('d0', 'done')], [...drafted]),
      ],
      reads: { d1: [midway, () => late.promise] },
    })
    await openViewer()
    const next = () => button(en.adminTeachers.pager.next)
    await wait(3000)
    if (from === 'panel') panelHeading().focus()
    else next().focus()

    await answer(late, () => problem(404))

    expect(calls(/teacher\/imports\/i1$/)).toHaveLength(2)
    expect(listReads()).toBe(2)
    expect(queryPanelHeading()).toBeNull()
    const target = { button: startButton, area, pager: next }[to]()
    expect(document.activeElement).toBe(target)
    await wait(30_000)
    expect(draftReads()).toBe(2)
  },
)

test('[web-import/R9-S2] a late read of a draft that is no longer shown changes nothing', async () => {
  const late = held()
  backend({
    lists: [() => draftList([summary('d0', 'done')], [1])],
    reads: { d0: [() => late.promise] },
  })
  await openViewer()
  press(startButton())
  fireEvent.click(screen.getByRole('checkbox', { name: 'Add page 2' }))
  press(button(en.imports.pages.choose))
  await settle()
  press(button(en.imports.pages.submit))
  await settle()
  expect(rowTexts()).toEqual([`Page 2${status.pending}`])

  await answer(late, () => read('done', page(1, 'done'))())

  expect(panelHeading().textContent).toBe(heading)
  expect(rowTexts()).toEqual([`Page 2${status.pending}`])
})

// The draft ends, the list read for its marks is held, and another page is then started.
async function startOverHeldList(
  late: ReturnType<typeof held>,
  extra: Pick<Backend, 'start'> & { after?: () => Response },
) {
  backend({
    lists: [
      () => draftList([summary('d1')], [1, 2, 3]),
      () => late.promise,
      extra.after ?? (() => draftList()),
    ],
    reads: { d1: [midway, allDone] },
    start: extra.start,
  })
  await openViewer()
  await wait(3000)
  press(startButton())
  fireEvent.click(screen.getByRole('checkbox', { name: 'Add page 4' }))
  press(button(en.imports.pages.choose))
  await settle()
  press(button(en.imports.pages.submit))
  await settle()
}

test('[web-import/R9-S2] a list read sent before a start does not drop the new draft', async () => {
  const late = held()
  await startOverHeldList(late, {})

  await answer(late, () => draftList([summary('d1', 'done')], [1, 2, 3]))

  expect(rowTexts()).toEqual([`Page 4${status.pending}`])
  expect(slot(4).textContent).toBe(status.pending)
})

test('[web-import/R9-S2] an older list read does not overwrite a newer one', async () => {
  const late = held()
  await startOverHeldList(late, {
    start: () => problem(500),
    after: () => draftList([summary('d1', 'done')], [1, 2, 3, 4]),
  })
  expect(slot(4).textContent).toBe(status.done)

  await answer(late, () => draftList([summary('d1', 'done')], [1, 2, 3]))

  expect(slot(4).textContent).toBe(status.done)
})

test.each([
  [
    'the running one, not the newer done one',
    [summary('d2', 'done'), summary('d1')],
    'd1',
  ],
  [
    'the newest of the ended ones',
    [summary('d2', 'done'), summary('d1', 'failed')],
    'd2',
  ],
])('[web-import/R9-S3] a reload shows %s', async (_, drafts, shown) => {
  backend({
    lists: [() => draftList(drafts, [1])],
    reads: { d1: [midway], d2: [allDone] },
  })

  await openViewer()

  expect(calls(/\/drafts\/[^/]+$/).map(([url]) => url)).toEqual([
    `/api/teacher/imports/i1/drafts/${shown}`,
  ])
  expect(panelHeading().textContent).toBe(
    shown === 'd1' ? heading : 'Pages for “Unit 1”',
  )
  expect(liveStatus().textContent).toBe('')
})

test('[web-import/R9-S3] a stopped draft with a running page is followed until it ends', async () => {
  const first = held()
  const stopped = read(
    'cancelled',
    page(1, 'done'),
    page(2, 'running'),
    page(3, 'pending'),
  )
  backend({
    pages: 3,
    lists: [() => draftList([summary('d1', 'cancelled')], [1, 2])],
    reads: {
      d1: [
        () => first.promise,
        read('cancelled', page(1, 'done'), page(2, 'done'), page(3, 'pending')),
      ],
    },
  })
  await openViewer()

  expect(queryPanelHeading()).toBeNull()
  expect(startButton().disabled).toBe(true)
  expect(startButton().getAttribute('aria-describedby')).toBeNull()

  await answer(first, () => stopped())

  expect(startButton().disabled).toBe(true)
  expect(description(startButton())).toBe('Page 2 is still being read.')
  expect(liveStatus().textContent).toBe('')

  await wait(3000)

  expect(draftReads()).toBe(2)
  expect(startButton().disabled).toBe(false)
  await wait(30_000)
  expect(draftReads()).toBe(2)
})

test('[web-import/R9-S3] with no draft there is no panel and no course or lesson read', async () => {
  backend({ lists: [() => draftList()] })

  await openViewer()

  expect(queryPanelHeading()).toBeNull()
  expect(draftReads()).toBe(0)
  expect(calls(/teacher\/courses/)).toHaveLength(0)
})

const lessonLink = () =>
  within(panel()).queryByRole<HTMLAnchorElement>('link', {
    name: en.imports.region.openLesson,
  })
const convertLinks = () =>
  within(panel())
    .queryAllByRole('link', { name: /^Convert by region/ })
    .map((link) => link.getAttribute('aria-label'))

// What an ended draft with an added page and its image item leads to.
function expectResultOfPage1() {
  expect(lessonLink()?.getAttribute('href')).toBe(
    '/teacher/courses/c1/lessons/l1',
  )
  expect(panel().textContent).toContain(
    'Check the new items and their answers, then show the pages to students. You can rename the pages before you show them.',
  )
  expect(convertLinks()).toEqual(['Convert by region: page 1'])
}

const stoppedRead = (second: string) =>
  read(
    'cancelled',
    page(1, 'done', { images: 1 }),
    page(2, second),
    page(3, 'pending'),
  )

test('[web-import/R9-S4] stopping', async () => {
  const stale = held()
  const removal = held()
  const running = read(
    'running',
    page(1, 'done', { images: 1 }),
    page(2, 'running'),
    page(3, 'pending'),
  )
  backend({
    pages: 3,
    lists: [
      () => draftList([summary('d1')], [1, 2, 3]),
      () => draftList([summary('d1', 'cancelled')], [1, 2]),
    ],
    reads: {
      d1: [
        running,
        () => stale.promise,
        () => problem(500),
        stoppedRead('running'),
        stoppedRead('done'),
      ],
    },
    stop: () => removal.promise,
  })
  await openViewer()
  await wait(3000)
  const said = listen()

  press(stopButton())
  press(button(en.imports.pages.stopping))

  expect(deletes()).toBe(1)
  expect(button(en.imports.pages.stopping).getAttribute('aria-disabled')).toBe(
    'true',
  )

  await answer(removal, () => new Response(null, { status: 204 }))

  // The read at once after the 204, which fails.
  expect(draftReads()).toBe(3)

  await answer(stale, () => running())

  expect(button(en.imports.pages.stopping)).toBeTruthy()

  await wait(3000)

  expect(document.activeElement).toBe(panelHeading())
  expect(statusTexts(within(panel()))).toEqual([
    'Stopped. Added pages stay in the lesson. Page 2 is still being read and may still be added.',
  ])
  expect(said).toEqual([])
  expect(rowTexts()[2]).toBe(`Page 3${status.notAdded}`)
  expect(marks(3)).toEqual([status.done, status.running, ''])
  expect(queryButton(en.imports.pages.stopping)).toBeNull()
  expect(queryButton(en.imports.pages.stop)).toBeNull()
  expect(within(panel()).queryByRole('link')).toBeNull()
  expect(queryButton('Close')).toBeNull()
  expect(startButton().disabled).toBe(true)
  expect(description(startButton())).toBe('Page 2 is still being read.')

  await wait(3000)

  expect(statusTexts(within(panel()))).toEqual([en.imports.pages.stopped])
  expectResultOfPage1()
  expect(queryButton(en.imports.pages.close)).toBeTruthy()
  expect(startButton().disabled).toBe(false)
  press(startButton())
  expect(screen.getByRole('checkbox', { name: 'Add page 3' })).toBeTruthy()
})

test('[web-import/R9-S4] a draft that ended before the stop shows its result', async () => {
  setWide(false)
  backend({
    pages: 3,
    reads: { d1: [midway, allDone] },
  })
  await openViewer()

  // Safari gives a clicked button no focus, and below 64rem nothing else does.
  fireEvent.click(stopButton())
  await settle()

  expect(document.activeElement).toBe(panelHeading())
  expect(panel().textContent).not.toContain(en.imports.pages.stopped)
  expect(statusTexts(within(panel()))[0]).toContain('Pages added: 3 of 3.')
  expect(statusTexts(within(panel()))[0]).toContain(
    'Items: 0, as images: 0, not saved: 0',
  )
  expect(rowTexts()[2]).toContain(status.done)
  expect(queryButton(en.imports.pages.stop)).toBeNull()
})

test('[web-import/R9-S4] focus the teacher moved during the stop stays', async () => {
  const removal = held()
  backend({
    reads: { d1: [midway, stoppedRead('running')] },
    stop: () => removal.promise,
  })
  await openViewer()
  press(stopButton())
  button(en.adminTeachers.pager.next).focus()

  await answer(removal, () => new Response(null, { status: 204 }))

  expect(panel().textContent).toContain(en.imports.pages.stopped)
  expect(document.activeElement).toBe(button(en.adminTeachers.pager.next))
})

test('[web-import/R9-S4] an answer while the stop runs changes nothing', async () => {
  const stale = held()
  backend({
    reads: { d1: [midway, () => stale.promise] },
    stop: () => new Promise<Response>(() => {}),
  })
  await openViewer()
  await wait(3000)
  press(stopButton())

  await answer(stale, () => stoppedRead('running')())

  expect(button(en.imports.pages.stopping)).toBeTruthy()
  expect(panel().textContent).not.toContain(en.imports.pages.stopped)
})

test('[web-import/R9-S5] a stop that fails', async () => {
  backend({ reads: { d1: [midway, allDone] }, stop: () => problem(500) })
  await openViewer()

  press(stopButton())
  await settle()

  expect(within(panel()).getByRole('alert').textContent).toBe(
    en.imports.pages.errors.stop,
  )
  expect(document.activeElement).toBe(stopButton())
  expect(stopButton().getAttribute('aria-disabled')).toBeNull()
  await wait(3000)
  expect(draftReads()).toBe(2)
  expect(rowTexts()[2]).toContain(status.done)
})

const failureCodes = [
  'LLM_UNAVAILABLE',
  'LLM_LIMIT_REACHED',
  'LLM_BUDGET_EXHAUSTED',
  'PAGE_UNREADABLE',
  'LESSON_FULL',
  'LIBRARY_FULL',
  'LLM_TIMEOUT',
  'LLM_TIMEOUT',
  'LLM_PROVIDER_ERROR',
  'LAYOUT_INVALID',
  'TEACHER_INACTIVE',
  'IMPORT_DRAFT_FAILED',
  'SOMETHING_NEW',
]

test.each([
  ['en', en],
  ['ru', ru],
] as const)(
  '[web-import/R9-S6] each failed page has its own text (%s)',
  async (language, texts) => {
    await i18next.changeLanguage(language)
    const own = texts.imports.pages.failure
    const region = texts.imports.region.errors
    const expected = [
      region.LLM_UNAVAILABLE,
      region.LLM_LIMIT_REACHED,
      region.LLM_BUDGET_EXHAUSTED,
      region.PAGE_UNREADABLE,
      own.LESSON_FULL,
      own.LIBRARY_FULL,
      own.LLM_TIMEOUT,
      own.LLM_TIMEOUT,
      own.LLM_PROVIDER_ERROR,
      own.LAYOUT_INVALID,
      own.TEACHER_INACTIVE,
      own.IMPORT_DRAFT_FAILED,
      own.IMPORT_DRAFT_FAILED,
    ]
    const count = failureCodes.length + 2
    const all = Array.from({ length: count }, (_, at) => at + 1)
    const withPart = count - 1
    backend({
      pages: count,
      lists: [() => draftList([summary('d1', 'done')], all)],
      reads: {
        d1: [
          read(
            'done',
            ...failureCodes.map((failureCode, at) =>
              page(at + 1, 'failed', { failureCode }),
            ),
            page(withPart, 'failed', {
              failureCode: 'LIBRARY_FULL',
              partId: 'p9',
              items: { saved: 2, asImage: 0, failed: 1 },
            }),
            page(count, 'done'),
          ),
        ],
      },
    })
    window.history.pushState({}, '', '/teacher/imports/i1')
    render(
      <BrowserRouter>
        <App />
      </BrowserRouter>,
    )
    await settle()
    await settle()
    const words = texts.imports.pages.status
    const counted = (items: number, images: number, failed: number) =>
      texts.imports.pages.counts
        .replace('{{items}}', String(items))
        .replace('{{images}}', String(images))
        .replace('{{failed}}', String(failed))
    const named = (n: number) =>
      texts.imports.viewer.page.replace('{{number, number}}', String(n))

    expect(rowTexts()).toEqual([
      ...expected.map((text, at) => `${named(at + 1)}${words.failed}${text}`),
      `${named(withPart)}${words.done}${counted(2, 0, 1)}${own.LIBRARY_FULL}`,
      `${named(count)}${words.done}${counted(0, 0, 0)}`,
    ])
    expect(within(panel()).queryByRole('alert')).toBeNull()
    expect(
      screen.getByRole('button', { name: named(1) }).closest('li')!.textContent,
    ).toBe('')
    expect(
      screen.getByRole('button', { name: named(withPart) }).closest('li')!
        .textContent,
    ).toBe(words.done)
  },
)

const early = read(
  'failed',
  page(1, 'done', { images: 1 }),
  page(2, 'failed', { failureCode: 'PAGE_UNREADABLE' }),
  page(3, 'failed', { failureCode: 'LLM_LIMIT_REACHED' }),
  page(4, 'failed', { failureCode: 'LLM_LIMIT_REACHED' }),
)
const running4 = read(
  'running',
  page(1, 'done', { images: 1 }),
  page(2, 'running'),
  page(3, 'pending'),
  page(4, 'pending'),
)

function expectStoppedEarly() {
  expect(within(panel()).getAllByRole('alert')).toHaveLength(1)
  expect(within(panel()).getByRole('alert').textContent).toBe(
    en.imports.region.errors.LLM_LIMIT_REACHED,
  )
  expect(rowTexts().slice(1)).toEqual([
    `Page 2${status.failed}${en.imports.region.errors.PAGE_UNREADABLE}`,
    `Page 3${status.notAdded}`,
    `Page 4${status.notAdded}`,
  ])
  expect(marks(4)).toEqual([status.done, '', '', ''])
  expect(liveStatus().textContent).toBe('')
  expectResultOfPage1()
}

test.each([
  ['focus does not move', 'pager'],
  ['focus on "Stop adding pages" goes to the heading', 'stop'],
])('[web-import/R9-S7] a draft that stopped early: %s', async (_, from) => {
  backend({
    lists: [
      () => draftList([summary('d1')], [1, 2, 3, 4]),
      () => draftList([summary('d1', 'failed')], [1]),
    ],
    reads: {
      d1: [
        read(
          'running',
          page(1, 'running'),
          page(2, 'pending'),
          page(3, 'pending'),
          page(4, 'pending'),
        ),
        running4,
        early,
      ],
    },
  })
  await openViewer()
  await wait(3000)
  expect(liveStatus().textContent).toBe('Pages processed: 1 of 4')
  const target = () =>
    from === 'stop' ? stopButton() : button(en.adminTeachers.pager.next)
  target().focus()

  await wait(3000)

  expectStoppedEarly()
  expect(document.activeElement).toBe(
    from === 'stop' ? panelHeading() : button(en.adminTeachers.pager.next),
  )
})

test('[web-import/R9-S7] a draft that had stopped early when the page was loaded', async () => {
  backend({
    lists: [() => draftList([summary('d1', 'failed')], [1])],
    reads: { d1: [early] },
  })

  await openViewer()

  expectStoppedEarly()
})

const gone = en.imports.pages.failure.LESSON_DELETED
const times = (text: string) => panel().textContent!.split(text).length - 1

test.each([
  ['the lesson is not listed', { lessons: () => json([]) }],
  ['the lesson list answers 404', { lessons: () => problem(404) }],
  [
    'the course is not listed',
    { courses: () => json({ items: [], total: 0 }) },
  ],
  [
    'a page failed LESSON_DELETED',
    {
      reads: {
        d1: [
          read(
            'done',
            page(1, 'done', { images: 1 }),
            page(2, 'failed', { failureCode: 'LESSON_DELETED' }),
          ),
        ],
      },
    },
  ],
])(
  '[web-import/R9-S8] with the lesson gone the panel says so: %s',
  async (_, over) => {
    backend({
      lists: [() => draftList([summary('d1', 'done')], [1])],
      reads: {
        d1: [read('done', page(1, 'done', { images: 1 }), page(2, 'done'))],
      },
      ...over,
    })

    await openViewer()

    expect(panelHeading().textContent).toBe(en.imports.pages.titleNoLesson)
    expect(
      within(panel()).getByText(gone, { selector: 'section > p' }),
    ).toBeTruthy()
    expect(within(panel()).queryByRole('link')).toBeNull()
    expect(rows()).toHaveLength(2)
    expect(queryButton(en.imports.pages.close)).toBeTruthy()
    // The end is still said, but no longer as a success.
    const banner = panel().querySelector('[role="status"] > div')!
    expect(banner.textContent).toContain('Pages added:')
    expect(banner.className).toContain('neutral')
  },
)

test('[web-import/R9-S8] with the lesson gone a stopped draft says nothing of the stop', async () => {
  backend({
    lessons: () => json([]),
    lists: [() => draftList([summary('d1', 'cancelled')], [1])],
    reads: {
      d1: [read('cancelled', page(1, 'done'), page(2, 'running'))],
    },
  })

  await openViewer()

  expect(panelHeading().textContent).toBe(en.imports.pages.titleNoLesson)
  expect(times(gone)).toBe(1)
  expect(times(en.imports.pages.stopped)).toBe(0)
  expect(times('is still being read')).toBe(0)
})

test('[web-import/R9-S8] a failed lesson read gives the same heading and no such line', async () => {
  backend({
    lessons: () => problem(500),
    lists: [() => draftList([summary('d1', 'done')], [1])],
    reads: { d1: [read('done', page(1, 'done', { images: 1 }))] },
  })

  await openViewer()

  expect(panelHeading().textContent).toBe(en.imports.pages.titleNoLesson)
  expect(times(gone)).toBe(0)
  expectResultOfPage1()
})

test('[web-import/R9-S8] a draft that ends failed with the lesson gone says it once', async () => {
  backend({
    reads: {
      d1: [
        midway,
        read(
          'failed',
          page(1, 'done'),
          page(2, 'failed', { failureCode: 'LESSON_DELETED' }),
        ),
      ],
    },
  })
  await openViewer()

  await wait(3000)

  expect(panelHeading().textContent).toBe(en.imports.pages.titleNoLesson)
  expect(within(panel()).getByRole('alert').textContent).toBe(gone)
  expect(times(gone)).toBe(1)
})

const before = (first: Element, second: Element) =>
  Boolean(
    first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  )
const rowList = () => panel().querySelector('ul')!
const pagesToggle = () => queryButton(en.imports.pages.rows)

test('[web-import/R9-S9] wide the panel is beside the page, its rows open', async () => {
  backend()

  await openViewer()

  expect(before(area(), panelHeading())).toBe(true)
  expect(pagesToggle()).toBeNull()
  expect(rowList().className).not.toContain('closed')
})

test('[web-import/R9-S9] narrow the panel is above the viewer, its rows behind a button', async () => {
  setWide(false)
  backend()

  await openViewer()

  expect(before(panelHeading(), area())).toBe(true)
  const toggle = pagesToggle()!
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(toggle.getAttribute('aria-controls')).toBe(rowList().id)
  expect(rowList().className).toContain('closed')

  fireEvent.click(toggle)

  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  expect(rowList().className).not.toContain('closed')
})

test.each([
  ['the heading', panelHeading],
  ['"Stop adding pages"', stopButton],
])('[web-import/R9-S9] crossing 64rem keeps focus on %s', async (_, target) => {
  backend()
  await openViewer()
  target().focus()

  act(() => setWide(false))

  expect(document.activeElement).toBe(target())
  button(en.adminTeachers.pager.next).focus()
  act(() => setWide(true))
  expect(document.activeElement).toBe(button(en.adminTeachers.pager.next))
})

test('[web-import/R3-S14] the current thumbnail is revealed again as the slots change size, not on a poll', async () => {
  // jsdom has no layout: the strip ends at 100 and every slot below it, so each reveal
  // scrolls further.
  const rect = (bottom: number) =>
    ({ top: 0, bottom, left: 0, right: 0 }) as DOMRect
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      if (this.querySelector(':scope > ul')) return rect(100)
      return rect(this.tagName === 'LI' ? 150 : 0)
    },
  )
  const marked = held()
  backend({
    pages: 3,
    lists: [() => marked.promise],
    reads: {
      d1: [
        midway,
        read('running', page(1, 'done'), page(2, 'done'), page(3, 'running')),
      ],
    },
  })
  await openViewer()
  const strip = screen.getByRole('list', {
    name: en.imports.viewer.thumbnails,
  }).parentElement!
  const reveals = () => strip.scrollTop / 50
  expect(reveals()).toBe(1)

  await answer(marked, () => draftList([summary('d1')], [1, 2, 3]))

  // The marks of the list, then the panel's own of the first draft read.
  const first = reveals()
  expect(first).toBeGreaterThan(1)

  await wait(3000)

  expect(slot(3).textContent).toBe(status.running)
  expect(reveals()).toBe(first)
})

test('[web-import/R3-S14] the current thumbnail is revealed again when the select mode starts and ends', async () => {
  const rect = (bottom: number) =>
    ({ top: 0, bottom, left: 0, right: 0 }) as DOMRect
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      if (this.querySelector(':scope > ul')) return rect(100)
      return rect(this.tagName === 'LI' ? 150 : 0)
    },
  )
  backend({ lists: [() => draftList()] })
  await openViewer()
  const strip = screen.getByRole('list', {
    name: en.imports.viewer.thumbnails,
  }).parentElement!
  const before = strip.scrollTop

  press(startButton())

  expect(strip.scrollTop).toBe(before + 50)

  press(button(en.imports.pages.cancel))

  expect(strip.scrollTop).toBe(before + 100)
})

test.each([
  ['wide', true],
  ['narrow', false],
])(
  '[web-import/R9-S9] %s, the region mode hides the panel and the draft is still followed',
  async (_, isWide) => {
    setWide(isWide)
    backend({
      pages: 3,
      lists: [
        () => draftList([summary('d1')], [1, 2, 3]),
        () => draftList([summary('d1', 'done')], [1, 2, 3]),
      ],
      reads: {
        d1: [
          read(
            'running',
            page(1, 'running'),
            page(2, 'pending'),
            page(3, 'pending'),
          ),
          midway,
          allDone,
        ],
      },
    })
    await openViewer()
    fireEvent.load(screen.getByRole('img'))
    fireEvent.click(button(en.imports.region.start))
    await settle()
    const said = listen()

    expect(queryPanelHeading()).toBeNull()

    // The image form.
    const surface = screen.getByRole('application')
    vi.spyOn(surface, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 1000,
      height: 2000,
    } as DOMRect)
    fireEvent.click(surface, { clientX: 100, clientY: 200 })
    fireEvent.click(surface, { clientX: 500, clientY: 600 })
    fireEvent.click(button(en.imports.region.image.asImage))
    await settle()
    await wait(3000)

    expect(queryPanelHeading()).toBeNull()
    expect(draftReads()).toBe(2)
    expect(said).not.toContain('Pages processed: 1 of 3')

    // An open draft.
    fireEvent.click(button(en.imports.region.cancel))
    fireEvent.click(button(en.imports.region.get))
    await settle()
    expect(queryButton(en.imports.region.done)).toBeNull()
    expect(screen.queryByRole('heading', { name: heading })).toBeNull()
    expect(queryButton(en.imports.pages.stop)).toBeNull()
    const announced = liveStatus().textContent
    await wait(3000)

    expect(draftReads()).toBe(3)
    expect(liveStatus().textContent).toBe(announced)

    press(button(en.items.editor.discard))
    const confirm = screen.queryByRole('button', {
      name: en.items.discard.confirm,
    })
    if (confirm) fireEvent.click(confirm)
    await settle()
    fireEvent.click(button(en.imports.region.done))
    await settle()

    expect(
      screen.getByRole('heading', { name: 'Pages for “Unit 1”' }),
    ).toBeTruthy()
    expect(rowTexts()[2]).toContain(status.done)
  },
)
