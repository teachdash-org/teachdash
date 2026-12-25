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
} from './accounts'
import { settle, visibleTextRects } from './layout'
import {
  expectNoSideScroll,
  lessonUrl,
  notHidden,
  seedStudent,
  type SeedItem,
  type Seeded,
} from './studentSetup'

// The True or false item on the student lesson page (web-item-true-false R5 and R6) against the
// real backend: a teacher builds the course through the API and the page is logged in as the
// assigned student. A run is 1280 CSS px wide on desktop-chromium and 360 on the phones, and a
// test that is for a width says so in its title. The hover rules apply only under
// `@media (hover: hover)`, which the phone projects do not match, so a hover line runs where the
// test says so. A held request is only delayed: the backend answers every request. No test
// asserts a focus ring (a script focus shows none until a key was pressed); focus is asserted
// as the active element.

type Lang = 'en' | 'ru'
const copy = (lang: Lang) => (lang === 'ru' ? ru : en)

let phone = false
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  phone = testInfo.project.name !== 'desktop-chromium'
})
const runWidth = () => (phone ? 360 : 1280)

// ---- The content ----

type Code = 'true' | 'false' | 'not-stated'
type Statement = { text: string; answer: Code }
type Payload = { allowNotStated: boolean; statements: Statement[] }

const trueFalse = (payload: Payload): SeedItem => ({
  type: 'true-false',
  title: null,
  payload,
})

// The item of R5: right answers true, false, false, none "not stated", so the setting can be
// switched off later (the backend refuses that edit with a right answer "not stated").
const SUN = 'The sun is a star.'
const WHALE = 'A whale is a fish.'
const WATER = 'Water boils at 100 degrees at any height.'
function fiveItem(): Payload {
  return {
    allowNotStated: true,
    statements: [
      { text: SUN, answer: 'true' },
      { text: WHALE, answer: 'false' },
      { text: WATER, answer: 'false' },
    ],
  }
}
const withoutNotStated = (payload: Payload): Payload => ({
  ...payload,
  allowNotStated: false,
})

// The item of R6: right answers false, true and "not stated".
const results = {
  en: {
    texts: [
      'London is the capital of France.',
      'Water boils at 100 degrees Celsius at sea level.',
      'The guide speaks Italian.',
    ],
  },
  ru: {
    texts: [
      'Лондон — столица Франции.',
      'Вода кипит при ста градусах Цельсия на уровне моря.',
      'Гид говорит по-итальянски.',
    ],
  },
}
function resultItem(lang: Lang = 'en'): Payload {
  const [first, second, third] = results[lang].texts
  return {
    allowNotStated: true,
    statements: [
      { text: first, answer: 'false' },
      { text: second, answer: 'true' },
      { text: third, answer: 'not-stated' },
    ],
  }
}

// 25 statements with right answer "true"; the third has 500 characters and the fifth a word of
// 100 letters with no space.
const LONG_WORD = 'q'.repeat(100)
const LONG_TEXT = 'lorem ipsum dolor sit amet '.repeat(19).slice(0, 500).trim()
function manyItem(): Payload {
  return {
    allowNotStated: true,
    statements: Array.from({ length: 25 }, (_, at) => ({
      text:
        at === 2
          ? LONG_TEXT
          : at === 4
            ? `Word ${LONG_WORD}`
            : `Statement ${at + 1}.`,
      answer: 'true' as const,
    })),
  }
}

// ---- The seeding ----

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
        parts: [{ title: 'Vocabulary', items }],
      },
    ],
    {
      targetLanguage:
        options.targetLanguage === undefined ? 'en' : options.targetLanguage,
    },
  )
}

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
  payload: Payload,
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
    data: { version: item.version, title: item.title, payload },
  })
  expect(edited.status(), 'the teacher edits the item').toBe(200)
  await context.dispose()
}

// ---- The page ----

const form = (page: Page) => page.locator('form').first()
const fieldsets = (page: Page) => form(page).locator('fieldset')
const statement = (page: Page, number: number) =>
  fieldsets(page).nth(number - 1)
const WORDS = {
  true: 'true',
  false: 'false',
  'not-stated': 'notStated',
} as const
const word = (code: Code, lang: Lang = 'en') =>
  copy(lang).items.trueFalse.answer[WORDS[code]]
// The native radio of a statement, named by its word.
const radio = (page: Page, number: number, code: Code, lang: Lang = 'en') =>
  statement(page, number).getByRole('radio', {
    name: word(code, lang),
    exact: true,
  })
const boxOf = (page: Page, number: number, code: Code, lang: Lang = 'en') =>
  statement(page, number)
    .locator('label')
    .filter({ hasText: new RegExp(`^${escape(word(code, lang))}$`) })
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
    name: copy(lang).items.trueFalse.result.perStatement,
  })
const REQUIRED = (lang: Lang) => copy(lang).items.trueFalse.unitErrors.REQUIRED
const INVALID = (lang: Lang) => copy(lang).items.trueFalse.unitErrors.invalid
// The message under a marked statement: the element its `aria-describedby` names.
const messageOf = (page: Page, number: number) =>
  statement(page, number)
    .getAttribute('aria-describedby')
    .then((id) => page.locator(`[id="${id}"]`))
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// A row's text: the parts in order, with any space between (the hidden word and the lines of a
// row have none).
const rowText = (...parts: string[]) =>
  new RegExp(`^${parts.map(escape).join('\\s*')}$`)
const mine = (lang: Lang, code: Code) =>
  copy(lang).items.trueFalse.result.yourAnswer.replace(
    '{{answer}}',
    word(code, lang),
  )
const right = (lang: Lang, code: Code) =>
  copy(lang).items.trueFalse.result.rightAnswer.replace(
    '{{answer}}',
    word(code, lang),
  )
// The frame's own live region (a direct child of the form), apart from the View's.
const allStatuses = (page: Page) =>
  form(page).locator('[role="status"]').allInnerTexts()

// The mark icons of the form; the result line has its own icon.
const ICON = '[aria-hidden="true"] > svg'
const markIcons = (page: Page) => form(page).locator(ICON)
const legendIcon = (page: Page, number: number) =>
  statement(page, number).locator(`legend ${ICON}`)
// The right-answer line of a unit, under its options.
const lineOf = (page: Page, number: number) =>
  statement(page, number).locator('[id] > span[lang] + span[lang]')

// A checked row or box carries its mark: the status edge and fill, and its icon.
async function expectMark(page: Page, row: Locator, mark: 'correct' | 'wrong') {
  const tone = mark === 'correct' ? 'success' : 'danger'
  await withoutTransitions(page, row)
  await expect(row).toHaveCSS(
    'border-top-color',
    await tokenOf(page, 'color', `--color-${tone}-text`),
  )
  await expect(row).toHaveCSS(
    'background-color',
    await tokenOf(page, 'color', `--color-${tone}-background`),
  )
  await expect(row.locator(ICON)).toHaveCount(1)
  await expect(row.locator(ICON).locator('..')).toHaveCSS(
    'color',
    await tokenOf(page, 'color', `--color-${tone}-text`),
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
    .getByRole('list', { name: copy(lang).items.trueFalse.result.perStatement })
    .getByRole('listitem')
  await expect(rows.first()).toBeVisible()
  return rows
}

// The stored answers read as locked, as a sent homework's are.
async function lockAnswers(page: Page) {
  await page.route(ANSWERS, async (route) => {
    const response = await route.fetch()
    const answers = (await response.json()) as object[]
    await route.fulfill({
      response,
      json: answers.map((answer) => ({ ...answer, locked: true })),
    })
  })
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
    await expect(markIcons(page).first()).toBeVisible()
  } else {
    await expect(sendButton(page, lang)).toBeVisible()
  }
  await settle(page)
}

