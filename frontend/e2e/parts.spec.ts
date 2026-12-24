import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { ACCEPT } from '../src/api/headers'
import { chooseLanguage, createTeacherAndLoginInUi } from './accounts'

// The lesson page against mocked answers: its layout, tree and focus rules are browser
// behaviour. The part actions at the end run against the real backend.

const lessons = [
  { id: 'l1', title: 'Greetings', position: 1 },
  { id: 'l2', title: 'At the market', position: 2 },
  { id: 'l3', title: 'Past simple', position: 3 },
]

const parts = Array.from({ length: 15 }, (_, index) => ({
  id: `p${index + 1}`,
  title: index === 12 ? 'Quiz' : `Part number ${index + 1}`,
  position: index + 1,
}))

async function mockLessonPage(page: Page) {
  await page.route('**/api/teacher/courses/c1/students', (route) =>
    route.fulfill({ json: [] }),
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
    route.fulfill({ json: lessons }),
  )
  // Every part holds no items (the page asks for each part's items).
  await page.route(
    '**/api/teacher/courses/c1/lessons/*/parts/*/items',
    (route) => route.fulfill({ json: [] }),
  )
  await page.route('**/api/teacher/courses/c1/lessons/l1/parts', (route) =>
    route.fulfill({ json: parts }),
  )
  await page.route('**/api/teacher/courses/c1/lessons/l2/parts', (route) =>
    route.fulfill({
      json: [
        { id: 'p91', title: 'Prices', position: 1 },
        { id: 'p92', title: 'Bargaining', position: 2 },
      ],
    }),
  )
}

async function inViewport(page: Page, name: string) {
  const box = await page.getByRole('heading', { level: 2, name }).boundingBox()
  const size = page.viewportSize()!
  return box !== null && box.y >= 0 && box.y + box.height <= size.height
}

function treeLink(page: Page, name: string) {
  return page
    .getByRole('navigation', { name: en.tree.label })
    .getByRole('link', {
      name,
    })
}

test('[web-content-structure/R9-S1] A lesson title on the course page opens the lesson page', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLessonPage(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/teacher/courses/c1')

  await page.getByRole('link', { name: 'Greetings' }).click()

  await expect(page).toHaveURL(/\/teacher\/courses\/c1\/lessons\/l1$/)
  const title = page.getByRole('heading', { level: 1 })
  await expect(title).toHaveText('Greetings')
  await expect(title).toBeFocused()
  await expect(
    page.getByRole('navigation').getByRole('link', { name: en.rail.courses }),
  ).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('button', { name: /^Back/ })).toHaveCount(0)
})

test('[web-content-structure/R9-S8] With 100 lessons the current one, the last, is in view in the tree on open, in place and in the drawer', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLessonPage(page)
  const many = Array.from({ length: 100 }, (_, index) => ({
    id: `m${index + 1}`,
    title: `Lesson number ${index + 1}`,
    position: index + 1,
  }))
  await page.route('**/api/teacher/courses/c1/lessons', (route) =>
    route.fulfill({ json: many }),
  )
  await page.route('**/api/teacher/courses/c1/lessons/m100/parts', (route) =>
    route.fulfill({ json: [{ id: 'q1', title: 'Only part', position: 1 }] }),
  )
  const current = page
    .getByRole('navigation', { name: en.tree.label })
    .or(page.getByRole('dialog', { name: en.tree.label }))
    .getByRole('link', { name: 'Lesson number 100', exact: true })

  async function inTree() {
    const link = (await current.boundingBox())!
    const box = (await current
      .locator('xpath=ancestor::*[self::nav or self::dialog][1]')
      .boundingBox())!
    expect(link.y).toBeGreaterThanOrEqual(box.y)
    expect(link.y + link.height).toBeLessThanOrEqual(box.y + box.height)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  }

  // in place at 1280 px
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/teacher/courses/c1/lessons/m100')
  await expect(current).toBeVisible()
  await inTree()

  // in the drawer at 1024 px
  await page.setViewportSize({ width: 1024, height: 800 })
  await page.getByRole('button', { name: en.tree.show }).click()
  await expect(page.getByRole('dialog', { name: en.tree.label })).toBeVisible()
  await inTree()
})

