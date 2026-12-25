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
import { useLayoutEffect } from 'react'
import {
  MemoryRouter,
  useLocation,
  useNavigationType,
  type InitialEntry,
} from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { ItemTypesContext, type AnyItemTypeEntry } from '../items/registry'
import { theoryEntry } from '../items/theory/entry'

// The lesson actions of the builder (web-content-structure R20): the tree's "Add lesson" with
// the create dialog, the head's "Rename" with the rename dialog, their statuses and their
// focus. The drawer stacking, Escape, the width changes, the head's geometry and the keyboard
// orders in a real browser are in `e2e/lessonMarks.spec.ts`.

// jsdom has no layout: the profile menu's placement would find its opener off screen and close
// it at once (as in frame.test.tsx); R36-S32 opens that menu.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const fetchMock = vi.fn()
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

beforeEach(() => {
  // jsdom's `:focus-visible` cannot tell a key from a mouse: every focus counts as a key.
  const matches = Element.prototype.matches
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
    this: Element,
    selector: string,
  ) {
    return selector === ':focus-visible' ? true : matches.call(this, selector)
  })
  vi.stubGlobal('fetch', fetchMock)
  window.matchMedia = matchMediaStub
  viewport = 1280
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
})

afterEach(async () => {
  await i18next.changeLanguage('en')
  vi.restoreAllMocks()
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  window.matchMedia = realMatchMedia
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problem(status: number, code = 'NOT_FOUND', errors?: unknown[]) {
  return new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

function row(id: string, title: string, position: number) {
  return { id, title, position, createdAt: '', updatedAt: '' }
}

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

const teacher = {
  id: '1',
  name: 'Anna Smith',
  email: 'anna@example.com',
  role: 'TEACHER',
  timeZone: 'UTC',
}

const LESSONS = 'teacher/courses/c1/lessons'
const PARTS = `${LESSONS}/l1/parts`

// The course "English B1" with "Greetings" (its parts "Vocabulary" and "Dialogues", two items
// each) and "At the market".
const lessonList = [row('l1', 'Greetings', 1), row('l2', 'At the market', 2)]
const partList = [row('p1', 'Vocabulary', 1), row('p2', 'Dialogues', 2)]
const itemsOf: Record<string, ReturnType<typeof theory>[]> = {
  p1: [theory('v1', 'Hello'), theory('v2', 'Goodbye', 2)],
  p2: [theory('d1', 'At the door'), theory('d2', 'On the phone', 2)],
}
const pastSimple = row('l3', 'Past simple', 3)

type Route = (init: RequestInit) => Response | Promise<Response>

// Answers by "METHOD path"; the default is the happy path of the lesson "Greetings", and a
// create answers 201 with "Past simple" at position 3.
function backend(routes: Record<string, Route> = {}) {
  fetchMock.mockImplementation((url: string, init: RequestInit = {}) => {
    const path = String(url).replace('/api/', '')
    const key = `${init.method ?? 'GET'} ${path}`
    if (routes[key]) return Promise.resolve(routes[key](init))
    return Promise.resolve(answer(key))
  })
}

function answer(key: string): Response {
  if (key === 'GET me') return json(teacher)
  if (key === 'GET teacher/courses/c1') {
    return json({
      id: 'c1',
      title: 'English B1',
      instructionLanguage: 'en',
      targetLanguage: null,
    })
  }
  if (key === `GET ${LESSONS}`) return json(lessonList)
  if (key === `POST ${LESSONS}`) return json(pastSimple, 201)
  if (key === `GET ${PARTS}`) return json(partList)
  if (key === `GET ${LESSONS}/l2/parts`) return json([])
  const match =
    /^GET teacher\/courses\/c1\/lessons\/l1\/parts\/(\w+)\/items$/.exec(key)
  if (match) return json(itemsOf[match[1]] ?? [])
  return problem(404)
}

// A request that answers when `release` is called.
function held(answerWith: () => Response) {
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  return {
    route: (async () => {
      await gate
      return answerWith()
    }) as Route,
    release: () => act(() => release()),
  }
}

function calls(method: string, path: string) {
  return (fetchMock.mock.calls as [string, RequestInit | undefined][]).filter(
    ([url, init]) =>
      String(url) === `/api/${path}` && (init?.method ?? 'GET') === method,
  )
}

const seen: {
  pathname?: string
  search?: string
  state?: unknown
  action?: string
} = {}
function Probe() {
  const location = useLocation()
  const action = useNavigationType()
  useLayoutEffect(() => {
    seen.action = action
    seen.pathname = location.pathname
    seen.search = location.search
    seen.state = location.state
  })
  return null
}

const lessonPath = '/teacher/courses/c1/lessons/l1'

function open(
  path = lessonPath,
  registry?: readonly AnyItemTypeEntry[],
  state: unknown = {
    title: 'Greetings',
    courseTitle: 'English B1',
    userId: teacher.id,
  },
) {
  const [pathname, query] = path.split('?')
  const entry: InitialEntry = {
    pathname,
    search: query === undefined ? '' : `?${query}`,
    state,
  }
  const page = (
    <MemoryRouter initialEntries={[entry]}>
      <App />
      <Probe />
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

const tree = () => screen.getByRole('navigation', { name: en.tree.label })
const drawer = () => screen.getByRole('dialog', { name: en.tree.label })
const addLessonIn = (container: HTMLElement) =>
  within(container).getByRole<HTMLButtonElement>('button', {
    name: en.lessons.add,
  })
const createDialog = () =>
  screen.getByRole('dialog', { name: en.lessons.create.title })
const titleField = () =>
  within(createDialog()).getByLabelText<HTMLInputElement>(
    en.lessons.create.titleLabel,
  )
const heading = () => screen.getByRole('heading', { level: 1 })
const showLessons = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: en.tree.show })

// The lesson rows of a tree, by their chevrons' names.
const lessonRows = (container: HTMLElement) =>
  within(container)
    .getAllByRole('button', { name: /^Show parts: / })
    .map((chevron) => chevron.getAttribute('aria-label')!.slice(12))

function type(value: string) {
  fireEvent.change(titleField(), { target: { value } })
}

function press(name: string) {
  fireEvent.click(within(createDialog()).getByRole('button', { name }))
}

async function closed() {
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: en.lessons.create.title }),
    ).toBeNull(),
  )
}

// The head's "Rename" of the open lesson and its dialog.
const renameButton = (title = 'Greetings') =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: `${en.lessons.rename.action}: ${title}`,
  })
const renameDialog = () =>
  screen.getByRole('dialog', { name: en.lessons.rename.title })
const renameField = () =>
  within(renameDialog()).getByLabelText<HTMLInputElement>(
    en.lessons.create.titleLabel,
  )

function typeRename(value: string) {
  fireEvent.change(renameField(), { target: { value } })
}

function pressRename(name: string) {
  fireEvent.click(within(renameDialog()).getByRole('button', { name }))
}

async function renameClosed() {
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: en.lessons.rename.title }),
    ).toBeNull(),
  )
}

// The rename of "Greetings" answers 200 with `title`.
const renamedTo = (title: string) => () => json(row('l1', title, 1))

async function settled() {
  await screen.findByRole('list', { name: en.parts.listLabel })
  await waitFor(() => expect(screen.queryByText(en.ui.loading)).toBeNull())
}

// The page's own hidden status region (in `main`, not in the drawer).
const pageStatus = () =>
  within(screen.getByRole('main')).queryAllByRole('status')

