import {
  devices,
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  chooseLanguage,
  createTeacher,
  csrfHeaders,
  loginAsAdmin,
  loginAsAdminInUi,
} from './accounts'
import { holdRequest } from './hold'
import { stableBox } from './layout'

const TEACHERS = '**/api/admin/teachers'
// The list refresh is a GET with a query; the create is a POST on the bare path.
const TEACHERS_LIST = '**/api/admin/teachers?*'
const DEACTIVATE = '**/api/admin/teachers/*/deactivate'

async function openAdminWithTeacher(page: Page, name = 'Anna Petrova') {
  const teacher = await createTeacher(page.request, name)
  await page.goto(`/admin?q=${encodeURIComponent(teacher.email)}`)
  const row = page
    .locator('tbody')
    .getByRole('row')
    .filter({ hasText: teacher.email })
  await expect(row).toBeVisible()
  return row
}

function button(area: Page | Locator, name: string) {
  return area.getByRole('button', { name, exact: true })
}

async function fillCreate(dialog: Locator) {
  await dialog.getByLabel(en.adminTeachers.create.name).fill('Irina Petrova')
  await dialog
    .getByLabel(en.adminTeachers.create.email)
    .fill('irina@example.com')
  await dialog
    .getByLabel(en.adminTeachers.create.nativeLanguage)
    .selectOption('de')
}

test('[web-client/R32-S1] Admin modals are named, fit, and focus the first field or safe action', async ({
  page,
}, testInfo) => {
  const narrow = testInfo.project.name.startsWith('phone')
  if (narrow) await page.setViewportSize({ width: 360, height: 800 })
  const name = 'Мария Александровна Иванова-Ковалёва-Смирнова'
  const row = await openAdminWithTeacher(page, name)
  const t = narrow ? ru : en
  if (narrow) await chooseLanguage(page, 'ru')
  const add = button(page, t.adminTeachers.add)
  const create = page.getByRole('dialog', {
    name: t.adminTeachers.create.title,
  })
  await add.click()
  await expect(create.and(page.locator('dialog:modal'))).toBeVisible()
  await expect(create.getByLabel(t.adminTeachers.create.name)).toBeFocused()
  await button(create, t.ui.closeDialog).click()
  await expect(create).toBeHidden()

  const title = t.adminTeachers.deactivate.title.replace('{{name}}', name)
  const dialog = page.getByRole('dialog', { name: title, exact: true })
  await button(row, t.adminTeachers.actions.deactivate).click()
  await expect(dialog.and(page.locator('dialog:modal'))).toBeVisible()
  const keepActiveLabel = narrow ? 'Оставить активной' : 'Keep active'
  const confirmLabel = narrow ? 'Деактивировать' : 'Deactivate'
  const cancel = button(dialog, keepActiveLabel)
  const confirm = button(dialog, confirmLabel)
  const close = button(dialog, t.ui.closeDialog)
  const heading = dialog.getByRole('heading', { name: title })
  await expect(cancel).toBeFocused()
  expect(await dialog.getByRole('button').allTextContents()).toEqual([
    '',
    keepActiveLabel,
    confirmLabel,
  ])

  const titleBox = await stableBox(heading)
  const closeBox = await stableBox(close)
  const cancelBox = await stableBox(cancel)
  const confirmBox = await stableBox(confirm)
  const modalBox = await stableBox(dialog)
  const viewport = page.viewportSize()!
  expect(modalBox.x).toBeGreaterThan(0)
  expect(modalBox.x + modalBox.width).toBeLessThan(viewport.width)
  expect(titleBox.x + titleBox.width).toBeLessThan(closeBox.x)
  expect(closeBox.width).toBe(closeBox.height)
  expect(closeBox.width).toBeGreaterThanOrEqual(narrow ? 44 : 40)
  expect(closeBox.x + closeBox.width).toBeLessThan(modalBox.x + modalBox.width)
  if (narrow) {
    expect(titleBox.height).toBeGreaterThan(closeBox.height)
    expect(confirmBox.y).toBeGreaterThanOrEqual(cancelBox.y + cancelBox.height)
    expect(confirmBox.x).toBe(cancelBox.x)
    expect(confirmBox.width).toBe(cancelBox.width)
  } else {
    expect(confirmBox.y).toBe(cancelBox.y)
    expect(confirmBox.x).toBeGreaterThanOrEqual(cancelBox.x + cancelBox.width)
  }
})