test('[web-content-structure/R9-S3] The pending course name line keeps its height', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLessonPage(page)
  let release = () => {}
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/teacher/courses/c1', async (route) => {
    await released
    await route.fallback()
  })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/teacher/courses/c1/lessons/l1')
  const name = page
    .getByRole('navigation', { name: en.tree.label })
    .getByText(en.tree.course, { exact: true })
    .locator('xpath=following-sibling::p')

  await expect(name).toHaveText('')
  const pending = (await name.boundingBox())!.height

  release()
  await expect(name).toHaveText('English B1')
  const arrived = (await name.boundingBox())!.height
  expect(pending).toBeGreaterThan(0)
  expect(pending).toBeCloseTo(arrived, 1)
})

test('[web-content-structure/R9-S10] "Hide" shows at 80rem and wider, the drawer button below it', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLessonPage(page)

  // at 1280 px the tree is in place and "Hide" collapses it
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/teacher/courses/c1/lessons/l1')
  await expect(page.getByRole('button', { name: en.tree.hide })).toBeVisible()
  await expect(page.getByRole('button', { name: en.tree.show })).toHaveCount(0)
  await page.getByRole('button', { name: en.tree.hide }).click()
  const show = page.getByRole('button', { name: en.tree.show })
  await expect(
    page.getByRole('navigation', { name: en.tree.label }),
  ).toHaveCount(0)
  await expect(show).toBeFocused()
  await show.click()
  await expect(treeLink(page, 'Greetings')).toBeFocused()

  // at 1279 px the tree is a drawer: no "Hide", a "Show lessons" button
  await page.setViewportSize({ width: 1279, height: 800 })
  await expect(page.getByRole('button', { name: en.tree.hide })).toHaveCount(0)
  await expect(page.getByRole('button', { name: en.tree.show })).toBeVisible()
})

test('[web-content-structure/R9-S11] Between 64rem and 80rem the tree is a drawer', async ({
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
  await mockLessonPage(page)
  await page.setViewportSize({ width: 1024, height: 800 })
  await page.goto('/teacher/courses/c1/lessons/l1')
  const show = page.getByRole('button', { name: en.tree.show })
  const drawer = page.getByRole('dialog', { name: en.tree.label })

  // opening: a modal dialog of the tree's width, focus on the current lesson's link
  await show.click()
  await expect(drawer).toBeVisible()
  await expect(drawer.getByRole('link', { name: 'Greetings' })).toBeFocused()
  const width = (await drawer.boundingBox())!.width
  expect(width).toBeGreaterThan(200)
  expect(width).toBeLessThan(300)
  // the drawer is a modal dialog, so the page behind is inert: a control behind it takes no
  // focus, and Tab (more presses than the drawer has stops) never lands on it
  expect(await drawer.evaluate((element) => element.matches(':modal'))).toBe(
    true,
  )
  const behind = await page.evaluate(() => {
    const button = document.querySelector<HTMLElement>(
      '[aria-label="Delete: Quiz"]',
    )
    button?.focus()
    return {
      found: button !== null,
      focused: document.activeElement === button,
      inDialog: document.activeElement?.closest('dialog') !== null,
    }
  })
  expect(behind).toEqual({ found: true, focused: false, inDialog: true })
  for (let step = 0; step < 40; step++) {
    await page.keyboard.press('Tab')
    expect(
      await page.evaluate(
        () =>
          document.activeElement === document.body ||
          document.activeElement?.closest('dialog') !== null,
      ),
    ).toBe(true)
  }

  // Escape, the close button and the backdrop each close it and return focus
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await expect(show).toBeFocused()
  await show.click()
  await drawer.getByRole('button', { name: en.tree.close }).click()
  await expect(drawer).toHaveCount(0)
  await expect(show).toBeFocused()
  await show.click()
  await page.mouse.click(900, 400)
  await expect(drawer).toHaveCount(0)
  await expect(show).toBeFocused()

  // picking a part closes it, scrolls its head into view and leaves focus on "Show lessons"
  expect(await inViewport(page, 'Quiz')).toBe(false)
  await show.click()
  await drawer.getByRole('link', { name: 'Quiz' }).click()
  await expect(drawer).toHaveCount(0)
  await expect(show).toBeFocused()
  await expect.poll(() => inViewport(page, 'Quiz')).toBe(true)

  // picking another lesson opens its page, drawer closed, h1 focused
  await show.click()
  await drawer.getByRole('link', { name: 'At the market' }).click()
  await expect(page).toHaveURL(/\/lessons\/l2$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await expect(drawer).toHaveCount(0)
})

test('[web-content-structure/R9-S12] Picking a part scrolls the outline to it and focuses its head', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLessonPage(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/teacher/courses/c1/lessons/l1')
  await expect(
    page.getByRole('list', { name: en.parts.listLabel }),
  ).toBeVisible()
  expect(await inViewport(page, 'Quiz')).toBe(false)

  await treeLink(page, 'Quiz').click()

  await expect(
    page.getByRole('heading', { level: 2, name: 'Quiz' }),
  ).toBeFocused()
  expect(await inViewport(page, 'Quiz')).toBe(true)

  // a part of another lesson opens that page and picks the part once its parts loaded
  await page.getByRole('button', { name: 'Show parts: At the market' }).click()
  await treeLink(page, 'Bargaining').click()
  await expect(page).toHaveURL(/\/lessons\/l2$/)
  await expect(
    page.getByRole('heading', { level: 2, name: 'Bargaining' }),
  ).toBeFocused()
  expect(await page.evaluate(() => history.state?.usr?.partId)).toBeUndefined()
})

test('[web-content-structure/R9-S13] On phones there is no tree and the back button leads to the course', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLessonPage(page)
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/teacher/courses/c1/lessons/l1')

  const back = page.getByRole('button', {
    name: `${en.titleBar.back}: English B1`,
  })
  await expect(back).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Greetings')
  await expect(
    page.getByRole('navigation', { name: en.tree.label }),
  ).toHaveCount(0)
  await expect(page.getByRole('button', { name: en.tree.show })).toHaveCount(0)
  await expect(page.getByRole('button', { name: en.tree.hide })).toHaveCount(0)
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0)

  await back.click()
  await expect(page).toHaveURL(/\/teacher\/courses\/c1$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
})

const longTitle = 'Я'.repeat(200)

async function overflow(page: Page) {
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )
}

