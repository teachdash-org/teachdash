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
import { App } from '../App'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { waitForFocus } from '../test-focus'
import { setWide } from '../test-viewport'

// The dictionary page of a student who has terms.

// jsdom has no layout: the menu's placement would find its opener off screen.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  await setUiLanguage('en')
})

type Entry = Record<string, unknown>
type Answer = Response | Promise<Response>

const PHYSICS = { id: 'c1', title: 'Physics' }
const PHYSICS_TOO = { id: 'c2', title: 'Physics' }
const ATOMS = { id: 'l1', title: 'Atoms' }
const FOOD = { id: 'l2', title: 'Food' }

const course = (id: string, targetLanguage: string | null) => ({
  id,
  title: id === 'c3' ? 'English B1' : 'Physics',
  instructionLanguage: 'ru',
  targetLanguage,
})
const TERM_COURSE = course('c1', null)
const TERM_COURSE_TOO = course('c2', null)
const WORD_COURSE = course('c3', 'en')

const word = (id: string, over: Entry = {}): Entry => ({
  id,
  kind: 'WORD',
  text: `word-${id}`,
  translation: `слово-${id}`,
  context: null,
  sourceLanguage: 'en',
  translationLanguage: 'ru',
  course: { id: 'c3', title: 'English B1' },
  lesson: null,
  addedBy: 'STUDENT',
  practice: null,
  ...over,
})
const term = (id: string, over: Entry = {}): Entry => ({
  ...word(id),
  kind: 'TERM',
  text: `term-${id}`,
  translation: `определение-${id}`,
  sourceLanguage: 'ru',
  translationLanguage: null,
  course: PHYSICS,
  ...over,
})

function held<T = Response>() {
  let release!: (value: T) => void
  const promise = new Promise<T>((resolve) => {
    release = resolve
  })
  return { promise, release }
}

const json = (body: unknown, status = 200) => Response.json(body, { status })
const page = (items: unknown[], total = items.length) => json({ items, total })
const failure = () => new Response('', { status: 500 })
const gone = () =>
  new Response(JSON.stringify({ status: 404, code: 'NOT_FOUND' }), {
    status: 404,
    headers: { 'Content-Type': 'application/problem+json' },
  })

type Backend = {
  courses?: () => Answer
  list: (params: URLSearchParams) => Answer
  // The `kind=WORD` read; fails the test by default.
  words?: () => Answer
  write?: (method: string, path: string) => Answer
}

function backend({
  courses = () => json([WORD_COURSE]),
  list,
  words = () => failure(),
  write = () => new Response(null, { status: 204 }),
}: Backend) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const [path, query = ''] = url.replace('/api/', '').split('?')
    const method = init?.method ?? 'GET'
    if (path === 'me') {
      return Promise.resolve(
        json({
          id: '1',
          name: 'Sam Student',
          email: 's@example.com',
          role: 'STUDENT',
          timeZone: 'UTC',
          nativeLanguage: 'ru',
        }),
      )
    }
    if (path === 'languages') {
      return Promise.resolve(json([{ code: 'en', content: false }]))
    }
    if (path === 'student/courses') return Promise.resolve(courses())
    if (method !== 'GET') return Promise.resolve(write(method, path))
    if (path === 'student/vocabulary') {
      const params = new URLSearchParams(query)
      return Promise.resolve(
        params.get('kind') === 'WORD' ? words() : list(params),
      )
    }
    return Promise.resolve(new Response(null, { status: 404 }))
  })
}

// Filters by `q` and cuts pages, as the backend does.
const searchable = (all: Entry[]) => (params: URLSearchParams) => {
  const q = (params.get('q') ?? '').toLowerCase()
  const found = all.filter((item) => String(item.text).includes(q))
  const size = Number(params.get('size'))
  const start = Number(params.get('page')) * size
  return page(found.slice(start, start + size), found.length)
}

const urls = () =>
  fetchMock.mock.calls
    .map((call) => String(call[0]))
    .filter((url) => url !== '')
