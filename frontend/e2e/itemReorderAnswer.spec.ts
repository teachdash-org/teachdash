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

// The reorder item on the student lesson page (web-item-reorder R3-S17, R5 and R6) against the
// real backend: a teacher builds the course through the API and the page is logged in as the
// assigned student. A run is 1280 CSS px wide on desktop-chromium and 360 on the phones, and a
// test that is for a width says so in its title. The hover rules apply only under
// `@media (hover: hover)`, which the phone projects do not match, so the hover lines run on
// desktop-chromium only. The backend answers every request; a held request is only delayed.

type Lang = 'en' | 'ru'
type Mode = 'words' | 'sentences' | 'letters'
type Entry = { units: string[]; hint?: string }
const copy = (lang: Lang) => (lang === 'ru' ? ru : en)

let phone = false
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  phone = testInfo.project.name !== 'desktop-chromium'
})
const runWidth = () => (phone ? 360 : 1280)

const reorder = (
  title: string,
  entries: Entry[],
  mode: Mode = 'words',
): SeedItem => ({ type: 'reorder', title, payload: { mode, entries } })

// The content of R5-S1.
const I_LIKE = ['I', 'like', 'green', 'apples']
const SHE_READS = ['She', 'reads', 'books']
const twoEntries: Entry[] = [{ units: I_LIKE }, { units: SHE_READS }]

async function seed(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  items: SeedItem[],
  width = runWidth(),
  height = 800,
) {
  await page.setViewportSize({ width, height })
  return seedStudent(
    page,
    playwright,
    baseURL,
    [
      {
        title: 'Greetings',
        open: true,
        parts: [{ title: 'Grammar', items }],
      },
    ],
    { targetLanguage: 'en' },
  )
}

const form = (page: Page, index = 0) => page.locator('form').nth(index)
const exercise = (page: Page, number: number, lang: Lang = 'en', item = 0) =>
  form(page, item).getByRole('group', {
    name: copy(lang).items.reorder.view.exercise.replace(
      '{{number}}',
      String(number),
    ),
    exact: true,
  })
// The controlled answer box of an exercise (a group) and its line (a list) share the name.
const box = (scope: Locator, lang: Lang = 'en') =>
  scope.getByRole('group', {
    name: copy(lang).items.reorder.view.answerName,
    exact: true,
  })
const line = (scope: Locator, lang: Lang = 'en') =>
  scope.getByRole('list', {
    name: copy(lang).items.reorder.view.answerName,
    exact: true,
  })
const bank = (scope: Locator, lang: Lang = 'en', mode: Mode = 'words') =>
  scope.getByRole('list', {
    name: copy(lang).items.reorder.view.bankName[mode],
    exact: true,
  })
const unit = (list: Locator, text: string) =>
  list.getByRole('button', { name: text, exact: true })
const startAgain = (scope: Locator, lang: Lang = 'en') =>
  scope.getByRole('button', {
    name: copy(lang).items.reorder.view.startAgain,
    exact: true,
  })
const sendButton = (page: Page, lang: Lang = 'en', item = 0) =>
  form(page, item).getByRole('button', {
    name: copy(lang).studentLesson.check,
    exact: true,
  })
// The rows, which only the teacher's results page draws; a student page has none.
const rowsOf = (page: Page, lang: Lang = 'en') =>
  page.getByRole('list', { name: copy(lang).items.reorder.result.perExercise })
const rightLine = (lang: Lang, answer: string) =>
  copy(lang).items.reorder.result.rightAnswer.replace(
    '{{answer}}',
    () => answer,
  )
const wrongWith = (lang: Lang, answer: string) =>
  `${copy(lang).studentLesson.result.wrong} ${rightLine(lang, answer)}`

// The same student's lesson on the teacher's results page, where the rows stay.
async function openTeacherResults(page: Page, seeded: Seeded, lang: Lang) {
  await page.context().clearCookies()
  await page.evaluate(() => localStorage.clear())
  await loginInUi(page, seeded.teacher, /\/teacher$/)
  if (lang === 'ru') await chooseLanguage(page, 'ru')
  await page.goto(
    `/teacher/courses/${seeded.courseId}/students/${seeded.studentId}/lessons/${seeded.lessons[0].id}`,
  )
  const rows = rowsOf(page, lang).getByRole('listitem')
  await expect(rows.first()).toBeVisible()
  return rows
}

// Whether the element and every ancestor up to the form is shown at full opacity.
const notDimmed = (locator: Locator) =>
  locator.evaluate((element) => {
    for (
      let node: Element | null = element;
      node && node.tagName !== 'FORM';
      node = node.parentElement
    ) {
      if (getComputedStyle(node).opacity !== '1') return false
    }
    return true
  })
// The result line of an item ("Not correct"), not the hidden words of the rows.
const resultWord = (page: Page, text: string, item = 0) =>
  form(page, item)
    .locator('p > span')
    .filter({ hasText: new RegExp(`^${text}$`) })
const statuses = (page: Page, item = 0) =>
  form(page, item).locator('[role="status"]').allInnerTexts()
// The units of every line and bank of an item.
const unitButtons = (page: Page, item = 0) => form(page, item).locator('ul, ol')
const everyUnit = (page: Page, item = 0) =>
  unitButtons(page, item).locator('li button')

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const REQUIRED = (lang: Lang) => copy(lang).items.reorder.unitErrors.REQUIRED
const INVALID = (lang: Lang) => copy(lang).items.reorder.unitErrors.invalid
const messageLines = (page: Page, text: string, item = 0) =>
  form(page, item).locator('p', { hasText: new RegExp(`^${escape(text)}$`) })
// The message a marked box names.
const messageOf = (page: Page, marked: Locator) =>
  marked
    .getAttribute('aria-describedby')
    .then((id) => page.locator(`[id="${id}"]`))

