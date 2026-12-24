import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { ACCEPT } from '../src/api/headers'
import {
  chooseLanguage,
  createTeacherAndLoginInUi,
  csrfHeaders,
  loginContext,
  loginInUi,
  pageOf,
} from './accounts'
import { holdAnswers } from './hold'
import { headerBox, stableBox } from './layout'
import { colours, putAnswer, seedStudent, type SeedItem } from './studentSetup'

// The homework counts on the teacher's Students page (web-homework R17).

const animal: SeedItem = {
  type: 'gap-fill',
  title: 'Animal',
  payload: { segments: [{ type: 'gap', answers: ['cat'] }] },
}

const fill = (text: string, name: string) => text.replace('{{name}}', name)

test('[web-homework/R17-S1] One course: the whole count links to the homework list', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a student with two homework on review, against the real backend
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed = await seedStudent(
    page,
    playwright,
    baseURL,
    [
      {
        title: 'Restart',
        open: true,
        parts: [{ title: 'Practice', items: [colours, animal] }],
      },
    ],
    { studentName: 'Anna Smith' },
  )
  const [first, second] = seed.lessons[0].itemIds
  await putAnswer(page, seed, 0, first, ['kitty', 'dog', 'mat'])
  await putAnswer(page, seed, 0, second, ['cat'])
  const teacher = await loginContext(
    playwright,
    baseURL,
    seed.teacher.email,
    seed.teacher.password,
  )
  for (const itemId of [first, second]) {
    const created = await teacher.post(
      `/api/teacher/courses/${seed.courseId}/students/${seed.studentId}/homework`,
      {
        headers: await csrfHeaders(teacher),
        data: { itemIds: [itemId] },
      },
    )
    expect(created.status(), 'creating the homework').toBe(201)
    const { id } = (await created.json()) as { id: string }
    const sent = await page.request.post(`/api/student/homework/${id}/send`, {
      headers: await csrfHeaders(page.request),
    })
    expect(sent.status(), 'sending the homework').toBe(204)
  }
  await teacher.dispose()
  await page.context().clearCookies()
  await loginInUi(page, seed.teacher, /\/teacher$/)
  const me = await page.request.get('/api/me', { headers: { Accept: ACCEPT } })
  const { id: userId } = (await me.json()) as { id: string }

  // when
  await page.goto('/teacher/students')
  const row = page.getByRole('row').filter({ hasText: 'Anna Smith' })
  const link = row.getByRole('link', {
    name: 'Homework waiting: 2, Anna Smith',
    exact: true,
  })

  // then one link with the clock icon, under the email in the name cell
  await expect(link).toHaveText('Homework waiting: 2')
  await expect(row.getByRole('link')).toHaveCount(1)
  await expect(link.locator('svg path')).toHaveAttribute('d', 'M10 6v4l2.5 2')
  await expect(link.locator('svg')).toHaveAttribute('aria-hidden', 'true')
  const nameCell = row.getByRole('cell').first()
  await expect(nameCell.getByRole('link')).toHaveCount(1)
  // the email is a text node beside the marker: its own line box, not its parent's
  const emailBottom = await nameCell
    .getByText(seed.student.email)
    .evaluate((node) => {
      const range = document.createRange()
      range.selectNodeContents(node.firstChild!)
      return range.getBoundingClientRect().bottom
    })
  expect((await stableBox(link)).y).toBeGreaterThanOrEqual(emailBottom)
  const address = `/teacher/courses/${seed.courseId}/students/${seed.studentId}/homework`
  await expect(link).toHaveAttribute('href', address)

  // and the homework page has its heading at once, from the link's state
  const courseStudents: string[] = []
  page.on('request', (request) => {
    if (
      /\/api\/teacher\/courses\/[^/]+\/students$/.test(
        new URL(request.url()).pathname,
      )
    ) {
      courseStudents.push(request.url())
    }
  })
  await link.click()
  await expect(page).toHaveURL(new RegExp(`${address}$`))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Homework for Anna Smith',
  )
  expect(
    await page.evaluate(() => (window.history.state as { usr: unknown }).usr),
  ).toEqual({ studentName: 'Anna Smith', userId })
  await expect(page.getByRole('row')).not.toHaveCount(0)
  expect(courseStudents).toEqual([])
  await page
    .getByRole('link', { name: 'Back: Anna Smith', exact: true })
    .click()
  await expect(page).toHaveURL(
    new RegExp(`/teacher/courses/${seed.courseId}/students/${seed.studentId}$`),
  )
})

