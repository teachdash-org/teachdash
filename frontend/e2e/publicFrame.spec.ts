import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { adminCredentials, usableLink } from './accounts'
import { fieldMessage } from './layout'
import { goOnline, trackOnlineListeners } from './online'

const STORAGE_KEY = 'teachdash.lang'
const REM = 16

function problem(status: number, code: string) {
  return {
    status,
    contentType: 'application/problem+json',
    body: JSON.stringify({ status, code }),
  }
}

async function setLanguage(page: Page, code: 'en' | 'ru') {
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [STORAGE_KEY, code],
  )
}

async function signInAsAdmin(page: Page, text: typeof en | typeof ru) {
  const admin = adminCredentials()
  await page.goto('/login')
  await page.getByLabel(text.login.email).fill(admin.email)
  await page
    .getByLabel(text.login.password, { exact: true })
    .fill(admin.password)
  await page.getByRole('button', { name: text.login.submit }).click()
}

const band = (page: Page) => page.getByRole('banner')

async function boxOf(locator: ReturnType<Page['locator']>) {
  const box = await locator.boundingBox()
  expect(box, 'the element has a box').not.toBeNull()
  return box!
}

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )
  expect(overflow, 'no horizontal scrolling').toBeLessThanOrEqual(0)
}

// The title's top measured from the bottom edge of the band.
async function titleOffset(page: Page, title: string) {
  const banner = (await band(page).elementHandle())!
  // One read for both: a late focus can scroll the window between two reads.
  const { offset, sizes } = await page
    .getByRole('heading', { name: title })
    .evaluate((heading, header) => {
      const titleRect = heading.getBoundingClientRect()
      const bandRect = header.getBoundingClientRect()
      return {
        offset: titleRect.top - bandRect.bottom,
        sizes: [
          titleRect.width,
          titleRect.height,
          bandRect.width,
          bandRect.height,
        ],
      }
    }, banner)
  expect(Math.min(...sizes), 'the element has a box').toBeGreaterThan(0)
  return offset
}

// Where the main column starts and how wide it is (its height follows the content).
async function columnOf(page: Page) {
  const { x, y, width } = await boxOf(page.locator('main'))
  return { x, y, width }
}

// A token's length in px, read through the browser.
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

const pages = [
  { path: '/login', title: { en: en.login.title, ru: ru.login.title } },
  {
    path: '/set-password#token=x',
    title: { en: en.setPassword.title, ru: ru.setPassword.title },
  },
]

test('[web-client/R43-S2] The band keeps its look and height', async ({
  page,
}) => {
  await usableLink(page)
  for (const code of ['en', 'ru'] as const) {
    await setLanguage(page, code)
    for (const { path, title } of pages) {
      for (const width of [1280, 360]) {
        await page.setViewportSize({ width, height: 800 })
        await page.goto(path)
        await expect(
          page.getByRole('heading', { name: title[code] }),
        ).toBeVisible()
        const look = await band(page).evaluate((el) => {
          const probe = document.createElement('div')
          probe.style.background = 'var(--color-rail)'
          probe.style.height = 'var(--topbar-height)'
          document.body.append(probe)
          const rail = getComputedStyle(probe).backgroundColor
          const height = probe.getBoundingClientRect().height
          probe.remove()
          const style = getComputedStyle(el)
          return {
            rail,
            height,
            background: style.backgroundColor,
            borderWidth: style.borderBlockEndWidth,
            shadow: style.boxShadow,
          }
        })
        const where = `${path} ${code} ${width}`
        expect(look.background, where).toBe(look.rail)
        expect(look.borderWidth, where).toBe('1px')
        expect(look.shadow, where).toBe('none')
        const bandBox = await boxOf(band(page))
        expect(bandBox.height, where).toBe(look.height)
        const mark = await boxOf(band(page).getByText(en.app.name))
        const select = await boxOf(
          page.getByRole('combobox', {
            name: code === 'en' ? en.uiLanguage.label : ru.uiLanguage.label,
          }),
        )
        // the wordmark at the start and the select at the end, one gutter in
        const gutter = await tokenPx(
          page,
          width < 40 * REM ? '--space-group' : '--space-page',
        )
        expect(Math.abs(mark.x - gutter), where).toBeLessThanOrEqual(1)
        expect(
          Math.abs(select.x + select.width - (width - gutter)),
          where,
        ).toBeLessThanOrEqual(1)
        await noHorizontalScroll(page)
      }
    }
  }
})

