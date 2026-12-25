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

// The dropdown item on the student lesson page (web-item-dropdown R5 and R6) against the real
// backend: a teacher builds the course through the API and the page is logged in as the
// assigned student. A run is 1280 CSS px wide on desktop-chromium and 360 on the phones, and
// a test that is for a width says so in its title. The backend answers every request, a held
// request is only delayed.

type Lang = 'en' | 'ru'
const copy = (lang: Lang) => (lang === 'ru' ? ru : en)

let phone = false
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  phone = testInfo.project.name !== 'desktop-chromium'
})
const runWidth = () => (phone ? 360 : 1280)

// A hover must not race a running transition: with reduced motion the item has none. This
// mirrors withoutTransitions in itemMatchingAnswer.spec.ts (PR #826, now on main); issue #836
// merges the two copies into one shared helper.
const withoutTransitions = async (page: Page, item: Locator) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(item).toHaveCSS('transition-duration', '0s')
}

const gapSeg = (options: string[], correct: number) => ({
  type: 'gap',
  options,
  correct,
})
const textSeg = (text: string) => ({ type: 'text', text })
const dropdown = (title: string, segments: unknown[]): SeedItem => ({
  type: 'dropdown',
  title,
  payload: { segments },
})

// "The cat [is/was/are] here and the [dog/cat]." (the stored order, so "are" is 2, "dog" is 0)
const catSegments = [
  textSeg('The cat '),
  gapSeg(['is', 'was', 'are'], 1),
  textSeg(' here and the '),
  gapSeg(['dog', 'cat'], 0),
  textSeg('.'),
]
const cat = dropdown('Cat', catSegments)

// Three gaps, the options "is/was/are", "dog/cat", "was/were"; the right ones are the first.
const threeSegments = [
  textSeg('Say '),
  gapSeg(['is', 'was', 'are'], 0),
  textSeg(' and '),
  gapSeg(['dog', 'cat'], 0),
  textSeg(' and '),
  gapSeg(['was', 'were'], 0),
  textSeg('.'),
]
const three = dropdown('Three', threeSegments)

// Three gaps for the check: red/blue, dog/cat, sun/moon.
const colourSegments = [
  textSeg('A '),
  gapSeg(['red', 'blue'], 0),
  textSeg(' B '),
  gapSeg(['dog', 'cat'], 0),
  textSeg(' C '),
  gapSeg(['sun', 'moon'], 0),
  textSeg('.'),
]
const colours = dropdown('Colours', colourSegments)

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

const form = (page: Page, index = 0) => page.locator('form').nth(index)
const gapName = (lang: Lang, number: number) =>
  copy(lang).items.gapFill.gapLabel.replace('{{number}}', String(number))
const select = (page: Page, number: number, item = 0, lang: Lang = 'en') =>
  form(page, item).getByRole('combobox', {
    name: gapName(lang, number),
    exact: true,
  })
const selects = (page: Page, item = 0) => form(page, item).getByRole('combobox')
const sendButton = (page: Page, lang: Lang = 'en') =>
  page.getByRole('button', {
    name: copy(lang).studentLesson.check,
    exact: true,
  })
// The result line of an item ("Not correct"), not the hidden words of the rows.
const resultWord = (page: Page, text: string, index = 0) =>
  form(page, index)
    .locator('p > span')
    .filter({ hasText: new RegExp(`^${text}$`) })
const rowsOf = (page: Page, lang: Lang = 'en', item = 0) =>
  form(page, item).getByRole('list', {
    name: copy(lang).items.dropdown.result.perGap,
  })

// The mark icon after a select, and what a checked gap is described by.
const iconOf = (field: Locator) =>
  field.locator('xpath=../following-sibling::span[@aria-hidden="true"]')
const rightLine = (lang: Lang, answer: string) =>
  `${copy(lang).studentLesson.result.wrong} ${copy(lang).items.dropdown.result.rightAnswer.replace('{{answer}}', answer)}`

// The success or danger border and fill and the icon of a marked select; '' for no mark.
async function expectMarked(
  page: Page,
  field: Locator,
  description: string,
  mark: 'success' | 'danger' | '',
) {
  await expect(field).toHaveAccessibleDescription(description)
  await expect(field).not.toHaveAttribute('aria-invalid', /.*/)
  await expect(iconOf(field)).toHaveCount(mark ? 1 : 0)
  const border = mark ? `--color-${mark}-text` : '--color-control-border'
  await expect(field).toHaveCSS(
    'border-top-color',
    await tokenOf(page, 'color', border),
  )
  await expect(field).toHaveCSS(
    'background-color',
    await tokenOf(
      page,
      'background-color',
      mark ? `--color-${mark}-background` : '--color-surface',
    ),
  )
}

async function expectNoMarks(page: Page) {
  for (const field of await selects(page).all()) {
    await expect(field).toHaveAccessibleDescription('')
    await expect(iconOf(field)).toHaveCount(0)
  }
}

