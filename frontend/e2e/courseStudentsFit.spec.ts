import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi } from './accounts'
import { settle } from './layout'

// The date strings of the section are formatted in the browser zone.
test.use({ timezoneId: 'UTC' })

type Person = { id: string; name: string; assignedAt?: string }

type Backend = {
  assigned: Person[]
  offered: Person[]
  lessons: string[]
  studentsStatus: number
  offeredStatus: number
  // the answer of the next PUT / DELETE; the others succeed
  putStatus: number
  deleteStatus: number
  // a request waits for this promise when set
  gate?: Promise<void>
}

const LONG = 'Щ'.repeat(60)
const LONG_OTHER = 'Ю'.repeat(60)

function backend(init: Partial<Backend> = {}): Backend {
  return {
    assigned: [],
    offered: [],
    lessons: ['Greetings', 'Short'],
    studentsStatus: 200,
    offeredStatus: 200,
    putStatus: 204,
    deleteStatus: 204,
    ...init,
  }
}

const problem = (status: number) => ({
  status,
  contentType: 'application/problem+json',
  body: JSON.stringify({ status, code: status === 404 ? 'NOT_FOUND' : 'X' }),
})

async function mockBackend(page: Page, state: Backend) {
  await page.route('**/api/teacher/courses/c1/students', async (route) => {
    if (state.studentsStatus !== 200) {
      await route.fulfill(problem(state.studentsStatus))
      return
    }
    await route.fulfill({ json: state.assigned })
  })
  await page.route('**/api/teacher/courses/c1/students/*', async (route) => {
    const method = route.request().method()
    const id = new URL(route.request().url()).pathname.split('/').pop()!
    await state.gate
    const status = method === 'PUT' ? state.putStatus : state.deleteStatus
    if (status === 204 && method === 'PUT') {
      const found = state.offered.find((item) => item.id === id)
      if (found) {
        state.assigned.push({ ...found, assignedAt: '2026-12-05T10:00:00Z' })
        state.offered = state.offered.filter((item) => item.id !== id)
      }
    }
    if (status === 204 && method === 'DELETE') {
      state.assigned = state.assigned.filter((item) => item.id !== id)
    }
    if (status === 404) {
      state.offered = state.offered.filter((item) => item.id !== id)
      state.assigned = state.assigned.filter((item) => item.id !== id)
    }
    await route.fulfill(status === 204 ? { status } : problem(status))
  })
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
      json: state.lessons.map((title, index) => ({
        id: `l${index + 1}`,
        title,
        position: index + 1,
      })),
    }),
  )
  await page.route('**/api/teacher/students?*', (route) =>
    state.offeredStatus !== 200
      ? route.fulfill(problem(state.offeredStatus))
      : route.fulfill({
          json: {
            items: [...state.assigned, ...state.offered].map((item) => ({
              id: item.id,
              name: item.name,
              email: `${item.id}@example.com`,
              timeZone: 'UTC',
            })),
            total: state.assigned.length + state.offered.length,
          },
        }),
  )
}

async function horizontalOverflow(page: Page) {
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )
}

// The dialog stays inside the viewport and does not scroll sideways.
async function expectDialogFits(page: Page, where: string) {
  const dialog = page.getByRole('dialog')
  const viewport = page.viewportSize()!
  const box = (await dialog.boundingBox())!
  expect(box.x, `${where}: left`).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width, `${where}: right`).toBeLessThanOrEqual(
    viewport.width,
  )
  expect(box.y + box.height, `${where}: bottom`).toBeLessThanOrEqual(
    viewport.height,
  )
  expect(
    await horizontalOverflow(page),
    `${where}: page scroll`,
  ).toBeLessThanOrEqual(0)
  expect(
    await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth),
    `${where}: dialog scroll width`,
  ).toBe(true)
}