test('[web-content-structure/R9-S14] The page fits a 360 px screen in both languages', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLessonPage(page)
  await page.route('**/api/teacher/courses/c1/lessons/l1/parts', (route) =>
    route.fulfill({
      json: [
        { id: 'p1', title: longTitle, position: 1 },
        { id: 'p2', title: 'Short', position: 2 },
      ],
    }),
  )
  for (const code of ['en', 'ru'] as const) {
    if (code === 'ru') await chooseLanguage(page, 'ru')
    const copy = code === 'ru' ? ru : en
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/teacher/courses/c1/lessons/l1')
    const list = page.getByRole('list', { name: copy.parts.listLabel })
    await expect(list).toBeVisible()
    expect(await overflow(page)).toBeLessThanOrEqual(0)

    // the long title wraps and is never cut
    const long = list.getByRole('heading', { level: 2 }).first()
    const longBox = (await long.boundingBox())!
    expect(longBox.x + longBox.width).toBeLessThanOrEqual(360)
    expect(longBox.height).toBeGreaterThan(40)
    expect(
      await long.evaluate((node) => node.scrollWidth <= node.clientWidth),
    ).toBe(true)

    // "Delete" stays at the right of the first line, the others are on the next line
    for (const title of [longTitle, 'Short']) {
      const name = (await list
        .getByRole('heading', { level: 2, name: title })
        .boundingBox())!
      const word = async (label: string) =>
        (await list
          .getByRole('button', { name: `${label}: ${title}` })
          .boundingBox())!
      const [del, rename, up, down] = [
        await word(copy.parts.delete.action),
        await word(copy.parts.rename.action),
        await word(copy.parts.move.up),
        await word(copy.parts.move.down),
      ]
      expect(del.y).toBeLessThan(name.y + name.height)
      expect(del.x).toBeGreaterThan(name.x)
      expect(del.x + del.width).toBeLessThanOrEqual(360)
      expect(rename.y).toBeGreaterThanOrEqual(name.y + name.height - 1)
      for (const box of [rename, up, down]) {
        expect(box.x + box.width).toBeLessThanOrEqual(360)
        expect(box.y).toBeGreaterThan(del.y + del.height - 1)
      }
    }

    // "Add part" has the row height and the last element clears the fixed tab bar
    const add = page.getByRole('button', { name: copy.parts.add })
    expect((await add.boundingBox())!.height).toBeGreaterThanOrEqual(40)
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    const tabBar = page.getByRole('navigation', { name: copy.rail.label })
    const addBox = (await add.boundingBox())!
    const tabBox = (await tabBar.boundingBox())!
    expect(addBox.y + addBox.height).toBeLessThanOrEqual(tabBox.y + 1)
    expect(await overflow(page)).toBeLessThanOrEqual(0)
  }
})

