import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  createTeacher,
  createTeacherAndLoginInUi,
  loginAsAdminInUi,
  pageOf,
} from './accounts'
import { holdRequest } from './hold'
import { iconRing, settle, stableBox } from './layout'
import { seedStudent } from './studentSetup'

async function loginWide(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  size = { width: 1280, height: 800 },
) {
  await page.setViewportSize(size)
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
}

// A token resolved the way the page resolves it, as the computed value of a probe.
function tokenOf(page: Page, property: string, token: string) {
  return page.evaluate(
    ([prop, name]) => {
      const probe = document.createElement('div')
      probe.style.setProperty(prop, `var(${name})`)
      document.body.append(probe)
      const value = getComputedStyle(probe).getPropertyValue(prop)
      probe.remove()
      return value
    },
    [property, token],
  )
}

// The number of text lines a link's label occupies.
async function lineCount(link: ReturnType<Page['locator']>) {
  await settle(link.page())
  return link.evaluate((node) => {
    const tops = new Set<number>()
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const range = document.createRange()
      range.selectNodeContents(walker.currentNode)
      for (const rect of range.getClientRects()) tops.add(Math.round(rect.top))
    }
    return tops.size
  })
}

// Opens the student's "More" menu, below 64rem, and returns it with its two links.
async function openMore(nav: Locator, copy: typeof en | typeof ru) {
  await nav.getByRole('button', { name: copy.rail.more }).click()
  const menu = nav.page().getByRole('menu')
  await expect(menu.getByRole('menuitem')).toHaveText([
    copy.rail.teachers,
    copy.rail.dictionary,
  ])
  return {
    menu,
    teachers: menu.getByRole('menuitem', { name: copy.rail.teachers }),
    dictionary: menu.getByRole('menuitem', { name: copy.rail.dictionary }),
  }
}

// The signed-in teacher's session is shown as a student with one teacher.
async function actAsStudent(page: Page) {
  await page.route('**/api/me', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          json: {
            id: '1',
            name: 'Anna Smith',
            email: 'anna@example.com',
            role: 'STUDENT',
            timeZone: 'UTC',
          },
        })
      : route.fallback(),
  )
  await page.route('**/api/student/teachers', (route) =>
    route.fulfill({ json: [{ id: '7', name: 'Tina Teacher' }] }),
  )
  await page.route('**/api/student/courses', (route) =>
    route.fulfill({
      json: [{ id: '7', title: 'Basic English', targetLanguage: 'en' }],
    }),
  )
  await page.route('**/api/student/courses/*/lessons', (route) =>
    route.fulfill({ json: [] }),
  )
  await page.route('**/api/student/homework', (route) =>
    route.fulfill({ json: [] }),
  )
}

test('[web-client/R36-S4] The menu has its head, labelled items and room in both layouts', async ({
  page,
  playwright,
  baseURL,
}) => {
  await loginWide(page, playwright, baseURL)
  for (const [language, copy] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    await page.evaluate(
      (code) => localStorage.setItem('teachdash.lang', code),
      language,
    )
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/teacher')
      const nav = page.getByRole('navigation', { name: copy.rail.label })
      const trigger = nav.getByRole('button', { name: copy.header.profile })
      await trigger.click()
      const menu = page.getByRole('menu')
      await expect(menu).toHaveAccessibleName(
        `Anna Smith ${copy.roles.TEACHER}`,
      )
      await expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
      await expect(trigger).toHaveAttribute('aria-expanded', 'true')
      await expect(trigger).toHaveAttribute(
        'aria-controls',
        (await menu.getAttribute('id'))!,
      )
      await expect(
        menu.getByRole('menuitem', { name: copy.header.profile }),
      ).toBeFocused()
      const group = menu.getByRole('group', {
        name: copy.uiLanguage.menuLabel,
      })
      await expect(group.getByRole('menuitemradio')).toHaveText([
        'English',
        'Русский',
      ])
      await expect(group.getByRole('menuitemradio').first()).toHaveAttribute(
        'lang',
        'en',
      )
      await expect(group.getByRole('menuitemradio').last()).toHaveAttribute(
        'lang',
        'ru',
      )
      await expect(menu.getByRole('menuitem').last()).toHaveText(
        copy.header.logout,
      )
      await expect(menu.getByRole('separator')).toHaveCount(3)

      const box = await stableBox(menu)
      const anchor = await stableBox(trigger)
      const inset = parseFloat(
        await tokenOf(page, 'padding-top', '--space-inline'),
      )
      const viewport = await page.evaluate(() => ({
        width: document.documentElement.clientWidth,
        height: document.documentElement.clientHeight,
      }))
      expect(box.x).toBeGreaterThanOrEqual(inset)
      expect(box.y).toBeGreaterThanOrEqual(inset)
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width - inset)
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height - inset)
      if (width === 360) {
        const bar = await stableBox(nav)
        expect(box.y + box.height).toBeLessThanOrEqual(bar.y)
        expect(box.x + box.width).toBeCloseTo(
          Math.min(anchor.x + anchor.width, viewport.width - inset),
        )
      } else {
        expect(box.x).toBeGreaterThanOrEqual(anchor.x + anchor.width)
        expect(Math.abs(box.y - anchor.y)).toBeLessThanOrEqual(1)
      }
    }
  }
})