// Presses Check the way a keyboard user does (Safari does not focus a button on a click).
async function send(page: Page, lang: Lang = 'en') {
  await sendButton(page, lang).focus()
  await page.keyboard.press('Enter')
}

async function pickAll(page: Page, codes: Code[], lang: Lang = 'en') {
  for (const [at, code] of codes.entries()) {
    await radio(page, at + 1, code, lang).check()
  }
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
const px = async (page: Page, token: string) =>
  parseFloat(await tokenOf(page, 'width', token))

// The computed width of a solid border of a width token.
function borderWidthOf(page: Page, token: string) {
  return page.evaluate((name) => {
    const probe = document.createElement('div')
    probe.style.borderStyle = 'solid'
    probe.style.borderWidth = `var(${name})`
    document.body.append(probe)
    const value = getComputedStyle(probe).borderTopWidth
    probe.remove()
    return value
  }, token)
}

const canHover = (page: Page) =>
  page.evaluate(() => matchMedia('(hover: hover)').matches)

// Switches the border and fill transition off (reduced motion), so that a colour read after a
// hover is the settled one and not the start of the transition.
async function withoutTransitions(page: Page, box: Locator) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(box).toHaveCSS('transition-duration', '0s')
}

// ---- R5-S3: Check ----

test('[web-item-true-false/R5-S3] Send sends one code per statement, and the stored array comes back', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the item of three statements over the real backend and a log of the requests
  const seeded = await seed(page, playwright, baseURL, [trueFalse(fiveItem())])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)

  // when the student picks "True", "False" and "Not stated" in the stored order
  await pickAll(page, ['true', 'false', 'not-stated'])
  await settle(page)
  // then a pick alone sends nothing
  expect(bodies).toEqual([])

  // and presses "Check"
  await send(page)

  // then one PUT is sent with the codes of the stored order, never `{answer: undefined}`
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  expect(bodies).toEqual([{ answer: ['true', 'false', 'not-stated'] }])

  // and the item shows the marks of R6 on the picked boxes
  await expect(rowsOf(page)).toHaveCount(0)
  await expect(boxOf(page, 1, 'true').locator(ICON)).toHaveCount(1)
  await expect(boxOf(page, 2, 'false').locator(ICON)).toHaveCount(1)
  await expect(boxOf(page, 3, 'not-stated').locator(ICON)).toHaveCount(1)
  await expect(markIcons(page)).toHaveCount(3)

  // and the backend stored that array
  const stored = await page.request.get(
    `/api/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/answers`,
    { headers: { Accept: ACCEPT } },
  )
  const answers = (await stored.json()) as { itemId: string; answer: unknown }[]
  expect(
    answers.find((one) => one.itemId === seeded.lessons[0].itemIds[0])?.answer,
  ).toEqual(['true', 'false', 'not-stated'])
})

// ---- R5-S4: an unanswered statement ----

// The state the marks leave: no request, the marked fieldsets with their message, the first of
// them focused, the others not marked, no banner, no live text.
async function expectMarked(
  page: Page,
  marked: number[],
  bodies: unknown[],
  lang: Lang = 'en',
) {
  expect(bodies).toEqual([])
  const t = copy(lang)
  await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(
    marked.length,
  )
  for (const number of [1, 2, 3]) {
    const own = statement(page, number)
    if (marked.includes(number)) {
      await expect(own).toHaveAttribute('aria-invalid', 'true')
      await expect(own).toHaveAttribute('tabindex', '-1')
      const message = await messageOf(page, number)
      await expect(message).toHaveText(REQUIRED(lang))
      // the message stands inside the fieldset, under the boxes
      const messageBox = (await message.boundingBox())!
      const boxes = (await own.locator('label').last().boundingBox())!
      expect(messageBox.y).toBeGreaterThanOrEqual(boxes.y + boxes.height - 0.5)
      expect(
        await own.evaluate(
          (el, id) => el.contains(document.getElementById(id)),
          (await own.getAttribute('aria-describedby'))!,
        ),
      ).toBe(true)
    } else {
      await expect(own).not.toHaveAttribute('aria-invalid', /.*/)
      await expect(own).not.toHaveAttribute('tabindex', /.*/)
      await expect(own).not.toHaveAttribute('aria-describedby', /.*/)
    }
  }
  await expect(statement(page, marked[0])).toBeFocused()
  // the message is text with an icon, no `role="alert"`, and the boxes get no danger border
  await expect(form(page).getByRole('alert')).toHaveCount(0)
  expect((await allStatuses(page)).join('')).toBe('')
  // no hover or transition in the way: the pointer is moved off and the transition is off
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.mouse.move(0, 0)
  const edge = await tokenOf(page, 'color', '--color-control-border')
  for (const number of marked) {
    for (const box of await statement(page, number)
      .locator('label:not(:has(input:checked))')
      .all()) {
      await expect(box).toHaveCSS('border-top-color', edge)
    }
  }
  await expect(form(page).getByText(t.studentLesson.sendFailed)).toHaveCount(0)
  await expect(form(page).getByText(t.studentLesson.answerInvalid)).toHaveCount(
    0,
  )
}

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-true-false/R5-S4] Send with an unanswered statement sends nothing and marks every unanswered one (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given "False" picked in statement 2 and statements 1 and 3 unanswered
    const seeded = await seed(page, playwright, baseURL, [
      trueFalse(fiveItem()),
    ])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang)
    const bodies = sentBodies(page)
    await radio(page, 2, 'false', lang).check()

    // when the student presses "Check" with the mouse
    await sendButton(page, lang).click()

    // then nothing is sent, statements 1 and 3 are marked and the first has focus
    await expect(statement(page, 1)).toBeFocused()
    await settle(page)
    await expectMarked(page, [1, 3], bodies, lang)
    // and the picks stay, the message is the localized one
    await expect(radio(page, 2, 'false', lang)).toBeChecked()
    await expect(form(page).getByText(REQUIRED(lang))).toHaveCount(2)
  })
}

test('[web-item-true-false/R5-S4] With nothing picked all three statements are marked and focus goes to the first', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [trueFalse(fiveItem())])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)

  await sendButton(page).click()

  await expect(statement(page, 1)).toBeFocused()
  await settle(page)
  await expectMarked(page, [1, 2, 3], bodies)
})

test('[web-item-true-false/R5-S4] A stored "not-stated" that is no longer offered is fitted to no pick and the statement is marked', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a stored "not-stated" in statement 3, and then the teacher switches the setting off
  const seeded = await seed(page, playwright, baseURL, [trueFalse(fiveItem())])
  await putAnswer(page, seeded, 0, ['true', 'false', 'not-stated'])
  await teacherEdit(
    playwright,
    baseURL,
    seeded,
    0,
    withoutNotStated(fiveItem()),
  )
  await openLesson(page, seeded)
  const bodies = sentBodies(page)

  // then the stored picks that are offered stay, and the changed item shows its note
  await expect(radio(page, 1, 'true')).toBeChecked()
  await expect(radio(page, 2, 'false')).toBeChecked()
  await expect(statement(page, 3).getByRole('radio')).toHaveCount(2)
  await expect(
    statement(page, 3).getByRole('radio', { checked: true }),
  ).toHaveCount(0)
  await expect(form(page).getByText(en.studentLesson.itemChanged)).toBeVisible()

  // when the student presses "Check"
  await sendButton(page).click()

  // then nothing is sent, only statement 3 is marked and no banner shows
  await expect(statement(page, 3)).toBeFocused()
  await settle(page)
  expect(bodies).toEqual([])
  await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(1)
  await expect(statement(page, 3)).toHaveAttribute('aria-invalid', 'true')
  await expect(form(page).getByText(REQUIRED('en'))).toHaveCount(1)
  await expect(form(page).getByText(en.studentLesson.sendFailed)).toHaveCount(0)
  await expect(
    form(page).getByText(en.studentLesson.answerInvalid),
  ).toHaveCount(0)
  await expect(form(page).getByRole('alert')).toHaveCount(0)
})

