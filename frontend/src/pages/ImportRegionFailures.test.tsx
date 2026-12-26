import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { App } from '../App'
import '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { statusTexts } from '../test-status'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  HTMLElement.prototype.scrollIntoView = vi.fn()
  HTMLElement.prototype.setPointerCapture = vi.fn()
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  await i18next.changeLanguage('en')
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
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

const course = (id: string, title: string) => ({
  id,
  title,
  instructionLanguage: 'en',
  targetLanguage: 'en',
})
const COURSES = [
  course('c1', 'English B1'),
  course('c2', 'Russian A2'),
  course('c3', 'Math'),
]
const TYPES = ['gap-fill', 'theory', 'true-false']

const detail = (status = 'ready') => ({
  id: 'i1',
  status,
  pageCount: 3,
  pages:
    status === 'ready'
      ? [1, 2, 3].map((n) => ({ n, width: 1000, height: 2000 }))
      : [],
  createdAt: '2026-03-01T10:00:00Z',
  expiresAt: '2026-03-31T10:00:00Z',
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problem(
  status: number,
  code = 'SOMETHING_NEW',
  errors?: { field: string; code: string }[],
) {
  return new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

const offline = () => Promise.reject(new TypeError('offline'))
const courseList = (items = COURSES) => json({ items, total: items.length })

function held() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

type Answer = () => Response | Promise<Response>

// What each read answers; a test swaps an entry to change the next answers.
let answers: Record<'page' | 'types' | 'courses' | 'extract', Answer>

beforeEach(() => {
  answers = {
    page: () => json(detail()),
    types: () => json({ types: TYPES }),
    courses: () => courseList(),
    extract: () => problem(500),
  }
  fetchMock.mockImplementation((url: string) => {
    const path = url.replace('/api/', '').split('?')[0]
    if (path === 'me') return Promise.resolve(json(teacher))
    if (/^teacher\/imports\/[^/]+\/drafts$/.test(path)) {
      return Promise.resolve(json({ drafts: [], draftedPages: [] }))
    }
    if (path === 'teacher/imports/extractors') {
      return Promise.resolve(answers.types())
    }
    if (path === 'teacher/courses') return Promise.resolve(answers.courses())
    if (path.endsWith('/extract')) return Promise.resolve(answers.extract())
    if (/^teacher\/imports\/[^/]+$/.test(path)) {
      return Promise.resolve(answers.page())
    }
    return Promise.resolve(problem(404))
  })
})

const requests = (end: string) =>
  fetchMock.mock.calls.filter((call) =>
    String(call[0]).split('?')[0].endsWith(end),
  )
const extractions = () => requests('/extract')
const signalOf = (call: unknown[]) => (call[1] as RequestInit).signal!

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name })
const get = () => button(en.imports.region.get)
const busy = () => button(en.imports.region.getting)
const cancel = () => button(en.imports.region.cancel)
const done = () => button(en.imports.region.done)
const retry = () => button(en.ui.tryAgain)
const queryRetry = () => screen.queryByRole('button', { name: en.ui.tryAgain })
const surface = () => screen.getByRole('application')
const outline = () => document.querySelector('svg rect')
const select = (name: string) =>
  screen.getByRole<HTMLSelectElement>('combobox', { name })
const typeSelect = () => select(en.imports.region.type)
const courseSelect = () => select(en.imports.region.course)
const choose = (element: HTMLSelectElement, value: string) =>
  fireEvent.change(element, { target: { value } })
const alert = () => screen.getByRole('alert')
const noAlert = () => expect(screen.queryByRole('alert')).toBeNull()
// The alert's focusable wrapper.
const wrapper = () => alert().closest('[tabindex="-1"]')
const heading = () => screen.getByRole('heading', { level: 1 })

const settle = () => act(() => new Promise((done) => setTimeout(done, 0)))

function mark(left: number, top: number, width: number, height: number) {
  vi.spyOn(surface(), 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 1000,
    height: 2000,
  } as DOMRect)
  fireEvent.click(surface(), { clientX: left, clientY: top })
  fireEvent.click(surface(), { clientX: left + width, clientY: top + height })
}

