import { cleanup, render, screen, within } from '@testing-library/react'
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

function backend(courses: unknown[], items: unknown[], active = true) {
  fetchMock.mockImplementation((url: string) => {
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
