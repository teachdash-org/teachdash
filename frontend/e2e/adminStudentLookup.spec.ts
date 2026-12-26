import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  chooseLanguage,
  createStudent,
  createTeacherWithJoinLink,
  loginAsAdminInUi,
} from './accounts'
import { settle, stableBox } from './layout'

async function fitsTheScreen(page: Page) {
  await settle(page)
  const measured = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }))
  expect(measured.scroll).toBeLessThanOrEqual(measured.viewport)
}

// The whole text is inside the screen and nothing of it is clipped.
async function expectUncut(locator: Locator) {
  const box = await stableBox(locator)
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(360)
  const overflow = await locator.evaluate(
    (node) => node.scrollWidth - node.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
}

async function lines(locator: Locator) {
  return locator.evaluate((node) => {
    const range = document.createRange()
    range.selectNodeContents(node)
    return new Set([...range.getClientRects()].map((rect) => rect.top)).size
  })
}

async function expectApart(a: Locator, b: Locator) {
  const first = await stableBox(a)
  const second = await stableBox(b)
  const apart =
    second.x >= first.x + first.width + 4 ||
    second.y >= first.y + first.height + 4
  expect(apart).toBe(true)
}

for (const [language, texts] of [
  ['en', en],
  ['ru', ru],
] as const) {
  test(`[web-admin-teachers/R9-S14] The result fits a phone (${language})`, async ({
    page,
  }) => {
    // given the 360 px screen and a student with long values
    await page.setViewportSize({ width: 360, height: 800 })
    const email = `${'a'.repeat(188)}@example.com`
    const name = `Аннабелла-Мария ${'Константинопольская'.repeat(3)}`
    const zone = 'America/Argentina/ComodRivadavia'
    let found = true
    await page.route('**/api/admin/students/lookup', (route) =>
      found
        ? route.fulfill({
            json: {
              id: '900000',
              name,
              email,
              timeZone: zone,
              active: true,
              nativeLanguage: 'ru',
            },
          })
        : route.fulfill({
            status: 404,
            contentType: 'application/problem+json',
            body: JSON.stringify({ status: 404, code: 'NOT_FOUND' }),
          }),
    )
    await loginAsAdminInUi(page)
    await chooseLanguage(page, language)
    const field = page.getByLabel(texts.studentLookup.email)
    const find = page.getByRole('button', { name: texts.studentLookup.submit })

    // when
    await field.fill(email)
    await find.click()

    // then the result wraps inside the screen
    const heading = page.getByRole('heading', { level: 3, name })
    await expect(heading).toBeVisible()
    await fitsTheScreen(page)
    const address = page.getByRole('definition').filter({ hasText: email })
    const timeZone = page.getByRole('definition').filter({ hasText: 'Comod' })
    for (const value of [heading, address, timeZone]) await expectUncut(value)
    expect(await lines(heading)).toBeGreaterThan(1)
    expect(await lines(address)).toBeGreaterThan(1)
    await expectApart(field, find)
    await expectApart(find, heading)

    // and so does the field error
    await field.fill('')
    await find.click()
    const error = page.getByText(texts.fieldErrors.REQUIRED)
    await expect(error).toBeVisible()
    await fitsTheScreen(page)
    await expectUncut(error)
    await expectApart(field, find)
    await expectApart(find, error)

    // and the not-found text
    found = false
    await field.fill(email)
    await find.click()
    const none = page.getByRole('paragraph').filter({
      hasText: texts.studentLookup.none,
    })
    await expect(none).toBeVisible()
    await fitsTheScreen(page)
    await expectUncut(none)
    await expectApart(find, none)
  })
}

test('[web-admin-teachers/R11-S15] An admin sends a real student a link', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a student of a teacher on the real stack, in response mode
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  const teacher = await createTeacherWithJoinLink(
    playwright,
    baseURL,
    `Lookup Teacher ${unique}`,
  )
  const student = await createStudent(playwright, baseURL, teacher, {
    name: 'Lookup Student',
  })
  await loginAsAdminInUi(page)

  // when
  await page.getByLabel(en.studentLookup.email).fill(student.email)
  await page.getByRole('button', { name: en.studentLookup.submit }).click()
  await page.getByRole('button', { name: en.studentLookup.send }).click()

  // then
  await expect(
    page.getByRole('definition').getByRole('link', { name: teacher.name }),
  ).toBeVisible()
  await expect(
    page.getByLabel(en.issuedLink.label.replace('{{name}}', student.name)),
  ).toHaveValue(/\/set-password#token=.+/)
})

// Every button of the box keeps clear of the box edge and of the other buttons.
async function expectButtonsInside(box: Locator) {
  const outer = await stableBox(box)
  const buttons = await box.getByRole('button').all()
  expect(buttons.length).toBeGreaterThan(1)
  for (const [index, button] of buttons.entries()) {
    const inner = await stableBox(button)
    expect(inner.x).toBeGreaterThanOrEqual(outer.x + 4)
    expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width - 4)
    expect(inner.y + inner.height).toBeLessThanOrEqual(
      outer.y + outer.height - 4,
    )
    await expectUncut(button)
    for (const other of buttons.slice(index + 1)) {
      await expectApart(button, other)
    }
  }
}

