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
import { StrictMode, useLayoutEffect } from 'react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import { FakeEventSource } from '../test-eventsource'
import { watchCallerRead } from '../test-caller-read'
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
  vi.stubGlobal('EventSource', FakeEventSource)
  setWide(true)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
})

afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.useRealTimers()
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

type Route = (init: RequestInit) => Response | Promise<Response>

const STUDENTS = 'teacher/courses/c1/lessons/l1/students'
const student = (id: string, name: string, open = true) => ({ id, name, open })
const anna = student('u1', 'Анна Петрова')
const boris = student('u2', 'Борис Ёлкин', false)
const vera = student('u3', 'Вера Щукина')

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
    [`GET ${STUDENTS}`]: () => json([anna, boris, vera]),
    ...routes,
  }
  fetchMock.mockImplementation((url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    const route = all[key]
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

// Every request, as "METHOD path".
const requests = () =>
  (fetchMock.mock.calls as [string, RequestInit | undefined][]).map(
    ([url, init]) => `${init?.method ?? 'GET'} ${url.replace('/api/', '')}`,
  )
const writes = () => requests().filter((call) => !call.startsWith('GET '))

const seen = {
  search: '',
  path: '',
  go: (() => undefined) as (delta: number) => void,
}
function Probe() {
  const location = useLocation()
  const navigate = useNavigate()
  useLayoutEffect(() => {
    seen.search = location.search
    seen.path = location.pathname
    seen.go = (delta) => void navigate(delta)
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
// The head's button; the dialog's submit has the same name.
const noStartButton = () =>
  expect(
    screen
      .queryAllByRole('button', { name: startName })
      .filter((button) => !button.closest('dialog')),
  ).toEqual([])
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
  await waitFor(() => expect(titleField()).toBeTruthy())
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
  await waitFor(() => expect(titleField()).toBeTruthy())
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

// A gap-fill payload of one run of text.
const plain = (text: string) => ({ segments: [{ type: 'text', text }] })

test('[web-live-lesson/R1-S3] Discarding while the item is being saved leaves the answer to the row', async () => {
  for (const run of ['stored', 'failed']) {
    // given typed text of a saved item with its "Save" pressed and the PATCH held
    const typed = {
      ...item('gap-fill', 'i1', plain('Typed text'), null),
      title: 'Typed',
      version: 2,
    }
    const save = held(() =>
      run === 'stored' ? json(typed) : problem(500, 'INTERNAL_ERROR'),
    )
    backend({ [`PATCH ${ITEMS}/i1`]: save.route }, [
      item('gap-fill', 'i1', plain('Old text'), null),
    ])
    await openItem()
    const text = () =>
      within(pane()).getByRole<HTMLTextAreaElement>('textbox', {
        name: en.items.gapFill.label,
      })
    rename('Typed')
    fireEvent.change(text(), { target: { value: 'Typed text' } })
    await click(
      within(pane()).getByRole('button', { name: en.items.editor.save }),
    )
    expect(writes(), run).toEqual([`PATCH ${ITEMS}/i1`])

    // when the teacher presses the button, discards, and the PATCH then answers
    await press()
    await answer(en.items.discard.confirm)
    const focused = document.activeElement
    expect(focused?.textContent, run).toBe(en.live.start.cancel)
    await save.release()

    // then the dialog and its focus stay, and the editor shows the stored text with
    // nothing unsaved and no error
    expect(startDialog(), run).not.toBeNull()
    expect(document.activeElement, run).toBe(focused)
    await cancel()
    const stored = run === 'stored' ? 'Typed' : 'Title i1'
    expect(titleField().value, run).toBe(stored)
    const words = run === 'stored' ? 'Typed text' : 'Old text'
    expect(text().value, run).toBe(words)
    expect(
      document.querySelector('[data-item-id="i1"]')!.textContent,
      run,
    ).toContain(words)
    expect(unsavedNote(), run).toBeNull()
    expect(screen.queryByRole('alert'), run).toBeNull()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-live-lesson/R1-S2] A press while the exercise settings are being saved does nothing', async () => {
  // given a typed hint with its save held
  const save = held(() => problem(500, 'INTERNAL_ERROR'))
  backend({ [`PUT ${ITEMS}/i1/hint`]: save.route }, [
    item('gap-fill', 'i1', { segments: [] }, 'Stored'),
  ])
  await openItem()
  const hint = within(pane()).getByRole('textbox', {
    name: en.items.answering.hint,
  })
  fireEvent.change(hint, { target: { value: 'Typed' } })
  await click(
    within(pane()).getByRole('button', { name: en.items.answering.save }),
  )
  expect(writes()).toHaveLength(1)
  const sent = requests().length

  // when the teacher presses the button
  await press()

  // then no question, no dialog and no request
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(requests()).toHaveLength(sent)
})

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

// The list and opening the lesson.

const access = (id: string) =>
  `PUT teacher/courses/c1/students/${id}/lessons/l1/access`
const noContent = () => new Response(null, { status: 204 })
const reads = () => requests().filter((call) => call === `GET ${STUDENTS}`)

// The answers in turn; the last one repeats.
function inTurn(...answers: Route[]): Route {
  let call = 0
  return (init) => answers[Math.min(call++, answers.length - 1)](init)
}
const list =
  (...students: unknown[]): Route =>
  () =>
    json(students)
const notFound = () => problem(404, 'NOT_FOUND')
const broken = () => problem(500, 'INTERNAL_ERROR')
// No answer, until the request is aborted.
const silent: Route = (init) =>
  new Promise((_, reject) => {
    init.signal?.addEventListener('abort', () =>
      reject(new DOMException('aborted', 'AbortError')),
    )
  })
// Lets an answer that was just released reach the screen.
const settle = () =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))

const manyOpen = (count: number) =>
  Array.from({ length: count }, (_, i) => student(`m${i}`, `Ученик ${i + 1}`))

const inDialog = () => within(startDialog()!)
const box = (name: string) =>
  inDialog().getByRole<HTMLInputElement>('checkbox', { name })
const boxNames = () =>
  inDialog()
    .getAllByRole<HTMLInputElement>('checkbox')
    .map((input) => input.labels![0].textContent)
const openName = (name: string) => `Open the lesson: ${name}`
const openButton = (name: string) =>
  inDialog().getByRole<HTMLButtonElement>('button', { name: openName(name) })
const button = (name: string) =>
  inDialog().getByRole<HTMLButtonElement>('button', { name })
const submit = () => button(en.live.start.action)
const cancelButton = () => button(en.live.start.cancel)
const retryButton = () => button(en.ui.tryAgain)
const alerts = () =>
  inDialog()
    .queryAllByRole('alert')
    .map((alert) => alert.textContent)
// A browser takes the focus off a button that gets disabled; jsdom leaves it there.
const loseFocus = () => {
  const passing = document.body.appendChild(document.createElement('button'))
  passing.focus()
  passing.remove()
  expect(document.activeElement).toBe(document.body)
}
// Presses as a keyboard does: the control has the focus.
const pressOn = (element: HTMLElement) => {
  element.focus()
  return click(element)
}

async function openDialog(routes: Record<string, Route> = {}) {
  backend(routes)
  openPage()
  await rowsShown()
  await press()
}
const listed = () =>
  waitFor(() => expect(inDialog().getAllByRole('checkbox')[0]).toBeTruthy())

test('[web-live-lesson/R1-S5] The list and its default ticks', async () => {
  // given a students request that is pending
  const load = held(list(anna, boris, vera))
  await openDialog({ [`GET ${STUDENTS}`]: load.route })
  expect(document.activeElement).toBe(cancelButton())
  expect(reads()).toHaveLength(1)

  // when it answers
  await load.release()
  await listed()

  // then the three names stand under "Students", the open ones ticked
  const group = inDialog().getByRole('group', { name: en.courseStudents.title })
  expect(within(group).getAllByRole('checkbox')).toHaveLength(3)
  expect(boxNames()).toEqual([anna.name, boris.name, vera.name])
  expect(box(anna.name).checked).toBe(true)
  expect(box(vera.name).checked).toBe(true)
  // and the closed student cannot be ticked, says "Closed" and can have the lesson opened
  expect(box(boris.name).checked).toBe(false)
  expect(box(boris.name).disabled).toBe(true)
  const badge = document.getElementById(
    box(boris.name).getAttribute('aria-describedby')!,
  )!
  expect(badge.textContent).toBe(en.lessonAccess.state.closed)
  expect(badge.querySelector('svg path')!.getAttribute('d')).toBe(
    'M7 9V7a3 3 0 0 1 6 0v2',
  )
  expect(openButton(boris.name).textContent).toContain(en.live.start.openLesson)
  expect(box(anna.name).getAttribute('aria-describedby')).toBeNull()
  // and the foot holds "Cancel" and then the submit, with no hint, focus unmoved
  expect(cancelButton().nextElementSibling).toBe(submit())
  expect(submit().disabled).toBe(false)
  expect(inDialog().queryByText(en.live.start.limit)).toBeNull()
  expect(document.activeElement).toBe(cancelButton())
})

test('[web-live-lesson/R1-S6] With more than 30 open students none is ticked and 30 is the limit', async () => {
  // given 31 open students
  const students = manyOpen(31)
  await openDialog({ [`GET ${STUDENTS}`]: list(...students) })
  await listed()
  const boxes = () => inDialog().getAllByRole<HTMLInputElement>('checkbox')
  expect(boxes().filter((input) => input.checked)).toHaveLength(0)
  expect(inDialog().getByText(en.live.start.limit)).toBeTruthy()

  // when the teacher ticks 30 of them
  for (const input of boxes().slice(0, 30)) await click(input)

  // then the 31st is disabled and the ticked ones are not
  expect(boxes()[30].disabled).toBe(true)
  expect(
    boxes()
      .slice(0, 30)
      .every((input) => !input.disabled),
  ).toBe(true)
  // and after one is unticked the 31st is enabled again
  await click(boxes()[0])
  expect(boxes()[30].disabled).toBe(false)
})

test('[web-live-lesson/R1-S6] With 30 open students and a closed one all 30 are ticked', async () => {
  await openDialog({ [`GET ${STUDENTS}`]: list(...manyOpen(30), boris) })
  await listed()

  const boxes = inDialog().getAllByRole<HTMLInputElement>('checkbox')
  expect(boxes.filter((input) => input.checked)).toHaveLength(30)
  expect(inDialog().queryByText(en.live.start.limit)).toBeNull()
})

test('[web-live-lesson/R1-S7] While loading only "Cancel" works, and a late answer changes nothing', async () => {
  for (const [run, late] of [
    ['a list', list(anna)],
    ['a 404', notFound],
  ] as const) {
    // given a pending students request
    const response = late({}) as Response
    const read = watchCallerRead(response)
    const load = held(() => response)
    await openDialog({ [`GET ${STUDENTS}`]: load.route })
    expect(inDialog().getByText(en.ui.loading), run).toBeTruthy()
    expect(cancelButton().disabled, run).toBe(false)
    expect(submit().disabled, run).toBe(true)

    // when the teacher cancels and the answer arrives afterwards
    await cancel()
    await load.release()
    await settle()

    // then the answer was read and changes nothing: no dialog, no not-found state
    expect(read(), run).toBeDefined()
    expect(screen.queryByRole('dialog'), run).toBeNull()
    expect(screen.queryByText(en.parts.lessonNotFound), run).toBeNull()
    expect(document.activeElement, run).toBe(startButton())
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-live-lesson/R1-S7] An answer that a newer load has overtaken changes nothing', async () => {
  // given a strict-mode mount, which loads the list twice; the first load is still pending
  const overtaken = json([student('old', 'Старый Список')])
  const read = watchCallerRead(overtaken)
  const first = held(() => overtaken)
  // A browser fires "close" later, when a remounted dialog is open again; the setup's stand-in
  // fires it at once.
  const close = vi
    .spyOn(HTMLDialogElement.prototype, 'close')
    .mockImplementation(function (this: HTMLDialogElement) {
      this.removeAttribute('open')
      queueMicrotask(() => this.dispatchEvent(new Event('close')))
    })
  backend({ [`GET ${STUDENTS}`]: inTurn(first.route, list(anna)) })
  render(
    <StrictMode>
      <MemoryRouter initialEntries={[lessonPath]}>
        <App />
        <Probe />
      </MemoryRouter>
    </StrictMode>,
  )
  await rowsShown()
  await press()
  await listed()
  expect(reads()).toHaveLength(2)

  // when the first load answers after the second
  await first.release()
  await settle()

  // then it was read and the newer list stays
  expect(read()).toBeDefined()
  expect(boxNames()).toEqual([anna.name])
  close.mockRestore()
})

test('[web-live-lesson/R1-S8] A failed load is retried', async () => {
  // given a load that fails, then a retry that fails, then one that succeeds
  const second = held(broken)
  const third = held(list(anna, boris, vera))
  await openDialog({
    [`GET ${STUDENTS}`]: inTurn(broken, second.route, third.route),
  })
  await screen.findByText(en.live.start.loadFailed)

  // then "Try again" stands where the submit was
  expect(alerts()).toEqual([en.live.start.loadFailed])
  expect(cancelButton().nextElementSibling).toBe(retryButton())
  expect(
    inDialog().queryByRole('button', { name: en.live.start.action }),
  ).toBeNull()

  // and a second press while the retry is pending sends nothing
  await pressOn(retryButton())
  await click(retryButton())
  expect(reads()).toHaveLength(2)

  // and a failed retry keeps the error
  await second.release()
  await settle()
  expect(alerts()).toEqual([en.live.start.loadFailed])
  expect(retryButton().getAttribute('aria-disabled')).toBeNull()

  // and a successful one shows the default ticks, with focus on "Cancel"
  await pressOn(retryButton())
  await third.release()
  await listed()
  expect(box(anna.name).checked).toBe(true)
  expect(box(vera.name).checked).toBe(true)
  expect(box(boris.name).checked).toBe(false)
  expect(alerts()).toEqual([])
  expect(document.activeElement).toBe(cancelButton())
})

test('[web-live-lesson/R1-S8] A retry leaves focus where the person moved it', async () => {
  const retry = held(list(anna))
  await openDialog({ [`GET ${STUDENTS}`]: inTurn(broken, retry.route) })
  await screen.findByText(en.live.start.loadFailed)
  await pressOn(retryButton())
  const close = button(en.ui.closeDialog)
  close.focus()

  await retry.release()
  await listed()

  expect(document.activeElement).toBe(close)
})

test.each(['the first load', 'a retry'])(
  '[web-live-lesson/R1-S9] A 404 of %s shows the not-found state',
  async (run) => {
    // when the students request answers 404
    await openDialog({
      [`GET ${STUDENTS}`]:
        run === 'a retry' ? inTurn(broken, notFound) : notFound,
    })
    if (run === 'a retry') {
      await screen.findByText(en.live.start.loadFailed)
      await pressOn(retryButton())
    }

    // then the dialog is gone, the page is not found and the h1 has focus
    await screen.findByText(en.parts.lessonNotFound)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(h1())
  },
)

test('[web-live-lesson/R1-S10] A course with no students', async () => {
  await openDialog({ [`GET ${STUDENTS}`]: list() })
  await screen.findByText(en.live.start.noStudents)

  const link = inDialog().getByRole('link', { name: en.parts.toCourse })
  expect(link.getAttribute('href')).toBe('/teacher/courses/c1')
  expect(
    inDialog()
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label') ?? b.textContent),
  ).toEqual([en.ui.closeDialog, en.live.start.cancel])
  expect(inDialog().queryByRole('checkbox')).toBeNull()
})

test('[web-live-lesson/R1-S11] The lesson is closed for every student', async () => {
  // given all three closed
  await openDialog({
    [`GET ${STUDENTS}`]: list({ ...anna, open: false }, boris, {
      ...vera,
      open: false,
    }),
  })
  await listed()
  for (const input of inDialog().getAllByRole<HTMLInputElement>('checkbox')) {
    expect(input.checked).toBe(false)
    expect(input.disabled).toBe(true)
  }
  expect(submit().disabled).toBe(false)

  // when the teacher presses the submit
  await pressOn(submit())

  // then nothing is sent, the error shows under the list and the first button has focus
  expect(writes()).toEqual([])
  expect(alerts()).toEqual([en.live.start.choose])
  expect(inDialog().getByRole('list').nextElementSibling!.textContent).toBe(
    en.live.start.choose,
  )
  expect(document.activeElement).toBe(openButton(anna.name))
})

test('[web-live-lesson/R1-S12] Nothing is ticked', async () => {
  // given both open students unticked
  await openDialog()
  await listed()
  await click(box(anna.name))
  await click(box(vera.name))

  // when the teacher presses the submit
  await pressOn(submit())

  // then nothing is sent, the error shows and the first enabled checkbox has focus
  expect(writes()).toEqual([])
  expect(alerts()).toEqual([en.live.start.choose])
  expect(document.activeElement).toBe(box(anna.name))
  // and it is gone as soon as a student is ticked
  await click(box(vera.name))
  expect(alerts()).toEqual([])
  await click(box(vera.name))
  expect(alerts()).toEqual([])
})

const allOpen = list(anna, { ...boris, open: true }, vera)

test('[web-live-lesson/R1-S13] Opening the lesson for a closed student', async () => {
  // given "Вера Щукина" unticked and a second closed student
  const gleb = student('u4', 'Глеб Жуков', false)
  const put = held(noContent)
  const second = held(list(anna, { ...boris, open: true }, vera, gleb))
  await openDialog({
    [`GET ${STUDENTS}`]: inTurn(list(anna, boris, vera, gleb), second.route),
    [access('u2')]: put.route,
  })
  await listed()
  await click(box(vera.name))

  // when the teacher opens the lesson for Борис
  const pressed = openButton(boris.name)
  await pressOn(pressed)

  // then one request is sent and the button reads "Opening…"
  expect(writes()).toEqual([access('u2')])
  expect(button(en.live.start.opening)).toBe(pressed)
  // and the rest is disabled but the checkboxes of open students
  expect(openButton(gleb.name).disabled).toBe(true)
  expect(cancelButton().disabled).toBe(true)
  expect(button(en.ui.closeDialog).disabled).toBe(true)
  expect(submit().disabled).toBe(true)
  expect(box(anna.name).disabled).toBe(false)
  expect(box(vera.name).disabled).toBe(false)

  // when it answers 204
  const row = box(boris.name)
  await put.release()
  await settle()

  // then the list is read once more, with no "Loading…" and the rows staying
  expect(reads()).toHaveLength(2)
  expect(inDialog().queryByText(en.ui.loading)).toBeNull()
  expect(box(boris.name)).toBe(row)
  await second.release()
  await settle()
  expect(box(boris.name).checked).toBe(true)
  expect(box(boris.name).disabled).toBe(false)
  expect(box(boris.name).getAttribute('aria-describedby')).toBeNull()
  expect(
    inDialog().queryByRole('button', { name: openName(boris.name) }),
  ).toBeNull()
  expect(box(vera.name).checked).toBe(false)
  expect(cancelButton().disabled).toBe(false)
  expect(openButton(gleb.name).disabled).toBe(false)
  expect(document.activeElement).toBe(box(boris.name))
})

test('[web-live-lesson/R1-S13] Focus stays where the person moved it during an opening', async () => {
  const put = held(noContent)
  await openDialog({
    [`GET ${STUDENTS}`]: inTurn(list(anna, boris, vera), allOpen),
    [access('u2')]: put.route,
  })
  await listed()
  await pressOn(openButton(boris.name))
  box(anna.name).focus()

  await put.release()
  await waitFor(() => expect(box(boris.name).checked).toBe(true))

  expect(document.activeElement).toBe(box(anna.name))
})

test('[web-live-lesson/R1-S13] With 30 ticked the opened student stays unticked', async () => {
  const open = manyOpen(30)
  await openDialog({
    [`GET ${STUDENTS}`]: inTurn(
      list(...open, boris),
      list(...open, { ...boris, open: true }),
    ),
    [access('u2')]: noContent,
  })
  await listed()

  await pressOn(openButton(boris.name))
  await settle()

  expect(reads()).toHaveLength(2)
  expect(box(boris.name).checked).toBe(false)
  expect(box(boris.name).disabled).toBe(true)
  expect(document.activeElement).toBe(cancelButton())
})

test.each([
  ['still says closed', list(anna, boris, vera)],
  ['does not list the student', list(anna, vera)],
])(
  '[web-live-lesson/R1-S13] When the list after the opening %s, focus goes to "Cancel"',
  async (_, after) => {
    await openDialog({
      [`GET ${STUDENTS}`]: inTurn(list(anna, boris, vera), after),
      [access('u2')]: noContent,
    })
    await listed()

    await pressOn(openButton(boris.name))
    await settle()

    expect(reads()).toHaveLength(2)
    expect(document.activeElement).toBe(cancelButton())
  },
)

test('[web-live-lesson/R1-S13] The tick of the opened student removes "Choose at least one student."', async () => {
  await openDialog({
    [`GET ${STUDENTS}`]: inTurn(list(boris), list({ ...boris, open: true })),
    [access('u2')]: noContent,
  })
  await listed()
  await pressOn(submit())
  expect(alerts()).toEqual([en.live.start.choose])

  await pressOn(openButton(boris.name))
  await settle()

  expect(box(boris.name).checked).toBe(true)
  expect(alerts()).toEqual([])
})

test('[web-live-lesson/R1-S13] A page left during an opening reads nothing more', async () => {
  // given the opening pending, on a page reached from the course page
  let answered = false
  const put = held(() => {
    answered = true
    return noContent()
  })
  backend({ [access('u2')]: put.route })
  render(
    <MemoryRouter
      initialEntries={['/teacher/courses/c1', lessonPath]}
      initialIndex={1}
    >
      <App />
      <Probe />
    </MemoryRouter>,
  )
  await rowsShown()
  await press()
  await listed()
  await pressOn(openButton(boris.name))

  // when the teacher goes back and the request then answers
  await act(async () => seen.go(-1))
  expect(seen.path).toBe('/teacher/courses/c1')
  await put.release()
  await settle()

  // then the answer arrived and no list is read again
  expect(answered).toBe(true)
  expect(reads()).toHaveLength(1)
  expect(screen.queryByRole('dialog')).toBeNull()
})

test.each([
  ['204', noContent],
  ['404', notFound],
])(
  '[web-live-lesson/R1-S32] An empty list after an opening answered %s shows no students',
  async (_, answerPut) => {
    await openDialog({
      [`GET ${STUDENTS}`]: inTurn(list(anna, boris, vera), list()),
      [access('u2')]: answerPut,
    })
    await listed()

    await pressOn(openButton(boris.name))
    await screen.findByText(en.live.start.noStudents)
    await settle()

    expect(alerts()).toEqual([])
    expect(document.activeElement).toBe(cancelButton())
  },
)

test('[web-live-lesson/R1-S14] A failed opening shows the error and keeps the list', async () => {
  // given access requests that fail
  const first = held(broken)
  const again = held(broken)
  await openDialog({
    [access('u2')]: inTurn(first.route, again.route),
    'POST teacher/live-sessions': held(broken).route,
  })
  await listed()
  await click(box(vera.name))

  // when the teacher presses "Open the lesson"
  await pressOn(openButton(boris.name))
  loseFocus()
  await first.release()
  await settle()

  // then the error is above the foot, the button has focus, list and ticks are as before
  const [error] = alerts()
  expect(alerts()).toHaveLength(1)
  expect(error).toBeTruthy()
  expect(error).not.toBe(en.live.start.loadFailed)
  const banner = inDialog().getByRole('alert')
  expect(banner.nextElementSibling).toBe(cancelButton().parentElement)
  expect(document.activeElement).toBe(openButton(boris.name))
  expect(reads()).toHaveLength(1)
  expect(boxNames()).toEqual([anna.name, boris.name, vera.name])
  expect(box(anna.name).checked).toBe(true)
  expect(box(vera.name).checked).toBe(false)

  // and pressing again removes the banner as one more request is sent
  await pressOn(openButton(boris.name))
  expect(alerts()).toEqual([])
  expect(writes()).toHaveLength(2)
  await again.release()
  await settle()
  expect(alerts()).toEqual([error])

  // and a press of the submit removes it too
  await pressOn(submit())
  expect(alerts()).toEqual([])
})

test('[web-live-lesson/R1-S14] A submit with nothing ticked removes the error too', async () => {
  // given a failed opening, with no student ticked
  await openDialog({ [access('u2')]: broken })
  await listed()
  await click(box(anna.name))
  await click(box(vera.name))
  await pressOn(openButton(boris.name))
  await settle()
  expect(alerts()).toEqual([en.errors.INTERNAL_ERROR])

  // when the teacher presses the submit
  await pressOn(submit())

  // then only the field error is left and nothing was started
  expect(alerts()).toEqual([en.live.start.choose])
  expect(starts()).toEqual([])
})

test('[web-live-lesson/R1-S14] A failed opening leaves focus where the person moved it', async () => {
  const put = held(broken)
  await openDialog({ [access('u2')]: put.route })
  await listed()
  await pressOn(openButton(boris.name))
  box(anna.name).focus()

  await put.release()
  await settle()

  expect(alerts()).toHaveLength(1)
  expect(document.activeElement).toBe(box(anna.name))
})

test.each([
  ['still closed', list(anna, boris, vera), true],
  ['open now', allOpen, false],
  ['gone', list(anna, vera), false],
])(
  '[web-live-lesson/R1-S15] A 404 on opening re-reads the list; the student is %s',
  async (_, after, stays) => {
    const put = held(notFound)
    await openDialog({
      [`GET ${STUDENTS}`]: inTurn(list(anna, boris, vera), after),
      [access('u2')]: put.route,
    })
    await listed()

    await pressOn(openButton(boris.name))
    loseFocus()
    await put.release()
    await screen.findByText(en.live.start.changed)
    await settle()

    expect(reads()).toHaveLength(2)
    expect(alerts()).toEqual([en.live.start.changed])
    expect(document.activeElement).toBe(
      stays ? openButton(boris.name) : cancelButton(),
    )
    // and the student opened by someone else is not ticked
    if (boxNames().includes(boris.name)) {
      expect(box(boris.name).checked).toBe(false)
    }
  },
)

test('[web-live-lesson/R1-S15] After a 404 on opening focus stays where the person moved it', async () => {
  const put = held(notFound)
  await openDialog({ [access('u2')]: put.route })
  await listed()
  await pressOn(openButton(boris.name))
  box(anna.name).focus()

  await put.release()
  await screen.findByText(en.live.start.changed)
  await settle()

  expect(document.activeElement).toBe(box(anna.name))
})

test('[web-live-lesson/R1-S15] A 404 of the opening and of the list shows the not-found state', async () => {
  await openDialog({
    [`GET ${STUDENTS}`]: inTurn(list(anna, boris, vera), notFound),
    [access('u2')]: notFound,
  })
  await listed()

  await pressOn(openButton(boris.name))
  await screen.findByText(en.parts.lessonNotFound)

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(h1())
})

const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

test.each(['answers 500', 'gets no answer for 10 s'])(
  '[web-live-lesson/R1-S33] When the list after an opening %s, a retry keeps the ticks',
  async (run) => {
    // given "Вера Щукина" unticked and an access request that answers 204
    const timesOut = run !== 'answers 500'
    await openDialog({
      [`GET ${STUDENTS}`]: inTurn(
        list(anna, boris, vera),
        timesOut ? silent : broken,
        allOpen,
      ),
      [access('u2')]: noContent,
    })
    await listed()
    await click(box(vera.name))

    // when the list read after the opening fails
    vi.useFakeTimers()
    await pressOn(openButton(boris.name))
    if (timesOut) {
      await tick(9_999)
      expect(button(en.live.start.opening).disabled).toBe(true)
      expect(alerts()).toEqual([])
      await tick(1)
    } else await tick(0)

    // then the load error shows, "Try again" stands for the submit and has focus
    expect(alerts()).toEqual([en.live.start.loadFailed])
    expect(cancelButton().nextElementSibling).toBe(retryButton())
    expect(cancelButton().disabled).toBe(false)
    expect(document.activeElement).toBe(retryButton())

    // and a successful retry ticks the opened student only, with no banner
    await pressOn(retryButton())
    await tick(0)
    expect(box(boris.name).checked).toBe(true)
    expect(box(anna.name).checked).toBe(true)
    expect(box(vera.name).checked).toBe(false)
    expect(alerts()).toEqual([])
    expect(document.activeElement).toBe(cancelButton())
  },
)

test('[web-live-lesson/R1-S33] After a 404 on opening the retry shows no banner either', async () => {
  await openDialog({
    [`GET ${STUDENTS}`]: inTurn(list(anna, boris, vera), broken, allOpen),
    [access('u2')]: notFound,
  })
  await listed()
  await pressOn(openButton(boris.name))
  await screen.findByText(en.live.start.loadFailed)

  await pressOn(retryButton())
  await listed()
  await settle()

  expect(box(boris.name).checked).toBe(false)
  expect(alerts()).toEqual([])
  expect(document.activeElement).toBe(cancelButton())
})

// The start and its outcomes.

const START = 'POST teacher/live-sessions'
const CURRENT = 'GET teacher/live-sessions/current'

const liveSession = (id: string) => ({
  id,
  courseId: 'c1',
  lessonId: 'l1',
  startedAt: '2026-03-02T09:00:00Z',
  endedAt: null,
  participants: [{ studentId: 'u1', name: anna.name }],
})
const created: Route = () => json(liveSession('s1'), 201)
const running: Route = () => json(liveSession('s2'))
const active: Route = () => problem(409, 'LIVE_SESSION_ACTIVE')
const notOpen: Route = () => problem(409, 'LESSON_NOT_OPEN')

const starts = () =>
  (fetchMock.mock.calls as [string, RequestInit | undefined][])
    .filter(([, init]) => init?.method === 'POST')
    .map(([, init]) => String(init!.body))
const currentReads = () => requests().filter((call) => call === CURRENT)
const changedText = en.live.start.changed
const linkName = en.live.toCurrent
const runningLink = () =>
  inDialog().queryByRole<HTMLAnchorElement>('link', { name: linkName })

// Start requests that wait for `start` to let them through.
const waiting: (() => void)[] = []
afterEach(() => {
  waiting.length = 0
})
const gated = (routes: Record<string, Route>): Record<string, Route> => {
  const answerStart = routes[START]
  if (!answerStart) return routes
  return {
    ...routes,
    [START]: async (init) => {
      await new Promise<void>((resolve) => waiting.push(resolve))
      return answerStart(init)
    },
  }
}
// The dialog with its list, "Вера Щукина" unticked.
async function ready(routes: Record<string, Route> = {}) {
  await openDialog(gated(routes))
  await listed()
  await click(box(vera.name))
}
// Presses the submit as a keyboard does, takes its focus as a browser does once it is disabled,
// and only then lets the request be answered.
async function start() {
  await pressOn(submit())
  loseFocus()
  await act(async () => waiting.shift()?.())
}
// The person's focus on the only thing left to focus: a browser lets the scrolled list take it.
function moveToList() {
  const element = inDialog().getByRole('list')
  element.tabIndex = -1
  element.focus()
  return element
}
// A request that gets no answer, and the signal it was sent with.
function unanswered() {
  const signals: AbortSignal[] = []
  const route: Route = (init) => {
    signals.push(init.signal!)
    return silent(init)
  }
  return { signals, route }
}

test('[web-live-lesson/R1-S16] A successful start opens the live page', async () => {
  // given a start request that is pending, on a lesson closed for one student
  const post = held(created)
  await openDialog({
    [START]: post.route,
    'GET teacher/live-sessions/s1': () => json(liveSession('s1')),
  })
  await listed()

  // when the teacher presses the submit
  const pressed = submit()
  await pressOn(pressed)

  // then one request names the lesson and the ticked students
  expect(writes()).toEqual([START])
  expect(starts()).toEqual([
    '{"courseId":"c1","lessonId":"l1","studentIds":["u1","u3"]}',
  ])
  // and everything waits for it
  expect(button(en.live.start.starting)).toBe(pressed)
  expect(pressed.disabled).toBe(true)
  for (const input of inDialog().getAllByRole<HTMLInputElement>('checkbox')) {
    expect(input.disabled).toBe(true)
  }
  expect(openButton(boris.name).disabled).toBe(true)
  expect(cancelButton().disabled).toBe(true)
  expect(button(en.ui.closeDialog).disabled).toBe(true)

  // when it answers 201
  await post.release()

  // then the live page of the new session is open, with focus on its h1
  await waitFor(() => expect(seen.path).toBe('/teacher/live/s1'))
  await settle()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(h1())
})

test('[web-live-lesson/R1-S17] A double press sends one request', async () => {
  const post = held(broken)
  await openDialog({ [START]: post.route })
  await listed()

  // when the submit is pressed twice before the screen has changed
  const pressed = submit()
  await act(async () => {
    fireEvent.click(pressed)
    fireEvent.click(pressed)
  })
  await post.release()
  await settle()

  // then one request was sent and its answer arrived
  expect(starts()).toHaveLength(1)
  expect(alerts()).toHaveLength(1)
})

test.each([
  ['a start', START],
  ['an opening', access('u2')],
])(
  '[web-live-lesson/R1-S18] While %s is pending the dialog stays open',
  async (run, key) => {
    // given the request pending
    const pending = held(broken)
    await openDialog({ [key]: pending.route })
    await listed()
    await pressOn(run === 'a start' ? submit() : openButton(boris.name))
    const sent = requests().length

    // when the teacher presses Escape, the close button and "Cancel"
    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    })
    await act(async () => {
      document.body.dispatchEvent(escape)
      fireEvent(startDialog()!, new Event('cancel', { cancelable: true }))
    })
    await click(button(en.ui.closeDialog))
    await click(cancelButton())

    // then Escape is stopped, the dialog stays and nothing more is sent
    expect(escape.defaultPrevented).toBe(true)
    expect(startDialog()).not.toBeNull()
    expect(requests()).toHaveLength(sent)

    // and once it is over "Cancel" closes it
    await pending.release()
    await settle()
    await cancel()
    expect(startDialog()).toBeNull()
  },
)

// The lesson page reached from the course page, so Back leaves it.
async function readyWithHistory(routes: Record<string, Route>) {
  backend(routes)
  render(
    <MemoryRouter
      initialEntries={['/teacher/courses/c1', lessonPath]}
      initialIndex={1}
    >
      <App />
      <Probe />
    </MemoryRouter>,
  )
  await rowsShown()
  await press()
  await listed()
}
async function goBack() {
  await act(async () => seen.go(-1))
  expect(seen.path).toBe('/teacher/courses/c1')
}

test.each([
  ['201', created],
  ['404', notFound],
  ['409 LIVE_SESSION_ACTIVE', active],
])(
  '[web-live-lesson/R1-S19] A start answered %s after the page was left moves nobody',
  async (_, answerStart) => {
    // given the start request pending
    const response = answerStart({}) as Response
    const answer = watchCallerRead(response)
    const post = held(() => response)
    await readyWithHistory({ [START]: post.route, [CURRENT]: running })
    await start()

    // when the teacher goes back and the request then answers
    await goBack()
    await post.release()
    await settle()

    // then the answer arrived, nothing more is read, and the address and screen stay
    expect(starts()).toHaveLength(1)
    expect(answer()).toBeDefined()
    expect(reads()).toHaveLength(1)
    expect(currentReads()).toEqual([])
    expect(seen.path).toBe('/teacher/courses/c1')
    expect(screen.queryByRole('dialog')).toBeNull()
  },
)

test.each([
  ['the list read', notFound, `GET ${STUDENTS}`, notFound],
  ['the current session read', active, CURRENT, running],
])(
  '[web-live-lesson/R1-S19] A late answer of %s after the page was left changes nothing',
  async (_, answerStart, key, late) => {
    // given the read that follows the refused start pending
    const response = late({}) as Response
    const answer = watchCallerRead(response)
    const read = held(() => response)
    await readyWithHistory({
      [START]: answerStart,
      [CURRENT]: read.route,
      ...(key === CURRENT
        ? {}
        : { [key]: inTurn(list(anna, boris, vera), read.route) }),
    })
    await start()
    await settle()

    // when the teacher goes back and the read then answers
    await goBack()
    await read.release()
    await settle()

    // then it was read, and the address and screen stay
    expect(answer()).toBeDefined()
    expect(seen.path).toBe('/teacher/courses/c1')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText(en.parts.lessonNotFound)).toBeNull()
    expect(screen.queryByText(en.live.start.active)).toBeNull()
  },
)

