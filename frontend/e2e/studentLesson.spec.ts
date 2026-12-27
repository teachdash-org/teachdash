import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { ACCEPT } from '../src/api/headers'
import { csrfHeaders, loginContext, loginInUi, tabKey } from './accounts'
import { holdRequest } from './hold'
import { settle, stableBox, visibleTextRects } from './layout'
import {
  COURSE_TITLE,
  colours,
  expectNoSideScroll,
  expectTabbedInputsClearOfTabBar,
  gapSegment,
  greetings,
  hello,
  lessonUrl,
  longLesson,
  notHidden,
  putAnswer,
  resultBlock,
  seedStudent,
  textSegment,
  traceCalls,
  type SeedItem,
  type SeedLesson,
  type Seeded,
} from './studentSetup'

// The student lesson page (web-student-content R2, R3, R4, R5) against the real backend: a
// teacher builds the course through the API and the page is logged in as the assigned
// student. The errors the backend cannot give on demand are answered by `page.route`.

const numbers: SeedLesson = {
  title: 'Numbers',
  open: false,
  parts: [{ title: 'Counting', items: [hello] }],
}
const coloursLesson: SeedLesson = { title: 'Colours', open: true, parts: [] }

const form = (page: Page, index = 0) => page.locator('form').nth(index)
const gaps = (page: Page) => page.getByRole('textbox', { name: /^Gap \d+$/ })
const gap = (page: Page, number: number, item = 0) =>
  form(page, item).getByRole('textbox', { name: `Gap ${number}`, exact: true })
const sendButton = (page: Page) =>
  page.getByRole('button', { name: en.studentLesson.check, exact: true })
// The result line of an item ("Not correct"), not the hidden words of the rows.
const resultWord = (page: Page, text: string, index = 0) =>
  form(page, index)
    .locator('p > span')
    .filter({ hasText: new RegExp(`^${text}$`) })
// The submit button, whatever it reads (its label is "Checking…" while busy).
const submit = (page: Page) => form(page).locator('button[type="submit"]')
const h1 = (page: Page) => page.getByRole('heading', { level: 1 })

async function fillGap(page: Page, number: number, value: string) {
  const input = gap(page, number)
  await input.fill(value)
  await expect(input).toHaveValue(value)
}

// Sends the way a keyboard user does: a mouse press on a button does not focus it in Safari
// (the click lands on the page area), and the focus return is about the focused control.
async function send(page: Page) {
  await sendButton(page).focus()
  await page.keyboard.press('Enter')
}

// Presses a button by the keyboard, so focus is on it before and after, in every browser.
async function activate(button: Locator) {
  await button.focus()
  await button.press('Enter')
}

async function openLesson(page: Page, seed: Seeded, index = 0) {
  await page.goto(lessonUrl(seed, index))
  await expect(h1(page)).toHaveText(seed.lessons[index].title)
  await expect(sendButton(page).first()).toBeVisible()
  await settle(page)
}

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

function problem(status: number, code: string, extra: object = {}) {
  return {
    status,
    contentType: 'application/problem+json',
    body: JSON.stringify({ status, code, ...extra }),
  }
}

const ANSWER_PUT = '**/api/student/courses/*/lessons/*/items/*/answer'
const ANSWERS = '**/api/student/courses/*/lessons/*/answers'
const LESSON = '**/api/student/courses/*/lessons/*'

function sentBodies(page: Page) {
  const bodies: unknown[] = []
  page.on('request', (request) => {
    if (request.method() === 'PUT' && request.url().endsWith('/answer')) {
      bodies.push(request.postDataJSON())
    }
  })
  return bodies
}

// What a stubbed `PUT` answers on success, and the stored entry a stubbed read returns.
const okPut = (itemId: string, result = 'correct') => ({
  json: { itemId, result, submittedAt: '2026-12-14T10:00:00Z' },
})

function entry(itemId: string, over: Record<string, unknown> = {}) {
  return {
    itemId,
    result: 'wrong',
    answer: ['kitty', 'cat', 'mat'],
    submittedAt: '2026-12-14T10:00:00Z',
    itemChanged: false,
    acceptedAnswers: [['kitty', 'cat'], ['dog'], ['mat', 'rug']],
    marks: ['correct', 'wrong', 'correct'],
    ...over,
  }
}

const SAVED = 'Your answer was sent'

// What each gap of the item is described by: its mark and right answer, '' for none.
async function expectMarks(page: Page, marks: string[], item = 0) {
  for (const [index, mark] of marks.entries()) {
    await expect(gap(page, index + 1, item)).toHaveAccessibleDescription(mark)
  }
}
const correctMark = en.studentLesson.result.correct
const wrongMark = (answer: string) =>
  `${en.studentLesson.result.wrong} Right answer: ${answer}`

// --- R2: the open from the course link --------------------------------------------------

const courseLessons = [greetings, numbers, coloursLesson]

async function toCourse(page: Page, seed: Seeded) {
  await page.getByRole('link', { name: seed.courseTitle }).click()
  await expect(page).toHaveURL(new RegExp(`/student/courses/${seed.courseId}$`))
  await expect(h1(page)).toHaveText(seed.courseTitle)
}

test('[web-student-content/R2-S1] The course opens from the course list with open and closed lessons marked', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed = await seedStudent(page, playwright, baseURL, courseLessons)
  await toCourse(page, seed)

  const list = page.getByRole('list', { name: en.studentLessons.listLabel })
  await expect(list.locator(':scope > li')).toHaveCount(3)
  await expect(list.locator(':scope > li')).toContainText([
    'Greetings',
    'Numbers',
    'Colours',
  ])
  const open = list.getByRole('link', {
    name: `Greetings ${en.lessonAccess.state.open}`,
  })
  await expect(open).toHaveAttribute(
    'href',
    `/student/courses/${seed.courseId}/lessons/${seed.lessons[0].id}`,
  )
  await expect(open).toHaveCSS('font-weight', '600')
  await expect(open.locator('svg')).toHaveCount(0)
  await expect(
    list.getByRole('link', { name: `Colours ${en.lessonAccess.state.open}` }),
  ).toHaveCount(1)
  // the word of the state is regular and muted at the base size
  const word = open.locator('span').last()
  await expect(word).toHaveText(en.lessonAccess.state.open)
  await expect(word).toHaveCSS('font-weight', '400')
  await expect(word).toHaveCSS(
    'color',
    await tokenOf(page, 'color', '--color-text-muted'),
  )
  await expect(word).toHaveCSS(
    'font-size',
    await tokenOf(page, 'font-size', '--text-base'),
  )

  // the closed row has the lock icon, the word and no link
  const closed = list.locator(':scope > li').nth(1)
  await expect(closed).toHaveText(`Numbers${en.lessonAccess.state.closed}`)
  await expect(closed.locator('svg')).toHaveCount(1)
  await expect(closed.getByRole('link')).toHaveCount(0)
})

test('[web-student-content/R2-S2] An open row is one tab stop and a closed row is none, against the real backend', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed = await seedStudent(page, playwright, baseURL, courseLessons)
  await toCourse(page, seed)
  const list = page.getByRole('list', { name: en.studentLessons.listLabel })
  await expect(list.locator(':scope > li')).toHaveCount(3)
  await settle(page)

  await h1(page).focus()
  const entered: string[] = []
  for (let step = 0; step < 40 && entered.length < 3; step += 1) {
    await page.keyboard.press(tabKey(browserName))
    const inside = await page.evaluate(() => {
      const active = document.activeElement
      return active?.closest('ul[aria-label]')
        ? (active.textContent ?? '')
        : null
    })
    if (inside !== null) entered.push(inside)
  }
  // each open row once in the list order, then the walk has gone round the page; never "Numbers"
  expect(entered.slice(0, 2)).toEqual([
    `Greetings ${en.lessonAccess.state.open}`,
    `Colours ${en.lessonAccess.state.open}`,
  ])
  expect(entered.join('|')).not.toContain('Numbers')

  const closed = list.getByRole('listitem').nth(1)
  await expect(closed).not.toHaveCSS('cursor', 'pointer')
  await closed.click()
  await expect(page).toHaveURL(new RegExp(`/courses/${seed.courseId}$`))
})

test("[web-student-content/R2-S13] An open row opens the lesson page in the app with its h1 focused, a modified click is the browser's", async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed = await seedStudent(page, playwright, baseURL, courseLessons)
  await toCourse(page, seed)
  const link = page.getByRole('link', {
    name: `Greetings ${en.lessonAccess.state.open}`,
  })
  await expect(link).toBeVisible()

  // a click with Ctrl or Cmd and the middle button are not intercepted by the app
  await page.evaluate(() => {
    const seen: boolean[] = []
    ;(window as unknown as { prevented: boolean[] }).prevented = seen
    for (const type of ['click', 'auxclick']) {
      window.addEventListener(type, (event) => {
        seen.push(event.defaultPrevented)
        event.preventDefault()
      })
    }
    ;(window as unknown as { marker: string }).marker = 'same page'
  })
  await link.click({ modifiers: ['ControlOrMeta'] })
  // (Playwright's WebKit follows a middle press in the same page, so it is not sent there)
  if (browserName !== 'webkit') await link.click({ button: 'middle' })
  expect(
    await page.evaluate(
      () => (window as unknown as { prevented: boolean[] }).prevented,
    ),
  ).toEqual(browserName === 'webkit' ? [false] : [false, false])
  await expect(page).toHaveURL(new RegExp(`/courses/${seed.courseId}$`))

  // a plain click stays in the app and focuses the h1
  await page.evaluate(() => {
    ;(window as unknown as { prevented: boolean[] }).prevented.length = 0
  })
  await page.reload()
  await expect(link).toBeVisible()
  await page.evaluate(() => {
    ;(window as unknown as { marker: string }).marker = 'same page'
  })
  await link.click()
  await expect(page).toHaveURL(
    new RegExp(`/courses/${seed.courseId}/lessons/${seed.lessons[0].id}$`),
  )
  await expect(h1(page)).toHaveText('Greetings')
  await expect(h1(page)).toBeFocused()
  expect(
    await page.evaluate(() => (window as unknown as { marker: string }).marker),
  ).toBe('same page')
  await expect(
    page.getByRole('link', { name: `Back: ${COURSE_TITLE}` }),
  ).toHaveAttribute('href', `/student/courses/${seed.courseId}`)

  // Enter on the link does the same, and the closed row stays as it is
  await page.goBack()
  const again = page.getByRole('link', {
    name: `Greetings ${en.lessonAccess.state.open}`,
  })
  await again.focus()
  await page.keyboard.press('Enter')
  await expect(h1(page)).toHaveText('Greetings')
  await expect(h1(page)).toBeFocused()
})

test('[web-student-content/R2-S14] A link row has the hover fill, the radius and a whole focus ring, a closed row has neither', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed = await seedStudent(page, playwright, baseURL, courseLessons)
  await toCourse(page, seed)
  const list = page.getByRole('list', { name: en.studentLessons.listLabel })
  const link = list.getByRole('link', {
    name: `Greetings ${en.lessonAccess.state.open}`,
  })
  await expect(link).toBeVisible()
  await settle(page)
  const sunken = await tokenOf(
    page,
    'background-color',
    '--color-surface-sunken',
  )
  const canHover = await page.evaluate(
    () => matchMedia('(hover: hover)').matches,
  )

  // the pointer over the open row: the fill where the device can hover, the radius always
  await link.hover()
  if (canHover) await expect(link).toHaveCSS('background-color', sunken)
  else await expect(link).not.toHaveCSS('background-color', sunken)
  await expect(link).toHaveCSS(
    'border-radius',
    await tokenOf(page, 'border-radius', '--radius'),
  )

  // the pointer over the closed row: no fill, no ring
  const closed = list.getByRole('listitem').nth(1)
  await closed.hover()
  await expect(closed).not.toHaveCSS('background-color', sunken)
  await expect(closed.locator('[tabindex], a, button')).toHaveCount(0)

  // focused by Tab: the global ring, whole and inside the row
  await page.mouse.move(0, 0)
  await h1(page).focus()
  await page.keyboard.press(tabKey(browserName))
  await expect(link).toBeFocused()
  await expect(link).toHaveCSS(
    'outline-width',
    await tokenOf(page, 'width', '--border-width-strong'),
  )
  await expect(link).toHaveCSS('outline-style', 'solid')
  await expect(link).toHaveCSS(
    'outline-color',
    await tokenOf(page, 'color', '--color-focus-ring'),
  )
  await expect(link).toHaveCSS('outline-offset', '-2px')
  const row = await stableBox(link)
  const band = await stableBox(list)
  expect(row.x).toBeGreaterThanOrEqual(band.x - 1)
  expect(row.x + row.width).toBeLessThanOrEqual(band.x + band.width + 1)

  // at 360 the row is as wide as the band and at least control-height high
  await page.setViewportSize({ width: 360, height: 800 })
  await settle(page)
  const narrow = await stableBox(link)
  const narrowBand = await stableBox(list)
  expect(narrow.width).toBeCloseTo(narrowBand.width, 0)
  const control = parseFloat(await tokenOf(page, 'height', '--control-height'))
  expect(narrow.height).toBeGreaterThanOrEqual(control - 0.5)
})

