import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { CATALOGUE } from '../src/items/catalogue'
import { mountTypeCatalogue } from './fixtures/typeCatalogue/mountTypeCatalogue'

// The fit of the 20 type names (web-content-items R13) on a build of `App` with a registry of
// all 20 types and a mocked `/api` (fixtures/typeCatalogue/). Each test runs `en` and `ru` at
// 360 and 1280 CSS px on its own project's fonts. A word split is found by the line boxes of
// the word's `Range`: a word whose rectangles sit on two lines was broken inside.

const LANGS = [
  { lang: 'en', json: en },
  { lang: 'ru', json: ru },
] as const
const WIDTHS = [360, 1280]

type Words = (root: Element) => string[]
type Measure = {
  split: Words
  lines: (el: Element) => number
  textWidth: (el: Element) => number
  token: (css: string) => number
}
declare global {
  interface Window {
    __measure: Measure
  }
}

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    const rects = (range: Range) => [...range.getClientRects()]
    const tops = (list: DOMRect[]) => {
      const lines: number[] = []
      for (const rect of list) {
        if (!lines.some((top) => Math.abs(top - rect.top) < 2)) {
          lines.push(rect.top)
        }
      }
      return lines.length
    }
    const texts = (root: Element) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      const nodes: Text[] = []
      while (walker.nextNode()) nodes.push(walker.currentNode as Text)
      return nodes
    }
    window.__measure = {
      split(root) {
        const broken: string[] = []
        for (const node of texts(root)) {
          for (const match of node.data.matchAll(/\S+/g)) {
            const range = document.createRange()
            range.setStart(node, match.index)
            range.setEnd(node, match.index + match[0].length)
            if (tops(rects(range)) > 1) broken.push(match[0])
          }
        }
        return broken
      },
      lines(el) {
        const range = document.createRange()
        range.selectNodeContents(el)
        return tops(rects(range))
      },
      textWidth(el) {
        const range = document.createRange()
        range.selectNodeContents(el)
        return range.getBoundingClientRect().width
      },
      // The px of a CSS value (a token, `var(--space-block)`) by a probe element.
      token(css) {
        const probe = document.createElement('div')
        probe.style.cssText = `position:absolute;visibility:hidden;inline-size:${css}`
        document.body.append(probe)
        const width = probe.getBoundingClientRect().width
        probe.remove()
        return width
      },
    }
  })
})

// One fresh page per language, so the stored language and the routes never mix.
async function fresh(
  context: BrowserContext,
  lang: 'en' | 'ru',
  width: number,
) {
  const page = await context.newPage()
  await page.setViewportSize({ width, height: 900 })
  const fixture = await mountTypeCatalogue(page, { lang })
  return { page, fixture }
}

// Run `check` for every language and width on a page of its own.
async function eachCombination(
  context: BrowserContext,
  check: (
    page: Page,
    fixture: Awaited<ReturnType<typeof mountTypeCatalogue>>,
    where: { lang: 'en' | 'ru'; json: typeof en; width: number },
  ) => Promise<void>,
) {
  for (const { lang, json } of LANGS) {
    for (const width of WIDTHS) {
      const { page, fixture } = await fresh(context, lang, width)
      try {
        await check(page, fixture, { lang, json: json as typeof en, width })
      } finally {
        await page.close()
      }
    }
  }
}

function text(json: typeof en, key: string): string {
  const found = key
    .split('.')
    .reduce<unknown>(
      (node, part) => (node as Record<string, unknown>)[part],
      json,
    )
  if (typeof found !== 'string') throw new Error(`No string at ${key}`)
  return found
}

async function openPicker(page: Page, json: typeof en) {
  await page
    .getByRole('main')
    .getByRole('button', { name: json.items.add })
    .first()
    .click()
  const list = page.getByRole('list', { name: json.items.picker.label })
  await expect(list).toBeVisible()
  await expect(list.getByRole('button')).toHaveCount(CATALOGUE.length)
  return list
}

