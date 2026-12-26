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
  csrfHeaders,
  createTeacher,
  createTeacherAndLoginInUi,
  expectUserName,
  fillChecked,
  linkPath,
  loginAsAdmin,
  loginAsAdminInUi,
} from './accounts'
import {
  boxInMiddle,
  expectNotMoved,
  expectRowMessagesFit,
  settle,
  stableBox,
} from './layout'

function boxOf(locator: Locator) {
  return stableBox(locator)
}

async function labelGeometry(label: Locator) {
  await settle(label.page())
  return label.evaluate((node) => {
    const badge = node.parentElement!
    const track = badge.closest('td')!.getBoundingClientRect()
    const bounds = badge.getBoundingClientRect()
    const icon = badge.querySelector('svg')!.getBoundingClientRect()
    const style = getComputedStyle(badge)
    const available =
      track.width -
      icon.width -
      parseFloat(style.columnGap) -
      parseFloat(style.paddingInlineStart) -
      parseFloat(style.paddingInlineEnd)
    const unwrapped = node.cloneNode(true) as HTMLElement
    unwrapped.style.position = 'absolute'
    unwrapped.style.visibility = 'hidden'
    unwrapped.style.whiteSpace = 'nowrap'
    unwrapped.style.inlineSize = 'max-content'
    badge.append(unwrapped)
    const textWidth = unwrapped.getBoundingClientRect().width
    unwrapped.remove()
    const range = document.createRange()
    const text = node.firstChild!
    const words = [...(text.textContent ?? '').matchAll(/\S+/g)].map((word) => {
      range.setStart(text, word.index)
      range.setEnd(text, word.index + word[0].length)
      return [...range.getClientRects()]
    })
    const pieces = words.flat()
    const within = (inner: DOMRect, outer: DOMRect) =>
      inner.left >= outer.left - 0.5 &&
      inner.top >= outer.top - 0.5 &&
      inner.right <= outer.right + 0.5 &&
      inner.bottom <= outer.bottom + 0.5
    return {
      available,
      textWidth,
      lines: new Set(pieces.map((piece) => Math.round(piece.top))).size,
      wholeWords: words.every((word) => word.length === 1),
      badgeFits: within(bounds, track),
      iconFits: within(icon, bounds),
      labelFits: pieces.every(
        (piece) => within(piece, bounds) && piece.left >= icon.right - 0.5,
      ),
    }
  })
}

async function baselineOf(locator: Locator) {
  await settle(locator.page())
  return locator.evaluate((node) => {
    const probe = document.createElement('span')
    probe.style.display = 'inline-block'
    node.prepend(probe)
    const baseline = probe.getBoundingClientRect().bottom
    probe.remove()
    return baseline
  })
}

test('[web-admin-teachers/R1-S4] The page fits a phone screen', async ({
  page,
}) => {
  // given a teacher with a long email, created in the UI so a link is shown
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const email = `e2e-long-${unique}-${'x'.repeat(30)}@a-rather-long-domain-name.example.com`
  const name = 'Мария Александровна Иванова-Ковалёва-Смирнова'
  await page.setViewportSize({ width: 360, height: 800 })
  await loginAsAdminInUi(page)
  await chooseLanguage(page, 'ru')
  await page.getByRole('button', { name: ru.adminTeachers.add }).click()
  await page.getByLabel(ru.adminTeachers.create.name).fill(name)
  await page.getByLabel(ru.adminTeachers.create.email).fill(email)
  await page
    .getByLabel(ru.adminTeachers.create.nativeLanguage)
    .selectOption('de')

  // when the link is shown
  await page
    .getByRole('button', { name: ru.adminTeachers.create.submit })
    .click()
  const row = page.locator('tbody').getByRole('row').filter({ hasText: email })
  const follow = row.locator('xpath=following-sibling::tr[1]')
  await expect(
    follow.getByLabel(ru.issuedLink.label.replace('{{name}}', name)),
  ).toBeVisible()

  // then nothing scrolls sideways and the row's buttons are visible
  await settle(page)
  const widths = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }))
  expect(widths.scroll).toBeLessThanOrEqual(widths.viewport)
  const buttons = row.getByRole('button')
  expect(await buttons.count()).toBeGreaterThan(0)
  for (const button of await buttons.all()) {
    await expect(button).toBeVisible()
    const box = await stableBox(button)
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(widths.viewport)
  }

  // Each badge keeps its own icon and fits within the viewport.
  for (const text of [
    ru.adminTeachers.status.WAITING,
    ru.adminTeachers.justAdded,
  ]) {
    const badge = row.getByText(text, { exact: true }).locator('..')
    await expect(badge).toBeVisible()
    await expect(badge.locator('svg')).toBeVisible()
    const box = await boxOf(badge)
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(widths.viewport)
  }

  // and the "Add teacher" dialog fits too
  await page.getByRole('button', { name: ru.adminTeachers.add }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await settle(page)
  const after = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }))
  expect(after.scroll).toBeLessThanOrEqual(after.viewport)
  const controls = dialog.locator('input, select, button')
  expect(await controls.count()).toBeGreaterThan(3)
  for (const control of await controls.all()) {
    await expect(control).toBeVisible()
    const box = await stableBox(control)
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(after.viewport)
  }
})

test('[web-admin-teachers/R1-S9] Long Russian badges fit the narrow admin table', async ({
  page,
  request,
  playwright,
  baseURL,
  isMobile,
  browserName,
}) => {
  // given three real account states, including a teacher created from the narrow page
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const activeName = `Активная ${suffix}`
  const inactive = await createTeacher(request, `Неактивная ${suffix}`)
  const active = await createTeacherAndLoginInUi(
    page,
    playwright,
    baseURL,
    activeName,
  )
  await page.context().clearCookies()
  await page.setViewportSize({ width: 360, height: 800 })
  await loginAsAdminInUi(page)
  // all three teachers carry the suffix in their name or email: one search finds them
  await page.goto(`/admin?q=${encodeURIComponent(suffix)}`)
  await chooseLanguage(page, 'ru')

  const table = page.getByRole('table')
  await expect(table).toHaveAccessibleName(ru.rail.teachers)
  const teacherRow = (email: string) =>
    table.locator('tbody').getByRole('row').filter({ hasText: email })
  const inactiveRow = teacherRow(inactive.email)
  await inactiveRow
    .getByRole('button', { name: ru.adminTeachers.actions.deactivate })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: ru.adminTeachers.deactivate.confirm })
    .click()
  await expect(
    inactiveRow.getByText(ru.adminTeachers.status.DEACTIVATED),
  ).toBeVisible()

  const name = 'Мария Александровна Иванова-Ковалёва-Смирнова'
  const email = `e2e-compact-${suffix}-${'x'.repeat(30)}@example.com`
  const timeZone = 'America/Argentina/Rio_Gallegos'
  await page.getByRole('button', { name: ru.adminTeachers.add }).click()
  const dialog = page.getByRole('dialog')
  const fields = ru.adminTeachers.create
  await dialog.getByLabel(fields.name).fill(name)
  await dialog.getByLabel(fields.email).fill(email)
  await dialog.getByLabel(fields.timeZone).selectOption(timeZone)
  await dialog.getByLabel(fields.nativeLanguage).selectOption('de')
  await dialog.getByRole('button', { name: fields.submit }).click()

  // when the reloaded list includes the new waiting teacher
  const pinned = teacherRow(email)
  const justAdded = pinned.getByText(ru.adminTeachers.justAdded, {
    exact: true,
  })
  const waiting = pinned.getByText(ru.adminTeachers.status.WAITING, {
    exact: true,
  })
  await expect(justAdded).toBeVisible()
  await expect(waiting).toBeVisible()
  const isLinuxDesktop = process.platform === 'linux' && !isMobile
  for (const label of [justAdded, waiting]) {
    const badge = label.locator('..')
    await expect(badge.locator('svg')).toBeVisible()
    await expect(badge.locator('svg')).toHaveAttribute('aria-hidden', 'true')
    const geometry = await labelGeometry(label)
    expect(geometry).toMatchObject({
      badgeFits: true,
      iconFits: true,
      labelFits: true,
      wholeWords: true,
    })
    // The Linux desktop scenario requires the translated Just added label to wrap.
    if (isLinuxDesktop && label === justAdded) {
      expect(geometry.textWidth).toBeGreaterThan(geometry.available)
      expect(geometry.lines).toBeGreaterThan(1)
    } else if (geometry.textWidth > geometry.available) {
      // Other native fonts can fit the same label on a single line.
      expect(geometry.lines).toBeGreaterThan(1)
    }
  }

  const actions = ru.adminTeachers.actions
  const rows = [
    {
      row: pinned,
      email,
      status: ru.adminTeachers.status.WAITING,
      actions: [actions.inviteLink, actions.deactivate],
    },
    {
      row: teacherRow(active.email),
      email: active.email,
      status: ru.adminTeachers.status.ACTIVE,
      actions: [actions.resetLink, actions.deactivate],
    },
    {
      row: inactiveRow,
      email: inactive.email,
      status: ru.adminTeachers.status.DEACTIVATED,
      actions: [actions.reactivate],
    },
  ]
  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 800 })
    await settle(page)
    const statusLeft = (await boxOf(waiting.locator('..'))).x
    for (const teacher of rows) {
      const cells = teacher.row.getByRole('cell')
      const status = await boxOf(
        teacher.row.getByText(teacher.status, { exact: true }).locator('..'),
      )
      expect(Math.abs(status.x - statusLeft)).toBeLessThanOrEqual(0.5)
      const mail = await boxOf(
        teacher.row.getByText(teacher.email, { exact: true }),
      )
      const zone = await boxOf(cells.nth(2))
      expect(Math.abs(mail.y - zone.y)).toBeLessThanOrEqual(0.5)
      const actionCell = cells.last()
      await expect(actionCell.getByRole('button')).toHaveCount(
        teacher.actions.length,
      )
      for (const name of teacher.actions) {
        const button = actionCell.getByRole('button', { name, exact: true })
        await expect(button).toBeVisible()
        await expect(button).toBeEnabled()
        const bounds = await boxOf(button)
        expect(bounds.y).toBeGreaterThanOrEqual(zone.y + zone.height - 0.5)
        expect(bounds.x).toBeGreaterThanOrEqual(0)
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 0.5)
        await expect(button.locator('svg')).toBeVisible()
      }
    }
    for (const element of [table, page.locator('html')]) {
      await expect(element).toHaveJSProperty(
        'scrollWidth',
        await element.evaluate((node) => node.clientWidth),
      )
    }
  }

  const buttons = pinned.getByRole('button')
  await buttons.first().focus()
  // macOS WebKit uses Option+Tab to visit all controls and links.
  const isMacWebKit = browserName === 'webkit' && process.platform === 'darwin'
  await page.keyboard.press(isMacWebKit ? 'Alt+Tab' : 'Tab')
  await expect(buttons.last()).toBeFocused()

  await chooseLanguage(page, 'en')
  await page.setViewportSize({ width: 360, height: 800 })
  await settle(page)
  const html = page.locator('html')
  await expect(html).toHaveJSProperty(
    'scrollWidth',
    await html.evaluate((node) => node.clientWidth),
  )

  if (!isMobile) {
    await page.setViewportSize({ width: 1024, height: 800 })
    await settle(page)
    const primary = await boxOf(pinned.getByRole('cell').first())
    const firstAction = await boxOf(buttons.first())
    const lastAction = await boxOf(buttons.last())
    expect(firstAction.y).toBeLessThan(primary.y + primary.height)
    expect(Math.abs(firstAction.y - lastAction.y)).toBeLessThanOrEqual(0.5)

    await page.setViewportSize({ width: 360, height: 800 })
    await settle(page)
    await chooseLanguage(page, 'ru')
    for (const width of [1232, 1233]) {
      await page.setViewportSize({ width, height: 800 })
      await settle(page)
      const primary = await boxOf(pinned.getByRole('cell').first())
      const firstAction = await boxOf(buttons.first())
      if (width === 1232) {
        expect(firstAction.y).toBeGreaterThanOrEqual(
          primary.y + primary.height - 1,
        )
      } else {
        expect(firstAction.y).toBeLessThan(primary.y + primary.height)
      }
      for (const label of [justAdded, waiting]) {
        await expect(label.locator('..')).toHaveCSS('white-space', 'nowrap')
        await expect
          .poll(async () => (await labelGeometry(label)).lines)
          .toBe(1)
      }
      const nameBaseline = await baselineOf(
        pinned.getByText(name, { exact: true }),
      )
      const wideStatusBaseline = await baselineOf(waiting)
      expect(Math.abs(wideStatusBaseline - nameBaseline)).toBeLessThanOrEqual(1)
    }
  }
})

