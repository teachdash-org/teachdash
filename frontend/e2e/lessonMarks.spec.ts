import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi, tabKey } from './accounts'
import { settle } from './layout'

// The current-part marker of the lesson tree (web-content-structure R19) against mocked
// answers: its look, its place and the rows that must not move are browser layout.

type Part = { id: string; title: string; position: number }

const theory = (id: string, text: string, position = 1) => ({
  id,
  type: 'theory',
  title: null,
  payload: { text },
  position,
  version: 1,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
})

const threeParts: Part[] = [
  { id: 'p1', title: 'Vocabulary', position: 1 },
  { id: 'p2', title: 'Dialogues', position: 2 },
  { id: 'p3', title: 'Quiz', position: 3 },
]

// The lesson page of "Greetings" in "English B1": `parts` with two items each, unless
// `items` says otherwise; `lessons` before and after it make the tree longer.
async function mockLesson(
  page: Page,
  {
    parts = threeParts,
    items = (part: Part) => [
      theory(`${part.id}a`, `${part.title}: first text`),
      theory(`${part.id}b`, `${part.title}: second text`, 2),
    ],
    lessons = [
      { id: 'l1', title: 'Greetings', position: 1 },
      { id: 'l2', title: 'At the market', position: 2 },
    ],
    course = 'English B1',
  }: {
    parts?: Part[]
    items?: (part: Part) => unknown[]
    lessons?: { id: string; title: string; position: number }[]
    course?: string
  } = {},
) {
  await page.route('**/api/teacher/courses/c1', (route) =>
    route.fulfill({
      json: {
        id: 'c1',
        title: course,
        instructionLanguage: 'en',
        targetLanguage: null,
      },
    }),
  )
  await page.route('**/api/teacher/courses/c1/lessons', (route) =>
    route.fulfill({ json: lessons }),
  )
  await page.route('**/api/teacher/courses/c1/lessons/*/parts', (route) =>
    route.fulfill({
      json: route.request().url().includes('/lessons/l1/') ? parts : [],
    }),
  )
  await page.route(
    '**/api/teacher/courses/c1/lessons/l1/parts/*/items',
    (route) => {
      const id = /parts\/([^/]+)\/items/.exec(route.request().url())![1]
      const part = parts.find((entry) => entry.id === id)
      return route.fulfill({ json: part ? items(part) : [] })
    },
  )
}

const lessonUrl = '/teacher/courses/c1/lessons/l1'

const inPlace = (page: Page) =>
  page.getByRole('navigation', { name: en.tree.label })

function rowOf(page: Page, part: string, index = 0) {
  return page
    .getByRole('list', { name: `Items in “${part}”` })
    .getByRole('button')
    .nth(index)
}

async function ready(page: Page) {
  await expect(page.getByRole('button', { name: en.parts.add })).toBeVisible()
  await expect(page.getByText(en.ui.loading)).toHaveCount(0)
}

// The computed look of a part link and of its bar (the `::before` of the marked link).
async function lookOf(link: Locator) {
  return link.evaluate((element) => {
    const style = getComputedStyle(element)
    const bar = getComputedStyle(element, '::before')
    const parts = element.closest('ul')!.parentElement!
    const probe = document.createElement('span')
    document.body.append(probe)
    const colour = (token: string) => {
      probe.style.color = `var(${token})`
      return getComputedStyle(probe).color
    }
    const look = {
      weight: style.fontWeight,
      colour: style.color,
      background: style.backgroundColor,
      bar: bar.content === 'none' ? null : bar.borderInlineStartWidth,
      barColour: bar.borderInlineStartColor,
      barStart:
        bar.content === 'none'
          ? null
          : element.getBoundingClientRect().left + parseFloat(bar.left),
      barHeight: bar.content === 'none' ? null : parseFloat(bar.height),
      height: element.getBoundingClientRect().height,
      // The guide line is the border at the start edge of the lesson's part block.
      guideStart: parts.getBoundingClientRect().left,
      guideWidth: parseFloat(getComputedStyle(parts).borderInlineStartWidth),
      text: colour('--color-text'),
      muted: colour('--color-text-muted'),
      accent: colour('--color-accent'),
    }
    probe.remove()
    return look
  })
}

// Each part link's top and height, relative to the current lesson's link, so a scroll of the
// pane or the page does not count as a move.
async function rowsIn(container: Locator) {
  return container.evaluate((element) => {
    const lesson = element.querySelector('[aria-current="page"]')!
    const origin = lesson.getBoundingClientRect().top
    const current = lesson.closest('li')!
    return Array.from(current.querySelectorAll(':scope ul a')).map((link) => {
      const box = link.getBoundingClientRect()
      const [title, copy] = Array.from(link.children)
      const titleBox = title.getBoundingClientRect()
      return {
        name: link.textContent,
        top: box.top - origin,
        height: box.height,
        titleTop: titleBox.top - origin,
        titleHeight: titleBox.height,
        copyHeight: copy.getBoundingClientRect().height,
        middle: box.top + box.height / 2 - (titleBox.top + titleBox.height / 2),
      }
    })
  })
}

test('[web-content-structure/R19-S1] Selecting an item marks its part in the text colour, 600 and the bar, and no row moves', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the lesson at 1280 with no item selected
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLesson(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(lessonUrl)
  await ready(page)
  const tree = inPlace(page)
  const before = await rowsIn(tree)

  // when the teacher selects an item of "Dialogues" in the outline
  await rowOf(page, 'Dialogues').click()

  // then "Dialogues" is marked: text colour, 600 and the 3px accent bar over the guide line
  const dialogues = tree.getByRole('link', { name: 'Dialogues' })
  await expect(dialogues).toHaveAttribute('aria-current', 'true')
  const look = await lookOf(dialogues)
  expect(look.weight).toBe('600')
  expect(look.colour).toBe(look.text)
  expect(look.bar).toBe('3px')
  expect(look.barColour).toBe(look.accent)
  expect(look.barHeight).toBeCloseTo(look.height, 0)
  // the bar covers the guide line
  expect(look.barStart!).toBeLessThanOrEqual(look.guideStart)
  expect(look.barStart! + 3).toBeGreaterThanOrEqual(
    look.guideStart + look.guideWidth,
  )
  // and the other part links stay muted and regular, with no bar
  for (const name of ['Vocabulary', 'Quiz']) {
    const other = await lookOf(tree.getByRole('link', { name }))
    expect(other.weight, name).toBe('400')
    expect(other.colour, name).toBe(other.muted)
    expect(other.bar, name).toBeNull()
  }
  await expect(tree.locator('[aria-current="true"]')).toHaveCount(1)
  await expect(tree.getByRole('link', { name: 'Greetings' })).toHaveAttribute(
    'aria-current',
    'page',
  )

  // and the part rows keep their height and place
  await settle(page)
  const after = await rowsIn(tree)
  after.forEach((row, index) => {
    expect(Math.abs(row.top - before[index].top), row.name!).toBeLessThan(1)
    expect(Math.abs(row.height - before[index].height), row.name!).toBeLessThan(
      1,
    )
  })
})

test('[web-content-structure/R19-S2] The marker is told apart by its weight and the bar, with no fill', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the marker on "Dialogues"
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLesson(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(`${lessonUrl}?item=p2a`)
  await ready(page)
  const tree = inPlace(page)
  const dialogues = tree.getByRole('link', { name: 'Dialogues' })
  await expect(dialogues).toHaveAttribute('aria-current', 'true')
  await page.mouse.move(0, 0)

  // when the tree is shown
  const marked = await lookOf(dialogues)
  const other = await lookOf(tree.getByRole('link', { name: 'Quiz' }))

  // then it differs by weight and by the bar (a shape), not only by colour
  expect(marked.weight).toBe('600')
  expect(other.weight).toBe('400')
  expect(marked.bar).toBe('3px')
  expect(other.bar).toBeNull()
  // and the bar is the accent with no fill behind the link
  expect(marked.barColour).toBe(marked.accent)
  expect(marked.background).toBe('rgba(0, 0, 0, 0)')
})