// ---- R5-S5: a pick clears its own mark ----

test('[web-item-true-false/R5-S5] A pick clears the mark of its statement only, and the next send checks everything again', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a failed send with statements 1 and 3 marked
  const seeded = await seed(page, playwright, baseURL, [trueFalse(fiveItem())])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)
  await radio(page, 2, 'false').check()
  await sendButton(page).click()
  await expect(statement(page, 1)).toBeFocused()
  await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(2)

  // when the student picks "True" in statement 1
  await radio(page, 1, 'true').check()

  // then statement 1 has no mark, no tabindex, no describedby and no message, statement 3 stays
  const first = statement(page, 1)
  await expect(first).not.toHaveAttribute('aria-invalid', /.*/)
  await expect(first).not.toHaveAttribute('tabindex', /.*/)
  await expect(first).not.toHaveAttribute('aria-describedby', /.*/)
  await expect(first.getByText(REQUIRED('en'))).toHaveCount(0)
  await expect(statement(page, 3)).toHaveAttribute('aria-invalid', 'true')
  await expect(statement(page, 3).getByText(REQUIRED('en'))).toHaveCount(1)
  // and the pick sent nothing
  await settle(page)
  expect(bodies).toEqual([])

  // and the second send finds statement 3 unanswered, marks it again and moves focus to it
  await sendButton(page).click()
  await expect(statement(page, 3)).toBeFocused()
  await expect(statement(page, 3)).toHaveAttribute('aria-invalid', 'true')
  await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(1)
  expect(bodies).toEqual([])

  // and a pick in statement 3 and a third send sends the body of R5-S3
  await radio(page, 3, 'false').check()
  await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)
  await sendButton(page).click()
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()
  expect(bodies).toEqual([{ answer: ['true', 'false', 'false'] }])
})

// ---- R5-S6: busy and held ----

test('[web-item-true-false/R5-S6] While busy every statement is disabled, Send reads Sending, and focus comes back', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given the item with a result on the page, a pick in each statement
  const seeded = await seed(page, playwright, baseURL, [trueFalse(fiveItem())])
  await openLesson(page, seeded)
  await pickAll(page, ['true', 'false', 'not-stated'])
  await send(page)
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  const idle = (await sendButton(page).boundingBox())!
  const opacity = await tokenOf(page, 'opacity', '--opacity-disabled')
  const strong = await borderWidthOf(page, '--border-width-strong')
  const hovers = await canHover(page)
  if (hovers) await withoutTransitions(page, boxOf(page, 1, 'false'))
  const edge = await boxOf(page, 1, 'false').evaluate(
    (el) => getComputedStyle(el).borderTopColor,
  )

  const busy = async () => {
    await expect(fieldsets(page)).toHaveCount(3)
    for (const number of [1, 2, 3]) {
      await expect(statement(page, number)).toHaveJSProperty('disabled', true)
      for (const box of await statement(page, number).locator('label').all()) {
        await expect(box).toHaveCSS('opacity', opacity)
        await expect(box).toHaveCSS('cursor', 'not-allowed')
        await expect(box.locator('input')).toBeDisabled()
      }
    }
    // the checked look is kept and the other boxes do not change on hover
    await expect(boxOf(page, 1, 'true')).toHaveCSS('border-top-width', strong)
    // the mark look replaces the checked one, also while busy
    await expect(boxOf(page, 1, 'true').locator(ICON)).toHaveCount(1)
    await expect(boxOf(page, 1, 'true')).toHaveCSS(
      'border-top-color',
      await tokenOf(page, 'color', '--color-success-text'),
    )
    await expect(radio(page, 1, 'true')).toBeChecked()
    if (hovers) {
      await boxOf(page, 1, 'false').hover({ force: true })
      await expect(boxOf(page, 1, 'false')).toHaveCSS('border-top-color', edge)
    }
    const sending = page.getByRole('button', {
      name: en.studentLesson.checking,
    })
    await expect(sending).toBeDisabled()
    expect(Math.round((await sending.boundingBox())!.width)).toBe(
      Math.round(idle.width),
    )
    // and the old result block is aria-busy and not dimmed
    const block = form(page).locator('div[aria-busy="true"]')
    await expect(block).toHaveCount(1)
    await expect(block).toHaveCSS('opacity', '1')
    await expect(block).toContainText(en.studentLesson.result.wrong)
  }

  // when Enter is pressed on a radio with the PUT held
  const first = await hold(page, ANSWER_PUT, 'PUT')
  await radio(page, 2, 'false').focus()
  await page.keyboard.press('Enter')

  // then every statement is a natively disabled fieldset, dimmed, and Check reads "Checking…"
  await busy()

  // and after the request focus returns to the radio that had it
  first.release()
  await first.stop()
  await expect(form(page).locator('div[aria-busy="true"]')).toHaveCount(0)
  await expect(statement(page, 2)).toHaveJSProperty('disabled', false)
  await expect(radio(page, 2, 'false')).toBeEnabled()
  await expect(radio(page, 2, 'false')).toBeFocused()

  // and a send with the mouse leaves focus on Check where the browser focuses it (Chromium)
  const second = await hold(page, ANSWER_PUT, 'PUT')
  await sendButton(page).click()
  await busy()
  second.release()
  await second.stop()
  await expect(form(page).locator('div[aria-busy="true"]')).toHaveCount(0)
  await expect(statement(page, 1)).toHaveJSProperty('disabled', false)
  if (browserName === 'chromium') await expect(sendButton(page)).toBeFocused()
})

test('[web-item-true-false/R5-S6] The stored answers fail to load, so the statements and Send are held with no busy label', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [trueFalse(fiveItem())])
  await page.route(ANSWERS, (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
    }),
  )
  await page.goto(lessonUrl(seeded))
  await expect(page.getByText(en.studentLesson.answersFailed)).toBeVisible()
  for (const number of [1, 2, 3]) {
    await expect(statement(page, number)).toHaveJSProperty('disabled', true)
  }
  await expect(sendButton(page)).toBeDisabled()
  await expect(
    page.getByRole('button', { name: en.studentLesson.checking }),
  ).toHaveCount(0)
})

// ---- R5-S7: a 400 at a statement ----

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-true-false/R5-S7] A 400 at a statement marks its fieldset and shows its message (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a loaded page with "Not stated" picked in statement 2, and then the teacher
    // switches "Allow “not stated”" off
    const seeded = await seed(page, playwright, baseURL, [
      trueFalse(fiveItem()),
    ])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang)
    await pickAll(page, ['true', 'not-stated', 'false'], lang)
    await teacherEdit(
      playwright,
      baseURL,
      seeded,
      0,
      withoutNotStated(fiveItem()),
    )
    const t = copy(lang)

    // when the student presses "Check" with the mouse and the 400 arrives at `answer[1]`
    const response = page.waitForResponse(
      (one) =>
        one.request().method() === 'PUT' && one.url().endsWith('/answer'),
    )
    await sendButton(page, lang).click()
    expect((await response).status()).toBe(400)

    // then only statement 2 is marked, with its message under its boxes, and has focus
    const second = statement(page, 2)
    await expect(second).toHaveAttribute('aria-invalid', 'true')
    await expect(second).toHaveAttribute('tabindex', '-1')
    await expect(second).toBeFocused()
    await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(1)
    const message = await messageOf(page, 2)
    await expect(message).toHaveText(INVALID(lang))
    const boxes = (await second.locator('label').last().boundingBox())!
    expect((await message.boundingBox())!.y).toBeGreaterThanOrEqual(
      boxes.y + boxes.height - 0.5,
    )
    // and no banner shows, the picks stay
    await expect(form(page).getByText(t.studentLesson.sendFailed)).toHaveCount(
      0,
    )
    await expect(
      form(page).getByText(t.studentLesson.answerInvalid),
    ).toHaveCount(0)
    await expect(form(page).getByRole('alert')).toHaveCount(0)
    await expect(radio(page, 1, 'true', lang)).toBeChecked()
    await expect(radio(page, 2, 'not-stated', lang)).toBeChecked()
    await expect(radio(page, 3, 'false', lang)).toBeChecked()

    // and the message goes as soon as the pick of its statement changes
    await radio(page, 2, 'true', lang).check()
    await expect(second).not.toHaveAttribute('aria-invalid', /.*/)
    await expect(form(page).getByText(INVALID(lang))).toHaveCount(0)
  })
}