test('[web-admin-teachers/R2-S1] Admin creates a teacher', async ({ page }) => {
  // given a logged-in admin on /admin
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const name = `Created Teacher ${unique}`
  const email = `e2e-create-${unique}@example.com`
  await loginAsAdminInUi(page)

  // when the admin enters a name, a new email and a time zone, and submits
  await page.getByRole('button', { name: en.adminTeachers.add }).click()
  const nameField = page.getByLabel(en.adminTeachers.create.name, {
    exact: true,
  })
  const emailField = page.getByLabel(en.adminTeachers.create.email, {
    exact: true,
  })
  await nameField.fill(name)
  await emailField.fill(email)
  await page
    .getByLabel(en.adminTeachers.create.timeZone)
    .selectOption('Europe/Berlin')
  await page
    .getByLabel(en.adminTeachers.create.nativeLanguage)
    .selectOption('de')
  const created = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/admin/teachers') &&
      response.request().method() === 'POST',
  )
  await page
    .getByRole('button', { name: en.adminTeachers.create.submit })
    .click()

  // then the dialog closes and the set-password link is shown with the new teacher's name
  expect((await created).status()).toBe(201)
  await expect(page.getByRole('dialog')).toBeHidden()
  const row = page.locator('tbody').getByRole('row').first()
  const follow = row.locator('xpath=following-sibling::tr[1]')
  const link = follow.getByLabel(en.issuedLink.label.replace('{{name}}', name))
  await expect(link).toBeVisible()
  await expect(link).toHaveValue(
    /^https?:\/\/[^/]+(\/[^/#?]+)*\/set-password#token=.+/,
  )

  // and the following row contains one cell spanning all columns
  await expect(follow.getByRole('cell')).toHaveCount(1)
  await expect(follow.getByRole('cell')).toHaveAttribute('colspan', '4')
  await expect(follow.getByRole('cell')).toHaveAttribute('aria-colspan', '4')
  // and the first teacher row is the new teacher
  await expect(row).toContainText(email)
  await expect(row).toContainText(name)
  await expect(row).toContainText(en.adminTeachers.justAdded)
})

for (const [code, texts] of [
  ['en', en],
  ['ru', ru],
] as const) {
  test(`[web-admin-teachers/R6-S13] The search fits a phone screen (${code})`, async ({
    page,
  }) => {
    // given the admin page 360 pixels wide
    await page.setViewportSize({ width: 360, height: 800 })
    await loginAsAdminInUi(page)
    if (code === 'ru') {
      await chooseLanguage(page, 'ru')
    }

    // when the page is loaded
    const label = page.getByText(texts.adminTeachers.search.label, {
      exact: true,
    })
    const field = page.getByLabel(texts.adminTeachers.search.label)
    await expect(field).toBeVisible()
    await settle(page)

    // then the label sits above a full-width field
    const labelBox = await stableBox(label)
    const fieldBox = await stableBox(field)
    expect(labelBox.y + labelBox.height).toBeLessThanOrEqual(fieldBox.y + 1)
    // (the Russian label may wrap onto a second line; it never leaves the screen)
    expect(labelBox.x + labelBox.width).toBeLessThanOrEqual(360)
    expect(fieldBox.x).toBeGreaterThanOrEqual(0)
    expect(fieldBox.x + fieldBox.width).toBeLessThanOrEqual(360)
    expect(fieldBox.width).toBeGreaterThan(360 - 2 * 24 - 8)

    // and with a 200-character search with no result the text wraps and nothing scrolls
    await field.fill('я'.repeat(200))
    await field.press('Enter')
    const none = page.getByText(
      texts.adminTeachers.search.noMatch
        .replace('{{query}}', 'я'.repeat(200))
        .replace(/[“”«»]/g, (mark) => mark),
      { exact: true },
    )
    await expect(none).toBeVisible()
    await settle(page)
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      viewport: document.documentElement.clientWidth,
    }))
    expect(widths.scroll).toBeLessThanOrEqual(widths.viewport)
    expect(
      (await stableBox(none)).x + (await stableBox(none)).width,
    ).toBeLessThanOrEqual(360)
  })
}

// ---- The pager (R6-S16 to R6-S18, R6-S24, web-client R36-S28) ----

// A bottom pager press scrolls the list's top to the top of the window: the table stands there,
// whatever is above the list on the page. WebKit moves the page back up after that scroll, with
// and without the sections above the list (#694), so there the table's top is only asked to be
// inside the window; only the Chromium projects prove the scroll.
async function expectListTopInView(page: Page, browserName: string) {
  const tableTop = async () =>
    (await page.getByRole('table').boundingBox())?.y ?? Infinity
  if (browserName === 'webkit') {
    await expect.poll(tableTop).toBeGreaterThanOrEqual(-1)
    await expect.poll(tableTop).toBeLessThan(page.viewportSize()!.height)
  } else {
    await expect
      .poll(async () => Math.abs(await tableTop()))
      .toBeLessThanOrEqual(1)
  }
}

// The backend has 45 teachers: the list answers by its page (20 rows a page).
async function stub45Teachers(page: Page) {
  await page.route('**/api/admin/teachers?*', (route) => {
    const params = new URL(route.request().url()).searchParams
    const from = Number(params.get('page')) * Number(params.get('size'))
    const items = Array.from({ length: 45 }, (_, index) => ({
      id: String(900 + index),
      name: `Pager Person ${String(index + 1).padStart(2, '0')}`,
      email: `pager${index + 1}@example.com`,
      role: 'TEACHER',
      timeZone: 'UTC',
      active: true,
      hasPassword: true,
    })).slice(from, from + 20)
    return route.fulfill({ json: { items, total: 45 } })
  })
}

for (const [code, texts] of [
  ['en', en],
  ['ru', ru],
] as const) {
  test(`[web-admin-teachers/R6-S24] The pager fits a phone screen (${code})`, async ({
    page,
  }) => {
    // given 45 teachers and the admin page 360 pixels wide
    await stub45Teachers(page)
    await page.setViewportSize({ width: 360, height: 800 })
    await loginAsAdminInUi(page)
    if (code === 'ru') {
      await chooseLanguage(page, 'ru')
    }

    // when the page is loaded
    const pagers = page.getByRole('navigation', {
      name: texts.adminTeachers.pager.label,
    })
    await expect(pagers).toHaveCount(2)
    await settle(page)

    // then each pager is a full-width row: Previous at the start, the text centred, Next at
    // the end, each button at least as tall as the control height
    const text = texts.adminTeachers.pager.page
      .replace('{{page}}', '1')
      .replace('{{pages}}', '3')
    for (const index of [0, 1]) {
      const pager = pagers.nth(index)
      const row = await stableBox(pager)
      const previous = await stableBox(
        pager.getByRole('button', { name: texts.adminTeachers.pager.previous }),
      )
      const next = await stableBox(
        pager.getByRole('button', { name: texts.adminTeachers.pager.next }),
      )
      const label = await stableBox(pager.getByText(text, { exact: true }))
      expect(row.width).toBeGreaterThan(360 - 2 * 24 - 8)
      expect(previous.x - row.x).toBeLessThanOrEqual(1)
      expect(row.x + row.width - (next.x + next.width)).toBeLessThanOrEqual(1)
      expect(
        Math.abs(label.x + label.width / 2 - (row.x + row.width / 2)),
      ).toBeLessThanOrEqual(2)
      expect(previous.height).toBeGreaterThanOrEqual(40)
      expect(next.height).toBeGreaterThanOrEqual(40)
    }
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      viewport: document.documentElement.clientWidth,
    }))
    expect(widths.scroll).toBeLessThanOrEqual(widths.viewport)
  })
}

