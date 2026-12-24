import {
  expect,
  test,
  type Page,
  type PlaywrightWorkerArgs,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import { loginInUi } from './accounts'
import { post } from './itemSetup'
import {
  colours,
  expectNoSideScroll,
  greetings,
  seedStudent,
} from './studentSetup'

// The teacher's list of a student's homework (web-homework R4) and its edit dialog (R5)
// against the real backend; the other scenarios are in src/pages/TeacherHomeworkPage.test.tsx
// and src/pages/EditHomeworkDialog.test.tsx.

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

const twoGaps = {
  title: 'Урок два',
  open: true,
  parts: [
    {
      title: 'Warm-up',
      items: [colours, { ...colours, title: 'Animals' }],
    },
  ],
}

// The teacher on the homework page of one `new` homework of two items.
async function openHomework(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
) {
  const seed = await seedStudent(page, playwright, baseURL, [twoGaps])
  await page.context().clearCookies()
  await loginInUi(page, seed.teacher, /\/teacher$/)
  const student = `/teacher/courses/${seed.courseId}/students/${seed.studentId}`
  await post(page, `${student.slice(1)}/homework`, {
    title: 'Week 1',
    dueDate: '2026-03-20',
    itemIds: seed.lessons[0].itemIds,
  })
  await page.goto(`${student}/homework`)
  return page.getByRole('button', { name: 'Edit: Week 1' })
}

const d = en.teacherHomework.editDialog

test('[web-homework/R5-S5] "Remove" marks an item and "Save" removes it', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog of a homework with two items, against the real backend
  const edit = await openHomework(page, playwright, baseURL)
  await edit.click()
  const dialog = page.getByRole('dialog', { name: d.title })
  await expect(
    dialog.getByRole('textbox', { name: en.homeworkDialog.titleLabel }),
  ).toBeFocused()
  await expectNoSideScroll(page, 'edit dialog')

  // when the first item is marked and the title changed, and saved
  await dialog.getByRole('button', { name: /^Remove item 1:/ }).click()
  await expect(dialog.getByText(d.willRemove)).toBeVisible()
  await expect(
    dialog.getByRole('button', { name: /^Remove item 2:/ }),
  ).toBeDisabled()
  await dialog
    .getByRole('textbox', { name: en.homeworkDialog.titleLabel })
    .fill('Week one')
  await dialog.getByRole('button', { name: d.save }).click()

  // then both are stored: the status, the row and its "Edit" with focus
  await expect(dialog).toBeHidden()
  await expect(page.getByText(en.teacherHomework.saved)).toBeVisible()
  const row = page.getByRole('row').nth(1)
  await expect(row).toContainText('Week one')
  await expect(row).toContainText('1 item')
  await expect(
    page.getByRole('button', { name: 'Edit: Week one' }),
  ).toBeFocused()
})

test('[web-homework/R5-S8] Cancel, the close button and Escape discard the edits', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog with a changed title, in a real browser
  const edit = await openHomework(page, playwright, baseURL)
  const dialog = page.getByRole('dialog', { name: d.title })
  const title = dialog.getByRole('textbox', {
    name: en.homeworkDialog.titleLabel,
  })
  for (const leave of ['Escape', 'Cancel', 'Close']) {
    await edit.click()
    await expect(title).toBeFocused()
    await expect(title).toHaveValue('Week 1')
    await title.fill('Changed')

    // when it is left
    if (leave === 'Escape') await page.keyboard.press('Escape')
    else if (leave === 'Cancel') {
      await dialog.getByRole('button', { name: d.cancel }).click()
    } else {
      await dialog.getByRole('button', { name: en.ui.closeDialog }).click()
    }

    // then it closes and focus is back on "Edit"
    await expect(dialog).toBeHidden()
    await expect(edit).toBeFocused()
  }
})
