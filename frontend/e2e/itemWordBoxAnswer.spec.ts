import {
  expect,
  test,
  type Locator,
  type Page,
  type PlaywrightWorkerArgs,
  type Route,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { ACCEPT } from '../src/api/headers'
import {
  chooseLanguage,
  csrfHeaders,
  loginContext,
  loginInUi,
  tabKey,
} from './accounts'
import { settle, visibleTextRects } from './layout'
import {
  expectNoSideScroll,
  lessonUrl,
  notHidden,
  seedStudent,
  traceCalls,
  type SeedItem,
  type Seeded,
} from './studentSetup'

// The word-box item on the student lesson page (web-item-word-box R5 and R6) against the real
// backend: a teacher builds the course through the API and the page is logged in as the
// assigned student. A run is 1280 CSS px wide on desktop-chromium and 360 on the phones. The
// backend answers every request unless a test says it holds or stubs it.

type Lang = 'en' | 'ru'
const copy = (lang: Lang) => (lang === 'ru' ? ru : en)
const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{\{(\w+)(?:, \w+)?\}\}/g, (_, key: string) =>
    String(values[key]),
  )

let phone = false
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  phone = testInfo.project.name !== 'desktop-chromium'
})
const runWidth = () => (phone ? 360 : 1280)

const text = (value: string) => ({ type: 'text', text: value })
const gap = (answer: string) => ({ type: 'gap', answer })
const wordBox = (
  title: string,
  segments: unknown[],
  extraWords: string[] = [],
): SeedItem => ({
  type: 'gap-fill-word-box',
  title,
  payload: { segments, extraWords },
})

// Three gaps and the box "go", "go", "ran", "swim".
const goItem = wordBox(
  'Go',
  [
    text('I '),
    gap('go'),
    text(' and he '),
    gap('ran'),
    text(' and we '),
    gap('go'),
    text('.'),
  ],
  ['swim'],
)

const LONG = 'q'.repeat(100)

async function seed(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  items: SeedItem[],
  width = runWidth(),
) {
  await page.setViewportSize({ width, height: 800 })
  return seedStudent(
    page,
    playwright,
    baseURL,
    [
      {
        title: 'Greetings',
        open: true,
        parts: [{ title: 'Warm-up', items }],
      },
    ],
    { targetLanguage: 'en' },
  )
}

const form = (page: Page, item = 0) => page.locator('form').nth(item)
const words = (page: Page, item = 0) => form(page, item).locator('ul button')
const word = (page: Page, name: string, item = 0) =>
  form(page, item)
    .locator('ul')
    .getByRole('button', { name, exact: true })
    .first()
const gaps = (page: Page, item = 0) => form(page, item).locator('p button')
const gapName = (lang: Lang, number: number, filled?: string) =>
  filled === undefined
    ? fill(copy(lang).items.wordBox.view.gapEmpty, { number })
    : `${fill(copy(lang).items.wordBox.view.gapFilledPrefix, { number })}${filled}`
const startAgain = (page: Page, lang: Lang = 'en', item = 0) =>
  form(page, item).getByRole('button', {
    name: copy(lang).items.wordBox.view.startAgain,
    exact: true,
  })
// The lesson's own "Answer again: <title>" button of an answered item (after "Check").
const restartItem = (page: Page, title: string, lang: Lang = 'en', item = 0) =>
  form(page, item).getByRole('button', {
    name: fill(copy(lang).studentLesson.restart.item.actionFor, { title }),
    exact: true,
  })
const sendButton = (page: Page, lang: Lang = 'en', item = 0) =>
  form(page, item).getByRole('button', {
    name: copy(lang).studentLesson.check,
    exact: true,
  })
// The result line of an item ("Not correct"), not the hidden words of the rows.
const resultLine = (page: Page, result: string, item = 0) =>
  form(page, item)
    .locator('p > span')
    .filter({ hasText: new RegExp(`^${result}$`) })
const rows = (page: Page, lang: Lang = 'en', item = 0) =>
  form(page, item)
    .getByRole('list', { name: copy(lang).items.wordBox.result.perGap })
    .getByRole('listitem')
// The mark icon after a gap button, and what a wrong gap is described by.
const iconOf = (control: Locator) =>
  control.locator('xpath=following-sibling::span[@aria-hidden="true"]')
const rightLine = (lang: Lang, answer: string) =>
  `${copy(lang).studentLesson.result.wrong} ${fill(copy(lang).items.wordBox.result.rightAnswer, { answer })}`
const expectNoMarks = async (page: Page, item = 0) => {
  for (const control of await gaps(page, item).all()) {
    await expect(control).toHaveAccessibleDescription('')
    await expect(iconOf(control)).toHaveCount(0)
  }
}
const changedNote = (page: Page, item = 0) =>
  form(page, item)
    .getByRole('status')
    .filter({ hasText: en.studentLesson.itemChanged })
const required = (lang: Lang, number: number) =>
  fill(copy(lang).items.wordBox.unitErrors.REQUIRED, { number })
const message = (page: Page, value: string) =>
  form(page).getByText(value, { exact: true })

