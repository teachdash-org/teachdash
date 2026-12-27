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
import { useLayoutEffect, type ReactNode } from 'react'
import {
  MemoryRouter,
  useLocation,
  useNavigate,
  useNavigationType,
  type InitialEntry,
} from 'react-router'
import {
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  onTestFinished,
  test,
  vi,
} from 'vitest'
import '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import {
  ItemTypesContext,
  type AnyItemTypeEntry,
  type EditorProps,
  type PayloadErrors,
} from '../items/registry'
import { theoryEntry } from '../items/theory/entry'
import { waitForFocus } from '../test-focus'
import { watchCallerRead } from '../test-caller-read'
import { statusTexts } from '../test-status'

// jsdom has no layout: the profile menu's placement would find its opener off screen and close
// it at once (as in frame.test.tsx); R17-S5 opens that menu.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

// The item limit as the page reads it: a test lowers it to reach "a part meanwhile at the limit".
const itemLimit = vi.hoisted(() => ({ value: 50 }))
vi.mock('../api/items', async (importActual) => ({
  ...(await importActual<typeof import('../api/items')>()),
  get ITEM_LIMIT() {
    return itemLimit.value
  },
}))
afterEach(() => {
  itemLimit.value = 50
})

const fetchMock = vi.fn()
const scrollIntoView = vi.fn()

// The builder reads two widths: 64rem (the rail) and 80rem (the tree in place). The shared stub
// answers only the first, so this file answers both from one width.
const realMatchMedia = window.matchMedia
const mediaListeners = new Set<() => void>()
let viewport = 1280

function matchMediaStub(query: string): MediaQueryList {
  const rem = Number(/min-width: (\d+)rem/.exec(query)?.[1] ?? NaN)
  return {
    media: query,
    onchange: null,
    get matches() {
      return Number.isNaN(rem) ? false : viewport >= rem * 16
    },
    addEventListener: (_type: string, listener: () => void) =>
      mediaListeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) =>
      mediaListeners.delete(listener),
    dispatchEvent: () => false,
    addListener() {},
    removeListener() {},
  } as unknown as MediaQueryList
}

function setViewport(width: number) {
  viewport = width
  act(() => mediaListeners.forEach((listener) => listener()))
}

// jsdom's `:focus-visible` cannot tell a key from a mouse (and a repeated match of the
// selector can answer false), so a test says which one moved the focus.
let keyboardFocus = true
function stubFocusVisible() {
  keyboardFocus = true
  const matches = Element.prototype.matches
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
    this: Element,
    selector: string,
  ) {
    return selector === ':focus-visible'
      ? keyboardFocus
      : matches.call(this, selector)
  })
}

beforeAll(() => {
  i18next.addResources('en', 'translation', {
    'test.stubReady.short': 'Ready',
    'test.stubReady.full': 'Stub ready',
    'test.stubReady.description': 'Starts with a payload.',
    'test.stubDraft.short': 'Stub',
    'test.stubDraft.full': 'Stub draft',
    'test.stubDraft.description': 'Starts with no payload.',
    'test.stubFocus.short': 'Focus',
    'test.stubFocus.full': 'Stub focus',
    'test.stubFocus.description': 'Asks for the focus of its Editor.',
    'test.stubBare.short': 'Bare',
    'test.stubBare.full': 'Stub bare',
    'test.stubBare.description': 'Asks for it, with no control to take it.',
  })
})

beforeEach(() => {
  stubFocusVisible()
  vi.stubGlobal('fetch', fetchMock)
  window.matchMedia = matchMediaStub
  viewport = 1280
  Element.prototype.scrollIntoView = scrollIntoView
  window.scrollTo = vi.fn()
})

afterEach(async () => {
  await i18next.changeLanguage('en')
  vi.restoreAllMocks()
  cleanup()
  fetchMock.mockReset()
  scrollIntoView.mockReset()
  vi.unstubAllGlobals()
  window.matchMedia = realMatchMedia
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problem(status: number, code = 'NOT_FOUND') {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

const teacher = {
  id: '1',
  name: 'Anna Smith',
  email: 'anna@example.com',
  role: 'TEACHER',
  timeZone: 'UTC',
}
const course = {
  id: 'c1',
  title: 'English B1',
  instructionLanguage: 'en',
  targetLanguage: null,
}

function row(id: string, title: string, position: number) {
  return { id, title, position, createdAt: '', updatedAt: '' }
}

const lessonList = [
  row('l1', 'Greetings', 1),
  row('l2', 'At the market', 2),
  row('l3', 'Past simple', 3),
]
const partsOfL1 = [
  row('p1', 'Vocabulary', 1),
  row('p2', 'Dialogues', 2),
  row('p3', 'Quiz', 3),
]

// A lesson of the list with its counts.
function counted(
  lesson: ReturnType<typeof row>,
  partCount: number,
  itemCount: number,
) {
  return { ...lesson, partCount, itemCount }
}

type Route = () => Response | Promise<Response>

// Answers by "GET path"; the default is the happy path of the lesson "Greetings".
function backend(routes: Record<string, Route> = {}) {
  const all: Record<string, Route> = {
    me: () => json(teacher),
    'teacher/courses/c1': () => json(course),
    'teacher/courses/c1/lessons': () => json(lessonList),
    'teacher/courses/c1/lessons/l1/parts': () => json(partsOfL1),
    'teacher/courses/c1/lessons/l2/parts': () =>
      json([row('p9', 'Prices', 1), row('p10', 'Bargaining', 2)]),
    'teacher/courses/c1/lessons/l3/parts': () => json([]),
    // Every part of the lessons answers an empty item list unless a test says otherwise.
    ...Object.fromEntries(
      [
        'l1/parts/p1',
        'l1/parts/p2',
        'l1/parts/p3',
        'l2/parts/p9',
        'l2/parts/p10',
      ].map((part) => [
        `teacher/courses/c1/lessons/${part}/items`,
        () => json([]),
      ]),
    ),
    ...routes,
  }
  fetchMock.mockImplementation((url: string) => {
    const handler = all[String(url).replace('/api/', '')]
    return Promise.resolve(handler ? handler() : problem(404))
  })
}

// A request that answers when `release` is called.
function held(answer: Route) {
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  return {
    route: (async () => {
      await gate
      return answer()
    }) as Route,
    release: () => act(() => release()),
  }
}

const seen: {
  location?: ReturnType<typeof useLocation>
  navigation?: string
  navigate?: ReturnType<typeof useNavigate>
  // Every address the page reached, as "TYPE search" (reset by a test that reads it).
  log: string[]
} = { log: [] }
function LocationProbe() {
  const location = useLocation()
  const navigation = useNavigationType()
  const navigate = useNavigate()
  useLayoutEffect(() => {
    seen.navigate = navigate
    seen.location = location
    seen.navigation = navigation
  })
  useLayoutEffect(() => {
    seen.log.push(`${navigation} ${location.search}`)
  }, [location, navigation])
  return null
}

function open(
  path: string,
  state?: unknown,
  registry?: readonly AnyItemTypeEntry[],
) {
  const [pathname, query] = path.split('?')
  const entry: InitialEntry = {
    pathname,
    search: query === undefined ? '' : `?${query}`,
    state,
  }
  const page: ReactNode = (
    <MemoryRouter initialEntries={[entry]}>
      <App />
      <LocationProbe />
    </MemoryRouter>
  )
  return render(
    registry ? (
      <ItemTypesContext value={registry}>{page}</ItemTypesContext>
    ) : (
      page
    ),
  )
}

const lessonPath = '/teacher/courses/c1/lessons/l1'
const linkState = {
  title: 'Greetings',
  courseTitle: 'English B1',
  userId: teacher.id,
}

const main = () => screen.getByRole('main')
const tree = () => screen.getByRole('navigation', { name: en.tree.label })
const h1 = () => screen.getByRole('heading', { level: 1 })
const treeButton = (name: string) =>
  within(tree()).getByRole('button', { name })
// The tree's lesson rows (not the part rows), and the count line of each.
const lessonItems = () =>
  within(tree())
    .getAllByRole('listitem')
    .filter((item) => item.querySelector(':scope > div > button'))
const countLines = (items: HTMLElement[]) =>
  items.map((item) => item.querySelector(':scope > p')?.textContent)

test('[web-content-structure/R9-S1] A lesson title on the course page opens the lesson page', async () => {
  // given the course page at 64rem and wider
  backend({ 'teacher/courses/c1/students': () => json([]) })
  open('/teacher/courses/c1')
  await screen.findByRole('heading', { level: 1 })
  await screen.findByRole('link', { name: 'Greetings' })

  // when the teacher activates the title link while the lesson page's requests are held
  const gate = held(() => json(course))
  backend({
    'teacher/courses/c1': gate.route,
    'teacher/courses/c1/lessons': held(() => json(lessonList)).route,
    'teacher/courses/c1/lessons/l1/parts': held(() => json(partsOfL1)).route,
  })
  fireEvent.click(await screen.findByRole('link', { name: 'Greetings' }))

  // then the lesson and course titles arrive in the router state: the h1 and the tree's
  // course name read them before any request has answered
  await waitFor(() => expect(h1().textContent).toBe('Greetings'))
  expect(within(tree()).getByText('English B1')).toBeTruthy()
  expect(seen.location?.state).toMatchObject({
    title: 'Greetings',
    courseTitle: 'English B1',
  })
  gate.release()

  // and the address is the lesson page, the h1 has focus
  expect(seen.location?.pathname).toBe(lessonPath)
  await waitFor(() => expect(document.activeElement).toBe(h1()))
  // and the rail item Courses is current and there is no back button
  expect(
    screen
      .getByRole('link', { name: en.rail.courses })
      .getAttribute('aria-current'),
  ).toBe('page')
  expect(screen.queryByRole('button', { name: /^Back/ })).toBeNull()
})

test('[web-content-structure/R9-S3] The title is shown at once and on a deep link', async () => {
  for (const state of [linkState, undefined]) {
    // given the three requests are held
    const course_ = held(() => json(course))
    const lessons = held(() => json(lessonList))
    const parts = held(() => json(partsOfL1))
    backend({
      'teacher/courses/c1': course_.route,
      'teacher/courses/c1/lessons': lessons.route,
      'teacher/courses/c1/lessons/l1/parts': parts.route,
    })

    // when the page is opened from the link, or by its address
    const view = open(lessonPath, state)
    await screen.findByRole('heading', { level: 1 })

    // then the h1 reads the link title or "Lesson", and "Loading…" is the only text
    await screen.findByRole('main')
    expect(h1().textContent).toBe(
      state ? 'Greetings' : en.parts.pageTitleFallback,
    )
    expect(within(main()).getByText(en.ui.loading)).toBeTruthy()
    expect(within(main()).queryByRole('button')).toBeNull()
    // and the tree holds its "Course" label over the link title, else over an empty name line
    const name = () =>
      within(tree()).getByText(en.tree.course).nextElementSibling?.textContent
    expect(name()).toBe(state ? 'English B1' : '')

    // and once the lesson list answers the h1 reads the lesson title
    course_.release()
    lessons.release()
    // the name line waits for the whole first load, the parts too
    await act(async () => undefined)
    expect(name()).toBe(state ? 'English B1' : '')
    parts.release()
    await waitFor(() => expect(h1().textContent).toBe('Greetings'))
    view.unmount()
  }
})

test('[web-content-structure/R9-S4] A lesson without parts', async () => {
  // given the backend returns an empty part list
  backend({ 'teacher/courses/c1/lessons/l1/parts': () => json([]) })

  // when the teacher opens the lesson page
  open(lessonPath, linkState)
  await screen.findByRole('heading', { level: 1 })

  // then the outline shows the empty text and no list
  expect(await within(main()).findByText(en.parts.empty)).toBeTruthy()
  expect(screen.queryByRole('list', { name: en.parts.listLabel })).toBeNull()
  // and the tree shows one muted row under the current lesson
  expect(within(tree()).getAllByText(en.tree.noParts)).toHaveLength(1)
  // and the quiet "Add part" follows the text, the one such button on the page
  const add = within(main()).getAllByRole('button', { name: en.parts.add })
  expect(add).toHaveLength(1)
  expect(
    within(main()).getByText(en.parts.empty).compareDocumentPosition(add[0]) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})

test('[web-content-structure/R9-S5] A failed load can be retried', async () => {
  // run 1: the parts request fails, by the link and by the address
  for (const state of [linkState, undefined]) {
    let broken = true
    backend({
      'teacher/courses/c1/lessons/l1/parts': () =>
        broken ? problem(500, 'INTERNAL_ERROR') : json(partsOfL1),
    })
    const view = open(lessonPath, state)
    await screen.findByRole('heading', { level: 1 })
    expect(await within(main()).findByRole('alert')).toHaveProperty(
      'textContent',
      en.parts.loadFailed,
    )
    expect(h1().textContent).toBe('Greetings')
    const retry = within(main()).getByRole('button', { name: en.ui.tryAgain })
    expect(screen.queryByRole('list', { name: en.parts.listLabel })).toBeNull()
    expect(screen.queryByRole('button', { name: en.parts.add })).toBeNull()
    // the tree keeps the course name and its controls
    expect(within(tree()).getByText('English B1')).toBeTruthy()
    expect(treeButton(en.tree.hide)).toBeTruthy()

    // after the backend recovers, "Try again" shows the list
    broken = false
    retry.focus()
    fireEvent.click(retry)
    expect(
      await screen.findByRole('list', { name: en.parts.listLabel }),
    ).toBeTruthy()
    expect(within(main()).queryByRole('alert')).toBeNull()
    // focus was on "Try again", which is gone: "Add part" takes it
    await waitForFocus(() =>
      within(main()).getByRole('button', { name: en.parts.add }),
    )
    view.unmount()
  }

  // run 2: the lessons request fails
  for (const state of [linkState, undefined]) {
    backend({
      'teacher/courses/c1/lessons': () => problem(500, 'INTERNAL_ERROR'),
    })
    const view = open(lessonPath, state)
    await screen.findByRole('heading', { level: 1 })
    expect(await within(main()).findByRole('alert')).toHaveProperty(
      'textContent',
      en.parts.loadFailed,
    )
    expect(h1().textContent).toBe(
      state ? 'Greetings' : en.parts.pageTitleFallback,
    )
    expect(screen.queryByRole('list', { name: en.parts.listLabel })).toBeNull()
    expect(screen.queryByRole('button', { name: en.parts.add })).toBeNull()
    // the tree shows only the course name and "Hide"
    expect(within(tree()).queryByRole('list')).toBeNull()
    expect(treeButton(en.tree.hide)).toBeTruthy()
    view.unmount()
  }

  // run 3: only the course request fails, which is not an error page
  backend({ 'teacher/courses/c1': () => problem(500, 'INTERNAL_ERROR') })
  open(lessonPath, linkState)
  await screen.findByRole('heading', { level: 1 })
  expect(
    await screen.findByRole('list', { name: en.parts.listLabel }),
  ).toBeTruthy()
  expect(h1().textContent).toBe('Greetings')
  expect(
    within(main()).getByRole('button', { name: en.parts.add }),
  ).toBeTruthy()
  expect(within(tree()).getAllByText(en.tree.course)).toHaveLength(2)
  expect(within(tree()).getAllByRole('listitem').length).toBeGreaterThan(0)
  expect(within(main()).queryByRole('alert')).toBeNull()
  cleanup()

  // run 4: "Try again" pressed while focus is elsewhere (a Safari or touch press): focus
  // stays on the h1
  let broken = true
  backend({
    'teacher/courses/c1/lessons/l1/parts': () =>
      broken ? problem(500, 'INTERNAL_ERROR') : json(partsOfL1),
  })
  open(lessonPath, linkState)
  await screen.findByRole('heading', { level: 1 })
  const again = await within(main()).findByRole('button', {
    name: en.ui.tryAgain,
  })
  h1().focus()
  broken = false
  fireEvent.click(again)
  await screen.findByRole('list', { name: en.parts.listLabel })
  await waitForFocus(() => h1())
  cleanup()

  // run 5: the tree's own "Try again" for the current lesson keeps focus in the tree, on
  // that lesson's chevron
  broken = true
  open(lessonPath, linkState)
  await screen.findByRole('heading', { level: 1 })
  const inTree = await within(tree()).findByRole('button', {
    name: en.ui.tryAgain,
  })
  inTree.focus()
  broken = false
  fireEvent.click(inTree)
  await screen.findByRole('list', { name: en.parts.listLabel })
  await waitForFocus(() => treeButton('Show parts: Greetings'))
})

test('[web-content-structure/R9-S5] A successful retry leaves focus where the teacher moved it', async () => {
  for (const failing of [
    'teacher/courses/c1/lessons/l1/parts',
    'teacher/courses/c1/lessons',
  ]) {
    // given the parts (or the lessons) failed, "Try again" pressed and the request held
    const retried = held(() =>
      json(failing.endsWith('parts') ? partsOfL1 : lessonList),
    )
    let broken = true
    backend({
      [failing]: () =>
        broken ? problem(500, 'INTERNAL_ERROR') : retried.route(),
    })
    open(lessonPath, linkState)
    await screen.findByRole('heading', { level: 1 })
    const retry = await within(main()).findByRole('button', {
      name: en.ui.tryAgain,
    })
    broken = false
    retry.focus()
    fireEvent.click(retry)

    // when the teacher moves focus to "Hide" before the request answers
    const hide = treeButton(en.tree.hide)
    hide.focus()
    await retried.release()

    // then the page loads and focus stays on "Hide"
    expect(
      await screen.findByRole('list', { name: en.parts.listLabel }),
    ).toBeTruthy()
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(document.activeElement).toBe(hide)
    cleanup()
  }
})

test('[web-content-structure/R12-S12] Focus moved to the tree\'s "Try again", which the page retry takes away, goes to "Add part"', async () => {
  // given the parts failed, the page's "Try again" pressed with the request held
  const retried = held(() => json(partsOfL1))
  let broken = true
  backend({
    'teacher/courses/c1/lessons/l1/parts': () =>
      broken ? problem(500, 'INTERNAL_ERROR') : retried.route(),
  })
  open(lessonPath, linkState)
  await screen.findByRole('heading', { level: 1 })
  const retry = await within(main()).findByRole('button', {
    name: en.ui.tryAgain,
  })
  broken = false
  retry.focus()
  fireEvent.click(retry)

  // when the teacher moves focus to the tree's "Try again" and the request answers
  const inTree = within(tree()).getByRole('button', { name: en.ui.tryAgain })
  inTree.focus()
  await retried.release()

  // then that button has left and "Add part" has focus
  await screen.findByRole('list', { name: en.parts.listLabel })
  expect(inTree.isConnected).toBe(false)
  await waitFor(() =>
    expect(document.activeElement).toBe(
      within(main()).getByRole('button', { name: en.parts.add }),
    ),
  )
})

test('[web-content-structure/R9-S5] On a phone the parent line reads "Course" when only the course request fails', async () => {
  // given a phone and a failing course request
  setViewport(400)
  backend({ 'teacher/courses/c1': () => problem(500, 'INTERNAL_ERROR') })

  // when the page loads
  open(lessonPath, linkState)
  await screen.findByRole('heading', { level: 1 })

  // then the back button and the parent line read "Course"
  await screen.findByRole('list', { name: en.parts.listLabel })
  expect(
    screen.getByRole('button', {
      name: `${en.titleBar.back}: ${en.tree.course}`,
    }),
  ).toBeTruthy()
  expect(screen.getAllByText(en.tree.course)).toHaveLength(1)
})

test('[web-content-structure/R9-S6] An unknown or foreign lesson is not found', async () => {
  const runs: Array<[string, Record<string, Route>]> = [
    ['l1', { 'teacher/courses/c1/lessons/l1/parts': () => problem(404) }],
    ['not-a-uuid', {}],
    ['l9', { 'teacher/courses/c1/lessons/l9/parts': () => json([]) }],
    [
      'l1',
      {
        'teacher/courses/c1': () => problem(404),
        'teacher/courses/c1/lessons': () => problem(404),
      },
    ],
  ]
  for (const [id, routes] of runs) {
    // given the run's answers
    backend(routes)

    // when the teacher opens the lesson address
    const view = open(`/teacher/courses/c1/lessons/${id}`)
    await screen.findByRole('heading', { level: 1 })

    // then the page is the not-found state with no tree, no list and no "Add part"
    expect(
      await within(main()).findByText(en.parts.lessonNotFound),
    ).toBeTruthy()
    expect(h1().textContent).toBe(en.parts.pageTitleFallback)
    const link = within(main()).getByRole('link', { name: en.parts.toCourse })
    expect(link.getAttribute('href')).toBe('/teacher/courses/c1')
    expect(screen.queryByRole('navigation', { name: en.tree.label })).toBeNull()
    expect(screen.queryByRole('button', { name: en.tree.hide })).toBeNull()
    expect(screen.queryByRole('button', { name: en.parts.add })).toBeNull()
    expect(screen.queryByRole('list', { name: en.parts.listLabel })).toBeNull()
    view.unmount()
  }

  // and the link opens the course page and focuses its h1
  backend({
    'teacher/courses/c1/lessons/l1/parts': () => problem(404),
    'teacher/courses/c1/students': () => json([]),
  })
  open(lessonPath)
  await screen.findByRole('heading', { level: 1 })
  fireEvent.click(await screen.findByRole('link', { name: en.parts.toCourse }))
  await waitFor(() => expect(h1().textContent).toBe('English B1'))
  await waitFor(() => expect(document.activeElement).toBe(h1()))
})

test('[web-content-structure/R9-S8] The tree at 80rem and wider lists the lessons and expands them', async () => {
  // given the lessons answer counts and the market's parts are held
  const market = held(() => json([row('p9', 'Prices', 1)]))
  backend({
    'teacher/courses/c1/lessons': () =>
      json([
        counted(lessonList[0], 3, 0),
        counted(lessonList[1], 1, 1),
        counted(lessonList[2], 0, 0),
      ]),
    'teacher/courses/c1/lessons/l2/parts': market.route,
  })

  // when the teacher opens the lesson page at 80rem
  open(lessonPath, linkState)
  await screen.findByRole('heading', { level: 1 })
  await screen.findByRole('list', { name: en.parts.listLabel })

  // then the tree shows the label, the course name, "Hide" and the lessons
  const pane = within(tree())
  expect(pane.getByText(en.tree.course)).toBeTruthy()
  expect(pane.getByText('English B1')).toBeTruthy()
  expect(pane.getByRole('button', { name: en.tree.hide })).toBeTruthy()
  const items = pane
    .getAllByRole('listitem')
    .filter((item) => item.querySelector(':scope > div > button'))
  expect(items).toHaveLength(3)
  // and the current lesson is expanded with aria-current and its parts
  const chevron = (title: string) =>
    pane.getByRole('button', { name: `Show parts: ${title}` })
  expect(chevron('Greetings').getAttribute('aria-expanded')).toBe('true')
  expect(chevron('Greetings').getAttribute('aria-controls')).toBeTruthy()
  expect(
    pane.getByRole('link', { name: 'Greetings' }).getAttribute('aria-current'),
  ).toBe('page')
  expect(pane.getByRole('link', { name: 'Quiz' })).toBeTruthy()
  expect(chevron('At the market').getAttribute('aria-expanded')).toBe('false')

  // and pressing the chevron of another lesson requests its parts
  fireEvent.click(chevron('At the market'))
  expect(chevron('At the market').getAttribute('aria-expanded')).toBe('true')
  const panel = document.getElementById(
    chevron('At the market').getAttribute('aria-controls')!,
  )!
  expect(panel.getAttribute('aria-busy')).toBe('true')
  expect(within(panel).getByText(en.tree.loading)).toBeTruthy()
  market.release()
  expect(await pane.findByRole('link', { name: 'Prices' })).toBeTruthy()
  expect(panel.getAttribute('aria-busy')).toBeNull()

  // and pressing it again collapses it
  fireEvent.click(chevron('At the market'))
  expect(chevron('At the market').getAttribute('aria-expanded')).toBe('false')
  expect(panel.hidden).toBe(true)
  // and each lesson row has its count line under it (R21)
  expect(countLines(items)).toEqual([
    '3\u00a0parts, 0\u00a0items',
    '1\u00a0part, 1\u00a0item',
    '0\u00a0parts, 0\u00a0items',
  ])
  // and the row itself still holds only its chevron and its link, and its text is the title
  const lessonRows = items.map((item) => item.querySelector(':scope > div')!)
  expect(
    lessonRows.map((lessonRow) =>
      Array.from(lessonRow.children).map((child) => child.tagName),
    ),
  ).toEqual([
    ['BUTTON', 'A'],
    ['BUTTON', 'A'],
    ['BUTTON', 'A'],
  ])
  expect(lessonRows.map((lessonRow) => lessonRow.textContent)).toEqual([
    'Greetings',
    'At the market',
    'Past simple',
  ])
})

// The items routes of the parts of "Greetings", with `counts[i]` theory items in part i + 1.
const itemsInParts = (counts: number[]): Record<string, Route> =>
  Object.fromEntries(
    counts.map((count, part) => [
      `teacher/courses/c1/lessons/l1/parts/p${part + 1}/items`,
      () =>
        json(
          Array.from({ length: count }, (_, index) =>
            theory(`i${part + 1}-${index}`, 'Hello', index + 1),
          ),
        ),
    ]),
  )

test('[web-content-structure/R21-S1] Every lesson row shows its counts from the lessons list', async () => {
  // given the lessons answer counts that agree with the loaded parts and items of "Greetings"
  backend({
    'teacher/courses/c1/lessons': () =>
      json([
        counted(lessonList[0], 3, 12),
        counted(lessonList[1], 1, 1),
        counted(lessonList[2], 0, 0),
      ]),
    ...itemsInParts([4, 4, 4]),
  })

  // when the teacher opens the lesson page at 80rem
  open(lessonPath, linkState)
  await screen.findByRole('list', { name: en.parts.listLabel })
  await within(tree()).findByRole('link', { name: 'Quiz' })

  const expected = [
    '3\u00a0parts, 12\u00a0items',
    '1\u00a0part, 1\u00a0item',
    '0\u00a0parts, 0\u00a0items',
  ]
  // then every row has its line, the current and the others, collapsed or expanded
  expect(countLines(lessonItems())).toEqual(expected)
  fireEvent.click(treeButton('Show parts: At the market'))
  await within(tree()).findByRole('link', { name: 'Prices' })
  fireEvent.click(treeButton('Show parts: Greetings'))
  expect(
    treeButton('Show parts: Greetings').getAttribute('aria-expanded'),
  ).toBe('false')
  expect(countLines(lessonItems())).toEqual(expected)

  // and the list was requested once, and nothing of another lesson for a count
  const urls = fetchMock.mock.calls.map(([url]) => String(url))
  expect(
    urls.filter((url) => url === '/api/teacher/courses/c1/lessons'),
  ).toHaveLength(1)
  expect(urls.filter((url) => /\/lessons\/l[23]\/parts/.test(url))).toEqual([
    '/api/teacher/courses/c1/lessons/l2/parts',
  ])
})

test('[web-content-structure/R21-S2] Russian counts use the Russian plural forms', async () => {
  // given the UI in Russian and four lessons, the first one open with one part and one item
  await i18next.changeLanguage('ru')
  backend({
    'teacher/courses/c1/lessons': () =>
      json([
        counted(lessonList[0], 1, 1),
        counted(lessonList[1], 2, 3),
        counted(lessonList[2], 5, 11),
        counted(row('l4', 'Numbers', 4), 21, 22),
      ]),
    'teacher/courses/c1/lessons/l1/parts': () => json([partsOfL1[0]]),
    ...itemsInParts([1]),
  })

  // when the tree is shown
  open(lessonPath, linkState)
  await screen.findByRole('list', { name: ru.parts.listLabel })
  const pane = within(screen.getByRole('navigation', { name: ru.tree.label }))

  // then each line has its plural forms, a non-breaking space before each word
  const items = pane
    .getAllByRole('listitem')
    .filter((item) => item.querySelector(':scope > div > button'))
  expect(countLines(items)).toEqual([
    '1\u00a0часть, 1\u00a0элемент',
    '2\u00a0части, 3\u00a0элемента',
    '5\u00a0частей, 11\u00a0элементов',
    '21\u00a0часть, 22\u00a0элемента',
  ])
  await i18next.changeLanguage('en')
})

test('[web-content-structure/R21-S10] The count is plain text and names of controls do not change', async () => {
  // given the row "Greetings" shows "3 parts, 12 items"
  backend({
    'teacher/courses/c1/lessons': () =>
      json([counted(lessonList[0], 3, 12), ...lessonList.slice(1)]),
    ...itemsInParts([4, 4, 4]),
  })
  open(lessonPath, linkState)
  await screen.findByRole('list', { name: en.parts.listLabel })
  const pane = within(tree())
  await pane.findByRole('link', { name: 'Quiz' })

  // then the link and the chevron keep their names and have no description
  const link = pane.getByRole('link', { name: 'Greetings' })
  const chevron = pane.getByRole('button', { name: 'Show parts: Greetings' })
  for (const control of [link, chevron]) {
    expect(control.getAttribute('aria-describedby')).toBeNull()
    expect(control.getAttribute('aria-description')).toBeNull()
  }

  // and the count is plain text in the lesson's list item, after the link
  const count = pane.getByText('3\u00a0parts, 12\u00a0items', {
    normalizer: (text) => text,
  })
  expect(count.tagName).toBe('P')
  expect(count.parentElement).toBe(link.closest('li'))
  expect(
    link.compareDocumentPosition(count) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  // not hidden, not a live region, not a control
  expect(count.closest('[aria-hidden], [hidden], [aria-live]')).toBeNull()
  expect(count.getAttribute('role')).toBeNull()
  expect(count.getAttribute('tabindex')).toBeNull()
  expect(count.closest('a, button')).toBeNull()

  // and the tab order is the controls in their old order
  expect(
    Array.from(
      tree().querySelectorAll('a, button, [tabindex]'),
      (control) => control.getAttribute('aria-label') ?? control.textContent,
    ),
  ).toEqual([
    en.tree.hide,
    'Show parts: Greetings',
    'Greetings',
    // a part link of the current lesson has its title and a hidden copy without text
    'Vocabulary',
    'Dialogues',
    'Quiz',
    'Show parts: At the market',
    'At the market',
    'Show parts: Past simple',
    'Past simple',
    en.lessons.add,
  ])
})

test('[web-content-structure/R9-S9] The tree shows loading and error states per lesson', async () => {
  // run 1: held
  const market = held(() => json([]))
  backend({ 'teacher/courses/c1/lessons/l2/parts': market.route })
  const first = open(lessonPath, linkState)
  await screen.findByRole('heading', { level: 1 })
  await screen.findByRole('list', { name: en.parts.listLabel })
  fireEvent.click(treeButton('Show parts: At the market'))
  const panel = document.getElementById(
    treeButton('Show parts: At the market').getAttribute('aria-controls')!,
  )!
  expect(panel.getAttribute('aria-busy')).toBe('true')
  expect(within(panel).getByText(en.tree.loading)).toBeTruthy()
  // the rest of the tree stays usable
  expect(treeButton(en.tree.hide).hasAttribute('disabled')).toBe(false)
  expect(treeButton('Show parts: Past simple').hasAttribute('disabled')).toBe(
    false,
  )
  first.unmount()

  // run 2: fails, then recovers
  let broken = true
  backend({
    'teacher/courses/c1/lessons/l2/parts': () =>
      broken ? problem(500, 'INTERNAL_ERROR') : json([row('p9', 'Prices', 1)]),
  })
  const second = open(lessonPath, linkState)
  await screen.findByRole('heading', { level: 1 })
  await screen.findByRole('list', { name: en.parts.listLabel })
  fireEvent.click(treeButton('Show parts: At the market'))
  const failed = await within(tree()).findByRole('alert')
  expect(failed.textContent).toBe(en.tree.loadFailed)
  broken = false
  const again = within(tree()).getByRole('button', { name: en.ui.tryAgain })
  again.focus()
  fireEvent.click(again)
  // the button is gone with the row: focus is on that lesson's chevron, not <body>
  expect(document.activeElement).toBe(treeButton('Show parts: At the market'))
  expect(
    await within(tree()).findByRole('link', { name: 'Prices' }),
  ).toBeTruthy()
  expect(document.activeElement).toBe(treeButton('Show parts: At the market'))
  second.unmount()

  // run 3: no parts
  backend()
  open(lessonPath, linkState)
  await screen.findByRole('heading', { level: 1 })
  await screen.findByRole('list', { name: en.parts.listLabel })
  fireEvent.click(treeButton('Show parts: Past simple'))
  expect(await within(tree()).findByText(en.tree.noParts)).toBeTruthy()
})

test('[web-content-structure/R9-S10] "Hide" collapses the tree and "Show lessons" brings it back', async () => {
  // given the lesson page at 80rem and wider
  backend()
  const view = open(lessonPath, linkState)
  await screen.findByRole('heading', { level: 1 })
  await screen.findByRole('list', { name: en.parts.listLabel })
  // every part's items have answered and their effects have run: a render that is still
  // waiting for its effects would run the focus the press asks for before its own render
  await waitFor(() => expect(screen.queryByText(en.ui.loading)).toBeNull())
  await act(async () => undefined)

  // when the teacher presses "Hide"
  fireEvent.click(treeButton(en.tree.hide))

  // then the tree is gone, "Show lessons" is shown and has focus
  expect(screen.queryByRole('navigation', { name: en.tree.label })).toBeNull()
  const show = screen.getByRole('button', { name: en.tree.show })
  await waitFor(() => expect(document.activeElement).toBe(show))
  // and the course name is a muted line above the title
  expect(within(main()).getByText('English B1')).toBeTruthy()

  // when the teacher presses "Show lessons"
  fireEvent.click(show)

  // then the tree is back with the current lesson expanded and focus on its link
  expect(
    treeButton('Show parts: Greetings').getAttribute('aria-expanded'),
  ).toBe('true')
  await waitFor(() =>
    expect(document.activeElement).toBe(
      within(tree()).getByRole('link', { name: 'Greetings' }),
    ),
  )

  // and the Hide state belongs to the page: a new page starts with the tree shown
  fireEvent.click(treeButton(en.tree.hide))
  view.unmount()
  open(lessonPath, linkState)
  await screen.findByRole('heading', { level: 1 })
  await screen.findByRole('list', { name: en.parts.listLabel })
  expect(tree()).toBeTruthy()
})

test('[web-content-structure/R9-S10] "Show lessons" with the lessons failed or loading focuses "Hide"', async () => {
  for (const run of ['failed', 'held']) {
    // given the lessons request fails or is held, so the tree has no current link
    const lessons = held(() => json(lessonList))
    backend({
      'teacher/courses/c1/lessons':
        run === 'failed' ? () => problem(500, 'INTERNAL_ERROR') : lessons.route,
    })
    const view = open(lessonPath, linkState)
    await screen.findByRole('heading', { level: 1 })
    if (run === 'failed') await within(main()).findByRole('alert')

    // when the teacher hides the tree and shows it again
    fireEvent.click(treeButton(en.tree.hide))
    fireEvent.click(await screen.findByRole('button', { name: en.tree.show }))

    // then focus is on "Hide", not <body>
    await waitFor(() =>
      expect(document.activeElement, run).toBe(treeButton(en.tree.hide)),
    )
    view.unmount()
  }
})

test('[web-content-structure/R9-S11] Between 64rem and 80rem the tree is a drawer', async () => {
  const closers: Array<[string, () => void]> = [
    [
      'Escape',
      () =>
        fireEvent(
          screen.getByRole('dialog', { name: en.tree.label }),
          new Event('cancel', { cancelable: true }),
        ),
    ],
    [
      'backdrop',
      () =>
        fireEvent.click(screen.getByRole('dialog', { name: en.tree.label })),
    ],
    [
      'close button',
      () =>
        fireEvent.click(screen.getByRole('button', { name: en.tree.close })),
    ],
    [
      'part pick',
      () => fireEvent.click(screen.getByRole('link', { name: 'Dialogues' })),
    ],
  ]
  for (const [run, close] of closers) {
    // given the lesson page at 1024 CSS px
    setViewport(1024)
    backend()
    const view = open(lessonPath, linkState)
    await screen.findByRole('heading', { level: 1 })
    await screen.findByRole('list', { name: en.parts.listLabel })
    expect(screen.queryByRole('navigation', { name: en.tree.label })).toBeNull()
    expect(screen.queryByRole('button', { name: en.tree.hide })).toBeNull()

    // when the teacher presses "Show lessons"
    const show = screen.getByRole('button', { name: en.tree.show })
    scrollIntoView.mockClear()
    fireEvent.click(show)

    // then a modal dialog named "Lessons" opens with focus on the current lesson's link
    const drawer = screen.getByRole('dialog', { name: en.tree.label })
    expect(show.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(
      within(drawer).getByRole('link', { name: 'Greetings' }),
    )

    // and closing it by the run's way returns focus to "Show lessons"
    close()
    expect(
      screen.queryByRole('dialog', { name: en.tree.label }),
      run,
    ).toBeNull()
    await waitFor(() => expect(document.activeElement, run).toBe(show))
    if (run === 'part pick') {
      // and the pick scrolled the part's head into view
      expect(scrollIntoView.mock.contexts[0]).toBe(
        screen.getByRole('heading', { name: 'Dialogues' }),
      )
    }
    view.unmount()
  }

  // and picking another lesson opens its page with the drawer closed and the h1 focused
  setViewport(1024)
  backend()
  open(lessonPath, linkState)
  await screen.findByRole('heading', { level: 1 })
  await screen.findByRole('list', { name: en.parts.listLabel })
  fireEvent.click(screen.getByRole('button', { name: en.tree.show }))
  fireEvent.click(screen.getByRole('link', { name: 'At the market' }))
  await waitFor(() => expect(h1().textContent).toBe('At the market'))
  expect(screen.queryByRole('dialog', { name: en.tree.label })).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(h1()))
  cleanup()

  // and the drawer band left with the drawer open, by widening or by narrowing: the drawer
  // is gone, the h1 takes the focus, and turning back does not reopen it
  for (const width of [1300, 768]) {
    setViewport(1024)
    backend()
    open(lessonPath, linkState)
    await screen.findByRole('heading', { level: 1 })
    await screen.findByRole('list', { name: en.parts.listLabel })
    fireEvent.click(screen.getByRole('button', { name: en.tree.show }))
    expect(screen.getByRole('dialog', { name: en.tree.label })).toBeTruthy()
    setViewport(width)
    expect(screen.queryByRole('dialog', { name: en.tree.label })).toBeNull()
    await waitFor(() =>
      expect(document.activeElement, String(width)).toBe(h1()),
    )
    setViewport(1024)
    expect(screen.queryByRole('dialog', { name: en.tree.label })).toBeNull()
    cleanup()
  }
})

test('[web-content-structure/R9-S12] Picking a part scrolls the outline to it and focuses its head', async () => {
  // given a lesson with twelve parts and the tree at 80rem
  const twelve = Array.from({ length: 12 }, (_, index) =>
    row(
      `q${index + 1}`,
      index === 10 ? 'Quiz' : `Part ${index + 1}`,
      index + 1,
    ),
  )
  backend({ 'teacher/courses/c1/lessons/l1/parts': () => json(twelve) })
  open(lessonPath, linkState)
  await screen.findByRole('heading', { level: 1 })
  await screen.findByRole('list', { name: en.parts.listLabel })

  // when the teacher activates the tree row "Quiz"
  fireEvent.click(within(tree()).getByRole('link', { name: 'Quiz' }))

  // then its head is scrolled to and focused, and nothing is marked current
  const head = screen.getByRole('heading', { level: 2, name: 'Quiz' })
  expect(scrollIntoView.mock.contexts).toContain(head)
  expect(document.activeElement).toBe(head)
  expect(within(tree()).getAllByRole('link', { current: 'page' })).toHaveLength(
    1,
  )
  expect(within(tree()).queryAllByRole('link', { current: true })).toHaveLength(
    0,
  )
  expect(seen.location?.pathname).toBe(lessonPath)
})

test('[web-content-structure/R9-S12] A part of another lesson opens that page and is picked once its parts have loaded', async () => {
  // given the tree with the market expanded
  backend()
  open(lessonPath, linkState)
  await screen.findByRole('heading', { level: 1 })
  await screen.findByRole('list', { name: en.parts.listLabel })
  fireEvent.click(treeButton('Show parts: At the market'))

  // when the teacher activates its part "Bargaining"
  fireEvent.click(
    await within(tree()).findByRole('link', { name: 'Bargaining' }),
  )

  // then the page of the market opens, its head is scrolled to and focused
  await waitFor(() => expect(h1().textContent).toBe('At the market'))
  const head = await screen.findByRole('heading', {
    level: 2,
    name: 'Bargaining',
  })
  await waitFor(() => expect(document.activeElement).toBe(head))
  expect(scrollIntoView.mock.contexts).toContain(head)
  // and the router state no longer holds the part
  await waitFor(() =>
    expect(
      (seen.location?.state as { partId?: string }).partId,
    ).toBeUndefined(),
  )
})

test('[web-content-structure/R9-S12] A part that is gone leaves focus on the h1 and shows no message', async () => {
  // given a pick of a part that the loaded list does not hold
  backend()
  open('/teacher/courses/c1/lessons/l2', {
    title: 'At the market',
    courseTitle: 'English B1',
    partId: 'p404',
    userId: teacher.id,
  })

  // when the parts have loaded
  await screen.findByRole('list', { name: en.parts.listLabel })

  // then focus is on the h1, no message is shown and the state is cleared
  await waitFor(() => expect(document.activeElement).toBe(h1()))
  expect(within(main()).queryByRole('alert')).toBeNull()
  expect(statusTexts(within(main()))).toEqual([])
  await waitFor(() =>
    expect(
      (seen.location?.state as { partId?: string }).partId,
    ).toBeUndefined(),
  )
})

test('[web-content-structure/R9-S13] On phones there is no tree and the back button leads to the course', async () => {
  // given the lesson page at 360 CSS px
  setViewport(360)
  backend({ 'teacher/courses/c1/students': () => json([]) })
  open(lessonPath, linkState)
  await screen.findByRole('heading', { level: 1 })
  await screen.findByRole('list', { name: en.parts.listLabel })

  // then the title bar has the back button, the parent line and the h1, and no tree
  const back = screen.getByRole('button', {
    name: `${en.titleBar.back}: English B1`,
  })
  expect(screen.getAllByText('English B1')).toHaveLength(1)
  expect(h1().textContent).toBe('Greetings')
  expect(screen.queryByRole('navigation', { name: en.tree.label })).toBeNull()
  expect(screen.queryByRole('button', { name: en.tree.hide })).toBeNull()
  expect(screen.queryByRole('button', { name: en.tree.show })).toBeNull()
  // and the tab bar's "Courses" item is current
  expect(
    screen
      .getByRole('link', { name: en.rail.courses })
      .getAttribute('aria-current'),
  ).toBe('page')

  // when the teacher activates the back button
  fireEvent.click(back)

  // then the course page opens and its h1 has focus
  await waitFor(() =>
    expect(seen.location?.pathname).toBe('/teacher/courses/c1'),
  )
  await waitFor(() => expect(h1().textContent).toBe('English B1'))
  await waitFor(() => expect(document.activeElement).toBe(h1()))
})

const itemsOf = (part: string, lesson = 'l1') =>
  `teacher/courses/c1/lessons/${lesson}/parts/${part}/items`

test('[web-content-items/R1-S5] A part whose items are loading shows "Loading…" while another shows its answer', async () => {
  // given the items request of "Vocabulary" held and the one of "Dialogues" answering
  const vocabulary = held(() => json([]))
  backend({ [itemsOf('p1')]: vocabulary.route })

  // when the teacher opens the lesson page
  open(lessonPath, linkState)
  const list = await screen.findByRole('list', { name: en.parts.listLabel })

  // then the body of "Vocabulary" is busy with "Loading…" and its head shows its actions
  const first = within(list).getAllByRole('listitem')[0]
  const body = within(first).getByText(en.ui.loading).parentElement
  expect(body?.getAttribute('aria-busy')).toBe('true')
  expect(
    within(first).getByRole('button', { name: 'Rename: Vocabulary' }),
  ).toBeTruthy()
  // and "Dialogues" has no loading text, so the page is not blocked as a whole
  const second = within(list).getAllByRole('listitem')[1]
  await waitFor(() =>
    expect(within(second).queryByText(en.ui.loading)).toBeNull(),
  )
  expect(
    within(second).getByRole('button', { name: 'Rename: Dialogues' }),
  ).toBeTruthy()

  vocabulary.release()
  await waitFor(() =>
    expect(within(first).queryByText(en.ui.loading)).toBeNull(),
  )
})

test('[web-content-items/R1-S6] A part whose items failed shows an alert and recovers with "Try again"', async () => {
  // given the items request of "Vocabulary" failing and the one of "Dialogues" answering
  let broken = true
  backend({
    [itemsOf('p1')]: () => (broken ? problem(500, 'INTERNAL_ERROR') : json([])),
  })

  // when the teacher opens the lesson page
  open(lessonPath, linkState)
  const list = await screen.findByRole('list', { name: en.parts.listLabel })
  const first = within(list).getAllByRole('listitem')[0]
  const alert = await within(first).findByRole('alert')

  // then "Vocabulary" shows the alert with a secondary "Try again" and its actions
  expect(alert.textContent).toBe(en.items.loadFailed)
  const retry = within(first).getByRole('button', { name: en.ui.tryAgain })
  expect(
    within(first).getByRole('button', { name: 'Rename: Vocabulary' }),
  ).toBeTruthy()
  // and "Dialogues" is unaffected
  expect(
    within(within(list).getAllByRole('listitem')[1]).queryByRole('alert'),
  ).toBeNull()

  // after the backend recovers "Try again" brings the items back and the alert goes
  broken = false
  retry.focus()
  fireEvent.click(retry)
  await waitFor(() => expect(within(first).queryByRole('alert')).toBeNull())
  expect(
    within(first).queryByRole('button', { name: en.ui.tryAgain }),
  ).toBeNull()
  // focus was on the removed button: it goes to that part's "Add item"
  await waitFor(() =>
    expect(document.activeElement).toBe(
      within(first).getByRole('button', { name: en.items.add }),
    ),
  )
})

test('[web-content-items/R1-S6] A retried part leaves focus where the teacher moved it', async () => {
  // given "Vocabulary" failed, "Try again" pressed and its request held
  const retried = held(() => json([]))
  let sent = 0
  backend({
    [itemsOf('p1')]: () => {
      sent++
      return sent === 1 ? problem(500, 'INTERNAL_ERROR') : retried.route()
    },
    [itemsOf('p2')]: () => json([theory('i3', 'C')]),
  })
  open(lessonPath, linkState)
  const row = (await rowsOfPart('Dialogues'))[0]
  const retry = await within(partItem('Vocabulary')).findByRole('button', {
    name: en.ui.tryAgain,
  })
  retry.focus()
  fireEvent.click(retry)

  // when the teacher moves focus to a row of "Dialogues" and the request answers
  row.focus()
  await retried.release()

  // then "Add item" is back and focus stays on the row
  await within(partItem('Vocabulary')).findByRole('button', {
    name: en.items.add,
  })
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  expect(document.activeElement).toBe(row)
})

test('[web-content-items/R3-S26] A part move holds the item retry, and an item retry holds the part actions', async () => {
  // given "Vocabulary" failed to load its items and a part move is held
  let broken = true
  const move = held(() => json({ ...partsOfL1[0], position: 2 }))
  backend({
    [itemsOf('p1')]: () => (broken ? problem(500, 'INTERNAL_ERROR') : json([])),
    'teacher/courses/c1/lessons/l1/parts/p2/position': move.route,
  })
  open(lessonPath, linkState)
  const list = await screen.findByRole('list', { name: en.parts.listLabel })
  const first = within(list).getAllByRole('listitem')[0]
  const retry = await within(first).findByRole('button', {
    name: en.ui.tryAgain,
  })
  fireEvent.click(screen.getByRole('button', { name: 'Up: Dialogues' }))
  const before = fetchMock.mock.calls.length

  // when the teacher presses "Try again" while the move is held
  broken = false
  fireEvent.click(retry)

  // then no items request is sent
  expect(fetchMock.mock.calls.length).toBe(before)
  expect(within(first).getByRole('alert')).toBeTruthy()
})

test('[web-content-items/R3-S26] While an item retry runs the part actions are ignored', async () => {
  // given "Vocabulary" failed and its retry is held
  let first = true
  const retried = held(() => json([]))
  backend({
    [itemsOf('p1')]: () => {
      if (first) {
        first = false
        return problem(500, 'INTERNAL_ERROR')
      }
      return retried.route()
    },
  })
  open(lessonPath, linkState)
  const list = await screen.findByRole('list', { name: en.parts.listLabel })
  const head = within(list).getAllByRole('listitem')[0]
  fireEvent.click(
    await within(head).findByRole('button', { name: en.ui.tryAgain }),
  )
  const before = fetchMock.mock.calls.length

  // when the teacher presses part buttons meanwhile
  fireEvent.click(screen.getByRole('button', { name: 'Down: Vocabulary' }))
  fireEvent.click(screen.getByRole('button', { name: 'Rename: Dialogues' }))

  // then no request is sent and no dialog opens
  expect(fetchMock.mock.calls.length).toBe(before)
  expect(screen.queryByRole('dialog')).toBeNull()
  retried.release()
  await waitFor(() => expect(within(head).queryByRole('alert')).toBeNull())

  // and the part actions act again once the answer has returned
  fireEvent.click(screen.getByRole('button', { name: 'Rename: Dialogues' }))
  expect(await screen.findByRole('dialog')).toBeTruthy()
})

test('[web-content-structure/R9-S12] The pick of a part keeps the search string of the address', async () => {
  // given a link that carries a part and an address with ?item, an item of the lesson
  backend({ [itemsOf('p1')]: () => json([theory('i2', 'B')]) })
  open(`${lessonPath}?item=i2`, { ...linkState, partId: 'p2' })

  // when the parts have loaded and the pick has run
  await screen.findByRole('list', { name: en.parts.listLabel })

  // then the state is cleared and the search string stays
  await waitFor(() =>
    expect(
      (seen.location?.state as { partId?: string }).partId,
    ).toBeUndefined(),
  )
  expect(seen.location?.search).toBe('?item=i2')
})

const theory = (id: string, text: string, position = 1) => ({
  id,
  type: 'theory',
  title: null,
  payload: { text },
  position,
  version: 1,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
})

const partItem = (name: string) =>
  within(screen.getByRole('list', { name: en.parts.listLabel }))
    .getAllByRole('listitem')
    .find((li) => li.querySelector('h2')?.textContent === name)!

test('[web-content-items/R1-S1] Each part lists its items as rows', async () => {
  // given "Vocabulary" with two theory items and "Dialogues" with none, at 80rem and wider
  backend({
    [itemsOf('p1')]: () =>
      json([
        theory('i1', 'Hello, my name is Anna.'),
        theory('i2', 'Goodbye!', 2),
      ]),
  })

  // when the teacher opens the lesson page
  open(lessonPath, linkState)
  await screen.findByRole('list', { name: 'Items in “Vocabulary”' })

  // then the list holds two rows in order, each one button named type, comma, text
  const rows = within(
    screen.getByRole('list', { name: 'Items in “Vocabulary”' }),
  ).getAllByRole('button')
  expect(rows.map((row) => row.getAttribute('aria-label'))).toEqual([
    'Theory, Hello, my name is Anna.',
    'Theory, Goodbye!',
  ])
  // and a row shows its icon, the short type name and the text, with no button inside
  expect(rows[0].querySelector('svg')).toBeTruthy()
  expect(rows[0].textContent).toBe('TheoryHello, my name is Anna.')
  expect(rows[0].querySelector('button')).toBeNull()
  expect(rows[0].tabIndex).toBe(0)
  // and "Dialogues" has no list, and one items request per part was sent
  expect(within(partItem('Dialogues')).queryByRole('list')).toBeNull()
  const requests = fetchMock.mock.calls
    .map(([url]) => String(url))
    .filter((url) => url.endsWith('/items'))
  expect(requests).toHaveLength(3)
})

test('[web-content-items/R1-S2] The part head shows the item count beside the name', async () => {
  // given 12 items, 1 item and none, and in a second run the language ru
  const many = Array.from({ length: 12 }, (_, i) =>
    theory(`m${i}`, `T${i}`, i + 1),
  )
  const backendCounts = () =>
    backend({
      [itemsOf('p1')]: () => json(many),
      [itemsOf('p2')]: () => json([theory('d1', 'Hi')]),
    })
  for (const [language, counts] of [
    ['en', ['12\u00a0items', '1\u00a0item', '0\u00a0items']],
    ['ru', ['12\u00a0элементов', '1\u00a0элемент', '0\u00a0элементов']],
  ] as const) {
    await i18next.changeLanguage(language)
    backendCounts()

    // when the teacher opens the lesson page
    const view = open(lessonPath, linkState)
    await screen.findByRole('list', { name: i18next.t('parts.listLabel') })

    // then each head shows its count as plain text in a sibling of the h2
    await waitFor(() =>
      expect(
        screen
          .getAllByRole('heading', { level: 2 })
          .map((heading) => [
            heading.textContent,
            heading.nextElementSibling?.textContent,
          ]),
      ).toEqual([
        ['Vocabulary', counts[0]],
        ['Dialogues', counts[1]],
        ['Quiz', counts[2]],
      ]),
    )
    for (const heading of screen.getAllByRole('heading', { level: 2 })) {
      const count = heading.nextElementSibling!
      expect(count.getAttribute('aria-live')).toBeNull()
      expect(count.getAttribute('role')).toBeNull()
    }
    view.unmount()
  }
  await i18next.changeLanguage('en')
  // and Russian 2 reads "элемента"
  expect(ru.items.count_few.replace('{{count, number}}', '2')).toBe(
    '2\u00a0элемента',
  )
})

test('[web-content-items/R1-S3] A row shows the first non-blank line and wraps it', async () => {
  // given an item with blank leading lines and one 200-letter word
  const line = 'Йогурт и ёмкость: Съешьте ещё этих мягких французских булок'
  const word = 'ы'.repeat(200)
  backend({
    [itemsOf('p1')]: () =>
      json([theory('i1', `\n\n${line}\nSecond line`), theory('i2', word, 2)]),
  })

  // when the teacher opens the lesson page
  open(lessonPath, linkState)
  const rows = within(
    await screen.findByRole('list', { name: 'Items in “Vocabulary”' }),
  ).getAllByRole('button')

  // then the first row shows only the first non-blank line, the second the whole word
  expect(rows[0].textContent).toBe(`Theory${line}`)
  expect(rows[1].textContent).toBe(`Theory${word}`)
  // and the text carries no clamp: it wraps (the row's CSS), nothing is cut in the DOM
  expect(rows[1].querySelector('svg')).toBeTruthy()
})

test('[web-content-items/R1-S4] An item of another type is shown as "Other"', async () => {
  // given an item of the type unregistered-type with no text, in en and in ru
  for (const [language, other] of [
    ['en', en.items.types.other.short],
    ['ru', ru.items.types.other.short],
  ] as const) {
    await i18next.changeLanguage(language)
    backend({
      [itemsOf('p1')]: () =>
        json([
          {
            ...theory('g1', ''),
            type: 'unregistered-type',
            payload: { sentence: 'x' },
          },
        ]),
    })

    // when the teacher opens the lesson page
    const view = open(lessonPath, linkState)
    const row = within(
      await screen.findByRole('list', {
        name: i18next.t('items.listLabel', { title: 'Vocabulary' }),
      }),
    ).getByRole('button')

    // then the icon slot is empty and the name is "Other", with no text line
    expect(row.querySelector('svg')).toBeNull()
    expect(row.textContent).toBe(other)
    expect(row.getAttribute('aria-label')).toBe(other)
    view.unmount()
  }
  await i18next.changeLanguage('en')
})

test('[web-content-items/R1-S7] An empty part shows its text and "Add item"', async () => {
  // given "Dialogues" answers an empty list
  backend()

  // when the teacher opens the lesson page
  open(lessonPath, linkState)
  await screen.findByRole('list', { name: en.parts.listLabel })
  await waitFor(() => expect(screen.queryByText(en.ui.loading)).toBeNull())

  // then the part shows the text, then "Add item", with no list, and its count and actions
  const part = partItem('Dialogues')
  const text = within(part).getByText(en.items.empty)
  const add = within(part).getByRole('button', { name: en.items.add })
  expect(
    text.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(within(part).queryByRole('list')).toBeNull()
  expect(part.textContent).toContain('0\u00a0items')
  expect(
    within(part).getByRole('button', { name: 'Rename: Dialogues' }),
  ).toBeTruthy()
  // and "Add item" opens the type picker, not a dialog (R2-S1, R2-S2)
  expect(add.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(add)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(add.getAttribute('aria-expanded')).toBe('true')
})

test('[web-content-items/R1-S8] A row in its default state has no aria-current', async () => {
  // given three items and none selected, at 80rem and wider
  backend({
    [itemsOf('p1')]: () =>
      json([theory('i1', 'A'), theory('i2', 'B', 2), theory('i3', 'C', 3)]),
  })

  // when the teacher opens the lesson page
  open(lessonPath, linkState)
  const rows = within(
    await screen.findByRole('list', { name: 'Items in “Vocabulary”' }),
  ).getAllByRole('button')

  // then no row has aria-current and each row carries the same type name
  expect(rows.map((row) => row.getAttribute('aria-current'))).toEqual([
    null,
    null,
    null,
  ])
})

test('[web-content-items/R1-S11] The selected row alone has aria-current from 64rem', async () => {
  // given an address that names the second item, at 80rem
  backend({
    [itemsOf('p1')]: () => json([theory('i1', 'A'), theory('i2', 'B', 2)]),
  })

  // when the teacher opens the lesson page
  open(`${lessonPath}?item=i2`, linkState)
  const rows = within(
    await screen.findByRole('list', { name: 'Items in “Vocabulary”' }),
  ).getAllByRole('button')

  // then that row alone is current
  expect(rows.map((row) => row.getAttribute('aria-current'))).toEqual([
    null,
    'true',
  ])
})

test('[web-content-items/R1-S14] Phones show no selected row', async () => {
  // given an item chosen by a tap at 360 CSS px and then the back button pressed
  setViewport(360)
  backend({
    [itemsOf('p1')]: () => json([theory('i1', 'A'), theory('i2', 'B', 2)]),
  })
  open(lessonPath, linkState)
  fireEvent.click((await rowsOfPart('Vocabulary'))[1])
  fireEvent.click(
    await screen.findByRole('button', { name: 'Back: Greetings' }),
  )

  // when the outline is shown again
  const rows = await rowsOfPart('Vocabulary')

  // then no row has aria-current
  expect(rows.map((row) => row.getAttribute('aria-current'))).toEqual([
    null,
    null,
  ])
})

const rowsOfPart = async (name: string) =>
  within(
    await screen.findByRole('list', { name: `Items in “${name}”` }),
  ).getAllByRole('button')

test('[web-content-items/R1-S15] Choosing a row at 64rem and wider replaces the entry and keeps focus on it', async () => {
  // given the lesson page at 80rem with no item selected
  backend({
    [itemsOf('p1')]: () => json([theory('i1', 'A'), theory('i2', 'B', 2)]),
  })
  open(lessonPath, linkState)
  const rows = await rowsOfPart('Vocabulary')
  expect(seen.location?.search).toBe('')

  // when the teacher chooses the second row
  fireEvent.click(rows[1])

  // then the address gets ?item=i2 by replacing the entry, the row is selected and has focus
  await waitFor(() => expect(seen.location?.search).toBe('?item=i2'))
  expect(seen.navigation).toBe('REPLACE')
  expect(rows[1].getAttribute('aria-current')).toBe('true')
  expect(document.activeElement).toBe(rows[1])
})

test('[web-content-items/R1-S15] Below 64rem choosing a row pushes an entry', async () => {
  // given the lesson page at 360 CSS px
  setViewport(360)
  backend({
    [itemsOf('p1')]: () => json([theory('i1', 'A'), theory('i2', 'B', 2)]),
  })
  open(lessonPath, linkState)
  const rows = await rowsOfPart('Vocabulary')

  // when the teacher taps the second row
  fireEvent.click(rows[1])

  // then the address gets ?item=i2 by pushing an entry, and no row is marked
  await waitFor(() => expect(seen.location?.search).toBe('?item=i2'))
  expect(seen.navigation).toBe('PUSH')
  expect(rows.map((row) => row.getAttribute('aria-current'))).toEqual([
    null,
    null,
  ])
})

test('[web-content-items/R1-S16] A deep link selects the item after the items load', async () => {
  // given ?item=i2 and the items request of "Vocabulary" held
  const vocabulary = held(() => json([theory('i1', 'A'), theory('i2', 'B', 2)]))
  backend({ [itemsOf('p1')]: vocabulary.route })

  // when the page is opened and then the request answers
  open(`${lessonPath}?item=i2`, linkState)
  await screen.findByRole('list', { name: en.parts.listLabel })
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))

  // then the id is kept while held, and the row is selected once answered
  expect(seen.location?.search).toBe('?item=i2')
  vocabulary.release()
  const rows = await rowsOfPart('Vocabulary')
  expect(rows.map((row) => row.getAttribute('aria-current'))).toEqual([
    null,
    'true',
  ])
  expect(seen.location?.search).toBe('?item=i2')
})

test.each(['nope', 'i7'])(
  '[web-content-items/R1-S17] An unknown item id (%s) is dropped once every part answered',
  async (id) => {
    // given an id found in no part (i7 belongs to another lesson) and the items of
    // "Vocabulary" held while the others answered
    const vocabulary = held(() => json([theory('i1', 'A')]))
    backend({ [itemsOf('p1')]: vocabulary.route })

    // when the page is shown
    open(`${lessonPath}?item=${id}`, linkState)
    await screen.findByRole('list', { name: en.parts.listLabel })
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))

    // then the id is kept while a part is loading
    expect(seen.location?.search).toBe(`?item=${id}`)

    // and removed by replacing the entry once every part answered, with no row selected
    vocabulary.release()
    await waitFor(() => expect(seen.location?.search).toBe(''))
    expect(seen.navigation).toBe('REPLACE')
    expect(
      (await rowsOfPart('Vocabulary')).map((row) =>
        row.getAttribute('aria-current'),
      ),
    ).toEqual([null])
  },
)

test('[web-content-items/R1-S29] A found item is selected while another part is still loading', async () => {
  // given ?item=i2 in "Vocabulary", which answered, and "Dialogues" held
  const dialogues = held(() => json([]))
  backend({
    [itemsOf('p1')]: () => json([theory('i1', 'A'), theory('i2', 'B', 2)]),
    [itemsOf('p2')]: dialogues.route,
  })

  // when the page is shown
  open(`${lessonPath}?item=i2`, linkState)
  const rows = await rowsOfPart('Vocabulary')

  // then the row is selected and the id stays while "Dialogues" loads
  expect(rows[1].getAttribute('aria-current')).toBe('true')
  expect(within(partItem('Dialogues')).getByText(en.ui.loading)).toBeTruthy()
  expect(seen.location?.search).toBe('?item=i2')
  dialogues.release()
})

test('[web-content-items/R1-S30] An id that cannot be resolved while a part failed is kept until "Try again" answers', async () => {
  // given ?item=i9, every part answered and "Dialogues" failed
  let answer: 'broken' | 'found' | 'missing' = 'broken'
  backend({
    [itemsOf('p1')]: () => json([theory('i1', 'A')]),
    [itemsOf('p2')]: () =>
      answer === 'broken'
        ? problem(500, 'INTERNAL_ERROR')
        : json(answer === 'found' ? [theory('i9', 'Z')] : []),
  })
  open(`${lessonPath}?item=i9`, linkState)
  await screen.findByRole('list', { name: en.parts.listLabel })
  const dialogues = partItem('Dialogues')
  const retry = await within(dialogues).findByRole('button', {
    name: en.ui.tryAgain,
  })
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))

  // then the id stays and no row is selected
  expect(seen.location?.search).toBe('?item=i9')
  expect(
    (await rowsOfPart('Vocabulary')).map((row) =>
      row.getAttribute('aria-current'),
    ),
  ).toEqual([null])

  // and after "Try again" brings the item it is selected
  answer = 'found'
  fireEvent.click(retry)
  const rows = await rowsOfPart('Dialogues')
  expect(rows[0].getAttribute('aria-current')).toBe('true')
  expect(seen.location?.search).toBe('?item=i9')
})

test('[web-content-items/R1-S30] An id still missing after "Try again" answered is dropped', async () => {
  // given ?item=i9 and "Dialogues" failed, then "Try again" brings items without it
  let broken = true
  backend({
    [itemsOf('p1')]: () => json([theory('i1', 'A')]),
    [itemsOf('p2')]: () =>
      broken ? problem(500, 'INTERNAL_ERROR') : json([theory('i3', 'C')]),
  })
  open(`${lessonPath}?item=i9`, linkState)
  await screen.findByRole('list', { name: en.parts.listLabel })
  const retry = await within(partItem('Dialogues')).findByRole('button', {
    name: en.ui.tryAgain,
  })
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  expect(seen.location?.search).toBe('?item=i9')

  // when "Try again" answers
  broken = false
  fireEvent.click(retry)

  // then the id is dropped by replacing the entry
  await waitFor(() => expect(seen.location?.search).toBe(''))
  expect(seen.navigation).toBe('REPLACE')
})

test('[web-content-items/R1-S30] At 360 CSS px the id stays too while a part failed', async () => {
  // given ?item=i9 at 360 CSS px, every part answered and "Dialogues" failed
  setViewport(360)
  backend({
    [itemsOf('p1')]: () => json([theory('i1', 'A')]),
    [itemsOf('p2')]: () => problem(500, 'INTERNAL_ERROR'),
  })

  // when the page is shown
  open(`${lessonPath}?item=i9`, linkState)
  const back = await screen.findByRole('button', { name: 'Back: Greetings' })
  await screen.findByText(en.items.editor.empty)
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))

  // then the editor view shows the prompt text, the id stays in the address, and no list
  expect(seen.location?.search).toBe('?item=i9')
  expect(screen.queryByRole('list', { name: en.parts.listLabel })).toBeNull()

  // and the back button leads to the outline, replacing the entry
  fireEvent.click(back)
  await screen.findByRole('list', { name: en.parts.listLabel })
  expect(seen.location?.search).toBe('')
  expect(seen.navigation).toBe('REPLACE')
})