test.describe('Desktop rail', () => {
  test.skip(({ isMobile }) => isMobile, 'The rail runs at 64rem and wider')

  test('[web-client/R36-S5] Arrow keys, Escape and Tab work in the Profile menu', async ({
    page,
    playwright,
    baseURL,
  }) => {
    await loginWide(page, playwright, baseURL)
    await page.goto('/profile')
    const trigger = page.getByRole('button', { name: en.header.profile })
    const menu = page.getByRole('menu')
    const focusedName = async () =>
      (await page.evaluate(() => document.activeElement?.textContent)) ?? ''

    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 })
      await trigger.click()
      expect(await focusedName()).toBe(en.header.profile)
      const visited: string[] = []
      for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown']) {
        await page.keyboard.press(key)
        visited.push(await focusedName())
      }
      expect(visited).toEqual([
        'English',
        'Русский',
        en.header.logout,
        en.header.profile,
      ])
      await page.keyboard.press('End')
      expect(await focusedName()).toBe(en.header.logout)
      await page.keyboard.press('Home')
      await page.keyboard.press('ArrowUp')
      expect(await focusedName()).toBe(en.header.logout)

      await page.keyboard.press('Escape')
      await expect(menu).toBeHidden()
      await expect(trigger).toHaveAttribute('aria-expanded', 'false')
      await expect(trigger).toBeFocused()
    }

    // Tab closes the menu and moves on to the next control in page order
    await page.setViewportSize({ width: 1280, height: 800 })
    await trigger.click()
    await expect(menu).toBeVisible()
    await page.keyboard.press('Tab')
    await expect(menu).toBeHidden()
    await expect(page.getByLabel(en.profile.name)).toBeFocused()
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await trigger.click()
    await page.keyboard.press('Shift+Tab')
    await expect(menu).toBeHidden()
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await expect(
      page.getByRole('link', { name: en.rail.students }),
    ).toBeFocused()
  })

  test('[web-client/R36-S6] Choosing a language by click, Enter and Space', async ({
    page,
    playwright,
    baseURL,
  }) => {
    await loginWide(page, playwright, baseURL)
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 })
      for (const choice of ['click', 'Enter', 'Space']) {
        await page.getByRole('button', { name: en.header.profile }).click()
        const radio = page.getByRole('menuitemradio', { name: 'Русский' })
        if (choice === 'click') await radio.click()
        else {
          await radio.focus()
          await page.keyboard.press(choice === 'Space' ? ' ' : choice)
        }

        const trigger = page.getByRole('button', { name: ru.header.profile })
        await expect(trigger).toBeFocused()
        await expect(page.getByRole('menu')).toBeHidden()
        await expect(
          page.getByRole('heading', { name: ru.rail.courses }),
        ).toBeVisible()
        expect(
          await page.evaluate(() => localStorage.getItem('teachdash.lang')),
        ).toBe('ru')
        expect(await page.evaluate(() => document.documentElement.lang)).toBe(
          'ru',
        )

        // the chosen radio: checked, a check icon, weight 600, texts aligned
        await trigger.click()
        const russian = page.getByRole('menuitemradio', { name: 'Русский' })
        const english = page.getByRole('menuitemradio', { name: 'English' })
        await expect(russian).toHaveAttribute('aria-checked', 'true')
        await expect(english).toHaveAttribute('aria-checked', 'false')
        await expect(russian.locator('svg')).toBeVisible()
        await expect(english.locator('svg')).toHaveCount(0)
        expect(
          await russian.evaluate((node) => getComputedStyle(node).fontWeight),
        ).toBe(await tokenOf(page, 'font-weight', '--weight-strong'))
        expect(
          await english.evaluate((node) => getComputedStyle(node).fontWeight),
        ).toBe(await tokenOf(page, 'font-weight', '--weight-regular'))
        const x = (item: typeof russian) =>
          item
            .locator('span')
            .last()
            .evaluate((node) => node.getBoundingClientRect().x)
        expect(await x(russian)).toBe(await x(english))

        // back to English
        await english.click()
        await expect(
          page.getByRole('heading', { name: en.rail.courses }),
        ).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.lang)).toBe(
          'en',
        )
      }
    }
  })

  test('[web-client/R36-S3] The Profile button keeps its accent bar and shows the open fill', async ({
    page,
    playwright,
    baseURL,
  }) => {
    await loginWide(page, playwright, baseURL)
    await page.goto('/profile')
    const trigger = page.getByRole('button', { name: en.header.profile })
    await expect(trigger).toHaveAttribute('aria-current', 'page')
    const look = () =>
      trigger.evaluate((node) => ({
        background: getComputedStyle(node).backgroundColor,
        weight: getComputedStyle(node).fontWeight,
        bar: getComputedStyle(node, '::before').width,
        barColour: getComputedStyle(node, '::before').backgroundColor,
      }))
    const surface = await tokenOf(page, 'background-color', '--color-surface')
    const sunken = await tokenOf(
      page,
      'background-color',
      '--color-surface-sunken',
    )
    const accent = await tokenOf(page, 'background-color', '--color-accent')
    const bar = await tokenOf(page, 'width', '--selection-bar-width')

    // closed: the white current look
    await page.mouse.move(0, 0)
    await expect.poll(look).toMatchObject({
      background: surface,
      bar,
      barColour: accent,
    })

    // open: the bar stays, the fill is the sunken one
    await trigger.click()
    await expect.poll(look).toMatchObject({
      background: sunken,
      bar,
      barColour: accent,
    })
  })

  test('[web-client/R36-S3] The current item and the current Profile button have an accent icon, the chevron stays muted', async ({
    page,
    playwright,
    baseURL,
  }) => {
    await loginWide(page, playwright, baseURL)
    const accent = await tokenOf(page, 'color', '--color-accent')
    const muted = await tokenOf(page, 'color', '--color-text-muted')
    const colour = (selector: string) =>
      page
        .locator(selector)
        .first()
        .evaluate((node) => getComputedStyle(node).color)
    const nav = 'nav[aria-label] a[aria-current="page"] > svg'
    const profileIcon = 'button[aria-current="page"] > span > svg:first-child'
    const chevron = 'button[aria-current="page"] > span > svg:last-child'

    // on /teacher the nav item is current; the Profile trigger is not
    await page.mouse.move(0, 0)
    await expect.poll(() => colour(nav)).toBe(accent)
    const idle = page.getByRole('button', { name: en.header.profile })
    expect(
      await idle
        .locator('svg')
        .first()
        .evaluate((n) => getComputedStyle(n).color),
    ).toBe(muted)

    // on /profile the Profile icon is accent, its chevron muted, the nav icon muted
    await page.goto('/profile')
    await expect(idle).toHaveAttribute('aria-current', 'page')
    await page.mouse.move(0, 0)
    await expect.poll(() => colour(profileIcon)).toBe(accent)
    await expect.poll(() => colour(chevron)).toBe(muted)
    const link = page
      .getByRole('navigation', { name: en.rail.label })
      .getByRole('link', { name: en.rail.courses })
    expect(
      await link.locator('svg').evaluate((n) => getComputedStyle(n).color),
    ).toBe(muted)
  })

  test('[web-client/R36-S1] A pressed non-current rail item and the closed Profile button show the pressed fill', async ({
    page,
    playwright,
    baseURL,
  }) => {
    await loginWide(page, playwright, baseURL)
    const pressed = await tokenOf(
      page,
      'background-color',
      '--color-neutral-background',
    )
    const background = (item: ReturnType<Page['locator']>) =>
      item.evaluate((node) => getComputedStyle(node).backgroundColor)

    // the Profile trigger on /teacher, then the nav link on /profile
    const trigger = page.getByRole('button', { name: en.header.profile })
    const link = page
      .getByRole('navigation', { name: en.rail.label })
      .getByRole('link', { name: en.rail.courses })
    for (const [path, item] of [
      ['/teacher', trigger],
      ['/profile', link],
    ] as const) {
      await page.goto(path)
      await expect(item).toBeVisible()
      const box = await stableBox(item)
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await page.mouse.down()
      await expect.poll(() => background(item)).toBe(pressed)
      await page.mouse.up()
    }
  })

  test('[web-client/R36-S9] The focused page h1 ring wraps its text, not the whole column', async ({
    page,
    playwright,
    baseURL,
  }) => {
    await loginWide(page, playwright, baseURL)
    await page.getByRole('button', { name: en.header.profile }).click()
    await page.getByRole('menuitem', { name: en.header.profile }).press('Enter')
    const title = page.getByRole('heading', { level: 1 })
    await expect(title).toBeFocused()
    const widths = await title.evaluate((node) => {
      const range = document.createRange()
      range.selectNodeContents(node)
      return {
        heading: node.getBoundingClientRect().width,
        text: range.getBoundingClientRect().width,
        column: node.closest('main')!.getBoundingClientRect().width,
      }
    })
    expect(widths.heading).toBeLessThan(widths.column / 2)
    expect(widths.heading).toBeLessThanOrEqual(widths.text + 1)
  })

  test('[web-client/R36-S12] Russian labels wrap and the rail stays in view', async ({
    page,
    playwright,
    baseURL,
  }) => {
    await loginWide(page, playwright, baseURL, { width: 1280, height: 400 })
    await page.evaluate(() => localStorage.setItem('teachdash.lang', 'ru'))
    for (const width of [1024, 1280, 1920]) {
      await page.setViewportSize({ width, height: 400 })
      await page.goto('/profile')
      await page.getByRole('button', { name: ru.header.profile }).waitFor()
      await page.goto('/teacher')
      const nav = page.getByRole('navigation', { name: ru.rail.label })
      const item = nav.getByRole('link', { name: ru.rail.courses })
      await expect(item).toBeVisible()
      await page.goto('/profile')
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
      const rail = page.locator('[data-frame-layout="rail"]')
      const box = await stableBox(rail)
      expect(box.y, `${width}: rail top`).toBe(0)
      expect(box.height, `${width}: rail height`).toBe(400)
      expect(`${box.width}px`, `${width}: rail width`).toBe(
        await tokenOf(page, 'width', '--rail-width'),
      )
      const link = page
        .getByRole('navigation', { name: ru.rail.label })
        .getByRole('link', { name: ru.rail.courses })
      expect(await link.innerText()).toBe(ru.rail.courses)
      await settle(page)
      const clipped = await link.evaluate(
        (node) =>
          node.scrollWidth > node.clientWidth ||
          node.scrollHeight > node.clientHeight,
      )
      expect(clipped, `${width}: label clipped`).toBe(false)
      expect(await lineCount(link), `${width}: teacher label lines`).toBe(1)

      // the student's longer label is shown in full, wrapped if needed, and the
      // Teachers label beside it is complete too
      await actAsStudent(page)
      await page.goto('/profile')
      const studentNav = page.getByRole('navigation', { name: ru.rail.label })
      await expect(studentNav.getByRole('link')).toHaveText([
        ru.rail.home,
        ru.rail.homework,
        ru.rail.teachers,
        ru.rail.dictionary,
      ])
      await settle(page)
      for (const studentLink of await studentNav.getByRole('link').all()) {
        expect(
          await studentLink.evaluate(
            (node) =>
              node.scrollWidth > node.clientWidth ||
              node.scrollHeight > node.clientHeight,
          ),
          `${width}: student label clipped`,
        ).toBe(false)
      }
      expect(
        await lineCount(studentNav.getByRole('link').first()),
        `${width}: student label lines`,
      ).toBeLessThanOrEqual(2)
      expect(
        await lineCount(studentNav.getByRole('link').nth(2)),
        `${width}: student Teachers label lines`,
      ).toBe(1)
      expect(
        await lineCount(studentNav.getByRole('link').last()),
        `${width}: student Dictionary label lines`,
      ).toBe(1)
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        ),
        `${width}: student page scroll`,
      ).toBe(true)
      await page.unroute('**/api/me')
      await page.unroute('**/api/student/teachers')
      await page.unroute('**/api/student/homework')
      await page.goto('/profile')
      await page.getByRole('button', { name: ru.header.profile }).waitFor()
      await settle(page)
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        ),
      ).toBe(true)
      await link.hover()
      await page.waitForTimeout(600)
      await expect(page.getByRole('tooltip')).toHaveCount(0)
    }
  })

  test('[web-client/R36-S13] The main area is a size container named main', async ({
    page,
    playwright,
    baseURL,
  }) => {
    await loginWide(page, playwright, baseURL)
    await expect(
      page.getByRole('heading', { name: en.rail.courses }),
    ).toBeVisible()
    const column = page.getByRole('main').locator('..')
    const styles = () =>
      column.evaluate((node) => {
        const style = getComputedStyle(node)
        return { name: style.containerName, type: style.containerType }
      })
    expect(await styles()).toEqual({ name: 'main', type: 'inline-size' })

    // the content keeps its width and sits at the left of the column (a reading page: the
    // Courses page is a full-width list)
    await page.goto('/profile')
    // the startup "Loading" page has its own <main>, replaced once the session answers
    await expect(
      page.getByRole('heading', { name: en.profile.title }),
    ).toBeVisible()
    const main = await stableBox(page.getByRole('main'))
    const rail = await tokenOf(page, 'width', '--rail-width')
    expect(main.x).toBe(parseFloat(rail))
    expect(main.width).toBeLessThanOrEqual(
      parseFloat(await tokenOf(page, 'width', '--content-width')) + 1,
    )

    // the Menu keeps its viewport coordinates
    await page.getByRole('button', { name: en.header.profile }).click()
    const menu = await stableBox(page.getByRole('menu'))
    const anchor = await stableBox(
      page.getByRole('button', { name: en.header.profile }),
    )
    expect(menu.x).toBeGreaterThanOrEqual(anchor.x + anchor.width)
    expect(Math.abs(menu.y - anchor.y)).toBeLessThanOrEqual(1)
  })

  test('[web-client/R36-S1] The chevron sits in the icon row and the word stays centred under the icon', async ({
    page,
    playwright,
    baseURL,
  }) => {
    await loginWide(page, playwright, baseURL)
    for (const [lang, name] of [
      ['en', en.header.profile],
      ['ru', ru.header.profile],
    ] as const) {
      if (lang === 'ru') {
        await page.getByRole('button', { name: en.header.profile }).click()
        await page.getByRole('menuitemradio', { name: 'Русский' }).click()
      }
      const trigger = page.getByRole('button', { name })
      await expect(trigger).toBeVisible()
      await settle(page)
      const result = await trigger.evaluate((button) => {
        const [icon, chevron] = [...button.querySelectorAll('svg')].map((svg) =>
          svg.getBoundingClientRect(),
        )
        const word = button.lastElementChild!
        const range = document.createRange()
        range.selectNodeContents(word)
        const text = range.getBoundingClientRect()
        const box = button.getBoundingClientRect()
        const mid = (rect: { left: number; right: number }) =>
          (rect.left + rect.right) / 2
        return {
          chevronRightOfIcon: chevron.left >= icon.right,
          sameRow:
            chevron.top >= icon.top - 1 && chevron.bottom <= icon.bottom + 1,
          iconCentred: Math.abs(mid(icon) - mid(box)) <= 1,
          wordCentred: Math.abs(mid(text) - mid(icon)) <= 1,
          inside:
            chevron.right <= box.right &&
            text.left >= box.left &&
            text.right <= box.right,
          oneLine:
            text.height <= parseFloat(getComputedStyle(word).lineHeight) * 1.5,
        }
      })
      expect(result, lang).toEqual({
        chevronRightOfIcon: true,
        sameRow: true,
        iconCentred: true,
        wordCentred: true,
        inside: true,
        oneLine: true,
      })
    }
  })

  test('[web-client/R36-S13] The tooltip of a dialog keeps its viewport position inside the container', async ({
    page,
    hasTouch,
  }) => {
    test.skip(hasTouch, 'The primary input must support hover')
    await page.setViewportSize({ width: 1280, height: 800 })
    await loginAsAdminInUi(page)
    await page.getByRole('button', { name: en.adminTeachers.add }).click()
    const dialog = page.getByRole('dialog')
    const close = dialog.getByRole('button', { name: en.ui.closeDialog })
    await page.keyboard.press('Shift+Tab')
    await expect(close).toBeFocused()
    const tip = close.locator('xpath=following-sibling::*[1]')
    await expect(tip).toBeVisible()

    // the tooltip sits next to its button, in viewport coordinates, and inside the window
    const anchor = await stableBox(close)
    const label = await stableBox(tip)
    const viewport = page.viewportSize()!
    expect(label.x).toBeGreaterThanOrEqual(0)
    expect(label.y).toBeGreaterThanOrEqual(0)
    expect(label.x + label.width).toBeLessThanOrEqual(viewport.width)
    expect(label.y + label.height).toBeLessThanOrEqual(viewport.height)
    const gapX = Math.max(
      anchor.x - (label.x + label.width),
      label.x - (anchor.x + anchor.width),
      0,
    )
    const gapY = Math.max(
      anchor.y - (label.y + label.height),
      label.y - (anchor.y + anchor.height),
      0,
    )
    expect(Math.max(gapX, gapY)).toBeLessThanOrEqual(16)
    expect(gapX === 0 && gapY === 0).toBe(false)
  })

  test('[web-client/R36-S8] Enter on the Profile link opens the page without a second startup check', async ({
    page,
    playwright,
    baseURL,
  }) => {
    await loginWide(page, playwright, baseURL)
    let startupChecks = 0
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/me') {
        startupChecks++
      }
    })
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 })
      startupChecks = 0
      await page.goto('/teacher')
      await expect(
        page.getByRole('heading', { name: en.rail.courses }),
      ).toBeVisible()
      await page.getByRole('button', { name: en.header.profile }).click()
      const link = page.getByRole('menuitem', { name: en.header.profile })
      await expect(link).toBeFocused()

      await page.keyboard.press('Enter')

      await expect(page).toHaveURL(/\/profile$/)
      const title = page.getByRole('heading', { name: en.profile.title })
      await expect(title).toBeFocused()
      await expect(page.getByRole('menu')).toBeHidden()
      expect(startupChecks).toBe(1)
    }
  })

  test('[web-client/R36-S6] Every menu item icon is muted, the check included', async ({
    page,
    playwright,
    baseURL,
  }) => {
    await loginWide(page, playwright, baseURL)
    await page.getByRole('button', { name: en.header.profile }).click()
    const muted = await tokenOf(page, 'color', '--color-text-muted')
    const text = await tokenOf(page, 'color', '--color-text')
    expect(muted).not.toBe(text)
    const items = page.getByRole('menu').locator('[role^="menuitem"]')
    expect(await items.count()).toBe(4)
    const colors = await items.evaluateAll((nodes) =>
      nodes.flatMap((node) =>
        [...node.querySelectorAll('svg')].map(
          (icon) => getComputedStyle(icon).color,
        ),
      ),
    )
    expect(colors).toHaveLength(3)
    expect(new Set(colors)).toEqual(new Set([muted]))
  })

  test('[web-client/R36-S14] The tab bar becomes a rail at 64rem and the title band disappears', async ({
    page,
    playwright,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 1023, height: 800 })
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
    const nav = page.getByRole('navigation', { name: en.rail.label })
    const title = page.getByRole('heading', { level: 1 })
    const band = title.locator('../..')
    await expect(nav).toHaveCSS('position', 'fixed')
    await expect(band).toHaveCSS('display', 'flex')
    await expect(nav.getByText('teachdash')).toHaveCount(0)

    await page.setViewportSize({ width: 1024, height: 800 })
    const rail = page.locator('[data-frame-layout="rail"]')
    await expect(rail).toHaveCSS('position', 'sticky')
    await expect(band).toHaveCSS('display', 'contents')
    await expect(rail.getByText('teachdash')).toBeVisible()
    await expect(nav.getByText('teachdash')).toHaveCount(0)
  })

  test('[web-client/R36-S19] Add teacher sits beside the title inside main', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await createTeacher(request)
    await loginAsAdminInUi(page)
    const main = page.getByRole('main')
    const title = main.getByRole('heading', {
      level: 1,
      name: en.rail.teachers,
    })
    const action = page.getByRole('button', { name: en.adminTeachers.add })
    await expect(action).toHaveCount(1)
    await expect(
      main.getByRole('button', { name: en.adminTeachers.add }),
    ).toBeVisible()
    const titleBox = await stableBox(title)
    const actionBox = await stableBox(action)
    const tableBox = await stableBox(main.getByRole('table'))
    expect(actionBox.x).toBeGreaterThan(titleBox.x + titleBox.width)
    expect(actionBox.y).toBeLessThan(titleBox.y + titleBox.height)
    expect(actionBox.y + actionBox.height).toBeGreaterThan(titleBox.y)
    expect(actionBox.y + actionBox.height).toBeLessThanOrEqual(tableBox.y)

    await action.click()
    await expect(
      page.getByRole('dialog', { name: en.adminTeachers.create.title }),
    ).toBeVisible()
  })
})

