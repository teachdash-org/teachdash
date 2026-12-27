import {
  expect,
  type Locator,
  type Page,
  type PlaywrightWorkerArgs,
} from '@playwright/test'
import { ACCEPT } from '../src/api/headers'
import en from '../src/i18n/en.json' with { type: 'json' }
import {
  createStudent,
  createTeacherAndLoginInUi,
  csrfHeaders,
  loginContext,
  loginInUi,
} from './accounts'
import { post } from './itemSetup'

// A student of the real backend with a course and its lessons: a teacher builds them through
// the API, assigns the student and opens the lessons, then the page is logged in as the
// student (the teacher's cookies are gone). For the student lesson specs.

export type SeedItem = {
  type: string
  title?: string | null
  // The payload, or a function that makes it with the teacher's page logged in (an item that
  // needs a file in the library first).
  payload: unknown
}
export type SeedPart = { title: string; items: SeedItem[] }
export type SeedLesson = { title: string; open: boolean; parts: SeedPart[] }

export type Seeded = {
  courseId: string
  courseTitle: string
  // In the order given: the lesson id and the item ids of its parts, in order.
  lessons: { id: string; title: string; itemIds: string[] }[]
  student: { email: string; password: string }
  // The teacher who built the course (the page is logged in as the student, so a spec that
  // needs the teacher logs in with these), and the student's id and name.
  teacher: { email: string; password: string }
  studentId: string
  studentName: string
}

export const COURSE_TITLE = 'English B1'

export const textSegment = (text: string) => ({ type: 'text', text })
export const gapSegment = (...answers: string[]) => ({ type: 'gap', answers })

// "I have a [kitty/cat] and a [dog] near the [mat/rug]." as a gap-fill item of three gaps.
export const colours: SeedItem = {
  type: 'gap-fill',
  title: 'Colours',
  payload: {
    segments: [
      textSegment('I have a '),
      gapSegment('kitty', 'cat'),
      textSegment(' and a '),
      gapSegment('dog'),
      textSegment(' near the '),
      gapSegment('mat', 'rug'),
      textSegment('.'),
    ],
  },
}

export const hello: SeedItem = {
  type: 'theory',
  title: 'Hello',
  payload: { text: 'Say **hello**.' },
}

// The lesson most specs open: a theory item and the gap-fill item of three gaps.
export const greetings: SeedLesson = {
  title: 'Greetings',
  open: true,
  parts: [{ title: 'Warm-up', items: [hello, colours] }],
}

async function headers(page: Page) {
  const cookie = (await page.context().cookies()).find(
    (item) => item.name === 'XSRF-TOKEN',
  )
  expect(cookie, 'the backend sets the XSRF-TOKEN cookie').toBeTruthy()
  return { Accept: ACCEPT, 'X-XSRF-TOKEN': cookie!.value }
}

async function put(page: Page, path: string) {
  const response = await page.request.put(`/api/${path}`, {
    headers: await headers(page),
  })
  expect(response.status(), path).toBe(204)
}

export async function seedStudent(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  lessons: SeedLesson[],
  options: {
    instructionLanguage?: string
    courseTitle?: string
    // The student's name and the course's target language; today's values by default.
    studentName?: string
    targetLanguage?: string | null
  } = {},
): Promise<Seeded> {
  const {
    instructionLanguage = 'en',
    courseTitle = COURSE_TITLE,
    studentName = 'Student Sam',
    targetLanguage = null,
  } = options
  const teacher = await createTeacherAndLoginInUi(
    page,
    playwright,
    baseURL,
    'Anna',
  )
  const course = await post(page, 'teacher/courses', {
    title: courseTitle,
    instructionLanguage,
    targetLanguage,
  })
  const base = `teacher/courses/${course.id}`
  const seeded: Seeded['lessons'] = []
  for (const lesson of lessons) {
    const created = await post(page, `${base}/lessons`, { title: lesson.title })
    const itemIds: string[] = []
    for (const part of lesson.parts) {
      const path = `${base}/lessons/${created.id}/parts`
      const createdPart = await post(page, path, { title: part.title })
      for (const item of part.items) {
        const body: Record<string, unknown> = {
          type: item.type,
          payload:
            typeof item.payload === 'function'
              ? await (item.payload as (page: Page) => Promise<unknown>)(page)
              : item.payload,
        }
        if (item.title) body.title = item.title
        const made = await post(page, `${path}/${createdPart.id}/items`, body)
        // Off the default limit of 3: the specs restart, resubmit and read right answers.
        const unlimited = await page.request.delete(
          `/api/${path}/${createdPart.id}/items/${made.id}/attempts`,
          { headers: await headers(page) },
        )
        expect(unlimited.status(), 'removing the limit').toBe(200)
        itemIds.push(String(made.id))
      }
    }
    seeded.push({ id: String(created.id), title: lesson.title, itemIds })
  }

  const student = await createStudent(playwright, baseURL, teacher, {
    name: studentName,
  })
  const list = await page.request.get('/api/teacher/students?page=0&size=100', {
    headers: { Accept: ACCEPT },
  })
  const { items } = (await list.json()) as {
    items: { id: string; email: string }[]
  }
  const studentId = items.find((item) => item.email === student.email)?.id
  expect(studentId, 'the student is in the teacher list').toBeTruthy()
  await put(page, `${base}/students/${studentId}`)
  for (const [index, lesson] of lessons.entries()) {
    if (lesson.open) {
      await put(
        page,
        `${base}/students/${studentId}/lessons/${seeded[index].id}/access`,
      )
    }
  }

  await page.context().clearCookies()
  await loginInUi(page, student, /\/student$/)
  return {
    courseId: String(course.id),
    courseTitle,
    lessons: seeded,
    student,
    teacher,
    studentId: String(studentId),
    studentName,
  }
}