// The heads' buttons of a part by their accessible name.
const headButton = (part: string, word: string) =>
  within(partItem(part)).queryByRole('button', { name: `${word}: ${part}` })
const shownHeads = () =>
  ['Vocabulary', 'Dialogues', 'Quiz'].filter(
    (part) => headButton(part, 'Delete') !== null,
  )

function threeParts() {
  backend({
    [itemsOf('p1')]: () => json([theory('i1', 'A'), theory('i2', 'B', 2)]),
    [itemsOf('p2')]: () => json([theory('i3', 'C')]),
    [itemsOf('p3')]: () => json([theory('i4', 'D')]),
  })
}

test('[web-content-structure/R9-S17] Heads with items that no source names show the name and the count only', async () => {
  // given three parts with items and nothing selected, focused or acted on, at 80rem
  threeParts()
  open(lessonPath, linkState)
  await rowsOfPart('Quiz')

  // then no head has a button: not in the accessibility tree, not in the tab order
  expect(shownHeads()).toEqual([])
  const list = screen.getByRole('list', { name: en.parts.listLabel })
  for (const word of ['Delete', 'Rename', 'Up', 'Down', 'Hide from students']) {
    expect(
      within(list).queryAllByRole('button', { name: new RegExp(`^${word}: `) }),
    ).toEqual([])
  }
  // and each head still shows its name and its count
  expect(partItem('Dialogues').textContent).toContain('1\u00a0item')
  // the hidden buttons exist: they keep the lines' space
  for (const word of ['Delete', 'Rename', 'Up', 'Down', 'Hide from students']) {
    expect(
      within(list).queryAllByRole('button', {
        name: new RegExp(`^${word}: `),
        hidden: true,
      }),
    ).toHaveLength(3)
  }
})

test('[web-content-structure/R9-S19] A part whose items are loading shows its actions until the items answer', async () => {
  // given the items request of "Vocabulary" held, nothing selected or focused
  const vocabulary = held(() => json([theory('i1', 'A')]))
  backend({ [itemsOf('p1')]: vocabulary.route })
  open(lessonPath, linkState)
  await screen.findByRole('list', { name: en.parts.listLabel })

  // then its head shows both lines without the count and the body says "Loading…"
  expect(headButton('Vocabulary', 'Delete')).toBeTruthy()
  expect(headButton('Vocabulary', 'Down')).toBeTruthy()
  expect(partItem('Vocabulary').textContent).toContain(en.ui.loading)
  expect(partItem('Vocabulary').textContent).not.toContain('item')

  // when the items answer with an item, the head follows the reveal rule
  vocabulary.release()
  await rowsOfPart('Vocabulary')
  expect(headButton('Vocabulary', 'Delete')).toBeNull()
})

test('[web-content-structure/R9-S20] A part whose items failed shows its actions, and hides them after a retry that brings items', async () => {
  // given the items request of "Vocabulary" failing
  let answer: () => Response = () => problem(500, 'INTERNAL_ERROR')
  backend({ [itemsOf('p1')]: () => answer() })
  open(lessonPath, linkState)
  await screen.findByRole('list', { name: en.parts.listLabel })
  const retry = await within(partItem('Vocabulary')).findByRole('button', {
    name: en.ui.tryAgain,
  })

  // then its head shows both lines without the count
  expect(headButton('Vocabulary', 'Delete')).toBeTruthy()
  expect(headButton('Vocabulary', 'Up')).toBeTruthy()

  // when "Try again" succeeds with items
  answer = () => json([theory('i1', 'A')])
  fireEvent.click(retry)
  await rowsOfPart('Vocabulary')

  // then the press left focus in the part, and once it moves out the head follows the
  // reveal rule
  await waitFor(() =>
    expect(partItem('Vocabulary').contains(document.activeElement)).toBe(true),
  )
  h1().focus()
  await waitFor(() => expect(headButton('Vocabulary', 'Delete')).toBeNull())
})

test('[web-content-structure/R9-S21] On phones every head shows its actions, in English and in Russian', async () => {
  // given three parts with items at 360 CSS px, none selected
  setViewport(360)
  for (const language of ['en', 'ru'] as const) {
    await i18next.changeLanguage(language)
    threeParts()
    const view = open(lessonPath, linkState)
    await screen.findByRole('list', { name: i18next.t('parts.listLabel') })
    await waitFor(() =>
      expect(screen.queryByText(i18next.t('ui.loading'))).toBeNull(),
    )

    // then every head has its five buttons
    const list = screen.getByRole('list', {
      name: i18next.t('parts.listLabel'),
    })
    for (const part of Array.from(list.children) as HTMLElement[]) {
      expect(
        within(part)
          .getAllByRole('button')
          .filter((control) =>
            control.getAttribute('aria-label')?.includes(': '),
          ),
        language,
      ).toHaveLength(5)
    }
    view.unmount()
  }
})

test('[web-content-structure/R9-S22] The part of the selected row shows its actions, and the next selection moves them', async () => {
  // given three parts with items, hidden; the browser's mouse focus is not keyboard focus
  threeParts()
  open(lessonPath, linkState)
  const second = (await rowsOfPart('Dialogues'))[0]
  const third = (await rowsOfPart('Quiz'))[0]
  keyboardFocus = false

  // when the teacher presses the mouse button on a row of the second part and holds it
  fireEvent.mouseDown(second)
  // then no line moves (R9-S28)
  expect(shownHeads()).toEqual([])

  // and on release the click selects the item and the head is shown by the selection
  fireEvent.click(second)
  await waitFor(() => expect(shownHeads()).toEqual(['Dialogues']))
  expect(second.getAttribute('aria-current')).toBe('true')

  // when an item of the third part is chosen
  fireEvent.click(third)

  // then the third head shows and the second is hidden again
  await waitFor(() => expect(shownHeads()).toEqual(['Quiz']))
})

