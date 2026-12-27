import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { setWide } from '../test-viewport'

// The teacher's page of a student who has a course without a target language.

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

const TERM_COURSE = { id: 'c1', title: 'Physics', targetLanguage: null }
const WORD_COURSE = { id: 'c3', title: 'English B1', targetLanguage: 'en' }

const entry = (id: string, kind: 'WORD' | 'TERM') => ({
  id,
  kind,
  text: `${kind.toLowerCase()}-${id}`,
  translation: `слово-${id}`,
  context: null,
  sourceLanguage: kind === 'WORD' ? 'en' : 'ru',
  translationLanguage: kind === 'WORD' ? 'ru' : null,
  course: kind === 'WORD' ? { id: 'c3', title: 'English B1' } : TERM_COURSE,
  lesson: null,
  addedBy: 'TEACHER',
  practice: null,
})

function backend(
  courses: unknown[],
  items: unknown[],
  active = true,
  write: (method: string, path: string) => Response = () =>
    new Response(null, { status: 204 }),
) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    if (method !== 'GET') {
      return Promise.resolve(write(method, url))
    }
    const [path] = url.replace('/api/', '').split('?')
    const body = {
      me: {
        id: '9',
        name: 'Tess Teacher',
        email: 't@example.com',
        role: 'TEACHER',
        timeZone: 'UTC',
        nativeLanguage: 'en',
      },
      languages: [{ code: 'en', content: false }],
      'teacher/students/7': {
        id: '7',
        name: 'Anna Smith',
        email: 'anna@example.com',
        timeZone: 'UTC',
        active,
      },
      'teacher/students/7/vocabulary/courses': {
        nativeLanguage: 'ru',
        courses,
      },
      'teacher/students/7/vocabulary': { items, total: items.length },
      'teacher/live-sessions/current': null,
    }[path]
    return Promise.resolve(
      body ? Response.json(body) : new Response(null, { status: 204 }),
    )
  })
}

const urls = () => fetchMock.mock.calls.map((call) => String(call[0]))

function open() {
  setWide(true)
  return render(
    <MemoryRouter initialEntries={['/teacher/students/7/vocabulary']}>
      <App />
    </MemoryRouter>,
  )
}

const main = () => screen.getByRole('main')
const button = (name: string) =>
  within(main()).getByRole<HTMLButtonElement>('button', { name })
const plain = (text: string) => text.replaceAll('\u00a0', ' ')
const text = (copy: string) =>
  screen.getByText(plain(copy), { normalizer: plain })
const language = (copy: typeof en) =>
  copy.teacherVocabulary.language.replace('{{language}}', copy.languages.ru)

test('[web-vocabulary/R12-S1] The teacher of a student of words only sees no change', async () => {
  // given courses with targets only
  backend([WORD_COURSE], [entry('1', 'WORD')])

  // when
  open()
  await screen.findByText('word-1')

  // then
  expect(button(en.vocabulary.add.action)).toBeTruthy()
  expect(text(language(en))).toBeTruthy()
  expect(
    within(screen.getByRole('table')).getAllByRole('columnheader')[0]
      .textContent,
  ).toBe(en.vocabulary.columns.word)
  expect(urls()).toContain(
    '/api/teacher/students/7/vocabulary/courses?kind=ALL',
  )
  expect(urls()).toContain(
    '/api/teacher/students/7/vocabulary?kind=ALL&page=0&size=20',
  )
  expect(urls().filter((url) => url.includes('kind=WORD'))).toEqual([])
})

