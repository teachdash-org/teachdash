import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  defaultCourses,
  defaultRows,
  defaultStudents,
  mountDataTable,
} from './fixtures/mountDataTable'
import { settle, stableBox } from './layout'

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

async function px(page: Page, token: string) {
  return parseFloat(await tokenOf(page, 'margin-top', token))
}

// The y of the text baseline of an element's first line, from an empty inline-block placed
// on it (its bottom edge sits on the baseline).
async function baselineOf(page: Page, selector: string) {
  await settle(page)
  return page.evaluate((query) => {
    const node = document.querySelector(query)!
    const probe = document.createElement('span')
    probe.style.display = 'inline-block'
    node.append(probe)
    const bottom = probe.getBoundingClientRect().bottom
    probe.remove()
    return bottom
  }, selector)
}

function box(locator: ReturnType<Page['locator']>) {
  return stableBox(locator)
}

test.describe('Data table fixture', () => {
  test('The fixture mounts with the real styles and no CSP change', async ({
    page,
  }) => {
    await mountDataTable(page)
    await expect(page.getByRole('table', { name: 'Teachers' })).toBeVisible()
    await expect(
      page.getByRole('heading', { level: 1, name: 'Teachers' }),
    ).toBeVisible()
    // The size comes from `Title.module.css` and `tokens.css`, so both are loaded.
    const size = await page
      .getByRole('heading', { level: 1 })
      .evaluate((node) => getComputedStyle(node).fontSize)
    expect(size).toBe(await tokenOf(page, 'font-size', '--text-title'))
    expect(await page.evaluate(() => document.documentElement.lang)).toBe('en')
    expect(
      await page.evaluate(
        () => !!document.querySelector('meta[name=viewport]'),
      ),
    ).toBe(true)
  })
})

test.describe('Data table styles', () => {
  test('Row actions keep no top margin whatever order the styles load in', async ({
    page,
  }) => {
    await mountDataTable(page)
    const spaced = page.locator('tbody td:last-child > div').first()
    const row = page.locator('tbody tr').first()
    const height = (await box(row)).height
    const spacedClass = await spaced.evaluate((node) => node.classList[0])
    // The button row's own margin, loaded after the table's styles.
    await page.addStyleTag({
      content: `.${spacedClass} { margin-block-start: var(--space-block); }`,
    })
    await expect(spaced).toHaveCSS('margin-top', '0px')
    expect((await box(row)).height).toBe(height)
  })

  test('A table without regularNames keeps the strong names', async ({
    page,
  }) => {
    await mountDataTable(page)
    await expect(page.getByText('Anna Smith', { exact: true })).toHaveCSS(
      'font-weight',
      '600',
    )
  })
})

