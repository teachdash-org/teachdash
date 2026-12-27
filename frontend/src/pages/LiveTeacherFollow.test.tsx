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
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { onCaughtError } from '../caughtError'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { FakeEventSource } from '../test-eventsource'
import { setWide } from '../test-viewport'
import followStyles from '../ui/FollowActions.module.css'
import itemStyles from '../ui/LessonItem.module.css'

// The teacher's controls of following (web-live-lesson R10).

// jsdom has no layout: the menu's placement would find its opener off screen.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const fetchMock = vi.fn()
const scrollIntoView = vi.fn()
const scrollTo = vi.fn()

beforeEach(() => {
  FakeEventSource.instances = []
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('EventSource', FakeEventSource)
  vi.stubGlobal('scrollTo', scrollTo)
  Element.prototype.scrollIntoView = scrollIntoView
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  fetchMock.mockReset()
  scrollIntoView.mockReset()
  scrollTo.mockReset()
  vi.unstubAllGlobals()
  delete (Element.prototype as Partial<Element>).scrollIntoView
  await setUiLanguage('en')
})

type Route = (init?: RequestInit) => Response | Promise<Response>

const problem = (status: number, code = 'X') =>
  new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
const noContent = () => new Response(null, { status: 204 })

// A request that answers when the test says so.
function held(answer: Route = noContent) {
  let release: () => void = () => undefined
  const wait = new Promise<void>((resolve) => {
    release = resolve
  })
  return {
    route: async () => {
      await wait
      return answer()
    },
    release: () => act(async () => release()),
  }
}

// A request nothing answers: it ends only when its signal is aborted.
const silent: Route = (init) =>
  new Promise<Response>((_, reject) => {
    init?.signal?.addEventListener('abort', () =>
      reject(new DOMException('Aborted', 'AbortError')),
    )
  })

const SESSION = 'teacher/live-sessions/s1'
const STATE = `${SESSION}/state`
const PARTS = 'teacher/courses/c1/lessons/l1/parts'

const session = (changes: Record<string, unknown> = {}) => ({
  id: 's1',
  courseId: 'c1',
  lessonId: 'l1',
  startedAt: '2026-03-02T09:00:00Z',
  endedAt: null,
  participants: [],
  ...changes,
})

const part = (id: string, title: string, position: number) => ({
  id,
  title,
  position,
  createdAt: '',
  updatedAt: '',
})
const item = (
  id: string,
  title: string | null,
  text: string,
  teacherOnly = false,
) => ({
  id,
  type: 'theory',
  title,
  payload: { text },
  position: 1,
  version: 1,
  createdAt: '',
  updatedAt: '',
  teacherOnly,
})

// Every route answers its default unless the test replaces it; `put` and `get` are the two
// methods of the state path.
function backend({
  put = noContent,
  get = () => Response.json({ partId: null, itemId: null }),
  routes = {},
}: {
  put?: Route
  get?: Route
  routes?: Record<string, Route>
} = {}) {
  const all: Record<string, Route> = {
    me: () =>
      Response.json({
        id: '1',
        name: 'Tess Teacher',
        email: 't@example.com',
        role: 'TEACHER',
        timeZone: 'UTC',
        nativeLanguage: 'en',
      }),
    languages: () => Response.json([{ code: 'en', content: false }]),
    [SESSION]: () => Response.json(session()),
    'teacher/courses/c1': () =>
      Response.json({
        id: 'c1',
        title: 'Русский A2',
        instructionLanguage: 'en',
        targetLanguage: 'ru',
      }),
    'teacher/courses/c1/lessons': () =>
      Response.json([{ id: 'l1', title: 'Прошедшее время', position: 1 }]),
    [PARTS]: () =>
      Response.json([part('p1', 'Разминка', 1), part('p2', 'Практика', 2)]),
    [`${PARTS}/p1/items`]: () =>
      Response.json([
        item('i1', 'Мой день', 'Утро.'),
        item('h', 'Ответы', 'Секрет.', true),
      ]),
    [`${PARTS}/p2/items`]: () =>
      Response.json([item('i3', null, 'Без названия.')]),
    ...routes,
  }
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/api/', '').split('?')[0]
    if (path === STATE) return init?.method === 'PUT' ? put(init) : get(init)
    const handler = all[path]
    return handler ? handler(init) : problem(404, 'NOT_FOUND')
  })
}

const requests = (method: string) =>
  fetchMock.mock.calls.filter(
    (call) =>
      String(call[0]) === `/api/${STATE}` &&
      (call[1] as RequestInit).method === method,
  )
const writes = () =>
  requests('PUT').map(
    (call) => JSON.parse((call[1] as RequestInit).body as string) as unknown,
  )
const reads = () => requests('GET')

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function open() {
  setWide(true)
  return render(
    <MemoryRouter initialEntries={['/teacher/live/s1']}>
      <App />
      <Where />
    </MemoryRouter>,
    { onCaughtError },
  )
}

const stream = () => FakeEventSource.instances.at(-1)!

