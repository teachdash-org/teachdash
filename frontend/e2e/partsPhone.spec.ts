import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi } from './accounts'

// Russian, phone and keyboard rules of the lesson page and its dialogs. The answers are
// mocked: the layout and the keyboard are browser behaviour.

const longTitle = 'Я'.repeat(200)

const tabKey = (browserName: string) =>
  browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab'

function problemBody(status: number, code: string, errors?: unknown[]) {
  return {
    status,
    contentType: 'application/problem+json',
    body: JSON.stringify({ status, code, errors }),
  }
}

async function mockLesson(page: Page, partsOfL1: unknown[]) {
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
        title: 'Английский B1',
        instructionLanguage: 'ru',
        targetLanguage: null,
      },
    }),
  )
  await page.route('**/api/teacher/courses/c1/lessons', (route) =>
    route.fulfill({
      json: [
        { id: 'l1', title: 'Приветствия', position: 1 },
        { id: 'l2', title: 'На рынке', position: 2 },
      ],
    }),
  )
  // Every part holds no items (the page asks for each part's items).
  await page.route(
    '**/api/teacher/courses/c1/lessons/*/parts/*/items',
    (route) => route.fulfill({ json: [] }),
  )
  await page.route('**/api/teacher/courses/c1/lessons/l1/parts', (route) =>
    route.fulfill({ json: partsOfL1 }),
  )
  await page.route('**/api/teacher/courses/c1/lessons/l2/parts', (route) =>
    route.fulfill({ json: [] }),
  )
}

function overflow(page: Page) {
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )
}

// What the focused element is called: its `aria-label`, or its text.
function focusedName(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    return el?.getAttribute('aria-label') ?? el?.textContent?.trim() ?? ''
  })
}

// A dialog at 360 px: it fits the screen and its text is not cut.
async function expectDialogFits(page: Page, where: string) {
  const dialog = page.getByRole('dialog')
  const box = (await dialog.boundingBox())!
  const size = page.viewportSize()!
  expect(box.x, `${where}: left`).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width, `${where}: right`).toBeLessThanOrEqual(size.width)
  expect(box.height, `${where}: height`).toBeLessThanOrEqual(size.height)
  expect(await overflow(page), `${where}: page scroll`).toBeLessThanOrEqual(0)
  const clipped = await dialog.evaluate((node) =>
    Array.from(node.querySelectorAll('h2, p, label, button'))
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.textContent),
  )
  expect(clipped, `${where}: clipped text`).toEqual([])
}

async function expectStacked(above: Locator, below: Locator, where: string) {
  const first = (await above.boundingBox())!
  const second = (await below.boundingBox())!
  expect(first.y + first.height, `${where}: stacked`).toBeLessThanOrEqual(
    second.y + 1,
  )
  expect(Math.abs(first.x - second.x), `${where}: aligned`).toBeLessThanOrEqual(
    1,
  )
}

// The names of the next `steps` focused elements; OUTSIDE when focus left the dialog.
async function tabWithin(page: Page, key: string, steps: number) {
  const seen: string[] = []
  for (let step = 0; step < steps; step++) {
    await page.keyboard.press(key)
    seen.push(
      await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null
        // body is the browser's own controls: Tab may pass through, never to the page behind
        if (el === document.body) return 'BODY'
        if (el?.closest('dialog') === null) return 'OUTSIDE'
        return el?.getAttribute('aria-label') ?? el?.textContent?.trim() ?? ''
      }),
    )
  }
  return seen
}

// The first Tab stops are `expected`; after them the dialog keeps Tab: it passes through
// the close control and the browser's own controls and never reaches the page behind.
async function expectTrapped(page: Page, key: string, expected: string[]) {
  expect(await tabWithin(page, key, expected.length)).toEqual(expected)
  expect(await tabWithin(page, key, 8)).not.toContain('OUTSIDE')
}

const SKIP_WEBKIT_PHONE =
  'Mobile WebKit emulation moves no focus with the Tab key'

