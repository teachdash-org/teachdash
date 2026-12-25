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
  fillChecked,
  loginContext,
  loginInUi,
} from './accounts'
import { settle } from './layout'
import {
  expectNoSideScroll,
  lessonUrl,
  notHidden,
  seedStudent,
  traceCalls,
  type SeedItem,
  type Seeded,
} from './studentSetup'
import { expectWhole, textRoom, tokenPx } from './inline'

// The Number answer item on the student lesson page (web-item-numeric R5 and R6) against the
// real backend: a teacher builds the course through the API and the page is logged in as the
// assigned student. A run is 1280 CSS px wide on desktop-chromium and 360 on the phones, and a
// test that is for a width says so in its title. The backend answers every request, a held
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
// mirrors withoutTransitions in itemDropdownAnswer.spec.ts (issue #836 merges the copies).
const withoutTransitions = async (page: Page, item: Locator) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(item).toHaveCSS('transition-duration', '0s')
}

// The items ----------------------------------------------------------------------------------

type Question = {
  text: string
  answer: string
  tolerance: string
  unit?: string
}
const numeric = (title: string, questions: Question[]): SeedItem => ({
  type: 'numeric',
  title,
  payload: { questions },
})

// Question 1 of "km/h" with the right answer 60 and the tolerance 0.5, question 2 -0.5 with
// 0.1, question 3 the number 4, in the language of the run.
const speedQuestions = (lang: Lang): Question[] =>
  lang === 'ru'
    ? [
        {
          text: 'Поезд проходит 120 км за 2 часа. Какая у него скорость?',
          answer: '60',
          tolerance: '0.5',
          unit: 'км/ч',
        },
        {
          text: 'Температура замерзания раствора?',
          answer: '-0.5',
          tolerance: '0.1',
        },
        { text: 'Сколько колёс у автомобиля?', answer: '4', tolerance: '0' },
      ]
    : [
        {
          text: 'A train covers 120 km in 2 hours. How fast is it?',
          answer: '60',
          tolerance: '0.5',
          unit: 'km/h',
        },
        {
          text: 'Freezing point of the solution?',
          answer: '-0.5',
          tolerance: '0.1',
        },
        {
          text: 'How many wheels does a car have?',
          answer: '4',
          tolerance: '0',
        },
      ]
const speed = (lang: Lang = 'en') => numeric('Speed', speedQuestions(lang))
const UNIT: Record<Lang, string> = { en: 'km/h', ru: 'км/ч' }
const NBSP = '\u00a0'

async function seed(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  items: SeedItem[],
  options: { width?: number; targetLanguage?: string | null } = {},
) {
  await page.setViewportSize({
    width: options.width ?? runWidth(),
    height: 800,
  })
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
    {
      targetLanguage:
        options.targetLanguage === undefined ? 'en' : options.targetLanguage,
    },
  )
}

// The page -----------------------------------------------------------------------------------

const form = (page: Page, index = 0) => page.locator('form').nth(index)
const inputs = (page: Page) => form(page).getByRole('textbox')
const field = (page: Page, number: number) => inputs(page).nth(number - 1)
const sendButton = (page: Page, lang: Lang = 'en') =>
  form(page).getByRole('button', {
    name: copy(lang).studentLesson.check,
    exact: true,
  })
// The result line of the item ("Not correct"), not the hidden words of the rows.
const resultWord = (page: Page, text: string) =>
  form(page)
    .locator('p > span')
    .filter({ hasText: new RegExp(`^${text}$`) })
const rowsOf = (page: Page, lang: Lang = 'en') =>
  form(page).getByRole('list', {
    name: copy(lang).items.numeric.result.perQuestion,
  })
const ENTER_NUMBER = (lang: Lang) => copy(lang).items.numeric.unitErrors.number
// The message under a marked field, found by the field's `aria-describedby`.
const messageOf = async (page: Page, input: Locator) => {
  const id = await input.getAttribute('aria-describedby')
  expect(id, 'a marked field names its message').toBeTruthy()
  return page.locator(`[id="${id}"]`)
}

// `right`: the stored answer is right, so there is no "Check".
async function openLesson(
  page: Page,
  seeded: Seeded,
  lang: Lang = 'en',
  right = false,
) {
  await page.goto(lessonUrl(seeded))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    seeded.lessons[0].title,
  )
  if (right) {
    await expect(page.locator('form button[type="submit"]')).toHaveCount(0)
    await expect(field(page, 1)).toHaveAttribute('aria-describedby', /.+/)
  } else {
    await expect(sendButton(page, lang)).toBeVisible()
  }
  await settle(page)
}