// The first button sits above the second, and they do not overlap.
async function expectStacked(page: Page, first: string, second: string) {
  const dialog = page.getByRole('dialog')
  const upper = (await dialog
    .getByRole('button', { name: first, exact: true })
    .boundingBox())!
  const lower = (await dialog
    .getByRole('button', { name: second, exact: true })
    .boundingBox())!
  expect(lower.y).toBeGreaterThanOrEqual(upper.y + upper.height)
}

// A text shown whole: inside the viewport and not cut by its own box.
async function expectWhole(
  page: Page,
  locator: ReturnType<Page['locator']>,
  where: string,
) {
  const box = (await locator.boundingBox())!
  expect(box.x, `${where}: left`).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width, `${where}: right`).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  )
  expect(
    await locator.evaluate((node) => node.scrollWidth <= node.clientWidth),
    `${where}: not cut`,
  ).toBe(true)
}

// Neither the visible text nor an accessible label holds a Latin letter. A course level code
// is data, not interface text.
async function expectNoLatin(
  locator: ReturnType<Page['locator']>,
  where: string,
) {
  const text = await locator.evaluate((root) =>
    [
      (root as HTMLElement).innerText,
      ...[root, ...root.querySelectorAll('[aria-label]')].map(
        (node) => node.getAttribute('aria-label') ?? '',
      ),
    ].join('\n'),
  )
  expect(text.replaceAll('B1', ''), where).not.toMatch(/\p{Script=Latin}/u)
}

async function openCourse(page: Page, lang: 'en' | 'ru') {
  if (lang === 'ru') await chooseLanguage(page, 'ru')
  await page.goto('/teacher/courses/c1')
}

const copyOf = (lang: 'en' | 'ru') => (lang === 'ru' ? ru : en)

test('[web-course-students/R1-S1] The student names are as light as the lesson titles', async ({
  page,
  playwright,
  baseURL,
}) => {
  const state = backend({
    assigned: [
      { id: 's1', name: 'Anna Smith', assignedAt: '2026-12-01T10:00:00Z' },
    ],
  })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockBackend(page, state)
  await openCourse(page, 'en')

  await expect(page.getByRole('link', { name: 'Anna Smith' })).toHaveCSS(
    'font-weight',
    '400',
  )
  await expect(page.getByRole('link', { name: 'Greetings' })).toHaveCSS(
    'font-weight',
    '400',
  )
})