const listUrls = () =>
  fetchMock.mock.calls
    .filter(
      (call) =>
        !(call[1] as RequestInit | undefined)?.method ||
        (call[1] as RequestInit).method === 'GET',
    )
    .map((call) => String(call[0]))
    .filter((url) => url.startsWith('/api/student/vocabulary?'))
const wordReads = () => urls().filter((url) => url.includes('kind=WORD'))

function open(path = '/student/vocabulary') {
  setWide(true)
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

// Lets an answer, also a late one, and what follows it run to their end.
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 200))
  })

const main = () => screen.getByRole('main')
const h2s = () =>
  screen
    .queryAllByRole('heading', { level: 2 })
    .map((heading) => heading.textContent)
const courseLines = () =>
  screen
    .queryAllByRole('heading', { level: 2 })
    .map((heading) => heading.nextElementSibling?.textContent ?? null)
const rowsOf = (table: HTMLElement) =>
  within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => row.querySelector('[lang]')!.textContent)
const tableRows = () => screen.queryAllByRole('table').map(rowsOf)
const columnHeads = () =>
  screen
    .queryAllByRole('table')
    .map((table) => within(table).getAllByRole('columnheader')[0].textContent)
const button = (name: string) =>
  within(main()).getByRole<HTMLButtonElement>('button', { name })
const edit = (text: string) => button(`${en.vocabulary.edit.action}: ${text}`)
const remove = (text: string) =>
  button(`${en.vocabulary.delete.action}: ${text}`)
const dialog = () => within(screen.getByRole('dialog'))
const practiseLink = (copy = en) =>
  within(main()).queryByRole('link', { name: copy.vocabulary.practice.action })
const practiseButton = (copy = en) =>
  within(main()).queryByRole<HTMLButtonElement>('button', {
    name: copy.vocabulary.practice.action,
  })
const searchBox = (copy = en) =>
  screen.getByRole<HTMLInputElement>('searchbox', {
    name: copy.vocabulary.search.label,
  })
async function search(text: string, copy = en) {
  fireEvent.change(searchBox(copy), { target: { value: text } })
  await act(async () => {
    fireEvent.submit(searchBox(copy).closest('form')!)
  })
}
const announced = () =>
  within(main())
    .getAllByRole('status')
    .map((region) => region.textContent)
    .join('')
// A no-break space reads as a space.
const plain = (text: string) => text.replaceAll('\u00a0', ' ')

async function confirmDelete(
  text: string,
  confirm = en.vocabulary.delete.confirm,
) {
  fireEvent.click(remove(text))
  await act(async () => {
    fireEvent.click(dialog().getByRole('button', { name: confirm }))
  })
  await settle()
}

test('[web-vocabulary/R12-S1] A student of words only sees no change', async () => {
  // given courses with targets "en" and "ru", and words with and without a lesson
  let words = [
    word('1', { lesson: FOOD }),
    word('2', { lesson: null }),
    word('3', { lesson: null }),
  ]
  backend({
    courses: () => json([WORD_COURSE, course('c4', 'ru')]),
    list: (params) => searchable(words)(params),
    write: (method, path) => {
      if (method === 'DELETE') {
        words = words.filter((item) => !path.endsWith(`/${item.id}`))
        return new Response(null, { status: 204 })
      }
      return method === 'PATCH' ? json(words[0]) : json({}, 201)
    },
  })

  // when a search of no match is in the URL
  open('/student/vocabulary?q=zzz')

  // then the word texts
  expect(await screen.findByText('No words match “zzz”.')).toBeTruthy()
  await search('word-1')
  await waitFor(() => expect(plain(announced())).toContain('1 word found'))
  await search('zzz')
  await waitFor(() =>
    expect(announced()).toContain(en.vocabulary.search.noMatchStatus),
  )
  await search('')
  await screen.findByText('word-2')
  expect(h2s()).toEqual(['Food', en.vocabulary.group.other])
  expect(columnHeads()).toEqual(['Word', 'Word'])

  // and add, edit and delete
  fireEvent.click(button(en.vocabulary.add.action))
  expect(
    screen.getByRole('dialog', { name: en.vocabulary.add.title }),
  ).toBeTruthy()
  expect(dialog().getByLabelText(en.vocabulary.form.word)).toBeTruthy()
  expect(dialog().getByLabelText(en.vocabulary.form.translation)).toBeTruthy()
  await act(async () => {
    fireEvent.click(
      dialog().getByRole('button', { name: en.vocabulary.add.submit }),
    )
  })
  await settle()
  fireEvent.click(edit('word-1'))
  await act(async () => {
    fireEvent.click(
      dialog().getByRole('button', { name: en.vocabulary.edit.submit }),
    )
  })
  await settle()
  await confirmDelete('word-2')
  await waitForFocus(() => edit('word-3'))
  await settle()

  // every list read carries kind=ALL, and no words read is sent
  expect(listUrls().length).toBeGreaterThan(5)
  for (const url of listUrls()) {
    expect(url).toContain('kind=ALL&page=0&size=20')
  }
  expect(wordReads()).toEqual([])
  expect(practiseLink()).not.toBeNull()
})

