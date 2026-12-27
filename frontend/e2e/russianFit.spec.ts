import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  createTeacherAndLoginInUi,
  fillChecked,
  fillLoginForm,
  loginAsAdminInUi,
  pageOf,
  tabKey,
  usableLink,
} from './accounts'
import { holdRequest } from './hold'
import { fieldMessage, settle, stableBox, visibleTextRects } from './layout'
import { goOnline, trackOnlineListeners } from './online'
import {
  expectNoSideScroll,
  expectTabbedInputsClearOfTabBar,
  gapSegment,
  lessonUrl,
  longLesson,
  putAnswer,
  seedStudent,
  textSegment,
} from './studentSetup'

// The courses list (a GET with a query) and a create (a POST without one) share a handler.
const coursesRoute = (url: URL) => url.pathname === '/api/teacher/courses'

const STORAGE_KEY = 'teachdash.lang'

async function useRussian(page: Page) {
  await page.evaluate(([key]) => localStorage.setItem(key, 'ru'), [STORAGE_KEY])
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru')
}

// Nothing scrolls sideways and no element is wider than the viewport.
async function expectFits(page: Page, where: string) {
  await settle(page)
  const result = await page.evaluate(() => {
    const root = document.documentElement
    const wide = Array.from(document.body.querySelectorAll('*'))
      .filter((el) => el.tagName !== 'OPTION')
      .filter((el) => el.getBoundingClientRect().width > root.clientWidth)
      .map((el) => `${el.tagName.toLowerCase()}.${el.className}`)
    return { scroll: root.scrollWidth, client: root.clientWidth, wide }
  })
  expect(result.scroll, `${where}: scrollWidth`).toBeLessThanOrEqual(
    result.client,
  )
  expect(result.wide, `${where}: elements wider than the viewport`).toEqual([])
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function problem(status: number, code: string) {
  return {
    status,
    contentType: 'application/problem+json',
    body: JSON.stringify({ status, code }),
  }
}

test('[web-client/R15-S6] Russian pages fit a phone screen: login, set-password, not found and the login banners', async ({
  page,
}) => {
  await usableLink(page)
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/login')
  await useRussian(page)
  await expect(
    page.getByRole('heading', { name: ru.login.title }),
  ).toBeVisible()
  await expectFits(page, 'login')

  await page.goto('/set-password#token=abc')
  await expect(
    page.getByRole('heading', { name: ru.setPassword.title }),
  ).toBeVisible()
  const password = page.getByLabel(ru.setPassword.password, { exact: true })
  await password.fill('short')
  const hint = await fieldMessage(password)
  await expect(hint).toHaveText(ru.password.tooShort)
  await expect(hint).toBeVisible()
  await expectFits(page, 'set-password with a hint')

  await page.goto('/set-password')
  await expect(page.getByText(ru.setPassword.incompleteLink)).toBeVisible()
  await expectFits(page, 'set-password, incomplete link')

  await page.goto('/nowhere')
  await expect(
    page.getByRole('heading', { name: ru.notFound.title }),
  ).toBeVisible()
  await expectFits(page, 'not found')

  // a dead link and a failed check show a message in place of the form
  for (const [status, code, message] of [
    [410, 'LINK_INVALID', ru.errors.LINK_INVALID],
    [500, 'INTERNAL_ERROR', ru.errors.INTERNAL_ERROR],
  ] as const) {
    await page.route('**/api/password-links/check', (route) =>
      route.fulfill(problem(status, code)),
    )
    await page.goto('/set-password#token=abc')
    await expect(page.getByRole('alert')).toHaveText(message)
    await expect(
      page.getByLabel(ru.setPassword.password, { exact: true }),
    ).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: ru.ui.tryAgain }),
    ).toHaveCount(status === 410 ? 0 : 1)
    await expectFits(page, `set-password, check ${status}`)
    // a full load for the next link: from here, the same URL would change the fragment only
    await page.goto('about:blank')
  }

  // the server cannot be reached: the session check answers, the check on `online` fails
  let calls = 0
  await page.route('**/api/me', (route) =>
    ++calls === 1
      ? route.fulfill(problem(401, 'UNAUTHENTICATED'))
      : route.abort(),
  )
  await trackOnlineListeners(page)
  await page.goto('/login')
  await expect(page.getByLabel(ru.login.email)).toBeVisible()
  await goOnline(page)
  await expect(page.getByRole('alert')).toHaveText(ru.login.unreachable)
  await expectFits(page, 'login, unreachable banner')
  await page.unroute('**/api/me')
})

test('Russian startup alert wraps alongside the icon at 360 px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.addInitScript(
    (key) => localStorage.setItem(key, 'ru'),
    STORAGE_KEY,
  )
  await page.route('**/api/me', (route) =>
    route.fulfill(problem(500, 'INTERNAL_ERROR')),
  )
  await page.goto('/teacher')

  const alert = page.getByRole('main').getByRole('alert')
  await expect(alert).toHaveText(ru.startup.error)
  await expectFits(page, 'guarded startup alert')
  await settle(page)
  const layout = await alert.evaluate((banner) => {
    const icon = banner.querySelector('svg')!.getBoundingClientRect()
    const message = banner.querySelector('span')!
    const text = message.getBoundingClientRect()
    const lineHeight = Number.parseFloat(getComputedStyle(message).lineHeight)
    const range = document.createRange()
    range.selectNodeContents(message)
    return {
      firstLineCenter: text.top + lineHeight / 2,
      iconCenter: icon.top + icon.height / 2,
      iconToTextGap: text.left - icon.right,
      lineCount: range.getClientRects().length,
      textFits: message.scrollWidth <= message.clientWidth,
    }
  })
  expect(layout.lineCount).toBeGreaterThan(1)
  expect(layout.textFits).toBe(true)
  expect(layout.iconToTextGap).toBeGreaterThan(0)
  expect(Math.abs(layout.iconCenter - layout.firstLineCenter)).toBeLessThan(1)
})

