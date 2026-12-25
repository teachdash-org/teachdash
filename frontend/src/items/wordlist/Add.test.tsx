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
import { addWordlistWords } from '../../api/studentLessons'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { waitForFocus } from '../../test-focus'
import { setWide } from '../../test-viewport'
import { icons } from '../../ui/icons'
import { WordlistActions } from './actions'
import { WordlistView } from './View'

// Adding the words of a list to the dictionary (web-item-wordlist R3), with the backend
// answered by `fetch` stubs.

const fetchMock = vi.fn()
const reloadSpy = vi.fn(() => Promise.resolve())

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
  fetchMock.mockReset()
  reloadSpy.mockClear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type':
        status < 400 ? 'application/json' : 'application/problem+json',
    },
  })
const answer = (added: string[], skipped: string[] = []) =>
  json({
    added: added.map((text) => ({ id: text, text })),
    skipped: skipped.map((word) => ({ word, reason: 'DUPLICATE' })),
  })
const refusal = (status: number, code: string) => json({ code }, status)

// Every add is held until the test answers it.
type Held = {
  url: string
  body: unknown
  respond: (response: Response | Error) => void
}
function holdAdds() {
  const sent: Held[] = []
  fetchMock.mockImplementation(
    (url: string, init: RequestInit) =>
      new Promise((resolve, reject) => {
        sent.push({
          url,
          body: JSON.parse(String(init.body)),
          respond: (response) =>
            response instanceof Error ? reject(response) : resolve(response),
        })
      }),
  )
  return sent
}

const content = (...words: string[]) => ({
  translationLanguage: 'ru',
  words: words.map((word) => ({ word, translation: `${word}-ru` })),
})

function List({ id, words }: { id: string; words: string[] }) {
  return (
    <section aria-label={id}>
      <WordlistActions
        value={{
          add: (body) => addWordlistWords('c1', 'l1', id, body),
          reload: reloadSpy,
        }}
      >
        <WordlistView
          content={content(...words)}
          lang="en"
          answer={undefined}
          onAnswer={() => undefined}
          disabled={false}
          errors={{}}
        />
      </WordlistActions>
    </section>
  )
}

const list = (id = 'w1') => within(screen.getByRole('region', { name: id }))
const button = (name: string, id?: string) =>
  list(id).getByRole<HTMLButtonElement>('button', { name })
const addAll = (id?: string) => button(en.items.wordlist.view.addAll, id)
const add = (word: string, id?: string) => button(`Add: ${word}`, id)
// The buttons "Add" of the rows that are not marked, by their words.
const unmarked = (id?: string) =>
  list(id)
    .queryAllByRole('button', { name: /^Add: / })
    .map((node) => node.getAttribute('aria-label')!.replace('Add: ', ''))
const status = (id?: string) => list(id).getByRole('status').textContent
const badges = (id?: string) =>
  list(id).queryAllByText(en.items.wordlist.view.added)
const badgeOf = (word: string) =>
  list()
    .getByText(word)
    .closest('li')!
    .querySelector<HTMLElement>('[tabindex="-1"]')!

function press(node: HTMLElement) {
  node.focus()
  fireEvent.click(node)
}

// --- the student's page

const course = {
  id: 'c1',
  title: 'English B1',
  instructionLanguage: 'en',
  targetLanguage: 'en',
}

