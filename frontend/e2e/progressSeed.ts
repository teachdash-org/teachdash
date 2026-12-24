import { expect, type Page, type PlaywrightWorkerArgs } from '@playwright/test'
import { csrfHeaders } from './accounts'
import {
  closeLessonForStudent,
  colours,
  hello,
  seedStudent,
  type SeedItem,
  type Seeded,
} from './studentSetup'

// A course of the real backend with answers, for the result counts (web-course-students R11,
// web-student-content R12): the page is logged in as the student when this returns.
//   Greetings (open)  : one answer right, one wrong, one written (waits for the teacher), one
//                       item left unanswered -> 1, 1, 1, 1
//   Numbers (closed)  : answered right while it was open, then closed by the teacher -> 1, 0, 0, 0
//   Theory (open)     : a theory item only -> nothing to answer
export const GREETINGS_COUNTS = [1, 1, 1, 1]

const second: SeedItem = { ...colours, title: 'Colours two' }
const third: SeedItem = { ...colours, title: 'Colours three' }
const written: SeedItem = {
  type: 'free-text',
  title: 'Your day',
  payload: { prompt: 'Describe your day.', minLength: 5, maxLength: 500 },
}

export async function seedProgress(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  options: { greetingsTitle?: string } = {},
): Promise<Seeded> {
  const seeded = await seedStudent(page, playwright, baseURL, [
    {
      title: options.greetingsTitle ?? 'Greetings',
      open: true,
      parts: [
        {
          title: 'Warm-up',
          items: [hello, colours, second, written, third],
        },
      ],
    },
    {
      title: 'Numbers',
      open: true,
      parts: [{ title: 'Drill', items: [colours] }],
    },
    { title: 'Theory', open: true, parts: [{ title: 'Read', items: [hello] }] },
  ])
  const headers = await csrfHeaders(page.request)
  const answer = async (lesson: number, item: number, data: unknown) => {
    const { courseId, lessons } = seeded
    const response = await page.request.put(
      `/api/student/courses/${courseId}/lessons/${lessons[lesson].id}/items/${lessons[lesson].itemIds[item]}/answer`,
      { headers, data: { answer: data } },
    )
    expect(response.status(), 'sending an answer').toBe(200)
  }
  await answer(0, 1, ['kitty', 'dog', 'mat'])
  await answer(0, 2, ['nope', 'dog', 'mat'])
  await answer(0, 3, 'I got up and went to school.')
  await answer(1, 0, ['kitty', 'dog', 'mat'])
  await closeLessonForStudent(playwright, baseURL, seeded, 1)
  return seeded
}