test('[web-client/R32-S2] Header Close, footer dismissal and Escape restore the actual opener in both languages', async ({
  page,
}) => {
  const row = await openAdminWithTeacher(page)
  const mutations: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (request.method() === 'POST' && path.startsWith('/api/admin/teachers')) {
      mutations.push(path)
    }
  })
  for (const t of [en, ru]) {
    if (t === ru) await chooseLanguage(page, 'ru')
    for (const [opener, cancel] of [
      [button(page, t.adminTeachers.add), t.adminTeachers.create.cancel],
      [
        button(row, t.adminTeachers.actions.deactivate),
        t.adminTeachers.deactivate.cancel,
      ],
    ] as const) {
      const dialog = page.getByRole('dialog')
      for (const dismiss of ['header', 'footer', 'escape'] as const) {
        await opener.click()
        await expect(dialog).toBeVisible()
        if (dismiss === 'escape') {
          await expect(closeTooltip(dialog, t.ui.closeDialog)).toBeHidden()
          await page.keyboard.press('Escape')
        } else {
          const label = dismiss === 'header' ? t.ui.closeDialog : cancel
          await button(dialog, label).click()
        }
        await expect(dialog).toBeHidden()
        await expect(opener).toBeFocused()
      }
    }
  }
  expect(mutations).toEqual([])
})

test('[web-client/R32-S3] A running create or deactivate request prevents or recovers from native dismissal', async ({
  page,
}) => {
  const row = await openAdminWithTeacher(page)
  for (const action of ['create', 'deactivate'] as const) {
    const dialog = page.getByRole('dialog')
    const create = action === 'create'
    const hold = await holdRequest(page, create ? TEACHERS : DEACTIVATE, 'POST')
    if (create) {
      await button(page, en.adminTeachers.add).click()
      await fillCreate(dialog)
    } else {
      await button(row, en.adminTeachers.actions.deactivate).click()
    }
    const copy = en.adminTeachers
    const submit = create ? copy.create.submit : copy.deactivate.confirm
    const busy = create ? copy.create.submitting : copy.deactivate.confirming
    const cancel = create ? copy.create.cancel : copy.deactivate.cancel
    await button(dialog, submit).click()
    await expect(button(dialog, busy)).toHaveAttribute('aria-busy', 'true')
    for (const label of [en.ui.closeDialog, cancel]) {
      const dismiss = button(dialog, label)
      await expect(dismiss).toBeDisabled()
      await dismiss.evaluate((element) =>
        (element as HTMLButtonElement).click(),
      )
    }
    await expect(closeTooltip(dialog)).toBeHidden()

    // the create fields are disabled; focus is on no control outside the dialog
    const fields = [
      dialog.getByLabel(en.adminTeachers.create.name),
      dialog.getByLabel(en.adminTeachers.create.email),
      dialog.getByLabel(en.adminTeachers.create.timeZone, { exact: true }),
      dialog.getByLabel(en.adminTeachers.create.nativeLanguage),
    ]
    const focusInside = () =>
      dialog.evaluate(
        (element) =>
          document.activeElement === document.body ||
          element.contains(document.activeElement),
      )
    if (create) {
      for (const field of fields) await expect(field).toBeDisabled()
      expect(await focusInside()).toBe(true)
    }
    await dialog.evaluate((element) => {
      for (const type of ['cancel', 'close']) {
        element.addEventListener(type, () => {
          element.dataset.events = `${element.dataset.events ?? ''} ${type}`
        })
      }
    })
    await dialog.focus()
    await expect(dialog).toBeFocused()
    for (let press = 0; press < 3; press += 1) {
      await page.keyboard.press('Escape')
    }
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    expect(
      await page.evaluate(() => document.activeElement === document.body),
    ).toBe(true)
    for (let press = 0; press < 3; press += 1) {
      await page.keyboard.press('Escape')
    }
    await expect(dialog.and(page.locator('dialog:modal'))).toBeVisible()
    // the events are queued tasks: let two frames pass before reading them
    await page.evaluate(async () => {
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
    })
    await expect(dialog).not.toHaveAttribute('data-events')

    await dialog.evaluate((element) => (element as HTMLDialogElement).close())
    await expect(dialog.and(page.locator('dialog:modal'))).toBeVisible()
    if (create) {
      for (const field of fields) await expect(field).toBeDisabled()
      expect(await focusInside()).toBe(true)
    }
    await expect(button(dialog, busy)).toBeDisabled()
    hold.release()
    await hold.stop()
    if (create) {
      await expect(button(dialog, cancel)).toBeEnabled()
      await expect(dialog.getByRole('alert')).toBeVisible()
      await expect(button(dialog, submit)).toBeFocused()
      // one Escape closes the idle dialog again
      await page.keyboard.press('Escape')
    }
    await expect(dialog).toBeHidden()
  }
})

