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
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { waitForFocus } from '../test-focus'
import { statusTexts } from '../test-status'

// Showing and hiding one part on the lesson page (web-content-structure R28).

// jsdom has no layout: the profile menu's placement would find its opener off screen.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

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

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  window.matchMedia = matchMediaStub
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  // jsdom's `:focus-visible` cannot tell a key from a mouse.
  const matches = Element.prototype.matches
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
    this: Element,
    selector: string,
  ) {
    return selector === ':focus-visible' ? true : matches.call(this, selector)
  })
})

afterEach(async () => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  window.matchMedia = realMatchMedia
  await i18next.changeLanguage('en')
})

const json = (body: unknown) => Response.json(body)
const problem = (status: number, code = 'NOT_FOUND') =>
  new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })

function held() {
  let release: (response: Response) => void = () => undefined
  const response = new Promise<Response>((resolve) => {
    release = resolve
  })
  return { response, release: (answer: Response) => act(() => release(answer)) }
}

type PartRow = {
  id: string
  title: string
  position: number
  hidden: boolean
  createdAt: string
  updatedAt: string
}

const part = (id: string, title: string, hidden = false): PartRow => ({
  id,
  title,
  position: 0,
  hidden,
  createdAt: '',
  updatedAt: '',
})

const theory = (id: string, text: string) => ({
  id,
  type: 'theory',
  title: null,
  payload: { text },
  position: 1,
  version: 1,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
})

const PARTS = 'teacher/courses/c1/lessons/l1/parts'
const itemsOf = (id: string) => `GET ${PARTS}/${id}/items`
const HIDE = (id: string) => `PUT ${PARTS}/${id}/hidden`
const SHOW = (id: string) => `DELETE ${PARTS}/${id}/hidden`

// The list the backend holds; the default routes read and change it.
let stored: PartRow[] = []
const setStored = (...list: PartRow[]) => {
  stored = list.map((row, index) => ({ ...row, position: index + 1 }))
}

type Route = (init: RequestInit) => Response | Promise<Response>

const texts: Record<string, string> = {
  p1: 'Alpha',
  p2: 'Beta',
  p3: 'Delta',
}

function backend(routes: Record<string, Route> = {}) {
  fetchMock.mockClear()
  fetchMock.mockImplementation((url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    if (routes[key]) return Promise.resolve(routes[key](init))
    if (key === 'GET me') {
      return Promise.resolve(
        json({
          id: '1',
          name: 'Anna Smith',
          email: 'anna@example.com',
          role: 'TEACHER',
          timeZone: 'UTC',
        }),
      )
    }
    if (key === 'GET teacher/courses/c1') {
      return Promise.resolve(
        json({
          id: 'c1',
          title: 'English B1',
          instructionLanguage: 'en',
          targetLanguage: null,
        }),
      )
    }
    if (key === 'GET teacher/courses/c1/lessons') {
      return Promise.resolve(
        json([{ ...part('l1', 'Greetings'), position: 1 }]),
      )
    }
    if (key === `GET ${PARTS}`) return Promise.resolve(json(stored))
    const items = /^GET .*\/parts\/(\w+)\/items$/.exec(key)
    if (items) {
      const id = items[1]
      return Promise.resolve(
        json(texts[id] ? [theory(`i${id.slice(1)}`, texts[id])] : []),
      )
    }
    const visibility = /^(PUT|DELETE) .*\/parts\/(\w+)\/hidden$/.exec(key)
    if (visibility) {
      const row = stored.find((entry) => entry.id === visibility[2])
      if (!row) return Promise.resolve(problem(404))
      row.hidden = visibility[1] === 'PUT'
      return Promise.resolve(json(row))
    }
    return Promise.resolve(problem(500, 'INTERNAL_ERROR'))
  })
}

const requests = () =>
  fetchMock.mock.calls.map((call: unknown[]) => {
    const init = (call[1] ?? {}) as RequestInit
    return {
      key: `${init.method ?? 'GET'} ${String(call[0]).replace('/api/', '')}`,
      body: init.body,
    }
  })
const sent = (key: string) => requests().filter((entry) => entry.key === key)
const writes = () =>
  requests()
    .filter((entry) => !entry.key.startsWith('GET '))
    .map((entry) => entry.key)

function open(search = '') {
  const path = '/teacher/courses/c1/lessons/l1'
  window.history.replaceState(null, '', `${path}${search}`)
  return render(
    <MemoryRouter initialEntries={[{ pathname: path, search }]}>
      <App />
    </MemoryRouter>,
  )
}

