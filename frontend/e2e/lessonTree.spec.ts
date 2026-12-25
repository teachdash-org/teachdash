import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi } from './accounts'

// The spacing and the rows of the lesson tree (web-content-structure R27) against mocked
// answers: all of it is browser layout.

const copy = { en, ru }
type Lang = keyof typeof copy
const languages = Object.keys(copy) as Lang[]

// The tree in place at 80rem and wider, and in its drawer below.
const surfaces = [
  { name: 'pane', width: 1280 },
  { name: 'drawer', width: 1024 },
] as const
type Surface = (typeof surfaces)[number]

const titles = {
  en: {
    current: 'Greetings',
    wrapped: 'Past simple and present perfect in everyday conversations',
    short: 'Numbers',
    parts: ['Theory', 'Dialogues', 'Quiz'],
  },
  ru: {
    current: 'Приветствия',
    wrapped:
      'Прошедшее и настоящее совершенное время в повседневных разговорах',
    short: 'Числа',
    parts: ['Теория', 'Диалоги', 'Тест'],
  },
}

type Mock = {
  // The name of the current lesson, "l1".
  current?: string
  // How the parts of the current lesson answer.
  parts?: 'ok' | 'failed' | 'none'
  // The counts of the other lessons, "l2" (wrapped) and "l3" (one line).
  counts?: 'ok' | 'invalid'
}

const theory = {
  id: 'i1',
  type: 'theory',
  title: null,
  payload: { text: 'Hello' },
  position: 1,
  version: 1,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
}

async function mockTree(page: Page, lang: Lang, mock: Mock = {}) {
  const names = titles[lang]
  const parts = names.parts.map((title, index) => ({
    id: `p${index + 1}`,
    title,
    position: index + 1,
  }))
  const invalid = mock.counts === 'invalid'
  await page.unrouteAll({ behavior: 'ignoreErrors' })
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
    route.fulfill({
      json: [
        {
          id: 'l1',
          title: mock.current ?? names.current,
          position: 1,
          partCount: 3,
          itemCount: 1,
        },
        {
          id: 'l2',
          title: names.wrapped,
          position: 2,
          ...(invalid ? { itemCount: 12 } : { partCount: 3, itemCount: 12 }),
        },
        {
          id: 'l3',
          title: names.short,
          position: 3,
          partCount: invalid ? -1 : 3,
          itemCount: 12,
        },
      ],
    }),
  )
  await page.route(
    '**/api/teacher/courses/c1/lessons/*/parts/*/items',
    (route) =>
      route.fulfill({
        json: route.request().url().includes('/l1/parts/p1/') ? [theory] : [],
      }),
  )
  await page.route('**/api/teacher/courses/c1/lessons/*/parts', (route) => {
    const state = route.request().url().includes('/l1/')
      ? (mock.parts ?? 'ok')
      : 'ok'
    if (state === 'failed') return route.fulfill({ status: 500, json: {} })
    return route.fulfill({ json: state === 'none' ? [] : parts })
  })
}

async function signIn(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  lang: Lang,
) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  if (lang === 'ru') await chooseLanguage(page, 'ru')
}

// Shows the tree of the lesson page at the width of `surface`.
async function openTree(
  page: Page,
  lang: Lang,
  surface: Surface,
  path = 'lessons/l1',
) {
  await page.setViewportSize({ width: surface.width, height: 800 })
  await page.goto(`/teacher/courses/c1/${path}`)
  return showTree(page, lang, surface)
}

async function showTree(page: Page, lang: Lang, surface: Surface) {
  const label = copy[lang].tree.label
  if (surface.name === 'pane') {
    return page.getByRole('navigation', { name: label })
  }
  await page.getByRole('button', { name: copy[lang].tree.show }).click()
  const drawer = page.getByRole('dialog', { name: label })
  await expect(drawer).toBeVisible()
  return drawer
}

function lessonLink(tree: Locator, title: string) {
  return tree.getByRole('link', { name: title, exact: true })
}

async function expandOthers(tree: Locator, lang: Lang) {
  const names = titles[lang]
  for (const title of [names.wrapped, names.short]) {
    await tree
      .getByRole('button', {
        name: copy[lang].tree.toggleFor.replace('{{title}}', title),
        exact: true,
      })
      .click()
    await expect(
      tree.getByRole('link', { name: names.parts[0], exact: true }),
    ).not.toHaveCount(0)
  }
}