test('[web-client/R36-S2] At 360 and 320 px the three tabs share one row in English and Russian', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')

  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 800 })
    for (const [language, copy] of [
      ['en', en],
      ['ru', ru],
    ] as const) {
      await page.evaluate(
        (code) => localStorage.setItem('teachdash.lang', code),
        language,
      )
      for (const path of ['/teacher', '/teacher/students', '/profile']) {
        await page.goto(path)
        const nav = page.getByRole('navigation', { name: copy.rail.label })
        const courses = nav.getByRole('link', { name: copy.rail.courses })
        const students = nav.getByRole('link', { name: copy.rail.students })
        const profile = nav.getByRole('button', { name: copy.header.profile })
        await expect(nav).toHaveCSS('position', 'fixed')
        await expect(nav.getByRole('button')).toHaveCount(1)
        await expect(nav.getByRole('link')).toHaveCount(2)
        await settle(page)
        const boxes = []
        for (const item of [courses, students, profile]) {
          await expect(item.locator('svg').first()).toBeVisible()
          await expect(item).toBeInViewport({ ratio: 1 })
          const fits = await item.evaluate(
            (el) => el.scrollWidth <= el.clientWidth,
          )
          expect(fits, `${width} ${language} ${path}`).toBe(true)
          boxes.push(await stableBox(item))
        }
        // one row, equal widths
        expect(new Set(boxes.map((box) => Math.round(box.y))).size).toBe(1)
        for (const box of boxes) {
          expect(Math.abs(box.width - boxes[0].width)).toBeLessThan(1)
        }
        await expect(page.getByRole('banner')).toHaveCount(0)
        await expect(
          page.getByRole('combobox', {
            name: copy.uiLanguage.label,
            exact: true,
          }),
        ).toHaveCount(0)
        await expect(page.getByRole('main')).toHaveCount(1)
        const noScroll = await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        )
        expect(noScroll).toBe(true)
      }
    }
  }
})