test('[web-content-structure/R19-S15] A selection change neither expands the collapsed lesson nor scrolls the tree', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a tree that scrolls, an item of "Vocabulary" selected and "Greetings" collapsed
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const lessons = Array.from({ length: 40 }, (_, index) => ({
    id: index === 19 ? 'l1' : `m${index + 1}`,
    title: index === 19 ? 'Greetings' : `Lesson number ${index + 1}`,
    position: index + 1,
  }))
  await mockLesson(page, { lessons })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(`${lessonUrl}?item=p1a`)
  await ready(page)
  const tree = inPlace(page)
  await expect(tree.getByRole('link', { name: 'Vocabulary' })).toHaveAttribute(
    'aria-current',
    'true',
  )
  const chevron = tree.getByRole('button', { name: 'Show parts: Greetings' })
  await chevron.click()
  await expect(chevron).toHaveAttribute('aria-expanded', 'false')
  await tree.evaluate((element) => element.scrollBy(0, 37))
  await settle(page)
  const scrolled = await tree.evaluate((element) => element.scrollTop)
  expect(scrolled).toBeGreaterThan(0)

  // when the teacher selects an item of "Quiz"
  await rowOf(page, 'Quiz').click()
  await expect(rowOf(page, 'Quiz')).toHaveAttribute('aria-current', 'true')
  await settle(page)

  // then "Greetings" stays collapsed, the tree has not scrolled and no part link is shown
  await expect(chevron).toHaveAttribute('aria-expanded', 'false')
  expect(await tree.evaluate((element) => element.scrollTop)).toBe(scrolled)
  await expect(tree.getByRole('link', { name: 'Quiz' })).toHaveCount(0)
  await expect(tree.locator('[aria-current="true"]')).toHaveCount(0)

  // and expanding "Greetings" again shows "Quiz" marked
  await chevron.click()
  await expect(tree.getByRole('link', { name: 'Quiz' })).toHaveAttribute(
    'aria-current',
    'true',
  )
})

test('[web-content-structure/R19-S16] The drawer shows the marker, focus stays on the current lesson, and the in-place tree shows it again', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the lesson page at 1024 CSS px with an item of "Dialogues" selected
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLesson(page)
  await page.setViewportSize({ width: 1024, height: 800 })
  await page.goto(lessonUrl)
  await ready(page)
  await rowOf(page, 'Dialogues').click()
  await expect(rowOf(page, 'Dialogues')).toHaveAttribute('aria-current', 'true')

  // when the teacher presses "Show lessons"
  await page.getByRole('button', { name: en.tree.show }).click()
  const drawer = page.getByRole('dialog', { name: en.tree.label })
  await expect(drawer).toBeVisible()

  // then the drawer's "Dialogues" has aria-current="true" and the bar, focus is on the lesson
  const dialogues = drawer.getByRole('link', { name: 'Dialogues' })
  await expect(dialogues).toHaveAttribute('aria-current', 'true')
  const look = await lookOf(dialogues)
  expect(look.bar).toBe('3px')
  expect(look.weight).toBe('600')
  const lesson = drawer.getByRole('link', { name: 'Greetings' })
  await expect(lesson).toHaveAttribute('aria-current', 'page')
  await expect(lesson).toBeFocused()
  await expect(drawer.locator('[aria-current="true"]')).toHaveCount(1)

  // and at 80rem and wider, after "Hide" and "Show lessons", the in-place tree shows it again
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.getByRole('button', { name: en.tree.hide }).click()
  await page.getByRole('button', { name: en.tree.show }).click()
  await expect(
    inPlace(page).getByRole('link', { name: 'Dialogues' }),
  ).toHaveAttribute('aria-current', 'true')
})

test('[web-content-structure/R19-S17] At 360 CSS px there is no tree and no marker, in the editor and in the outline view', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given 360 CSS px with ?item naming an item of "Dialogues"
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLesson(page)
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`${lessonUrl}?item=p2a`)

  // when the editor view is shown
  const back = page.getByRole('button', { name: 'Back: Greetings' })
  await expect(back).toBeVisible()
  await expect(previewOf(page).getByText('Dialogues: first text')).toBeVisible()

  // then there is no tree, no part link and nothing with aria-current="true"
  await expect(
    page.getByRole('navigation', { name: en.tree.label }),
  ).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Dialogues' })).toHaveCount(0)
  await expect(page.locator('[aria-current="true"]')).toHaveCount(0)

  // and the same in the outline view after the back button
  await back.click()
  await expect(
    page.getByRole('list', { name: en.parts.listLabel }),
  ).toBeVisible()
  await expect(
    page.getByRole('navigation', { name: en.tree.label }),
  ).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Dialogues' })).toHaveCount(0)
  await expect(page.locator('[aria-current="true"]')).toHaveCount(0)
})

test('[web-content-structure/R19-S18] In Russian a 200-letter part title is marked, wraps, is never cut, and keeps its row height', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the UI in Russian, «Лексика» and a 200-letter Cyrillic title without spaces
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const longTitle = 'Я'.repeat(200)
  const parts: Part[] = [
    { id: 'p1', title: 'Лексика', position: 1 },
    { id: 'p2', title: longTitle, position: 2 },
    { id: 'p3', title: 'Тест', position: 3 },
  ]
  await mockLesson(page, {
    parts,
    course: 'Русский язык',
    lessons: [
      { id: 'l1', title: 'Приветствия', position: 1 },
      { id: 'l2', title: 'На рынке', position: 2 },
    ],
    items: (part) => [theory(`${part.id}a`, 'Текст')],
  })
  await chooseLanguage(page, 'ru')
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(lessonUrl)
  await expect(page.getByRole('button', { name: ru.parts.add })).toBeVisible()
  const tree = page.getByRole('navigation', { name: ru.tree.label })
  await expect(tree.getByRole('link', { name: 'Тест' })).toBeVisible()
  await settle(page)
  const before = await rowsIn(tree)

  // when an item of the long-titled part is selected
  await page
    .getByRole('list', { name: `Элементы части «${longTitle}»` })
    .getByRole('button')
    .first()
    .click()

  // then its link is marked with the bar, wraps and is never cut
  const long = tree.getByRole('link', { name: longTitle })
  await expect(long).toHaveAttribute('aria-current', 'true')
  expect((await lookOf(long)).bar).toBe('3px')
  expect(await long.evaluate((node) => node.textContent)).toBe(longTitle)
  expect(
    await long.evaluate((node) => node.scrollWidth <= node.clientWidth),
  ).toBe(true)
  expect((await long.boundingBox())!.height).toBeGreaterThan(100)
  // and the tree has no horizontal scroll
  expect(
    await tree.evaluate((node) => node.scrollWidth <= node.clientWidth),
  ).toBe(true)
  // and «Лексика» is not marked, and no text in the tree is English
  await expect(tree.getByRole('link', { name: 'Лексика' })).not.toHaveAttribute(
    'aria-current',
    /.*/,
  )
  expect(await tree.innerText()).not.toMatch(/[A-Za-z]/)
  // and the long row is as tall marked as unmarked, and the rows below it do not move
  await settle(page)
  const after = await rowsIn(tree)
  after.forEach((row, index) => {
    expect(Math.abs(row.top - before[index].top), String(index)).toBeLessThan(1)
    expect(
      Math.abs(row.height - before[index].height),
      String(index),
    ).toBeLessThan(1)
  })
})

// 17 titles of 18 to 34 characters, words with spaces: some need one more line in 600.
// Narrow letters keep each step under the 600 excess for text widths of about 140 to 166
// CSS px, so this holds in the wider desktop links and the coarse-pointer phone links.
const phrase = 'Short dialogues at little fruit stalls in town'
const stepped: Part[] = Array.from({ length: 17 }, (_, index) => {
  const length = 18 + index
  let title = phrase.slice(0, length)
  if (title.endsWith(' ')) title = `${title.slice(0, -1)}s`
  return { id: `s${index + 1}`, title, position: index + 1 }
})