test('[web-content-structure/R20-S1] "Add lesson" sits below the lessons in the tree', async () => {
  // given the lessons "Greetings", "At the market" and "Past simple", at 80rem and wider
  backend({
    [`GET ${LESSONS}`]: () => json([...lessonList, pastSimple]),
    [`GET ${LESSONS}/l3/parts`]: () => json([]),
  })

  // when the lesson page has loaded
  open()
  await settled()

  // then the tree shows one quiet "Add lesson" with the plus icon after the lesson list
  const add = addLessonIn(tree())
  expect(add.textContent).toBe(en.lessons.add)
  expect(add.querySelector('svg[aria-hidden="true"]')).toBeTruthy()
  const lessons = tree().querySelector('ul')!
  expect(lessons.contains(add)).toBe(false)
  expect(
    lessons.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(lessonRows(tree())).toEqual([
    'Greetings',
    'At the market',
    'Past simple',
  ])
  // and it is the last control of the tree, after the parts listed under "Greetings"
  const controls = tree().querySelectorAll('button, a')
  expect(controls[controls.length - 1]).toBe(add)
  // and the page has no other "Add lesson"
  expect(screen.getAllByRole('button', { name: en.lessons.add })).toEqual([add])
})

test('[web-content-structure/R20-S2] "Add lesson" waits for the lessons', async () => {
  // given the lessons request held
  const lessons = held(() => json(lessonList))
  backend({ [`GET ${LESSONS}`]: lessons.route })

  // when the teacher opens the lesson page at 80rem and wider
  open()
  await screen.findByRole('navigation', { name: en.tree.label })
  await within(tree()).findByText(en.tree.loading)

  // then the tree shows no "Add lesson" until the lessons answer
  expect(
    within(tree()).queryByRole('button', { name: en.lessons.add }),
  ).toBeNull()
  lessons.release()
  await settled()
  expect(addLessonIn(tree())).toBeTruthy()
  expect(lessonRows(tree())).toEqual(['Greetings', 'At the market'])
  cleanup()

  // given, in a second run, the lessons request failing with a server error
  let failing = true
  backend({
    [`GET ${LESSONS}`]: () =>
      failing ? problem(500, 'INTERNAL_ERROR') : json(lessonList),
  })
  open()
  const retry = await screen.findByRole('button', { name: en.ui.tryAgain })

  // then the tree shows the course name only, with no "Add lesson"
  expect(within(tree()).getByText('English B1')).toBeTruthy()
  expect(
    within(tree()).queryByRole('button', { name: en.lessons.add }),
  ).toBeNull()

  // and "Try again" loads the lessons, and "Add lesson" appears below them
  failing = false
  fireEvent.click(retry)
  await settled()
  expect(addLessonIn(tree())).toBeTruthy()
  expect(lessonRows(tree())).toEqual(['Greetings', 'At the market'])
})

test('[web-content-structure/R20-S3] "Add lesson" opens the create dialog', async () => {
  for (const presses of [1, 2]) {
    // given the lesson page with its lessons loaded, at 80rem and wider
    backend()
    open()
    await settled()

    // when the teacher presses "Add lesson" (in the second run twice quickly)
    const add = addLessonIn(tree())
    for (let press = 0; press < presses; press++) fireEvent.click(add)

    // then one dialog "Add a lesson" opens with an empty Title and Cancel, "Create lesson"
    await screen.findByRole('dialog', { name: en.lessons.create.title })
    expect(
      screen.getAllByRole('dialog', { name: en.lessons.create.title }),
    ).toHaveLength(1)
    expect(titleField().value).toBe('')
    expect(
      within(createDialog())
        .getAllByRole('button')
        .map((button) => button.textContent)
        .filter(Boolean),
    ).toEqual([en.lessons.create.cancel, en.lessons.create.submit])
    // and focus is on Title
    await waitFor(() => expect(document.activeElement).toBe(titleField()))
    cleanup()
  }
})

test('[web-content-structure/R20-S4] A lesson created from the tree appears last and the page stays', async () => {
  // given ?item=v2 selected and marked in the tree, and no earlier item action
  backend()
  open(`${lessonPath}?item=v2`)
  await settled()
  const editor = () =>
    screen.getByRole('region', { name: en.items.editor.label })
  await within(editor()).findAllByText('Goodbye')
  const editorText = editor().textContent
  const marked = () =>
    within(tree())
      .queryAllByRole('link', { current: true })
      .map((link) => link.textContent)
  await waitFor(() => expect(marked()).toEqual(['Vocabulary']))
  expect(statusTexts()).toEqual([])
  const before = pageStatus()
  const added = () => pageStatus().filter((status) => !before.includes(status))

  // when the teacher presses "Add lesson", enters "Past simple" and presses "Create lesson"
  fireEvent.click(addLessonIn(tree()))
  await screen.findByRole('dialog', { name: en.lessons.create.title })

  // then while the dialog is open the page's hidden status region is in the page and empty
  const [region] = added()
  expect(added()).toHaveLength(1)
  expect(region.textContent).toBe('')
  type('Past simple')
  press(en.lessons.create.submit)
  await closed()

  // and the request body holds only the title
  const [[, init]] = calls('POST', LESSONS)
  expect(JSON.parse(init!.body as string)).toEqual({ title: 'Past simple' })
  // and "Past simple" is the last lesson row, collapsed, with its link
  expect(lessonRows(tree())).toEqual([
    'Greetings',
    'At the market',
    'Past simple',
  ])
  expect(
    within(tree())
      .getByRole('button', { name: 'Show parts: Past simple' })
      .getAttribute('aria-expanded'),
  ).toBe('false')
  expect(
    within(tree())
      .getByRole('link', { name: 'Past simple' })
      .getAttribute('href'),
  ).toBe('/teacher/courses/c1/lessons/l3')
  // and the page stays on the open lesson with its selection and marker
  expect(seen.pathname).toBe(lessonPath)
  expect(seen.search).toBe('?item=v2')
  expect(heading().textContent).toBe('Greetings')
  expect(screen.getByRole('list', { name: en.parts.listLabel })).toBeTruthy()
  expect(editor().textContent).toBe(editorText)
  expect(marked()).toEqual(['Vocabulary'])
  // and the same region reads the status, and focus is on "Add lesson"
  expect(added()).toEqual([region])
  expect(statusTexts()).toEqual(['Lesson “Past simple” added.'])
  expect(region.textContent).toBe('Lesson “Past simple” added.')
  await waitFor(() => expect(document.activeElement).toBe(addLessonIn(tree())))

  // when a second create has the same title
  backend({
    [`POST ${LESSONS}`]: () => json(row('l4', 'Past simple', 4), 201),
  })
  fireEvent.click(addLessonIn(tree()))
  await screen.findByRole('dialog', { name: en.lessons.create.title })

  // then its opening empties the region, and the create shows the status again
  expect(region.textContent).toBe('')
  type('Past simple')
  press(en.lessons.create.submit)
  await closed()
  expect(region.textContent).toBe('Lesson “Past simple” added.')
  expect(lessonRows(tree())).toEqual([
    'Greetings',
    'At the market',
    'Past simple',
    'Past simple',
  ])
  cleanup()

  // given, in a further run, the UI language ru
  await i18next.changeLanguage('ru')
  backend({
    [`POST ${LESSONS}`]: () => json(row('l3', 'Прошедшее время', 3), 201),
  })
  open()
  await screen.findByRole('list', { name: ru.parts.listLabel })

  // when the teacher creates «Прошедшее время» from the tree
  const ruTree = screen.getByRole('navigation', { name: ru.tree.label })
  fireEvent.click(
    await within(ruTree).findByRole('button', { name: ru.lessons.add }),
  )
  const dialog = await screen.findByRole('dialog', {
    name: ru.lessons.create.title,
  })
  fireEvent.change(
    within(dialog).getByLabelText(ru.lessons.create.titleLabel),
    {
      target: { value: 'Прошедшее время' },
    },
  )
  fireEvent.click(
    within(dialog).getByRole('button', { name: ru.lessons.create.submit }),
  )

  // then the status reads in Russian
  await waitFor(() =>
    expect(statusTexts()).toEqual(['Урок «Прошедшее время» добавлен.']),
  )
})

test('[web-content-structure/R20-S5] Cancel and Escape close the create dialog without a request', async () => {
  // given the create dialog opened from the tree
  backend()
  open()
  await settled()
  const add = addLessonIn(tree())

  for (const close of ['cancel', 'escape']) {
    fireEvent.click(add)
    await screen.findByRole('dialog', { name: en.lessons.create.title })
    type('Past simple')

    // when the teacher presses Cancel, and in a second run Escape
    if (close === 'cancel') {
      press(en.lessons.create.cancel)
    } else {
      fireEvent(createDialog(), new Event('cancel', { cancelable: true }))
    }

    // then the dialog closes, the tree is unchanged and focus is on "Add lesson"
    await closed()
    expect(lessonRows(tree()), close).toEqual(['Greetings', 'At the market'])
    await waitFor(() => expect(document.activeElement).toBe(add))
  }
  // and no request was sent
  expect(calls('POST', LESSONS)).toHaveLength(0)
})

test('[web-content-structure/R20-S6] Create errors stay in the dialog as on the course page', async () => {
  const runs: { name: string; answer: () => Response; message: string }[] = [
    ...['REQUIRED', 'TOO_LONG', 'INVALID_FORMAT'].map((code) => ({
      name: code,
      answer: () =>
        problem(400, 'VALIDATION_FAILED', [{ field: 'title', code }]),
      message: en.fieldErrors[code as keyof typeof en.fieldErrors],
    })),
    {
      name: 'limit',
      answer: () => problem(409, 'LESSON_LIMIT_REACHED'),
      message: en.errors.LESSON_LIMIT_REACHED,
    },
    {
      name: '500',
      answer: () => problem(500, 'INTERNAL_ERROR'),
      message: en.errors.INTERNAL_ERROR,
    },
  ]
  for (const run of runs) {
    // given the create request answered with the run's failure
    backend({ [`POST ${LESSONS}`]: run.answer })
    open()
    await settled()
    fireEvent.click(addLessonIn(tree()))
    await screen.findByRole('dialog', { name: en.lessons.create.title })
    type('Past simple')

    // when the teacher presses "Create lesson"
    press(en.lessons.create.submit)

    // then the message shows: under Title for a field code, else as a banner
    const message = await within(createDialog()).findByText(run.message)
    if (['limit', '500'].includes(run.name)) {
      expect(
        within(createDialog()).getByRole('alert').textContent,
        run.name,
      ).toBe(run.message)
      expect(createDialog().querySelector('[aria-invalid="true"]')).toBeNull()
    } else {
      expect(titleField().getAttribute('aria-invalid'), run.name).toBe('true')
      expect(titleField().getAttribute('aria-describedby')).toContain(
        message.id,
      )
      await waitFor(() => expect(document.activeElement).toBe(titleField()))
    }
    // and the dialog stays open with the title, the tree and the page unchanged
    expect(titleField().value, run.name).toBe('Past simple')
    expect(lessonRows(tree())).toEqual(['Greetings', 'At the market'])
    expect(heading().textContent).toBe('Greetings')
    expect(seen.pathname).toBe(lessonPath)
    expect(calls('POST', LESSONS)).toHaveLength(1)
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R20-S7] The create dialog is locked while the request runs', async () => {
  // given the create request held
  const create = held(() => json(pastSimple, 201))
  backend({ [`POST ${LESSONS}`]: create.route })
  open()
  await settled()
  fireEvent.click(addLessonIn(tree()))
  await screen.findByRole('dialog', { name: en.lessons.create.title })
  type('Past simple')

  // when the teacher presses "Create lesson", and presses it again
  press(en.lessons.create.submit)
  const submit = await within(createDialog()).findByRole<HTMLButtonElement>(
    'button',
    { name: en.lessons.create.submitting },
  )
  fireEvent.click(submit)

  // then one request, the submit disabled and busy with its width kept
  expect(calls('POST', LESSONS)).toHaveLength(1)
  expect(submit.disabled).toBe(true)
  expect(submit.getAttribute('aria-busy')).toBe('true')
  expect(submit.querySelector('[aria-hidden="true"]')?.textContent).toBe(
    en.lessons.create.submit,
  )
  // and Cancel and the close control disabled, and Escape does not close it
  expect(
    within(createDialog()).getByRole<HTMLButtonElement>('button', {
      name: en.lessons.create.cancel,
    }).disabled,
  ).toBe(true)
  expect(
    within(createDialog()).getByRole<HTMLButtonElement>('button', {
      name: en.ui.closeDialog,
    }).disabled,
  ).toBe(true)
  fireEvent(createDialog(), new Event('cancel', { cancelable: true }))
  expect(createDialog()).toBeTruthy()
  create.release()
  await closed()
  expect(calls('POST', LESSONS)).toHaveLength(1)
})

test('[web-content-structure/R20-S8] A create answered 404 shows the lesson not-found state', async () => {
  // given the backend answers the create with 404 (the course was deleted elsewhere)
  backend({ [`POST ${LESSONS}`]: () => problem(404) })
  open()
  await settled()
  fireEvent.click(addLessonIn(tree()))
  await screen.findByRole('dialog', { name: en.lessons.create.title })
  type('Past simple')

  // when the teacher presses "Create lesson"
  press(en.lessons.create.submit)

  // then the dialog closes and the not-found state shows, with no tree
  await closed()
  expect(await screen.findByText(en.parts.lessonNotFound)).toBeTruthy()
  expect(
    screen.getByRole('link', { name: en.parts.toCourse }).getAttribute('href'),
  ).toBe('/teacher/courses/c1')
  expect(screen.queryByRole('navigation', { name: en.tree.label })).toBeNull()
  // and focus is on its h1
  await waitFor(() => expect(document.activeElement).toBe(heading()))
})

test('[web-content-structure/R20-S9] "Add lesson" in the drawer stacks the dialog over the drawer', async () => {
  // given the lesson page at 1024 CSS px and the drawer opened with "Show lessons"
  setViewport(1024)
  backend()
  open()
  await settled()
  fireEvent.click(showLessons())
  await screen.findByRole('dialog', { name: en.tree.label })

  // then the drawer holds its own status region, empty from the moment it opens
  const region = within(drawer()).getByRole('status')
  expect(region.textContent).toBe('')

  // when the teacher presses the drawer's "Add lesson"
  const add = addLessonIn(drawer())
  fireEvent.click(add)
  await screen.findByRole('dialog', { name: en.lessons.create.title })

  // then the create dialog opens over the open drawer with focus on Title
  expect(drawer().hasAttribute('open')).toBe(true)
  await waitFor(() => expect(document.activeElement).toBe(titleField()))

  // when the teacher creates "Past simple"
  type('Past simple')
  press(en.lessons.create.submit)
  await closed()

  // then the drawer stays open and lists "Past simple" last, with focus on its "Add lesson"
  expect(drawer().hasAttribute('open')).toBe(true)
  expect(lessonRows(drawer())).toEqual([
    'Greetings',
    'At the market',
    'Past simple',
  ])
  await waitFor(() => expect(document.activeElement).toBe(add))
  // and the drawer's region reads the status
  expect(within(drawer()).getByRole('status')).toBe(region)
  expect(region.textContent).toBe('Lesson “Past simple” added.')

  // when a second create with the same title runs from the same open drawer
  backend({
    [`POST ${LESSONS}`]: () => json(row('l4', 'Past simple', 4), 201),
  })
  fireEvent.click(add)
  await screen.findByRole('dialog', { name: en.lessons.create.title })

  // then its opening empties the region and the create shows the status again
  expect(region.textContent).toBe('')
  type('Past simple')
  press(en.lessons.create.submit)
  await closed()
  expect(region.textContent).toBe('Lesson “Past simple” added.')

  for (const close of ['cancel', 'escape']) {
    // when the dialog is closed with Cancel, and in a further run with Escape
    fireEvent.click(add)
    await screen.findByRole('dialog', { name: en.lessons.create.title })
    if (close === 'cancel') {
      press(en.lessons.create.cancel)
    } else {
      fireEvent(createDialog(), new Event('cancel', { cancelable: true }))
    }

    // then the dialog closes, the drawer stays open and focus is on its "Add lesson"
    await closed()
    expect(drawer().hasAttribute('open'), close).toBe(true)
    await waitFor(() => expect(document.activeElement).toBe(add))
  }

  // when a further Escape closes the drawer
  fireEvent(drawer(), new Event('cancel', { cancelable: true }))

  // then focus returns to "Show lessons"
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: en.tree.label })).toBeNull(),
  )
  await waitFor(() => expect(document.activeElement).toBe(showLessons()))
})

