import { expect, type Page, type PlaywrightWorkerArgs } from '@playwright/test'
import { chooseLanguage, createTeacherAndLoginInUi } from './accounts'

// The teacher's page of one homework over mocked homework endpoints (web-homework R10): the
// long texts and the mix of items are what is looked at; R9-S16 runs on the real backend.

export const LIST_PATH = '/teacher/courses/c1/students/s1/homework'
export const REVIEW_PATH = `${LIST_PATH}/h1`

export type MockItem = {
  itemId: string
  lessonId: string
  lessonTitle: string
  type: string
  title: string
  state: string
  answer: Record<string, unknown> | null
}

// An answered or unanswered free-text item. `extra` is laid over the answer.
export function mockItem(
  itemId: string,
  title: string,
  options: {
    lessonTitle?: string
    state?: string
    answered?: boolean
    extra?: Record<string, unknown>
  } = {},
): MockItem {
  const {
    lessonTitle = 'Greetings',
    state = 'todo',
    answered = true,
    extra = {},
  } = options
  return {
    itemId,
    lessonId: 'l1',
    lessonTitle,
    type: 'free-text',
    title,
    state,
    answer: answered
      ? {
          itemId,
          result: 'unchecked',
          answer: 'I get up at seven and walk to work.',
          submittedAt: '2026-03-19T10:00:00Z',
          itemChanged: false,
          teacherOnly: false,
          acceptedAnswers: null,
          marks: null,
          checkedAt: null,
          comment: null,
          commentedAt: null,
          previous: null,
          item: {
            type: 'free-text',
            title,
            payload: { prompt: 'What did you do today?' },
          },
          attempts: 1,
          maxAttempts: null,
          ...extra,
        }
      : null,
  }
}

export type Mock = {
  lang: 'en' | 'ru'
  size: { width: number; height: number }
  items: MockItem[]
  student?: string
  title?: string
  status?: string
  comment?: string | null
}

// Logs a new teacher in, mocks the course and the homework, and opens the page from the list,
// which gives it the student's name. A mark, a return and a completion change the mock.
export async function openReview(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  mock: Mock,
) {
  const {
    lang,
    items,
    student = 'Anna Smith',
    title = 'Week 1',
    comment = 'Look at the word order.',
  } = mock
  let status = mock.status ?? 'on review'
  let reviewComment = comment
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await page.route(/\/api\/teacher\/courses\/c1(\/|\?|$)/, async (route) => {
    const request = route.request()
    const method = request.method()
    const path = new URL(request.url()).pathname.replace(
      '/api/teacher/courses/c1',
      '',
    )
    if (path === '') {
      return route.fulfill({
        json: {
          id: 'c1',
          title: 'English B1',
          instructionLanguage: 'ru',
          targetLanguage: 'en',
        },
      })
    }
    if (path === '/students') {
      return route.fulfill({
        json: [{ id: 's1', name: student, assignedAt: '2026-03-01T10:00:00Z' }],
      })
    }
    if (path === '/students/s1/homework') {
      return route.fulfill({
        json: [
          {
            id: 'h1',
            title,
            dueDate: '2026-03-20',
            status,
            itemCount: items.length,
            createdAt: '2026-03-01T10:00:00Z',
          },
        ],
      })
    }
    const marked = /\/homework\/h1\/items\/([^/]+)\/state$/.exec(path)?.[1]
    if (method === 'PUT' && marked) {
      const item = items.find((one) => one.itemId === marked)!
      item.state = (request.postDataJSON() as { state: string }).state
      return route.fulfill({ status: 204 })
    }
    const closing = /\/homework\/h1\/(return|complete)$/.exec(path)?.[1]
    if (method === 'POST' && closing) {
      status = closing === 'return' ? 'returned' : 'completed'
      reviewComment =
        (request.postDataJSON() as { comment?: string }).comment ?? null
      return route.fulfill({ status: 204 })
    }
    if (method === 'GET' && path === '/students/s1/homework/h1') {
      return route.fulfill({
        json: {
          id: 'h1',
          title,
          instruction: 'Answer every question in full sentences.',
          dueDate: '2026-03-20',
          status,
          createdAt: '2026-03-01T10:00:00Z',
          sentAt: '2026-03-19T10:00:00Z',
          completedAt: null,
          reviewComment,
          reviewCommentAt: reviewComment ? '2026-03-12T10:00:00Z' : null,
          items,
        },
      })
    }
    return route.fulfill({
      status: 404,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 404, code: 'NOT_FOUND' }),
    })
  })
  await page.setViewportSize(mock.size)
  if (lang === 'ru') await chooseLanguage(page, 'ru')
  await page.goto(LIST_PATH)
  await page.getByRole('link', { name: title, exact: true }).click()
  await expect(
    page.getByRole('heading', { level: 1, name: title }),
  ).toBeVisible()
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible()
}