// ---- R5-S8: the frame's banners ----

test('[web-item-true-false/R5-S8] A 400 at the answer is the frame banner with Reload, and no statement is marked', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a loaded page, and then the teacher adds a statement
  const seeded = await seed(page, playwright, baseURL, [trueFalse(fiveItem())])
  await openLesson(page, seeded)
  const grown = fiveItem()
  grown.statements.push({ text: 'Cats are mammals.', answer: 'true' })
  await teacherEdit(playwright, baseURL, seeded, 0, grown)

  // when the student picks every statement and presses Check
  await pickAll(page, ['true', 'false', 'false'])
  await sendButton(page).click()

  // then the item-changed banner with Reload shows, no statement is marked and no message
  await expect(
    form(page).getByText(en.studentLesson.answerInvalid),
  ).toBeVisible()
  await expect(
    form(page).getByRole('button', { name: en.studentLesson.reload }),
  ).toBeVisible()
  await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)
  await expect(form(page).getByText(INVALID('en'))).toHaveCount(0)
  await expect(form(page).getByText(REQUIRED('en'))).toHaveCount(0)
  // and the picks stay
  await expect(radio(page, 1, 'true')).toBeChecked()
  await expect(radio(page, 3, 'false')).toBeChecked()
  await expect(fieldsets(page)).toHaveCount(3)

  // and Reload reads the item again, with the new statement
  await form(page)
    .getByRole('button', { name: en.studentLesson.reload })
    .click()
  await expect(fieldsets(page)).toHaveCount(4)
})

test('[web-item-true-false/R5-S8] A missing item, a locked answer, a too large body and a network error are the frame banners', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [trueFalse(fiveItem())])
  await openLesson(page, seeded)
  await pickAll(page, ['true', 'false', 'not-stated'])

  const failures: [number | 'abort', string][] = [
    [413, en.studentLesson.tooLarge],
    [404, en.studentLesson.sendFailed],
    ['abort', en.studentLesson.sendFailed],
  ]
  for (const [failure, banner] of failures) {
    const handler = (route: Route) =>
      failure === 'abort'
        ? route.abort()
        : route.fulfill({
            status: failure,
            contentType: 'application/problem+json',
            body: JSON.stringify({ status: failure, code: 'X' }),
          })
    await page.route(ANSWER_PUT, handler)
    await send(page)
    await expect(form(page).getByText(banner)).toBeVisible()
    await page.unroute(ANSWER_PUT, handler)

    // the picks stay, nothing is marked, and the entry adds no text of its own
    await expect(radio(page, 1, 'true')).toBeChecked()
    await expect(radio(page, 3, 'not-stated')).toBeChecked()
    await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)
    await expect(form(page).getByText(INVALID('en'))).toHaveCount(0)
    await expect(sendButton(page)).toBeEnabled()
  }

  // the 409 run is the locked state of web-student-content R8-S8, with no banner
  const locked = (route: Route) =>
    route.fulfill({
      status: 409,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 409, code: 'HOMEWORK_LOCKED' }),
    })
  await page.route(ANSWER_PUT, locked)
  await send(page)
  const line = form(page).getByText(en.studentLesson.locked)
  await expect(line).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(radio(page, 1, 'true')).toBeChecked()
  await expect(radio(page, 3, 'not-stated')).toBeChecked()
  await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)
  await expect(sendButton(page)).toHaveCount(0)
  await expect(
    line.locator('xpath=ancestor::*[@tabindex="-1"][1]'),
  ).toBeFocused()
})

// ---- R5-S2: keys ----

test('[web-item-true-false/R5-S2] Tab is one stop per group, then Send; ArrowDown changes the pick once; Space checks a focused unchecked radio', async ({
  page,
  playwright,
  baseURL,
}) => {
  // Safari and mobile browsers skip or reorder radio stops by their own rules
  test.skip(
    phone,
    'the Tab order of radio groups is asserted in desktop Chromium',
  )
  // given the lesson page with nothing picked
  const seeded = await seed(page, playwright, baseURL, [trueFalse(fiveItem())])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)

  // when the student tabs through the groups
  await radio(page, 1, 'true').focus()
  await page.keyboard.press('Tab')

  // then each group is one stop and the last stop is Check
  await expect(radio(page, 2, 'true')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(radio(page, 3, 'true')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(sendButton(page)).toBeFocused()

  // and Space checks a focused unchecked radio
  await radio(page, 1, 'false').focus()
  await expect(radio(page, 1, 'false')).not.toBeChecked()
  await page.keyboard.press('Space')
  await expect(radio(page, 1, 'false')).toBeChecked()

  // and ArrowDown moves the pick of the group to the next box once
  await page.keyboard.press('ArrowDown')
  await expect(radio(page, 1, 'not-stated')).toBeChecked()
  await expect(radio(page, 1, 'false')).not.toBeChecked()
  await expect(radio(page, 1, 'true')).not.toBeChecked()
  expect(bodies).toEqual([])
})

// ---- R5-S9: Enter ----

test('[web-item-true-false/R5-S9] Enter on a radio sends natively and the entry adds no key handler', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the lesson page with every statement answered
  const seeded = await seed(page, playwright, baseURL, [trueFalse(fiveItem())])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)
  await pickAll(page, ['true', 'false', 'false'])

  // and ArrowDown moves the pick of a group once and sends nothing
  await radio(page, 1, 'true').focus()
  await page.keyboard.press('ArrowDown')
  await expect(radio(page, 1, 'false')).toBeChecked()
  await expect(radio(page, 1, 'true')).not.toBeChecked()
  await page.keyboard.press('ArrowUp')
  await expect(radio(page, 1, 'true')).toBeChecked()
  expect(bodies).toEqual([])

  // when the student focuses a radio and presses Enter
  await radio(page, 2, 'false').focus()
  await page.keyboard.press('Enter')

  // then the form is sent with the picks as they stand, and a result line appears
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()
  expect(bodies).toEqual([{ answer: ['true', 'false', 'false'] }])
})

test('[web-item-true-false/R5-S9] Enter on a radio with an unanswered statement is refused and sends nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [trueFalse(fiveItem())])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)
  await radio(page, 1, 'true').check()
  await radio(page, 1, 'true').focus()

  await page.keyboard.press('Enter')

  await expect(statement(page, 2)).toBeFocused()
  await expect(statement(page, 2)).toHaveAttribute('aria-invalid', 'true')
  await expect(statement(page, 3)).toHaveAttribute('aria-invalid', 'true')
  await expect(statement(page, 1)).not.toHaveAttribute('aria-invalid', /.*/)
  await settle(page)
  expect(bodies).toEqual([])
})

// ---- R5-S10: 25 statements on a phone ----

const sizes = [360, 320]