function state(
  partId: string | null = null,
  itemId: string | null = null,
  sessionId = 's1',
) {
  act(() =>
    stream().emit('state', {
      sessionId,
      lessonId: 'l1',
      endedAt: null,
      partId,
      itemId,
      presence: { teacherConnected: true, participants: [] },
    }),
  )
}
const changed = (partId: string | null, itemId: string | null) =>
  act(() => stream().emit('state-changed', { partId, itemId }))
const sessionEnds = () =>
  act(() =>
    stream().emit('ended', {
      sessionId: 's1',
      endedAt: '2026-03-02T10:00:00Z',
    }),
  )

// The running page with the lesson shown; `first` is the first `state`, if any.
async function running(first: [string?, string?] | null = []) {
  open()
  await screen.findByText('Без названия.')
  await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
  if (first) state(...first)
}

const button = (name: string) =>
  screen.getByRole('button', { name }) as HTMLButtonElement
const query = (name: string | RegExp) => screen.queryByRole('button', { name })
const focus1 = () => button('Focus: Мой день')
const bring1 = () => button('Bring students here: Разминка')
const bring2 = () => button('Bring students here: Практика')
const clear = () => query('Clear') as HTMLButtonElement | null
const title = () => screen.getByRole('heading', { level: 1 })
const heading = (name: string) =>
  screen.getByRole('heading', { level: 2, name })
const block = (text: string) =>
  screen.getByText(text).closest<HTMLElement>(`.${itemStyles.item}`)!
const current = () =>
  Array.from(screen.getByRole('main').querySelectorAll('[aria-current]'))
// The words of the mark in the row of a button.
const badge = (of: HTMLElement) =>
  of.closest(`.${followStyles.row}`)!.textContent!.includes('Current part')
    ? 'Current part'
    : of.closest(`.${followStyles.row}`)!.textContent!.includes('In focus')
      ? 'In focus'
      : null
const alerts = () =>
  screen.queryAllByRole('alert').map((alert) => alert.textContent)
const said = () =>
  screen
    .getAllByRole('status')
    .map((status) => status.textContent)
    .filter(Boolean)
const CHANGED = en.live.follow.changed
const FAILED = en.live.follow.failed

// As a person does it: the pressed button has focus.
function press(target: HTMLButtonElement) {
  target.focus()
  fireEvent.click(target)
}
const settle = () => act(async () => {})

// Chrome takes focus off a button that is disabled while its write runs; jsdom neither does
// that nor blurs a disabled button.
function dropFocus(target: HTMLButtonElement) {
  const { disabled } = target
  target.disabled = false
  target.blur()
  target.disabled = disabled
  expect(document.activeElement).toBe(document.body)
}
function pressInChrome(target: HTMLButtonElement) {
  press(target)
  dropFocus(target)
}

// The alert stands right after the row of the pressed button.
const under = (target: HTMLElement) =>
  target.closest(`.${followStyles.row}`)!.nextElementSibling?.textContent
const underHead = () =>
  button('End live lesson').parentElement!.nextElementSibling?.textContent

test('[web-live-lesson/R10-S1] The controls on a running page', async () => {
  backend()
  await running()

  for (const [name, part] of [
    ['Bring students here: Разминка', 'Разминка'],
    ['Bring students here: Практика', 'Практика'],
  ]) {
    expect(button(name).textContent).toContain('Bring students here')
    const row = button(name).closest(`.${followStyles.part}`)!
    expect(row.previousElementSibling).toBe(heading(part))
  }
  expect(screen.getAllByRole('button', { name: /^Focus/ })).toHaveLength(2)
  for (const [name, text] of [
    ['Focus: Мой день', 'Утро.'],
    ['Focus: Практика, item 1', 'Без названия.'],
  ]) {
    const row = button(name).closest(`.${followStyles.item}`)!
    expect(row.nextElementSibling).toBe(block(text))
    expect(block(text).contains(button(name))).toBe(false)
    expect(button(name).className).toContain('quiet')
  }
  expect(bring1().className).toContain('quiet')
  expect(clear()).toBeNull()
  expect(current()).toEqual([])
  expect(writes()).toEqual([])
})

test('[web-live-lesson/R10-S2] Focusing an item', async () => {
  backend()
  await running()
  // The app frame scrolls on arrival; from here on nothing may.
  scrollTo.mockClear()

  press(focus1())
  await settle()
  expect(writes()).toEqual([{ partId: 'p1', itemId: 'i1' }])
  // The focused button may have been brought into view; the event moves nothing.
  scrollIntoView.mockClear()
  changed('p1', 'i1')

  expect(badge(bring1())).toBe('Current part')
  expect(badge(focus1())).toBe('In focus')
  expect(badge(bring2())).toBeNull()
  expect(current()).toEqual([heading('Разминка'), block('Утро.')])
  expect(current().map((each) => each.getAttribute('aria-current'))).toEqual([
    'true',
    'true',
  ])
  expect(focus1().getAttribute('aria-disabled')).toBe('true')
  fireEvent.click(focus1())
  await settle()
  expect(writes()).toHaveLength(1)
  expect(bring1().getAttribute('aria-disabled')).toBeNull()
  expect(clear()!.getAttribute('aria-disabled')).toBeNull()
  expect(clear()!.disabled).toBe(false)
  expect(clear()!.nextElementSibling).toBe(button('End live lesson'))
  expect(scrollIntoView).not.toHaveBeenCalled()
  expect(scrollTo).not.toHaveBeenCalled()
})