// --- R3: the page ----------------------------------------------------------------------

for (const width of [1024, 1023]) {
  for (const fromLink of [true, false]) {
    test(`[web-student-content/R3-S7] The back link, title bar and title at ${width} px ${fromLink ? 'from the link' : 'opened directly'}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      const seed = await seedStudent(page, playwright, baseURL, courseLessons)
      if (fromLink) {
        await toCourse(page, seed)
        await page
          .getByRole('link', {
            name: `Greetings ${en.lessonAccess.state.open}`,
          })
          .click()
      } else {
        await page.goto(lessonUrl(seed))
      }
      await expect(h1(page)).toHaveText('Greetings')
      await expect(sendButton(page)).toBeVisible()
      await settle(page)

      const wide = page.getByRole('link', { name: `Back: ${COURSE_TITLE}` })
      const bar = page.locator('[data-frame-back]')
      const target = `/student/courses/${seed.courseId}`
      if (width >= 1024) {
        await expect(wide).toHaveAttribute('href', target)
        await expect(wide).toHaveCSS(
          'font-size',
          await tokenOf(page, 'font-size', '--text-base'),
        )
        const link = await stableBox(wide)
        const title = await stableBox(h1(page))
        expect(link.y + link.height).toBeLessThanOrEqual(title.y + 1)
        await expect(bar).toHaveCount(0)
        await expect(h1(page)).toHaveCSS(
          'font-size',
          await tokenOf(page, 'font-size', '--text-title'),
        )
      } else {
        await expect(wide).toHaveCount(0)
        await expect(bar).toBeVisible()
        await expect(
          page.locator('main p').filter({ hasText: COURSE_TITLE }).first(),
        ).toHaveText(COURSE_TITLE)
        await expect(h1(page)).toHaveCSS(
          'font-size',
          await tokenOf(page, 'font-size', '--text-large'),
        )
        await bar.click()
        await expect(page).toHaveURL(new RegExp(`${target}$`))
        await page.goBack()
        await expect(h1(page)).toHaveText('Greetings')
      }
      const nav = page.getByRole('navigation', { name: en.rail.label })
      await expect(nav.locator('[aria-current="page"]')).toHaveText(
        en.rail.home,
      )
    })
  }
}

test('[web-student-content/R3-S9] A closed lesson and a lesson whose answers are gone are not available', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed = await seedStudent(page, playwright, baseURL, courseLessons)
  const course = `/student/courses/${seed.courseId}`

  const notAvailable = async () => {
    await expect(h1(page)).toHaveText(en.parts.pageTitleFallback)
    const alert = page.getByRole('alert')
    await expect(alert).toHaveText(en.studentLesson.notFound)
    await expect(
      page.getByRole('link', { name: en.studentLesson.toCourse }),
    ).toHaveAttribute('href', course)
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0)
    await expect(page.locator('form')).toHaveCount(0)
  }

  // a closed lesson, also when the title came in the router state
  await page.goto(lessonUrl(seed, 1))
  await notAvailable()
  await page.goto(`${course}/lessons/not-an-id`)
  await notAvailable()

  // the answers request answering 404 gives the same state
  await page.route(ANSWERS, (route) => route.fulfill(problem(404, 'NOT_FOUND')))
  await page.goto(lessonUrl(seed, 0))
  await notAvailable()
})

for (const width of [1280, 1920]) {
  test(`[web-student-content/R3-S11] The reading column at ${width} px`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    const seed = await seedStudent(page, playwright, baseURL, [greetings])
    await openLesson(page, seed)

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
    const title = await stableBox(h1(page))
    const mainBox = await stableBox(main)
    expect(title.x).toBeCloseTo(mainBox.x + sides.left, 0)
    const sunkenText = page.getByText('Say hello.', { exact: false }).first()
    const text = await sunkenText.evaluate((node) => {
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

    // the part heading and the item titles
    const part = page.getByRole('heading', { level: 2, name: 'Warm-up' })
    await expect(part).toHaveCSS(
      'font-size',
      await tokenOf(page, 'font-size', '--text-large'),
    )
    await expect(part).toHaveCSS('font-weight', '600')
    for (const name of ['Hello', 'Colours']) {
      const item = page.getByRole('heading', { level: 3, name })
      await expect(item).toHaveCSS(
        'font-size',
        await tokenOf(page, 'font-size', '--text-reading'),
      )
      await expect(item).toHaveCSS('font-weight', '600')
    }

    // no side panel, lesson tree or progress bar
    await expect(page.getByRole('complementary')).toHaveCount(0)
    await expect(page.getByRole('tree')).toHaveCount(0)
    await expect(page.getByRole('progressbar')).toHaveCount(0)
    await expect(main.locator('aside')).toHaveCount(0)
  })
}

for (const width of [360, 320]) {
  test(`[web-student-content/R3-S12] The long lesson fits ${width} px in English`, async ({
    page,
    playwright,
    baseURL,
    browserName,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    const seed = await seedStudent(page, playwright, baseURL, [longLesson('W')])
    await page.goto(lessonUrl(seed))
    await expect(h1(page)).toBeVisible()
    await expect(gaps(page)).toHaveCount(25)
    await settle(page)

    await expectNoSideScroll(page, `${width}`)
    for (const heading of [h1(page), page.getByRole('heading', { level: 2 })]) {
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
      page.locator('main p').filter({ hasText: COURSE_TITLE }).first(),
    ).toHaveText(COURSE_TITLE)
    // the inputs wrap with the text and a focused one is not hidden by the tab bar
    await expectTabbedInputsClearOfTabBar(
      page,
      gaps(page),
      tabKey(browserName),
      en.rail.label,
      width,
    )
    await expectNoSideScroll(page, `${width} after focus`)
  })
}

// --- R4, R5: the answer ------------------------------------------------------------------

test('[web-student-content/R4-S3] A reload shows the stored answer in the inputs and an empty item stays empty', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const second: SeedItem = {
    type: 'gap-fill',
    title: 'Second',
    payload: {
      segments: [
        textSegment('A '),
        gapSegment('x'),
        textSegment(' B '),
        gapSegment('y'),
      ],
    },
  }
  const seed = await seedStudent(page, playwright, baseURL, [
    {
      title: 'Greetings',
      open: true,
      parts: [{ title: 'Warm-up', items: [colours, second] }],
    },
  ])
  const calls = traceCalls(page)
  await openLesson(page, seed)
  // with no entry at all the inputs are empty and nothing is marked
  await expect(gaps(page)).toHaveCount(5)
  for (const input of await gaps(page).all())
    await expect(input).toHaveValue('')

  await fillGap(page, 1, 'go')
  await fillGap(page, 2, 'walk')
  await sendButton(page).first().click()
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()

  await page.reload()
  await expect(gap(page, 1).first()).toHaveValue('go')
  await expect(gaps(page).nth(0)).toHaveValue('go')
  await expect(gaps(page).nth(1)).toHaveValue('walk')
  await expect(gaps(page).nth(2)).toHaveValue('')
  await expect(gaps(page).nth(3)).toHaveValue('')
  await expect(gaps(page).nth(4)).toHaveValue('')
  await expect(page.getByText(/unsaved/i)).toHaveCount(0)
  // the answers are read once with the lesson
  expect(calls.slice(-2).sort()).toEqual(['GET answers', 'GET lesson'])
})

test('[web-student-content/R4-S4] Send sends the answer in gap order, blanks as empty strings', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed = await seedStudent(page, playwright, baseURL, [greetings])
  await openLesson(page, seed)
  const bodies = sentBodies(page)

  // the button is enabled with three empty gaps, which are sent as empty strings; nothing
  // filled in is nothing to check, so there is no result
  await expect(sendButton(page)).toBeEnabled()
  const reread = page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' &&
      response.url().endsWith('/answers'),
  )
  await send(page)
  await reread
  await expect(sendButton(page)).toBeEnabled()
  for (const word of [
    en.studentLesson.result.correct,
    en.studentLesson.result.wrong,
  ]) {
    await expect(resultWord(page, word)).toHaveCount(0)
  }
  expect(bodies).toEqual([{ answer: ['', '', ''] }])

  await fillGap(page, 1, 'kitty')
  await send(page)
  await expect.poll(() => bodies.length).toBe(2)
  expect(bodies[1]).toEqual({ answer: ['kitty', '', ''] })
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expect(sendButton(page)).toBeEnabled()
})

test('[web-student-content/R4-S6] Enter in a gap sends the form once, and a second submit while busy sends nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed = await seedStudent(page, playwright, baseURL, [greetings])
  await openLesson(page, seed)
  const bodies = sentBodies(page)
  await fillGap(page, 1, 'kitty')
  await fillGap(page, 2, 'dog')

  // the PUT is held, so the frame is busy when the second submit comes
  const held = await holdRequest(page, ANSWER_PUT, 'PUT')
  await gap(page, 2).focus()
  await page.keyboard.press('Enter')
  await expect(submit(page)).toBeDisabled()
  await expect(
    page.getByRole('button', { name: en.studentLesson.checking }),
  ).toHaveAttribute('aria-busy', 'true')
  await form(page).evaluate((node) => (node as HTMLFormElement).requestSubmit())
  expect(bodies).toHaveLength(1)
  held.release()
  await held.stop()
  await expect(
    page.getByText(en.studentLesson.sendFailed, { exact: true }),
  ).toBeVisible()
  expect(bodies).toHaveLength(1)
  expect(bodies[0]).toEqual({ answer: ['kitty', 'dog', ''] })
  // the typed answers stay and the button is idle again
  await expect(gap(page, 1)).toHaveValue('kitty')
  await expect(sendButton(page)).toBeEnabled()
})

test('[web-student-content/R4-S7] After a 200 the answers are read again, focus returns and the result is announced', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed = await seedStudent(page, playwright, baseURL, [greetings])
  await openLesson(page, seed)
  const calls = traceCalls(page)
  await fillGap(page, 1, 'cat')
  await fillGap(page, 2, 'cat')
  await fillGap(page, 3, 'rug')

  // a press on Check: one PUT and then one read; the result comes from the read
  await send(page)
  const result = resultWord(page, en.studentLesson.result.wrong)
  await expect(result).toBeVisible()
  await expect(sendButton(page)).toBeFocused()
  expect(calls).toEqual(['PUT answer', 'GET answers'])
  const live = form(page).locator('div[role="status"]')
  await expect(live).toHaveText(en.studentLesson.result.wrong)
  await expectMarks(page, [correctMark, wrongMark('dog'), correctMark])

  // the live region is cleared and written again for an identical second result
  await live.evaluate((node) => {
    const seen: string[] = []
    ;(window as unknown as { liveSeen: string[] }).liveSeen = seen
    new MutationObserver(() => seen.push(node.textContent ?? '')).observe(
      node,
      {
        childList: true,
        characterData: true,
        subtree: true,
      },
    )
  })
  await send(page)
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { liveSeen: string[] }).liveSeen,
      ),
    )
    .toContain(en.studentLesson.result.wrong)
  const seen = await page.evaluate(
    () => (window as unknown as { liveSeen: string[] }).liveSeen,
  )
  expect(seen[0]).toBe('')
  expect(seen.at(-1)).toBe(en.studentLesson.result.wrong)

  // sent by Enter in "Gap 2": focus returns to it, not to Check
  // (the PUT is held until the busy state is seen, so a fast answer cannot end it between polls)
  let releaseEnter: () => void = () => undefined
  const enterGate = new Promise<void>((resolve) => (releaseEnter = resolve))
  const holdEnter = async (route: Route) => {
    await enterGate
    await route.fallback()
  }
  await page.route(ANSWER_PUT, holdEnter)
  await gap(page, 2).focus()
  await page.keyboard.press('Enter')
  await expect(gap(page, 2)).toBeDisabled()
  releaseEnter()
  await expect(gap(page, 2)).toBeEnabled()
  await page.unroute(ANSWER_PUT, holdEnter)
  await expect(gap(page, 2)).toBeFocused()

  // focus moved by the student during the request is not taken back
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => (release = resolve))
  await page.route(ANSWER_PUT, async (route) => {
    await gate
    await route.fallback()
  })
  await send(page)
  await expect(submit(page)).toBeDisabled()
  await h1(page).focus()
  release()
  await expect(sendButton(page)).toBeEnabled()
  await expect(sendButton(page)).not.toBeFocused()
  await expect(h1(page)).toBeFocused()
})

test('[web-student-content/R4-S8] After a result the View stays editable and a new send replaces the answer and the result together', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed = await seedStudent(page, playwright, baseURL, [greetings])
  await openLesson(page, seed)
  const bodies = sentBodies(page)
  await fillGap(page, 1, 'cat')
  await fillGap(page, 2, 'cat')
  await fillGap(page, 3, 'rug')
  await send(page)
  const wrong = resultWord(page, en.studentLesson.result.wrong)
  await expect(wrong).toBeVisible()

  // the inputs stayed editable and hold what was typed, Check keeps its label
  await expect(gap(page, 2)).toBeEnabled()
  await expect(gap(page, 2)).toHaveValue('cat')
  await expect(sendButton(page)).toBeEnabled()
  await fillGap(page, 2, 'dog')

  // while the second send is held the last result stays, then all of it is replaced
  const held = await holdRequest(page, ANSWER_PUT, 'PUT')
  await send(page)
  await expect(submit(page)).toBeDisabled()
  await expect(wrong).toBeVisible()
  // the unchanged gaps keep their marks, the changed one has none
  await expectMarks(page, [correctMark, '', correctMark])
  held.release()
  await held.stop()
  await expect(sendButton(page)).toBeEnabled()
  // a held PUT answers 500, so the second one is sent again against the backend
  await page.unroute(ANSWER_PUT)
  await send(page)
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()
  expect(bodies.at(-1)).toEqual({ answer: ['cat', 'dog', 'rug'] })
  await expectMarks(page, [correctMark, correctMark, correctMark])
})

test('[web-student-content/R5-S2] Each gap is marked in the text, with the right answer after a wrong one', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const pair: SeedItem = {
    type: 'gap-fill',
    title: 'Pair',
    payload: {
      segments: [
        textSegment('The '),
        gapSegment('cat', 'kitty'),
        textSegment(' on the '),
        gapSegment('mat', 'rug'),
        textSegment('.'),
      ],
    },
  }
  const seed = await seedStudent(page, playwright, baseURL, [
    {
      title: 'Greetings',
      open: true,
      parts: [{ title: 'Pairs', items: [pair] }],
    },
  ])
  // the border transition would let a hover read the old colour
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openLesson(page, seed)
  await expect(gap(page, 1)).toHaveCSS('transition-duration', '0s')
  // where the typed text starts inside its input
  const textStart = (input: Locator) =>
    input.evaluate((node) => {
      const style = getComputedStyle(node)
      return parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft)
    })
  const startBefore = await textStart(gap(page, 1))
  await fillGap(page, 1, 'cat')
  await fillGap(page, 2, 'dog')
  await send(page)

  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expect(form(page).getByRole('list')).toHaveCount(0)
  await expectMarks(page, [correctMark, wrongMark('mat or rug')])

  const strong = await tokenOf(page, 'width', '--border-width-strong')
  const small = parseFloat(await tokenOf(page, 'width', '--icon-size-small'))
  const icons = form(page).locator('p [aria-hidden="true"] > svg')
  await expect(icons).toHaveCount(2)
  for (const [index, tone] of (['success', 'danger'] as const).entries()) {
    const input = gap(page, index + 1)
    const border = await tokenOf(page, 'color', `--color-${tone}-text`)
    await expect(input).toHaveCSS('border-top-width', strong)
    await expect(input).toHaveCSS('border-top-color', border)
    await expect(input).toHaveCSS(
      'background-color',
      await tokenOf(page, 'background-color', `--color-${tone}-background`),
    )
    expect(await textStart(input)).toBeCloseTo(startBefore, 1)
    const icon = icons.nth(index)
    expect(
      await icon.evaluate((node) => !!node.closest('[aria-hidden="true"]')),
    ).toBe(true)
    await expect(icon).toHaveCSS('color', border)
    const box = (await icon.boundingBox())!
    expect(box.width).toBeCloseTo(small, 0)
    const at = (await input.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(at.x + at.width)
    // on the input's line
    expect(box.y + box.height / 2).toBeGreaterThan(at.y)
    expect(box.y + box.height / 2).toBeLessThan(at.y + at.height)
    // a hover keeps the status border
    await input.hover()
    await expect(input).toHaveCSS('border-top-color', border)
  }

  // the right answer follows the second icon, before the full stop, muted
  const line = form(page).getByText('Right answer: mat or rug')
  await expect(line).toBeVisible()
  await expect(line).toHaveCSS(
    'color',
    await tokenOf(page, 'color', '--color-text-muted'),
  )
  await expect(line).toHaveCSS(
    'font-size',
    await tokenOf(page, 'font-size', '--text-base'),
  )
  await expect(form(page).getByText(/Right answer/)).toHaveCount(1)
  await expect(form(page).locator('p').first()).toContainText(
    /Right answer: mat or rug\.$/,
  )

  // before the full stop the right answer has no end space
  const spaceAfter = await tokenOf(page, 'width', '--space-inline')
  await expect(line).toHaveCSS('margin-inline-end', '0px')

  // typing into a gap removes its mark alone and writes nothing to the live region
  const live = form(page).locator('div[role="status"]')
  const announced = await live.textContent()
  await fillGap(page, 2, 'dogs')
  await expectMarks(page, [correctMark, ''])
  await expect(line).toHaveCount(0)
  await expect(live).toHaveText(announced ?? '')

  // before a word it has one (a gap that was right keeps its answer, so the item starts again)
  await activate(form(page).getByRole('button', { name: /^Answer again/ }))
  await page
    .getByRole('dialog')
    .getByRole('button', { name: en.studentLesson.restart.item.action })
    .press('Enter')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(gap(page, 1)).toHaveValue('')
  await fillGap(page, 1, 'dog')
  await fillGap(page, 2, 'dogs')
  await send(page)
  await expect(form(page).getByText('Right answer: cat or kitty')).toHaveCSS(
    'margin-inline-end',
    spaceAfter,
  )
})

test('[web-student-content/R5-S3] A right answer of 200 characters wraps on a 360 px lesson page', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { seed, itemId } = await stubbed(page, playwright, baseURL)
  await page.setViewportSize({ width: 360, height: 800 })
  const long = 'a'.repeat(200)
  await page.route(ANSWERS, (route) =>
    route.fulfill({
      json: [entry(itemId, { acceptedAnswers: [['kitty'], [long], ['mat']] })],
    }),
  )
  await page.goto(lessonUrl(seed))
  const line = form(page).getByText(`Right answer: ${long}`)
  await expect(line).toBeVisible()
  await expect(line).toHaveCSS('text-overflow', 'clip')

  const column = (await stableBox(form(page).locator('p').first()))!
  for (const box of (await visibleTextRects(line)).flat()) {
    expect(box.left).toBeGreaterThanOrEqual(column.x - 0.5)
    expect(box.right).toBeLessThanOrEqual(column.x + column.width + 0.5)
  }
  await expectNoSideScroll(page, '360')
})

test('[web-student-content/R5-S15] A locked item keeps its marks readable, the icons and right answer not dimmed', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { seed, itemId } = await stubbed(page, playwright, baseURL)
  await page.route(ANSWERS, (route) =>
    route.fulfill({ json: [entry(itemId, { locked: true })] }),
  )
  await page.goto(lessonUrl(seed))
  await expect(page.getByText(en.studentLesson.locked)).toBeVisible()

  const dimmed = await tokenOf(page, 'opacity', '--opacity-disabled')
  // the opacity a node is painted with: its own times its ancestors'
  const painted = (node: Element) => {
    let opacity = 1
    for (let at: Element | null = node; at; at = at.parentElement) {
      opacity *= Number(getComputedStyle(at).opacity)
    }
    return opacity
  }
  await expectMarks(page, [correctMark, wrongMark('dog'), correctMark])
  for (const number of [1, 2, 3]) {
    await expect(gap(page, number)).toBeDisabled()
    await expect(gap(page, number)).toHaveCSS('opacity', dimmed)
  }
  for (const icon of await form(page)
    .locator('p [aria-hidden="true"] > svg')
    .all()) {
    expect(await icon.evaluate(painted)).toBe(1)
  }
  expect(
    await form(page).getByText('Right answer: dog').evaluate(painted),
  ).toBe(1)
})

test('[web-student-content/R5-S17] Focus and the caret stay when a mark goes and returns', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed = await seedStudent(page, playwright, baseURL, [greetings])
  await putAnswer(page, seed, 0, seed.lessons[0].itemIds[1], [
    'cat',
    'dog',
    'bog',
  ])
  await openLesson(page, seed)
  const input = gap(page, 2)
  const line = form(page).getByText('Right answer: mat or rug')
  await expectMarks(page, [correctMark, correctMark, wrongMark('mat or rug')])

  // the caret after "do" of the second gap
  await input.focus()
  await input.evaluate((node: HTMLInputElement) => {
    node.setSelectionRange(2, 2)
    ;(window as unknown as { typed: Element }).typed = node
  })
  const same = () =>
    input.evaluate((node: HTMLInputElement) => [
      node === (window as unknown as { typed: Element }).typed,
      node === document.activeElement,
      node.selectionStart,
      node.selectionEnd,
    ])

  await page.keyboard.press('x')
  await expect(input).toHaveValue('doxg')
  await expect(input).toHaveAccessibleDescription('')
  await expect(form(page).locator('p [aria-hidden="true"] > svg')).toHaveCount(
    2,
  )
  expect(await same()).toEqual([true, true, 3, 3])

  await page.keyboard.press('Backspace')
  await expect(input).toHaveValue('dog')
  await expect(input).toHaveAccessibleDescription(correctMark)
  await expect(form(page).locator('p [aria-hidden="true"] > svg')).toHaveCount(
    3,
  )
  expect(await same()).toEqual([true, true, 2, 2])
  await expect(line).toBeVisible()

  // a wrong gap's right answer goes and returns the same way
  await gap(page, 3).press('End')
  await page.keyboard.press('s')
  await expect(line).toHaveCount(0)
  await page.keyboard.press('Backspace')
  await expect(line).toBeVisible()
  await expect(gap(page, 3)).toBeFocused()
})

test('[web-student-content/R5-S18] A reload shows the marks, and a preview shows none', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed = await seedStudent(page, playwright, baseURL, [greetings], {
    instructionLanguage: 'ru',
  })
  await openLesson(page, seed)
  await fillGap(page, 1, 'cat')
  await fillGap(page, 2, 'cat')
  await fillGap(page, 3, 'rug')
  await send(page)
  const marks = [correctMark, wrongMark('dog'), correctMark]
  await expectMarks(page, marks)

  await page.reload()
  await expect(gap(page, 1)).toHaveValue('cat')
  await expect(gap(page, 2)).toHaveValue('cat')
  await expect(gap(page, 3)).toHaveValue('rug')
  await expectMarks(page, marks)
  await expect(form(page).getByText('dog', { exact: true })).toHaveAttribute(
    'lang',
    'ru',
  )

  await page.context().clearCookies()
  await loginInUi(page, seed.teacher, /\/teacher$/)
  const lessonId = seed.lessons[0].id
  await page.goto(
    `/teacher/courses/${seed.courseId}/lessons/${lessonId}/preview`,
  )
  const inputs = page.getByRole('textbox', { name: /^Gap \d+$/ })
  await expect(inputs).toHaveCount(3)
  for (const input of await inputs.all()) {
    await expect(input).toHaveAccessibleDescription('')
  }
  await expect(page.locator('main p [aria-hidden="true"] > svg')).toHaveCount(0)
  await expect(page.getByText(/Right answer|Not correct/)).toHaveCount(0)

  await page.goto(
    `/teacher/courses/${seed.courseId}/students/${seed.studentId}/lessons/${lessonId}`,
  )
  const rows = page
    .getByRole('list', { name: en.items.gapFill.result.perGap })
    .getByRole('listitem')
  await expect(rows).toHaveCount(3)
  await expect(rows.nth(1)).toContainText('Right answer: dog')
  await expect(rows.nth(1).getByText('Gap 2', { exact: true })).toHaveCSS(
    'font-weight',
    '600',
  )
  const right = rows.nth(1).getByText('Right answer: dog')
  await expect(right).toHaveCSS(
    'color',
    await tokenOf(page, 'color', '--color-text-muted'),
  )
  await expect(right).toHaveCSS(
    'font-size',
    await tokenOf(page, 'font-size', '--text-base'),
  )
  await expect(page.locator('main input[aria-describedby]')).toHaveCount(0)
})

// --- R4 and R5: the answers the backend cannot give on demand -----------------------------

async function stubbed(
  page: Page,
  playwright: Parameters<typeof seedStudent>[1],
  baseURL: string | undefined,
  lessons: SeedLesson[] = [greetings],
) {
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed = await seedStudent(page, playwright, baseURL, lessons)
  const itemId = seed.lessons[0].itemIds.at(-1)!
  return { seed, itemId }
}

async function typeAnswer(page: Page) {
  await fillGap(page, 1, 'kitty')
  await fillGap(page, 2, 'dog')
  await fillGap(page, 3, 'mat')
}

const banner = (page: Page, text: string) =>
  form(page).getByRole('alert').filter({ hasText: text })

// A mouse click on Check as Safari handles it: the button takes no focus, the click lands on
// the page region (`main`, tabindex -1). Chromium would focus the button, so the press is
// shaped the same way in every browser.
async function clickSendLikeSafari(page: Page) {
  await sendButton(page).evaluate((button) => {
    button.addEventListener('mousedown', (event) => {
      event.preventDefault()
      document.querySelector('main')?.focus()
    })
  })
  await sendButton(page).click()
}

test('[web-student-content/R4-S7] A mouse click on Send returns focus to Send after a 200', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { seed, itemId } = await stubbed(page, playwright, baseURL)
  await openLesson(page, seed)
  await page.route(ANSWER_PUT, (route) => route.fulfill(okPut(itemId, 'wrong')))
  await page.route(ANSWERS, (route) =>
    route.fulfill({
      json: [
        entry(itemId, {
          answer: ['kitty', 'dog', 'mat'],
          acceptedAnswers: [['kitty'], ['cow'], ['mat']],
        }),
      ],
    }),
  )
  await typeAnswer(page)
  await clickSendLikeSafari(page)
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expect(sendButton(page)).toBeFocused()
})

test('[web-student-content/R4-S10] A mouse click on Send focuses the first invalid input after a 400', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { seed } = await stubbed(page, playwright, baseURL)
  await openLesson(page, seed)
  await page.route(ANSWER_PUT, (route) =>
    route.fulfill(
      problem(400, 'VALIDATION_FAILED', {
        errors: [{ field: 'answer[1]', code: 'TOO_LONG' }],
      }),
    ),
  )
  await typeAnswer(page)
  await clickSendLikeSafari(page)
  await expect(gap(page, 2)).toHaveAttribute('aria-invalid', 'true')
  await expect(gap(page, 2)).toBeFocused()
})

for (const [run, result, byEnter] of [
  ['correct', 'correct', false],
  ['wrong', 'wrong', false],
  ['correct by Enter in "Gap 2"', 'correct', true],
] as const) {
  test(`[web-student-content/R4-S9] The re-read fails after a 200: the result of the PUT alone with a Try again that works (${run})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const right = result === 'correct'
    const { seed, itemId } = await stubbed(page, playwright, baseURL)
    await openLesson(page, seed)
    const calls = traceCalls(page)
    let mode: 'fail' | 'hold' | 'ok' = 'fail'
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => (release = resolve))
    await page.route(ANSWER_PUT, (route) =>
      route.fulfill(okPut(itemId, result)),
    )
    await page.route(ANSWERS, async (route) => {
      if (mode === 'hold') {
        await gate
        return route.fulfill(problem(500, 'INTERNAL_ERROR'))
      }
      if (mode === 'ok') {
        return route.fulfill({
          json: [entry(itemId, { result, answer: ['kitty', 'dog', 'mat'] })],
        })
      }
      return route.fulfill(problem(500, 'INTERNAL_ERROR'))
    })
    await typeAnswer(page)
    if (byEnter) {
      await gap(page, 2).focus()
      await page.keyboard.press('Enter')
    } else {
      await send(page)
    }

    // the item result alone, the text and a secondary Try again; no button for a right
    // answer, else the button idle again
    await expect(
      resultWord(page, en.studentLesson.result[result]),
    ).toBeVisible()
    await expect(
      form(page).getByText(en.studentLesson.resultLoadFailed),
    ).toBeVisible()
    await expectMarks(page, ['', '', ''])
    const resultLine = resultBlock(form(page)).locator(
      ':scope > [tabindex="-1"]',
    )
    if (right) {
      await expect(submit(page)).toHaveCount(0)
      if (byEnter) await expect(gap(page, 2)).toBeFocused()
      else await expect(resultLine).toBeFocused()
    } else {
      await expect(sendButton(page)).toBeEnabled()
      await expect(sendButton(page)).toBeFocused()
    }
    const retry = form(page).getByRole('button', { name: en.ui.tryAgain })

    // a retry that is pending keeps its label, is aria-disabled, sends nothing more and
    // keeps focus
    mode = 'hold'
    await activate(retry)
    await expect(retry).toHaveAttribute('aria-disabled', 'true')
    const before = calls.length
    await page.keyboard.press('Enter')
    await expect(retry).toBeFocused()
    expect(calls.length).toBe(before)
    release()
    await expect(retry).not.toHaveAttribute('aria-disabled', 'true')
    await expect(retry).toBeFocused()
    await expect(
      form(page).getByText(en.studentLesson.resultLoadFailed),
    ).toBeVisible()

    // a successful retry shows the stored result and moves focus on
    mode = 'ok'
    await activate(retry)
    await expectMarks(page, [correctMark, wrongMark('dog'), correctMark])
    await expect(form(page).getByText(SAVED)).toHaveCount(0)
    if (right) {
      await expect(submit(page)).toHaveCount(0)
      await expect(resultLine).toBeFocused()
    } else {
      await expect(sendButton(page)).toBeFocused()
    }
  })
}