async function openLesson(page: Page, seeded: Seeded, lang: Lang = 'en') {
  await page.goto(lessonUrl(seeded))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    seeded.lessons[0].title,
  )
  await expect(sendButton(page, lang).first()).toBeVisible()
  await settle(page)
}

// Presses the units in the given order, taking each from the bank.
async function place(
  scope: Locator,
  texts: string[],
  lang: Lang = 'en',
  mode: Mode = 'words',
) {
  for (const text of texts) await unit(bank(scope, lang, mode), text).click()
}

// Presses Check the way a keyboard user does (Safari does not focus a button on a click).
async function send(
  page: Page,
  lang: Lang = 'en',
  item = 0,
  key: 'Enter' | 'Space' = 'Enter',
) {
  await sendButton(page, lang, item).focus()
  await page.keyboard.press(key)
}

// What the page sends: the URL paths and bodies of the answer PUTs, in order.
function sentPuts(page: Page) {
  const puts: { path: string; body: unknown }[] = []
  page.on('request', (request) => {
    if (request.method() === 'PUT' && request.url().endsWith('/answer')) {
      puts.push({
        path: new URL(request.url()).pathname,
        body: request.postDataJSON(),
      })
    }
  })
  return puts
}

const answerPath = (seeded: Seeded, itemIndex: number) =>
  `/api/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/items/${seeded.lessons[0].itemIds[itemIndex]}/answer`

async function storedAnswer(page: Page, seeded: Seeded, itemIndex: number) {
  const response = await page.request.get(
    `/api/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/answers`,
    { headers: { Accept: ACCEPT } },
  )
  expect(response.status()).toBe(200)
  const entries = (await response.json()) as {
    itemId: string
    answer: unknown
  }[]
  return entries.find(
    (one) => one.itemId === seeded.lessons[0].itemIds[itemIndex],
  )?.answer
}

// The student's own answer, as a request of the page's session.
async function putAnswer(
  page: Page,
  seeded: Seeded,
  itemIndex: number,
  answer: string[][],
) {
  const response = await page.request.put(answerPath(seeded, itemIndex), {
    headers: await csrfHeaders(page.request),
    data: { answer },
  })
  expect(response.status(), 'sending an answer').toBe(200)
}

// The teacher replaces the entries of an item through the API (the page stays logged in as the
// student).
async function teacherEdit(
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  seeded: Seeded,
  entries: Entry[],
  mode: Mode = 'words',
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
      payload: { mode, entries },
    },
  })
  expect(edited.status(), 'the teacher edits the item').toBe(200)
  await context.dispose()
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
      // a border width computes only with a style; a plain length must have no border
      if (prop.startsWith('border')) probe.style.borderStyle = 'solid'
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

// Whether the run's pointer hovers (the hover rules are under `@media (hover: hover)`).
const canHover = (page: Page) =>
  page.evaluate(() => matchMedia('(hover: hover)').matches)

// --- R5: the send ---------------------------------------------------------------------------

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-reorder/R5-S2] Send sends the placed texts of each entry in line order, stored and read back (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the two entries and a second item of one entry
    const seeded = await seed(page, playwright, baseURL, [
      reorder('Two', twoEntries),
      reorder('One', [{ units: ['a', 'b'] }]),
    ])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang)
    const puts = sentPuts(page)
    const calls = traceCalls(page)
    await place(exercise(page, 1, lang), I_LIKE, lang)
    await place(exercise(page, 2, lang), SHE_READS, lang)

    // when the student presses "Check"
    await send(page, lang)
    for (const number of [1, 2]) {
      await expect(
        box(exercise(page, number, lang), lang),
      ).toHaveAccessibleDescription(copy(lang).studentLesson.result.correct)
    }
    await settle(page)

    // then one PUT with the texts in line order went to this item, then one read of the answers
    const sent = [I_LIKE, SHE_READS]
    expect(puts).toEqual([
      { path: answerPath(seeded, 0), body: { answer: sent } },
    ])
    expect(calls).toEqual(['PUT answer', 'GET answers'])
    // and the backend holds the same value
    expect(await storedAnswer(page, seeded, 0)).toEqual(sent)

    // and an item with one entry sends a list of one list
    await place(form(page, 1), ['b', 'a'], lang)
    await send(page, lang, 1)
    await expect(box(form(page, 1), lang)).toHaveAccessibleDescription(
      wrongWith(lang, 'a b'),
    )
    expect(puts[1]).toEqual({
      path: answerPath(seeded, 1),
      body: { answer: [['b', 'a']] },
    })
    expect(await storedAnswer(page, seeded, 1)).toEqual([['b', 'a']])
  })
}