const main = () => screen.getByRole('main')
const list = () => screen.getByRole('list', { name: en.parts.listLabel })
const heading = (name: string) =>
  screen.getByRole('heading', { level: 2, name })
const head = (name: string) => heading(name).closest('li')!
const tree = () => screen.getByRole('navigation', { name: en.tree.label })
const treeLink = (name: string) =>
  within(tree()).getByRole('link', { name: new RegExp(`^${name}`) })
const marked = (name: string) =>
  within(head(name)).queryByText(en.parts.hidden.mark) !== null &&
  treeLink(name).textContent!.includes(en.parts.hidden.mark)
const unmarked = (name: string) =>
  within(head(name)).queryByText(en.parts.hidden.mark) === null &&
  !treeLink(name).textContent!.includes(en.parts.hidden.mark)
const button = (name: string) =>
  within(main()).getByRole<HTMLButtonElement>('button', {
    name,
    hidden: true,
  })
const save = () =>
  within(screen.getByRole('region', { name: en.items.editor.label })).getByRole(
    'button',
    { name: en.items.editor.save },
  )
const titles = () =>
  within(list())
    .getAllByRole('heading', { level: 2 })
    .map((entry) => entry.textContent)

async function loaded(...rows: string[]) {
  for (const text of rows.length ? rows : ['Alpha', 'Beta']) {
    await screen.findByRole('button', { name: new RegExp(text) })
  }
}

// Focus the button as a teacher would, then press it.
function press(name: string) {
  const element = button(name)
  act(() => element.focus())
  fireEvent.click(element)
  return element
}

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

// Waits until the page takes part actions again: the request and the list read after it have
// answered. It shows by the dialog of another part's "Rename".
async function free(
  rename = 'Rename: Page 1',
  cancel = en.parts.create.cancel,
) {
  await waitFor(() => {
    fireEvent.click(button(rename))
    expect(screen.queryByRole('dialog')).not.toBeNull()
  })
  fireEvent.click(screen.getByRole('button', { name: cancel }))
}

const two = () =>
  setStored(part('p1', 'Vocabulary'), part('p2', 'Page 1', true))

const announced = (text: string) =>
  waitFor(() => expect(statusTexts(within(main()))).toContain(text))

test('[web-content-structure/R28-S2] Hiding a visible part', async () => {
  // given the visible part "Vocabulary"
  two()
  backend()
  open()
  await loaded()

  // when the teacher presses "Hide from students: Vocabulary"
  const hide = press('Hide from students: Vocabulary')
  await announced('Part “Vocabulary” is hidden from students.')

  // then exactly one PUT with no body, and no dialog
  expect(writes()).toEqual([HIDE('p1')])
  expect(sent(HIDE('p1'))[0].body).toBeUndefined()
  expect(screen.queryByRole('dialog')).toBeNull()
  // and the head and the tree show the mark, the button reads "Show to students", focused
  expect(marked('Vocabulary')).toBe(true)
  expect(hide.textContent).toBe(en.parts.visibility.show)
  expect(hide.getAttribute('aria-label')).toBe('Show to students: Vocabulary')
  expect(document.activeElement).toBe(hide)
  expect(hide.hasAttribute('aria-disabled')).toBe(false)
  // and no visible success banner appears: no status with an icon
  expect(
    within(main())
      .queryAllByRole('status')
      .filter((status) => status.querySelector('svg')),
  ).toEqual([])
  // and the head stays shown when focus leaves it, also behind another part's action
  act(() => hide.blur())
  await free()
  expect(
    within(head('Vocabulary')).getByRole('button', {
      name: 'Show to students: Vocabulary',
    }),
  ).toBeTruthy()
})

test('[web-content-structure/R28-S3] Showing a hidden part', async () => {
  // given the hidden part "Page 1" with items, no item selected
  two()
  backend()
  open()
  await loaded()

  // when the teacher presses "Show to students: Page 1"
  const show = press('Show to students: Page 1')
  await announced('Part “Page 1” is shown to students.')

  // then exactly one DELETE, and the mark leaves the head and the tree
  expect(writes()).toEqual([SHOW('p2')])
  expect(unmarked('Page 1')).toBe(true)
  // and the button reads "Hide from students", focused, the head shown (last action)
  expect(show.textContent).toBe(en.parts.visibility.hide)
  expect(show.getAttribute('aria-label')).toBe('Hide from students: Page 1')
  expect(document.activeElement).toBe(show)
  await settle()
  act(() => show.blur())
  expect(
    within(head('Page 1')).getByRole('button', {
      name: 'Hide from students: Page 1',
    }),
  ).toBeTruthy()
})