test('[web-student-content/R4-S9] Focus on an input the student went to while the retry was pending stays there', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { seed, itemId } = await stubbed(page, playwright, baseURL)
  await openLesson(page, seed)
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => (release = resolve))
  let reads = 0
  await page.route(ANSWER_PUT, (route) => route.fulfill(okPut(itemId)))
  await page.route(ANSWERS, async (route) => {
    reads += 1
    if (reads === 1) return route.fulfill(problem(500, 'INTERNAL_ERROR'))
    await gate
    return route.fulfill({
      json: [
        entry(itemId, { result: 'correct', answer: ['kitty', 'dog', 'mat'] }),
      ],
    })
  })
  await typeAnswer(page)
  await send(page)
  const retry = form(page).getByRole('button', { name: en.ui.tryAgain })
  await activate(retry)
  await expect(retry).toHaveAttribute('aria-disabled', 'true')
  await gap(page, 1).focus()
  release()

  await expect(retry).toHaveCount(0)
  await expect(gap(page, 1)).toBeFocused()
})

test('[web-student-content/R4-S9] A retry of the re-read answering 404 shows the not-available state with focus on the h1', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { seed, itemId } = await stubbed(page, playwright, baseURL)
  await openLesson(page, seed)
  let status = 500
  await page.route(ANSWER_PUT, (route) => route.fulfill(okPut(itemId)))
  await page.route(ANSWERS, (route) =>
    route.fulfill(problem(status, status === 404 ? 'NOT_FOUND' : 'X')),
  )
  await send(page)
  const retry = form(page).getByRole('button', { name: en.ui.tryAgain })
  await expect(retry).toBeVisible()
  status = 404
  await activate(retry)
  await expect(page.getByRole('alert')).toHaveText(en.studentLesson.notFound)
  await expect(h1(page)).toBeFocused()
  await expect(page.locator('form')).toHaveCount(0)
})

