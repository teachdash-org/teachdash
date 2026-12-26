import {
  expect,
  test,
  type Locator,
  type Page,
  type PlaywrightWorkerArgs,
  type Route,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  chooseLanguage,
  createStudent,
  createTeacherAndLoginInUi,
  pageOf,
} from './accounts'
import { holdAnswers } from './hold'
import { post } from './itemSetup'
import {
  boxInMiddle,
  expectNotMoved,
  expectRowMessagesFit,
  headerBox,
  settle,
  stableBox,
} from './layout'

const longEmail = `${'a'.repeat(28)}@example.com`.slice(0, 40)
const longZone = 'America/Argentina/ComodRivadavia'

async function mockStudents(page: Page) {
  await page.route('**/api/teacher/students?*', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          json: pageOf([
            {
              id: '1',
              name: 'Anna Smith',
              email: longEmail,
              timeZone: longZone,
              active: true,
              nativeLanguage: 'ru',
            },
            {
              id: '2',
              name: 'Boris Ivanov',
              email: 'boris@example.com',
              timeZone: 'Europe/Moscow',
              active: true,
            },
          ]),
        })
      : route.fallback(),
  )
  await page.route('**/api/teacher/students/1/reset-link', (route) =>
    route.fulfill({
      status: 201,
      json: { link: 'https://teachdash.example/set-password#token=abc' },
    }),
  )
}

async function horizontalOverflow(page: Page) {
  await settle(page)
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )
}

test('[web-teacher-students/R1-S7] The page fits a 360 px screen with a link shown', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await mockStudents(page)
  for (const code of ['en', 'ru'] as const) {
    if (code === 'ru') await chooseLanguage(page, 'ru')
    const copy = code === 'ru' ? ru : en
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/teacher/students')
    const table = page.getByRole('table', { name: copy.students.table })
    await expect(table).toBeVisible()
    await table
      .getByRole('button', {
        name: copy.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
      })
      .click()
    await expect(
      page.getByLabel(copy.issuedLink.label.replace('{{name}}', 'Anna Smith')),
    ).toBeVisible()
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)

    for (const name of ['Anna Smith', 'Boris Ivanov']) {
      const button = table.getByRole('button', {
        name: copy.students.resetLink.aria.replace('{{name}}', name),
      })
      const box = await stableBox(button)
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(360)
      await expect(button.locator('svg')).toBeVisible()
      await expect(button).toContainText(copy.students.resetLink.label)
    }
  }
})

const zoeLink = 'https://teachdash.example/set-password#token=zoe'

// The list answers Anna first; once Zoe is added she is last, as the backend sorts by name.
async function mockAdd(page: Page, post: { status: number; json: unknown }) {
  let added = false
  await page.route(/\/api\/teacher\/students(\?.*)?$/, (route) => {
    if (route.request().method() === 'POST') {
      if (post.status < 400) added = true
      return route.fulfill({
        status: post.status,
        contentType:
          post.status < 400 ? 'application/json' : 'application/problem+json',
        body: JSON.stringify(post.json),
      })
    }
    return route.fulfill({
      json: pageOf([
        {
          id: '1',
          name: 'Anna Smith',
          email: 'anna@example.com',
          timeZone: 'Europe/Berlin',
          active: true,
          nativeLanguage: 'en',
        },
        ...(added
          ? [
              {
                id: '3',
                name: 'Zoe Young',
                email: 'zoe@example.com',
                timeZone: 'Europe/Berlin',
                active: true,
                nativeLanguage: 'de',
              },
            ]
          : []),
      ]),
    })
  })
}

async function fillAddDialog(page: Page, copy: typeof en) {
  await page.getByRole('button', { name: copy.students.add }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel(copy.students.create.name)).toBeFocused()
  await dialog.getByLabel(copy.students.create.name).fill('Zoe Young')
  await dialog.getByLabel(copy.students.create.email).fill('zoe@example.com')
  await dialog
    .getByLabel(copy.students.create.nativeLanguage)
    .selectOption('de')
  return dialog
}

test('[web-teacher-students/R2-S1] After adding, focus is on Add student and Tab reaches the link box after the new row', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await mockAdd(page, {
    status: 201,
    json: { id: '3', setPasswordLink: zoeLink },
  })
  await page.goto('/teacher/students')
  await expect(page.getByText('Anna Smith')).toBeVisible()
  const dialog = await fillAddDialog(page, en)

  await dialog.getByRole('button', { name: en.students.create.submit }).click()

  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: en.students.add }),
  ).toBeFocused()
  const field = page.getByLabel(
    en.issuedLink.label.replace('{{name}}', 'Zoe Young'),
  )
  await expect(field).toHaveValue(zoeLink)
  await expect(
    page
      .getByRole('table', { name: en.students.table })
      .getByRole('row')
      .nth(1),
  ).toContainText(en.students.justAdded)
  // The new row's own actions come first in the page order, then the link box after the row.
  // macOS WebKit needs Option+Tab to visit all controls (same as focusRing.spec.ts:32-34).
  const isMacWebKit = browserName === 'webkit' && process.platform === 'darwin'
  const tab = isMacWebKit ? 'Alt+Tab' : 'Tab'
  // The search field (R11) stands before the rows.
  await page.keyboard.press(tab)
  await expect(
    page.getByRole('searchbox', { name: en.students.search.label }),
  ).toBeFocused()
  await page.keyboard.press(tab)
  await expect(
    page.getByRole('link', {
      name: en.students.dictionary.aria.replace('{{name}}', 'Zoe Young'),
    }),
  ).toBeFocused()
  await page.keyboard.press(tab)
  await expect(
    page.getByRole('button', {
      name: en.students.resetLink.aria.replace('{{name}}', 'Zoe Young'),
    }),
  ).toBeFocused()
  await page.keyboard.press(tab)
  await expect(
    page.getByRole('button', {
      name: en.students.remove.actionFor.replace('{{name}}', 'Zoe Young'),
    }),
  ).toBeFocused()
  await page.keyboard.press(tab)
  await expect(field).toBeFocused()
  await page.keyboard.press(tab)
  await expect(
    page.getByRole('button', { name: en.issuedLink.copy }),
  ).toBeFocused()
})

test('[web-teacher-students/R2-S6] A conflict banner puts focus on the Name field', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await mockAdd(page, {
    status: 409,
    json: { status: 409, code: 'STUDENT_EXISTS' },
  })
  await page.goto('/teacher/students')
  const dialog = await fillAddDialog(page, en)

  await dialog.getByRole('button', { name: en.students.create.submit }).click()

  await expect(dialog.getByRole('alert')).toHaveText(en.errors.STUDENT_EXISTS)
  await expect(dialog.getByLabel(en.students.create.name)).toBeFocused()
  await expect(dialog.getByLabel(en.students.create.name)).toHaveValue(
    'Zoe Young',
  )
})

test('[web-teacher-students/R2-S9] Escape closes the dialog and focus returns to Add student', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await mockStudents(page)
  await page.goto('/teacher/students')
  await page.getByRole('button', { name: en.students.add }).click()
  await expect(page.getByRole('dialog')).toBeVisible()

  await page.keyboard.press('Escape')

  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: en.students.add }),
  ).toBeFocused()
})

test('[web-teacher-students/R1-S7] The Add student dialog fits a 360 px screen', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await mockStudents(page)
  for (const code of ['en', 'ru'] as const) {
    if (code === 'ru') await chooseLanguage(page, 'ru')
    const copy = code === 'ru' ? ru : en
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/teacher/students')
    await page.getByRole('button', { name: copy.students.add }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
    for (const target of [
      dialog.getByLabel(copy.students.create.name),
      dialog.getByLabel(copy.students.create.email),
      dialog.getByLabel(copy.students.create.timeZone),
      dialog.getByLabel(copy.students.create.nativeLanguage),
      dialog.getByRole('button', { name: copy.students.create.cancel }),
      dialog.getByRole('button', { name: copy.students.create.submit }),
    ]) {
      const box = await stableBox(target)
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(360)
    }
    await page.keyboard.press('Escape')
  }
})

test('[web-teacher-students/R3-S2] After a link is issued, focus stays on the row button and Tab reaches the link box', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await mockStudents(page)
  await page.goto('/teacher/students')
  const table = page.getByRole('table', { name: en.students.table })
  const button = table.getByRole('button', {
    name: en.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
  })

  // Keyboard activation: WebKit does not focus a button on a mouse click.
  await button.focus()
  await page.keyboard.press('Enter')

  const field = page.getByLabel(
    en.issuedLink.label.replace('{{name}}', 'Anna Smith'),
  )
  await expect(field).toBeVisible()
  await expect(button).toBeEnabled()
  await expect(button).toBeFocused()
  // macOS WebKit needs Option+Tab to visit all controls (same as R2-S1).
  const isMacWebKit = browserName === 'webkit' && process.platform === 'darwin'
  const tab = isMacWebKit ? 'Alt+Tab' : 'Tab'
  await page.keyboard.press(tab)
  await expect(
    page.getByRole('button', {
      name: en.students.remove.actionFor.replace('{{name}}', 'Anna Smith'),
    }),
  ).toBeFocused()
  await page.keyboard.press(tab)
  await expect(field).toBeFocused()
  await page.keyboard.press(tab)
  await expect(
    page.getByRole('button', { name: en.issuedLink.copy }),
  ).toBeFocused()
})

test('[web-teacher-students/R3-S7] After a refused link request, focus is back on the row button', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await mockStudents(page)
  await page.route('**/api/teacher/students/1/reset-link', (route) =>
    route.fulfill({
      status: 404,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 404, code: 'NOT_FOUND' }),
    }),
  )
  await page.goto('/teacher/students')
  const button = page
    .getByRole('table', { name: en.students.table })
    .getByRole('button', {
      name: en.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
    })

  await button.focus()
  await page.keyboard.press('Enter')

  await expect(page.getByRole('alert')).toHaveText(en.errors.NOT_FOUND)
  await expect(button).toBeEnabled()
  await expect(button).toBeFocused()
})

test('[web-teacher-students/R3-S2] A mouse click on the row button leaves focus on it once the link appears', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await mockStudents(page)
  await page.goto('/teacher/students')
  const button = page
    .getByRole('table', { name: en.students.table })
    .getByRole('button', {
      name: en.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
    })

  await button.click()

  await expect(
    page.getByLabel(en.issuedLink.label.replace('{{name}}', 'Anna Smith')),
  ).toBeVisible()
  await expect(button).toBeEnabled()
  await expect(button).toBeFocused()
})

test('[web-teacher-students/R3-S7] A mouse click on the row button leaves focus on it after a refused request', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await mockStudents(page)
  await page.route('**/api/teacher/students/1/reset-link', (route) =>
    route.fulfill({
      status: 404,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 404, code: 'NOT_FOUND' }),
    }),
  )
  await page.goto('/teacher/students')
  const button = page
    .getByRole('table', { name: en.students.table })
    .getByRole('button', {
      name: en.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
    })

  await button.click()

  await expect(page.getByRole('alert')).toHaveText(en.errors.NOT_FOUND)
  await expect(button).toBeEnabled()
  await expect(button).toBeFocused()
})

