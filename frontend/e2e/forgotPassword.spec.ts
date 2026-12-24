import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { fieldMessage, settle } from './layout'

// The session check and the reset request are mocked: the reset limits of the dev stack are
// low and shared by every project.
const problem = (status: number, code: string) => ({
  status,
  contentType: 'application/problem+json',
  body: JSON.stringify({ status, code }),
})

// 100 characters.
const ADDRESS = `${'a'.repeat(64)}@${'b'.repeat(31)}.com`

type Text = typeof en

async function setLanguage(page: Page, code: 'en' | 'ru') {
  await page.addInitScript(
    (value) => localStorage.setItem('teachdash.lang', value),
    code,
  )
}

async function stubSession(page: Page, answer: 'nobody' | 'held' | 'failed') {
  await page.unroute('**/api/me')
  await page.route('**/api/me', (route) => {
    if (answer === 'held') return undefined
    return answer === 'failed'
      ? route.abort()
      : route.fulfill(problem(401, 'UNAUTHENTICATED'))
  })
}

async function stubReset(page: Page, status: 202 | 429) {
  await page.unroute('**/api/password-resets')
  await page.route('**/api/password-resets', (route) =>
    status === 202
      ? route.fulfill({ status: 202, body: '' })
      : route.fulfill(problem(429, 'RATE_LIMITED')),
  )
}

async function boxOf(locator: ReturnType<Page['locator']>) {
  const box = await locator.boundingBox()
  expect(box, 'the element has a box').not.toBeNull()
  return box!
}

async function tokenPx(page: Page, token: string) {
  return page.evaluate((name) => {
    const probe = document.createElement('div')
    probe.style.width = `var(${name})`
    document.body.append(probe)
    const value = probe.getBoundingClientRect().width
    probe.remove()
    return value
  }, token)
}

async function expectNoScrollNothingCut(page: Page, state: string) {
  await settle(page)
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )
  expect(overflow, `${state}: no horizontal scroll`).toBeLessThanOrEqual(0)
  const elements = await page
    .locator('main :is(h1, p, a, button, label, div)')
    .all()
  expect(elements.length, state).toBeGreaterThan(0)
  for (const element of elements) {
    const cut = await element.evaluate(
      (node) => node.scrollWidth - node.clientWidth,
    )
    expect(cut, `${state}: nothing cut`).toBeLessThanOrEqual(0)
  }
}

const emailField = (page: Page, text: Text) =>
  page.getByLabel(text.login.email, { exact: true })
const submit = (page: Page, text: Text) =>
  page.getByRole('button', { name: text.forgotPassword.submit })

async function openForm(page: Page, text: Text) {
  await page.goto('/forgot-password')
  await expect(emailField(page, text)).toBeVisible()
}

async function showRequired(page: Page, text: Text) {
  await submit(page, text).click()
  await expect(await fieldMessage(emailField(page, text))).toHaveText(
    text.fieldErrors.REQUIRED,
  )
}

async function showRateLimited(page: Page, text: Text) {
  await stubReset(page, 429)
  await emailField(page, text).fill(ADDRESS)
  await submit(page, text).click()
  await expect(page.getByRole('alert')).toHaveText(text.errors.RATE_LIMITED)
}

async function showConfirmation(page: Page, text: Text) {
  await stubReset(page, 202)
  await emailField(page, text).fill(ADDRESS)
  await submit(page, text).click()
  await expect(page.getByText(text.forgotPassword.sent)).toBeVisible()
}

test('[web-auth/R9-S16] The page fits a phone', async ({ page }) => {
  expect(ADDRESS).toHaveLength(100)
  await page.setViewportSize({ width: 360, height: 800 })
  await stubSession(page, 'nobody')
  for (const [code, text] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    await setLanguage(page, code)
    await openForm(page, text)
    await expectNoScrollNothingCut(page, `${code} form`)

    await showRequired(page, text)
    await expectNoScrollNothingCut(page, `${code} required`)

    await showRateLimited(page, text)
    await expectNoScrollNothingCut(page, `${code} rate limited`)

    await showConfirmation(page, text)
    await expectNoScrollNothingCut(page, `${code} confirmation`)

    // the address wraps inside its banner
    const line = page.getByText(
      text.forgotPassword.sentTo.replace('{{email}}', ADDRESS),
    )
    const { height, lineHeight } = await line.evaluate((node) => ({
      height: node.getBoundingClientRect().height,
      lineHeight: parseFloat(getComputedStyle(node).lineHeight),
    }))
    expect(height, `${code} wraps`).toBeGreaterThan(lineHeight * 1.5)
  }
})