async function openLesson(page: Page, seeded: Seeded, lang: Lang = 'en') {
  await page.goto(lessonUrl(seeded))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    seeded.lessons[0].title,
  )
  await expect(sendButton(page, lang).first()).toBeVisible()
  await settle(page)
}

// Presses Check the way a keyboard user does (Safari does not focus a button on a click).
async function send(page: Page, lang: Lang = 'en', item = 0) {
  const button = form(page, item).getByRole('button', {
    name: copy(lang).studentLesson.check,
    exact: true,
  })
  await button.focus()
  await page.keyboard.press('Enter')
}

const pick = (page: Page, number: number, label: string, item = 0) =>
  select(page, number, item).selectOption({ label })

// The student's own answer, as a request of the page's session.
async function putAnswer(
  page: Page,
  seeded: Seeded,
  itemIndex: number,
  answer: unknown,
) {
  const response = await page.request.put(
    `/api/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/items/${seeded.lessons[0].itemIds[itemIndex]}/answer`,
    { headers: await csrfHeaders(page.request), data: { answer } },
  )
  expect(response.status(), 'sending an answer').toBe(200)
}

// The teacher replaces the payload of an item of the lesson through the API (the page stays
// logged in as the student).
async function teacherEdit(
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  seeded: Seeded,
  itemIndex: number,
  segments: unknown[],
) {
  const context = await loginContext(
    playwright,
    baseURL,
    seeded.teacher.email,
    seeded.teacher.password,
  )
  const base = `/api/teacher/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/parts`
  const parts = (await (
    await context.get(base, { headers: { Accept: ACCEPT } })
  ).json()) as { id: string }[] | { items: { id: string }[] }
  const partId = (Array.isArray(parts) ? parts : parts.items)[0].id
  const items = (await (
    await context.get(`${base}/${partId}/items`, {
      headers: { Accept: ACCEPT },
    })
  ).json()) as { id: string; title: string | null; version: number }[]
  const item = items.find(
    (one) => one.id === seeded.lessons[0].itemIds[itemIndex],
  )!
  const edited = await context.patch(`${base}/${partId}/items/${item.id}`, {
    headers: await csrfHeaders(context),
    data: { version: item.version, title: item.title, payload: { segments } },
  })
  expect(edited.status(), 'the teacher edits the item').toBe(200)
  await context.dispose()
}

// What the page sends: the bodies of the answer PUTs, in order.
function sentBodies(page: Page) {
  const bodies: unknown[] = []
  page.on('request', (request) => {
    if (request.method() === 'PUT' && request.url().endsWith('/answer')) {
      bodies.push(request.postDataJSON())
    }
  })
  return bodies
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
    // After `release()`: waits until the held requests are on their way, then removes the hold.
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
      probe.style.setProperty(prop, `var(${name})`)
      document.body.append(probe)
      const value = getComputedStyle(probe).getPropertyValue(prop)
      probe.remove()
      return value
    },
    [property, token],
  )
}

// The computed width of a solid border of the strong width.
function strongBorderWidth(page: Page) {
  return page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.borderStyle = 'solid'
    probe.style.borderWidth = 'var(--border-width-strong)'
    document.body.append(probe)
    const value = getComputedStyle(probe).borderTopWidth
    probe.remove()
    return value
  })
}

// How far the chevron stands from the right edge of its select.
function chevronInset(field: Locator) {
  return field.evaluate((el) => {
    const arrow = el.nextElementSibling as HTMLElement
    return (
      Math.round(
        (el.getBoundingClientRect().right -
          arrow.getBoundingClientRect().right) *
          10,
      ) / 10
    )
  })
}

const REQUIRED = (lang: Lang, number: number) =>
  copy(lang).items.dropdown.unitErrors.REQUIRED.replace(
    '{{number}}',
    String(number),
  )
const INVALID = (lang: Lang, number: number) =>
  copy(lang).items.dropdown.unitErrors.invalid.replace(
    '{{number}}',
    String(number),
  )

// A message block entry: its text, found whole.
const message = (page: Page, text: string, item = 0) =>
  form(page, item).getByText(text, { exact: true })

// --- R5: the send ---------------------------------------------------------------------------

