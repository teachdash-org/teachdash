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
import { chooseLanguage, createTeacherAndLoginInUi, pageOf } from './accounts'
import { holdAnswers } from './hold'
import { headerBox, settle, stableBox } from './layout'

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
  // The "Dictionary" link is the row's first stop (R7).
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

test('[web-teacher-students/R6-S3] After Password reset link in mail mode the row button is busy, then focus stays on it and Tab reaches Send again and Close', async ({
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
