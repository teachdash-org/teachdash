import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  createVocabularyEntry,
  deleteVocabularyEntry,
  listVocabulary,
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

  const { items } = await listVocabulary({ page: 0, size: 20 })

  expect(items[0].practice).toEqual(read)
})

test('listVocabulary sends the page, size and q, and reads the entries', async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ items: [ENTRY], total: 1 }))

  const result = await listVocabulary({ page: 2, size: 20, q: 'a b' })

  expect(fetchMock.mock.calls[0][0]).toBe(
    '/api/student/vocabulary?page=2&size=20&q=a+b',
  )
  expect(result).toEqual({ items: [ENTRY], total: 1 })
})

test('listVocabulary leaves an empty q out', async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ items: [], total: 0 }))

  await listVocabulary({ page: 0, size: 20, q: '' })

  expect(fetchMock.mock.calls[0][0]).toBe(
    '/api/student/vocabulary?page=0&size=20',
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

  await expect(listVocabulary({ page: 0, size: 20 })).rejects.toThrow(
    /Response is not/,
  )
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
