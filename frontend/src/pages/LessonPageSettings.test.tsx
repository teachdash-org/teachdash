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
import { readFileSync } from 'node:fs'
import { useLayoutEffect } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { ITEM_TYPES, type AnyItemTypeEntry } from '../items/registry'
import { statusTexts } from '../test-status'

// The form of the number of attempts and the hint of an item (web-content-items R25): its
// fields, its two calls, the note, the button and focus. Every held request is released by
// the test.

// A list read a newer one dropped answers 'stale': no request the page lets through while it
// holds the guard can cause it, so the hook's answer is replaced here.
const listReads = vi.hoisted(() => ({ stale: false }))

vi.mock('./useItems', async (importActual) => {
  const actual = await importActual<typeof import('./useItems')>()
  return {
    ...actual,
    useItems: (...args: Parameters<typeof actual.useItems>) => {
      const api = actual.useItems(...args)
      const relist: typeof api.relist = async (...request) =>
        listReads.stale ? 'stale' : api.relist(...request)
      return { ...api, relist }
    },
  }
})

vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const copy = en.items.answering
const note = en.items.editor.note
const fetchMock = vi.fn()
const realMatchMedia = window.matchMedia

beforeEach(async () => {
  await i18next.changeLanguage('en')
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
  listReads.stale = false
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
  hint: unknown
  maxAttempts: unknown
}

function stored(
  type = 'gap-fill',
  settings: Partial<Stored> = {},
  id = 'i1',
): Stored {
  const entry = ITEM_TYPES.find((candidate) => candidate.code === type)
  return {
    id,
    type,
    title: id,
    payload: entry
      ? (entry.draftPayload?.('en') ?? entry.initialPayload('en'))
      : {},
    position: 1,
    version: 1,
    createdAt: '',
    updatedAt: '',
    teacherOnly: false,
    hint: null,
    maxAttempts: null,
    ...settings,
  }
}

const row = (id: string, title: string) => ({
  id,
  title,
  position: 1,
  createdAt: '',
  updatedAt: '',
})

const PARTS = 'teacher/courses/c1/lessons/l1/parts'
const ITEMS = `${PARTS}/p1/items`
const HINT = `PUT ${ITEMS}/i1/hint`
const HINT_REMOVE = `DELETE ${ITEMS}/i1/hint`
const LIMIT = `PUT ${ITEMS}/i1/attempts`
const LIMIT_REMOVE = `DELETE ${ITEMS}/i1/attempts`

type Route = (init: RequestInit) => Response | Promise<Response>

// The items of the part as the backend holds them, and the routes by "METHOD path".
let items: Stored[]
let routes: Record<string, Route>

const find = (id: string) => items.find((item) => item.id === id)!

// The backend's answer to a settings call: the item with the sent value.
function store(id = 'i1'): Route {
  return (init) => {
    const item = find(id)
    if (init.method === 'DELETE') return json(item)
    const body = JSON.parse(String(init.body)) as {
      text?: string
      maxAttempts?: number
    }
    if (body.text !== undefined) item.hint = body.text
    if (body.maxAttempts !== undefined) item.maxAttempts = body.maxAttempts
    return json(item)
  }
}

const removes =
  (field: 'hint' | 'maxAttempts', id = 'i1'): Route =>
  () => {
    find(id)[field] = null
    return json(find(id))
  }

function reset() {
  items = [stored()]
  const course = {
    id: 'c1',
    title: 'English B1',
    instructionLanguage: 'en',
    targetLanguage: 'es',
  }
  routes = {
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
    'GET teacher/courses/c1/lessons': () => json([row('l1', 'Greetings')]),
    [`GET ${PARTS}`]: () => json([row('p1', 'Vocabulary')]),
    [`GET ${ITEMS}`]: () =>
      json(items.map((item, index) => ({ ...item, position: index + 1 }))),
    [HINT]: store(),
    [LIMIT]: store(),
    [HINT_REMOVE]: removes('hint'),
    [LIMIT_REMOVE]: removes('maxAttempts'),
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

// Every request that changes something, as "METHOD path" and its body.
const writes = () =>
  (fetchMock.mock.calls as [string, RequestInit | undefined][])
    .filter(([, init]) => (init?.method ?? 'GET') !== 'GET')
    .map(([url, init]) => ({
      call: `${init!.method} ${url.replace('/api/', '')}`,
      body:
        init!.body === undefined
          ? undefined
          : (JSON.parse(String(init!.body)) as unknown),
    }))

const pane = () => screen.getByRole('region', { name: en.items.editor.label })
const hint = () =>
  within(pane()).getByRole<HTMLTextAreaElement>('textbox', { name: copy.hint })
const limit = () =>
  within(pane()).getByRole<HTMLSelectElement>('combobox', {
    name: copy.attempts,
  })
const form = () => hint().closest('form')!
const button = () =>
  form().querySelector<HTMLButtonElement>('button[type="submit"]')!
const noteText = () => button().nextElementSibling!.textContent
const titleField = () =>
  within(pane()).getByRole('textbox', { name: en.items.editor.titleLabel })
// The text of a gap-fill item in its form.
const textField = () =>
  within(pane()).getByRole<HTMLTextAreaElement>('textbox', {
    name: en.items.gapFill.label,
  })

const seen = { pathname: '', search: '' }
function Probe() {
  const location = useLocation()
  useLayoutEffect(() => {
    seen.pathname = location.pathname
    seen.search = location.search
  })
  return null
}

async function open(id = 'i1') {
  const view = render(
    <MemoryRouter
      initialEntries={[`/teacher/courses/c1/lessons/l1?item=${id}`]}
    >
      <App />
      <Probe />
    </MemoryRouter>,
  )
  await screen.findByRole('textbox', { name: copy.hint })
  return view
}

const type = (value: string) => fireEvent.change(hint(), { target: { value } })
const choose = (value: string) =>
  fireEvent.change(limit(), { target: { value } })
// Presses the button as a keyboard does (it has the focus) and lets the answers land.
const press = () =>
  act(async () => {
    button().focus()
    fireEvent.click(button())
  })
function dropFocus() {
  act(() => {
    const elsewhere = document.body.appendChild(
      document.createElement('button'),
    )
    elsewhere.focus()
    elsewhere.remove()
  })
}
const rowOf = (name: string) =>
  document.querySelector<HTMLElement>(`[data-item-id="${name}"]`)!

const autoChecked = ITEM_TYPES.filter((entry) => entry.autoChecked)
const notChecked = ITEM_TYPES.filter((entry) => !entry.autoChecked)
const codes = (entries: AnyItemTypeEntry[]) =>
  entries.map((entry) => entry.code)

test.each(codes(autoChecked))(
  '[web-content-items/R25-S1] A %s item has the limit and the hint',
  async (code) => {
    items = [stored(code)]
    await open()
    const settings = form()
    const itemForm = titleField().closest('form')!
    expect(settings).not.toBe(itemForm)
    expect(itemForm.nextElementSibling).toBe(settings)
    expect(settings.querySelector('footer')).toBeNull()
    const preview = within(pane()).getByRole('heading', {
      name: en.items.editor.preview.heading,
    })
    expect(
      settings.compareDocumentPosition(preview) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0)
    expect(within(settings).getByRole('heading').textContent).toBe(copy.heading)
    expect([...limit().options].map((option) => option.textContent)).toEqual([
      copy.noLimit,
      ...'1 2 3 4 5 6 7 8 9 10'.split(' '),
    ])
    expect(limit()).toHaveProperty('value', '')
    const described = (element: Element) =>
      element
        .getAttribute('aria-describedby')!
        .split(' ')
        .map((id) => document.getElementById(id)!.textContent)
    expect(described(limit())).toEqual([copy.attemptsHelp])
    expect(described(hint())).toEqual([copy.hintHelp])
    expect(hint().getAttribute('lang')).toBe('es')
    expect(hint().rows).toBe(3)
    expect(button().textContent).toContain(copy.save)
    expect(button().className).toContain('secondary')
    expect(button().className).not.toContain('primary')
    expect(noteText()).toBe('')
    expect(writes()).toEqual([])
  },
)

test.each(codes(notChecked))(
  '[web-content-items/R25-S2] A %s item has the hint alone',
  async (code) => {
    // The types the scenario names are among those the registry gives the runs.
    expect(codes(notChecked)).toEqual(
      expect.arrayContaining([
        'theory',
        'image',
        'audio',
        'video',
        'link',
        'embed',
        'free-text',
        'voice-recording',
        'photo-answer',
      ]),
    )
    items = [stored(code)]
    await open()
    expect(within(form()).getByRole('heading').textContent).toBe(
      copy.headingHint,
    )
    expect(within(form()).queryByRole('combobox')).toBeNull()
    expect(button().textContent).toContain(copy.saveHint)
  },
)

test('[web-content-items/R25-S3] A type with no registry entry has neither field', async () => {
  items = [stored('from-the-future', { hint: 'Look', maxAttempts: 3 })]
  render(
    <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1?item=i1']}>
      <App />
    </MemoryRouter>,
  )
  await screen.findByRole('heading', { level: 2, name: 'i1' })
  expect(within(pane()).queryByRole('textbox')).toBeNull()
  expect(within(pane()).queryByRole('combobox')).toBeNull()
  expect(pane().querySelector('form')).toBeNull()
})

test('[web-content-items/R25-S4] A draft has no settings until its create answers', async () => {
  const created = held(() => {
    items.push(stored('gap-fill', { title: null }, 'i2'))
    return json(find('i2'), 201)
  })
  routes[`POST ${ITEMS}`] = created.route
  items = [stored('theory')]
  await open()
  fireEvent.click(screen.getByRole('button', { name: en.items.add }))
  fireEvent.click(
    within(screen.getByRole('list', { name: en.items.picker.label })).getByRole(
      'button',
      {
        name: new RegExp(en.items.types.gapFill.full + '(?! with)'),
      },
    ),
  )
  fireEvent.change(
    await within(pane()).findByRole('textbox', {
      name: en.items.gapFill.label,
    }),
    { target: { value: 'I have a [cat].' } },
  )
  const noSettings = () => {
    expect(
      within(pane()).queryByRole('textbox', { name: copy.hint }),
    ).toBeNull()
    expect(
      within(pane()).queryByRole('combobox', { name: copy.attempts }),
    ).toBeNull()
    expect(within(pane()).queryByRole('button', { name: copy.save })).toBeNull()
  }
  noSettings()
  await act(async () => {
    fireEvent.click(
      within(pane()).getByRole('button', { name: en.items.editor.save }),
    )
  })
  expect(writes()).toHaveLength(1)
  noSettings()
  await created.release()
  await waitFor(() => expect(hint().value).toBe(''))
  expect(limit().value).toBe('')
  expect(noteText()).toBe('')
})

test.each([
  [null, null, '', ''],
  [1, 'Look at the verb', '1', 'Look at the verb'],
  [10, 'Вспомни падеж', '10', 'Вспомни падеж'],
])(
  '[web-content-items/R25-S5] The fields show the stored limit %s and hint',
  async (maxAttempts, text, selected, shown) => {
    items = [stored('gap-fill', { maxAttempts, hint: text })]
    await open()
    expect(limit().value).toBe(selected)
    expect(hint().value).toBe(shown)
    await press()
    expect(writes()).toEqual([])
    expect(noteText()).toBe('')
  },
)

test.each([
  ['one\r\ntwo', 'one\ntwo'],
  ['a'.repeat(501), 'a'.repeat(501)],
])(
  '[web-content-items/R25-S6] A stored hint %# is shown whole and is not unsaved',
  async (text, shown) => {
    items = [stored('gap-fill', { hint: text }), stored('theory', {}, 'i2')]
    await open()
    expect(hint().value).toBe(shown)
    expect(noteText()).toBe('')
    await act(async () => fireEvent.click(rowOf('i2')))
    expect(screen.queryByRole('dialog')).toBeNull()
    await act(async () => fireEvent.click(rowOf('i1')))
    choose('3')
    await press()
    expect(writes()).toEqual([{ call: LIMIT, body: { maxAttempts: 3 } }])
    expect(hint().getAttribute('aria-invalid')).toBeNull()
  },
)

test.each([
  [12, '12'],
  ['3', ''],
  [2.5, ''],
])(
  '[web-content-items/R25-S7] A stored limit of %j is not changed by saving the hint',
  async (maxAttempts, selected) => {
    items = [stored('gap-fill', { maxAttempts })]
    await open()
    expect(limit().value).toBe(selected)
    const values = [...limit().options].map((option) => option.value)
    expect(values.slice(11)).toEqual(selected === '12' ? ['12'] : [])
    if (selected === '12') {
      choose('3')
      choose('12')
    }
    type('Look')
    await press()
    expect(writes()).toEqual([{ call: HINT, body: { text: 'Look' } }])
  },
)

test('[web-content-items/R25-S9] Saving only the hint', async () => {
  const call = held(store())
  routes[HINT] = call.route
  await open()
  type('Look at the verb')
  await press()
  // Another tab renamed the item meanwhile.
  Object.assign(find('i1'), {
    title: 'Renamed',
    payload: { segments: [{ type: 'text', text: 'Changed elsewhere' }] },
  })
  dropFocus()
  await call.release()
  expect(writes()).toEqual([{ call: HINT, body: { text: 'Look at the verb' } }])
  expect(noteText()).toBe(note.saved)
  expect(button().nextElementSibling!.querySelector('svg')).not.toBeNull()
  expect(statusTexts()).toEqual([en.items.editor.saved])
  expect(button().disabled).toBe(false)
  expect(document.activeElement).toBe(button())
  expect(within(pane()).getByRole('heading', { level: 2 }).textContent).toBe(
    'Renamed',
  )
  expect(rowOf('i1').textContent).toContain('Changed elsewhere')
  expect(titleField()).toHaveProperty('value', 'Renamed')
  expect(textField().value).toBe('Changed elsewhere')
  await press()
  expect(writes()).toHaveLength(1)
})

test('[web-content-items/R25-S10] Saving only the limit', async () => {
  items = [stored('gap-fill', { hint: 'Look at the verb' })]
  await open()
  choose('3')
  await press()
  expect(writes()).toEqual([{ call: LIMIT, body: { maxAttempts: 3 } }])
  expect(noteText()).toBe(note.saved)
  expect(statusTexts()).toEqual([en.items.editor.saved])
})

test('[web-content-items/R25-S11] Saving both sends the limit first and then the hint', async () => {
  const first = held(store())
  const second = held(store())
  routes[LIMIT] = first.route
  routes[HINT] = second.route
  await open()
  choose('3')
  type('Look')
  await press()
  expect(writes()).toEqual([{ call: LIMIT, body: { maxAttempts: 3 } }])
  await first.release()
  expect(writes()[1]).toEqual({ call: HINT, body: { text: 'Look' } })
  expect(statusTexts()).toEqual([])
  expect(noteText()).toBe(note.unsaved)
  await second.release()
  expect(limit().value).toBe('3')
  expect(hint().value).toBe('Look')
  expect(noteText()).toBe(note.saved)
  expect(statusTexts()).toEqual([en.items.editor.saved])
})

test('[web-content-items/R25-S12] Nothing changed sends nothing', async () => {
  items = [stored('gap-fill', { maxAttempts: 3, hint: 'Look' })]
  await open()
  expect(noteText()).toBe('')
  await press()
  type('Look!')
  type('Look')
  choose('5')
  choose('3')
  expect(noteText()).toBe('')
  await press()
  expect(writes()).toEqual([])
  expect(statusTexts()).toEqual([])
})

test.each(['', '  \n\u00a0'])(
  '[web-content-items/R25-S13] A stored hint replaced by %j is removed',
  async (blank) => {
    items = [stored('theory', { hint: 'Look' })]
    await open()
    type(blank)
    await press()
    expect(writes()).toEqual([{ call: HINT_REMOVE, body: undefined }])
    expect(hint().value).toBe('')
    expect(noteText()).toBe(note.saved)
  },
)

test('[web-content-items/R25-S13] Blanks typed where there is no hint stay and send nothing', async () => {
  items = [stored('theory'), stored('theory', {}, 'i2')]
  await open()
  for (const typed of [' ', ' \n', ' \n\u00a0']) type(typed)
  await press()
  expect(hint().value).toBe(' \n\u00a0')
  expect(writes()).toEqual([])
  expect(noteText()).toBe('')
  await act(async () => fireEvent.click(rowOf('i2')))
  expect(screen.queryByRole('dialog')).toBeNull()
  await act(async () => fireEvent.click(rowOf('i1')))
  type(' \n\u00a0')
  type(' \n\u00a0a')
  await press()
  expect(hint().value).toBe(' \n\u00a0a')
  expect(writes()).toEqual([{ call: HINT, body: { text: ' \n\u00a0a' } }])
})

test('[web-content-items/R25-S14] "No limit" removes the limit', async () => {
  items = [stored('gap-fill', { maxAttempts: 3 })]
  await open()
  choose('')
  await press()
  expect(writes()).toEqual([{ call: LIMIT_REMOVE, body: undefined }])
  expect(limit().value).toBe('')
  expect(noteText()).toBe(note.saved)
})

test.each([
  '  two\n\nlines \ud83d\ude42  ',
  '\u200b',
  'Ёж: смотри на окончание',
])(
  '[web-content-items/R25-S15] The hint %j is sent exactly as typed',
  async (text) => {
    await open()
    type(text)
    await press()
    expect(writes()).toEqual([{ call: HINT, body: { text } }])
  },
)

test('[web-content-items/R25-S16] A hint of 500 units is sent whole', async () => {
  const text = '\ud83d\ude42'.repeat(250)
  await open()
  type(text)
  await press()
  expect(writes()).toEqual([{ call: HINT, body: { text } }])
})

test('[web-content-items/R25-S16] A hint of 501 units sends nothing, the limit included', async () => {
  const text = `${'\ud83d\ude42'.repeat(250)}a`
  await open()
  expect(hint().hasAttribute('maxlength')).toBe(false)
  choose('3')
  type(text)
  await press()
  expect(writes()).toEqual([])
  expect(within(form()).getByText(copy.tooLong)).toBeTruthy()
  expect(statusTexts()).toEqual([copy.tooLong])
  expect(hint().getAttribute('aria-invalid')).toBe('true')
  expect(document.activeElement).toBe(hint())
  expect(hint().value).toBe(text)
  expect(limit().value).toBe('3')
  expect(noteText()).toBe(note.unsaved)
  // The next press removes the error as it starts.
  type('Short')
  await press()
  expect(within(form()).queryByText(copy.tooLong)).toBeNull()
  expect(writes()).toHaveLength(2)
})

test('[web-content-items/R25-S18] The note beside the button', async () => {
  items = [stored(), stored('theory', {}, 'i2')]
  await open()
  const itemNote = () => pane().querySelector('footer p')!.textContent
  expect(noteText()).toBe('')
  type('Look')
  expect(noteText()).toBe(note.unsaved)
  await press()
  expect(noteText()).toBe(note.saved)
  type('Looks')
  expect(noteText()).toBe(note.unsaved)
  type('Look')
  expect(noteText()).toBe('')
  const line = button().nextElementSibling!
  expect(line.getAttribute('role')).toBeNull()
  expect(line.getAttribute('aria-live')).toBeNull()
  expect(itemNote()).toBe(note.saved)
  type('Look at it')
  await press()
  expect(noteText()).toBe(note.saved)
  await act(async () => fireEvent.click(rowOf('i2')))
  await act(async () => fireEvent.click(rowOf('i1')))
  expect(hint().value).toBe('Look at it')
  expect(noteText()).toBe('')
})

test('[web-content-items/R25-S19] While the save runs the button is busy and sends nothing again', async () => {
  const first = held(store())
  routes[LIMIT] = first.route
  await open()
  choose('3')
  type('Look')
  await press()
  expect(button().textContent).toContain(en.items.editor.saving)
  // The idle label stays in the button, hidden, so its width does not change.
  expect(button().textContent).toContain(copy.save)
  expect(button().getAttribute('aria-busy')).toBe('true')
  expect(button().disabled).toBe(true)
  await act(async () => {
    fireEvent.click(button())
    fireEvent.submit(form())
  })
  expect(noteText()).toBe(note.unsaved)
  expect(limit().disabled).toBe(false)
  expect(hint().disabled).toBe(false)
  expect(statusTexts()).toEqual([])
  expect(writes()).toHaveLength(1)
  await first.release()
  expect(writes()).toHaveLength(2)
})

test('[web-content-items/R25-S19] A refused call is not shown as saved and leaves the button idle', async () => {
  routes[LIMIT] = () => problem(429, 'RATE_LIMITED')
  await open()
  choose('3')
  type('Look')
  await press()
  expect(writes()).toHaveLength(2)
  expect(limit().value).toBe('3')
  expect(noteText()).toBe(note.unsaved)
  // The refusal is said; that anything was saved is not.
  expect(statusTexts()).toEqual([en.errors.generic])
  expect(button().disabled).toBe(false)
  await press()
  expect(writes().slice(2)).toEqual([{ call: LIMIT, body: { maxAttempts: 3 } }])
})

test('[web-content-items/R25-S20] A value changed while the save runs stays unsaved', async () => {
  const first = held(store())
  routes[LIMIT] = first.route
  await open()
  choose('3')
  type('Look')
  await press()
  choose('5')
  type('Look!')
  await first.release()
  expect(writes()).toEqual([
    { call: LIMIT, body: { maxAttempts: 3 } },
    { call: HINT, body: { text: 'Look' } },
  ])
  expect(limit().value).toBe('5')
  expect(hint().value).toBe('Look!')
  expect(noteText()).toBe(note.unsaved)
  expect(statusTexts()).toEqual([])
  await press()
  expect(writes().slice(2)).toEqual([
    { call: LIMIT, body: { maxAttempts: 5 } },
    { call: HINT, body: { text: 'Look!' } },
  ])
})

test('[web-content-items/R25-S20] A limit chosen back while its stored value arrives with the hint is kept', async () => {
  // The limit is stored, but its answer is lost.
  routes[LIMIT] = () => {
    find('i1').maxAttempts = 3
    return problem(500, 'INTERNAL_ERROR')
  }
  const second = held(store())
  routes[HINT] = second.route
  await open()
  choose('3')
  type('Look')
  await press()
  choose('')
  await second.release()
  expect(limit().value).toBe('')
  expect(noteText()).toBe(note.unsaved)
  expect(statusTexts()).toEqual([])
  expect(button().disabled).toBe(false)
  await press()
  expect(writes().slice(2)).toEqual([{ call: LIMIT_REMOVE, body: undefined }])
})

test('[web-content-items/R25-S20] A sent hint typed back does not follow the row of the first answer', async () => {
  const first = held(store())
  const second = held(store())
  routes[LIMIT] = first.route
  routes[HINT] = second.route
  await open()
  choose('3')
  type('Look')
  await press()
  type('')
  // Another tab wrote a hint: the limit's answer carries it.
  find('i1').hint = 'Theirs'
  await first.release()
  expect(hint().value).toBe('')
  await second.release()
  expect(hint().value).toBe('')
  expect(noteText()).toBe(note.unsaved)
})

test('[web-content-items/R25-S32] After success focus is back on the button', async () => {
  const call = held(store())
  routes[HINT] = call.route
  await open()
  type('Look')
  await press()
  // A browser drops the focus of a button that is disabled; jsdom does not.
  dropFocus()
  expect(document.activeElement).toBe(document.body)
  await call.release()
  expect(document.activeElement).toBe(button())
})

test('[web-content-items/R25-S32] Focus moved to the Title field stays there', async () => {
  const call = held(store())
  routes[HINT] = call.route
  await open()
  type('Look')
  await press()
  act(() => titleField().focus())
  await call.release()
  expect(noteText()).toBe(note.saved)
  expect(document.activeElement).toBe(titleField())
})

test('[web-content-items/R25-S33] A low limit is accepted with no warning', async () => {
  await open()
  choose('2')
  await press()
  expect(noteText()).toBe(note.saved)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(within(pane()).queryByRole('alert')).toBeNull()
})

test.each([
  [
    'the item Save',
    `PATCH ${ITEMS}/i1`,
    () => fireEvent.click(buttonOf(en.items.editor.save)),
  ],
  [
    'the checkbox',
    `PUT ${ITEMS}/i1/teacher-only`,
    () => fireEvent.click(hiddenBox()),
  ],
  [
    'a move',
    `PATCH ${ITEMS}/i1/position`,
    () => fireEvent.click(buttonOf('Down: i1')),
  ],
])(
  '[web-content-items/R33-S10] The settings button changes nothing while %s holds the page',
  async (_name, key, start) => {
    items = [stored(), stored('theory', {}, 'i2')]
    const other = held(() => json(find('i1')))
    routes[key] = other.route
    await open()
    // An error of an earlier press stays as it is under an ignored press.
    type('a'.repeat(501))
    await press()
    fireEvent.change(titleField(), { target: { value: 'New' } })
    await act(async () => start())
    await press()
    expect(within(form()).getByText(copy.tooLong)).toBeTruthy()
    type('Look')
    await press()
    expect(writes().map(({ call }) => call)).toEqual([key])
    expect(hint().value).toBe('Look')
    expect(noteText()).toBe(note.unsaved)
    expect(button().disabled).toBe(false)
    expect(button().getAttribute('aria-busy')).not.toBe('true')
    await other.release()
    await press()
    expect(writes().slice(1)).toEqual([{ call: HINT, body: { text: 'Look' } }])
  },
)

test('[web-content-items/R8-S19] A gone item keeps the settings fields with no button, note or error', async () => {
  routes[`PATCH ${ITEMS}/i1`] = () => problem(404, 'NOT_FOUND')
  items = [stored('theory')]
  await open()
  type('a'.repeat(501))
  await press()
  fireEvent.change(titleField(), { target: { value: 'New' } })
  await act(async () => {
    fireEvent.click(
      within(pane()).getByRole('button', { name: en.items.editor.save }),
    )
  })
  expect(
    within(pane()).getByRole('button', { name: en.items.editor.gone.close }),
  ).toBeTruthy()
  expect(hint().value).toBe('a'.repeat(501))
  expect(hint().getAttribute('aria-invalid')).toBeNull()
  expect(button()).toBeNull()
  expect(form().textContent).not.toContain(note.unsaved)
  await act(async () => fireEvent.submit(form()))
  expect(writes()).toHaveLength(1)
})

const generic = en.errors.generic
const invalid = en.fieldErrors.INVALID_FORMAT
const refused =
  (field: string, code = 'INVALID_FORMAT'): Route =>
  () =>
    new Response(
      JSON.stringify({
        status: 400,
        code: 'VALIDATION_FAILED',
        errors: [{ field, code }],
      }),
      { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
    )
const broken: Route = () => problem(500, 'INTERNAL_ERROR')
const offline: Route = () => Promise.reject(new TypeError('Failed to fetch'))
const LIST = `GET ${ITEMS}`

const listRequests = () =>
  (fetchMock.mock.calls as [string, RequestInit | undefined][]).filter(
    ([url, init]) =>
      url === `/api/${ITEMS}` && (init?.method ?? 'GET') === 'GET',
  ).length

// The message under a field, with the field marked invalid and described by it.
function errorOf(field: HTMLElement) {
  if (field.getAttribute('aria-invalid') !== 'true') return null
  const [first] = field.getAttribute('aria-describedby')!.split(' ')
  return document.getElementById(first)!.textContent
}

const goneMessage = en.items.editor.gone.message
const closeItem = () =>
  within(pane()).getByRole('button', { name: en.items.editor.gone.close })

// Another item can be saved: the page's guard is free.
async function expectGuardFree() {
  const before = writes().length
  await act(async () => fireEvent.click(rowOf('i2')))
  const discard = screen.queryByRole('button', {
    name: en.items.discard.confirm,
  })
  if (discard) await act(async () => fireEvent.click(discard))
  type('Free')
  await press()
  expect(writes().slice(before)).toEqual([
    { call: `PUT ${ITEMS}/i2/hint`, body: { text: 'Free' } },
  ])
}

function withSecondItem(settings: Partial<Stored> = {}) {
  items = [stored('gap-fill', settings), stored('theory', {}, 'i2')]
  routes[`PUT ${ITEMS}/i2/hint`] = store('i2')
}

test.each(['a\u0000b', 'a\ud800'])(
  '[web-content-items/R25-S17] A hint refused for its characters %j stays',
  async (text) => {
    routes[HINT] = refused('text')
    await open()
    type(text)
    await press()
    expect(writes()).toEqual([{ call: HINT, body: { text } }])
    expect(errorOf(hint())).toBe(invalid)
    expect(document.activeElement).toBe(hint())
    expect(hint().value).toBe(text)
    expect(noteText()).toBe(note.unsaved)
  },
)

test('[web-content-items/R25-S21] The limit is refused and the hint is saved', async () => {
  withSecondItem()
  routes[LIMIT] = refused('maxAttempts')
  await open()
  choose('3')
  type('Look')
  await press()
  expect(writes()).toEqual([
    { call: LIMIT, body: { maxAttempts: 3 } },
    { call: HINT, body: { text: 'Look' } },
  ])
  expect(errorOf(limit())).toBe(invalid)
  expect(errorOf(hint())).toBeNull()
  expect(document.activeElement).toBe(limit())
  expect(limit().value).toBe('3')
  expect(find('i1').hint).toBe('Look')
  expect(noteText()).toBe(note.unsaved)
  expect(statusTexts()).toEqual([invalid])
  expect(listRequests()).toBe(1)
  await press()
  expect(writes().slice(2)).toEqual([{ call: LIMIT, body: { maxAttempts: 3 } }])
  await expectGuardFree()
})

test('[web-content-items/R25-S22] The limit is saved and the hint is refused', async () => {
  routes[HINT] = refused('text', 'TOO_LONG')
  await open()
  choose('3')
  type('Look')
  await press()
  expect(limit().value).toBe('3')
  expect(errorOf(limit())).toBeNull()
  expect(errorOf(hint())).toBe(copy.tooLong)
  expect(document.activeElement).toBe(hint())
  expect(hint().value).toBe('Look')
  expect(noteText()).toBe(note.unsaved)
  expect(statusTexts()).toEqual([copy.tooLong])
  await press()
  expect(writes().slice(2)).toEqual([{ call: HINT, body: { text: 'Look' } }])
})

test('[web-content-items/R25-S23] Both calls fail', async () => {
  withSecondItem()
  routes[LIMIT] = () => problem(429, 'RATE_LIMITED')
  routes[HINT] = () => problem(429, 'RATE_LIMITED')
  await open()
  choose('3')
  type('Look')
  await press()
  expect(errorOf(limit())).toBe(generic)
  expect(errorOf(hint())).toBe(generic)
  expect(document.activeElement).toBe(limit())
  expect(statusTexts()).toEqual([generic])
  expect(limit().value).toBe('3')
  expect(hint().value).toBe('Look')
  expect(noteText()).toBe(note.unsaved)
  expect(listRequests()).toBe(1)
  const again = held(() => problem(429, 'RATE_LIMITED'))
  routes[LIMIT] = again.route
  await press()
  expect(errorOf(limit())).toBeNull()
  expect(errorOf(hint())).toBeNull()
  await again.release()
  expect(writes()).toHaveLength(4)
  await expectGuardFree()
})

test('[web-content-items/R25-S24] A limit refused for a wrong flag shows under the select', async () => {
  routes[LIMIT] = refused('maxAttempts')
  await open()
  choose('3')
  await press()
  expect(errorOf(limit())).toBe(invalid)
  expect(limit().value).toBe('3')
  expect(pane().querySelectorAll('[role="alert"]')).toHaveLength(0)
})

test('[web-content-items/R25-S25] The session ends during the save', async () => {
  const call = held(() => problem(401, 'UNAUTHENTICATED'))
  routes[LIMIT] = call.route
  await open()
  choose('3')
  type('Look')
  await press()
  await call.release()
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
  expect(writes()).toEqual([{ call: LIMIT, body: { maxAttempts: 3 } }])
  expect(screen.queryByText(generic)).toBeNull()
  expect(listRequests()).toBe(1)
})

test.each(['FORBIDDEN', 'CSRF_INVALID'])(
  '[web-content-items/R25-S26] A 403 %s of the limit still sends the hint',
  async (code) => {
    routes[LIMIT] = () => problem(403, code)
    await open()
    choose('3')
    type('Look')
    await press()
    await waitFor(() => expect(errorOf(limit())).toBe(generic))
    expect(writes()[1]).toEqual({ call: HINT, body: { text: 'Look' } })
    expect(errorOf(hint())).toBeNull()
    expect(limit().value).toBe('3')
    expect(noteText()).toBe(note.unsaved)
    expect(listRequests()).toBe(1)
  },
)

test('[web-content-items/R25-S26] A refused limit follows later list reads again', async () => {
  withSecondItem({ maxAttempts: 3 })
  routes[LIMIT] = () => problem(403, 'FORBIDDEN')
  routes[`PATCH ${ITEMS}/i1/position`] = () => {
    items.reverse()
    return json({ ...find('i1'), position: 2 })
  }
  await open()
  choose('5')
  await press()
  // Set back to the stored value, the field is clean and takes what a list read holds.
  choose('3')
  expect(noteText()).toBe('')
  find('i1').maxAttempts = 7
  await act(async () =>
    fireEvent.click(
      within(pane()).getByRole('button', {
        name: en.items.move.downFor.replace('{{title}}', 'i1'),
      }),
    ),
  )
  await waitFor(() => expect(limit().value).toBe('7'))
  expect(noteText()).toBe('')
})

const lost: [string, Route][] = [
  ['a network error', offline],
  ['a 500', broken],
  ['a cut body', () => new Response('{"id":', { status: 200 })],
  ['no item', () => json({})],
]

test.each(lost)(
  '[web-content-items/R25-S27] A limit lost to %s that the list holds is saved',
  async (_, answer) => {
    withSecondItem()
    routes[LIMIT] = (init) => {
      find('i1').maxAttempts = 3
      return answer(init)
    }
    await open()
    const list = held(routes[LIST])
    routes[LIST] = list.route
    choose('3')
    await press()
    // Under the guard, the button busy until the list answers.
    expect(listRequests()).toBe(2)
    expect(button().textContent).toContain(en.items.editor.saving)
    expect(button().disabled).toBe(true)
    await act(async () => fireEvent.submit(form()))
    expect(writes()).toHaveLength(1)
    expect(statusTexts()).toEqual([])
    await list.release()
    expect(errorOf(limit())).toBeNull()
    expect(limit().value).toBe('3')
    expect(noteText()).toBe(note.saved)
    expect(statusTexts()).toEqual([en.items.editor.saved])
    expect(listRequests()).toBe(2)
    await expectGuardFree()
  },
)

test.each(
  lost.flatMap(([name, answer]) => [
    [name, 'a hint', 'Look', HINT, answer] as const,
    [name, 'a removal', '', HINT_REMOVE, answer] as const,
  ]),
)(
  '[web-content-items/R25-S27] %s for %s that the list holds is saved',
  async (_, __, typed, call, answer) => {
    items = [stored('gap-fill', { hint: typed === '' ? 'Old' : null })]
    routes[call] = (init) => {
      find('i1').hint = typed === '' ? null : typed
      return answer(init)
    }
    await open()
    type(typed)
    await press()
    expect(errorOf(hint())).toBeNull()
    expect(hint().value).toBe(typed)
    expect(noteText()).toBe(note.saved)
    expect(statusTexts()).toEqual([en.items.editor.saved])
    expect(listRequests()).toBe(2)
  },
)

test.each([3, 7])(
  '[web-content-items/R25-S28] A lost answer and a list holding %i',
  async (listed) => {
    withSecondItem({ maxAttempts: 3 })
    routes[LIMIT] = () => {
      find('i1').maxAttempts = listed
      return problem(500, 'INTERNAL_ERROR')
    }
    await open()
    choose('5')
    await press()
    expect(limit().value).toBe('5')
    expect(errorOf(limit())).toBe(generic)
    expect(noteText()).toBe(note.unsaved)
    expect(statusTexts()).toEqual([generic])
    // The listed value, chosen again, is no change.
    choose(String(listed))
    expect(noteText()).toBe('')
    await act(async () => fireEvent.click(rowOf('i2')))
    expect(screen.queryByRole('dialog')).toBeNull()
    await act(async () => fireEvent.click(rowOf('i1')))
    routes[LIMIT] = store()
    choose('9')
    await press()
    expect(writes().slice(1)).toEqual([
      { call: LIMIT, body: { maxAttempts: 9 } },
    ])
  },
)

test('[web-content-items/R25-S28] What is typed while the list is read is kept', async () => {
  routes[HINT] = () => {
    find('i1').hint = 'Look'
    return problem(500, 'INTERNAL_ERROR')
  }
  await open()
  const list = held(routes[LIST])
  routes[LIST] = list.route
  type('Look')
  await press()
  type('Looking')
  await list.release()
  expect(hint().value).toBe('Looking')
  expect(errorOf(hint())).toBeNull()
  expect(noteText()).toBe(note.unsaved)
  expect(statusTexts()).toEqual([])
})

// A limit of 3, "5" chosen, the call lost and the list read failing.
async function loseBoth() {
  withSecondItem({ maxAttempts: 3 })
  routes[LIMIT] = offline
  await open()
  const list = routes[LIST]
  routes[LIST] = broken
  choose('5')
  await press()
  routes[LIST] = list
}

test('[web-content-items/R25-S29] A lost answer and a failed list leave the outcome unknown', async () => {
  await loseBoth()
  expect(errorOf(limit())).toBe(generic)
  expect(screen.getByText(en.items.loadFailed)).toBeTruthy()
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
  expect(noteText()).toBe(note.unsaved)
  expect(statusTexts()).toEqual([generic])
  choose('3')
  expect(noteText()).toBe(note.unsaved)
  await act(async () => fireEvent.click(rowOf('i2')))
  await act(async () =>
    fireEvent.click(
      screen.getByRole('button', { name: en.items.discard.cancel }),
    ),
  )
  routes[LIMIT] = store()
  await press()
  expect(writes()[1]).toEqual({ call: LIMIT, body: { maxAttempts: 3 } })
  expect(noteText()).toBe(note.saved)
})

test('[web-content-items/R25-S29] "Try again" says what is stored', async () => {
  await loseBoth()
  choose('3')
  await act(async () =>
    fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain })),
  )
  expect(limit().value).toBe('3')
  expect(noteText()).toBe('')
  await press()
  expect(writes()).toHaveLength(1)
  await expectGuardFree()
})

test('[web-content-items/R25-S29] A list read dropped by a newer one is not taken as saved', async () => {
  withSecondItem()
  routes[LIMIT] = (init) => {
    find('i1').maxAttempts = 3
    return offline(init)
  }
  await open()
  listReads.stale = true
  choose('3')
  await press()
  expect(errorOf(limit())).toBe(generic)
  expect(noteText()).toBe(note.unsaved)
  expect(statusTexts()).toEqual([generic])
  choose('')
  expect(noteText()).toBe(note.unsaved)
  await expectGuardFree()
})

test('[web-content-items/R25-S30] The list read no longer holds the item', async () => {
  withSecondItem()
  routes[HINT] = () => {
    items = items.filter((item) => item.id !== 'i1')
    return problem(500, 'INTERNAL_ERROR')
  }
  await open()
  type('Look')
  await press()
  expect(screen.getByText(en.items.errors.gone)).toBeTruthy()
  expect(within(pane()).getByText(goneMessage)).toBeTruthy()
  await waitFor(() => expect(document.activeElement).toBe(closeItem()))
  expect(hint().value).toBe('Look')
  expect(errorOf(hint())).toBeNull()
  expect(button()).toBeNull()
  await expectGuardFree()
})

test('[web-content-items/R25-S31] A request that never answers', async () => {
  withSecondItem()
  routes[HINT] = held(store()).route
  await open()
  type('Look')
  // Before the press, so a time limit set at the press would be a fake one and would run.
  vi.useFakeTimers()
  await press()
  await act(async () => vi.advanceTimersByTime(60 * 60 * 1000))
  vi.useRealTimers()
  expect(button().textContent).toContain(en.items.editor.saving)
  expect(button().disabled).toBe(true)
  expect(hint().disabled).toBe(false)
  type('Looks')
  expect(hint().value).toBe('Looks')
  await act(async () => fireEvent.click(rowOf('i2')))
  expect(
    screen.getByRole('dialog', { name: en.items.discard.title }),
  ).toBeTruthy()
})

test.each([
  ['the button', 'limit'],
  ['lost', 'limit'],
  ['the Title field', 'title'],
])(
  '[web-content-items/R25-S32] A failure with focus on %s',
  async (where, target) => {
    const call = held(refused('maxAttempts'))
    routes[LIMIT] = call.route
    await open()
    choose('3')
    type('Look')
    await press()
    if (where === 'lost') dropFocus()
    if (where === 'the Title field') act(() => titleField().focus())
    await call.release()
    expect(document.activeElement).toBe(
      target === 'limit' ? limit() : titleField(),
    )
    expect(errorOf(limit())).toBe(invalid)
  },
)

test('[web-content-items/R25-S34] A 500, then the part found deleted by the list read', async () => {
  routes[LIMIT] = broken
  await open()
  // The list answers after the hint's answer has rendered, as over a network.
  const list = held(() => problem(404, 'NOT_FOUND'))
  routes[LIST] = list.route
  routes[`GET ${PARTS}`] = () => json([])
  choose('3')
  type('Look')
  await press()
  await list.release()
  await waitFor(() =>
    expect(within(pane()).getByText(goneMessage)).toBeTruthy(),
  )
  await waitFor(() => expect(document.activeElement).toBe(closeItem()))
  expect(limit().value).toBe('3')
  expect(hint().value).toBe('Look')
  expect(errorOf(limit())).toBeNull()
  expect(button()).toBeNull()
})

test('[web-content-items/R25-S34] A 500, then a list read answering 404 for a part still listed', async () => {
  routes[LIMIT] = broken
  await open()
  const list = held(() => problem(404, 'NOT_FOUND'))
  routes[LIST] = list.route
  choose('3')
  type('Look')
  await press()
  await list.release()
  // A failed read: the field says so and the item stays open.
  await waitFor(() => expect(errorOf(limit())).toBe(generic))
  expect(within(pane()).queryByText(goneMessage)).toBeNull()
  expect(limit().value).toBe('3')
  expect(noteText()).toBe(note.unsaved)
  expect(statusTexts()).toEqual([generic])
  expect(button().disabled).toBe(false)
})

test('[web-content-items/R25-S34] A 500, then a 404 of the hint', async () => {
  withSecondItem()
  routes[LIMIT] = broken
  routes[HINT] = () => problem(404, 'NOT_FOUND')
  await open()
  choose('3')
  type('Look')
  await press()
  expect(listRequests()).toBe(1)
  expect(within(pane()).getByText(goneMessage)).toBeTruthy()
  await waitFor(() => expect(document.activeElement).toBe(closeItem()))
  expect(limit().value).toBe('3')
  expect(hint().value).toBe('Look')
  expect(errorOf(limit())).toBeNull()
  expect(errorOf(hint())).toBeNull()
  expect(button()).toBeNull()
  await expectGuardFree()
})

test('[web-content-items/R25-S34] A 500, then a 401 of the hint', async () => {
  routes[LIMIT] = broken
  routes[HINT] = () => problem(401, 'UNAUTHENTICATED')
  await open()
  choose('3')
  type('Look')
  await press()
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
  expect(listRequests()).toBe(1)
})

// B with a changed limit and hint, the limit's call held, and C opened with "Discard changes".
async function leaveDuringSave(answer: Route) {
  items = [stored(), stored('gap-fill', { maxAttempts: 7, hint: 'C' }, 'i2')]
  const call = held(answer)
  routes[LIMIT] = call.route
  const view = await open()
  choose('3')
  type('Look')
  await press()
  await act(async () => fireEvent.click(rowOf('i2')))
  await act(async () =>
    fireEvent.click(
      screen.getByRole('button', { name: en.items.discard.confirm }),
    ),
  )
  return { call, view }
}

// Nothing follows for C: its stored values, no error, note, announcement or focus move.
async function expectQuiet(release: () => Promise<void>) {
  const focused = document.activeElement
  await release()
  expect(writes()).toEqual([{ call: LIMIT, body: { maxAttempts: 3 } }])
  expect(limit().value).toBe('7')
  expect(hint().value).toBe('C')
  expect(errorOf(limit())).toBeNull()
  expect(errorOf(hint())).toBeNull()
  expect(noteText()).toBe('')
  expect(statusTexts()).toEqual([])
  expect(document.activeElement).toBe(focused)
}

test('[web-content-items/R33-S13] The save of an item left finds it deleted', async () => {
  const { call } = await leaveDuringSave(() => problem(404, 'NOT_FOUND'))
  routes[`PUT ${ITEMS}/i2/hint`] = store('i2')
  await expectQuiet(call.release)
  expect(rowOf('i1')).toBeNull()
  expect(rowOf('i2')).not.toBeNull()
  expect(screen.queryByText(en.items.errors.gone)).toBeNull()
  expect(within(pane()).queryByText(goneMessage)).toBeNull()
  expect(listRequests()).toBe(1)
  type('Free')
  await press()
  expect(writes().slice(1)).toEqual([
    { call: `PUT ${ITEMS}/i2/hint`, body: { text: 'Free' } },
  ])
})

test('[web-content-items/R33-S15] A late 200 updates the row alone', async () => {
  const { call } = await leaveDuringSave(store())
  await expectQuiet(call.release)
  expect(listRequests()).toBe(1)
  await act(async () => fireEvent.click(rowOf('i1')))
  expect(limit().value).toBe('3')
  expect(hint().value).toBe('')
})

test('[web-content-items/R33-S15] A late 500 reads the list and says nothing', async () => {
  const { call } = await leaveDuringSave(broken)
  await expectQuiet(call.release)
  expect(listRequests()).toBe(2)
})

test('[web-content-items/R33-S15] An answer after the page was left changes nothing', async () => {
  const { call, view } = await leaveDuringSave(store())
  view.unmount()
  await call.release()
  expect(writes()).toHaveLength(1)
  expect(listRequests()).toBe(1)
})

// ---- Leaving with typed settings (web-content-items R33) ----

const PATCH = `PATCH ${ITEMS}/i1`
const HIDE = `PUT ${ITEMS}/i1/teacher-only`
const POSITION = `PATCH ${ITEMS}/i1/position`

const buttonOf = (name: string) => within(pane()).getByRole('button', { name })
const hiddenBox = () =>
  within(pane()).getByRole<HTMLInputElement>('checkbox', {
    name: en.items.hidden.label,
  })
const editor = () =>
  screen.queryByRole('region', { name: en.items.editor.label })
const question = () =>
  screen.queryByRole('dialog', { name: en.items.discard.title })
const click = (element: Element) => act(async () => fireEvent.click(element))
const answer = (name: string) => click(screen.getByRole('button', { name }))
const keep = () => answer(en.items.discard.cancel)
const discard = () => answer(en.items.discard.confirm)
const rename = (value: string) =>
  fireEvent.change(titleField(), { target: { value } })
const itemNote = () =>
  titleField().closest('form')!.querySelector('footer')!.textContent

// The backend's answer to the item's Save.
const saves =
  (version?: number): Route =>
  (init) => {
    const item = find('i1')
    const body = JSON.parse(String(init.body)) as {
      title: string
      payload: unknown
    }
    item.title = body.title
    item.payload = body.payload
    item.version = version ?? item.version + 1
    return json(item)
  }

function openProfileMenu() {
  const trigger = screen.getByRole('button', { name: en.header.profile })
  if (trigger.getAttribute('aria-expanded') !== 'true') {
    fireEvent.click(trigger)
  }
}

const rail = () => screen.getByRole('navigation', { name: en.rail.label })
const tree = () => screen.getByRole('navigation', { name: en.tree.label })
const partSection = (id: string) =>
  document.querySelector<HTMLElement>(`[data-part-id="${id}"]`)!
const addItem = (part = 'p1') =>
  within(partSection(part)).getByRole('button', { name: en.items.add })
const pick = (name: string) =>
  click(screen.getByRole('button', { name: new RegExp(`^${name}`) }))

// The dialog of "Move": a second lesson, its parts, and the move there.
function withSecondLesson() {
  routes['GET teacher/courses/c1/lessons'] = () =>
    json([
      { ...row('l1', 'Greetings'), partCount: 2, itemCount: 2 },
      {
        ...row('l2', 'At the market'),
        position: 2,
        partCount: 1,
        itemCount: 0,
      },
    ])
  routes[`GET ${PARTS}`] = () =>
    json([row('p1', 'Vocabulary'), { ...row('p2', 'Dialogues'), position: 2 }])
  routes[`GET ${PARTS}/p2/items`] = () => json([])
  routes['GET teacher/courses/c1/lessons/l2/parts'] = () =>
    json([row('p9', 'Prices')])
  routes['GET teacher/courses/c1/lessons/l2/parts/p9/items'] = () => json([])
  routes[`GET ${PARTS}/p1/items/i3/impact`] = () => json({ students: 0 })
}

const moveDialog = () => screen.getByRole('dialog', { name: /^Move “/ })
const movePick = (name: string, value: string) =>
  act(async () =>
    fireEvent.change(within(moveDialog()).getByRole('combobox', { name }), {
      target: { value },
    }),
  )
const moveButtonIn = (name: string) =>
  within(moveDialog()).getByRole<HTMLButtonElement>('button', { name })

type Way = {
  name: string
  phone?: boolean
  // Before anything is typed.
  before?: () => Promise<void>
  press: () => unknown
  after: () => Promise<void>
}

const ways: Way[] = [
  {
    name: 'another row',
    press: () => fireEvent.click(rowOf('i2')),
    after: async () => {
      expect(seen.search).toBe('?item=i2')
      await click(rowOf('i1'))
      expectStored()
    },
  },
  {
    name: 'the back button at 360',
    phone: true,
    press: () =>
      fireEvent.click(screen.getByRole('button', { name: 'Back: Greetings' })),
    after: async () => {
      expect(editor()).toBeNull()
      await click(rowOf('i1'))
      expectStored()
    },
  },
  {
    name: '"Preview"',
    press: () =>
      fireEvent.click(screen.getByRole('link', { name: 'Preview: Greetings' })),
    after: async () => {
      await waitFor(() =>
        expect(seen.pathname).toBe('/teacher/courses/c1/lessons/l1/preview'),
      )
    },
  },
  {
    name: '"Open lesson" of an earlier move',
    before: async () => {
      // i3 is moved away, and i1 opened again.
      await click(rowOf('i3'))
      await click(buttonOf('Move: i3'))
      await waitFor(() =>
        expect(
          within(moveDialog()).getByRole<HTMLSelectElement>('combobox', {
            name: en.items.moveTo.lesson,
          }).disabled,
        ).toBe(false),
      )
      await movePick(en.items.moveTo.lesson, 'l2')
      await waitFor(() =>
        expect(
          within(moveDialog()).getByRole<HTMLSelectElement>('combobox', {
            name: en.items.moveTo.part,
          }).value,
        ).toBe('p9'),
      )
      await click(moveButtonIn(en.items.moveTo.continue))
      await waitFor(() =>
        expect(moveButtonIn(en.items.moveTo.submit).disabled).toBe(false),
      )
      await click(moveButtonIn(en.items.moveTo.submit))
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: /^Move “/ })).toBeNull(),
      )
      await click(rowOf('i1'))
    },
    press: () =>
      fireEvent.click(
        screen.getByRole('link', { name: 'Open “At the market”' }),
      ),
    after: async () => {
      await waitFor(() =>
        expect(seen.pathname).toBe('/teacher/courses/c1/lessons/l2'),
      )
    },
  },
  {
    name: '"Select"',
    press: () =>
      fireEvent.click(
        screen.getByRole('button', { name: en.homeworkSelect.start }),
      ),
    after: async () => {
      expect(seen.search).toBe('')
      expect(
        screen.getByRole('button', { name: en.homeworkSelect.cancel }),
      ).toBeTruthy()
      await click(
        screen.getByRole('button', { name: en.homeworkSelect.cancel }),
      )
      await click(rowOf('i1'))
      expectStored()
    },
  },
  {
    name: 'a rail link',
    press: () =>
      fireEvent.click(
        within(rail()).getByRole('link', { name: en.rail.courses }),
      ),
    after: async () => {
      await waitFor(() => expect(seen.pathname).toBe('/teacher'))
    },
  },
  {
    name: '"Profile"',
    press: () => {
      openProfileMenu()
      fireEvent.click(screen.getByRole('menuitem', { name: en.header.profile }))
    },
    after: async () => {
      await waitFor(() => expect(seen.pathname).toBe('/profile'))
    },
  },
  {
    name: '"Log out"',
    press: () => {
      openProfileMenu()
      fireEvent.click(screen.getByRole('menuitem', { name: en.header.logout }))
    },
    after: async () => {
      await waitFor(() =>
        expect(writes().map(({ call }) => call)).toContain('POST auth/logout'),
      )
    },
  },
  {
    name: 'a tree link of another lesson',
    press: () =>
      fireEvent.click(
        within(tree()).getByRole('link', { name: 'At the market' }),
      ),
    after: async () => {
      await waitFor(() =>
        expect(seen.pathname).toBe('/teacher/courses/c1/lessons/l2'),
      )
      await click(within(tree()).getByRole('link', { name: 'Greetings' }))
      await waitFor(() => expect(rowOf('i1')).not.toBeNull())
      await click(rowOf('i1'))
      expectStored()
    },
  },
]