for (const where of ['in place', 'drawer'] as const) {
  test(`[web-content-structure/R19-S19] Titles near the wrap point keep the rows still (${where})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given 17 parts with titles stepped from 18 to 34 characters, one item each
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
    await mockLesson(page, {
      parts: stepped,
      items: (part) => [theory(`${part.id}a`, `Text of ${part.title}`)],
    })
    const width = where === 'in place' ? 1280 : 1024
    await page.setViewportSize({ width, height: 800 })
    await page.goto(lessonUrl)
    await ready(page)
    const drawer = page.getByRole('dialog', { name: en.tree.label })
    const tree = where === 'in place' ? inPlace(page) : drawer

    async function measure() {
      if (where === 'drawer') {
        await page.getByRole('button', { name: en.tree.show }).click()
        await expect(drawer).toBeVisible()
      }
      await settle(page)
      const rows = await rowsIn(tree)
      if (where === 'drawer') {
        await page.keyboard.press('Escape')
        await expect(drawer).toHaveCount(0)
      }
      return rows
    }

    // with no item selected
    const before = await measure()
    expect(before.map((row) => row.name)).toEqual(
      stepped.map((part) => part.title),
    )
    // the stepped titles cross the wrap point: some keep an empty reserved line unmarked
    expect(
      before.some((row) => row.copyHeight > row.titleHeight + 1),
      'a title whose 600 form needs one more line',
    ).toBe(true)
    // and a single-line title is centred in its row
    for (const row of before.filter(
      (entry) => Math.abs(entry.copyHeight - entry.titleHeight) < 1,
    )) {
      if (row.copyHeight < row.height - 1) {
        expect(Math.abs(row.middle), row.name!).toBeLessThan(1)
      }
    }

    // when the teacher selects the item of each part in turn
    for (const [index, part] of stepped.entries()) {
      await rowOf(page, part.title).click()
      await expect(rowOf(page, part.title)).toHaveAttribute(
        'aria-current',
        'true',
      )
      const rows = await measure()

      // then every part link keeps its height and top edge, and the marked title's first
      // line stays where it was
      rows.forEach((row, at) => {
        const label = `${part.title} selected, row ${at}`
        expect(Math.abs(row.top - before[at].top), label).toBeLessThan(1)
        expect(Math.abs(row.height - before[at].height), label).toBeLessThan(1)
      })
      expect(
        Math.abs(rows[index].titleTop - before[index].titleTop),
        part.title,
      ).toBeLessThan(1)
    }
  })
}

for (const language of ['ru', 'en'] as const) {
  test(`[web-content-structure/R19-S20] A wrapped part name keeps space above and below it (${language})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a part whose title wraps in the tree and a part with a one-line title
    const strings = language === 'ru' ? ru : en
    const [long, short] =
      language === 'ru'
        ? ['Диалоги о покупках на рынке и в маленьких лавках города', 'Тест']
        : ['Dialogues about shopping at the market and in small shops', 'Quiz']
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
    await mockLesson(page, {
      parts: [
        { id: 'p1', title: long, position: 1 },
        { id: 'p2', title: short, position: 2 },
      ],
      items: (part) => [theory(`${part.id}a`, 'Text')],
    })
    if (language === 'ru') await chooseLanguage(page, 'ru')

    for (const width of [1280, 1024]) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto(lessonUrl)
      await expect(
        page.getByRole('button', { name: strings.parts.add }),
      ).toBeVisible()
      await expect(page.getByText(strings.ui.loading)).toHaveCount(0)
      const drawer = page.getByRole('dialog', { name: strings.tree.label })
      const tree =
        width === 1280
          ? page.getByRole('navigation', { name: strings.tree.label })
          : drawer
      const pad = await tokenPx(page, '--space-adjacent')
      const rowSize = await tokenPx(page, '--row-action-size')

      // when the tree is shown, with no item selected and then with the long part's selected
      const seenRows: Awaited<ReturnType<typeof rowsIn>>[] = []
      for (const selected of [false, true]) {
        if (selected) {
          await page
            .getByRole('list', {
              name:
                language === 'ru'
                  ? `Элементы части «${long}»`
                  : `Items in “${long}”`,
            })
            .getByRole('button')
            .click()
        }
        if (width === 1024) {
          await page.getByRole('button', { name: strings.tree.show }).click()
        }
        const link = tree.getByRole('link', { name: long })
        await expect(link).toBeVisible()
        if (selected) {
          await expect(link).toHaveAttribute('aria-current', 'true')
        }
        await settle(page)
        const label = `${width} px, ${selected ? 'marked' : 'unmarked'}`

        // then the wrapped name has the space above and below it
        const text = await link.evaluate((element) => {
          const box = element.getBoundingClientRect()
          const title = element.firstElementChild!
          const range = document.createRange()
          range.selectNodeContents(title)
          const lines = new Set(
            Array.from(range.getClientRects(), (rect) => Math.round(rect.top)),
          ).size
          const inner = title.getBoundingClientRect()
          return {
            lines,
            above: inner.top - box.top,
            below: box.bottom - inner.bottom,
          }
        })
        expect(text.lines, label).toBeGreaterThan(1)
        expect(text.above, label).toBeGreaterThan(pad - 1)
        expect(text.below, label).toBeGreaterThan(pad - 1)
        // and the one-line link keeps the row's height
        const one = await boxOf(tree.getByRole('link', { name: short }))
        expect(Math.abs(one.height - rowSize), label).toBeLessThan(1)
        seenRows.push(await rowsIn(tree))
        if (width === 1024) {
          await page.keyboard.press('Escape')
          await expect(drawer).toHaveCount(0)
        }
      }

      // and no row moves or changes height when the marker comes
      seenRows[1].forEach((row, at) => {
        const label = `${width} px, row ${at}`
        expect(Math.abs(row.top - seenRows[0][at].top), label).toBeLessThan(1)
        expect(
          Math.abs(row.height - seenRows[0][at].height),
          label,
        ).toBeLessThan(1)
      })
    }
  })
}

