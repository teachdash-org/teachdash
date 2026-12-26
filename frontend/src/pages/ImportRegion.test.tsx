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
  localStorage.clear()
  sessionStorage.clear()
  document.cookie = 'XSRF-TOKEN=; max-age=0'
  window.history.pushState({}, '', '/')
})

const teacher = {
  id: '1',
  name: 'Tina Teacher',
  email: 'tina@example.com',
  role: 'TEACHER',
  timeZone: 'UTC',
}

const course = (id: string, title: string, targetLanguage: string | null) => ({
  id,
  title,
  instructionLanguage: 'en',
  targetLanguage,
})
const english = course('c1', 'English B1', 'en')
const russian = course('c2', 'Russian A2', 'ru')

const detail = (width = 1000, height = 2000) => ({
  id: 'i1',
  status: 'ready',
  pageCount: 3,
  pages: [1, 2, 3].map((n) => ({ n, width, height })),
  createdAt: '2026-03-01T10:00:00Z',
  expiresAt: '2026-03-31T10:00:00Z',
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function failure(status = 500) {
  return new Response(JSON.stringify({ status, code: 'X' }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

const draft = () =>
  json({ type: 'theory', payload: { text: 'A house.' }, answerSource: null })

function held() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

type Answer = Response | Promise<Response>

type Backend = {
  types?: string[]
  courses?: unknown[]
  page?: () => Answer
  courseRead?: () => Answer
  extract?: () => Answer
}

function backend({
  types = ['gap-fill', 'theory'],
  courses = [english, russian],
  page = () => json(detail()),
  courseRead,
  extract = draft,
}: Backend = {}) {
  fetchMock.mockImplementation((url: string) => {
    const path = url.replace('/api/', '').split('?')[0]
    if (path === 'me') return Promise.resolve(json(teacher))
    if (/^teacher\/imports\/[^/]+\/drafts$/.test(path)) {
      return Promise.resolve(json({ drafts: [], draftedPages: [] }))
    }
    if (path === 'teacher/imports/extractors') {
      return Promise.resolve(json({ types }))
    }
    if (path === 'teacher/courses') {
      return Promise.resolve(
        courseRead?.() ?? json({ items: courses, total: courses.length }),
      )
    }
    if (path.endsWith('/extract')) return Promise.resolve(extract())
    if (/^teacher\/imports\/[^/]+$/.test(path)) return Promise.resolve(page())
    return Promise.resolve(failure(404))
  })
}

const requests = (end: string) =>
  fetchMock.mock.calls.filter((call) =>
    String(call[0]).split('?')[0].endsWith(end),
  )
const extractions = () => requests('/extract')
const listReads = () => [
  ...requests('teacher/imports/extractors'),
  ...requests('teacher/courses'),
]
const signalOf = (call: unknown[]) => (call[1] as RequestInit).signal!

const image = () =>
  screen.getByRole<HTMLImageElement>('img', { name: /^Page \d+ of \d+$/ })
const area = () => image().closest<HTMLElement>('[role="group"]')!
const surface = () => screen.getByRole('application')
const noSurface = () => screen.queryByRole('application')
const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name })
const start = () => button(en.imports.region.start)
const done = () => button(en.imports.region.done)
const get = () => button(en.imports.region.get)
const queryGet = () =>
  screen.queryByRole('button', { name: en.imports.region.get })
const busy = () => button(en.imports.region.getting)
const cancel = () => button(en.imports.region.cancel)
const retry = () => button(en.ui.tryAgain)
const thumbnail = (n: number) => button(`Page ${n}`)
const typeSelect = () =>
  screen.getByRole<HTMLSelectElement>('combobox', {
    name: en.imports.region.type,
  })
const courseSelect = () =>
  screen.getByRole<HTMLSelectElement>('combobox', {
    name: en.imports.region.course,
  })
const options = (select: HTMLSelectElement) =>
  [...select.options].filter((option) => option.value !== '')
const chosen = (select: HTMLSelectElement) =>
  select.selectedOptions[0]?.textContent
const choose = (select: HTMLSelectElement, value: string) =>
  fireEvent.change(select, { target: { value } })
const description = (element: Element) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent)
    .join(' ')
const stops = () =>
  [
    ...screen
      .getByRole('main')
      .querySelectorAll<HTMLElement>(
        'a, button:not([disabled]), select:not([disabled]), [tabindex="0"]',
      ),
  ].map(
    (stop) =>
      stop.getAttribute('aria-label') ??
      (stop instanceof HTMLSelectElement
        ? stop.labels[0].textContent
        : stop.textContent),
  )

async function open(path = '/teacher/imports/i1', { load = true } = {}) {
  window.history.pushState({}, '', path)
  const view = render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )
  await screen.findByRole('img', { name: /^Page \d+ of \d+$/ })
  if (load) fireEvent.load(image())
  return view
}

// Starts the mode and waits for the lists.
async function startMode() {
  fireEvent.click(start())
  await screen.findByRole('combobox', { name: en.imports.region.course })
}

// Draws the surface one CSS pixel to a page pixel, so a click names a page pixel.
function onPage(width = 1000, height = 2000) {
  vi.spyOn(surface(), 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width,
    height,
  } as DOMRect)
}
function mark(left: number, top: number, width: number, height: number) {
  onPage()
  fireEvent.click(surface(), { clientX: left, clientY: top })
  fireEvent.click(surface(), { clientX: left + width, clientY: top + height })
}
const outline = () => document.querySelector('svg rect')
const key = (name: string) => fireEvent.keyDown(surface(), { key: name })

