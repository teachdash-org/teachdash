import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi, tabKey } from './accounts'
import { csrf, post } from './itemSetup'
import { settle, stableBox } from './layout'
import {
  expectNoSideScroll,
  expectTabbedInputsClearOfTabBar,
  gapSegment,
  longLesson,
  textSegment,
  type SeedItem,
  type SeedLesson,
} from './studentSetup'

// The teacher's lesson preview (web-content-items R21, R22) against the real backend: a
// teacher builds a course through the API and the page opens the preview by its address
// (the Preview link and its clicks are in the lesson page specs).

type Seeded = { courseId: string; lessonId: string }

const theory: SeedItem = {
  type: 'theory',
  title: 'Hello',
  payload: { text: 'Say **hello**.' },
}
const gapFill = (...answers: string[]): SeedItem => ({
  type: 'gap-fill',
  title: null,
  payload: {
    segments: [
      textSegment('I have a '),
      gapSegment(...answers),
      textSegment(' and a '),
      gapSegment('dog'),
      textSegment('.'),
    ],
  },
})
const presentSimple = (secret = 'zebra'): SeedLesson => ({
  title: 'Present Simple',
  open: false,
  parts: [
    { title: 'Warm-up', items: [theory] },
    { title: 'Practice', items: [gapFill(secret)] },
  ],
})

// The teacher the page is logged in as builds a course with one lesson through the API.
async function seedLesson(
  page: Page,
  lesson: SeedLesson,
  courseTitle = 'English B1',
  language = 'en',
): Promise<Seeded> {
  const course = await post(page, 'teacher/courses', {
    title: courseTitle,
    instructionLanguage: language,
    targetLanguage: null,
  })
  const base = `teacher/courses/${course.id}`
  const created = await post(page, `${base}/lessons`, { title: lesson.title })
  for (const part of lesson.parts) {
    const path = `${base}/lessons/${created.id}/parts`
    const madePart = await post(page, path, { title: part.title })
    for (const item of part.items) {
      const body: Record<string, unknown> = {
        type: item.type,
        payload: item.payload,
      }
      if (item.title) body.title = item.title
      await post(page, `${path}/${madePart.id}/items`, body)
    }
  }
  return { courseId: String(course.id), lessonId: String(created.id) }
}

const previewUrl = (seed: Seeded) =>
  `/teacher/courses/${seed.courseId}/lessons/${seed.lessonId}/preview`
const h1 = (page: Page) => page.getByRole('heading', { level: 1 })
const gaps = (page: Page) =>
  page.getByRole('textbox', { name: /^(Gap|Пропуск) \d+$/ })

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

test('[web-content-items/R22-S1] The saved lesson is shown in order, with the requests of the page only and no accepted answer', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const seed = await seedLesson(page, presentSimple())
  const requests: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname.startsWith('/api/')) {
      requests.push(`${request.method()} ${url.pathname}`)
    }
  })

  await page.goto(previewUrl(seed))

  await expect(h1(page)).toHaveText('Present Simple')
  await expect(
    page
      .getByRole('heading', { level: 2 })
      .or(page.getByRole('heading', { level: 3 })),
  ).toHaveText(['Warm-up', 'Hello', 'Practice'])
  await expect(page.getByText('hello', { exact: true })).toBeVisible()
  await expect(gaps(page)).toHaveCount(2)
  await expect(page.getByRole('heading', { level: 3 })).toHaveCount(1)
  // the accepted answer is nowhere in the text, a value or an attribute
  const html = await page.content()
  expect(html).not.toContain('zebra')
  for (const input of await gaps(page).all())
    await expect(input).toHaveValue('')

  const api = requests.filter((entry) => !entry.endsWith('/api/me'))
  const teacher = api.filter((entry) => entry.includes('/api/teacher/'))
  const base = `/api/teacher/courses/${seed.courseId}`
  expect(teacher.filter((entry) => entry.endsWith(`${base}`))).toHaveLength(1)
  expect(
    teacher.filter((entry) => entry.endsWith(`${base}/lessons`)),
  ).toHaveLength(1)
  expect(
    teacher.filter((entry) =>
      entry.endsWith(`/lessons/${seed.lessonId}/parts`),
    ),
  ).toHaveLength(1)
  expect(teacher.filter((entry) => entry.endsWith('/items'))).toHaveLength(2)
  expect(api.filter((entry) => entry.includes('/api/student/'))).toEqual([])
  expect(api.filter((entry) => entry.includes('answer'))).toEqual([])
})

