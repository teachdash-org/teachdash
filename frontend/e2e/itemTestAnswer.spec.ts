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
  type SeedItem,
  type Seeded,
} from './studentSetup'

// The Multiple choice item on the student lesson page (web-item-test R5 and R6) against the
// real backend: a teacher builds the course through the API and the page is logged in as the
// assigned student. A run is 1280 CSS px wide on desktop-chromium and 360 on the phones, and a
// test that is for a width says so in its title. The hover rules apply only under
// `@media (hover: hover)`, which the phone projects do not match, so a hover line runs where
// the test says so. A held request is only delayed: the backend answers every request.

type Lang = 'en' | 'ru'
const copy = (lang: Lang) => (lang === 'ru' ? ru : en)

let phone = false
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  phone = testInfo.project.name !== 'desktop-chromium'
})
const runWidth = () => (phone ? 360 : 1280)

// ---- The content ----

type Option = { text: string; correct: boolean }
type Question = { text: string; multiple: boolean; options: Option[] }
type Payload = { questions: Question[] }

const option = (text: string, correct = false): Option => ({ text, correct })

// The words of the item in the content language: the same item in English and in Russian.
const words = {
  en: {
    q1: 'Which word is a verb?',
    run: 'run',
    table: 'table',
    blue1: 'blue',
    q2: 'Pick the colours',
    red: 'red',
    dog: 'dog',
    blue2: 'blue',
    q3: 'Say hello',
    hi: 'hi',
    bye: 'bye',
  },
  ru: {
    q1: 'Какое слово — глагол?',
    run: 'бежать',
    table: 'стол',
    blue1: 'синий',
    q2: 'Выберите цвета',
    red: 'красный',
    dog: 'собака',
    blue2: 'синий',
    q3: 'Скажите привет',
    hi: 'привет',
    bye: 'пока',
  },
}

// Question 1 a radio ("run" is right), question 2 a checkbox question ("red" and "blue" are
// right), question 3 a radio question with no correct option (right only with nothing chosen).
function itemOf(lang: Lang = 'en'): Payload {
  const w = words[lang]
  return {
    questions: [
      {
        text: w.q1,
        multiple: false,
        options: [option(w.run, true), option(w.table), option(w.blue1)],
      },
      {
        text: w.q2,
        multiple: true,
        options: [option(w.red, true), option(w.dog), option(w.blue2, true)],
      },
      {
        text: w.q3,
        multiple: false,
        options: [option(w.hi), option(w.bye)],
      },
    ],
  }
}

const testItem = (payload: Payload): SeedItem => ({
  type: 'test',
  title: null,
  payload,
})

// The item of R5-S5: question 2 is a checkbox question with one right option, so the teacher
// can turn "Several answers are correct" off.
function severalItem(lang: Lang = 'en'): Payload {
  const base = itemOf(lang)
  base.questions[1].options[2].correct = false
  return base
}

// 25 questions of two options of 100 letters each, the first right; `several` as given.
const LETTERS = 100
function longItem(multiple: boolean): Payload {
  const questions: Question[] = []
  for (let number = 1; number <= 25; number++) {
    questions.push({
      text: `Question ${number}`,
      multiple,
      options: [option('a'.repeat(LETTERS), true), option('b'.repeat(LETTERS))],
    })
  }
  return { questions }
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

const form = (page: Page, index = 0) => page.locator('form').nth(index)
const fieldsets = (page: Page) => form(page).locator('fieldset')
const question = (page: Page, number: number) => fieldsets(page).nth(number - 1)
// An option of a question by its text (a radio or a checkbox, named by its label).
const pick = (page: Page, number: number, text: string) =>
  question(page, number).getByLabel(text, { exact: true })
const rowOf = (page: Page, number: number, text: string) =>
  question(page, number)
    .locator('label')
    .filter({ hasText: new RegExp(`^${escape(text)}$`) })
const sendButton = (page: Page, lang: Lang = 'en') =>
  form(page).getByRole('button', {
    name: copy(lang).studentLesson.check,
    exact: true,
  })
const clearButton = (page: Page, number: number, lang: Lang = 'en') =>
  question(page, number).getByRole('button', {
    name: copy(lang).items.test.view.clear,
    exact: true,
  })
// The result line of the item ("Not correct"), not the hidden words of the rows.
const resultWord = (page: Page, text: string) =>
  form(page)
    .locator('p > span')
    .filter({ hasText: new RegExp(`^${text}$`) })
const rowsOf = (page: Page, lang: Lang = 'en') =>
  form(page).getByRole('list', {
    name: copy(lang).items.test.result.perQuestion,
  })

// The mark icons of the form; the result line has its own icon.
const ICON = '[aria-hidden="true"] > svg'
const markIcons = (page: Page) => form(page).locator(ICON)
const legendIcon = (page: Page, number: number) =>
  question(page, number).locator(`legend ${ICON}`)
// The right-answer line of a unit, under its options.
const lineOf = (page: Page, number: number) =>
  question(page, number).locator('[id] > span[lang] + span[lang]')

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
    .getByRole('list', { name: copy(lang).items.test.result.perQuestion })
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

const canHover = (page: Page) =>
  page.evaluate(() => matchMedia('(hover: hover)').matches)

// The inline start of the element's first text, in CSS px.
const textStart = (locator: Locator) =>
  locator.evaluate((node) => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
    let text = walker.nextNode()
    while (text && !text.textContent?.trim()) text = walker.nextNode()
    const range = document.createRange()
    range.selectNodeContents(text!)
    return range.getClientRects()[0].left
  })

// Switches the border and fill transition off (reduced motion), so that a colour read after a
// hover is the settled one and not the start of the transition.
async function withoutTransitions(page: Page, row: Locator) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(row).toHaveCSS('transition-duration', '0s')
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// A row's text: the parts in order, with any space between (the hidden word and the lines of a
// row have none).
const rowText = (...parts: string[]) =>
  new RegExp(`^${parts.map(escape).join('\\s*')}$`)
const sentence = (template: string, answer: string) =>
  template.replace('{{answer}}', answer)

// ---- R5-S3: Check ----