// Everything given, the request sent.
async function send() {
  await startMode()
  mark(100, 200, 400, 400)
  choose(typeSelect(), 'theory')
  choose(courseSelect(), 'c1')
  fireEvent.click(get())
}

const settle = () => act(() => new Promise((done) => setTimeout(done, 0)))

describe('the mode', () => {
  test('[web-import/R4-S1] starting it gives one tab stop on the image, "Done" takes it all back and keeps the choices', async () => {
    setWide(true)
    backend()
    await open('/teacher/imports/i1?n=2')
    const off = stops()

    await startMode()

    expect(done()).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: en.imports.region.start }),
    ).toBeNull()
    expect(surface().getAttribute('aria-label')).toBe('Selection on page 2')
    expect(description(surface())).toBe(en.imports.region.help)
    expect(surface().tabIndex).toBe(0)
    expect(area().tabIndex).toBe(-1)
    expect(stops()).toEqual([
      en.imports.backToList,
      'Page 1',
      'Page 2',
      'Page 3',
      en.adminTeachers.pager.previous,
      en.adminTeachers.pager.next,
      en.imports.region.done,
      'Selection on page 2',
      en.imports.region.type,
      en.imports.region.course,
      en.imports.region.get,
      en.imports.region.image.asImage,
    ])

    mark(100, 200, 400, 400)
    choose(typeSelect(), 'gap-fill')
    choose(courseSelect(), 'c2')
    fireEvent.click(done())

    expect(noSurface()).toBeNull()
    expect(screen.queryByRole('combobox', { name: /Course|type/ })).toBeNull()
    expect(queryGet()).toBeNull()
    expect(stops()).toEqual(off)
    expect(area().tabIndex).toBe(0)
    expect(document.activeElement).toBe(start())

    fireEvent.click(start())

    expect(outline()).toBeNull()
    expect(chosen(typeSelect())).toBe('Gap fill')
    expect(chosen(courseSelect())).toBe('Russian A2')
  })

  test('[web-import/R4-S1] an image that is loading or has failed has no selection surface', async () => {
    backend()
    await open('/teacher/imports/i1', { load: false })

    await startMode()
    expect(noSurface()).toBeNull()

    fireEvent.error(image())
    expect(noSurface()).toBeNull()
  })

  test('[web-import/R4-S5] no arrow key changes the page, and another page starts with no region', async () => {
    backend()
    await open()
    await startMode()
    key('Enter')
    choose(typeSelect(), 'theory')
    choose(courseSelect(), 'c2')
    const pager = button(en.adminTeachers.pager.next)

    for (const target of [surface(), thumbnail(2), pager]) {
      for (const name of ['ArrowRight', 'ArrowLeft']) {
        fireEvent.keyDown(target, { key: name })
      }
    }
    expect(window.location.search).toBe('')
    expect(surface().getAttribute('aria-label')).toBe('Selection on page 1')

    fireEvent.click(thumbnail(2))
    fireEvent.load(image())

    expect(window.location.search).toBe('?n=2')
    expect(surface().getAttribute('aria-label')).toBe('Selection on page 2')
    expect(outline()).toBeNull()
    expect(done()).toBeTruthy()
    expect(chosen(typeSelect())).toBe('Theory')
    expect(chosen(courseSelect())).toBe('Russian A2')
  })

  test('[web-import/R4-S4] Enter on a region puts focus on "Get draft" when the key is released, and sends nothing', async () => {
    backend()
    await open()
    await startMode()
    surface().focus()
    key('Enter')
    key('Enter')

    expect(document.activeElement).toBe(surface())
    fireEvent.keyUp(surface(), { key: 'Enter' })

    expect(document.activeElement).toBe(get())
    expect(extractions()).toHaveLength(0)
  })

  test('[web-import/R4-S4] a second Escape leaves the mode with focus on "Select exercise"', async () => {
    backend()
    await open()
    await startMode()
    surface().focus()
    key('Enter')

    key('Escape')
    expect(outline()).toBeNull()
    key('Escape')

    expect(noSurface()).toBeNull()
    expect(queryGet()).toBeNull()
    expect(document.activeElement).toBe(start())
  })

  test('[web-import/R4-S6] a region under 32 px is refused with its message, and 32 px is not', async () => {
    backend()
    await open()
    await startMode()
    choose(typeSelect(), 'theory')
    choose(courseSelect(), 'c1')

    mark(100, 200, 31, 40)
    expect(screen.getByText(en.imports.region.tooSmall)).toBeTruthy()
    fireEvent.click(get())

    expect(extractions()).toHaveLength(0)
    expect(outline()).not.toBeNull()
    expect(document.activeElement).toBe(surface())
    expect(description(surface())).toContain(en.imports.region.tooSmall)

    mark(100, 200, 32, 40)
    expect(screen.queryByText(en.imports.region.tooSmall)).toBeNull()
    fireEvent.click(get())
    expect(extractions()).toHaveLength(1)
    await settle()
  })

  test('[web-import/R4-S6] a page with a side under 32 px cannot be selected from', async () => {
    backend({ page: () => json(detail(31, 2000)) })
    await open()

    expect(start().disabled).toBe(true)
    expect(description(start())).toBe(en.imports.region.pageTooSmall)
    expect(noSurface()).toBeNull()
  })
})