// Presses Check the way a keyboard user does (Safari does not focus a button on a click).
async function send(page: Page, lang: Lang = 'en') {
  const button = sendButton(page, lang)
  await button.focus()
  await page.keyboard.press('Enter')
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// The texts of a row, separated by any white space (the unit follows its number after U+00A0).
const rowText = (...parts: string[]) =>
  new RegExp(
    `^${parts.map((part) => escape(part).replaceAll(' ', '\\s')).join('\\s*')}$`,
  )
const sentence = (template: string, answer: string) =>
  template.replace('{{answer}}', answer)

// The student's own answer, as a request of the page's session.
async function putAnswer(
  page: Page,
  seeded: Seeded,
  answer: unknown,
  itemIndex = 0,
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
  questions: Question[],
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
  const item = items.find((one) => one.id === seeded.lessons[0].itemIds[0])!
  const edited = await context.patch(`${base}/${partId}/items/${item.id}`, {
    headers: await csrfHeaders(context),
    data: {
      version: item.version,
      title: item.title,
      payload: { questions },
    },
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

const pxOf = async (page: Page, token: string) =>
  parseFloat(await tokenOf(page, 'width', token))

// A field is marked: the attribute, the strong danger border and a message under it.
async function expectMarked(page: Page, input: Locator, text: string) {
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(input).toHaveCSS(
    'border-top-width',
    await strongBorderWidth(page),
  )
  await expect(input).toHaveCSS(
    'border-top-color',
    await tokenOf(page, 'color', '--color-danger-text'),
  )
  const message = await messageOf(page, input)
  await expect(message).toHaveText(text)
  await expect(message.locator('svg')).toHaveCount(1)
}
async function expectUnmarked(input: Locator) {
  await expect(input).not.toHaveAttribute('aria-invalid', /.*/)
  await expect(input).not.toHaveAttribute('aria-describedby', /.*/)
}

// The mark icons of the form; the result line has its own icon.
const markIcons = (page: Page) =>
  form(page).locator('[aria-hidden="true"] > svg')
const rightLine = (lang: Lang, answer: string) =>
  `${copy(lang).studentLesson.result.wrong} ${sentence(copy(lang).items.numeric.result.rightAnswer, answer)}`

// A field carries the mark of its checked text: the look and the description. A wrong one
// names its right answer when `right` is given.
async function expectResult(
  page: Page,
  input: Locator,
  mark: 'correct' | 'wrong',
  lang: Lang = 'en',
  right?: string,
) {
  const tone = mark === 'correct' ? 'success' : 'danger'
  await withoutTransitions(page, input)
  await expect(input).not.toHaveAttribute('aria-invalid', /.*/)
  await expect(input).toHaveCSS(
    'border-top-color',
    await tokenOf(page, 'color', `--color-${tone}-text`),
  )
  await expect(input).toHaveCSS(
    'background-color',
    await tokenOf(page, 'color', `--color-${tone}-background`),
  )
  await expect(input).toHaveAccessibleDescription(
    right === undefined
      ? copy(lang).studentLesson.result[mark]
      : rightLine(lang, right),
  )
}

async function openTeacherResults(page: Page, seeded: Seeded, lang: Lang) {
  await page.context().clearCookies()
  await page.evaluate(() => localStorage.clear())
  await loginInUi(page, seeded.teacher, /\/teacher$/)
  if (lang === 'ru') await chooseLanguage(page, 'ru')
  await page.goto(
    `/teacher/courses/${seeded.courseId}/students/${seeded.studentId}/lessons/${seeded.lessons[0].id}`,
  )
  const rows = page
    .getByRole('list', { name: copy(lang).items.numeric.result.perQuestion })
    .getByRole('listitem')
  await expect(rows.first()).toBeVisible()
  return rows
}

// --- R5: the send ---------------------------------------------------------------------------

test('[web-item-numeric/R5-S5] Send sends the typed texts in the stored order, as typed, and the item shows the result', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item of three questions and a log of the requests
  const seeded = await seed(page, playwright, baseURL, [speed()])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)
  const calls = traceCalls(page)
  await fillChecked(field(page, 1), '58')
  await fillChecked(field(page, 2), ' -0,5 ')
  await fillChecked(field(page, 3), '4')

  // when the student presses "Check"
  await send(page)

  // then one PUT is sent with the texts exactly as typed, followed by one read of the answers
  await expect.poll(() => calls.length).toBe(2)
  expect(bodies).toEqual([{ answer: ['58', ' -0,5 ', '4'] }])
  expect(calls).toEqual(['PUT answer', 'GET answers'])
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expect(markIcons(page)).toHaveCount(3)
  await expect(rowsOf(page)).toHaveCount(0)

  // and the fields keep what was typed, and the backend stored the texts as sent
  await expect(field(page, 2)).toHaveValue(' -0,5 ')
  const stored = await page.request.get(
    `/api/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/answers`,
    { headers: { Accept: ACCEPT } },
  )
  const entries = (await stored.json()) as { itemId: string; answer: unknown }[]
  expect(
    entries.find((one) => one.itemId === seeded.lessons[0].itemIds[0])?.answer,
  ).toEqual(['58', ' -0,5 ', '4'])
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-numeric/R5-S6] A field that is not a number stops the send, is marked, and takes focus (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given 58 in question 1, nothing in question 2 and "abc" in question 3
    const seeded = await seed(page, playwright, baseURL, [speed(lang)])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang)
    const calls = traceCalls(page)
    await fillChecked(field(page, 1), '58')
    await fillChecked(field(page, 3), 'abc')

    // when the student presses "Check" with the keyboard
    await sendButton(page, lang).focus()
    await page.keyboard.press('Space')

    // then no request is sent and questions 2 and 3 are marked at once, question 1 is not
    await expectMarked(page, field(page, 2), ENTER_NUMBER(lang))
    await expectMarked(page, field(page, 3), ENTER_NUMBER(lang))
    await expectUnmarked(field(page, 1))
    await settle(page)
    expect(calls).toEqual([])

    // and the text does not move: the border and the padding of a marked field add up as an
    // idle field's do
    const sum = (input: Locator) =>
      input.evaluate((el) => {
        const style = getComputedStyle(el)
        return parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft)
      })
    expect(await sum(field(page, 2))).toBeCloseTo(await sum(field(page, 1)), 1)

    // and the message stands under the row, the alert icon, no alert role
    const message = await messageOf(page, field(page, 2))
    const row = await field(page, 2).evaluate((el) => {
      const r = el
        .closest('label + div')!
        .firstElementChild!.getBoundingClientRect()
      return { bottom: r.bottom }
    })
    const box = (await message.boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(row.bottom)
    await expect(form(page).getByRole('alert')).toHaveCount(0)

    // and focus is on the field of question 2, the typed texts stay, no banner is shown
    await expect(field(page, 2)).toBeFocused()
    await expect(field(page, 1)).toHaveValue('58')
    await expect(field(page, 3)).toHaveValue('abc')
    await expect(
      page.getByText(copy(lang).studentLesson.sendFailed),
    ).toHaveCount(0)

    // when a number is typed into question 3 and "Check" is pressed again with question 2 empty
    await fillChecked(field(page, 3), '5')
    await expectUnmarked(field(page, 3))
    await send(page, lang)

    // then it is stopped again with only question 2 marked and focused
    await expectMarked(page, field(page, 2), ENTER_NUMBER(lang))
    await expectUnmarked(field(page, 3))
    await expect(field(page, 2)).toBeFocused()
    await settle(page)
    expect(calls).toEqual([])
  })
}