test('[web-client/R43-S2] At 320 or with large text the select drops below the wordmark and keeps its ring', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/login')
  const select = page.getByRole('combobox', { name: en.uiLanguage.label })
  await expect(select).toBeVisible()
  expect(
    (await boxOf(select)).x + (await boxOf(select)).width,
  ).toBeLessThanOrEqual(320)
  await noHorizontalScroll(page)

  // large text: the rem-sized select is wider than the free width next to the wordmark
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '28px'
  })
  const mark = await boxOf(band(page).getByText(en.app.name))
  const wrapped = await boxOf(select)
  const bandBox = await boxOf(band(page))
  expect(wrapped.y).toBeGreaterThanOrEqual(mark.y + mark.height)
  expect(wrapped.y + wrapped.height).toBeLessThanOrEqual(
    bandBox.y + bandBox.height,
  )
  await noHorizontalScroll(page)

  // the focus ring is inside the band, not clipped by it
  await select.focus()
  const ring = await select.evaluate((el) => {
    const style = getComputedStyle(el)
    if (style.outlineWidth !== '2px') {
      return { top: -1, bottom: -1 }
    }
    const grow =
      parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth)
    const box = el.getBoundingClientRect()
    const bandRect = el.closest('header')!.getBoundingClientRect()
    return {
      top: box.top - grow - bandRect.top,
      bottom: bandRect.bottom - (box.bottom + grow),
    }
  })
  expect(ring.top).toBeGreaterThanOrEqual(0)
  expect(ring.bottom).toBeGreaterThanOrEqual(0)
})

test('[web-client/R43-S3] The form column is narrow and centred', async ({
  page,
}) => {
  await usableLink(page)
  const form = 22 * REM
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/login')
  for (const path of ['/login', '/set-password#token=x']) {
    await page.goto(path)
    await expect(page.locator('main form')).toBeVisible()
    const formBox = await boxOf(page.locator('main form'))
    expect(Math.round(formBox.width), path).toBe(form)
    expect(Math.round(formBox.x + formBox.width / 2), path).toBe(640)
    // an input fills the column; a password input shares its row with the Show button
    for (const input of await page.locator('main input').all()) {
      const box = await boxOf(input)
      const row = input.locator('xpath=..')
      const rowBox = await boxOf(row)
      expect(Math.round(rowBox.width), path).toBe(form)
      expect(box.x + box.width, path).toBeLessThanOrEqual(formBox.x + form)
    }
  }
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/login')
  const email = await boxOf(page.getByLabel(en.login.email))
  expect(Math.round(email.x)).toBe(12)
  expect(Math.round(email.width)).toBe(360 - 24)
})

