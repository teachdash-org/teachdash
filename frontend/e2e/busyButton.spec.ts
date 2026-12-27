import {
  expect,
  test,
  type Locator,
  type Page,
  type TestInfo,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  createTeacher,
  createTeacherAndLoginInUi,
  fillLoginForm,
  loginAsAdminInUi,
  tabKey,
} from './accounts'
import { holdRequest } from './hold'
import { settle, stableBox } from './layout'

const STORAGE_KEY = 'teachdash.lang'
const LANGUAGES = [
  ['en', en],
  ['ru', ru],
] as const

async function switchLanguage(page: Page, code: 'en' | 'ru') {
  await page.evaluate(
    ([key, value]) => localStorage.setItem(key, value),
    [STORAGE_KEY, code],
  )
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', code)
}

// The 360-pixel phone project is the narrow run; the desktop project keeps its window.
async function narrowOnPhone(page: Page, testInfo: TestInfo) {
  if (testInfo.project.name.startsWith('phone')) {
    await page.setViewportSize({ width: 360, height: 800 })
  }
}

async function sizeOf(button: Locator) {
  const box = await stableBox(button)
  return { width: box.width, height: box.height }
}

async function labelWidth(button: Locator, label: string) {
  await settle(button.page())
  return button.evaluate((element, name) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      if (text.textContent !== name) continue
      const range = document.createRange()
      range.selectNodeContents(text)
      return Array.from(range.getClientRects()).reduce(
        (width, line) => width + line.width,
        0,
      )
    }
    throw new Error(`Button label not found: "${name}"`)
  }, label)
}

async function baselineOf(label: Locator) {
  await settle(label.page())
  return label.evaluate((element) => {
    const probe = document.createElement('span')
    probe.style.display = 'inline-block'
    element.prepend(probe)
    const baseline = probe.getBoundingClientRect().bottom
    probe.remove()
    return baseline
  })
}

async function rowColumnStarts(row: Locator) {
  await settle(row.page())
  return row
    .getByRole('cell')
    .evaluateAll((cells) =>
      cells.slice(1, 3).map((cell) => cell.getBoundingClientRect().x),
    )
}

// Presses the idle button and compares its size with the same button while busy.
async function expectSameWidth(
  page: Page,
  idleName: string,
  busyName: string,
  where: string,
  within: Page | Locator = page,
) {
  const idle = within.getByRole('button', { name: idleName, exact: true })
  const before = await sizeOf(idle)
  const idleWidth = await labelWidth(idle, idleName)
  await idle.click()
  const busy = within.getByRole('button', { name: busyName, exact: true })
  await expect(busy).toBeDisabled()
  await expect(busy).toHaveAttribute('aria-busy', 'true')
  const during = await sizeOf(busy)
  const busyWidth = await labelWidth(busy, busyName)
  // the same width idle and busy, also where the busy label is longer than the idle one
  expect(during.width, `${where}: width`).toBeCloseTo(before.width, 1)
  expect(
    Math.max(idleWidth, busyWidth),
    `${where}: both labels fit inside the button`,
  ).toBeLessThan(during.width)
  expect(during.height, `${where}: height`).toBeCloseTo(before.height, 1)
  expect(
    before.width,
    `${where}: the button is not zero width`,
  ).toBeGreaterThan(0)
}

test('[web-client/R29-S2] The login button never gets narrower while the request runs (en and ru, desktop only)', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'desktop-chromium',
    'on a phone the login button is full width, a different box',
  )
  for (const [code, t] of LANGUAGES) {
    await page.goto('/login')
    await switchLanguage(page, code)
    await fillLoginForm(page, 'nobody@example.com', 'wrong-pass-1', t.login)
    const hold = await holdRequest(page, '**/api/auth/login', 'POST')
    await expectSameWidth(
      page,
      t.login.submit,
      t.login.submitting,
      `login ${code}`,
    )
    hold.release()
    await expect(
      page.getByRole('button', { name: t.login.submit, exact: true }),
    ).toBeEnabled()
    await hold.stop()
  }
})

