import {
  expect,
  test,
  type Locator,
  type Page,
  type PlaywrightWorkerArgs,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi, tabKey } from './accounts'
import { csrf, post } from './itemSetup'
import { settle, stableBox } from './layout'

// Moving an item from the lesson page (web-content-structure R17, R26). The courses, lessons,
// parts and items are real; a held or failed answer is put on the one request it is about.

type Copy = typeof en

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key])

type Source = {
  playwright: PlaywrightWorkerArgs['playwright']
  baseURL?: string
}

async function login(page: Page, { playwright, baseURL }: Source) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
}

type Made = {
  courseId: string
  lessonId: string
  partIds: string[]
  // The address of the lesson page, with the given item selected.
  url: (itemId?: string) => string
  itemsPath: (part: number) => string
}

async function makeLesson(
  page: Page,
  courseId: string,
  title: string,
  parts: string[],
): Promise<Made> {
  const lessons = `teacher/courses/${courseId}/lessons`
  const lessonId = String((await post(page, lessons, { title })).id)
  const partsPath = `${lessons}/${lessonId}/parts`
  const partIds: string[] = []
  for (const part of parts) {
    partIds.push(String((await post(page, partsPath, { title: part })).id))
  }
  return {
    courseId,
    lessonId,
    partIds,
    url: (itemId) =>
      `/teacher/courses/${courseId}/lessons/${lessonId}` +
      (itemId ? `?item=${itemId}` : ''),
    itemsPath: (part) => `${partsPath}/${partIds[part]}/items`,
  }
}

async function makeCourse(
  page: Page,
  title: string,
  instructionLanguage: 'en' | 'ru' = 'en',
) {
  const course = await post(page, 'teacher/courses', {
    title,
    instructionLanguage,
    targetLanguage: null,
  })
  return String(course.id)
}

async function makeItem(
  page: Page,
  path: string,
  title: string,
  text = `Text of ${title}`,
) {
  const made = await post(page, path, {
    type: 'theory',
    title,
    payload: { text },
  })
  return String(made.id)
}

async function itemsOf(page: Page, path: string) {
  const response = await page.request.get(`/api/${path}`, {
    headers: await csrf(page),
  })
  expect(response.status(), path).toBe(200)
  return (await response.json()) as {
    id: string | number
    title: string | null
    payload: { text: string }
  }[]
}

const moveButton = (page: Page, t: Copy, title: string) =>
  page.getByRole('button', {
    name: fill(t.items.move.actionFor, { title }),
    exact: true,
  })

const dialogOf = (page: Page) => page.getByRole('dialog')

const selectsOf = (dialog: Locator, t: Copy) => ({
  course: dialog.getByRole('combobox', { name: t.coursePicker.field }),
  lesson: dialog.getByRole('combobox', { name: t.items.moveTo.lesson }),
  part: dialog.getByRole('combobox', { name: t.items.moveTo.part }),
})

const button = (dialog: Locator, name: string) =>
  dialog.getByRole('button', { name, exact: true })

const itemsMovePath = '**/items/*/move'

const problem = (status: number, code: string) => ({
  status,
  contentType: 'application/problem+json',
  body: JSON.stringify({ status, code }),
})

