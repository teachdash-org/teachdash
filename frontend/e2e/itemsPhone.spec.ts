import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi } from './accounts'
import { settingsStops } from './itemSettingsStops'

// The item rows and the editor view on a phone: two views chosen by `?item`. The answers are
// mocked.
// A run starts at 360 CSS px on the phone projects.

const item = (
  id: string,
  text: string,
  position: number,
  title: string | null = null,
) => ({
  id,
  type: 'theory',
  title,
  payload: { text },
  position,
  version: 1,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
})

type Mock = {
  partTitle?: string
  items?: unknown[]
  // The second part's items request fails.
  failSecond?: boolean
  // The second part answers with these items.
  secondItems?: unknown[]
  // The first part's items request waits for `release()`.
  hold?: Promise<void>
}

async function mockLesson(page: Page, mock: Mock = {}) {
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
        { id: 'p1', title: mock.partTitle ?? 'Vocabulary', position: 1 },
        ...(mock.failSecond || mock.secondItems
          ? [{ id: 'p2', title: 'Dialogues', position: 2 }]
          : []),
      ],
    }),
  )
  await page.route(
    '**/api/teacher/courses/c1/lessons/l1/parts/p1/items',
    async (route) => {
      await mock.hold
      await route.fulfill({
        json: mock.items ?? [item('i1', 'Hello', 1), item('i2', 'Goodbye!', 2)],
      })
    },
  )
  await page.route(
    '**/api/teacher/courses/c1/lessons/l1/parts/p2/items',
    (route) =>
      mock.secondItems
        ? route.fulfill({ json: mock.secondItems })
        : route.fulfill({
            status: 500,
            contentType: 'application/problem+json',
            body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
          }),
  )
}

const LESSON = '/teacher/courses/c1/lessons/l1'

const tabKey = (browserName: string) =>
  browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab'

const SKIP_WEBKIT_PHONE =
  'Mobile WebKit emulation moves no focus with the Tab key'

async function start(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  mock: Mock = {},
  language?: 'ru',
) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  if (language) await chooseLanguage(page, language)
  await mockLesson(page, mock)
  await page.setViewportSize({ width: 360, height: 740 })
}

const rowsOf = (page: Page, part = 'Vocabulary') =>
  page.getByRole('list', { name: `Items in “${part}”` }).getByRole('button')
const backButton = (page: Page, lesson = 'Greetings') =>
  page.getByRole('button', { name: `Back: ${lesson}` })
const historyLength = (page: Page) => page.evaluate(() => history.length)
// The "How students see it" box of the editor view: the element with the content language
// after the block of its h3 (#119).
const previewOf = (page: Page) =>
  page
    .getByRole('region', { name: /^(Item|Элемент)$/ })
    .locator('div:has(> div > h3) > div[lang]')

// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name === 'desktop-chromium')
})

test('[web-content-items/R1-S14] Phones have no selected row', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item chosen by a tap at 360 CSS px and then the back button pressed
  await start(page, playwright, baseURL)
  await page.goto(LESSON)
  await rowsOf(page).nth(1).click()
  await backButton(page).click()
  const rows = rowsOf(page)
  await expect(rows).toHaveCount(2)

  // then no row has aria-current, the accent fill, the bar or an accent icon
  const surface = await page.evaluate(() => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--color-surface)'
    document.body.append(probe)
    const colour = getComputedStyle(probe).color
    probe.remove()
    return colour
  })
  for (let index = 0; index < 2; index++) {
    const row = rows.nth(index)
    await expect(row).not.toHaveAttribute('aria-current', /.*/)
    await expect(row).toHaveCSS('background-color', surface)
    expect(
      await row.evaluate((el) => getComputedStyle(el, '::before').content),
    ).toBe('none')
  }
})

test('[web-content-items/R1-S24] On phones a row opens the editor view with focus on the heading', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL)
  await page.goto(LESSON)
  await expect(rowsOf(page)).toHaveCount(2)
  const before = await historyLength(page)

  // when the teacher taps the second row
  await rowsOf(page).nth(1).click()

  // then an entry is added with ?item, the outline is gone, the title bar keeps h1 and parent
  await expect(page).toHaveURL(/\?item=i2$/)
  expect(await historyLength(page)).toBe(before + 1)
  await expect(
    page.getByRole('list', { name: en.parts.listLabel }),
  ).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Greetings')
  await expect(page.getByText('English B1', { exact: true })).toBeVisible()
  await expect(backButton(page)).toBeVisible()

  // and the head and the text are shown, focus is on the item's heading
  const heading = page.getByRole('heading', { level: 2, name: 'Theory' })
  await expect(heading).toBeFocused()
  // (#119: the text shows in the textarea and in the preview box; the box is checked)
  await expect(previewOf(page).getByText('Goodbye!')).toBeVisible()
  // and no editor pane beside an outline: one region only
  await expect(
    page.getByRole('region', { name: en.items.editor.label }),
  ).toHaveCount(1)
})

test('[web-content-items/R1-S25] On phones the back button returns to the outline and the open row', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL)
  await page.goto(LESSON)
  await rowsOf(page).nth(1).click()
  await expect(page).toHaveURL(/\?item=i2$/)
  const length = await historyLength(page)

  // when the back button is pressed
  await backButton(page).click()

  // then the outline is shown without ?item, focus is on the open row, the history did not grow
  await expect(page).toHaveURL(/\/lessons\/l1$/)
  await expect(rowsOf(page)).toHaveCount(2)
  await expect(rowsOf(page).nth(1)).toBeFocused()
  expect(await historyLength(page)).toBe(length)

  // and Forward reopens the item
  await page.goForward()
  await expect(page).toHaveURL(/\?item=i2$/)
  await expect(page.getByRole('heading', { level: 2 })).toBeVisible()
})

test('[web-content-items/R1-S25] The browser Back gives the same outline and focus', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL)
  await page.goto(LESSON)
  await rowsOf(page).nth(1).click()
  await expect(page).toHaveURL(/\?item=i2$/)

  // when the browser goes back
  await page.goBack()

  // then the outline is shown and focus is on the row that was open
  await expect(page).toHaveURL(/\/lessons\/l1$/)
  await expect(rowsOf(page)).toHaveCount(2)
  await expect(rowsOf(page).nth(1)).toBeFocused()
})

test('[web-content-items/R1-S26] A deep link opens the editor view and back replaces the entry; a deleted item shows the outline', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL)
  await page.goto(`${LESSON}?item=i2`)
  await expect(
    page.getByRole('heading', { level: 2, name: 'Theory' }),
  ).toBeVisible()
  await expect(
    page.getByRole('list', { name: en.parts.listLabel }),
  ).toHaveCount(0)
  const length = await historyLength(page)

  // when the back button is pressed
  await backButton(page).click()

  // then ?item is gone by replacing the entry and focus is on the open row
  await expect(page).toHaveURL(/\/lessons\/l1$/)
  await expect(rowsOf(page).nth(1)).toBeFocused()
  expect(await historyLength(page)).toBe(length)

  // and a deep link of an item that was deleted shows the outline with no message
  await page.goto(`${LESSON}?item=gone`)
  await expect(rowsOf(page)).toHaveCount(2)
  await expect(page).toHaveURL(/\/lessons\/l1$/)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('[web-content-items/R1-S30] While a part failed an unresolved id keeps the editor view with the prompt and the back button', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL, { failSecond: true })
  await page.goto(`${LESSON}?item=i9`)

  // then the editor view shows the prompt text, the back button and no outline
  await expect(page.getByText(en.items.editor.empty)).toBeVisible()
  await expect(page).toHaveURL(/\?item=i9$/)
  await expect(
    page.getByRole('list', { name: en.parts.listLabel }),
  ).toHaveCount(0)

  // and the back button leads to the outline, replacing the entry
  const length = await historyLength(page)
  await backButton(page).click()
  await expect(page).toHaveURL(/\/lessons\/l1$/)
  await expect(rowsOf(page)).toHaveCount(2)
  expect(await historyLength(page)).toBe(length)
})

