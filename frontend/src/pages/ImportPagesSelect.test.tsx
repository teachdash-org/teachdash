import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import i18next from 'i18next'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import '../i18n'
import en from '../i18n/en.json'
import { waitForFocus } from '../test-focus'
import { statusTexts } from '../test-status'
import { setWide } from '../test-viewport'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  HTMLElement.prototype.scrollIntoView = vi.fn()
  HTMLElement.prototype.setPointerCapture = vi.fn()
})

afterEach(async () => {
  cleanup()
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
  targetLanguage: null,
}

function detail(count: number, over: Record<string, unknown> = {}) {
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
    ...over,
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const failure = () => json({ status: 500, code: 'X' }, 500)

function held() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

type Answer = Response | Promise<Response>

const draftList = (
  draftedPages: number[] = [],
  status?: 'running' | 'cancelled',
) =>
  json({
    drafts: status
      ? [
          {
            draftId: 'd1',
            courseId: 'c1',
            lessonId: 'l1',
            status,
            createdAt: '2026-03-01T11:00:00Z',
          },
        ]
      : [],
    draftedPages,
  })

function backend({
  pages = 4,
  read = () => json(detail(pages)),
  drafts = () => draftList(),
}: {
  pages?: number
  read?: () => Answer
  drafts?: () => Answer
} = {}) {
  fetchMock.mockImplementation((url: string) => {
    const path = url.replace('/api/', '').split('?')[0]
    if (path === 'me') return Promise.resolve(json(teacher))
    if (path === 'teacher/imports/extractors') {
      return Promise.resolve(json({ types: ['theory'] }))
    }
    if (path === 'teacher/courses') {
      return Promise.resolve(json({ items: [course], total: 1 }))
    }
    if (path.endsWith('/lessons')) return Promise.resolve(json([]))
    if (path.endsWith('/extract')) {
      return Promise.resolve(
        json({
          type: 'theory',
          payload: { text: 'A river.' },
          answerSource: null,
        }),
      )
    }
    if (path.endsWith('/drafts')) return Promise.resolve(drafts())
    // The read of one draft never answers.
    if (path.includes('/drafts/')) return new Promise<Response>(() => {})
    if (/^teacher\/imports\/[^/]+$/.test(path)) return Promise.resolve(read())
    return Promise.resolve(json({ status: 404, code: 'X' }, 404))
  })
}

const draftRequests = () =>
  fetchMock.mock.calls.filter((call) => String(call[0]).includes('/drafts'))

function open() {
  window.history.pushState({}, '', '/teacher/imports/i1')
  return render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )
}

const settle = () => act(() => new Promise((done) => setTimeout(done, 0)))

async function openReady() {
  const view = open()
  await screen.findByRole('img', { name: /^Page \d+ of \d+$/ })
  await settle()
  return view
}

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name })
const queryButton = (name: string) => screen.queryByRole('button', { name })
const pagesButton = () => button(en.imports.pages.start)
const selectExercise = () => button(en.imports.region.start)
const choose = () => button(en.imports.pages.choose)
const cancel = () => button(en.imports.pages.cancel)
const thumbnail = (n: number) => button(`Page ${n}`)
const checkboxName = (n: number) =>
  en.imports.pages.check.replace('{{n}}', String(n))
const checkbox = (n: number) =>
  screen.getByRole<HTMLInputElement>('checkbox', { name: checkboxName(n) })
const checkboxes = () => screen.queryAllByRole<HTMLInputElement>('checkbox')
const checkboxNames = () =>
  checkboxes().map((box) => box.getAttribute('aria-label'))
const ticked = () => checkboxes().filter((box) => box.checked)
const selected = (n: number) =>
  screen.queryByText(
    en.imports.pages.selected.replace('{{selected}}', String(n)),
  )
const slot = (n: number) => thumbnail(n).closest('li')!
const image = () =>
  screen.getByRole<HTMLImageElement>('img', { name: /^Page \d+ of \d+$/ })