test('[web-client/R43-S4] The title is offset from the band and does not move', async ({
  page,
}) => {
  // 12vh of the 800 px window at 1280, and --space-section at 600 wide
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/login')
  await expect(
    page.getByRole('heading', { name: en.login.title }),
  ).toBeVisible()
  expect(Math.round(await titleOffset(page, en.login.title))).toBe(96)

  await page.setViewportSize({ width: 600, height: 800 })
  expect(Math.round(await titleOffset(page, en.login.title))).toBe(32)

  // a short window: still below the band, the submit reachable by scrolling
  await page.setViewportSize({ width: 1280, height: 400 })
  expect(Math.round(await titleOffset(page, en.login.title))).toBe(48)
  const submit = page.getByRole('button', { name: en.login.submit })
  await submit.scrollIntoViewIfNeeded()
  await expect(submit).toBeInViewport()

  // a failed login, and the unreachable banner, leave the title where it was
  await page.setViewportSize({ width: 1280, height: 800 })
  const before = await boxOf(
    page.getByRole('heading', { name: en.login.title }),
  )
  await page.route('**/api/auth/login', (route) =>
    route.fulfill(problem(401, 'INVALID_CREDENTIALS')),
  )
  await page.getByLabel(en.login.email).fill('a@example.com')
  await page.getByLabel(en.login.password, { exact: true }).fill('wrong-pass-1')
  await submit.click()
  await expect(page.getByText(en.errors.INVALID_CREDENTIALS)).toBeVisible()
  const after = await boxOf(page.getByRole('heading', { name: en.login.title }))
  expect(after.y).toBe(before.y)

  let calls = 0
  await page.route('**/api/me', (route) =>
    ++calls === 1
      ? route.fulfill(problem(401, 'UNAUTHENTICATED'))
      : route.abort(),
  )
  await trackOnlineListeners(page)
  await page.goto('/login')
  await expect(page.getByLabel(en.login.email)).toBeVisible()
  await goOnline(page)
  await expect(page.getByRole('alert')).toHaveText(en.login.unreachable)
  const unreachable = await boxOf(
    page.getByRole('heading', { name: en.login.title }),
  )
  expect(unreachable.y).toBe(before.y)

  // and the session-ended banner: the admin's list answers 401 after the login
  await page.unroute('**/api/me')
  await page.unroute('**/api/auth/login')
  await page.route('**/api/admin/teachers*', (route) =>
    route.fulfill(problem(401, 'UNAUTHENTICATED')),
  )
  await page.context().clearCookies()
  await signInAsAdmin(page, en)
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByText(en.login.sessionEnded)).toBeVisible()
  const ended = await boxOf(page.getByRole('heading', { name: en.login.title }))
  expect(ended.y).toBe(before.y)
})

