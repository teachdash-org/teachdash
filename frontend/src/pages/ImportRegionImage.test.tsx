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
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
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
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.cookie = 'XSRF-TOKEN=; max-age=0'
  localStorage.clear()
  sessionStorage.clear()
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
  instructionLanguage: 'ru',
  targetLanguage,
})
const english = course('c1', 'English B1', 'en')
const german = course('c2', 'German A2', 'de')

const entry = (id: string, title: string) => ({ id, title, position: 1 })
const L1 = entry('l1', 'Lesson one')
const L2 = entry('l2', 'Lesson two')
const P1 = entry('p1', 'Part one')
const P2 = entry('p2', 'Part two')
const P3 = entry('p3', 'Part three')

const detail = {
  id: 'i1',
  status: 'ready',
  pageCount: 3,
  pages: [1, 2, 3].map((n) => ({ n, width: 1000, height: 2000 })),
  createdAt: '2026-03-01T10:00:00Z',
  expiresAt: '2026-03-31T10:00:00Z',
}

const MEDIA = '6a1f0c52-0d5b-4a4e-9d0a-1f6f0c1f2b3a'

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
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

type Answer = Response | Promise<Response>

type Backend = {
  types?: string[] | Promise<Response>
  courses?: unknown[]
  extract?: () => Answer
  lessons?: (courseId: string) => Answer
  parts?: (lessonId: string) => Answer
  items?: () => Answer
  crop?: () => Answer
  create?: () => Answer
  page?: () => Answer
}

const cropped = () => json({ id: MEDIA, kind: 'IMAGE' }, 201)
const created = () =>
  json({ id: 'i9', type: 'image', position: 1, payload: {} }, 201)

function backend({
  types = ['theory', 'gap-fill'],
  courses = [english, german],
  extract,
  lessons = () => json([L1]),
  parts = () => json([P1]),
  items = () => json([]),
  crop = cropped,
  create = created,
  page = () => json(detail),
}: Backend = {}) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const path = url.replace('/api/', '').split('?')[0]
    if (path === 'me') return Promise.resolve(json(teacher))
    if (/^teacher\/imports\/[^/]+\/drafts$/.test(path)) {
      return Promise.resolve(json({ drafts: [], draftedPages: [] }))
    }
    if (path === 'csrf') return Promise.resolve(json({}))
    if (path === 'teacher/imports/extractors') {
      return Array.isArray(types)
        ? Promise.resolve(json({ types }))
        : Promise.resolve(types)
    }
    if (path === 'teacher/courses') {
      return Promise.resolve(json({ items: courses, total: courses.length }))
    }
    if (path.endsWith('/extract')) {
      return Promise.resolve(
        extract?.() ??
          json({
            type: 'theory',
            payload: { text: 'A river.' },
            answerSource: null,
          }),
      )
    }
    if (path.endsWith('/crop')) return Promise.resolve(crop())
    if (path.endsWith('/items')) {
      return Promise.resolve(init?.method === 'POST' ? create() : items())
    }
    const partList = /^teacher\/courses\/[^/]+\/lessons\/([^/]+)\/parts$/.exec(
      path,
    )
    if (partList) return Promise.resolve(parts(partList[1]))
    const lessonList = /^teacher\/courses\/([^/]+)\/lessons$/.exec(path)
    if (lessonList) return Promise.resolve(lessons(lessonList[1]))
    if (/^teacher\/imports\/[^/]+$/.test(path)) return Promise.resolve(page())
    return Promise.resolve(problem(404))
  })
}

const calls = (pattern: RegExp, method = 'GET') =>
  fetchMock.mock.calls.filter(
    ([url, init]) =>
      pattern.test(String(url).split('?')[0]) &&
      ((init as RequestInit | undefined)?.method ?? 'GET') === method,
  )
const itemReads = () => calls(/\/items$/)
const crops = () => calls(/\/crop$/, 'POST')
const creations = () => calls(/\/items$/, 'POST')
const extracts = () => calls(/\/extract$/, 'POST')
const nothingSaved = () => {
  expect(itemReads()).toHaveLength(0)
  expect(crops()).toHaveLength(0)
  expect(creations()).toHaveLength(0)
}
const bodyOf = (call: unknown[]) =>
  JSON.parse(String((call[1] as RequestInit).body))

