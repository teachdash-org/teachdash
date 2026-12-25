import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router'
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

function open(itemId: string | null = null) {
  const query = itemId === null ? '' : `?item=${itemId}`
  return render(
    <MemoryRouter initialEntries={[`/teacher/courses/c1/lessons/l1${query}`]}>
      <App />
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

test('[web-content-items/R23-S10] A press while another request runs sends nothing', async () => {
  const runs = [
    'save',
    'move',
    'delete',
    'moveTo',
    'create',
    'partMove',
    'retry',
  ] as const
  for (const run of runs) {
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
    cleanup()
  }
})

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
