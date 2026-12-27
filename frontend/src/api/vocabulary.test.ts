import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  answerPractice,
  countImportText,
  createVocabularyEntry,
  deleteVocabularyEntry,
  getPracticeBatch,
  listVocabulary,
  studentVocabulary,
  updateVocabularyEntry,
} from './vocabulary'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

const ENTRY = {
  id: '1',
  kind: 'WORD',
  text: 'apple',
  translation: 'яблоко',
  context: null,
  sourceLanguage: 'en',
  translationLanguage: 'ru',
  course: { id: 'c1', title: 'English B1' },
  lesson: null,
  addedBy: 'TEACHER',
  practice: { streak: 1, learned: false },
}

const entryWith = (practice: unknown) => ({
  items: [{ ...ENTRY, practice }],
  total: 1,
})

test.each<[string, unknown, unknown]>([
  ['an absent practice as null', undefined, null],
  ['a null practice as null', null, null],
  [
    'a value as it is',
    { streak: 3, learned: true },
    { streak: 3, learned: true },
  ],
])('[web-vocabulary/R9-S3] listVocabulary reads %s', async (_n, sent, read) => {
  fetchMock.mockResolvedValueOnce(Response.json(entryWith(sent)))

  const { items } = await listVocabulary({ kind: 'ALL', page: 0, size: 20 })

  expect(items[0].practice).toEqual(read)
})

test('listVocabulary sends the page, size and q, and reads the entries', async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ items: [ENTRY], total: 1 }))

  const result = await listVocabulary({
    kind: 'ALL',
    page: 2,
    size: 20,
    q: 'a b',
  })

  expect(fetchMock.mock.calls[0][0]).toBe(
    '/api/student/vocabulary?kind=ALL&page=2&size=20&q=a+b',
  )
  expect(result).toEqual({ items: [ENTRY], total: 1 })
})

test.each<[string, unknown]>([
  ['no kind', { ...ENTRY, kind: undefined }],
  ['another kind', { ...ENTRY, kind: 'OTHER' }],
  ['a term with a language', { ...ENTRY, kind: 'TERM' }],
  ['a word with none', { ...ENTRY, translationLanguage: null }],
])('[web-vocabulary/R12-S16] listVocabulary rejects %s', async (_n, entry) => {
  fetchMock.mockResolvedValueOnce(Response.json({ items: [entry], total: 1 }))

  await expect(
    listVocabulary({ kind: 'ALL', page: 0, size: 20 }),
  ).rejects.toThrow('Response is not a vocabulary entry')
})

test('[web-vocabulary/R12-S16] listVocabulary reads a term', async () => {
  const entry = { ...ENTRY, kind: 'TERM', translationLanguage: null }
  fetchMock.mockResolvedValueOnce(Response.json({ items: [entry], total: 1 }))

  const { items } = await listVocabulary({ kind: 'ALL', page: 0, size: 20 })

  expect(items).toEqual([entry])
})

test('listVocabulary leaves an empty q out', async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ items: [], total: 0 }))

  await listVocabulary({ kind: 'ALL', page: 0, size: 20, q: '' })

  expect(fetchMock.mock.calls[0][0]).toBe(
    '/api/student/vocabulary?kind=ALL&page=0&size=20',
  )
})

test.each<[string, unknown]>([
  ['a list', []],
  ['no items', { total: 0 }],
  ['no total', { items: [] }],
  ['a null entry', { items: [null], total: 1 }],
  ['no id', { items: [{ ...ENTRY, id: undefined }], total: 1 }],
  ['no text', { items: [{ ...ENTRY, text: undefined }], total: 1 }],
  ['no translation', { items: [{ ...ENTRY, translation: 1 }], total: 1 }],
  ['no context', { items: [{ ...ENTRY, context: undefined }], total: 1 }],
  ['no language', { items: [{ ...ENTRY, sourceLanguage: null }], total: 1 }],
  ['a course with no title', { items: [{ ...ENTRY, course: {} }], total: 1 }],
  ['no lesson', { items: [{ ...ENTRY, lesson: undefined }], total: 1 }],
  ['an unknown author', { items: [{ ...ENTRY, addedBy: 'X' }], total: 1 }],
  ['a practice that is no object', entryWith(1)],
  ['a practice with no streak', entryWith({ learned: true })],
  ['a practice with no learned', entryWith({ streak: 1 })],
  ['a learned that is no boolean', entryWith({ streak: 1, learned: 'no' })],
])('listVocabulary rejects a body with %s', async (_name, body) => {
  fetchMock.mockResolvedValueOnce(Response.json(body))

  await expect(
    listVocabulary({ kind: 'ALL', page: 0, size: 20 }),
  ).rejects.toThrow(/Response is not/)
})