test('[web-live-lesson/R1-S21] A student removed while the dialog is open', async () => {
  // given "Вера Щукина" unticked and a start that answers 404
  const gleb = student('u4', 'Глеб Жуков')
  const second = held(list(boris, vera, gleb))
  await ready({
    [`GET ${STUDENTS}`]: inTurn(list(anna, boris, vera), second.route),
    [START]: notFound,
  })

  // when the teacher presses the submit
  const row = box(vera.name)
  await start()
  await settle()

  // then the list is read once more, with no "Loading…" and the rows staying
  expect(reads()).toHaveLength(2)
  expect(inDialog().queryByText(en.ui.loading)).toBeNull()
  expect(box(vera.name)).toBe(row)
  await second.release()
  await settle()
  expect(boxNames()).toEqual([boris.name, vera.name, gleb.name])
  expect(box(vera.name)).toBe(row)
  expect(box(vera.name).checked).toBe(false)
  expect(box(gleb.name).checked).toBe(false)
  // and the banner shows, with focus on the submit
  expect(alerts()).toEqual([changedText])
  expect(document.activeElement).toBe(submit())
})

test('[web-live-lesson/R1-S21] The banner shows also when the list is the same', async () => {
  await ready({ [START]: notFound })

  await start()
  await screen.findByText(changedText)
  await settle()

  expect(reads()).toHaveLength(2)
  expect(alerts()).toEqual([changedText])
  expect(box(anna.name).checked).toBe(true)
  expect(box(vera.name).checked).toBe(false)
  expect(document.activeElement).toBe(submit())
})