// The lesson page of a student with one list per entry; `lessonReads` counts its reads.
function page(lists: string[][] = [['apple', 'dog']]) {
  const state = {
    adds: [] as { url: string; method: string; body: unknown }[],
    respond: [] as Held['respond'][],
    lessonReads: 0,
    // the lesson was closed: the next read of it answers 404
    closed: false,
    lists,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const path = String(url).replace('/api/', '').split('?')[0]
    if (path.endsWith('/vocabulary')) {
      state.adds.push({
        url: path,
        method: String(init?.method),
        body: JSON.parse(String(init?.body)),
      })
      return new Promise((resolve, reject) => {
        state.respond.push((response) =>
          response instanceof Error ? reject(response) : resolve(response),
        )
      })
    }
    if (path === 'student/courses/c1/lessons/l1') state.lessonReads += 1
    const routes: Record<string, unknown> = {
      me: {
        id: '1',
        name: 'Anna Smith',
        email: 'anna@example.com',
        role: 'STUDENT',
        timeZone: 'UTC',
        nativeLanguage: 'ru',
      },
      'student/courses': [course],
      'student/courses/c1/lessons/l1': {
        id: 'l1',
        title: 'Greetings',
        parts: [
          {
            id: 'p1',
            title: 'Vocabulary',
            items: state.lists.map((words, index) => ({
              id: `w${index + 1}`,
              type: 'wordlist',
              title: null,
              content: content(...words),
            })),
          },
        ],
      },
      'student/courses/c1/lessons/l1/answers': [],
    }
    if (state.closed) delete routes['student/courses/c1/lessons/l1']
    const body = routes[path]
    return Promise.resolve(json(body ?? {}, body === undefined ? 404 : 200))
  })
  return state
}

const openPage = () =>
  render(
    <MemoryRouter initialEntries={['/student/courses/c1/lessons/l1']}>
      <App />
    </MemoryRouter>,
  )

const reading = () => screen.findAllByRole('button', { name: /^Add all|все$/ })

const VOCABULARY = 'student/courses/c1/lessons/l1/items/w1/vocabulary'

test.each([
  { ui: 'en', texts: en, line: 'Added: 1.' },
  { ui: 'ru', texts: ru, line: 'Добавлено: 1.' },
])(
  '[web-item-wordlist/R3-S1] "Add" sends the word and the row reads "In your dictionary": $ui',
  async ({ ui, texts, line }) => {
    await i18next.changeLanguage(ui)
    const backend = page()
    openPage()
    await reading()
    const copy = texts.items.wordlist.view
    const name = (word: string) => copy.addName.replace('{{word}}', word)
    const announced = screen
      .getByText(copy.translation.replace('{{language}}', texts.languages.ru))
      .closest('div')!.nextElementSibling!
    expect(announced.getAttribute('role')).toBe('status')
    expect(announced.textContent).toBe('')

    press(screen.getByRole('button', { name: name('apple') }))
    await waitFor(() => expect(backend.respond).toHaveLength(1))
    backend.respond[0](answer(['apple']))

    const badge = await screen.findByText(copy.added)
    expect(backend.adds).toEqual([
      { url: VOCABULARY, method: 'POST', body: { words: ['apple'] } },
    ])
    expect(badge.className).toMatch(/success/)
    const check = render(<icons.check size="small" />)
    expect(badge.querySelector('svg')!.innerHTML).toBe(
      check.container.querySelector('svg')!.innerHTML,
    )
    check.unmount()
    await waitForFocus(badge.parentElement!)
    expect(screen.queryByRole('button', { name: name('apple') })).toBeNull()
    // the next control in the page's order is the "Add" of "dog", unchanged
    const dog = screen.getByRole<HTMLButtonElement>('button', {
      name: name('dog'),
    })
    expect(dog.disabled).toBe(false)
    const stops = [...document.querySelectorAll('button, [tabindex]')]
    expect(stops[stops.indexOf(badge.parentElement!) + 1]).toBe(dog)
    expect(announced.textContent).toBe(line)
  },
)

test('[web-item-wordlist/R3-S2] "Add all" reports added and skipped and marks every row', async () => {
  const sent = holdAdds()
  render(<List id="w1" words={['pear', 'apple', 'pear']} />)

  press(addAll())
  sent[0].respond(answer(['pear', 'apple'], ['pear']))
  await waitFor(() => expect(badges()).toHaveLength(3))
  expect(sent[0].body).toEqual({ all: true })
  expect(status()).toBe('Added: 2. Already in your dictionary: 1.')
  await waitForFocus(addAll())
  expect(addAll().getAttribute('aria-disabled')).toBe('true')
  fireEvent.click(addAll())
  expect(sent).toHaveLength(1)
})

