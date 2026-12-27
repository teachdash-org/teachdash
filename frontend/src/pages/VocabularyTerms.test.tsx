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
  // a lesson's entries stand apart here, so its heading comes back in runs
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
    await confirmDelete(deleted, en.vocabulary.delete.confirmTerm)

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
    // and the delete dialog of each is of its kind
    for (const [text, texts] of [
      [
        'term-1',
        [
          copy.vocabulary.delete.bodyTerm,
          copy.vocabulary.delete.keepTerm,
          copy.vocabulary.delete.confirmTerm,
        ],
      ],
      [
        'word-w',
        [
          copy.vocabulary.delete.body,
          copy.vocabulary.delete.keep,
          copy.vocabulary.delete.confirm,
        ],
      ],
    ] as const) {
      fireEvent.click(button(`${copy.vocabulary.delete.action}: ${text}`))
      expect(
        screen.getByRole('dialog', {
          name: copy.vocabulary.delete.title.replace('{{word}}', text),
        }),
      ).toBeTruthy()
      expect(dialog().getByText(texts[0])).toBeTruthy()
      expect(dialog().getByRole('button', { name: texts[1] })).toBeTruthy()
      expect(dialog().getByRole('button', { name: texts[2] })).toBeTruthy()
      await act(async () => {
        fireEvent.click(dialog().getByRole('button', { name: texts[1] }))
      })
    }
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

test.each(
  (['delete', 'search cleared', 'read fails late'] as const).flatMap((run) => [
    { run, kinds: 'both', courses: [TERM_COURSE, WORD_COURSE] },
    { run, kinds: 'terms', courses: [TERM_COURSE] },
  ]),
)(
  '[web-vocabulary/R12-S19] A dictionary that gets empty, $run, courses of $kinds',
  async ({ run, kinds, courses }) => {
    // given one term, or none for the search, and no word; one read held till the end
    let items = run === 'search cleared' ? [] : [term('1')]
    const read = held()
    backend({
      courses: () => json(courses),
      list: () => page(items),
      words: () => (run === 'read fails late' ? read.promise : page([], 0)),
      write: () => {
        items = []
        return new Response(null, { status: 204 })
      },
    })
    open()
    if (items.length) await screen.findByText('term-1')
    await settle()

    // when the dictionary is found, or gets, empty
    if (run === 'search cleared') {
      await search('zzz')
      await settle()
      expect(practiseButton()).toBeNull()
      await act(async () => {
        fireEvent.click(button(en.vocabulary.search.clear))
      })
      await settle()
    } else {
      await confirmDelete('term-1', en.vocabulary.delete.confirmTerm)
    }
    if (run === 'read fails late') {
      expect(practiseLink()).toBeNull()
      await act(async () => read.release(failure()))
      await settle()
    }

    // then as for any empty dictionary
    expect(wordReads()).toHaveLength(1)
    expect(screen.queryByRole('table')).toBeNull()
    expect(practiseLink()).toBeNull()
    if (kinds === 'both') {
      expect(practiseButton()?.disabled).toBe(true)
      expect(screen.getByText(en.vocabulary.practice.hint)).toBeTruthy()
    } else {
      expect(practiseButton()).toBeNull()
      expect(screen.queryByText(en.vocabulary.practice.hint)).toBeNull()
    }
  },
)

// The writes sent, each with its body as sent.
const sent = () =>
  fetchMock.mock.calls.flatMap(([url, init]) => {
    const { method = 'GET', body } = (init ?? {}) as RequestInit
    return method === 'GET'
      ? []
      : [{ method, url: String(url), body: body as string | undefined }]
  })
const lastBody = () =>
  JSON.parse(sent().at(-1)!.body!) as Record<string, unknown>
const problem = (status: number, code: string, errors?: unknown) =>
  new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
const report = (added: number, rejected: unknown[] = []) =>
  json({ added: Array(added).fill({}), skipped: [], rejected })
const badLine = (line: number, field = 'line', code = 'INVALID_FORMAT') => ({
  line,
  field,
  code,
})
const field = <Element extends HTMLElement = HTMLInputElement>(label: string) =>
  dialog().getByLabelText<Element>(label)
const type = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } })
const choose = (value: string) =>
  fireEvent.change(field(en.vocabulary.form.course), { target: { value } })
const chosen = (copy = en) =>
  field<HTMLSelectElement>(copy.vocabulary.form.course).value