// From the start of the document, whatever has the focus now.
async function expectSelectFirstTabStop(page: Page, text: Text, state: string) {
  await page.evaluate(() => {
    document.body.tabIndex = -1
    document.body.focus()
    document.body.removeAttribute('tabindex')
  })
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('combobox', { name: text.uiLanguage.label }),
    state,
  ).toBeFocused()
}

const bandBottom = async (page: Page) => {
  const band = await boxOf(page.getByRole('banner'))
  return band.y + band.height
}

test('[web-client/R43-S10] The forgot-password page uses the same frame and offset', async ({
  page,
}) => {
  for (const [code, text] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    await setLanguage(page, code)
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 })

      // the offset of the login title, and the gap under it, are the references
      await stubSession(page, 'nobody')
      await page.goto('/login')
      await expect(emailField(page, text)).toBeVisible()
      const loginTitle = await boxOf(page.getByRole('heading'))
      const offset = loginTitle.y - (await bandBottom(page))
      const label = await boxOf(page.locator('main label').first())
      const titleGap = label.y - (loginTitle.y + loginTitle.height)
      const expected = Math.min(
        await tokenPx(page, '--form-width'),
        width - 2 * (await tokenPx(page, '--space-group')),
      )

      const check = async (state: string, heading = true) => {
        const where = `${code} ${width} ${state}`
        await settle(page)
        await expect(page.getByRole('banner'), where).toHaveCount(1)
        if (heading) {
          const title = page.getByRole('heading')
          await expect(title, where).toHaveCount(1)
          await expect(title, where).toHaveText(text.forgotPassword.title)
          const box = await boxOf(title)
          expect(box.y - (await bandBottom(page)), where).toBeCloseTo(offset, 0)
        }
        const column = await boxOf(page.locator('main'))
        expect(column.width, where).toBeCloseTo(expected, 0)
        expect(column.x + column.width / 2, where).toBeCloseTo(width / 2, 0)
        await expectNoScrollNothingCut(page, where)
        await expectSelectFirstTabStop(page, text, where)
      }

      await openForm(page, text)
      await check('form')
      const title = await boxOf(page.getByRole('heading'))
      const intro = await boxOf(page.getByText(text.forgotPassword.intro))
      expect(intro.y - (title.y + title.height), 'under the title').toBeCloseTo(
        titleGap,
        0,
      )

      await showRequired(page, text)
      await check('field error')

      await showRateLimited(page, text)
      await check('rate limited')

      await showConfirmation(page, text)
      await check('confirmation')

      await stubSession(page, 'held')
      await page.goto('/forgot-password')
      await expect(page.getByText(text.ui.loading)).toBeVisible()
      await check('loading', false)

      await stubSession(page, 'failed')
      await page.goto('/forgot-password')
      await expect(page.getByText(text.startup.error)).toBeVisible()
      await check('startup error', false)
    }
  }
})

test('[web-auth/R10-S2] The login link is the next tab stop and opens an empty form', async ({
  page,
  browserName,
}) => {
  await stubSession(page, 'nobody')
  await page.goto('/login')
  await emailField(page, en).fill('anna@example.com')

  // macOS WebKit needs Option+Tab to visit links.
  const isMacWebKit = browserName === 'webkit' && process.platform === 'darwin'
  await page.getByRole('button', { name: en.login.submit }).focus()
  await page.keyboard.press(isMacWebKit ? 'Alt+Tab' : 'Tab')
  await expect(
    page.getByRole('link', { name: en.login.forgotPassword }),
  ).toBeFocused()
  await page.keyboard.press('Enter')

  await expect(
    page.getByRole('heading', { name: en.forgotPassword.title }),
  ).toBeVisible()
  await expect(emailField(page, en)).toHaveValue('')
  const url = new URL(page.url())
  expect(url.pathname).toBe('/forgot-password')
  expect(url.href).not.toMatch(/[?#]/)
})

test('[web-auth/R10-S3] The link and the help text fit a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await stubSession(page, 'nobody')
  for (const [code, text] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    await setLanguage(page, code)
    await page.goto('/login')
    const link = page.getByRole('link', { name: text.login.forgotPassword })
    const help = page.getByText(text.login.linkHint)
    for (const element of [link, help]) {
      await expect(element).toBeVisible()
      const box = await boxOf(element)
      expect(box.x, code).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width, code).toBeLessThanOrEqual(360)
    }
    await expectNoScrollNothingCut(page, `${code} login`)
  }
})