test('[web-content-items/R1-S31] The phone editor view shows "Loading…" and the back button works while it loads', async ({
  page,
  playwright,
  baseURL,
}) => {
  let release: () => void = () => undefined
  const hold = new Promise<void>((resolve) => {
    release = resolve
  })
  await start(page, playwright, baseURL, { hold })
  await page.goto(`${LESSON}?item=i2`)

  // then the title bar's back button and "Loading…" show, no head
  await expect(backButton(page)).toBeVisible()
  await expect(page.getByText(en.ui.loading, { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0)

  // when the request answers
  release()

  // then the head and the body show and the back button works
  await expect(
    page.getByRole('heading', { level: 2, name: 'Theory' }),
  ).toBeVisible()
  await backButton(page).click()
  await expect(rowsOf(page)).toHaveCount(2)
})

const box = async (locator: ReturnType<Page['locator']>) => {
  const rect = await locator.boundingBox()
  if (!rect) throw new Error('no box')
  return rect
}

test('[web-content-items/R3-S3] On phones "Delete" is on the title line, "Up", "Down" and "Move" are below it, and the tab order is Back, Delete, Up, Down, Move', async ({
  page,
  playwright,
  baseURL,
  browserName,
  isMobile,
}) => {
  await start(page, playwright, baseURL, {
    items: [item('i1', 'A', 1), item('i2', 'B', 2), item('i3', 'C', 3)],
  })
  await page.goto(`${LESSON}?item=i2`)
  const title = page.getByRole('heading', { level: 2, name: 'Theory' })
  await expect(title).toBeVisible()
  const region = page.getByRole('region', { name: en.items.editor.label })
  const del = region.getByRole('button', { name: /^Delete/ })
  const up = region.getByRole('button', { name: /^Up/ })
  const down = region.getByRole('button', { name: /^Down/ })
  const moveTo = region.getByRole('button', { name: /^Move/ })
  const position = region.getByText(/^Item 2 of 3/)
  const [t, d, u, w, p, m] = await Promise.all([
    box(title),
    box(del),
    box(up),
    box(down),
    box(position),
    box(moveTo),
  ])

  // "Delete" is right of the title and on its first line, level with it
  expect(d.x).toBeGreaterThan(t.x + t.width)
  expect(Math.abs(d.y + d.height / 2 - (t.y + t.height / 2))).toBeLessThan(10)
  // the position line is under the title, "Up" and "Down" under the position line
  expect(p.y).toBeGreaterThanOrEqual(t.y + t.height)
  expect(u.y - (p.y + p.height)).toBeGreaterThanOrEqual(4 - 1)
  expect(u.y).toBeGreaterThan(d.y + d.height - 1)
  // "Up" and "Down" are 4px apart, on one line
  expect(Math.abs(w.y - u.y)).toBeLessThan(1)
  expect(w.x - (u.x + u.width)).toBeCloseTo(4, 0)
  // "Move" follows "Down" on the same line
  expect(Math.abs(m.y - u.y)).toBeLessThan(1)
  expect(m.x - (w.x + w.width)).toBeCloseTo(4, 0)
  // the line starts 8px before the column, so the label of "Up" is nearer that edge
  const column = await box(
    region.getByRole('textbox', { name: en.items.editor.titleLabel }),
  )
  expect(column.x - u.x).toBeCloseTo(8, 0)
  // between the position line and these buttons stands the line of the badge, empty here: it
  // is before "Delete" in the document, which is before the line of the buttons
  const badge = await up.evaluate((el) => {
    const line = el.parentElement!.previousElementSibling!
      .previousElementSibling as HTMLElement
    const rect = line.getBoundingClientRect()
    return { text: line.textContent, top: rect.top, bottom: rect.bottom }
  })
  expect(badge.text).toBe('')
  expect(badge.bottom - badge.top).toBeGreaterThan(0)
  expect(badge.top).toBeGreaterThanOrEqual(p.y + p.height)
  expect(u.y - badge.bottom).toBeCloseTo(4, 0)

  test.skip(browserName === 'webkit' && isMobile, SKIP_WEBKIT_PHONE)
  // the tab order is the back button, Delete, Up, Down, Move
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
  const names: string[] = []
  for (let step = 0; step < 12 && names.length < 5; step++) {
    await page.keyboard.press(tabKey(browserName))
    const name = await page.evaluate(
      () => document.activeElement?.getAttribute('aria-label') ?? '',
    )
    if (/^(Back|Delete|Up|Down|Move)/.test(name)) names.push(name.split(':')[0])
  }
  expect(names).toEqual(['Back', 'Delete', 'Up', 'Down', 'Move'])
})

for (const code of ['en', 'ru'] as const) {
  const copy = code === 'ru' ? ru : en
  test(`[web-content-items/R3-S4] A long part name and a long title wrap on a phone, nothing touches (${code})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const partTitle = 'Ф'.repeat(60)
    const itemTitle = 'Я'.repeat(200)
    await start(
      page,
      playwright,
      baseURL,
      {
        partTitle,
        items: [
          item('i1', 'x', 1),
          item('i2', 'Text', 2, itemTitle),
          item('i3', 'y', 3),
        ],
      },
      code === 'ru' ? 'ru' : undefined,
    )
    await page.goto(`${LESSON}?item=i2`)
    const region = page.getByRole('region', { name: copy.items.editor.label })
    const title = region.getByRole('heading', { level: 2 })
    await expect(title).toHaveText(itemTitle)
    const del = region.getByRole('button', {
      name: new RegExp(`^${copy.items.delete.action}`),
    })
    const up = region.getByRole('button', {
      name: new RegExp(`^${copy.items.move.up}`),
    })
    const down = region.getByRole('button', {
      name: new RegExp(`^${copy.items.move.down}`),
    })
    const moveTo = region.getByRole('button', {
      name: new RegExp(`^${copy.items.move.action}`),
    })
    const [t, d, u, w, m] = await Promise.all([
      box(title),
      box(del),
      box(up),
      box(down),
      box(moveTo),
    ])

    // "Delete" stays at the right of the title's first line
    expect(d.x).toBeGreaterThanOrEqual(t.x + t.width - 1)
    expect(d.y).toBeLessThan(t.y + 40)
    // "Up", "Down" and "Move" are below the title and "Delete", and clear of them
    for (const other of [u, w, m]) {
      expect(other.y).toBeGreaterThanOrEqual(t.y + t.height)
      expect(other.y).toBeGreaterThanOrEqual(d.y + d.height + 3)
    }
    // "Move" follows "Down" on its line or wraps below it, never over it
    expect(m.x >= w.x + w.width + 3 || m.y >= w.y + w.height + 3).toBeTruthy()
    // the page has no horizontal scroll and nothing is clipped
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0)
    const clipped = await region.evaluate((el) =>
      Array.from(el.querySelectorAll('button, h2, p'))
        .filter((child) => child.scrollWidth > child.clientWidth + 1)
        .map((child) => child.textContent),
    )
    expect(clipped).toEqual([])
  })
}

// ---- The type picker on phones (task 6.1) ----

const addItem = (page: Page) => page.getByRole('button', { name: 'Add item' })
const pickerList = (page: Page) => page.getByRole('list', { name: 'Item type' })

test('[web-content-items/R2-S7] At 360 the picker is an inline panel right after the button, left aligned, with no shadow, and it clears the tab bar', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL)
  await page.goto(LESSON)
  await expect(rowsOf(page)).toHaveCount(2)
  await addItem(page).click()
  await expect(addItem(page)).toHaveAttribute('aria-expanded', 'true')
  const panel = pickerList(page).locator('..')
  await expect(pickerList(page)).toBeVisible()

  // in the page flow directly after the button, one --space-inline below it
  await expect(panel).toHaveCSS('position', 'static')
  await expect(panel).toHaveCSS('box-shadow', 'none')
  const button = (await addItem(page).boundingBox())!
  const box = (await panel.boundingBox())!
  expect(box.x).toBeCloseTo(button.x, 0)
  expect(box.y - (button.y + button.height)).toBeCloseTo(8, 0)
  // at most the picker width (20rem) and the part's width on a narrow screen
  expect(box.width).toBeLessThanOrEqual(320 + 0.5)
  expect(box.x + box.width).toBeLessThanOrEqual(360)
  await expect(pickerList(page).getByRole('button').first()).toBeFocused()

  // scrolled to the end, the panel clears the fixed tab bar
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  const bar = page.getByRole('navigation', { name: en.rail.label })
  await expect
    .poll(async () => {
      const panelBox = (await panel.boundingBox())!
      const barBox = (await bar.boundingBox())!
      return barBox.y - (panelBox.y + panelBox.height)
    })
    .toBeGreaterThanOrEqual(0)

  // at 320 CSS px the panel is no wider than the part and stays inside its right gutter
  await page.setViewportSize({ width: 320, height: 740 })
  await expect(pickerList(page)).toBeVisible()
  const narrow = (await panel.boundingBox())!
  expect(narrow.width).toBeLessThanOrEqual(296 + 0.5)
  expect(narrow.x + narrow.width).toBeLessThanOrEqual(300 + 0.5)
})

test('[web-content-items/R2-S10] On a phone a tap on a row of a later part, on a part button and on blank space closes the inline panel without a shift under the finger', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL, {
    secondItems: [item('i3', 'Dialogue text', 1)],
  })
  const requests: string[] = []
  page.on('request', (request) => {
    if (request.method() !== 'GET') requests.push(request.url())
  })
  await page.goto(LESSON)
  await expect(rowsOf(page, 'Dialogues')).toHaveCount(1)

  // a row of the later part: the tap opens that row, not the one that moved under the finger
  await addItem(page).first().tap()
  await expect(pickerList(page)).toBeVisible()
  await rowsOf(page, 'Dialogues').first().tap()
  await expect(pickerList(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\?item=i3$/)
  await backButton(page).tap()
  await expect(rowsOf(page, 'Dialogues')).toHaveCount(1)

  // a button of the later part's head: it is the one that is pressed
  await addItem(page).first().tap()
  await expect(pickerList(page)).toBeVisible()
  await page.getByRole('button', { name: 'Delete: Dialogues' }).tap()
  await expect(pickerList(page)).toHaveCount(0)
  await expect(page.getByRole('dialog')).toContainText('Dialogues')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // blank space: the panel closes and nothing is sent
  await addItem(page).first().tap()
  await expect(pickerList(page)).toBeVisible()
  await page.getByRole('heading', { level: 1 }).tap()
  await expect(pickerList(page)).toHaveCount(0)
  expect(requests).toEqual([])
})

test('[web-content-items/R2-S8] At 360 Escape closes the picker and focus returns to "Add item"', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL)
  await page.goto(LESSON)
  await expect(rowsOf(page)).toHaveCount(2)
  await addItem(page).click()
  await expect(pickerList(page).getByRole('button').first()).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(pickerList(page)).toHaveCount(0)
  await expect(addItem(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(addItem(page)).toBeFocused()
})

// ---- Add an item on phones (task 7.1) ----

const pane = (page: Page) => page.getByRole('region', { name: 'Item' })
// The first entry, "Theory" (the picker holds two since gap-fill).
const pickerEntry = (page: Page) => pickerList(page).getByRole('button').first()
const pickerPanel = (page: Page) => pickerList(page).locator('..')
const itemsUrl = (partId: string) =>
  `**/api/teacher/courses/c1/lessons/l1/parts/${partId}/items`

const problemOf = (status: number, code: string) => ({
  status,
  contentType: 'application/problem+json',
  body: JSON.stringify({ status, code }),
})

// What the backend answers to a create: the item at the end of the part.
const created = (position: number) =>
  item(`i${position}`, 'Theory text goes here.', position)

// Answers the `POST`s of the part "Vocabulary" with `answer`; other methods go on to the
// routes of `mockLesson`.
async function mockCreate(
  page: Page,
  answer: (route: Route) => Promise<void> | void,
) {
  await page.route(itemsUrl('p1'), async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    await answer(route)
  })
}

test('[web-content-items/R2-S26] On a phone a row press during a create is ignored: the view stays on the outline and a failure shows its banner there', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL)
  await mockLesson(page, { failSecond: true })
  // the second part has an item, so a row of it can be pressed
  await page.route(itemsUrl('p2'), (route) =>
    route.fulfill({ json: [item('d1', 'Dialogue one', 1)] }),
  )
  let release!: () => void
  const held = new Promise<void>((resolve) => (release = resolve))
  await mockCreate(page, async (route) => {
    await held
    await route.fulfill(problemOf(500, 'INTERNAL_ERROR'))
  })
  await page.goto(LESSON)
  await expect(rowsOf(page, 'Dialogues')).toHaveCount(1)
  await page.getByRole('button', { name: 'Add item' }).first().click()
  await pickerEntry(page).click()
  await expect(pickerEntry(page)).toBeDisabled()
  const entries = await historyLength(page)

  await rowsOf(page).nth(1).click()
  await rowsOf(page, 'Dialogues').click()

  await expect(page).not.toHaveURL(/item=/)
  expect(await historyLength(page)).toBe(entries)
  await expect(rowsOf(page)).toHaveCount(2)
  release()
  await expect(pickerPanel(page).getByRole('alert')).toBeVisible()
  await expect(pickerEntry(page)).toBeFocused()
  await expect(page).not.toHaveURL(/item=/)
})

test('[web-content-items/R2-S15] On a phone a created item is pushed as a history entry, the editor view replaces the outline with focus on its Title field, and Back returns to its row', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL)
  await mockLesson(page)
  await mockCreate(page, (route) =>
    route.fulfill({ status: 201, json: created(3) }),
  )
  await page.goto(LESSON)
  await expect(rowsOf(page)).toHaveCount(2)
  const entries = await historyLength(page)
  await addItem(page).click()
  await expect(pickerPanel(page)).toHaveCSS('position', 'static')
  await pickerEntry(page).click()

  await expect(page).toHaveURL(/\?item=i3$/)
  expect(await historyLength(page)).toBe(entries + 1)
  await expect(
    page.getByRole('list', { name: 'Items in “Vocabulary”' }),
  ).toHaveCount(0)
  await expect(pane(page)).toContainText('Theory text goes here.')
  await expect(
    pane(page).getByRole('textbox', { name: en.items.editor.titleLabel }),
  ).toBeFocused()
  await expect(
    page.getByRole('status').filter({ hasText: en.items.created }),
  ).toHaveText(en.items.created)

  await page.goBack()

  await expect(rowsOf(page)).toHaveCount(3)
  await expect(page).not.toHaveURL(/item=/)
  await expect(rowsOf(page).nth(2)).toBeFocused()
  await expect(page.getByText(/^3\sitems$/)).toBeVisible()
})

// ---- Delete an item on a phone (task 9.1) ----

// The part "Vocabulary" with three items whose list follows the deletes and the answers of
// the item requests; `patch` answers the move (default 404: the item is gone).
async function mockDeletable(page: Page) {
  const state = {
    rows: [
      item('i1', 'Hello', 1),
      item('i2', 'Goodbye!', 2),
      item('i3', 'Thanks', 3),
    ],
    deletes: 0,
  }
  await page.route(itemsUrl('p1'), (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    return route.fulfill({
      json: state.rows.map((row, index) => ({ ...row, position: index + 1 })),
    })
  })
  await page.route(`${itemsUrl('p1')}/*`, (route) => {
    if (route.request().method() !== 'DELETE') return route.fallback()
    state.deletes++
    const id = new URL(route.request().url()).pathname.split('/').at(-1)
    state.rows = state.rows.filter((row) => row.id !== id)
    return route.fulfill({ status: 204 })
  })
  await page.route(`${itemsUrl('p1')}/*/position`, (route) => {
    state.rows = state.rows.filter((row) => row.id !== 'i2')
    return route.fulfill(problemOf(404, 'NOT_FOUND'))
  })
  return state
}

const deleteButton = (page: Page) =>
  page.getByRole('button', { name: /^Delete: / })
const dialog = (page: Page) => page.getByRole('dialog')

// Opens the editor view of the second item by a tap on its row (one pushed entry).
async function openSecond(page: Page) {
  await page.goto(LESSON)
  await expect(rowsOf(page)).toHaveCount(3)
  await rowsOf(page).nth(1).click()
  await expect(page).toHaveURL(/\?item=i2$/)
  const heading = page.getByRole('heading', { level: 2, name: 'Theory' })
  await expect(heading).toBeVisible()
  // the heading takes focus after it is visible: wait, or that lands during the next fill
  await expect(heading).toBeFocused()
}

test('[web-content-items/R3-S14] At 360 the dialog stacks its buttons, "Keep item" first and focused, with the position line before the text', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL)
  await mockDeletable(page)
  await openSecond(page)

  await deleteButton(page).click()

  await expect(
    dialog(page).getByRole('heading', { name: 'Delete “Theory”?' }),
  ).toBeVisible()
  await expect(dialog(page).locator('p')).toHaveText([
    'Item 2 of 3 in “Vocabulary”',
    'The item is deleted. This cannot be undone.',
  ])
  const keep = dialog(page).getByRole('button', { name: 'Keep item' })
  const confirm = dialog(page).getByRole('button', { name: 'Delete item' })
  await expect(keep).toBeFocused()
  const [first, second] = [
    await keep.boundingBox(),
    await confirm.boundingBox(),
  ]
  // stacked: the confirm button is below Keep with a gap, and the dialog fits the viewport
  expect(second!.y).toBeGreaterThanOrEqual(first!.y + first!.height + 8)
  expect(Math.abs(second!.x - first!.x)).toBeLessThanOrEqual(1)
  const frame = await dialog(page).boundingBox()
  expect(frame!.x).toBeGreaterThanOrEqual(0)
  expect(frame!.x + frame!.width).toBeLessThanOrEqual(360)
})

test('[web-content-items/R3-S15] On a phone "Keep item" returns focus to the head\'s "Delete"', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL)
  await mockDeletable(page)
  await openSecond(page)
  await deleteButton(page).click()

  await dialog(page).getByRole('button', { name: 'Keep item' }).click()

  await expect(dialog(page)).toHaveCount(0)
  await expect(deleteButton(page)).toBeFocused()
})

// The editor's entry is replaced by the outline address: the history does not grow, the row
// is gone and focus is on the next row.
async function expectOutlineAfterGone(page: Page, entries: number) {
  await expect(rowsOf(page)).toHaveCount(2)
  await expect(page).not.toHaveURL(/item=/)
  await expect(rowsOf(page).nth(1)).toBeFocused()
  expect(await historyLength(page)).toBe(entries)
  await expect(
    page.getByRole('list', { name: en.parts.listLabel }),
  ).toBeVisible()
  // the title bar shows the course again and its back button leads there
  await expect(
    page.getByRole('button', { name: 'Back: English B1' }),
  ).toBeVisible()
  // the browser's Back never reopens the deleted item
  await page.goBack()
  await expect(page).not.toHaveURL(/item=i2/)
  await expect(
    page.getByRole('heading', { level: 2, name: 'Theory' }),
  ).toHaveCount(0)
}

test('[web-content-items/R3-S23] On a phone a delete returns to the outline with the entry replaced and focus on the next row', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL)
  const server = await mockDeletable(page)
  await openSecond(page)
  const entries = await historyLength(page)
  await deleteButton(page).click()

  await dialog(page).getByRole('button', { name: 'Delete item' }).click()

  expect(server.deletes).toBe(1)
  await expectOutlineAfterGone(page, entries)
})

test('[web-content-items/R3-S23] On a phone an item that is gone when it is moved returns to the outline with the entry replaced and focus on the next row', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL)
  await mockDeletable(page)
  await openSecond(page)
  const entries = await historyLength(page)

  await page.getByRole('button', { name: /^Down: / }).click()

  await expect(page.getByRole('alert')).toHaveText(en.items.errors.gone)
  await expectOutlineAfterGone(page, entries)

  // given in a second run the item with unsaved changes (web-content-items/R8)
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await mockLesson(page)
  await mockDeletable(page)
  await openSecond(page)
  const kept = await historyLength(page)
  const text = pane(page).getByRole('textbox', {
    name: en.items.theory.textLabel,
    exact: true,
  })
  await text.fill('Goodbye, typed')

  // when the teacher presses "Down", which answers 404
  await page.getByRole('button', { name: /^Down: / }).click()

  // then the editor view stays open in the state of R8-S19 with the typed text kept, ?item
  // still naming the item and focus on "Close item"
  const close = pane(page).getByRole('button', {
    name: en.items.editor.gone.close,
  })
  await expect(close).toBeFocused()
  await expect(pane(page).getByRole('alert')).toHaveText(
    en.items.editor.gone.message,
  )
  await expect(text).toHaveValue('Goodbye, typed')
  await expect(page).toHaveURL(/\?item=i2$/)
  await expect(backButton(page)).toBeVisible()

  // when the teacher presses "Close item"
  await close.click()

  // then the outline is shown exactly as the second run says above
  await expectOutlineAfterGone(page, kept)
})

test('[web-content-items/R1-S37] On phones a tapped row focuses the item heading after a picker or a move alert', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL)
  // a move answers 500, so its alert shows in the editor view (R3-S11)
  await page.route(`${itemsUrl('p1')}/*/position`, (route) =>
    route.fulfill(problemOf(500, 'INTERNAL_ERROR')),
  )
  await page.goto(LESSON)
  await expect(rowsOf(page)).toHaveCount(2)
  const heading = page.getByRole('heading', { level: 2, name: 'Theory' })

  // given the inline panel of "Add item" open
  await addItem(page).tap()
  await expect(pickerList(page)).toBeVisible()

  // when the teacher taps a row of the part
  await rowsOf(page).first().tap()

  // then the editor view of the tapped item is shown with focus on its heading
  await expect(page).toHaveURL(/\?item=i1$/)
  await expect(heading).toBeFocused()

  // given a failed move whose alert was shown, then the back button pressed
  await page.getByRole('button', { name: /^Down: / }).tap()
  await expect(page.getByRole('alert')).toHaveText(en.errors.generic)
  await backButton(page).tap()
  await expect(rowsOf(page)).toHaveCount(2)

  // when the teacher taps a row of that part
  await rowsOf(page).nth(1).tap()

  // then the editor view of that item is shown with focus on its heading, not on the body
  await expect(page).toHaveURL(/\?item=i2$/)
  // (#119: the text shows in the textarea and in the preview box; the box is checked)
  await expect(previewOf(page).getByText('Goodbye!')).toBeVisible()
  await expect(heading).toBeFocused()
})

test('[web-content-items/R3-S30] On phones a move answered 404 after going back to the outline focuses the neighbour row', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL)
  const server = await mockDeletable(page)
  for (const back of ['browser Back', 'back button']) {
    // given the editor view of B, the second of A, B, C, opened by a tap from the outline,
    // B deleted in another tab and the move request held
    server.rows = [
      item('i1', 'Hello', 1),
      item('i2', 'Goodbye!', 2),
      item('i3', 'Thanks', 3),
    ]
    let release!: () => void
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.unroute(`${itemsUrl('p1')}/*/position`)
    await page.route(`${itemsUrl('p1')}/*/position`, async (route) => {
      await held
      server.rows = server.rows.filter((row) => row.id !== 'i2')
      await route.fulfill(problemOf(404, 'NOT_FOUND'))
    })
    await openSecond(page)

    // when the teacher presses "Up", then goes back, so the outline shows with focus on B
    await page.getByRole('button', { name: /^Up: / }).click()
    if (back === 'browser Back') await page.goBack()
    else await backButton(page).click()
    await expect(page, back).not.toHaveURL(/item=/)
    await expect(rowsOf(page), back).toHaveCount(3)
    await expect(rowsOf(page).nth(1), back).toBeFocused()
    // and then the move answers 404
    release()

    // then the row of B is removed and the alert of R3-S13 is shown above the rows
    await expect(rowsOf(page), back).toHaveCount(2)
    const alert = page.getByRole('alert')
    await expect(alert, back).toHaveText(en.items.errors.gone)
    const [notice, first] = [
      await alert.boundingBox(),
      await rowsOf(page).first().boundingBox(),
    ]
    expect(notice!.y + notice!.height, back).toBeLessThanOrEqual(first!.y)
    // and focus is on the row of C, the next row, never on the body
    await expect(rowsOf(page).nth(1), back).toContainText('Thanks')
    await expect(rowsOf(page).nth(1), back).toBeFocused()
    expect(
      await page.evaluate(() => document.activeElement === document.body),
      back,
    ).toBe(false)
  }
})

// ---- The affected-student count of the item delete dialog (web-content-structure R13-S8,
// R15-S3) at 360 CSS px ----

const longItemTitle =
  'Очень длинное название элемента про ёмкость, йогурт и мягкие французские булки'

test('[web-content-structure/R13-S8] The item count line fits a phone in both languages', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL, {
    items: [item('i1', 'Hello', 1), item('i2', 'Goodbye!', 2, longItemTitle)],
  })
  let answer: 'count' | 'failed' = 'count'
  await page.route('**/items/i2/delete-impact', (route) =>
    answer === 'failed'
      ? route.fulfill(problemOf(500, 'INTERNAL_ERROR'))
      : route.fulfill({ json: { affectedStudents: 3 } }),
  )
  for (const code of ['ru', 'en'] as const) {
    const copy = code === 'ru' ? ru : en
    await chooseLanguage(page, code)
    for (const run of ['count', 'failed'] as const) {
      const where = `${code} ${run}`
      answer = run
      await page.setViewportSize({ width: 360, height: 800 })
      await page.goto(`${LESSON}?item=i2`)
      await page
        .getByRole('button', {
          name: copy.items.delete.actionFor.replace('{{title}}', longItemTitle),
        })
        .click()
      const dialog = page.getByRole('dialog')
      const line = dialog.getByRole('status')
      await expect(line, where).toHaveText(
        run === 'count'
          ? copy.items.delete.impact_other.replace('{{count, number}}', '3')
          : copy.deleteImpact.failed,
      )

      // the dialog fits the screen, nothing in it is cut, the page has no horizontal scroll
      const box = (await dialog.boundingBox())!
      expect(box.x, `${where}: left`).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width, `${where}: right`).toBeLessThanOrEqual(360)
      expect(box.height, `${where}: height`).toBeLessThanOrEqual(800)
      const clipped = await dialog.evaluate((node) =>
        Array.from(node.querySelectorAll('h2, p, button'))
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.textContent),
      )
      expect(clipped, `${where}: clipped text`).toEqual([])
      const overflow = () =>
        page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        )
      expect(await overflow(), `${where}: page scroll`).toBeLessThanOrEqual(0)

      // the safe choice is stacked above the danger button
      const keep = dialog.getByRole('button', {
        name: copy.items.delete.cancel,
      })
      const confirm = dialog.getByRole('button', {
        name: copy.items.delete.confirm,
      })
      const [above, below] = [
        (await keep.boundingBox())!,
        (await confirm.boundingBox())!,
      ]
      expect(above.y + above.height, `${where}: stacked`).toBeLessThanOrEqual(
        below.y + 1,
      )
      expect(
        Math.abs(above.x - below.x),
        `${where}: aligned`,
      ).toBeLessThanOrEqual(1)

      // the line wraps and is never cut
      const text = await line.locator('p').evaluate((node) => {
        const style = getComputedStyle(node)
        return {
          clipped: node.scrollWidth > node.clientWidth + 1,
          nowrap: style.whiteSpace === 'nowrap',
          ellipsis: style.textOverflow === 'ellipsis',
          lines: Math.round(
            node.getBoundingClientRect().height / parseFloat(style.lineHeight),
          ),
        }
      })
      expect(text.clipped, where).toBe(false)
      expect(text.nowrap, where).toBe(false)
      expect(text.ellipsis, where).toBe(false)
      if (run === 'count') expect(text.lines, where).toBeGreaterThan(1)

      // shorter than the dialog: it scrolls inside itself and its last button can be reached
      await page.setViewportSize({ width: 360, height: 400 })
      const short = (await dialog.boundingBox())!
      expect(
        short.y + short.height,
        `${where}: bottom at 400`,
      ).toBeLessThanOrEqual(400)
      const last = dialog.getByRole('button').last()
      await last.scrollIntoViewIfNeeded()
      await expect(last, where).toBeInViewport()
      expect(await overflow(), where).toBeLessThanOrEqual(0)
      await keep.click()
      await expect(dialog).toHaveCount(0)
    }
  }
})