const titled = (name: string) => screen.queryByRole('dialog', { name })
async function press(name: string) {
  await act(async () => {
    fireEvent.click(dialog().getByRole('button', { name }))
  })
  await settle()
}
const openDialog = async (name: string) => {
  fireEvent.click(button(name))
  await settle()
}
// The tag and the `lang` of the three fields.
const shape = (labels: string[]) =>
  labels.map((label) => {
    const element = field(label)
    return [element.tagName, element.getAttribute('lang')]
  })
const fieldsOf = (copy: typeof en) => ({
  WORD: [
    copy.vocabulary.form.word,
    copy.vocabulary.form.translation,
    copy.vocabulary.form.context,
  ],
  TERM: [
    copy.vocabulary.form.term,
    copy.vocabulary.form.definition,
    copy.vocabulary.form.example,
  ],
  BOTH: [
    copy.vocabulary.form.wordOrTerm,
    copy.vocabulary.form.translationOrDefinition,
    copy.vocabulary.form.sentence,
  ],
})
const FIELDS = fieldsOf(en)
const said = () => plain(main().textContent)

test('[web-vocabulary/R12-S1] A word of a words-only student is added, edited and deleted as before', async () => {
  // given courses with targets only
  backend({
    courses: () => json([WORD_COURSE]),
    list: () => page([word('1')]),
    write: (method) =>
      method === 'PATCH'
        ? json(word('1'))
        : method === 'POST'
          ? json({}, 201)
          : new Response(null, { status: 204 }),
  })
  open()
  await screen.findByText('word-1')

  // when a word is added
  await openDialog(en.vocabulary.add.action)
  expect(shape(FIELDS.WORD)).toEqual([
    ['INPUT', 'en'],
    ['INPUT', 'ru'],
    ['TEXTAREA', 'en'],
  ])
  type(en.vocabulary.form.word, ' pear ')
  type(en.vocabulary.form.translation, 'груша')
  await press(en.vocabulary.add.submit)

  // then
  expect(sent().at(-1)).toEqual({
    method: 'POST',
    url: '/api/student/vocabulary',
    body: '{"courseId":"c3","text":" pear ","translation":"груша","context":""}',
  })
  expect(said()).toContain(en.vocabulary.added.replace('{{word}}', ' pear '))

  // and edited
  fireEvent.click(edit('word-1'))
  expect(titled(en.vocabulary.edit.title)).not.toBeNull()
  expect(field(en.vocabulary.form.translation).tagName).toBe('INPUT')
  await press(en.vocabulary.edit.submit)
  expect(sent().at(-1)).toMatchObject({ method: 'PATCH', body: '{}' })

  // and deleted
  fireEvent.click(remove('word-1'))
  expect(dialog().getByText(en.vocabulary.delete.body)).toBeTruthy()
  expect(
    dialog().getByRole('button', { name: en.vocabulary.delete.keep }),
  ).toBeTruthy()
  await press(en.vocabulary.delete.confirm)
  expect(sent().at(-1)).toMatchObject({ method: 'DELETE' })
})

// 500 characters: outer and double spaces, quotes, markup and a formula.
const DEFINITION =
  `  Сила  — это "мера" **взаимодействия** $x \\cdot x$ «тел»  `.padEnd(
    500,
    'я ',
  )

