import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  chooseLanguage,
  createStudent,
  createTeacherAndLoginInUi,
  fillChecked,
} from './accounts'
import { settle, stableBox, visibleTextRects } from './layout'

// An email no other test, project or run uses.
const uniqueEmail = (who: string) =>
  `e2e-bulk-${who}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`

// The header's "Add several"; then the dialog, with the lines typed and German chosen.
async function fillDialog(page: Page, copy: typeof en, lines: string) {
  await page
    .getByRole('button', { name: copy.students.bulk.open, exact: true })
    .click()
  const dialog = page.getByRole('dialog')
  const field = dialog.getByRole('textbox', {
    name: copy.students.bulk.lines,
    exact: true,
  })
  await fillChecked(field, lines)
  await dialog
    .getByLabel(copy.students.create.nativeLanguage)
    .selectOption('de')
  const submit = dialog.getByRole('button', {
    name: copy.students.bulk.submit,
    exact: true,
  })
  return { dialog, field, submit }
}

async function horizontalOverflow(page: Page, dialog: Locator) {
  await settle(page)
  return [
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
    await dialog.evaluate((node) => node.scrollWidth - node.clientWidth),
  ]
}

// Every visible character of the matched elements is between the edges of the dialog.
async function expectTextInside(dialog: Locator, texts: Locator) {
  const edges = await stableBox(dialog)
  for (const rects of await visibleTextRects(texts)) {
    for (const { left, right } of rects) {
      expect(left).toBeGreaterThanOrEqual(edges.x)
      expect(right).toBeLessThanOrEqual(edges.x + edges.width)
    }
  }
}

async function expectReachable(control: Locator) {
  await control.scrollIntoViewIfNeeded()
  await expect(control).toBeInViewport({ ratio: 0.99 })
}

test('[web-teacher-students/R10-S19] A paste adds three students on the real stack', async ({
  page,
  playwright,
  baseURL,
}) => {
  const teacher = await createTeacherAndLoginInUi(
    page,
    playwright,
    baseURL,
    'Tina',
  )
  // A student whose name sorts before the pasted ones, so "first" is not the list's own order.
  await createStudent(playwright, baseURL, teacher, { name: 'Aaron Earlier' })
  await page.goto('/teacher/students')
  await expect(page.getByText('Aaron Earlier')).toBeVisible()

  // when: names in the reverse of the list's order, in three separator forms
  const { dialog, submit } = await fillDialog(
    page,
    en,
    [
      `Zoe Paste, ${uniqueEmail('zoe')}`,
      `Mia Paste <${uniqueEmail('mia')}>`,
      `Bob Paste\t${uniqueEmail('bob')}`,
    ].join('\n'),
  )
  await submit.click()

  // then
  await expect(
    dialog.getByRole('heading', {
      name: en.students.bulk.result.title
        .replace('{{created}}', '3')
        .replace('{{failed}}', '0'),
      exact: true,
    }),
  ).toBeFocused()
  await expect(dialog.getByText(en.students.bulk.result.response)).toBeVisible()
  await dialog
    .getByRole('button', { name: en.students.bulk.result.close, exact: true })
    .click()
  await expect(dialog).toBeHidden()

  const rows = page
    .getByRole('table', { name: en.students.table })
    .locator('tbody')
    .getByRole('row')
  // Four students and no link row.
  await expect(rows).toHaveCount(4)
  for (const [index, name] of ['Zoe', 'Mia', 'Bob'].entries()) {
    await expect(rows.nth(index)).toContainText(`${name} Paste`)
    await expect(rows.nth(index)).toContainText(en.students.justAdded)
    await expect(rows.nth(index)).toContainText(en.students.inviteNotUsed)
  }
  await expect(rows.nth(3)).toContainText('Aaron Earlier')
  await expect(rows.nth(3)).not.toContainText(en.students.justAdded)
  await expect(page.locator('input[readonly]')).toHaveCount(0)
  await expect(page.locator('body')).not.toContainText('token=')
})