// B shows what is stored, with no note.
function expectStored() {
  expect(titleField()).toHaveProperty('value', 'i1')
  expect(limit().value).toBe('7')
  expect(hint().value).toBe('Stored')
  expect(noteText()).toBe('')
}

function narrow() {
  window.matchMedia = (query: string) =>
    ({
      media: query,
      matches: false,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
    }) as unknown as MediaQueryList
}

describe.each([
  ['a typed hint', false],
  ['a typed hint and a changed title', true],
])('with %s', (_run, titled) => {
  test.each(ways)(
    '[web-content-items/R33-S1] $name asks, and the answer covers both forms',
    async (way) => {
      items = [
        stored('gap-fill', { maxAttempts: 7, hint: 'Stored' }),
        stored('theory', {}, 'i2'),
        stored('theory', {}, 'i3'),
      ]
      withSecondLesson()
      routes[`POST ${ITEMS}/i3/move`] = () => {
        const moved = find('i3')
        items = items.filter((item) => item !== moved)
        return json(moved)
      }
      routes['POST auth/logout'] = () => new Response(null, { status: 204 })
      if (way.phone) narrow()
      await open()
      await way.before?.()
      const sent = writes().length
      type('Typed')
      if (titled) rename('New title')
      const at = { pathname: seen.pathname, search: seen.search }

      // the press asks first, and "Keep editing" keeps everything
      await way.press()
      expect(screen.getAllByRole('dialog')).toHaveLength(1)
      expect(question()).not.toBeNull()
      await keep()
      expect(question()).toBeNull()
      expect(seen).toEqual(at)
      expect(hint().value).toBe('Typed')
      expect(limit().value).toBe('7')
      expect(titleField()).toHaveProperty('value', titled ? 'New title' : 'i1')
      expect(noteText()).toBe(note.unsaved)

      // and "Discard changes" lets the press do what it does
      await way.press()
      await discard()
      await way.after()
      expect(
        writes()
          .slice(sent)
          .map(({ call }) => call)
          .filter((call) => call !== 'POST auth/logout'),
      ).toEqual([])
    },
  )
})