test('[web-teacher-students/R3-S2] Focus moved to another control during the request is not taken back', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await mockStudents(page)
  let release: () => void = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/api/teacher/students/1/reset-link', async (route) => {
    await held
    await route.fallback()
  })
  await page.goto('/teacher/students')
  const button = page
    .getByRole('table', { name: en.students.table })
    .getByRole('button', {
      name: en.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
    })
  const add = page.getByRole('button', { name: en.students.add })

  await button.focus()
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('button', { name: en.students.resetLink.busy }),
  ).toBeDisabled()
  await add.focus()
  release()

  await expect(
    page.getByLabel(en.issuedLink.label.replace('{{name}}', 'Anna Smith')),
  ).toBeVisible()
  await expect(add).toBeFocused()
})

const twelveStudents = pageOf(
  Array.from({ length: 12 }, (_, index) => ({
    id: `s${index}`,
    name: `Student Number ${index}`,
    email: `student${index}@example.com`,
    timeZone: 'Europe/Berlin',
    active: true,
    nativeLanguage: 'en',
  })),
)

for (const [code, copy] of [
  ['en', en],
  ['ru', ru],
] as const) {
  test(`[web-client/R42-S5] The students header keeps the count's line (${code})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
    if (code === 'ru') await chooseLanguage(page, 'ru')
    const answer = await holdAnswers(page, /\/api\/teacher\/students(\?.*)?$/)
    const add = page.getByRole('button', { name: copy.students.add })
    const table = page.getByRole('table', { name: copy.students.table })
    const retry = page.getByRole('button', { name: copy.ui.tryAgain })
    const count = page.locator('main').getByText('12', { exact: true })
    const placeholder = page.locator(
      'main > div:first-child span[aria-hidden="true"]:empty',
    )

    for (const width of [360, 1280]) {
      await page.setViewportSize({ width, height: 800 })

      // a load that succeeds
      await page.goto('/teacher/students')
      await expect(page.getByText(copy.ui.loading)).toBeVisible()
      const loading = await headerBox(page)
      await expect(placeholder).toHaveCount(1)
      if (width === 360) {
        await expect(placeholder).toBeAttached()
        expect(
          await placeholder.evaluate(
            (el) => getComputedStyle(el, '::before').visibility,
          ),
        ).toBe('hidden')
      } else {
        await expect(placeholder).toBeHidden()
      }
      await add.click({ trial: true })
      await answer(200, twelveStudents)
      await expect(table).toBeVisible()
      await expect(count).toBeVisible()
      await expect(placeholder).toHaveCount(0)
      const loaded = await headerBox(page)
      expect(Math.abs(loaded.height - loading.height)).toBeLessThanOrEqual(1)

      // a load that fails, then a retry
      await page.goto('/teacher/students')
      await expect(page.getByText(copy.ui.loading)).toBeVisible()
      await answer(500, { status: 500, code: 'INTERNAL_ERROR' })
      await expect(retry).toBeVisible()
      await expect(placeholder).toHaveCount(1)
      const failed = await headerBox(page)
      await add.click({ trial: true })
      await retry.click()
      // the error and its button stay until the retry is answered
      await expect(retry).toHaveAttribute('aria-disabled', 'true')
      const retrying = await headerBox(page)
      await answer(200, twelveStudents)
      await expect(table).toBeVisible()
      const retried = await headerBox(page)
      for (const box of [failed, retrying, retried]) {
        expect(Math.abs(box.height - loading.height)).toBeLessThanOrEqual(1)
      }
    }
  })
}

// A name of more than 100 characters with one unbroken word of 40.
const longName = `Maria ${'W'.repeat(40)} ${'Alexandra '.repeat(6)}Smith`

// The list holds what was not removed; DELETE answers 204 once `held` is over.
async function mockRemove(
  page: Page,
  names = ['Anna Smith', 'Boris Ivanov', 'Carol White'],
  held: Promise<void> = Promise.resolve(),
) {
  let list = names.map((name, index) => ({
    id: String(index + 1),
    name,
    email: index === 0 ? longEmail : `student${index}@example.com`,
    timeZone: index === 0 ? longZone : 'Europe/Berlin',
    active: true,
    nativeLanguage: 'en',
  }))
  const deleted: string[] = []
  await page.route('**/api/teacher/students?*', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: pageOf(list) })
      : route.fallback(),
  )
  await page.route(/\/api\/teacher\/students\/\d+$/, async (route) => {
    if (route.request().method() !== 'DELETE') return route.fallback()
    const id = route.request().url().split('/').pop()!
    deleted.push(id)
    await held
    list = list.filter((student) => student.id !== id)
    return route.fulfill({ status: 204 })
  })
  return deleted
}

function removeButton(page: Page, name: string, copy: typeof en = en) {
  return page.getByRole('button', {
    name: copy.students.remove.actionFor.replace('{{name}}', name),
  })
}

// Keyboard activation: WebKit does not focus a button on a mouse click.
async function pressWithKeyboard(button: Locator) {
  await button.focus()
  await button.press('Enter')
}

async function expectInViewportWidth(target: Locator) {
  const box = await stableBox(target)
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(360)
}

test('[web-teacher-students/R5-S13] Removal fits a 360 px screen', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await mockRemove(page, [longName, 'Boris Ivanov'])
  for (const code of ['en', 'ru'] as const) {
    if (code === 'ru') await chooseLanguage(page, 'ru')
    const copy = code === 'ru' ? ru : en
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/teacher/students')
    const table = page.getByRole('table', { name: copy.students.table })
    await expect(table).toBeVisible()
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)

    const link = table.getByRole('button', {
      name: copy.students.resetLink.aria.replace('{{name}}', longName),
    })
    const remove = removeButton(page, longName, copy)
    const dictionary = table.getByRole('link', {
      name: copy.students.dictionary.aria.replace('{{name}}', longName),
    })
    for (const [button, word] of [
      [dictionary, copy.students.dictionary.label],
      [link, copy.students.resetLink.label],
      [remove, copy.students.remove.action],
    ] as const) {
      await expectInViewportWidth(button)
      await expect(button.locator('svg')).toBeVisible()
      await expect(button).toContainText(word)
    }

    await remove.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
    expect(
      await dialog.evaluate((node) =>
        [node, ...node.querySelectorAll('*')].every(
          (element) =>
            element.clientWidth === 0 ||
            element.scrollWidth <= element.clientWidth ||
            getComputedStyle(element).overflowX === 'visible',
        ),
      ),
    ).toBe(true)
    await expectInViewportWidth(dialog)
    for (const target of [
      dialog.getByRole('heading', {
        name: copy.students.remove.title.replace('{{name}}', longName),
      }),
      dialog.getByRole('button', { name: copy.students.remove.keep }),
      dialog.getByRole('button', { name: copy.students.remove.confirm }),
    ]) {
      await target.scrollIntoViewIfNeeded()
      await expect(target).toBeInViewport({ ratio: 1 })
      await expectInViewportWidth(target)
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  }
})

test('[web-teacher-students/R5-S3] Every way of cancelling returns focus to the row button', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  const deleted = await mockRemove(page)
  await page.goto('/teacher/students')
  const remove = removeButton(page, 'Anna Smith')
  const dialog = page.getByRole('dialog')
  const keep = dialog.getByRole('button', { name: en.students.remove.keep })

  for (const cancel of [
    () => keep.click(),
    () => page.keyboard.press('Escape'),
    () => dialog.getByRole('button', { name: en.ui.closeDialog }).click(),
  ]) {
    await pressWithKeyboard(remove)
    await expect(keep).toBeFocused()

    await cancel()

    await expect(dialog).toHaveCount(0)
    await expect(remove).toBeFocused()
  }
  expect(deleted).toEqual([])
})

test('[web-teacher-students/R5-S4] A confirmed removal drops the row and reports it', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  const deleted = await mockRemove(page)
  await page.goto('/teacher/students')
  await expect(removeButton(page, 'Anna Smith')).toBeVisible()
  // The status region waits empty for the message and takes no space.
  // The removal region is the first status region; the always-rendered R6-S20 announcement comes after the table.
  const region = page.getByRole('main').getByRole('status').first()
  await expect(region).toBeEmpty()
  const table = page.getByRole('table')
  const before = await stableBox(table)
  // Held as a node: hiding its parent takes it out of the role query.
  const regionNode = (await region.elementHandle())!
  await regionNode.evaluate((node) => {
    node.parentElement!.style.display = 'none'
  })
  expect(await table.boundingBox()).toEqual(before)
  await regionNode.evaluate((node) => {
    node.parentElement!.style.display = ''
  })
  await pressWithKeyboard(removeButton(page, 'Anna Smith'))

  await page
    .getByRole('dialog')
    .getByRole('button', { name: en.students.remove.confirm })
    .click()

  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(removeButton(page, 'Anna Smith')).toHaveCount(0)
  await expect(
    page.getByText(en.students.remove.done.replace('{{name}}', 'Anna Smith')),
  ).toBeVisible()
  expect(await regionNode.textContent()).toBe(
    en.students.remove.done.replace('{{name}}', 'Anna Smith'),
  )
  await expect(removeButton(page, 'Boris Ivanov')).toBeFocused()
  expect(deleted).toEqual(['1'])
})

test('[web-teacher-students/R5-S5] Focus goes to the next row, the previous one, then Add student', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await mockRemove(page)
  await page.goto('/teacher/students')

  for (const [name, next] of [
    ['Boris Ivanov', removeButton(page, 'Carol White')],
    ['Carol White', removeButton(page, 'Anna Smith')],
    ['Anna Smith', page.getByRole('button', { name: en.students.add })],
  ] as const) {
    await pressWithKeyboard(removeButton(page, name))
    await pressWithKeyboard(
      page
        .getByRole('dialog')
        .getByRole('button', { name: en.students.remove.confirm }),
    )

    await expect(removeButton(page, name)).toHaveCount(0)
    await expect(next).toBeFocused()
  }
  await expect(page.getByText(en.students.empty)).toBeVisible()
  await expect(page.getByRole('table')).toHaveCount(0)
})

test('[web-teacher-students/R5-S9] After a failed removal focus is back on the dialog button', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await mockRemove(page)
  await page.route('**/api/teacher/students/1', (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 500 }),
    }),
  )
  await page.goto('/teacher/students')
  const dialog = page.getByRole('dialog')
  const confirm = dialog.getByRole('button', {
    name: en.students.remove.confirm,
  })

  // By mouse and by keyboard: the disabled button loses focus differently in each browser.
  for (const press of [
    () => confirm.click(),
    () => pressWithKeyboard(confirm),
  ]) {
    await pressWithKeyboard(removeButton(page, 'Anna Smith'))

    await press()

    await expect(dialog.getByRole('alert')).toHaveText(en.errors.generic)
    await expect(confirm).toBeEnabled()
    await expect(confirm).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  }
})

test('[web-teacher-students/R5-S10] A second Escape keeps the dialog while the removal runs', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  let release: () => void = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  const deleted = await mockRemove(page, undefined, held)
  await page.goto('/teacher/students')
  await pressWithKeyboard(removeButton(page, 'Anna Smith'))
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: en.students.remove.confirm }).click()
  const busy = dialog.getByRole('button', {
    name: en.students.remove.confirming,
  })
  await expect(busy).toBeDisabled()

  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')

  await expect(dialog).toBeVisible()
  await expect(busy).toHaveAttribute('aria-busy', 'true')
  await expect(
    dialog.getByRole('button', { name: en.students.remove.keep }),
  ).toBeDisabled()
  await expect(
    dialog.getByRole('button', { name: en.ui.closeDialog }),
  ).toBeDisabled()
  expect(deleted).toEqual(['1'])
  release()
  await expect(dialog).toHaveCount(0)
})

// ---- Mailed-link notice (R6): the first actions; Send again is covered with its own tests ----

const mailedSentence = (copy: typeof en, email: string) =>
  copy.mailedLink.text.replace('{{email}}', email)

async function mockMailedReset(page: Page, email: string) {
  await page.route('**/api/teacher/students/1/reset-link', (route) =>
    route.fulfill({ status: 202, json: { mailedTo: email } }),
  )
}

test('[web-teacher-students/R6-S2] After adding in mail mode the notice is in the new row, focus is on Add student and Tab reaches Send again and Close', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await mockAdd(page, {
    status: 201,
    json: { id: '3', mailedTo: 'zoe@example.com' },
  })
  await page.goto('/teacher/students')
  await expect(page.getByText('Anna Smith')).toBeVisible()
  const dialog = await fillAddDialog(page, en)

  await dialog.getByRole('button', { name: en.students.create.submit }).click()

  await expect(page.getByRole('dialog')).toHaveCount(0)
  const table = page.getByRole('table', { name: en.students.table })
  await expect(table.getByRole('row').nth(1)).toContainText(
    en.students.justAdded,
  )
  await expect(
    table.getByText(mailedSentence(en, 'zoe@example.com')),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: en.students.add }),
  ).toBeFocused()
  // The announcement is the one live region with text, outside the notice.
  await expect(page.getByRole('status').filter({ hasText: /\S/ })).toHaveText(
    en.mailedLink.announce.replace('{{email}}', 'zoe@example.com'),
  )
  const isMacWebKit = browserName === 'webkit' && process.platform === 'darwin'
  const tab = isMacWebKit ? 'Alt+Tab' : 'Tab'
  // The search field (R11), then the row's first stop, the "Dictionary" link (R7).
  await page.keyboard.press(tab)
  await expect(
    page.getByRole('searchbox', { name: en.students.search.label }),
  ).toBeFocused()
  await page.keyboard.press(tab)
  await expect(
    page.getByRole('link', {
      name: en.students.dictionary.aria.replace('{{name}}', 'Zoe Young'),
    }),
  ).toBeFocused()
  for (const name of [
    en.students.resetLink.aria.replace('{{name}}', 'Zoe Young'),
    en.students.remove.actionFor.replace('{{name}}', 'Zoe Young'),
    en.mailedLink.sendAgain,
    en.emailCorrect.open,
    en.mailedLink.close,
  ]) {
    await page.keyboard.press(tab)
    await expect(page.getByRole('button', { name })).toBeFocused()
  }

  // Close returns focus to Add student and clears the announcement.
  await page.keyboard.press('Enter')
  await expect(
    page.getByText(mailedSentence(en, 'zoe@example.com')),
  ).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: en.students.add }),
  ).toBeFocused()
  await expect(page.getByRole('status').filter({ hasText: /\S/ })).toHaveCount(
    0,
  )
})

test('[web-teacher-students/R6-S3] After Password reset link in mail mode the row button is busy, then focus stays on it and Tab reaches Send again, Wrong address? and Close', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await mockStudents(page)
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/teacher/students/1/reset-link', async (route) => {
    await gate
    await route.fulfill({ status: 202, json: { mailedTo: 'anna@example.com' } })
  })
  await page.goto('/teacher/students')
  const table = page.getByRole('table', { name: en.students.table })
  const button = table.getByRole('button', {
    name: en.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
  })
  await button.focus()

  await page.keyboard.press('Enter')

  const busy = table.getByRole('button', { name: en.students.resetLink.busy })
  await expect(busy).toBeDisabled()
  await expect(busy).toHaveAttribute('aria-busy', 'true')
  release()
  await expect(
    table.getByText(mailedSentence(en, 'anna@example.com')),
  ).toBeVisible()
  await expect(button).toBeEnabled()
  await expect(button).toBeFocused()
  const isMacWebKit = browserName === 'webkit' && process.platform === 'darwin'
  const tab = isMacWebKit ? 'Alt+Tab' : 'Tab'
  for (const name of [
    en.students.remove.actionFor.replace('{{name}}', 'Anna Smith'),
    en.mailedLink.sendAgain,
    en.emailCorrect.open,
    en.mailedLink.close,
  ]) {
    await page.keyboard.press(tab)
    await expect(page.getByRole('button', { name })).toBeFocused()
  }

  // Close returns focus to the issuing button.
  await page.keyboard.press('Enter')
  await expect(
    page.getByText(mailedSentence(en, 'anna@example.com')),
  ).toHaveCount(0)
  await expect(button).toBeFocused()
})

for (const code of ['en', 'ru'] as const) {
  test(`[web-teacher-students/R6-S21] The notice fits a 360 px screen with a 200-character email (${code})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const copy = code === 'ru' ? ru : en
    const email = `${'a'.repeat(188)}@example.com`
      .slice(-200)
      .padStart(200, 'a')
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
    await mockStudents(page)
    await mockMailedReset(page, email)
    if (code === 'ru') await chooseLanguage(page, 'ru')
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/teacher/students')
    const table = page.getByRole('table', { name: copy.students.table })
    await table
      .getByRole('button', {
        name: copy.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
      })
      .click()

    const sentence = table.getByText(mailedSentence(copy as typeof en, email))
    await expect(sentence).toBeVisible()
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
    const cell = { x: 0, width: 360 }
    const text = await stableBox(sentence)
    expect(text.x).toBeGreaterThanOrEqual(cell.x)
    expect(text.x + text.width).toBeLessThanOrEqual(cell.x + cell.width)
    const send = await stableBox(
      table.getByRole('button', { name: copy.mailedLink.sendAgain }),
    )
    const close = await stableBox(
      table.getByRole('button', { name: copy.mailedLink.close }),
    )
    for (const box of [send, close]) {
      expect(box.x).toBeGreaterThanOrEqual(cell.x)
      expect(box.x + box.width).toBeLessThanOrEqual(360)
    }
    // Side by side or wrapped, the two buttons never touch.
    const apart =
      send.x + send.width < close.x ||
      close.x + close.width < send.x ||
      send.y + send.height < close.y ||
      close.y + close.height < send.y
    expect(apart).toBe(true)
  })
}