// The geometry of one lesson of the tree. A text line is its line box: the line height
// around the centre of the glyphs. The link is the lesson's row, the count line its first
// `p`.
function geometry(link: Locator) {
  return link.evaluate((anchor) => {
    const item = anchor.closest('li')!
    const chevron = item.querySelector('button')!.getBoundingClientRect()
    const read = (element: Element) => {
      const range = document.createRange()
      range.selectNodeContents(element)
      const rects = Array.from(range.getClientRects())
      const lineHeight = parseFloat(getComputedStyle(element).lineHeight)
      // One centre per line: the rects of one line differ by less than a CSS px.
      const centres = rects
        .map((rect) => rect.top + rect.height / 2)
        .sort((a, b) => a - b)
        .filter((centre, index, all) => !index || centre - all[index - 1] > 1)
      return {
        lines: centres.length,
        left: Math.min(...rects.map((rect) => rect.left)),
        firstCentre: centres[0],
        top: centres[0] - lineHeight / 2,
        bottom: centres[centres.length - 1] + lineHeight / 2,
        textTop: Math.min(...rects.map((rect) => rect.top)),
        cut: element.scrollWidth > element.clientWidth + 1,
      }
    }
    const count = item.querySelector('p')
    const box = (element: Element) => {
      const rect = element.getBoundingClientRect()
      return {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        height: rect.height,
      }
    }
    return {
      block: box(item),
      link: box(anchor),
      chevronCentre: chevron.top + chevron.height / 2,
      name: read(anchor),
      count: count && { ...read(count), box: box(count) },
    }
  })
}

// --space-adjacent in CSS px.
function adjacent(page: Page) {
  return page.evaluate(() => {
    const root = getComputedStyle(document.documentElement)
    return (
      parseFloat(root.getPropertyValue('--space-adjacent')) *
      parseFloat(root.fontSize)
    )
  })
}

// The computed `rgb(...)` of a colour token.
function colour(page: Page, token: string) {
  return page.evaluate((name) => {
    const probe = document.createElement('span')
    probe.style.color = `var(${name})`
    document.body.append(probe)
    const value = getComputedStyle(probe).color
    probe.remove()
    return value
  }, token)
}

const background = (locator: Locator) =>
  locator.evaluate((element) => getComputedStyle(element).backgroundColor)

const transparent = 'rgba(0, 0, 0, 0)'

async function expectNoSidewaysScroll(tree: Locator) {
  const sideways = await tree.evaluate((element) =>
    [element, document.documentElement, ...element.querySelectorAll('*')]
      .filter(
        (node) =>
          node === element ||
          node === document.documentElement ||
          ['auto', 'scroll'].includes(getComputedStyle(node).overflowX),
      )
      .some((node) => node.scrollWidth > node.clientWidth),
  )
  expect(sideways).toBe(false)
}

async function expectEqualDistance(tree: Locator, lang: Lang, run: string) {
  const names = titles[lang]
  const short = await geometry(lessonLink(tree, names.short))
  const wrapped = await geometry(lessonLink(tree, names.wrapped))
  expect(short.name.lines, run).toBe(1)
  expect(wrapped.name.lines, run).toBeGreaterThan(1)
  const distance = (row: typeof short) => row.count!.top - row.name.bottom
  expect(
    Math.abs(distance(short) - distance(wrapped)),
    run,
  ).toBeLessThanOrEqual(1)
  for (const row of [short, wrapped]) {
    expect(Math.abs(row.count!.left - row.name.left), run).toBeLessThanOrEqual(
      1,
    )
    expect(row.count!.top, run).toBeGreaterThanOrEqual(row.name.bottom - 1)
    expect(row.name.cut, run).toBe(false)
    expect(row.count!.cut, run).toBe(false)
  }
  await expectNoSidewaysScroll(tree)
}

async function expectSpaceAroundWrapped(
  page: Page,
  tree: Locator,
  lang: Lang,
  run: string,
) {
  const space = await adjacent(page)
  const row = await geometry(lessonLink(tree, titles[lang].wrapped))
  expect(row.name.lines, run).toBeGreaterThan(1)
  expect(row.name.top - row.link.top, run).toBeGreaterThanOrEqual(space - 1)
  const below = row.count ? row.count.top : row.link.bottom
  expect(below - row.name.bottom, run).toBeGreaterThanOrEqual(space - 1)
}

