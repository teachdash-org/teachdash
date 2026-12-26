import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest'
import { App } from '../App'
import { onCaughtError } from '../caughtError'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import { FakeEventSource } from '../test-eventsource'
import { setShortNarrow, setWide } from '../test-viewport'
import barStyles from '../ui/FollowBar.module.css'
import markStyles from '../ui/FollowMark.module.css'
import lessonItemStyles from '../ui/LessonItem.module.css'
import {
  collapse,
  restoreLayout,
  select,
  stubLayout,
} from '../ui/translateTestSupport'

// The student's page following the teacher (web-live-lesson R11, R12).

// The real read, not the default of `test-setup.ts`.
vi.unmock('../api/liveSessions')

// jsdom has no layout: the menu's placement would find its opener off screen. A test that
// lays out the rectangles itself asks for the real one.
const placement = vi.hoisted(() => ({ real: false }))
vi.mock('../ui/overlayPosition', async (importActual) => {
  const actual = await importActual<typeof import('../ui/overlayPosition')>()
  return {
    ...actual,
    watchOverlayPosition: (
      ...args: Parameters<typeof actual.watchOverlayPosition>
    ) => (placement.real ? actual.watchOverlayPosition(...args) : () => {}),
  }
})

const fetchMock = vi.fn()
const scrollIntoView = vi.fn()

beforeEach(() => {
  FakeEventSource.instances = []
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('EventSource', FakeEventSource)
  Element.prototype.scrollIntoView = scrollIntoView
})

afterEach(async () => {
  cleanup()
  placement.real = false
  vi.useRealTimers()
  fetchMock.mockReset()
  scrollIntoView.mockReset()
  vi.unstubAllGlobals()
  delete (Element.prototype as Partial<Element>).scrollIntoView
  localStorage.clear()
  sessionStorage.clear()
  await setUiLanguage('en')
})

type Handler = (init?: RequestInit) => Response | Promise<Response>