test('[web-client/R15-S6] Russian pages fit a phone screen: the Courses page, its dialogs and Profile', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await createTeacherAndLoginInUi(
    page,
    playwright,
    baseURL,
    'Анна Владимировна Петрова-Сидорова',
  )
  await useRussian(page)
  await expect(
    page.getByRole('heading', { name: ru.rail.courses }),
  ).toBeVisible()
  await expectFits(page, 'Courses page')

  // a 200-letter title, a course with a target language, both dialogs with their errors
  const created: Array<[number, unknown]> = [
    [
      400,
      {
        status: 400,
        code: 'VALIDATION_FAILED',
        errors: [
          { field: 'title', code: 'REQUIRED' },
          { field: 'instructionLanguage', code: 'REQUIRED' },
        ],
      },
    ],
    [409, { status: 409, code: 'COURSE_LIMIT_REACHED' }],
  ]
  await page.route(coursesRoute, (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      return route.fulfill({
        json: pageOf([
          {
            id: '1',
            title: 'Я'.repeat(200),
            instructionLanguage: 'ru',
            targetLanguage: null,
          },
          {
            id: '2',
            title: 'Чтение',
            instructionLanguage: 'ru',
            targetLanguage: 'de',
          },
        ]),
      })
    }
    const [status, body] = created.shift() ?? created[0]
    return route.fulfill({
      status,
      contentType: 'application/problem+json',
      body: JSON.stringify(body),
    })
  })
  await page.route('**/api/teacher/courses/1', (route) =>
    route.fulfill({
      status: 409,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        status: 409,
        code: 'TITLE_TAKEN',
        errors: [{ field: 'title', code: 'TITLE_TAKEN' }],
      }),
    }),
  )
  await page.reload()
  await expect(
    page.getByRole('table', { name: ru.courses.tableLabel }),
  ).toBeVisible()
  await expectFits(page, 'Courses page with a long title')
  await page.getByRole('button', { name: ru.courses.add }).click()
  const courseDialog = page.getByRole('dialog')
  await expectFits(page, 'create course dialog')
  await courseDialog
    .getByRole('button', { name: ru.courses.create.submit })
    .click()
  await expect(
    courseDialog.getByText(ru.courses.errors.languageRequired),
  ).toBeVisible()
  await expectFits(page, 'create course dialog with errors')
  await courseDialog
    .getByRole('button', { name: ru.courses.create.submit })
    .click()
  await expect(
    courseDialog.getByText(ru.errors.COURSE_LIMIT_REACHED),
  ).toBeVisible()
  await expectFits(page, 'create course dialog with the limit banner')
  await courseDialog
    .getByRole('button', { name: ru.courses.create.cancel })
    .click()
  await page
    .getByRole('button', { name: new RegExp(`^${ru.courses.rename.action}:`) })
    .first()
    .click()
  await courseDialog
    .getByRole('button', { name: ru.courses.rename.submit, exact: true })
    .click()
  await expect(
    courseDialog.getByText(ru.courses.errors.titleTaken),
  ).toBeVisible()
  await expectFits(page, 'rename course dialog with TITLE_TAKEN')
  await courseDialog
    .getByRole('button', { name: ru.courses.create.cancel })
    .click()

  // the delete dialog of the long title, with its count
  await page.route('**/api/teacher/courses/1/delete-impact', (route) =>
    route.fulfill({ json: { affectedStudents: 5 } }),
  )
  await page
    .getByRole('button', { name: new RegExp(`^${ru.courses.delete.action}:`) })
    .first()
    .click()
  await expect(courseDialog.getByRole('status')).toContainText('5')
  await expectFits(page, 'delete course dialog')
  await courseDialog
    .getByRole('button', { name: ru.courses.delete.cancel })
    .click()
  await expect(courseDialog).toBeHidden()
  await page.unroute('**/api/teacher/courses/1/delete-impact')
  await page.unroute(coursesRoute)
  await page.unroute('**/api/teacher/courses/1')

  await page.goto('/nowhere')
  await expect(
    page.getByRole('heading', { name: ru.notFound.title }),
  ).toBeVisible()
  await expect(
    page.getByRole('navigation', { name: ru.rail.label }),
  ).toBeVisible()
  await expectFits(page, 'not found, signed in')

  await page.goto('/profile')
  await expect(
    page.getByRole('heading', { name: ru.profile.title }),
  ).toBeVisible()
  await expectFits(page, 'profile')

  await page.route('**/api/me', (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill(problem(400, 'VALIDATION_FAILED'))
      : route.continue(),
  )
  await page.getByRole('button', { name: ru.profile.save }).click()
  await expect(page.getByText(ru.profile.validationFailedTeacher)).toBeVisible()
  await expectFits(page, 'profile validation banner')

  await page.route('**/api/me/password', (route) =>
    route.fulfill(problem(403, 'WRONG_PASSWORD')),
  )
  await page
    .getByLabel(ru.profile.currentPassword, { exact: true })
    .fill('wrong-password')
  await page
    .getByLabel(ru.profile.newPassword, { exact: true })
    .fill('new-password-1')
  await page
    .getByLabel(ru.profile.repeatPassword, { exact: true })
    .fill('new-password-1')
  await page.getByRole('button', { name: ru.profile.changePassword }).click()
  await expect(page.getByText(ru.profile.wrongPassword)).toBeVisible()
  await expectFits(page, 'profile wrong password banner')
  await page.unroute('**/api/me/password')
  await page.route('**/api/me/password', (route) =>
    route.fulfill(problem(400, 'VALIDATION_FAILED')),
  )
  await page.getByLabel(ru.profile.currentPassword, { exact: true }).fill('x')
  await page
    .getByLabel(ru.profile.newPassword, { exact: true })
    .fill('new-password-1')
  await page
    .getByLabel(ru.profile.repeatPassword, { exact: true })
    .fill('new-password-1')
  await page.getByRole('button', { name: ru.profile.changePassword }).click()
  await expect(
    page.getByText(ru.profile.passwordValidationFailed),
  ).toBeVisible()
  await expectFits(page, 'profile password validation banner')
})

test('[web-client/R15-S6] Russian pages fit a phone screen: the course page and its dialogs', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Анна')
  await useRussian(page)
  const longTitle = 'Я'.repeat(200)
  await page.route('**/api/teacher/courses/c1/students', (route) =>
    route.fulfill({ json: [] }),
  )
  await page.route('**/api/teacher/courses/c1', (route) =>
    route.fulfill({
      json: {
        id: 'c1',
        title: 'Английский язык для начинающих',
        instructionLanguage: 'ru',
        targetLanguage: null,
      },
    }),
  )
  await page.route('**/api/teacher/courses/c1/lessons', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          json: [
            { id: 'l1', title: longTitle, position: 1 },
            { id: 'l2', title: 'На рынке', position: 2 },
          ],
        })
      : route.fulfill({
          status: 409,
          contentType: 'application/problem+json',
          body: JSON.stringify({ status: 409, code: 'LESSON_LIMIT_REACHED' }),
        }),
  )
  // The delete dialog's affected-student count: no student, so the dialog looks as before.
  await page.route('**/delete-impact', (route) =>
    route.fulfill({ json: { affectedStudents: 0 } }),
  )
  await page.goto('/teacher/courses/c1')
  await expect(
    page.getByRole('table', { name: ru.lessons.tableLabel }),
  ).toBeVisible()
  await expectFits(page, 'course page')

  await page.getByRole('button', { name: ru.lessons.add }).click()
  const dialog = page.getByRole('dialog')
  await expectFits(page, 'create lesson dialog')
  await dialog.getByLabel(ru.lessons.create.titleLabel).fill('Урок')
  await dialog.getByRole('button', { name: ru.lessons.create.submit }).click()
  await expect(dialog.getByText(ru.errors.LESSON_LIMIT_REACHED)).toBeVisible()
  await expectFits(page, 'create lesson dialog with the limit banner')
  await dialog.getByRole('button', { name: ru.lessons.create.cancel }).click()

  await page
    .getByRole('button', {
      name: `${ru.lessons.rename.action}: ${longTitle}`,
    })
    .click()
  await expectFits(page, 'rename lesson dialog')
  await dialog.getByRole('button', { name: ru.lessons.create.cancel }).click()

  await page
    .getByRole('button', { name: `${ru.lessons.delete.action}: ${longTitle}` })
    .click()
  await expectFits(page, 'delete lesson dialog')
  await expect(
    dialog.getByRole('button', { name: ru.lessons.delete.cancel }),
  ).toBeVisible()
})

