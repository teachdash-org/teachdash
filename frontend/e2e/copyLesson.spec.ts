import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  chooseLanguage,
  createTeacherAndLoginInUi,
  csrfHeaders,
  pageOf,
  tabKey,
} from './accounts'
import { settle } from './layout'

const longLesson = 'Я'.repeat(200)
const longCourse = 'Щ'.repeat(200)

type Copy = typeof en
type CopyAnswer = 'limit' | 'gone' | 'ok'

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key])

const course = (id: string, title: string) => ({
  id,
  title,
  instructionLanguage: 'en',
  targetLanguage: 'en',
})

// The open course `c1` with two lessons, and one other course to copy into.
async function mockBackend(page: Page, lessons: string[], other: string) {
  const state: { copy: CopyAnswer } = { copy: 'ok' }
  await page.route('**/api/teacher/courses/c1/students', (route) =>
    route.fulfill({ json: [] }),
  )
  await page.route('**/api/teacher/courses/c1', (route) =>
    route.fulfill({ json: course('c1', 'English B1') }),
  )
  await page.route('**/api/teacher/courses?*', (route) =>
    route.fulfill({
      json: pageOf([course('c2', other), course('c1', 'English B1')]),
    }),
  )
  await page.route('**/api/teacher/courses/c1/lessons', (route) =>
    route.fulfill({
      json: lessons.map((title, index) => ({
        id: `l${index + 1}`,
        title,
        position: index + 1,
      })),
    }),
  )
  await page.route('**/api/teacher/courses/*/lessons/copy', (route) =>
    state.copy === 'ok'
      ? route.fulfill({
          status: 201,
          json: { id: 'new', title: lessons[0], position: 1 },
        })
      : route.fulfill({
          status: state.copy === 'limit' ? 409 : 404,
          contentType: 'application/problem+json',
          body: JSON.stringify(
            state.copy === 'limit'
              ? { status: 409, code: 'LESSON_LIMIT_REACHED' }
              : { status: 404, code: 'NOT_FOUND' },
          ),
        }),
  )
  return state
}

async function noHorizontalScroll(page: Page, where: string) {
  await settle(page)
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )
  expect(overflow, `${where}: page scroll`).toBeLessThanOrEqual(0)
}

// Shown whole: inside the screen's width, not cut, and not held on one line.
async function expectWhole(page: Page, text: Locator, where: string) {
  await expect(text, where).toBeVisible()
  const viewport = page.viewportSize()!.width
  const found = await text.evaluate((node) => {
    const box = node.getBoundingClientRect()
    const style = getComputedStyle(node)
    return {
      left: box.left,
      right: box.right,
      cut:
        style.display !== 'inline' && node.scrollWidth > node.clientWidth + 1,
      ellipsis: style.textOverflow === 'ellipsis',
      nowrap: style.whiteSpace === 'nowrap',
    }
  })
  expect(found.left, `${where}: left`).toBeGreaterThanOrEqual(0)
  expect(found.right, `${where}: right`).toBeLessThanOrEqual(viewport + 0.5)
  expect(found.cut, `${where}: cut`).toBe(false)
  expect(found.ellipsis, `${where}: ellipsis`).toBe(false)
  expect(found.nowrap, `${where}: nowrap`).toBe(false)
}

// The dialog stays on the screen; its last button can be reached by scrolling inside it.
async function expectDialogFits(page: Page, where: string) {
  await noHorizontalScroll(page, where)
  const dialog = page.getByRole('dialog')
  const viewport = page.viewportSize()!
  const box = (await dialog.boundingBox())!
  expect(box.x, `${where}: left`).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width, `${where}: right`).toBeLessThanOrEqual(
    viewport.width,
  )
  expect(box.y, `${where}: top`).toBeGreaterThanOrEqual(0)
  expect(box.y + box.height, `${where}: bottom`).toBeLessThanOrEqual(
    viewport.height,
  )
  expect(
    await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth),
    `${where}: dialog scroll width`,
  ).toBe(true)
  const last = dialog.getByRole('button').last()
  await last.scrollIntoViewIfNeeded()
  await expect(last, where).toBeInViewport({ ratio: 1 })
}

async function expectStacked(page: Page, copy: Copy, where: string) {
  const dialog = page.getByRole('dialog')
  const cancel = (await dialog
    .getByRole('button', { name: copy.lessons.copy.cancel, exact: true })
    .boundingBox())!
  const submit = (await dialog
    .getByRole('button', { name: copy.lessons.copy.submit, exact: true })
    .boundingBox())!
  expect(submit.y, `${where}: stacked`).toBeGreaterThanOrEqual(
    cancel.y + cancel.height - 1,
  )
}