test('[web-course-students/R2-S1] The section and dialogs read in Russian', async ({
  page,
  playwright,
  baseURL,
}) => {
  const c = ru.courseStudents
  const anna = {
    id: 's1',
    name: 'Анна Иванова',
    assignedAt: '2026-12-01T10:00:00Z',
  }
  const boris = {
    id: 's2',
    name: 'Борис Петров',
    assignedAt: '2026-12-03T10:00:00Z',
  }
  const vera = { id: 's3', name: 'Вера Сидорова' }
  const gleb = { id: 's4', name: 'Глеб Орлов' }
  const state = backend({
    assigned: [anna, boris],
    offered: [vera, gleb],
    lessons: ['Приветствие', 'Числа'],
  })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockBackend(page, state)
  await page.route('**/api/teacher/courses/c1', (route) =>
    route.fulfill({
      json: {
        id: 'c1',
        title: 'Английский B1',
        instructionLanguage: 'en',
        targetLanguage: null,
      },
    }),
  )
  await page.setViewportSize({ width: 1280, height: 900 })
  await openCourse(page, 'ru')

  await expect(
    page.getByRole('heading', { level: 2, name: c.title }),
  ).toBeVisible()
  const table = page.getByRole('table', { name: c.tableLabel })
  await expect(table).toBeVisible()
  await expect(
    table.getByRole('columnheader', { name: c.columns.name }),
  ).toHaveCount(1)
  await expect(
    table.getByRole('columnheader', { name: c.columns.actions }),
  ).toHaveCount(1)
  await expect(
    table.getByText(/Дата прикрепления: 1\sдекабря\s2026\sг\./),
  ).toBeVisible()
  await expect(
    table.getByText(/Дата прикрепления: 3\sдекабря\s2026\sг\./),
  ).toBeVisible()
  await expect(
    table.getByRole('button', { name: `${c.unassign.action}: Анна Иванова` }),
  ).toHaveText(c.unassign.action)
  const main = page.locator('main')
  await expectNoLatin(main, 'loaded table')

  // the assign dialog: the field error, a held assign, a 404 on the assign
  await page.getByRole('button', { name: c.assign }).click()
  const dialog = page.getByRole('dialog', { name: c.assignDialog.title })
  const select = dialog.getByLabel(c.assignDialog.field)
  await expect(select).toBeVisible()
  await expect(select.locator('option').first()).toHaveText(
    c.assignDialog.placeholder,
  )
  await expectNoLatin(dialog, 'assign dialog')
  await dialog.getByRole('button', { name: c.assignDialog.submit }).click()
  await expect(dialog.getByText(c.assignDialog.required)).toBeVisible()
  await expect(
    dialog.getByRole('button', { name: c.assignDialog.cancel }),
  ).toBeVisible()
  await expectNoLatin(dialog, 'assign dialog with the field error')

  state.putStatus = 404
  await select.selectOption({ label: 'Глеб Орлов' })
  await dialog.getByRole('button', { name: c.assignDialog.submit }).click()
  await expect(dialog.getByText(c.assignDialog.gone)).toBeVisible()
  await expectNoLatin(dialog, 'assign dialog, student gone')

  let release: () => void = () => undefined
  state.gate = new Promise<void>((resolve) => {
    release = resolve
  })
  state.putStatus = 204
  await select.selectOption({ label: 'Вера Сидорова' })
  await dialog.getByRole('button', { name: c.assignDialog.submit }).click()
  await expect(
    dialog.getByRole('button', { name: c.assignDialog.submitting }),
  ).toBeVisible()
  await expectNoLatin(dialog, 'busy assign dialog')
  state.gate = undefined
  release()
  await expect(dialog).toHaveCount(0)
  await expect(
    page.getByText('Ученик прикреплён к курсу: Вера Сидорова.'),
  ).toBeVisible()
  await expectNoLatin(main, 'status after the assign')

  // the unassign dialog: held, then a 404, then the plain unassign
  await table
    .getByRole('button', { name: `${c.unassign.action}: Анна Иванова` })
    .click()
  const unassign = page.getByRole('dialog', {
    name: 'Открепить ученика: Анна Иванова?',
  })
  await expect(unassign.getByText(c.unassign.body)).toBeVisible()
  await expect(
    unassign.getByText(
      'Ученик больше не будет видеть курс. Его доступ к урокам и ответы в этом курсе вместе с файлами ответов будут удалены. Если снова прикрепить ученика к курсу, ничего из удалённого не вернётся, и все уроки будут закрыты.',
    ),
  ).toBeVisible()
  await expect(
    unassign.getByRole('button', { name: c.unassign.keep }),
  ).toBeVisible()
  await expectNoLatin(unassign, 'unassign dialog')
  state.gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await unassign.getByRole('button', { name: c.unassign.confirm }).click()
  await expect(
    unassign.getByRole('button', { name: c.unassign.confirming }),
  ).toBeVisible()
  await expectNoLatin(unassign, 'busy unassign dialog')
  state.gate = undefined
  release()
  await expect(unassign).toHaveCount(0)
  await expect(
    page.getByText('Ученик откреплён от курса: Анна Иванова.'),
  ).toBeVisible()
  await expectNoLatin(main, 'status after the unassign')

  state.deleteStatus = 404
  await table
    .getByRole('button', { name: `${c.unassign.action}: Борис Петров` })
    .click()
  await page.getByRole('button', { name: c.unassign.confirm }).click()
  await expect(page.getByText(c.errors.notAssigned)).toBeVisible()
  await expect(table.getByText('Борис Петров')).toHaveCount(0)
  await expectNoLatin(main, 'status after the unassign 404')

  // the all-assigned and the empty states of the dialog
  state.offered = []
  await page.getByRole('button', { name: c.assign }).click()
  const all = page.getByRole('dialog', { name: c.assignDialog.title })
  await expect(all.getByText(c.assignDialog.allAssigned)).toBeVisible()
  await expectNoLatin(all, 'all-assigned dialog')
  await all
    .getByRole('button', { name: c.assignDialog.close, exact: true })
    .first()
    .click()
  state.assigned = []
  await page.reload()
  await expect(page.getByText(c.empty)).toBeVisible()
  await expectNoLatin(main, 'empty section')
  await page.getByRole('button', { name: c.assign }).click()
  const none = page.getByRole('dialog', { name: c.assignDialog.title })
  await expect(none.getByText(c.assignDialog.none)).toBeVisible()
  await expect(
    none.getByRole('link', { name: c.assignDialog.toStudents }),
  ).toBeVisible()
  await expectNoLatin(none, 'no-students dialog')
  await page.keyboard.press('Escape')

  // the load errors of the section and of the dialog
  state.offeredStatus = 500
  await page.getByRole('button', { name: c.assign }).click()
  await expect(page.getByText(c.assignDialog.loadFailed)).toBeVisible()
  await expectNoLatin(page.getByRole('dialog'), 'dialog load error')
  await page.keyboard.press('Escape')
  state.studentsStatus = 500
  await page.reload()
  await expect(page.getByText(c.loadFailed)).toBeVisible()
  await expectNoLatin(main, 'section load error')

  // no English is left on the page
  const text = await main.innerText()
  expect(text).not.toContain(en.courseStudents.assign)
  expect(text).not.toContain(en.courseStudents.title)
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-course-students/R2-S2] The section and dialogs fit a phone in ${lang}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const copy = copyOf(lang)
    const c = copy.courseStudents
    const short = { id: 's1', name: 'Ян', assignedAt: '2026-12-02T10:00:00Z' }
    const long = { id: 's2', name: LONG, assignedAt: '2026-12-01T10:00:00Z' }
    const state = backend({
      assigned: [long, short],
      offered: [{ id: 's3', name: LONG_OTHER }],
    })
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
    await mockBackend(page, state)
    await page.setViewportSize({ width: 360, height: 640 })
    await openCourse(page, lang)
    const table = page.getByRole('table', { name: c.tableLabel })
    await expect(table).toBeVisible()
    await settle(page)
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)

    // one column: the h2, the button under it, then each row's name, date and button
    const heading = (await page
      .getByRole('heading', { level: 2, name: c.title })
      .boundingBox())!
    const assign = page.getByRole('button', { name: c.assign })
    const assignBox = (await assign.boundingBox())!
    expect(assignBox.y).toBeGreaterThanOrEqual(heading.y + heading.height)
    expect(assignBox.x + assignBox.width).toBeLessThanOrEqual(360)
    await expectWhole(page, table.getByText(LONG, { exact: true }), 'long name')
    for (const person of [long, short]) {
      const name = (await table
        .getByText(person.name, { exact: true })
        .boundingBox())!
      const date = (await table
        .getByText(c.assignedOn.split('{{date}}')[0].trim())
        .nth(person === long ? 0 : 1)
        .boundingBox())!
      const button = (await table
        .getByRole('button', { name: `${c.unassign.action}: ${person.name}` })
        .boundingBox())!
      expect(date.y, 'date under the name').toBeGreaterThanOrEqual(
        name.y + name.height - 1,
      )
      expect(button.y, 'button under the date').toBeGreaterThanOrEqual(
        date.y + date.height - 1,
      )
      expect(button.x + button.width).toBeLessThanOrEqual(360)
    }

    // the last row is not hidden by the fixed tab bar
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await settle(page)
    const tabBar = (await page
      .getByRole('navigation', { name: copy.rail.label })
      .boundingBox())!
    const last = (await table
      .getByRole('button', { name: `${c.unassign.action}: Ян` })
      .boundingBox())!
    expect(last.y + last.height).toBeLessThanOrEqual(tabBar.y)

    // the assign dialog: plain, with its select, with the field error, after the assign
    await assign.click()
    const dialog = page.getByRole('dialog', { name: c.assignDialog.title })
    const select = dialog.getByLabel(c.assignDialog.field)
    await expect(select).toBeVisible()
    await expectDialogFits(page, `${lang} assign`)
    const selectBox = (await select.boundingBox())!
    const dialogBox = (await dialog.boundingBox())!
    expect(selectBox.x + selectBox.width).toBeLessThanOrEqual(
      dialogBox.x + dialogBox.width,
    )
    // the arrow of the native select is inset like the text: the group space
    const gaps = await select.evaluate((element) => {
      const el = element as HTMLSelectElement
      const style = getComputedStyle(el)
      const box = el.getBoundingClientRect()
      const arrow = el.parentElement!.querySelector('[data-select-arrow] svg')!
      return {
        arrow:
          box.right -
          parseFloat(style.borderRightWidth) -
          arrow.getBoundingClientRect().right,
        text: parseFloat(style.paddingLeft),
      }
    })
    expect(Math.abs(gaps.arrow - gaps.text)).toBeLessThanOrEqual(1)
    expect(Math.abs(gaps.text - 12)).toBeLessThanOrEqual(1)
    await dialog.getByRole('button', { name: c.assignDialog.submit }).click()
    await expect(dialog.getByText(c.assignDialog.required)).toBeVisible()
    await expectDialogFits(page, `${lang} assign with the field error`)
    await expectStacked(page, c.assignDialog.cancel, c.assignDialog.submit)
    await select.selectOption({ label: LONG_OTHER })
    await dialog.getByRole('button', { name: c.assignDialog.submit }).click()
    await expect(dialog).toHaveCount(0)
    const assigned = page.getByText(c.assigned.replace('{{name}}', LONG_OTHER))
    await expect(assigned).toBeVisible()
    await expectWhole(page, assigned, `${lang} status after the assign`)
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)

    // the unassign dialog of the long name and the status after it
    await table
      .getByRole('button', { name: `${c.unassign.action}: ${LONG}` })
      .click()
    const unassign = page.getByRole('dialog')
    await expect(unassign.getByRole('heading')).toHaveText(
      c.unassign.title.replace('{{name}}', LONG),
    )
    await expectWhole(
      page,
      unassign.getByRole('heading'),
      `${lang} unassign title`,
    )
    await expectDialogFits(page, `${lang} unassign`)
    await expectStacked(page, c.unassign.keep, c.unassign.confirm)
    await unassign.getByRole('button', { name: c.unassign.confirm }).click()
    await expect(unassign).toHaveCount(0)
    const status = page.getByText(c.unassigned.replace('{{name}}', LONG))
    await expect(status).toBeVisible()
    await expectWhole(page, status, `${lang} status after the unassign`)
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)

    // the empty and the error states of the section and the dialog
    state.assigned = []
    state.offered = []
    await page.reload()
    await expect(page.getByText(c.empty)).toBeVisible()
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
    await page.getByRole('button', { name: c.assign }).click()
    await expect(page.getByText(c.assignDialog.none)).toBeVisible()
    await expectDialogFits(page, `${lang} none`)
    await page.keyboard.press('Escape')
    state.offeredStatus = 500
    await page.getByRole('button', { name: c.assign }).click()
    await expect(page.getByText(c.assignDialog.loadFailed)).toBeVisible()
    await expectDialogFits(page, `${lang} dialog load error`)
    await page.keyboard.press('Escape')
    state.studentsStatus = 500
    await page.reload()
    await expect(page.getByText(c.loadFailed)).toBeVisible()
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
  })
}

