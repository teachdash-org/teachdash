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
import { expectNoSideScroll, notHidden } from './studentSetup'

// The teacher's homework page and its two dialogs on phones, at 200% zoom and by keyboard
// (web-homework R6-S3 to S5). The homework endpoints are mocked: the long texts and the mix of
// statuses are what is looked at, and the other specs run against the real backend.

// 60 Cyrillic letters without a space.
const long = (letter: string) => letter.repeat(60)
const STUDENT = long('Ж')
const TITLE = long('Ш')
const ITEM = long('Щ')
const LESSON = long('Ю')
const PATH = '/teacher/courses/c1/students/s1/homework'

type Row = { id: string; title: string; status: string }

const entry = ({ id, title, status }: Row) => ({
  id,
  title,
  dueDate: '2026-03-20',
  status,
  itemCount: 12,
  createdAt: '2026-03-01T10:00:00Z',
})

const items = (count: number, title: string, lesson: string) =>
  Array.from({ length: count }, (_, index) => ({
    itemId: `i${index + 1}`,
    lessonId: 'l1',
    lessonTitle: lesson,
    type: 'gap-fill',
    title: `${title}${index === 0 ? '' : ` ${index + 1}`}`,
    state: 'open',
  }))

async function open(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  options: {
    lang: 'en' | 'ru'
    size: { width: number; height: number }
    rows: Row[]
    student?: string
    items: ReturnType<typeof items>
  },
) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  let rows = options.rows
  await page.route(/\/api\/teacher\/courses\/c1(\/|\?|$)/, async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace(
      '/api/teacher/courses/c1',
      '',
    )
    const id = /\/homework\/([^/]+)/.exec(path)?.[1]
    if (path === '') {
      return route.fulfill({
        json: {
          id: 'c1',
          title: 'English B1',
          instructionLanguage: 'ru',
          targetLanguage: 'en',
        },
      })
    }
    if (path === '/students') {
      return route.fulfill({
        json: [
          {
            id: 's1',
            name: options.student ?? 'Anna Smith',
            assignedAt: '2026-03-01T10:00:00Z',
          },
        ],
      })
    }
    const removed = /\/items\/([^/]+)/.exec(path)?.[1]
    if (request.method() === 'DELETE' && removed === undefined) {
      rows = rows.filter((row) => row.id !== id)
      return route.fulfill({ status: 204 })
    }
    if (id) {
      const row = rows.find((one) => one.id === id)!
      return route.fulfill({
        json: {
          id: row.id,
          title: row.title,
          instruction: 'Do both',
          dueDate: '2026-03-20',
          status: row.status,
          items: options.items.filter((item) => item.itemId !== removed),
        },
      })
    }
    return route.fulfill({ json: rows.map(entry) })
  })
  await page.setViewportSize(options.size)
  if (options.lang === 'ru') await chooseLanguage(page, 'ru')
  await page.goto(PATH)
  await expect(page.getByRole('table')).toBeVisible()
}

// A text shown whole: inside the window's width and not cut by its own box.
async function expectWhole(page: Page, locator: Locator, where: string) {
  const box = (await locator.boundingBox())!
  expect(box.x, `${where}: left`).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width, `${where}: right`).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  )
  expect(
    await locator.evaluate(
      (node) =>
        node.scrollWidth <= node.clientWidth ||
        getComputedStyle(node).display === 'inline',
    ),
    `${where}: not cut`,
  ).toBe(true)
}

async function expectDialogFits(page: Page, dialog: Locator, where: string) {
  await expectNoSideScroll(page, where)
  expect(
    await dialog.evaluate((node) => node.scrollWidth - node.clientWidth),
    `${where}: the dialog has no horizontal scroll`,
  ).toBeLessThanOrEqual(0)
  const box = (await dialog.boundingBox())!
  expect(box.x, `${where}: left`).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width, `${where}: right`).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  )
}

// The safe choice above the other one, both as wide as the column.
async function expectStacked(first: Locator, second: Locator, where: string) {
  const top = (await first.boundingBox())!
  const bottom = (await second.boundingBox())!
  expect(bottom.y, `${where}: stacked`).toBeGreaterThanOrEqual(
    top.y + top.height,
  )
  expect(bottom.x, `${where}: one column`).toBeCloseTo(top.x, 0)
  expect(bottom.width, `${where}: one column`).toBeCloseTo(top.width, 0)
}

