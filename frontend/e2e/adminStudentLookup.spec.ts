import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, loginAsAdminInUi } from './accounts'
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
