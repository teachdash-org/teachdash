import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  chooseLanguage,
  createTeacherAndLoginInUi,
  createTeacherWithJoinLink,
  goToProfile,
  loginAsAdminInUi,
  pageOf,
} from './accounts'
import { settle } from './layout'

const email = () =>
  `zone-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`

// Records the writing requests and the submits of the page from now on.
async function watchSubmits(page: Page) {
  const sent: string[] = []
  page.on('request', (request) => {
    if (['POST', 'PATCH'].includes(request.method())) {
      sent.push(`${request.method()} ${request.url()}`)
    }
  })
  await page.evaluate(() => {
    document.addEventListener(
      'submit',
      () => {
        ;(window as unknown as { submitted: boolean }).submitted = true
      },
      true,
    )
  })
  return async () => {
    expect(
      await page.evaluate(
        () => (window as unknown as { submitted?: boolean }).submitted ?? false,
      ),
    ).toBe(false)
    expect(sent).toEqual([])
  }
}

// Types "tokyo" in the search of a filled form and presses Enter there: it picks the only
// match. The browser submits a form on Enter in an input by itself, so this is checked in a
// real one.
async function enterInSearchSendsNothing(
  page: Page,
  form: Page | Locator,
  filled: Locator,
) {
  const expectNothingSent = await watchSubmits(page)
  const search = form.getByLabel(en.timeZone.search)
  const select = form.getByLabel(en.profile.timeZone)
  const value = await filled.inputValue()
  await search.fill('tokyo')

  await search.press('Enter')

  await expect(select).toHaveValue('Asia/Tokyo')
  await expect(search).toHaveValue('tokyo')
  await expect(filled).toHaveValue(value)
  await expectNothingSent()
}

test('[web-client/R2-S11] Enter in the search of the Add teacher dialog does not submit', async ({
  page,
}) => {
  await loginAsAdminInUi(page)
  await page.getByRole('button', { name: en.adminTeachers.add }).click()
  const dialog = page.getByRole('dialog')
  const fields = en.adminTeachers.create
  await dialog.getByLabel(fields.name).fill('Zoe Young')
  await dialog.getByLabel(fields.email).fill(email())
  await dialog.getByLabel(fields.nativeLanguage).selectOption('en')

  await enterInSearchSendsNothing(page, dialog, dialog.getByLabel(fields.name))
  await expect(dialog).toBeVisible()
})

test('[web-client/R2-S11] Enter in the search of the Add student dialog does not submit', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await page.goto('/teacher/students')
  await page.getByRole('button', { name: en.students.add }).click()
  const dialog = page.getByRole('dialog')
  const fields = en.students.create
  await dialog.getByLabel(fields.name).fill('Zoe Young')
  await dialog.getByLabel(fields.email).fill(email())
  await dialog.getByLabel(fields.nativeLanguage).selectOption('en')

  await enterInSearchSendsNothing(page, dialog, dialog.getByLabel(fields.name))
  await expect(dialog).toBeVisible()
})

test('[web-client/R2-S11] Enter in the search of the Add several students dialog does not submit', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await page.goto('/teacher/students')
  await page.getByRole('button', { name: en.students.bulk.open }).click()
  const dialog = page.getByRole('dialog')
  const lines = dialog.getByLabel(en.students.bulk.lines)
  await lines.fill(`Zoe Young, ${email()}`)
  await dialog.getByLabel(en.students.create.nativeLanguage).selectOption('en')

  await enterInSearchSendsNothing(page, dialog, lines)
  await expect(dialog).toBeVisible()
})

test('[web-client/R2-S11] Enter in the search of the join page does not submit', async ({
  page,
  playwright,
  baseURL,
}) => {
  const teacher = await createTeacherWithJoinLink(playwright, baseURL)
  await page.goto(teacher.joinLinkPath)
  await page.getByLabel(en.join.name).fill('Anna Student')
  await page.getByLabel(en.join.email).fill(email())
  await page.getByLabel(en.join.nativeLanguage).selectOption('en')
  await page
    .getByLabel(en.join.password, { exact: true })
    .fill('student-pass-1')
  await page.getByLabel(en.join.confirm, { exact: true }).fill('student-pass-1')

  await enterInSearchSendsNothing(page, page, page.getByLabel(en.join.name))
  await expect(page).toHaveURL(/\/join#token=/)
})

test('[web-client/R2-S11] Enter in the search of the profile does not submit', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await goToProfile(page)
  await page.getByLabel(en.profile.name).fill('Anna S.')

  await enterInSearchSendsNothing(page, page, page.getByLabel(en.profile.name))
  await expect(page.getByText(en.profile.saved)).toHaveCount(0)
})