test('[web-item-numeric/R5-S7] While busy every field is disabled, Send reads "Sending…", the old block is not dimmed, and focus comes back', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item with a stored result and numbers in every field, the PUT held
  const seeded = await seed(page, playwright, baseURL, [speed()])
  await putAnswer(page, seeded, ['58', '-0,5', '5'])
  await openLesson(page, seeded)
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  const bodies = sentBodies(page)
  await fillChecked(field(page, 1), '60')
  await fillChecked(field(page, 2), '-0,5')
  // outside the tolerance, so the result is wrong and "Check" stays
  await fillChecked(field(page, 3), '40')
  const idle = (await sendButton(page).boundingBox())!
  const opacity = await tokenOf(page, 'opacity', '--opacity-disabled')
  const bordersOf = () =>
    inputs(page).evaluateAll((nodes) =>
      nodes.map((node) => getComputedStyle(node).borderTopColor),
    )
  await withoutTransitions(page, field(page, 1))
  let borders = await bordersOf()
  const unit = form(page).locator('[id*="-unit-"]').first()
  const unitColor = await unit.evaluate((el) => getComputedStyle(el).color)

  const busy = async () => {
    for (const number of [1, 2, 3]) {
      const input = field(page, number)
      await expect(input).toBeDisabled()
      await expect(input).toHaveCSS('opacity', opacity)
      await expect(input).toHaveCSS('cursor', 'not-allowed')
      await withoutTransitions(page, input)
      await input.hover({ force: true })
      await expect(input).toHaveCSS('border-top-color', borders[number - 1])
    }
    // the unit text keeps its full colour
    await expect(unit).toHaveCSS('opacity', '1')
    await expect(unit).toHaveCSS('color', unitColor)
    // Check reads "Checking…" at its kept width
    const sending = page.getByRole('button', {
      name: en.studentLesson.checking,
    })
    await expect(sending).toBeDisabled()
    expect(Math.round((await sending.boundingBox())!.width)).toBe(
      Math.round(idle.width),
    )
    // the old block waits under aria-busy and is not dimmed
    const block = form(page).locator('div[aria-busy="true"]')
    await expect(block).toHaveCount(1)
    await expect(block).toHaveCSS('opacity', '1')
  }

  // when Check is pressed and a second submit is dispatched in code
  const first = await hold(page, ANSWER_PUT, 'PUT')
  await send(page)
  await busy()
  await form(page).evaluate((node) => (node as HTMLFormElement).requestSubmit())
  first.release()
  await first.stop()

  // then one PUT only was sent, the fields are enabled, focus is on Check, the texts stay
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  expect(bodies).toEqual([{ answer: ['60', '-0,5', '40'] }])
  await expect(field(page, 1)).toBeEnabled()
  await expect(sendButton(page)).toBeFocused()
  await expect(field(page, 1)).toHaveValue('60')

  // when a submit comes from a field with the focus in it
  const second = await hold(page, ANSWER_PUT, 'PUT')
  borders = await bordersOf()
  await field(page, 2).focus()
  await form(page).evaluate((node) => (node as HTMLFormElement).requestSubmit())
  await expect(field(page, 2)).toBeDisabled()
  second.release()
  await second.stop()

  // then focus returns to that field
  await expect(field(page, 2)).toBeEnabled()
  await expect(field(page, 2)).toBeFocused()
})

test('[web-item-numeric/R5-S7] The stored answers fail to load, so the fields and Send are held with no busy label', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [speed()])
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
  for (const number of [1, 2, 3])
    await expect(field(page, number)).toBeDisabled()
  await expect(sendButton(page)).toBeDisabled()
  await expect(
    page.getByRole('button', { name: en.studentLesson.checking }),
  ).toHaveCount(0)
  await sendButton(page).click({ force: true })
  await settle(page)
  expect(calls.filter((call) => call.startsWith('PUT'))).toEqual([])
})

// The backend strips U+00A0 and the like, and JS `trim()` strips U+FEFF but Java's strip does
// not: a number wrapped in U+FEFF passes the client check and gets a 400 INVALID_FORMAT at its
// field (design.md R-b). Playwright `fill` keeps the typed U+FEFF (the field is read back by
// `fillChecked` and the request body is asserted below).
for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-numeric/R5-S8] A 400 at a question's field marks that field, shows its message and takes focus (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given numbers in questions 1 and 2 and a number wrapped in U+FEFF in question 3
    const seeded = await seed(page, playwright, baseURL, [speed(lang)])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang)
    const bodies = sentBodies(page)
    const wrapped = '\uFEFF4\uFEFF'
    await fillChecked(field(page, 1), '60')
    await fillChecked(field(page, 2), '-0,5')
    await fillChecked(field(page, 3), wrapped)

    // when the student presses "Check" and the 400 arrives
    await send(page, lang)

    // then the request carried the U+FEFF text and only question 3 is marked with its message
    await expectMarked(page, field(page, 3), ENTER_NUMBER(lang))
    expect(bodies).toEqual([{ answer: ['60', '-0,5', wrapped] }])
    await expectUnmarked(field(page, 1))
    await expectUnmarked(field(page, 2))

    // and focus is on that field, the texts stay and no banner is shown
    await expect(field(page, 3)).toBeFocused()
    await expect(field(page, 3)).toHaveValue(wrapped)
    await expect(field(page, 1)).toHaveValue('60')
    await expect(
      page.getByText(copy(lang).studentLesson.sendFailed),
    ).toHaveCount(0)
    await expect(form(page).getByRole('alert')).toHaveCount(0)
    await expect(
      page.getByText(copy(lang).studentLesson.answerInvalid),
    ).toHaveCount(0)
  })
}

test('[web-item-numeric/R5-S10] A 400 at the answer is the changed-item banner with "Reload", no field is marked, and the texts stay', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item of three questions with a number in every field
  const seeded = await seed(page, playwright, baseURL, [speed()])
  await openLesson(page, seeded)
  await fillChecked(field(page, 1), '60')
  await fillChecked(field(page, 2), '-0,5')
  await fillChecked(field(page, 3), '4')

  // when the teacher adds a question and the student sends
  await teacherEdit(playwright, baseURL, seeded, [
    ...speedQuestions('en'),
    { text: 'And a fourth?', answer: '1', tolerance: '0' },
  ])
  await send(page)

  // then the banner shows with "Reload", no field is marked and no message is shown
  const banner = page.getByText(en.studentLesson.answerInvalid)
  await expect(banner).toBeVisible()
  await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(0)
  await expect(form(page).getByText(ENTER_NUMBER('en'))).toHaveCount(0)
  await expect(sendButton(page)).toBeFocused()

  // and the typed texts stay
  await expect(field(page, 1)).toHaveValue('60')
  await expect(field(page, 2)).toHaveValue('-0,5')
  await expect(field(page, 3)).toHaveValue('4')

  // and "Reload" shows the lesson with the new question
  await page.getByRole('button', { name: en.studentLesson.reload }).click()
  await expect(inputs(page)).toHaveCount(4)
  await expect(banner).toHaveCount(0)
})