// Holds every request of the pattern and method until `release`; `continue`s it then.
async function holdUntil(
  page: Page,
  pattern: string,
  method: string,
  answer?: { status: number; contentType?: string; body: string },
) {
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(pattern, async (route) => {
    if (route.request().method() !== method) return route.fallback()
    await gate
    if (answer) await route.fulfill(answer)
    else await route.fallback()
  })
  return release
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

// The dialog is inside the window, scrolls inside itself when its content is taller, and
// nothing in it is cut or wider than it (a closed select may clip its option).
async function expectDialogFits(page: Page, dialog: Locator, where: string) {
  await noHorizontalScroll(page, where)
  const found = await dialog.evaluate((node) => {
    const box = node.getBoundingClientRect()
    const cut: string[] = []
    for (const element of node.querySelectorAll('h2, p, label, button, span')) {
      const own = element.getBoundingClientRect()
      if (own.width === 0) continue
      const style = getComputedStyle(element)
      // hidden text for screen readers and the size keeper of a busy button
      if (style.visibility === 'hidden' || own.width <= 1) continue
      if (own.left < box.left - 0.5 || own.right > box.right + 0.5) {
        cut.push(`${element.tagName} outside: ${element.textContent}`)
      }
      if (style.textOverflow === 'ellipsis') {
        cut.push(`${element.tagName} ellipsis: ${element.textContent}`)
      }
    }
    return {
      top: box.top,
      left: box.left,
      right: box.right,
      bottom: box.bottom,
      width: window.innerWidth,
      height: window.innerHeight,
      sideways: node.scrollWidth - node.clientWidth,
      taller: node.scrollHeight - node.clientHeight,
      overflowY: getComputedStyle(node).overflowY,
      cut,
    }
  })
  expect(found.cut, where).toEqual([])
  expect(
    found.sideways,
    `${where}: dialog scrolls sideways`,
  ).toBeLessThanOrEqual(0)
  expect(found.left, where).toBeGreaterThanOrEqual(0)
  expect(found.right, where).toBeLessThanOrEqual(found.width)
  expect(found.top, where).toBeGreaterThanOrEqual(0)
  expect(found.bottom, where).toBeLessThanOrEqual(found.height)
  if (found.taller > 0) expect(found.overflowY, where).toBe('auto')
}

// The two foot buttons are one above the other, the safe choice first.
async function expectStacked(first: Locator, second: Locator, where: string) {
  const [a, b] = [await stableBox(first), await stableBox(second)]
  expect(b.y, `${where}: stacked`).toBeGreaterThanOrEqual(a.y + a.height)
  expect(Math.abs(b.x - a.x), `${where}: one column`).toBeLessThan(1)
}

for (const [lang, t] of [
  ['en', en],
  ['ru', ru],
] as const) {
  test(`[web-content-structure/R26-S3] The dialog fits a phone with 200-letter titles in ${lang}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.slow()
    await login(page, { playwright, baseURL })
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    const long = (letter: string) => letter.repeat(200)
    const courseId = await makeCourse(page, long('Щ'))
    const source = await makeLesson(page, courseId, long('Я'), [
      long('Ж'),
      long('Ю'),
    ])
    await makeLesson(page, courseId, long('Ы'), [long('Э')])
    const itemId = await makeItem(page, source.itemsPath(0), long('Ф'))
    await page.setViewportSize({ width: 360, height: 640 })
    await page.goto(source.url(itemId))
    await moveButton(page, t, long('Ф')).click()

    const dialog = dialogOf(page)
    const { lesson, part } = selectsOf(dialog, t)
    const cancel = button(dialog, t.items.moveTo.cancel)
    await expect(part).toBeEnabled()
    await expectDialogFits(page, dialog, 'first step')
    await expectStacked(
      cancel,
      button(dialog, t.items.moveTo.submit),
      'first step',
    )

    await lesson.selectOption({ label: long('Ы') })
    await expect(part).toBeEnabled()
    await button(dialog, t.items.moveTo.continue).click()
    const back = button(dialog, t.items.moveTo.back)
    const move = button(dialog, t.items.moveTo.submit)
    await expect(back).toBeFocused()
    await expectDialogFits(page, dialog, 'confirm step')
    await expectStacked(back, move, 'confirm step')

    await page.route(itemsMovePath, (route) =>
      route.fulfill(problem(409, 'ITEM_LIMIT_REACHED')),
    )
    await move.click()
    await expect(dialog.getByRole('alert')).toContainText(long('Э'))
    await expectDialogFits(page, dialog, 'limit alert')
    await expectStacked(
      cancel,
      button(dialog, t.items.moveTo.continue),
      'limit alert',
    )

    await page.unroute(itemsMovePath)
    await page.route(itemsMovePath, (route) =>
      route.fulfill(problem(500, 'INTERNAL_ERROR')),
    )
    await button(dialog, t.items.moveTo.continue).click()
    await move.click()
    await expect(dialog.getByRole('alert')).toHaveText(t.errors.INTERNAL_ERROR)
    await expectDialogFits(page, dialog, 'failed move')
    await expectStacked(back, move, 'failed move')

    // 404 with every choice still listed: it is the item that is gone.
    await page.unroute(itemsMovePath)
    await page.route(itemsMovePath, (route) =>
      route.fulfill(problem(404, 'NOT_FOUND')),
    )
    await move.click()
    await expect(dialog.getByRole('alert')).toHaveText(t.items.moveTo.gone)
    await expect(button(dialog, t.items.moveTo.close)).toBeFocused()
    await expectDialogFits(page, dialog, 'gone')
  })
}

test('[web-content-structure/R26-S4] The dialog is used by keyboard: the order of both steps, no leaving it, Escape back to "Move"', async ({
  page,
  playwright,
  baseURL,
  browserName,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium')
  await login(page, { playwright, baseURL })
  const courseId = await makeCourse(page, 'English B1')
  const source = await makeLesson(page, courseId, 'Greetings', [
    'Vocabulary',
    'Dialogues',
  ])
  await makeLesson(page, courseId, 'At the market', ['Prices'])
  const itemId = await makeItem(page, source.itemsPath(0), 'Theory one')
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(source.url(itemId))
  const opener = moveButton(page, en, 'Theory one')
  const tab = tabKey(browserName)
  const dialog = dialogOf(page)
  const { course, lesson, part } = selectsOf(dialog, en)
  const close = button(dialog, en.ui.closeDialog)

  // Presses Tab after the last control: focus must not land on anything behind the dialog.
  async function expectKept() {
    await page.keyboard.press(tab)
    expect(
      await page.evaluate(
        () =>
          document.activeElement === document.body ||
          document.activeElement?.closest('dialog') !== null,
      ),
    ).toBe(true)
  }

  await opener.focus()
  await page.keyboard.press('Enter')
  await expect(course).toBeFocused()
  await expect(part).toBeEnabled()
  await page.keyboard.press(`Shift+${tab}`)
  await expect(close).toBeFocused()
  for (const control of [
    course,
    lesson,
    part,
    button(dialog, en.items.moveTo.cancel),
    button(dialog, en.items.moveTo.submit),
  ]) {
    await page.keyboard.press(tab)
    await expect(control).toBeFocused()
  }
  await expectKept()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(opener).toBeFocused()

  await page.keyboard.press('Enter')
  await expect(part).toBeEnabled()
  await lesson.selectOption({ label: 'At the market' })
  await expect(part).toBeEnabled()
  const goOn = button(dialog, en.items.moveTo.continue)
  await goOn.focus()
  await page.keyboard.press('Enter')
  const back = button(dialog, en.items.moveTo.back)
  await expect(back).toBeFocused()
  await page.keyboard.press(`Shift+${tab}`)
  await expect(close).toBeFocused()
  for (const control of [back, button(dialog, en.items.moveTo.submit)]) {
    await page.keyboard.press(tab)
    await expect(control).toBeFocused()
  }
  await expectKept()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(opener).toBeFocused()
})

for (const run of ['loaded part', 'another lesson', 'part not loaded']) {
  test(`[web-content-structure/R26-S5] On phones after a move: ${run}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await login(page, { playwright, baseURL })
    const courseId = await makeCourse(page, 'English B1')
    const source = await makeLesson(page, courseId, 'Greetings', [
      'Vocabulary',
      'Dialogues',
    ])
    await makeLesson(page, courseId, 'At the market', ['Prices'])
    const ids: string[] = []
    for (const title of ['A', 'B', 'C']) {
      ids.push(await makeItem(page, source.itemsPath(0), title))
    }
    await page.setViewportSize({ width: 360, height: 640 })
    if (run === 'part not loaded') {
      await holdUntil(page, `**/parts/${source.partIds[1]}/items`, 'GET')
    }
    // the outline first, so that the editor view is an entry above it
    await page.goto(source.url())
    const rows = page.getByRole('list', { name: 'Items in “Vocabulary”' })
    await rows.getByRole('button', { name: /Text of B/ }).click()
    await expect(page).toHaveURL(new RegExp(`item=${ids[1]}`))
    const history = await page.evaluate(() => window.history.length)
    // Records whether the status region that gets the message was in the page without it.
    await page.evaluate(() => {
      const seen = new WeakSet<Element>()
      const state = window as unknown as { wasEmpty?: boolean }
      new MutationObserver(() => {
        for (const region of document.querySelectorAll('[role="status"]')) {
          const text = region.textContent ?? ''
          if (text === '') seen.add(region)
          else if (text.startsWith('Item moved')) {
            state.wasEmpty = seen.has(region)
          }
        }
      }).observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
      })
    })

    await moveButton(page, en, 'B').click()
    const dialog = dialogOf(page)
    const { lesson, part } = selectsOf(dialog, en)
    await expect(part).toBeEnabled()
    if (run === 'another lesson') {
      await lesson.selectOption({ label: 'At the market' })
      await expect(part).toBeEnabled()
      await button(dialog, en.items.moveTo.continue).click()
    }
    await button(dialog, en.items.moveTo.submit).click()
    await expect(dialog).toHaveCount(0)

    if (run === 'loaded part') {
      await expect(page).toHaveURL(new RegExp(`item=${ids[1]}`))
      await expect(page.getByText('Item 1 of 1 in “Dialogues”')).toBeVisible()
      await expect(
        page.getByRole('status').filter({
          hasText: fill(en.items.movedTo, { part: 'Dialogues' }),
        }),
      ).toHaveCount(1)
      await expect(moveButton(page, en, 'B')).toBeFocused()
      return
    }
    await expect(page).toHaveURL(new RegExp(`${source.lessonId}$`))
    expect(await page.evaluate(() => window.history.length)).toBe(history)
    await expect(rows.getByRole('button')).toHaveCount(2)
    await expect(rows.getByRole('button', { name: /Text of C/ })).toBeFocused()
    const text =
      run === 'another lesson'
        ? fill(en.items.movedToLesson, { lesson: 'At the market' })
        : fill(en.items.movedTo, { part: 'Dialogues' })
    await expect(
      page.getByRole('status').filter({ hasText: text }).getByText(text),
    ).toBeVisible()
    const link = page.getByRole('link', {
      name: fill(en.items.moveTo.openLesson, { lesson: 'At the market' }),
    })
    if (run === 'another lesson') await expect(link).toBeVisible()
    else
      await expect(page.getByRole('link', { name: /^Open “/ })).toHaveCount(0)
    expect(
      await page.evaluate(
        () => (window as unknown as { wasEmpty?: boolean }).wasEmpty,
      ),
    ).toBe(true)
  })
}