test('[web-student-content/R4-S10] A 400 at a gap is shown at that gap with focus on the first invalid input', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { seed } = await stubbed(page, playwright, baseURL)
  await openLesson(page, seed)
  await page.route(ANSWER_PUT, (route) =>
    route.fulfill(
      problem(400, 'VALIDATION_FAILED', {
        errors: [
          { field: 'answer[1]', code: 'TOO_LONG' },
          { field: 'answer[2]', code: 'INVALID_FORMAT' },
        ],
      }),
    ),
  )
  await typeAnswer(page)
  await send(page)

  await expect(
    page.getByText('Gap 2: the answer is too long: at most 200 characters.'),
  ).toBeVisible()
  await expect(
    page.getByText('Gap 3: This value is not valid. Check it.'),
  ).toBeVisible()
  await expect(gap(page, 2)).toBeFocused()
  await expect(gap(page, 1)).not.toHaveAttribute('aria-invalid', 'true')
  await expect(gap(page, 2)).toHaveAttribute('aria-invalid', 'true')
  await expect(gap(page, 3)).toHaveAttribute('aria-invalid', 'true')
  await expect(gap(page, 1)).toHaveValue('kitty')
  await expect(form(page).getByRole('alert')).toHaveCount(0)

  // the marks and messages are cleared when the next send starts
  await page.unroute(ANSWER_PUT)
  const held = await holdRequest(page, ANSWER_PUT, 'PUT')
  await send(page)
  await expect(submit(page)).toBeDisabled()
  await expect(gap(page, 2)).not.toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByText('Gap 2: the answer is too long')).toHaveCount(0)
  held.release()
  await held.stop()
})

test('[web-student-content/R4-S10] A 400 scrolls to a first invalid gap left above the window', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given three gaps at 360 px with long texts after "Gap 2", and a 400 at two of them
  const long = 'word '.repeat(100)
  const { seed } = await stubbed(page, playwright, baseURL, [
    {
      title: 'Long',
      open: true,
      parts: [
        {
          title: 'Warm-up',
          items: [
            {
              type: 'gap-fill',
              title: 'Long text',
              payload: {
                segments: [
                  textSegment('I have a '),
                  gapSegment('kitty'),
                  textSegment(' and a '),
                  gapSegment('dog'),
                  textSegment(long),
                  gapSegment('mat'),
                  textSegment(long),
                ],
              },
            },
          ],
        },
      ],
    },
  ])
  await page.setViewportSize({ width: 360, height: 800 })
  await openLesson(page, seed)
  await page.route(ANSWER_PUT, (route) =>
    route.fulfill(
      problem(400, 'VALIDATION_FAILED', {
        errors: [
          { field: 'answer[1]', code: 'TOO_LONG' },
          { field: 'answer[2]', code: 'INVALID_FORMAT' },
        ],
      }),
    ),
  )

  // with focus on "Check" and its scroll landed, "Gap 2" is above the window
  await sendButton(page).focus()
  await expect(sendButton(page)).toBeFocused()
  await expect.poll(() => notHidden(sendButton(page))).toBe(true)
  await expect
    .poll(async () => {
      const box = (await gap(page, 2).boundingBox())!
      return box.y + box.height
    })
    .toBeLessThan(0)

  // when
  await page.keyboard.press('Enter')

  // then "Gap 2" is focused, in view and clear of the tab bar
  await expect(gap(page, 2)).toHaveAttribute('aria-invalid', 'true')
  await expect(gap(page, 2)).toBeFocused()
  await expect(gap(page, 2)).toBeInViewport({ ratio: 1 })
  await expect.poll(() => notHidden(gap(page, 2))).toBe(true)
  const bar = (await page
    .getByRole('navigation', { name: en.rail.label })
    .boundingBox())!
  const box = (await gap(page, 2).boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(bar.y)
})

test('[web-student-content/R4-S11] A 400 at the answer means the item changed, Reload reads the lesson again', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { seed } = await stubbed(page, playwright, baseURL)
  await openLesson(page, seed)
  const calls = traceCalls(page)
  for (const code of ['TOO_SHORT', 'TOO_LONG']) {
    await page.route(ANSWER_PUT, (route) =>
      route.fulfill(
        problem(400, 'VALIDATION_FAILED', {
          errors: [{ field: 'answer', code }],
        }),
      ),
    )
    await typeAnswer(page)
    await send(page)
    const alert = banner(page, en.studentLesson.answerInvalid)
    await expect(alert).toBeVisible()
    await expect(
      form(page).getByRole('button', { name: en.studentLesson.reload }),
    ).toBeVisible()
    // between the View and the send row; focus stays on Check; the typed answers stay
    expect(
      await form(page).evaluate((node) => {
        const alertNode = node.querySelector('[role="alert"]')!
        const send = node.querySelector('button[type="submit"]')!
        const input = node.querySelectorAll('input')[2]
        return (
          !!(
            input.compareDocumentPosition(alertNode) &
            Node.DOCUMENT_POSITION_FOLLOWING
          ) &&
          !!(
            alertNode.compareDocumentPosition(send) &
            Node.DOCUMENT_POSITION_FOLLOWING
          )
        )
      }),
    ).toBe(true)
    await expect(sendButton(page)).toBeFocused()
    await expect(gap(page, 1)).toHaveValue('kitty')
    if (code === 'TOO_SHORT') await page.unroute(ANSWER_PUT)
  }

  // Reload reads the lesson and the answers again, shows the new state and focuses the h1
  await page.unroute(ANSWER_PUT)
  calls.length = 0
  await form(page)
    .getByRole('button', { name: en.studentLesson.reload })
    .click()
  await expect(h1(page)).toBeFocused()
  expect(calls.sort()).toEqual(['GET answers', 'GET lesson'])
  await expect(banner(page, en.studentLesson.answerInvalid)).toHaveCount(0)
  await expect(gap(page, 1)).toHaveValue('')
})

test('[web-student-content/R4-S12] A 404 on send is read again to tell a closed lesson from a lost item', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { seed } = await stubbed(page, playwright, baseURL)
  await openLesson(page, seed)
  await page.route(ANSWER_PUT, (route) =>
    route.fulfill(problem(404, 'NOT_FOUND')),
  )
  await typeAnswer(page)

  // the second run: the lesson still answers, so only the answer is lost
  await send(page)
  await expect(banner(page, en.studentLesson.sendFailed)).toBeVisible()
  await expect(sendButton(page)).toBeFocused()
  await expect(gap(page, 1)).toHaveValue('kitty')

  // the third run: the re-read fails with a server error, which is not a closed lesson
  await page.route(LESSON, (route) =>
    route.fulfill(problem(500, 'INTERNAL_ERROR')),
  )
  await send(page)
  await expect(banner(page, en.studentLesson.sendFailed)).toBeVisible()
  await expect(sendButton(page)).toBeFocused()
  await expect(gap(page, 1)).toHaveValue('kitty')

  // the network failing is the same
  await page.unroute(LESSON)
  await page.route(LESSON, (route) => route.abort('failed'))
  await send(page)
  await expect(banner(page, en.studentLesson.sendFailed)).toBeVisible()
  await expect(sendButton(page)).toBeFocused()

  // the first run: the lesson is gone
  await page.unroute(LESSON)
  await page.route(LESSON, (route) => route.fulfill(problem(404, 'NOT_FOUND')))
  await send(page)
  await expect(page.getByRole('alert')).toHaveText(en.studentLesson.notFound)
  await expect(h1(page)).toBeFocused()
  await expect(page.locator('form')).toHaveCount(0)
})

