import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { createTeacherAndLoginInUi } from './accounts'
import { holdRequest } from './hold'
import { expectInert, settle, stableBox } from './layout'

async function mockCoursePage(page: Page) {
  await page.route('**/api/teacher/courses/c1/students', (route) =>
    route.fulfill({
      json: [
        { id: 's1', name: 'Anna Smith', assignedAt: '2026-12-01T10:00:00Z' },
      ],
    }),
  )
  await page.route('**/api/teacher/courses/c1', (route) =>
    route.fulfill({
      json: {
        id: 'c1',
        title: 'English B1',
        instructionLanguage: 'en',
        targetLanguage: null,
      },
    }),
  )
  await page.route('**/api/teacher/courses/c1/lessons', (route) =>
    route.fulfill({ json: [{ id: 'l1', title: 'Greetings', position: 1 }] }),
  )
  await page.route('**/api/teacher/students?*', (route) =>
    route.fulfill({
      json: {
        items: [
          {
            id: 's2',
            name: 'Boris Ivanov',
            email: 'boris@example.com',
            timeZone: 'UTC',
          },
        ],
        total: 1,
      },
    }),
  )
}

test('[web-course-students/R1-S12] A second Escape leaves the page usable', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockCoursePage(page)
  await page.goto('/teacher/courses/c1')
  const assign = page.getByRole('button', { name: en.courseStudents.assign })
  for (const dialogOf of [
    () => assign.click(),
    () =>
      page
        .getByRole('button', {
          name: `${en.courseStudents.unassign.action}: Anna Smith`,
        })
        .click(),
  ]) {
    await dialogOf()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  }
  await assign.click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('[web-course-students/R1-S18] The page behind the busy assign dialog is inert', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockCoursePage(page)
  await page.route('**/api/teacher/courses/c1/students/*', (route) =>
    route.fulfill({ status: 204 }),
  )
  await page.goto('/teacher/courses/c1')
  const assign = page.getByRole('button', { name: en.courseStudents.assign })
  const lesson = page.getByRole('button', {
    name: `${en.lessons.rename.action}: Greetings`,
  })
  const behind = [
    assign,
    page.getByRole('button', {
      name: `${en.courseStudents.unassign.action}: Anna Smith`,
    }),
    lesson,
  ]
  for (const button of behind) {
    await button.focus()
    await expect(button).toBeFocused()
  }

  // the re-read of the assigned list is held after the PUT has answered
  const reread = await holdRequest(
    page,
    '**/api/teacher/courses/c1/students',
    'GET',
  )
  await assign.click()
  const dialog = page.getByRole('dialog')
  await dialog
    .getByLabel(en.courseStudents.assignDialog.field)
    .selectOption({ label: 'Boris Ivanov' })
  const requested = page.waitForRequest(
    (request) =>
      request.method() === 'GET' && request.url().endsWith('/c1/students'),
  )
  await dialog
    .getByRole('button', { name: en.courseStudents.assignDialog.submit })
    .click()
  await requested

  await expect(
    dialog.getByRole('button', {
      name: en.courseStudents.assignDialog.submitting,
    }),
  ).toBeVisible()
  await expect(
    dialog.getByRole('button', {
      name: en.courseStudents.assignDialog.cancel,
    }),
  ).toBeDisabled()
  await expect(
    dialog.getByRole('button', { name: en.ui.closeDialog }),
  ).toBeDisabled()
  // the dialog reopens itself after a close, so `open` alone cannot show that Escape did nothing
  await dialog.evaluate((element) => {
    element.dataset.closes = '0'
    element.addEventListener('close', () => {
      element.dataset.closes = String(Number(element.dataset.closes) + 1)
    })
  })
  // one Escape only: Chrome closes on a second one, and the busy dialog then reopens itself
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveJSProperty('open', true)
  await expect(dialog).toHaveAttribute('data-closes', '0')
  for (const button of behind) {
    await expectInert(button)
  }
  await expect(dialog).toHaveAttribute('data-closes', '0')

  reread.release()
  await expect(dialog).toHaveCount(0)
  // the failed re-read puts focus on "Try again" after the dialog leaves the DOM: wait,
  // or it takes back the next focus
  await expect(page.getByRole('button', { name: en.ui.tryAgain })).toBeFocused()
  await lesson.focus()
  await expect(lesson).toBeFocused()
})