test('[web-live-lesson/R1-S21] After the re-read focus stays where the person moved it', async () => {
  const post = held(notFound)
  await ready({ [START]: post.route })
  await start()
  const moved = moveToList()

  await post.release()
  await screen.findByText(changedText)
  await settle()

  expect(document.activeElement).toBe(moved)
})

test('[web-live-lesson/R1-S22] A lesson gone at the start shows the not-found state', async () => {
  await ready({
    [`GET ${STUDENTS}`]: inTurn(list(anna, boris, vera), notFound),
    [START]: notFound,
  })

  await start()
  await screen.findByText(en.parts.lessonNotFound)

  expect(reads()).toHaveLength(2)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(h1())
})

test('[web-live-lesson/R1-S23] A lesson closed for a ticked student', async () => {
  // given a start refused with LESSON_NOT_OPEN
  await openDialog(
    gated({
      [`GET ${STUDENTS}`]: inTurn(
        list(anna, boris, vera),
        list({ ...anna, open: false }, boris, vera),
      ),
      [START]: inTurn(notOpen, broken),
    }),
  )
  await listed()

  // when the teacher presses the submit with both open students ticked
  await start()
  await screen.findByText(changedText)
  await settle()

  // then the closed one is unticked and says so, the other stays ticked
  expect(reads()).toHaveLength(2)
  expect(box(anna.name).checked).toBe(false)
  expect(box(anna.name).disabled).toBe(true)
  expect(
    document.getElementById(box(anna.name).getAttribute('aria-describedby')!)!
      .textContent,
  ).toBe(en.lessonAccess.state.closed)
  expect(box(vera.name).checked).toBe(true)
  expect(alerts()).toEqual([changedText])
  expect(document.activeElement).toBe(submit())

  // and pressing again sends the rest
  await start()
  await settle()
  expect(starts()[1]).toBe(
    '{"courseId":"c1","lessonId":"l1","studentIds":["u3"]}',
  )
})