test('[web-item-dropdown/R5-S2] Enter in a select sends nothing and the select works natively; Enter and Space on Send send; the check path is unchanged', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given an item of two gaps with nothing chosen
  const seeded = await seed(page, playwright, baseURL, [cat])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)
  const calls = traceCalls(page)

  // then the item form has one exposed button, "Check", and one submit button
  await expect(form(page).getByRole('button')).toHaveCount(1)
  await expect(form(page).locator('button[type="submit"]')).toHaveCount(1)

  // and "Check" with the gaps empty sends nothing: the first gap is marked and focused
  await sendButton(page).focus()
  await page.keyboard.press('Enter')
  await expect(select(page, 1)).toHaveAttribute('aria-invalid', 'true')
  await expect(select(page, 2)).toHaveAttribute('aria-invalid', 'true')
  await expect(select(page, 1)).toBeFocused()
  await settle(page)
  expect(bodies).toEqual([])
  expect(calls).toEqual([])

  // when a typed letter picks "was" and "dog", every gap is chosen
  await select(page, 1).focus()
  await page.keyboard.type('w')
  await expect(select(page, 1)).toHaveValue('1')
  await select(page, 2).focus()
  await page.keyboard.type('d')
  await expect(select(page, 2)).toHaveValue('0')

  // and Enter is pressed on the focused select
  await page.keyboard.press('Enter')
  await settle(page)

  // then no request is sent and the choices are kept
  expect(bodies).toEqual([])
  expect(calls).toEqual([])
  await expect(select(page, 1)).toHaveValue('1')
  await expect(select(page, 2)).toHaveValue('0')

  // and Tab from the last select goes to "Check" (Alt+Tab in WebKit on macOS)
  await page.keyboard.press(tabKey(browserName))
  await expect(sendButton(page)).toBeFocused()

  // and Space, then Enter, on "Check" each send
  await sendButton(page).focus()
  await page.keyboard.press('Space')
  await expect.poll(() => bodies.length).toBe(1)
  expect(bodies[0]).toEqual({ answer: [1, 0] })
  await expect(select(page, 1)).toHaveAccessibleDescription('Correct')
  // the answer is right, so the button is gone until a choice changes
  await expect(form(page).locator('button[type="submit"]')).toHaveCount(0)
  await select(page, 1).selectOption('2')
  await sendButton(page).focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => bodies.length).toBe(2)
  expect(bodies[1]).toEqual({ answer: [2, 0] })
})

test('[web-item-dropdown/R5-S2] Send sends the option index of each gap, in the stored order', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item of two gaps and a theory item next to it, "are" and "dog" picked
  const theory: SeedItem = {
    type: 'theory',
    title: 'Hello',
    payload: { text: 'Say **hello**.' },
  }
  const seeded = await seed(page, playwright, baseURL, [theory, cat])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)
  const calls = traceCalls(page)
  await pick(page, 1, 'are')
  await pick(page, 2, 'dog')

  // and Enter in a select does not send the form
  await select(page, 2).focus()
  await page.keyboard.press('Enter')
  await settle(page)
  expect(bodies).toEqual([])

  // when the student presses "Check"
  await send(page)

  // then exactly one PUT is sent with the indexes, followed by one read of the answers
  await expect.poll(() => calls.length).toBe(2)
  expect(bodies).toEqual([{ answer: [2, 0] }])
  expect(calls).toEqual(['PUT answer', 'GET answers'])
  await expect(iconOf(select(page, 1))).toHaveCount(1)

  // and the backend stored and returns [2, 0]
  const stored = await page.request.get(
    `/api/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/answers`,
    { headers: { Accept: ACCEPT } },
  )
  const entries = (await stored.json()) as {
    itemId: string
    answer: unknown
  }[]
  expect(
    entries.find((one) => one.itemId === seeded.lessons[0].itemIds[1])?.answer,
  ).toEqual([2, 0])
})