test('[web-live-lesson/R10-S3] Bringing students to a part', async () => {
  for (const [name, partId, other] of [
    ['Bring students here: Разминка', 'p1', 'Bring students here: Практика'],
    ['Bring students here: Практика', 'p2', 'Bring students here: Разминка'],
  ]) {
    backend()
    await running(['p1', 'i1'])

    press(button(name))
    await settle()
    expect(writes()).toEqual([{ partId, itemId: null }])
    changed(partId, null)

    expect(current()).toHaveLength(1)
    expect(badge(button(name))).toBe('Current part')
    expect(badge(button(other))).toBeNull()
    expect(badge(focus1())).toBeNull()
    expect(button(name).getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(button(name))
    await settle()
    expect(writes()).toHaveLength(1)
    cleanup()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R10-S4] Clearing', async () => {
  backend()
  await running(['p1', 'i1'])

  press(clear()!)
  await settle()

  expect(writes()).toEqual([{ partId: null, itemId: null }])
  expect(current()).toEqual([])
  expect(clear()).toBeNull()
  expect(document.activeElement).toBe(title())
  expect(focus1().getAttribute('aria-disabled')).toBeNull()
  press(focus1())
  await settle()
  expect(writes()[1]).toEqual({ partId: 'p1', itemId: 'i1' })
})

test('[web-live-lesson/R10-S5] A write in progress', async () => {
  for (const moved of [false, true]) {
    const write = held()
    backend({ put: write.route })
    await running(['p2'])
    const pressed = focus1()

    press(pressed)

    expect(button('Sending…')).toBe(pressed)
    expect(pressed.getAttribute('aria-busy')).toBe('true')
    expect(pressed.disabled).toBe(true)
    for (const other of [
      button('Focus: Практика, item 1'),
      bring1(),
      bring2(),
      clear()!,
    ]) {
      expect(other.disabled).toBe(false)
      fireEvent.click(other)
    }
    await settle()
    expect(writes()).toHaveLength(1)

    const elsewhere = button('End live lesson')
    if (moved) elsewhere.focus()
    // Chrome takes focus off a button that is disabled.
    else dropFocus(pressed)
    const focus = vi.spyOn(pressed, 'focus')
    await write.release()
    // The focus is given back with no scroll.
    expect(focus.mock.calls).toEqual(moved ? [] : [[{ preventScroll: true }]])

    expect(focus1()).toBe(pressed)
    expect(pressed.getAttribute('aria-busy')).toBeNull()
    expect(document.activeElement).toBe(moved ? elsewhere : pressed)
    cleanup()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R10-S6] What was sent is marked without an event', async () => {
  backend()
  await running(null)

  press(focus1())
  await settle()

  expect(current()).toEqual([heading('Разминка'), block('Утро.')])
  expect(badge(focus1())).toBe('In focus')
})

test('[web-live-lesson/R10-S7] An event that arrives before the answer wins', async () => {
  const write = held()
  backend({ put: write.route })
  await running()

  press(focus1())
  changed('p2', 'i3')
  await write.release()

  expect(current()).toEqual([heading('Практика'), block('Без названия.')])
})

test('[web-live-lesson/R10-S8] The part or item has changed', async () => {
  for (const [status, code] of [
    [404, 'NOT_FOUND'],
    [400, 'VALIDATION_FAILED'],
    [409, 'ITEM_TEACHER_ONLY'],
  ] as const) {
    let answer: () => Response | Promise<Response> = () => problem(status, code)
    backend({
      put: () => answer(),
      get: () => Response.json({ partId: 'p2', itemId: null }),
    })
    await running(['p1'])

    pressInChrome(focus1())
    await waitFor(() => expect(alerts()).toEqual([CHANGED]))

    expect(reads()).toHaveLength(1)
    expect(current()).toEqual([heading('Практика')])
    expect(under(focus1())).toBe(CHANGED)
    expect(document.activeElement).toBe(focus1())

    const next = held()
    answer = next.route
    press(bring1())
    expect(alerts()).toEqual([])
    expect(writes()).toHaveLength(2)
    await next.release()
    cleanup()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }

  // A refused "Clear" whose state read finds nothing set.
  backend({ put: () => problem(404, 'NOT_FOUND') })
  await running(['p1', 'i1'])
  pressInChrome(clear()!)
  await waitFor(() => expect(alerts()).toEqual([CHANGED]))
  expect(clear()).toBeNull()
  expect(underHead()).toBe(CHANGED)
  expect(document.activeElement).toBe(title())
})

test('[web-live-lesson/R10-S9] A write that fails otherwise', async () => {
  for (const [put, get] of [
    [() => problem(500, 'INTERNAL_ERROR'), undefined],
    [() => Promise.reject(new TypeError('network')), undefined],
    [() => problem(404, 'NOT_FOUND'), () => problem(500, 'INTERNAL_ERROR')],
  ] as [Route, Route | undefined][]) {
    backend({ put, get })
    await running(['p2'])

    pressInChrome(focus1())
    await waitFor(() => expect(alerts()).toEqual([FAILED]))

    expect(under(focus1())).toBe(FAILED)
    expect(current()).toEqual([heading('Практика')])
    expect(document.activeElement).toBe(focus1())
    press(focus1())
    await settle()
    expect(writes()).toHaveLength(2)

    await waitFor(() => expect(alerts()).toEqual([FAILED]))
    press(clear()!)
    await waitFor(() => expect(writes()).toHaveLength(3))
    await waitFor(() => expect(underHead()).toBe(FAILED))
    expect(alerts()).toEqual([FAILED])
    expect(current()).toEqual([heading('Практика')])
    cleanup()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R10-S10] The session is over at a write', async () => {
  for (const [put, get] of [
    [() => problem(409, 'LIVE_SESSION_ENDED'), undefined],
    [() => problem(404, 'NOT_FOUND'), () => problem(404, 'NOT_FOUND')],
  ] as [Route, Route | undefined][]) {
    backend({ put, get })
    await running()

    press(focus1())

    await screen.findByText(en.live.ended)
    expect(screen.getByRole('link', { name: en.live.toLesson })).toBeTruthy()
    expect(alerts()).toEqual([])
    expect(query(/^(Focus|Bring|Clear)/)).toBeNull()
    expect(document.activeElement).toBe(title())
    cleanup()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R10-S11] The login session ends at a write', async () => {
  backend({ put: () => problem(401, 'UNAUTHENTICATED') })
  await running()

  press(focus1())

  await waitFor(() =>
    expect(screen.getByTestId('where').textContent).toBe('/login'),
  )
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
})

test('[web-live-lesson/R10-S12] The ended live lesson', async () => {
  const gone = () => expect(query(/^(Focus|Bring|Clear|Sending)/)).toBeNull()

  // Ended while a write is pending, whose answer then refuses.
  const write = held(() => problem(404, 'NOT_FOUND'))
  backend({ put: write.route })
  await running(['p1', 'i1'])
  press(button('Bring students here: Практика'))
  sessionEnds()
  gone()
  expect(screen.getByRole('main').querySelector('[aria-current]')).toBeNull()
  await write.release()
  await settle()
  expect(alerts()).toEqual([])
  expect(reads()).toHaveLength(0)
  cleanup()
  fetchMock.mockReset()
  FakeEventSource.instances = []

  // The teacher ends it.
  backend({ routes: { [`${SESSION}/end`]: noContent } })
  await running(['p1', 'i1'])
  press(button('End live lesson'))
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: en.live.end.confirm,
    }),
  )
  await screen.findByText(en.live.ended)
  gone()
  cleanup()
  fetchMock.mockReset()
  FakeEventSource.instances = []

  // Loaded as ended.
  backend({
    routes: {
      [SESSION]: () =>
        Response.json(session({ endedAt: '2026-03-02T10:00:00Z' })),
    },
  })
  open()
  await screen.findByText(en.live.ended)
  gone()
  expect(screen.getByRole('main').querySelector('[aria-current]')).toBeNull()
})