test.each([
  ['404', notFound, 'answers 500'],
  ['404', notFound, 'gets no answer for 10 s'],
  ['LESSON_NOT_OPEN', notOpen, 'answers 500'],
  ['LESSON_NOT_OPEN', notOpen, 'gets no answer for 10 s'],
])(
  '[web-live-lesson/R1-S24] After a start answered %s the list read %s',
  async (_, answerStart, failure) => {
    // given "Вера Щукина" unticked among four open students
    const timesOut = failure !== 'answers 500'
    const gleb = student('u4', 'Глеб Жуков')
    const dina = student('u5', 'Дина Орлова')
    const second = unanswered()
    await ready({
      [`GET ${STUDENTS}`]: inTurn(
        list(anna, boris, vera, gleb, dina),
        timesOut ? second.route : broken,
        list(anna, { ...boris, open: true }, vera, { ...gleb, open: false }),
      ),
      [START]: answerStart,
    })

    // when the start is refused and the list read after it fails
    vi.useFakeTimers()
    await start()
    if (timesOut) {
      await tick(9_999)
      expect(second.signals[0].aborted).toBe(false)
      expect(button(en.live.start.starting).disabled).toBe(true)
      expect(alerts()).toEqual([])
      await tick(1)
      expect(second.signals[0].aborted).toBe(true)
    } else await tick(0)

    // then the load error shows, "Try again" stands for the submit and has focus
    expect(alerts()).toEqual([en.live.start.loadFailed])
    expect(cancelButton().nextElementSibling).toBe(retryButton())
    expect(document.activeElement).toBe(retryButton())

    // and a successful retry keeps only the ticks still open, with the banner again
    await pressOn(retryButton())
    await tick(0)
    expect(box(anna.name).checked).toBe(true)
    expect(box(boris.name).checked).toBe(false)
    expect(box(vera.name).checked).toBe(false)
    expect(box(gleb.name).checked).toBe(false)
    expect(boxNames()).not.toContain(dina.name)
    expect(alerts()).toEqual([changedText])
    expect(document.activeElement).toBe(cancelButton())
  },
)

