import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { useLayoutEffect } from 'react'
import { MemoryRouter, useLocation, useNavigationType } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import { waitForFocus } from '../test-focus'
import { emptyStatuses, statusTexts } from '../test-status'

// The part outline and its dialogs: create, rename, move and delete against an in-memory
// list that the routes change, so the reloads that follow each action answer what it did.

const fetchMock = vi.fn()
const realMatchMedia = window.matchMedia

function matchMediaStub(query: string): MediaQueryList {
  const rem = Number(/min-width: (\d+)rem/.exec(query)?.[1] ?? NaN)
  return {
    media: query,
    onchange: null,
    matches: !Number.isNaN(rem) && 1280 >= rem * 16,
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false,
    addListener() {},
    removeListener() {},
  } as unknown as MediaQueryList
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

beforeEach(() => {
  stubFocusVisible()
  vi.stubGlobal('fetch', fetchMock)
  window.matchMedia = matchMediaStub
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
})

afterEach(() => {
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

function problem(
  status: number,
  code: string,
  errors?: Array<{ field: string; code: string }>,
) {
  return new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

type Item = {
  id: string
  title: string
  position: number
  createdAt: string
  updatedAt: string
}

function item(id: string, title: string, position: number): Item {
  return { id, title, position, createdAt: '', updatedAt: '' }
}

function numbered(list: Item[]) {
  return list.map((part, index) => ({ ...part, position: index + 1 }))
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
const lessons = [item('l1', 'Greetings', 1), item('l2', 'At the market', 2)]

const PARTS = 'teacher/courses/c1/lessons/l1/parts'
const vocabulary = () => item('p1', 'Vocabulary', 1)
const dialogues = () => item('p2', 'Dialogues', 2)
const quiz = () => item('p3', 'Quiz', 3)
const review = () => item('p4', 'Review', 4)

// The list the backend holds; the default routes read and change it.
let stored: Item[] = []

type Route = (init: RequestInit) => Response | Promise<Response>

function backend(routes: Record<string, Route> = {}) {
  fetchMock.mockClear()
  fetchMock.mockImplementation((url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    if (routes[key]) {
      return Promise.resolve(routes[key](init))
    }
    if (key === 'GET me') return Promise.resolve(json(teacher))
    if (key === 'GET teacher/courses/c1') return Promise.resolve(json(course))
    if (key === 'GET teacher/courses/c1/lessons') {
      return Promise.resolve(json(lessons))
    }
    if (key === `GET ${PARTS}`) return Promise.resolve(json(stored))
    // Every stored part holds no items.
    if (key.startsWith(`GET ${PARTS}/`) && key.endsWith('/items')) {
      return Promise.resolve(json([]))
    }
    // The delete dialogs' affected-student count: no student, so the dialog looks as before.
    if (key.startsWith('GET ') && key.endsWith('/delete-impact')) {
      return Promise.resolve(json({ affectedStudents: 0 }))
    }
    return Promise.resolve(problem(500, 'INTERNAL_ERROR'))
  })
}

function setStored(...list: Item[]) {
  stored = numbered(list)
}

function calls(method: string, path: string) {
  return fetchMock.mock.calls.filter(
    (call: unknown[]) =>
      String(call[0]) === `/api/${path}` &&
      ((call[1] as RequestInit | undefined)?.method ?? 'GET') === method,
  )
}

function bodyOf(call: unknown[]) {
  return JSON.parse((call[1] as RequestInit).body as string) as unknown
}

function held() {
  let release: (response: Response) => void = () => undefined
  const response = new Promise<Response>((resolve) => {
    release = resolve
  })
  return { response, release: (answer: Response) => act(() => release(answer)) }
}

// The address and how the last navigation changed it.
const seen: { search?: string; type?: string } = {}
function LocationProbe() {
  const location = useLocation()
  const type = useNavigationType()
  useLayoutEffect(() => {
    seen.search = location.search
    seen.type = type
  })
  return null
}

function open(search = '') {
  window.history.replaceState(
    null,
    '',
    `/teacher/courses/c1/lessons/l1${search}`,
  )
  return render(
    <MemoryRouter
      initialEntries={[
        {
          pathname: '/teacher/courses/c1/lessons/l1',
          search,
          state: {
            title: 'Greetings',
            courseTitle: 'English B1',
            userId: teacher.id,
          },
        },
      ]}
    >
      <LocationProbe />
      <App />
    </MemoryRouter>,
  )
}

const main = () => screen.getByRole('main')
const tree = () => screen.getByRole('navigation', { name: en.tree.label })
const h1 = () => screen.getByRole('heading', { level: 1 })
const head = (title: string) =>
  screen.getByRole('heading', { level: 2, name: title })
const add = () =>
  within(main()).getByRole<HTMLButtonElement>('button', { name: en.parts.add })
const button = (name: string) =>
  within(main()).getByRole<HTMLButtonElement>('button', { name })

async function outline() {
  return screen.findByRole('list', { name: en.parts.listLabel })
}

async function loaded() {
  await screen.findByRole('button', { name: en.parts.add })
}

function titles() {
  return within(screen.getByRole('list', { name: en.parts.listLabel }))
    .getAllByRole('heading', { level: 2 })
    .map((heading) => heading.textContent)
}

function treeTitles() {
  return within(tree())
    .getAllByRole('link')
    .map((link) => link.textContent)
    .filter((text) => text !== 'Greetings' && text !== 'At the market')
}

function focused() {
  return document.activeElement
}

async function focusIs(element: () => Element | null) {
  await waitFor(() => expect(focused()).toBe(element()))
}

function titleField() {
  return screen.getByLabelText<HTMLInputElement>(en.parts.create.titleLabel)
}

function type(value: string) {
  fireEvent.change(titleField(), { target: { value } })
}

async function openCreate() {
  await loaded()
  fireEvent.click(add())
  return screen.findByRole('dialog')
}

function submit(name: string) {
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name }),
  )
}

async function openRename(title: string) {
  const opener = await screen.findByRole<HTMLButtonElement>('button', {
    name: `Rename: ${title}`,
  })
  fireEvent.click(opener)
  return { dialog: await screen.findByRole('dialog'), opener }
}

async function openDelete(title: string) {
  const opener = await screen.findByRole<HTMLButtonElement>('button', {
    name: `Delete: ${title}`,
  })
  fireEvent.click(opener)
  return { dialog: await screen.findByRole('dialog'), opener }
}

function escape() {
  fireEvent(
    screen.getByRole('dialog'),
    new Event('cancel', { cancelable: true }),
  )
}

async function noDialog() {
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

const PATCH = (id: string) => `PATCH ${PARTS}/${id}`
const MOVE = (id: string) => `PATCH ${PARTS}/${id}/position`
const DELETE = (id: string) => `DELETE ${PARTS}/${id}`

// A move that the in-memory list follows.
function moving(id: string, answerWith?: () => Response): Route {
  return (init) => {
    const body = JSON.parse(init.body as string) as { position: number }
    const index = stored.findIndex((part) => part.id === id)
    const [moved] = stored.splice(index, 1)
    stored.splice(body.position - 1, 0, moved)
    stored = numbered(stored)
    return answerWith?.() ?? json(stored.find((part) => part.id === id))
  }
}

function removing(id: string): Route {
  return () => {
    stored = numbered(stored.filter((part) => part.id !== id))
    return new Response(null, { status: 204 })
  }
}

test('[web-content-structure/R9-S2] Each part is shown in order with its actions', async () => {
  // given three parts whose items answer an empty list
  setStored(vocabulary(), dialogues(), quiz())
  backend()

  // when the teacher opens the lesson page at 80rem and wider
  open()
  const list = await outline()
  // once the items of every part have answered (a part shows "Loading…" until then)
  await waitFor(() => expect(screen.queryByText(en.ui.loading)).toBeNull())

  // then the list names the parts in order, each a heading of level 2
  expect(titles()).toEqual(['Vocabulary', 'Dialogues', 'Quiz'])
  // and each head holds Delete, Rename, Up, Down and Hide from students in that order with "Word: title" names;
  // every part is empty, so every head shows them at once (R9-S18)
  const first = within(list).getAllByRole('listitem')[0]
  expect(
    within(first)
      .getAllByRole('button')
      .map((control) => [
        control.textContent,
        control.getAttribute('aria-label'),
      ]),
  ).toEqual([
    ['Delete', 'Delete: Vocabulary'],
    ['Rename', 'Rename: Vocabulary'],
    ['Up', 'Up: Vocabulary'],
    ['Down', 'Down: Vocabulary'],
    ['Hide from students', 'Hide from students: Vocabulary'],
    ['Add item', null],
  ])
  for (const part of within(list).getAllByRole('listitem')) {
    expect(within(part).getAllByRole('button')).toHaveLength(6)
  }
  // and the name heading is a focus target only, its count is a sibling, no badge shows
  expect(head('Vocabulary').getAttribute('tabindex')).toBe('-1')
  expect(head('Vocabulary').textContent).toBe('Vocabulary')
  expect(first.textContent).toBe(
    `Vocabulary0\u00a0items` +
      `DeleteRenameUpDown${en.parts.visibility.hide}${en.items.empty}${en.items.add}`,
  )
  // and "Add part" is the last element after the last part
  // (the list sits in the container that anchors the first skip link, web-content-items/R14)
  const anchor = list.parentElement!
  const body = anchor.parentElement!
  expect(body.lastElementChild!.contains(add())).toBe(true)
  expect(anchor.nextElementSibling).toBe(add().parentElement)
})

test('[web-content-structure/R10-S1] The create dialog starts empty', async () => {
  setStored(vocabulary(), dialogues(), quiz())
  backend()
  open()

  const dialog = await openCreate()

  expect(
    within(dialog).getByRole('heading', { name: en.parts.create.title }),
  ).toBeTruthy()
  expect(titleField().value).toBe('')
  expect(focused()).toBe(titleField())
  expect(
    within(dialog)
      .getAllByRole('button')
      .map((control) => control.textContent)
      .filter((text) => text),
  ).toEqual([en.parts.create.cancel, en.parts.create.submit])
  expect(calls('POST', PARTS)).toHaveLength(0)
})

test('[web-content-structure/R10-S2] A part is created and appears last', async () => {
  setStored(vocabulary(), dialogues(), quiz())
  backend({
    [`POST ${PARTS}`]: () => json(item('p9', 'Homework', 4), 201),
  })
  open()
  await openCreate()
  type('Homework')

  submit(en.parts.create.submit)

  await noDialog()
  expect(bodyOf(calls('POST', PARTS)[0])).toEqual({ title: 'Homework' })
  expect(titles()).toEqual(['Vocabulary', 'Dialogues', 'Quiz', 'Homework'])
  expect(
    within(screen.getByRole('list', { name: en.parts.listLabel })).getAllByRole(
      'listitem',
    )[3].textContent,
  ).toBe(
    `Homework0\u00a0items` +
      `DeleteRenameUpDown${en.parts.visibility.hide}${en.items.empty}${en.items.add}`,
  )
  expect(within(main()).getByRole('status').textContent).toBe(
    'Part “Homework” added.',
  )
  await focusIs(add)
})

test('[web-content-structure/R10-S3] The first part replaces the empty state', async () => {
  setStored()
  backend({
    [`POST ${PARTS}`]: () => json(item('p1', 'Vocabulary', 1), 201),
  })
  open()
  await screen.findByText(en.parts.empty)
  expect(within(tree()).getByText(en.tree.noParts)).toBeTruthy()
  await openCreate()
  type('Vocabulary')

  submit(en.parts.create.submit)

  await noDialog()
  expect(screen.queryByText(en.parts.empty)).toBeNull()
  expect(titles()).toEqual(['Vocabulary'])
  expect(within(tree()).queryByText(en.tree.noParts)).toBeNull()
  expect(treeTitles()).toEqual(['Vocabulary'])
  await focusIs(add)
})

test('[web-content-structure/R10-S4] Title errors are shown by the backend codes under Title', async () => {
  const runs = [
    { code: 'REQUIRED', value: '', message: en.fieldErrors.REQUIRED },
    { code: 'TOO_LONG', value: 'x', message: en.fieldErrors.TOO_LONG },
    {
      code: 'INVALID_FORMAT',
      value: '!!!',
      message: en.fieldErrors.INVALID_FORMAT,
    },
  ]
  for (const run of runs) {
    setStored(vocabulary())
    backend({
      [`POST ${PARTS}`]: () =>
        problem(400, 'VALIDATION_FAILED', [{ field: 'title', code: run.code }]),
    })
    const view = open()
    const dialog = await openCreate()
    type(run.value)

    submit(en.parts.create.submit)

    const message = await within(dialog).findByText(run.message)
    expect(titleField().getAttribute('aria-invalid')).toBe('true')
    expect(titleField().getAttribute('aria-describedby')).toContain(
      message.closest('[id]')!.id,
    )
    await waitFor(() => expect(focused()).toBe(titleField()))
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(titles()).toEqual(['Vocabulary'])
    // the title went to the backend as typed
    expect(bodyOf(calls('POST', PARTS)[0])).toEqual({ title: run.value })
    view.unmount()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R10-S5] The part limit is shown as a banner', async () => {
  setStored(vocabulary())
  backend({
    [`POST ${PARTS}`]: () => problem(409, 'PART_LIMIT_REACHED'),
  })
  open()
  const dialog = await openCreate()
  type('Homework')

  submit(en.parts.create.submit)

  const banner = await within(dialog).findByRole('alert')
  expect(banner.textContent).toBe(en.errors.PART_LIMIT_REACHED)
  expect(titleField().getAttribute('aria-invalid')).not.toBe('true')
  expect(
    within(dialog).getByRole<HTMLButtonElement>('button', {
      name: en.parts.create.submit,
    }).disabled,
  ).toBe(false)
})

test('[web-content-structure/R10-S6] Another failure shows the generic banner', async () => {
  setStored(vocabulary())
  backend({ [`POST ${PARTS}`]: () => problem(500, 'INTERNAL_ERROR') })
  open()
  const dialog = await openCreate()
  type('Homework')

  submit(en.parts.create.submit)

  expect((await within(dialog).findByRole('alert')).textContent).toBe(
    en.errors.INTERNAL_ERROR,
  )
  expect(titleField().value).toBe('Homework')
  expect(titles()).toEqual(['Vocabulary'])
})

test('[web-content-structure/R10-S7] The dialog is locked while the request runs', async () => {
  setStored(vocabulary())
  const create = held()
  backend({ [`POST ${PARTS}`]: () => create.response as unknown as Response })
  fetchMock.mockImplementationOnce(fetchMock.getMockImplementation()!)
  open()
  const dialog = await openCreate()
  type('Homework')

  submit(en.parts.create.submit)

  const busy = await within(dialog).findByRole<HTMLButtonElement>('button', {
    name: en.parts.create.submitting,
  })
  expect(busy.disabled).toBe(true)
  expect(busy.getAttribute('aria-busy')).toBe('true')
  expect(
    within(dialog).getByRole<HTMLButtonElement>('button', {
      name: en.parts.create.cancel,
    }).disabled,
  ).toBe(true)
  expect(
    within(dialog).getByRole<HTMLButtonElement>('button', {
      name: en.ui.closeDialog,
    }).disabled,
  ).toBe(true)
  expect(titleField().readOnly).toBe(true)
  escape()
  expect(screen.getByRole('dialog')).toBeTruthy()
  create.release(json(item('p9', 'Homework', 2), 201))
  await noDialog()
})

test('[web-content-structure/R10-S8] Cancel and Escape close the dialog without a request', async () => {
  for (const close of ['cancel', 'escape']) {
    setStored(vocabulary())
    backend()
    const view = open()
    const dialog = await openCreate()
    type('Homework')

    if (close === 'cancel') {
      fireEvent.click(
        within(dialog).getByRole('button', { name: en.parts.create.cancel }),
      )
    } else {
      escape()
    }

    await noDialog()
    expect(calls('POST', PARTS)).toHaveLength(0)
    expect(titles()).toEqual(['Vocabulary'])
    await focusIs(add)
    view.unmount()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R10-S9] A lesson that is gone when a part is created', async () => {
  setStored(vocabulary())
  backend({ [`POST ${PARTS}`]: () => problem(404, 'NOT_FOUND') })
  open()
  await openCreate()
  type('Homework')

  submit(en.parts.create.submit)

  await noDialog()
  expect(await screen.findByText(en.parts.lessonNotFound)).toBeTruthy()
  expect(h1().textContent).toBe(en.parts.pageTitleFallback)
  await focusIs(h1)
  expect(screen.queryByRole('button', { name: en.parts.add })).toBeNull()
})

test('[web-content-structure/R10-S10] "Add part" is offered only once the parts have loaded', async () => {
  // held
  setStored(vocabulary())
  const list = held()
  backend({ [`GET ${PARTS}`]: () => list.response as unknown as Response })
  const view = open()
  await screen.findByText(en.ui.loading)
  expect(screen.queryByRole('button', { name: en.parts.add })).toBeNull()
  list.release(json(stored))
  await loaded()
  view.unmount()
  cleanup()

  // failed, then retried
  let broken = true
  backend({
    [`GET ${PARTS}`]: () =>
      broken ? problem(500, 'INTERNAL_ERROR') : json(stored),
  })
  open()
  await waitFor(() =>
    within(main()).getByRole('button', { name: en.ui.tryAgain }),
  )
  expect(screen.queryByRole('button', { name: en.parts.add })).toBeNull()
  broken = false
  fireEvent.click(within(main()).getByRole('button', { name: en.ui.tryAgain }))
  await loaded()
})

test('[web-content-structure/R11-S1] The rename dialog starts with the current title', async () => {
  setStored(vocabulary(), dialogues())
  backend()
  open()
  await outline()

  const { dialog } = await openRename('Dialogues')

  expect(
    within(dialog).getByRole('heading', { name: en.parts.rename.title }),
  ).toBeTruthy()
  expect(titleField().value).toBe('Dialogues')
  expect(focused()).toBe(titleField())
  expect(
    within(dialog)
      .getAllByRole('button')
      .map((control) => control.textContent)
      .filter((text) => text),
  ).toEqual([en.parts.create.cancel, en.parts.rename.submit])
  expect(calls('PATCH', `${PARTS}/p2`)).toHaveLength(0)
})

test('[web-content-structure/R11-S2] A renamed part changes in place', async () => {
  setStored(vocabulary(), dialogues(), quiz())
  backend({
    [PATCH('p2')]: () => json(item('p2', 'Dialogues and roleplay', 2)),
  })
  open()
  await outline()
  const { opener } = await openRename('Dialogues')
  type('Dialogues and roleplay')

  submit(en.parts.rename.submit)

  await noDialog()
  expect(bodyOf(calls('PATCH', `${PARTS}/p2`)[0])).toEqual({
    title: 'Dialogues and roleplay',
  })
  expect(titles()).toEqual(['Vocabulary', 'Dialogues and roleplay', 'Quiz'])
  expect(treeTitles()).toEqual(['Vocabulary', 'Dialogues and roleplay', 'Quiz'])
  expect(within(main()).getByRole('status').textContent).toBe(
    'Part renamed to “Dialogues and roleplay”.',
  )
  await focusIs(() => opener)
})

test('[web-content-structure/R11-S3] Cancel and Escape close the rename dialog without a request', async () => {
  for (const close of ['cancel', 'escape']) {
    setStored(vocabulary(), dialogues())
    backend()
    const view = open()
    await outline()
    const { dialog, opener } = await openRename('Dialogues')
    type('Changed')

    if (close === 'cancel') {
      fireEvent.click(
        within(dialog).getByRole('button', { name: en.parts.create.cancel }),
      )
    } else {
      escape()
    }

    await noDialog()
    expect(calls('PATCH', `${PARTS}/p2`)).toHaveLength(0)
    expect(titles()).toEqual(['Vocabulary', 'Dialogues'])
    await focusIs(() => opener)
    view.unmount()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R11-S4] Rename errors and the busy state follow the create dialog', async () => {
  // a field code
  setStored(vocabulary(), dialogues())
  backend({
    [PATCH('p2')]: () =>
      problem(400, 'VALIDATION_FAILED', [{ field: 'title', code: 'REQUIRED' }]),
  })
  let view = open()
  await outline()
  let { dialog } = await openRename('Dialogues')
  type('')
  submit(en.parts.rename.submit)
  expect(await within(dialog).findByText(en.fieldErrors.REQUIRED)).toBeTruthy()
  await waitFor(() => expect(focused()).toBe(titleField()))
  view.unmount()
  cleanup()

  // a server error
  backend({ [PATCH('p2')]: () => problem(500, 'INTERNAL_ERROR') })
  view = open()
  await outline()
  ;({ dialog } = await openRename('Dialogues'))
  submit(en.parts.rename.submit)
  expect((await within(dialog).findByRole('alert')).textContent).toBe(
    en.errors.INTERNAL_ERROR,
  )
  expect(screen.getByRole('dialog')).toBeTruthy()
  view.unmount()
  cleanup()

  // held
  const rename = held()
  backend({ [PATCH('p2')]: () => rename.response as unknown as Response })
  open()
  await outline()
  ;({ dialog } = await openRename('Dialogues'))
  submit(en.parts.rename.submit)
  const busy = await within(dialog).findByRole<HTMLButtonElement>('button', {
    name: en.parts.rename.submitting,
  })
  expect(busy.disabled).toBe(true)
  expect(busy.getAttribute('aria-busy')).toBe('true')
  expect(titleField().readOnly).toBe(true)
  expect(
    within(dialog).getByRole<HTMLButtonElement>('button', {
      name: en.parts.create.cancel,
    }).disabled,
  ).toBe(true)
  rename.release(json(item('p2', 'Dialogues', 2)))
  await noDialog()
})

test('[web-content-structure/R11-S5] A part that no longer exists', async () => {
  setStored(vocabulary(), dialogues(), quiz())
  backend({
    [PATCH('p2')]: () => {
      stored = numbered(stored.filter((part) => part.id !== 'p2'))
      return problem(404, 'NOT_FOUND')
    },
  })
  open()
  await outline()
  await openRename('Dialogues')

  submit(en.parts.rename.submit)

  await noDialog()
  expect((await within(main()).findByRole('alert')).textContent).toBe(
    en.parts.errors.gone,
  )
  await waitFor(() => expect(calls('GET', PARTS)).toHaveLength(2))
  expect(titles()).toEqual(['Vocabulary', 'Quiz'])
  await focusIs(() => head('Quiz'))
})

test('[web-content-structure/R11-S6] The first part cannot move up and the last cannot move down', async () => {
  setStored(vocabulary(), dialogues(), quiz())
  backend()
  const view = open()
  await outline()
  const state = () =>
    ['Up', 'Down'].flatMap((word) =>
      ['Vocabulary', 'Dialogues', 'Quiz'].map((title) =>
        button(`${word}: ${title}`).disabled ? `${word}: ${title}` : undefined,
      ),
    )
  expect(state().filter(Boolean)).toEqual(['Up: Vocabulary', 'Down: Quiz'])
  view.unmount()
  cleanup()

  setStored(vocabulary())
  backend()
  open()
  await outline()
  expect(button('Up: Vocabulary').disabled).toBe(true)
  expect(button('Down: Vocabulary').disabled).toBe(true)
})

test('[web-content-structure/R11-S7] A part moves down by one position', async () => {
  setStored(vocabulary(), dialogues(), quiz())
  backend({ [MOVE('p2')]: moving('p2') })
  open()
  await outline()

  fireEvent.click(button('Down: Dialogues'))

  await waitFor(() =>
    expect(titles()).toEqual(['Vocabulary', 'Quiz', 'Dialogues']),
  )
  expect(bodyOf(calls('PATCH', `${PARTS}/p2/position`)[0])).toEqual({
    position: 3,
  })
  expect(calls('GET', PARTS)).toHaveLength(2)
  expect(treeTitles()).toEqual(['Vocabulary', 'Quiz', 'Dialogues'])
  expect(within(main()).getByRole('status').textContent).toBe(
    '“Dialogues” moved to position 3 of 3.',
  )
  // "Down" is now disabled, so focus is on "Up"
  await focusIs(() => button('Up: Dialogues'))
})

test('[web-content-structure/R11-S8] A part moves up and focus stays on the enabled button', async () => {
  setStored(vocabulary(), dialogues(), quiz(), review())
  backend({ [MOVE('p3')]: moving('p3') })
  open()
  await outline()

  fireEvent.click(button('Up: Quiz'))

  await waitFor(() =>
    expect(titles()).toEqual(['Vocabulary', 'Quiz', 'Dialogues', 'Review']),
  )
  expect(bodyOf(calls('PATCH', `${PARTS}/p3/position`)[0])).toEqual({
    position: 2,
  })
  expect(within(main()).getByRole('status').textContent).toBe(
    '“Quiz” moved to position 2 of 4.',
  )
  await focusIs(() => button('Up: Quiz'))
})

test('[web-content-structure/R11-S9] A part moved to the first position moves focus to "Down"', async () => {
  setStored(vocabulary(), dialogues())
  backend({ [MOVE('p2')]: moving('p2') })
  open()
  await outline()

  fireEvent.click(button('Up: Dialogues'))

  await waitFor(() => expect(titles()).toEqual(['Dialogues', 'Vocabulary']))
  expect(bodyOf(calls('PATCH', `${PARTS}/p2/position`)[0])).toEqual({
    position: 1,
  })
  expect(button('Up: Dialogues').disabled).toBe(true)
  expect(within(main()).getByRole('status').textContent).toBe(
    '“Dialogues” moved to position 1 of 2.',
  )
  await focusIs(() => button('Down: Dialogues'))
})

test('[web-content-structure/R11-S10] Repeated presses while a move runs are ignored', async () => {
  setStored(vocabulary(), dialogues(), quiz())
  const position = held()
  const reload = held()
  let reloads = 0
  backend({
    [MOVE('p2')]: () => position.response as unknown as Response,
    [`GET ${PARTS}`]: () => {
      reloads++
      return reloads === 1
        ? json(stored)
        : (reload.response as unknown as Response)
    },
  })
  open()
  await outline()

  // when the move runs and every action is pressed
  fireEvent.click(button('Down: Dialogues'))
  const pressEverything = () => {
    fireEvent.click(button('Down: Dialogues'))
    fireEvent.click(button('Up: Quiz'))
    fireEvent.click(button('Rename: Vocabulary'))
    fireEvent.click(button('Delete: Quiz'))
    fireEvent.click(add())
  }
  pressEverything()

  // then one request was sent, the buttons are not disabled and no dialog opened
  expect(calls('PATCH', `${PARTS}/p2/position`)).toHaveLength(1)
  expect(button('Down: Dialogues').disabled).toBe(false)
  expect(screen.queryByRole('dialog')).toBeNull()

  // and the same holds until the reload answers
  stored = numbered([vocabulary(), quiz(), dialogues()])
  position.release(json({ ...dialogues(), position: 3 }))
  await waitFor(() => expect(reloads).toBe(2))
  pressEverything()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(calls('PATCH', `${PARTS}/p3/position`)).toHaveLength(0)
  expect(titles()).toEqual(['Vocabulary', 'Dialogues', 'Quiz'])

  // when the reload answers, the list and the status update once and the actions work
  reload.release(json(stored))
  await waitFor(() =>
    expect(titles()).toEqual(['Vocabulary', 'Quiz', 'Dialogues']),
  )
  expect(statusTexts(within(main()))).toEqual([
    '“Dialogues” moved to position 3 of 3.',
  ])
  await focusIs(() => button('Up: Dialogues'))
  fireEvent.click(add())
  expect(await screen.findByRole('dialog')).toBeTruthy()
})

test('[web-content-structure/R11-S11] A failed move shows an alert and reloads the list', async () => {
  // a server error: the generic alert, a reload, focus on the pressed button
  setStored(vocabulary(), dialogues(), quiz())
  backend({ [MOVE('p2')]: () => problem(500, 'INTERNAL_ERROR') })
  let view = open()
  await outline()
  fireEvent.click(button('Down: Dialogues'))
  expect((await within(main()).findByRole('alert')).textContent).toBe(
    en.errors.generic,
  )
  await waitFor(() => expect(calls('GET', PARTS)).toHaveLength(2))
  await focusIs(() => button('Down: Dialogues'))
  view.unmount()
  cleanup()

  // the part is gone: the message, the part removed, focus on the next head
  setStored(vocabulary(), dialogues(), quiz())
  backend({
    [MOVE('p2')]: () => {
      stored = numbered(stored.filter((part) => part.id !== 'p2'))
      return problem(404, 'NOT_FOUND')
    },
  })
  view = open()
  await outline()
  fireEvent.click(button('Down: Dialogues'))
  expect((await within(main()).findByRole('alert')).textContent).toBe(
    en.parts.errors.gone,
  )
  await waitFor(() => expect(calls('GET', PARTS)).toHaveLength(2))
  await waitFor(() => expect(titles()).toEqual(['Vocabulary', 'Quiz']))
  await focusIs(() => head('Quiz'))
  view.unmount()
  cleanup()

  // the lesson is gone when the list is requested again
  setStored(vocabulary(), dialogues(), quiz())
  let lists = 0
  backend({
    [MOVE('p2')]: () => problem(500, 'INTERNAL_ERROR'),
    [`GET ${PARTS}`]: () =>
      ++lists === 1 ? json(stored) : problem(404, 'NOT_FOUND'),
  })
  open()
  await outline()
  fireEvent.click(button('Down: Dialogues'))
  expect(await screen.findByText(en.parts.lessonNotFound)).toBeTruthy()
  await focusIs(h1)
})

test('[web-content-structure/R11-S12] A failed reload after a move keeps the rows and focus', async () => {
  setStored(vocabulary(), dialogues(), quiz())
  let lists = 0
  backend({
    [MOVE('p2')]: moving('p2'),
    [`GET ${PARTS}`]: () =>
      ++lists === 2 ? problem(500, 'INTERNAL_ERROR') : json(stored),
  })
  open()
  await outline()

  fireEvent.click(button('Down: Dialogues'))

  const alert = await within(main()).findByRole('alert')
  expect(alert.textContent).toBe(en.parts.loadFailed)
  // the rows that were on screen stay, in their old order
  expect(titles()).toEqual(['Vocabulary', 'Dialogues', 'Quiz'])
  expect(screen.queryByText(en.ui.loading)).toBeNull()
  await focusIs(() => button('Down: Dialogues'))

  // "Try again" loads the list and replaces the rows
  fireEvent.click(within(main()).getByRole('button', { name: en.ui.tryAgain }))
  await waitFor(() =>
    expect(titles()).toEqual(['Vocabulary', 'Quiz', 'Dialogues']),
  )
  expect(within(main()).queryByRole('alert')).toBeNull()
})

test('[web-content-structure/R11-S14] The move target comes from the shown list, not from the stored position', async () => {
  // run 1: the reload after a delete is held, so Up is ignored
  setStored(vocabulary(), dialogues(), quiz())
  const reload = held()
  let lists = 0
  backend({
    [DELETE('p2')]: removing('p2'),
    [`GET ${PARTS}`]: () =>
      ++lists === 1 ? json(stored) : (reload.response as unknown as Response),
  })
  const view = open()
  await outline()
  await openDelete('Dialogues')
  submit(en.parts.delete.confirm)
  await waitFor(() => expect(titles()).toEqual(['Vocabulary', 'Quiz']))
  fireEvent.click(button('Up: Quiz'))
  expect(calls('PATCH', `${PARTS}/p3/position`)).toHaveLength(0)
  expect(within(main()).queryAllByRole('status')).toHaveLength(1)
  expect(within(main()).getByRole('status').textContent).toBe(
    'Part “Dialogues” deleted.',
  )
  reload.release(json(stored))
  view.unmount()
  cleanup()

  // run 2: the reload fails and the rows stay; Up sends position 1, not the stored 3
  setStored(vocabulary(), dialogues(), quiz())
  lists = 0
  backend({
    [DELETE('p2')]: removing('p2'),
    [MOVE('p3')]: moving('p3'),
    [`GET ${PARTS}`]: () =>
      ++lists === 1 ? json(stored) : problem(500, 'INTERNAL_ERROR'),
  })
  open()
  await outline()
  await openDelete('Dialogues')
  submit(en.parts.delete.confirm)
  expect((await within(main()).findByRole('alert')).textContent).toBe(
    en.parts.loadFailed,
  )
  expect(
    within(main()).getByRole('button', { name: en.ui.tryAgain }),
  ).toBeTruthy()
  fireEvent.click(button('Up: Quiz'))
  await waitFor(() =>
    expect(calls('PATCH', `${PARTS}/p3/position`)).toHaveLength(1),
  )
  expect(bodyOf(calls('PATCH', `${PARTS}/p3/position`)[0])).toEqual({
    position: 1,
  })
})

test('[web-content-structure/R12-S1] The delete dialog asks first and puts the safe choice first', async () => {
  setStored(vocabulary(), quiz())
  backend()
  open()
  await outline()

  const { dialog } = await openDelete('Quiz')

  expect(
    within(dialog).getByRole('heading', { name: 'Delete “Quiz”?' }),
  ).toBeTruthy()
  expect(within(dialog).getByText(en.parts.delete.body)).toBeTruthy()
  const keep = within(dialog).getByRole('button', {
    name: en.parts.delete.cancel,
  })
  const confirm = within(dialog).getByRole('button', {
    name: en.parts.delete.confirm,
  })
  expect(
    keep.compareDocumentPosition(confirm) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(focused()).toBe(keep)
  expect(calls('DELETE', `${PARTS}/p3`)).toHaveLength(0)
})

test('[web-content-structure/R12-S2] Keeping the part closes the dialog without a request', async () => {
  for (const close of ['keep', 'escape']) {
    setStored(vocabulary(), quiz())
    backend()
    const view = open()
    await outline()
    const { dialog, opener } = await openDelete('Quiz')

    if (close === 'keep') {
      fireEvent.click(
        within(dialog).getByRole('button', { name: en.parts.delete.cancel }),
      )
    } else {
      escape()
    }

    await noDialog()
    expect(calls('DELETE', `${PARTS}/p3`)).toHaveLength(0)
    expect(titles()).toEqual(['Vocabulary', 'Quiz'])
    await focusIs(() => opener)
    view.unmount()
    cleanup()
    fetchMock.mockReset()
  }
})

test("[web-content-structure/R12-S3] A deleted part is removed and focus moves to the next part's head", async () => {
  setStored(vocabulary(), dialogues(), quiz())
  const reload = held()
  let lists = 0
  backend({
    [DELETE('p2')]: removing('p2'),
    [`GET ${PARTS}`]: () =>
      ++lists === 1 ? json(stored) : (reload.response as unknown as Response),
  })
  open()
  await outline()
  await openDelete('Dialogues')

  submit(en.parts.delete.confirm)

  // removed at once from the list and the tree, with the status, before the reload answers
  await noDialog()
  expect(titles()).toEqual(['Vocabulary', 'Quiz'])
  expect(treeTitles()).toEqual(['Vocabulary', 'Quiz'])
  expect(within(main()).getByRole('status').textContent).toBe(
    'Part “Dialogues” deleted.',
  )
  await focusIs(() => head('Quiz'))
  reload.release(json(stored))
  await waitFor(() => expect(calls('GET', PARTS)).toHaveLength(2))
  expect(titles()).toEqual(['Vocabulary', 'Quiz'])
  expect(focused()).toBe(head('Quiz'))
})

test("[web-content-structure/R12-S4] Deleting the last part moves focus to the previous part's head", async () => {
  setStored(vocabulary(), quiz())
  backend({ [DELETE('p3')]: removing('p3') })
  open()
  await outline()
  await openDelete('Quiz')

  submit(en.parts.delete.confirm)

  await noDialog()
  expect(titles()).toEqual(['Vocabulary'])
  await focusIs(() => head('Vocabulary'))
})

test('[web-content-structure/R12-S5] Deleting the only part moves focus to "Add part"', async () => {
  setStored(vocabulary())
  backend({ [DELETE('p1')]: removing('p1') })
  open()
  await outline()
  await openDelete('Vocabulary')

  submit(en.parts.delete.confirm)

  await noDialog()
  expect(await screen.findByText(en.parts.empty)).toBeTruthy()
  expect(within(tree()).getByText(en.tree.noParts)).toBeTruthy()
  await focusIs(add)
})

test('[web-content-structure/R12-S6] The delete dialog is locked while the request runs and failures stay in it', async () => {
  // held
  setStored(vocabulary(), quiz())
  const request = held()
  backend({ [DELETE('p3')]: () => request.response as unknown as Response })
  const view = open()
  await outline()
  let { dialog } = await openDelete('Quiz')
  submit(en.parts.delete.confirm)
  const busy = await within(dialog).findByRole<HTMLButtonElement>('button', {
    name: en.parts.delete.confirming,
  })
  expect(busy.disabled).toBe(true)
  expect(busy.getAttribute('aria-busy')).toBe('true')
  expect(
    within(dialog).getByRole<HTMLButtonElement>('button', {
      name: en.parts.delete.cancel,
    }).disabled,
  ).toBe(true)
  expect(
    within(dialog).getByRole<HTMLButtonElement>('button', {
      name: en.ui.closeDialog,
    }).disabled,
  ).toBe(true)
  escape()
  expect(screen.getByRole('dialog')).toBeTruthy()
  request.release(new Response(null, { status: 204 }))
  await noDialog()
  view.unmount()
  cleanup()

  // a server error
  setStored(vocabulary(), quiz())
  backend({ [DELETE('p3')]: () => problem(500, 'INTERNAL_ERROR') })
  open()
  await outline()
  ;({ dialog } = await openDelete('Quiz'))
  submit(en.parts.delete.confirm)
  expect((await within(dialog).findByRole('alert')).textContent).toBe(
    en.errors.INTERNAL_ERROR,
  )
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(titles()).toEqual(['Vocabulary', 'Quiz'])
  // The page's status above the list: the dialog's own count region does not count.
  expect(
    within(main())
      .queryAllByRole('status')
      .filter((status) => !dialog.contains(status) && status.textContent),
  ).toEqual([])
})

test('[web-content-structure/R12-S7] A part that is already gone', async () => {
  // the next head takes the focus, and the message is an alert
  setStored(vocabulary(), dialogues(), quiz())
  backend({
    [DELETE('p2')]: () => {
      stored = numbered(stored.filter((part) => part.id !== 'p2'))
      return problem(404, 'NOT_FOUND')
    },
  })
  const view = open()
  await outline()
  await openDelete('Dialogues')
  submit(en.parts.delete.confirm)
  await noDialog()
  expect((await within(main()).findByRole('alert')).textContent).toBe(
    en.parts.errors.gone,
  )
  await waitFor(() => expect(calls('GET', PARTS)).toHaveLength(2))
  expect(titles()).toEqual(['Vocabulary', 'Quiz'])
  await focusIs(() => head('Quiz'))
  view.unmount()
  cleanup()

  // the list request answers 404: the lesson is gone
  setStored(vocabulary(), dialogues())
  let lists = 0
  backend({
    [DELETE('p2')]: () => problem(404, 'NOT_FOUND'),
    [`GET ${PARTS}`]: () =>
      ++lists === 1 ? json(stored) : problem(404, 'NOT_FOUND'),
  })
  open()
  await outline()
  await openDelete('Dialogues')
  submit(en.parts.delete.confirm)
  expect(await screen.findByText(en.parts.lessonNotFound)).toBeTruthy()
  await focusIs(h1)
})

test('[web-content-structure/R12-S8] A failed reload after a delete keeps the rows and focus', async () => {
  setStored(vocabulary(), dialogues(), quiz())
  let lists = 0
  backend({
    [DELETE('p2')]: removing('p2'),
    [`GET ${PARTS}`]: () =>
      ++lists !== 2 ? json(stored) : problem(500, 'INTERNAL_ERROR'),
  })
  open()
  await outline()
  await openDelete('Dialogues')

  submit(en.parts.delete.confirm)

  // the rows stay and the alert replaces the status
  const alert = await within(main()).findByRole('alert')
  expect(alert.textContent).toBe(en.parts.loadFailed)
  expect(statusTexts(within(main()))).toEqual([])
  expect(titles()).toEqual(['Vocabulary', 'Quiz'])
  expect(screen.queryByText(en.ui.loading)).toBeNull()
  await waitForFocus(() => head('Quiz'))
  expect(focused()).toBe(head('Quiz'))

  // "Try again" loads the list and replaces the rows
  fireEvent.click(within(main()).getByRole('button', { name: en.ui.tryAgain }))
  await waitFor(() => expect(within(main()).queryByRole('alert')).toBeNull())
  expect(titles()).toEqual(['Vocabulary', 'Quiz'])
})

// A list route that answers the first request and holds each later one for the test.
function heldReloads(count: number) {
  const reloads = Array.from({ length: count }, held)
  let lists = 0
  const route: Route = () =>
    lists++ === 0
      ? json(stored)
      : (reloads[lists - 2].response as unknown as Response)
  return { reloads, route }
}

const moves = () =>
  fetchMock.mock.calls.filter((call: unknown[]) =>
    String(call[0]).endsWith('/position'),
  )

async function deletePart(title: string) {
  await openDelete(title)
  submit(en.parts.delete.confirm)
  await noDialog()
}

async function renamePart(title: string, value: string) {
  await openRename(title)
  type(value)
  submit(en.parts.rename.submit)
  await noDialog()
}

test('[web-content-structure/R11-S14] Up stays ignored until the newest of two delete reloads answers', async () => {
  setStored(vocabulary(), dialogues(), quiz(), review())
  const { reloads, route } = heldReloads(2)
  backend({
    [DELETE('p1')]: removing('p1'),
    [DELETE('p2')]: removing('p2'),
    [MOVE('p4')]: moving('p4'),
    [`GET ${PARTS}`]: route,
  })
  open()
  await outline()
  await deletePart('Vocabulary')
  await deletePart('Dialogues')

  // when the older reload answers first
  await reloads[0].release(json(stored))

  // then Up is still ignored
  fireEvent.click(button('Up: Review'))
  expect(moves()).toHaveLength(0)

  // and after the newer one it sends
  await reloads[1].release(json(stored))
  fireEvent.click(button('Up: Review'))
  expect(moves()).toHaveLength(1)
})

test('[web-content-structure/R11-S14] An older delete reload answering late does not end a move that started after the newer one', async () => {
  setStored(vocabulary(), dialogues(), quiz(), review())
  const { reloads, route } = heldReloads(3)
  const position = held()
  backend({
    [DELETE('p1')]: removing('p1'),
    [DELETE('p2')]: removing('p2'),
    [MOVE('p4')]: () => position.response as unknown as Response,
    [`GET ${PARTS}`]: route,
  })
  open()
  await outline()
  await deletePart('Vocabulary')
  await deletePart('Dialogues')

  // when the newer reload answers, a move starts, and then the older answers
  await reloads[1].release(json(stored))
  fireEvent.click(button('Up: Review'))
  expect(moves()).toHaveLength(1)
  await reloads[0].release(json(stored))

  // then the move still holds the lock
  fireEvent.click(button('Up: Review'))
  fireEvent.click(button('Down: Quiz'))
  expect(moves()).toHaveLength(1)
})

test('[web-content-structure/R11-S14] A rename or a create while the delete reload is held leaves no lock behind', async () => {
  for (const change of ['rename', 'create']) {
    // given a delete whose reload is held
    setStored(vocabulary(), dialogues(), quiz())
    const { reloads, route } = heldReloads(1)
    backend({
      [DELETE('p2')]: removing('p2'),
      [MOVE('p3')]: moving('p3'),
      [PATCH('p1')]: () => json(item('p1', 'Words', 1)),
      [`POST ${PARTS}`]: () => json(item('p9', 'Homework', 3), 201),
      [`GET ${PARTS}`]: route,
    })
    const view = open()
    await outline()
    await deletePart('Dialogues')

    // when a part is renamed or created, which requests no list, and the reload answers
    if (change === 'rename') {
      await renamePart('Vocabulary', 'Words')
    } else {
      await openCreate()
      type('Homework')
      submit(en.parts.create.submit)
      await noDialog()
    }
    await reloads[0].release(json(stored))

    // then Up sends
    fireEvent.click(button('Up: Quiz'))
    expect(moves(), change).toHaveLength(1)
    view.unmount()
    cleanup()
    fetchMock.mockClear()
  }
})

test('[web-content-structure/R11-S14] The newest delete reload answering releases the lock when it failed and shows not-found on 404', async () => {
  for (const status of [500, 404]) {
    setStored(vocabulary(), dialogues(), quiz(), review())
    const { reloads, route } = heldReloads(2)
    backend({
      [DELETE('p1')]: removing('p1'),
      [DELETE('p2')]: removing('p2'),
      [MOVE('p4')]: moving('p4'),
      [`GET ${PARTS}`]: route,
    })
    const view = open()
    await outline()
    await deletePart('Vocabulary')
    await deletePart('Dialogues')
    await reloads[0].release(json(stored))

    await reloads[1].release(
      problem(status, status === 404 ? 'NOT_FOUND' : 'INTERNAL_ERROR'),
    )

    if (status === 404) {
      expect(await screen.findByText(en.parts.lessonNotFound)).toBeTruthy()
    } else {
      fireEvent.click(button('Up: Review'))
      expect(moves()).toHaveLength(1)
    }
    view.unmount()
    cleanup()
    fetchMock.mockClear()
  }
})

// The first of two gone parts: a delete or a rename answered 404. Up of the last part is
// ignored until the second one's reload has answered too.
async function goneTwice(change: 'delete' | 'rename') {
  setStored(vocabulary(), dialogues(), quiz(), review())
  const { reloads, route } = heldReloads(2)
  const gone =
    (id: string): Route =>
    () => {
      stored = numbered(stored.filter((part) => part.id !== id))
      return problem(404, 'NOT_FOUND')
    }
  backend({
    [DELETE('p1')]: gone('p1'),
    [DELETE('p2')]: gone('p2'),
    [PATCH('p1')]: gone('p1'),
    [PATCH('p2')]: gone('p2'),
    [MOVE('p4')]: moving('p4'),
    [`GET ${PARTS}`]: route,
  })
  open()
  await outline()
  for (const title of ['Vocabulary', 'Dialogues']) {
    if (change === 'delete') await deletePart(title)
    else await renamePart(title, 'Words')
  }

  await reloads[0].release(json(stored))
  fireEvent.click(button('Up: Review'))
  expect(moves()).toHaveLength(0)

  await reloads[1].release(json(stored))
  fireEvent.click(button('Up: Review'))
  expect(moves()).toHaveLength(1)
}

test('[web-content-structure/R12-S7] Up stays ignored until the newest reload after two deletes answered 404', async () => {
  await goneTwice('delete')
})

test('[web-content-structure/R11-S5] Up stays ignored until the newest reload after two renames answered 404', async () => {
  await goneTwice('rename')
})

test('[web-content-structure/R11-S10] Up stays ignored while "Try again" supersedes the list reload of a move', async () => {
  // given a failed reload, so the list alert offers "Try again"
  setStored(vocabulary(), dialogues(), quiz())
  const moved = held()
  const tried = held()
  let lists = 0
  backend({
    [MOVE('p2')]: moving('p2'),
    [MOVE('p3')]: moving('p3'),
    [`GET ${PARTS}`]: () => {
      lists++
      if (lists === 1) return json(stored)
      if (lists === 2) return problem(500, 'INTERNAL_ERROR')
      return (lists === 3 ? moved : tried).response as unknown as Response
    },
  })
  open()
  await outline()
  fireEvent.click(button('Down: Dialogues'))
  await within(main()).findByRole('alert')

  // when Up is pressed, its list reload is held, and "Try again" is pressed
  fireEvent.click(button('Up: Quiz'))
  await waitFor(() => expect(lists).toBe(3))
  fireEvent.click(within(main()).getByRole('button', { name: en.ui.tryAgain }))
  expect(lists).toBe(4)
  await moved.release(json(stored))

  // then Up is still ignored, and after the newer reload it sends
  fireEvent.click(button('Up: Quiz'))
  expect(moves()).toHaveLength(2)
  await tried.release(json(stored))
  fireEvent.click(button('Up: Quiz'))
  expect(moves()).toHaveLength(3)
})

function theory(id: string, position: number) {
  return {
    id,
    type: 'theory',
    title: null,
    payload: { text: 'Hello' },
    position,
    version: 1,
    createdAt: '',
    updatedAt: '',
  }
}

test('[web-content-items/R1-S32] A part created after the page loaded sends no items request', async () => {
  // given a loaded part and an items route for the new part that would answer 500
  setStored(vocabulary())
  backend({
    [`POST ${PARTS}`]: () => json(item('p9', 'Homework', 2), 201),
    [`GET ${PARTS}/p9/items`]: () => problem(500, 'INTERNAL_ERROR'),
  })
  open()
  await openCreate()
  type('Homework')

  // when the part is created
  submit(en.parts.create.submit)

  // then it appears and no items request is sent for it
  await noDialog()
  expect(titles()).toEqual(['Vocabulary', 'Homework'])
  expect(calls('GET', `${PARTS}/p9/items`)).toHaveLength(0)
  expect(calls('GET', `${PARTS}/p1/items`)).toHaveLength(1)
})

test('[web-content-items/R1-S33] A renamed or moved part keeps its items and its selected item', async () => {
  for (const action of ['rename', 'move']) {
    // given the item i2 of "Dialogues" in the address
    setStored(vocabulary(), dialogues(), quiz())
    backend({
      [`GET ${PARTS}/p2/items`]: () => json([theory('i1', 1), theory('i2', 2)]),
      [PATCH('p2')]: () => json(item('p2', 'Talks', 2)),
      [MOVE('p2')]: moving('p2'),
    })
    const view = open('?item=i2')
    await outline()

    // when the part is renamed, or moved down
    if (action === 'rename') {
      const { dialog } = await openRename('Dialogues')
      type('Talks')
      fireEvent.click(
        within(dialog).getByRole('button', { name: en.parts.rename.submit }),
      )
      await noDialog()
      await screen.findByRole('heading', { level: 2, name: 'Talks' })
    } else {
      fireEvent.click(button('Down: Dialogues'))
      await waitFor(() => expect(calls('GET', PARTS)).toHaveLength(2))
    }

    // then no items request is sent again and ?item is unchanged
    expect(calls('GET', `${PARTS}/p2/items`), action).toHaveLength(1)
    expect(seen.search, action).toBe('?item=i2')
    view.unmount()
    cleanup()
  }
})

test('[web-content-items/R1-S34] Deleting the part that holds the selected item clears the selection', async () => {
  // given the item i2 of "Dialogues" selected in the address
  setStored(vocabulary(), dialogues(), quiz())
  backend({
    [`GET ${PARTS}/p2/items`]: () => json([theory('i1', 1), theory('i2', 2)]),
    [DELETE('p2')]: removing('p2'),
  })
  open('?item=i2')
  await outline()
  // the items of every part have answered (no row shows them yet)
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  await openDelete('Dialogues')
  expect(seen.search).toBe('?item=i2')

  // when the part delete is confirmed
  submit(en.parts.delete.confirm)

  // then ?item is removed by replacing the entry
  await noDialog()
  expect(titles()).toEqual(['Vocabulary', 'Quiz'])
  await waitFor(() => expect(seen.search).toBe(''))
  expect(seen.type).toBe('REPLACE')
})

test('[web-content-items/R1-S34] A part deleted before its items answered leaves ?item to the unknown-id rule', async () => {
  // given ?item=i2 and the items request of "Dialogues" still held, the other parts answered
  setStored(vocabulary(), dialogues(), quiz())
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  backend({
    [`GET ${PARTS}/p2/items`]: async () => {
      await gate
      return json([theory('i1', 1), theory('i2', 2)])
    },
    [DELETE('p2')]: removing('p2'),
  })
  open('?item=i2')
  await outline()
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  await openDelete('Dialogues')
  expect(seen.search).toBe('?item=i2')

  // when the part delete is confirmed
  submit(en.parts.delete.confirm)

  // then the part has left the list and the id, found in no remaining part, is dropped
  // by replacing the entry although the deleted part's items never answered
  await noDialog()
  expect(titles()).toEqual(['Vocabulary', 'Quiz'])
  await waitFor(() => expect(seen.search).toBe(''))
  expect(seen.type).toBe('REPLACE')
  release()
})

test('[web-content-items/R8-S36] Deleting the part that holds the open item with unsaved changes asks no "Discard changes?" and takes the changes with it', async () => {
  // given at 80rem and wider the item i2 of "Dialogues" open with unsaved changes
  setStored(vocabulary(), dialogues(), quiz())
  backend({
    [`GET ${PARTS}/p2/items`]: () => json([theory('i1', 1), theory('i2', 2)]),
    [DELETE('p2')]: removing('p2'),
  })
  open('?item=i2')
  const text = await screen.findByRole<HTMLTextAreaElement>('textbox', {
    name: en.items.theory.textLabel,
  })
  fireEvent.change(text, { target: { value: 'Hello, typed' } })
  expect(text.value).toBe('Hello, typed')

  // when the teacher deletes "Dialogues" through its delete dialog
  const { dialog } = await openDelete('Dialogues')

  // then only the part's own dialog opens, whose text covers the item
  expect(screen.getAllByRole('dialog')).toEqual([dialog])
  expect(dialog.textContent).toContain(en.parts.delete.body)
  expect(
    within(dialog).queryByRole('button', { name: en.items.discard.confirm }),
  ).toBeNull()

  // when the delete is confirmed and answers 204
  submit(en.parts.delete.confirm)

  // then no "Discard changes?" opens after it, the selection is cleared as R1-S34 says, and
  // the typed text goes with the part
  await noDialog()
  expect(titles()).toEqual(['Vocabulary', 'Quiz'])
  await waitFor(() => expect(seen.search).toBe(''))
  expect(seen.type).toBe('REPLACE')
  await waitFor(() =>
    expect(
      within(screen.getByRole('region', { name: 'Item' })).getByText(
        en.items.editor.empty,
      ),
    ).toBeTruthy(),
  )
  expect(
    screen.queryByRole('textbox', { name: en.items.theory.textLabel }),
  ).toBe(null)
  expect(screen.queryByRole('dialog')).toBeNull()
})

// Three parts with items, so that no head is shown unless a source names its part.
function withItems() {
  setStored(vocabulary(), dialogues(), quiz())
  return {
    [`GET ${PARTS}/p1/items`]: () => json([theory('a1', 1)]),
    [`GET ${PARTS}/p2/items`]: () => json([theory('b1', 1)]),
    [`GET ${PARTS}/p3/items`]: () => json([theory('c1', 1)]),
  }
}

// `hidden: true` reaches the page under an open dialog; a button of a head that is not
// revealed also exists, so it is left out here.
const headButton = (word: string, title: string) => {
  const found = screen.queryByRole<HTMLButtonElement>('button', {
    name: `${word}: ${title}`,
    hidden: true,
  })
  return found?.closest('[data-head-actions][aria-hidden="true"]')
    ? null
    : found
}

// Keyboard focus enters the first row of "Dialogues" and Shift+Tab then reaches a head button:
// the head is shown by that focus alone.
async function revealByKeyboard(word: string) {
  await outline()
  await waitFor(() => expect(screen.queryByText(en.ui.loading)).toBeNull())
  expect(headButton('Rename', 'Dialogues')).toBeNull()
  const rows = within(
    screen.getByRole('list', { name: 'Items in “Dialogues”' }),
  ).getAllByRole('button')
  act(() => rows[0].focus())
  const target = headButton(word, 'Dialogues')!
  act(() => target.focus())
  return target
}

test('[web-content-structure/R9-S34] A rename dialog opened from a head shown by keyboard focus keeps the head, and Cancel and Escape return focus to "Rename"', async () => {
  for (const close of ['Cancel', 'Escape']) {
    // given a head shown only by keyboard focus, on "Rename"
    backend(withItems())
    const view = open()
    const rename = await revealByKeyboard('Rename')

    // when Enter opens the dialog and focus moves into it
    fireEvent.click(rename)
    const dialog = await screen.findByRole('dialog')
    await waitFor(() =>
      expect(dialog.contains(document.activeElement)).toBe(true),
    )

    // then the head stays rendered while the dialog is open
    expect(headButton('Rename', 'Dialogues')).toBe(rename)
    expect(headButton('Delete', 'Dialogues')).toBeTruthy()

    // when the dialog is cancelled, or closed by Escape
    if (close === 'Cancel') {
      fireEvent.click(
        within(dialog).getByRole('button', { name: en.parts.create.cancel }),
      )
    } else {
      escape()
    }

    // then it closes and focus returns to the same "Rename", which still exists
    await noDialog()
    await focusIs(() => headButton('Rename', 'Dialogues'))
    expect(document.activeElement).toBe(rename)
    expect(rename.isConnected).toBe(true)
    view.unmount()
    cleanup()
  }
})

test('[web-content-structure/R9-S35] A delete dialog opened from a head shown by keyboard focus keeps the head, and Keep part and Escape return focus to "Delete"', async () => {
  for (const close of ['Keep part', 'Escape']) {
    // given a head shown only by keyboard focus, on "Delete"
    backend(withItems())
    const view = open()
    const del = await revealByKeyboard('Delete')

    // when Enter opens the dialog
    fireEvent.click(del)
    const dialog = await screen.findByRole('dialog')
    await waitFor(() =>
      expect(dialog.contains(document.activeElement)).toBe(true),
    )

    // then the head stays rendered while the dialog is open
    expect(headButton('Delete', 'Dialogues')).toBe(del)

    // when "Keep part" is activated, or Escape pressed
    if (close === 'Keep part') {
      fireEvent.click(
        within(dialog).getByRole('button', { name: en.parts.delete.cancel }),
      )
    } else {
      escape()
    }

    // then focus returns to that part's "Delete", which still exists
    await noDialog()
    await focusIs(() => headButton('Delete', 'Dialogues'))
    expect(document.activeElement).toBe(del)
    view.unmount()
    cleanup()
  }
})

test('[web-content-structure/R9-S36] A part moved by keyboard from a head shown by focus keeps the head during and after the request', async () => {
  // given a head shown only by keyboard focus, on "Down", and a move that is held
  const routes = withItems()
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  backend({
    ...routes,
    [MOVE('p2')]: async (init) => {
      await gate
      return moving('p2')(init)
    },
  })
  open()
  const down = await revealByKeyboard('Down')

  // when Enter presses "Down"
  fireEvent.click(down)

  // then the head stays rendered while the request runs, with focus kept on the button
  await waitFor(() =>
    expect(calls('PATCH', `${PARTS}/p2/position`)).toHaveLength(1),
  )
  act(() => document.querySelector<HTMLElement>('main')!.focus())
  expect(headButton('Down', 'Dialogues')).toBe(down)
  act(() => release())
  await waitFor(() => expect(calls('GET', PARTS)).toHaveLength(2))
  await waitFor(() =>
    expect(titles()).toEqual(['Vocabulary', 'Quiz', 'Dialogues']),
  )

  // and after the request the head is still shown and the pressed button has focus
  expect(headButton('Down', 'Dialogues')).toBeTruthy()
  await focusIs(() => headButton('Up', 'Dialogues'))
  expect(document.activeElement).toBe(headButton('Up', 'Dialogues'))

  // and once focus is in another part the head stays, until an action is done in another part
  const quizRow = within(
    screen.getByRole('list', { name: 'Items in “Quiz”' }),
  ).getAllByRole('button')[0]
  act(() => quizRow.focus())
  expect(headButton('Delete', 'Dialogues')).toBeTruthy()
  expect(headButton('Delete', 'Quiz')).toBeTruthy()
  fireEvent.click(button('Up: Quiz'))
  await waitFor(() => expect(calls('GET', PARTS)).toHaveLength(3))
  expect(headButton('Delete', 'Dialogues')).toBeNull()
})

// The affected-student count in the part delete dialog (R13-R15).

const IMPACT = (id: string) => `${PARTS}/${id}/delete-impact`

function impactCalls() {
  return fetchMock.mock.calls.filter((call: unknown[]) =>
    String(call[0]).endsWith('/delete-impact'),
  )
}

function deleteCalls() {
  return fetchMock.mock.calls.filter(
    (call: unknown[]) =>
      (call[1] as RequestInit | undefined)?.method === 'DELETE',
  )
}

function partLine(count: number) {
  return count === 1
    ? '1\u00a0student loses access to this part, and the answers in it are deleted.'
    : `${count}\u00a0students lose access to this part, and the answers in it are deleted.`
}

function paragraphs(dialog: HTMLElement) {
  return [...dialog.querySelectorAll('p')].map((p) => p.textContent)
}

function keepOf(dialog: HTMLElement) {
  return within(dialog).getByRole<HTMLButtonElement>('button', {
    name: en.parts.delete.cancel,
  })
}

function confirmOf(dialog: HTMLElement) {
  return within(dialog).getByRole<HTMLButtonElement>('button', {
    name: /^(Delete part|Deleting…)$/,
  })
}

function lineOf(dialog: HTMLElement) {
  return within(dialog).getByRole('status').textContent
}

// Lets every answer that has arrived run to its end.
function settle() {
  return act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))
}

// Count requests that wait until the test answers them, one entry per request.
function heldCounts() {
  const answers: Array<(response: Response | Promise<Response>) => void> = []
  const signals: Array<AbortSignal | null | undefined> = []
  return {
    route: ((init: RequestInit) => {
      signals.push(init.signal)
      return new Promise<Response>((resolve) => answers.push(resolve))
    }) as Route,
    answer: async (index: number, response: Response | Promise<Response>) => {
      answers[index](response)
      await settle()
    },
    signals,
    get sent() {
      return answers.length
    },
  }
}

async function confirmAndWaitBusy(dialog: HTMLElement) {
  fireEvent.click(confirmOf(dialog))
  await within(dialog).findByRole('button', {
    name: en.parts.delete.confirming,
  })
}

test('[web-content-structure/R13-S1] While the count loads the dialog says so and Delete stays enabled', async () => {
  setStored(vocabulary(), quiz())
  const counts = heldCounts()
  backend({ [`GET ${IMPACT('p3')}`]: counts.route })
  open()
  await outline()
  const { dialog } = await openDelete('Quiz')

  expect(impactCalls()).toHaveLength(1)
  expect(calls('GET', IMPACT('p3'))).toHaveLength(1)
  expect(deleteCalls()).toHaveLength(0)
  expect(paragraphs(dialog)).toEqual([
    en.parts.delete.body,
    en.deleteImpact.loading,
  ])
  const [body, line] = [...dialog.querySelectorAll('p')]
  expect(line.className).toBe(body.className)
  expect(line.parentElement?.getAttribute('role')).toBe('status')
  expect(line.parentElement?.querySelector('svg')).toBeNull()
  expect(within(dialog).queryByRole('alert')).toBeNull()
  const confirm = confirmOf(dialog)
  expect(
    line.compareDocumentPosition(confirm) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(confirm.disabled).toBe(false)
  expect(confirm.getAttribute('aria-busy')).toBeNull()
  await focusIs(() => keepOf(dialog))
  expect([...dialog.querySelectorAll('[class*="danger"]')]).toEqual([confirm])
})

test('[web-content-structure/R13-S2] The count is shown in the line', async () => {
  setStored(vocabulary(), quiz())
  const counts = heldCounts()
  backend({ [`GET ${IMPACT('p3')}`]: counts.route })
  open()
  await outline()
  const { dialog } = await openDelete('Quiz')
  await focusIs(() => keepOf(dialog))

  await counts.answer(0, json({ affectedStudents: 3 }))

  expect(lineOf(dialog)).toBe(partLine(3))
  expect(paragraphs(dialog)).toEqual([en.parts.delete.body, partLine(3)])
  expect(
    within(dialog).getByRole('heading', { name: 'Delete “Quiz”?' }),
  ).toBeTruthy()
  expect(confirmOf(dialog).disabled).toBe(false)
  expect(focused()).toBe(keepOf(dialog))
})

test('[web-content-structure/R13-S3] One student and several students in English', async () => {
  setStored(vocabulary(), quiz())
  const answers = [1, 2]
  backend({
    [`GET ${IMPACT('p3')}`]: () =>
      json({ affectedStudents: answers[impactCalls().length - 1] }),
  })
  open()
  await outline()
  for (const count of answers) {
    const { dialog } = await openDelete('Quiz')
    await waitFor(() => expect(lineOf(dialog)).toBe(partLine(count)))
    fireEvent.click(keepOf(dialog))
    await noDialog()
  }
  expect(partLine(1)).toBe(
    '1\u00a0student loses access to this part, and the answers in it are deleted.',
  )
})

test('[web-content-structure/R13-S4] The Russian plural forms', async () => {
  const { default: i18n } = await import('../i18n')
  await i18n.changeLanguage('ru')
  try {
    const forms: Array<[number, string]> = [
      [1, 'ученик потеряет'],
      [21, 'ученик потеряет'],
      [2, 'ученика потеряют'],
      [3, 'ученика потеряют'],
      [4, 'ученика потеряют'],
      [22, 'ученика потеряют'],
      [5, 'учеников потеряют'],
      [11, 'учеников потеряют'],
      [12, 'учеников потеряют'],
      [14, 'учеников потеряют'],
    ]
    const answers: Array<() => Response | Promise<Response>> = [
      ...forms.map(
        ([count]) =>
          () =>
            json({ affectedStudents: count }),
      ),
      () => new Promise<Response>(() => undefined),
      () => problem(500, 'INTERNAL_ERROR'),
    ]
    setStored(item('p1', 'Словарь', 1), item('p3', 'Тест', 2))
    backend({
      'GET teacher/courses/c1/lessons': () =>
        json([item('l1', 'Приветствия', 1)]),
      [`GET ${IMPACT('p3')}`]: () => answers[impactCalls().length - 1](),
    })
    open()
    await screen.findByRole('list', { name: 'Части' })
    const expected = [
      ...forms.map(
        ([count, words]) =>
          `${count}\u00a0${words} доступ к части, а ответы в ней будут удалены.`,
      ),
      'Подсчёт учеников…',
      'Не удалось подсчитать учеников, которые это видят.',
    ]
    for (const text of expected) {
      fireEvent.click(
        await screen.findByRole('button', { name: 'Удалить: Тест' }),
      )
      const dialog = await screen.findByRole('dialog')
      await waitFor(() => expect(lineOf(dialog)).toBe(text))
      expect(dialog.textContent).not.toMatch(/[A-Za-z]/)
      fireEvent.click(
        within(dialog).getByRole('button', { name: 'Оставить часть' }),
      )
      await noDialog()
    }
  } finally {
    await i18n.changeLanguage('en')
  }
})

test('[web-content-structure/R13-S5] No affected student, no line', async () => {
  setStored(vocabulary(), quiz())
  backend()
  open()
  await outline()
  const { dialog } = await openDelete('Quiz')

  await waitFor(() =>
    expect(paragraphs(dialog)).toEqual([en.parts.delete.body]),
  )
  expect(calls('GET', IMPACT('p3'))).toHaveLength(1)
  expect(within(dialog).getByRole('status').childNodes).toHaveLength(0)
  expect(confirmOf(dialog).disabled).toBe(false)
  await focusIs(() => keepOf(dialog))
})

test('[web-content-structure/R13-S6] A failed count says so and does not block the delete', async () => {
  const failures: Array<[string, () => Response | Promise<Response>]> = [
    ['500', () => problem(500, 'INTERNAL_ERROR')],
    ['403', () => problem(403, 'FORBIDDEN')],
    ['network', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['{}', () => json({})],
    ['-1', () => json({ affectedStudents: -1 })],
    ['"3"', () => json({ affectedStudents: '3' })],
    ['1.5', () => json({ affectedStudents: 1.5 })],
  ]
  for (const [name, failure] of failures) {
    setStored(vocabulary(), dialogues(), quiz())
    backend({
      [`GET ${IMPACT('p2')}`]: failure,
      [DELETE('p2')]: removing('p2'),
    })
    const view = open()
    await outline()
    const { dialog } = await openDelete('Dialogues')

    await waitFor(() =>
      expect(lineOf(dialog), name).toBe(en.deleteImpact.failed),
    )
    const [body, line] = [...dialog.querySelectorAll('p')]
    expect(line.className).toBe(body.className)
    expect(line.parentElement?.querySelector('svg')).toBeNull()
    expect(within(dialog).queryByRole('alert')).toBeNull()
    expect([...dialog.querySelectorAll('[class*="danger"]')]).toEqual([
      confirmOf(dialog),
    ])
    await settle()
    expect(impactCalls(), name).toHaveLength(1)
    expect(confirmOf(dialog).disabled).toBe(false)
    expect(focused()).toBe(keepOf(dialog))

    fireEvent.click(confirmOf(dialog))
    await noDialog()
    expect(deleteCalls()).toHaveLength(1)
    expect(within(main()).getByRole('status').textContent).toBe(
      'Part “Dialogues” deleted.',
    )
    await focusIs(() => head('Quiz'))
    view.unmount()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R13-S7] The line is announced once in a polite status region', async () => {
  const runs: Array<[string, () => Response, string]> = [
    ['count', () => json({ affectedStudents: 3 }), partLine(3)],
    ['failed', () => problem(500, 'INTERNAL_ERROR'), en.deleteImpact.failed],
    ['zero', () => json({ affectedStudents: 0 }), ''],
  ]
  for (const [name, answer, text] of runs) {
    setStored(vocabulary(), quiz())
    const counts = heldCounts()
    backend({ [`GET ${IMPACT('p3')}`]: counts.route })
    const view = open()
    await outline()
    const { dialog } = await openDelete('Quiz')
    expect(screen.getByRole('dialog', { name: 'Delete “Quiz”?' })).toBe(dialog)
    expect(dialog.hasAttribute('aria-describedby')).toBe(false)
    const [region] = within(dialog).getAllByRole('status')
    expect(within(dialog).getAllByRole('status')).toHaveLength(1)
    expect(region.textContent).toBe(en.deleteImpact.loading)
    expect(region.getAttribute('aria-live')).not.toBe('assertive')
    expect(within(dialog).queryByRole('alert')).toBeNull()
    await focusIs(() => keepOf(dialog))
    const texts: string[] = []
    const observer = new MutationObserver(() => texts.push(region.textContent))
    observer.observe(region, {
      childList: true,
      subtree: true,
      characterData: true,
    })

    await counts.answer(0, answer())
    await settle()
    observer.disconnect()

    expect(texts, name).toEqual([text])
    expect(within(dialog).getAllByRole('status')).toEqual([region])
    expect(region.textContent).toBe(text)
    if (name === 'zero') expect(region.querySelector('p')).toBeNull()
    expect(within(dialog).queryByRole('alert')).toBeNull()
    expect(focused()).toBe(keepOf(dialog))
    view.unmount()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R14-S1] Delete pressed while the count loads, and the delete succeeds', async () => {
  for (const run of ['count after', '404 after', '404 while held']) {
    setStored(vocabulary(), dialogues(), quiz())
    const counts = heldCounts()
    const removal = held()
    backend({
      [`GET ${IMPACT('p2')}`]: counts.route,
      [DELETE('p2')]: () => removal.response as unknown as Response,
    })
    const view = open()
    await outline()
    const { dialog } = await openDelete('Dialogues')
    await confirmAndWaitBusy(dialog)
    if (run === '404 while held') {
      await counts.answer(0, problem(404, 'NOT_FOUND'))
    }
    expect(lineOf(dialog), run).toBe(en.deleteImpact.loading)

    await removal.release(removing('p2')({}) as Response)
    await noDialog()
    if (run === 'count after') {
      await counts.answer(0, json({ affectedStudents: 3 }))
    }
    if (run === '404 after') {
      await counts.answer(0, problem(404, 'NOT_FOUND'))
    }
    await settle()

    expect(deleteCalls(), run).toHaveLength(1)
    expect(titles()).toEqual(['Vocabulary', 'Quiz'])
    expect(within(main()).getByRole('status').textContent).toBe(
      'Part “Dialogues” deleted.',
    )
    expect(screen.queryByText(en.parts.errors.gone)).toBeNull()
    expect(screen.queryByText(partLine(3))).toBeNull()
    await focusIs(() => head('Quiz'))
    view.unmount()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R14-S2] Delete pressed while the count loads, and the delete fails', async () => {
  const runs: Array<[string, () => Response, string]> = [
    ['count while deleting', () => json({ affectedStudents: 3 }), partLine(3)],
    [
      '500 while deleting',
      () => problem(500, 'INTERNAL_ERROR'),
      en.deleteImpact.failed,
    ],
    [
      'count after the failure',
      () => json({ affectedStudents: 3 }),
      partLine(3),
    ],
  ]
  for (const [run, answer, text] of runs) {
    setStored(vocabulary(), dialogues(), quiz())
    const counts = heldCounts()
    const removal = held()
    let removals = 0
    backend({
      [`GET ${IMPACT('p2')}`]: counts.route,
      [DELETE('p2')]: () =>
        ++removals === 1
          ? (removal.response as unknown as Response)
          : problem(500, 'INTERNAL_ERROR'),
    })
    const view = open()
    await outline()
    const { dialog } = await openDelete('Dialogues')
    await confirmAndWaitBusy(dialog)
    if (run !== 'count after the failure') {
      await counts.answer(0, answer())
    }
    expect(lineOf(dialog), run).toBe(en.deleteImpact.loading)

    await removal.release(problem(500, 'INTERNAL_ERROR'))
    expect((await within(dialog).findByRole('alert')).textContent).toBe(
      en.errors.INTERNAL_ERROR,
    )
    await focusIs(() => keepOf(dialog))
    if (run === 'count after the failure') {
      expect(lineOf(dialog)).toBe(en.deleteImpact.loading)
      await counts.answer(0, answer())
    }
    await waitFor(() => expect(lineOf(dialog), run).toBe(text))
    const line = within(dialog).getByRole('status')
    const banner = within(dialog).getByRole('alert')
    const body = within(dialog).getByText(en.parts.delete.body)
    expect(
      body.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      line.compareDocumentPosition(confirmOf(dialog)) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      confirmOf(dialog).compareDocumentPosition(banner) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(confirmOf(dialog).disabled).toBe(false)
    expect(focused()).toBe(keepOf(dialog))

    fireEvent.click(confirmOf(dialog))
    await waitFor(() => expect(deleteCalls()).toHaveLength(2))
    await settle()
    expect(impactCalls()).toHaveLength(1)
    view.unmount()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R14-S3] A count 404 held during a failed delete runs the gone path once', async () => {
  setStored(vocabulary(), dialogues(), quiz())
  const counts = heldCounts()
  const removal = held()
  backend({
    [`GET ${IMPACT('p2')}`]: counts.route,
    [DELETE('p2')]: () => removal.response as unknown as Response,
  })
  open()
  await outline()
  const { dialog } = await openDelete('Dialogues')
  await confirmAndWaitBusy(dialog)
  // the part was deleted in another tab
  stored = numbered(stored.filter((part) => part.id !== 'p2'))
  await counts.answer(0, problem(404, 'NOT_FOUND'))
  expect(screen.queryByText(en.parts.errors.gone)).toBeNull()

  await removal.release(problem(500, 'INTERNAL_ERROR'))

  await noDialog()
  expect((await within(main()).findByRole('alert')).textContent).toBe(
    en.parts.errors.gone,
  )
  await waitFor(() => expect(calls('GET', PARTS)).toHaveLength(2))
  expect(screen.getAllByText(en.parts.errors.gone)).toHaveLength(1)
  expect(screen.queryByText(en.errors.INTERNAL_ERROR)).toBeNull()
  expect(deleteCalls()).toHaveLength(1)
  expect(titles()).toEqual(['Vocabulary', 'Quiz'])
  await focusIs(() => head('Quiz'))
})

test('[web-content-structure/R14-S4] A delete answered 404 runs one gone flow', async () => {
  for (const run of ['count 404 after', 'count 404 while held']) {
    setStored(vocabulary(), dialogues(), quiz())
    const counts = heldCounts()
    const removal = held()
    backend({
      [`GET ${IMPACT('p2')}`]: counts.route,
      [DELETE('p2')]: () => removal.response as unknown as Response,
    })
    const view = open()
    await outline()
    const { dialog } = await openDelete('Dialogues')
    await confirmAndWaitBusy(dialog)
    stored = numbered(stored.filter((part) => part.id !== 'p2'))
    if (run === 'count 404 while held') {
      await counts.answer(0, problem(404, 'NOT_FOUND'))
    }
    await removal.release(problem(404, 'NOT_FOUND'))
    await noDialog()
    if (run === 'count 404 after') {
      await counts.answer(0, problem(404, 'NOT_FOUND'))
    }
    expect((await within(main()).findByRole('alert')).textContent).toBe(
      en.parts.errors.gone,
    )
    await settle()
    expect(screen.getAllByText(en.parts.errors.gone), run).toHaveLength(1)
    expect(calls('GET', PARTS), run).toHaveLength(2)
    expect(titles()).toEqual(['Vocabulary', 'Quiz'])
    view.unmount()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R14-S5] A count that answers after the dialog closed is dropped', async () => {
  for (const close of ['keep', 'escape', 'close']) {
    for (const late of ['count', '404']) {
      setStored(vocabulary(), dialogues(), quiz())
      const counts = heldCounts()
      backend({ [`GET ${IMPACT('p2')}`]: counts.route })
      const view = open()
      await outline()
      const { dialog, opener } = await openDelete('Dialogues')
      if (close === 'keep') fireEvent.click(keepOf(dialog))
      if (close === 'escape') escape()
      if (close === 'close') {
        fireEvent.click(
          within(dialog).getByRole('button', { name: en.ui.closeDialog }),
        )
      }
      await noDialog()
      expect(counts.signals[0]?.aborted, close).toBe(true)

      await counts.answer(
        0,
        late === 'count'
          ? json({ affectedStudents: 3 })
          : problem(404, 'NOT_FOUND'),
      )

      expect(screen.queryByRole('dialog')).toBeNull()
      expect(within(main()).queryByRole('alert')).toBeNull()
      expect(statusTexts(within(main()))).toEqual([])
      expect(deleteCalls()).toHaveLength(0)
      expect(calls('GET', PARTS)).toHaveLength(1)
      expect(titles()).toEqual(['Vocabulary', 'Dialogues', 'Quiz'])
      await focusIs(() => opener)
      view.unmount()
      cleanup()
      fetchMock.mockReset()
    }
  }
})

test('[web-content-structure/R14-S6] A stale answer never shows in another dialog', async () => {
  for (const first of ['count', '404']) {
    setStored(vocabulary(), quiz())
    const vocabularyCounts = heldCounts()
    const quizCounts = heldCounts()
    backend({
      [`GET ${IMPACT('p1')}`]: vocabularyCounts.route,
      [`GET ${IMPACT('p3')}`]: quizCounts.route,
    })
    const view = open()
    await outline()
    const one = await openDelete('Vocabulary')
    fireEvent.click(keepOf(one.dialog))
    await noDialog()
    const { dialog } = await openDelete('Quiz')

    await vocabularyCounts.answer(
      0,
      first === 'count'
        ? json({ affectedStudents: 3 })
        : problem(404, 'NOT_FOUND'),
    )
    expect(screen.getByRole('dialog')).toBe(dialog)
    expect(lineOf(dialog)).toBe(en.deleteImpact.loading)
    await quizCounts.answer(0, json({ affectedStudents: 1 }))

    expect(lineOf(dialog)).toBe(partLine(1))
    expect(vocabularyCounts.sent + quizCounts.sent).toBe(2)
    expect(screen.queryByText(partLine(3))).toBeNull()
    expect(screen.queryByText(en.parts.errors.gone)).toBeNull()
    expect(within(main()).queryByRole('alert')).toBeNull()
    expect(titles()).toEqual(['Vocabulary', 'Quiz'])
    expect(calls('GET', PARTS)).toHaveLength(1)
    view.unmount()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R14-S7] Reopening the same dialog reads the count again', async () => {
  for (const run of ['answered', 'still held']) {
    setStored(vocabulary(), quiz())
    const counts = heldCounts()
    backend({ [`GET ${IMPACT('p3')}`]: counts.route })
    const view = open()
    await outline()
    let { dialog } = await openDelete('Quiz')
    if (run === 'answered') {
      await counts.answer(0, json({ affectedStudents: 3 }))
      expect(lineOf(dialog)).toBe(partLine(3))
    }
    fireEvent.click(keepOf(dialog))
    await noDialog()
    ;({ dialog } = await openDelete('Quiz'))

    expect(counts.sent).toBe(2)
    expect(lineOf(dialog)).toBe(en.deleteImpact.loading)
    if (run === 'still held') {
      await counts.answer(0, json({ affectedStudents: 3 }))
      expect(lineOf(dialog)).toBe(en.deleteImpact.loading)
    }
    await counts.answer(1, json({ affectedStudents: 0 }))
    expect(paragraphs(dialog)).toEqual([en.parts.delete.body])
    expect(lineOf(dialog)).toBe('')
    view.unmount()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R15-S2] A part whose count answers 404 is already gone', async () => {
  // "Dialogues" was deleted in another tab
  setStored(vocabulary(), dialogues(), quiz())
  backend({
    [`GET ${IMPACT('p2')}`]: () => {
      stored = numbered(stored.filter((part) => part.id !== 'p2'))
      return problem(404, 'NOT_FOUND')
    },
  })
  const view = open()
  await outline()
  fireEvent.click(
    await screen.findByRole('button', { name: 'Delete: Dialogues' }),
  )

  await noDialog()
  expect((await within(main()).findByRole('alert')).textContent).toBe(
    en.parts.errors.gone,
  )
  await waitFor(() => expect(calls('GET', PARTS)).toHaveLength(2))
  expect(deleteCalls()).toHaveLength(0)
  expect(titles()).toEqual(['Vocabulary', 'Quiz'])
  await focusIs(() => head('Quiz'))
  view.unmount()
  cleanup()

  // the whole lesson is gone: the reloaded list answers 404
  setStored(vocabulary(), dialogues())
  let lists = 0
  backend({
    [`GET ${IMPACT('p2')}`]: () => problem(404, 'NOT_FOUND'),
    [`GET ${PARTS}`]: () =>
      ++lists === 1 ? json(stored) : problem(404, 'NOT_FOUND'),
  })
  open()
  await outline()
  fireEvent.click(
    await screen.findByRole('button', { name: 'Delete: Dialogues' }),
  )
  expect(await screen.findByText(en.parts.lessonNotFound)).toBeTruthy()
  expect(deleteCalls()).toHaveLength(0)
  await focusIs(h1)
})

test('[web-content-structure/R15-S5] The session ends during the count read', async () => {
  setStored(vocabulary(), quiz())
  const counts = heldCounts()
  backend({ [`GET ${IMPACT('p3')}`]: counts.route })
  open()
  await outline()
  const { dialog } = await openDelete('Quiz')
  const failedShown: boolean[] = []
  const observer = new MutationObserver(() =>
    failedShown.push(
      document.body.textContent?.includes(en.deleteImpact.failed) ?? false,
    ),
  )
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  })
  expect(lineOf(dialog)).toBe(en.deleteImpact.loading)

  await counts.answer(0, problem(401, 'UNAUTHENTICATED'))

  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
  expect(screen.getByRole('heading', { name: en.login.title })).toBeTruthy()
  observer.disconnect()
  expect(failedShown).not.toContain(true)
  expect(deleteCalls()).toHaveLength(0)
})

test('[web-client/R31-S7] The part status is in the page before its message', async () => {
  // given the outline with an empty status region
  setStored(vocabulary(), dialogues())
  backend({ [DELETE('p2')]: removing('p2') })
  open()
  await outline()
  const before = emptyStatuses(within(main()))
  expect(before).not.toHaveLength(0)

  // when a part is deleted
  await openDelete('Dialogues')
  submit(en.parts.delete.confirm)

  // then an element that was there holds the message
  const message = await within(main()).findByText('Part “Dialogues” deleted.')
  expect(before).toContain(message.closest('[role="status"]'))
})

test('[web-auth/R2-S10] A refused part move by the same role shows one alert and reloads the list', async () => {
  // given a move answered 403 FORBIDDEN, and the current user still a teacher
  setStored(vocabulary(), dialogues(), quiz())
  backend({ [MOVE('p2')]: () => problem(403, 'FORBIDDEN') })
  open()
  await outline()

  // when
  fireEvent.click(button('Down: Dialogues'))

  // then
  await waitFor(() => expect(calls('GET', PARTS)).toHaveLength(2))
  await focusIs(() => button('Down: Dialogues'))
  expect(calls('GET', 'me')).toHaveLength(2)
  expect(within(main()).getAllByRole('alert')).toHaveLength(1)
  expect(within(main()).getByRole('alert').textContent).toBe(en.errors.generic)
  expect(button('Down: Dialogues').disabled).toBe(false)
})