const student = (id: string, name: string, email: string) => ({
  id,
  name,
  email,
  timeZone: 'Europe/Moscow',
  active: true,
  nativeLanguage: 'ru',
})

const counts = {
  total: 5,
  students: [
    {
      studentId: '1',
      count: 2,
      courses: [{ courseId: 'c1', courseTitle: 'English B1', count: 2 }],
    },
    {
      studentId: '2',
      count: 3,
      courses: [
        { courseId: 'c1', courseTitle: 'English B1', count: 2 },
        { courseId: 'c2', courseTitle: 'Speaking club', count: 1 },
      ],
    },
  ],
}

async function mockList(page: Page) {
  await page.route('**/api/teacher/students?*', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          json: pageOf([
            student('1', 'Anna Smith', 'anna@example.com'),
            student('2', 'Boris Ivanov', 'boris@example.com'),
          ]),
        })
      : route.fallback(),
  )
}

test('[web-homework/R17-S5] The list does not wait for the counts, and their arrival moves nothing in the header', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await mockList(page)
  const answer = await holdAnswers(page, '**/api/teacher/homework/waiting')

  for (const code of ['en', 'ru'] as const) {
    const copy = code === 'ru' ? ru : en
    await page.setViewportSize({ width: 360, height: 780 })
    if (code === 'ru') await chooseLanguage(page, 'ru')
    for (const width of [360, 320]) {
      // given the list answered and the count request held
      await page.setViewportSize({ width, height: 780 })
      await page.goto('/teacher/students')
      const main = page.getByRole('main')
      const table = page.getByRole('table', { name: copy.students.table })
      await expect(table).toBeVisible()
      const reset = table.getByRole('button', {
        name: fill(copy.students.resetLink.aria, 'Anna Smith'),
      })
      const join = main.getByRole('button', {
        name: copy.students.joinLink.open,
        exact: true,
      })
      const add = main.getByRole('button', {
        name: copy.students.add,
        exact: true,
      })

      // then the page works as it does without counts
      for (const button of [
        join,
        add,
        reset,
        table.getByRole('button', {
          name: fill(copy.students.remove.actionFor, 'Boris Ivanov'),
        }),
      ]) {
        await expect(button).toBeEnabled()
      }
      await add.click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toBeHidden()
      await expect(main.getByText(copy.ui.loading)).toHaveCount(0)
      await expect(table.getByRole('link')).toHaveCount(0)
      const waiting = copy.students.waiting.label.split(':')[0]
      await expect(main.getByText(waiting)).toHaveCount(0)

      // and the header buttons stand on their own line, below the students count
      const count = await stableBox(main.getByText('2', { exact: true }))
      const joinBefore = await stableBox(join)
      const addBefore = await stableBox(add)
      expect(joinBefore.y).toBeGreaterThanOrEqual(count.y + count.height)
      const headerBefore = await headerBox(page)
      await reset.focus()
      const tableBefore = await stableBox(table)

      // when the counts arrive
      await answer(200, counts)
      await expect(
        table.getByRole('link', {
          name: fill(
            copy.students.waiting.labelFor.replace('{{number}}', '2'),
            'Anna Smith',
          ),
        }),
      ).toBeVisible()
      await expect(
        main.getByText(copy.students.waiting.label.replace('{{number}}', '5'), {
          exact: true,
        }),
      ).toBeVisible()

      // then nothing above the rows moved
      expect((await headerBox(page)).height).toBe(headerBefore.height)
      expect(await stableBox(join)).toEqual(joinBefore)
      expect(await stableBox(add)).toEqual(addBefore)
      expect((await stableBox(table)).y).toBe(tableBefore.y)
      await expect(reset).toBeFocused()
      await expect(page.getByRole('alert')).toHaveCount(0)
      for (const status of await page.getByRole('status').allTextContents()) {
        expect(status).toBe('')
      }
    }
  }
})