test('[web-live-lesson/R1-S25] A live lesson that is already running is linked', async () => {
  // given a start refused because a session runs
  await ready({ [START]: active, [CURRENT]: running })

  // when the teacher presses the submit
  await start()
  await screen.findByText(en.live.start.active)
  await settle()

  // then the current session was read once and the banner above the foot links to it
  expect(currentReads()).toHaveLength(1)
  expect(alerts()).toEqual([en.live.start.active])
  const link = runningLink()!
  expect(link.getAttribute('href')).toBe('/teacher/live/s2')
  const banner = inDialog().getByRole('alert')
  expect(banner.nextElementSibling).toBe(link.parentElement)
  expect(link.parentElement!.nextElementSibling).toBe(
    cancelButton().parentElement,
  )
  // and the ticks, the focus and the address are kept
  expect(box(anna.name).checked).toBe(true)
  expect(box(vera.name).checked).toBe(false)
  expect(document.activeElement).toBe(submit())
  expect(seen.path).toBe(lessonPath)
})

test('[web-live-lesson/R1-S25] Focus stays where the person moved it while the session is read', async () => {
  const read = held(running)
  await ready({ [START]: active, [CURRENT]: read.route })
  await start()
  await settle()
  const moved = moveToList()

  await read.release()
  await screen.findByText(en.live.start.active)
  await settle()

  expect(document.activeElement).toBe(moved)
})