async function expectChevronCentred(
  tree: Locator,
  lang: Lang,
  run: string,
  names = [titles[lang].current, titles[lang].short, titles[lang].wrapped],
) {
  for (const title of names) {
    const row = await geometry(lessonLink(tree, title))
    expect(
      Math.abs(row.chevronCentre - row.name.firstCentre),
      `${run}, ${title}`,
    ).toBeLessThanOrEqual(1)
  }
}

// The focus ring of a lesson row.
function ring(link: Locator) {
  return link.evaluate((anchor) => {
    const style = getComputedStyle(anchor)
    return {
      style: style.outlineStyle,
      width: parseFloat(style.outlineWidth),
      offset: parseFloat(style.outlineOffset),
      colour: style.outlineColor,
    }
  })
}

// Whether a press at `point` reaches the link, as one on the name does.
function reaches(link: Locator, point: { x: number; y: number }) {
  return link.evaluate(
    (anchor, at) => document.elementFromPoint(at.x, at.y) === anchor,
    point,
  )
}

async function focusByKeyboard(page: Page, link: Locator) {
  await link.evaluate((anchor) =>
    anchor
      .closest('li')!
      .querySelector('button')!
      .focus({ preventScroll: true }),
  )
  await page.keyboard.press('Tab')
  await expect(link).toBeFocused()
}

// The centre of the first line of the count of a lesson row.
async function countPoint(link: Locator) {
  const row = await geometry(link)
  return { x: row.count!.left + 10, y: row.count!.firstCentre }
}

// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'desktop-chromium',
    'There is no lesson tree on a phone',
  )
})