test('[web-live-lesson/R10-S13] Two tabs of the teacher', async () => {
  backend()
  await running(['p1', 'i1'])
  bring1().focus()
  const before = said()

  changed('p2', null)
  expect(current()).toEqual([heading('Практика')])
  changed(null, null)

  expect(current()).toEqual([])
  expect(clear()).toBeNull()
  expect(writes()).toEqual([])
  expect(said()).toEqual(before)
  expect(document.activeElement).toBe(bring1())
})

test('[web-live-lesson/R10-S14] The marks come from the first state too', async () => {
  backend()
  await running(null)

  expect(current()).toEqual([])
  expect(clear()).toBeNull()
  for (const each of [focus1(), bring1()]) {
    expect(each.disabled).toBe(false)
    expect(each.getAttribute('aria-disabled')).toBeNull()
  }
  press(focus1())
  await waitFor(() => expect(writes()).toHaveLength(1))
  press(bring1())
  await waitFor(() => expect(writes()).toHaveLength(2))
  await settle()

  state('p1', 'i1')
  expect(current()).toEqual([heading('Разминка'), block('Утро.')])
  expect(clear()).not.toBeNull()
  cleanup()
  fetchMock.mockReset()
  FakeEventSource.instances = []

  backend()
  await running(null)
  state('p1', 'i1', 's2')
  await settle()
  expect(current()).toEqual([])
  expect(clear()).toBeNull()
})

