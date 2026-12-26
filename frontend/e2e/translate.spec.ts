import {
  expect,
  test,
  type Locator,
  type Page,
  type PlaywrightWorkerArgs,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, csrfHeaders, loginContext, tabKey } from './accounts'
import { fieldMessage, settle, stableBox } from './layout'
import {
  lessonUrl,
  seedStudent,
  textSegment,
  gapSegment,
  widenText,
  type SeedItem,
  type Seeded,
} from './studentSetup'

// Where the "Translate" button and the panel stand, and the keyboard around them, on the
// real backend's pages (web-translate R1, R4). The translate answer is mocked: the stack has
// no LLM provider. The selection is a DOM range set in the page, so no test depends on fonts.

const SKIP_WEBKIT_PHONE =
  'Mobile WebKit emulation moves no focus with the Tab key'

const DESKTOP = { width: 1280, height: 800 }
const PHONE = { width: 360, height: 740 }

const theory = (...paragraphs: string[]): SeedItem => ({
  type: 'theory',
  title: null,
  payload: { text: paragraphs.join('\n\n') },
})

// A student (native `en`) of a `ru` target course with one open lesson of these items, and a
// translate endpoint that answers `translation`.
async function start(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  items: SeedItem[],
  translation = 'яблоки',
) {
  const seed = await seedStudent(
    page,
    playwright,
    baseURL,
    [{ title: 'Fruit', open: true, parts: [{ title: 'Warm-up', items }] }],
    { targetLanguage: 'ru' },
  )
  await page.route('**/translate', (route) =>
    route.fulfill({
      json: { translation, sourceLanguage: 'ru', targetLanguage: 'en' },
    }),
  )
  return seed
}

// The course list gives the language after the page shows: a selection made before the text
// is marked offers nothing.
async function openMarked(page: Page, address: string) {
  await page.goto(address)
  await expect(page.locator('[data-translate]').first()).toBeAttached()
  await settle(page)
}

const openLesson = (page: Page, seed: Seeded) =>
  openMarked(page, lessonUrl(seed))

// Selects from the first occurrence of `from` in `root` to the end of the first `to` after it.
async function select(root: Locator, from: string, to = from) {
  await root.evaluate(
    (node, { from, to }) => {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
      const range = document.createRange()
      let started = false
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        const content = text.textContent ?? ''
        const start = started ? 0 : content.indexOf(from)
        if (start === -1) continue
        if (!started) range.setStart(text, start)
        started = true
        const end = content.indexOf(to, start)
        if (end === -1) continue
        range.setEnd(text, end + to.length)
        getSelection()!.removeAllRanges()
        getSelection()!.addRange(range)
        return
      }
      throw new Error(`no text "${from}" to "${to}"`)
    },
    { from, to },
  )
}

// Scrolls until the top or the bottom edge of `word` in `root` is at `y` of the window.
async function scrollWordTo(
  root: Locator,
  word: string,
  edge: 'top' | 'bottom',
  y: number,
) {
  const move = (scroll: boolean) =>
    root.evaluate(
      (node, { word, edge, y, scroll }) => {
        const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
        for (let text = walker.nextNode(); text; text = walker.nextNode()) {
          const at = (text.textContent ?? '').indexOf(word)
          if (at === -1) continue
          const range = document.createRange()
          range.setStart(text, at)
          range.setEnd(text, at + word.length)
          const off = range.getBoundingClientRect()[edge] - y
          if (scroll) window.scrollBy({ top: off, behavior: 'instant' })
          return Math.abs(off)
        }
        throw new Error(`no text "${word}"`)
      },
      { word, edge, y, scroll },
    )
  await move(true)
  // Fails when the page is too short to put the word there.
  await expect.poll(() => move(false)).toBeLessThanOrEqual(1)
}

// The last line of the selection, in the window.
function selectionBox(page: Page) {
  return page.evaluate(() => {
    const lines = getSelection()!.getRangeAt(0).getClientRects()
    const { left, top, width, height, bottom, right } = lines[lines.length - 1]
    return { x: left, y: top, width, height, bottom, right }
  })
}

// The whole selection, every line of it.
function selectionBounds(page: Page) {
  return page.evaluate(() => {
    const box = getSelection()!.getRangeAt(0).getBoundingClientRect()
    return { top: box.top, bottom: box.bottom, height: box.height }
  })
}