const MIXED = [
  word('a1', { lesson: ATOMS, course: PHYSICS }),
  term('a2', { lesson: ATOMS }),
  word('f1', { lesson: FOOD }),
  word('w1'),
  term('t1'),
  term('u1', { course: PHYSICS_TOO }),
  term('n1', { course: null }),
  word('w2'),
  term('t2'),
  term('u2', { course: PHYSICS_TOO }),
  term('n2', { course: null }),
]

test('[web-vocabulary/R12-S2] Terms stand under their course and every row is shown once', async () => {
  for (const [language, copy] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    // given
    await setUiLanguage(language)
    backend({
      courses: () => json([WORD_COURSE, TERM_COURSE, TERM_COURSE_TOO]),
      list: searchable(MIXED),
      words: () => page([], 2),
    })

    // when
    const view = open()
    await screen.findByText('word-w1')

    // then
    expect(h2s()).toEqual([
      'Atoms',
      'Food',
      copy.vocabulary.group.other,
      'Physics',
      'Physics',
      copy.vocabulary.group.otherTerms,
    ])
    expect(courseLines()).toEqual([
      'Physics',
      'English B1',
      null,
      null,
      null,
      null,
    ])
    expect(tableRows()).toEqual([
      ['word-a1', 'term-a2'],
      ['word-f1'],
      ['word-w1', 'word-w2'],
      ['term-t1', 'term-t2'],
      ['term-u1', 'term-u2'],
      ['term-n1', 'term-n2'],
    ])
    expect(columnHeads()).toEqual([
      copy.vocabulary.columns.wordOrTerm,
      copy.vocabulary.columns.word,
      copy.vocabulary.columns.word,
      copy.vocabulary.columns.term,
      copy.vocabulary.columns.term,
      copy.vocabulary.columns.term,
    ])
    view.unmount()
  }
})

test('[web-vocabulary/R12-S3] Grouping and paging lose no entry and repeat none', async () => {
  // given 45 entries of two courses and of none, alternating, some in lessons
  const courses = [PHYSICS, PHYSICS_TOO, null]
  const all = Array.from({ length: 45 }, (_, index) => {
    const id = String(index + 1).padStart(2, '0')
    const over = {
      course: courses[index % 3],
      lesson: index % 10 < 2 ? ATOMS : null,
    }
    return index % 2 ? term(id, over) : word(id, over)
  })
  // the backend keeps the entries of a lesson together
  backend({
    courses: () => json([TERM_COURSE]),
    list: searchable(all),
    words: () => page([], 2),
  })
  open()
  const names: string[] = []

  for (const number of [1, 2, 3]) {
    // when the page is opened
    if (number > 1) {
      await act(async () => {
        fireEvent.click(
          screen.getAllByRole('button', {
            name: en.adminTeachers.pager.next,
          })[0],
        )
      })
    }
    const first = String((number - 1) * 20 + 1).padStart(2, '0')
    await screen.findByText(new RegExp(`^(word|term)-${first}$`))

    // then a course's heading stands on each page that has its terms
    expect(h2s()).toContain('Physics')
    expect(main().textContent).not.toMatch(/continued/i)
    names.push(...tableRows().flat().map(String))
  }
  expect(names.sort()).toEqual(all.map((item) => String(item.text)).sort())

  // and a search shows its answer, grouped the same way
  await search('term-1')
  await screen.findByText('term-10')
  await waitFor(() =>
    expect(tableRows().flat().sort()).toEqual([
      'term-10',
      'term-12',
      'term-14',
      'term-16',
      'term-18',
    ]),
  )
  expect(h2s()).toContain('Physics')
})