test('[web-client/R32-S4] Reactivate receives replacement focus unless the admin moved it', async ({
  page,
}) => {
  for (const moveFocus of [false, true]) {
    const row = await openAdminWithTeacher(page)
    const opener = button(row, en.adminTeachers.actions.deactivate)
    const add = button(page, en.adminTeachers.add)
    await opener.click()
    let releaseRefresh = () => {}
    const refresh = new Promise<void>((resolve) => {
      releaseRefresh = resolve
    })
    const holdRefresh = async (route: Route) => {
      await refresh
      await route.continue()
    }
    await page.route(TEACHERS_LIST, holdRefresh)
    try {
      const dialog = page.getByRole('dialog')
      await button(dialog, en.adminTeachers.deactivate.confirm).click()
      await expect(dialog).toBeHidden()
      await expect(opener).toBeFocused()
      if (moveFocus) await add.focus()
    } finally {
      releaseRefresh()
    }
    const reactivate = button(row, en.adminTeachers.actions.reactivate)
    await expect(reactivate).toBeVisible()
    await expect(moveFocus ? add : reactivate).toBeFocused()
    await page.unroute(TEACHERS_LIST, holdRefresh)
  }
})

test('[web-admin-teachers/R4-S12] A reactivation answered 204 and pressed with the keyboard focuses Password reset link', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a deactivated teacher who has set a password
  const api = await playwright.request.newContext({ baseURL })
  const teacher = await createTeacher(api, 'Keyboard Reactivated')
  const token = new URLSearchParams(
    new URL(teacher.setPasswordLink).hash.slice(1),
  ).get('token')
  const anonymous = await playwright.request.newContext({ baseURL })
  const set = await anonymous.post('/api/password-links', {
    headers: await csrfHeaders(anonymous),
    data: { token, password: 'teacher-pass-1' },
  })
  expect(set.status()).toBe(200)
  await anonymous.dispose()
  await loginAsAdmin(api)
  const found = await api.get(
    `/api/admin/teachers?page=0&size=20&q=${encodeURIComponent(teacher.email)}`,
  )
  const { items } = (await found.json()) as { items: { id: string | number }[] }
  const deactivated = await api.post(
    `/api/admin/teachers/${items[0].id}/deactivate`,
    { headers: await csrfHeaders(api) },
  )
  expect(deactivated.status()).toBe(204)
  await api.dispose()
  await loginAsAdminInUi(page)
  await page.goto(`/admin?q=${encodeURIComponent(teacher.email)}`)
  const row = page
    .locator('tbody')
    .getByRole('row')
    .filter({ hasText: teacher.email })
  const reactivate = button(row, en.adminTeachers.actions.reactivate)
  await expect(reactivate).toBeVisible()

  // when Enter is pressed on "Reactivate" and the backend answers 204
  await reactivate.focus()
  await page.keyboard.press('Enter')

  // then the row swaps its button and focus is on "Password reset link"
  const resetLink = button(row, en.adminTeachers.actions.resetLink)
  await expect(resetLink).toBeVisible()
  await expect(reactivate).toHaveCount(0)
  await expect(resetLink).toBeFocused()
})