const problem = (status: number) =>
  new Response(JSON.stringify({ status, code: 'X' }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
const noContent = () => new Response(null, { status: 204 })

function gate(answer: Handler) {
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

const session = (changes: Record<string, unknown> = {}) => ({
  id: 's1',
  courseId: 'c1',
  lessonId: 'l1',
  lessonTitle: 'Прошедшее время',
  teacherName: 'Анна Петрова',
  startedAt: '2026-03-02T09:00:00Z',
  ...changes,
})

const freeText = (id: string, title: string | null) => ({
  id,
  type: 'free-text',
  title,
  content: { prompt: 'Напишите.', maxLength: 100 },
})
const PARTS = [
  {
    id: 'p1',
    title: 'Разминка',
    items: [freeText('i1', 'Мой день'), freeText('i2', 'Мой вечер')],
  },
  { id: 'p2', title: 'Практика', items: [freeText('i3', null)] },
]
const lesson =
  (id: string, parts: unknown[] = PARTS) =>
  () =>
    Response.json({ id, title: 'Прошедшее время', parts })

const SESSION = 'student/live-session'
const LESSON = 'student/courses/c1/lessons/l1'
const ANSWERS = `${LESSON}/answers`
const LESSON2 = 'student/courses/c1/lessons/l2'
const PAGE = '/student/live'

function backend(routes: Record<string, Handler> = {}) {
  const all: Record<string, Handler> = {
    me: () =>
      Response.json({
        id: '1',
        name: 'Sam Student',
        email: 's@example.com',
        role: 'STUDENT',
        timeZone: 'UTC',
        nativeLanguage: 'en',
      }),
    languages: () => Response.json([{ code: 'en', content: false }]),
    'student/courses': () =>
      Response.json([
        {
          id: 'c1',
          title: 'Русский A2',
          instructionLanguage: 'en',
          targetLanguage: 'ru',
        },
      ]),
    [SESSION]: () => Response.json(session()),
    [LESSON]: lesson('l1'),
    [ANSWERS]: () => Response.json([]),
    [LESSON2]: lesson('l2'),
    [`${LESSON2}/answers`]: () => Response.json([]),
    ...routes,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const handler = all[String(url).replace('/api/', '').split('?')[0]]
    return Promise.resolve(handler ? handler(init) : problem(404))
  })
}

const calls = (path: string) =>
  fetchMock.mock.calls.filter(
    (call) => String(call[0]).split('?')[0] === `/api/${path}`,
  )

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function open({ wide = true }: { wide?: boolean } = {}) {
  setWide(wide)
  return render(
    <MemoryRouter initialEntries={[PAGE]}>
      <App />
      <Where />
    </MemoryRouter>,
    { onCaughtError },
  )
}

const h1 = () => screen.getByRole('heading', { level: 1 })
const stream = () =>
  FakeEventSource.instances[FakeEventSource.instances.length - 1]
const connected = () =>
  waitFor(() => expect(FakeEventSource.instances.length).toBeGreaterThan(0))

type Place = [partId: string | null, itemId: string | null]
const NOTHING: Place = [null, null]
const I1: Place = ['p1', 'i1']
const I2: Place = ['p1', 'i2']
const I3: Place = ['p2', 'i3']
const P1: Place = ['p1', null]
const P2: Place = ['p2', null]

async function sendState([partId, itemId]: Place = NOTHING, sessionId = 's1') {
  await connected()
  await act(async () =>
    stream().emit('state', {
      sessionId,
      lessonId: 'l1',
      endedAt: null,
      partId,
      itemId,
      presence: { teacherConnected: true },
    }),
  )
}
const change = ([partId, itemId]: Place) =>
  act(async () => stream().emit('state-changed', { partId, itemId }))
const end = () =>
  act(async () =>
    stream().emit('ended', {
      sessionId: 's1',
      endedAt: '2026-03-02T10:00:00Z',
    }),
  )

const checkbox = (name: string = en.live.follow.following) =>
  screen.getByRole('checkbox', { name }) as HTMLInputElement
const goButton = () =>
  screen.queryByRole('button', { name: en.live.follow.goToTeacher })
const lessonShown = () => screen.findByRole('heading', { name: 'Мой вечер' })

// The running page with its lesson shown and the first `state`.
async function running(
  place: Place = NOTHING,
  routes: Record<string, Handler> = {},
  options: { wide?: boolean } = {},
) {
  backend(routes)
  const view = open(options)
  await lessonShown()
  await sendState(place)
  return view
}

// The heading of a part, and an item's block by its title or by its place in the lesson.
const partHeading = (name: string) =>
  screen.getByRole('heading', { level: 2, name })
const itemBlock = (title: string) =>
  screen
    .getByRole('heading', { level: 3, name: title })
    .closest<HTMLElement>(`.${lessonItemStyles.item}`)!
const untitledBlock = () =>
  partHeading('Практика')
    .closest('section')!
    .querySelector<HTMLElement>(`.${lessonItemStyles.item}`)!
const field = (title: string) =>
  within(itemBlock(title)).getByRole('textbox') as HTMLTextAreaElement

// The blocks the page was moved to, in order. A focused control that is scrolled clear of the
// bars asks for 'nearest' and is not a move.
const moves = () =>
  scrollIntoView.mock.calls.flatMap((call, index) =>
    (call[0] as ScrollIntoViewOptions).block === 'start'
      ? [scrollIntoView.mock.contexts[index] as HTMLElement]
      : [],
  )

const badges = () => screen.queryAllByText(en.live.follow.teacherHere)

// The one highlighted block: `aria-current`, with the badge and nothing else marked.
function expectHighlight(block: HTMLElement) {
  const current = [...document.querySelectorAll('main [aria-current]')]
  expect(current).toEqual([block])
  expect(block.getAttribute('aria-current')).toBe('true')
  expect(badges()).toHaveLength(1)
  const mark = badges()[0].closest(
    `.${markStyles.item}, .${markStyles.part}`,
  ) as HTMLElement
  // In the block itself, or right after the heading.
  expect(
    block.tagName === 'H2' ? mark.previousElementSibling : mark.parentElement,
  ).toBe(block)
}
function expectNoHighlight() {
  expect(document.querySelectorAll('main [aria-current]')).toHaveLength(0)
  expect(badges()).toHaveLength(0)
}

// The follow status region: the hidden one, outside the head's notice.
const region = () =>
  [...document.querySelectorAll('main > [role="status"]')].at(-1) as HTMLElement
const moved = (place: string) =>
  en.live.follow.moved.replace('{{place}}', place)

const PART_ITEM = `Практика, ${en.live.follow.itemNumber.replace('{{number}}', '1')}`

test('[web-live-lesson/R11-S1] following a focused item', async () => {
  await running()
  const focused = field('Мой день')
  focused.focus()
  scrollIntoView.mockClear()

  await change(I2)

  expect(moves()).toEqual([itemBlock('Мой вечер')])
  expect(scrollIntoView.mock.calls.at(-1)![0]).toEqual({
    block: 'start',
    behavior: 'instant',
  })
  expectHighlight(itemBlock('Мой вечер'))
  expect(region().textContent).toBe(moved('Мой вечер'))
  expect(document.activeElement).toBe(focused)

  await change(I3)

  expectHighlight(untitledBlock())
  expect(region().textContent).toBe(moved(PART_ITEM))
})

test('[web-live-lesson/R11-S2] a part without an item', async () => {
  await running()

  await change(P2)

  expect(moves()).toEqual([partHeading('Практика')])
  expectHighlight(partHeading('Практика'))
  expect(untitledBlock().getAttribute('aria-current')).toBeNull()
  expect(region().textContent).toBe(moved('Практика'))
})

test('[web-live-lesson/R11-S3] quick changes', async () => {
  await running()

  await act(async () => {
    for (const [partId, itemId] of [I1, I2, I3]) {
      stream().emit('state-changed', { partId, itemId })
    }
  })

  expectHighlight(untitledBlock())
  expect(moves().at(-1)).toBe(untitledBlock())
  expect(region().textContent).toBe(moved(PART_ITEM))
})

test('[web-live-lesson/R11-S3] the same text is cleared before it is said again', async () => {
  await running()
  await change(['p2', 'added'])
  expect(region().textContent).toBe(moved('Практика'))
  const texts: string[] = []
  const observer = new MutationObserver(() =>
    texts.push(region().textContent ?? ''),
  )
  observer.observe(region(), {
    childList: true,
    subtree: true,
    characterData: true,
  })
  onTestFinished(() => observer.disconnect())

  await change(P2)

  await waitFor(() => expect(region().textContent).toBe(moved('Практика')))
  expect(texts).toEqual(['', moved('Практика')])
})

test('[web-live-lesson/R11-S4] the page moves under a student who types', async () => {
  await running()
  const focused = field('Мой день')
  focused.focus()
  fireEvent.change(focused, { target: { value: 'Я читал' } })

  await change(I3)

  expect(moves()).toEqual([untitledBlock()])
  expect(document.activeElement).toBe(focused)
  expect(field('Мой день')).toBe(focused)
  expect(focused.value).toBe('Я читал')
  expect(calls(LESSON)).toHaveLength(1)
})

test('[web-live-lesson/R11-S4] the page moves under an open dialog', async () => {
  await running(NOTHING, {
    [ANSWERS]: () =>
      Response.json([
        {
          itemId: 'i1',
          answer: { text: 'Я читал' },
          result: 'unchecked',
          units: [],
          submittedAt: '2026-03-02T09:10:00Z',
          checkedAt: null,
          commentedAt: null,
          comment: null,
          locked: false,
        },
      ]),
  })
  const opener = screen.getByRole('button', {
    name: en.studentLesson.restart.item.actionFor.replace(
      '{{title}}',
      'Мой день',
    ),
  })
  opener.focus()
  fireEvent.click(opener)
  const dialog = screen.getByRole('dialog')
  const focused = document.activeElement

  await change(I3)

  expect(moves()).toEqual([untitledBlock()])
  expect(screen.getByRole('dialog')).toBe(dialog)
  expect(dialog.hasAttribute('open')).toBe(true)
  expect(document.activeElement).toBe(focused)
})

class FakeRecorder extends EventTarget {
  static instances: FakeRecorder[] = []
  static isTypeSupported = () => true
  state: 'inactive' | 'recording' = 'inactive'
  mimeType = 'audio/webm'
  constructor() {
    super()
    FakeRecorder.instances.push(this)
  }
  start() {
    this.state = 'recording'
    this.dispatchEvent(new Event('start'))
  }
  stop = vi.fn(() => {
    this.state = 'inactive'
    this.dispatchEvent(new Event('stop'))
  })
}

test('[web-live-lesson/R11-S4] the page moves while a recording runs', async () => {
  FakeRecorder.instances = []
  vi.stubGlobal('MediaRecorder', FakeRecorder)
  const track = Object.assign(new EventTarget(), { stop: vi.fn() })
  Object.defineProperty(navigator, 'mediaDevices', {
    value: {
      getUserMedia: () => Promise.resolve({ getTracks: () => [track] }),
    },
    configurable: true,
  })
  onTestFinished(() => {
    Reflect.deleteProperty(navigator, 'mediaDevices')
  })
  await running(NOTHING, {
    [LESSON]: lesson('l1', [
      {
        ...PARTS[0],
        items: [
          {
            id: 'v1',
            type: 'voice-recording',
            title: 'Голос',
            content: { prompt: 'Расскажите.', timeLimitSeconds: 60 },
          },
          freeText('i2', 'Мой вечер'),
        ],
      },
      PARTS[1],
    ]),
  })
  const record = await screen.findByRole('button', {
    name: en.items.voiceRecording.record,
  })
  await act(async () => fireEvent.click(record))
  expect(FakeRecorder.instances[0].state).toBe('recording')
  const focused = document.activeElement

  await change(I3)

  expect(moves()).toEqual([untitledBlock()])
  expect(FakeRecorder.instances).toHaveLength(1)
  expect(FakeRecorder.instances[0].state).toBe('recording')
  expect(FakeRecorder.instances[0].stop).not.toHaveBeenCalled()
  expect(track.stop).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(focused)
})

test('[web-live-lesson/R11-S5] a target that is not on the page', async () => {
  await running()
  await change(I1)
  scrollIntoView.mockClear()

  await change(['p2', 'added'])

  expect(moves()).toEqual([partHeading('Практика')])
  expectHighlight(partHeading('Практика'))
  expect(region().textContent).toBe(moved('Практика'))
  scrollIntoView.mockClear()

  await change(['added', null])

  expectNoHighlight()
  expect(moves()).toEqual([])
  expect(region().textContent).toBe('')
  expect(goButton()).toBeNull()
  expect(calls(LESSON)).toHaveLength(1)
  expect(calls(ANSWERS).length).toBeLessThanOrEqual(2)
})

test('[web-live-lesson/R11-S6] turning following off', async () => {
  await running()
  await change(I1)
  checkbox().focus()

  fireEvent.click(checkbox())

  expect(checkbox().checked).toBe(false)
  expect(document.activeElement).toBe(checkbox())
  expect(goButton()).toBeNull()
  scrollIntoView.mockClear()

  await change(I2)

  expect(moves()).toEqual([])
  expect(region().textContent).toBe('')
  expectHighlight(itemBlock('Мой вечер'))
  expect(goButton()).not.toBeNull()

  await change(I1)

  expect(goButton()).toBeNull()
  expect(moves()).toEqual([])
})

// Following off, the teacher moved to `place`, "Go" offered.
async function away(place: Place) {
  await running()
  await change(I1)
  fireEvent.click(checkbox())
  await change(place)
  scrollIntoView.mockClear()
}

test.each([
  ['a titled item', I2, 'Мой вечер', () => itemBlock('Мой вечер')],
  ['an item without a title', I3, PART_ITEM, untitledBlock],
])(
  "[web-live-lesson/R11-S7] going to the teacher's place: %s",
  async (_name, place, name, block) => {
    await away(place)

    fireEvent.click(goButton()!)

    expect(moves()).toEqual([block()])
    expect(document.activeElement).toBe(block())
    expect(screen.getByRole('group', { name })).toBe(block())
    expect(goButton()).toBeNull()
    expect(checkbox().checked).toBe(false)
    expect(region().textContent).toBe('')
  },
)

test("[web-live-lesson/R11-S7] going to the teacher's part", async () => {
  await away(P2)

  fireEvent.click(goButton()!)

  expect(document.activeElement).toBe(partHeading('Практика'))
  expect(moves()).toEqual([partHeading('Практика')])
  expect(goButton()).toBeNull()
})

test('[web-live-lesson/R11-S8] turning following on again', async () => {
  await away(I2)
  checkbox().focus()

  fireEvent.click(checkbox())

  expect(moves()).toEqual([itemBlock('Мой вечер')])
  expect(document.activeElement).toBe(checkbox())
  expect(goButton()).toBeNull()
  expect(region().textContent).toBe('')

  // Only scrolled away while the teacher stayed.
  scrollIntoView.mockClear()
  fireEvent.click(checkbox())
  fireEvent.click(checkbox())
  expect(moves()).toEqual([itemBlock('Мой вечер')])
})

test.each([
  ['no part set', NOTHING],
  ['a part not on the page', ['added', null] as Place],
])(
  '[web-live-lesson/R11-S8] turning following on with %s',
  async (_name, place) => {
    await away(place)

    fireEvent.click(checkbox())

    expect(checkbox().checked).toBe(true)
    expect(moves()).toEqual([])
    expect(goButton()).toBeNull()
  },
)

test('[web-live-lesson/R11-S9] scrolling away while following', async () => {
  await running()
  await change(I2)
  scrollIntoView.mockClear()

  fireEvent.scroll(window)

  expect(goButton()).toBeNull()
  await change(I3)
  expect(moves()).toEqual([untitledBlock()])
})

test('[web-live-lesson/R11-S10] the checkbox is not stored', async () => {
  const view = await running()
  const stored = () => [{ ...localStorage }, { ...sessionStorage }]
  const before = stored()
  fireEvent.click(checkbox())
  expect(checkbox().checked).toBe(false)

  expect(stored()).toEqual(before)
  view.unmount()
  FakeEventSource.instances = []
  await running()
  expect(checkbox().checked).toBe(true)
})

test('[web-live-lesson/R11-S11] the bar, before and after the first state', async () => {
  backend()
  open()
  await lessonShown()

  const check = () => {
    const bar = checkbox().closest<HTMLElement>(`.${barStyles.bar}`)!
    expect(checkbox().checked).toBe(true)
    expect(within(bar).queryByRole('button')).toBeNull()
    expect(bar.hasAttribute('data-bottom-bar')).toBe(true)
    // The last thing in the page, so it stands at the end of a short lesson.
    expect(bar.parentElement!.tagName).toBe('MAIN')
    expect(bar.nextElementSibling).toBeNull()
  }
  check()
  await sendState()
  check()

  const css = readFileSync(
    join(process.cwd(), 'src/ui/FollowBar.module.css'),
    'utf8',
  )
  expect(css).toMatch(/\.bar \{\s*position: sticky;/)
  expect(css).toMatch(
    /max-width: 63\.999rem[\s\S]*var\(--tabbar-occupied-height\) \+ var\(--live-bar-height\)/,
  )
})

test.each([
  [
    'the session is loading',
    { [SESSION]: () => new Promise<Response>(() => {}) },
  ],
  [
    'the lesson is loading',
    { [LESSON]: () => new Promise<Response>(() => {}) },
  ],
  ['the session read failed', { [SESSION]: () => problem(500) }],
  ['the lesson read failed', { [LESSON]: () => problem(500) }],
  ['there is no live lesson', { [SESSION]: noContent }],
  ['the lesson is not available', { [LESSON]: () => problem(404) }],
  ['the lesson has no parts', { [LESSON]: lesson('l1', []) }],
] as [string, Record<string, Handler>][])(
  '[web-live-lesson/R11-S11] no bar while %s',
  async (name, routes) => {
    backend(routes)
    open()
    await screen.findByRole('heading', { level: 1 })
    if (!name.includes('loading')) {
      await waitFor(() => expect(screen.queryByText(en.ui.loading)).toBeNull())
    }

    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(document.querySelector('[data-bottom-bar]')).toBeNull()
  },
)

test('[web-live-lesson/R11-S12] the live lesson ends', async () => {
  await away(I2)
  goButton()!.focus()

  await end()

  expect(screen.queryByRole('checkbox')).toBeNull()
  expect(goButton()).toBeNull()
  expectNoHighlight()
  expect(document.querySelector('[data-bottom-bar]')).toBeNull()
  expect(document.documentElement.style.scrollPaddingBottom).toBe('')
  expect(document.activeElement).toBe(h1())
  expect(moves()).toEqual([])
  expect(region().textContent).toBe('')

  await act(async () => stream().emitLate('state-changed', I3))
  expectNoHighlight()
  expect(screen.queryByRole('checkbox')).toBeNull()
})

test('[web-live-lesson/R11-S13] a lost connection', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  await away(I2)

  await act(async () => stream().drop())
  await act(() => vi.advanceTimersByTimeAsync(8_000))

  expect(screen.getByText(en.liveStream.lost)).not.toBeNull()
  expectHighlight(itemBlock('Мой вечер'))
  expect(checkbox().disabled).toBe(false)
  expect(goButton()!.matches(':disabled')).toBe(false)
  expect(goButton()!.getAttribute('aria-disabled')).toBeNull()
})

test('[web-live-lesson/R11-S14] by keyboard', async () => {
  await running(I2)
  // Native controls, in the order of the page: nothing takes them out of the tab order, and
  // the browser turns Space and Enter into these clicks.
  expect(checkbox().tagName).toBe('INPUT')
  expect(checkbox().tabIndex).toBe(0)
  checkbox().focus()
  fireEvent.click(checkbox())
  expect(checkbox().checked).toBe(false)

  await change(P2)

  const go = goButton()!
  expect(go.tagName).toBe('BUTTON')
  expect(go.tabIndex).toBe(0)
  expect(
    checkbox().compareDocumentPosition(go) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  go.focus()
  scrollIntoView.mockClear()
  fireEvent.click(go)
  expect(moves()).toEqual([partHeading('Практика')])
  expect(document.activeElement).toBe(partHeading('Практика'))
})

test('[web-live-lesson/R11-S15] following in Russian', async () => {
  await setUiLanguage('ru')
  await running(I1)
  const following = () => checkbox('Следовать за учителем')
  fireEvent.click(following())
  await change(I2)

  const raw = JSON.parse(
    readFileSync(join(process.cwd(), 'src/i18n/ru.json'), 'utf8'),
  ) as { live: { follow: { goToTeacher: string } } }
  expect(raw.live.follow.goToTeacher).toBe('Перейти к\u00a0месту учителя')
  expect(
    screen.getByRole('button', { name: 'Перейти к месту учителя' }),
  ).not.toBeNull()
  expect(screen.getByText('Учитель здесь')).not.toBeNull()

  fireEvent.click(following())
  await change(I3)

  expect(region().textContent).toBe('Учитель перешёл: Практика, задание 1')
})

test('[web-live-lesson/R11-S16] the bar on a phone is above the tab bar', async () => {
  await running(I1, {}, { wide: false })
  fireEvent.click(checkbox())
  await change(I2)

  const bar = goButton()!.closest<HTMLElement>(`.${barStyles.bar}`)!
  expect(bar.hasAttribute('data-bottom-bar')).toBe(true)
  expect(document.documentElement.style.scrollPaddingBottom).toContain(
    'var(--tabbar-occupied-height)',
  )
})

test('[web-live-lesson/R11-S17] a very small window', async () => {
  setShortNarrow(true)
  await running(I1, {}, { wide: false })

  const bar = checkbox().closest<HTMLElement>(`.${barStyles.bar}`)!
  expect(bar.hasAttribute('data-bottom-bar')).toBe(false)
  expect(document.documentElement.style.scrollPaddingBottom).toBe('')
  expect(
    readFileSync(join(process.cwd(), 'src/ui/FollowBar.module.css'), 'utf8'),
  ).toMatch(
    /@media \(width < 40rem\) and \(max-height: 30rem\) \{\s*\.bar \{\s*position: static;/,
  )
})

test('[web-live-lesson/R11-S18] the badge is in no translated text, and the bar is marked', async () => {
  await running(NOTHING, {
    me: () =>
      Response.json({
        id: '1',
        name: 'Sam Student',
        email: 's@example.com',
        role: 'STUDENT',
        timeZone: 'UTC',
        nativeLanguage: 'en',
      }),
    [LESSON]: lesson('l1', [
      {
        id: 'p1',
        title: 'Разминка',
        items: [
          {
            id: 't1',
            type: 'theory',
            title: 'Яблоки',
            content: { text: 'Я люблю зелёные яблоки.' },
          },
          freeText('i2', 'Мой вечер'),
        ],
      },
    ]),
  })
  await change(['p1', 't1'])
  await screen.findByRole('link', { name: 'Back: Русский A2' })
  const badge = badges()[0]
  expect(
    checkbox().closest(`.${barStyles.bar}`)!.hasAttribute('data-bottom-bar'),
  ).toBe(true)
  // The badge is the app's own and outside the marked text: no translation holds its words.
  expect(badge.closest('[data-translate]')).toBeNull()
  expect(badge.closest('[data-translate-ui]')).not.toBeNull()
  const title = screen.getByRole('heading', { level: 3, name: 'Яблоки' })
  onTestFinished(restoreLayout)
  stubLayout()
  const offered = () => screen.queryByRole('button', { name: 'Translate' })

  // A selection that starts in the badge offers nothing.
  select(badge, 'Teacher', title, 'Яблоки')
  expect(offered()).toBeNull()

  // The same words without it are offered.
  select(title, 'Яблоки')
  expect(offered()).not.toBeNull()

  // Where the button would reach the bar, it stands above the words.
  collapse()
  placement.real = true
  const words = new DOMRect(100, 700, 80, 20)
  Range.prototype.getBoundingClientRect = () => words
  Range.prototype.getClientRects = () => [words] as unknown as DOMRectList
  const root = document.documentElement
  Object.defineProperty(root, 'clientWidth', {
    configurable: true,
    value: 1280,
  })
  Object.defineProperty(root, 'clientHeight', {
    configurable: true,
    value: 800,
  })
  root.style.setProperty('--space-inline', '0.5rem')
  root.style.fontSize = '16px'
  const rects = vi
    .spyOn(Element.prototype, 'getBoundingClientRect')
    .mockImplementation(function (this: Element) {
      if (this.hasAttribute('data-bottom-bar')) {
        return new DOMRect(0, 736, 640, 64)
      }
      return this.querySelector(':scope > [data-translate-lead]')
        ? new DOMRect(0, 0, 100, 40)
        : new DOMRect()
    })
  onTestFinished(() => {
    rects.mockRestore()
    Reflect.deleteProperty(root, 'clientWidth')
    Reflect.deleteProperty(root, 'clientHeight')
    root.removeAttribute('style')
  })
  select(title, 'Яблоки')
  const float = offered()!.closest<HTMLElement>('[data-translate-ui]')!
  expect(float.dataset.side).toBe('above')
})

test.each([
  ['the place last applied while following', I1],
  ['no part and no item', NOTHING],
  ['a part not on the page', ['added', null] as Place],
])(
  '[web-live-lesson/R11-S20] a focused "Go" is taken away by %s',
  async (_name, place) => {
    await away(I2)
    goButton()!.focus()
    const focus = vi.spyOn(checkbox(), 'focus')

    await change(place)

    expect(goButton()).toBeNull()
    expect(document.activeElement).toBe(checkbox())
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })
    expect(moves()).toEqual([])
  },
)

test('[web-live-lesson/R11-S21] a focused control is scrolled clear of the bar', async () => {
  await running()
  scrollIntoView.mockClear()
  const answer = field('Мой день')

  fireEvent.keyDown(document.body, { key: 'Tab' })
  act(() => answer.focus())

  expect(scrollIntoView.mock.contexts).toEqual([answer])
  expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' })
  const css = readFileSync(
    join(process.cwd(), 'src/ui/Page.module.css'),
    'utf8',
  )
  expect(css).toMatch(
    /\.lesson:has\(\[data-bottom-bar\]\)\s*:where\([^{]*textarea[^{]*\{\s*scroll-margin-block: var\(--space-adjacent\);/,
  )
})

// The bar at the bottom of a 671px window, `without` pixels tall, or `withGo` with "Go" in
// it; every answer field ends at `fieldBottom`, and every item block too.
function layOutBar({
  without = 64,
  withGo = 116,
  barHeight = (height: number) => height,
  fieldBottom = 606,
} = {}) {
  const tall = () => (goButton() !== null ? withGo : without)
  const height = vi
    .spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
    .mockImplementation(function (this: HTMLElement) {
      return this.hasAttribute('data-bottom-bar') ? tall() : 0
    })
  const rects = vi
    .spyOn(Element.prototype, 'getBoundingClientRect')
    .mockImplementation(function (this: Element) {
      if (this.hasAttribute('data-bottom-bar')) {
        const shown = barHeight(tall())
        return new DOMRect(0, 671 - shown, 360, shown)
      }
      return this.tagName === 'TEXTAREA' || this.hasAttribute('tabindex')
        ? new DOMRect(0, fieldBottom - 98, 328, 98)
        : new DOMRect()
    })
  onTestFinished(() => {
    height.mockRestore()
    rects.mockRestore()
  })
}

// Following off with `focused` holding the focus, then the teacher moves and "Go" appears.
// Returns what was reserved at each scroll.
async function goAppearsOver(focused: () => HTMLElement) {
  await running()
  await change(I1)
  fireEvent.click(checkbox())
  act(() => focused().focus())
  expect(document.activeElement).toBe(focused())
  const reserved: string[] = []
  scrollIntoView.mockReset()
  scrollIntoView.mockImplementation(() => {
    reserved.push(document.documentElement.style.scrollPaddingBottom)
  })
  await change(I2)
  expect(goButton()).not.toBeNull()
  return reserved
}

test('[web-live-lesson/R11-S21] a focused control is scrolled clear when the bar grows', async () => {
  // The bar is taller with "Go" in it, and covers the field only then.
  layOutBar()

  const reserved = await goAppearsOver(() => field('Мой день'))

  const answer = field('Мой день')
  expect(scrollIntoView.mock.contexts).toEqual([answer])
  expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' })
  // The taller bar is reserved before the field is scrolled clear of it.
  expect(reserved).toEqual(['116px'])
  expect(document.activeElement).toBe(answer)
})

test.each([
  [
    // A bar of 64.4px: its rectangle and its whole height differ by a fraction, and the
    // field ends inside that fraction.
    'the bar keeps its height',
    {
      withGo: 64,
      barHeight: (height: number) => height + 0.4,
      fieldBottom: 606.8,
    },
    () => field('Мой день') as HTMLElement,
  ],
  [
    'the field was partly under the bar before',
    { fieldBottom: 620 },
    () => field('Мой день') as HTMLElement,
  ],
  ['an item block has the focus', {}, () => itemBlock('Мой день')],
])(
  '[web-live-lesson/R11-S21] the page stays when %s',
  async (_name, layout, focused) => {
    layOutBar(layout)

    await goAppearsOver(focused)

    expect(scrollIntoView).not.toHaveBeenCalled()
  },
)

test('[web-live-lesson/R11-S22] following is turned off before the first state', async () => {
  backend()
  open()
  await lessonShown()
  fireEvent.click(checkbox())

  await sendState(I2)

  expect(moves()).toEqual([])
  expect(region().textContent).toBe('')
  expectHighlight(itemBlock('Мой вечер'))
  expect(goButton()).not.toBeNull()
})

test('[web-live-lesson/R12-S1] joining late', async () => {
  backend()
  open()
  await lessonShown()
  const focused = document.activeElement

  await sendState(I3)

  expect(moves()).toEqual([untitledBlock()])
  expectHighlight(untitledBlock())
  expect(region().textContent).toBe(moved(PART_ITEM))
  expect(document.activeElement).toBe(focused)
})

test.each([
  ['the lesson read', LESSON, lesson('l1')],
  ['the answers read', ANSWERS, () => Response.json([])],
  ['a failing answers read', ANSWERS, () => problem(500)],
] as [string, string, Handler][])(
  '[web-live-lesson/R12-S2] the state arrives before %s answers',
  async (_name, path, answer) => {
    const read = gate(answer)
    backend({ [path]: read.route })
    open()
    await sendState(I1)
    await change(I2)

    expect(moves()).toEqual([])
    expect(region().textContent).toBe('')
    expect(screen.queryByRole('checkbox')).toBeNull()

    await read.release()
    await lessonShown()

    await waitFor(() => expect(moves()).toEqual([itemBlock('Мой вечер')]))
    expectHighlight(itemBlock('Мой вечер'))
    expect(region().textContent).toBe(moved('Мой вечер'))
  },
)

async function lose() {
  await act(async () => stream().drop())
  await act(() => vi.advanceTimersByTimeAsync(8_000))
}

test('[web-live-lesson/R12-S3] the same place after a reconnect', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  await running(I2)
  fireEvent.scroll(window)
  scrollIntoView.mockClear()
  const said = region()
  const mutations = vi.fn()
  const observer = new MutationObserver(mutations)
  observer.observe(said, {
    childList: true,
    subtree: true,
    characterData: true,
  })
  onTestFinished(() => observer.disconnect())
  await lose()

  await sendState(I2)
  await sendState(I2)

  expect(moves()).toEqual([])
  expectHighlight(itemBlock('Мой вечер'))
  expect(mutations).not.toHaveBeenCalled()
})

test('[web-live-lesson/R12-S4] another place after a reconnect', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  await running(I2)
  await lose()
  scrollIntoView.mockClear()

  await sendState(I3)

  expect(moves()).toEqual([untitledBlock()])
  expectHighlight(untitledBlock())
  expect(region().textContent).toBe(moved(PART_ITEM))
})

test('[web-live-lesson/R12-S4] another place after a reconnect with following off', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  await running(I2)
  fireEvent.click(checkbox())
  await lose()
  scrollIntoView.mockClear()

  await sendState(I3)

  expect(moves()).toEqual([])
  expectHighlight(untitledBlock())
  expect(goButton()).not.toBeNull()
})

test.each([
  ['a change, following on', change, true],
  ['a change, following off', change, false],
  ['a first state, following on', sendState, true],
  ['a first state, following off', sendState, false],
])(
  '[web-live-lesson/R12-S5] a cleared state by %s',
  async (_name, send, following) => {
    await running(I2)
    if (!following) fireEvent.click(checkbox())
    scrollIntoView.mockClear()

    await send(NOTHING)

    expectNoHighlight()
    expect(moves()).toEqual([])
    expect(region().textContent).toBe('')
    expect(goButton()).toBeNull()

    await change(I2)

    expectHighlight(itemBlock('Мой вечер'))
    expect(moves()).toEqual(following ? [itemBlock('Мой вечер')] : [])
    expect(region().textContent).toBe(following ? moved('Мой вечер') : '')
  },
)

test('[web-live-lesson/R12-S6] the focused item is taken away', async () => {
  await running(I2)
  scrollIntoView.mockClear()

  await change(P1)

  expectHighlight(partHeading('Разминка'))
  expect(moves()).toEqual([partHeading('Разминка')])
  expect(region().textContent).toBe(moved('Разминка'))
})

test("[web-live-lesson/R12-S7] another session's state before the first", async () => {
  let reads = 0
  const next = gate(() => Response.json(session({ id: 's2', lessonId: 'l2' })))
  backend({
    [SESSION]: () => (reads++ === 0 ? Response.json(session()) : next.route()),
    [LESSON2]: lesson('l2'),
  })
  open()
  await lessonShown()
  scrollIntoView.mockClear()

  await sendState(I2, 's2')

  expectNoHighlight()
  expect(moves()).toEqual([])
  expect(region().textContent).toBe('')

  await next.release()

  await waitFor(() => expect(moves()).toEqual([itemBlock('Мой вечер')]))
  expect(calls(LESSON2)).toHaveLength(1)
  expectHighlight(itemBlock('Мой вечер'))
})

test("[web-live-lesson/R12-S7] another session's state after the first", async () => {
  await running(I1)
  scrollIntoView.mockClear()

  await sendState(I2, 's2')

  expect(screen.getByText(en.live.ended)).not.toBeNull()
  expectNoHighlight()
  expect(moves()).toEqual([])
  expect(screen.queryByRole('checkbox')).toBeNull()
})

test('[web-live-lesson/R12-S8] a lesson that is read again', async () => {
  let reads = 0
  await running(I2, {
    [ANSWERS]: () => (reads++ === 0 ? problem(500) : Response.json([])),
  })
  const before = itemBlock('Мой вечер')
  scrollIntoView.mockClear()
  const said = region().textContent

  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))

  await waitFor(() => expect(itemBlock('Мой вечер')).not.toBe(before))
  expectHighlight(itemBlock('Мой вечер'))
  expect(moves()).toEqual([])
  expect(region().textContent).toBe(said)
})

test.each([
  ['asks for reduced motion', true],
  ['does not ask for it', false],
])(
  '[web-live-lesson/R12-S9] instant moves in a browser that %s',
  async (_name, reduced) => {
    await running()
    const match = window.matchMedia
    window.matchMedia = (query) =>
      query.includes('prefers-reduced-motion')
        ? ({ ...match(query), matches: reduced } as MediaQueryList)
        : match(query)
    onTestFinished(() => {
      window.matchMedia = match
    })

    await change(I1)
    fireEvent.click(checkbox())
    await change(I2)
    fireEvent.click(goButton()!)
    fireEvent.click(checkbox())

    // The change, the press and the tick.
    expect(moves()).toHaveLength(3)
    for (const [options] of scrollIntoView.mock.calls) {
      if ((options as ScrollIntoViewOptions).block !== 'start') continue
      expect(options).toEqual({ block: 'start', behavior: 'instant' })
    }
    expectHighlight(itemBlock('Мой вечер'))
  },
)