test('[web-client/R36-S2] The student four tabs share one row at 360 and 320 px in English and Russian', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await actAsStudent(page)

  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 800 })
    for (const [language, copy] of [
      ['en', en],
      ['ru', ru],
    ] as const) {
      await page.evaluate(
        (code) => localStorage.setItem('teachdash.lang', code),
        language,
      )
      for (const path of ['/student', '/student/teachers', '/profile']) {
        await page.goto(path)
        const nav = page.getByRole('navigation', { name: copy.rail.label })
        await expect(nav).toHaveAttribute('data-columns', '4')
        // Teachers and Dictionary are only under "More"
        await expect(nav.getByRole('link')).toHaveText([
          copy.rail.home,
          copy.rail.homework,
        ])
        await expect(nav.getByRole('button')).toHaveText([
          copy.rail.more,
          copy.header.profile,
        ])
        await settle(page)
        const boxes = []
        for (const item of [
          nav.getByRole('link').first(),
          nav.getByRole('link', { name: copy.rail.homework }),
          nav.getByRole('button', { name: copy.rail.more }),
          nav.getByRole('button', { name: copy.header.profile }),
        ]) {
          await expect(item.locator('svg').first()).toBeVisible()
          await expect(item).toBeInViewport({ ratio: 1 })
          const fits = await item.evaluate(
            (el) => el.scrollWidth <= el.clientWidth,
          )
          expect(fits, `${width} ${language} ${path}`).toBe(true)
          boxes.push(await stableBox(item))
        }
        // one row, equal widths
        expect(new Set(boxes.map((box) => Math.round(box.y))).size).toBe(1)
        for (const box of boxes) {
          expect(Math.abs(box.width - boxes[0].width)).toBeLessThan(1)
        }
        await expect(page.getByRole('main')).toHaveCount(1)
        const { menu, teachers, dictionary } = await openMore(nav, copy)
        for (const item of [teachers, dictionary]) {
          await expect(item).toBeInViewport({ ratio: 1 })
          expect(
            await item.evaluate((el) => el.scrollWidth <= el.clientWidth),
            `${width} ${language} ${path} menu`,
          ).toBe(true)
        }
        await page.keyboard.press('Escape')
        await expect(menu).toBeHidden()
        expect(
          await page.evaluate(
            () =>
              document.documentElement.scrollWidth <=
              document.documentElement.clientWidth,
          ),
        ).toBe(true)
      }
    }
  }
})

test("[web-client/R36-S29] The student's four role links are current on their own routes", async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await actAsStudent(page)
  // `/student/homework/5` is a page: it reads this homework
  await page.route('**/api/student/homework/5', (route) =>
    route.fulfill({
      json: {
        id: '5',
        courseId: '7',
        courseTitle: 'Basic English',
        teacherName: 'Anna Smith',
        title: 'Week 5',
        instruction: null,
        dueDate: null,
        status: 'new',
        createdAt: '2026-03-09T12:00:00Z',
        sentAt: null,
        reviewComment: null,
        reviewCommentAt: null,
        items: [],
      },
    }),
  )
  const accent = await tokenOf(page, 'background-color', '--color-accent')

  const runs = [
    { width: 360, language: 'en', copy: en },
    { width: 1280, language: 'en', copy: en },
    { width: 1024, language: 'ru', copy: ru },
  ] as const
  for (const { width, language, copy } of runs) {
    await page.setViewportSize({ width, height: 800 })
    await page.evaluate(
      (code) => localStorage.setItem('teachdash.lang', code),
      language,
    )
    const label = `${width} ${language}`
    const narrow = width < 1024
    const nav = page.getByRole('navigation', { name: copy.rail.label })
    const cabinet = nav.getByRole('link', {
      name: copy.rail.home,
      exact: true,
    })
    const homework = nav.getByRole('link', { name: copy.rail.homework })
    const more = nav.getByRole('button', { name: copy.rail.more })
    const profile = nav.getByRole('button', { name: copy.header.profile })
    const barColour = (item: Locator) =>
      item.evaluate(
        (node) => getComputedStyle(node, '::before').backgroundColor,
      )
    const marked = async (item: Locator, on: boolean) => {
      if (on) await expect(item).toHaveAttribute('aria-current', 'page')
      else await expect(item).not.toHaveAttribute('aria-current', 'page')
    }
    // Home, Homework, Teachers, Dictionary, Profile. Below 64rem the two under "More" are
    // read in its menu, and "More" is current for them.
    const current = async (
      expected: [boolean, boolean, boolean, boolean, boolean],
    ) => {
      const [home, work, teacher, dictionary, own] = expected
      await marked(cabinet, home)
      await marked(homework, work)
      await marked(profile, own)
      if (narrow) {
        await marked(more, teacher || dictionary)
        const items = await openMore(nav, copy)
        await marked(items.teachers, teacher)
        await marked(items.dictionary, dictionary)
        await page.keyboard.press('Escape')
        await expect(items.menu).toBeHidden()
      } else {
        await expect(more).toHaveCount(0)
        await marked(
          nav.getByRole('link', { name: copy.rail.teachers }),
          teacher,
        )
        await marked(
          nav.getByRole('link', { name: copy.rail.dictionary }),
          dictionary,
        )
      }
    }
    // The link that carries the bar for Teachers: itself on the rail, "More" on a phone.
    const teachersBar = narrow
      ? more
      : nav.getByRole('link', { name: copy.rail.teachers })

    await page.goto('/student')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      copy.cabinet.student,
    )
    await current([true, false, false, false, false])
    expect(await barColour(cabinet), `${label}: cabinet bar`).toBe(accent)
    expect(await barColour(teachersBar), `${label}: no Teachers bar`).not.toBe(
      accent,
    )

    // on a course's lessons Home is the one current link
    await page.goto('/student/courses/7')
    await current([true, false, false, false, false])
    expect(await barColour(cabinet), `${label}: cabinet bar on a course`).toBe(
      accent,
    )
    await page.goto('/student')
    await current([true, false, false, false, false])

    // on the homework list and below it Homework is the one current link
    for (const path of ['/student/homework', '/student/homework/5']) {
      await page.goto(path)
      await current([false, true, false, false, false])
      expect(await barColour(homework), `${label}: Homework bar`).toBe(accent)
      expect(await barColour(cabinet), `${label}: no cabinet bar`).not.toBe(
        accent,
      )
    }
    await page.goto('/student')
    await current([true, false, false, false, false])

    // activating Teachers focuses the new h1
    if (narrow) {
      const items = await openMore(nav, copy)
      await items.teachers.click()
    } else {
      await teachersBar.click()
    }
    const h1 = page.getByRole('heading', { level: 1, name: copy.rail.teachers })
    await expect(h1).toBeFocused()
    await current([false, false, true, false, false])
    expect(await barColour(teachersBar), `${label}: Teachers bar`).toBe(accent)
    expect(await barColour(cabinet), `${label}: no cabinet bar`).not.toBe(
      accent,
    )

    await page.goto('/profile')
    await current([false, false, false, false, true])

    // the labels are complete and the page does not scroll sideways
    await settle(page)
    const labelled = narrow
      ? [cabinet, homework, more]
      : [
          cabinet,
          homework,
          teachersBar,
          nav.getByRole('link', { name: copy.rail.dictionary }),
        ]
    for (const item of labelled) {
      expect(
        await item.evaluate(
          (node) =>
            node.scrollWidth > node.clientWidth ||
            node.scrollHeight > node.clientHeight,
        ),
        `${label}: clipped`,
      ).toBe(false)
    }
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
      `${label}: page scroll`,
    ).toBe(true)
  }
})