test.describe('Page header, wide', () => {
  test.skip(({ isMobile }) => isMobile, 'Wide runs set their own viewport')

  for (const width of [1280, 1920]) {
    test(`[web-client/R42-S2] The header lines up with the table and is capped at ${width} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      await mountDataTable(page)
      const title = page.getByRole('heading', { level: 1 })
      const count = page.getByText('12', { exact: true })
      const action = page.getByRole('button', { name: 'Add teacher' })
      const firstCell = page.getByRole('cell').first()

      const titleBox = await box(title)
      const countBox = await box(count)
      const actionBox = await box(action)
      const rail = await px(page, '--rail-width')
      const gutter = await px(page, '--space-page')
      const cap = await px(page, '--list-width')

      // The title and the count share a line, the count after the title.
      expect(countBox.x).toBeGreaterThanOrEqual(titleBox.x + titleBox.width)
      expect(countBox.y).toBeLessThan(titleBox.y + titleBox.height)
      expect(countBox.y + countBox.height).toBeGreaterThan(titleBox.y)
      expect(
        Math.abs(
          (await baselineOf(page, 'h1')) -
            (await baselineOf(page, 'h1 + div > span')),
        ),
      ).toBeLessThanOrEqual(1)

      // The action is at the right end and centred on the title.
      expect(actionBox.x).toBeGreaterThan(countBox.x + countBox.width)
      expect(
        Math.abs(
          actionBox.y +
            actionBox.height / 2 -
            (titleBox.y + titleBox.height / 2),
        ),
      ).toBeLessThanOrEqual(1)

      // The same left edge as the table, and the cap.
      expect(titleBox.x).toBeCloseTo((await box(firstCell)).x, 0)
      expect(titleBox.x).toBeCloseTo(rail + gutter, 0)
      const right = actionBox.x + actionBox.width
      expect(right - titleBox.x).toBeLessThanOrEqual(cap + 0.5)
      if (width === 1920) {
        expect(right - titleBox.x).toBeCloseTo(cap, 0)
      } else {
        expect(right).toBeCloseTo(width - gutter, 0)
      }

      // The count is muted and in base-size type.
      const countStyle = await count.evaluate((node) => {
        const style = getComputedStyle(node)
        return { color: style.color, size: style.fontSize }
      })
      expect(countStyle.color).toBe(
        await tokenOf(page, 'color', '--color-text-muted'),
      )
      expect(countStyle.size).toBe(
        await tokenOf(page, 'font-size', '--text-base'),
      )

      // The strut has empty alternative text: nothing for a screen reader.
      expect(
        await page
          .locator('h1 + div')
          .evaluate((node) => getComputedStyle(node, '::before').content),
      ).toBe('"\u200b" / ""')
    })
  }

  test('[web-client/R42-S2] A title that leaves no room moves the action to the next line at 1024 px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 800 })
    await mountDataTable(page)
    const title = page.getByRole('heading', { level: 1 })
    const count = page.getByText('12', { exact: true })
    const action = page.getByRole('button', { name: 'Add teacher' })
    const before = await box(action)

    // A title of a fixed width, 80 px narrower than the header's content box, whatever the
    // fonts: less than the action's own width is left beside it.
    await title.evaluate((node) => {
      const header = node.parentElement!
      const style = getComputedStyle(header)
      const content =
        header.clientWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight)
      const block = document.createElement('span')
      block.style.display = 'inline-block'
      block.style.width = `${content - 80}px`
      block.textContent = 'Teachers'
      node.replaceChildren(block)
    })
    expect(before.width).toBeGreaterThan(80)

    const titleBox = await box(title)
    const countBox = await box(count)
    const actionBox = await box(action)
    // The action is not narrowed, its label is on one line.
    expect(actionBox.width).toBeCloseTo(before.width, 0)
    expect(
      await action.evaluate((node) => {
        const range = document.createRange()
        const text = [...node.childNodes].find(
          (child) => child.nodeType === Node.TEXT_NODE,
        )!
        range.selectNodeContents(text)
        return new Set(
          [...range.getClientRects()].map((r) => Math.round(r.top)),
        ).size
      }),
    ).toBe(1)
    // Below the title with a gap, still at the right end of the header.
    expect(actionBox.y - (titleBox.y + titleBox.height)).toBeGreaterThanOrEqual(
      4,
    )
    expect(actionBox.x + actionBox.width).toBeCloseTo(
      before.x + before.width,
      0,
    )
    // The count moved with it, to the title's left edge.
    expect(countBox.y).toBeGreaterThanOrEqual(titleBox.y + titleBox.height)
    expect(countBox.x).toBeCloseTo(titleBox.x, 0)
    // The wrapped header still lines up with the table.
    expect(titleBox.x).toBeCloseTo(
      (await box(page.getByRole('cell').first())).x,
      0,
    )
  })
})

test.describe('Page header, below 64rem', () => {
  const longEn = 'Add a new teacher and send them a first invitation link'
  const longRu =
    'Добавить нового учителя и отправить ему первую ссылку-приглашение'
  const cases = [
    {
      name: '360 short',
      width: 360,
      lang: 'en',
      action: 'Add teacher',
      wraps: false,
    },
    {
      name: '360 long en',
      width: 360,
      lang: 'en',
      action: longEn,
      wraps: true,
    },
    {
      name: '360 long ru',
      width: 360,
      lang: 'ru',
      action: longRu,
      wraps: true,
    },
    {
      name: '600 short',
      width: 600,
      lang: 'en',
      action: 'Add teacher',
      wraps: false,
    },
  ] as const

  for (const { name, width, lang, action, wraps } of cases) {
    test(`[web-client/R42-S3] The h1 keeps its line and the action ${wraps ? 'wraps' : 'stays on the count line'} (${name})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      await mountDataTable(page, { lang, action })
      const title = page.getByRole('heading', { level: 1 })
      const count = page.getByText('12', { exact: true })
      const button = page.getByRole('button', { name: action })
      await expect(title).toBeVisible()

      const titleBox = await box(title)
      const countBox = await box(count)
      const actionBox = await box(button)
      // The h1 is on its own line, above the count.
      expect(titleBox.y + titleBox.height).toBeLessThanOrEqual(countBox.y)
      // It keeps its text width, so its focus ring hugs the text (R36-S9).
      const textWidth = await title.evaluate((node) => {
        const range = document.createRange()
        range.selectNodeContents(node)
        return range.getBoundingClientRect().width
      })
      expect(titleBox.width).toBeLessThanOrEqual(textWidth + 1)
      // One row gap, not two, between the h1 and the line that follows (the line is as tall
      // as its tallest item, and the count is centred in it).
      const gap = await px(page, '--space-inline')
      const lineTop = wraps ? countBox.y : Math.min(countBox.y, actionBox.y)
      expect(lineTop - (titleBox.y + titleBox.height)).toBeCloseTo(gap, 0)
      if (wraps) {
        expect(actionBox.y).toBeGreaterThanOrEqual(countBox.y + countBox.height)
      } else {
        expect(actionBox.y).toBeLessThan(countBox.y + countBox.height)
        expect(actionBox.x).toBeGreaterThanOrEqual(countBox.x + countBox.width)
        // The count and the action are centred on each other, not on the icon's baseline.
        expect(countBox.y + countBox.height / 2).toBeCloseTo(
          actionBox.y + actionBox.height / 2,
          0,
        )
      }

      // The same left edge as the rows' text, one group space from the column edge.
      const group = await px(page, '--space-group')
      const rowText = page.getByRole('cell').first()
      expect(titleBox.x).toBeCloseTo(group, 0)
      expect((await box(rowText)).x).toBeCloseTo(group, 0)

      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true)
    })
  }
})

test('[web-client/R42-S4] A title without the new option keeps its bottom margin', async ({
  page,
}) => {
  await mountDataTable(page, { plainTitle: true })
  const block = await tokenOf(page, 'margin-top', '--space-block')
  const plain = page.locator('[data-plain-title] h1')
  const inHeader = page.locator('main > div:not([data-plain-title]) > h1')
  const header = page.locator('main > div:not([data-plain-title])').first()

  expect(
    await plain.evaluate((node) => getComputedStyle(node).marginBottom),
  ).toBe(block)
  expect(
    await inHeader.evaluate((node) => getComputedStyle(node).marginBottom),
  ).toBe('0px')
  const headerStyle = await header.evaluate((node) => {
    const style = getComputedStyle(node)
    return { margin: style.marginBottom, padding: style.paddingBottom }
  })
  expect(headerStyle.margin).toBe('0px')
  expect(headerStyle.padding).toBe(block)
})

type Locator = ReturnType<Page['locator']>

const bodyRows = (page: Page) => page.locator('tbody > tr')

function backgroundOf(locator: Locator) {
  return locator.evaluate((node) => getComputedStyle(node).backgroundColor)
}

function borders(locator: Locator) {
  return locator.evaluate((node) => {
    const style = getComputedStyle(node)
    return {
      top: parseFloat(style.borderTopWidth),
      bottom: parseFloat(style.borderBottomWidth),
      topColor: style.borderTopColor,
      bottomColor: style.borderBottomColor,
    }
  })
}

async function noHorizontalScroll(page: Page) {
  await settle(page)
  return page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  )
}

// Two boxes share a line when their vertical ranges overlap.
function sameLine(a: { y: number; height: number }, b: typeof a) {
  return a.y < b.y + b.height && b.y < a.y + a.height
}

const pinnedRows = [
  {
    name: 'Dana Pinned',
    email: 'dana@example.com',
    status: 'WAITING' as const,
    timeZone: 'Europe/Paris',
    badge: true,
    follow: true,
  },
  ...defaultRows,
]