test('[web-client/R15-S6] Russian pages fit a phone screen: the lesson page and its dialogs', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Анна')
  await useRussian(page)
  const longTitle = 'Я'.repeat(200)
  await page.route('**/api/teacher/courses/c1/students', (route) =>
    route.fulfill({ json: [] }),
  )
  await page.route('**/api/teacher/courses/c1', (route) =>
    route.fulfill({
      json: {
        id: 'c1',
        title: 'Английский язык для начинающих',
        instructionLanguage: 'ru',
        targetLanguage: null,
      },
    }),
  )
  await page.route('**/api/teacher/courses/c1/lessons', (route) =>
    route.fulfill({ json: [{ id: 'l1', title: longTitle, position: 1 }] }),
  )
  // Every part holds no items (the page asks for each part's items).
  await page.route(
    '**/api/teacher/courses/c1/lessons/*/parts/*/items',
    (route) => route.fulfill({ json: [] }),
  )
  await page.route('**/api/teacher/courses/c1/lessons/l1/parts', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          json: [
            { id: 'p1', title: longTitle, position: 1 },
            { id: 'p2', title: 'Диалоги', position: 2 },
          ],
        })
      : route.fulfill(problem(409, 'PART_LIMIT_REACHED')),
  )
  // The delete dialog's affected-student count: no student, so the dialog looks as before.
  await page.route('**/delete-impact', (route) =>
    route.fulfill({ json: { affectedStudents: 0 } }),
  )
  await page.goto('/teacher/courses/c1/lessons/l1')
  await expect(
    page.getByRole('list', { name: ru.parts.listLabel }),
  ).toBeVisible()
  await expectFits(page, 'lesson page')

  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: ru.parts.add }).click()
  await expectFits(page, 'create part dialog')
  await dialog.getByLabel(ru.parts.create.titleLabel).fill('Часть')
  await dialog.getByRole('button', { name: ru.parts.create.submit }).click()
  await expect(dialog.getByText(ru.errors.PART_LIMIT_REACHED)).toBeVisible()
  await expectFits(page, 'create part dialog with the limit banner')
  await dialog.getByRole('button', { name: ru.parts.create.cancel }).click()

  await page
    .getByRole('list', { name: ru.parts.listLabel })
    .getByRole('button', { name: `${ru.parts.rename.action}: ${longTitle}` })
    .click()
  await expectFits(page, 'rename part dialog')
  await dialog.getByRole('button', { name: ru.parts.create.cancel }).click()

  await page
    .getByRole('button', { name: `${ru.parts.delete.action}: ${longTitle}` })
    .click()
  await expectFits(page, 'delete part dialog')
  await expect(
    dialog.getByRole('button', { name: ru.parts.delete.cancel }),
  ).toBeVisible()
})

