import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { createTeacherAndLoginInUi, goToProfile, usableLink } from './accounts'
import { settle } from './layout'

const STORAGE_KEY = 'teachdash.lang'
const sizes = [
  { width: 1280, height: 800 },
  { width: 360, height: 800 },
]
const languages = [
  { code: 'ru', words: [ru.ui.show, ru.ui.hide] },
  { code: 'en', words: [en.ui.show, en.ui.hide] },
] as const

async function chooseUiLanguage(page: Page, code: 'en' | 'ru') {
  await page.evaluate(
    ([key, value]) => localStorage.setItem(key, value),
    [STORAGE_KEY, code],
  )
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', code)
}

// The toggle's box and the input's left edge and width, and the width of an offscreen
// probe button with the toggle's classes and font that holds the longer word.
async function measure(input: Locator, toggle: Locator, words: string[]) {
  const toggleWidth = async () => (await toggle.boundingBox())!.width
  const inputBox = async () => (await input.boundingBox())!
  const before = { toggle: await toggleWidth(), input: await inputBox() }
  const probe = await toggle.evaluate((button, texts) => {
    const widths = texts.map((text) => {
      const clone = button.cloneNode(false) as HTMLButtonElement
      clone.removeAttribute('aria-label')
      clone.textContent = text
      clone.style.position = 'absolute'
      clone.style.left = '-9999px'
      document.body.appendChild(clone)
      const width = clone.getBoundingClientRect().width
      clone.remove()
      return width
    })
    return Math.max(...widths)
  }, words)
  return { ...before, probe }
}

async function expectSteadyToggle(
  page: Page,
  input: Locator,
  toggle: Locator,
  words: string[],
  where: string,
) {
  await settle(page)
  const hidden = await measure(input, toggle, words)
  await toggle.click()
  await settle(page)
  const shown = await measure(input, toggle, words)
  await toggle.click()
  await settle(page)
  const again = await measure(input, toggle, words)
  for (const state of [shown, again]) {
    expect(state.toggle, `${where}: toggle width`).toBeCloseTo(hidden.toggle, 1)
    expect(state.input.x, `${where}: input left edge`).toBeCloseTo(
      hidden.input.x,
      1,
    )
    expect(state.input.width, `${where}: input width`).toBeCloseTo(
      hidden.input.width,
      1,
    )
  }
  for (const state of [hidden, shown, again]) {
    expect(
      state.toggle,
      `${where}: toggle holds the longer word`,
    ).toBeGreaterThanOrEqual(state.probe - 0.5)
  }
  const scroll = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(scroll.scroll, `${where}: horizontal scroll`).toBeLessThanOrEqual(
    scroll.client,
  )
}

function toggleOf(input: Locator) {
  return input.locator('xpath=following-sibling::button')
}

test('[web-client/R45-S1] The profile password fields do not shift', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await goToProfile(page)
  for (const language of languages) {
    await chooseUiLanguage(page, language.code)
    const text = language.code === 'ru' ? ru : en
    for (const size of sizes) {
      await page.setViewportSize(size)
      const input = page.getByLabel(text.profile.newPassword, { exact: true })
      await expectSteadyToggle(
        page,
        input,
        toggleOf(input),
        [...language.words],
        `profile ${language.code} ${size.width}`,
      )
    }
  }
})

test('[web-client/R45-S2] Login and set-password do not shift', async ({
  page,
}) => {
  await usableLink(page)
  for (const language of languages) {
    const text = language.code === 'ru' ? ru : en
    for (const size of sizes) {
      await page.setViewportSize(size)
      await page.goto('/login')
      await chooseUiLanguage(page, language.code)
      const login = page.getByLabel(text.login.password, { exact: true })
      await expectSteadyToggle(
        page,
        login,
        toggleOf(login),
        [...language.words],
        `login ${language.code} ${size.width}`,
      )
      await page.goto('/set-password#token=abc')
      for (const label of [
        text.setPassword.password,
        text.setPassword.confirm,
      ]) {
        const input = page.getByLabel(label, { exact: true })
        await expectSteadyToggle(
          page,
          input,
          toggleOf(input),
          [...language.words],
          `set-password ${label} ${language.code} ${size.width}`,
        )
      }
    }
  }
})