test('[web-content-structure/R28-S4] While the call runs a second press and other actions are ignored', async () => {
  for (const run of ['hidden', 'visible'] as const) {
    // given a part whose call is held, and a part item selected with a typed change
    two()
    const call = held()
    const name = run === 'hidden' ? 'Page 1' : 'Vocabulary'
    const id = run === 'hidden' ? 'p2' : 'p1'
    const key = run === 'hidden' ? SHOW(id) : HIDE(id)
    const word =
      run === 'hidden' ? en.parts.visibility.show : en.parts.visibility.hide
    backend({ [key]: () => call.response })
    open('?item=i1')
    await loaded()
    const title = await screen.findByRole('textbox', {
      name: en.items.editor.titleLabel,
    })
    fireEvent.change(title, { target: { value: 'Typed' } })

    // when the teacher presses the button three times, then other part actions and "Save"
    const label =
      run === 'hidden'
        ? `Show to students: ${name}`
        : `Hide from students: ${name}`
    const pressed = press(label)
    fireEvent.click(pressed)
    fireEvent.click(pressed)
    fireEvent.click(button('Rename: Page 1'))
    fireEvent.click(button('Up: Page 1'))
    fireEvent.click(button('Delete: Vocabulary'))
    fireEvent.click(button(en.parts.add))
    fireEvent.click(save())
    await settle()

    // then one request was sent and nothing else, and no dialog opens
    expect(writes(), run).toEqual([key])
    expect(screen.queryByRole('dialog')).toBeNull()
    // and the button is aria-disabled with its label and focus, the mark as before
    expect(pressed.getAttribute('aria-disabled')).toBe('true')
    expect(pressed.disabled).toBe(false)
    expect(pressed.textContent).toBe(word)
    expect(document.activeElement).toBe(pressed)
    expect((run === 'hidden' ? marked : unmarked)(name)).toBe(true)

    const row = stored.find((entry) => entry.id === id)!
    await call.release(json({ ...row, hidden: run === 'visible' }))
    cleanup()
  }

  // and while another item request is held, a press sends nothing
  two()
  const saving = held()
  backend({ [`PATCH ${PARTS}/p1/items/i1`]: () => saving.response })
  open('?item=i1')
  await loaded()
  fireEvent.change(
    await screen.findByRole('textbox', { name: en.items.editor.titleLabel }),
    { target: { value: 'Typed' } },
  )
  fireEvent.click(save())
  await waitFor(() => expect(writes()).toHaveLength(1))

  press('Hide from students: Vocabulary')
  await settle()
  expect(writes()).toEqual([`PATCH ${PARTS}/p1/items/i1`])
  await saving.release(problem(500, 'INTERNAL_ERROR'))
})