test('[web-content-items/R2-S19] The Russian picker and its limit banner fit at 360 px and at 1280 px: no clipping, no horizontal scroll, the banner inside the panel', async ({
  page,
  playwright,
  baseURL,
}) => {
  // 1220 high, not 800: the ninth to the fifteenth entry make the panel taller (#766,
  // ui-item-reorder: 765.3 px with the limit banner, measured on macOS, 19 px under the 800;
  // ui-item-sort: the tenth entry, raised by 70 again from 870; ui-item-word-box: the eleventh
  // entry, raised by 70 again; ui-item-link: the thirteenth, raised by 70 again from 1010; with the banner it is 978 px
  // on macOS, about 1027 on Linux; ui-item-embed: the fourteenth, raised by 70 from 1080; with the
  // banner it is 1043 px on macOS, about 1094 on Linux; ui-item-label-pictures: the fifteenth, 49 px,
  // raised by 70 from 1150; ui-image: the sixteenth entry, raised by 80 to 1300; ui-item-audio: the seventeenth entry adds 67 px (measured, its description wraps to two lines; the panel is 1084 px on macOS), raised by 80 to 1380; ui-item-photo-answer: the nineteenth entry adds about 67 px, so raised by 100 to 1480)
  // ui-term-list: the twentieth entry, "Term list", so both heights are raised by 70
  await page.setViewportSize({ width: 360, height: 1550 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Анна')
  await useRussian(page)
  await page.route('**/api/teacher/courses/c1/students', (route) =>
    route.fulfill({ json: [] }),
  )
  await page.route('**/api/teacher/courses/c1', (route) =>
    route.fulfill({
      json: {
        id: 'c1',
        title: 'Английский язык для начинающих',
        instructionLanguage: 'ru',
        targetLanguage: null,
      },
    }),
  )
  await page.route('**/api/teacher/courses/c1/lessons', (route) =>
    route.fulfill({ json: [{ id: 'l1', title: 'Приветствия', position: 1 }] }),
  )
  await page.route('**/api/teacher/courses/c1/lessons/l1/parts', (route) =>
    route.fulfill({ json: [{ id: 'p1', title: 'Диалоги', position: 1 }] }),
  )
  await page.route(
    '**/api/teacher/courses/c1/lessons/l1/parts/p1/items',
    (route) =>
      route.request().method() === 'POST'
        ? route.fulfill(problem(409, 'ITEM_LIMIT_REACHED'))
        : route.fulfill({ json: [] }),
  )
  await page.goto('/teacher/courses/c1/lessons/l1')

  for (const width of [360, 1280]) {
    // ui-item-photo-answer: the nineteenth entry adds about 67 px, so raised by 100 to 1640
    await page.setViewportSize({ width, height: 1710 })
    const add = page.getByRole('button', { name: ru.items.add })
    await expect(add).toBeVisible()
    await add.click()
    const list = page.getByRole('list', { name: ru.items.picker.label })
    const entries = list.getByRole('button')
    const entry = entries.first()
    await expect(entry).toContainText(ru.items.types.theory.full)
    await expect(entry).toContainText(ru.items.types.theory.description)
    await expect(entries.nth(1)).toContainText(ru.items.types.image.full)
    await expect(entries.nth(1)).toContainText(ru.items.types.image.description)
    await expect(entries.nth(2)).toContainText(ru.items.types.audio.full)
    await expect(entries.nth(2)).toContainText(ru.items.types.audio.description)
    await expect(entries.nth(3)).toContainText(ru.items.types.video.full)
    await expect(entries.nth(3)).toContainText(ru.items.types.video.description)
    await expect(entries.nth(4)).toContainText(ru.items.types.link.full)
    await expect(entries.nth(4)).toContainText(ru.items.types.link.description)
    await expect(entries.nth(5)).toContainText(ru.items.types.embed.full)
    await expect(entries.nth(5)).toContainText(ru.items.types.embed.description)
    // a course with no target language: "Term list" closes the group "Material"
    await expect(entries.nth(6)).toContainText(ru.items.types.termList.full)
    await expect(entries.nth(6)).toContainText(
      ru.items.types.termList.description,
    )
    await expect(entries.nth(7)).toContainText(ru.items.types.gapFill.full)
    await expect(entries.nth(7)).toContainText(
      ru.items.types.gapFill.description,
    )
    await expect(entries.nth(8)).toContainText(ru.items.types.dropdown.full)
    await expect(entries.nth(8)).toContainText(
      ru.items.types.dropdown.description,
    )
    await expect(entries.nth(9)).toContainText(
      ru.items.types.gapFillWordBox.full,
    )
    await expect(entries.nth(9)).toContainText(
      ru.items.types.gapFillWordBox.description,
    )
    await expect(entries.nth(10)).toContainText(ru.items.types.test.full)
    await expect(entries.nth(10)).toContainText(ru.items.types.test.description)
    await expect(entries.nth(11)).toContainText(ru.items.types.trueFalse.full)
    await expect(entries.nth(11)).toContainText(
      ru.items.types.trueFalse.description,
    )
    await expect(entries.nth(12)).toContainText(ru.items.types.numeric.full)
    await expect(entries.nth(12)).toContainText(
      ru.items.types.numeric.description,
    )
    await expect(entries.nth(13)).toContainText(ru.items.types.freeText.full)
    await expect(entries.nth(13)).toContainText(
      ru.items.types.freeText.description,
    )
    await expect(entries.nth(14)).toContainText(ru.items.types.matching.full)
    await expect(entries.nth(14)).toContainText(
      ru.items.types.matching.description,
    )
    await expect(entries.nth(15)).toContainText(ru.items.types.reorder.full)
    await expect(entries.nth(15)).toContainText(
      ru.items.types.reorder.description,
    )
    await expect(entries.nth(16)).toContainText(ru.items.types.sort.full)
    await expect(entries.nth(16)).toContainText(ru.items.types.sort.description)
    await expect(entries.nth(17)).toContainText(
      ru.items.types.labelPictures.full,
    )
    await expect(entries.nth(17)).toContainText(
      ru.items.types.labelPictures.description,
    )
    await expect(entries.nth(18)).toContainText(
      ru.items.types.voiceRecording.full,
    )
    await expect(entries.nth(18)).toContainText(
      ru.items.types.voiceRecording.description,
    )
    await expect(entries.nth(19)).toContainText(ru.items.types.photoAnswer.full)
    await expect(entries.nth(19)).toContainText(
      ru.items.types.photoAnswer.description,
    )
    // the group labels are there, each naming its list, and are not clipped
    for (const label of [
      ru.items.groups.material,
      ru.items.groups.gaps,
      ru.items.groups.questions,
      ru.items.groups.orderMatch,
      ru.items.groups.recorded,
    ]) {
      const group = list.getByRole('list', { name: label })
      await expect(group).toBeVisible()
      const text = list.locator('p', { hasText: label })
      await expect(text).toBeVisible()
      const cut = await text.evaluate((el) => el.scrollWidth - el.clientWidth)
      expect(cut, `label ${label} cut at ${width}`).toBeLessThanOrEqual(0)
    }
    await expectFits(page, `picker at ${width}`)
    await entry.click()
    const banner = list.locator('..').getByRole('alert')
    await expect(banner, `banner at ${width}`).toHaveText(
      ru.errors.ITEM_LIMIT_REACHED,
    )
    await expectFits(page, `picker with the limit banner at ${width}`)
    // nothing of the text is cut, and the banner stays inside the panel
    const panel = (await list.locator('..').boundingBox())!
    const inner = (await banner.boundingBox())!
    expect(inner.x).toBeGreaterThanOrEqual(panel.x)
    expect(inner.x + inner.width).toBeLessThanOrEqual(panel.x + panel.width + 1)
    for (const cell of [
      entry,
      entries.nth(1),
      entries.nth(2),
      entries.nth(3),
      entries.nth(4),
      entries.nth(5),
      entries.nth(6),
      entries.nth(7),
      entries.nth(8),
      entries.nth(9),
      entries.nth(10),
      entries.nth(11),
      entries.nth(12),
      entries.nth(13),
      entries.nth(14),
      entries.nth(15),
      entries.nth(16),
      entries.nth(17),
      entries.nth(18),
      entries.nth(19),
      banner,
    ]) {
      const cut = await cell.evaluate((el) => el.scrollWidth - el.clientWidth)
      expect(cut, `text cut at ${width}`).toBeLessThanOrEqual(0)
    }
    await page.keyboard.press('Escape')
    await expect(list).toHaveCount(0)
  }
})

// «Лексика» with eight items, the first a 200-letter Cyrillic text and the second a 40-letter
// word, and «Диалоги» with none; the course is taught in Russian.
const RU_LONG_TEXT = 'Я'.repeat(200)
const RU_WORD = 'ы'.repeat(40)
const RU_TEXTS = [
  RU_LONG_TEXT,
  RU_WORD,
  'Привет, меня зовут Анна.',
  'Съешьте ещё этих мягких французских булок',
  'Йогурт и ёмкость',
  'До свидания!',
  'Спасибо, хорошо.',
  'Как дела?',
]

async function mockRuItemsLesson(page: Page) {
  await page.route('**/api/teacher/courses/c1/students', (route) =>
    route.fulfill({ json: [] }),
  )
  // The delete dialog's affected-student count: no student, so the dialog looks as before.
  await page.route('**/delete-impact', (route) =>
    route.fulfill({ json: { affectedStudents: 0 } }),
  )
  await page.route('**/api/teacher/courses/c1', (route) =>
    route.fulfill({
      json: {
        id: 'c1',
        title: 'Английский язык для начинающих',
        instructionLanguage: 'ru',
        targetLanguage: null,
      },
    }),
  )
  await page.route('**/api/teacher/courses/c1/lessons', (route) =>
    route.fulfill({ json: [{ id: 'l1', title: 'Приветствия', position: 1 }] }),
  )
  await page.route('**/api/teacher/courses/c1/lessons/l1/parts', (route) =>
    route.fulfill({
      json: [
        { id: 'p1', title: 'Лексика', position: 1 },
        { id: 'p2', title: 'Диалоги', position: 2 },
      ],
    }),
  )
  await page.route(
    '**/api/teacher/courses/c1/lessons/l1/parts/p1/items',
    (route) =>
      route.fulfill({
        json: RU_TEXTS.map((text, index) => ({
          id: `i${index + 1}`,
          type: 'theory',
          title: null,
          payload: { text },
          position: index + 1,
          version: 1,
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
        })),
      }),
  )
  await page.route(
    '**/api/teacher/courses/c1/lessons/l1/parts/p2/items',
    (route) => route.fulfill({ json: [] }),
  )
}

test('[web-content-items/R1-S27] The Russian lesson page with items fits 360 px: the list, the rows, the editor view and the delete dialog', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Анна')
  await useRussian(page)
  await mockRuItemsLesson(page)
  await page.goto('/teacher/courses/c1/lessons/l1')

  // the list is named, each row reads «Теория, » and its text, the short name is not cut
  const list = page.getByRole('list', {
    name: ru.items.listLabel.replace('{{title}}', 'Лексика'),
  })
  await expect(list).toBeVisible()
  const rows = list.getByRole('button')
  await expect(rows).toHaveCount(8)
  for (const [index, text] of RU_TEXTS.entries()) {
    await expect(rows.nth(index)).toHaveAccessibleName(
      `${ru.items.types.theory.short}, ${text}`,
    )
  }
  for (const index of [0, 1, 2]) {
    const cut = await rows
      .nth(index)
      .locator('span')
      .nth(1)
      .evaluate((el) => el.scrollWidth - el.clientWidth)
    expect(cut, `type name of row ${index}`).toBeLessThanOrEqual(0)
    const text = rows.nth(index).locator('span').nth(2)
    expect(
      await text.evaluate((el) => el.scrollWidth - el.clientWidth),
      `text of row ${index}`,
    ).toBeLessThanOrEqual(0)
  }
  await expectFits(page, 'items outline')

  // a tap opens the editor view: the head fits, the three buttons are Russian
  await rows.nth(0).click()
  await expect(page).toHaveURL(/\?item=i1$/)
  const editor = page.getByRole('region', { name: ru.items.editor.label })
  await expect(editor.getByRole('heading', { level: 2 })).toHaveText(
    ru.items.types.theory.full,
  )
  for (const name of [
    ru.items.move.upFor,
    ru.items.move.downFor,
    ru.items.delete.actionFor,
  ]) {
    await expect(
      editor.getByRole('button', {
        name: name.replace('{{title}}', ru.items.types.theory.full),
      }),
    ).toBeVisible()
  }
  await expectFits(page, 'editor view')

  // the delete dialog fits and is not cut
  await editor
    .getByRole('button', {
      name: ru.items.delete.actionFor.replace(
        '{{title}}',
        ru.items.types.theory.full,
      ),
    })
    .click()
  const dialog = page.getByRole('dialog')
  await expect(
    dialog.getByRole('button', { name: ru.items.delete.confirm }),
  ).toBeVisible()
  await expectFits(page, 'item delete dialog')
  const box = (await dialog.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(360)
  for (const name of [ru.items.delete.confirm, ru.items.delete.cancel]) {
    const button = dialog.getByRole('button', { name })
    expect(
      await button.evaluate((el) => el.scrollWidth - el.clientWidth),
      name,
    ).toBeLessThanOrEqual(0)
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('[web-content-items/R1-S27] At 1280 px and 1024 px the Russian page is reachable by keyboard: the revealed actions, the rows, "Add item", the next part, "Add part", the editor pane', async ({
  page,
  playwright,
  baseURL,
  browserName,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium')
  await page.setViewportSize({ width: 1280, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Анна')
  await useRussian(page)
  await mockRuItemsLesson(page)
  await page.goto('/teacher/courses/c1/lessons/l1?item=i2')
  const list = page.getByRole('list', {
    name: ru.items.listLabel.replace('{{title}}', 'Лексика'),
  })
  await expect(list).toBeVisible()
  await expect(
    page
      .getByRole('region', { name: ru.items.editor.label })
      .getByRole('heading', { level: 2 }),
  ).toBeVisible()

  const name = () =>
    page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      return el?.getAttribute('aria-label') ?? el?.textContent?.trim() ?? ''
    })
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  // from the top of the outline: focus the lesson heading, then walk
  await page.getByRole('heading', { level: 1 }).evaluate((el) => el.focus())
  const order: string[] = []
  for (let step = 0; step < 40; step++) {
    await page.keyboard.press(tab)
    order.push(await name())
    if (
      order[order.length - 1] ===
      ru.items.delete.actionFor.replace('{{title}}', ru.items.types.theory.full)
    )
      break
  }
  const short = ru.items.types.theory.short
  expect(order.slice(order.indexOf(ru.items.editor.skip))).toEqual([
    // with the item `i2` selected: the first skip link opens the part list and the second
    // follows the selected row (web-content-items/R14)
    ru.items.editor.skip,
    `${ru.parts.delete.action}: Лексика`,
    `${ru.parts.rename.action}: Лексика`,
    `${ru.parts.move.down}: Лексика`,
    ru.parts.visibility.hideFor.replace('{{title}}', 'Лексика'),
    ...RU_TEXTS.slice(0, 2).map((text) => `${short}, ${text}`),
    ru.items.editor.skip,
    ...RU_TEXTS.slice(2).map((text) => `${short}, ${text}`),
    ru.items.add,
    `${ru.parts.delete.action}: Диалоги`,
    `${ru.parts.rename.action}: Диалоги`,
    `${ru.parts.move.up}: Диалоги`,
    ru.parts.visibility.hideFor.replace('{{title}}', 'Диалоги'),
    ru.items.add,
    ru.parts.add,
    ru.items.move.upFor.replace('{{title}}', short),
    ru.items.move.downFor.replace('{{title}}', short),
    ru.items.delete.actionFor.replace('{{title}}', short),
  ])

  // the head of the Russian editor fits at 1024 (the actions drop under the title) and 1280
  for (const width of [1280, 1024]) {
    await page.setViewportSize({ width, height: 800 })
    await expectFits(page, `editor head at ${width}`)
    const head = page
      .getByRole('region', { name: ru.items.editor.label })
      .getByRole('button', { name: /^Удалить: / })
    const box = (await head.boundingBox())!
    expect(
      box.x + box.width,
      `Delete inside the viewport at ${width}`,
    ).toBeLessThanOrEqual(width)
  }
})

test('[web-client/R15-S6] Russian pages fit a phone screen: the admin page, its dialogs and banners, and 768 px', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  // a teacher with a password: the row has «Ссылка для сброса пароля»
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const withPassword = `Дарья Сергеевна Ковалёва-Смирнова ${unique}`
  await createTeacherAndLoginInUi(page, playwright, baseURL, withPassword)
  await page.context().clearCookies()
  await loginAsAdminInUi(page)
  await page.goto(`/admin?q=${encodeURIComponent(unique)}`)
  await useRussian(page)
  await expect(
    page.getByRole('heading', { name: ru.rail.teachers }),
  ).toBeVisible()
  const passwordRow = page
    .locator('tbody')
    .getByRole('row')
    .filter({ hasText: withPassword })
  await expect(
    passwordRow.getByRole('button', {
      name: ru.adminTeachers.actions.resetLink,
    }),
  ).toBeVisible()
  await expectFits(page, 'admin list')

  // the create dialog, with its form banner
  await page.getByRole('button', { name: ru.adminTeachers.add }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expectFits(page, 'create dialog')
  await dialog
    .getByRole('button', { name: ru.adminTeachers.create.submit })
    .click()
  await expect(dialog.getByText(ru.fieldErrors.REQUIRED).first()).toBeVisible()
  await expectFits(page, 'create dialog with errors')
  const invited = `Борис Александрович Иванов-Петров ${unique}`
  await dialog.getByLabel(ru.adminTeachers.create.name).fill(invited)
  await dialog
    .getByLabel(ru.adminTeachers.create.email)
    .fill(`ru-fit-${unique}@example.com`)
  await dialog
    .getByLabel(ru.adminTeachers.create.nativeLanguage)
    .selectOption('de')
  await page.route('**/api/admin/teachers', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill(problem(400, 'VALIDATION_FAILED'))
      : route.continue(),
  )
  await dialog
    .getByRole('button', { name: ru.adminTeachers.create.submit })
    .click()
  await expect(
    dialog.getByText(ru.adminTeachers.create.validationFailed),
  ).toBeVisible()
  await expectFits(page, 'create dialog with the form banner')
  await page.unroute('**/api/admin/teachers')

  // created: the issued-link box and the longest row
  await dialog
    .getByRole('button', { name: ru.adminTeachers.create.submit })
    .click()
  const newRow = page
    .locator('tbody')
    .getByRole('row')
    .filter({ hasText: invited })
  await expect(newRow.getByText(ru.adminTeachers.justAdded)).toBeVisible()
  await expect(
    newRow.getByRole('button', { name: ru.adminTeachers.actions.inviteLink }),
  ).toBeVisible()
  await expectFits(page, 'admin list with the issued link')
  const newFollow = newRow.locator('xpath=following-sibling::tr[1]')
  await newFollow.getByRole('button', { name: ru.issuedLink.copy }).click()
  await expect(
    newFollow.getByText(
      new RegExp(
        `${escapeRegExp(ru.issuedLink.copied)}|Не удалось скопировать`,
      ),
    ),
  ).toBeVisible()
  await expectFits(page, 'issued link banner')

  // the reset link of the teacher with a password
  await passwordRow
    .getByRole('button', { name: ru.adminTeachers.actions.resetLink })
    .click()
  await expect(
    passwordRow
      .locator('xpath=following-sibling::tr[1]')
      .getByRole('button', { name: ru.issuedLink.copy }),
  ).toBeVisible()
  await expectFits(page, 'admin list with the reset link')

  // the deactivate dialog
  await passwordRow
    .getByRole('button', { name: ru.adminTeachers.actions.deactivate })
    .click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expectFits(page, 'deactivate dialog')
  await page
    .getByRole('button', { name: ru.adminTeachers.deactivate.cancel })
    .click()

  // 768 px: the list with its two longest rows
  await page.setViewportSize({ width: 768, height: 900 })
  await expect(newRow.getByText(ru.adminTeachers.justAdded)).toBeVisible()
  await expectFits(page, 'admin list at 768 px')
  await page.setViewportSize({ width: 360, height: 800 })

  // the admin's own Profile
  await page.goto('/profile')
  await expect(
    page.getByRole('heading', { name: ru.profile.title }),
  ).toBeVisible()
  await expectFits(page, 'admin profile')
  await page.goto('/admin')
  await expect(
    page.getByRole('heading', { name: ru.rail.teachers }),
  ).toBeVisible()

  // the load error banner
  await page.route('**/api/admin/teachers?*', (route) =>
    route.fulfill(problem(500, 'INTERNAL_ERROR')),
  )
  await page.reload()
  await expect(page.getByText(ru.errors.INTERNAL_ERROR)).toBeVisible()
  await expect(page.getByRole('button', { name: ru.ui.tryAgain })).toBeVisible()
  await expectFits(page, 'admin load error')

  // the session ended: the login page with its banner
  await page.unroute('**/api/admin/teachers?*')
  await page.route('**/api/admin/teachers?*', (route) =>
    route.fulfill(problem(401, 'UNAUTHENTICATED')),
  )
  await page.reload()
  await expect(page.getByText(ru.login.sessionEnded)).toBeVisible()
  await expectFits(page, 'login, session ended banner')
})

test('[web-client/R29-S6] Russian busy labels fit a phone screen: login, set-password and the profile forms', async ({
  page,
  playwright,
  baseURL,
}) => {
  await usableLink(page)
  await page.setViewportSize({ width: 360, height: 800 })

  await page.goto('/login')
  await useRussian(page)
  await fillLoginForm(page, 'nobody@example.com', 'wrong-pass-1', ru.login)
  const login = await holdRequest(page, '**/api/auth/login', 'POST')
  await page.getByRole('button', { name: ru.login.submit }).click()
  await expect(
    page.getByRole('button', { name: ru.login.submitting }),
  ).toBeDisabled()
  await expectFits(page, 'login, busy')
  login.release()
  await login.stop()

  await page.goto('/set-password#token=abc')
  await fillChecked(
    page.getByLabel(ru.setPassword.password, { exact: true }),
    'long-enough-1',
  )
  await fillChecked(
    page.getByLabel(ru.setPassword.confirm, { exact: true }),
    'long-enough-1',
  )
  const setPassword = await holdRequest(page, '**/api/password-links', 'POST')
  await page.getByRole('button', { name: ru.setPassword.submit }).click()
  await expect(
    page.getByRole('button', { name: ru.setPassword.submitting }),
  ).toBeDisabled()
  await expectFits(page, 'set-password, busy')
  setPassword.release()
  await setPassword.stop()

  // the helper logs in with the English labels
  await page.evaluate(([key]) => localStorage.removeItem(key), [STORAGE_KEY])
  await createTeacherAndLoginInUi(
    page,
    playwright,
    baseURL,
    'Анна Владимировна Петрова-Сидорова',
  )
  await page.goto('/profile')
  await useRussian(page)
  const save = await holdRequest(page, '**/api/me', 'PATCH')
  await page.getByRole('button', { name: ru.profile.save }).click()
  await expect(
    page.getByRole('button', { name: ru.profile.saving }),
  ).toBeDisabled()
  await expectFits(page, 'profile Save, busy')
  save.release()
  await save.stop()
  await expect(
    page.getByRole('button', { name: ru.profile.save }),
  ).toBeEnabled()

  await fillChecked(
    page.getByLabel(ru.profile.currentPassword, { exact: true }),
    'teacher-pass-1',
  )
  await fillChecked(
    page.getByLabel(ru.profile.newPassword, { exact: true }),
    'new-password-1',
  )
  await fillChecked(
    page.getByLabel(ru.profile.repeatPassword, { exact: true }),
    'new-password-1',
  )
  const change = await holdRequest(page, '**/api/me/password', 'POST')
  await page.getByRole('button', { name: ru.profile.changePassword }).click()
  await expect(
    page.getByRole('button', { name: ru.profile.changingPassword }),
  ).toBeDisabled()
  await expectFits(page, 'profile Change password, busy')
  change.release()
  await change.stop()
})

test('[web-client/R29-S6] Russian busy labels fit a phone screen: the admin dialogs and every row button', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const withPassword = `Дарья Сергеевна Ковалёва-Смирнова ${unique}`
  await createTeacherAndLoginInUi(page, playwright, baseURL, withPassword)
  await page.context().clearCookies()
  await loginAsAdminInUi(page)
  await page.goto(`/admin?q=${encodeURIComponent(unique)}`)
  await useRussian(page)
  const passwordRow = page
    .locator('tbody')
    .getByRole('row')
    .filter({ hasText: withPassword })
  await expect(
    passwordRow.getByRole('button', {
      name: ru.adminTeachers.actions.resetLink,
    }),
  ).toBeVisible()

  // the reset link: the longest Russian busy label
  const reset = await holdRequest(
    page,
    '**/api/admin/users/*/reset-link',
    'POST',
  )
  await passwordRow
    .getByRole('button', { name: ru.adminTeachers.actions.resetLink })
    .click()
  await expect(
    passwordRow.getByRole('button', { name: ru.adminTeachers.busy.resetLink }),
  ).toBeDisabled()
  await expectFits(page, 'row, reset link busy')
  reset.release()
  await reset.stop()
  await expect(
    passwordRow.getByRole('button', {
      name: ru.adminTeachers.actions.resetLink,
    }),
  ).toBeEnabled()

  // the create dialog
  await page.getByRole('button', { name: ru.adminTeachers.add }).click()
  const dialog = page.getByRole('dialog')
  const invited = `Борис Александрович Иванов-Петров ${unique}`
  await fillChecked(dialog.getByLabel(ru.adminTeachers.create.name), invited)
  await fillChecked(
    dialog.getByLabel(ru.adminTeachers.create.email),
    `ru-busy-${unique}@example.com`,
  )
  await dialog
    .getByLabel(ru.adminTeachers.create.nativeLanguage)
    .selectOption('de')
  const create = await holdRequest(page, '**/api/admin/teachers', 'POST')
  await dialog
    .getByRole('button', { name: ru.adminTeachers.create.submit })
    .click()
  await expect(
    dialog.getByRole('button', { name: ru.adminTeachers.create.submitting }),
  ).toBeDisabled()
  await expectFits(page, 'create dialog, busy')
  create.release()
  await create.stop()
  await expect(
    dialog.getByRole('button', { name: ru.adminTeachers.create.submit }),
  ).toBeEnabled()

  // created for real: the new teacher has no password, so the row has the invite link
  await dialog
    .getByRole('button', { name: ru.adminTeachers.create.submit })
    .click()
  const newRow = page
    .locator('tbody')
    .getByRole('row')
    .filter({ hasText: invited })
  await expect(
    newRow.getByRole('button', { name: ru.adminTeachers.actions.inviteLink }),
  ).toBeVisible()
  const invite = await holdRequest(
    page,
    '**/api/admin/users/*/reset-link',
    'POST',
  )
  await newRow
    .getByRole('button', { name: ru.adminTeachers.actions.inviteLink })
    .click()
  await expect(
    newRow.getByRole('button', { name: ru.adminTeachers.busy.inviteLink }),
  ).toBeDisabled()
  await expectFits(page, 'row, invite link busy')
  invite.release()
  await invite.stop()

  // the deactivate dialog, then the reactivate button of the deactivated row
  const deactivate = await holdRequest(
    page,
    '**/api/admin/teachers/*/deactivate',
    'POST',
  )
  await passwordRow
    .getByRole('button', { name: ru.adminTeachers.actions.deactivate })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: ru.adminTeachers.deactivate.confirm })
    .click()
  await expect(
    page.getByRole('button', { name: ru.adminTeachers.deactivate.confirming }),
  ).toBeDisabled()
  await expectFits(page, 'deactivate dialog, busy')
  deactivate.release()
  await deactivate.stop()
  await expect(page.getByRole('dialog')).toBeHidden()

  await passwordRow
    .getByRole('button', { name: ru.adminTeachers.actions.deactivate })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: ru.adminTeachers.deactivate.confirm })
    .click()
  await expect(
    passwordRow.getByText(ru.adminTeachers.status.DEACTIVATED),
  ).toBeVisible()
  const reactivate = await holdRequest(
    page,
    '**/api/admin/teachers/*/reactivate',
    'POST',
  )
  await passwordRow
    .getByRole('button', { name: ru.adminTeachers.actions.reactivate })
    .click()
  await expect(
    passwordRow.getByRole('button', { name: ru.adminTeachers.busy.reactivate }),
  ).toBeDisabled()
  await expectFits(page, 'row, reactivate busy')
  reactivate.release()
  await reactivate.stop()
})

// The type column of a gap-fill row (web-content-items R11-S7): the short name fits
// `--type-label-width` without breaking the word, the text wraps on as many lines as it needs
// and is never clamped, and the page has no side scroll.
async function expectGapRow(
  page: Page,
  row: Locator,
  name: string,
  short: string,
) {
  await expect(row).toHaveAccessibleName(name)
  const type = row.locator('span').nth(1)
  await expect(type).toHaveText(short)
  const column = await type.evaluate((el) => {
    const probe = document.createElement('div')
    probe.style.cssText =
      'position:absolute;visibility:hidden;width:var(--type-label-width)'
    document.body.append(probe)
    const token = probe.getBoundingClientRect().width
    probe.remove()
    return {
      cut: el.scrollWidth - el.clientWidth,
      lines:
        el.getBoundingClientRect().height /
        parseFloat(getComputedStyle(el).lineHeight),
      width: el.getBoundingClientRect().width,
      token,
    }
  })
  expect(column.cut).toBeLessThanOrEqual(0)
  expect(column.lines).toBeLessThan(1.5)
  expect(column.width).toBeCloseTo(column.token, 0)
  const text = row.locator('span').nth(2)
  const shown = await text.evaluate((el) => {
    const style = getComputedStyle(el)
    return {
      lines: el.getBoundingClientRect().height / parseFloat(style.lineHeight),
      clipped: el.scrollHeight - el.clientHeight,
      overflow: style.overflow,
      clamp: style.webkitLineClamp,
      ellipsis: style.textOverflow,
    }
  })
  expect(shown.lines).toBeGreaterThan(1.5)
  expect(shown.clipped).toBeLessThanOrEqual(0)
  expect(shown.clamp).toBe('none')
  expect(shown.ellipsis).not.toBe('ellipsis')
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0)
}