test('[web-admin-teachers/R4-S17] Back from a held deactivation focuses Add teacher', async ({
  page,
}) => {
  // given 21 teachers: page 1 holds fillers, page 2 holds her (the real one, found by email)
  const teacher = await createTeacher(page.request, 'Held Back Teacher')
  await page.route(TEACHERS_LIST, async (route) => {
    const url = new URL(route.request().url())
    if (url.searchParams.get('page') === '0') {
      const items = Array.from({ length: 20 }, (_, index) => ({
        id: String(900 + index),
        name: `Filler Person ${String(index + 1).padStart(2, '0')}`,
        email: `filler${index + 1}@example.com`,
        role: 'TEACHER',
        timeZone: 'UTC',
        active: true,
        hasPassword: true,
      }))
      return route.fulfill({ json: { items, total: 21 } })
    }
    const real = new URL(url)
    real.searchParams.set('page', '0')
    real.searchParams.set('q', teacher.email)
    const response = await route.fetch({ url: real.toString() })
    const body = (await response.json()) as { items: unknown[] }
    return route.fulfill({ json: { items: body.items, total: 21 } })
  })
  await page.goto('/admin')
  await expect(page.getByText('Filler Person 01')).toBeVisible()
  await page
    .getByRole('button', { name: en.adminTeachers.pager.next })
    .first()
    .click()
  await expect(page).toHaveURL(/\?page=2$/)
  const row = page
    .locator('tbody')
    .getByRole('row')
    .filter({ hasText: teacher.email })
  await expect(row).toBeVisible()

  // and her deactivation is confirmed and held
  let release = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const held = async (route: Route) => {
    await gate
    await route.fallback()
  }
  await page.route(DEACTIVATE, held)
  try {
    await button(row, en.adminTeachers.actions.deactivate).click()
    const dialog = page.getByRole('dialog')
    await button(dialog, en.adminTeachers.deactivate.confirm).click()
    await expect(
      button(dialog, en.adminTeachers.deactivate.confirming),
    ).toBeDisabled()

    // and the admin goes Back to the view without her row
    await page.goBack()
    await expect(page.getByText('Filler Person 01')).toBeVisible()
    await expect(row).toHaveCount(0)

    // when the request succeeds
    const answered = page.waitForResponse(
      (r) => r.url().includes('/deactivate') && r.status() === 204,
    )
    release()
    await answered

    // then the dialog is closed and focus is on "Add teacher"
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(button(page, en.adminTeachers.add)).toBeFocused()
  } finally {
    release()
    await page.unroute(DEACTIVATE, held)
  }
})

