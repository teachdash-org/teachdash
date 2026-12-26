import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { useLayoutEffect } from 'react'
import { MemoryRouter, useLocation, type InitialEntry } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { setWide } from '../test-viewport'

// "Import from a file" in the lesson head (web-import R1).

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  HTMLElement.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const row = (id: string, title: string, position: number) => ({
  id,
  title,
  position,
  createdAt: '',
  updatedAt: '',
})

const lessonPath = '/teacher/courses/c1/lessons/l1'
const importHref = '/teacher/imports?courseId=c1&lessonId=l1'

type Answer = () => Response | Promise<Response>

// The lesson "Greetings" with one part and one theory item, unless `routes` says otherwise.
function backend(routes: Record<string, Answer> = {}) {
  const all: Record<string, Answer> = {
    me: () =>
      json({
        id: '1',
        name: 'Anna Smith',
        email: 'anna@example.com',
        role: 'TEACHER',
        timeZone: 'UTC',
      }),
    'teacher/courses/c1': () =>
      json({
        id: 'c1',
        title: 'English B1',
        instructionLanguage: 'en',
        targetLanguage: null,
      }),
    'teacher/courses/c1/lessons': () => json([row('l1', 'Greetings', 1)]),
    'teacher/courses/c1/lessons/l1/parts': () =>
      json([row('p1', 'Vocabulary', 1)]),
    'teacher/courses/c1/lessons/l1/parts/p1/items': () =>
      json([
        {
          id: 'i1',
          partId: 'p1',
          type: 'theory',
          title: '',
          payload: { text: 'Hello' },
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
      ]),
    ...routes,
  }
  fetchMock.mockImplementation((url: string) => {
    const answer = all[String(url).replace('/api/', '')]
    return Promise.resolve(
      answer ? answer() : json({ status: 404, code: 'NOT_FOUND' }, 404),
    )
  })
}

const seen = { address: '' }
function Spy() {
  const location = useLocation()
  useLayoutEffect(() => {
    seen.address = location.pathname + location.search
  })
  return null
}

function open(entry: InitialEntry = lessonPath) {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <App />
      <Spy />
    </MemoryRouter>,
  )
}

const entry = () => screen.queryByRole('link', { name: en.imports.entry })
const main = () => screen.getByRole('main')
// The look of the link while it cannot be shown.
const unseen = (label = en.imports.entry) =>
  main().querySelector(`[data-label="${label}"]`)?.parentElement
const loaded = () => screen.findByRole('link', { name: en.imports.entry })

function expectUnseen(run: string) {
  expect(entry(), run).toBeNull()
  const stand = unseen()!
  expect(stand, run).toBeTruthy()
  expect(stand.getAttribute('aria-hidden'), run).toBe('true')
  expect(stand.tabIndex, run).toBe(-1)
  expect(stand.querySelector('svg'), run).toBeTruthy()
  // Its place is after that of "Select".
  expect(
    stand.previousElementSibling?.querySelector('[data-label]'),
  ).toHaveProperty('dataset.label', en.homeworkSelect.start)
}