test('[web-content-items/R11-S7] The Russian gap-fill row «Пропуски» fits its type column and wraps its text at 360 px', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Анна')
  await useRussian(page)
  await mockRuItemsLesson(page)
  // the part holds a theory item and a gap-fill item
  const stamp = {
    title: null,
    version: 1,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  }
  await page.route(
    '**/api/teacher/courses/c1/lessons/l1/parts/p1/items',
    (route) =>
      route.fulfill({
        json: [
          {
            ...stamp,
            id: 'i1',
            type: 'theory',
            payload: { text: 'Привет, меня зовут Анна.' },
            position: 1,
          },
          {
            ...stamp,
            id: 'i2',
            type: 'gap-fill',
            payload: {
              segments: [
                { type: 'text', text: 'Я иду в ' },
                { type: 'gap', answers: ['школу'] },
                {
                  type: 'text',
                  text: ' каждый день недели, даже в праздники.',
                },
              ],
            },
            position: 2,
          },
        ],
      }),
  )
  await page.goto('/teacher/courses/c1/lessons/l1')
  const rows = page
    .getByRole('list', {
      name: ru.items.listLabel.replace('{{title}}', 'Лексика'),
    })
    .getByRole('button')
  await expect(rows).toHaveCount(2)
  const row = rows.nth(1)
  await expect(row.locator('svg')).toHaveCount(1)
  await expectGapRow(
    page,
    row,
    'Пропуски, Я иду в ___ каждый день недели, даже в праздники.',
    ru.items.types.gapFill.short,
  )
  await row.click()
  await expect(
    page
      .getByRole('region', { name: ru.items.editor.label })
      .getByRole('heading', { level: 2 }),
  ).toHaveText(ru.items.types.gapFill.full)
  await expectFits(page, 'gap-fill editor view')
})