test('[web-content-structure/R28-S5] A part with an item of an unfinished homework is not hidden', async () => {
  for (const [language, messages] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    await i18next.changeLanguage(language)
    two()
    backend({ [HIDE('p1')]: () => problem(409, 'ITEM_IN_HOMEWORK') })
    open()
    await loaded()
    const name = `${messages.parts.visibility.hide}: Vocabulary`
    const li = () => heading('Vocabulary').closest('li')!

    // when "Hide from students" answers 409
    const hide = press(name)
    const alert = await within(li()).findByRole('alert')

    // then the alert is under the action line and describes the button
    expect(alert.textContent).toBe(messages.parts.visibility.inHomework)
    expect(
      hide.parentElement!.compareDocumentPosition(alert) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(hide.parentElement!.contains(alert)).toBe(false)
    expect(hide.getAttribute('aria-describedby')).toBe(alert.id)
    // and the part is not marked and focus stays
    expect(within(li()).queryByText(messages.parts.hidden.mark)).toBeNull()
    expect(document.activeElement).toBe(hide)
    // and the parts list is read again
    await waitFor(() => expect(sent(`GET ${PARTS}`)).toHaveLength(2))
    await settle()
    expect(within(li()).getByRole('alert')).toBeTruthy()
    // and the alert goes at the next press of a part action
    await free(
      `${messages.parts.rename.action}: Page 1`,
      messages.parts.create.cancel,
    )
    expect(within(li()).queryByRole('alert', { hidden: true })).toBeNull()
    expect(hide.hasAttribute('aria-describedby')).toBe(false)
    cleanup()
  }
})

test('[web-content-structure/R28-S6] Any other failure keeps the state and says so', async () => {
  const runs: [string, () => Promise<Response>][] = [
    ['500', () => Promise.resolve(problem(500, 'INTERNAL_ERROR'))],
    ['403', () => Promise.resolve(problem(403, 'CSRF_INVALID'))],
    ['network', () => Promise.reject(new TypeError('offline'))],
    ['timeout', () => new Promise<Response>(() => {})],
  ]
  for (const [run, answer] of runs) {
    // given a visible part whose PUT fails
    two()
    let applied = false
    backend({
      [HIDE('p1')]: (init) => {
        if (applied) stored[0].hidden = true
        if (run !== 'timeout') return answer()
        return new Promise<Response>((_, reject) => {
          init.signal!.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          )
        })
      },
    })
    open()
    await loaded()
    const fail = async () => {
      if (run === 'timeout') vi.useFakeTimers()
      const hide = press('Hide from students: Vocabulary')
      if (run === 'timeout') {
        await act(() => vi.advanceTimersByTimeAsync(31_000))
        vi.useRealTimers()
      }
      await within(head('Vocabulary')).findByRole('alert')
      await settle()
      return hide
    }

    // when the teacher presses "Hide from students"
    const hide = await fail()

    // then the generic alert stands in the part, focus stays, not marked, list read again
    expect(within(head('Vocabulary')).getByRole('alert').textContent, run).toBe(
      en.errors.generic,
    )
    expect(document.activeElement).toBe(hide)
    expect(sent(`GET ${PARTS}`)).toHaveLength(2)
    expect(hide.hasAttribute('aria-disabled')).toBe(false)

    // and a new press sends again; this time the list answers the part hidden
    expect(sent(HIDE('p1'))).toHaveLength(1)
    await free()
    expect(unmarked('Vocabulary')).toBe(true)
    applied = true
    await fail()
    expect(sent(HIDE('p1')), run).toHaveLength(2)
    await waitFor(() => expect(marked('Vocabulary')).toBe(true))
    expect(
      button('Show to students: Vocabulary').textContent,
      'the button follows the read',
    ).toBe(en.parts.visibility.show)
    expect(within(head('Vocabulary')).getByRole('alert')).toBeTruthy()
    cleanup()
  }

  // and a 401 runs the session-ended flow
  two()
  let ended = false
  backend({
    'GET me': () =>
      ended
        ? problem(401, 'UNAUTHENTICATED')
        : json({
            id: '1',
            name: 'Anna Smith',
            email: 'anna@example.com',
            role: 'TEACHER',
            timeZone: 'UTC',
          }),
    [HIDE('p1')]: () => {
      ended = true
      return problem(401, 'UNAUTHENTICATED')
    },
  })
  open()
  await loaded()
  press('Hide from students: Vocabulary')
  await screen.findByText(en.login.sessionEnded)
  expect(sent(`GET ${PARTS}`)).toHaveLength(1)
})

const three = () =>
  setStored(
    part('p1', 'Vocabulary'),
    part('p2', 'Page 1', true),
    part('p3', 'Dialogues'),
  )