for (const [status, code, key] of [
  [429, 'RATE_LIMITED', 'RATE_LIMITED'],
  [422, 'EMAIL_NOT_DELIVERABLE', 'EMAIL_NOT_DELIVERABLE'],
] as const) {
  test(`[web-teacher-students/R6-S${status === 429 ? 23 : 24}] ${status} on Add student and on Password reset link is shown with its own text`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
    await mockAdd(page, { status, json: { status, code } })
    await page.route('**/api/teacher/students/1/reset-link', (route) =>
      route.fulfill({
        status,
        contentType: 'application/problem+json',
        body: JSON.stringify({ status, code }),
      }),
    )
    await page.goto('/teacher/students')
    await expect(page.getByText('Anna Smith')).toBeVisible()
    const dialog = await fillAddDialog(page, en)

    await dialog
      .getByRole('button', { name: en.students.create.submit })
      .click()

    await expect(dialog.getByRole('alert')).toHaveText(en.errors[key])
    await expect(dialog.getByLabel(en.students.create.name)).toHaveValue(
      'Zoe Young',
    )
    await dialog
      .getByRole('button', { name: en.students.create.cancel })
      .click()
    const table = page.getByRole('table', { name: en.students.table })
    await table
      .getByRole('button', {
        name: en.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
      })
      .click()
    await expect(page.getByRole('alert')).toHaveText(en.errors[key])
    await expect(table).toBeVisible()
    await expect(
      page.getByRole('button', { name: en.mailedLink.close }),
    ).toHaveCount(0)
  })
}

// ---- Send again (R6-S9 to R6-S13, and the states of R6-S21) ----

type Answer = (route: Route) => Promise<void>

const mailedAnswer =
  (email: string): Answer =>
  (route) =>
    route.fulfill({ status: 202, json: { mailedTo: email } })

const problemAnswer =
  (status: number, code: string): Answer =>
  (route) =>
    route.fulfill({
      status,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status, code }),
    })

// An answer that waits for `release()` and then gives `then`.
function gated(then: Answer) {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  return {
    release,
    answer: (async (route: Route) => {
      await gate
      await then(route)
    }) as Answer,
  }
}

// Anna's notice is shown (her reset-link request answered with mailedTo); later answers come
// from `world.answer`.
async function withNotice(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  options: { language?: 'en' | 'ru'; email?: string } = {},
) {
  const texts = (options.language === 'ru' ? ru : en) as typeof en
  const email = options.email ?? 'anna@example.com'
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await mockStudents(page)
  const world = {
    answer: mailedAnswer(email) as Answer,
    requests: 0,
  }
  await page.route('**/api/teacher/students/1/reset-link', async (route) => {
    world.requests++
    await world.answer(route)
  })
  if (options.language === 'ru') await chooseLanguage(page, 'ru')
  await page.goto('/teacher/students')
  const table = page.getByRole('table', { name: texts.students.table })
  const issuer = table.getByRole('button', {
    name: texts.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
  })
  await issuer.click()
  const notice = page
    .locator('section')
    .filter({ hasText: mailedSentence(texts, email) })
  await expect(notice).toBeVisible()
  await expect(issuer).toBeEnabled()
  world.answer = mailedAnswer(email)
  return {
    world,
    texts,
    email,
    table,
    issuer,
    notice,
    sendAgain: notice.getByRole('button', { name: texts.mailedLink.sendAgain }),
    sending: notice.getByRole('button', { name: texts.mailedLink.sending }),
    close: notice.getByRole('button', { name: texts.mailedLink.close }),
    tryAgain: notice.getByRole('button', { name: texts.ui.tryAgain }),
  }
}