const sizes = [
  { name: '360', width: 360, height: 740 },
  { name: '320', width: 320, height: 640 },
  // 200% zoom of a 1280x800 window leaves 640x400 CSS px
  { name: '200% zoom', width: 640, height: 400 },
]

for (const lang of ['en', 'ru'] as const) {
  for (const size of sizes) {
    test(`[web-homework/R6-S3] Long text fits a phone screen and 200% zoom (${lang}, ${size.name})`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      const h = (lang === 'ru' ? ru : en).teacherHomework
      const where = `${lang} ${size.name}`
      await open(page, playwright, baseURL, {
        lang,
        size,
        student: STUDENT,
        rows: [
          { id: 'h1', title: TITLE, status: 'new' },
          { id: 'h2', title: 'Week 2', status: 'on review' },
          { id: 'h3', title: TITLE.toLowerCase(), status: 'new' },
        ],
        items: items(12, ITEM, LESSON),
      })

      // the list: nothing cut, no side scroll
      await expectNoSideScroll(page, `${where}: list`)
      const h1 = page.getByRole('heading', { level: 1 })
      await expect(h1).toContainText(STUDENT)
      await expectWhole(page, h1, `${where}: h1`)
      const rows = page.getByRole('table').getByRole('row')
      await expect(rows).toHaveCount(4)
      await expectWhole(
        page,
        page.getByText(TITLE, { exact: true }),
        `${where}: title`,
      )
      await expectWhole(page, page.getByText(h.locked), `${where}: locked line`)

      // a narrow row: title and status, then due line and count, then the actions
      const row = rows.nth(1)
      const box = async (locator: Locator) => (await locator.boundingBox())!
      const cells = row.getByRole('cell')
      const title = await box(cells.nth(0))
      const status = await box(cells.nth(1))
      const count = await box(cells.nth(2))
      const actions = await box(cells.nth(3))
      const due = await box(row.getByText(/20/).first())
      expect(status.x, `${where}: status at the end`).toBeGreaterThan(title.x)
      expect(count.y, `${where}: count below status`).toBeGreaterThanOrEqual(
        status.y + status.height - 1,
      )
      expect(due.y, `${where}: due below status`).toBeGreaterThanOrEqual(
        status.y + status.height - 1,
      )
      expect(actions.y, `${where}: actions below`).toBeGreaterThanOrEqual(
        Math.max(title.y + title.height, count.y + count.height) - 1,
      )

      // the last row is reachable above the tab bar
      const last = rows.nth(3).getByRole('button').last()
      await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      )
      await expect.poll(() => notHidden(last)).toBe(true)
      const bar = await box(
        page.getByRole('navigation', {
          name: (lang === 'ru' ? ru : en).rail.label,
        }),
      )
      const button = await box(last)
      expect(
        button.y + button.height,
        `${where}: last row above the tab bar`,
      ).toBeLessThanOrEqual(bar.y)

      // the edit dialog, scrolled to its end
      await rows.nth(1).getByRole('button').first().click()
      const edit = page.getByRole('dialog', { name: h.editDialog.title })
      await expect(edit.getByRole('listitem')).toHaveCount(12)
      await expectDialogFits(page, edit, `${where}: edit dialog`)
      await expectWhole(
        page,
        edit.getByText(LESSON).first(),
        `${where}: lesson title`,
      )
      await expectWhole(
        page,
        edit.getByText(ITEM).first(),
        `${where}: item title`,
      )
      expect(
        await edit.evaluate((node) => node.scrollHeight > node.clientHeight),
        `${where}: the dialog scrolls inside itself`,
      ).toBe(true)
      const cancel = edit.getByRole('button', { name: h.editDialog.cancel })
      const save = edit.getByRole('button', { name: h.editDialog.save })
      await save.scrollIntoViewIfNeeded()
      await expect(save).toBeInViewport({ ratio: 1 })
      await expectStacked(cancel, save, `${where}: edit buttons`)
      await expectDialogFits(page, edit, `${where}: edit dialog at its end`)
      await cancel.click()
      await expect(edit).toBeHidden()

      // the delete dialog, titled with the long title
      await rows.nth(1).getByRole('button').last().click()
      const remove = page.getByRole('dialog')
      await expectDialogFits(page, remove, `${where}: delete dialog`)
      await expectWhole(
        page,
        remove.getByRole('heading'),
        `${where}: delete title`,
      )
      const keep = remove.getByRole('button', { name: h.deleteDialog.keep })
      const confirm = remove.getByRole('button', {
        name: h.deleteDialog.confirm,
      })
      await confirm.scrollIntoViewIfNeeded()
      await expect(confirm).toBeInViewport({ ratio: 1 })
      await expectStacked(keep, confirm, `${where}: delete buttons`)
    })
  }
}

