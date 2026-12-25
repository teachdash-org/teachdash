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
import { settle, stableBox } from './layout'
import {
  lessonUrl,
  seedStudent,
  textSegment,
  gapSegment,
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

// Selects the first occurrence of `word` in a text node of `root`.
async function select(root: Locator, word: string) {
  await root.evaluate((node, wanted) => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      const at = (text.textContent ?? '').indexOf(wanted)
      if (at === -1) continue
      const range = document.createRange()
      range.setStart(text, at)
      range.setEnd(text, at + wanted.length)
      getSelection()!.removeAllRanges()
      getSelection()!.addRange(range)
      return
    }
    throw new Error(`no text "${wanted}"`)
  }, word)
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

const translateButton = (page: Page, name = en.selectionTranslate.action) =>
  page.getByRole('button', { name, exact: true })

// The floating box of the button: it carries the side once it is placed.
const floatOf = (button: Locator) => button.locator('xpath=../..')

const tabBar = (page: Page) => page.locator('[data-frame-layout="tabs"]')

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
  // given a lesson much longer than the window
  const paragraphs = Array.from({ length: 60 }, (_, index) =>
    index === 40 ? 'Find apples here.' : `Line ${index} about pears.`,
  )
  const seed = await start(page, playwright, baseURL, [theory(...paragraphs)])
  const line = page.locator('p', { hasText: 'Find apples here.' })
  const button = translateButton(page)

  for (const size of [DESKTOP, PHONE]) {
    const wide = size === DESKTOP
    await page.setViewportSize(size)
    await openLesson(page, seed)

    // when the word is selected in the middle of the window
    await scrollWordTo(line, 'apples', 'top', size.height / 2)
    await settle(page)
    const before = await textBoxes(page)
    await select(line, 'apples')

    // then the button is below it, covers none of it, and nothing moved
    await expect(floatOf(button)).toHaveAttribute('data-side', 'below')
    const middle = await stableBox(button)
    expect(middle.y).toBeGreaterThanOrEqual(
      (await selectionBox(page)).bottom - 0.5,
    )
    expect(await textBoxes(page)).toEqual(before)

    // when it is selected in the last visible line
    await page.evaluate(() => getSelection()!.removeAllRanges())
    await expect(button).toHaveCount(0)
    const floor = wide ? size.height : (await stableBox(tabBar(page))).y
    await scrollWordTo(line, 'apples', 'bottom', floor - 4)
    await select(line, 'apples')

    // then from 64rem it is above, and below that it sits on the tab bar, not flipped
    await expect(floatOf(button)).toHaveAttribute(
      'data-side',
      wide ? 'above' : 'below',
    )
    const low = await stableBox(button)
    const word = await selectionBox(page)
    if (wide) {
      expect(low.y + low.height).toBeLessThanOrEqual(word.y + 0.5)
    } else {
      expect(Math.abs(low.y + low.height - floor)).toBeLessThanOrEqual(1)
    }
  }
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
  const sentence = (title: string): SeedItem => ({
    type: 'gap-fill',
    title,
    payload: {
      segments: [
        textSegment(
          `${'Read the sentence and write the missing word. '.repeat(8)}Then eat apples `,
        ),
        gapSegment('now'),
        textSegment('.'),
      ],
    },
  })
  const seed = await start(page, playwright, baseURL, [
    sentence('One'),
    sentence('Two'),
    sentence('Three'),
  ])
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
  await page.setViewportSize(PHONE)
  await openMarked(page, `/student/homework/${id}`)

  // and a word in the lowest visible line above the sticky bar
  const question = page.locator(
    `[data-question="${seed.lessons[0].itemIds[1]}"]`,
  )
  const send = page.getByRole('button', {
    name: en.homeworkPage.send.replace('{{name}}', 'Anna'),
  })
  const bar = await stableBox(send.locator('xpath=../..'))
  await scrollWordTo(question, 'apples', 'bottom', bar.y - 2)
  await select(question, 'apples')

  // then the button is on top and clear of the tab bar
  const button = translateButton(page)
  await expect(floatOf(button)).toHaveAttribute('data-side', 'below')
  const tabs = await stableBox(tabBar(page))
  const placed = await stableBox(button)
  expect(placed.y + placed.height).toBeLessThanOrEqual(tabs.y + 1)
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
    theory('Read this first.', 'Find apples here.'),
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
  await select(page.locator('p', { hasText: 'I like green apples.' }), 'apples')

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

  // and Escape returns to the button
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(button).toBeFocused()

  // and so does the close button
  await button.click()
  await expect(add).toBeVisible()
  await dialog
    .getByRole('button', { name: en.selectionTranslate.close })
    .click()
  await expect(dialog).toHaveCount(0)
  await expect(button).toBeFocused()

  // and when the selection collapses at the press, the button stays
  await button.click()
  await expect(add).toBeVisible()
  await page.evaluate(() => getSelection()!.removeAllRanges())
  // longer than the delay after which a lost selection hides the button
  await page.waitForTimeout(600)
  await expect(button).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(button).toBeFocused()
  await page.waitForTimeout(600)
  await expect(button).toBeFocused()
})
