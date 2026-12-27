import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test'
import { createTeacherAndLoginInUi } from './accounts'
import { settingsStops } from './itemSettingsStops'
import { holdAnswers } from './hold'
import { postItems, realLesson } from './itemSetup'
import { settle } from './layout'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }

// The item rows of the lesson page (answers mocked: the look and the keyboard are browser
// behaviour). The hover, press and focus rows need 64rem and a pointer, so they run on the
// desktop project only.

const paragraph =
  'Йогурт и ёмкость: Съешьте ещё этих мягких французских булок и выпейте чаю'
const longWord = 'ы'.repeat(200)

const item = (id: string, text: string, position: number) => ({
  id,
  type: 'theory',
  title: null,
  payload: { text },
  position,
  version: 1,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
})

async function mockLesson(page: Page, itemsOfP1: unknown[]) {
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
    route.fulfill({ json: [{ id: 'l1', title: 'Greetings', position: 1 }] }),
  )
  await page.route('**/api/teacher/courses/c1/lessons/l1/parts', (route) =>
    route.fulfill({
      json: [
        { id: 'p1', title: 'Vocabulary', position: 1 },
        { id: 'p2', title: 'Dialogues', position: 2 },
      ],
    }),
  )
  await page.route(
    '**/api/teacher/courses/c1/lessons/l1/parts/p1/items',
    (route) => route.fulfill({ json: itemsOfP1 }),
  )
  await page.route(
    '**/api/teacher/courses/c1/lessons/l1/parts/p2/items',
    (route) => route.fulfill({ json: [] }),
  )
}

async function openLesson(page: Page, itemsOfP1: unknown[], query = '') {
  await mockLesson(page, itemsOfP1)
  await page.goto(`/teacher/courses/c1/lessons/l1${query}`)
  await expect(
    page.getByRole('list', { name: 'Items in “Vocabulary”' }),
  ).toBeVisible()
}

const rowsOf = (page: Page) =>
  page.getByRole('list', { name: 'Items in “Vocabulary”' }).getByRole('button')

// A colour token as the browser computes it (a hex token reads back as rgb()).
function tokenColour(page: Page, name: string) {
  return page.evaluate((token) => {
    const probe = document.createElement('span')
    probe.style.color = `var(${token})`
    document.body.append(probe)
    const colour = getComputedStyle(probe).color
    probe.remove()
    return colour
  }, name)
}

function tabKey(browserName: string) {
  return browserName === 'webkit' && process.platform === 'darwin'
    ? 'Alt+Tab'
    : 'Tab'
}

async function tabTo(page: Page, key: string, control: Locator) {
  for (let step = 0; step < 60; step++) {
    await page.keyboard.press(key)
    if (await control.evaluate((el) => el === document.activeElement)) break
  }
  await expect(control).toBeFocused()
}

// Not "End": on macOS it scrolls a scrollable page and leaves the caret where it is.
async function caretToEnd(field: Locator) {
  await field.focus()
  await field.evaluate((el: HTMLInputElement | HTMLTextAreaElement) =>
    el.setSelectionRange(el.value.length, el.value.length),
  )
}

test.beforeEach(async ({ page, playwright, baseURL }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium')
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await page.setViewportSize({ width: 1280, height: 800 })
})

test('[web-content-items/R1-S3] A long first line wraps over many lines and a long word stays in the row, at 360 and 1280', async ({
  page,
}) => {
  await openLesson(page, [
    item('i1', `\n\n${paragraph}\nSecond line`, 1),
    item('i2', longWord, 2),
  ])
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 })
    await settle(page)
    const rows = rowsOf(page)
    await expect(rows).toHaveCount(2)
    // the paragraph shows only its first non-blank line, the word whole
    await expect(rows.nth(0)).not.toContainText('Second line')
    await expect(rows.nth(1)).toContainText(longWord)
    // nothing is cut: the text fits its box, and the page has no horizontal scroll
    for (const index of [0, 1]) {
      const text = rows.nth(index).locator('span').nth(2)
      const cut = await text.evaluate((el) => el.scrollWidth - el.clientWidth)
      expect(cut, `row ${index} at ${width}`).toBeLessThanOrEqual(0)
      expect(
        await text.evaluate((el) => getComputedStyle(el).textOverflow),
      ).toBe('clip')
    }
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0)
    // the long word wraps over several lines (a row far taller than one line); the icon
    // and the type name sit on the first line of the text. One read, one layout.
    const { wordHeight, typeTop, textTop } = await rows.evaluateAll((nodes) => {
      const spans = nodes[0].querySelectorAll('span')
      return {
        wordHeight: nodes[1].getBoundingClientRect().height,
        typeTop: spans[1].getBoundingClientRect().y,
        textTop: spans[2].getBoundingClientRect().y,
      }
    })
    expect(wordHeight).toBeGreaterThan(80)
    expect(Math.abs(typeTop - textTop)).toBeLessThanOrEqual(2)
  }
})

test('[web-content-items/R1-S8] A row in its default state: surface fill, divider edge, equal gaps, aligned type names', async ({
  page,
}) => {
  await openLesson(page, [
    item('i1', 'A', 1),
    item('i2', 'B\nsecond', 2),
    item('i3', 'C', 3),
  ])
  const rows = rowsOf(page)
  const surface = await tokenColour(page, '--color-surface')
  for (let index = 0; index < 3; index++) {
    await expect(rows.nth(index)).toHaveCSS('background-color', surface)
    await expect(rows.nth(index)).toHaveCSS('border-top-width', '1px')
    await expect(rows.nth(index)).toHaveCSS(
      'border-top-color',
      await tokenColour(page, '--color-divider'),
    )
    await expect(rows.nth(index)).not.toHaveAttribute('aria-current', /.*/)
  }
  // the rows are the same distance apart (8px) and the type names share one column
  const boxes = await Promise.all(
    [0, 1, 2].map((i) => rows.nth(i).boundingBox()),
  )
  expect(boxes[1]!.y - (boxes[0]!.y + boxes[0]!.height)).toBeCloseTo(8, 0)
  expect(boxes[2]!.y - (boxes[1]!.y + boxes[1]!.height)).toBeCloseTo(8, 0)
  const names = await Promise.all(
    [0, 1, 2].map((i) => rows.nth(i).locator('span').nth(1).boundingBox()),
  )
  expect(new Set(names.map((box) => Math.round(box!.x))).size).toBe(1)
})

test('[web-content-items/R1-S9] A row under the pointer turns sunken, a selected row does not change', async ({
  page,
}) => {
  await openLesson(page, [item('i1', 'A', 1), item('i2', 'B', 2)], '?item=i2')
  const rows = rowsOf(page)
  await rows.nth(0).hover()
  await expect(rows.nth(0)).toHaveCSS(
    'background-color',
    await tokenColour(page, '--color-surface-sunken'),
  )
  // the selected row keeps its fill under the pointer
  await rows.nth(1).hover()
  await expect(rows.nth(1)).toHaveCSS(
    'background-color',
    await tokenColour(page, '--color-accent-subtle'),
  )
  await expect(rows.nth(0)).toHaveCSS(
    'background-color',
    await tokenColour(page, '--color-surface'),
  )
})

test('[web-content-items/R1-S10] A row being pressed shows the pressed fill and returns to hover on release', async ({
  page,
}) => {
  await openLesson(page, [item('i1', 'A', 1)])
  const row = rowsOf(page).first()
  await row.hover()
  await page.mouse.down()
  await expect(row).toHaveCSS(
    'background-color',
    await tokenColour(page, '--color-neutral-background'),
  )
  // a release on the row would choose it (R1-S15): it is released outside, then hovered again
  await page.mouse.move(0, 0)
  await page.mouse.up()
  await row.hover()
  await expect(row).toHaveCSS(
    'background-color',
    await tokenColour(page, '--color-surface-sunken'),
  )
})

test('[web-content-items/R1-S11] The selected row alone has the accent fill, the bar and the accent icon', async ({
  page,
}) => {
  await openLesson(page, [item('i1', 'A', 1), item('i2', 'B', 2)], '?item=i2')
  const rows = rowsOf(page)
  const selected = rows.nth(1)
  await expect(selected).toHaveAttribute('aria-current', 'true')
  await expect(rows.nth(0)).not.toHaveAttribute('aria-current', /.*/)
  await expect(selected).toHaveCSS(
    'background-color',
    await tokenColour(page, '--color-accent-subtle'),
  )
  const accent = await tokenColour(page, '--color-accent')
  const bar = await selected.evaluate((el) => {
    const style = getComputedStyle(el, '::before')
    return { width: style.width, colour: style.backgroundColor }
  })
  expect(bar).toEqual({ width: '3px', colour: accent })
  await expect(selected.locator('span').first()).toHaveCSS('color', accent)
  // the other row has none of these
  const other = await rows.nth(0).evaluate((el) => ({
    content: getComputedStyle(el, '::before').content,
    icon: getComputedStyle(el.querySelector('span')!).color,
  }))
  expect(other.content).toBe('none')
  expect(other.icon).not.toBe(accent)
})

test('[web-content-items/R1-S12] A focused row shows the outer ring and the rows are 8px apart', async ({
  page,
  browserName,
}) => {
  await openLesson(page, [item('i1', 'A', 1), item('i2', 'B', 2)])
  const rows = rowsOf(page)
  await tabTo(page, tabKey(browserName), rows.first())
  await expect(rows.first()).toHaveCSS('outline-style', 'solid')
  await expect(rows.first()).toHaveCSS('outline-width', '2px')
  await expect(rows.first()).toHaveCSS('outline-offset', '2px')
  await expect(rows.first()).toHaveCSS(
    'outline-color',
    await tokenColour(page, '--color-focus-ring'),
  )
  // the ring reaches 4px out, and the neighbour is 8px away: it clears it by 4px
  const first = (await rows.first().boundingBox())!
  const second = (await rows.nth(1).boundingBox())!
  expect(second.y - (first.y + first.height)).toBeCloseTo(8, 0)
})

test('[web-content-items/R1-S13] A focused selected row keeps the ring outside the bar and the fill', async ({
  page,
  browserName,
}) => {
  await openLesson(page, [item('i1', 'A', 1), item('i2', 'B', 2)], '?item=i2')
  const selected = rowsOf(page).nth(1)
  await tabTo(page, tabKey(browserName), selected)
  await expect(selected).toHaveCSS('outline-style', 'solid')
  await expect(selected).toHaveCSS('outline-offset', '2px')
  await expect(selected).toHaveCSS(
    'background-color',
    await tokenColour(page, '--color-accent-subtle'),
  )
  // the 3px bar is inside the row's own edge, the ring outside it
  const bar = await selected.evaluate((el) => {
    const style = getComputedStyle(el, '::before')
    return { width: style.width, left: style.left, position: style.position }
  })
  expect(bar).toEqual({ width: '3px', left: '0px', position: 'absolute' })
})

test('[web-content-items/R1-S35] A selected row pressed keeps its fill and a hovered focused row shows the ring', async ({
  page,
  browserName,
}) => {
  await openLesson(page, [item('i1', 'A', 1), item('i2', 'B', 2)], '?item=i2')
  const rows = rowsOf(page)
  // first run: the selected row held down keeps the fill and the bar
  await rows.nth(1).hover()
  await page.mouse.down()
  await expect(rows.nth(1)).toHaveCSS(
    'background-color',
    await tokenColour(page, '--color-accent-subtle'),
  )
  expect(
    await rows.nth(1).evaluate((el) => getComputedStyle(el, '::before').width),
  ).toBe('3px')
  await page.mouse.up()
  // second run: the second row focused by keyboard, the pointer over it
  await page.mouse.move(0, 0)
  await tabTo(page, tabKey(browserName), rows.nth(0))
  await rows.nth(0).hover()
  await expect(rows.nth(0)).toHaveCSS(
    'background-color',
    await tokenColour(page, '--color-surface-sunken'),
  )
  await expect(rows.nth(0)).toHaveCSS('outline-style', 'solid')
  await expect(rows.nth(0)).toHaveCSS('outline-width', '2px')
})

for (const how of ['click', 'Enter', 'Space'] as const) {
  test(`[web-content-items/R1-S15] Choosing a row with ${how} replaces the entry and focus stays on the row`, async ({
    page,
  }) => {
    await openLesson(page, [item('i1', 'A', 1), item('i2', 'B', 2)])
    const rows = rowsOf(page)
    const length = await page.evaluate(() => history.length)
    if (how === 'click') {
      await rows.nth(1).click()
    } else {
      await rows.nth(1).focus()
      await page.keyboard.press(how === 'Enter' ? 'Enter' : ' ')
    }
    // the address gets the id by replacing the entry, the row is selected and has focus
    await expect(page).toHaveURL(/\/lessons\/l1\?item=i2$/)
    expect(await page.evaluate(() => history.length)).toBe(length)
    await expect(rows.nth(1)).toHaveAttribute('aria-current', 'true')
    await expect(rows.nth(1)).toBeFocused()
    if (how === 'click') {
      // programmatic focus after a pointer press shows no ring
      expect(
        await rows.nth(1).evaluate((el) => el.matches(':focus-visible')),
      ).toBe(false)
    }
  })
}

test('[web-content-items/R1-S17] An unknown id is dropped by replacing the entry and nothing is selected', async ({
  page,
}) => {
  await mockLesson(page, [item('i1', 'A', 1)])
  await page.goto('/teacher/courses/c1/lessons/l1')
  await expect(rowsOf(page)).toHaveCount(1)
  const length = await page.evaluate(() => history.length)
  await page.goto('/teacher/courses/c1/lessons/l1?item=nope')
  await expect(page).toHaveURL(/\/lessons\/l1$/)
  await expect(rowsOf(page)).toHaveCount(1)
  await expect(rowsOf(page).first()).not.toHaveAttribute('aria-current', 'true')
  // the goto added one entry and the drop replaced it
  expect(await page.evaluate(() => history.length)).toBe(length + 1)
})

// The reveal rule of the part heads (R9-S16 to R9-S29, R9-S34 to R9-S36): which parts show
// their action lines is browser behaviour (`:focus-visible`, a mouse down, the tab order).

type MockPart = { id: string; title: string; items: number }

// Parts with `items` theory items each (answers mocked); a move answers with the new order.
async function openParts(
  page: Page,
  parts: MockPart[],
  size = 1280,
  query = '',
  lang: 'en' | 'ru' = 'en',
) {
  const copy = lang === 'ru' ? ru : en
  await page.evaluate(
    (code) => localStorage.setItem('teachdash.lang', code),
    lang,
  )
  const order = parts.map((part) => ({ ...part }))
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
    route.fulfill({ json: [{ id: 'l1', title: 'Greetings', position: 1 }] }),
  )
  await page.route(/\/lessons\/l1\/parts$/, (route) =>
    route.fulfill({
      json: order.map((part, index) => ({
        id: part.id,
        title: part.title,
        position: index + 1,
      })),
    }),
  )
  await page.route(/\/lessons\/l1\/parts\/[^/]+\/position$/, async (route) => {
    const id = route.request().url().split('/').slice(-2)[0]
    const body = route.request().postDataJSON() as { position: number }
    const index = order.findIndex((part) => part.id === id)
    const [moved] = order.splice(index, 1)
    order.splice(body.position - 1, 0, moved)
    await route.fulfill({
      json: { id, title: moved.title, position: body.position },
    })
  })
  await page.route(/\/lessons\/l1\/parts\/[^/]+$/, async (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    const id = route.request().url().split('/').pop()!
    const body = route.request().postDataJSON() as { title: string }
    const part = order.find((entry) => entry.id === id)!
    part.title = body.title
    await route.fulfill({ json: { id, title: body.title, position: 1 } })
  })
  await page.route(/\/lessons\/l1\/parts\/[^/]+\/items$/, (route) => {
    const id = route.request().url().split('/').slice(-2)[0]
    const part = order.find((entry) => entry.id === id)!
    return route.fulfill({
      json: Array.from({ length: part.items }, (_, index) =>
        item(
          `${id}-i${index + 1}`,
          `Text of ${part.title} ${index + 1}`,
          index + 1,
        ),
      ),
    })
  })
  await page.setViewportSize({ width: size, height: 800 })
  await page.goto(`/teacher/courses/c1/lessons/l1${query}`)
  await expect(page.getByRole('button', { name: copy.parts.add })).toBeVisible()
  await expect(page.getByText(copy.ui.loading)).toHaveCount(0)
  // Chrome's scroll anchoring would hold a row when lines above it go; Safari has none. Off
  // on the scrolling element (the CSP forbids a style tag), the tests below prove the page's
  // own compensation (`useRevealedParts`).
  await page.evaluate(() =>
    document.documentElement.style.setProperty('overflow-anchor', 'none'),
  )
}

const three: MockPart[] = [
  { id: 'p1', title: 'Vocabulary', items: 2 },
  { id: 'p2', title: 'Dialogues', items: 2 },
  { id: 'p3', title: 'Quiz', items: 2 },
]

const headButton = (page: Page, word: string, part: string) =>
  page.getByRole('button', { name: `${word}: ${part}`, exact: true })

// The parts whose "Delete" is rendered, in order.
async function shownHeads(page: Page, titles: string[]) {
  const shown: string[] = []
  for (const title of titles) {
    if ((await headButton(page, 'Delete', title).count()) > 0) shown.push(title)
  }
  return shown
}

const firstRowOf = (page: Page, part: string) =>
  page
    .getByRole('list', { name: `Items in “${part}”` })
    .getByRole('button')
    .first()

// Where the window is scrolled to, and the place of every part name, action line (hidden
// ones too), button of a part and "Add part", in the order of the document.
function outlineState(page: Page) {
  return page.evaluate(
    (addPart) => {
      const places = [...document.querySelectorAll('button, h2')].flatMap(
        (element) => {
          const inPart = element.closest('[data-part-id]') !== null
          if (!inPart && !addPart.includes(element.textContent!)) return []
          const box = element.getBoundingClientRect()
          return [
            {
              name:
                element.getAttribute('aria-label') ??
                element.textContent!.slice(0, 40),
              top: box.top,
              height: box.height,
            },
          ]
        },
      )
      return { scroll: window.scrollY, places }
    },
    [en.parts.add, ru.parts.add],
  )
}

// Nothing of the outline moved (within 1 CSS px) and the window did not scroll. `count`
// limits the check to the elements above a change of the content itself.
async function expectUnmoved(
  page: Page,
  before: Awaited<ReturnType<typeof outlineState>>,
  label: string,
  count = before.places.length,
) {
  const after = await outlineState(page)
  expect(after.scroll, `${label}: scroll`).toBe(before.scroll)
  expect(count, label).toBeGreaterThan(5)
  for (let index = 0; index < count; index++) {
    const was = before.places[index]
    const is = after.places[index]
    expect(is.name, label).toBe(was.name)
    expect(
      Math.abs(is.top - was.top),
      `${label}: top of ${was.name}`,
    ).toBeLessThanOrEqual(1)
    expect(
      Math.abs(is.height - was.height),
      `${label}: height of ${was.name}`,
    ).toBeLessThanOrEqual(1)
  }
  if (count === before.places.length) {
    expect(after.places.length, label).toBe(count)
  }
}

test('[web-content-structure/R9-S16] A revealed head shows the name line with the count and Delete, and the second line below it', async ({
  page,
}) => {
  // given "Dialogues" with a selected item at 1280
  await openParts(page, three)
  await page.goto('/teacher/courses/c1/lessons/l1?item=p2-i2')
  await expect(headButton(page, 'Delete', 'Dialogues')).toBeVisible()

  // then the name line holds the h2, the count and "Delete" at the right on one baseline
  const heading = (await page
    .getByRole('heading', { level: 2, name: 'Dialogues' })
    .boundingBox())!
  const del = (await headButton(page, 'Delete', 'Dialogues').boundingBox())!
  const rename = (await headButton(page, 'Rename', 'Dialogues').boundingBox())!
  const up = (await headButton(page, 'Up', 'Dialogues').boundingBox())!
  const down = (await headButton(page, 'Down', 'Dialogues').boundingBox())!
  expect(del.x).toBeGreaterThan(heading.x + heading.width)
  expect(
    Math.abs(del.y + del.height / 2 - (heading.y + heading.height / 2)),
  ).toBeLessThan(12)
  // and the second line sits below the first with Rename, Up and Down in a row, apart
  expect(rename.y).toBeGreaterThanOrEqual(del.y + del.height)
  expect(up.y).toBe(rename.y)
  expect(down.y).toBe(rename.y)
  expect(up.x).toBeGreaterThan(rename.x + rename.width)
  expect(down.x).toBeGreaterThan(up.x + up.width)
  // and "Hide from students" ends the second line, wrapping under it where it does not fit
  const hide = (await headButton(
    page,
    'Hide from students',
    'Dialogues',
  ).boundingBox())!
  expect(hide.y).toBeGreaterThanOrEqual(rename.y)
  // and the tab order of the head is Delete, Rename, Up, Down, Hide from students
  await headButton(page, 'Delete', 'Dialogues').focus()
  for (const word of ['Rename', 'Up', 'Down', 'Hide from students']) {
    await page.keyboard.press('Tab')
    await expect(headButton(page, word, 'Dialogues')).toBeFocused()
  }
})

test('[web-content-structure/R9-S17] A head that is not revealed keeps the space of its hidden buttons, which cannot be reached or pressed', async ({
  page,
  browserName,
}) => {
  // given three parts with items, nothing selected, focused or acted on, at 1280
  await openParts(page, three)
  const titles = ['Vocabulary', 'Dialogues', 'Quiz']
  const words = ['Delete', 'Rename', 'Up', 'Down', 'Hide from students']

  // then no head has a button in the accessibility tree
  expect(await shownHeads(page, titles)).toEqual([])
  for (const word of ['Up', 'Down', 'Hide from students']) {
    await expect(
      page.getByRole('button', { name: new RegExp(`^${word}: `) }),
    ).toHaveCount(0)
  }
  // (the one "Rename: " button is the outline head's, for the lesson "Greetings")
  const renames = page.getByRole('button', { name: /^Rename: / })
  await expect(renames).toHaveCount(1)
  await expect(renames).toHaveAccessibleName('Rename: Greetings')
  const hidden = await outlineState(page)

  // and when the head shows its actions (by the selection) it is as tall as before and its
  // rows are where they were
  await firstRowOf(page, 'Dialogues').click()
  await expect.poll(() => shownHeads(page, titles)).toEqual(['Dialogues'])
  await expectUnmoved(page, hidden, 'revealed')
  const centres: { x: number; y: number }[] = []
  for (const word of words) {
    await expect(headButton(page, word, 'Dialogues')).toBeVisible()
    const box = (await headButton(page, word, 'Dialogues').boundingBox())!
    centres.push({ x: box.x + box.width / 2, y: box.y + box.height / 2 })
  }

  // and a press where one of the hidden buttons is opens nothing and sends no request
  await openParts(page, three)
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  for (const [index, point] of centres.entries()) {
    await page.mouse.click(point.x, point.y)
    await expect(page.getByRole('dialog'), words[index]).toHaveCount(0)
    expect(await shownHeads(page, titles), words[index]).toEqual([])
  }
  await page.waitForTimeout(200)
  expect(requests).toEqual([])
  await expect(page).not.toHaveURL(/item=/)

  // and none of them is in the tab order: Tab from "Add item" of the first part goes to the
  // first row of the second
  await tabTo(
    page,
    tabKey(browserName),
    page.getByRole('button', { name: 'Add item' }).first(),
  )
  await page.keyboard.press(tabKey(browserName))
  await expect(firstRowOf(page, 'Dialogues')).toBeFocused()
})

test('[web-content-structure/R9-S18] An empty part always shows its actions', async ({
  page,
}) => {
  // given an empty part among parts with items, one item selected elsewhere
  await openParts(page, [
    { id: 'p1', title: 'Vocabulary', items: 2 },
    { id: 'p2', title: 'Dialogues', items: 0 },
    { id: 'p3', title: 'Quiz', items: 2 },
  ])
  await firstRowOf(page, 'Quiz').click()

  // then the empty part and the selected part show their actions, the third does not
  await expect
    .poll(() => shownHeads(page, ['Vocabulary', 'Dialogues', 'Quiz']))
    .toEqual(['Dialogues', 'Quiz'])
  // the tree's count line may hold the same words: only the head of the empty part counts
  const head = page
    .getByRole('heading', { level: 2, name: 'Dialogues' })
    .locator('..')
  await expect(head.getByText('0 items')).toBeVisible()
})

test.describe('a touch screen', () => {
  test.use({ hasTouch: true })

  for (const lang of ['en', 'ru'] as const) {
    test(`[web-content-structure/R9-S21] On a 360 px phone every head shows its actions, reached by Tab and by a tap, and never moves (${lang})`, async ({
      page,
      browserName,
    }) => {
      // given three parts, none selected, in `ru` with a 200-letter Cyrillic title
      const long = lang === 'ru' ? 'ы'.repeat(200) : 'Vocabulary'
      const parts: MockPart[] = [
        { id: 'p1', title: long, items: 2 },
        { id: 'p2', title: 'Dialogues', items: 2 },
        { id: 'p3', title: 'Quiz', items: 2 },
      ]
      const titles = parts.map((part) => part.title)
      const copy = lang === 'ru' ? ru : en
      const button = (action: string, title: string) =>
        page.getByRole('button', {
          name: action.replace('{{title}}', title),
          exact: true,
        })
      const actions = [
        copy.parts.delete.actionFor,
        copy.parts.rename.actionFor,
        copy.parts.move.upFor,
        copy.parts.move.downFor,
        copy.parts.visibility.hideFor,
      ]
      await openParts(page, parts, 360, '', lang)

      // then every head shows its five buttons and the page does not scroll sideways
      for (const title of titles) {
        for (const action of actions) {
          await expect(button(action, title)).toBeVisible()
        }
      }
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0)
      // and "Delete" stays at the right of the first line, inside the viewport
      const del = (await button(actions[0], 'Dialogues').boundingBox())!
      expect(del.x + del.width).toBeLessThanOrEqual(360)

      // and Tab reaches every enabled button of every head; no head moves with the focus
      // (the places are read at scroll 0, as Tab scrolls the window)
      const before = await outlineState(page)
      const enabled: string[] = []
      for (const [index, title] of titles.entries()) {
        for (const [order, action] of actions.entries()) {
          if (order === 2 && index === 0) continue
          if (order === 3 && index === titles.length - 1) continue
          enabled.push(action.replace('{{title}}', title))
        }
      }
      const reached = new Set<string>()
      for (let step = 0; step < 60; step++) {
        await page.keyboard.press(tabKey(browserName))
        reached.add(
          await page.evaluate(
            () => document.activeElement?.getAttribute('aria-label') ?? '',
          ),
        )
      }
      expect(enabled.filter((name) => !reached.has(name))).toEqual([])
      await page.evaluate(() => window.scrollTo(0, 0))
      await expectUnmoved(page, before, 'Tab')

      // and each activates on a tap, and the heads keep their places after the action
      for (const title of titles) {
        for (const action of actions.slice(0, 2)) {
          await button(action, title).tap()
          await expect(page.getByRole('dialog')).toBeVisible()
          await page.keyboard.press('Escape')
          await expect(page.getByRole('dialog')).toHaveCount(0)
        }
      }
      await page.evaluate(() => window.scrollTo(0, 0))
      await expectUnmoved(page, before, 'tap')
      for (const [index, title] of titles.entries()) {
        for (const [order, action] of actions.entries()) {
          if (order < 2 || (order === 2 && index === 0)) continue
          if (order === 3 && index === titles.length - 1) continue
          await openParts(page, parts, 360, '', lang)
          if (order === 4) {
            // "Hide from students" sends its PUT
            await page.route(/\/parts\/[^/]+\/hidden$/, (route) =>
              route.fulfill({
                json: {
                  id: parts[index].id,
                  title,
                  position: index + 1,
                  hidden: true,
                },
              }),
            )
            const sent = page.waitForRequest(/\/parts\/[^/]+\/hidden$/)
            await button(action, title).tap()
            expect((await sent).method()).toBe('PUT')
            continue
          }
          const moved = page.waitForRequest(/\/parts\/[^/]+\/position$/)
          await button(action, title).tap()
          await moved
        }
      }
    })
  }

  for (const width of [1280, 1024]) {
    test(`[web-content-structure/R9-S50] Part actions are reachable by touch at ${width}`, async ({
      page,
    }) => {
      // given three parts with items, the heads hidden, on a touch screen
      await openParts(page, three, width)
      const titles = ['Vocabulary', 'Dialogues', 'Quiz']
      expect(await shownHeads(page, titles)).toEqual([])

      // when a row of the second part is tapped
      await firstRowOf(page, 'Dialogues').tap()

      // then that head shows its actions, and each tap on one opens the part's dialog
      await expect.poll(() => shownHeads(page, titles)).toEqual(['Dialogues'])
      await headButton(page, 'Rename', 'Dialogues').tap()
      const dialog = page.getByRole('dialog')
      await expect(dialog.getByLabel(en.parts.create.titleLabel)).toHaveValue(
        'Dialogues',
      )
      await dialog.getByRole('button', { name: en.parts.create.cancel }).tap()
      await expect(dialog).toHaveCount(0)
      await headButton(page, 'Delete', 'Dialogues').tap()
      await expect(dialog).toBeVisible()
      await expect(
        dialog.getByRole('button', { name: en.parts.delete.cancel }),
      ).toBeVisible()
    })
  }
})

test('[web-content-structure/R9-S50] Part actions are reachable by keyboard from 64rem', async ({
  page,
  browserName,
}) => {
  // given three parts with items, the heads hidden
  await openParts(page, three, 1024)
  const shiftTab =
    browserName === 'webkit' && process.platform === 'darwin'
      ? 'Alt+Shift+Tab'
      : 'Shift+Tab'

  // when Tab enters the first row of the third part and Shift+Tab goes up
  await tabTo(page, tabKey(browserName), firstRowOf(page, 'Quiz'))

  // then "Hide from students", "Up" and "Rename" are reached in turn ("Down" of the last
  // part is disabled)
  await expect(headButton(page, 'Down', 'Quiz')).toBeDisabled()
  for (const word of ['Hide from students', 'Up', 'Rename']) {
    await page.keyboard.press(shiftTab)
    await expect(headButton(page, word, 'Quiz')).toBeFocused()
  }

  // and Enter opens the rename dialog, and focus returns to "Rename" when it closes
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(headButton(page, 'Rename', 'Quiz')).toBeFocused()
})

test('[web-content-structure/R9-S22] A click on a row shows its part, the next click moves the head', async ({
  page,
}) => {
  await openParts(page, three)
  const titles = ['Vocabulary', 'Dialogues', 'Quiz']
  expect(await shownHeads(page, titles)).toEqual([])

  // when a row of the second part is clicked, and then one of the third
  await firstRowOf(page, 'Dialogues').click()
  await expect(page).toHaveURL(/item=p2-i1$/)
  await expect.poll(() => shownHeads(page, titles)).toEqual(['Dialogues'])
  await firstRowOf(page, 'Quiz').click()
  await expect(page).toHaveURL(/item=p3-i1$/)

  // then the head of the third is shown and the second is hidden again
  await expect.poll(() => shownHeads(page, titles)).toEqual(['Quiz'])
})

test('[web-content-structure/R9-S23] Keyboard focus in a part shows its actions and Shift+Tab reaches them', async ({
  page,
  browserName,
}) => {
  await openParts(page, three)
  const tab = tabKey(browserName)
  const shiftTab =
    browserName === 'webkit' && process.platform === 'darwin'
      ? 'Alt+Shift+Tab'
      : 'Shift+Tab'
  const titles = ['Vocabulary', 'Dialogues', 'Quiz']

  // when focus enters the first row of the second part by Tab
  await tabTo(page, tab, firstRowOf(page, 'Dialogues'))

  // then its head shows both lines (the first part's head, entered earlier, is hidden)
  expect(await shownHeads(page, titles)).toEqual(['Dialogues'])
  // and Shift+Tab reaches Hide from students, Down, Up, Rename and Delete in turn; the
  // heading is no tab stop
  for (const word of ['Hide from students', 'Down', 'Up', 'Rename', 'Delete']) {
    await page.keyboard.press(shiftTab)
    await expect(headButton(page, word, 'Dialogues')).toBeFocused()
  }

  // and when focus leaves the part the head is hidden again
  await page.keyboard.press(shiftTab)
  await expect(
    page.getByRole('button', { name: 'Add item' }).first(),
  ).toBeFocused()
  expect(await shownHeads(page, titles)).toEqual(['Vocabulary'])
  await page.keyboard.press(shiftTab)
  await page.keyboard.press(shiftTab)
  expect(await shownHeads(page, titles)).toEqual(['Vocabulary'])
})

test('[web-content-structure/R9-S26] A renamed part stays shown after focus moves away', async ({
  page,
  browserName,
}) => {
  // given a head shown by keyboard focus, on "Rename"
  await openParts(page, three)
  await revealByKeyboard(page, browserName, 'Rename')

  // when the part is renamed through the dialog
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(en.parts.create.titleLabel).fill('Talks')
  await dialog.getByRole('button', { name: en.parts.rename.submit }).click()
  await expect(dialog).toHaveCount(0)

  // then focus is on the renamed part's "Rename"
  await expect(headButton(page, 'Rename', 'Talks')).toBeFocused()

  // and when focus moves away the head stays shown as the part of the last action
  await page.getByRole('button', { name: en.parts.add }).focus()
  expect(await shownHeads(page, ['Vocabulary', 'Talks', 'Quiz'])).toEqual([
    'Talks',
  ])
})

test('[web-content-structure/R9-S27] An item added to another part moves the head and nothing above the new item', async ({
  page,
  browserName,
}) => {
  // given the first part shown as the part of the last action, nothing selected or focused
  await openParts(page, three)
  await page.route(/\/lessons\/l1\/parts\/p2\/items$/, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    await route.fulfill({
      status: 201,
      json: item('p2-new', 'New text', 3),
    })
  })
  await actInPart(page, 'Vocabulary', tabKey(browserName))
  await page.getByRole('button', { name: en.parts.add }).focus()
  const titles = ['Vocabulary', 'Dialogues', 'Quiz']
  expect(await shownHeads(page, titles)).toEqual(['Vocabulary'])
  await page.getByRole('button', { name: 'Add item' }).nth(1).click()
  const before = await outlineState(page)

  // when the teacher adds an item to the second part
  await page
    .getByRole('list', { name: en.items.picker.label })
    .getByRole('button', { name: /^Theory/ })
    .click()

  // then the second head is shown and the first is hidden again
  await expect(page).toHaveURL(/item=p2-new$/)
  await expect.poll(() => shownHeads(page, titles)).toEqual(['Dialogues'])
  // and every head, row and "Add item" above the new item stays, with no scroll
  const addItem = before.places
    .map((place) => place.name)
    .indexOf(
      'Add item',
      before.places.findIndex((place) =>
        place.name.startsWith('Delete: Dialogues'),
      ),
    )
  await expectUnmoved(page, before, 'added', addItem)
})

test('[web-content-structure/R9-S28] A mouse down on a row, on a name heading or on blank space adds no action line', async ({
  page,
  browserName,
}) => {
  await openParts(page, three)
  // 1000 px tall: the third part's name, pressed below, is under the outline head's three
  // rows and under part heads whose second line may wrap
  await page.setViewportSize({ width: 1280, height: 1000 })
  const titles = ['Vocabulary', 'Dialogues', 'Quiz']

  // when the mouse is pressed on a row of the second part and held
  const row = (await firstRowOf(page, 'Dialogues').boundingBox())!
  await page.mouse.move(row.x + 20, row.y + row.height / 2)
  const still = await outlineState(page)
  await page.mouse.down()

  // then the head stays hidden and no line moves
  expect(await shownHeads(page, titles)).toEqual([])
  await expectUnmoved(page, still, 'button down')
  const before = (await firstRowOf(page, 'Dialogues').boundingBox())!
  expect(before.y).toBe(row.y)

  // and on release the click selects the item, shown by the selection
  await page.mouse.up()
  await expect(firstRowOf(page, 'Dialogues')).toHaveAttribute(
    'aria-current',
    'true',
  )
  await expect.poll(() => shownHeads(page, titles)).toEqual(['Dialogues'])

  // and a mouse down on a name heading or on blank space adds none for another part
  const name = (await page
    .getByRole('heading', { level: 2, name: 'Quiz' })
    .boundingBox())!
  await page.mouse.move(name.x + 4, name.y + name.height / 2)
  await page.mouse.down()
  expect(await shownHeads(page, titles)).toEqual(['Dialogues'])
  await page.mouse.up()
  await page.mouse.move(1270, 700)
  await page.mouse.down()
  expect(await shownHeads(page, titles)).toEqual(['Dialogues'])
  await page.mouse.up()

  // in a further run the first head is shown only by keyboard focus on its row
  await openParts(page, three)
  await page.setViewportSize({ width: 1280, height: 1000 })
  await tabTo(page, tabKey(browserName), firstRowOf(page, 'Vocabulary'))
  await expect.poll(() => shownHeads(page, titles)).toEqual(['Vocabulary'])
  const other = (await firstRowOf(page, 'Dialogues').boundingBox())!
  await page.mouse.move(other.x + 20, other.y + other.height / 2)
  const held = await outlineState(page)
  await page.mouse.down()

  // then it stays shown while the button is down, although focus has left its row
  await expect(firstRowOf(page, 'Vocabulary')).not.toBeFocused()
  expect(await shownHeads(page, titles)).toEqual(['Vocabulary'])
  await expectUnmoved(page, held, 'held head, button down')

  // and is hidden after the click, with nothing moving
  await page.mouse.up()
  await expect.poll(() => shownHeads(page, titles)).toEqual(['Dialogues'])
  await expectUnmoved(page, held, 'after the click')
})

test('[web-content-structure/R9-S29] At most three parts show their actions, an empty part is no fourth', async ({
  page,
  browserName,
}) => {
  // given five parts with items and an empty sixth
  const parts: MockPart[] = [
    ...['Vocabulary', 'Dialogues', 'Quiz', 'Review', 'Homework'].map(
      (title, index) => ({ id: `p${index + 1}`, title, items: 1 }),
    ),
    { id: 'p6', title: 'Extra', items: 0 },
  ]
  await openParts(page, parts)
  const titles = parts.map((part) => part.title)
  const tab = tabKey(browserName)
  const shiftTab =
    browserName === 'webkit' && process.platform === 'darwin'
      ? 'Alt+Shift+Tab'
      : 'Shift+Tab'

  // when an item of the first part is selected, the third part is the part of the last
  // action (its rename dialog was opened), and keyboard focus is in the second part
  await firstRowOf(page, 'Vocabulary').click()
  await tabTo(page, tab, firstRowOf(page, 'Quiz'))
  await page.keyboard.press(shiftTab)
  await page.keyboard.press(shiftTab)
  await page.keyboard.press(shiftTab)
  await page.keyboard.press(shiftTab)
  await expect(headButton(page, 'Rename', 'Quiz')).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await expect(headButton(page, 'Rename', 'Quiz')).toBeFocused()
  await tabTo(page, shiftTab, firstRowOf(page, 'Dialogues'))

  // then the first three show their actions, the fourth and fifth do not, the empty sixth does
  await expect
    .poll(() => shownHeads(page, titles))
    .toEqual(['Vocabulary', 'Dialogues', 'Quiz', 'Extra'])
})

async function revealByKeyboard(page: Page, browserName: string, word: string) {
  const tab = tabKey(browserName)
  const shiftTab =
    browserName === 'webkit' && process.platform === 'darwin'
      ? 'Alt+Shift+Tab'
      : 'Shift+Tab'
  // Tab into the first row of "Dialogues", then Shift+Tab to the button
  await tabTo(page, tab, firstRowOf(page, 'Dialogues'))
  await tabTo(page, shiftTab, headButton(page, word, 'Dialogues'))
}

test('[web-content-structure/R9-S34] A rename dialog from a head shown by keyboard focus keeps the head, and Cancel and Escape return focus to "Rename"', async ({
  page,
  browserName,
}) => {
  for (const close of ['Cancel', 'Escape']) {
    // given a head shown only by keyboard focus, on "Rename"
    await openParts(page, three)
    await revealByKeyboard(page, browserName, 'Rename')

    // when Enter opens the dialog
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()

    // then the head stays rendered while the dialog is open
    await expect(headButton(page, 'Rename', 'Dialogues')).toHaveCount(1)
    await expect(headButton(page, 'Delete', 'Dialogues')).toHaveCount(1)

    // when the dialog is cancelled, or closed by Escape
    if (close === 'Cancel') {
      await dialog.getByRole('button', { name: en.parts.create.cancel }).click()
    } else {
      await page.keyboard.press('Escape')
    }

    // then focus is on that part's "Rename"
    await expect(dialog).toHaveCount(0)
    await expect(headButton(page, 'Rename', 'Dialogues')).toBeFocused()
  }
})

test('[web-content-structure/R9-S35] A delete dialog from a head shown by keyboard focus keeps the head, and Keep part and Escape return focus to "Delete"', async ({
  page,
  browserName,
}) => {
  for (const close of ['Keep part', 'Escape']) {
    await openParts(page, three)
    await revealByKeyboard(page, browserName, 'Delete')

    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(headButton(page, 'Delete', 'Dialogues')).toHaveCount(1)

    if (close === 'Keep part') {
      await dialog.getByRole('button', { name: en.parts.delete.cancel }).click()
    } else {
      await page.keyboard.press('Escape')
    }

    await expect(dialog).toHaveCount(0)
    await expect(headButton(page, 'Delete', 'Dialogues')).toBeFocused()
  }
})

test('[web-content-structure/R9-S36] A part moved by keyboard from a head shown by focus keeps the head and the focus on the pressed button', async ({
  page,
  browserName,
}) => {
  // given a head shown only by keyboard focus, on "Down"
  await openParts(page, three)
  await revealByKeyboard(page, browserName, 'Down')

  // when Enter presses "Down"
  await page.keyboard.press('Enter')

  // then the part moves, the head stays and focus is on a button of that head ("Down" is
  // now disabled at the end, so focus goes to "Up")
  await expect
    .poll(() => page.getByRole('heading', { level: 2 }).allTextContents())
    .toEqual(['Vocabulary', 'Quiz', 'Dialogues'])
  await expect(headButton(page, 'Delete', 'Dialogues')).toHaveCount(1)
  await expect(headButton(page, 'Up', 'Dialogues')).toBeFocused()

  // and once focus is in another part the head stays until an action is done in another part
  await firstRowOf(page, 'Quiz').focus()
  await expect(headButton(page, 'Delete', 'Dialogues')).toHaveCount(1)
})

// The scroll compensation (R9-S30 to R9-S33, R9-S37, R9-S38): the rows are long enough for
// the window to scroll. A change of the revealed heads is only a real test of the
// compensation when the lines that go differ from the lines that come, so tests set a
// part's head by the last action first (`actInPart`).
const tall: MockPart[] = [
  { id: 'p1', title: 'Vocabulary', items: 8 },
  { id: 'p2', title: 'Dialogues', items: 8 },
  { id: 'p3', title: 'Quiz', items: 14 },
]
const tallTitles = ['Vocabulary', 'Dialogues', 'Quiz']

const rowOf = (page: Page, part: string, index: number) =>
  page
    .getByRole('list', { name: `Items in “${part}”` })
    .getByRole('button')
    .nth(index)

const addItemOf = (page: Page, index: number) =>
  page.getByRole('button', { name: 'Add item' }).nth(index)

const top = (target: Locator) =>
  target.evaluate((el) => el.getBoundingClientRect().top)

// Scrolls the window so that the element's top is at `y` in the viewport.
function placeAt(target: Locator, y: number) {
  return target.evaluate(
    (el, wanted) => window.scrollBy(0, el.getBoundingClientRect().top - wanted),
    y,
  )
}

// Samples the element's top at every animation frame, which runs before each paint: the
// samples hold every position the user could have seen between start and stop.
async function trackTop(page: Page, target: Locator) {
  const handle = await target.elementHandle()
  await page.evaluate((el) => {
    const w = window as unknown as { tops: number[]; frame: number }
    w.tops = []
    const tick = () => {
      w.tops.push(el!.getBoundingClientRect().top)
      w.frame = requestAnimationFrame(tick)
    }
    tick()
  }, handle)
  return async () => {
    await page.waitForTimeout(150)
    return page.evaluate(() => {
      const w = window as unknown as { tops: number[]; frame: number }
      cancelAnimationFrame(w.frame)
      return w.tops
    })
  }
}

function expectSteady(tops: number[], from: number, label: string) {
  expect(tops.length, label).toBeGreaterThan(3)
  for (const sample of tops) {
    expect(
      Math.abs(sample - from),
      `${label}: ${tops.join(', ')}`,
    ).toBeLessThanOrEqual(1)
  }
}

const documentHeight = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollHeight)

// Makes `part` the part of the last action without moving the mouse: Tab into its first row,
// Shift+Tab to "Rename", Enter and Escape. Focus ends on "Rename".
async function actInPart(page: Page, part: string, tab = 'Tab') {
  await tabTo(page, tab, firstRowOf(page, part))
  await tabTo(
    page,
    tab.replace('Tab', 'Shift+Tab'),
    headButton(page, 'Rename', part),
  )
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(headButton(page, 'Rename', part)).toBeFocused()
}

test('[web-content-structure/R9-S30] Choosing a row keeps it under the pointer when action lines go, for a click, Enter and Space', async ({
  page,
}) => {
  for (const how of ['click', 'Enter', 'Space']) {
    // given the first part's head shown by the selection, the third part's by its last
    // action (so choosing its row only hides the first part's two lines above it)
    await openParts(page, tall, 1280, '?item=p1-i1')
    await expect
      .poll(() => shownHeads(page, tallTitles))
      .toEqual(['Vocabulary'])
    await actInPart(page, 'Quiz')
    await expect
      .poll(() => shownHeads(page, tallTitles))
      .toEqual(['Vocabulary', 'Quiz'])
    const row = rowOf(page, 'Quiz', 3)
    if (how !== 'click') await tabTo(page, 'Tab', row)
    await placeAt(row, 400)
    const before = await top(row)
    const still = await outlineState(page)
    const stop = await trackTop(page, row)

    // when the row is clicked, or Enter or Space is pressed on it
    if (how === 'click') {
      const box = (await row.boundingBox())!
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    } else {
      await page.keyboard.press(how === 'Enter' ? 'Enter' : 'Space')
    }

    // then the first part's lines go and the row's top edge stays within 1 CSS px, at every frame
    await expect(page).toHaveURL(/item=p3-i4$/)
    await expect.poll(() => shownHeads(page, tallTitles)).toEqual(['Quiz'])
    expectSteady(await stop(), before, how)
    expect(Math.abs((await top(row)) - before), how).toBeLessThanOrEqual(1)
    // and no head or row moves and the window does not scroll
    await expectUnmoved(page, still, how)
  }
})

test('[web-content-structure/R9-S31] Choosing a row keeps it under the pointer when its own part lines appear', async ({
  page,
}) => {
  // given the third part's head hidden and a row of that part under the pointer
  await openParts(page, tall, 1280)
  expect(await shownHeads(page, tallTitles)).toEqual([])
  const row = rowOf(page, 'Quiz', 3)
  await placeAt(row, 400)
  const box = (await row.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  const before = await top(row)
  const still = await outlineState(page)
  const stop = await trackTop(page, row)

  // when the row is clicked, which reveals the two lines above it
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect.poll(() => shownHeads(page, tallTitles)).toEqual(['Quiz'])

  // then its top edge is within 1 CSS px of where it was, at every frame
  expectSteady(await stop(), before, 'click')
  expect(Math.abs((await top(row)) - before)).toBeLessThanOrEqual(1)
  await expectUnmoved(page, still, 'click')
})

test('[web-content-structure/R9-S32] Tabbing into a hidden part keeps the focused row where it was', async ({
  page,
}) => {
  // given the head of the second part hidden, the first part's head kept by its last action,
  // and focus on the first part's last control
  await openParts(page, tall, 1280)
  await actInPart(page, 'Vocabulary')
  await tabTo(page, 'Tab', addItemOf(page, 0))
  expect(await shownHeads(page, tallTitles)).toEqual(['Vocabulary'])
  const row = rowOf(page, 'Dialogues', 0)
  await placeAt(row, 400)
  const before = await top(row)
  const still = await outlineState(page)
  const stop = await trackTop(page, row)

  // when Tab moves focus into the second part's first row, which reveals its head above
  await page.keyboard.press('Tab')
  await expect(row).toBeFocused()
  await expect
    .poll(() => shownHeads(page, tallTitles))
    .toEqual(['Vocabulary', 'Dialogues'])

  // then the row's top edge is within 1 CSS px of where it was
  expectSteady(await stop(), before, 'Tab')
  expect(Math.abs((await top(row)) - before)).toBeLessThanOrEqual(1)
  await expectUnmoved(page, still, 'Tab')
})

test('[web-content-structure/R9-S37] Tab out of a revealed part keeps the focused row where it was, and Shift+Tab back too', async ({
  page,
}) => {
  // given the second part's head shown only by keyboard focus on its "Add item"
  await openParts(page, tall, 1280)
  const add = addItemOf(page, 1)
  await tabTo(page, 'Tab', add)
  expect(await shownHeads(page, tallTitles)).toEqual(['Dialogues'])
  const row = rowOf(page, 'Quiz', 0)
  await placeAt(add, 300)

  // when Tab enters the third part's first row, which hides the second part's lines above it
  let before = await top(row)
  let still = await outlineState(page)
  let stop = await trackTop(page, row)
  await page.keyboard.press('Tab')
  await expect(row).toBeFocused()
  await expect.poll(() => shownHeads(page, tallTitles)).toEqual(['Quiz'])
  // then the row stays within 1 CSS px
  expectSteady(await stop(), before, 'Tab')
  await expectUnmoved(page, still, 'Tab')

  // and when Shift+Tab goes back (through the third part's own head, shown by the focus; its "Down" is disabled)
  // to the second part's "Add item", the control it reaches stays within 1 CSS px too
  for (const word of ['Hide from students', 'Up', 'Rename', 'Delete']) {
    await page.keyboard.press('Shift+Tab')
    await expect(headButton(page, word, 'Quiz')).toBeFocused()
  }
  before = await top(add)
  still = await outlineState(page)
  stop = await trackTop(page, add)
  await page.keyboard.press('Shift+Tab')
  await expect(add).toBeFocused()
  await expect.poll(() => shownHeads(page, tallTitles)).toEqual(['Dialogues'])
  expectSteady(await stop(), before, 'Shift+Tab')
  await expectUnmoved(page, still, 'Shift+Tab')

  // and where the part entered keeps its head (it is empty, R9-S18), so the second part's
  // lines really go above the control: that control stays within 1 CSS px as well
  await openParts(
    page,
    [tall[0], tall[1], { id: 'p3', title: 'Quiz', items: 0 }],
    1280,
  )
  await tabTo(page, 'Tab', addItemOf(page, 1))
  expect(await shownHeads(page, tallTitles)).toEqual(['Dialogues', 'Quiz'])
  const next = headButton(page, 'Delete', 'Quiz')
  await placeAt(next, 400)
  before = await top(next)
  still = await outlineState(page)
  stop = await trackTop(page, next)
  await page.keyboard.press('Tab')
  await expect(next).toBeFocused()
  await expect.poll(() => shownHeads(page, tallTitles)).toEqual(['Quiz'])
  expectSteady(await stop(), before, 'Tab into an empty part')
  await expectUnmoved(page, still, 'Tab into an empty part')
})

test('[web-content-structure/R9-S38] At the ends of the document no row or head moves and the scroll does not change', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))

  // given the window scrolled to 0, the first part's head shown by the selection and the
  // second part's by its last action
  await openParts(page, tall, 1280, '?item=p1-i1')
  // 1150 px tall, so that the clicked row (below the outline head's three rows of actions and
  // part heads whose second line may wrap) is wholly in view at scroll 0 and Playwright does
  // not scroll the window before the click
  await page.setViewportSize({ width: 1280, height: 1150 })
  await actInPart(page, 'Dialogues')
  await expect
    .poll(() => shownHeads(page, tallTitles))
    .toEqual(['Vocabulary', 'Dialogues'])
  await page.evaluate(() => window.scrollTo(0, 0))
  const row = rowOf(page, 'Dialogues', 0)
  const heightBefore = await documentHeight(page)
  let still = await outlineState(page)
  expect(still.scroll).toBe(0)

  // when the row is clicked, so the first part's lines are hidden
  await row.click()
  await expect.poll(() => shownHeads(page, tallTitles)).toEqual(['Dialogues'])

  // then nothing moves, and the row stays in view and keeps its focus
  await expectUnmoved(page, still, 'scroll 0')
  expect(await documentHeight(page)).toBe(heightBefore)
  await expect(row).toBeInViewport()
  await expect(row).toBeFocused()

  // and at the end of the document the same (`openParts` sets 1280x800 again)
  await openParts(page, tall, 1280, '?item=p1-i1')
  await actInPart(page, 'Quiz')
  await expect
    .poll(() => shownHeads(page, tallTitles))
    .toEqual(['Vocabulary', 'Quiz'])
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  const last = rowOf(page, 'Quiz', 13)
  still = await outlineState(page)
  await last.click()
  await expect.poll(() => shownHeads(page, tallTitles)).toEqual(['Quiz'])
  await expectUnmoved(page, still, 'end of the document')
  await expect(last).toBeInViewport()
  await expect(last).toBeFocused()
  expect(errors).toEqual([])
})

test('[web-content-structure/R9-S33] Tab order across parts skips hidden actions', async ({
  page,
}) => {
  // given three parts, the second selected, and the first part's last row focused
  await openParts(page, three, 1280, '?item=p2-i1')
  await expect
    .poll(() => shownHeads(page, ['Vocabulary', 'Dialogues', 'Quiz']))
    .toEqual(['Dialogues'])
  await tabTo(page, 'Tab', rowOf(page, 'Vocabulary', 1))

  // when Tab is pressed repeatedly
  const order: string[] = []
  for (let step = 0; step < 14; step++) {
    await page.keyboard.press('Tab')
    order.push(
      await page.evaluate(() => {
        const el = document.activeElement!
        return (
          el.getAttribute('aria-label') ??
          el.textContent?.trim().slice(0, 40) ??
          ''
        )
      }),
    )
  }

  // then focus goes through the first part's "Add item", the second part's five actions,
  // rows and "Add item", the third part's rows (its head is hidden until focus enters it,
  // and it is hidden again by the time Tab has moved on), "Add item" and "Add part"
  expect(order).toEqual([
    'Add item',
    'Delete: Dialogues',
    'Rename: Dialogues',
    'Up: Dialogues',
    'Down: Dialogues',
    'Hide from students: Dialogues',
    'Theory, Text of Dialogues 1',
    // the second skip link, right after the selected row (web-content-items/R14)
    'Go to the item editor',
    'Theory, Text of Dialogues 2',
    'Add item',
    'Theory, Text of Quiz 1',
    'Theory, Text of Quiz 2',
    'Add item',
    'Add part',
  ])
  // and the next stops are the editor pane's controls: "Up" is disabled on the first item of
  // "Dialogues", so "Down" then "Delete", both inside the pane
  const editorStops: string[] = []
  for (let step = 0; step < 2; step++) {
    await page.keyboard.press('Tab')
    editorStops.push(
      await page.evaluate(() => {
        const el = document.activeElement!
        const inPane = el.closest('section[aria-label="Item"]') !== null
        return `${inPane ? 'pane' : 'outside'}: ${el.getAttribute('aria-label')}`
      }),
    )
  }
  expect(editorStops).toEqual(['pane: Down: Theory', 'pane: Delete: Theory'])
})

for (const lang of ['en', 'ru'] as const) {
  for (const width of [1280, 1024]) {
    test(`[web-content-structure/R9-S45] Selecting an item and moving focus move nothing in the outline (${lang}, ${width})`, async ({
      page,
      browserName,
    }) => {
      // given three parts with items, one title long enough to wrap, the window tall enough
      // for the whole outline
      const wrapped = 'Разговорные выражения для путешествий '.repeat(3).trim()
      const parts: MockPart[] = [
        { id: 'p1', title: 'Vocabulary', items: 2 },
        { id: 'p2', title: wrapped, items: 2 },
        { id: 'p3', title: 'Quiz', items: 2 },
      ]
      const tab = tabKey(browserName)
      const shiftTab =
        browserName === 'webkit' && process.platform === 'darwin'
          ? 'Alt+Shift+Tab'
          : 'Shift+Tab'
      const rows = (title: string) =>
        page
          .getByRole('list', {
            name: (lang === 'ru' ? ru : en).items.listLabel.replace(
              '{{title}}',
              title,
            ),
          })
          .getByRole('button')

      for (const key of ['Enter', 'Space']) {
        await openParts(page, parts, width, '', lang)
        // room to spare: the fonts of another system make the outline taller
        await page.setViewportSize({ width, height: 2400 })
        await settle(page)
        const overflow = () =>
          page.evaluate(
            () => document.documentElement.scrollHeight - window.innerHeight,
          )
        expect(await overflow(), 'nothing to scroll').toBe(0)
        const still = await outlineState(page)
        // when a row of the second part is clicked, then one of the third
        await rows(wrapped).first().click()
        await expect(page).toHaveURL(/item=p2-i1$/)
        await expectUnmoved(page, still, 'click in the second part')
        await rows('Quiz').first().click()
        await expect(page).toHaveURL(/item=p3-i1$/)
        await expectUnmoved(page, still, 'click in the third part')

        // and Shift+Tab goes into the first part, whose row is chosen with the key
        const target = rows('Vocabulary').first()
        for (let step = 0; step < 40; step++) {
          await page.keyboard.press(shiftTab)
          await expectUnmoved(page, still, `Shift+Tab ${step}`)
          if (await target.evaluate((el) => el === document.activeElement)) {
            break
          }
        }
        await expect(target).toBeFocused()
        await page.keyboard.press(key)
        await expect(page).toHaveURL(/item=p1-i1$/)
        await expectUnmoved(page, still, key)

        // and Tab goes out of the parts
        let left = false
        for (let step = 0; step < 40 && !left; step++) {
          await page.keyboard.press(tab)
          await expectUnmoved(page, still, `Tab ${step}`)
          left = await page.evaluate(
            (addPart) => {
              const focused = document.activeElement!
              return (
                focused.closest('[data-part-id]') === null &&
                !addPart.includes(focused.textContent!)
              )
            },
            [en.parts.add, ru.parts.add],
          )
        }
        expect(left).toBe(true)
        expect(await overflow(), 'still nothing to scroll').toBe(0)
      }
    })
  }
}

// Opens an untouched "Gap fill" draft as the last row of the first part.
async function openGapFillDraft(page: Page) {
  await page.getByRole('button', { name: 'Add item' }).first().click()
  await page
    .getByRole('list', { name: en.items.picker.label })
    .getByRole('button')
    .filter({ has: page.getByText('Gap fill', { exact: true }) })
    .click()
  await expect(page).toHaveURL(/item=new$/)
  await expect(rowOf(page, 'Vocabulary', tall[0].items)).toBeVisible()
  // the draft takes focus into the editor pane; a test moves focus only after that
  await expect
    .poll(() =>
      page.evaluate(() => document.activeElement!.closest('section') !== null),
    )
    .toBe(true)
}

test('[web-content-structure/R9-S49] Choosing a row below a discarded draft row keeps it in place', async ({
  page,
  browserName,
}) => {
  const shiftTab =
    browserName === 'webkit' && process.platform === 'darwin'
      ? 'Alt+Shift+Tab'
      : 'Shift+Tab'
  for (const how of ['click', 'Enter', 'Space']) {
    // given the draft open and a row of the third part in the middle of the window
    await openParts(page, tall)
    await openGapFillDraft(page)
    const row = rowOf(page, 'Quiz', 3)
    if (how !== 'click') {
      await addItemOf(page, 2).focus()
      for (let step = 0; step < tall[2].items; step++) {
        await page.keyboard.press(shiftTab)
        if (await row.evaluate((el) => el === document.activeElement)) break
      }
      await expect(row).toBeFocused()
    }
    await placeAt(row, 400)
    const before = await top(row)
    const scroll = await page.evaluate(() => window.scrollY)
    expect(scroll).toBeGreaterThan(100)
    const stop = await trackTop(page, row)

    // when the row is chosen
    if (how === 'click') {
      const box = (await row.boundingBox())!
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    } else {
      await page.keyboard.press(how)
    }

    // then no dialog opens, the draft goes, the row is selected, focused and where it was
    await expect(page).toHaveURL(/item=p3-i4$/)
    await expect(rowOf(page, 'Vocabulary', tall[0].items)).toHaveCount(0)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(row).toHaveAttribute('aria-current', 'true')
    await expect(row).toBeFocused()
    expectSteady(await stop(), before, how)
    expect(await page.evaluate(() => window.scrollY), how).toBeLessThan(scroll)
  }
})

test('[web-content-structure/R9-S49] At the ends of the document a row below a discarded draft moves by the shortfall at most', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))

  // 'near the bottom' is half the removed height short of the end: the browser's own clamp
  // moves the row there, so only the scroll compensation keeps it.
  for (const end of ['top', 'bottom', 'near the bottom']) {
    // given the draft open and the window at or near an end of the document
    await openParts(page, tall)
    // tall enough for a row of the second part to be wholly in view at scroll 0
    await page.setViewportSize({ width: 1280, height: 1250 })
    await openGapFillDraft(page)
    const draft = (await rowOf(
      page,
      'Vocabulary',
      tall[0].items,
    ).boundingBox())!
    const last = (await rowOf(
      page,
      'Vocabulary',
      tall[0].items - 1,
    ).boundingBox())!
    // the height that goes with the draft row: the row and the gap above it
    const gone = draft.y + draft.height - (last.y + last.height)
    const row =
      end === 'top' ? rowOf(page, 'Dialogues', 0) : rowOf(page, 'Quiz', 13)
    await page.evaluate(
      ([where, short]) => {
        window.scrollTo(0, where === 'top' ? 0 : document.body.scrollHeight)
        if (where === 'near the bottom') window.scrollBy(0, -short)
      },
      [end, gone / 2] as const,
    )
    await expect(row).toBeInViewport({ ratio: 1 })
    const before = await top(row)

    // when the row is clicked
    const box = (await row.boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)

    // then the row moves by the shortfall at most, stays in view and keeps its focus
    await expect(rowOf(page, 'Vocabulary', tall[0].items)).toHaveCount(0)
    await expect(row).toBeFocused()
    await expect(row).toBeInViewport()
    // at the top the document cannot scroll back, so the whole removed height is short
    expect(Math.abs((await top(row)) - before), end).toBeLessThanOrEqual(
      end === 'top' ? gone + 1 : 1,
    )
    if (end === 'top') {
      expect(await page.evaluate(() => window.scrollY)).toBe(0)
    }
  }
  expect(errors).toEqual([])
})

// The editor pane: the third pane from 64rem, read-only (items R1-S18 to R1-S23).
const pane = (page: Page) => page.getByRole('region', { name: 'Item' })

const p2Items = '**/api/teacher/courses/c1/lessons/l1/parts/p2/items'

test('[web-content-items/R1-S18] With no selection the pane shows the muted prompt at its top, on the surface with a divider on its left edge', async ({
  page,
}) => {
  await openLesson(page, [item('i1', 'Hello', 1)])
  const editor = pane(page)
  const prompt = editor.getByText(en.items.editor.empty)
  await expect(prompt).toBeVisible()
  await expect(editor.getByRole('heading')).toHaveCount(0)
  expect(await prompt.evaluate((el) => getComputedStyle(el).color)).toBe(
    await tokenColour(page, '--color-text-muted'),
  )
  expect(
    await editor.evaluate((el) => {
      const style = getComputedStyle(el)
      return [
        style.backgroundColor,
        style.borderInlineStartWidth,
        style.borderInlineStartColor,
      ]
    }),
  ).toEqual([
    await tokenColour(page, '--color-surface'),
    '1px',
    await tokenColour(page, '--color-divider'),
  ])
  // at the top and at the start of the pane, not centred
  const box = (await editor.boundingBox())!
  const text = (await prompt.boundingBox())!
  expect(text.y - box.y).toBeLessThan(40)
  expect(text.x - box.x).toBeLessThan(40)
})

// Started in group 2 of #119; task 6.1 added the preview, task 6.2 added the layout and covers it.
test('[web-content-items/R1-S19] A selected item shows its head, then the empty Title field, the textarea with the text, the footer and "How students see it" over the box, in one column of at most the reading width, start-aligned, and with the box beside the form from an editor of 50rem', async ({
  page,
}) => {
  await openLesson(
    page,
    [
      item('i1', 'First', 1),
      item('i2', 'Hello, my name is Anna.', 2),
      item('i3', 'Last', 3),
    ],
    '?item=i2',
  )
  const editor = pane(page)
  const heading = editor.getByRole('heading', { level: 2 })
  await expect(heading).toHaveText('Theory')
  await expect(heading).toHaveAttribute('tabindex', '-1')
  const position = editor.getByText('Item 2 of 3 in “Vocabulary”')
  await expect(position).toBeVisible()
  // below the head, in this order: the empty field "Title (optional)", the Theory editor's
  // textarea "Text" holding the text, and the footer with "Save", "Discard" and "Saved"
  const title = editor.getByRole('textbox', { name: 'Title (optional)' })
  const text = editor.getByRole('textbox', { name: 'Text', exact: true })
  await expect(title).toHaveValue('')
  await expect(text).toHaveValue('Hello, my name is Anna.')
  const save = editor.getByRole('button', { name: 'Save', exact: true })
  const discard = editor.getByRole('button', { name: 'Discard', exact: true })
  const note = editor.getByText('Saved', { exact: true })
  const [p, t, x, s, d, n] = await Promise.all(
    [position, title, text, save, discard, note].map(
      async (locator) => (await locator.boundingBox())!,
    ),
  )
  expect(t.y).toBeGreaterThanOrEqual(p.y + p.height)
  expect(x.y).toBeGreaterThanOrEqual(t.y + t.height)
  expect(s.y).toBeGreaterThanOrEqual(x.y + x.height)
  // the footer is one row: Save, Discard, then the note
  expect(d.x).toBeGreaterThan(s.x + s.width)
  expect(n.x).toBeGreaterThan(d.x + d.width)
  expect(Math.abs(d.y - s.y)).toBeLessThan(1)
  // the head and the form share one column of at most 640px from the pane's start
  const pane0 = (await editor.boundingBox())!
  const head = (await heading.boundingBox())!
  const form = (await editor.locator('form').first().boundingBox())!
  expect(form.width).toBeLessThanOrEqual(640)
  expect(form.x - pane0.x).toBeLessThanOrEqual(24)
  expect(t.x).toBeCloseTo(form.x, 0)
  expect(x.width).toBeCloseTo(form.width, 0)
  expect(head.x).toBeGreaterThan(form.x)
  expect(head.x + head.width).toBeLessThanOrEqual(form.x + form.width)
  expect(form.y).toBeGreaterThan(head.y + head.height)
  // the type icon sits left of the heading, centred on its first line
  const icon = (await editor.locator('svg').first().boundingBox())!
  expect(icon.x + icon.width).toBeLessThanOrEqual(head.x)
  const iconMid = icon.y + icon.height / 2
  expect(Math.abs(iconMid - (head.y + 13))).toBeLessThanOrEqual(3)
  // and after the footer the heading "How students see it" (h3) over a read-only sunken box
  // that shows the text through the shared renderer with lang="en", in the same column
  const previewHeading = editor.getByRole('heading', {
    level: 3,
    name: en.items.editor.preview.heading,
  })
  const box = previewOf(page)
  await expect(box).toHaveAttribute('lang', 'en')
  await expect(box.locator('[lang] > p')).toHaveText('Hello, my name is Anna.')
  const footer = (await editor.locator('footer').boundingBox())!
  const h3 = (await previewHeading.boundingBox())!
  const b = (await box.boundingBox())!
  expect(h3.y).toBeGreaterThanOrEqual(footer.y + footer.height)
  expect(b.y).toBeGreaterThanOrEqual(h3.y + h3.height)
  expect(b.x).toBeCloseTo(form.x, 0)
  expect(b.width).toBeLessThanOrEqual(640)
  expect(await box.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
    await tokenColour(page, '--color-surface-sunken'),
  )
  await expect(box.locator('input, textarea, select')).toHaveCount(0)
  expect(
    await box.evaluate((el) =>
      Boolean(el.closest('[aria-live], [role="status"], [role="alert"]')),
    ),
  ).toBe(false)
  // the footer is sticky at the bottom of the pane, so it stays in view while the form scrolls
  expect(
    await editor
      .locator('footer')
      .evaluate((el) => getComputedStyle(el).position),
  ).toBe('sticky')

  // and the head, the form and the box are laid out as R3-S27 says below an editor of 50rem
  // (above) and as R3-S31 says from it: at 1920 with the tree hidden the head spans the
  // editor, the form is on the left and the section with the box on the right, at the form's top
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.getByRole('button', { name: en.tree.hide }).click()
  await expect
    .poll(
      async () => (await editor.locator('form').first().boundingBox())!.width,
    )
    .toBeGreaterThan(640)
  const wide = await headGeometry(page)
  expect(wide.inner.w).toBeGreaterThanOrEqual(800)
  expect(wide.column.w).toBeCloseTo(wide.inner.w, 0)
  expect(wide.form!.x).toBeCloseTo(wide.inner.x, 0)
  expect(wide.preview!.x).toBeGreaterThan(wide.form!.right)
  expect(wide.preview!.y).toBeCloseTo(wide.form!.y, 0)
  const wideBox = (await box.boundingBox())!
  expect(wideBox.x).toBeCloseTo(wide.preview!.x, 0)
  expect(wideBox.y).toBeGreaterThan(wide.preview!.y)
})

test('[web-content-items/R1-S20] An item with no title is headed by its type name in the pane', async ({
  page,
}) => {
  await openLesson(page, [item('i1', 'Hello', 1)], '?item=i1')
  await expect(pane(page).getByRole('heading', { level: 2 })).toHaveText(
    'Theory',
  )
})

test('[web-content-items/R1-S21] A 200-letter title and a 40-letter word wrap whole, the position line follows, no horizontal scroll', async ({
  page,
}) => {
  const long = 'ы'.repeat(200)
  const word = 'щ'.repeat(40)
  for (const title of [long, word]) {
    await openLesson(page, [{ ...item('i1', 'Hello', 1), title }], '?item=i1')
    const editor = pane(page)
    const heading = editor.getByRole('heading', { level: 2 })
    await expect(heading).toHaveText(title)
    const h = (await heading.boundingBox())!
    if (title === long) expect(h.height).toBeGreaterThan(60)
    const position = (await editor
      .getByText('Item 1 of 1 in “Vocabulary”')
      .boundingBox())!
    expect(position.y).toBeGreaterThanOrEqual(h.y + h.height - 1)
    expect(
      await heading.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(0)
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0)
    expect(
      await editor.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(0)
    await page.unrouteAll({ behavior: 'ignoreErrors' })
  }
})

// Started in group 2 of #119; task 6.1 added the preview box and covers it.
test('[web-content-items/R1-S22] The Title field, the textarea and the preview box carry the content language: the target language, else the instruction language, else the UI language', async ({
  page,
}) => {
  const runs = [
    {
      course: { instructionLanguage: 'ru', targetLanguage: 'en' },
      ui: 'en',
      lang: 'en',
    },
    {
      course: { instructionLanguage: 'ru', targetLanguage: null },
      ui: 'en',
      lang: 'ru',
    },
    // the course request failed: the UI language stands in
    { course: undefined, ui: 'ru', lang: 'ru' },
  ]
  const typed = '**bold** <script>window.__x = 1</script> $x^2$'
  for (const run of runs) {
    await mockLesson(page, [{ ...item('i1', typed, 1), title: 'Hi' }])
    await page.route('**/api/teacher/courses/c1', (route) =>
      run.course
        ? route.fulfill({
            json: { id: 'c1', title: 'English B1', ...run.course },
          })
        : route.fulfill({
            status: 500,
            contentType: 'application/problem+json',
            body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
          }),
    )
    await page.evaluate(
      (lang) => localStorage.setItem('teachdash.lang', lang),
      run.ui,
    )
    await page.goto('/teacher/courses/c1/lessons/l1?item=i1')
    await expect(page.locator('html')).toHaveAttribute('lang', run.ui)
    const editor = editorOf(page)
    const bundle = run.ui === 'ru' ? ru : en
    const title = editor.getByRole('textbox', {
      name: bundle.items.editor.titleLabel,
    })
    const text = editor.getByRole('textbox', {
      name: bundle.items.theory.textLabel,
      exact: true,
    })
    await expect(title).toHaveAttribute('lang', run.lang)
    await expect(text).toHaveAttribute('lang', run.lang)
    // the text is edited as written: nothing in it is rendered or run
    await expect(text).toHaveValue(typed)
    await expect(editor.locator('form').locator('strong, .katex')).toHaveCount(
      0,
    )
    // the root of the "How students see it" box and the View's renderer carry the content
    // language, and the box renders the text as safe content: bold, the drawn formula, the
    // script tag as text and never run
    const box = previewOf(page)
    await expect(box).toHaveAttribute('lang', run.lang)
    await expect(box.locator(':scope > [lang]')).toHaveAttribute(
      'lang',
      run.lang,
    )
    await expect(box.locator('strong')).toHaveText('bold')
    await expect(box.locator('.katex')).toHaveCount(1)
    await expect(box).toContainText('<script>window.__x = 1</script>')
    await expect(box.locator('script, input, textarea, select')).toHaveCount(0)
    expect(await page.evaluate(() => '__x' in window)).toBe(false)
    // the labels (the head's checkbox too, R23), the footer and the other UI text carry the UI
    // language
    expect(
      await editor.evaluate((el) =>
        [...el.querySelectorAll('[lang]')].map((node) => node.tagName),
      ),
    ).toEqual(['INPUT', 'TEXTAREA', 'TEXTAREA', 'DIV', 'DIV'])
    await expect(
      editor.getByRole('textbox', { name: /^(Hint for students|Подсказка)/ }),
    ).toHaveAttribute('lang', run.lang)
    expect(
      await editor
        .locator('label, footer, h3')
        .evaluateAll((nodes) =>
          nodes.map(
            (node) => node.closest('[lang]') === document.documentElement,
          ),
        ),
    ).toEqual([true, true, true, true, true, true, true])
    await page.unrouteAll({ behavior: 'ignoreErrors' })
  }
})

// The Theory editor (R7-S10) and the footer (R8-S1) at 80rem and wider, at 360 and in Russian.
const editorRuns = [
  { width: 1280, ui: 'en' },
  { width: 360, ui: 'en' },
  { width: 1280, ui: 'ru' },
] as const

async function openEditor(
  page: Page,
  width: number,
  ui: string,
  text = 'Hello',
) {
  await mockLesson(page, [{ ...item('i1', text, 1), title: 'Greetings' }])
  await page.setViewportSize({ width, height: 800 })
  await page.evaluate(
    (lang) => localStorage.setItem('teachdash.lang', lang),
    ui,
  )
  await page.goto('/teacher/courses/c1/lessons/l1?item=i1')
  await expect(page.locator('html')).toHaveAttribute('lang', ui)
  const editor = editorOf(page)
  await expect(editor.getByRole('heading', { level: 2 })).toBeVisible()
  return editor
}

test('[web-content-items/R7-S10] The Theory editor is a native textarea "Text" of 12 rows, resized vertically, in the body font, that keeps what is typed and pasted', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const pasted = 'ё'.repeat(150) + 'x'.repeat(150)
  for (const run of editorRuns) {
    const editor = await openEditor(page, run.width, run.ui)
    const bundle = run.ui === 'ru' ? ru : en
    const text = editor.getByRole('textbox', {
      name: bundle.items.theory.textLabel,
      exact: true,
    })
    // a native textarea labelled "Text" that holds "Hello": 12 rows, vertical resize only, the
    // body font and size, no maxlength
    await expect(text).toHaveValue('Hello')
    expect(
      await text.evaluate((el) => {
        const style = getComputedStyle(el)
        const body = getComputedStyle(document.body)
        return {
          tag: el.tagName,
          rows: el.getAttribute('rows'),
          maxlength: el.hasAttribute('maxlength'),
          resize: style.resize,
          sameFont: style.fontFamily === body.fontFamily,
          size: style.fontSize,
        }
      }),
    ).toEqual({
      tag: 'TEXTAREA',
      rows: '12',
      maxlength: false,
      resize: 'vertical',
      sameFont: true,
      size: await tokenValue(page, '--text-base').then(
        (rem) => `${parseFloat(rem) * 16}px`,
      ),
    })
    // when the teacher types " world" at the end, presses Enter and pastes 300 characters
    await text.focus()
    await text.evaluate((el: HTMLTextAreaElement) =>
      el.setSelectionRange(el.value.length, el.value.length),
    )
    await page.keyboard.type(' world')
    await page.keyboard.press('Enter')
    await page.evaluate((value) => navigator.clipboard.writeText(value), pasted)
    await page.keyboard.press('ControlOrMeta+V')
    // then everything is in the textarea, nothing cut, and the changes are unsaved
    await expect(text).toHaveValue(`Hello world\n${pasted}`)
    await expect(
      editor.getByText(bundle.items.editor.note.unsaved, { exact: true }),
    ).toBeVisible()
    // and Tab moves focus on to the next control, "Save"
    await page.keyboard.press('Tab')
    await expect(
      editor.getByRole('button', {
        name: bundle.items.editor.save,
        exact: true,
      }),
    ).toBeFocused()
    await page.unrouteAll({ behavior: 'ignoreErrors' })
  }
})

// Started in group 2 of #119; task 6.1 added the tab order into the preview box.
test('[web-content-items/R8-S1] With no unsaved changes the footer after the editor holds the primary "Save", the disabled secondary "Discard" and the muted note "Saved", and Tab goes Title, Text, Save, then into the preview box', async ({
  page,
}) => {
  // a text whose preview holds a link and a code block, a scroll region
  const linked =
    'Hello, see [the guide](https://example.com/guide).\n\n```\ncode\n```'
  for (const ui of ['en', 'ru'] as const) {
    const editor = await openEditor(page, 1280, ui, linked)
    const bundle = ui === 'ru' ? ru : en
    const text = editor.getByRole('textbox', {
      name: bundle.items.theory.textLabel,
      exact: true,
    })
    const save = editor.getByRole('button', {
      name: bundle.items.editor.save,
      exact: true,
    })
    const discard = editor.getByRole('button', {
      name: bundle.items.editor.discard,
      exact: true,
    })
    const footer = editor.locator('footer')
    const note = footer.locator('p')
    // the footer follows the type's editor and holds the two buttons and the note
    expect((await footer.boundingBox())!.y).toBeGreaterThanOrEqual(
      (await text.boundingBox())!.y + (await text.boundingBox())!.height,
    )
    await expect(save).toBeEnabled()
    await expect(discard).toBeDisabled()
    // "Save" is the primary button, "Discard" the secondary one
    const look = (locator: Locator) =>
      locator.evaluate((el) => {
        const style = getComputedStyle(el)
        return [style.backgroundColor, style.borderTopColor]
      })
    expect(await look(save)).toEqual([
      await tokenColour(page, '--color-accent'),
      await tokenColour(page, '--color-accent'),
    ])
    expect(await look(discard)).toEqual([
      await tokenColour(page, '--color-surface'),
      await tokenColour(page, '--color-control-border'),
    ])
    // the note reads "Saved" with the check icon, muted, and is no live region
    await expect(note).toHaveText(bundle.items.editor.note.saved)
    await expect(note.locator('svg')).toHaveCount(1)
    expect(await note.evaluate((el) => getComputedStyle(el).color)).toBe(
      await tokenColour(page, '--color-text-muted'),
    )
    expect(
      await note.evaluate((el) =>
        Boolean(el.closest('[role], [aria-live]')?.closest('footer')),
      ),
    ).toBe(false)
    expect(await note.getAttribute('role')).toBe(null)
    expect(await note.getAttribute('aria-live')).toBe(null)
    // the tab order after the head's buttons: the Title field, the textarea, "Save", and the
    // disabled "Discard" is skipped
    await editor.getByRole('button', { name: /^(Delete|Удалить):/ }).focus()
    await page.keyboard.press('Tab')
    await expect(
      editor.getByRole('button', { name: /^(Move|Переместить):/ }),
    ).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(
      editor.getByRole('checkbox', {
        name: bundle.items.hidden.label,
        exact: true,
      }),
    ).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(
      editor.getByRole('textbox', { name: bundle.items.editor.titleLabel }),
    ).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(text).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(save).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(discard).not.toBeFocused()
    expect(
      await editor.evaluate((el) =>
        Boolean(el.querySelector('form')?.contains(document.activeElement)),
      ),
    ).toBe(false)
    // then the hint field and its button (web-content-items R25)
    for (const stop of settingsStops(editor, {
      autoChecked: false,
      lang: bundle === ru ? 'ru' : 'en',
    })) {
      await expect(stop).toBeFocused()
      await page.keyboard.press('Tab')
    }
    // then the links and scroll regions inside the "How students see it" box
    const box = previewOf(page)
    await expect(box.getByRole('link')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(box.getByRole('group')).toBeFocused()
    await page.unrouteAll({ behavior: 'ignoreErrors' })
  }
})

// "Discard changes?" (R8-S10 to R8-S12): the item saved as "Greetings" and "Hello", its title
// changed to "Hi" and its text to "Hello!".
async function openChanged(page: Page, width: number, ui: string) {
  const editor = await openEditor(page, width, ui)
  const bundle = ui === 'ru' ? ru : en
  const fields = {
    bundle,
    editor,
    title: editor.getByRole('textbox', {
      name: bundle.items.editor.titleLabel,
    }),
    text: editor.getByRole('textbox', {
      name: bundle.items.theory.textLabel,
      exact: true,
    }),
    discard: editor.getByRole('button', {
      name: bundle.items.editor.discard,
      exact: true,
    }),
    note: editor.locator('footer p'),
  }
  await fields.title.fill('Hi')
  await fields.text.fill('Hello!')
  await expect(fields.note).toHaveText(bundle.items.editor.note.unsaved)
  return fields
}

const keepEditingOf = (page: Page, bundle: typeof en) =>
  dialogOf(page).getByRole('button', {
    name: bundle.items.discard.cancel,
    exact: true,
  })
const discardChangesOf = (page: Page, bundle: typeof en) =>
  dialogOf(page).getByRole('button', {
    name: bundle.items.discard.confirm,
    exact: true,
  })

test('[web-content-items/R8-S10] "Discard" opens the modal dialog "Discard changes?" with its text, "Keep editing" first and focused and the danger "Discard changes" second, stacked at 360, and sends nothing', async ({
  page,
}) => {
  const runs = [
    { width: 1280, ui: 'en' },
    { width: 1280, ui: 'ru' },
    { width: 360, ui: 'en' },
  ] as const
  for (const run of runs) {
    const where = `${run.width} ${run.ui}`
    const { bundle, discard } = await openChanged(page, run.width, run.ui)
    const writes = trackWrites(page)

    await discard.click()

    const dialog = dialogOf(page)
    await expect(
      dialog.getByRole('heading', { name: bundle.items.discard.title }),
      where,
    ).toBeVisible()
    expect(await dialog.evaluate((el) => el.matches(':modal')), where).toBe(
      true,
    )
    await expect(dialog.locator('p'), where).toHaveText([
      bundle.items.discard.body,
    ])
    const names = await dialog
      .getByRole('button')
      .evaluateAll((buttons) => buttons.map((button) => button.textContent))
    expect(names.slice(-2), where).toEqual([
      bundle.items.discard.cancel,
      bundle.items.discard.confirm,
    ])
    const keep = keepEditingOf(page, bundle)
    const confirm = discardChangesOf(page, bundle)
    await expect(keep, where).toBeFocused()
    // "Keep editing" is the secondary button, "Discard changes" the danger one
    expect(
      await keep.evaluate((el) => getComputedStyle(el).backgroundColor),
      where,
    ).toBe(await tokenColour(page, '--color-surface'))
    expect(
      await confirm.evaluate((el) => getComputedStyle(el).backgroundColor),
      where,
    ).toBe(await tokenColour(page, '--color-danger-action'))
    // side by side from 64rem and stacked on phones, never touching, inside the viewport
    const gap = parseFloat(await tokenValue(page, '--space-button-gap')) * 16
    const [first, second] = [await box(keep), await box(confirm)]
    if (run.width === 360) {
      expect(second.y, where).toBeGreaterThanOrEqual(
        first.y + first.height + gap - 1,
      )
      expect(Math.abs(second.x - first.x), where).toBeLessThanOrEqual(1)
    } else if (
      Math.abs(second.y - first.y) <= 1 ||
      !(run.width === 1280 && run.ui === 'ru')
    ) {
      expect(Math.abs(second.y - first.y), where).toBeLessThanOrEqual(1)
      expect(second.x, where).toBeGreaterThanOrEqual(
        first.x + first.width + gap - 1,
      )
    } else {
      // the Russian pair does not fit one row of the dialog: the row wraps (M41), the buttons
      // stay at the dialog's end and never touch
      expect(second.y, where).toBeGreaterThanOrEqual(
        first.y + first.height + gap - 1,
      )
    }
    if (run.width !== 360) {
      // each label keeps one line inside its button, in both languages
      for (const button of [keep, confirm]) {
        const lines = await button.evaluate((el) => {
          const range = document.createRange()
          range.selectNodeContents(el)
          return new Set(
            Array.from(range.getClientRects()).map((r) => Math.round(r.top)),
          ).size
        })
        expect(lines, where).toBe(1)
      }
    }
    const frame = await box(dialog)
    expect(frame.x, where).toBeGreaterThanOrEqual(0)
    expect(frame.x + frame.width, where).toBeLessThanOrEqual(run.width)
    // no request is sent
    expect(writes, where).toEqual([])
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await page.unrouteAll({ behavior: 'ignoreErrors' })
  }
})

// Task 2.3, with the fallback for a guarded opener from task 5.1.
test('[web-content-items/R8-S11] "Keep editing" and Escape keep the changes with focus on "Discard", and after the window crossed 64rem on the Title field', async ({
  page,
}) => {
  for (const close of ['Keep editing', 'Escape'] as const) {
    // the dialog opened by "Discard" at 1280
    const { bundle, title, text, discard, note } = await openChanged(
      page,
      1280,
      'en',
    )
    const writes = trackWrites(page)
    await discard.click()
    await expect(keepEditingOf(page, bundle)).toBeFocused()

    if (close === 'Escape') await page.keyboard.press('Escape')
    else await keepEditingOf(page, bundle).click()

    await expect(dialogOf(page), close).toHaveCount(0)
    await expect(title, close).toHaveValue('Hi')
    await expect(text, close).toHaveValue('Hello!')
    await expect(note, close).toHaveText(bundle.items.editor.note.unsaved)
    await expect(discard, close).toBeFocused()

    // third run: the window crosses 64rem (1100 to 1000 CSS px) while the dialog is open, so
    // "Discard" has left the page with the pane; focus goes to the Title field of the phone
    // editor view
    await page.setViewportSize({ width: 1100, height: 800 })
    const opener = await discard.elementHandle()
    await discard.click()
    await expect(keepEditingOf(page, bundle)).toBeFocused()
    await page.setViewportSize({ width: 1000, height: 800 })
    await expect
      .poll(() => opener!.evaluate((el) => el.isConnected))
      .toBe(false)
    await expect(keepEditingOf(page, bundle)).toBeVisible()

    if (close === 'Escape') await page.keyboard.press('Escape')
    else await keepEditingOf(page, bundle).click()

    await expect(dialogOf(page), `${close} at 1000`).toHaveCount(0)
    const phoneTitle = editorOf(page).getByRole('textbox', {
      name: bundle.items.editor.titleLabel,
    })
    await expect(phoneTitle, `${close} at 1000`).toBeFocused()
    await expect(phoneTitle).toHaveValue('Hi')
    await expect(text).toHaveValue('Hello!')
    await expect(note).toHaveText(bundle.items.editor.note.unsaved)
    expect(writes, close).toEqual([])
    await page.unrouteAll({ behavior: 'ignoreErrors' })

    // and the same fallback for a guarded opener: the row of another item pressed at 1100
    // (R8-S22), which leaves the page with the outline when the window crosses 64rem
    await mockLesson(page, [
      { ...item('i1', 'Hello', 1), title: 'Greetings' },
      item('i2', 'Other item', 2),
    ])
    await page.setViewportSize({ width: 1100, height: 800 })
    await page.goto('/teacher/courses/c1/lessons/l1?item=i1')
    const wideTitle = editorOf(page).getByRole('textbox', {
      name: bundle.items.editor.titleLabel,
    })
    await wideTitle.fill('Hi')
    const row = rowsOf(page).nth(1)
    const rowHandle = await row.elementHandle()
    await row.click()
    await expect(keepEditingOf(page, bundle)).toBeFocused()
    await page.setViewportSize({ width: 1000, height: 800 })
    await expect
      .poll(() => rowHandle!.evaluate((el) => el.isConnected))
      .toBe(false)
    await expect(keepEditingOf(page, bundle)).toBeVisible()

    if (close === 'Escape') await page.keyboard.press('Escape')
    else await keepEditingOf(page, bundle).click()

    await expect(dialogOf(page), `${close} after a row press`).toHaveCount(0)
    const rowTitle = editorOf(page).getByRole('textbox', {
      name: bundle.items.editor.titleLabel,
    })
    await expect(rowTitle, `${close} after a row press`).toBeFocused()
    await expect(rowTitle).toHaveValue('Hi')
    await expect(page).toHaveURL(/\?item=i1$/)
    await page.unrouteAll({ behavior: 'ignoreErrors' })
  }
})

test('[web-content-items/R1-S46] The editor keeps focus and the caret when the window crosses 64rem, on the Title field and on "Close item"', async ({
  page,
}) => {
  const runs = [
    [1100, 1000],
    [1000, 1100],
  ] as const
  const titleIn = () =>
    editorOf(page).getByRole('textbox', {
      name: en.items.editor.titleLabel,
    })
  const selection = () =>
    titleIn().evaluate((el) => {
      const field = el as HTMLInputElement
      return [field.selectionStart, field.selectionEnd]
    })
  for (const [from, to] of runs) {
    const run = `${from} to ${to}`
    // given focus in the Title field with the caret in the middle of the typed text
    await openEditor(page, from, 'en')
    await titleIn().fill('Typed title')
    await titleIn().evaluate((el) =>
      (el as HTMLInputElement).setSelectionRange(3, 3),
    )
    await expect(titleIn(), run).toBeFocused()
    const opened = await titleIn().elementHandle()
    const requests: string[] = []
    const record = (request: { url(): string }) => requests.push(request.url())
    page.on('request', record)

    // when the window crosses 64rem
    await page.setViewportSize({ width: to, height: 800 })
    await expect
      .poll(() => opened!.evaluate((el) => el.isConnected), run)
      .toBe(false)

    // then the new field holds the focus, the text and the caret, with no request or dialog
    await expect(titleIn(), run).toBeFocused()
    await expect(titleIn(), run).toHaveValue('Typed title')
    expect(await selection(), run).toEqual([3, 3])
    expect(requests, run).toEqual([])
    await expect(dialogOf(page), run).toHaveCount(0)
    page.off('request', record)

    // and "Close item" of the gone state keeps the focus across the same switch
    await page.route(
      '**/api/teacher/courses/c1/lessons/l1/parts/p1/items/i1',
      (route) =>
        route.fulfill({
          status: 404,
          contentType: 'application/problem+json',
          json: { status: 404, code: 'NOT_FOUND' },
        }),
    )
    await page.setViewportSize({ width: from, height: 800 })
    await editorOf(page)
      .getByRole('button', { name: en.items.editor.save, exact: true })
      .click()
    const close = editorOf(page).getByRole('button', {
      name: en.items.editor.gone.close,
    })
    await expect(close, run).toBeFocused()
    const shown = await close.elementHandle()
    await page.setViewportSize({ width: to, height: 800 })
    await expect
      .poll(() => shown!.evaluate((el) => el.isConnected), run)
      .toBe(false)
    await expect(close, run).toBeFocused()
    await page.unrouteAll({ behavior: 'ignoreErrors' })
  }
})

// Task 3.1 added the next Save's version; task 6.1 added the preview check.
test('[web-content-items/R8-S12] "Discard changes" returns the form and the preview to the saved version with focus on the Title field and sends nothing', async ({
  page,
}) => {
  const { bundle, editor, title, text, discard, note } = await openChanged(
    page,
    1280,
    'en',
  )
  const saves: unknown[] = []
  await page.route(`${itemsUrl('p1')}/i1`, async (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    saves.push(route.request().postDataJSON())
    await route.fulfill({
      json: { ...item('i1', 'Hello', 1), title: 'Greetings', version: 2 },
    })
  })
  const writes = trackWrites(page)
  // (the preview has followed the typed text)
  await expect(previewOf(page)).toHaveText('Hello!')
  await discard.click()

  await discardChangesOf(page, bundle).click()

  await expect(dialogOf(page)).toHaveCount(0)
  await expect(title).toHaveValue('Greetings')
  await expect(text).toHaveValue('Hello')
  await expect(previewOf(page)).toHaveText('Hello')
  await expect(note).toHaveText(bundle.items.editor.note.saved)
  await expect(discard).toBeDisabled()
  await expect(title).toBeFocused()
  expect(writes).toEqual([])
  // and the next Save sends the same version as before (the item was opened at version 1)
  await editor
    .getByRole('button', { name: bundle.items.editor.save, exact: true })
    .click()
  await expect.poll(() => saves.length).toBe(1)
  expect(saves).toEqual([
    { version: 1, title: 'Greetings', payload: { text: 'Hello' } },
  ])
})

test('[web-content-items/R1-S23] The lesson page has three panes at 1280 and the editor pane stays in view while the outline scrolls; at 1024 the tree is the drawer', async ({
  page,
}) => {
  const many = Array.from({ length: 30 }, (_, index) =>
    item(`i${index + 1}`, `Text ${index + 1}`, index + 1),
  )
  await openLesson(page, many, '?item=i2')
  const tree = page.getByRole('navigation', { name: en.tree.label })
  const outline = page.getByRole('main')
  const editor = pane(page)
  await expect(editor).toBeVisible()
  const [t, o, e] = await Promise.all([
    tree.boundingBox(),
    outline.boundingBox(),
    editor.boundingBox(),
  ])
  // side by side: the tree, the outline at --outline-width, the editor with the rest
  expect(t!.x + t!.width).toBeLessThanOrEqual(o!.x + 1)
  expect(o!.x + o!.width).toBeLessThanOrEqual(e!.x + 1)
  expect(o!.width).toBe(384)
  expect(e!.x + e!.width).toBeCloseTo(1280, 0)
  // it is as tall as the window and stays at the top while the page scrolls
  expect(e!.height).toBe(800)
  await page.evaluate(() => window.scrollTo(0, 300))
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(100)
  const scrolled = (await editor.boundingBox())!
  expect(scrolled.y).toBe(0)
  expect(await editor.evaluate((el) => getComputedStyle(el).position)).toBe(
    'sticky',
  )
  expect(await editor.evaluate((el) => getComputedStyle(el).overflowY)).toBe(
    'auto',
  )

  await page.setViewportSize({ width: 1024, height: 800 })
  await expect(tree).toHaveCount(0)
  const [o2, e2] = await Promise.all([
    outline.boundingBox(),
    editor.boundingBox(),
  ])
  expect(o2!.width).toBe(384)
  expect(e2!.y).toBeLessThanOrEqual(o2!.y + o2!.height)
  expect(o2!.x + o2!.width).toBeLessThanOrEqual(e2!.x + 1)
  expect(e2!.x + e2!.width).toBeCloseTo(1024, 0)
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0)
})

test('[web-content-items/R1-S16] While the id is unresolved and a part loads, the pane shows "Loading…" and no head, then the item', async ({
  page,
}) => {
  await mockLesson(page, [])
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(p2Items, async (route) => {
    await gate
    await route.fulfill({ json: [item('i9', 'Late text', 1)] })
  })
  await page.goto('/teacher/courses/c1/lessons/l1?item=i9')
  const editor = pane(page)
  await expect(editor.getByText('Loading…')).toBeVisible()
  await expect(editor.getByRole('heading')).toHaveCount(0)
  release()
  await expect(editor.getByRole('heading', { level: 2 })).toHaveText('Theory')
  // (#119: the text shows in the textarea and in the preview box; the box is checked)
  await expect(previewOf(page).getByText('Late text')).toBeVisible()
})

test('[web-content-items/R1-S29] A found item is shown at once while another part still loads', async ({
  page,
}) => {
  await mockLesson(page, [item('i2', 'Found text', 1)])
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(p2Items, async (route) => {
    await gate
    await route.fulfill({ json: [] })
  })
  await page.goto('/teacher/courses/c1/lessons/l1?item=i2')
  const editor = pane(page)
  // (#119: the text shows in the textarea and in the preview box; the box is checked)
  await expect(previewOf(page).getByText('Found text')).toBeVisible()
  await expect(editor.getByText('Loading…')).toHaveCount(0)
  await expect(page).toHaveURL(/\?item=i2$/)
  release()
})

test('[web-content-items/R1-S30] While a part failed the id is kept and the pane shows the prompt', async ({
  page,
}) => {
  await mockLesson(page, [item('i1', 'Hello', 1)])
  await page.route(p2Items, (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
    }),
  )
  await page.goto('/teacher/courses/c1/lessons/l1?item=i9')
  await expect(pane(page).getByText(en.items.editor.empty)).toBeVisible()
  await expect(page.getByText(en.items.loadFailed)).toBeVisible()
  await expect(page).toHaveURL(/\?item=i9$/)
  await expect(pane(page).getByRole('heading')).toHaveCount(0)
})

test('[web-content-items/R1-S17] An unknown id is dropped once every part answered, and the pane shows the prompt without a message', async ({
  page,
}) => {
  await openLesson(page, [item('i1', 'Hello', 1)], '?item=nope')
  await expect(page).toHaveURL(/\/lessons\/l1$/)
  await expect(pane(page).getByText(en.items.editor.empty)).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('[web-content-items/R1-S4] An item of an unknown type shows the head alone, no box', async ({
  page,
}) => {
  await openLesson(
    page,
    [{ ...item('i1', 'x', 1), type: 'unregistered-type', payload: {} }],
    '?item=i1',
  )
  const editor = pane(page)
  await expect(editor.getByRole('heading', { level: 2 })).toHaveText(
    'Other item',
  )
  await expect(editor.locator('[lang]')).toHaveCount(0)
  // nothing but the head: no element with a box fill below it
  expect(
    await editor.evaluate(
      (el) =>
        [...el.querySelectorAll('*')].filter(
          (child) =>
            getComputedStyle(child).backgroundColor !== 'rgba(0, 0, 0, 0)',
        ).length,
    ),
  ).toBe(0)
})

// The editor head's buttons (items R3-S1, R3-S2, R3-S5, R3-S27).
const threeItems = [
  item('i1', 'First', 1),
  item('i2', 'Hello, my name is Anna.', 2),
  item('i3', 'Last', 3),
]

// The pane in either UI language: the region named "Item" or «Элемент».
const editorOf = (page: Page) =>
  page.getByRole('region', { name: /^(Item|Элемент)$/ })

// The "How students see it" box of the pane: the element with the content language after the
// block of its h3 (task 6.1 of #119).
const previewOf = (page: Page) =>
  editorOf(page).locator('div:has(> div > h3) > div[lang]')

// The head's word buttons, not the buttons of the item's form below it.
const headButtons = (page: Page) =>
  editorOf(page)
    .getByRole('button')
    .and(page.locator('button:not(form button)'))

// A number token as the browser computes it on the page.
function tokenValue(page: Page, name: string) {
  return page.evaluate(
    (token) =>
      getComputedStyle(document.documentElement).getPropertyValue(token).trim(),
    name,
  )
}

async function useRussianUi(page: Page) {
  await page.evaluate(() => localStorage.setItem('teachdash.lang', 'ru'))
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru')
}

// Where the head's pieces sit: the heading, the icon and the four buttons, and the baselines
// of the title and of the button words (a zero-size inline box sits on the baseline); and the
// editor's layout: its inner box (the pane inside its padding, as the pane is scrolled), the
// item's form with the Title field, the textarea, the footer and "Save", and the "How students
// see it" section (absent for a type with no registry entry).
function headGeometry(page: Page) {
  return editorOf(page).evaluate((el) => {
    const heading = el.querySelector('h2')!
    const box = (node: Element | null) => {
      if (node === null) return null
      const r = node.getBoundingClientRect()
      return {
        x: r.x,
        y: r.y,
        right: r.right,
        bottom: r.bottom,
        w: r.width,
        h: r.height,
      }
    }
    const baseline = (node: Element) => {
      const mark = document.createElement('span')
      mark.style.cssText = 'display:inline-block;width:0;height:0'
      node.prepend(mark)
      const y = mark.getBoundingClientRect().bottom
      mark.remove()
      return y
    }
    const buttons = [...el.querySelectorAll('button:not(form button)')]
    const identity = heading.closest('div')!.parentElement!
    // where the word "Up" itself starts, not its button's box
    const word = document.createRange()
    word.selectNodeContents(
      document.createTreeWalker(buttons[0], NodeFilter.SHOW_TEXT).nextNode()!,
    )
    const pane = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    // inside the divider on the left, the padding and any scroll bar
    const left = pane.x + el.clientLeft + parseFloat(style.paddingLeft)
    const right =
      pane.x + el.clientLeft + el.clientWidth - parseFloat(style.paddingRight)
    return {
      icon: box(el.querySelector('svg'))!,
      heading: box(heading)!,
      identity: box(identity)!,
      buttons: buttons.map((b) => box(b)!),
      upLabelX: word.getBoundingClientRect().x,
      titleBaseline: baseline(heading),
      wordBaselines: buttons.map((b) => baseline(b.querySelector('span') ?? b)),
      // the head's block: the head and the alert under it
      column: box(identity.parentElement!.parentElement!)!,
      inner: {
        x: left,
        right,
        w: right - left,
        top: pane.y,
        bottom: pane.bottom,
      },
      form: box(el.querySelector('form')),
      title: box(el.querySelector('form input')),
      text: box(el.querySelector('form textarea')),
      footer: box(el.querySelector('form footer')),
      save: box(el.querySelector('form footer button[type="submit"]')),
      preview: box(el.querySelector('div:has(> div > h3)')),
    }
  })
}

// What EH1 needs of the column: the identity block's 20rem minimum, the inline gap and the
// measured group (the buttons and the two 4px gaps). The column fits it or it does not on the
// fonts of the machine, so a test names the width it relies on instead of assuming it.
async function headNeed(page: Page) {
  const g = await headGeometry(page)
  const group =
    g.buttons.reduce((sum, b) => sum + b.w, 0) + 4 * (g.buttons.length - 1)
  const need = 320 + 8 + group
  return { need, columnWidth: g.column.w, fits: g.column.w >= need }
}

test('[web-content-items/R3-S1] The actions sit at the right of the title on its baseline, 4px apart, in the order Up, Down, Delete, Move', async ({
  page,
}) => {
  await openLesson(page, threeItems, '?item=i2')
  // at 80rem and wider with the column at its 40rem cap, whatever the font
  await page.setViewportSize({ width: 1440, height: 800 })
  const buttons = headButtons(page)
  await expect(buttons).toHaveCount(4)
  await expect
    .poll(async () => {
      const f = await headNeed(page)
      return f.fits
        ? 'fits'
        : `column ${f.columnWidth}px is narrower than the ${f.need}px the head needs`
    })
    .toBe('fits')
  const names = ['Up: Theory', 'Down: Theory', 'Delete: Theory', 'Move: Theory']
  for (const [index, name] of names.entries()) {
    await expect(buttons.nth(index)).toHaveAccessibleName(name)
  }
  await expect(buttons).toHaveText(['Up', 'Down', 'Delete', 'Move'])
  const g = await headGeometry(page)
  // one line: the buttons are right of the identity block and share its first line
  expect(g.buttons[0].x).toBeGreaterThan(g.identity.right)
  for (const b of g.buttons)
    expect(Math.abs(b.y - g.buttons[0].y)).toBeLessThan(1)
  expect(g.buttons[0].y).toBeLessThan(g.heading.bottom)
  // 4px apart, in a row, and the group ends at the column's right edge
  expect(g.buttons[1].x - g.buttons[0].right).toBeCloseTo(4, 0)
  expect(g.buttons[2].x - g.buttons[1].right).toBeCloseTo(4, 0)
  expect(g.buttons[3].x - g.buttons[2].right).toBeCloseTo(4, 0)
  expect(g.buttons[3].right).toBeCloseTo(g.column.right, 0)
  // the words sit on the baseline of the title's first line
  for (const baseline of g.wordBaselines) {
    expect(Math.abs(baseline - g.titleBaseline)).toBeLessThanOrEqual(1)
  }
  // the tab order is Up, Down, Delete, Move
  await tabTo(page, 'Tab', buttons.nth(0))
  for (const index of [1, 2, 3]) {
    await page.keyboard.press('Tab')
    await expect(buttons.nth(index)).toBeFocused()
  }
})

test('[web-content-items/R3-S2] In Russian at 1024 and at 1280 with and without the tree, and in English at 1280 with the tree, the actions drop under the title, the label of "Up" on the icon\'s left edge; in English with the tree hidden they fit', async ({
  page,
}) => {
  await openLesson(page, threeItems, '?item=i2')
  const buttons = headButtons(page)
  // EH2: the group wraps under the identity block as a whole
  const expectDropped = async (run: string) => {
    await expect(buttons).toHaveCount(4)
    await settle(page)
    const g = await headGeometry(page)
    const f = await headNeed(page)
    expect(f.fits, `${run}: column ${f.columnWidth}px, need ${f.need}px`).toBe(
      false,
    )
    // the identity block keeps at least 20rem and the group is a line of its own below it
    expect(g.identity.w, run).toBeGreaterThanOrEqual(320)
    expect(g.buttons[0].y, run).toBeGreaterThanOrEqual(g.identity.bottom)
    expect(g.upLabelX, run).toBeCloseTo(g.icon.x, 0)
    for (const b of g.buttons) {
      expect(Math.abs(b.y - g.buttons[0].y), run).toBeLessThan(1)
    }
    for (const index of [1, 2, 3]) {
      expect(g.buttons[index].x - g.buttons[index - 1].right, run).toBeCloseTo(
        4,
        0,
      )
    }
    // below the identity block by the row gap, and nothing scrolls sideways
    expect(g.buttons[0].y - g.identity.bottom, run).toBeCloseTo(4, 0)
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
      run,
    ).toBeLessThanOrEqual(0)
  }

  // English at 1280 with the tree
  await expectDropped('en 1280 with the tree')

  await useRussianUi(page)
  const theory = ru.items.types.theory.full
  for (const width of [1280, 1024]) {
    await page.setViewportSize({ width, height: 800 })
    await expectDropped(`ru ${width}`)
  }
  // the names and the order are those of R3-S1, in Russian
  await expect(buttons).toHaveText([
    ru.items.move.up,
    ru.items.move.down,
    ru.items.delete.action,
    ru.items.move.action,
  ])
  await expect(buttons.nth(0)).toHaveAccessibleName(
    `${ru.items.move.up}: ${theory}`,
  )
  await expect(buttons.nth(2)).toHaveAccessibleName(
    `${ru.items.delete.action}: ${theory}`,
  )
  await expect(buttons.nth(3)).toHaveAccessibleName(
    `${ru.items.move.action}: ${theory}`,
  )
  // Russian wraps with the tree hidden too
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.reload()
  await page.getByRole('button', { name: ru.tree.hide }).click()
  await expectDropped('ru 1280 without the tree')

  // the same item in English at 1280 with the tree hidden shows R3-S1
  await page.evaluate(() => localStorage.setItem('teachdash.lang', 'en'))
  await page.goto('/teacher/courses/c1/lessons/l1?item=i2')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.getByRole('button', { name: en.tree.hide }).click()
  await expect
    .poll(async () => {
      const f = await headNeed(page)
      if (!f.fits) return `column ${f.columnWidth}px, need ${f.need}px`
      const g = await headGeometry(page)
      return g.buttons[0].x > g.identity.right ? 'fits' : 'dropped'
    })
    .toBe('fits')
  // and on one line nothing moved: the icon is on the column's left edge
  const fitted = await headGeometry(page)
  expect(fitted.icon.x).toBeCloseTo(fitted.column.x, 0)
})

test('[web-content-items/R3-S5] "Up" is disabled on the first item and "Down" on the last, both on the only one, and Tab skips a disabled button', async ({
  page,
}) => {
  await openLesson(page, threeItems, '?item=i1')
  const buttons = headButtons(page)
  await expect(buttons.nth(0)).toBeDisabled()
  await expect(buttons.nth(1)).toBeEnabled()
  expect(
    Number(await buttons.nth(0).evaluate((el) => getComputedStyle(el).opacity)),
  ).toBe(Number(await tokenValue(page, '--opacity-disabled')))
  // Tab goes from the outline to "Down", not to "Up", and on to "Delete"
  await tabTo(page, 'Tab', buttons.nth(1))
  await page.keyboard.press('Tab')
  await expect(buttons.nth(2)).toBeFocused()

  await page.goto('/teacher/courses/c1/lessons/l1?item=i3')
  await expect(buttons.nth(0)).toBeEnabled()
  await expect(buttons.nth(1)).toBeDisabled()
  await expect(buttons.nth(2)).toBeEnabled()

  await page.unroute('**/parts/p1/items')
  await page.route('**/parts/p1/items', (route) =>
    route.fulfill({ json: [item('i1', 'Only', 1)] }),
  )
  await page.goto('/teacher/courses/c1/lessons/l1?item=i1')
  await expect(buttons.nth(0)).toBeDisabled()
  await expect(buttons.nth(1)).toBeDisabled()
  await expect(buttons.nth(2)).toBeEnabled()
})

// Rewritten by task 6.2 of #119 for the one-column case; the two-column case is R3-S31.
test('[web-content-items/R3-S27] At 1440 and at 1280 with the tree the head, the Title field, the editor, the footer and "How students see it" share one start-aligned column of at most 40rem; at 1440 Move is level with its right edge, at 1280 the actions are under the title, the label of "Up" on the column\'s left edge', async ({
  page,
}) => {
  await openLesson(page, threeItems, '?item=i2')
  for (const width of [1440, 1280]) {
    const run = `${width}`
    await page.setViewportSize({ width, height: 800 })
    await expect(headButtons(page)).toHaveCount(4)
    const g = await headGeometry(page)
    const [form, title, text, footer, save, preview] = [
      g.form!,
      g.title!,
      g.text!,
      g.footer!,
      g.save!,
      g.preview!,
    ]
    // the editor's inner width is below 50rem (at 1440 about 711px)
    expect(g.inner.w, run).toBeLessThan(800)
    // one column of at most 640px, start-aligned in the pane; at 1280 it fills the pane
    const columnWidth = Math.min(640, g.inner.w)
    expect(g.column.w, run).toBeCloseTo(columnWidth, 0)
    expect(g.column.x, run).toBeCloseTo(g.inner.x, 0)
    for (const part of [form, title, text, preview]) {
      expect(part.x, run).toBeCloseTo(g.column.x, 0)
      expect(part.w, run).toBeCloseTo(columnWidth, 0)
    }
    expect(save.x, run).toBeCloseTo(g.column.x, 0)
    // in this order: the head, the Title field, the editor, the footer, the section
    expect(title.y, run).toBeGreaterThan(g.column.bottom)
    expect(text.y, run).toBeGreaterThan(title.bottom)
    expect(footer.y, run).toBeGreaterThanOrEqual(text.bottom)
    expect(preview.y, run).toBeGreaterThan(footer.bottom)
    if (width === 1440) {
      // the actions are on the title line, and "Move" ends at the column's right edge
      expect(g.buttons[0].x, run).toBeGreaterThan(g.identity.right)
      expect(g.buttons[3].right, run).toBeCloseTo(g.column.right, 0)
      // the surface to the right of the column is empty
      expect(g.inner.right - g.column.right, run).toBeGreaterThan(40)
    } else {
      expect(g.column.right, run).toBeCloseTo(g.inner.right, 0)
      // the actions are under the identity block, the label of "Up" on the icon's left edge
      expect(g.buttons[0].y, run).toBeGreaterThanOrEqual(g.identity.bottom)
      expect(g.upLabelX, run).toBeCloseTo(g.icon.x, 0)
    }
    // EH1 or EH2 by the column's width (on the machine's fonts), not the pane's
    const need = await headNeed(page)
    expect(need.columnWidth, run).toBeCloseTo(columnWidth, 0)
    if (need.fits) {
      expect(g.buttons[0].x, run).toBeGreaterThan(g.identity.right)
    } else {
      expect(g.buttons[0].y, run).toBeGreaterThanOrEqual(g.identity.bottom)
    }
  }
})

// Task 6.2 of #119: an item of a registered type with a text taller than the pane, and the
// unregistered type of R1-S4.
const longText = Array.from(
  { length: 60 },
  (_, index) => `Paragraph ${index + 1} of a text taller than the pane.`,
).join('\n\n')

test('[web-content-items/R3-S31] At 1920 with the tree hidden the head spans the editor, the form sits on the left and "How students see it" on the right, which stays in view while the pane scrolls; an unknown type shows the head alone', async ({
  page,
}) => {
  await openLesson(
    page,
    [
      item('i1', longText, 1),
      { ...item('i2', 'Other', 2), type: 'unregistered-type' },
    ],
    '?item=i1',
  )
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.getByRole('button', { name: en.tree.hide }).click()
  await expect(previewOf(page)).toContainText('Paragraph 60')
  const editor = editorOf(page)
  const g = await headGeometry(page)
  const [form, preview] = [g.form!, g.preview!]
  // the editor's inner width is 50rem or more
  expect(g.inner.w).toBeGreaterThanOrEqual(800)
  // the head spans the editor's inner width, and EH1 by the head's width
  expect(g.column.x).toBeCloseTo(g.inner.x, 0)
  expect(g.column.w).toBeCloseTo(g.inner.w, 0)
  expect(g.buttons[3].right).toBeCloseTo(g.inner.right, 0)
  expect(g.buttons[0].x).toBeGreaterThan(g.identity.right)
  // below it the form on the left and the section on the right, each at least 24rem wide,
  // 2rem apart, with no 40rem cap
  expect(form.y).toBeGreaterThan(g.column.bottom)
  expect(preview.y).toBeCloseTo(form.y, 0)
  expect(form.x).toBeCloseTo(g.inner.x, 0)
  expect(preview.right).toBeCloseTo(g.inner.right, 0)
  expect(preview.x - form.right).toBeCloseTo(32, 0)
  for (const column of [form, preview]) {
    expect(column.w).toBeGreaterThanOrEqual(384)
    expect(column.w).toBeGreaterThan(640)
  }
  expect(g.title!.x).toBeCloseTo(form.x, 0)
  expect(g.text!.w).toBeCloseTo(form.w, 0)
  expect(g.save!.x).toBeCloseTo(form.x, 0)
  // the text is taller than the pane
  expect(preview.h).toBeGreaterThan(g.inner.bottom - g.inner.top)

  // when the teacher scrolls the pane to the end of the text, and again with the textarea
  // resized taller than the text, then at each step the section is in view at the top of
  // the pane, and the footer stays in the form column and never covers the section
  const scrollThrough = async (run: string) => {
    const end = await editor.evaluate((el) => el.scrollHeight - el.clientHeight)
    expect(end, run).toBeGreaterThan(400)
    for (const at of [400, end / 2, end]) {
      await editor.evaluate((el, top) => (el.scrollTop = top), at)
      const step = await headGeometry(page)
      const [f, s, p] = [step.form!, step.footer!, step.preview!]
      const where = `${run} at ${Math.round(at)}`
      expect(p.y, where).toBeLessThanOrEqual(step.inner.top + 20 + 1)
      expect(p.bottom, where).toBeGreaterThan(step.inner.top + 20)
      expect(s.x, where).toBeGreaterThanOrEqual(f.x - 4 - 1)
      expect(s.right, where).toBeLessThanOrEqual(f.right + 4 + 1)
      expect(s.right, where).toBeLessThan(p.x)
    }
  }
  await scrollThrough('text')
  await editor
    .locator('textarea')
    .first()
    .evaluate((el: HTMLTextAreaElement) => (el.rows = 200))
  await scrollThrough('resized')
  // the form is the taller column now, so the section sticks at the top of the pane
  {
    await editor.evaluate((el) => (el.scrollTop = 800))
    const step = await headGeometry(page)
    expect(step.form!.h).toBeGreaterThan(step.preview!.h + 800)
    expect(step.form!.y).toBeLessThan(step.inner.top)
    expect(step.preview!.y).toBeCloseTo(step.inner.top + 20, 0)
    // and the footer sticks at the bottom of the pane, in the form column
    expect(step.footer!.bottom).toBeCloseTo(step.inner.bottom, 0)
  }

  // and in a second run an item of a type with no registry entry shows the head alone (R1-S4)
  await rowsOf(page).nth(1).click()
  await expect(editor.getByRole('heading', { level: 2 })).toHaveText(
    en.items.types.other.full,
  )
  await expect(editor.locator('form')).toHaveCount(0)
  await expect(previewOf(page)).toHaveCount(0)
  const head = await headGeometry(page)
  expect(head.column.w).toBeCloseTo(head.inner.w, 0)
  expect(head.buttons[3].right).toBeCloseTo(head.inner.right, 0)
})

// R1-S36 resizes between desktop and phone widths, so it runs on the desktop project only.

test('[web-content-items/R1-S36] Back after a choice at 64rem and wider then narrowing replaces the entry', async ({
  page,
}) => {
  await openLesson(page, [item('i1', 'A', 1), item('i2', 'B', 2)])
  await page.setViewportSize({ width: 1024, height: 800 })
  await rowsOf(page).nth(1).click()
  await expect(page).toHaveURL(/\?item=i2$/)
  const length = await page.evaluate(() => history.length)

  // when the window is narrowed below 64rem and the back button pressed
  await page.setViewportSize({ width: 768, height: 800 })
  await page.getByRole('button', { name: 'Back: Greetings' }).click()

  // then the entry is replaced by the outline address: the page stays on the lesson page,
  // the history did not grow, and focus is on the row that was open
  await expect(page).toHaveURL(/\/courses\/c1\/lessons\/l1$/)
  await expect(rowsOf(page)).toHaveCount(2)
  await expect(rowsOf(page).nth(1)).toBeFocused()
  expect(await page.evaluate(() => history.length)).toBe(length)
})

test('[web-content-items/R1-S36] An entry pushed by a tap at 360 keeps its marker after widening and narrowing, and back goes one entry back', async ({
  page,
}) => {
  await openLesson(page, [item('i1', 'A', 1), item('i2', 'B', 2)])
  await page.setViewportSize({ width: 360, height: 740 })
  await rowsOf(page).nth(1).click()
  await expect(page).toHaveURL(/\?item=i2$/)
  const length = await page.evaluate(() => history.length)

  // when the window is widened to 1100 and narrowed again, and the back button pressed
  await page.setViewportSize({ width: 1100, height: 800 })
  await expect(rowsOf(page)).toHaveCount(2)
  await page.setViewportSize({ width: 360, height: 740 })
  await page.getByRole('button', { name: 'Back: Greetings' }).click()

  // then the entry was popped, as in R1-S25: Forward reopens the item
  await expect(page).toHaveURL(/\/courses\/c1\/lessons\/l1$/)
  expect(await page.evaluate(() => history.length)).toBe(length)
  await page.goForward()
  await expect(page).toHaveURL(/\?item=i2$/)
})

test('[web-content-items/R1-S36] An entry replaced by a later choice at 64rem and wider carries no marker', async ({
  page,
}) => {
  await openLesson(page, [item('i1', 'A', 1), item('i2', 'B', 2)])
  await page.setViewportSize({ width: 360, height: 740 })
  await rowsOf(page).nth(0).click()
  await expect(page).toHaveURL(/\?item=i1$/)

  // when the window is widened and another row chosen (the entry is replaced)
  await page.setViewportSize({ width: 1100, height: 800 })
  await rowsOf(page).nth(1).click()
  await expect(page).toHaveURL(/\?item=i2$/)
  const marker = await page.evaluate(() => history.state?.usr?.itemEntry)

  // then the entry carries no marker
  expect(marker).toBeUndefined()
})

// ---- The type picker (task 6.1): the create request is task 7.1 ----

const part = (page: Page, id: string) =>
  page.locator(`li[data-part-id="${id}"]`)
const addOf = (page: Page, id = 'p1') =>
  part(page, id).getByRole('button', { name: 'Add item' })
const pickerList = (page: Page) => page.getByRole('list', { name: 'Item type' })
const pickerPanel = (page: Page) => pickerList(page).locator('..')
// The first entry, "Theory" (the picker holds two); `pickerEntries` is both.
const pickerEntries = (page: Page) => pickerList(page).getByRole('button')
const pickerEntry = (page: Page) => pickerEntries(page).first()

async function box(locator: Locator) {
  const result = await locator.boundingBox()
  if (!result) throw new Error('no box')
  return result
}

// The space between "Add item" and the popover at its right.
async function pickerGap(page: Page) {
  const button = await box(addOf(page))
  const panel = await box(pickerPanel(page))
  return Math.round(panel.x - (button.x + button.width))
}

const manyItems = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    item(`i${index + 1}`, `Item number ${index + 1}`, index + 1),
  )

test('[web-content-items/R2-S1] "Add item" shows once a part\'s items have loaded, closed, with aria-controls, and no panel', async ({
  page,
}) => {
  await mockLesson(page, [item('i1', 'Hello', 1)])
  // a third part whose items fail and a second whose items are held
  await page.route('**/api/teacher/courses/c1/lessons/l1/parts', (route) =>
    route.fulfill({
      json: [
        { id: 'p1', title: 'Vocabulary', position: 1 },
        { id: 'p2', title: 'Dialogues', position: 2 },
        { id: 'p3', title: 'Quiz', position: 3 },
      ],
    }),
  )
  let release!: () => void
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(
    '**/api/teacher/courses/c1/lessons/l1/parts/p2/items',
    async (route) => {
      await held
      await route.fulfill({ json: [] })
    },
  )
  await page.route(
    '**/api/teacher/courses/c1/lessons/l1/parts/p3/items',
    (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/problem+json',
        body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
      }),
  )
  await page.goto('/teacher/courses/c1/lessons/l1')
  const add = addOf(page)
  await expect(add).toBeVisible()
  await expect(add).toHaveAttribute('aria-expanded', 'false')
  const controls = await add.getAttribute('aria-controls')
  expect(controls).toBeTruthy()
  await expect(add.locator('svg')).toBeVisible()
  await expect(pickerList(page)).toHaveCount(0)
  expect(await page.locator(`[id="${controls}"]`).count()).toBe(0)
  // the held and the failed part show none until their items have loaded
  await expect(addOf(page, 'p2')).toHaveCount(0)
  await expect(addOf(page, 'p3')).toHaveCount(0)
  release()
  await expect(addOf(page, 'p2')).toBeVisible()
  await expect(addOf(page, 'p3')).toHaveCount(0)
})

test('[web-content-items/R2-S2] At 1280 the popover opens right of the button, top aligned, with the overlay shadow and focus on its entry with the inset ring', async ({
  page,
}) => {
  // high enough for the twenty-entry panel to fit
  // below the button (#766, ui-item-reorder: the
  // ninth entry adds 66.8 px, measured; raised from 1000 by 70; ui-item-sort: the tenth entry
  // adds about as much, raised by 70 again; ui-item-word-box: the eleventh, raised by 70 again;
  // ui-item-video: about 888 px on Linux below a button whose top is at 319 px is 1207, over the
  // 1202 that 1210 leaves, so raised to 1260; ui-item-link: the thirteenth entry adds 49 px,
  // about 937 px on Linux, and 319 + 937 = 1256 is over the 1252 that 1260 leaves, so raised
  // to 1310; ui-item-embed: the fourteenth entry adds 67 px, about 1004 px on Linux, so raised
  // to 1380; ui-item-label-pictures: the fifteenth entry adds 49 px, the panel is 976 px on macOS
  // and about 1052 on Linux, and 319 + 1052 is over the 1372 that 1380 leaves, so raised to 1440;
  // ui-image: the sixteenth entry adds about 49 px, so raised by 80 to 1520; ui-item-audio: the seventeenth entry adds 67 px (measured, its description wraps to two lines; the panel is 1084 px on macOS), raised by 80 to 1600; ui-item-voice-recording: the eighteenth entry and the fifth group label, raised by 160 to 1760, with a margin for Linux fonts)
  // ui-item-photo-answer: the nineteenth entry adds about 67 px, so raised by 100 to 1860
  // ui-term-list: the twentieth entry, "Term list" (this course has no target language), so raised by 70
  await page.setViewportSize({ width: 1280, height: 1930 })
  await openLesson(page, [item('i1', 'Hello', 1), item('i2', 'Goodbye', 2)])
  const add = addOf(page)
  await add.focus()
  await page.keyboard.press('Enter')
  await expect(add).toHaveAttribute('aria-expanded', 'true')
  await expect(pickerList(page)).toBeVisible()
  const button = await box(add)
  const panel = await box(pickerPanel(page))
  expect(panel.x).toBeCloseTo(button.x + button.width + 4, 0)
  expect(panel.y).toBeCloseTo(button.y, 0)
  const shadow = await pickerPanel(page).evaluate(
    (el) => getComputedStyle(el).boxShadow,
  )
  expect(shadow).not.toBe('none')
  const entries = pickerEntry(page)
  await expect(pickerEntries(page)).toHaveCount(20)
  await expect(pickerEntries(page).nth(1)).toContainText('Image')
  await expect(pickerEntries(page).nth(2)).toContainText('Audio')
  await expect(pickerEntries(page).nth(3)).toContainText('Video')
  await expect(pickerEntries(page).nth(4)).toContainText('Link')
  await expect(pickerEntries(page).nth(5)).toContainText('Embed')
  await expect(pickerEntries(page).nth(6)).toContainText('Term list')
  await expect(pickerEntries(page).nth(7)).toContainText('Gap fill')
  await expect(pickerEntries(page).nth(8)).toContainText('List choice')
  await expect(pickerEntries(page).nth(9)).toContainText(
    'Gap fill with a word box',
  )
  await expect(pickerEntries(page).nth(10)).toContainText('Multiple choice')
  await expect(pickerEntries(page).nth(11)).toContainText('True or false')
  await expect(pickerEntries(page).nth(12)).toContainText('Number answer')
  await expect(pickerEntries(page).nth(13)).toContainText('Written answer')
  await expect(pickerEntries(page).nth(14)).toContainText('Matching')
  await expect(pickerEntries(page).nth(15)).toContainText('Ordering')
  await expect(pickerEntries(page).nth(16)).toContainText(
    'Sorting into columns',
  )
  await expect(pickerEntries(page).nth(17)).toContainText('Picture labels')
  await expect(pickerEntries(page).nth(18)).toContainText('Voice recording')
  await expect(pickerEntries(page).nth(19)).toContainText('Photo answer')
  await expect(
    pickerList(page).getByRole('list', { name: 'Recorded answers' }),
  ).toContainText('Voice recording')
  await expect(
    pickerList(page).getByRole('list', { name: 'Recorded answers' }),
  ).toContainText('Photo answer')
  await expect(
    pickerList(page).getByRole('list', { name: 'Gaps' }),
  ).toContainText('Gap fill with a word box')
  await expect(
    pickerList(page).getByRole('list', { name: 'Order and match' }),
  ).toContainText('Matching')
  await expect(
    pickerList(page).getByRole('list', { name: 'Order and match' }),
  ).toContainText('Ordering')
  await expect(
    pickerList(page).getByRole('list', { name: 'Order and match' }),
  ).toContainText('Sorting into columns')
  await expect(
    pickerList(page).getByRole('list', { name: 'Order and match' }),
  ).toContainText('Picture labels')
  await expect(
    pickerList(page).getByRole('list', { name: 'Questions' }),
  ).toContainText('Multiple choice')
  await expect(
    pickerList(page).getByRole('list', { name: 'Questions' }),
  ).toContainText('True or false')
  await expect(
    pickerList(page).getByRole('list', { name: 'Questions' }),
  ).toContainText('Number answer')
  await expect(
    pickerList(page).getByRole('list', { name: 'Questions' }),
  ).toContainText('Written answer')
  await expect(
    pickerList(page).getByRole('list', { name: 'Material' }),
  ).toContainText('Image')
  await expect(
    pickerList(page).getByRole('list', { name: 'Material' }),
  ).toContainText('Audio')
  await expect(
    pickerList(page).getByRole('list', { name: 'Material' }),
  ).toContainText('Video')
  await expect(
    pickerList(page).getByRole('list', { name: 'Material' }),
  ).toContainText('Link')
  await expect(
    pickerList(page).getByRole('list', { name: 'Material' }),
  ).toContainText('Embed')
  await expect(
    pickerList(page).getByRole('list', { name: 'Material' }),
  ).toContainText('Term list')
  await expect(entries).toContainText('Theory')
  await expect(entries).toContainText('Explanation or text to read.')
  await expect(entries.locator('svg')).toBeVisible()
  await expect(entries).toBeFocused()
  const ring = await entries.evaluate((el) => {
    const style = getComputedStyle(el)
    return {
      style: style.outlineStyle,
      width: style.outlineWidth,
      offset: style.outlineOffset,
    }
  })
  expect(ring).toEqual({ style: 'solid', width: '2px', offset: '-2px' })
})

test('[web-content-items/R2-S3] The popover flips up near the bottom edge: its bottom edge is level with the button and it stays inside the viewport', async ({
  page,
}) => {
  // the panel (nine entries: 650.5 px measured on macOS, 583.75 with eight; ten entries about
  // 70 px more) must fit the viewport with its inset, or it would scroll inside and not sit
  // level with the button (#766, ui-item-reorder: raised from 700 by 70, the ninth entry's
  // 66.8 px; ui-item-sort: raised by 70 again; ui-item-word-box: raised by 70 again;
  // ui-item-video: the twelfth entry adds 49 px, about 888 px on Linux, and the level edges need
  // at most the height - 28, so raised from 910 to 960; ui-item-link: the thirteenth entry, about
  // 937 px on Linux, so raised to 1010; ui-item-embed: the fourteenth entry, 928 px on macOS and
  // about 1004 px on Linux, so raised to 1080; ui-item-label-pictures: the fifteenth entry adds
  // 49 px, 976 px on macOS and about 1053 on Linux, which needs a height of 1053 + 28 = 1081:
  // raised to 1150, 69 px to spare; ui-image: the sixteenth entry adds about 49 px, raised by
  // 80 to 1230; ui-item-audio: the seventeenth entry adds 67 px (measured, its description wraps to two lines; the panel is 1084 px on macOS), raised by 80 to 1310; ui-item-voice-recording: the eighteenth entry and the fifth group label, raised by 160 to 1470, with a margin for Linux fonts; ui-item-photo-answer: the nineteenth entry adds about 67 px, raised by 100 to 1570)
  // ui-term-list: the twentieth entry, "Term list" (this course has no target language), so raised by 70
  const viewportHeight = 1640
  await page.setViewportSize({ width: 1280, height: viewportHeight })
  await openLesson(page, manyItems(30))
  const add = addOf(page)
  await add.evaluate((el) => {
    const bottom = el.getBoundingClientRect().bottom
    window.scrollBy(0, bottom - (window.innerHeight - 20))
  })
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0)
  await add.click()
  const button = await box(add)
  const panel = await box(pickerPanel(page))
  expect(panel.y + panel.height).toBeCloseTo(button.y + button.height, 0)
  expect(panel.x).toBeCloseTo(button.x + button.width + 4, 0)
  expect(panel.y).toBeGreaterThanOrEqual(8)
  expect(panel.y + panel.height).toBeLessThanOrEqual(viewportHeight - 8 + 1)
  await expect(pickerEntry(page)).toBeFocused()
})

test('[web-content-items/R2-S6] The popover closes when "Add item" scrolls out of the visible area, focus on "Add item", the page not scrolled back', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 500 })
  await openLesson(page, manyItems(12))
  const add = addOf(page)
  await add.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await add.click()
  await expect(pickerList(page)).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(pickerList(page)).toHaveCount(0)
  await expect(add).toHaveAttribute('aria-expanded', 'false')
  await expect(add).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

test('[web-content-items/R2-S4] The wheel and Tab reach the last entry of a panel taller than the window', async ({
  page,
  browserName,
  isMobile,
}) => {
  await page.route('**/api/teacher/media/limits', (route) =>
    route.fulfill({
      json: {
        image: { maxBytes: 10485760, types: ['image/png'] },
        audio: { maxBytes: 1, types: ['audio/mpeg'] },
        usedBytes: 0,
        quotaBytes: 1073741824,
      },
    }),
  )
  await page.setViewportSize({ width: 1280, height: 800 })
  await openLesson(page, [item('i1', 'Hello', 1)])
  await addOf(page).click()
  const panel = pickerPanel(page)
  const last = pickerEntries(page).last()
  const scrolled = () => panel.evaluate((element) => element.scrollTop)
  const inPanel = async () => {
    await expect(last).toBeInViewport({ ratio: 1 })
    const [entry, frame] = [await box(last), await box(panel)]
    expect(entry.y).toBeGreaterThanOrEqual(frame.y)
    expect(entry.y + entry.height).toBeLessThanOrEqual(frame.y + frame.height)
  }
  await expect(pickerEntry(page)).toBeFocused()
  // the panel is taller than the window: the last entry starts below its lower edge
  expect(
    await panel.evaluate(
      (element) => element.scrollHeight - element.clientHeight,
    ),
  ).toBeGreaterThan(0)
  const count = await pickerEntries(page).count()
  for (let at = 1; at < count; at += 1) {
    await page.keyboard.press(tabKey(browserName))
  }
  await expect(last).toBeFocused()
  await inPanel()
  // mobile WebKit has no mouse wheel: the rest is the desktop's pointer
  if (isMobile && browserName === 'webkit') return

  await page.keyboard.press('Escape')
  await addOf(page).click()
  await expect.poll(scrolled).toBe(0)
  const frame = await box(panel)
  await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height / 2)
  await expect
    .poll(async () => {
      await page.mouse.wheel(0, 200)
      return panel.evaluate(
        (element) =>
          element.scrollHeight - element.clientHeight - element.scrollTop,
      )
    })
    .toBeLessThan(1)
  await inPanel()
  // a resize places the panel again and keeps where it was scrolled to
  await page.setViewportSize({ width: 1280, height: 780 })
  await expect.poll(async () => (await box(panel)).height).toBeLessThan(780)
  await settle(page)
  expect(await scrolled()).toBeGreaterThan(0)
  await last.evaluate((element) => element.scrollIntoView({ block: 'nearest' }))
  const entry = await box(last)
  // the last entry is now "Photo answer", which a pick creates at once: the click sends
  // the create (it was "Voice recording", which creates at once too, and before it "Picture
  // labels", which opened its draft)
  const created = page.waitForRequest(
    (request) =>
      request.method() === 'POST' &&
      request.url().includes('/items') &&
      (request.postData() ?? '').includes('"type":"photo-answer"'),
  )
  await page.mouse.click(entry.x + entry.width / 2, entry.y + entry.height / 2)
  await created
})

test('[web-content-items/R2-S8] Escape closes the popover and focus returns to "Add item"', async ({
  page,
}) => {
  await openLesson(page, [item('i1', 'Hello', 1)])
  await addOf(page).click()
  await expect(pickerEntry(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(pickerList(page)).toHaveCount(0)
  await expect(addOf(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(addOf(page)).toBeFocused()
})

test('[web-content-items/R2-S9] Tab out of the popover closes it and focus goes on to the next control; Shift+Tab ends on "Add item"', async ({
  page,
  browserName,
}) => {
  await openLesson(page, [item('i1', 'Hello', 1)])
  const key = tabKey(browserName)
  const shiftKey = key === 'Tab' ? 'Shift+Tab' : 'Alt+Shift+Tab'
  await addOf(page).click()
  await expect(pickerEntry(page)).toBeFocused()
  // the Tabs move in turn to "Image", "Audio", "Video", "Link", "Embed", "Term list", "Gap fill", "List choice", "Gap fill with a word box",
  // "Multiple choice", "True or false", "Number answer", "Written answer", "Matching", "Ordering",
  // "Sorting into columns", "Picture labels", "Voice recording" and "Photo answer" with the panel open, the next one leaves it
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(1)).toBeFocused()
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(2)).toBeFocused()
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(3)).toBeFocused()
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(4)).toBeFocused()
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(5)).toBeFocused()
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(6)).toBeFocused()
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(7)).toBeFocused()
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(8)).toBeFocused()
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(9)).toBeFocused()
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(10)).toBeFocused()
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(11)).toBeFocused()
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(12)).toBeFocused()
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(13)).toBeFocused()
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(14)).toBeFocused()
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(15)).toBeFocused()
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(16)).toBeFocused()
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(17)).toBeFocused()
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(18)).toBeFocused()
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(19)).toBeFocused()
  await page.keyboard.press(key)
  await expect(pickerList(page)).toHaveCount(0)
  // the next control after the panel: the empty part's "Delete", never <body>
  await expect(
    page.getByRole('button', { name: 'Delete: Dialogues' }),
  ).toBeFocused()
  await addOf(page).click()
  await expect(pickerEntry(page)).toBeFocused()
  await page.keyboard.press(shiftKey)
  await expect(pickerList(page)).toHaveCount(0)
  await expect(addOf(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(addOf(page)).toBeFocused()
})

test('[web-content-items/R2-S10] A press on a row closes the popover and also selects the row; a press on blank space closes it and sends nothing', async ({
  page,
}) => {
  const requests: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST') requests.push(request.url())
  })
  // tall enough for the panel to open below the button, off the rows above it
  // (#766, ui-item-reorder: raised from 1000 by 70, the ninth entry's 66.8 px; ui-item-sort:
  // raised by 70 again; ui-item-word-box: the eleventh entry, raised by 70 again; ui-item-link: the thirteenth, by 70, and by 30 more to 1310, as in R2-S2, for Linux fonts; ui-item-embed: the
  // fourteenth, raised by 70; ui-item-label-pictures: the
  // fifteenth, raised to 1440 as in R2-S2; ui-image: the sixteenth, to 1520; ui-item-audio: the seventeenth entry adds 67 px (measured, its description wraps to two lines; the panel is 1084 px on macOS), to 1600; ui-item-voice-recording: the eighteenth entry and the fifth group label, to 1760)
  // ui-item-photo-answer: the nineteenth entry adds about 67 px, so raised by 100 to 1860
  // ui-term-list: the twentieth entry, "Term list" (this course has no target language), so raised by 70
  await page.setViewportSize({ width: 1280, height: 1930 })
  await openLesson(page, [item('i1', 'Hello', 1), item('i2', 'Goodbye', 2)])
  await addOf(page).click()
  await expect(pickerList(page)).toBeVisible()
  await rowsOf(page).nth(1).click()
  await expect(pickerList(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\?item=i2$/)
  await expect(rowsOf(page).nth(1)).toBeFocused()
  await expect(rowsOf(page).nth(1)).toHaveAttribute('aria-current', 'true')

  await addOf(page).click()
  await expect(pickerList(page)).toBeVisible()
  await page
    .getByRole('heading', { level: 1 })
    .click({ position: { x: 2, y: 2 } })
  await expect(pickerList(page)).toHaveCount(0)
  await expect(addOf(page)).toHaveAttribute('aria-expanded', 'false')
  expect(requests).toEqual([])
})

test('[web-content-items/R2-S11] Pressing "Add item" again closes the popover and focus stays on "Add item"', async ({
  page,
}) => {
  await openLesson(page, [item('i1', 'Hello', 1)])
  const add = addOf(page)
  await add.click()
  await expect(pickerList(page)).toBeVisible()
  await add.click()
  await expect(pickerList(page)).toHaveCount(0)
  await expect(add).toHaveAttribute('aria-expanded', 'false')
  await expect(add).toBeFocused()
})

test('[web-content-items/R2-S12] Only one picker is open at a time: opening the second closes the first and focuses its entry', async ({
  page,
}) => {
  await openLesson(page, [item('i1', 'Hello', 1)])
  await addOf(page, 'p1').click()
  await expect(addOf(page, 'p1')).toHaveAttribute('aria-expanded', 'true')
  await addOf(page, 'p2').click()
  await expect(addOf(page, 'p1')).toHaveAttribute('aria-expanded', 'false')
  await expect(addOf(page, 'p2')).toHaveAttribute('aria-expanded', 'true')
  await expect(pickerList(page)).toHaveCount(1)
  await expect(
    part(page, 'p2').getByRole('list', { name: 'Item type' }),
  ).toBeVisible()
  await expect(pickerEntry(page)).toBeFocused()
})

test('[web-content-items/R2-S20] Keyboard: Tab to "Add item", Enter opens with focus on the entry, the next Tab closes it and moves on', async ({
  page,
  browserName,
}) => {
  await openLesson(page, [item('i1', 'Hello', 1), item('i2', 'Goodbye', 2)])
  const key = tabKey(browserName)
  await rowsOf(page).nth(1).focus()
  await page.keyboard.press(key)
  await expect(addOf(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(pickerEntry(page)).toBeFocused()
  // the panel follows the button in the DOM: the next Tabs move to "Image", "Audio", "Video", "Link", "Embed", "Term list", "Gap fill", "List choice",
  // "Gap fill with a word box", "Multiple choice", "True or false", "Number answer", "Written answer", "Matching", "Ordering", "Sorting into columns" "Picture labels", "Voice recording" and "Photo answer", the one after it, from the last entry, leaves the panel
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(1)).toBeFocused()
  await expect(pickerList(page)).toHaveCount(1)
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(2)).toBeFocused()
  await expect(pickerList(page)).toHaveCount(1)
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(3)).toBeFocused()
  await expect(pickerList(page)).toHaveCount(1)
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(4)).toBeFocused()
  await expect(pickerList(page)).toHaveCount(1)
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(5)).toBeFocused()
  await expect(pickerList(page)).toHaveCount(1)
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(6)).toBeFocused()
  await expect(pickerList(page)).toHaveCount(1)
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(7)).toBeFocused()
  await expect(pickerList(page)).toHaveCount(1)
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(8)).toBeFocused()
  await expect(pickerList(page)).toHaveCount(1)
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(9)).toBeFocused()
  await expect(pickerList(page)).toHaveCount(1)
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(10)).toBeFocused()
  await expect(pickerList(page)).toHaveCount(1)
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(11)).toBeFocused()
  await expect(pickerList(page)).toHaveCount(1)
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(12)).toBeFocused()
  await expect(pickerList(page)).toHaveCount(1)
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(13)).toBeFocused()
  await expect(pickerList(page)).toHaveCount(1)
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(14)).toBeFocused()
  await expect(pickerList(page)).toHaveCount(1)
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(15)).toBeFocused()
  await expect(pickerList(page)).toHaveCount(1)
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(16)).toBeFocused()
  await expect(pickerList(page)).toHaveCount(1)
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(17)).toBeFocused()
  await expect(pickerList(page)).toHaveCount(1)
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(18)).toBeFocused()
  await expect(pickerList(page)).toHaveCount(1)
  await page.keyboard.press(key)
  await expect(pickerEntries(page).nth(19)).toBeFocused()
  await expect(pickerList(page)).toHaveCount(1)
  await page.keyboard.press(key)
  await expect(pickerList(page)).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Delete: Dialogues' }),
  ).toBeFocused()
  await addOf(page).focus()
  await page.keyboard.press('Space')
  await expect(pickerEntry(page)).toBeFocused()
})

test('[web-content-items/R2-S22] The popover follows its button while the page scrolls by 40px and when the window is resized', async ({
  page,
}) => {
  // (#766, ui-item-reorder: raised from 1000 by 70, the ninth entry's 66.8 px; ui-item-sort:
  // raised by 70 again; ui-item-word-box: the eleventh entry, raised by 70 again; ui-item-link: the thirteenth, by 70, and by 30 more to 1310, as in R2-S2, for Linux fonts; ui-item-embed: the
  // fourteenth, raised by 70; ui-item-label-pictures: the
  // fifteenth, raised to 1440 as in R2-S2; ui-image: the sixteenth, to 1520; ui-item-audio: the seventeenth entry adds 67 px (measured, its description wraps to two lines; the panel is 1084 px on macOS), to 1600; ui-item-voice-recording: the eighteenth entry and the fifth group label, to 1760)
  // ui-item-photo-answer: the nineteenth entry adds about 67 px, so raised by 100 to 1860
  // ui-term-list: the twentieth entry, "Term list" (this course has no target language), so raised by 70
  await page.setViewportSize({ width: 1280, height: 1930 })
  await openLesson(page, manyItems(40))
  const add = addOf(page)
  await add.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await add.click()
  await expect(pickerList(page)).toBeVisible()
  const before = await box(pickerPanel(page))
  // the button sits at the end of a long list, so the page scrolls up by 40 (the panel is
  // taller with ten entries and needs the room below it)
  await page.evaluate(() => window.scrollBy(0, -40))
  await expect(pickerList(page)).toBeVisible()
  await expect
    .poll(async () => (await box(pickerPanel(page))).y)
    .toBeCloseTo(before.y + 40, 0)
  const button = await box(add)
  expect((await box(pickerPanel(page))).x).toBeCloseTo(
    button.x + button.width + 4,
    0,
  )
  // 1600 (1440 before ui-item-voice-recording) and not lower: "Add item" must stay in view (the
  // GIVEN of R2-S22), since a scroll while it is out of view closes the panel
  // ui-item-photo-answer: the nineteenth entry adds about 67 px, so raised by 100 to 1700
  // ui-term-list: the twentieth entry, "Term list" (this course has no target language), so raised by 70
  await page.setViewportSize({ width: 1100, height: 1770 })
  // wait for "Add item" to move as the tree leaves; until then the gap is still the old one
  await expect.poll(async () => (await box(add)).x).toBeLessThan(button.x)
  await expect(add).toBeInViewport()
  await expect(pickerList(page)).toBeVisible()
  await expect.poll(() => pickerGap(page)).toBe(4)
})

test('[web-content-items/R2-S22] With nothing to scroll the popover is placed again when the lesson tree leaves and returns', async ({
  page,
}) => {
  // no scroll event can happen, so only the resize itself can place the panel
  const expectNothingToScroll = async () =>
    expect(
      await page.evaluate(
        () =>
          window.scrollY === 0 &&
          document.documentElement.scrollHeight <= window.innerHeight,
      ),
    ).toBe(true)

  // ui-item-photo-answer: the nineteenth entry adds about 67 px, so raised by 100 to 1640
  // ui-term-list: the twentieth entry, "Term list" (this course has no target language), so raised by 70
  await page.setViewportSize({ width: 1280, height: 1710 })
  await openLesson(page, manyItems(2))
  await addOf(page).click()
  await expect(pickerList(page)).toBeVisible()
  await expectNothingToScroll()
  await expect.poll(() => pickerGap(page)).toBe(4)
  const buttonX = async () => (await box(addOf(page))).x
  const wideX = await buttonX()

  // below 80rem the tree leaves the layout and "Add item" moves without changing size; the
  // wait is for that move, since until then the gap is still the old, right one
  // ui-item-photo-answer: the nineteenth entry adds about 67 px, so raised by 100 to 1640
  // ui-term-list: the twentieth entry, "Term list" (this course has no target language), so raised by 70
  await page.setViewportSize({ width: 1100, height: 1710 })
  await expect.poll(buttonX).toBeLessThan(wideX)
  await expect(pickerList(page)).toBeVisible()
  await expectNothingToScroll()
  await expect.poll(() => pickerGap(page)).toBe(4)

  // ui-item-photo-answer: the nineteenth entry adds about 67 px, so raised by 100 to 1640
  // ui-term-list: the twentieth entry, "Term list" (this course has no target language), so raised by 70
  await page.setViewportSize({ width: 1280, height: 1710 })
  await expect.poll(buttonX).toBe(wideX)
  await expect(pickerList(page)).toBeVisible()
  await expectNothingToScroll()
  await expect.poll(() => pickerGap(page)).toBe(4)
})

test('[web-content-items/R2-S25] Crossing 64rem with the panel open closes it, popover to inline and inline to popover, focus on "Add item"', async ({
  page,
}) => {
  await openLesson(page, [item('i1', 'Hello', 1)])
  await page.setViewportSize({ width: 1100, height: 800 })
  await addOf(page).click()
  await expect(pickerList(page)).toBeVisible()
  await page.setViewportSize({ width: 1000, height: 800 })
  await expect(pickerList(page)).toHaveCount(0)
  await expect(addOf(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(addOf(page)).toBeFocused()
  // 1000 px is 62.5rem: below 64rem the panel is the inline one
  await addOf(page).click()
  await expect(pickerList(page)).toBeVisible()
  await expect(pickerPanel(page)).toHaveCSS('position', 'static')
  await page.setViewportSize({ width: 1100, height: 800 })
  await expect(pickerList(page)).toHaveCount(0)
  await expect(addOf(page)).toBeFocused()
})

// ---- Add an item (task 7.1): the create request of the picker ----

const itemsUrl = (partId: string) =>
  `**/api/teacher/courses/c1/lessons/l1/parts/${partId}/items`

const problemOf = (status: number, code: string) => ({
  status,
  contentType: 'application/problem+json',
  body: JSON.stringify({ status, code }),
})

// What the backend answers to a create: the item at the end of the part, with the text sent.
const created = (position: number, id = `i${position}`) =>
  item(id, 'Theory text goes here.', position)

// A promise that opens when `release()` is called: a held create answers after it.
function gate() {
  let release!: () => void
  const opened = new Promise<void>((resolve) => (release = resolve))
  return { opened, release }
}

// Answers the `POST`s of a part with `answer`; returns the bodies it received. Other
// methods go on to the routes of `mockLesson`.
async function mockCreate(
  page: Page,
  answer: (route: Route, count: number) => Promise<void> | void,
  partId = 'p1',
) {
  const bodies: unknown[] = []
  await page.route(itemsUrl(partId), async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    bodies.push(route.request().postDataJSON())
    await answer(route, bodies.length)
  })
  return bodies
}

// The requests that change something, from now on.
function trackWrites(page: Page) {
  const writes: string[] = []
  page.on('request', (request) => {
    if (request.method() !== 'GET') {
      writes.push(`${request.method()} ${new URL(request.url()).pathname}`)
    }
  })
  return writes
}

// The first entry, "Theory", of the picker named `label` (it holds two).
const pickerOf = (page: Page, label = en.items.picker.label) =>
  page.getByRole('list', { name: label }).getByRole('button').first()

const hiddenStatus = (page: Page) =>
  page.getByRole('status').filter({ hasText: en.items.created })

test('[web-content-items/R2-S13] Picking Theory sends the placeholder and the pressed entry reads "Adding…", busy, with its width kept and every entry disabled', async ({
  page,
}) => {
  await openLesson(page, [item('i1', 'Hello', 1)])
  const held = gate()
  const bodies = await mockCreate(page, async (route) => {
    await held.opened
    await route.fulfill({ status: 201, json: created(2) })
  })
  await addOf(page).click()
  const entry = pickerOf(page)
  const before = await box(entry)
  await entry.click()

  await expect(entry).toContainText(en.items.adding)
  await expect(entry).toHaveAttribute('aria-busy', 'true')
  await expect(entry).toBeDisabled()
  // every entry is disabled, "Image", "Audio", "Video", "Link", "Embed", "Term list", "Gap fill", "List choice", "Gap fill with a word box", "Multiple choice", "True or false", "Number answer", "Written answer", "Matching", "Ordering", "Sorting into columns", "Picture labels", "Voice recording" and "Photo answer" too
  await expect(pickerEntries(page).nth(1)).toBeDisabled()
  await expect(pickerEntries(page).nth(2)).toBeDisabled()
  await expect(pickerEntries(page).nth(3)).toBeDisabled()
  await expect(pickerEntries(page).nth(4)).toBeDisabled()
  await expect(pickerEntries(page).nth(5)).toBeDisabled()
  await expect(pickerEntries(page).nth(6)).toBeDisabled()
  await expect(pickerEntries(page).nth(7)).toBeDisabled()
  await expect(pickerEntries(page).nth(8)).toBeDisabled()
  await expect(pickerEntries(page).nth(9)).toBeDisabled()
  await expect(pickerEntries(page).nth(10)).toBeDisabled()
  await expect(pickerEntries(page).nth(11)).toBeDisabled()
  await expect(pickerEntries(page).nth(12)).toBeDisabled()
  await expect(pickerEntries(page).nth(13)).toBeDisabled()
  await expect(pickerEntries(page).nth(14)).toBeDisabled()
  await expect(pickerEntries(page).nth(15)).toBeDisabled()
  await expect(pickerEntries(page).nth(16)).toBeDisabled()
  await expect(pickerEntries(page).nth(17)).toBeDisabled()
  await expect(pickerEntries(page).nth(18)).toBeDisabled()
  await expect(pickerEntries(page).nth(19)).toBeDisabled()
  await expect(pickerList(page)).toBeVisible()
  await expect(addOf(page)).toHaveAttribute('aria-expanded', 'true')
  expect((await box(entry)).width).toBeCloseTo(before.width, 0)
  expect(bodies).toStrictEqual([
    { type: 'theory', payload: { text: en.items.placeholder.theory } },
  ])
  held.release()
  await expect(pickerList(page)).toHaveCount(0)
})

test('[web-content-items/R2-S13] In Russian the placeholder is sent in Russian and the pressed entry reads «Добавление…»', async ({
  page,
}) => {
  await openLesson(page, [item('i1', 'Hello', 1)])
  await useRussianUi(page)
  const held = gate()
  const bodies = await mockCreate(page, async (route) => {
    await held.opened
    await route.fulfill({ status: 201, json: created(2) })
  })
  await page.getByRole('button', { name: ru.items.add }).first().click()
  const entry = pickerOf(page, ru.items.picker.label)
  await entry.click()

  await expect(entry).toContainText(ru.items.adding)
  await expect(entry).toHaveAttribute('aria-busy', 'true')
  await expect(entry).toBeDisabled()
  expect(bodies).toStrictEqual([
    { type: 'theory', payload: { text: ru.items.placeholder.theory } },
  ])
  held.release()
  await expect(
    page.getByRole('list', { name: ru.items.picker.label }),
  ).toHaveCount(0)
})

test('[web-content-items/R2-S14] A created item is appended last, selected by replacing the entry, shown in the pane with its form and focus on its Title field, counted and announced', async ({
  page,
}) => {
  await openLesson(page, [item('i1', 'Hello', 1), item('i2', 'Goodbye', 2)])
  await mockCreate(page, (route) =>
    route.fulfill({ status: 201, json: created(3) }),
  )
  const entries = await page.evaluate(() => history.length)
  await addOf(page).click()
  await pickerEntry(page).click()

  await expect(pickerList(page)).toHaveCount(0)
  await expect(rowsOf(page)).toHaveCount(3)
  await expect(rowsOf(page).nth(2)).toContainText('Theory text goes here.')
  await expect(rowsOf(page).nth(2)).toHaveAttribute('aria-current', 'true')
  await expect(part(page, 'p1').getByText(/^3\sitems$/)).toBeVisible()
  await expect(page).toHaveURL(/\?item=i3$/)
  expect(await page.evaluate(() => history.length)).toBe(entries)
  await expect(
    pane(page).getByText('Item 3 of 3 in “Vocabulary”'),
  ).toBeVisible()
  // the empty Title field, the placeholder text in the textarea and the note "Saved"
  const titleField = pane(page).getByRole('textbox', {
    name: en.items.editor.titleLabel,
  })
  await expect(titleField).toHaveValue('')
  await expect(
    pane(page).getByRole('textbox', {
      name: en.items.theory.textLabel,
      exact: true,
    }),
  ).toHaveValue('Theory text goes here.')
  await expect(pane(page).locator('footer p')).toHaveText(
    en.items.editor.note.saved,
  )
  await expect(titleField).toBeFocused()
  // announced by a visually hidden status, with no visible success banner
  await expect(hiddenStatus(page)).toHaveText(en.items.created)
  await expect(hiddenStatus(page)).toHaveCSS('position', 'absolute')
  expect(
    (await box(hiddenStatus(page).locator('xpath=.'))).width,
  ).toBeLessThanOrEqual(1)
  await expect(page.getByText(en.items.created)).toHaveCount(1)
})

test('[web-content-structure/R9-S24] The part of an added item shows its actions, and it stays shown while a row of another part is chosen', async ({
  page,
}) => {
  const titles = ['Vocabulary', 'Dialogues', 'Quiz']
  await openParts(page, three)
  await mockCreate(page, (route) =>
    route.fulfill({ status: 201, json: created(3, 'p1-i3') }),
  )
  expect(await shownHeads(page, titles)).toEqual([])

  await addOf(page).click()
  await pickerEntry(page).click()

  await expect(pickerList(page)).toHaveCount(0)
  await expect(headButton(page, 'Rename', 'Vocabulary')).toBeVisible()
  await expect(headButton(page, 'Down', 'Vocabulary')).toBeVisible()
  expect(await shownHeads(page, titles)).toEqual(['Vocabulary'])
  // another part's row is chosen: the part of the last action keeps its head
  await firstRowOf(page, 'Dialogues').click()
  await expect(page).toHaveURL(/\?item=p2-i1$/)
  await expect
    .poll(() => shownHeads(page, titles))
    .toEqual(['Vocabulary', 'Dialogues'])
})

test('[web-content-items/R2-S16] A failed create (500, no answer) keeps the panel open with a banner under the entry, focus on the pressed entry, and adds no row', async ({
  page,
}) => {
  await openLesson(page, [item('i1', 'Hello', 1)])
  // a create answered 404 reloads the parts list (R2-S27)
  const modes = ['500', 'network'] as const
  const bodies = await mockCreate(page, (route, count) => {
    const mode = modes[count - 1]
    if (mode === 'network') return route.abort('failed')
    return route.fulfill(problemOf(500, 'INTERNAL_ERROR'))
  })
  await addOf(page).click()
  const entry = pickerEntry(page)
  for (const [index, mode] of modes.entries()) {
    await entry.click()
    const banner = pickerPanel(page).getByRole('alert')
    await expect(banner, mode).toHaveText(en.errors.generic)
    await expect(pickerList(page)).toBeVisible()
    await expect(entry).toBeEnabled()
    await expect(entry).not.toHaveAttribute('aria-busy', 'true')
    await expect(entry).toBeFocused()
    await expect(addOf(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(rowsOf(page)).toHaveCount(1)
    await expect(part(page, 'p1').getByText(/^1\sitem$/)).toBeVisible()
    expect(bodies).toHaveLength(index + 1)
    // the banner never touches the entry: one inline space below it
    const gap =
      (await box(banner)).y - ((await box(entry)).y + (await box(entry)).height)
    expect(gap, mode).toBeGreaterThanOrEqual(8)
    // inside the panel
    const panel = await box(pickerPanel(page))
    const inner = await box(banner)
    expect(inner.x).toBeGreaterThanOrEqual(panel.x)
    expect(inner.x + inner.width).toBeLessThanOrEqual(panel.x + panel.width + 1)
  }
})

test('[web-content-items/R2-S17] The item limit is a banner in the picker against the real backend: panel open, focus on the entry, a second press asks again, 50 items stay', async ({
  page,
  playwright,
  baseURL,
}) => {
  const lesson = await realLesson(
    page,
    playwright,
    baseURL,
    ['Vocabulary'],
    false,
  )
  await postItems(page, lesson.itemsPath(0), 50)
  await lesson.open()
  await expect(rowsOf(page)).toHaveCount(50)
  const posts: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(request.url())
  })

  await page.getByRole('button', { name: en.items.add }).click()
  const entry = pickerEntry(page)
  await entry.click()

  const banner = pickerPanel(page).getByRole('alert')
  await expect(banner).toHaveText(en.errors.ITEM_LIMIT_REACHED)
  await expect(pickerList(page)).toBeVisible()
  await expect(entry).toBeFocused()
  await entry.click()
  await expect(banner).toHaveText(en.errors.ITEM_LIMIT_REACHED)
  await expect(entry).toBeFocused()
  expect(posts).toHaveLength(2)
  await expect(rowsOf(page)).toHaveCount(50)
  await expect(page.getByText(/^50\sitems$/)).toBeVisible()
})

test('[web-content-items/R2-S23] While a create runs Escape, a press on blank space, "Add item" and Tab leave the panel open and send nothing more; it closes only on success', async ({
  page,
  browserName,
}) => {
  await openLesson(page, [item('i1', 'Hello', 1)])
  const held = gate()
  const bodies = await mockCreate(page, async (route) => {
    await held.opened
    await route.fulfill({ status: 201, json: created(2) })
  })
  await addOf(page).click()
  await pickerEntry(page).click()
  await expect(pickerEntry(page)).toBeDisabled()

  await page.keyboard.press('Escape')
  await expect(pickerList(page)).toBeVisible()
  await page
    .getByRole('heading', { level: 1 })
    .click({ position: { x: 2, y: 2 } })
  await expect(pickerList(page)).toBeVisible()
  await addOf(page).click()
  await expect(pickerList(page)).toBeVisible()
  await expect(addOf(page)).toHaveAttribute('aria-expanded', 'true')
  await addOf(page).focus()
  await page.keyboard.press(tabKey(browserName))
  await expect(pickerList(page)).toBeVisible()
  await expect(addOf(page)).toHaveAttribute('aria-expanded', 'true')
  expect(bodies).toHaveLength(1)

  held.release()
  await expect(pickerList(page)).toHaveCount(0)
  await expect(rowsOf(page)).toHaveCount(2)
})

test('[web-content-items/R2-S23] A locked panel whose button scrolled out stays open, and a failure brings it back into view with focus on the pressed entry', async ({
  page,
}) => {
  // the panel with its banner must fit the viewport (eight entries: 584 px, 662 px with the
  // banner, which left no room at 800, measured on macOS; more on Linux fonts; nine entries:
  // 728.9 px with the banner, measured on macOS) (#766, ui-item-reorder: raised from 900 by 70,
  // the ninth entry's 66.8 px; ui-item-sort: raised by 70 again; ui-item-word-box: raised by 70 again; ui-item-link: by 70 again;
  // ui-item-label-pictures: the fifteenth entry, by 70; ui-image: the sixteenth, by 80; ui-item-audio: the seventeenth entry adds 67 px (measured, its description wraps to two lines; the panel is 1084 px on macOS), by 80)
  // ui-item-photo-answer: the nineteenth entry adds about 67 px, so raised by 100 to 1510
  // ui-term-list: the twentieth entry, "Term list" (this course has no target language), so raised by 70
  await page.setViewportSize({ width: 1280, height: 1580 })
  await openLesson(page, manyItems(30))
  const held = gate()
  await mockCreate(page, async (route) => {
    await held.opened
    await route.fulfill(problemOf(500, 'INTERNAL_ERROR'))
  })
  const add = addOf(page)
  await add.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await add.click()
  await pickerEntry(page).click()
  await expect(pickerEntry(page)).toBeDisabled()

  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(add).not.toBeInViewport()
  await expect(add).toHaveAttribute('aria-expanded', 'true')
  await expect(pickerList(page)).toHaveCount(1)
  await expect(pickerEntry(page)).toContainText(en.items.adding)

  held.release()
  const entry = pickerEntry(page)
  await expect(pickerPanel(page).getByRole('alert')).toBeVisible()
  await expect(entry).toBeFocused()
  await expect(add).toBeInViewport()
  await expect(pickerPanel(page).getByRole('alert')).toBeInViewport()
})

test('[web-content-items/R2-S23] A locked panel survives the window crossing 64rem both ways, takes the placement of the width and stays busy', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 800 })
  await openLesson(page, [item('i1', 'Hello', 1)])
  const held = gate()
  await mockCreate(page, async (route) => {
    await held.opened
    await route.fulfill({ status: 201, json: created(2) })
  })
  await addOf(page).click()
  await pickerEntry(page).click()
  await expect(pickerPanel(page)).toHaveCSS('position', 'fixed')

  await page.setViewportSize({ width: 1000, height: 800 })
  await expect(pickerList(page)).toBeVisible()
  await expect(pickerPanel(page)).toHaveCSS('position', 'static')
  await expect(pickerEntry(page)).toContainText(en.items.adding)
  await expect(addOf(page)).toHaveAttribute('aria-expanded', 'true')

  await page.setViewportSize({ width: 1100, height: 800 })
  await expect(pickerList(page)).toBeVisible()
  await expect(pickerPanel(page)).not.toHaveCSS('position', 'static')
  await expect(pickerEntry(page)).toContainText(en.items.adding)
  held.release()
  await expect(pickerList(page)).toHaveCount(0)
})

test('[web-content-items/R2-S24] A panel reopened after a failure is clean: no banner, the entry idle and enabled, focus on it', async ({
  page,
}) => {
  await openLesson(page, [item('i1', 'Hello', 1)])
  await mockCreate(page, (route) =>
    route.fulfill(problemOf(500, 'INTERNAL_ERROR')),
  )
  await addOf(page).click()
  await pickerEntry(page).click()
  await expect(pickerPanel(page).getByRole('alert')).toBeVisible()
  await expect(pickerEntry(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(pickerList(page)).toHaveCount(0)
  await expect(addOf(page)).toBeFocused()

  await addOf(page).click()

  await expect(pickerList(page)).toBeVisible()
  await expect(pickerPanel(page).getByRole('alert')).toHaveCount(0)
  const entry = pickerEntry(page)
  await expect(entry).toBeEnabled()
  await expect(entry).not.toHaveAttribute('aria-busy', 'true')
  await expect(entry).toContainText('Theory')
  await expect(entry).toBeFocused()
})

// The parts "Vocabulary" (items A and B) and "Dialogues" (one item), B selected, a held create.
async function openBusy(page: Page, query = '?item=i2') {
  await mockLesson(page, [item('i1', 'Item A', 1), item('i2', 'Item B', 2)])
  await page.route(itemsUrl('p2'), (route) =>
    route.fulfill({ json: [item('d1', 'Dialogue one', 1)] }),
  )
  await page.goto(`/teacher/courses/c1/lessons/l1${query}`)
  await expect(
    page.getByRole('list', { name: 'Items in “Dialogues”' }),
  ).toBeVisible()
}

const dialogueRow = (page: Page) =>
  page
    .getByRole('list', { name: 'Items in “Dialogues”' })
    .getByRole('button')
    .first()

async function pressWhileBusy(page: Page) {
  const heads = [
    'Rename: Vocabulary',
    'Down: Vocabulary',
    'Hide from students: Vocabulary',
    'Delete: Vocabulary',
  ]
  for (const name of heads) {
    await page.getByRole('button', { name, exact: true }).click()
  }
  const editor = editorOf(page)
  await editor.getByRole('button', { name: /^Up:/ }).click()
  await editor.getByRole('button', { name: /^Delete:/ }).click()
  await addOf(page, 'p2').click()
  await page.getByRole('button', { name: en.parts.add }).click()
}

test('[web-content-items/R2-S26] While a create runs every other request is ignored, a row press only selects, and the new item wins over it when the create succeeds', async ({
  page,
}) => {
  // tall enough for the panel to open below the button, off the rows and heads above it
  // (#766, ui-item-reorder: raised from 1000 by 70, the ninth entry's 66.8 px; ui-item-sort:
  // raised by 70 again; ui-item-word-box: the eleventh entry, raised by 70 again;
  // ui-item-video: about 888 px on Linux below a button whose top is at 319 px is 1207, over the
  // 1202 that 1210 leaves, so raised to 1260; ui-item-link: the thirteenth entry adds 49, raised to 1310;
  // ui-item-embed: the fourteenth, raised by 70; ui-item-label-pictures: the
  // fifteenth, raised to 1440 as in R2-S2; ui-image: the sixteenth, to 1520; ui-item-audio: the seventeenth entry adds 67 px (measured, its description wraps to two lines; the panel is 1084 px on macOS), to 1600; ui-item-voice-recording: the eighteenth entry and the fifth group label, to 1760)
  // ui-item-photo-answer: the nineteenth entry adds about 67 px, so raised by 100 to 1860
  // ui-term-list: the twentieth entry, "Term list" (this course has no target language), so raised by 70
  await page.setViewportSize({ width: 1280, height: 1930 })
  await openBusy(page)
  const held = gate()
  const bodies = await mockCreate(page, async (route) => {
    await held.opened
    await route.fulfill({ status: 201, json: created(3) })
  })
  await addOf(page).click()
  await pickerEntry(page).click()
  await expect(pickerEntry(page)).toBeDisabled()
  const writes = trackWrites(page)

  await pressWhileBusy(page)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(pickerList(page)).toHaveCount(1)
  await expect(addOf(page, 'p2')).toHaveAttribute('aria-expanded', 'false')
  expect(writes).toEqual([])
  expect(bodies).toHaveLength(1)

  await dialogueRow(page).click({ position: { x: 8, y: 8 } })
  await expect(page).toHaveURL(/\?item=d1$/)
  await expect(dialogueRow(page)).toHaveAttribute('aria-current', 'true')
  expect(writes).toEqual([])

  held.release()
  await expect(pickerList(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\?item=i3$/)
  await expect(rowsOf(page)).toHaveCount(3)
  // the row, the textarea and the preview box (#119)
  await expect(page.getByText('Theory text goes here.')).toHaveCount(3)
  await expect(rowsOf(page).nth(2)).toHaveAttribute('aria-current', 'true')
  await expect(dialogueRow(page)).not.toHaveAttribute('aria-current', 'true')

  // and in a further run the teacher types in the row's item before the 201 (M26): the new
  // item is placed last and announced but not selected, and the item with unsaved changes
  // stays open with its draft and focus where it was
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await openBusy(page)
  const typedHeld = gate()
  await mockCreate(page, async (route) => {
    await typedHeld.opened
    await route.fulfill({ status: 201, json: created(3) })
  })
  await addOf(page).click()
  await pickerEntry(page).click()
  await expect(pickerEntry(page)).toBeDisabled()
  await dialogueRow(page).click({ position: { x: 8, y: 8 } })
  await expect(page).toHaveURL(/\?item=d1$/)
  const typed = formOf(page)
  await expect(typed.text).toHaveValue('Dialogue one')
  await typed.text.fill('Dialogue one, typed')
  await expect(typed.note).toHaveText(en.items.editor.note.unsaved)

  typedHeld.release()

  await expect(pickerList(page)).toHaveCount(0)
  await expect(rowsOf(page)).toHaveCount(3)
  await expect(hiddenStatus(page)).toHaveText(en.items.created)
  await expect(page).toHaveURL(/\?item=d1$/)
  await expect(dialogueRow(page)).toHaveAttribute('aria-current', 'true')
  await expect(rowsOf(page).nth(2)).not.toHaveAttribute('aria-current', 'true')
  await expect(typed.text).toHaveValue('Dialogue one, typed')
  await expect(typed.text).toBeFocused()
  await expect(typed.note).toHaveText(en.items.editor.note.unsaved)
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // and so in the gone state: B's Save answered 404 with unsaved changes, "Add item" confirmed
  // through "Discard changes?", and text typed in B while the create runs
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  const server = await openConflicting(page)
  const gone = goneOf(page)
  const form = formOf(page)
  await form.text.fill('Hello!')
  deletedElsewhere(server)
  await form.save.click()
  await expect(gone.close).toBeFocused()
  const goneHeld = gate()
  await mockCreate(page, async (route) => {
    await goneHeld.opened
    await route.fulfill({ status: 201, json: created(4, 'n4') })
  })
  await addOf(page).click()
  await discardChangesOf(page, en).click()
  await pickerEntry(page).click()
  await expect(pickerEntry(page)).toBeDisabled()
  await form.text.fill('Hello again')
  await expect(footerNote(page)).toHaveText(en.items.editor.note.unsaved)

  goneHeld.release()

  await expect(pickerList(page)).toHaveCount(0)
  await expect(rowsOf(page)).toHaveCount(4)
  await expect(page).toHaveURL(/\?item=i2$/)
  await expect(gone.banner).toHaveText(en.items.editor.gone.message)
  await expect(form.text).toHaveValue('Hello again')
  await expect(form.text).toBeFocused()
})

test('[web-content-items/R2-S26] When the create fails the row chosen meanwhile stays selected and the banner shows', async ({
  page,
}) => {
  await openBusy(page)
  const held = gate()
  await mockCreate(page, async (route) => {
    await held.opened
    await route.fulfill(problemOf(500, 'INTERNAL_ERROR'))
  })
  await addOf(page).click()
  await pickerEntry(page).click()
  await dialogueRow(page).click({ position: { x: 8, y: 8 } })
  await expect(page).toHaveURL(/\?item=d1$/)

  held.release()

  await expect(pickerPanel(page).getByRole('alert')).toBeVisible()
  await expect(pickerEntry(page)).toBeFocused()
  await expect(page).toHaveURL(/\?item=d1$/)
  await expect(dialogueRow(page)).toHaveAttribute('aria-current', 'true')
  await expect(rowsOf(page)).toHaveCount(2)
})

// ---- Move an item (task 8.1): "Up" and "Down" of the editor head ----

type Row = ReturnType<typeof item>

// A backend that keeps the order of the part "Vocabulary" (A, B, C) and answers the list,
// the move and the reload; `patch` and `list` take over an answer (`list` only after the
// first one, the page's own load).
async function openMovable(
  page: Page,
  options: {
    patch?: (route: Route, apply: () => Row) => Promise<void> | void
    list?: (route: Route, count: number) => Promise<void> | void
    p2?: Row[]
    rows?: Row[]
    query?: string
  } = {},
) {
  const server = {
    rows: options.rows ?? [
      item('i1', 'Item A', 1),
      item('i2', 'Item B', 2),
      item('i3', 'Item C', 3),
    ],
    patches: [] as unknown[],
    lists: 0,
  }
  const numbered = () =>
    server.rows.map((row, index) => ({ ...row, position: index + 1 }))
  await mockLesson(page, [])
  await page.route(itemsUrl('p2'), (route) =>
    route.fulfill({ json: options.p2 ?? [] }),
  )
  await page.route(itemsUrl('p1'), async (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    server.lists++
    if (server.lists > 1 && options.list) {
      return options.list(route, server.lists - 1)
    }
    await route.fulfill({ json: numbered() })
  })
  await page.route(`${itemsUrl('p1')}/*/position`, async (route) => {
    const body = route.request().postDataJSON() as { position: number }
    server.patches.push(body)
    const apply = () => {
      const id = new URL(route.request().url()).pathname.split('/').at(-2)
      const from = server.rows.findIndex((row) => row.id === id)
      const [moved] = server.rows.splice(from, 1)
      server.rows.splice(body.position - 1, 0, moved)
      return numbered()[body.position - 1]
    }
    if (options.patch) return options.patch(route, apply)
    await route.fulfill({ json: apply() })
  })
  await page.goto(
    `/teacher/courses/c1/lessons/l1${options.query ?? '?item=i2'}`,
  )
  await expect(rowsOf(page)).toHaveCount(server.rows.length)
  return server
}

const upOf = (page: Page) =>
  editorOf(page).getByRole('button', { name: /^Up:/ })
const downOf = (page: Page) =>
  editorOf(page).getByRole('button', { name: /^Down:/ })
const moveToOf = (page: Page) =>
  editorOf(page).getByRole('button', { name: /^Move:/ })
const rowTexts = (page: Page) => rowsOf(page).allInnerTexts()
const orderOf = async (page: Page) =>
  (await rowTexts(page)).map((text) => text.match(/Item [ABC]/)?.[0])
const positionLine = (page: Page, text: string) =>
  expect(editorOf(page).getByText(text)).toBeVisible()
const movedStatus = (page: Page, text: string) =>
  page.getByRole('status').filter({ hasText: text })

// The distance in px from the bottom of `above` to the top of `below`.
async function gapBetween(above: Locator, below: Locator) {
  const [first, second] = await Promise.all([
    above.boundingBox(),
    below.boundingBox(),
  ])
  return second!.y - (first!.y + first!.height)
}

test('[web-content-items/R3-S6] "Down" sends the position from the shown index plus one, reloads the list, and the item stays selected with its new position line and the hidden status', async ({
  page,
}) => {
  const server = await openMovable(page)
  const writes = trackWrites(page)

  await downOf(page).click()

  await expect.poll(() => orderOf(page)).toEqual(['Item A', 'Item C', 'Item B'])
  expect(server.patches).toEqual([{ position: 3 }])
  expect(server.lists).toBe(2)
  expect(writes).toEqual([
    'PATCH /api/teacher/courses/c1/lessons/l1/parts/p1/items/i2/position',
  ])
  await expect(rowsOf(page).nth(2)).toHaveAttribute('aria-current', 'true')
  await expect(page).toHaveURL(/\?item=i2$/)
  await positionLine(page, 'Item 3 of 3 in “Vocabulary”')
  await expect(
    movedStatus(page, 'Item moved to position 3 of 3.'),
  ).toBeAttached()
  // the part of the last action keeps its actions
  await expect(headButton(page, 'Rename', 'Vocabulary')).toBeVisible()
})

test('[web-content-items/R3-S7] "Up" sends position 1, the rows read B, A, C and "Up" is disabled, so focus moves to "Down"', async ({
  page,
}) => {
  const server = await openMovable(page)

  await upOf(page).click()

  await expect.poll(() => orderOf(page)).toEqual(['Item B', 'Item A', 'Item C'])
  expect(server.patches).toEqual([{ position: 1 }])
  await positionLine(page, 'Item 1 of 3 in “Vocabulary”')
  await expect(upOf(page)).toBeDisabled()
  await expect(downOf(page)).toBeFocused()
})

test('[web-content-items/R3-S8] After a move to the first position focus goes to "Down", not to the body', async ({
  page,
}) => {
  await openMovable(page)
  await upOf(page).focus()

  await page.keyboard.press('Enter')

  await expect(upOf(page)).toBeDisabled()
  await expect(downOf(page)).toBeFocused()
})

test('[web-content-items/R3-S9] After a move to the last position focus goes to "Up", not to the body', async ({
  page,
}) => {
  await openMovable(page)
  await downOf(page).focus()

  await page.keyboard.press('Enter')

  await expect(downOf(page)).toBeDisabled()
  await expect(upOf(page)).toBeFocused()
})

test('[web-content-items/R3-S10] While a move runs repeated presses, "Delete", "Move" and every "Add item" are ignored and no button is disabled', async ({
  page,
}) => {
  const held = gate()
  const server = await openMovable(page, {
    patch: async (route, apply) => {
      await held.opened
      await route.fulfill({ json: apply() })
    },
  })
  const writes = trackWrites(page)

  await downOf(page).click()
  await downOf(page).click()
  await editorOf(page)
    .getByRole('button', { name: /^Delete:/ })
    .click()
  await moveToOf(page).click()
  await addOf(page, 'p1').click()
  await addOf(page, 'p2').click()

  expect(server.patches).toHaveLength(1)
  await expect(downOf(page)).toBeEnabled()
  await expect(upOf(page)).toBeEnabled()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(pickerList(page)).toHaveCount(0)
  await expect(addOf(page, 'p1')).toHaveAttribute('aria-expanded', 'false')

  held.release()

  await expect(downOf(page)).toBeDisabled()
  // the pressing moved focus to the last control; the answer does not take it back
  await expect(addOf(page, 'p2')).toBeFocused()
  expect(writes).toHaveLength(1)
  // once the list has answered the presses act again
  await addOf(page, 'p1').click()
  await expect(pickerList(page)).toHaveCount(1)
})

test('[web-content-items/R3-S11] A failed move shows an alert eight pixels under the head, requests the list again and keeps focus on "Down"', async ({
  page,
}) => {
  const server = await openMovable(page, {
    patch: (route) => route.fulfill(problemOf(500, 'INTERNAL_ERROR')),
  })

  await downOf(page).click()

  const alert = editorOf(page).getByRole('alert')
  await expect(alert).toHaveText(en.errors.generic)
  await expect.poll(() => server.lists).toBe(2)
  expect(await orderOf(page)).toEqual(['Item A', 'Item B', 'Item C'])
  await expect(downOf(page)).toBeFocused()
  const gap = await alert.evaluate((el) => {
    const above = el.previousElementSibling!.getBoundingClientRect()
    return el.getBoundingClientRect().top - above.bottom
  })
  // `--space-inline` is 8px
  expect(gap).toBe(8)
  // the alert belongs to this move: the next press clears it
  await expect(
    page.getByRole('status').filter({ hasText: 'moved to position' }),
  ).toHaveCount(0)
})

test('[web-content-items/R3-S12] A failed reload after a move keeps the rows, offers "Try again" above them, and "Try again" brings the list and moves focus to "Add item"', async ({
  page,
}) => {
  let failing = true
  const server = await openMovable(page, {
    list: (route) =>
      failing
        ? route.fulfill(problemOf(500, 'INTERNAL_ERROR'))
        : route.fulfill({
            json: [
              item('i1', 'Item A', 1),
              item('i3', 'Item C', 2),
              item('i2', 'Item B', 3),
            ],
          }),
  })

  await downOf(page).click()

  const alert = part(page, 'p1').getByRole('alert')
  await expect(alert).toContainText(en.items.loadFailed)
  expect(server.patches).toEqual([{ position: 3 }])
  expect(await orderOf(page)).toEqual(['Item A', 'Item B', 'Item C'])
  await expect(downOf(page)).toBeFocused()
  const list = page.getByRole('list', { name: 'Items in “Vocabulary”' })
  const gap = await list.evaluate((el) => {
    const notice = el.previousElementSibling!.getBoundingClientRect()
    return el.getBoundingClientRect().top - notice.bottom
  })
  expect(gap).toBe(8)

  failing = false
  await part(page, 'p1').getByRole('button', { name: en.ui.tryAgain }).click()

  await expect(alert).toHaveCount(0)
  expect(await orderOf(page)).toEqual(['Item A', 'Item C', 'Item B'])
  await expect(addOf(page, 'p1')).toBeFocused()
})

test('[web-content-items/R3-S13] An item that is gone when it is moved shows an alert above the rows, leaves the rows, clears the selection and focuses the next row', async ({
  page,
}) => {
  const server = await openMovable(page, {
    patch: (route, apply) => {
      // the backend lost the item
      apply()
      return route.fulfill(problemOf(404, 'NOT_FOUND'))
    },
    list: (route) =>
      route.fulfill({
        json: [item('i1', 'Item A', 1), item('i3', 'Item C', 2)],
      }),
  })

  await downOf(page).click()

  const alert = part(page, 'p1').getByRole('alert')
  await expect(alert).toHaveText(en.items.errors.gone)
  expect(server.lists).toBe(2)
  expect(await orderOf(page)).toEqual(['Item A', 'Item C'])
  await expect(page).not.toHaveURL(/item=/)
  await expect(pane(page)).toContainText(en.items.editor.empty)
  await expect(rowsOf(page).nth(1)).toBeFocused()
  const list = page.getByRole('list', { name: 'Items in “Vocabulary”' })
  expect(await gapBetween(alert, list)).toBe(8)
  // the part of the last action stays revealed although nothing is selected (R9-S25)
  await expect(headButton(page, 'Rename', 'Vocabulary')).toBeVisible()

  // given in a second run the item with unsaved changes (web-content-items/R8)
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  const kept = await openMovable(page, {
    patch: (route, apply) => {
      apply()
      return route.fulfill(problemOf(404, 'NOT_FOUND'))
    },
    list: (route) =>
      route.fulfill({
        json: [item('i1', 'Item A', 1), item('i3', 'Item C', 2)],
      }),
  })
  const form = formOf(page)
  await form.text.fill('Item B typed')

  // when the teacher presses "Down"
  await downOf(page).click()

  // then the alert is shown and the row removed as above
  await expect(part(page, 'p1').getByRole('alert')).toHaveText(
    en.items.errors.gone,
  )
  await expect.poll(() => kept.lists).toBe(2)
  expect(await orderOf(page)).toEqual(['Item A', 'Item C'])
  // but the editor shows the state of R8-S19 with the typed text kept, ?item still naming the
  // item and focus on "Close item"
  const gone = goneOf(page)
  await expect(gone.close).toBeFocused()
  await expect(gone.banner).toHaveText(en.items.editor.gone.message)
  await expect(form.text).toHaveValue('Item B typed')
  await expect(page).toHaveURL(/\?item=i2$/)
  await expect(form.save).toHaveCount(0)
  await expect(pane(page)).not.toContainText(en.items.editor.empty)

  // when the teacher presses "Close item"
  const writes = trackWrites(page)
  await gone.close.click()

  // then the selection and ?item are cleared and focus moves to the next row, with no second
  // alert, nothing removed and no request (R8-S20)
  await expect(page).not.toHaveURL(/item=/)
  await expect(pane(page)).toContainText(en.items.editor.empty)
  await expect(rowsOf(page).nth(1)).toBeFocused()
  await expect(part(page, 'p1').getByRole('alert')).toHaveCount(1)
  expect(await orderOf(page)).toEqual(['Item A', 'Item C'])
  await expect(dialogOf(page)).toHaveCount(0)
  expect(kept.lists).toBe(2)
  expect(writes).toEqual([])
})

test('[web-content-structure/R9-S25] The part of a moved item stays shown as the part of the last action until another action is done in another part', async ({
  page,
}) => {
  await openMovable(page, { p2: [item('d1', 'Dialogue one', 1)] })
  // the control: with no move, a selected row of the second part hides the first head
  await dialogueRow(page).click()
  await expect(headButton(page, 'Rename', 'Dialogues')).toBeVisible()
  await expect(headButton(page, 'Rename', 'Vocabulary')).toHaveCount(0)

  await rowsOf(page).nth(1).click()
  await downOf(page).click()
  await expect.poll(() => orderOf(page)).toEqual(['Item A', 'Item C', 'Item B'])
  await dialogueRow(page).click()

  await expect(headButton(page, 'Rename', 'Dialogues')).toBeVisible()
  await expect(headButton(page, 'Rename', 'Vocabulary')).toBeVisible()
})

test('[web-content-items/R3-S26] While an item move runs the part actions are ignored, and they act again once the list has answered', async ({
  page,
}) => {
  const held = gate()
  const server = await openMovable(page, {
    patch: async (route, apply) => {
      await held.opened
      await route.fulfill({ json: apply() })
    },
  })
  const writes = trackWrites(page)

  await downOf(page).click()
  for (const name of [
    'Rename: Vocabulary',
    'Up: Dialogues',
    'Down: Vocabulary',
    'Hide from students: Vocabulary',
    'Delete: Vocabulary',
  ]) {
    await page.getByRole('button', { name, exact: true }).click()
  }
  await page.getByRole('button', { name: en.parts.add }).click()

  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(server.patches).toHaveLength(1)
  expect(writes).toHaveLength(1)
  await expect(
    page.getByRole('button', { name: 'Down: Vocabulary', exact: true }),
  ).toBeEnabled()

  held.release()
  await expect(downOf(page)).toBeDisabled()

  await page
    .getByRole('button', { name: 'Rename: Vocabulary', exact: true })
    .click()
  await expect(page.getByRole('dialog')).toHaveCount(1)
})

test('[web-content-items/R3-S26] While a part move runs the editor head and every "Add item" are ignored', async ({
  page,
}) => {
  const held = gate()
  const server = await openMovable(page)
  const parts: unknown[] = []
  await page.route(
    '**/api/teacher/courses/c1/lessons/l1/parts/p2/position',
    async (route) => {
      parts.push(route.request().postDataJSON())
      await held.opened
      await route.fulfill({
        json: { id: 'p2', title: 'Dialogues', position: 1 },
      })
    },
  )
  const writes = trackWrites(page)

  await page.getByRole('button', { name: 'Up: Dialogues', exact: true }).click()
  await upOf(page).click()
  await downOf(page).click()
  await editorOf(page)
    .getByRole('button', { name: /^Delete:/ })
    .click()
  await moveToOf(page).click()
  await addOf(page, 'p1').click()
  await addOf(page, 'p2').click()

  expect(server.patches).toEqual([])
  expect(parts).toHaveLength(1)
  expect(writes).toHaveLength(1)
  await expect(pickerList(page)).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)

  held.release()
  await expect(downOf(page)).toBeEnabled()
  await downOf(page).click()
  await expect.poll(() => server.patches).toEqual([{ position: 3 }])
})

// Presses every part action, "Add part", both "Add item" buttons and, when the editor head is
// there, its four buttons: while the held list answer is pending each one is ignored.
async function pressEverything(page: Page, withHead: boolean) {
  for (const name of [
    'Rename: Vocabulary',
    'Up: Dialogues',
    'Down: Vocabulary',
    'Hide from students: Vocabulary',
    'Delete: Vocabulary',
  ]) {
    await page.getByRole('button', { name, exact: true }).click()
  }
  await page.getByRole('button', { name: en.parts.add }).click()
  if (withHead) {
    await upOf(page).click()
    await downOf(page).click()
    await deleteOf(page).click()
    await moveToOf(page).click()
  }
  await addOf(page, 'p1').click()
  await addOf(page, 'p2').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(pickerList(page)).toHaveCount(0)
}

test('[web-content-items/R3-S26] While the list reload after an item move is pending every other item and part request is ignored, and they act again once it has answered', async ({
  page,
}) => {
  const arrived = gate()
  const held = gate()
  const server = await openMovable(page, {
    list: async (route) => {
      arrived.release()
      await held.opened
      await route.fulfill({
        json: server.rows.map((row, index) => ({
          ...row,
          position: index + 1,
        })),
      })
    },
  })
  const writes = trackWrites(page)

  await downOf(page).click()
  await arrived.opened
  await pressEverything(page, true)

  expect(server.patches).toHaveLength(1)
  expect(writes).toHaveLength(1)

  held.release()
  await expect(downOf(page)).toBeDisabled()
  await page
    .getByRole('button', { name: 'Rename: Vocabulary', exact: true })
    .click()
  await expect(page.getByRole('dialog')).toHaveCount(1)
})

test('[web-content-items/R3-S26] While the list reload after an item delete is pending every other item and part request is ignored, and they act again once it has answered', async ({
  page,
}) => {
  const arrived = gate()
  const held = gate()
  const server = await openDeletable(page, {
    list: async (route) => {
      arrived.release()
      await held.opened
      await route.fulfill({
        json: server.rows.map((row, index) => ({
          ...row,
          position: index + 1,
        })),
      })
    },
  })
  const writes = trackWrites(page)

  await deleteOf(page).click()
  await confirmOf(page).click()
  await arrived.opened
  await expect(dialogOf(page)).toHaveCount(0)
  await pressEverything(page, false)

  expect(server.deletes).toEqual(['i2'])
  expect(writes).toHaveLength(1)

  held.release()
  await expect(rowsOf(page)).toHaveCount(2)
  await page
    .getByRole('button', { name: 'Rename: Vocabulary', exact: true })
    .click()
  await expect(page.getByRole('dialog')).toHaveCount(1)
})

test('[web-content-items/R3-S26] While the parts reload after a part move is pending every other item and part request is ignored, and they act again once it has answered', async ({
  page,
}) => {
  const arrived = gate()
  const held = gate()
  const server = await openMovable(page)
  const parts: unknown[] = []
  await page.route(
    '**/api/teacher/courses/c1/lessons/l1/parts/p2/position',
    async (route) => {
      parts.push(route.request().postDataJSON())
      await route.fulfill({
        json: { id: 'p2', title: 'Dialogues', position: 1 },
      })
    },
  )
  await page.route(
    '**/api/teacher/courses/c1/lessons/l1/parts',
    async (route) => {
      arrived.release()
      await held.opened
      await route.fulfill({
        json: [
          { id: 'p2', title: 'Dialogues', position: 1 },
          { id: 'p1', title: 'Vocabulary', position: 2 },
        ],
      })
    },
  )
  const writes = trackWrites(page)

  await page.getByRole('button', { name: 'Up: Dialogues', exact: true }).click()
  await arrived.opened
  await pressEverything(page, true)

  expect(parts).toHaveLength(1)
  expect(server.patches).toEqual([])
  expect(writes).toHaveLength(1)

  held.release()
  await expect(downOf(page)).toBeEnabled()
  await downOf(page).click()
  await expect.poll(() => server.patches).toEqual([{ position: 3 }])
})

// ---- Delete an item (task 9.1): the dialog of the editor head ----

// `openMovable` with the delete answered too: `del` takes over the answer, `remove` drops the
// row of the server. `deletes` holds the ids that were sent.
async function openDeletable(
  page: Page,
  options: Parameters<typeof openMovable>[1] & {
    del?: (route: Route, remove: () => void) => Promise<void> | void
  } = {},
) {
  const { del, ...rest } = options
  const server = await openMovable(page, rest)
  const deletes: string[] = []
  await page.route(`${itemsUrl('p1')}/*`, async (route) => {
    if (route.request().method() !== 'DELETE') return route.fallback()
    const id = new URL(route.request().url()).pathname.split('/').at(-1)!
    deletes.push(id)
    const remove = () => {
      server.rows = server.rows.filter((row) => row.id !== id)
    }
    if (del) return del(route, remove)
    remove()
    await route.fulfill({ status: 204 })
  })
  return Object.assign(server, { deletes })
}

const deleteOf = (page: Page) =>
  editorOf(page).getByRole('button', { name: /^Delete:/ })
const dialogOf = (page: Page) => page.getByRole('dialog')
const keepOf = (page: Page) =>
  dialogOf(page).getByRole('button', { name: 'Keep item' })
const confirmOf = (page: Page) =>
  dialogOf(page).getByRole('button', { name: /^(Delete item|Deleting…)$/ })
const countOf = (page: Page, text: string) =>
  expect(part(page, 'p1')).toContainText(text)

test('[web-content-items/R3-S14] "Delete" opens a plain dialog with the position line, then the text, "Keep item" first and focused, in English and in Russian', async ({
  page,
}) => {
  const server = await openDeletable(page)
  const writes = trackWrites(page)

  await deleteOf(page).click()

  await expect(
    dialogOf(page).getByRole('heading', { name: 'Delete “Theory”?' }),
  ).toBeVisible()
  await expect(dialogOf(page).locator('p')).toHaveText([
    'Item 2 of 3 in “Vocabulary”',
    'The item is deleted. This cannot be undone.',
  ])
  const names = await dialogOf(page)
    .getByRole('button')
    .evaluateAll((buttons) => buttons.map((button) => button.textContent))
  expect(names.slice(-2)).toEqual(['Keep item', 'Delete item'])
  await expect(keepOf(page)).toBeFocused()
  expect(writes).toEqual([])
  expect(server.deletes).toEqual([])
  // the buttons keep clear space between them (8px: `--space-button-gap`)
  const [keep, confirm] = await Promise.all([
    keepOf(page).boundingBox(),
    confirmOf(page).boundingBox(),
  ])
  expect(confirm!.x - (keep!.x + keep!.width)).toBeGreaterThanOrEqual(8)

  await useRussianUi(page)
  await editorOf(page)
    .getByRole('button', { name: /^Удалить: / })
    .click()

  await expect(
    dialogOf(page).getByRole('heading', { name: 'Удалить «Теория»?' }),
  ).toBeVisible()
  await expect(dialogOf(page).locator('p')).toHaveText([
    'Элемент 2 из 3 в части «Vocabulary»',
    'Элемент будет удалён. Это действие нельзя отменить.',
  ])
  await expect(
    dialogOf(page).getByRole('button', { name: 'Оставить элемент' }),
  ).toBeFocused()
  await expect(
    dialogOf(page).getByRole('button', { name: 'Удалить элемент' }),
  ).toBeVisible()
})

test('[web-content-items/R3-S15] "Keep item" closes the dialog with no request and focus on the head\'s "Delete"', async ({
  page,
}) => {
  await openDeletable(page)
  const writes = trackWrites(page)
  await deleteOf(page).click()

  await keepOf(page).click()

  await expect(dialogOf(page)).toHaveCount(0)
  await expect(deleteOf(page)).toBeFocused()
  expect(writes).toEqual([])
})

test('[web-content-items/R3-S16] Escape closes the dialog with no request and focus on the head\'s "Delete"', async ({
  page,
}) => {
  await openDeletable(page)
  const writes = trackWrites(page)
  await deleteOf(page).click()

  await page.keyboard.press('Escape')

  await expect(dialogOf(page)).toHaveCount(0)
  await expect(deleteOf(page)).toBeFocused()
  expect(writes).toEqual([])
})

test('[web-content-items/R3-S17] A deleted item is removed at once, the selection clears, the status is announced, the list is requested again and focus goes to the next row', async ({
  page,
}) => {
  const held = gate()
  const server = await openDeletable(page, {
    list: async (route) => {
      await held.opened
      await route.fulfill({
        json: [item('i1', 'Item A', 1), item('i3', 'Item C', 2)],
      })
    },
  })
  await deleteOf(page).click()

  await confirmOf(page).click()

  // the row is gone before the list has answered
  await expect(dialogOf(page)).toHaveCount(0)
  expect(await orderOf(page)).toEqual(['Item A', 'Item C'])
  await countOf(page, '2\u00a0items')
  await expect(page).not.toHaveURL(/item=/)
  await expect(pane(page)).toContainText(en.items.editor.empty)
  await expect(movedStatus(page, en.items.deleted)).toHaveCount(1)
  await expect(rowsOf(page).nth(1)).toBeFocused()
  expect(server.deletes).toEqual(['i2'])
  expect(server.lists).toBe(2)
  held.release()
  await expect.poll(() => server.lists).toBe(2)

  await rowsOf(page).nth(1).click()
  await positionLine(page, 'Item 2 of 2 in “Vocabulary”')
})

test('[web-content-items/R3-S18] Deleting the last item moves focus to the previous row', async ({
  page,
}) => {
  await openDeletable(page, { query: '?item=i3' })
  await deleteOf(page).click()

  await confirmOf(page).click()

  await expect(dialogOf(page)).toHaveCount(0)
  expect(await orderOf(page)).toEqual(['Item A', 'Item B'])
  await expect(rowsOf(page).nth(1)).toBeFocused()
})

test('[web-content-items/R3-S19] Deleting the only item shows the empty text and the count "0 items" and focuses "Add item"', async ({
  page,
}) => {
  await openDeletable(page, {
    rows: [item('i1', 'Item A', 1)],
    query: '?item=i1',
  })
  await deleteOf(page).click()

  await confirmOf(page).click()

  await expect(part(page, 'p1')).toContainText(en.items.empty)
  await countOf(page, '0\u00a0items')
  await expect(addOf(page, 'p1')).toBeFocused()
})

test('[web-content-items/R3-S20] The dialog is locked while the request runs, and a failure stays in it with focus on "Delete item"', async ({
  page,
}) => {
  const held = gate()
  const server = await openDeletable(page, {
    del: async (route) => {
      await held.opened
      await route.fulfill(problemOf(500, 'INTERNAL_ERROR'))
    },
  })
  await deleteOf(page).click()
  const before = await confirmOf(page).boundingBox()

  await confirmOf(page).click()

  await expect(confirmOf(page)).toContainText('Deleting…')
  await expect(confirmOf(page)).toHaveAttribute('aria-busy', 'true')
  expect((await confirmOf(page).boundingBox())!.width).toBe(before!.width)
  await expect(keepOf(page)).toBeDisabled()
  await expect(
    dialogOf(page).getByRole('button', { name: en.ui.closeDialog }),
  ).toBeDisabled()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(dialogOf(page)).toBeVisible()
  held.release()

  await expect(dialogOf(page).getByRole('alert')).toHaveText(
    en.errors.INTERNAL_ERROR,
  )
  await expect(confirmOf(page)).toHaveText('Delete item')
  await expect(keepOf(page)).toBeEnabled()
  await expect(confirmOf(page)).toBeFocused()
  expect(await orderOf(page)).toEqual(['Item A', 'Item B', 'Item C'])
  expect(server.deletes).toEqual(['i2'])

  // Keep and Escape close it as before
  await keepOf(page).click()
  await expect(dialogOf(page)).toHaveCount(0)
  await expect(deleteOf(page)).toBeFocused()
  await deleteOf(page).click()
  await page.keyboard.press('Escape')
  await expect(dialogOf(page)).toHaveCount(0)
  await expect(deleteOf(page)).toBeFocused()
})

test('[web-content-items/R3-S21] An item that is already gone is removed with the alert, the selection clears and focus goes to the next row', async ({
  page,
}) => {
  const server = await openDeletable(page, {
    del: (route, remove) => {
      remove()
      return route.fulfill(problemOf(404, 'NOT_FOUND'))
    },
    list: (route) =>
      route.fulfill({
        json: [item('i1', 'Item A', 1), item('i3', 'Item C', 2)],
      }),
  })
  await deleteOf(page).click()

  await confirmOf(page).click()

  await expect(dialogOf(page)).toHaveCount(0)
  await expect(part(page, 'p1').getByRole('alert')).toHaveText(
    en.items.errors.gone,
  )
  expect(await orderOf(page)).toEqual(['Item A', 'Item C'])
  await expect(page).not.toHaveURL(/item=/)
  await expect(pane(page)).toContainText(en.items.editor.empty)
  await expect(rowsOf(page).nth(1)).toBeFocused()
  expect(server.lists).toBe(2)
  // no "Item deleted." for an item somebody else deleted
  await expect(movedStatus(page, en.items.deleted)).toHaveCount(0)
})

test('[web-content-items/R3-S22] A failed reload after a delete keeps the remaining rows, focus is on the next row and "Try again" moves it to "Add item"', async ({
  page,
}) => {
  let failing = true
  await openDeletable(page, {
    list: (route) =>
      failing
        ? route.fulfill(problemOf(500, 'INTERNAL_ERROR'))
        : route.fulfill({
            json: [item('i1', 'Item A', 1), item('i3', 'Item C', 2)],
          }),
  })
  await deleteOf(page).click()

  await confirmOf(page).click()

  const alert = part(page, 'p1').getByRole('alert')
  await expect(alert).toContainText(en.items.loadFailed)
  expect(await orderOf(page)).toEqual(['Item A', 'Item C'])
  await expect(rowsOf(page).nth(1)).toBeFocused()

  failing = false
  await part(page, 'p1').getByRole('button', { name: en.ui.tryAgain }).click()

  await expect(alert).toHaveCount(0)
  expect(await orderOf(page)).toEqual(['Item A', 'Item C'])
  await expect(addOf(page, 'p1')).toBeFocused()
})

test('[web-content-items/R3-S24] In Russian the head, the dialog and the statuses are Russian', async ({
  page,
}) => {
  await openDeletable(page)
  await useRussianUi(page)
  const russian = (name: RegExp) => editorOf(page).getByRole('button', { name })

  await expect(russian(/^Вверх: Теория$/)).toBeVisible()
  await expect(russian(/^Вниз: Теория$/)).toBeVisible()
  await expect(russian(/^Удалить: Теория$/)).toBeVisible()
  await expect(russian(/^Переместить: Теория$/)).toBeVisible()
  await expect(russian(/^Переместить: Теория$/)).toHaveText('Переместить')
  await positionLine(page, 'Элемент 2 из 3 в части «Vocabulary»')

  await russian(/^Вниз: Теория$/).click()
  await expect(
    movedStatus(page, 'Элемент перемещён на позицию 3 из 3.'),
  ).toHaveCount(1)

  await russian(/^Удалить: Теория$/).click()
  await dialogOf(page).getByRole('button', { name: 'Удалить элемент' }).click()
  await expect(movedStatus(page, 'Элемент удалён.')).toHaveCount(1)
  await expect(dialogOf(page)).toHaveCount(0)
})

test('[web-content-structure/R9-S25] The part of a deleted item stays shown as the part of the last action until another action is done in another part', async ({
  page,
}) => {
  await openDeletable(page, { p2: [item('d1', 'Dialogue one', 1)] })
  // the control: with no delete, a selected row of the second part hides the first head
  await dialogueRow(page).click()
  await expect(headButton(page, 'Rename', 'Dialogues')).toBeVisible()
  await expect(headButton(page, 'Rename', 'Vocabulary')).toHaveCount(0)

  await rowsOf(page).nth(1).click()
  await deleteOf(page).click()
  await confirmOf(page).click()
  await expect.poll(() => orderOf(page)).toEqual(['Item A', 'Item C'])
  await dialogueRow(page).click()

  await expect(headButton(page, 'Rename', 'Dialogues')).toBeVisible()
  await expect(headButton(page, 'Rename', 'Vocabulary')).toBeVisible()
})

// ---- Fixes of the final review: a part gone under an item request, a selection kept,
// the stale-list alert kept ----

const wordsParts: MockPart[] = [
  { id: 'p1', title: 'Vocabulary', items: 2 },
  { id: 'p2', title: 'Words', items: 3 },
  { id: 'p3', title: 'Dialogues', items: 2 },
]

// "Words" deleted in another tab: every request under it answers 404 and the parts list no
// longer holds it; `lessonGone`: the whole lesson is deleted, so the parts list answers 404.
// The delete dialog's count is left to the shared route of `openParts`.
async function deleteWords(page: Page, lessonGone: boolean) {
  const sent = { parts: 0, words: 0 }
  const words =
    /\/lessons\/l1\/parts\/p2\/items(?!\/[^/]+\/delete-impact$)(\/.*)?$/
  await page.route(words, (route) => {
    if (route.request().method() === 'GET') sent.words++
    return route.fulfill(problemOf(404, 'NOT_FOUND'))
  })
  await page.route(/\/lessons\/l1\/parts$/, (route) => {
    sent.parts++
    return lessonGone
      ? route.fulfill(problemOf(404, 'NOT_FOUND'))
      : route.fulfill({
          json: [
            { id: 'p1', title: 'Vocabulary', position: 1 },
            { id: 'p3', title: 'Dialogues', position: 2 },
          ],
        })
  })
  return sent
}

// "Words" left the outline with the message and focus of R11-S11, or the lesson is not found
// (R9-S6); no alert or banner whose "Try again" can never succeed is left.
async function expectWordsGone(
  page: Page,
  sent: { parts: number },
  lessonGone: boolean,
  run: string,
) {
  if (lessonGone) {
    await expect(page.getByText(en.parts.lessonNotFound), run).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 }), run).toBeFocused()
  } else {
    await expect(
      page.getByRole('heading', { level: 2, name: 'Words' }),
      run,
    ).toHaveCount(0)
    await expect(
      page.getByRole('list', { name: 'Items in “Words”' }),
      run,
    ).toHaveCount(0)
    await expect(
      page.getByRole('alert').filter({ hasText: en.parts.errors.gone }),
      run,
    ).toBeVisible()
    await expect(
      page.getByRole('heading', { level: 2, name: 'Dialogues' }),
      run,
    ).toBeFocused()
  }
  expect(sent.parts, run).toBe(1)
  await expect(page.getByText(en.items.loadFailed), run).toHaveCount(0)
  await expect(page.getByText(en.errors.generic), run).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: en.ui.tryAgain }),
    run,
  ).toHaveCount(0)
}

test('[web-content-items/R1-S38] With the drawer open, a part link that leaves after the first items load hands the focus to the current lesson link', async ({
  page,
}) => {
  // given the page at 72rem, then loaded again with "Words" deleted in another tab after
  // the parts list answered, its first items request held
  await openParts(page, wordsParts, 72 * 16)
  const words = await holdAnswers(page, itemsUrl('p2'))
  let lists = 0
  await page.route(/\/lessons\/l1\/parts$/, (route) => {
    lists++
    const left =
      lists === 1 ? wordsParts : wordsParts.filter((entry) => entry.id !== 'p2')
    return route.fulfill({
      json: left.map((entry, index) => ({
        id: entry.id,
        title: entry.title,
        position: index + 1,
      })),
    })
  })
  await page.reload()
  await page.getByRole('button', { name: en.tree.show }).click()
  const drawer = page.getByRole('dialog', { name: en.tree.label })
  const link = drawer.getByRole('link', { name: 'Words', exact: true })
  await link.focus()
  await expect(link).toBeFocused()

  // when that request answers 404
  await words(404, { status: 404, code: 'NOT_FOUND' })

  // then the link leaves with the part, the drawer stays open and the current lesson's link
  // in it has the focus
  await expect(link).toHaveCount(0)
  await expect(
    drawer.getByRole('link', { name: 'Greetings', exact: true }),
  ).toBeFocused()
  await expect(drawer).toBeVisible()
})

test('[web-content-items/R2-S27] A create answered 404 reloads the parts list: a gone part leaves with its picker, a gone lesson is not found', async ({
  page,
}) => {
  for (const lessonGone of [false, true]) {
    const run = lessonGone ? 'lesson gone' : 'part gone'
    // given "Vocabulary", "Words" and "Dialogues" at 1280 with the picker of "Words" open
    await page.unrouteAll({ behavior: 'wait' })
    await openParts(page, wordsParts)
    await addOf(page, 'p2').click()
    await expect(pickerList(page)).toBeVisible()
    // and "Words" (or the lesson) deleted in another tab
    const sent = await deleteWords(page, lessonGone)

    // when the teacher picks "Theory"
    await pickerEntry(page).click()

    // then the parts list is requested again and "Words" leaves with its picker
    await expect(pickerList(page), run).toHaveCount(0)
    await expectWordsGone(page, sent, lessonGone, run)
  }
})

test('[web-content-items/R3-S28] A part that is gone when its item is moved or deleted leaves the outline', async ({
  page,
}) => {
  const runs = [
    ['move', false],
    ['delete', false],
    ['move', true],
  ] as const
  for (const [action, lessonGone] of runs) {
    const run = `${action}${lessonGone ? ', lesson gone' : ''}`
    // given the second item of "Words" selected at 1280, and "Words" deleted in another tab
    await page.unrouteAll({ behavior: 'wait' })
    await openParts(page, wordsParts, 1280, '?item=p2-i2')
    await expect(upOf(page)).toBeEnabled()
    const sent = await deleteWords(page, lessonGone)

    // when the teacher presses "Up", or confirms "Delete item"
    if (action === 'move') {
      await upOf(page).click()
    } else {
      await deleteOf(page).click()
      await confirmOf(page).click()
    }

    // then the items of "Words" were requested again, and on their 404 the parts list
    await expectWordsGone(page, sent, lessonGone, run)
    expect(sent.words, run).toBe(1)
  }

  // given in further runs the item with unsaved changes (web-content-items/R8), in the first
  // run of them "Words" deleted, in the second the whole lesson
  for (const lessonGone of [false, true]) {
    const run = `move with unsaved changes${lessonGone ? ', lesson gone' : ''}`
    await page.unrouteAll({ behavior: 'wait' })
    await openParts(page, wordsParts, 1280, '?item=p2-i2')
    const form = formOf(page)
    await form.text.fill('Typed in Words')
    const sent = await deleteWords(page, lessonGone)

    // when the teacher presses "Up"
    await upOf(page).click()

    if (lessonGone) {
      // then the not-found state replaces the page and the typed text with it
      await expectWordsGone(page, sent, true, run)
      await expect(form.text, run).toHaveCount(0)
      continue
    }
    // then "Words" leaves the outline and the message is shown as above
    await expect(
      page.getByRole('alert').filter({ hasText: en.parts.errors.gone }),
      run,
    ).toBeVisible()
    await expect(
      page.getByRole('heading', { level: 2, name: 'Words' }),
      run,
    ).toHaveCount(0)
    expect(sent.parts, run).toBe(1)
    expect(sent.words, run).toBe(1)
    // but the editor shows the state of R8-S19 with the typed text kept, ?item still naming the
    // item and focus on "Close item"
    const gone = goneOf(page)
    await expect(gone.close, run).toBeFocused()
    await expect(gone.banner, run).toHaveText(en.items.editor.gone.message)
    await expect(form.text, run).toHaveValue('Typed in Words')
    await expect(page, run).toHaveURL(/\?item=p2-i2$/)

    // when the teacher presses "Close item"
    const writes = trackWrites(page)
    await gone.close.click()

    // then the selection and ?item are cleared and focus is on the head of "Dialogues", with
    // no second message and no request (R8-S20)
    await expect(page, run).not.toHaveURL(/item=/)
    await expect(pane(page), run).toContainText(en.items.editor.empty)
    await expect(
      page.getByRole('heading', { level: 2, name: 'Dialogues' }),
      run,
    ).toBeFocused()
    await expect(
      page.getByRole('alert').filter({ hasText: en.parts.errors.gone }),
      run,
    ).toHaveCount(1)
    expect(sent.parts, run).toBe(1)
    expect(sent.words, run).toBe(1)
    expect(writes, run).toEqual([])
  }
})

test('[web-content-items/R3-S29] A move answered 404 after another item was selected keeps that selection', async ({
  page,
}) => {
  // given A and B, A selected and already deleted in another tab, and the move held
  const held = gate()
  const server = await openMovable(page, {
    rows: [item('i1', 'Item A', 1), item('i2', 'Item B', 2)],
    query: '?item=i1',
    patch: async (route) => {
      await held.opened
      await route.fulfill(problemOf(404, 'NOT_FOUND'))
    },
    list: (route) => route.fulfill({ json: [item('i2', 'Item B', 1)] }),
  })

  // when the teacher presses "Down", then clicks the row of B, then the move answers 404
  await downOf(page).click()
  await rowsOf(page).nth(1).click()
  await expect(page).toHaveURL(/\?item=i2$/)
  held.release()

  // then the row of A is removed and the list is requested again, with the alert of R3-S13
  // above the rows of "Vocabulary"
  await expect(rowsOf(page)).toHaveCount(1)
  await expect.poll(() => server.lists).toBe(2)
  const alert = part(page, 'p1').getByRole('alert')
  await expect(alert).toHaveText(en.items.errors.gone)
  const [notice, first] = [
    await alert.boundingBox(),
    await rowsOf(page).first().boundingBox(),
  ]
  expect(notice!.y + notice!.height).toBeLessThanOrEqual(first!.y)
  // but B stays selected, shown in the pane, with focus on its row
  await expect(page).toHaveURL(/\?item=i2$/)
  await expect(rowsOf(page).first()).toHaveAttribute('aria-current', 'true')
  await positionLine(page, 'Item 1 of 1 in “Vocabulary”')
  await expect(rowsOf(page).first()).toBeFocused()
})

test('[web-content-items/R2-S28] A create under the stale-list alert keeps the alert, and "Try again" shows the backend\'s order', async ({
  page,
}) => {
  // given A, B, C with B moved down, the move answered and the list request after it failing
  let failing = true
  await openMovable(page, {
    list: (route) =>
      failing
        ? route.fulfill(problemOf(500, 'INTERNAL_ERROR'))
        : route.fulfill({
            json: [
              item('i1', 'Item A', 1),
              item('i3', 'Item C', 2),
              item('i2', 'Item B', 3),
              item('i4', 'Item D', 4),
            ],
          }),
  })
  await mockCreate(page, (route) =>
    route.fulfill({ status: 201, json: item('i4', 'Item D', 4) }),
  )
  await downOf(page).click()
  const alert = part(page, 'p1').getByRole('alert')
  await expect(alert).toContainText(en.items.loadFailed)
  expect(await orderOf(page)).toEqual(['Item A', 'Item B', 'Item C'])
  const order = async () =>
    (await rowTexts(page)).map((text) => text.match(/Item [A-D]/)?.[0])

  // when the teacher picks "Theory" and the create answers 201 with D
  await addOf(page).click()
  await pickerEntry(page).click()

  // then the alert and its "Try again" stay above the rows and D is added last
  await expect(pickerList(page)).toHaveCount(0)
  await expect(rowsOf(page)).toHaveCount(4)
  await expect(alert).toContainText(en.items.loadFailed)
  const retry = part(page, 'p1').getByRole('button', { name: en.ui.tryAgain })
  await expect(retry).toBeVisible()
  expect(await order()).toEqual(['Item A', 'Item B', 'Item C', 'Item D'])
  await expect(part(page, 'p1').getByText(/^4\sitems$/)).toBeVisible()
  // and D is selected and focused as in R2-S14: focus on its Title field
  await expect(page).toHaveURL(/\?item=i4$/)
  await expect(rowsOf(page).nth(3)).toHaveAttribute('aria-current', 'true')
  await expect(
    pane(page).getByRole('textbox', { name: en.items.editor.titleLabel }),
  ).toBeFocused()

  // and "Try again" shows the backend's order
  failing = false
  await retry.click()
  await expect(alert).toHaveCount(0)
  await expect.poll(order).toEqual(['Item A', 'Item C', 'Item B', 'Item D'])
})

// ---- The affected-student count of the item delete dialog (web-content-structure R13 to
// R15): the page-level item runs ----

type Reply = Parameters<Route['fulfill']>[0]

// Count requests on `glob` that wait until the test answers them, one entry per request; an
// answer to a request the page has aborted (its dialog closed) is dropped.
async function holdCounts(page: Page, glob: string) {
  const requests: Array<{ path: string; answer: (reply: Reply) => void }> = []
  await page.route(glob, async (route) => {
    const reply = await new Promise<Reply>((resolve) =>
      requests.push({
        path: new URL(route.request().url()).pathname,
        answer: resolve,
      }),
    )
    await route.fulfill(reply).catch(() => undefined)
  })
  return requests
}

const itemImpact = (partId: string, itemId: string) =>
  `/api/teacher/courses/c1/lessons/l1/parts/${partId}/items/${itemId}/delete-impact`
const lineOf = (page: Page) => dialogOf(page).getByRole('status')
const oneStudent = (key: 'items' | 'parts') =>
  en[key].delete.impact_one.replace('{{count, number}}', '1')
const threeStudents = { json: { affectedStudents: 3 } }
const oneStudentReply = { json: { affectedStudents: 1 } }

test('[web-content-structure/R13-S9] Keyboard and focus in the item delete dialog do not change with the count', async ({
  page,
  browserName,
}) => {
  const key = tabKey(browserName)
  for (const run of ['held', 'answered'] as const) {
    await page.unrouteAll({ behavior: 'wait' })
    await openDeletable(page)
    const counts = await holdCounts(page, '**/items/i2/delete-impact')
    const writes = trackWrites(page)

    // Enter on the head's "Delete" opens the dialog with focus on "Keep item"
    await deleteOf(page).focus()
    await page.keyboard.press('Enter')
    await expect(keepOf(page), run).toBeFocused()
    await expect(lineOf(page)).toHaveText(en.deleteImpact.loading)
    if (run === 'answered') {
      counts[0].answer(threeStudents)
      await expect(lineOf(page)).toHaveText(
        en.items.delete.impact_other.replace('{{count, number}}', '3'),
      )
      await expect(keepOf(page), run).toBeFocused()
    }

    // Tab goes on to "Delete item" and never leaves the dialog or lands on the line
    await page.keyboard.press(key)
    await expect(confirmOf(page), run).toBeFocused()
    for (let step = 0; step < 6; step++) {
      await page.keyboard.press(key)
      const where = await page.evaluate(() => {
        const active = document.activeElement
        if (active === document.body) return 'body'
        if (active?.closest('[role="status"]')) return 'line'
        return active?.closest('dialog') ? 'dialog' : 'outside'
      })
      expect(['dialog', 'body'], `${run}: tab ${step}`).toContain(where)
    }

    // Escape closes the idle dialog, also while the count loads
    await keepOf(page).focus()
    await page.keyboard.press('Escape')
    await expect(dialogOf(page)).toHaveCount(0)
    await expect(deleteOf(page)).toBeFocused()
    expect(writes, run).toEqual([])
    if (run === 'held') counts[0].answer(threeStudents)
  }
})

test("[web-content-structure/R14-S3] A count 404 held during a failed item delete runs the page's gone path once", async ({
  page,
}) => {
  const held = gate()
  const server = await openDeletable(page, {
    del: async (route) => {
      await held.opened
      await route.fulfill(problemOf(500, 'INTERNAL_ERROR'))
    },
    // the item is gone on the server: the list asked again has no B
    list: (route) =>
      route.fulfill({
        json: [item('i1', 'Item A', 1), item('i3', 'Item C', 2)],
      }),
  })
  const counts = await holdCounts(page, '**/items/i2/delete-impact')

  // Delete is pressed while the count loads; the count answers 404 while the delete runs
  await deleteOf(page).click()
  await expect(lineOf(page)).toHaveText(en.deleteImpact.loading)
  await confirmOf(page).click()
  await expect(confirmOf(page)).toHaveAttribute('aria-busy', 'true')
  await expect.poll(() => server.deletes).toEqual(['i2'])
  const counted = page.waitForResponse('**/items/i2/delete-impact')
  counts[0].answer(problemOf(404, 'NOT_FOUND'))
  await counted

  // held: the dialog stays as it is while the delete runs
  await expect(lineOf(page)).toHaveText(en.deleteImpact.loading)
  await expect(dialogOf(page)).toHaveCount(1)
  expect(await orderOf(page)).toEqual(['Item A', 'Item B', 'Item C'])
  await expect(page.getByRole('alert')).toHaveCount(0)

  // then the delete answers 500: the held 404 runs the gone path once
  held.release()
  await expect(dialogOf(page)).toHaveCount(0)
  const alert = part(page, 'p1').getByRole('alert')
  await expect(alert).toHaveText(en.items.errors.gone)
  await expect(page.getByText(en.items.errors.gone)).toHaveCount(1)
  expect(await orderOf(page)).toEqual(['Item A', 'Item C'])
  await expect(rowsOf(page).nth(1)).toBeFocused()
  await expect.poll(() => server.lists).toBe(2)

  // no error banner is left and only one DELETE was sent
  await expect(page.getByRole('alert')).toHaveCount(1)
  await expect(page.getByText(en.errors.generic)).toHaveCount(0)
  await expect(movedStatus(page, en.items.deleted)).toHaveCount(0)
  expect(server.deletes).toEqual(['i2'])
  expect(counts).toHaveLength(1)
})

test('[web-content-structure/R14-S6] A stale count of another item never shows in the item dialog, and its 404 runs no gone path', async ({
  page,
}) => {
  for (const stale of ['count', '404'] as const) {
    await page.unrouteAll({ behavior: 'wait' })
    const server = await openDeletable(page)
    const counts = await holdCounts(page, '**/parts/p1/items/*/delete-impact')
    const writes = trackWrites(page)

    // the dialog of B, closed with "Keep item", then the dialog of C
    await deleteOf(page).click()
    await expect(lineOf(page)).toHaveText(en.deleteImpact.loading)
    await keepOf(page).click()
    await expect(dialogOf(page)).toHaveCount(0)
    await rowsOf(page).nth(2).click()
    await expect(page).toHaveURL(/\?item=i3$/)
    await deleteOf(page).click()
    await expect.poll(() => counts.length).toBe(2)
    expect(counts.map((request) => request.path)).toEqual([
      itemImpact('p1', 'i2'),
      itemImpact('p1', 'i3'),
    ])

    // the first count answers late: nothing changes
    counts[0].answer(
      stale === 'count' ? threeStudents : problemOf(404, 'NOT_FOUND'),
    )
    await page.waitForTimeout(200)
    await expect(lineOf(page), stale).toHaveText(en.deleteImpact.loading)
    await expect(dialogOf(page), stale).toHaveCount(1)
    expect(await orderOf(page), stale).toEqual(['Item A', 'Item B', 'Item C'])
    await expect(page.getByRole('alert'), stale).toHaveCount(0)
    await expect(page).toHaveURL(/\?item=i3$/)

    // then its own answer shows
    counts[1].answer(oneStudentReply)
    await expect(lineOf(page), stale).toHaveText(oneStudent('items'))
    await expect(keepOf(page)).toBeFocused()
    expect(server.lists, stale).toBe(1)
    expect(writes, stale).toEqual([])
  }
})

test('[web-content-structure/R14-S6] Across dialog kinds a stale part or item count never shows in the other dialog and its 404 runs no gone path', async ({
  page,
}) => {
  const runs = [
    ['part', '404'],
    ['part', 'count'],
    ['item', '404'],
    ['item', 'count'],
  ] as const
  for (const [first, stale] of runs) {
    const run = `${first} first, ${stale}`
    await page.unrouteAll({ behavior: 'wait' })
    const server = await openDeletable(page)
    const partCounts = await holdCounts(page, '**/parts/p2/delete-impact')
    const itemCounts = await holdCounts(page, '**/items/i2/delete-impact')
    const writes = trackWrites(page)
    const partDelete = page.getByRole('button', {
      name: 'Delete: Dialogues',
      exact: true,
    })
    const openPart = async () => {
      await partDelete.click()
      await expect(
        dialogOf(page).getByRole('heading', { name: 'Delete “Dialogues”?' }),
      ).toBeVisible()
    }
    const openItem = async () => {
      await deleteOf(page).click()
      await expect(
        dialogOf(page).getByRole('heading', { name: 'Delete “Theory”?' }),
      ).toBeVisible()
    }

    // the first dialog opens and is closed with its safe button, then the other one opens
    if (first === 'part') {
      await openPart()
      await dialogOf(page)
        .getByRole('button', { name: en.parts.delete.cancel })
        .click()
      await expect(dialogOf(page)).toHaveCount(0)
      await openItem()
    } else {
      await openItem()
      await keepOf(page).click()
      await expect(dialogOf(page)).toHaveCount(0)
      await openPart()
    }
    await expect.poll(() => partCounts.length + itemCounts.length).toBe(2)
    const [stalePending, ownPending] =
      first === 'part'
        ? [partCounts[0], itemCounts[0]]
        : [itemCounts[0], partCounts[0]]

    // the first count answers late: the open dialog stays as it is
    stalePending.answer(
      stale === 'count' ? threeStudents : problemOf(404, 'NOT_FOUND'),
    )
    await page.waitForTimeout(200)
    await expect(lineOf(page), run).toHaveText(en.deleteImpact.loading)
    await expect(dialogOf(page), run).toHaveCount(1)
    expect(await orderOf(page), run).toEqual(['Item A', 'Item B', 'Item C'])
    await expect(
      page.getByRole('heading', { level: 2, name: 'Dialogues', exact: true }),
      run,
    ).toHaveCount(1)
    await expect(page.getByRole('alert'), run).toHaveCount(0)

    // then the open dialog's own answer shows
    ownPending.answer(oneStudentReply)
    await expect(lineOf(page), run).toHaveText(
      oneStudent(first === 'part' ? 'items' : 'parts'),
    )
    expect(server.lists, run).toBe(1)
    expect(writes, run).toEqual([])
  }
})

test('[web-content-structure/R15-S3] An item whose count answers 404 is already gone: no DELETE, the dialog closes, the row leaves with the alert and focus goes to the next row', async ({
  page,
}) => {
  const arrived = gate()
  const held = gate()
  const server = await openDeletable(page, {
    list: async (route) => {
      arrived.release()
      await held.opened
      await route.fulfill({
        json: [item('i1', 'Item A', 1), item('i3', 'Item C', 2)],
      })
    },
  })
  await page.route('**/items/i2/delete-impact', (route) =>
    route.fulfill(problemOf(404, 'NOT_FOUND')),
  )
  const writes = trackWrites(page)

  await deleteOf(page).click()

  // the dialog closes, the row of B leaves at once with the alert of R3-S13 above the rows,
  // the selection and `?item` clear and the items are requested again
  await expect(dialogOf(page)).toHaveCount(0)
  await arrived.opened
  expect(await orderOf(page)).toEqual(['Item A', 'Item C'])
  const alert = part(page, 'p1').getByRole('alert')
  await expect(alert).toHaveText(en.items.errors.gone)
  const [notice, first] = [
    await alert.boundingBox(),
    await rowsOf(page).first().boundingBox(),
  ]
  expect(notice!.y + notice!.height).toBeLessThanOrEqual(first!.y)
  await expect(page).not.toHaveURL(/item=/)
  await expect(pane(page)).toContainText(en.items.editor.empty)
  await expect(rowsOf(page).nth(1)).toBeFocused()
  expect(server.lists).toBe(2)

  // the gone path runs under the item guard: until the list answers, every other item and
  // part request is ignored
  await pressEverything(page, false)
  held.release()
  await expect.poll(() => server.lists).toBe(2)
  await expect(alert).toHaveText(en.items.errors.gone)
  await expect(movedStatus(page, en.items.deleted)).toHaveCount(0)
  expect(server.deletes).toEqual([])
  expect(writes).toEqual([])

  // once it has answered, the actions act again
  await page
    .getByRole('button', { name: 'Rename: Vocabulary', exact: true })
    .click()
  await expect(page.getByRole('dialog')).toHaveCount(1)
})

test('[web-content-structure/R15-S3] A failed list request after a count 404 keeps the rows as after a delete answered 404, and "Try again" moves focus to "Add item"', async ({
  page,
}) => {
  for (const via of ['count', 'delete'] as const) {
    await page.unrouteAll({ behavior: 'wait' })
    let failing = true
    const server = await openDeletable(page, {
      del: (route, remove) => {
        remove()
        return route.fulfill(problemOf(404, 'NOT_FOUND'))
      },
      list: (route) =>
        failing
          ? route.fulfill(problemOf(500, 'INTERNAL_ERROR'))
          : route.fulfill({
              json: [item('i1', 'Item A', 1), item('i3', 'Item C', 2)],
            }),
    })
    if (via === 'count') {
      await page.route('**/items/i2/delete-impact', (route) =>
        route.fulfill(problemOf(404, 'NOT_FOUND')),
      )
    }

    await deleteOf(page).click()
    if (via === 'delete') await confirmOf(page).click()

    await expect(dialogOf(page), via).toHaveCount(0)
    const alert = part(page, 'p1').getByRole('alert')
    await expect(alert, via).toContainText(en.items.loadFailed)
    expect(await orderOf(page), via).toEqual(['Item A', 'Item C'])
    await expect(rowsOf(page).nth(1), via).toBeFocused()
    await expect(movedStatus(page, en.items.deleted), via).toHaveCount(0)
    expect(server.deletes, via).toEqual(via === 'count' ? [] : ['i2'])

    failing = false
    await part(page, 'p1').getByRole('button', { name: en.ui.tryAgain }).click()

    await expect(alert, via).toHaveCount(0)
    expect(await orderOf(page), via).toEqual(['Item A', 'Item C'])
    await expect(addOf(page, 'p1'), via).toBeFocused()
  }
})

test('[web-content-structure/R15-S4] An item whose count answers 404 because its part or lesson is gone leaves the outline with its part', async ({
  page,
}) => {
  for (const lessonGone of [false, true]) {
    const run = lessonGone ? 'lesson gone' : 'part gone'
    // given the second item of "Words" selected at 1280, and "Words" deleted in another tab
    await page.unrouteAll({ behavior: 'wait' })
    await openParts(page, wordsParts, 1280, '?item=p2-i2')
    await expect(upOf(page)).toBeEnabled()
    const sent = await deleteWords(page, lessonGone)
    await page.route('**/parts/p2/items/p2-i2/delete-impact', (route) =>
      route.fulfill(problemOf(404, 'NOT_FOUND')),
    )
    const writes = trackWrites(page)

    // when the teacher presses the head's "Delete"
    await deleteOf(page).click()

    // then no DELETE is sent, the items of "Words" are requested again, and on their 404 the
    // parts list
    await expectWordsGone(page, sent, lessonGone, run)
    expect(sent.words, run).toBe(1)
    await expect(dialogOf(page), run).toHaveCount(0)
    expect(writes, run).toEqual([])
  }
})

test('[web-content-structure/R15-S5] A 401 on the item count ends the session and sends no DELETE', async ({
  page,
}) => {
  await openDeletable(page)
  await page.route('**/items/i2/delete-impact', (route) =>
    route.fulfill(problemOf(401, 'UNAUTHENTICATED')),
  )
  const writes = trackWrites(page)

  await deleteOf(page).click()

  await expect(page.getByText(en.login.sessionEnded)).toBeVisible()
  await expect(page).toHaveURL(/\/login/)
  expect(writes).toEqual([])
})

// ---- Save (task 3.1 of #119): one PATCH of the open item ----

type SaveBody = { version: number; title: string | null; payload: unknown }
// A row whose title may be text: the shape of `item` with a title.
type Saved = Omit<Row, 'title'> & { title: string | null }

const savedRow = (
  id: string,
  text: string,
  position: number,
  title: string | null,
  version: number,
) => ({ ...item(id, text, position), title, version }) as Saved as Row

// `openMovable` with the PATCH of an item answered too: the backend stores the title (trimmed,
// a blank one as null) and the payload and answers the item with its next version. `save`
// takes over an answer, `apply()` stores the body and returns that item. `saves` holds the
// bodies that were sent.
async function openSavable(
  page: Page,
  options: Parameters<typeof openMovable>[1] & {
    save?: (
      route: Route,
      apply: () => Saved,
      count: number,
    ) => Promise<void> | void
  } = {},
) {
  const { save, ...rest } = options
  const server = await openMovable(page, rest)
  const saves: SaveBody[] = []
  await page.route(`${itemsUrl('p1')}/*`, async (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    const id = new URL(route.request().url()).pathname.split('/').at(-1)!
    const body = route.request().postDataJSON() as SaveBody
    saves.push(body)
    const apply = () => {
      const rows = server.rows as Saved[]
      const index = rows.findIndex((row) => row.id === id)
      rows[index] = {
        ...rows[index],
        title: body.title?.trim() ? body.title.trim() : null,
        payload: body.payload as { text: string },
        version: rows[index].version + 1,
        position: index + 1,
      }
      return rows[index]
    }
    if (save) return save(route, apply, saves.length)
    await route.fulfill({ json: apply() })
  })
  return Object.assign(server, { saves })
}

// The rows A, B and C of "Vocabulary" with B open: titled "Greetings", the text "Hello" and
// the version 3 (R8-S3, R8-S5, R8-S7 to R8-S9).
const greetingRows = () => [
  item('i1', 'Item A', 1),
  savedRow('i2', 'Hello', 2, 'Greetings', 3),
  item('i3', 'Item C', 3),
]

// The form of the open item in the UI language `bundle`.
function formOf(page: Page, bundle: typeof en = en) {
  const editor = editorOf(page)
  return {
    title: editor.getByRole('textbox', {
      name: bundle.items.editor.titleLabel,
    }),
    text: editor.getByRole('textbox', {
      name: bundle.items.theory.textLabel,
      exact: true,
    }),
    // "Save", and "Saving…" while a Save runs.
    save: editor.locator('form button[type="submit"]').and(
      page.getByRole('button', {
        name: new RegExp(
          `^(${bundle.items.editor.save}|${bundle.items.editor.saving})$`,
        ),
      }),
    ),
    discard: editor.getByRole('button', {
      name: bundle.items.editor.discard,
      exact: true,
    }),
    note: editor.locator('footer p'),
    heading: editor.getByRole('heading', { level: 2 }),
  }
}

// The row of an item, in either UI language.
const itemRow = (page: Page, id: string) =>
  part(page, 'p1').locator(`[data-item-id="${id}"]`)

const savedStatus = (page: Page, bundle: typeof en = en) =>
  page.getByRole('status').filter({ hasText: bundle.items.editor.saved })

// Switches the UI to Russian with a course whose target language is `ru`, and reloads.
async function russianCourse(page: Page) {
  await page.route('**/api/teacher/courses/c1', (route) =>
    route.fulfill({
      json: {
        id: 'c1',
        title: 'English B1',
        instructionLanguage: 'en',
        targetLanguage: 'ru',
      },
    }),
  )
  await page.evaluate(() => localStorage.setItem('teachdash.lang', 'ru'))
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru')
  await expect(editorOf(page).getByRole('heading', { level: 2 })).toBeVisible()
}

const russianTitle = 'Немного теории'
const russianText = 'Падежи: **ёж** и $x^2$'

test('[web-content-items/R7-S12] Enter in the Title field submits the editor form: one PATCH, and nothing while "Save" is disabled by a Save in flight', async ({
  page,
}) => {
  // given the theory item "Greetings" with "!" typed at the end of its title, the PATCH held
  const held = gate()
  const server = await openSavable(page, {
    rows: greetingRows(),
    save: async (route, apply) => {
      await held.opened
      await route.fulfill({ json: apply() })
    },
  })
  const form = formOf(page)
  await caretToEnd(form.title)
  await page.keyboard.type('!')
  await expect(form.note).toHaveText(en.items.editor.note.unsaved)
  const writes = trackWrites(page)

  // when the teacher presses Enter in the Title field, and again while the Save runs
  await form.title.press('Enter')
  await expect(form.save).toHaveAttribute('aria-busy', 'true')
  await form.title.press('Enter')

  // then one PATCH is sent, as a press of "Save" sends it
  await expect.poll(() => server.saves.length).toBe(1)
  expect(server.saves).toEqual([
    { version: 3, title: 'Greetings!', payload: { text: 'Hello' } },
  ])
  held.release()
  await expect(form.note).toHaveText(en.items.editor.note.saved)
  expect(writes).toEqual(
    ['/api/teacher/courses/c1/lessons/l1/parts/p1/items/i2'].map(
      (path) => `PATCH ${path}`,
    ),
  )
})

test('[web-content-items/R8-S3] Save sends one PATCH with the version, the title and the payload, and while it runs only "Save" is busy and "Discard" is disabled', async ({
  page,
}) => {
  const runs = [
    { name: 'title changed', ui: 'en', title: 'Hi', text: 'Hello!' },
    { name: 'title emptied', ui: 'en', title: '', text: 'Hello!' },
    { name: 'Russian', ui: 'ru', title: russianTitle, text: russianText },
  ] as const
  for (const run of runs) {
    // given B with the version 3, its title and text changed, and the PATCH held
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await page.evaluate(() => localStorage.removeItem('teachdash.lang'))
    const held = gate()
    const server = await openSavable(page, {
      rows: greetingRows(),
      save: async (route, apply) => {
        await held.opened
        await route.fulfill({ json: apply() })
      },
    })
    if (run.ui === 'ru') await russianCourse(page)
    const bundle = run.ui === 'ru' ? ru : en
    const form = formOf(page, bundle)
    await form.title.fill(run.title)
    await form.text.fill(run.text)
    await expect(form.note).toHaveText(bundle.items.editor.note.unsaved)
    const idle = (await form.save.boundingBox())!
    const writes = trackWrites(page)

    // when the teacher presses "Save", and presses it again while the request is held
    await form.save.click()
    await expect(form.save, run.name).toHaveAccessibleName(
      bundle.items.editor.saving,
    )
    await form.save.click({ force: true })

    // then exactly one PATCH is sent with the version 3, the title as typed (null when empty)
    // and the text as typed, every letter kept
    await expect.poll(() => server.saves.length).toBe(1)
    expect(server.saves, run.name).toEqual([
      {
        version: 3,
        title: run.title === '' ? null : run.title,
        payload: { text: run.text },
      },
    ])
    expect(writes, run.name).toEqual([
      'PATCH /api/teacher/courses/c1/lessons/l1/parts/p1/items/i2',
    ])
    // and "Save" reads "Saving…", busy, natively disabled and keeps its width
    await expect(form.save, run.name).toHaveAttribute('aria-busy', 'true')
    await expect(form.save, run.name).toBeDisabled()
    const busy = (await form.save.boundingBox())!
    expect(busy.width, run.name).toBeCloseTo(idle.width, 0)
    expect(busy.height, run.name).toBeCloseTo(idle.height, 1)
    // and the note keeps "Unsaved changes", with no second "Saving…" in the pane
    await expect(form.note, run.name).toHaveText(
      bundle.items.editor.note.unsaved,
    )
    await expect(
      editorOf(page).getByText(bundle.items.editor.saving),
      run.name,
    ).toHaveCount(1)
    // and "Discard" is natively disabled, and no status is announced
    await expect(form.discard, run.name).toBeDisabled()
    await expect(savedStatus(page, bundle), run.name).toHaveCount(0)
    // and the Title field and the textarea stay editable
    await expect(form.title, run.name).toBeEditable()
    await expect(form.text, run.name).toBeEditable()
    expect(server.saves, run.name).toHaveLength(1)

    held.release()
    await expect(form.save, run.name).toHaveText(bundle.items.editor.save)
  }
})

test('[web-content-items/R8-S4] Save with no unsaved changes still sends, and the next Save sends the answered version', async ({
  page,
}) => {
  // given B with the version 3, no title, the text "Hello" and no unsaved changes
  const server = await openSavable(page, {
    rows: [
      item('i1', 'Item A', 1),
      savedRow('i2', 'Hello', 2, null, 3),
      item('i3', 'Item C', 3),
    ],
  })
  const form = formOf(page)
  await expect(form.note).toHaveText(en.items.editor.note.saved)

  // when the teacher presses "Save" and the PATCH answers 200 with the version 4
  await form.save.click()

  // then one PATCH was sent with the saved values, and the note reads "Saved"
  await expect.poll(() => server.saves.length).toBe(1)
  await expect(form.save).toHaveText(en.items.editor.save)
  await expect(form.note).toHaveText(en.items.editor.note.saved)
  expect(server.saves).toEqual([
    { version: 3, title: null, payload: { text: 'Hello' } },
  ])
  // and the next Save sends the version 4
  await form.save.click()
  await expect.poll(() => server.saves.length).toBe(2)
  expect(server.saves[1]).toEqual({
    version: 4,
    title: null,
    payload: { text: 'Hello' },
  })
})

// Task 6.1 added the preview check of the fourth run.
test('[web-content-items/R8-S5] A successful Save shows "Saved", announces "Changes saved." and puts focus back on "Save", or leaves it where the teacher moved it', async ({
  page,
}) => {
  const runs = [
    { name: 'focus on Save', ui: 'en', title: 'Hi', text: 'Hello!' },
    { name: 'title with spaces', ui: 'en', title: '  Hi  ', text: 'Hello!' },
    { name: 'focus moved', ui: 'en', title: 'Hi', text: 'Hello!' },
    { name: 'Russian', ui: 'ru', title: russianTitle, text: russianText },
  ] as const
  for (const run of runs) {
    // given the Save of R8-S3 pressed with focus on "Save" and held
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await page.evaluate(() => localStorage.removeItem('teachdash.lang'))
    const held = gate()
    const server = await openSavable(page, {
      rows: greetingRows(),
      save: async (route, apply) => {
        await held.opened
        await route.fulfill({ json: apply() })
      },
    })
    if (run.ui === 'ru') await russianCourse(page)
    const bundle = run.ui === 'ru' ? ru : en
    const form = formOf(page, bundle)
    await form.title.fill(run.title)
    await form.text.fill(run.text)
    await form.save.click()
    await expect(form.save).toHaveAttribute('aria-busy', 'true')
    // in the third run the teacher moves focus to the textarea while the request is held
    if (run.name === 'focus moved') await form.text.focus()

    // when the answer arrives (the title stored trimmed, the version 4)
    held.release()

    // then the note reads "Saved" with the check icon, "Discard" is disabled and "Save" reads
    // "Save", enabled, with focus on it, or in the textarea in the third run
    await expect(form.note, run.name).toHaveText(bundle.items.editor.note.saved)
    await expect(form.note.locator('svg'), run.name).toHaveCount(1)
    await expect(form.discard, run.name).toBeDisabled()
    await expect(form.save, run.name).toHaveText(bundle.items.editor.save)
    await expect(form.save, run.name).toBeEnabled()
    await expect(form.save, run.name).not.toHaveAttribute('aria-busy', 'true')
    if (run.name === 'focus moved') {
      await expect(form.text, run.name).toBeFocused()
    } else {
      await expect(form.save, run.name).toBeFocused()
    }
    // and the hidden status announces "Changes saved." with no visible success banner
    await expect(savedStatus(page, bundle), run.name).toHaveCount(1)
    await expect(
      page.getByText(bundle.items.editor.saved),
      run.name,
    ).toHaveCount(1)
    expect(
      await savedStatus(page, bundle).evaluate(
        (el) => el.getBoundingClientRect().width,
      ),
      run.name,
    ).toBeLessThanOrEqual(1)
    // and the head, the row and the form show the answer
    const title = run.ui === 'ru' ? russianTitle : 'Hi'
    await expect(form.heading, run.name).toHaveText(title)
    await expect(form.title, run.name).toHaveValue(title)
    await expect(form.text, run.name).toHaveValue(run.text)
    await expect(itemRow(page, 'i2'), run.name).toContainText(run.text)
    // and in the fourth run the box (lang="ru") shows «Падежи: ёж и» with «ёж» in bold,
    // followed by the drawn formula
    if (run.ui === 'ru') {
      const box = previewOf(page)
      await expect(box, run.name).toHaveAttribute('lang', 'ru')
      await expect(box.locator('p'), run.name).toContainText('Падежи: ёж и')
      await expect(box.locator('p > strong'), run.name).toHaveText('ёж')
      await expect(box.locator('p .katex'), run.name).toHaveCount(1)
      expect(
        await box.locator('p').evaluate((paragraph) => {
          const strong = paragraph.querySelector('strong')!
          const formula = paragraph.querySelector('.katex')!
          return Boolean(
            strong.compareDocumentPosition(formula) &
            Node.DOCUMENT_POSITION_FOLLOWING,
          )
        }),
        run.name,
      ).toBe(true)
    }
    // and the next Save sends the version 4
    await form.save.click()
    await expect.poll(() => server.saves.length).toBe(2)
    expect(server.saves[1].version, run.name).toBe(4)
  }
})

test('[web-content-items/R8-S6] Text typed while a Save runs stays unsaved after the answer, and the next Save sends it with the new version', async ({
  page,
}) => {
  // given B with the version 3, untitled, its text "Hello" changed to "Hello!", the PATCH held
  const held = gate()
  const server = await openSavable(page, {
    rows: [
      item('i1', 'Item A', 1),
      savedRow('i2', 'Hello', 2, null, 3),
      item('i3', 'Item C', 3),
    ],
    save: async (route, apply, count) => {
      if (count === 1) await held.opened
      await route.fulfill({ json: apply() })
    },
  })
  const form = formOf(page)
  await form.text.fill('Hello!')
  await form.save.click()
  await expect(form.save).toHaveAttribute('aria-busy', 'true')
  await expect(form.discard).toBeDisabled()
  // and the teacher types "?" at the end of the text while it is held
  await caretToEnd(form.text)
  await page.keyboard.type('?')
  await expect(form.text).toHaveValue('Hello!?')
  await expect(form.discard).toBeDisabled()

  // when the PATCH answers 200 with the version 4 and the text "Hello!"
  held.release()

  // then the textarea holds "Hello!?", the note reads "Unsaved changes", and the head and the
  // row show the saved "Hello!"
  await expect(form.save).toHaveText(en.items.editor.save)
  await expect(form.text).toHaveValue('Hello!?')
  await expect(form.note).toHaveText(en.items.editor.note.unsaved)
  await expect(form.heading).toHaveText(en.items.types.theory.full)
  await expect(rowsOf(page).nth(1)).toContainText('Hello!')
  await expect(rowsOf(page).nth(1)).not.toContainText('Hello!?')
  // and "Discard" is enabled once the answer has arrived
  await expect(form.discard).toBeEnabled()
  // and the next Save sends the typed text with the version 4
  await form.save.click()
  await expect.poll(() => server.saves.length).toBe(2)
  expect(server.saves[1]).toEqual({
    version: 4,
    title: null,
    payload: { text: 'Hello!?' },
  })
  await expect(form.note).toHaveText(en.items.editor.note.saved)
})

test('[web-content-items/R8-S7] While a Save runs the head buttons and "Add item" are ignored, and while a move runs Save sends nothing', async ({
  page,
}) => {
  // first run: B with unsaved changes and its PATCH held
  const held = gate()
  const server = await openSavable(page, {
    rows: greetingRows(),
    save: async (route, apply) => {
      await held.opened
      await route.fulfill({ json: apply() })
    },
  })
  const form = formOf(page)
  await form.text.fill('Hello!')
  await form.save.click()
  await expect(form.save).toHaveAttribute('aria-busy', 'true')
  const writes = trackWrites(page)

  // when the teacher presses "Up", "Down" and "Delete" of the head and "Add item" of each part
  for (const button of [upOf(page), downOf(page), deleteOf(page)]) {
    await button.click()
    // the head's buttons are not disabled by the guard, so focus stays on the pressed one
    await expect(button).toBeEnabled()
    await expect(button).toBeFocused()
  }
  await addOf(page, 'p1').click()
  await addOf(page, 'p2').click()

  // then no request besides the held PATCH is sent and no dialog or picker opens
  await expect(dialogOf(page)).toHaveCount(0)
  await expect(pickerList(page)).toHaveCount(0)
  expect(writes).toEqual([])
  expect(server.patches).toEqual([])
  expect(server.saves).toHaveLength(1)
  held.release()
  await expect(form.note).toHaveText(en.items.editor.note.saved)

  // second run: a move of B held
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  const move = gate()
  const second = await openSavable(page, {
    rows: greetingRows(),
    patch: async (route, apply) => {
      await move.opened
      await route.fulfill({ json: apply() })
    },
  })
  await form.text.fill('Hello!')
  await downOf(page).click()

  // when the teacher presses "Save" while the move runs
  await form.save.click()
  await form.title.press('Enter')

  // then no PATCH is sent and the draft stays
  expect(second.patches).toEqual([{ position: 3 }])
  expect(second.saves).toEqual([])
  await expect(form.text).toHaveValue('Hello!')
  await expect(form.note).toHaveText(en.items.editor.note.unsaved)
  move.release()
  await positionLine(page, 'Item 3 of 3 in “Vocabulary”')
  expect(second.saves).toEqual([])
})

// Task 4.1 added the third run (another tab saved B, so the next Save answers 409).
test('[web-content-items/R8-S8] A move and a list reload keep the unsaved draft and its version, and a saved editor follows the listed item', async ({
  page,
}) => {
  for (const run of ['move', 'Try again'] as const) {
    // given B with the version 3, the title "Greetings" and the unsaved text "Hello!"; in the
    // second run the list request after the move fails
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    let failing = run === 'Try again'
    const server = await openSavable(page, {
      rows: greetingRows(),
      list: (route) =>
        failing
          ? route.fulfill(problemOf(500, 'INTERNAL_ERROR'))
          : route.fulfill({
              json: [
                item('i1', 'Item A', 1),
                item('i3', 'Item C', 2),
                savedRow('i2', 'Hello', 3, 'Greetings', 3),
              ],
            }),
    })
    const form = formOf(page)
    await form.text.fill('Hello!')

    // when the teacher presses "Down" and the move and the list answer, B keeping its version
    await downOf(page).click()
    if (run === 'Try again') {
      const retry = part(page, 'p1').getByRole('button', {
        name: en.ui.tryAgain,
      })
      await expect(retry).toBeVisible()
      failing = false
      await retry.click()
      await expect(retry).toHaveCount(0)
    }

    // then the textarea still holds "Hello!", the note reads "Unsaved changes", no dialog
    // opened, and the head reads "Item 3 of 3"
    await positionLine(page, 'Item 3 of 3 in “Vocabulary”')
    await expect(form.text, run).toHaveValue('Hello!')
    await expect(form.title, run).toHaveValue('Greetings')
    await expect(form.note, run).toHaveText(en.items.editor.note.unsaved)
    await expect(dialogOf(page), run).toHaveCount(0)
    // and the next Save sends the version 3 and succeeds
    await form.save.click()
    await expect.poll(() => server.saves.length).toBe(1)
    expect(server.saves[0], run).toEqual({
      version: 3,
      title: 'Greetings',
      payload: { text: 'Hello!' },
    })
    await expect(form.note, run).toHaveText(en.items.editor.note.saved)
  }

  {
    // third run: B with the unsaved text "Hello!", then saved in another tab with the title
    // "Welcome" and the text "Hello there" (the version 4) before the list after the move
    // answers; the PATCH answered as the backend checks the version
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    const server = await openConflicting(page, {
      list: (route) => {
        savedElsewhere(server)
        return route.fulfill({ json: numberedRows(server) })
      },
    })
    const form = formOf(page)
    await form.text.fill('Hello!')

    // when the teacher presses "Down" and the move and the list request after it answer
    await downOf(page).click()

    // then the textarea still holds "Hello!", the note reads "Unsaved changes", no dialog
    // opened, and the head reads "Item 3 of 3"
    await positionLine(page, 'Item 3 of 3 in “Vocabulary”')
    await expect(form.text).toHaveValue('Hello!')
    await expect(footerNote(page)).toHaveText(en.items.editor.note.unsaved)
    await expect(dialogOf(page)).toHaveCount(0)
    // and the head's heading reads "Welcome" and B's row "Hello there", the saved state
    await expect(form.heading).toHaveText('Welcome')
    await expect(itemRow(page, 'i2')).toContainText('Hello there')
    await expect(form.title).toHaveValue('Greetings')
    // and the next Save still sends the version 3, which answers 409, and the conflict of
    // R8-S15 follows
    await form.save.click()
    await expect(conflictOf(page).banner).toHaveText(
      en.items.editor.conflict.message,
    )
    expect(server.saves).toEqual([
      { version: 3, title: 'Greetings', payload: { text: 'Hello!' } },
    ])
    await expect(conflictOf(page).saveAgain).toBeVisible()
    await expect(form.text).toHaveValue('Hello!')
  }

  // fourth run: B with no unsaved changes, focus in the textarea, and B saved in another tab
  // (the title "Welcome", the text "Hello there", the version 4) before the list answers
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  const server = await openSavable(page, {
    rows: greetingRows(),
    list: (route) => {
      const rows = server.rows as Saved[]
      const index = rows.findIndex((row) => row.id === 'i2')
      rows[index] = {
        ...rows[index],
        title: 'Welcome',
        payload: { text: 'Hello there' },
        version: 4,
      }
      return route.fulfill({
        json: rows.map((row, position) => ({ ...row, position: position + 1 })),
      })
    },
  })
  const form = formOf(page)
  await form.text.focus()
  // "Down" is pressed by a click that moves no focus, as Safari's click does
  await downOf(page).dispatchEvent('click')

  // then the editor follows the listed item, the note reads "Saved" and focus stays in the
  // textarea
  await positionLine(page, 'Item 3 of 3 in “Vocabulary”')
  await expect(form.title).toHaveValue('Welcome')
  await expect(form.text).toHaveValue('Hello there')
  await expect(form.heading).toHaveText('Welcome')
  await expect(form.note).toHaveText(en.items.editor.note.saved)
  await expect(form.text).toBeFocused()
  // and the next Save sends the version 4
  await form.save.click()
  await expect.poll(() => server.saves.length).toBe(1)
  expect(server.saves[0]).toEqual({
    version: 4,
    title: 'Welcome',
    payload: { text: 'Hello there' },
  })
})

test('[web-content-items/R8-S9] "Delete" with unsaved changes opens only the delete dialog, "Keep item" keeps the draft, and the confirmed delete takes the changes with it', async ({
  page,
}) => {
  // given B with unsaved changes
  const server = await openDeletable(page, { rows: greetingRows() })
  const form = formOf(page)
  await form.title.fill('Hi')
  await form.text.fill('Hello!')
  await expect(form.note).toHaveText(en.items.editor.note.unsaved)

  // when the teacher presses "Delete" and activates "Keep item"
  await deleteOf(page).click()

  // then the delete dialog of R3-S14 opens, and no "Discard changes?" dialog
  await expect(dialogOf(page)).toHaveCount(1)
  await expect(keepOf(page)).toBeFocused()
  await expect(
    page.getByRole('dialog', { name: en.items.discard.title }),
  ).toHaveCount(0)
  await keepOf(page).click()
  // and "Keep item" closes it with the draft kept
  await expect(dialogOf(page)).toHaveCount(0)
  await expect(form.title).toHaveValue('Hi')
  await expect(form.text).toHaveValue('Hello!')
  await expect(form.note).toHaveText(en.items.editor.note.unsaved)

  // when the teacher presses "Delete" again and confirms "Delete item"
  await deleteOf(page).click()
  await expect(keepOf(page)).toBeFocused()
  await expect(
    page.getByRole('dialog', { name: en.items.discard.title }),
  ).toHaveCount(0)
  await confirmOf(page).click()

  // then the item is removed as R3-S17 says, the changes going with it with no question
  await expect(dialogOf(page)).toHaveCount(0)
  await expect(rowsOf(page)).toHaveCount(2)
  await expect(page).not.toHaveURL(/item=/)
  await expect(pane(page)).toContainText(en.items.editor.empty)
  await expect(rowsOf(page).nth(1)).toBeFocused()
  expect(server.deletes).toEqual(['i2'])
})

// ---- Save errors (task 3.2 of #119) ----

const NBSP = '\u00a0'

// A 400 `VALIDATION_FAILED` answer with the field errors given.
const invalidAnswer = (errors: { field: string; code: string }[]) => ({
  status: 400,
  contentType: 'application/problem+json',
  body: JSON.stringify({ status: 400, code: 'VALIDATION_FAILED', errors }),
})

// The banner of a failed Save, and the status note (the footer's last paragraph; the banner is
// a paragraph of the footer too).
const saveBanner = (page: Page) => editorOf(page).getByRole('alert')
const footerNote = (page: Page) =>
  editorOf(page).locator('footer > p:last-child')

// Where a field's text starts inside it: border plus padding on the top and the start side.
const textStart = (field: Locator) =>
  field.evaluate((element) => {
    const style = getComputedStyle(element)
    return [
      parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop),
      parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft),
    ]
  })

// A field marked invalid as web-client R30 says: `aria-invalid`, a 2px border in the danger
// text colour (the colour of its message), the message as its description, with the alert
// icon first and no `role="alert"`.
async function expectInvalid(field: Locator, message: string, run: string) {
  await expect(field, run).toHaveAttribute('aria-invalid', 'true')
  await expect(field, run).toHaveAccessibleDescription(message)
  const look = await field.evaluate((element) => {
    const note = document.getElementById(
      element.getAttribute('aria-describedby') ?? '',
    )!
    const style = getComputedStyle(element)
    return {
      text: note.textContent,
      role: note.getAttribute('role'),
      icon: note.firstElementChild?.tagName.toLowerCase(),
      width: style.borderTopWidth,
      danger: getComputedStyle(note).color,
    }
  })
  expect(look.text, run).toBe(message)
  expect(look.role, run).toBeNull()
  expect(look.icon, run).toBe('svg')
  expect(look.width, run).toBe('2px')
  // (the border colour has a short transition)
  await expect(field, run).toHaveCSS('border-top-color', look.danger)
}

test('[web-content-items/R7-S11] Errors at the theory text show at the textarea per code with focus on it, and blank and long texts go to the backend as typed', async ({
  page,
}) => {
  const long = 'a'.repeat(20001)
  const runs = [
    {
      name: 'REQUIRED',
      ui: 'en',
      text: '',
      code: 'REQUIRED',
      message: 'Enter the text.',
    },
    {
      name: 'TOO_LONG',
      ui: 'en',
      text: long,
      code: 'TOO_LONG',
      message: 'The text is too long: at most 20,000 characters.',
    },
    {
      name: 'INVALID_TYPE',
      ui: 'en',
      text: 'Hello!',
      code: 'INVALID_TYPE',
      message: 'This value is not valid. Check it.',
    },
    {
      name: 'REQUIRED ru',
      ui: 'ru',
      text: '',
      code: 'REQUIRED',
      message: 'Введите текст.',
    },
    {
      name: 'TOO_LONG ru',
      ui: 'ru',
      text: long,
      code: 'TOO_LONG',
      // Both spaces of the number and its unit are U+00A0.
      message:
        'Текст слишком длинный: не больше 20' +
        NBSP +
        '000' +
        NBSP +
        'символов.',
    },
  ] as const
  for (const run of runs) {
    // given B whose PATCH answers 400 VALIDATION_FAILED at `payload.text` with the run's code
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await page.evaluate(() => localStorage.removeItem('teachdash.lang'))
    const server = await openSavable(page, {
      rows: greetingRows(),
      save: (route) =>
        route.fulfill(
          invalidAnswer([{ field: 'payload.text', code: run.code }]),
        ),
    })
    if (run.ui === 'ru') await russianCourse(page)
    const bundle = run.ui === 'ru' ? ru : en
    const form = formOf(page, bundle)
    const start = await textStart(form.text)
    await form.text.fill(run.text)
    await expect(footerNote(page)).toHaveText(bundle.items.editor.note.unsaved)

    // when the teacher presses "Save"
    await form.save.click()

    // then the textarea is marked invalid with the run's message, its text not moved
    await expectInvalid(form.text, run.message, run.name)
    expect(await textStart(form.text), run.name).toEqual(start)
    // and focus is on the textarea, the typed text stays, no banner is shown and the note reads
    // "Unsaved changes"
    await expect(form.text, run.name).toBeFocused()
    await expect(form.text, run.name).toHaveValue(run.text)
    await expect(form.title, run.name).toHaveValue('Greetings')
    await expect(saveBanner(page), run.name).toHaveCount(0)
    await expect(form.title, run.name).not.toHaveAttribute('aria-invalid')
    await expect(footerNote(page), run.name).toHaveText(
      bundle.items.editor.note.unsaved,
    )
    await expect(form.save, run.name).toBeEnabled()
    // and the client sent the text as typed: no blank or length check of its own
    expect(server.saves, run.name).toEqual([
      { version: 3, title: 'Greetings', payload: { text: run.text } },
    ])
  }

  // and a text of only U+00A0 characters, which the backend accepts, is saved
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await page.evaluate(() => localStorage.removeItem('teachdash.lang'))
  const server = await openSavable(page, { rows: greetingRows() })
  const form = formOf(page)
  await form.text.fill(NBSP.repeat(3))
  await form.save.click()
  await expect(footerNote(page)).toHaveText(en.items.editor.note.saved)
  await expect(form.text).not.toHaveAttribute('aria-invalid')
  expect(server.saves).toEqual([
    { version: 3, title: 'Greetings', payload: { text: NBSP.repeat(3) } },
  ])
})

test('[web-content-items/R8-S13] Errors at the title show at the Title field per code with focus on it, and a long title goes to the backend as typed', async ({
  page,
}) => {
  const runs = [
    {
      name: 'TOO_LONG',
      ui: 'en',
      title: 'a'.repeat(201),
      code: 'TOO_LONG',
      message: 'The title is too long: at most 200 characters.',
    },
    {
      name: 'INVALID_FORMAT',
      ui: 'en',
      title: '!!!',
      code: 'INVALID_FORMAT',
      message: 'Use at least one letter or digit in the title.',
    },
    {
      name: 'INVALID_TYPE',
      ui: 'en',
      title: 'Hi',
      code: 'INVALID_TYPE',
      message: 'This value is not valid. Check it.',
    },
    {
      name: 'TOO_LONG ru',
      ui: 'ru',
      title: 'я'.repeat(201),
      code: 'TOO_LONG',
      // The space between the number and the word is U+00A0.
      message: 'Название слишком длинное: не больше 200' + NBSP + 'символов.',
    },
    {
      name: 'INVALID_FORMAT ru',
      ui: 'ru',
      title: '!!!',
      code: 'INVALID_FORMAT',
      message: 'Добавьте в' + NBSP + 'название хотя бы одну букву или цифру.',
    },
  ] as const
  for (const run of runs) {
    // given B whose PATCH answers 400 VALIDATION_FAILED at `title` with the run's code
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await page.evaluate(() => localStorage.removeItem('teachdash.lang'))
    const server = await openSavable(page, {
      rows: greetingRows(),
      save: (route) =>
        route.fulfill(invalidAnswer([{ field: 'title', code: run.code }])),
    })
    if (run.ui === 'ru') await russianCourse(page)
    const bundle = run.ui === 'ru' ? ru : en
    const form = formOf(page, bundle)
    const start = await textStart(form.title)
    await form.title.fill(run.title)
    await form.text.fill('Hello!')

    // when the teacher presses "Save"
    await form.save.click()

    // then the Title field is marked invalid with the run's message, its text not moved
    await expectInvalid(form.title, run.message, run.name)
    // (an input centres its line, so only the start side matters)
    expect((await textStart(form.title))[1], run.name).toBe(start[1])
    // and focus is on the Title field, the typed title and text stay, no banner is shown, and
    // the textarea is not marked invalid
    await expect(form.title, run.name).toBeFocused()
    await expect(form.title, run.name).toHaveValue(run.title)
    await expect(form.text, run.name).toHaveValue('Hello!')
    await expect(saveBanner(page), run.name).toHaveCount(0)
    await expect(form.text, run.name).not.toHaveAttribute('aria-invalid')
    await expect(footerNote(page), run.name).toHaveText(
      bundle.items.editor.note.unsaved,
    )
    // and the client sent the title as typed: no length check of its own
    expect(server.saves, run.name).toEqual([
      { version: 3, title: run.title, payload: { text: 'Hello!' } },
    ])
  }
})

test('[web-content-items/R8-S14] A failure that names no shown field is a danger banner at the top of the footer, with focus on "Save", and the next Save removes it', async ({
  page,
}) => {
  const runs = [
    {
      name: '500',
      answer: (route: Route) => route.fulfill(problemOf(500, 'INTERNAL_ERROR')),
      message: 'Something went wrong. Please try again.',
    },
    {
      name: 'network error',
      answer: (route: Route) => route.abort('failed'),
      message: 'Something went wrong. Please try again.',
    },
    {
      name: 'bare payload',
      answer: (route: Route) =>
        route.fulfill(
          invalidAnswer([{ field: 'payload', code: 'INVALID_FORMAT' }]),
        ),
      message: 'Some of the entered values are not valid.',
    },
    {
      name: 'version',
      answer: (route: Route) =>
        route.fulfill(invalidAnswer([{ field: 'version', code: 'REQUIRED' }])),
      message: 'Some of the entered values are not valid.',
    },
    {
      name: 'MALFORMED_REQUEST',
      answer: (route: Route) =>
        route.fulfill(problemOf(400, 'MALFORMED_REQUEST')),
      message: 'The request could not be understood.',
    },
  ]
  for (const run of runs) {
    // given B with unsaved changes, the first PATCH answered as the run says and the second
    // held
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    const held = gate()
    const server = await openSavable(page, {
      rows: greetingRows(),
      save: async (route, apply, count) => {
        if (count === 1) return run.answer(route)
        await held.opened
        await route.fulfill({ json: apply() })
      },
    })
    const form = formOf(page)
    await form.title.fill('Hi')
    await form.text.fill('Hello!')

    // when the teacher presses "Save"
    await form.save.click()

    // then a danger banner with role="alert" reads the run's message at the top of the footer,
    // above the buttons and the note, not touching them
    await expect(saveBanner(page), run.name).toHaveText(run.message)
    await expect(
      editorOf(page).locator('footer [role="alert"]'),
      run.name,
    ).toHaveCount(1)
    const banner = (await saveBanner(page).boundingBox())!
    const save = (await form.save.boundingBox())!
    const note = (await footerNote(page).boundingBox())!
    expect(banner.y + banner.height, run.name).toBeLessThan(save.y)
    expect(banner.y + banner.height, run.name).toBeLessThan(note.y)
    // and the typed title and text stay, no field is marked invalid, the note reads "Unsaved
    // changes", and "Save" is enabled with its idle label and focus on it
    await expect(form.title, run.name).toHaveValue('Hi')
    await expect(form.text, run.name).toHaveValue('Hello!')
    await expect(
      editorOf(page).locator('form [aria-invalid="true"]'),
      run.name,
    ).toHaveCount(0)
    await expect(footerNote(page), run.name).toHaveText(
      en.items.editor.note.unsaved,
    )
    await expect(form.save, run.name).toBeEnabled()
    await expect(form.save, run.name).toHaveText(en.items.editor.save)
    await expect(form.save, run.name).not.toHaveAttribute('aria-busy', 'true')
    await expect(form.save, run.name).toBeFocused()

    // and the next press of "Save" removes the banner as the request starts and sends it again
    await form.save.click()
    await expect(form.save, run.name).toHaveAttribute('aria-busy', 'true')
    await expect(saveBanner(page), run.name).toHaveCount(0)
    await expect.poll(() => server.saves.length, run.name).toBe(2)
    expect(server.saves, run.name).toEqual([
      { version: 3, title: 'Hi', payload: { text: 'Hello!' } },
      { version: 3, title: 'Hi', payload: { text: 'Hello!' } },
    ])
    held.release()
    await expect(footerNote(page), run.name).toHaveText(
      en.items.editor.note.saved,
    )
    await expect(saveBanner(page), run.name).toHaveCount(0)
  }
})

// ---- Version conflict (task 4.1 of #119) ----

// The conflict banner of the open item and its buttons, in the UI language `bundle`.
function conflictOf(page: Page, bundle: typeof en = en) {
  const editor = editorOf(page)
  const named = (name: string) =>
    editor.getByRole('button', { name, exact: true })
  return {
    banner: editor.getByRole('alert'),
    saveAgain: named(bundle.items.editor.conflict.saveAgain),
    load: named(bundle.items.editor.conflict.load),
    tryAgain: named(bundle.ui.tryAgain),
  }
}

// The gone banner of the open item and its "Close item", in the UI language `bundle`.
function goneOf(page: Page, bundle: typeof en = en) {
  const editor = editorOf(page)
  return {
    banner: editor.getByRole('alert'),
    close: editor.getByRole('button', {
      name: bundle.items.editor.gone.close,
      exact: true,
    }),
  }
}

// B deleted in another tab: the backend no longer holds it, so its PATCH answers 404 and the
// list leaves it out (R8-S18, R8-S19).
function deletedElsewhere(server: { rows: Row[] }) {
  server.rows = server.rows.filter((row) => row.id !== 'i2')
}

// B saved in another tab: by default the title "Welcome", the text "Hello there" and the
// version 4 (R8-S15).
function savedElsewhere(
  server: { rows: Row[] },
  change: { title: string; text: string; version: number } = {
    title: 'Welcome',
    text: 'Hello there',
    version: 4,
  },
) {
  const rows = server.rows as Saved[]
  const index = rows.findIndex((row) => row.id === 'i2')
  rows[index] = {
    ...rows[index],
    title: change.title,
    payload: { text: change.text },
    version: change.version,
  }
}

// The rows as the backend lists them now.
const numberedRows = (server: { rows: Row[] }) =>
  server.rows.map((row, index) => ({ ...row, position: index + 1 }))

// The rows A, B and C with B open (`greetingRows`), the PATCH answered as the backend checks
// it: 404 `NOT_FOUND` when B is no longer stored, 409 `VERSION_CONFLICT` when the version sent
// is not the stored one, else the stored item with the next version. `held` holds the PATCH of the count given until `held.release()`.
async function openConflicting(
  page: Page,
  options: {
    list?: (route: Route, count: number) => Promise<void> | void
    held?: { count: number; gate: ReturnType<typeof gate> }
  } = {},
) {
  const server = await openSavable(page, {
    rows: greetingRows(),
    list: options.list,
    save: async (route, apply, count) => {
      if (options.held?.count === count) await options.held.gate.opened
      const body = route.request().postDataJSON() as SaveBody
      const stored = (server.rows as Saved[]).find((row) => row.id === 'i2')
      if (stored === undefined) {
        return route.fulfill(problemOf(404, 'NOT_FOUND'))
      }
      if (body.version !== stored.version) {
        return route.fulfill(problemOf(409, 'VERSION_CONFLICT'))
      }
      await route.fulfill({ json: apply() })
    },
  })
  return server
}

// The vertical gap in px between the bottom of `above` and the top of `below`.
async function verticalGap(above: Locator, below: Locator) {
  const [top, bottom] = [
    (await above.boundingBox())!,
    (await below.boundingBox())!,
  ]
  return bottom.y - (top.y + top.height)
}

test('[web-content-items/R8-S15] A version conflict keeps the typed title and text, says what happened with "Save again" and "Load saved version", and its list request shows the saved state in the head and the row', async ({
  page,
}) => {
  for (const bundle of [en, ru]) {
    const run = bundle === en ? 'en' : 'ru'
    // given B opened at the version 3, its title changed to "Hi" and its text to "Hello!",
    // and B then saved in another tab as "Welcome" and "Hello there" (the version 4); the list
    // request sent after the 409 held
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await page.setViewportSize({ width: 1280, height: 800 })
    const listed = gate()
    let holding = false
    const server = await openConflicting(page, {
      list: async (route) => {
        if (holding) await listed.opened
        await route.fulfill({ json: numberedRows(server) })
      },
    })
    // (the reload that switches to Russian lists the rows at once)
    if (bundle === ru) await russianCourse(page)
    holding = true
    const form = formOf(page, bundle)
    const conflict = conflictOf(page, bundle)
    await form.title.fill('Hi')
    await form.text.fill('Hello!')
    savedElsewhere(server)
    const lists = server.lists
    const writes = trackWrites(page)

    // when the teacher presses "Save" and the PATCH answers 409 VERSION_CONFLICT
    await form.save.click()

    // then a danger banner with role="alert" says what happened, followed by the secondary
    // buttons "Save again" and "Load saved version", at the top of the footer region
    await expect(conflict.banner, run).toHaveText(
      bundle.items.editor.conflict.message,
    )
    await expect(
      editorOf(page).locator('footer [role="alert"]'),
      run,
    ).toHaveCount(1)
    await expect(conflict.saveAgain, run).toBeVisible()
    await expect(conflict.load, run).toBeVisible()
    const secondary = await form.discard.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    )
    await expect(conflict.saveAgain, run).toHaveCSS(
      'background-color',
      secondary,
    )
    await expect(conflict.load, run).toHaveCSS('background-color', secondary)
    // and the typed title and text stay, the note reads "Unsaved changes", focus is on "Save"
    await expect(form.title, run).toHaveValue('Hi')
    await expect(form.text, run).toHaveValue('Hello!')
    await expect(footerNote(page), run).toHaveText(
      bundle.items.editor.note.unsaved,
    )
    await expect(form.save, run).toBeFocused()

    // and while the list request runs, "Save", "Save again" and "Load saved version" send
    // nothing and open nothing
    await expect.poll(() => server.lists - lists, run).toBe(1)
    await form.save.click()
    await conflict.saveAgain.click()
    await conflict.load.click()
    await expect(dialogOf(page), run).toHaveCount(0)
    expect(server.saves, run).toHaveLength(1)

    // when the list answers
    listed.release()

    // then the head's heading reads "Welcome" and B's row shows "Hello there", the saved
    // state, while the editor keeps the typed title and text and the banner stays
    await expect(form.heading, run).toHaveText('Welcome')
    await expect(itemRow(page, 'i2'), run).toContainText('Hello there')
    await expect(form.title, run).toHaveValue('Hi')
    await expect(form.text, run).toHaveValue('Hello!')
    await expect(footerNote(page), run).toHaveText(
      bundle.items.editor.note.unsaved,
    )
    await expect(conflict.banner, run).toHaveText(
      bundle.items.editor.conflict.message,
    )
    // and one list request was sent after the 409, and only the one PATCH
    expect(server.lists - lists, run).toBe(1)
    expect(writes, run).toEqual([
      'PATCH /api/teacher/courses/c1/lessons/l1/parts/p1/items/i2',
    ])
    // and the banner's buttons sit under it and the footer's buttons under those, none
    // touching, the banner's group closer together than the footer's row
    const inGroup = await verticalGap(conflict.banner, conflict.saveAgain)
    const toFooter = await verticalGap(conflict.saveAgain, form.save)
    expect(inGroup, run).toBeGreaterThan(0)
    expect(toFooter, run).toBeGreaterThan(inGroup)
    const [again, load] = [
      (await conflict.saveAgain.boundingBox())!,
      (await conflict.load.boundingBox())!,
    ]
    expect(again.x + again.width, run).toBeLessThan(load.x)
  }
})

test('[web-content-items/R8-S16] "Save again" and "Save" send the typed text with the fresh version, replace the other change, and a further conflict shows the banner again', async ({
  page,
}) => {
  for (const pressed of ['Save again', 'Save'] as const) {
    // given the conflict of R8-S15 after the list answered with B at the version 4; the next
    // PATCH held
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    const held = gate()
    const server = await openConflicting(page, {
      held: { count: 2, gate: held },
    })
    const form = formOf(page)
    const conflict = conflictOf(page)
    await form.title.fill('Hi')
    await form.text.fill('Hello!')
    savedElsewhere(server)
    await form.save.click()
    await expect(form.heading, pressed).toHaveText('Welcome')

    // when the teacher presses "Save again" (twice at once, the second press ignored), in the
    // second run the footer's "Save"
    if (pressed === 'Save again') {
      await conflict.saveAgain.evaluate((element: HTMLButtonElement) => {
        element.click()
        element.click()
      })
    } else {
      await form.save.click()
    }

    // then while the PATCH runs the banner is gone and the footer's "Save" reads "Saving…"
    // with aria-busy
    await expect(form.save, pressed).toHaveAttribute('aria-busy', 'true')
    await expect(form.save, pressed).toHaveAccessibleName(
      en.items.editor.saving,
    )
    await expect(conflict.banner, pressed).toHaveCount(0)
    // and one PATCH is sent with the version 4 and the typed title and text
    await expect.poll(() => server.saves.length, pressed).toBe(2)
    expect(server.saves[1], pressed).toEqual({
      version: 4,
      title: 'Hi',
      payload: { text: 'Hello!' },
    })

    // when it answers 200 with the version 5
    held.release()

    // then the note reads "Saved", the head "Hi", the row "Hello!", "Changes saved." is
    // announced and focus is on "Save", never on <body>
    await expect(footerNote(page), pressed).toHaveText(
      en.items.editor.note.saved,
    )
    await expect(conflict.banner, pressed).toHaveCount(0)
    await expect(form.heading, pressed).toHaveText('Hi')
    await expect(itemRow(page, 'i2'), pressed).toContainText('Hello!')
    await expect(savedStatus(page), pressed).toHaveText(en.items.editor.saved)
    await expect(form.save, pressed).toBeFocused()
    expect(server.saves, pressed).toHaveLength(2)
    // and the other tab's change is replaced: the backend holds B as "Hi", "Hello!", version 5
    expect(
      (server.rows as Saved[]).find((row) => row.id === 'i2'),
      pressed,
    ).toMatchObject({ title: 'Hi', payload: { text: 'Hello!' }, version: 5 })
  }

  // when a third change is saved elsewhere meanwhile (the version 6), the teacher types and
  // presses "Save", and then, after a fourth change (the version 7), "Save again"
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  const server = await openConflicting(page)
  const form = formOf(page)
  const conflict = conflictOf(page)
  await form.text.fill('Hello!')
  savedElsewhere(server, { title: 'Welcome', text: 'Hello there', version: 4 })
  await form.save.click()
  await expect(conflict.saveAgain).toBeVisible()
  await conflict.saveAgain.click()
  await expect(footerNote(page)).toHaveText(en.items.editor.note.saved)
  savedElsewhere(server, { title: 'Third', text: 'Third text', version: 6 })
  await form.text.fill('Hello!?')
  let lists = server.lists
  await form.save.click()

  // then the banner of R8-S15 is shown again, the list is requested again, and focus is on
  // "Save"
  await expect(conflict.banner).toHaveText(en.items.editor.conflict.message)
  await expect.poll(() => server.lists - lists).toBe(1)
  await expect(form.heading).toHaveText('Third')
  await expect(form.save).toBeFocused()
  savedElsewhere(server, { title: 'Fourth', text: 'Fourth text', version: 7 })
  lists = server.lists
  await conflict.saveAgain.click()
  await expect(form.heading).toHaveText('Fourth')
  await expect(conflict.banner).toHaveText(en.items.editor.conflict.message)
  expect(server.lists - lists).toBe(1)
  await expect(form.save).toBeFocused()
  await expect(form.text).toHaveValue('Hello!?')
  expect(server.saves.map((body) => body.version)).toEqual([3, 4, 5, 6])
  // and the next "Save again" replaces the fourth change
  await conflict.saveAgain.click()
  await expect(footerNote(page)).toHaveText(en.items.editor.note.saved)
  await expect(form.save).toBeFocused()
  expect(server.saves.at(-1)).toEqual({
    version: 7,
    title: 'Greetings',
    payload: { text: 'Hello!?' },
  })

  // when after a fifth change (the version 9) and its conflict B is deleted in another tab, so
  // "Save again" answers 404
  savedElsewhere(server, { title: 'Fifth', text: 'Fifth text', version: 9 })
  await form.text.fill('Hello!?!')
  await form.save.click()
  await expect(form.heading).toHaveText('Fifth')
  deletedElsewhere(server)
  await conflict.saveAgain.click()

  // then focus is on "Close item" of the gone state (R8-S19), never on <body>, although the
  // pressed "Save again" has left the page, and "Save" is no longer shown
  const gone = goneOf(page)
  await expect(gone.banner).toHaveText(en.items.editor.gone.message)
  await expect(gone.close).toBeFocused()
  await expect(form.save).toHaveCount(0)
  await expect(conflict.saveAgain).toHaveCount(0)
  await expect(form.text).toHaveValue('Hello!?!')
  expect(server.saves.at(-1)?.version).toBe(9)
})

// Task 6.1 added the preview check (the preview shows the stored text).
test('[web-content-items/R8-S17] "Load saved version" asks "Discard changes?" first and then shows the stored title and text', async ({
  page,
}) => {
  // given the conflict of R8-S15 after the list answered with B at the version 4
  const server = await openConflicting(page)
  const form = formOf(page)
  const conflict = conflictOf(page)
  await form.title.fill('Hi')
  await form.text.fill('Hello!')
  savedElsewhere(server)
  await form.save.click()
  await expect(form.heading).toHaveText('Welcome')
  const writes = trackWrites(page)

  // when the teacher presses "Load saved version"
  await conflict.load.click()

  // then the "Discard changes?" dialog opens and nothing is sent
  const dialog = dialogOf(page)
  await expect(dialog).toHaveAccessibleName(en.items.discard.title)
  await expect(
    dialog.getByRole('button', { name: en.items.discard.cancel }),
  ).toBeFocused()

  // when the teacher activates "Keep editing"
  await dialog.getByRole('button', { name: en.items.discard.cancel }).click()

  // then the dialog closes with the banner and the typed title and text kept, and focus on
  // "Load saved version"
  await expect(dialog).toHaveCount(0)
  await expect(conflict.banner).toHaveText(en.items.editor.conflict.message)
  await expect(form.title).toHaveValue('Hi')
  await expect(form.text).toHaveValue('Hello!')
  await expect(conflict.load).toBeFocused()

  // when the teacher types more, presses "Load saved version" again and activates "Discard
  // changes"
  await caretToEnd(form.text)
  await page.keyboard.type('?')
  await expect(form.text).toHaveValue('Hello!?')
  await conflict.load.click()
  await dialog.getByRole('button', { name: en.items.discard.confirm }).click()

  // then the editor shows the stored title "Welcome" and text "Hello there", the banner is
  // gone, the note reads "Saved" and focus is on the Title field
  await expect(dialog).toHaveCount(0)
  await expect(form.title).toHaveValue('Welcome')
  await expect(form.text).toHaveValue('Hello there')
  await expect(previewOf(page)).toHaveText('Hello there')
  await expect(conflict.banner).toHaveCount(0)
  await expect(footerNote(page)).toHaveText(en.items.editor.note.saved)
  await expect(form.title).toBeFocused()
  expect(writes).toEqual([])
  // and the next Save sends the version 4
  await form.save.click()
  await expect.poll(() => server.saves.length).toBe(2)
  expect(server.saves[1]).toEqual({
    version: 4,
    title: 'Welcome',
    payload: { text: 'Hello there' },
  })
  await expect(footerNote(page)).toHaveText(en.items.editor.note.saved)
})

test('[web-content-items/R8-S18] A failed list request after a conflict keeps the banner with "Try again", once it answers the banner offers "Save again" with focus on it, and a list without the item shows the gone state', async ({
  page,
}) => {
  for (const bundle of [en, ru]) {
    const run = bundle === en ? 'en' : 'ru'
    // given the conflict of R8-S15 with the list request after the 409 answered 500, and the
    // list request of "Try again" held
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    // (the reload that switches to Russian lists the rows at once)
    let mode: 'pass' | 'fail' | 'hold' = 'pass'
    const listed = gate()
    const server = await openConflicting(page, {
      list: async (route) => {
        if (mode === 'fail') {
          return route.fulfill(problemOf(500, 'INTERNAL_ERROR'))
        }
        if (mode === 'hold') await listed.opened
        await route.fulfill({ json: numberedRows(server) })
      },
    })
    if (bundle === ru) await russianCourse(page)
    mode = 'fail'
    const form = formOf(page, bundle)
    const conflict = conflictOf(page, bundle)
    await form.title.fill('Hi')
    await form.text.fill('Hello!')
    savedElsewhere(server)

    // when the teacher presses "Save" and the list request after the 409 fails
    await form.save.click()

    // then the banner keeps its text, adds "The saved version could not be loaded." and shows
    // the secondary "Try again" in place of "Save again" and "Load saved version"
    await expect(conflict.tryAgain, run).toBeVisible()
    await expect(conflict.banner, run).toContainText(
      bundle.items.editor.conflict.message,
    )
    await expect(conflict.banner, run).toContainText(
      bundle.items.editor.conflict.reloadFailed,
    )
    await expect(conflict.saveAgain, run).toHaveCount(0)
    await expect(conflict.load, run).toHaveCount(0)
    // and the typed title and text stay, and the rows keep B's old text with no notice
    await expect(form.title, run).toHaveValue('Hi')
    await expect(form.text, run).toHaveValue('Hello!')
    await expect(form.heading, run).toHaveText('Greetings')
    await expect(part(page, 'p1').getByRole('alert'), run).toHaveCount(0)

    // when the teacher presses "Try again" and its list request runs
    mode = 'hold'
    await conflict.tryAgain.click()

    // then "Try again" keeps the focus, is aria-disabled and sends nothing more when pressed
    await expect(conflict.tryAgain, run).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    await expect(conflict.tryAgain, run).toBeFocused()
    const lists = server.lists
    await conflict.tryAgain.click({ force: true })
    expect(server.lists, run).toBe(lists)

    // when the list answers with B at the version 4
    listed.release()

    // then the banner is that of R8-S15 with "Save again" and "Load saved version", focus is
    // on "Save again", and the head shows the saved state
    await expect(conflict.saveAgain, run).toBeFocused()
    await expect(conflict.load, run).toBeVisible()
    await expect(conflict.tryAgain, run).toHaveCount(0)
    await expect(conflict.banner, run).toHaveText(
      bundle.items.editor.conflict.message,
    )
    await expect(form.heading, run).toHaveText('Welcome')
    await expect(form.text, run).toHaveValue('Hello!')
    // and "Save again" sends the version 4
    await conflict.saveAgain.click()
    await expect(footerNote(page), run).toHaveText(
      bundle.items.editor.note.saved,
    )
    expect(
      server.saves.map((body) => body.version),
      run,
    ).toEqual([3, 4])
  }

  // given in a second run the list request after the 409 answering without B, B having been
  // deleted in another tab; also with the part's list answered 404 ("Vocabulary" deleted too),
  // and with the list first failing and then, through "Try again", answering without B
  await page.evaluate(() => localStorage.removeItem('teachdash.lang'))
  for (const variant of ['without B', 'part 404', 'try again'] as const) {
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    let mode: 'pass' | 'fail' | 'gone' = 'pass'
    const server = await openConflicting(page, {
      list: async (route) => {
        if (mode === 'fail') {
          return route.fulfill(problemOf(500, 'INTERNAL_ERROR'))
        }
        if (mode === 'gone') {
          deletedElsewhere(server)
          if (variant === 'part 404') {
            return route.fulfill(problemOf(404, 'NOT_FOUND'))
          }
        }
        await route.fulfill({ json: numberedRows(server) })
      },
    })
    const form = formOf(page)
    const conflict = conflictOf(page)
    const gone = goneOf(page)
    await form.title.fill('Hi')
    await form.text.fill('Hello!')
    savedElsewhere(server)
    mode = variant === 'try again' ? 'fail' : 'gone'

    // when the teacher presses "Save" and the list answers (after "Try again")
    await form.save.click()
    if (variant === 'try again') {
      await expect(conflict.tryAgain, variant).toBeVisible()
      mode = 'gone'
      await conflict.tryAgain.click()
    }

    // then the editor shows the state of R8-S19: the gone banner with "Close item" focused, no
    // conflict buttons, "Save" or "Discard", the typed title and text kept
    await expect(gone.banner, variant).toHaveText(en.items.editor.gone.message)
    await expect(gone.close, variant).toBeFocused()
    await expect(conflict.saveAgain, variant).toHaveCount(0)
    await expect(conflict.load, variant).toHaveCount(0)
    await expect(conflict.tryAgain, variant).toHaveCount(0)
    await expect(form.save, variant).toHaveCount(0)
    await expect(form.discard, variant).toHaveCount(0)
    await expect(form.title, variant).toHaveValue('Hi')
    await expect(form.text, variant).toHaveValue('Hello!')
    await expect(footerNote(page), variant).toHaveText(
      en.items.editor.note.unsaved,
    )
    // and B's row stays until the item is closed, with no alert above the rows
    await expect(itemRow(page, 'i2'), variant).toBeVisible()
    await expect(page, variant).toHaveURL(/\?item=i2$/)
    await expect(part(page, 'p1').getByRole('alert'), variant).toHaveCount(0)
    expect(server.saves, variant).toHaveLength(1)
  }
})

// Task 4.1, with the guard from the gone state from task 5.1 (another item and "Add item" here,
// the phone back control in `itemsPhone.spec.ts`; the rail and tree links ask through the same
// guard, task 5.1's second slice).
test('[web-content-items/R8-S19] A Save answered 404 shows the gone banner with "Close item" in place of "Save" and "Discard", keeps the typed text editable and the row, and Enter in the Title field sends nothing', async ({
  page,
}) => {
  for (const bundle of [en, ru]) {
    const run = bundle === en ? 'en' : 'ru'
    // given B with unsaved changes at 1280, B deleted in another tab, so the PATCH answers 404
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await page.setViewportSize({ width: 1280, height: 800 })
    const server = await openConflicting(page)
    if (bundle === ru) await russianCourse(page)
    const form = formOf(page, bundle)
    const gone = goneOf(page, bundle)
    await form.title.fill('Hi')
    await form.text.fill('Hello!')
    deletedElsewhere(server)

    // when the teacher presses "Save"
    await form.save.click()

    // then a danger banner with role="alert" at the top of the footer region says the item no
    // longer exists, followed by the secondary "Close item", and "Save" and "Discard" are gone
    await expect(gone.banner, run).toHaveText(bundle.items.editor.gone.message)
    await expect(
      editorOf(page).locator('footer [role="alert"]'),
      run,
    ).toHaveCount(1)
    await expect(gone.close, run).toBeVisible()
    await expect(form.save, run).toHaveCount(0)
    await expect(form.discard, run).toHaveCount(0)
    await page.mouse.move(0, 0)
    await expect(gone.close, run).toHaveCSS(
      'background-color',
      await tokenColour(page, '--color-surface'),
    )
    // and focus is on "Close item", the typed title and text stay, the row of B stays
    await expect(gone.close, run).toBeFocused()
    await expect(form.title, run).toHaveValue('Hi')
    await expect(form.text, run).toHaveValue('Hello!')
    await expect(itemRow(page, 'i2'), run).toBeVisible()
    await expect(page, run).toHaveURL(/\?item=i2$/)
    // and the banner, "Close item" and the note sit one under the other, none touching
    expect(await verticalGap(gone.banner, gone.close), run).toBeGreaterThan(0)
    expect(
      await verticalGap(gone.close, footerNote(page)),
      run,
    ).toBeGreaterThan(0)
    // and the fields stay editable and the note reads "Unsaved changes"
    await expect(form.title, run).toBeEditable()
    await expect(form.text, run).toBeEditable()
    await caretToEnd(form.text)
    await page.keyboard.type('?')
    await expect(form.text, run).toHaveValue('Hello!?')
    await expect(footerNote(page), run).toHaveText(
      bundle.items.editor.note.unsaved,
    )

    // when the teacher presses Enter in the Title field
    await form.title.focus()
    await page.keyboard.press('Enter')

    // then nothing is sent, the banner stays and focus stays in the Title field
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(resolve)),
    )
    await expect(gone.banner, run).toHaveText(bundle.items.editor.gone.message)
    await expect(form.title, run).toBeFocused()
    expect(server.saves, run).toHaveLength(1)

    // when the teacher chooses another item from this state
    const rowA = itemRow(page, 'i1')
    await rowA.click()

    // then "Discard changes?" opens with ?item still naming B, and "Keep editing" keeps the
    // gone state with the typed text and focus on the row of A
    await expect(keepEditingOf(page, bundle), run).toBeFocused()
    await expect(page, run).toHaveURL(/\?item=i2$/)
    await keepEditingOf(page, bundle).click()
    await expect(dialogOf(page), run).toHaveCount(0)
    await expect(rowA, run).toBeFocused()
    await expect(gone.banner, run).toHaveText(bundle.items.editor.gone.message)
    await expect(form.text, run).toHaveValue('Hello!?')

    // and "Add item" asks too before its picker opens, Escape keeping the state
    const add = part(page, 'p1').getByRole('button', { name: bundle.items.add })
    await add.click()
    await expect(keepEditingOf(page, bundle), run).toBeFocused()
    await expect(add, run).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Escape')
    await expect(dialogOf(page), run).toHaveCount(0)
    await expect(add, run).toBeFocused()
    await expect(form.text, run).toHaveValue('Hello!?')

    // and a guarded link asks too: the rail's courses link, Escape keeping the state with
    // focus on the link and the address unchanged (R8-S25)
    const courses = page
      .getByRole('navigation', { name: bundle.rail.label })
      .getByRole('link', { name: bundle.rail.courses, exact: true })
    await courses.click()
    await expect(keepEditingOf(page, bundle), run).toBeFocused()
    await expect(page, run).toHaveURL(/\/lessons\/l1\?item=i2$/)
    await page.keyboard.press('Escape')
    await expect(dialogOf(page), run).toHaveCount(0)
    await expect(courses, run).toBeFocused()
    await expect(page, run).toHaveURL(/\/lessons\/l1\?item=i2$/)
    await expect(gone.banner, run).toHaveText(bundle.items.editor.gone.message)
    await expect(form.text, run).toHaveValue('Hello!?')

    // and "Discard changes" leaves to A, sending nothing
    await rowA.click()
    await discardChangesOf(page, bundle).click()
    await expect(page, run).toHaveURL(/\?item=i1$/)
    await expect(rowA, run).toBeFocused()
    await expect(gone.banner, run).toHaveCount(0)
    expect(server.saves, run).toHaveLength(1)
  }
})

test('[web-content-items/R8-S20] "Close item" leaves with no dialog through the gone path, the part leaves when it is gone too, and after the page\'s own gone path it only clears the selection', async ({
  page,
}) => {
  // given the banner of R8-S19 at 1280
  const server = await openConflicting(page)
  const form = formOf(page)
  const gone = goneOf(page)
  await form.text.fill('Hello!')
  deletedElsewhere(server)
  await form.save.click()
  await expect(gone.close).toBeFocused()
  const lists = server.lists

  // when the teacher presses "Close item"
  await gone.close.click()

  // then no dialog opens and the item leaves as R3-S13 says: the alert above the rows, the row
  // removed, the selection and ?item cleared, the list requested again and focus on the next
  // row
  await expect(dialogOf(page)).toHaveCount(0)
  const alert = part(page, 'p1').getByRole('alert')
  await expect(alert).toHaveText(en.items.errors.gone)
  await expect(itemRow(page, 'i2')).toHaveCount(0)
  await expect(page).not.toHaveURL(/item=/)
  await expect(pane(page)).toContainText(en.items.editor.empty)
  await expect.poll(() => server.lists).toBe(lists + 1)
  await expect(itemRow(page, 'i3')).toBeFocused()
  const list = page.getByRole('list', { name: 'Items in “Vocabulary”' })
  expect(await gapBetween(alert, list)).toBe(8)

  // given in a third run "Vocabulary" itself deleted in another tab: its list answers 404 and
  // the parts list no longer holds it
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  const third = await openConflicting(page, {
    list: (route) => route.fulfill(problemOf(404, 'NOT_FOUND')),
  })
  let partLists = 0
  await page.route('**/api/teacher/courses/c1/lessons/l1/parts', (route) => {
    partLists++
    return route.fulfill({
      json: [{ id: 'p2', title: 'Dialogues', position: 1 }],
    })
  })
  await form.text.fill('Hello!')
  deletedElsewhere(third)
  await form.save.click()
  await expect(gone.close).toBeFocused()

  // when the teacher presses "Close item"
  await gone.close.click()

  // then the part leaves the outline as R3-S28 says, with focus on the head of "Dialogues"
  await expect(
    page.getByRole('alert').filter({ hasText: en.parts.errors.gone }),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { level: 2, name: 'Vocabulary' }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('heading', { level: 2, name: 'Dialogues' }),
  ).toBeFocused()
  await expect(page).not.toHaveURL(/item=/)
  expect(partLists).toBe(1)
  await expect(page.getByText(en.items.loadFailed)).toHaveCount(0)

  // given in a further run the state entered by the page's own gone path (R3-S13: a move
  // answered 404 with unsaved changes), where the alert, the removal and the list request have
  // already happened
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  const moved = await openMovable(page, {
    patch: (route, apply) => {
      apply()
      return route.fulfill(problemOf(404, 'NOT_FOUND'))
    },
    list: (route) =>
      route.fulfill({
        json: [item('i1', 'Item A', 1), item('i3', 'Item C', 2)],
      }),
  })
  await form.text.fill('Item B typed')
  await downOf(page).click()
  await expect(gone.close).toBeFocused()
  await expect.poll(() => moved.lists).toBe(2)
  const writes = trackWrites(page)

  // when the teacher presses "Close item"
  await gone.close.click()

  // then it shows no second alert, removes nothing and sends no request: the selection and
  // ?item are cleared and focus is on the next row
  await expect(dialogOf(page)).toHaveCount(0)
  await expect(page).not.toHaveURL(/item=/)
  await expect(rowsOf(page).nth(1)).toBeFocused()
  await expect(part(page, 'p1').getByRole('alert')).toHaveCount(1)
  expect(await orderOf(page)).toEqual(['Item A', 'Item C'])
  expect(moved.lists).toBe(2)
  expect(writes).toEqual([])
})

// ---- The unsaved-changes guard on the lesson page (task 5.1) ----

test('[web-content-items/R8-S22] Choosing another item with unsaved changes asks first: "Keep editing" keeps B with focus on the pressed row, "Discard changes" selects it, and with no changes or on the open row nothing is asked', async ({
  page,
}) => {
  // given at 1280 the rows A, B and C of "Vocabulary" and B open with unsaved changes
  await openSavable(page, { rows: greetingRows() })
  const form = formOf(page)
  await form.title.fill('Hi')
  await form.text.fill('Hello!')
  const writes = trackWrites(page)
  const rowB = itemRow(page, 'i2')
  const rowC = itemRow(page, 'i3')

  // when the teacher presses the row of C
  await rowC.click()

  // then the "Discard changes?" dialog of R8-S10 opens with ?item still naming B, and a press
  // on its backdrop keeps it open
  await expect(
    dialogOf(page).getByRole('heading', { name: en.items.discard.title }),
  ).toBeVisible()
  await expect(keepEditingOf(page, en)).toBeFocused()
  await expect(page).toHaveURL(/\?item=i2$/)
  await page.mouse.click(4, 4)
  await expect(dialogOf(page)).toHaveCount(1)

  // when the teacher activates "Keep editing"
  await keepEditingOf(page, en).click()

  // then the dialog closes with B open, its draft kept and focus on the row of C
  await expect(dialogOf(page)).toHaveCount(0)
  await expect(rowC).toBeFocused()
  await expect(rowB).toHaveAttribute('aria-current', 'true')
  await expect(form.title).toHaveValue('Hi')
  await expect(form.text).toHaveValue('Hello!')
  await expect(form.note).toHaveText(en.items.editor.note.unsaved)

  // and with the keyboard, Escape does the same and a second Escape changes nothing
  await page.keyboard.press('Enter')
  await expect(keepEditingOf(page, en)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialogOf(page)).toHaveCount(0)
  await expect(rowC).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialogOf(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\?item=i2$/)
  await expect(form.text).toHaveValue('Hello!')

  // when the teacher presses the row of C again and activates "Discard changes"
  await rowC.click()
  await discardChangesOf(page, en).click()

  // then C is selected as R1-S15 says, with ?item naming C and focus on its row
  await expect(dialogOf(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\?item=i3$/)
  await expect(rowC).toHaveAttribute('aria-current', 'true')
  await expect(rowC).toBeFocused()
  await expect(form.text).toHaveValue('Item C')
  // and choosing B again shows its saved title and text
  await rowB.click()
  await expect(page).toHaveURL(/\?item=i2$/)
  await expect(form.title).toHaveValue('Greetings')
  await expect(form.text).toHaveValue('Hello')
  await expect(form.note).toHaveText(en.items.editor.note.saved)
  expect(writes).toEqual([])

  // and in a second run, with B open with no unsaved changes, the press selects C at once
  await rowC.click()
  await expect(dialogOf(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\?item=i3$/)
  await expect(rowC).toBeFocused()
  await expect(form.text).toHaveValue('Item C')

  // and a press on the row of the open item opens no dialog and keeps the draft
  await form.text.fill('Item C!')
  await expect(form.note).toHaveText(en.items.editor.note.unsaved)
  await rowC.click()
  await expect(dialogOf(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\?item=i3$/)
  await expect(form.text).toHaveValue('Item C!')
  await expect(form.note).toHaveText(en.items.editor.note.unsaved)
})

test('[web-content-items/R8-S23] "Add item" with unsaved changes asks before its picker opens: "Keep editing" returns to it, "Discard changes" drops the changes and opens the picker', async ({
  page,
}) => {
  const runs = [
    { name: 'created', partId: 'p1', fails: false },
    { name: 'create failed', partId: 'p1', fails: true },
    { name: 'Dialogues', partId: 'p2', fails: false },
  ]
  for (const run of runs) {
    // given at 1280 B of "Vocabulary" open with unsaved changes and no picker open
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await openSavable(page, { rows: greetingRows() })
    const newId = `n-${run.partId}`
    const bodies = await mockCreate(
      page,
      (route) =>
        run.fails
          ? route.fulfill(problemOf(500, 'INTERNAL_ERROR'))
          : route.fulfill({
              status: 201,
              json: created(run.partId === 'p1' ? 4 : 1, newId),
            }),
      run.partId,
    )
    const form = formOf(page)
    await form.title.fill('Hi')
    await form.text.fill('Hello!')
    const writes = trackWrites(page)
    const add = addOf(page, run.partId)

    // when the teacher presses "Add item"
    await add.click()

    // then the dialog of R8-S10 opens and no picker: nothing is sent
    await expect(keepEditingOf(page, en), run.name).toBeFocused()
    await expect(add, run.name).toHaveAttribute('aria-expanded', 'false')
    await expect(pickerList(page), run.name).toHaveCount(0)
    expect(writes, run.name).toEqual([])

    // when the teacher activates "Keep editing"
    await keepEditingOf(page, en).click()

    // then B's draft is kept and focus is on that "Add item"
    await expect(dialogOf(page), run.name).toHaveCount(0)
    await expect(add, run.name).toBeFocused()
    await expect(form.text, run.name).toHaveValue('Hello!')
    await expect(pickerList(page), run.name).toHaveCount(0)

    // when the teacher presses the same "Add item" again and activates "Discard changes"
    await add.click()
    await discardChangesOf(page, en).click()

    // then B shows its saved title and text with the note "Saved", and the picker opens with
    // focus on its entry
    await expect(dialogOf(page), run.name).toHaveCount(0)
    await expect(form.title, run.name).toHaveValue('Greetings')
    await expect(form.text, run.name).toHaveValue('Hello')
    await expect(form.note, run.name).toHaveText(en.items.editor.note.saved)
    await expect(add, run.name).toHaveAttribute('aria-expanded', 'true')
    await expect(pickerEntry(page), run.name).toBeFocused()

    // when the teacher picks "Theory"
    await pickerEntry(page).click()

    // then the POST of R2-S13 is sent
    await expect.poll(() => bodies.length, run.name).toBe(1)
    if (run.fails) {
      // and a failure shows the banner of R2-S16 with focus on "Theory", B staying selected
      // with its saved title and text
      await expect(pickerPanel(page).getByRole('alert'), run.name).toHaveText(
        en.errors.generic,
      )
      await expect(pickerEntry(page), run.name).toBeFocused()
      await expect(page, run.name).toHaveURL(/\?item=i2$/)
      await expect(form.title, run.name).toHaveValue('Greetings')
      await expect(form.text, run.name).toHaveValue('Hello')
    } else {
      // and on its 201 the new item is appended, selected and its Title field focused
      await expect(page, run.name).toHaveURL(new RegExp(`\\?item=${newId}$`))
      await expect(form.title, run.name).toBeFocused()
      await expect(form.text, run.name).toHaveValue('Theory text goes here.')
    }
  }

  // and with no unsaved changes "Add item" opens the picker at once
  const add = addOf(page, 'p1')
  await add.click()
  await expect(dialogOf(page)).toHaveCount(0)
  await expect(add).toHaveAttribute('aria-expanded', 'true')
  await expect(pickerEntry(page)).toBeFocused()
})

test("[web-content-items/R8-S27] Closing the tab with unsaved changes shows the browser's own prompt, and with none or after a Save it closes at once", async ({
  page,
  context,
}) => {
  // given B open with unsaved changes after the teacher typed in it
  await openSavable(page, { rows: greetingRows() })
  const form = formOf(page)
  await form.text.click()
  await page.keyboard.press('End')
  await page.keyboard.type('!')
  await expect(form.note).toHaveText(en.items.editor.note.unsaved)

  // when the browser tab is closed
  const prompt = page.waitForEvent('dialog')
  await page.close({ runBeforeUnload: true })

  // then the page cancels beforeunload: the browser shows its own prompt and the page none
  const asked = await prompt
  expect(asked.type()).toBe('beforeunload')
  await asked.dismiss()
  expect(page.isClosed()).toBe(false)
  await expect(dialogOf(page)).toHaveCount(0)
  await expect(form.text).toHaveValue('Hello!')

  // and in a second run with no unsaved changes, and in a third after a successful Save, the
  // tab closes at once with no prompt
  for (const run of ['none', 'saved'] as const) {
    const tab = await context.newPage()
    await tab.setViewportSize({ width: 1280, height: 800 })
    await openSavable(tab, { rows: greetingRows() })
    const tabForm = formOf(tab)
    if (run === 'saved') {
      await tabForm.text.click()
      await tab.keyboard.press('End')
      await tab.keyboard.type('!')
      await tabForm.save.click()
      await expect(tabForm.note).toHaveText(en.items.editor.note.saved)
    }
    const prompts: string[] = []
    tab.on('dialog', (shown) => {
      prompts.push(shown.type())
      void shown.accept()
    })
    const closed = tab.waitForEvent('close')
    await tab.close({ runBeforeUnload: true })
    await closed
    expect(prompts, run).toEqual([])
  }
})

test("[web-content-items/R8-S28] The browser Back with unsaved changes asks nothing and leaves for the course page, and no item shows another item's text", async ({
  page,
}) => {
  // given at 1280 B open with unsaved changes, chosen by a row press after the teacher came
  // from the course page (the entry was replaced)
  await openSavable(page, { rows: greetingRows(), query: '' })
  await page.goto('/teacher/courses/c1')
  await page.getByRole('link', { name: 'Greetings', exact: true }).click()
  await expect(rowsOf(page)).toHaveCount(3)
  await itemRow(page, 'i2').click()
  await expect(page).toHaveURL(/\/lessons\/l1\?item=i2$/)
  const form = formOf(page)
  await form.text.fill('Hello!')

  // when the teacher uses the browser's Back
  await page.goBack()

  // then no dialog opens and the browser leaves the lesson page for the course page
  await expect(page).toHaveURL(/\/teacher\/courses\/c1$/)
  await expect(dialogOf(page)).toHaveCount(0)

  // and Forward shows B with its saved text, not the typed one
  await page.goForward()
  await expect(page).toHaveURL(/\?item=i2$/)
  await expect(form.text).toHaveValue('Hello')
  await expect(form.note).toHaveText(en.items.editor.note.saved)
})

// ---- The guard on the lesson tree, the rail, the profile menu and Log out (task 5.1) ----

const discardDialogOf = (page: Page, bundle: typeof en = en) =>
  page.getByRole('dialog', { name: bundle.items.discard.title })
const railLinkOf = (page: Page, bundle: typeof en = en) =>
  page
    .getByRole('navigation', { name: bundle.rail.label })
    .getByRole('link', { name: bundle.rail.courses, exact: true })
const profileButtonOf = (page: Page, bundle: typeof en = en) =>
  page.getByRole('button', { name: bundle.header.profile, exact: true })
const menuItemOf = (page: Page, name: string) =>
  page.getByRole('menuitem', { name, exact: true })

// Two frames: the effects of an answer that has just arrived have run.
const frames = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  )

// The course gets a second lesson "At the market" with the parts "Prices" and "Bargaining"
// (no items), and the page is loaded again with B open.
async function withSecondLesson(page: Page) {
  await page.route('**/api/teacher/courses/c1/lessons', (route) =>
    route.fulfill({
      json: [
        { id: 'l1', title: 'Greetings', position: 1 },
        { id: 'l2', title: 'At the market', position: 2 },
      ],
    }),
  )
  await page.route('**/api/teacher/courses/c1/lessons/l2/parts', (route) =>
    route.fulfill({
      json: [
        { id: 'p91', title: 'Prices', position: 1 },
        { id: 'p92', title: 'Bargaining', position: 2 },
      ],
    }),
  )
  await page.route(
    '**/api/teacher/courses/c1/lessons/l2/parts/*/items',
    (route) => route.fulfill({ json: [] }),
  )
  await page.reload()
  await expect(rowsOf(page)).toHaveCount(3)
}

// Records, for each click and middle click on a link from now on, whether its default action was
// prevented once the event had passed the page's handlers; `read()` returns the record and
// empties it. A Cmd, Ctrl or middle click left to the browser opens a new tab, closed here.
async function watchLinkDefaults(page: Page) {
  await page.evaluate(() => {
    const record: boolean[] = []
    Object.assign(window, { linkDefaults: record })
    for (const type of ['click', 'auxclick']) {
      window.addEventListener(type, (event) => {
        if (event.target instanceof Element && event.target.closest('a')) {
          record.push(event.defaultPrevented)
        }
      })
    }
  })
  return async () => {
    const read = await page.evaluate(() => {
      const record = (window as unknown as { linkDefaults: boolean[] })
        .linkDefaults
      return record.splice(0)
    })
    for (const other of page.context().pages()) {
      if (other !== page) await other.close()
    }
    return read
  }
}

const newTabClicks = [
  {
    name: 'Ctrl or Cmd click',
    options: { modifiers: ['ControlOrMeta' as const] },
  },
  { name: 'middle click', options: { button: 'middle' as const } },
]

test('[web-content-items/R8-S24] A tree link to another lesson or to a part of another lesson asks first, in place and in the drawer; a link inside the lesson and a new-tab click ask nothing', async ({
  page,
}) => {
  const runs = [
    { name: 'lesson, tree in place', width: 1280, link: 'At the market' },
    { name: 'lesson, tree in its drawer', width: 1024, link: 'At the market' },
    { name: 'part of another lesson', width: 1280, link: 'Bargaining' },
  ]
  for (const run of runs) {
    // given B open with unsaved changes with the tree shown, in a second run in its drawer
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await page.setViewportSize({ width: run.width, height: 800 })
    await openSavable(page, { rows: greetingRows() })
    await withSecondLesson(page)
    const form = formOf(page)
    await form.title.fill('Hi')
    await form.text.fill('Hello!')
    const writes = trackWrites(page)
    const inDrawer = run.width < 1280
    const drawer = page.getByRole('dialog', { name: en.tree.label })
    const tree = inDrawer
      ? drawer
      : page.getByRole('navigation', { name: en.tree.label })
    if (inDrawer) {
      await page.getByRole('button', { name: en.tree.show }).click()
      await expect(drawer, run.name).toBeVisible()
    }
    if (run.link === 'Bargaining') {
      await tree
        .getByRole('button', { name: 'Show parts: At the market' })
        .click()
    }
    const link = tree.getByRole('link', { name: run.link, exact: true })
    const address = /\/lessons\/l1\?item=i2$/

    // when the teacher activates the link
    await link.click()

    // then "Discard changes?" opens and the address does not change
    await expect(discardDialogOf(page), run.name).toBeVisible()
    await expect(keepEditingOf(page, en), run.name).toBeFocused()
    await expect(page, run.name).toHaveURL(address)

    // when the teacher activates "Keep editing"
    await keepEditingOf(page, en).click()

    // then B's draft is kept and focus is on the pressed link, the drawer still open
    await expect(discardDialogOf(page), run.name).toHaveCount(0)
    await expect(link, run.name).toBeFocused()
    if (inDrawer) await expect(drawer, run.name).toBeVisible()
    await expect(page, run.name).toHaveURL(address)
    await expect(form.title, run.name).toHaveValue('Hi')
    await expect(form.text, run.name).toHaveValue('Hello!')

    // and Escape does the same: the drawer's own Escape does not run, so it stays open
    await link.click()
    await expect(keepEditingOf(page, en), run.name).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(discardDialogOf(page), run.name).toHaveCount(0)
    await expect(link, run.name).toBeFocused()
    if (inDrawer) await expect(drawer, run.name).toBeVisible()
    await expect(form.text, run.name).toHaveValue('Hello!')

    // when the teacher activates the same link again and "Discard changes"
    await link.click()
    await discardChangesOf(page, en).click()

    // then the other lesson opens as web-content-structure says: its address and its focus
    await expect(page, run.name).toHaveURL(/\/lessons\/l2$/)
    if (run.link === 'Bargaining') {
      await expect(
        page.getByRole('heading', { level: 2, name: 'Bargaining' }),
        run.name,
      ).toBeFocused()
    } else {
      await expect(
        page.getByRole('heading', { level: 1, name: 'At the market' }),
        run.name,
      ).toBeFocused()
    }
    await expect(drawer, run.name).toHaveCount(0)
    expect(writes, run.name).toEqual([])
    // and the unsaved changes are gone: back on B it shows its saved title and text
    await page.goBack()
    await expect(page, run.name).toHaveURL(address)
    await expect(form.title, run.name).toHaveValue('Greetings')
    await expect(form.text, run.name).toHaveValue('Hello')
  }

  // given B open with unsaved changes at 1280 with the tree in place
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await page.setViewportSize({ width: 1280, height: 800 })
  await openSavable(page, { rows: greetingRows() })
  await withSecondLesson(page)
  const form = formOf(page)
  await form.text.fill('Hello!')
  const tree = page.getByRole('navigation', { name: en.tree.label })

  // when the teacher activates the tree link of the part "Dialogues" of the same lesson
  await tree.getByRole('link', { name: 'Dialogues', exact: true }).click()

  // then it only brings that part's head into view as today: no dialog, B open with its draft
  await expect(
    page.getByRole('heading', { level: 2, name: 'Dialogues' }),
  ).toBeFocused()
  await expect(discardDialogOf(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\/lessons\/l1\?item=i2$/)
  await expect(form.text).toHaveValue('Hello!')

  // when the teacher opens the link of another lesson with a Ctrl or Cmd click and a middle
  // click
  const readDefaults = await watchLinkDefaults(page)
  for (const how of newTabClicks) {
    await tree
      .getByRole('link', { name: 'At the market', exact: true })
      .click(how.options)

    // then no dialog opens, the link's default action (a new tab) is not prevented, and B
    // stays open with its draft
    await expect.poll(readDefaults, how.name).toEqual([false])
    await expect(discardDialogOf(page), how.name).toHaveCount(0)
    await expect(page, how.name).toHaveURL(/\/lessons\/l1\?item=i2$/)
    await expect(form.text, how.name).toHaveValue('Hello!')
  }
})

test('[web-content-items/R8-S25] Rail links and the profile menu\'s "Profile" ask first; a language choice and a new-tab click ask nothing, and after the window crossed 64rem focus goes to the Title field', async ({
  page,
}) => {
  const runs = [
    { name: 'rail link', page: /\/teacher$/ },
    { name: 'Profile', page: /\/profile$/ },
  ]
  for (const run of runs) {
    // given B open with unsaved changes at 1280
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await openSavable(page, { rows: greetingRows() })
    const form = formOf(page)
    await form.title.fill('Hi')
    await form.text.fill('Hello!')
    const rail = run.name === 'rail link'
    const opener = rail ? railLinkOf(page) : profileButtonOf(page)
    const activate = async () => {
      if (rail) {
        await railLinkOf(page).click()
      } else {
        await profileButtonOf(page).click()
        await menuItemOf(page, en.header.profile).click()
      }
    }

    // when the teacher activates the rail link, in a second run the menu's "Profile"
    await activate()

    // then "Discard changes?" opens and the address does not change
    await expect(discardDialogOf(page), run.name).toBeVisible()
    await expect(keepEditingOf(page, en), run.name).toBeFocused()
    await expect(page, run.name).toHaveURL(/\/lessons\/l1\?item=i2$/)

    // when the teacher activates "Keep editing"
    await keepEditingOf(page, en).click()

    // then the draft is kept and focus is on the pressed rail link, or on the profile menu
    // button, the menu closed
    await expect(discardDialogOf(page), run.name).toHaveCount(0)
    await expect(opener, run.name).toBeFocused()
    await expect(profileButtonOf(page), run.name).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    await expect(form.title, run.name).toHaveValue('Hi')
    await expect(form.text, run.name).toHaveValue('Hello!')
    await expect(page, run.name).toHaveURL(/\/lessons\/l1\?item=i2$/)

    // when the teacher activates the same link again and "Discard changes"
    await activate()
    await discardChangesOf(page, en).click()

    // then the link's page opens with focus where that page puts it today, its h1
    await expect(page, run.name).toHaveURL(run.page)
    await expect(
      page.getByRole('heading', { level: 1 }),
      run.name,
    ).toBeFocused()
  }

  // given B open with unsaved changes at 1280
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await openSavable(page, { rows: greetingRows() })
  const form = formOf(page)
  await form.text.fill('Hello!')

  // when the teacher chooses a language in the profile menu
  await profileButtonOf(page).click()
  await page.getByRole('menuitemradio', { name: 'Русский' }).click()

  // then the UI language changes with no dialog and the draft stays
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru')
  await expect(dialogOf(page)).toHaveCount(0)
  await expect(formOf(page, ru).text).toHaveValue('Hello!')
  await profileButtonOf(page, ru).click()
  await page.getByRole('menuitemradio', { name: 'English' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(form.text).toHaveValue('Hello!')

  // when the teacher opens the rail link and "Profile" with a Ctrl or Cmd click and a middle
  // click
  const readDefaults = await watchLinkDefaults(page)
  for (const target of ['rail link', 'Profile']) {
    for (const how of newTabClicks) {
      const name = `${target}, ${how.name}`
      if (target === 'rail link') {
        await railLinkOf(page).click(how.options)
      } else {
        await profileButtonOf(page).click()
        await menuItemOf(page, en.header.profile).click(how.options)
        // a middle click leaves the menu open
        if (
          (await profileButtonOf(page).getAttribute('aria-expanded')) === 'true'
        ) {
          await profileButtonOf(page).click()
        }
      }

      // then no dialog opens, the default action (a new tab) is not prevented and the draft
      // stays
      await expect.poll(readDefaults, name).toEqual([false])
      await expect(dialogOf(page), name).toHaveCount(0)
      await expect(page, name).toHaveURL(/\/lessons\/l1\?item=i2$/)
      await expect(form.text, name).toHaveValue('Hello!')
    }
  }

  // when the window crosses 64rem while the dialog opened by the rail link is open (1100 to
  // 1000 CSS px), so the rail becomes the tab bar and the pressed link has left the page
  for (const close of ['Keep editing', 'Escape']) {
    await page.setViewportSize({ width: 1100, height: 800 })
    await railLinkOf(page).click()
    await expect(keepEditingOf(page, en), close).toBeFocused()
    await page.setViewportSize({ width: 1000, height: 800 })
    await expect(
      page.locator('[data-frame-layout="tabs"]'),
      close,
    ).toBeVisible()
    if (close === 'Escape') await page.keyboard.press('Escape')
    else await keepEditingOf(page, en).click()

    // then focus is on the Title field and the draft stays
    await expect(dialogOf(page), close).toHaveCount(0)
    await expect(formOf(page).title, close).toBeFocused()
    await expect(formOf(page).text, close).toHaveValue('Hello!')
    await expect(page, close).toHaveURL(/\/lessons\/l1\?item=i2$/)
  }
})

test('[web-content-items/R8-S37] Log out with unsaved changes asks first, a failed logout keeps the typed text and the guard, and a confirmed one shows the login page', async ({
  page,
}) => {
  // given B open with unsaved changes at 1280, the logout request failing with 500 at first
  await openSavable(page, { rows: greetingRows() })
  const form = formOf(page)
  await form.title.fill('Hi')
  await form.text.fill('Hello!')
  const logouts: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/auth/logout') {
      logouts.push(request.method())
    }
  })
  await page.route('**/api/auth/logout', (route) =>
    route.fulfill(problemOf(500, 'INTERNAL_ERROR')),
  )
  const chooseLogOut = async () => {
    await profileButtonOf(page).click()
    await menuItemOf(page, en.header.logout).click()
  }

  // when the teacher chooses "Log out"
  await chooseLogOut()

  // then "Discard changes?" opens and no logout request is sent
  await expect(discardDialogOf(page)).toBeVisible()
  await expect(keepEditingOf(page, en)).toBeFocused()
  expect(logouts).toEqual([])

  // when the teacher activates "Keep editing"
  await keepEditingOf(page, en).click()

  // then the draft is kept and focus is on the profile menu button, the menu closed
  await expect(discardDialogOf(page)).toHaveCount(0)
  await expect(profileButtonOf(page)).toBeFocused()
  await expect(profileButtonOf(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(form.text).toHaveValue('Hello!')
  expect(logouts).toEqual([])

  // when the teacher chooses "Log out" again and activates "Discard changes", the logout
  // failing (web-auth/R4-S3)
  await chooseLogOut()
  await discardChangesOf(page, en).click()

  // then one logout request is sent, the page stays with the translated error and focus on
  // the profile menu button, and the editor still holds the typed title and text
  await expect(
    page.getByRole('alert').filter({ hasText: en.header.logoutError }),
  ).toBeVisible()
  expect(logouts).toEqual(['POST'])
  await expect(profileButtonOf(page)).toBeFocused()
  await expect(page).toHaveURL(/\/lessons\/l1\?item=i2$/)
  await expect(form.title).toHaveValue('Hi')
  await expect(form.text).toHaveValue('Hello!')
  await expect(form.note).toHaveText(en.items.editor.note.unsaved)

  // and the next guarded way out asks again
  await chooseLogOut()
  await expect(keepEditingOf(page, en)).toBeFocused()
  expect(logouts).toEqual(['POST'])

  // when "Discard changes" is activated with the logout answered by the backend
  await page.unroute('**/api/auth/logout')
  await discardChangesOf(page, en).click()

  // then the logout of web-auth/R4 runs: one more logout request and the login page
  await expect(page).toHaveURL(/\/login$/)
  await expect(
    page.getByRole('heading', { level: 1, name: en.login.title }),
  ).toBeVisible()
  expect(logouts).toEqual(['POST', 'POST'])
})

// B of `greetingRows` open with its text changed to "Hello!" and "Save" pressed: the PATCH is
// held until `held.release()`, then `answer` answers it. `list` takes over the list requests
// after the page's own load.
async function openSaving(
  page: Page,
  answer: (route: Route, apply: () => Saved) => Promise<void> | void,
  list?: (route: Route, count: number) => Promise<void> | void,
) {
  const held = gate()
  const server = await openSavable(page, {
    rows: greetingRows(),
    list,
    save: async (route, apply) => {
      await held.opened
      await answer(route, apply)
    },
  })
  const form = formOf(page)
  await form.text.fill('Hello!')
  await form.save.click()
  await expect(form.save).toHaveAttribute('aria-busy', 'true')
  const answered = page.waitForResponse(
    (response) => response.request().method() === 'PATCH',
  )
  return {
    server,
    form,
    // Releases the PATCH and waits until its answer has been handled.
    async release() {
      held.release()
      await answered
      await frames(page)
    },
  }
}

const lateAnswers = {
  '200': (route: Route, apply: () => Saved) => route.fulfill({ json: apply() }),
  '409': (route: Route) => route.fulfill(problemOf(409, 'VERSION_CONFLICT')),
  '500': (route: Route) => route.fulfill(problemOf(500, 'INTERNAL_ERROR')),
  '400': (route: Route) =>
    route.fulfill(invalidAnswer([{ field: 'payload.text', code: 'REQUIRED' }])),
  '404': (route: Route) => route.fulfill(problemOf(404, 'NOT_FOUND')),
}

test('[web-content-items/R8-S35] Leaving while a Save runs asks first, and a late answer only updates the row: nothing is announced, shown or focused', async ({
  page,
}) => {
  for (const code of ['200', '409', '500', '400', '404'] as const) {
    // given at 1280 B open with the version 3, its text changed to "Hello!", "Save" pressed and
    // the PATCH held
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    const saving = await openSaving(page, lateAnswers[code])
    const { server, form } = saving
    const rowC = itemRow(page, 'i3')

    // when the teacher presses the row of C
    await rowC.click()

    // then "Discard changes?" opens, since the changes count as unsaved until a 200
    await expect(discardDialogOf(page), code).toBeVisible()
    await expect(keepEditingOf(page, en), code).toBeFocused()
    await expect(page, code).toHaveURL(/\?item=i2$/)

    // when the teacher activates "Discard changes"
    await discardChangesOf(page, en).click()

    // then C is selected as R8-S22 says, with focus on its row
    await expect(page, code).toHaveURL(/\?item=i3$/)
    await expect(rowC, code).toBeFocused()
    await expect(form.text, code).toHaveValue('Item C')
    const lists = server.lists

    // when the PATCH then answers
    await saving.release()

    // then nothing is announced, no banner or field error is shown, no list is requested, focus
    // stays where the leave put it and C stays open as it was
    await expect(savedStatus(page), code).toHaveCount(0)
    await expect(editorOf(page).getByRole('alert'), code).toHaveCount(0)
    await expect(
      editorOf(page).locator('[aria-invalid="true"]'),
      code,
    ).toHaveCount(0)
    await expect(rowC, code).toBeFocused()
    await expect(page, code).toHaveURL(/\?item=i3$/)
    await expect(form.text, code).toHaveValue('Item C')
    await expect(form.note, code).toHaveText(en.items.editor.note.saved)
    expect(server.lists, code).toBe(lists)
    if (code === '404') {
      // and B's row leaves, the count follows, with no alert anywhere
      await expect(itemRow(page, 'i2'), code).toHaveCount(0)
      await countOf(page, '2\u00a0items')
      await expect(page.getByRole('alert'), code).toHaveCount(0)
      continue
    }
    if (code !== '200') {
      // and a failure is dropped: B's row keeps its saved text
      await expect(itemRow(page, 'i2'), code).not.toContainText('Hello!')
      continue
    }
    // and on the 200 only B's row changes: it shows "Hello!", and choosing B again shows the
    // answer with "Saved" and a next Save sends the version 4
    await expect(itemRow(page, 'i2')).toContainText('Hello!')
    await itemRow(page, 'i2').click()
    await expect(form.title).toHaveValue('Greetings')
    await expect(form.text).toHaveValue('Hello!')
    await expect(form.note).toHaveText(en.items.editor.note.saved)
    await form.save.click()
    await expect.poll(() => server.saves.length).toBe(2)
    expect(server.saves[1].version).toBe(4)
  }
})

test('[web-content-items/R8-S35] "Keep editing" during a Save keeps B open and the answer acts on it; an answer while the dialog is open acts on B but moves no focus out of the dialog', async ({
  page,
}) => {
  for (const code of ['200', '500'] as const) {
    // given B with its Save held, and the dialog opened by a press on the row of C
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    const saving = await openSaving(page, lateAnswers[code])
    const { form } = saving
    const rowC = itemRow(page, 'i3')
    await rowC.click()

    // when the teacher activates "Keep editing" and the PATCH then answers
    await keepEditingOf(page, en).click()
    await expect(rowC, code).toBeFocused()
    await saving.release()

    // then B stays open and the answer acts on it as R8-S5 and R8-S14 say, focus staying on
    // the row of C where the teacher moved it (R8-S5, third run)
    await expect(page, code).toHaveURL(/\?item=i2$/)
    await expect(form.text, code).toHaveValue('Hello!')
    if (code === '200') {
      await expect(form.note).toHaveText(en.items.editor.note.saved)
      await expect(savedStatus(page)).toHaveCount(1)
      await expect(itemRow(page, 'i2')).toContainText('Hello!')
    } else {
      await expect(saveBanner(page)).toHaveText(en.errors.generic)
      await expect(footerNote(page)).toHaveText(en.items.editor.note.unsaved)
    }
    await expect(rowC, code).toBeFocused()
  }

  for (const code of ['200', '409', '500', '404'] as const) {
    // given B with its Save held, B saved in another tab (409) or deleted there (404), and the
    // dialog opened by a press on the row of C
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    const saving = await openSaving(page, lateAnswers[code])
    const { server, form } = saving
    if (code === '409') savedElsewhere(server)
    if (code === '404') deletedElsewhere(server)
    const rowC = itemRow(page, 'i3')
    await rowC.click()
    await expect(keepEditingOf(page, en), code).toBeFocused()
    const lists = server.lists

    // when the PATCH answers while the dialog is still open
    await saving.release()

    // then the answer acts on B: its row, its version, its note, its banner
    if (code === '200') {
      await expect(form.note).toHaveText(en.items.editor.note.saved)
      await expect(itemRow(page, 'i2')).toContainText('Hello!')
    } else if (code === '409') {
      await expect(conflictOf(page).banner).toContainText(
        en.items.editor.conflict.message,
      )
      // and the list request after it answers while the dialog is open too
      await expect.poll(() => server.lists).toBe(lists + 1)
      await expect(itemRow(page, 'i2')).toContainText('Hello there')
      await expect(form.heading).toHaveText('Welcome')
      await expect(conflictOf(page).saveAgain).toBeVisible()
      await frames(page)
    } else if (code === '500') {
      await expect(saveBanner(page)).toHaveText(en.errors.generic)
    } else {
      await expect(goneOf(page).banner).toHaveText(en.items.editor.gone.message)
    }
    // but no focus moves while the dialog is open: it stays on "Keep editing"
    await expect(discardDialogOf(page), code).toBeVisible()
    await expect(keepEditingOf(page, en), code).toBeFocused()
    await expect(page, code).toHaveURL(/\?item=i2$/)
    await expect(form.text, code).toHaveValue('Hello!')

    if (code === '200' || code === '409') {
      // when the teacher activates "Keep editing"
      await keepEditingOf(page, en).click()
      // then it acts as R8-S11 and R8-S22 say: B kept, focus on the row of C
      await expect(discardDialogOf(page), code).toHaveCount(0)
      await expect(rowC, code).toBeFocused()
      await expect(page, code).toHaveURL(/\?item=i2$/)
      await expect(form.text, code).toHaveValue('Hello!')
    } else {
      // when the teacher activates "Discard changes"
      await discardChangesOf(page, en).click()
      // then C is selected with focus on its row
      await expect(page, code).toHaveURL(/\?item=i3$/)
      await expect(rowC, code).toBeFocused()
      await expect(form.text, code).toHaveValue('Item C')
    }
  }
})

test('[web-content-items/R8-S35] Leaving while the list request after a conflict runs: its answer only updates the rows', async ({
  page,
}) => {
  // given B with its Save answered 409, B saved in another tab, and the list request after the
  // 409 held
  const listed = gate()
  const saving = await openSaving(page, lateAnswers['409'], async (route) => {
    await listed.opened
    await route.fulfill({ json: numberedRows(saving.server) })
  })
  const { server, form } = saving
  savedElsewhere(server)
  await saving.release()
  await expect(conflictOf(page).banner).toContainText(
    en.items.editor.conflict.message,
  )
  await expect.poll(() => server.lists).toBe(2)
  const rowC = itemRow(page, 'i3')

  // when the teacher leaves B for C while that list request runs
  await rowC.click()
  await discardChangesOf(page, en).click()
  await expect(page).toHaveURL(/\?item=i3$/)
  await expect(rowC).toBeFocused()

  // and the list request then answers
  const answered = page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' &&
      response.url().endsWith('/parts/p1/items'),
  )
  listed.release()
  await answered
  await frames(page)

  // then it only updates the rows: B's row shows the saved "Hello there", no banner is shown
  // and focus stays on the row of C
  await expect(itemRow(page, 'i2')).toContainText('Hello there')
  await expect(editorOf(page).getByRole('alert')).toHaveCount(0)
  await expect(rowC).toBeFocused()
  await expect(form.text).toHaveValue('Item C')
  // and choosing B again shows its saved title and text
  await itemRow(page, 'i2').click()
  await expect(form.title).toHaveValue('Welcome')
  await expect(form.text).toHaveValue('Hello there')
  await expect(form.note).toHaveText(en.items.editor.note.saved)
})

// "How students see it" (task 6.1 of #119): the box and its pause.
test('[web-content-items/R8-S29] The box under "How students see it" shows the text through the Theory View in the reading size, headings from level 4 and the formula drawn, and sends nothing', async ({
  page,
}) => {
  const text = '# Greetings\n\n- one\n- two $x^2$'
  for (const ui of ['en', 'ru'] as const) {
    // given a selected theory item whose text holds a heading, a list and $x^2$, at 1280
    const writes = trackWrites(page)
    const requests: string[] = []
    const editor = await openEditor(page, 1280, ui, text)
    const bundle = ui === 'ru' ? ru : en
    const box = previewOf(page)
    await expect(box.locator('h4')).toHaveText('Greetings')
    page.on('request', (request) => requests.push(request.url()))

    // then the h3 "How students see it" is followed by the sunken box
    const heading = editor.getByRole('heading', {
      level: 3,
      name: bundle.items.editor.preview.heading,
    })
    await expect(heading).toBeVisible()
    const h = (await heading.boundingBox())!
    const b = (await box.boundingBox())!
    expect(b.y).toBeGreaterThanOrEqual(h.y + h.height)
    expect(
      await box.evaluate((el) => getComputedStyle(el).backgroundColor),
    ).toBe(await tokenColour(page, '--color-surface-sunken'))
    // and the box shows the text through the shared renderer in the reading size, the heading
    // at level 4, the list and the drawn formula
    const rendered = box.locator(':scope > [lang]')
    expect(await rendered.evaluate((el) => getComputedStyle(el).fontSize)).toBe(
      await tokenValue(page, '--text-reading').then(
        (rem) => `${parseFloat(rem) * 16}px`,
      ),
    )
    await expect(box.locator('h1, h2, h3, h5, h6')).toHaveCount(0)
    await expect(box.locator('li')).toHaveText(['one', /^two/])
    await expect(box.locator('li .katex')).toHaveCount(1)
    await expect(box.locator('[data-formula] > span:not(.katex)')).toHaveCount(
      0,
    )
    // and the box is not a live region, holds no field and sends no request
    expect(
      await box.evaluate((el) =>
        Boolean(el.closest('[aria-live], [role="status"], [role="alert"]')),
      ),
    ).toBe(false)
    await expect(box.locator('[aria-live], [role="status"]')).toHaveCount(0)
    await expect(box.locator('input, textarea, select, button')).toHaveCount(0)
    await box.click()
    await page.waitForTimeout(400)
    expect(writes).toEqual([])
    expect(requests).toEqual([])
    await page.unrouteAll({ behavior: 'ignoreErrors' })
  }
})

test('[web-content-items/R8-S30] The preview follows the typing about 300 ms after the last key, an unfinished formula shows as a broken one, and a blank text shows the muted line', async ({
  page,
}) => {
  // given the item with the text "Hello" and focus in the textarea at its end
  const open = async (ui: 'en' | 'ru' = 'en') => {
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    const editor = await openEditor(page, 1280, ui)
    const bundle = ui === 'ru' ? ru : en
    const text = editor.getByRole('textbox', {
      name: bundle.items.theory.textLabel,
      exact: true,
    })
    await expect(previewOf(page)).toHaveText('Hello')
    await caretToEnd(text)
    return { text, bundle, editor }
  }
  const { text } = await open()
  // the times of the keys and of the changes in the box
  await previewOf(page).evaluate((box) => {
    const times = window as unknown as { keys: number[]; changes: number[] }
    times.keys = []
    times.changes = []
    document.addEventListener('keydown', () =>
      times.keys.push(performance.now()),
    )
    new MutationObserver(() => times.changes.push(performance.now())).observe(
      box,
      { subtree: true, childList: true, characterData: true },
    )
  })

  // when the teacher types " **bold**" with one key every 50 ms and then stops
  await page.keyboard.type(' **bo', { delay: 50 })
  // then the box still shows "Hello" while the keys come
  expect(await previewOf(page).textContent()).toBe('Hello')
  await page.keyboard.type('ld**', { delay: 50 })
  expect(await previewOf(page).textContent()).toBe('Hello')

  // and about 300 ms after the last key it shows "Hello bold" with "bold" in bold, focus kept
  await expect(previewOf(page).locator('strong')).toHaveText('bold')
  await expect(previewOf(page)).toHaveText('Hello bold')
  await expect(text).toBeFocused()
  const pause = await page.evaluate(() => {
    const { keys, changes } = window as unknown as {
      keys: number[]
      changes: number[]
    }
    return { last: keys[keys.length - 1], changes: [...changes] }
  })
  expect(pause.changes.length).toBeGreaterThan(0)
  for (const change of pause.changes) {
    expect(change - pause.last).toBeGreaterThanOrEqual(250)
  }
  expect(pause.changes[0] - pause.last).toBeLessThan(1000)

  // and in a second run an unfinished formula shows, after the pause, as a formula that cannot
  // be drawn (R5-S9), and the page, the textarea and the footer keep working
  {
    const { text, bundle, editor } = await open()
    await page.keyboard.type(' $\\frac{1$', { delay: 50 })
    const broken = previewOf(page).locator('[data-formula] > span:not(.katex)')
    await expect(broken).toContainText('\\frac{1')
    await expect(previewOf(page)).toContainText('Hello')
    await expect(text).toBeFocused()
    await page.keyboard.type('}')
    await expect(text).toHaveValue('Hello $\\frac{1$}')
    await expect(editor.locator('footer p')).toHaveText(
      bundle.items.editor.note.unsaved,
    )
    await expect(
      editor.getByRole('button', {
        name: bundle.items.editor.save,
        exact: true,
      }),
    ).toBeEnabled()
  }

  // and in a third run, in en and ru, an emptied textarea shows the muted line in the box
  for (const ui of ['en', 'ru'] as const) {
    const { text, bundle } = await open(ui)
    await text.fill('')
    const line = previewOf(page).getByText(bundle.items.editor.preview.empty)
    await expect(line).toBeVisible()
    expect(await line.evaluate((el) => getComputedStyle(el).color)).toBe(
      await tokenColour(page, '--color-text-muted'),
    )
    await expect(line).toHaveAttribute('lang', ui)
  }
})

// ---- Layout: long input and the sticky footer (task 6.2 of #119) ----

// A theory text of exactly 20000 characters holding a 300-letter word with no break and a
// code line of 400 characters, and a title of 200 letters with no space (R8-S31).
const longWordOf300 = 'ж'.repeat(300)
const longInput = (() => {
  const head = `Start ${longWordOf300} end.\n\n\`\`\`\n${'x'.repeat(400)}\n\`\`\`\n\n`
  const filler = 'A line of the long text that wraps in the preview box. '
  let text = head
  while (text.length < 20000) text += filler
  return text.slice(0, 20000)
})()
const longTitle = 'щ'.repeat(200)

// Whether some point of `locator` that lies in the window is the topmost element there, so
// the element is not entirely hidden behind the footer, the tab bar or anything else.
function notHidden(locator: Locator) {
  return locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const x = r.x + Math.min(r.width / 2, 8)
    const top = Math.max(r.top, 0)
    const bottom = Math.min(r.bottom, window.innerHeight)
    for (let y = top + 1; y < bottom; y += 4) {
      const hit = document.elementFromPoint(x, y)
      if (hit !== null && (hit === el || el.contains(hit))) return true
    }
    return false
  })
}

test('[web-content-items/R8-S31] At 1280 a 20000-character text with a long word and a long code line and a 200-letter title stay inside their fields and the box, with no horizontal scroll, and "Save" can be pressed', async ({
  page,
}) => {
  // given B at 1280 CSS px
  await page.setViewportSize({ width: 1280, height: 800 })
  const server = await openSavable(page, { rows: greetingRows() })
  const form = formOf(page)

  // when the text and the title are pasted and the preview has updated
  await form.title.fill(longTitle)
  await form.text.fill(longInput)
  await expect(previewOf(page)).toContainText(longWordOf300)
  await expect(previewOf(page).locator('pre')).toContainText('x'.repeat(400))

  // then the page and the pane have no horizontal scroll
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0)
  expect(
    await editorOf(page).evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(0)
  const g = await headGeometry(page)
  // the Title field scrolls its own line inside the column
  expect(
    await form.title.evaluate((el) => el.scrollWidth > el.clientWidth),
  ).toBe(true)
  expect(g.title!.right).toBeLessThanOrEqual(g.inner.right)
  // the textarea wraps the long word and scrolls its own content
  expect(
    await form.text.evaluate((el) => ({
      wide: el.scrollWidth - el.clientWidth,
      tall: el.scrollHeight > el.clientHeight,
    })),
  ).toEqual({ wide: 0, tall: true })
  // the box wraps the word and scrolls the code line inside itself (R6)
  const box = previewOf(page)
  expect(
    await box.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(0)
  const word = box.locator('p').filter({ hasText: longWordOf300 })
  expect((await word.boundingBox())!.height).toBeGreaterThan(60)
  expect(
    await box
      .locator('div:has(> pre)')
      .evaluate((el) => el.scrollWidth > el.clientWidth),
  ).toBe(true)
  expect(g.preview!.right).toBeLessThanOrEqual(g.inner.right)

  // and the footer is in view and "Save" can be reached and pressed
  await expect(form.save).toBeInViewport({ ratio: 1 })
  expect(await notHidden(form.save)).toBe(true)
  await form.save.click()
  await expect(footerNote(page)).toHaveText(en.items.editor.note.saved)
  expect(server.saves).toEqual([
    { version: 3, title: longTitle, payload: { text: longInput } },
  ])
})

test("[web-content-items/R8-S32] At 1280 the footer stays at the bottom of the pane while the form passes under it, takes its place at the form's end, never covers the box, and no focused control is hidden; from 64rem a banner sits at the top of the footer", async ({
  page,
}) => {
  // given B at 1280x800 whose textarea the teacher made taller than the pane, its text with a
  // link and a code block for the box
  await page.setViewportSize({ width: 1280, height: 800 })
  await openConflicting(page)
  const form = formOf(page)
  const editor = editorOf(page)
  await form.text.fill('Hello [a link](https://example.com)\n\n```\ncode\n```')
  await expect(previewOf(page).getByRole('link')).toBeVisible()
  await form.text.evaluate((el: HTMLTextAreaElement) => (el.rows = 60))
  const footer = editor.locator('footer')

  // when the teacher scrolls the pane through the form
  const end = await editor.evaluate((el) => el.scrollHeight - el.clientHeight)
  for (const at of [0, 300, 700, end]) {
    await editor.evaluate((el, top) => (el.scrollTop = top), at)
    const g = await headGeometry(page)
    const [f, s, t] = [g.form!, g.footer!, g.text!]
    const box = (await previewOf(page).boundingBox())!
    const where = `at ${at}`
    if (t.bottom > g.inner.bottom) {
      // then the footer stays at the bottom of the pane's visible area while the textarea
      // passes under it
      expect(s.bottom, where).toBeCloseTo(g.inner.bottom, 0)
      expect(t.y, where).toBeLessThan(s.y)
    } else {
      // and it takes its place in the flow at the form's end
      expect(f.bottom, where).toBeLessThanOrEqual(g.inner.bottom)
      expect(s.bottom, where).toBeCloseTo(f.bottom, 0)
    }
    // and never covers the box
    expect(s.bottom, where).toBeLessThanOrEqual(box.y)
  }
  // with a divider on its top edge: a line of its own, not the footer's border
  const divider = await footer.evaluate((el) => {
    const line = getComputedStyle(el, '::before')
    const band = el.getBoundingClientRect()
    const left = band.x + el.clientLeft + parseFloat(line.left)
    return {
      border: getComputedStyle(el).borderTopWidth,
      width: line.borderTopWidth,
      color: line.borderTopColor,
      top: parseFloat(line.top),
      left,
      right: left + parseFloat(line.width),
      bandLeft: band.x,
      bandRight: band.right,
    }
  })
  expect([divider.border, divider.width, divider.color, divider.top]).toEqual([
    '0px',
    '1px',
    await tokenColour(page, '--color-divider'),
    0,
  ])
  // as wide as the form column, while the surface reaches past each end by the focus ring
  const column = (await editor.locator('form').first().boundingBox())!
  const columnRight = column.x + column.width
  expect(divider.left).toBeCloseTo(column.x, 0)
  expect(divider.right).toBeCloseTo(columnRight, 0)
  expect(column.x - divider.bandLeft).toBeCloseTo(4, 0)
  expect(divider.bandRight - columnRight).toBeCloseTo(4, 0)
  // and the divider above the form of attempts and hint has the same ends
  const settingsForm = editor.locator('form').nth(1)
  const settingsBox = (await settingsForm.boundingBox())!
  expect(settingsBox.x).toBeCloseTo(divider.left, 0)
  expect(settingsBox.x + settingsBox.width).toBeCloseTo(divider.right, 0)
  await expect(settingsForm).toHaveCSS('border-top-width', '1px')

  // and focus moved into the Title field and the textarea from the pane's end is never
  // entirely hidden behind the footer
  await form.title.focus()
  expect(await notHidden(form.title)).toBe(true)
  await editor.evaluate((el) => (el.scrollTop = el.scrollHeight))
  await form.text.focus()
  expect(await notHidden(form.text)).toBe(true)

  // and by keyboard at 1280 and at 1024 every control of the form and of the box is shown
  // as it takes focus: Title, Text, Save, Discard, then the link and the code block's region
  // in the box; where the footer sticks, "Save" takes focus without moving the pane
  const walk = async (run: string, controls: Locator[]) => {
    await editor.evaluate((el) => (el.scrollTop = 0))
    await form.title.focus()
    for (const [index, control] of controls.entries()) {
      if (index > 0) {
        const before = await editor.evaluate((el) => el.scrollTop)
        await page.keyboard.press('Tab')
        await expect(control, `${run} ${index}`).toBeFocused()
        if (control === form.save) {
          expect(
            await editor.evaluate((el) => el.scrollTop),
            `${run}: the pane did not move`,
          ).toBe(before)
        }
      }
      expect(await notHidden(control), `${run} ${index}`).toBe(true)
    }
  }
  const boxControls = [
    previewOf(page).getByRole('link'),
    previewOf(page).getByRole('group'),
  ]
  const settings = settingsStops(editor, { autoChecked: false })
  await walk('1280', [
    form.title,
    form.text,
    form.save,
    form.discard,
    ...settings,
    ...boxControls,
  ])
  await page.setViewportSize({ width: 1024, height: 768 })
  await walk('1024', [
    form.title,
    form.text,
    form.save,
    form.discard,
    ...settings,
    ...boxControls,
  ])

  // and from 64rem a banner sits at the top of the footer region, above the note and the
  // buttons (R8-S14): at 1024 the Save answers 409, and the conflict banner's buttons are
  // shown as they take focus too
  await editor.evaluate((el) => (el.scrollTop = 0))
  await page.route(`${itemsUrl('p1')}/*`, (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill(problemOf(409, 'VERSION_CONFLICT'))
      : route.fallback(),
  )
  await form.save.click()
  const conflict = conflictOf(page)
  await expect(conflict.saveAgain).toBeVisible()
  await expect(footer.getByRole('alert')).toHaveCount(1)
  const alert = (await conflict.banner.boundingBox())!
  for (const below of [form.save, footerNote(page)]) {
    expect(alert.y + alert.height).toBeLessThan((await below.boundingBox())!.y)
  }
  await walk('1024 conflict', [
    form.title,
    form.text,
    conflict.saveAgain,
    conflict.load,
    form.save,
    form.discard,
    ...settings,
    ...boxControls,
  ])
})

test('[web-content-items/R8-S41] From 64rem a field that is partly under the footer is scrolled wholly clear when the keyboard focuses it, and a pointer press on it scrolls nothing', async ({
  page,
}) => {
  // given at 1280x800 a new "Sorting into columns" item: its second "Words, one per line" is
  // empty, and the footer is one row with no banner
  await page.setViewportSize({ width: 1280, height: 800 })
  await openLesson(page, threeItems, '?item=i2')
  const add = page.getByRole('button', { name: 'Add item' }).first()
  await add.click()
  await add
    .locator('xpath=following-sibling::*[1]')
    .getByRole('button', { name: /^Sorting into columns/ })
    .click()
  const editor = editorOf(page)
  const fields = editor.getByRole('textbox', { name: 'Words, one per line' })
  await expect(fields).toHaveCount(2)
  const field = fields.nth(1)
  await expect(field).toHaveValue('')
  await expect(editor.locator('footer').getByRole('alert')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)

  const places = () =>
    field.evaluate((el) => {
      const pane = el.closest('section')!
      const own = el.getBoundingClientRect()
      return {
        top: own.top,
        bottom: own.bottom,
        footerTop: pane.querySelector('form footer')!.getBoundingClientRect()
          .top,
        paneTop: pane.getBoundingClientRect().top,
        scrollTop: pane.scrollTop,
      }
    })
  // the field's top 30px above the footer, the rest of it under the footer
  const coverPartly = async () => {
    await field.evaluate((el) => {
      const pane = el.closest('section')!
      const footer = pane.querySelector('form footer')!
      pane.scrollTop +=
        el.getBoundingClientRect().top -
        (footer.getBoundingClientRect().top - 30)
    })
    const at = await places()
    expect(at.top).toBeLessThan(at.footerTop)
    expect(at.bottom).toBeGreaterThan(at.footerTop + 20)
    return at
  }

  // when the teacher moves focus into the field by keyboard
  await field.evaluate((el: HTMLElement) => el.focus({ preventScroll: true }))
  await page.keyboard.press('Shift+Tab')
  await expect(field).not.toBeFocused()
  const covered = await coverPartly()
  await page.keyboard.press('Tab')
  await expect(field).toBeFocused()

  // then the pane scrolls just far enough: the whole field ends at or above the footer
  await expect
    .poll(async () => {
      const at = await places()
      return at.footerTop - at.bottom
    })
    .toBeGreaterThanOrEqual(-0.5)
  const shown = await places()
  expect(shown.footerTop - shown.bottom).toBeLessThan(16)
  expect(shown.top).toBeGreaterThanOrEqual(shown.paneTop)
  expect(shown.scrollTop).toBeGreaterThan(covered.scrollTop)

  // and a pointer press on the field itself, partly under the footer again, scrolls nothing
  await field.evaluate((el: HTMLElement) => el.blur())
  const pressed = await coverPartly()
  const at = (await field.boundingBox())!
  await page.mouse.click(at.x + 20, at.y + 10)
  await expect(field).toBeFocused()
  await settle(page)
  expect((await places()).scrollTop).toBe(pressed.scrollTop)
})

// The skip links to the editor head (R14): browser behaviour (the tab order, `:focus`, the
// overlay's place, the ring after a key), so they run here.
const skipLinksOf = (page: Page) =>
  page.getByRole('link', { name: en.items.editor.skip, exact: true })

const twoParts: MockPart[] = [
  { id: 'p1', title: 'Vocabulary', items: 3 },
  { id: 'p2', title: 'Dialogues', items: 1 },
]

const renameLesson = (page: Page) =>
  page.getByRole('button', { name: 'Rename: Greetings', exact: true })

const previewLink = (page: Page) =>
  page.getByRole('link', { name: 'Preview: Greetings', exact: true })

// The boxes of the page's landmarks of the outline, to prove that a focused link moves none.
function outlineBoxes(page: Page) {
  return page.evaluate(() =>
    [
      ...document.querySelectorAll(
        'ul[aria-label] , li, h2, main button, main a:not([class*="link"])',
      ),
    ].map((el) => {
      const box = el.getBoundingClientRect()
      return [el.tagName, el.textContent?.slice(0, 20), box.x, box.y, box.width]
    }),
  )
}

test('[web-content-items/R14-S1] The first link is the first stop of the part list and shows only while focused', async ({
  page,
}) => {
  // given "Vocabulary" with the second item selected and "Dialogues", at 1280
  await openParts(page, twoParts, 1280, '?item=p1-i2')
  await expect(editorOf(page).getByRole('heading', { level: 2 })).toBeVisible()
  const link = skipLinksOf(page).first()
  await expect(skipLinksOf(page)).toHaveCount(2)

  // then, unfocused, the link takes no space: a 1px clipped box, and it comes before the part
  // list and its first head in the document
  const rest = (await link.boundingBox())!
  expect(rest.width).toBeLessThanOrEqual(1)
  expect(rest.height).toBeLessThanOrEqual(1)
  expect(
    await link.evaluate((el) => {
      const list = document.querySelector('ul[aria-label="Parts"]')!
      return (
        Boolean(
          el.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
        ) && !list.contains(el)
      )
    }),
  ).toBe(true)
  const before = await outlineBoxes(page)

  // when the teacher tabs from the outline head's "Rename", past "Preview"
  await renameLesson(page).focus()
  await page.keyboard.press('Tab')
  await expect(previewLink(page)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('button', { name: en.homeworkSelect.start, exact: true }),
  ).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('link', { name: en.imports.entry, exact: true }),
  ).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('button', { name: en.live.start.action, exact: true }),
  ).toBeFocused()
  await page.keyboard.press('Tab')

  // then the link is the next stop, shown with a focus ring over the top of the first head
  await expect(link).toBeFocused()
  const list = (await page
    .getByRole('list', { name: en.parts.listLabel })
    .boundingBox())!
  const head = (await page
    .getByRole('heading', { level: 2, name: 'Vocabulary' })
    .boundingBox())!
  const shown = (await link.boundingBox())!
  expect(shown.y).toBeGreaterThanOrEqual(list.y - 1)
  expect(shown.y).toBeLessThan(head.y + head.height)
  expect(shown.x).toBeGreaterThanOrEqual(list.x - 1)
  expect(shown.height).toBeGreaterThan(1)
  const ring = await link.evaluate((el) => {
    const style = getComputedStyle(el)
    return [
      el.matches(':focus-visible'),
      style.outlineStyle,
      parseFloat(style.outlineWidth),
    ]
  })
  expect(ring).toEqual([true, 'solid', 2])
  // and no other element moved
  expect(await outlineBoxes(page)).toEqual(before)
})

test('[web-content-items/R14-S2] Enter on the first link focuses the editor head title and changes nothing else', async ({
  page,
}) => {
  for (const how of ['Enter', 'click'] as const) {
    // given an item selected, unsaved text in the editor and the focus on the first link
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await openParts(page, twoParts, 1280, '?item=p1-i2')
    const form = formOf(page)
    await form.text.fill('Typed text')
    const heading = editorOf(page).getByRole('heading', { level: 2 })
    const link = skipLinksOf(page).first()
    await renameLesson(page).focus()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await expect(link).toBeFocused()
    const length = await page.evaluate(() => history.length)
    const requests: string[] = []
    page.on('request', (request) => requests.push(request.url()))

    // when the teacher presses Enter, or clicks the focused link
    if (how === 'Enter') await page.keyboard.press('Enter')
    else await link.click()

    // then focus is on the heading, with the ring after a key, and the link is hidden again
    await expect(heading).toBeFocused()
    if (how === 'Enter') {
      expect(await heading.evaluate((el) => el.matches(':focus-visible'))).toBe(
        true,
      )
    }
    expect((await link.boundingBox())!.width).toBeLessThanOrEqual(1)
    // and the address, the history, the selection and the text are unchanged, with no dialog
    // and no request
    await expect(page).toHaveURL(/\/lessons\/l1\?item=p1-i2$/)
    expect(await page.evaluate(() => history.length)).toBe(length)
    await expect(rowOf(page, 'Vocabulary', 1)).toHaveAttribute(
      'aria-current',
      'true',
    )
    await expect(form.text).toHaveValue('Typed text')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(requests).toEqual([])
    page.removeAllListeners('request')
  }
})

test('[web-content-items/R14-S3] A second link follows the selected row and Tab from the row reaches it in one press', async ({
  page,
}) => {
  // given no item selected and "Vocabulary" with three items
  await openParts(page, twoParts)
  await expect(skipLinksOf(page)).toHaveCount(0)

  // when the teacher activates the second row and presses Tab
  const row = rowOf(page, 'Vocabulary', 1)
  await row.click()
  await expect(row).toBeFocused()
  await expect(skipLinksOf(page)).toHaveCount(2)
  const second = skipLinksOf(page).nth(1)
  const before = await outlineBoxes(page)
  await page.keyboard.press('Tab')

  // then the link inside that row's list item is focused, under the row's button and within the
  // list item's width, and no other element moved
  await expect(second).toBeFocused()
  const item = row.locator('xpath=..')
  const [button, cell, shown] = [
    (await row.boundingBox())!,
    (await item.boundingBox())!,
    (await second.boundingBox())!,
  ]
  expect(await item.locator('> *').count()).toBe(2)
  expect(shown.y).toBeGreaterThanOrEqual(button.y + button.height - 1)
  // at the start of what follows the row: within one link height of the button's bottom
  expect(shown.y).toBeLessThanOrEqual(button.y + button.height + shown.height)
  // below the button with a gap, and its top above the bottom edge of what follows the row
  expect(shown.y).toBeGreaterThan(button.y + button.height)
  const next = (await rowOf(page, 'Vocabulary', 2)
    .locator('xpath=..')
    .boundingBox())!
  expect(shown.y).toBeLessThan(next.y + next.height)
  expect(shown.x).toBeGreaterThanOrEqual(cell.x - 1)
  expect(shown.x + shown.width).toBeLessThanOrEqual(cell.x + cell.width + 1)
  expect(await outlineBoxes(page)).toEqual(before)
  // and the other rows' list items hold only their button
  for (const index of [0, 2]) {
    expect(
      await rowOf(page, 'Vocabulary', index)
        .locator('xpath=..')
        .locator('> *')
        .count(),
    ).toBe(1)
  }

  // and Enter focuses the heading with its ring, the selection and the address unchanged, and
  // a Tab from it goes to "Up"
  await page.keyboard.press('Enter')
  const heading = editorOf(page).getByRole('heading', { level: 2 })
  await expect(heading).toBeFocused()
  expect(await heading.evaluate((el) => el.matches(':focus-visible'))).toBe(
    true,
  )
  await expect(page).toHaveURL(/\?item=p1-i2$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.keyboard.press('Tab')
  await expect(
    editorOf(page).getByRole('button', { name: 'Up: Theory' }),
  ).toBeFocused()
})

test('[web-content-items/R14-S4] In a part with 50 items the editor controls are a few presses away', async ({
  page,
}) => {
  const fifty: MockPart[] = [{ id: 'p1', title: 'Vocabulary', items: 50 }]
  // given row 30 selected through ?item, and the Tab walk from the top of the page
  await openParts(page, fifty, 1280, '?item=p1-i30')
  await expect(editorOf(page).getByRole('heading', { level: 2 })).toBeVisible()
  await page.locator('body').click({ position: { x: 1, y: 1 } })
  const first = skipLinksOf(page).first()
  const rowsFocused: boolean[] = []
  let presses = 0
  for (; presses < 60; presses++) {
    await page.keyboard.press('Tab')
    rowsFocused.push(
      await page.evaluate(
        () =>
          document.activeElement?.closest('ul[aria-label^="Items"]') !== null,
      ),
    )
    if (await first.evaluate((el) => el === document.activeElement)) break
  }

  // then the first link is reached before any row, and after Enter "Up", "Down" and "Delete"
  // are one, two and three presses apart
  await expect(first).toBeFocused()
  expect(rowsFocused.some(Boolean)).toBe(false)
  console.log(`R14-S4 first run: ${presses + 1} presses to the first link`)
  await page.keyboard.press('Enter')
  for (const name of ['Up: Theory', 'Down: Theory', 'Delete: Theory']) {
    await page.keyboard.press('Tab')
    await expect(editorOf(page).getByRole('button', { name })).toBeFocused()
  }

  // given in a second run the row pressed
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await openParts(page, fifty, 1280)
  const row = rowOf(page, 'Vocabulary', 29)
  await row.click()
  await expect(row).toBeFocused()
  await expect(row).toHaveAttribute('aria-current', 'true')
  await expect(skipLinksOf(page)).toHaveCount(2)

  // then the second link is one press of Tab away, and "Up", "Down" and "Delete" follow as above
  await page.keyboard.press('Tab')
  await expect(skipLinksOf(page).nth(1)).toBeFocused()
  await page.keyboard.press('Enter')
  for (const name of ['Up: Theory', 'Down: Theory', 'Delete: Theory']) {
    await page.keyboard.press('Tab')
    await expect(editorOf(page).getByRole('button', { name })).toBeFocused()
  }
})

test('[web-content-items/R14-S5] Choosing another row moves the second link and closing the item removes both', async ({
  page,
}) => {
  // given the second row of "Vocabulary" selected, and "Dialogues" with an item
  await openParts(page, twoParts, 1280, '?item=p1-i2')
  await expect(skipLinksOf(page)).toHaveCount(2)
  const listItem = (row: Locator) => row.locator('xpath=..')

  // when the teacher selects the first row of "Dialogues"
  await rowOf(page, 'Dialogues', 0).click()
  await expect(page).toHaveURL(/\?item=p2-i1$/)

  // then the second link follows it, the list item of the old row holds only its button, and
  // there is one link of each kind
  await expect(skipLinksOf(page)).toHaveCount(2)
  await expect(
    listItem(rowOf(page, 'Dialogues', 0)).getByRole('link', {
      name: en.items.editor.skip,
    }),
  ).toHaveCount(1)
  expect(
    await listItem(rowOf(page, 'Vocabulary', 1))
      .locator('> *')
      .count(),
  ).toBe(1)

  // and when the item is closed (its gone state's "Close item") no link is on the page
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  const server = await openConflicting(page)
  await formOf(page).text.fill('Hello!')
  deletedElsewhere(server)
  await formOf(page).save.click()
  const gone = goneOf(page)
  await expect(gone.close).toBeFocused()
  await expect(skipLinksOf(page)).toHaveCount(2)
  await gone.close.click()
  await expect(skipLinksOf(page)).toHaveCount(0)
})

test('[web-content-items/R14-S6] No skip link without an editor head to go to', async ({
  page,
}) => {
  const stops = async () => {
    await renameLesson(page).focus()
    const names: string[] = []
    // as many presses as reach "Add part" past the selected part's head
    for (let step = 0; step < 17; step++) {
      await page.keyboard.press('Tab')
      names.push(
        await page.evaluate(() => {
          const el = document.activeElement!
          return (
            el.getAttribute('aria-label') ??
            el.textContent?.trim().slice(0, 40) ??
            ''
          )
        }),
      )
    }
    return names
  }

  // given no item selected (the prompt is shown)
  await openParts(page, twoParts)
  await expect(skipLinksOf(page)).toHaveCount(0)
  const unselected = await stops()
  expect(unselected.includes(en.items.editor.skip)).toBe(false)
  // and the order is the one of R1-S27: the same stops as with an item selected, minus the links
  await page.goto('/teacher/courses/c1/lessons/l1?item=p1-i2')
  await expect(skipLinksOf(page)).toHaveCount(2)
  const selected = await stops()
  expect(selected.includes(en.items.editor.skip)).toBe(true)
  // (from the first row to "Add part", the last stop of the outline; the head actions before the
  // first row show only for the selected item's part)
  const outline = (names: string[]) =>
    names.slice(
      names.findIndex((name) => name.startsWith('Theory, ')),
      names.indexOf('Add part') + 1,
    )
  expect(
    outline(selected.filter((name) => name !== en.items.editor.skip)),
  ).toEqual(outline(unselected))
  await page.goto('/teacher/courses/c1/lessons/l1')
  await expect(skipLinksOf(page)).toHaveCount(0)

  // and an item selected while its request is still loading
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await mockLesson(page, [item('i1', 'A', 1), item('i2', 'B', 2)])
  const held = gate()
  await page.route(itemsUrl('p1'), async (route) => {
    await held.opened
    await route.fulfill({ json: [item('i1', 'A', 1), item('i2', 'B', 2)] })
  })
  await page.goto('/teacher/courses/c1/lessons/l1?item=i2')
  await expect(page.getByText(en.ui.loading).first()).toBeVisible()
  await expect(skipLinksOf(page)).toHaveCount(0)
  held.release()
  await expect(skipLinksOf(page)).toHaveCount(2)

  // and an id no part holds, once every part has answered
  await page.goto('/teacher/courses/c1/lessons/l1?item=nope')
  await expect(rowsOf(page)).toHaveCount(2)
  await expect(page).toHaveURL(/\/lessons\/l1$/)
  await expect(skipLinksOf(page)).toHaveCount(0)

  // and a selected item at 1023 and 360 px wide, then widened from 1000 to 1100 and narrowed
  await page.goto('/teacher/courses/c1/lessons/l1?item=i2')
  await expect(skipLinksOf(page)).toHaveCount(2)
  for (const width of [1023, 360, 1000]) {
    await page.setViewportSize({ width, height: 800 })
    await expect(skipLinksOf(page), `${width}`).toHaveCount(0)
  }
  await page.setViewportSize({ width: 1100, height: 800 })
  await expect(skipLinksOf(page)).toHaveCount(2)
  await page.setViewportSize({ width: 1000, height: 800 })
  await expect(skipLinksOf(page)).toHaveCount(0)
})

test('[web-content-items/R14-S7] The links stay while the selected item is gone', async ({
  page,
}) => {
  // given an item selected whose Save answered 404 (another tab deleted it), so that the editor
  // shows its "no longer exists" state while its row is still listed
  const server = await openConflicting(page)
  const form = formOf(page)
  await form.text.fill('Hello!')
  deletedElsewhere(server)
  await form.save.click()
  const gone = goneOf(page)
  await expect(gone.banner).toHaveText(en.items.editor.gone.message)

  // when the teacher presses Tab from the top of the outline
  // then the first link is the first stop of the part list, and the second follows the row
  await expect(skipLinksOf(page)).toHaveCount(2)
  await renameLesson(page).focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(skipLinksOf(page).first()).toBeFocused()

  // and Enter focuses the head's title, with the banner and "Close item" unchanged
  await page.keyboard.press('Enter')
  await expect(editorOf(page).getByRole('heading', { level: 2 })).toBeFocused()
  await expect(gone.banner).toHaveText(en.items.editor.gone.message)
  await expect(gone.close).toBeVisible()

  // given in a second run the row no longer listed (a move answered 404 and the list left B out)
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await openMovable(page, {
    patch: (route, apply) => {
      apply()
      return route.fulfill(problemOf(404, 'NOT_FOUND'))
    },
    list: (route) =>
      route.fulfill({
        json: [item('i1', 'Item A', 1), item('i3', 'Item C', 2)],
      }),
  })
  await formOf(page).text.fill('Item B typed')
  await downOf(page).click()
  await expect(goneOf(page).banner).toHaveText(en.items.editor.gone.message)

  // then the first link is there and the second is not
  await expect(skipLinksOf(page)).toHaveCount(1)
  await renameLesson(page).focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(skipLinksOf(page).first()).toBeFocused()
})

test('[web-content-items/R14-S8] The links read and fit in Russian', async ({
  page,
}) => {
  // given the UI language ru, an item selected, and a part whose name is a 40-letter word
  const word = 'Ы'.repeat(40)
  await openParts(
    page,
    [
      { id: 'p1', title: word, items: 3 },
      { id: 'p2', title: 'Dialogues', items: 2 },
    ],
    1280,
    '?item=p2-i1',
  )
  await useRussianUi(page)
  await expect(page.getByRole('button', { name: ru.parts.add })).toBeVisible()
  const links = page.getByRole('link', {
    name: ru.items.editor.skip,
    exact: true,
  })
  await expect(links).toHaveCount(2)

  // when the teacher tabs to each link, each reads the Russian text and fits
  for (const [index, label] of ['first', 'second'].entries()) {
    const link = links.nth(index)
    await link.focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(link, label).toBeFocused()
    const fit = await link.evaluate((el) => {
      const column = el.closest('ul, div')!.getBoundingClientRect()
      const box = el.getBoundingClientRect()
      return {
        clipped: el.scrollWidth > el.clientWidth + 1,
        right: box.right,
        column: document.documentElement.clientWidth,
        columnRight: column.right,
        pageScroll:
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      }
    })
    expect(fit.clipped, label).toBe(false)
    expect(fit.pageScroll, label).toBe(false)
    expect(fit.right, label).toBeLessThanOrEqual(fit.column)
    expect(fit.right, label).toBeLessThanOrEqual(fit.columnRight + 1)
    // and Enter focuses the editor head's title
    await page.keyboard.press('Enter')
    await expect(
      editorOf(page).getByRole('heading', { level: 2 }),
    ).toBeFocused()
  }

  // and Tab into the first part's first row, which reveals its head, keeps the row in place
  await links.first().focus()
  const row = page
    .getByRole('list', { name: ru.items.listLabel.replace('{{title}}', word) })
    .getByRole('button')
    .first()
  const before = (await row.boundingBox())!.y
  await page.keyboard.press('Tab')
  await expect(row).toBeFocused()
  expect(Math.abs((await row.boundingBox())!.y - before)).toBeLessThanOrEqual(1)
})