const area = () => image().closest<HTMLElement>('[role="group"]')!
const description = (element: Element) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ')
    .trim()
const press = (element: HTMLElement) => {
  element.focus()
  fireEvent.click(element)
}

test('[web-import/R8-S1] the select mode marks the pages', async () => {
  setWide(true)
  backend({ drafts: () => draftList([2]) })
  await openReady()

  press(pagesButton())

  expect(queryButton(en.imports.region.start)).toBeNull()
  expect(queryButton(en.imports.pages.start)).toBeNull()
  expect(document.activeElement).toBe(choose())
  expect(checkboxNames()).toEqual([1, 3, 4].map(checkboxName))
  expect(slot(2).textContent).toContain(en.imports.pages.status.done)
  expect(slot(2).querySelector('input')).toBeNull()
  for (const n of [1, 3, 4]) {
    expect(slot(n).textContent).not.toContain(en.imports.pages.status.done)
  }
  expect(selected(0)).toBeTruthy()

  // A thumbnail press changes the page and ticks nothing.
  fireEvent.click(thumbnail(3))
  expect(image().getAttribute('alt')).toBe('Page 3 of 4')
  expect(ticked()).toHaveLength(0)
  expect(selected(0)).toBeTruthy()

  fireEvent.click(checkbox(1))
  fireEvent.click(checkbox(3))
  expect(ticked()).toEqual([checkbox(1), checkbox(3)])
  expect(selected(2)).toBeTruthy()

  // Left and Right change the page as in the viewer.
  fireEvent.keyDown(choose(), { key: 'ArrowRight' })
  expect(image().getAttribute('alt')).toBe('Page 4 of 4')
  fireEvent.keyDown(checkbox(4), { key: 'ArrowLeft' })
  expect(image().getAttribute('alt')).toBe('Page 3 of 4')
  expect(ticked()).toEqual([checkbox(1), checkbox(3)])

  press(cancel())

  expect(selectExercise()).toBeTruthy()
  expect(queryButton(en.imports.pages.choose)).toBeNull()
  expect(checkboxes()).toHaveLength(0)
  expect(document.activeElement).toBe(pagesButton())

  press(pagesButton())

  expect(checkboxes()).toHaveLength(3)
  expect(ticked()).toHaveLength(0)
  expect(selected(0)).toBeTruthy()
})

test('[web-import/R8-S2] select all, the limit of 40 and nothing selected', async () => {
  setWide(true)
  backend({ pages: 45, drafts: () => draftList([1]) })
  await openReady()
  press(pagesButton())
  expect(screen.queryByText(en.imports.pages.none)).toBeNull()

  press(choose())

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(description(choose())).toBe(en.imports.pages.none)
  expect(statusTexts()).toContain(en.imports.pages.none)

  press(button(en.imports.pages.selectAll))

  const from2to41 = Array.from({ length: 40 }, (_, at) => checkboxName(at + 2))
  expect(ticked().map((box) => box.getAttribute('aria-label'))).toEqual(
    from2to41,
  )
  for (const box of checkboxes()) expect(box.disabled).toBe(!box.checked)
  expect(selected(40)).toBeTruthy()
  expect(screen.getByText(en.imports.pages.limit)).toBeTruthy()
  expect(screen.queryByText(en.imports.pages.none)).toBeNull()
  expect(statusTexts()).not.toContain(en.imports.pages.none)
  expect(choose().getAttribute('aria-describedby')).toBeNull()

  press(button(en.imports.pages.clear))

  expect(ticked()).toHaveLength(0)
  expect(checkboxes().filter((box) => box.disabled)).toHaveLength(0)
  expect(screen.queryByText(en.imports.pages.limit)).toBeNull()
  expect(button(en.imports.pages.selectAll)).toBeTruthy()
})