// B with the limit 7 and the hint "Stored", saved once, and then both changed and refused.
async function refusedSettings() {
  items = [
    stored('gap-fill', { maxAttempts: 7, hint: 'Old' }),
    stored('theory', {}, 'i2'),
  ]
  await open()
  type('Stored')
  await press()
  expect(noteText()).toBe(note.saved)
  routes[LIMIT] = refused('maxAttempts')
  routes[HINT] = refused('text')
  choose('3')
  type('Typed')
  await press()
  expect(errorOf(limit())).toBe(invalid)
  expect(errorOf(hint())).toBe(invalid)
}

function expectDropped() {
  expect(limit().value).toBe('7')
  expect(hint().value).toBe('Stored')
  expect(errorOf(limit())).toBeNull()
  expect(errorOf(hint())).toBeNull()
  expect(noteText()).toBe('')
}

test.each(['closed', 'moved'])(
  '[web-content-items/R33-S2] "Move" drops the typed settings on confirm, the dialog then %s',
  async (end) => {
    withSecondLesson()
    await refusedSettings()
    routes[`POST ${ITEMS}/i1/move`] = () => {
      const moved = find('i1')
      items = items.filter((item) => item !== moved)
      routes[`GET ${PARTS}/p2/items`] = () => json([moved])
      return json(moved)
    }

    await click(buttonOf('Move: i1'))
    expect(screen.queryByRole('dialog', { name: /^Move “/ })).toBeNull()
    expect(question()).not.toBeNull()
    await discard()
    await waitFor(() => expect(moveDialog()).toBeTruthy())
    expect(seen.search).toBe('?item=i1')
    expectDropped()

    if (end === 'closed') {
      await click(moveButtonIn(en.items.moveTo.cancel))
    } else {
      await waitFor(() =>
        expect(
          within(moveDialog()).getByRole<HTMLSelectElement>('combobox', {
            name: en.items.moveTo.part,
          }).disabled,
        ).toBe(false),
      )
      await movePick(en.items.moveTo.part, 'p2')
      await click(moveButtonIn(en.items.moveTo.submit))
      await waitFor(() =>
        expect(
          partSection('p2').querySelector('[data-item-id="i1"]'),
        ).not.toBeNull(),
      )
    }
    expect(screen.queryByRole('dialog', { name: /^Move “/ })).toBeNull()
    expectDropped()
  },
)