test('[web-item-wordlist/R3-S2] Only skipped words leave out the zero part, in Russian', async () => {
  await i18next.changeLanguage('ru')
  const sent = holdAdds()
  render(<List id="w1" words={['pear', 'apple']} />)

  press(button(ru.items.wordlist.view.addAll))
  sent[0].respond(answer([], ['pear', 'apple']))
  await waitFor(() => expect(status()).toBe('Уже в словаре: 2.'))
  expect(list().getAllByText(ru.items.wordlist.view.added)).toHaveLength(2)
})

test('[web-item-wordlist/R3-S2] "Add" of one of two equal words marks both and focuses the pressed one', async () => {
  const sent = holdAdds()
  render(<List id="w1" words={['pear', 'apple', 'pear']} />)

  press(list().getAllByRole('button', { name: 'Add: pear' })[1])
  sent[0].respond(answer(['pear']))
  await waitFor(() => expect(badges()).toHaveLength(2))
  expect(sent[0].body).toEqual({ words: ['pear'] })
  await waitForFocus(badges()[1].parentElement!)
  expect(unmarked()).toEqual(['apple'])
})

// Two lists, the first with its "Add" of "apple" pressed and held.
function twoBusyLists() {
  const sent = holdAdds()
  render(
    <>
      <List id="w1" words={['apple', 'dog']} />
      <List id="w2" words={['cat', 'cow']} />
      <input aria-label="elsewhere" />
    </>,
  )
  press(add('apple'))
  return sent
}

test('[web-item-wordlist/R3-S3] While a request runs the button is busy and nothing else is sent', () => {
  const sent = twoBusyLists()
  const pressed = list().getByRole<HTMLButtonElement>('button', {
    name: en.items.wordlist.view.adding,
  })
  expect(pressed.getAttribute('aria-busy')).toBe('true')
  expect(pressed.disabled).toBe(true)
  // the longer label holds its width while idle too
  expect(add('dog').querySelector('[data-label]')).toBeTruthy()
  expect(add('dog').disabled).toBe(true)
  expect(addAll().disabled).toBe(true)
  for (const node of [pressed, add('dog'), addAll()]) fireEvent.click(node)
  expect(sent).toHaveLength(1)

  press(add('cat', 'w2'))
  expect(sent.map((held) => held.url)).toEqual([
    '/api/student/courses/c1/lessons/l1/items/w1/vocabulary',
    '/api/student/courses/c1/lessons/l1/items/w2/vocabulary',
  ])
})

test('[web-item-wordlist/R3-S3] Only the answer of the list pressed last moves focus', async () => {
  const sent = twoBusyLists()
  press(add('cat', 'w2'))
  // a browser drops the focus of a disabled button to <body>; jsdom does not by itself
  const elsewhere = screen.getByRole('textbox', { name: 'elsewhere' })
  elsewhere.focus()
  elsewhere.blur()
  expect(document.activeElement).toBe(document.body)

  sent[0].respond(answer(['apple']))
  await waitFor(() => expect(badges()).toHaveLength(1))
  expect(document.activeElement).toBe(document.body)

  sent[1].respond(answer(['cat']))
  await waitFor(() =>
    expect(document.activeElement).toBe(badges('w2')[0].parentElement),
  )
})

test('[web-item-wordlist/R3-S3] An answer leaves a focus the student moved elsewhere', async () => {
  const sent = twoBusyLists()
  const elsewhere = screen.getByRole('textbox', { name: 'elsewhere' })
  elsewhere.focus()

  sent[0].respond(answer(['apple']))
  await waitFor(() => expect(badges()).toHaveLength(1))
  expect(document.activeElement).toBe(elsewhere)
})

// A list whose "apple" is added and marked.
async function marked() {
  const sent = holdAdds()
  render(<List id="w1" words={['apple', 'dog']} />)
  press(add('apple'))
  sent[0].respond(answer(['apple']))
  await waitFor(() => expect(status()).toBe('Added: 1.'))
  return sent
}

const full = () => refusal(409, 'VOCABULARY_LIMIT_REACHED')