async function openLesson(page: Page, seeded: Seeded, lang: Lang = 'en') {
  await page.goto(lessonUrl(seeded))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    seeded.lessons[0].title,
  )
  await expect(sendButton(page, lang)).toBeVisible()
  await settle(page)
}

async function place(page: Page, name: string, number: number, item = 0) {
  await word(page, name, item).click()
  await gaps(page, item)
    .nth(number - 1)
    .click()
}

// Presses Check the way a keyboard user does (Safari does not focus a button on a click).
async function send(page: Page, lang: Lang = 'en', item = 0) {
  await sendButton(page, lang, item).focus()
  await page.keyboard.press('Enter')
}

const answerPath = (seeded: Seeded, item = 0) =>
  `/api/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/items/${seeded.lessons[0].itemIds[item]}/answer`

// The student's own answer, as a request of the page's session.
async function putAnswer(
  page: Page,
  seeded: Seeded,
  item: number,
  answer: (string | null)[],
) {
  const response = await page.request.put(answerPath(seeded, item), {
    headers: await csrfHeaders(page.request),
    data: { answer },
  })
  expect(response.status(), 'sending an answer').toBe(200)
}

// The teacher replaces the segments of an item through the API (the page stays logged in as
// the student).
async function teacherEdit(
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  seeded: Seeded,
  item: number,
  segments: unknown[],
) {
  const context = await loginContext(
    playwright,
    baseURL,
    seeded.teacher.email,
    seeded.teacher.password,
  )
  const base = `/api/teacher/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/parts`
  const read = async (path: string) => {
    const body = (await (
      await context.get(path, { headers: { Accept: ACCEPT } })
    ).json()) as unknown
    return (
      Array.isArray(body) ? body : (body as { items: unknown[] }).items
    ) as { id: string; title: string | null; version: number }[]
  }
  const [part] = await read(base)
  const stored = (await read(`${base}/${part.id}/items`)).find(
    (one) => one.id === seeded.lessons[0].itemIds[item],
  )!
  const edited = await context.patch(`${base}/${part.id}/items/${stored.id}`, {
    headers: await csrfHeaders(context),
    data: {
      version: stored.version,
      title: stored.title,
      payload: { segments, extraWords: [] },
    },
  })
  expect(edited.status(), 'the teacher edits the item').toBe(200)
  await context.dispose()
}

// What the page sends: the answer PUTs, in order.
function sentAnswers(page: Page) {
  const sent: { path: string; body: unknown }[] = []
  page.on('request', (request) => {
    if (request.method() === 'PUT' && request.url().endsWith('/answer')) {
      sent.push({
        path: new URL(request.url()).pathname,
        body: request.postDataJSON(),
      })
    }
  })
  return sent
}

const ANSWER_PUT = '**/api/student/courses/*/lessons/*/items/*/answer'
const ANSWERS = '**/api/student/courses/*/lessons/*/answers'

// Holds every request of the method until `release()`, then lets it reach the backend.
async function hold(page: Page, pattern: string, method: string) {
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const answered: Promise<void>[] = []
  const handler = async (route: Route) => {
    if (route.request().method() !== method) {
      await route.fallback()
      return
    }
    const answer = gate.then(() => route.continue())
    answered.push(answer)
    await answer
  }
  await page.route(pattern, handler)
  return {
    release,
    stop: async () => {
      await Promise.all(answered)
      await page.unroute(pattern, handler)
    },
  }
}

// The computed value of a token for a property, in the browser's own units.
function tokenOf(page: Page, property: string, token: string) {
  return page.evaluate(
    ([prop, name]) => {
      const probe = document.createElement('div')
      probe.style.borderStyle = 'solid'
      probe.style.setProperty(prop, `var(${name})`)
      document.body.append(probe)
      const value = getComputedStyle(probe).getPropertyValue(prop)
      probe.remove()
      return value
    },
    [property, token],
  )
}

const styleOf = (locator: Locator, property: string) =>
  locator.evaluate(
    (el, name) => getComputedStyle(el).getPropertyValue(name),
    property,
  )

const heightOf = async (locator: Locator) =>
  (await locator.boundingBox())!.height

const holdsFocus = (page: Page, item = 0) =>
  form(page, item).evaluate((node) => node.contains(document.activeElement))

// --- R5: the send ---------------------------------------------------------------------------