// Opens the create dialog from the drawer at 1024 CSS px.
async function createFromDrawer() {
  setViewport(1024)
  fireEvent.click(showLessons())
  await screen.findByRole('dialog', { name: en.tree.label })
  fireEvent.click(addLessonIn(drawer()))
  await screen.findByRole('dialog', { name: en.lessons.create.title })
}

// Ends the open create dialog: by a create of "Past simple", or by Cancel.
async function finish(end: string) {
  if (end === 'create') {
    type('Past simple')
    press(en.lessons.create.submit)
  } else {
    press(en.lessons.create.cancel)
  }
  await closed()
}

// After a create the page's region reads the status and no drawer region is in the page.
function pageAnnounced(end: string) {
  expect(screen.queryByRole('dialog', { name: en.tree.label }), end).toBeNull()
  if (end === 'create') {
    expect(statusTexts(), end).toEqual(['Lesson “Past simple” added.'])
  }
}

test('[web-content-structure/R20-S10] Focus never falls to the body when the drawer\'s "Add lesson" is gone', async () => {
  for (const end of ['create', 'cancel']) {
    // given the create dialog opened from the drawer at 1024 CSS px
    viewport = 1280
    backend()
    open()
    await settled()
    await createFromDrawer()

    // when the window widens to 1280 CSS px while the dialog is open
    setViewport(1280)
    expect(createDialog()).toBeTruthy()
    await finish(end)

    // then focus is on the in-place tree's "Add lesson"
    await waitFor(() =>
      expect(document.activeElement, end).toBe(addLessonIn(tree())),
    )
    pageAnnounced(end)
    cleanup()

    // given, in a further run, the tree hidden at 1280 by an earlier "Hide"
    viewport = 1280
    backend()
    open()
    await settled()
    fireEvent.click(within(tree()).getByRole('button', { name: en.tree.hide }))
    await createFromDrawer()
    setViewport(1280)
    await finish(end)

    // then focus is on "Show lessons"
    await waitFor(() =>
      expect(document.activeElement, `${end} hidden`).toBe(showLessons()),
    )
    pageAnnounced(end)
    cleanup()

    // given, in a further run, the window widens to 1280 and narrows back to 1024
    viewport = 1280
    backend()
    open()
    await settled()
    await createFromDrawer()
    setViewport(1280)
    setViewport(1024)
    expect(screen.queryByRole('dialog', { name: en.tree.label })).toBeNull()
    await finish(end)

    // then the drawer stays closed and focus is on "Show lessons"
    await waitFor(() =>
      expect(document.activeElement, `${end} back`).toBe(showLessons()),
    )
    pageAnnounced(end)
    cleanup()
  }
})

test('[web-content-structure/R20-S11] Phones have no "Add lesson"', async () => {
  for (const path of [lessonPath, `${lessonPath}?item=v1`]) {
    // given the lesson page at 360 CSS px, in the outline view and then the editor view
    setViewport(360)
    backend()

    // when the page is shown
    open(path)
    if (path === lessonPath) {
      await settled()
    } else {
      await screen.findByRole('button', { name: 'Back: Greetings' })
    }

    // then there is no tree and no button named "Add lesson"
    expect(screen.queryByRole('navigation', { name: en.tree.label })).toBeNull()
    expect(
      screen.queryByRole('button', { name: en.lessons.add }),
      path,
    ).toBeNull()
    cleanup()
  }
})

// The outline's success and danger banners and the page's hidden region, in `main`.
const statusTexts = () =>
  within(screen.getByRole('main'))
    .queryAllByRole('status')
    .map((status) => status.textContent)
    .filter(Boolean)