test('[web-vocabulary/R12-S4] Delete in a gathered group moves the focus in the shown order', async () => {
  for (const [deleted, focused] of [
    ['term-1', 'term-2'],
    ['term-2', 'term-1'],
  ]) {
    // given a term, a lessonless word and a second term, the read after the delete held
    let reads = 0
    const after = held()
    backend({
      courses: () => json([TERM_COURSE, WORD_COURSE]),
      list: () =>
        reads++ === 0 ? page([term('1'), word('w'), term('2')]) : after.promise,
      words: () => page([], 1),
    })
    const view = open()
    await screen.findByText('term-1')

    // when
    await confirmDelete(deleted, en.vocabulary.delete.confirm)

    // then the next shown row, else the previous one
    await waitForFocus(() => edit(focused))
    expect(h2s()).toEqual([en.vocabulary.group.other, 'Physics'])
    expect(tableRows()).toEqual([['word-w'], [focused]])
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R12-S13] Page texts follow the courses and the terms', async () => {
  const runs = [
    {
      name: 'terms',
      courses: [TERM_COURSE],
      items: [],
      add: ['add', 'actionTerm'],
      empty: 'emptyTerms',
      entries: true,
    },
    {
      name: 'both',
      courses: [TERM_COURSE, WORD_COURSE],
      items: [],
      add: ['add', 'actionBoth'],
      empty: 'emptyBoth',
      entries: true,
    },
    {
      name: 'a term shown',
      courses: [WORD_COURSE],
      items: [term('1')],
      add: ['add', 'action'],
      empty: undefined,
      entries: true,
    },
    {
      name: 'words',
      courses: [WORD_COURSE],
      items: [],
      add: ['add', 'action'],
      empty: 'empty',
      entries: false,
    },
    {
      name: 'courses held',
      courses: undefined,
      items: [],
      add: ['add', 'action'],
      empty: 'empty',
      entries: false,
    },
    {
      name: 'courses failed',
      courses: null,
      items: [],
      add: ['add', 'action'],
      empty: 'empty',
      entries: false,
    },
    {
      name: 'a native target beside a term course',
      courses: [course('c5', 'ru'), TERM_COURSE],
      items: [],
      add: ['add', 'actionTerm'],
      empty: 'emptyTerms',
      entries: true,
    },
  ] as const
  const counts = {
    en: ['1 entry found', '3 entries found', '5 entries found'],
    ru: ['Найдена 1 запись', 'Найдено 3 записи', 'Найдено 5 записей'],
  }
  const wordCounts = {
    en: ['1 word found', '3 words found', '5 words found'],
    ru: ['Найдено 1 слово', 'Найдено 3 слова', 'Найдено 5 слов'],
  }
  for (const [language, copy] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    for (const run of runs) {
      // given
      await setUiLanguage(language)
      backend({
        courses: () =>
          run.courses === undefined
            ? held().promise
            : run.courses === null
              ? failure()
              : json(run.courses),
        list: (params) => {
          const q = params.get('q')
          if (!q) return page([...run.items])
          return q === 'zzz'
            ? page([])
            : page(
                Array.from({ length: Number(q) }, (_, n) => word(`${q}${n}`)),
              )
        },
        words: () => page([], 1),
      })

      // when
      const view = open()
      const add = copy.vocabulary.add[run.add[1]]
      await waitFor(() => expect(button(add), run.name).toBeTruthy())
      await settle()

      // then
      if (run.empty) {
        expect(
          screen.getByText(plain(copy.vocabulary[run.empty]), {
            normalizer: plain,
          }),
          run.name,
        ).toBeTruthy()
      }
      const expected = run.entries ? counts[language] : wordCounts[language]
      for (const [index, count] of [1, 3, 5].entries()) {
        await search(String(count), copy)
        await waitFor(() =>
          expect(plain(announced()), run.name).toContain(expected[index]),
        )
      }
      await search('zzz', copy)
      await waitFor(() =>
        expect(announced(), run.name).toContain(
          run.entries
            ? copy.vocabulary.search.nothing
            : copy.vocabulary.search.noMatchStatus,
        ),
      )
      expect(
        screen.getByText(
          run.entries
            ? copy.vocabulary.search.nothing
            : copy.vocabulary.search.noMatch.replace('{{query}}', 'zzz'),
          { selector: 'p:not([role] *)' },
        ),
        run.name,
      ).toBeTruthy()
      view.unmount()
      fetchMock.mockReset()
    }
  }
})