test('[web-live-lesson/R10-S15] A lost connection', async () => {
  backend()
  await running(['p1', 'i1'])
  bring2().focus()

  vi.useFakeTimers()
  act(() => stream().drop())
  await act(() => vi.advanceTimersByTimeAsync(8_000))
  vi.useRealTimers()

  expect(screen.getByText('Connection lost. Reconnecting…')).toBeTruthy()
  expect(current()).toEqual([heading('Разминка'), block('Утро.')])
  for (const each of [bring1(), bring2(), clear()!]) {
    expect(each.disabled).toBe(false)
    expect(each.getAttribute('aria-disabled')).toBeNull()
  }
  expect(document.activeElement).toBe(bring2())

  press(bring2())
  await settle()
  expect(writes()).toEqual([{ partId: 'p2', itemId: null }])
  expect(current()).toEqual([heading('Практика')])
})

test("[web-live-lesson/R10-S16] The teacher's own success is announced", async () => {
  let answer: () => Response = noContent
  backend({ put: () => answer() })
  await running()
  const region = () => said()

  press(focus1())
  await waitFor(() =>
    expect(region()).toEqual(['Students were brought to: Мой день']),
  )
  press(bring2())
  await waitFor(() =>
    expect(region()).toEqual(['Students were brought to: Практика']),
  )
  press(clear()!)
  await waitFor(() => expect(writes()).toHaveLength(3))
  await settle()
  expect(region()).toEqual([])

  answer = () => problem(500, 'INTERNAL_ERROR')
  press(focus1())
  await waitFor(() => expect(alerts()).toEqual([FAILED]))
  expect(region()).toEqual([])
  changed('p2', 'i3')
  expect(region()).toEqual([])

  // The same place twice: the region is emptied, then written again.
  const second = held()
  backend({ put: second.route })
  press(bring1())
  await second.release()
  expect(region()).toEqual(['Students were brought to: Разминка'])
  changed('p2', null)
  const third = held()
  backend({ put: third.route })
  press(bring1())
  expect(region()).toEqual([])
  await third.release()
  expect(region()).toEqual(['Students were brought to: Разминка'])
})

test('[web-live-lesson/R10-S17] By keyboard', async () => {
  backend()
  await running()

  // A native button in the tab order: Enter is its click.
  expect(focus1().tagName).toBe('BUTTON')
  expect(focus1().tabIndex).toBe(0)
  pressInChrome(focus1())
  await settle()
  expect(writes()).toEqual([{ partId: 'p1', itemId: 'i1' }])
  expect(document.activeElement).toBe(focus1())

  expect(clear()!.tagName).toBe('BUTTON')
  expect(clear()!.tabIndex).toBe(0)
  pressInChrome(clear()!)
  await settle()
  expect(writes()[1]).toEqual({ partId: null, itemId: null })
  expect(document.activeElement).toBe(title())
})

test('[web-live-lesson/R10-S18] The controls in Russian', async () => {
  await setUiLanguage('ru')
  let answer: Route = noContent
  backend({
    put: (init) => answer(init),
    get: () => Response.json({ partId: 'p1', itemId: 'i1' }),
  })
  await running()

  expect(
    screen.getAllByRole('button', { name: /^Привести учеников сюда: / }),
  ).toHaveLength(2)
  expect(button('Привести учеников сюда: Разминка').textContent).toContain(
    'Привести учеников сюда',
  )
  press(button('Выделить: Практика, задание 1'))
  await waitFor(() =>
    expect(said()).toEqual(['Ученики направлены: Практика, задание 1']),
  )
  changed('p1', 'i1')
  expect(screen.getByText('Текущая часть')).toBeTruthy()
  expect(screen.getByText('Выделено')).toBeTruthy()
  expect(button('Снять выделение')).toBeTruthy()

  answer = () => problem(404, 'NOT_FOUND')
  press(button('Привести учеников сюда: Разминка'))
  await waitFor(() =>
    expect(alerts()).toEqual([
      'Эта часть или задание изменились. Обновите страницу.',
    ]),
  )
  answer = () => problem(500, 'INTERNAL_ERROR')
  press(button('Привести учеников сюда: Разминка'))
  await waitFor(() =>
    expect(alerts()).toEqual([
      'Не удалось отправить изменение. Повторите попытку.',
    ]),
  )
  answer = held().route
  press(button('Привести учеников сюда: Разминка'))
  expect(button('Отправка…')).toBeTruthy()
  expect(ru.live.follow.focus).toBe('Выделить')
  expect(button('Выделить: Мой день').textContent).toContain('Выделить')
})

test('[web-live-lesson/R10-S19] A narrow window', async () => {
  await setUiLanguage('ru')
  backend()
  await running(['p1', 'i1'])

  // jsdom has no layout: the rows that have to wrap are the ones that do; the width itself
  // is checked end to end.
  for (const each of screen.getAllByRole('button', {
    name: /^(Привести|Выделить)/,
  })) {
    expect(each.closest(`.${followStyles.row}`)).not.toBeNull()
  }
  expect(button('Снять выделение').parentElement).toBe(
    button(ru.live.end.action).parentElement,
  )
  expect(button('Снять выделение').parentElement!.className).toContain('row')
})