test('[web-student-content/R4-S13] A locked answer, a too large body and any other failure are banners', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { seed } = await stubbed(page, playwright, baseURL)
  await openLesson(page, seed)
  await typeAnswer(page)
  const runs: [string, () => Parameters<Page['route']>[1], string][] = [
    [
      en.studentLesson.tooLarge,
      () => (route) => route.fulfill(problem(413, 'FILE_TOO_LARGE')),
      'large',
    ],
    [
      en.studentLesson.sendFailed,
      () => (route) => route.fulfill(problem(500, 'INTERNAL_ERROR')),
      '500',
    ],
    [
      en.studentLesson.sendFailed,
      () => (route) => route.abort('failed'),
      'net',
    ],
  ]
  for (const [text, handler, label] of runs) {
    await page.unroute(ANSWER_PUT)
    await page.route(ANSWER_PUT, handler())
    await send(page)
    const alert = banner(page, text)
    await expect(alert, label).toBeVisible()
    await expect(alert).toHaveCount(1)
    await expect(sendButton(page), label).toBeFocused()
    await expect(sendButton(page)).toBeEnabled()
    await expect(gap(page, 3)).toHaveValue('mat')
    // the banner stands between the View and the send row and clears when the next send starts
    const held = await holdRequest(page, ANSWER_PUT, 'PUT')
    await send(page)
    await expect(submit(page)).toBeDisabled()
    await expect(banner(page, text)).toHaveCount(0)
    held.release()
    await held.stop()
  }
  // the 409 run is the locked state of R8-S8, with no banner and focus on its line (R8-S9)
  await page.unroute(ANSWER_PUT)
  await page.route(ANSWER_PUT, (route) =>
    route.fulfill(problem(409, 'HOMEWORK_LOCKED')),
  )
  await send(page)
  const line = page.getByText(en.studentLesson.locked)
  await expect(line).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(gap(page, 3)).toHaveValue('mat')
  await expect(gap(page, 3)).toBeDisabled()
  await expect(
    line.locator('xpath=ancestor::*[@tabindex="-1"][1]'),
  ).toBeFocused()
})

test('[web-student-content/R4-S14] The stored answers fail to load, so the frames are held until Try again works', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { seed } = await stubbed(page, playwright, baseURL)
  let status = 500
  let release: () => void = () => undefined
  let gate: Promise<void> | undefined
  await page.route(ANSWERS, async (route) => {
    if (gate) await gate
    if (status === 0) return route.fallback()
    return route.fulfill(problem(status, status === 404 ? 'NOT_FOUND' : 'X'))
  })
  await page.goto(lessonUrl(seed))
  await expect(h1(page)).toHaveText('Greetings')
  await expect(page.getByText('Say', { exact: false })).toBeVisible()
  const alert = page.getByRole('alert').filter({
    hasText: en.studentLesson.answersFailed,
  })
  await expect(alert).toBeVisible()
  const retry = page.getByRole('button', { name: en.ui.tryAgain })
  await expect(retry).toBeVisible()
  // the View is disabled and Check is natively disabled with the plain label
  await expect(submit(page)).toBeDisabled()
  await expect(sendButton(page)).not.toHaveAttribute('aria-busy', 'true')
  for (const input of await gaps(page).all()) await expect(input).toBeDisabled()

  // a failed retry keeps the alert, focus is on Try again while it is pending
  gate = new Promise<void>((resolve) => (release = resolve))
  await activate(retry)
  await expect(retry).toBeFocused()
  release()
  await expect(retry).not.toHaveAttribute('aria-disabled', 'true')
  await expect(retry).toBeFocused()
  await expect(alert).toBeVisible()
  await expect(submit(page)).toBeDisabled()

  // a retry answering 404 is the not-available state with focus on the h1
  gate = undefined
  status = 404
  await activate(retry)
  await expect(page.getByRole('alert')).toHaveText(en.studentLesson.notFound)
  await expect(h1(page)).toBeFocused()

  // a successful retry (on a fresh page) fills the inputs, releases the frames and focuses the h1
  status = 500
  await page.goto(lessonUrl(seed))
  await expect(alert).toBeVisible()
  status = 0
  await page.getByRole('button', { name: en.ui.tryAgain }).click()
  await expect(h1(page)).toBeFocused()
  await expect(alert).toHaveCount(0)
  await expect(sendButton(page)).toBeEnabled()
  await expect(gap(page, 1)).toBeEnabled()
})

test('[web-student-content/R4-S16] A 400 with a code at the answer and codes at the units shows the changed item', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { seed } = await stubbed(page, playwright, baseURL)
  await openLesson(page, seed)
  await page.route(ANSWER_PUT, (route) =>
    route.fulfill(
      problem(400, 'VALIDATION_FAILED', {
        errors: [
          { field: 'answer', code: 'TOO_SHORT' },
          { field: 'answer[1]', code: 'TOO_LONG' },
        ],
      }),
    ),
  )
  await typeAnswer(page)
  await send(page)
  const alert = banner(page, en.studentLesson.answerInvalid)
  await expect(alert).toBeVisible()
  await expect(
    form(page).getByRole('button', { name: en.studentLesson.reload }),
  ).toBeVisible()
  await expect(sendButton(page)).toBeFocused()
  for (const input of await gaps(page).all()) {
    await expect(input).not.toHaveAttribute('aria-invalid', 'true')
  }
  await expect(page.getByText('Gap 2: the answer is too long')).toHaveCount(0)
  await expect(gap(page, 2)).toHaveValue('dog')
})

test('[web-student-content/R4-S17] A 400 that maps to nothing is the generic banner', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { seed } = await stubbed(page, playwright, baseURL)
  await openLesson(page, seed)
  await typeAnswer(page)
  const bodies = [
    {
      errors: [{ field: 'answer[5]', code: 'TOO_LONG' }],
    },
    {},
  ]
  for (const extra of bodies) {
    await page.unroute(ANSWER_PUT)
    await page.route(ANSWER_PUT, (route) =>
      route.fulfill(problem(400, 'VALIDATION_FAILED', extra)),
    )
    await send(page)
    await expect(banner(page, en.studentLesson.sendFailed)).toBeVisible()
    await expect(sendButton(page)).toBeFocused()
    await expect(sendButton(page)).toBeEnabled()
    for (const input of await gaps(page).all()) {
      await expect(input).not.toHaveAttribute('aria-invalid', 'true')
    }
    await expect(gap(page, 1)).toHaveValue('kitty')
  }
})

test('[web-student-content/R5-S5] A changed item shows a note above the result block', async ({
  page,
  playwright,
  baseURL,
}) => {
  const pair: SeedItem = {
    type: 'gap-fill',
    title: 'Pair',
    payload: {
      segments: [
        gapSegment('cat', 'kitty'),
        textSegment(' and '),
        gapSegment('dog'),
      ],
    },
  }
  const single: SeedItem = {
    type: 'gap-fill',
    title: 'Single',
    payload: { segments: [textSegment('One '), gapSegment('cat', 'kitty')] },
  }
  const { seed } = await stubbed(page, playwright, baseURL, [
    {
      title: 'Greetings',
      open: true,
      parts: [{ title: 'Changed', items: [pair, single] }],
    },
  ])
  const [pairId, singleId] = seed.lessons[0].itemIds
  const stored = (itemId: string) =>
    entry(itemId, {
      answer: ['cat'],
      marks: ['wrong'],
      acceptedAnswers: [['cat', 'kitty']],
      itemChanged: true,
    })
  await page.route(ANSWERS, (route) =>
    route.fulfill({ json: [stored(pairId), stored(singleId)] }),
  )
  await openLesson(page, seed)

  const note = (index: number) =>
    form(page, index).getByText(en.studentLesson.itemChanged)
  for (const index of [0, 1]) {
    await expect(note(index)).toBeVisible()
    await expect(
      form(page, index).getByRole('status').filter({
        hasText: en.studentLesson.itemChanged,
      }),
    ).toBeVisible()
    await expect(
      form(page, index)
        .getByRole('status')
        .filter({ hasText: en.studentLesson.itemChanged })
        .locator('svg'),
    ).toHaveCount(1)
    // the note stands above the result line
    expect(
      await form(page, index).evaluate((node) => {
        const noteNode = [...node.querySelectorAll('[role="status"]')].find(
          (item) => item.textContent?.includes('changed this item'),
        )!
        const line = [...node.querySelectorAll('p')].find((item) =>
          item.textContent?.includes('Not correct'),
        )!
        return !!(
          noteNode.compareDocumentPosition(line) &
          Node.DOCUMENT_POSITION_FOLLOWING
        )
      }),
    ).toBe(true)
  }
  // the first item has two gaps and one stored answer: the answer fitted
  const first = form(page, 0)
  await expect(resultWord(page, en.studentLesson.result.wrong, 0)).toBeVisible()
  await expect(first.getByRole('list')).toHaveCount(0)
  await expectMarks(page, ['', ''], 0)
  await expect(first.locator('p [aria-hidden="true"] > svg')).toHaveCount(0)
  await expect(first.getByRole('textbox', { name: 'Gap 1' })).toHaveValue('cat')
  await expect(first.getByRole('textbox', { name: 'Gap 2' })).toHaveValue('')
  // the second has one gap, the same as the stored answer: still no rows and no mark
  await expect(resultWord(page, en.studentLesson.result.wrong, 1)).toBeVisible()
  await expect(form(page, 1).getByRole('list')).toHaveCount(0)
  await expectMarks(page, [''], 1)
  await expect(
    form(page, 1).locator('p [aria-hidden="true"] > svg'),
  ).toHaveCount(0)
  await expect(
    form(page, 1).getByRole('textbox', { name: 'Gap 1' }),
  ).toHaveValue('cat')
})

test('[web-student-content/R5-S10] A changed gap-fill item shows no rows', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a gap-fill item of two gaps answered ["cat", "dog"], the second one wrong, and the
  // teacher then swapping the two gaps
  const payload = (first: string, second: string) => ({
    segments: [gapSegment(first), textSegment(' and '), gapSegment(second)],
  })
  const item: SeedItem = {
    type: 'gap-fill',
    title: 'Pair',
    payload: payload('cat', 'bird'),
  }
  const { seed, itemId } = await stubbed(page, playwright, baseURL, [
    {
      title: 'Greetings',
      open: true,
      parts: [{ title: 'Changed', items: [item] }],
    },
  ])
  await putAnswer(page, seed, 0, itemId, ['cat', 'dog'])

  const teacher = await loginContext(
    playwright,
    baseURL,
    seed.teacher.email,
    seed.teacher.password,
  )
  const parts = `/api/teacher/courses/${seed.courseId}/lessons/${seed.lessons[0].id}/parts`
  const get = async (path: string) =>
    (await teacher.get(path, { headers: { Accept: ACCEPT } })).json()
  const [part] = (await get(parts)) as { id: string }[]
  const [saved] = (await get(`${parts}/${part.id}/items`)) as {
    title: string
    version: number
  }[]
  const edited = await teacher.patch(`${parts}/${part.id}/items/${itemId}`, {
    headers: await csrfHeaders(teacher),
    data: {
      version: saved.version,
      title: saved.title,
      payload: payload('bird', 'cat'),
    },
  })
  expect(edited.status(), 'the teacher edits the item').toBe(200)
  await teacher.dispose()

  // when the student opens the lesson
  await openLesson(page, seed)

  // then the note and the item result line are shown
  await expect(
    form(page).getByRole('status').filter({
      hasText: en.studentLesson.itemChanged,
    }),
  ).toBeVisible()
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  // with no rows, no mark and no right answer
  await expect(
    form(page).getByRole('list', { name: en.items.gapFill.result.perGap }),
  ).toHaveCount(0)
  await expectMarks(page, ['', ''])
  await expect(form(page).locator('p [aria-hidden="true"] > svg')).toHaveCount(
    0,
  )
  await expect(form(page).getByText(/Right answer/)).toHaveCount(0)
  // and the inputs still hold what was sent
  await expect(gap(page, 1)).toHaveValue('cat')
  await expect(gap(page, 2)).toHaveValue('dog')
})

// --- R4-S15: keyboard order and the phone ---------------------------------------------------