test('[web-client/R43-S5] Set-password uses the same frame and offset', async ({
  page,
}) => {
  await usableLink(page)
  // wide, narrow, and short windows where the form grows past the bottom
  for (const [width, height] of [
    [1280, 800],
    [360, 800],
    [1280, 400],
    [360, 400],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('/login')
    await expect(
      page.getByRole('heading', { name: en.login.title }),
    ).toBeVisible()
    const login = Math.round(await titleOffset(page, en.login.title))

    await page.goto('/set-password#token=x')
    await expect(band(page)).toBeVisible()
    expect(Math.round(await titleOffset(page, en.setPassword.title))).toBe(
      login,
    )
    // a hint, then a form-level error from the server
    const password = page.getByLabel(en.setPassword.password, { exact: true })
    await password.fill('short')
    const hint = await fieldMessage(password)
    await expect(hint).toHaveText(en.password.tooShort)
    await expect(hint).toBeVisible()
    await page
      .getByLabel(en.setPassword.password, { exact: true })
      .fill('long-enough-1')
    await page
      .getByLabel(en.setPassword.confirm, { exact: true })
      .fill('long-enough-1')
    await page.getByRole('button', { name: en.setPassword.submit }).click()
    await expect(page.getByRole('alert')).toBeVisible()
    expect(Math.round(await titleOffset(page, en.setPassword.title))).toBe(
      login,
    )
    const submit = page.getByRole('button', { name: en.setPassword.submit })
    if (height < 600) {
      // the page scrolls: the content is taller than the window
      const scrolls = await page.evaluate(
        () =>
          document.documentElement.scrollHeight >
          document.documentElement.clientHeight,
      )
      expect(scrolls, `${width}x${height} scrolls`).toBe(true)
    }
    await submit.scrollIntoViewIfNeeded()
    await expect(submit).toBeInViewport()

    await page.goto('/set-password')
    await expect(page.getByText(en.setPassword.incompleteLink)).toBeVisible()
    expect(Math.round(await titleOffset(page, en.setPassword.title))).toBe(
      login,
    )
    await expect(page.locator('form')).toHaveCount(0)
  }
})

// Each banner is at least --space-block above the next banner or the first label.
async function expectGaps(page: Page, label: string, banners: number) {
  const alerts = page.locator('main > [role="alert"], main > [role="status"]')
  await expect(alerts).toHaveCount(banners)
  const edges = [] as { top: number; bottom: number }[]
  for (let index = 0; index < banners; index++) {
    const box = await boxOf(alerts.nth(index))
    edges.push({ top: box.y, bottom: box.y + box.height })
  }
  const title = await boxOf(page.getByRole('heading').first())
  expect(edges[0].top, 'directly after the title').toBeGreaterThanOrEqual(
    title.y + title.height,
  )
  const next = await boxOf(page.getByText(label, { exact: true }).first())
  const tops = [...edges.slice(1).map((edge) => edge.top), next.y]
  edges.forEach((edge, index) => {
    expect(
      tops[index] - edge.bottom,
      `banner ${index + 1} gap`,
    ).toBeGreaterThanOrEqual(1.25 * REM - 0.5)
  })
}

test('[web-client/R43-S6] The banners under the title keep their gap above the first field', async ({
  page,
}) => {
  await trackOnlineListeners(page)
  for (const code of ['en', 'ru'] as const) {
    await setLanguage(page, code)
    const text = code === 'en' ? en : ru
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 })

      // unreachable
      let calls = 0
      await page.route('**/api/me', (route) =>
        ++calls === 1
          ? route.fulfill(problem(401, 'UNAUTHENTICATED'))
          : route.abort(),
      )
      await page.goto('/login')
      await expect(page.getByLabel(text.login.email)).toBeVisible()
      await goOnline(page)
      await expect(page.getByRole('alert')).toHaveText(text.login.unreachable)
      await expectGaps(page, text.login.email, 1)
      await page.unroute('**/api/me')

      // session ended, and then both: the admin's list answers 401 and, for the
      // second run, the reachability check then fails
      for (const both of [false, true]) {
        let ended = false
        await page.route('**/api/me', (route) =>
          both && ended ? route.abort() : route.fallback(),
        )
        await page.route('**/api/admin/teachers*', (route) => {
          ended = true
          return route.fulfill(problem(401, 'UNAUTHENTICATED'))
        })
        await page.context().clearCookies()
        // the page is already on /login, so the address proves nothing: wait for the 401
        const answered = page.waitForResponse(
          (response) =>
            response.url().includes('/api/admin/teachers') &&
            response.status() === 401,
        )
        await signInAsAdmin(page, text)
        await answered
        await expect(page).toHaveURL(/\/login$/)
        await expect(page.getByText(text.login.sessionEnded)).toBeVisible()
        if (both) {
          await goOnline(page)
        }
        await expectGaps(page, text.login.email, both ? 2 : 1)
        await page.unroute('**/api/me')
        await page.unroute('**/api/admin/teachers*')
      }
    }
  }
})