test('[web-content-structure/R16-S4] A copy into another course is opened by its link, against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const post = async (path: string, data: unknown) => {
    const response = await page.request.post(`/api/${path}`, {
      headers: await csrfHeaders(page.request),
      data,
    })
    expect(response.status(), path).toBe(201)
    return (await response.json()) as { id: string | number }
  }
  const languages = { instructionLanguage: 'en', targetLanguage: 'en' }
  const b2 = await post('teacher/courses', {
    title: 'English B2',
    ...languages,
  })
  const b1 = await post('teacher/courses', {
    title: 'English B1',
    ...languages,
  })
  await post(`teacher/courses/${b1.id}/lessons`, { title: 'Greetings' })

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(`/teacher/courses/${b1.id}`)
  const table = page.getByRole('table', { name: en.lessons.tableLabel })
  const opener = page.getByRole('button', { name: 'Copy: Greetings' })
  await opener.click()
  const dialog = page.getByRole('dialog')
  const select = dialog.getByLabel(en.coursePicker.field)
  await select.selectOption({ label: 'English B2' })
  await dialog.getByRole('button', { name: en.lessons.copy.submit }).click()

  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(new RegExp(`/teacher/courses/${b1.id}$`))
  await expect(
    page.getByText(
      fill(en.lessons.copiedTo, {
        title: 'Greetings',
        course: 'English B2',
      }),
    ),
  ).toBeVisible()
  await expect(table.getByRole('row')).toHaveCount(2)
  await expect(opener).toBeFocused()

  await page
    .getByRole('link', {
      name: fill(en.lessons.copy.openCourse, { course: 'English B2' }),
    })
    .click()
  await expect(page).toHaveURL(new RegExp(`/teacher/courses/${b2.id}$`))
  const heading = page.getByRole('heading', { level: 1 })
  await expect(heading).toHaveText('English B2')
  await expect(heading).toBeFocused()
  await expect(table.getByRole('link', { name: 'Greetings' })).toBeVisible()
  await expect(table.getByRole('row')).toHaveCount(2)
})

test('[web-content-structure/R18-S2] The dialog and the rows fit a phone in both languages', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const state = await mockBackend(page, [longLesson, 'Short'], longCourse)
  for (const code of ['en', 'ru'] as const) {
    const copy: Copy = code === 'ru' ? ru : en
    if (code === 'ru') await chooseLanguage(page, 'ru')
    await page.setViewportSize({ width: 360, height: 640 })
    await page.goto('/teacher/courses/c1')
    const table = page.getByRole('table', { name: copy.lessons.tableLabel })
    await expect(table).toBeVisible()
    await noHorizontalScroll(page, `${code} rows`)

    // the five row buttons wrap onto more than one line and stay on the screen
    for (const row of [1, 2]) {
      const buttons = table.getByRole('row').nth(row).getByRole('button')
      await expect(buttons).toHaveCount(5)
      const lines = new Set<number>()
      for (const button of await buttons.all()) {
        const box = (await button.boundingBox())!
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(360)
        lines.add(Math.round(box.y))
      }
      expect(lines.size, `${code} row ${row}: lines`).toBeGreaterThan(1)
    }

    const opener = page.getByRole('button', {
      name: `${copy.lessons.copy.action}: ${longLesson}`,
    })
    const dialog = page.getByRole('dialog')
    const open = async () => {
      await opener.click()
      await expect(dialog.getByLabel(copy.coursePicker.field)).toBeVisible()
    }
    const choose = () =>
      dialog.getByLabel(copy.coursePicker.field).selectOption('c2')
    const submit = () =>
      dialog.getByRole('button', { name: copy.lessons.copy.submit }).click()

    await open()
    await expectWhole(page, dialog.getByRole('heading'), `${code} title`)
    await expectDialogFits(page, `${code} ready`)
    await expectStacked(page, copy, `${code} ready`)

    state.copy = 'limit'
    await choose()
    await submit()
    const alert = dialog.getByRole('alert')
    await expect(alert).toHaveText(
      fill(copy.lessons.copy.limit, { course: longCourse }),
    )
    await expectWhole(
      page,
      alert.getByText(longCourse, { exact: false }),
      `${code} limit`,
    )
    await expectDialogFits(page, `${code} limit`)
    await expectStacked(page, copy, `${code} limit`)

    // a screen lower than the dialog: it scrolls inside itself
    await page.setViewportSize({ width: 360, height: 400 })
    expect(
      await dialog.evaluate((node) => node.scrollHeight > node.clientHeight),
      `${code} scrolls inside`,
    ).toBe(true)
    await expectDialogFits(page, `${code} limit at 400`)
    await page.setViewportSize({ width: 360, height: 640 })

    state.copy = 'gone'
    await choose()
    await submit()
    await expect(alert).toHaveText(copy.lessons.copy.gone)
    await expectDialogFits(page, `${code} gone`)
    await dialog
      .getByRole('button', { name: copy.lessons.copy.close, exact: true })
      .last()
      .click()
    await expect(dialog).toHaveCount(0)
    await noHorizontalScroll(page, `${code} after gone`)

    state.copy = 'ok'
    await open()
    await choose()
    await submit()
    await expect(dialog).toHaveCount(0)
    const status = page.getByText(
      fill(copy.lessons.copiedTo, { title: longLesson, course: longCourse }),
    )
    await expectWhole(page, status, `${code} status`)
    await expectWhole(
      page,
      page.getByRole('link', {
        name: fill(copy.lessons.copy.openCourse, { course: longCourse }),
      }),
      `${code} link`,
    )
    await noHorizontalScroll(page, `${code} copied`)
  }
})