test('[web-content-items/R13-S1] Every short name fits the type column with a margin', async ({
  context,
}, testInfo) => {
  test.setTimeout(180_000)
  const spare: string[] = []
  await eachCombination(
    context,
    async (page, fixture, { lang, json, width }) => {
      await fixture.open()
      for (const { code, names } of CATALOGUE) {
        const label = page.locator(`[data-item-id="i-${code}"] > span`).nth(1)
        const m = await label.evaluate((el) => ({
          lines: window.__measure.lines(el),
          textWidth: window.__measure.textWidth(el),
          column: el.getBoundingClientRect().width,
          height: el.getBoundingClientRect().height,
          line: parseFloat(getComputedStyle(el).lineHeight),
          scroll: el.scrollWidth,
          client: el.clientWidth,
          split: window.__measure.split(el),
        }))
        const name = text(json, names.short)
        const where = `${code} ${lang} ${width}: "${name}" ${m.textWidth.toFixed(1)} of ${m.column}`
        expect(await label.textContent(), where).toBe(name)
        expect(m.lines, where).toBe(1)
        expect(m.height, where).toBeLessThanOrEqual(m.line + 1)
        expect(m.textWidth, where).toBeLessThanOrEqual(m.column - 2)
        expect(m.scroll, where).toBeLessThanOrEqual(m.client)
        expect(m.split, where).toEqual([])
        spare.push(
          `${lang} ${width} ${name} ${(m.column - m.textWidth).toFixed(1)}`,
        )
      }
    },
  )
  // the spare of each name, for the slice report: `FIT <project> <lang> <width> <name> <spare>`
  for (const line of spare) console.log(`FIT ${testInfo.project.name} ${line}`)
})

test('[web-content-items/R13-S2] Every full name with its description fits a picker entry', async ({
  context,
}) => {
  test.setTimeout(180_000)
  await eachCombination(
    context,
    async (page, fixture, { lang, json, width }) => {
      await fixture.open()
      const list = await openPicker(page, json)
      const m = await list.evaluate((outer) => {
        const panel = outer.parentElement!
        const box = panel.getBoundingClientRect()
        return {
          panelScroll: panel.scrollWidth - panel.clientWidth,
          pageScroll:
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
          entries: [...panel.querySelectorAll('button')].map((button) => {
            const rect = button.getBoundingClientRect()
            const parts = [...button.querySelectorAll('*')].map((el) =>
              el.getBoundingClientRect(),
            )
            return {
              name: button.textContent,
              height: rect.height,
              over: button.scrollWidth - button.clientWidth,
              outLeft: box.left - rect.left,
              outRight: rect.right - box.right,
              partOut: Math.max(
                0,
                ...parts.map((part) =>
                  Math.max(rect.left - part.left, part.right - rect.right),
                ),
              ),
              split: window.__measure.split(button),
              textOver: Math.max(
                0,
                ...[...button.querySelectorAll('span')].map(
                  (el) => el.scrollWidth - el.clientWidth,
                ),
              ),
            }
          }),
        }
      })
      const control = await page.evaluate(() =>
        window.__measure.token('var(--control-height)'),
      )
      const where = `${lang} ${width}`
      expect(m.entries, where).toHaveLength(CATALOGUE.length)
      expect(m.panelScroll, where).toBeLessThanOrEqual(0)
      expect(m.pageScroll, where).toBeLessThanOrEqual(0)
      for (const entry of m.entries) {
        const at = `${where} ${entry.name}`
        expect(entry.over, at).toBeLessThanOrEqual(0)
        expect(entry.outLeft, at).toBeLessThanOrEqual(0.5)
        expect(entry.outRight, at).toBeLessThanOrEqual(0.5)
        expect(entry.partOut, at).toBeLessThanOrEqual(0.5)
        expect(entry.textOver, at).toBeLessThanOrEqual(0)
        expect(entry.split, at).toEqual([])
        expect(entry.height, at).toBeGreaterThanOrEqual(control - 0.5)
      }
    },
  )
})