const translateButton = (page: Page, name = en.selectionTranslate.action) =>
  page.getByRole('button', { name, exact: true })

// The floating box of the button: it carries the side once it is placed.
const floatOf = (button: Locator) => button.locator('xpath=../..')

const tabBar = (page: Page) => page.locator('[data-frame-layout="tabs"]')

// `--space-group`, between the button and what it stands by, and `--space-inline`, the inset
// from the window's sides.
const GAP = 12
const INSET = 8

// Equal to a pixel.
function expectNear(actual: number, expected: number, what: string) {
  expect(Math.abs(actual - expected), `${what}: ${actual}`).toBeLessThanOrEqual(
    1,
  )
}

// By the selection, the button ends where the selection ends, as far as the window allows.
async function expectEndsWithSelection(page: Page, button: Locator) {
  const box = await stableBox(button)
  const end = await selectionBox(page)
  expectNear(
    box.x + box.width,
    Math.max(end.right, INSET + box.width),
    'the end of the button',
  )
}

const windowWidth = (page: Page) =>
  page.evaluate(() => document.documentElement.clientWidth)

// A lesson much longer than the window, with these paragraphs in its middle.
const tallLesson = (...middle: string[]) => {
  const lines = (from: number) =>
    Array.from({ length: 30 }, (_, at) => `Line ${from + at} about pears.`)
  return theory(...lines(0), ...middle, ...lines(30))
}

const ELEVEN_WORDS = 'one two three four five six seven eight nine ten eleven'

// A gap-fill item of long text, with "apples" at the start of its last line.
const sentence = (title: string): SeedItem => ({
  type: 'gap-fill',
  title,
  payload: {
    segments: [
      textSegment(
        `${'Read the sentence and write the missing word. '.repeat(8)}Then we eat\napples `,
      ),
      gapSegment('now'),
      textSegment('.'),
    ],
  },
})

// Assigns all the items of the lesson as a homework and opens it.
async function openHomework(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  seed: Seeded,
) {
  const teacher = await loginContext(
    playwright,
    baseURL,
    seed.teacher.email,
    seed.teacher.password,
  )
  const created = await teacher.post(
    `/api/teacher/courses/${seed.courseId}/students/${seed.studentId}/homework`,
    {
      headers: await csrfHeaders(teacher),
      data: { title: 'Week 1', itemIds: seed.lessons[0].itemIds },
    },
  )
  expect(created.status(), 'assigning the homework').toBe(201)
  const { id } = (await created.json()) as { id: string | number }
  await teacher.dispose()
  await openMarked(page, `/student/homework/${id}`)
}

// The points of the element's box where something else is on top of it.
function coveredPoints(target: Locator) {
  return target.evaluate((node) => {
    const box = node.getBoundingClientRect()
    const x = box.left + box.width / 2
    const y = box.top + box.height / 2
    return [
      [x, y],
      [x, box.top + 2],
      [x, box.bottom - 2],
      [box.left + 2, y],
      [box.right - 2, y],
    ].filter(([px, py]) => !node.contains(document.elementFromPoint(px, py)))
  })
}

// Where the page's own text stands.
function textBoxes(page: Page) {
  return page
    .locator('main :is(h1, h2, p)')
    .evaluateAll((nodes) =>
      nodes.map((node) => JSON.stringify(node.getBoundingClientRect())),
    )
}