// "Add lesson" in the tree (web-content-structure R20): the create dialog answers 201 with the
// next lesson at the next position, one new id per create, so a repeated title is two rows.
async function mockCreate(page: Page, title = 'Past simple') {
  let created = 0
  await page.route('**/api/teacher/courses/c1/lessons', (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    created++
    return route.fulfill({
      status: 201,
      json: {
        id: `new${created}`,
        title,
        position: 2 + created,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    })
  })
}

const drawerOf = (page: Page) =>
  page.getByRole('dialog', { name: en.tree.label })
const createDialogOf = (page: Page) =>
  page.getByRole('dialog', { name: en.lessons.create.title })
const addLessonIn = (container: Locator) =>
  container.getByRole('button', { name: en.lessons.add })
const showLessonsOf = (page: Page) =>
  page.getByRole('button', { name: en.tree.show })
// Status regions wait empty; these are the ones with text.
const statusMessages = (scope: Page | Locator) =>
  scope.getByRole('status').filter({ hasText: /\S/ })
const pageStatusOf = (page: Page) => statusMessages(page.getByRole('main'))

// The lesson rows of a tree, by their chevrons' names.
function lessonRowsIn(container: Locator) {
  return container
    .getByRole('button', { name: /^Show parts: / })
    .evaluateAll((chevrons) =>
      chevrons.map((chevron) =>
        chevron.getAttribute('aria-label')!.replace('Show parts: ', ''),
      ),
    )
}

// Opens the create dialog with "Add lesson" in `container`; focus starts on Title.
async function openCreate(page: Page, container: Locator) {
  await addLessonIn(container).click()
  await expect(createDialogOf(page)).toBeVisible()
  await expect(
    createDialogOf(page).getByLabel(en.lessons.create.titleLabel),
  ).toBeFocused()
}

// Ends the open create dialog: by a create of "Past simple", or by Cancel.
async function finishCreate(page: Page, end: 'create' | 'cancel') {
  const dialog = createDialogOf(page)
  if (end === 'create') {
    await dialog.getByLabel(en.lessons.create.titleLabel).fill('Past simple')
    await dialog.getByRole('button', { name: en.lessons.create.submit }).click()
  } else {
    await dialog.getByRole('button', { name: en.lessons.create.cancel }).click()
  }
  await expect(dialog).toHaveCount(0)
}

// After a create made where no drawer is left: the page's region reads the status and no
// drawer region is in the page.
async function pageAnnounced(page: Page, end: 'create' | 'cancel') {
  await expect(drawerOf(page)).toHaveCount(0)
  if (end === 'create') {
    await expect(pageStatusOf(page)).toHaveText('Lesson “Past simple” added.')
    await expect(statusMessages(page)).toHaveCount(1)
  }
}

// The "How students see it" box of the item pane (#119, same locator as items.spec.ts): the item's
// text shows in the textarea and in the box, so the text check is scoped to the box.
const previewOf = (page: Page) =>
  page
    .getByRole('region', { name: /^(Item|Элемент)$/ })
    .locator('div:has(> div > h3) > div[lang]')

async function openLesson(page: Page, width: number) {
  await page.setViewportSize({ width, height: 800 })
  await page.goto(lessonUrl)
  await ready(page)
}

test('[web-content-structure/R20-S1] "Add lesson" sits below the lessons in the tree', async ({
  page,
  playwright,
  browser,
  baseURL,
}) => {
  // given the lessons "Greetings" (current, expanded), "At the market" and "Past simple"
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const course = {
    lessons: [
      { id: 'l1', title: 'Greetings', position: 1 },
      { id: 'l2', title: 'At the market', position: 2 },
      { id: 'l3', title: 'Past simple', position: 3 },
    ],
  }
  await mockLesson(page, course)

  // when the lesson page has loaded at 1280
  await openLesson(page, 1280)

  // then the tree's one "Add lesson" is a quiet icon + word button after the last lesson row
  const tree = inPlace(page)
  const add = addLessonIn(tree)
  await expect(add).toBeVisible()
  await expect(add).toHaveText(en.lessons.add)
  await expect(add.locator('svg')).toBeVisible()
  await expect(page.getByRole('button', { name: en.lessons.add })).toHaveCount(
    1,
  )
  const place = await add.evaluate((button) => {
    const content = button.parentElement!.parentElement!
    const lessons = content.querySelector('ul')!
    const last = lessons.lastElementChild!.getBoundingClientRect()
    const box = button.getBoundingClientRect()
    const probe = document.createElement('div')
    probe.style.inlineSize = 'var(--space-group)'
    document.body.append(probe)
    const gap = probe.getBoundingClientRect().width
    probe.remove()
    return {
      gap,
      below: box.top - last.bottom,
      width: box.width,
      contentWidth: content.getBoundingClientRect().width,
      background: getComputedStyle(button).backgroundColor,
    }
  })
  // it does not touch the last lesson row: the tree's --space-group gap separates them
  expect(place.below).toBeCloseTo(place.gap, 0)
  // and it is at its own width, with no fill
  expect(place.width).toBeLessThan(place.contentWidth)
  expect(place.background).toBe('rgba(0, 0, 0, 0)')
  expect(await lessonRowsIn(tree)).toEqual([
    'Greetings',
    'At the market',
    'Past simple',
  ])

  // and, with a fine pointer and on touch, "Hide" and "Add lesson" have no fill and their
  // icons are on the centre line of the lesson chevrons
  for (const touch of [false, true]) {
    const where = touch ? 'touch' : 'fine pointer'
    const context = await browser.newContext({
      baseURL,
      storageState: await page.context().storageState(),
      viewport: { width: 1280, height: 800 },
      hasTouch: touch,
      isMobile: false,
    })
    const other = await context.newPage()
    await mockLesson(other, course)
    await openLesson(other, 1280)
    expect(
      await other.evaluate(() => matchMedia('(pointer: fine)').matches),
      where,
    ).toBe(!touch)
    const pane = inPlace(other)
    const chevron = await centreX(
      pane.getByRole('button', { name: /^Show parts: / }).first(),
    )
    const contentLeft = await addLessonIn(pane).evaluate(
      (button) =>
        button.parentElement!.parentElement!.getBoundingClientRect().left,
    )
    for (const button of [
      pane.getByRole('button', { name: en.tree.hide }),
      addLessonIn(pane),
    ]) {
      await expect(button).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      expect(
        Math.abs((await centreX(button.locator('svg'))) - chevron),
        `${where}: icon centre`,
      ).toBeLessThanOrEqual(1)
      expect(
        Math.abs((await boxOf(button)).x - contentLeft - (touch ? 2 : -4)),
        `${where}: box offset`,
      ).toBeLessThanOrEqual(1)
    }
    // and with a fine pointer the label is under the lesson names
    if (!touch) {
      const name = await textLeft(
        pane.getByRole('link', { name: 'At the market' }),
      )
      expect(
        Math.abs((await textLeft(addLessonIn(pane))) - name),
        'label under the lesson names',
      ).toBeLessThanOrEqual(3)
    }
    await context.close()
  }
})

test('[web-content-structure/R20-S9] "Add lesson" in the drawer stacks the dialog over the drawer, with the drawer\'s own status', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the lesson page at 1024 CSS px and the drawer opened with "Show lessons"
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLesson(page)
  await mockCreate(page)
  await openLesson(page, 1024)
  await showLessonsOf(page).click()
  const drawer = drawerOf(page)
  await expect(drawer).toBeVisible()
  // the drawer's status region is in it and empty from the moment it opens
  const region = drawer.getByRole('status')
  await expect(region).toHaveCount(1)
  await expect(region).toHaveText('')

  // when the teacher presses the drawer's "Add lesson"
  await openCreate(page, drawer)

  // then the create dialog opens over the open drawer: both are open, the dialog on top
  await expect(page.locator('dialog[open]')).toHaveCount(2)
  const onTop = await createDialogOf(page).evaluate((dialog) => {
    const box = dialog.getBoundingClientRect()
    const hit = document.elementFromPoint(
      box.left + box.width / 2,
      box.top + box.height / 2,
    )
    return dialog.contains(hit)
  })
  expect(onTop).toBe(true)

  // when the teacher creates "Past simple"
  await finishCreate(page, 'create')

  // then the drawer stays open, lists it last, and focus is on the drawer's "Add lesson"
  await expect(drawer).toBeVisible()
  expect(await lessonRowsIn(drawer)).toEqual([
    'Greetings',
    'At the market',
    'Past simple',
  ])
  await expect(addLessonIn(drawer)).toBeFocused()
  // and the drawer's region reads the status
  await expect(region).toHaveText('Lesson “Past simple” added.')

  // when a second create with the same title runs from the same open drawer
  await openCreate(page, drawer)

  // then its opening empties the region, and the create shows the status again
  await expect(region).toHaveText('')
  await finishCreate(page, 'create')
  await expect(region).toHaveText('Lesson “Past simple” added.')
  await expect(addLessonIn(drawer)).toBeFocused()

  // when the dialog is closed with Cancel, and then with one Escape
  await openCreate(page, drawer)
  await finishCreate(page, 'cancel')
  await expect(drawer).toBeVisible()
  await expect(addLessonIn(drawer)).toBeFocused()
  await openCreate(page, drawer)
  await page.keyboard.press('Escape')

  // then each time the dialog closes, the drawer stays open and focus is on its "Add lesson"
  await expect(createDialogOf(page)).toHaveCount(0)
  await expect(drawer).toBeVisible()
  await expect(addLessonIn(drawer)).toBeFocused()

  // and a further Escape closes the drawer and focus returns to "Show lessons"
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await expect(showLessonsOf(page)).toBeFocused()
})