test('[web-admin-teachers/R6-S16] The pager keeps focus at the ends, and R6-S17 the bottom press scrolls to the list', async ({
  page,
  browserName,
}) => {
  // given 45 teachers and the admin on page 2 with the keyboard on Next
  await stub45Teachers(page)
  await page.setViewportSize({ width: 1280, height: 600 })
  await loginAsAdminInUi(page)
  await page.goto('/admin?page=2')
  const top = page.getByRole('navigation', {
    name: en.adminTeachers.pager.label,
  })
  const next = top.first().getByRole('button', {
    name: en.adminTeachers.pager.next,
  })
  const previous = top.first().getByRole('button', {
    name: en.adminTeachers.pager.previous,
  })
  await expect(page.getByText('Pager Person 21')).toBeVisible()
  await next.focus()

  // when Enter is pressed
  await page.keyboard.press('Enter')

  // then Next is disabled and focus is on Previous
  await expect(next).toBeDisabled()
  await expect(previous).toBeFocused()
  await expect(top.first()).toContainText('Page 3 of 3')

  // and the bottom pager's Previous scrolls the list top into view without moving focus
  await expect(page.getByText('Pager Person 41')).toBeVisible()
  const bottomPrevious = top.last().getByRole('button', {
    name: en.adminTeachers.pager.previous,
  })
  // the 5 rows of page 3 cannot scroll the list top to the window's top in 600 px
  await page.setViewportSize({ width: 1280, height: 400 })
  await bottomPrevious.scrollIntoViewIfNeeded()
  await bottomPrevious.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Pager Person 21')).toBeVisible()
  await expect(bottomPrevious).toBeFocused()
  await expectListTopInView(page, browserName)
})

test('[web-admin-teachers/R6-S17] The bottom Previous to the first page keeps the list top in view', async ({
  page,
  browserName,
}) => {
  // given 45 teachers, the admin on page 2 with the keyboard on the bottom Previous
  await stub45Teachers(page)
  await page.setViewportSize({ width: 1280, height: 600 })
  await loginAsAdminInUi(page)
  await page.goto('/admin?page=2')
  const bars = page.getByRole('navigation', {
    name: en.adminTeachers.pager.label,
  })
  const bottomPrevious = bars.last().getByRole('button', {
    name: en.adminTeachers.pager.previous,
  })
  const bottomNext = bars.last().getByRole('button', {
    name: en.adminTeachers.pager.next,
  })
  await expect(page.getByText('Pager Person 21')).toBeVisible()
  await bottomPrevious.scrollIntoViewIfNeeded()
  await bottomPrevious.focus()

  // when Enter is pressed
  await page.keyboard.press('Enter')

  // then page 1 shows, Previous is disabled, focus is on the bottom Next and the list top (its first row) stays in view
  await expect(page.getByText('Pager Person 01')).toBeVisible()
  await expect(bottomPrevious).toBeDisabled()
  await expect(bottomNext).toBeFocused()
  await expectListTopInView(page, browserName)
  await expect(page.getByText('Pager Person 01')).toBeInViewport()
})

test('[web-admin-teachers/R6-S18] A pager press keeps focus off the heading and [web-client/R36-S28] the rail link focuses it', async ({
  page,
}) => {
  // given 45 teachers and the admin on page 1 with Next focused
  await stub45Teachers(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await loginAsAdminInUi(page)
  const heading = page.getByRole('heading', { level: 1 })
  const next = page
    .getByRole('navigation', { name: en.adminTeachers.pager.label })
    .first()
    .getByRole('button', { name: en.adminTeachers.pager.next })
  await expect(page.getByText('Pager Person 01')).toBeVisible()
  await next.focus()

  // when Next is pressed, then Back
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\?page=2$/)
  await expect(page.getByText('Pager Person 21')).toBeVisible()

  // then the heading did not take focus and the button kept it
  await expect(heading).not.toBeFocused()
  await expect(next).toBeFocused()
  await page.goBack()
  await expect(page.getByText('Pager Person 01')).toBeVisible()
  await expect(heading).not.toBeFocused()

  // and the rail link to /admin from ?page=2 focuses the heading
  await next.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\?page=2$/)
  await page
    .getByRole('navigation', { name: en.rail.label })
    .getByRole('link', { name: en.rail.teachers })
    .click()
  await expect(page).toHaveURL(/\/admin$/)
  await expect(heading).toBeFocused()
})

test('[web-admin-teachers/R5-S6] A link request after the session became a teacher’s', async ({
  page,
  context,
  playwright,
  baseURL,
}) => {
  // given an admin on /admin, on the row of a teacher without a password
  const api = await playwright.request.newContext({ baseURL })
  const teacher = await createTeacher(api, 'Second Tab Teacher')
  const other = await createTeacher(api, 'Invited Teacher')
  await api.dispose()
  await loginAsAdminInUi(page)
  await page.goto(`/admin?q=${encodeURIComponent(other.email)}`)
  const invite = page.getByRole('button', {
    name: en.adminTeachers.actions.inviteLink,
  })
  await expect(invite).toBeVisible()

  // and another tab has used a teacher's set-password link
  const second = await context.newPage()
  await second.goto(linkPath(teacher.setPasswordLink))
  await fillChecked(
    second.getByLabel(en.setPassword.password, { exact: true }),
    'teacher-pass-1',
  )
  await fillChecked(
    second.getByLabel(en.setPassword.confirm, { exact: true }),
    'teacher-pass-1',
  )
  await second.getByRole('button', { name: en.setPassword.submit }).click()
  await expect(second).toHaveURL(/\/teacher$/)
  await second.close()

  // when
  await invite.click()

  // then the teacher's cabinet, with no error and focus on its h1
  await expect(page).toHaveURL(/\/teacher$/)
  await expect(
    page.getByRole('heading', { level: 1, name: en.rail.courses }),
  ).toBeFocused()
  await expectUserName(page, teacher.name)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

// A teacher without a password, alone on the list, whose reset link request is answered
// with an unreadable body once `release` is called.
async function unreadableResetAnswer(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
) {
  const api = await playwright.request.newContext({ baseURL })
  const teacher = await createTeacher(api, 'Unshown Link Teacher')
  await api.dispose()
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/admin/users/*/reset-link', async (route) => {
    await held
    await route.fulfill({ status: 201, body: 'not json' })
  })
  await loginAsAdminInUi(page)
  await page.goto(`/admin?q=${encodeURIComponent(teacher.email)}`)
  const invite = page.getByRole('button', {
    name: en.adminTeachers.actions.inviteLink,
  })
  const alert = page.getByRole('alert')
  const message = en.adminTeachers.linkNotShown
    .replace('{{name}}', teacher.name)
    .replace('{{action}}', en.adminTeachers.actions.inviteLink)
  return { invite, alert, message, release }
}

test('[web-admin-teachers/R5-S8] A link that cannot be shown gives the pressed button its focus back', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given
  const { invite, alert, message, release } = await unreadableResetAnswer(
    page,
    playwright,
    baseURL,
  )

  // when
  await invite.click()
  await expect(page.locator('button[aria-busy="true"]')).toBeDisabled()
  release()

  // then
  await expect(alert).toHaveText(message)
  await expect(invite).toBeEnabled()
  await expect(invite).toBeFocused()
})

test('[web-admin-teachers/R5-S8] A link that cannot be shown leaves focus the admin moved', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a held request, and focus moved to the search field meanwhile
  const { invite, alert, message, release } = await unreadableResetAnswer(
    page,
    playwright,
    baseURL,
  )
  await invite.click()
  await expect(page.locator('button[aria-busy="true"]')).toBeDisabled()
  const search = page.getByLabel(en.adminTeachers.search.label)
  await search.focus()

  // when
  release()

  // then
  await expect(alert).toHaveText(message)
  await expect(invite).toBeEnabled()
  await expect(search).toBeFocused()
})

// ---- The mailed-link notice (R2-S26, R4-S11, R5-S9, R8) ----
//
// The stack answers in `response` mode, so the mail answers come from `page.route` mocks.

type Playwright = PlaywrightWorkerArgs['playwright']
type Texts = typeof en
type Answer = (route: Route) => Promise<void>

const RESET_LINK = '**/api/admin/users/*/reset-link'

const mailedAnswer =
  (email: string, status = 202): Answer =>
  (route) =>
    route.fulfill({ status, json: { mailedTo: email } })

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

function noticeText(email: string, texts: Texts = en) {
  return texts.mailedLink.text.replace('{{email}}', email)
}

function noticeOf(page: Page, email: string, texts: Texts = en) {
  return page.locator('section').filter({ hasText: noticeText(email, texts) })
}

// A teacher made through the API (no password yet), with the id the create mock answers.
async function newTeacher(
  playwright: Playwright,
  baseURL: string | undefined,
  name: string,
) {
  const api = await playwright.request.newContext({ baseURL })
  const teacher = await createTeacher(api, name)
  const found = await api.get(
    `/api/admin/teachers?page=0&size=20&q=${encodeURIComponent(teacher.email)}`,
  )
  const body = (await found.json()) as { items: { id: string | number }[] }
  await api.dispose()
  return { ...teacher, id: String(body.items[0].id) }
}

// The admin page showing `names` (one search token in each) with the reset-link request
// answered by `world.answer` (default: mailed to the teacher's address).
async function mailWorld(
  page: Page,
  playwright: Playwright,
  baseURL: string | undefined,
  options: { count?: number; language?: 'en' | 'ru'; address?: string } = {},
) {
  const token = `mail${Date.now()}${Math.random().toString(36).slice(2, 6)}`
  const teachers: Awaited<ReturnType<typeof newTeacher>>[] = []
  for (let index = 0; index < (options.count ?? 1); index++) {
    teachers.push(
      await newTeacher(playwright, baseURL, `Mail ${token} ${index}`),
    )
  }
  const world = {
    token,
    teachers,
    answer: undefined as Answer | undefined,
    requests: 0,
  }
  await page.route(RESET_LINK, async (route) => {
    if (route.request().method() !== 'POST') {
      await route.fallback()
      return
    }
    world.requests++
    const id = /users\/([^/]+)\/reset-link/.exec(route.request().url())![1]
    const owner = teachers.find((item) => item.id === id)!
    await (world.answer ?? mailedAnswer(options.address ?? owner.email))(route)
  })
  await loginAsAdminInUi(page)
  if (options.language === 'ru') {
    await chooseLanguage(page, 'ru')
  }
  await page.goto(`/admin?q=${token}`)
  const texts: Texts = options.language === 'ru' ? (ru as Texts) : en
  const rowOf = (index: number) =>
    page.getByRole('row').filter({ hasText: teachers[index].name })
  return {
    ...world,
    texts,
    rowOf,
    state: world,
    invite: (index: number) =>
      rowOf(index).getByRole('button', {
        name: texts.adminTeachers.actions.inviteLink,
      }),
    sendAgain: page.getByRole('button', { name: texts.mailedLink.sendAgain }),
    sending: page.getByRole('button', { name: texts.mailedLink.sending }),
    close: page.getByRole('button', { name: texts.mailedLink.close }),
    tryAgain: page.getByRole('button', { name: texts.ui.tryAgain }),
  }
}

// The same, with the notice of the first teacher shown in her follow row.
async function withNotice(
  page: Page,
  playwright: Playwright,
  baseURL: string | undefined,
  options: Parameters<typeof mailWorld>[3] = {},
) {
  const world = await mailWorld(page, playwright, baseURL, options)
  await world.invite(0).click()
  const address = options.address ?? world.teachers[0].email
  const notice = noticeOf(page, address, world.texts)
  await expect(notice).toBeVisible()
  return { ...world, notice, address }
}

test('[web-admin-teachers/R2-S26] A create answered with mailedTo shows the notice', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a teacher who exists, and the create request answered in mail mode
  const teacher = await newTeacher(playwright, baseURL, 'Mail Created')
  await page.route('**/api/admin/teachers', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.fallback()
      return
    }
    await route.fulfill({
      status: 201,
      json: { id: teacher.id, mailedTo: teacher.email },
    })
  })
  await loginAsAdminInUi(page)

  // when the admin submits the dialog with her email
  const add = page.getByRole('button', { name: en.adminTeachers.add })
  await add.click()
  const dialog = page.getByRole('dialog')
  const fields = en.adminTeachers.create
  await dialog.getByLabel(fields.name, { exact: true }).fill(teacher.name)
  await dialog.getByLabel(fields.email, { exact: true }).fill(teacher.email)
  await dialog.getByLabel(fields.timeZone).selectOption('Europe/Berlin')
  await dialog.getByLabel(fields.nativeLanguage).selectOption('de')
  await dialog.getByRole('button', { name: fields.submit }).click()

  // then she is first with the badge and the notice is in the row after hers
  await expect(dialog).toBeHidden()
  const row = page.locator('tbody').getByRole('row').first()
  await expect(row).toContainText(teacher.email)
  await expect(row).toContainText(en.adminTeachers.justAdded)
  const follow = row.locator('xpath=following-sibling::tr[1]')
  await expect(follow.getByText(noticeText(teacher.email))).toBeVisible()
  await expect(follow.getByRole('cell')).toHaveAttribute('colspan', '4')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.locator('input[readonly]')).toHaveCount(0)
  await expect(add).toBeFocused()
})