test('[web-import/R1-S1] "Import from a file" follows "Select" and holds its place while the page cannot show it', async () => {
  // given the lesson loaded
  backend()
  open()
  const link = await loaded()

  // then a quiet link with the plus icon is the next stop after "Select"
  const select = screen.getByRole('button', { name: en.homeworkSelect.start })
  expect(link.previousElementSibling).toBe(select)
  expect(link.tagName).toBe('A')
  expect(link.textContent).toBe('Import from a file')
  expect(link.className).toMatch(/quiet/)
  expect(link.querySelector('svg')).toBeTruthy()
  expect(link.hasAttribute('tabindex')).toBe(false)
  expect(link.getAttribute('href')).toBe(importHref)
  const stops = [
    ...document.querySelectorAll<HTMLElement>('a[href], button'),
  ].filter((element) => element.tabIndex >= 0)
  expect(stops.indexOf(link)).toBe(stops.indexOf(select) + 1)

  // and in select mode there is none
  fireEvent.click(select)
  await screen.findByRole('button', { name: en.homeworkSelect.cancel })
  expect(entry()).toBeNull()
  cleanup()

  // and in Russian it reads Russian
  await i18next.changeLanguage('ru')
  backend()
  open()
  expect(
    (await screen.findByRole('link', { name: ru.imports.entry })).textContent,
  ).toBe('Импорт из файла')
  cleanup()
  await i18next.changeLanguage('en')

  // and while the parts are held, then failed, an unseen stand-in keeps the place
  let fail!: (response: Response) => void
  const gate = new Promise<Response>((done) => {
    fail = done
  })
  backend({ 'teacher/courses/c1/lessons/l1/parts': () => gate })
  open()
  await screen.findByText(en.ui.loading, { selector: 'main p' })
  expectUnseen('held')
  fail(json({ status: 500, code: 'INTERNAL_ERROR' }, 500))
  await within(main()).findByRole('button', { name: en.ui.tryAgain })
  expectUnseen('failed')
  cleanup()

  // and a lesson that is not found has no such link
  backend({ 'teacher/courses/c1/lessons': () => json([row('l2', 'Other', 1)]) })
  open()
  await screen.findByText(en.parts.lessonNotFound)
  expect(entry()).toBeNull()
  cleanup()

  // and neither has the editor view of a phone
  setWide(false)
  backend()
  open(`${lessonPath}?item=i1`)
  await screen.findByRole('region', { name: en.items.editor.label })
  expect(entry()).toBeNull()
})

test('[web-import/R1-S1] a plain press with nothing to lose opens the imports page', async () => {
  backend()
  open()
  fireEvent.click(await loaded())
  await waitFor(() => expect(seen.address).toBe(importHref))
})

test('[web-import/R1-S2] with unsaved changes the link asks first, and a modified click is left to the browser', async () => {
  // given the lesson page with an item open and unsaved changes
  backend()
  open(`${lessonPath}?item=i1`)
  const text = await screen.findByRole<HTMLTextAreaElement>('textbox', {
    name: en.items.theory.textLabel,
  })
  fireEvent.change(text, { target: { value: 'Typed, not saved' } })
  const link = await loaded()
  const dialog = () =>
    screen.queryByRole('dialog', { name: en.items.discard.title })

  // then a modified or middle click opens no dialog and is not prevented
  for (const init of [
    { metaKey: true },
    { ctrlKey: true },
    { shiftKey: true },
    { altKey: true },
    { button: 1 },
  ]) {
    // jsdom would try to navigate: the last listener says what the page left, then stops it.
    let prevented: boolean | undefined
    const stop = (event: Event) => {
      prevented = event.defaultPrevented
      event.preventDefault()
    }
    window.addEventListener('click', stop)
    fireEvent.click(link, init)
    window.removeEventListener('click', stop)
    expect(prevented, JSON.stringify(init)).toBe(false)
    expect(dialog(), JSON.stringify(init)).toBeNull()
  }

  // when the teacher presses it and keeps editing
  link.focus()
  fireEvent.click(link)
  expect(dialog()).toBeTruthy()
  expect(seen.address).toBe(`${lessonPath}?item=i1`)
  fireEvent.click(
    within(dialog()!).getByRole('button', { name: en.items.discard.cancel }),
  )
  await waitFor(() => expect(dialog()).toBeNull())
  expect(text.value).toBe('Typed, not saved')
  await waitFor(() => expect(document.activeElement).toBe(link))

  // and presses it again and discards
  fireEvent.click(link)
  fireEvent.click(
    within(dialog()!).getByRole('button', { name: en.items.discard.confirm }),
  )
  await waitFor(() => expect(seen.address).toBe(importHref))
})