for (const width of [1280, 360]) {
  for (const [scenario, run] of [
    ['R17-S11', 'another lesson'],
    ['R17-S23', 'part not loaded'],
  ]) {
    test(`[web-content-structure/${scenario}] A long outline: the status is scrolled into the window at ${width} px (${run})`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      await login(page, { playwright, baseURL })
      const courseId = await makeCourse(page, 'English B1')
      const source = await makeLesson(page, courseId, 'Greetings', [
        'Vocabulary',
        'Dialogues',
      ])
      await makeLesson(page, courseId, 'At the market', ['Prices'])
      const ids: string[] = []
      for (let index = 1; index <= 16; index++) {
        ids.push(await makeItem(page, source.itemsPath(0), `Item ${index}.`))
      }
      await page.setViewportSize({ width, height: 640 })
      if (run === 'part not loaded') {
        await holdUntil(page, `**/parts/${source.partIds[1]}/items`, 'GET')
      }
      await page.goto(source.url())
      const rows = page.getByRole('list', { name: 'Items in “Vocabulary”' })
      // a row near the end: the top of the outline is above the window
      await rows.getByRole('button', { name: /Text of Item 14\./ }).click()
      await expect(page).toHaveURL(new RegExp(`item=${ids[13]}`))
      await expect(moveButton(page, en, 'Item 14.')).toBeVisible()
      if (width >= 1024) {
        await page.evaluate(() =>
          window.scrollTo(0, document.documentElement.scrollHeight),
        )
        expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(200)
      }

      await moveButton(page, en, 'Item 14.').click()
      const dialog = dialogOf(page)
      const { lesson, part } = selectsOf(dialog, en)
      await expect(part).toBeEnabled()
      if (run === 'another lesson') {
        await lesson.selectOption({ label: 'At the market' })
        await expect(part).toBeEnabled()
        await button(dialog, en.items.moveTo.continue).click()
      }
      await button(dialog, en.items.moveTo.submit).click()
      await expect(dialog).toHaveCount(0)

      const text =
        run === 'another lesson'
          ? fill(en.items.movedToLesson, { lesson: 'At the market' })
          : fill(en.items.movedTo, { part: 'Dialogues' })
      await expect(
        page.getByRole('status').filter({ hasText: text }).getByText(text),
      ).toBeInViewport({ ratio: 1 })
      if (run === 'another lesson') {
        await expect(
          page.getByRole('link', {
            name: fill(en.items.moveTo.openLesson, {
              lesson: 'At the market',
            }),
          }),
        ).toBeInViewport({ ratio: 1 })
      }
      // the focus stays on the neighbour row
      await expect(
        rows.getByRole('button', { name: /Text of Item 15\./ }),
      ).toBeFocused()
    })
  }
}