test('[web-item-word-box/R5-S4] Send sends one word per gap, and only "Send" sends', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given an item of three gaps and a second item on the same page
  const other = wordBox('Other', [text('A '), gap('cat'), text('.')])
  const seeded = await seed(page, playwright, baseURL, [goItem, other])
  await openLesson(page, seeded)
  const sent = sentAnswers(page)
  const calls = traceCalls(page)
  const tab = tabKey(browserName)
  const expectTabStops = async (stops: Locator[]) => {
    await stops[0].focus()
    await page.keyboard.press(`Shift+${tab}`)
    expect(await holdsFocus(page), 'nothing stands before the first stop').toBe(
      false,
    )
    await stops[0].focus()
    for (const stop of stops.slice(1)) {
      await page.keyboard.press(tab)
      await expect(stop).toBeFocused()
    }
    await page.keyboard.press(tab)
    expect(await holdsFocus(page), 'nothing stands after Send').toBe(false)
  }

  // then with nothing filled Tab visits the box words, the gaps and "Check"
  const all = async (locator: Locator) =>
    Array.from({ length: await locator.count() }, (_, at) => locator.nth(at))
  await expect(words(page)).toHaveCount(4)
  await expect(startAgain(page)).toBeDisabled()
  await expectTabStops([
    ...(await all(words(page))),
    ...(await all(gaps(page))),
    sendButton(page),
  ])

  // and every word, gap and "Start again" is a plain button
  for (const button of [
    ...(await all(words(page))),
    ...(await all(gaps(page))),
    startAgain(page),
  ]) {
    await expect(button).toHaveAttribute('type', 'button')
  }

  // and Enter and Space on a word, a gap and "Start again" act as a press
  const swim = word(page, 'swim')
  await swim.focus()
  await page.keyboard.press('Enter')
  await expect(swim).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Space')
  await expect(swim).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Space')
  await gaps(page).nth(0).focus()
  await page.keyboard.press('Enter')
  await expect(gaps(page).nth(0)).toHaveAccessibleName(gapName('en', 1, 'swim'))
  await gaps(page).nth(0).focus()
  await page.keyboard.press('Space')
  await expect(gaps(page).nth(0)).toHaveAccessibleName(gapName('en', 1))
  await place(page, 'go', 1)
  await startAgain(page).focus()
  await page.keyboard.press('Enter')
  await expect(gaps(page).nth(0)).toHaveAccessibleName(gapName('en', 1))
  await place(page, 'go', 1)
  await startAgain(page).focus()
  await page.keyboard.press('Space')
  await expect(gaps(page).nth(0)).toHaveAccessibleName(gapName('en', 1))

  // and none of these presses sent the form
  await settle(page)
  expect(calls).toEqual([])
  await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(0)

  // when the three gaps are filled, Tab skips the used words
  await place(page, 'go', 1)
  await place(page, 'ran', 2)
  await place(page, 'go', 3)
  await expectTabStops([
    swim,
    ...(await all(gaps(page))),
    startAgain(page),
    sendButton(page),
  ])

  // when the student presses "Check"
  await sendButton(page).click()
  await expect(resultLine(page, en.studentLesson.result.correct)).toBeVisible()

  // then one PUT of this item went out with a word per gap, followed by one read
  expect(sent).toEqual([
    { path: answerPath(seeded), body: { answer: ['go', 'ran', 'go'] } },
  ])
  expect(calls).toEqual(['PUT answer', 'GET answers'])

  // and the backend stored and returns the same array
  const stored = await page.request.get(
    `/api/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/answers`,
    { headers: { Accept: ACCEPT } },
  )
  const entries = (await stored.json()) as { itemId: string; answer: unknown }[]
  expect(entries).toHaveLength(1)
  expect(entries[0].answer).toEqual(['go', 'ran', 'go'])

  // and no mark is a tab stop; the right answer leaves no "Check"
  await expect(rows(page)).toHaveCount(0)
  for (const control of await gaps(page).all()) {
    await expect(control).toHaveAccessibleDescription('Correct')
  }
  await expect(form(page).locator('button[type="submit"]')).toHaveCount(0)
  await expectTabStops([
    swim,
    ...(await all(gaps(page))),
    startAgain(page),
    restartItem(page, 'Go'),
  ])
})