test('[web-vocabulary/R12-S5] A definition is shown, edited and saved unchanged', async () => {
  for (const run of ['untouched', 'a new term'] as const) {
    // given
    const item = term('1', { translation: DEFINITION })
    backend({
      courses: () => json([TERM_COURSE]),
      list: () => page([item]),
      words: () => page([], 0),
      write: () =>
        json({ ...item, text: 'as answered', translation: 'one line' }),
    })
    const view = open()
    await screen.findByText('term-1')
    expect(DEFINITION).toHaveLength(500)
    const row = screen.getByText('term-1').closest('tr')!
    expect(row.textContent).toContain(DEFINITION)

    // when
    fireEvent.click(edit('term-1'))
    expect(
      field<HTMLTextAreaElement>(en.vocabulary.form.definition).value,
    ).toBe(DEFINITION)
    if (run === 'a new term') type(en.vocabulary.form.term, '  новый  ')
    await press(en.vocabulary.edit.submit)

    // then
    expect(sent()[0].body, run).toBe(
      run === 'untouched' ? '{}' : '{"text":"  новый  "}',
    )
    const after = screen.getByText('as answered').closest('tr')!
    expect(after.textContent).toContain('one line')
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R12-S7] Editing a term never changes its kind or course', async () => {
  for (const [course, lesson] of [
    [PHYSICS, ATOMS],
    [null, null],
  ]) {
    // given
    const item = term('1', { course, lesson, context: 'пример' })
    backend({
      courses: () => json([TERM_COURSE]),
      list: () => page([item]),
      words: () => page([], 0),
      write: () => json(item),
    })
    const view = open()
    await screen.findByText('term-1')
    const headings = h2s()

    // when
    fireEvent.click(edit('term-1'))

    // then
    expect(titled(en.vocabulary.edit.titleTerm)).not.toBeNull()
    expect(dialog().queryByText('Course: Physics') !== null).toBe(!!course)
    expect(dialog().queryByText('Lesson: Atoms') !== null).toBe(!!lesson)
    expect(dialog().queryByText(/^Languages:/)).toBeNull()
    expect(shape(FIELDS.TERM)).toEqual([
      ['INPUT', 'ru'],
      ['TEXTAREA', 'ru'],
      ['TEXTAREA', 'ru'],
    ])
    expect(field(en.vocabulary.form.definition).getAttribute('rows')).toBe('3')
    await waitForFocus(() => field(en.vocabulary.form.term))

    // and only the changed texts are sent, exactly as typed
    const definition = '  a  b\n $x$  '
    const example = ' c  d\n $y$ '
    type(en.vocabulary.form.definition, definition)
    type(en.vocabulary.form.example, example)
    await press(en.vocabulary.edit.submit)
    expect(sent()[0].method).toBe('PATCH')
    expect(lastBody()).toEqual({ translation: definition, context: example })
    expect(h2s()).toEqual(headings)
    expect(said()).toContain('“term-1” saved.')
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R12-S8] Adding a term', async () => {
  // given the only course takes terms
  backend({
    courses: () => json([TERM_COURSE]),
    list: () => page([term('1')]),
    words: () => page([], 0),
    write: () => json({}, 201),
  })
  open()
  await screen.findByText('term-1')
  await settle()
  const reads = listUrls().length

  // when
  await openDialog(en.vocabulary.add.actionTerm)

  // then
  expect(titled(en.vocabulary.add.titleTerm)).not.toBeNull()
  expect(chosen()).toBe('c1')
  expect(shape(FIELDS.TERM)).toEqual([
    ['INPUT', 'ru'],
    ['TEXTAREA', 'ru'],
    ['TEXTAREA', 'ru'],
  ])
  expect(field(en.vocabulary.form.definition).getAttribute('rows')).toBe('3')
  type(en.vocabulary.form.term, ' Атом ')
  type(en.vocabulary.form.definition, 'частица\nвещества')
  type(en.vocabulary.form.example, ' пример ')
  await press(en.vocabulary.add.submit)
  expect(lastBody()).toEqual({
    courseId: 'c1',
    text: ' Атом ',
    translation: 'частица\nвещества',
    context: ' пример ',
  })
  expect(said()).toContain('“ Атом ” added. You can find it under “Physics”.')
  expect(listUrls().length).toBeGreaterThan(reads)
})

test('[web-vocabulary/R12-S9] With courses of both kinds the dialog follows the chosen course', async () => {
  for (const copy of [en, ru]) {
    // given
    await setUiLanguage(copy === en ? 'en' : 'ru')
    const fields = fieldsOf(copy)
    backend({
      courses: () => json([WORD_COURSE, TERM_COURSE, TERM_COURSE_TOO]),
      list: () => page([]),
      words: () => page([], 0),
      write: () => json({}, 201),
    })
    const view = open()
    await waitFor(() => button(copy.vocabulary.add.actionBoth))
    await settle()
    const pick = (value: string) =>
      fireEvent.change(field(copy.vocabulary.form.course), {
        target: { value },
      })
    const stays = () => {
      expect(titled(copy.vocabulary.add.titleBoth)).not.toBeNull()
      expect(
        screen.getAllByRole('button', {
          name: copy.vocabulary.add.actionBoth,
          hidden: true,
        }),
      ).toHaveLength(1)
    }

    // when none is chosen
    await openDialog(copy.vocabulary.add.actionBoth)

    // then
    stays()
    expect(chosen(copy)).toBe('')
    expect(shape(fields.BOTH)).toEqual([
      ['INPUT', null],
      ['INPUT', null],
      ['TEXTAREA', null],
    ])
    type(fields.BOTH[0], 'один')
    type(fields.BOTH[1], 'два')
    type(fields.BOTH[2], 'три')

    // when a term course is chosen and a line break is typed
    pick('c1')
    stays()
    expect(shape(fields.TERM)).toEqual([
      ['INPUT', 'ru'],
      ['TEXTAREA', 'ru'],
      ['TEXTAREA', 'ru'],
    ])
    expect(fields.TERM.map((label) => field(label).value)).toEqual([
      'один',
      'два',
      'три',
    ])
    type(fields.TERM[1], 'a\nb')

    // and then the word course
    pick('c3')

    // then
    stays()
    expect(shape(fields.WORD)).toEqual([
      ['INPUT', 'en'],
      ['INPUT', 'ru'],
      ['TEXTAREA', 'en'],
    ])
    expect(fields.WORD.map((label) => field(label).value)).toEqual([
      'один',
      'a b',
      'три',
    ])
    await press(copy.vocabulary.add.submit)
    expect(lastBody()).toEqual({
      courseId: 'c3',
      text: 'один',
      translation: 'a b',
      context: 'три',
    })
    view.unmount()
    fetchMock.mockReset()
  }
})