test('[web-teacher-students/R6-S9] Send again sends one request, is busy at its width, and the row actions are disabled', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the notice, and the next request held
  const ui = await withNotice(page, playwright, baseURL)
  const hold = gated(mailedAnswer(ui.email))
  ui.world.answer = hold.answer
  const before = ui.world.requests
  const idleWidth = (await stableBox(ui.sendAgain)).width

  // when Send again is pressed, and again
  await ui.sendAgain.click()
  await expect(ui.sending).toBeDisabled()
  await ui.sending.click({ force: true }).catch(() => undefined)

  // then one request is sent, the button is busy with the same width and no spinner
  await expect(ui.sending).toHaveAttribute('aria-busy', 'true')
  expect((await stableBox(ui.sending)).width).toBeCloseTo(idleWidth, 0)
  expect(await ui.sending.locator('svg').count()).toBe(0)
  expect(ui.world.requests).toBe(before + 1)
  // and Close works, every row action is disabled and Anna's button keeps its label
  await expect(ui.close).toBeEnabled()
  await expect(ui.issuer).toBeDisabled()
  await expect(ui.issuer).toHaveText(en.students.resetLink.label)
  await expect(ui.issuer).not.toHaveAttribute('aria-busy', 'true')
  for (const button of await ui.table
    .getByRole('button', { name: en.students.remove.action })
    .all()) {
    await expect(button).toBeDisabled()
  }
  // and Add student and Join link stay enabled
  await expect(
    page.getByRole('button', { name: en.students.add }),
  ).toBeEnabled()
  await expect(
    page.getByRole('button', { name: en.students.joinLink.open }),
  ).toBeEnabled()

  hold.release()
  await expect(ui.sendAgain).toBeEnabled()
  await expect(ui.issuer).toBeEnabled()
})

test('[web-teacher-students/R6-S10] A successful resend keeps one notice, says so, and focus stays on Send again', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the notice with focus on Send again
  const ui = await withNotice(page, playwright, baseURL)
  await ui.sendAgain.focus()
  const handle = await ui.notice.elementHandle()

  // when it is pressed, and again
  await ui.sendAgain.click()
  const sent = ui.notice.getByText(en.mailedLink.sentAgain)
  await expect(sent).toBeVisible()
  await expect(ui.sendAgain).toBeEnabled()
  await expect(ui.sendAgain).toBeFocused()
  await ui.sendAgain.click()
  await expect(sent).toBeVisible()

  // then it is the same notice, with focus kept
  expect(await handle!.evaluate((node) => node.isConnected)).toBe(true)
  await expect(ui.notice).toHaveCount(1)
  await expect(ui.sendAgain).toBeFocused()
})

test('[web-teacher-students/R6-S10] Focus the teacher moved to Add student during the resend stays there', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a resend that runs
  const ui = await withNotice(page, playwright, baseURL)
  const hold = gated(mailedAnswer(ui.email))
  ui.world.answer = hold.answer
  await ui.sendAgain.click()
  await expect(ui.sending).toBeDisabled()

  // when focus is moved and the answer arrives
  const add = page.getByRole('button', { name: en.students.add })
  await add.focus()
  hold.release()

  // then
  await expect(ui.notice.getByText(en.mailedLink.sentAgain)).toBeVisible()
  await expect(ui.sendAgain).toBeEnabled()
  await expect(add).toBeFocused()
})

test('[web-teacher-students/R6-S11] A rate-limited resend is an alert inside the notice with no Try again', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the notice, and the next request answered 429
  const ui = await withNotice(page, playwright, baseURL)
  ui.world.answer = problemAnswer(429, 'RATE_LIMITED')
  await ui.sendAgain.focus()

  // when Send again is pressed
  await ui.sendAgain.click()

  // then the alert is inside the notice and only there, with no Try again, and both buttons work
  const alert = ui.notice.getByRole('alert')
  await expect(alert).toHaveText(en.errors.RATE_LIMITED)
  await expect(page.getByRole('alert')).toHaveCount(1)
  await expect(ui.tryAgain).toHaveCount(0)
  await expect(ui.sendAgain).toBeEnabled()
  await expect(ui.close).toBeEnabled()
  await expect(ui.sendAgain).toBeFocused()

  // and the next press clears it
  ui.world.answer = mailedAnswer(ui.email)
  await ui.sendAgain.click()
  await expect(alert).toHaveCount(0)
})

test('[web-teacher-students/R6-S12] Another resend error has Try again, held aria-disabled with focus kept', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the notice, and the next request failing
  const ui = await withNotice(page, playwright, baseURL)
  ui.world.answer = problemAnswer(500, 'INTERNAL_ERROR')
  await ui.sendAgain.click()

  // then a banner with Try again is inside the notice, and the page has no other alert
  await expect(ui.notice.getByRole('alert')).toHaveText(
    en.errors.INTERNAL_ERROR,
  )
  await expect(page.getByRole('alert')).toHaveCount(1)
  await expect(ui.tryAgain).toBeVisible()
  await expect(ui.tryAgain).not.toHaveAttribute('aria-disabled', 'true')

  // when Try again is pressed and held
  const hold = gated(mailedAnswer(ui.email))
  ui.world.answer = hold.answer
  await ui.tryAgain.focus()
  await ui.tryAgain.click()

  // then it is aria-disabled, not natively disabled, keeps focus and ignores presses
  await expect(ui.tryAgain).toHaveAttribute('aria-disabled', 'true')
  // (Playwright's toBeEnabled counts aria-disabled as disabled)
  expect(
    await ui.tryAgain.evaluate((node: HTMLButtonElement) => node.disabled),
  ).toBe(false)
  await expect(ui.tryAgain).toBeFocused()
  const requests = ui.world.requests
  await ui.tryAgain.click({ force: true })
  expect(ui.world.requests).toBe(requests)

  // when it succeeds, the banner is gone and focus is on Send again
  hold.release()
  await expect(ui.notice.getByText(en.mailedLink.sentAgain)).toBeVisible()
  await expect(ui.notice.getByRole('alert')).toHaveCount(0)
  await expect(ui.tryAgain).toHaveCount(0)
  await expect(ui.sendAgain).toBeFocused()
})

for (const [status, code] of [
  [404, 'NOT_FOUND'],
  [409, 'TARGET_ACCOUNT_DEACTIVATED'],
] as const) {
  test(`[web-teacher-students/R6-S13] A resend answered ${status} is a final error with Close only and focus on Close`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the notice, and the next request refused for good
    const ui = await withNotice(page, playwright, baseURL)
    ui.world.answer = problemAnswer(status, code)
    await ui.sendAgain.focus()

    // when Send again is pressed
    await ui.sendAgain.click()

    // then a plain alert is inside the notice, Send again is gone, Close has focus
    await expect(ui.notice.getByRole('alert')).toHaveText(
      en.errors[code as keyof typeof en.errors] as string,
    )
    await expect(ui.tryAgain).toHaveCount(0)
    await expect(ui.sendAgain).toHaveCount(0)
    await expect(ui.close).toBeFocused()
  })
}