test('[web-content-structure/R26-S6] The dialog, the status and the link work at 200% zoom', async ({
  page,
  playwright,
  baseURL,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium')
  await login(page, { playwright, baseURL })
  const long = (letter: string) => letter.repeat(200)
  const courseId = await makeCourse(page, long('Щ'))
  const source = await makeLesson(page, courseId, 'Greetings', ['Vocabulary'])
  await makeLesson(page, courseId, long('Ы'), [long('Э')])
  const itemId = await makeItem(page, source.itemsPath(0), long('Ф'))
  // 200% zoom of a 1280x800 window leaves 640x400 CSS px
  await page.setViewportSize({ width: 640, height: 400 })
  await page.goto(source.url(itemId))
  await moveButton(page, en, long('Ф')).click()
  const dialog = dialogOf(page)
  const { lesson, part } = selectsOf(dialog, en)
  await expect(part).toBeEnabled()
  await expectDialogFits(page, dialog, 'first step')
  await lesson.selectOption({ label: long('Ы') })
  await expect(part).toBeEnabled()
  await button(dialog, en.items.moveTo.continue).click()
  await expect(button(dialog, en.items.moveTo.back)).toBeFocused()
  await expectDialogFits(page, dialog, 'confirm step')
  for (const control of await dialog.getByRole('button').all()) {
    await control.scrollIntoViewIfNeeded()
    await expect(control).toBeInViewport({ ratio: 1 })
  }
  await button(dialog, en.items.moveTo.submit).click()
  await expect(dialog).toHaveCount(0)
  const status = page.getByText(
    fill(en.items.movedToLesson, { lesson: long('Ы') }),
  )
  const link = page.getByRole('link', {
    name: fill(en.items.moveTo.openLesson, { lesson: long('Ы') }),
  })
  for (const [name, element] of [
    ['status', status],
    ['link', link],
  ] as const) {
    await expect(element).toBeVisible()
    const cut = await element.evaluate((node) => {
      const box = node.getBoundingClientRect()
      return box.left < 0 || box.right > window.innerWidth
    })
    expect(cut, name).toBe(false)
  }
  await noHorizontalScroll(page, 'after the move')
})

test('[web-content-structure/R17-S22] A move against the real backend, in an English and a Russian course pair, and the link of the status', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.slow()
  await login(page, { playwright, baseURL })
  const pairs = [
    {
      language: 'en' as const,
      from: 'English B1',
      to: 'English B2',
      title: 'Theory one',
      text: 'Hello, world',
    },
    {
      language: 'ru' as const,
      from: 'Литература 9',
      to: 'Литература 10',
      title: 'Слова',
      text: 'Съешьте ещё этих мягких булок, ёж',
    },
  ]
  await page.setViewportSize({ width: 1280, height: 800 })
  for (const pair of pairs) {
    const fromId = await makeCourse(page, pair.from, pair.language)
    const toId = await makeCourse(page, pair.to, pair.language)
    const source = await makeLesson(page, fromId, `Lesson of ${pair.from}`, [
      'Part',
    ])
    const target = await makeLesson(page, toId, `Lesson of ${pair.to}`, [
      'Part',
    ])
    await makeItem(page, target.itemsPath(0), 'Already there')
    const itemId = await makeItem(
      page,
      source.itemsPath(0),
      pair.title,
      pair.text,
    )

    await page.goto(source.url(itemId))
    await moveButton(page, en, pair.title).click()
    const dialog = dialogOf(page)
    const { course, part } = selectsOf(dialog, en)
    await expect(part).toBeVisible()
    await course.selectOption({ label: pair.to })
    await expect(part).toBeEnabled()
    await button(dialog, en.items.moveTo.continue).click()
    await button(dialog, en.items.moveTo.submit).click()
    await expect(dialog).toHaveCount(0)
    await page
      .getByRole('link', {
        name: fill(en.items.moveTo.openLesson, {
          lesson: `Lesson of ${pair.to}`,
        }),
      })
      .click()

    const moved = page.getByRole('textbox', {
      name: en.items.editor.titleLabel,
      exact: true,
    })
    await expect(page).toHaveURL(target.url(itemId))
    await expect(moved).toHaveValue(pair.title)
    await expect(page.getByText('Item 2 of 2 in “Part”')).toBeVisible()
    await page.reload()
    await expect(moved).toHaveValue(pair.title)
    await expect(page.getByText('Item 2 of 2 in “Part”')).toBeVisible()
    const after = await itemsOf(page, target.itemsPath(0))
    expect(after.map((item) => item.title)).toEqual([
      'Already there',
      pair.title,
    ])
    expect(after[1].payload.text).toBe(pair.text)
    expect(await itemsOf(page, source.itemsPath(0))).toEqual([])
  }
})

