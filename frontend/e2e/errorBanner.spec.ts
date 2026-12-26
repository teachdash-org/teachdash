import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import { createTeacherAndLoginInUi, pageOf } from './accounts'
import { settle, stableBox } from './layout'

const problem =
  (status: number, code = 'INTERNAL_ERROR') =>
  (route: Route) =>
    route.fulfill({
      status,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status, code }),
    })
const fail = problem(500)
const gone = problem(404, 'NOT_FOUND')
const answer = (json: unknown) => (route: Route) => route.fulfill({ json })

const course = {
  id: 'c1',
  title: 'English B1',
  instructionLanguage: 'en',
  targetLanguage: null,
}
const student = {
  id: 's1',
  name: 'Anna Smith',
  email: 'anna@example.com',
  timeZone: 'UTC',
  active: true,
  nativeLanguage: 'en',
}

async function actAs(page: Page, role: 'ADMIN' | 'STUDENT') {
  await page.route('**/api/me', (route) =>
    route.fulfill({
      json: {
        id: '1',
        name: 'Anna Smith',
        email: 'anna@example.com',
        role,
        timeZone: 'UTC',
      },
    }),
  )
}

const contentWidth = (node: Element) => {
  const style = getComputedStyle(node)
  return (
    node.getBoundingClientRect().width -
    parseFloat(style.paddingLeft) -
    parseFloat(style.paddingRight) -
    parseFloat(style.borderLeftWidth) -
    parseFloat(style.borderRightWidth)
  )
}

async function noSideScroll(page: Page, site: string) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )
  expect(overflow, `${site}: horizontal scroll`).toBeLessThanOrEqual(0)
}

// The retry banner with the given text: as wide as its column (the content box around the
// banner and its button), the button below it, at its left edge and at its own width.
async function expectFillsColumn(page: Page, site: string, text?: string) {
  const alert = text
    ? page.getByRole('alert').filter({ hasText: text })
    : page.getByRole('alert')
  const button = page.getByRole('button', { name: en.ui.tryAgain })
  await expect(alert, site).toBeVisible()
  await expect(button, site).toBeVisible()
  await settle(page)
  const banner = await stableBox(alert)
  const column = await alert.locator('xpath=../..').evaluate(contentWidth)
  expect.soft(banner.width, `${site}: banner width`).toBeCloseTo(column, 0)
  const retry = await stableBox(button)
  expect
    .soft(retry.y, `${site}: button below`)
    .toBeGreaterThanOrEqual(banner.y + banner.height)
  expect.soft(retry.x, `${site}: button left edge`).toBeCloseTo(banner.x, 0)
  const own = await button.evaluate((node: HTMLElement) => {
    node.style.inlineSize = 'max-content'
    const { width } = node.getBoundingClientRect()
    node.style.inlineSize = ''
    return width
  })
  expect.soft(retry.width, `${site}: button width`).toBeCloseTo(own, 0)
  expect
    .soft(retry.width, `${site}: button not stretched`)
    .toBeLessThan(banner.width)
  await noSideScroll(page, site)
  return banner.width
}

async function expectSameColumn(site: string, first: Locator, other: Locator) {
  const above = await stableBox(first)
  const below = await stableBox(other)
  expect.soft(below.width, `${site}: same width`).toBeCloseTo(above.width, 0)
  expect.soft(below.x, `${site}: same left edge`).toBeCloseTo(above.x, 0)
}