test('[web-content-structure/R20-S10] Focus never falls to the body when the drawer\'s "Add lesson" is gone', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLesson(page)
  await mockCreate(page)
  for (const end of ['create', 'cancel'] as const) {
    // given the create dialog opened from the drawer at 1024 CSS px
    await openLesson(page, 1024)
    await showLessonsOf(page).click()
    await openCreate(page, drawerOf(page))

    // when the window widens to 1280 CSS px while the dialog is open
    await page.setViewportSize({ width: 1280, height: 800 })
    await expect(drawerOf(page)).toHaveCount(0)
    await expect(createDialogOf(page)).toBeVisible()
    await finishCreate(page, end)

    // then focus is on the in-place tree's "Add lesson"
    await expect(addLessonIn(inPlace(page)), end).toBeFocused()
    await pageAnnounced(page, end)

    // given, in a further run, the tree hidden at 1280 by an earlier "Hide"
    await openLesson(page, 1280)
    await inPlace(page).getByRole('button', { name: en.tree.hide }).click()
    await page.setViewportSize({ width: 1024, height: 800 })
    await showLessonsOf(page).click()
    await openCreate(page, drawerOf(page))
    await page.setViewportSize({ width: 1280, height: 800 })
    await expect(drawerOf(page)).toHaveCount(0)
    await finishCreate(page, end)

    // then focus is on "Show lessons"
    await expect(showLessonsOf(page), `${end} hidden`).toBeFocused()
    await pageAnnounced(page, end)

    // given, in a further run, the window widens to 1280 and narrows back to 1024
    await openLesson(page, 1024)
    await showLessonsOf(page).click()
    await openCreate(page, drawerOf(page))
    await page.setViewportSize({ width: 1280, height: 800 })
    await expect(drawerOf(page)).toHaveCount(0)
    await page.setViewportSize({ width: 1024, height: 800 })
    await expect(showLessonsOf(page)).toBeVisible()
    await finishCreate(page, end)

    // then the drawer stays closed and focus is on "Show lessons"
    await expect(showLessonsOf(page), `${end} back`).toBeFocused()
    await pageAnnounced(page, end)
  }
})

test('[web-content-structure/R20-S11] At 360 CSS px there is no "Add lesson", in the outline and in the editor view', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the lesson page at 360 CSS px with its lessons loaded
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLesson(page)
  await page.setViewportSize({ width: 360, height: 800 })

  // when the outline view is shown
  await page.goto(lessonUrl)
  await ready(page)

  // then there is no tree and no "Add lesson"
  await expect(
    page.getByRole('navigation', { name: en.tree.label }),
  ).toHaveCount(0)
  await expect(page.getByRole('button', { name: en.lessons.add })).toHaveCount(
    0,
  )

  // and the same in the editor view
  await page.goto(`${lessonUrl}?item=p2a`)
  await expect(previewOf(page).getByText('Dialogues: first text')).toBeVisible()
  await expect(
    page.getByRole('navigation', { name: en.tree.label }),
  ).toHaveCount(0)
  await expect(page.getByRole('button', { name: en.lessons.add })).toHaveCount(
    0,
  )
})

test('[web-content-structure/R20-S26] Focus goes to the h1 when the width drops below 64rem under the create dialog', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLesson(page)
  await mockCreate(page)
  for (const end of ['create', 'cancel'] as const) {
    // given "Greetings" with no item selected and the create dialog opened from the drawer
    await openLesson(page, 1024)
    await showLessonsOf(page).click()
    await openCreate(page, drawerOf(page))

    // when the window narrows to 900 CSS px while the dialog is open
    await page.setViewportSize({ width: 900, height: 800 })
    await expect(showLessonsOf(page)).toHaveCount(0)
    await expect(drawerOf(page)).toHaveCount(0)
    await expect(createDialogOf(page)).toBeVisible()
    await finishCreate(page, end)

    // then focus is on the lesson's h1 "Greetings", and the page stays on it
    const heading = page.getByRole('heading', { level: 1 })
    await expect(heading, end).toBeFocused()
    await expect(heading).toHaveText('Greetings')
    expect(new URL(page.url()).pathname).toBe(lessonUrl)
    await pageAnnounced(page, end)
  }
})

test('[web-content-structure/R20-S28] Focus never falls to the body when the in-place "Add lesson" is gone', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLesson(page)
  await mockCreate(page)
  for (const width of [1024, 900]) {
    for (const end of ['create', 'cancel'] as const) {
      // given the create dialog opened from the in-place tree's "Add lesson" at 1280
      await openLesson(page, 1280)
      await openCreate(page, inPlace(page))

      // when the window narrows while the dialog is open
      await page.setViewportSize({ width, height: 800 })
      await expect(inPlace(page)).toHaveCount(0)
      await expect(createDialogOf(page)).toBeVisible()
      await finishCreate(page, end)

      // then focus is on "Show lessons" at 1024 and on the h1 at 900
      const target =
        width === 1024
          ? showLessonsOf(page)
          : page.getByRole('heading', { level: 1 })
      await expect(target, `${width} ${end}`).toBeFocused()
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'Greetings',
      )
      await pageAnnounced(page, end)
    }
  }
})

// "Rename" in the outline head (web-content-structure R20): the rename answers 200 with
// `title` for the lesson "Greetings".
async function mockRename(page: Page, title = 'Hello and goodbye') {
  await page.route('**/api/teacher/courses/c1/lessons/l1', (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({
          json: {
            id: 'l1',
            title,
            position: 1,
            createdAt: '2026-01-01T00:00:00Z',
            updatedAt: '2026-01-01T00:00:00Z',
          },
        })
      : route.fallback(),
  )
}

const renameOf = (page: Page, title = 'Greetings') =>
  page.getByRole('button', { name: `${en.lessons.rename.action}: ${title}` })
const renameDialogOf = (page: Page) =>
  page.getByRole('dialog', { name: en.lessons.rename.title })
const headingOf = (page: Page) => page.getByRole('heading', { level: 1 })

// A token's length in CSS px.
async function tokenPx(page: Page, token: string) {
  return page.evaluate((name) => {
    const probe = document.createElement('div')
    probe.style.inlineSize = `var(${name})`
    document.body.append(probe)
    const width = probe.getBoundingClientRect().width
    probe.remove()
    return width
  }, token)
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox()
  expect(box).not.toBeNull()
  return box!
}

// The top edge in document coordinates, so a scroll (a focus moved into view) does not count.
async function docTop(locator: Locator) {
  return locator.evaluate(
    (element) => element.getBoundingClientRect().top + window.scrollY,
  )
}

// A request that waits until `open` is called.
function gate() {
  let open: () => void = () => undefined
  const wait = new Promise<void>((resolve) => {
    open = resolve
  })
  return { wait, open: () => open() }
}

// The left edge of the first drawn text inside an element.
async function textLeft(locator: Locator) {
  return locator.evaluate((element) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    let text = walker.nextNode()
    while (text && !text.textContent!.trim()) text = walker.nextNode()
    const range = document.createRange()
    range.selectNodeContents(text!)
    return range.getBoundingClientRect().left
  })
}

async function centreX(locator: Locator) {
  const box = await boxOf(locator)
  return box.x + box.width / 2
}

// The first head action on the second line of each part's head.
const firstPartActions = (page: Page) =>
  page.locator('li[data-part-id] > [data-head-actions] > :first-child')

const addItemOf = (page: Page) =>
  page.getByRole('button', { name: en.items.add }).first()
const addPartOf = (page: Page) =>
  page.getByRole('button', { name: en.parts.add })
const assignOf = (page: Page) =>
  page.getByRole('button', { name: en.courseStudents.assign })

// The course screen of the same course, with no student assigned yet.
async function openCourse(page: Page, width: number) {
  await page.route('**/api/teacher/courses/c1/students', (route) =>
    route.fulfill({ json: [] }),
  )
  await page.setViewportSize({ width, height: 800 })
  await page.goto('/teacher/courses/c1')
  await expect(assignOf(page)).toBeVisible()
}

// Focused by keyboard, the element's ring (offset and width) is inside the viewport.
async function ringInViewport(page: Page, button: Locator, where: string) {
  await page.keyboard.press('Shift')
  await button.focus()
  const ring = await button.evaluate((element) => {
    const style = getComputedStyle(element)
    const box = element.getBoundingClientRect()
    const reach =
      parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth)
    return {
      visible: element.matches(':focus-visible'),
      outline: style.outlineStyle,
      left: box.left - reach,
      right: box.right + reach,
      viewport: document.documentElement.clientWidth,
    }
  })
  expect(ring.visible, `${where}: :focus-visible`).toBe(true)
  expect(ring.outline, `${where}: outline`).toBe('solid')
  expect(ring.left, `${where}: ring left`).toBeGreaterThanOrEqual(0)
  expect(ring.right, `${where}: ring right`).toBeLessThanOrEqual(ring.viewport)
}