test('[web-import/R8-S3] a processing import has no button and reads no drafts', async () => {
  backend({
    read: () =>
      json(detail(0, { status: 'processing', pageCount: null, pages: [] })),
  })
  open()
  await screen.findByText(en.imports.viewer.processing)
  await settle()

  expect(queryButton(en.imports.pages.start)).toBeNull()
  expect(draftRequests()).toHaveLength(0)
})

test('[web-import/R8-S3] the button is disabled while the drafts list is read', async () => {
  const list = held()
  backend({ drafts: () => list.promise })
  await openReady()

  expect(pagesButton().disabled).toBe(true)
  expect(pagesButton().getAttribute('aria-describedby')).toBeNull()
  expect(selectExercise().disabled).toBe(false)

  await act(async () => list.resolve(draftList()))

  expect(pagesButton().disabled).toBe(false)
})

// Opens the viewer with a failing list and presses its "Try again"; the retry answers when
// the returned function is called.
async function retryFailedList() {
  const answer = held()
  let reads = 0
  backend({ drafts: () => (reads++ === 0 ? failure() : answer.promise) })
  await openReady()

  const alert = screen.getByRole('alert')
  expect(alert.textContent).toContain(en.imports.pages.loadFailed)
  expect(pagesButton().disabled).toBe(true)
  expect(pagesButton().getAttribute('aria-describedby')).toBeNull()
  expect(selectExercise().disabled).toBe(false)

  press(button(en.ui.tryAgain))
  return (response: Response) => act(async () => answer.resolve(response))
}

test('[web-import/R8-S3] the retry of a failed list enables the button and focuses it', async () => {
  const answer = await retryFailedList()

  await answer(draftList())

  expect(screen.queryByRole('alert')).toBeNull()
  expect(pagesButton().disabled).toBe(false)
  await waitForFocus(pagesButton)
})

test('[web-import/R8-S3] focus goes to the page area when the button stays disabled', async () => {
  const answer = await retryFailedList()

  await answer(draftList([1, 2, 3, 4]))

  expect(pagesButton().disabled).toBe(true)
  await waitForFocus(area)
})

test('[web-import/R8-S3] focus the teacher moved during the retry stays', async () => {
  const answer = await retryFailedList()
  selectExercise().focus()

  await answer(draftList())

  await waitFor(() => expect(pagesButton().disabled).toBe(false))
  expect(document.activeElement).toBe(selectExercise())
})

test.each([
  [
    'every page drafted',
    () => draftList([1, 2, 3, 4]),
    en.imports.pages.allAdded,
  ],
  [
    'every page drafted and a draft running',
    () => draftList([1, 2, 3, 4], 'running'),
    en.imports.pages.running,
  ],
  [
    'pages left and a draft running',
    () => draftList([1], 'running'),
    en.imports.pages.running,
  ],
  ['a stopped draft not read yet', () => draftList([1], 'cancelled'), ''],
])(
  '[web-import/R8-S3] with %s the button is disabled with its reason',
  async (_, drafts, reason) => {
    backend({ drafts })
    await openReady()

    expect(pagesButton().disabled).toBe(true)
    expect(description(pagesButton())).toBe(reason)
  },
)

test('[web-import/R8-S3] the region mode, its image form and an open draft have no button', async () => {
  setWide(true)
  backend()
  await openReady()
  fireEvent.load(image())
  expect(pagesButton().disabled).toBe(false)

  fireEvent.click(selectExercise())
  await screen.findByRole('combobox', { name: en.imports.region.course })
  expect(queryButton(en.imports.pages.start)).toBeNull()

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
  await screen.findByRole('button', { name: en.imports.region.image.save })
  expect(queryButton(en.imports.pages.start)).toBeNull()

  fireEvent.click(button(en.imports.region.cancel))
  fireEvent.click(button(en.imports.region.get))
  await waitFor(() => expect(queryButton(en.imports.region.done)).toBeNull())
  expect(queryButton(en.imports.pages.start)).toBeNull()
})