test('[web-item-test/R5-S3] Send sends the picks of every question, [] for an unanswered one, with no client check', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a test item of three questions over the real backend and a log of the requests
  const seeded = await seed(page, playwright, baseURL, [testItem(itemOf())])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)

  // when the student presses Check with nothing picked
  await send(page)

  // then a request is sent with an empty list for each question, and the result shows
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  expect(bodies).toEqual([{ answer: [[], [], []] }])
  await expect(rowsOf(page)).toHaveCount(0)
  for (const number of [1, 2, 3]) {
    await expect(legendIcon(page, number)).toHaveCount(1)
  }
  await expect(markIcons(page)).toHaveCount(3)

  // and when "run", "red" and "blue" are picked and Check is pressed again
  await pick(page, 1, 'run').check()
  await pick(page, 2, 'red').check()
  await pick(page, 2, 'blue').check()
  await send(page)

  // then the body is the picks as option indexes of the stored order, and the item is right
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()
  expect(bodies).toEqual([
    { answer: [[], [], []] },
    { answer: [[0], [0, 2], []] },
  ])

  // and the backend stored that array, not a null or an undefined one
  const stored = await page.request.get(
    `/api/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/answers`,
    { headers: { Accept: ACCEPT } },
  )
  const answers = (await stored.json()) as { itemId: string; answer: unknown }[]
  expect(
    answers.find((one) => one.itemId === seeded.lessons[0].itemIds[0])?.answer,
  ).toEqual([[0], [0, 2], []])
})

// ---- R5-S4: busy and held ----

test('[web-item-test/R5-S4] While busy every question is disabled, Send reads Sending, and focus comes back', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the item with a result on the page, a pick made in each question
  const seeded = await seed(page, playwright, baseURL, [testItem(itemOf())])
  await openLesson(page, seeded)
  await pick(page, 1, 'run').check()
  await pick(page, 2, 'red').check()
  await pick(page, 3, 'hi').check()
  await send(page)
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  const idle = (await sendButton(page).boundingBox())!
  const opacity = await tokenOf(page, 'opacity', '--opacity-disabled')
  const hovers = await canHover(page)
  if (hovers) await withoutTransitions(page, rowOf(page, 1, 'table'))
  const edge = await rowOf(page, 1, 'table').evaluate(
    (el) => getComputedStyle(el).borderTopColor,
  )
  const strong = await page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.borderStyle = 'solid'
    probe.style.borderWidth = 'var(--border-width-strong)'
    document.body.append(probe)
    const value = getComputedStyle(probe).borderTopWidth
    probe.remove()
    return value
  })

  // when the focus is on an option and the form is submitted with the PUT held
  const held = await hold(page, ANSWER_PUT, 'PUT')
  await pick(page, 2, 'blue').check()
  await pick(page, 2, 'blue').focus()
  await form(page).evaluate((node) => (node as HTMLFormElement).requestSubmit())

  // then every question is a natively disabled fieldset with its Clear choice
  await expect(fieldsets(page)).toHaveCount(3)
  for (const number of [1, 2, 3]) {
    await expect(question(page, number)).toHaveJSProperty('disabled', true)
  }
  await expect(clearButton(page, 1)).toBeDisabled()
  await expect(clearButton(page, 3)).toBeDisabled()
  // and its rows are dimmed with the not-allowed cursor, the checked look kept, no hover change
  for (const number of [1, 2, 3]) {
    for (const row of await question(page, number).locator('label').all()) {
      await expect(row).toHaveCSS('opacity', opacity)
      await expect(row).toHaveCSS('cursor', 'not-allowed')
      await expect(row.locator('input')).toBeDisabled()
      // the row alone is dimmed, the box not a second time
      await expect(row.locator('input')).toHaveCSS('opacity', '1')
    }
  }
  await expect(rowOf(page, 1, 'run')).toHaveCSS('border-top-width', strong)
  // a marked row is dimmed whole and keeps its mark
  await expect(rowOf(page, 1, 'run').locator(ICON)).toHaveCount(1)
  await expect(rowOf(page, 1, 'run')).toHaveCSS(
    'border-top-color',
    await tokenOf(page, 'color', '--color-success-text'),
  )
  if (hovers) {
    await rowOf(page, 1, 'table').hover({ force: true })
    await expect(rowOf(page, 1, 'table')).toHaveCSS('border-top-color', edge)
  }
  // and Check is disabled, reads "Checking…" at its kept width
  const sending = page.getByRole('button', { name: en.studentLesson.checking })
  await expect(sending).toBeDisabled()
  expect(Math.round((await sending.boundingBox())!.width)).toBe(
    Math.round(idle.width),
  )
  // and the old result block is aria-busy and not dimmed
  const block = form(page).locator('div[aria-busy="true"]')
  await expect(block).toHaveCount(1)
  await expect(block).toHaveCSS('opacity', '1')
  await expect(block).toContainText(en.studentLesson.result.wrong)

  // and after the request focus returns to the option that had it
  held.release()
  await held.stop()
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expect(form(page).locator('div[aria-busy="true"]')).toHaveCount(0)
  await expect(question(page, 2)).toHaveJSProperty('disabled', false)
  await expect(pick(page, 2, 'blue')).toBeFocused()

  // and a send from Check itself brings focus back to Check
  const again = await hold(page, ANSWER_PUT, 'PUT')
  await send(page)
  await expect(sending).toBeDisabled()
  again.release()
  await again.stop()
  await expect(sendButton(page)).toBeFocused()
})

test('[web-item-test/R5-S4] The stored answers fail to load, so the questions and Send are held with no busy label', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [testItem(itemOf())])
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
    await expect(question(page, number)).toHaveJSProperty('disabled', true)
  }
  await expect(sendButton(page)).toBeDisabled()
  await expect(
    page.getByRole('button', { name: en.studentLesson.checking }),
  ).toHaveCount(0)
})