describe('type and course', () => {
  test('[web-import/R5-S1] the lists are read when the mode is first started, and not again', async () => {
    const read = held()
    backend({ courseRead: () => read.promise })
    await open()
    expect(listReads()).toHaveLength(0)

    fireEvent.click(start())

    expect(screen.getByText(en.ui.loading)).toBeTruthy()
    await act(async () => read.resolve(json({ items: [english], total: 1 })))
    expect(typeSelect()).toBeTruthy()
    expect(courseSelect()).toBeTruthy()

    fireEvent.click(done())
    fireEvent.click(start())
    expect(listReads()).toHaveLength(2)
  })

  test('[web-import/R5-S1] a failed read offers "Try again", and focus goes to the selection after it', async () => {
    let fails = true
    backend({ courseRead: () => (fails ? failure() : undefined!) })
    await open()

    fireEvent.click(start())

    await screen.findByText(en.imports.region.loadFailed)
    expect(screen.queryByRole('combobox')).toBeNull()
    fails = false
    retry().focus()
    fireEvent.click(retry())

    await screen.findByRole('combobox', { name: en.imports.region.course })
    expect(typeSelect()).toBeTruthy()
    await waitForFocus(surface)
  })

  test('[web-import/R5-S1] a retry leaves focus that was moved elsewhere', async () => {
    const again = held()
    let answer: Answer = failure()
    backend({ courseRead: () => answer })
    await open()
    fireEvent.click(start())
    await screen.findByText(en.imports.region.loadFailed)

    answer = again.promise
    retry().focus()
    fireEvent.click(retry())
    done().focus()
    await act(async () => again.resolve(json({ items: [english], total: 1 })))

    expect(courseSelect()).toBeTruthy()
    expect(document.activeElement).toBe(done())
  })

  test('[web-import/R5-S2] the types with an editor are offered in the order of the item type picker', async () => {
    backend({
      types: [
        'dropdown',
        'gap-fill',
        'gap-fill-word-box',
        'matching',
        'riddle',
        'test',
        'theory',
        'true-false',
      ],
    })
    await open()
    await startMode()

    expect(options(typeSelect()).map((option) => option.textContent)).toEqual([
      'Theory',
      'Gap fill',
      'List choice',
      'Gap fill with a word box',
      'Multiple choice',
      'True or false',
      'Matching',
    ])
    expect(typeSelect().value).toBe('')
    expect(chosen(typeSelect())).toBe(en.imports.region.chooseType)
  })

  test('[web-import/R5-S2] an only type is chosen', async () => {
    backend({ types: ['theory'] })
    await open()
    await startMode()

    expect(chosen(typeSelect())).toBe('Theory')
  })

  test.each([[[]], [['riddle']]])(
    '[web-import/R5-S3] with the types %j it says that none can be read, with no "Get draft"',
    async (types) => {
      backend({ types })
      await open()
      await startMode()

      expect(screen.getByText(en.imports.region.noTypes)).toBeTruthy()
      expect(
        screen.queryByRole('combobox', { name: en.imports.region.type }),
      ).toBeNull()
      expect(queryGet()).toBeNull()
      key('Enter')
      expect(outline()).not.toBeNull()
    },
  )

  test('[web-import/R5-S3] with no course it says so with a way to the courses, and no "Get draft"', async () => {
    backend({ courses: [] })
    await open()
    fireEvent.click(start())

    await screen.findByText(en.imports.region.noCourses)
    expect(
      screen
        .getByRole('link', { name: en.imports.region.toCourses })
        .getAttribute('href'),
    ).toBe('/teacher/courses')
    expect(queryGet()).toBeNull()
    key('Enter')
    expect(outline()).not.toBeNull()
  })

  test.each([
    ['?courseId=c2', 'Russian A2'],
    ['?courseId=nope', en.coursePicker.placeholder],
    ['', en.coursePicker.placeholder],
  ])(
    '[web-import/R5-S4] with "%s" the course reads "%s"',
    async (search, name) => {
      backend()
      await open(`/teacher/imports/i1${search}`)
      await startMode()

      expect(chosen(courseSelect())).toBe(name)
      expect(options(courseSelect()).map((option) => option.lang)).toEqual([
        'en',
        'ru',
      ])
    },
  )

  test('[web-import/R5-S4] an only course is chosen', async () => {
    backend({ courses: [course('c3', 'Math', null)] })
    await open()
    await startMode()

    expect(chosen(courseSelect())).toBe('Math')
    expect(options(courseSelect())[0].lang).toBe('en')
  })

  test('[web-import/R5-S5] nothing is sent while a region, a type or a course is missing', async () => {
    backend()
    await open()
    await startMode()
    const messages = () =>
      [
        en.imports.region.needRegion,
        en.imports.region.typeRequired,
        en.coursePicker.required,
      ].filter((text) => screen.queryByText(text))

    expect(messages()).toEqual([])
    fireEvent.click(get())
    expect(messages()).toHaveLength(3)
    expect(document.activeElement).toBe(surface())
    expect(description(surface())).toContain(en.imports.region.needRegion)

    mark(100, 200, 400, 400)
    expect(messages()).toEqual([
      en.imports.region.typeRequired,
      en.coursePicker.required,
    ])
    fireEvent.click(get())
    expect(document.activeElement).toBe(typeSelect())
    expect(description(typeSelect())).toBe(en.imports.region.typeRequired)

    choose(typeSelect(), 'theory')
    expect(messages()).toEqual([en.coursePicker.required])
    fireEvent.click(get())
    expect(document.activeElement).toBe(courseSelect())
    expect(description(courseSelect())).toBe(en.coursePicker.required)
    expect(extractions()).toHaveLength(0)

    choose(courseSelect(), 'c1')
    expect(messages()).toEqual([])
    fireEvent.click(get())
    expect(extractions()).toHaveLength(1)
    await settle()
  })
})