test('[web-item-numeric/R5-S11] Enter in a field sends natively; with a blank field the check stops it', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given numbers in the first two fields only
  const seeded = await seed(page, playwright, baseURL, [speed()])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)
  await fillChecked(field(page, 1), '60')
  await fillChecked(field(page, 2), '-0,5')

  // Escape does nothing of the page's: the text stays, nothing is sent, no banner, focus stays
  await field(page, 1).focus()
  await page.keyboard.press('Escape')
  await expect(field(page, 1)).toHaveValue('60')
  await expect(field(page, 1)).toBeFocused()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await settle(page)
  expect(bodies).toEqual([])

  // when Enter is pressed in a field with question 3 blank
  await field(page, 1).focus()
  await page.keyboard.press('Enter')

  // then the check stops it: nothing is sent, question 3 is marked and focused
  await expectMarked(page, field(page, 3), ENTER_NUMBER('en'))
  await expect(field(page, 3)).toBeFocused()
  await settle(page)
  expect(bodies).toEqual([])

  // when question 3 has a number and Enter is pressed in a field
  await fillChecked(field(page, 3), '4')
  await field(page, 2).focus()
  await page.keyboard.press('Enter')

  // then the form is sent with the texts as they stand and the result line appears
  await expect.poll(() => bodies.length).toBe(1)
  expect(bodies).toEqual([{ answer: ['60', '-0,5', '4'] }])
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()
})