test('[web-live-lesson/R10-S20] "Clear" disappears while it has focus', async () => {
  // The event of another tab, after a press the browser left focused and then not.
  for (const other of [false, true]) {
    backend()
    await running(['p1', 'i1'])
    clear()!.focus()
    if (other) bring1().focus()

    changed(null, null)

    expect(clear()).toBeNull()
    expect(document.activeElement).toBe(other ? bring1() : title())
    cleanup()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }

  // Focus was on no control: it is not taken to the h1.
  backend()
  await running(['p1', 'i1'])
  expect(document.activeElement).not.toBe(title())
  const before = document.activeElement
  changed(null, null)
  expect(document.activeElement).toBe(before)
  cleanup()
  fetchMock.mockReset()
  FakeEventSource.instances = []

  // Its own write, with the event first; Chrome takes focus off the disabled button.
  for (const other of [false, true]) {
    const write = held()
    backend({ put: write.route })
    await running(['p1', 'i1'])
    press(clear()!)
    dropFocus(button('Sending…'))
    if (other) bring1().focus()

    changed(null, null)
    expect(clear()).toBeNull()
    expect(document.activeElement).toBe(other ? bring1() : title())
    await write.release()
    expect(document.activeElement).toBe(other ? bring1() : title())
    cleanup()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R10-S21] "Clear" does not wait for the lesson', async () => {
  const lessons: Record<string, Route>[] = [
    { [PARTS]: held().route },
    { [PARTS]: () => problem(500, 'INTERNAL_ERROR') },
    { [PARTS]: () => problem(404, 'NOT_FOUND') },
    { [PARTS]: () => Response.json([]) },
  ]
  for (const routes of lessons) {
    backend({ routes })
    open()
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
    state('p1', 'i1')

    expect(clear()!.nextElementSibling).toBe(button('End live lesson'))
    press(clear()!)
    await settle()
    expect(writes()).toEqual([{ partId: null, itemId: null }])
    cleanup()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }

  for (const read of [held().route, () => problem(500, 'INTERNAL_ERROR')]) {
    backend({ routes: { [SESSION]: read } })
    open()
    await screen.findByRole('heading', { level: 1 })
    await settle()
    expect(clear()).toBeNull()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-live-lesson/R10-S22] A request that is not answered', async () => {
  for (const [put, get] of [
    [silent, undefined],
    [() => problem(404, 'NOT_FOUND'), silent],
  ] as [Route, Route | undefined][]) {
    backend({ put, get })
    await running(['p2'])
    vi.useFakeTimers()

    press(focus1())
    await act(() => vi.advanceTimersByTimeAsync(9_999))
    expect(alerts()).toEqual([])
    expect(button('Sending…').disabled).toBe(true)
    await act(() => vi.advanceTimersByTimeAsync(1))

    const request = (get ? reads() : requests('PUT'))[0][1] as RequestInit
    expect(request.signal!.aborted).toBe(true)
    expect(alerts()).toEqual([FAILED])
    expect(under(focus1())).toBe(FAILED)
    expect(current()).toEqual([heading('Практика')])
    press(bring1())
    expect(writes()).toHaveLength(2)

    changed('p1', 'i1')
    expect(current()).toEqual([heading('Разминка'), block('Утро.')])
    await act(() => vi.advanceTimersByTimeAsync(20_000))
    vi.useRealTimers()
    cleanup()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R10-S23] A state read that is older than an event', async () => {
  const read = held(() => Response.json({ partId: 'p1', itemId: 'i1' }))
  backend({ put: () => problem(404, 'NOT_FOUND'), get: read.route })
  await running()

  press(focus1())
  await waitFor(() => expect(reads()).toHaveLength(1))
  changed('p2', 'i3')
  await read.release()

  await waitFor(() => expect(alerts()).toEqual([CHANGED]))
  expect(current()).toEqual([heading('Практика'), block('Без названия.')])
})

// Items of a hidden part are teacher-only on the live page (web-content-structure R31).

const HIDDEN_MARK = en.parts.hidden.mark
const PART_HIDDEN = en.live.follow.partHidden

// The parts read that answers each list in turn, the last one from then on; `null` fails.
function partsInTurn(...lists: (ReturnType<typeof part>[] | null)[]): Route {
  let count = 0
  return () => {
    const list = lists[Math.min(count++, lists.length - 1)]
    return list ? Response.json(list) : problem(500, 'INTERNAL_ERROR')
  }
}
const visible = () => [part('p1', 'Разминка', 1), part('p2', 'Практика', 2)]
const concealed = (of: ReturnType<typeof part>) => ({ ...of, hidden: true })
// The second part was hidden and renamed in another tab.
const secondHidden = () => [
  part('p1', 'Разминка', 1),
  concealed(part('p2', 'Новое название', 2)),
]

