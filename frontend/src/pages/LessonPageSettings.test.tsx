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
import { ITEM_TYPES, type AnyItemTypeEntry } from '../items/registry'
import { statusTexts } from '../test-status'

// The form of the number of attempts and the hint of an item (web-content-items R25): its
// fields, its two calls, the note, the button and focus. Every held request is released by
// the test.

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

async function open(id = 'i1') {
  render(
    <MemoryRouter
      initialEntries={[`/teacher/courses/c1/lessons/l1?item=${id}`]}
    >
      <App />
    </MemoryRouter>,
  )
  await screen.findByRole('textbox', { name: copy.hint })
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
  expect(statusTexts()).toEqual([])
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

test('[web-content-items/R33-S10] The settings button changes nothing while another request holds the page', async () => {
  const hiding = held(() => json(find('i1')))
  routes[`PUT ${ITEMS}/i1/teacher-only`] = hiding.route
  await open()
  type('a'.repeat(501))
  await press()
  await act(async () => {
    fireEvent.click(
      within(pane()).getByRole('checkbox', { name: en.items.hidden.label }),
    )
  })
  await press()
  expect(within(form()).getByText(copy.tooLong)).toBeTruthy()
  type('Look')
  await press()
  expect(writes()).toHaveLength(1)
  expect(noteText()).toBe(note.unsaved)
  await hiding.release()
  await press()
  expect(writes().slice(1)).toEqual([{ call: HINT, body: { text: 'Look' } }])
})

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