test('[web-translate/R1-S22] The button stands by the selection', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a lesson much longer than the window, from 64rem
  const seed = await start(page, playwright, baseURL, [
    tallLesson('Find green\\\napples here.', ELEVEN_WORDS),
  ])
  await page.setViewportSize(DESKTOP)
  await openLesson(page, seed)
  const line = page.locator('p', { hasText: 'Find green' })
  const button = translateButton(page)

  // when words of two lines are selected in the middle of the window
  await scrollWordTo(line, 'green', 'top', DESKTOP.height / 2)
  await settle(page)
  const before = await textBoxes(page)
  await select(line, 'green', 'apples')

  // then the button is above the whole selection, covers none of it, and nothing moved
  await expect(floatOf(button)).toHaveAttribute('data-side', 'above')
  const middle = await stableBox(button)
  const both = await selectionBounds(page)
  expect(both.height, 'two lines').toBeGreaterThan(
    (await selectionBox(page)).height * 1.5,
  )
  expectNear(middle.y + middle.height, both.top - GAP, 'above the selection')
  await expectEndsWithSelection(page, button)
  expect(await textBoxes(page)).toEqual(before)

  // when a word is selected in the first visible line
  await page.evaluate(() => getSelection()!.removeAllRanges())
  await expect(button).toHaveCount(0)
  await scrollWordTo(line, 'green', 'top', 4)
  await select(line, 'green')

  // then, with no room above, it is below the end of the selection
  await expect(floatOf(button)).toHaveAttribute('data-side', 'below')
  const low = await stableBox(button)
  expectNear(low.y, (await selectionBounds(page)).bottom + GAP, 'below')

  // when more words than the limit are selected, so a hint stands beside the button
  await page.evaluate(() => getSelection()!.removeAllRanges())
  await expect(button).toHaveCount(0)
  const long = page.locator('p', { hasText: ELEVEN_WORDS })
  await scrollWordTo(long, 'one', 'top', DESKTOP.height / 2)
  await select(long, 'one', 'eleven')

  // then the button, not the hint that runs on past it, ends where the selection ends
  await expect(button).toHaveAttribute('aria-disabled', 'true')
  await expect(floatOf(button)).toHaveAttribute('data-side', 'above')
  await expectEndsWithSelection(page, button)
  const held = await stableBox(button)
  const hint = await stableBox(await fieldMessage(button))
  expect(hint.x).toBeGreaterThanOrEqual(held.x + held.width)
})

test('[web-translate/R1-S22] On the homework page the popover is above, beyond the button', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a homework longer than the window, from 64rem
  const seed = await start(
    page,
    playwright,
    baseURL,
    ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'].map(sentence),
  )
  await page.setViewportSize(DESKTOP)
  await openHomework(page, playwright, baseURL, seed)

  // and a word so close to the sticky bar that the popover below it would reach the bar
  const question = page.locator(
    `[data-question="${seed.lessons[0].itemIds[4]}"]`,
  )
  const bar = page.locator('[data-bottom-bar]')
  await expect(bar).toHaveCount(1)
  const barTop = (await stableBox(bar)).y
  await scrollWordTo(question, 'apples', 'bottom', barTop - 2)
  await select(question, 'apples')
  const button = translateButton(page)
  await expect(floatOf(button)).toHaveAttribute('data-side', 'above')

  // when
  await button.click()

  // then the popover is above the button
  const dialog = page.getByRole('dialog', {
    name: en.selectionTranslate.title,
  })
  await expect(
    dialog.getByRole('button', { name: en.selectionTranslate.add }),
  ).toBeVisible()
  const panel = await stableBox(dialog)
  const trigger = await stableBox(button)
  expectNear(panel.y + panel.height, trigger.y - GAP, 'above the button')
  expect(panel.y).toBeGreaterThanOrEqual(0)
})

test('[web-translate/R1-S28] Below 64rem the button is docked at the inline end', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a lesson much longer than a phone window, with no bottom bar
  const wrapping = `First ${'bananas '.repeat(8)}last`
  const seed = await start(page, playwright, baseURL, [
    tallLesson('Find apples here.', wrapping),
  ])
  await page.setViewportSize(PHONE)
  await openLesson(page, seed)
  const line = page.locator('p', { hasText: 'Find apples here.' })
  const button = translateButton(page)

  // when a word is selected in the middle of the window
  await scrollWordTo(line, 'apples', 'top', PHONE.height / 2)
  await settle(page)
  const before = await textBoxes(page)
  await select(line, 'apples')

  // then the button is docked on the tab bar at the inline end, and nothing moved
  await expect(floatOf(button)).toHaveAttribute('data-side', 'docked')
  const floor = (await stableBox(tabBar(page))).y
  const docked = await stableBox(button)
  expectNear(docked.y + docked.height, floor - GAP, 'on the tab bar')
  expectNear(
    docked.x + docked.width,
    (await windowWidth(page)) - INSET,
    'the inline end',
  )
  expect(await textBoxes(page)).toEqual(before)

  // when the words leave the window
  await scrollWordTo(line, 'apples', 'bottom', -20)

  // then the button is not shown
  await expect(floatOf(button)).not.toHaveAttribute('data-side', /./)

  // when a selection of two lines lies where the docked button stands
  await page.evaluate(() => getSelection()!.removeAllRanges())
  await expect(button).toHaveCount(0)
  const long = page.locator('p', { hasText: wrapping })
  await scrollWordTo(long, 'last', 'bottom', floor - 4)
  await select(long, 'First', 'last')

  // then the button stands above the selection
  await expect(floatOf(button)).toHaveAttribute('data-side', 'above')
  const above = await stableBox(button)
  expectNear(
    above.y + above.height,
    (await selectionBounds(page)).top - GAP,
    'above the selection',
  )
  await expectEndsWithSelection(page, button)
})