test('[web-content-items/R22-S1] A Cyrillic lesson reads in Russian with «Пропуск 1» and no accepted answer', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const seed = await seedLesson(
    page,
    {
      title: 'Простое настоящее',
      open: false,
      parts: [
        {
          title: 'Практика',
          items: [
            {
              type: 'gap-fill',
              title: null,
              payload: {
                segments: [textSegment('У меня '), gapSegment('зебра')],
              },
            },
          ],
        },
      ],
    },
    'Русский',
    'ru',
  )
  await page.goto('/teacher')
  await chooseLanguage(page, 'ru')

  await page.goto(previewUrl(seed))

  await expect(h1(page)).toHaveText('Простое настоящее')
  await expect(page.getByRole('textbox', { name: 'Пропуск 1' })).toHaveValue('')
  await expect(page.getByText(ru.lessonPreview.notice)).toBeVisible()
  expect(await page.content()).not.toContain('зебра')
})

for (const width of [1280, 1920]) {
  test(`[web-content-items/R22-S2] The reading column, the back link and the notice at ${width} px`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
    const seed = await seedLesson(page, presentSimple())
    await page.goto(previewUrl(seed))
    await expect(h1(page)).toHaveText('Present Simple')
    await expect(gaps(page).first()).toBeVisible()
    await settle(page)

    const main = page.locator('main')
    await expect(main).toHaveCSS(
      'background-color',
      await tokenOf(page, 'background-color', '--color-surface'),
    )
    // the text column is --reading-width wide and centred in the area
    const reading = parseFloat(await tokenOf(page, 'width', '--reading-width'))
    const sides = await main.evaluate((node) => {
      const style = getComputedStyle(node)
      return {
        left: parseFloat(style.paddingLeft),
        right: parseFloat(style.paddingRight),
        inner: node.getBoundingClientRect().width,
      }
    })
    expect(sides.inner - sides.left - sides.right).toBeCloseTo(reading, 0)
    expect(sides.left).toBeCloseTo(sides.right, 0)
    const text = await page
      .getByText('Say', { exact: false })
      .first()
      .evaluate((node) => {
        const style = getComputedStyle(node)
        return {
          size: parseFloat(style.fontSize),
          line: parseFloat(style.lineHeight),
        }
      })
    expect(text.size).toBeCloseTo(
      parseFloat(await tokenOf(page, 'font-size', '--text-reading')),
      1,
    )
    expect(text.line / text.size).toBeCloseTo(1.6, 1)

    // the order: back link, h1, notice, first part
    const back = page.getByRole('link', { name: 'Back: Present Simple' })
    const notice = page.getByText(en.lessonPreview.notice)
    const part = page.getByRole('heading', { level: 2, name: 'Warm-up' })
    const boxes = [
      await stableBox(back),
      await stableBox(h1(page)),
      await stableBox(notice),
      await stableBox(part),
    ]
    for (let at = 1; at < boxes.length; at += 1) {
      expect(boxes[at].y).toBeGreaterThan(boxes[at - 1].y)
    }
    await expect(back).toHaveCSS(
      'font-size',
      await tokenOf(page, 'font-size', '--text-base'),
    )
    await expect(part).toHaveCSS(
      'font-size',
      await tokenOf(page, 'font-size', '--text-large'),
    )
    await expect(part).toHaveCSS('font-weight', '600')
    await expect(
      page.getByRole('heading', { level: 3, name: 'Hello' }),
    ).toHaveCSS('font-size', await tokenOf(page, 'font-size', '--text-reading'))

    // no side panel, lesson tree or progress bar; one main and one h1
    await expect(page.getByRole('complementary')).toHaveCount(0)
    await expect(page.getByRole('tree')).toHaveCount(0)
    await expect(page.getByRole('progressbar')).toHaveCount(0)
    await expect(page.locator('main')).toHaveCount(1)
    await expect(h1(page)).toHaveCount(1)
    await expect(
      page.getByRole('link', { name: en.rail.courses }),
    ).toHaveAttribute('aria-current', 'page')
  })
}