test('[web-admin-teachers/R4-S11] Reactivating a teacher who never set a password, in mail mode', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a deactivated teacher without a password, and the reactivation answered with mailedTo
  const teacher = await newTeacher(playwright, baseURL, 'Mail Reactivated')
  const api = await playwright.request.newContext({ baseURL })
  await loginAsAdmin(api)
  const deactivated = await api.post(
    `/api/admin/teachers/${teacher.id}/deactivate`,
    { headers: await csrfHeaders(api) },
  )
  expect(deactivated.status()).toBe(204)
  await api.dispose()
  await page.route(
    `**/api/admin/teachers/${teacher.id}/reactivate`,
    async (route) => {
      // the real request runs, so the list shows her as waiting; only the answer is the mail mode one
      await route.fetch()
      await route.fulfill({ status: 200, json: { mailedTo: teacher.email } })
    },
  )
  await loginAsAdminInUi(page)
  await page.goto(`/admin?q=${encodeURIComponent(teacher.email)}`)

  // when the admin presses "Reactivate"
  const row = page.getByRole('row').filter({ hasText: teacher.name })
  await row
    .getByRole('button', { name: en.adminTeachers.actions.reactivate })
    .click()

  // then the notice is in the row after hers and her status reads "Waiting for password"
  await expect(page.getByText(noticeText(teacher.email))).toBeVisible()
  await expect(row.getByText(en.adminTeachers.status.WAITING)).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)

  // and Close moves focus to "Add teacher"
  await page.getByRole('button', { name: en.mailedLink.close }).click()
  await expect(page.getByText(noticeText(teacher.email))).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: en.adminTeachers.add }),
  ).toBeFocused()
})

for (const language of ['en', 'ru'] as const) {
  test(`[web-admin-teachers/R5-S9] A link button answered with mailedTo shows the notice (${language})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a teacher without a password
    const world = await mailWorld(page, playwright, baseURL, { language })

    // when the admin presses "New invite link" and the answer is mailedTo
    const pressed = world.invite(0)
    await pressed.click()

    // then the notice of R8-S1 is in the row after hers, with no alert
    const email = world.teachers[0].email
    const notice = noticeOf(page, email, world.texts)
    await expect(notice).toBeVisible()
    await expect(
      world.rowOf(0).locator('xpath=following-sibling::tr[1]').locator(notice),
    ).toHaveCount(1)
    await expect(page.getByRole('alert')).toHaveCount(0)

    // and Close returns focus to the pressed button
    await world.close.click()
    await expect(notice).toHaveCount(0)
    await expect(pressed).toBeFocused()
  })
}

for (const language of ['en', 'ru'] as const) {
  test(`[web-admin-teachers/R8-S1] The notice says where the link went (${language})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the mail answer
    const { notice, sendAgain, close, texts, address } = await withNotice(
      page,
      playwright,
      baseURL,
      { language },
    )

    // then the sentence, two secondary buttons, and no link, field or Copy
    await expect(notice.getByText(noticeText(address, texts))).toBeVisible()
    await expect(sendAgain).toBeVisible()
    await expect(close).toBeVisible()
    const background = (button: Locator) =>
      button.evaluate((node) => getComputedStyle(node).backgroundColor)
    const primary = await background(
      page.getByRole('button', { name: texts.adminTeachers.add }),
    )
    expect(await background(sendAgain)).toBe(await background(close))
    expect(await background(sendAgain)).not.toBe(primary)
    await expect(notice.locator('input')).toHaveCount(0)
    await expect(
      notice.getByRole('button', { name: texts.issuedLink.copy }),
    ).toHaveCount(0)
  })
}

test('[web-admin-teachers/R8-S2] The notice takes the place of the link box', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the notice of the first teacher in her follow row, with a second teacher listed
  const world = await withNotice(page, playwright, baseURL, { count: 2 })
  const [anna, bob] = world.teachers
  await expect(
    world
      .rowOf(0)
      .locator('xpath=following-sibling::tr[1]')
      .locator(world.notice),
  ).toHaveCount(1)

  // when a search leaves her row out, the notice stands above the list
  const search = page.getByLabel(en.adminTeachers.search.label)
  await search.fill(bob.email)
  await search.press('Enter')
  await expect(world.rowOf(1)).toBeVisible()
  await expect(world.rowOf(0)).toHaveCount(0)
  await expect(world.notice).toBeVisible()
  const above = await world.notice.evaluate(
    (node, table) =>
      !!(
        node.compareDocumentPosition(document.querySelector(table)!) &
        Node.DOCUMENT_POSITION_FOLLOWING
      ),
    'table',
  )
  expect(above).toBe(true)

  // and it returns into her row when she is listed again
  await search.fill(world.token)
  await search.press('Enter')
  await expect(
    world
      .rowOf(0)
      .locator('xpath=following-sibling::tr[1]')
      .locator(world.notice),
  ).toHaveCount(1)

  // and Bob's notice closes hers: one notice, and no follow row after her
  await world.invite(1).click()
  await expect(noticeOf(page, bob.email)).toBeVisible()
  await expect(noticeOf(page, anna.email)).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: en.mailedLink.close }),
  ).toHaveCount(1)
})

test('[web-admin-teachers/R8-S3] Closing the notice', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the notice
  const world = await withNotice(page, playwright, baseURL)
  const address = world.address

  // when the admin presses Close
  await world.close.click()

  // then it is gone, the address and the text are on the page nowhere else (but the row), and
  // in neither storage; focus is on the pressed button; the announcement is cleared
  await expect(world.notice).toHaveCount(0)
  await expect(page.getByText(noticeText(address))).toHaveCount(0)
  await expect(
    page.getByText(en.mailedLink.announce.replace('{{email}}', address)),
  ).toHaveCount(0)
  const stored = await page.evaluate(() =>
    JSON.stringify({ ...localStorage, ...sessionStorage }),
  )
  expect(stored).not.toContain(address)
  await expect(world.invite(0)).toBeFocused()
})