test.describe('Data table, header row', () => {
  for (const width of [360, 1023]) {
    test(`[web-client/R37-S2] Below 64rem the header row is visually hidden and still exposed (${width} px)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      await mountDataTable(page)
      await expect(page.getByRole('columnheader')).toHaveCount(4)
      const head = page.locator('thead > tr')
      const style = await head.evaluate((node) => {
        const computed = getComputedStyle(node)
        return { display: computed.display, overflow: computed.overflow }
      })
      expect(style.display).not.toBe('none')
      expect(style.overflow).toBe('hidden')
      const rect = await box(head)
      expect(rect.width).toBeLessThanOrEqual(1)
      expect(rect.height).toBeLessThanOrEqual(1)
      expect(await noHorizontalScroll(page)).toBe(true)
    })
  }

  test.describe('wide', () => {
    test.skip(({ isMobile }) => isMobile, 'Wide runs set their own viewport')

    for (const width of [1024, 1280]) {
      test(`[web-client/R37-S3] At 64rem and wider the header row is visible (${width} px)`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 800 })
        await mountDataTable(page)
        const headers = page.getByRole('columnheader')
        const visible = [0, 1, 2].map((index) => headers.nth(index))
        const first = bodyRows(page).first()
        const firstTop = (await box(first)).y
        const small = await tokenOf(page, 'font-size', '--text-small')
        const muted = await tokenOf(page, 'color', '--color-text-muted')
        const tops = new Set<number>()
        for (const [index, header] of visible.entries()) {
          await expect(header).toBeVisible()
          const rect = await box(header)
          tops.add(Math.round(rect.y))
          expect(rect.y + rect.height).toBeLessThanOrEqual(firstTop + 0.5)
          const style = await header.evaluate((node) => {
            const computed = getComputedStyle(node)
            return {
              size: computed.fontSize,
              color: computed.color,
              weight: computed.fontWeight,
            }
          })
          expect(style).toEqual({ size: small, color: muted, weight: '600' })
          // Above the data column it names.
          const cell = first.getByRole('cell').nth(index)
          expect((await box(cell)).x).toBeCloseTo(rect.x, 0)
        }
        expect(tops.size).toBe(1)
        expect(await box(headers.nth(3))).toMatchObject({ width: 1, height: 1 })
      })
    }
  })
})

test.describe('Data table, wide', () => {
  test.skip(({ isMobile }) => isMobile, 'Wide runs set their own viewport')

  for (const width of [1280, 1920]) {
    test(`[web-client/R38-S1] Dividers and fill reach the main edge while content stops at the list width (${width} px)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      await mountDataTable(page)
      const column = await box(page.locator('[data-fixture-column]'))
      const rail = await px(page, '--rail-width')
      const gutter = await px(page, '--space-page')
      const cap = await px(page, '--list-width')
      const surface = await tokenOf(page, 'background-color', '--color-surface')
      const divider = await tokenOf(page, 'border-top-color', '--color-divider')
      const rows = bodyRows(page)
      const count = await rows.count()
      expect(count).toBeGreaterThanOrEqual(3)
      for (let index = 0; index < count; index += 1) {
        const row = rows.nth(index)
        const rect = await box(row)
        expect(rect.x).toBeCloseTo(column.x, 0)
        expect(rect.width).toBeCloseTo(column.width, 0)
        expect(await backgroundOf(row)).toBe(surface)
        const edges = await borders(row)
        expect(edges.bottom).toBe(1)
        expect(edges.bottomColor).toBe(divider)
        expect(edges.top).toBe(index === 0 ? 1 : 0)
      }
      expect((await borders(rows.first())).topColor).toBe(divider)

      // Content starts at the page's left padding, stops within the list width, and at
      // 1920 sits beside the rail, not centred.
      expect(column.x).toBeCloseTo(rail, 0)
      const header = await box(page.getByRole('columnheader').first())
      const cell = await box(rows.first().getByRole('cell').first())
      expect(header.x).toBeCloseTo(rail + gutter, 0)
      expect(cell.x).toBeCloseTo(rail + gutter, 0)
      const last = await box(rows.first().getByRole('cell').last())
      expect(last.x + last.width - cell.x).toBeLessThanOrEqual(cap + 0.5)
      if (width === 1920) {
        expect(last.x + last.width - cell.x).toBeCloseTo(cap, 0)
      }

      // No outer box.
      const table = await page.getByRole('table').evaluate((node) => {
        const style = getComputedStyle(node)
        return { border: style.borderTopWidth, shadow: style.boxShadow }
      })
      expect(table).toEqual({ border: '0px', shadow: 'none' })
    })
  }

  test('[web-client/R38-S2] Spare width is shared 2 : 1 : 1 after the fit column', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    // Short statuses leave the intrinsic minimum inactive at this width.
    await mountDataTable(page, {
      rows: defaultRows.map((row) => ({ ...row, status: 'ACTIVE' })),
    })
    const row = bodyRows(page).first()
    const [primary, status, zone, actions] = await Promise.all(
      [0, 1, 2, 3].map((index) => box(row.getByRole('cell').nth(index))),
    )
    expect(Math.abs(primary.width - 2 * status.width)).toBeLessThanOrEqual(1)
    expect(Math.abs(status.width - zone.width)).toBeLessThanOrEqual(1)

    // The fit column is as wide as its widest cell, and the labels sit side by side.
    const widest = Math.max(
      ...(await bodyRows(page)
        .locator('td:last-child')
        .evaluateAll((cells) =>
          cells.map((cell) => {
            const buttons = [...cell.querySelectorAll('button')]
            const left = buttons[0].getBoundingClientRect().left
            const right = buttons.at(-1)!.getBoundingClientRect().right
            return right - left
          }),
        )),
    )
    expect(Math.abs(actions.width - widest)).toBeLessThanOrEqual(1.5)
    const buttons = row.getByRole('button')
    expect((await box(buttons.first())).y).toBeCloseTo(
      (await box(buttons.last())).y,
      0,
    )
  })

  test('[web-client/R38-S2] The waiting status fits before the time zone at a 1024 px viewport', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 800 })
    await mountDataTable(page, { lang: 'en' })

    const waiting = page.getByText(en.adminTeachers.status.WAITING, {
      exact: true,
    })
    const row = bodyRows(page).filter({ has: waiting })
    await expect(waiting).toBeVisible()
    const badge = await box(waiting)
    const zone = await box(row.getByRole('cell', { name: 'Asia/Tokyo' }))
    expect(badge.x + badge.width).toBeLessThanOrEqual(zone.x)
  })
})