test('[web-content-items/R13-S3] The five group labels fit the panel', async ({
  context,
}) => {
  test.setTimeout(180_000)
  await eachCombination(
    context,
    async (page, fixture, { lang, json, width }) => {
      await fixture.open()
      const list = await openPicker(page, json)
      const m = await list.evaluate((outer) => {
        const panel = outer.parentElement!
        const box = panel.getBoundingClientRect()
        const probe = document.createElement('span')
        probe.style.cssText =
          'font-size:var(--text-small);font-weight:var(--weight-strong);color:var(--color-text-muted)'
        document.body.append(probe)
        const wanted = getComputedStyle(probe)
        const style = {
          size: wanted.fontSize,
          weight: wanted.fontWeight,
          color: wanted.color,
        }
        probe.remove()
        const groups = [...outer.children] as HTMLElement[]
        const labels = groups.map((group) => {
          const label = group.querySelector(':scope > p')!
          const nested = group.querySelector(':scope > ul')!
          const rect = label.getBoundingClientRect()
          const computed = getComputedStyle(label)
          return {
            text: label.textContent,
            inLeft: rect.left - box.left,
            inRight: box.right - rect.right,
            wider: rect.width - nested.getBoundingClientRect().width,
            scroll: label.scrollWidth - label.clientWidth,
            split: window.__measure.split(label),
            size: computed.fontSize,
            weight: computed.fontWeight,
            color: computed.color,
          }
        })
        const between = groups
          .slice(1)
          .map(
            (group, index) =>
              group.getBoundingClientRect().top -
              groups[index].getBoundingClientRect().bottom,
          )
        const items = [...groups[0].querySelectorAll('li')]
        const within = items
          .slice(1)
          .map(
            (item, index) =>
              item.getBoundingClientRect().top -
              items[index].getBoundingClientRect().bottom,
          )
        return {
          style,
          labels,
          between,
          within,
          panelScroll: panel.scrollWidth - panel.clientWidth,
          pageScroll:
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        }
      })
      const block = await page.evaluate(() =>
        window.__measure.token('var(--space-block)'),
      )
      const where = `${lang} ${width}`
      expect(
        m.labels.map((label) => label.text),
        where,
      ).toEqual([
        json.items.groups.material,
        json.items.groups.gaps,
        json.items.groups.questions,
        json.items.groups.orderMatch,
        json.items.groups.recorded,
      ])
      expect(m.panelScroll, where).toBeLessThanOrEqual(0)
      expect(m.pageScroll, where).toBeLessThanOrEqual(0)
      for (const label of m.labels) {
        const at = `${where} ${label.text}`
        expect(label.inLeft, at).toBeGreaterThanOrEqual(-0.5)
        expect(label.inRight, at).toBeGreaterThanOrEqual(-0.5)
        expect(label.wider, at).toBeLessThanOrEqual(0.5)
        expect(label.scroll, at).toBeLessThanOrEqual(0)
        expect(label.split, at).toEqual([])
        expect(label.size, at).toBe(m.style.size)
        expect(label.weight, at).toBe(m.style.weight)
        expect(label.color, at).toBe(m.style.color)
      }
      expect(m.between, where).toHaveLength(4)
      for (const gap of m.between) {
        expect(gap, where).toBeCloseTo(block, 0)
        for (const near of m.within) expect(gap, where).toBeGreaterThan(near)
      }
    },
  )
})

test('[web-content-items/R13-S5] Every full name wraps in the editor head', async ({
  context,
}) => {
  test.setTimeout(300_000)
  await eachCombination(
    context,
    async (page, fixture, { lang, json, width }) => {
      for (const { code, names, icon } of CATALOGUE) {
        await fixture.openItem(code)
        const m = await page.evaluate(() => {
          const heading = document.getElementById('item-editor-heading')!
          const head = heading.closest('div[class*="head"]') ?? heading
          const rect = heading.getBoundingClientRect()
          const mark = heading
            .parentElement!.parentElement!.querySelector(
              'span[aria-hidden="true"]',
            )!
            .getBoundingClientRect()
          return {
            text: heading.textContent,
            over: heading.scrollWidth - heading.clientWidth,
            overflow: getComputedStyle(heading).textOverflow,
            split: window.__measure.split(heading),
            headScroll: head.scrollWidth - head.clientWidth,
            pageScroll:
              document.documentElement.scrollWidth -
              document.documentElement.clientWidth,
            iconWidth: mark.width,
            iconRight: mark.right,
            headingLeft: rect.left,
            iconSize: window.__measure.token('var(--icon-size)'),
          }
        })
        const at = `${code} ${lang} ${width}`
        expect(m.text, at).toBe(text(json, names.full))
        expect(m.overflow, at).not.toBe('ellipsis')
        expect(m.over, at).toBeLessThanOrEqual(0)
        expect(m.split, at).toEqual([])
        expect(m.headScroll, at).toBeLessThanOrEqual(0)
        expect(m.pageScroll, at).toBeLessThanOrEqual(0)
        expect(m.iconWidth, `${at} ${icon}`).toBeCloseTo(m.iconSize, 0)
        expect(m.iconRight, at).toBeLessThanOrEqual(m.headingLeft + 0.5)
      }
    },
  )
})
