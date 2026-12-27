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

// Showing all hidden parts (web-content-structure R29), the pressed button's place
// (R28-S11), Russian and the keyboard (R30).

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
const SHOW_ALL = `POST ${PARTS}/show-all`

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
    if (key === SHOW_ALL) {
      stored.forEach((row) => {
        row.hidden = false
      })
      return Promise.resolve(json(stored))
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

const announced = (text: string) =>
  waitFor(() => expect(statusTexts(within(main()))).toContain(text))

const showAllButton = () =>
  // Also while it runs, under its busy label.
  within(main()).queryByRole<HTMLButtonElement>('button', {
    name: new RegExp(
      `^(${en.parts.visibility.showAll}|${en.parts.visibility.showingAll})$`,
    ),
  })
const pressShowAll = () => press(en.parts.visibility.showAll)
const banner = (text: string) =>
  within(main()).getByText(text, { selector: '[role="status"] *' })

// "Vocabulary" is visible, the two others are hidden.
const lesson = () =>
  setStored(
    part('p1', 'Vocabulary'),
    part('p2', 'Page 1', true),
    part('p3', 'Dialogues', true),
  )

async function ready() {
  await loaded('Alpha', 'Beta', 'Delta')
}

test('[web-content-structure/R29-S1] The button stands only while a part is hidden', async () => {
  const runs: [string, PartRow[], boolean][] = [
    ['one hidden', [part('p1', 'A'), part('p2', 'B', true)], true],
    ['all hidden', [part('p1', 'A', true), part('p2', 'B', true)], true],
    ['none hidden', [part('p1', 'A'), part('p2', 'B')], false],
    ['no part', [], false],
  ]
  for (const [run, rows, shown] of runs) {
    setStored(...rows)
    backend()
    open()
    if (rows.length) await loaded()
    else await screen.findByText(en.parts.empty, {}, { timeout: 5000 })

    if (!shown) {
      expect(showAllButton(), run).toBeNull()
    } else {
      const all = showAllButton()!
      expect(all.className, run).toContain('secondary')
      // alone in its row, above the list
      expect(all.parentElement!.children).toHaveLength(1)
      expect(
        all.compareDocumentPosition(list()) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(list().contains(all)).toBe(false)
    }
    cleanup()
  }

  // and in select mode there is none
  setStored(part('p1', 'A'), part('p2', 'B', true))
  backend()
  open()
  await loaded()
  expect(showAllButton()).not.toBeNull()
  fireEvent.click(button(en.homeworkSelect.start))
  expect(showAllButton()).toBeNull()
})

test('[web-content-structure/R29-S2] Every part is shown and focus goes to the lesson title', async () => {
  for (const moved of [false, true]) {
    // given two hidden and one visible part, one already shown in another tab
    lesson()
    const call = held()
    backend({ [SHOW_ALL]: () => call.response })
    open()
    await ready()
    stored[1].hidden = false
    const scroll = vi.fn()
    window.scrollBy = scroll
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      () => ({ top: showAllButton() ? 300 : 200 }) as DOMRect,
    )

    // when the teacher presses the button and the POST answers all visible
    pressShowAll()
    const elsewhere = button('Rename: Vocabulary')
    if (moved) act(() => elsewhere.focus())
    stored.forEach((row) => (row.hidden = false))
    await call.release(json(stored))
    await waitFor(() => expect(showAllButton()).toBeNull())

    // then one POST with no body and no dialog
    expect(writes()).toEqual([SHOW_ALL])
    expect(sent(SHOW_ALL)[0].body).toBeUndefined()
    expect(screen.queryByRole('dialog')).toBeNull()
    // and no mark, every button reads "Hide from students"
    for (const name of ['Vocabulary', 'Page 1', 'Dialogues']) {
      expect(unmarked(name), name).toBe(true)
      expect(button(`Hide from students: ${name}`).textContent).toBe(
        en.parts.visibility.hide,
      )
    }
    // and the success banner, focus on the h1 unless moved, nothing held
    expect(banner(en.parts.visibility.allShown)).toBeTruthy()
    if (moved) {
      await settle()
      expect(document.activeElement).toBe(elsewhere)
    } else {
      await waitForFocus(() => screen.getByRole('heading', { level: 1 }))
    }
    expect(scroll).not.toHaveBeenCalled()
    cleanup()
  }
})

test('[web-content-structure/R29-S3] While the call runs', async () => {
  // given the POST held
  lesson()
  const call = held()
  backend({ [SHOW_ALL]: () => call.response })
  open()
  await ready()

  // when the button is pressed twice, then "Rename" of a part and "Show" of another
  const all = pressShowAll()
  fireEvent.click(all)
  fireEvent.click(button('Rename: Vocabulary'))
  fireEvent.click(button('Show to students: Page 1'))
  await settle()

  // then one POST and nothing else
  expect(writes()).toEqual([SHOW_ALL])
  expect(screen.queryByRole('dialog')).toBeNull()
  // and it reads "Showing…", aria-disabled, focused, the other label kept as its width
  expect(all.textContent).toBe(en.parts.visibility.showingAll)
  expect(all.getAttribute('aria-disabled')).toBe('true')
  expect(all.disabled).toBe(false)
  expect(all.querySelector('[data-label]')!.getAttribute('data-label')).toBe(
    en.parts.visibility.showAll,
  )
  expect(document.activeElement).toBe(all)
  expect(marked('Page 1')).toBe(true)
  expect(marked('Dialogues')).toBe(true)
  await call.release(json(stored))
})

test('[web-content-structure/R29-S4] Show all that fails', async () => {
  const runs: [string, () => Promise<Response>][] = [
    ['500', () => Promise.resolve(problem(500, 'INTERNAL_ERROR'))],
    ['403', () => Promise.resolve(problem(403, 'CSRF_INVALID'))],
    ['network', () => Promise.reject(new TypeError('offline'))],
    ['timeout', () => new Promise<Response>(() => {})],
  ]
  for (const [run, answer] of runs) {
    for (const moved of [false, true]) {
      // given two hidden parts whose show-all fails
      lesson()
      let applied = false
      backend({
        [SHOW_ALL]: (init) => {
          if (applied) stored.forEach((row) => (row.hidden = false))
          if (run !== 'timeout') return answer()
          return new Promise<Response>((_, reject) => {
            init.signal!.addEventListener('abort', () =>
              reject(new DOMException('aborted', 'AbortError')),
            )
          })
        },
      })
      open()
      await ready()
      const fail = async (away?: () => HTMLElement) => {
        if (run === 'timeout') vi.useFakeTimers()
        const all = pressShowAll()
        if (away) act(() => away().focus())
        if (run === 'timeout') {
          await act(() => vi.advanceTimersByTimeAsync(31_000))
          vi.useRealTimers()
        }
        await within(main()).findByText(en.errors.generic)
        await settle()
        return all
      }

      // when the teacher presses the button
      const all = await fail()

      // then the page's danger banner, the marks and the focused button stay, parts read
      const alert = within(main()).getByRole('alert')
      expect(alert.textContent, run).toBe(en.errors.generic)
      expect(list().contains(alert)).toBe(false)
      expect(marked('Page 1')).toBe(true)
      expect(marked('Dialogues')).toBe(true)
      expect(showAllButton()).toBe(all)
      expect(document.activeElement).toBe(all)
      expect(all.hasAttribute('aria-disabled')).toBe(false)
      expect(sent(`GET ${PARTS}`)).toHaveLength(2)

      // and a new press sends again; the parts now all answer as visible
      await free('Rename: Vocabulary')
      applied = true
      const elsewhere = () => button('Rename: Vocabulary')
      await fail(moved ? elsewhere : undefined)
      expect(sent(SHOW_ALL), run).toHaveLength(2)
      await waitFor(() => expect(showAllButton()).toBeNull())
      expect(unmarked('Page 1')).toBe(true)
      expect(unmarked('Dialogues')).toBe(true)
      if (moved) {
        await settle()
        expect(document.activeElement).toBe(elsewhere())
      } else {
        await waitForFocus(() => screen.getByRole('heading', { level: 1 }))
      }
      cleanup()
    }
  }

  // and a 404 is the lesson
  lesson()
  backend({ [SHOW_ALL]: () => problem(404) })
  open()
  await ready()
  pressShowAll()
  expect(await within(main()).findByText(en.parts.lessonNotFound)).toBeTruthy()
  await waitForFocus(() => screen.getByRole('heading', { level: 1 }))
  cleanup()

  // and a 401 runs the session-ended flow
  lesson()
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
    [SHOW_ALL]: () => {
      ended = true
      return problem(401, 'UNAUTHENTICATED')
    },
  })
  open()
  await ready()
  pressShowAll()
  await screen.findByText(en.login.sessionEnded)
  expect(sent(`GET ${PARTS}`)).toHaveLength(1)
})