test.each([
  ['answers 204', noContent],
  ['fails', broken],
  ['answers a body that is no session', () => json({ id: 's2' })],
  ['gets no answer for 10 s', null],
])(
  '[web-live-lesson/R1-S26] When the current session read %s there is no link',
  async (_, answerRead) => {
    const never = unanswered()
    await ready({ [START]: active, [CURRENT]: answerRead ?? never.route })
    vi.useFakeTimers()

    // when the start is refused and the read gives no session
    await start()
    if (!answerRead) {
      await tick(9_999)
      expect(never.signals[0].aborted).toBe(false)
      expect(button(en.live.start.starting).disabled).toBe(true)
      expect(alerts()).toEqual([])
      await tick(1)
      expect(never.signals[0].aborted).toBe(true)
    } else await tick(0)

    // then the banner stands alone and the dialog can be closed
    expect(alerts()).toEqual([en.live.start.active])
    expect(runningLink()).toBeNull()
    expect(cancelButton().disabled).toBe(false)
    expect(button(en.ui.closeDialog).disabled).toBe(false)
    expect(document.activeElement).toBe(submit())

    // and pressing again starts again and reads again
    await start()
    await tick(10_000)
    expect(starts()).toHaveLength(2)
    expect(currentReads()).toHaveLength(2)
    await cancel()
    expect(startDialog()).toBeNull()
  },
)

