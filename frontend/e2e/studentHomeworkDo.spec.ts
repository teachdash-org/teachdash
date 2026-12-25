import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import { createTeacherAndLoginInUi } from './accounts'

const gap = (text: string) => ({
  segments: [{ type: 'text', text }, { type: 'gap' }],
})

function item(id: string) {
  return {
    id,
    type: 'gap-fill',
    title: `Exercise ${id}`,
    content: gap(
      `${'Read the sentence and write the missing word. '.repeat(6)} `,
    ),
    lessonId: '11',
    lessonTitle: 'Past',
    available: true,
    state: 'todo',
    locked: false,
    answer: null,
  }
}

// The signed-in teacher's session is shown as a student with one homework.
async function openHomework(page: Page) {
  await page.route('**/api/me', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          json: {
            id: '1',
            name: 'Anna Smith',
            email: 'anna@example.com',
            role: 'STUDENT',
            timeZone: 'UTC',
          },
        })
      : route.fallback(),
  )
  await page.route('**/api/student/courses', (route) =>
    route.fulfill({ json: [] }),
  )
  await page.route('**/api/student/teachers', (route) =>
    route.fulfill({ json: [] }),
  )
  await page.route('**/api/student/homework/5', (route) =>
    route.fulfill({
      json: {
        id: '5',
        courseId: '7',
        courseTitle: 'English B1',
        teacherName: 'Anna',
        title: 'Week 1',
        instruction: 'Do all of it.',
        dueDate: null,
        status: 'new',
        createdAt: '2026-03-09T12:00:00Z',
        sentAt: null,
        reviewComment: null,
        reviewCommentAt: null,
        items: [item('1'), item('2'), item('3')],
      },
    }),
  )
  await page.goto('/student/homework/5')
  await expect(
    page.getByRole('heading', { level: 1, name: 'Week 1' }),
  ).toBeVisible()
}

test('[web-homework/R13-S13] A panel link goes to its question', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a homework longer than the window
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await page.setViewportSize({ width: 1280, height: 500 })
  await openHomework(page)
  const heading = page.getByRole('heading', { level: 2, name: 'Question 3' })
  await expect(heading).not.toBeInViewport()
  const address = page.url()

  // when
  await page
    .getByRole('complementary')
    .getByRole('link', {
      name: `Question 3 ${en.homeworkPage.state.notAnswered}`,
    })
    .click()

  // then
  await expect(heading).toBeFocused()
  await expect(heading).toBeInViewport({ ratio: 1 })
  expect(page.url()).toBe(address)
})

test('[web-homework/R13-S25] The panel is beside the text or behind a disclosure', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await page.setViewportSize({ width: 1280, height: 500 })
  await openHomework(page)
  const panel = page.getByRole('complementary')
  const answers = panel.getByRole('heading', {
    name: en.homeworkPage.answers,
  })
  const whenSend = panel.getByRole('heading', {
    name: en.homeworkPage.whenSend.title,
  })
  const disclosure = panel.getByRole('button', {
    name: en.homeworkPage.answers,
  })
  const links = panel.getByRole('link')
  const first = page.getByRole('heading', { level: 2, name: 'Question 1' })

  // then wide: beside the text, the list under its heading with no button
  for (const width of [1280, 1024]) {
    await page.setViewportSize({ width, height: 500 })
    await expect(answers).toBeVisible()
    await expect(links).toHaveCount(3)
    await expect(disclosure).toBeHidden()
    const text = (await first.boundingBox())!
    const top = (await answers.boundingBox())!
    expect(top.x).toBeGreaterThan(text.x + 300)
    expect((await whenSend.boundingBox())!.y).toBeGreaterThan(
      (await links.last().boundingBox())!.y,
    )
  }

  // and it stays in view while the text scrolls
  await page
    .getByRole('button', { name: 'Send to Anna' })
    .scrollIntoViewIfNeeded()
  await page.mouse.wheel(0, 2000)
  await expect(answers).toBeInViewport()
  await expect(whenSend).toBeInViewport()

  // and narrow: under the text, behind a button that opens and closes the list
  await page.setViewportSize({ width: 800, height: 700 })
  await expect(disclosure).toBeVisible()
  await expect(answers).toBeHidden()
  await expect(disclosure).toHaveAttribute('aria-expanded', 'false')
  await expect(disclosure).toHaveAttribute('aria-controls', /.+/)
  await expect(links.first()).toBeHidden()
  await disclosure.scrollIntoViewIfNeeded()
  expect((await disclosure.boundingBox())!.y).toBeGreaterThan(
    (await first.boundingBox())!.y,
  )
  await disclosure.click()
  await expect(disclosure).toHaveAttribute('aria-expanded', 'true')
  await expect(links).toHaveCount(3)
  await expect(links.first()).toBeVisible()
  await expect(whenSend).toBeVisible()
  await disclosure.click()
  await expect(links.first()).toBeHidden()
})