test('[web-admin-teachers/R8-S4] Send again repeats the reset-link request and is busy while it runs', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the notice, and the next request held
  const world = await withNotice(page, playwright, baseURL)
  const hold = gated(mailedAnswer(world.address))
  world.state.answer = hold.answer
  const before = world.state.requests
  const labelBox = await stableBox(world.sendAgain)

  // when the admin presses Send again, and again
  await world.sendAgain.click()
  await expect(world.sending).toBeDisabled()
  await world.sending.click({ force: true }).catch(() => undefined)

  // then one request is sent, the button is busy with the same width, Close works, and the row's buttons are disabled
  await expect(world.sending).toHaveAttribute('aria-busy', 'true')
  expect((await stableBox(world.sending)).width).toBeCloseTo(labelBox.width, 0)
  await expect(world.close).toBeEnabled()
  await expect(world.invite(0)).toBeDisabled()
  await expect(world.invite(0)).toHaveText(en.adminTeachers.actions.inviteLink)
  expect(world.state.requests).toBe(before + 1)
  hold.release()
  await expect(world.sendAgain).toBeEnabled()
})

test('[web-admin-teachers/R8-S5] A successful resend keeps one notice and says so', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the notice with focus on Send again
  const world = await withNotice(page, playwright, baseURL)
  await world.sendAgain.focus()
  const handle = await world.notice.elementHandle()

  // when it is pressed, and again
  await world.sendAgain.click()
  const sent = world.notice.getByText(en.mailedLink.sentAgain)
  await expect(sent).toBeVisible()
  await expect(world.sendAgain).toBeFocused()
  await world.sendAgain.click()
  await expect(sent).toBeVisible()

  // then it is the same notice, with focus kept
  expect(await handle!.evaluate((node) => node.isConnected)).toBe(true)
  await expect(world.notice).toHaveCount(1)
  await expect(world.sendAgain).toBeEnabled()
  await expect(world.sendAgain).toBeFocused()
})

test('[web-admin-teachers/R8-S6] A rate-limited resend', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the notice, and the next request answered 429
  const world = await withNotice(page, playwright, baseURL)
  world.state.answer = problemAnswer(429, 'RATE_LIMITED')
  await world.sendAgain.focus()

  // when Send again is pressed
  await world.sendAgain.click()

  // then the alert is inside the notice, with no Try again, and both buttons work
  const alert = world.notice.getByRole('alert')
  await expect(alert).toHaveText(en.errors.RATE_LIMITED)
  await expect(world.tryAgain).toHaveCount(0)
  await expect(world.sendAgain).toBeEnabled()
  await expect(world.close).toBeEnabled()
  await expect(world.sendAgain).toBeFocused()

  // and the next press clears it
  world.state.answer = mailedAnswer(world.address)
  await world.sendAgain.click()
  await expect(alert).toHaveCount(0)
})

test('[web-admin-teachers/R8-S7] Another resend error has Try again', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the notice, and the next request failing
  const world = await withNotice(page, playwright, baseURL)
  world.state.answer = problemAnswer(500, 'INTERNAL_ERROR')
  await world.sendAgain.click()

  // then a banner with Try again is inside the notice
  await expect(world.notice.getByRole('alert')).toHaveText(
    en.errors.INTERNAL_ERROR,
  )
  await expect(world.tryAgain).toBeVisible()

  // when Try again is pressed and the retry is held, it is aria-disabled and keeps focus
  const hold = gated(mailedAnswer(world.address))
  world.state.answer = hold.answer
  await world.tryAgain.click()
  await expect(world.tryAgain).toHaveAttribute('aria-disabled', 'true')
  await expect(world.tryAgain).toHaveJSProperty('disabled', false)
  await expect(world.tryAgain).toBeFocused()
  const requests = world.state.requests
  await world.tryAgain.click({ force: true })
  expect(world.state.requests).toBe(requests)

  // then after the success the banner is gone, the success line shows and Send again has focus
  hold.release()
  await expect(world.tryAgain).toHaveCount(0)
  await expect(world.notice.getByRole('alert')).toHaveCount(0)
  await expect(world.notice.getByText(en.mailedLink.sentAgain)).toBeVisible()
  await expect(world.sendAgain).toBeFocused()

  // and in a second run a network failure shows the generic error with Try again
  world.state.answer = (route) => route.abort('failed')
  await world.sendAgain.click()
  await expect(world.notice.getByRole('alert')).toHaveText(en.errors.generic)
  await expect(world.tryAgain).toBeVisible()
})

test('[web-admin-teachers/R8-S8] A create answer with no usable id offers Close only', async ({
  page,
}) => {
  // given a create answered with mailedTo and no id
  await page.route('**/api/admin/teachers', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.fallback()
      return
    }
    await route.fulfill({ status: 201, json: { mailedTo: 'zoe@example.com' } })
  })
  await loginAsAdminInUi(page)

  // when the admin submits the dialog
  await page.getByRole('button', { name: en.adminTeachers.add }).click()
  const dialog = page.getByRole('dialog')
  const fields = en.adminTeachers.create
  await dialog.getByLabel(fields.name, { exact: true }).fill('Zoe Young')
  await dialog.getByLabel(fields.email, { exact: true }).fill('zoe@example.com')
  await dialog.getByLabel(fields.timeZone).selectOption('Europe/Berlin')
  await dialog.getByLabel(fields.nativeLanguage).selectOption('de')
  await dialog.getByRole('button', { name: fields.submit }).click()

  // then the notice is above the list with Close only
  const notice = noticeOf(page, 'zoe@example.com')
  await expect(notice).toBeVisible()
  await expect(notice.getByRole('button')).toHaveCount(1)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.locator('tbody section')).toHaveCount(0)

  // and Close removes it and focus goes to Add teacher
  await notice.getByRole('button', { name: en.mailedLink.close }).click()
  await expect(notice).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: en.adminTeachers.add }),
  ).toBeFocused()
})

test('[web-admin-teachers/R8-S9] A resend answered after the notice is gone is ignored', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given Send again held, then Close pressed
  const world = await withNotice(page, playwright, baseURL)
  const hold = gated(problemAnswer(500, 'INTERNAL_ERROR'))
  world.state.answer = hold.answer
  await world.sendAgain.click()
  await expect(world.sending).toBeDisabled()
  await world.close.click()
  await expect(world.notice).toHaveCount(0)

  // when the held request answers
  hold.release()
  await page.waitForTimeout(300)

  // then nothing comes back: no notice, no alert, no message
  await expect(world.notice).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByText(en.mailedLink.sentAgain)).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: en.mailedLink.sendAgain }),
  ).toHaveCount(0)
})

test('[web-admin-teachers/R8-S10] The notice is announced once', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the page loaded with a region for the announcement, empty
  const world = await mailWorld(page, playwright, baseURL)
  const address = world.teachers[0].email
  const text = en.mailedLink.announce.replace('{{email}}', address)
  await expect(page.getByRole('status').filter({ hasText: text })).toHaveCount(
    0,
  )

  // when the notice appears
  await world.invite(0).click()

  // then the region gains the text once, and the visible sentence is not a live region
  await expect(page.getByRole('status').filter({ hasText: text })).toHaveCount(
    1,
  )
  await expect(
    page.getByRole('status').filter({ hasText: noticeText(address) }),
  ).toHaveCount(0)
  expect(
    await page
      .getByText(noticeText(address))
      .evaluate(
        (node) => node.closest('[role="status"], [aria-live]') === null,
      ),
  ).toBe(true)

  // and Close clears the text
  await world.close.click()
  await expect(page.getByRole('status').filter({ hasText: text })).toHaveCount(
    0,
  )
})