test('[web-content-structure/R29-S5] The button goes with the last hidden part', async () => {
  // given two hidden parts
  setStored(part('p1', 'Vocabulary', true), part('p2', 'Page 1', true))
  backend()
  open()
  await loaded()
  const scroll = vi.fn()
  window.scrollBy = scroll
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => ({ top: showAllButton() ? 300 : 200 }) as DOMRect,
  )

  // when the teacher shows the first with its own button
  press('Show to students: Vocabulary')
  await announced('Part “Vocabulary” is shown to students.')
  await free()

  // then "Show all" is still there
  expect(showAllButton()).not.toBeNull()

  // and after the second it is gone, focus stays on the pressed button, which is held
  const second = press('Show to students: Page 1')
  await announced('Part “Page 1” is shown to students.')
  expect(showAllButton()).toBeNull()
  expect(document.activeElement).toBe(second)
  expect(scroll.mock.calls).toEqual([[{ top: -100, behavior: 'instant' }]])
})

test('[web-content-structure/R29-S6] A late show-all answer keeps newer changes and typed text', async () => {
  // given hidden "A", "B", "C", an open item of "A" with typed text and title, the items of
  // "C" and the POST held
  setStored(part('p1', 'A', true), part('p2', 'B', true), part('p3', 'C', true))
  const items = held()
  const post = held()
  const after = held()
  let reads = 0
  backend({
    [itemsOf('p3')]: () => items.response,
    [SHOW_ALL]: () => post.response,
    [`GET ${PARTS}`]: () => {
      reads++
      if (reads === 1) return json(stored)
      if (reads === 2) {
        return json([
          { ...part('p1', 'A2', true), position: 1 },
          { ...part('p2', 'B', true), position: 2 },
          { ...part('p4', 'D'), position: 3 },
        ])
      }
      return after.response
    },
  })
  open('?item=i1')
  await loaded()
  const editor = () =>
    screen.getByRole('region', { name: en.items.editor.label })
  const title = await within(
    await screen.findByRole('region', { name: en.items.editor.label }),
  ).findByRole<HTMLInputElement>('textbox', {
    name: en.items.editor.titleLabel,
  })
  const text = () =>
    within(editor()).getAllByRole<HTMLInputElement>('textbox')[1]
  fireEvent.change(title, { target: { value: 'Typed title' } })
  fireEvent.change(text(), { target: { value: 'Typed text' } })
  pressShowAll()

  // when the items of "C" answer 404, then the POST answers the three old parts
  await items.release(problem(404))
  await waitFor(() => expect(titles()).toEqual(['A2', 'B', 'D']))
  await post.release(json([part('p1', 'A'), part('p2', 'B'), part('p3', 'C')]))

  // then the newer list stays, "A2" and "B" are not marked, and the typed text stays
  await waitFor(() => expect(showAllButton()).toBeNull())
  expect(sent(`GET ${PARTS}`)).toHaveLength(3)
  expect(titles()).toEqual(['A2', 'B', 'D'])
  expect(unmarked('A2')).toBe(true)
  expect(unmarked('B')).toBe(true)
  expect(title.value).toBe('Typed title')
  expect(text().value).toBe('Typed text')
})