for (const width of [360, 320]) {
  test(`[web-student-content/R3-S12] The long lesson page fits ${width} px in Russian`, async ({
    page,
    playwright,
    baseURL,
    browserName,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    const seed = await seedStudent(
      page,
      playwright,
      baseURL,
      [longLesson('Ы')],
      { instructionLanguage: 'ru', courseTitle: 'Английский B1' },
    )
    await page.goto(lessonUrl(seed))
    await useRussian(page)
    const inputs = page.getByRole('textbox', {
      name: new RegExp(
        `^${ru.items.gapFill.gapLabel.replace('{{number}}', '\\d+')}$`,
      ),
    })
    await expect(inputs).toHaveCount(25)
    await expectFits(page, `${width}`)

    // the titles and the long word wrap inside the screen and are not clipped
    for (const heading of [
      page.getByRole('heading', { level: 1 }),
      page.getByRole('heading', { level: 2 }),
    ]) {
      const box = await stableBox(heading)
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(width)
      expect(
        await heading.evaluate((node) => node.scrollWidth - node.clientWidth),
      ).toBeLessThanOrEqual(0)
    }
    expect(
      await page
        .getByText('Ы'.repeat(500), { exact: false })
        .last()
        .evaluate((node) => node.scrollWidth - node.clientWidth),
    ).toBeLessThanOrEqual(0)

    // the title bar shows the back button and the parent line «Английский B1»
    await expect(page.locator('[data-frame-back]')).toBeVisible()
    await expect(
      page.locator('main p').filter({ hasText: 'Английский B1' }).first(),
    ).toHaveText('Английский B1')

    // a focused input is not hidden by the tab bar
    await expectTabbedInputsClearOfTabBar(
      page,
      inputs,
      tabKey(browserName),
      ru.rail.label,
      width,
    )
    await expectNoSideScroll(page, `${width} focused`)
  })

  for (const ui of ['ru', 'en'] as const) {
    test(`[web-student-content/R5-S7] A ${ui} result of 25 wrong gaps fits ${width} px`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      // 25 gaps, each with one accepted answer of 20 characters
      const lesson = longLesson('Ы', (index) => [
        `${'п'.repeat(18)}${String(index).padStart(2, '0')}`,
      ])
      lesson.parts[0].items[0].payload = {
        segments: Array.from({ length: 25 }, (_, index) => [
          gapSegment(`${'п'.repeat(18)}${String(index + 1).padStart(2, '0')}`),
          textSegment(' слово '),
        ]).flat(),
      }
      lesson.title = 'Урок'
      lesson.parts[0].title = 'Практика'
      const seed = await seedStudent(page, playwright, baseURL, [lesson], {
        instructionLanguage: 'ru',
        courseTitle: 'Английский B1',
      })
      await putAnswer(
        page,
        seed,
        0,
        seed.lessons[0].itemIds[0],
        Array.from({ length: 25 }, () => 'неверный-ответ-пропуска'),
      )
      await page.goto(lessonUrl(seed))
      if (ui === 'ru') await useRussian(page)
      const copy = ui === 'ru' ? ru : en
      const inputs = page.locator('form p input')
      const icons = page.locator('form p [aria-hidden="true"] > svg')
      const lines = page.getByText(
        ui === 'ru' ? /^Правильный ответ: / : /^Right answer: /,
      )
      await expect(inputs).toHaveCount(25)
      await expect(icons).toHaveCount(25)
      await expect(lines).toHaveCount(25)
      await expectFits(page, `${width}`)

      // every gap is marked wrong
      const danger = await page.evaluate(() => {
        const probe = document.createElement('div')
        probe.style.color = 'var(--color-danger-text)'
        document.body.append(probe)
        const color = getComputedStyle(probe).color
        probe.remove()
        return color
      })
      for (const input of await inputs.all()) {
        await expect(input).toHaveCSS('border-top-color', danger)
      }
      // the item result wraps whole; inputs, icons and right answers stay in the column
      await expect(
        page.locator('form p > span').filter({
          hasText: new RegExp(`^${copy.studentLesson.result.wrong}$`),
        }),
      ).toBeVisible()
      await expect(lines.last()).toContainText(`${'п'.repeat(18)}25`)
      const column = await stableBox(page.locator('form p').first())
      for (const part of [inputs, icons]) {
        for (const node of await part.all()) {
          const box = await stableBox(node)
          expect(box.x).toBeGreaterThanOrEqual(column.x - 0.5)
          expect(box.x + box.width).toBeLessThanOrEqual(
            column.x + column.width + 0.5,
          )
        }
      }
      for (const rect of (await visibleTextRects(lines)).flat()) {
        expect(rect.left).toBeGreaterThanOrEqual(column.x - 0.5)
        expect(rect.right).toBeLessThanOrEqual(column.x + column.width + 0.5)
      }
      expect(
        await page
          .locator('form p')
          .first()
          .evaluate((node) => node.scrollWidth - node.clientWidth),
      ).toBeLessThanOrEqual(0)
      // no mark and no right answer is a tab stop
      expect(
        await page
          .locator('form p')
          .first()
          .locator('a, button, [tabindex]')
          .count(),
      ).toBe(0)
      await expectNoSideScroll(page, `${width}`)
    })
  }
}