for (const width of [1280, 360, 320]) {
  test(`[web-student-content/R4-S15] Keyboard order and the phone at ${width} px`, async ({
    page,
    playwright,
    baseURL,
    browserName,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    const seed = await seedStudent(page, playwright, baseURL, [greetings])
    await openLesson(page, seed)
    await fillGap(page, 1, 'cat')
    await fillGap(page, 2, 'cat')
    await fillGap(page, 3, 'rug')
    await send(page)
    await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
    await expect(sendButton(page)).toBeFocused()
    // the answered item shows "Answer again" after its result block (R8-S1)
    await expect(
      page.getByRole('button', { name: 'Answer again: Colours', exact: true }),
    ).toBeVisible()

    // the focusable controls of the page are the back control (the link on a wide screen, the
    // title bar's button below 64rem), the inputs, Check and "Answer again"; the lesson has no
    // second answered item, so the lesson button is the one that follows
    const lessonAction = en.studentLesson.restart.lesson.action
    const wide = width >= 1024
    const names = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          'main a[href], main button, main input, main select, main textarea, main [tabindex]:not([tabindex="-1"])',
        ),
      ].map(
        (node) =>
          node.getAttribute('aria-label') ?? node.textContent?.trim() ?? '',
      ),
    )
    expect(names).toEqual([
      `Back: ${COURSE_TITLE}`,
      'Gap 1',
      'Gap 2',
      'Gap 3',
      en.studentLesson.check,
      'Answer again: Colours',
      lessonAction,
    ])
    // Tab walks the inputs in order, then Check, "Answer again" and the lesson button
    const key = tabKey(browserName)
    await page
      .getByRole(wide ? 'link' : 'button', { name: `Back: ${COURSE_TITLE}` })
      .focus()
    const walked: string[] = []
    for (let step = 0; step < 6; step += 1) {
      await page.keyboard.press(key)
      walked.push(
        await page.evaluate(
          () =>
            document.activeElement?.getAttribute('aria-label') ??
            document.activeElement?.textContent?.trim() ??
            '',
        ),
      )
    }
    expect(walked).toEqual([
      'Gap 1',
      'Gap 2',
      'Gap 3',
      en.studentLesson.check,
      'Answer again: Colours',
      lessonAction,
    ])
    // no result row, message or live region is a tab stop
    expect(
      await page
        .locator('form [role="status"], form ol')
        .evaluateAll(
          (nodes) =>
            nodes.filter((node) =>
              node.matches('[tabindex]:not([tabindex="-1"])'),
            ).length,
        ),
    ).toBe(0)

    if (!wide) {
      // Check is full width and, focused, not hidden by the tab bar
      const send = sendButton(page)
      await send.focus()
      const sendBox = (await send.boundingBox())!
      const formBox = (await form(page).boundingBox())!
      expect(sendBox.width).toBeCloseTo(formBox.width, 0)
      expect(await notHidden(send)).toBe(true)
      const bar = (await page
        .getByRole('navigation', { name: en.rail.label })
        .boundingBox())!
      expect(sendBox.y + sendBox.height).toBeLessThanOrEqual(bar.y + 1)
      await expectNoSideScroll(page, `${width}`)
    }
  })
}

test('[web-student-content/R4-S15] After a right answer the inputs are followed by "Answer again"', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed = await seedStudent(page, playwright, baseURL, [greetings])
  await openLesson(page, seed)
  await fillGap(page, 1, 'kitty')
  await fillGap(page, 2, 'dog')
  await fillGap(page, 3, 'mat')
  await send(page)
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()
  await expect(submit(page)).toHaveCount(0)

  await gap(page, 1).focus()
  for (const next of [
    gap(page, 2),
    gap(page, 3),
    page.getByRole('button', { name: 'Answer again: Colours', exact: true }),
  ]) {
    await page.keyboard.press(tabKey(browserName))
    await expect(next).toBeFocused()
  }
})

// --- R5-S1 and R4-S5: the look of the result lines and the width of Check --------------------

for (const [code, bundle] of [
  ['en', en],
  ['ru', ru],
] as const) {
  test(`[web-student-content/R5-S1] The three result lines are the right icon and the right colour, the word at --text-base 600, no fill (${code})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const single = (title: string): SeedItem => ({
      type: 'gap-fill',
      title,
      payload: { segments: [textSegment('One '), gapSegment('cat')] },
    })
    const { seed } = await stubbed(page, playwright, baseURL, [
      {
        title: 'Greetings',
        open: true,
        parts: [
          { title: 'Results', items: [single('A'), single('B'), single('C')] },
        ],
      },
    ])
    const ids = seed.lessons[0].itemIds
    const kinds = ['correct', 'wrong', 'unchecked'] as const
    await page.route(ANSWERS, (route) =>
      route.fulfill({
        json: kinds.map((result, at) =>
          entry(ids[at], {
            result,
            answer: ['cat'],
            marks: [result === 'correct' ? 'correct' : 'wrong'],
            acceptedAnswers: [['cat']],
          }),
        ),
      }),
    )
    await page.evaluate(
      (language) => localStorage.setItem('teachdash.lang', language),
      code,
    )
    await page.goto(lessonUrl(seed))
    await expect(h1(page)).toBeVisible()
    await expect(form(page, 2)).toBeVisible()
    await settle(page)

    // the shape of each icon (the last path of the `right`, `wrong` and `clock` icons)
    const shapes = {
      correct: 'M7 10.2l2 2 4-4.4',
      wrong: 'M7.5 7.5l5 5M12.5 7.5l-5 5',
      unchecked: 'M10 6v4l2.5 2',
    }
    const tones = {
      correct: '--color-success-text',
      wrong: '--color-danger-text',
      unchecked: '--color-neutral-text',
    }
    const size = await tokenOf(page, 'width', '--icon-size')
    const base = await tokenOf(page, 'font-size', '--text-base')
    for (const [at, result] of kinds.entries()) {
      const line = form(page, at).locator('p:has(> svg):has(> span)')
      await expect(line).toHaveCount(1)
      await expect(line.locator('span')).toHaveText(
        bundle.studentLesson.result[result],
      )
      await expect(line.locator('svg path').last()).toHaveAttribute(
        'd',
        shapes[result],
      )
      await expect(line.locator('svg')).toHaveCSS('width', size)
      await expect(line.locator('svg')).toHaveCSS('height', size)
      const colour = await tokenOf(page, 'color', tones[result])
      await expect(line).toHaveCSS('color', colour)
      await expect(line.locator('span')).toHaveCSS('color', colour)
      await expect(line).toHaveCSS('font-size', base)
      await expect(line).toHaveCSS('font-weight', '600')
      await expect(line).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      await expect(line).toHaveCSS('border-top-width', '0px')
      // under the send row, or under the View when the answer is right and no button shows
      const button = form(page, at).locator('button[type="submit"]')
      await expect(button).toHaveCount(result === 'correct' ? 0 : 1)
      const above =
        result === 'correct' ? form(page, at).locator(':scope > p') : button
      const top = (await line.boundingBox())!.y
      const end = (await above.boundingBox())!
      expect(top - (end.y + end.height)).toBeCloseTo(
        parseFloat(await tokenOf(page, 'width', '--space-block')),
        0,
      )
    }
  })

  test(`[web-student-content/R4-S5] Send keeps its width while busy and the old result block is not dimmed (${code})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const { seed, itemId } = await stubbed(page, playwright, baseURL)
    await page.route(ANSWERS, (route) =>
      route.fulfill({ json: [entry(itemId)] }),
    )
    await page.evaluate(
      (language) => localStorage.setItem('teachdash.lang', language),
      code,
    )
    await page.goto(lessonUrl(seed))
    await expect(h1(page)).toBeVisible()
    await expect(submit(page)).toBeVisible()
    await settle(page)
    const idle = await stableBox(submit(page))

    // the PUT is held: the button reads "Checking…" at the same width
    const held = await holdRequest(page, ANSWER_PUT, 'PUT')
    await submit(page).focus()
    await page.keyboard.press('Enter')
    await expect(submit(page)).toBeDisabled()
    await expect(submit(page)).toHaveAttribute('aria-busy', 'true')
    await expect(submit(page)).toContainText(bundle.studentLesson.checking)
    const busy = await submit(page).boundingBox()
    expect(busy!.width).toBeCloseTo(idle.width, 0)
    expect(busy!.height).toBeCloseTo(idle.height, 0)

    // and the old result block stays, with aria-busy and no dimming
    const block = form(page).locator('div[aria-busy="true"]')
    await expect(block).toHaveCount(1)
    await expect(block).toHaveCSS('opacity', '1')
    held.release()
    await held.stop()
  })
}

// --- R8 and R9: starting an item or the lesson again -----------------------------------------

const untitled: SeedItem = {
  type: 'gap-fill',
  payload: { segments: [textSegment('Say '), gapSegment('cat', 'kitty')] },
}
const plain: SeedItem = {
  type: 'gap-fill',
  title: 'Plain',
  payload: { segments: [textSegment('One '), gapSegment('cat', 'kitty')] },
}
const sentItem: SeedItem = {
  type: 'gap-fill',
  title: 'Sent',
  payload: { segments: [textSegment('Two '), gapSegment('cat', 'kitty')] },
}
const second: SeedItem = {
  type: 'gap-fill',
  title: 'Second',
  payload: { segments: [textSegment('Two '), gapSegment('cat', 'kitty')] },
}
// Five items: "Colours" and an untitled one (answered), "Plain" (no answer), a theory item and
// "Sent" (answered, locked by a homework): the forms are 0, 1, 2 and 3.
const restartLesson: SeedLesson = {
  title: 'Restart',
  open: true,
  parts: [
    { title: 'Practice', items: [colours, untitled, plain, hello, sentItem] },
  ],
}
// "Colours" and "Second", both answered.
const pairLesson: SeedLesson = {
  title: 'Restart',
  open: true,
  parts: [{ title: 'Practice', items: [colours, second] }],
}

const single = (itemId: string, over: Record<string, unknown> = {}) =>
  entry(itemId, {
    answer: ['cat'],
    marks: ['wrong'],
    acceptedAnswers: [['cat', 'kitty']],
    ...over,
  })

// The stored entries of the five items of `restartLesson`.
const restartEntries = (ids: string[]) => [
  entry(ids[0]),
  single(ids[1]),
  single(ids[4], { locked: true }),
]

const startAgain = (page: Page, name = en.studentLesson.restart.item.action) =>
  page.getByRole('button', { name, exact: true })
const lessonButton = (page: Page, bundle: typeof en = en) =>
  page.getByRole('button', {
    name: bundle.studentLesson.restart.lesson.action,
    exact: true,
  })

// What a stubbed `DELETE` does: it records the request, waits for `release()` when it is held and
// answers with `reply()` (a failure by `'abort'`).
async function stubDelete(
  page: Page,
  pattern: string,
  reply: () => Parameters<Route['fulfill']>[0] | 'abort',
  held = false,
) {
  const requests: { headers: Record<string, string>; body: string | null }[] =
    []
  let release: () => void = () => undefined
  const gate = held
    ? new Promise<void>((resolve) => (release = resolve))
    : Promise.resolve()
  await page.route(pattern, async (route) => {
    const request = route.request()
    if (request.method() !== 'DELETE') {
      await route.fallback()
      return
    }
    requests.push({ headers: request.headers(), body: request.postData() })
    await gate
    const answer = reply()
    if (answer === 'abort') await route.abort('failed')
    else await route.fulfill(answer)
  })
  return { requests, release: () => release() }
}

const ITEM_DELETE = '**/api/student/courses/*/lessons/*/items/*/answer'
const noContent = () => ({ status: 204 })
const failure = () => problem(500, 'INTERNAL_ERROR')

// The student's page with the stored answers of `entries(ids)` answered by a stub that
// `DELETE`s change, at `width` and in `lang`.
async function restartPage(
  page: Page,
  playwright: Parameters<typeof seedStudent>[1],
  baseURL: string | undefined,
  options: {
    width?: number
    lang?: 'en' | 'ru'
    lesson?: SeedLesson
    entries?: (ids: string[]) => Record<string, unknown>[]
  } = {},
) {
  const {
    width = 1280,
    lang = 'en',
    lesson = restartLesson,
    entries = restartEntries,
  } = options
  await page.setViewportSize({ width, height: 800 })
  const seed = await seedStudent(page, playwright, baseURL, [lesson])
  const ids = seed.lessons[0].itemIds
  const store = { entries: entries(ids) }
  await page.route(ANSWERS, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: store.entries })
      : route.fallback(),
  )
  await page.evaluate(
    (code) => localStorage.setItem('teachdash.lang', code),
    lang,
  )
  const calls = traceCalls(page)
  await page.goto(lessonUrl(seed))
  await expect(h1(page)).toHaveText(lesson.title)
  await expect(page.locator('form').first()).toBeVisible()
  await expect(page.getByRole('textbox').first()).toBeEnabled()
  await settle(page)
  return { seed, ids, store, calls }
}