// A long Russian phrase. Which word prefix and which width of the heading plain wrap sets
// unevenly depends on the font, which differs between platforms, so the test searches
// for both instead of assuming them.
const LONG_PHRASE =
  'Как мы с ним шли по лесу и вдруг нашли там старый дом у реки, где жил наш дед и все его друзья'

type Pick = {
  title: string | null
  width: number
  diagnostics: string
}

// Searches word prefixes of the phrase and widths of the heading (at most its width on the
// phone) in steps of 2px, for the pair where `text-wrap: wrap` sets exactly 2 lines and
// `text-wrap: balance` also sets 2 lines with the largest gain in shortest-to-longest ratio
// (no fixed threshold: the font decides how uneven plain wrap can get; the phrase is made of
// short words so that break opportunities are dense). It measures on a clone of the heading (same styles) so the
// page keeps its balanced heading. Line widths come from a Range over the text; the Range
// rects hold no trailing space. Waits for the fonts first.
async function pickUnevenTitle(heading: Locator): Promise<Pick> {
  return heading.evaluate(async (element, phrase) => {
    await document.fonts.ready
    const widths = (node: Element) => {
      const range = document.createRange()
      range.selectNodeContents(node)
      const lines = new Map<number, { left: number; right: number }>()
      for (const rect of Array.from(range.getClientRects())) {
        if (rect.width === 0) continue
        const key = Math.round(rect.top)
        const line = lines.get(key)
        lines.set(key, {
          left: Math.min(line?.left ?? rect.left, rect.left),
          right: Math.max(line?.right ?? rect.right, rect.right),
        })
      }
      return Array.from(lines.values()).map((line) => line.right - line.left)
    }
    const full = element.getBoundingClientRect().width
    const style = getComputedStyle(element)
    const clone = element.cloneNode(false) as HTMLElement
    clone.removeAttribute('id')
    clone.style.textWrap = 'wrap'
    element.after(clone)
    const tried: string[] = []
    const words = phrase.split(' ')
    const ratioOf = (lines: number[]) => Math.min(...lines) / Math.max(...lines)
    let picked: Pick | null = null
    let bestGain = 0
    let lowestPlain = 1
    for (let count = 3; count <= words.length; count++) {
      const title = words.slice(0, count).join(' ')
      clone.textContent = title
      for (let width = Math.floor(full); width >= 100; width -= 2) {
        clone.style.maxWidth = `${width}px`
        clone.style.textWrap = 'wrap'
        const plain = widths(clone)
        if (plain.length !== 2) continue
        clone.style.textWrap = 'balance'
        const balanced = widths(clone)
        if (balanced.length !== 2) continue
        lowestPlain = Math.min(lowestPlain, ratioOf(plain))
        const gain = ratioOf(balanced) - ratioOf(plain)
        if (count % 4 === 0 && width % 20 === 0) {
          tried.push(
            `${count}w@${width}:plain[${plain.map(Math.round)}] bal[${balanced.map(Math.round)}]`,
          )
        }
        if (gain > bestGain) {
          bestGain = gain
          picked = { title, width, diagnostics: '' }
        }
      }
    }
    clone.remove()
    const diagnostics =
      `h1 width ${full}, font ${style.fontFamily} ${style.fontSize}, ` +
      `fonts.status ${document.fonts.status}, lowest plain ratio ${lowestPlain.toFixed(2)}, ` +
      `best gain ${bestGain.toFixed(2)}, samples ${tried.slice(0, 40).join(' ')}`
    return picked
      ? { ...picked, diagnostics }
      : { title: null, width: full, diagnostics }
  }, LONG_PHRASE)
}