test('[web-course-students/R2-S2] In Russian the single action sits under the name in a main container of 72rem or less, beside it in a wider one', async ({
  page,
  playwright,
  baseURL,
  isMobile,
}) => {
  test.skip(isMobile, 'Sets its own wide viewport')
  const c = ru.courseStudents
  const state = backend({
    assigned: [
      { id: 's1', name: 'Анна Иванова', assignedAt: '2026-12-01T10:00:00Z' },
    ],
  })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockBackend(page, state)
  await page.setViewportSize({ width: 1200, height: 800 })
  await openCourse(page, 'ru')
  const table = page.getByRole('table', { name: c.tableLabel })
  await expect(table).toBeVisible()
  const place = async () => {
    await settle(page)
    const main = await page.evaluate(() => {
      const node = document.querySelector('main')!.parentElement!
      return node.getBoundingClientRect().width / 16
    })
    const name = (await table
      .getByText('Анна Иванова', { exact: true })
      .boundingBox())!
    const button = (await table
      .getByRole('button', { name: `${c.unassign.action}: Анна Иванова` })
      .boundingBox())!
    return { main, name, button }
  }
  const narrow = await place()
  expect(narrow.main).toBeLessThanOrEqual(72)
  expect(narrow.button.y).toBeGreaterThanOrEqual(
    narrow.name.y + narrow.name.height - 1,
  )

  await page.setViewportSize({ width: 1500, height: 800 })
  const wide = await place()
  expect(wide.main).toBeGreaterThan(72)
  expect(wide.button.y).toBeLessThan(wide.name.y + wide.name.height)
  expect(wide.button.x).toBeGreaterThanOrEqual(wide.name.x + wide.name.width)
  await page.setViewportSize({ width: 1200, height: 800 })
  await chooseLanguage(page, 'en')
  const english = await (async () => {
    await settle(page)
    const name = (await page
      .getByRole('table', { name: en.courseStudents.tableLabel })
      .getByText('Анна Иванова', { exact: true })
      .boundingBox())!
    const button = (await page
      .getByRole('button', {
        name: `${en.courseStudents.unassign.action}: Анна Иванова`,
      })
      .boundingBox())!
    return { name, button }
  })()
  expect(english.button.x).toBeGreaterThanOrEqual(
    english.name.x + english.name.width,
  )
})