// The part actions against the real backend: a teacher, a course and a lesson made through
// the API, then the lesson page driven in the browser.

async function csrf(page: Page) {
  const cookie = (await page.context().cookies()).find(
    (item) => item.name === 'XSRF-TOKEN',
  )
  expect(cookie, 'the backend sets the XSRF-TOKEN cookie').toBeTruthy()
  return { Accept: ACCEPT, 'X-XSRF-TOKEN': cookie!.value }
}

async function post(page: Page, path: string, data: unknown) {
  const response = await page.request.post(`/api/${path}`, {
    headers: await csrf(page),
    data,
  })
  expect(response.status(), path).toBe(201)
  return (await response.json()) as { id: string | number }
}

async function realLesson(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  partTitles: string[],
) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const course = await post(page, 'teacher/courses', {
    title: 'English B1',
    instructionLanguage: 'en',
    targetLanguage: null,
  })
  const base = `teacher/courses/${course.id}/lessons`
  const lesson = await post(page, base, { title: 'Greetings' })
  for (const title of partTitles) {
    await post(page, `${base}/${lesson.id}/parts`, { title })
  }
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(`/teacher/courses/${course.id}`)
  await page.getByRole('link', { name: 'Greetings' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Greetings')
  await expect(page.getByRole('button', { name: en.parts.add })).toBeVisible()
  // Item lists load on their own and move the buttons below them.
  await expect(
    page
      .getByRole('list', { name: en.parts.listLabel })
      .getByRole('button', { name: en.items.add, exact: true }),
  ).toHaveCount(partTitles.length)
}

const partTitles = (page: Page) =>
  page
    .getByRole('list', { name: en.parts.listLabel })
    .getByRole('heading', { level: 2 })
    .allTextContents()

test('[web-content-structure/R10-S2] A part is created against the real backend and appears last', async ({
  page,
  playwright,
  baseURL,
}) => {
  await realLesson(page, playwright, baseURL, [])
  await expect(page.getByText(en.parts.empty)).toBeVisible()

  const add = page.getByRole('button', { name: en.parts.add })
  await add.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel(en.parts.create.titleLabel)).toBeFocused()
  await dialog.getByLabel(en.parts.create.titleLabel).fill('Vocabulary')
  await dialog.getByRole('button', { name: en.parts.create.submit }).click()
  await expect(dialog).toHaveCount(0)
  await expect(add).toBeFocused()
  await add.click()
  await dialog.getByLabel(en.parts.create.titleLabel).fill('Dialogues')
  await dialog.getByRole('button', { name: en.parts.create.submit }).click()

  await expect(page.getByRole('status')).toHaveText('Part “Dialogues” added.')
  expect(await partTitles(page)).toEqual(['Vocabulary', 'Dialogues'])
  await expect(add).toBeFocused()
  await page.reload()
  await expect.poll(() => partTitles(page)).toEqual(['Vocabulary', 'Dialogues'])
})