test('[web-client/R2-S20] A held Enter with several matches does not submit the join form', async ({
  page,
  playwright,
  baseURL,
}) => {
  const teacher = await createTeacherWithJoinLink(playwright, baseURL)
  await page.goto(teacher.joinLinkPath)
  await page.getByLabel(en.join.name).fill('Anna Student')
  await page.getByLabel(en.join.email).fill(email())
  await page.getByLabel(en.join.nativeLanguage).selectOption('en')
  await page
    .getByLabel(en.join.password, { exact: true })
    .fill('student-pass-1')
  await page.getByLabel(en.join.confirm, { exact: true }).fill('student-pass-1')
  const expectNothingSent = await watchSubmits(page)
  const search = page.getByLabel(en.timeZone.search)
  const select = page.getByLabel(en.join.timeZone)
  const chosen = await select.inputValue()
  await search.fill('CET')

  // The second `down` of a key that is down is a repeat.
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')

  await expect(search).toBeFocused()
  await expectNothingSent()

  await page.keyboard.up('Enter')

  await expect(select).toBeFocused()
  await expect(select).toHaveValue(chosen)
  await expectNothingSent()
})

test('[web-client/R2-S12] The zone found by search is stored by its IANA id', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await goToProfile(page)
  await page.getByLabel(en.timeZone.search).fill('tokyo')
  await page.getByLabel(en.profile.timeZone).selectOption('Asia/Tokyo')
  const saved = page.waitForRequest(
    (request) =>
      request.method() === 'PATCH' && request.url().endsWith('/api/me'),
  )
  await page.getByRole('button', { name: en.profile.save }).click()
  expect((await saved).postDataJSON().timeZone).toBe('Asia/Tokyo')
  await expect(page.getByText(en.profile.saved)).toBeVisible()

  await page.reload()

  await expect(page.getByLabel(en.profile.timeZone)).toHaveValue('Asia/Tokyo')
})

const rowZones = ['Europe/Moscow', 'America/Argentina/ComodRivadavia']

const rowPeople = rowZones.map((timeZone, index) => ({
  id: `p${index}`,
  name: `Person ${index}`,
  email: `person${index}@example.com`,
  role: 'TEACHER',
  timeZone,
  active: true,
  hasPassword: true,
  nativeLanguage: 'en',
}))

// The computed colour and font size of an element that uses the two tokens.
function mutedSmall(page: Page) {
  return page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.color = 'var(--color-text-muted)'
    probe.style.fontSize = 'var(--text-small)'
    document.body.append(probe)
    const { color, fontSize } = getComputedStyle(probe)
    probe.remove()
    return { color, fontSize }
  })
}

// Every time zone cell of the table (the third one) at 360: two lines, both inside the
// screen, wrapped and not cut.
async function zoneCellsWrap(page: Page, table: Locator) {
  await expect(table.getByRole('row')).toHaveCount(rowZones.length + 1)
  await settle(page)
  const muted = await mutedSmall(page)
  for (const [index, zone] of rowZones.entries()) {
    const cell = table.locator('tbody tr').nth(index).getByRole('cell').nth(2)
    const [name, id] = [cell.locator('div').nth(0), cell.locator('div').nth(1)]
    await expect(name).toContainText('(UTC')
    await expect(id).toHaveText(zone)
    await expect(id).toHaveCSS('color', muted.color)
    await expect(id).toHaveCSS('font-size', muted.fontSize)
    for (const line of [name, id]) {
      await expect(line).toBeVisible()
      const cut = await line.evaluate((node) => {
        const box = node.getBoundingClientRect()
        const style = getComputedStyle(node)
        return {
          overflows: node.scrollWidth > node.clientWidth,
          outside: box.left < 0 || box.right > window.innerWidth,
          truncates:
            style.textOverflow !== 'clip' ||
            style.whiteSpace !== 'normal' ||
            style.overflow !== 'visible',
        }
      })
      expect(cut, `${zone}`).toEqual({
        overflows: false,
        outside: false,
        truncates: false,
      })
    }
  }
  // The long name does not fit one line of its half of the row.
  const long = table.locator('tbody tr').nth(1).getByRole('cell').nth(2)
  const lines = await long
    .locator('div')
    .first()
    .evaluate(
      (node) =>
        node.getBoundingClientRect().height /
        parseFloat(getComputedStyle(node).lineHeight),
    )
  expect(Math.round(lines)).toBeGreaterThan(1)
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0)
}

for (const [code, texts] of [
  ['en', en],
  ['ru', ru],
] as const) {
  test(`[web-client/R2-S7] The zone lines of the admin's lists wrap at 360 (${code})`, async ({
    page,
  }) => {
    await page.route('**/api/admin/teachers?*', (route) =>
      route.fulfill({ json: pageOf(rowPeople) }),
    )
    await page.route('**/api/admin/teachers/p0/students', (route) =>
      route.fulfill({ json: rowPeople }),
    )
    await page.setViewportSize({ width: 360, height: 800 })
    await loginAsAdminInUi(page)
    await chooseLanguage(page, code)

    await page.goto('/admin')
    await zoneCellsWrap(page, page.getByRole('table'))

    await page.getByRole('link', { name: rowPeople[0].name }).click()
    await zoneCellsWrap(
      page,
      page.getByRole('table', { name: texts.students.table }),
    )
  })

  test(`[web-client/R2-S7] The zone lines of the Students page wrap at 360 (${code})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
    await page.route('**/api/teacher/students?*', (route) =>
      route.fulfill({ json: pageOf(rowPeople) }),
    )
    await chooseLanguage(page, code)
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/teacher/students')

    await zoneCellsWrap(
      page,
      page.getByRole('table', { name: texts.students.table }),
    )
  })
}