test('[web-content-structure/R9-S15] The lesson page works by keyboard in Russian and fits at 200% zoom', async ({
  page,
  playwright,
  baseURL,
  browserName,
  isMobile,
}) => {
  test.skip(browserName === 'webkit' && isMobile, SKIP_WEBKIT_PHONE)
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await chooseLanguage(page, 'ru')
  await mockLesson(page, [
    { id: 'p1', title: 'Лексика', position: 1 },
    { id: 'p2', title: 'Диалоги', position: 2 },
  ])
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/teacher/courses/c1/lessons/l1')
  await expect(page.getByRole('button', { name: ru.parts.add })).toBeVisible()
  await expect(
    page.getByRole('list', { name: ru.parts.listLabel }),
  ).toBeVisible()

  // the order: skip link, rail, the tree, then each head as Delete, Rename, Up, Down, hide and its "Add item", "Add part"
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
  const order: string[] = []
  for (let step = 0; step < 40; step++) {
    await page.keyboard.press(tabKey(browserName))
    order.push(await focusedName(page))
    if (order[order.length - 1] === ru.parts.add) break
  }
  expect(order[0]).toBe(ru.frame.skipToMain)
  expect(order.slice(order.indexOf(ru.tree.hide))).toEqual([
    ru.tree.hide,
    ru.tree.toggleFor.replace('{{title}}', 'Приветствия'),
    'Приветствия',
    'Лексика',
    'Диалоги',
    ru.tree.toggleFor.replace('{{title}}', 'На рынке'),
    'На рынке',
    ru.lessons.add,
    ru.lessons.rename.actionFor.replace('{{title}}', 'Приветствия'),
    ru.lessonPreview.actionFor.replace('{{title}}', 'Приветствия'),
    ru.homeworkSelect.start,
    ru.imports.entry,
    ru.live.start.action,
    `${ru.parts.delete.action}: Лексика`,
    `${ru.parts.rename.action}: Лексика`,
    `${ru.parts.move.down}: Лексика`,
    ru.parts.visibility.hideFor.replace('{{title}}', 'Лексика'),
    ru.items.add,
    `${ru.parts.delete.action}: Диалоги`,
    `${ru.parts.rename.action}: Диалоги`,
    `${ru.parts.move.up}: Диалоги`,
    ru.parts.visibility.hideFor.replace('{{title}}', 'Диалоги'),
    ru.items.add,
    ru.parts.add,
  ])

  // 200% browser zoom of a 1280 px window is a 640 px window
  await page.setViewportSize({ width: 640, height: 400 })
  await page.goto('/teacher/courses/c1/lessons/l1')
  await expect(
    page.getByRole('list', { name: ru.parts.listLabel }),
  ).toBeVisible()
  expect(await overflow(page)).toBeLessThanOrEqual(0)
  const clipped = await page.evaluate(() =>
    Array.from(document.body.querySelectorAll('button, a, h1, h2, p'))
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => `${el.tagName.toLowerCase()} ${el.textContent}`),
  )
  expect(clipped).toEqual([])
})