for (const [variant, lang, picked] of [
  ['one gap chosen', 'en', true],
  ['all gaps empty', 'en', false],
  ['one gap chosen, in Russian', 'ru', true],
] as const) {
  test(`[web-item-dropdown/R5-S3] Empty gaps stop the send and every empty gap is marked (${variant})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given an item of three gaps with "Gap 2" chosen or nothing chosen
    const seeded = await seed(page, playwright, baseURL, [colours])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang)
    const calls = traceCalls(page)
    if (picked) await select(page, 2, 0, lang).selectOption({ label: 'cat' })
    const empty = picked ? [1, 3] : [1, 2, 3]

    // when the student presses "Check" from the keyboard
    await sendButton(page, lang).focus()
    await page.keyboard.press('Space')

    // then no request is sent and the empty gaps carry the danger mark
    const strong = await strongBorderWidth(page)
    for (const number of empty) {
      const field = select(page, number, 0, lang)
      await expect(field).toHaveAttribute('aria-invalid', 'true')
      await expect(field).toHaveCSS('border-top-width', strong)
      const colour = await tokenOf(page, 'color', '--color-danger-text')
      await expect(field).toHaveCSS('border-top-color', colour)
      const id = (await field.getAttribute('aria-describedby'))!
      await expect(page.locator(`[id="${id}"]`)).toHaveText(
        REQUIRED(lang, number),
      )
      // a hover does not change the border
      await withoutTransitions(page, field)
      await field.hover()
      await expect(field).toHaveCSS('border-top-color', colour)
    }
    if (picked) {
      const second = select(page, 2, 0, lang)
      await expect(second).not.toHaveAttribute('aria-invalid', /.*/)
      await expect(second).not.toHaveAttribute('aria-describedby', /.*/)
      await expect(second).toHaveValue('1')
    }
    await settle(page)
    expect(calls).toEqual([])

    // and the messages stand in one block with the alert icon, no alert role
    for (const number of empty) {
      const line = message(page, REQUIRED(lang, number))
      await expect(line).toBeVisible()
      await expect(line.locator('svg')).toHaveCount(1)
    }
    const parents = await Promise.all(
      empty.map((number) =>
        message(page, REQUIRED(lang, number)).evaluate((el) =>
          Array.from(el.parentElement!.children).indexOf(el),
        ),
      ),
    )
    expect(parents).toEqual(empty.map((_, index) => index))
    await expect(form(page).getByRole('alert')).toHaveCount(0)

    // and focus is on the first empty gap, with its focus ring
    const first = select(page, empty[0], 0, lang)
    await expect(first).toBeFocused()
    expect(await first.evaluate((el) => el.matches(':focus-visible'))).toBe(
      true,
    )

    // and Check stays enabled with its label, no banner, the live region is not written
    await expect(sendButton(page, lang)).toBeEnabled()
    await expect(
      page.getByText(copy(lang).studentLesson.sendFailed),
    ).toHaveCount(0)
    await expect(
      page.locator('[role="status"]').filter({ hasText: /./ }),
    ).toHaveCount(0)
  })
}

test('[web-item-dropdown/R5-S5] While busy or held the selects are disabled and focus comes back', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item with every gap chosen, the PUT held
  const seeded = await seed(page, playwright, baseURL, [cat])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)
  await pick(page, 1, 'are')
  await pick(page, 2, 'dog')
  const idle = (await sendButton(page).boundingBox())!
  const opacity = await tokenOf(page, 'opacity', '--opacity-disabled')
  // the borders as they stand before a send: a mark stays while the send is in flight
  const borders: string[] = []
  const readBorders = async () => {
    for (const number of [1, 2]) {
      borders[number] = await select(page, number).evaluate(
        (el) => getComputedStyle(el).borderTopColor,
      )
    }
  }
  await readBorders()

  const busy = async () => {
    for (const number of [1, 2]) {
      const field = select(page, number)
      await expect(field).toBeDisabled()
      await expect(field).toHaveCSS('opacity', opacity)
      await expect(field).toHaveCSS('cursor', 'not-allowed')
      expect(
        await field.evaluate(
          (el) => getComputedStyle(el.nextElementSibling!).opacity,
        ),
      ).toBe(opacity)
      await withoutTransitions(page, field)
      await field.hover({ force: true })
      await expect(field).toHaveCSS('border-top-color', borders[number])
    }
    const sending = page.getByRole('button', {
      name: en.studentLesson.checking,
    })
    await expect(sending).toBeDisabled()
    expect(Math.round((await sending.boundingBox())!.width)).toBe(
      Math.round(idle.width),
    )
  }

  // when Check is pressed and a second submit is dispatched in code
  const first = await hold(page, ANSWER_PUT, 'PUT')
  await send(page)
  await busy()
  await form(page).evaluate((node) => (node as HTMLFormElement).requestSubmit())
  first.release()
  await first.stop()

  // then one PUT only was sent, the selects are enabled and focus is on Check
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  expect(bodies).toHaveLength(1)
  await expect(select(page, 1)).toBeEnabled()
  await expect(sendButton(page)).toBeFocused()

  // and the second run: the PUT answered, the re-read held
  await readBorders()
  const second = await hold(page, ANSWERS, 'GET')
  await send(page)
  await busy()
  second.release()
  await second.stop()
  await expect(select(page, 1)).toBeEnabled()
  await expect(sendButton(page)).toBeFocused()
  expect(bodies).toHaveLength(2)

  // and a submit from a select returns focus to that select
  const third = await hold(page, ANSWER_PUT, 'PUT')
  await select(page, 2).focus()
  await form(page).evaluate((node) => (node as HTMLFormElement).requestSubmit())
  await expect(select(page, 2)).toBeDisabled()
  third.release()
  await third.stop()
  await expect(select(page, 2)).toBeEnabled()
  await expect(select(page, 2)).toBeFocused()

  // and a select picked while the item shows its result is enabled and editable
  await pick(page, 2, 'cat')
  await expect(select(page, 2)).toHaveValue('1')
})

test('[web-item-dropdown/R5-S5] The stored answers fail to load, so the selects and Send are held', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [cat])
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
  await expect(select(page, 1)).toBeDisabled()
  await expect(select(page, 2)).toBeDisabled()
  await expect(sendButton(page)).toBeDisabled()
  await sendButton(page).click({ force: true })
  await settle(page)
  expect(calls.filter((call) => call.startsWith('PUT'))).toEqual([])
})

test('[web-item-dropdown/R5-S6] A 400 at a gap is shown at that gap, a 400 at the answer is the changed item', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item of three gaps, every gap picked at its last option
  const pickItem = dropdown('Pick', [
    textSeg('X '),
    gapSeg(['a1', 'a2', 'a3'], 0),
    textSeg(' Y '),
    gapSeg(['b1', 'b2', 'b3'], 0),
    textSeg(' Z '),
    gapSeg(['c1', 'c2', 'c3'], 0),
  ])
  const seeded = await seed(page, playwright, baseURL, [pickItem])
  await openLesson(page, seeded)
  await pick(page, 1, 'a3')
  await pick(page, 2, 'b3')
  await pick(page, 3, 'c3')

  // when the teacher removes the last option of gaps 1 and 3 and the student sends
  await teacherEdit(playwright, baseURL, seeded, 0, [
    textSeg('X '),
    gapSeg(['a1', 'a2'], 0),
    textSeg(' Y '),
    gapSeg(['b1', 'b2', 'b3'], 0),
    textSeg(' Z '),
    gapSeg(['c1', 'c2'], 0),
  ])
  await send(page)

  // then the two gaps are marked with the not-valid message, focus is on Gap 1, picks stay
  await expect(message(page, INVALID('en', 1))).toBeVisible()
  await expect(message(page, INVALID('en', 3))).toBeVisible()
  await expect(select(page, 1)).toHaveAttribute('aria-invalid', 'true')
  await expect(select(page, 3)).toHaveAttribute('aria-invalid', 'true')
  await expect(select(page, 2)).not.toHaveAttribute('aria-invalid', /.*/)
  await expect(select(page, 1)).toBeFocused()
  await expect(select(page, 2)).toHaveValue('2')
  await expect(select(page, 1)).toHaveValue('2')
  await expect(page.getByText(en.studentLesson.sendFailed)).toHaveCount(0)

  // when the teacher adds a gap and the student sends again
  await pick(page, 1, 'a1')
  await pick(page, 3, 'c1')
  await teacherEdit(playwright, baseURL, seeded, 0, [
    textSeg('X '),
    gapSeg(['a1', 'a2'], 0),
    textSeg(' Y '),
    gapSeg(['b1', 'b2', 'b3'], 0),
    textSeg(' Z '),
    gapSeg(['c1', 'c2'], 0),
    textSeg(' W '),
    gapSeg(['d1', 'd2'], 0),
  ])
  await send(page)

  // then the item changed banner shows, no select is marked, the marks and messages are gone
  const banner = page.getByText(en.studentLesson.answerInvalid)
  await expect(banner).toBeVisible()
  await expect(page.locator('select[aria-invalid="true"]')).toHaveCount(0)
  await expect(message(page, INVALID('en', 1))).toHaveCount(0)
  await expect(sendButton(page)).toBeFocused()

  // and "Reload" shows the lesson with the new content
  await page.getByRole('button', { name: en.studentLesson.reload }).click()
  await expect(selects(page)).toHaveCount(4)
  await expect(banner).toHaveCount(0)
})

// --- R6: the result and the stored answer ----------------------------------------------------

test('[web-item-dropdown/R6-S1] A correct result marks each gap, with no rows', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item of two gaps answered "was" and "dog" through the page
  const seeded = await seed(page, playwright, baseURL, [cat])
  await openLesson(page, seeded)
  await pick(page, 1, 'was')
  await pick(page, 2, 'dog')

  // when the result is shown
  await send(page)
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()

  // then there is no list and each select is marked correct, under its own name
  await expect(rowsOf(page)).toHaveCount(0)
  await settle(page)
  await withoutTransitions(page, form(page))
  for (const number of [1, 2]) {
    await expectMarked(page, select(page, number), 'Correct', 'success')
    await expect(select(page, number)).toHaveAccessibleName(
      gapName('en', number),
    )
  }
  await expect(iconOf(select(page, 1)).locator('svg')).toHaveCSS(
    'width',
    await tokenOf(page, 'width', '--icon-size-small'),
  )

  // and no right answer, the result word is the only one visible, no mark is a tab stop
  await expect(form(page).getByText('Right answer')).toHaveCount(0)
  await expect(
    form(page)
      .locator('p > span:not([lang])')
      .filter({ hasText: /^Correct$/ }),
  ).toHaveCount(1)
  await expect(form(page).locator('p [tabindex]')).toHaveCount(0)
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-dropdown/R6-S2] A wrong result marks each gap and gives the right answer under a wrong gap (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given an item of three gaps answered [0, null, 1]
    const seeded = await seed(page, playwright, baseURL, [three])
    await putAnswer(page, seeded, 0, [0, null, 1])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang)
    const t = copy(lang)

    // when the result is shown
    await expect(resultWord(page, t.studentLesson.result.wrong)).toBeVisible()

    // then there is no list, the first gap is right, the others wrong with their answers
    await expect(rowsOf(page, lang)).toHaveCount(0)
    await withoutTransitions(page, form(page))
    const field = (n: number) => select(page, n, 0, lang)
    await expectMarked(
      page,
      field(1),
      t.studentLesson.result.correct,
      'success',
    )
    await expectMarked(page, field(2), rightLine(lang, 'dog'), 'danger')
    await expectMarked(page, field(3), rightLine(lang, 'was'), 'danger')
    // a hover keeps the status border
    for (const [number, tone] of [
      [1, 'success'],
      [2, 'danger'],
    ] as const) {
      await withoutTransitions(page, field(number))
      await field(number).hover()
      await expect(field(number)).toHaveCSS(
        'border-top-color',
        await tokenOf(page, 'color', `--color-${tone}-text`),
      )
    }
    await expect(field(2)).toHaveValue('')
    await expect(field(3)).toHaveValue('1')

    // and the right answers are in the content language, whole, and only for wrong gaps
    const answers = form(page).locator('p [id] > span:last-child > [lang="en"]')
    await expect(answers).toHaveText(['dog', 'was'])
    for (const answer of await answers.all()) {
      await expect(answer).toBeVisible()
      await expect(answer).toHaveCSS('text-overflow', 'clip')
    }
    // an end space before a word, none before the full stop
    await expect(answers.first().locator('..')).toHaveCSS(
      'margin-inline-end',
      await tokenOf(page, 'width', '--space-inline'),
    )
    await expect(answers.last().locator('..')).toHaveCSS(
      'margin-inline-end',
      '0px',
    )
  })
}

test('[web-item-dropdown/R6-S3] A pick takes the mark of its gap, restoring it brings it back, a new send replaces them', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the item of R6-S2 shown with its result
  const seeded = await seed(page, playwright, baseURL, [three])
  await putAnswer(page, seeded, 0, [0, null, 1])
  await openLesson(page, seeded)
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  const bodies = sentBodies(page)
  const status = () => form(page).locator('[role="status"]').allInnerTexts()
  const announced = await status()
  const described = (n: number) => expect(select(page, n))
  const wrong = (answer: string) => rightLine('en', answer)

  // when the student picks "cat", "Choose" again and "cat" without sending
  await pick(page, 2, 'cat')
  await described(2).toHaveAccessibleDescription('')
  await expect(iconOf(select(page, 2))).toHaveCount(0)
  await described(1).toHaveAccessibleDescription('Correct')
  await described(3).toHaveAccessibleDescription(wrong('was'))
  await select(page, 2).selectOption('')
  await described(2).toHaveAccessibleDescription(wrong('dog'))
  await pick(page, 2, 'cat')

  // then the result, the live region and the button do not change
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expect(select(page, 2)).toHaveValue('1')
  await expect(sendButton(page)).toBeEnabled()
  expect(await status()).toEqual(announced)
  expect(bodies).toEqual([])

  // when the student presses "Check" with the PUT held
  const held = await hold(page, ANSWER_PUT, 'PUT')
  await send(page)

  // then the second PUT carries the new choices, the old result waits under aria-busy
  await expect.poll(() => bodies.length).toBe(1)
  expect(bodies).toEqual([{ answer: [0, 1, 1] }])
  await expect(form(page).locator('div[aria-busy="true"]')).toHaveCount(1)
  await described(1).toHaveAccessibleDescription('Correct')
  await described(3).toHaveAccessibleDescription(wrong('was'))

  // and the re-read replaces the marks
  held.release()
  await held.stop()
  await expect(form(page).locator('div[aria-busy="true"]')).toHaveCount(0)
  await described(2).toHaveAccessibleDescription(wrong('dog'))
})

test('[web-item-dropdown/R6-S5] A reload shows the stored choices and the result', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a first item answered [2, null] and a second item with no entry
  const seeded = await seed(page, playwright, baseURL, [cat, colours])
  await putAnswer(page, seeded, 0, [2, null])

  // when the page is shown after a load and after a reload
  await openLesson(page, seeded)
  await page.reload()
  await expect(sendButton(page).first()).toBeVisible()

  // then the first item shows its stored choices and its result, marked in place
  await expect(select(page, 1, 0)).toHaveValue('2')
  await expect(select(page, 1, 0)).toContainText('are')
  await expect(select(page, 2, 0)).toHaveValue('')
  await expect(select(page, 2, 0)).toContainText('Choose')
  await expect(resultWord(page, en.studentLesson.result.wrong, 0)).toBeVisible()
  await expect(rowsOf(page, 'en', 0)).toHaveCount(0)
  await expect(select(page, 1, 0)).toHaveAccessibleDescription(
    rightLine('en', 'was'),
  )
  await expect(select(page, 2, 0)).toHaveAccessibleDescription(
    rightLine('en', 'dog'),
  )

  // and the second item shows "Choose" everywhere, no result and no "unsaved" marker
  for (const number of [1, 2, 3]) {
    await expect(select(page, number, 1)).toHaveValue('')
    await expect(select(page, number, 1)).toContainText('Choose')
    await expect(select(page, number, 1)).toHaveAccessibleDescription('')
  }
  await expect(rowsOf(page, 'en', 1)).toHaveCount(0)
  await expect(resultWord(page, en.studentLesson.result.wrong, 1)).toHaveCount(
    0,
  )
  await expect(
    resultWord(page, en.studentLesson.result.correct, 1),
  ).toHaveCount(0)
  await expect(page.getByText(/unsaved/i)).toHaveCount(0)
})

test('[web-item-dropdown/R6-S6] A changed item shows the note and the choices that no longer exist as unchosen', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item answered [2, 1] and the teacher removing the third option of the first gap
  const seeded = await seed(page, playwright, baseURL, [cat])
  await putAnswer(page, seeded, 0, [2, 1])
  await teacherEdit(playwright, baseURL, seeded, 0, [
    textSeg('The cat '),
    gapSeg(['is', 'was'], 1),
    textSeg(' here and the '),
    gapSeg(['dog', 'cat'], 0),
    textSeg('.'),
  ])

  // when the page is shown
  await openLesson(page, seeded)

  // then the note with the info icon stands above the result block
  const note = form(page)
    .getByRole('status')
    .filter({ hasText: en.studentLesson.itemChanged })
  await expect(note).toBeVisible()
  await expect(note.locator('svg')).toHaveCount(1)
  expect(
    await form(page).evaluate((node) => {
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

  // and "Gap 1" shows "Choose" while "Gap 2" shows its option
  await expect(select(page, 1)).toHaveValue('')
  await expect(select(page, 1)).toContainText('Choose')
  await expect(select(page, 2)).toHaveValue('1')
  await expect(select(page, 2)).toContainText('cat')
  // and the item result line is shown with no rows, although the units line up
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expect(rowsOf(page)).toHaveCount(0)
  await expectNoMarks(page)

  // when the item now has three gaps
  await teacherEdit(playwright, baseURL, seeded, 0, [
    ...catSegments.slice(0, 4),
    textSeg(' and '),
    gapSeg(['x', 'y'], 0),
  ])
  await page.reload()
  await expect(sendButton(page)).toBeVisible()

  // then "Gap 3" is "Choose" and no rows are drawn, the note and the result word stay
  await expect(select(page, 3)).toHaveValue('')
  await expect(rowsOf(page)).toHaveCount(0)
  await expectNoMarks(page)
  await expect(note).toBeVisible()
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()

  // when the item has one gap
  await teacherEdit(playwright, baseURL, seeded, 0, [
    textSeg('Only '),
    gapSeg(['is', 'was'], 1),
  ])
  await page.reload()
  await expect(sendButton(page)).toBeVisible()

  // then the one gap is fitted and no rows are drawn
  await expect(selects(page)).toHaveCount(1)
  await expect(select(page, 1)).toHaveValue('')
  await expect(rowsOf(page)).toHaveCount(0)
  await expectNoMarks(page)
  await expect(note).toBeVisible()
})

// --- R5-S8, R6-S7: the phone ----------------------------------------------------------------

const LONG = 'q'.repeat(100)

// 25 gaps after a text of 500 letters with no space; one option is 100 letters long.
function manyGaps() {
  const segments: unknown[] = [textSeg('W'.repeat(500))]
  for (let index = 1; index <= 25; index++) {
    segments.push(
      gapSeg(index === 3 ? [`a${index}`, LONG] : [`a${index}`, `b${index}`], 0),
    )
    segments.push(textSeg(` word${index} `))
  }
  return dropdown('Many gaps', segments)
}

for (const width of [360, 320]) {
  for (const lang of ['en', 'ru'] as const) {
    test(`[web-item-dropdown/R5-S8] The messages and Send fit a phone at ${width} px in ${lang}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      // given 25 empty gaps, a 100-letter option and a 500-letter word
      const seeded = await seed(page, playwright, baseURL, [manyGaps()], width)
      if (lang === 'ru') await chooseLanguage(page, 'ru')
      await openLesson(page, seeded, lang)
      const t = copy(lang)

      // when the student presses "Check"
      await sendButton(page, lang).focus()
      await page.keyboard.press('Space')

      // then the 25 messages wrap inside the block and none is clipped
      const sample = REQUIRED(lang, 1).replace('1', '\\d+')
      const lines = form(page).locator('p', {
        hasText: new RegExp(`^${sample}$`),
      })
      await expect(lines).toHaveCount(25)
      const fit = await lines.evaluateAll((nodes) =>
        nodes.map((node) => {
          const box = node.getBoundingClientRect()
          return {
            right: box.right,
            clipped: node.scrollWidth > node.clientWidth,
            wrap: getComputedStyle(node).overflowWrap,
          }
        }),
      )
      for (const line of fit) {
        expect(line.right).toBeLessThanOrEqual(width)
        expect(line.clipped).toBe(false)
      }
      await expect(form(page).locator('div:has(> p svg)').first()).toHaveCSS(
        'overflow-wrap',
        'anywhere',
      )
      // no select is wider than the line, and the page has no side scroll
      for (const box of await selects(page).evaluateAll((nodes) =>
        nodes.map((node) => node.getBoundingClientRect()),
      )) {
        expect(box.right).toBeLessThanOrEqual(width)
        expect(box.left).toBeGreaterThanOrEqual(0)
      }
      await expectNoSideScroll(page, `${width} ${lang}`)

      // and focus is on the first select, clear of the tab bar, Check is full width
      const first = select(page, 1, 0, lang)
      await expect(first).toBeFocused()
      await expect.poll(() => notHidden(first)).toBe(true)
      const bar = (await page
        .getByRole('navigation', { name: t.rail.label })
        .boundingBox())!
      const firstBox = (await first.boundingBox())!
      expect(firstBox.y + firstBox.height / 2).toBeLessThanOrEqual(bar.y)
      const button = sendButton(page, lang)
      await button.focus()
      await expect.poll(() => notHidden(button)).toBe(true)
      const sendBox = (await button.boundingBox())!
      expect(sendBox.width).toBeCloseTo(
        (await form(page).boundingBox())!.width,
        0,
      )
      expect(sendBox.y + sendBox.height).toBeLessThanOrEqual(bar.y + 1)

      // and the chevron of a marked select stays at the inset of an unmarked one
      const marked = await chevronInset(select(page, 2, 0, lang))
      await select(page, 2, 0, lang).selectOption({ index: 1 })
      await expect(select(page, 2, 0, lang)).not.toHaveAttribute(
        'aria-invalid',
        /.*/,
      )
      expect(await chevronInset(select(page, 2, 0, lang))).toBe(marked)
    })

    test(`[web-item-dropdown/R6-S7] The rows fit a phone screen at ${width} px in ${lang}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      // given 25 wrong gaps, one sent option and every accepted answer 100 letters long
      const other = 'r'.repeat(100)
      const segments: unknown[] = [textSeg('W'.repeat(500))]
      for (let index = 1; index <= 25; index++) {
        segments.push(
          gapSeg(index === 1 ? [LONG, other] : [LONG, `b${index}`], 0),
        )
        segments.push(textSeg(` word${index} `))
      }
      const seeded = await seed(
        page,
        playwright,
        baseURL,
        [dropdown('Many gaps', segments)],
        width,
      )
      await putAnswer(page, seeded, 0, Array(25).fill(1))
      if (lang === 'ru') await chooseLanguage(page, 'ru')

      // when the result is shown
      await openLesson(page, seeded, lang)
      const t = copy(lang)
      await expect(resultWord(page, t.studentLesson.result.wrong)).toBeVisible()

      // then every select is marked wrong with its icon inside the column
      await expect(rowsOf(page, lang)).toHaveCount(0)
      await expect(selects(page)).toHaveCount(25)
      const icons = form(page).locator('p > span > [aria-hidden="true"]')
      await expect(icons).toHaveCount(25)
      for (const box of await icons.evaluateAll((nodes) =>
        nodes.map((node) => node.getBoundingClientRect()),
      )) {
        expect(box.right).toBeLessThanOrEqual(width)
      }
      // and the right answer lines wrap and are not clipped
      const answers = form(page).locator(
        'p [id] > span:last-child > [lang="en"]',
      )
      await expect(answers).toHaveCount(25)
      for (const box of (await visibleTextRects(answers)).flat()) {
        expect(box.right).toBeLessThanOrEqual(width)
      }
      await expect(selects(page).first()).toHaveAccessibleDescription(
        rightLine(lang, LONG),
      )
      await expect(form(page).locator('p [tabindex]')).toHaveCount(0)
      const word = resultWord(page, t.studentLesson.result.wrong)
      const wordBox = (await word.boundingBox())!
      const lineHeight = parseFloat(
        await word.evaluate((el) => getComputedStyle(el).lineHeight),
      )
      expect(wordBox.height).toBeLessThanOrEqual(lineHeight * 1.5)
      await expectNoSideScroll(page, `${width} ${lang}`)

      // and the selects keep the spacing: none is wider than the line
      for (const box of await selects(page).evaluateAll((nodes) =>
        nodes.map((node) => node.getBoundingClientRect()),
      )) {
        expect(box.right).toBeLessThanOrEqual(width)
      }

      // and the rows of the teacher's results page wrap at 360, with no side scroll
      if (width !== 360) return
      await page.context().clearCookies()
      await page.evaluate(() => localStorage.clear())
      await loginInUi(page, seeded.teacher, /\/teacher$/)
      if (lang === 'ru') await chooseLanguage(page, 'ru')
      await page.goto(
        `/teacher/courses/${seeded.courseId}/students/${seeded.studentId}/lessons/${seeded.lessons[0].id}`,
      )
      const rows = page
        .getByRole('list', { name: t.items.dropdown.result.perGap })
        .getByRole('listitem')
      await expect(rows).toHaveCount(25)
      const fit = await rows.evaluateAll((nodes) =>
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
      await expect(rows.nth(1)).toContainText(
        t.items.dropdown.result.rightAnswer.replace('{{answer}}', LONG),
      )
      // the first row: its label in weight 600 and the 100-letter option that was sent
      await expect(rows.first()).toContainText(other)
      await expect(
        rows.first().getByText(gapName(lang, 1), { exact: true }),
      ).toHaveCSS('font-weight', '600')
      await expectNoSideScroll(page, `teacher ${width} ${lang}`)
    })
  }
}