test('[web-content-structure/R28-S11] The pressed button keeps its place', async () => {
  const ROW = 48
  const runs = [
    {
      run: 'the "Show all" row appears',
      rows: [part('p1', 'Vocabulary'), part('p2', 'Page 1')],
      press: 'Hide from students: Vocabulary',
      done: 'Part “Vocabulary” is hidden from students.',
      top: () => (showAllButton() ? 300 + ROW : 300),
      shift: ROW,
    },
    {
      run: 'the "Show all" row leaves',
      rows: [part('p1', 'Vocabulary', true), part('p2', 'Page 1')],
      press: 'Show to students: Vocabulary',
      done: 'Part “Vocabulary” is shown to students.',
      top: () => (showAllButton() ? 300 + ROW : 300),
      shift: -ROW,
    },
    {
      run: 'the label wraps in another way',
      rows: [part('p1', 'Vocabulary', true), part('p2', 'Page 1', true)],
      press: 'Show to students: Vocabulary',
      done: 'Part “Vocabulary” is shown to students.',
      top: (pressed: HTMLElement) =>
        pressed.textContent === en.parts.visibility.hide ? 320 : 300,
      shift: 20,
    },
  ]
  for (const run of runs) {
    // given a scrolled page; the answer takes more than 500 ms
    setStored(...run.rows)
    const call = held()
    const id = 'p1'
    const hide = run.press.startsWith('Hide')
    const key = hide ? HIDE(id) : SHOW(id)
    backend({ [key]: () => call.response })
    let now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    open()
    await loaded()
    const scroll = vi.fn()
    window.scrollBy = scroll
    const pressed = button(run.press)
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: Element) {
        return { top: this === pressed ? run.top(pressed) : 0 } as DOMRect
      },
    )
    press(run.press)
    expect(scroll, run.run).not.toHaveBeenCalled()

    // when the call answers 200
    now += 600
    stored[0].hidden = hide
    await call.release(json(stored[0]))
    await announced(run.done)

    // then the window scrolls by what the button moved
    expect(scroll.mock.calls, run.run).toEqual([
      [{ top: run.shift, behavior: 'instant' }],
    ])
    cleanup()
    vi.restoreAllMocks()
  }

  // and a banner that the press takes away does not move it either, also on the part of the
  // last action
  setStored(part('p1', 'Vocabulary'), part('p2', 'Page 1'))
  const call = held()
  backend({
    [HIDE('p1')]: () => call.response,
    [`PATCH ${PARTS}/p1`]: () => json(stored[0]),
  })
  open()
  await loaded()
  fireEvent.click(button('Rename: Vocabulary'))
  fireEvent.click(screen.getByRole('button', { name: en.parts.rename.submit }))
  const renamed = en.parts.renamed.replace('{{title}}', 'Vocabulary')
  await within(main()).findByText(renamed)
  await settle()
  const scroll = vi.fn()
  window.scrollBy = scroll
  const pressed = button('Hide from students: Vocabulary')
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const banner = within(main()).queryByText(renamed) ? 40 : 0
      return { top: this === pressed ? 300 + banner : 0 } as DOMRect
    },
  )
  press('Hide from students: Vocabulary')

  expect(scroll.mock.calls).toEqual([[{ top: -40, behavior: 'instant' }]])
  await call.release(json({ ...stored[0], hidden: true }))
})