test('[web-item-reorder/R5-S2] Tab visits the line units, the bank units and "Start again" of each entry, then Send; Enter and Space on a unit press it and never send', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given one unit of each entry placed
  const seeded = await seed(page, playwright, baseURL, [
    reorder('Two', twoEntries),
  ])
  await openLesson(page, seeded)
  const one = exercise(page, 1)
  const two = exercise(page, 2)
  await place(one, ['I'])
  await place(two, ['She'])
  const puts = sentPuts(page)
  const calls = traceCalls(page)
  const buttons = form(page).getByRole('button')
  // 1 line unit, 3 bank units, "Start again"; 1 line unit, 2 bank units, "Start again"; "Check"
  await expect(buttons).toHaveCount(10)
  await expect(line(one).getByRole('button')).toHaveText(['I'])
  await expect(bank(one).getByRole('button')).toHaveCount(3)
  await expect(buttons.nth(0)).toHaveText('I')
  await expect(buttons.nth(4)).toHaveText(en.items.reorder.view.startAgain)
  await expect(buttons.nth(5)).toHaveText('She')
  await expect(buttons.nth(8)).toHaveText(en.items.reorder.view.startAgain)

  // then Tab walks them in that order and ends on "Check"
  await buttons.nth(0).focus()
  for (let index = 1; index < 10; index++) {
    await page.keyboard.press(tabKey(browserName))
    await expect(buttons.nth(index)).toBeFocused()
  }
  await expect(sendButton(page)).toBeFocused()

  // and Enter on a bank unit and Space on a line unit act as a press and send nothing
  const first = bank(one).getByRole('button').first()
  const firstText = await first.innerText()
  await first.focus()
  await page.keyboard.press('Enter')
  await expect(line(one).getByRole('button')).toHaveText(['I', firstText])
  await unit(line(one), 'I').focus()
  await page.keyboard.press('Space')
  await expect(line(one).getByRole('button')).toHaveText([firstText])
  await settle(page)
  expect(puts).toEqual([])
  expect(calls).toEqual([])
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-reorder/R5-S3] Incomplete entries stop the send and every one is marked (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given three entries: partly placed, complete, untouched; the first with a hint
    const seeded = await seed(page, playwright, baseURL, [
      reorder('Three', [
        { units: I_LIKE, hint: 'Say what Anna likes' },
        { units: SHE_READS },
        { units: ['we', 'go'] },
      ]),
    ])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang)
    const t = copy(lang)
    const one = exercise(page, 1, lang)
    const two = exercise(page, 2, lang)
    const three = exercise(page, 3, lang)
    await place(one, ['I'], lang)
    await place(two, SHE_READS, lang)
    const calls = traceCalls(page)
    const before = await statuses(page)
    const linesBefore = await line(form(page)).allInnerTexts()
    const banksBefore = await bank(form(page), lang).allInnerTexts()
    // the text in the box, relative to the box, and the box size
    const shape = (scope: Locator, inner: Locator) =>
      Promise.all([box(scope, lang), inner].map((l) => l.boundingBox())).then(
        ([outer, text]) => ({
          x: text!.x - outer!.x,
          y: text!.y - outer!.y,
          width: outer!.width,
          height: outer!.height,
        }),
      )
    const oneText = () => unit(line(one, lang), 'I')
    const threeText = () =>
      three.getByText(t.items.reorder.view.answerEmpty, { exact: true })
    const oneBefore = await shape(one, oneText())
    const threeBefore = await shape(three, threeText())

    // when the student presses "Check" from the keyboard
    await send(page, lang, 0, 'Space')

    // then the boxes of entries 1 and 3 are marked, entry 2 is not, and focus is on the first
    for (const scope of [one, three]) {
      const marked = box(scope, lang)
      await expect(marked).toHaveAttribute('tabindex', '-1')
      await expect(marked).toHaveAttribute('aria-invalid', 'true')
      const message = await messageOf(page, marked)
      await expect(message).toHaveText(REQUIRED(lang))
      await expect(message).not.toHaveAttribute('role', 'alert')
      await expect(message.locator('svg')).toHaveCount(1)
    }
    await expect(box(two, lang)).not.toHaveAttribute('aria-invalid', /.*/)
    await expect(box(two, lang)).not.toHaveAttribute('aria-describedby', /.*/)
    await expect(messageLines(page, REQUIRED(lang))).toHaveCount(2)
    await expect(
      everyUnit(page).and(page.locator('[aria-invalid]')),
    ).toHaveCount(0)
    await expect(box(one, lang)).toBeFocused()

    // and the strong danger border takes one border width of the padding
    await settle(page)
    const strong = await tokenOf(
      page,
      'border-top-width',
      '--border-width-strong',
    )
    const danger = await tokenOf(page, 'color', '--color-danger-text')
    const padding =
      (await px(page, '--space-group')) -
      (await px(page, '--border-width-strong')) +
      (await px(page, '--border-width'))
    for (const scope of [one, three]) {
      const marked = box(scope, lang)
      for (const side of ['top', 'right', 'bottom', 'left']) {
        await expect(marked).toHaveCSS(`border-${side}-width`, strong)
        await expect(marked).toHaveCSS(`border-${side}-color`, danger)
        await expect(marked).toHaveCSS(`padding-${side}`, `${padding}px`)
      }
    }
    for (const [scope, inner, was] of [
      [one, oneText(), oneBefore],
      [three, threeText(), threeBefore],
    ] as const) {
      const now = await shape(scope, inner)
      expect(now.x).toBeCloseTo(was.x, 1)
      expect(now.y).toBeCloseTo(was.y, 1)
      expect(now.width).toBeCloseTo(was.width, 1)
      expect(now.height).toBeCloseTo(was.height, 1)
    }
    // and the focused box has its ring
    await expect(box(one, lang)).toHaveCSS('outline-style', 'solid')
    await expect(box(one, lang)).toHaveCSS('outline-width', strong)

    // and the message stands below the box and the hint, inside its exercise
    const hint = (await one.getByText('Say what Anna likes').boundingBox())!
    const message = (await (
      await messageOf(page, box(one, lang))
    ).boundingBox())!
    const bankBox = (await bank(one, lang).boundingBox())!
    expect(message.y).toBeGreaterThanOrEqual(hint.y + hint.height)
    expect(message.y + message.height).toBeLessThanOrEqual(bankBox.y)

    // and Enter on the box places nothing and sends nothing; no banner, no status text
    await page.keyboard.press('Enter')
    await settle(page)
    expect(calls).toEqual([])
    expect(await line(form(page)).allInnerTexts()).toEqual(linesBefore)
    expect(await bank(form(page), lang).allInnerTexts()).toEqual(banksBefore)
    await expect(sendButton(page, lang)).toBeEnabled()
    await expect(page.getByRole('alert')).toHaveCount(0)
    expect(await statuses(page)).toEqual(before)
  })
}