test('[web-content-items/R33-S2] "Add item" drops the typed settings on confirm', async () => {
  await refusedSettings()

  await click(addItem())
  expect(addItem().getAttribute('aria-expanded')).toBe('false')
  expect(question()).not.toBeNull()
  await discard()

  expect(addItem().getAttribute('aria-expanded')).toBe('true')
  expect(seen.search).toBe('?item=i1')
  expectDropped()
})

test('[web-content-items/R33-S2] A draft pick in a picker opened before the values were typed asks first', async () => {
  items = [stored('gap-fill', { maxAttempts: 7, hint: 'Stored' })]
  await open()
  await click(addItem())
  choose('3')
  type('Typed')

  await pick(en.items.types.dropdown.full)
  expect(question()).not.toBeNull()
  expect(seen.search).toBe('?item=i1')
  await discard()

  await waitFor(() => expect(seen.search).toBe('?item=new'))
  await click(rowOf('i1'))
  await discardIfAsked()
  expectStored()
})

async function discardIfAsked() {
  if (question()) await discard()
}

test('[web-content-items/R33-S3] A create that answers while the teacher types leaves the item open', async () => {
  const create = held(() => {
    const created = stored('theory', {}, 'i9')
    items = [...items, created]
    return json(created, 201)
  })
  routes[`POST ${ITEMS}`] = create.route
  await open()
  await click(addItem())
  await pick(en.items.types.theory.full)
  type('Typed')

  await create.release()

  expect(seen.search).toBe('?item=i1')
  expect(hint().value).toBe('Typed')
  expect(noteText()).toBe(note.unsaved)
  expect(partSection('p1').querySelector('[data-item-id="i9"]')).not.toBeNull()
})