const surface = () => screen.getByRole('application')
const button = (name: string | RegExp) =>
  screen.getByRole<HTMLButtonElement>('button', { name })
const queryButton = (name: string | RegExp) =>
  screen.queryByRole<HTMLButtonElement>('button', { name })
const asImage = () => button(en.imports.region.image.asImage)
const queryAsImage = () => queryButton(en.imports.region.image.asImage)
const saveImage = () => button(en.imports.region.image.save)
const cancel = () => button(en.imports.region.cancel)
const combo = (name: string) =>
  screen.getByRole<HTMLSelectElement>('combobox', { name })
const queryCombo = (name: string) => screen.queryByRole('combobox', { name })
const courseSelect = () => combo(en.imports.region.course)
const lessonSelect = () => combo(en.items.moveTo.lesson)
const partSelect = () => combo(en.items.moveTo.part)
const captionField = () =>
  screen.getByRole<HTMLTextAreaElement>('textbox', {
    name: en.items.image.caption,
  })
const queryCaption = () =>
  screen.queryByRole('textbox', { name: en.items.image.caption })
const chosen = (select: HTMLSelectElement) =>
  select.selectedOptions[0]?.textContent
const choose = (select: HTMLSelectElement, value: string) =>
  fireEvent.change(select, { target: { value } })
const type = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } })
const dialog = () => screen.queryByRole('dialog')
const openItem = () =>
  screen.queryByRole('link', { name: en.imports.region.open })
const settle = () => act(() => new Promise((done) => setTimeout(done, 0)))

async function press(element: HTMLElement) {
  await act(async () => {
    fireEvent.click(element)
  })
  await settle()
  await settle()
}

const PATH = '/teacher/imports/i1'

async function open(path = PATH) {
  window.history.pushState({}, '', path)
  render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )
  fireEvent.load(await screen.findByRole('img'))
}

// Draws the surface one CSS pixel to a page pixel and marks a region on it.
function mark(left = 100, top = 200, right = 500, bottom = 600) {
  vi.spyOn(surface(), 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 1000,
    height: 2000,
  } as DOMRect)
  fireEvent.click(surface(), { clientX: left, clientY: top })
  fireEvent.click(surface(), { clientX: right, clientY: bottom })
}

async function startMode() {
  fireEvent.click(button(en.imports.region.start))
  await settle()
  await settle()
}

// The open form of "Save as image" with a region and its lists read.
async function openForm() {
  if (queryButton(en.imports.region.start)) await startMode()
  mark()
  await press(asImage())
}

async function fill(courseId = 'c1', caption = '') {
  choose(courseSelect(), courseId)
  await settle()
  await settle()
  if (caption) type(captionField(), caption)
}

async function form(courseId = 'c1', caption = '') {
  await openForm()
  await fill(courseId, caption)
}