test('[web-content-structure/R15-S3] On a phone an item whose count answers 404 returns to the outline with the entry replaced and focus on the next row', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL)
  const server = await mockDeletable(page)
  await page.route('**/items/i2/delete-impact', (route) =>
    route.fulfill(problemOf(404, 'NOT_FOUND')),
  )
  await openSecond(page)
  const entries = await historyLength(page)
  // B is deleted in another tab: the list no longer holds it
  server.rows = server.rows.filter((row) => row.id !== 'i2')

  await deleteButton(page).click()

  await expect(dialog(page)).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveText(en.items.errors.gone)
  await expectOutlineAfterGone(page, entries)
  // no DELETE was sent
  expect(server.deletes).toBe(0)
})

// ---- Save errors on a phone (task 3.2 of #119) ----

test('[web-content-items/R8-S13] On a phone a tapped "Save" answered 400 at the title puts focus on the Title field, not back on "Save"', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the editor view of "Hello" with a changed title, the PATCH answering 400 at `title`
  // (WebKit leaves the page's `main` focused after a tap on a button)
  await start(page, playwright, baseURL)
  await page.route(`${itemsUrl('p1')}/*`, (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    return route.fulfill({
      status: 400,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        status: 400,
        code: 'VALIDATION_FAILED',
        errors: [{ field: 'title', code: 'TOO_LONG' }],
      }),
    })
  })
  await page.goto(`${LESSON}?item=i1`)
  const title = pane(page).getByRole('textbox', {
    name: en.items.editor.titleLabel,
    exact: true,
  })
  await title.fill('a'.repeat(201))

  // when the teacher taps "Save"
  await pane(page)
    .getByRole('button', { name: en.items.editor.save, exact: true })
    .click()

  // then the Title field is marked invalid and has the focus
  await expect(title).toHaveAttribute('aria-invalid', 'true')
  await expect(title).toBeFocused()
})