test('[web-content-structure/R9-S23] Keyboard focus in a part shows its actions and leaving it hides them', async () => {
  // given three parts with items, hidden, and focus on the first part's "Add item"
  threeParts()
  open(lessonPath, linkState)
  await screen.findByRole('list', { name: en.parts.listLabel })
  await rowsOfPart('Vocabulary')
  await rowsOfPart('Dialogues')
  await rowsOfPart('Quiz')
  const addFirst = within(partItem('Vocabulary')).getByRole('button', {
    name: en.items.add,
  })
  await rowsOfPart('Dialogues')
  keyboardFocus = false
  act(() => addFirst.focus())
  expect(shownHeads()).toEqual([])
  keyboardFocus = true

  // when focus enters the second part's first row by keyboard
  const row = (await rowsOfPart('Dialogues'))[0]
  act(() => row.focus())

  // then the second head shows both lines and its "Delete" is reachable
  expect(shownHeads()).toEqual(['Dialogues'])
  act(() => headButton('Dialogues', 'Delete')!.focus())
  expect(document.activeElement).toBe(headButton('Dialogues', 'Delete'))
  expect(shownHeads()).toEqual(['Dialogues'])

  // and when focus leaves the part its head is hidden again, here for the first part's
  // "Add item", whose own part is revealed by that focus
  act(() => addFirst.focus())
  expect(shownHeads()).toEqual(['Vocabulary'])
  act(() => screen.getByRole('button', { name: en.parts.add }).focus())
  expect(shownHeads()).toEqual([])
})

test('[web-content-structure/R9-S39] The tree and the rail item follow the width', async () => {
  const rail = () =>
    screen
      .getByRole('link', { name: en.rail.courses })
      .getAttribute('aria-current')
  // given the lesson page at 80rem and wider: the tree is in place
  backend({ 'teacher/courses/c1/students': () => json([]) })
  open(lessonPath, linkState)
  await screen.findByRole('list', { name: en.parts.listLabel })
  expect(screen.getByRole('navigation', { name: en.tree.label })).toBeTruthy()
  expect(rail()).toBe('page')

  // when the width is between 64rem and 80rem: a drawer, closed, with its button
  setViewport(1024)
  await waitFor(() =>
    expect(
      screen.queryByRole('navigation', { name: en.tree.label }),
    ).toBeNull(),
  )
  expect(screen.getByRole('button', { name: en.tree.show })).toBeTruthy()
  expect(rail()).toBe('page')

  // and below 64rem: no tree and no button, the title bar's back button leads to the course
  setViewport(360)
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: en.tree.show })).toBeNull(),
  )
  expect(screen.queryByRole('navigation', { name: en.tree.label })).toBeNull()
  expect(
    screen.getByRole('button', { name: `${en.titleBar.back}: English B1` }),
  ).toBeTruthy()
  expect(rail()).toBe('page')
})

// The phone editor view (task 5.1).
const phoneTap = async (index = 1) => {
  setViewport(360)
  backend({
    [itemsOf('p1')]: () =>
      json([
        theory('i1', 'A'),
        theory('i2', 'Goodbye!', 2),
        theory('i3', 'C', 3),
      ]),
  })
  open(lessonPath, linkState)
  fireEvent.click((await rowsOfPart('Vocabulary'))[index])
  return screen.findByRole('heading', { level: 2, name: 'Theory' })
}

