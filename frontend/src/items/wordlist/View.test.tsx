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
import { wordlistEntry } from './entry'

// A word list as the student and the teacher see it (web-item-wordlist R2), with the
// application's registry and the backend answered by `fetch` stubs.

const fetchMock = vi.fn()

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
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const word = (text: string, translation: string) => ({
  word: text,
  translation,
})
const list = (words = [word('apple', 'яблоко'), word('dog', 'собака')]) => ({
  translationLanguage: 'ru',
  words,
})
const markup = list([word('**bold** <b>x</b>', '$x^2$ [link](https://e.com)')])

const course = {
  id: 'c1',
  title: 'English B1',
  instructionLanguage: 'en',
  targetLanguage: 'en',
}
const lesson = { id: 'l1', title: 'Greetings', position: 1 }
const part = { id: 'p1', title: 'Vocabulary', position: 1 }

// Both roles' requests for one lesson that holds one word list.
function backend(payload: unknown, role: 'STUDENT' | 'TEACHER') {
  const item = {
    id: 'w1',
    type: 'wordlist',
    title: null,
    position: 1,
    version: 1,
    createdAt: '',
    updatedAt: '',
  }
  const routes: Record<string, unknown> = {
    me: {
      id: '1',
      name: 'Anna Smith',
      email: 'anna@example.com',
      role,
      timeZone: 'UTC',
      nativeLanguage: 'ru',
    },
    languages: [
      { code: 'en', content: true },
      { code: 'ru', content: true },
    ],
    'student/courses': [course],
    'student/courses/c1/lessons/l1': {
      ...lesson,
      parts: [{ ...part, items: [{ ...item, content: payload }] }],
    },
    'student/courses/c1/lessons/l1/answers': [],
    'teacher/courses/c1': course,
    'teacher/courses/c1/lessons': [lesson],
    'teacher/courses/c1/lessons/l1/parts': [part],
    'teacher/courses/c1/lessons/l1/parts/p1/items': [{ ...item, payload }],
  }
  fetchMock.mockImplementation((url: string) => {
    const body = routes[String(url).replace('/api/', '').split('?')[0]]
    return Promise.resolve(
      new Response(JSON.stringify(body ?? {}), {
        status: body === undefined ? 404 : 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
  })
}

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )

const STUDENT = '/student/courses/c1/lessons/l1'
const PREVIEW = '/teacher/courses/c1/lessons/l1/preview'
const EDITOR = '/teacher/courses/c1/lessons/l1?item=w1'

const wordList = async () =>
  (await screen.findByText('Translation: Russian')).closest('div')!
    .parentElement!

// The rows of the list as [word, lang, translation, lang].
const rows = (view: HTMLElement) =>
  within(view)
    .getAllByRole('listitem')
    .map((row) =>
      [...row.querySelectorAll('span[lang]')].flatMap((span) => [
        span.textContent,
        span.getAttribute('lang'),
      ]),
    )
const bothRows = [
  ['apple', 'en', 'яблоко', 'ru'],
  ['dog', 'en', 'собака', 'ru'],
]

// How students see it, once the editor of the saved item is up.
async function box() {
  const heading = await screen.findByRole('heading', {
    name: en.items.editor.preview.heading,
  })
  return heading.parentElement!.nextElementSibling as HTMLElement
}

test.each([
  { ui: 'en', texts: en, line: 'Translation: Russian' },
  { ui: 'ru', texts: ru, line: 'Перевод: Русский' },
])(
  '[web-item-wordlist/R2-S1] The student sees the words in stored order with the translation language and the add buttons: $ui',
  async ({ ui, texts, line }) => {
    await i18next.changeLanguage(ui)
    backend(list(), 'STUDENT')
    open(STUDENT)
    const view = (await screen.findByText(line)).closest('div')!.parentElement!

    expect(rows(view)).toEqual(bothRows)
    expect(within(view).getAllByRole('list')).toHaveLength(1)

    const copy = texts.items.wordlist.view
    const buttons = within(view).getAllByRole('button')
    expect(buttons.map((button) => button.textContent)).toEqual([
      copy.addAll,
      copy.add,
      copy.add,
    ])
    for (const name of ['apple', 'dog']) {
      expect(
        within(view).getByRole('button', {
          name: copy.addName.replace('{{word}}', name),
        }),
      ).toBeTruthy()
    }
    expect(buttons[0].className).toMatch(/secondary/)
    for (const button of buttons) {
      expect(button.className).not.toMatch(/primary/)
    }
    const sent = fetchMock.mock.calls as [string, RequestInit | undefined][]
    expect(
      sent.filter(([, init]) => init?.method && init.method !== 'GET'),
    ).toEqual([])
  },
)

test('[web-item-wordlist/R2-S2] The preview page and "How students see it" show the list with no button', async () => {
  backend(list(), 'TEACHER')
  const page = open(PREVIEW)
  let view = await wordList()
  expect(rows(view)).toEqual(bothRows)
  expect(within(view).queryAllByRole('button')).toEqual([])
  expect(screen.queryByRole('button', { name: /^Add/ })).toBeNull()
  page.unmount()

  open(EDITOR)
  const shown = await box()
  view = await wordList()
  expect(shown.contains(view)).toBe(true)
  expect(rows(view)).toEqual(bothRows)
  expect(within(shown).queryAllByRole('button')).toEqual([])
  const sent = fetchMock.mock.calls.map(([url]) => String(url))
  expect(sent.filter((url) => url.includes('vocabulary'))).toEqual([])
})

test('[web-item-wordlist/R2-S3] "How students see it" shows the empty line, then the complete rows only', async () => {
  backend(list(), 'TEACHER')
  open(EDITOR)
  const shown = await box()
  await wordList()
  const inputs = () => screen.getAllByRole('textbox', { name: /(Word|Trans)/ })
  for (const input of inputs()) {
    fireEvent.change(input, { target: { value: '' } })
  }
  await waitFor(() =>
    expect(shown.textContent).toBe(en.items.editor.preview.empty),
  )
  fireEvent.change(screen.getByRole('textbox', { name: 'Word 2' }), {
    target: { value: 'cat' },
  })
  fireEvent.change(screen.getByRole('textbox', { name: 'Translation 2' }), {
    target: { value: 'кот' },
  })
  fireEvent.change(screen.getByRole('textbox', { name: 'Word 1' }), {
    target: { value: 'half' },
  })
  await waitFor(() => expect(shown.textContent).toContain('cat'))
  expect(within(shown).getByText('Translation: Russian')).toBeTruthy()
  expect(rows(shown)).toEqual([['cat', 'en', 'кот', 'ru']])
  expect(shown.textContent).not.toContain('half')
})

test('[web-item-wordlist/R2-S3] A list with no language chosen shows its complete row and no translation line', () => {
  const content = wordlistEntry.project({
    translationLanguage: '',
    words: [word('apple', 'яблоко'), word('dog', '')],
  })
  const View = wordlistEntry.View
  const { container } = render(<View content={content} lang="en" />)
  expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual(
    ['appleяблоко'],
  )
  expect(container.textContent).not.toContain('Translation:')
})

test('[web-item-wordlist/R2-S3] A draft keeps the line "Appears here after you save the item." and no box', async () => {
  backend(list(), 'TEACHER')
  open('/teacher/courses/c1/lessons/l1')
  fireEvent.click(await screen.findByRole('button', { name: en.items.add }))
  fireEvent.click(
    within(screen.getByRole('list', { name: en.items.picker.label })).getByRole(
      'button',
      { name: /Word list/ },
    ),
  )
  const line = await screen.findByText(en.items.draft.preview)
  expect(
    line.parentElement!.querySelector('[data-surface="sunken"]'),
  ).toBeNull()
  // what the View of a draft's empty rows would read
  expect(screen.queryByText(en.items.editor.preview.empty)).toBeNull()
})

// Both values character for character, and nothing made from them.
function expectPlain(scope: HTMLElement) {
  const [first] = markup.words
  expect(within(scope).getByText(first.word)).toBeTruthy()
  expect(within(scope).getByText(first.translation)).toBeTruthy()
  expect(scope.querySelector('b, strong, a, .katex, math')).toBeNull()
}

test('[web-item-wordlist/R2-S5] The student row shows both values as typed and names its button with the word', async () => {
  backend(markup, 'STUDENT')
  open(STUDENT)
  expectPlain(await wordList())
  expect(
    screen.getByRole('button', { name: 'Add: **bold** <b>x</b>' }),
  ).toBeTruthy()
})

test('[web-item-wordlist/R2-S5] The preview page shows both values as typed', async () => {
  backend(markup, 'TEACHER')
  open(PREVIEW)
  expectPlain(await wordList())
})

test('[web-item-wordlist/R2-S5] "How students see it" and the outline row show both values as typed', async () => {
  backend(markup, 'TEACHER')
  open(EDITOR)
  const shown = await box()
  await wordList()
  expectPlain(shown)
  const row = within(
    screen.getByRole('list', { name: 'Items in “Vocabulary”' }),
  ).getByRole('button')
  expect(row.getAttribute('aria-label') ?? row.textContent).toBe(
    'Vocab, **bold** <b>x</b> - $x^2$ [link](https://e.com)',
  )
})

test.each([
  { run: "the student's page", path: STUDENT, role: 'STUDENT' as const },
  { run: 'the preview page', path: PREVIEW, role: 'TEACHER' as const },
])(
  '[web-item-wordlist/R2-S6] A translation of a word list keeps its look on $run',
  async ({ path, role }) => {
    backend(list([word('apple', 'яблоко\nплод')]), role)
    open(path)
    const view = await wordList()
    const translation = within(view).getByRole('listitem').children[1]
    expect(translation.textContent).toBe('яблоко\nплод')
    expect(translation.hasAttribute('data-lines')).toBe(false)
    expect(within(view).getByText('Translation: Russian')).toBeTruthy()
  },
)
