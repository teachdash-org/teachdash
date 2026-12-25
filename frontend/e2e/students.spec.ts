import { expect, test, type Locator, type Page } from '@playwright/test'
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
  const region = page.getByRole('main').getByRole('status')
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