test('[web-client/R29-S2] The profile Save and Change password buttons never get narrower while the request runs (en and ru; 360 on the phone project)', async ({
  page,
  playwright,
  baseURL,
}, testInfo) => {
  await narrowOnPhone(page, testInfo)
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Busy Profile')
  await page.goto('/profile')
  for (const [code, t] of LANGUAGES) {
    await switchLanguage(page, code)
    await expect(
      page.getByRole('heading', { name: t.profile.title }),
    ).toBeVisible()
    const save = await holdRequest(page, '**/api/me', 'PATCH')
    await expectSameWidth(
      page,
      t.profile.save,
      t.profile.saving,
      `profile Save ${code}`,
    )
    save.release()
    await expect(
      page.getByRole('button', { name: t.profile.save, exact: true }),
    ).toBeEnabled()
    await save.stop()

    await page
      .getByLabel(t.profile.currentPassword, { exact: true })
      .fill('teacher-pass-1')
    await page
      .getByLabel(t.profile.newPassword, { exact: true })
      .fill('teacher-pass-2')
    await page
      .getByLabel(t.profile.repeatPassword, { exact: true })
      .fill('teacher-pass-2')
    const change = await holdRequest(page, '**/api/me/password', 'POST')
    await expectSameWidth(
      page,
      t.profile.changePassword,
      t.profile.changingPassword,
      `profile Change password ${code}`,
    )
    change.release()
    await expect(
      page.getByRole('button', {
        name: t.profile.changePassword,
        exact: true,
      }),
    ).toBeEnabled()
    await change.stop()
  }
})

test('[web-client/R29-S2] Create teacher and a row button never get narrower while the request runs (en and ru; 360 on the phone project)', async ({
  page,
  playwright,
  baseURL,
}, testInfo) => {
  await narrowOnPhone(page, testInfo)
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const name = `Busy Row ${unique}`
  await createTeacherAndLoginInUi(page, playwright, baseURL, name)
  await page.context().clearCookies()
  await loginAsAdminInUi(page)
  await page.goto(`/admin?q=${encodeURIComponent(unique)}`)

  for (const [code, t] of LANGUAGES) {
    await switchLanguage(page, code)
    const row = page.locator('tbody').getByRole('row').filter({ hasText: name })
    await expect(
      row.getByRole('button', { name: t.adminTeachers.actions.resetLink }),
    ).toBeVisible()
    const beforeColumns = await rowColumnStarts(row)
    expect(beforeColumns).toHaveLength(2)
    const wide = testInfo.project.name === 'desktop-chromium'
    const teacherName = row.getByText(name, { exact: true })
    if (wide) {
      const teacherBaseline = await baselineOf(teacherName)
      for (const label of [
        t.adminTeachers.actions.resetLink,
        t.adminTeachers.actions.deactivate,
      ]) {
        const actionBaseline = await baselineOf(
          row.getByText(label, { exact: true }),
        )
        expect(Math.abs(actionBaseline - teacherBaseline)).toBeLessThanOrEqual(
          1,
        )
      }
    }

    // the row button: the longest Russian label is the busy one
    const link = await holdRequest(
      page,
      '**/api/admin/users/*/reset-link',
      'POST',
    )
    await expectSameWidth(
      page,
      t.adminTeachers.actions.resetLink,
      t.adminTeachers.busy.resetLink,
      `row button ${code}`,
      row,
    )
    expect(await rowColumnStarts(row)).toEqual(beforeColumns)
    if (wide) {
      const teacherBaseline = await baselineOf(teacherName)
      const busyBaseline = await baselineOf(
        row.getByText(t.adminTeachers.busy.resetLink, { exact: true }),
      )
      expect(Math.abs(busyBaseline - teacherBaseline)).toBeLessThanOrEqual(1)
    }
    link.release()
    await expect(
      row.getByRole('button', {
        name: t.adminTeachers.actions.resetLink,
        exact: true,
      }),
    ).toBeEnabled()
    await link.stop()

    // the dialog's submit
    await page.getByRole('button', { name: t.adminTeachers.add }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(t.adminTeachers.create.name).fill(`Held ${unique}`)
    await dialog
      .getByLabel(t.adminTeachers.create.email)
      .fill(`held-${code}-${unique}@example.com`)
    await dialog
      .getByLabel(t.adminTeachers.create.nativeLanguage)
      .selectOption('de')
    const create = await holdRequest(page, '**/api/admin/teachers', 'POST')
    await expectSameWidth(
      page,
      t.adminTeachers.create.submit,
      t.adminTeachers.create.submitting,
      `Create teacher ${code}`,
      dialog,
    )
    create.release()
    await expect(
      dialog.getByRole('button', {
        name: t.adminTeachers.create.submit,
        exact: true,
      }),
    ).toBeEnabled()
    await create.stop()
    await dialog
      .getByRole('button', { name: t.adminTeachers.create.cancel })
      .click()
  }
})

// The vertical centres of a row action's icon and of the lines of its visible label.
async function centresOf(button: Locator, label: string) {
  await settle(button.page())
  return button.evaluate((element, name) => {
    const icon = element.querySelector('svg')!.getBoundingClientRect()
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      if (text.textContent !== name) continue
      const range = document.createRange()
      range.selectNodeContents(text)
      const lines = Array.from(range.getClientRects())
      const top = Math.min(...lines.map((line) => line.top))
      const bottom = Math.max(...lines.map((line) => line.bottom))
      return {
        icon: icon.top + icon.height / 2,
        label: (top + bottom) / 2,
      }
    }
    throw new Error(`Button label not found: "${name}"`)
  }, label)
}