test('[web-vocabulary/R12-S14] Row texts follow the kind of the entry', async () => {
  for (const language of ['en', 'ru'] as const) {
    // given a teacher's term with an example, practice null, and a word
    await setUiLanguage(language)
    const copy = language === 'en' ? en : ru
    backend({
      courses: () => json([TERM_COURSE, WORD_COURSE]),
      list: () =>
        page([
          word('w'),
          term('1', { context: 'Пример', addedBy: 'TEACHER' }),
          term('2', { practice: { streak: 3, learned: true } }),
        ]),
    })

    // when
    const view = open()
    await screen.findByText('term-1')

    // then the term's row has its texts in the source language, and no language pair
    const row = screen.getByText('term-1').closest('tr')!
    for (const text of ['term-1', 'определение-1', 'Пример']) {
      expect(within(row).getByText(text).getAttribute('lang')).toBe('ru')
    }
    expect(row.textContent).toBe(
      `term-1${copy.vocabulary.fromTeacher}определение-1Пример${copy.vocabulary.edit.action}${copy.vocabulary.delete.action}`,
    )
    expect(
      within(screen.getByText('term-2').closest('tr')!).getByText(
        copy.vocabulary.learned,
      ),
    ).toBeTruthy()
    // and the word's row keeps its pair
    expect(screen.getByText('слово-w').getAttribute('lang')).toBe('ru')
    expect(screen.getByText('word-w').closest('tr')!.textContent).toContain(
      `${copy.languages.en} – ${copy.languages.ru}`,
    )
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R12-S16] A malformed kind is a load error', async () => {
  for (const [name, entry] of [
    ['no kind', term('1', { kind: undefined })],
    ['another kind', term('1', { kind: 'OTHER' })],
    ['a term with a language', term('1', { translationLanguage: 'ru' })],
    ['a word with none', word('1', { translationLanguage: null })],
  ] as const) {
    // given
    backend({ list: () => page([word('2'), entry]) })

    // when
    const view = open()

    // then
    expect(await screen.findByText(en.vocabulary.loadFailed), name).toBeTruthy()
    expect(screen.queryByRole('table'), name).toBeNull()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R12-S17] A student with terms and no word gets no Practise', async () => {
  for (const run of ['none', 'some', 'failed', 'word'] as const) {
    // given a list of terms, the words read held
    const read = held()
    backend({
      courses: () => json([TERM_COURSE]),
      list: () => page(run === 'word' ? [term('1'), word('w')] : [term('1')]),
      words: () => read.promise,
    })

    // when
    const view = open()
    await screen.findByText('term-1')
    await settle()

    if (run === 'word') {
      // then the link, with no such read
      expect(practiseLink()).not.toBeNull()
      expect(wordReads()).toEqual([])
    } else {
      // while the read is held the button stays as before the list answered
      expect(wordReads()).toEqual([
        '/api/student/vocabulary?kind=WORD&page=0&size=1',
      ])
      expect(practiseButton()?.disabled).toBe(true)
      expect(practiseButton()?.getAttribute('aria-describedby')).toBeNull()
      expect(practiseLink()).toBeNull()

      await act(async () => {
        read.release(
          run === 'failed' ? failure() : page([], run === 'none' ? 0 : 3),
        )
      })

      await settle()

      // then
      if (run === 'none') {
        expect(practiseButton()).toBeNull()
        expect(practiseLink()).toBeNull()
        expect(screen.queryByText(en.vocabulary.practice.hint)).toBeNull()
      } else {
        expect(practiseLink()).not.toBeNull()
        expect(practiseButton()).toBeNull()
      }
      expect(wordReads()).toHaveLength(1)
    }
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R12-S18] A delete or a 404 of a word asks again', async () => {
  for (const run of ['delete', 'gone on save', 'gone on delete'] as const) {
    // given a term and a word; after the write only the term is left
    let items = [term('1'), word('w')]
    const read = held()
    backend({
      courses: () => json([TERM_COURSE]),
      list: () => page(items),
      words: () => read.promise,
      write: () => {
        items = [term('1')]
        return run === 'delete' ? new Response(null, { status: 204 }) : gone()
      },
    })
    const view = open()
    await screen.findByText('word-w')
    expect(practiseLink()).not.toBeNull()
    expect(wordReads()).toEqual([])

    // when
    if (run === 'gone on save') {
      fireEvent.click(edit('word-w'))
      await act(async () => {
        fireEvent.click(
          dialog().getByRole('button', { name: en.vocabulary.edit.submit }),
        )
      })
    } else {
      await confirmDelete('word-w')
    }
    await settle()

    // then a new read, the link staying until it answers
    expect(wordReads(), run).toHaveLength(1)
    expect(practiseLink(), run).not.toBeNull()
    await act(async () => read.release(page([], 0)))
    await settle()
    expect(practiseLink(), run).toBeNull()
    expect(practiseButton(), run).toBeNull()
    view.unmount()
    fetchMock.mockReset()
  }
})