test('[web-content-structure/R11-S2] A part is renamed and moved against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  await realLesson(page, playwright, baseURL, [
    'Vocabulary',
    'Dialogues',
    'Quiz',
  ])

  // rename: the row changes in place and focus returns to "Rename"
  await page.getByRole('button', { name: 'Rename: Dialogues' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel(en.parts.create.titleLabel)).toHaveValue(
    'Dialogues',
  )
  await dialog.getByLabel(en.parts.create.titleLabel).fill('Roleplay')
  await dialog.getByRole('button', { name: en.parts.rename.submit }).click()
  await expect(dialog).toHaveCount(0)
  expect(await partTitles(page)).toEqual(['Vocabulary', 'Roleplay', 'Quiz'])
  await expect(
    page.getByRole('button', { name: 'Rename: Roleplay' }),
  ).toBeFocused()

  // Down: the list is reloaded in the new order and focus goes to "Up" (Down is disabled)
  await page.getByRole('button', { name: 'Down: Roleplay' }).click()
  await expect
    .poll(() => partTitles(page))
    .toEqual(['Vocabulary', 'Quiz', 'Roleplay'])
  await expect(page.getByRole('status')).toHaveText(
    '“Roleplay” moved to position 3 of 3.',
  )
  await expect(page.getByRole('button', { name: 'Up: Roleplay' })).toBeFocused()
  await expect(
    page.getByRole('button', { name: 'Down: Roleplay' }),
  ).toBeDisabled()

  // Up on the second part moves it to the first position; focus goes to its "Down"
  await page.getByRole('button', { name: 'Up: Quiz' }).click()
  await expect
    .poll(() => partTitles(page))
    .toEqual(['Quiz', 'Vocabulary', 'Roleplay'])
  await expect(page.getByRole('button', { name: 'Down: Quiz' })).toBeFocused()
  await page.reload()
  await expect
    .poll(() => partTitles(page))
    .toEqual(['Quiz', 'Vocabulary', 'Roleplay'])
})

test('[web-content-structure/R12-S3] A part is deleted against the real backend and focus moves on', async ({
  page,
  playwright,
  baseURL,
}) => {
  await realLesson(page, playwright, baseURL, [
    'Vocabulary',
    'Dialogues',
    'Quiz',
  ])
  const heading = (name: string) =>
    page.getByRole('heading', { level: 2, name })

  // the middle part: focus goes to the next head
  await page.getByRole('button', { name: 'Delete: Dialogues' }).click()
  const dialog = page.getByRole('dialog')
  await expect(
    dialog.getByRole('button', { name: en.parts.delete.cancel }),
  ).toBeFocused()
  await dialog.getByRole('button', { name: en.parts.delete.confirm }).click()
  await expect(dialog).toHaveCount(0)
  await expect(heading('Quiz')).toBeFocused()
  await expect(page.getByRole('status')).toHaveText('Part “Dialogues” deleted.')
  await expect.poll(() => partTitles(page)).toEqual(['Vocabulary', 'Quiz'])

  // the last part: the previous head
  await page.getByRole('button', { name: 'Delete: Quiz' }).click()
  await dialog.getByRole('button', { name: en.parts.delete.confirm }).click()
  await expect(heading('Vocabulary')).toBeFocused()

  // the only part: "Add part"
  await page.getByRole('button', { name: 'Delete: Vocabulary' }).click()
  await dialog.getByRole('button', { name: en.parts.delete.confirm }).click()
  await expect(page.getByText(en.parts.empty)).toBeVisible()
  await expect(page.getByRole('button', { name: en.parts.add })).toBeFocused()
})

test('[web-content-structure/R10-S5] The part limit is shown as a banner against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  const twenty = Array.from({ length: 20 }, (_, index) => `Part ${index + 1}`)
  await realLesson(page, playwright, baseURL, twenty)

  await page.getByRole('button', { name: en.parts.add }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(en.parts.create.titleLabel).fill('One too many')
  await dialog.getByRole('button', { name: en.parts.create.submit }).click()

  await expect(dialog.getByRole('alert')).toHaveText(
    en.errors.PART_LIMIT_REACHED,
  )
  await expect(
    dialog.getByRole('button', { name: en.parts.create.submit }),
  ).toBeEnabled()
  await expect(
    dialog.getByLabel(en.parts.create.titleLabel),
  ).not.toHaveAttribute('aria-invalid', 'true')
  expect(await partTitles(page)).toHaveLength(20)
})