test('[web-content-items/R8-S14] On a phone the save-failed banner sits in the flow directly above the footer, not in it, and is scrolled into view', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the editor view of "Hello" with unsaved changes at 360x640, the PATCH answering 500,
  // the second one once released
  await start(page, playwright, baseURL)
  await page.setViewportSize({ width: 360, height: 640 })
  let patches = 0
  let release!: () => void
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(`${itemsUrl('p1')}/*`, async (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    patches++
    if (patches > 1) await held
    await route.fulfill(problemOf(500, 'INTERNAL_ERROR'))
  })
  await page.goto(`${LESSON}?item=i1`)
  const text = pane(page).getByRole('textbox', {
    name: en.items.theory.textLabel,
    exact: true,
  })
  await text.fill('Hello!')
  const save = pane(page).getByRole('button', {
    name: en.items.editor.save,
    exact: true,
  })
  const footer = pane(page).locator('footer')
  const idle = (await footer.boundingBox())!

  // when the teacher presses "Save" and the PATCH answers 500
  await save.click()

  // then a danger banner reads "Something went wrong. Please try again."
  const banner = pane(page).getByRole('alert')
  await expect(banner).toHaveText(en.errors.generic)

  // then the banner is not inside the footer but directly before it in the flow, above it
  await expect(footer.getByRole('alert')).toHaveCount(0)
  expect(
    await banner.evaluate(
      (element) => element.parentElement?.nextElementSibling?.tagName,
    ),
  ).toBe('FOOTER')
  const placed = (await banner.boundingBox())!
  const below = (await footer.boundingBox())!
  expect(placed.y + placed.height).toBeLessThan(below.y)
  // and the footer keeps its two lines: its height does not grow with the banner
  expect(below.height).toBeCloseTo(idle.height, 0)
  // and the banner is in view, not covered by the tab bar
  await expect(banner).toBeInViewport({ ratio: 1 })
  expect(
    await banner.evaluate((element) => {
      const box = element.getBoundingClientRect()
      const hit = document.elementFromPoint(
        box.left + box.width / 2,
        box.bottom - 1,
      )
      return hit !== null && element.contains(hit)
    }),
  ).toBe(true)
  // and focus is on "Save" with the typed text kept
  await expect(save).toBeFocused()
  await expect(text).toHaveValue('Hello!')

  // and when the next Save starts the banner goes; when the page is scrolled to its top while
  // it runs and it fails too, the banner is scrolled into view again
  await save.click()
  await expect(banner).toHaveCount(0)
  await page.evaluate(() => window.scrollTo(0, 0))
  release()
  await expect(banner).toHaveText(en.errors.generic)
  await expect(banner).toBeInViewport({ ratio: 1 })
  expect(patches).toBe(2)
})

