import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import {
  createTeacherAndLoginInUi,
  csrfHeaders,
  loginContext,
} from './accounts'
import { colours, seedStudent, type SeedItem } from './studentSetup'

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

test('[web-homework/R14-S5] Cancelling sends nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await page.setViewportSize({ width: 1280, height: 800 })
  await openHomework(page)
  const sends: string[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/send')) sends.push(request.url())
  })
  const input = page.getByRole('textbox').first()
  await input.fill('typed')
  const sendTo = page.getByRole('button', { name: 'Send to Anna' })
  const dialog = page.getByRole('dialog', {
    name: en.homeworkPage.confirm.title,
  })

  for (const cancel of ['keep', 'Escape', 'close']) {
    // given the open confirmation, the safe choice first
    await sendTo.focus()
    await page.keyboard.press('Enter')
    const keep = dialog.getByRole('button', {
      name: en.homeworkPage.confirm.keep,
    })
    await expect(keep, cancel).toBeFocused()

    // when
    if (cancel === 'keep') await keep.click()
    else if (cancel === 'Escape') await page.keyboard.press('Escape')
    else await dialog.getByRole('button', { name: en.ui.closeDialog }).click()

    // then
    await expect(dialog, cancel).toBeHidden()
    await expect(sendTo, cancel).toBeFocused()
    await expect(input, cancel).toHaveValue('typed')
  }
  expect(sends).toEqual([])
})

const animal: SeedItem = {
  type: 'gap-fill',
  title: 'Animal',
  payload: { segments: [{ type: 'gap', answers: ['cat'] }] },
}

test('a homework is saved, sent, returned and sent again', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a new homework of two items, against the real backend
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed = await seedStudent(page, playwright, baseURL, [
    {
      title: 'Practice',
      open: true,
      parts: [{ title: 'Words', items: [colours, animal] }],
    },
  ])
  const [first, second] = seed.lessons[0].itemIds
  const teacher = await loginContext(
    playwright,
    baseURL,
    seed.teacher.email,
    seed.teacher.password,
  )
  const base = `/api/teacher/courses/${seed.courseId}/students/${seed.studentId}/homework`
  const created = await teacher.post(base, {
    headers: await csrfHeaders(teacher),
    data: { itemIds: [first, second] },
  })
  expect(created.status(), 'creating the homework').toBe(201)
  const { id } = (await created.json()) as { id: string }
  await page.goto(`/student/homework/${id}`)

  const gap = (name: string) => page.getByRole('textbox', { name }).first()
  const animalInput = page
    .locator('[data-question]')
    .nth(1)
    .getByRole('textbox')
  const statusLine = (text: string) =>
    page.locator('div[tabindex="-1"]').filter({ hasText: text })
  const save = page.getByRole('button', { name: en.homeworkPage.save })
  const panel = page.getByRole('complementary')
  const sendHomework = async () => {
    await page.getByRole('button', { name: 'Send to Anna' }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: en.homeworkPage.confirm.send })
      .click()
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(statusLine(en.homeworkPage.onReview)).toBeFocused()
    await expect(save).toHaveCount(0)
  }

  // when the student saves one item, leaves a change unsaved in it and sends
  await animalInput.fill('cat')
  await save.nth(1).click()
  await expect(panel).toContainText(en.homeworkPage.state.answered)
  await animalInput.fill('dog')
  await sendHomework()

  // then the page is read-only and shows what was saved
  await expect(animalInput).toHaveValue('cat')
  await expect(animalInput).toBeDisabled()

  // when the teacher returns it, one item done and one to redo
  for (const [itemId, state] of [
    [first, 'redo'],
    [second, 'done'],
  ]) {
    const set = await teacher.put(`${base}/${id}/items/${itemId}/state`, {
      headers: await csrfHeaders(teacher),
      data: { state },
    })
    expect(set.status(), 'setting the state').toBe(204)
  }
  const back = await teacher.post(`${base}/${id}/return`, {
    headers: await csrfHeaders(teacher),
    data: { comment: 'Check the colours' },
  })
  expect(back.status(), 'returning the homework').toBe(204)
  await teacher.dispose()
  await page.reload()

  // then the redo item is marked and editable, the done one read-only
  await expect(page.getByText(en.homeworkPage.returned)).toBeVisible()
  await expect(page.getByText('Check the colours')).toBeVisible()
  await expect(panel).toContainText(en.homeworkPage.state.toRedo)
  await expect(panel).toContainText(en.homeworkPage.state.done)
  await expect(animalInput).toBeDisabled()
  await expect(save).toHaveCount(1)

  // and saved again it is "Redone", and the homework is sent once more
  await gap('Gap 1').fill('cat')
  await save.click()
  await expect(panel).toContainText(en.homeworkPage.state.redone)
  await page.reload()
  await expect(panel).toContainText(en.homeworkPage.state.redone)
  await sendHomework()
  await expect(page.getByText('Check the colours')).toHaveCount(0)
  await expect(gap('Gap 1')).toHaveValue('cat')
})