// --- R6: the result and the stored answer ---------------------------------------------------

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-numeric/R6-S1] A correct result marks each field, with no rows (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given an answer of ["59,5", "-0,5", "4"], all within the tolerance
    const seeded = await seed(page, playwright, baseURL, [speed(lang)], {
      targetLanguage: lang,
    })
    await putAnswer(page, seeded, ['59,5', '-0,5', '4'])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang, true)
    const t = copy(lang)

    // when the result is read back
    await expect(resultWord(page, t.studentLesson.result.correct)).toBeVisible()

    // then each field is marked correct with an icon, and there is no list or right answer
    await expect(rowsOf(page, lang)).toHaveCount(0)
    for (const number of [1, 2, 3])
      await expectResult(page, field(page, number), 'correct', lang)
    await expect(markIcons(page)).toHaveCount(3)
    await expect(
      form(page).getByText(sentence(t.items.numeric.result.rightAnswer, '')),
    ).toHaveCount(0)

    // and the icon follows the unit on the field's line
    const unit = form(page).locator('[id*="-unit-"]')
    const icon = (await markIcons(page).first().boundingBox())!
    const unitBox = (await unit.boundingBox())!
    const inputBox = (await field(page, 1).boundingBox())!
    expect(icon.x).toBeGreaterThan(unitBox.x)
    expect(icon.x + icon.width).toBeLessThanOrEqual(
      unitBox.x + unitBox.width + 1,
    )
    expect(icon.y).toBeGreaterThanOrEqual(inputBox.y)
    expect(icon.y + icon.height).toBeLessThanOrEqual(
      inputBox.y + inputBox.height,
    )

    // and the teacher's results page has a correct row for each, with the number and the unit
    const rows = await openTeacherResults(page, seeded, lang)
    await expect(rows).toHaveCount(3)
    const ok = t.studentLesson.result.correct
    const texts = speedQuestions(lang).map((one) => one.text)
    const yours = t.items.numeric.result.yourAnswer
    await expect(rows.nth(0)).toHaveText(
      rowText(ok, texts[0], sentence(yours, `59,5 ${UNIT[lang]}`)),
    )
    await expect(rows.nth(1)).toHaveText(
      rowText(ok, texts[1], sentence(yours, '-0,5')),
    )
    await expect(rows.nth(2)).toHaveText(
      rowText(ok, texts[2], sentence(yours, '4')),
    )
    for (const [at, text] of texts.entries()) {
      await expect(rows.nth(at).getByText(text, { exact: true })).toHaveCSS(
        'font-weight',
        '600',
      )
      await expect(rows.nth(at).locator('svg')).toHaveCount(1)
    }
    // the number and the unit are one span with the content language (the question text is
    // a span with the language too, so a row has two)
    const spans = rows.nth(0).locator(`span[lang="${lang}"]`)
    await expect(spans).toHaveCount(2)
    expect(await spans.last().evaluate((el) => el.textContent)).toBe(
      `59,5${NBSP}${UNIT[lang]}`,
    )
  })

  test(`[web-item-numeric/R6-S2] A wrong result marks each field and gives the right number with its unit under a wrong one (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given an answer of ["58", "-0,5", "5"]
    const seeded = await seed(page, playwright, baseURL, [speed(lang)], {
      targetLanguage: lang,
    })
    await putAnswer(page, seeded, ['58', '-0,5', '5'])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang)
    const t = copy(lang)

    // when the result is read back
    await expect(resultWord(page, t.studentLesson.result.wrong)).toBeVisible()

    // then fields 1 and 3 are wrong with their right answers, field 2 correct, with no list
    await expect(rowsOf(page, lang)).toHaveCount(0)
    await expectResult(
      page,
      field(page, 1),
      'wrong',
      lang,
      `60 ± 0.5 ${UNIT[lang]}`,
    )
    await expectResult(page, field(page, 2), 'correct', lang)
    await expectResult(page, field(page, 3), 'wrong', lang, '4')
    await expect(markIcons(page)).toHaveCount(3)

    // and the right answer is the backend's text with a dot, the unit after U+00A0, in the
    // content language, on a muted line of its own under the field
    const answers = form(page).locator(`[id] > span:last-child > [lang]`)
    await expect(answers).toHaveCount(2)
    expect(await answers.first().evaluate((el) => el.textContent)).toBe(
      `60 ± 0.5${NBSP}${UNIT[lang]}`,
    )
    await expect(answers.first()).toHaveAttribute('lang', lang)
    const line = answers.first().locator('..')
    await expect(line).toHaveCSS(
      'color',
      await tokenOf(page, 'color', '--color-text-muted'),
    )
    const inputBox = (await field(page, 1).boundingBox())!
    expect((await line.boundingBox())!.y).toBeGreaterThanOrEqual(
      inputBox.y + inputBox.height,
    )
    await expect(markIcons(page).first().locator('..')).toHaveCSS(
      'color',
      await tokenOf(page, 'color', '--color-danger-text'),
    )

    // and the teacher's results page shows the same facts as rows
    const rows = await openTeacherResults(page, seeded, lang)
    await expect(rows).toHaveCount(3)
    const ok = t.studentLesson.result.correct
    const bad = t.studentLesson.result.wrong
    const texts = speedQuestions(lang).map((one) => one.text)
    const yours = t.items.numeric.result.yourAnswer
    const right = t.items.numeric.result.rightAnswer
    await expect(rows.nth(0)).toHaveText(
      rowText(
        bad,
        texts[0],
        sentence(yours, `58 ${UNIT[lang]}`),
        sentence(right, `60 ± 0.5 ${UNIT[lang]}`),
      ),
    )
    await expect(rows.nth(1)).toHaveText(
      rowText(ok, texts[1], sentence(yours, '-0,5')),
    )
    await expect(rows.nth(2)).toHaveText(
      rowText(bad, texts[2], sentence(yours, '5'), sentence(right, '4')),
    )

    // and the computed styles: the rows are `--space-group` apart, the lines of a row at most
    // `--space-adjacent` apart, nothing clamped, the right answer muted
    const group = await pxOf(page, '--space-group')
    const adjacent = await pxOf(page, '--space-adjacent')
    const boxes = await rows.evaluateAll((nodes) =>
      nodes.map((node) => {
        const box = node.getBoundingClientRect()
        const lines = [...node.querySelectorAll('p')].map((line) => {
          const lineBox = line.getBoundingClientRect()
          return { top: lineBox.top, bottom: lineBox.bottom }
        })
        return { top: box.top, bottom: box.bottom, lines }
      }),
    )
    expect(boxes[1].top - boxes[0].bottom).toBeCloseTo(group, 0)
    expect(boxes[2].top - boxes[1].bottom).toBeCloseTo(group, 0)
    for (const box of boxes) {
      for (let at = 1; at < box.lines.length; at += 1) {
        expect(
          box.lines[at].top - box.lines[at - 1].bottom,
          'the lines of a row',
        ).toBeLessThanOrEqual(adjacent + 0.5)
      }
    }
    for (const rowLine of await rows.locator('p').all()) {
      await expect(rowLine).toHaveCSS('text-overflow', 'clip')
      expect(
        await rowLine.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true)
    }
    await expect(rows.nth(0).locator('div > p').last()).toHaveCSS(
      'color',
      await tokenOf(page, 'color', '--color-text-muted'),
    )
    await expect(rows.nth(0).locator('svg')).toHaveCSS(
      'color',
      await tokenOf(page, 'color', '--color-danger-text'),
    )
    await expect(rows.nth(1).locator('p')).toHaveCount(2)
  })
}

test('[web-item-numeric/R6-S3] An unanswered question is marked wrong on its empty field with its right answer', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a stored answer of ["59,5", null, "4"] (an API client may send null)
  const seeded = await seed(page, playwright, baseURL, [speed()])
  await putAnswer(page, seeded, ['59,5', null, '4'])

  // when the result is read back
  await openLesson(page, seeded)
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()

  // then field 2 is empty and marked wrong with its right answer
  await expect(field(page, 2)).toHaveValue('')
  await expectResult(page, field(page, 2), 'wrong', 'en', '-0.5 ± 0.1')

  // and the teacher's row reads "No answer"
  const rows = await openTeacherResults(page, seeded, 'en')
  await expect(rows).toHaveCount(3)
  await expect(rows.nth(1)).toHaveText(
    rowText(
      en.studentLesson.result.wrong,
      'Freezing point of the solution?',
      en.items.numeric.result.noAnswer,
      sentence(en.items.numeric.result.rightAnswer, '-0.5 ± 0.1'),
    ),
  )
  await expect(page.getByText(/Your answer: $/)).toHaveCount(0)
})

test('[web-item-numeric/R6-S4] Only the checked text shows the mark, and a new send replaces the marks', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the wrong result of R6-S2 on the page
  const seeded = await seed(page, playwright, baseURL, [speed()])
  await putAnswer(page, seeded, ['58', '-0,5', '5'])
  await openLesson(page, seeded)
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  const bodies = sentBodies(page)
  const input = field(page, 1)
  await input.focus()
  await page.keyboard.press('End')

  // when the student types in field 1 without sending: "589", back to "58", "58 " and "58.0"
  for (const [key, value] of [
    ['9', '589'],
    ['Backspace', '58'],
    ['Space', '58 '],
    ['Backspace', '58'],
    ['.', '58.'],
    ['0', '58.0'],
  ]) {
    await page.keyboard.press(key)
    await expect(input).toHaveValue(value)
    await expect(input).toBeFocused()
    expect(
      await input.evaluate((el) => (el as HTMLInputElement).selectionStart),
    ).toBe(value.length)
    // only "58" shows the mark of field 1; the other fields keep theirs
    await expect(markIcons(page)).toHaveCount(value === '58' ? 3 : 2)
    if (value === '58') {
      await expectResult(page, input, 'wrong', 'en', '60 ± 0.5 km/h')
    } else {
      await expect(input).not.toHaveAttribute('aria-describedby', /.*/)
    }
  }
  await fillChecked(input, '60')
  await expect(input).not.toHaveAttribute('aria-describedby', /.*/)
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)
  await expect(form(page).getByText(ENTER_NUMBER('en'))).toHaveCount(0)
  expect(bodies).toEqual([])

  // when "Check" is pressed with the PUT held
  const held = await hold(page, ANSWER_PUT, 'PUT')
  await send(page)

  // then the PUT carries the new texts and the old block waits under aria-busy
  await expect.poll(() => bodies.length).toBe(1)
  expect(bodies).toEqual([{ answer: ['60', '-0,5', '5'] }])
  await expect(form(page).locator('div[aria-busy="true"]')).toHaveCount(1)
  await expect(markIcons(page)).toHaveCount(2)

  // and the re-read marks the new answer
  held.release()
  await held.stop()
  await expect(form(page).locator('div[aria-busy="true"]')).toHaveCount(0)
  await expectResult(page, input, 'correct')
})

test('[web-item-numeric/R6-S6] A reload shows the stored texts and the result', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a stored answer of ["59,5", "-0.5", ""]
  const seeded = await seed(page, playwright, baseURL, [speed()])
  await putAnswer(page, seeded, ['59,5', '-0.5', ''])

  // when the page is shown after a load and after a reload
  await openLesson(page, seeded)
  await page.reload()
  await expect(sendButton(page)).toBeVisible()

  // then the fields hold the texts exactly as typed, no message or banner is shown
  await expect(field(page, 1)).toHaveValue('59,5')
  await expect(field(page, 2)).toHaveValue('-0.5')
  await expect(field(page, 3)).toHaveValue('')
  await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)
  await expect(page.getByText(en.studentLesson.sendFailed)).toHaveCount(0)

  // and each field, the empty one too, is marked as stored, with no list
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expectResult(page, field(page, 1), 'correct')
  await expectResult(page, field(page, 2), 'correct')
  await expectResult(page, field(page, 3), 'wrong', 'en', '4')
  await expect(rowsOf(page)).toHaveCount(0)
  await expect(field(page, 3)).toBeEnabled()
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-numeric/R6-S7] A changed item shows the note and no rows, and the fields keep their stored index (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a stored answer of three texts and the teacher adding a question at the end
    const seeded = await seed(page, playwright, baseURL, [speed(lang)])
    await putAnswer(page, seeded, ['58', '-0,5', '5'])
    await teacherEdit(playwright, baseURL, seeded, [
      ...speedQuestions(lang),
      { text: 'And a fourth?', answer: '1', tolerance: '0' },
    ])
    if (lang === 'ru') await chooseLanguage(page, 'ru')

    // when the page is shown
    await openLesson(page, seeded, lang)
    const t = copy(lang)

    // then the note stands above the item line, no rows are drawn, the result word stays
    const note = form(page)
      .getByRole('status')
      .filter({ hasText: t.studentLesson.itemChanged })
    await expect(note).toBeVisible()
    await expect(note.locator('svg')).toHaveCount(1)
    await expect(resultWord(page, t.studentLesson.result.wrong)).toBeVisible()
    await expect(rowsOf(page, lang)).toHaveCount(0)

    // and the fields hold the stored texts by index, the added question empty
    await expect(inputs(page)).toHaveCount(4)
    await expect(field(page, 1)).toHaveValue('58')
    await expect(field(page, 2)).toHaveValue('-0,5')
    await expect(field(page, 3)).toHaveValue('5')
    await expect(field(page, 4)).toHaveValue('')
    await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)
    await expect(markIcons(page)).toHaveCount(0)

    // when the teacher then removes the last two questions
    await teacherEdit(
      playwright,
      baseURL,
      seeded,
      speedQuestions(lang).slice(0, 2),
    )
    await page.reload()
    await expect(sendButton(page, lang)).toBeVisible()

    // then the slot of a removed question is dropped and no rows are drawn
    await expect(inputs(page)).toHaveCount(2)
    await expect(field(page, 1)).toHaveValue('58')
    await expect(field(page, 2)).toHaveValue('-0,5')
    await expect(rowsOf(page, lang)).toHaveCount(0)
    await expect(markIcons(page)).toHaveCount(0)
    await expect(note).toBeVisible()
  })
}

// --- The phone: R5-S12, R6-S8 ---------------------------------------------------------------

const LETTER = 'a'
// 500 characters with a word of 100 letters with no space.
const longText = (number: number) =>
  `Q${number} ${LETTER.repeat(100)} ${'word '.repeat(100)}`.slice(0, 500)
const longUnit = 'U'.repeat(20)

function manyQuestions(options: { long: boolean }): SeedItem {
  const questions: Question[] = []
  for (let number = 1; number <= 25; number += 1) {
    questions.push({
      text: longText(number),
      answer: options.long ? '123456789012.1234567890' : '1',
      tolerance: options.long ? '99999.9999999999' : '0',
      ...(number % 2 === 1 ? { unit: longUnit } : {}),
    })
  }
  return numeric('Many questions', questions)
}

for (const width of [360, 320]) {
  for (const lang of ['en', 'ru'] as const) {
    test(`[web-item-numeric/R5-S12] The fields, messages and Send fit a phone at ${width} px in ${lang}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      test.setTimeout(120_000)
      // given 25 long questions, with every third field blank, every third "abc" and the rest
      // numbers
      const seeded = await seed(
        page,
        playwright,
        baseURL,
        [manyQuestions({ long: false })],
        { width },
      )
      if (lang === 'ru') await chooseLanguage(page, 'ru')
      await openLesson(page, seeded, lang)
      const t = copy(lang)
      const marked: number[] = []
      for (let number = 1; number <= 25; number += 1) {
        if (number % 3 === 1) {
          // question 4 holds 33 digits, so the TOO_LONG message renders and wraps as well
          await fillChecked(
            field(page, number),
            number === 4 ? '1'.repeat(33) : 'abc',
          )
          marked.push(number)
        } else if (number % 3 === 2) {
          await fillChecked(field(page, number), '5')
        } else {
          marked.push(number)
        }
      }

      // when "Check" is pressed
      await sendButton(page, lang).focus()
      await page.keyboard.press('Space')

      // then the marked fields carry the mark and a message, the others none
      await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(
        marked.length,
      )
      const strong = await strongBorderWidth(page)
      const inline = await pxOf(page, '--space-inline')
      const control = await pxOf(page, '--control-height')
      const reads = await inputs(page).evaluateAll((nodes) =>
        nodes.map((node) => {
          const input = node as HTMLInputElement
          const row = input.closest('label + div')!.firstElementChild!
          const rowBox = row.getBoundingClientRect()
          const unit = row.querySelector('[id*="-unit-"]')
          const unitBox = unit?.getBoundingClientRect()
          const box = input.getBoundingClientRect()
          // `--answer-width` (10ch) in the input's own font, kept within its row
          const probe = document.createElement('span')
          const style = getComputedStyle(input)
          probe.style.cssText = `position:absolute;visibility:hidden;font-family:${style.fontFamily};font-size:${style.fontSize};font-weight:${style.fontWeight};font-variant-numeric:${style.fontVariantNumeric};width:10ch`
          row.appendChild(probe)
          const tokenWidth = probe.getBoundingClientRect().width
          probe.remove()
          const block = row.nextElementSibling as HTMLElement | null
          const line = block?.querySelector('p') ?? null
          return {
            invalid: input.getAttribute('aria-invalid') === 'true',
            borderTop: getComputedStyle(input).borderTopWidth,
            left: box.left,
            right: box.right,
            width: box.width,
            tokenWidth,
            rowWidth: rowBox.width,
            text: block?.querySelector('p')?.textContent ?? null,
            height: box.height,
            unitRight: unitBox ? unitBox.right : null,
            unitLeft: unitBox ? unitBox.left : null,
            gap:
              block && line
                ? block.getBoundingClientRect().top - rowBox.bottom
                : null,
            lineRight: line ? line.getBoundingClientRect().right : null,
            lineClipped: line ? line.scrollWidth > line.clientWidth : null,
            wrap: block ? getComputedStyle(block).overflowWrap : null,
          }
        }),
      )
      for (const [index, read] of reads.entries()) {
        const number = index + 1
        expect(read.invalid, `field ${number}`).toBe(marked.includes(number))
        // one column: each input fits the width and is at least the control height
        expect(read.right, `input ${number}`).toBeLessThanOrEqual(width)
        expect(read.left, `input ${number}`).toBeGreaterThanOrEqual(0)
        expect(read.height, `input ${number}`).toBeGreaterThanOrEqual(
          control - 0.5,
        )
        expect(read.width, `input ${number} width`).toBeGreaterThanOrEqual(
          Math.min(read.tokenWidth, read.rowWidth) - 0.5,
        )
        expect(read.width, `input ${number} width`).toBeLessThanOrEqual(
          read.rowWidth + 0.5,
        )
        // only the 33 digits of question 4 grow their field past `--answer-width`
        if (number === 4) {
          expect(read.width, 'input 4 grown').toBeGreaterThan(
            read.tokenWidth + 1,
          )
        } else {
          expect(read.width, `input ${number} width`).toBeCloseTo(
            Math.min(read.tokenWidth, read.rowWidth),
            0,
          )
        }
        if (read.unitRight !== null) {
          expect(read.unitRight, `unit ${number}`).toBeLessThanOrEqual(width)
          expect(read.unitLeft!, `unit ${number}`).toBeGreaterThanOrEqual(0)
        }
        if (read.invalid) {
          expect(read.borderTop).toBe(strong)
          // the message is `--space-inline` below its row, once, and wraps in the width
          expect(read.gap!, `message ${number} gap`).toBeCloseTo(inline, 0)
          expect(read.lineRight!, `message ${number}`).toBeLessThanOrEqual(
            width,
          )
          expect(read.lineClipped, `message ${number}`).toBe(false)
          expect(read.wrap).toBe('anywhere')
        } else {
          expect(read.gap).toBeNull()
        }
      }
      // the longest message (33 digits in question 4) was read by the loop above
      expect(reads[3].text).toBe(t.items.numeric.unitErrors.tooLong)
      await expectNoSideScroll(page, `${width} ${lang}`)

      // and focus is on the first marked field, clear of the tab bar
      const first = field(page, marked[0])
      await expect(first).toBeFocused()
      await expect.poll(() => notHidden(first)).toBe(true)
      const bar = (await page
        .getByRole('navigation', { name: t.rail.label })
        .boundingBox())!
      const firstBox = (await first.boundingBox())!
      expect(firstBox.y + firstBox.height / 2).toBeLessThanOrEqual(bar.y)

      // and Check is full width
      const button = sendButton(page, lang)
      await button.focus()
      await expect.poll(() => notHidden(button)).toBe(true)
      expect((await button.boundingBox())!.width).toBeCloseTo(
        (await form(page).boundingBox())!.width,
        0,
      )

      // and a touch pointer shows no sticky hover border on a field
      if (phone) {
        const idle = field(page, 2)
        const colour = await idle.evaluate(
          (el) => getComputedStyle(el).borderTopColor,
        )
        await idle.tap()
        await idle.evaluate((el) => (el as HTMLElement).blur())
        await expect(idle).toHaveCSS('border-top-color', colour)
      }
    })

    test(`[web-item-numeric/R6-S8] The rows fit a phone screen at ${width} px in ${lang}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      test.setTimeout(120_000)
      // given 25 wrong questions with long texts, units and right answers with a long tolerance
      const seeded = await seed(
        page,
        playwright,
        baseURL,
        [manyQuestions({ long: true })],
        { width },
      )
      await putAnswer(page, seeded, Array(25).fill('7'))
      if (lang === 'ru') await chooseLanguage(page, 'ru')

      // when the result is shown
      await openLesson(page, seeded, lang)
      const t = copy(lang)
      await expect(resultWord(page, t.studentLesson.result.wrong)).toBeVisible()

      // then every field is marked with its icon inside the column
      await expect(rowsOf(page, lang)).toHaveCount(0)
      await expect(markIcons(page)).toHaveCount(25)
      const icons = await markIcons(page).evaluateAll((nodes) =>
        nodes.map((node) => node.getBoundingClientRect().right),
      )
      for (const right of icons) expect(right).toBeLessThanOrEqual(width)
      // and the question texts, units and right-answer lines wrap and are not clamped
      const texts = await form(page)
        .locator('label, [id*="-unit-"], [id*="-mark-"] > span:last-child')
        .evaluateAll((nodes) =>
          nodes.map((node) => ({
            right: Math.max(
              ...[...node.getClientRects()].map((rect) => rect.right),
            ),
            overflow: getComputedStyle(node).textOverflow,
          })),
        )
      expect(texts).toHaveLength(25 + 13 + 25)
      for (const text of texts) {
        expect(text.right).toBeLessThanOrEqual(width)
        expect(text.overflow).toBe('clip')
      }
      await expect(field(page, 1)).toHaveAccessibleDescription(
        rightLine(
          lang,
          `123456789012.1234567890 ± 99999.9999999999 ${longUnit}`,
        ),
      )
      await expectNoSideScroll(page, `${width} ${lang}`)

      // and Check is full width
      expect((await sendButton(page, lang).boundingBox())!.width).toBeCloseTo(
        (await form(page).boundingBox())!.width,
        0,
      )

      // and the rows of the teacher's results page wrap at 360, with no side scroll
      if (width !== 360) return
      const rows = await openTeacherResults(page, seeded, lang)
      await expect(rows).toHaveCount(25)
      const fit = await rows.evaluateAll((nodes) =>
        nodes.map((node) => ({
          right: node.getBoundingClientRect().right,
          clipped: node.scrollWidth > node.clientWidth,
          lines: [...node.querySelectorAll('p')].map((line) => ({
            clipped: line.scrollWidth > line.clientWidth,
            overflow: getComputedStyle(line).textOverflow,
          })),
          focusable: node.querySelectorAll('a, button, [tabindex]').length,
        })),
      )
      for (const row of fit) {
        expect(row.right).toBeLessThanOrEqual(width)
        expect(row.clipped).toBe(false)
        expect(row.focusable).toBe(0)
        expect(row.lines).toHaveLength(3)
        for (const line of row.lines) {
          expect(line.clipped).toBe(false)
          expect(line.overflow).toBe('clip')
        }
      }
      await expect(rows.first()).toContainText(
        sentence(
          t.items.numeric.result.rightAnswer,
          `123456789012.1234567890 ± 99999.9999999999${NBSP}${longUnit}`,
        ).replace(NBSP, ' '),
      )

      // and the text of a row starts under the result word
      const wordBox = (await page
        .locator('p > span')
        .filter({ hasText: new RegExp(`^${t.studentLesson.result.wrong}$`) })
        .first()
        .boundingBox())!
      const labelBox = (await rows.first().locator('p').first().boundingBox())!
      expect(Math.abs(labelBox.x - wordBox.x)).toBeLessThanOrEqual(1)
      await expectNoSideScroll(page, `teacher ${width} ${lang}`)
    })
  }
}

// ---- R6-S9: the teacher's results page ----

for (const width of [1280, 360]) {
  for (const lang of ['en', 'ru'] as const) {
    for (const courseRead of ['failed', 'read'] as const) {
      test(`[web-item-numeric/R6-S9] The teacher's results page shows the same rows, the course read ${courseRead} (${width} in ${lang})`, async ({
        page,
        playwright,
        baseURL,
      }) => {
        // given a student's wrong answer to a numeric item
        const seeded = await seed(page, playwright, baseURL, [speed()], {
          width,
          targetLanguage: courseRead === 'failed' ? null : 'en',
        })
        await putAnswer(page, seeded, ['58', '-0,5', '5'])

        // when the teacher opens the results page of the lesson
        await page.context().clearCookies()
        await loginInUi(page, seeded.teacher, /\/teacher$/)
        if (lang === 'ru') await chooseLanguage(page, 'ru')
        if (courseRead === 'failed') {
          // the course read fails, so the page has no content language
          await page.route(
            `**/api/teacher/courses/${seeded.courseId}`,
            (route) =>
              route.fulfill({
                status: 500,
                contentType: 'application/problem+json',
                body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
              }),
          )
        }
        await page.goto(
          `/teacher/courses/${seeded.courseId}/students/${seeded.studentId}/lessons/${seeded.lessons[0].id}`,
        )
        const t = copy(lang)
        const list = page.getByRole('list', {
          name: t.items.numeric.result.perQuestion,
        })
        await expect(list).toBeVisible()

        // then the rows are those of the student's page, with no View above them
        const rows = list.getByRole('listitem')
        await expect(rows).toHaveCount(3)
        const ok = t.studentLesson.result.correct
        const bad = t.studentLesson.result.wrong
        const yours = t.items.numeric.result.yourAnswer
        const right = t.items.numeric.result.rightAnswer
        await expect(rows.nth(0)).toHaveText(
          rowText(
            bad,
            'A train covers 120 km in 2 hours. How fast is it?',
            sentence(yours, '58 km/h'),
            sentence(right, '60 ± 0.5 km/h'),
          ),
        )
        await expect(rows.nth(1)).toHaveText(
          rowText(
            ok,
            'Freezing point of the solution?',
            sentence(yours, '-0,5'),
          ),
        )
        await expect(rows.nth(2)).toHaveText(
          rowText(
            bad,
            'How many wheels does a car have?',
            sentence(yours, '5'),
            sentence(right, '4'),
          ),
        )
        await expect(page.getByRole('textbox')).toHaveCount(0)

        // and the texts carry no lang attribute when the course read failed, else the
        // content language
        if (courseRead === 'failed') {
          await expect(list.locator('[lang]')).toHaveCount(0)
        } else {
          await expect(list.locator('span[lang="en"]').first()).toBeVisible()
        }
        await expectNoSideScroll(page, `results ${width} ${lang}`)
      })
    }
  }
}