const importField = (name: string) =>
  dialog().getByRole<HTMLTextAreaElement>('textbox', { name })
// The hint under the text area, as read.
const hintOf = (name: string) =>
  plain(
    document.getElementById(
      importField(name).getAttribute('aria-describedby')!.split(' ')[0],
    )!.textContent,
  )
async function importLines(name: string, value: string, copy = en) {
  fireEvent.change(importField(name), { target: { value } })
  await press(copy.vocabulary.import.action)
}
const pageSaid = () =>
  within(main())
    .getAllByRole('status')
    .map((region) => plain(region.textContent))
    .join('|')

test('[web-vocabulary/R12-S10] Importing terms', async () => {
  // given the only course takes terms
  backend({
    courses: () => json([TERM_COURSE]),
    list: () => page([term('1')]),
    words: () => page([], 0),
    write: () => report(2),
  })
  const single = open()
  await screen.findByText('term-1')
  await settle()

  // when
  await openDialog(en.vocabulary.import.action)

  // then no pair line and no example
  expect(titled(en.vocabulary.import.titleTerm)).not.toBeNull()
  expect(chosen()).toBe('c1')
  expect(screen.getByRole('dialog').textContent).not.toContain('–')
  expect(hintOf(en.vocabulary.import.textTerm)).toBe(
    en.vocabulary.import.hintTerm,
  )
  expect(dialog().getByText(/^Lines: 0 of 300/)).toBeTruthy()
  const text = '  атом — частица  \n  ион — заряд  '
  await importLines(en.vocabulary.import.textTerm, text)
  expect(sent()[0]).toEqual({
    method: 'POST',
    url: '/api/student/vocabulary/import',
    body: JSON.stringify({ courseId: 'c1', text }),
  })
  expect(pageSaid()).toContain(
    '2 terms added. You can find the new terms under “Physics”.',
  )
  single.unmount()
  fetchMock.mockReset()

  // given courses of both kinds
  backend({
    courses: () => json([TERM_COURSE, WORD_COURSE]),
    list: () => page([]),
    words: () => page([], 0),
  })
  const both = open()
  await waitFor(() => button(en.vocabulary.add.actionBoth))
  await settle()

  // when none is chosen, then a course of each kind
  await openDialog(en.vocabulary.import.action)
  for (const [course, label, hint] of [
    ['', 'textBoth', 'hintBoth'],
    ['c1', 'textTerm', 'hintTerm'],
    ['c3', 'text', 'hint'],
  ] as const) {
    choose(course)
    expect(titled(en.vocabulary.import.titleBoth)).not.toBeNull()
    expect(hintOf(en.vocabulary.import[label]), label).toContain(
      plain(en.vocabulary.import[hint]),
    )
  }
  both.unmount()
  fetchMock.mockReset()

  // and in Russian the counts 1, 3 and 5
  await setUiLanguage('ru')
  for (const [added, message] of [
    [1, 'Добавлен 1 термин.'],
    [3, 'Добавлено 3 термина.'],
    [5, 'Добавлено 5 терминов.'],
  ] as const) {
    backend({
      courses: () => json([TERM_COURSE]),
      list: () => page([term('1')]),
      words: () => page([], 0),
      write: () => report(added),
    })
    const view = open()
    await screen.findByText('term-1')
    await openDialog(ru.vocabulary.import.action)
    await importLines(ru.vocabulary.import.textTerm, 'а — б', ru)
    expect(pageSaid()).toContain(`${message} Ищите в разделе «Physics».`)
    view.unmount()
    fetchMock.mockReset()
  }
})