const sectionOf = (name: string) => heading(name).parentElement!
const texts = (name: string) =>
  Array.from(sectionOf(name).children, (each) => each.textContent)
// The part is its heading, described by the mark, and what stands under the mark.
function expectHiddenPart(name: string, ...alert: string[]) {
  expect(texts(name)).toEqual([name, HIDDEN_MARK + alert.join('')])
  expect(within(sectionOf(name)).queryAllByRole('button')).toEqual([])
  expect(
    document.getElementById(heading(name).getAttribute('aria-describedby')!)
      ?.textContent,
  ).toBe(HIDDEN_MARK)
}
const focusSecond = () => button('Focus: Практика, item 1')

test('[web-content-structure/R31-S4] The live page keeps the heading of a hidden part only', async () => {
  const lists = [
    [
      part('p1', 'Разминка', 1),
      concealed(part('p2', 'Практика', 2)),
      part('p3', 'Итоги', 3),
    ],
    [
      concealed(part('p1', 'Разминка', 1)),
      concealed(part('p2', 'Практика', 2)),
      concealed(part('p3', 'Итоги', 3)),
    ],
  ]
  for (const [run, list] of lists.entries()) {
    backend({
      routes: {
        [PARTS]: () => Response.json(list),
        [`${PARTS}/p3/items`]: () => Response.json([]),
      },
    })
    open()
    await screen.findByRole('heading', { level: 2, name: 'Итоги' })
    await waitFor(() => expect(screen.queryByText(en.ui.loading)).toBeNull())
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
    state()

    expectHiddenPart('Практика')
    expect(screen.queryByText('Без названия.')).toBeNull()
    if (run === 0) {
      expect(screen.getByText('Утро.')).toBeTruthy()
      expect(bring1()).toBeTruthy()
      expect(focus1()).toBeTruthy()
      expect(
        within(sectionOf('Итоги')).getByText(en.studentLesson.partEmpty),
      ).toBeTruthy()
      expect(button('Bring students here: Итоги')).toBeTruthy()
      expect(sectionOf('Разминка').textContent).not.toContain(HIDDEN_MARK)
    } else {
      expectHiddenPart('Разминка')
      expectHiddenPart('Итоги')
      expect(screen.queryByText('Утро.')).toBeNull()
      expect(screen.queryByText(en.studentLesson.partEmpty)).toBeNull()
    }
    cleanup()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-content-structure/R31-S6] Following a part that was hidden meanwhile', async () => {
  for (const moved of [false, true]) {
    const read = held(() => Response.json(secondHidden()))
    let count = 0
    let answer: Route = () => problem(409, 'PART_HIDDEN')
    backend({
      put: (init) => answer(init),
      routes: {
        [PARTS]: () =>
          count++ === 0 ? Response.json(visible()) : read.route(),
      },
    })
    await running(['p1'])

    pressInChrome(bring2())
    await waitFor(() => expect(count).toBe(2))
    if (moved) bring1().focus()
    await read.release()
    await waitFor(() => expect(alerts()).toEqual([PART_HIDDEN]))

    // The title stays, the other part keeps its items.
    expectHiddenPart('Практика', PART_HIDDEN)
    expect(screen.queryByText('Новое название')).toBeNull()
    expect(screen.queryByText('Без названия.')).toBeNull()
    expect(screen.getByText('Утро.')).toBeTruthy()
    expect(focus1()).toBeTruthy()
    expect(document.activeElement).toBe(moved ? bring1() : heading('Практика'))

    const next = held()
    answer = next.route
    press(focus1())
    expect(alerts()).toEqual([])
    expect(writes()).toHaveLength(2)
    await next.release()
    cleanup()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }

  // The parts read fails.
  backend({
    put: () => problem(409, 'PART_HIDDEN'),
    routes: { [PARTS]: partsInTurn(visible(), null) },
  })
  await running(['p1'])

  pressInChrome(bring2())
  await waitFor(() => expect(alerts()).toEqual([FAILED]))
  expect(under(bring2())).toBe(FAILED)
  expect(screen.getByText('Без названия.')).toBeTruthy()
  expect(focusSecond()).toBeTruthy()
  expect(screen.queryByText(HIDDEN_MARK)).toBeNull()
  expect(current()).toEqual([heading('Разминка')])
  expect(document.activeElement).toBe(bring2())
})