test('[web-client/R38-S3] Hover fills the whole row, to the edge, only where hover exists', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mountDataTable(page)
  const rows = bodyRows(page)
  const surface = await tokenOf(page, 'background-color', '--color-surface')
  const sunken = await tokenOf(
    page,
    'background-color',
    '--color-surface-sunken',
  )
  const canHover = await page.evaluate(
    () => matchMedia('(hover: hover)').matches,
  )
  if (canHover) {
    const column = await box(page.locator('[data-fixture-column]'))
    await rows.nth(1).hover()
    // Past the transition.
    await expect.poll(() => backgroundOf(rows.nth(1))).toBe(sunken)
    expect(await backgroundOf(rows.nth(0))).toBe(surface)
    expect(await backgroundOf(rows.nth(2))).toBe(surface)
    const rect = await box(rows.nth(1))
    expect(rect.x).toBeCloseTo(column.x, 0)
    expect(rect.width).toBeCloseTo(column.width, 0)
  } else {
    await rows.nth(1).tap()
    await page.waitForTimeout(300)
    for (let index = 0; index < 3; index += 1) {
      expect(await backgroundOf(rows.nth(index))).toBe(surface)
    }
  }
})

test('[web-client/R38-S7] A quiet control shows its own hover in a hovered row', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await mountDataTable(page, { courses: defaultCourses })
  const row = bodyRows(page).first()
  const rename = row.getByRole('button', { name: en.courses.rename.action })
  const surface = await tokenOf(page, 'background-color', '--color-surface')
  const sunken = await tokenOf(
    page,
    'background-color',
    '--color-surface-sunken',
  )
  const pressed = await tokenOf(
    page,
    'background-color',
    '--color-neutral-background',
  )
  const none = 'rgba(0, 0, 0, 0)'
  const canHover = await page.evaluate(
    () => matchMedia('(hover: hover)').matches,
  )
  if (canHover) {
    await rename.hover()
    await expect.poll(() => backgroundOf(rename)).toBe(surface)
    await expect.poll(() => backgroundOf(row)).toBe(sunken)
    await page.mouse.down()
    await expect.poll(() => backgroundOf(rename)).toBe(pressed)
    await page.mouse.up()

    // The same quiet control outside a data row keeps the sunken hover fill.
    await rename.evaluate((button) => {
      const copy = button.cloneNode(true) as HTMLElement
      copy.setAttribute('data-outside-row', '')
      document.querySelector('main')!.append(copy)
    })
    const outside = page.locator('[data-outside-row]')
    await outside.hover()
    await expect.poll(() => backgroundOf(outside)).toBe(sunken)
  } else {
    await rename.tap()
    // Past the transition.
    await page.waitForTimeout(300)
    await expect.poll(() => backgroundOf(row)).toBe(surface)
    await expect.poll(() => backgroundOf(rename)).toBe(none)
  }
})

test.describe('Data table, follow row', () => {
  test.describe('wide', () => {
    test.skip(({ isMobile }) => isMobile, 'Wide runs set their own viewport')

    test('[web-client/R41-S3] On wide screens the follow row has no divider above it and its content lines up with the name', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 })
      await mountDataTable(page, { rows: pinnedRows })
      const rows = bodyRows(page)
      const pinned = rows.nth(0)
      const follow = rows.nth(1)
      const next = rows.nth(2)
      const surface = await tokenOf(page, 'background-color', '--color-surface')
      const sunken = await tokenOf(
        page,
        'background-color',
        '--color-surface-sunken',
      )

      expect((await borders(pinned)).bottom).toBe(0)
      expect((await borders(follow)).top).toBe(0)
      expect((await borders(follow)).bottom).toBe(1)
      const pinnedBox = await box(pinned)
      const followBox = await box(follow)
      expect(followBox.y).toBeCloseTo(pinnedBox.y + pinnedBox.height, 0)
      expect((await borders(next)).top).toBe(0)

      const followCell = await box(follow.getByRole('cell'))
      const name = await box(pinned.getByRole('cell').first())
      const actions = await box(pinned.getByRole('cell').last())
      expect(followCell.x).toBeCloseTo(name.x, 0)
      expect(followCell.x + followCell.width).toBeCloseTo(
        actions.x + actions.width,
        0,
      )
      expect(followCell.x + followCell.width).toBeLessThan(
        followBox.x + followBox.width,
      )

      // Hover fills the pinned row only; the follow row keeps the surface fill.
      const canHover = await page.evaluate(
        () => matchMedia('(hover: hover)').matches,
      )
      if (canHover) {
        await pinned.hover()
        await expect.poll(() => backgroundOf(pinned)).toBe(sunken)
        expect(await backgroundOf(follow)).toBe(surface)
        await follow.hover({ position: { x: 4, y: 4 } })
        await page.waitForTimeout(300)
        expect(await backgroundOf(follow)).toBe(surface)
        expect(await backgroundOf(pinned)).toBe(surface)
      }
    })
  })

  test('[web-client/R41-S4] On narrow screens the follow row is a block with the row inline padding', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await mountDataTable(page, { rows: pinnedRows })
    const rows = bodyRows(page)
    const pinned = rows.nth(0)
    const follow = rows.nth(1)
    const column = await box(page.locator('[data-fixture-column]'))
    const group = await tokenOf(page, 'padding-left', '--space-group')

    const followStyle = await follow.evaluate((node) => {
      const style = getComputedStyle(node)
      return { display: style.display, padding: style.paddingLeft }
    })
    const pinnedPadding = await pinned.evaluate(
      (node) => getComputedStyle(node).paddingLeft,
    )
    expect(followStyle).toEqual({ display: 'block', padding: group })
    expect(pinnedPadding).toBe(group)
    const pinnedBox = await box(pinned)
    const followBox = await box(follow)
    expect(followBox.y).toBeCloseTo(pinnedBox.y + pinnedBox.height, 0)
    expect(followBox.x).toBeCloseTo(column.x, 0)
    expect(followBox.width).toBeCloseTo(column.width, 0)
    expect((await borders(pinned)).bottom).toBe(0)
    expect((await borders(follow)).bottom).toBe(1)
    const cell = await box(follow.getByRole('cell'))
    expect(cell.x).toBeCloseTo(parseFloat(group), 0)
    expect(await noHorizontalScroll(page)).toBe(true)
  })
})