for (const lang of languages) {
  test(`[web-content-structure/R27-S1] The count stands equally far from one-line and wrapped names (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await signIn(page, playwright, baseURL, lang)
    await mockTree(page, lang)
    for (const surface of surfaces) {
      const tree = await openTree(page, lang, surface)
      await expect(lessonLink(tree, titles[lang].short)).toBeVisible()
      await expectEqualDistance(tree, lang, surface.name)
    }
  })

  test(`[web-content-structure/R27-S2] A wrapped lesson name has space above and below (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await signIn(page, playwright, baseURL, lang)
    await mockTree(page, lang)
    for (const surface of surfaces) {
      const tree = await openTree(page, lang, surface)
      await expect(lessonLink(tree, titles[lang].wrapped)).toBeVisible()
      await expectSpaceAroundWrapped(page, tree, lang, surface.name)
    }
  })

  test(`[web-content-structure/R27-S3] The chevron is centred on the first line of the name (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await signIn(page, playwright, baseURL, lang)
    await mockTree(page, lang)
    for (const surface of surfaces) {
      // collapsed: the current lesson too, closed by its chevron
      const tree = await openTree(page, lang, surface)
      const toggle = tree.getByRole('button', {
        name: copy[lang].tree.toggleFor.replace(
          '{{title}}',
          titles[lang].current,
        ),
        exact: true,
      })
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-expanded', 'false')
      await expectChevronCentred(tree, lang, `${surface.name}, collapsed`)
      await toggle.click()
      await expandOthers(tree, lang)
      await expectChevronCentred(tree, lang, `${surface.name}, expanded`)
    }
  })

  test(`[web-content-structure/R27-S4] The current lesson's block has space above the name and below the last part (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await signIn(page, playwright, baseURL, lang)
    const names = titles[lang]
    // The app never shows the current lesson's parts as loading: the lessons and its parts
    // arrive together. The loading note is the element of the "no parts" note.
    const states = ['ok', 'failed', 'none'] as const
    for (const state of states) {
      for (const surface of surfaces) {
        const run = `${surface.name}, parts ${state}`
        await mockTree(page, lang, { parts: state })
        const tree = await openTree(page, lang, surface)
        const link = lessonLink(tree, names.current)
        const panel = link.locator('xpath=ancestor::li[1]/*[self::div and @id]')
        const shown = {
          ok: tree.getByRole('link', { name: names.parts[2], exact: true }),
          failed: panel.getByRole('button', { name: copy[lang].ui.tryAgain }),
          none: panel.getByText(copy[lang].tree.noParts),
        }[state]
        await expect(shown, run).toBeVisible()
        const space = await adjacent(page)
        const geo = await link.evaluate((anchor) => {
          const item = anchor.closest('li')!
          const list = item.querySelector(':scope > div[id]')!
          const last = list.querySelector('li:last-child a')
          return {
            top: item.getBoundingClientRect().top,
            bottom: item.getBoundingClientRect().bottom,
            row: item.querySelector('a')!.getBoundingClientRect().top,
            content: (last ?? list.lastElementChild!).getBoundingClientRect()
              .bottom,
            guide: list.getBoundingClientRect().bottom,
            guideWidth: parseFloat(
              getComputedStyle(list).borderInlineStartWidth,
            ),
          }
        })
        expect(geo.row - geo.top, run).toBeGreaterThanOrEqual(space - 1)
        expect(geo.bottom - geo.content, run).toBeGreaterThanOrEqual(space - 1)
        expect(geo.guideWidth, run).toBeGreaterThan(0)
        expect(Math.abs(geo.guide - geo.content), run).toBeLessThanOrEqual(1)
      }
    }
  })

  test(`[web-content-structure/R27-S5] A collapsed current lesson keeps the space (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await signIn(page, playwright, baseURL, lang)
    const names = titles[lang]
    for (const [current, lines] of [
      [names.current, 1],
      [names.wrapped.toUpperCase(), 2],
    ] as const) {
      await mockTree(page, lang, { current })
      for (const surface of surfaces) {
        const run = `${surface.name}, ${lines === 1 ? 'one line' : 'wrapped'}`
        const tree = await openTree(page, lang, surface)
        const toggle = tree.getByRole('button', {
          name: copy[lang].tree.toggleFor.replace('{{title}}', current),
          exact: true,
        })
        await toggle.click()
        await expect(toggle, run).toHaveAttribute('aria-expanded', 'false')
        const space = await adjacent(page)
        const geo = await geometry(lessonLink(tree, current))
        if (lines === 1) expect(geo.name.lines, run).toBe(1)
        else expect(geo.name.lines, run).toBeGreaterThan(1)
        const bottom = Math.max(geo.link.bottom, geo.count?.box.bottom ?? 0)
        expect(geo.link.top - geo.block.top, run).toBeGreaterThanOrEqual(
          space - 1,
        )
        expect(geo.block.bottom - bottom, run).toBeGreaterThanOrEqual(space - 1)
      }
    }
  })

  test(`[web-content-structure/R27-S6] A row without a count line is the name alone (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await signIn(page, playwright, baseURL, lang)
    await mockTree(page, lang, { counts: 'invalid' })
    const names = titles[lang]
    for (const surface of surfaces) {
      const tree = await openTree(page, lang, surface)
      await expect(lessonLink(tree, names.wrapped)).toBeVisible()
      await expectChevronCentred(tree, lang, surface.name, [
        names.short,
        names.wrapped,
      ])
      await expectSpaceAroundWrapped(page, tree, lang, surface.name)
      for (const title of [names.short, names.wrapped]) {
        const run = `${surface.name}, ${title}`
        const link = lessonLink(tree, title)
        const geo = await geometry(link)
        expect(geo.count, run).toBeNull()
        expect(
          Math.abs(geo.block.height - geo.link.height),
          run,
        ).toBeLessThanOrEqual(0.5)

        // the hover fill covers the name's row
        await link.hover()
        await expect
          .poll(() => background(link), { message: run })
          .toBe(await colour(page, '--color-surface-sunken'))

        // and so does the focus ring
        await focusByKeyboard(page, link)
        expect((await ring(link)).style, run).toBe('solid')
      }
    }
  })

  test(`[web-content-structure/R27-S7] Hover covers the name and the count as one row (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await signIn(page, playwright, baseURL, lang)
    await mockTree(page, lang)
    const names = titles[lang]
    for (const surface of surfaces) {
      const tree = await openTree(page, lang, surface)
      const link = lessonLink(tree, names.wrapped)
      await expect(link).toBeVisible()
      const chevron = tree.getByRole('button', {
        name: copy[lang].tree.toggleFor.replace('{{title}}', names.wrapped),
        exact: true,
      })
      const sunken = await colour(page, '--color-surface-sunken')
      const geo = await geometry(link)
      const points = {
        name: { x: geo.name.left + 10, y: geo.name.firstCentre },
        count: await countPoint(link),
      }
      for (const [over, point] of Object.entries(points)) {
        const run = `${surface.name}, over the ${over}`
        await page.mouse.move(0, 0)
        await expect.poll(() => background(link)).toBe(transparent)
        await page.mouse.move(point.x, point.y)
        await expect.poll(() => background(link), { message: run }).toBe(sunken)
        const fill = (await link.boundingBox())!
        expect(fill.y, run).toBeLessThanOrEqual(geo.name.top)
        expect(fill.y + fill.height, run).toBeGreaterThanOrEqual(
          geo.count!.box.bottom - 0.5,
        )
        const beside = (await chevron.boundingBox())!
        expect(fill.x, run).toBeGreaterThanOrEqual(
          beside.x + beside.width - 0.5,
        )
        expect(await background(chevron), run).toBe(transparent)
        // no second fill over a part of the row
        expect(
          await background(link.locator('xpath=ancestor::li[1]//p')),
          run,
        ).toBe(transparent)
      }

      await chevron.hover()
      await expect.poll(() => background(chevron)).toBe(sunken)
      await expect.poll(() => background(link)).toBe(transparent)
    }
  })

  test(`[web-content-structure/R27-S8] The focus ring surrounds the name and the count (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await signIn(page, playwright, baseURL, lang)
    await mockTree(page, lang)
    const names = titles[lang]
    for (const forced of ['none', 'active'] as const) {
      await page.emulateMedia({ forcedColors: forced })
      for (const surface of surfaces) {
        const run = `${surface.name}, forced colours ${forced}`
        const tree = await openTree(page, lang, surface)
        const link = lessonLink(tree, names.wrapped)
        await expect(link).toBeVisible()
        // the pointer is away, so a change of the picture is the ring alone
        await page.mouse.move(0, 0)
        const before = await link.screenshot()

        await focusByKeyboard(page, link)

        const drawn = await ring(link)
        expect(drawn.style, run).toBe('solid')
        expect(drawn.width, run).toBeGreaterThanOrEqual(2)
        expect(drawn.offset, run).toBe(-drawn.width)
        const geo = await geometry(link)
        const box = (await link.boundingBox())!
        expect(box.y, run).toBeLessThanOrEqual(geo.name.top)
        expect(box.y + box.height, run).toBeGreaterThanOrEqual(
          geo.count!.box.bottom - 0.5,
        )
        expect(await reaches(link, await countPoint(link)), run).toBe(true)
        // inside the tree, so nothing clips it
        const around = (await tree.boundingBox())!
        expect(box.x, run).toBeGreaterThanOrEqual(around.x)
        expect(box.x + box.width, run).toBeLessThanOrEqual(
          around.x + around.width,
        )
        expect(box.y, run).toBeGreaterThanOrEqual(around.y)
        expect(box.y + box.height, run).toBeLessThanOrEqual(
          around.y + around.height,
        )
        if (forced === 'none') {
          expect(drawn.colour, run).toBe(
            await colour(page, '--color-focus-ring'),
          )
        } else {
          expect(drawn.colour, run).not.toBe(transparent)
          expect((await link.screenshot()).equals(before), run).toBe(false)
        }
      }
    }
  })

  test(`[web-content-structure/R27-S9] A press on the count opens the lesson (${lang})`, async ({
    page,
    context,
    playwright,
    baseURL,
  }) => {
    await signIn(page, playwright, baseURL, lang)
    await mockTree(page, lang)
    const names = titles[lang]
    const bundle = copy[lang]
    for (const surface of surfaces) {
      const run = surface.name
      // when the teacher clicks the count line of another lesson
      let tree = await openTree(page, lang, surface)
      let link = lessonLink(tree, names.wrapped)
      await expect(link).toBeVisible()
      let point = await countPoint(link)
      await page.mouse.click(point.x, point.y)

      // then its page opens as from its name
      await expect(page, run).toHaveURL(/\/lessons\/l2$/)
      await expect(
        page.getByRole('heading', { level: 1, name: names.wrapped }),
        run,
      ).toBeFocused()
      await expect(
        page.getByRole('dialog', { name: bundle.tree.label }),
        run,
      ).toHaveCount(0)

      // with unsaved changes the click asks first
      await page.setViewportSize({ width: surface.width, height: 800 })
      await page.goto('/teacher/courses/c1/lessons/l1?item=i1')
      const text = page.getByRole('textbox', {
        name: bundle.items.theory.textLabel,
        exact: true,
      })
      await text.fill('Changed')
      tree = await showTree(page, lang, surface)
      link = lessonLink(tree, names.wrapped)
      point = await countPoint(link)
      await page.mouse.click(point.x, point.y)
      const discard = page.getByRole('dialog', {
        name: bundle.items.discard.title,
      })
      await expect(discard, run).toBeVisible()
      await expect(page, run).toHaveURL(/\/lessons\/l1\?item=i1$/)
      await discard
        .getByRole('button', { name: bundle.items.discard.cancel, exact: true })
        .click()
      await expect(discard, run).toHaveCount(0)

      // and a Cmd or Ctrl click opens a new tab and leaves the page as it is
      const opened = context.waitForEvent('page')
      await page.keyboard.down('ControlOrMeta')
      await page.mouse.click(point.x, point.y)
      await page.keyboard.up('ControlOrMeta')
      const tab = await opened
      await expect(tab, run).toHaveURL(/\/lessons\/l2$/)
      await tab.close()
      await expect(page, run).toHaveURL(/\/lessons\/l1\?item=i1$/)
      await expect(discard, run).toHaveCount(0)
      await expect(text, run).toHaveValue('Changed')
      await expect(link, run).toBeVisible()
    }
  })

  test(`[web-content-structure/R27-S10] The row is still one link with the same name (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await signIn(page, playwright, baseURL, lang)
    await mockTree(page, lang)
    const names = titles[lang]
    for (const surface of surfaces) {
      const run = surface.name
      const tree = await openTree(page, lang, surface)
      const link = lessonLink(tree, names.short)
      await expect(link).toBeVisible()
      const item = link.locator('xpath=ancestor::li[1]')
      const count = item.locator('p')
      const chevron = item.getByRole('button')

      await expect(item.getByRole('link'), run).toHaveCount(1)
      await expect(link, run).toHaveAccessibleName(names.short)
      await expect(link, run).toHaveAccessibleDescription('')
      // the count is plain text after the link, not part of it
      await expect(count, run).toHaveText(/12/)
      await expect(count, run).not.toHaveAttribute('tabindex')
      await expect(link, run).toHaveText(names.short)
      expect(
        await link.evaluate(
          (anchor) =>
            anchor.compareDocumentPosition(
              anchor.closest('li')!.querySelector('p')!,
            ) & Node.DOCUMENT_POSITION_FOLLOWING,
        ),
        run,
      ).toBeTruthy()

      // one tab stop for the link, after the chevron; the next stop is past the row
      await chevron.focus()
      await page.keyboard.press('Tab')
      await expect(link, run).toBeFocused()
      await page.keyboard.press('Tab')
      expect(
        await item.evaluate((element) =>
          element.contains(document.activeElement),
        ),
        run,
      ).toBe(false)
    }
  })
}

test.describe('a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true })

  for (const lang of languages) {
    async function expectCoarseChevron(page: Page, tree: Locator, run: string) {
      expect(
        await page.evaluate(() => matchMedia('(pointer: coarse)').matches),
      ).toBe(true)
      await expectChevronCentred(tree, lang, run)
    }

    test(`[web-content-structure/R27-S3] With a coarse pointer the chevron is centred on the first line of the name (${lang})`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      await signIn(page, playwright, baseURL, lang)
      await mockTree(page, lang)
      for (const surface of surfaces) {
        const tree = await openTree(page, lang, surface)
        await expect(lessonLink(tree, titles[lang].wrapped)).toBeVisible()
        await expectCoarseChevron(page, tree, `${surface.name}, others closed`)
        await expandOthers(tree, lang)
        await expectCoarseChevron(page, tree, `${surface.name}, expanded`)
      }
    })

    test(`[web-content-structure/R27-S11] A touch screen keeps the geometry (${lang})`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      await signIn(page, playwright, baseURL, lang)
      await mockTree(page, lang)
      const names = titles[lang]
      for (const surface of surfaces) {
        const tree = await openTree(page, lang, surface)
        const link = lessonLink(tree, names.wrapped)
        await expect(link).toBeVisible()
        await expectCoarseChevron(page, tree, surface.name)
        await expectEqualDistance(tree, lang, surface.name)
        await expectSpaceAroundWrapped(page, tree, lang, surface.name)

        const point = await countPoint(link)
        await page.touchscreen.tap(point.x, point.y)

        await expect(page, surface.name).toHaveURL(/\/lessons\/l2$/)
      }
    })
  }
})