for (const width of sizes) {
  for (const lang of ['en', 'ru'] as const) {
    test(`[web-item-true-false/R5-S10] The statements, messages and Send fit ${width} px with 25 statements all marked (${lang})`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      test.setTimeout(120_000)
      // given 25 statements, one of 500 characters and one with a word of 100 letters
      const seeded = await seed(
        page,
        playwright,
        baseURL,
        [trueFalse(manyItem())],
        { width },
      )
      if (lang === 'ru') await chooseLanguage(page, 'ru')
      await openLesson(page, seeded, lang)
      const t = copy(lang)

      // when Check is pressed with nothing picked
      await send(page, lang)

      // then all 25 are marked and the first has focus, clear of the tab bar
      await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(25)
      await expect(statement(page, 1)).toBeFocused()
      await expect.poll(() => notHidden(statement(page, 1))).toBe(true)
      const bar = (await page
        .getByRole('navigation', { name: t.rail.label })
        .boundingBox())!
      const firstBox = (await statement(page, 1).boundingBox())!
      expect(firstBox.y).toBeLessThan(bar.y)
      await settle(page)

      // and the fieldsets are full width in one column, the boxes inside and never clipped
      const formBox = (await form(page).boundingBox())!
      const fits = await fieldsets(page).evaluateAll((nodes) =>
        nodes.map((node) => {
          const own = node.getBoundingClientRect()
          const legend = node.querySelector('legend')!
          return {
            x: own.x,
            width: own.width,
            legendRight: legend.getBoundingClientRect().right,
            legendClipped: legend.scrollWidth > legend.clientWidth,
            boxes: [...node.querySelectorAll('label')].map((label) => {
              const box = label.getBoundingClientRect()
              return {
                left: box.left,
                right: box.right,
                height: box.height,
                clipped: label.scrollWidth > label.clientWidth,
              }
            }),
          }
        }),
      )
      expect(fits).toHaveLength(25)
      const control = await px(page, '--control-height')
      for (const own of fits) {
        expect(Math.abs(own.width - formBox.width)).toBeLessThanOrEqual(1)
        expect(own.x).toBeGreaterThanOrEqual(formBox.x - 0.5)
        expect(own.legendRight).toBeLessThanOrEqual(own.x + own.width + 0.5)
        expect(own.legendClipped).toBe(false)
        expect(own.boxes).toHaveLength(3)
        for (const box of own.boxes) {
          expect(box.left).toBeGreaterThanOrEqual(own.x - 0.5)
          expect(box.right).toBeLessThanOrEqual(own.x + own.width + 0.5)
          expect(box.height).toBeGreaterThanOrEqual(control - 0.5)
          expect(box.clipped).toBe(false)
        }
      }
      await expect(statement(page, 3).locator('legend')).toContainText(
        LONG_TEXT.slice(0, 40),
      )
      await expect(statement(page, 5).locator('legend')).toContainText(
        LONG_WORD,
      )

      // and the 25 messages wrap inside the fieldset and none is clipped
      const lines = form(page).locator('p', {
        hasText: new RegExp(`^${escape(REQUIRED(lang))}$`),
      })
      await expect(lines).toHaveCount(25)
      const wrapped = await lines.evaluateAll((nodes) =>
        nodes.map((node) => ({
          left: node.getBoundingClientRect().left,
          right: node.getBoundingClientRect().right,
          clipped: node.scrollWidth > node.clientWidth,
          wrap: getComputedStyle(node).overflowWrap,
        })),
      )
      for (const line of wrapped) {
        expect(line.left).toBeGreaterThanOrEqual(0)
        expect(line.right).toBeLessThanOrEqual(width)
        expect(line.clipped).toBe(false)
        expect(line.wrap).toBe('anywhere')
      }
      await expectNoSideScroll(page, `${width} ${lang}`)

      // and Check is full width and not hidden when focused
      const button = sendButton(page, lang)
      await button.focus()
      await expect.poll(() => notHidden(button)).toBe(true)
      const sendBox = (await button.boundingBox())!
      expect(Math.abs(sendBox.width - formBox.width)).toBeLessThanOrEqual(1)
      expect(sendBox.y + sendBox.height).toBeLessThanOrEqual(bar.y + 1)

      // and a touch pointer shows no sticky hover border
      if (phone) {
        expect(await canHover(page)).toBe(false)
        const box = boxOf(page, 4, 'false', lang)
        const border = await box.evaluate(
          (el) => getComputedStyle(el).borderTopColor,
        )
        await box.hover()
        await expect(box).toHaveCSS('border-top-color', border)
      }
    })

    test(`[web-item-true-false/R6-S8] The marks fit ${width} px with 25 statements (${lang})`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      test.setTimeout(120_000)
      // given a wrong result of 25 statements, every answer "False" for a right "True"
      const seeded = await seed(
        page,
        playwright,
        baseURL,
        [trueFalse(manyItem())],
        { width },
      )
      await putAnswer(
        page,
        seeded,
        0,
        Array.from({ length: 25 }, () => 'false'),
      )
      if (lang === 'ru') await chooseLanguage(page, 'ru')

      // when the result is shown
      await openLesson(page, seeded, lang)
      const t = copy(lang)
      await expect(resultWord(page, t.studentLesson.result.wrong)).toBeVisible()
      await settle(page)

      // then every box is marked with its icon inside the column, and the statements and
      // right-answer lines stay inside it, unclamped
      await expect(markIcons(page)).toHaveCount(25)
      await expect(lineOf(page, 5)).toHaveText(right(lang, 'true'))
      const geometry = await fieldsets(page).evaluateAll((nodes) =>
        nodes.map((node) => {
          const own = node.getBoundingClientRect()
          const icon = node
            .querySelector('label [aria-hidden="true"] > svg')!
            .getBoundingClientRect()
          const legend = node.querySelector('legend')!
          const line = node.querySelector('[id] > span[lang] + span[lang]')!
          return {
            iconInside: icon.left >= own.left && icon.right <= own.right + 0.5,
            clipped: legend.scrollWidth > legend.clientWidth,
            overflow: getComputedStyle(line).textOverflow,
          }
        }),
      )
      expect(geometry).toHaveLength(25)
      for (const one of geometry) {
        expect(one.iconInside).toBe(true)
        expect(one.clipped).toBe(false)
        expect(one.overflow).toBe('clip')
      }
      // an inline element has no scroll width: its visible text is compared instead
      const columns = await fieldsets(page).evaluateAll((nodes) =>
        nodes.map((node) => node.getBoundingClientRect().toJSON() as DOMRect),
      )
      const answers = await visibleTextRects(
        fieldsets(page).locator('[id] > span[lang] + span[lang]'),
      )
      expect(answers).toHaveLength(columns.length)
      for (const [at, rects] of answers.entries()) {
        for (const rect of rects) {
          expect(rect.left).toBeGreaterThanOrEqual(columns[at].left)
          expect(rect.right).toBeLessThanOrEqual(columns[at].right + 0.5)
        }
      }
      await expectNoSideScroll(page, `${width} ${lang}`)

      // and Check is full width
      const formBox = (await form(page).boundingBox())!
      const sendBox = (await sendButton(page, lang).boundingBox())!
      expect(Math.abs(sendBox.width - formBox.width)).toBeLessThanOrEqual(1)

      // and the rows of the teacher's results page wrap at 360, with no side scroll
      if (width !== 360) return
      const rows = await openTeacherResults(page, seeded, lang)
      await expect(rows).toHaveCount(25)
      const word = (await page
        .locator('p > span')
        .filter({ hasText: new RegExp(`^${t.studentLesson.result.wrong}$`) })
        .first()
        .boundingBox())!
      const list = page.getByRole('list', {
        name: t.items.trueFalse.result.perStatement,
      })
      const teacher = await list.evaluate((ol) => {
        const own = ol.getBoundingClientRect()
        const lines: { x: number; clipped: boolean }[] = []
        const rowsBox: { x: number; right: number }[] = []
        for (const row of ol.querySelectorAll(':scope > li')) {
          const box = row.getBoundingClientRect()
          rowsBox.push({ x: box.x, right: box.right })
          for (const node of row.querySelectorAll(
            ':scope > div > p, :scope > div > div',
          )) {
            const text = document.createRange()
            text.selectNodeContents(node)
            lines.push({
              x: text.getClientRects()[0].x,
              clipped: node.scrollWidth > node.clientWidth,
            })
          }
        }
        return { own: { x: own.x, right: own.right }, lines, rowsBox }
      })
      // a label, "Your answer" and "Right answer" in each row
      expect(teacher.lines).toHaveLength(75)
      for (const row of teacher.rowsBox) {
        expect(row.x).toBe(teacher.own.x)
        expect(row.right).toBeLessThanOrEqual(teacher.own.right + 0.5)
      }
      for (const line of teacher.lines) {
        // the text of a row starts under the result word, and nothing is clipped
        expect(Math.abs(line.x - word.x)).toBeLessThanOrEqual(1)
        expect(line.clipped).toBe(false)
      }
      await expect(rows.nth(2)).toContainText(LONG_TEXT.slice(0, 40))
      await expect(rows.nth(4)).toContainText(LONG_WORD)
      await expect(rows.nth(4)).toContainText(mine(lang, 'false'))
      await expect(rows.nth(4)).toContainText(right(lang, 'true'))
      await expect(rows.first().locator(':scope > div')).toHaveCSS(
        'overflow-wrap',
        'anywhere',
      )
      await expect(rows.first().locator('div > div')).toHaveCSS(
        'text-overflow',
        'clip',
      )
      await expectNoSideScroll(page, `teacher ${width} ${lang}`)
    })
  }
}