const unload = () => {
  const event = new Event('beforeunload', { cancelable: true })
  act(() => void window.dispatchEvent(event))
  return event.defaultPrevented
}

// (jsdom submits no form on a key, and the Linux Chromium of CI none on Enter in a select, so
// the guard itself is checked here: the keypress's default is what submits on macOS)
test('[web-content-items/R29-S3] Enter on the closed select has no default action', async () => {
  await open()
  expect(fireEvent.keyDown(limit(), { key: 'Enter' })).toBe(true)
  expect(fireEvent.keyPress(limit(), { key: 'Enter', charCode: 13 })).toBe(
    false,
  )
  expect(fireEvent.keyPress(limit(), { key: 'a', charCode: 97 })).toBe(true)
  expect(fireEvent.keyPress(hint(), { key: 'Enter', charCode: 13 })).toBe(true)
  expect(writes()).toEqual([])
})

test('[web-content-items/R33-S4] Closing or reloading the tab asks while the limit is unsaved alone', async () => {
  await open()
  expect(unload()).toBe(false)
  choose('3')
  expect(unload()).toBe(true)
  expect(screen.queryByRole('dialog')).toBeNull()
  await press()
  expect(noteText()).toBe(note.saved)
  expect(unload()).toBe(false)
})

test.each(['item', 'part', 'part already gone'])(
  '[web-content-items/R33-S5] Deleting the %s asks nothing about the settings',
  async (what) => {
    items = [stored(), stored('theory', {}, 'i2')]
    routes[`DELETE ${ITEMS}/i1`] = () => {
      items = items.filter((item) => item.id !== 'i1')
      return new Response(null, { status: 204 })
    }
    const other = { ...row('p2', 'Dialogues'), position: 2 }
    routes[`GET ${PARTS}`] = () => json([row('p1', 'Vocabulary'), other])
    routes[`GET ${PARTS}/p2/items`] = () => json([])
    routes[`DELETE ${PARTS}/p1`] = () => {
      routes[`GET ${PARTS}`] = () => json([other])
      return what === 'part'
        ? new Response(null, { status: 204 })
        : problem(404, 'NOT_FOUND')
    }
    await open()
    type('Typed')
    await click(
      what === 'item'
        ? buttonOf('Delete: i1')
        : within(partSection('p1')).getByRole('button', {
            name: 'Delete: Vocabulary',
          }),
    )
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(question()).toBeNull()

    await click(
      screen.getByRole('button', {
        name:
          what === 'item' ? en.items.delete.confirm : en.parts.delete.confirm,
      }),
    )

    await waitFor(() => expect(seen.search).toBe(''))
    expect(rowOf('i1')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByDisplayValue('Typed')).toBeNull()
    if (what !== 'item') {
      // The head of the neighbour part takes the focus and keeps it.
      await waitFor(() =>
        expect(document.activeElement).toBe(
          within(partSection('p2')).getByRole('heading', { level: 2 }),
        ),
      )
      expect(screen.queryByText(goneMessage)).toBeNull()
    }
  },
)