async function expectCentred(button: Locator, label: string, where: string) {
  const centres = await centresOf(button, label)
  expect(
    Math.abs(centres.icon - centres.label),
    `${where}: icon centre against label centre`,
  ).toBeLessThanOrEqual(1)
}

// Sets the button to each width of a range through the CSSOM (no style attribute in the
// markup, so the style CSP allows it) and expects the shown label, and the icon if there is
// one, centred at each. Returns the line counts of the shown and the hidden label per width:
// which width wraps depends on the platform's fonts.
async function sweepWidths(button: Locator, where: string) {
  await settle(button.page())
  const counts: { shown: number; hidden: number }[] = []
  for (let width = 120; width <= 320; width += 10) {
    const at = await button.evaluate((element, px) => {
      element.style.width = `${px}px`
      const middle = (box: { top: number; bottom: number }) =>
        (box.top + box.bottom) / 2
      const linesOf = (label: HTMLElement) => {
        const range = document.createRange()
        range.selectNodeContents(label)
        return Array.from(range.getClientRects())
          .filter((rect) => rect.width > 0)
          .sort((a, b) => a.top - b.top)
      }
      // Rects of one line can differ by a fraction of a pixel; lines differ by a line.
      const countLines = (rects: DOMRect[]) =>
        rects.filter(
          (rect, i) => i === 0 || rect.top - rects[i - 1].top > rect.height / 2,
        ).length
      const labels = Array.from(
        element.querySelectorAll<HTMLElement>(':scope > span > span'),
      )
      const shown = labels.find(
        (label) => getComputedStyle(label).visibility === 'visible',
      )!
      const hidden = labels.find((label) => label !== shown)!
      const rects = linesOf(shown)
      const label = middle({
        top: rects[0].top,
        bottom: Math.max(...rects.map((rect) => rect.bottom)),
      })
      const icon = element.querySelector('svg')
      const offsets = {
        label: label - middle(element.getBoundingClientRect()),
        icon: icon ? middle(icon.getBoundingClientRect()) - label : null,
      }
      let hiddenLines: number
      if (hidden.textContent) {
        hiddenLines = countLines(linesOf(hidden))
      } else {
        // Generated text: a Range cannot read it, so count from the height of its own
        // content, not of a box stretched to the cell.
        hidden.style.alignSelf = 'start'
        hiddenLines = Math.round(
          hidden.getBoundingClientRect().height /
            parseFloat(getComputedStyle(hidden).lineHeight),
        )
        hidden.style.removeProperty('align-self')
      }
      return { ...offsets, shown: countLines(rects), hidden: hiddenLines }
    }, width)
    const state = `${where}, ${width}px, ${at.shown} of ${at.hidden} lines`
    expect
      .soft(Math.abs(at.label), `${state}: label centre against button centre`)
      .toBeLessThanOrEqual(2)
    if (at.icon !== null) {
      expect
        .soft(Math.abs(at.icon), `${state}: icon centre against label centre`)
        .toBeLessThanOrEqual(2)
    }
    counts.push({ shown: at.shown, hidden: at.hidden })
  }
  return counts
}

