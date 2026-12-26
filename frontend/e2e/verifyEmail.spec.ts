import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { settle } from './layout'

// The API is mocked to reach each state on demand; [web-auth/R12-S1] in join.spec.ts uses the
// real verification endpoint.
type Answer = 'held' | 410 | 409 | 500

// WebKit on macOS stops at a link only with Option held.
const tabKey = (browserName: string) =>
  browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab'

const problem = (status: number, code: string) => ({
  status,
  contentType: 'application/problem+json',
  body: JSON.stringify({ status, code }),
})

const codes = {
  410: 'LINK_INVALID',
  409: 'EMAIL_TAKEN',
  500: 'INTERNAL_ERROR',
} as const

async function stub(page: Page, answer: Answer, role?: 'STUDENT') {
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await page.route('**/api/me', (route) =>
    route.fulfill(
      role
        ? {
            json: {
              id: '1',
              name: 'Anna Smith',
              email: 'anna@example.com',
              role,
              timeZone: 'UTC',
              nativeLanguage: 'en',
            },
          }
        : problem(401, 'UNAUTHENTICATED'),
    ),
  )
  await page.route('**/api/email-verifications', (route) =>
    answer === 'held'
      ? undefined
      : route.fulfill(problem(answer, codes[answer])),
  )
}

// A fragment-only change is not a reload, so leave the page first.
async function openVerify(page: Page, fragment = '#token=abc') {
  await page.goto('about:blank')
  await page.goto(`/verify-email${fragment}`)
}

async function setLanguage(page: Page, code: 'en' | 'ru') {
  await page.addInitScript(
    (value) => localStorage.setItem('teachdash.lang', value),
    code,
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

async function titleOffset(page: Page) {
  const band = await boxOf(page.getByRole('banner'))
  const heading = page.getByRole('heading')
  await expect(heading).toHaveCount(1)
  const title = await boxOf(heading)
  return title.y - (band.y + band.height)
}

async function expectNoScrollNothingCut(page: Page, state: string) {
  await settle(page)
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )
  expect(overflow, `${state}: no horizontal scroll`).toBeLessThanOrEqual(0)
  const texts = await page.locator('main :is(h1, p, a, button)').all()
  expect(texts.length, state).toBeGreaterThan(1)
  for (const element of texts) {
    const cut = await element.evaluate(
      (node) => node.scrollWidth - node.clientWidth,
    )
    expect(cut, `${state}: nothing cut`).toBeLessThanOrEqual(0)
  }
}

test('[web-auth/R12-S17] The page fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  for (const code of ['en', 'ru'] as const) {
    const text = code === 'ru' ? ru : en
    await setLanguage(page, code)
    const states = [
      ['', 500, text.verifyEmail.incompleteLink],
      ['#token=abc', 410, text.verifyEmail.linkInvalid],
      ['#token=abc', 409, text.errors.EMAIL_TAKEN],
      ['#token=abc', 500, text.errors.INTERNAL_ERROR],
    ] as const
    for (const [fragment, status, message] of states) {
      await stub(page, status)
      await openVerify(page, fragment)
      await expect(page.getByRole('alert')).toHaveText(message)
      await expectNoScrollNothingCut(page, `${code} ${message}`)
    }
  }
})

test('[web-client/R43-S9] The verify-email page uses the same frame and offset', async ({
  page,
  browserName,
}) => {
  test.setTimeout(120_000)
  for (const code of ['en', 'ru'] as const) {
    const text = code === 'ru' ? ru : en
    await setLanguage(page, code)
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 })

      // the offset of the login title is the reference
      await stub(page, 'held')
      await page.goto('/login')
      await expect(
        page.getByRole('heading', { name: text.login.title }),
      ).toBeVisible()
      const login = Math.round(await titleOffset(page))
      const formWidth = await tokenPx(page, '--form-width')
      const gutter = await tokenPx(page, '--space-group')
      const column = Math.min(formWidth, width - 2 * gutter)

      for (const role of [undefined, 'STUDENT'] as const) {
        const states = [
          ['loading', '#token=abc', 'held', text.ui.loading],
          ['no token', '', 'held', text.verifyEmail.incompleteLink],
          [
            '410',
            '#token=abc',
            410,
            role
              ? text.verifyEmail.linkInvalidSignedIn
              : text.verifyEmail.linkInvalid,
          ],
          ['retryable', '#token=abc', 500, text.errors.INTERNAL_ERROR],
        ] as const
        for (const [name, fragment, answer, message] of states) {
          const run = `${code} ${width} ${role ?? 'visitor'} ${name}`
          await stub(page, answer, role)
          await openVerify(page, fragment)

          await expect(page.getByText(message), run).toBeVisible()
          await expect(
            page.getByRole('heading', { name: text.verifyEmail.title }),
          ).toBeVisible()
          expect(Math.round(await titleOffset(page)), run).toBe(login)
          const band = page.getByRole('banner')
          await expect(band).toContainText('teachdash')
          expect(await band.locator('h1, h2, h3').count()).toBe(0)

          const main = await boxOf(page.getByRole('main'))
          expect(main.width, `${run}: width`).toBeCloseTo(column, 0)
          expect(main.x + main.width / 2, `${run}: centred`).toBeCloseTo(
            width / 2,
            0,
          )
          await settle(page)
          expect(
            await page.evaluate(
              () =>
                document.documentElement.scrollWidth -
                document.documentElement.clientWidth,
            ),
            `${run}: no horizontal scroll`,
          ).toBeLessThanOrEqual(0)

          // the select is the first tab stop, the link or the button follows
          const select = band.getByRole('combobox', {
            name: text.uiLanguage.label,
          })
          await page.evaluate(() =>
            (document.activeElement as HTMLElement)?.blur(),
          )
          // Focus on the title is where an outcome left it: start from the top.
          await page.evaluate(() => {
            document.body.tabIndex = -1
            document.body.focus()
            document.body.removeAttribute('tabindex')
          })
          await page.keyboard.press(tabKey(browserName))
          await expect(select, run).toBeFocused()
          if (name !== 'loading') {
            await page.keyboard.press(tabKey(browserName))
            await expect(page.locator('main :is(a, button)'), run).toBeFocused()
          }
        }
      }
    }
  }
})