test.describe('Data table, narrow', () => {
  const wrapRows = [
    {
      name: 'Alexandra Konstantinopoulos-Vandenberghe',
      email: 'alexandra.konstantinopoulos@example.com',
      status: 'DEACTIVATED' as const,
      timeZone: 'America/Argentina/ComodRivadavia',
      badge: true,
    },
    ...defaultRows,
  ]

  test('[web-client/R39-S1] At 360 px each row is a block with the name, email, status, time zone and actions in their lines', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await mountDataTable(page, { rows: wrapRows })
    const column = await box(page.locator('[data-fixture-column]'))
    const divider = await tokenOf(page, 'border-top-color', '--color-divider')
    const rows = bodyRows(page)
    const count = await rows.count()
    for (let index = 0; index < count; index += 1) {
      const row = rows.nth(index)
      const cells = row.getByRole('cell')
      const rowBox = await box(row)
      expect(rowBox.x).toBeCloseTo(column.x, 0)
      expect(rowBox.width).toBeCloseTo(column.width, 0)
      const edges = await borders(row)
      expect(edges.bottom).toBe(1)
      expect(edges.bottomColor).toBe(divider)
      expect(edges.top).toBe(index === 0 ? 1 : 0)

      const email = await box(cells.first().locator('div').last())
      const zone = await box(cells.nth(2))
      const status = await box(cells.nth(1))
      const nameLine = await box(cells.first().locator('div').first())
      const actions = await box(cells.nth(3))
      expect(sameLine(nameLine, status)).toBe(true)
      expect(status.y + status.height).toBeLessThanOrEqual(email.y + 0.5)
      // Email and time zone: tops and centres align, even when the name and badge wrapped.
      expect(zone.y).toBeCloseTo(email.y, 0)
      expect(zone.y + zone.height / 2).toBeCloseTo(
        email.y + email.height / 2,
        0,
      )
      expect(actions.y).toBeGreaterThanOrEqual(email.y + email.height - 0.5)
      expect(actions.y).toBeGreaterThanOrEqual(zone.y + zone.height - 0.5)
    }
    // The wrapped row: the badge is under the name.
    const wrapped = rows.first()
    const name = await box(wrapped.getByText(wrapRows[0].name, { exact: true }))
    const badge = await box(wrapped.getByText(en.adminTeachers.justAdded))
    expect(name.height).toBeGreaterThan(
      (await box(rows.nth(1).getByText('Anna Smith'))).height * 1.5,
    )
    expect(badge.y).toBeGreaterThanOrEqual(name.y + name.height - 0.5)
    // The hidden header does not keep the divider above the first row from showing.
    expect(await noHorizontalScroll(page)).toBe(true)
  })

  for (const width of [360, 600, 1023]) {
    test(`[web-client/R39-S2] The same narrow layout holds at every width below 64rem (${width} px)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      await mountDataTable(page)
      const column = await box(page.locator('[data-fixture-column]'))
      const group = await px(page, '--space-group')
      const rows = bodyRows(page)
      for (let index = 0; index < 3; index += 1) {
        const cells = rows.nth(index).getByRole('cell')
        const name = await box(cells.first().locator('div').first())
        const email = await box(cells.first().locator('div').last())
        const status = await box(cells.nth(1))
        const zone = await box(cells.nth(2))
        const actions = await box(cells.nth(3))
        expect(sameLine(name, status)).toBe(true)
        expect(sameLine(email, zone)).toBe(true)
        expect(actions.y).toBeGreaterThanOrEqual(email.y + email.height - 0.5)
        expect(actions.y).toBeGreaterThanOrEqual(zone.y + zone.height - 0.5)
        expect((await box(cells.first())).x).toBeCloseTo(column.x + group, 0)
      }
      // No gutter track and no cap: the table is a block as wide as the column.
      expect(
        await page
          .getByRole('table')
          .evaluate((node) => getComputedStyle(node).display),
      ).toBe('block')
      expect((await box(page.getByRole('table'))).width).toBeCloseTo(
        column.width,
        0,
      )
    })
  }

  for (const lang of ['en', 'ru'] as const) {
    test(`[web-client/R39-S3] Long content wraps and keeps icon and word together (${lang})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 800 })
      // The Russian long row carries the short "Active" status: with the "Just added" badge
      // and the widest Russian status badge (both never wrap) the two tracks need more than
      // 336 px in a wider fallback font, which no grid can absorb without stacking the cells.
      const longRow =
        lang === 'ru'
          ? { ...wrapRows[0], status: 'ACTIVE' as const }
          : wrapRows[0]
      await mountDataTable(page, {
        lang,
        rows: [longRow, ...wrapRows.slice(1)],
      })
      const column = await box(page.locator('[data-fixture-column]'))
      const nameBasis = await px(page, '--name-min-width')
      const rows = bodyRows(page)
      const row = rows.first()

      // Nothing overflows the column or is clipped.
      const overflow = await page.evaluate(() => {
        const limit = document.documentElement.clientWidth
        return [...document.querySelectorAll('td, td *')].filter((node) => {
          const rect = node.getBoundingClientRect()
          return (
            rect.right > limit + 0.5 ||
            rect.left < -0.5 ||
            node.scrollWidth > node.clientWidth + 1
          )
        }).length
      })
      expect(overflow).toBe(0)
      expect(await noHorizontalScroll(page)).toBe(true)

      const cells = row.getByRole('cell')
      const primary = await box(cells.first())
      const zone = await box(cells.nth(2))
      const rowBox = await box(row)
      const group = await px(page, '--space-group')
      expect(primary.width).toBeGreaterThanOrEqual(nameBasis - 0.5)
      // The name cell has its own minimum width: it must also end before the cells beside it.
      const status = await box(cells.nth(1))
      expect(primary.x + primary.width).toBeLessThanOrEqual(zone.x + 0.5)
      expect(primary.x + primary.width).toBeLessThanOrEqual(status.x + 0.5)
      expect(zone.width).toBeLessThanOrEqual((rowBox.width - 2 * group) / 2 + 1)
      expect(zone.x + zone.width).toBeLessThanOrEqual(column.x + column.width)
      // The long time zone wraps inside its track: its own text has at least two line boxes,
      // whatever height the grid row gives the cell.
      const zoneLines = await cells.nth(2).evaluate((node) => {
        const range = document.createRange()
        range.selectNodeContents(node)
        return new Set(
          [...range.getClientRects()].map((r) => Math.round(r.top)),
        ).size
      })
      expect(zoneLines).toBeGreaterThanOrEqual(2)

      // The badge wraps under the long name.
      const badgeText =
        lang === 'ru' ? ru.adminTeachers.justAdded : en.adminTeachers.justAdded
      const name = await box(cells.first().locator('span').first())
      const justAdded = row.getByText(badgeText)
      expect((await box(justAdded)).y).toBeGreaterThanOrEqual(
        name.y + name.height - 0.5,
      )

      // Each badge holds its icon and its word on one line.
      const badges = page.locator('tbody td svg')
      const total = await badges.count()
      expect(total).toBeGreaterThan(0)
      const split = await page.evaluate(
        () =>
          [...document.querySelectorAll('tbody td svg')].filter((icon) => {
            const badge = icon.parentElement!
            const text = [...badge.childNodes].find(
              (node) => node.nodeType === Node.TEXT_NODE,
            )
            if (!text) return false
            const range = document.createRange()
            range.selectNodeContents(text)
            const rects = [...range.getClientRects()]
            const iconRect = icon.getBoundingClientRect()
            return (
              rects.length !== 1 ||
              iconRect.top < rects[0].top - 4 ||
              iconRect.bottom > rects[0].bottom + 4
            )
          }).length,
      )
      expect(split).toBe(0)
    })
  }

  test('[web-client/R39-S3] Waiting for password badge on a long row does not overflow or clip (en)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await mountDataTable(page, {
      lang: 'en',
      rows: [{ ...wrapRows[0], status: 'WAITING' as const }, ...defaultRows],
    })
    const column = await box(page.locator('[data-fixture-column]'))
    const overflow = await page.evaluate(() => {
      const limit = document.documentElement.clientWidth
      return [...document.querySelectorAll('td, td *')].filter((node) => {
        const rect = node.getBoundingClientRect()
        return (
          rect.right > limit + 0.5 ||
          rect.left < -0.5 ||
          node.scrollWidth > node.clientWidth + 1
        )
      }).length
    })
    expect(overflow).toBe(0)
    expect(await noHorizontalScroll(page)).toBe(true)
    const waitingCells = bodyRows(page).first().getByRole('cell')
    const zone = await box(waitingCells.nth(2))
    expect(zone.x + zone.width).toBeLessThanOrEqual(column.x + column.width)
    const primary = await box(waitingCells.first())
    const status = await box(waitingCells.nth(1))
    expect(primary.x + primary.width).toBeLessThanOrEqual(zone.x + 0.5)
    expect(primary.x + primary.width).toBeLessThanOrEqual(status.x + 0.5)

    // Icon and word of each badge stay on one line.
    const split = await page.evaluate(
      () =>
        [...document.querySelectorAll('tbody td svg')].filter((icon) => {
          const text = [...icon.parentElement!.childNodes].find(
            (node) => node.nodeType === Node.TEXT_NODE,
          )
          if (!text) return false
          const range = document.createRange()
          range.selectNodeContents(text)
          return range.getClientRects().length !== 1
        }).length,
    )
    expect(split).toBe(0)
  })
})