test("[web-client/R36-S34] Dictionary is current on the student's dictionary page", async ({
  page,
  playwright,
  baseURL,
}) => {
  // a real student with a course that has a target language, so the entry is shown
  await seedStudent(page, playwright, baseURL, [], { targetLanguage: 'en' })

  for (const width of [1280, 360]) {
    const narrow = width < 1024
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/student')
    const nav = page.getByRole('navigation', { name: en.rail.label })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      en.cabinet.student,
    )
    // a mark that a page load would lose
    await page.evaluate(() => {
      ;(window as unknown as { kept: boolean }).kept = true
    })

    if (narrow) {
      const items = await openMore(nav, en)
      await items.dictionary.click()
    } else {
      await nav.getByRole('link', { name: en.rail.dictionary }).click()
    }

    await expect(page).toHaveURL(/\/student\/vocabulary$/)
    await expect(
      page.getByRole('heading', { level: 1, name: en.rail.dictionary }),
    ).toBeFocused()
    expect(
      await page.evaluate(() => (window as unknown as { kept?: boolean }).kept),
    ).toBe(true)

    const profile = nav.getByRole('button', { name: en.header.profile })
    await expect(profile).not.toHaveAttribute('aria-current', 'page')
    let dictionary: Locator
    if (narrow) {
      await expect(
        nav.getByRole('button', { name: en.rail.more }),
      ).toHaveAttribute('aria-current', 'page')
      await expect(nav.getByRole('link')).toHaveText([
        en.rail.home,
        en.rail.homework,
      ])
      for (const link of await nav.getByRole('link').all()) {
        await expect(link).not.toHaveAttribute('aria-current', 'page')
      }
      const items = await openMore(nav, en)
      await expect(items.teachers).not.toHaveAttribute('aria-current', 'page')
      dictionary = items.dictionary
    } else {
      await expect(nav.getByRole('link')).toHaveText([
        en.rail.home,
        en.rail.homework,
        en.rail.teachers,
        en.rail.dictionary,
      ])
      for (const name of [en.rail.home, en.rail.homework, en.rail.teachers]) {
        await expect(
          nav.getByRole('link', { name, exact: true }),
        ).not.toHaveAttribute('aria-current', 'page')
      }
      dictionary = nav.getByRole('link', { name: en.rail.dictionary })
    }
    await expect(dictionary).toHaveAttribute('aria-current', 'page')
    // the existing `book` icon
    await expect(dictionary.locator('svg path')).toHaveAttribute(
      'd',
      /^M10 6v10M10 6C8\.5 4\.8/,
    )
  }
})

test('[web-client/R36-S23] A short phone viewport keeps all Profile actions reachable', async ({
  page,
  playwright,
  baseURL,
  browserName,
  hasTouch,
}) => {
  const name = 'Anna'.repeat(50)
  await page.setViewportSize({ width: 360, height: 280 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, name)
  const bar = page.getByRole('navigation', { name: en.rail.label })
  const trigger = bar.getByRole('button', { name: en.header.profile })
  const menu = page.getByRole('menu')
  const logout = menu.getByRole('menuitem', { name: en.header.logout })
  const inset = parseFloat(await tokenOf(page, 'padding-top', '--space-inline'))

  for (const width of [360, 640]) {
    await page.setViewportSize({ width, height: 280 })
    await settle(page)
    await trigger.click()
    await expect(menu).toHaveAccessibleName(`${name} ${en.roles.TEACHER}`)
    await expect(menu.getByRole('menuitemradio')).toHaveText([
      'English',
      'Русский',
    ])
    await settle(page)
    const box = await stableBox(menu)
    expect(box.x).toBeGreaterThanOrEqual(inset)
    expect(box.x + box.width).toBeLessThanOrEqual(width - inset)
    expect(box.y).toBeGreaterThanOrEqual(inset)
    expect(box.y + box.height).toBeLessThanOrEqual((await stableBox(bar)).y)
    await expect
      .poll(() =>
        menu.evaluate((node) => node.scrollHeight > node.clientHeight),
      )
      .toBe(true)

    if (hasTouch && browserName === 'chromium') {
      await menu.evaluate((node) => {
        node.scrollTop = 0
      })
      await settle(page)
      const session = await page.context().newCDPSession(page)
      const x = Math.round(box.x + box.width / 2)
      const y = Math.round(box.y + box.height - inset)
      // One swipe by touch events: Input.synthesizeScrollGesture sent a
      // touchstart and a touchend without a touchmove in Linux Chromium, so
      // nothing scrolled. The listener is added (awaited) before the swipe, and
      // the menu is closed only after the browser reports the scroll ended: a
      // swipe still ending while the menu closes cut the next one short.
      const flag = `scrollEnded${width}`
      await menu.evaluate((node, key) => {
        Object.assign(window, { [key]: false })
        node.addEventListener(
          'scrollend',
          () => Object.assign(window, { [key]: true }),
          { once: true },
        )
      }, flag)
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x, y }],
      })
      for (let step = 1; step <= 40; step++) {
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x, y: y - step * 15 }],
        })
      }
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      })
      await expect
        .poll(() =>
          page.evaluate((key) => Reflect.get(window, key) === true, flag),
        )
        .toBe(true)
      await expect
        .poll(() => menu.evaluate((node) => node.scrollTop + node.clientHeight))
        .toBe(await menu.evaluate((node) => node.scrollHeight))
      await session.detach()
    } else {
      await page.keyboard.press('End')
      await expect(logout).toBeFocused()
    }
    await expect(logout).toBeInViewport({ ratio: 1 })
    await expect
      .poll(() => menu.evaluate((node) => node.scrollTop))
      .toBeGreaterThan(0)
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(trigger).toBeFocused()
  }
})