test('[web-client/R32-S5] A failed create retains values and keyboard focus in the modal', async ({
  page,
}) => {
  await loginAsAdminInUi(page)
  const hold = await holdRequest(page, TEACHERS, 'POST')
  await button(page, en.adminTeachers.add).click()
  const dialog = page.getByRole('dialog')
  await fillCreate(dialog)
  const timeZone = dialog.getByLabel(en.adminTeachers.create.timeZone)
  const zone = await timeZone.inputValue()
  const submit = button(dialog, en.adminTeachers.create.submit)
  await submit.press('Enter')
  await expect(
    button(dialog, en.adminTeachers.create.submitting),
  ).toBeDisabled()
  hold.release()
  await hold.stop()
  await expect(dialog.and(page.locator('dialog:modal'))).toBeVisible()
  await expect(dialog.getByRole('alert')).toHaveText(en.errors.INTERNAL_ERROR)
  await expect(dialog.getByLabel(en.adminTeachers.create.name)).toHaveValue(
    'Irina Petrova',
  )
  await expect(dialog.getByLabel(en.adminTeachers.create.email)).toHaveValue(
    'irina@example.com',
  )
  await expect(timeZone).toHaveValue(zone)
  await expect(
    dialog.getByLabel(en.adminTeachers.create.nativeLanguage),
  ).toHaveValue('de')
  await expect(submit).toBeEnabled()
  await expect(submit).toBeFocused()
  await dialog.getByLabel(en.adminTeachers.create.name).focus()
  await page.keyboard.press('Tab')
  await expect(dialog.getByLabel(en.adminTeachers.create.email)).toBeFocused()
})

test('[web-client/R32-S6] Failed deactivation closes the modal, announces the error and restores focus', async ({
  page,
}) => {
  const row = await openAdminWithTeacher(page)
  const opener = button(row, en.adminTeachers.actions.deactivate)
  const hold = await holdRequest(page, DEACTIVATE, 'POST')
  await opener.click()
  const dialog = page.getByRole('dialog')
  await button(dialog, en.adminTeachers.deactivate.confirm).click()
  await expect(
    button(dialog, en.adminTeachers.deactivate.confirming),
  ).toBeDisabled()
  hold.release()
  await hold.stop()
  await expect(dialog).toBeHidden()
  await expect(
    row.locator('xpath=following-sibling::tr[1]').getByRole('alert'),
  ).toHaveText(en.errors.INTERNAL_ERROR)
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(1)
  await expect(opener).toBeFocused()
})

function closeTooltip(dialog: Locator, label = en.ui.closeDialog) {
  return button(dialog, label).locator('xpath=following-sibling::*[1]')
}

async function verifyTooltipEscape(page: Page) {
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      if (event.effectiveDirective.startsWith('style-src')) {
        const root = document.documentElement
        root.dataset.styleViolations = String(
          Number(root.dataset.styleViolations ?? '0') + 1,
        )
      }
    })
  })
  const row = await openAdminWithTeacher(page)
  const mutations: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (request.method() === 'POST' && path.startsWith('/api/admin/teachers')) {
      mutations.push(path)
    }
  })
  expect(await page.evaluate(() => matchMedia('(hover: hover)').matches)).toBe(
    true,
  )
  const dialog = page.getByRole('dialog')
  for (const [opener, initial] of [
    [
      button(page, en.adminTeachers.add),
      dialog.getByLabel(en.adminTeachers.create.name),
    ],
    [
      button(row, en.adminTeachers.actions.deactivate),
      button(dialog, en.adminTeachers.deactivate.cancel),
    ],
  ] as const) {
    for (const reveal of ['keyboard', 'hover'] as const) {
      await page.mouse.move(0, 0)
      await opener.click()
      await expect(initial).toBeFocused()
      const trigger = button(dialog, en.ui.closeDialog)
      const tip = closeTooltip(dialog)
      // WebKit can report native-select style diagnostics as the form mounts.
      // Count them before the overlay is revealed to isolate overlay positioning.
      const baseline = await page.evaluate(async () => {
        await new Promise(requestAnimationFrame)
        await new Promise(requestAnimationFrame)
        return Number(document.documentElement.dataset.styleViolations ?? '0')
      })
      if (reveal === 'keyboard') {
        await page.keyboard.press('Shift+Tab')
        await trigger.focus()
      } else {
        await trigger.hover()
      }
      await expect(tip).toBeVisible()
      const anchor = await stableBox(trigger)
      const overlay = await stableBox(tip)
      const viewport = page.viewportSize()!
      expect(overlay.x).toBeGreaterThanOrEqual(8)
      expect(overlay.y).toBeGreaterThanOrEqual(8)
      expect(overlay.x + overlay.width).toBeLessThanOrEqual(viewport.width - 8)
      expect(overlay.y + overlay.height).toBeLessThanOrEqual(anchor.y - 4)
      expect(
        await page.evaluate(() =>
          Number(document.documentElement.dataset.styleViolations ?? '0'),
        ),
      ).toBe(baseline)

      await page.keyboard.press('Escape')
      await expect(tip).toBeHidden()
      await expect(dialog).toBeVisible()
      await expect(reveal === 'keyboard' ? trigger : initial).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(dialog).toBeHidden()
      await expect(opener).toBeFocused()
    }
  }
  expect(mutations).toEqual([])
}