test('[web-client/R43-S7] The Russian help line wraps with no lone word at a line end', async ({
  page,
}) => {
  await setLanguage(page, 'ru')
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/login')
    const help = page.getByText(ru.login.linkHint)
    await expect(help).toBeVisible()
    expect(await help.evaluate((el) => getComputedStyle(el).textWrap)).toMatch(
      /pretty/,
    )
    // the space after each one-letter word is U+00A0
    const shown = await help.evaluate((el) => el.textContent!)
    expect(shown).toBe(ru.login.linkHint)
    expect(shown).toMatch(/(?<![\p{L}\p{N}_-])\p{Script=Cyrillic}\u00a0/u)
    expect(shown).not.toMatch(/(?<![\p{L}\p{N}_-])\p{Script=Cyrillic} /u)

    // the lines as the browser breaks them
    const lines = await help.evaluate((el) => {
      const range = document.createRange()
      const node = el.firstChild!
      const text = node.textContent!
      const found: string[] = []
      let top = -1
      for (let index = 0; index < text.length; index++) {
        range.setStart(node, index)
        range.setEnd(node, index + 1)
        const rect = range.getBoundingClientRect()
        if (rect.height === 0) continue
        if (rect.top !== top) {
          top = rect.top
          found.push('')
        }
        found[found.length - 1] += text[index]
      }
      return found.map((line) => line.trim())
    })
    const where = `${width}: ${lines.join(' | ')}`
    expect(lines.length, where).toBeGreaterThan(1)
    for (const line of lines) {
      expect(line.split(/\s+/).at(-1), where).not.toMatch(
        /^\P{L}*\p{Script=Cyrillic}$/u,
      )
    }
    // at 360, its last line holds more than one word
    if (width === 360) {
      expect(lines.at(-1)!.split(/\s+/).length, where).toBeGreaterThan(1)
    }
  }

  // the words of the help line in `en`
  const words =
    'Use “Forgot password?” to get a link by email. If the email does not arrive, ask your teacher or administrator for a new link.'
  await setLanguage(page, 'en')
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/login')
    const help = page.getByText(en.login.linkHint)
    await expect(help).toBeVisible()
    expect(await help.evaluate((el) => el.textContent)).toBe(words)
    expect(await help.evaluate((el) => getComputedStyle(el).textWrap)).toMatch(
      /pretty/,
    )
  }
})

test('[web-client/R20-S10] The select shows while the login page waits or fails to start', async ({
  page,
}) => {
  for (const code of ['en', 'ru'] as const) {
    await setLanguage(page, code)
    const text = code === 'en' ? en : ru
    const select = page.getByRole('combobox', { name: text.uiLanguage.label })

    // held: the loading text under the band, then the form with the band unmoved
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route('**/api/me', async (route) => {
      await gate
      await route.fulfill(problem(401, 'UNAUTHENTICATED'))
    })
    await page.goto('/login')
    await expect(page.getByText(text.ui.loading)).toBeVisible()
    await expect(select).toBeVisible()
    expect(
      await page.locator('main').evaluate((el) => !!el.closest('header')),
    ).toBe(false)
    const waiting = await boxOf(band(page))
    const waitingMain = await columnOf(page)
    release()
    await expect(
      page.getByRole('heading', { name: text.login.title }),
    ).toBeVisible()
    expect(await boxOf(band(page))).toEqual(waiting)
    // the layout space is kept: the loading text sat in the form column
    expect(await columnOf(page)).toEqual(waitingMain)
    await page.unroute('**/api/me')

    // failed: the error with Try again under the same band
    await page.route('**/api/me', (route) => route.abort())
    await page.goto('/login')
    await expect(page.getByText(text.startup.error)).toBeVisible()
    await expect(select).toBeVisible()
    expect(await boxOf(band(page))).toEqual(waiting)
    expect(await columnOf(page)).toEqual(waitingMain)

    // the choice works as in R20-S5: the name changes, the focus stays on the select
    const other = code === 'en' ? 'ru' : 'en'
    await select.focus()
    await select.selectOption(other)
    const otherText = code === 'en' ? ru : en
    const changed = page.getByRole('combobox', {
      name: otherText.uiLanguage.label,
    })
    await expect(changed).toBeFocused()
    await page.unroute('**/api/me')
  }

  // the other waiting pages keep the reading layout: a held current-user request
  // on a cabinet page shows the loading text in the reading column, not the form's
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.route('**/api/me', () => new Promise(() => undefined))
  await page.goto('/profile')
  await expect(page.getByText(ru.ui.loading)).toBeVisible()
  expect(Math.round((await boxOf(page.locator('main'))).width)).toBeGreaterThan(
    22 * REM,
  )
  await expect(band(page)).toHaveCount(0)
})