async function focusedName(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el || el === document.body) return '(none)'
    if (el.tagName === 'SELECT') return 'select'
    return el.getAttribute('aria-label') ?? el.textContent?.trim() ?? el.tagName
  })
}

test('[web-content-structure/R18-S3] Keyboard order, Escape and focus return', async ({
  page,
  playwright,
  baseURL,
  browserName,
  isMobile,
}) => {
  test.skip(
    browserName === 'webkit' && isMobile,
    'Mobile WebKit emulation moves no focus with the Tab key',
  )
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockBackend(page, ['Greetings', 'Short'], 'English B2')
  const tab = tabKey(browserName)
  for (const width of [1280, 800]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/teacher/courses/c1')
    const table = page.getByRole('table', { name: en.lessons.tableLabel })
    await expect(table).toBeVisible()

    // the disabled button of each row ("Up" first, "Down" last) is skipped
    for (const [title, names] of [
      ['Greetings', ['Rename', 'Copy', 'Down', 'Delete']],
      ['Short', ['Rename', 'Copy', 'Up', 'Delete']],
    ] as const) {
      await table.getByRole('link', { name: title }).focus()
      const order: string[] = []
      for (let step = 0; step < names.length; step++) {
        await page.keyboard.press(tab)
        order.push(await focusedName(page))
      }
      expect(order, `${width}`).toEqual(
        names.map((name) => `${name}: ${title}`),
      )
    }

    await table.getByRole('link', { name: 'Short' }).focus()
    await page.keyboard.press(tab)
    await page.keyboard.press(tab)
    const opener = page.getByRole('button', { name: 'Copy: Short' })
    await expect(opener).toBeFocused()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByLabel(en.coursePicker.field)).toBeFocused()
    await dialog.getByRole('button', { name: en.ui.closeDialog }).focus()
    const order: string[] = []
    for (let step = 0; step < 3; step++) {
      await page.keyboard.press(tab)
      order.push(await focusedName(page))
    }
    expect(order, `${width}`).toEqual([
      'select',
      en.lessons.copy.cancel,
      en.lessons.copy.submit,
    ])
    for (let step = 0; step < 8; step++) {
      await page.keyboard.press(tab)
      expect(
        await page.evaluate(
          () =>
            document.activeElement === document.body ||
            document.activeElement?.closest('dialog') !== null,
        ),
        `${width}: focus stays in the dialog`,
      ).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(opener).toBeFocused()
  }
})

test('[web-content-structure/R18-S4] The dialog works at 200% zoom', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockBackend(page, [longLesson, 'Short'], longCourse)
  // 200% zoom of a 1280x800 window leaves 640x400 CSS px
  await page.setViewportSize({ width: 640, height: 400 })
  await page.goto('/teacher/courses/c1')
  await page
    .getByRole('button', { name: `Copy: ${longLesson}` })
    .click({ timeout: 10_000 })
  const dialog = page.getByRole('dialog')
  const select = dialog.getByLabel(en.coursePicker.field)
  await expect(select).toBeVisible()
  await expectWhole(page, dialog.getByRole('heading'), 'title')
  await expectWhole(page, dialog.getByText(en.lessons.copy.body), 'body')
  await expectWhole(
    page,
    dialog.getByText(en.coursePicker.field, { exact: true }),
    'label',
  )
  await expectDialogFits(page, 'ready')
  for (const button of await dialog.getByRole('button').all()) {
    await button.scrollIntoViewIfNeeded()
    await expect(button).toBeInViewport({ ratio: 1 })
    expect(
      await button.evaluate((node) => node.scrollWidth <= node.clientWidth),
    ).toBe(true)
  }
  await select.selectOption('c2')
  await dialog.getByRole('button', { name: en.lessons.copy.submit }).click()
  await expect(dialog).toHaveCount(0)
  await expectWhole(
    page,
    page.getByText(
      fill(en.lessons.copiedTo, { title: longLesson, course: longCourse }),
    ),
    'status',
  )
  await expectWhole(
    page,
    page.getByRole('link', {
      name: fill(en.lessons.copy.openCourse, { course: longCourse }),
    }),
    'link',
  )
  await noHorizontalScroll(page, 'copied')
})