for (const code of ['en', 'ru'] as const) {
  const copy = code === 'ru' ? ru : en

  test(`[web-content-structure/R10-S11] The create dialog fits a phone and traps Tab (${code})`, async ({
    page,
    playwright,
    baseURL,
    browserName,
    isMobile,
  }) => {
    test.skip(browserName === 'webkit' && isMobile, SKIP_WEBKIT_PHONE)
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
    if (code === 'ru') await chooseLanguage(page, 'ru')
    await mockLesson(page, [])
    let posts = 0
    await page.route('**/api/teacher/courses/c1/lessons/l1/parts', (route) => {
      if (route.request().method() === 'GET') {
        return route.fulfill({
          json: [{ id: 'p1', title: longTitle, position: 1 }],
        })
      }
      posts += 1
      return route.fulfill(
        posts === 1
          ? problemBody(400, 'VALIDATION_FAILED', [
              { field: 'title', code: 'REQUIRED' },
            ])
          : problemBody(409, 'PART_LIMIT_REACHED'),
      )
    })
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/teacher/courses/c1/lessons/l1')
    const add = page.getByRole('button', { name: copy.parts.add })
    await add.click()
    const dialog = page.getByRole('dialog', { name: copy.parts.create.title })
    await expect(dialog).toBeVisible()
    const title = dialog.getByLabel(copy.parts.create.titleLabel)
    await expect(title).toBeFocused()
    const cancel = dialog.getByRole('button', {
      name: copy.parts.create.cancel,
    })
    const submit = dialog.getByRole('button', {
      name: copy.parts.create.submit,
    })
    await expectDialogFits(page, 'create dialog')
    await expectStacked(cancel, submit, 'create dialog')

    // a field error, then the limit banner
    await submit.click()
    await expect(dialog.getByText(copy.fieldErrors.REQUIRED)).toBeVisible()
    await expectDialogFits(page, 'create dialog with a field error')
    await title.fill('Dialogues')
    await submit.click()
    await expect(dialog.getByText(copy.errors.PART_LIMIT_REACHED)).toBeVisible()
    await expectDialogFits(page, 'create dialog with the limit banner')
    await expectStacked(cancel, submit, 'create dialog with the banner')

    // Tab stays inside: Title, Cancel, Create part, and round again
    const key = tabKey(browserName)
    await title.focus()
    await expectTrapped(page, key, [
      copy.parts.create.cancel,
      copy.parts.create.submit,
    ])
    await title.focus()

    // Escape closes it and focus returns to "Add part"
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(add).toBeFocused()
  })

  test(`[web-content-structure/R11-S13] The rename dialog fits a phone and the head tabs in order (${code})`, async ({
    page,
    playwright,
    baseURL,
    browserName,
    isMobile,
  }) => {
    test.skip(browserName === 'webkit' && isMobile, SKIP_WEBKIT_PHONE)
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
    if (code === 'ru') await chooseLanguage(page, 'ru')
    await mockLesson(page, [
      { id: 'p1', title: 'Short', position: 1 },
      { id: 'p2', title: longTitle, position: 2 },
      { id: 'p3', title: 'Last', position: 3 },
    ])
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/teacher/courses/c1/lessons/l1')
    const rename = page.getByRole('button', {
      name: `${copy.parts.rename.action}: ${longTitle}`,
    })

    // Delete, Rename, Up, Down, hide inside the head of the middle part
    const key = tabKey(browserName)
    await page
      .getByRole('button', {
        name: `${copy.parts.delete.action}: ${longTitle}`,
      })
      .focus()
    const order: string[] = []
    for (let step = 0; step < 4; step++) {
      await page.keyboard.press(key)
      order.push(await focusedName(page))
    }
    expect(order).toEqual([
      `${copy.parts.rename.action}: ${longTitle}`,
      `${copy.parts.move.up}: ${longTitle}`,
      `${copy.parts.move.down}: ${longTitle}`,
      copy.parts.visibility.hideFor.replace('{{title}}', longTitle),
    ])

    // the dialog fits, stacked buttons, Tab trapped, Escape returns to "Rename"
    await rename.click()
    const dialog = page.getByRole('dialog', { name: copy.parts.rename.title })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByLabel(copy.parts.create.titleLabel)).toBeFocused()
    await expectDialogFits(page, 'rename dialog')
    await expectStacked(
      dialog.getByRole('button', { name: copy.parts.create.cancel }),
      dialog.getByRole('button', { name: copy.parts.rename.submit }),
      'rename dialog',
    )
    await expectTrapped(page, key, [
      copy.parts.create.cancel,
      copy.parts.rename.submit,
    ])
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(rename).toBeFocused()
  })

  test(`[web-content-structure/R12-S9] The delete dialog fits a phone and traps Tab (${code})`, async ({
    page,
    playwright,
    baseURL,
    browserName,
    isMobile,
  }) => {
    test.skip(browserName === 'webkit' && isMobile, SKIP_WEBKIT_PHONE)
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
    if (code === 'ru') await chooseLanguage(page, 'ru')
    await mockLesson(page, [{ id: 'p1', title: longTitle, position: 1 }])
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/teacher/courses/c1/lessons/l1')
    const del = page.getByRole('button', {
      name: `${copy.parts.delete.action}: ${longTitle}`,
    })
    await del.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    // off the Close button under the pointer: its tooltip would take the first Escape
    await page.mouse.move(0, 0)
    await expect(dialog.getByRole('heading')).toHaveText(
      copy.parts.delete.title.replace('{{title}}', longTitle),
    )
    // the count answered (0: no line), so the dialog no longer changes its height
    await expect(dialog.getByRole('status')).toHaveText('')
    await expectDialogFits(page, 'delete dialog')
    const keep = dialog.getByRole('button', { name: copy.parts.delete.cancel })
    const confirm = dialog.getByRole('button', {
      name: copy.parts.delete.confirm,
    })
    await expectStacked(keep, confirm, 'delete dialog')

    // Tab: Keep part, Delete part, and round again; Escape returns to "Delete"
    const key = tabKey(browserName)
    await keep.focus()
    await expectTrapped(page, key, [copy.parts.delete.confirm])
    await keep.focus()
    await expect(
      page.locator(`button[aria-label="${copy.ui.closeDialog}"] + span`),
    ).toBeHidden()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(del).toBeFocused()
  })

  test(`[web-content-structure/R13-S8] The part count line fits a phone (${code})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
    if (code === 'ru') await chooseLanguage(page, 'ru')
    await mockLesson(page, [{ id: 'p1', title: longTitle, position: 1 }])
    let failed = false
    await page.route('**/parts/p1/delete-impact', (route) =>
      route.fulfill(
        failed
          ? problemBody(500, 'INTERNAL_ERROR')
          : { json: { affectedStudents: 3 } },
      ),
    )
    for (const run of ['count', 'failed'] as const) {
      const where = `${code} ${run}`
      failed = run === 'failed'
      await page.setViewportSize({ width: 360, height: 800 })
      await page.goto('/teacher/courses/c1/lessons/l1')
      await page
        .getByRole('button', {
          name: `${copy.parts.delete.action}: ${longTitle}`,
        })
        .click()
      const dialog = page.getByRole('dialog')
      const line = dialog.getByRole('status')
      await expect(line, where).toHaveText(
        run === 'count'
          ? copy.parts.delete.impact_other.replace('{{count, number}}', '3')
          : copy.deleteImpact.failed,
      )
      // fits, nothing clipped (the line's paragraph included), the buttons stacked
      await expectDialogFits(page, where)
      await expectStacked(
        dialog.getByRole('button', { name: copy.parts.delete.cancel }),
        dialog.getByRole('button', { name: copy.parts.delete.confirm }),
        where,
      )
      const text = await line.locator('p').evaluate((node) => {
        const style = getComputedStyle(node)
        return {
          nowrap: style.whiteSpace === 'nowrap',
          ellipsis: style.textOverflow === 'ellipsis',
          lines: Math.round(
            node.getBoundingClientRect().height / parseFloat(style.lineHeight),
          ),
        }
      })
      expect(text.nowrap, where).toBe(false)
      expect(text.ellipsis, where).toBe(false)
      if (run === 'count') expect(text.lines, where).toBeGreaterThan(1)

      // shorter than the dialog: it scrolls inside itself and its last button can be reached
      await page.setViewportSize({ width: 360, height: 400 })
      const box = (await dialog.boundingBox())!
      expect(box.y + box.height, `${where}: bottom at 400`).toBeLessThanOrEqual(
        400,
      )
      const last = dialog.getByRole('button').last()
      await last.scrollIntoViewIfNeeded()
      await expect(last, where).toBeInViewport()
      expect(await overflow(page), where).toBeLessThanOrEqual(0)
      await dialog
        .getByRole('button', { name: copy.parts.delete.cancel })
        .click()
      await expect(dialog).toHaveCount(0)
    }
  })

  test(`[web-content-structure/R13-S9] Keyboard and focus in the part delete dialog do not change with the count (${code})`, async ({
    page,
    playwright,
    baseURL,
    browserName,
    isMobile,
  }) => {
    test.skip(browserName === 'webkit' && isMobile, SKIP_WEBKIT_PHONE)
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
    if (code === 'ru') await chooseLanguage(page, 'ru')
    await mockLesson(page, [
      { id: 'p1', title: 'Short', position: 1 },
      { id: 'p2', title: 'Last', position: 2 },
    ])
    let release: () => void = () => undefined
    await page.route('**/parts/p2/delete-impact', async (route) => {
      await new Promise<void>((resolve) => {
        release = resolve
      })
      await route
        .fulfill({ json: { affectedStudents: 3 } })
        .catch(() => undefined)
    })
    let deletes = 0
    page.on('request', (request) => {
      if (request.method() === 'DELETE') deletes += 1
    })
    const key = tabKey(browserName)
    for (const run of ['held', 'answered'] as const) {
      await page.setViewportSize({ width: 360, height: 800 })
      await page.goto('/teacher/courses/c1/lessons/l1')
      const opener = page.getByRole('button', {
        name: `${copy.parts.delete.action}: Last`,
      })
      await opener.focus()
      await page.keyboard.press('Enter')
      const dialog = page.getByRole('dialog')
      const keep = dialog.getByRole('button', {
        name: copy.parts.delete.cancel,
      })
      const line = dialog.getByRole('status')
      await expect(keep, run).toBeFocused()
      await expect(line).toHaveText(copy.deleteImpact.loading)
      if (run === 'answered') {
        release()
        await expect(line).toHaveText(
          copy.parts.delete.impact_other.replace('{{count, number}}', '3'),
        )
        await expect(keep, run).toBeFocused()
      }

      // Tab: Keep part, Delete part, and round again; the line takes no focus
      await expectTrapped(page, key, [copy.parts.delete.confirm])
      expect(
        await page.evaluate(
          () => document.activeElement?.closest('[role="status"]') ?? null,
        ),
      ).toBeNull()

      // Escape closes the idle dialog, also while the count loads
      await keep.focus()
      if (run === 'held') {
        await expect(line).toHaveText(copy.deleteImpact.loading)
      }
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      await expect(opener, run).toBeFocused()
      release()
    }
    expect(deletes).toBe(0)
  })
}

// Hidden parts (web-content-structure R30).

const hiddenLong = 'Я'.repeat(200)

for (const code of ['en', 'ru'] as const) {
  const copy = code === 'ru' ? ru : en

  test(`[web-content-structure/R30-S2] A hidden part with a long title wraps on a phone screen (${code})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
    if (code === 'ru') await chooseLanguage(page, 'ru')
    await mockLesson(page, [
      { id: 'p1', title: hiddenLong, position: 1, hidden: true },
      { id: 'p2', title: 'Разминка', position: 2, hidden: false },
    ])
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/teacher/courses/c1/lessons/l1')
    const list = page.getByRole('list', { name: copy.parts.listLabel })
    const heading = list.getByRole('heading', { level: 2, name: hiddenLong })
    await expect(heading).toBeVisible()
    const mark = list.getByText(copy.parts.hidden.mark, { exact: true })
    await expect(mark).toBeVisible()
    // both item lists answered, so nothing moves below the heads any more
    await expect(
      list.getByRole('button', { name: copy.items.add, exact: true }),
    ).toHaveCount(2)

    // the title, the mark and every action stand inside the screen, none of them cut
    const actions = (title: string, show: string) =>
      [
        copy.parts.delete.actionFor,
        copy.parts.rename.actionFor,
        copy.parts.move.upFor,
        copy.parts.move.downFor,
        show,
      ].map((name) =>
        list.getByRole('button', {
          name: name.replace('{{title}}', title),
          exact: true,
        }),
      )
    const showAll = page.getByRole('button', {
      name: copy.parts.visibility.showAll,
      exact: true,
    })
    for (const target of [
      heading,
      mark,
      showAll,
      ...actions(hiddenLong, copy.parts.visibility.showFor),
      ...actions('Разминка', copy.parts.visibility.hideFor),
    ]) {
      await expect(target).toBeVisible()
      const box = (await target.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(360)
      expect(
        await target.evaluate(
          (node) => node.scrollWidth <= node.clientWidth + 1,
        ),
      ).toBe(true)
    }
    // the long title takes several lines
    expect((await heading.boundingBox())!.height).toBeGreaterThan(60)
    expect(await overflow(page)).toBeLessThanOrEqual(0)
  })
}