// ---- Version conflict on a phone (task 4.1 of #119) ----

test('[web-content-items/R8-S15] On a phone in Russian the conflict banner and its buttons sit in the flow directly above the footer, not in it, and are scrolled into view', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the editor view of "Hello" at 360x640 in Russian with its text changed, the PATCH
  // answering 409 VERSION_CONFLICT and the list request after it holding the item saved
  // elsewhere (the version 2)
  await start(page, playwright, baseURL, {}, 'ru')
  await page.setViewportSize({ width: 360, height: 640 })
  let lists = 0
  await page.route(itemsUrl('p1'), async (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    lists++
    await route.fulfill({
      json: [
        lists === 1
          ? item('i1', 'Hello', 1)
          : { ...item('i1', 'Hello there', 1, 'Welcome'), version: 2 },
        item('i2', 'Goodbye!', 2),
      ],
    })
  })
  await page.route(`${itemsUrl('p1')}/*`, (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill(problemOf(409, 'VERSION_CONFLICT'))
      : route.fallback(),
  )
  await page.goto(`${LESSON}?item=i1`)
  const editor = page.getByRole('region', { name: ru.items.editor.label })
  const text = editor.getByRole('textbox', {
    name: ru.items.theory.textLabel,
    exact: true,
  })
  await text.fill('Hello!')
  const save = editor.getByRole('button', {
    name: ru.items.editor.save,
    exact: true,
  })
  const footer = editor.locator('footer')
  const idle = (await footer.boundingBox())!

  // when the teacher presses «Сохранить», the PATCH answers 409 and the list answers
  await save.click()

  // then the banner reads the conflict text with «Сохранить ещё раз» and «Загрузить
  // сохранённую версию» under it
  const banner = editor.getByRole('alert')
  await expect(banner).toHaveText(ru.items.editor.conflict.message)
  const saveAgain = editor.getByRole('button', {
    name: ru.items.editor.conflict.saveAgain,
  })
  const load = editor.getByRole('button', {
    name: ru.items.editor.conflict.load,
  })
  await expect(saveAgain).toBeVisible()
  await expect(load).toBeVisible()
  await expect(editor.getByRole('heading', { level: 2 })).toHaveText('Welcome')
  expect(lists).toBe(2)

  // and the banner and its buttons are not inside the footer but directly before it in the
  // flow, above it
  await expect(footer.getByRole('alert')).toHaveCount(0)
  await expect(footer.getByRole('button')).toHaveCount(2)
  expect(
    await banner.evaluate(
      (element) => element.parentElement?.nextElementSibling?.tagName,
    ),
  ).toBe('FOOTER')
  const placed = (await load.boundingBox())!
  const below = (await footer.boundingBox())!
  expect(placed.y + placed.height).toBeLessThan(below.y)
  // and the footer keeps its two lines: its height does not grow with the banner
  expect(below.height).toBeCloseTo(idle.height, 0)
  // and the banner is in view, the buttons fit the width, focus is on «Сохранить» and the
  // typed text stays
  await expect(banner).toBeInViewport({ ratio: 1 })
  for (const button of [saveAgain, load]) {
    const box = (await button.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(360)
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
  await expect(save).toBeFocused()
  await expect(text).toHaveValue('Hello!')
})

// ---- The item gone on a phone (task 4.1 of #119) ----

test('[web-content-items/R8-S20] On a phone "Close item" after a Save answered 404 returns to the outline with the entry replaced and focus on the next row', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the editor view of the second of three items at 360x640 with unsaved changes, the
  // item deleted in another tab, so its PATCH answers 404
  await start(page, playwright, baseURL)
  await page.setViewportSize({ width: 360, height: 640 })
  const server = await mockDeletable(page)
  await page.route(`${itemsUrl('p1')}/*`, (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    server.rows = server.rows.filter((row) => row.id !== 'i2')
    return route.fulfill(problemOf(404, 'NOT_FOUND'))
  })
  await openSecond(page)
  const entries = await historyLength(page)
  const text = pane(page).getByRole('textbox', {
    name: en.items.theory.textLabel,
    exact: true,
  })
  await text.fill('Goodbye, typed')
  const footer = pane(page).locator('footer')

  // when the teacher presses "Save"
  await pane(page)
    .getByRole('button', { name: en.items.editor.save, exact: true })
    .click()

  // then the gone banner and "Close item" sit in the flow directly above the footer, which
  // holds no "Save" or "Discard", with focus on "Close item"
  const banner = pane(page).getByRole('alert')
  const close = pane(page).getByRole('button', {
    name: en.items.editor.gone.close,
  })
  await expect(banner).toHaveText(en.items.editor.gone.message)
  await expect(close).toBeFocused()
  await expect(footer.getByRole('alert')).toHaveCount(0)
  await expect(footer.getByRole('button')).toHaveCount(0)
  expect(
    await banner.evaluate(
      (element) => element.parentElement?.nextElementSibling?.tagName,
    ),
  ).toBe('FOOTER')
  const [placed, below] = [
    (await close.boundingBox())!,
    (await footer.boundingBox())!,
  ]
  expect(placed.y + placed.height).toBeLessThan(below.y)
  expect(placed.x + placed.width).toBeLessThanOrEqual(360)
  await expect(banner).toBeInViewport({ ratio: 1 })
  await expect(text).toHaveValue('Goodbye, typed')

  // when the teacher presses "Close item"
  await close.click()

  // then no dialog opens and the outline is shown as R3-S23 says: the row removed, ?item
  // removed by replacing the entry, focus on the next row, with the alert above the rows
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveText(en.items.errors.gone)
  await expectOutlineAfterGone(page, entries)
})

// ---- The unsaved-changes guard on a phone (task 5.1) ----

const textOf = (page: Page) =>
  pane(page).getByRole('textbox', {
    name: en.items.theory.textLabel,
    exact: true,
  })
const keepEditing = (page: Page) =>
  dialog(page).getByRole('button', {
    name: en.items.discard.cancel,
    exact: true,
  })
const discardChanges = (page: Page) =>
  dialog(page).getByRole('button', {
    name: en.items.discard.confirm,
    exact: true,
  })

test('[web-content-items/R8-S26] On a phone the back button with unsaved changes asks first: "Keep editing" keeps the editor view with focus on it, "Discard changes" shows the outline with focus on the row', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the editor view of B, opened by a tap from the outline, with unsaved changes
  await start(page, playwright, baseURL)
  await mockDeletable(page)
  await openSecond(page)
  await textOf(page).fill('Goodbye, typed')
  const entries = await historyLength(page)

  // when the teacher presses the title bar's back button
  await backButton(page).click()

  // then "Discard changes?" opens and the editor view stays
  await expect(
    dialog(page).getByRole('heading', { name: en.items.discard.title }),
  ).toBeVisible()
  await expect(keepEditing(page)).toBeFocused()
  await expect(page).toHaveURL(/\?item=i2$/)
  await expect(textOf(page)).toBeAttached()

  // when the teacher activates "Keep editing"
  await keepEditing(page).click()

  // then the dialog closes with the draft kept and focus on the back button
  await expect(dialog(page)).toHaveCount(0)
  await expect(backButton(page)).toBeFocused()
  await expect(textOf(page)).toHaveValue('Goodbye, typed')
  await expect(page).toHaveURL(/\?item=i2$/)
  // and Escape does the same, a second Escape changing nothing
  await backButton(page).click()
  await expect(keepEditing(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expect(backButton(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\?item=i2$/)
  await expect(textOf(page)).toHaveValue('Goodbye, typed')

  // when the teacher presses the back button again and activates "Discard changes"
  await backButton(page).click()
  await discardChanges(page).click()

  // then the outline is shown as R1-S25 says, with focus on the row of B
  await expect(page).toHaveURL(/\/lessons\/l1$/)
  await expect(rowsOf(page)).toHaveCount(3)
  await expect(rowsOf(page).nth(1)).toBeFocused()
  expect(await historyLength(page)).toBe(entries)
  // and B opens again with its saved text
  await rowsOf(page).nth(1).click()
  await expect(textOf(page)).toHaveValue('Goodbye!')
})

test('[web-content-items/R8-S19] On a phone the back button in the gone state asks "Discard changes?" first, while "Close item" does not', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the editor view of B with unsaved changes, its Save answered 404
  await start(page, playwright, baseURL)
  const list = await mockDeletable(page)
  await page.route(`${itemsUrl('p1')}/*`, (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    return route.fulfill(problemOf(404, 'NOT_FOUND'))
  })
  await openSecond(page)
  await textOf(page).fill('Goodbye, typed')
  await pane(page)
    .getByRole('button', { name: en.items.editor.save, exact: true })
    .click()
  const close = pane(page).getByRole('button', {
    name: en.items.editor.gone.close,
  })
  await expect(close).toBeFocused()

  // when the teacher presses the back button
  await backButton(page).click()

  // then "Discard changes?" opens, and "Keep editing" keeps the gone state with focus on the
  // back button
  await expect(keepEditing(page)).toBeFocused()
  await expect(page).toHaveURL(/\?item=i2$/)
  await keepEditing(page).click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(backButton(page)).toBeFocused()
  await expect(pane(page).getByRole('alert')).toHaveText(
    en.items.editor.gone.message,
  )
  await expect(textOf(page)).toHaveValue('Goodbye, typed')

  // and "Discard changes" shows the outline, with the focus on the row of B, or on the row
  // that takes its place when the part's list no longer holds B (as a backend answers)
  list.rows = list.rows.filter((row) => row.id !== 'i2')
  await backButton(page).click()
  await discardChanges(page).click()
  await expect(page).toHaveURL(/\/lessons\/l1$/)
  await expect(rowsOf(page)).toHaveCount(2)
  await expect(rowsOf(page).nth(1)).toBeFocused()
  await expect(rowsOf(page).nth(1)).toContainText('Thanks')
})

test('[web-content-items/R8-S28] On a phone the browser Back with unsaved changes asks nothing and shows the outline, and Forward reopens the item with its saved text', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the editor view of B opened by a tap, with unsaved changes
  await start(page, playwright, baseURL)
  await mockDeletable(page)
  await openSecond(page)
  await textOf(page).fill('Goodbye, typed')

  // when the teacher uses the browser's Back
  await page.goBack()

  // then no dialog opens and the outline is shown as R1-S25 says
  await expect(page).toHaveURL(/\/lessons\/l1$/)
  await expect(dialog(page)).toHaveCount(0)
  await expect(rowsOf(page).nth(1)).toBeFocused()

  // and Forward reopens B with its saved text and the note "Saved"
  await page.goForward()
  await expect(page).toHaveURL(/\?item=i2$/)
  await expect(textOf(page)).toHaveValue('Goodbye!')
  await expect(pane(page).locator('footer p')).toHaveText(
    en.items.editor.note.saved,
  )
  await expect(dialog(page)).toHaveCount(0)
})

const tabLink = (page: Page) =>
  page
    .getByRole('navigation', { name: en.rail.label })
    .getByRole('link', { name: en.rail.courses, exact: true })
const profileButton = (page: Page) =>
  page.getByRole('button', { name: en.header.profile, exact: true })

test('[web-content-items/R8-S25] On a phone the tab bar\'s link and the profile menu\'s "Profile" ask first: "Keep editing" returns to the pressed control, "Discard changes" opens the page', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL)
  await mockDeletable(page)
  const runs = [
    { name: 'tab bar link', page: /\/teacher$/ },
    { name: 'Profile', page: /\/profile$/ },
  ]
  for (const run of runs) {
    // given at 360 the editor view of B with unsaved changes, the tab bar below
    await openSecond(page)
    await textOf(page).fill('Goodbye, typed')
    const tab = run.name === 'tab bar link'
    const activate = async () => {
      if (tab) {
        await tabLink(page).click()
      } else {
        await profileButton(page).click()
        await page
          .getByRole('menuitem', { name: en.header.profile, exact: true })
          .click()
      }
    }

    // when the teacher activates the link
    await activate()

    // then "Discard changes?" opens and the address does not change
    await expect(keepEditing(page), run.name).toBeFocused()
    await expect(page, run.name).toHaveURL(/\?item=i2$/)

    // when the teacher activates "Keep editing"
    await keepEditing(page).click()

    // then the draft is kept, with focus on the pressed tab link or on the profile menu button
    await expect(dialog(page), run.name).toHaveCount(0)
    await expect(
      tab ? tabLink(page) : profileButton(page),
      run.name,
    ).toBeFocused()
    await expect(textOf(page), run.name).toHaveValue('Goodbye, typed')
    await expect(page, run.name).toHaveURL(/\?item=i2$/)

    // when the teacher activates it again and "Discard changes"
    await activate()
    await discardChanges(page).click()

    // then the link's page opens with focus on its h1
    await expect(page, run.name).toHaveURL(run.page)
    await expect(
      page.getByRole('heading', { level: 1 }),
      run.name,
    ).toBeFocused()
  }
})