test.describe('Data table, Russian actions line', () => {
  test.skip(({ isMobile }) => isMobile, 'Wide runs set their own viewport')

  const tracks = (page: Page) =>
    page
      .getByRole('table')
      .evaluate(
        (node) => getComputedStyle(node).gridTemplateColumns.split(' ').length,
      )

  async function noClipping(page: Page) {
    await settle(page)
    const clipped = await page.evaluate(() => {
      const table = document.querySelector('table')!
      const limit = table.getBoundingClientRect().right
      const labels = [...document.querySelectorAll('tbody button')].filter(
        (node) =>
          node.scrollWidth > node.clientWidth + 1 ||
          node.getBoundingClientRect().right > limit + 0.5,
      )
      const headers = [...document.querySelectorAll('thead th')]
        .filter((node) => node.getBoundingClientRect().width > 1)
        .filter((node) => node.getBoundingClientRect().right > limit + 0.5)
      return {
        labels: labels.length,
        headers: headers.length,
        scroll: table.scrollWidth - table.clientWidth,
      }
    })
    expect(clipped).toEqual({ labels: 0, headers: 0, scroll: 0 })
  }

  test('[web-client/R40-S1] Russian actions drop under the name at 72rem and go back above it', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 800 })
    const cap = await (async () => {
      await mountDataTable(page, { lang: 'ru' })
      return px(page, '--list-width')
    })()
    for (const [width, under] of [
      [cap, true],
      [cap + 1, false],
    ] as const) {
      await mountDataTable(page, { lang: 'ru', columnWidth: width })
      const row = bodyRows(page).first()
      const cells = row.getByRole('cell')
      const primary = await box(cells.first())
      const actions = await box(cells.last())
      const first = await box(row.getByRole('button').first())
      expect(await tracks(page)).toBe(under ? 5 : 6)
      if (under) {
        expect(actions.x).toBeCloseTo(primary.x, 0)
        expect(actions.y).toBeGreaterThanOrEqual(primary.y + primary.height - 1)
        expect(actions.y).toBeLessThanOrEqual(primary.y + primary.height + 2)
        expect(first.y).toBeGreaterThanOrEqual(primary.y + primary.height - 1)
        expect(Math.abs(first.x - primary.x)).toBeLessThanOrEqual(1.5)
      } else {
        expect(first.y).toBeLessThan(primary.y + primary.height)
        expect(first.x).toBeGreaterThan(
          (await box(cells.nth(2))).x + (await box(cells.nth(2))).width - 1,
        )
      }
      await noClipping(page)
    }
  })

  for (const [name, width] of [
    ['64rem', 1024],
    ['72rem', 1152],
    ['90rem', 1440],
  ] as const) {
    test(`[web-client/R40-S2] English actions stay beside the name (${name})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1600, height: 800 })
      await mountDataTable(page, { columnWidth: width })
      const row = bodyRows(page).first()
      const primary = await box(row.getByRole('cell').first())
      const buttons = row.getByRole('button')
      for (let index = 0; index < 2; index += 1) {
        const rect = await box(buttons.nth(index))
        expect(rect.y).toBeGreaterThanOrEqual(primary.y - 1)
        expect(rect.y + rect.height).toBeLessThanOrEqual(
          primary.y + primary.height + 1,
        )
        expect(rect.x).toBeGreaterThan(primary.x + primary.width - 1)
      }
      expect(await tracks(page)).toBe(6)
    })
  }

  test('[web-client/R40-S4] A table that opted in puts its actions under the name', async ({
    page,
  }) => {
    const invitedStudents = [
      {
        name: 'Anastasia Konstantinopolskaya',
        email: 'anastasiya.konstantinopolskaya@example.com',
        language: 'Portuguese',
        timeZone: 'America/Argentina/ComodRivadavia',
      },
    ]
    await page.setViewportSize({ width: 1600, height: 800 })
    await mountDataTable(page)
    const cap = await px(page, '--list-width')
    for (const [lang, copy] of [
      ['en', en],
      ['ru', ru],
    ] as const) {
      for (const width of [cap, cap + 1]) {
        const under = lang === 'ru' || width === cap
        await mountDataTable(page, {
          lang,
          invitedStudents,
          columnWidth: width,
        })
        const row = bodyRows(page).first()
        const cells = row.getByRole('cell')
        await expect(cells).toHaveCount(4)
        const buttons = row.getByRole('button')
        await expect(buttons).toHaveText([
          copy.students.dictionary.label,
          copy.students.resendInvite.label,
          copy.students.changeEmail.label,
          copy.students.remove.action,
        ])
        const primary = await box(cells.nth(0))
        const language = await box(cells.nth(1))
        const zone = await box(cells.nth(2))
        const actions = await box(cells.nth(3))
        // The language and the time zone keep their columns on the name's line.
        expect(sameLine(primary, language)).toBe(true)
        expect(sameLine(primary, zone)).toBe(true)
        expect(language.x).toBeGreaterThanOrEqual(primary.x + primary.width - 1)
        expect(zone.x).toBeGreaterThanOrEqual(language.x + language.width - 1)
        expect(await tracks(page)).toBe(under ? 5 : 6)
        const bottom = primary.y + primary.height
        if (under) {
          expect(actions.x).toBeCloseTo(primary.x, 0)
          expect(actions.y).toBeGreaterThanOrEqual(bottom - 1)
          expect(actions.y).toBeLessThanOrEqual(bottom + 2)
          const first = await box(buttons.first())
          expect(Math.abs(first.x - primary.x)).toBeLessThanOrEqual(1.5)
        }
        for (const button of await buttons.all()) {
          const rect = await box(button)
          if (under) {
            expect(rect.y).toBeGreaterThanOrEqual(bottom - 1)
          } else {
            expect(rect.y).toBeGreaterThanOrEqual(primary.y - 1)
            expect(rect.y + rect.height).toBeLessThanOrEqual(bottom + 1)
            expect(rect.x).toBeGreaterThan(zone.x + zone.width - 1)
          }
        }
        await noClipping(page)
      }
    }
  })
})

test.describe('Courses table', () => {
  test('[web-client/R38-S4] The Courses table shares spare width 2 : 1', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'desktop-chromium',
      'Sets its own viewport',
    )
    await page.setViewportSize({ width: 1280, height: 800 })
    await mountDataTable(page, { courses: defaultCourses })
    const row = bodyRows(page).first()
    const [title, language, actions] = await Promise.all(
      [0, 1, 2].map((index) => box(row.getByRole('cell').nth(index))),
    )
    expect(Math.abs(title.width - 2 * language.width)).toBeLessThanOrEqual(1)
    const button = await box(row.getByRole('button'))
    expect(Math.abs(actions.width - button.width)).toBeLessThanOrEqual(1.5)
    expect(sameLine(title, actions)).toBe(true)
    expect(button.x).toBeGreaterThan(language.x + language.width - 1)
  })

  const longTitle = 'Ы'.repeat(200)
  const courses = [
    { title: longTitle, language: 'Русский' },
    {
      title: 'Reading club',
      language: 'English',
      target: 'Target language: Russian',
    },
  ]

  for (const width of [360, 1023]) {
    test(`[web-client/R39-S4] The Courses table is a block per row below 64rem (${width} px)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      await mountDataTable(page, { courses })
      const column = await box(page.locator('[data-fixture-column]'))
      const divider = await tokenOf(page, 'border-top-color', '--color-divider')
      const rows = bodyRows(page)
      for (let index = 0; index < 2; index += 1) {
        const row = rows.nth(index)
        const cells = row.getByRole('cell')
        const [title, language, actions] = await Promise.all(
          [0, 1, 2].map((cell) => box(cells.nth(cell))),
        )
        expect(language.y).toBeGreaterThanOrEqual(title.y + title.height - 0.5)
        expect(actions.y).toBeGreaterThanOrEqual(
          language.y + language.height - 0.5,
        )
        const rowBox = await box(row)
        expect(rowBox.x).toBeCloseTo(column.x, 0)
        expect(rowBox.width).toBeCloseTo(column.width, 0)
        const edges = await borders(row)
        expect(edges.bottom).toBe(1)
        expect(edges.bottomColor).toBe(divider)
      }
      // The long title wraps over several lines and none of it is cut.
      const long = await box(rows.first().getByRole('cell').first())
      const short = await box(rows.nth(1).getByRole('cell').first())
      expect(long.height).toBeGreaterThan(short.height * 2)
      const cut = await rows
        .first()
        .getByRole('cell')
        .first()
        .evaluate((cell) => cell.scrollWidth > cell.clientWidth + 1)
      expect(cut).toBe(false)
      // The target line sits under the language.
      const second = rows.nth(1).getByRole('cell').nth(1)
      expect(await second.innerText()).toBe('English\nTarget language: Russian')
      expect(await noHorizontalScroll(page)).toBe(true)
    })
  }

  test.describe('Russian actions line', () => {
    test.skip(({ isMobile }) => isMobile, 'Wide runs set their own viewport')

    const tracks = (page: Page) =>
      page
        .getByRole('table')
        .evaluate(
          (node) =>
            getComputedStyle(node).gridTemplateColumns.split(' ').length,
        )

    test('[web-client/R40-S3] Russian actions of the Courses table drop under the title', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1600, height: 800 })
      await mountDataTable(page, { lang: 'ru', courses: defaultCourses })
      const cap = await px(page, '--list-width')
      for (const [width, under] of [
        [cap, true],
        [cap + 1, false],
      ] as const) {
        await mountDataTable(page, {
          lang: 'ru',
          courses: defaultCourses,
          columnWidth: width,
        })
        const row = bodyRows(page).first()
        const cells = row.getByRole('cell')
        const title = await box(cells.first())
        const language = await box(cells.nth(1))
        const button = await box(row.getByRole('button'))
        expect(await tracks(page)).toBe(under ? 4 : 5)
        if (under) {
          expect(Math.abs(button.x - title.x)).toBeLessThanOrEqual(1.5)
          expect(button.y).toBeGreaterThanOrEqual(title.y + title.height - 1)
          expect(button.y).toBeLessThanOrEqual(title.y + title.height + 2)
          expect(sameLine(title, language)).toBe(true)
        } else {
          expect(button.y).toBeLessThan(title.y + title.height)
          expect(button.x).toBeGreaterThan(language.x + language.width - 1)
        }
        const scroll = await page
          .getByRole('table')
          .evaluate((node) => node.scrollWidth - node.clientWidth)
        expect(scroll).toBe(0)
      }

      // English keeps the actions beside the title at 64rem, 72rem and 90rem.
      for (const width of [1024, 1152, 1440]) {
        await mountDataTable(page, {
          courses: defaultCourses,
          columnWidth: width,
        })
        const row = bodyRows(page).first()
        const title = await box(row.getByRole('cell').first())
        const button = await box(row.getByRole('button'))
        expect(button.y).toBeLessThan(title.y + title.height)
        expect(button.x).toBeGreaterThan(title.x + title.width - 1)
        expect(await tracks(page)).toBe(5)
      }
    })
  })
})

