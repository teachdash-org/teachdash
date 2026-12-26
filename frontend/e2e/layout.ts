import { expect, type Locator, type Page } from '@playwright/test'

type Box = { x: number; y: number; width: number; height: number }

// Waits until fonts are loaded and two frames have been painted, so a layout
// read after a viewport change or a menu open sees the settled layout.
export async function settle(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        void document.fonts.ready.then(() => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        })
      }),
  )
}

// The element's box once two consecutive reads are equal. Not for endlessly
// animated elements (skeletons, spinners): they never reach a stable box.
export async function stableBox(locator: Locator): Promise<Box> {
  let previous: Box | null = null
  let stable: Box | null = null
  await expect
    .poll(async () => {
      const box = await locator.boundingBox()
      const same =
        box !== null &&
        previous !== null &&
        box.x === previous.x &&
        box.y === previous.y &&
        box.width === previous.width &&
        box.height === previous.height
      previous = box
      if (same) stable = box
      return same
    })
    .toBe(true)
  return stable!
}

// For each matched element, the boxes of its runs of visible characters. An element's own box
// also counts a trailing space that hangs past the column where `pre-wrap` text wraps, and
// whether it does depends on the font.
export async function visibleTextRects(locator: Locator) {
  const all = await locator.evaluateAll((nodes) =>
    nodes.map((node) => {
      const rects: { left: number; right: number }[] = []
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        for (const run of (text.textContent ?? '').matchAll(/\S+/g)) {
          const range = document.createRange()
          range.setStart(text, run.index)
          range.setEnd(text, run.index + run[0].length)
          for (const { left, right } of range.getClientRects()) {
            rects.push({ left, right })
          }
        }
      }
      return rects
    }),
  )
  for (const rects of all) expect(rects.length).toBeGreaterThan(0)
  return all
}

// The page header is the first block of `main`; what follows it starts at its bottom edge.
export function headerBox(page: Page) {
  return stableBox(page.locator('main > div').first())
}

// A button behind an open modal dialog takes no focus from a script, and the dialog covers it.
export async function expectInert(button: Locator) {
  await button.focus()
  await expect(button).not.toBeFocused()
  const atCentre = await button.evaluate((node) => {
    const box = node.getBoundingClientRect()
    const top = document.elementFromPoint(
      box.x + box.width / 2,
      box.y + box.height / 2,
    )
    if (top === null) return 'nothing'
    if (node.contains(top)) return 'the button'
    return top.closest('dialog') ? 'the dialog' : 'something else'
  })
  expect(atCentre).toBe('the dialog')
}

// The message that describes the field. A password hint's text is also in the form's hidden
// announcement region, so a locator by text would find both.
export async function fieldMessage(field: Locator) {
  await expect(field).toHaveAttribute('aria-describedby', /\S/)
  const id = await field.getAttribute('aria-describedby')
  return field.page().locator(`[id="${id}"]`)
}

/**
 * The focus ring drawn around a current rail item's icon: its look, the item's own
 * outline colour, and its distances to the accent bar, the label and the chevron. A gap
 * of 0 means touching, below 0 overlapping.
 */
export function iconRing(item: Locator) {
  return item.evaluate((node) => {
    const icon = node.querySelector('svg')!
    const style = getComputedStyle(icon)
    const width = parseFloat(style.outlineWidth)
    const grow = parseFloat(style.outlineOffset) + width
    const box = icon.getBoundingClientRect()
    const ring = {
      left: box.left - grow,
      right: box.right + grow,
      top: box.top - grow,
      bottom: box.bottom + grow,
    }
    const gapTo = (other: Element) => {
      const rect = other.getBoundingClientRect()
      return Math.max(
        rect.left - ring.right,
        ring.left - rect.right,
        rect.top - ring.bottom,
        ring.top - rect.bottom,
      )
    }
    const own = node.getBoundingClientRect()
    const marker = getComputedStyle(node, '::before')
    const markerWidth = parseFloat(marker.width)
    const markerHeight = parseFloat(marker.height)
    const chevron = node.querySelectorAll('svg')[1]
    return {
      itemOutline: getComputedStyle(node).outlineColor,
      style: style.outlineStyle,
      width,
      colour: style.outlineColor,
      inside:
        ring.left >= own.left &&
        ring.right <= own.right &&
        ring.top >= own.top &&
        ring.bottom <= own.bottom,
      // The bar is on the top edge in the tab bar and on the start edge in the rail.
      barGap:
        markerWidth > markerHeight
          ? ring.top - (own.top + markerHeight)
          : ring.left - (own.left + markerWidth),
      labelGap: gapTo(node.querySelector(':scope > span:last-child')!),
      chevronGap: chevron ? gapTo(chevron) : null,
    }
  })
}

// Scrolls the control to the middle of the window, so a click does not scroll it first (and no
// fixed bar covers it), and returns where it is on screen.
export async function boxInMiddle(control: Locator) {
  await control.evaluate((node) => node.scrollIntoView({ block: 'center' }))
  await settle(control.page())
  return stableBox(control)
}

export async function expectNotMoved(
  locator: Locator,
  before: { x: number; y: number },
  site: string,
) {
  await settle(locator.page())
  const after = await stableBox(locator)
  expect(Math.abs(after.x - before.x), `${site}: x`).toBeLessThanOrEqual(1)
  expect(Math.abs(after.y - before.y), `${site}: y`).toBeLessThanOrEqual(1)
}

// Every banner of a failed row action on a 360 px screen: inside the screen, its text on more
// than one line and not cut, touching no control, link and box of the page's content; and no
// horizontal scroll.
export async function expectRowMessagesFit(page: Page, count: number) {
  const alerts = page.getByRole('main').getByRole('alert')
  await expect(alerts).toHaveCount(count)
  await settle(page)
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )
  expect(overflow, 'horizontal scroll').toBeLessThanOrEqual(0)
  for (const alert of await alerts.all()) {
    await stableBox(alert)
    const measured = await alert.evaluate((node) => {
      const box = node.getBoundingClientRect()
      const text = node.querySelector(':scope > span')!
      const range = document.createRange()
      range.selectNodeContents(text)
      const rects = [...range.getClientRects()]
      const touching = [
        ...document.querySelectorAll(
          'main a, main button, main input, main section',
        ),
      ]
        .filter((other) => {
          const rect = other.getBoundingClientRect()
          return (
            !other.contains(node) &&
            rect.width > 1 &&
            rect.height > 1 &&
            Math.max(
              rect.left - box.right,
              box.left - rect.right,
              rect.top - box.bottom,
              box.top - rect.bottom,
            ) < 1
          )
        })
        .map((other) => `${other.tagName} ${other.textContent}`)
      return {
        left: box.left,
        right: box.right,
        lines: new Set(rects.map((rect) => Math.round(rect.top))).size,
        inside: rects.every(
          (rect) =>
            rect.left >= box.left - 0.5 &&
            rect.right <= box.right + 0.5 &&
            rect.bottom <= box.bottom + 0.5,
        ),
        cut: Math.max(
          node.scrollWidth - node.clientWidth,
          node.scrollHeight - node.clientHeight,
        ),
        touching,
      }
    })
    expect(measured.left).toBeGreaterThanOrEqual(0)
    expect(measured.right).toBeLessThanOrEqual(360)
    expect(measured.lines).toBeGreaterThan(1)
    expect(measured.inside, 'the text is inside its banner').toBe(true)
    expect(measured.cut, 'the banner cuts nothing').toBeLessThanOrEqual(0)
    expect(measured.touching).toEqual([])
  }
}