test('[web-content-items/R22-S4] A typed answer stays local: no request, no form, no Send, empty after a reload', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const seed = await seedLesson(page, presentSimple())
  await page.addInitScript(() => {
    const sent: string[] = []
    ;(window as unknown as { __beacons: string[] }).__beacons = sent
    navigator.sendBeacon = (url) => {
      sent.push(String(url))
      return true
    }
    const open = XMLHttpRequest.prototype.open
    XMLHttpRequest.prototype.open = function (
      this: XMLHttpRequest,
      method: string,
      url: string | URL,
      ...rest: unknown[]
    ) {
      sent.push(`xhr ${method} ${url}`)
      return (open as (...args: unknown[]) => void).call(
        this,
        method,
        url,
        ...rest,
      )
    } as typeof open
  })
  const requests: string[] = []
  page.on('request', (request) => {
    requests.push(`${request.method()} ${new URL(request.url()).pathname}`)
  })
  await page.goto(previewUrl(seed))
  await expect(gaps(page)).toHaveCount(2)
  await settle(page)
  const loaded = requests.length
  const beacons = await page.evaluate(
    () => (window as unknown as { __beacons: string[] }).__beacons.length,
  )

  await gaps(page).first().fill('cat')
  await gaps(page).first().press('Enter')
  await gaps(page).nth(1).fill('dog')

  await expect(gaps(page).first()).toHaveValue('cat')
  await expect(gaps(page).nth(1)).toHaveValue('dog')
  const main = page.locator('main')
  await expect(main.locator('form')).toHaveCount(0)
  await expect(main.getByRole('button')).toHaveCount(0)
  await expect(main.locator('[aria-live]')).toHaveCount(0)
  await expect(page.getByRole('status')).toHaveCount(1)
  await expect(page.getByRole('status')).toHaveText(en.lessonPreview.notice)
  await settle(page)
  expect(requests.length).toBe(loaded)
  expect(requests.filter((entry) => entry.includes('/api/student/'))).toEqual(
    [],
  )
  expect(requests.filter((entry) => !entry.startsWith('GET'))).toEqual([])
  expect(
    await page.evaluate(
      () => (window as unknown as { __beacons: string[] }).__beacons.length,
    ),
  ).toBe(beacons)

  await page.reload()
  await expect(gaps(page).first()).toHaveValue('')
  await expect(gaps(page).nth(1)).toHaveValue('')
})

test('[web-content-items/R21-S7] A teacher whose session ended before the first load sees the login page and the session-ended message, with no lesson title', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const seed = await seedLesson(page, presentSimple())
  // the app is loaded and the teacher is known; the browser then loses the session cookies,
  // so the first request of the preview page is answered 401 by the real backend
  await page.goto(lessonUrl(seed))
  const link = page.getByRole('link', { name: 'Preview: Present Simple' })
  await expect(link).toBeVisible()
  // the load of the lesson (title above, parts and items below) must end before the
  // session is cut, or its 401 sends the app to the login page and detaches the link
  for (const part of ['Warm-up', 'Practice']) {
    await expect(
      page
        .getByRole('list', { name: `Items in “${part}”` })
        .getByRole('button'),
    ).toHaveCount(1)
  }
  await page.context().clearCookies()

  await link.click()

  await expect(h1(page)).toHaveText(en.login.title)
  await expect(page.getByText(en.login.sessionEnded)).toBeVisible()
  await expect(page.getByText('Present Simple')).toHaveCount(0)
  await expect(page.getByText('Warm-up')).toHaveCount(0)
})

test("[web-content-items/R22-S9] Teacher B opening teacher A's lesson sees the not-found state and nothing of A's lesson", async ({
  page,
  playwright,
  baseURL,
  browser,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const secret = 'Anna secret lesson'
  const a = await seedLesson(page, {
    ...presentSimple('quokka'),
    title: secret,
  })

  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1280, height: 800 },
  })
  try {
    const other = await context.newPage()
    await createTeacherAndLoginInUi(other, playwright, baseURL, 'Boris')
    const b = await seedLesson(other, presentSimple('okapi'), 'Boris course')

    // A's course and lesson, then A's lesson id under B's own course
    for (const address of [
      previewUrl(a),
      `/teacher/courses/${b.courseId}/lessons/${a.lessonId}/preview`,
    ]) {
      await other.goto(address)
      await expect(other.getByRole('alert')).toHaveText(en.parts.lessonNotFound)
      await expect(h1(other)).toHaveText(en.parts.pageTitleFallback)
      const course = other.getByRole('link', { name: en.parts.toCourse })
      await expect(course).toBeVisible()
      await expect(other.getByText(en.lessonPreview.notice)).toHaveCount(0)
      await expect(other.getByRole('heading', { level: 2 })).toHaveCount(0)
      await expect(other.getByRole('heading', { level: 3 })).toHaveCount(0)
      const html = await other.content()
      for (const word of [secret, 'Warm-up', 'Practice', 'Hello', 'quokka']) {
        expect(html, word).not.toContain(word)
      }
      // the back link above the h1 stays on a wide screen
      await expect(other.getByRole('link', { name: /^Back:/ })).toBeVisible()
    }
  } finally {
    await context.close()
  }
})