test('[web-item-reorder/R5-S5] While busy or held the units are disabled and focus comes back', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item with every unit of one entry placed
  const seeded = await seed(page, playwright, baseURL, [
    reorder('Two', twoEntries),
  ])
  await openLesson(page, seeded)
  const puts = sentPuts(page)
  // a wrong order, so the result is wrong and "Check" stays
  const wrongOrder = ['like', 'I', 'green', 'apples']
  await place(exercise(page, 1), wrongOrder)
  await place(exercise(page, 2), SHE_READS)
  const idle = (await sendButton(page).boundingBox())!
  const opacity = await tokenOf(page, 'opacity', '--opacity-disabled')
  const hovers = await canHover(page)
  // no transition, so a colour read after a hover is the settled one
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(everyUnit(page).first()).toHaveCSS('transition-duration', '0s')
  const border = await everyUnit(page)
    .first()
    .evaluate((el) => getComputedStyle(el).borderTopColor)
  const starts = form(page).getByRole('button', {
    name: en.items.reorder.view.startAgain,
  })

  const busy = async () => {
    await expect(everyUnit(page)).toHaveCount(7)
    await expect(starts).toHaveCount(2)
    for (const button of [
      ...(await everyUnit(page).all()),
      ...(await starts.all()),
    ]) {
      await expect(button).toBeDisabled()
      await expect(button).toHaveCSS('opacity', opacity)
      await expect(button).toHaveCSS('cursor', 'not-allowed')
    }
    if (hovers) {
      for (const button of await everyUnit(page).all()) {
        await button.hover({ force: true })
        await expect(button).toHaveCSS('border-top-color', border)
      }
      for (const button of await starts.all()) {
        await button.hover({ force: true })
        await expect(button).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)')
      }
      await page.mouse.move(0, 0)
    }
    const sending = page.getByRole('button', {
      name: en.studentLesson.checking,
    })
    await expect(sending).toBeDisabled()
    expect(Math.round((await sending.boundingBox())!.width)).toBe(
      Math.round(idle.width),
    )
  }

  // when "Check" is pressed and a second submit is dispatched in code
  const first = await hold(page, ANSWER_PUT, 'PUT')
  await send(page)
  await busy()
  await form(page).evaluate((node) => (node as HTMLFormElement).requestSubmit())
  first.release()
  await first.stop()

  // then one PUT was sent, the units are enabled in the same lines, focus is on "Check"
  await expect(box(exercise(page, 1))).toHaveAccessibleDescription(
    wrongWith('en', I_LIKE.join(' ')),
  )
  await settle(page)
  expect(puts).toHaveLength(1)
  await expect(line(exercise(page, 1)).getByRole('button')).toHaveText(
    wrongOrder,
  )
  await expect(line(exercise(page, 2)).getByRole('button')).toHaveText(
    SHE_READS,
  )
  for (const button of await everyUnit(page).all()) {
    await expect(button).toBeEnabled()
  }
  await expect(sendButton(page)).toBeFocused()

  // and the second run: the PUT answered, the re-read held
  const second = await hold(page, ANSWERS, 'GET')
  await send(page)
  await busy()
  // the marks stay while the units are disabled
  await expect(box(form(page)).locator('svg')).toHaveCount(2)
  second.release()
  await second.stop()
  await expect(everyUnit(page).first()).toBeEnabled()
  await expect(sendButton(page)).toBeFocused()
  expect(puts).toHaveLength(2)
})

test('[web-item-reorder/R5-S5] The stored answers fail to load, so the units and Send are held', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [
    reorder('Two', twoEntries),
  ])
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
  await expect(everyUnit(page)).toHaveCount(7)
  for (const button of await everyUnit(page).all()) {
    await expect(button).toBeDisabled()
  }
  await expect(sendButton(page)).toBeDisabled()
  await sendButton(page).click({ force: true })
  await settle(page)
  expect(calls.filter((call) => call.startsWith('PUT'))).toEqual([])
})

test('[web-item-reorder/R5-S6] A unit reworded by the teacher shows the not-valid message at its entry', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given every unit placed
  const seeded = await seed(page, playwright, baseURL, [
    reorder('Two', twoEntries),
  ])
  await openLesson(page, seeded)
  await place(exercise(page, 1), I_LIKE)
  await place(exercise(page, 2), SHE_READS)

  // when the teacher rewords a unit of entry 2 and the student sends
  await teacherEdit(playwright, baseURL, seeded, [
    { units: I_LIKE },
    { units: ['She', 'reads', 'magazines'] },
  ])
  await send(page)

  // then entry 2 is marked and focused with the not-valid text, the lines stay, no banner
  const marked = box(exercise(page, 2))
  await expect(marked).toHaveAttribute('aria-invalid', 'true')
  await expect(await messageOf(page, marked)).toHaveText(INVALID('en'))
  await expect(marked).toBeFocused()
  await expect(box(exercise(page, 1))).not.toHaveAttribute('aria-invalid', /.*/)
  await expect(line(exercise(page, 1)).getByRole('button')).toHaveText(I_LIKE)
  await expect(line(exercise(page, 2)).getByRole('button')).toHaveText(
    SHE_READS,
  )
  await expect(page.getByText(en.studentLesson.sendFailed)).toHaveCount(0)
  await expect(page.getByText(en.studentLesson.answerInvalid)).toHaveCount(0)
})

// --- R6: the result -------------------------------------------------------------------------