const threeRows: Row[] = [
  { id: 'h1', title: 'Week 1', status: 'new' },
  { id: 'h2', title: 'Week 2', status: 'on review' },
  { id: 'h3', title: 'Week 3', status: 'new' },
]

// What has the focus: its accessible name, and whether it sits in the rail or tab bar.
function focused(page: Page) {
  return page.evaluate(() => {
    const element = document.activeElement as HTMLElement | null
    if (!element || element === document.body) return undefined
    const label = (element as HTMLInputElement).labels?.[0]?.textContent
    const style = getComputedStyle(element)
    return {
      name:
        element.getAttribute('aria-label') ??
        label ??
        element.textContent?.trim() ??
        '',
      inNav: element.closest('nav') !== null,
      inDialog: element.closest('dialog') !== null,
      outline:
        style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0,
    }
  })
}

const rowStops = [
  'Week 1',
  'Edit: Week 1',
  'Delete: Week 1',
  'Week 2',
  'Week 3',
  'Edit: Week 3',
  'Delete: Week 3',
]

for (const layout of [
  { name: 'wide', width: 1280, height: 800 },
  { name: 'narrow', width: 390, height: 844 },
]) {
  test(`[web-homework/R6-S4] The list works by keyboard (${layout.name})`, async ({
    page,
    playwright,
    baseURL,
    browserName,
  }) => {
    const h = en.teacherHomework
    await open(page, playwright, baseURL, {
      lang: 'en',
      size: layout,
      rows: threeRows,
      items: items(2, 'Fill the gaps', 'Greetings'),
    })
    const tab = tabKey(browserName)

    // the whole order, from the first control of the page
    await page.evaluate(() =>
      (
        document.querySelector('a[href], button') as HTMLElement | null
      )?.focus(),
    )
    const stops = [(await focused(page))!]
    for (let step = 0; step < 20; step++) {
      await page.keyboard.press(tab)
      const next = await focused(page)
      // past the last control the browser's own chrome takes the focus
      if (!next || next.name === stops[0].name) break
      expect(next.outline, `outline on ${next.name}`).toBe(true)
      stops.push(next)
    }
    const names = stops.map((stop) => stop.name)
    const first = names.indexOf(rowStops[0])
    const trail = names.join(' > ')
    const after = first + rowStops.length
    expect(names.slice(first, after), trail).toEqual(rowStops)
    expect(
      names.filter((name) => /Week/.test(name)),
      `the locked row's only stop is its title: ${trail}`,
    ).toEqual(rowStops)
    const back = names[first - 1]
    if (layout.name === 'wide') {
      // the rail, then the back link, then the rows
      expect(back, trail).toBe('Back: Anna Smith')
      expect(stops[first - 1].inNav, trail).toBe(false)
      expect(
        stops.slice(0, first - 1).some((stop) => stop.inNav),
        trail,
      ).toBe(true)
      expect(
        stops.slice(after).some((stop) => stop.inNav),
        trail,
      ).toBe(false)
    } else {
      // the title bar's back button, the rows, then the tab bar
      expect(back, trail).toBe('Back: Anna Smith')
      await expect(
        page.getByRole('button', { name: back, exact: true }),
      ).toBeVisible()
      expect(
        stops.slice(0, first).some((stop) => stop.inNav),
        trail,
      ).toBe(false)
      expect(stops[after]?.inNav, trail).toBe(true)
    }

    // Enter and Space open both dialogs
    for (const [button, dialog] of [
      ['Edit: Week 1', page.getByRole('dialog', { name: h.editDialog.title })],
      ['Delete: Week 1', page.getByRole('dialog', { name: 'Delete Week 1?' })],
    ] as const) {
      for (const key of ['Enter', ' ']) {
        const opener = page.getByRole('button', { name: button })
        await opener.focus()
        await page.keyboard.press(key)
        await expect(dialog).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(dialog).toBeHidden()
        await expect(opener).toBeFocused()
      }
    }

    // Enter on a title link opens that homework's page
    await page.route(`**/api/${PATH.slice(1)}/h1`, (route) =>
      route.fulfill({
        json: {
          id: 'h1',
          title: 'Week 1',
          instruction: 'Do both',
          dueDate: '2026-03-20',
          status: 'new',
          createdAt: '2026-03-01T10:00:00Z',
          reviewComment: null,
          reviewCommentAt: null,
          items: items(2, 'Fill the gaps', 'Greetings').map((item) => ({
            ...item,
            state: 'todo',
            answer: null,
          })),
        },
      }),
    )
    await page.getByRole('link', { name: 'Week 1', exact: true }).focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(new RegExp(`${PATH}/h1$`))
    await expect(
      page.getByRole('heading', { level: 1, name: 'Week 1' }),
    ).toBeVisible()
    await expect(
      page.getByRole('heading', { level: 2, name: '1. Fill the gaps' }),
    ).toBeVisible()
  })
}