async function nextPage() {
  await act(async () => {
    fireEvent.click(
      screen.getAllByRole('button', { name: en.adminTeachers.pager.next })[0],
    )
  })
  await settle()
}

test('[web-vocabulary/R12-S18] A late answer of an older read changes nothing', async () => {
  for (const run of ['a word listed', 'a newer read'] as const) {
    // given two pages, the read of the first page held
    const older = held()
    let reads = 0
    backend({
      courses: () => json([TERM_COURSE]),
      list: (params) =>
        params.get('page') === '0'
          ? page([term('1')], 21)
          : page([run === 'a word listed' ? word('w') : term('2')], 21),
      words: () => (reads++ === 0 ? older.promise : page([], 3)),
    })
    const view = open()
    await screen.findByText('term-1')

    // when page 2 is answered, then the older read
    await nextPage()
    await screen.findByText(run === 'a word listed' ? 'word-w' : 'term-2')
    await settle()
    expect(practiseLink(), run).not.toBeNull()
    await act(async () => older.release(page([], 0)))
    await settle()

    // then
    expect(wordReads(), run).toHaveLength(run === 'a word listed' ? 1 : 2)
    expect(practiseLink(), run).not.toBeNull()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R12-S18] The focus of a link that goes moves to the search field', async () => {
  // given a search, so the link is shown while the read is held
  const read = held()
  backend({
    courses: () => json([TERM_COURSE]),
    list: () => page([term('a')]),
    words: () => read.promise,
  })
  open('/student/vocabulary?q=a')
  await screen.findByText('term-a')
  await settle()
  practiseLink()!.focus()
  expect(document.activeElement).toBe(practiseLink())

  // when
  await act(async () => read.release(page([], 0)))
  await settle()

  // then
  expect(practiseLink()).toBeNull()
  expect(document.activeElement).toBe(searchBox())
})