for (const width of [360, 320]) {
  for (const language of ['en', 'ru'] as const) {
    test(`[web-content-items/R22-S12] The long lesson fits ${width} px in ${language}`, async ({
      page,
      playwright,
      baseURL,
      browserName,
    }) => {
      const copy = language === 'en' ? en : ru
      await page.setViewportSize({ width, height: 800 })
      await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
      const long = longLesson('W')
      long.parts[0].items.push({
        type: 'theory',
        title: 'Formula',
        payload: {
          text: [
            `Long ${'V'.repeat(300)}`,
            '',
            '| one | two | three | four | five | six |',
            '|---|---|---|---|---|---|',
            `| ${'a'.repeat(40)} | b | c | d | e | f |`,
            '',
            'Pythagoras: $x^2 + y^2 = z^2$',
          ].join('\n'),
        },
      })
      const seed = await seedLesson(page, long)
      if (language === 'ru') {
        await page.goto('/teacher')
        await chooseLanguage(page, 'ru')
      }
      await page.goto(previewUrl(seed))
      await expect(h1(page)).toBeVisible()
      await expect(gaps(page)).toHaveCount(25)
      await settle(page)

      await expectNoSideScroll(page, `${width} ${language}`)
      for (const heading of [
        h1(page),
        page.getByRole('heading', { level: 2 }),
        page.getByText(copy.lessonPreview.notice),
      ]) {
        const box = await stableBox(heading)
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(width)
        expect(
          await heading.evaluate((node) => node.scrollWidth - node.clientWidth),
        ).toBeLessThanOrEqual(0)
      }
      expect(
        await page
          .getByText('W'.repeat(500), { exact: false })
          .last()
          .evaluate((node) => node.scrollWidth - node.clientWidth),
      ).toBeLessThanOrEqual(0)
      // the title bar shows the back button and the parent line
      await expect(page.locator('[data-frame-back]')).toBeVisible()
      await expect(
        page.locator('main p').filter({ hasText: 'English B1' }).first(),
      ).toHaveText('English B1')
      // a focused gap is not hidden by the tab bar
      await expectTabbedInputsClearOfTabBar(
        page,
        gaps(page),
        tabKey(browserName),
        copy.rail.label,
        width,
      )
      await expectNoSideScroll(page, `${width} ${language} after focus`)
    })
  }
}

// The Preview link of the outline head (web-content-items R21).

const lessonUrl = (seed: Seeded) =>
  `/teacher/courses/${seed.courseId}/lessons/${seed.lessonId}`
const greetings = (title = 'Greetings'): SeedLesson => ({
  title,
  open: false,
  parts: [{ title: 'Vocabulary', items: [theory] }],
})
const previewOf = (page: Page, title = 'Greetings') =>
  page.getByRole('link', { name: `Preview: ${title}`, exact: true })
const renameOf = (page: Page, title = 'Greetings') =>
  page.getByRole('button', { name: `Rename: ${title}`, exact: true })
const textOf = (page: Page) =>
  page.getByRole('textbox', { name: en.items.theory.textLabel })
const rowsOf = (page: Page) =>
  page.getByRole('list', { name: 'Items in “Vocabulary”' }).getByRole('button')