// A backend whose courses read answers `before`, then `after`, and whose writes answer in
// turn.
function inTurn(
  before: unknown[],
  after: unknown[],
  ...writes: (() => Response)[]
) {
  let reads = 0
  let written = 0
  backend({
    courses: () => json(reads++ === 0 ? before : after),
    list: () => page([term('1')]),
    words: () => page([], 0),
    write: () => writes[Math.min(written++, writes.length - 1)](),
  })
}
const CHEMISTRY = { ...course('c2', null), title: 'Chemistry' }
const noCourse = () =>
  problem(400, 'VALIDATION_FAILED', [{ field: 'courseId', code: 'REQUIRED' }])
const requested = () =>
  sent().map(
    (write) => (JSON.parse(write.body!) as { courseId?: string }).courseId,
  )

async function openDialogOn(name: string) {
  const view = open()
  await screen.findByText('term-1')
  await settle()
  await openDialog(name)
  return view
}

test('[web-vocabulary/R12-S11] After a gone course nothing goes into another one unasked', async () => {
  for (const run of ['add', 'import'] as const) {
    // given a filled dialog with a term course, and a re-read that leaves one other
    inTurn([TERM_COURSE, CHEMISTRY], [CHEMISTRY], gone, noCourse, () =>
      run === 'add' ? json({}, 201) : report(1),
    )
    const view = await openDialogOn(
      run === 'add'
        ? en.vocabulary.add.actionTerm
        : en.vocabulary.import.action,
    )
    choose('c1')
    if (run === 'add') type(en.vocabulary.form.term, 'атом')
    else {
      fireEvent.change(importField(en.vocabulary.import.textTerm), {
        target: { value: 'а — б' },
      })
    }
    const submit =
      run === 'add' ? en.vocabulary.add.submit : en.vocabulary.import.action

    // when the course is gone, then another press
    await press(submit)
    expect(chosen(), run).toBe('')
    await press(submit)

    // then no course is named until the person chooses one
    expect(chosen(), run).toBe('')
    expect(requested(), run).toEqual(['c1', undefined])
    expect(titled(en.vocabulary.add.titleTerm) !== null).toBe(run === 'add')
    choose('c2')
    await press(submit)
    expect(requested(), run).toEqual(['c1', undefined, 'c2'])
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R12-S11] The import keeps the course after a partial result and counts it alone', async () => {
  const partial = () => report(2, [badLine(1)])
  const TERM_ONE = '1 term added. You can find the new terms under '
  for (const [name, courses, path, message] of [
    [
      'the same course',
      ['c1', 'c2'],
      ['c1'],
      '3 terms added. You can find the new terms under “Physics”.',
    ],
    ['to a term course', ['c1', 'c2'], ['c2'], `${TERM_ONE}“Chemistry”.`],
    [
      'to a word course',
      ['c1', 'c3'],
      ['c3'],
      '1 word added. You can find the new words under “Other words”.',
    ],
    ['from a word course', ['c1', 'c3'], ['c1'], `${TERM_ONE}“Physics”.`],
    [
      'there and back',
      ['c1', 'c2'],
      ['c2', 'c1'],
      '3 terms added. You can find the new terms under “Physics”.',
    ],
  ] as const) {
    // given a partial result of the first course
    const all = { c1: TERM_COURSE, c2: CHEMISTRY, c3: WORD_COURSE }
    const offered = courses.map((id) => all[id])
    inTurn(offered, offered, partial, () => report(1))
    const view = await openDialogOn(en.vocabulary.import.action)
    const from = name === 'from a word course' ? 'c3' : 'c1'
    choose(from)
    await importLines(
      from === 'c3' ? en.vocabulary.import.text : en.vocabulary.import.textTerm,
      'x\ny — z',
    )
    expect(chosen(), name).toBe(from)

    // when the person changes the choice and imports again
    for (const next of path) choose(next)
    await press(en.vocabulary.import.action)

    // then the course shown is the one sent, and the message is its own
    expect(requested(), name).toEqual([from, path.at(-1)])
    expect(pageSaid(), name).toContain(message)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R12-S11] A dialog that lost its last term course keeps its kind', async () => {
  for (const run of ['add', 'import'] as const) {
    // given the only term course, read again as a word course
    inTurn([TERM_COURSE], [WORD_COURSE], gone)
    const view = await openDialogOn(
      run === 'add'
        ? en.vocabulary.add.actionTerm
        : en.vocabulary.import.action,
    )
    if (run === 'add') {
      type(en.vocabulary.form.term, 'атом')
      type(en.vocabulary.form.definition, 'частица')
    } else {
      fireEvent.change(importField(en.vocabulary.import.textTerm), {
        target: { value: 'а — б' },
      })
    }
    const title =
      run === 'add'
        ? en.vocabulary.add.titleTerm
        : en.vocabulary.import.titleTerm

    // when
    await press(
      run === 'add' ? en.vocabulary.add.submit : en.vocabulary.import.action,
    )

    // then the texts and fields of a term, with no course
    expect(chosen(), run).toBe('')
    expect(titled(title), run).not.toBeNull()
    if (run === 'add') {
      expect(FIELDS.TERM.map((label) => field(label).value)).toEqual([
        'атом',
        'частица',
        '',
      ])
      expect(field(en.vocabulary.form.definition).tagName).toBe('TEXTAREA')
    } else {
      expect(importField(en.vocabulary.import.textTerm).value).toBe('а — б')
    }

    // and a word course sets the fields, not the title
    choose('c3')
    expect(titled(title), run).not.toBeNull()
    if (run === 'add') {
      expect(FIELDS.WORD.map((label) => field(label).value)).toEqual([
        'атом',
        'частица',
        '',
      ])
      expect(field(en.vocabulary.form.translation).tagName).toBe('INPUT')
    } else {
      expect(importField(en.vocabulary.import.text).value).toBe('а — б')
    }
    view.unmount()
    fetchMock.mockReset()
  }
})