test('[web-content-structure/R25-S5] Russian course actions on a narrow main area', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await page.route(coursesRoute, (route) =>
    route.fulfill({
      json: pageOf([
        {
          id: '1',
          title: 'Чтение',
          instructionLanguage: 'ru',
          targetLanguage: 'en',
        },
      ]),
    }),
  )
  await useRussian(page)

  for (const width of [1024, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/teacher')
    const row = page
      .getByRole('table', { name: ru.courses.tableLabel })
      .getByRole('row')
      .nth(1)
    const cell = await stableBox(row.getByRole('cell').first())
    const title = await stableBox(row.getByRole('link', { name: 'Чтение' }))
    const boxes = []
    for (const label of [ru.courses.rename.action, ru.courses.delete.action]) {
      const button = row.getByRole('button', {
        name: new RegExp(`^${label}:`),
      })
      await expect(button).toHaveText(label)
      boxes.push(await stableBox(button))
      expect(
        await button.evaluate(
          (node) => node.scrollWidth <= node.clientWidth + 1,
        ),
        `${label} at ${width}`,
      ).toBe(true)
    }
    const [rename, remove] = boxes
    expect(Math.abs(rename.y - remove.y), `${width}: one line`).toBeLessThan(1)
    expect(remove.x).toBeGreaterThanOrEqual(rename.x + rename.width)
    if (width === 1024) {
      expect(rename.y).toBeGreaterThanOrEqual(title.y + title.height - 1)
      expect(Math.abs(rename.x - cell.x)).toBeLessThanOrEqual(1)
    } else {
      expect(rename.y).toBeLessThan(title.y + title.height)
      expect(rename.x).toBeGreaterThan(cell.x + cell.width)
    }
    await expectFits(page, `Courses at ${width}`)
  }
})