test('[web-content-items/R21-S1] The link sits right of "Rename" in the quiet button look, as one real link, with its ring whole', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const seed = await seedLesson(page, greetings())

  for (const width of [1280, 1024]) {
    // given the lesson "Greetings" loaded at 80rem and wider, and at 1024 CSS px
    await page.setViewportSize({ width, height: 800 })
    await page.goto(lessonUrl(seed))
    const link = previewOf(page)
    await expect(link).toBeVisible()
    await settle(page)

    // then the link follows "Rename" on the same row, a button gap apart, with the eye and the word
    const rename = (await renameOf(page).boundingBox())!
    const box = (await link.boundingBox())!
    const gap = await tokenOf(page, 'width', '--space-button-gap')
    expect(Math.abs(box.y - rename.y), String(width)).toBeLessThanOrEqual(1)
    expect(box.x - (rename.x + rename.width), String(width)).toBeCloseTo(
      parseFloat(gap),
      0,
    )
    expect(await link.locator('svg').count()).toBe(1)
    await expect(link).toHaveText('Preview')
    // and it is the only such link, an `a` with the preview address, no button
    await expect(page.getByRole('link', { name: /^Preview/ })).toHaveCount(1)
    await expect(page.getByRole('button', { name: /Preview/ })).toHaveCount(0)
    await expect(link).toHaveAttribute('href', `${previewUrl(seed)}`)

    // and the look of the quiet button: transparent, weight 600, the control height
    const look = await link.evaluate((el) => {
      const style = getComputedStyle(el)
      return [style.backgroundColor, style.fontWeight, el.tagName]
    })
    expect(look).toEqual(['rgba(0, 0, 0, 0)', '600', 'A'])
    expect(box.height).toBeCloseTo(
      parseFloat(await tokenOf(page, 'width', '--control-height')),
      0,
    )

    // and the ring is whole: no ancestor up to the page clips it, and it is a solid 2px
    await renameOf(page).focus()
    await page.keyboard.press(tabKey(browserName))
    await expect(link).toBeFocused()
    const ring = await link.evaluate((el) => {
      const style = getComputedStyle(el)
      const clippers: string[] = []
      for (let up = el.parentElement; up; up = up.parentElement) {
        const overflow = getComputedStyle(up).overflow
        if (/hidden|clip/.test(overflow) && up.tagName !== 'HTML') {
          clippers.push(up.tagName)
        }
      }
      return [style.outlineStyle, parseFloat(style.outlineWidth), clippers]
    })
    expect(ring, String(width)).toEqual(['solid', 2, []])

    // and, where the device hovers, the hover fill is the sunken surface
    if (await page.evaluate(() => matchMedia('(hover: hover)').matches)) {
      await link.hover()
      const sunken = await tokenOf(
        page,
        'background-color',
        '--color-surface-sunken',
      )
      const expected = await page.evaluate((value) => {
        const probe = document.createElement('div')
        probe.style.backgroundColor = value
        document.body.append(probe)
        const color = getComputedStyle(probe).backgroundColor
        probe.remove()
        return color
      }, sunken)
      await expect
        .poll(() => link.evaluate((el) => getComputedStyle(el).backgroundColor))
        .toBe(expected)
    }
  }
})

test('[web-content-items/R21-S3] The tab order is "Rename", "Preview", then the skip link, and Enter opens the preview without a reload', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const seed = await seedLesson(page, greetings())
  const tab = tabKey(browserName)
  // given the lesson page with an item selected and no unsaved changes
  await page.goto(lessonUrl(seed))
  await rowsOf(page).first().click()
  await expect(textOf(page)).toBeVisible()
  const skip = page.getByRole('link', { name: en.items.editor.skip }).first()

  // when the teacher tabs forward from the last stop of the lesson tree
  await page.getByRole('button', { name: en.lessons.add }).focus()
  await page.keyboard.press(tab)

  // then the order is "Rename", "Preview", "Select", "Import from a file", "Start live
  // lesson", the skip link
  const select = page.getByRole('button', {
    name: en.homeworkSelect.start,
    exact: true,
  })
  await expect(renameOf(page)).toBeFocused()
  await page.keyboard.press(tab)
  await expect(previewOf(page)).toBeFocused()
  await page.keyboard.press(tab)
  await expect(select).toBeFocused()
  const entry = page.getByRole('link', { name: en.imports.entry, exact: true })
  await page.keyboard.press(tab)
  await expect(entry).toBeFocused()
  const start = page.getByRole('button', {
    name: en.live.start.action,
    exact: true,
  })
  await page.keyboard.press(tab)
  await expect(start).toBeFocused()
  await page.keyboard.press(tab)
  await expect(skip).toBeFocused()

  // and Shift+Tab from the skip link goes back over the same stops to "Rename"
  await page.keyboard.press(`Shift+${tab}`)
  await expect(start).toBeFocused()
  await page.keyboard.press(`Shift+${tab}`)
  await expect(entry).toBeFocused()
  await page.keyboard.press(`Shift+${tab}`)
  await expect(select).toBeFocused()
  await page.keyboard.press(`Shift+${tab}`)
  await expect(previewOf(page)).toBeFocused()
  await page.keyboard.press(`Shift+${tab}`)
  await expect(renameOf(page)).toBeFocused()

  // and Enter on "Preview" opens the preview with no reload
  await previewOf(page).focus()
  await page.evaluate(() => {
    ;(window as unknown as { kept: boolean }).kept = true
  })
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`${previewUrl(seed)}$`))
  await expect(h1(page)).toBeFocused()
  expect(
    await page.evaluate(() => (window as unknown as { kept?: boolean }).kept),
  ).toBe(true)
})