const TERM_REFUSALS = [
  badLine(1),
  badLine(2, 'text', 'REQUIRED'),
  badLine(3, 'translation', 'REQUIRED'),
  badLine(4, 'text', 'TOO_LONG'),
  badLine(5, 'translation', 'TOO_LONG'),
  badLine(6, 'translation', 'SOMETHING_NEW'),
]

test('[web-vocabulary/R12-S15] A term refusal is said in term words', async () => {
  const answers = [
    problem(409, 'DUPLICATE_ENTRY'),
    problem(409, 'VOCABULARY_LIMIT_REACHED'),
    problem(409, 'DUPLICATE_ENTRY'),
    gone(),
    problem(409, 'VOCABULARY_LIMIT_REACHED'),
    report(0, TERM_REFUSALS),
  ]
  backend({
    courses: () => json([TERM_COURSE]),
    list: () => page([term('1')]),
    words: () => page([], 0),
    write: () => answers.shift()!,
  })
  open()
  await screen.findByText('term-1')
  await settle()

  // the add dialog
  await openDialog(en.vocabulary.add.actionTerm)
  await press(en.vocabulary.add.submit)
  expect(dialog().getByText(en.vocabulary.errors.duplicateTerm)).toBeTruthy()
  await press(en.vocabulary.add.submit)
  expect(dialog().getByText(en.vocabulary.errors.fullTerm)).toBeTruthy()
  await press(en.vocabulary.cancel)

  // the edit into an existing term, then of a term that is gone
  fireEvent.click(edit('term-1'))
  await press(en.vocabulary.edit.submit)
  expect(dialog().getByText(en.vocabulary.errors.duplicateTerm)).toBeTruthy()
  await press(en.vocabulary.edit.submit)
  expect(said()).toContain(en.vocabulary.errors.goneTerm)

  // the import
  await openDialog(en.vocabulary.import.action)
  await importLines(en.vocabulary.import.textTerm, 'a\nb\nc\nd\ne\nf')
  expect(dialog().getByText(en.vocabulary.import.fullTerm)).toBeTruthy()
  await press(en.vocabulary.import.action)
  expect(
    dialog()
      .getAllByRole('listitem')
      .map((item) => plain(item.textContent).split(' “')[0]),
  ).toEqual([
    'Line 1: No tab and no dash with spaces around it.',
    'Line 2: The term is missing.',
    'Line 3: The definition is missing.',
    'Line 4: The term is longer than 200 characters.',
    'Line 5: The definition is longer than 500 characters.',
    'Line 6: This line could not be imported.',
  ])
})

test('[web-vocabulary/R12-S15] A delete of a term that is gone says so', async () => {
  backend({
    courses: () => json([TERM_COURSE]),
    list: () => page([term('1')]),
    words: () => page([], 0),
    write: () => gone(),
  })
  open()
  await screen.findByText('term-1')
  await confirmDelete('term-1', en.vocabulary.delete.confirmTerm)
  expect(said()).toContain('This term no longer exists.')
})
