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
import { MemoryRouter, useLocation, useNavigate } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import { waitForFocus } from '../test-focus'
import { statusTexts } from '../test-status'

// The checkbox "Hidden from students" of the editor head (web-content-items R23): its call,
// the pending state and what the page shows after a success. Every held request is released
// by the test.

vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const fetchMock = vi.fn()
const realMatchMedia = window.matchMedia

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
  // 80rem and wider: the rail, the tree in place and the editor pane.
  window.matchMedia = (query: string) =>
    ({
      media: query,
      onchange: null,
      matches: /min-width: \d+rem/.test(query),
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  reset()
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

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

type Stored = {
  id: string
  type: string
  title: string | null
  payload: unknown
  position: number
  version: number
  createdAt: string
  updatedAt: string
  teacherOnly: boolean
}

function theory(id: string, text: string, teacherOnly = false): Stored {
  return {
    id,
    type: 'theory',
    title: null,
    payload: { text },
    position: 1,
    version: 1,
    createdAt: '',
    updatedAt: '',
    teacherOnly,
  }
}

const row = (id: string, title: string, position: number) => ({
  id,
  title,
  position,
  createdAt: '',
  updatedAt: '',
})

const PARTS = 'teacher/courses/c1/lessons/l1/parts'
const itemsKey = (partId: string) => `GET ${PARTS}/${partId}/items`
const itemPath = (partId: string, itemId: string) =>
  `${PARTS}/${partId}/items/${itemId}`
const hideKey = (method: 'PUT' | 'DELETE', itemId: string, partId = 'p1') =>
  `${method} ${itemPath(partId, itemId)}/teacher-only`

type Route = (init: RequestInit) => Response | Promise<Response>

// The items of each part as the backend holds them, and the routes by "METHOD path".
let stored: Record<string, Stored[]>
let routes: Record<string, Route>

const listOf = (partId: string) =>
  stored[partId].map((item, index) => ({ ...item, position: index + 1 }))

const find = (itemId: string) =>
  Object.values(stored)
    .flat()
    .find((item) => item.id === itemId)!

// The backend's answer to the checkbox: the item with the new flag.
function hide(itemId: string, teacherOnly: boolean): Route {
  return () => {
    const item = find(itemId)
    item.teacherOnly = teacherOnly
    return json(item)
  }
}

function reset() {
  stored = { p1: [], p2: [] }
  routes = {
    'GET me': () =>
      json({
        id: '1',
        name: 'Anna Smith',
        email: 'anna@example.com',
        role: 'TEACHER',
        timeZone: 'UTC',
      }),
    'GET teacher/courses/c1': () =>
      json({
        id: 'c1',
        title: 'English B1',
        instructionLanguage: 'en',
        targetLanguage: null,
      }),
    'GET teacher/courses?page=0&size=100': () =>
      json({
        items: [
          {
            id: 'c1',
            title: 'English B1',
            instructionLanguage: 'en',
            targetLanguage: null,
          },
        ],
        total: 1,
      }),
    'GET teacher/courses/c1/lessons': () =>
      json([row('l1', 'Greetings', 1), row('l2', 'At the market', 2)]),
    [`GET ${PARTS}`]: () =>
      json([row('p1', 'Vocabulary', 1), row('p2', 'Dialogues', 2)]),
    [itemsKey('p1')]: () => json(listOf('p1')),
    [itemsKey('p2')]: () => json(listOf('p2')),
  }
  fetchMock.mockImplementation((url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    const route = routes[key]
    return Promise.resolve(route ? route(init) : problem(500, 'INTERNAL_ERROR'))
  })
}

// A request that answers when `release` is called.
function held(answer: Route) {
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  return {
    route: (async (init) => {
      await gate
      return answer(init)
    }) as Route,
    release: () => act(async () => release()),
  }
}

const calls = () => fetchMock.mock.calls as [string, RequestInit | undefined][]
const writes = () =>
  calls().filter(([, init]) => (init?.method ?? 'GET') !== 'GET')
const hideCalls = () =>
  calls().filter(([url]) => String(url).endsWith('/teacher-only'))

// The address as last rendered.
let address = { pathname: '', search: '' }
let go: (to: string) => unknown = () => undefined

function Probe() {
  const location = useLocation()
  const navigate = useNavigate()
  useLayoutEffect(() => {
    address = location
    go = navigate
  })
  return null
}

function open(itemId: string | null = null) {
  const query = itemId === null ? '' : `?item=${itemId}`
  return render(
    <MemoryRouter initialEntries={[`/teacher/courses/c1/lessons/l1${query}`]}>
      <App />
      <Probe />
    </MemoryRouter>,
  )
}

const pane = () => screen.getByRole('region', { name: en.items.editor.label })
const box = () =>
  within(pane()).getByRole<HTMLInputElement>('checkbox', {
    name: en.items.hidden.label,
  })
const noBox = () =>
  within(pane()).queryByRole('checkbox', { name: en.items.hidden.label })
const findBox = () =>
  waitFor(() => {
    expect(box()).toBeTruthy()
    return box()
  })
const heading = () => within(pane()).getByRole('heading', { level: 2 })
// The head with its last row: the parent of the block that holds the heading.
const headBlock = () => box().closest('label')!.parentElement!.parentElement!
// The badge's words in the head, not those of the checkbox's own label.
const headBadge = () =>
  within(pane())
    .queryAllByText(en.items.hidden.label)
    .filter((element) => element.closest('label') === null)
const previewLine = () => within(pane()).queryByText(en.items.hidden.preview)
const saving = () => within(pane()).queryByText(en.items.editor.saving)
const itemRow = (itemId: string) =>
  document.querySelector<HTMLButtonElement>(`[data-item-id="${itemId}"]`)!
const rowBadge = (itemId: string) =>
  within(itemRow(itemId)).queryByText(en.items.hidden.label)
const rowName = (itemId: string) => itemRow(itemId).getAttribute('aria-label')
const button = (name: string | RegExp) =>
  within(pane()).getByRole<HTMLButtonElement>('button', { name })
const titleField = () =>
  within(pane()).getByRole<HTMLInputElement>('textbox', {
    name: en.items.editor.titleLabel,
  })
const textField = () =>
  within(pane()).getByRole<HTMLTextAreaElement>('textbox', {
    name: en.items.theory.textLabel,
  })
const type = (element: HTMLElement, value: string) =>
  fireEvent.change(element, { target: { value } })

// The mark of a hidden item, or none, in the head, the row and the preview.
function expectMarked(itemId: string, marked: boolean) {
  expect(headBadge()).toHaveLength(marked ? 1 : 0)
  expect(rowBadge(itemId) !== null).toBe(marked)
  expect(previewLine() !== null).toBe(marked)
}

// The page with the item's head and its row shown.
async function openItem(itemId: string) {
  open(itemId)
  await findBox()
  await waitFor(() => expect(itemRow(itemId)).toBeTruthy())
}

test('[web-content-items/R23-S1] A saved item of any type has the checkbox as the last row of its head', async () => {
  for (const run of ['theory', 'unknown'] as const) {
    // given the theory item A, or an item of a type with no registry entry, neither hidden,
    // whose items request is held
    reset()
    const item = theory('a', 'Hello')
    if (run === 'unknown') item.type = 'mystery'
    stored.p1 = [item]
    const list = held(() => json(listOf('p1')))
    routes[itemsKey('p1')] = list.route

    // when the page opens with no item selected, then with the item selected and loading
    open()
    await waitFor(() => expect(pane().textContent).toBe(en.items.editor.empty))
    expect(noBox()).toBeNull()
    cleanup()
    open('a')
    await waitFor(() => expect(pane().textContent).toBe(en.ui.loading))
    // then there is no checkbox
    expect(noBox()).toBeNull()

    // and when the item has loaded it is the last row of the head, unticked
    await list.release()
    await findBox()
    expect(box().checked, run).toBe(false)
    const block = headBlock()
    expect(block.contains(heading())).toBe(true)
    expect(block.lastElementChild!.contains(box())).toBe(true)
    for (const word of ['Up', 'Down', 'Delete', 'Move']) {
      expect(
        button(new RegExp(`^${word}:`)).compareDocumentPosition(box()) &
          Node.DOCUMENT_POSITION_FOLLOWING,
        word,
      ).toBeTruthy()
    }
    const form = pane().querySelector('form')
    if (run === 'theory') {
      expect(
        box().compareDocumentPosition(form!) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(form!.contains(box())).toBe(false)
    } else {
      expect(form).toBeNull()
    }
    // and nothing is marked, and nothing but the loading requests was sent
    expectMarked('a', false)
    expect(writes()).toHaveLength(0)
    cleanup()
  }
})

test('[web-content-items/R23-S2] A draft has no checkbox until its first Save', async () => {
  // given an open draft of a video, filled so that it can be saved
  const created = held(() => {
    const item: Stored = {
      ...theory('v1', ''),
      type: 'video',
      payload: { url: 'https://youtu.be/dQw4w9WgXcQ' },
    }
    stored.p1 = [item]
    return json(item, 201)
  })
  routes[`POST ${PARTS}/p1/items`] = created.route
  open()
  await waitFor(() => expect(addItem('p1')).toBeTruthy())
  fireEvent.click(addItem('p1')!)
  fireEvent.click(
    within(screen.getByRole('list', { name: en.items.picker.label })).getByRole(
      'button',
      { name: /^Video/ },
    ),
  )
  await waitFor(() => expect(heading()).toBeTruthy())
  type(
    within(pane()).getByRole('textbox', { name: en.items.video.urlLabel }),
    'https://youtu.be/dQw4w9WgXcQ',
  )

  const expectDraft = () => {
    expect(noBox()).toBeNull()
    expect(headBadge()).toHaveLength(0)
    const draftRow = document.querySelector<HTMLElement>('[data-draft-row]')!
    expect(within(draftRow).queryByText(en.items.hidden.label)).toBeNull()
  }
  // when the draft is shown, and when "Save" is pressed and its create held
  expectDraft()
  fireEvent.click(button(en.items.editor.save))
  await waitFor(() => expect(writes()).toHaveLength(1))
  // then there is no checkbox and no badge
  expectDraft()

  // and after the 201 the head has the checkbox, unticked, with no badge
  await created.release()
  await findBox()
  expect(box().checked).toBe(false)
  expect(headBadge()).toHaveLength(0)
  expect(rowBadge('v1')).toBeNull()
})

const partSection = (partId: string) =>
  document.querySelector<HTMLElement>(`[data-part-id="${partId}"]`)!
const addItem = (partId: string) =>
  partSection(partId) &&
  within(partSection(partId)).queryByRole('button', { name: en.items.add })

test('[web-content-items/R23-S3] An item that is gone has no checkbox and no badge in its head', async () => {
  for (const hidden of [true, false]) {
    // given the item B, hidden or not, selected with unsaved changes and deleted elsewhere
    reset()
    stored.p1 = [theory('b', 'Goodbye', hidden)]
    routes[`PATCH ${itemPath('p1', 'b')}`] = () => problem(404, 'NOT_FOUND')
    await openItem('b')
    expect(headBadge()).toHaveLength(hidden ? 1 : 0)
    type(textField(), 'Changed')
    stored.p1 = []

    // when the teacher presses "Save" and the PATCH answers 404
    fireEvent.click(button(en.items.editor.save))
    await within(pane()).findByText(en.items.editor.gone.message)

    // then the head has no checkbox and no badge, and nothing can send the call
    expect(noBox(), String(hidden)).toBeNull()
    expect(within(pane()).queryAllByRole('checkbox')).toHaveLength(0)
    expect(headBadge()).toHaveLength(0)
    expect(previewLine()).toBeNull()
    expect(hideCalls()).toHaveLength(0)
    cleanup()
    fetchMock.mockClear()
  }
})

test('[web-content-items/R23-S3] An item that "Save" finds gone keeps no alert of the checkbox', async () => {
  // given a selected item whose hiding was refused, then changed and deleted elsewhere
  stored.p1 = [theory('b', 'Goodbye')]
  routes[hideKey('PUT', 'b')] = () => problem(409, 'ITEM_IN_HOMEWORK')
  routes[`PATCH ${itemPath('p1', 'b')}`] = () => problem(404, 'NOT_FOUND')
  await openItem('b')
  fireEvent.click(box())
  await within(pane()).findByText(en.items.hidden.inHomework)
  type(textField(), 'Changed')
  stored.p1 = []

  // when the teacher presses "Save" and the PATCH answers 404
  fireEvent.click(button(en.items.editor.save))
  await within(pane()).findByText(en.items.editor.gone.message)

  // then the head of the gone item shows no alert of the checkbox
  expect(within(pane()).queryByText(en.items.hidden.inHomework)).toBeNull()
})

test('[web-content-items/R23-S4] Ticking the checkbox hides the item', async () => {
  // given "Hello, Anna" and "Goodbye" in "Vocabulary", neither hidden, the first selected
  stored.p1 = [theory('a', 'Hello, Anna'), theory('b', 'Goodbye')]
  const first = held(hide('a', true))
  const second = held(hide('b', true))
  routes[hideKey('PUT', 'a')] = first.route
  routes[hideKey('PUT', 'b')] = second.route
  await openItem('a')
  const before = calls().length

  // when the teacher ticks the box by keyboard and the PUT answers
  box().focus()
  fireEvent.click(box())
  await first.release()

  // then exactly one request was sent, a PUT with no body
  expect(calls().slice(before)).toHaveLength(1)
  const [url, init] = calls()[before]
  expect(url).toBe(`/api/${itemPath('p1', 'a')}/teacher-only`)
  expect(init!.method).toBe('PUT')
  expect(init!.body).toBeUndefined()
  // and the box is ticked, the head and the row carry the badge, the row's name ends with it
  expect(box().checked).toBe(true)
  expectMarked('a', true)
  expect(rowName('a')).toBe('Theory, Hello, Anna, Hidden from students')
  expect(rowName('b')).toBe('Theory, Goodbye')
  expect(rowBadge('b')).toBeNull()
  // the preview keeps its box
  expect(
    within(pane()).getByRole('heading', {
      name: en.items.editor.preview.heading,
    }),
  ).toBeTruthy()
  expect(pane().querySelector('[data-surface="sunken"]')!.textContent).toBe(
    'Hello, Anna',
  )
  // the sentence is said, the focus stays and the count is unchanged
  expect(statusTexts()).toContain('The item is hidden from students.')
  await waitForFocus(box())
  expect(partSection('p1').textContent).toMatch(/2\u00a0items/)

  // and for "Goodbye" the status is empty at the press and says the sentence again
  fireEvent.click(itemRow('b'))
  await waitFor(() => expect(box().checked).toBe(false))
  fireEvent.click(box())
  expect(statusTexts()).not.toContain('The item is hidden from students.')
  await second.release()
  expect(statusTexts()).toContain('The item is hidden from students.')
})

test('[web-content-items/R23-S4] An answer that comes with the lesson drawer open is said in the drawer', async () => {
  // given the lesson page at 1024 CSS px, where the tree is a drawer, and the PUT held
  window.matchMedia = (query: string) =>
    ({
      media: query,
      onchange: null,
      matches: Number(/min-width: (\d+)rem/.exec(query)?.[1] ?? Infinity) <= 64,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList
  stored.p1 = [theory('a', 'Hello, Anna')]
  const call = held(hide('a', true))
  routes[hideKey('PUT', 'a')] = call.route
  await openItem('a')
  fireEvent.click(box())

  // when the teacher opens the drawer and the answer then arrives
  fireEvent.click(screen.getByRole('button', { name: en.tree.show }))
  const drawer = screen.getByRole('dialog', { name: en.tree.label })
  await call.release()

  // then the sentence stands in the drawer's status, not behind the modal
  expect(statusTexts(within(drawer))).toEqual([en.items.hidden.done])
  expect(statusTexts()).toEqual([en.items.hidden.done])
})

test('[web-content-items/R23-S5] Unticking the checkbox shows the item again', async () => {
  // given the hidden item "Hello, Anna" selected
  stored.p1 = [theory('a', 'Hello, Anna', true)]
  routes[hideKey('DELETE', 'a')] = hide('a', false)
  await openItem('a')
  expect(box().checked).toBe(true)
  expectMarked('a', true)
  const before = calls().length

  // when the teacher unticks it by keyboard and the DELETE answers
  box().focus()
  fireEvent.click(box())
  await waitFor(() =>
    expect(statusTexts()).toContain('The item is no longer hidden.'),
  )

  // then exactly one request was sent, a DELETE with no body
  expect(calls().slice(before)).toHaveLength(1)
  const [url, init] = calls()[before]
  expect(url).toBe(`/api/${itemPath('p1', 'a')}/teacher-only`)
  expect(init!.method).toBe('DELETE')
  expect(init!.body).toBeUndefined()
  // and the box is unticked, nothing is marked and the focus stays
  expect(box().checked).toBe(false)
  expectMarked('a', false)
  expect(rowName('a')).toBe('Theory, Hello, Anna')
  await waitForFocus(box())
})

test('[web-content-items/R23-S6] An item that is already hidden is marked when the page loads', async () => {
  // given a hidden theory item, a visible one and a hidden item of an unknown type
  stored.p1 = [
    theory('a', 'Hello, Anna', true),
    theory('b', 'Goodbye'),
    { ...theory('c', '', true), type: 'mystery', payload: {} },
  ]

  // when the page opens with `?item` naming the first
  await openItem('a')

  // then the two hidden rows are marked and named, the other is not
  expect(rowBadge('a')).not.toBeNull()
  expect(rowBadge('c')).not.toBeNull()
  expect(rowName('a')).toBe('Theory, Hello, Anna, Hidden from students')
  expect(rowName('c')).toBe('Other, Hidden from students')
  expect(rowBadge('b')).toBeNull()
  // and the box is ticked, the head and the preview say so, and nothing was sent
  expect(box().checked).toBe(true)
  expectMarked('a', true)
  expect(writes()).toHaveLength(0)
})

test('[web-content-items/R23-S7] While the call runs the box shows the request and the marker the confirmed state', async () => {
  for (const was of [false, true]) {
    // given a selected item, hidden or not, with its call held
    reset()
    stored.p1 = [theory('a', 'Hello, Anna', was)]
    const call = held(hide('a', !was))
    routes[hideKey(was ? 'DELETE' : 'PUT', 'a')] = call.route
    await openItem('a')

    // when the teacher presses the checkbox by keyboard
    box().focus()
    fireEvent.click(box())

    // then the box shows the request with "Saving…" beside it, enabled and focused
    expect(box().checked, String(was)).toBe(!was)
    expect(box().disabled).toBe(false)
    expect(saving()).not.toBeNull()
    expect(saving()!.parentElement!.contains(box())).toBe(true)
    expect(document.activeElement).toBe(box())
    // its name stays, "Saving…" not part of it
    expect(box().closest('label')!.textContent).toBe(en.items.hidden.label)
    // and the marker shows the state before the press
    expectMarked('a', was)
    expect(rowName('a')!.endsWith(en.items.hidden.label)).toBe(was)

    // and after the answer "Saving…" goes and the marker follows it
    await call.release()
    expect(saving()).toBeNull()
    expect(box().checked).toBe(!was)
    expectMarked('a', !was)
    cleanup()
  }
})

test('[web-content-items/R23-S8] A second press while the call runs sends nothing', async () => {
  for (const was of [false, true]) {
    // given a selected item with its call held
    reset()
    fetchMock.mockClear()
    stored.p1 = [theory('a', 'Hello, Anna', was)]
    const call = held(hide('a', !was))
    routes[hideKey('PUT', 'a')] = was ? hide('a', true) : call.route
    routes[hideKey('DELETE', 'a')] = was ? call.route : hide('a', false)
    await openItem('a')

    // when the teacher presses twice in quick succession and once more
    fireEvent.click(box())
    fireEvent.click(box())
    await act(async () => {})
    fireEvent.click(box())

    // then one request was sent and the box still shows what the first press asked for
    expect(hideCalls(), String(was)).toHaveLength(1)
    expect(box().checked).toBe(!was)

    // and after the answer everything shows the answered state, with no further request
    await call.release()
    await waitFor(() => expect(saving()).toBeNull())
    expect(box().checked).toBe(!was)
    expectMarked('a', !was)
    expect(hideCalls()).toHaveLength(1)
    cleanup()
  }
})

test('[web-content-items/R23-S9] Other item and part requests are ignored while the call runs', async () => {
  // given the middle item of three, in the second part, with a typed change in "Title" and its PUT held
  stored.p2 = [theory('a', 'One'), theory('b', 'Two'), theory('c', 'Three')]
  const call = held(hide('b', true))
  routes[hideKey('PUT', 'b', 'p2')] = call.route
  routes[`PATCH ${itemPath('p2', 'b')}`] = () =>
    json({ ...find('b'), title: 'Mine', version: 2 })
  await openItem('b')
  type(titleField(), 'Mine')
  fireEvent.click(box())
  const sent = calls().length

  // when the teacher presses every item and part action
  fireEvent.click(button(en.items.editor.save))
  fireEvent.submit(pane().querySelector('form')!)
  for (const name of [/^Up:/, /^Down:/, /^Delete:/, /^Move:/]) {
    fireEvent.click(button(name))
  }
  const main = screen.getByRole('main')
  fireEvent.click(addItem('p2')!)
  fireEvent.click(
    within(main).getByRole('button', { name: en.parts.add, hidden: false }),
  )
  for (const name of [
    'Up: Dialogues',
    'Rename: Dialogues',
    'Delete: Dialogues',
  ]) {
    const action = within(main).getByRole<HTMLButtonElement>('button', { name })
    expect(action.disabled).toBe(false)
    fireEvent.click(action)
  }
  fireEvent.click(
    within(main).getByRole('button', { name: en.homeworkSelect.start }),
  )
  await act(async () => {})

  // then nothing more is sent, nothing opens and select mode is not entered
  expect(calls().slice(sent)).toHaveLength(0)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('list', { name: en.items.picker.label })).toBeNull()
  expect(
    screen.queryByRole('button', { name: en.homeworkSelect.cancel }),
  ).toBeNull()
  // the typed title stays, unsaved, and "Save" is not busy
  expect(titleField().value).toBe('Mine')
  expect(within(pane()).getByText(en.items.editor.note.unsaved)).toBeTruthy()
  expect(button(en.items.editor.save).getAttribute('aria-busy')).not.toBe(
    'true',
  )

  // and after the answer "Save" sends its PATCH
  await call.release()
  fireEvent.click(button(en.items.editor.save))
  await waitFor(() =>
    expect(calls().filter(([, init]) => init?.method === 'PATCH')).toHaveLength(
      1,
    ),
  )
})

const confirm = async (name: string) => {
  const action = within(
    await screen.findByRole('dialog'),
  ).getByRole<HTMLButtonElement>('button', { name })
  await waitFor(() => expect(action.disabled).toBe(false))
  fireEvent.click(action)
}

async function moveToDialogues() {
  fireEvent.click(button(/^Move:/))
  const select = await within(
    await screen.findByRole('dialog'),
  ).findByRole<HTMLSelectElement>('combobox', { name: en.items.moveTo.part })
  await waitFor(() => expect(select.disabled).toBe(false))
  fireEvent.change(select, { target: { value: 'p2' } })
  await confirm(en.items.moveTo.submit)
}

// The backend's move of an item of "Vocabulary" to "Dialogues".
function moveRoute(itemId: string): Route {
  return () => {
    const item = find(itemId)
    stored.p1 = stored.p1.filter((entry) => entry !== item)
    stored.p2 = [...stored.p2, item]
    return json({ ...item, position: stored.p2.length })
  }
}

test.each([
  'save',
  'move',
  'delete',
  'moveTo',
  'create',
  'partMove',
  'retry',
] as const)(
  '[web-content-items/R23-S10] A press while another request runs sends nothing: %s',
  async (run) => {
    // given an item selected and one other request held
    reset()
    fetchMock.mockClear()
    stored.p1 = [theory('a', 'One'), theory('b', 'Two'), theory('c', 'Three')]
    stored.p2 = [theory('d', 'Four')]
    routes[hideKey('PUT', 'a')] = hide('a', true)
    let request: ReturnType<typeof held>
    if (run === 'retry') routes[itemsKey('p2')] = () => problem(500, 'ERROR')
    await openItem('a')
    if (run === 'save') {
      request = held(() => json({ ...find('a'), version: 2 }))
      routes[`PATCH ${itemPath('p1', 'a')}`] = request.route
      type(textField(), 'Changed')
      fireEvent.click(button(en.items.editor.save))
    } else if (run === 'move') {
      request = held(() => json({ ...find('a'), position: 2 }))
      routes[`PATCH ${itemPath('p1', 'a')}/position`] = request.route
      fireEvent.click(button(/^Down:/))
    } else if (run === 'delete') {
      // another item is deleted, then this one is chosen while the list is read
      fireEvent.click(itemRow('b'))
      await waitFor(() => expect(heading().textContent).toBe('Theory'))
      routes[`DELETE ${itemPath('p1', 'b')}`] = () => {
        stored.p1 = stored.p1.filter((item) => item.id !== 'b')
        return new Response(null, { status: 204 })
      }
      request = held(() => json(listOf('p1')))
      routes[itemsKey('p1')] = request.route
      fireEvent.click(button(/^Delete:/))
      await confirm(en.items.delete.confirm)
      await waitFor(() => expect(itemRow('b')).toBeNull())
      fireEvent.click(itemRow('a'))
    } else if (run === 'moveTo') {
      // another item is moved away, then this one is chosen while the list is read
      fireEvent.click(itemRow('b'))
      routes[`POST ${itemPath('p1', 'b')}/move`] = moveRoute('b')
      request = held(() => json(listOf('p1')))
      routes[itemsKey('p1')] = request.route
      await moveToDialogues()
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      fireEvent.click(itemRow('a'))
    } else if (run === 'create') {
      request = held(() => json(theory('n', 'New'), 201))
      routes[`POST ${PARTS}/p2/items`] = request.route
      fireEvent.click(addItem('p2')!)
      fireEvent.click(
        within(
          screen.getByRole('list', { name: en.items.picker.label }),
        ).getByRole('button', { name: /^Theory/ }),
      )
    } else if (run === 'partMove') {
      request = held(() => json(row('p1', 'Vocabulary', 2)))
      routes[`PATCH ${PARTS}/p1/position`] = request.route
      fireEvent.click(
        within(screen.getByRole('main')).getByRole('button', {
          name: 'Down: Vocabulary',
        }),
      )
    } else {
      request = held(() => json(listOf('p2')))
      routes[itemsKey('p2')] = request.route
      fireEvent.click(
        within(partSection('p2')).getByRole('button', {
          name: en.ui.tryAgain,
        }),
      )
    }
    await findBox()
    const sent = writes().length

    // when the teacher presses the checkbox
    fireEvent.click(box())
    await act(async () => {})

    // then nothing is sent, the box keeps its state and no "Saving…" stands beside it
    expect(hideCalls(), run).toHaveLength(0)
    expect(writes(), run).toHaveLength(sent)
    expect(box().checked, run).toBe(false)
    expect(box().closest('label')!.parentElement!.textContent, run).toBe(
      en.items.hidden.label,
    )

    // and after the held request has answered a press sends one request
    await request.release()
    await act(async () => {})
    await findBox()
    fireEvent.click(box())
    await waitFor(() => expect(hideCalls(), run).toHaveLength(1))
  },
)

test('[web-content-items/R23-S11] Success keeps unsaved title and text and does not send them', async () => {
  for (const run of ['plain', 'failed', 'conflict'] as const) {
    // given a theory item at version 1 with a title and a text typed and not saved, in the
    // second run after a failed Save, in the third after a version conflict
    reset()
    fetchMock.mockClear()
    stored.p1 = [theory('a', 'Saved text')]
    const put = held(hide('a', true))
    routes[hideKey('PUT', 'a')] = put.route
    routes[`PATCH ${itemPath('p1', 'a')}`] =
      run === 'failed'
        ? () => problem(500, 'INTERNAL_ERROR')
        : () => problem(409, 'VERSION_CONFLICT')
    await openItem('a')
    type(titleField(), 'My title')
    type(textField(), 'My text')
    const bannerText =
      run === 'failed' ? en.errors.generic : en.items.editor.conflict.message
    if (run !== 'plain') {
      fireEvent.click(button(en.items.editor.save))
      await within(pane()).findByText(bannerText)
      await waitFor(() => expect(box()).toBeTruthy())
      await act(async () => {})
    }

    // when the teacher ticks the checkbox and the PUT answers 200
    fireEvent.click(box())
    await put.release()

    // then the PUT had no body and the typed title and text stay, unsaved
    expect(hideCalls()).toHaveLength(1)
    expect(hideCalls()[0][1]!.body).toBeUndefined()
    expect(titleField().value, run).toBe('My title')
    expect(textField().value).toBe('My text')
    expect(within(pane()).getByText(en.items.editor.note.unsaved)).toBeTruthy()
    // the head and the row show the saved state with the badge, and the banner stays
    expect(heading().textContent).toBe('Theory')
    expect(itemRow('a').textContent).toContain('Saved text')
    expectMarked('a', true)
    if (run !== 'plain') {
      expect(within(pane()).getByText(bannerText), run).toBeTruthy()
    }

    // and in the first run "Save" sends the version the draft was based on and no flag
    if (run === 'plain') {
      routes[`PATCH ${itemPath('p1', 'a')}`] = (init) => {
        const body = JSON.parse(String(init.body)) as Partial<Stored>
        return json({ ...find('a'), ...body, version: 2 })
      }
      fireEvent.click(button(en.items.editor.save))
      await waitFor(() =>
        expect(statusTexts()).toContain(en.items.editor.saved),
      )
      const patch = calls().find(([, init]) => init?.method === 'PATCH')!
      expect(JSON.parse(String(patch[1]!.body))).toEqual({
        version: 1,
        title: 'My title',
        payload: { text: 'My text' },
      })
      expectMarked('a', true)
    }
    cleanup()
  }
})

test('[web-content-items/R23-S29] A hidden item keeps its badge when it is moved or edited', async () => {
  for (const run of ['down', 'moveTo', 'save'] as const) {
    // given the hidden item A with the items of both parts shown
    reset()
    stored.p1 = [theory('a', 'Alpha', true), theory('b', 'Beta')]
    stored.p2 = [theory('d', 'Delta')]
    routes[`PATCH ${itemPath('p1', 'a')}/position`] = () => {
      stored.p1 = [stored.p1[1], stored.p1[0]]
      return json({ ...find('a'), position: 2 })
    }
    routes[`POST ${itemPath('p1', 'a')}/move`] = moveRoute('a')
    routes[`PATCH ${itemPath('p1', 'a')}`] = () => {
      const item = find('a')
      item.title = 'New title'
      item.version = 2
      return json(item)
    }
    await openItem('a')
    await waitFor(() => expect(itemRow('d')).toBeTruthy())

    // when the teacher presses "Down", moves A to "Dialogues", or saves a new title
    if (run === 'down') {
      fireEvent.click(button(/^Down:/))
      await waitFor(() =>
        expect(within(pane()).getByText(/^Item 2 of 2/)).toBeTruthy(),
      )
    } else if (run === 'moveTo') {
      await moveToDialogues()
      await waitFor(() =>
        expect(partSection('p2').contains(itemRow('a'))).toBe(true),
      )
    } else {
      type(titleField(), 'New title')
      fireEvent.click(button(en.items.editor.save))
      await waitFor(() => expect(heading().textContent).toBe('New title'))
    }

    // then the row in its new place and the head show the badge, and the box is ticked
    await findBox()
    expect(box().checked, run).toBe(true)
    expectMarked('a', true)
    expect(rowName('a')!.endsWith(en.items.hidden.label)).toBe(true)
    cleanup()
  }
})

// The checkbox's failures (design.md decisions 5 to 8).

const reads = (partId = 'p1') =>
  calls().filter(
    ([url, init]) =>
      String(url).endsWith(`/parts/${partId}/items`) &&
      (init?.method ?? 'GET') === 'GET',
  ).length
const patches = () => calls().filter(([, init]) => init?.method === 'PATCH')
const headAlert = () => within(pane()).queryByRole('alert')
const main = () => screen.getByRole('main')
const partHead = (name: string) =>
  within(main()).getByRole('heading', { level: 2, name })
const done = [en.items.hidden.done, en.items.hidden.undone]
const expectNothingAnnounced = () => {
  for (const sentence of done) expect(statusTexts()).not.toContain(sentence)
}

// The alert of the checkbox: directly under it, and what describes it.
function expectAlert(text: string) {
  const alert = headAlert()!
  expect(alert.textContent).toBe(text)
  expect(box().closest('label')!.parentElement!.nextElementSibling).toBe(alert)
  expect(alert.id).not.toBe('')
  expect(box().getAttribute('aria-describedby')).toBe(alert.id)
}

function expectNoAlert() {
  expect(headAlert()).toBeNull()
  expect(box().hasAttribute('aria-describedby')).toBe(false)
}

// The alert of the gone item, above the rows of its part.
function expectGoneAboveRows(rowId: string) {
  const alert = within(partSection('p1')).getByRole('alert')
  expect(alert.textContent).toBe(en.items.errors.gone)
  expect(
    alert.compareDocumentPosition(itemRow(rowId)) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
}

const three = () => [
  theory('a', 'Alpha'),
  theory('b', 'Beta'),
  theory('c', 'Gamma'),
]
const drop = (itemId: string) => {
  stored.p1 = stored.p1.filter((item) => item.id !== itemId)
}
const refused: Route = () => problem(409, 'ITEM_IN_HOMEWORK')
const serverError: Route = () => problem(500, 'INTERNAL_ERROR')
const noAnswer: Route = () => Promise.reject(new TypeError('Failed to fetch'))

test('[web-content-items/R23-S12] A failure keeps unsaved title and text', async () => {
  // given a theory item with a title and a text typed and not saved
  stored.p1 = [theory('a', 'Saved text')]
  const put = held(serverError)
  routes[hideKey('PUT', 'a')] = put.route
  routes[`PATCH ${itemPath('p1', 'a')}`] = (init) => {
    const body = JSON.parse(String(init.body)) as Partial<Stored>
    return json({ ...find('a'), ...body, version: 2 })
  }
  await openItem('a')
  type(titleField(), 'My title')
  type(textField(), 'My text')
  const before = reads()

  // when the checkbox is ticked, the PUT answers 500 and the list holds the item unchanged
  fireEvent.click(box())
  await put.release()
  await waitFor(() => expect(headAlert()).not.toBeNull())

  // then the list was read, the typed title and text stay and nothing of them was sent
  expect(reads()).toBe(before + 1)
  expect(titleField().value).toBe('My title')
  expect(textField().value).toBe('My text')
  expect(within(pane()).getByText(en.items.editor.note.unsaved)).toBeTruthy()
  expect(writes()).toHaveLength(1)

  // and the next "Save" sends the version the draft was based on
  fireEvent.click(button(en.items.editor.save))
  await waitFor(() => expect(statusTexts()).toContain(en.items.editor.saved))
  expect(JSON.parse(String(patches()[0][1]!.body))).toEqual({
    version: 1,
    title: 'My title',
    payload: { text: 'My text' },
  })
})

test.each(['alert', 'second press', 'another item'] as const)(
  '[web-content-items/R23-S13] An item in a homework cannot be hidden: %s',
  async (run) => {
    // given a selected item in a homework
    stored.p1 = [theory('a', 'Alpha'), theory('b', 'Beta')]
    routes[hideKey('PUT', 'a')] = refused
    await openItem('a')
    const before = reads()

    // when the teacher ticks the checkbox by keyboard
    box().focus()
    fireEvent.click(box())
    await waitFor(() => expect(headAlert()).not.toBeNull())

    // then the refusal stands under the box, which it describes
    expectAlert(
      'This item is in a homework that is not completed, so it cannot be hidden. You can hide it once the homework is completed.',
    )
    expect(box().checked).toBe(false)
    await waitForFocus(box())
    expect(saving()).toBeNull()
    expectMarked('a', false)
    expectNothingAnnounced()
    expect(reads()).toBe(before)

    if (run === 'second press') {
      // and a second press removes the alert as it sends its PUT
      const again = held(refused)
      routes[hideKey('PUT', 'a')] = again.route
      fireEvent.click(box())
      expect(hideCalls()).toHaveLength(2)
      expectNoAlert()
      await again.release()
    } else if (run === 'another item') {
      // and after another item and back there is no alert
      fireEvent.click(itemRow('b'))
      await waitFor(() => expect(itemRow('b').ariaCurrent).toBe('true'))
      expectNoAlert()
      fireEvent.click(itemRow('a'))
      await waitFor(() => expect(itemRow('a').ariaCurrent).toBe('true'))
      expectNoAlert()
    }
  },
)

test.each(['Down', 'checkbox'] as const)(
  '[web-content-items/R23-S14] The head shows one alert, of the latest press: %s',
  async (run) => {
    // given the middle item with the alert of the checkbox, or of a failed move
    stored.p1 = three()
    const next = held(serverError)
    if (run === 'Down') {
      routes[hideKey('PUT', 'b')] = refused
      routes[`PATCH ${itemPath('p1', 'b')}/position`] = next.route
    } else {
      routes[`PATCH ${itemPath('p1', 'b')}/position`] = serverError
      routes[hideKey('PUT', 'b')] = next.route
    }
    await openItem('b')
    fireEvent.click(run === 'Down' ? box() : button(/^Down:/))
    await waitFor(() => expect(headAlert()).not.toBeNull())
    await act(async () => {})

    // when "Down", or the checkbox, is pressed
    fireEvent.click(run === 'Down' ? button(/^Down:/) : box())

    // then the earlier alert is gone before the new request answers
    expect(writes()).toHaveLength(2)
    expectNoAlert()
    await next.release()
  },
)

test.each([
  { run: 'PUT 500', was: false, answer: serverError },
  { run: 'PUT with no answer', was: false, answer: noAnswer },
  { run: 'DELETE 500', was: true, answer: serverError },
])(
  '[web-content-items/R23-S15] A server error or a lost connection, and the item is unchanged: $run',
  async ({ was, answer }) => {
    // given a selected item whose call fails and whose list is held
    stored.p1 = [theory('a', 'Alpha', was)]
    const call = held(answer)
    routes[hideKey(was ? 'DELETE' : 'PUT', 'a')] = call.route
    await openItem('a')
    const list = held(() => json(listOf('p1')))
    routes[itemsKey('p1')] = list.route
    const before = reads()

    // when the teacher presses the checkbox by keyboard and the call fails
    box().focus()
    fireEvent.click(box())
    await call.release()

    // then the items are requested once and "Saving…" stays with the requested state
    await waitFor(() => expect(reads()).toBe(before + 1))
    expect(saving()).not.toBeNull()
    expect(box().checked).toBe(!was)
    expectNoAlert()

    // and after the list the box shows the listed state, with the alert under it
    await list.release()
    expect(saving()).toBeNull()
    expect(box().checked).toBe(was)
    expectAlert(en.errors.generic)
    expectMarked('a', was)
    expectNothingAnnounced()
    await waitForFocus(box())
    expect(reads()).toBe(before + 1)
  },
)

test.each([
  { run: 'PUT with no answer', was: false, answer: noAnswer },
  { run: 'DELETE 500', was: true, answer: serverError },
])(
  '[web-content-items/R23-S16] A failed answer whose change did happen counts as a success: $run',
  async ({ was, answer }) => {
    // given a selected item whose call fails although the change happens
    stored.p1 = [theory('a', 'Alpha', was)]
    routes[hideKey(was ? 'DELETE' : 'PUT', 'a')] = (init) => {
      find('a').teacherOnly = !was
      return answer(init)
    }
    await openItem('a')

    // when the teacher presses the checkbox and the list answers
    fireEvent.click(box())
    await waitFor(() => expect(saving()).not.toBeNull())
    await waitFor(() => expect(saving()).toBeNull())

    // then everything shows the requested state, said as a success, with no alert
    expect(box().checked).toBe(!was)
    expectMarked('a', !was)
    expect(rowName('a')!.endsWith(en.items.hidden.label)).toBe(!was)
    expect(statusTexts()).toContain(
      was
        ? 'The item is no longer hidden.'
        : 'The item is hidden from students.',
    )
    expectNoAlert()
  },
)

test.each([false, true])(
  '[web-content-items/R23-S17] The list after a failure fails too: hidden %s',
  async (was) => {
    // given a selected item whose call and the list after it answer 500
    stored.p1 = [theory('a', 'Alpha', was)]
    routes[hideKey(was ? 'DELETE' : 'PUT', 'a')] = serverError
    await openItem('a')
    routes[itemsKey('p1')] = serverError

    // when the teacher presses the checkbox
    fireEvent.click(box())
    await within(partSection('p1')).findByText(en.items.loadFailed)

    // then the box returns, with the alert under it, and the rows stay under their alert
    await waitFor(() => expect(saving()).toBeNull())
    expect(box().checked).toBe(was)
    expectAlert(en.errors.generic)
    expectMarked('a', was)
    expectNothingAnnounced()
    const alert = within(partSection('p1')).getByRole('alert')
    expect(alert.textContent).toContain(en.items.loadFailed)
    expect(
      within(partSection('p1')).getByRole('button', { name: en.ui.tryAgain }),
    ).toBeTruthy()
    expect(
      alert.compareDocumentPosition(itemRow('a')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  },
)

test('[web-content-items/R23-S17] The items list answers 404 after a failure and the part stays', async () => {
  // given a selected item whose call answers 500 and whose items list answers 404, while the
  // parts list still holds the part
  stored.p1 = [theory('a', 'Alpha')]
  routes[hideKey('PUT', 'a')] = serverError
  await openItem('a')
  routes[itemsKey('p1')] = () => problem(404, 'NOT_FOUND')

  // when the teacher presses the checkbox
  fireEvent.click(box())
  await within(partSection('p1')).findByText(en.items.loadFailed)

  // then the box returns, with the alert under it, and the rows stay under their alert
  await waitFor(() => expect(saving()).toBeNull())
  expect(box().checked).toBe(false)
  expectAlert(en.errors.generic)
  expectMarked('a', false)
  expectNothingAnnounced()
  expect(
    within(partSection('p1'))
      .getByRole('alert')
      .compareDocumentPosition(itemRow('a')) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})

test.each(['unsaved', 'saved', 'last rows', 'part gone'] as const)(
  '[web-content-items/R23-S18] The list after a failure no longer holds the item: %s',
  async (run) => {
    // given the items A, B and C, B selected and deleted elsewhere ("last rows": C too)
    stored.p1 = three()
    const put = held(serverError)
    routes[hideKey('PUT', 'b')] = put.route
    await openItem('b')
    if (run === 'unsaved') type(textField(), 'My text')
    fireEvent.click(box())
    drop('b')
    if (run === 'last rows') drop('c')
    if (run === 'part gone') {
      routes[itemsKey('p1')] = () => problem(404, 'NOT_FOUND')
      routes[`GET ${PARTS}`] = () => json([row('p2', 'Dialogues', 1)])
    }
    const before = reads()

    // when the answers arrive
    await put.release()

    if (run === 'part gone') {
      // then the part leaves, and the next part's head takes the focus
      await within(main()).findByText(en.parts.errors.gone)
      expect(partSection('p1')).toBeNull()
      await waitForFocus(partHead('Dialogues'))
      await waitFor(() => expect(address.search).toBe(''))
      expect(within(main()).queryByText(en.errors.generic)).toBeNull()
      return
    }
    // then one items request, the row gone with its alert and none of the checkbox
    await waitFor(() => expect(itemRow('b')).toBeNull())
    await act(async () => {})
    expect(reads()).toBe(before + 1)
    expectGoneAboveRows('a')
    expect(within(main()).queryByText(en.errors.generic)).toBeNull()
    if (run === 'unsaved') {
      await within(pane()).findByText(en.items.editor.gone.message)
      expect(textField().value).toBe('My text')
      expect(noBox()).toBeNull()
      await waitForFocus(button(en.items.editor.gone.close))
      expect(address.search).toBe('?item=b')
    } else {
      await waitFor(() => expect(address.search).toBe(''))
      expect(pane().textContent).toBe(en.items.editor.empty)
      await waitForFocus(itemRow(run === 'saved' ? 'c' : 'a'))
    }
  },
)

test.each(['PUT', 'DELETE'] as const)(
  '[web-content-items/R23-S19] The session ends during the call: %s',
  async (method) => {
    // given a logged-in teacher with an item selected
    stored.p1 = [theory('a', 'Alpha', method === 'DELETE')]
    const call = held(() => problem(401, 'UNAUTHENTICATED'))
    routes[hideKey(method, 'a')] = call.route
    await openItem('a')
    const before = reads()

    // when the call answers 401
    fireEvent.click(box())
    await call.release()

    // then the login page is shown, with no error text and no items request
    expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
    expect(address.pathname).toBe('/login')
    expect(screen.queryByText(en.errors.generic)).toBeNull()
    expect(reads()).toBe(before)
  },
)

test('[web-content-items/R23-S20] A refused call returns the box', async () => {
  // given a selected item, the PUT refused and the check of who is logged in held
  stored.p1 = [theory('a', 'Alpha')]
  routes[hideKey('PUT', 'a')] = () => problem(403, 'FORBIDDEN')
  await openItem('a')
  const me = held(routes['GET me'])
  routes['GET me'] = me.route
  const before = reads()

  // when the teacher ticks the checkbox
  fireEvent.click(box())
  await act(async () => {})
  expect(box().checked).toBe(true)
  expect(saving()).not.toBeNull()
  expectNoAlert()

  // then once the check has answered the box is back, with the alert and no list request
  await me.release()
  await waitFor(() => expect(headAlert()).not.toBeNull())
  expect(box().checked).toBe(false)
  expect(saving()).toBeNull()
  expectAlert(en.errors.generic)
  expectNothingAnnounced()
  expect(reads()).toBe(before)
})

test.each([false, true])(
  '[web-content-items/R23-S21] The item no longer exists: hidden %s',
  async (hidden) => {
    // given B of A, B and C selected, with no unsaved changes, and deleted elsewhere
    stored.p1 = three()
    stored.p1[1].teacherOnly = hidden
    const call = held(() => problem(404, 'NOT_FOUND'))
    routes[hideKey(hidden ? 'DELETE' : 'PUT', 'b')] = call.route
    await openItem('b')
    drop('b')
    const before = reads()

    // when the teacher presses the checkbox and the call answers 404
    box().focus()
    fireEvent.click(box())
    await call.release()

    // then the row leaves with its alert, the selection goes and the items are read again
    await waitFor(() => expect(itemRow('b')).toBeNull())
    await waitFor(() => expect(address.search).toBe(''))
    expectGoneAboveRows('a')
    expect(pane().textContent).toBe(en.items.editor.empty)
    expect(reads()).toBe(before + 1)
    await waitForFocus(itemRow('c'))
  },
)

test('[web-content-items/R23-S22] The item with unsaved changes no longer exists', async () => {
  // given B with unsaved changes, deleted elsewhere
  stored.p1 = three()
  const call = held(() => problem(404, 'NOT_FOUND'))
  routes[hideKey('PUT', 'b')] = call.route
  await openItem('b')
  type(titleField(), 'My title')
  type(textField(), 'My text')
  drop('b')
  const before = reads()

  // when the teacher ticks the checkbox and the PUT answers 404
  fireEvent.click(box())
  await call.release()

  // then the gone state keeps the typed text, with no checkbox
  await within(pane()).findByText(en.items.editor.gone.message)
  expect(titleField().value).toBe('My title')
  expect(textField().value).toBe('My text')
  await waitForFocus(button(en.items.editor.gone.close))
  expect(address.search).toBe('?item=b')
  expect(noBox()).toBeNull()
  // and the row is gone with the alert above the rows
  await waitFor(() => expect(itemRow('b')).toBeNull())
  expectGoneAboveRows('a')
  expect(reads()).toBe(before + 1)
})

test.each(['part', 'lesson'] as const)(
  '[web-content-items/R23-S23] The part of the item no longer exists: the %s is gone',
  async (run) => {
    // given an item selected, its part, or the whole lesson, deleted elsewhere
    stored.p1 = [theory('a', 'Alpha')]
    const call = held(() => problem(404, 'NOT_FOUND'))
    routes[hideKey('PUT', 'a')] = call.route
    await openItem('a')
    routes[itemsKey('p1')] = () => problem(404, 'NOT_FOUND')
    routes[`GET ${PARTS}`] = () =>
      run === 'part'
        ? json([row('p2', 'Dialogues', 1)])
        : problem(404, 'NOT_FOUND')

    // when the teacher ticks the checkbox
    fireEvent.click(box())
    await call.release()

    if (run === 'part') {
      // then the part leaves and the next part's head takes the focus
      await within(main()).findByText(en.parts.errors.gone)
      expect(partSection('p1')).toBeNull()
      await waitForFocus(partHead('Dialogues'))
    } else {
      // and the lesson not-found state is shown with focus on its h1
      await screen.findByText(en.parts.lessonNotFound)
      await waitForFocus(screen.getByRole('heading', { level: 1 }))
    }
  },
)

// A phone width: the editor view takes the place of the outline.
function phone() {
  window.matchMedia = (query: string) =>
    ({
      media: query,
      onchange: null,
      matches: false,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList
}

test.each(['another item', 'phone outline'] as const)(
  '[web-content-items/R23-S24] A success for an item that was left only updates its row: %s',
  async (run) => {
    // given A selected with its PUT held, at 360 px in the second run
    if (run === 'phone outline') phone()
    stored.p1 = [theory('a', 'Alpha'), theory('b', 'Beta')]
    const call = held(hide('a', true))
    routes[hideKey('PUT', 'a')] = call.route
    routes[hideKey('PUT', 'b')] = hide('b', true)
    await openItem('a').catch(async (error) => {
      // The phone editor view shows no rows.
      if (run !== 'phone outline') throw error
    })
    fireEvent.click(box())

    // when the teacher leaves it and the PUT then answers 200
    if (run === 'another item') {
      fireEvent.click(itemRow('b'))
      await waitFor(() => expect(itemRow('b').ariaCurrent).toBe('true'))
      expect(box().checked).toBe(false)
      expect(saving()).toBeNull()
      fireEvent.click(box())
      expect(hideCalls()).toHaveLength(1)
      expect(box().checked).toBe(false)
    } else {
      fireEvent.click(screen.getByRole('button', { name: 'Back: Greetings' }))
      await waitFor(() => expect(itemRow('a')).toBeTruthy())
    }
    await act(async () => {})
    const focused = document.activeElement
    await call.release()

    // then only the row of A changes: nothing is announced and focus does not move
    expect(rowBadge('a')).not.toBeNull()
    expectNothingAnnounced()
    expect(document.activeElement).toBe(focused)
    if (run === 'another item') {
      expect(address.search).toBe('?item=b')
      expect(box().checked).toBe(false)
    }
  },
)

test.each([
  { run: '409', answer: refused },
  { run: '403', answer: (() => problem(403, 'FORBIDDEN')) as Route },
  { run: '500', answer: serverError },
])(
  '[web-content-items/R23-S25] A failure for an item that was left shows nothing: $run',
  async ({ run, answer }) => {
    // given A selected with its PUT held, B chosen meanwhile, A still listed
    stored.p1 = [theory('a', 'Alpha'), theory('b', 'Beta')]
    const call = held(answer)
    routes[hideKey('PUT', 'a')] = call.route
    await openItem('a')
    fireEvent.click(box())
    fireEvent.click(itemRow('b'))
    await waitFor(() => expect(itemRow('b').ariaCurrent).toBe('true'))
    find('a').payload = { text: 'Listed now' }
    const before = reads()

    // when the PUT fails
    await call.release()
    await act(async () => {})

    // then B stays selected with no alert, and only after a 500 are the items read again
    expect(address.search).toBe('?item=b')
    expectNoAlert()
    expect(reads()).toBe(before + (run === '500' ? 1 : 0))
    expect(itemRow('a').textContent).toContain(
      run === '500' ? 'Listed now' : 'Alpha',
    )
    // and A, chosen again, has none either
    fireEvent.click(itemRow('a'))
    await waitFor(() => expect(itemRow('a').ariaCurrent).toBe('true'))
    expectNoAlert()
    expect(box().checked).toBe(false)
    expect(saving()).toBeNull()
  },
)

// A selected with its PUT held, deleted elsewhere and left for B, when the call answers
// with this status.
async function leftItemGone(status: number) {
  // given A selected with its PUT held, A deleted elsewhere, B chosen meanwhile
  stored.p1 = three()
  const call = held(() => problem(status, 'ERROR'))
  routes[hideKey('PUT', 'a')] = call.route
  await openItem('a')
  fireEvent.click(box())
  drop('a')
  fireEvent.click(itemRow('b'))
  await waitFor(() => expect(document.activeElement).toBe(itemRow('b')))
  const before = reads()

  // when the PUT answers
  await call.release()

  // then the row of A leaves with its alert, after one items request
  await waitFor(() => expect(itemRow('a')).toBeNull())
  await act(async () => {})
  expect(reads()).toBe(before + 1)
  expectGoneAboveRows('b')
  expect(within(main()).queryByText(en.errors.generic)).toBeNull()
  // and B stays selected, with the focus on its row
  expect(address.search).toBe('?item=b')
  expect(document.activeElement).toBe(itemRow('b'))
}

test('[web-content-items/R23-S26] A 404 for an item that was left removes its row and keeps the selection', () =>
  leftItemGone(404))

test('[web-content-items/R23-S32] A failure for a left item whose list no longer holds it removes its row', () =>
  leftItemGone(500))

test.each([200, 409])(
  '[web-content-items/R23-S27] Back on the item before the answer it is shown as if never left: %s',
  async (status) => {
    // given the PUT of A held, B chosen and then A again
    stored.p1 = [theory('a', 'Alpha'), theory('b', 'Beta')]
    const call = held(status === 200 ? hide('a', true) : refused)
    routes[hideKey('PUT', 'a')] = call.route
    await openItem('a')
    fireEvent.click(box())
    fireEvent.click(itemRow('b'))
    await waitFor(() => expect(itemRow('b').ariaCurrent).toBe('true'))
    fireEvent.click(itemRow('a'))
    await waitFor(() => expect(itemRow('a').ariaCurrent).toBe('true'))
    // before the answer the box is ticked with "Saving…"
    expect(box().checked).toBe(true)
    expect(saving()).not.toBeNull()

    // when the call answers
    await call.release()

    // then it is as if the item had never been left
    if (status === 200) {
      expectMarked('a', true)
      expect(statusTexts()).toContain('The item is hidden from students.')
    } else {
      expect(box().checked).toBe(false)
      expectAlert(en.items.hidden.inHomework)
    }
  },
)

test.each(['left the page', 'lesson not found'] as const)(
  '[web-content-items/R23-S28] After the page is left or the lesson is gone the answer changes nothing: %s',
  async (run) => {
    // given the PUT of an item held, in the second run after "Try again" of the parts list
    stored.p1 = [theory('a', 'Alpha')]
    const call = held(serverError)
    routes[hideKey('PUT', 'a')] = call.route
    await openItem('a')
    const retried = held(() => problem(404, 'NOT_FOUND'))
    if (run === 'lesson not found') {
      routes[`PATCH ${PARTS}/p1/position`] = () =>
        json(row('p1', 'Vocabulary', 2))
      routes[`GET ${PARTS}`] = serverError
      fireEvent.click(
        within(main()).getByRole('button', { name: 'Down: Vocabulary' }),
      )
      const again = await within(main()).findByRole('button', {
        name: en.ui.tryAgain,
      })
      routes[`GET ${PARTS}`] = retried.route
      fireEvent.click(again)
    }
    fireEvent.click(box())
    expect(hideCalls()).toHaveLength(1)

    // when the teacher leaves for the course page, or the lesson is shown as not found
    if (run === 'left the page') {
      await act(async () => go('/teacher/courses/c1'))
      await waitFor(() => expect(address.pathname).toBe('/teacher/courses/c1'))
    } else {
      await retried.release()
      await screen.findByText(en.parts.lessonNotFound)
      await waitForFocus(screen.getByRole('heading', { level: 1 }))
    }
    const before = reads()
    const focused = document.activeElement

    // and the PUT then answers 500
    await call.release()
    await act(async () => {})

    // then no items list is requested and nothing is announced
    expect(reads()).toBe(before)
    expectNothingAnnounced()
    if (run === 'lesson not found') {
      expect(screen.getByText(en.parts.lessonNotFound)).toBeTruthy()
      expect(document.activeElement).toBe(focused)
    }
  },
)

test.each(['without the item', 'with the item hidden'] as const)(
  '[web-content-items/R23-S28] A list that arrives on the lesson not-found page changes nothing: %s',
  async (run) => {
    // given the PUT of an item answered 500 and the items list after it held, with a "Try
    // again" of the parts list that will answer 404
    stored.p1 = [theory('a', 'Alpha')]
    routes[hideKey('PUT', 'a')] = serverError
    await openItem('a')
    const retried = held(() => problem(404, 'NOT_FOUND'))
    routes[`PATCH ${PARTS}/p1/position`] = () =>
      json(row('p1', 'Vocabulary', 2))
    routes[`GET ${PARTS}`] = serverError
    fireEvent.click(
      within(main()).getByRole('button', { name: 'Down: Vocabulary' }),
    )
    const again = await within(main()).findByRole('button', {
      name: en.ui.tryAgain,
    })
    routes[`GET ${PARTS}`] = retried.route
    fireEvent.click(again)
    const listed =
      run === 'without the item' ? [] : [theory('a', 'Alpha', true)]
    const list = held(() => json(listed))
    routes[itemsKey('p1')] = list.route
    const before = reads()
    fireEvent.click(box())
    await waitFor(() => expect(reads()).toBe(before + 1))

    // when the lesson is shown as not found and then the list arrives
    await retried.release()
    await screen.findByText(en.parts.lessonNotFound)
    await waitForFocus(screen.getByRole('heading', { level: 1 }))
    await list.release()
    await act(async () => {})

    // then the address keeps the item and nothing is announced
    expect(address.search).toBe('?item=a')
    expect(screen.getByText(en.parts.lessonNotFound)).toBeTruthy()
    expectNothingAnnounced()
  },
)
