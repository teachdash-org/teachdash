import { expect, test } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import { loginInUi } from './accounts'
import { post } from './itemSetup'
import { expectNoSideScroll, greetings, seedStudent } from './studentSetup'

// The teacher's list of a student's homework (web-homework R4) against the real backend; the
// other scenarios of R4 are in src/pages/TeacherHomeworkPage.test.tsx.

// A zone west of UTC, where a date read as an instant would fall on the day before.
test.use({ timezoneId: 'America/New_York' })

test('[web-homework/R4-S5] A browser west of UTC sees the same calendar day', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a `new` homework due on March 20, and the clock at March 20 in New York
  const seed = await seedStudent(page, playwright, baseURL, [greetings])
  await page.context().clearCookies()
  await loginInUi(page, seed.teacher, /\/teacher$/)
  const student = `/teacher/courses/${seed.courseId}/students/${seed.studentId}`
  await post(page, `${student.slice(1)}/homework`, {
    title: 'Week 1',
    dueDate: '2026-03-20',
    itemIds: [seed.lessons[0].itemIds[1]],
  })
  await page.clock.setFixedTime(new Date('2026-03-21T02:00:00Z'))

  // when the list is shown, reached from the lessons page's link
  await page.goto(student)
  await page
    .getByRole('link', { name: en.teacherHomework.link, exact: true })
    .click()
  await expect(
    page.getByRole('heading', { level: 1, name: 'Homework for Student Sam' }),
  ).toBeFocused()

  // then the row shows the same calendar day, not overdue
  const table = page.getByRole('table', {
    name: en.teacherHomework.tableLabel,
  })
  const row = table.getByRole('row').nth(1)
  await expect(row).toContainText('Week 1')
  await expect(row).toContainText('Due March 20, 2026')
  await expect(row).toContainText('1 item')
  await expect(row).not.toContainText('Overdue')
  await expect(row.getByRole('button', { name: 'Edit: Week 1' })).toBeVisible()
  await expectNoSideScroll(page, 'homework list')
})