const itemDiscard = () => buttonOf(en.items.editor.discard) as HTMLButtonElement

test('[web-content-items/R33-S6] "Discard" leaves the typed settings alone', async () => {
  await open()
  type('Typed')
  expect(itemDiscard().disabled).toBe(true)
  const savedText = textField().value
  rename('New title')
  fireEvent.change(textField(), { target: { value: 'New [text].' } })
  await click(itemDiscard())
  await discard()
  expect(titleField()).toHaveProperty('value', 'i1')
  expect(textField().value).toBe(savedText)
  expect(hint().value).toBe('Typed')
  expect(noteText()).toBe(note.unsaved)
  expect(itemDiscard().disabled).toBe(true)
})

// B's Save answers 409 and the list holds another teacher's title at the version 2.
async function conflicted() {
  routes[PATCH] = () => {
    Object.assign(find('i1'), { title: 'Theirs', version: 2 })
    return problem(409, 'VERSION_CONFLICT')
  }
  await open()
  const savedText = textField().value
  rename('Mine')
  fireEvent.change(textField(), { target: { value: 'My [text].' } })
  await click(buttonOf(en.items.editor.save))
  expect(buttonOf(en.items.editor.conflict.load)).toBeTruthy()
  return savedText
}

test('[web-content-items/R33-S6] "Load saved version" leaves the typed settings alone', async () => {
  const savedText = await conflicted()
  type('Typed')
  await click(buttonOf(en.items.editor.conflict.load))
  await discard()
  expect(titleField()).toHaveProperty('value', 'Theirs')
  expect(textField().value).toBe(savedText)
  expect(hint().value).toBe('Typed')
  expect(noteText()).toBe(note.unsaved)
})

const bodyOf = (call: string) =>
  writes()
    .filter((write) => write.call === call)
    .map((write) => write.body as Record<string, unknown>)

test('[web-content-items/R33-S7] The item Save keeps the typed settings', async () => {
  items = [stored('gap-fill', { version: 3 })]
  routes[PATCH] = saves(4)
  await open()
  rename('New title')
  choose('3')
  type('Typed')

  await click(buttonOf(en.items.editor.save))

  const [first] = bodyOf(PATCH)
  expect(Object.keys(first).sort()).toEqual(['payload', 'title', 'version'])
  expect(first.version).toBe(3)
  expect(limit().value).toBe('3')
  expect(hint().value).toBe('Typed')
  expect(noteText()).toBe(note.unsaved)
  await press()
  expect(writes().slice(1)).toEqual([
    { call: LIMIT, body: { maxAttempts: 3 } },
    { call: HINT, body: { text: 'Typed' } },
  ])
  rename('Newer')
  await click(buttonOf(en.items.editor.save))
  expect(bodyOf(PATCH)[1].version).toBe(4)
})