test('[web-content-structure/R17-S8] The buttons of the confirm step do not move while the count loads, answers or fails', async ({
  page,
  playwright,
  baseURL,
}) => {
  await login(page, { playwright, baseURL })
  const courseId = await makeCourse(page, 'English B1')
  const source = await makeLesson(page, courseId, 'Greetings', ['Vocabulary'])
  await makeLesson(page, courseId, 'At the market', ['Prices'])
  const itemId = await makeItem(page, source.itemsPath(0), 'Theory one')
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 })
    const counts = [
      {
        status: 200,
        body: { affectedStudents: 3 },
        text: 'The lesson is open for 3 students. Their answers to this item will be deleted.',
      },
      { status: 200, body: { affectedStudents: 0 }, text: '' },
      { status: 500, body: {}, text: en.deleteImpact.failed },
    ]
    for (const count of counts) {
      await page.unroute('**/delete-impact')
      const release = await holdUntil(page, '**/delete-impact', 'GET', {
        status: count.status,
        contentType: 'application/json',
        body: JSON.stringify(count.body),
      })
      await page.goto(source.url(itemId))
      await moveButton(page, en, 'Theory one').click()
      const dialog = dialogOf(page)
      const { lesson, part } = selectsOf(dialog, en)
      await expect(part).toBeVisible()
      await lesson.selectOption({ label: 'At the market' })
      await expect(part).toBeEnabled()
      await button(dialog, en.items.moveTo.continue).click()
      await expect(dialog.getByText(en.deleteImpact.loading)).toBeVisible()
      const back = button(dialog, en.items.moveTo.back)
      const move = button(dialog, en.items.moveTo.submit)
      const before = [await stableBox(back), await stableBox(move)]
      release()
      await expect(dialog.getByText(en.deleteImpact.loading)).toHaveCount(0)
      if (count.text) {
        await expect(dialog.getByText(count.text)).toBeVisible()
      }
      await settle(page)
      const after = [await stableBox(back), await stableBox(move)]
      for (const [index, box] of after.entries()) {
        const where = `${width}, count ${count.status} "${count.text}"`
        expect(Math.abs(box.y - before[index].y), where).toBeLessThanOrEqual(1)
        expect(Math.abs(box.x - before[index].x), where).toBeLessThanOrEqual(1)
      }
      await expect(move).toBeEnabled()
      await expect(back).toBeFocused()
    }
  }
})