// ---- R5-S5: a 400 at a question ----

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-test/R5-S5] A 400 at a question marks its fieldset, shows its message and puts focus on it (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a loaded page, and then the teacher turns "Several answers are correct" off in
    // question 2
    const w = words[lang]
    const seeded = await seed(
      page,
      playwright,
      baseURL,
      [testItem(severalItem(lang))],
      { targetLanguage: lang },
    )
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang)
    const edited = severalItem(lang)
    edited.questions[1].multiple = false
    await teacherEdit(playwright, baseURL, seeded, 0, edited)
    const t = copy(lang)

    // when the student picks two options in question 2, one in the others, and clicks Check
    await pick(page, 1, w.run).check()
    await pick(page, 2, w.red).check()
    await pick(page, 2, w.blue2).check()
    await pick(page, 3, w.hi).check()
    await sendButton(page, lang).click()

    // then only question 2 is marked
    const marked = question(page, 2)
    await expect(marked).toHaveAttribute('aria-invalid', 'true')
    await expect(marked).toHaveAttribute('tabindex', '-1')
    await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(1)
    // and its aria-describedby names its hint and its message
    const ids = (await marked.getAttribute('aria-describedby'))!.split(' ')
    expect(ids).toHaveLength(2)
    const message = marked.locator(`[id="${ids[1]}"]`)
    await expect(message).toHaveText(t.items.test.unitErrors.invalid)
    await expect(marked.locator(`[id="${ids[0]}"]`)).toHaveText(
      t.items.test.view.hintMany,
    )
    // and the message stands under the options, inside the fieldset, with an alert icon in
    // the danger colour, and has no role alert
    await expect(message.locator('svg')).toHaveCount(1)
    await expect(message).toHaveCSS(
      'color',
      await tokenOf(page, 'color', '--color-danger-text'),
    )
    await expect(marked.getByRole('alert')).toHaveCount(0)
    const lastRow = (await rowOf(page, 2, w.blue2).boundingBox())!
    expect((await message.boundingBox())!.y).toBeGreaterThanOrEqual(
      lastRow.y + lastRow.height,
    )
    // and its text starts where the text of the option rows starts, idle and checked
    const messageStart = await textStart(message)
    for (const text of [w.dog, w.red]) {
      const optionStart = await textStart(rowOf(page, 2, text))
      expect(
        Math.abs(messageStart - optionStart),
        `message text at ${messageStart}px, "${text}" at ${optionStart}px`,
      ).toBeLessThanOrEqual(1)
    }

    // and focus is on that fieldset
    await expect(marked).toBeFocused()

    // and the option rows have no danger border, the picks stay and no banner is shown
    const control = await tokenOf(
      page,
      'border-top-color',
      '--color-control-border',
    )
    await expect(rowOf(page, 2, w.dog)).toHaveCSS('border-top-color', control)
    await expect(pick(page, 2, w.red)).toBeChecked()
    await expect(pick(page, 2, w.blue2)).toBeChecked()
    await expect(pick(page, 1, w.run)).toBeChecked()
    await expect(pick(page, 3, w.hi)).toBeChecked()
    await expect(
      form(page).getByText(t.studentLesson.answerInvalid),
    ).toHaveCount(0)
    await expect(
      form(page).getByRole('button', { name: t.studentLesson.reload }),
    ).toHaveCount(0)
  })
}

// ---- R5-S7: a 400 at the answer and the other failures ----

test('[web-item-test/R5-S7] A 400 at the answer is the frame banner with Reload, and no question is marked', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a loaded page, and then the teacher adds a question
  const seeded = await seed(page, playwright, baseURL, [testItem(itemOf())])
  await openLesson(page, seeded)
  const grown = itemOf()
  grown.questions.push({
    text: 'A new question',
    multiple: false,
    options: [option('yes', true), option('no')],
  })
  await teacherEdit(playwright, baseURL, seeded, 0, grown)

  // when the student picks and presses Check
  await pick(page, 1, 'run').check()
  await send(page)

  // then the item-changed banner with Reload shows, no fieldset is marked and no message
  await expect(
    form(page).getByText(en.studentLesson.answerInvalid),
  ).toBeVisible()
  await expect(
    form(page).getByRole('button', { name: en.studentLesson.reload }),
  ).toBeVisible()
  await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)
  await expect(
    form(page).getByText(en.items.test.unitErrors.invalid),
  ).toHaveCount(0)
  // and the picks stay
  await expect(pick(page, 1, 'run')).toBeChecked()
  await expect(fieldsets(page)).toHaveCount(3)

  // and Reload reads the item again, with the new question
  await form(page)
    .getByRole('button', { name: en.studentLesson.reload })
    .click()
  await expect(fieldsets(page)).toHaveCount(4)
})

test('[web-item-test/R5-S7] A missing item, a locked answer, a too large body and a network error are the frame banners', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [testItem(itemOf())])
  await openLesson(page, seeded)
  await pick(page, 1, 'table').check()
  await pick(page, 2, 'dog').check()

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
    await expect(pick(page, 1, 'table')).toBeChecked()
    await expect(pick(page, 2, 'dog')).toBeChecked()
    await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)
    await expect(
      form(page).getByText(en.items.test.unitErrors.invalid),
    ).toHaveCount(0)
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
  await expect(pick(page, 1, 'table')).toBeChecked()
  await expect(pick(page, 2, 'dog')).toBeChecked()
  await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)
  await expect(sendButton(page)).toHaveCount(0)
  await expect(
    line.locator('xpath=ancestor::*[@tabindex="-1"][1]'),
  ).toBeFocused()
})

// ---- R5-S8: Enter ----

test('[web-item-test/R5-S8] Enter on a radio and on a checkbox submits the form natively', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the lesson page with a pick in the radio question and in the checkbox question
  const seeded = await seed(page, playwright, baseURL, [testItem(itemOf())])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)
  await pick(page, 1, 'run').check()

  // when the radio has focus and Enter is pressed
  await pick(page, 1, 'run').focus()
  await page.keyboard.press('Enter')

  // then the form is sent with the picks as they stand, and a result line appears
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  expect(bodies).toEqual([{ answer: [[0], [], []] }])

  // and the same for a checkbox
  await pick(page, 2, 'red').check()
  await pick(page, 2, 'red').focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => bodies.length).toBe(2)
  expect(bodies[1]).toEqual({ answer: [[0], [0], []] })
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  // and the keys stay native: Space on the focused checkbox toggles it and sends nothing
  await expect(question(page, 2)).toHaveJSProperty('disabled', false)
  await pick(page, 2, 'red').focus()
  await page.keyboard.press('Space')
  await expect(pick(page, 2, 'red')).not.toBeChecked()
  // and ArrowDown on the checked radio moves the pick to the next option, natively
  await pick(page, 1, 'run').focus()
  await page.keyboard.press('ArrowDown')
  await expect(pick(page, 1, 'table')).toBeChecked()
  await expect(pick(page, 1, 'run')).not.toBeChecked()
  // neither key sent anything: the one request that follows is the awaited Check, with both changes
  await send(page)
  await expect.poll(() => bodies.length).toBe(3)
  expect(bodies).toEqual([
    { answer: [[0], [], []] },
    { answer: [[0], [0], []] },
    { answer: [[1], [], []] },
  ])
})