test('[web-translate/R1-S28] A docked hint that wraps ends at the inline end', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a window of 320 CSS px and the UI language `ru`
  const seed = await start(page, playwright, baseURL, [
    tallLesson(ELEVEN_WORDS),
  ])
  await chooseLanguage(page, 'ru')
  await page.setViewportSize({ width: 320, height: PHONE.height })
  await openLesson(page, seed)
  // wider glyphs, so the hint does not fit beside the button with the fonts of any machine
  await widenText(page, '0.1em')
  const long = page.locator('p', { hasText: ELEVEN_WORDS })
  await scrollWordTo(long, 'one', 'top', 120)

  // when more words than the limit are selected
  await select(long, 'one', 'eleven')

  // then the hint wraps under the button
  const button = translateButton(page, ru.selectionTranslate.action)
  await expect(button).toHaveAttribute('aria-disabled', 'true')
  await expect(floatOf(button)).toHaveAttribute('data-side', 'docked')
  const trigger = await stableBox(button)
  const hint = await stableBox(await fieldMessage(button))
  expect(hint.y, 'the hint wraps').toBeGreaterThanOrEqual(
    trigger.y + trigger.height,
  )

  // and the docked box, the button with it, ends at the inline end on the tab bar
  const end = (await windowWidth(page)) - INSET
  expectNear(trigger.x + trigger.width, end, 'the button')
  expectNear(hint.x + hint.width, end, 'the hint')
  expectNear(
    hint.y + hint.height,
    (await stableBox(tabBar(page))).y - GAP,
    'on the tab bar',
  )
})

test('[web-translate/R4-S1] A sheet on a phone and a popover on a desktop', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a long translation and the UI language `ru`
  const seed = await start(
    page,
    playwright,
    baseURL,
    [theory('I like green apples.')],
    'очень длинный перевод '.repeat(60),
  )
  await chooseLanguage(page, 'ru')
  const line = page.locator('p', { hasText: 'I like green apples.' })
  const dialog = page.getByRole('dialog', {
    name: ru.selectionTranslate.title,
  })

  for (const size of [PHONE, DESKTOP]) {
    await page.setViewportSize(size)
    await openLesson(page, seed)
    await select(line, 'apples')

    // when the panel is open
    await translateButton(page, ru.selectionTranslate.action).click()
    await expect(
      dialog.getByRole('button', { name: ru.selectionTranslate.add }),
    ).toBeVisible()
    const panel = await stableBox(dialog)

    // then nothing scrolls sideways and no button is clipped
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0)
    const clipped = await dialog.locator('button').evaluateAll((buttons) => {
      const frame = buttons[0]
        .closest('[role="dialog"]')!
        .getBoundingClientRect()
      return buttons.filter((button) => {
        const box = button.getBoundingClientRect()
        return (
          button.scrollWidth > button.clientWidth + 1 ||
          box.left < frame.left ||
          box.right > frame.right
        )
      }).length
    })
    expect(clipped).toBe(0)

    if (size === PHONE) {
      // a sheet: the whole width, on the tab bar, at most half the window, scrolling inside
      const bar = await stableBox(tabBar(page))
      expect(panel.x).toBeCloseTo(0, 0)
      expect(panel.width).toBeCloseTo(size.width, 0)
      expect(Math.abs(panel.y + panel.height - bar.y)).toBeLessThanOrEqual(1)
      expect(panel.height).toBeLessThanOrEqual(size.height / 2 + 1)
      expect(
        await dialog.evaluate((node) => {
          node.scrollTop = node.scrollHeight
          return node.scrollTop
        }),
      ).toBeGreaterThan(0)
    } else {
      // a popover: at most the picker width, by the selection, inside the window
      const picker = await page.evaluate(() => {
        const root = getComputedStyle(document.documentElement)
        return (
          parseFloat(root.getPropertyValue('--picker-width')) *
          parseFloat(root.fontSize)
        )
      })
      const word = await selectionBox(page)
      expect(panel.width).toBeLessThanOrEqual(picker + 0.5)
      expect(panel.x).toBeGreaterThanOrEqual(0)
      expect(panel.y).toBeGreaterThanOrEqual(0)
      expect(panel.x + panel.width).toBeLessThanOrEqual(size.width)
      expect(panel.y + panel.height).toBeLessThanOrEqual(size.height)
      expect(panel.x).toBeLessThanOrEqual(word.right)
      expect(panel.x + panel.width).toBeGreaterThanOrEqual(word.x)
      // the button may stand between the two
      expect(
        Math.max(panel.y - word.bottom, word.y - (panel.y + panel.height)),
      ).toBeLessThanOrEqual(80)
    }
  }
})

