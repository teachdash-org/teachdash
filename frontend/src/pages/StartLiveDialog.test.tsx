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
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import { setWide } from '../test-viewport'

// Starting a live lesson from the lesson page (web-live-lesson R1).

vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const fetchMock = vi.fn()

beforeEach(async () => {
  await i18next.changeLanguage('en')
  vi.stubGlobal('fetch', fetchMock)
  setWide(true)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
})

afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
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

const row = (id: string, title: string, position = 1) => ({
  id,
  title,
  position,
  createdAt: '',
  updatedAt: '',
})

const item = (type: string, id: string, payload: unknown, hint: unknown) => ({
  id,
  type,
  title: `Title ${id}`,
  payload,
  position: 1,
  version: 1,
  createdAt: '',
  updatedAt: '',
  teacherOnly: false,
  hint,
  maxAttempts: null,
})

const PARTS = 'teacher/courses/c1/lessons/l1/parts'
const ITEMS = `${PARTS}/p1/items`

type Route = () => Response | Promise<Response>

// Answers by "METHOD path". `items` are those of the only part.
function backend(
  routes: Record<string, Route> = {},
  items: unknown[] = [item('theory', 'i1', { markdown: 'Saved' }, null)],
) {
  const course = {
    id: 'c1',
    title: 'Russian A2',
    instructionLanguage: 'ru',
    targetLanguage: null,
  }
  const all: Record<string, Route> = {
    'GET me': () =>
      json({
        id: '1',
        name: 'Anna Smith',
        email: 'anna@example.com',
        role: 'TEACHER',
        timeZone: 'UTC',
      }),
    'GET teacher/courses/c1': () => json(course),
    'GET teacher/courses?page=0&size=100': () =>
      json({ items: [course], total: 1 }),
    'GET teacher/courses/c1/lessons': () =>
      json([row('l1', 'Прошедшее время')]),
    [`GET ${PARTS}`]: () =>
      json([row('p1', 'Vocabulary'), row('p2', 'Dialogues', 2)]),
    [`GET ${ITEMS}`]: () => json(items),
    [`GET ${PARTS}/p2/items`]: () => json([]),
    ...routes,
  }
  fetchMock.mockImplementation((url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    const route = all[key]
    return Promise.resolve(route ? route() : problem(500, 'INTERNAL_ERROR'))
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
    release: () => act(async () => release()),
  }
}

// Every request, as "METHOD path".
const requests = () =>
  (fetchMock.mock.calls as [string, RequestInit | undefined][]).map(
    ([url, init]) => `${init?.method ?? 'GET'} ${url.replace('/api/', '')}`,
  )
const writes = () => requests().filter((call) => !call.startsWith('GET '))

const seen = { search: '' }
function Probe() {
  const location = useLocation()
  useLayoutEffect(() => {
    seen.search = location.search
  })
  return null
}

const lessonPath = '/teacher/courses/c1/lessons/l1'

function openPage(query = '') {
  return render(
    <MemoryRouter initialEntries={[`${lessonPath}${query}`]}>
      <App />
      <Probe />
    </MemoryRouter>,
  )
}

const main = () => screen.getByRole('main')
const h1 = () => screen.getByRole('heading', { level: 1 })
const startName = en.live.start.action
const startButton = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: startName })
const noStartButton = () =>
  expect(screen.queryByRole('button', { name: startName })).toBeNull()
const dialog = (name: string) => screen.queryByRole('dialog', { name })
const startDialog = () => dialog(startName)
const question = () => dialog(en.items.discard.title)
const click = (element: Element) => act(async () => fireEvent.click(element))
// Presses the button as a keyboard does: it has the focus.
const press = () => {
  startButton().focus()
  return click(startButton())
}
const answer = (name: string) =>
  click(screen.getByRole('button', { name, hidden: false }))
const cancel = () => answer(en.live.start.cancel)
const rowsShown = () =>
  waitFor(() => expect(document.querySelector('[data-item-id]')).not.toBeNull())
const pane = () => screen.getByRole('region', { name: en.items.editor.label })
const titleField = () =>
  within(pane()).getByRole<HTMLInputElement>('textbox', {
    name: en.items.editor.titleLabel,
  })
const rename = (value: string) =>
  fireEvent.change(titleField(), { target: { value } })
const unsavedNote = () =>
  within(pane()).queryByText(en.items.editor.note.unsaved)

async function openItem(query = '?item=i1') {
  openPage(query)
  await screen.findByRole('region', { name: en.items.editor.label })
  await waitFor(() => expect(startButton()).toBeTruthy())
}