test('[web-content-structure/R20-S12] "Rename" sits under the lesson title from 64rem', async () => {
  for (const width of [1280, 1024]) {
    // given the lesson "Greetings" loaded, at 80rem and wider, and then at 1024 CSS px
    viewport = width
    backend()

    // when the page is shown
    open()
    await settled()

    // then the outline head shows one quiet "Rename" with the pencil icon, named for the lesson
    const rename = renameButton()
    expect(rename.textContent, `${width}`).toBe(en.lessons.rename.action)
    expect(rename.querySelector('svg[aria-hidden="true"]')).toBeTruthy()
    expect(
      screen.getAllByRole('button', { name: 'Rename: Greetings' }),
    ).toEqual([rename])
    // on its own row under the h1, before the outline's parts (its geometry is in the e2e test)
    expect(rename.closest('h1')).toBeNull()
    expect(
      heading().compareDocumentPosition(rename) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    const list = screen.getByRole('list', { name: en.parts.listLabel })
    expect(
      rename.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(screen.getByRole('main').contains(rename)).toBe(true)
    if (width === 1024) {
      // and at 1024 CSS px "Show lessons" and the course line stay above the h1
      const above = [showLessons(), screen.getByText('English B1')]
      for (const element of above) {
        expect(
          element.compareDocumentPosition(heading()) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy()
      }
    }
    cleanup()
  }
})

test('[web-content-structure/R20-S13] On phones "Rename" sits under the title bar in the outline view only', async () => {
  // given the lesson "Greetings" loaded, at 360 CSS px
  setViewport(360)
  backend()

  // when the outline view is shown
  open()
  await settled()

  // then the first row under the title bar holds "Rename" with its label, before the parts
  const rename = renameButton()
  expect(rename.textContent).toBe(en.lessons.rename.action)
  expect(rename.querySelector('svg[aria-hidden="true"]')).toBeTruthy()
  const back = screen.getByRole('button', { name: 'Back: English B1' })
  const controls = Array.from(
    screen.getByRole('main').querySelectorAll('button, a'),
  )
  expect(controls.slice(0, 2)).toEqual([back, rename])
  expect(
    heading().compareDocumentPosition(rename) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(
    rename.compareDocumentPosition(
      screen.getByRole('list', { name: en.parts.listLabel }),
    ) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  cleanup()

  // when, in a second run, the editor view is shown (`?item` naming an item)
  backend()
  open(`${lessonPath}?item=d2`)
  await screen.findByRole('button', { name: 'Back: Greetings' })
  await screen.findAllByText('On the phone')

  // then there is no "Rename" for the lesson
  expect(screen.queryByRole('button', { name: 'Rename: Greetings' })).toBeNull()
})

test('[web-content-structure/R20-S14] "Rename" waits for the page, keeps its row on a load error and is absent on not-found', async () => {
  // given the course, lessons and parts requests held
  const course = held(() => answer('GET teacher/courses/c1'))
  const lessons = held(() => json(lessonList))
  const parts = held(() => json(partList))
  backend({
    'GET teacher/courses/c1': course.route,
    [`GET ${LESSONS}`]: lessons.route,
    [`GET ${PARTS}`]: parts.route,
  })

  // when the teacher opens the lesson page at 80rem and wider
  open()
  await screen.findByText(en.ui.loading, { selector: 'main p' })

  // then there is no "Rename" while held (the kept row's space is in the e2e test)
  expect(screen.queryByRole('button', { name: /^Rename: / })).toBeNull()
  course.release()
  lessons.release()
  parts.release()
  await settled()
  expect(renameButton()).toBeTruthy()
  cleanup()

  for (const failing of ['parts', 'lessons']) {
    // given, in a second and third run, the parts or the lessons request failing
    let fail = true
    backend({
      [`GET ${failing === 'parts' ? PARTS : LESSONS}`]: () =>
        fail
          ? problem(500, 'INTERNAL_ERROR')
          : json(failing === 'parts' ? partList : lessonList),
    })
    open()
    const retry = await waitFor(() =>
      within(screen.getByRole('main')).getByRole('button', {
        name: en.ui.tryAgain,
      }),
    )

    // then there is no "Rename" while the load error is shown
    expect(
      screen.queryByRole('button', { name: /^Rename: / }),
      failing,
    ).toBeNull()

    // and "Rename" comes once "Try again" has loaded the page
    fail = false
    fireEvent.click(retry)
    await settled()
    expect(renameButton(), failing).toBeTruthy()
    cleanup()
  }

  // given, in a fourth run, the lesson not found
  backend({ [`GET ${LESSONS}`]: () => json([row('l2', 'At the market', 1)]) })
  open()
  await screen.findByText(en.parts.lessonNotFound)

  // then there is no "Rename"
  expect(screen.queryByRole('button', { name: /^Rename/ })).toBeNull()
})

test('[web-content-structure/R20-S15] "Rename" opens the rename dialog with the current title', async () => {
  // given the lesson "Greetings" loaded
  backend()
  open()
  await settled()

  // when the teacher presses the head's "Rename"
  fireEvent.click(renameButton())

  // then "Rename lesson" opens with Title holding "Greetings", Cancel and "Rename"
  await screen.findByRole('dialog', { name: en.lessons.rename.title })
  expect(renameField().value).toBe('Greetings')
  expect(
    within(renameDialog())
      .getAllByRole('button')
      .map((button) => button.textContent)
      .filter(Boolean),
  ).toEqual([en.lessons.create.cancel, en.lessons.rename.submit])
  // and focus is on Title
  await waitFor(() => expect(document.activeElement).toBe(renameField()))
})

// Renames the open lesson from the head to `title`.
async function renameTo(title: string) {
  fireEvent.click(renameButton())
  await screen.findByRole('dialog', { name: en.lessons.rename.title })
  typeRename(title)
  pressRename(en.lessons.rename.submit)
  await renameClosed()
}

test('[web-content-structure/R20-S16] A renamed lesson changes in the head, the tree and the status', async () => {
  // given "Greetings" at 80rem and wider with the part status "Part “Homework” added."
  backend({
    [`POST ${PARTS}`]: () => json(row('p3', 'Homework', 3), 201),
    [`PATCH ${LESSONS}/l1`]: renamedTo('Hello and goodbye'),
  })
  open()
  await settled()
  fireEvent.click(screen.getByRole('button', { name: en.parts.add }))
  const partDialog = await screen.findByRole('dialog', {
    name: en.parts.create.title,
  })
  fireEvent.change(
    within(partDialog).getByLabelText(en.parts.create.titleLabel),
    { target: { value: 'Homework' } },
  )
  fireEvent.click(
    within(partDialog).getByRole('button', { name: en.parts.create.submit }),
  )
  await screen.findByText('Part “Homework” added.')

  // when the teacher renames the lesson to "Hello and goodbye"
  await renameTo('Hello and goodbye')

  // then the body holds only the title, and the h1 and the tree's link read the new title
  const [[, init]] = calls('PATCH', `${LESSONS}/l1`)
  expect(JSON.parse(init!.body as string)).toEqual({
    title: 'Hello and goodbye',
  })
  expect(heading().textContent).toBe('Hello and goodbye')
  expect(
    within(tree())
      .getByRole('link', { current: 'page' })
      .textContent?.includes('Hello and goodbye'),
  ).toBe(true)
  expect(within(tree()).queryByRole('link', { name: 'Greetings' })).toBeNull()
  // and the address is unchanged
  expect(seen.pathname).toBe(lessonPath)
  expect(seen.search).toBe('')
  // and the status is shown above the parts with role="status", in place of the part status
  const status = screen.getByText('Lesson renamed to “Hello and goodbye”.')
  expect(status.closest('[role="status"]')).toBeTruthy()
  expect(
    status.compareDocumentPosition(
      screen.getByRole('list', { name: en.parts.listLabel }),
    ) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(screen.queryByText('Part “Homework” added.')).toBeNull()
  expect(statusTexts()).toEqual(['Lesson renamed to “Hello and goodbye”.'])
  // and focus is on "Rename", now named for the new title
  await waitFor(() =>
    expect(document.activeElement).toBe(renameButton('Hello and goodbye')),
  )
  // and the entry's router state carries the new title, its other state kept (the reload
  // and Back/Forward with the lessons held are in the e2e test)
  await waitFor(() =>
    expect(seen.state).toMatchObject({
      title: 'Hello and goodbye',
      courseTitle: 'English B1',
    }),
  )
  expect(seen.pathname).toBe(lessonPath)
  expect(seen.search).toBe('')
  cleanup()

  // given, in a further run, 360 CSS px
  setViewport(360)
  backend({ [`PATCH ${LESSONS}/l1`]: renamedTo('Hello and goodbye') })
  open()
  await settled()
  await renameTo('Hello and goodbye')

  // then the title bar's h1 reads the new title
  expect(heading().textContent).toBe('Hello and goodbye')
  await waitFor(() =>
    expect(document.activeElement).toBe(renameButton('Hello and goodbye')),
  )
  cleanup()

  // given, in a further run, the UI language ru and the new title «Привет и пока»
  setViewport(1280)
  await i18next.changeLanguage('ru')
  backend({ [`PATCH ${LESSONS}/l1`]: renamedTo('Привет и пока') })
  open()
  await screen.findByRole('list', { name: ru.parts.listLabel })
  fireEvent.click(
    await screen.findByRole('button', {
      name: `${ru.lessons.rename.action}: Greetings`,
    }),
  )
  const dialog = await screen.findByRole('dialog', {
    name: ru.lessons.rename.title,
  })
  fireEvent.change(
    within(dialog).getByLabelText(ru.lessons.create.titleLabel),
    { target: { value: 'Привет и пока' } },
  )
  fireEvent.click(
    within(dialog).getByRole('button', { name: ru.lessons.rename.submit }),
  )

  // then the status reads in Russian
  expect(
    await screen.findByText('Урок переименован: «Привет и пока».'),
  ).toBeTruthy()
})

test('[web-content-structure/R20-S17] Cancel and Escape close the rename dialog without a change', async () => {
  // given the rename dialog opened from the head with the title edited
  backend()
  open()
  await settled()
  const rename = renameButton()

  for (const close of ['cancel', 'escape']) {
    fireEvent.click(rename)
    await screen.findByRole('dialog', { name: en.lessons.rename.title })
    typeRename('Hello and goodbye')

    // when the teacher presses Cancel, and in a second run Escape
    if (close === 'cancel') {
      pressRename(en.lessons.create.cancel)
    } else {
      fireEvent(renameDialog(), new Event('cancel', { cancelable: true }))
    }

    // then the dialog closes, the h1 and the tree keep the old title, and focus is on "Rename"
    await renameClosed()
    expect(heading().textContent, close).toBe('Greetings')
    expect(within(tree()).getByRole('link', { name: 'Greetings' })).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(rename))
  }
  // and no request was sent
  expect(calls('PATCH', `${LESSONS}/l1`)).toHaveLength(0)
})

test('[web-content-structure/R20-S18] A rename to the unchanged title is sent as any rename', async () => {
  // given the rename dialog holding "Greetings" unchanged, answered with "Greetings"
  backend({ [`PATCH ${LESSONS}/l1`]: renamedTo('Greetings') })
  open()
  await settled()
  fireEvent.click(renameButton())
  await screen.findByRole('dialog', { name: en.lessons.rename.title })

  // when the teacher presses "Rename"
  pressRename(en.lessons.rename.submit)
  await renameClosed()

  // then the request carries "Greetings", the title stays, the status shows, focus on "Rename"
  const [[, init]] = calls('PATCH', `${LESSONS}/l1`)
  expect(JSON.parse(init!.body as string)).toEqual({ title: 'Greetings' })
  expect(heading().textContent).toBe('Greetings')
  expect(
    screen
      .getByText('Lesson renamed to “Greetings”.')
      .closest('[role="status"]'),
  ).toBeTruthy()
  await waitFor(() => expect(document.activeElement).toBe(renameButton()))
})

test('[web-content-structure/R20-S19] Rename errors stay in the dialog', async () => {
  const runs: { name: string; answer: () => Response; message: string }[] = [
    ...['REQUIRED', 'TOO_LONG', 'INVALID_FORMAT'].map((code) => ({
      name: code,
      answer: () =>
        problem(400, 'VALIDATION_FAILED', [{ field: 'title', code }]),
      message: en.fieldErrors[code as keyof typeof en.fieldErrors],
    })),
    {
      name: '500',
      answer: () => problem(500, 'INTERNAL_ERROR'),
      message: en.errors.INTERNAL_ERROR,
    },
  ]
  for (const run of runs) {
    // given the rename request answered with the run's failure
    backend({ [`PATCH ${LESSONS}/l1`]: run.answer })
    open()
    await settled()
    fireEvent.click(renameButton())
    await screen.findByRole('dialog', { name: en.lessons.rename.title })
    typeRename('Hello and goodbye')

    // when the teacher presses "Rename" in the dialog
    pressRename(en.lessons.rename.submit)

    // then the message shows: under Title for a field code, else as a banner
    const message = await within(renameDialog()).findByText(run.message)
    if (run.name === '500') {
      expect(within(renameDialog()).getByRole('alert').textContent).toBe(
        run.message,
      )
      expect(renameDialog().querySelector('[aria-invalid="true"]')).toBeNull()
    } else {
      expect(renameField().getAttribute('aria-invalid'), run.name).toBe('true')
      expect(renameField().getAttribute('aria-describedby')).toContain(
        message.id,
      )
      await waitFor(() => expect(document.activeElement).toBe(renameField()))
    }
    // and the dialog stays open with the entered title; the h1 and the tree keep the old one
    expect(renameField().value, run.name).toBe('Hello and goodbye')
    expect(heading().textContent).toBe('Greetings')
    expect(within(tree()).getByRole('link', { name: 'Greetings' })).toBeTruthy()
    expect(calls('PATCH', `${LESSONS}/l1`)).toHaveLength(1)
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R20-S20] The rename dialog is locked while the request runs', async () => {
  // given the rename request held
  const rename = held(renamedTo('Hello and goodbye'))
  backend({ [`PATCH ${LESSONS}/l1`]: rename.route })
  open()
  await settled()
  fireEvent.click(renameButton())
  await screen.findByRole('dialog', { name: en.lessons.rename.title })
  typeRename('Hello and goodbye')

  // when the teacher presses "Rename" in the dialog, and presses it again
  pressRename(en.lessons.rename.submit)
  const submit = await within(renameDialog()).findByRole<HTMLButtonElement>(
    'button',
    { name: en.lessons.rename.submitting },
  )
  fireEvent.click(submit)

  // then one request, the submit disabled, "Renaming…" and busy
  expect(calls('PATCH', `${LESSONS}/l1`)).toHaveLength(1)
  expect(submit.disabled).toBe(true)
  expect(submit.getAttribute('aria-busy')).toBe('true')
  // and Cancel, the close control and Escape do nothing
  const cancel = within(renameDialog()).getByRole<HTMLButtonElement>('button', {
    name: en.lessons.create.cancel,
  })
  const close = within(renameDialog()).getByRole<HTMLButtonElement>('button', {
    name: en.ui.closeDialog,
  })
  expect(cancel.disabled).toBe(true)
  expect(close.disabled).toBe(true)
  fireEvent.click(cancel)
  fireEvent.click(close)
  fireEvent(renameDialog(), new Event('cancel', { cancelable: true }))
  expect(renameDialog()).toBeTruthy()
  rename.release()
  await renameClosed()
  expect(calls('PATCH', `${LESSONS}/l1`)).toHaveLength(1)
})

test('[web-content-structure/R20-S21] A rename answered 404 shows the lesson not-found state', async () => {
  // given the backend answers the rename with 404
  backend({ [`PATCH ${LESSONS}/l1`]: () => problem(404) })
  open()
  await settled()
  fireEvent.click(renameButton())
  await screen.findByRole('dialog', { name: en.lessons.rename.title })
  typeRename('Hello and goodbye')

  // when the teacher presses "Rename" in the dialog
  pressRename(en.lessons.rename.submit)

  // then the dialog closes and the not-found state shows, with no "Rename" and no tree
  await renameClosed()
  expect(await screen.findByText(en.parts.lessonNotFound)).toBeTruthy()
  expect(screen.queryByRole('button', { name: /^Rename/ })).toBeNull()
  expect(screen.queryByRole('navigation', { name: en.tree.label })).toBeNull()
  // and focus is on its h1
  await waitFor(() => expect(document.activeElement).toBe(heading()))
})

test('[web-content-structure/R20-S22] The session ends during a create or rename', async () => {
  for (const run of ['create', 'rename']) {
    // given a logged-in teacher on the lesson page whose create, then rename, answers 401
    let sessionEnded = false
    const ended = () => {
      sessionEnded = true
      return problem(401, 'UNAUTHENTICATED')
    }
    backend({
      'GET me': () =>
        sessionEnded ? problem(401, 'UNAUTHENTICATED') : json(teacher),
      [`POST ${LESSONS}`]: ended,
      [`PATCH ${LESSONS}/l1`]: ended,
    })
    open()
    await settled()

    // when the create request from the tree, or the rename request from the head, answers 401
    if (run === 'create') {
      fireEvent.click(addLessonIn(tree()))
      await screen.findByRole('dialog', { name: en.lessons.create.title })
      type('Past simple')
      press(en.lessons.create.submit)
    } else {
      fireEvent.click(renameButton())
      await screen.findByRole('dialog', { name: en.lessons.rename.title })
      typeRename('Hello and goodbye')
      pressRename(en.lessons.rename.submit)
    }

    // then the session-ended flow runs and the login page is shown
    expect(await screen.findByText(en.login.sessionEnded), run).toBeTruthy()
    expect(screen.getByRole('heading', { name: en.login.title })).toBeTruthy()
    expect(seen.pathname).toBe('/login')
    cleanup()
  }
})

test('[web-content-structure/R20-S23] A rename keeps the selected item and the marker', async () => {
  // given ?item=d2 selected, the editor pane showing it and the marker on "Dialogues"
  backend({ [`PATCH ${LESSONS}/l1`]: renamedTo('Hello and goodbye') })
  open(`${lessonPath}?item=d2`)
  await settled()
  const editor = () =>
    screen.getByRole('region', { name: en.items.editor.label })
  await within(editor()).findAllByText('On the phone')
  const marked = () =>
    within(tree())
      .queryAllByRole('link', { current: true })
      .map((link) => link.textContent)
  await waitFor(() => expect(marked()).toEqual(['Dialogues']))

  // when the teacher renames the lesson
  await renameTo('Hello and goodbye')
  expect(heading().textContent).toBe('Hello and goodbye')

  // then ?item=d2 stays, the editor still shows the item and the marker stays on "Dialogues"
  expect(seen.search).toBe('?item=d2')
  expect(within(editor()).getAllByText('On the phone').length).toBeGreaterThan(
    0,
  )
  expect(marked()).toEqual(['Dialogues'])
})

test('[web-content-structure/R20-S25] The buttons read in Russian and fit with a long title', async () => {
  // given the UI language ru and a lesson with a 200-letter Cyrillic title (the fit and the
  // 360 run are in the e2e test)
  const long = 'Я'.repeat(200)
  await i18next.changeLanguage('ru')
  backend({
    [`GET ${LESSONS}`]: () => json([row('l1', long, 1)]),
  })
  open()
  await screen.findByRole('list', { name: ru.parts.listLabel })

  // when the page is shown
  const ruTree = screen.getByRole('navigation', { name: ru.tree.label })
  const add = await within(ruTree).findByRole('button', {
    name: ru.lessons.add,
  })
  const rename = screen.getByRole('button', {
    name: `${ru.lessons.rename.action}: ${long}`,
  })

  // then the tree's button reads «Добавить урок» and the head's «Переименовать»
  expect(add.textContent).toBe('Добавить урок')
  expect(rename.textContent).toBe('Переименовать')

  // and the create dialog reads «Новый урок», «Название», «Отмена», «Создать урок»
  fireEvent.click(add)
  const create = await screen.findByRole('dialog', { name: 'Новый урок' })
  expect(within(create).getByLabelText('Название')).toBeTruthy()
  expect(
    within(create)
      .getAllByRole('button')
      .map((button) => button.textContent)
      .filter(Boolean),
  ).toEqual(['Отмена', 'Создать урок'])
  fireEvent.click(within(create).getByRole('button', { name: 'Отмена' }))
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Новый урок' })).toBeNull(),
  )

  // and the rename dialog reads «Переименовать урок» with «Отмена» and «Переименовать»
  fireEvent.click(rename)
  const dialog = await screen.findByRole('dialog', {
    name: 'Переименовать урок',
  })
  expect(
    within(dialog).getByLabelText<HTMLInputElement>('Название').value,
  ).toBe(long)
  expect(
    within(dialog)
      .getAllByRole('button')
      .map((button) => button.textContent)
      .filter(Boolean),
  ).toEqual(['Отмена', 'Переименовать'])
})

test('[web-content-structure/R20-S27] Focus goes to the h1 when "Rename" leaves the page under its dialog', async () => {
  for (const end of ['cancel', 'save']) {
    // given "Greetings" at 1024 CSS px with ?item=d2 and the rename dialog opened from the head
    viewport = 1024
    backend({ [`PATCH ${LESSONS}/l1`]: renamedTo('Hello and goodbye') })
    open(`${lessonPath}?item=d2`)
    await settled()
    fireEvent.click(renameButton())
    await screen.findByRole('dialog', { name: en.lessons.rename.title })

    // when the window narrows to 900 CSS px while the dialog is open (the phone editor view)
    setViewport(900)
    await screen.findByRole('button', { name: 'Back: Greetings' })
    expect(screen.queryByRole('button', { name: /^Rename: / })).toBeNull()
    expect(renameDialog()).toBeTruthy()
    // the hidden status region is in the page and empty under the dialog
    expect(pageStatus().map((region) => region.textContent)).toEqual([''])
    if (end === 'cancel') {
      pressRename(en.lessons.create.cancel)
    } else {
      typeRename('Hello and goodbye')
      pressRename(en.lessons.rename.submit)
    }
    await renameClosed()

    // then focus is on the lesson's h1 in the title bar
    await waitFor(() => expect(document.activeElement, end).toBe(heading()))
    // and after the save the h1 reads the new title and ?item=d2 stays
    expect(heading().textContent).toBe(
      end === 'save' ? 'Hello and goodbye' : 'Greetings',
    )
    expect(seen.search).toBe('?item=d2')
    cleanup()
  }
})

test('[web-content-structure/R20-S27] A rename saved in the phone editor view is announced in the hidden region only', async () => {
  for (const [language, run] of [
    ['en', 'narrowed, then saved'],
    ['en', 'held, then narrowed'],
    ['ru', 'held, then narrowed'],
  ] as const) {
    // given "Greetings" at 1024 CSS px with ?item=d2 and the rename dialog
    await i18next.changeLanguage(language)
    const strings = language === 'en' ? en : ru
    const announced =
      language === 'en'
        ? 'Lesson renamed to “Hello and goodbye”.'
        : 'Урок переименован: «Hello and goodbye».'
    viewport = 1024
    const answer = held(renamedTo('Hello and goodbye'))
    backend({ [`PATCH ${LESSONS}/l1`]: answer.route })
    open(`${lessonPath}?item=d2`)
    await screen.findByRole('list', { name: strings.parts.listLabel })
    fireEvent.click(
      screen.getByRole('button', {
        name: `${strings.lessons.rename.action}: Greetings`,
      }),
    )
    const dialog = await screen.findByRole('dialog', {
      name: strings.lessons.rename.title,
    })
    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: 'Hello and goodbye' },
    })
    const submit = within(dialog).getByRole('button', {
      name: strings.lessons.rename.submit,
    })

    // when the window narrows to 900 CSS px (before the press, or while the PATCH is held)
    // and the PATCH answers 200
    if (run === 'held, then narrowed') fireEvent.click(submit)
    setViewport(900)
    if (run === 'narrowed, then saved') fireEvent.click(submit)
    // the editor view has one status region, the hidden one, and it is empty
    expect(pageStatus(), run).toHaveLength(1)
    const [hidden] = pageStatus()
    expect(hidden.textContent, run).toBe('')
    await answer.release()

    // then the hidden region announces the rename, and no visible line shows it
    await waitFor(() => expect(statusTexts(), run).toEqual([announced]))
    expect(screen.getByText(announced), run).toBe(hidden)
    // and the outline, shown by the back button, has no visible status line either
    fireEvent.click(
      screen.getByRole('button', {
        name: `${language === 'en' ? 'Back' : 'Назад'}: Hello and goodbye`,
      }),
    )
    await screen.findByRole('list', { name: strings.parts.listLabel })
    expect(screen.getAllByText(announced), run).toEqual([hidden])
    cleanup()
  }
})

// A theory entry with no starting payload: picking it opens a draft (R15-S1).
const draftTypes: readonly AnyItemTypeEntry[] = [
  theoryEntry,
  {
    ...theoryEntry,
    code: 'stub-draft',
    initialPayload: () => null,
    draftPayload: () => ({ text: '' }),
  } as AnyItemTypeEntry,
]

test('[web-content-structure/R20-S31] A choice from 64rem keeps the titles of the history entry', async () => {
  const written = {
    title: 'Hello and goodbye',
    courseTitle: 'English B1',
    userId: teacher.id,
  }
  for (const run of ['row', 'create', 'draft']) {
    // given the lesson opened with its link state, at 80rem and wider, and renamed
    viewport = 1280
    backend({
      [`PATCH ${LESSONS}/l1`]: renamedTo('Hello and goodbye'),
      [`POST ${PARTS}/p1/items`]: () => json(theory('new', 'N', 3), 201),
    })
    open(lessonPath, draftTypes)
    await settled()
    await renameTo('Hello and goodbye')
    await waitFor(() => expect(seen.state).toMatchObject(written))

    // when the teacher chooses a row, creates an item or opens a draft
    if (run === 'row') {
      fireEvent.click(await screen.findByRole('button', { name: /Hello$/ }))
    } else {
      fireEvent.click(screen.getAllByRole('button', { name: en.items.add })[0])
      const entries = within(
        screen.getByRole('list', { name: en.items.picker.label }),
      ).getAllByRole('button')
      fireEvent.click(entries[run === 'create' ? 0 : 1])
    }
    const id = { row: 'v1', create: 'new', draft: 'new' }[run]!
    await waitFor(() => expect(seen.search, run).toBe(`?item=${id}`))

    // then the entry is replaced and keeps the titles and the user id, with no marker
    expect(seen.action, run).toBe('REPLACE')
    expect(seen.state, run).toMatchObject(written)
    expect(seen.state, run).not.toHaveProperty('itemEntry')
    const entry = { path: `${seen.pathname}${seen.search}`, state: seen.state }
    cleanup()

    // and a reload with the lessons request held shows the new title
    backend({ [`GET ${LESSONS}`]: held(() => json(lessonList)).route })
    open(entry.path, draftTypes, entry.state)
    await screen.findByRole('heading', { level: 1 })
    expect(heading().textContent, run).toBe('Hello and goodbye')
    cleanup()
  }

  // given, in a further run, an item tapped at 360 CSS px, so the entry carries the marker
  viewport = 360
  backend()
  open()
  await settled()
  fireEvent.click(await screen.findByRole('button', { name: /Hello$/ }))
  await waitFor(() => expect(seen.search).toBe('?item=v1'))
  expect(seen.state).toMatchObject({ itemEntry: true })
  const tapped = { ...(seen.state as Record<string, unknown>) }
  delete tapped.itemEntry

  // when the window widens to 1100 and another row is chosen
  setViewport(1100)
  fireEvent.click(await screen.findByRole('button', { name: /Goodbye$/ }))
  await waitFor(() => expect(seen.search).toBe('?item=v2'))

  // then the marker goes and the rest of the state stays
  expect(seen.action).toBe('REPLACE')
  expect(seen.state).toEqual(tapped)
})

test('[web-content-structure/R20-S26] Focus goes to the h1 when the width drops below 64rem under the create dialog', async () => {
  for (const end of ['create', 'cancel']) {
    // given "Greetings" with no item selected and the create dialog opened from the drawer
    viewport = 1280
    backend()
    open()
    await settled()
    await createFromDrawer()

    // when the window narrows to 900 CSS px while the dialog is open
    setViewport(900)
    expect(screen.queryByRole('button', { name: en.tree.show })).toBeNull()
    expect(screen.queryByRole('button', { name: en.lessons.add })).toBeNull()
    expect(createDialog()).toBeTruthy()
    await finish(end)

    // then focus is on the lesson's h1 "Greetings"
    await waitFor(() => expect(document.activeElement, end).toBe(heading()))
    expect(heading().textContent).toBe('Greetings')
    expect(seen.pathname).toBe(lessonPath)
    pageAnnounced(end)
    cleanup()
  }
})

test('[web-content-structure/R20-S28] Focus never falls to the body when the in-place "Add lesson" is gone', async () => {
  for (const width of [1024, 900]) {
    for (const end of ['create', 'cancel']) {
      // given the create dialog opened from the in-place tree's "Add lesson" at 1280
      viewport = 1280
      backend()
      open()
      await settled()
      fireEvent.click(addLessonIn(tree()))
      await screen.findByRole('dialog', { name: en.lessons.create.title })

      // when the window narrows while the dialog is open
      setViewport(width)
      expect(createDialog()).toBeTruthy()
      await finish(end)

      // then focus is on "Show lessons" at 1024 and on the h1 at 900
      await waitFor(() =>
        expect(document.activeElement, `${width} ${end}`).toBe(
          width === 1024 ? showLessons() : heading(),
        ),
      )
      expect(heading().textContent).toBe('Greetings')
      pageAnnounced(end)
      cleanup()
    }
  }
})

test('[web-content-structure/R20-S29] A lesson created during a held retry stays in the tree', async () => {
  // given the parts failed and the lessons loaded, then "Try again" with its lessons held
  let partsFail = true
  let lessonsCalls = 0
  const older = held(() => json(lessonList))
  backend({
    [`GET ${PARTS}`]: () =>
      partsFail ? problem(500, 'INTERNAL_ERROR') : json(partList),
    [`GET ${LESSONS}`]: () =>
      ++lessonsCalls === 1 ? json(lessonList) : older.route({}),
  })
  open()
  const retry = await waitFor(() =>
    within(screen.getByRole('main')).getByRole('button', {
      name: en.ui.tryAgain,
    }),
  )
  expect(addLessonIn(tree())).toBeTruthy()
  expect(
    screen.queryByRole('button', { name: /^Rename: Greetings$/ }),
  ).toBeNull()
  partsFail = false
  fireEvent.click(retry)
  await waitFor(() => expect(lessonsCalls).toBe(2))

  // when the teacher creates "Past simple" from the tree, answered at position 3
  fireEvent.click(addLessonIn(tree()))
  await screen.findByRole('dialog', { name: en.lessons.create.title })
  type('Past simple')
  press(en.lessons.create.submit)
  await closed()
  expect(lessonRows(tree())).toEqual([
    'Greetings',
    'At the market',
    'Past simple',
  ])

  // and then the held lessons request answers without it
  older.release()

  // then the tree still lists "Past simple" last
  await settled()
  expect(lessonRows(tree())).toEqual([
    'Greetings',
    'At the market',
    'Past simple',
  ])
  // and once the retry has loaded the parts, the outline shows them
  expect(
    within(screen.getByRole('list', { name: en.parts.listLabel }))
      .getAllByRole('heading', { level: 2 })
      .map((head) => head.textContent),
  ).toEqual(['Vocabulary', 'Dialogues'])
  // and "Rename" fills its kept row (its geometry is in `e2e/lessonMarks.spec.ts`, R20-S14)
  expect(renameButton().textContent).toBe(en.lessons.rename.action)
})

test('[web-content-structure/R21-S8] A rename keeps the line and a lesson added from the tree shows zeros', async () => {
  // given "Greetings" with 2 parts and 3 items, as its parts and items agree
  const counted = [
    { ...lessonList[0], partCount: 2, itemCount: 3 },
    lessonList[1],
  ]
  const numbers = row('l3', 'Numbers', 3)
  const agreeing: Record<string, Route> = {
    [`GET ${LESSONS}`]: () => json(counted),
    [`GET ${PARTS}/p2/items`]: () => json([itemsOf.p2[0]]),
    [`POST ${LESSONS}`]: () => json(numbers, 201),
    [`PATCH ${LESSONS}/l1`]: renamedTo('Hello and goodbye'),
  }
  const line = (title: string) =>
    within(tree())
      .getByRole('link', { name: title })
      .closest('li')!
      .querySelector(':scope > p')?.textContent
  async function addNumbers() {
    fireEvent.click(addLessonIn(tree()))
    await screen.findByRole('dialog', { name: en.lessons.create.title })
    type('Numbers')
    press(en.lessons.create.submit)
    await closed()
  }
  backend(agreeing)
  open()
  await settled()
  expect(line('Greetings')).toBe('2\u00a0parts, 3\u00a0items')

  // when the teacher renames it from the head and then adds "Numbers" from the tree
  fireEvent.click(renameButton())
  await screen.findByRole('dialog', { name: en.lessons.rename.title })
  typeRename('Hello and goodbye')
  pressRename(en.lessons.rename.submit)
  await renameClosed()
  await addNumbers()

  // then the renamed row keeps its line and the new row shows zeros
  expect(line('Hello and goodbye')).toBe('2\u00a0parts, 3\u00a0items')
  expect(line('Numbers')).toBe('0\u00a0parts, 0\u00a0items')
  cleanup()

  // and, in a second run, the parts failed and "Try again" holds an older lessons answer
  let partsFail = true
  let lessonsCalls = 0
  const older = held(() => json(counted))
  backend({
    ...agreeing,
    [`GET ${PARTS}`]: () =>
      partsFail ? problem(500, 'INTERNAL_ERROR') : json(partList),
    [`GET ${LESSONS}`]: () =>
      ++lessonsCalls === 1 ? json(counted) : older.route({}),
  })
  open()
  const retry = await waitFor(() =>
    within(screen.getByRole('main')).getByRole('button', {
      name: en.ui.tryAgain,
    }),
  )
  partsFail = false
  fireEvent.click(retry)
  await waitFor(() => expect(lessonsCalls).toBe(2))
  await addNumbers()

  // when the held lessons request answers without "Numbers"
  older.release()
  await settled()

  // then the row is still there with its zeros
  expect(line('Numbers')).toBe('0\u00a0parts, 0\u00a0items')
})

// Lets a released answer run through the page before a check that nothing changed.
async function drained() {
  for (let tick = 0; tick < 5; tick++) {
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
  }
}

test('A create or rename answered after a parts reload found the lesson gone changes nothing', async () => {
  for (const action of ['create', 'rename']) {
    // given the items of "Vocabulary" answering 404, so the parts list is requested again and
    // that request is held
    let partsCalls = 0
    const reload = held(() => problem(404))
    const sent = held(() =>
      action === 'create'
        ? json(pastSimple, 201)
        : json(row('l1', 'Hello and goodbye', 1)),
    )
    backend({
      [`GET ${PARTS}`]: () =>
        ++partsCalls === 1 ? json(partList) : reload.route({}),
      [`GET ${PARTS}/p1/items`]: () => problem(404),
      [`POST ${LESSONS}`]: sent.route,
      [`PATCH ${LESSONS}/l1`]: sent.route,
    })
    open()
    await screen.findByRole('list', { name: en.parts.listLabel })
    await waitFor(() => expect(partsCalls, action).toBe(2))
    // and the create, or in a second run the rename, sent with its answer held
    if (action === 'create') {
      fireEvent.click(addLessonIn(tree()))
      await screen.findByRole('dialog', { name: en.lessons.create.title })
      type('Past simple')
      press(en.lessons.create.submit)
    } else {
      fireEvent.click(renameButton())
      await screen.findByRole('dialog', { name: en.lessons.rename.title })
      typeRename('Hello and goodbye')
      pressRename(en.lessons.rename.submit)
    }
    const statusesBefore = statusTexts()

    // when the reload answers 404, so the not-found state closes the dialog
    reload.release()
    await screen.findByText(en.parts.lessonNotFound)
    await waitFor(() => expect(document.activeElement).toBe(heading()))
    // and the teacher moves on to "Go to the course" before the held request answers
    const toCourse = screen.getByRole('link', { name: en.parts.toCourse })
    act(() => toCourse.focus())
    sent.release()
    await drained()

    // then focus stays on the link, and no status is written or shown
    expect(document.activeElement, action).toBe(toCourse)
    expect(statusTexts(), action).toEqual(statusesBefore)
    expect(
      screen.queryByText(/Lesson “Past simple” added\.|Lesson renamed to/),
      action,
    ).toBeNull()
    // and the history entry keeps the old title
    expect(seen.state, action).toMatchObject({ title: 'Greetings' })
    cleanup()
    fetchMock.mockReset()
  }
})

test('The lesson rename status shows while the parts list alert is shown', async () => {
  // given the items of "Vocabulary" answering 404 and the parts list then failing, so the list
  // alert with "Try again" is shown
  let partsCalls = 0
  backend({
    [`GET ${PARTS}`]: () =>
      ++partsCalls === 1 ? json(partList) : problem(500, 'INTERNAL_ERROR'),
    [`GET ${PARTS}/p1/items`]: () => problem(404),
    [`PATCH ${LESSONS}/l1`]: renamedTo('Hello and goodbye'),
  })
  open()
  const alert = await waitFor(() => {
    const found = within(screen.getByRole('main'))
      .getAllByRole('alert')
      .find((element) => element.textContent?.includes(en.parts.loadFailed))
    expect(found).toBeTruthy()
    return found!
  })

  // when the teacher renames the lesson to "Hello and goodbye"
  await renameTo('Hello and goodbye')

  // then the status is shown with role="status" above the alert, which stays
  const status = screen.getByText('Lesson renamed to “Hello and goodbye”.')
  expect(status.closest('[role="status"]')).toBeTruthy()
  expect(
    status.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(alert.isConnected).toBe(true)
})

test('A second rename with the same resulting title shows its status anew', async () => {
  // given the lesson renamed to "Greetings" once, with its status shown
  backend({ [`PATCH ${LESSONS}/l1`]: renamedTo('Greetings') })
  open()
  await settled()
  await renameTo('Greetings')
  const first = screen.getByText('Lesson renamed to “Greetings”.')

  // when the teacher presses "Rename" again
  fireEvent.click(renameButton())
  await screen.findByRole('dialog', { name: en.lessons.rename.title })

  // then the earlier status is gone while the dialog is open
  expect(first.isConnected).toBe(false)
  expect(screen.queryByText('Lesson renamed to “Greetings”.')).toBeNull()

  // and after the second rename a new status node reads the same text
  pressRename(en.lessons.rename.submit)
  await renameClosed()
  const second = screen.getByText('Lesson renamed to “Greetings”.')
  expect(second).not.toBe(first)
  expect(second.closest('[role="status"]')).toBeTruthy()
  expect(calls('PATCH', `${LESSONS}/l1`)).toHaveLength(2)
})

test('[web-auth/R2-S10] A refused item move by the same role shows one alert and reloads the list', async () => {
  // given the editor of "Hello", its move answered 403 FORBIDDEN for a user still a teacher
  const items = `${PARTS}/p1/items`
  backend({
    [`PATCH ${items}/v1/position`]: () => problem(403, 'FORBIDDEN'),
  })
  open(`${lessonPath}?item=v1`)
  const editor = await screen.findByRole('region', {
    name: en.items.editor.label,
  })
  const down = await within(editor).findByRole<HTMLButtonElement>('button', {
    name: /^Down: /,
  })
  down.focus()

  // when
  fireEvent.click(down)

  // then
  await waitFor(() => expect(calls('GET', items)).toHaveLength(2))
  await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(1))
  expect(calls('GET', 'me')).toHaveLength(2)
  await waitFor(() => expect(document.activeElement).toBe(down))
  expect(down.disabled).toBe(false)
  expect(screen.getAllByRole('alert')).toHaveLength(1)
})

test('[web-auth/R2-S14] A role switch drops an unsaved draft without a question', async () => {
  // given unsaved changes, and the session has meanwhile become a student's
  let user: unknown = teacher
  backend({
    'GET me': () => json(user),
    [`PATCH ${PARTS}/p1/items/v1`]: () => problem(403, 'FORBIDDEN'),
    'GET student/courses': () => json([]),
  })
  open(`${lessonPath}?item=v1`)
  const text = await screen.findByRole<HTMLTextAreaElement>('textbox', {
    name: en.items.theory.textLabel,
  })
  fireEvent.change(text, { target: { value: 'Unsaved words' } })
  user = { ...teacher, id: '2', name: 'Sam Student', role: 'STUDENT' }

  // when
  fireEvent.click(screen.getByRole('button', { name: en.items.editor.save }))

  // then the student cabinet, with no "Discard changes?" and no draft left
  await waitFor(() => expect(seen.pathname).toBe('/student'))
  await waitFor(() => expect(document.activeElement).toBe(heading()))
  expect(heading().textContent).toBe(en.cabinet.student)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(screen.queryByDisplayValue('Unsaved words')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-client/R36-S32] A replace of the lesson page entry keeps the failed Log out banner', async () => {
  for (const heldRequest of [false, true]) {
    // given: the Log out fails, at once or after the replaces
    const logout = held(() => problem(500, 'INTERNAL_ERROR'))
    backend({
      'POST auth/logout': heldRequest
        ? logout.route
        : () => problem(500, 'INTERNAL_ERROR'),
      [`PATCH ${LESSONS}/l1`]: renamedTo('Hello again'),
    })
    open()
    await settled()
    const title = heading()
    fireEvent.click(screen.getByRole('button', { name: en.header.profile }))
    fireEvent.click(screen.getByRole('menuitem', { name: en.header.logout }))
    if (!heldRequest) await screen.findByText(en.header.logoutError)

    // when an item is selected and the lesson is renamed
    const rows = await screen.findByRole('list', {
      name: 'Items in “Vocabulary”',
    })
    fireEvent.click(within(rows).getAllByRole('button')[0])
    await waitFor(() => expect(seen.search).toBe('?item=v1'))
    fireEvent.click(renameButton())
    typeRename('Hello again')
    pressRename(en.lessons.rename.submit)
    await renameClosed()
    await waitFor(() =>
      expect(seen.state).toMatchObject({ title: 'Hello again' }),
    )
    if (heldRequest) await logout.release()

    // then the banner is shown under the same h1
    const alert = await screen.findByText(en.header.logoutError)
    expect(heading()).toBe(title)
    expect(
      title.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    cleanup()
    fetchMock.mockReset()
  }
})

// The page's `beforeunload` answer: true while it asks the browser for its prompt.
function unloadAsks() {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

test('[web-content-structure/R9-S43] The not-found state closes an open item dialog', async () => {
  for (const run of ['delete', 'discard', 'late 204', 'late 404']) {
    // given "Greetings" with an item selected, the list alert left by the delete of the
    // empty part "Quiz", "Try again" pressed and the parts request held
    const retried = held(() => problem(404))
    const deleted = held(() =>
      run === 'late 404' ? problem(404) : new Response(null, { status: 204 }),
    )
    fetchMock.mockClear()
    let lists = 0
    backend({
      [`GET ${PARTS}`]: () => {
        lists++
        if (lists === 1) return json([...partList, row('p3', 'Quiz', 3)])
        return lists === 2 ? problem(500, 'INTERNAL_ERROR') : retried.route({})
      },
      [`DELETE ${PARTS}/p3`]: () => new Response(null, { status: 204 }),
      [`GET ${PARTS}/p3/delete-impact`]: () => json({ affectedStudents: 0 }),
      [`GET ${PARTS}/p1/items/v1/delete-impact`]: () =>
        json({ affectedStudents: 0 }),
      [`DELETE ${PARTS}/p1/items/v1`]: deleted.route,
    })
    open(`${lessonPath}?item=v1`)
    await settled()
    fireEvent.click(await screen.findByRole('button', { name: 'Delete: Quiz' }))
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: en.parts.delete.confirm,
      }),
    )
    await screen.findByText(en.parts.loadFailed)
    fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
    expect(lists).toBe(3)

    // and the item delete dialog open (in the second run the "Discard changes?" one)
    if (run === 'discard') {
      fireEvent.change(
        screen.getByRole('textbox', { name: en.items.theory.textLabel }),
        { target: { value: 'typed' } },
      )
      expect(unloadAsks()).toBe(true)
      fireEvent.click(
        within(
          screen.getByRole('list', { name: 'Items in “Vocabulary”' }),
        ).getAllByRole('button')[1],
      )
      await screen.findByRole('dialog', { name: en.items.discard.title })
    } else {
      fireEvent.click(
        screen.getByRole('button', {
          name: `${en.items.delete.action}: Theory`,
        }),
      )
      if (run !== 'delete') {
        fireEvent.click(
          within(screen.getByRole('dialog')).getByRole('button', {
            name: en.items.delete.confirm,
          }),
        )
        expect(calls('DELETE', `${PARTS}/p1/items/v1`)).toHaveLength(1)
      }
      expect(screen.getByRole('dialog')).toBeTruthy()
    }

    // when the held parts request answers 404
    await retried.release()

    // then the dialog closes, the not-found state shows and its h1 has focus
    await screen.findByText(en.parts.lessonNotFound)
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(heading()))

    if (run === 'delete') {
      expect(calls('DELETE', `${PARTS}/p1/items/v1`)).toHaveLength(0)
    }
    if (run === 'discard') {
      // and a reload raises no prompt and a rail link leaves with no dialog
      expect(calls('DELETE', `${PARTS}/p1/items/v1`)).toHaveLength(0)
      expect(unloadAsks()).toBe(false)
      fireEvent.click(
        within(
          screen.getByRole('navigation', { name: en.rail.label }),
        ).getByRole('link', { name: en.rail.courses }),
      )
      expect(screen.queryByRole('dialog')).toBeNull()
      await waitFor(() => expect(seen.pathname).toBe('/teacher'))
    }
    if (run.startsWith('late')) {
      // and the answer of the delete changes nothing
      const requests = fetchMock.mock.calls.length
      await deleted.release()
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
      expect(screen.queryByText(en.items.deleted)).toBeNull()
      expect(seen.search).toBe('?item=v1')
      expect(fetchMock.mock.calls.length).toBe(requests)
      expect(document.activeElement).toBe(heading())
    }
    cleanup()
  }
})