test('[web-translate/R4-S2] The homework bar and the tab bar do not hide the button or the sheet', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a homework longer than a phone window
  const seed = await start(page, playwright, baseURL, [
    sentence('One'),
    sentence('Two'),
    sentence('Three'),
  ])
  await page.setViewportSize(PHONE)
  await openHomework(page, playwright, baseURL, seed)

  // and a word at the start of the lowest visible line above the sticky bar
  const question = page.locator(
    `[data-question="${seed.lessons[0].itemIds[1]}"]`,
  )
  const bar = page.locator('[data-bottom-bar]')
  await expect(bar).toHaveCount(1)
  await scrollWordTo(question, 'apples', 'bottom', (await stableBox(bar)).y - 2)
  await select(question, 'apples')

  // then the button is docked above the homework bar, on top and clear of the tab bar
  const button = translateButton(page)
  await expect(floatOf(button)).toHaveAttribute('data-side', 'docked')
  const tabs = await stableBox(tabBar(page))
  const placed = await stableBox(button)
  expectNear(
    placed.y + placed.height,
    (await stableBox(bar)).y - GAP,
    'above the homework bar',
  )
  expect(placed.y + placed.height).toBeLessThanOrEqual(tabs.y)
  await expect.poll(() => coveredPoints(button)).toEqual([])

  // when it is pressed
  await button.click()

  // then nothing covers the sheet, which stands on the tab bar
  const sheet = page.getByRole('dialog', {
    name: en.selectionTranslate.title,
  })
  await expect(
    sheet.getByRole('button', { name: en.selectionTranslate.add }),
  ).toBeVisible()
  const box = await stableBox(sheet)
  expect(box.y + box.height).toBeLessThanOrEqual(tabs.y + 1)
  await expect.poll(() => coveredPoints(sheet)).toEqual([])
})