test.describe('hidden parts on a touch screen', () => {
  test.use({ hasTouch: true })

  test('[web-content-structure/R30-S4] At 1024 a hidden part shows its actions without a selection and the drawer marks it', async ({
    page,
    playwright,
    baseURL,
  }) => {
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
    await chooseLanguage(page, 'ru')
    await mockLesson(page, [
      { id: 'p1', title: 'Страница 1', position: 1, hidden: true },
      { id: 'p2', title: 'Разминка', position: 2, hidden: false },
    ])
    await page.route(
      '**/api/teacher/courses/c1/lessons/l1/parts/*/items',
      (route) => {
        const part = route.request().url().split('/').slice(-2)[0]
        return route.fulfill({
          json: [
            {
              id: `${part}-i1`,
              type: 'theory',
              title: null,
              payload: { text: 'Привет' },
              position: 1,
              version: 1,
              createdAt: '2026-01-01T00:00:00Z',
              updatedAt: '2026-01-01T00:00:00Z',
            },
          ],
        })
      },
    )
    await page.setViewportSize({ width: 1024, height: 800 })
    await page.goto('/teacher/courses/c1/lessons/l1')
    for (const title of ['Страница 1', 'Разминка']) {
      await expect(
        page
          .getByRole('list', {
            name: ru.items.listLabel.replace('{{title}}', title),
          })
          .getByRole('button'),
      ).toHaveCount(1)
    }

    // nothing is selected, and only the hidden part's head shows its actions
    const head = (action: string, title: string) =>
      page.getByRole('button', {
        name: action.replace('{{title}}', title),
        exact: true,
      })
    for (const action of [
      ru.parts.delete.actionFor,
      ru.parts.rename.actionFor,
      ru.parts.visibility.showFor,
    ]) {
      await expect(head(action, 'Страница 1')).toBeVisible()
    }
    await expect(head(ru.parts.rename.actionFor, 'Разминка')).toHaveCount(0)

    // the drawer's link of the hidden part has the mark, the visible one has none
    await page.getByRole('button', { name: ru.tree.show }).tap()
    const drawer = page.getByRole('dialog', { name: ru.tree.label })
    await expect(
      drawer.getByRole('link', { name: /Страница 1/ }),
    ).toContainText(ru.parts.hidden.mark)
    await expect(drawer.getByRole('link', { name: /Разминка/ })).toBeVisible()
    await expect(
      drawer.getByRole('link', { name: /Разминка/ }),
    ).not.toContainText(ru.parts.hidden.mark)
  })
})