test('[web-client/R32-S7] Tooltip takes Escape priority in both native dialogs under the app CSP', async ({
  page,
  playwright,
  baseURL,
  browserName,
  hasTouch,
}) => {
  test.skip(
    hasTouch || browserName !== 'chromium',
    'Run in desktop Chromium and a scoped desktop WebKit context',
  )
  test.setTimeout(60_000)
  await verifyTooltipEscape(page)
  const safari = await playwright.webkit.launch()
  try {
    const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } =
      devices['Desktop Safari']
    const context = await safari.newContext({
      viewport,
      userAgent,
      deviceScaleFactor,
      isMobile,
      hasTouch,
      baseURL,
      locale: 'en-US',
    })
    await verifyTooltipEscape(await context.newPage())
  } finally {
    await safari.close()
  }
})

test('[web-client/R34-S4] A scrollable admin modal repositions or conceals its tooltip as its anchor moves', async ({
  page,
  hasTouch,
}) => {
  test.skip(hasTouch, 'The primary input must support hover')
  await page.setViewportSize({ width: 900, height: 400 })
  await loginAsAdminInUi(page)
  await button(page, en.adminTeachers.add).click()
  const dialog = page.getByRole('dialog')
  const close = button(dialog, en.ui.closeDialog)
  const tip = closeTooltip(dialog)
  await page.keyboard.press('Shift+Tab')
  await expect(close).toBeFocused()
  await expect(tip).toBeVisible()
  const initial = await stableBox(close)
  const modal = await stableBox(dialog)
  const tipHeight = (await stableBox(tip)).height
  const form = dialog.locator('form')
  const scrollToHeader = Math.floor(initial.y - modal.y - 1)
  await dialog.evaluate((element, offset) => {
    element.scrollTop = offset
  }, scrollToHeader)
  await expect
    .poll(async () => (await close.boundingBox())!.y)
    .toBeLessThan(initial.y)
  const scrolledClose = await stableBox(close)
  const content = await stableBox(form)
  const below = scrolledClose.y + scrolledClose.height + 4
  expect(scrolledClose.y - tipHeight - 4).toBeLessThan(8)
  expect(below + tipHeight).toBeGreaterThan(content.y)
  await expect(tip).toBeVisible()
  await expect(tip).toHaveAttribute('data-side', /^(left|right)$/)
  const side = await stableBox(tip)
  expect(side.y + side.height).toBeLessThanOrEqual(content.y)
  await expect(close).toBeFocused()

  await dialog.evaluate((element) => {
    element.scrollTop = element.scrollHeight
  })
  await expect
    .poll(async () => (await close.boundingBox())!.y)
    .toBeLessThan(initial.y)
  const anchor = await stableBox(close)
  if (anchor.y + anchor.height <= modal.y) {
    await expect(tip).toBeHidden()
  } else {
    const label = await stableBox(tip)
    expect(
      label.y + label.height <= anchor.y - 4 ||
        label.y >= anchor.y + anchor.height + 4 ||
        label.x + label.width <= anchor.x - 4 ||
        label.x >= anchor.x + anchor.width + 4,
    ).toBe(true)
  }
  await expect(close).toBeFocused()
})