test('createVocabularyEntry posts the texts as typed, without a courseId that is not chosen', async () => {
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 201 }))

  await createVocabularyEntry({ text: ' a ', translation: 'б', context: '' })

  expect(fetchMock.mock.calls[0][0]).toBe('/api/student/vocabulary')
  expect(fetchMock.mock.calls[0][1].method).toBe('POST')
  expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({
    text: ' a ',
    translation: 'б',
    context: '',
  })
})

test('updateVocabularyEntry patches the given fields and reads the entry', async () => {
  fetchMock.mockResolvedValueOnce(Response.json(ENTRY))

  const saved = await updateVocabularyEntry('1', { context: '' })

  expect(fetchMock.mock.calls[0][0]).toBe('/api/student/vocabulary/1')
  expect(fetchMock.mock.calls[0][1].method).toBe('PATCH')
  expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({
    context: '',
  })
  expect(saved.text).toBe('apple')
})

test('deleteVocabularyEntry sends a DELETE for the entry', async () => {
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

  await deleteVocabularyEntry('1')

  expect(fetchMock.mock.calls[0][0]).toBe('/api/student/vocabulary/1')
  expect(fetchMock.mock.calls[0][1].method).toBe('DELETE')
})

const PAIR = {
  sourceLanguage: 'en',
  translationLanguage: 'ru',
  total: 4,
  learned: 1,
}
const BATCH = {
  mode: 'CHOOSE',
  sourceLanguage: 'en',
  translationLanguage: 'ru',
  pairs: [PAIR],
  tasks: [{ entryId: '1', prompt: 'apple', options: ['a', 'b', 'c', 'd'] }],
}

test('[web-vocabulary/R6-S7] getPracticeBatch sends the mode and the pair and reads the batch', async () => {
  fetchMock.mockResolvedValueOnce(Response.json(BATCH))

  const result = await getPracticeBatch({ mode: 'CHOOSE', languages: PAIR })

  expect(fetchMock.mock.calls[0][0]).toBe(
    '/api/student/vocabulary/practice?mode=CHOOSE&sourceLanguage=en&translationLanguage=ru',
  )
  expect(result).toEqual({
    pairs: [PAIR],
    languages: { sourceLanguage: 'en', translationLanguage: 'ru' },
    tasks: BATCH.tasks,
  })
})

test('[web-vocabulary/R6-S8] getPracticeBatch reads a batch of no words', async () => {
  fetchMock.mockResolvedValueOnce(
    Response.json({
      mode: 'TYPE',
      sourceLanguage: null,
      translationLanguage: null,
      pairs: [],
      tasks: [],
    }),
  )

  expect(await getPracticeBatch({ mode: 'TYPE' })).toEqual({
    pairs: [],
    languages: null,
    tasks: [],
  })
})

