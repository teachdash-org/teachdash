import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { mountRail } from './fixtures/mountRail'
import { iconRing, settle, stableBox } from './layout'

const HEIGHT = 640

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

function bar(page: Page, copy = en) {
  const nav = page.getByRole('navigation', { name: copy.rail.label })
  return {
    nav,
    first: nav.getByRole('link', { name: copy.rail.teachers }),
    second: nav.getByRole('link', { name: copy.rail.students }),
    more: nav.getByRole('button', { name: copy.rail.more }),
    profile: nav.getByRole('button', { name: copy.header.profile }),
  }
}

// The current-page marker of an item and, when it has keyboard focus, its ring.
function marks(item: Locator) {
  return item.evaluate((node) => {
    const style = getComputedStyle(node)
    const marker = getComputedStyle(node, '::before')
    const box = node.getBoundingClientRect()
    const icon = node.querySelector('svg')!
    return {
      current: node.getAttribute('aria-current'),
      hasMarker: !['none', 'normal'].includes(marker.content),
      markerWidth: marker.width,
      markerHeight: marker.height,
      markerTop: marker.top,
      markerLeft: marker.left,
      markerFill: marker.backgroundColor,
      weight: style.fontWeight,
      iconColour: getComputedStyle(icon).color,
      iconInset: icon.getBoundingClientRect().left - box.left,
      focusVisible: node.matches(':focus-visible'),
      // How far inside the edge the ring starts, and how wide it is.
      ringInset: -parseFloat(style.outlineOffset),
      ringWidth: parseFloat(style.outlineWidth),
    }
  })
}

for (const [lang, copy] of [
  ['en', en],
  ['ru', ru],
] as const) {
  for (const width of [360, 320]) {
    test(`[web-client/R47-S5] Four columns fit ${width} px in ${lang}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: HEIGHT })
      await mountRail(page, { lang })
      const { nav, first, second, more, profile } = bar(page, copy)
      const items = [first, second, more, profile]
      await expect(nav).toHaveAttribute('data-columns', '4')
      expect(await nav.locator(':scope > a, :scope > button').count()).toBe(4)

      const boxes = []
      for (const item of items) boxes.push(await stableBox(item))
      for (const box of boxes) {
        expect(Math.abs(box.width - width / 4)).toBeLessThanOrEqual(0.5)
        expect(box.y).toBe(boxes[0].y)
        expect(box.height).toBe(boxes[0].height)
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(width + 0.5)
        expect(box.y + box.height).toBeLessThanOrEqual(HEIGHT)
      }
      expect(boxes.map((box) => box.x)).toEqual(
        boxes.map((box) => box.x).sort((a, b) => a - b),
      )

      // Every label is shown in full: each line of it lies inside its own item, and nothing
      // is cut off by an ellipsis or a clipped overflow.
      const labels = [
        copy.rail.teachers,
        copy.rail.students,
        copy.rail.more,
        copy.header.profile,
      ]
      for (const [index, item] of items.entries()) {
        const word = item.locator(':scope > span:last-child')
        await expect(word).toHaveText(labels[index])
        await expect(word).toBeVisible()
        const fit = await word.evaluate((node) => {
          const range = document.createRange()
          range.selectNodeContents(node)
          const lines = Array.from(range.getClientRects())
          const box = node.parentElement!.getBoundingClientRect()
          const style = getComputedStyle(node.parentElement!)
          return {
            inside: lines.every(
              (line) =>
                line.left >= box.left - 0.5 &&
                line.right <= box.right + 0.5 &&
                line.top >= box.top - 0.5 &&
                line.bottom <= box.bottom + 0.5,
            ),
            overflow: style.overflow,
            textOverflow: style.textOverflow,
          }
        })
        expect(fit).toEqual({
          inside: true,
          overflow: 'visible',
          textOverflow: 'clip',
        })
      }

      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      ).toBe(0)
    })
  }
}

test('[web-client/R47-S2] Tab moves through the four controls in order', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Uses the desktop project keyboard at 360 px')
  await page.setViewportSize({ width: 360, height: HEIGHT })
  await mountRail(page)
  const { first, second, more, profile } = bar(page)
  for (const item of [first, second, more, profile]) {
    await page.keyboard.press('Tab')
    await expect(item).toBeFocused()
  }
})

for (const width of [360, 320]) {
  test(`[web-client/R48-S1] More opens a menu above the bar at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: HEIGHT })
    await mountRail(page)
    const { nav, more } = bar(page)
    const menu = page.getByRole('menu', { name: en.rail.more })
    const sunken = await tokenOf(
      page,
      'background-color',
      '--color-surface-sunken',
    )
    const inset = parseFloat(await tokenOf(page, 'width', '--space-inline'))

    // No chevron beside the icon, and no tooltip on hover or focus.
    await expect(more.locator('svg')).toHaveCount(1)
    await expect(more).not.toHaveAttribute('title')
    await more.hover()
    // Past `--tooltip-delay`.
    await page.waitForTimeout(600)
    await expect(
      page.getByText(en.rail.more, { exact: true }).filter({ visible: true }),
    ).toHaveCount(1)

    for (const activation of ['click', 'Enter', 'Space']) {
      await expect(more).toHaveAttribute('aria-haspopup', 'menu')
      await expect(more).toHaveAttribute('aria-expanded', 'false')
      if (activation === 'click') await more.click()
      else await more.press(activation)

      await expect(menu).toBeVisible()
      await expect(more).toHaveAttribute('aria-expanded', 'true')
      await expect(more).toHaveAttribute(
        'aria-controls',
        (await menu.getAttribute('id'))!,
      )
      await expect(more).toHaveCSS('background-color', sunken)
      const box = await stableBox(menu)
      const barBox = await stableBox(nav)
      expect(box.y + box.height).toBeLessThanOrEqual(barBox.y)
      expect(box.y).toBeGreaterThanOrEqual(inset)
      expect(box.x).toBeGreaterThanOrEqual(inset)
      expect(box.x + box.width).toBeLessThanOrEqual(width - inset)

      await page.keyboard.press('Escape')
      await expect(menu).toBeHidden()
    }
  })
}