test('[web-vocabulary/R12-S12] The teacher’s page lists terms under their course', async () => {
  for (const [code, copy] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    for (const run of ['terms', 'both', 'terms off', 'both off'] as const) {
      // given
      await setUiLanguage(code)
      const both = run.startsWith('both')
      const off = run.endsWith('off')
      backend(both ? [TERM_COURSE, WORD_COURSE] : [TERM_COURSE], [], !off)

      // when
      const view = open()
      const add = both
        ? copy.vocabulary.add.actionBoth
        : copy.vocabulary.add.actionTerm
      const empty = (
        both
          ? copy.teacherVocabulary.emptyBoth
          : copy.teacherVocabulary.emptyTerms
      ).replace('{{name}}', 'Anna Smith')
      await screen.findByText(plain(empty), { normalizer: plain })

      // then: the translation language only where a course has one
      expect(
        screen.queryByText(plain(language(copy)), { normalizer: plain }) !==
          null,
        run,
      ).toBe(both)
      expect(button(add).disabled, run).toBe(off)
      expect(button(copy.vocabulary.import.action).disabled, run).toBe(off)
      if (off) {
        expect(
          text(
            both
              ? copy.teacherVocabulary.hint.deactivatedBoth
              : copy.teacherVocabulary.hint.deactivatedTerm,
          ),
          run,
        ).toBeTruthy()
      }
      if (run === 'both') {
        fireEvent.click(button(add))
        fireEvent.change(dialog().getByLabelText(copy.vocabulary.form.course), {
          target: { value: 'c3' },
        })
        const label = copy.teacherVocabulary.translationLabel.replace(
          '{{language}}',
          copy.languages.ru,
        )
        expect(dialog().getByLabelText(label), run).toBeTruthy()
      }
      view.unmount()
      fetchMock.mockReset()
    }
  }

  // and a term is listed under its course
  await setUiLanguage('en')
  backend([TERM_COURSE], [entry('1', 'TERM')])
  open()
  await screen.findByText('term-1')
  expect(
    screen.getByRole('heading', { level: 2, name: 'Physics' }),
  ).toBeTruthy()
  expect(urls()).toContain(
    '/api/teacher/students/7/vocabulary/courses?kind=ALL',
  )
  expect(urls()).toContain(
    '/api/teacher/students/7/vocabulary?kind=ALL&page=0&size=20',
  )
})

// The writes sent, each with its body as sent.
const sent = () =>
  fetchMock.mock.calls.flatMap(([url, init]) => {
    const { method = 'GET', body } = (init ?? {}) as RequestInit
    return method === 'GET'
      ? []
      : [{ method, url: String(url), body: body as string | undefined }]
  })
const ENDPOINT = '/api/teacher/students/7/vocabulary'
const dialog = () => within(screen.getByRole('dialog'))
const type = (label: string, value: string) =>
  fireEvent.change(dialog().getByLabelText(label), { target: { value } })
// Lets an answer and what follows it run to their end.
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 200))
  })
async function press(name: string) {
  await act(async () => {
    fireEvent.click(dialog().getByRole('button', { name }))
  })
  await settle()
}
const openRow = (copy: typeof en, which: 'edit' | 'delete', word: string) =>
  fireEvent.click(button(`${copy.vocabulary[which].action}: ${word}`))
const pageSaid = () =>
  within(main())
    .getAllByRole('status')
    .map((region) => plain(region.textContent))
    .join('|')
const marked = () => screen.getByRole('dialog').querySelectorAll('[lang]')

function answer(status: number, body?: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}
const imported = (added: number, rejected: unknown[] = []) =>
  answer(200, { added: Array(added).fill({}), skipped: [], rejected })
const problem = (status: number, code: string) =>
  new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })

async function openOn(
  write: (method: string, path: string) => Response,
  items: unknown[] = [entry('1', 'TERM')],
  courses: unknown[] = [TERM_COURSE],
) {
  backend(courses, items, true, write)
  const view = open()
  await screen.findByText('term-1')
  await settle()
  return view
}

async function importLines(copy: typeof en, label: string, value: string) {
  fireEvent.click(button(copy.vocabulary.import.action))
  fireEvent.change(dialog().getByRole('textbox', { name: label }), {
    target: { value },
  })
  await press(copy.vocabulary.import.action)
}