async function teacherSites(page: Page) {
  await page.route('**/api/teacher/courses?*', fail)
  await page.goto('/teacher')
  await expectFillsColumn(page, 'courses')

  // a success banner over a failed list reload
  await page.route('**/api/teacher/courses', answer(course))
  await page.getByRole('button', { name: en.courses.add }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(en.courses.create.titleLabel).fill(course.title)
  await dialog
    .getByLabel(en.courses.create.language, { exact: false })
    .selectOption('en')
  await dialog.getByRole('button', { name: en.courses.create.submit }).click()
  await expect(dialog).toBeHidden()
  const success = page.getByRole('status').filter({ hasText: course.title })
  await expect(success).toBeVisible()
  await expectFillsColumn(page, 'courses under a success banner')
  await expectSameColumn(
    'courses under a success banner',
    success.locator('p'),
    page.getByRole('alert'),
  )
  await page.unrouteAll()

  const coursePage = '**/api/teacher/courses/c1'
  await page.route(coursePage, fail)
  await page.route(`${coursePage}/lessons`, fail)
  await page.route(`${coursePage}/students`, answer([]))
  await page.goto('/teacher/courses/c1')
  const loadError = await expectFillsColumn(page, 'course')
  await page.unrouteAll()

  await page.route(coursePage, gone)
  await page.route(`${coursePage}/lessons`, gone)
  await page.route(`${coursePage}/students`, gone)
  await page.goto('/teacher/courses/c1')
  const notFound = page
    .getByRole('alert')
    .filter({ hasText: en.lessons.courseNotFound })
  await expect(notFound).toBeVisible()
  expect
    .soft((await stableBox(notFound)).width, 'course not found: width')
    .toBeCloseTo(loadError, 0)
  await page.unrouteAll()

  await page.route('**/api/teacher/students?*', answer(pageOf([])))
  await page.route('**/api/teacher/join-link', fail)
  await page.goto('/teacher/students')
  await page.getByRole('button', { name: en.students.joinLink.open }).click()
  await expectFillsColumn(page, 'join-link panel')
  await page.unrouteAll()

  // a failed row action over a failed list reload
  let loads = 0
  await page.route('**/api/teacher/students?*', (route) =>
    loads++ === 0 ? answer(pageOf([student]))(route) : fail(route),
  )
  await page.route('**/api/teacher/students/s1/reset-link', fail)
  await page.goto('/teacher/students')
  await page
    .getByRole('button', {
      name: en.students.resetLink.aria.replace('{{name}}', student.name),
    })
    .click()
  await expect(page.getByRole('alert')).toHaveCount(2)
  const reload = page
    .getByRole('alert')
    .filter({ hasText: en.students.loadFailed })
  await expectFillsColumn(page, 'students', en.students.loadFailed)
  // the row action's alert is in the full-span row after its student, inside the table, and
  // the reload banner is above the table
  const table = page.getByRole('table', { name: en.students.table })
  const follow = table
    .getByRole('row')
    .filter({ hasText: student.email })
    .locator('xpath=following-sibling::tr[1]')
  await expect(follow.getByRole('cell')).toHaveAttribute('colspan', '4')
  await expect(follow.getByRole('alert')).toHaveText(en.errors.INTERNAL_ERROR)
  await expect(table.getByRole('alert')).toHaveCount(1)
  const above = await stableBox(reload)
  expect
    .soft(above.y + above.height, 'reload banner above the list')
    .toBeLessThanOrEqual((await stableBox(table)).y)
  await noSideScroll(page, 'students with two errors')
  await page.unrouteAll()

  await page.route(coursePage, answer(course))
  await page.route(`${coursePage}/students/s1/lessons/l1/answers`, fail)
  await page.route(`${coursePage}/students/s1/answers/unchecked`, answer([]))
  await page.goto('/teacher/courses/c1/students/s1/lessons/l1')
  await expectFillsColumn(page, 'results')
  await page.unrouteAll()

  await page.route(coursePage, fail)
  await page.route(`${coursePage}/**`, fail)
  await page.goto('/teacher/courses/c1/lessons/l1/preview')
  await expectFillsColumn(page, 'lesson preview')
  await page.unrouteAll()
}

async function studentSites(page: Page) {
  await actAs(page, 'STUDENT')
  await page.route('**/api/student/**', fail)
  await page.goto('/student')
  await expectFillsColumn(page, 'cabinet')
  await page.goto('/student/courses/c1')
  await expectFillsColumn(page, 'student course')
  await page.goto('/student/courses/c1/lessons/l1')
  await expectFillsColumn(page, 'student lesson')
  await page.unrouteAll()
}

async function adminSites(page: Page) {
  await actAs(page, 'ADMIN')
  await page.route('**/api/admin/teachers?*', fail)
  await page.goto('/admin')
  await expectFillsColumn(page, 'admin')

  await page.route('**/api/admin/teachers/t1/students', fail)
  await page.goto('/admin/teachers/t1')
  const loadError = await expectFillsColumn(page, 'admin teacher')

  await page.route('**/api/admin/teachers/t1/students', gone)
  await page.goto('/admin/teachers/t1')
  const notFound = page
    .getByRole('alert')
    .filter({ hasText: en.adminTeacher.notFound })
  await expect(notFound).toBeVisible()
  expect
    .soft((await stableBox(notFound)).width, 'teacher not found: width')
    .toBeCloseTo(loadError, 0)
  await page.unrouteAll()
}

for (const width of [1280, 360]) {
  test(`[web-client/R31-S12] A retry banner fills its column at ${width} px`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.slow()
    await page.setViewportSize({ width, height: 800 })
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
    await teacherSites(page)
    await studentSites(page)
    await adminSites(page)
  })
}