async function noHorizontalScroll(page: Page, where: string) {
  await settle(page)
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(scroll, `${where}: scrollWidth`).toBeLessThanOrEqual(client)
}

test('[web-content-structure/R20-S12] "Rename" sits under the lesson title from 64rem', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  // empty parts, so each part head shows its actions at once
  await mockLesson(page, { items: () => [] })
  for (const width of [1280, 1024]) {
    // given the lesson "Greetings" loaded, at 80rem and wider, and then at 1024 CSS px
    // when the page is shown
    await openLesson(page, width)

    // then the outline head shows one quiet "Rename" with the pencil icon, named for the lesson
    const rename = renameOf(page)
    await expect(rename).toBeVisible()
    await expect(rename).toHaveText(en.lessons.rename.action)
    await expect(rename.locator('svg')).toBeVisible()
    await expect(
      page.getByRole('button', { name: /^Rename: Greetings$/ }),
    ).toHaveCount(1)
    const h1 = await boxOf(headingOf(page))
    const box = await boxOf(rename)
    // on its own row under the h1, not touching it: --space-inline between them
    expect(box.y - (h1.y + h1.height), `${width}`).toBeCloseTo(
      await tokenPx(page, '--space-inline'),
      0,
    )
    // the drawn pencil on the h1's left edge: its box starts the icon inset left of it
    const inset = await tokenPx(page, '--button-icon-inset')
    const iconOnEdge = async (button: Locator, edge: number, name: string) =>
      expect(
        Math.abs((await boxOf(button.locator('svg'))).x - (edge - inset)),
        `${width}: ${name}`,
      ).toBeLessThanOrEqual(1)
    await iconOnEdge(rename, h1.x, 'Rename')
    // and the outline's other quiet groups start on the same edge
    await iconOnEdge(addItemOf(page), h1.x, 'Add item')
    await iconOnEdge(addPartOf(page), h1.x, 'Add part')
    if (width === 1024) {
      await iconOnEdge(showLessonsOf(page), h1.x, 'Show lessons')
    }
    await expect(firstPartActions(page)).toHaveCount(threeParts.length)
    for (const [index, part] of threeParts.entries()) {
      const name = await textLeft(
        page.getByRole('heading', { level: 2, name: part.title }),
      )
      const label = await textLeft(firstPartActions(page).nth(index))
      expect(
        Math.abs(label - name),
        `${width}: actions of ${part.title}`,
      ).toBeLessThanOrEqual(1)
    }
    // a control high, with no fill
    expect(box.height).toBeCloseTo(await tokenPx(page, '--control-height'), 0)
    const row = await rename.evaluate((button) => {
      const style = getComputedStyle(button.parentElement!)
      return {
        wrap: style.flexWrap,
        rowGap: parseFloat(style.rowGap),
        columnGap: parseFloat(style.columnGap),
        background: getComputedStyle(button).backgroundColor,
        width: button.parentElement!.getBoundingClientRect().width,
        own: button.getBoundingClientRect().width,
      }
    })
    // and the row wraps with --space-button-gap, so a later head button joins it on its right
    const buttonGap = await tokenPx(page, '--space-button-gap')
    expect(row.wrap).toBe('wrap')
    expect(row.rowGap).toBeCloseTo(buttonGap, 0)
    expect(row.columnGap).toBeCloseTo(buttonGap, 0)
    expect(row.background).toBe('rgba(0, 0, 0, 0)')
    expect(row.own).toBeLessThan(row.width)
    if (width === 1024) {
      // and at 1024 CSS px "Show lessons" and the course line stay above the h1
      const show = await boxOf(showLessonsOf(page))
      const course = await boxOf(
        page.getByRole('main').getByText('English B1', { exact: true }),
      )
      expect(show.y + show.height).toBeLessThanOrEqual(course.y + 0.5)
      expect(course.y + course.height).toBeLessThanOrEqual(h1.y + 0.5)
    }
  }

  // and, on the course screen, the icon of "Assign student" is on the "Students" edge
  await openCourse(page, 1280)
  const heading = await textLeft(
    page.getByRole('heading', { name: en.courseStudents.title }),
  )
  expect(
    Math.abs(
      (await boxOf(assignOf(page).locator('svg'))).x -
        (heading - (await tokenPx(page, '--button-icon-inset'))),
    ),
    'Assign student',
  ).toBeLessThanOrEqual(1)
})

test('[web-content-structure/R20-S13] On phones "Rename" sits under the title bar in the outline view only', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the lesson "Greetings" loaded, at 360 CSS px
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLesson(page)

  // when the outline view is shown
  await openLesson(page, 360)

  // then "Rename" with its label is the first row under the title bar
  const rename = renameOf(page)
  await expect(rename).toBeVisible()
  await expect(rename).toHaveText(en.lessons.rename.action)
  await expect(rename.locator('svg')).toBeVisible()
  const place = await rename.evaluate((button) => {
    const bar = document.querySelector('h1')!.parentElement!.parentElement!
    const main = document.querySelector('main')!.getBoundingClientRect()
    const list = document.querySelector('main ul')!.getBoundingClientRect()
    const box = button.getBoundingClientRect()
    return {
      belowBar: box.top - bar.getBoundingClientRect().bottom,
      inset: box.left - main.left,
      // the row's end, not the button's: the row wraps when its buttons do not fit
      listGap: list.top - button.parentElement!.getBoundingClientRect().bottom,
    }
  })
  const block = await tokenPx(page, '--space-block')
  expect(place.belowBar).toBeCloseTo(block, 0)
  // --space-inline left of the edge of the outline's --space-group gutter
  const start =
    (await tokenPx(page, '--space-group')) -
    (await tokenPx(page, '--space-inline'))
  expect(Math.abs(place.inset - start), 'Rename').toBeLessThanOrEqual(1)
  // and the parts come after its row, a block gap below
  expect(place.listGap).toBeCloseTo(block, 0)
  await noHorizontalScroll(page, 'outline view')
  // when, in a second run, the editor view is shown
  await page.goto(`${lessonUrl}?item=p2b`)
  await expect(
    previewOf(page).getByText('Dialogues: second text'),
  ).toBeVisible()

  // then there is no "Rename" for the lesson
  await expect(renameOf(page)).toHaveCount(0)

  // and in a run with empty parts, whose heads show their actions at once, so do the first
  // head action of each part, "Add item" and "Add part"
  await mockLesson(page, { items: () => [] })
  await openLesson(page, 360)
  const main = await boxOf(page.getByRole('main'))
  await expect(firstPartActions(page)).toHaveCount(threeParts.length)
  const groups = [
    ...(await firstPartActions(page).all()),
    addItemOf(page),
    addPartOf(page),
  ]
  for (const [index, button] of groups.entries()) {
    expect(
      Math.abs((await boxOf(button)).x - main.x - start),
      `group ${index}`,
    ).toBeLessThanOrEqual(1)
  }
  // and each, focused by keyboard, has its whole focus ring inside the viewport
  for (const [index, button] of [rename, ...groups].entries()) {
    await ringInViewport(page, button, `ring ${index}`)
  }
  await noHorizontalScroll(page, 'outline view, focused')

  // and "Assign student" on the course screen starts on the same line, its ring whole
  await openCourse(page, 360)
  const courseMain = await boxOf(page.getByRole('main'))
  expect(
    Math.abs((await boxOf(assignOf(page))).x - courseMain.x - start),
    'Assign student',
  ).toBeLessThanOrEqual(1)
  await ringInViewport(page, assignOf(page), 'Assign student')
  await noHorizontalScroll(page, 'course screen')
})