test('[web-content-items/R21-S5] A plain click with unsaved changes asks "Discard changes?"; "Keep editing" returns focus to the link and "Discard changes" opens the preview', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const seed = await seedLesson(page, greetings())
  // given an item with unsaved changes
  await page.goto(lessonUrl(seed))
  await rowsOf(page).first().click()
  const saved = await textOf(page).inputValue()
  await textOf(page).fill('Typed, not saved')
  const dialog = page.getByRole('dialog', { name: en.items.discard.title })

  // when the teacher presses "Preview", then "Keep editing"
  await previewOf(page).click()

  // then the dialog opens, the address is unchanged and "Keep editing" keeps the text and
  // returns the focus to the link
  await expect(dialog).toBeVisible()
  await expect(page).toHaveURL(/\?item=/)
  await dialog.getByRole('button', { name: en.items.discard.cancel }).click()
  await expect(dialog).toHaveCount(0)
  await expect(textOf(page)).toHaveValue('Typed, not saved')
  await expect(previewOf(page)).toBeFocused()

  // and "Discard changes" opens the preview, focused on its h1
  await previewOf(page).click()
  await dialog.getByRole('button', { name: en.items.discard.confirm }).click()
  await expect(page).toHaveURL(new RegExp(`${previewUrl(seed)}$`))
  await expect(h1(page)).toBeFocused()
  await expect(h1(page)).toHaveText('Greetings')

  // and the lesson page opened again shows the saved item
  await page.getByRole('link', { name: 'Back: Greetings' }).first().click()
  await rowsOf(page).first().click()
  await expect(textOf(page)).toHaveValue(saved)
})