test('[web-content-structure/R30-S1] The Russian texts', async () => {
  await i18next.changeLanguage('ru')
  const call = held()
  setStored(part('p1', 'Разминка'), part('p2', 'Страница 1', true))
  backend({
    'GET teacher/courses/c1': () =>
      json({
        id: 'c1',
        title: 'Курс',
        instructionLanguage: 'ru',
        targetLanguage: null,
      }),
    'GET teacher/courses/c1/lessons': () =>
      json([{ ...part('l1', 'Приветствия'), position: 1 }]),
    [itemsOf('p1')]: () => json([theory('i1', 'Текст один')]),
    [itemsOf('p2')]: () => json([theory('i2', 'Текст два')]),
    [SHOW_ALL]: () => call.response,
  })
  open()
  await loaded('Текст один', 'Текст два')
  const spoken: string[] = []
  const hear = (text: string) => announced(text).then(() => spoken.push(text))
  const show = (title: string) => `Открыть ученикам: ${title}`
  const hide = (title: string) => `Скрыть от учеников: ${title}`
  const rename = `${ru.parts.rename.action}: Разминка`
  const idle = () => free(rename, ru.parts.create.cancel)

  // then the mark and the words are Russian
  expect(
    within(head('Страница 1')).getByText('Скрыто от учеников'),
  ).toBeTruthy()
  expect(button(show('Страница 1')).textContent).toBe('Открыть ученикам')
  expect(button(hide('Разминка')).textContent).toBe('Скрыть от учеников')

  // when the teacher shows and hides each
  press(show('Страница 1'))
  await hear('Часть «Страница 1» открыта ученикам.')
  await idle()
  press(hide('Разминка'))
  await hear('Часть «Разминка» скрыта от учеников.')
  await idle()
  press(show('Разминка'))
  await hear('Часть «Разминка» открыта ученикам.')
  await idle()
  press(hide('Страница 1'))
  await hear('Часть «Страница 1» скрыта от учеников.')
  await idle()

  // and presses the show-all button while it is held, then lets it succeed
  const all = press('Открыть все скрытые части')
  expect(all.textContent).toBe('Открытие…')
  stored.forEach((row) => (row.hidden = false))
  await call.release(json(stored))
  await within(main()).findByText('Все части открыты ученикам.')

  expect(spoken).toHaveLength(4)
  expect(main().textContent).not.toMatch(/[A-Za-z]/)
})