test('[web-content-items/R1-S24] On phones a row opens the editor view', async () => {
  // given the outline at 360 CSS px
  // when the teacher taps the second row
  const editorHeading = await phoneTap()

  // then an entry is pushed with the marker, the outline is replaced by the editor view
  expect(seen.navigation).toBe('PUSH')
  expect(seen.location?.search).toBe('?item=i2')
  expect(seen.location?.state).toMatchObject({ itemEntry: true })
  expect(screen.queryByRole('list', { name: en.parts.listLabel })).toBeNull()
  // and the title bar keeps the h1 and the parent line, the back button is named by lesson
  expect(h1().textContent).toBe('Greetings')
  expect(screen.getByText('English B1')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Back: Greetings' })).toBeTruthy()
  // and focus is on the item's heading, the text is shown
  await waitFor(() => expect(document.activeElement).toBe(editorHeading))
  // (#119: the text is in the textarea and in the "How students see it" box)
  expect(screen.getAllByText('Goodbye!')).toHaveLength(2)
})

test('[web-content-items/R1-S25] On phones the back button returns to the outline and the open row', async () => {
  // given the editor view of a tapped item
  await phoneTap()

  // when the teacher presses the back button
  fireEvent.click(screen.getByRole('button', { name: 'Back: Greetings' }))

  // then the entry is popped (the marker), the address has no item, focus is on the row
  const rows = await rowsOfPart('Vocabulary')
  expect(seen.navigation).toBe('POP')
  expect(seen.location?.search).toBe('')
  await waitFor(() => expect(document.activeElement).toBe(rows[1]))
})

test('[web-content-items/R1-S26] A deep link opens the editor view and back replaces the entry', async () => {
  // given a deep link at 360 CSS px
  setViewport(360)
  backend({
    [itemsOf('p1')]: () => json([theory('i1', 'A'), theory('i2', 'B', 2)]),
  })
  open(`${lessonPath}?item=i2`, linkState)
  const back = await screen.findByRole('button', { name: 'Back: Greetings' })
  await screen.findByRole('heading', { level: 2, name: 'Theory' })

  // when the teacher presses the back button
  fireEvent.click(back)

  // then the entry is replaced (no marker), the outline shows with focus on the row
  const rows = await rowsOfPart('Vocabulary')
  expect(seen.navigation).toBe('REPLACE')
  expect(seen.location?.search).toBe('')
  expect(seen.location?.state).not.toMatchObject({ itemEntry: true })
  await waitFor(() => expect(document.activeElement).toBe(rows[1]))
})

test('[web-content-items/R1-S26] A deleted item in a deep link shows "Loading…" and then the outline', async () => {
  // given a deep link of an item that no part holds, the parts' items held
  setViewport(360)
  const gate = held(() => json([theory('i1', 'A')]))
  backend({ [itemsOf('p1')]: gate.route })
  open(`${lessonPath}?item=i2`, linkState)

  // then the editor view shows "Loading…" while the id is unresolved
  await screen.findByRole('button', { name: 'Back: Greetings' })
  await waitFor(() =>
    expect(screen.getAllByText(en.ui.loading)).toHaveLength(1),
  )

  // when every part has answered
  await gate.release()

  // then the outline is shown, the id is dropped, and no message is shown
  await screen.findByRole('list', { name: en.parts.listLabel })
  await waitFor(() => expect(seen.location?.search).toBe(''))
  expect(within(main()).queryByRole('alert')).toBeNull()
})

test('[web-content-items/R1-S31] The phone editor view shows "Loading…" and the back button works', async () => {
  // given a deep link with the items request of the holding part held
  setViewport(360)
  const gate = held(() => json([theory('i1', 'A'), theory('i2', 'B', 2)]))
  backend({ [itemsOf('p1')]: gate.route })
  open(`${lessonPath}?item=i2`, linkState)

  // then the view shows the back button and "Loading…", no head
  const back = await screen.findByRole('button', { name: 'Back: Greetings' })
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  expect(screen.queryByRole('heading', { level: 2, name: 'Theory' })).toBeNull()

  // when the request answers
  await gate.release()

  // then the head and the body are shown and the back button works
  await screen.findByRole('heading', { level: 2, name: 'Theory' })
  fireEvent.click(back)
  await screen.findByRole('list', { name: en.parts.listLabel })
})

test('[web-content-items/R1-S36] Back after a choice at 64rem and wider then narrowing replaces the entry', async () => {
  // given an item chosen by a row at 1024 (the entry replaced, no marker)
  setViewport(1024)
  backend({
    [itemsOf('p1')]: () => json([theory('i1', 'A'), theory('i2', 'B', 2)]),
  })
  open(lessonPath, linkState)
  fireEvent.click((await rowsOfPart('Vocabulary'))[1])
  await waitFor(() => expect(seen.location?.search).toBe('?item=i2'))
  expect(seen.location?.state).not.toMatchObject({ itemEntry: true })

  // when the window is narrowed and the back button pressed
  setViewport(768)
  fireEvent.click(
    await screen.findByRole('button', { name: 'Back: Greetings' }),
  )

  // then the entry is replaced by the outline address and focus is on the open row
  const rows = await rowsOfPart('Vocabulary')
  expect(seen.navigation).toBe('REPLACE')
  expect(seen.location?.pathname).toBe(lessonPath)
  expect(seen.location?.search).toBe('')
  await waitFor(() => expect(document.activeElement).toBe(rows[1]))
})

test('[web-content-items/R1-S36] An entry pushed at 360 keeps its marker after widening and narrowing', async () => {
  // given a tapped item, the window widened to 1100 and narrowed again
  await phoneTap()
  setViewport(1100)
  setViewport(360)

  // when the back button is pressed
  fireEvent.click(
    await screen.findByRole('button', { name: 'Back: Greetings' }),
  )

  // then the entry is popped, as in R1-S25
  await rowsOfPart('Vocabulary')
  expect(seen.navigation).toBe('POP')
  expect(seen.location?.search).toBe('')
})

test('[web-content-items/R3-S3] The phone head has "Delete" before "Up", "Down" and "Move" in the tab order', async () => {
  // given the editor view of a middle item
  await phoneTap()

  // then the buttons of the head (not the form's) are Delete, Up, Down, Move in the DOM order
  const names = within(
    screen.getByRole('region', { name: en.items.editor.label }),
  )
    .getAllByRole('button')
    .filter((button) => !button.closest('form'))
    .map((button) => button.textContent)
  expect(names).toEqual(['Delete', 'Up', 'Down', 'Move'])
})

// "Vocabulary", "Words" and "Dialogues"; "Words" may be deleted in another tab, after which
// the parts list answers without it (or with a 404 when the whole lesson is gone).
const wordsParts = [
  row('p1', 'Vocabulary', 1),
  row('p2', 'Words', 2),
  row('p3', 'Dialogues', 3),
]
function wordsBackend(
  routes: Record<string, Route>,
  after: () => 'kept' | 'partGone' | 'lessonGone',
) {
  const sent = { parts: 0 }
  backend({
    'teacher/courses/c1/lessons/l1/parts': () => {
      sent.parts++
      if (sent.parts === 1) return json(wordsParts)
      const state = after()
      if (state === 'lessonGone') return problem(404)
      return json(
        state === 'partGone'
          ? [row('p1', 'Vocabulary', 1), row('p3', 'Dialogues', 2)]
          : wordsParts,
      )
    },
    ...routes,
  })
  return sent
}

const h2 = (name: string) => screen.queryByRole('heading', { level: 2, name })

async function expectWordsLeft(sent: { parts: number }) {
  expect(await within(main()).findByText(en.parts.errors.gone)).toBeTruthy()
  expect(
    within(main())
      .getAllByRole('alert')
      .some((alert) => alert.textContent === en.parts.errors.gone),
  ).toBe(true)
  expect(h2('Words')).toBeNull()
  expect(sent.parts).toBe(2)
  expect(screen.queryByText(en.items.loadFailed)).toBeNull()
  expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
}

test('[web-content-items/R1-S38] A first items request answered 404 reloads the parts list and the part leaves, with focus kept', async () => {
  // given "Words" deleted in another tab after the parts list answered, its items request held
  const words = held(() => problem(404))
  const sent = wordsBackend(
    {
      [itemsOf('p1')]: () => json([theory('i1', 'A')]),
      [itemsOf('p2')]: words.route,
      [itemsOf('p3')]: () => json([theory('i3', 'C')]),
    },
    () => 'partGone',
  )
  open(lessonPath, linkState)
  await rowsOfPart('Dialogues')
  const focused = document.activeElement

  // when the first items request of "Words" answers 404
  words.release()

  // then the parts list is requested again and "Words" leaves with the message
  await expectWordsLeft(sent)
  // and the focus stays where it was
  expect(document.activeElement).toBe(focused)
})

test('[web-content-items/R1-S38] Focus inside a part that leaves after its first items load goes to the next head', async () => {
  for (const run of ['button', 'outside', 'head while listing']) {
    // given "Words" deleted elsewhere, its first items request held, and in the last run the
    // parts request after the 404 held too
    const words = held(() => problem(404))
    const list = held(() =>
      json([row('p1', 'Vocabulary', 1), row('p3', 'Dialogues', 2)]),
    )
    let lists = 0
    backend({
      'teacher/courses/c1/lessons/l1/parts': () => {
        lists++
        if (lists === 1) return json(wordsParts)
        if (run === 'head while listing') return list.route()
        return json([row('p1', 'Vocabulary', 1), row('p3', 'Dialogues', 2)])
      },
      [itemsOf('p1')]: () => json([theory('i1', 'A')]),
      [itemsOf('p2')]: words.route,
      [itemsOf('p3')]: () => json([theory('i3', 'C')]),
    })
    open(lessonPath, linkState)
    const rows = await rowsOfPart('Dialogues')

    // when focus is on a button of the head of "Words", or outside "Words", and the items
    // request answers 404
    const outside = rows[0]
    if (run === 'button') headButton('Words', 'Rename')!.focus()
    if (run === 'outside') outside.focus()
    await words.release()
    if (run === 'head while listing') {
      await waitFor(() => expect(lists).toBe(2))
      h2('Words')!.focus()
      expect(document.activeElement).toBe(h2('Words'))
      await list.release()
    }

    // then "Words" leaves; focus inside it is on the head of "Dialogues", else it stays
    await waitFor(() => expect(h2('Words')).toBeNull())
    expect(within(main()).getByText(en.parts.errors.gone)).toBeTruthy()
    await waitFor(() =>
      expect(document.activeElement).toBe(
        run === 'outside' ? outside : h2('Dialogues'),
      ),
    )
    cleanup()
  }
})

// "Words" (and "Dialogues" when `dialoguesToo`) deleted elsewhere before their first items
// requests answer, those requests held. `between` puts "Reading" between the two and
// "Writing" after them, both staying.
async function openWithHeldItems(dialoguesToo = false, between = false) {
  const [vocabulary, gone, dialoguesPart] = wordsParts
  const reading = row('p4', 'Reading', 3)
  const writing = row('p5', 'Writing', 5)
  const first = between
    ? [vocabulary, gone, reading, dialoguesPart, writing]
    : wordsParts
  const left = first.filter(
    (part) => part !== gone && !(dialoguesToo && part === dialoguesPart),
  )
  const words = held(() => problem(404))
  const dialogues = held(() =>
    dialoguesToo ? problem(404) : json([theory('i3', 'C')]),
  )
  let lists = 0
  backend({
    'teacher/courses/c1/lessons/l1/parts': () => {
      lists++
      return json(lists === 1 ? first : left)
    },
    [itemsOf('p1')]: () => json([theory('i1', 'A')]),
    [itemsOf('p2')]: words.route,
    [itemsOf('p3')]: dialogues.route,
    [itemsOf('p4')]: () => json([]),
    [itemsOf('p5')]: () => json([]),
  })
  open(lessonPath, linkState)
  await rowsOfPart('Vocabulary')
  return { words, dialogues }
}

test.each([
  ['the next head', false, false, 'Dialogues'],
  ['both gone, the nearest one left', true, false, 'Vocabulary'],
  ['both gone with a part between them', true, true, 'Reading'],
])(
  '[web-content-items/R1-S38] Focus on the tree link of a part that leaves after its first items load goes to a head: %s',
  async (_run, dialoguesToo, between, left) => {
    // given the items request of "Words" (and of "Dialogues") held, focus on the tree link
    // of "Words"
    const { words, dialogues } = await openWithHeldItems(dialoguesToo, between)
    const link = await within(tree()).findByRole('link', { name: 'Words' })
    link.focus()
    expect(document.activeElement).toBe(link)

    // when the requests answer 404
    await act(async () => {
      await words.release()
      await dialogues.release()
    })

    // then the link leaves with the part and the focus is on the nearest head still there
    await waitFor(() => expect(h2('Words')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(h2(left)))
    expect(link.isConnected).toBe(false)
  },
)

test('A part that leaves on a first load hands the focus on in the order last shown, not the one of its request', async () => {
  // given the items of "Words" held and "Vocabulary" then moved below "Words"
  const words = held(() => problem(404))
  let lists = 0
  backend({
    'teacher/courses/c1/lessons/l1/parts': () => {
      lists++
      if (lists === 1) return json(wordsParts)
      // the list after the move, then the one after the items 404
      return json(
        lists === 2
          ? [
              row('p2', 'Words', 1),
              row('p1', 'Vocabulary', 2),
              row('p3', 'Dialogues', 3),
            ]
          : [row('p1', 'Vocabulary', 1), row('p3', 'Dialogues', 2)],
      )
    },
    'teacher/courses/c1/lessons/l1/parts/p1/position': () =>
      json(row('p1', 'Vocabulary', 2)),
    [itemsOf('p1')]: () => json([theory('i1', 'A')]),
    [itemsOf('p2')]: words.route,
    [itemsOf('p3')]: () => json([theory('i3', 'C')]),
  })
  open(lessonPath, linkState)
  await rowsOfPart('Vocabulary')
  act(() => h2('Vocabulary')!.focus())
  act(() => headButton('Vocabulary', 'Down')!.focus())
  fireEvent.click(headButton('Vocabulary', 'Down')!)
  await waitFor(() =>
    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .map((head) => head.textContent)
        .slice(0, 2),
    ).toEqual(['Words', 'Vocabulary']),
  )
  act(() => h2('Words')!.focus())

  // when the first items request of "Words" answers 404
  await words.release()

  // then the next head of the order shown takes the focus
  await waitFor(() => expect(h2('Words')).toBeNull())
  await waitFor(() => expect(document.activeElement).toBe(h2('Vocabulary')))
})

test('[web-content-items/R1-S38] With nothing focused, a part that leaves after its first items load focuses no head', async () => {
  // given the items request of "Words" held and nothing focused
  const { words } = await openWithHeldItems()
  ;(document.activeElement as HTMLElement | null)?.blur()
  expect(document.activeElement).toBe(document.body)
  scrollIntoView.mockClear()

  // when it answers 404
  await words.release()

  // then "Words" leaves, and no head takes the focus or is scrolled to
  await waitFor(() => expect(h2('Words')).toBeNull())
  expect(within(main()).getByText(en.parts.errors.gone)).toBeTruthy()
  expect(document.activeElement).toBe(document.body)
  expect(scrollIntoView).not.toHaveBeenCalled()
})

test('[web-content-items/R1-S38] "Try again" of a part answered 404 reloads the parts list: the part leaves, or the lesson is not found', async () => {
  for (const lessonGone of [false, true]) {
    // given the items of "Words" failed with 500, then "Words" (or the lesson) deleted
    let deleted = false
    const sent = wordsBackend(
      {
        [itemsOf('p1')]: () => json([theory('i1', 'A')]),
        [itemsOf('p2')]: () =>
          deleted ? problem(404) : problem(500, 'INTERNAL_ERROR'),
        [itemsOf('p3')]: () => json([theory('i3', 'C')]),
      },
      () => (lessonGone ? 'lessonGone' : 'partGone'),
    )
    open(lessonPath, linkState)
    await rowsOfPart('Dialogues')
    const retry = await within(partItem('Words')).findByRole('button', {
      name: en.ui.tryAgain,
    })
    deleted = true

    // when the teacher presses "Try again" of "Words", which answers 404
    retry.focus()
    fireEvent.click(retry)

    if (lessonGone) {
      // then the page shows the lesson not-found state with focus on its h1
      expect(
        await within(main()).findByText(en.parts.lessonNotFound),
      ).toBeTruthy()
      await waitFor(() => expect(document.activeElement).toBe(h1()))
      expect(sent.parts).toBe(2)
      expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
    } else {
      // then "Words" leaves the outline with the message, focus on the next part's head
      await expectWordsLeft(sent)
      await waitFor(() => expect(document.activeElement).toBe(h2('Dialogues')))
    }
    cleanup()
  }
})

test('[web-content-items/R1-S38] "Try again" of the alert left by a failed list request after a move, answered 404, lets the part leave', async () => {
  // given the second item of "Words" selected and moved up, the list request after the move
  // failing, so its alert with "Try again" stays above the rows
  let words = 0
  const sent = wordsBackend(
    {
      [itemsOf('p1')]: () => json([theory('i1', 'A')]),
      [itemsOf('p2')]: () => {
        words++
        if (words === 1) {
          return json([theory('w1', 'One'), theory('w2', 'Two', 2)])
        }
        // the reload after the move fails; then "Words" is deleted in another tab
        return words === 2 ? problem(500, 'INTERNAL_ERROR') : problem(404)
      },
      [`${itemsOf('p2')}/w2/position`]: () => json(theory('w2', 'Two', 1)),
      [itemsOf('p3')]: () => json([theory('i3', 'C')]),
    },
    () => 'partGone',
  )
  open(`${lessonPath}?item=w2`, linkState)
  await rowsOfPart('Words')
  const editor = screen.getByRole('region', { name: en.items.editor.label })
  fireEvent.click(await within(editor).findByRole('button', { name: /^Up:/ }))
  const retry = await within(partItem('Words')).findByRole('button', {
    name: en.ui.tryAgain,
  })
  expect(await rowsOfPart('Words')).toHaveLength(2)

  // when the teacher presses its "Try again", which answers 404
  retry.focus()
  fireEvent.click(retry)

  // then "Words" leaves the outline with the message, focus on the next part's head
  await expectWordsLeft(sent)
  await waitFor(() => expect(document.activeElement).toBe(h2('Dialogues')))
})

// The open item's text field, and the run with unsaved changes in X (M27): "Words" has left
// the outline with its message, but the editor shows the gone state of R8-S19 with the typed
// text kept, `?item` still naming X and focus on "Close item"; "Close item" then drops the
// selection and the id by replacing the entry and focuses the head of "Dialogues", the part
// after "Words", with no second alert and no request (R8-S20).
const editorText = () =>
  within(screen.getByRole('region', { name: en.items.editor.label })).getByRole(
    'textbox',
    { name: en.items.theory.textLabel },
  )

async function expectGoneThenClosed(sent: { parts: number }, typed: string) {
  expect(await within(main()).findByText(en.parts.errors.gone)).toBeTruthy()
  expect(sent.parts).toBe(2)
  expect(h2('Words')).toBeNull()
  const editor = screen.getByRole('region', { name: en.items.editor.label })
  const close = await within(editor).findByRole('button', {
    name: en.items.editor.gone.close,
  })
  await waitFor(() => expect(document.activeElement).toBe(close))
  expect(within(editor).getByRole('alert').textContent).toBe(
    en.items.editor.gone.message,
  )
  expect((editorText() as HTMLTextAreaElement).value).toBe(typed)
  expect(
    within(editor).queryByRole('button', { name: en.items.editor.save }),
  ).toBeNull()
  expect(
    within(editor).queryByRole('button', { name: en.items.editor.discard }),
  ).toBeNull()
  expect(seen.location?.search).toBe('?item=x')
  expect(screen.queryByText(en.items.editor.empty)).toBeNull()

  const requests = fetchMock.mock.calls.length
  fireEvent.click(close)

  await waitFor(() => expect(seen.location?.search).toBe(''))
  expect(seen.navigation).toBe('REPLACE')
  expect(await screen.findByText(en.items.editor.empty)).toBeTruthy()
  await waitFor(() => expect(document.activeElement).toBe(h2('Dialogues')))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(within(main()).getAllByText(en.parts.errors.gone)).toHaveLength(1)
  expect(fetchMock.mock.calls.length).toBe(requests)
}

test('[web-content-items/R1-S39] A create that finds the part gone drops the selection of its item although another part failed', async () => {
  // given "Dialogues" failed, the item X of "Words" selected, and "Words" deleted
  let words = 0
  const sent = wordsBackend(
    {
      [itemsOf('p1')]: () => json([theory('i1', 'A')]),
      [itemsOf('p2')]: () => {
        words++
        return words === 1 ? json([theory('x', 'X')]) : problem(404)
      },
      [itemsOf('p3')]: () => problem(500, 'INTERNAL_ERROR'),
    },
    () => 'partGone',
  )
  open(`${lessonPath}?item=x`, linkState)
  await rowsOfPart('Words')
  await within(partItem('Dialogues')).findByRole('alert')

  // when the teacher picks "Theory" in the picker of "Words" and the create answers 404
  fireEvent.click(
    within(partItem('Words')).getByRole('button', { name: en.items.add }),
  )
  fireEvent.click(
    within(
      screen.getByRole('list', { name: en.items.picker.label }),
    ).getAllByRole('button')[0],
  )

  // then "Words" leaves and ?item is removed by replacing the entry
  expect(await within(main()).findByText(en.parts.errors.gone)).toBeTruthy()
  expect(sent.parts).toBe(2)
  await waitFor(() => expect(seen.location?.search).toBe(''))
  expect(seen.navigation).toBe('REPLACE')
  // and no row is selected, the editor pane shows the prompt
  expect(
    (await rowsOfPart('Vocabulary')).map((row) =>
      row.getAttribute('aria-current'),
    ),
  ).toEqual([null])
  expect(await screen.findByText(en.items.editor.empty)).toBeTruthy()
  cleanup()

  // given the same with the create held, and X given unsaved changes while it runs
  let calls = 0
  const create = held(() => problem(404))
  const again = wordsBackend(
    {
      [itemsOf('p1')]: () => json([theory('i1', 'A')]),
      [itemsOf('p2')]: () => {
        calls++
        return calls === 1 ? json([theory('x', 'X')]) : create.route()
      },
      [itemsOf('p3')]: () => problem(500, 'INTERNAL_ERROR'),
    },
    () => 'partGone',
  )
  open(`${lessonPath}?item=x`, linkState)
  await rowsOfPart('Words')
  await within(partItem('Dialogues')).findByRole('alert')
  fireEvent.click(
    within(partItem('Words')).getByRole('button', { name: en.items.add }),
  )
  fireEvent.click(
    within(
      screen.getByRole('list', { name: en.items.picker.label }),
    ).getAllByRole('button')[0],
  )
  fireEvent.change(editorText(), { target: { value: 'X typed' } })

  // when the create answers 404 and the parts list no longer holds "Words"
  create.release()

  // then the editor shows the gone state, and "Close item" drops the selection
  await expectGoneThenClosed(again, 'X typed')
})

test('[web-content-items/R1-S39] A move whose list request finds the part gone drops the selection of an item chosen meanwhile', async () => {
  // given "Dialogues" failed, the items A and X of "Words", A selected and its move held
  let words = 0
  const move = held(() => problem(404))
  const sent = wordsBackend(
    {
      [itemsOf('p1')]: () => json([theory('i1', 'One')]),
      [itemsOf('p2')]: () => {
        words++
        return words === 1
          ? json([theory('a', 'A'), theory('x', 'X', 2)])
          : problem(404)
      },
      [`${itemsOf('p2')}/a/position`]: move.route,
      [itemsOf('p3')]: () => problem(500, 'INTERNAL_ERROR'),
    },
    () => 'partGone',
  )
  open(`${lessonPath}?item=a`, linkState)
  await rowsOfPart('Words')
  await within(partItem('Dialogues')).findByRole('alert')
  const editor = screen.getByRole('region', { name: en.items.editor.label })
  fireEvent.click(await within(editor).findByRole('button', { name: /^Down:/ }))
  // and X chosen by a row press while the move runs (R3-S29)
  fireEvent.click((await rowsOfPart('Words'))[1])
  await waitFor(() => expect(seen.location?.search).toBe('?item=x'))

  // when the move answers 404 and the items request of "Words" after it answers 404 too
  move.release()

  // then "Words" leaves and ?item is removed by replacing the entry
  expect(await within(main()).findByText(en.parts.errors.gone)).toBeTruthy()
  expect(sent.parts).toBe(2)
  await waitFor(() => expect(seen.location?.search).toBe(''))
  expect(seen.navigation).toBe('REPLACE')
  // and no row is selected, the editor pane shows the prompt
  expect(
    (await rowsOfPart('Vocabulary')).map((row) =>
      row.getAttribute('aria-current'),
    ),
  ).toEqual([null])
  expect(await screen.findByText(en.items.editor.empty)).toBeTruthy()
  cleanup()

  // given the same, and X given unsaved changes after the row press, while the move runs
  let calls = 0
  const moving = held(() => problem(404))
  const again = wordsBackend(
    {
      [itemsOf('p1')]: () => json([theory('i1', 'One')]),
      [itemsOf('p2')]: () => {
        calls++
        return calls === 1
          ? json([theory('a', 'A'), theory('x', 'X', 2)])
          : problem(404)
      },
      [`${itemsOf('p2')}/a/position`]: moving.route,
      [itemsOf('p3')]: () => problem(500, 'INTERNAL_ERROR'),
    },
    () => 'partGone',
  )
  open(`${lessonPath}?item=a`, linkState)
  await rowsOfPart('Words')
  await within(partItem('Dialogues')).findByRole('alert')
  fireEvent.click(
    await within(
      screen.getByRole('region', { name: en.items.editor.label }),
    ).findByRole('button', { name: /^Down:/ }),
  )
  fireEvent.click((await rowsOfPart('Words'))[1])
  await waitFor(() => expect(seen.location?.search).toBe('?item=x'))
  await waitFor(() =>
    expect((editorText() as HTMLTextAreaElement).value).toBe('X'),
  )
  fireEvent.change(editorText(), { target: { value: 'X typed' } })

  // when the move answers 404 and the items request of "Words" after it answers 404 too
  moving.release()

  // then the editor shows the gone state, and "Close item" drops the selection
  await expectGoneThenClosed(again, 'X typed')
})

const skipName = en.items.editor.skip
const skipLinks = () => screen.queryAllByRole('link', { name: skipName })

// Vocabulary: three items; Dialogues: one item.
function skipBackend() {
  backend({
    [itemsOf('p1')]: () =>
      json([theory('i1', 'A'), theory('i2', 'B', 2), theory('i3', 'C', 3)]),
    [itemsOf('p2')]: () => json([theory('d1', 'Hi')]),
  })
}

test('[web-content-items/R14-S1] The first link is the first stop of the part list, before the first part head', async () => {
  // given "Vocabulary" with the second item selected and "Dialogues", at 80rem
  skipBackend()

  // when the page is opened with ?item=i2
  open(`${lessonPath}?item=i2`, linkState)
  await rowsOfPart('Vocabulary')
  await screen.findByRole('heading', { level: 2, name: 'Theory' })

  // then the first of the two links is before the part list's first head and the only one
  // before the list
  const links = skipLinks()
  expect(links).toHaveLength(2)
  const firstHead = screen.getAllByRole('heading', { level: 2 })[0]
  const list = screen.getByRole('list', { name: en.parts.listLabel })
  expect(
    links[0].compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(list.contains(links[0])).toBe(false)
  expect(list.previousElementSibling).toBe(links[0])
  expect(firstHead.textContent).toBe('Vocabulary')
  // and it is a native link with a hash target, the editor head's title
  expect(links[0].tagName).toBe('A')
  expect(links[0].getAttribute('href')).toMatch(/^#/)
})

test('[web-content-items/R14-S2] Activating a link focuses the editor head title and changes nothing else', async () => {
  // given an item selected and the text of its editor changed
  skipBackend()
  open(`${lessonPath}?item=i2`, linkState)
  await rowsOfPart('Vocabulary')
  const heading = await screen.findByRole('heading', {
    level: 2,
    name: 'Theory',
  })
  fireEvent.change(editorText(), { target: { value: 'B typed' } })
  const length = window.history.length

  // when the teacher activates each link
  for (const link of skipLinks()) {
    link.focus()
    fireEvent.click(link)

    // then focus is on the heading, the address is unchanged, the text is kept and no dialog
    expect(document.activeElement).toBe(heading)
    expect(seen.location?.search).toBe('?item=i2')
    expect(seen.location?.hash).toBe('')
    expect((editorText() as HTMLTextAreaElement).value).toBe('B typed')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(window.history.length).toBe(length)
  }
})

test('[web-content-items/R14-S3] The second link follows only the selected row, inside its list item', async () => {
  // given the page with no item selected
  skipBackend()
  open(lessonPath, linkState)
  const rows = await rowsOfPart('Vocabulary')
  expect(skipLinks()).toHaveLength(0)

  // when the second row is chosen
  fireEvent.click(rows[1])
  await screen.findByRole('heading', { level: 2, name: 'Theory' })

  // then focus is on the row, the link follows the row's button in its list item, and the other
  // list items hold only their button
  expect(document.activeElement).toBe(rows[1])
  const [, second] = skipLinks()
  expect(second.parentElement).toBe(rows[1].parentElement)
  expect(rows[1].nextElementSibling).toBe(second)
  expect(rows[0].parentElement!.children).toHaveLength(1)
  expect(rows[2].parentElement!.children).toHaveLength(1)
  // and the row stays one button with no link inside
  expect(rows[1].querySelector('a')).toBeNull()
})

test('[web-content-items/R14-S5] Choosing another row moves the second link', async () => {
  // given the second row of "Vocabulary" selected
  skipBackend()
  open(`${lessonPath}?item=i2`, linkState)
  const vocabulary = await rowsOfPart('Vocabulary')
  await screen.findByRole('heading', { level: 2, name: 'Theory' })

  // when the first row of "Dialogues" is chosen
  const dialogues = await rowsOfPart('Dialogues')
  fireEvent.click(dialogues[0])

  // then the second link follows it, and exactly one of each link is on the page
  await waitFor(() => expect(seen.location?.search).toBe('?item=d1'))
  expect(vocabulary[1].parentElement!.children).toHaveLength(1)
  expect(dialogues[0].nextElementSibling).toBe(skipLinks()[1])
  expect(skipLinks()).toHaveLength(2)
})

test('[web-content-items/R14-S6] No link without an editor head to go to', async () => {
  // given no selection, a held item request, an unknown id and a narrow window
  const held1 = held(() => json([theory('i1', 'A'), theory('i2', 'B', 2)]))
  backend({
    [itemsOf('p1')]: held1.route,
    [itemsOf('p2')]: () => json([theory('d1', 'Hi')]),
  })

  // when the page shows the loading editor view of ?item=i2
  open(`${lessonPath}?item=i2`, linkState)
  await screen.findByRole('list', { name: en.parts.listLabel })
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))

  // then there is no link while it loads
  expect(skipLinks()).toHaveLength(0)

  // and after the answer both appear, and narrowing below 64rem removes both, widening restores
  held1.release()
  await screen.findByRole('heading', { level: 2, name: 'Theory' })
  expect(skipLinks()).toHaveLength(2)
  setViewport(1023)
  await waitFor(() => expect(skipLinks()).toHaveLength(0))
  setViewport(1100)
  await waitFor(() => expect(skipLinks()).toHaveLength(2))
})

test.each(['', '?item=nope'])(
  '[web-content-items/R14-S6] No link with the prompt shown (%j)',
  async (query) => {
    // given no selection, or an id no part holds
    skipBackend()

    // when the page is shown and every part has answered
    open(`${lessonPath}${query}`, linkState)
    await rowsOfPart('Vocabulary')
    await rowsOfPart('Dialogues')

    // then the page holds no link
    await waitFor(() => expect(seen.location?.search).toBe(''))
    expect(skipLinks()).toHaveLength(0)
  },
)

test('[web-content-items/R14-S8] Both links read in Russian', async () => {
  // given the UI language ru and an item selected
  await i18next.changeLanguage('ru')
  skipBackend()

  // when the page is shown
  open(`${lessonPath}?item=i2`, linkState)
  await screen.findByRole('list', { name: ru.parts.listLabel })
  await screen.findByRole('region', { name: ru.items.editor.label })

  // then both links read the Russian text
  await waitFor(() =>
    expect(
      screen.getAllByRole('link', { name: ru.items.editor.skip }),
    ).toHaveLength(2),
  )
  expect(ru.items.editor.skip).toBe('Перейти к редактору элемента')
})

// The test registry of web-content-items R15 (design.md decision 8): "Stub ready" starts with
// a payload, "Stub draft" (short name "Stub") with none and gives a draft payload for its
// Editor of one text input "Value". No entry of the application's registry is a draft type.
type DraftPayload = { value: string }
const draftLangs: string[] = []
// The `errors` the Editor was given, one entry per render.
const draftErrors: PayloadErrors[] = []
// The draft rows and the saved rows in the DOM after each commit that re-rendered the Editor.
const commitRows: { draft: number; saved: number }[] = []
function DraftEditor({ payload, onChange, errors }: EditorProps<DraftPayload>) {
  useLayoutEffect(() => {
    commitRows.push({
      draft: document.querySelectorAll('[data-draft-row]').length,
      saved: document.querySelectorAll('[data-item-id]').length,
    })
  })
  useLayoutEffect(() => {
    draftErrors.push(errors)
  })
  const own = errors['payload.value']
  return (
    <div>
      <label>
        Value
        <input
          value={payload.value}
          aria-invalid={own ? true : undefined}
          onChange={(event) => onChange({ value: event.target.value })}
        />
      </label>
      {own ? <p>{`Value error ${own.join(',')}`}</p> : null}
    </div>
  )
}
function stubEntry(
  code: string,
  key: string,
  starting: DraftPayload | null,
): AnyItemTypeEntry {
  return {
    code,
    names: {
      short: `test.${key}.short`,
      full: `test.${key}.full`,
      description: `test.${key}.description`,
    },
    icon: 'tTheory',
    initialPayload: () => starting,
    ...(starting === null
      ? {
          draftPayload: (lang: string) => {
            draftLangs.push(lang)
            return { value: '' }
          },
        }
      : {}),
    outlineText: (payload: DraftPayload) => payload.value,
    Editor: DraftEditor,
    project: (payload: DraftPayload) => payload,
    View: ({ content }: { content: DraftPayload }) => (
      <p>{`Shown ${content.value}`}</p>
    ),
  } as AnyItemTypeEntry
}
const draftRegistry: readonly AnyItemTypeEntry[] = [
  stubEntry('stub-ready', 'stubReady', { value: 'x' }),
  stubEntry('stub-draft', 'stubDraft', null),
  theoryEntry,
]

// The requests sent with a method other than GET, and every request sent.
const writes = () =>
  (fetchMock.mock.calls as [string, RequestInit | undefined][])
    .filter(([, init]) => init?.method !== undefined && init.method !== 'GET')
    .map(([url, init]) => `${init!.method} ${String(url).replace('/api/', '')}`)
const requests = () => fetchMock.mock.calls.length

// Answers every POST with `answer`, the rest as `backend` does.
function answerPosts(answer: () => Response) {
  const base = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation((url: string, init?: RequestInit) =>
    init?.method === 'POST' ? Promise.resolve(answer()) : base(url, init),
  )
}

function openDraftPage(path = lessonPath) {
  draftLangs.length = 0
  return open(path, linkState, draftRegistry)
}

const addItem = (part: string) =>
  within(partItem(part)).getByRole('button', { name: en.items.add })
const pickerEntry = (name: RegExp) =>
  within(screen.getByRole('list', { name: en.items.picker.label })).getByRole(
    'button',
    { name },
  )
const draftRows = () => document.querySelectorAll('[data-draft-row]')
const editorPane = () =>
  screen.getByRole('region', {
    name: new RegExp(`^(${en.items.editor.label}|${ru.items.editor.label})$`),
  })
const titleField = () =>
  within(editorPane()).getByRole('textbox', {
    name: new RegExp(
      `^(${en.items.editor.titleLabel.replace(/[()]/g, '\\$&')}|${ru.items.editor.titleLabel.replace(/[()]/g, '\\$&')})$`,
    ),
  }) as HTMLInputElement
const valueField = () =>
  within(editorPane()).getByRole('textbox', {
    name: 'Value',
  }) as HTMLInputElement

// Opens the picker of `part` and picks "Stub draft", once the rows of the part are shown.
async function pickDraft(part: string) {
  await rowsOfPart(part)
  fireEvent.click(addItem(part))
  fireEvent.click(pickerEntry(/Stub draft/))
  await waitFor(() => expect(draftRows()).toHaveLength(1))
}

function draftBackend(extra: Record<string, Route> = {}) {
  backend({
    [itemsOf('p1')]: () => json([theory('i1', 'A'), theory('i2', 'B', 2)]),
    [itemsOf('p2')]: () => json([theory('d1', 'Hi')]),
    ...extra,
  })
}

test('[web-content-items/R15-S1] A pick opens the draft, sends no request and focuses the Title field', async () => {
  // given the part "Vocabulary" with two theory items, the picker open at 80rem and wider
  draftBackend()
  openDraftPage()
  await rowsOfPart('Vocabulary')
  fireEvent.click(addItem('Vocabulary'))
  const sent = requests()

  // when the teacher activates the entry "Stub draft"
  const entry = pickerEntry(/Stub draft/)
  fireEvent.click(entry)
  expect(entry.getAttribute('aria-busy')).toBeNull()

  // then no request is sent, the panel closes and a third row is last in "Vocabulary",
  // selected, with ?item=new set by replacing the entry
  await waitFor(() => expect(draftRows()).toHaveLength(1))
  expect(requests()).toBe(sent)
  expect(screen.queryByRole('list', { name: en.items.picker.label })).toBeNull()
  const rows = await rowsOfPart('Vocabulary')
  expect(rows).toHaveLength(3)
  expect(rows[2].getAttribute('aria-current')).toBe('true')
  expect(seen.location?.search).toBe('?item=new')
  expect(seen.navigation).toBe('REPLACE')

  // and the Editor got draftPayload("en"), the Title field has the focus
  expect(valueField().value).toBe('')
  expect(draftLangs.length).toBeGreaterThan(0)
  expect(new Set(draftLangs)).toEqual(new Set(['en']))
  await waitFor(() => expect(document.activeElement).toBe(titleField()))

  // and the count still reads "2 items" and no status is announced
  expect(partItem('Vocabulary').textContent).toContain('2 items')
  for (const status of screen.queryAllByRole('status')) {
    expect(status.textContent).toBe('')
  }
})

test('[web-content-items/R15-S2] The pane of a draft shows its head, its fields and its footer', async () => {
  // given the draft open and untouched at 80rem and wider
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  const pane = editorPane()

  // then the head shows the type's full name as the h2, the position line, no word buttons
  const heading = within(pane).getByRole('heading', { level: 2 })
  expect(heading.textContent).toBe('Stub draft')
  expect(heading.getAttribute('tabindex')).toBe('-1')
  expect(within(pane).getByText('New item in “Vocabulary”')).toBeTruthy()
  for (const word of ['Up', 'Down', 'Delete', 'Move']) {
    expect(
      within(pane).queryByRole('button', { name: new RegExp(`^${word}`) }),
    ).toBeNull()
  }

  // and the Title field, the Editor, "Save", "Discard" (enabled) and the note, in this order
  const save = within(pane).getByRole('button', { name: en.items.editor.save })
  const discard = within(pane).getByRole('button', {
    name: en.items.editor.discard,
  })
  expect((save as HTMLButtonElement).disabled).toBe(false)
  expect((discard as HTMLButtonElement).disabled).toBe(false)
  const stops = Array.from(
    pane.querySelectorAll<HTMLElement>('input, button, a[href]'),
  )
  expect(stops).toEqual([titleField(), valueField(), save, discard])
  const note = save.closest('footer')!.lastElementChild as HTMLElement
  expect(note.textContent).toBe('Not saved yet')
  expect(note.querySelector('svg')).toBeNull()

  // and whatever is typed, the note and the heading stay as they are
  fireEvent.change(titleField(), { target: { value: 'My title' } })
  fireEvent.change(valueField(), { target: { value: 'typed' } })
  expect(note.textContent).toBe('Not saved yet')
  expect(heading.textContent).toBe('Stub draft')
  expect(within(pane).queryByText(en.items.editor.note.unsaved)).toBeNull()
  expect((discard as HTMLButtonElement).disabled).toBe(false)

  // and the preview area is the heading and the muted line, with no box
  const previewHeading = within(pane).getByRole('heading', {
    level: 3,
    name: en.items.editor.preview.heading,
  })
  expect(
    within(pane).getByText('Appears here after you save the item.'),
  ).toBeTruthy()
  expect(previewHeading.parentElement!.parentElement!.children).toHaveLength(2)
  expect(within(pane).queryByText(/^Shown /)).toBeNull()
})

test('[web-content-items/R15-S3] On phones a draft opens the editor view with an entry that carries the marker', async () => {
  // given the picker open at 360 CSS px
  setViewport(360)
  draftBackend()
  openDraftPage()
  await rowsOfPart('Vocabulary')
  fireEvent.click(addItem('Vocabulary'))
  const sent = requests()

  // when the teacher activates "Stub draft"
  fireEvent.click(pickerEntry(/Stub draft/))

  // then no request is sent and ?item=new is added by pushing an entry with the marker
  await screen.findByRole('button', { name: 'Back: Greetings' })
  expect(requests()).toBe(sent)
  expect(seen.location?.search).toBe('?item=new')
  expect(seen.navigation).toBe('PUSH')
  expect(seen.location?.state).toMatchObject({ itemEntry: true })

  // and the editor view replaces the outline, with the Title field focused, no draft row, and
  // the type's name on the muted line above the "How students see it" heading
  expect(screen.queryByRole('list', { name: en.parts.listLabel })).toBeNull()
  expect(draftRows()).toHaveLength(0)
  await waitFor(() => expect(document.activeElement).toBe(titleField()))
  const previewHeading = within(editorPane()).getByRole('heading', {
    level: 3,
    name: en.items.editor.preview.heading,
  })
  expect(previewHeading.previousElementSibling!.textContent).toBe('Stub draft')
  expect(
    within(editorPane()).getByRole('heading', { level: 2 }).textContent,
  ).toBe('Stub draft')
})

test('[web-content-items/R15-S4] A pick in a part of 50 items shows the limit banner and opens no draft', async () => {
  // given "Vocabulary" with 50 loaded items and an item of "Dialogues" open and untouched
  draftBackend({
    [itemsOf('p1')]: () =>
      json(
        Array.from({ length: 50 }, (_, i) => theory(`x${i}`, `T${i}`, i + 1)),
      ),
  })
  openDraftPage(`${lessonPath}?item=d1`)
  await rowsOfPart('Vocabulary')
  await waitFor(() => expect(editorText()).toBeTruthy())
  fireEvent.click(addItem('Vocabulary'))
  const sent = requests()

  // when the teacher activates "Stub draft"
  const entry = pickerEntry(/Stub draft/)
  fireEvent.click(entry)

  // then no request is sent, the panel stays open with the danger alert and the entries are
  // enabled, and focus is on the pressed entry
  const panel = await screen.findByRole('list', {
    name: en.items.picker.label,
  })
  await waitFor(() =>
    expect(within(panel.parentElement!).getByRole('alert').textContent).toBe(
      en.errors.ITEM_LIMIT_REACHED,
    ),
  )
  expect(requests()).toBe(sent)
  for (const button of within(panel).getAllByRole('button')) {
    expect((button as HTMLButtonElement).disabled).toBe(false)
  }
  await waitFor(() => expect(document.activeElement).toBe(entry))

  // and no draft row is added, ?item and the open item are unchanged
  expect(draftRows()).toHaveLength(0)
  expect(seen.location?.search).toBe('?item=d1')
  expect((editorText() as HTMLTextAreaElement).value).toBe('Hi')

  // and in a second run a pick of "Stub ready" in the same part still sends its POST
  answerPosts(() => problem(409, 'ITEM_LIMIT_REACHED'))
  fireEvent.click(pickerEntry(/Stub ready/))
  await waitFor(() => expect(writes()).toEqual([`POST ${itemsOf('p1')}`]))
})

test('[web-content-items/R15-S5] A second draft replaces the first and at most one draft exists', async () => {
  // given a draft open and untouched in "Vocabulary", and the part "Dialogues"
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')

  // when the teacher presses "Add item" of "Dialogues" and picks "Stub draft"
  fireEvent.click(addItem('Dialogues'))
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.click(pickerEntry(/Stub draft/))

  // then the untouched draft is dropped silently and a new one is last in "Dialogues"
  await waitFor(() =>
    expect(
      within(partItem('Dialogues')).getAllByRole('button', {
        name: /Stub, Not saved yet/,
      }),
    ).toHaveLength(1),
  )
  expect(draftRows()).toHaveLength(1)
  expect(await rowsOfPart('Vocabulary')).toHaveLength(2)
  expect(seen.location?.search).toBe('?item=new')
  expect(titleField().value).toBe('')
  await waitFor(() => expect(document.activeElement).toBe(titleField()))

  // and in a further run the pick of "Stub ready" drops the untouched draft silently and
  // creates that item
  cleanup()
  fetchMock.mockReset()
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  answerPosts(() => json(theory('n1', 'x', 3), 201))
  fireEvent.click(addItem('Dialogues'))
  fireEvent.click(pickerEntry(/Stub ready/))
  await waitFor(() => expect(writes()).toEqual([`POST ${itemsOf('p2')}`]))
  await waitFor(() => expect(draftRows()).toHaveLength(0))
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitFor(() => expect(seen.location?.search).toBe('?item=n1'))

  // and in a second run, with the Title field typed in, "Add item" asks first and the picker
  // does not open before the answer
  cleanup()
  fetchMock.mockReset()
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fireEvent.change(titleField(), { target: { value: 'Intro' } })
  fireEvent.click(addItem('Dialogues'))
  const dialog = await screen.findByRole('dialog')
  expect(
    within(dialog).getByRole('heading', { name: en.items.discard.title }),
  ).toBeTruthy()
  expect(screen.queryByRole('list', { name: en.items.picker.label })).toBeNull()
})

// The entries of web-content-items R15-S9: "Stub focus" has a `tabindex="-1"` wrapper first,
// then a disabled button "Off", a button "Hidden" with `display: none`, the input "Value" and a button "Other"; "Stub bare" holds only a `tabindex="-1"` element.
function FocusEditor({ payload, onChange }: EditorProps<DraftPayload>) {
  return (
    <div tabIndex={-1} aria-label="Zone">
      <button type="button" disabled>
        Off
      </button>
      <button
        type="button"
        ref={(button) => button?.style.setProperty('display', 'none')}
      >
        Hidden
      </button>
      <label>
        Value
        <input
          value={payload.value}
          onChange={(event) => onChange({ value: event.target.value })}
        />
      </label>
      <button type="button">Other</button>
    </div>
  )
}
function BareEditor() {
  return <div tabIndex={-1} aria-label="Zone" />
}
const focusRegistry: readonly AnyItemTypeEntry[] = [
  ...draftRegistry,
  {
    ...stubEntry('stub-focus', 'stubFocus', null),
    draftFocus: 'editor',
    Editor: FocusEditor,
  } as AnyItemTypeEntry,
  {
    ...stubEntry('stub-bare', 'stubBare', null),
    draftFocus: 'editor',
    Editor: BareEditor,
  } as AnyItemTypeEntry,
]

test.each([
  { width: 1280, phone: false },
  { width: 360, phone: true },
])(
  '[web-content-items/R15-S9] A draft of an entry with draftFocus focuses the first control of its Editor (width $width)',
  async ({ width, phone }) => {
    // given the test registry of R15-S1 with "Stub focus" and "Stub bare"; jsdom has no
    // `checkVisibility`, so the test defines it for the run
    Object.defineProperty(HTMLElement.prototype, 'checkVisibility', {
      configurable: true,
      value(this: HTMLElement) {
        return getComputedStyle(this).display !== 'none'
      },
    })
    onTestFinished(() => {
      Reflect.deleteProperty(HTMLElement.prototype, 'checkVisibility')
    })
    setViewport(width)
    draftBackend()
    open(lessonPath, linkState, focusRegistry)
    await rowsOfPart('Vocabulary')
    fireEvent.click(addItem('Vocabulary'))
    const sent = requests()

    // when the teacher activates "Stub focus"
    fireEvent.click(pickerEntry(/Stub focus/))

    // then no request is sent, the draft opens as R15-S1 and R15-S3 say, and focus is on the
    // input "Value", not on the wrapper before it, with the Title field above and not focused
    await waitFor(() =>
      expect(document.activeElement).toBe(
        within(editorPane()).getByRole('textbox', { name: 'Value' }),
      ),
    )
    expect(requests()).toBe(sent)
    expect(seen.location?.search).toBe('?item=new')
    expect(document.activeElement).not.toBe(titleField())
    expect(document.activeElement).not.toBe(
      within(editorPane()).getByRole('button', { name: 'Off' }),
    )
    expect(document.activeElement).not.toBe(
      within(editorPane()).getByText('Hidden'),
    )
    expect(document.activeElement).not.toBe(
      within(editorPane()).getByLabelText('Zone'),
    )
    expect(titleField()).toBeTruthy()
    expect(draftRows()).toHaveLength(phone ? 0 : 1)

    // and the tab order after the head is the Title field, the Editor's controls, "Save" and
    // "Discard"
    const stops = Array.from(
      editorPane().querySelectorAll<HTMLElement>(
        'input, button:not(:disabled)',
      ),
    ).filter((stop) => getComputedStyle(stop).display !== 'none')
    expect(stops.map((stop) => stop.textContent || stop.tagName)).toEqual([
      'INPUT',
      'INPUT',
      'Other',
      en.items.editor.save,
      en.items.editor.discard,
    ])

    // and for "Stub bare" focus is on the Title field, and for "Stub draft" too
    cleanup()
    fetchMock.mockReset()
    draftBackend()
    open(lessonPath, linkState, focusRegistry)
    await rowsOfPart('Vocabulary')
    fireEvent.click(addItem('Vocabulary'))
    fireEvent.click(pickerEntry(/Stub bare/))
    await waitFor(() => expect(document.activeElement).toBe(titleField()))
    cleanup()
    fetchMock.mockReset()
    draftBackend()
    open(lessonPath, linkState, focusRegistry)
    await rowsOfPart('Vocabulary')
    fireEvent.click(addItem('Vocabulary'))
    fireEvent.click(pickerEntry(/Stub draft/))
    await waitFor(() => expect(document.activeElement).toBe(titleField()))

    // and a second draft over an untouched one takes its focus from its own entry
    // (the outline is hidden on phones, so the second draft is a step of the wide run)
    if (!phone) {
      fireEvent.click(addItem('Dialogues'))
      fireEvent.click(pickerEntry(/Stub focus/))
      await waitFor(() =>
        expect(document.activeElement).toBe(
          within(editorPane()).getByRole('textbox', { name: 'Value' }),
        ),
      )
      fireEvent.click(addItem('Vocabulary'))
      fireEvent.click(pickerEntry(/Stub draft/))
      await waitFor(() => expect(document.activeElement).toBe(titleField()))
    }
  },
)

test("[web-content-items/R15-S6] An open draft keeps its part's head actions shown", async () => {
  // given three parts with items, the heads hidden, no item selected, at 80rem and wider
  threeParts()
  openDraftPage()
  await rowsOfPart('Quiz')
  expect(shownHeads()).toEqual([])

  // when the teacher opens a draft in the second part
  await pickDraft('Dialogues')

  // then the head of the second part shows both lines and the other heads stay hidden
  expect(shownHeads()).toEqual(['Dialogues'])
  for (const word of ['Delete', 'Rename', 'Up', 'Down', 'Hide from students']) {
    expect(headButton('Dialogues', word), word).not.toBeNull()
  }
  // and the draft's part is the part that holds the draft row
  expect(partItem('Dialogues').querySelector('[data-draft-row]')).not.toBeNull()
  // and the lesson tree marks no part
  expect(tree().querySelectorAll('[aria-current="true"]')).toHaveLength(0)
})

test('[web-content-items/R1-S40] An open draft is one more row, last in its part, and is not counted', async () => {
  // given "Vocabulary" with two theory items and a draft open in it, at 80rem and wider
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')

  // then the list holds three rows, the draft's last, and no other draft row exists
  const rows = await rowsOfPart('Vocabulary')
  expect(rows).toHaveLength(3)
  expect(rows[0].textContent).toContain('A')
  expect(rows[1].textContent).toContain('B')
  expect(draftRows()).toHaveLength(1)
  expect(rows[2].hasAttribute('data-draft-row')).toBe(true)

  // and it is a button with none inside, showing the icon, the short name "Stub" and the
  // muted text, with the name "Stub, Not saved yet"
  const draft = screen.getByRole('button', { name: 'Stub, Not saved yet' })
  expect(draft).toBe(rows[2])
  expect(draft.querySelector('button')).toBeNull()
  expect(draft.querySelector('svg')).not.toBeNull()
  expect(draft.textContent).toBe('StubNot saved yet')

  // and it alone has aria-current="true", and the part's count reads "2 items"
  expect(rows.map((row) => row.getAttribute('aria-current'))).toEqual([
    null,
    null,
    'true',
  ])
  expect(partItem('Vocabulary').textContent).toContain('2 items')
})

test('[web-content-items/R1-S41] ?item=new with no draft is an unknown id', async () => {
  // given the address opened directly at 80rem and wider
  draftBackend()
  openDraftPage(`${lessonPath}?item=new`)

  // then the id is dropped by replacing the entry, no row is selected and the pane shows the
  // prompt, with no question
  await waitFor(() => expect(seen.location?.search).toBe(''))
  expect(seen.navigation).toBe('REPLACE')
  const rows = await rowsOfPart('Vocabulary')
  expect(rows.map((row) => row.getAttribute('aria-current'))).toEqual([
    null,
    null,
  ])
  expect(within(editorPane()).getByText(en.items.editor.empty)).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()

  // and in a second run, after a reload with a draft open, the draft is gone and so is the id
  cleanup()
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fireEvent.change(valueField(), { target: { value: 'typed' } })
  cleanup()
  draftBackend()
  openDraftPage(`${lessonPath}?item=new`)
  await waitFor(() => expect(seen.location?.search).toBe(''))
  expect(draftRows()).toHaveLength(0)
  expect(screen.queryByRole('dialog')).toBeNull()

  // and in a third run, reached by Forward while no draft exists, the id is dropped again
  cleanup()
  draftBackend()
  openDraftPage(`${lessonPath}?item=i1`)
  await waitFor(() => expect(editorText()).toBeTruthy())
  act(() => void seen.navigate!(`${lessonPath}?item=new`))
  await waitFor(() => expect(seen.location?.search).toBe(''))
  expect(seen.navigation).toBe('REPLACE')
  expect(screen.queryByRole('dialog')).toBeNull()

  // and in a fourth run at 360 CSS px the outline is shown
  cleanup()
  setViewport(360)
  draftBackend()
  openDraftPage(`${lessonPath}?item=new`)
  await waitFor(() => expect(seen.location?.search).toBe(''))
  expect(
    await screen.findByRole('list', { name: en.parts.listLabel }),
  ).toBeTruthy()
  expect(
    screen.queryByRole('region', { name: en.items.editor.label }),
  ).toBeNull()
})

test('[web-content-items/R14-S9] The links serve a draft', async () => {
  // given "Vocabulary" (three items) and "Dialogues" (one item) and a draft open in
  // "Vocabulary", at 80rem and wider
  skipBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fireEvent.change(valueField(), { target: { value: 'typed' } })

  // then the first link is the first stop of the part list and a second follows the draft's
  // row, in that row's list item after its button
  const links = skipLinks()
  expect(links).toHaveLength(2)
  const list = screen.getByRole('list', { name: en.parts.listLabel })
  expect(list.previousElementSibling).toBe(links[0])
  const draft = screen.getByRole('button', { name: 'Stub, Not saved yet' })
  expect(draft.nextElementSibling).toBe(links[1])
  expect(draft.parentElement).toBe(links[1].parentElement)
  const sent = requests()

  // and Enter on either link focuses the head's heading with the draft, the typed values and
  // the address unchanged, and no dialog and no request
  const heading = within(editorPane()).getByRole('heading', {
    level: 2,
    name: 'Stub draft',
  })
  for (const link of links) {
    link.focus()
    fireEvent.click(link)
    expect(document.activeElement).toBe(heading)
    expect(seen.location?.search).toBe('?item=new')
    expect(valueField().value).toBe('typed')
    expect(draftRows()).toHaveLength(1)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(requests()).toBe(sent)
  }
})

// The first Save of a draft (web-content-items R16).
const createdDraft = (title: string | null = 'Intro', value = 'x') => ({
  id: 'n1',
  type: 'stub-draft',
  title,
  payload: { value },
  position: 3,
  version: 1,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
})
const bodies = (method: string) =>
  (fetchMock.mock.calls as [string, RequestInit | undefined][])
    .filter(([, init]) => init?.method === method)
    .map(([, init]) => JSON.parse(String(init!.body)))
// Answers every request of `method` with `answer`, the rest as `backend` does.
function routeMethod(
  method: string,
  answer: () => Response | Promise<Response>,
) {
  const base = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation((url: string, init?: RequestInit) =>
    init?.method === method ? Promise.resolve(answer()) : base(url, init),
  )
}
const saveBtn = () =>
  within(editorPane()).getByRole('button', {
    name: new RegExp(
      `^(${en.items.editor.save}|${en.items.editor.saving}|${ru.items.editor.save}|${ru.items.editor.saving})$`,
    ),
  }) as HTMLButtonElement
const discardBtn = () =>
  within(editorPane()).getByRole('button', {
    name: new RegExp(
      `^(${en.items.editor.discard}|${ru.items.editor.discard})$`,
    ),
  }) as HTMLButtonElement
const footerNote = () =>
  saveBtn().closest('footer')!.lastElementChild as HTMLElement
const fillDraft = (title = 'Intro', value = 'x') => {
  if (title !== '') fireEvent.change(titleField(), { target: { value: title } })
  fireEvent.change(valueField(), { target: { value } })
}
const editorHeading = () =>
  within(editorPane()).getByRole('heading', { level: 2 }) as HTMLElement
const isAnnounced = (text: string) =>
  screen.getAllByRole('status').some((status) => status.textContent === text)

test('[web-content-items/R16-S1] Save sends one POST with its busy state; a Theory create keeps its body', async () => {
  // given the draft open in "Vocabulary" with the title "Intro" and the value "x", the POST held
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft()
  const gate = held(() => json(createdDraft(), 201))
  routeMethod('POST', gate.route)

  // when the teacher presses "Save", and presses it again while the request is held
  fireEvent.click(saveBtn())
  await waitFor(() => expect(bodies('POST')).toHaveLength(1))
  fireEvent.submit(saveBtn().closest('form')!)
  fireEvent.click(saveBtn())

  // then exactly one POST is sent, with the title
  expect(writes()).toEqual([`POST ${itemsOf('p1')}`])
  expect(bodies('POST')[0]).toEqual({
    type: 'stub-draft',
    payload: { value: 'x' },
    title: 'Intro',
  })
  // and while it is held "Save" reads "Saving…", busy and natively disabled, "Discard" is
  // disabled, the note keeps "Not saved yet", the fields stay editable and the draft stays
  expect(saveBtn().textContent).toContain(en.items.editor.saving)
  expect(saveBtn().getAttribute('aria-busy')).toBe('true')
  expect(saveBtn().disabled).toBe(true)
  expect(discardBtn().disabled).toBe(true)
  expect(footerNote().textContent).toBe(en.items.draft.notSaved)
  expect(titleField().disabled).toBe(false)
  expect(valueField().disabled).toBe(false)
  expect(draftRows()).toHaveLength(1)
  expect(seen.location?.search).toBe('?item=new')
  await gate.release()
  await waitFor(() => expect(draftRows()).toHaveLength(0))

  // and in a second run, with the Title field empty, the body has no title key
  cleanup()
  fetchMock.mockReset()
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft('', 'x')
  routeMethod('POST', () => json(createdDraft(null), 201))
  fireEvent.click(saveBtn())
  await waitFor(() => expect(bodies('POST')).toHaveLength(1))
  expect(bodies('POST')[0]).toEqual({
    type: 'stub-draft',
    payload: { value: 'x' },
  })
  expect('title' in bodies('POST')[0]).toBe(false)
  await waitFor(() => expect(draftRows()).toHaveLength(0))

  // and an untouched draft is saved the same way, with its draftPayload as it is
  cleanup()
  fetchMock.mockReset()
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  routeMethod('POST', () => json(createdDraft(null, ''), 201))
  fireEvent.click(saveBtn())
  await waitFor(() => expect(bodies('POST')).toHaveLength(1))
  expect(bodies('POST')[0]).toEqual({
    type: 'stub-draft',
    payload: { value: '' },
  })
})

test('[web-content-items/R16-S2] A 201 appends the item, selects it and focuses the heading', async () => {
  // given the draft of R16-S1 in "Vocabulary" with two items, the Save answered 201
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft()
  saveBtn().focus()
  routeMethod('POST', () => json(createdDraft(), 201))
  seen.log.length = 0

  // when the answer arrives
  fireEvent.click(saveBtn())

  // then the draft row has become the saved row, the third and selected, the count reads 3
  await waitFor(() => expect(seen.location?.search).toBe('?item=n1'))
  await waitFor(() => expect(draftRows()).toHaveLength(0))
  const rows = await rowsOfPart('Vocabulary')
  expect(rows).toHaveLength(3)
  expect(rows[2].getAttribute('aria-current')).toBe('true')
  expect(rows[2].textContent).toContain('Stub')
  expect(rows[2].textContent).toContain('x')
  expect(rows[2].textContent).not.toContain(en.items.draft.notSaved)
  expect(partItem('Vocabulary').textContent).toMatch(/3\s+items/)
  // and ?item is replaced by the new id, the pane shows the saved item's head and footer
  expect(seen.location?.search).toBe('?item=n1')
  expect(seen.log).toEqual(['REPLACE ?item=n1'])
  const pane = editorPane()
  expect(within(pane).getByText('Item 3 of 3 in “Vocabulary”')).toBeTruthy()
  for (const word of ['Up', 'Down', 'Delete', 'Move']) {
    expect(
      within(pane).getByRole('button', { name: new RegExp(`^${word}`) }),
    ).toBeTruthy()
  }
  expect(editorHeading().textContent).toBe('Intro')
  expect(footerNote().textContent).toBe(en.items.editor.note.saved)
  expect(footerNote().querySelector('svg')).not.toBeNull()
  expect(discardBtn().disabled).toBe(true)
  expect(
    within(pane).getByRole('heading', {
      name: en.items.editor.preview.heading,
    }),
  ).toBeTruthy()
  expect(within(pane).queryByText(en.items.draft.preview)).toBeNull()
  // and focus is on the editor heading, and "Item added." is announced
  await waitFor(() => expect(document.activeElement).toBe(editorHeading()))
  expect(isAnnounced(en.items.created)).toBe(true)

  // and the next Save is a PATCH with version 1
  routeMethod('PATCH', () =>
    json({ ...createdDraft('Intro', 'y'), version: 2 }),
  )
  fireEvent.change(valueField(), { target: { value: 'y' } })
  fireEvent.click(saveBtn())
  await waitFor(() => expect(bodies('PATCH')).toHaveLength(1))
  expect(bodies('PATCH')[0]).toMatchObject({ version: 1 })
})

test('[web-content-items/R16-S3] On phones the 201 keeps the history entry of the draft (the replace and the marker)', async () => {
  // given the draft opened at 360 CSS px by a pick that pushed an entry with the marker
  setViewport(360)
  draftBackend()
  openDraftPage()
  await rowsOfPart('Vocabulary')
  fireEvent.click(addItem('Vocabulary'))
  fireEvent.click(pickerEntry(/Stub draft/))
  await screen.findByRole('button', { name: 'Back: Greetings' })
  expect(seen.navigation).toBe('PUSH')
  fillDraft()
  routeMethod('POST', () => json(createdDraft(), 201))
  seen.log.length = 0

  // when the answer arrives (focus on "Save")
  saveBtn().focus()
  fireEvent.click(saveBtn())

  // then ?item=new was replaced by the new id with the marker kept, the editor view shows
  // the saved item and focus is on its heading
  await waitFor(() => expect(seen.location?.search).toBe('?item=n1'))
  expect(seen.log).toEqual(['REPLACE ?item=n1'])
  expect(seen.location?.state).toMatchObject({ itemEntry: true })
  await waitFor(() => expect(editorHeading().textContent).toBe('Intro'))
  await waitFor(() => expect(document.activeElement).toBe(editorHeading()))

  // and the back button goes back one entry to the outline, with the new row focused
  fireEvent.click(screen.getByRole('button', { name: 'Back: Greetings' }))
  await waitFor(() => expect(seen.location?.search).toBe(''))
  expect(seen.navigation).toBe('POP')
  const rows = await rowsOfPart('Vocabulary')
  expect(rows).toHaveLength(3)
  await waitFor(() => expect(document.activeElement).toBe(rows[2]))
})

test('[web-content-items/R16-S4] The 201 selects the new item once and drops no id', async () => {
  // given the Save held at 80rem and wider
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft()
  const gate = held(() => json(createdDraft(), 201))
  routeMethod('POST', gate.route)
  fireEvent.click(saveBtn())
  await waitFor(() => expect(bodies('POST')).toHaveLength(1))
  seen.log.length = 0

  // when the 201 arrives
  await gate.release()

  // then the page makes exactly one replace, from ?item=new to the new id, and the new item
  // is selected and shown, not the prompt
  await waitFor(() => expect(seen.location?.search).toBe('?item=n1'))
  await act(() => Promise.resolve())
  expect(seen.log).toEqual(['REPLACE ?item=n1'])
  expect(editorHeading().textContent).toBe('Intro')
  expect(screen.queryByText(en.items.editor.empty)).toBeNull()

  // and in a second run the press of another row before the answer asked first, and with
  // "Keep editing" the 201 acts as above
  cleanup()
  fetchMock.mockReset()
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft()
  const again = held(() => json(createdDraft(), 201))
  routeMethod('POST', again.route)
  fireEvent.click(saveBtn())
  await waitFor(() => expect(bodies('POST')).toHaveLength(1))
  const other = (await rowsOfPart('Dialogues'))[0]
  fireEvent.click(other)
  const dialog = await screen.findByRole('dialog')
  fireEvent.click(
    within(dialog).getByRole('button', { name: en.items.discard.cancel }),
  )
  seen.log.length = 0
  await again.release()
  await waitFor(() => expect(seen.location?.search).toBe('?item=n1'))
  await act(() => Promise.resolve())
  expect(seen.log).toEqual(['REPLACE ?item=n1'])
  expect(editorHeading().textContent).toBe('Intro')
})

// A 400 VALIDATION_FAILED answer with the field errors given.
const invalidAnswer = (errors: { field: string; code: string }[]) => () =>
  new Response(
    JSON.stringify({ status: 400, code: 'VALIDATION_FAILED', errors }),
    { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
  )

test('[web-content-items/R16-S5] A 400 is placed at the fields as for a PATCH', async () => {
  for (const lang of ['en', 'ru'] as const) {
    // given the draft with the Title field typed, the POST answered 400 at the payload and
    // the title
    draftBackend()
    openDraftPage()
    await pickDraft('Vocabulary')
    fireEvent.change(titleField(), { target: { value: 'Intro' } })
    await act(() => i18next.changeLanguage(lang))
    draftErrors.length = 0
    routeMethod(
      'POST',
      invalidAnswer([
        { field: 'payload.value', code: 'REQUIRED' },
        { field: 'title', code: 'TOO_LONG' },
      ]),
    )

    // when the teacher presses "Save"
    fireEvent.click(saveBtn())

    // then the Title field shows its message, the Editor receives its key and marks its
    // control, and focus is on the first marked control, the Title field
    await waitFor(() =>
      expect(titleField().getAttribute('aria-invalid')).toBe('true'),
    )
    const messages = i18next.getResourceBundle(lang, 'translation') as typeof en
    expect(editorPane().textContent).toContain(
      messages.items.editor.titleErrors.TOO_LONG,
    )
    expect(draftErrors.at(-1)).toEqual({ 'payload.value': ['REQUIRED'] })
    expect(valueField().getAttribute('aria-invalid')).toBe('true')
    await waitFor(() => expect(document.activeElement).toBe(titleField()))
    // and no footer banner, the typed values and the draft stay, "Save" is enabled
    expect(within(editorPane()).queryByRole('alert')).toBeNull()
    expect(titleField().value).toBe('Intro')
    expect(draftRows()).toHaveLength(1)
    expect(footerNote().textContent).toBe(messages.items.draft.notSaved)
    expect(saveBtn().disabled).toBe(false)
    expect(saveBtn().textContent).toBe(messages.items.editor.save)
    expect(seen.location?.search).toBe('?item=new')

    // and the next Save starts with errors {} again
    const before = draftErrors.length
    saveBtn().focus()
    fireEvent.click(saveBtn())
    await waitFor(() => expect(bodies('POST')).toHaveLength(2))
    await waitFor(() =>
      expect(
        draftErrors.slice(before).some((e) => Object.keys(e).length === 0),
      ).toBe(true),
    )
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-items/R16-S6] A 409 limit answer shows the limit message in the footer', async () => {
  for (const lang of ['en', 'ru'] as const) {
    // given the part shown with 2 items while the POST answers 409 ITEM_LIMIT_REACHED
    draftBackend()
    openDraftPage()
    await pickDraft('Vocabulary')
    fillDraft()
    await act(() => i18next.changeLanguage(lang))
    routeMethod('POST', () => problem(409, 'ITEM_LIMIT_REACHED'))

    // when the teacher presses "Save"
    saveBtn().focus()
    fireEvent.click(saveBtn())

    // then a danger alert with the limit text is in the footer, the typed values stay, the
    // note and the row read "Not saved yet", "Save" is enabled with focus, and no row is added
    const messages = i18next.getResourceBundle(lang, 'translation') as typeof en
    const banner = await within(editorPane()).findByRole('alert')
    expect(banner.textContent).toBe(messages.errors.ITEM_LIMIT_REACHED)
    expect(banner.textContent).not.toBe(messages.errors.generic)
    expect(saveBtn().closest('footer')!.contains(banner)).toBe(true)
    expect(titleField().value).toBe('Intro')
    expect(valueField().value).toBe('x')
    expect(footerNote().textContent).toBe(messages.items.draft.notSaved)
    expect(draftRows()).toHaveLength(1)
    expect(document.querySelectorAll('[data-item-id]')).toHaveLength(3)
    await waitFor(() => expect(saveBtn().disabled).toBe(false))
    await waitFor(() => expect(document.activeElement).toBe(saveBtn()))
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-items/R16-S7] A server error or a network failure keeps the draft', async () => {
  for (const failure of ['500', 'network'] as const) {
    // given the draft with a filled payload and the POST answered 500, then a network error
    draftBackend()
    openDraftPage()
    await pickDraft('Vocabulary')
    fillDraft()
    if (failure === '500') routeMethod('POST', () => problem(500, 'INTERNAL'))
    else {
      const base = fetchMock.getMockImplementation()!
      fetchMock.mockImplementation((url: string, init?: RequestInit) =>
        init?.method === 'POST'
          ? Promise.reject(new TypeError('Failed to fetch'))
          : base(url, init),
      )
    }

    // when the teacher presses "Save"
    saveBtn().focus()
    fireEvent.click(saveBtn())

    // then a danger alert reads the generic message above the note and the buttons, the
    // values stay, no row is added and "Save" is enabled with its idle label and focus
    const banner = await within(editorPane()).findByRole('alert')
    expect(banner.textContent).toBe(en.errors.generic)
    expect(saveBtn().closest('footer')!.contains(banner)).toBe(true)
    expect(titleField().value).toBe('Intro')
    expect(valueField().value).toBe('x')
    expect(draftRows()).toHaveLength(1)
    expect(await rowsOfPart('Vocabulary')).toHaveLength(3)
    await waitFor(() => expect(saveBtn().disabled).toBe(false))
    expect(saveBtn().textContent).toBe(en.items.editor.save)
    await waitFor(() => expect(document.activeElement).toBe(saveBtn()))

    // and the next Save removes the banner as the request starts and sends it again
    const gate = held(() => problem(500, 'INTERNAL'))
    routeMethod('POST', gate.route)
    fireEvent.click(saveBtn())
    await waitFor(() =>
      expect(within(editorPane()).queryByRole('alert')).toBeNull(),
    )
    await waitFor(() => expect(bodies('POST').length).toBeGreaterThan(1))
    await gate.release()
    cleanup()
    fetchMock.mockReset()
  }
})

// "Words" with a draft open, its title and payload typed.
async function wordsDraft(
  sent: () => 'kept' | 'partGone' | 'lessonGone',
  routes: Record<string, Route> = {},
) {
  const counted = wordsBackend(
    {
      [itemsOf('p1')]: () => json([theory('i1', 'A')]),
      [itemsOf('p2')]: () => json([theory('w1', 'One')]),
      [itemsOf('p3')]: () => json([theory('i3', 'C')]),
      ...routes,
    },
    sent,
  )
  openDraftPage()
  await pickDraft('Words')
  fillDraft()
  return counted
}

test('[web-content-items/R16-S8] A 404 takes the draft to the gone state', async () => {
  // given a draft open in "Words" with its title and payload typed, "Words" deleted elsewhere
  const sent = await wordsDraft(() => 'partGone')
  routeMethod('POST', () => problem(404))

  // when the teacher presses "Save"
  fireEvent.click(saveBtn())

  // then the parts list is requested again, "Words" leaves with its draft row and the alert,
  // and the pane shows the gone state with the typed values, ?item=new and "Close item" focused
  expect(await within(main()).findByText(en.parts.errors.gone)).toBeTruthy()
  expect(sent.parts).toBe(2)
  expect(h2('Words')).toBeNull()
  expect(draftRows()).toHaveLength(0)
  const close = await within(editorPane()).findByRole('button', {
    name: en.items.editor.gone.close,
  })
  await waitFor(() => expect(document.activeElement).toBe(close))
  expect(within(editorPane()).getByRole('alert').textContent).toBe(
    en.items.editor.gone.message,
  )
  expect(titleField().value).toBe('Intro')
  expect(valueField().value).toBe('x')
  expect(seen.location?.search).toBe('?item=new')
  expect(
    within(editorPane()).queryByRole('button', { name: en.items.editor.save }),
  ).toBeNull()

  // and "Close item" drops the draft and ?item, shows no second alert, sends no request, and
  // moves focus to the head of the part after "Words"
  const requestsBefore = requests()
  fireEvent.click(close)
  await waitFor(() => expect(seen.location?.search).toBe(''))
  expect(await screen.findByText(en.items.editor.empty)).toBeTruthy()
  await waitFor(() => expect(document.activeElement).toBe(h2('Dialogues')))
  expect(within(main()).getAllByText(en.parts.errors.gone)).toHaveLength(1)
  expect(requests()).toBe(requestsBefore)

  // and in a second run the whole lesson is gone: the lesson not-found state, focus on h1
  cleanup()
  fetchMock.mockReset()
  const lesson = await wordsDraft(() => 'lessonGone')
  routeMethod('POST', () => problem(404))
  fireEvent.click(saveBtn())
  expect(await within(main()).findByText(en.parts.lessonNotFound)).toBeTruthy()
  await waitFor(() => expect(document.activeElement).toBe(h1()))
  expect(lesson.parts).toBe(2)
})

test('[web-content-items/R16-S9] The session ends during the first Save', async () => {
  // given an edited draft and the POST answered 401
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft()
  routeMethod('POST', () => problem(401, 'UNAUTHENTICATED'))

  // when the teacher presses "Save"
  fireEvent.click(saveBtn())

  // then the session-ended flow runs and the login page is shown
  expect(
    await screen.findByRole('heading', { name: en.login.title }),
  ).toBeTruthy()
})

test('[web-content-items/R16-S10] The first Save and the other requests exclude each other', async () => {
  // given the draft open and the POST held
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft()
  const gate = held(() => json(createdDraft(), 201))
  routeMethod('POST', gate.route)
  fireEvent.click(saveBtn())
  await waitFor(() => expect(bodies('POST')).toHaveLength(1))
  const sent = requests()

  // when the teacher presses "Add item" of any part and "Up" or "Delete" of a part head
  fireEvent.click(addItem('Dialogues'))
  fireEvent.click(addItem('Vocabulary'))
  for (const part of ['Vocabulary', 'Dialogues']) {
    for (const word of ['Up', 'Down', 'Delete']) {
      const button = headButton(part, word)
      if (button) fireEvent.click(button)
    }
  }

  // then no request besides the held POST is sent and no dialog or picker opens
  expect(requests()).toBe(sent)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('list', { name: en.items.picker.label })).toBeNull()
  await gate.release()
  await waitFor(() => expect(draftRows()).toHaveLength(0))
})

test('[web-content-items/R16-S11] Leaving while the first Save runs asks, and a late answer only appends the row', async () => {
  for (const phone of [false, true]) {
    // given the draft open with "Save" pressed and the POST held (untouched: it still counts
    // as unsaved until the answer)
    if (phone) setViewport(360)
    draftBackend()
    openDraftPage()
    if (phone) {
      await rowsOfPart('Vocabulary')
      fireEvent.click(addItem('Vocabulary'))
      fireEvent.click(pickerEntry(/Stub draft/))
      await screen.findByRole('button', { name: 'Back: Greetings' })
    } else {
      await pickDraft('Vocabulary')
    }
    const gate = held(() => json(createdDraft(null, ''), 201))
    routeMethod('POST', gate.route)
    fireEvent.click(saveBtn())
    await waitFor(() => expect(bodies('POST')).toHaveLength(1))

    // when the teacher leaves (a row of another item; on phones the back button) and
    // activates "Discard changes", and the POST then answers 201
    if (phone) {
      fireEvent.click(screen.getByRole('button', { name: 'Back: Greetings' }))
    } else {
      fireEvent.click((await rowsOfPart('Dialogues'))[0])
    }
    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByRole('heading', { name: en.items.discard.title }),
    ).toBeTruthy()
    fireEvent.click(
      within(dialog).getByRole('button', { name: en.items.discard.confirm }),
    )
    await waitFor(() =>
      expect(seen.location?.search).toBe(phone ? '' : '?item=d1'),
    )
    const where = seen.location?.search
    seen.log.length = 0
    await gate.release()

    // then the draft does not return and the pane is not reopened: the 201 only appends the
    // row, announces, and moves nothing
    await waitFor(() => expect(isAnnounced(en.items.created)).toBe(true))
    await act(() => Promise.resolve())
    expect(seen.location?.search).toBe(where)
    expect(seen.log).toEqual([])
    expect(draftRows()).toHaveLength(0)
    if (phone) {
      expect(await rowsOfPart('Vocabulary')).toHaveLength(3)
      expect(
        (await rowsOfPart('Vocabulary')).some(
          (r) => r.getAttribute('aria-current') === 'true',
        ),
      ).toBe(false)
    } else {
      expect(await rowsOfPart('Vocabulary')).toHaveLength(3)
      expect(
        (await rowsOfPart('Dialogues'))[0].getAttribute('aria-current'),
      ).toBe('true')
    }
    cleanup()
    fetchMock.mockReset()
    setViewport(1280)
  }
  // and a failure after the leave is dropped: no banner, no list request, no focus change
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft()
  const late = held(() => problem(404))
  routeMethod('POST', late.route)
  fireEvent.click(saveBtn())
  await waitFor(() => expect(bodies('POST')).toHaveLength(1))
  fireEvent.click((await rowsOfPart('Dialogues'))[0])
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )
  await waitFor(() => expect(seen.location?.search).toBe('?item=d1'))
  const focused = document.activeElement
  const sentBefore = requests()
  await late.release()
  await act(() => Promise.resolve())
  expect(requests()).toBe(sentBefore)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(document.activeElement).toBe(focused)
  cleanup()
  fetchMock.mockReset()

  // and a 400, 409 or 500 after the leave is dropped the same way
  for (const [status, code] of [
    [400, 'VALIDATION_FAILED'],
    [409, 'CONFLICT'],
    [500, 'INTERNAL_ERROR'],
  ] as const) {
    draftBackend()
    openDraftPage()
    await pickDraft('Vocabulary')
    fillDraft()
    const lateFail = held(() => problem(status, code))
    routeMethod('POST', lateFail.route)
    fireEvent.click(saveBtn())
    await waitFor(() => expect(bodies('POST')).toHaveLength(1))
    fireEvent.click((await rowsOfPart('Dialogues'))[0])
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: en.items.discard.confirm,
      }),
    )
    await waitFor(() => expect(seen.location?.search).toBe('?item=d1'))
    const keptFocus = document.activeElement
    const sentThen = requests()
    await lateFail.release()
    await act(() => Promise.resolve())
    expect(requests(), String(status)).toBe(sentThen)
    expect(screen.queryByRole('alert'), String(status)).toBeNull()
    expect(document.activeElement, String(status)).toBe(keptFocus)
    expect(draftRows(), String(status)).toHaveLength(0)
    cleanup()
    fetchMock.mockReset()
  }

  // and a 401 after the leave still runs the session-ended flow
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft()
  const late401 = held(() => problem(401, 'UNAUTHENTICATED'))
  routeMethod('POST', late401.route)
  fireEvent.click(saveBtn())
  await waitFor(() => expect(bodies('POST')).toHaveLength(1))
  fireEvent.click((await rowsOfPart('Dialogues'))[0])
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )
  await waitFor(() => expect(seen.location?.search).toBe('?item=d1'))
  await late401.release()
  expect(
    await screen.findByRole('heading', { name: en.login.title }),
  ).toBeTruthy()
  cleanup()
  fetchMock.mockReset()

  // and with the dialog still open at the answer, the 201 moves no focus and the dialog stays;
  // "Keep editing" then leaves the saved item open
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft()
  const open201 = held(() => json(createdDraft(), 201))
  routeMethod('POST', open201.route)
  fireEvent.click(saveBtn())
  await waitFor(() => expect(bodies('POST')).toHaveLength(1))
  fireEvent.click((await rowsOfPart('Dialogues'))[0])
  const asking = await screen.findByRole('dialog')
  await open201.release()
  await waitFor(() => expect(seen.location?.search).toBe('?item=n1'))
  await act(() => Promise.resolve())
  expect(screen.getByRole('dialog')).toBe(asking)
  expect(document.activeElement).not.toBe(editorHeading())
  expect(asking.contains(document.activeElement)).toBe(true)
  fireEvent.click(
    within(asking).getByRole('button', { name: en.items.discard.cancel }),
  )
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(seen.location?.search).toBe('?item=n1')
  expect(editorHeading().textContent).toBe('Intro')
})