test.each([
  ['the same', 3, 'i1'],
  ['one saved in another tab', 4, 'Welcome'],
])(
  '[web-content-items/R33-S8] A settings save answering with %s item keeps the unsaved form and its version',
  async (_run, version, title) => {
    items = [stored('gap-fill', { version: 3 })]
    routes[HINT] = (init) => {
      Object.assign(find('i1'), {
        version,
        title,
        payload: { segments: [{ type: 'text', text: `Text of ${title}` }] },
      })
      return store()(init)
    }
    routes[PATCH] = () =>
      version === 3 ? json(find('i1')) : problem(409, 'VERSION_CONFLICT')
    await open()
    rename('Typed title')
    type('Typed')

    await press()

    expect(titleField()).toHaveProperty('value', 'Typed title')
    expect(itemNote()).toContain(note.unsaved)
    expect(within(pane()).getByRole('heading', { level: 2 }).textContent).toBe(
      title,
    )
    // (a gap-fill row shows the item's text, so the stored text changes with the title)
    expect(rowOf('i1').textContent).toContain(`Text of ${title}`)
    await click(buttonOf(en.items.editor.save))
    expect(bodyOf(PATCH)[0].version).toBe(3)
    expect(
      within(pane()).queryByText(en.items.editor.conflict.message) !== null,
    ).toBe(version !== 3)
  },
)

const partRename = () =>
  within(partSection('p1')).getByRole('button', { name: 'Rename: Vocabulary' })
const select = () =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: en.homeworkSelect.start,
  })

// The other requests and dialogs of the page: what is pressed, and what shows it acted.
const others: [string, () => HTMLElement, () => boolean][] = [
  [
    'Save',
    () => buttonOf(en.items.editor.save),
    () => bodyOf(PATCH).length === 1,
  ],
  ['the checkbox', () => hiddenBox(), () => bodyOf(HIDE).length === 1],
  ['"Up"', () => buttonOf('Up: i1'), () => bodyOf(POSITION).length === 1],
  ['"Down"', () => buttonOf('Down: i1'), () => bodyOf(POSITION).length === 1],
  [
    '"Delete"',
    () => buttonOf('Delete: i1'),
    () => screen.queryByRole('dialog') !== null,
  ],
  [
    '"Move"',
    () => buttonOf('Move: i1'),
    () => screen.queryByRole('dialog') !== null,
  ],
  [
    '"Add item"',
    () => addItem(),
    () => addItem().getAttribute('aria-expanded') === 'true',
  ],
  [
    '"Select"',
    () => select(),
    () =>
      screen.queryByRole('button', { name: en.homeworkSelect.cancel }) !== null,
  ],
  [
    '"Rename" of the part',
    () => partRename(),
    () => screen.queryByRole('dialog') !== null,
  ],
]

test.each(others)(
  '[web-content-items/R33-S9] %s is ignored while the settings are saved',
  async (_name, control, acted) => {
    items = [stored('theory', {}, 'i0'), stored(), stored('theory', {}, 'i2')]
    const call = held(store())
    routes[HINT] = call.route
    routes[PATCH] = saves()
    routes[HIDE] = () => json(find('i1'))
    routes[POSITION] = () => json(find('i1'))
    await open()
    rename('New title')
    type('Typed')
    await press()

    await click(control())

    expect(writes()).toHaveLength(1)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(acted()).toBe(false)
    expect(hiddenBox().checked).toBe(false)
    expect((control() as HTMLButtonElement).disabled).toBe(false)
    expect(titleField()).toHaveProperty('value', 'New title')
    expect(hint().value).toBe('Typed')
    expect(noteText()).toBe(note.unsaved)

    // and after the answer the same press acts (the title is still unsaved, so a way out
    // asks first)
    await call.release()
    await click(control())
    await discardIfAsked()
    await waitFor(() => expect(acted()).toBe(true))
  },
)

test('[web-content-items/R33-S11] A version conflict stays through a settings save', async () => {
  await conflicted()
  // The answer of the settings save holds a newer version than the banner does.
  routes[HINT] = (init) => {
    find('i1').version = 5
    return store()(init)
  }
  type('Typed')
  await press()
  expect(noteText()).toBe(note.saved)
  expect(buttonOf(en.items.editor.conflict.saveAgain)).toBeTruthy()
  expect(titleField()).toHaveProperty('value', 'Mine')
  expect(textField().value).toBe('My [text].')
  routes[PATCH] = saves(6)
  await click(buttonOf(en.items.editor.conflict.saveAgain))
  expect(bodyOf(PATCH)[1].version).toBe(2)
})

test('[web-content-items/R33-S12] The settings save finds the open item deleted', async () => {
  withSecondItem()
  routes[LIMIT] = () => problem(404, 'NOT_FOUND')
  await open()
  choose('3')
  type('Typed')

  await press()

  expect(writes()).toEqual([{ call: LIMIT, body: { maxAttempts: 3 } }])
  expect(within(pane()).getByText(goneMessage)).toBeTruthy()
  await waitFor(() => expect(document.activeElement).toBe(closeItem()))
  expect(rowOf('i1')).not.toBeNull()
  expect(limit().value).toBe('3')
  expect(hint().value).toBe('Typed')
  expect(button()).toBeNull()
  expect(form().textContent).not.toContain(note.unsaved)
  await click(rowOf('i2'))
  expect(question()).not.toBeNull()
  await keep()
  await click(closeItem())
  expect(question()).toBeNull()
  await waitFor(() => expect(seen.search).toBe(''))
})

test.each([
  'a list reload',
  'the checkbox',
  '"Up"',
  'the part being found gone',
])(
  '[web-content-items/R33-S14] B deleted elsewhere keeps a typed hint: found by %s',
  async (by) => {
    items = [stored('theory', {}, 'i0'), stored()]
    await open()
    type('Typed')
    const remove = () => {
      items = items.filter((item) => item.id !== 'i1')
    }
    if (by === 'a list reload') {
      // The reload after "Up" fails, and "Try again" reads a list without B.
      routes[POSITION] = () => json(find('i1'))
      const list = routes[LIST]
      routes[LIST] = () => {
        routes[LIST] = list
        return problem(500, 'INTERNAL_ERROR')
      }
      await click(buttonOf('Up: i1'))
      remove()
      await click(screen.getByRole('button', { name: en.ui.tryAgain }))
    } else if (by === 'the checkbox') {
      remove()
      routes[HIDE] = () => problem(404, 'NOT_FOUND')
      await click(hiddenBox())
    } else if (by === '"Up"') {
      remove()
      routes[POSITION] = () => problem(404, 'NOT_FOUND')
      await click(buttonOf('Up: i1'))
    } else {
      routes[POSITION] = () => problem(404, 'NOT_FOUND')
      routes[LIST] = () => problem(404, 'NOT_FOUND')
      routes[`GET ${PARTS}`] = () => json([])
      await click(buttonOf('Up: i1'))
    }

    await waitFor(() =>
      expect(within(pane()).getByText(goneMessage)).toBeTruthy(),
    )
    await waitFor(() => expect(document.activeElement).toBe(closeItem()))
    expect(seen.search).toBe('?item=i1')
    expect(hint().value).toBe('Typed')
    expect(button()).toBeNull()
  },
)

test.each([
  ['a value typed before it', 'before'],
  ['nothing typed meanwhile', 'after'],
])(
  '[web-content-items/R33-S16] B opened again before the answer, %s',
  async (_run, when) => {
    items = [stored('gap-fill', { maxAttempts: 7 }), stored('theory', {}, 'i2')]
    const call = held(store())
    routes[LIMIT] = call.route
    await open()
    choose('3')
    type('Look')
    await press()
    await click(rowOf('i2'))
    await discard()
    await click(rowOf('i1'))
    expect(limit().value).toBe('7')
    expect(hint().value).toBe('')
    expect(button().textContent).toContain(en.items.editor.saving)
    if (when === 'before') {
      choose('5')
      type('Typed')
    }

    await call.release()

    expect(writes()).toEqual([{ call: LIMIT, body: { maxAttempts: 3 } }])
    expect(limit().value).toBe(when === 'before' ? '5' : '3')
    expect(hint().value).toBe(when === 'before' ? 'Typed' : '')
    expect(noteText()).toBe(when === 'before' ? note.unsaved : '')
    expect(statusTexts()).toEqual([])
    expect(button().textContent).not.toContain(en.items.editor.saving)
  },
)

test.each(['"Down"', '"Try again"'])(
  '[web-content-items/R33-S17] A list read after %s updates clean fields and leaves typed ones',
  async (by) => {
    for (const typed of [false, true]) {
      cleanup()
      reset()
      items = [stored(), stored('theory', {}, 'i2')]
      routes[POSITION] = () => json(find('i1'))
      await open()
      if (by === '"Try again"') {
        // The reload after "Down" fails once, leaving "Try again".
        const list = routes[LIST]
        routes[LIST] = () => {
          routes[LIST] = list
          return problem(500, 'INTERNAL_ERROR')
        }
        await click(buttonOf('Down: i1'))
      }
      // Another tab.
      Object.assign(find('i1'), { maxAttempts: 4, hint: 'Theirs' })
      if (typed) type('Mine')

      await click(
        by === '"Down"'
          ? buttonOf('Down: i1')
          : screen.getByRole('button', { name: en.ui.tryAgain }),
      )

      await waitFor(() => expect(limit().value).toBe('4'))
      expect(hint().value).toBe(typed ? 'Mine' : 'Theirs')
      expect(noteText()).toBe(typed ? note.unsaved : '')
    }
  },
)

// A window whose 64rem query follows `resize`.
function resizable() {
  let wide = true
  const listeners = new Set<() => void>()
  window.matchMedia = (query: string) =>
    ({
      media: query,
      get matches() {
        const min = /min-width: (\d+)rem/.exec(query)
        return min ? (Number(min[1]) >= 64 ? wide : true) : false
      },
      addEventListener: (_type: string, listener: () => void) =>
        listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) =>
        listeners.delete(listener),
      addListener() {},
      removeListener() {},
    }) as unknown as MediaQueryList
  return (next: boolean) =>
    act(async () => {
      wide = next
      for (const listener of [...listeners]) listener()
    })
}

test('[web-content-items/R33-S18] The layout switch and the UI language keep the typed values', async () => {
  const resize = resizable()
  await open()
  choose('3')
  type('Typed')
  act(() => hint().focus())
  hint().setSelectionRange(1, 4)
  const before = hint()

  for (const next of [false, true]) {
    await resize(next)
    expect(document.activeElement).toBe(hint())
    expect([hint().selectionStart, hint().selectionEnd]).toEqual([1, 4])
    expect(limit().value).toBe('3')
    expect(hint().value).toBe('Typed')
    expect(noteText()).toBe(note.unsaved)
  }
  // the pane was mounted anew, so this is not the same textarea
  expect(hint()).not.toBe(before)

  await act(async () => void (await i18next.changeLanguage('ru')))
  const field =
    document.querySelector<HTMLTextAreaElement>('textarea[rows="3"]')!
  expect(field.value).toBe('Typed')
  expect(field.closest('form')!.querySelector('select')!.value).toBe('3')
  expect(field.closest('form')!.textContent).toContain(
    ru.items.editor.note.unsaved,
  )
  expect(writes()).toEqual([])
})

test('[web-content-items/R33-S19] "Down" and "Up" keep the typed values', async () => {
  items = [stored(), stored('theory', {}, 'i2')]
  routes[POSITION] = (init) => {
    const { position } = JSON.parse(String(init.body)) as { position: number }
    const moved = find('i1')
    items = items.filter((item) => item !== moved)
    items.splice(position - 1, 0, moved)
    return json({ ...moved, position })
  }
  await open()
  choose('3')
  type('Typed')
  for (const name of ['Down: i1', 'Up: i1']) {
    await click(buttonOf(name))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(limit().value).toBe('3')
    expect(hint().value).toBe('Typed')
    expect(noteText()).toBe(note.unsaved)
  }
  expect(bodyOf(POSITION)).toHaveLength(2)
})