// The teacher closes a lesson of the seeded student, as a request of its own (the page stays
// logged in as the student): for a lesson the student answered while it was open.
export async function closeLessonForStudent(
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  seed: Seeded,
  lessonIndex: number,
) {
  const context = await loginContext(
    playwright,
    baseURL,
    seed.teacher.email,
    seed.teacher.password,
  )
  const closed = await context.delete(
    `/api/teacher/courses/${seed.courseId}/students/${seed.studentId}/lessons/${seed.lessons[lessonIndex].id}/access`,
    { headers: await csrfHeaders(context) },
  )
  expect(closed.status(), 'closing the lesson').toBe(204)
  await context.dispose()
}

export function lessonUrl(seed: Seeded, index = 0) {
  return `/student/courses/${seed.courseId}/lessons/${seed.lessons[index].id}`
}

// The student's frame reads by itself the running live lesson, at once and then every 15 s
// (web-live-lesson R4), and whether it shows "Dictionary" (web-client R36): a list of the
// requests a page sends leaves those reads out. Matched to the end, so `courses/<id>` stays.
export const isFrameRead = (url: string) =>
  [
    '/api/student/live-session',
    '/api/student/courses',
    '/api/student/vocabulary?kind=ALL&page=0&size=1',
  ].some((read) => url.endsWith(read))

// The student's own requests for a lesson, as 'GET lesson', 'GET answers' and 'PUT answer',
// in the order they are sent.
export function traceCalls(page: Page) {
  const calls: string[] = []
  page.on('request', (request) => {
    const match =
      /\/api\/student\/courses\/[^/]+\/lessons\/[^/]+(\/answers|\/items\/[^/]+\/answer)?$/.exec(
        new URL(request.url()).pathname,
      )
    if (match) {
      const what =
        match[1] === undefined
          ? 'lesson'
          : match[1] === '/answers'
            ? 'answers'
            : 'answer'
      calls.push(`${request.method()} ${what}`)
    }
  })
  return calls
}

// Sends an answer to an item as the student the page is logged in as.
export async function putAnswer(
  page: Page,
  seed: Seeded,
  lessonIndex: number,
  itemId: string,
  answer: string[],
) {
  const response = await page.request.put(
    `/api/student/courses/${seed.courseId}/lessons/${seed.lessons[lessonIndex].id}/items/${itemId}/answer`,
    { headers: await headers(page), data: { answer } },
  )
  expect(response.status(), 'sending an answer').toBe(200)
}

// 25 gaps between short words after a text of 500 letters with no space, in a lesson with a
// 200-character title and a part title of 100 characters, both without a space.
export function longLesson(
  letter: string,
  answers: (index: number) => string[] = (index) => [`a${index}`],
): SeedLesson {
  const segments: unknown[] = [textSegment(letter.repeat(500))]
  for (let index = 1; index <= 25; index++) {
    segments.push(gapSegment(...answers(index)))
    segments.push(textSegment(` word${index} `))
  }
  return {
    title: letter.repeat(200),
    open: true,
    parts: [
      {
        title: letter.repeat(100),
        items: [
          { type: 'gap-fill', title: 'Many gaps', payload: { segments } },
        ],
      },
    ],
  }
}

// Nothing scrolls sideways.
export async function expectNoSideScroll(page: Page, where: string) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        void document.fonts.ready.then(() => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        })
      }),
  )
  const widths = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(widths.scroll, `${where}: scrollWidth`).toBeLessThanOrEqual(
    widths.client,
  )
}