// The notice in the states of Send again fits a phone, in `en` and `ru` (R6-S21).
for (const code of ['en', 'ru'] as const) {
  test(`[web-teacher-students/R6-S21] The states of Send again fit a 360 px screen (${code})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the notice with a 200-character address at 360 px
    await page.setViewportSize({ width: 360, height: 800 })
    const email = `${'a'.repeat(188)}@example.com`
    const ui = await withNotice(page, playwright, baseURL, {
      language: code,
      email,
    })
    const { notice, texts } = ui
    const fits = async () => {
      await settle(page)
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
      const box = await stableBox(notice)
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(360)
      // the text, buttons and banners keep the box's inner padding from both edges, and the
      // buttons keep apart from each other
      const clearance = await notice.evaluate((node) => {
        const probe = document.createElement('div')
        probe.style.paddingLeft = 'var(--space-group)'
        document.body.append(probe)
        const group = parseFloat(getComputedStyle(probe).paddingLeft)
        probe.remove()
        const edges = node.getBoundingClientRect()
        const inside = [
          ...node.querySelectorAll(
            'p, button, [role="alert"], [role="status"]',
          ),
        ]
          .filter((child) => child.getBoundingClientRect().width > 0)
          .map((child) => {
            const rect = child.getBoundingClientRect()
            return Math.min(rect.left - edges.left, edges.right - rect.right)
          })
        return { group, least: Math.min(...inside) }
      })
      expect(clearance.group).toBeGreaterThan(0)
      expect(clearance.least).toBeGreaterThanOrEqual(clearance.group - 0.5)
      const boxes = []
      for (const button of await notice.getByRole('button').all()) {
        boxes.push(await stableBox(button))
      }
      for (let index = 1; index < boxes.length; index++) {
        const a = boxes[index - 1]
        const b = boxes[index]
        const apart =
          b.x >= a.x + a.width + 4 - 0.5 || b.y >= a.y + a.height + 4 - 0.5
        expect(apart).toBe(true)
      }
    }
    await fits()

    // when Send again runs, and has run, then 429, then a generic error with Try again
    const hold = gated(mailedAnswer(email))
    ui.world.answer = hold.answer
    await ui.sendAgain.click()
    await expect(ui.sending).toBeDisabled()
    await fits()
    hold.release()
    await expect(notice.getByText(texts.mailedLink.sentAgain)).toBeVisible()
    await fits()
    ui.world.answer = problemAnswer(429, 'RATE_LIMITED')
    await ui.sendAgain.click()
    await expect(notice.getByRole('alert')).toBeVisible()
    await fits()
    ui.world.answer = problemAnswer(500, 'INTERNAL_ERROR')
    await ui.sendAgain.click()
    await expect(ui.tryAgain).toBeVisible()
    await fits()

    // then the final error (404) keeps Close only
    ui.world.answer = problemAnswer(404, 'NOT_FOUND')
    await ui.tryAgain.click()
    await expect(ui.sendAgain).toHaveCount(0)
    await expect(notice.getByRole('alert')).toBeVisible()
    await fits()
  })
}

// Anna (id 1) has homework on review in two courses.
async function mockWaiting(page: Page) {
  await page.route('**/api/teacher/homework/waiting', (route) =>
    route.fulfill({
      json: {
        total: 3,
        students: [
          {
            studentId: '1',
            count: 3,
            courses: [
              { courseId: 'c1', courseTitle: 'English B1', count: 2 },
              { courseId: 'c2', courseTitle: 'Speaking club', count: 1 },
            ],
          },
        ],
      },
    }),
  )
}

test('[web-teacher-students/R7-S3] The Dictionary link comes first among the row actions by keyboard', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  // given a student with homework on review and Zoe, just added
  await mockAdd(page, {
    status: 201,
    json: { id: '3', setPasswordLink: zoeLink },
  })
  await mockWaiting(page)
  await page.goto('/teacher/students')
  await expect(page.getByText('Anna Smith')).toBeVisible()
  const dialog = await fillAddDialog(page, en)
  await dialog.getByRole('button', { name: en.students.create.submit }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: en.students.add }),
  ).toBeFocused()
  await expect(
    page.getByRole('link', {
      name: 'English B1: 2, homework waiting, Anna Smith',
    }),
  ).toBeVisible()

  // when the teacher presses Tab
  const fill = (copy: string, name: string) => copy.replace('{{name}}', name)
  const actions = (name: string) => [
    fill(en.students.dictionary.aria, name),
    fill(en.students.resetLink.aria, name),
    fill(en.students.remove.actionFor, name),
  ]
  const stops = [
    en.students.search.label,
    ...actions('Zoe Young'),
    fill(en.issuedLink.label, 'Zoe Young'),
    en.issuedLink.copy,
    en.issuedLink.close,
    'English B1: 2, homework waiting, Anna Smith',
    'Speaking club: 1, homework waiting, Anna Smith',
    ...actions('Anna Smith'),
  ]
  const tab =
    browserName === 'webkit' && process.platform === 'darwin'
      ? 'Alt+Tab'
      : 'Tab'
  const seen: string[] = []
  for (let step = 0; step < stops.length; step += 1) {
    await page.keyboard.press(tab)
    seen.push(
      await page.evaluate(() => {
        const element = document.activeElement as HTMLInputElement
        return (
          element.getAttribute('aria-label') ??
          element.labels?.[0]?.textContent ??
          element.textContent ??
          element.tagName
        )
      }),
    )
  }

  // then
  expect(seen).toEqual(stops)
})

test('[web-teacher-students/R7-S5] The rows with the Dictionary link fit a 360 px screen', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  // given a long name, homework count links and a 40-character email
  await mockRemove(page, [longName, 'Boris Ivanov'])
  await mockWaiting(page)
  for (const code of ['en', 'ru'] as const) {
    if (code === 'ru') await chooseLanguage(page, 'ru')
    const copy = code === 'ru' ? ru : en

    // when
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/teacher/students')
    const table = page.getByRole('table', { name: copy.students.table })
    await expect(
      table.getByRole('link', { name: /English B1: 2/ }),
    ).toBeVisible()
    await expect(table.getByText(longEmail)).toBeVisible()

    // then
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
    for (const name of [longName, 'Boris Ivanov']) {
      const fill = (text: string) => text.replace('{{name}}', name)
      for (const [role, label, word] of [
        ['link', copy.students.dictionary.aria, copy.students.dictionary.label],
        ['button', copy.students.resetLink.aria, copy.students.resetLink.label],
        ['button', copy.students.remove.actionFor, copy.students.remove.action],
      ] as const) {
        const action = table.getByRole(role, { name: fill(label) })
        await expect(action).toBeVisible()
        await expect(action).toHaveText(word)
        await expect(action.locator('svg')).toBeVisible()
        await expectInViewportWidth(action)
        // the word is not cut inside its action
        expect(
          await action.evaluate((node) => node.scrollWidth - node.clientWidth),
        ).toBeLessThanOrEqual(1)
      }
    }
  }
})

// ---- "Wrong address?" and the dialog of R8 (R6-S25 to R6-S27, R8-S1 to R8-S14) ----
//
// Anna (id 1) is listed with an address that may be wrong; her reset-link answer is mailed to it
// and the correction request is answered by `world.correction.answer`, or by default with a
// mailed answer that also stores the new address for the list that follows. Mail answers come
// from `page.route` mocks: the compose stack runs in response mode (the real smtp path is #586).

const CORRECT_STUDENT_URL = '**/api/teacher/students/1/email'
const WRONG_ADDRESS = 'anna@exmple.com'
const FIXED_ADDRESS = 'anna@example.com'

const correctProblem =
  (status: number, code: string, field = false): Answer =>
  (route) =>
    route.fulfill({
      status,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        status,
        code,
        ...(field ? { errors: [{ field: 'email', code }] } : {}),
      }),
    })

const noticeOf = (page: Page, texts: typeof en, email: string) =>
  page.locator('section').filter({ hasText: mailedSentence(texts, email) })

async function correctionWorld(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  options: { language?: 'en' | 'ru'; address?: string; from?: 'reset' } = {},
) {
  const texts = (options.language === 'ru' ? ru : en) as typeof en
  const address = options.address ?? WRONG_ADDRESS
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  const state = {
    email: address,
    answer: undefined as Answer | undefined,
    resend: undefined as Answer | undefined,
    bodies: [] as { email: string }[],
    removed: false,
    lists: 0,
  }
  await page.route('**/api/teacher/students?*', (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    state.lists++
    return route.fulfill({
      json: pageOf([
        ...(state.removed
          ? []
          : [
              {
                id: '1',
                name: 'Anna Smith',
                email: state.email,
                timeZone: 'Europe/Berlin',
                active: true,
                nativeLanguage: 'ru',
              },
            ]),
        {
          id: '2',
          name: 'Boris Ivanov',
          email: 'boris@example.com',
          timeZone: 'Europe/Moscow',
          active: true,
        },
      ]),
    })
  })
  await page.route('**/api/teacher/students/1/reset-link', (route) =>
    state.resend
      ? state.resend(route)
      : route.fulfill({ status: 202, json: { mailedTo: state.email } }),
  )
  await page.route(CORRECT_STUDENT_URL, async (route) => {
    const body = route.request().postDataJSON() as { email: string }
    state.bodies.push(body)
    if (state.answer) {
      await state.answer(route)
      return
    }
    state.email = body.email
    await route.fulfill({ status: 200, json: { mailedTo: body.email } })
  })
  if (options.language === 'ru') await chooseLanguage(page, 'ru')
  await page.goto('/teacher/students')
  const table = page.getByRole('table', { name: texts.students.table })
  const issuer = table.getByRole('button', {
    name: texts.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
  })
  await issuer.click()
  const notice = noticeOf(page, texts, address)
  await expect(notice).toBeVisible()
  await expect(issuer).toBeEnabled()
  const dialog = page.getByRole('dialog', { name: texts.emailCorrect.title })
  return {
    texts,
    state,
    table,
    issuer,
    notice,
    address,
    fixed: FIXED_ADDRESS,
    wrong: notice.getByRole('button', { name: texts.emailCorrect.open }),
    sendAgain: notice.getByRole('button', { name: texts.mailedLink.sendAgain }),
    sending: notice.getByRole('button', { name: texts.mailedLink.sending }),
    close: notice.getByRole('button', { name: texts.mailedLink.close }),
    dialog,
    field: dialog.getByLabel(texts.emailCorrect.field),
    save: dialog.locator('button[type="submit"]'),
    cancel: dialog.getByRole('button', { name: texts.emailCorrect.cancel }),
    // Several status regions exist: the one with text is the announcement.
    announced: (email: string) =>
      page.getByRole('status').filter({
        hasText: texts.mailedLink.announce.replace('{{email}}', email),
      }),
  }
}

type CorrectionWorld = Awaited<ReturnType<typeof correctionWorld>>

async function openCorrection(world: CorrectionWorld) {
  await world.wrong.click()
  await expect(world.dialog).toBeVisible()
  await expect(world.field).toBeFocused()
}

// Types `value` and sends it with the button (a click) or with Enter in the field.
async function sendCorrection(
  world: CorrectionWorld,
  value: string,
  how: 'click' | 'enter' = 'click',
) {
  await world.field.fill(value)
  if (how === 'enter') {
    await world.field.press('Enter')
  } else {
    await world.save.click()
  }
}

for (const language of ['en', 'ru'] as const) {
  test(`[web-teacher-students/R8-S1] The dialog opens with the current address, nothing selected, typing appends (${language})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the notice
    const world = await correctionWorld(page, playwright, baseURL, { language })
    const { texts, address } = world

    // when Wrong address? is pressed
    await openCorrection(world)

    // then the dialog has the line, the labelled field with the address and Cancel before Save
    await expect(
      world.dialog.getByText(
        texts.emailCorrect.current.replace('{{email}}', address),
      ),
    ).toBeVisible()
    await expect(world.field).toHaveValue(address)
    await expect(world.field).toHaveAttribute('type', 'email')
    await expect(world.field).toHaveAttribute('spellcheck', 'false')
    await expect(world.field).toHaveAttribute('autocapitalize', 'off')
    await expect(world.field).not.toHaveAttribute('placeholder')
    await expect(world.field).not.toHaveAttribute('autocomplete')
    await expect(world.save).toBeDisabled()
    const buttons = await world.dialog.getByRole('button').allTextContents()
    expect(buttons.slice(-2)).toEqual([
      texts.emailCorrect.cancel,
      texts.emailCorrect.save,
    ])
    expect(world.state.bodies).toHaveLength(0)

    // and typing x right after open appends it: the value ends with x, nothing was selected
    await page.keyboard.type('x')
    await expect(world.field).toHaveValue(`${address}x`)
    await expect(world.save).toBeEnabled()
  })
}

test('[web-teacher-students/R8-S2] When Save is disabled, and Enter while it is sends nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog
  const world = await correctionWorld(page, playwright, baseURL)
  await openCorrection(world)
  const { address } = world

  // when the field holds each value in turn
  for (const [value, disabled] of [
    ['', true],
    ['   ', true],
    [` ${address} `, true],
    [address.replace(/^./, (letter) => letter.toUpperCase()), false],
    [world.fixed, false],
  ] as const) {
    await world.field.fill(value)
    // then Save follows the trimmed, case-sensitive comparison
    if (disabled) await expect(world.save).toBeDisabled()
    else await expect(world.save).toBeEnabled()
  }

  // and Enter while it is disabled sends no request
  await world.field.fill(address)
  await world.field.press('Enter')
  await page.waitForTimeout(150)
  expect(world.state.bodies).toHaveLength(0)
  await expect(world.dialog).toBeVisible()
})

test('[web-teacher-students/R8-S3] Save sends one request, is busy and keeps the layout', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog, the request held, and a padded address typed
  const world = await correctionWorld(page, playwright, baseURL)
  const hold = gated(mailedAnswer(world.fixed))
  world.state.answer = hold.answer
  await openCorrection(world)
  await world.field.fill(` ${world.fixed} `)
  const before = await stableBox(world.save)

  // when Save is pressed twice
  await world.save.click()
  await world.save.click({ force: true, noWaitAfter: true }).catch(() => {})

  // then one request with the trimmed address, and Save is busy at the same width
  await expect(world.save).toBeDisabled()
  await expect(world.save).toHaveAttribute('aria-busy', 'true')
  await expect(world.save).toHaveText(
    new RegExp(world.texts.emailCorrect.saving),
  )
  expect((await stableBox(world.save)).width).toBe(before.width)
  expect(world.state.bodies).toEqual([{ email: world.fixed }])
  await expect(world.cancel).toBeDisabled()
  // and Escape does not close it, and Send again behind it is disabled
  await page.keyboard.press('Escape')
  await expect(world.dialog).toBeVisible()
  await expect(world.sendAgain).toBeDisabled()
  expect(
    await page.evaluate(() => document.activeElement === document.body),
  ).toBe(false)
  hold.release()
  await expect(world.dialog).toBeHidden()
})

test('[web-teacher-students/R8-S3] Enter twice sends one request and the read-only field keeps focus', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog and the request held
  const world = await correctionWorld(page, playwright, baseURL)
  const hold = gated(mailedAnswer(world.fixed))
  world.state.answer = hold.answer
  await openCorrection(world)

  // when Enter is pressed in the field, then again
  await world.field.fill(world.fixed)
  await world.field.press('Enter')
  await expect(world.save).toBeDisabled()
  await world.field.press('Enter')

  // then one request went, the field is read-only and still focused
  expect(world.state.bodies).toHaveLength(1)
  await expect(world.field).toHaveJSProperty('readOnly', true)
  await expect(world.field).toBeFocused()
  hold.release()
  await expect(world.dialog).toBeHidden()
})