test('[web-client/R29-S8] A row action icon is centred on its label, idle and busy, and on a wrapped label (en and ru)', async ({
  page,
  playwright,
  baseURL,
}) => {
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const name = `Icon Row ${unique}`
  await createTeacherAndLoginInUi(page, playwright, baseURL, name)
  await page.context().clearCookies()
  await loginAsAdminInUi(page)
  await page.goto(`/admin?q=${encodeURIComponent(unique)}`)
  const row = page.locator('tbody').getByRole('row').filter({ hasText: name })

  for (const [code, t] of LANGUAGES) {
    await page.setViewportSize({ width: 1280, height: 800 })
    await switchLanguage(page, code)
    const teacherBaseline = () =>
      baselineOf(row.getByText(name, { exact: true }))
    for (const label of [
      t.adminTeachers.actions.resetLink,
      t.adminTeachers.actions.deactivate,
    ]) {
      const button = row.getByRole('button', { name: label, exact: true })
      await expect(button).toBeVisible()
      await expectCentred(button, label, `${label} (${code})`)
      const baseline = await baselineOf(row.getByText(label, { exact: true }))
      expect(
        Math.abs(baseline - (await teacherBaseline())),
      ).toBeLessThanOrEqual(1)
    }

    const link = await holdRequest(
      page,
      '**/api/admin/users/*/reset-link',
      'POST',
    )
    await row
      .getByRole('button', {
        name: t.adminTeachers.actions.resetLink,
        exact: true,
      })
      .click()
    const busy = row.getByRole('button', {
      name: t.adminTeachers.busy.resetLink,
      exact: true,
    })
    await expect(busy).toBeDisabled()
    await expectCentred(
      busy,
      t.adminTeachers.busy.resetLink,
      `busy reset link (${code})`,
    )
    const busyBaseline = await baselineOf(
      row.getByText(t.adminTeachers.busy.resetLink, { exact: true }),
    )
    expect(
      Math.abs(busyBaseline - (await teacherBaseline())),
    ).toBeLessThanOrEqual(1)
    link.release()
    await link.stop()
  }

  // Which width wraps a label depends on the fonts, so both buttons are stepped over a range.
  await page.setViewportSize({ width: 360, height: 800 })
  const button = row.getByRole('button', {
    name: ru.adminTeachers.actions.resetLink,
    exact: true,
  })
  const idle = await sweepWidths(button, 'idle reset link')
  expect(
    idle.some(({ shown }) => shown > 1),
    'idle reset link: the label wraps at a tested width',
  ).toBe(true)
  expect(
    idle.some(({ shown, hidden }) => shown < hidden),
    'idle reset link: fewer lines than the hidden label at a tested width',
  ).toBe(true)

  const link = await holdRequest(
    page,
    '**/api/admin/users/*/reset-link',
    'POST',
  )
  await button.click()
  const busy = row.getByRole('button', {
    name: ru.adminTeachers.busy.resetLink,
    exact: true,
  })
  await expect(busy).toBeDisabled()
  await sweepWidths(busy, 'busy reset link')
  link.release()
  await link.stop()

  // The dialog's submit: its busy label is the shorter one.
  await page.getByRole('button', { name: ru.adminTeachers.add }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(ru.adminTeachers.create.name).fill(`Held ${unique}`)
  await dialog
    .getByLabel(ru.adminTeachers.create.email)
    .fill(`held-${unique}@example.com`)
  await dialog
    .getByLabel(ru.adminTeachers.create.nativeLanguage)
    .selectOption('de')
  const create = await holdRequest(page, '**/api/admin/teachers', 'POST')
  await dialog
    .getByRole('button', { name: ru.adminTeachers.create.submit, exact: true })
    .click()
  const submit = dialog.getByRole('button', {
    name: ru.adminTeachers.create.submitting,
    exact: true,
  })
  await expect(submit).toBeDisabled()
  const busySubmit = await sweepWidths(submit, 'busy create submit')
  expect(
    busySubmit.some(({ shown, hidden }) => shown < hidden),
    'busy create submit: fewer lines than the hidden label at a tested width',
  ).toBe(true)
  create.release()
  await create.stop()
})

// A faced row button: its box, its face's box, the left edges of the icon and the shown label,
// and the space before the icon's drawing and after the label inside the face.
async function facedGeometry(button: Locator, label: string) {
  await settle(button.page())
  return button.evaluate((element, name) => {
    const face = element.querySelector(':scope > span')!
    const icon = face.querySelector('svg')!.getBoundingClientRect()
    const walker = document.createTreeWalker(face, NodeFilter.SHOW_TEXT)
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      if (text.textContent !== name) continue
      const range = document.createRange()
      range.selectNodeContents(text)
      const shown = range.getBoundingClientRect()
      const box = element.getBoundingClientRect()
      const ring = face.getBoundingClientRect()
      const probe = document.createElement('span')
      probe.style.width = 'var(--button-icon-inset)'
      probe.style.display = 'block'
      document.body.append(probe)
      const inset = probe.getBoundingClientRect().width
      probe.remove()
      return {
        box: [box.x, box.y, box.width, box.height],
        iconLeft: icon.left,
        labelLeft: shown.left,
        before: icon.left - ring.left + inset,
        after: ring.right - shown.right,
        kept: box.right - ring.right,
      }
    }
    throw new Error(`Button label not found in the face: "${name}"`)
  }, label)
}

// The computed colour of a colour token.
function colourOf(page: Page, token: string) {
  return page.evaluate((name) => {
    const probe = document.createElement('span')
    probe.style.color = `var(${name})`
    document.body.append(probe)
    const colour = getComputedStyle(probe).color
    probe.remove()
    return colour
  }, token)
}

