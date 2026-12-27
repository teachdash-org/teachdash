import {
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
import '../../i18n'
import { App } from '../../App'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { setWide } from '../../test-viewport'
import { icons } from '../../ui/icons'

// A word list on the teacher's lesson page (web-item-wordlist R1), with the application's
// registry and the backend answered by `fetch` stubs.

const fetchMock = vi.fn()
const bodies: unknown[] = []

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
  bodies.length = 0
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
const problem = (status: number, code: string, errors?: unknown) =>
  new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })

const itemsPath = 'teacher/courses/c1/lessons/l1/parts/p1/items'
const patch = `PATCH ${itemsPath}/w1`

const word = (text: string, translation: string) => ({
  word: text,
  translation,
})
const stored = {
  translationLanguage: 'ru',
  words: [word('apple', 'яблоко'), word('dog', 'собака'), word('house', 'дом')],
}

function itemOf(payload: unknown, version = 1) {
  return {
    id: 'w1',
    type: 'wordlist',
    title: null,
    payload,
    position: 1,
    version,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }
}

type Route = (init?: RequestInit) => Response | Promise<Response>

// `targetLanguage` `undefined`: the request of the course fails.
function backend(
  items: unknown[],
  ...[targetLanguage, routes = {}]: [
    string | null | undefined,
    Record<string, Route>?,
  ]
) {
  const all: Record<string, Route> = {
    'GET me': () =>
      json({
        id: '1',
        name: 'Anna Smith',
        email: 'anna@example.com',
        role: 'TEACHER',
        timeZone: 'UTC',
      }),
    'GET teacher/courses/c1': () =>
      targetLanguage === undefined
        ? problem(500, 'INTERNAL_ERROR')
        : json({
            id: 'c1',
            title: 'English B1',
            instructionLanguage: 'en',
            targetLanguage,
          }),
    'GET teacher/courses/c1/lessons': () =>
      json([{ id: 'l1', title: 'Greetings', position: 1 }]),
    'GET teacher/courses/c1/lessons/l1/parts': () =>
      json([{ id: 'p1', title: 'Vocabulary', position: 1 }]),
    'GET languages': () =>
      json([
        { code: 'en', content: true },
        { code: 'ru', content: true },
      ]),
    [`GET ${itemsPath}`]: () => json(items),
    ...routes,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    if (init?.body) bodies.push(JSON.parse(String(init.body)))
    const handler = all[key]
    return Promise.resolve(handler ? handler(init) : problem(404, 'NOT_FOUND'))
  })
}

const writes = () =>
  (fetchMock.mock.calls as [string, RequestInit | undefined][])
    .filter(([, init]) => init?.method && init.method !== 'GET')
    .map(([url, init]) => `${init!.method} ${String(url).replace('/api/', '')}`)

const open = (query = '') =>
  render(
    <MemoryRouter initialEntries={[`/teacher/courses/c1/lessons/l1${query}`]}>
      <App />
    </MemoryRouter>,
  )

const texts = () => (i18next.language === 'ru' ? ru : en)
const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const input = (name: string) =>
  screen.getByRole('textbox', { name }) as HTMLInputElement
const select = () =>
  screen.getByRole('combobox', {
    name: texts().items.wordlist.language,
  }) as HTMLSelectElement
const saveButton = () =>
  within(pane()).getByRole('button', {
    name: texts().items.editor.save,
  }) as HTMLButtonElement
const note = () => saveButton().closest('footer')!.lastElementChild!
function press() {
  saveButton().focus()
  fireEvent.click(saveButton())
}

async function openSaved(
  routes: Record<string, Route> = {},
  target: string | null = 'en',
) {
  backend([itemOf(stored)], target, routes)
  open('?item=w1')
  await screen.findByRole('group', { name: texts().items.wordlist.words })
  await waitFor(() => expect(select().value).toBe('ru'))
}

async function openPicker() {
  const add = await screen.findByRole('button', { name: texts().items.add })
  // the items of the part are loaded, so is the course
  await screen.findByText(texts().items.empty)
  fireEvent.click(add)
  return screen.getByRole('list', { name: texts().items.picker.label })
}

const entryNames = (list: HTMLElement) =>
  within(list)
    .getAllByRole('button')
    .map((button) => button.textContent)
const textOf = (type: { full: string; description: string }) =>
  `${type.full}${type.description}`