test('[web-vocabulary/R12-S18] An add and an import ask again when there was no word', async () => {
  for (const run of ['add', 'import'] as const) {
    // given terms only, and the read answered none
    let total = 0
    backend({
      courses: () => json([TERM_COURSE]),
      list: () => page([term('1')]),
      words: () => page([], total),
      write: (_method, path) => {
        total = 1
        return path.endsWith('/import')
          ? json({ added: [{}], skipped: [], rejected: [] })
          : json({}, 201)
      },
    })
    const view = open()
    await screen.findByText('term-1')
    await settle()
    expect(practiseLink()).toBeNull()
    expect(practiseButton()).toBeNull()
    expect(wordReads()).toHaveLength(1)

    // when
    if (run === 'add') {
      fireEvent.click(button(en.vocabulary.add.actionTerm))
      await act(async () => {
        fireEvent.click(
          dialog().getByRole('button', { name: en.vocabulary.add.submit }),
        )
      })
    } else {
      fireEvent.click(button(en.vocabulary.import.action))
      fireEvent.change(dialog().getByRole('textbox'), {
        target: { value: 'a - b' },
      })
      await act(async () => {
        fireEvent.click(
          dialog().getByRole('button', { name: en.vocabulary.import.action }),
        )
      })
    }
    await settle()

    // then
    await waitFor(() => expect(wordReads(), run).toHaveLength(2))
    await waitFor(() => expect(practiseLink(), run).not.toBeNull())
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R12-S19] Practise with an empty result', async () => {
  for (const run of [
    'no match with a term course',
    'no match after a term',
    'empty terms',
    'empty both',
    'courses late',
  ] as const) {
    // given
    const later = held()
    const courses = {
      'no match with a term course': [TERM_COURSE],
      'no match after a term': [WORD_COURSE],
      'empty terms': [TERM_COURSE],
      'empty both': [TERM_COURSE, WORD_COURSE],
      'courses late': [TERM_COURSE],
    }[run]
    let firstRead = run === 'no match after a term'
    backend({
      courses: () => (run === 'courses late' ? later.promise : json(courses)),
      list: (params) =>
        run === 'no match after a term' && !params.get('q')
          ? page([term('1')])
          : page([]),
      // The term's own read says nothing, so that the search has to ask.
      words: () => {
        if (firstRead) {
          firstRead = false
          return failure()
        }
        return page([], 0)
      },
    })
    const view = open(
      run === 'no match with a term course' || run === 'courses late'
        ? '/student/vocabulary?q=zzz'
        : '/student/vocabulary',
    )
    await settle()
    let before = 0
    if (run === 'no match after a term') {
      await screen.findByText('term-1')
      await settle()
      before = wordReads().length
      await search('zzz')
    }
    if (run === 'courses late') {
      // no read before the courses are known
      await screen.findByRole('button', {
        name: en.vocabulary.search.clear,
      })
      expect(wordReads()).toEqual([])
      expect(practiseLink()).not.toBeNull()
      await act(async () => later.release(json(courses)))
      await settle()
    }
    await settle()

    // then
    if (run === 'empty terms') {
      expect(practiseButton(), run).toBeNull()
      expect(practiseLink(), run).toBeNull()
      expect(screen.queryByText(en.vocabulary.practice.hint), run).toBeNull()
      expect(wordReads(), run).toEqual([])
    } else if (run === 'empty both') {
      expect(practiseButton()?.disabled, run).toBe(true)
      expect(screen.getByText(en.vocabulary.practice.hint), run).toBeTruthy()
      expect(wordReads(), run).toEqual([])
    } else {
      await waitFor(() => expect(practiseLink(), run).toBeNull())
      expect(practiseButton(), run).toBeNull()
      expect(wordReads().length - before, run).toBe(1)
    }
    view.unmount()
    fetchMock.mockReset()
  }
})