test('[web-content-items/R16-S12] Text typed while the first Save runs is kept as unsaved changes', async () => {
  for (const run of ['value', 'title', 'save'] as const) {
    // given the POST held, and in each run text typed in a field, or nothing typed
    draftBackend()
    openDraftPage()
    await pickDraft('Vocabulary')
    fillDraft()
    const gate = held(() => json(createdDraft('Intro', 'x'), 201))
    routeMethod('POST', gate.route)
    if (run === 'value') valueField().focus()
    else if (run === 'title') titleField().focus()
    else saveBtn().focus()
    fireEvent.click(saveBtn())
    await waitFor(() => expect(bodies('POST')).toHaveLength(1))
    if (run === 'value') {
      valueField().focus()
      fireEvent.change(valueField(), { target: { value: 'x!' } })
    } else if (run === 'title') {
      titleField().focus()
      fireEvent.change(titleField(), { target: { value: 'Intro 2' } })
    } else saveBtn().focus()

    // when the POST answers 201
    await gate.release()
    await waitFor(() => expect(seen.location?.search).toBe('?item=n1'))

    // then the row and the head show the saved item, the typed text is kept and the note
    // says so
    await waitFor(() => expect(draftRows()).toHaveLength(0))
    if (run === 'save') {
      expect(footerNote().textContent).toBe(en.items.editor.note.saved)
      await waitFor(() => expect(document.activeElement).toBe(editorHeading()))
    } else {
      expect(footerNote().textContent).toBe(en.items.editor.note.unsaved)
      expect(valueField().value).toBe(run === 'value' ? 'x!' : 'x')
      expect(titleField().value).toBe(run === 'title' ? 'Intro 2' : 'Intro')
      expect(editorHeading().textContent).toBe('Intro')
      // and focus stays in the field being typed in
      await act(() => Promise.resolve())
      expect(document.activeElement).toBe(
        run === 'value' ? valueField() : titleField(),
      )
      // and the next Save is a PATCH with version 1 and the typed values
      routeMethod('PATCH', () => json({ ...createdDraft(), version: 2 }))
      fireEvent.click(saveBtn())
      await waitFor(() => expect(bodies('PATCH')).toHaveLength(1))
      expect(bodies('PATCH')[0]).toMatchObject({
        version: 1,
        title: run === 'title' ? 'Intro 2' : 'Intro',
        payload: { value: run === 'value' ? 'x!' : 'x' },
      })
    }
    cleanup()
    fetchMock.mockReset()
  }
})

// Answers the held request and runs `type` before React renders the answer: inside one `act`
// renders wait until it ends. The page must have read `answer` first, so that `type` cannot
// come too early and pass without the window.
async function typeBeforeRender(
  release: () => unknown,
  answer: Response,
  type: () => void,
) {
  const read = watchCallerRead(answer)
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0))
  await act(async () => {
    void release()
    await tick()
    const reading = read()
    expect(reading, 'the answer was not read yet').toBeDefined()
    await reading
    await tick()
    type()
  })
}

test('[web-content-items/R16-S14] Text typed after the 201 and before the screen updates is kept', async () => {
  for (const run of ['value', 'title'] as const) {
    // given the draft with the POST held and "!" typed in "Value" while it is held
    draftBackend()
    openDraftPage()
    await pickDraft('Vocabulary')
    fillDraft()
    const answer = json(createdDraft(), 201)
    const gate = held(() => answer)
    routeMethod('POST', gate.route)
    fireEvent.click(saveBtn())
    await waitFor(() => expect(bodies('POST')).toHaveLength(1))
    fireEvent.change(valueField(), { target: { value: 'x!' } })

    // when the POST answers 201 and the teacher types before the screen has updated
    await typeBeforeRender(gate.release, answer, () => {
      expect(draftRows()).toHaveLength(1)
      if (run === 'value') {
        fireEvent.change(valueField(), { target: { value: 'x!?' } })
      } else {
        fireEvent.change(titleField(), { target: { value: 'Intros' } })
      }
    })
    await waitFor(() => expect(seen.location?.search).toBe('?item=n1'))
    await waitFor(() => expect(draftRows()).toHaveLength(0))

    // then the fields hold the typed text, the note says it is unsaved, and the head and the
    // row show the saved item
    const value = run === 'value' ? 'x!?' : 'x!'
    const title = run === 'title' ? 'Intros' : 'Intro'
    expect(valueField().value, run).toBe(value)
    expect(titleField().value, run).toBe(title)
    expect(footerNote().textContent, run).toBe(en.items.editor.note.unsaved)
    expect(editorHeading().textContent, run).toBe('Intro')
    const row = (await rowsOfPart('Vocabulary'))[2]
    // the row of this type shows its short name and the saved value
    expect(row.textContent, run).toBe('Stubx')

    // and the next Save sends one PATCH with the version 1 and the typed values
    routeMethod('PATCH', () => json({ ...createdDraft(), version: 2 }))
    fireEvent.click(saveBtn())
    await waitFor(() => expect(bodies('PATCH').length).toBeGreaterThan(0))
    expect(bodies('PATCH'), run).toEqual([
      { version: 1, title, payload: { value } },
    ])
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-items/R8-S40] Text typed after the 200 and before the screen updates is kept', async () => {
  for (const run of ['text', 'title'] as const) {
    // given a theory item with the version 3, "Hello" changed to "Hello!", the PATCH held
    const stored = { ...theory('i1', 'Hello'), version: 3 }
    const saved = { ...theory('i1', 'Hello!'), version: 4 }
    backend({ [itemsOf('p1')]: () => json([stored]) })
    open(`${lessonPath}?item=i1`, linkState)
    const textArea = () =>
      within(editorPane()).getByRole('textbox', {
        name: en.items.theory.textLabel,
      }) as HTMLTextAreaElement
    await waitFor(() => expect(textArea().value).toBe('Hello'))
    fireEvent.change(textArea(), { target: { value: 'Hello!' } })
    const answer = json(saved)
    const gate = held(() => answer)
    routeMethod('PATCH', gate.route)
    fireEvent.click(saveBtn())
    await waitFor(() => expect(bodies('PATCH')).toHaveLength(1))

    // when the PATCH answers 200 and the teacher types before the screen has updated
    await typeBeforeRender(gate.release, answer, () => {
      expect(saveBtn().textContent).toContain(en.items.editor.saving)
      if (run === 'text') {
        fireEvent.change(textArea(), { target: { value: 'Hello!?' } })
      } else {
        fireEvent.change(titleField(), { target: { value: 'Hi' } })
      }
    })
    await waitFor(() =>
      expect(saveBtn().textContent).toContain(en.items.editor.save),
    )

    // then the typed text is kept as unsaved, and the head and the row show the saved item
    const text = run === 'text' ? 'Hello!?' : 'Hello!'
    const title = run === 'title' ? 'Hi' : ''
    expect(textArea().value, run).toBe(text)
    expect(titleField().value, run).toBe(title)
    expect(footerNote().textContent, run).toBe(en.items.editor.note.unsaved)
    // an untitled item's head reads its type, the saved state: the typed title is not in it
    expect(editorHeading().textContent, run).toBe('Theory')
    const row = (await rowsOfPart('Vocabulary'))[0]
    expect(row.textContent, run).toContain('Hello!')
    expect(row.textContent, run).not.toContain('Hello!?')
    expect(row.textContent, run).not.toContain('Hi')

    // and the next Save sends one PATCH with the version 4, so it meets no conflict
    routeMethod('PATCH', () =>
      bodies('PATCH').at(-1).version === 4
        ? json({ ...saved, version: 5 })
        : problem(409, 'VERSION_CONFLICT'),
    )
    fireEvent.click(saveBtn())
    await waitFor(() => expect(bodies('PATCH').length).toBeGreaterThan(1))
    expect(bodies('PATCH').slice(1), run).toEqual([
      {
        version: 4,
        title: run === 'title' ? 'Hi' : null,
        payload: { text },
      },
    ])
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(within(editorPane()).queryByRole('alert'), run).toBeNull()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-items/R16-S13] A 404 where the part still exists shows the generic banner', async () => {
  // given a draft open in "Words" with a filled payload, the POST answered 404 and the parts
  // list requested again still holding "Words"
  const sent = await wordsDraft(() => 'kept')
  routeMethod('POST', () => problem(404))

  // when the teacher presses "Save"
  saveBtn().focus()
  fireEvent.click(saveBtn())

  // then a danger alert reads the generic message, the typed values, the draft and
  // ?item=new stay, no row is added and "Save" is enabled with focus
  const banner = await within(editorPane()).findByRole('alert')
  expect(banner.textContent).toBe(en.errors.generic)
  expect(sent.parts).toBe(2)
  expect(titleField().value).toBe('Intro')
  expect(valueField().value).toBe('x')
  expect(draftRows()).toHaveLength(1)
  expect(seen.location?.search).toBe('?item=new')
  expect(await rowsOfPart('Words')).toHaveLength(2)
  await waitFor(() => expect(saveBtn().disabled).toBe(false))
  await waitFor(() => expect(document.activeElement).toBe(saveBtn()))
  // and no gone state is shown and "Close item" does not appear
  expect(
    within(editorPane()).queryByRole('button', {
      name: en.items.editor.gone.close,
    }),
  ).toBeNull()
  expect(within(main()).queryByText(en.parts.errors.gone)).toBeNull()

  // and the next Save removes the banner and sends the request again
  fireEvent.click(saveBtn())
  await waitFor(() => expect(bodies('POST')).toHaveLength(2))
})

// Discarding a draft and leaving it (web-content-items R17).
const asked = () =>
  within(screen.getByRole('dialog')).getByRole('heading', {
    name: en.items.discard.title,
  })
const answerAsk = (name: string) =>
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name }),
  )
const noQuestion = () =>
  waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
const backButton = () => screen.getByRole('button', { name: 'Back: Greetings' })
const draftPhone = async () => {
  setViewport(360)
  draftBackend()
  openDraftPage()
  await rowsOfPart('Vocabulary')
  fireEvent.click(addItem('Vocabulary'))
  fireEvent.click(pickerEntry(/Stub draft/))
  await screen.findByRole('button', { name: 'Back: Greetings' })
  await waitFor(() => expect(document.activeElement).toBe(titleField()))
}

test('[web-content-items/R17-S1] Discard drops an untouched draft at once', async () => {
  // given the draft open and untouched at 80rem and wider
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  expect(discardBtn().disabled).toBe(false)
  expect(footerNote().textContent).toBe('Not saved yet')
  const sent = requests()

  // when the teacher presses "Discard"
  fireEvent.click(discardBtn())

  // then no dialog opens and no request is sent, the draft and its row are gone, ?item is
  // removed by replacing the entry, and the pane shows the prompt
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitFor(() => expect(draftRows()).toHaveLength(0))
  expect(requests()).toBe(sent)
  await waitFor(() => expect(seen.location?.search).toBe(''))
  expect(seen.navigation).toBe('REPLACE')
  expect(await screen.findByText(en.items.editor.empty)).toBeTruthy()
  expect(await rowsOfPart('Vocabulary')).toHaveLength(2)

  // and focus is on the "Add item" of the draft's part, whose head stays shown, and the tree
  // marks no part
  await waitFor(() =>
    expect(document.activeElement).toBe(addItem('Vocabulary')),
  )
  expect(shownHeads()).toContain('Vocabulary')
  expect(shownHeads()).not.toContain('Dialogues')
  expect(tree().querySelectorAll('[aria-current="true"]')).toHaveLength(0)

  // and in a second run at 360 CSS px the outline is shown with focus on that "Add item"
  cleanup()
  fetchMock.mockReset()
  await draftPhone()
  expect(discardBtn().disabled).toBe(false)
  const phoneSent = requests()
  fireEvent.click(discardBtn())
  expect(screen.queryByRole('dialog')).toBeNull()
  await screen.findByRole('list', { name: en.parts.listLabel })
  expect(requests()).toBe(phoneSent)
  expect(seen.location?.search).toBe('')
  expect(draftRows()).toHaveLength(0)
  await waitFor(() =>
    expect(document.activeElement).toBe(addItem('Vocabulary')),
  )
})