describe('the request', () => {
  test('[web-import/R5-S6] a double press sends one request with the region as fractions, and writes nothing down', async () => {
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
      (level) => vi.spyOn(console, level),
    )
    const writes = vi.spyOn(Storage.prototype, 'setItem')
    document.cookie = 'XSRF-TOKEN=t0ken'
    backend()
    await open('/teacher/imports/i1?n=2')
    await startMode()
    mark(100, 200, 400, 400)
    choose(typeSelect(), 'theory')
    choose(courseSelect(), 'c1')
    writes.mockClear()

    const press = get()
    act(() => {
      press.click()
      press.click()
    })
    await waitFor(() => expect(statusTexts()).toContain('The draft is ready.'))

    expect(extractions()).toHaveLength(1)
    const [url, init] = extractions()[0] as [string, RequestInit]
    expect(url).toBe('/api/teacher/imports/i1/pages/2/extract')
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>)['X-XSRF-TOKEN']).toBe(
      't0ken',
    )
    expect(init.body).toBe(
      '{"courseId":"c1","rect":{"x":0.1,"y":0.1,"width":0.4,"height":0.2},"type":"theory"}',
    )
    for (const log of logs) expect(log).not.toHaveBeenCalled()
    expect(writes).not.toHaveBeenCalled()
  })

  test('[web-import/R5-S7] while it runs the mode is locked and "Cancel" has focus', async () => {
    const answer = held()
    backend({ extract: () => answer.promise })
    await open('/teacher/imports/i1?n=2')

    await send()

    expect(busy().disabled).toBe(true)
    expect(busy().getAttribute('aria-busy')).toBe('true')
    // Both labels stay in the button, so its width does not change.
    expect(busy().textContent).toContain(en.imports.region.get)
    expect(screen.getByText(en.imports.region.wait)).toBeTruthy()
    expect(document.activeElement).toBe(cancel())

    expect(done().disabled).toBe(true)
    expect(typeSelect().disabled).toBe(true)
    expect(courseSelect().disabled).toBe(true)
    fireEvent.click(thumbnail(3))
    fireEvent.click(button(en.adminTeachers.pager.next))
    fireEvent.click(button(en.adminTeachers.pager.previous))
    fireEvent.keyDown(cancel(), { key: 'Escape' })
    expect(window.location.search).toBe('?n=2')

    // The region stays, with no surface, handle or tab stop to change it.
    expect(noSurface()).toBeNull()
    expect(document.querySelector('[data-handle]')).toBeNull()
    expect(outline()!.getAttribute('width')).toBe('40%')
    expect(cancel()).toBeTruthy()
  })

  test('[web-import/R5-S7] a click at the centre of the overlay, as a screen reader sends it, sets no corner', async () => {
    const answer = held()
    backend({ extract: () => answer.promise })
    await open()
    await send()
    const overlay = outline()!.closest('svg')!.parentElement!
    const announced = statusTexts()

    fireEvent.click(overlay, { clientX: 500, clientY: 1000 })

    expect(document.querySelector('[data-corner]')).toBeNull()
    expect(outline()!.getAttribute('width')).toBe('40%')
    expect(statusTexts()).toEqual(announced)
  })

  test('[web-import/R5-S8] "Cancel" aborts it, keeps the choices, and a late answer opens nothing', async () => {
    const first = held()
    backend({ extract: () => first.promise })
    await open()
    await send()

    fireEvent.click(cancel())

    expect(signalOf(extractions()[0]).aborted).toBe(true)
    expect(statusTexts()).toContain(en.imports.region.canceled)
    expect(document.activeElement).toBe(get())
    expect(outline()!.getAttribute('width')).toBe('40%')
    expect(chosen(typeSelect())).toBe('Theory')
    expect(chosen(courseSelect())).toBe('English B1')
    expect(done().disabled).toBe(false)

    await act(async () => first.resolve(draft()))
    await settle()

    expect(statusTexts()).not.toContain(en.imports.region.ready)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('[web-import/R5-S8] a late failure of a canceled request leaves the next one running', async () => {
    const first = held()
    const second = held()
    const answers = [first.promise, second.promise]
    backend({ extract: () => answers.shift()! })
    await open()
    await send()
    fireEvent.click(cancel())
    fireEvent.click(get())

    await act(async () => first.resolve(failure()))
    await settle()

    expect(screen.queryByRole('alert')).toBeNull()
    expect(busy()).toBeTruthy()
    expect(cancel()).toBeTruthy()

    await act(async () => second.resolve(draft()))
    await settle()
    expect(statusTexts()).toContain(en.imports.region.ready)
  })

  test('[web-import/R5-S8] a late draft of a canceled request does not answer for the next one', async () => {
    const first = held()
    const second = held()
    const answers = [first.promise, second.promise]
    backend({ extract: () => answers.shift()! })
    await open()
    await send()
    fireEvent.click(cancel())
    fireEvent.click(get())

    await act(async () => first.resolve(draft()))
    await settle()

    expect(statusTexts()).not.toContain(en.imports.region.ready)
    expect(busy()).toBeTruthy()
  })

  test('[web-import/R5-S8] leaving by a link asks nothing and aborts it', async () => {
    const answer = held()
    backend({ extract: () => answer.promise })
    setWide(true)
    await open()
    await send()
    const logged = vi.spyOn(console, 'error')

    fireEvent.click(screen.getByRole('link', { name: en.imports.backToList }))

    expect(window.location.pathname).toBe('/teacher/imports')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(signalOf(extractions()[0]).aborted).toBe(true)
    await act(async () => answer.resolve(draft()))
    await settle()
    expect(statusTexts()).not.toContain(en.imports.region.ready)
    expect(screen.queryByText(en.imports.region.errors.generic)).toBeNull()
    expect(logged).not.toHaveBeenCalled()
  })

  test('[web-import/R5-S8] a page changed by the address aborts it and drops its answer', async () => {
    const answer = held()
    backend({ extract: () => answer.promise })
    await open()
    await send()

    act(() => {
      window.history.pushState({}, '', '/teacher/imports/i1?n=2')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    fireEvent.load(image())

    expect(signalOf(extractions()[0]).aborted).toBe(true)
    expect(outline()).toBeNull()
    expect(get().disabled).toBe(false)
    await act(async () => answer.resolve(draft()))
    await settle()
    expect(statusTexts()).not.toContain(en.imports.region.ready)
  })

  test('[web-import/R5-S9] the mode reads in Russian', async () => {
    const answer = held()
    backend({ extract: () => answer.promise })
    await i18next.changeLanguage('ru')
    window.history.pushState({}, '', '/teacher/imports/i1')
    render(
      <BrowserRouter>
        <App />
      </BrowserRouter>,
    )
    fireEvent.load(await screen.findByRole('img'))
    fireEvent.click(button(ru.imports.region.start))
    await screen.findByRole('combobox', { name: 'Курс' })

    expect(button('Готово')).toBeTruthy()
    expect(surface().getAttribute('aria-label')).toBe('Выделение на странице 1')
    key('Enter')
    await waitFor(() =>
      expect(statusTexts()).toContain(
        'Слева 25%, сверху 38%, ширина 50%, высота 25%',
      ),
    )
    const type = screen.getByRole<HTMLSelectElement>('combobox', {
      name: 'Тип упражнения',
    })
    choose(type, 'theory')
    choose(screen.getByRole('combobox', { name: 'Курс' }), 'c1')
    fireEvent.click(button('Получить черновик'))

    expect(button('Распознавание…')).toBeTruthy()
    expect(screen.getByText('Это может занять до двух минут.')).toBeTruthy()
    expect(button('Отмена')).toBeTruthy()
  })
})