test.each<{
  run: string
  ui: string
  target: string | null | undefined
  last: 'wordlist' | 'termList' | undefined
}>([
  { run: 'a target language', ui: 'en', target: 'en', last: 'wordlist' },
  { run: 'no target language', ui: 'en', target: null, last: 'termList' },
  { run: 'a failed course', ui: 'en', target: undefined, last: undefined },
  { run: 'a target language', ui: 'ru', target: 'en', last: 'wordlist' },
])(
  '[web-item-wordlist/R1-S2] The picker offers "Word list" only for a course with a target language: $run, $ui',
  async ({ ui, target, last }) => {
    await i18next.changeLanguage(ui)
    backend([], target)
    open()
    const list = await openPicker()
    const types = texts().items.types
    const material = within(list).getByRole('list', {
      name: texts().items.groups.material,
    })
    const always = [
      types.theory,
      types.image,
      types.audio,
      types.video,
      types.link,
      types.embed,
    ].map(textOf)
    expect(entryNames(material)).toEqual(
      last ? [...always, textOf(types[last])] : always,
    )
    // every other entry is there
    expect(within(list).getAllByRole('button')).toHaveLength(last ? 20 : 19)
    if (!last) return
    const entry = within(material).getAllByRole('button').at(-1)!
    expect(entry.querySelector('svg')).not.toBeNull()
    expect(entry.textContent).toBe(textOf(types[last]))
  },
)

test('[web-item-wordlist/R1-S3] A pick opens a draft and the first Save creates the item', async () => {
  let sent: { type: string; payload: unknown } | undefined
  backend([], 'en', {
    [`POST ${itemsPath}`]: (init) => {
      sent = JSON.parse(String(init!.body))
      return json(itemOf(sent!.payload), 201)
    },
    [`GET ${itemsPath}`]: () => json(sent ? [itemOf(sent.payload)] : []),
  })
  open()
  const list = await openPicker()
  fireEvent.click(
    within(list).getByRole('button', {
      name: new RegExp(en.items.types.wordlist.full),
    }),
  )

  // then the pick sends nothing and the draft has no language and one empty row
  await screen.findByRole('group', { name: 'Words' })
  expect(writes()).toEqual([])
  await waitFor(() => expect(select().options).toHaveLength(3))
  expect(select().value).toBe('')
  expect(select().selectedOptions[0].text).toBe('Choose a language')
  expect(input('Word 1').value).toBe('')
  expect(input('Translation 1').value).toBe('')
  expect(screen.queryByRole('textbox', { name: 'Word 2' })).toBeNull()

  // when the list is filled and saved
  fireEvent.change(select(), { target: { value: 'ru' } })
  fireEvent.change(input('Word 1'), { target: { value: 'apple' } })
  fireEvent.change(input('Translation 1'), { target: { value: 'яблоко' } })
  press()

  // then one POST carries the payload as typed
  await waitFor(() => expect(note().textContent).toBe('Saved'))
  expect(writes()).toEqual([`POST ${itemsPath}`])
  expect(sent).toMatchObject({
    type: 'wordlist',
    payload: {
      translationLanguage: 'ru',
      words: [word('apple', 'яблоко')],
    },
  })
  const row = within(
    screen.getByRole('list', { name: 'Items in “Vocabulary”' }),
  ).getByRole('button')
  expect(row.getAttribute('aria-label') ?? row.textContent).toBe(
    'Vocab, apple - яблоко',
  )
  await waitFor(() =>
    expect(document.activeElement).toBe(
      within(pane()).getByRole('heading', { level: 2 }),
    ),
  )
})

// The message a field is described by.
const messageOf = (field: HTMLElement) =>
  document.getElementById(field.getAttribute('aria-describedby') ?? '')
    ?.textContent ?? null

const banner = () => within(pane()).queryByRole('alert')

const fieldErrors = [
  { field: 'payload.translationLanguage', code: 'REQUIRED' },
  { field: 'payload.words[0].word', code: 'REQUIRED' },
  { field: 'payload.words[1].word', code: 'TOO_LONG' },
  { field: 'payload.words[1].translation', code: 'REQUIRED' },
  { field: 'payload.words[2].translation', code: 'TOO_LONG' },
]
const invalid = (errors: { field: string; code: string }[]) => ({
  [patch]: () => problem(400, 'VALIDATION_FAILED', errors),
})