test('[web-item-reorder/R6-S6] A reload restores the lines, the banks and the result', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given two items, the first answered through the page
  const seeded = await seed(page, playwright, baseURL, [
    reorder('Two', twoEntries),
    reorder('Unanswered', twoEntries),
  ])
  await openLesson(page, seeded)
  // the second item's banks as received
  const received = await bank(form(page, 1)).getByRole('button').allInnerTexts()
  await place(exercise(page, 1), I_LIKE)
  await place(exercise(page, 2), SHE_READS)
  await send(page)
  const marked = async () => {
    for (const number of [1, 2]) {
      const own = box(exercise(page, number))
      await expect(own).toHaveAccessibleDescription(
        en.studentLesson.result.correct,
      )
      await expect(own.locator('svg')).toHaveCount(1)
    }
  }
  await marked()

  // when the page is reloaded
  await page.reload()
  await marked()
  await settle(page)

  // then the stored order is in the lines, the banks are empty, the result is shown quietly
  await expect(line(exercise(page, 1)).getByRole('button')).toHaveText(I_LIKE)
  await expect(line(exercise(page, 2)).getByRole('button')).toHaveText(
    SHE_READS,
  )
  for (const number of [1, 2]) {
    await expect(bank(exercise(page, number)).getByRole('button')).toHaveCount(
      0,
    )
    await expect(startAgain(exercise(page, number))).toBeEnabled()
    await expect(box(exercise(page, number))).not.toHaveAttribute(
      'aria-invalid',
      /.*/,
    )
  }
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()
  await expect(rowsOf(page)).toHaveCount(0)
  await expect(messageLines(page, REQUIRED('en'))).toHaveCount(0)
  await expect(messageLines(page, INVALID('en'))).toHaveCount(0)
  expect((await statuses(page)).join('')).toBe('')

  // and the unanswered item has empty lines, full banks in the received order and no result
  await expect(line(form(page, 1)).getByRole('button')).toHaveCount(0)
  await expect(bank(form(page, 1)).getByRole('button')).toHaveText(received)
  await expect(rowsOf(page)).toHaveCount(0)
  for (const number of [1, 2]) {
    const own = box(exercise(page, number, 'en', 1))
    await expect(own.locator('svg')).toHaveCount(0)
    await expect(own).not.toHaveAttribute('aria-describedby', /.*/)
  }
  await expect(
    resultWord(page, en.studentLesson.result.correct, 1),
  ).toHaveCount(0)
})