// ---- R6-S1 to R6-S4: the rows against the real marks ----

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-true-false/R6-S1] A correct result has a row for every statement (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given an answer sent with "false", "true" and "not-stated", over the real backend
    const t = copy(lang)
    const texts = results[lang].texts
    const seeded = await seed(
      page,
      playwright,
      baseURL,
      [trueFalse(resultItem(lang))],
      { targetLanguage: lang },
    )
    await putAnswer(page, seeded, 0, ['false', 'true', 'not-stated'])
    if (lang === 'ru') await chooseLanguage(page, 'ru')

    // when the result is read back
    await openLesson(page, seeded, lang, true)
    await expect(resultWord(page, t.studentLesson.result.correct)).toBeVisible()

    // then there is no list, the picked box of each statement is marked correct
    const sent: Code[] = ['false', 'true', 'not-stated']
    await expect(rowsOf(page, lang)).toHaveCount(0)
    for (const [at, code] of sent.entries()) {
      await expectMark(page, boxOf(page, at + 1, code, lang), 'correct')
    }
    await expect(markIcons(page)).toHaveCount(3)
    await expect(
      form(page).getByText(/Right answer|Правильный ответ/),
    ).toHaveCount(0)

    // and the teacher's results page has an ordered list of three rows in the stored order
    const rows = await openTeacherResults(page, seeded, lang)
    await expect(
      page.getByRole('list', { name: t.items.trueFalse.result.perStatement }),
    ).toHaveJSProperty('tagName', 'OL')
    await expect(rows).toHaveCount(3)
    const ok = t.studentLesson.result.correct
    const small = await tokenOf(page, 'width', '--icon-size-small')
    for (const at of [0, 1, 2]) {
      const row = rows.nth(at)
      await expect(row).toHaveText(rowText(ok, texts[at], mine(lang, sent[at])))
      await expect(row.locator('svg')).toHaveCount(1)
      await expect(row.locator('svg')).toHaveCSS('width', small)
      await expect(row.locator('p').first()).toHaveCSS('font-weight', '600')
      // the statement carries the content language
      await expect(row.locator(`span[lang="${lang}"]`)).toHaveText([texts[at]])
      expect(await row.locator('a, button, [tabindex]').count()).toBe(0)
    }
    // and no row has a right-answer line
    await expect(page.getByText(/Right answer|Правильный ответ/)).toHaveCount(0)
  })

  test(`[web-item-true-false/R6-S2] A wrong result marks each statement and gives the right answer under a wrong one (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the answer "true", "true" and "false"
    const t = copy(lang)
    const texts = results[lang].texts
    const seeded = await seed(
      page,
      playwright,
      baseURL,
      [trueFalse(resultItem(lang))],
      { targetLanguage: lang },
    )
    await putAnswer(page, seeded, 0, ['true', 'true', 'false'])
    if (lang === 'ru') await chooseLanguage(page, 'ru')

    // when the result is read back
    await openLesson(page, seeded, lang)
    await expect(resultWord(page, t.studentLesson.result.wrong)).toBeVisible()

    // then there is no list, every statement is marked, a wrong one with its right answer
    await expect(rowsOf(page, lang)).toHaveCount(0)
    await expectMark(page, boxOf(page, 1, 'true', lang), 'wrong')
    await expectMark(page, boxOf(page, 2, 'true', lang), 'correct')
    await expectMark(page, boxOf(page, 3, 'false', lang), 'wrong')
    await expect(markIcons(page)).toHaveCount(3)
    await expect(lineOf(page, 1)).toHaveText(right(lang, 'false'))
    await expect(lineOf(page, 2)).toHaveCount(0)
    await expect(lineOf(page, 3)).toHaveText(right(lang, 'not-stated'))
    await expect(radio(page, 1, 'true', lang)).toHaveAccessibleDescription(
      `${t.studentLesson.result.wrong} ${right(lang, 'false')}`,
    )
    const boxes = (await boxOf(page, 1, 'true', lang).boundingBox())!
    expect((await lineOf(page, 1).boundingBox())!.y).toBeGreaterThanOrEqual(
      boxes.y + boxes.height,
    )
    await expect(lineOf(page, 1)).toHaveCSS(
      'color',
      await tokenOf(page, 'color', '--color-text-muted'),
    )

    // and the teacher's results page shows the same facts as rows
    const rows = await openTeacherResults(page, seeded, lang)
    await expect(rows).toHaveCount(3)
    const bad = t.studentLesson.result.wrong
    const ok = t.studentLesson.result.correct
    await expect(rows.nth(0)).toHaveText(
      rowText(bad, texts[0], mine(lang, 'true'), right(lang, 'false')),
    )
    await expect(rows.nth(1)).toHaveText(
      rowText(ok, texts[1], mine(lang, 'true')),
    )
    await expect(rows.nth(2)).toHaveText(
      rowText(bad, texts[2], mine(lang, 'false'), right(lang, 'not-stated')),
    )

    // and a wrong row has the danger mark, a muted right-answer line, nothing clamped
    const danger = await tokenOf(page, 'color', '--color-danger-text')
    const muted = await tokenOf(page, 'color', '--color-text-muted')
    for (const at of [0, 2]) {
      await expect(rows.nth(at).locator(':scope > span')).toHaveCSS(
        'color',
        danger,
      )
      const line = rows.nth(at).locator('div > div')
      await expect(line).toHaveCount(1)
      await expect(line).toHaveCSS('color', muted)
      await expect(line).toHaveCSS('text-overflow', 'clip')
      expect(
        await line.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true)
    }
    await expect(rows.nth(1).locator('div > div')).toHaveCount(0)
    await expect(rows.nth(1).locator(':scope > span')).not.toHaveCSS(
      'color',
      danger,
    )

    // and the rows are `--space-group` apart, the lines of a row at most `--space-adjacent`
    const group = await px(page, '--space-group')
    const adjacent = await px(page, '--space-adjacent')
    for (const at of [0, 1]) {
      const next = (await rows.nth(at + 1).boundingBox())!
      const own = (await rows.nth(at).boundingBox())!
      expect(
        Math.abs(next.y - (own.y + own.height) - group),
      ).toBeLessThanOrEqual(1)
      const lines = await rows
        .nth(at)
        .locator(':scope > div > p, :scope > div > div')
        .evaluateAll((nodes) =>
          nodes.map((node) => {
            const box = node.getBoundingClientRect()
            return { top: box.top, bottom: box.bottom }
          }),
        )
      for (let index = 1; index < lines.length; index++) {
        expect(
          lines[index].top - lines[index - 1].bottom,
          `row ${at + 1}, line ${index + 1}`,
        ).toBeLessThanOrEqual(adjacent + 0.5)
      }
    }
  })

  test(`[web-item-true-false/R6-S3] A stored null reads No answer and the row keeps its wrong mark (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a stored answer with no pick in statement 1
    const t = copy(lang)
    const texts = results[lang].texts
    const seeded = await seed(
      page,
      playwright,
      baseURL,
      [trueFalse(resultItem(lang))],
      { targetLanguage: lang },
    )
    await putAnswer(page, seeded, 0, [null, 'true', 'not-stated'])
    if (lang === 'ru') await chooseLanguage(page, 'ru')

    // when the result is read back
    await openLesson(page, seeded, lang)
    await expect(resultWord(page, t.studentLesson.result.wrong)).toBeVisible()

    // then the statement is marked at its legend with its right answer, the others are right
    await expect(legendIcon(page, 1)).toHaveCount(1)
    await expect(statement(page, 1).locator(`label ${ICON}`)).toHaveCount(0)
    await expect(statement(page, 1)).toHaveAccessibleDescription(
      `${t.studentLesson.result.wrong} ${right(lang, 'false')}`,
    )
    await expectMark(page, boxOf(page, 2, 'true', lang), 'correct')
    await expectMark(page, boxOf(page, 3, 'not-stated', lang), 'correct')

    // and the teacher's row reads "No answer" and its right answer
    const rows = await openTeacherResults(page, seeded, lang)
    await expect(rows).toHaveCount(3)
    await expect(rows.nth(0)).toHaveText(
      rowText(
        t.studentLesson.result.wrong,
        texts[0],
        t.items.trueFalse.result.noAnswer,
        right(lang, 'false'),
      ),
    )
    await expect(rows.nth(1)).toHaveText(
      rowText(t.studentLesson.result.correct, texts[1], mine(lang, 'true')),
    )
    await expect(rows.nth(2)).toHaveText(
      rowText(
        t.studentLesson.result.correct,
        texts[2],
        mine(lang, 'not-stated'),
      ),
    )
  })
}