test.each([
  {
    ui: 'en',
    fields: ['Word', 'Translation'],
    messages: [
      'Choose the translation language.',
      'Enter the word.',
      'The word is longer than 100 characters. Shorten it.',
      'Enter the translation.',
      'The translation is longer than 200 characters. Shorten it.',
    ],
  },
  {
    ui: 'ru',
    fields: ['Слово', 'Перевод'],
    messages: [
      'Выберите язык перевода.',
      'Введите слово.',
      'Слово длиннее 100 символов. Сократите его.',
      'Введите перевод.',
      'Перевод длиннее 200 символов. Сократите его.',
    ],
  },
])(
  '[web-item-wordlist/R1-S7] Backend errors stand under their fields and the first takes focus, $ui',
  async ({ ui, fields: [wordName, translationName], messages }) => {
    await i18next.changeLanguage(ui)
    await openSaved(invalid(fieldErrors))
    fireEvent.change(input(`${wordName} 1`), { target: { value: 'typed' } })
    press()

    const fields = () => [
      select(),
      input(`${wordName} 1`),
      input(`${wordName} 2`),
      input(`${translationName} 2`),
      input(`${translationName} 3`),
    ]
    await waitFor(() => expect(document.activeElement).toBe(select()))
    expect(fields().map(messageOf)).toEqual(messages)
    for (const field of fields()) {
      expect(field.getAttribute('aria-invalid')).toBe('true')
    }
    // nothing else is marked, no banner, the typed text stays
    expect(input(`${translationName} 1`).hasAttribute('aria-invalid')).toBe(
      false,
    )
    expect(input(`${wordName} 3`).hasAttribute('aria-invalid')).toBe(false)
    expect(banner()).toBeNull()
    expect(input(`${wordName} 1`).value).toBe('typed')

    // and at the next Save the messages are gone while it runs
    backend([itemOf(stored)], 'en', {
      [patch]: () => new Promise<Response>(() => {}),
    })
    press()
    await waitFor(() =>
      expect(select().hasAttribute('aria-invalid')).toBe(false),
    )
    expect(input(`${wordName} 1`).hasAttribute('aria-invalid')).toBe(false)
  },
)

test('[web-item-wordlist/R1-S7] INVALID_FORMAT at the language reads as REQUIRED', async () => {
  await openSaved(
    invalid([{ field: 'payload.translationLanguage', code: 'INVALID_FORMAT' }]),
  )
  fireEvent.change(input('Word 1'), { target: { value: 'typed' } })
  press()
  await waitFor(() =>
    expect(messageOf(select())).toBe('Choose the translation language.'),
  )
})