test('[web-content-items/R21-S6] A modified or middle click opens the saved version in a new tab with no dialog, and the first tab keeps its unsaved text', async ({
  page,
  context,
  playwright,
  baseURL,
  browserName,
}) => {
  test.skip(
    browserName === 'webkit',
    'Playwright WebKit does not open a tab on a modified click',
  )
  await page.setViewportSize({ width: 1280, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const seed = await seedLesson(page, greetings())
  // given an item with unsaved changes
  await page.goto(lessonUrl(seed))
  await rowsOf(page).first().click()
  await textOf(page).fill('Typed, not saved')

  const clicks: Parameters<ReturnType<typeof previewOf>['click']>[0][] = [
    { modifiers: ['ControlOrMeta'] },
    { modifiers: ['Shift'] },
    { button: 'middle' },
  ]
  for (const click of clicks) {
    // when the teacher clicks the link with a modifier or the middle button
    const opened = context.waitForEvent('page')
    await previewOf(page).click(click)
    const tab = await opened
    await tab.waitForLoadState()

    // then no dialog opens, the new tab shows the saved version and this tab keeps its text
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(textOf(page)).toHaveValue('Typed, not saved')
    await expect(tab).toHaveURL(new RegExp(`${previewUrl(seed)}$`))
    await expect(tab.getByRole('heading', { level: 1 })).toHaveText('Greetings')
    await expect(tab.getByText('Say')).toBeVisible()
    await expect(tab.getByText('Typed, not saved')).toHaveCount(0)
    await tab.close()
  }
})

// "Select" is shown with its whole label and overlaps neither of the head's other controls.
async function expectSelectClear(page: Page, name: string, others: Locator[]) {
  const select = page.getByRole('button', { name, exact: true })
  await expect(select).toHaveText(name)
  expect(await select.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  )
  const a = (await select.boundingBox())!
  for (const other of others) {
    const b = (await other.boundingBox())!
    expect(
      a.x + a.width <= b.x + 0.5 ||
        b.x + b.width <= a.x + 0.5 ||
        a.y + a.height <= b.y + 0.5 ||
        b.y + b.height <= a.y + 0.5,
    ).toBe(true)
  }
}

test('[web-content-items/R21-S10] In Russian the head row reads «Переименовать» and «Посмотреть» and fits 360 and 320 px with a 200-letter title', async ({
  page,
  playwright,
  baseURL,
}) => {
  const long = 'Я'.repeat(200)
  await page.setViewportSize({ width: 1280, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Анна')
  const seed = await seedLesson(page, greetings(long))
  await chooseLanguage(page, 'ru')

  for (const width of [1280, 360, 320]) {
    // given the lesson with a 200-letter title in Russian
    await page.setViewportSize({ width, height: 800 })
    await page.goto(lessonUrl(seed))
    const link = page.getByRole('link', { name: `Посмотреть: ${long}` })
    await expect(link).toBeVisible()
    await settle(page)

    // then both labels read in full on one wrapping row, nothing overlaps, no side scroll
    await expect(link).toHaveText('Посмотреть')
    const rename = page.getByRole('button', { name: `Переименовать: ${long}` })
    await expect(rename).toHaveText('Переименовать')
    const a = (await rename.boundingBox())!
    const b = (await link.boundingBox())!
    const apart =
      a.x + a.width <= b.x + 0.5 ||
      b.x + b.width <= a.x + 0.5 ||
      a.y + a.height <= b.y + 0.5 ||
      b.y + b.height <= a.y + 0.5
    expect(apart, String(width)).toBe(true)
    expect(
      await link.evaluate((el) => el.scrollWidth <= el.clientWidth),
      String(width),
    ).toBe(true)
    const entry = page.getByRole('link', { name: ru.imports.entry })
    await expect(entry).toHaveText(ru.imports.entry)
    expect(
      await entry.evaluate((el) => el.scrollWidth <= el.clientWidth),
      String(width),
    ).toBe(true)
    await expectSelectClear(page, ru.homeworkSelect.start, [
      rename,
      link,
      entry,
    ])
    await expectSelectClear(page, ru.live.start.action, [
      rename,
      link,
      entry,
      page.getByRole('button', { name: ru.homeworkSelect.start, exact: true }),
    ])
    await expectNoSideScroll(page, `lesson page ${width}`)

    // and the preview's way back reads «Назад: ...»
    await link.click()
    await expect(h1(page)).toBeFocused()
    await expect(
      page
        .getByRole('link', { name: `Назад: ${long}` })
        .or(page.getByRole('button', { name: `Назад: ${long}` })),
    ).toBeVisible()
    await expectNoSideScroll(page, `preview ${width}`)
  }
})

test('[web-content-items/R21-S10] In English at 360 and 320 px the labels are shown and the row neither clips nor overlaps', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const long = 'Я'.repeat(200)
  const seed = await seedLesson(page, greetings(long))
  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto(lessonUrl(seed))
    const link = previewOf(page, long)
    await expect(link).toBeVisible()
    await settle(page)

    await expect(link).toHaveText('Preview')
    const rename = renameOf(page, long)
    await expect(rename).toHaveText('Rename')
    const a = (await rename.boundingBox())!
    const b = (await link.boundingBox())!
    expect(
      a.x + a.width <= b.x + 0.5 ||
        b.x + b.width <= a.x + 0.5 ||
        a.y + a.height <= b.y + 0.5 ||
        b.y + b.height <= a.y + 0.5,
    ).toBe(true)
    const entry = page.getByRole('link', { name: en.imports.entry })
    await expect(entry).toHaveText(en.imports.entry)
    expect(await entry.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    )
    await expectSelectClear(page, en.homeworkSelect.start, [
      rename,
      link,
      entry,
    ])
    await expectSelectClear(page, en.live.start.action, [
      rename,
      link,
      entry,
      page.getByRole('button', { name: en.homeworkSelect.start, exact: true }),
    ])
    expect(await link.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    )
    await expectNoSideScroll(page, `lesson page ${width} en`)
  }
})

test('[web-content-items/R21-S5] At 360 px the link in the outline view opens the preview at once, with no dialog', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const seed = await seedLesson(page, greetings())
  await page.goto(lessonUrl(seed))

  await previewOf(page).click()

  await expect(page).toHaveURL(new RegExp(`${previewUrl(seed)}$`))
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(h1(page)).toBeFocused()
  await expect(h1(page)).toHaveText('Greetings')
})

test('[web-content-items/R21-S2] The row of "Rename" and "Preview" is kept while the page loads and on a load error, and nothing under the h1 moves when the link comes', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const seed = await seedLesson(page, greetings())
  const top = (locator: ReturnType<Page['locator']>) =>
    locator.evaluate((el) => el.getBoundingClientRect().top + window.scrollY)
  const parts = `**/api/teacher/courses/${seed.courseId}/lessons/${seed.lessonId}/parts`
  const main = page.getByRole('main')

  // given the parts request held
  let release: () => void = () => undefined
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(parts, async (route) => {
    await held
    await route.fallback()
  })

  // when the lesson page opens
  await page.goto(lessonUrl(seed))
  // the lesson's h1 first: before it the session guard's own "Loading…" shows, higher up
  await expect(h1(page)).toBeVisible()
  const loading = main.getByText(en.ui.loading)
  await expect(loading).toBeVisible()
  const loadingTop = await top(loading)

  // then there is no link yet, and the part list starts where "Loading…" did once it came
  const entry = page.getByRole('link', { name: en.imports.entry })
  await expect(previewOf(page)).toHaveCount(0)
  await expect(entry).toHaveCount(0)
  release()
  await expect(previewOf(page)).toBeVisible()
  await expect(entry).toBeVisible()
  await expect(renameOf(page)).toBeVisible()
  expect(await top(page.getByRole('list', { name: en.parts.listLabel }))).toBe(
    loadingTop,
  )
  await page.unroute(parts)

  // given the parts request failing
  let fail = true
  await page.route(parts, (route) =>
    fail && route.request().method() === 'GET'
      ? route.fulfill({
          status: 500,
          contentType: 'application/problem+json',
          body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
        })
      : route.fallback(),
  )
  await page.goto(lessonUrl(seed))
  const retry = main.getByRole('button', { name: en.ui.tryAgain })
  await expect(retry).toBeVisible()

  // then there is no link, the alert starts where "Loading…" did, and the link comes with nothing moving
  await expect(previewOf(page)).toHaveCount(0)
  await expect(entry).toHaveCount(0)
  expect(await top(main.getByRole('alert'))).toBe(loadingTop)
  fail = false
  await retry.click()
  await expect(previewOf(page)).toBeVisible()
  await expect(entry).toBeVisible()
  expect(await top(page.getByRole('list', { name: en.parts.listLabel }))).toBe(
    loadingTop,
  )
})