test('[web-teacher-students/R8-S4] A mailed answer shows the notice for the new address', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog
  const world = await correctionWorld(page, playwright, baseURL)
  const old = world.address
  await openCorrection(world)

  // when Save is pressed
  await sendCorrection(world, world.fixed)

  // then the dialog is gone and the notice is for the new address, the old one nowhere
  await expect(world.dialog).toBeHidden()
  const notice = noticeOf(page, world.texts, world.fixed)
  await expect(notice).toBeVisible()
  await expect(noticeOf(page, world.texts, old)).toHaveCount(0)
  // and the region says it once, and her row shows the new address at once and after the reload
  await expect(world.announced(world.fixed)).toHaveCount(1)
  const row = world.table.getByRole('row').filter({ hasText: 'Anna Smith' })
  await expect(row).toContainText(world.fixed)
  await page.waitForTimeout(300)
  await expect(row).toContainText(world.fixed)
  await expect(row).not.toContainText(old)
  expect(
    await page.evaluate(
      (address) =>
        JSON.stringify({ ...localStorage, ...sessionStorage }).includes(
          address,
        ) || document.body.textContent!.includes(address),
      old,
    ),
  ).toBe(false)
  // and focus is on the new notice's Wrong address?, set once
  await expect(
    notice.getByRole('button', { name: world.texts.emailCorrect.open }),
  ).toBeFocused()
  const join = page.getByRole('button', {
    name: world.texts.students.joinLink.open,
  })
  await join.focus()
  await world.issuer.click({ trial: true })
  await page.waitForTimeout(200)
  await expect(join).toBeFocused()
  // and Close restores focus to the control that issued the first notice
  await notice
    .getByRole('button', { name: world.texts.mailedLink.close })
    .click()
  await expect(world.issuer).toBeFocused()
})

test('[web-teacher-students/R8-S5] A link answer shows the link box and its field has focus', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog, and an answer with a link and mailedTo
  const world = await correctionWorld(page, playwright, baseURL)
  const link = 'https://x.test/set-password#token=corrected'
  world.state.answer = (route) =>
    route.fulfill({
      status: 200,
      json: { setPasswordLink: link, mailedTo: world.fixed },
    })
  await openCorrection(world)

  // when Save is pressed
  await sendCorrection(world, world.fixed)

  // then the link box replaces the notice, its field has focus, and the region is empty
  const field = page.locator(`input[value="${link}"]`)
  await expect(field).toBeVisible()
  await expect(field).toBeFocused()
  await expect(noticeOf(page, world.texts, world.address)).toHaveCount(0)
  await expect(noticeOf(page, world.texts, world.fixed)).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: world.texts.issuedLink.copy }),
  ).toBeVisible()
  await expect(world.announced(world.fixed)).toHaveCount(0)
})

test('[web-teacher-students/R8-S6] An address that is taken is a field error', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog and a 409 EMAIL_TAKEN at the field
  const world = await correctionWorld(page, playwright, baseURL)
  world.state.answer = correctProblem(409, 'EMAIL_TAKEN', true)
  await openCorrection(world)
  const lists = world.state.lists

  // when Save is pressed
  await sendCorrection(world, 'bob@example.com')

  // then the message is below the field, invalid, described, no banner, focus on the field
  const message = world.dialog.getByText(en.errors.EMAIL_TAKEN)
  await expect(message).toBeVisible()
  await expect(world.field).toHaveValue('bob@example.com')
  await expect(world.field).toHaveAttribute('aria-invalid', 'true')
  const described = await world.field.getAttribute('aria-describedby')
  await expect(page.locator(`[id="${described}"]`)).toHaveText(
    en.errors.EMAIL_TAKEN,
  )
  await expect(world.dialog.getByRole('alert')).toHaveCount(0)
  await expect(world.field).toBeFocused()
  await expect(world.notice).toBeAttached()
  await expect(world.save).toBeEnabled()
  await page.waitForTimeout(200)
  expect(world.state.lists).toBe(lists)

  // and typing clears it
  await world.field.press('x')
  await expect(message).toHaveCount(0)
})

for (const [code, status, field, text] of [
  ['REQUIRED', 400, true, en.fieldErrors.REQUIRED],
  ['TOO_LONG', 400, true, en.fieldErrors.TOO_LONG],
  ['INVALID_FORMAT', 400, true, en.fieldErrors.INVALID_FORMAT],
  ['INVALID_TYPE', 400, true, en.fieldErrors.INVALID_TYPE],
  ['EMAIL_NOT_DELIVERABLE', 422, false, en.errors.EMAIL_NOT_DELIVERABLE],
] as const) {
  test(`[web-teacher-students/R8-S7] ${code} is a field error`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the dialog and the answer of this run
    const world = await correctionWorld(page, playwright, baseURL)
    world.state.answer = correctProblem(status, code, field)
    await openCorrection(world)
    const lists = world.state.lists

    // when Save is pressed
    await sendCorrection(world, 'bad@example.com')

    // then the message is below the field, the value is kept, focus is on the field, no banner
    await expect(world.dialog.getByText(text)).toBeVisible()
    await expect(world.field).toHaveValue('bad@example.com')
    await expect(world.field).toBeFocused()
    await expect(world.dialog.getByRole('alert')).toHaveCount(0)
    await page.waitForTimeout(200)
    expect(world.state.lists).toBe(lists)
  })
}

for (const [code, key] of [
  ['EMAIL_LOCKED', 'locked'],
  ['TARGET_ACCOUNT_DEACTIVATED', 'deactivated'],
] as const) {
  for (const how of ['click', 'enter'] as const) {
    test(`[web-teacher-students/R8-S8] ${code} is a banner, sent by ${how}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      // given the dialog and the 409
      const world = await correctionWorld(page, playwright, baseURL)
      world.state.answer = correctProblem(409, code)
      await openCorrection(world)
      const lists = world.state.lists

      // when it is sent
      await sendCorrection(world, world.fixed, how)

      // then the banner is in the dialog, Save is enabled, the value is kept
      await expect(world.dialog.getByRole('alert')).toHaveText(
        world.texts.emailCorrect.errors[key],
      )
      await expect(world.field).not.toHaveAttribute('aria-invalid')
      await expect(world.field).toHaveValue(world.fixed)
      await expect(world.save).toBeEnabled()
      // and the list loads again, and focus is on the control that sent it
      await expect.poll(() => world.state.lists).toBeGreaterThan(lists)
      if (how === 'enter') await expect(world.field).toBeFocused()
      else await expect(world.save).toBeFocused()

      // and after Cancel the notice is as it was
      await world.cancel.click()
      await expect(world.dialog).toBeHidden()
      await expect(world.notice).toBeVisible()
      await expect(world.wrong).toBeFocused()
    })
  }
}

for (const how of ['click', 'enter'] as const) {
  test(`[web-teacher-students/R8-S9] A rate-limited correction is a banner, sent by ${how}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the dialog and a 429
    const world = await correctionWorld(page, playwright, baseURL)
    world.state.answer = correctProblem(429, 'RATE_LIMITED')
    await openCorrection(world)
    const lists = world.state.lists

    // when it is sent
    await sendCorrection(world, world.fixed, how)

    // then the banner has no retry, Save is enabled, nothing reloads, focus is where it was
    await expect(world.dialog.getByRole('alert')).toHaveText(
      en.errors.RATE_LIMITED,
    )
    await expect(
      world.dialog.getByRole('button', { name: en.ui.tryAgain }),
    ).toHaveCount(0)
    await expect(world.save).toBeEnabled()
    await page.waitForTimeout(200)
    expect(world.state.lists).toBe(lists)
    if (how === 'enter') await expect(world.field).toBeFocused()
    else await expect(world.save).toBeFocused()
  })
}