for (const width of [1280, 360]) {
  test(`[web-student-content/R8-S1] "Answer again" stands after the result block of an answered item that is not locked, at ${width} px`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await restartPage(page, playwright, baseURL, { width })
    const group = parseFloat(await tokenOf(page, 'width', '--space-group'))

    // "Colours" and the untitled item each have the muted word button inside the form
    for (const [index, name] of [
      [0, `${en.studentLesson.restart.item.action}: Colours`],
      [1, en.studentLesson.restart.item.action],
    ] as const) {
      const frame = form(page, index)
      const button = frame.getByRole('button', { name, exact: true })
      await expect(button).toBeVisible()
      await expect(button).toHaveText(en.studentLesson.restart.item.action)
      await expect(button.locator('svg')).toHaveCount(0)
      await expect(button).toHaveCSS(
        'color',
        await tokenOf(page, 'color', '--color-text-muted'),
      )
      await expect(button).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      // after the result block, a group apart, start-aligned at its natural width
      const result = await button
        .locator('xpath=ancestor::div[1]/preceding-sibling::*[1]')
        .boundingBox()
      const box = (await button.boundingBox())!
      const frameBox = (await frame.boundingBox())!
      expect(box.y - (result!.y + result!.height), `gap ${index}`).toBeCloseTo(
        group,
        0,
      )
      const labelStart = await button.evaluate((node) => {
        const style = getComputedStyle(node)
        return (
          node.getBoundingClientRect().x +
          parseFloat(style.paddingLeft) +
          parseFloat(style.borderLeftWidth)
        )
      })
      // from 64rem the label starts on the content edge; below, the gutter leaves it inside
      const inset =
        width >= 1024
          ? 0
          : group +
            parseFloat(await tokenOf(page, 'width', '--border-width')) -
            parseFloat(await tokenOf(page, 'width', '--space-inline'))
      expect(labelStart - frameBox.x, `start ${index}`).toBeCloseTo(inset, 0)
      expect(box.width, `natural ${index}`).toBeLessThan(frameBox.width / 2)
      expect(box.x + box.width).toBeLessThanOrEqual(frameBox.x + frameBox.width)
      // "Check" stays the only primary button of the item, in its place
      await expect(frame.locator('button[type="submit"]')).toHaveCount(1)
      await expect(frame.getByRole('button')).toHaveCount(2)
      const send = (await sendButton(page).nth(index).boundingBox())!
      if (width === 360) expect(send.width).toBeCloseTo(frameBox.width, 0)
      expect(send.y + send.height).toBeLessThanOrEqual(result!.y)
    }

    // the item with no stored answer, the theory item and the locked item have no such button
    await expect(
      page.getByRole('button', { name: /^Answer again/ }),
    ).toHaveCount(2)
    await expect(
      form(page, 2).getByRole('button', { name: /^Answer again/ }),
    ).toHaveCount(0)
    await expect(form(page, 2).getByRole('button')).toHaveCount(1)
    await expect(form(page, 3).getByRole('button')).toHaveCount(0)
    await expect(page.locator('form')).toHaveCount(4)
    // the page has one primary button per answerable item that is not locked
    await expect(page.locator('button[type="submit"]')).toHaveCount(3)
    await expectNoSideScroll(page, `${width}`)
  })
}

test('[web-student-content/R8-S1] An item answered right has "Answer again" after its result block and no primary button', async ({
  page,
  playwright,
  baseURL,
}) => {
  await restartPage(page, playwright, baseURL, {
    lesson: pairLesson,
    entries: (ids) => [
      single(ids[0], { result: 'correct', answer: ['kitty', 'dog', 'mat'] }),
      single(ids[1]),
    ],
  })
  const frame = form(page, 0)
  const button = startAgain(page, 'Answer again: Colours')
  await expect(button).toBeVisible()
  await expect(frame.locator('button[type="submit"]')).toHaveCount(0)
  await expect(frame.getByRole('button')).toHaveCount(1)
  const result = (await resultBlock(frame).boundingBox())!
  const box = (await button.boundingBox())!
  expect(box.y - (result.y + result.height)).toBeCloseTo(
    parseFloat(await tokenOf(page, 'width', '--space-group')),
    0,
  )
})

test('[web-student-content/R8-S3] While the delete runs the dialog stays open', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { calls } = await restartPage(page, playwright, baseURL)
  const removal = await stubDelete(page, ITEM_DELETE, noContent, true)
  const opener = startAgain(page, 'Answer again: Colours')
  await activate(opener)
  const dialog = page.getByRole('dialog', {
    name: en.studentLesson.restart.item.title,
  })
  await expect(dialog).toBeVisible()
  const danger = dialog.getByRole('button').last()
  const close = dialog.getByRole('button', { name: en.ui.closeDialog })
  const cancel = dialog.getByRole('button', {
    name: en.studentLesson.restart.cancel,
  })
  const idle = (await danger.boundingBox())!

  await danger.press('Enter')
  await expect(danger).toContainText(en.studentLesson.restart.confirming)
  await expect(danger).toHaveAttribute('aria-busy', 'true')
  await expect(danger).toBeDisabled()
  await expect(cancel).toBeDisabled()
  await expect(close).toBeDisabled()
  expect((await danger.boundingBox())!.width).toBeCloseTo(idle.width, 0)
  // Escape, twice (Chrome closes a dialog on the second), the head close button and Cancel
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await close.click({ force: true })
  await cancel.click({ force: true })
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveJSProperty('open', true)
  await expect(page.locator('dialog:modal')).toHaveCount(1)

  expect(removal.requests).toHaveLength(1)
  expect(removal.requests[0].body).toBeNull()
  expect(removal.requests[0].headers['x-xsrf-token']).toBeTruthy()
  expect(calls.filter((call) => call === 'DELETE answer')).toHaveLength(1)
  removal.release()
  await expect(dialog).toHaveCount(0)
  expect(removal.requests).toHaveLength(1)
})

test('[web-student-content/R8-S4] A 204 gives the item back unanswered and leaves the rest of the page as it is', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { store, ids, calls } = await restartPage(page, playwright, baseURL)
  await stubDelete(page, ITEM_DELETE, () => {
    store.entries = store.entries.filter((stored) => stored.itemId !== ids[0])
    return noContent()
  })
  // the second answered item has a typed, unsent change
  await expect(gap(page, 1, 1)).toHaveValue('cat')
  await gap(page, 1, 1).fill('typed')
  const before = calls.length
  const bodies = sentBodies(page)

  await activate(startAgain(page, 'Answer again: Colours'))
  const dialog = page.getByRole('dialog')
  await dialog
    .getByRole('button', { name: en.studentLesson.restart.item.action })
    .press('Enter')
  await expect(dialog).toHaveCount(0)

  // empty and editable, with the result block and its button gone, focus on "Check"
  const frame = form(page, 0)
  for (const input of await frame.getByRole('textbox').all()) {
    await expect(input).toHaveValue('')
    await expect(input).toBeEnabled()
  }
  await expect(resultWord(page, en.studentLesson.result.wrong, 0)).toHaveCount(
    0,
  )
  await expect(
    frame.getByRole('button', { name: /^Answer again/ }),
  ).toHaveCount(0)
  const send = frame.getByRole('button', { name: en.studentLesson.check })
  await expect(send).toBeEnabled()
  await expect(send).toBeFocused()
  await expect(frame.getByRole('status')).toHaveText(
    en.studentLesson.restart.item.done,
  )
  // nothing else was read, and the second item keeps its text and its result
  expect(calls.slice(before)).toEqual(['DELETE answer'])
  await expect(gap(page, 1, 1)).toHaveValue('typed')
  await expect(resultWord(page, en.studentLesson.result.wrong, 1)).toBeVisible()
  await expect(startAgain(page)).toBeVisible()

  // sending "Colours" now sends a PUT
  await page.route(ANSWER_PUT, (route) =>
    route.request().method() === 'PUT'
      ? route.fulfill(okPut(ids[0]))
      : route.fallback(),
  )
  await fillGap(page, 1, 'kitty')
  await send.focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => bodies.length).toBe(1)
  expect(bodies[0]).toEqual({ answer: ['kitty', '', ''] })
})

test('[web-student-content/R8-S4] After a 204 an item that was answered right has "Check" again, with focus', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { store } = await restartPage(page, playwright, baseURL, {
    lesson: pairLesson,
    entries: (ids) => [
      single(ids[0], { result: 'correct', answer: ['kitty', 'dog', 'mat'] }),
      single(ids[1]),
    ],
  })
  await stubDelete(page, ITEM_DELETE, () => {
    store.entries = store.entries.slice(1)
    return noContent()
  })
  const frame = form(page, 0)
  await expect(frame.locator('button[type="submit"]')).toHaveCount(0)

  await activate(startAgain(page, 'Answer again: Colours'))
  const dialog = page.getByRole('dialog')
  await dialog
    .getByRole('button', { name: en.studentLesson.restart.item.action })
    .press('Enter')
  await expect(dialog).toHaveCount(0)

  const again = frame.getByRole('button', { name: en.studentLesson.check })
  await expect(again).toBeVisible()
  await expect(again).toBeFocused()
})

test('[web-student-content/R8-S9] A 409 on a send switches the item to the locked state with focus on its line', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { calls } = await restartPage(page, playwright, baseURL)
  await page.route(ANSWER_PUT, (route) =>
    route.fulfill(problem(409, 'HOMEWORK_LOCKED')),
  )
  const before = calls.length

  // "Plain" has no stored answer; the second run is "Colours", which has one
  for (const [index, typed] of [
    [2, 'typed'],
    [0, 'kitty'],
  ] as const) {
    const frame = form(page, index)
    const input = frame.getByRole('textbox', { name: 'Gap 1', exact: true })
    await input.fill(typed)
    const answered = index === 0
    await frame.getByRole('button', { name: en.studentLesson.check }).focus()
    await page.keyboard.press('Enter')

    const line = frame.getByText(en.studentLesson.locked)
    await expect(line, `${index}`).toBeVisible()
    await expect(input).toBeDisabled()
    await expect(input).toHaveValue(typed)
    await expect(frame.getByRole('button')).toHaveCount(0)
    await expect(
      frame.getByRole('status').filter({ hasText: /./ }),
    ).toHaveCount(1)
    await expect(
      line.locator('xpath=ancestor::*[@tabindex="-1"][1]'),
    ).toBeFocused()
    if (answered) {
      await expect(
        resultWord(page, en.studentLesson.result.wrong, index),
      ).toBeVisible()
    }
  }
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(calls.slice(before).filter((call) => call.startsWith('GET'))).toEqual(
    [],
  )
  // the lesson button counts the change: "Colours" is locked, the untitled item is not
  await expect(lessonButton(page)).toBeVisible()
})

test('[web-student-content/R9-S3] A 204 reads the lesson and the answers again, and the locked answer stays', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { store, calls } = await restartPage(page, playwright, baseURL)
  const removal = await stubDelete(
    page,
    ANSWERS,
    () => {
      store.entries = store.entries.filter((stored) => stored.locked === true)
      return noContent()
    },
    true,
  )
  // "Plain" has a typed, unsent text
  await gap(page, 1, 2).fill('typed')
  const before = calls.length

  await activate(lessonButton(page))
  const dialog = page.getByRole('dialog', {
    name: en.studentLesson.restart.lesson.title,
  })
  const danger = dialog.getByRole('button').last()
  await danger.press('Enter')
  await expect(danger).toContainText(en.studentLesson.restart.confirming)
  await expect(danger).toHaveAttribute('aria-busy', 'true')
  await expect(danger).toBeDisabled()
  await expect(
    dialog.getByRole('button', { name: en.studentLesson.restart.cancel }),
  ).toBeDisabled()
  await expect(
    dialog.getByRole('button', { name: en.ui.closeDialog }),
  ).toBeDisabled()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()
  expect(removal.requests).toHaveLength(1)
  removal.release()
  await expect(dialog).toHaveCount(0)

  // one read of the lesson and one of the answers, then the frames from them
  await expect(h1(page)).toBeFocused()
  await expect(
    page.getByRole('status').filter({
      hasText: en.studentLesson.restart.lesson.done,
    }),
  ).toHaveCount(1)
  expect(calls.slice(before)).toEqual([
    'DELETE answers',
    'GET lesson',
    'GET answers',
  ])
  for (const input of await form(page, 0).getByRole('textbox').all()) {
    await expect(input).toHaveValue('')
    await expect(input).toBeEnabled()
  }
  await expect(gap(page, 1, 2)).toHaveValue('')
  for (const index of [0, 1, 2]) {
    await expect(
      resultWord(page, en.studentLesson.result.wrong, index),
    ).toHaveCount(0)
  }
  const kept = form(page, 3)
  await expect(kept.getByText(en.studentLesson.locked)).toBeVisible()
  await expect(kept.getByRole('textbox')).toHaveValue('cat')
  await expect(resultWord(page, en.studentLesson.result.wrong, 3)).toBeVisible()
  await expect(page.getByRole('button', { name: /^Answer again/ })).toHaveCount(
    0,
  )
  await expect(lessonButton(page)).toHaveCount(0)
})