test('[web-content-items/R17-S2] Discard of an edited draft asks first', async () => {
  for (const run of ['title', 'editor', 'emptied', 'ru']) {
    // given the draft with its Title typed (the Editor's input, the title typed and emptied)
    const text = run === 'ru' ? ru : en
    draftBackend()
    openDraftPage()
    await pickDraft('Vocabulary')
    if (run === 'editor') {
      fireEvent.change(valueField(), { target: { value: 'typed' } })
    } else {
      fireEvent.change(titleField(), { target: { value: 'Intro' } })
    }
    if (run === 'emptied') {
      fireEvent.change(titleField(), { target: { value: '' } })
      // then the draft counts as untouched: "Discard" drops it at once
      fireEvent.click(discardBtn())
      expect(screen.queryByRole('dialog')).toBeNull()
      await waitFor(() => expect(draftRows()).toHaveLength(0))
      cleanup()
      fetchMock.mockReset()
      continue
    }
    if (run === 'ru') await act(() => i18next.changeLanguage('ru'))
    const sent = requests()

    // when the teacher presses "Discard", activates "Keep editing", presses "Discard" again
    // and activates "Discard changes"
    fireEvent.click(discardBtn())

    // then the first press opens the "Discard changes?" dialog with no request sent
    expect(
      within(await screen.findByRole('dialog')).getByRole('heading', {
        name: text.items.discard.title,
      }),
    ).toBeTruthy()
    expect(requests()).toBe(sent)

    // and "Keep editing" closes it with the typed values kept, the note and focus on "Discard"
    answerAsk(text.items.discard.cancel)
    await noQuestion()
    expect(titleField().value).toBe(run === 'editor' ? '' : 'Intro')
    expect(valueField().value).toBe(run === 'editor' ? 'typed' : '')
    expect(footerNote().textContent).toBe(text.items.draft.notSaved)
    await waitFor(() => expect(document.activeElement).toBe(discardBtn()))

    // and Escape closes it the same way
    fireEvent.click(discardBtn())
    const dialog = await screen.findByRole('dialog')
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    await noQuestion()
    expect(draftRows()).toHaveLength(1)
    await waitFor(() => expect(document.activeElement).toBe(discardBtn()))

    // and "Discard changes" removes the draft and its row, with focus on the part's "Add item"
    fireEvent.click(discardBtn())
    await screen.findByRole('dialog')
    answerAsk(text.items.discard.confirm)
    await noQuestion()
    await waitFor(() => expect(draftRows()).toHaveLength(0))
    await waitFor(() => expect(seen.location?.search).toBe(''))
    expect(requests()).toBe(sent)
    await waitFor(() => {
      const active = document.activeElement as HTMLElement
      expect(active.textContent).toBe(text.items.add)
      expect(active.closest('li')?.querySelector('h2')?.textContent).toBe(
        'Vocabulary',
      )
    })
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-items/R17-S3] Choosing another row asks first when the draft is edited', async () => {
  // given the rows A and B of "Vocabulary" and an edited draft open in it
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft()
  const rowB = (await rowsOfPart('Vocabulary'))[1]

  // when the teacher presses the row of B
  fireEvent.click(rowB)

  // then the dialog opens with ?item still new, and "Keep editing" keeps the draft with
  // focus on the row of B
  await screen.findByRole('dialog')
  asked()
  expect(seen.location?.search).toBe('?item=new')
  answerAsk(en.items.discard.cancel)
  await noQuestion()
  expect(draftRows()).toHaveLength(1)
  expect(titleField().value).toBe('Intro')
  await waitFor(() => expect(document.activeElement).toBe(rowB))

  // and after "Discard changes" B is selected with focus on its row, the draft and its row gone
  fireEvent.click(rowB)
  await screen.findByRole('dialog')
  answerAsk(en.items.discard.confirm)
  await noQuestion()
  await waitFor(() => expect(seen.location?.search).toBe('?item=i2'))
  expect(draftRows()).toHaveLength(0)
  await waitFor(() => expect(document.activeElement).toBe(rowB))
  expect(rowB.getAttribute('aria-current')).toBe('true')
  cleanup()
  fetchMock.mockReset()

  // and in a second run an untouched draft: the press selects B at once, no dialog
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fireEvent.click((await rowsOfPart('Vocabulary'))[1])
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitFor(() => expect(seen.location?.search).toBe('?item=i2'))
  expect(draftRows()).toHaveLength(0)
  cleanup()
  fetchMock.mockReset()

  // and a press on the draft's own row opens no dialog and keeps the draft
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft()
  fireEvent.click(screen.getByRole('button', { name: /^Stub, Not saved yet/ }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(draftRows()).toHaveLength(1)
  expect(seen.location?.search).toBe('?item=new')
})

test('[web-content-items/R17-S4] "Add item" asks first when the draft is edited, as for a saved item', async () => {
  // given an edited draft open in "Vocabulary" and no picker open
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft()
  const sent = requests()

  // when the teacher presses "Add item"
  fireEvent.click(addItem('Vocabulary'))

  // then the dialog opens and no picker, aria-expanded stays false and nothing is sent
  await screen.findByRole('dialog')
  asked()
  expect(screen.queryByRole('list', { name: en.items.picker.label })).toBeNull()
  expect(addItem('Vocabulary').getAttribute('aria-expanded')).toBe('false')
  expect(requests()).toBe(sent)

  // and "Keep editing" closes it with the draft kept and focus on that "Add item"
  answerAsk(en.items.discard.cancel)
  await noQuestion()
  expect(draftRows()).toHaveLength(1)
  expect(titleField().value).toBe('Intro')
  await waitFor(() =>
    expect(document.activeElement).toBe(addItem('Vocabulary')),
  )

  // and "Discard changes" drops the draft and its row, removes ?item by replacing the entry
  // and opens the picker, and the pick opens a new draft
  fireEvent.click(addItem('Vocabulary'))
  await screen.findByRole('dialog')
  answerAsk(en.items.discard.confirm)
  await noQuestion()
  await screen.findByRole('list', { name: en.items.picker.label })
  expect(draftRows()).toHaveLength(0)
  expect(seen.location?.search).toBe('')
  expect(seen.navigation).toBe('REPLACE')
  fireEvent.click(pickerEntry(/Stub draft/))
  await waitFor(() => expect(draftRows()).toHaveLength(1))
  expect(seen.location?.search).toBe('?item=new')
  expect(titleField().value).toBe('')
  expect(requests()).toBe(sent)
  cleanup()
  fetchMock.mockReset()

  // and in a second run an untouched draft: the picker opens at once, Escape closes it with
  // the draft kept, and the pick of a type drops the draft silently
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fireEvent.click(addItem('Vocabulary'))
  expect(screen.queryByRole('dialog')).toBeNull()
  await screen.findByRole('list', { name: en.items.picker.label })
  fireEvent.keyDown(addItem('Vocabulary'), { key: 'Escape' })
  await waitFor(() =>
    expect(
      screen.queryByRole('list', { name: en.items.picker.label }),
    ).toBeNull(),
  )
  expect(draftRows()).toHaveLength(1)
  fireEvent.click(addItem('Dialogues'))
  fireEvent.click(pickerEntry(/Stub draft/))
  await waitFor(() =>
    expect(
      within(partItem('Dialogues')).getAllByRole('button', {
        name: /Stub, Not saved yet/,
      }),
    ).toHaveLength(1),
  )
  expect(draftRows()).toHaveLength(1)
  expect(screen.queryByRole('dialog')).toBeNull()
})

// The profile menu opened once: a menu left open by "Keep editing" stays open.
function openProfileMenu() {
  const button = screen.getByRole('button', { name: en.header.profile })
  if (button.getAttribute('aria-expanded') !== 'true') fireEvent.click(button)
}

test('[web-client/R36-S30] A press on the busy Log out item asks no "Discard changes?" question', async () => {
  // given an edited draft, a confirmed Log out and its request held
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft()
  routeMethod('POST', () => new Promise<Response>(() => {}))
  openProfileMenu()
  fireEvent.click(screen.getByRole('menuitem', { name: en.header.logout }))
  await screen.findByRole('dialog')
  answerAsk(en.items.discard.confirm)
  await noQuestion()
  await waitFor(() => expect(writes()).toContain('POST auth/logout'))
  const sent = requests()

  // when the busy item is pressed, with the draft still unsaved
  openProfileMenu()
  fireEvent.click(screen.getByRole('menuitem', { name: en.header.loggingOut }))

  // then nothing is asked or sent
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(requests()).toBe(sent)
  expect(titleField().value).toBe('Intro')
})

// Five exits, each a full page mount with two dialogs: 0.8 to 1 s alone, 1.5 to 2.5 s under 10
// CPU burners (10 cores; once 5.06 s) and over 5 s under 30, so the 5 s default fails on a
// loaded runner.
test('[web-content-items/R17-S5] Links, the profile menu and "Log out" ask first when the draft is edited', async () => {
  const exits = [
    {
      name: 'tree link',
      wide: true,
      press: () =>
        fireEvent.click(
          within(tree()).getByRole('link', { name: 'At the market' }),
        ),
      opener: () => within(tree()).getByRole('link', { name: 'At the market' }),
    },
    {
      name: 'rail link',
      wide: true,
      press: () =>
        fireEvent.click(
          within(
            screen.getByRole('navigation', { name: en.rail.label }),
          ).getByRole('link', { name: en.rail.courses }),
        ),
      opener: () =>
        within(
          screen.getByRole('navigation', { name: en.rail.label }),
        ).getByRole('link', { name: en.rail.courses }),
    },
    {
      name: 'Profile',
      wide: true,
      press: () => {
        openProfileMenu()
        fireEvent.click(
          screen.getByRole('menuitem', { name: en.header.profile }),
        )
      },
      opener: () => screen.getByRole('button', { name: en.header.profile }),
    },
    {
      name: 'Log out',
      wide: true,
      press: () => {
        openProfileMenu()
        fireEvent.click(
          screen.getByRole('menuitem', { name: en.header.logout }),
        )
      },
      opener: () => screen.getByRole('button', { name: en.header.profile }),
    },
    {
      name: 'tab bar link (360 px)',
      wide: false,
      press: () =>
        fireEvent.click(
          within(
            screen.getByRole('navigation', { name: en.rail.label }),
          ).getByRole('link', { name: en.rail.courses }),
        ),
      opener: () =>
        within(
          screen.getByRole('navigation', { name: en.rail.label }),
        ).getByRole('link', { name: en.rail.courses }),
    },
  ]
  for (const exit of exits) {
    // given an edited draft open
    draftBackend({ 'teacher/courses': () => json([]) })
    if (exit.wide) {
      openDraftPage()
      await pickDraft('Vocabulary')
    } else {
      await draftPhone()
    }
    fillDraft()
    const before = seen.location?.pathname
    const sent = requests()

    // when the teacher activates the control
    exit.press()

    // then the dialog opens with the address unchanged and no request, and "Keep editing"
    // closes it with the draft kept and focus on the control
    await screen.findByRole('dialog')
    asked()
    expect(seen.location?.pathname, exit.name).toBe(before)
    expect(seen.location?.search).toBe('?item=new')
    expect(requests(), exit.name).toBe(sent)
    answerAsk(en.items.discard.cancel)
    await noQuestion()
    expect(titleField().value).toBe('Intro')
    await waitFor(() =>
      expect(document.activeElement, exit.name).toBe(exit.opener()),
    )

    // and the same again with "Discard changes" lets the link, the page or the logout go on
    if (exit.name === 'Log out') {
      routeMethod('POST', () => new Response(null, { status: 204 }))
    }
    exit.press()
    await screen.findByRole('dialog')
    answerAsk(en.items.discard.confirm)
    await noQuestion()
    if (exit.name === 'Log out') {
      await waitFor(() => expect(writes()).toContain('POST auth/logout'))
    } else {
      await waitFor(() => expect(seen.location?.pathname).not.toBe(before))
    }
    cleanup()
    fetchMock.mockReset()
  }

  // and a Cmd-click on a link, a language choice and a tree link of the same lesson ask nothing
  setViewport(1280)
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft()
  fireEvent.click(within(tree()).getByRole('link', { name: 'At the market' }), {
    metaKey: true,
  })
  fireEvent.click(
    within(screen.getByRole('navigation', { name: en.rail.label })).getByRole(
      'link',
      { name: en.rail.courses },
    ),
    { ctrlKey: true },
  )
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(draftRows()).toHaveLength(1)
  // a middle click on a link
  fireEvent.click(within(tree()).getByRole('link', { name: 'At the market' }), {
    button: 1,
  })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(draftRows()).toHaveLength(1)
  // a language choice in the profile menu
  openProfileMenu()
  fireEvent.click(
    screen
      .getAllByRole('menuitemradio')
      .find((item) => item.getAttribute('aria-checked') === 'false')!,
  )
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(draftRows()).toHaveLength(1)
  expect(seen.location?.search).toBe('?item=new')
  await act(() => i18next.changeLanguage('en'))
  // and a tree link of a part of the same lesson
  fireEvent.click(within(tree()).getByRole('link', { name: 'Dialogues' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(draftRows()).toHaveLength(1)
  expect(seen.location?.search).toBe('?item=new')
  cleanup()
  fetchMock.mockReset()

  // and with an untouched draft none of these asks
  draftBackend({ 'teacher/courses': () => json([]) })
  openDraftPage()
  await pickDraft('Vocabulary')
  fireEvent.click(within(tree()).getByRole('link', { name: 'At the market' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitFor(() =>
    expect(seen.location?.pathname).toBe('/teacher/courses/c1/lessons/l2'),
  )
}, 30_000)

test('[web-content-items/R17-S6] Closing or reloading the tab asks only while the draft is edited', async () => {
  const unload = () => {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  }

  // given an edited draft open
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  expect(unload()).toBe(false)
  fillDraft()

  // when the tab is closed or reloaded, the page cancels the event and shows no dialog of
  // its own
  expect(unload()).toBe(true)
  expect(screen.queryByRole('dialog')).toBeNull()
  cleanup()
  fetchMock.mockReset()

  // and in a third run a draft whose Save answered 201 asks nothing
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft()
  answerPosts(() => json(createdDraft(), 201))
  fireEvent.click(saveBtn())
  await waitFor(() => expect(seen.location?.search).toBe('?item=n1'))
  await waitFor(() => expect(footerNote().textContent).not.toBe(''))
  expect(unload()).toBe(false)
})

test('[web-content-items/R17-S7] The phone back button asks when the draft is edited and drops the draft', async () => {
  // given at 360 CSS px the editor view of a draft opened by a pick, edited
  await draftPhone()
  fillDraft()

  // when the teacher presses the back button
  fireEvent.click(backButton())

  // then the dialog opens and the editor view stays, "Keep editing" closes it with the draft
  // kept and focus on the back button
  await screen.findByRole('dialog')
  asked()
  expect(titleField().value).toBe('Intro')
  answerAsk(en.items.discard.cancel)
  await noQuestion()
  expect(titleField().value).toBe('Intro')
  await waitFor(() => expect(document.activeElement).toBe(backButton()))

  // and "Discard changes" shows the outline with no draft row, ?item gone and focus on the
  // "Add item" of the draft's part
  fireEvent.click(backButton())
  await screen.findByRole('dialog')
  answerAsk(en.items.discard.confirm)
  await noQuestion()
  await screen.findByRole('list', { name: en.parts.listLabel })
  expect(draftRows()).toHaveLength(0)
  expect(seen.location?.search).toBe('')
  await waitFor(() =>
    expect(document.activeElement).toBe(addItem('Vocabulary')),
  )
  cleanup()
  fetchMock.mockReset()

  // and in a second run an untouched draft: the back button goes back at once, no dialog
  await draftPhone()
  fireEvent.click(backButton())
  expect(screen.queryByRole('dialog')).toBeNull()
  await screen.findByRole('list', { name: en.parts.listLabel })
  expect(draftRows()).toHaveLength(0)
  expect(seen.location?.search).toBe('')
  await waitFor(() =>
    expect(document.activeElement).toBe(addItem('Vocabulary')),
  )
})

test("[web-content-items/R17-S9] Deleting the draft's part takes the draft with it", async () => {
  // given an edited draft open in "Vocabulary", and the part's delete answering 204
  let deleted = false
  draftBackend({
    'teacher/courses/c1/lessons/l1/parts': () =>
      json(deleted ? partsOfL1.slice(1) : partsOfL1),
    'teacher/courses/c1/lessons/l1/parts/p1/delete-impact': () =>
      json({ affectedStudents: 0 }),
  })
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft()
  routeMethod('DELETE', () => {
    deleted = true
    return new Response(null, { status: 204 })
  })

  // when the teacher deletes "Vocabulary" through its delete dialog
  fireEvent.click(headButton('Vocabulary', 'Delete')!)
  const dialog = await screen.findByRole('dialog')
  expect(
    within(dialog).queryByRole('button', { name: en.items.discard.confirm }),
  ).toBeNull()
  const confirm = within(dialog).getByRole('button', {
    name: en.parts.delete.confirm,
  })
  await waitFor(() =>
    expect((confirm as HTMLButtonElement).disabled).toBe(false),
  )
  fireEvent.click(confirm)

  // then no "Discard changes?" opens, the draft and its row leave with the part, ?item is
  // removed by replacing the entry and the pane shows the prompt
  await noQuestion()
  await waitFor(() => expect(h2('Vocabulary')).toBeNull())
  expect(draftRows()).toHaveLength(0)
  await waitFor(() => expect(seen.location?.search).toBe(''))
  expect(seen.navigation).toBe('REPLACE')
  expect(await screen.findByText(en.items.editor.empty)).toBeTruthy()
  expect(within(main()).queryByText(en.items.editor.gone.message)).toBeNull()
})

test('[web-content-items/R17-S10] A draft whose part is found gone shows the gone state', async () => {
  for (const path of ['move', 'rename']) {
    // given an edited draft open in "Words" of "Vocabulary", "Words" and "Dialogues"
    const sent = await wordsDraft(() => 'partGone', {
      'teacher/courses/c1/lessons/l1/parts/p2/position': () => problem(404),
      'teacher/courses/c1/lessons/l1/parts/p2': () => problem(404),
    })

    // when a move or a rename of "Words" is answered 404
    if (path === 'move') {
      fireEvent.click(headButton('Words', 'Up')!)
    } else {
      fireEvent.click(headButton('Words', 'Rename')!)
      const dialog = await screen.findByRole('dialog')
      fireEvent.change(within(dialog).getByRole('textbox'), {
        target: { value: 'Renamed' },
      })
      fireEvent.click(
        within(dialog).getByRole('button', { name: en.parts.rename.submit }),
      )
    }

    // then "Words" leaves the outline with its draft row and the part-gone alert, and the
    // pane shows the gone state with the typed values, ?item=new kept and "Close item" focused
    expect(await within(main()).findByText(en.parts.errors.gone)).toBeTruthy()
    expect(sent.parts).toBe(2)
    expect(h2('Words')).toBeNull()
    expect(draftRows()).toHaveLength(0)
    const close = await within(editorPane()).findByRole('button', {
      name: en.items.editor.gone.close,
    })
    await waitFor(() => expect(document.activeElement).toBe(close))
    expect(within(editorPane()).getByRole('alert').textContent).toBe(
      en.items.editor.gone.message,
    )
    expect(titleField().value).toBe('Intro')
    expect(valueField().value).toBe('x')
    expect(seen.location?.search).toBe('?item=new')

    // and "Close item" drops the draft and ?item, shows no second alert, sends no request and
    // moves focus to the head of the part after "Words"
    const before = requests()
    fireEvent.click(close)
    await waitFor(() => expect(seen.location?.search).toBe(''))
    expect(await screen.findByText(en.items.editor.empty)).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(h2('Dialogues')))
    expect(within(main()).getAllByText(en.parts.errors.gone)).toHaveLength(1)
    expect(requests()).toBe(before)
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-items/R17-S10] A draft whose part delete is answered 404 shows the gone state', async () => {
  // given an edited new-item draft open in "Words", and the delete of "Words" answered 404
  const sent = await wordsDraft(() => 'partGone', {
    'teacher/courses/c1/lessons/l1/parts/p2/delete-impact': () =>
      json({ affectedStudents: 0 }),
  })
  routeMethod('DELETE', () => problem(404))

  // when the teacher deletes "Words" through its delete dialog
  fireEvent.click(headButton('Words', 'Delete')!)
  const confirm = within(await screen.findByRole('dialog')).getByRole(
    'button',
    { name: en.parts.delete.confirm },
  )
  await waitFor(() =>
    expect((confirm as HTMLButtonElement).disabled).toBe(false),
  )
  fireEvent.click(confirm)

  // then "Words" leaves the outline and the pane shows the gone state with the typed values,
  // ?item=new kept and "Close item" focused
  expect(await within(main()).findByText(en.parts.errors.gone)).toBeTruthy()
  expect(sent.parts).toBe(2)
  expect(h2('Words')).toBeNull()
  const close = await within(editorPane()).findByRole('button', {
    name: en.items.editor.gone.close,
  })
  await waitFor(() => expect(document.activeElement).toBe(close))
  expect(titleField().value).toBe('Intro')
  expect(valueField().value).toBe('x')
  expect(seen.location?.search).toBe('?item=new')
})

test('[web-content-items/R17-S10] A draft whose part answers 404 to the items reload of "Try again" shows the gone state', async () => {
  // given an item move of "Words" whose reload failed (500), so its notice with "Try again"
  // stays, and the draft opened in "Words" with its values typed
  let words = 0
  const sent = wordsBackend(
    {
      [itemsOf('p1')]: () => json([theory('i1', 'A')]),
      [itemsOf('p2')]: () => {
        words++
        if (words === 1) {
          return json([theory('w1', 'One'), theory('w2', 'Two', 2)])
        }
        return words === 2 ? problem(500, 'INTERNAL_ERROR') : problem(404)
      },
      [`${itemsOf('p2')}/w2/position`]: () => json(theory('w2', 'Two', 1)),
      [itemsOf('p3')]: () => json([theory('i3', 'C')]),
    },
    () => 'partGone',
  )
  openDraftPage(`${lessonPath}?item=w2`)
  await rowsOfPart('Words')
  fireEvent.click(
    await within(editorPane()).findByRole('button', { name: /^Up:/ }),
  )
  const retry = await within(partItem('Words')).findByRole('button', {
    name: en.ui.tryAgain,
  })
  expect(await rowsOfPart('Words')).toHaveLength(2)
  fireEvent.click(addItem('Words'))
  fireEvent.click(pickerEntry(/Stub draft/))
  await waitFor(() => expect(draftRows()).toHaveLength(1))
  fillDraft()

  // when the teacher presses "Try again" and the items request answers 404
  fireEvent.click(retry)

  // then "Words" leaves with its draft row and the alert, the pane shows the gone state with
  // the typed values, ?item=new kept and "Close item" focused
  expect(await within(main()).findByText(en.parts.errors.gone)).toBeTruthy()
  expect(sent.parts).toBe(2)
  expect(h2('Words')).toBeNull()
  expect(draftRows()).toHaveLength(0)
  const close = await within(editorPane()).findByRole('button', {
    name: en.items.editor.gone.close,
  })
  await waitFor(() => expect(document.activeElement).toBe(close))
  expect(within(editorPane()).getByRole('alert').textContent).toBe(
    en.items.editor.gone.message,
  )
  expect(titleField().value).toBe('Intro')
  expect(valueField().value).toBe('x')
  expect(seen.location?.search).toBe('?item=new')

  // and "Close item" drops the draft and ?item, sends no request and focuses the head of
  // "Dialogues"
  const before = requests()
  fireEvent.click(close)
  await waitFor(() => expect(seen.location?.search).toBe(''))
  expect(await screen.findByText(en.items.editor.empty)).toBeTruthy()
  await waitFor(() => expect(document.activeElement).toBe(h2('Dialogues')))
  expect(within(main()).getAllByText(en.parts.errors.gone)).toHaveLength(1)
  expect(requests()).toBe(before)
})

test('[web-content-items/R16-S10] A held "Try again" of another part blocks Save of the draft', async () => {
  // given "Vocabulary" failed to load its items, the draft open in "Dialogues" and typed, and
  // the "Try again" of "Vocabulary" held
  let first = true
  const retried = held(() => json([theory('i1', 'A')]))
  draftBackend({
    [itemsOf('p1')]: () => {
      if (first) {
        first = false
        return problem(500, 'INTERNAL_ERROR')
      }
      return retried.route()
    },
  })
  openDraftPage()
  await pickDraft('Dialogues')
  fillDraft()
  fireEvent.click(
    await within(partItem('Vocabulary')).findByRole('button', {
      name: en.ui.tryAgain,
    }),
  )
  saveBtn().focus()
  const sent = requests()

  // when the teacher presses "Save"
  fireEvent.click(saveBtn())

  // then no POST is sent, the draft stays and Save keeps focus
  expect(requests()).toBe(sent)
  expect(bodies('POST')).toHaveLength(0)
  expect(draftRows()).toHaveLength(1)
  expect(seen.location?.search).toBe('?item=new')
  expect(document.activeElement).toBe(saveBtn())
  await retried.release()
})

test('[web-content-items/R1-S39] A part move answered 404 gives an edited saved item the gone state, and "Close item" focuses the next head', async () => {
  // given the item X of "Words" open with unsaved text, and "Words" deleted elsewhere
  let calls = 0
  const sent = wordsBackend(
    {
      [itemsOf('p1')]: () => json([theory('i1', 'A')]),
      [itemsOf('p2')]: () => {
        calls++
        return calls === 1 ? json([theory('x', 'X')]) : problem(404)
      },
      [itemsOf('p3')]: () => json([theory('i3', 'C')]),
      'teacher/courses/c1/lessons/l1/parts/p2/position': () => problem(404),
    },
    () => 'partGone',
  )
  open(`${lessonPath}?item=x`, linkState)
  await rowsOfPart('Words')
  await waitFor(() => expect(editorText()).toBeTruthy())
  fireEvent.change(editorText(), { target: { value: 'X typed' } })

  // when the teacher presses "Up" of "Words" and the move answers 404
  fireEvent.click(headButton('Words', 'Up')!)

  // then the editor shows the gone state with "Close item" focused, and pressing it focuses
  // the head of "Dialogues"
  await expectGoneThenClosed(sent, 'X typed')
})

test('[web-content-items/R1-S42] A part found gone by its rename keeps the unsaved changes of its item', async () => {
  for (const edited of [true, false]) {
    // given the item X of "Words" open, with unsaved text in the first run, and "Words"
    // deleted elsewhere
    const sent = wordsBackend(
      {
        [itemsOf('p1')]: () => json([theory('i1', 'A')]),
        [itemsOf('p2')]: () => json([theory('x', 'X')]),
        [itemsOf('p3')]: () => json([theory('i3', 'C')]),
        'teacher/courses/c1/lessons/l1/parts/p2': () => problem(404),
      },
      () => 'partGone',
    )
    open(`${lessonPath}?item=x`, linkState)
    await rowsOfPart('Words')
    await rowsOfPart('Dialogues')
    await waitFor(() => expect(editorText()).toBeTruthy())
    const editorTitle = () =>
      within(
        screen.getByRole('region', { name: en.items.editor.label }),
      ).getByRole<HTMLInputElement>('textbox', {
        name: en.items.editor.titleLabel,
      })
    if (edited) {
      fireEvent.change(editorTitle(), { target: { value: 'Typed title' } })
      fireEvent.change(editorText(), { target: { value: 'X typed' } })
    }

    // when the teacher presses "Rename" of "Words" and submits, answered 404
    fireEvent.click(headButton('Words', 'Rename')!)
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: en.parts.rename.submit,
      }),
    )

    // then the dialog closes and "Words" leaves with its message
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    if (edited) {
      // and the editor shows the gone state with the typed text, "Close item" focused; it
      // then focuses the head of "Dialogues"
      await waitFor(() => expect(h2('Words')).toBeNull())
      expect(editorTitle().value).toBe('Typed title')
      await expectGoneThenClosed(sent, 'X typed')
    } else {
      // and ?item goes by a replace, the prompt shows and the head of "Dialogues" has focus
      expect(await within(main()).findByText(en.parts.errors.gone)).toBeTruthy()
      expect(h2('Words')).toBeNull()
      await waitFor(() => expect(seen.location?.search).toBe(''))
      expect(seen.navigation).toBe('REPLACE')
      expect(await screen.findByText(en.items.editor.empty)).toBeTruthy()
      await waitFor(() => expect(document.activeElement).toBe(h2('Dialogues')))
    }
    cleanup()
  }
})

test('[web-content-structure/R11-S15] Focus stays where the person moved it while a part leaves or moves', async () => {
  const gone = [row('p1', 'Vocabulary', 1), row('p3', 'Quiz', 2)]
  const moved = [
    row('p1', 'Vocabulary', 1),
    row('p3', 'Quiz', 2),
    row('p2', 'Dialogues', 3),
  ]
  for (const run of ['moved', 'gone', 'create', 'list held']) {
    // given three parts with items, "Down" pressed on "Dialogues" (in the third run "Add
    // item" of it) and the request held
    const answer = held(() =>
      run === 'gone' || run === 'create'
        ? problem(404)
        : json(row('p2', 'Dialogues', 3)),
    )
    const list = held(() => json(moved))
    let lists = 0
    let dialogues = 0
    backend({
      'teacher/courses/c1/lessons/l1/parts': () => {
        lists++
        if (lists === 1) return json(partsOfL1)
        if (run === 'list held') return list.route()
        return json(run === 'moved' ? moved : gone)
      },
      [itemsOf('p1')]: () => json([theory('i1', 'A')]),
      [itemsOf('p2')]: () => {
        dialogues++
        return dialogues === 1 ? json([theory('i3', 'C')]) : answer.route()
      },
      [itemsOf('p3')]: () => json([theory('i4', 'D')]),
      'teacher/courses/c1/lessons/l1/parts/p2/position': answer.route,
    })
    open(lessonPath, linkState)
    const quiz = (await rowsOfPart('Quiz'))[0]
    await rowsOfPart('Dialogues')
    if (run === 'create') {
      fireEvent.click(
        within(partItem('Dialogues')).getByRole('button', {
          name: en.items.add,
        }),
      )
      fireEvent.click(
        within(
          screen.getByRole('list', { name: en.items.picker.label }),
        ).getAllByRole('button')[0],
      )
    } else {
      act(() => partItem('Dialogues').querySelector('h2')!.focus())
      const button = headButton('Dialogues', 'Down')!
      button.focus()
      fireEvent.click(button)
    }

    // when the teacher chooses a row of "Quiz" by its press, and the request answers
    if (run === 'list held') {
      await answer.release()
      await waitFor(() => expect(lists).toBe(2))
    }
    fireEvent.click(quiz)
    await waitFor(() => expect(seen.location?.search).toBe('?item=i4'))
    expect(document.activeElement).toBe(quiz)
    if (run === 'list held') await list.release()
    else await answer.release()

    // then the rows and the message are as ever, and focus stays on the chosen row
    if (run === 'gone' || run === 'create') {
      expect(await within(main()).findByText(en.parts.errors.gone)).toBeTruthy()
      expect(h2('Dialogues')).toBeNull()
    } else {
      expect(
        await within(main()).findByText(
          '“Dialogues” moved to position 3 of 3.',
        ),
      ).toBeTruthy()
    }
    expect(lists).toBe(2)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(document.activeElement).toBe(quiz)
    expect(seen.location?.search).toBe('?item=i4')
    cleanup()
  }
})

test('[web-content-structure/R11-S15] A disabled focused button does not count as moved', async () => {
  // given "Down" pressed on "Vocabulary" with the request held
  const answer = held(() => json(row('p1', 'Vocabulary', 2)))
  let lists = 0
  backend({
    'teacher/courses/c1/lessons/l1/parts': () => {
      lists++
      return json(
        lists === 1
          ? partsOfL1
          : [
              row('p2', 'Dialogues', 1),
              row('p1', 'Vocabulary', 2),
              row('p3', 'Quiz', 3),
            ],
      )
    },
    [itemsOf('p1')]: () => json([theory('i1', 'A')]),
    [itemsOf('p2')]: () => json([theory('i3', 'C')]),
    [itemsOf('p3')]: () => json([theory('i4', 'D')]),
    'teacher/courses/c1/lessons/l1/parts/p1/position': answer.route,
  })
  open(lessonPath, linkState)
  await rowsOfPart('Vocabulary')
  await rowsOfPart('Dialogues')
  act(() => partItem('Vocabulary').querySelector('h2')!.focus())
  const down = headButton('Vocabulary', 'Down')!
  down.focus()
  fireEvent.click(down)

  // when focus goes to "Up" of "Dialogues", which the new order disables
  act(() => partItem('Dialogues').querySelector('h2')!.focus())
  const up = headButton('Dialogues', 'Up') as HTMLButtonElement
  act(() => up.focus())
  expect(document.activeElement).toBe(up)
  await answer.release()

  // then focus goes to the pressed button, as R11-S8 says
  await waitFor(() => expect(up.disabled).toBe(true))
  await waitFor(() =>
    expect(document.activeElement).toBe(headButton('Vocabulary', 'Down')),
  )
})

// The alert of web-content-structure/R12-S8: "Quiz" is deleted and the list request that
// follows fails. `later` answers the list requests after that one.
async function failListAfterDelete(
  later: Route,
  routes: Record<string, Route> = {},
) {
  const sent = { lists: 0 }
  backend({
    'teacher/courses/c1/lessons/l1/parts': () => {
      sent.lists++
      if (sent.lists === 1) return json(partsOfL1)
      return sent.lists === 2 ? problem(500, 'INTERNAL_ERROR') : later()
    },
    'teacher/courses/c1/lessons/l1/parts/p3': () =>
      new Response(null, { status: 204 }),
    'teacher/courses/c1/lessons/l1/parts/p3/delete-impact': () =>
      json({ affectedStudents: 0 }),
    ...routes,
  })
  open(lessonPath, linkState)
  await screen.findByRole('list', { name: en.parts.listLabel })
  await waitFor(() => expect(headButton('Quiz', 'Delete')).toBeTruthy())
  fireEvent.click(headButton('Quiz', 'Delete')!)
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: en.parts.delete.confirm,
    }),
  )
  await within(main()).findByText(en.parts.loadFailed)
  const retry = within(main()).getByRole('button', { name: en.ui.tryAgain })
  return { sent, retry }
}

test('[web-content-structure/R12-S11] "Try again" of the parts list waits for a running item request or list read', async () => {
  const left = () => json([row('p2', 'Dialogues', 1)])
  for (const run of [
    'create 404',
    'create 201',
    'first load 404',
    'first load 404, part listed',
  ]) {
    const firstLoad = run.startsWith('first load')
    // given the list alert, and the create of an item in "Vocabulary" held (in the last
    // two runs its first items request, and the parts request after its 404)
    const answer = held(() =>
      run === 'create 201' ? json(theory('new', 'N'), 201) : problem(404),
    )
    const list = held(
      run === 'first load 404, part listed'
        ? () => json(partsOfL1.slice(0, 2))
        : left,
    )
    let items = 0
    const { sent, retry } = await failListAfterDelete(
      firstLoad ? list.route : left,
      {
        [itemsOf('p1')]: () => {
          items++
          if (firstLoad) return answer.route()
          return items === 1 ? json([]) : answer.route()
        },
      },
    )
    if (!firstLoad) {
      fireEvent.click(
        within(partItem('Vocabulary')).getByRole('button', {
          name: en.items.add,
        }),
      )
      fireEvent.click(
        within(
          screen.getByRole('list', { name: en.items.picker.label }),
        ).getAllByRole('button')[0],
      )
    } else {
      await answer.release()
      await waitFor(() => expect(sent.lists).toBe(3))
    }
    const before = sent.lists

    // when the teacher presses "Try again"
    retry.focus()
    fireEvent.click(retry)

    // then no parts request is sent and the button stays enabled with focus on it
    expect(sent.lists).toBe(before)
    expect(retry.hasAttribute('disabled')).toBe(false)
    expect(retry.hasAttribute('aria-disabled')).toBe(false)
    expect(document.activeElement).toBe(retry)

    if (run === 'create 201') {
      await answer.release()
      await waitFor(() =>
        expect(
          within(partItem('Vocabulary')).getByRole('list', {
            name: 'Items in “Vocabulary”',
          }),
        ).toBeTruthy(),
      )
      fireEvent.click(retry)
      await waitFor(() => expect(sent.lists).toBe(before + 1))
    } else if (run === 'first load 404, part listed') {
      await list.release()
      // the alert leaves with the focused button, "Vocabulary" stays: "Add part" takes it
      await waitFor(() =>
        expect(within(main()).queryByText(en.parts.loadFailed)).toBeNull(),
      )
      expect(h2('Vocabulary')).toBeTruthy()
      await waitFor(() =>
        expect(document.activeElement).toBe(
          within(main()).getByRole('button', { name: en.parts.add }),
        ),
      )
    } else {
      if (run === 'create 404') await answer.release()
      else await list.release()
      // "Vocabulary" leaves with its message, and no generic error is shown
      expect(await within(main()).findByText(en.parts.errors.gone)).toBeTruthy()
      expect(h2('Vocabulary')).toBeNull()
      expect(screen.queryByText(en.errors.generic)).toBeNull()
      expect(sent.lists).toBe(3)
      // the first load: the focused "Try again" leaves with the alert, "Add part" takes it
      if (firstLoad) {
        await waitFor(() =>
          expect(document.activeElement).toBe(
            within(main()).getByRole('button', { name: en.parts.add }),
          ),
        )
      }
    }
    cleanup()
  }
})

test('[web-content-structure/R12-S12] Focus after a successful "Try again" of the parts list', async () => {
  for (const moved of [false, true]) {
    // given the list alert, "Try again" pressed with focus on it and the request held
    const list = held(() =>
      json([row('p1', 'Vocabulary', 1), row('p2', 'Conversations', 2)]),
    )
    const { retry } = await failListAfterDelete(list.route, {
      [itemsOf('p1')]: () => json([theory('i1', 'A')]),
    })
    const item = (await rowsOfPart('Vocabulary'))[0]
    retry.focus()
    fireEvent.click(retry)

    // when the list answers, in the second run after focus moved to a row
    if (moved) item.focus()
    await list.release()

    // then the alert is gone and the rows are replaced
    await waitFor(() => expect(h2('Conversations')).toBeTruthy())
    expect(within(main()).queryByText(en.parts.loadFailed)).toBeNull()
    await waitFor(() =>
      expect(document.activeElement).toBe(
        moved
          ? item
          : within(main()).getByRole('button', { name: en.parts.add }),
      ),
    )
    cleanup()
  }
})

test('[web-content-structure/R12-S12] Focus moved to a control that the list answer takes away goes to "Add part"', async () => {
  // given "Try again" pressed with focus on it, the request held, and focus then on a row
  const list = held(() => json([row('p2', 'Dialogues', 1)]))
  const { retry } = await failListAfterDelete(list.route, {
    [itemsOf('p1')]: () => json([theory('i1', 'A')]),
  })
  const item = (await rowsOfPart('Vocabulary'))[0]
  retry.focus()
  fireEvent.click(retry)
  item.focus()

  // when the list answers without that row's part
  await list.release()

  // then the row has left and "Add part" has focus
  await waitFor(() => expect(h2('Vocabulary')).toBeNull())
  await waitFor(() =>
    expect(document.activeElement).toBe(
      within(main()).getByRole('button', { name: en.parts.add }),
    ),
  )
})

test('[web-content-structure/R12-S12] Focus moved to a row that the retried items list no longer holds goes to "Add item"', async () => {
  // given the alert of R3-S12 left by a failed reload after a move, its "Try again" pressed
  // with the request held, and focus then on the row "One"
  const retried = held(() => json([theory('w2', 'Two', 1)]))
  let words = 0
  wordsBackend(
    {
      [itemsOf('p1')]: () => json([theory('i1', 'A')]),
      [itemsOf('p2')]: () => {
        words++
        if (words === 1) {
          return json([theory('w1', 'One'), theory('w2', 'Two', 2)])
        }
        return words === 2 ? problem(500, 'INTERNAL_ERROR') : retried.route()
      },
      [`${itemsOf('p2')}/w2/position`]: () => json(theory('w2', 'Two', 1)),
      [itemsOf('p3')]: () => json([theory('i3', 'C')]),
    },
    () => 'kept',
  )
  open(`${lessonPath}?item=w2`, linkState)
  await rowsOfPart('Words')
  const editor = screen.getByRole('region', { name: en.items.editor.label })
  fireEvent.click(await within(editor).findByRole('button', { name: /^Up:/ }))
  const retry = await within(partItem('Words')).findByRole('button', {
    name: en.ui.tryAgain,
  })
  const one = (await rowsOfPart('Words')).find((found) =>
    found.textContent.includes('One'),
  )!
  retry.focus()
  fireEvent.click(retry)
  one.focus()

  // when the list answers without "One"
  await retried.release()

  // then the row has left and "Add item" of "Words" has focus
  await waitFor(() => expect(one.isConnected).toBe(false))
  await waitFor(() =>
    expect(document.activeElement).toBe(
      within(partItem('Words')).getByRole('button', { name: en.items.add }),
    ),
  )
})

test('[web-content-structure/R12-S10] No empty text under the load alert', async () => {
  // given only "Vocabulary", its delete answering 204 and the list request after it failing
  let lists = 0
  backend({
    'teacher/courses/c1/lessons/l1/parts': () => {
      lists++
      if (lists === 1) return json([row('p1', 'Vocabulary', 1)])
      return lists === 2 ? problem(500, 'INTERNAL_ERROR') : json([])
    },
    'teacher/courses/c1/lessons/l1/parts/p1': () =>
      new Response(null, { status: 204 }),
    'teacher/courses/c1/lessons/l1/parts/p1/delete-impact': () =>
      json({ affectedStudents: 0 }),
  })
  open(lessonPath, linkState)
  await screen.findByRole('list', { name: en.parts.listLabel })
  await waitFor(() => expect(headButton('Vocabulary', 'Delete')).toBeTruthy())

  // when the teacher deletes "Vocabulary"
  fireEvent.click(headButton('Vocabulary', 'Delete')!)
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: en.parts.delete.confirm,
    }),
  )

  // then the alert is shown without the empty text; "Add part" has focus and the tree keeps
  // its row
  await within(main()).findByText(en.parts.loadFailed)
  expect(screen.queryByText(en.parts.empty)).toBeNull()
  // nor in Russian, with the same alert read in Russian
  await act(() => i18next.changeLanguage('ru'))
  expect(within(main()).getByText(ru.parts.loadFailed)).toBeTruthy()
  expect(screen.queryByText(ru.parts.empty)).toBeNull()
  await act(() => i18next.changeLanguage('en'))
  await waitFor(() =>
    expect(document.activeElement).toBe(
      within(main()).getByRole('button', { name: en.parts.add }),
    ),
  )
  expect(within(tree()).getByText(en.tree.noParts)).toBeTruthy()

  // and once "Try again" has loaded an empty list, the text is shown and the alert gone
  fireEvent.click(within(main()).getByRole('button', { name: en.ui.tryAgain }))
  expect(await within(main()).findByText(en.parts.empty)).toBeTruthy()
  expect(within(main()).queryByText(en.parts.loadFailed)).toBeNull()
})

test('[web-content-items/R15-S1] D27 A draft pick while the open item has unsaved changes asks first', async () => {
  // given the item i1 of "Vocabulary" open, the picker of "Dialogues" opened, then i1 typed in
  const arrange = async () => {
    draftBackend()
    openDraftPage(`${lessonPath}?item=i1`)
    await rowsOfPart('Vocabulary')
    await waitFor(() => expect(editorText()).toBeTruthy())
    fireEvent.click(addItem('Dialogues'))
    await screen.findByRole('list', { name: en.items.picker.label })
    fireEvent.change(editorText(), { target: { value: 'typed' } })
    return requests()
  }
  const sent = await arrange()

  // when the teacher picks "Stub draft"
  fireEvent.click(pickerEntry(/Stub draft/))

  // then the picker closes and the dialog opens, with no draft and no request
  await screen.findByRole('dialog')
  asked()
  expect(screen.queryByRole('list', { name: en.items.picker.label })).toBeNull()
  expect(draftRows()).toHaveLength(0)
  expect(requests()).toBe(sent)

  // and "Keep editing" keeps the item open with its typed values and focus on "Add item"
  answerAsk(en.items.discard.cancel)
  await noQuestion()
  expect(draftRows()).toHaveLength(0)
  expect(seen.location?.search).toBe('?item=i1')
  expect((editorText() as HTMLTextAreaElement).value).toBe('typed')
  await waitFor(() => expect(document.activeElement).toBe(addItem('Dialogues')))
  cleanup()
  fetchMock.mockReset()

  // and "Discard changes" opens the draft with the Title field focused and no request
  const again = await arrange()
  fireEvent.click(pickerEntry(/Stub draft/))
  await screen.findByRole('dialog')
  answerAsk(en.items.discard.confirm)
  await noQuestion()
  await waitFor(() => expect(draftRows()).toHaveLength(1))
  expect(seen.location?.search).toBe('?item=new')
  expect(requests()).toBe(again)
  await waitFor(() => expect(document.activeElement).toBe(titleField()))
})