// The dialog's height and the tops of its title and foot buttons, with the gap under the
// field's space (the first element of the body) to the first foot button.
async function assignGeometry(page: Page, buttons: string[]) {
  await settle(page)
  const dialog = page.getByRole('dialog')
  const [first, second] = buttons.map((name) =>
    dialog.getByRole('button', { name, exact: true }),
  )
  const space = await stableBox(dialog.locator('form > :first-child'))
  const firstBox = await stableBox(first)
  return {
    height: (await stableBox(dialog)).height,
    title: (await stableBox(dialog.getByRole('heading'))).y,
    first: firstBox.y,
    second: (await stableBox(second)).y,
    gap: firstBox.y - (space.y + space.height),
  }
}

for (const width of [1280, 360]) {
  for (const [language, texts] of Object.entries({ en, ru })) {
    test(`[web-course-students/R1-S10] The assign dialog keeps its height and foot at ${width} px in ${language}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
      await mockCoursePage(page)
      // the first read of the student list is held, then fails; the retry succeeds
      let release: () => void = () => undefined
      const gate = new Promise<void>((resolve) => {
        release = resolve
      })
      let reads = 0
      await page.route('**/api/teacher/students?*', async (route) => {
        if (reads++ > 0) {
          await route.fallback()
          return
        }
        await gate
        await route.fulfill({
          status: 500,
          contentType: 'application/problem+json',
          body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
        })
      })
      await page.evaluate(
        (value) => localStorage.setItem('teachdash.lang', value),
        language,
      )
      await page.goto('/teacher/courses/c1')
      await page
        .getByRole('button', { name: texts.courseStudents.assign })
        .click()
      const dialog = page.getByRole('dialog')
      const copy = texts.courseStudents.assignDialog

      await expect(dialog.getByText(texts.ui.loading)).toBeVisible()
      const loading = await assignGeometry(page, [copy.cancel, copy.submit])
      release()
      const alert = dialog.getByRole('alert')
      await expect(alert).toBeVisible()
      const failed = await assignGeometry(page, [
        copy.cancel,
        texts.ui.tryAgain,
      ])
      const banner = await stableBox(alert)
      const body = await stableBox(dialog.locator('form'))
      expect
        .soft(banner.width, 'banner fills the body')
        .toBeCloseTo(body.width, 0)
      await dialog.getByRole('button', { name: texts.ui.tryAgain }).click()
      const select = dialog.getByLabel(copy.field)
      await expect(select).toBeFocused()
      const ready = await assignGeometry(page, [copy.cancel, copy.submit])

      for (const [state, geometry] of Object.entries({ failed, ready })) {
        for (const key of ['height', 'title', 'first', 'second'] as const) {
          expect
            .soft(geometry[key], `${state}: ${key} as while loading`)
            .toBeCloseTo(loading[key], 0)
        }
      }
      for (const [state, { gap }] of Object.entries({
        loading,
        failed,
        ready,
      })) {
        expect.soft(gap, `${state}: gap to the foot`).toBeCloseTo(20, 0)
      }
      const selectBox = await stableBox(select)
      expect
        .soft(
          ready.first - (selectBox.y + selectBox.height),
          'ready: gap from the select to the foot',
        )
        .toBeCloseTo(20, 0)
    })
  }
}

for (const width of [1280, 360]) {
  test(`[web-course-students/R1-S8] The student field stays in place when its error appears at ${width} px`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the assign dialog with the select ready and nothing chosen
    await page.setViewportSize({ width, height: 800 })
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
    await mockCoursePage(page)
    await page.goto('/teacher/courses/c1')
    await page.getByRole('button', { name: en.courseStudents.assign }).click()
    const dialog = page.getByRole('dialog')
    const copy = en.courseStudents.assignDialog
    const select = dialog.getByLabel(copy.field)
    await expect(select).toBeFocused()
    const label = dialog.locator('label').filter({ hasText: copy.field })
    const offsets = async () => {
      await settle(page)
      const top = (await stableBox(dialog)).y
      return {
        label: (await stableBox(label)).y - top,
        select: (await stableBox(select)).y - top,
      }
    }
    const before = await offsets()

    // when the teacher assigns with nothing chosen
    await dialog.getByRole('button', { name: copy.submit }).click()
    await expect(select).toHaveAttribute('aria-invalid', 'true')

    // then the label and the select are where they were in the dialog
    const after = await offsets()
    expect.soft(after.label, 'label').toBeCloseTo(before.label, 0)
    expect(after.select, 'select').toBeCloseTo(before.select, 0)
  })
}