test('[web-item-numeric/R5-S13] A stored, a disabled and a marked field keep the grown width', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a student's lesson with a long stored number, and a PUT that is held and answered 400
  const seeded = await seed(page, playwright, baseURL, [speed()], {
    width: 1280,
  })
  const long = '123456789012345678901234567890,5'
  await putAnswer(page, seeded, [long, '1', '4'])
  let release: () => void = () => undefined
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(ANSWER_PUT, async (route) => {
    if (route.request().method() !== 'PUT') return route.fallback()
    await held
    await route.fulfill({
      status: 400,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        status: 400,
        code: 'VALIDATION_FAILED',
        errors: [{ field: 'answer[0]', code: 'TOO_LONG' }],
      }),
    })
  })

  // when the page is shown
  await openLesson(page, seeded)
  const input = field(page, 1)
  await expect(input).toHaveValue(long)

  // then the stored text shows whole without typing
  const shown = await expectWhole(input)
  expect(shown.width).toBeGreaterThan(
    (await tokenPx(input, '--answer-width')) + 1,
  )

  // and the disabled and the marked field keep the width and the place
  await send(page)
  await expect(input).toBeDisabled()
  expect(
    Math.abs((await textRoom(input)).width - shown.width),
  ).toBeLessThanOrEqual(0.5)
  release()
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  const marked = await textRoom(input)
  expect(Math.abs(marked.width - shown.width)).toBeLessThanOrEqual(0.5)
  expect(Math.abs(marked.left - shown.left)).toBeLessThanOrEqual(0.5)
})