test('[web-client/R48-S3] Enter and Space on a link in the menu navigate without a reload', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Uses the desktop project keyboard at 360 px')
  await page.setViewportSize({ width: 360, height: HEIGHT })
  for (const key of ['Enter', 'Space']) {
    await mountRail(page)
    await page.evaluate(() => document.body.setAttribute('data-kept', ''))
    const { more } = bar(page)
    await more.press('Enter')
    await page.keyboard.press('ArrowDown')
    const target = page.getByRole('menuitem', { name: en.rail.courses })
    await expect(target).toBeFocused()

    await page.keyboard.press(key)

    await expect(page.locator('main')).toHaveAttribute('data-path', '/four')
    await expect(page.getByRole('menu')).toBeHidden()
    await expect(more).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('body')).toHaveAttribute('data-kept')
  }
})

for (const path of ['/four', '/four/nested']) {
  test(`[web-client/R48-S7] More and its link are marked on ${path}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: HEIGHT })
    await mountRail(page, { lang: 'ru', path })
    const { first, second, more, profile } = bar(page, ru)
    const markerSize = await tokenOf(page, 'width', '--selection-bar-width')
    const accent = await tokenOf(page, 'color', '--color-accent')
    const surface = await tokenOf(page, 'background-color', '--color-surface')
    const strong = '600'

    await expect(more).toHaveCSS('background-color', surface)
    const barMark = {
      current: 'page',
      hasMarker: true,
      markerHeight: markerSize,
      markerTop: '0px',
      markerFill: accent,
      weight: strong,
      iconColour: accent,
    }
    expect(await marks(more)).toMatchObject(barMark)

    await more.click()
    const menu = page.getByRole('menu')
    await expect(menu).toBeVisible()
    // Still marked while its menu is open.
    expect(await marks(more)).toMatchObject(barMark)
    const current = menu.getByRole('menuitem', { name: ru.rail.courses })
    expect(await marks(current)).toMatchObject({
      current: 'page',
      hasMarker: true,
      markerWidth: markerSize,
      markerLeft: '0px',
      markerFill: accent,
      weight: strong,
      iconColour: accent,
    })

    for (const other of [
      first,
      second,
      profile,
      menu.getByRole('menuitem', { name: ru.rail.home }),
      menu.getByRole('menuitem', { name: ru.lessons.tableLabel }),
    ]) {
      const mark = await marks(other)
      expect(mark.current).toBeNull()
      expect(mark.hasMarker).toBe(false)
      expect(mark.iconColour).not.toBe(accent)
    }
  })
}

test('[web-client/R48-S7] The focus rings stay apart from the current bars', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Uses the desktop project keyboard at 320 px')
  await page.setViewportSize({ width: 320, height: HEIGHT })
  await mountRail(page, { lang: 'ru', path: '/four' })
  const { more } = bar(page, ru)
  const markerSize = parseFloat(
    await tokenOf(page, 'width', '--selection-bar-width'),
  )

  // At rest the icon has no ring, so the ring is what marks focus.
  await expect(more.locator('svg').first()).toHaveCSS('outline-style', 'none')
  for (let step = 0; step < 3; step++) await page.keyboard.press('Tab')
  await expect(more).toBeFocused()
  const onMore = await marks(more)
  expect(onMore.focusVisible).toBe(true)
  expect(onMore.hasMarker).toBe(true)
  await settle(page)
  const ring = await iconRing(more)
  expect(ring).toMatchObject({
    itemOutline: 'rgba(0, 0, 0, 0)',
    style: 'solid',
    width: parseFloat(await tokenOf(page, 'width', '--border-width-strong')),
    colour: await tokenOf(page, 'color', '--color-focus-ring'),
    inside: true,
  })
  expect(ring.barGap).toBeGreaterThan(0)
  expect(ring.labelGap).toBeGreaterThan(0)

  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  const current = page.getByRole('menuitem', { name: ru.rail.courses })
  await expect(current).toBeFocused()
  await settle(page)
  const onLink = await marks(current)
  expect(onLink.focusVisible).toBe(true)
  expect(onLink.hasMarker).toBe(true)
  expect(onLink.ringWidth).toBeGreaterThan(0)
  expect(onLink.ringInset - onLink.ringWidth).toBeGreaterThan(markerSize)
  // Nor does the ring run into the icon.
  expect(onLink.ringInset).toBeLessThanOrEqual(onLink.iconInset)
})

test('[web-client/R48-S7] Neither More nor its links are current elsewhere', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: HEIGHT })
  for (const path of ['/one', '/profile']) {
    await mountRail(page, { path })
    const { more } = bar(page)
    await more.click()
    await expect(page.getByRole('menu')).toBeVisible()
    await expect(more).not.toHaveAttribute('aria-current')
    expect((await marks(more)).hasMarker).toBe(false)
    await expect(page.getByRole('menu').locator('[aria-current]')).toHaveCount(
      0,
    )
  }
})

test.describe('with a touch primary input', () => {
  test.use({ hasTouch: true })

  test('[web-client/R48-S8] A held press fills only the pressed button', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Holds a touch through the CDP')
    await page.setViewportSize({ width: 360, height: HEIGHT })
    const session = await page.context().newCDPSession(page)

    for (const [held, path] of [
      ['profile', '/one'],
      ['more', '/one'],
      ['more', '/four'],
    ] as const) {
      await mountRail(page, { path })
      const items = bar(page)
      const pressed = await tokenOf(
        page,
        'background-color',
        '--color-tabbar-pressed',
      )
      const surface = await tokenOf(page, 'background-color', '--color-surface')
      const sunken = await tokenOf(
        page,
        'background-color',
        '--color-surface-sunken',
      )
      const item = items[held]
      const box = await stableBox(item)

      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
      })
      await expect(item).toHaveCSS('background-color', pressed)
      for (const name of ['first', 'second', 'more', 'profile'] as const) {
        if (name === held) continue
        await expect(items[name]).not.toHaveCSS('background-color', pressed)
      }
      if (path === '/four') {
        const mark = await marks(item)
        expect(mark.hasMarker).toBe(true)
        expect(mark.markerHeight).toBe(
          await tokenOf(page, 'width', '--selection-bar-width'),
        )
        expect(mark.markerFill).toBe(
          await tokenOf(page, 'color', '--color-accent'),
        )
      }

      await session.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      })
      // The release is a tap: it opens the menu, and closing it leaves the resting look.
      await expect(item).toHaveAttribute('aria-expanded', 'true')
      await expect(item).toHaveCSS('background-color', sunken)
      await page.keyboard.press('Escape')
      await expect(item).toHaveCSS(
        'background-color',
        path === '/four' ? surface : 'rgba(0, 0, 0, 0)',
      )
    }
    await session.detach()
  })
})