test('[web-content-items/R15-S1] A pick of a draft type while a part move runs is ignored, as a ready type is', async () => {
  // given the picker of "Vocabulary" open and a part move held
  const move = held(() => json({ ...partsOfL1[0], position: 2 }))
  draftBackend({
    'teacher/courses/c1/lessons/l1/parts/p2/position': move.route,
  })
  openDraftPage(`${lessonPath}?item=d1`)
  await rowsOfPart('Vocabulary')
  await waitFor(() => expect(editorText()).toBeTruthy())
  fireEvent.click(addItem('Vocabulary'))
  const entry = pickerEntry(/Stub draft/)
  fireEvent.click(headButton('Dialogues', 'Up')!)
  const sent = requests()

  // when the teacher picks "Stub draft" meanwhile
  fireEvent.click(entry)

  // then no draft opens and nothing is sent
  expect(draftRows()).toHaveLength(0)
  expect(requests()).toBe(sent)
  expect(seen.location?.search).toBe('?item=d1')
  await move.release()
})

test('[web-content-items/R16-S10] D29 A row press while the first Save runs asks "Discard changes?"', async () => {
  // given the draft open with "Save" pressed and the POST held
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft()
  const gate = held(() => json(createdDraft(), 201))
  routeMethod('POST', gate.route)
  fireEvent.click(saveBtn())
  await waitFor(() => expect(bodies('POST')).toHaveLength(1))

  // when the teacher presses a row of another part
  fireEvent.click((await rowsOfPart('Dialogues'))[0])

  // then the dialog opens and nothing else is sent
  await screen.findByRole('dialog')
  asked()
  expect(writes()).toEqual([`POST ${itemsOf('p1')}`])
  answerAsk(en.items.discard.cancel)
  await noQuestion()
  await gate.release()
  await waitFor(() => expect(seen.location?.search).toBe('?item=n1'))
})

test('[web-content-items/R15-S4] D27 A confirmed discard at the item limit keeps the draft and shows the limit banner', async () => {
  // given a draft open in "Vocabulary", the picker of "Dialogues" (1 item) opened, the draft
  // typed, a "Stub draft" pick asked "Discard changes?", and "Dialogues" then at its limit
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  await rowsOfPart('Dialogues')
  fireEvent.click(addItem('Dialogues'))
  fillDraft()
  fireEvent.click(pickerEntry(/Stub draft/))
  await screen.findByRole('dialog')
  asked()
  itemLimit.value = 1

  // when the teacher confirms "Discard changes"
  answerAsk(en.items.discard.confirm)
  await noQuestion()

  // then the typed draft is kept (values, address, row), no second draft opens, and the
  // picker of "Dialogues" is open again with the limit banner
  expect(titleField().value).toBe('Intro')
  expect(valueField().value).toBe('x')
  expect(seen.location?.search).toBe('?item=new')
  expect(draftRows()).toHaveLength(1)
  const panel = await screen.findByRole('list', { name: en.items.picker.label })
  await waitFor(() =>
    expect(within(panel.parentElement!).getByRole('alert').textContent).toBe(
      en.errors.ITEM_LIMIT_REACHED,
    ),
  )
})

test('[web-content-items/R15-S1] A draft opened after a failed Save of an untouched draft has no errors', async () => {
  // given an untouched draft whose Save answered 500
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  routeMethod('POST', () => problem(500, 'INTERNAL'))
  fireEvent.click(saveBtn())
  const banner = await within(editorPane()).findByRole('alert')
  expect(banner.textContent).toBe(en.errors.generic)
  await waitFor(() => expect(saveBtn().disabled).toBe(false))

  // when "Add item" of "Dialogues" picks "Stub draft" (no question, the draft is untouched)
  fireEvent.click(addItem('Dialogues'))
  fireEvent.click(pickerEntry(/Stub draft/))

  // then the new draft shows no banner
  await waitFor(() =>
    expect(
      within(editorPane()).getByText('New item in “Dialogues”'),
    ).toBeTruthy(),
  )
  expect(within(editorPane()).queryByRole('alert')).toBeNull()
})

test('[web-content-items/R16-S4] No draft row stands beside the created row in any render after the 201', async () => {
  // given the draft Save held
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft()
  const gate = held(() => json(createdDraft(), 201))
  routeMethod('POST', gate.route)
  fireEvent.click(saveBtn())
  await waitFor(() => expect(bodies('POST')).toHaveLength(1))
  commitRows.length = 0

  // when the 201 arrives
  await gate.release()
  await waitFor(() => expect(seen.location?.search).toBe('?item=n1'))
  await act(() => Promise.resolve())

  // then the draft row and the created row were never rendered together
  expect(commitRows.length).toBeGreaterThan(0)
  expect(commitRows.filter((rows) => rows.draft > 0 && rows.saved > 3)).toEqual(
    [],
  )
  expect(draftRows()).toHaveLength(0)
})

test('[web-content-items/R17-S10] D30 The gone state of a draft keeps the draft head and the draft preview line', async () => {
  // given a draft open in "Words" with typed values, its first Save answered 404
  await wordsDraft(() => 'partGone')
  routeMethod('POST', () => problem(404))
  fireEvent.click(saveBtn())
  const close = await within(editorPane()).findByRole('button', {
    name: en.items.editor.gone.close,
  })
  await waitFor(() => expect(document.activeElement).toBe(close))

  // then the head is the type's full name with "New item in", no position and no word
  // buttons, and the preview is the draft's muted line, not the empty saved preview
  const pane = editorPane()
  expect(within(pane).getByRole('heading', { level: 2 }).textContent).toBe(
    'Stub draft',
  )
  expect(within(pane).getByText('New item in “Words”')).toBeTruthy()
  expect(within(pane).queryByText(/^Item \d+ of \d+/)).toBeNull()
  for (const word of ['Up', 'Down', 'Delete', 'Move']) {
    expect(
      within(pane).queryByRole('button', { name: new RegExp(`^${word}`) }),
    ).toBeNull()
  }
  expect(
    within(pane).getByText('Appears here after you save the item.'),
  ).toBeTruthy()
  // and the footer note stays "Not saved yet", as the draft's note shows neither of the
  // saved item's notes (D32)
  expect(within(pane).getByText(en.items.draft.notSaved)).toBeTruthy()
  expect(within(pane).queryByText(en.items.editor.note.unsaved)).toBeNull()
  expect(titleField().value).toBe('Intro')
  expect(valueField().value).toBe('x')
})

// The "Preview" link of the outline head (web-content-items R21).
const previewLink = (name = 'Preview: Greetings') =>
  screen.queryByRole('link', { name })
const renameButton = () =>
  screen.queryByRole('button', { name: 'Rename: Greetings' })
const headRow = () => renameButton()!.parentElement!

test('[web-content-items/R21-S1] The link sits right of "Rename", is one real link to the preview address and passes the titles in the router state', async () => {
  for (const width of [1280, 1024]) {
    // given the lesson "Greetings" loaded at 80rem and wider, then at 1024 CSS px
    setViewport(width)
    skipBackend()
    open(lessonPath, linkState)
    await rowsOfPart('Vocabulary')

    // then the head's row holds "Rename" and then the link, with the eye icon and the word
    const link = previewLink()!
    expect(link, String(width)).toBeTruthy()
    expect(link.tagName).toBe('A')
    expect(link.getAttribute('href')).toBe(`${lessonPath}/preview`)
    expect(link.textContent).toBe('Preview')
    expect(link.querySelector('svg')).toBeTruthy()
    expect(Array.from(headRow().children).map((el) => el.textContent)).toEqual([
      'Rename',
      'Preview',
      'Select',
      'Import from a file',
      'Start live lesson',
    ])
    expect(link.parentElement).toBe(renameButton()!.parentElement)
    // and the page holds exactly one such link and no button stands in for it
    expect(screen.getAllByRole('link', { name: /^Preview/ })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /Preview/ })).toBeNull()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-items/R21-S2] The link appears and disappears exactly where "Rename" does', async () => {
  // given the three requests held
  const courseGate = held(() => json(course))
  const lessons = held(() => json(lessonList))
  const parts = held(() => json(partsOfL1))
  backend({
    'teacher/courses/c1': courseGate.route,
    'teacher/courses/c1/lessons': lessons.route,
    'teacher/courses/c1/lessons/l1/parts': parts.route,
  })

  // when the teacher opens the lesson page
  open(lessonPath, linkState)

  // then there is no link while held
  await screen.findByText(en.ui.loading, { selector: 'main p' })
  expect(previewLink()).toBeNull()
  courseGate.release()
  lessons.release()
  parts.release()
  await rowsOfPart('Vocabulary').catch(() => undefined)
  await waitFor(() => expect(previewLink()).toBeTruthy())
  expect(renameButton()).toBeTruthy()
  cleanup()

  for (const failing of ['parts', 'lessons']) {
    // given, in a second and third run, the parts or the lessons request failing
    let fail = true
    backend({
      [failing === 'parts'
        ? 'teacher/courses/c1/lessons/l1/parts'
        : 'teacher/courses/c1/lessons']: () =>
        fail
          ? problem(500, 'INTERNAL_ERROR')
          : json(failing === 'parts' ? partsOfL1 : lessonList),
    })
    open(lessonPath, linkState)
    const retry = await waitFor(() =>
      within(main()).getByRole('button', { name: en.ui.tryAgain }),
    )

    // then there is no link and no "Rename" on the load error
    expect(previewLink(), failing).toBeNull()
    expect(renameButton(), failing).toBeNull()

    // and both come once "Try again" has loaded the page
    fail = false
    fireEvent.click(retry)
    await waitFor(() => expect(previewLink(), failing).toBeTruthy())
    expect(renameButton(), failing).toBeTruthy()
    cleanup()
  }

  // given, in a fourth run, the lesson not found
  backend({
    'teacher/courses/c1/lessons': () => json([row('l2', 'At the market', 1)]),
  })
  open(lessonPath, linkState)
  await screen.findByText(en.parts.lessonNotFound)

  // then there is no link
  expect(screen.queryByRole('link', { name: /^Preview/ })).toBeNull()

  // given, in a fifth run, the loaded page at 360 CSS px: the outline view
  cleanup()
  setViewport(360)
  skipBackend()
  open(lessonPath, linkState)
  await rowsOfPart('Vocabulary')

  // then the first row holds both labels
  expect(headRow().textContent).toBe(
    'RenamePreviewSelectImport from a fileStart live lesson',
  )
  expect(previewLink()).toBeTruthy()

  // and in a sixth run the editor view (an item selected) has no link
  cleanup()
  skipBackend()
  open(`${lessonPath}?item=i2`, linkState)
  await screen.findByRole('region', { name: en.items.editor.label })
  expect(previewLink()).toBeNull()
})

test('[web-content-items/R21-S3] "Rename", then "Preview", then the skip link: one tab stop each, after the tree', async () => {
  // given the lesson page at 80rem with an item selected
  skipBackend()
  open(`${lessonPath}?item=i2`, linkState)
  await rowsOfPart('Vocabulary')
  await screen.findByRole('region', { name: en.items.editor.label })

  // when the focusable controls are listed in document order (the order Tab walks)
  const stops = Array.from(
    document.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
  ).filter((el) => el.tabIndex >= 0)
  const index = (el: HTMLElement) => stops.indexOf(el)

  // then the tree comes first, then "Rename", "Preview" and the first skip link, adjacent
  const link = previewLink()!
  expect(index(link)).toBe(index(renameButton()!) + 1)
  const select = screen.getByRole('button', { name: 'Select' })
  expect(index(select)).toBe(index(link) + 1)
  const importLink = screen.getByRole('link', { name: en.imports.entry })
  expect(index(importLink)).toBe(index(select) + 1)
  const start = screen.getByRole('button', { name: 'Start live lesson' })
  expect(index(start)).toBe(index(importLink) + 1)
  expect(index(skipLinks()[0])).toBe(index(start) + 1)
  expect(
    index(within(tree()).getByRole('link', { name: 'At the market' })),
  ).toBeLessThan(index(renameButton()!))
  // and the link is one stop, with no tabindex of its own
  expect(link.hasAttribute('tabindex')).toBe(false)

  // and Enter (a click) on it opens the preview page with no reload
  fireEvent.click(link)
  await waitFor(() =>
    expect(seen.location?.pathname).toBe(`${lessonPath}/preview`),
  )
  expect(seen.navigation).toBe('PUSH')
})

test('[web-content-items/R21-S4] A plain click with nothing to discard opens the preview at once with the titles in the state and focus on its heading', async () => {
  // given the lesson page with no unsaved changes
  skipBackend()
  open(lessonPath, linkState)
  await rowsOfPart('Vocabulary')

  // when the teacher presses "Preview"
  fireEvent.click(previewLink()!)

  // then no dialog opens, the address is the preview, the state names both titles and the h1
  // holds the focus
  await waitFor(() =>
    expect(seen.location?.pathname).toBe(`${lessonPath}/preview`),
  )
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(seen.location?.state).toEqual({
    title: 'Greetings',
    courseTitle: 'English B1',
    userId: teacher.id,
  })
  await waitFor(() => expect(document.activeElement).toBe(h1()))
  expect(h1().textContent).toBe('Greetings')
})

test('[web-content-items/R21-S5] A plain click with unsaved changes asks first; "Keep editing" returns focus to the link and "Discard changes" opens the preview', async () => {
  const runs = ['item', 'draft', 'saving'] as const
  for (const run of runs) {
    // given an item with unsaved changes, an open draft, or a Save in flight
    draftBackend()
    openDraftPage(run === 'item' ? `${lessonPath}?item=i2` : lessonPath)
    let typed: () => string
    if (run === 'item') {
      await rowsOfPart('Vocabulary')
      const text = await screen.findByRole('textbox', {
        name: en.items.theory.textLabel,
      })
      fireEvent.change(text, { target: { value: 'B typed' } })
      typed = () => (text as HTMLTextAreaElement).value
    } else {
      await pickDraft('Vocabulary')
      fillDraft()
      typed = () => valueField().value
      if (run === 'saving') {
        routeMethod('POST', held(() => json(createdDraft(), 201)).route)
        fireEvent.click(saveBtn())
        await waitFor(() => expect(bodies('POST')).toHaveLength(1))
      }
    }
    const before = seen.location?.search
    const sent = requests()

    // when the teacher presses "Preview", then "Keep editing", then "Preview" and "Discard"
    fireEvent.click(previewLink()!)

    // then the dialog opens with the address unchanged and no request
    await screen.findByRole('dialog')
    asked()
    expect(seen.location?.pathname, run).toBe(lessonPath)
    expect(seen.location?.search, run).toBe(before)
    expect(requests(), run).toBe(sent)

    // and "Keep editing" closes it with the typed values kept and focus on the link
    answerAsk(en.items.discard.cancel)
    await noQuestion()
    expect(typed(), run).toBe(run === 'item' ? 'B typed' : 'x')
    await waitFor(() => expect(document.activeElement, run).toBe(previewLink()))
    expect(seen.location?.pathname, run).toBe(lessonPath)

    // and "Discard changes" opens the preview page
    fireEvent.click(previewLink()!)
    await screen.findByRole('dialog')
    answerAsk(en.items.discard.confirm)
    await noQuestion()
    await waitFor(() =>
      expect(seen.location?.pathname, run).toBe(`${lessonPath}/preview`),
    )
    cleanup()
    fetchMock.mockReset()
  }

  // and with no unsaved changes no dialog opens (R21-S4 holds the preview itself)
  skipBackend()
  open(lessonPath, linkState)
  await rowsOfPart('Vocabulary')
  fireEvent.click(previewLink()!)
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitFor(() =>
    expect(seen.location?.pathname).toBe(`${lessonPath}/preview`),
  )
})

test('[web-content-items/R21-S6] A modified or middle click asks nothing, is not prevented and leaves the page and its draft as they are', async () => {
  // given an open draft with typed values
  draftBackend()
  openDraftPage()
  await pickDraft('Vocabulary')
  fillDraft()
  const sent = requests()
  const clicks: Record<string, MouseEventInit> = {
    Cmd: { metaKey: true },
    Ctrl: { ctrlKey: true },
    Shift: { shiftKey: true },
    Alt: { altKey: true },
    middle: { button: 1 },
  }

  for (const [name, init] of Object.entries(clicks)) {
    // when the teacher clicks the link with the modifier or the middle button
    // (`fireEvent` answers false when a handler prevented the default)
    const notPrevented = fireEvent.click(previewLink()!, init)

    // then no dialog opens, the default is not prevented and the page keeps its draft
    expect(notPrevented, name).toBe(true)
    expect(screen.queryByRole('dialog'), name).toBeNull()
    expect(seen.location?.pathname, name).toBe(lessonPath)
    expect(seen.location?.search, name).toBe('?item=new')
    expect(valueField().value, name).toBe('x')
    expect(requests(), name).toBe(sent)
  }
})

test('[web-content-items/R21-S10] In Russian the head row reads «Переименовать» and «Посмотреть» and the link is named after the lesson', async () => {
  // given the UI language ru and the lesson "Приветствия"
  await i18next.changeLanguage('ru')
  const title = 'Приветствия'
  backend({
    'teacher/courses/c1/lessons': () =>
      json([row('l1', title, 1), row('l2', 'At the market', 2)]),
  })
  open(lessonPath, { title, courseTitle: 'English B1', userId: teacher.id })

  // when the lesson page is shown
  const link = await screen.findByRole('link', { name: `Посмотреть: ${title}` })

  // then the row reads both words in order and the link is the preview address
  expect(link.textContent).toBe('Посмотреть')
  expect(link.previousElementSibling?.textContent).toBe('Переименовать')
  const select = screen.getByRole('button', { name: 'Выбрать' })
  expect(select.previousElementSibling).toBe(link)
  expect(select.nextElementSibling?.textContent).toBe('Импорт из файла')
  expect(select.nextElementSibling?.nextElementSibling?.textContent).toBe(
    'Начать онлайн-урок',
  )
  expect(link.getAttribute('href')).toBe(`${lessonPath}/preview`)

  // and the preview page's way back reads «Назад: Приветствия»
  fireEvent.click(link)
  expect(
    await screen.findByRole('link', { name: `Назад: ${title}` }),
  ).toBeTruthy()
})

// The address and the state of the entry the page is on, as `history.state` would hold them.
function currentEntry() {
  const { pathname, search, state } = seen.location!
  return { path: `${pathname}${search}`, state: state as object }
}

// Holds the lesson page's three requests; `answer` replaces what they give once released.
function holdLesson(answer?: Route) {
  const gates = [
    held(answer ?? (() => json(course))),
    held(answer ?? (() => json(lessonList))),
    held(answer ?? (() => json(partsOfL1))),
  ]
  return {
    routes: {
      'teacher/courses/c1': gates[0].route,
      'teacher/courses/c1/lessons': gates[1].route,
      'teacher/courses/c1/lessons/l1/parts': gates[2].route,
    },
    release: () => gates.forEach((gate) => gate.release()),
  }
}

const treeName = () =>
  within(tree()).getByText(en.tree.course).nextElementSibling?.textContent

// Teacher A comes back to an entry, by Back or a reload, while the requests are held.
async function showsOwnTitles(entry: { path: string; state: object }) {
  backend(holdLesson().routes)
  const view = open(entry.path, entry.state)
  await screen.findByRole('heading', { level: 1 })
  expect(h1().textContent).toBe('Greetings')
  expect(treeName()).toBe('English B1')
  view.unmount()
}

// Activates the lesson's title link on the course page, the writer of a lesson entry.
async function entryFromCoursePage() {
  backend({ 'teacher/courses/c1/students': () => json([]) })
  const view = open('/teacher/courses/c1')
  fireEvent.click(await screen.findByRole('link', { name: 'Greetings' }))
  await screen.findByRole('list', { name: en.parts.listLabel })
  const entry = currentEntry()
  view.unmount()
  return entry
}

async function renameLesson(title: string) {
  const name = `${en.lessons.rename.action}: ${h1().textContent}`
  fireEvent.click(screen.getByRole('button', { name }))
  const dialog = await screen.findByRole('dialog', {
    name: en.lessons.rename.title,
  })
  fireEvent.change(within(dialog).getByRole('textbox'), {
    target: { value: title },
  })
  fireEvent.click(
    within(dialog).getByRole('button', { name: en.lessons.rename.submit }),
  )
  await waitFor(() => expect(h1().textContent).toBe(title))
}

const otherTeacher = { ...teacher, id: '2', name: 'Boris Petrov' }

test('[web-content-structure/R9-S42] Titles written for another account are not shown', async () => {
  // given the entry written when teacher A activated the lesson's title link
  const written = await entryFromCoursePage()
  expect(written.state).toMatchObject({
    title: 'Greetings',
    courseTitle: 'English B1',
  })
  const runs = [
    written.state,
    { title: 'Greetings', courseTitle: 'English B1' },
  ]
  for (const state of runs) {
    // when teacher B goes Back to it while the requests are held
    const gate = holdLesson(() => problem(404))
    backend({ me: () => json(otherTeacher), ...gate.routes })
    const view = open(written.path, state)
    await screen.findByRole('heading', { level: 1 })

    // then no title of the entry is on the page
    expect(h1().textContent).toBe(en.parts.pageTitleFallback)
    expect(treeName()).toBe('')
    expect(document.body.textContent).not.toContain('Greetings')
    expect(document.body.textContent).not.toContain('English B1')

    // and the 404s give the not-found state
    gate.release()
    expect(
      await within(main()).findByText(en.parts.lessonNotFound),
    ).toBeTruthy()
    view.unmount()
  }

  // and teacher A sees the titles again from that entry
  await showsOwnTitles(written)
})

test('[web-content-structure/R9-S42] The page rewrites its own entry with its writer: a part pick, a rename and a lesson opened from the tree', async () => {
  // given teacher A on the market
  backend()
  let view = open('/teacher/courses/c1/lessons/l2')
  await screen.findByRole('list', { name: en.parts.listLabel })

  // when A opens another lesson from the tree
  fireEvent.click(within(tree()).getByRole('link', { name: 'Greetings' }))
  await waitFor(() => expect(h1().textContent).toBe('Greetings'))
  await screen.findByRole('list', { name: en.parts.listLabel })

  // then that entry gives A the titles
  const fromTree = currentEntry()
  view.unmount()
  await showsOwnTitles(fromTree)

  // when A picks a part of another lesson, and the page replaces the entry (R9-S12)
  backend()
  view = open('/teacher/courses/c1/lessons/l2')
  await screen.findByRole('list', { name: en.parts.listLabel })
  fireEvent.click(treeButton('Show parts: Greetings'))
  fireEvent.click(
    await within(tree()).findByRole('link', { name: 'Dialogues' }),
  )
  await waitFor(() => expect(seen.location?.pathname).toBe(lessonPath))
  await waitFor(() => expect(seen.navigation).toBe('REPLACE'))
  expect(seen.location?.state).not.toHaveProperty('partId')

  // then the replaced entry gives A the titles
  const picked = currentEntry()
  view.unmount()
  await showsOwnTitles(picked)

  // when A renames the lesson, and the page replaces the entry
  backend({
    'teacher/courses/c1/lessons/l1': () => json(row('l1', 'Hello', 1)),
  })
  view = open(picked.path, picked.state)
  await screen.findByRole('list', { name: en.parts.listLabel })
  await renameLesson('Hello')
  await waitFor(() =>
    expect(seen.location?.state).toMatchObject({ title: 'Hello' }),
  )

  // then the entry gives A the new title while held
  const renamed = currentEntry()
  view.unmount()
  backend(holdLesson().routes)
  open(renamed.path, renamed.state)
  await screen.findByRole('heading', { level: 1 })
  expect(h1().textContent).toBe('Hello')
  expect(treeName()).toBe('English B1')
})

test('[web-content-structure/R9-S42] An entry written by an item push below 64rem gives the same teacher the titles', async () => {
  // given teacher A on a phone, the lesson opened from the course page
  setViewport(400)
  const written = await entryFromCoursePage()
  const items = { [itemsOf('p1')]: () => json([theory('i1', 'Hello')]) }
  backend(items)
  const view = open(written.path, written.state)
  const [first] = await rowsOfPart('Vocabulary')

  // when A taps an item row
  fireEvent.click(first)
  await waitFor(() => expect(seen.location?.search).toBe('?item=i1'))
  expect(seen.navigation).toBe('PUSH')
  const pushed = currentEntry()
  view.unmount()

  // then that entry gives the lesson title and the course name while held
  backend({ ...items, ...holdLesson().routes })
  open(pushed.path, pushed.state)
  await screen.findByRole('heading', { level: 1 })
  expect(h1().textContent).toBe('Greetings')
  expect(screen.getByText('English B1')).toBeTruthy()
})

test("[web-content-structure/R9-S42] An entry with no user id gives up its part and its course title to no one's rename", async () => {
  // given teacher B's own lesson, an entry with a part to pick and another course title
  backend({
    me: () => json(otherTeacher),
    'teacher/courses/c1/lessons/l1': () => json(row('l1', 'Hello', 1)),
  })
  open(lessonPath, {
    title: 'Greetings',
    courseTitle: 'Deutsch A2',
    partId: 'p2',
  })

  // when the page has loaded
  await screen.findByRole('list', { name: en.parts.listLabel })
  await act(async () => undefined)

  // then no part is picked
  const head = screen.getByRole('heading', { level: 2, name: 'Dialogues' })
  expect(scrollIntoView.mock.contexts).not.toContain(head)
  expect(document.activeElement).not.toBe(head)

  // and after a rename the entry holds B's id and the new title, nothing of the other
  await renameLesson('Hello')
  await waitFor(() =>
    expect(seen.location?.state).toEqual({
      ownQueryChange: true,
      userId: otherTeacher.id,
      title: 'Hello',
    }),
  )
})

test('[web-client/R49-S4] "Preview" writes the user id, and the preview is named by that state', async () => {
  // given the lesson page of a signed-in teacher
  skipBackend()
  open(lessonPath, linkState)
  await rowsOfPart('Vocabulary')
  const never = () => new Promise<Response>(() => {})
  backend({
    'teacher/courses/c1': never,
    'teacher/courses/c1/lessons': never,
    'teacher/courses/c1/lessons/l1/parts': never,
  })

  // when "Preview" is activated, its requests held
  fireEvent.click(previewLink()!)

  // then the state carries the titles and the user id, and the page shows them at once
  await waitFor(() =>
    expect(seen.location?.pathname).toBe(`${lessonPath}/preview`),
  )
  const written = seen.location?.state as unknown
  expect(written).toEqual(linkState)
  await waitFor(() => expect(h1().textContent).toBe('Greetings'))
  cleanup()

  // and so on two remounts of the written state, as after a reload
  for (let run = 0; run < 2; run++) {
    const view = open(`${lessonPath}/preview`, written)
    await screen.findByText(en.ui.loading)
    await waitFor(() => expect(h1().textContent).toBe('Greetings'))
    view.unmount()
  }
})

// The counts of the open lesson (web-content-structure R21) against a stateful backend: what
// a request changes is what the next list answers.
type Fault = 'error' | 'offline' | 'gone'

function countsBackend({
  items = { p1: 1, p2: 2 } as Record<string, number>,
  listed = [2, 3],
} = {}) {
  const store = {
    parts: Object.keys(items).map((id, index) =>
      row(id, ['Vocabulary', 'Dialogues', 'Quiz'][index], index + 1),
    ),
    items: Object.fromEntries(
      Object.entries(items).map(([id, count]) => [
        id,
        Array.from({ length: count }, (_, index) =>
          theory(`${id}-${index + 1}`, `${id} text ${index + 1}`, index + 1),
        ),
      ]),
    ) as Record<string, ReturnType<typeof theory>[]>,
    // What a write is answered with instead of success.
    fault: undefined as Fault | undefined,
    // Answers one "METHOD path" in place of the default.
    routes: {} as Record<string, Route>,
    sent: [] as string[],
  }
  let created = 0
  const answer = (method: string, path: string, body: string) => {
    if (path === 'me') return json(teacher)
    if (path === 'teacher/courses/c1') return json(course)
    if (path === 'teacher/courses/c1/lessons') {
      return json([
        counted(lessonList[0], listed[0], listed[1]),
        counted(lessonList[1], 4, 9),
      ])
    }
    if (path.endsWith('/delete-impact')) return json({ affectedStudents: 0 })
    const [, partId, itemId] =
      /lessons\/l1\/parts(?:\/(\w+))?(?:\/items\/([\w-]+))?/.exec(path) ?? []
    if (method === 'GET') {
      if (path.endsWith('/parts')) return json(store.parts)
      return json(store.items[partId] ?? [])
    }
    if (store.fault === 'offline') throw new TypeError('Failed to fetch')
    if (store.fault === 'error') return problem(500, 'INTERNAL_ERROR')
    const gone = store.fault === 'gone'
    if (path.endsWith('/position')) return json(store.parts[0])
    if (method === 'DELETE' && itemId) {
      store.items[partId] = store.items[partId].filter((i) => i.id !== itemId)
      return gone ? problem(404) : new Response(null, { status: 204 })
    }
    if (method === 'DELETE' || (method === 'PATCH' && gone)) {
      store.parts = store.parts
        .filter((part) => part.id !== partId)
        .map((part, index) => ({ ...part, position: index + 1 }))
      return gone ? problem(404) : new Response(null, { status: 204 })
    }
    if (method === 'POST' && path.endsWith('/items')) {
      const { type } = JSON.parse(body) as { type: string }
      const item = {
        ...theory(`n${++created}`, '', store.items[partId].length + 1),
        type,
        payload: { value: 'x' } as unknown as { text: string },
      }
      store.items[partId] = [...store.items[partId], item]
      return json(item, 201)
    }
    const part = row(`n${++created}`, 'Listening', store.parts.length + 1)
    store.parts = [...store.parts, part]
    store.items[part.id] = []
    return json(part, 201)
  }
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const path = String(url).replace('/api/', '')
    if (method !== 'GET') store.sent.push(`${method} ${path}`)
    const route = store.routes[`${method} ${path}`]
    return route ? route() : answer(method, path, String(init?.body))
  })
  return store
}

const lineOf = (title: string) =>
  within(tree())
    .getByRole('link', { name: title })
    .closest('li')!
    .querySelector(':scope > p')?.textContent
const openLine = () => lineOf('Greetings')
const countsText = (parts: number, items: number) =>
  `${parts}\u00a0${parts === 1 ? 'part' : 'parts'}, ${items}\u00a0${items === 1 ? 'item' : 'items'}`
const listRequests = () =>
  fetchMock.mock.calls.filter(
    ([url]) => String(url) === '/api/teacher/courses/c1/lessons',
  ).length
const partsPath = 'teacher/courses/c1/lessons/l1/parts'

async function openCounts(expected: string, item?: string) {
  draftLangs.length = 0
  open(
    item ? `${lessonPath}?item=${item}` : lessonPath,
    linkState,
    draftRegistry,
  )
  await screen.findByRole('list', { name: en.parts.listLabel })
  await waitFor(() => expect(openLine()).toBe(expected))
}

async function confirmDialog(name: string) {
  const button = within(await screen.findByRole('dialog')).getByRole('button', {
    name,
  }) as HTMLButtonElement
  await waitFor(() => expect(button.disabled).toBe(false))
  fireEvent.click(button)
}

function pickReady(part: string) {
  fireEvent.click(addItem(part))
  fireEvent.click(pickerEntry(/Stub ready/))
}

async function addPart() {
  fireEvent.click(
    within(main()).getByRole('button', { name: en.parts.add, hidden: false }),
  )
  const dialog = await screen.findByRole('dialog')
  fireEvent.change(within(dialog).getByRole('textbox'), {
    target: { value: 'Listening' },
  })
  fireEvent.click(
    within(dialog).getByRole('button', { name: en.parts.create.submit }),
  )
}

// A head with items shows its actions once one of its rows is chosen.
async function chooseIn(part: string) {
  fireEvent.click((await rowsOfPart(part))[0])
  await waitFor(() => expect(headButton(part, 'Delete')).toBeTruthy())
}

async function deletePart(part: string) {
  fireEvent.click(headButton(part, 'Delete')!)
  await confirmDialog(en.parts.delete.confirm)
}

async function deleteSelectedItem() {
  fireEvent.click(
    await within(editorPane()).findByRole('button', { name: /^Delete:/ }),
  )
  await confirmDialog(en.items.delete.confirm)
}

test('[web-content-structure/R21-S3] Adding and deleting a part updates the open lesson\u2019s counts', async () => {
  // given "2 parts, 3 items", all items loaded
  countsBackend()
  await openCounts(countsText(2, 3))

  // when the teacher adds a part
  await addPart()

  // then the line counts it
  await waitFor(() => expect(openLine()).toBe(countsText(3, 3)))

  // and when the teacher deletes the part with 2 items
  await chooseIn('Dialogues')
  await deletePart('Dialogues')

  // then the part and its items leave the line, the other row stays, no list request
  await waitFor(() => expect(openLine()).toBe(countsText(2, 1)))
  expect(lineOf('At the market')).toBe(countsText(4, 9))
  expect(listRequests()).toBe(1)
})

test('[web-content-structure/R21-S4] Adding and deleting an item updates the open lesson\u2019s counts', async () => {
  // given "1 part, 1 item" with its items loaded
  countsBackend({ items: { p1: 1 }, listed: [1, 1] })
  await openCounts(countsText(1, 1))
  await rowsOfPart('Vocabulary')

  // when the teacher adds a ready-made item from the picker
  pickReady('Vocabulary')
  // then
  await waitFor(() => expect(openLine()).toBe(countsText(1, 2)))

  await waitFor(() => expect(seen.location?.search).toBe('?item=n1'))

  // when the teacher saves a new drafted item for the first time
  await pickDraft('Vocabulary')
  expect(openLine()).toBe(countsText(1, 2))
  fillDraft()
  fireEvent.click(saveBtn())
  // then
  await waitFor(() => expect(openLine()).toBe(countsText(1, 3)))

  // when the teacher deletes one item (the drafted one, selected after its save)
  await waitFor(() => expect(seen.location?.search).toBe('?item=n2'))
  await deleteSelectedItem()
  // then
  await waitFor(() => expect(openLine()).toBe(countsText(1, 2)))
  expect(listRequests()).toBe(1)
})

test('[web-content-structure/R21-S5] A part or item found already gone leaves the count', async () => {
  // given "2 parts, 4 items", 2 in each part
  const store = countsBackend({ items: { p1: 2, p2: 2 }, listed: [2, 4] })
  await openCounts(countsText(2, 4), 'p1-1')

  // when the delete of an item of the first part is answered 404
  store.fault = 'gone'
  await deleteSelectedItem()

  // then the line follows once the row leaves
  await waitFor(() => expect(openLine()).toBe(countsText(2, 3)))
  expect(await rowsOfPart('Vocabulary')).toHaveLength(1)

  // when the rename of the second part is answered 404
  await chooseIn('Dialogues')
  fireEvent.click(headButton('Dialogues', 'Rename')!)
  const dialog = await screen.findByRole('dialog')
  fireEvent.change(within(dialog).getByRole('textbox'), {
    target: { value: 'Renamed' },
  })
  fireEvent.click(
    within(dialog).getByRole('button', { name: en.parts.rename.submit }),
  )

  // then
  await waitFor(() => expect(openLine()).toBe(countsText(1, 1)))
  expect(h2('Dialogues')).toBeNull()
  expect(listRequests()).toBe(1)
})

test('[web-content-structure/R21-S6] What changes no row changes no count', async () => {
  const runs: [string, () => unknown][] = [
    ['add a part', addPart],
    ['delete a part', () => deletePart('Dialogues')],
    ['add an item', () => pickReady('Vocabulary')],
    ['delete an item', deleteSelectedItem],
    ['move a part', () => fireEvent.click(headButton('Dialogues', 'Up')!)],
    [
      'move an item',
      async () =>
        fireEvent.click(
          await within(editorPane()).findByRole('button', { name: /^Down:/ }),
        ),
    ],
    ['start a draft', () => pickDraft('Vocabulary')],
  ]
  for (const [action, act_] of runs) {
    const faults =
      action.startsWith('add') || action.startsWith('delete')
        ? (['error', 'offline'] as const)
        : ([undefined] as const)
    for (const fault of faults) {
      const run = `${action}, ${fault ?? 'answered'}`
      // given "2 parts, 3 items" with all items loaded
      const store = countsBackend()
      await openCounts(countsText(2, 3), 'p2-1')
      await rowsOfPart('Vocabulary')
      store.fault = fault

      // when
      await act_()

      // then the request went out (a draft sends none) and the line is as before
      await waitFor(() =>
        expect(store.sent, run).toHaveLength(
          action === 'start a draft' ? 0 : 1,
        ),
      )
      await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
      if (action === 'start a draft') expect(draftRows()).toHaveLength(1)
      expect(openLine(), run).toBe(countsText(2, 3))
      expect(listRequests(), run).toBe(1)
      cleanup()
      fetchMock.mockReset()
    }
  }
}, 30_000)