test('[web-item-true-false/R6-S4] After a result the picks stay editable, the boxes carry no marks, and a new send replaces the marks', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the wrong result of R6-S2 on the page
  const seeded = await seed(page, playwright, baseURL, [
    trueFalse(resultItem()),
  ])
  await putAnswer(page, seeded, 0, ['true', 'true', 'false'])
  await openLesson(page, seeded)
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expectMark(page, boxOf(page, 1, 'true'), 'wrong')
  const accent = await tokenOf(page, 'color', '--color-accent')

  // when the student changes the pick of statement 1
  await radio(page, 1, 'false').check()

  // then statement 1 has no mark and no right answer, the new box has the usual checked
  // look, the others keep their marks, the line is unchanged and no message shows
  await expect(statement(page, 1).locator(ICON)).toHaveCount(0)
  await expect(lineOf(page, 1)).toHaveCount(0)
  await expect(boxOf(page, 1, 'false')).toHaveCSS('border-top-color', accent)
  await expect(markIcons(page)).toHaveCount(2)
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)
  await expect(form(page).getByText(REQUIRED('en'))).toHaveCount(0)

  // and restoring the pick brings the mark and the line back
  await radio(page, 1, 'true').check()
  await expectMark(page, boxOf(page, 1, 'true'), 'wrong')
  await expect(lineOf(page, 1)).toHaveCount(1)
  await radio(page, 1, 'false').check()

  // and when Check is pressed with the PUT held, the old block is aria-busy
  await radio(page, 3, 'false').check()
  await radio(page, 2, 'true').check()
  const held = await hold(page, ANSWER_PUT, 'PUT')
  await send(page)
  await expect(form(page).locator('div[aria-busy="true"]')).toHaveCount(1)
  await expect(markIcons(page)).toHaveCount(2)
  held.release()
  await held.stop()

  // then the marks follow the new answer
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expectMark(page, boxOf(page, 1, 'false'), 'correct')
  await expect(lineOf(page, 1)).toHaveCount(0)
  await expect(markIcons(page)).toHaveCount(3)
  await expect(form(page).locator('div[aria-busy="true"]')).toHaveCount(0)
})

// ---- R6-S6 and R6-S7: a reload, a changed item ----

test('[web-item-true-false/R6-S6] A reload shows the stored picks and the result, and the View stays editable', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a stored answer "true", nothing, "not-stated"
  const seeded = await seed(page, playwright, baseURL, [
    trueFalse(resultItem()),
  ])
  await putAnswer(page, seeded, 0, ['true', null, 'not-stated'])

  // when the page is shown (a fresh load)
  await openLesson(page, seeded)

  // then "True" of statement 1 and "Not stated" of statement 3 are checked, statement 2 is not
  await expect(radio(page, 1, 'true')).toBeChecked()
  await expect(radio(page, 3, 'not-stated')).toBeChecked()
  await expect(
    statement(page, 2).getByRole('radio', { checked: true }),
  ).toHaveCount(0)
  // and no message or banner shows, nothing is announced for the picks
  await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)
  await expect(form(page).getByRole('alert')).toHaveCount(0)
  expect((await allStatuses(page)).join('')).toBe('')
  // and the result block is as stored, the statements marked with no list
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expect(rowsOf(page)).toHaveCount(0)
  await expectMark(page, boxOf(page, 1, 'true'), 'wrong')
  await expect(legendIcon(page, 2)).toHaveCount(1)
  await expect(lineOf(page, 2)).toHaveText(right('en', 'true'))
  await expectMark(page, boxOf(page, 3, 'not-stated'), 'correct')
  await expect(markIcons(page)).toHaveCount(3)
  // and the View is editable
  await radio(page, 1, 'false').check()
  await expect(radio(page, 1, 'false')).toBeChecked()
  await expect(radio(page, 1, 'true')).not.toBeChecked()
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-true-false/R6-S7] A changed item shows the note and no rows, and the picks that no longer exist are dropped (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a stored answer, then the teacher rewrites statement 2 and switches the setting off
    const t = copy(lang)
    const seeded = await seed(
      page,
      playwright,
      baseURL,
      [trueFalse(resultItem(lang))],
      { targetLanguage: lang },
    )
    // right answers false, true; the third statement keeps a true/false right answer once the
    // teacher switches "not stated" off
    await putAnswer(page, seeded, 0, ['false', 'true', 'not-stated'])
    const edited = withoutNotStated(resultItem(lang))
    edited.statements[1].text = `${edited.statements[1].text} (new)`
    edited.statements[2].answer = 'false'
    await teacherEdit(playwright, baseURL, seeded, 0, edited)
    if (lang === 'ru') await chooseLanguage(page, 'ru')

    // when the page is shown
    await openLesson(page, seeded, lang)

    // then the neutral note shows above the item line and no rows are drawn
    const note = form(page).getByText(t.studentLesson.itemChanged)
    await expect(note).toBeVisible()
    const line = resultWord(page, t.studentLesson.result.correct)
    await expect(line).toBeVisible()
    expect((await note.boundingBox())!.y).toBeLessThan(
      (await line.boundingBox())!.y,
    )
    await expect(rowsOf(page, lang)).toHaveCount(0)
    await expect(markIcons(page)).toHaveCount(0)
    await expect(
      form(page).getByText(/Right answer|Правильный ответ/),
    ).toHaveCount(0)

    // and the picks that are still offered are checked, the dropped "not-stated" is not
    await expect(radio(page, 1, 'false', lang)).toBeChecked()
    await expect(radio(page, 2, 'true', lang)).toBeChecked()
    await expect(statement(page, 3).getByRole('radio')).toHaveCount(2)
    await expect(
      statement(page, 3).getByRole('radio', { checked: true }),
    ).toHaveCount(0)
    // and no message shows until Check
    await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)
    await expect(form(page).getByRole('alert')).toHaveCount(0)
  })
}