test('[web-live-lesson/R1-S27] A lost answer, then the running lesson', async () => {
  // given a start whose answer is lost
  const lost: Route = () => Promise.reject(new TypeError('Failed to fetch'))
  await ready({ [START]: inTurn(lost, active), [CURRENT]: running })

  // when the teacher presses the submit
  await start()
  await screen.findByText(en.errors.generic)

  // then the ticks are kept
  expect(alerts()).toEqual([en.errors.generic])
  expect(runningLink()).toBeNull()
  expect(box(anna.name).checked).toBe(true)
  expect(box(vera.name).checked).toBe(false)

  // and pressing again reports the running lesson with its link
  await start()
  await screen.findByText(en.live.start.active)
  expect(alerts()).toEqual([en.live.start.active])
  expect(runningLink()!.getAttribute('href')).toBe('/teacher/live/s2')
})

test('[web-live-lesson/R1-S27] The banner and its link go at the next press', async () => {
  const again = held(broken)
  await ready({ [START]: inTurn(active, again.route), [CURRENT]: running })
  await start()
  await screen.findByText(en.live.start.active)

  await pressOn(submit())

  expect(alerts()).toEqual([])
  expect(runningLink()).toBeNull()
})

test.each([
  ['answers 500', broken, en.errors.INTERNAL_ERROR],
  [
    'answers 201 with a body that is no session',
    () => json({ id: 's1' }, 201),
    en.errors.generic,
  ],
])(
  '[web-live-lesson/R1-S28] A start that %s shows the error',
  async (_, answerStart, message) => {
    await ready({ [START]: answerStart })

    // when the teacher presses the submit
    await start()
    await settle()

    // then the error is above the foot, the ticks are kept and focus is on the submit
    expect(alerts()).toEqual([message])
    expect(inDialog().getByRole('alert').nextElementSibling).toBe(
      cancelButton().parentElement,
    )
    expect(box(anna.name).checked).toBe(true)
    expect(box(vera.name).checked).toBe(false)
    expect(document.activeElement).toBe(submit())
    expect(seen.path).toBe(lessonPath)

    // and pressing again sends one more request
    await start()
    await settle()
    expect(starts()).toHaveLength(2)
  },
)