test('[web-translate/R4-S3] The button follows its text in the tab order', async ({
  page,
  playwright,
  baseURL,
  browserName,
  isMobile,
}) => {
  test.skip(browserName === 'webkit' && isMobile, SKIP_WEBKIT_PHONE)
  const seed = await start(page, playwright, baseURL, [
    theory(
      'Read this first.',
      'Find apples here.',
      // the link is the next tab stop after the formula, before "Translate"
      'Count $a+b$ [plums](https://example.com) here.',
    ),
    {
      type: 'test',
      title: null,
      payload: {
        questions: [
          {
            text: 'Which is a fruit?',
            multiple: false,
            options: [
              { text: 'a red apple', correct: true },
              { text: 'a table', correct: false },
            ],
          },
        ],
      },
    },
  ])
  await openLesson(page, seed)
  const button = translateButton(page)

  // given the focus at the text before a selection in a paragraph
  await page.getByText('Read this first.').click()
  await select(page.locator('p', { hasText: 'Find apples here.' }), 'apples')
  await expect(floatOf(button)).toHaveAttribute('data-side', /./)
  await expect(button).not.toBeFocused()

  // when
  await page.keyboard.press(tabKey(browserName))

  // then the button, right after the marked text, has the focus and its ring
  await expect(button).toBeFocused()
  await expect(button).toHaveCSS('outline-style', 'solid')
  expect(
    await page
      .locator('[data-translate]', { hasText: 'Find apples here.' })
      .evaluate(
        (mark) => mark.nextElementSibling?.querySelector('button')?.textContent,
      ),
  ).toBe(en.selectionTranslate.action)

  // given a selection in an option, the focus on its control; the first button, which
  // floats over the options, is dismissed before
  await page.keyboard.press('Escape')
  await expect(button).toHaveCount(0)
  const radio = page.getByRole('radio', { name: 'a red apple' })
  await radio.click()
  await expect(radio).toBeFocused()
  const option = page.locator('label', { hasText: 'a red apple' })
  await select(option, 'apple')
  await expect(floatOf(button)).toHaveAttribute('data-side', /./)
  await expect(radio).toBeFocused()

  // when
  await page.keyboard.press(tabKey(browserName))

  // then the button follows the whole label
  await expect(button).toBeFocused()
  await expect(button).toHaveCSS('outline-style', 'solid')
  expect(
    await option.evaluate(
      (label) => label.nextElementSibling?.querySelector('button')?.textContent,
    ),
  ).toBe(en.selectionTranslate.action)

  // given a selection by a formula that has the focus and is no tab stop
  await page.keyboard.press('Escape')
  await expect(button).toHaveCount(0)
  const counted = page.locator('p', { hasText: 'Count' })
  const formula = counted.locator('[data-formula="inline"]')
  await expect(formula).toHaveAttribute('tabindex', '-1')
  await formula.focus()
  await expect(formula).toBeFocused()
  await select(counted, 'here')
  await expect(floatOf(button)).toHaveAttribute('data-side', /./)
  await expect(formula).toBeFocused()

  // when
  await page.keyboard.press(tabKey(browserName))

  // then the button has the focus, not the link between the two
  await expect(button).toBeFocused()
  await expect(button).toHaveCSS('outline-style', 'solid')
})

test('[web-translate/R4-S4] Focus on open, Escape and close', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seed = await start(page, playwright, baseURL, [
    theory('I like green apples.'),
  ])
  await openLesson(page, seed)
  const button = translateButton(page)
  const dialog = page.getByRole('dialog', {
    name: en.selectionTranslate.title,
  })
  const add = dialog.getByRole('button', { name: en.selectionTranslate.add })
  const item = page.locator('[data-translate-item]')
  const line = page.locator('p', { hasText: 'I like green apples.' })
  // Both panel and button are gone, and the item has the focus.
  const expectDismissed = async () => {
    await expect(dialog).toHaveCount(0)
    await expect(button).toHaveCount(0)
    await expect(item).toBeFocused()
  }
  // The same range set again brings no button back, also after the settle delay.
  const expectStaysAway = async (word: string) => {
    await select(line, word)
    // longer than the delay after which a selection gets its button
    await page.waitForTimeout(600)
    await expect(button).toHaveCount(0)
  }
  await select(line, 'apples')

  // when it is pressed
  await button.click()

  // then the focus is on the dialog, whose controls are close, then add
  await expect(dialog).toBeFocused()
  await expect(add).toBeVisible()
  const controls = dialog.locator('button')
  await expect(controls).toHaveCount(2)
  await expect(controls.nth(0)).toHaveAccessibleName(
    en.selectionTranslate.close,
  )
  await expect(controls.nth(1)).toHaveAccessibleName(en.selectionTranslate.add)

  // and Escape removes both. A browser may drop the selection when the panel takes focus,
  // so the words are selected again just before (R4-S13 covers the dropped one).
  await select(line, 'apples')
  await page.keyboard.press('Escape')
  await expectDismissed()
  await expectStaysAway('apples')

  // and so does the close button, for other words
  await select(line, 'green')
  await button.click()
  await expect(add).toBeVisible()
  await select(line, 'green')
  await dialog
    .getByRole('button', { name: en.selectionTranslate.close })
    .click()
  await expectDismissed()
  await expectStaysAway('green')

  // and when the selection collapses at the press, the button stays with its panel
  await select(line, 'like')
  await button.click()
  await expect(add).toBeVisible()
  await page.evaluate(() => getSelection()!.removeAllRanges())
  // longer than the delay after which a lost selection hides the button
  await page.waitForTimeout(600)
  await expect(button).toBeVisible()
  await page.keyboard.press('Escape')
  await expectDismissed()
})