test('[web-content-items/R8-S37] On a phone "Log out" with unsaved changes asks first, and "Discard changes" logs out', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given at 360 the editor view of B with unsaved changes
  await start(page, playwright, baseURL)
  await mockDeletable(page)
  await openSecond(page)
  await textOf(page).fill('Goodbye, typed')
  let logouts = 0
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/auth/logout') logouts++
  })
  const chooseLogOut = async () => {
    await profileButton(page).click()
    await page
      .getByRole('menuitem', { name: en.header.logout, exact: true })
      .click()
  }

  // when the teacher chooses "Log out" in the profile menu
  await chooseLogOut()

  // then "Discard changes?" opens and no logout request is sent
  await expect(keepEditing(page)).toBeFocused()
  expect(logouts).toBe(0)

  // when the teacher activates "Keep editing"
  await keepEditing(page).click()

  // then the draft is kept and focus is on the profile menu button, the menu closed
  await expect(dialog(page)).toHaveCount(0)
  await expect(profileButton(page)).toBeFocused()
  await expect(profileButton(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(textOf(page)).toHaveValue('Goodbye, typed')

  // when the teacher chooses "Log out" again and activates "Discard changes"
  await chooseLogOut()
  await discardChanges(page).click()

  // then one logout request is sent and the login page is shown
  await expect(page).toHaveURL(/\/login$/)
  await expect(
    page.getByRole('heading', { level: 1, name: en.login.title }),
  ).toBeVisible()
  expect(logouts).toBe(1)
})

test('[web-content-items/R8-S35] On a phone the back button during a Save asks first, and a late answer only updates the row', async ({
  page,
  playwright,
  baseURL,
}) => {
  await start(page, playwright, baseURL)
  await mockDeletable(page)
  for (const code of [200, 500]) {
    // given at 360 the editor view of B opened by a tap, its text changed and its Save held
    let release!: () => void
    const held = new Promise<void>((resolve) => (release = resolve))
    const answer = async (route: Route) => {
      if (route.request().method() !== 'PATCH') return route.fallback()
      await held
      return code === 200
        ? route.fulfill({
            json: { ...item('i2', 'Goodbye, typed', 2), version: 2 },
          })
        : route.fulfill(problemOf(500, 'INTERNAL_ERROR'))
    }
    await page.route(`${itemsUrl('p1')}/*`, answer)
    await openSecond(page)
    await textOf(page).fill('Goodbye, typed')
    const save = pane(page).locator('form:has(footer) button[type="submit"]')
    await save.click()
    await expect(save).toHaveAttribute('aria-busy', 'true')

    // when the teacher presses the title bar's back button
    await backButton(page).click()

    // then "Discard changes?" opens, since the changes count as unsaved until a 200
    await expect(keepEditing(page), `${code}`).toBeFocused()
    await expect(page, `${code}`).toHaveURL(/\?item=i2$/)

    // when the teacher activates "Discard changes"
    await discardChanges(page).click()

    // then the outline is shown as R8-S26 says, with focus on the row of B
    await expect(page, `${code}`).toHaveURL(/\/lessons\/l1$/)
    await expect(rowsOf(page).nth(1), `${code}`).toBeFocused()

    // when the PATCH then answers
    const answered = page.waitForResponse(
      (response) => response.request().method() === 'PATCH',
    )
    release()
    await answered
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    )

    // then nothing is announced or shown, the outline stays and focus stays on the row of B
    await expect(
      page.getByRole('status').filter({ hasText: en.items.editor.saved }),
      `${code}`,
    ).toHaveCount(0)
    await expect(page.getByRole('alert'), `${code}`).toHaveCount(0)
    await expect(page, `${code}`).toHaveURL(/\/lessons\/l1$/)
    await expect(rowsOf(page).nth(1), `${code}`).toBeFocused()
    if (code === 200) {
      // and only B's row changes; B opens with the answered text and "Saved"
      await expect(rowsOf(page).nth(1)).toContainText('Goodbye, typed')
      await rowsOf(page).nth(1).click()
      await expect(textOf(page)).toHaveValue('Goodbye, typed')
      await expect(pane(page).locator('footer p')).toHaveText(
        en.items.editor.note.saved,
      )
    } else {
      // and the failure is dropped: B's row keeps its saved text
      await expect(rowsOf(page).nth(1)).toContainText('Goodbye!')
    }
    await page.unroute(`${itemsUrl('p1')}/*`, answer)
  }
})

test('[web-content-items/R8-S38] On a phone a late 404 that removes the focused row moves focus to the next row', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given at 360 the editor view of B, its Save held, B deleted in another tab, and the
  // outline shown after the back button and "Discard changes"
  await start(page, playwright, baseURL)
  await mockDeletable(page)
  let release!: () => void
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(`${itemsUrl('p1')}/*`, async (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    await held
    return route.fulfill(problemOf(404, 'NOT_FOUND'))
  })
  await openSecond(page)
  await textOf(page).fill('Goodbye, typed')
  const save = pane(page).locator('form:has(footer) button[type="submit"]')
  await save.click()
  await expect(save).toHaveAttribute('aria-busy', 'true')
  await backButton(page).click()
  await discardChanges(page).click()
  await expect(rowsOf(page).nth(1)).toBeFocused()

  // when the PATCH answers 404
  release()

  // then the row of B leaves, the count follows and focus is on the row of C, with no banner
  // and nothing announced
  await expect(rowsOf(page)).toHaveCount(2)
  await expect(rowsOf(page).nth(1)).toContainText('Thanks')
  await expect(rowsOf(page).nth(1)).toBeFocused()
  await expect(page.getByText('2\u00a0items')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(
    page.getByRole('status').filter({ hasText: en.items.editor.saved }),
  ).toHaveCount(0)
  await expect(page).toHaveURL(/\/lessons\/l1$/)
})