test('[web-vocabulary/R12-S1] The teacher of a student of words adds, edits and deletes as before', async () => {
  // given courses with targets only
  await openOnWord()

  // when a word is added
  fireEvent.click(button(en.vocabulary.add.action))
  const label = en.teacherVocabulary.translationLabel.replace(
    '{{language}}',
    en.languages.ru,
  )
  expect(
    screen.getByRole('dialog', { name: en.vocabulary.add.title }),
  ).toBeTruthy()
  expect(dialog().getByLabelText(label).getAttribute('lang')).toBe('ru')
  type(en.vocabulary.form.word, 'pear')
  type(label, 'груша')
  await press(en.vocabulary.add.submit)

  // then
  expect(sent().at(-1)).toEqual({
    method: 'POST',
    url: ENDPOINT,
    body: '{"courseId":"c3","text":"pear","translation":"груша","context":""}',
  })

  // and edited
  openRow(en, 'edit', 'word-1')
  expect(
    screen.getByRole('dialog', { name: en.vocabulary.edit.title }),
  ).toBeTruthy()
  expect(
    dialog()
      .getByLabelText(en.vocabulary.form.translation)
      .getAttribute('lang'),
  ).toBe('ru')
  expect(
    dialog().getByLabelText(en.vocabulary.form.word).getAttribute('lang'),
  ).toBe('en')
  await press(en.vocabulary.edit.submit)
  expect(sent().at(-1)).toEqual({
    method: 'PATCH',
    url: `${ENDPOINT}/1`,
    body: '{}',
  })

  // and deleted
  openRow(en, 'delete', 'word-1')
  expect(dialog().getByText(en.teacherVocabulary.deleteBody)).toBeTruthy()
  await press(en.vocabulary.delete.confirm)
  expect(sent().at(-1)).toMatchObject({
    method: 'DELETE',
    url: `${ENDPOINT}/1`,
  })
})

async function openOnWord() {
  backend([WORD_COURSE], [entry('1', 'WORD')], true, (method) =>
    method === 'PATCH'
      ? answer(200, entry('1', 'WORD'))
      : method === 'POST'
        ? answer(201, {})
        : answer(204),
  )
  open()
  await screen.findByText('word-1')
  await settle()
}

