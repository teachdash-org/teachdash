import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  cancelPageDraft,
  getPageDraft,
  listPageDrafts,
  MAX_DRAFT_PAGES,
  startPageDraft,
} from './pageDrafts'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

function answer(body: unknown, status = 200) {
  fetchMock.mockResolvedValue(
    new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

const sent = () => {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  return { url, method: init.method, body: init.body }
}

const summary = {
  draftId: 'd1',
  courseId: 'c1',
  lessonId: 'l1',
  status: 'queued',
  createdAt: '2026-12-01T10:00:00Z',
}

const page = {
  n: 2,
  status: 'done',
  partId: 'p1',
  items: { saved: 3, asImage: 1, failed: 0 },
  imageItemIds: ['i9'],
  failureCode: null,
}

test('the limit of pages in one draft is 40', () => {
  expect(MAX_DRAFT_PAGES).toBe(40)
})

describe('the requests', () => {
  test('a start posts the course, the lesson and the pages and answers the id', async () => {
    answer({ draftId: 'd1' }, 202)

    const id = await startPageDraft('a/b', {
      courseId: 'c1',
      lessonId: 'l1',
      pages: [1, 3],
    })

    expect(id).toBe('d1')
    expect(sent()).toEqual({
      url: '/api/teacher/imports/a%2Fb/draft',
      method: 'POST',
      body: '{"courseId":"c1","lessonId":"l1","pages":[1,3]}',
    })
  })

  test('the list is read from the drafts of the import', async () => {
    answer({ drafts: [summary], draftedPages: [1, 2] })

    expect(await listPageDrafts('i1')).toEqual({
      drafts: [summary],
      draftedPages: [1, 2],
    })
    expect(sent()).toMatchObject({
      url: '/api/teacher/imports/i1/drafts',
      method: 'GET',
    })
  })

  test('one draft is read by its id', async () => {
    const pending = { ...page, n: 3, status: 'pending', partId: undefined }
    answer({ status: 'running', pages: [page, pending] })

    expect(await getPageDraft('i1', 'd/1')).toEqual({
      status: 'running',
      pages: [page, { ...pending, partId: null }],
    })
    expect(sent()).toMatchObject({
      url: '/api/teacher/imports/i1/drafts/d%2F1',
      method: 'GET',
    })
  })

  test('a stop deletes the draft', async () => {
    answer(undefined, 204)

    await cancelPageDraft('i1', 'd1')

    expect(sent()).toMatchObject({
      url: '/api/teacher/imports/i1/drafts/d1',
      method: 'DELETE',
    })
  })
})

describe('refused shapes', () => {
  test.each([
    ['no id', {}],
    ['an empty id', { draftId: '' }],
  ])('a start answer with %s', async (_, body) => {
    answer(body, 202)

    await expect(
      startPageDraft('i1', { courseId: 'c1', lessonId: 'l1', pages: [1] }),
    ).rejects.toThrow('Response is not a page draft')
  })

  test.each([
    ['no drafts', { draftedPages: [] }],
    ['no drafted pages', { drafts: [] }],
    ['a page that is not a number', { drafts: [], draftedPages: ['1'] }],
    ['page 0', { drafts: [], draftedPages: [0] }],
    [
      'an unknown status',
      { drafts: [{ ...summary, status: 'paused' }], draftedPages: [] },
    ],
    [
      'a draft without a lesson',
      { drafts: [{ ...summary, lessonId: null }], draftedPages: [] },
    ],
    [
      'a draft without a course',
      { drafts: [{ ...summary, courseId: null }], draftedPages: [] },
    ],
    [
      'a draft without a date',
      { drafts: [{ ...summary, createdAt: 1 }], draftedPages: [] },
    ],
  ])('a list with %s', async (_, body) => {
    answer(body)

    await expect(listPageDrafts('i1')).rejects.toThrow(
      'Response is not a page draft',
    )
  })

  test.each([
    ['an unknown draft status', { status: 'paused', pages: [] }],
    ['no pages', { status: 'done' }],
    [
      'an unknown page status',
      { status: 'done', pages: [{ ...page, status: 'skipped' }] },
    ],
    ['a page without a number', { status: 'done', pages: [{ ...page, n: 0 }] }],
    [
      'a page without counts',
      { status: 'done', pages: [{ ...page, items: null }] },
    ],
    [
      'a count that is not a number',
      {
        status: 'done',
        pages: [{ ...page, items: { ...page.items, failed: '0' } }],
      },
    ],
    [
      'no image item list',
      { status: 'done', pages: [{ ...page, imageItemIds: null }] },
    ],
    [
      'a failure code that is not text',
      { status: 'done', pages: [{ ...page, failureCode: 1 }] },
    ],
  ])('a draft with %s', async (_, body) => {
    answer(body)

    await expect(getPageDraft('i1', 'd1')).rejects.toThrow(
      'Response is not a page draft',
    )
  })
})