test('[web-client/R36-S24] The last page control clears the phone bar during Tab and scroll-end activation', async ({
  page,
  playwright,
  baseURL,
  browserName,
  hasTouch,
}) => {
  await page.setViewportSize({ width: 360, height: 520 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  const nav = page.getByRole('navigation', { name: en.rail.label })
  const link = nav.getByRole('link', { name: en.rail.courses })
  const students = nav.getByRole('link', { name: en.rail.students })
  const profile = nav.getByRole('button', { name: en.header.profile })
  const reservation = () =>
    nav.evaluate((bar) => ({
      height: bar.getBoundingClientRect().height,
      scrollPadding: parseFloat(
        getComputedStyle(document.documentElement).scrollPaddingBottom,
      ),
    }))
  await expect(link).toBeVisible()
  await settle(page)
  const initial = (await reservation()).height
  const session =
    browserName === 'chromium'
      ? await page.context().newCDPSession(page)
      : undefined
  if (session) {
    await session.send('Emulation.setSafeAreaInsetsOverride', {
      insets: { bottom: 18 },
    })
    await expect.poll(reservation).toEqual({
      height: initial + 18,
      scrollPadding: initial + 18,
    })
  }
  await link.evaluate((node) => node.style.setProperty('font-size', '2rem'))
  await expect
    .poll(async () => (await reservation()).height)
    .toBeGreaterThan(initial + (session ? 18 : 0))
  await expect
    .poll(async () => {
      const { height, scrollPadding } = await reservation()
      return Math.abs(height - scrollPadding)
    })
    .toBeLessThan(0.01)
  await link.evaluate((node) => node.style.removeProperty('font-size'))
  if (session) {
    await session.send('Emulation.setSafeAreaInsetsOverride', { insets: {} })
    await session.detach()
  }
  await expect
    .poll(reservation)
    .toEqual({ height: initial, scrollPadding: initial })

  async function bottomOf(control: Locator) {
    const box = (await control.boundingBox())!
    return box.y + box.height
  }

  async function checkLastControl(
    last: Locator,
    previous: Locator,
    roleLinks: Locator[],
  ) {
    await expect(last).toBeVisible()
    const barTop = (await stableBox(nav)).y
    if (!hasTouch) {
      await last.evaluate((node, top) => {
        const bottom = node.getBoundingClientRect().bottom
        window.scrollBy(0, bottom - top - 14)
      }, barTop)
      expect(await bottomOf(last)).toBeGreaterThan(barTop)
      await previous.evaluate((node) => node.focus({ preventScroll: true }))
      await page.keyboard.press('Tab')
      await expect(last).toBeFocused()
      await expect.poll(() => bottomOf(last)).toBeLessThanOrEqual(barTop + 0.5)
      await page.keyboard.press('Tab')
      for (const roleLink of roleLinks) {
        await expect(roleLink).toBeFocused()
        await page.keyboard.press('Tab')
      }
      await expect(profile).toBeFocused()
    }
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    )
    await expect.poll(() => bottomOf(last)).toBeLessThanOrEqual(barTop + 0.5)
    await expect(last).toBeInViewport({ ratio: 1 })
    if (hasTouch) await last.tap()
    else await last.click()
  }

  await page.goto('/profile')
  await page
    .getByLabel(en.profile.currentPassword, { exact: true })
    .fill('teacher-pass-1')
  await page
    .getByLabel(en.profile.newPassword, { exact: true })
    .fill('teacher-pass-2')
  await page
    .getByLabel(en.profile.repeatPassword, { exact: true })
    .fill('teacher-pass-2')
  await checkLastControl(
    page.getByRole('button', { name: en.profile.changePassword }),
    page.getByRole('button', {
      name: en.ui.showPassword.replace('{{label}}', en.profile.repeatPassword),
    }),
    [link, students],
  )
  await expect(page.getByText(en.profile.passwordChanged)).toBeVisible()

  // the student's bar: Tab goes to Home, Homework, "More" and then Profile
  await actAsStudent(page)
  await page.goto('/profile')
  // the bar is as walked below only once the "Dictionary" entry has arrived
  await expect(nav.getByRole('button', { name: en.rail.more })).toBeVisible()
  await checkLastControl(
    page.getByRole('button', { name: en.profile.changePassword }),
    page.getByRole('button', {
      name: en.ui.showPassword.replace('{{label}}', en.profile.repeatPassword),
    }),
    [
      nav.getByRole('link', { name: en.rail.home, exact: true }),
      nav.getByRole('link', { name: en.rail.homework }),
      nav.getByRole('button', { name: en.rail.more }),
    ],
  )
  await page.unrouteAll({ behavior: 'ignoreErrors' })

  await page.context().clearCookies()
  await page.route('**/api/admin/teachers?*', (route) =>
    route.fulfill({
      json: pageOf(
        Array.from({ length: 8 }, (_, index) => ({
          id: String(index + 1),
          name: `Teacher ${index + 1}`,
          email: `teacher-${index + 1}@example.com`,
          role: 'TEACHER',
          timeZone: 'UTC',
          active: true,
          hasPassword: true,
        })),
      ),
    }),
  )
  await loginAsAdminInUi(page)
  const row = page.getByRole('table').locator('tbody').getByRole('row').last()
  await checkLastControl(
    row.getByRole('button', { name: en.adminTeachers.actions.deactivate }),
    row.getByRole('button', { name: en.adminTeachers.actions.resetLink }),
    [nav.getByRole('link')],
  )
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(
    dialog.getByRole('button', { name: en.adminTeachers.deactivate.confirm }),
  ).toBeInViewport()
})

test('[web-client/R36-S25] A keyboard focus outline leaves a visible gap from the current marker', async ({
  page,
  playwright,
  baseURL,
  isMobile,
}) => {
  test.skip(isMobile, 'Uses the desktop project keyboard at both widths')
  await loginWide(page, playwright, baseURL)
  const nav = page.getByRole('navigation', { name: en.rail.label })
  const markerWidth = await tokenOf(page, 'width', '--selection-bar-width')
  const accent = await tokenOf(page, 'color', '--color-accent')
  const ringWidth = parseFloat(
    await tokenOf(page, 'width', '--border-width-strong'),
  )
  const ringColour = await tokenOf(page, 'color', '--color-focus-ring')
  const current = nav.locator('[aria-current="page"]')

  async function tabTo(item: Locator) {
    await expect(item).toBeVisible()
    for (let step = 0; step < 20; step++) {
      if (await item.evaluate((node) => node === document.activeElement)) break
      await page.keyboard.press('Tab')
    }
    await expect(item).toBeFocused()
  }

  async function checkCurrent(phone: boolean, run: string) {
    // At rest the icon has no ring, so the ring is what marks focus.
    await expect(current.locator('svg').first(), run).toHaveCSS(
      'outline-style',
      'none',
    )
    await tabTo(current)
    await settle(page)
    const marker = await current.evaluate((node, phone) => {
      const style = getComputedStyle(node, '::before')
      return {
        focusVisible: node.matches(':focus-visible'),
        size: phone ? style.height : style.width,
        fill: style.backgroundColor,
      }
    }, phone)
    expect(marker.focusVisible, run).toBe(true)
    expect(marker.size, run).toBe(markerWidth)
    expect(marker.fill, run).toBe(accent)
    const ring = await iconRing(current)
    expect(ring, run).toMatchObject({
      itemOutline: 'rgba(0, 0, 0, 0)',
      style: 'solid',
      width: ringWidth,
      colour: ringColour,
      inside: true,
    })
    expect(ring.barGap, run).toBeGreaterThan(0)
    expect(ring.labelGap, run).toBeGreaterThan(0)
    if (ring.chevronGap !== null)
      expect(ring.chevronGap, run).toBeGreaterThan(0)
    return ring
  }

  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    for (const path of ['/teacher', '/profile']) {
      await page.goto(path)
      const ring = await checkCurrent(width === 360, `${path} at ${width}`)
      // Only Profile has a chevron for the ring to clear.
      expect(ring.chevronGap === null).toBe(path === '/teacher')
    }
  }

  await actAsStudent(page)
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/student/homework')
    await expect(current).toHaveText(en.rail.homework)
    await checkCurrent(width === 320, `Homework at ${width}`)
  }

  // Two lines at 320. "Homework" is one word and overflows instead of wrapping.
  const label = current.locator(':scope > span')
  await current.evaluate((node) => (node.style.fontSize = '1.625rem'))
  await label.evaluate((node) => (node.textContent = 'Home work'))
  expect(await lineCount(label)).toBe(2)
  const twoLines = await iconRing(current)
  expect(twoLines.style).toBe('solid')
  expect(twoLines.barGap).toBeGreaterThan(0)

  // An item that is not current keeps its ring around the whole item.
  await page.goto('/student/homework')
  const other = nav.getByRole('link', { name: en.rail.home, exact: true })
  await tabTo(other)
  await expect(other).toHaveCSS('outline-style', 'solid')
  await expect(other).toHaveCSS('outline-color', ringColour)
  await expect(other.locator('svg')).toHaveCSS('outline-style', 'none')
})

test('[web-client/R36-S26] Held press uses each layout fill and touch release leaves no hover', async ({
  page,
  playwright,
  baseURL,
  browserName,
  hasTouch,
}) => {
  await loginWide(page, playwright, baseURL)
  const tabPressed = await tokenOf(
    page,
    'background-color',
    '--color-tabbar-pressed',
  )
  expect(tabPressed).toBe('rgb(197, 215, 224)')
  const railPressed = await tokenOf(
    page,
    'background-color',
    '--color-neutral-background',
  )
  const surface = await tokenOf(page, 'background-color', '--color-surface')
  const sunken = await tokenOf(
    page,
    'background-color',
    '--color-surface-sunken',
  )
  const nav = page.getByRole('navigation', { name: en.rail.label })
  const link = nav.getByRole('link', { name: en.rail.courses })
  const trigger = nav.getByRole('button', { name: en.header.profile })
  const widths = hasTouch ? [360] : [1280, 360]
  const session =
    hasTouch && browserName === 'chromium'
      ? await page.context().newCDPSession(page)
      : undefined

  for (const width of widths) {
    const phone = width === 360
    await page.setViewportSize({ width, height: 800 })
    const modes = phone
      ? (['no-preference', 'reduce'] as const)
      : (['no-preference'] as const)
    for (const reducedMotion of modes) {
      await page.emulateMedia({ reducedMotion })
      const cases = [
        { path: phone ? '/teacher' : '/profile', item: link, current: phone },
        {
          path: phone ? '/profile' : '/teacher',
          item: trigger,
          current: phone,
        },
      ]
      if (phone && hasTouch) {
        cases.push({ path: '/teacher', item: trigger, current: false })
      }
      for (const { path, item, current } of cases) {
        await page.goto(path)
        await expect(item).toBeVisible()
        if (current) {
          await expect(item).toHaveAttribute('aria-current', 'page')
        } else {
          await expect(item).not.toHaveAttribute('aria-current', 'page')
        }
        const box = await stableBox(item)
        const x = Math.round(box.x + box.width / 2)
        const y = Math.round(box.y + box.height / 2)
        if (reducedMotion === 'reduce') {
          await expect(item).toHaveCSS('transition-duration', '0s')
        }

        if (session) {
          await session.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [{ x, y }],
          })
        } else if (!hasTouch) {
          await page.mouse.move(x, y)
          await page.mouse.down()
        }
        if (session || !hasTouch) {
          await expect(item).toHaveCSS(
            'background-color',
            phone ? tabPressed : railPressed,
          )
          expect(await item.boundingBox()).toEqual(box)
          if (current) {
            const marker = await item.evaluate((node) => {
              const style = getComputedStyle(node, '::before')
              return {
                size: style.height,
                fill: style.backgroundColor,
                visibility: style.visibility,
                opacity: style.opacity,
                generated: !['none', 'normal'].includes(style.content),
                display: style.display,
              }
            })
            expect(marker).toEqual({
              size: await tokenOf(page, 'width', '--selection-bar-width'),
              fill: await tokenOf(page, 'background-color', '--color-accent'),
              visibility: 'visible',
              opacity: '1',
              generated: true,
              display: 'block',
            })
          }
        }

        if (session) {
          await session.send('Input.dispatchTouchEvent', {
            type: 'touchEnd',
            touchPoints: [],
          })
        } else if (hasTouch) {
          await item.tap()
        } else {
          await page.mouse.up()
        }
        if (item === trigger) {
          await expect(item).toHaveAttribute('aria-expanded', 'true')
          await expect(item).toHaveCSS('background-color', sunken)
          await page.keyboard.press('Escape')
          if (phone) {
            await expect(item).toHaveAttribute('aria-expanded', 'false')
            await expect(item).toHaveCSS(
              'background-color',
              current ? surface : 'rgba(0, 0, 0, 0)',
            )
          }
        } else {
          await expect(page).toHaveURL(/\/teacher$/)
          await expect(item).toHaveCSS('background-color', surface)
        }
      }
    }
  }
  await session?.detach()
})