test('[web-content-structure/R28-S7] A part or lesson deleted meanwhile', async () => {
  const gone = en.parts.errors.gone

  // the part deleted in another tab: focus goes to the next head, unless moved meanwhile
  for (const moved of [false, true]) {
    three()
    const call = held()
    backend({ [SHOW('p2')]: () => call.response })
    open()
    await loaded('Alpha', 'Beta', 'Delta')
    press('Show to students: Page 1')
    const elsewhere = button('Rename: Vocabulary')
    if (moved) act(() => elsewhere.focus())
    stored = stored.filter((row) => row.id !== 'p2')

    await call.release(problem(404))

    expect(await within(main()).findByText(gone)).toBeTruthy()
    expect(sent(`GET ${PARTS}`)).toHaveLength(2)
    expect(titles()).toEqual(['Vocabulary', 'Dialogues'])
    if (moved) {
      await settle()
      expect(document.activeElement).toBe(elsewhere)
    } else {
      await waitForFocus(() => heading('Dialogues'))
    }
    cleanup()
  }

  // the lesson deleted: not found, focus on the h1
  three()
  let lessonGone = false
  backend({
    [SHOW('p2')]: () => {
      lessonGone = true
      return problem(404)
    },
    [`GET ${PARTS}`]: () => (lessonGone ? problem(404) : json(stored)),
  })
  open()
  await loaded('Alpha', 'Beta', 'Delta')
  press('Show to students: Page 1')
  expect(await within(main()).findByText(en.parts.lessonNotFound)).toBeTruthy()
  await waitForFocus(() => screen.getByRole('heading', { level: 1 }))
  cleanup()

  // a 404 while the list still holds the part: it stays with the generic alert
  three()
  backend({ [SHOW('p2')]: () => problem(404) })
  open()
  await loaded('Alpha', 'Beta', 'Delta')
  press('Show to students: Page 1')
  const alert = await within(head('Page 1')).findByRole('alert')
  expect(alert.textContent).toBe(en.errors.generic)
  expect(sent(`GET ${PARTS}`)).toHaveLength(2)
  expect(within(main()).queryByText(gone)).toBeNull()
  expect(marked('Page 1')).toBe(true)
  cleanup()

  // a 404 while that read fails: both alerts, "Try again", and a new press sends again
  three()
  let reads = 0
  backend({
    [SHOW('p2')]: () => problem(404),
    [`GET ${PARTS}`]: () =>
      reads++ === 0 ? json(stored) : problem(500, 'INTERNAL_ERROR'),
  })
  open()
  await loaded('Alpha', 'Beta', 'Delta')
  press('Show to students: Page 1')
  expect((await within(head('Page 1')).findByRole('alert')).textContent).toBe(
    en.errors.generic,
  )
  expect(within(main()).getByText(en.parts.loadFailed)).toBeTruthy()
  expect(
    within(main()).getByRole('button', { name: en.ui.tryAgain }),
  ).toBeTruthy()
  await free('Rename: Vocabulary')
  press('Show to students: Page 1')
  expect(sent(SHOW('p2'))).toHaveLength(2)
})

test('[web-content-structure/R28-S8] The part was already hidden or shown elsewhere', async () => {
  for (const run of ['hide', 'show'] as const) {
    // given a part that another tab has already changed
    two()
    backend()
    open()
    await loaded()
    const [name, id] = run === 'hide' ? ['Vocabulary', 'p1'] : ['Page 1', 'p2']
    stored.find((row) => row.id === id)!.hidden = run === 'hide'

    // when the teacher presses its button and the call answers 200
    press(
      run === 'hide'
        ? `Hide from students: ${name}`
        : `Show to students: ${name}`,
    )

    // then the answered state is shown, announced as after a change, with no error
    await announced(
      run === 'hide'
        ? `Part “${name}” is hidden from students.`
        : `Part “${name}” is shown to students.`,
    )
    expect((run === 'hide' ? marked : unmarked)(name)).toBe(true)
    expect(
      button(
        run === 'hide'
          ? `Show to students: ${name}`
          : `Hide from students: ${name}`,
      ),
    ).toBeTruthy()
    await settle()
    expect(screen.queryByRole('alert')).toBeNull()
    cleanup()
  }
})

test('[web-content-structure/R28-S9] A late answer undoes no newer change of the list', async () => {
  const lesson = () =>
    setStored(part('p1', 'A'), part('p2', 'B'), part('p3', 'C'))
  const old = part('p1', 'A', true)

  // given "A", "B", "C", the items of "C" held and the PUT for "A" held
  lesson()
  const items = held()
  const put = held()
  const after = held()
  let reads = 0
  backend({
    [itemsOf('p3')]: () => items.response,
    [HIDE('p1')]: () => put.response,
    [`GET ${PARTS}`]: () => {
      reads++
      if (reads === 1) return json(stored)
      if (reads === 2) {
        return json([
          { ...part('p2', 'B'), position: 1 },
          { ...part('p1', 'A2'), position: 2 },
          { ...part('p4', 'D'), position: 3 },
        ])
      }
      return after.response
    },
  })
  open()
  await loaded()
  press('Hide from students: A')

  // when the items of "C" answer 404, then the PUT answers with the old part
  await items.release(problem(404))
  await waitFor(() => expect(titles()).toEqual(['B', 'A2', 'D']))
  await put.release(json({ ...old, position: 1 }))

  // then the newer list stays and only "A2" is marked
  await announced('Part “A2” is hidden from students.')
  expect(sent(`GET ${PARTS}`)).toHaveLength(3)
  expect(titles()).toEqual(['B', 'A2', 'D'])
  expect(marked('A2')).toBe(true)
  expect(unmarked('B')).toBe(true)
  expect(unmarked('D')).toBe(true)
  cleanup()

  // and a parts read that started before the PUT answered does not remove the mark
  lesson()
  const lateItems = held()
  const latePut = held()
  const early = held()
  const newest = held()
  reads = 0
  backend({
    [itemsOf('p3')]: () => lateItems.response,
    [HIDE('p1')]: () => latePut.response,
    [`GET ${PARTS}`]: () => {
      reads++
      if (reads === 1) return json(stored)
      return reads === 2 ? early.response : newest.response
    },
  })
  open()
  await loaded()
  press('Hide from students: A')
  await lateItems.release(problem(404))
  await waitFor(() => expect(sent(`GET ${PARTS}`)).toHaveLength(2))
  await latePut.release(json(old))
  await waitFor(() => expect(marked('A')).toBe(true))

  await early.release(json(stored))
  await settle()
  expect(marked('A')).toBe(true)
})

