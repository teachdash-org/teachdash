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
import badgeStyles from '../ui/StatusBadge.module.css'

// The lesson page with parts hidden from students (web-content-structure R28). The tree sits
// in place from 80rem, so this file answers both width queries from one width.

// jsdom has no layout: the profile menu's placement would find its opener off screen.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const fetchMock = vi.fn()
const realMatchMedia = window.matchMedia
const viewport = 1280

function matchMediaStub(query: string): MediaQueryList {
  const rem = Number(/min-width: (\d+)rem/.exec(query)?.[1] ?? NaN)
  return {
    media: query,
    onchange: null,
    get matches() {
      return Number.isNaN(rem) ? false : viewport >= rem * 16
    },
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

afterEach(() => {
  vi.restoreAllMocks()
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  window.matchMedia = realMatchMedia
})

const json = (body: unknown) => Response.json(body)

const row = (id: string, title: string, position: number) => ({
  id,
  title,
  position,
  createdAt: '',
  updatedAt: '',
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

// "Dialogues" has no `hidden` property, as an answer of an older backend.
const parts = [
  { ...row('p1', 'Vocabulary', 1), hidden: false },
  { ...row('p2', 'Page 1', 2), hidden: true },
  row('p3', 'Dialogues', 3),
]

function backend(list: unknown[] = parts) {
  const all: Record<string, unknown> = {
    me: {
      id: '1',
      name: 'Anna Smith',
      email: 'anna@example.com',
      role: 'TEACHER',
      timeZone: 'UTC',
    },
    'teacher/courses/c1': {
      id: 'c1',
      title: 'English B1',
      instructionLanguage: 'en',
      targetLanguage: null,
    },
    'teacher/courses/c1/lessons': [row('l1', 'Greetings', 1)],
    'teacher/courses/c1/lessons/l1/parts': list,
    'teacher/courses/c1/lessons/l1/parts/p1/items': [theory('i1', 'Alpha')],
    'teacher/courses/c1/lessons/l1/parts/p2/items': [
      theory('i2', 'Beta'),
      theory('i3', 'Gamma', 2),
    ],
    'teacher/courses/c1/lessons/l1/parts/p3/items': [theory('i4', 'Delta')],
    'teacher/courses/c1/lessons/l1/parts/p4/items': [theory('i5', 'Epsilon')],
  }
  fetchMock.mockImplementation((url: string) => {
    const path = String(url).replace('/api/', '')
    return Promise.resolve(
      path in all ? json(all[path]) : new Response('{}', { status: 404 }),
    )
  })
}

async function open() {
  render(
    <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1']}>
      <App />
    </MemoryRouter>,
  )
  for (const text of ['Alpha', 'Beta', 'Delta']) {
    await screen.findByRole('button', { name: new RegExp(text) })
  }
}

const list = () => screen.getByRole('list', { name: en.parts.listLabel })
const head = (name: string) =>
  within(list())
    .getAllByRole('listitem')
    .find((li) => li.querySelector('h2')?.textContent === name)!
const tree = () => screen.getByRole('navigation', { name: en.tree.label })
// The buttons of a head that are shown: a head that is not revealed hides them.
const shownActions = (name: string) =>
  within(head(name))
    .queryAllByRole('button', { name: new RegExp(`: ${name}$`) })
    .map((button) => button.getAttribute('aria-label'))

test('[web-content-structure/R28-S1] A hidden part is marked and shows its actions', async () => {
  // given "Vocabulary" not hidden, "Page 1" hidden with two items, "Dialogues" without the
  // property, nothing selected or focused at 80rem and wider
  backend()

  // when the page is shown
  await open()
  await waitFor(() => expect(within(tree()).getByText('Page 1')).toBeTruthy())

  // then the head has the neutral badge after its count
  const badge = within(head('Page 1')).getByText(en.parts.hidden.mark)
  expect(badge.classList.contains(badgeStyles.neutral)).toBe(true)
  expect(badge.querySelector('svg')).toBeNull()
  const count = within(head('Page 1')).getByText('2 items')
  expect(
    count.compareDocumentPosition(badge) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  // and the h2 keeps its name and is described by the mark
  const heading = screen.getByRole('heading', { level: 2, name: 'Page 1' })
  expect(
    document.getElementById(heading.getAttribute('aria-describedby') ?? '')
      ?.textContent,
  ).toBe(en.parts.hidden.mark)
  // and the head shows all its actions, the last being "Show to students"
  expect(shownActions('Page 1')).toEqual([
    'Delete: Page 1',
    'Rename: Page 1',
    'Up: Page 1',
    'Down: Page 1',
    'Show to students: Page 1',
  ])
  expect(
    within(head('Page 1')).getByRole('button', {
      name: 'Show to students: Page 1',
    }).textContent,
  ).toBe(en.parts.visibility.show)

  // and the tree link of "Page 1" has the line under the name, in the link's name
  const link = within(tree()).getByRole('link', {
    name: `Page 1 ${en.parts.hidden.mark}`,
  })
  const line = within(link).getByText(en.parts.hidden.mark)
  expect(line.textContent).toBe(en.parts.hidden.mark)
  expect(line).not.toBe(link)

  // and the item rows have no badge, the other parts no mark
  for (const item of within(head('Page 1')).getAllByRole('button', {
    name: /Beta|Gamma/,
  })) {
    expect(item.textContent).not.toContain(en.parts.hidden.mark)
    expect(item.getAttribute('aria-label')).not.toContain('Hidden')
  }
  for (const name of ['Vocabulary', 'Dialogues']) {
    expect(within(head(name)).queryByText(en.parts.hidden.mark)).toBeNull()
    expect(
      screen
        .getByRole('heading', { level: 2, name })
        .hasAttribute('aria-describedby'),
    ).toBe(false)
    expect(within(tree()).getByRole('link', { name })).toBeTruthy()
    // and their actions follow the reveal rule
    expect(shownActions(name)).toEqual([])
  }
  expect(within(list()).getAllByText(en.parts.hidden.mark)).toHaveLength(1)

  // and in select mode the badge stays and no part has actions
  fireEvent.click(screen.getByRole('button', { name: en.homeworkSelect.start }))
  expect(within(head('Page 1')).getByText(en.parts.hidden.mark)).toBeTruthy()
  for (const name of ['Vocabulary', 'Page 1', 'Dialogues']) {
    expect(
      within(head(name)).queryAllByRole('button', {
        name: new RegExp(`: ${name}$`),
        hidden: true,
      }),
    ).toEqual([])
  }
})

test('[web-content-structure/R28-S1] A hidden part does not count to the three shown heads', async () => {
  // given a fourth part, visible
  backend([...parts, row('p4', 'Review', 4)])
  await open()
  await screen.findByRole('button', { name: /Epsilon/ })

  // when three other parts are the selected, the acted-on and the focused one
  fireEvent.click(screen.getByRole('button', { name: /Alpha/ }))
  fireEvent.click(
    within(head('Dialogues')).getByRole('button', {
      name: 'Rename: Dialogues',
      hidden: true,
    }),
  )
  fireEvent.click(screen.getByRole('button', { name: en.parts.create.cancel }))
  act(() => {
    within(head('Review'))
      .getByRole('button', { name: 'Rename: Review', hidden: true })
      .focus()
  })

  // then their three heads and the hidden one show their actions
  for (const name of ['Vocabulary', 'Page 1', 'Dialogues', 'Review']) {
    expect(shownActions(name).length, name).toBeGreaterThan(0)
  }
})