const NONE = 'rgba(0, 0, 0, 0)'

test("[web-client/R29-S10] A quiet row button's focus ring and fills hug its shown icon and label (en and ru)", async ({
  page,
  playwright,
  baseURL,
  browserName,
}, testInfo) => {
  await narrowOnPhone(page, testInfo)
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const name = `Face Row ${unique}`
  const admin = await playwright.request.newContext({ baseURL })
  await createTeacher(admin, name)
  await admin.dispose()
  await loginAsAdminInUi(page)
  await page.goto(`/admin?q=${encodeURIComponent(unique)}`)
  const row = page.locator('tbody').getByRole('row').filter({ hasText: name })

  for (const [code, t] of LANGUAGES) {
    await switchLanguage(page, code)
    const idleLabel = t.adminTeachers.actions.inviteLink
    const busyLabel = t.adminTeachers.busy.inviteLink
    const button = row.getByRole('button', { name: idleLabel, exact: true })
    const face = button.locator(':scope > span').first()
    await button.scrollIntoViewIfNeeded()
    await page.mouse.move(0, 0)
    await stableBox(button)
    const idle = await facedGeometry(button, idleLabel)
    const unmoved = (now: typeof idle, state: string) => {
      const pairs = [
        ...now.box.map((value, i) => [value, idle.box[i]]),
        [now.iconLeft, idle.iconLeft],
      ]
      for (const [after, before] of pairs) {
        expect(Math.abs(after - before), `${state} ${code}`).toBeLessThan(0.5)
      }
    }
    expect(
      Math.abs(idle.before - idle.after),
      `space before the icon and after the label (${code})`,
    ).toBeLessThanOrEqual(1)
    expect(idle.kept, 'the kept width is outside the face').toBeGreaterThan(1)

    // keyboard focus: one ring, on the face
    await button.focus()
    await page.keyboard.press(`Shift+${tabKey(browserName)}`)
    await page.keyboard.press(tabKey(browserName))
    await expect(button).toBeFocused()
    await expect(face).toHaveCSS('outline-style', 'solid')
    await expect(face).toHaveCSS('outline-width', '2px')
    await expect(face).toHaveCSS('outline-offset', '2px')
    await expect(face).toHaveCSS(
      'outline-color',
      await colourOf(page, '--color-focus-ring'),
    )
    await expect(button).toHaveCSS('outline-color', NONE)
    await expect(button).toHaveCSS('background-color', NONE)
    await expect(button).toHaveCSS('border-top-width', '0px')
    const focused = await facedGeometry(button, idleLabel)
    unmoved(focused, 'focused')
    expect(Math.abs(focused.labelLeft - idle.labelLeft)).toBeLessThan(0.5)
    await button.evaluate((element) => (element as HTMLElement).blur())

    // hover and pressed: the fill is the face's
    await button.hover()
    if (await page.evaluate(() => matchMedia('(hover: hover)').matches)) {
      await expect(face).toHaveCSS(
        'background-color',
        await colourOf(page, '--color-surface'),
      )
      await expect(button).toHaveCSS('background-color', NONE)
    }
    await page.mouse.down()
    await expect(face).toHaveCSS(
      'background-color',
      await colourOf(page, '--color-neutral-background'),
    )
    await expect(button).toHaveCSS('background-color', NONE)
    // released off the button, so no request starts
    await page.mouse.move(0, 0)
    await page.mouse.up()

    // a press in the kept width starts the request
    const link = await holdRequest(
      page,
      '**/api/admin/users/*/reset-link',
      'POST',
    )
    const box = await stableBox(button)
    await page.mouse.click(box.x + box.width - 3, box.y + box.height / 2)
    const busy = row.getByRole('button', { name: busyLabel, exact: true })
    await expect(busy).toBeDisabled()
    const busyFace = busy.locator(':scope > span').first()
    // read with the pointer still on the button, where a hover fill would show
    await expect(busyFace).toHaveCSS('background-color', NONE)
    await expect(busy).toHaveCSS('background-color', NONE)
    await page.mouse.move(0, 0)
    await expect(busyFace).toHaveCSS('outline-style', 'none')
    const running = await facedGeometry(busy, busyLabel)
    unmoved(running, 'busy')
    expect(Math.abs(running.labelLeft - idle.labelLeft)).toBeLessThan(0.5)
    link.release()
    await link.stop()
    await expect(
      row.getByRole('button', { name: idleLabel, exact: true }),
    ).toBeEnabled()
  }
})