test('[web-content-structure/R21-S7] Items still loading or failed keep the last item count', async () => {
  for (const run of ['held', 'failed']) {
    // given the list says 2 parts and 5 items; the first part has 2 rows, the second part's
    // request is held, or fails and its retry is held
    const store = countsBackend({ items: { p1: 2, p2: 3 }, listed: [2, 5] })
    const second = held(() => json(store.items.p2))
    let asked = 0
    store.routes[`GET ${partsPath}/p2/items`] = () =>
      run === 'failed' && ++asked === 1
        ? problem(500, 'INTERNAL_ERROR')
        : second.route()
    await openCounts(countsText(2, 5))
    await rowsOfPart('Vocabulary')

    // when the teacher adds an item to the first part
    pickReady('Vocabulary')
    await waitFor(async () =>
      expect(await rowsOfPart('Vocabulary')).toHaveLength(3),
    )

    // then the line keeps the last count, with no loading or error state of its own
    expect(openLine(), run).toBe(countsText(2, 5))
    if (run === 'failed') {
      fireEvent.click(
        within(partItem('Dialogues')).getByRole('button', {
          name: en.ui.tryAgain,
        }),
      )
      expect(openLine(), run).toBe(countsText(2, 5))
    }
    const own = within(tree())
      .getByRole('link', { name: 'Greetings' })
      .closest('li')!
    expect(within(own).queryByRole('alert'), run).toBeNull()
    expect(own.querySelector('[aria-busy]'), run).toBeNull()

    // and once the second part's items load the line counts all rows
    second.release()
    await waitFor(() => expect(openLine(), run).toBe(countsText(2, 6)))
    cleanup()
    fetchMock.mockReset()
  }

  // given all items loaded and one added since the list was read
  const store = countsBackend({ items: { p1: 2, p2: 3 }, listed: [2, 5] })
  await openCounts(countsText(2, 5))
  await rowsOfPart('Vocabulary')
  pickReady('Vocabulary')
  await waitFor(() => expect(openLine()).toBe(countsText(2, 6)))

  // when a part move reloads the parts and one more answers, made elsewhere, its items held
  const third = held(() => json([]))
  store.routes[`GET ${partsPath}/p3/items`] = third.route
  store.routes[`GET ${partsPath}`] = () =>
    json([...store.parts, row('p3', 'Quiz', 3)])
  await waitFor(() => expect(seen.location?.search).toBe('?item=n1'))
  fireEvent.click((await rowsOfPart('Dialogues'))[0])
  await waitFor(() => expect(headButton('Dialogues', 'Up')).toBeTruthy())
  fireEvent.click(headButton('Dialogues', 'Up')!)

  // then the line counts the parts shown and keeps the changed item count
  await waitFor(() => expect(openLine()).toBe(countsText(3, 6)))
  await third.release()
  expect(openLine()).toBe(countsText(3, 6))
})

test('[web-content-structure/R21-S9] A missing or invalid count hides only that row\u2019s line', async () => {
  // given one valid row and others, the open one among them, with a count that is invalid
  const store = countsBackend()
  store.routes['GET teacher/courses/c1/lessons'] = () =>
    json([
      { ...lessonList[0], partCount: -1, itemCount: 3 },
      counted(lessonList[1], 4, 9),
      { ...lessonList[2], partCount: 1 },
      { ...row('l4', 'Numbers', 4), partCount: 1.5, itemCount: 1 },
      { ...row('l5', 'Colours', 5), partCount: 1, itemCount: '3' },
    ])

  // when the lesson page is shown and its parts and items load
  open(lessonPath, linkState, draftRegistry)
  await rowsOfPart('Vocabulary')
  await rowsOfPart('Dialogues')

  // then only the valid row has a line, the others keep name and chevron, with no error
  expect(countLines(lessonItems())).toEqual([
    undefined,
    countsText(4, 9),
    undefined,
    undefined,
    undefined,
  ])
  for (const title of [
    'Greetings',
    'At the market',
    'Past simple',
    'Numbers',
    'Colours',
  ]) {
    expect(within(tree()).getByRole('link', { name: title })).toBeTruthy()
    expect(treeButton(`Show parts: ${title}`)).toBeTruthy()
  }
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-content-structure/R21-S12] The open lesson shows the list\u2019s counts while its parts are not loaded', async () => {
  // given the list says 2 parts and 5 items and the parts request fails
  const store = countsBackend({ items: { p1: 1, p2: 2 }, listed: [2, 5] })
  store.routes[`GET ${partsPath}`] = () => problem(500, 'INTERNAL_ERROR')
  open(lessonPath, linkState)
  const retry = () =>
    within(main()).getByRole('button', { name: en.ui.tryAgain })
  await waitFor(() => expect(retry()).toBeTruthy())
  await waitFor(() => expect(openLine()).toBe(countsText(2, 5)))

  // when the teacher presses "Try again", held
  const again = held(() => problem(500, 'INTERNAL_ERROR'))
  store.routes[`GET ${partsPath}`] = again.route
  store.routes['GET teacher/courses/c1/lessons'] = () =>
    json([counted(lessonList[0], 3, 7)])
  fireEvent.click(retry())

  // then the line keeps the list's counts while the retry runs, never zeros
  expect(openLine()).toBe(countsText(2, 5))

  // and after the failed retry it reads the newer list's counts
  again.release()
  await waitFor(() => expect(openLine()).toBe(countsText(3, 7)))

  // and once the parts and items load it counts the rows shown
  delete store.routes[`GET ${partsPath}`]
  fireEvent.click(retry())
  await waitFor(() => expect(openLine()).toBe(countsText(2, 3)))

  // and given the lessons fail on the first load while the parts and items load
  cleanup()
  fetchMock.mockReset()
  const next = countsBackend({ items: { p1: 1, p2: 2 }, listed: [2, 5] })
  next.routes['GET teacher/courses/c1/lessons'] = () =>
    problem(500, 'INTERNAL_ERROR')
  open(lessonPath, linkState)
  await waitFor(() => expect(retry()).toBeTruthy())
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))

  // when "Try again" brings the lessons and the parts fail
  next.routes['GET teacher/courses/c1/lessons'] = () =>
    json([counted(lessonList[0], 3, 7)])
  next.routes[`GET ${partsPath}`] = () => problem(500, 'INTERNAL_ERROR')
  fireEvent.click(retry())

  // then the line reads the list's counts, not the parts the page does not show
  await waitFor(() => expect(openLine()).toBe(countsText(3, 7)))

  // and a later load with a new part, its items held, keeps the list's item count
  const added = held(() => json([]))
  next.routes[`GET ${partsPath}/p3/items`] = added.route
  next.routes[`GET ${partsPath}`] = () =>
    json([...next.parts, row('p3', 'Quiz', 3)])
  fireEvent.click(retry())
  await screen.findByRole('list', { name: en.parts.listLabel })
  expect(openLine()).toBe(countsText(3, 7))
  await added.release()
  await waitFor(() => expect(openLine()).toBe(countsText(3, 3)))
})

test('[web-content-structure/R21-S13] Loaded rows win over a list that disagrees', async () => {
  // given the list says 2 parts and 5 items; 3 parts answer, their 7 items held
  const store = countsBackend({
    items: { p1: 2, p2: 2, p3: 3 },
    listed: [2, 5],
  })
  const gates = ['p1', 'p2', 'p3'].map((part) => {
    const gate = held(() => json(store.items[part]))
    store.routes[`GET ${partsPath}/${part}/items`] = gate.route
    return gate
  })

  // when the teacher opens the lesson page
  await openCounts(countsText(3, 5))

  // and the items answer, the last one later than the others
  await gates[0].release()
  await gates[1].release()
  expect(openLine()).toBe(countsText(3, 5))
  await gates[2].release()

  // then the line counts the rows, with no further list request
  await waitFor(() => expect(openLine()).toBe(countsText(3, 7)))
  expect(listRequests()).toBe(1)
})

test('[web-content-structure/R21-S14] A failed reload after a delete keeps the new count', async () => {
  // given "2 parts, 6 items" with all items loaded; the items request after a delete fails
  const store = countsBackend({ items: { p1: 3, p2: 3 }, listed: [2, 6] })
  await openCounts(countsText(2, 6), 'p1-1')
  await rowsOfPart('Vocabulary')
  store.routes[`GET ${partsPath}/p1/items`] = () =>
    problem(500, 'INTERNAL_ERROR')

  // when the teacher deletes an item
  await deleteSelectedItem()

  // then the other rows stay under the notice and the line counts them
  expect(
    await within(partItem('Vocabulary')).findByRole('button', {
      name: en.ui.tryAgain,
    }),
  ).toBeTruthy()
  expect(await rowsOfPart('Vocabulary')).toHaveLength(2)
  expect(openLine()).toBe(countsText(2, 5))
})

// Select mode (web-homework R1).
const selectButton = () => screen.getByRole('button', { name: 'Select' })
const noSelect = () => screen.queryByRole('button', { name: 'Select' })
const boxes = () => screen.queryAllByRole<HTMLInputElement>('checkbox')
const bar = () => screen.getByRole('button', { name: 'Cancel selection' })
const barButton = (name: string) => screen.getByRole('button', { name })
const nothingText = 'Nothing here can be added to homework.'
const checkboxNames = () =>
  boxes().map((checkbox) => checkbox.getAttribute('aria-label'))
const countShown = (count: number) =>
  within(main()).getByText(`Selected: ${count}`, { selector: 'p' })

async function enterSelect() {
  fireEvent.click(await screen.findByRole('button', { name: 'Select' }))
  await screen.findByRole('button', { name: 'Cancel selection' })
}

test('[web-homework/R1-S1] "Select" follows "Preview" once the page has loaded', async () => {
  // given two parts in one run and no parts in a second
  for (const parts of [partsOfL1.slice(0, 2), []]) {
    backend({ 'teacher/courses/c1/lessons/l1/parts': () => json(parts) })

    // when the teacher opens the lesson page
    open(lessonPath, linkState)

    // then "Select", a word with no icon, is the next stop after "Preview"
    const select = await screen.findByRole('button', { name: 'Select' })
    const link = screen.getByRole('link', { name: 'Preview: Greetings' })
    expect(select.previousElementSibling).toBe(link)
    expect(select.textContent).toBe('Select')
    expect(select.className).toMatch(/quiet/)
    expect(select.querySelector('svg')).toBeNull()
    expect(select.tabIndex).toBe(0)
    cleanup()
    fetchMock.mockReset()
  }

  // and with the parts request held, then failed, there is none
  const gate = held(() => problem(500, 'INTERNAL_ERROR'))
  backend({ 'teacher/courses/c1/lessons/l1/parts': gate.route })
  open(lessonPath, linkState)
  await screen.findByText(en.ui.loading, { selector: 'main p' })
  expect(noSelect()).toBeNull()
  gate.release()
  await within(main()).findByRole('button', { name: en.ui.tryAgain })
  expect(noSelect()).toBeNull()
  cleanup()
  fetchMock.mockReset()

  // and at 360 CSS px it is in the head row of the outline view, the editor view has none
  setViewport(360)
  skipBackend()
  open(lessonPath, linkState)
  await rowsOfPart('Vocabulary')
  expect(selectButton().parentElement).toBe(renameButton()!.parentElement)
  cleanup()
  skipBackend()
  open(`${lessonPath}?item=i2`, linkState)
  await screen.findByRole('region', { name: en.items.editor.label })
  expect(noSelect()).toBeNull()
})

test('[web-homework/R1-S2] Entering select mode turns the rows into checkbox rows', async () => {
  // given the gap-fill item "Fill the gaps" open at 80rem, after a part was added
  const gapFill = {
    ...theory('g1', 'x'),
    type: 'gap-fill',
    payload: { segments: [{ type: 'text', text: 'Fill the gaps' }] },
  }
  backend({ [itemsOf('p1')]: () => json([gapFill, theory('i2', 'B', 2)]) })
  open(lessonPath, linkState)
  await rowsOfPart('Vocabulary')
  routeMethod('POST', () => json(row('p4', 'Words', 4), 201))
  fireEvent.click(within(main()).getByRole('button', { name: en.parts.add }))
  const dialog = await screen.findByRole('dialog')
  fireEvent.change(within(dialog).getByRole('textbox'), {
    target: { value: 'Words' },
  })
  fireEvent.submit(dialog.querySelector('form')!)
  await screen.findByText('Part “Words” added.')
  fireEvent.click(
    within(partItem('Vocabulary')).getByRole('button', {
      name: /Fill the gaps$/,
    }),
  )
  await waitFor(() => expect(seen.location?.search).toBe('?item=g1'))

  // when the teacher presses "Select"
  await enterSelect()

  // then every row is a label with a native checkbox named "{type}, {text}", no row a button
  expect(boxes()).toHaveLength(2)
  for (const checkbox of boxes()) {
    const label = checkbox.closest('label')!
    expect(label.dataset.itemId).toBeTruthy()
    expect(checkbox.getAttribute('aria-label')).toMatch(/^.+, .+$/)
    expect(checkbox.getAttribute('aria-label')).toBe(
      `${label.children[2].textContent}, ${label.children[3].textContent}`,
    )
  }
  const list = screen.getByRole('list', { name: 'Items in “Vocabulary”' })
  expect(within(list).queryByRole('button')).toBeNull()
  expect(checkboxNames()).toContain('Gaps, Fill the gaps')
  // and no part action, "Add item", "Add part" or head action is in the page
  for (const name of [
    /^Delete/,
    /^Rename/,
    /^Up/,
    /^Down/,
    /^Add item/,
    /^Add part/,
    /^Select$/,
  ]) {
    expect(screen.queryByRole('button', { name }), String(name)).toBeNull()
  }
  expect(screen.queryByRole('link', { name: /^Preview/ })).toBeNull()
  expect(screen.queryByRole('link', { name: en.imports.entry })).toBeNull()
  // while the part names, counts and the lesson tree stay
  expect(screen.getByRole('heading', { name: 'Vocabulary' })).toBeTruthy()
  expect(screen.getByText('2 items')).toBeTruthy()
  expect(tree()).toBeTruthy()
  // and ?item is gone, the pane is empty, the bar and the live region say "Selected: 0"
  await waitFor(() => expect(seen.location?.search).toBe(''))
  expect(seen.navigation).toBe('REPLACE')
  expect(screen.getByText(en.items.editor.empty)).toBeTruthy()
  expect(countShown(0)).toBeTruthy()
  expect(barButton('Add to homework')).toBeTruthy()
  expect(bar()).toBeTruthy()
  await waitFor(() => expect(isAnnounced('Selected: 0')).toBe(true))
  await waitForFocus(boxes()[0])
  // and the earlier status is gone
  expect(screen.queryByText('Part “Words” added.')).toBeNull()
  cleanup()
  fetchMock.mockReset()

  // and with no checkbox to take it, focus is on "Cancel selection"
  backend()
  open(lessonPath, linkState)
  await enterSelect()
  await waitForFocus(bar())
})

test('[web-homework/R1-S3] Unsaved work asks "Discard changes?" first', async () => {
  for (const run of ['item', 'draft', 'save'] as const) {
    // given an item with unsaved changes, an unsaved draft, or an item whose Save is held
    const gate = held(() => json(theory('i1', 'Typed')))
    if (run === 'draft') {
      draftBackend()
      openDraftPage()
      await pickDraft('Vocabulary')
      fillDraft()
    } else {
      skipBackend()
      if (run === 'save') routeMethod('PATCH', gate.route)
      open(`${lessonPath}?item=i1`, linkState)
      const text = await screen.findByRole('textbox', {
        name: en.items.theory.textLabel,
      })
      fireEvent.change(text, { target: { value: 'Typed' } })
      if (run === 'save') fireEvent.click(saveBtn())
    }
    const search = seen.location!.search

    // when the teacher presses "Select" and "Keep editing"
    selectButton().focus()
    fireEvent.click(selectButton())
    expect(asked()).toBeTruthy()
    answerAsk(en.items.discard.cancel)
    await noQuestion()

    // then the mode is not entered, the typed text is kept, focus is on "Select"
    expect(
      document.querySelectorAll('[data-item-id] input[type="checkbox"]'),
      run,
    ).toHaveLength(0)
    if (run === 'draft') expect(valueField().value).toBe('x')
    else
      expect(
        screen.getByRole<HTMLTextAreaElement>('textbox', {
          name: en.items.theory.textLabel,
        }).value,
      ).toBe('Typed')
    await waitForFocus(selectButton())
    expect(seen.location?.search).toBe(search)

    // and after "Discard changes" the mode is entered with the editor closed
    const sent = writes().length
    fireEvent.click(selectButton())
    answerAsk(en.items.discard.confirm)
    await screen.findByRole('button', { name: 'Cancel selection' })
    await waitFor(() => expect(seen.location?.search).toBe(''))
    expect(screen.getByText(en.items.editor.empty)).toBeTruthy()
    expect(draftRows()).toHaveLength(0)
    expect(writes(), run).toHaveLength(sent)
    expect(sent, run).toBe(run === 'save' ? 1 : 0)

    if (run === 'save') {
      // and the Save's answer changes neither the mode nor the address
      gate.release()
      await screen.findByRole('checkbox', { name: 'Theory, Typed' })
      expect(seen.location?.search).toBe('')
      expect(bar()).toBeTruthy()
    }
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-homework/R1-S5] Only items of the display-only types are disabled', async () => {
  // given one item of each display-only type and four others
  const display = [
    'theory',
    'image',
    'audio',
    'video',
    'link',
    'embed',
    'wordlist',
  ]
  const others = ['photo-answer', 'voice-recording', 'gap-fill', 'mystery-type']
  backend({
    [itemsOf('p1')]: () =>
      json(
        [...display, ...others].map((type, index) => ({
          ...theory(`t${index}`, type, index + 1),
          type,
          payload: {},
        })),
      ),
  })
  open(lessonPath, linkState)

  // when the teacher enters select mode
  await enterSelect()
  await waitFor(() => expect(boxes()).toHaveLength(11))

  // then the first seven are natively disabled, each with its linked reason
  const reason = 'Cannot be added: there is nothing to answer.'
  boxes().forEach((checkbox, index) => {
    const label = checkbox.closest('label')!
    const described = checkbox.getAttribute('aria-describedby')
    expect(checkbox.disabled, String(index)).toBe(index < 7)
    if (index < 7) {
      expect(document.getElementById(described!)!.textContent).toBe(reason)
      // pressing the row ticks nothing
      fireEvent.click(label)
      expect(checkbox.checked).toBe(false)
    } else {
      // and the other four are enabled, with no reason
      expect(described).toBeNull()
      expect(within(label).queryByText(reason)).toBeNull()
    }
  })
  expect(countShown(0)).toBeTruthy()
})

test('[web-homework/R1-S6] A lesson with nothing to select, empty, or not loaded', async () => {
  // given only display-only items
  backend({ [itemsOf('p1')]: () => json([theory('i1', 'A')]) })
  open(lessonPath, linkState)
  await enterSelect()
  expect(await screen.findByText(nothingText)).toBeTruthy()
  cleanup()
  fetchMock.mockReset()

  // given, in a second run, one part's items held
  const gate = held(() =>
    json([{ ...theory('g1', 'x'), type: 'gap-fill', payload: {} }]),
  )
  backend({ [itemsOf('p1')]: gate.route })
  open(lessonPath, linkState)
  await enterSelect()
  // then the part shows "Loading…" and the bar does not say there is nothing
  expect(within(partItem('Vocabulary')).getByText(en.ui.loading)).toBeTruthy()
  expect(screen.queryByText(nothingText)).toBeNull()
  expect(boxes()).toHaveLength(0)
  gate.release()
  await waitFor(() => expect(boxes()).toHaveLength(1))
  cleanup()
  fetchMock.mockReset()

  // given, in a third run, one part's items failed
  for (const items of [
    [{ ...theory('g1', 'x'), type: 'gap-fill', payload: {} }],
    [theory('i1', 'A')],
  ]) {
    let fail = true
    backend({
      [itemsOf('p1')]: () =>
        fail ? problem(500, 'INTERNAL_ERROR') : json(items),
    })
    open(lessonPath, linkState)
    await rowsOfPart('Dialogues').catch(() => undefined)
    await enterSelect()
    const retry = await within(main()).findByRole('button', {
      name: en.ui.tryAgain,
    })
    expect(screen.queryByText(nothingText)).toBeNull()

    // when "Try again" is pressed after the backend recovers
    fail = false
    retry.focus()
    fireEvent.click(retry)
    await waitFor(() => expect(boxes()).toHaveLength(1))

    // then focus is on the part's first enabled checkbox, else on the part's head
    await waitForFocus(
      boxes()[0].disabled
        ? screen.getByRole('heading', { name: 'Vocabulary' })
        : boxes()[0],
    )
    expect(document.activeElement).not.toBe(document.body)
    cleanup()
    fetchMock.mockReset()
  }

  // given, in a fourth and fifth run, one empty part and then no parts
  for (const [parts, text] of [
    [[row('p1', 'Vocabulary', 1)], 'No items yet.'],
    [[], 'No parts yet.'],
  ] as const) {
    backend({ 'teacher/courses/c1/lessons/l1/parts': () => json(parts) })
    open(lessonPath, linkState)
    await enterSelect()
    expect(await screen.findByText(nothingText)).toBeTruthy()
    // then the empty texts say nothing about a button
    expect(within(main()).getByText(text)).toBeTruthy()
    cleanup()
    fetchMock.mockReset()
  }
  // and in Russian
  await i18next.changeLanguage('ru')
  for (const [parts, text] of [
    [[row('p1', 'Vocabulary', 1)], 'Элементов пока нет.'],
    [[], 'Частей пока нет.'],
  ] as const) {
    backend({ 'teacher/courses/c1/lessons/l1/parts': () => json(parts) })
    open(lessonPath, linkState)
    fireEvent.click(await screen.findByRole('button', { name: 'Выбрать' }))
    expect(await within(main()).findByText(text)).toBeTruthy()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-homework/R1-S7] "Add to homework" with none or more than 50 ticked', async () => {
  // given select mode on a lesson with 51 items that can be selected
  backend({
    [itemsOf('p1')]: () =>
      json(
        Array.from({ length: 51 }, (_, index) => ({
          ...theory(`g${index}`, `x${index}`, index + 1),
          type: 'gap-fill',
          payload: {},
        })),
      ),
  })
  open(lessonPath, linkState)
  await enterSelect()
  await waitFor(() => expect(boxes()).toHaveLength(51))
  const add = barButton('Add to homework') as HTMLButtonElement
  const sent = requests()

  // when the teacher presses it with none ticked
  expect(add.disabled).toBe(false)
  fireEvent.click(add)
  // then the alert stands above the buttons
  const none = screen.getByRole('alert')
  expect(none.textContent).toBe('Choose at least one item.')
  expect(
    none.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()

  // and it goes when the number ticked changes
  fireEvent.click(boxes()[0])
  expect(screen.queryByRole('alert')).toBeNull()

  // when all 51 are ticked
  boxes()
    .slice(1)
    .forEach((checkbox) => fireEvent.click(checkbox))
  expect(add.disabled).toBe(false)
  fireEvent.click(add)
  expect(screen.getByRole('alert').textContent).toBe(
    'Choose no more than 50 items.',
  )
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(requests()).toBe(sent)

  // and with 50 ticked there is no message and the dialog of R2 opens
  fireEvent.click(boxes()[50])
  expect(screen.queryByRole('alert')).toBeNull()
  expect(add.disabled).toBe(false)
  fireEvent.click(add)
  expect(screen.getByRole('dialog', { name: 'Add to homework' })).toBeTruthy()
})

test('[web-homework/R1-S8] "Cancel selection" ends the mode', async () => {
  // given select mode with two items ticked
  backend({
    [itemsOf('p1')]: () =>
      json(
        ['a', 'b'].map((id, index) => ({
          ...theory(id, id, index + 1),
          type: 'gap-fill',
          payload: {},
        })),
      ),
  })
  open(lessonPath, linkState)
  await rowsOfPart('Vocabulary')
  const buttons = () =>
    screen.getAllByRole('button').map((el) => el.textContent)
  await screen.findByRole('button', { name: 'Select' })
  await waitFor(() =>
    expect(within(main()).queryByText(en.ui.loading)).toBeNull(),
  )
  const before = buttons()
  await enterSelect()
  boxes().forEach((checkbox) => fireEvent.click(checkbox))
  expect(countShown(2)).toBeTruthy()

  // when the teacher presses "Cancel selection"
  bar().focus()
  fireEvent.click(bar())

  // then the page is as before the mode, with no question and focus on "Select"
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(boxes()).toHaveLength(0)
  expect(screen.queryByText(/^Selected:/)).toBeNull()
  expect(buttons()).toEqual(before)
  await waitForFocus(selectButton())

  // and after a new "Select" nothing is ticked
  await enterSelect()
  expect(countShown(0)).toBeTruthy()
  expect(boxes().filter((checkbox) => checkbox.checked)).toHaveLength(0)
})

test('[web-homework/R1-S9] Another lesson or page ends the mode without a question', async () => {
  // given select mode with an item ticked
  const items = () =>
    json([{ ...theory('g1', 'x'), type: 'gap-fill', payload: {} }])
  backend({ [itemsOf('p1')]: items })
  open(lessonPath, linkState)
  await enterSelect()
  fireEvent.click(boxes()[0])

  for (const away of [
    () =>
      fireEvent.click(
        within(tree()).getByRole('link', { name: 'At the market' }),
      ),
    () => act(() => void seen.navigate!('/teacher/courses/c1')),
  ]) {
    // when the teacher leaves, by another lesson or the course page, and comes back
    away()
    await waitFor(() => expect(seen.location?.pathname).not.toBe(lessonPath))
    expect(screen.queryByRole('dialog')).toBeNull()
    act(() => void seen.navigate!(lessonPath, { state: linkState }))

    // then the page is in its normal state, and nothing is ticked after "Select"
    await screen.findByRole('button', { name: 'Select' })
    expect(boxes()).toHaveLength(0)
    await enterSelect()
    await waitFor(() => expect(boxes()).toHaveLength(1))
    expect(boxes()[0].checked).toBe(false)
    fireEvent.click(boxes()[0])
  }
})

test('[web-homework/R1-S10] An item that leaves the lesson leaves the selection', async () => {
  // given a part move whose list reload failed, then select mode with two parts ticked
  let reads = 0
  const gapFill = (id: string) =>
    json([{ ...theory(id, id), type: 'gap-fill', payload: {} }])
  backend({
    'teacher/courses/c1/lessons/l1/parts': () => {
      reads += 1
      if (reads === 1) return json(partsOfL1)
      return reads === 2
        ? problem(500, 'INTERNAL_ERROR')
        : json([partsOfL1[0], partsOfL1[2]])
    },
    [itemsOf('p1')]: () => gapFill('a'),
    [itemsOf('p2')]: () => gapFill('b'),
  })
  routeMethod('PATCH', () => json(partsOfL1[2]))
  open(lessonPath, linkState)
  await rowsOfPart('Dialogues')
  fireEvent.click(screen.getByRole('button', { name: 'Up: Quiz' }))
  const retry = await within(main()).findByRole('button', {
    name: en.ui.tryAgain,
  })
  await enterSelect()
  boxes().forEach((checkbox) => fireEvent.click(checkbox))
  expect(countShown(2)).toBeTruthy()

  // when "Try again" brings a list without one of those parts
  retry.focus()
  fireEvent.click(retry)

  // then its rows are gone, the count is 1 and focus is on "Cancel selection"
  await waitFor(() => expect(boxes()).toHaveLength(1))
  expect(countShown(1)).toBeTruthy()
  await waitForFocus(bar())
})

test('[web-homework/R1-S12] "Select" is ignored while a request holds the page', async () => {
  for (const run of ['create', 'move'] as const) {
    // given "Theory" picked with the create held, or a part move held
    const gate = held(() =>
      run === 'create' ? json(theory('n1', 'New'), 201) : json(partsOfL1[2]),
    )
    skipBackend()
    routeMethod(run === 'create' ? 'POST' : 'PATCH', gate.route)
    open(lessonPath, linkState)
    await rowsOfPart('Dialogues')
    if (run === 'create') {
      fireEvent.click(addItem('Vocabulary'))
      fireEvent.click(pickerEntry(/^Theory/))
    } else {
      fireEvent.click(screen.getByRole('button', { name: 'Up: Quiz' }))
    }
    const sent = requests()
    const search = seen.location!.search

    // when the teacher presses "Select"
    fireEvent.click(selectButton())

    // then nothing changes
    expect(boxes(), run).toHaveLength(0)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(seen.location?.search).toBe(search)
    expect(requests()).toBe(sent)

    // and once the request has answered, "Select" enters the mode
    gate.release()
    await waitFor(() => {
      fireEvent.click(selectButton())
      expect(bar()).toBeTruthy()
    })
    cleanup()
    fetchMock.mockReset()
  }
})

test('An items "Try again" that answers 404 after the not-found state sends no parts request and leaves the focus', async () => {
  // given the parts list alert after the items of "Dialogues" answered 404, the items of
  // "Vocabulary" failed, then both "Try again" pressed with their requests held
  const parts = held(() => problem(404))
  const items = held(() => problem(404))
  let lists = 0
  let itemLists = 0
  backend({
    'teacher/courses/c1/lessons/l1/parts': () => {
      lists++
      if (lists === 1) return json(partsOfL1)
      return lists === 2 ? problem(500, 'INTERNAL_ERROR') : parts.route()
    },
    [itemsOf('p1')]: () =>
      ++itemLists === 1 ? problem(500, 'INTERNAL_ERROR') : items.route(),
    [itemsOf('p2')]: () => problem(404),
  })
  open(lessonPath, linkState)
  const retries = () => screen.getAllByRole('button', { name: en.ui.tryAgain })
  await waitFor(() => expect(retries()).toHaveLength(3))
  const part = (name: string) => within(h2(name)!.closest('li')!)
  fireEvent.click(retries()[0])
  fireEvent.click(
    part('Vocabulary').getByRole('button', { name: en.ui.tryAgain }),
  )
  await waitFor(() => expect([lists, itemLists]).toEqual([3, 2]))
  await parts.release()
  await screen.findByText(en.parts.lessonNotFound)
  await waitFor(() => expect(document.activeElement).toBe(h1()))
  const toCourse = screen.getByRole('link', { name: en.parts.toCourse })
  act(() => toCourse.focus())
  const requests = fetchMock.mock.calls.length

  // when the items request answers 404
  await items.release()
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)))

  // then no parts request is sent and the focus stays on the link
  expect(fetchMock.mock.calls.length).toBe(requests)
  expect(document.activeElement).toBe(toCourse)
})

// Items hidden from students in select mode (web-content-items R23).
const gapItem = (id: string, text: string, position: number) => ({
  ...theory(id, text, position),
  type: 'gap-fill',
  payload: { segments: [{ type: 'text', text }] },
})
const hiddenReason = 'Cannot be added: it is hidden from students.'

test('[web-content-items/R23-S30] A hidden item cannot be added to homework', async () => {
  // given a hidden gap-fill item, a hidden theory item and a gap-fill item that is not hidden
  backend({
    [itemsOf('p1')]: () =>
      json([
        { ...gapItem('g1', 'Secret', 1), teacherOnly: true },
        { ...theory('t1', 'Note', 2), teacherOnly: true },
        gapItem('g2', 'Open', 3),
      ]),
  })
  open(lessonPath, linkState)

  // when the teacher enters select mode and presses the rows of the hidden items
  await enterSelect()
  await waitFor(() => expect(boxes()).toHaveLength(3))
  const [hiddenGap, hiddenTheory, visible] = boxes()

  // then both are disabled and unticked with the reason linked, and no badge
  for (const checkbox of [hiddenGap, hiddenTheory]) {
    const label = checkbox.closest('label')!
    fireEvent.click(label)
    expect(checkbox.disabled).toBe(true)
    expect(checkbox.checked).toBe(false)
    expect(
      document.getElementById(checkbox.getAttribute('aria-describedby')!)!
        .textContent,
    ).toBe(hiddenReason)
    expect(within(label).queryByText('Hidden from students')).toBeNull()
  }
  expect(checkboxNames()).toEqual([
    'Gaps, Secret',
    'Theory, Note',
    'Gaps, Open',
  ])
  // and the count does not rise, and the other item can be ticked
  expect(countShown(0)).toBeTruthy()
  expect(screen.queryByText(nothingText)).toBeNull()
  fireEvent.click(visible)
  expect(countShown(1)).toBeTruthy()
  cleanup()
  fetchMock.mockReset()

  // and in a lesson whose only items are hidden the bar says there is nothing
  backend({
    [itemsOf('p1')]: () =>
      json([{ ...gapItem('g1', 'Secret', 1), teacherOnly: true }]),
  })
  open(lessonPath, linkState)
  await enterSelect()
  expect(await screen.findByText(nothingText)).toBeTruthy()
})

test('[web-content-items/R23-S31] An item found hidden after it was ticked is left out', async () => {
  // given a part whose reload after a delete failed, then two gap-fill items ticked
  let reads = 0
  const first = gapItem('g1', 'One', 1)
  const second = gapItem('g2', 'Two', 2)
  backend({
    [itemsOf('p1')]: () => {
      reads += 1
      if (reads === 1) return json([first, second, theory('t1', 'Note', 3)])
      return reads === 2
        ? problem(500, 'INTERNAL_ERROR')
        : json([{ ...first, teacherOnly: true }, second])
    },
    'teacher/courses/c1/students': () =>
      json([
        { id: 's1', name: 'Anna Smith', assignedAt: '2026-12-01T10:00:00Z' },
      ]),
    'teacher/courses/c1/students/s1/homework': () => json([]),
  })
  routeMethod('DELETE', () => new Response(null, { status: 204 }))
  open(`${lessonPath}?item=t1`, linkState)
  await rowsOfPart('Vocabulary')
  await deleteSelectedItem()
  const retry = await within(partItem('Vocabulary')).findByRole('button', {
    name: en.ui.tryAgain,
  })
  await enterSelect()
  boxes().forEach((checkbox) => fireEvent.click(checkbox))
  expect(countShown(2)).toBeTruthy()

  // when "Try again" brings the first item hidden (in another tab)
  fireEvent.click(retry)

  // then its row is disabled and unticked with the reason, and the count is 1
  await waitFor(() => expect(boxes()[0].disabled).toBe(true))
  expect(boxes()[0].checked).toBe(false)
  expect(
    document.getElementById(boxes()[0].getAttribute('aria-describedby')!)!
      .textContent,
  ).toBe(hiddenReason)
  expect(countShown(1)).toBeTruthy()

  // and the dialog of "Add to homework" sends the second item only
  routeMethod('POST', () => json({}, 201))
  fireEvent.click(barButton('Add to homework'))
  const dialog = screen.getByRole('dialog', { name: 'Add to homework' })
  const student = await within(dialog).findByRole<HTMLSelectElement>(
    'combobox',
    { name: en.homeworkDialog.student },
  )
  await waitFor(() => expect(student.options.length).toBeGreaterThan(1))
  fireEvent.change(student, { target: { value: 's1' } })
  fireEvent.click(
    within(dialog).getByRole('button', { name: en.homeworkDialog.submit }),
  )
  await waitFor(() => expect(bodies('POST')).toHaveLength(1))
  expect(bodies('POST')[0].itemIds).toEqual(['g2'])
})