test.each([
  { ui: 'en', texts: en },
  { ui: 'ru', texts: ru },
])(
  '[web-item-wordlist/R3-S4] A full dictionary says so and marks nothing: $ui',
  async ({ ui, texts }) => {
    const sent = await marked()
    await i18next.changeLanguage(ui)
    const all = button(texts.items.wordlist.view.addAll)

    press(all)
    expect(status()).toBe('')
    sent[1].respond(full())
    const banner = await screen.findByRole('alert')
    expect(banner.textContent).toBe(texts.errors.VOCABULARY_LIMIT_REACHED)
    expect(banner.className).toMatch(/danger/)
    await waitForFocus(all)
    expect(list().getAllByText(texts.items.wordlist.view.added)).toHaveLength(1)
    const dog = button(
      texts.items.wordlist.view.addName.replace('{{word}}', 'dog'),
    )
    expect([all.disabled, dog.disabled]).toEqual([false, false])

    press(all)
    expect(screen.queryByRole('alert')).toBeNull()
    sent[2].respond(full())
    expect((await screen.findByRole('alert')).textContent).toBe(
      texts.errors.VOCABULARY_LIMIT_REACHED,
    )
  },
)

test.each([
  { ui: 'en', texts: en },
  { ui: 'ru', texts: ru },
])(
  '[web-item-wordlist/R3-S5] A course where the words cannot be added says so: $ui',
  async ({ ui, texts }) => {
    await i18next.changeLanguage(ui)
    const sent = holdAdds()
    render(<List id="w1" words={['apple', 'dog']} />)
    const name = texts.items.wordlist.view.addName.replace('{{word}}', 'apple')

    press(button(name))
    sent[0].respond(refusal(409, 'TRANSLATION_NOT_APPLICABLE'))
    expect((await screen.findByRole('alert')).textContent).toBe(
      texts.items.wordlist.view.notApplicable,
    )
    expect(list().queryByText(texts.items.wordlist.view.added)).toBeNull()
    await waitForFocus(button(name))
    for (const node of list().getAllByRole<HTMLButtonElement>('button')) {
      expect(node.disabled).toBe(false)
    }
    expect(list().getAllByRole('button')).toHaveLength(3)
  },
)

const retry = () => button(en.ui.tryAgain)
const failedAlert = () =>
  expect(screen.getByRole('alert').textContent).toBe(
    en.items.wordlist.view.failed,
  )

// A list whose first press has failed with `failure`; "Try again" has the focus.
async function failed(
  failure: Response | Error,
  pressed: () => HTMLElement = () => add('apple'),
) {
  const sent = holdAdds()
  render(<List id="w1" words={['apple', 'dog']} />)
  press(pressed())
  sent[0].respond(failure)
  await screen.findByRole('alert')
  await waitForFocus(retry())
  return sent
}