for (const [language, texts] of [
  ['en', en],
  ['ru', ru],
] as const) {
  test(`[web-admin-teachers/R11-S16] The box, the notice and the errors fit a phone (${language})`, async ({
    page,
  }) => {
    // given the 360 px screen, a found student and link answers released one by one
    await page.setViewportSize({ width: 360, height: 800 })
    const email = `${'a'.repeat(188)}@example.com`
    const name = 'Аннабелла-Мария Константинопольская'
    await page.route('**/api/admin/students/lookup', (route) =>
      route.fulfill({
        json: {
          id: '900000',
          name,
          email,
          timeZone: 'America/Argentina/ComodRivadavia',
          active: true,
          nativeLanguage: 'ru',
        },
      }),
    )
    await page.route('**/api/admin/students/900000/teachers', (route) =>
      route.fulfill({ json: [] }),
    )
    let release = () => {}
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    const answers = [
      {
        status: 201,
        json: {
          link: `https://x.test/set-password#token=${'t'.repeat(200)}`,
        },
      },
      { status: 202, json: { mailedTo: email } },
      { status: 201, json: {} },
      {
        status: 409,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          status: 409,
          code: 'TARGET_ACCOUNT_DEACTIVATED',
        }),
      },
    ]
    let sent = 0
    await page.route('**/api/admin/users/900000/reset-link', async (route) => {
      const answer = answers[sent++]
      await held
      await route.fulfill(answer)
    })
    await loginAsAdminInUi(page)
    await chooseLanguage(page, language)
    await page.getByLabel(texts.studentLookup.email).fill(email)
    await page.getByRole('button', { name: texts.studentLookup.submit }).click()
    const send = page.getByRole('button', { name: texts.studentLookup.send })
    // The student's box is the only section inside the lookup's.
    const box = page.locator('section section')
    const alert = page.getByRole('alert')

    // when the request is held, then the button is busy
    await send.click()
    const busy = page.getByRole('button', {
      name: texts.studentLookup.sending,
    })
    await expect(busy).toBeDisabled()
    await fitsTheScreen(page)
    await expectUncut(busy)

    // and the link box
    release()
    await expect(box).toBeVisible()
    await fitsTheScreen(page)
    await expectUncut(box)
    await expectApart(send, box)
    await expectButtonsInside(box)
    await box.getByRole('button', { name: texts.issuedLink.close }).click()

    // and the notice
    await send.click()
    const notice = box.getByText(
      texts.mailedLink.text.replace('{{email}}', email),
    )
    await expect(notice).toBeVisible()
    await fitsTheScreen(page)
    await expectUncut(notice)
    expect(await lines(notice)).toBeGreaterThan(1)
    await expectApart(send, box)
    await expectButtonsInside(box)
    await box.getByRole('button', { name: texts.mailedLink.close }).click()

    // and the alert of a link that cannot be shown
    await send.click()
    await expect(alert).toContainText(texts.studentLookup.send)
    await fitsTheScreen(page)
    await expectUncut(alert)
    await expectApart(send, alert)

    // and the alert of a deactivated account, where the button stood
    await send.click()
    await expect(alert).toHaveText(texts.studentLookup.deactivated)
    await expect(send).toHaveCount(0)
    await fitsTheScreen(page)
    await expectUncut(alert)
  })
}