// Three parts with two items each, so their heads are hidden until a source names them; a
// part move reorders the list (answers mocked).
async function mockPartsWithItems(page: Page) {
  const order = [
    { id: 'p1', title: 'Vocabulary' },
    { id: 'p2', title: 'Dialogues' },
    { id: 'p3', title: 'Quiz' },
  ]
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
        title: 'English B1',
        instructionLanguage: 'en',
        targetLanguage: null,
      },
    }),
  )
  await page.route('**/api/teacher/courses/c1/lessons', (route) =>
    route.fulfill({ json: lessons }),
  )
  await page.route(/\/lessons\/l1\/parts$/, (route) =>
    route.fulfill({
      json: order.map((part, index) => ({ ...part, position: index + 1 })),
    }),
  )
  await page.route(/\/lessons\/l1\/parts\/[^/]+\/position$/, async (route) => {
    const id = route.request().url().split('/').slice(-2)[0]
    const { position } = route.request().postDataJSON() as { position: number }
    const [moved] = order.splice(
      order.findIndex((part) => part.id === id),
      1,
    )
    order.splice(position - 1, 0, moved)
    await route.fulfill({ json: { ...moved, position } })
  })
  await page.route(/\/lessons\/l1\/parts\/[^/]+\/items$/, (route) => {
    const id = route.request().url().split('/').slice(-2)[0]
    return route.fulfill({
      json: [1, 2].map((position) => ({
        id: `${id}-i${position}`,
        type: 'theory',
        title: null,
        payload: { text: `Text ${position} of ${id}` },
        position,
        version: 1,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      })),
    })
  })
}

// Keyboard focus on `target`. Mobile WebKit emulation moves no focus with the Tab key: there
// a key press followed by a script focus gives the same keyboard focus (the head that shows
// proves it).
async function focusByKeyboard(
  page: Page,
  target: Locator,
  browserName: string,
  isMobile: boolean,
) {
  if (browserName === 'webkit' && isMobile) {
    await page.keyboard.press('Shift')
    await target.focus()
  } else {
    for (let step = 0; step < 60; step++) {
      await page.keyboard.press('Tab')
      if (await target.evaluate((el) => el === document.activeElement)) break
    }
  }
  await expect(target).toBeFocused()
}