test('[web-content-structure/R30-S3] By keyboard', async () => {
  // given a hidden "Page 1" and a visible "Vocabulary"
  setStored(part('p1', 'Page 1', true), part('p2', 'Vocabulary'))
  backend()
  open()
  await loaded()

  // then the tab order: document order of the enabled buttons, none taken out of it
  const names = [...main().querySelectorAll('button')]
    .filter((element) => !element.disabled && element.tabIndex >= 0)
    .map((element) => element.getAttribute('aria-label') ?? element.textContent)
    .filter((name) =>
      /^(Show all|Delete:|Rename:|Up:|Down:|Show to|Hide from)/.test(name!),
    )
    // The lesson's own "Rename" is in the head, before the outline.
    .filter((name) => name !== 'Rename: Greetings')
  expect(names).toEqual([
    en.parts.visibility.showAll,
    'Delete: Page 1',
    'Rename: Page 1',
    'Down: Page 1',
    'Show to students: Page 1',
    'Delete: Vocabulary',
    'Rename: Vocabulary',
    'Up: Vocabulary',
    'Hide from students: Vocabulary',
  ])

  // and focus stays on the pressed button after each answer. Enter and Space press a native
  // button by a click.
  for (const [name, done] of [
    ['Show to students: Page 1', 'Part “Page 1” is shown to students.'],
    [
      'Hide from students: Vocabulary',
      'Part “Vocabulary” is hidden from students.',
    ],
  ]) {
    const pressed = button(name)
    expect(pressed.type).toBe('button')
    press(name)
    await announced(done)
    await settle()
    expect(document.activeElement).toBe(pressed)
    await free('Rename: Vocabulary')
    act(() => pressed.focus())
    expect(document.activeElement).toBe(pressed)
  }
})