test.each([
  { name: 'a network error', failure: () => new TypeError('offline') },
  { name: 'a 500', failure: () => json({}, 500) },
  { name: 'a 200 without the lists', failure: () => json({}) },
])(
  '[web-item-wordlist/R3-S6] "Try again" after $name sends the same body and marks the row',
  async ({ failure }) => {
    const sent = await failed(failure())
    failedAlert()
    expect(badges()).toHaveLength(0)
    expect([add('apple').disabled, add('dog').disabled]).toEqual([false, false])
    expect(retry().className).toMatch(/secondary/)

    press(retry())
    failedAlert()
    expect(retry().getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(retry())
    expect(add('apple').disabled).toBe(true)
    expect(addAll().disabled).toBe(true)
    expect(list().queryByText(en.items.wordlist.view.adding)).toBeNull()
    fireEvent.click(retry())
    expect(sent).toHaveLength(2)
    expect(sent[1].body).toEqual({ words: ['apple'] })

    sent[1].respond(answer(['apple']))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    await waitForFocus(badges()[0].parentElement!)
  },
)

test('[web-item-wordlist/R3-S6] A retried "Add all" gives focus back to "Add all"', async () => {
  const sent = await failed(json({}, 500), () => addAll())
  press(retry())
  sent[1].respond(answer(['apple', 'dog']))
  await waitFor(() => expect(badges()).toHaveLength(2))
  expect(sent[1].body).toEqual({ all: true })
  await waitForFocus(addAll())
})

test('[web-item-wordlist/R3-S6] A retry that fails again keeps the alert, a refused one replaces it', async () => {
  const sent = await failed(json({}, 500))
  press(retry())
  sent[1].respond(json({}, 500))
  await waitFor(() => expect(retry().getAttribute('aria-disabled')).toBeNull())
  failedAlert()
  expect(document.activeElement).toBe(retry())

  press(retry())
  sent[2].respond(full())
  await waitFor(() =>
    expect(screen.getByRole('alert').textContent).toBe(
      en.errors.VOCABULARY_LIMIT_REACHED,
    ),
  )
  expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
  await waitForFocus(add('apple'))
})

test.each([
  { ui: 'en', texts: en, status: 400, code: 'VALIDATION_FAILED' },
  { ui: 'ru', texts: ru, status: 404, code: 'NOT_FOUND' },
])(
  '[web-item-wordlist/R3-S7] A list that changed or is gone offers "Reload": $status',
  async ({ ui, texts, status: code, code: problem }) => {
    await i18next.changeLanguage(ui)
    const backend = page()
    openPage()
    await reading()
    const name = texts.items.wordlist.view.addName.replace('{{word}}', 'apple')
    press(screen.getByRole('button', { name }))
    await waitFor(() => expect(backend.respond).toHaveLength(1))
    backend.respond[0](refusal(code, problem))

    expect((await screen.findByRole('alert')).textContent).toBe(
      texts.items.wordlist.view.changed,
    )
    const reload = screen.getByRole('button', {
      name: texts.studentLesson.reload,
    })
    await waitForFocus(reload)
    expect(screen.queryByText(texts.items.wordlist.view.added)).toBeNull()

    backend.lists = [['dog', 'house']]
    fireEvent.click(reload)
    expect(await screen.findByText('house')).toBeTruthy()
    expect(backend.lessonReads).toBe(2)
    expect(screen.queryByText('apple')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  },
)

test('[web-item-wordlist/R3-S7] The add buttons are held while "Reload" runs', async () => {
  let finish = () => {}
  reloadSpy.mockImplementationOnce(
    () => new Promise<void>((resolve) => (finish = resolve)),
  )
  const sent = holdAdds()
  render(<List id="w1" words={['apple', 'dog']} />)
  press(add('apple'))
  sent[0].respond(refusal(404, 'NOT_FOUND'))
  await screen.findByRole('alert')
  const reload = button(en.studentLesson.reload)
  await waitForFocus(reload)

  fireEvent.click(reload)
  const adds = () => [add('apple'), add('dog'), addAll()]
  expect(adds().map((node) => node.disabled)).toEqual([true, true, true])
  for (const node of adds()) fireEvent.click(node)
  expect(sent).toHaveLength(1)
  expect(document.activeElement).toBe(reload)

  finish()
  await waitFor(() =>
    expect(adds().map((node) => node.disabled)).toEqual([false, false, false]),
  )
})

test('[web-item-wordlist/R3-S7] "Reload" of a lesson that was closed shows the not-available state', async () => {
  const backend = page()
  openPage()
  await reading()
  press(screen.getByRole('button', { name: 'Add: apple' }))
  await waitFor(() => expect(backend.respond).toHaveLength(1))
  backend.respond[0](refusal(404, 'NOT_FOUND'))
  const reload = await screen.findByRole('button', {
    name: en.studentLesson.reload,
  })

  backend.closed = true
  fireEvent.click(reload)
  expect(await screen.findByText(en.studentLesson.notFound)).toBeTruthy()
  expect(screen.queryByText('apple')).toBeNull()
})

// The student's page with "apple" of the first list marked.
async function markedPage(lists?: string[][]) {
  const backend = page(lists)
  const view = openPage()
  await reading()
  press(screen.getByRole('button', { name: 'Add: apple' }))
  await waitFor(() => expect(backend.respond).toHaveLength(1))
  backend.respond[0](answer(['apple']))
  await screen.findByText(en.items.wordlist.view.added)
  return { backend, view }
}

const expectFresh = () => {
  expect(screen.queryByText(en.items.wordlist.view.added)).toBeNull()
  expect(screen.queryByText(/^Added:/)).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
}

test('[web-item-wordlist/R3-S8] Nothing is kept after leaving, and a word already there is reported', async () => {
  const { backend, view } = await markedPage()
  view.unmount()

  openPage()
  await reading()
  expectFresh()
  expect(backend.adds).toHaveLength(1)

  press(screen.getByRole('button', { name: 'Add: apple' }))
  await waitFor(() => expect(backend.respond).toHaveLength(2))
  backend.respond[1](answer([], ['apple']))
  expect(await screen.findByText('Already in your dictionary: 1.')).toBeTruthy()
})

test('[web-item-wordlist/R3-S8] An answer after the lesson was loaded again changes nothing', async () => {
  const { backend } = await markedPage([
    ['apple', 'dog'],
    ['cat', 'cow'],
  ])
  press(screen.getByRole('button', { name: 'Add: dog' }))
  press(screen.getByRole('button', { name: 'Add: cat' }))
  await waitFor(() => expect(backend.respond).toHaveLength(3))
  backend.respond[2](refusal(404, 'NOT_FOUND'))
  fireEvent.click(
    await screen.findByRole('button', { name: en.studentLesson.reload }),
  )
  await waitFor(() => expectFresh())
  await reading()
  const focused = document.activeElement

  backend.respond[1](answer(['dog']))
  await new Promise((resolve) => setTimeout(resolve, 20))
  expectFresh()
  expect(document.activeElement).toBe(focused)
  expect(backend.adds).toHaveLength(3)
})

test('[web-item-wordlist/R3-S10] A word the answer does not name keeps its "Add"', async () => {
  const sent = holdAdds()
  render(<List id="w1" words={['aple', 'dog']} />)
  press(addAll())
  sent[0].respond(answer(['apple', 'dog']))

  await waitFor(() => expect(status()).toBe('Added: 2.'))
  expect(badges()).toHaveLength(1)
  expect(unmarked()).toEqual(['aple'])
  expect(addAll().getAttribute('aria-disabled')).toBeNull()
  await waitForFocus(addAll())
})

test('[web-item-wordlist/R3-S10] Words are matched with their case', async () => {
  const sent = holdAdds()
  render(<List id="w1" words={['House', 'house']} />)
  press(add('House'))
  sent[0].respond(answer(['House']))

  await waitFor(() => expect(badges()).toHaveLength(1))
  expect(unmarked()).toEqual(['house'])
  expect(badgeOf('House')).toBeTruthy()
})

test('[web-item-wordlist/R3-S10] "Ёлка" and "елка" are two words, both marked when both are named', async () => {
  const sent = holdAdds()
  render(<List id="w1" words={['Ёлка', 'елка']} />)
  press(add('Ёлка'))
  sent[0].respond(answer(['Ёлка']))
  await waitFor(() => expect(badges()).toHaveLength(1))
  expect(unmarked()).toEqual(['елка'])

  press(addAll())
  sent[1].respond(answer([], ['елка']))
  await waitFor(() => expect(badges()).toHaveLength(2))
})

test.each([
  { name: '"ё" and "е"', words: ['ёлка', 'елка'] },
  { name: 'an outer space', words: ['go', 'go '] },
])(
  '[web-item-wordlist/R3-S10] Words that differ only by $name are two words',
  async ({ words }) => {
    const sent = holdAdds()
    render(<List id="w1" words={words} />)
    press(addAll())
    sent[0].respond(answer([words[0]]))

    await waitFor(() => expect(badges()).toHaveLength(1))
    expect(unmarked()).toEqual([words[1]])
  },
)