test.each([
  ['en', 'REQUIRED', 'Add at least one word.'],
  ['en', 'TOO_LONG', 'A list holds at most 50 words. Remove some.'],
  ['ru', 'REQUIRED', 'Добавьте хотя бы одно слово.'],
  ['ru', 'TOO_LONG', 'В списке не больше 50 слов. Удалите лишние.'],
])(
  '[web-item-wordlist/R1-S7] A list error stands under "Add word": %s %s',
  async (ui, code, message) => {
    await i18next.changeLanguage(ui)
    await openSaved(invalid([{ field: 'payload.words', code }]))
    fireEvent.change(select(), { target: { value: 'en' } })
    press()
    const shown = await screen.findByText(message)
    const add = screen.getByRole('button', { name: texts().items.wordlist.add })
    expect(add.compareDocumentPosition(shown)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    expect(
      screen.getByRole('group', { name: texts().items.wordlist.words }),
    ).toContain(shown)
    // no input is marked, so the footer banner is there too
    await waitFor(() => expect(banner()).not.toBeNull())
  },
)

test('[web-item-wordlist/R1-S7] An error of the whole payload is said by the footer banner', async () => {
  await openSaved(invalid([{ field: 'payload', code: 'UNKNOWN_FIELD' }]))
  fireEvent.change(input('Word 1'), { target: { value: 'typed' } })
  press()
  await waitFor(() =>
    expect(banner()?.textContent).toBe(
      'Some of the entered values are not valid.',
    ),
  )
  expect(input('Word 1').value).toBe('typed')
})

test('[web-item-wordlist/R1-S8] A version conflict and "Load saved version" show the saved rows', async () => {
  await openSaved({ [patch]: () => problem(409, 'VERSION_CONFLICT') })
  fireEvent.change(input('Word 1'), { target: { value: 'apples' } })
  backend(
    [
      itemOf(
        {
          translationLanguage: 'en',
          words: [word('cat', 'кошка'), word('fox', 'лиса')],
        },
        4,
      ),
    ],
    'en',
    { [patch]: () => problem(409, 'VERSION_CONFLICT') },
  )
  press()

  // then the conflict banner offers both ways and the typed rows stay
  const load = await screen.findByRole('button', {
    name: en.items.editor.conflict.load,
  })
  expect(
    screen.getByRole('button', { name: en.items.editor.conflict.saveAgain }),
  ).toBeTruthy()
  expect(input('Word 1').value).toBe('apples')

  // when the saved version is loaded
  fireEvent.click(load)
  fireEvent.click(
    await screen.findByRole('button', { name: en.items.discard.confirm }),
  )

  // then the stored language and rows alone
  await waitFor(() => expect(input('Word 1').value).toBe('cat'))
  expect(input('Word 2').value).toBe('fox')
  expect(input('Translation 2').value).toBe('лиса')
  expect(screen.queryByRole('textbox', { name: 'Word 3' })).toBeNull()
  expect(select().value).toBe('en')
})

test.each([
  {
    ui: 'en',
    short: 'Terms',
    full: 'Term list',
    description:
      'Terms with definitions the student can add to the dictionary.',
  },
  {
    ui: 'ru',
    short: 'Термины',
    full: 'Список терминов',
    description:
      'Термины с определениями, которые ученик может добавить в словарь.',
  },
])(
  '[web-item-wordlist/R4-S1] The picker offers "Term list", and the item is named a term list, $ui',
  async ({ ui, short, full, description }) => {
    await i18next.changeLanguage(ui)
    const items = texts().items
    backend([itemOf({ words: [word('Force', 'A push or a pull ')] })], null, {
      [`GET ${itemsPath}/w1/delete-impact`]: () =>
        json({ affectedStudents: 0 }),
    })
    open()
    const row = () =>
      within(screen.getByRole('list', { name: /Vocabulary/ })).getByRole(
        'button',
      )
    await screen.findByRole('list', { name: /Vocabulary/ })
    // the row, by the short name
    await waitFor(() =>
      expect(row().getAttribute('aria-label') ?? row().textContent).toBe(
        `${short}, Force - A push or a pull`,
      ),
    )

    // the entry is last in "Material", with the book icon, and there is no "Word list"
    fireEvent.click(screen.getByRole('button', { name: items.add }))
    const list = screen.getByRole('list', { name: items.picker.label })
    const entry = within(
      within(list).getByRole('list', { name: items.groups.material }),
    )
      .getAllByRole('button')
      .at(-1)!
    expect(entry.textContent).toBe(`${full}${description}`)
    const book = render(<icons.book />)
    expect(entry.querySelector('svg')!.innerHTML).toBe(
      book.container.querySelector('svg')!.innerHTML,
    )
    book.unmount()
    expect(
      within(list).queryByRole('button', {
        name: new RegExp(items.types.wordlist.full),
      }),
    ).toBeNull()
    fireEvent.keyDown(entry, { key: 'Escape' })

    // the editor heading, and the move and delete dialogs
    fireEvent.click(row())
    await waitFor(() =>
      expect(
        within(pane()).getByRole('heading', { level: 2 }).textContent,
      ).toBe(full),
    )
    for (const { action, title } of [
      { action: items.moveTo, title: items.moveTo.title },
      { action: items.delete, title: items.delete.title },
    ]) {
      const press =
        action === items.moveTo ? items.move.action : items.delete.action
      fireEvent.click(screen.getByRole('button', { name: `${press}: ${full}` }))
      const dialog = await screen.findByRole('dialog', {
        name: title.replace('{{title}}', full),
      })
      expect(dialog.textContent).not.toMatch(
        new RegExp(
          `${items.types.wordlist.full}|${items.types.wordlist.short}(?!ulary)`,
        ),
      )
      fireEvent.click(
        within(dialog).getByRole('button', { name: action.cancel }),
      )
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    }
  },
)

test('[web-item-wordlist/R1-S9] A stored word list in a course with no target language is shown and editable', async () => {
  backend([itemOf(stored)], null, {
    [patch]: (init) => json(itemOf(JSON.parse(String(init!.body)).payload, 2)),
  })
  open('?item=w1')
  await screen.findByRole('group', { name: 'Words' })
  await waitFor(() => expect(select().value).toBe('ru'))
  const row = within(
    screen.getByRole('list', { name: 'Items in “Vocabulary”' }),
  ).getByRole('button')
  expect(row.getAttribute('aria-label') ?? row.textContent).toBe(
    'Terms, apple - яблоко',
  )
  expect(input('Word 3').value).toBe('house')

  // the picker of that course has "Term list" and no "Word list"
  fireEvent.click(screen.getByRole('button', { name: en.items.add }))
  const list = screen.getByRole('list', { name: en.items.picker.label })
  expect(within(list).getAllByRole('button')).toHaveLength(20)
  expect(
    within(list).getByRole('button', {
      name: new RegExp(en.items.types.termList.full),
    }),
  ).toBeTruthy()
  expect(
    within(list).queryByRole('button', {
      name: new RegExp(en.items.types.wordlist.full),
    }),
  ).toBeNull()
  fireEvent.keyDown(within(list).getAllByRole('button')[0], { key: 'Escape' })

  // and a change is saved with a PATCH
  fireEvent.change(input('Word 2'), { target: { value: 'hound' } })
  press()
  await waitFor(() => expect(note().textContent).toBe('Saved'))
  expect(writes()).toEqual([patch])
  expect(bodies.at(-1)).toMatchObject({
    payload: { words: [{}, word('hound', 'собака'), {}] },
  })
})