test('[web-live-lesson/R1-S1] The button is the last one of the head, and loading asks for nothing', async () => {
  // given the lesson page at 64rem and wider
  backend()
  openPage()
  await rowsShown()

  // then a quiet button with the play icon and its word follows "Import from a file"
  const button = startButton()
  const importLink = screen.getByRole('link', { name: en.imports.entry })
  expect(button.textContent).toBe(startName)
  expect(button.className).toContain('quiet')
  const path = button.querySelector('svg path')!.getAttribute('d')
  expect(path).toBe('M7 5v10l8-5z')
  expect(button.previousElementSibling).toBe(importLink)
  expect(button.nextElementSibling).toBeNull()
  // and it is the next tab stop after it
  const stops = Array.from(
    document.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
  ).filter((el) => el.tabIndex >= 0)
  expect(stops.indexOf(button)).toBe(stops.indexOf(importLink) + 1)

  // and no students request and no live-session request was sent
  expect(
    requests().filter((call) => /students|live-sessions/.test(call)),
  ).toEqual([])
  expect(startDialog()).toBeNull()
})

test('[web-live-lesson/R1-S1] While the page loads or has failed the button’s place is kept unseen', async () => {
  for (const run of ['loading', 'failed']) {
    // given the parts request pending, and in a second run failed
    const parts = held(() => problem(500, 'INTERNAL_ERROR'))
    backend({ [`GET ${PARTS}`]: parts.route })
    openPage()
    if (run === 'failed') {
      await parts.release()
      await screen.findByRole('button', { name: en.ui.tryAgain })
    } else {
      await screen.findByText(en.ui.loading, { selector: 'main p' })
    }

    // then the place holds the same label, unfocusable and out of the accessibility tree
    const place = document.querySelector(`[data-label="${startName}"]`)
    expect(place, run).not.toBeNull()
    const unseen = place!.parentElement!
    expect(unseen.getAttribute('aria-hidden'), run).toBe('true')
    expect(unseen.tagName, run).toBe('SPAN')
    expect(unseen.querySelector('svg'), run).not.toBeNull()
    expect(unseen.nextElementSibling, run).toBeNull()
    noStartButton()
    cleanup()
  }
})

test('[web-live-lesson/R1-S1] There is no button in select mode, on not-found or in the phone editor view', async () => {
  // given select mode
  backend()
  openPage()
  await rowsShown()
  await answer(en.homeworkSelect.start)
  await screen.findByRole('button', { name: en.homeworkSelect.cancel })
  noStartButton()
  cleanup()

  // given the lesson not found
  backend({
    'GET teacher/courses/c1/lessons': () => problem(404, 'NOT_FOUND'),
  })
  openPage()
  await screen.findByText(en.parts.lessonNotFound)
  noStartButton()
  cleanup()

  // given the editor view below 64rem
  setWide(false)
  backend()
  openPage('?item=i1')
  await screen.findByRole('region', { name: en.items.editor.label })
  noStartButton()
})

test('[web-live-lesson/R1-S2] A press while a part move is pending does nothing', async () => {
  // given a part move that holds the page
  const move = held(() => json({}))
  backend({ [`PATCH ${PARTS}/p2/position`]: move.route })
  openPage()
  await rowsShown()
  await answer(`Up: Dialogues`)
  const sent = requests().length

  // when the teacher presses the button
  await press()

  // then no dialog opens and no request is sent
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(requests()).toHaveLength(sent)
})

test('[web-live-lesson/R1-S2] A press while an item request is pending does nothing', async () => {
  // given an item move that holds the page
  const move = held(() => json({}))
  backend({ [`PATCH ${ITEMS}/i2/position`]: move.route }, [
    item('theory', 'i1', { markdown: 'A' }, null),
    { ...item('theory', 'i2', { markdown: 'B' }, null), position: 2 },
  ])
  await openItem('?item=i2')
  await click(within(pane()).getByRole('button', { name: /^Up/ }))
  expect(writes()).toHaveLength(1)
  const sent = requests().length

  // when the teacher presses the button
  await press()

  // then no dialog opens and no request is sent
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(requests()).toHaveLength(sent)
})

test('[web-live-lesson/R1-S3] Unsaved text of a saved item is asked about first', async () => {
  // given a saved item open with unsaved text
  backend()
  await openItem()
  rename('Typed')

  // when the teacher presses the button
  await press()

  // then the question opens and nothing is asked of the students
  expect(question()).not.toBeNull()
  expect(startDialog()).toBeNull()
  expect(requests().filter((call) => call.includes('students'))).toEqual([])

  // and "Keep editing" keeps the text, with focus on the button and no start dialog
  await answer(en.items.discard.cancel)
  expect(question()).toBeNull()
  expect(startDialog()).toBeNull()
  expect(titleField().value).toBe('Typed')
  expect(document.activeElement).toBe(startButton())

  // when it is pressed again and the changes are discarded
  await press()
  await answer(en.items.discard.confirm)

  // then the typed text is gone and the start dialog opens
  expect(startDialog()).not.toBeNull()
  expect(titleField().value).toBe('Title i1')

  // and after "Cancel" nothing is unsaved and nothing was saved
  await cancel()
  expect(titleField().value).toBe('Title i1')
  expect(unsavedNote()).toBeNull()
  expect(writes()).toEqual([])
  expect(seen.search).toBe('?item=i1')
})