for (const width of [360, 320]) {
  for (const [code, bundle] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    test(`[web-student-content/R9-S6] Both restarts fit ${width} px in ${code}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      const long = 'T'.repeat(30) + ' ' + 'x'.repeat(69)
      const lesson: SeedLesson = {
        title: 'Restart',
        open: true,
        parts: [
          {
            title: 'Practice',
            items: [{ ...colours, title: long }, plain, sentItem],
          },
        ],
      }
      const { ids } = await restartPage(page, playwright, baseURL, {
        width,
        lang: code,
        lesson,
        entries: (itemIds) => [
          entry(itemIds[0]),
          single(itemIds[2], { locked: true }),
        ],
      })
      const text = bundle.studentLesson
      await expect(page.locator('form')).toHaveCount(3)
      await expectNoSideScroll(page, `${width} ${code} page`)
      expect(ids).toHaveLength(3)

      // the locked line wraps inside the column
      const line = form(page, 2).getByText(text.locked)
      await expect(line).toBeVisible()
      const lineBox = (await line.boundingBox())!
      const formBox = (await form(page, 2).boundingBox())!
      expect(lineBox.x + lineBox.width).toBeLessThanOrEqual(
        formBox.x + formBox.width + 1,
      )

      // both buttons are clear of the tab bar when focused, and the item button stays inside
      const bar = (await page
        .getByRole('navigation', { name: bundle.rail.label })
        .boundingBox())!
      const itemButton = form(page, 0).getByRole('button', {
        name: `${text.restart.item.action}: ${long}`,
        exact: true,
      })
      const footerButton = lessonButton(page, bundle as typeof en)
      for (const button of [itemButton, footerButton]) {
        await button.focus()
        expect(await notHidden(button)).toBe(true)
        const box = (await button.boundingBox())!
        expect(box.x + box.width).toBeLessThanOrEqual(width)
        expect(box.y + box.height).toBeLessThanOrEqual(bar.y + 1)
      }
      await expectNoSideScroll(page, `${width} ${code} focused`)

      // each dialog: text wrapped inside, buttons stacked, a button gap apart, with its error
      const gapPx = parseFloat(
        await tokenOf(page, 'width', '--space-button-gap'),
      )
      const group = parseFloat(await tokenOf(page, 'width', '--space-group'))
      await page.route(ANSWERS, async (route) => {
        if (route.request().method() === 'DELETE')
          await route.fulfill(failure())
        else await route.fallback()
      })
      await page.route(ITEM_DELETE, async (route) => {
        if (route.request().method() === 'DELETE')
          await route.fulfill(failure())
        else await route.fallback()
      })
      for (const [opener, kind] of [
        [itemButton, text.restart.item],
        [footerButton, text.restart.lesson],
      ] as const) {
        await activate(opener)
        const dialog = page.getByRole('dialog', { name: kind.title })
        await expect(dialog).toBeVisible()
        await settle(page)
        const cancel = dialog.getByRole('button', {
          name: text.restart.cancel,
        })
        const danger = dialog.getByRole('button').last()
        await danger.press('Enter')
        const alert = dialog.getByRole('alert')
        await expect(alert).toHaveText(kind.failed)
        await expect(danger).toBeFocused()
        await settle(page)
        const box = (await dialog.boundingBox())!
        expect(box.x, `${kind.title} left`).toBeGreaterThanOrEqual(group - 1)
        expect(box.x + box.width, `${kind.title} right`).toBeLessThanOrEqual(
          width - group + 1,
        )
        const cancelBox = (await cancel.boundingBox())!
        const dangerBox = (await danger.boundingBox())!
        expect(dangerBox.y, 'stacked').toBeGreaterThan(
          cancelBox.y + cancelBox.height - 1,
        )
        expect(
          dangerBox.y - (cancelBox.y + cancelBox.height),
          'button gap',
        ).toBeCloseTo(gapPx, 0)
        const alertBox = (await alert.boundingBox())!
        expect(alertBox.y - (dangerBox.y + dangerBox.height)).toBeGreaterThan(0)
        const body = dialog.getByText(kind.body, { exact: true })
        await expect(body).toBeVisible()
        const bodyBox = (await body.boundingBox())!
        expect(cancelBox.y - (bodyBox.y + bodyBox.height)).toBeGreaterThan(0)
        await expectNoSideScroll(page, `${width} ${code} ${kind.title}`)
        await cancel.press('Enter')
        await expect(dialog).toHaveCount(0)
      }
    })
  }
}

test('[web-student-content/R9-S7] Both restarts work by keyboard', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  const { store, ids } = await restartPage(page, playwright, baseURL, {
    lesson: pairLesson,
    entries: (itemIds) => [entry(itemIds[0]), single(itemIds[1])],
  })
  const key = tabKey(browserName)
  const active = () =>
    page.evaluate(
      () =>
        document.activeElement?.getAttribute('aria-label') ??
        document.activeElement?.textContent?.trim() ??
        '',
    )

  // the order on the page: the back link, each item's inputs, "Check", "Answer again", then the lesson button
  await page.getByRole('link', { name: `Back: ${COURSE_TITLE}` }).focus()
  const walked: string[] = []
  for (let step = 0; step < 8; step += 1) {
    await page.keyboard.press(key)
    walked.push(await active())
  }
  expect(walked).toEqual([
    'Gap 1',
    'Gap 2',
    'Gap 3',
    en.studentLesson.check,
    'Answer again: Colours',
    'Gap 1',
    en.studentLesson.check,
    'Answer again: Second',
  ])
  await page.keyboard.press(key)
  expect(await active()).toBe(en.studentLesson.restart.lesson.action)
  // no result row, message, live region or locked line is a tab stop
  expect(
    await page
      .locator('form [role="status"], form ol')
      .evaluateAll(
        (nodes) =>
          nodes.filter((node) =>
            node.matches('[tabindex]:not([tabindex="-1"])'),
          ).length,
      ),
  ).toBe(0)

  // the item dialog: Tab goes between its buttons and cannot leave, Escape returns focus
  const opener = startAgain(page, 'Answer again: Colours')
  await activate(opener)
  const dialog = page.getByRole('dialog', {
    name: en.studentLesson.restart.item.title,
  })
  const cancel = dialog.getByRole('button', {
    name: en.studentLesson.restart.cancel,
  })
  const danger = dialog.getByRole('button').last()
  const close = dialog.getByRole('button', { name: en.ui.closeDialog })
  await expect(cancel).toBeFocused()
  await page.keyboard.press(key)
  await expect(danger).toBeFocused()
  await page.keyboard.press(`Shift+${key}`)
  await expect(cancel).toBeFocused()
  await page.keyboard.press(`Shift+${key}`)
  await expect(close).toBeFocused()
  await danger.focus()
  await page.keyboard.press(key)
  // never a control of the page behind the dialog
  expect(
    await dialog.evaluate((node) => {
      const at = document.activeElement
      return (
        node.contains(at) ||
        !document.querySelector('main')?.contains(at) ||
        at === document.body
      )
    }),
  ).toBe(true)
  await cancel.focus()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(opener).toBeFocused()

  // a failure leaves focus on the danger button, a success puts it on that item's "Check"
  const removal = await stubDelete(page, ITEM_DELETE, failure)
  await opener.press('Enter')
  await dialog.getByRole('button').last().press('Enter')
  await expect(dialog.getByRole('alert')).toBeVisible()
  await expect(danger).toBeFocused()
  expect(removal.requests).toHaveLength(1)
  await page.unroute(ITEM_DELETE)
  await stubDelete(page, ITEM_DELETE, () => {
    store.entries = store.entries.filter((stored) => stored.itemId !== ids[0])
    return noContent()
  })
  await danger.press('Enter')
  await expect(dialog).toHaveCount(0)
  await expect(
    form(page, 0).getByRole('button', { name: en.studentLesson.check }),
  ).toBeFocused()

  // the lesson dialog: a failure keeps focus on the danger button, a held request ignores two Escapes
  const lessonRemoval = await stubDelete(page, ANSWERS, failure)
  await activate(lessonButton(page))
  const lessonDialog = page.getByRole('dialog', {
    name: en.studentLesson.restart.lesson.title,
  })
  const lessonDanger = lessonDialog.getByRole('button').last()
  await lessonDanger.press('Enter')
  await expect(lessonDialog.getByRole('alert')).toBeVisible()
  await expect(lessonDanger).toBeFocused()
  expect(lessonRemoval.requests).toHaveLength(1)
  await page.unroute(ANSWERS)
  await page.route(ANSWERS, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: store.entries })
      : route.fallback(),
  )
  const held = await stubDelete(
    page,
    ANSWERS,
    () => {
      store.entries = []
      return noContent()
    },
    true,
  )
  await lessonDanger.press('Enter')
  await expect(lessonDanger).toBeDisabled()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(lessonDialog).toBeVisible()
  held.release()
  await expect(lessonDialog).toHaveCount(0)
  await expect(h1(page)).toBeFocused()
})

// --- R8-S8 and R9-S3 over the real backend: an item in a homework the student sent ---------------

const third: SeedItem = {
  type: 'gap-fill',
  title: 'Third',
  payload: { segments: [textSegment('Three '), gapSegment('cat', 'kitty')] },
}

// The student answers "Colours" and "Second", the teacher makes a homework with "Colours" and
// the student sends it.
async function sentHomework(
  page: Page,
  playwright: Parameters<typeof seedStudent>[1],
  baseURL: string | undefined,
) {
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed = await seedStudent(page, playwright, baseURL, [
    {
      title: 'Restart',
      open: true,
      parts: [{ title: 'Practice', items: [colours, second, third] }],
    },
  ])
  const [coloursId, secondId] = seed.lessons[0].itemIds
  await putAnswer(page, seed, 0, coloursId, ['kitty', 'dog', 'mat'])
  await putAnswer(page, seed, 0, secondId, ['dog'])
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
      data: { title: 'Sent homework', itemIds: [coloursId] },
    },
  )
  expect(created.status(), 'creating the homework').toBe(201)
  const { id } = (await created.json()) as { id: string }
  await teacher.dispose()
  const sent = await page.request.post(`/api/student/homework/${id}/send`, {
    headers: await csrfHeaders(page.request),
  })
  expect(sent.status(), 'sending the homework').toBe(204)
  return { seed }
}

test('[web-student-content/R8-S8] An item in a homework the student sent is read-only with one line, no "Send" and no "Answer again"', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { seed } = await sentHomework(page, playwright, baseURL)
  await openLesson(page, seed)

  const locked = form(page, 0)
  const line = locked.getByText(en.studentLesson.locked)
  await expect(line).toBeVisible()
  await expect(
    line.locator('xpath=ancestor-or-self::*[@role="status"]'),
  ).toHaveCount(1)
  // the View holds the stored answer, every input natively disabled
  const inputs = locked.getByRole('textbox')
  await expect(inputs).toHaveCount(3)
  for (const [index, value] of ['kitty', 'dog', 'mat'].entries()) {
    await expect(inputs.nth(index)).toHaveValue(value)
    await expect(inputs.nth(index)).toBeDisabled()
  }
  await expect(locked.getByRole('button')).toHaveCount(0)
  // its result block stands below the line, and the line has no tab stop
  const lineBox = (await line.boundingBox())!
  const word = (await resultWord(
    page,
    en.studentLesson.result.correct,
    0,
  ).boundingBox())!
  expect(word.y).toBeGreaterThan(lineBox.y + lineBox.height)
  await expect(
    line.locator('xpath=ancestor-or-self::*[@tabindex="0"]'),
  ).toHaveCount(0)

  // the other answered item and the unanswered one are normal frames; one primary button each
  await expect(
    form(page, 1).getByRole('button', {
      name: 'Answer again: Second',
      exact: true,
    }),
  ).toBeVisible()
  await expect(
    form(page, 1).getByRole('button', { name: en.studentLesson.check }),
  ).toBeVisible()
  await expect(
    form(page, 2).getByRole('button', { name: en.studentLesson.check }),
  ).toBeVisible()
  await expect(
    form(page, 2).getByRole('button', { name: /^Answer again/ }),
  ).toHaveCount(0)
  await expect(page.locator('button[type="submit"]')).toHaveCount(2)
  await expect(page.getByRole('button', { name: /^Answer again/ })).toHaveCount(
    1,
  )
})

test('[web-student-content/R9-S3] A lesson restart over the real backend keeps the answer of the sent homework and removes the others', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { seed } = await sentHomework(page, playwright, baseURL)
  await openLesson(page, seed)
  await expect(lessonButton(page)).toBeVisible()

  await activate(lessonButton(page))
  const dialog = page.getByRole('dialog', {
    name: en.studentLesson.restart.lesson.title,
  })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button').last().press('Enter')
  await expect(dialog).toHaveCount(0)

  await expect(h1(page)).toBeFocused()
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: en.studentLesson.restart.lesson.done }),
  ).toHaveCount(1)
  // the locked answer and its result stay, the other answer is gone
  const locked = form(page, 0)
  await expect(locked.getByText(en.studentLesson.locked)).toBeVisible()
  await expect(locked.getByRole('textbox').first()).toHaveValue('kitty')
  await expect(
    resultWord(page, en.studentLesson.result.correct, 0),
  ).toBeVisible()
  await expect(gap(page, 1, 1)).toHaveValue('')
  await expect(gap(page, 1, 1)).toBeEnabled()
  await expect(resultWord(page, en.studentLesson.result.wrong, 1)).toHaveCount(
    0,
  )
  await expect(
    resultWord(page, en.studentLesson.result.correct, 1),
  ).toHaveCount(0)
  await expect(lessonButton(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Answer again/ })).toHaveCount(
    0,
  )

  // the backend agrees: one stored answer is left, and it is locked
  const stored = await page.request.get(
    `/api/student/courses/${seed.courseId}/lessons/${seed.lessons[0].id}/answers`,
    { headers: { Accept: ACCEPT } },
  )
  const entries = (await stored.json()) as { itemId: string; locked: boolean }[]
  expect(entries.map((item) => [item.itemId, item.locked])).toEqual([
    [seed.lessons[0].itemIds[0], true],
  ])
})