for (const [name, answer, text, reloads] of [
  [
    '403 FORBIDDEN',
    correctProblem(403, 'FORBIDDEN'),
    en.errors.FORBIDDEN,
    false,
  ],
  [
    '403 CSRF_INVALID',
    correctProblem(403, 'CSRF_INVALID'),
    en.errors.CSRF_INVALID,
    false,
  ],
  [
    '500',
    correctProblem(500, 'INTERNAL_ERROR'),
    en.errors.INTERNAL_ERROR,
    true,
  ],
  [
    'a 400 with no field error',
    correctProblem(400, 'VALIDATION_FAILED'),
    en.errors.VALIDATION_FAILED,
    true,
  ],
  [
    'a network failure',
    ((route) => route.abort('failed')) as Answer,
    en.errors.generic,
    true,
  ],
  [
    'a 200 with an empty mailedTo',
    ((route) =>
      route.fulfill({ status: 200, json: { mailedTo: '' } })) as Answer,
    en.errors.generic,
    true,
  ],
  [
    'a 200 that is not JSON',
    ((route) => route.fulfill({ status: 200, body: '<html>' })) as Answer,
    en.errors.generic,
    true,
  ],
] as const) {
  test(`[web-teacher-students/R8-S10] Any other failure is a banner (${name})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the dialog and the failure of this run
    const world = await correctionWorld(page, playwright, baseURL)
    world.state.answer = answer
    await openCorrection(world)
    const lists = world.state.lists

    // when Save is pressed
    await sendCorrection(world, world.fixed)

    // then the banner shows the message, the value is kept, Save is enabled and has focus
    await expect(world.dialog.getByRole('alert')).toHaveText(text)
    await expect(world.field).toHaveValue(world.fixed)
    await expect(world.save).toBeEnabled()
    await expect(world.save).toBeFocused()
    // and the notice is not replaced, and the list loads again except after a 403
    await expect(world.notice).toBeAttached()
    if (reloads)
      await expect.poll(() => world.state.lists).toBeGreaterThan(lists)
    else {
      await page.waitForTimeout(200)
      expect(world.state.lists).toBe(lists)
    }
  })
}

test('[web-teacher-students/R8-S11] The student is gone: the dialog and the notice close, with the removal message', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog and a 404, and the list without her afterwards
  const world = await correctionWorld(page, playwright, baseURL)
  world.state.answer = (route) => {
    world.state.removed = true
    return correctProblem(404, 'NOT_FOUND')(route)
  }
  await openCorrection(world)
  const lists = world.state.lists

  // when Save is pressed
  await sendCorrection(world, world.fixed)

  // then both close, her row leaves, the removal message is shown and the list loads again
  await expect(world.dialog).toBeHidden()
  await expect(world.notice).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveText(
    en.students.remove.alreadyRemoved,
  )
  await expect(page.getByText('Anna Smith', { exact: true })).toHaveCount(0)
  await expect.poll(() => world.state.lists).toBeGreaterThan(lists)
  // and focus is on the next row's Remove, never <body>, and the typed address is gone
  await expect(
    page.getByRole('button', {
      name: en.students.remove.actionFor.replace('{{name}}', 'Boris Ivanov'),
    }),
  ).toBeFocused()
  await expect(page.getByText(world.fixed)).toHaveCount(0)
})

test('[web-teacher-students/R8-S12] Cancel, Escape and (in Chromium) a second Escape close the dialog', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given the dialog with a value typed
  const world = await correctionWorld(page, playwright, baseURL)
  for (const how of ['cancel', 'escape', 'twice'] as const) {
    // Chrome closes a <dialog> on a second Escape: the guard is proven on Chromium
    if (how === 'twice' && browserName !== 'chromium') continue
    await openCorrection(world)
    await world.field.fill(world.fixed)

    // when it is closed
    if (how === 'cancel') {
      await world.cancel.click()
    } else {
      await page.keyboard.press('Escape')
      if (how === 'twice') await page.keyboard.press('Escape')
    }

    // then it is gone, nothing was sent, the notice is as it was, focus is on Wrong address?
    await expect(world.dialog).toBeHidden()
    expect(world.state.bodies).toHaveLength(0)
    await expect(world.notice).toBeVisible()
    await expect(world.wrong).toBeFocused()
    expect(
      await page.evaluate(() => document.activeElement === document.body),
    ).toBe(false)
  }
  // and the typed value is gone: a new dialog holds the current address
  await openCorrection(world)
  await expect(world.field).toHaveValue(world.address)
})

test('[web-teacher-students/R8-S3] Escape twice during the request does not close the dialog (Chrome closes on a second one)', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog and a held request
  const world = await correctionWorld(page, playwright, baseURL)
  const hold = gated(mailedAnswer(world.fixed))
  world.state.answer = hold.answer
  await openCorrection(world)
  await sendCorrection(world, world.fixed)
  await expect(world.save).toBeDisabled()

  // when Escape is pressed twice
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')

  // then the dialog is still open, and closes only with the answer
  await expect(world.dialog).toBeVisible()
  hold.release()
  await expect(world.dialog).toBeHidden()
})

test('[web-teacher-students/R8-S14] The dialog texts are in Russian', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the notice in Russian and a locked account
  const world = await correctionWorld(page, playwright, baseURL, {
    language: 'ru',
  })
  world.state.answer = correctProblem(409, 'EMAIL_LOCKED')

  // when the dialog is opened and Save pressed
  await openCorrection(world)
  await sendCorrection(world, world.fixed)

  // then the texts come from the Russian resources, with the non-breaking space
  const texts = world.texts
  await expect(world.dialog.getByText(texts.emailCorrect.title)).toBeVisible()
  await expect(world.dialog.getByLabel(texts.emailCorrect.field)).toBeVisible()
  await expect(world.dialog.getByRole('alert')).toHaveText(
    texts.emailCorrect.errors.locked,
  )
  expect(texts.emailCorrect.errors.locked.startsWith('У\u00a0этой')).toBe(true)
  await expect(world.cancel).toHaveText(texts.emailCorrect.cancel)
})

async function noHorizontalScroll(page: Page) {
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
}

for (const language of ['en', 'ru'] as const) {
  test(`[web-teacher-students/R8-S13] The dialog fits a phone (${language})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given 360 px and a 200-character address
    await page.setViewportSize({ width: 360, height: 800 })
    const address = `${'a'.repeat(185)}@example.com`
    const world = await correctionWorld(page, playwright, baseURL, {
      language,
      address,
    })
    const fits = async () => {
      await noHorizontalScroll(page)
      const dialog = await stableBox(world.dialog)
      expect(dialog.x).toBeGreaterThan(0)
      expect(dialog.x + dialog.width).toBeLessThan(360)
      const save = await stableBox(world.save)
      const cancel = await stableBox(world.cancel)
      expect(cancel.y + cancel.height).toBeLessThan(save.y)
      expect(Math.round(cancel.width)).toBe(Math.round(save.width))
      const field = await stableBox(world.field)
      expect(field.y + field.height).toBeLessThan(cancel.y)
      expect(field.x).toBeGreaterThanOrEqual(dialog.x)
      expect(field.x + field.width).toBeLessThanOrEqual(dialog.x + dialog.width)
    }

    // then it fits idle, with the field error, with the 429 banner and with the locked banner
    await openCorrection(world)
    await expect(
      world.dialog.getByText(
        world.texts.emailCorrect.current.replace('{{email}}', address),
      ),
    ).toBeVisible()
    await fits()
    world.state.answer = correctProblem(409, 'EMAIL_TAKEN', true)
    await sendCorrection(world, world.fixed)
    await expect(
      world.dialog.getByText(world.texts.errors.EMAIL_TAKEN),
    ).toBeVisible()
    await fits()
    world.state.answer = correctProblem(429, 'RATE_LIMITED')
    await world.save.click()
    await expect(world.dialog.getByRole('alert')).toHaveText(
      world.texts.errors.RATE_LIMITED,
    )
    await fits()
    world.state.answer = correctProblem(409, 'EMAIL_LOCKED')
    await world.save.click()
    await expect(world.dialog.getByRole('alert')).toHaveText(
      world.texts.emailCorrect.errors.locked,
    )
    await fits()
    const banner = await stableBox(world.dialog.getByRole('alert'))
    const save = await stableBox(world.save)
    expect(banner.y + banner.height).toBeLessThan(save.y)
  })
}

test('[web-teacher-students/R6-S25] Tab reaches Send again, Wrong address?, Close, and the button opens the dialog', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given the notice with focus on Send again
  const world = await correctionWorld(page, playwright, baseURL)
  await world.sendAgain.focus()

  // when Tab is pressed
  const isMacWebKit = browserName === 'webkit' && process.platform === 'darwin'
  const tab = isMacWebKit ? 'Alt+Tab' : 'Tab'
  await page.keyboard.press(tab)

  // then focus is on Wrong address?, then on Close
  await expect(world.wrong).toBeFocused()
  await page.keyboard.press(tab)
  await expect(world.close).toBeFocused()

  // and Enter on Wrong address? opens the dialog with no request
  await world.wrong.focus()
  await page.keyboard.press('Enter')
  await expect(world.dialog).toBeVisible()
  expect(world.state.bodies).toHaveLength(0)
})

test('[web-teacher-students/R6-S26] The notice and the dialog do not run requests together', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the notice
  const world = await correctionWorld(page, playwright, baseURL)

  // when her resend is held, Wrong address? is disabled while Send again is busy
  const hold = gated(mailedAnswer(world.address))
  world.state.resend = hold.answer
  await world.sendAgain.click()
  await expect(world.sending).toBeDisabled()
  await expect(world.wrong).toBeDisabled()
  await expect(world.wrong).not.toHaveAttribute('aria-busy')
  hold.release()
  await expect(world.wrong).toBeEnabled()
  await expect(world.sendAgain).toBeFocused()

  // and while the dialog saves, Send again behind it is disabled and keeps its label
  const saving = gated(mailedAnswer(world.fixed))
  world.state.answer = saving.answer
  await openCorrection(world)
  await sendCorrection(world, world.fixed)
  await expect(world.save).toBeDisabled()
  await expect(world.sendAgain).toBeDisabled()
  await expect(world.sendAgain).toHaveText(world.texts.mailedLink.sendAgain)
  saving.release()
  await expect(world.dialog).toBeHidden()
})