test('[web-live-lesson/R1-S28] After a failed start focus stays where the person moved it', async () => {
  const post = held(broken)
  await ready({ [START]: post.route })
  await start()
  const moved = moveToList()

  await post.release()
  await settle()

  expect(alerts()).toEqual([en.errors.INTERNAL_ERROR])
  expect(document.activeElement).toBe(moved)
})

test.each([
  ['404', notFound, 'at once'],
  ['404', notFound, 'on the retry'],
  ['LESSON_NOT_OPEN', notOpen, 'at once'],
  ['LESSON_NOT_OPEN', notOpen, 'on the retry'],
])(
  '[web-live-lesson/R1-S32] After a start answered %s the list is empty %s',
  async (_, answerStart, when) => {
    await ready({
      [`GET ${STUDENTS}`]:
        when === 'at once'
          ? inTurn(list(anna, boris, vera), list())
          : inTurn(list(anna, boris, vera), broken, list()),
      [START]: answerStart,
    })

    await start()
    if (when === 'on the retry') {
      await screen.findByText(en.live.start.loadFailed)
      await pressOn(retryButton())
    }
    await screen.findByText(en.live.start.noStudents)
    await settle()

    expect(
      inDialog().getByRole('link', { name: en.parts.toCourse }),
    ).toBeTruthy()
    expect(alerts()).toEqual([])
    expect(document.activeElement).toBe(cancelButton())
  },
)

test('[web-live-lesson/R1-S29] The dialog in Russian', async () => {
  await i18next.changeLanguage('ru')
  const action = 'Начать онлайн-урок'
  const inRu = () => within(screen.getByRole('dialog', { name: action }))
  const ruButton = (name: string) =>
    inRu().getByRole<HTMLButtonElement>('button', { name })
  const openRu = async (routes: Record<string, Route>) => {
    backend(routes)
    openPage()
    await rowsShown()
    const head = screen.getByRole('button', { name: action })
    head.focus()
    await click(head)
    await settle()
  }
  const closeAll = () => {
    cleanup()
    fetchMock.mockReset()
  }
  const texts = () =>
    inRu()
      .queryAllByRole('alert')
      .map((alert) => alert.textContent)

  // the list, an opening and a start that is pending
  const put = held(noContent)
  const post = held(active)
  await openRu({
    [access('u2')]: put.route,
    [`GET ${STUDENTS}`]: inTurn(list(anna, boris, vera), allOpen),
    [START]: post.route,
    [CURRENT]: running,
  })
  ruButton('Отмена')
  ruButton(action)
  inRu().getByRole('group', { name: 'Ученики' })
  inRu().getByText('Закрыт')
  const openBoris = ruButton('Открыть урок: Борис Ёлкин')
  expect(openBoris.textContent).toContain('Открыть урок')
  await click(openBoris)
  ruButton('Открытие…')
  await put.release()
  await settle()
  await click(ruButton(action))
  ruButton('Запуск…')
  await post.release()
  await settle()
  expect(texts()).toEqual(['Онлайн-урок уже идёт.'])
  // Unit tests read a one-letter word with a plain space; `copyRules` holds the raw file.
  expect(inRu().getByRole('link').textContent).toBe('Перейти к онлайн-уроку')
  closeAll()

  // no students
  await openRu({ [`GET ${STUDENTS}`]: list() })
  inRu().getByText('На этот курс пока не назначены ученики.')
  inRu().getByRole('link', { name: 'К курсу' })
  closeAll()

  // the list cannot be loaded
  await openRu({ [`GET ${STUDENTS}`]: broken })
  expect(texts()).toEqual(['Не удалось загрузить учеников.'])
  closeAll()

  // the limit, nothing ticked and a changed list
  await openRu({
    [`GET ${STUDENTS}`]: list(...manyOpen(31)),
    [START]: notFound,
  })
  expect(
    inRu().getByText('Можно выбрать не больше', { exact: false }).textContent,
  ).toBe('Можно выбрать не больше 30\u00a0учеников.')
  await click(ruButton(action))
  expect(texts()).toEqual(['Выберите хотя бы одного ученика.'])
  await click(inRu().getAllByRole('checkbox')[0])
  await click(ruButton(action))
  await settle()
  expect(texts()).toEqual([
    'Список учеников изменился. Проверьте выбор и начните снова.',
  ])
})