test('[web-client/R36-S5] Menu Tab follows the narrow document boundary in each direction', async ({
  page,
  playwright,
  baseURL,
  isMobile,
}) => {
  test.skip(isMobile, 'Uses the desktop project keyboard at 360 px')
  await page.setViewportSize({ width: 360, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await page.goto('/profile')
  const trigger = page.getByRole('button', { name: en.header.profile })
  const menu = page.getByRole('menu')

  await trigger.focus()
  await page.keyboard.press('Tab')
  const ordinaryTarget = await page.evaluateHandle(() => document.activeElement)
  await trigger.click()
  await expect(
    menu.getByRole('menuitem', { name: en.header.profile }),
  ).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(menu).toBeHidden()
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  const usedNativeTarget = await page.evaluate(
    (target) => document.activeElement === target,
    ordinaryTarget,
  )
  expect(usedNativeTarget).toBe(true)

  await trigger.click()
  await page.keyboard.press('Shift+Tab')
  await expect(menu).toBeHidden()
  await expect(page.getByRole('link', { name: en.rail.students })).toBeFocused()
})

test('[web-client/R36-S22] A long phone title wraps and the title band scrolls', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 400 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await page.evaluate(() => localStorage.setItem('teachdash.lang', 'ru'))
  await page.goto('/profile')

  const title = page.getByRole('heading', { name: ru.profile.title })
  const longTitle = 'Настройки вашего профиля и личного кабинета'
  // Use longer localized copy to exercise the wrap independently of current translations.
  await title.evaluate((node, text) => {
    node.textContent = text
  }, longTitle)

  const heading = page.getByRole('heading', { name: longTitle })
  await expect(heading).toHaveAttribute('tabindex', '-1')
  const band = heading.locator('../..')
  await settle(page)
  const headingWraps = await heading.evaluate(
    (node) => node.clientHeight > parseFloat(getComputedStyle(node).lineHeight),
  )
  expect(headingWraps).toBe(true)
  const headingFits = await heading.evaluate(
    (node) => node.scrollWidth <= node.clientWidth,
  )
  expect(headingFits).toBe(true)
  const nav = page.getByRole('navigation', { name: ru.rail.label })
  const before = await stableBox(band)
  const tabs = await stableBox(nav)
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await expect
    .poll(async () => (await band.boundingBox())!.y)
    .toBeLessThan(before.y)
  expect((await nav.boundingBox())!.y).toBe(tabs.y)
  expect(tabs.y + tabs.height).toBe(400)
  const scrollWidth = await page.evaluate(
    () => document.documentElement.scrollWidth,
  )
  expect(scrollWidth).toBe(360)
})

test('[web-client/R36-S13] At 360 px the main area is a size container named main', async ({
  page,
  playwright,
  baseURL,
  hasTouch,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await page.goto('/profile')
  await expect(
    page.getByRole('heading', { name: en.profile.title }),
  ).toBeVisible()
  const column = page.getByRole('main').locator('..')
  expect(
    await column.evaluate((node) => {
      const style = getComputedStyle(node)
      return { name: style.containerName, type: style.containerType }
    }),
  ).toEqual({ name: 'main', type: 'inline-size' })

  // the content keeps its width and its place at the left of the screen
  const main = await stableBox(page.getByRole('main'))
  const columnBox = await stableBox(column)
  expect(main.x).toBe(columnBox.x)
  expect(main.x).toBe(0)
  expect(main.width).toBe(columnBox.width)
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true)

  const nav = page.getByRole('navigation', { name: en.rail.label })
  const trigger = nav.getByRole('button', { name: en.header.profile })
  const menu = page.getByRole('menu')
  await trigger.click()
  await expect(menu).toBeVisible()
  const inset = parseFloat(await tokenOf(page, 'padding-top', '--space-inline'))
  const viewportWidth = await page.evaluate(
    () => document.documentElement.clientWidth,
  )
  const bar = await stableBox(nav)
  const menuBox = await stableBox(menu)
  const triggerBox = await stableBox(trigger)
  expect(menuBox.x + menuBox.width).toBeCloseTo(
    Math.min(triggerBox.x + triggerBox.width, viewportWidth - inset),
  )
  expect(menuBox.y).toBeGreaterThanOrEqual(inset)
  expect(menuBox.y + menuBox.height).toBeLessThanOrEqual(bar.y)
  await page.keyboard.press('Escape')

  if (!hasTouch) {
    const back = page.getByRole('button', {
      name: `${en.titleBar.back}: ${en.rail.courses}`,
    })
    await back.hover()
    const tooltip = page.locator('span[aria-hidden="true"]').filter({
      hasText: new RegExp(`^${en.titleBar.back}$`),
    })
    await expect(tooltip).toBeVisible()
    const backBox = await stableBox(back)
    const tooltipBox = await stableBox(tooltip)
    expect(tooltipBox.x).toBeGreaterThanOrEqual(inset)
    expect(tooltipBox.x + tooltipBox.width).toBeLessThanOrEqual(
      viewportWidth - inset,
    )
    const gap = Math.max(
      tooltipBox.x - (backBox.x + backBox.width),
      backBox.x - (tooltipBox.x + tooltipBox.width),
      tooltipBox.y - (backBox.y + backBox.height),
      backBox.y - (tooltipBox.y + tooltipBox.height),
    )
    expect(gap).toBeGreaterThan(0)
  }
})

test('[web-client/R36-S19] Below 64rem the loaded count and Add teacher follow the title band', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  const { name, email } = await createTeacher(
    request,
    'Phone title band teacher',
  )
  await loginAsAdminInUi(page)
  const main = page.getByRole('main')
  const table = main.getByRole('table')
  for (const [language, copy] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    await page.evaluate(
      (code) => localStorage.setItem('teachdash.lang', code),
      language,
    )
    await page.goto(`/admin?q=${encodeURIComponent(email)}`)
    const title = main.getByRole('heading', {
      level: 1,
      name: copy.rail.teachers,
    })
    const band = title.locator('../..')
    const rest = band.locator('xpath=following-sibling::div[1]')
    const count = rest.locator(':scope > span')
    const action = rest.getByRole('button', { name: copy.adminTeachers.add })
    await expect(title).toHaveCount(1)
    await expect(
      page.getByRole('button', { name: copy.adminTeachers.add }),
    ).toHaveCount(1)
    await expect(band).toHaveCSS(
      'background-color',
      await tokenOf(page, 'background-color', '--color-rail'),
    )
    await expect(count).toHaveText(/\d/)
    await expect(count).toHaveCSS(
      'color',
      await tokenOf(page, 'color', '--color-text-muted'),
    )
    const rowName = table.getByText(name, { exact: true }).first()
    await expect(rowName).toBeVisible()

    const titleBox = await stableBox(title)
    const bandBox = await stableBox(band)
    const countBox = await stableBox(count)
    const actionBox = await stableBox(action)
    const tableBox = await stableBox(table)
    const rowNameBox = await stableBox(rowName)
    expect(countBox.y).toBeGreaterThanOrEqual(bandBox.y + bandBox.height)
    expect(actionBox.y).toBeGreaterThanOrEqual(bandBox.y + bandBox.height)
    expect(actionBox.y).toBeLessThan(countBox.y + countBox.height)
    expect(actionBox.y + actionBox.height).toBeLessThanOrEqual(tableBox.y)
    const gutter = await tokenOf(page, 'padding-left', '--space-group')
    const mainBox = await stableBox(main)
    expect(`${countBox.x - mainBox.x}px`).toBe(gutter)
    expect(countBox.x).toBeCloseTo(titleBox.x)
    await expect(rowName.locator('xpath=ancestor::tr[1]')).toHaveCSS(
      'padding-inline-start',
      gutter,
    )
    // The native table cell can add its 1px padding to the row's gutter.
    expect(Math.abs(countBox.x - rowNameBox.x)).toBeLessThanOrEqual(1)

    if (language === 'ru') {
      const longLabel =
        'Добавить нового учителя и отправить ему первую ссылку-приглашение'
      // Exercise wrapping in the real signed-in header with longer localized copy.
      await action.evaluate((node, label) => {
        const text = Array.from(node.childNodes).find(
          (child) => child.nodeType === Node.TEXT_NODE,
        )
        if (text) text.textContent = label
      }, longLabel)
      const wrapped = rest.getByRole('button', { name: longLabel })
      await expect(wrapped).toBeVisible()
      const placed = await stableBox(wrapped)
      const wrappedCount = await stableBox(count)
      expect(placed.y).toBeGreaterThanOrEqual(
        wrappedCount.y + wrappedCount.height,
      )
      expect(placed.x).toBeCloseTo(wrappedCount.x)
      await settle(page)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(360)
    }

    await rest.getByRole('button').click()
    await expect(
      page.getByRole('dialog', { name: copy.adminTeachers.create.title }),
    ).toBeVisible()
  }
})