describe('saving a region as an image', () => {
  test('[web-import/R11-S1] "Save as image" opens the form', async () => {
    backend({
      lessons: (id) =>
        json(id === 'c1' ? [L1, L2] : [entry('l9', 'Lektion eins')]),
      parts: (lessonId) =>
        json(lessonId === 'l9' ? [entry('p9', 'Aufwärmen')] : [P1, P2, P3]),
    })
    await open(`${PATH}?courseId=c1&lessonId=l2&partId=p2`)
    await startMode()

    expect(asImage().className).toContain('secondary')
    expect(asImage().parentElement).toBe(
      button(en.imports.region.get).parentElement,
    )
    await press(asImage())
    expect(screen.getByText(en.imports.region.needRegion)).toBeTruthy()
    expect(document.activeElement).toBe(surface())
    expect(queryCaption()).toBeNull()

    mark(100, 200, 131, 240)
    await press(asImage())
    expect(screen.getByText(en.imports.region.tooSmall)).toBeTruthy()
    expect(document.activeElement).toBe(surface())
    expect(queryCaption()).toBeNull()

    mark()
    await press(asImage())
    expect(document.activeElement).toBe(courseSelect())
    expect(courseSelect().value).toBe('c1')
    expect(chosen(lessonSelect())).toBe('Lesson two')
    expect(chosen(partSelect())).toBe('Part two')
    expect(captionField().rows).toBe(3)
    expect(saveImage()).toBeTruthy()
    expect(cancel()).toBeTruthy()
    expect(queryCombo(en.imports.region.type)).toBeNull()
    expect(queryButton(en.imports.region.get)).toBeNull()
    expect(queryAsImage()).toBeNull()
    expect(extracts()).toHaveLength(0)
    nothingSaved()

    type(captionField(), 'Page 14')
    await press(cancel())
    expect(dialog()).toBeNull()
    expect(combo(en.imports.region.type)).toBeTruthy()
    expect(button(en.imports.region.get)).toBeTruthy()
    expect(document.activeElement).toBe(asImage())
    await press(asImage())
    expect(captionField().value).toBe('')

    await fill('c2')
    expect(chosen(lessonSelect())).toBe('Lektion eins')
    expect(chosen(partSelect())).toBe('Aufwärmen')
  })

  test('[web-import/R11-S2] nothing is sent while a value is missing', async () => {
    backend({
      lessons: () => json([L1, L2]),
      parts: () => json([P1, P2]),
    })
    await open()
    await openForm()
    const lessonReads = calls(/\/lessons$/).length

    expect(lessonSelect().disabled).toBe(true)
    expect(partSelect().disabled).toBe(true)
    expect(screen.queryByText(en.ui.loading)).toBeNull()
    expect(screen.queryByRole('option', { name: en.ui.loading })).toBeNull()
    await press(saveImage())
    expect(screen.getByText(en.coursePicker.required)).toBeTruthy()
    expect(document.activeElement).toBe(courseSelect())
    expect(lessonReads).toBe(0)
    expect(calls(/\/(lessons|parts)$/)).toHaveLength(0)

    await fill('c1')
    await press(saveImage())
    expect(screen.queryByText(en.coursePicker.required)).toBeNull()
    expect(screen.getByText(en.items.moveTo.lessonRequired)).toBeTruthy()
    expect(document.activeElement).toBe(lessonSelect())

    choose(lessonSelect(), 'l1')
    await settle()
    choose(partSelect(), '')
    await press(saveImage())
    nothingSaved()
  })

  test('[web-import/R11-S2] a part that is not chosen is asked for', async () => {
    // The lesson's parts cannot be read, so no part is chosen.
    let parts: unknown[] = []
    backend({ parts: () => json(parts) })
    await open()
    await form()
    parts = [P1]
    await press(button(en.imports.region.checkAgain))
    choose(partSelect(), '')
    await press(saveImage())

    expect(screen.getByText(en.items.moveTo.partRequired)).toBeTruthy()
    expect(document.activeElement).toBe(partSelect())
    nothingSaved()
  })

  test('[web-import/R11-S2] a caption of 1001 characters is refused, 1000 is sent', async () => {
    backend()
    await open()
    await form('c1', 'a'.repeat(1001))
    await press(saveImage())

    const message = en.items.image.errors.caption.TOO_LONG.replace(
      '{{max}}',
      '1000',
    )
    expect(screen.getByText(message)).toBeTruthy()
    expect(document.activeElement).toBe(captionField())
    nothingSaved()

    type(captionField(), 'a'.repeat(1000))
    expect(screen.queryByText(message)).toBeNull()
    await press(saveImage())
    expect(creations()).toHaveLength(1)
  })

  test.each([
    ['a caption', 'Page 14, task 2', { caption: 'Page 14, task 2' }],
    ['a blank caption', '   ', {}],
  ])(
    '[web-import/R11-S3] the three requests of one save with %s',
    async (_name, caption, extra) => {
      const log = vi.spyOn(console, 'log')
      const logged = [
        log,
        vi.spyOn(console, 'error'),
        vi.spyOn(console, 'warn'),
        vi.spyOn(console, 'info'),
      ]
      const stored = vi.spyOn(Storage.prototype, 'setItem')
      document.cookie = 'XSRF-TOKEN=t0ken'
      backend()
      await open(`${PATH}?n=2`)
      await form('c1', caption)
      const before = fetchMock.mock.calls.length

      await act(async () => {
        fireEvent.click(saveImage())
        fireEvent.click(saveImage())
      })
      await settle()
      await settle()

      const sent = fetchMock.mock.calls.slice(before)
      expect(
        sent.map(([url, init]) => [
          (init as RequestInit | undefined)?.method ?? 'GET',
          url,
        ]),
      ).toEqual([
        ['GET', '/api/teacher/courses/c1/lessons/l1/parts/p1/items'],
        ['POST', '/api/teacher/imports/i1/pages/2/crop'],
        ['POST', '/api/teacher/courses/c1/lessons/l1/parts/p1/items'],
      ])
      expect((sent[1][1] as RequestInit).headers).toMatchObject({
        'X-XSRF-TOKEN': 't0ken',
      })
      expect(bodyOf(sent[1])).toEqual({
        rect: { x: 0.1, y: 0.1, width: 0.4, height: 0.2 },
      })
      expect(bodyOf(sent[2])).toEqual({
        type: 'image',
        payload: { mediaId: MEDIA, ...extra },
      })
      for (const spy of logged) expect(spy).not.toHaveBeenCalled()
      expect(stored).not.toHaveBeenCalled()
    },
  )

  test('[web-import/R11-S4] after the image is saved', async () => {
    backend({ lessons: () => json([L1, L2]) })
    await open()
    await form('c1')
    choose(lessonSelect(), 'l1')
    await settle()
    type(captionField(), 'Page 14')
    await press(saveImage())

    expect(statusTexts().join()).toContain(en.imports.region.image.saved)
    expect(openItem()!.getAttribute('href')).toBe(
      '/teacher/courses/c1/lessons/l1?item=i9',
    )
    expect(queryCaption()).toBeNull()
    expect(document.querySelector('svg rect')).toBeNull()
    expect(button(en.imports.region.done)).toBeTruthy()
    expect(combo(en.imports.region.type)).toBeTruthy()
    expect(courseSelect().value).toBe('c1')
    await waitForFocus(surface)

    mark()
    expect(screen.queryByText(en.imports.region.image.saved)).toBeNull()
    await press(asImage())
    expect(chosen(lessonSelect())).toBe('Lesson one')
    expect(chosen(partSelect())).toBe('Part one')
    expect(captionField().value).toBe('')

    await press(cancel())
    choose(combo(en.imports.region.type), 'theory')
    await press(button(en.imports.region.get))
    expect(chosen(lessonSelect())).toBe('Lesson one')
    expect(chosen(partSelect())).toBe('Part one')

    await press(button(en.items.editor.discard))
    await press(button(en.items.discard.confirm))
    await press(asImage())
    await fill('c2')
    await fill('c1')
    expect(lessonSelect().value).toBe('')
  })

  test.each(['items', 'crop', 'create'] as const)(
    '[web-import/R11-S5] busy while the %s request runs',
    async (at) => {
      const answer = held()
      backend({ [at]: () => answer.promise })
      await open()
      await form('c1', 'Page 14')
      await press(saveImage())

      const busy = screen.getByRole<HTMLButtonElement>('button', {
        name: en.items.editor.saving,
      })
      expect(busy.disabled).toBe(true)
      // The idle label keeps its place, unseen, so the width stays.
      expect(within(busy).getByText(en.imports.region.image.save)).toBeTruthy()
      expect(courseSelect().disabled).toBe(true)
      expect(lessonSelect().disabled).toBe(true)
      expect(partSelect().disabled).toBe(true)
      expect(captionField().disabled).toBe(true)
      expect(cancel().disabled).toBe(true)
      expect(button(en.imports.region.done).disabled).toBe(true)

      await press(button('Page 2'))
      await press(button(en.adminTeachers.pager.next))
      expect(window.location.search).toBe('')
      expect(screen.queryByRole('application')).toBeNull()
      expect(document.querySelector('svg rect')).not.toBeNull()
      fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
      expect(captionField().value).toBe('Page 14')
      expect(button(en.imports.region.done)).toBeTruthy()
    },
  )

  test('[web-import/R11-S6] the region and the page change around the form', async () => {
    backend({ lessons: () => json([L1, L2]), parts: () => json([P1, P2]) })
    await open()
    await form('c1')
    choose(lessonSelect(), 'l2')
    await settle()
    choose(partSelect(), 'p1')
    type(captionField(), 'Page 14')

    await press(button('Page 2'))
    fireEvent.load(screen.getByRole('img', { name: 'Page 2 of 3' }))
    expect(chosen(lessonSelect())).toBe('Lesson two')
    expect(chosen(partSelect())).toBe('Part one')
    expect(captionField().value).toBe('Page 14')
    expect(document.querySelector('svg rect')).toBeNull()

    await press(saveImage())
    expect(screen.getByText(en.imports.region.needRegion)).toBeTruthy()
    expect(document.activeElement).toBe(surface())
    nothingSaved()

    fireEvent.keyDown(surface(), { key: 'Enter' })
    fireEvent.keyUp(surface(), { key: 'Enter' })
    expect(document.querySelector('svg rect')).not.toBeNull()
    fireEvent.keyDown(surface(), { key: 'ArrowRight' })
    fireEvent.keyDown(surface(), { key: 'Enter' })
    fireEvent.keyUp(surface(), { key: 'Enter' })
    expect(document.activeElement).toBe(surface())
    nothingSaved()

    fireEvent.keyDown(surface(), { key: 'Escape' })
    expect(document.querySelector('svg rect')).toBeNull()
    expect(captionField().value).toBe('Page 14')
    fireEvent.keyDown(surface(), { key: 'Escape' })
    await settle()
    expect(screen.queryByRole('application')).toBeNull()
    expect(queryCaption()).toBeNull()
    expect(dialog()).toBeNull()

    await openForm()
    expect(captionField().value).toBe('')
  })

  test('[web-import/R11-S7] with no type the image is still saved', async () => {
    backend({ types: [] })
    await open()
    await startMode()
    expect(screen.getByText(en.imports.region.noTypes)).toBeTruthy()
    expect(asImage().className).toContain('primary')

    mark()
    await press(asImage())
    await fill('c1')
    await press(saveImage())
    expect(creations()).toHaveLength(1)
    expect(statusTexts().join()).toContain(en.imports.region.image.saved)
    expect(extracts()).toHaveLength(0)
  })

  test.each([
    ['no courses', { courses: [] }],
    ['lists still loading', { types: held().promise }],
  ])(
    '[web-import/R11-S7] there is no "Save as image" with %s',
    async (_name, setup) => {
      backend(setup)
      await open()
      await startMode()
      expect(queryAsImage()).toBeNull()
    },
  )

  test('[web-import/R11-S7] "Save as image" waits for a draft request', async () => {
    backend({ extract: () => held().promise })
    await open()
    await startMode()
    mark()
    choose(combo(en.imports.region.type), 'theory')
    choose(courseSelect(), 'c1')
    expect(asImage().disabled).toBe(false)
    await press(button(en.imports.region.get))
    expect(asImage().disabled).toBe(true)
  })

  const ways: [string, boolean, () => void][] = [
    [
      '"Back to imports"',
      true,
      () =>
        fireEvent.click(
          screen.getByRole('link', { name: en.imports.backToList }),
        ),
    ],
    [
      'a rail link',
      true,
      () =>
        fireEvent.click(screen.getByRole('link', { name: en.rail.courses })),
    ],
    [
      'the phone back button',
      false,
      () =>
        fireEvent.click(
          document.querySelector<HTMLButtonElement>('button[data-frame-back]')!,
        ),
    ],
  ]
  const closes = () => {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  }

  test.each(ways)(
    '[web-import/R11-S8] a typed caption is asked about on %s',
    async (_name, wide, way) => {
      setWide(wide)
      backend()
      window.history.pushState({}, '', '/teacher/imports')
      await open()
      await form('c1', 'Page 14')

      way()
      await waitFor(() => expect(dialog()).not.toBeNull())
      expect(dialog()!.textContent).toContain(
        en.imports.region.image.discardImageBody,
      )
      await press(button(en.items.discard.cancel))
      expect(window.location.pathname).toBe(PATH)
      expect(captionField().value).toBe('Page 14')
      expect(closes()).toBe(true)

      await settle()
      way()
      await waitFor(() => expect(dialog()).not.toBeNull())
      await press(button(en.items.discard.confirm))
      await waitFor(() => expect(window.location.pathname).not.toBe(PATH))
    },
  )

  test('[web-import/R11-S8] "Done" drops the caption without a question', async () => {
    backend()
    await open()
    await form('c1', 'Page 14')
    await press(button(en.imports.region.done))

    expect(dialog()).toBeNull()
    expect(screen.queryByRole('application')).toBeNull()
    expect(closes()).toBe(false)
    await openForm()
    expect(captionField().value).toBe('')
  })

  test('[web-import/R11-S8] a blank caption is not asked about', async () => {
    setWide(true)
    backend()
    await open()
    await form('c1', '  ')

    expect(closes()).toBe(false)
    await press(screen.getByRole('link', { name: en.imports.backToList }))
    expect(dialog()).toBeNull()
    await waitFor(() => expect(window.location.pathname).not.toBe(PATH))
  })

  test('[web-import/R11-S8] a running save is asked about', async () => {
    setWide(true)
    backend({ create: () => held().promise })
    await open()
    await form('c1')
    await press(saveImage())

    expect(closes()).toBe(true)
    await press(screen.getByRole('link', { name: en.imports.backToList }))
    expect(dialog()!.textContent).toContain(en.imports.region.leaveSavingBody)
  })

  test('[web-import/R11-S8] a gone import takes the caption and its question', async () => {
    let gone = false
    setWide(true)
    backend({ page: () => (gone ? problem(404) : json(detail)) })
    await open()
    await form('c1', 'Page 14')

    gone = true
    fireEvent.error(screen.getByRole('img'))
    await press(button(en.ui.tryAgain))

    expect(screen.getByText(en.imports.viewer.notAvailable)).toBeTruthy()
    expect(queryCaption()).toBeNull()
    expect(closes()).toBe(false)
    await press(screen.getByRole('link', { name: en.imports.backToList }))
    expect(dialog()).toBeNull()
  })

  test('[web-import/R11-S9] the import is gone while the image is saved', async () => {
    let gone = false
    const answer = held()
    setWide(true)
    backend({
      create: () => answer.promise,
      page: () => (gone ? problem(404) : json(detail)),
    })
    await open(`${PATH}?n=2`)
    await form('c1')
    await press(saveImage())

    gone = true
    fireEvent.error(screen.getByRole('img', { name: 'Page 2 of 3' }))
    await press(button(en.ui.tryAgain))
    expect(screen.getByText(en.imports.viewer.notAvailable)).toBeTruthy()
    await press(screen.getByRole('link', { name: en.imports.backToList }))
    expect(dialog()!.textContent).toContain(en.imports.region.leaveSavingBody)
    await press(button(en.items.discard.cancel))

    await act(async () => answer.resolve(created()))
    await settle()
    expect(statusTexts().join()).toContain(en.imports.region.image.saved)
    expect(openItem()).not.toBeNull()
    expect(screen.getByText(en.imports.viewer.notAvailable)).toBeTruthy()
  })

  test('[web-import/R11-S10] the form reads in Russian', async () => {
    backend()
    await open()
    await startMode()
    mark()
    await act(() => i18next.changeLanguage('ru'))
    await press(button('Сохранить как изображение'))
    choose(combo(ru.imports.region.course), 'c1')
    await settle()
    await settle()

    expect(combo('Курс')).toBeTruthy()
    expect(combo('Урок')).toBeTruthy()
    expect(combo('Часть')).toBeTruthy()
    const caption = screen.getByRole('textbox', {
      name: 'Подпись (необязательно)',
    })
    expect(button('Отмена')).toBeTruthy()
    expect(caption.getAttribute('lang')).toBe('en')
    for (const name of ['Урок', 'Часть']) {
      expect(combo(name).selectedOptions[0].getAttribute('lang')).toBe('en')
    }
    expect(combo('Курс').selectedOptions[0].getAttribute('lang')).toBe('en')
    await press(button('Сохранить изображение'))
    expect(statusTexts().join()).toContain('Изображение сохранено.')
  })

  test('a course found gone keeps its pickers and gives focus to "Course"', async () => {
    const lessons = held()
    backend({ lessons: () => lessons.promise })
    await open()
    await openForm()
    choose(courseSelect(), 'c1')
    act(() => courseSelect().blur())
    expect(document.activeElement).toBe(document.body)

    await act(async () => lessons.resolve(problem(404)))
    await settle()

    expect(
      screen.getByText(
        en.coursePicker.gone.replace('{{course}}', 'English B1'),
      ),
    ).toBeTruthy()
    expect(courseSelect().value).toBe('')
    expect(queryCombo(en.items.moveTo.lesson)).toBeNull()
    await waitForFocus(courseSelect)
  })
})