const lateRuns = [
  'create 201',
  'create 201 below 64rem',
  'first Save 201',
  'Save 200',
  'Save 409',
  'create 404',
  'item move 200',
  'item move 404',
  'item move 200 with its list held',
  'part delete 204',
  'part delete 404',
  'part rename 200',
  'part rename 404',
  'part move 200',
  'part move 404',
  'part create 201',
] as const

test.each(lateRuns)(
  '[web-content-structure/R9-S44] Item and part answers that arrive after the not-found state change nothing: %s',
  async (run) => {
    // given "Greetings" with B selected, the list alert left by the delete of the empty part
    // "Quiz", "Try again" pressed and the parts request held
    if (run === 'create 201 below 64rem') viewport = 360
    const retried = held(() => problem(404))
    const answers = () => {
      if (run.endsWith('404')) return problem(404)
      if (run === 'Save 409') return problem(409, 'VERSION_CONFLICT')
      if (run === 'part delete 204') return new Response(null, { status: 204 })
      if (run.startsWith('create') || run === 'first Save 201') {
        return json(theory('n', 'New', 3), 201)
      }
      if (run === 'part create 201') return json(row('p4', 'Numbers', 3), 201)
      if (run.startsWith('part')) return json(row('p1', 'Words', 2))
      return json({ ...theory('v2', 'Goodbye'), version: 2 })
    }
    const late = held(answers)
    const heldList = run === 'item move 200 with its list held'
    const list = held(() => json(itemsOf.p1))
    let lists = 0
    let itemLists = 0
    backend({
      [`GET ${PARTS}`]: () => {
        lists++
        if (lists === 1) return json([...partList, row('p3', 'Quiz', 3)])
        return lists === 2 ? problem(500, 'INTERNAL_ERROR') : retried.route({})
      },
      [`DELETE ${PARTS}/p3`]: () => new Response(null, { status: 204 }),
      [`GET ${PARTS}/p3/delete-impact`]: () => json({ affectedStudents: 0 }),
      [`GET ${PARTS}/p1/delete-impact`]: () => json({ affectedStudents: 0 }),
      ...(heldList
        ? {
            [`GET ${PARTS}/p1/items`]: (init: RequestInit) =>
              ++itemLists === 1 ? json(itemsOf.p1) : list.route(init),
          }
        : {}),
      [`POST ${PARTS}/p1/items`]: late.route,
      [`PATCH ${PARTS}/p1/items/v2`]: late.route,
      [`PATCH ${PARTS}/p1/items/v2/position`]: heldList ? answers : late.route,
      [`DELETE ${PARTS}/p1`]: late.route,
      [`PATCH ${PARTS}/p1`]: late.route,
      [`PATCH ${PARTS}/p1/position`]: late.route,
      [`POST ${PARTS}`]: late.route,
    })
    const draftEntry = {
      ...theoryEntry,
      initialPayload: () => null,
      draftPayload: () => ({ text: '' }),
    } as AnyItemTypeEntry
    open(
      viewport < 1024 ? lessonPath : `${lessonPath}?item=v2`,
      run === 'first Save 201' ? [draftEntry] : undefined,
    )
    await settled()
    fireEvent.click(await screen.findByRole('button', { name: 'Delete: Quiz' }))
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: en.parts.delete.confirm,
      }),
    )
    await screen.findByText(en.parts.loadFailed)
    fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
    expect(lists).toBe(3)

    // and the run's request sent and held
    const press = (name: string | RegExp) =>
      fireEvent.click(screen.getByRole('button', { name }))
    const inDialog = (name: string) =>
      fireEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', { name }),
      )
    const text = () =>
      screen.getByRole('textbox', { name: en.items.theory.textLabel })
    const inEditor = (name: string | RegExp) =>
      fireEvent.click(
        within(
          screen.getByRole('region', { name: en.items.editor.label }),
        ).getByRole('button', { name }),
      )
    const pickTheory = () => {
      const part = within(
        screen
          .getByRole('heading', { level: 2, name: 'Vocabulary' })
          .closest('li')!,
      )
      fireEvent.click(part.getByRole('button', { name: en.items.add }))
      fireEvent.click(
        within(
          screen.getByRole('list', { name: en.items.picker.label }),
        ).getByRole('button', {
          name: new RegExp(`^${en.items.types.theory.full}`),
        }),
      )
    }
    if (run.startsWith('create')) pickTheory()
    else if (run === 'first Save 201') {
      pickTheory()
      fireEvent.change(text(), { target: { value: 'New' } })
      inEditor(en.items.editor.save)
    } else if (run.startsWith('Save')) {
      fireEvent.change(text(), { target: { value: 'typed' } })
      inEditor(en.items.editor.save)
    } else if (run.startsWith('item move')) inEditor(/^Up: /)
    else if (run.startsWith('part delete')) {
      press('Delete: Vocabulary')
      await waitFor(() =>
        expect(
          within(screen.getByRole('dialog')).getByRole<HTMLButtonElement>(
            'button',
            { name: en.parts.delete.confirm },
          ).disabled,
        ).toBe(false),
      )
      inDialog(en.parts.delete.confirm)
    } else if (run.startsWith('part rename')) {
      press('Rename: Vocabulary')
      fireEvent.change(
        within(screen.getByRole('dialog')).getByLabelText(
          en.parts.create.titleLabel,
        ),
        { target: { value: 'Words' } },
      )
      inDialog(en.parts.rename.submit)
    } else if (run.startsWith('part move')) press('Down: Vocabulary')
    else {
      press(en.parts.add)
      fireEvent.change(
        within(screen.getByRole('dialog')).getByLabelText(
          en.parts.create.titleLabel,
        ),
        { target: { value: 'Numbers' } },
      )
      inDialog(en.parts.create.submit)
    }
    if (heldList) await waitFor(() => expect(itemLists).toBe(2))

    // and the parts request answered 404, then focus moved to "Go to the course"
    await retried.release()
    await screen.findByText(en.parts.lessonNotFound)
    await waitFor(() => expect(document.activeElement).toBe(heading()))
    const toCourse = screen.getByRole('link', { name: en.parts.toCourse })
    act(() => toCourse.focus())
    const before = {
      requests: fetchMock.mock.calls.length,
      pathname: seen.pathname,
      search: seen.search,
      action: seen.action,
      state: seen.state,
      statuses: statusTexts(),
    }

    // when the held request answers
    await (heldList ? list : late).release()
    await drained()

    // then nothing is announced, the address stays, no request is sent, focus stays
    expect(screen.getByText(en.parts.lessonNotFound)).toBeTruthy()
    expect({
      requests: fetchMock.mock.calls.length,
      pathname: seen.pathname,
      search: seen.search,
      action: seen.action,
      state: seen.state,
      statuses: statusTexts(),
    }).toEqual(before)
    expect(document.activeElement).toBe(toCourse)
  },
)