test('[web-content-items/R22-S14] Items hidden from students are left out of the preview and stay listed on the lesson page', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const course = await post(page, 'teacher/courses', {
    title: 'English B1',
    instructionLanguage: 'en',
    targetLanguage: null,
  })
  const base = `teacher/courses/${course.id}/lessons`
  const lesson = await post(page, base, { title: 'Present Simple' })
  const parts = `${base}/${lesson.id}/parts`
  const addPart = async (
    title: string,
    items: [title: string, text: string, hidden: boolean][],
  ) => {
    const part = await post(page, parts, { title })
    const path = `${parts}/${part.id}/items`
    for (const [itemTitle, text, hidden] of items) {
      const item = await post(page, path, {
        type: 'theory',
        title: itemTitle,
        payload: { text },
      })
      if (!hidden) continue
      const response = await page.request.put(
        `/api/${path}/${item.id}/teacher-only`,
        { headers: await csrf(page) },
      )
      expect(response.status()).toBe(200)
    }
  }
  await addPart('Warm-up', [
    ['Hello', 'Say hello.', false],
    ['Teacher note', 'Do not read aloud.', true],
  ])
  await addPart('Notes', [['Answers', 'Key: cat.', true]])
  await addPart('Practice', [['Drill', 'Repeat after me.', false]])
  const lessonPage = `/teacher/courses/${course.id}/lessons/${lesson.id}`

  await page.goto(`${lessonPage}/preview`)

  await expect(
    page
      .getByRole('heading', { level: 2 })
      .or(page.getByRole('heading', { level: 3 })),
  ).toHaveText(['Warm-up', 'Hello', 'Notes', 'Practice', 'Drill'])
  await expect(page.getByText(en.studentLesson.partEmpty)).toHaveCount(1)
  const html = await page.content()
  for (const text of [
    'Teacher note',
    'Do not read aloud.',
    'Answers',
    'Key: cat.',
  ]) {
    expect(html).not.toContain(text)
  }

  // the lesson page of the same lesson still lists the hidden items, with their badge
  await page.goto(lessonPage)
  for (const text of ['Do not read aloud.', 'Key: cat.']) {
    const row = page.getByRole('button', {
      name: `Theory, ${text}, ${en.items.hidden.label}`,
    })
    await expect(row).toBeVisible()
    await expect(row.getByText(en.items.hidden.label)).toBeVisible()
  }
})