// The widths of the lines of a heading's text, from a Range over it.
async function lineWidths(heading: Locator) {
  return heading.evaluate((element) => {
    const range = document.createRange()
    range.selectNodeContents(element)
    const lines = new Map<number, { left: number; right: number }>()
    for (const rect of Array.from(range.getClientRects())) {
      if (rect.width === 0) continue
      const key = Math.round(rect.top)
      const line = lines.get(key)
      lines.set(key, {
        left: Math.min(line?.left ?? rect.left, rect.left),
        right: Math.max(line?.right ?? rect.right, rect.right),
      })
    }
    return Array.from(lines.values()).map((line) => line.right - line.left)
  })
}

test('[web-client/R46-S2] A long Russian title wraps evenly on a phone', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await page.route('**/api/teacher/courses/1', (route) =>
    route.fulfill({
      json: {
        id: '1',
        title: LONG_PHRASE,
        instructionLanguage: 'ru',
        targetLanguage: null,
      },
    }),
  )
  await page.route('**/api/teacher/courses/1/lessons', (route) =>
    route.fulfill({ json: [] }),
  )
  await page.route('**/api/teacher/courses/1/students', (route) =>
    route.fulfill({ json: [] }),
  )
  await page.evaluate(([key]) => localStorage.setItem(key, 'ru'), [STORAGE_KEY])
  await page.goto('/teacher/courses/1')
  const heading = page.getByRole('heading', { level: 1 })
  await expect(heading).toHaveText(LONG_PHRASE)
  await heading.evaluate(() => document.fonts.ready)
  await settle(page)

  // (a) the natural 360 width: balanced, no scroll, nothing cut off
  const natural = await heading.evaluate((element) => {
    const style = getComputedStyle(element)
    const root = document.documentElement
    return {
      wrap: style.textWrapStyle,
      textOverflow: style.textOverflow,
      overflow: style.overflowX,
      headingScroll: element.scrollWidth,
      headingClient: element.clientWidth,
      pageScroll: root.scrollWidth,
      pageClient: root.clientWidth,
      height: element.getBoundingClientRect().height,
      lineHeight: parseFloat(style.lineHeight),
    }
  })
  expect(natural.wrap).toBe('balance')
  expect(natural.textOverflow).toBe('clip')
  expect(natural.overflow).toBe('visible')
  expect(natural.headingScroll).toBeLessThanOrEqual(natural.headingClient)
  expect(natural.pageScroll).toBeLessThanOrEqual(natural.pageClient)
  expect(natural.height).toBeGreaterThan(natural.lineHeight * 1.5)
  await expect(heading).toHaveText(LONG_PHRASE)

  // (b) Chromium balances the lines by its own search, so it only beats plain wrap when
  // plain wrap is uneven. Fonts differ between platforms: pick a title and a width that
  // plain wrap sets unevenly here, in 2 lines, and narrow the heading to it.
  const picked = await pickUnevenTitle(heading)
  expect(
    picked.title,
    `no title and width that plain wrap sets unevenly: ${picked.diagnostics}`,
  ).not.toBeNull()
  await heading.evaluate(
    (element, [title, width]) => {
      element.textContent = title as string
      element.style.maxWidth = `${width}px`
    },
    [picked.title, picked.width],
  )
  await settle(page)
  const balanced = await lineWidths(heading)
  await heading.evaluate((element) => {
    element.style.textWrap = 'wrap'
  })
  await settle(page)
  const plain = await lineWidths(heading)
  const ratio = (widths: number[]) => Math.min(...widths) / Math.max(...widths)
  expect(plain.length).toBe(2)
  expect(balanced.length).toBe(2)
  expect(
    ratio(balanced),
    `balanced [${balanced.map(Math.round)}] plain [${plain.map(Math.round)}]: ${picked.diagnostics}`,
  ).toBeGreaterThan(ratio(plain))
})