// Widens every glyph of the page, as the wider fonts of another machine do. A constructed
// stylesheet, as the page's content security policy lets no style element in.
export const widenText = (page: Page, spacing: string) =>
  page.evaluate((value) => {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(`* { letter-spacing: ${value} !important; }`)
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
  }, spacing)

// Whether some point of `locator` that lies in the window is the topmost element there, so
// the element is not entirely hidden behind the tab bar or anything else.
export function notHidden(locator: Locator) {
  return locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const x = r.x + Math.min(r.width / 2, 8)
    const top = Math.max(r.top, 0)
    const bottom = Math.min(r.bottom, window.innerHeight)
    for (let y = top + 1; y < bottom; y += 4) {
      const hit = document.elementFromPoint(x, y)
      if (hit !== null && (hit === el || el.contains(hit))) return true
    }
    return false
  })
}

// The result block of an item's form, found by its result line: "Answer again" may follow it.
export function resultBlock(form: Locator) {
  const words = Object.values(en.studentLesson.result).join('|')
  return form.locator(':scope > div').filter({
    has: form.page().locator('p > span', {
      hasText: new RegExp(`^(${words})$`),
    }),
  })
}

// Tab walks the inputs from the first one, and each focused input stays inside the width and
// clear of the tab bar (WCAG 2.4.11), as the page scrolls it into view.
export async function expectTabbedInputsClearOfTabBar(
  page: Page,
  inputs: Locator,
  key: string,
  tabBarLabel: string,
  width: number,
) {
  const count = await inputs.count()
  await inputs.first().click()
  for (let index = 0; index < count; index += 1) {
    if (index > 0) await page.keyboard.press(key)
    const input = inputs.nth(index)
    await expect(input).toBeFocused()
    await expect
      .poll(() => notHidden(input), { message: `input ${index + 1} is hidden` })
      .toBe(true)
    const box = (await input.boundingBox())!
    expect(box.x + box.width, `input ${index + 1}`).toBeLessThanOrEqual(width)
    const bar = (await page
      .getByRole('navigation', { name: tabBarLabel })
      .boundingBox())!
    // WebKit scrolls an input up to a few pixels under the bar: more than half stays clear
    expect(
      box.y + box.height / 2,
      `input ${index + 1} under the bar`,
    ).toBeLessThanOrEqual(bar.y)
  }
}

// A free-text answer of the seeded student, sent as the student the page is logged in as.
export async function putTextAnswer(
  page: Page,
  seed: Seeded,
  itemId: string,
  answer: string,
  lessonIndex = 0,
) {
  const response = await page.request.put(
    `/api/student/courses/${seed.courseId}/lessons/${seed.lessons[lessonIndex].id}/items/${itemId}/answer`,
    { headers: await headers(page), data: { answer } },
  )
  expect(response.status(), 'sending a text answer').toBe(200)
}

// The seeded student's teacher sets a verdict and/or a comment on an answer through the
// teacher endpoints (answers R10, R12), as a request context of its own; returns the instants
// the backend stored.
export async function teacherReview(
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  seed: Seeded,
  itemId: string,
  review: { result?: 'correct' | 'wrong'; comment?: string },
  lessonIndex = 0,
) {
  const context = await loginContext(
    playwright,
    baseURL,
    seed.teacher.email,
    seed.teacher.password,
  )
  const lesson = `/api/teacher/courses/${seed.courseId}/students/${seed.studentId}/lessons/${seed.lessons[lessonIndex].id}`
  const read = async () => {
    const response = await context.get(`${lesson}/answers`, {
      headers: { Accept: ACCEPT },
    })
    expect(response.status(), 'the teacher reads the answers').toBe(200)
    const entries = (await response.json()) as {
      itemId: string
      submittedAt: string
      checkedAt: string | null
      commentedAt: string | null
    }[]
    const entry = entries.find((one) => one.itemId === itemId)
    expect(entry, 'the answer of the item').toBeTruthy()
    return entry!
  }
  const { submittedAt } = await read()
  if (review.result) {
    const response = await context.put(
      `${lesson}/items/${itemId}/answer/verdict`,
      {
        headers: await csrfHeaders(context),
        data: { result: review.result, submittedAt },
      },
    )
    expect(response.status(), 'the verdict').toBe(204)
  }
  if (review.comment !== undefined) {
    const response = await context.put(
      `${lesson}/items/${itemId}/answer/comment`,
      {
        headers: await csrfHeaders(context),
        data: { text: review.comment, submittedAt },
      },
    )
    expect(response.status(), 'the comment').toBe(204)
  }
  const stored = await read()
  await context.dispose()
  return { checkedAt: stored.checkedAt, commentedAt: stored.commentedAt }
}