// ---- R6-S10: the mark's description ----

test('[web-item-true-false/R6-S10] The mark is described, follows the arrow keys, gives way to a refused statement and stays readable when locked', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given statement 1 picked and wrong and statement 2 stored as `null` and wrong
  const seeded = await seed(page, playwright, baseURL, [
    trueFalse(resultItem()),
  ])
  await putAnswer(page, seeded, 0, ['true', null, 'not-stated'])
  await openLesson(page, seeded)
  const { result } = en.studentLesson
  const line = (code: Code) => `${result.wrong} ${right('en', code)}`

  // then each mark is described where it stands, with the names unchanged and no invalid
  await expect(radio(page, 1, 'true')).toHaveAccessibleDescription(
    line('false'),
  )
  await expect(statement(page, 2)).toHaveAccessibleDescription(line('true'))
  await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)
  await expect(markIcons(page)).toHaveCount(3)

  // and an arrow key removes the mark and the key back restores it, with focus on the radio
  await radio(page, 1, 'true').focus()
  await page.keyboard.press('ArrowDown')
  await expect(radio(page, 1, 'false')).toBeFocused()
  await expect(statement(page, 1).locator(ICON)).toHaveCount(0)
  await page.keyboard.press('ArrowUp')
  await expect(radio(page, 1, 'true')).toBeFocused()
  await expect(boxOf(page, 1, 'true').locator(ICON)).toHaveCount(1)

  // and a refused send shows statement 2 its message and no mark, statement 1 keeps its mark
  await send(page)
  await expect(form(page).getByText(REQUIRED('en'))).toBeVisible()
  await expect(statement(page, 2).locator(ICON)).toHaveCount(0)
  await expect(boxOf(page, 1, 'true').locator(ICON)).toHaveCount(1)

  // and locked, the boxes are dimmed whole and keep their mark, the legend icon and the
  // right answers are not dimmed
  await lockAnswers(page)
  await page.reload()
  await expect(form(page).getByText(en.studentLesson.locked)).toBeVisible()
  const opacity = await tokenOf(page, 'opacity', '--opacity-disabled')
  for (const box of await fieldsets(page).locator('label').all()) {
    await expect(box).toHaveCSS('opacity', opacity)
  }
  await expectMark(page, boxOf(page, 1, 'true'), 'wrong')
  for (const element of [
    legendIcon(page, 2),
    lineOf(page, 1),
    lineOf(page, 2),
  ]) {
    expect(
      await element.evaluate((node) => {
        let dim = 1
        for (let at: Element | null = node; at; at = at.parentElement) {
          dim *= Number(getComputedStyle(at).opacity)
        }
        return dim
      }),
    ).toBe(1)
  }
})

test('[web-item-true-false/R6-S10] A statement with a 400 shows its message and no mark', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given both picks stored, statement 1 wrong and statement 2 right
  const seeded = await seed(page, playwright, baseURL, [
    trueFalse(resultItem()),
  ])
  await putAnswer(page, seeded, 0, ['true', 'true', 'not-stated'])
  await openLesson(page, seeded)
  await page.route(ANSWER_PUT, (route) =>
    route.fulfill({
      status: 400,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        status: 400,
        code: 'VALIDATION_FAILED',
        errors: [{ field: 'answer[0]', code: 'INVALID_FORMAT' }],
      }),
    }),
  )

  // when Check is pressed with every statement unchanged
  await send(page)

  // then statement 1 shows its message and no mark, statement 2 keeps its mark
  await expect(form(page).getByText(INVALID('en'))).toBeVisible()
  await expect(statement(page, 1).locator(ICON)).toHaveCount(0)
  await expect(lineOf(page, 1)).toHaveCount(0)
  await expect(boxOf(page, 2, 'true').locator(ICON)).toHaveCount(1)
})

// ---- R6-S9: the teacher's results page ----

for (const width of [1280, 360]) {
  for (const lang of ['en', 'ru'] as const) {
    test(`[web-item-true-false/R6-S9] The teacher's results page shows the same rows with no content language (${width} in ${lang})`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      // given a student's wrong answer to the item, in a course with no target language
      const texts = results.en.texts
      const seeded = await seed(
        page,
        playwright,
        baseURL,
        [trueFalse(resultItem())],
        { width, targetLanguage: null },
      )
      await putAnswer(page, seeded, 0, [null, 'true', 'true'])

      // when the teacher opens the results page of the lesson, the course read failed
      await page.context().clearCookies()
      await loginInUi(page, seeded.teacher, /\/teacher$/)
      if (lang === 'ru') await chooseLanguage(page, 'ru')
      await page.route(`**/api/teacher/courses/${seeded.courseId}`, (route) =>
        route.fulfill({
          status: 500,
          contentType: 'application/problem+json',
          body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
        }),
      )
      await page.goto(
        `/teacher/courses/${seeded.courseId}/students/${seeded.studentId}/lessons/${seeded.lessons[0].id}`,
      )
      const t = copy(lang)
      const list = page.getByRole('list', {
        name: t.items.trueFalse.result.perStatement,
      })
      await expect(list).toBeVisible()

      // then the rows are those of the student's page: marks with hidden words, the statement,
      // "Your answer" or "No answer", "Right answer" for a wrong statement
      const rows = list.getByRole('listitem')
      await expect(rows).toHaveCount(3)
      const bad = t.studentLesson.result.wrong
      await expect(rows.nth(0)).toHaveText(
        rowText(
          bad,
          texts[0],
          t.items.trueFalse.result.noAnswer,
          right(lang, 'false'),
        ),
      )
      await expect(rows.nth(1)).toHaveText(
        rowText(t.studentLesson.result.correct, texts[1], mine(lang, 'true')),
      )
      await expect(rows.nth(2)).toHaveText(
        rowText(bad, texts[2], mine(lang, 'true'), right(lang, 'not-stated')),
      )
      // and the texts carry no lang attribute, since the course read failed
      await expect(list.locator('[lang]')).toHaveCount(0)
      await expectNoSideScroll(page, `results ${width} ${lang}`)
    })
  }
}

test('[web-item-true-false/R6-S9] With the course language "en" the texts of the teacher page carry it', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(
    page,
    playwright,
    baseURL,
    [trueFalse(resultItem())],
    { width: 1280, targetLanguage: 'en' },
  )
  await putAnswer(page, seeded, 0, ['true', 'true', 'false'])
  await page.context().clearCookies()
  await loginInUi(page, seeded.teacher, /\/teacher$/)
  await page.goto(
    `/teacher/courses/${seeded.courseId}/students/${seeded.studentId}/lessons/${seeded.lessons[0].id}`,
  )
  const list = page.getByRole('list', {
    name: en.items.trueFalse.result.perStatement,
  })
  await expect(list).toBeVisible()
  await expect(list.getByRole('listitem')).toHaveCount(3)
  await expect(list.locator('span[lang="en"]')).toHaveText(results.en.texts)
})