for (const language of ['en', 'ru'] as const) {
  test(`[web-admin-teachers/R8-S11] The notice fits a phone (${language})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the 360 px screen and a 200-character address
    await page.setViewportSize({ width: 360, height: 800 })
    const address = `${'a'.repeat(185)}@example.com`
    const world = await withNotice(page, playwright, baseURL, {
      language,
      address,
    })
    const { notice, texts } = world
    const fits = async () => {
      await settle(page)
      const measured = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        viewport: document.documentElement.clientWidth,
      }))
      expect(measured.scroll).toBeLessThanOrEqual(measured.viewport)
      const box = await stableBox(notice)
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(360)
      // the text, buttons and banners keep the box's inner padding (--space-group) from both
      // edges, and the buttons keep apart from each other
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
      const buttons = await notice.getByRole('button').all()
      const boxes = []
      for (const button of buttons) boxes.push(await stableBox(button))
      for (let index = 1; index < boxes.length; index++) {
        const a = boxes[index - 1]
        const b = boxes[index]
        const apart =
          b.x >= a.x + a.width + 4 - 0.5 || b.y >= a.y + a.height + 4 - 0.5
        expect(apart).toBe(true)
      }
    }

    // then the idle notice fits
    await expect(notice.getByText(noticeText(address, texts))).toBeVisible()
    await fits()

    // and so do busy, sent again, 429 and the generic error with Try again
    const hold = gated(mailedAnswer(address))
    world.state.answer = hold.answer
    await world.sendAgain.click()
    await expect(world.sending).toBeDisabled()
    await fits()
    hold.release()
    await expect(notice.getByText(texts.mailedLink.sentAgain)).toBeVisible()
    await fits()
    world.state.answer = problemAnswer(429, 'RATE_LIMITED')
    await world.sendAgain.click()
    await expect(notice.getByRole('alert')).toBeVisible()
    await fits()
    world.state.answer = problemAnswer(500, 'INTERNAL_ERROR')
    await world.sendAgain.click()
    await expect(world.tryAgain).toBeVisible()
    await fits()
  })
}

test('[web-admin-teachers/R8-S12] A link wins over mailedTo, and neither is still reported', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a link button answered with both a link and mailedTo
  const world = await mailWorld(page, playwright, baseURL)
  const link = 'https://x.test/set-password#token=abc'
  world.state.answer = (route) =>
    route.fulfill({
      status: 201,
      json: { link, mailedTo: world.teachers[0].email },
    })

  // when pressed, the link shows and no notice
  await world.invite(0).click()
  await expect(page.locator(`input[value="${link}"]`)).toBeVisible()
  await expect(page.getByText(noticeText(world.teachers[0].email))).toHaveCount(
    0,
  )

  // and with neither (or a mailedTo that is not a string) the unshowable-link alert shows
  world.state.answer = (route) =>
    route.fulfill({ status: 200, json: { mailedTo: 1 } })
  await world.invite(0).click()
  await expect(page.getByRole('alert')).toHaveText(
    en.adminTeachers.linkNotShown
      .replace('{{name}}', world.teachers[0].name)
      .replace('{{action}}', en.adminTeachers.actions.inviteLink),
  )
  await expect(page.getByText(/is on its way/)).toHaveCount(0)
})

test('[web-admin-teachers/R8-S13] The notice keeps its state when it moves', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the notice with Send again held
  const world = await withNotice(page, playwright, baseURL, { count: 2 })
  const hold = gated(mailedAnswer(world.address))
  world.state.answer = hold.answer
  await world.sendAgain.focus()
  await world.sendAgain.click()
  await expect(world.sending).toBeDisabled()

  // when her row leaves the view
  const search = page.getByLabel(en.adminTeachers.search.label)
  await search.fill(world.teachers[1].email)
  await search.press('Enter')
  await expect(world.rowOf(0)).toHaveCount(0)

  // then the notice is still busy, and the answer lands in it
  await expect(world.notice).toBeVisible()
  await expect(world.sending).toBeDisabled()
  hold.release()
  await expect(world.notice.getByText(en.mailedLink.sentAgain)).toBeVisible()
  await expect(world.sendAgain).toBeEnabled()

  // and when she comes back the line and the notice stay
  await search.fill(world.token)
  await search.press('Enter')
  await expect(world.rowOf(0)).toBeVisible()
  await expect(world.notice.getByText(en.mailedLink.sentAgain)).toBeVisible()
  await expect(world.notice).toHaveCount(1)
})

test('[web-admin-teachers/R8-S13] The error with Try again moves with the notice', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the notice showing the generic error with Try again
  const world = await withNotice(page, playwright, baseURL, { count: 2 })
  world.state.answer = problemAnswer(500, 'INTERNAL_ERROR')
  await world.sendAgain.click()
  await expect(world.tryAgain).toBeVisible()

  // when her row leaves the view and comes back
  const search = page.getByLabel(en.adminTeachers.search.label)
  await search.fill(world.teachers[1].email)
  await search.press('Enter')
  await expect(world.rowOf(0)).toHaveCount(0)

  // then the notice above the list still shows the error with Try again
  await expect(world.notice.getByRole('alert')).toHaveText(
    en.errors.INTERNAL_ERROR,
  )
  await expect(world.tryAgain).toBeVisible()
  await search.fill(world.token)
  await search.press('Enter')
  await expect(world.rowOf(0)).toBeVisible()
  await expect(world.notice.getByRole('alert')).toHaveText(
    en.errors.INTERNAL_ERROR,
  )
  await expect(world.notice).toHaveCount(1)
})

test('[web-admin-teachers/R8-S14] A resend answer of another shape', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the notice, and the next answer a 202 with neither a link nor mailedTo
  const world = await withNotice(page, playwright, baseURL)
  world.state.answer = (route) => route.fulfill({ status: 202, json: {} })

  // when Send again is pressed
  await world.sendAgain.click()

  // then the alert of R5-S8 is inside the notice with Try again
  await expect(world.notice.getByRole('alert')).toHaveText(
    en.adminTeachers.linkNotShown
      .replace('{{name}}', world.teachers[0].name)
      .replace('{{action}}', en.adminTeachers.actions.inviteLink),
  )
  await expect(world.tryAgain).toBeVisible()

  // and an answer with a usable link replaces the notice by the link box
  const link = 'https://x.test/set-password#token=def'
  world.state.answer = (route) => route.fulfill({ status: 201, json: { link } })
  await world.tryAgain.click()
  await expect(page.locator(`input[value="${link}"]`)).toBeVisible()
  await expect(world.notice).toHaveCount(0)
  // and focus, which was on Try again, is on the link field and not lost to the body
  await expect(page.locator(`input[value="${link}"]`)).toBeFocused()
})

test('[web-admin-teachers/R8-S15] The notice follows the placement rules of the link box', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a create answered with id and mailedTo, and a lookup that fails
  const teacher = await newTeacher(playwright, baseURL, 'Mail Placed')
  await page.route('**/api/admin/teachers', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.fallback()
      return
    }
    await route.fulfill({
      status: 201,
      json: { id: teacher.id, mailedTo: teacher.email },
    })
  })
  await page.route('**/api/admin/teachers?*size=100*', (route) =>
    problemAnswer(500, 'INTERNAL_ERROR')(route),
  )
  await loginAsAdminInUi(page)

  // when the admin creates
  await page.getByRole('button', { name: en.adminTeachers.add }).click()
  const dialog = page.getByRole('dialog')
  const fields = en.adminTeachers.create
  await dialog.getByLabel(fields.name, { exact: true }).fill(teacher.name)
  await dialog.getByLabel(fields.email, { exact: true }).fill(teacher.email)
  await dialog.getByLabel(fields.timeZone).selectOption('Europe/Berlin')
  await dialog.getByLabel(fields.nativeLanguage).selectOption('de')
  await dialog.getByRole('button', { name: fields.submit }).click()

  // then the notice is above the list, with no badge and no alert, and focus on Add teacher
  const notice = noticeOf(page, teacher.email)
  await expect(notice).toBeVisible()
  await expect(page.locator('tbody section')).toHaveCount(0)
  await expect(page.getByText(en.adminTeachers.justAdded)).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: en.adminTeachers.add }),
  ).toBeFocused()
})

test('[web-admin-teachers/R8-S16] A resend to a deactivated teacher offers no retry', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the notice, and the next request answered 409
  const world = await withNotice(page, playwright, baseURL)
  world.state.answer = problemAnswer(409, 'TARGET_ACCOUNT_DEACTIVATED')

  // when Send again is pressed
  await world.sendAgain.click()

  // then the error is inside the notice with no Try again, Send again is gone and Close has focus
  await expect(world.notice.getByRole('alert')).toHaveText(
    en.errors.TARGET_ACCOUNT_DEACTIVATED,
  )
  await expect(world.tryAgain).toHaveCount(0)
  await expect(world.sendAgain).toHaveCount(0)
  await expect(world.close).toBeFocused()
})

// ---- "Wrong address?" and the dialog of R12 (R8-S17 to R8-S19, R12-S1 to R12-S15) ----
//
// The correction request is answered here: a success runs the real request (so her row shows the
// new address after the reload) and only swaps the answer for the mail mode one; a failure is
// fulfilled without a call.

const CORRECT_URL = '**/api/admin/teachers/*/email'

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

// The page with Anna's notice shown and the correction request routed to `state.answer`.
async function correctionWorld(
  page: Page,
  playwright: Playwright,
  baseURL: string | undefined,
  options: Parameters<typeof mailWorld>[3] = {},
) {
  const world = await withNotice(page, playwright, baseURL, options)
  const state = {
    answer: undefined as Answer | undefined,
    bodies: [] as { email: string }[],
  }
  await page.route(CORRECT_URL, async (route) => {
    if (route.request().method() !== 'POST') {
      await route.fallback()
      return
    }
    const body = route.request().postDataJSON() as { email: string }
    state.bodies.push(body)
    if (state.answer) {
      await state.answer(route)
      return
    }
    const real = await route.fetch()
    expect(real.status(), 'the real correction').toBe(200)
    await route.fulfill({ status: 200, json: { mailedTo: body.email } })
  })
  let lists = 0
  page.on('request', (request) => {
    if (
      request.method() === 'GET' &&
      /\/api\/admin\/teachers\?/.test(request.url())
    ) {
      lists++
    }
  })
  const texts = world.texts
  const dialog = page.getByRole('dialog', { name: texts.emailCorrect.title })
  return {
    ...world,
    correction: state,
    lists: () => lists,
    wrong: world.notice.getByRole('button', { name: texts.emailCorrect.open }),
    dialog,
    field: dialog.getByLabel(texts.emailCorrect.field),
    save: dialog.locator('button[type="submit"]'),
    cancel: dialog.getByRole('button', { name: texts.emailCorrect.cancel }),
    fixed: `fixed.${world.token}@example.com`,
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

async function noHorizontalScroll(page: Page) {
  await settle(page)
  const measured = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }))
  expect(measured.scroll).toBeLessThanOrEqual(measured.viewport)
}

for (const language of ['en', 'ru'] as const) {
  test(`[web-admin-teachers/R12-S1] The dialog opens with the current address, nothing selected, typing appends (${language})`, async ({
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
    expect(world.correction.bodies).toHaveLength(0)

    // and typing x right after open appends it: the value ends with x, nothing was selected
    await page.keyboard.type('x')
    await expect(world.field).toHaveValue(`${address}x`)
    await expect(world.save).toBeEnabled()
  })
}

test('[web-admin-teachers/R12-S2] When Save is disabled, and Enter while it is sends nothing', async ({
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
  expect(world.correction.bodies).toHaveLength(0)
  await expect(world.dialog).toBeVisible()
})

test('[web-admin-teachers/R12-S3] Save sends one request, is busy and keeps the layout', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog, the request held, and a padded address typed
  const world = await correctionWorld(page, playwright, baseURL)
  const hold = gated(mailedAnswer(world.fixed, 200))
  world.correction.answer = hold.answer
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
    new RegExp(`${world.texts.emailCorrect.saving}`),
  )
  expect((await stableBox(world.save)).width).toBe(before.width)
  expect(world.correction.bodies).toEqual([{ email: world.fixed }])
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

test('[web-admin-teachers/R12-S3] Enter twice sends one request and the read-only field keeps focus', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog and the request held
  const world = await correctionWorld(page, playwright, baseURL)
  const hold = gated(mailedAnswer(world.fixed, 200))
  world.correction.answer = hold.answer
  await openCorrection(world)

  // when Enter is pressed in the field, then again
  await world.field.fill(world.fixed)
  await world.field.press('Enter')
  await expect(world.save).toBeDisabled()
  await world.field.press('Enter')

  // then one request went, the field is read-only and still focused
  expect(world.correction.bodies).toHaveLength(1)
  await expect(world.field).toHaveJSProperty('readOnly', true)
  await expect(world.field).toBeFocused()
  hold.release()
  await expect(world.dialog).toBeHidden()
})

test('[web-admin-teachers/R12-S4] A mailed answer shows the notice for the new address', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog, and the real correction behind the mailed answer
  const world = await correctionWorld(page, playwright, baseURL)
  const old = world.address
  const issuer = world.invite(0)
  await openCorrection(world)

  // when Save is pressed
  await sendCorrection(world, world.fixed)

  // then the dialog is gone and the notice is for the new address, the old one nowhere
  await expect(world.dialog).toBeHidden()
  const notice = noticeOf(page, world.fixed)
  await expect(notice).toBeVisible()
  await expect(noticeOf(page, old)).toHaveCount(0)
  // and the region says it once, and her row shows the new address at once and after the reload
  await expect(world.announced(world.fixed)).toHaveCount(1)
  await expect(world.rowOf(0)).toContainText(world.fixed)
  await page.waitForTimeout(300)
  await expect(world.rowOf(0)).toContainText(world.fixed)
  await expect(world.rowOf(0)).not.toContainText(old)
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
  await page.getByLabel(en.adminTeachers.search.label).focus()
  await world.invite(0).click({ trial: true })
  await page.waitForTimeout(200)
  await expect(page.getByLabel(en.adminTeachers.search.label)).toBeFocused()
  // and Close restores focus to the control that issued the first notice
  await notice
    .getByRole('button', { name: world.texts.mailedLink.close })
    .click()
  await expect(issuer).toBeFocused()
})

test('[web-admin-teachers/R12-S5] A link answer shows the link box and its field has focus', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog, and an answer with a link and mailedTo
  const world = await correctionWorld(page, playwright, baseURL)
  const link = 'https://x.test/set-password#token=corrected'
  world.correction.answer = (route) =>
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
  await expect(noticeOf(page, world.address)).toHaveCount(0)
  await expect(noticeOf(page, world.fixed)).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: world.texts.issuedLink.copy }),
  ).toBeVisible()
  await expect(world.announced(world.fixed)).toHaveCount(0)
})

test('[web-admin-teachers/R12-S6] A just-created teacher stays pinned after the correction', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a teacher who exists and a create answered in mail mode, so she is pinned with a notice
  const teacher = await newTeacher(playwright, baseURL, 'Mail Pinned')
  await page.route('**/api/admin/teachers', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.fallback()
      return
    }
    await route.fulfill({
      status: 201,
      json: { id: teacher.id, mailedTo: teacher.email },
    })
  })
  await page.route(CORRECT_URL, async (route) => {
    const body = route.request().postDataJSON() as { email: string }
    await route.fetch()
    await route.fulfill({ status: 200, json: { mailedTo: body.email } })
  })
  await loginAsAdminInUi(page)
  await page.getByRole('button', { name: en.adminTeachers.add }).click()
  const dialog = page.getByRole('dialog')
  const fields = en.adminTeachers.create
  await dialog.getByLabel(fields.name, { exact: true }).fill(teacher.name)
  await dialog.getByLabel(fields.email, { exact: true }).fill(teacher.email)
  await dialog.getByLabel(fields.timeZone).selectOption('Europe/Berlin')
  await dialog.getByLabel(fields.nativeLanguage).selectOption('de')
  await dialog.getByRole('button', { name: fields.submit }).click()
  const first = page.locator('tbody').getByRole('row').first()
  await expect(first).toContainText(en.adminTeachers.justAdded)
  const fixed = `pinned.${Date.now()}@example.com`

  // when the address is corrected
  await page.getByRole('button', { name: en.emailCorrect.open }).click()
  await page.getByLabel(en.emailCorrect.field).fill(fixed)
  await page.getByRole('button', { name: en.emailCorrect.save }).click()
  await expect(noticeOf(page, fixed)).toBeVisible()
  await page.waitForTimeout(400)

  // then she is still the first row with the badge and the new address
  await expect(first).toContainText(fixed)
  await expect(first).toContainText(en.adminTeachers.justAdded)
})

test('[web-admin-teachers/R12-S6] With a search for the old address the notice moves above the list', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a search for her old address
  const world = await correctionWorld(page, playwright, baseURL)
  await page.goto(`/admin?q=${encodeURIComponent(world.teachers[0].email)}`)
  await world.invite(0).click()
  await expect(world.notice).toBeVisible()
  await openCorrection(world)

  // when the correction succeeds
  await sendCorrection(world, world.fixed)

  // then her row leaves the view and the notice for the new address is above the list
  const notice = noticeOf(page, world.fixed)
  await expect(notice).toBeVisible()
  await expect(world.rowOf(0)).toHaveCount(0)
  expect(await notice.evaluate((node) => node.closest('table') === null)).toBe(
    true,
  )
  await expect(
    notice.getByRole('button', { name: world.texts.emailCorrect.open }),
  ).toBeFocused()
})

test('[web-admin-teachers/R12-S7] An address that is taken is a field error', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog and a 409 EMAIL_TAKEN at the field
  const world = await correctionWorld(page, playwright, baseURL)
  world.correction.answer = correctProblem(409, 'EMAIL_TAKEN', true)
  await openCorrection(world)
  const lists = world.lists()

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
  expect(world.lists()).toBe(lists)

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
  test(`[web-admin-teachers/R12-S8] ${code} is a field error`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the dialog and the answer of this run
    const world = await correctionWorld(page, playwright, baseURL)
    world.correction.answer = correctProblem(status, code, field)
    await openCorrection(world)
    const lists = world.lists()

    // when Save is pressed
    await sendCorrection(world, 'bad@example.com')

    // then the message is below the field, the value is kept, focus is on the field, no banner
    await expect(world.dialog.getByText(text)).toBeVisible()
    await expect(world.field).toHaveValue('bad@example.com')
    await expect(world.field).toBeFocused()
    await expect(world.dialog.getByRole('alert')).toHaveCount(0)
    await page.waitForTimeout(200)
    expect(world.lists()).toBe(lists)
  })
}

for (const [code, key] of [
  ['EMAIL_LOCKED', 'locked'],
  ['TARGET_ACCOUNT_DEACTIVATED', 'deactivated'],
] as const) {
  for (const how of ['click', 'enter'] as const) {
    test(`[web-admin-teachers/R12-S9] ${code} is a banner, sent by ${how}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      // given the dialog and the 409
      const world = await correctionWorld(page, playwright, baseURL)
      world.correction.answer = correctProblem(409, code)
      await openCorrection(world)
      const lists = world.lists()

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
      await expect.poll(() => world.lists()).toBeGreaterThan(lists)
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
  test(`[web-admin-teachers/R12-S10] A rate-limited correction is a banner, sent by ${how}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the dialog and a 429
    const world = await correctionWorld(page, playwright, baseURL)
    world.correction.answer = correctProblem(429, 'RATE_LIMITED')
    await openCorrection(world)
    const lists = world.lists()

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
    expect(world.lists()).toBe(lists)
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
  test(`[web-admin-teachers/R12-S11] Any other failure is a banner (${name})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the dialog and the failure of this run
    const world = await correctionWorld(page, playwright, baseURL)
    world.correction.answer = answer
    await openCorrection(world)
    const lists = world.lists()

    // when Save is pressed
    await sendCorrection(world, world.fixed)

    // then the banner shows the message, the value is kept, Save is enabled and has focus
    await expect(world.dialog.getByRole('alert')).toHaveText(text)
    await expect(world.field).toHaveValue(world.fixed)
    await expect(world.save).toBeEnabled()
    await expect(world.save).toBeFocused()
    // and the notice is not replaced, and the list loads again except after a 403
    await expect(world.notice).toBeAttached()
    if (reloads) await expect.poll(() => world.lists()).toBeGreaterThan(lists)
    else {
      await page.waitForTimeout(200)
      expect(world.lists()).toBe(lists)
    }
  })
}