for (const [variant, lang, filled] of [
  ['gap 2 filled', 'en', true],
  ['all gaps empty', 'en', false],
  ['gap 2 filled, in Russian', 'ru', true],
] as const) {
  test(`[web-item-word-box/R5-S5] Empty gaps stop the send, every one is marked, and a change of a gap clears its mark only (${variant})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given an item of three gaps with gap 2 filled or all of them empty
    const seeded = await seed(page, playwright, baseURL, [goItem])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openLesson(page, seeded, lang)
    const t = copy(lang)
    const calls = traceCalls(page)
    if (filled) await place(page, 'ran', 2)
    const empty = filled ? [1, 3] : [1, 2, 3]
    const marked = gaps(page).nth(empty[0] - 1)
    const height = await heightOf(marked)
    const padding = parseFloat(await styleOf(marked, 'padding-left'))

    // when the student presses "Check" from the keyboard
    await sendButton(page, lang).focus()
    await page.keyboard.press('Space')

    // then every empty gap has the strong danger border and its message, its name unchanged
    const strong = await tokenOf(
      page,
      'border-top-width',
      '--border-width-strong',
    )
    const thin = await tokenOf(page, 'border-top-width', '--border-width')
    const danger = await tokenOf(page, 'color', '--color-danger-text')
    for (const number of empty) {
      const button = gaps(page).nth(number - 1)
      await expect(button).toHaveAttribute('aria-invalid', 'true')
      await expect(button).toHaveAccessibleName(gapName(lang, number))
      await expect(button).toHaveAccessibleDescription(required(lang, number))
      await expect(button).toHaveCSS('border-top-width', strong)
      await expect(button).toHaveCSS('border-top-color', danger)
      // a hover keeps the border
      await button.hover()
      await expect(button).toHaveCSS('border-top-color', danger)
    }
    expect(parseFloat(await styleOf(marked, 'padding-left'))).toBeCloseTo(
      padding - (parseFloat(strong) - parseFloat(thin)),
      1,
    )
    expect(await heightOf(marked)).toBeCloseTo(height, 1)
    if (filled) {
      const second = gaps(page).nth(1)
      await expect(second).not.toHaveAttribute('aria-invalid', /.*/)
      await expect(second).not.toHaveAttribute('aria-describedby', /.*/)
    }

    // and the messages stand in one block with the alert icon and no alert role
    const places: number[] = []
    for (const number of empty) {
      const line = message(page, required(lang, number))
      await expect(line).toBeVisible()
      await expect(line.locator('svg')).toHaveCount(1)
      places.push(
        await line.evaluate((el) =>
          Array.from(el.parentElement!.children).indexOf(el),
        ),
      )
      expect(await line.locator('[tabindex]').count()).toBe(0)
      await expect(line).not.toHaveAttribute('tabindex', /.*/)
    }
    expect(places).toEqual(empty.map((_, at) => at))
    // the block is under the text and above "Start again"
    const box = async (target: Locator) => (await target.boundingBox())!
    const textBox = await box(form(page).locator('p:has(button)'))
    const firstLine = await box(message(page, required(lang, empty[0])))
    const lastLine = await box(message(page, required(lang, empty.at(-1)!)))
    const restart = await box(startAgain(page, lang))
    expect(firstLine.y).toBeGreaterThanOrEqual(textBox.y + textBox.height)
    expect(lastLine.y + lastLine.height).toBeLessThanOrEqual(restart.y)
    await expect(form(page).getByRole('alert')).toHaveCount(0)

    // and focus is on the first empty gap, "Check" stays as it was, no banner, no request
    await expect(marked).toBeFocused()
    await expect(sendButton(page, lang)).toBeEnabled()
    await expect(page.getByText(t.studentLesson.sendFailed)).toHaveCount(0)
    await settle(page)
    expect(calls).toEqual([])

    // when gap 3 is pressed with nothing picked, it says so and keeps the mark
    const third = gaps(page).nth(2)
    await third.click()
    await expect(
      form(page)
        .getByRole('status')
        .filter({ hasText: t.items.wordBox.view.live.selectFirst }),
    ).toHaveCount(1)
    await expect(third).toHaveAttribute('aria-invalid', 'true')

    // when gap 1 is filled, its mark and message go, the others stay
    const first = gaps(page).nth(0)
    await word(page, 'swim').click()
    await expect(first).toHaveAttribute('aria-invalid', 'true')
    await first.click()
    await expect(first).not.toHaveAttribute('aria-invalid', /.*/)
    await expect(message(page, required(lang, 1))).toHaveCount(0)
    for (const number of empty.slice(1)) {
      await expect(gaps(page).nth(number - 1)).toHaveAttribute(
        'aria-invalid',
        'true',
      )
      await expect(message(page, required(lang, number))).toBeVisible()
    }

    // and it stays unmarked when emptied again
    await first.click()
    await expect(first).toHaveAccessibleName(gapName(lang, 1))
    await expect(first).not.toHaveAttribute('aria-invalid', /.*/)

    // when "Check" is pressed again, the empty gaps are marked and gap 1 takes focus
    await send(page, lang)
    for (const number of empty) {
      await expect(gaps(page).nth(number - 1)).toHaveAttribute(
        'aria-invalid',
        'true',
      )
    }
    await expect(first).toBeFocused()
    await expect(page.getByText(t.studentLesson.sendFailed)).toHaveCount(0)

    // and "Start again" empties gap 2, the empty marked gaps stay marked
    if (filled) {
      await startAgain(page, lang).click()
      await expect(gaps(page).nth(1)).toHaveAccessibleName(gapName(lang, 2))
      await expect(gaps(page).nth(1)).not.toHaveAttribute('aria-invalid', /.*/)
      for (const number of empty) {
        await expect(gaps(page).nth(number - 1)).toHaveAttribute(
          'aria-invalid',
          'true',
        )
      }
    }
    await settle(page)
    expect(calls).toEqual([])
  })
}

// Where the gaps and the runs of plain text stand, measured from the paragraph.
const textLayout = (page: Page) =>
  form(page)
    .locator('p:has(button)')
    .evaluate((paragraph) => {
      const origin = paragraph.getBoundingClientRect()
      const round = (value: number) => Math.round(value * 10) / 10
      const box = (rect: DOMRect) => ({
        x: round(rect.x - origin.x),
        y: round(rect.y - origin.y),
        width: round(rect.width),
        height: round(rect.height),
      })
      // A run of text is in a span of its own with no class; a gap's wrapper and a mark's
      // description have one, so their hidden text is not measured.
      const nodes = [
        ...paragraph.querySelectorAll(':scope > span:not([class])'),
      ].flatMap((span) => [...span.childNodes])
      return {
        height: round(origin.height),
        gaps: [...paragraph.querySelectorAll('button')].map((node) =>
          box(node.getBoundingClientRect()),
        ),
        text: nodes
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .flatMap((node) => {
            const range = document.createRange()
            range.selectNodeContents(node)
            return [...range.getClientRects()].map(box)
          }),
      }
    })

test('[web-item-word-box/R5-S5] Marking a filled gap keeps the height of a wrapped and a one-line gap and does not move the text', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a filled gap whose word wraps and one on a single line, the send answered with a
  // 400 at both (no real edit of an item gives these codes)
  const item = wordBox('Wrap', [
    text('Say '),
    gap(LONG),
    text(' and then read the rest of this sentence before you '),
    gap('go'),
    text(' home.\nThe last line.'),
  ])
  const seeded = await seed(page, playwright, baseURL, [item])
  await page.route(ANSWER_PUT, (route) =>
    route.fulfill({
      status: 400,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        status: 400,
        code: 'VALIDATION_FAILED',
        errors: [
          { field: 'answer[0]', code: 'INVALID_FORMAT' },
          { field: 'answer[1]', code: 'INVALID_FORMAT' },
        ],
      }),
    }),
  )
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const strong = () =>
    tokenOf(page, 'border-top-width', '--border-width-strong')

  for (const width of phone ? [360] : [1280, 360]) {
    await page.setViewportSize({ width, height: 800 })
    await openLesson(page, seeded)
    await place(page, LONG, 1)
    await place(page, 'go', 2)
    await settle(page)
    const before = await textLayout(page)
    const control = parseFloat(
      await tokenOf(page, 'height', '--control-height'),
    )
    expect(before.gaps[0].height, 'the long word wraps').toBeGreaterThan(
      control + 1,
    )
    expect(before.gaps[1].height, 'the short word does not').toBeCloseTo(
      control,
      0,
    )
    expect(before.text.length).toBeGreaterThan(2)

    // when the gaps are marked
    await send(page)
    for (const at of [0, 1]) {
      await expect(gaps(page).nth(at)).toHaveCSS(
        'border-top-width',
        await strong(),
      )
    }
    await settle(page)

    // then no gap changes its size and the text stays where it was
    expect(await textLayout(page), `at ${width}`).toEqual(before)
  }
})

test('[web-item-word-box/R5-S6] While busy or held the View is disabled and focus comes back', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given every gap filled and an extra word picked
  const seeded = await seed(page, playwright, baseURL, [goItem])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openLesson(page, seeded)
  const sent = sentAnswers(page)
  await place(page, 'go', 1)
  // the last two swapped, so the result is wrong and "Check" stays
  await place(page, 'go', 2)
  await place(page, 'ran', 3)
  const swim = word(page, 'swim')
  await swim.click()
  await page.mouse.move(0, 0)
  const opacity = await tokenOf(page, 'opacity', '--opacity-disabled')
  const idleWidth = (await sendButton(page).boundingBox())!.width
  const controls = async () => [
    ...(await words(page).all()),
    ...(await gaps(page).all()),
  ]
  // the borders as they stand before a send: a mark stays while the send is in flight
  const borders: string[] = []
  const readBorders = async () => {
    borders.length = 0
    for (const button of await controls()) {
      borders.push(await styleOf(button, 'border-top-color'))
    }
  }
  await readBorders()
  const placements = async () => {
    for (const [at, name] of ['go', 'go', 'ran'].entries()) {
      await expect(gaps(page).nth(at)).toHaveAccessibleName(
        gapName('en', at + 1, name),
      )
    }
    await expect(swim).toHaveAttribute('aria-pressed', 'true')
    await expect(
      words(page).filter({ hasText: en.items.wordBox.view.used }),
    ).toHaveCount(3)
  }

  const busy = async () => {
    const all = await controls()
    expect(all).toHaveLength(7)
    for (const button of [...all, startAgain(page)]) {
      await expect(button).toBeDisabled()
      await expect(button).toHaveCSS('opacity', opacity)
      await expect(button).toHaveCSS('cursor', 'not-allowed')
    }
    for (const [at, button] of all.entries()) {
      await button.hover({ force: true })
      await expect(button).toHaveCSS('border-top-color', borders[at])
    }
    await placements()
    const sending = page.getByRole('button', {
      name: en.studentLesson.checking,
    })
    await expect(sending).toBeDisabled()
    expect((await sending.boundingBox())!.width).toBeCloseTo(idleWidth, 0)
  }
  const idle = async () => {
    await expect(startAgain(page)).toBeEnabled()
    await expect(swim).toBeEnabled()
    for (const button of await gaps(page).all()) {
      await expect(button).toBeEnabled()
    }
    await placements()
  }

  // when "Check" is pressed with the PUT held, and a second submit is dispatched in code
  const put = await hold(page, ANSWER_PUT, 'PUT')
  await send(page)
  await busy()
  await form(page).evaluate((node) => (node as HTMLFormElement).requestSubmit())
  put.release()
  await put.stop()

  // then one PUT only was sent, the View is enabled and focus is on "Check"
  await expect(resultLine(page, en.studentLesson.result.wrong)).toBeVisible()
  await idle()
  await expect(sendButton(page)).toBeFocused()
  expect(sent).toHaveLength(1)

  // and the same while the re-read is held
  await readBorders()
  const reread = await hold(page, ANSWERS, 'GET')
  await send(page)
  await busy()
  await form(page).evaluate((node) => (node as HTMLFormElement).requestSubmit())
  reread.release()
  await reread.stop()
  await idle()
  await expect(sendButton(page)).toBeFocused()
  expect(sent).toHaveLength(2)

  // and a submit in code while gap 1 has focus returns focus to gap 1
  const third = await hold(page, ANSWER_PUT, 'PUT')
  await gaps(page).nth(0).focus()
  await form(page).evaluate((node) => (node as HTMLFormElement).requestSubmit())
  await busy()
  third.release()
  await third.stop()
  await idle()
  await expect(gaps(page).nth(0)).toBeFocused()
  expect(sent).toHaveLength(3)
})

test('[web-item-word-box/R5-S6] The stored answers fail to load, so the View and Send are held', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [goItem])
  const calls = traceCalls(page)
  await page.route(ANSWERS, (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
    }),
  )
  await page.goto(lessonUrl(seeded))
  await expect(page.getByText(en.studentLesson.answersFailed)).toBeVisible()
  await expect(words(page)).toHaveCount(4)
  for (const button of [
    ...(await words(page).all()),
    ...(await gaps(page).all()),
    startAgain(page),
    sendButton(page),
  ]) {
    await expect(button).toBeDisabled()
  }
  await words(page).first().click({ force: true })
  await gaps(page).first().click({ force: true })
  await sendButton(page).click({ force: true })
  await settle(page)
  await expect(gaps(page).first()).toHaveAccessibleName(gapName('en', 1))
  expect(calls.filter((call) => call.startsWith('PUT'))).toEqual([])
})

test('[web-item-word-box/R5-S7] An item that lost a gap answers the send with the "Reload" banner', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given every gap of an item filled
  const seeded = await seed(page, playwright, baseURL, [goItem])
  await openLesson(page, seeded)
  await place(page, 'go', 1)
  await place(page, 'ran', 2)
  await place(page, 'go', 3)

  // when the teacher removes a gap and the student sends
  await teacherEdit(playwright, baseURL, seeded, 0, [
    text('I '),
    gap('go'),
    text(' and he '),
    gap('ran'),
    text('.'),
  ])
  await send(page)

  // then the banner with "Reload" shows, no gap is marked, the words stay and focus too
  const banner = page.getByText(en.studentLesson.answerInvalid)
  await expect(banner).toBeVisible()
  await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(0)
  await expect(gaps(page)).toHaveCount(3)
  await expect(gaps(page).nth(2)).toHaveAccessibleName(gapName('en', 3, 'go'))
  await expect(sendButton(page)).toBeFocused()

  // and "Reload" shows the lesson with the new content and nothing stored
  await page
    .getByRole('button', { name: en.studentLesson.reload, exact: true })
    .click()
  await expect(gaps(page)).toHaveCount(2)
  await expect(banner).toHaveCount(0)
  await expect(resultLine(page, en.studentLesson.result.correct)).toHaveCount(0)
  await expect(rows(page)).toHaveCount(0)
  await expectNoMarks(page)
})

// --- R6: the result and the stored answer ----------------------------------------------------

test('[web-item-word-box/R6-S5] A reload shows the stored words and the result', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item of three gaps with the box "go", "went", "go" and a second item
  const first = wordBox('First', [
    text('A '),
    gap('go'),
    text(' B '),
    gap('went'),
    text(' C '),
    gap('go'),
  ])
  const second = wordBox('Second', [text('A '), gap('cat'), text('.')])
  const seeded = await seed(page, playwright, baseURL, [first, second])
  const emptyItem = async (item: number, count: number) => {
    await expect(gaps(page, item)).toHaveCount(count)
    for (let at = 0; at < count; at++) {
      await expect(gaps(page, item).nth(at)).toHaveAccessibleName(
        gapName('en', at + 1),
      )
    }
    await expect(rows(page, 'en', item)).toHaveCount(0)
    await expectNoMarks(page, item)
    for (const result of Object.values(en.studentLesson.result)) {
      await expect(resultLine(page, result, item)).toHaveCount(0)
    }
  }

  // and with no stored answer every gap is empty and there is no result
  await openLesson(page, seeded)
  await emptyItem(0, 3)
  await emptyItem(1, 1)

  // when the first item has a stored answer and the page is shown again
  await putAnswer(page, seeded, 0, ['go', null, 'go'])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await expect(resultLine(page, en.studentLesson.result.wrong)).toBeVisible()

  // then gaps 1 and 3 hold "go", both "go" words are used and gap 2 is empty
  await expect(gaps(page).nth(0)).toHaveAccessibleName(gapName('en', 1, 'go'))
  await expect(gaps(page).nth(1)).toHaveAccessibleName(gapName('en', 2))
  await expect(gaps(page).nth(2)).toHaveAccessibleName(gapName('en', 3, 'go'))
  const used = words(page).filter({ hasText: en.items.wordBox.view.used })
  await expect(used).toHaveCount(2)
  for (const button of await used.all()) {
    await expect(button).toBeDisabled()
    await expect(button).toHaveAccessibleName(/^go\s*, used$/)
  }
  await expect(word(page, 'went')).toBeEnabled()
  await expect(rows(page)).toHaveCount(0)
  await expect(gaps(page).nth(0)).toHaveAccessibleDescription('Correct')
  await expect(gaps(page).nth(1)).toHaveAccessibleDescription(
    rightLine('en', 'went'),
  )
  await expect(gaps(page).nth(2)).toHaveAccessibleDescription('Correct')
  await expect(iconOf(gaps(page).nth(1))).toHaveCount(1)

  // and a marked gap has the status border and fill, which a hover keeps
  for (const [at, tone] of [
    [0, 'success'],
    [1, 'danger'],
  ] as const) {
    const control = gaps(page).nth(at)
    await expect(control).toHaveCSS('transition-duration', '0s')
    const border = await tokenOf(page, 'color', `--color-${tone}-text`)
    await expect(control).toHaveCSS('border-top-color', border)
    await expect(control).toHaveCSS(
      'background-color',
      await tokenOf(page, 'background-color', `--color-${tone}-background`),
    )
    await control.hover()
    await expect(control).toHaveCSS('border-top-color', border)
  }
  // the word " C " follows the right answer, which has an end space
  await expect(form(page).getByText('Right answer: went')).toHaveCSS(
    'margin-inline-end',
    await tokenOf(page, 'width', '--space-inline'),
  )

  // and the second item has every gap empty and no result
  await emptyItem(1, 1)
})

test('[web-item-word-box/R6-S6] A changed item shows the note, no rows and no marks', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given two items answered "go", "ran"; then the teacher replaces "ran" with "run" in the
  // first and gives the second three gaps
  const segments = [text('I '), gap('go'), text(' and he '), gap('ran')]
  const seeded = await seed(page, playwright, baseURL, [
    wordBox('First', segments),
    wordBox('Second', segments),
  ])
  await putAnswer(page, seeded, 0, ['go', 'ran'])
  await putAnswer(page, seeded, 1, ['go', 'ran'])
  const changed = [text('I '), gap('go'), text(' and he '), gap('run')]
  await teacherEdit(playwright, baseURL, seeded, 0, changed)
  await teacherEdit(playwright, baseURL, seeded, 1, [
    ...changed,
    text(' and '),
    gap('x'),
  ])

  // when the page is shown
  await openLesson(page, seeded)

  // then each item has the note above its result line, no rows, and "go" in gap 1 only
  for (const [item, count] of [
    [0, 2],
    [1, 3],
  ]) {
    await expect(changedNote(page, item)).toBeVisible()
    const line = resultLine(page, en.studentLesson.result.correct, item)
    await expect(line).toBeVisible()
    expect((await changedNote(page, item).boundingBox())!.y).toBeLessThan(
      (await line.boundingBox())!.y,
    )
    await expect(rows(page, 'en', item)).toHaveCount(0)
    await expectNoMarks(page, item)
    await expect(gaps(page, item)).toHaveCount(count)
    await expect(gaps(page, item).nth(0)).toHaveAccessibleName(
      gapName('en', 1, 'go'),
    )
    for (let at = 1; at < count; at++) {
      await expect(gaps(page, item).nth(at)).toHaveAccessibleName(
        gapName('en', at + 1),
      )
    }
  }

  // and after the empty gap is filled and sent, the gaps of the current item are marked
  await place(page, 'run', 2)
  await send(page)
  await expect(gaps(page).nth(0)).toHaveAccessibleDescription('Correct')
  await expect(gaps(page).nth(1)).toHaveAccessibleDescription('Correct')
  await expect(changedNote(page)).toHaveCount(0)
  await expect(changedNote(page, 1)).toBeVisible()
})

// --- R5-S8, R6-S7: the phone ----------------------------------------------------------------

// 25 gaps between short words; the 100-letter word is in the box.
function manyGaps() {
  const segments: unknown[] = []
  for (let index = 1; index <= 25; index++) {
    segments.push(text(` word${index} `))
    segments.push(gap(index === 3 ? LONG : `a${index}`))
  }
  return wordBox('Many gaps', segments)
}

for (const width of [360, 320]) {
  for (const lang of ['en', 'ru'] as const) {
    test(`[web-item-word-box/R5-S8] The View, the messages and Send fit a phone at ${width} px in ${lang}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      // given 25 empty gaps and a 100-letter word in the box
      const seeded = await seed(page, playwright, baseURL, [manyGaps()], width)
      if (lang === 'ru') await chooseLanguage(page, 'ru')
      await openLesson(page, seeded, lang)
      const t = copy(lang)
      await expect(gaps(page)).toHaveCount(25)
      await expect(word(page, LONG)).toBeVisible()

      // when the student presses "Check"
      await sendButton(page, lang).focus()
      await page.keyboard.press('Space')

      // then the box, the text and the 25 messages wrap and none is clipped
      const lines = form(page).locator('p', {
        hasText: new RegExp(`^${required(lang, 1).replace('1', '\\d+')}$`),
      })
      await expect(lines).toHaveCount(25)
      await settle(page)
      for (const locator of [
        form(page).locator('ul'),
        form(page).locator('p:has(button)'),
        ...(await lines.all()),
        ...(await words(page).all()),
      ]) {
        const fit = await locator.evaluate((el) => ({
          right: el.getBoundingClientRect().right,
          clipped: el.scrollWidth > el.clientWidth,
        }))
        expect(fit.right).toBeLessThanOrEqual(width)
        expect(fit.clipped).toBe(false)
      }
      const line = await form(page)
        .locator('p:has(button)')
        .evaluate((el) => el.clientWidth)
      for (const button of await gaps(page).all()) {
        expect((await button.boundingBox())!.width).toBeLessThanOrEqual(line)
      }
      await expectNoSideScroll(page, `${width} ${lang}`)

      // and focus is on the first gap, in view and clear of the tab bar
      const first = gaps(page).nth(0)
      await expect(first).toBeFocused()
      await expect(first).toBeInViewport()
      await expect.poll(() => notHidden(first)).toBe(true)
      const bar = () =>
        page.getByRole('navigation', { name: t.rail.label }).boundingBox()
      const firstBox = (await first.boundingBox())!
      expect(firstBox.y + firstBox.height / 2).toBeLessThanOrEqual(
        (await bar())!.y,
      )

      // and "Check" is full width and not hidden when focused
      const button = sendButton(page, lang)
      await button.focus()
      await expect.poll(() => notHidden(button)).toBe(true)
      const sendBox = (await button.boundingBox())!
      expect(sendBox.width).toBeCloseTo(
        (await form(page).boundingBox())!.width,
        0,
      )
      expect(sendBox.y + sendBox.height).toBeLessThanOrEqual(
        (await bar())!.y + 1,
      )
    })

    test(`[web-item-word-box/R6-S7] The rows fit a phone screen at ${width} px in ${lang}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      // given 25 gaps, every word of 100 letters and every one sent to the wrong gap: the box
      // words are moved on by one gap, and no two neighbours are equal
      const other = 'r'.repeat(100)
      const answers = Array.from({ length: 25 }, (_, at) =>
        at === 24 ? other : [LONG, other, 's'.repeat(100)][at % 3],
      )
      const item = wordBox(
        'Many gaps',
        answers.flatMap((answer, at) => [text(` word${at + 1} `), gap(answer)]),
      )
      const seeded = await seed(page, playwright, baseURL, [item], width)
      const sent = answers.map((_, at) => answers[(at + 1) % 25])
      await putAnswer(page, seeded, 0, sent)
      if (lang === 'ru') await chooseLanguage(page, 'ru')

      // when the result is shown
      await openLesson(page, seeded, lang)
      const t = copy(lang)
      const result = resultLine(page, t.studentLesson.result.wrong)
      await expect(result).toBeVisible()

      // then every gap is marked wrong, and the words, icons and right answers fit
      await expect(rows(page, lang)).toHaveCount(0)
      await expect(gaps(page)).toHaveCount(25)
      for (const [at, control] of (await gaps(page).all()).entries()) {
        await expect(control).toContainText(sent[at])
        await expect(control).toHaveAccessibleDescription(
          rightLine(lang, answers[at]),
        )
        await expect(iconOf(control)).toHaveCount(1)
        for (const part of [control, iconOf(control)]) {
          const box = (await part.boundingBox())!
          expect(box.x + box.width).toBeLessThanOrEqual(width)
        }
        expect(
          await control.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true)
      }
      const lines = form(page).locator('p [id] > span:last-child > [lang="en"]')
      await expect(lines).toHaveText(answers)
      for (const box of (await visibleTextRects(lines)).flat()) {
        expect(box.right).toBeLessThanOrEqual(width)
      }

      // and the item result wraps whole, with no side scroll
      const lineHeight = parseFloat(await styleOf(result, 'line-height'))
      expect((await result.boundingBox())!.height).toBeLessThanOrEqual(
        lineHeight * 1.5,
      )
      await expectNoSideScroll(page, `${width} ${lang}`)

      // and the rows of the teacher's results page wrap at 360, with no side scroll
      if (width !== 360) return
      await page.context().clearCookies()
      await page.evaluate(() => localStorage.clear())
      await loginInUi(page, seeded.teacher, /\/teacher$/)
      if (lang === 'ru') await chooseLanguage(page, 'ru')
      await page.goto(
        `/teacher/courses/${seeded.courseId}/students/${seeded.studentId}/lessons/${seeded.lessons[0].id}`,
      )
      const listed = page
        .getByRole('list', { name: t.items.wordBox.result.perGap })
        .getByRole('listitem')
      await expect(listed).toHaveCount(25)
      await expect(listed.first()).toContainText(
        fill(t.items.wordBox.result.rightAnswer, { answer: answers[0] }),
      )
      await expect(listed.first()).toContainText(
        fill(t.items.gapFill.gapLabel, { number: 1 }),
      )
      await expect(listed.first()).toContainText(sent[0])
      const fit = await listed.evaluateAll((nodes) =>
        nodes.map((node) => ({
          right: node.getBoundingClientRect().right,
          clipped: node.scrollWidth > node.clientWidth,
          focusable: node.querySelectorAll('a, button, [tabindex]').length,
        })),
      )
      for (const row of fit) {
        expect(row.right).toBeLessThanOrEqual(width)
        expect(row.clipped).toBe(false)
        expect(row.focusable).toBe(0)
      }
      await expectNoSideScroll(page, `teacher ${width} ${lang}`)
    })
  }
}