test('[web-homework/R6-S5] The dialogs work by keyboard', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  const d = en.teacherHomework.editDialog
  await open(page, playwright, baseURL, {
    lang: 'en',
    size: { width: 1280, height: 800 },
    rows: threeRows,
    items: items(2, 'Fill the gaps', 'Greetings'),
  })
  const tab = tabKey(browserName)
  const back = `Shift+${tab}`

  // Tabs from the close button until `last`; a date input's own stops count once.
  async function order(last: string) {
    const names = [(await focused(page))!.name]
    for (let step = 0; step < 20 && names.at(-1) !== last; step++) {
      await page.keyboard.press(tab)
      const next = (await focused(page))!
      expect(next.inDialog, `${next.name} is in the dialog`).toBe(true)
      if (next.name === names.at(-1)) continue
      // WebKit draws no outline on a date input, which marks its own parts
      if (!(
        browserName === 'webkit' && next.name === en.homeworkDialog.dueLabel
      )) {
        expect(next.outline, `outline on ${next.name}`).toBe(true)
      }
      names.push(next.name)
    }
    return names
  }
  // Past the last control no element outside the dialog takes the focus.
  async function staysInside() {
    await page.keyboard.press(tab)
    const next = await focused(page)
    expect(next === undefined || next.inDialog).toBe(true)
  }

  // the edit dialog
  await page.getByRole('button', { name: 'Edit: Week 1' }).focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  const title = dialog.getByRole('textbox', {
    name: en.homeworkDialog.titleLabel,
  })
  await expect(title).toBeFocused()
  await page.keyboard.press(back)
  const remove = (number: number) =>
    `Remove item ${number}: Gap fill, Fill the gaps${number === 1 ? '' : ` ${number}`}`
  expect(await order(d.save)).toEqual([
    en.ui.closeDialog,
    en.homeworkDialog.titleLabel,
    en.homeworkDialog.instructionLabel,
    en.homeworkDialog.dueLabel,
    remove(1),
    remove(2),
    d.cancel,
    d.save,
  ])
  await staysInside()

  // mark the first item: the button keeps the focus as "Undo", and save
  await dialog.getByRole('button', { name: remove(1) }).focus()
  await page.keyboard.press('Enter')
  const undo = dialog.getByRole('button', { name: /^Undo removal of item 1:/ })
  await expect(undo).toBeFocused()
  await dialog.getByRole('button', { name: d.save }).focus()
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'Edit: Week 1' })).toBeFocused()

  // the delete dialog
  await page.getByRole('button', { name: 'Delete: Week 1' }).focus()
  await page.keyboard.press('Enter')
  const d2 = en.teacherHomework.deleteDialog
  await expect(dialog.getByRole('button', { name: d2.keep })).toBeFocused()
  await page.keyboard.press(back)
  expect(await order(d2.confirm)).toEqual([
    en.ui.closeDialog,
    d2.keep,
    d2.confirm,
  ])
  await staysInside()
  await dialog.getByRole('button', { name: d2.confirm }).focus()
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'Edit: Week 3' })).toBeFocused()
})