// ---- "How students see it" on a phone (task 6.1) ----

test('[web-content-items/R8-S33] On a phone the type name stands on a small muted line above "How students see it", after the footer in one column; from 64rem there is none', async ({
  page,
  playwright,
  baseURL,
}) => {
  for (const ui of ['en', 'ru'] as const) {
    // given at 360 CSS px the editor view of a theory item, in the UI language of the run
    await page.context().clearCookies()
    await start(page, playwright, baseURL, {}, ui === 'ru' ? 'ru' : undefined)
    const bundle = ui === 'ru' ? ru : en
    const editor = page.getByRole('region', { name: bundle.items.editor.label })

    // when the editor view is shown
    await page.goto(`${LESSON}?item=i2`)
    const title = editor.getByRole('textbox', {
      name: bundle.items.editor.titleLabel,
    })
    const text = editor.getByRole('textbox', {
      name: bundle.items.theory.textLabel,
      exact: true,
    })
    await expect(text).toHaveValue('Goodbye!')

    // then below the head, in one column: the Title field, the textarea, the footer, the muted
    // small line with the type's full name, the heading "How students see it" and the box
    const footer = editor.locator('footer')
    // (the untitled item's h2 reads the type name too)
    const typeLine = () =>
      editor
        .locator('p')
        .filter({ hasText: new RegExp(`^${bundle.items.types.theory.full}$`) })
    const line = typeLine()
    const heading = editor.getByRole('heading', {
      level: 3,
      name: bundle.items.editor.preview.heading,
    })
    const box = previewOf(page)
    await expect(box).toHaveText('Goodbye!')
    const hintHeading = editor.getByRole('heading', {
      level: 3,
      name: bundle.items.answering.headingHint,
      exact: true,
    })
    const [hintField, hintSave] = settingsStops(editor, {
      autoChecked: false,
      lang: ui,
    })
    // (at the end of the page, where the sticky footer is in its place in the flow)
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    )
    const order = await Promise.all(
      [
        title,
        text,
        footer,
        hintHeading,
        hintField,
        hintSave,
        line,
        heading,
        box,
      ].map(async (locator) => (await locator.boundingBox())!),
    )
    // the footer's band runs across the page gutters (task 6.2): its note keeps the column
    order[2].x = (await footer.locator('p').boundingBox())!.x
    for (let index = 1; index < order.length; index++) {
      expect(order[index].y, `${ui} ${index}`).toBeGreaterThanOrEqual(
        order[index - 1].y + order[index - 1].height - 1,
      )
      expect(
        Math.abs(order[index].x - order[0].x),
        `${ui} ${index}`,
      ).toBeLessThan(1)
    }
    expect(
      await line.evaluate((el) => {
        const probe = document.createElement('span')
        probe.style.color = 'var(--color-text-muted)'
        probe.style.fontSize = 'var(--text-small)'
        document.body.append(probe)
        const expected = getComputedStyle(probe)
        const actual = getComputedStyle(el)
        const same =
          actual.color === expected.color &&
          actual.fontSize === expected.fontSize
        probe.remove()
        return { tag: el.tagName, same, focusable: el.tabIndex >= 0 }
      }),
    ).toEqual({ tag: 'P', same: true, focusable: false })
    // and in Russian the editor and the footer read in Russian, and the page has no
    // horizontal scroll
    await expect(
      editor.getByRole('button', {
        name: bundle.items.editor.save,
        exact: true,
      }),
    ).toBeVisible()
    await expect(footer.locator('p')).toHaveText(bundle.items.editor.note.saved)
    await text.fill('Goodbye, typed')
    await editor
      .getByRole('button', { name: bundle.items.editor.discard, exact: true })
      .click()
    await expect(
      page.getByRole('dialog').getByRole('heading', {
        name: bundle.items.discard.title,
      }),
    ).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
      ui,
    ).toBeLessThanOrEqual(0)

    // and from 64rem the pane has no type-name line
    await page.setViewportSize({ width: 1100, height: 800 })
    await expect(heading).toBeVisible()
    await expect(typeLine()).toHaveCount(0)
    await page.unrouteAll({ behavior: 'ignoreErrors' })
  }
})

// ---- Layout on a phone: long input and the sticky footer (task 6.2 of #119) ----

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

// Answers the PATCH of an item with the item it sends, at the next version; returns the bodies.
async function mockSave(page: Page) {
  const saves: { title: string | null; payload: unknown }[] = []
  await page.route(`${itemsUrl('p1')}/*`, (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    const body = route.request().postDataJSON() as {
      title: string | null
      payload: { text: string }
      version: number
    }
    saves.push({ title: body.title, payload: body.payload })
    return route.fulfill({
      json: {
        ...item('i1', body.payload.text, 1, body.title),
        version: body.version + 1,
      },
    })
  })
  return saves
}

// Whether some point of `locator` that lies in the window is the topmost element there, so
// the element is not entirely hidden behind the footer, the tab bar or anything else.
function notHidden(locator: ReturnType<Page['locator']>) {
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

const noSideScroll = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )

test('[web-content-items/R8-S31] At 360 a 20000-character text with a long word and a long code line and a 200-letter title stay inside their fields and the box, with no horizontal scroll, and "Save" can be pressed', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the editor view of "Hello" at 360 CSS px
  await start(page, playwright, baseURL)
  const saves = await mockSave(page)
  await page.goto(`${LESSON}?item=i1`)
  const title = pane(page).getByRole('textbox', {
    name: en.items.editor.titleLabel,
  })
  const text = textOf(page)
  await expect(text).toHaveValue('Hello')

  // when the text and the title are pasted and the preview has updated
  await title.fill(longTitle)
  await text.fill(longInput)
  const box = previewOf(page)
  await expect(box).toContainText(longWordOf300)
  await expect(box.locator('pre')).toContainText('x'.repeat(400))

  // then the page has no horizontal scroll
  expect(await noSideScroll(page)).toBeLessThanOrEqual(0)
  // the Title field scrolls its own line, inside the window
  expect(await title.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
    true,
  )
  expect(
    (await title.boundingBox())!.x + (await title.boundingBox())!.width,
  ).toBeLessThanOrEqual(360)
  // the textarea wraps the long word and scrolls its own content
  expect(
    await text.evaluate((el) => ({
      wide: el.scrollWidth - el.clientWidth,
      tall: el.scrollHeight > el.clientHeight,
    })),
  ).toEqual({ wide: 0, tall: true })
  // the box wraps the word and scrolls the code line inside itself (R6)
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

  // and the footer is in view above the tab bar and "Save" can be reached and pressed
  const save = pane(page).getByRole('button', {
    name: en.items.editor.save,
    exact: true,
  })
  await expect(save).toBeInViewport({ ratio: 1 })
  await expect.poll(() => notHidden(save)).toBe(true)
  await save.click()
  await expect(pane(page).locator('footer p')).toHaveText(
    en.items.editor.note.saved,
  )
  expect(saves).toEqual([{ title: longTitle, payload: { text: longInput } }])
})

test('[web-content-items/R8-S32] At 360x800 the footer stays directly above the tab bar across the width, with the note on its own line over "Save" and "Discard", and no focused field is hidden', async ({
  page,
  playwright,
  baseURL,
  browserName,
  isMobile,
}) => {
  // given the editor view of "Hello" at 360x800 whose textarea the teacher made taller than
  // the window
  await start(page, playwright, baseURL)
  await page.setViewportSize({ width: 360, height: 800 })
  await mockSave(page)
  await page.goto(`${LESSON}?item=i1`)
  const title = pane(page).getByRole('textbox', {
    name: en.items.editor.titleLabel,
  })
  const text = textOf(page)
  await text.fill('Hello [a link](https://example.com)')
  await expect(previewOf(page).getByRole('link')).toBeVisible()
  await text.evaluate((el: HTMLTextAreaElement) => (el.rows = 60))
  const footer = pane(page).locator('footer')
  const save = footer.getByRole('button', {
    name: en.items.editor.save,
    exact: true,
  })
  const discard = footer.getByRole('button', {
    name: en.items.editor.discard,
    exact: true,
  })
  const note = footer.locator('p')
  const bar = page.getByRole('navigation', { name: en.rail.label })

  // when the teacher scrolls the page through the form
  const end = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight,
  )
  for (const at of [0, 400, 800, end]) {
    await page.evaluate((top) => window.scrollTo(0, top), at)
    const where = `at ${at}`
    const [f, t, s, b] = await Promise.all(
      [pane(page).locator('form:has(footer)'), text, footer, bar].map(
        async (locator) => (await locator.boundingBox())!,
      ),
    )
    if (t.y + t.height > b.y) {
      // then the footer stays directly above the tab bar while the textarea passes under it
      expect(s.y + s.height, where).toBeCloseTo(b.y, 0)
      expect(t.y, where).toBeLessThan(s.y)
    } else {
      // and takes its place at the form's end
      expect(s.y + s.height, where).toBeCloseTo(f.y + f.height, 0)
    }
    // across the width of the window, as the tab bar is
    expect(s.x, where).toBeCloseTo(0, 0)
    expect(s.width, where).toBeCloseTo(360, 0)
  }
  // with its divider across the whole footer: the footer's own border, no inset line
  expect(
    await footer.evaluate((el) => [
      getComputedStyle(el).borderTopWidth,
      getComputedStyle(el, '::before').content,
    ]),
  ).toEqual(['1px', 'none'])

  // and the note is on its own line above "Save" and "Discard", which share the width on the
  // column's edges
  const [n, sv, d, t] = await Promise.all(
    [note, save, discard, text].map(
      async (locator) => (await locator.boundingBox())!,
    ),
  )
  expect(n.y + n.height).toBeLessThanOrEqual(sv.y)
  expect(Math.abs(sv.y - d.y)).toBeLessThan(1)
  expect(sv.width).toBeCloseTo(d.width, 0)
  expect(sv.x).toBeCloseTo(t.x, 0)
  expect(d.x + d.width).toBeCloseTo(t.x + t.width, 0)
  expect(n.x).toBeCloseTo(t.x, 0)
  expect(d.x - (sv.x + sv.width)).toBeCloseTo(12, 0)

  // and focus moved into the Title field and the textarea is never entirely hidden behind the
  // footer or the tab bar
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await title.focus()
  await expect.poll(() => notHidden(title)).toBe(true)
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await text.focus()
  await expect.poll(() => notHidden(text)).toBe(true)
  expect(await noSideScroll(page)).toBeLessThanOrEqual(0)

  // and by keyboard every control is shown as it takes focus: Title, Text, Save, Discard and
  // the link in the box; where the footer sticks, "Save" takes focus without moving the page
  test.skip(browserName === 'webkit' && isMobile, SKIP_WEBKIT_PHONE)
  await page.evaluate(() => window.scrollTo(0, 0))
  await title.focus()
  const controls = [
    title,
    text,
    save,
    discard,
    ...settingsStops(pane(page), { autoChecked: false }),
    previewOf(page).getByRole('link'),
  ]
  for (const [index, control] of controls.entries()) {
    if (index > 0) {
      const before = await page.evaluate(() => window.scrollY)
      await page.keyboard.press(tabKey(browserName))
      await expect(control, `${index}`).toBeFocused()
      if (control === save) {
        expect(await page.evaluate(() => window.scrollY)).toBe(before)
      }
    }
    await expect.poll(() => notHidden(control), `${index}`).toBe(true)
  }
})