test('[web-client/R36-S3] Courses and Students are current on their own routes only', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  const nav = page.getByRole('navigation', { name: en.rail.label })
  const courses = nav.getByRole('link', { name: en.rail.courses })
  const students = nav.getByRole('link', { name: en.rail.students })
  const profile = nav.getByRole('button', { name: en.header.profile })
  for (const [path, current] of [
    ['/teacher', courses],
    ['/teacher/courses/c1/lessons/l1', courses],
    ['/teacher/students', students],
    ['/profile', profile],
  ] as const) {
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto(path)
      await expect(current).toHaveAttribute('aria-current', 'page')
      await expect(nav.locator('[aria-current]')).toHaveCount(1)
    }
  }
  // the accent bar marks the current item (the top edge below 64rem)
  await page.goto('/teacher/students')
  const bar = await tokenOf(page, 'width', '--selection-bar-width')
  await expect
    .poll(() =>
      students.evaluate((n) => getComputedStyle(n, '::before').height),
    )
    .toBe(bar)
})

test('[web-client/R36-S26] A touch press on Courses does not fill Students', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await page.goto('/teacher/students')
  const nav = page.getByRole('navigation', { name: en.rail.label })
  const courses = nav.getByRole('link', { name: en.rail.courses })
  const students = nav.getByRole('link', { name: en.rail.students })
  const pressed = await tokenOf(
    page,
    'background-color',
    '--color-tabbar-pressed',
  )
  const fill = (item: Locator) =>
    item.evaluate((node) => getComputedStyle(node).backgroundColor)
  const touch = (type: string) =>
    courses.evaluate(
      (node, kind) =>
        node.dispatchEvent(
          new PointerEvent(kind, {
            bubbles: true,
            pointerType: 'touch',
            isPrimary: true,
          }),
        ),
      type,
    )
  await expect(courses).toBeVisible()
  await page.mouse.move(0, 0)
  const before = await fill(students)
  await touch('pointerdown')
  await expect.poll(() => fill(courses)).toBe(pressed)
  expect(await fill(students)).toBe(before)
  await touch('pointerup')
  await expect.poll(() => fill(courses)).not.toBe(pressed)
})

test("[web-client/R36-S26] A touch press on the student's cabinet link does not fill Homework or More", async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await actAsStudent(page)
  await page.goto('/student/teachers')
  const nav = page.getByRole('navigation', { name: en.rail.label })
  const cabinet = nav.getByRole('link', { name: en.rail.home, exact: true })
  const homework = nav.getByRole('link', { name: en.rail.homework })
  const more = nav.getByRole('button', { name: en.rail.more })
  const pressed = await tokenOf(
    page,
    'background-color',
    '--color-tabbar-pressed',
  )
  const fill = (item: Locator) =>
    item.evaluate((node) => getComputedStyle(node).backgroundColor)
  const touch = (type: string) =>
    cabinet.evaluate(
      (node, kind) =>
        node.dispatchEvent(
          new PointerEvent(kind, {
            bubbles: true,
            pointerType: 'touch',
            isPrimary: true,
          }),
        ),
      type,
    )
  await expect(cabinet).toBeVisible()
  await page.mouse.move(0, 0)
  const beforeHomework = await fill(homework)
  const before = await fill(more)
  await touch('pointerdown')
  await expect.poll(() => fill(cabinet)).toBe(pressed)
  expect(await fill(homework)).toBe(beforeHomework)
  expect(await fill(more)).toBe(before)
  await touch('pointerup')
  await expect.poll(() => fill(cabinet)).not.toBe(pressed)
})

test('[web-client/R36-S30] The busy Log out item is dimmed, keeps its focus look and takes no press', async ({
  page,
  playwright,
  baseURL,
}) => {
  await loginWide(page, playwright, baseURL)
  const hold = await holdRequest(page, '**/api/auth/logout', 'POST')
  let sent = 0
  page.on('request', (request) => {
    if (request.url().endsWith('/api/auth/logout')) sent += 1
  })
  const profile = page.getByRole('button', { name: en.header.profile })
  await profile.click()
  await page.getByRole('menuitem', { name: en.header.logout }).click()

  for (const size of [
    { width: 1280, height: 800 },
    { width: 360, height: 740 },
  ]) {
    await page.setViewportSize(size)
    await profile.click()
    const busy = page.getByRole('menuitem', { name: en.header.loggingOut })
    await page.keyboard.press('End')
    await expect(busy).toBeFocused()

    const dimmed = await tokenOf(page, 'opacity', '--opacity-disabled')
    await expect(busy).toHaveCSS('opacity', '1')
    await expect(busy.locator('svg')).toHaveCSS('opacity', dimmed)
    await expect(busy.locator('span')).toHaveCSS('opacity', dimmed)
    await expect(busy).toHaveCSS('cursor', 'not-allowed')
    await expect(busy).toHaveCSS('outline-style', 'solid')
    const sunken = await tokenOf(
      page,
      'background-color',
      '--color-surface-sunken',
    )
    await busy.hover()
    await page.mouse.down()
    await expect(busy).toHaveCSS('background-color', sunken)
    await page.mouse.up()
    await expect(busy).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(profile).toBeFocused()
  }
  expect(sent).toBe(1)
  hold.release()
  await hold.stop()
})

test('[web-client/R35-S7] The busy Log out item is filled only with keyboard focus and a pointer on it takes no fill away', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(
    !(await page.evaluate(() => matchMedia('(hover: hover)').matches)),
    'Requires mouse hover',
  )
  await loginWide(page, playwright, baseURL)
  const hold = await holdRequest(page, '**/api/auth/logout', 'POST')
  const profile = page.getByRole('button', { name: en.header.profile })
  await profile.click()
  await page.getByRole('menuitem', { name: en.header.logout }).click()
  await profile.click()

  const items = page.getByRole('menu').locator('[role^="menuitem"]')
  const busy = page.getByRole('menuitem', { name: en.header.loggingOut })
  const first = items.first()
  const sunken = await tokenOf(
    page,
    'background-color',
    '--color-surface-sunken',
  )
  const none = 'rgba(0, 0, 0, 0)'
  // the script focus of a pointer open fills nothing
  await expect(first).toBeFocused()
  await expect(first).toHaveCSS('background-color', none)

  await page.keyboard.press('End')
  await expect(busy).toBeFocused()
  await expect(busy).toHaveCSS('background-color', sunken)

  await page.keyboard.press('Home')
  await expect(first).toBeFocused()
  await expect(first).toHaveCSS('background-color', sunken)
  await expect(busy).toHaveCSS('background-color', none)

  // the pointer rests on the busy item: the focused item keeps its fill
  await busy.hover()
  await expect(first).toHaveCSS('background-color', sunken)
  await expect(busy).toHaveCSS('background-color', none)

  await page.keyboard.press('End')
  await expect(busy).toBeFocused()
  await expect(busy).toHaveCSS('background-color', sunken)
  await expect(first).toHaveCSS('background-color', none)
  hold.release()
  await hold.stop()
})