test('[web-vocabulary/R12-S12] The teacher writes terms with the teacher’s texts and no lang', async () => {
  for (const copy of [en, ru]) {
    // given
    await setUiLanguage(copy === en ? 'en' : 'ru')
    const view = await openOn((method, path) =>
      method === 'PATCH'
        ? answer(200, entry('1', 'TERM'))
        : method === 'DELETE'
          ? answer(204)
          : path.endsWith('/import')
            ? imported(2)
            : answer(201, {}),
    )
    const named = (value: string) =>
      plain(
        value
          .replace('{{name}}', 'Anna Smith')
          .replace('{{course}}', 'Physics'),
      )

    // when a term is added
    fireEvent.click(button(copy.vocabulary.add.actionTerm))
    expect(marked()).toHaveLength(0)
    type(copy.vocabulary.form.term, ' Атом ')
    type(copy.vocabulary.form.definition, 'частица')
    type(copy.vocabulary.form.example, 'пример')
    await press(copy.vocabulary.add.submit)

    // then
    expect(sent().at(-1)).toEqual({
      method: 'POST',
      url: ENDPOINT,
      body: '{"courseId":"c1","text":" Атом ","translation":"частица","context":"пример"}',
    })
    expect(pageSaid()).toContain(
      named(copy.teacherVocabulary.addedTerm).replace('{{word}}', ' Атом '),
    )

    // and edited
    openRow(copy, 'edit', 'term-1')
    expect(
      screen.getByRole('dialog', { name: copy.vocabulary.edit.titleTerm }),
    ).toBeTruthy()
    expect(marked()).toHaveLength(0)
    type(copy.vocabulary.form.definition, ' новое ')
    await press(copy.vocabulary.edit.submit)
    expect(sent().at(-1)).toEqual({
      method: 'PATCH',
      url: `${ENDPOINT}/1`,
      body: '{"translation":" новое "}',
    })

    // and imported
    await importLines(copy, copy.vocabulary.import.textTerm, ' а — б ')
    expect(sent().at(-1)).toEqual({
      method: 'POST',
      url: `${ENDPOINT}/import`,
      body: '{"courseId":"c1","text":" а — б "}',
    })
    expect(pageSaid()).toContain(
      `${named(
        copy === en
          ? "2 terms added to {{name}}'s dictionary."
          : 'Словарь ученика: {{name}}. Добавлено 2 термина.',
      )} ${named(copy.vocabulary.import.underCourse)}`,
    )

    // and deleted
    openRow(copy, 'delete', 'term-1')
    expect(
      dialog().getByText(plain(copy.teacherVocabulary.deleteBodyTerm), {
        normalizer: plain,
      }),
    ).toBeTruthy()
    await press(copy.vocabulary.delete.confirmTerm)
    expect(sent().at(-1)).toMatchObject({
      method: 'DELETE',
      url: `${ENDPOINT}/1`,
    })
    view.unmount()
    fetchMock.mockReset()
  }

  // and in Russian the counts 1, 3 and 5
  for (const [added, message] of [
    [1, 'Добавлен 1 термин.'],
    [3, 'Добавлено 3 термина.'],
    [5, 'Добавлено 5 терминов.'],
  ] as const) {
    const view = await openOn(() => imported(added))
    await importLines(ru, ru.vocabulary.import.textTerm, 'а — б')
    expect(pageSaid()).toContain(
      `Словарь ученика: Anna Smith. ${message} Ищите в разделе «Physics».`,
    )
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R12-S15] The teacher’s refusals of a term are said in term words', async () => {
  // given
  const answers = [
    problem(409, 'DUPLICATE_ENTRY'),
    problem(409, 'VOCABULARY_LIMIT_REACHED'),
    problem(409, 'DUPLICATE_ENTRY'),
    problem(404, 'NOT_FOUND'),
    problem(409, 'VOCABULARY_LIMIT_REACHED'),
    imported(0, [{ line: 1, field: 'text', code: 'REQUIRED' }]),
  ]
  const view = await openOn(() => answers.shift()!)

  // when added
  fireEvent.click(button(en.vocabulary.add.actionTerm))
  await press(en.vocabulary.add.submit)
  expect(
    dialog().getByText('This student already has this term in this course.'),
  ).toBeTruthy()
  await press(en.vocabulary.add.submit)
  expect(dialog().getByText(en.teacherVocabulary.errors.fullTerm)).toBeTruthy()
  await press(en.vocabulary.cancel)

  // and the edit into an existing term, then of a term that is gone
  openRow(en, 'edit', 'term-1')
  await press(en.vocabulary.edit.submit)
  expect(
    dialog().getByText('This student already has this term in this course.'),
  ).toBeTruthy()
  await press(en.vocabulary.edit.submit)
  expect(pageSaid() + main().textContent).toContain(
    'This term no longer exists.',
  )

  // and imported
  fireEvent.click(button(en.vocabulary.import.action))
  fireEvent.change(
    dialog().getByRole('textbox', { name: en.vocabulary.import.textTerm }),
    { target: { value: 'x' } },
  )
  await press(en.vocabulary.import.action)
  expect(dialog().getByText(en.teacherVocabulary.import.fullTerm)).toBeTruthy()
  await press(en.vocabulary.import.action)
  expect(dialog().getByRole('listitem').textContent).toContain(
    'The term is missing.',
  )
  view.unmount()
  fetchMock.mockReset()

  // and the edit into an existing word, beside a term course
  await openOn(
    () => problem(409, 'DUPLICATE_ENTRY'),
    [entry('1', 'TERM'), entry('2', 'WORD')],
    [TERM_COURSE, WORD_COURSE],
  )
  openRow(en, 'edit', 'word-2')
  await press(en.vocabulary.edit.submit)
  expect(dialog().getByText(en.teacherVocabulary.errors.duplicate)).toBeTruthy()
})