test('[web-content-items/R8-S32] At 360x640 in Russian the conflict and the gone banner sit in the flow above the sticky footer, which keeps its two lines, and the textarea stays reachable and copyable', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the editor view of "Hello" at 360x640 in Russian with its text changed, the PATCH
  // answering 409 VERSION_CONFLICT, and in a second run 404 NOT_FOUND
  await start(page, playwright, baseURL, {}, 'ru')
  await page.setViewportSize({ width: 360, height: 640 })
  let answer: 409 | 404 = 409
  await page.route(`${itemsUrl('p1')}/*`, (route) =>
    route.request().method() !== 'PATCH'
      ? route.fallback()
      : route.fulfill(
          answer === 409
            ? problemOf(409, 'VERSION_CONFLICT')
            : problemOf(404, 'NOT_FOUND'),
        ),
  )
  for (const run of [409, 404] as const) {
    answer = run
    // (the first run's typed text is left through the browser's own question)
    if (run === 404) page.once('dialog', (question) => void question.accept())
    await page.goto(`${LESSON}?item=i1`)
    const editor = page.getByRole('region', { name: ru.items.editor.label })
    const text = editor.getByRole('textbox', {
      name: ru.items.theory.textLabel,
      exact: true,
    })
    const typed = `Hello!\n\n${'Строка текста.\n'.repeat(30)}`
    await text.fill(typed)
    const footer = editor.locator('footer')
    const idle = (await footer.boundingBox())!

    // when the teacher presses «Сохранить»
    await editor
      .getByRole('button', { name: ru.items.editor.save, exact: true })
      .click()

    // then the banner is not inside the sticky footer but in the flow directly above it,
    // after the textarea's field, and it is scrolled into view with its buttons
    const banner = editor.getByRole('alert')
    await expect(banner, `${run}`).toHaveText(
      run === 409
        ? ru.items.editor.conflict.message
        : ru.items.editor.gone.message,
    )
    const last = editor.getByRole('button', {
      name:
        run === 409
          ? ru.items.editor.conflict.load
          : ru.items.editor.gone.close,
    })
    await expect(last, `${run}`).toBeVisible()
    await expect(footer.getByRole('alert'), `${run}`).toHaveCount(0)
    const block = banner.locator('..')
    expect(
      await block.evaluate((el) => ({
        before: el.previousElementSibling?.contains(
          document.querySelector('textarea'),
        ),
        after: el.nextElementSibling?.tagName,
      })),
      `${run}`,
    ).toEqual({ before: true, after: 'FOOTER' })
    await expect(block, `${run}`).toBeInViewport({ ratio: 1 })
    await expect.poll(() => notHidden(last), `${run}`).toBe(true)
    const [b, s] = [(await block.boundingBox())!, (await footer.boundingBox())!]
    expect(b.y + b.height, `${run}`).toBeLessThan(s.y)
    // and the sticky footer keeps its two lines: it never grows with the banner (the gone
    // state holds the note only)
    expect(s.height, `${run}`).toBeLessThanOrEqual(idle.height + 0.5)

    // and the textarea can be scrolled to, focused and copied from
    await page.evaluate(() => window.scrollTo(0, 0))
    await text.focus()
    await expect.poll(() => notHidden(text), `${run}`).toBe(true)
    await text.selectText()
    expect(
      await text.evaluate(
        (el: HTMLTextAreaElement) => el.selectionEnd - el.selectionStart,
      ),
      `${run}`,
    ).toBe(typed.length)
    expect(await noSideScroll(page), `${run}`).toBeLessThanOrEqual(0)
  }
})

test('[web-content-items/R14-S6] On phones no skip link is on the outline or the editor view', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the lesson page at 360 CSS px
  await start(page, playwright, baseURL)
  const links = page.getByRole('link', { name: en.items.editor.skip })

  // when the outline is shown, an item is open by a tap, and a deep link is opened
  await page.goto(LESSON)
  await expect(rowsOf(page)).toHaveCount(2)
  await expect(links).toHaveCount(0)
  await rowsOf(page).nth(1).click()
  await expect(page).toHaveURL(/\?item=i2$/)
  await expect(page.getByRole('heading', { level: 2 })).toBeFocused()

  // then no page holds the link, and the row's list item holds only its button
  await expect(links).toHaveCount(0)
  await page.goto(`${LESSON}?item=i2`)
  await expect(page.getByRole('heading', { level: 2 })).toBeVisible()
  await expect(links).toHaveCount(0)
  await backButton(page).click()
  await expect(rowsOf(page)).toHaveCount(2)
  await expect(links).toHaveCount(0)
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

test('[web-content-items/R11-S7] At 360 the gap-fill row shows the icon, "Gaps" and the wrapped text, and opens its editor', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a part with a theory item and a gap-fill item, at 360 CSS px, UI language en
  const gapFill = {
    ...item('i2', '', 2),
    type: 'gap-fill',
    payload: {
      segments: [
        { type: 'text', text: 'I have a ' },
        { type: 'gap', answers: ['kitty'] },
        {
          type: 'text',
          text: ' to school every single day of the week, even on holidays.',
        },
      ],
    },
  }
  await start(page, playwright, baseURL, {
    items: [item('i1', 'Hello, my name is Anna.', 1), gapFill],
  })
  await page.goto(LESSON)
  await expect(rowsOf(page)).toHaveCount(2)

  // then the row has the icon, the short name and the text, wrapped and never clamped
  const row = rowsOf(page).nth(1)
  await expect(row.locator('svg')).toHaveCount(1)
  await expectGapRow(
    page,
    row,
    'Gaps, I have a ___ to school every single day of the week, even on holidays.',
    en.items.types.gapFill.short,
  )

  // and the row opens the editor, headed "Gap fill"
  await row.click()
  await expect(page).toHaveURL(/\?item=i2$/)
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(
    en.items.types.gapFill.full,
  )
})

test('[web-content-items/R8-S18] A click on "Try again" after a conflict whose list request failed ends with focus on "Save again"', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given B open, saved elsewhere meanwhile: its Save answers 409 and the list request 500
  await start(page, playwright, baseURL)
  let rows = [
    item('i1', 'Item A', 1),
    { ...item('i2', 'Hello', 2, 'Greetings'), version: 3 },
  ]
  let conflicted = false
  let lists = 0
  let answer: () => void = () => undefined
  const held = new Promise<void>((resolve) => {
    answer = resolve
  })
  const items = '**/api/teacher/courses/c1/lessons/l1/parts/p1/items'
  await page.route(items, async (route) => {
    if (!conflicted) return route.fulfill({ json: rows })
    if (++lists === 1) {
      return route.fulfill({
        status: 500,
        contentType: 'application/problem+json',
        body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
      })
    }
    await held
    await route.fulfill({ json: rows })
  })
  await page.route(`${items}/i2`, async (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    conflicted = true
    rows = [rows[0], { ...item('i2', 'Hello there', 2, 'Welcome'), version: 4 }]
    await route.fulfill({
      status: 409,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 409, code: 'VERSION_CONFLICT' }),
    })
  })
  await page.goto(`${LESSON}?item=i2`)
  const editor = page.getByRole('region', { name: en.items.editor.label })
  const text = editor.getByRole('textbox', {
    name: en.items.theory.textLabel,
    exact: true,
  })
  await text.fill('Hello!')
  await editor
    .getByRole('button', { name: en.items.editor.save, exact: true })
    .click()
  const banner = editor.getByRole('alert')
  await expect(banner).toContainText(en.items.editor.conflict.reloadFailed)

  // when "Try again" is clicked with the mouse and the list then answers
  const tryAgain = editor.getByRole('button', { name: en.ui.tryAgain })
  await tryAgain.click()
  await expect.poll(() => lists).toBe(2)
  answer()

  // then "Save again" has focus and the typed text stays
  const saveAgain = editor.getByRole('button', {
    name: en.items.editor.conflict.saveAgain,
  })
  await expect(saveAgain).toBeFocused()
  await expect(banner).toContainText(en.items.editor.conflict.message)
  await expect(text).toHaveValue('Hello!')
})