// ---- R5-S10: Clear choice ----

test('[web-item-test/R5-S10] Clear choice clears a radio question, stays after a reload, and is right for a question with no correct option', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given an item whose question 3 has no correct option
  const seeded = await seed(page, playwright, baseURL, [testItem(itemOf())])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)

  // when nothing is picked then each radio question has a disabled Clear choice, the
  // checkbox question has none
  await expect(clearButton(page, 1)).toBeDisabled()
  await expect(clearButton(page, 3)).toBeDisabled()
  await expect(clearButton(page, 1)).toHaveAttribute('type', 'button')
  await expect(question(page, 2).getByRole('button')).toHaveCount(0)

  // and a pick enables the button of its question only; pressing it clears that question
  await pick(page, 1, 'table').check()
  await pick(page, 2, 'red').check()
  await expect(clearButton(page, 1)).toBeEnabled()
  await expect(clearButton(page, 3)).toBeDisabled()
  await clearButton(page, 1).click()
  for (const text of ['run', 'table', 'blue']) {
    await expect(pick(page, 1, text)).not.toBeChecked()
  }
  await expect(clearButton(page, 1)).toBeDisabled()
  await expect(pick(page, 2, 'red')).toBeChecked()
  await expect(pick(page, 1, 'run')).toBeFocused()

  // and the button stands inside the Tab order after the radio group, before the next fieldset
  await pick(page, 1, 'run').check()
  await pick(page, 1, 'run').focus()
  await page.keyboard.press(tabKey(browserName))
  await expect(clearButton(page, 1)).toBeFocused()

  // and its place: at least the control height, `--space-inline` below the last option,
  // `--space-section` above the next question, and its focus ring clear of both
  const box = (await clearButton(page, 1).boundingBox())!
  const last = (await rowOf(page, 1, 'blue').boundingBox())!
  const next = (await question(page, 2).boundingBox())!
  expect(box.height).toBeGreaterThanOrEqual(
    (await px(page, '--control-height')) - 0.5,
  )
  const inline = await px(page, '--space-inline')
  expect(Math.abs(box.y - (last.y + last.height) - inline)).toBeLessThanOrEqual(
    1,
  )
  const section = await px(page, '--space-section')
  expect(next.y - (box.y + box.height)).toBeGreaterThanOrEqual(section - 1)
  const ring = await clearButton(page, 1).evaluate((el) => {
    const style = getComputedStyle(el)
    return {
      style: style.outlineStyle,
      width: parseFloat(style.outlineWidth),
      offset: parseFloat(style.outlineOffset),
    }
  })
  expect(ring.style).not.toBe('none')
  expect(ring.width + ring.offset).toBeLessThanOrEqual(inline)
  await page.keyboard.press(tabKey(browserName))
  await expect(question(page, 2).locator('input').first()).toBeFocused()
  await clearButton(page, 1).click()
  expect(bodies).toHaveLength(0)

  // when a pick of question 3 is sent, then cleared and sent again
  await pick(page, 1, 'run').check()
  await pick(page, 2, 'red').check()
  await pick(page, 2, 'blue').check()
  await pick(page, 3, 'hi').check()
  await send(page)
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expect(pick(page, 3, 'hi')).toHaveAccessibleDescription(
    `${en.studentLesson.result.wrong} ${en.items.test.result.rightAnswerNone}`,
  )
  // and Clear choice stands `--space-inline` below the right-answer line
  const under = (await lineOf(page, 3).locator('..').boundingBox())!
  const button = (await clearButton(page, 3).boundingBox())!
  expect(
    Math.abs(button.y - (under.y + under.height) - inline),
  ).toBeLessThanOrEqual(1)
  await clearButton(page, 3).click()
  await expect(pick(page, 3, 'hi')).not.toBeChecked()
  await send(page)

  // then [] is the right answer of that question and the item is right
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()
  expect(bodies).toEqual([
    { answer: [[0], [0, 2], [0]] },
    { answer: [[0], [0, 2], []] },
  ])

  // and after a reload the stored picks are checked and Clear choice is enabled
  await page.reload()
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()
  await expect(form(page).locator('button[type="submit"]')).toHaveCount(0)
  await expect(pick(page, 1, 'run')).toBeChecked()
  await expect(clearButton(page, 1)).toBeEnabled()
  await expect(clearButton(page, 3)).toBeDisabled()
})