for (const language of ['en', 'ru'] as const) {
  test(`[web-teacher-students/R6-S27] The notice with three buttons fits a phone (${language})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given 360 px and a 200-character address
    await page.setViewportSize({ width: 360, height: 800 })
    const address = `${'a'.repeat(185)}@example.com`
    const world = await correctionWorld(page, playwright, baseURL, {
      language,
      address,
    })
    const fits = async () => {
      await noHorizontalScroll(page)
      const box = await stableBox(world.notice)
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(360)
      const buttons = await world.notice.getByRole('button').all()
      expect(buttons).toHaveLength(3)
      const boxes = []
      for (const button of buttons) boxes.push(await stableBox(button))
      for (const [index, inner] of boxes.entries()) {
        expect(inner.x).toBeGreaterThanOrEqual(box.x)
        expect(inner.x + inner.width).toBeLessThanOrEqual(box.x + box.width)
        for (const other of boxes.slice(index + 1)) {
          const apart =
            other.x >= inner.x + inner.width + 4 - 0.5 ||
            inner.x >= other.x + other.width + 4 - 0.5 ||
            other.y >= inner.y + inner.height + 4 - 0.5 ||
            inner.y >= other.y + other.height + 4 - 0.5
          expect(apart).toBe(true)
        }
      }
      // no label is shortened: each button is as wide as its own label needs
      for (const button of buttons) {
        expect(
          await button.evaluate((node) => node.scrollWidth <= node.clientWidth),
        ).toBe(true)
      }
    }

    // then it fits idle, and with Wrong address? disabled while a resend runs
    await fits()
    const hold = gated(mailedAnswer(address))
    world.state.resend = hold.answer
    await world.sendAgain.click()
    await expect(world.wrong).toBeDisabled()
    await fits()
    hold.release()
    await expect(world.wrong).toBeEnabled()
  })
}

// ---- A student who has not used the invite, against the real backend (R1-S14) ----

const studentRowOf = (page: Page, texts: typeof en, email: string) =>
  page
    .getByRole('table', { name: texts.students.table })
    .getByRole('row')
    .filter({ hasText: email })

// Whether the row's actions are on their own line under the name, or beside it.
async function expectActions(row: Locator, under: boolean) {
  const cells = row.getByRole('cell')
  const name = await stableBox(cells.nth(0))
  const first = await stableBox(cells.nth(3).getByRole('link'))
  if (under) {
    expect(first.y).toBeGreaterThanOrEqual(name.y + name.height - 1)
    expect(Math.abs(first.x - name.x)).toBeLessThanOrEqual(1.5)
  } else {
    expect(first.y).toBeLessThan(name.y + name.height)
    expect(first.x).toBeGreaterThanOrEqual(name.x + name.width - 1)
  }
}

// The pairs of links and buttons of the page's content that touch or overlap.
function touchingControls(page: Page) {
  return page.evaluate(() => {
    const controls = [...document.querySelectorAll('main a, main button')]
      .map((node) => ({
        text: node.textContent,
        box: node.getBoundingClientRect(),
      }))
      .filter(({ box }) => box.width > 1 && box.height > 1)
    return controls.flatMap(({ text, box }, index) =>
      controls
        .slice(index + 1)
        .filter(
          (other) =>
            Math.max(
              other.box.left - box.right,
              box.left - other.box.right,
              other.box.top - box.bottom,
              box.top - other.box.bottom,
            ) < 1,
        )
        .map((other) => `${text} / ${other.text}`),
    )
  })
}

test('[web-teacher-students/R1-S14] The invited row against the real backend fits every width', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.slow()
  // given a teacher with one student who has set a password
  const teacher = await createTeacherAndLoginInUi(
    page,
    playwright,
    baseURL,
    'Tina',
  )
  const anna = await createStudent(playwright, baseURL, teacher, {
    name: 'Anna Smith',
  })

  // then the actions are beside the name, at 1280 in Russian and at 1024 in English
  for (const [code, width] of [
    ['ru', 1280],
    ['en', 1024],
  ] as const) {
    const texts = code === 'ru' ? ru : en
    await chooseLanguage(page, code)
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/teacher/students')
    const row = studentRowOf(page, texts, anna.email)
    await expect(row).toBeVisible()
    await expectActions(row, false)
  }

  // when a second student is added who has not set a password
  const boris = {
    name: 'Boris Ivanov',
    email: `e2e-invited-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`,
  }
  await post(page, 'teacher/students', {
    ...boris,
    timeZone: 'Europe/Moscow',
    nativeLanguage: 'ru',
  })

  for (const code of ['en', 'ru'] as const) {
    const texts = code === 'ru' ? ru : en
    await chooseLanguage(page, code)
    for (const width of [360, 1024, 1280, 1440]) {
      // and the page is loaded again and "Send invite again" is pressed
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/teacher/students')
      const invited = studentRowOf(page, texts, boris.email)
      const other = studentRowOf(page, texts, anna.email)
      const named = (template: string, name: string) =>
        template.replace('{{name}}', name)
      const send = invited.getByRole('button', {
        name: named(texts.students.resendInvite.aria, boris.name),
      })
      await send.click()

      // then the link box is shown
      await expect(
        page.getByLabel(named(texts.issuedLink.label, boris.name)),
      ).toBeVisible()
      await expect(send).toBeEnabled()

      // and only the second student has the badge and the invite actions
      const badgeText = invited.getByText(texts.students.inviteNotUsed, {
        exact: true,
      })
      await expect(badgeText).toBeVisible()
      await expect(other.getByText(texts.students.inviteNotUsed)).toHaveCount(0)
      const { students } = texts
      for (const [row, name, actions] of [
        [
          invited,
          boris.name,
          [
            ['link', students.dictionary],
            ['button', students.resendInvite],
            ['button', students.changeEmail],
            [
              'button',
              {
                label: students.remove.action,
                aria: students.remove.actionFor,
              },
            ],
          ],
        ],
        [
          other,
          anna.name,
          [
            ['link', students.dictionary],
            ['button', students.resetLink],
            [
              'button',
              {
                label: students.remove.action,
                aria: students.remove.actionFor,
              },
            ],
          ],
        ],
      ] as const) {
        const cell = row.getByRole('cell').nth(3)
        // No other action: neither invite action on the row of a student with a password.
        await expect(cell.locator('a, button')).toHaveCount(actions.length)
        for (const [role, action] of actions) {
          const control = cell.getByRole(role, {
            name: named(action.aria, name),
          })
          await expect(control).toContainText(action.label)
          await expect(control.locator('svg')).toBeVisible()
        }
      }

      // and the actions of both rows are under the name in ru, and in en at 1024
      if (width > 360) {
        const under = code === 'ru' || width === 1024
        await expectActions(invited, under)
        await expectActions(other, under)
      }

      // and the badge overlaps no other column
      const cells = invited.getByRole('cell')
      const name = await stableBox(cells.nth(0))
      const badge = await stableBox(badgeText.locator('..'))
      expect(badge.x + badge.width).toBeLessThanOrEqual(
        name.x + name.width + 0.5,
      )
      for (const index of [1, 2, 3]) {
        const column = await stableBox(cells.nth(index))
        const overlaps =
          badge.x < column.x + column.width - 0.5 &&
          column.x < badge.x + badge.width - 0.5 &&
          badge.y < column.y + column.height - 0.5 &&
          column.y < badge.y + badge.height - 0.5
        expect(overlaps, `the badge and column ${index}`).toBe(false)
      }

      // and no button touches another, with no horizontal scroll
      expect(await touchingControls(page)).toEqual([])
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
    }
  }
})

// ---- A refused link request's alert in the student's row (R3-S16, R3-S21) ----

const linkRequests = '**/api/teacher/students/*/reset-link'

async function mockRows(
  page: Page,
  students: { id: string; name: string; hasPassword?: boolean }[],
) {
  await page.route('**/api/teacher/students?*', (route) =>
    route.fulfill({
      json: pageOf(
        students.map((student) => ({
          email: `${student.id}@example.com`,
          timeZone: 'Europe/Berlin',
          active: true,
          nativeLanguage: 'en',
          ...student,
        })),
      ),
    }),
  )
}

const rowFollow = (page: Page, texts: typeof en, id: string) =>
  studentRowOf(page, texts, `${id}@example.com`).locator(
    'xpath=following-sibling::tr[1]',
  )

const failedLink = problemAnswer(500, 'INTERNAL_ERROR')

for (const width of [1280, 360]) {
  test(`[web-teacher-students/R3-S16] The pressed button does not move when its alert appears at ${width} px`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.slow()
    await page.setViewportSize({ width, height: 800 })
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
    await page.route(linkRequests, failedLink)

    for (const invited of [false, true]) {
      // given three students, with a password or (invited) without one
      const names = ['Anna Smith', 'Boris Ivanov', 'Clara Weber']
      await mockRows(
        page,
        names.map((name, index) => ({
          id: `s${index + 1}`,
          name,
          hasPassword: !invited,
        })),
      )
      const action = invited ? en.students.resendInvite : en.students.resetLink
      const linkOf = (index: number) =>
        page.getByRole('button', {
          name: action.aria.replace('{{name}}', names[index]),
        })
      const alertOf = (id: string) => rowFollow(page, en, id).getByRole('alert')

      for (const older of [false, true]) {
        const site = `${action.label}${older ? ' with an older alert' : ''}`
        await page.goto('/teacher/students')
        await expect(linkOf(2)).toBeVisible()
        if (older) {
          await linkOf(0).click()
          await expect(alertOf('s1')).toHaveText(en.errors.INTERNAL_ERROR)
        }
        const before = await boxInMiddle(linkOf(1))
        const olderBefore = older ? await stableBox(alertOf('s1')) : undefined

        // when the second row's link button is pressed and the failure arrives
        await linkOf(1).click()

        // then the alert is below the second row and nothing above it has moved
        await expect(alertOf('s2')).toHaveText(en.errors.INTERNAL_ERROR)
        await expect(linkOf(1)).toBeEnabled()
        await expectNotMoved(linkOf(1), before, site)
        expect(
          (await stableBox(alertOf('s2'))).y,
          `${site}: alert below the button`,
        ).toBeGreaterThanOrEqual(before.y + before.height)
        if (olderBefore) {
          await expectNotMoved(alertOf('s1'), olderBefore, `${site}: older`)
        }
        await expect(page.getByRole('main').getByRole('alert')).toHaveCount(
          older ? 2 : 1,
        )
      }
    }
  })
}

for (const [code, copy] of [
  ['en', en],
  ['ru', ru],
] as const) {
  test(`[web-teacher-students/R3-S21] A row alert fits a phone (${code})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the 360 px screen and a student with a long name and no password
    await page.setViewportSize({ width: 360, height: 800 })
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
    await mockRows(page, [{ id: 's1', name: longName, hasPassword: false }])
    await page.route(
      linkRequests,
      problemAnswer(409, 'TARGET_ACCOUNT_DEACTIVATED'),
    )
    if (code === 'ru') await chooseLanguage(page, 'ru')
    await page.goto('/teacher/students')
    const send = page.getByRole('button', {
      name: copy.students.resendInvite.aria.replace('{{name}}', longName),
    })
    const follow = rowFollow(page, copy, 's1')

    // when her row shows the deactivated-account alert
    await send.click()
    await expect(follow.getByRole('alert')).toHaveText(
      copy.errors.TARGET_ACCOUNT_DEACTIVATED,
    )
    await expect(send).toBeEnabled()

    // then it wraps inside the screen and touches nothing
    await expectRowMessagesFit(page, 1)

    // and so does an alert above her link box
    await page.unroute(linkRequests)
    let requests = 0
    await page.route(linkRequests, (route) =>
      requests++ === 0
        ? route.fulfill({
            status: 201,
            json: { link: 'https://teachdash.example/set-password#token=abc' },
          })
        : failedLink(route),
    )
    await page.goto('/teacher/students')
    await send.click()
    await expect(follow.locator('input[readonly]')).toBeVisible()
    await send.click()
    await expect(follow.getByRole('alert')).toHaveText(
      copy.errors.INTERNAL_ERROR,
    )
    await expect(follow.locator('input[readonly]')).toBeVisible()
    await expectRowMessagesFit(page, 1)
  })
}

for (const code of ['en', 'ru'] as const) {
  test(`[web-teacher-students/R11-S14] Search and pager fit a 360 px screen (${code})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const copy = code === 'ru' ? ru : en
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
    const all = Array.from({ length: 45 }, (_, index) => ({
      id: `p${index}`,
      name: `Student Number ${index + 1}`,
      email: `student${index + 1}@example.com`,
      timeZone: 'Europe/Berlin',
      active: true,
      nativeLanguage: 'en',
    }))
    await page.route('**/api/teacher/students?*', (route) => {
      const params = new URL(route.request().url()).searchParams
      const items = params.has('q') ? [] : all.slice(0, 20)
      return route.fulfill({
        json: { items, total: params.has('q') ? 0 : all.length },
      })
    })
    if (code === 'ru') {
      await page.goto('/teacher/students')
      await chooseLanguage(page, 'ru')
    }
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/teacher/students')
    await expect(
      page.getByRole('table', { name: copy.students.table }),
    ).toBeVisible()

    // the label sits above a full-width field
    const field = page.getByRole('searchbox', {
      name: copy.students.search.label,
    })
    const fieldBox = await stableBox(field)
    const labelBox = await stableBox(
      page.getByText(copy.students.search.label, { exact: true }),
    )
    expect(labelBox.y + labelBox.height).toBeLessThanOrEqual(fieldBox.y + 0.5)

    // each pager is a row as wide as the field: Previous, the text centred, Next
    const pagers = page.getByRole('navigation', {
      name: copy.adminTeachers.pager.label,
    })
    await expect(pagers).toHaveCount(2)
    for (const pager of await pagers.all()) {
      const row = await stableBox(pager)
      const previous = await stableBox(
        pager.getByRole('button', {
          name: copy.adminTeachers.pager.previous,
        }),
      )
      const next = await stableBox(
        pager.getByRole('button', { name: copy.adminTeachers.pager.next }),
      )
      const text = await stableBox(
        pager.getByText(
          copy.adminTeachers.pager.page
            .replace('{{page}}', '1')
            .replace('{{pages}}', '3'),
        ),
      )
      expect(Math.abs(row.width - fieldBox.width)).toBeLessThanOrEqual(1)
      expect(Math.abs(previous.x - row.x)).toBeLessThanOrEqual(1)
      expect(
        Math.abs(next.x + next.width - (row.x + row.width)),
      ).toBeLessThanOrEqual(1)
      expect(
        Math.abs(text.x + text.width / 2 - (row.x + row.width / 2)),
      ).toBeLessThanOrEqual(1)
      for (const button of [previous, next]) {
        expect(button.height).toBeGreaterThanOrEqual(fieldBox.height - 0.5)
      }
    }
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)

    // and a 200-character search with no result
    await field.fill('a'.repeat(200))
    await field.press('Enter')
    await expect(page.getByText(copy.students.search.noMatch)).toBeVisible()
    await expect(
      page.getByRole('button', { name: copy.students.search.clear }),
    ).toBeVisible()
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0)
  })
}