test('[web-content-structure/R31-S7] Focusing an item of a part that was hidden, or an item hidden alone', async () => {
  for (const [second, message] of [
    [secondHidden(), PART_HIDDEN],
    [visible(), CHANGED],
    [null, FAILED],
  ] as const) {
    backend({
      put: () => problem(409, 'ITEM_TEACHER_ONLY'),
      get: () => Response.json({ partId: 'p2', itemId: null }),
      routes: {
        [PARTS]: partsInTurn(visible(), second ? [...second] : null),
      },
    })
    await running(['p1'])

    pressInChrome(focusSecond())
    await waitFor(() => expect(alerts()).toEqual([message]))

    expect(reads()).toHaveLength(1)
    if (message === PART_HIDDEN) {
      expectHiddenPart('Практика', PART_HIDDEN)
      expect(screen.queryByText('Без названия.')).toBeNull()
      expect(screen.getByText('Утро.')).toBeTruthy()
      expect(document.activeElement).toBe(heading('Практика'))
      press(bring1())
      expect(alerts()).toEqual([])
      await settle()
    } else {
      expect(under(focusSecond())).toBe(message)
      expect(screen.getByText('Без названия.')).toBeTruthy()
      expect(screen.queryByText(HIDDEN_MARK)).toBeNull()
      // Only a read that could tell what was refused moves the marks.
      expect(current()).toEqual([
        heading(message === CHANGED ? 'Практика' : 'Разминка'),
      ])
      expect(document.activeElement).toBe(focusSecond())
    }
    cleanup()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-content-structure/R31-S7] The refusal of a hidden part does not wait for the session read', async () => {
  for (const run of ['answered', 'gone', 'event', 'press'] as const) {
    const late = held(() =>
      run === 'gone'
        ? problem(404)
        : Response.json({ partId: 'p2', itemId: null }),
    )
    let answer: Route = () => problem(409, 'ITEM_TEACHER_ONLY')
    backend({
      put: (init) => answer(init),
      get: late.route,
      routes: { [PARTS]: partsInTurn(visible(), secondHidden()) },
    })
    await running(['p1'])

    pressInChrome(focusSecond())

    // The message and the focus are there while the session read is held.
    await waitFor(() => expect(alerts()).toEqual([PART_HIDDEN]))
    expectHiddenPart('Практика', PART_HIDDEN)
    expect(document.activeElement).toBe(heading('Практика'))
    const alert = screen.getByRole('alert')
    if (run === 'event') {
      await act(async () =>
        stream().emit('state-changed', { partId: 'p1', itemId: null }),
      )
    }
    // The next press is taken.
    if (run === 'press') {
      answer = () => new Response(null, { status: 204 })
      press(focus1())
      expect(writes()).toHaveLength(2)
      await settle()
    } else if (run === 'answered') {
      bring1().focus()
    }

    await late.release()
    await settle()

    if (run === 'gone') {
      // A 404 of the late read still ends the lesson.
      await screen.findByText(en.live.ended)
      expect(
        screen.queryByRole('button', { name: /^Bring students here/ }),
      ).toBeNull()
    } else if (run === 'answered') {
      // What it says is applied, the alert stays as it was and the focus is not moved.
      await waitFor(() => expect(current()).toEqual([heading('Практика')]))
      expect(screen.getByRole('alert')).toBe(alert)
      expect(alerts()).toEqual([PART_HIDDEN])
      expect(document.activeElement).toBe(bring1())
    } else {
      // An event or a press of meanwhile is newer and is not undone.
      expect(current()).toEqual(
        run === 'press'
          ? [heading('Разминка'), block('Утро.')]
          : [heading('Разминка')],
      )
      expect(alerts()).toEqual(run === 'press' ? [] : [PART_HIDDEN])
    }
    cleanup()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R10-S24] A part that is refused as hidden and read as not hidden', async () => {
  for (const [earlier, moved] of [
    [false, false],
    [false, true],
    [true, false],
  ]) {
    const first = concealed(part('p1', 'Разминка', 1))
    const list = earlier ? [first, part('p2', 'Практика', 2)] : visible()
    const read = held(() => Response.json(list))
    let count = 0
    let hold = false
    let answer: Route = () => problem(409, 'PART_HIDDEN')
    backend({
      put: (init) => answer(init),
      routes: {
        [PARTS]: () => {
          if (count++ === 0) return Response.json(visible())
          return hold ? read.route() : Response.json(list)
        },
      },
    })
    await running(['p1', 'i1'])
    if (earlier) {
      pressInChrome(bring1())
      await waitFor(() => expect(alerts()).toEqual([PART_HIDDEN]))
    }

    hold = true
    const write = held(() => problem(409, 'PART_HIDDEN'))
    answer = write.route
    pressInChrome(bring2())
    // The press removes the earlier part's alert as the write is sent.
    expect(alerts()).toEqual([])
    await write.release()
    if (moved) focusSecond().focus()
    await read.release()
    await waitFor(() => expect(alerts()).toEqual([FAILED]))

    expect(under(bring2())).toBe(FAILED)
    expect(screen.getByText('Без названия.')).toBeTruthy()
    expect(focusSecond()).toBeTruthy()
    expect(sectionOf('Практика').textContent).not.toContain(HIDDEN_MARK)
    expect(current()).toEqual(
      // The marks stay; a hidden part has its heading only.
      earlier ? [heading('Разминка')] : [heading('Разминка'), block('Утро.')],
    )
    expect(document.activeElement).toBe(moved ? focusSecond() : bring2())

    const next = held()
    answer = next.route
    press(bring2())
    expect(alerts()).toEqual([])
    await next.release()
    cleanup()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})