// ---- R6-S1 to R6-S3: the rows against the real marks ----

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-test/R6-S1] A correct result has a row for every question (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given an answer sent with the right picks, over the real backend
    const w = words[lang]
    const t = copy(lang)
    const seeded = await seed(
      page,
      playwright,
      baseURL,
      [testItem(itemOf(lang))],
      { targetLanguage: lang },
    )
    await putAnswer(page, seeded, 0, [[0], [0, 2], []])
    if (lang === 'ru') await chooseLanguage(page, 'ru')

    // when the result is read back
    await openLesson(page, seeded, lang, true)
    await expect(resultWord(page, t.studentLesson.result.correct)).toBeVisible()

    // then there is no list, "run" is marked on its row and the two others at their legends
    await expect(rowsOf(page, lang)).toHaveCount(0)
    await expectMark(page, rowOf(page, 1, w.run), 'correct')
    await expect(legendIcon(page, 2)).toHaveCount(1)
    await expect(legendIcon(page, 3)).toHaveCount(1)
    await expect(markIcons(page)).toHaveCount(3)
    const control = await tokenOf(page, 'color', '--color-control-border')
    await page.mouse.move(0, 0)
    await expect(rowOf(page, 1, w.table)).toHaveCSS('border-top-color', control)
    await expect(
      form(page).getByText(/Right answer|Правильный ответ/),
    ).toHaveCount(0)

    // and the teacher's results page has an ordered list of three rows, a right mark, the
    // question and the answer each
    const rows = await openTeacherResults(page, seeded, lang)
    await expect(rows).toHaveCount(3)
    await expect(
      page.getByRole('list', { name: t.items.test.result.perQuestion }),
    ).toHaveJSProperty('tagName', 'OL')
    const ok = t.studentLesson.result.correct
    const mine = (text: string) =>
      sentence(t.items.test.result.yourAnswer, text)
    const joined =
      lang === 'ru' ? `${w.red} и ${w.blue2}` : `${w.red} and ${w.blue2}`
    await expect(rows.nth(0)).toHaveText(rowText(ok, w.q1, mine(w.run)))
    await expect(rows.nth(1)).toHaveText(rowText(ok, w.q2, mine(joined)))
    await expect(rows.nth(2)).toHaveText(
      rowText(ok, w.q3, t.items.test.result.noAnswer),
    )
    for (const at of [0, 1, 2]) {
      await expect(rows.nth(at).locator('svg')).toHaveCount(1)
      await expect(rows.nth(at).locator('p').first()).toHaveCSS(
        'font-weight',
        '600',
      )
    }
    // and no row has a right-answer line
    await expect(page.getByText(/Right answer|Правильный ответ/)).toHaveCount(0)
    // and the texts carry the content language
    await expect(rows.nth(0).locator(`span[lang="${lang}"]`)).toHaveText([
      w.q1,
      w.run,
    ])
  })

  test(`[web-item-test/R6-S2] A wrong result marks each question and gives the right options under a wrong one (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the answer "table", "red", nothing
    const w = words[lang]
    const t = copy(lang)
    const seeded = await seed(
      page,
      playwright,
      baseURL,
      [testItem(itemOf(lang))],
      { targetLanguage: lang },
    )
    await putAnswer(page, seeded, 0, [[1], [0], []])
    if (lang === 'ru') await chooseLanguage(page, 'ru')

    // when the result is read back
    await openLesson(page, seeded, lang)
    await expect(resultWord(page, t.studentLesson.result.wrong)).toBeVisible()

    // then there is no list, "table" is marked wrong and question 2 at its legend, each with
    // its right answer under the options; question 3 is right
    await expect(rowsOf(page, lang)).toHaveCount(0)
    await expectMark(page, rowOf(page, 1, w.table), 'wrong')
    await expect(rowOf(page, 1, w.run).locator(ICON)).toHaveCount(0)
    await expect(legendIcon(page, 2)).toHaveCount(1)
    await expect(legendIcon(page, 3)).toHaveCount(1)
    await expect(markIcons(page)).toHaveCount(3)
    const listed =
      lang === 'ru' ? `${w.red} и ${w.blue2}` : `${w.red} and ${w.blue2}`
    const line = (answer: string) =>
      sentence(t.items.test.result.rightAnswer, answer)
    await expect(lineOf(page, 1)).toHaveText(line(w.run))
    await expect(lineOf(page, 2)).toHaveText(line(listed))
    await expect(lineOf(page, 3)).toHaveCount(0)
    await expect(lineOf(page, 1)).toHaveAttribute('lang', lang)
    await expect(lineOf(page, 1).locator('[lang]')).toHaveAttribute(
      'lang',
      lang,
    )
    await expect(pick(page, 1, w.table)).toHaveAccessibleDescription(
      `${t.studentLesson.result.wrong} ${line(w.run)}`,
    )
    const resting = await tokenOf(page, 'color', '--color-control-border')
    for (const text of [w.red, w.blue2]) {
      await expect(rowOf(page, 2, text).locator(ICON)).toHaveCount(0)
    }
    await page.mouse.move(0, 0)
    await expect(rowOf(page, 2, w.blue2)).toHaveCSS('border-top-color', resting)
    await expect(rowOf(page, 2, w.red)).toHaveCSS(
      'border-top-color',
      await tokenOf(page, 'color', '--color-accent'),
    )
    const under = (await rowOf(page, 1, w.blue1).boundingBox())!
    expect((await lineOf(page, 1).boundingBox())!.y).toBeGreaterThanOrEqual(
      under.y + under.height,
    )
    for (const number of [1, 2]) {
      await expect(lineOf(page, number)).toHaveCSS(
        'color',
        await tokenOf(page, 'color', '--color-text-muted'),
      )
    }

    // and the teacher's results page shows the same facts as rows
    const rows = await openTeacherResults(page, seeded, lang)
    await expect(rows).toHaveCount(3)
    const bad = t.studentLesson.result.wrong
    const ok = t.studentLesson.result.correct
    const mine = (text: string) =>
      sentence(t.items.test.result.yourAnswer, text)
    const right = (text: string) =>
      sentence(t.items.test.result.rightAnswer, text)
    const joined =
      lang === 'ru' ? `${w.red} и ${w.blue2}` : `${w.red} and ${w.blue2}`
    await expect(rows.nth(0)).toHaveText(
      rowText(bad, w.q1, mine(w.table), right(w.run)),
    )
    await expect(rows.nth(1)).toHaveText(
      rowText(bad, w.q2, mine(w.red), right(joined)),
    )
    // and the question with no correct option, answered with nothing, is right with no line
    await expect(rows.nth(2)).toHaveText(
      rowText(ok, w.q3, t.items.test.result.noAnswer),
    )

    // and a wrong row has the danger mark, a muted right-answer line, nothing clamped
    const danger = await tokenOf(page, 'color', '--color-danger-text')
    const muted = await tokenOf(page, 'color', '--color-text-muted')
    for (const at of [0, 1]) {
      await expect(rows.nth(at).locator(':scope > span')).toHaveCSS(
        'color',
        danger,
      )
      const line = rows.nth(at).locator('div > div')
      await expect(line).toHaveCSS('color', muted)
      expect(
        await line.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true)
    }
    await expect(rows.nth(0).locator('div > div')).toHaveCount(1)
    await expect(rows.nth(2).locator('div > div')).toHaveCount(0)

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
}

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-test/R6-S3] An unanswered question reads No answer and a question with no correct option has its own wording (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a wrong answer with question 2 unanswered and a pick in question 3
    const w = words[lang]
    const t = copy(lang)
    const seeded = await seed(
      page,
      playwright,
      baseURL,
      [testItem(itemOf(lang))],
      { targetLanguage: lang },
    )
    await putAnswer(page, seeded, 0, [[0], [], [1]])
    if (lang === 'ru') await chooseLanguage(page, 'ru')

    // when the result is read back
    await openLesson(page, seeded, lang)
    await expect(resultWord(page, t.studentLesson.result.wrong)).toBeVisible()

    // then the unanswered question is marked at its legend, the pick of question 3 on its
    // row with "no option" as the right answer, said nowhere else
    await expectMark(page, rowOf(page, 1, w.run), 'correct')
    await expect(legendIcon(page, 2)).toHaveCount(1)
    await expectMark(page, rowOf(page, 3, w.bye), 'wrong')
    await expect(legendIcon(page, 3)).toHaveCount(0)
    await expect(lineOf(page, 3)).toHaveText(
      t.items.test.result.rightAnswerNone,
    )
    await expect(
      form(page).getByText(t.items.test.result.rightAnswerNone),
    ).toHaveCount(1)

    // and on the teacher's results page the unanswered question reads No answer, the
    // question 3 reads its pick and "no option" as the right answer
    const rows = await openTeacherResults(page, seeded, lang)
    const ok = t.studentLesson.result.correct
    const bad = t.studentLesson.result.wrong
    const joined =
      lang === 'ru' ? `${w.red} и ${w.blue2}` : `${w.red} and ${w.blue2}`
    await expect(rows.nth(0)).toHaveText(
      rowText(ok, w.q1, sentence(t.items.test.result.yourAnswer, w.run)),
    )
    await expect(rows.nth(1)).toHaveText(
      rowText(
        bad,
        w.q2,
        t.items.test.result.noAnswer,
        sentence(t.items.test.result.rightAnswer, joined),
      ),
    )
    await expect(rows.nth(2)).toHaveText(
      rowText(
        bad,
        w.q3,
        sentence(t.items.test.result.yourAnswer, w.bye),
        t.items.test.result.rightAnswerNone,
      ),
    )
    // and "no option" appears in that row only
    await expect(
      page.getByText(t.items.test.result.rightAnswerNone),
    ).toHaveCount(1)
  })
}

// ---- R6-S4: picks stay editable ----

test('[web-item-test/R6-S4] After a result the picks stay editable and carry no marks, and a new send replaces the marks', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the wrong result of "table", "red" and nothing on the page
  const seeded = await seed(page, playwright, baseURL, [testItem(itemOf())])
  await putAnswer(page, seeded, 0, [[1], [0], []])
  await openLesson(page, seeded)
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expectMark(page, rowOf(page, 1, 'table'), 'wrong')
  const accent = await tokenOf(page, 'color', '--color-accent')

  // when the student changes the pick of question 1
  await pick(page, 1, 'run').check()

  // then question 1 has no mark and no right answer, the new row has the usual checked look,
  // question 2 keeps its mark, the line is unchanged and no message shows
  await expect(question(page, 1).locator(ICON)).toHaveCount(0)
  await expect(lineOf(page, 1)).toHaveCount(0)
  await expect(rowOf(page, 1, 'run')).toHaveCSS('border-top-color', accent)
  await expect(legendIcon(page, 2)).toHaveCount(1)
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)
  await expect(
    form(page).getByText(en.items.test.unitErrors.invalid),
  ).toHaveCount(0)

  // and restoring the pick brings the mark and the line back
  await pick(page, 1, 'table').check()
  await expectMark(page, rowOf(page, 1, 'table'), 'wrong')
  await expect(lineOf(page, 1)).toHaveCount(1)
  await pick(page, 1, 'run').check()

  // and when Check is pressed with the PUT held, the old block is aria-busy
  const held = await hold(page, ANSWER_PUT, 'PUT')
  await send(page)
  await expect(form(page).locator('div[aria-busy="true"]')).toHaveCount(1)
  await expect(legendIcon(page, 2)).toHaveCount(1)
  held.release()
  await held.stop()

  // then the marks follow the new answer
  await expectMark(page, rowOf(page, 1, 'run'), 'correct')
  await expect(lineOf(page, 1)).toHaveCount(0)
  await expect(form(page).locator('div[aria-busy="true"]')).toHaveCount(0)
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
})

// ---- R6-S6: a reload ----

test('[web-item-test/R6-S6] A reload shows the stored picks and the result, and the View stays editable', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a stored answer [[2], [0, 1], []]
  const seeded = await seed(page, playwright, baseURL, [testItem(itemOf())])
  await putAnswer(page, seeded, 0, [[2], [0, 1], []])

  // when the page is shown (a fresh load)
  await openLesson(page, seeded)

  // then the option 3 of question 1 and 1 and 2 of question 2 are checked
  await expect(pick(page, 1, 'blue')).toBeChecked()
  await expect(pick(page, 1, 'run')).not.toBeChecked()
  await expect(pick(page, 2, 'red')).toBeChecked()
  await expect(pick(page, 2, 'dog')).toBeChecked()
  await expect(pick(page, 2, 'blue')).not.toBeChecked()
  // and no message or banner shows, nothing is announced for the picks
  await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)
  await expect(form(page).getByRole('alert')).toHaveCount(0)
  expect(
    (await form(page).locator('[role="status"]').allInnerTexts()).join(''),
  ).toBe('')
  // and the result block is as stored, the questions marked with no list
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expect(rowsOf(page)).toHaveCount(0)
  await expectMark(page, rowOf(page, 1, 'blue'), 'wrong')
  await expect(lineOf(page, 1)).toHaveText('Right answer: run')
  await expect(legendIcon(page, 2)).toHaveCount(1)
  await expect(legendIcon(page, 3)).toHaveCount(1)
  await expect(markIcons(page)).toHaveCount(3)
  // and the View is editable
  await pick(page, 1, 'run').check()
  await expect(pick(page, 1, 'run')).toBeChecked()
  await expect(pick(page, 1, 'blue')).not.toBeChecked()
})

// ---- R6-S7: a changed item ----

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-test/R6-S7] A changed item shows the note and no rows, and the picks that no longer exist are dropped (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a stored answer [[2], [0, 2], []], then the teacher removes an option of
    // question 1 and of question 2
    const w = words[lang]
    const t = copy(lang)
    const seeded = await seed(
      page,
      playwright,
      baseURL,
      [testItem(itemOf(lang))],
      { targetLanguage: lang },
    )
    await putAnswer(page, seeded, 0, [[2], [0, 2], []])
    const edited = itemOf(lang)
    edited.questions[0].options.pop()
    edited.questions[1].options.pop()
    await teacherEdit(playwright, baseURL, seeded, 0, edited)
    if (lang === 'ru') await chooseLanguage(page, 'ru')

    // when the page is shown
    await openLesson(page, seeded, lang)

    // then the neutral note shows above the item line and no rows are drawn
    const note = form(page).getByText(t.studentLesson.itemChanged)
    await expect(note).toBeVisible()
    await expect(resultWord(page, t.studentLesson.result.wrong)).toBeVisible()
    const noteBox = (await note.boundingBox())!
    const lineBox = (await resultWord(
      page,
      t.studentLesson.result.wrong,
    ).boundingBox())!
    expect(noteBox.y).toBeLessThan(lineBox.y)
    await expect(rowsOf(page, lang)).toHaveCount(0)
    await expect(markIcons(page)).toHaveCount(0)
    await expect(
      form(page).getByText(/Right answer|Правильный ответ/),
    ).toHaveCount(0)

    // and the picks that still exist are checked, the dropped ones leave nothing in their place
    await expect(pick(page, 2, w.red)).toBeChecked()
    await expect(pick(page, 2, w.dog)).not.toBeChecked()
    for (const text of [w.run, w.table]) {
      await expect(pick(page, 1, text)).not.toBeChecked()
    }
    // and no message shows until Check
    await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)
    await expect(form(page).getByRole('alert')).toHaveCount(0)
  })
}

// ---- R5-S9 and R6-S8: 25 questions on a phone ----

const sizes = [360, 320]

for (const width of sizes) {
  for (const lang of ['en', 'ru'] as const) {
    test(`[web-item-test/R5-S9] The questions, messages and Send fit ${width} px with a 400 at three questions (${lang})`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      test.setTimeout(120_000)
      // given 25 questions of 100-letter options, the page loaded, and then the teacher
      // turns "Several answers are correct" off in questions 2, 3 and 25
      const seeded = await seed(
        page,
        playwright,
        baseURL,
        [testItem(longItem(true))],
        { width },
      )
      if (lang === 'ru') await chooseLanguage(page, 'ru')
      await openLesson(page, seeded, lang)
      const edited = longItem(true)
      for (const number of [2, 3, 25])
        edited.questions[number - 1].multiple = false
      await teacherEdit(playwright, baseURL, seeded, 0, edited)
      const t = copy(lang)

      // when the student picks two options in each of those and one in the others, and Check
      for (let number = 1; number <= 25; number++) {
        await pick(page, number, 'a'.repeat(LETTERS)).check()
        if ([2, 3, 25].includes(number)) {
          await pick(page, number, 'b'.repeat(LETTERS)).check()
        }
      }
      await send(page, lang)

      // then the three questions are marked, the first of them has focus and is not hidden
      const marked = form(page).locator('[aria-invalid="true"]')
      await expect(marked).toHaveCount(3)
      await expect(question(page, 2)).toHaveAttribute('aria-invalid', 'true')
      await expect(question(page, 3)).toHaveAttribute('aria-invalid', 'true')
      await expect(question(page, 25)).toHaveAttribute('aria-invalid', 'true')
      await expect(question(page, 2)).toBeFocused()
      await expect
        .poll(() => notHidden(question(page, 2)), {
          message: 'focus is hidden',
        })
        .toBe(true)
      await expect(
        form(page).getByText(t.items.test.unitErrors.invalid),
      ).toHaveCount(3)

      // and the fieldsets and rows are full width in one column, the messages wrap
      await settle(page)
      const formBox = (await form(page).boundingBox())!
      for (const number of [1, 2, 3, 25]) {
        const own = (await question(page, number).boundingBox())!
        expect(
          Math.abs(own.width - formBox.width),
          `fieldset ${number}`,
        ).toBeLessThanOrEqual(1)
        const rows = await question(page, number)
          .locator('label')
          .evaluateAll((labels) =>
            labels.map((label) => {
              const box = label.getBoundingClientRect()
              return { x: box.x, width: box.width, y: box.y }
            }),
          )
        expect(rows).toHaveLength(2)
        expect(rows[1].y, `rows of ${number} in one column`).toBeGreaterThan(
          rows[0].y,
        )
        expect(rows[1].x).toBe(rows[0].x)
        expect(Math.abs(rows[0].width - own.width)).toBeLessThanOrEqual(1)
      }
      const control = await px(page, '--control-height')
      for (const heights of await form(page)
        .locator('fieldset label')
        .evaluateAll((labels) =>
          labels.map((label) => label.getBoundingClientRect().height),
        )) {
        expect(heights).toBeGreaterThanOrEqual(control - 0.5)
      }
      for (const message of await form(page)
        .getByText(t.items.test.unitErrors.invalid)
        .all()) {
        expect(
          await message.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true)
        expect((await message.boundingBox())!.height).toBeGreaterThan(0)
      }
      await expectNoSideScroll(page, `${width} ${lang}`)

      // and Check is full width and the page has no horizontal scroll
      const sendBox = (await sendButton(page, lang).boundingBox())!
      expect(Math.abs(sendBox.width - formBox.width)).toBeLessThanOrEqual(1)

      // and a touch pointer shows no sticky hover border
      if (phone) {
        expect(await canHover(page)).toBe(false)
        const row = rowOf(page, 4, 'b'.repeat(LETTERS))
        const border = await row.evaluate(
          (el) => getComputedStyle(el).borderTopColor,
        )
        await row.hover()
        await expect(row).toHaveCSS('border-top-color', border)
      }
    })

    test(`[web-item-test/R6-S8] The marks fit ${width} px with 25 questions (${lang})`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      test.setTimeout(120_000)
      // given a wrong result of 25 questions of 100-letter options, every second one with
      // several answers
      const payload = longItem(false)
      payload.questions.forEach((one, at) => {
        one.multiple = at % 2 === 1
      })
      const seeded = await seed(
        page,
        playwright,
        baseURL,
        [testItem(payload)],
        { width },
      )
      await putAnswer(
        page,
        seeded,
        0,
        Array.from({ length: 25 }, () => [1]),
      )
      if (lang === 'ru') await chooseLanguage(page, 'ru')

      // when the result is shown
      await openLesson(page, seeded, lang)
      const t = copy(lang)
      await expect(resultWord(page, t.studentLesson.result.wrong)).toBeVisible()
      await settle(page)

      // then every question is marked, a marked row's text wraps beside its icon, and the
      // legends, their icons and the right-answer lines stay inside the column, unclamped
      await expect(markIcons(page)).toHaveCount(25)
      const geometry = await fieldsets(page).evaluateAll((nodes) =>
        nodes.map((node) => {
          const own = node.getBoundingClientRect()
          const icon = node
            .querySelector('[aria-hidden="true"] > svg')!
            .getBoundingClientRect()
          const row = node.querySelector('label:has(svg)')
          const legend = node.querySelector('legend')!
          return {
            iconInside: icon.left >= own.left && icon.right <= own.right + 0.5,
            textRight:
              row?.querySelector('span')!.getBoundingClientRect().right ?? 0,
            iconLeft: row ? icon.left : 1,
            clipped: legend.scrollWidth > legend.clientWidth,
          }
        }),
      )
      for (const one of geometry) {
        expect(one.iconInside).toBe(true)
        expect(one.clipped).toBe(false)
        expect(one.textRight).toBeLessThanOrEqual(one.iconLeft)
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
        name: t.items.test.result.perQuestion,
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
      await expect(rows.first().locator('div > div')).toHaveCSS(
        'text-overflow',
        'clip',
      )
      await expect(rows.first().locator(':scope > div')).toHaveCSS(
        'overflow-wrap',
        'anywhere',
      )
      await expectNoSideScroll(page, `teacher ${width} ${lang}`)
    })
  }
}

// ---- R6-S10: where the mark and its description sit ----

test('[web-item-test/R6-S10] The mark is described at the legend or the checked radio, follows the picks and stays readable when locked', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given question 1 answered with no pick, question 2 (several) and question 3 wrong
  const seeded = await seed(page, playwright, baseURL, [testItem(itemOf())])
  await putAnswer(page, seeded, 0, [[], [0], [1]])
  await openLesson(page, seeded)
  const { result } = en.studentLesson
  const line = (answer: string) =>
    `${result.wrong} ${sentence(en.items.test.result.rightAnswer, answer)}`

  // then each mark is described where it stands
  await expect(question(page, 1)).toHaveAccessibleDescription(
    `${en.items.test.view.hintOne} ${line('run')}`,
  )
  await expect(question(page, 2)).toHaveAccessibleDescription(
    `${en.items.test.view.hintMany} ${line('red and blue')}`,
  )
  await expect(pick(page, 3, 'bye')).toHaveAccessibleDescription(
    `${result.wrong} ${en.items.test.result.rightAnswerNone}`,
  )
  await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)
  await expect(markIcons(page)).toHaveCount(3)

  // and a pick removes the mark of question 1 and Clear choice brings it back
  await pick(page, 1, 'table').check()
  await expect(question(page, 1).locator(ICON)).toHaveCount(0)
  await clearButton(page, 1).click()
  await expect(legendIcon(page, 1)).toHaveCount(1)

  // and unchecking and checking the same option again brings the mark of question 2 back
  await pick(page, 2, 'red').uncheck()
  await expect(legendIcon(page, 2)).toHaveCount(0)
  await expect(lineOf(page, 2)).toHaveCount(0)
  await pick(page, 2, 'red').check()
  await expect(legendIcon(page, 2)).toHaveCount(1)
  await expect(lineOf(page, 2)).toHaveCount(1)

  // and locked, the rows are dimmed whole and keep their mark, the legend icons and the
  // right answers are not dimmed
  await lockAnswers(page)
  await page.reload()
  await expect(form(page).getByText(en.studentLesson.locked)).toBeVisible()
  const opacity = await tokenOf(page, 'opacity', '--opacity-disabled')
  for (const row of await fieldsets(page).locator('label').all()) {
    await expect(row).toHaveCSS('opacity', opacity)
  }
  await expectMark(page, rowOf(page, 3, 'bye'), 'wrong')
  for (const element of [
    legendIcon(page, 1),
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

// ---- R6-S9: the teacher's results page ----

for (const width of [1280, 360]) {
  for (const lang of ['en', 'ru'] as const) {
    test(`[web-item-test/R6-S9] The teacher's results page shows the same rows with no content language (${width} in ${lang})`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      // given a student's wrong answer to a test item of a course with no target language
      const seeded = await seed(
        page,
        playwright,
        baseURL,
        [testItem(itemOf())],
        {
          width,
          targetLanguage: null,
        },
      )
      await putAnswer(page, seeded, 0, [[1], [0], []])

      // when the teacher opens the results page of the lesson
      await page.context().clearCookies()
      await loginInUi(page, seeded.teacher, /\/teacher$/)
      if (lang === 'ru') await chooseLanguage(page, 'ru')
      // the course read fails, so the page has no content language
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
        name: t.items.test.result.perQuestion,
      })
      await expect(list).toBeVisible()

      // then the rows are those of the student's page: marks with hidden words, the question,
      // "Your answer" or "No answer", "Right answer" for a wrong question
      const rows = list.getByRole('listitem')
      await expect(rows).toHaveCount(3)
      const bad = t.studentLesson.result.wrong
      const ok = t.studentLesson.result.correct
      await expect(rows.nth(0)).toHaveText(
        rowText(
          bad,
          'Which word is a verb?',
          sentence(t.items.test.result.yourAnswer, 'table'),
          sentence(t.items.test.result.rightAnswer, 'run'),
        ),
      )
      await expect(rows.nth(1)).toHaveText(
        rowText(
          bad,
          'Pick the colours',
          sentence(t.items.test.result.yourAnswer, 'red'),
          sentence(
            t.items.test.result.rightAnswer,
            lang === 'ru' ? 'red и blue' : 'red and blue',
          ),
        ),
      )
      await expect(rows.nth(2)).toHaveText(
        rowText(ok, 'Say hello', t.items.test.result.noAnswer),
      )
      // and the texts carry no lang attribute, since the course read failed
      await expect(list.locator('[lang]')).toHaveCount(0)
      await expectNoSideScroll(page, `results ${width} ${lang}`)
    })
  }
}