// The mode on with a region, a type and a course.
async function ready(path = '/teacher/imports/i1') {
  window.history.pushState({}, '', path)
  const view = render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )
  fireEvent.load(await screen.findByRole('img', { name: /^Page \d+ of \d+$/ }))
  fireEvent.click(button(en.imports.region.start))
  await screen.findByRole('combobox', { name: en.imports.region.course })
  mark(100, 200, 400, 400)
  choose(typeSelect(), 'theory')
  choose(courseSelect(), 'c1')
  return view
}

// Presses "Get draft" and waits for the answer.
async function send() {
  get().focus()
  fireEvent.click(get())
  await settle()
}

async function fail(answer: Answer) {
  answers.extract = answer
  const view = await ready()
  await send()
  return view
}

function expectKept() {
  expect(outline()!.getAttribute('width')).toBe('40%')
  expect(typeSelect().value).toBe('theory')
  expect(courseSelect().value).toBe('c1')
  expect(typeSelect().disabled).toBe(false)
  expect(courseSelect().disabled).toBe(false)
  expect(done().disabled).toBe(false)
}

const errors = en.imports.region.errors

describe('a failed request', () => {
  test.each([
    ['NOTHING_RECOGNISED', false],
    ['NOT_THIS_TYPE', false],
    ['EXTRACTION_INVALID', true],
  ] as const)(
    '[web-import/R7-S1] 422 %s has a text of its own, keeps the choices and takes focus',
    async (code, again) => {
      await fail(() => problem(422, code))

      expect(alert().textContent).toBe(errors[code])
      expect(queryRetry() !== null).toBe(again)
      expectKept()
      expect(document.activeElement).toBe(wrapper())
    },
  )

  test.each<[string, Answer, string, boolean]>([
    [
      '503 LLM_UNAVAILABLE',
      () => problem(503, 'LLM_UNAVAILABLE'),
      errors.LLM_UNAVAILABLE,
      true,
    ],
    [
      '429 LLM_LIMIT_REACHED',
      () => problem(429, 'LLM_LIMIT_REACHED'),
      errors.LLM_LIMIT_REACHED,
      false,
    ],
    [
      '503 LLM_BUDGET_EXHAUSTED',
      () => problem(503, 'LLM_BUDGET_EXHAUSTED'),
      errors.LLM_BUDGET_EXHAUSTED,
      false,
    ],
    [
      '429 RATE_LIMITED',
      () => problem(429, 'RATE_LIMITED'),
      errors.RATE_LIMITED,
      true,
    ],
    [
      '504 LLM_TIMEOUT',
      () => problem(504, 'LLM_TIMEOUT'),
      errors.LLM_TIMEOUT,
      true,
    ],
    [
      '502 LLM_PROVIDER_ERROR',
      () => problem(502, 'LLM_PROVIDER_ERROR'),
      errors.generic,
      true,
    ],
    ['500', () => problem(500), errors.generic, true],
    ['an unknown code', () => problem(418), errors.generic, true],
    ['an unreadable 200', () => json({}), errors.generic, true],
    ['a network error', offline, errors.network, true],
  ])(
    '[web-import/R7-S2] %s reads as its own text, with the choices kept',
    async (_, answer, text, again) => {
      await fail(answer)

      expect(alert().textContent).toBe(text)
      expect(queryRetry() !== null).toBe(again)
      expectKept()
    },
  )

  test('[web-import/R7-S3] a page that cannot be read leads back to the imports', async () => {
    await fail(() => problem(422, 'PAGE_UNREADABLE'))

    expect(alert().textContent).toContain(errors.PAGE_UNREADABLE)
    const link = [...alert().querySelectorAll<HTMLAnchorElement>('a')].map(
      (a) => [a.textContent, a.getAttribute('href')],
    )
    expect(link).toEqual([[en.imports.backToList, '/teacher/imports']])
    expect(queryRetry()).toBeNull()
  })

  test('[web-import/R7-S4] a refused region shows the too-small message by the image until it changes', async () => {
    await fail(() =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'rect.width', code: 'TOO_SMALL' },
      ]),
    )

    noAlert()
    const message = screen.getByText(en.imports.region.tooSmall)
    expect(document.activeElement).toBe(surface())
    expect(surface().getAttribute('aria-describedby')).toContain(message.id)
    expectKept()

    // Focus on the selection reads its description: the message is not said twice.
    expect(statusTexts()).not.toContain(en.imports.region.tooSmall)

    fireEvent.keyDown(surface(), { key: 'ArrowRight' })

    expect(screen.queryByText(en.imports.region.tooSmall)).toBeNull()
    await settle()
  })

  test('[web-import/R7-S4] a refused region is announced when focus was moved elsewhere', async () => {
    const answer = held()
    answers.extract = () => answer.promise
    await ready()
    await send()
    const elsewhere = button('Page 2')
    elsewhere.focus()

    await act(async () =>
      answer.resolve(
        problem(400, 'VALIDATION_FAILED', [
          { field: 'rect.width', code: 'TOO_SMALL' },
        ]),
      ),
    )
    await settle()

    expect(statusTexts()).toContain(en.imports.region.tooSmall)
    noAlert()
    expect(document.activeElement).toBe(elsewhere)
  })

  test.each([
    [TYPES.filter((type) => type !== 'theory'), ''],
    [['gap-fill'], 'gap-fill'],
    // Refused, though still listed.
    [TYPES, ''],
  ])(
    '[web-import/R7-S4] a refused type reads the types %j again and leaves "%s" chosen',
    async (types, left) => {
      answers.extract = () =>
        problem(400, 'VALIDATION_FAILED', [
          { field: 'type', code: 'UNKNOWN_TYPE' },
        ])
      await ready()
      answers.types = () => json({ types })
      await send()

      expect(requests('/extractors')).toHaveLength(2)
      expect(alert().textContent).toBe(errors.UNKNOWN_TYPE)
      expect(queryRetry()).toBeNull()
      expect(typeSelect().value).toBe(left)
      expect(courseSelect().value).toBe('c1')
      expect(document.activeElement).toBe(wrapper())
    },
  )

  test('[web-import/R7-S5] a file that is gone shows the viewer state, with focus on the title', async () => {
    answers.extract = () => problem(404)
    await ready()
    answers.page = () => problem(404)
    await send()

    expect(screen.getByText(en.imports.viewer.notAvailable)).toBeTruthy()
    expect(screen.queryByRole('application')).toBeNull()
    noAlert()
    expect(document.activeElement).toBe(heading())
  })

  test('[web-import/R7-S5] a course that is gone is named, taken off the list and not chosen', async () => {
    answers.extract = () => problem(404)
    await ready()
    answers.courses = () => courseList(COURSES.slice(1))
    await send()

    expect(alert().textContent).toBe(
      '“English B1” no longer exists. The list has been updated.',
    )
    expect(queryRetry()).toBeNull()
    expect([...courseSelect().options].map((option) => option.value)).toEqual([
      '',
      'c2',
      'c3',
    ])
    expect(courseSelect().value).toBe('')
    expect(typeSelect().value).toBe('theory')
    expect(document.activeElement).toBe(wrapper())
  })

  test.each([
    ['one course is left', '/teacher/imports/i1', [COURSES[1]]],
    [
      'the address names another',
      '/teacher/imports/i1?courseId=c2',
      COURSES.slice(1),
    ],
  ])(
    '[web-import/R7-S5] after a course is found gone none is chosen, also when %s',
    async (_name, path, left) => {
      answers.extract = () => problem(404)
      await ready(path)
      answers.courses = () => courseList(left)
      await send()

      expect(courseSelect().value).toBe('')
      choose(courseSelect(), 'c2')
      expect(courseSelect().value).toBe('c2')
    },
  )

  test('[web-import/R7-S5] with the file and the course still there it offers another try', async () => {
    await fail(() => problem(404))

    expect(requests('/imports/i1')).toHaveLength(2)
    expect(requests('teacher/courses')).toHaveLength(2)
    expect(alert().textContent).toBe(errors.generic)
    expect(retry()).toBeTruthy()
    expectKept()
  })

  const refusedType = () =>
    problem(400, 'VALIDATION_FAILED', [{ field: 'type', code: 'UNKNOWN_TYPE' }])
  const notReady = () => problem(409, 'IMPORT_NOT_READY')

  // The request refused, and the follow-up read named by `read` held.
  const followUps: [
    string,
    Answer,
    'page' | 'courses' | 'types',
    () => Response,
  ][] = [
    ['the import after a 404', () => problem(404), 'page', () => problem(404)],
    [
      'the courses after a 404',
      () => problem(404),
      'courses',
      () => courseList(COURSES.slice(1)),
    ],
    [
      'the types after a refused type',
      refusedType,
      'types',
      () => json({ types: ['gap-fill'] }),
    ],
    [
      'the import after IMPORT_NOT_READY',
      notReady,
      'page',
      () => json(detail('processing')),
    ],
  ]

  test.each(followUps)(
    '[web-import/R7-S5] while %s is read the request still runs, and "Cancel" drops a late answer',
    async (_, refusal, read, late) => {
      const following = held()
      answers.extract = refusal
      await ready()
      answers[read] = () => following.promise
      await send()

      expect(busy().disabled).toBe(true)
      expect(done().disabled).toBe(true)
      expect(typeSelect().disabled).toBe(true)
      expect(screen.queryByRole('application')).toBeNull()
      noAlert()
      const signal = signalOf(fetchMock.mock.calls.at(-1)!)
      expect(signal.aborted).toBe(false)

      fireEvent.click(cancel())
      expect(signal.aborted).toBe(true)
      await act(async () => following.resolve(late()))
      await settle()

      noAlert()
      expectKept()
      expect(document.activeElement).toBe(get())
    },
  )

  test.each(['the address', 'leaving'])(
    '[web-import/R7-S5] a follow-up read is aborted by %s, and its answer lands nowhere',
    async (way) => {
      const following = held()
      answers.extract = () => problem(404)
      const view = await ready()
      answers.courses = () => following.promise
      await send()
      const signal = signalOf(requests('teacher/courses')[1])

      if (way === 'leaving') {
        view.unmount()
      } else {
        act(() => {
          window.history.pushState({}, '', '/teacher/imports/i1?n=2')
          window.dispatchEvent(new PopStateEvent('popstate'))
        })
      }
      expect(signal.aborted).toBe(true)
      await act(async () => following.resolve(courseList(COURSES.slice(1))))
      await settle()

      if (way === 'leaving') return
      noAlert()
      fireEvent.load(screen.getByRole('img', { name: 'Page 2 of 3' }))
      expect(courseSelect().value).toBe('c1')
      expect(get()).toBeTruthy()
    },
  )

  test.each<[string, Answer, 'page' | 'courses' | 'types', Answer, string]>([
    [
      'the import',
      () => problem(404),
      'page',
      () => problem(500),
      errors.generic,
    ],
    ['the import', () => problem(404), 'page', offline, errors.network],
    [
      'the courses',
      () => problem(404),
      'courses',
      () => problem(500),
      errors.generic,
    ],
    ['the types', refusedType, 'types', offline, errors.network],
    ['the import', notReady, 'page', () => problem(500), errors.generic],
  ])(
    '[web-import/R7-S5] a failed read of %s offers another try (%#)',
    async (_, refusal, read, broken, text) => {
      answers.extract = refusal
      await ready()
      answers[read] = broken
      await send()

      expect(alert().textContent).toBe(text)
      expect(retry()).toBeTruthy()
      expectKept()
      expect(document.activeElement).toBe(wrapper())
    },
  )

  test('[web-import/R7-S6] a file in processing shows that state, and the mode has ended when it is ready', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    answers.extract = notReady
    await ready()
    answers.page = () => json(detail('processing'))
    await send()

    expect(statusTexts()).toContain(en.imports.viewer.processing)
    expect(screen.queryByRole('application')).toBeNull()
    noAlert()
    expect(document.activeElement).toBe(heading())

    answers.page = () => json(detail())
    await act(() => vi.advanceTimersByTimeAsync(3000))

    fireEvent.load(screen.getByRole('img', { name: 'Page 1 of 3' }))
    expect(button(en.imports.region.start)).toBeTruthy()
    expect(screen.queryByRole('application')).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
  })

  test('[web-import/R7-S6] a failed file shows that state, and the mode ends', async () => {
    answers.extract = notReady
    await ready()
    answers.page = () => json(detail('failed'))
    await send()

    expect(alert().textContent).toBe(en.imports.failure.unknown)
    expect(screen.queryByRole('button', { name: /Done|Get draft/ })).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(document.activeElement).toBe(heading())
  })

  test('[web-import/R7-S6] a file that is ready keeps the mode and offers another try', async () => {
    await fail(notReady)

    expect(requests('/imports/i1')).toHaveLength(2)
    expect(alert().textContent).toBe(errors.notReady)
    expect(retry()).toBeTruthy()
    expectKept()
  })

  test('[web-import/R7-S7] "Try again" sends one request with the choices as they are now', async () => {
    await fail(() => problem(500))
    expect(document.activeElement).toBe(wrapper())
    const second = held()
    answers.extract = () => second.promise
    mark(100, 200, 500, 400)
    choose(typeSelect(), 'gap-fill')
    choose(courseSelect(), 'c2')
    expect(alert()).toBeTruthy()

    const press = retry()
    act(() => {
      press.click()
      press.click()
    })

    noAlert()
    expect(extractions()).toHaveLength(2)
    expect((extractions()[1] as [string, RequestInit])[1].body).toBe(
      '{"courseId":"c2","rect":{"x":0.1,"y":0.1,"width":0.5,"height":0.2},"type":"gap-fill"}',
    )
    expect(busy().disabled).toBe(true)
    expect(document.activeElement).toBe(cancel())
    await act(async () => second.resolve(problem(500)))
    await settle()
    expect(document.activeElement).toBe(wrapper())
  })

  test('[web-import/R7-S7] focus moved elsewhere during the request stays', async () => {
    const answer = held()
    answers.extract = () => answer.promise
    await ready()
    await send()
    const elsewhere = button('Page 2')
    elsewhere.focus()

    await act(async () => answer.resolve(problem(500)))
    await settle()

    expect(alert()).toBeTruthy()
    expect(document.activeElement).toBe(elsewhere)
  })

  test.each(['a page change', '"Done"'])(
    '[web-import/R7-S7] an alert not acted on goes with %s',
    async (way) => {
      await fail(() => problem(500))

      if (way === '"Done"') {
        fireEvent.click(done())
        fireEvent.click(button(en.imports.region.start))
      } else {
        fireEvent.click(button('Page 2'))
        fireEvent.load(screen.getByRole('img', { name: 'Page 2 of 3' }))
      }

      expect(get()).toBeTruthy()
      noAlert()
    },
  )

  test('[web-import/R7-S8] the alert follows the UI language', async () => {
    await fail(() => problem(504, 'LLM_TIMEOUT'))
    await act(() => i18next.changeLanguage('ru'))

    expect(alert().textContent).toBe(
      'Распознавание заняло слишком много времени. Повторите или выделите область поменьше.',
    )
    expect(button(ru.ui.tryAgain).textContent).toBe('Повторить попытку')

    await act(() => i18next.changeLanguage('en'))

    expect(alert().textContent).toBe(errors.LLM_TIMEOUT)
    expect(retry()).toBeTruthy()
  })
})