test.each<[string, unknown]>([
  ['null', null],
  ['no pairs', { ...BATCH, pairs: undefined }],
  ['no tasks', { ...BATCH, tasks: undefined }],
  ['a null pair', { ...BATCH, pairs: [null] }],
  ['a pair without a total', { ...BATCH, pairs: [{ ...PAIR, total: '4' }] }],
  [
    'a pair without a language',
    { ...BATCH, pairs: [{ ...PAIR, sourceLanguage: undefined }] },
  ],
  ['tasks without a language', { ...BATCH, sourceLanguage: null }],
  ['a task without an id', { ...BATCH, tasks: [{ prompt: 'a' }] }],
  [
    'a task without a prompt',
    { ...BATCH, tasks: [{ ...BATCH.tasks[0], prompt: 1 }] },
  ],
  [
    'a choice without options',
    { ...BATCH, tasks: [{ entryId: '1', prompt: 'a' }] },
  ],
  [
    'a choice of three',
    { ...BATCH, tasks: [{ ...BATCH.tasks[0], options: ['a', 'b', 'c'] }] },
  ],
  [
    'an option that is no text',
    { ...BATCH, tasks: [{ ...BATCH.tasks[0], options: ['a', 'b', 'c', 1] }] },
  ],
])('[web-vocabulary/R6-S11] getPracticeBatch rejects %s', async (_n, body) => {
  fetchMock.mockResolvedValueOnce(Response.json(body))

  await expect(getPracticeBatch({ mode: 'CHOOSE' })).rejects.toThrow()
})

const RESULT = { correct: false, expected: 'a', streak: 0, learned: false }

test.each<[string, unknown]>([
  ['null', null],
  ['no correct', { ...RESULT, correct: undefined }],
  ['no learned', { ...RESULT, learned: 'no' }],
  ['no expected', { ...RESULT, expected: null }],
  ['no streak', { ...RESULT, streak: undefined }],
])('[web-vocabulary/R7-S11] answerPractice rejects %s', async (_n, body) => {
  fetchMock.mockResolvedValueOnce(Response.json(body))

  await expect(
    answerPractice('1', { mode: 'TYPE', answer: 'a' }),
  ).rejects.toThrow()
})

test.each<[string, string, number]>([
  ['an empty text', '', 0],
  ['white space only', ' \t\u00a0\u2003\n\n', 0],
  ['CRLF breaks', 'a\r\n\r\nb\r\n', 2],
  ['a lone CR, which is no break', 'a\rb', 1],
  ['U+0085, which is white space', '\u0085', 0],
  ['U+FEFF, which is not', '\ufeff', 1],
])('[web-vocabulary/R10-S3] countImportText counts %s', (_n, text, lines) => {
  expect(countImportText(text)).toEqual({ lines, chars: text.length })
})

test('[web-vocabulary/R10-S5] importWords posts the text unchanged and reads the report', async () => {
  const rejected = [{ line: 3, field: 'line', code: 'INVALID_FORMAT' }]
  fetchMock.mockResolvedValueOnce(
    Response.json({ added: [{}, {}], skipped: [{}], rejected }),
  )

  const result = await studentVocabulary.importWords({
    courseId: 'c1',
    text: ' a - б \n\n',
  })

  expect(fetchMock.mock.calls[0][0]).toBe('/api/student/vocabulary/import')
  expect(fetchMock.mock.calls[0][1].method).toBe('POST')
  expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({
    courseId: 'c1',
    text: ' a - б \n\n',
  })
  expect(result).toEqual({ added: 2, skipped: 1, rejected })
})

test.each<[string, unknown]>([
  ['null', null],
  ['no added', { skipped: [], rejected: [] }],
  ['no skipped', { added: [], rejected: [] }],
  ['no rejected', { added: [], skipped: [] }],
  ['a null rejected line', { added: [], skipped: [], rejected: [null] }],
  [
    'a rejected line without a number',
    { added: [], skipped: [], rejected: [{ field: 'line', code: 'X' }] },
  ],
  [
    'a rejected line whose field is not a string',
    { added: [], skipped: [], rejected: [{ line: 1, code: 'X' }] },
  ],
  [
    'a rejected line whose code is not a string',
    { added: [], skipped: [], rejected: [{ line: 1, field: 'line', code: 2 }] },
  ],
])('importWords rejects a body with %s', async (_name, body) => {
  fetchMock.mockResolvedValueOnce(Response.json(body))

  await expect(studentVocabulary.importWords({ text: 'a' })).rejects.toThrow(
    'Response is not an import report',
  )
})