test('[web-content-structure/R9-S40] A pointer press on a head revealed only by keyboard focus keeps the head and activates the pressed button', async ({
  page,
  playwright,
  baseURL,
  browserName,
  isMobile,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockPartsWithItems(page)
  const anyDelete = page.getByRole('button', { name: /^Delete: / })
  const dialoguesDelete = page.getByRole('button', {
    name: 'Delete: Dialogues',
    exact: true,
  })
  // "Down" last: it reorders the mocked list for good
  for (const word of ['Rename', 'Delete', 'Down']) {
    // given three parts with items, none selected, at 1280, the head of "Dialogues"
    // revealed only by keyboard focus on its first row
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/teacher/courses/c1/lessons/l1')
    const row = page
      .getByRole('list', { name: 'Items in “Dialogues”' })
      .getByRole('button')
      .first()
    await expect(row).toBeVisible()
    await expect(anyDelete).toHaveCount(0)
    await focusByKeyboard(page, row, browserName, isMobile)
    const pressed = page.getByRole('button', {
      name: `${word}: Dialogues`,
      exact: true,
    })
    await expect(pressed, word).toBeVisible()
    await expect(anyDelete, word).toHaveCount(1)

    // when the pointer is pressed on that head's button and held
    const box = (await pressed.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()

    // then the head stays rendered while the button is down
    await expect(pressed, word).toHaveCount(1)
    await expect(dialoguesDelete, word).toHaveCount(1)

    // and on release the click activates the pressed button
    await page.mouse.up()
    if (word === 'Down') {
      await expect
        .poll(() => page.getByRole('heading', { level: 2 }).allTextContents())
        .toEqual(['Vocabulary', 'Quiz', 'Dialogues'])
    } else {
      const dialog = page.getByRole('dialog')
      await expect(dialog, word).toBeVisible()
      // the dialog of this part: the rename field holds its title, the delete text names it
      if (word === 'Rename') {
        await expect(
          dialog.getByLabel(en.parts.create.titleLabel),
          word,
        ).toHaveValue('Dialogues')
      } else {
        await expect(dialog, word).toContainText('Dialogues')
      }
      await page.keyboard.press('Escape')
      await expect(dialog, word).toHaveCount(0)
      // the dialog returns focus after it leaves the DOM: wait, or it takes back the next focus
      await expect(pressed, word).toBeFocused()
    }

    // and from then on the head is held as the part of the last action
    await page.getByRole('button', { name: en.parts.add }).focus()
    await expect(dialoguesDelete, word).toHaveCount(1)
  }
})

test("[web-content-structure/R9-S41] A pointer press on a keyboard-revealed head lands while another part's head goes at the top of the page", async ({
  page,
  playwright,
  baseURL,
  browserName,
  isMobile,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockPartsWithItems(page)
  // The rename of "Vocabulary" answers with its title unchanged.
  await page.route(/\/lessons\/l1\/parts\/p1$/, (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({ json: { id: 'p1', title: 'Vocabulary', position: 1 } })
      : route.fallback(),
  )
  const anyDelete = page.getByRole('button', { name: /^Delete: / })
  const deleteOf = (title: string) =>
    page.getByRole('button', { name: `Delete: ${title}`, exact: true })
  const firstRow = (title: string) =>
    page
      .getByRole('list', { name: `Items in “${title}”` })
      .getByRole('button')
      .first()
  // "Down" last: it reorders the mocked list for good
  for (const word of ['Rename', 'Delete', 'Down']) {
    // given three parts with items at 1280 that fit the viewport, none selected
    await page.setViewportSize({ width: 1280, height: 1200 })
    await page.goto('/teacher/courses/c1/lessons/l1')
    await expect(firstRow('Dialogues')).toBeVisible()
    await expect(anyDelete).toHaveCount(0)
    // and "Vocabulary" renamed through its dialog, so its head is the part of the last
    // action (by keyboard: a pointer press before the Tab would end WebKit's keyboard focus)
    await focusByKeyboard(page, firstRow('Vocabulary'), browserName, isMobile)
    await page
      .getByRole('button', { name: 'Rename: Vocabulary', exact: true })
      .focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(en.parts.create.titleLabel).press('Enter')
    await expect(dialog, word).toHaveCount(0)
    // the dialog returns focus after it leaves the DOM: wait, or it takes back the next focus
    await expect(
      page.getByRole('button', { name: 'Rename: Vocabulary', exact: true }),
    ).toBeFocused()
    // and the head of "Dialogues" revealed only by keyboard focus on its first row
    await focusByKeyboard(page, firstRow('Dialogues'), browserName, isMobile)
    await expect(deleteOf('Vocabulary'), word).toHaveCount(1)
    await expect(deleteOf('Dialogues'), word).toHaveCount(1)
    // and the page at the top, where it cannot scroll
    expect(
      await page.evaluate(() => [
        window.scrollY,
        document.documentElement.scrollHeight <= window.innerHeight,
      ]),
      word,
    ).toEqual([0, true])

    // when the pointer is pressed on that head's button and held
    const pressed = page.getByRole('button', {
      name: `${word}: Dialogues`,
      exact: true,
    })
    const before = (await pressed.boundingBox())!
    await page.mouse.move(
      before.x + before.width / 2,
      before.y + before.height / 2,
    )
    await page.mouse.down()

    // then the pressed button stays under the pointer while the mouse button is down
    await expect(pressed, word).toHaveCount(1)
    expect(await pressed.boundingBox(), word).toEqual(before)

    // and on release the click activates it
    await page.mouse.up()
    if (word === 'Down') {
      await expect
        .poll(() => page.getByRole('heading', { level: 2 }).allTextContents())
        .toEqual(['Vocabulary', 'Quiz', 'Dialogues'])
    } else {
      await expect(dialog, word).toBeVisible()
      if (word === 'Rename') {
        await expect(
          dialog.getByLabel(en.parts.create.titleLabel),
          word,
        ).toHaveValue('Dialogues')
      } else {
        await expect(dialog, word).toContainText('Dialogues')
      }
      await page.keyboard.press('Escape')
      await expect(dialog, word).toHaveCount(0)
      // the same late focus return
      await expect(pressed, word).toBeFocused()
    }

    // and once the click has landed "Dialogues" is the part of the last action and the
    // head of "Vocabulary" is hidden again
    await page.getByRole('button', { name: en.parts.add }).focus()
    await expect(deleteOf('Dialogues'), word).toHaveCount(1)
    await expect(deleteOf('Vocabulary'), word).toHaveCount(0)
  }
})