test('[web-content-structure/R17-S10] "Move item" keeps its width while the move runs, on both steps, in en and ru', async ({
  page,
  playwright,
  baseURL,
}) => {
  await login(page, { playwright, baseURL })
  const courseId = await makeCourse(page, 'English B1')
  const source = await makeLesson(page, courseId, 'Greetings', [
    'Vocabulary',
    'Dialogues',
  ])
  await makeLesson(page, courseId, 'At the market', ['Prices'])
  const itemId = await makeItem(page, source.itemsPath(0), 'Theory one')
  for (const [lang, t] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    if (lang === 'ru') {
      await page.setViewportSize({ width: 1280, height: 800 })
      await page.goto('/teacher')
      await chooseLanguage(page, 'ru')
    }
    for (const width of [1280, 360]) {
      for (const step of ['first', 'confirm']) {
        await page.setViewportSize({ width, height: 800 })
        const release = await holdUntil(page, itemsMovePath, 'POST', {
          ...problem(500, 'INTERNAL_ERROR'),
        })
        await page.goto(source.url(itemId))
        await moveButton(page, t, 'Theory one').click()
        const dialog = dialogOf(page)
        const { lesson, part } = selectsOf(dialog, t)
        await expect(part).toBeEnabled()
        if (step === 'confirm') {
          await lesson.selectOption({ label: 'At the market' })
          await expect(part).toBeEnabled()
          await button(dialog, t.items.moveTo.continue).click()
          await expect(button(dialog, t.items.moveTo.back)).toBeFocused()
        }
        const move = dialog.locator('button[type="submit"]')
        await expect(move).toHaveText(t.items.moveTo.submit)
        const before = await stableBox(move)
        await move.click()
        await expect(move).toHaveAttribute('aria-busy', 'true')
        await expect(move).toBeDisabled()
        await expect(move).toContainText(t.items.moveTo.submitting)
        const busy = await stableBox(move)
        const where = `${lang} ${width} ${step}`
        expect(Math.abs(busy.width - before.width), where).toBeLessThanOrEqual(
          1,
        )
        expect(
          Math.abs(busy.height - before.height),
          where,
        ).toBeLessThanOrEqual(1)
        release()
        await expect(dialog.getByRole('alert')).toBeVisible()
        await page.unroute(itemsMovePath)
      }
    }
  }
})