test('[web-content-structure/R28-S10] Typed text survives a show, a hide and a 404', async () => {
  const editor = () =>
    screen.getByRole('region', { name: en.items.editor.label })
  const field = (name: string) =>
    within(editor()).getByRole<HTMLInputElement>('textbox', { name })
  for (const run of ['saved', 'draft'] as const) {
    // given an open saved item, or an open new draft, of "Vocabulary" with typed text and
    // title, and "Dialogues" deleted in another tab
    three()
    backend()
    open(run === 'saved' ? '?item=i1' : '')
    await loaded('Alpha', 'Beta', 'Delta')
    if (run === 'draft') {
      fireEvent.click(
        within(head('Vocabulary')).getByRole('button', { name: en.items.add }),
      )
      // A type with no starting payload opens a draft.
      fireEvent.click(
        within(
          screen.getByRole('list', { name: en.items.picker.label }),
        ).getAllByRole('button', { name: /Gap fill/ })[0],
      )
    }
    await screen.findByRole('textbox', { name: en.items.editor.titleLabel })
    const body = () =>
      within(editor()).getAllByRole<HTMLInputElement>('textbox')[1]
    fireEvent.change(field(en.items.editor.titleLabel), {
      target: { value: 'Typed title' },
    })
    fireEvent.change(body(), { target: { value: 'Typed text' } })
    const reads = sent(itemsOf('p1')).length
    const kept = () => {
      expect(field(en.items.editor.titleLabel).value, run).toBe('Typed title')
      expect(body().value).toBe('Typed text')
      if (run === 'saved') {
        expect(
          within(editor()).getByText(en.items.editor.note.unsaved),
        ).toBeTruthy()
      } else {
        expect(
          within(editor()).getByRole('button', { name: en.items.editor.save }),
        ).toBeTruthy()
      }
      expect(sent(itemsOf('p1'))).toHaveLength(reads)
    }

    // when the teacher hides "Vocabulary", shows it, and presses the deleted part's button
    press('Hide from students: Vocabulary')
    await announced('Part “Vocabulary” is hidden from students.')
    await free()
    kept()
    press('Show to students: Vocabulary')
    await announced('Part “Vocabulary” is shown to students.')
    await free()
    kept()
    stored = stored.filter((row) => row.id !== 'p3')
    press('Hide from students: Dialogues')
    expect(await within(main()).findByText(en.parts.errors.gone)).toBeTruthy()
    await free()

    // then the typed text and title stay, with no items request of "Vocabulary"
    kept()
    cleanup()
  }

  // and when the part answering 404 holds the open changed item, the editor shows the gone
  // state with the typed text kept
  three()
  backend()
  open('?item=i2')
  await loaded('Alpha', 'Beta', 'Delta')
  await screen.findByRole('textbox', { name: en.items.editor.titleLabel })
  fireEvent.change(field(en.items.editor.titleLabel), {
    target: { value: 'Typed title' },
  })
  fireEvent.change(field(en.items.theory.textLabel), {
    target: { value: 'Typed text' },
  })
  stored = stored.filter((row) => row.id !== 'p2')

  press('Show to students: Page 1')

  await waitForFocus(() =>
    within(editor()).getByRole('button', { name: en.items.editor.gone.close }),
  )
  expect(field(en.items.editor.titleLabel).value).toBe('Typed title')
  expect(field(en.items.theory.textLabel).value).toBe('Typed text')
  expect(titles()).toEqual(['Vocabulary', 'Dialogues'])
})