async function focusedName(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el || el === document.body) return '(none)'
    return el.getAttribute('aria-label') ?? el.textContent?.trim() ?? el.tagName
  })
}

test('[web-course-students/R2-S3] Keyboard order, Escape and focus return', async ({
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
  const c = en.courseStudents
  const state = backend({
    assigned: [
      { id: 's1', name: 'Anna Smith', assignedAt: '2026-12-01T10:00:00Z' },
      { id: 's2', name: 'Boris Ivanov', assignedAt: '2026-12-03T10:00:00Z' },
    ],
    offered: [{ id: 's3', name: 'Vera Stone' }],
  })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockBackend(page, state)
  for (const wide of [true, false]) {
    await page.setViewportSize({ width: wide ? 1280 : 800, height: 900 })
    await page.goto('/teacher/courses/c1')
    await expect(page.getByRole('table', { name: c.tableLabel })).toBeVisible()
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())

    const order: string[] = []
    for (let step = 0; step < 40; step++) {
      await page.keyboard.press('Tab')
      order.push(await focusedName(page))
    }
    const trail = order.join(' | ')
    const lessonRows = [
      'Greetings',
      'Rename: Greetings',
      'Copy: Greetings',
      'Down: Greetings',
      'Delete: Greetings',
      'Short',
      'Rename: Short',
      'Copy: Short',
      'Up: Short',
      'Delete: Short',
    ]
    const addLesson = order.indexOf(en.lessons.add)
    expect(
      order.slice(addLesson + 1, addLesson + 1 + lessonRows.length),
      trail,
    ).toEqual(lessonRows)
    const assign = order.indexOf(c.assign)
    expect(assign, trail).toBe(addLesson + 1 + lessonRows.length)
    expect(order.slice(assign + 1, assign + 5), trail).toEqual([
      'Anna Smith',
      `${c.unassign.action}: Anna Smith`,
      'Boris Ivanov',
      `${c.unassign.action}: Boris Ivanov`,
    ])
    if (!wide) {
      const tabBarItem = order.findIndex(
        (entry, index) => index > assign + 4 && entry.includes(en.rail.courses),
      )
      expect(tabBarItem, trail).toBe(assign + 5)
    }

    // the assign dialog: close control, select, Cancel, Assign; Tab does not leave it
    const opener = page.getByRole('button', { name: c.assign })
    await opener.focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByLabel(c.assignDialog.field)).toBeVisible()
    expect(
      await dialog.evaluate((node) =>
        Array.from(
          node.querySelectorAll<HTMLElement>('button, select, a[href]'),
        )
          .filter((item) => !(item as HTMLButtonElement).disabled)
          .map((item) =>
            item.tagName === 'SELECT'
              ? 'select'
              : (item.getAttribute('aria-label') ?? item.textContent?.trim()),
          ),
      ),
    ).toEqual([
      en.ui.closeDialog,
      'select',
      c.assignDialog.cancel,
      c.assignDialog.submit,
    ])
    for (let step = 0; step < 8; step++) {
      await page.keyboard.press('Tab')
      expect(
        await page.evaluate(
          () =>
            document.activeElement === document.body ||
            document.activeElement?.closest('dialog') !== null,
        ),
      ).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(opener).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(dialog.getByLabel(c.assignDialog.field)).toBeVisible()
    await dialog.getByRole('button', { name: c.assignDialog.cancel }).click()
    await expect(dialog).toBeHidden()
    await expect(opener).toBeFocused()

    // the unassign dialog returns to the Unassign button that opened it
    const unassign = page.getByRole('button', {
      name: `${c.unassign.action}: Boris Ivanov`,
    })
    await unassign.focus()
    await page.keyboard.press('Enter')
    await expect(dialog).toBeVisible()
    for (let step = 0; step < 6; step++) {
      await page.keyboard.press('Tab')
      expect(
        await page.evaluate(
          () =>
            document.activeElement === document.body ||
            document.activeElement?.closest('dialog') !== null,
        ),
      ).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(unassign).toBeFocused()
    await page.keyboard.press('Enter')
    await dialog.getByRole('button', { name: c.unassign.keep }).click()
    await expect(dialog).toBeHidden()
    await expect(unassign).toBeFocused()
  }
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-course-students/R2-S4] The section works at 200% zoom in ${lang}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const c = copyOf(lang).courseStudents
    const state = backend({
      assigned: [
        { id: 's1', name: LONG, assignedAt: '2026-12-01T10:00:00Z' },
        { id: 's2', name: 'Ян', assignedAt: '2026-12-02T10:00:00Z' },
      ],
      offered: [{ id: 's3', name: LONG_OTHER }],
    })
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
    await mockBackend(page, state)
    // 200% zoom of a 1280 px window leaves 640 CSS px; a 1280 px high one leaves 400
    await page.setViewportSize({ width: 640, height: 400 })
    await openCourse(page, lang)
    const table = page.getByRole('table', { name: c.tableLabel })
    await expect(table).toBeVisible()
    await settle(page)
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
    await expectWhole(page, table.getByText(LONG, { exact: true }), 'long name')
    for (const button of await table.getByRole('button').all()) {
      const box = (await button.boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(640)
    }
    for (const opener of [
      page.getByRole('button', { name: c.assign }),
      page.getByRole('button', { name: `${c.unassign.action}: ${LONG}` }),
    ]) {
      await opener.click()
      const dialog = page.getByRole('dialog')
      await expect(dialog).toBeVisible()
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
      const box = (await dialog.boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(640)
      expect(box.y + box.height).toBeLessThanOrEqual(400)
      // a dialog taller than the screen scrolls inside itself, so its last button can be reached
      const last = dialog.getByRole('button').last()
      await last.scrollIntoViewIfNeeded()
      await expect(last).toBeInViewport()
      await page.keyboard.press('Escape')
      await expect(dialog).toBeHidden()
    }
  })
}