test('[web-content-structure/R20-S30] A load that finds the lesson gone closes an open lesson dialog', async () => {
  // In the second run the parts fail again and the lessons answer without this lesson.
  for (const run of ['parts 404', 'lesson not listed']) {
    // given the parts failed and the lessons loaded, "Try again" pressed and held
    const retried = held(() =>
      run === 'parts 404' ? problem(404) : problem(500, 'INTERNAL_ERROR'),
    )
    let broken = true
    fetchMock.mockClear()
    backend({
      [`GET ${PARTS}`]: () =>
        broken ? problem(500, 'INTERNAL_ERROR') : retried.route({}),
      ...(run === 'parts 404'
        ? {}
        : {
            [`GET ${LESSONS}`]: () =>
              json(broken ? lessonList : lessonList.slice(1)),
          }),
    })
    open()
    await screen.findByRole('heading', { level: 1 })
    await within(screen.getByRole('main')).findByText(en.parts.loadFailed)
    const retry = within(screen.getByRole('main')).getByRole('button', {
      name: en.ui.tryAgain,
    })
    broken = false
    fireEvent.click(retry)

    // and the create dialog opened from the tree with a title typed
    fireEvent.click(addLessonIn(tree()))
    type('Past simple')

    // when the held parts request answers
    await retried.release()

    // then the dialog closes, the not-found state shows and its h1 has focus
    await screen.findByText(en.parts.lessonNotFound)
    await closed()
    await waitFor(() => expect(document.activeElement).toBe(heading()))
    expect(calls('POST', LESSONS)).toHaveLength(0)
    cleanup()
  }
})