test('[web-content-structure/R20-S14] The "Rename" row is kept while loading and on a load error, so nothing under the h1 moves, and absent on not-found', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLesson(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  const loading = page.getByRole('main').getByText(en.ui.loading)
  const list = page.getByRole('list', { name: en.parts.listLabel })

  // given the course, lessons and parts requests held
  const held = gate()
  await page.route(
    /\/api\/teacher\/courses\/c1(\/lessons(\/l1\/parts)?)?$/,
    async (route) => {
      await held.wait
      await route.fallback()
    },
  )

  // when the teacher opens the lesson page at 80rem and wider
  await page.goto(lessonUrl)
  await expect(loading).toBeVisible()

  // then there is no "Rename", and the head's three rows of actions under the h1 are kept:
  // "Loading…" starts below them
  await expect(page.getByRole('button', { name: /^Rename: / })).toHaveCount(0)
  const h1 = await boxOf(headingOf(page))
  const loadingTop = await docTop(loading)
  const rows =
    (await tokenPx(page, '--space-inline')) +
    3 * (await tokenPx(page, '--control-height')) +
    2 * (await tokenPx(page, '--space-button-gap'))
  const block = await tokenPx(page, '--space-block')
  expect(loadingTop - (h1.y + h1.height)).toBeCloseTo(rows + block, 0)

  // and the outline content does not move down when "Rename" appears
  held.open()
  await ready(page)
  await expect(renameOf(page)).toBeVisible()
  expect(await docTop(list)).toBeCloseTo(loadingTop, 0)

  for (const failing of ['parts', 'lessons'] as const) {
    // given, in a second and third run, the parts or the lessons request failing
    let fail = true
    const path =
      failing === 'parts'
        ? '**/api/teacher/courses/c1/lessons/l1/parts'
        : '**/api/teacher/courses/c1/lessons'
    await page.route(path, (route) =>
      fail && route.request().method() === 'GET'
        ? route.fulfill({
            status: 500,
            contentType: 'application/problem+json',
            body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
          })
        : route.fallback(),
    )
    await page.goto(lessonUrl)
    const retry = page.getByRole('main').getByRole('button', {
      name: en.ui.tryAgain,
    })
    await expect(retry).toBeVisible()

    // then there is no "Rename" while the error shows, and the alert starts where "Loading…" did
    await expect(page.getByRole('button', { name: /^Rename: / })).toHaveCount(0)
    const alert = page.getByRole('main').getByRole('alert')
    expect(await docTop(alert), failing).toBeCloseTo(loadingTop, 0)

    // and "Rename" fills the kept row once "Try again" has loaded the page, nothing moving
    fail = false
    await retry.click()
    await ready(page)
    await expect(renameOf(page)).toBeVisible()
    expect(await docTop(list), failing).toBeCloseTo(loadingTop, 0)
  }

  // given, in a fourth run, the lesson not found
  await page.route('**/api/teacher/courses/c1/lessons', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          json: [{ id: 'l2', title: 'At the market', position: 1 }],
        })
      : route.fallback(),
  )
  await page.goto(lessonUrl)
  const message = page.getByText(en.parts.lessonNotFound)
  await expect(message).toBeVisible()

  // then there is no "Rename" and no kept row: the message starts a block under the h1
  await expect(page.getByRole('button', { name: /^Rename/ })).toHaveCount(0)
  const notFoundH1 = await boxOf(headingOf(page))
  const messageBox = await boxOf(
    page
      .getByRole('main')
      .locator('[role="alert"], [role="status"]:not(:empty)')
      .first(),
  )
  expect(messageBox.y - (notFoundH1.y + notFoundH1.height)).toBeCloseTo(
    block,
    0,
  )
})

test('[web-content-structure/R20-S16] After a rename a reload, and Back then Forward, show the new title while the lessons load', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the lesson "Greetings" open at 80rem and wider, the rename answering "Hello and goodbye"
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLesson(page)
  await mockRename(page)
  await openLesson(page, 1280)
  const scroll = await page.evaluate(() => window.scrollY)

  // when the teacher renames the lesson to "Hello and goodbye"
  await renameOf(page).click()
  const dialog = renameDialogOf(page)
  await dialog
    .getByLabel(en.lessons.create.titleLabel)
    .fill('Hello and goodbye')
  await dialog.getByRole('button', { name: en.lessons.rename.submit }).click()
  await expect(dialog).toHaveCount(0)

  // then the h1, the tree's link and the status read it, focus is on "Rename", the address and
  // the scroll are unchanged
  await expect(headingOf(page)).toHaveText('Hello and goodbye')
  await expect(
    inPlace(page).getByRole('link', { name: 'Hello and goodbye' }),
  ).toBeVisible()
  await expect(pageStatusOf(page)).toHaveText(
    'Lesson renamed to “Hello and goodbye”.',
  )
  await expect(renameOf(page, 'Hello and goodbye')).toBeFocused()
  expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(
    lessonUrl,
  )
  expect(await page.evaluate(() => window.scrollY)).toBe(scroll)

  // when the page reloads with the lessons request held
  const held = gate()
  await page.route('**/api/teacher/courses/c1/lessons', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    await held.wait
    await route.fallback()
  })
  await page.reload()

  // then the h1 shows the new title while the lessons load
  await expect(page.getByRole('main').getByText(en.ui.loading)).toBeVisible()
  await expect(headingOf(page)).toHaveText('Hello and goodbye')

  // and the same after Back and then Forward to this entry
  await page.goBack()
  await expect(page).not.toHaveURL(new RegExp(`${lessonUrl}$`))
  await page.goForward()
  await expect(page).toHaveURL(new RegExp(`${lessonUrl}$`))
  await expect(page.getByRole('main').getByText(en.ui.loading)).toBeVisible()
  await expect(headingOf(page)).toHaveText('Hello and goodbye')
  held.open()
})

test('[web-content-structure/R20-S24] Keyboard order with "Add lesson" and "Rename"', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given "Greetings" (current, expanded) and "At the market", the parts "Vocabulary" and
  // "Dialogues" of "Greetings", both empty, and no item selected
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLesson(page, { parts: threeParts.slice(0, 2), items: () => [] })
  const name = () =>
    page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null
      if (!element || element === document.body) return '(none)'
      return element.getAttribute('aria-label') ?? element.textContent!.trim()
    })
  async function walk(until: string, from?: string) {
    if (from === undefined) {
      await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
    }
    const order: string[] = from === undefined ? [] : [from]
    for (let step = 0; step < 40; step++) {
      await page.keyboard.press(tabKey(browserName))
      order.push(await name())
      if (order[order.length - 1] === until) break
    }
    return order
  }
  const outline = [
    'Delete: Vocabulary',
    'Rename: Vocabulary',
    'Down: Vocabulary',
    'Hide from students: Vocabulary',
    en.items.add,
    'Delete: Dialogues',
    'Rename: Dialogues',
    'Up: Dialogues',
    'Hide from students: Dialogues',
    en.items.add,
    en.parts.add,
  ]

  // when the teacher tabs from the top of the page at 80rem and wider
  await openLesson(page, 1280)
  const wide = await walk(en.parts.add)

  // then the order is the skip link, the rail, the tree with "Add lesson" last, "Rename", the outline
  expect(wide[0]).toBe(en.frame.skipToMain)
  expect(wide.slice(wide.indexOf(en.tree.hide))).toEqual([
    en.tree.hide,
    'Show parts: Greetings',
    'Greetings',
    'Vocabulary',
    'Dialogues',
    'Show parts: At the market',
    'At the market',
    en.lessons.add,
    'Rename: Greetings',
    'Preview: Greetings',
    'Select',
    'Import from a file',
    'Start live lesson',
    ...outline,
  ])

  // when, in a second run at 1024 CSS px, the drawer is closed
  await openLesson(page, 1024)
  const band = await walk(en.parts.add)

  // then "Show lessons" comes before "Rename: Greetings", "Preview: Greetings" and the outline
  expect(band[0]).toBe(en.frame.skipToMain)
  expect(band.slice(band.indexOf(en.tree.show))).toEqual([
    en.tree.show,
    'Rename: Greetings',
    'Preview: Greetings',
    'Select',
    'Import from a file',
    'Start live lesson',
    ...outline,
  ])

  // and inside the open drawer "Add lesson" is the last stop
  await showLessonsOf(page).click()
  const drawer = drawerOf(page)
  await expect(drawer.getByRole('link', { name: 'Greetings' })).toBeFocused()
  await drawer.getByRole('button', { name: en.tree.close }).focus()
  const inDrawer = await walk(en.lessons.add, en.tree.close)
  expect(inDrawer).toEqual([
    en.tree.close,
    'Show parts: Greetings',
    'Greetings',
    'Vocabulary',
    'Dialogues',
    'Show parts: At the market',
    'At the market',
    en.lessons.add,
  ])
  await page.keyboard.press(tabKey(browserName))
  expect(['(none)', en.tree.close]).toContain(await name())
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)

  // when, in a third run at 360 CSS px, the teacher tabs from the top
  await openLesson(page, 360)
  const phone = await walk(en.parts.add)
  await page.keyboard.press(tabKey(browserName))
  const after = await page.evaluate(
    () =>
      document.activeElement?.closest('nav') !== null &&
      document.activeElement?.closest('main') === null,
  )

  // then the back button, "Rename: Greetings", "Preview: Greetings", the outline, then the tab bar, no "Add lesson"
  expect(phone.slice(phone.indexOf('Back: English B1'))).toEqual([
    'Back: English B1',
    'Rename: Greetings',
    'Preview: Greetings',
    'Select',
    'Import from a file',
    'Start live lesson',
    ...outline,
  ])
  expect(phone).not.toContain(en.lessons.add)
  expect(after).toBe(true)
})