// ---- The preview box (web-content-items R32) ----

const previewBox = () =>
  screen.getByRole('heading', {
    name: new RegExp(
      `^(${en.items.editor.preview.heading}|${ru.items.editor.preview.heading})$`,
    ),
  }).parentElement!.nextElementSibling as HTMLElement
const showHint = () =>
  within(previewBox()).queryByRole('button', { name: copy.showHint })
const attemptLine = () =>
  within(previewBox()).queryByText(/^Attempt \d+ of \d+$/)?.textContent ?? null
const shownHint = (text: string) =>
  within(previewBox()).queryByText(text, {
    selector: 'p',
    normalizer: (value) => value,
  })

test('[web-content-items/R32-S1] The attempt line follows the chosen limit', async () => {
  await open()
  expect(attemptLine()).toBeNull()

  choose('3')
  expect(attemptLine()).toBe('Attempt 1 of 3')
  // under the type's view
  expect(previewBox().lastElementChild!.textContent).toBe('Attempt 1 of 3')
  choose('5')
  expect(attemptLine()).toBe('Attempt 1 of 5')
  choose('')
  expect(attemptLine()).toBeNull()
  expect(writes()).toEqual([])

  // and an item with a stored limit shows it when opened
  cleanup()
  items = [stored('gap-fill', { maxAttempts: 2 })]
  await open()
  expect(attemptLine()).toBe('Attempt 1 of 2')
})

test('[web-content-items/R32-S2] A type not checked automatically has no attempt line', async () => {
  items = [stored('theory', { maxAttempts: 3, hint: 'Look' })]
  await open()

  expect(showHint()).not.toBeNull()
  expect(attemptLine()).toBeNull()
})

test('[web-content-items/R32-S3] A blank hint gives no button', async () => {
  await open()
  expect(showHint()).toBeNull()

  type(' \n\n\u00a0\u3000')
  expect(showHint()).toBeNull()
  type(' \n\n\u00a0\u3000a')
  expect(showHint()).not.toBeNull()
  expect(writes()).toEqual([])
})

test('[web-content-items/R32-S4] Pressing "Show hint" shows the text and moves focus to it', async () => {
  await open()
  type('Look at the verb')
  const button = showHint()!
  button.focus()
  const requests = fetchMock.mock.calls.length

  await click(button)

  expect(showHint()).toBeNull()
  const text = shownHint('Look at the verb')!
  expect(document.activeElement).toBe(text)
  // plain text, with no control in it
  expect(text.children).toHaveLength(0)
  expect(fetchMock.mock.calls.length).toBe(requests)
  expect(writes()).toEqual([])
})

test('[web-content-items/R32-S5] The shown hint follows the field', async () => {
  await open()
  type('Look at the verb')
  await click(showHint()!)

  type('Look at the verb!')
  expect(shownHint('Look at the verb!')).not.toBeNull()
  expect(showHint()).toBeNull()
  type('')
  expect(previewBox().textContent).not.toContain('Look at the verb')
  expect(showHint()).toBeNull()
  type('New')
  expect(showHint()).not.toBeNull()
  expect(shownHint('New')).toBeNull()
})

test('[web-content-items/R32-S6] Another item starts with the button', async () => {
  items = [
    stored('gap-fill', { hint: 'Hint of B' }),
    stored('gap-fill', { hint: 'Hint of C' }, 'i2'),
  ]
  await open()
  await click(showHint()!)
  expect(shownHint('Hint of B')).not.toBeNull()

  for (const [id, text] of [
    ['i2', 'Hint of C'],
    ['i1', 'Hint of B'],
  ]) {
    await click(rowOf(id))
    await waitFor(() => expect(hint().value).toBe(text))
    expect(showHint()).not.toBeNull()
    expect(shownHint(text)).toBeNull()
  }
})

test.each([
  ['ru', 'en', ru],
  ['en', 'ru', en],
])(
  '[web-content-items/R32-S7] The line and button are UI text (%s) and the hint is content (%s)',
  async (ui, content, texts) => {
    items = [stored('gap-fill', { maxAttempts: 3, hint: 'Hint text' })]
    routes['GET teacher/courses/c1'] = () =>
      json({
        id: 'c1',
        title: 'English B1',
        instructionLanguage: content,
        targetLanguage: null,
      })
    await i18next.changeLanguage(ui)
    render(
      <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1?item=i1']}>
        <App />
      </MemoryRouter>,
    )
    await screen.findByRole('textbox', { name: texts.items.answering.hint })
    const box = previewBox()
    const langOf = (element: Element) =>
      element.closest('[lang]')!.getAttribute('lang')

    const line = within(box).getByText(
      ui === 'ru' ? 'Попытка 1 из\u00a03' : 'Attempt 1 of 3',
      { normalizer: (value) => value },
    )
    const button = within(box).getByRole('button', {
      name: texts.items.answering.showHint,
    })
    await waitFor(() => expect(box.getAttribute('lang')).toBe(content))
    expect(langOf(line)).toBe(ui)
    expect(langOf(button)).toBe(ui)

    await click(button)
    expect(langOf(within(box).getByText('Hint text'))).toBe(content)
  },
)

// ---- Russian, names and errors (web-content-items R29) ----

async function openIn(lang: 'en' | 'ru') {
  await i18next.changeLanguage(lang)
  const view = render(
    <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1?item=i1']}>
      <App />
    </MemoryRouter>,
  )
  await screen.findByRole('textbox', {
    name: (lang === 'ru' ? ru : en).items.answering.hint,
  })
  return view
}

const describedTexts = (field: HTMLElement) =>
  field
    .getAttribute('aria-describedby')!
    .split(' ')
    .map((id) => document.getElementById(id)!.textContent)

test('[web-content-items/R29-S1] The texts in Russian', async () => {
  await openIn('ru')
  const editor = screen.getByRole('region', { name: ru.items.editor.label })
  const hintBox = () =>
    within(editor).getByRole<HTMLTextAreaElement>('textbox', {
      name: 'Подсказка для учеников (необязательно)',
    })
  const select = within(editor).getByRole<HTMLSelectElement>('combobox', {
    name: 'Число попыток',
  })
  // (the unit tests read a plain space after a one-letter word, vite.config.ts; the shipped
  // file is read at the end)
  const save = within(editor).getByRole('button', {
    name: 'Сохранить подсказку и попытки',
  })
  const noteLine = () => save.nextElementSibling!.textContent

  expect(
    within(editor).getByRole('heading', { level: 3, name: /^Подсказка/ })
      .textContent,
  ).toBe('Подсказка и попытки')
  expect(select.options[0].textContent).toBe('Без ограничения')
  expect(describedTexts(select)).toEqual([
    'После последней попытки ученики видят правильный ответ. Кто уже использовал столько попыток, не\u00a0сможет отправить ответ снова.',
  ])
  expect(describedTexts(hintBox())).toEqual([
    'До 500\u00a0символов. Пустое поле удаляет подсказку.',
  ])

  fireEvent.change(select, { target: { value: '3' } })
  fireEvent.change(hintBox(), { target: { value: 'Look' } })
  expect(noteLine()).toBe('Есть несохранённые изменения')
  expect(
    screen.getByText('Попытка 1 из\u00a03', { normalizer: (text) => text }),
  ).toBeDefined()

  await click(save)
  expect(noteLine()).toBe('Сохранено')
  expect(statusTexts()).toEqual(['Изменения сохранены.'])

  await click(screen.getByRole('button', { name: 'Показать подсказку' }))
  expect(screen.getByText('Look', { selector: 'p' })).toBeDefined()

  fireEvent.change(hintBox(), { target: { value: 'a'.repeat(501) } })
  await click(save)
  expect(describedTexts(hintBox())[0]).toBe(
    'Подсказка длиннее 500\u00a0символов. Сократите её.',
  )

  cleanup()
  items = [stored('theory')]
  await openIn('ru')
  const theory = screen.getByRole('region', { name: ru.items.editor.label })
  expect(
    within(theory).getByRole('heading', { level: 3, name: 'Подсказка' }),
  ).toBeDefined()
  expect(
    within(theory).getByRole('button', { name: 'Сохранить подсказку' }),
  ).toBeDefined()

  // U+00A0 in the file as it ships
  const shipped = (
    JSON.parse(
      readFileSync(`${import.meta.dirname}/../i18n/ru.json`, 'utf8'),
    ) as typeof ru
  ).items.answering
  expect(shipped.attemptsHelp).toContain('не\u00a0сможет')
  expect(shipped.hintHelp).toContain('500\u00a0символов')
  expect(shipped.tooLong).toContain('500\u00a0символов')
  expect(shipped.heading).toContain('и\u00a0попытки')
  expect(shipped.save).toContain('и\u00a0попытки')
  expect(shipped.attempt).toContain('из\u00a0{{max}}')
})

test.each([
  ['en', 'gap-fill', 'Save', 'Save hint and attempts'],
  ['en', 'theory', 'Save', 'Save hint'],
  ['ru', 'gap-fill', 'Сохранить', 'Сохранить подсказку и попытки'],
  ['ru', 'theory', 'Сохранить', 'Сохранить подсказку'],
] as const)(
  '[web-content-items/R29-S4] The two save buttons have different names (%s, %s)',
  async (lang, type, itemName, settingsName) => {
    items = [stored(type)]
    await openIn(lang)

    // exactly one button has each name (`getByRole` throws on a second one)
    const item = screen.getByRole('button', { name: itemName })
    const settings = screen.getByRole('button', { name: settingsName })
    expect(item).not.toBe(settings)
    expect(item.closest('form')!.querySelector('footer')).not.toBeNull()
    expect(settings.closest('form')!.querySelector('footer')).toBeNull()
  },
)

test('[web-content-items/R29-S5] An error is tied to its field, and a press that succeeds removes the marks', async () => {
  await open()
  const help = {
    limit: describedTexts(limit()),
    hint: describedTexts(hint()),
  }
  expect(help).toEqual({
    limit: [copy.attemptsHelp],
    hint: [copy.hintHelp],
  })

  routes[LIMIT] = refused('maxAttempts')
  routes[HINT] = refused('text')
  choose('3')
  type('Typed')
  await press()

  for (const [field, helpText] of [
    [limit(), copy.attemptsHelp],
    [hint(), copy.hintHelp],
  ] as const) {
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(describedTexts(field)).toEqual([invalid, helpText])
  }

  routes[LIMIT] = store()
  routes[HINT] = store()
  await press()

  expect(noteText()).toBe(note.saved)
  for (const [field, helpText] of [
    [limit(), copy.attemptsHelp],
    [hint(), copy.hintHelp],
  ] as const) {
    expect(field.getAttribute('aria-invalid')).not.toBe('true')
    expect(describedTexts(field)).toEqual([helpText])
  }
})