const changes: { name: string; entries: Entry[]; exercises: number }[] = [
  {
    name: 'a reworded unit',
    entries: [{ units: ['I', 'like', 'green', 'pears'] }, { units: SHE_READS }],
    exercises: 2,
  },
  {
    name: 'a removed entry',
    entries: [{ units: I_LIKE }],
    exercises: 1,
  },
  {
    name: 'an added entry',
    entries: [...twoEntries, { units: ['we', 'go'] }],
    exercises: 3,
  },
]
for (const change of changes) {
  test(`[web-item-reorder/R6-S7] A changed item shows the note, keeps the units that still exist and shows no rows (${change.name})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given an answered item the teacher then changes
    const seeded = await seed(page, playwright, baseURL, [
      reorder('Two', twoEntries),
    ])
    await putAnswer(page, seeded, 0, [I_LIKE, SHE_READS])
    await teacherEdit(playwright, baseURL, seeded, change.entries)
    const calls = traceCalls(page)

    // when the page is shown
    await openLesson(page, seeded)

    // then the note stands above the item result line, there are no rows and no mark
    const note = form(page)
      .getByRole('status')
      .filter({ hasText: en.studentLesson.itemChanged })
    await expect(note).toBeVisible()
    const word = resultWord(page, en.studentLesson.result.correct)
    await expect(word).toBeVisible()
    expect((await note.boundingBox())!.y).toBeLessThan(
      (await word.boundingBox())!.y,
    )
    await expect(rowsOf(page)).toHaveCount(0)
    await expect(box(form(page))).toHaveCount(change.exercises)
    await expect(box(form(page)).locator('svg')).toHaveCount(0)
    await expect(
      form(page).locator('[role="group"][aria-describedby]'),
    ).toHaveCount(0)
    await expect(form(page).getByText(/Right answer/)).toHaveCount(0)
    await expect(messageLines(page, REQUIRED('en'))).toHaveCount(0)
    await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)

    // and the lines hold what still exists
    const scope = (number: number) =>
      change.exercises > 1 ? exercise(page, number) : form(page)
    await expect(
      form(page).getByRole('list', { name: 'Your answer' }),
    ).toHaveCount(change.exercises)
    if (change.name === 'a reworded unit') {
      await expect(line(scope(1)).getByRole('button')).toHaveText([
        'I',
        'like',
        'green',
      ])
      await expect(bank(scope(1)).getByRole('button')).toHaveText(['pears'])
    } else {
      await expect(line(scope(1)).getByRole('button')).toHaveText(I_LIKE)
    }
    if (change.exercises > 1) {
      await expect(line(scope(2)).getByRole('button')).toHaveText(SHE_READS)
    }
    if (change.exercises > 2) {
      await expect(line(scope(3)).getByRole('button')).toHaveCount(0)
    }

    if (change.name === 'a reworded unit') {
      // when the student presses "Check": entry 1 is incomplete, so nothing is sent
      const before = calls.length
      await send(page)
      await expect(box(scope(1))).toHaveAttribute('aria-invalid', 'true')
      await expect(box(scope(1))).toBeFocused()
      await settle(page)
      expect(calls.slice(before)).toEqual([])
    }
  })
}

const LONG_SENTENCE = `The ${'very long '.repeat(30)}sentence ends here.`

// What the sentence spans of a result line measure: each sentence has a box of its own.
const sentencesOf = (holder: Locator) =>
  holder.evaluate((node) => {
    const own = node.getBoundingClientRect()
    return {
      text: node.textContent,
      invalid: node.querySelectorAll('div, ul, ol, li, p').length,
      spans: [...node.querySelectorAll(':scope > span')].map((span) => {
        const r = span.getBoundingClientRect()
        return {
          top: r.top,
          bottom: r.bottom,
          left: r.left,
          right: r.right,
          height: r.height,
          lineHeight: parseFloat(getComputedStyle(span).lineHeight),
          inside: r.right <= own.right + 0.5,
          clipped: span.scrollWidth > span.clientWidth,
        }
      }),
    }
  })

async function expectSentenceLines(
  holder: Locator,
  order: string[],
  width: number,
) {
  const spans = holder.locator(':scope > span')
  await expect(spans).toHaveText(order)
  for (const span of await spans.all()) {
    await expect(span.locator('[lang="en"]')).toHaveCount(1)
  }
  const read = await sentencesOf(holder)
  // a space stands between the spans, and the markup is phrasing content
  expect(read.text).toContain(order.join(' '))
  expect(read.invalid).toBe(0)
  for (const [index, span] of read.spans.entries()) {
    expect(span.inside).toBe(true)
    expect(span.clipped).toBe(false)
    expect(span.right).toBeLessThanOrEqual(width)
    if (index > 0) {
      expect(span.top).toBeGreaterThanOrEqual(
        read.spans[index - 1].bottom - 0.5,
      )
      expect(span.left).toBeCloseTo(read.spans[0].left, 0)
    }
  }
  // the long sentence wraps
  const long = read.spans[order.indexOf(LONG_SENTENCE)]
  expect(long.height).toBeGreaterThan(long.lineHeight * 1.5)
}

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-reorder/R6-S3] Sentences stand one per line in the rows at 1280 and 360 (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given three sentences answered in a wrong order
    const right = ['First, wash the rice.', LONG_SENTENCE, 'Then boil it.']
    const sent = [right[2], right[1], right[0]]
    const seeded = await seed(page, playwright, baseURL, [
      reorder('Rice', [{ units: right }], 'sentences'),
    ])
    await putAnswer(page, seeded, 0, [sent])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    const widths = phone ? [360] : [1280, 360]

    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 })
      await openLesson(page, seeded, lang)
      const own = box(form(page), lang)
      await expect(own).toHaveAccessibleDescription(
        wrongWith(lang, right.join(' ')),
      )
      await expect(rowsOf(page, lang)).toHaveCount(0)

      // then each sentence of the right order stands under the box, on a line of its own
      const description = await messageOf(page, own)
      const holder = description
        .locator(`span[lang="${lang}"]`)
        .filter({ has: page.locator(':scope > span') })
      await expectSentenceLines(holder, right, width)
      const under = (await description.boundingBox())!
      const boxed = (await own.boundingBox())!
      expect(under.y).toBeGreaterThanOrEqual(boxed.y + boxed.height)
      // the first one starts under "Right answer:", not beside it
      const first = (await holder
        .locator(':scope > span')
        .first()
        .boundingBox())!
      expect(first.y).toBeGreaterThan(under.y + 1)
      await expectNoSideScroll(page, `${width} ${lang}`)
    }

    // and the teacher's results page holds both orders, each sentence in its own span
    const rows = await openTeacherResults(page, seeded, lang)
    await expect(rows).toHaveCount(1)
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 })
      const lines = rows.locator('p', { has: page.locator(':scope > span') })
      await expect(lines).toHaveCount(2)
      for (const [at, order] of [sent, right].entries()) {
        await expectSentenceLines(lines.nth(at), order, width)
      }
      await expectNoSideScroll(page, `results ${width} ${lang}`)
    }
  })
}

// --- R6-S12, R6-S14: the marked look --------------------------------------------------------

test('[web-item-reorder/R6-S14] The marked box keeps its units still and their focus ring visible', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given one short exercise placed wrong, at 1280 CSS px
  const seeded = await seed(
    page,
    playwright,
    baseURL,
    [reorder('One', [{ units: I_LIKE }])],
    1280,
  )
  await openLesson(page, seeded)
  const wrongOrder = ['like', 'I', 'green', 'apples']
  await place(form(page), wrongOrder)
  const own = box(form(page))
  const first = unit(line(form(page)), 'like')
  // Where the first unit stands in its box, and the box size.
  const shape = async () => {
    const outer = (await own.boundingBox())!
    const inner = (await first.boundingBox())!
    return [inner.x - outer.x, inner.y - outer.y, outer.width, outer.height]
  }
  await settle(page)
  const before = await shape()

  // when the result is shown
  await send(page)
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expect(own.locator('svg')).toHaveCount(1)
  await settle(page)

  // then the box has the border colour and fill of its mark, also under a pointer on a unit
  const strong = await tokenOf(
    page,
    'border-top-width',
    '--border-width-strong',
  )
  const edge = await tokenOf(page, 'color', '--color-danger-text')
  const fill = await tokenOf(
    page,
    'background-color',
    '--color-danger-background',
  )
  const looks = async () => {
    await expect(own).toHaveCSS('border-top-width', strong)
    await expect(own).toHaveCSS('border-top-color', edge)
    await expect(own).toHaveCSS('background-color', fill)
  }
  await looks()
  if (await canHover(page)) {
    await first.hover()
    await looks()
  }

  // and the first unit stands where it stood before the check, the box keeps its height
  const after = await shape()
  for (const [index, value] of before.entries()) {
    expect(Math.abs(after[index] - value), `shape ${index}`).toBeLessThan(0.5)
  }

  // and the focus ring of the unit is shown whole, inside the box and clear of the icon
  await first.focus()
  await page.keyboard.press(tabKey(browserName))
  await page.keyboard.press(`Shift+${tabKey(browserName)}`)
  await expect(first).toBeFocused()
  await expect(first).toHaveCSS('outline-style', 'solid')
  await expect(first).toHaveCSS('outline-width', strong)
  const reach = await first.evaluate((el) => {
    const style = getComputedStyle(el)
    return parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
  })
  const outer = (await own.boundingBox())!
  const inner = (await first.boundingBox())!
  const border = parseFloat(strong)
  expect(inner.x - reach).toBeGreaterThanOrEqual(outer.x + border)
  expect(inner.y - reach).toBeGreaterThanOrEqual(outer.y + border)
  expect(inner.y + inner.height + reach).toBeLessThanOrEqual(
    outer.y + outer.height - border,
  )
  const icon = (await own.locator('svg').boundingBox())!
  const last = (await unit(line(form(page)), 'apples').boundingBox())!
  expect(last.x + last.width + reach).toBeLessThanOrEqual(icon.x)
  expect(
    await first.evaluate((el) => {
      for (
        let node = el.parentElement;
        node && node.tagName !== 'FORM';
        node = node.parentElement
      ) {
        if (getComputedStyle(node).overflow !== 'visible') return false
      }
      return true
    }),
  ).toBe(true)
})

test('[web-item-reorder/R6-S12] A held send dims the units and not the marked box or the right order', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a stored wrong answer
  const seeded = await seed(page, playwright, baseURL, [
    reorder('Two', twoEntries),
  ])
  await putAnswer(page, seeded, 0, [[...I_LIKE].reverse(), SHE_READS])
  await openLesson(page, seeded)
  await expect(box(form(page)).locator('svg')).toHaveCount(2)

  // when the PUT is held after "Check"
  const held = await hold(page, ANSWER_PUT, 'PUT')
  await send(page)

  // then every unit button is dimmed
  const opacity = await tokenOf(page, 'opacity', '--opacity-disabled')
  await expect(everyUnit(page)).toHaveCount(7)
  for (const button of await everyUnit(page).all()) {
    await expect(button).toBeDisabled()
    await expect(button).toHaveCSS('opacity', opacity)
  }

  // and the marked boxes, their icons and the right order are not
  for (const number of [1, 2]) {
    const own = box(exercise(page, number))
    await expect(own.locator('svg')).toHaveCount(1)
    expect(await notDimmed(own)).toBe(true)
    expect(await notDimmed(own.locator('svg'))).toBe(true)
  }
  const order = form(page).getByText(/^Right answer:/)
  await expect(order).toHaveCount(1)
  expect(await notDimmed(order)).toBe(true)
  held.release()
  await held.stop()
})

// --- R3-S17: a focus move after a pointer press does not scroll -----------------------------

test('[web-item-reorder/R3-S17] A tap on "Start again" does not scroll to the first unit of the bank', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(!phone, 'a phone run: a tap and a 360 px window')
  // given an item taller than the window, two units placed but not the first of the bank
  const sentences = Array.from(
    { length: 10 },
    (_, at) =>
      `Sentence number ${at + 1} is long enough to take two lines on a phone.`,
  )
  const seeded = await seed(
    page,
    playwright,
    baseURL,
    [reorder('Long', [{ units: sentences }], 'sentences')],
    360,
    640,
  )
  await openLesson(page, seeded)
  const units = bank(form(page), 'en', 'sentences').getByRole('button')
  await expect(units).toHaveCount(10)
  const received = await units.allInnerTexts()
  await unit(bank(form(page), 'en', 'sentences'), received[1]).tap()
  await unit(bank(form(page), 'en', 'sentences'), received[2]).tap()
  await expect(line(form(page)).getByRole('button')).toHaveCount(2)

  // "Start again" in view, the first bank unit wholly above the window
  const start = startAgain(form(page))
  await start.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await settle(page)
  const first = unit(bank(form(page), 'en', 'sentences'), received[0])
  const before = (await first.boundingBox())!
  expect(before.y + before.height).toBeLessThan(0)
  const startBox = (await start.boundingBox())!
  expect(startBox.y).toBeGreaterThan(0)
  expect(startBox.y + startBox.height).toBeLessThan(640)

  // when "Start again" is tapped
  await start.tap()

  // then focus is on that unit, which is still wholly above the window
  await expect(line(form(page)).getByRole('button')).toHaveCount(0)
  await expect(first).toBeFocused()
  // Only phone-chrome proves the rule: WebKit does not scroll for a focus made inside a tap, even
  // without `preventScroll`, so the phone-safari run checks the focus target and position only. A
  // scroll that must not happen has no event to wait for, so give it the time to happen
  await page.waitForTimeout(700)
  const after = (await first.boundingBox())!
  expect(after.y + after.height).toBeLessThan(0)
})

// --- R5-S9, R6-S9: the phone ----------------------------------------------------------------

const LONG_WORD = 'q'.repeat(100)

// 25 entries of two units; the third holds a unit of 100 letters with no space.
const manyEntries = (): Entry[] =>
  Array.from({ length: 25 }, (_, at) => ({
    units: [at === 2 ? LONG_WORD : `left${at + 1}`, `right${at + 1}`],
  }))

for (const width of [360, 320]) {
  for (const lang of ['en', 'ru'] as const) {
    test(`[web-item-reorder/R5-S9] The messages and Send fit a phone at ${width} px in ${lang}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      // given 25 entries, nothing placed
      const seeded = await seed(
        page,
        playwright,
        baseURL,
        [reorder('Many', manyEntries())],
        width,
      )
      if (lang === 'ru') await chooseLanguage(page, 'ru')
      await openLesson(page, seeded, lang)
      const t = copy(lang)

      // when the student presses "Check"
      await send(page, lang, 0, 'Space')

      // then the 25 messages stand in their exercises, wrap and are not clipped
      const lines = messageLines(page, REQUIRED(lang))
      await expect(lines).toHaveCount(25)
      const fit = await lines.evaluateAll((nodes) =>
        nodes.map((node) => ({
          left: node.getBoundingClientRect().left,
          right: node.getBoundingClientRect().right,
          clipped: node.scrollWidth > node.clientWidth,
          wrap: getComputedStyle(node).overflowWrap,
          inExercise: node.closest('[role="group"]') !== null,
        })),
      )
      for (const message of fit) {
        expect(message.left).toBeGreaterThanOrEqual(0)
        expect(message.right).toBeLessThanOrEqual(width)
        expect(message.clipped).toBe(false)
        expect(message.wrap).toBe('anywhere')
        expect(message.inExercise).toBe(true)
      }
      for (const button of await everyUnit(page).evaluateAll((nodes) =>
        nodes.map((node) => ({
          right: node.getBoundingClientRect().right,
          clipped: node.scrollWidth > node.clientWidth,
        })),
      )) {
        expect(button.right).toBeLessThanOrEqual(width)
        expect(button.clipped).toBe(false)
      }
      await expectNoSideScroll(page, `${width} ${lang}`)

      // and focus is on the first answer box, its ring whole and clear of the tab bar
      const first = box(exercise(page, 1, lang), lang)
      await expect(first).toBeFocused()
      await expect.poll(() => notHidden(first)).toBe(true)
      await expect(first).toHaveCSS('outline-style', 'solid')
      const reach = await first.evaluate((el) => {
        const style = getComputedStyle(el)
        return parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
      })
      expect(reach).toBeGreaterThan(0)
      const bar = (await page
        .getByRole('navigation', { name: t.rail.label })
        .boundingBox())!
      const firstBox = (await first.boundingBox())!
      expect(firstBox.x - reach).toBeGreaterThanOrEqual(0)
      expect(firstBox.x + firstBox.width + reach).toBeLessThanOrEqual(width)
      expect(firstBox.y - reach).toBeGreaterThanOrEqual(0)
      expect(firstBox.y + firstBox.height + reach).toBeLessThanOrEqual(bar.y)

      // and "Check" is full width and not hidden when focused
      const button = sendButton(page, lang)
      await button.focus()
      const sendBox = (await button.boundingBox())!
      expect(sendBox.width).toBeCloseTo(
        (await form(page).boundingBox())!.width,
        0,
      )
      expect(await notHidden(button)).toBe(true)
      expect(sendBox.y + sendBox.height).toBeLessThanOrEqual(bar.y + 1)
    })

    test(`[web-item-reorder/R6-S9] The rows fit a phone screen at ${width} px in ${lang}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      // given four entries all wrong, one with a unit of 100 letters
      const entries = [
        { units: I_LIKE },
        { units: [LONG_WORD, 'short', 'end'] },
        { units: SHE_READS },
        { units: ['we', 'go'] },
      ]
      const seeded = await seed(
        page,
        playwright,
        baseURL,
        [reorder('Long', entries)],
        width,
      )
      await putAnswer(
        page,
        seeded,
        0,
        entries.map(({ units }) => [...units].reverse()),
      )
      if (lang === 'ru') await chooseLanguage(page, 'ru')

      // when the result is shown
      await openLesson(page, seeded, lang)
      const t = copy(lang)
      const word = resultWord(page, t.studentLesson.result.wrong)
      await expect(word).toBeVisible()
      await expect(rowsOf(page, lang)).toHaveCount(0)

      // then every box is marked, its icon inside it and beside the line, the units wrapped
      // inside the line, and the right order under the box wraps and is not clipped
      for (const [at, { units }] of entries.entries()) {
        const own = box(exercise(page, at + 1, lang), lang)
        await expect(own).toHaveAccessibleDescription(
          wrongWith(lang, units.join(' ')),
        )
        const boxed = await own.evaluate((node) => {
          const outer = node.getBoundingClientRect()
          const list = node.querySelector('ol')!
          const own = list.getBoundingClientRect()
          const icon = node.querySelector('svg')!.getBoundingClientRect()
          return {
            inside: icon.right <= outer.right && icon.bottom <= outer.bottom,
            beside: icon.left >= own.right && icon.top < own.bottom,
            units: [...list.querySelectorAll('button')].map((button) => ({
              over: button.getBoundingClientRect().right - own.right,
              clipped: button.scrollWidth > button.clientWidth,
            })),
          }
        })
        expect(boxed.inside).toBe(true)
        expect(boxed.beside).toBe(true)
        expect(boxed.units).toHaveLength(units.length)
        for (const one of boxed.units) {
          expect(one.over).toBeLessThanOrEqual(0.5)
          expect(one.clipped).toBe(false)
        }
        const under = await (
          await messageOf(page, own)
        ).evaluate((node) => ({
          right: node.getBoundingClientRect().right,
          clipped: node.scrollWidth > node.clientWidth,
          wrap: getComputedStyle(node).overflowWrap,
        }))
        expect(under.right).toBeLessThanOrEqual(width)
        expect(under.clipped).toBe(false)
        expect(under.wrap).toBe('anywhere')
      }
      const wordBox = (await word.boundingBox())!
      const lineHeight = parseFloat(
        await word.evaluate((el) => getComputedStyle(el).lineHeight),
      )
      expect(wordBox.height).toBeLessThanOrEqual(lineHeight * 1.5)
      await expectNoSideScroll(page, `${width} ${lang}`)

      // and on the teacher's results page the rows wrap and are not clipped
      const rows = await openTeacherResults(page, seeded, lang)
      await expect(rows).toHaveCount(4)

      // then every part of every row is inside the width and not clipped
      for (const [at, { units }] of entries.entries()) {
        const row = rows.nth(at)
        await expect(row).toContainText(
          t.items.reorder.view.exercise.replace('{{number}}', String(at + 1)),
        )
        await expect(row).toContainText(
          t.items.reorder.result.yourAnswer.replace('{{answer}}', () =>
            [...units].reverse().join(' '),
          ),
        )
        await expect(row).toContainText(
          t.items.reorder.result.rightAnswer.replace('{{answer}}', () =>
            units.join(' '),
          ),
        )
        const fit = await row.locator('p').evaluateAll((nodes) =>
          nodes.map((node) => ({
            right: node.getBoundingClientRect().right,
            clipped:
              node.scrollWidth > node.clientWidth ||
              node.scrollHeight > node.clientHeight,
            inner: Math.max(
              ...[...node.querySelectorAll('span')].map(
                (span) => span.getBoundingClientRect().right,
              ),
              0,
            ),
            wrap: getComputedStyle(node).overflowWrap,
          })),
        )
        expect(fit).toHaveLength(3)
        for (const part of fit) {
          expect(part.right).toBeLessThanOrEqual(width)
          expect(part.inner).toBeLessThanOrEqual(width)
          expect(part.clipped).toBe(false)
          expect(part.wrap).toBe('anywhere')
        }
      }
      await expectNoSideScroll(page, `results ${width} ${lang}`)
    })
  }
}