test('[web-admin-teachers/R12-S12] The account is gone: the dialog and the notice close, with a message', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog and a 404
  const world = await correctionWorld(page, playwright, baseURL)
  world.correction.answer = correctProblem(404, 'NOT_FOUND')
  await openCorrection(world)
  const lists = world.lists()

  // when Save is pressed
  await sendCorrection(world, world.fixed)

  // then both close, the list loads again, the alert is shown and focus is on Add teacher
  await expect(world.dialog).toBeHidden()
  await expect(world.notice).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveText(en.errors.NOT_FOUND)
  await expect.poll(() => world.lists()).toBeGreaterThan(lists)
  await expect(
    page.getByRole('button', { name: en.adminTeachers.add }),
  ).toBeFocused()
  await expect(page.getByText(world.fixed)).toHaveCount(0)
})

test('[web-admin-teachers/R12-S13] Cancel, Escape and a second Escape close the dialog', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog with a value typed
  const world = await correctionWorld(page, playwright, baseURL)
  const sent = () => world.correction.bodies.length
  for (const how of ['cancel', 'escape', 'twice'] as const) {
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
    expect(sent()).toBe(0)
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

test('[web-admin-teachers/R12-S13] Escape during the request does not close the dialog (Chrome closes on a second one)', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the dialog and a held request
  const world = await correctionWorld(page, playwright, baseURL)
  const hold = gated(mailedAnswer(world.fixed, 200))
  world.correction.answer = hold.answer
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

test('[web-admin-teachers/R12-S15] The dialog texts are in Russian', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the notice in Russian and a locked account
  const world = await correctionWorld(page, playwright, baseURL, {
    language: 'ru',
  })
  world.correction.answer = correctProblem(409, 'EMAIL_LOCKED')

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

for (const language of ['en', 'ru'] as const) {
  test(`[web-admin-teachers/R12-S14] The dialog fits a phone (${language})`, async ({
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
    world.correction.answer = correctProblem(409, 'EMAIL_TAKEN', true)
    await sendCorrection(world, world.fixed)
    await expect(
      world.dialog.getByText(world.texts.errors.EMAIL_TAKEN),
    ).toBeVisible()
    await fits()
    world.correction.answer = correctProblem(429, 'RATE_LIMITED')
    await world.save.click()
    await expect(world.dialog.getByRole('alert')).toHaveText(
      world.texts.errors.RATE_LIMITED,
    )
    await fits()
    world.correction.answer = correctProblem(409, 'EMAIL_LOCKED')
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

test('[web-admin-teachers/R8-S17] Tab reaches Send again, Wrong address?, Close, and the button opens the dialog', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given the notice with focus on Send again
  const world = await correctionWorld(page, playwright, baseURL)
  await world.sendAgain.focus()

  // when Tab is pressed (macOS WebKit uses Option+Tab to visit all controls)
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
  expect(world.correction.bodies).toHaveLength(0)
})

test('[web-admin-teachers/R8-S18] The notice and the dialog do not run requests together', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the notice with two teachers listed
  const world = await correctionWorld(page, playwright, baseURL, { count: 2 })

  // when her resend is held, Wrong address? is disabled while Send again is busy
  const hold = gated(mailedAnswer(world.address))
  world.state.answer = hold.answer
  await world.sendAgain.click()
  await expect(world.sending).toBeDisabled()
  await expect(world.wrong).toBeDisabled()
  await expect(world.wrong).not.toHaveAttribute('aria-busy')
  hold.release()
  await expect(world.wrong).toBeEnabled()
  await expect(world.sendAgain).toBeFocused()

  // and while Bob's row request runs it is disabled too, and enabled again after
  const bob = gated(mailedAnswer(world.teachers[1].email))
  world.state.answer = bob.answer
  await world.invite(1).click()
  await expect(world.wrong).toBeDisabled()
  bob.release()
  await expect(noticeOf(page, world.teachers[1].email)).toBeVisible()
  await expect(
    noticeOf(page, world.teachers[1].email).getByRole('button', {
      name: world.texts.emailCorrect.open,
    }),
  ).toBeEnabled()
})

for (const language of ['en', 'ru'] as const) {
  test(`[web-admin-teachers/R8-S19] The notice with three buttons fits a phone (${language})`, async ({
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
    world.state.answer = hold.answer
    await world.sendAgain.click()
    await expect(world.wrong).toBeDisabled()
    await fits()
    hold.release()
    await expect(world.wrong).toBeEnabled()
  })
}

// ---- A row action's message under its teacher (R4-S20, R4-S29) ----

const failedRowRequest = problemAnswer(500, 'INTERNAL_ERROR')
const DEACTIVATE = '**/api/admin/teachers/*/deactivate'

function button(area: Page | Locator, name: string) {
  return area.getByRole('button', { name, exact: true })
}

for (const width of [1280, 360]) {
  test(`[web-admin-teachers/R4-S20] The pressed button does not move when its message appears at ${width} px`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.slow()
    // given three teachers in one search, every row action request failing
    await page.setViewportSize({ width, height: 800 })
    const token = `move${Date.now()}${Math.random().toString(36).slice(2, 6)}`
    const teachers: Awaited<ReturnType<typeof newTeacher>>[] = []
    for (let index = 0; index < 3; index++) {
      teachers.push(
        await newTeacher(playwright, baseURL, `Move ${token} ${index}`),
      )
    }
    await page.route(RESET_LINK, failedRowRequest)
    await page.route('**/api/admin/teachers/*/reactivate', failedRowRequest)
    await page.route(DEACTIVATE, failedRowRequest)
    await loginAsAdminInUi(page)

    const rowOf = (index: number) =>
      page
        .locator('tbody')
        .getByRole('row')
        .filter({ hasText: teachers[index].email })
    const messageOf = (index: number) =>
      rowOf(index).locator('xpath=following-sibling::tr[1]').getByRole('alert')
    const { actions } = en.adminTeachers

    const run = async (
      action: 'inviteLink' | 'reactivate' | 'deactivate',
      older: boolean,
    ) => {
      const site = `${action}${older ? ' with an older message' : ''}`
      await page.goto(`/admin?q=${token}`)
      await expect(rowOf(2)).toBeVisible()
      if (older) {
        await button(rowOf(0), actions.inviteLink).click()
        await expect(messageOf(0)).toHaveText(en.errors.INTERNAL_ERROR)
      }
      const pressed = button(rowOf(1), actions[action])
      const before = await boxInMiddle(pressed)
      const olderBefore = older ? await stableBox(messageOf(0)) : undefined

      // when the admin presses it and the failure arrives
      await pressed.click()
      if (action === 'deactivate') {
        const dialog = page.getByRole('dialog')
        await button(dialog, en.adminTeachers.deactivate.confirm).click()
        await expect(dialog).toBeHidden()
      }

      // then the message is below the second row and nothing above it has moved
      await expect(messageOf(1)).toHaveText(en.errors.INTERNAL_ERROR)
      await expect(pressed).toBeEnabled()
      await expectNotMoved(pressed, before, site)
      expect(
        (await stableBox(messageOf(1))).y,
        `${site}: message below the button`,
      ).toBeGreaterThanOrEqual(before.y + before.height)
      if (olderBefore) {
        await expectNotMoved(messageOf(0), olderBefore, `${site}: older`)
      }
      await expect(page.getByRole('main').getByRole('alert')).toHaveCount(
        older ? 2 : 1,
      )
    }

    for (const older of [false, true]) {
      await run('inviteLink', older)
      await run('deactivate', older)
    }
    const api = await playwright.request.newContext({ baseURL })
    await loginAsAdmin(api)
    const deactivated = await api.post(
      `/api/admin/teachers/${teachers[1].id}/deactivate`,
      { headers: await csrfHeaders(api) },
    )
    expect(deactivated.status()).toBe(204)
    await api.dispose()
    for (const older of [false, true]) {
      await run('reactivate', older)
    }
  })
}

for (const language of ['en', 'ru'] as const) {
  test(`[web-admin-teachers/R4-S29] A row message fits a phone (${language})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the 360 px screen, two of the teachers with a long name
    await page.setViewportSize({ width: 360, height: 800 })
    const texts: Texts = language === 'ru' ? (ru as Texts) : en
    const token = `fit${Date.now()}${Math.random().toString(36).slice(2, 6)}`
    const longName = 'Мария Александровна Иванова-Ковалёва-Смирнова'
    const deactivated = await newTeacher(playwright, baseURL, `A ${token}`)
    const unshown = await newTeacher(
      playwright,
      baseURL,
      `B ${longName} ${token}`,
    )
    const boxed = await newTeacher(
      playwright,
      baseURL,
      `C ${longName} ${token}`,
    )
    let boxedRequests = 0
    await page.route(RESET_LINK, async (route) => {
      const id = /users\/([^/]+)\/reset-link/.exec(route.request().url())![1]
      if (id === deactivated.id) {
        await problemAnswer(409, 'TARGET_ACCOUNT_DEACTIVATED')(route)
      } else if (id === unshown.id) {
        await route.fulfill({ status: 201, body: 'not json' })
      } else if (boxedRequests++ === 0) {
        await route.fulfill({
          status: 201,
          json: { link: 'https://teachdash.example/set-password#token=abc' },
        })
      } else {
        await failedRowRequest(route)
      }
    })
    await loginAsAdminInUi(page)
    if (language === 'ru') await chooseLanguage(page, 'ru')
    await page.goto(`/admin?q=${token}`)
    const rowOf = (teacher: { email: string }) =>
      page.locator('tbody').getByRole('row').filter({ hasText: teacher.email })
    const followOf = (teacher: { email: string }) =>
      rowOf(teacher).locator('xpath=following-sibling::tr[1]')
    const press = (teacher: { email: string }) =>
      button(rowOf(teacher), texts.adminTeachers.actions.inviteLink).click()

    // when a link box gets a message above it, and two other rows get theirs
    await press(boxed)
    await expect(followOf(boxed).locator('input[readonly]')).toBeVisible()
    await press(boxed)
    await expect(followOf(boxed).getByRole('alert')).toHaveText(
      texts.errors.INTERNAL_ERROR,
    )
    await press(deactivated)
    await expect(followOf(deactivated).getByRole('alert')).toHaveText(
      texts.errors.TARGET_ACCOUNT_DEACTIVATED,
    )
    await press(unshown)
    await expect(followOf(unshown).getByRole('alert')).toHaveText(
      texts.adminTeachers.linkNotShown
        .replace('{{name}}', `B ${longName} ${token}`)
        .replace('{{action}}', texts.adminTeachers.actions.inviteLink),
    )
    await expect(followOf(boxed).locator('input[readonly]')).toBeVisible()
    await settle(page)

    // then they wrap inside the screen and touch nothing
    await expectRowMessagesFit(page, 3)
  })
}