test('[web-teacher-students/R9-S16] The header and the form fit a phone screen', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  const lines = [
    'x'.repeat(320),
    ...Array.from({ length: 11 }, (_, index) => `Line${index + 2}`),
  ].join('\n')
  for (const code of ['en', 'ru'] as const) {
    if (code === 'ru') await chooseLanguage(page, 'ru')
    const copy = code === 'ru' ? ru : en
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/teacher/students')

    // the header buttons wrap, inside the screen, and none touches another
    const boxes = []
    for (const name of [
      copy.students.joinLink.open,
      copy.students.bulk.open,
      copy.students.add,
    ]) {
      boxes.push(
        await stableBox(page.getByRole('button', { name, exact: true })),
      )
    }
    for (const [index, first] of boxes.entries()) {
      expect(first.x).toBeGreaterThanOrEqual(0)
      expect(first.x + first.width).toBeLessThanOrEqual(360)
      for (const second of boxes.slice(index + 1)) {
        const apart =
          first.x + first.width < second.x ||
          second.x + second.width < first.x ||
          first.y + first.height < second.y ||
          second.y + second.height < first.y
        expect(apart).toBe(true)
      }
    }
    expect(new Set(boxes.map((box) => box.y)).size).toBeGreaterThan(1)

    // when
    const { dialog, field, submit } = await fillDialog(page, copy, lines)
    await submit.click()

    // then: ten line messages and the count of the others, under the field
    const messages = dialog.getByRole('listitem')
    await expect(messages).toHaveCount(11)
    await expect(messages.last()).toHaveText(
      copy.students.bulk.check.more.replace('{{count}}', '2'),
    )
    const fieldBox = await stableBox(field)
    expect((await stableBox(messages.first())).y).toBeGreaterThanOrEqual(
      fieldBox.y + fieldBox.height,
    )
    expect(await horizontalOverflow(page, dialog)).toEqual([0, 0])
    await expectTextInside(dialog, messages)

    await expectReachable(field)
    await expectReachable(submit)
    const cancel = dialog.getByRole('button', {
      name: copy.students.create.cancel,
      exact: true,
    })
    await expectReachable(cancel)
    await cancel.click()
    await expect(dialog).toBeHidden()
  }
})

test('[web-teacher-students/R10-S20] The result fits a phone screen', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  const name = 'Anastasia-Maximiliana Konstantinopolskaya-Wolfeschlegelstein'
  const email = 'anastasia.maximiliana.konstantinopolskaya@example.com'
  // The answer is made up, so no account is needed for a line that fails.
  await page.route('**/api/teacher/students/bulk', (route) =>
    route.fulfill({
      json: {
        created: 1,
        failed: 1,
        results: [
          {
            index: 0,
            status: 'created',
            id: '1',
            setPasswordLink: 'https://teachdash.example/set-password#token=x',
          },
          { index: 1, status: 'failed', code: 'ALREADY_ENROLLED' },
        ],
      },
    }),
  )
  for (const code of ['en', 'ru'] as const) {
    if (code === 'ru') await chooseLanguage(page, 'ru')
    const copy = code === 'ru' ? ru : en
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/teacher/students')

    const { dialog, submit } = await fillDialog(
      page,
      copy,
      `Anna Smith, anna@example.com\n${name}, ${email}`,
    )
    await submit.click()

    const table = dialog.getByRole('table', {
      name: copy.students.bulk.result.table,
    })
    const parts = table.locator('tbody td:nth-child(2) > div')
    await expect(parts).toHaveText([name, email, copy.errors.ALREADY_ENROLLED])
    expect(await horizontalOverflow(page, dialog)).toEqual([0, 0])
    expect(
      await parts.evaluateAll((nodes) =>
        nodes.every((node) => node.scrollWidth <= node.clientWidth),
      ),
    ).toBe(true)
    await expectTextInside(dialog, parts)

    // the buttons are stacked, apart from each other and from the table
    const close = dialog.getByRole('button', {
      name: copy.students.bulk.result.close,
      exact: true,
    })
    const retry = dialog.getByRole('button', {
      name: copy.students.bulk.result.retry,
      exact: true,
    })
    const tableBox = await stableBox(table)
    const closeBox = await stableBox(close)
    const retryBox = await stableBox(retry)
    expect(closeBox.y).toBeGreaterThan(tableBox.y + tableBox.height)
    expect(retryBox.y).toBeGreaterThan(closeBox.y + closeBox.height)
    await expectReachable(retry)
    await close.click()
    await expect(dialog).toBeHidden()
  }
})