test('[web-live-lesson/R1-S3] A typed hint alone is asked about and dropped', async () => {
  // given only a typed hint unsaved
  backend({}, [item('gap-fill', 'i1', { segments: [] }, 'Stored')])
  await openItem()
  const hint = () =>
    within(pane()).getByRole<HTMLTextAreaElement>('textbox', {
      name: en.items.answering.hint,
    })
  fireEvent.change(hint(), { target: { value: 'Typed' } })

  // when the teacher presses the button and discards
  await press()
  expect(question()).not.toBeNull()
  await answer(en.items.discard.confirm)
  expect(startDialog()).not.toBeNull()
  await cancel()

  // then the stored hint is back, nothing is unsaved and no settings request was sent
  expect(hint().value).toBe('Stored')
  expect(within(main()).queryByText(en.items.editor.note.unsaved)).toBeNull()
  expect(writes()).toEqual([])
})

test('[web-live-lesson/R1-S3] With nothing unsaved the dialog opens at once and nothing is dropped', async () => {
  // given an untouched saved item, and in a second run an untouched new draft
  backend()
  await openItem()
  await press()
  expect(question()).toBeNull()
  expect(startDialog()).not.toBeNull()
  expect(seen.search).toBe('?item=i1')
  cleanup()

  backend()
  openPage()
  await rowsShown()
  await pickGapFill()
  await press()
  expect(question()).toBeNull()
  expect(startDialog()).not.toBeNull()
  await cancel()
  expect(document.querySelectorAll('[data-draft-row]')).toHaveLength(1)
  expect(seen.search).toBe('?item=new')
})

// Opens a draft of a gap-fill item in "Vocabulary".
async function pickGapFill() {
  await click(screen.getAllByRole('button', { name: en.items.add })[0])
  await click(
    within(screen.getByRole('list', { name: en.items.picker.label })).getByRole(
      'button',
      { name: new RegExp(`^${en.items.types.gapFill.full}(?! with)`) },
    ),
  )
  await waitFor(() =>
    expect(document.querySelectorAll('[data-draft-row]')).toHaveLength(1),
  )
}

test('[web-live-lesson/R1-S4] An unsaved new item is asked about first and then gone', async () => {
  // given a draft of a new item with typed text
  backend()
  openPage()
  await rowsShown()
  await pickGapFill()
  rename('Typed')

  // when the teacher presses the button and discards
  await press()
  expect(question()).not.toBeNull()
  await answer(en.items.discard.confirm)

  // then the draft, its row and `?item` are gone and the start dialog opens
  expect(startDialog()).not.toBeNull()
  await waitFor(() => expect(seen.search).toBe(''))
  expect(document.querySelectorAll('[data-draft-row]')).toHaveLength(0)

  // and after "Cancel" the draft does not come back and nothing was created
  await cancel()
  expect(document.querySelectorAll('[data-draft-row]')).toHaveLength(0)
  expect(screen.queryByDisplayValue('Typed')).toBeNull()
  expect(writes()).toEqual([])
})

test.each(['Cancel', 'Escape', 'the close button'])(
  '[web-live-lesson/R1-S20] Closing by %s starts nothing and returns focus',
  async (way) => {
    // given the dialog open, with focus on "Cancel"
    backend()
    openPage()
    await rowsShown()
    await press()
    const cancelButton = screen.getByRole('button', {
      name: en.live.start.cancel,
    })
    expect(document.activeElement).toBe(cancelButton)

    // when the teacher closes it
    if (way === 'Cancel') await cancel()
    else if (way === 'Escape') {
      await act(async () => {
        fireEvent(startDialog()!, new Event('cancel', { cancelable: true }))
      })
    } else await answer(en.ui.closeDialog)

    // then no start request is sent and focus is on the button
    expect(startDialog()).toBeNull()
    expect(writes()).toEqual([])
    expect(document.activeElement).toBe(startButton())
  },
)

test('[web-live-lesson/R1-S20] With the button gone, focus goes to the heading', async () => {
  // given the dialog open over an item, then the window narrowed to the editor view
  backend()
  await openItem()
  await press()
  act(() => setWide(false))
  noStartButton()

  // when the teacher closes the dialog
  await cancel()

  // then focus is on the h1
  expect(startDialog()).toBeNull()
  expect(document.activeElement).toBe(h1())
})