test('[web-content-structure/R20-S25] In Russian the buttons and dialogs read in Russian and fit a 200-letter title at 1280 and 360 CSS px', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the UI language ru and a lesson with a 200-letter Cyrillic title without spaces
  const long = 'Я'.repeat(200)
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Анна')
  await chooseLanguage(page, 'ru')
  await mockLesson(page, {
    lessons: [{ id: 'l1', title: long, position: 1 }],
    parts: [
      { id: 'p1', title: 'Лексика', position: 1 },
      { id: 'p2', title: 'Диалоги', position: 2 },
    ],
    items: () => [],
    course: 'Английский язык',
  })
  for (const width of [1280, 360]) {
    // when the lesson page is shown
    await page.setViewportSize({ width, height: 800 })
    await page.goto(lessonUrl)
    await expect(page.getByRole('button', { name: ru.parts.add })).toBeVisible()

    // then the head's button reads «Переименовать», named with the lesson title
    const rename = page.getByRole('button', {
      name: `${ru.lessons.rename.action}: ${long}`,
    })
    await expect(rename).toHaveText('Переименовать')
    // and the title wraps, is never truncated, and «Переименовать» is on its own row under it
    const h1 = headingOf(page)
    await expect(h1).toHaveText(long)
    const fit = await h1.evaluate((element) => ({
      lineHeight: parseFloat(getComputedStyle(element).lineHeight),
      height: element.getBoundingClientRect().height,
      clipped: element.scrollWidth > element.clientWidth,
    }))
    expect(fit.height, `${width}`).toBeGreaterThan(fit.lineHeight * 1.5)
    expect(fit.clipped).toBe(false)
    const title = await boxOf(h1)
    const button = await boxOf(rename)
    expect(button.y, `${width}`).toBeGreaterThan(title.y + title.height)
    // touching no other button: the head row holds three buttons, «Переименовать», «Выбрать»
    // and «Начать онлайн-урок», and "Preview", "Select" and the start button stand
    // --space-button-gap clear of it
    const headButtons = await rename.evaluate(
      (element) => element.parentElement!.querySelectorAll('button').length,
    )
    expect(headButtons).toBe(3)
    const gap = await tokenPx(page, '--space-button-gap')
    for (const other of [
      page.getByRole('link', { name: `${ru.lessonPreview.action}: ${long}` }),
      page.getByRole('button', { name: ru.homeworkSelect.start, exact: true }),
      page.getByRole('button', { name: ru.live.start.action, exact: true }),
    ]) {
      const box = await boxOf(other)
      const clear = Math.max(
        box.x - (button.x + button.width),
        button.x - (box.x + box.width),
        box.y - (button.y + button.height),
        button.y - (box.y + box.height),
      )
      // half a pixel of rounding in the measured boxes
      expect(clear, `${width}`).toBeGreaterThan(gap - 0.5)
    }
    await noHorizontalScroll(page, `${width} page`)
    const english = async (locator: Locator) =>
      (await locator.innerText()).match(/[A-Za-z]+/g)
    expect(await english(page.getByRole('main')), `${width}`).toBeNull()

    if (width === 1280) {
      // and the tree's button reads «Добавить урок»; its dialog «Новый урок»
      const tree = page.getByRole('navigation', { name: ru.tree.label })
      expect(await english(tree)).toBeNull()
      const add = tree.getByRole('button', { name: ru.lessons.add })
      await expect(add).toHaveText('Добавить урок')
      await add.click()
      const create = page.getByRole('dialog', { name: 'Новый урок' })
      await expect(create.getByLabel('Название')).toBeVisible()
      await expect(create.getByRole('button', { name: 'Отмена' })).toBeVisible()
      await expect(
        create.getByRole('button', { name: 'Создать урок' }),
      ).toBeVisible()
      await noHorizontalScroll(page, 'create dialog')
      await create.getByRole('button', { name: 'Отмена' }).click()
      await expect(create).toHaveCount(0)
    }

    // and the rename dialog reads «Переименовать урок» with «Название», «Отмена», «Переименовать»
    await rename.click()
    const dialog = page.getByRole('dialog', { name: 'Переименовать урок' })
    await expect(dialog.getByLabel('Название')).toHaveValue(long)
    await expect(dialog.getByRole('button', { name: 'Отмена' })).toBeVisible()
    await expect(
      dialog.getByRole('button', { name: 'Переименовать', exact: true }),
    ).toBeVisible()
    expect(await english(dialog)).toBeNull()
    await noHorizontalScroll(page, `${width} rename dialog`)
    await dialog.getByRole('button', { name: 'Отмена' }).click()
    await expect(dialog).toHaveCount(0)
  }
})

test('[web-content-structure/R20-S27] Focus goes to the h1 when "Rename" leaves the page under its dialog', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockLesson(page)
  await mockRename(page)
  for (const end of ['cancel', 'save'] as const) {
    // given "Greetings" at 1024 CSS px with an item of "Dialogues" and the rename dialog open
    await page.setViewportSize({ width: 1024, height: 800 })
    await page.goto(`${lessonUrl}?item=p2b`)
    await ready(page)
    await renameOf(page).click()
    const dialog = renameDialogOf(page)
    await expect(dialog.getByLabel(en.lessons.create.titleLabel)).toBeFocused()

    // when the window narrows to 900 CSS px (the phone editor view has no "Rename")
    await page.setViewportSize({ width: 900, height: 800 })
    await expect(
      page.getByRole('button', { name: 'Back: Greetings' }),
    ).toBeVisible()
    await expect(renameOf(page)).toHaveCount(0)
    await expect(dialog).toBeVisible()
    if (end === 'cancel') {
      await dialog
        .getByRole('button', { name: en.lessons.create.cancel })
        .click()
    } else {
      await dialog
        .getByLabel(en.lessons.create.titleLabel)
        .fill('Hello and goodbye')
      await dialog
        .getByRole('button', { name: en.lessons.rename.submit })
        .click()
    }
    await expect(dialog).toHaveCount(0)

    // then focus is on the lesson's h1 in the title bar, never on <body>
    await expect(headingOf(page), end).toBeFocused()
    // and after the save the h1 reads the new title and ?item stays
    await expect(headingOf(page)).toHaveText(
      end === 'save' ? 'Hello and goodbye' : 'Greetings',
    )
    expect(new URL(page.url()).search).toBe('?item=p2b')
  }
})