test.describe('Students table, no actions column', () => {
  test.skip(({ isMobile }) => isMobile, 'Sets its own viewport')

  test('[web-client/R38-S5] A table with no actions column shares its width 2 : 1 : 1', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'desktop-chromium',
      'Sets its own viewport',
    )
    await page.setViewportSize({ width: 1280, height: 800 })
    await mountDataTable(page, { students: defaultStudents })
    const row = bodyRows(page).first()
    const [name, language, zone] = await Promise.all(
      [0, 1, 2].map((index) => box(row.getByRole('cell').nth(index))),
    )
    expect(Math.abs(name.width - 2 * language.width)).toBeLessThanOrEqual(1)
    expect(Math.abs(language.width - zone.width)).toBeLessThanOrEqual(1)
    expect(sameLine(name, zone)).toBe(true)
    // The header has three cells and none is hidden.
    const headers = page.getByRole('columnheader')
    await expect(headers).toHaveCount(3)
    for (const header of await headers.all()) {
      expect((await box(header)).width).toBeGreaterThan(1)
    }
    // The grid is gutters plus three tracks, and rows and dividers reach the main edge.
    const tracks = await page
      .getByRole('table')
      .evaluate(
        (node) => getComputedStyle(node).gridTemplateColumns.split(' ').length,
      )
    expect(tracks).toBe(5)
    const main = await box(page.locator('main'))
    const table = await box(page.getByRole('table'))
    const rowBox = await box(row)
    expect(Math.abs(rowBox.x - main.x)).toBeLessThanOrEqual(1)
    expect(Math.abs(rowBox.width - table.width)).toBeLessThanOrEqual(1)
    expect(
      Math.abs(rowBox.x + rowBox.width - (main.x + main.width)),
    ).toBeLessThanOrEqual(1)
  })

  const zone = 'America/Argentina/ComodRivadavia'
  const students = [
    {
      name: 'Анастасия Константинопольская',
      email: 'anastasiya.konstantinopolskaya@example.com',
      language: 'Португальский',
      timeZone: zone,
    },
    ...defaultStudents.map((student) => ({ ...student, timeZone: zone })),
  ]

  test('[web-client/R38-S6] The no-actions table keeps its three columns in Russian at 64rem to 72rem', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'desktop-chromium',
      'Sets its own viewport',
    )
    await page.setViewportSize({ width: 1600, height: 800 })
    await mountDataTable(page, { lang: 'ru', students })
    const cap = await px(page, '--list-width')
    for (const width of [1024, 1152, 1153]) {
      await mountDataTable(page, { lang: 'ru', students, columnWidth: width })
      const rows = bodyRows(page)
      for (const row of await rows.all()) {
        const cells = row.getByRole('cell')
        await expect(cells).toHaveCount(3)
        const [name, language, tz] = await Promise.all(
          [0, 1, 2].map((index) => box(cells.nth(index))),
        )
        // Three columns on the row's lines: nothing moved under the name.
        expect(sameLine(name, language)).toBe(true)
        expect(sameLine(name, tz)).toBe(true)
        expect(language.x).toBeGreaterThanOrEqual(name.x + name.width - 1)
        expect(tz.x).toBeGreaterThanOrEqual(language.x + language.width - 1)
        // The email stays on the name cell's second line.
        const email = await box(cells.first().locator('div').nth(1))
        expect(email.y).toBeGreaterThan(name.y)
        expect(email.y).toBeLessThan(name.y + name.height)
      }
      const clipped = await page.evaluate(() => {
        const table = document.querySelector('table')!
        const limit = table.getBoundingClientRect().right
        const cells = [...document.querySelectorAll('tbody td')].filter(
          (node) =>
            node.scrollWidth > node.clientWidth + 1 ||
            node.getBoundingClientRect().right > limit + 0.5,
        )
        return {
          cells: cells.length,
          scroll: table.scrollWidth - table.clientWidth,
        }
      })
      expect(clipped).toEqual({ cells: 0, scroll: 0 })
    }
    expect(cap).toBe(1152)
  })
})
