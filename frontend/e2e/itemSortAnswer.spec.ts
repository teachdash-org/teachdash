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

// The sort item on the student lesson page (web-item-sort R5 and R6) against the real backend: a
// teacher builds the course through the API and the page is logged in as the assigned student. A
// run is 1280 CSS px wide on desktop-chromium and 360 on the phones, and a test that is for a
// width says so in its title. The hover rules apply only under `@media (hover: hover)`, which
// the phone projects do not match, so the hover lines of a test run on desktop-chromium only.
// The backend answers every request; a held request is only delayed, and a stubbed one says so.

type Lang = 'en' | 'ru'
const copy = (lang: Lang) => (lang === 'ru' ? ru : en)

let phone = false
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  phone = testInfo.project.name !== 'desktop-chromium'
})
const runWidth = () => (phone ? 360 : 1280)

type Column = { title: string; words: string[] }
const sort = (title: string, columns: Column[]): SeedItem => ({
  type: 'sort',
  title,
  payload: { columns },
})

// The content of web-item-sort R3-S1. The student receives the four words shuffled, so a test
// that needs "the first word of the bank" reads it from the page.
const twoColumns: Column[] = [
  { title: 'Animals', words: ['cat', 'dog'] },
  { title: 'Fruit', words: ['apple', 'pear'] },
]
const words = twoColumns.flatMap((column) => column.words)
const animals = sort('Sort them', twoColumns)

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
        parts: [{ title: 'Vocabulary', items }],
      },
    ],
    { targetLanguage: 'en' },
  )
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const fill = (template: string, key: string, value: string) =>
  template.replace(`{{${key}}}`, () => value)

const form = (page: Page, item = 0) => page.locator('form').nth(item)
const bank = (page: Page, lang: Lang = 'en', item = 0) =>
  form(page, item).getByRole('list', {
    name: copy(lang).items.sort.view.bankName,
    exact: true,
  })
const bankWords = (page: Page, lang: Lang = 'en', item = 0) =>
  bank(page, lang, item).getByRole('button')
const bankWord = (page: Page, word: string, lang: Lang = 'en', item = 0) =>
  bank(page, lang, item).getByRole('button', { name: word, exact: true })
// A column by its title: the group's name is the title and the count line.
const column = (page: Page, title: string, item = 0) =>
  form(page, item).getByRole('group', {
    name: new RegExp(`^${escape(title)} `),
  })
const placed = (page: Page, title: string, item = 0) =>
  column(page, title, item).locator('ul button')
const put = (page: Page, title: string, lang: Lang = 'en', item = 0) =>
  form(page, item).getByRole('button', {
    name: fill(copy(lang).items.sort.view.targetFor, 'title', title),
    exact: true,
  })
const again = (page: Page, lang: Lang = 'en', item = 0) =>
  form(page, item).getByRole('button', {
    name: copy(lang).items.sort.view.startAgain,
    exact: true,
  })
// Every button of the View: the bank words, "Put here", the placed words and "Start again".
const viewButtons = (page: Page, item = 0) =>
  form(page, item).locator('button[type="button"]')
const sendButton = (page: Page, lang: Lang = 'en', item = 0) =>
  form(page, item).getByRole('button', {
    name: copy(lang).studentLesson.check,
    exact: true,
  })
// The result line of an item ("Not correct"), not the hidden words of the marks.
const resultWord = (page: Page, text: string, item = 0) =>
  form(page, item)
    .locator('p > span')
    .filter({ hasText: new RegExp(`^${text}$`) })
// The rows, which only the teacher's results page draws; a student page has none.
const rowsOf = (page: Page, lang: Lang = 'en') =>
  page.getByRole('list', {
    name: copy(lang).items.sort.result.perWord,
    exact: true,
  })
// The placed words of a student page that show a mark.
const markedWords = (page: Page, item = 0) =>
  form(page, item)
    .locator('[role="group"] ul button')
    .filter({ has: page.locator('svg') })
// A word of the View by its text, wherever it stands.
const wordButton = (page: Page, word: string) =>
  form(page).locator('ul').getByRole('button', { name: word, exact: true })
// The right-answer line under a wrong word.
const rightLineOf = (button: Locator) => button.locator('xpath=../span')
const rightLine = (lang: Lang, title: string) =>
  fill(copy(lang).items.sort.result.rightAnswer, 'answer', title)
const wrongSays = (lang: Lang, title: string) =>
  `${copy(lang).studentLesson.result.wrong} ${rightLine(lang, title)}`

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
// The frame's own live region (a direct child of the form), apart from the View's.
const frameStatus = (page: Page, item = 0) =>
  form(page, item).locator(':scope > [role="status"]')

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
    await expect(markedWords(page).first()).toHaveAccessibleDescription(
      copy(lang).studentLesson.result.correct,
    )
  } else {
    await expect(sendButton(page, lang).first()).toBeVisible()
  }
  await settle(page)
}

// Picks a word of the bank and puts it in a column.
async function place(
  page: Page,
  word: string,
  title: string,
  lang: Lang = 'en',
  item = 0,
) {
  await bankWord(page, word, lang, item).click()
  await put(page, title, lang, item).click()
}

async function placeAll(page: Page, columns: Column[], item = 0) {
  for (const one of columns) {
    for (const word of one.words) {
      await place(page, word, one.title, 'en', item)
    }
  }
}

// Presses Check the way a keyboard user does (Safari does not focus a button on a click).
async function send(
  page: Page,
  lang: Lang = 'en',
  key: 'Enter' | 'Space' = 'Enter',
  item = 0,
) {
  await sendButton(page, lang, item).focus()
  await page.keyboard.press(key)
}

const answerPath = (seeded: Seeded, itemIndex: number) =>
  `/api/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/items/${seeded.lessons[0].itemIds[itemIndex]}/answer`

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

// The teacher replaces the columns of an item of the lesson through the API (the page stays
// logged in as the student).
async function teacherEdit(
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  seeded: Seeded,
  itemIndex: number,
  columns: Column[],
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
    data: { version: item.version, title: item.title, payload: { columns } },
  })
  expect(edited.status(), 'the teacher edits the item').toBe(200)
  await context.dispose()
}

// What the page sends: the path and the body of every answer PUT, in order.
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
    // After `release()`: waits until the held requests are on their way, then removes the hold.
    stop: async () => {
      await Promise.all(answered)
      await page.unroute(pattern, handler)
    },
  }
}

// Answers every PUT of an answer with a stubbed 400 of these unit errors.
async function stubInvalid(page: Page, fields: [string, string][]) {
  await page.route(ANSWER_PUT, (route) =>
    route.fulfill({
      status: 400,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        status: 400,
        code: 'VALIDATION_FAILED',
        errors: fields.map(([field, code]) => ({ field, code })),
      }),
    }),
  )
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

// Whether the run's pointer hovers (the hover rules are under `@media (hover: hover)`).
const canHover = (page: Page) =>
  page.evaluate(() => matchMedia('(hover: hover)').matches)

// Switches the border and fill transition off (reduced motion), so that a colour read after a
// hover or a press is the settled one and not the start of the transition.
async function withoutTransitions(page: Page, item: Locator) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(item).toHaveCSS('transition-duration', '0s')
}

const REQUIRED = (lang: Lang) => copy(lang).items.sort.unitErrors.REQUIRED
const INVALID = (lang: Lang) => copy(lang).items.sort.unitErrors.invalid

// The message of a marked word or column: the element its `aria-describedby` names.
const messageOf = (page: Page, marked: Locator) =>
  marked
    .getAttribute('aria-describedby')
    .then((id) => page.locator(`[id="${id}"]`))

// The size of a word button and where its text stands in it: the strong border takes its width
// from the padding, so none of the four moves when the word is marked.
function shapeOf(word: Locator) {
  return word.evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    const text = range.getBoundingClientRect()
    const own = el.getBoundingClientRect()
    return {
      width: own.width,
      height: own.height,
      x: text.x - own.x,
      y: text.y - own.y,
    }
  })
}

const sizeOf = (locator: Locator) =>
  locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { width: r.width, height: r.height }
  })

// --- R5: the send ---------------------------------------------------------------------------

test('[web-item-sort/R5-S3] Send sends one list of words per column in the order of the placing, and the backend stores it', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given two sort items, the first with cat and dog in "Animals", apple and pear in "Fruit"
  const seeded = await seed(page, playwright, baseURL, [animals, animals])
  await openLesson(page, seeded)
  const sent = sentAnswers(page)
  const calls = traceCalls(page)
  await placeAll(page, twoColumns)

  // when the student presses "Check"
  await send(page)

  // then exactly one PUT for this item with one list per column, then one read
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()
  await expect(markedWords(page)).toHaveCount(4)
  for (const word of words) {
    await expect(wordButton(page, word)).toHaveAccessibleDescription(
      en.studentLesson.result.correct,
    )
  }
  await settle(page)
  const first = [
    ['cat', 'dog'],
    ['apple', 'pear'],
  ]
  expect(sent).toEqual([
    { path: answerPath(seeded, 0), body: { answer: first } },
  ])
  expect(calls).toEqual(['PUT answer', 'GET answers'])

  const storedAnswer = async (item = 0) => {
    const response = await page.request.get(
      `/api/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/answers`,
      { headers: { Accept: ACCEPT } },
    )
    const entries = (await response.json()) as {
      itemId: string
      answer: unknown
    }[]
    return entries.find((one) => one.itemId === seeded.lessons[0].itemIds[item])
      ?.answer
  }
  // and the backend stored and returns the same arrays
  expect(await storedAnswer()).toEqual(first)

  // and in a second run, on the second item (a word once right keeps its column), all four
  // words stand in "Animals", the second list is []
  for (const word of ['pear', 'apple', 'dog', 'cat']) {
    await place(page, word, 'Animals', 'en', 1)
  }
  await send(page, 'en', 'Enter', 1)
  await expect(resultWord(page, en.studentLesson.result.wrong, 1)).toBeVisible()
  await expect.poll(() => sent.length).toBe(2)
  const second = [['pear', 'apple', 'dog', 'cat'], []]
  expect(sent[1]).toEqual({
    path: answerPath(seeded, 1),
    body: { answer: second },
  })
  expect(await storedAnswer(1)).toEqual(second)
  expect(await storedAnswer()).toEqual(first)
})

test('[web-item-sort/R5-S3] Enter and Space on a word, "Put here" and "Start again" press it and never send, and Tab walks the View and then Send', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given a sort item with nothing placed
  const seeded = await seed(page, playwright, baseURL, [animals])
  await openLesson(page, seeded)
  const sent = sentAnswers(page)
  const calls = traceCalls(page)
  const order = await bankWords(page).allTextContents()
  expect([...order].sort()).toEqual([...words].sort())
  await expect(viewButtons(page)).toHaveCount(7)
  await expect(form(page).locator('button[type="submit"]')).toHaveCount(1)
  await expect(form(page).locator('button')).toHaveCount(8)

  const walk = async (stops: Locator[]) => {
    await stops[0].focus()
    for (const stop of stops.slice(1)) {
      await page.keyboard.press(tabKey(browserName))
      await expect(stop).toBeFocused()
    }
  }
  // then, with nothing picked, Tab walks the bank words and then "Check": both "Put here" and
  // "Start again" are disabled
  await walk([...order.map((w) => bankWord(page, w)), sendButton(page)])

  // and Enter on a bank word picks it, Space on "Put here" places it, and nothing is sent
  await bankWord(page, 'cat').focus()
  await page.keyboard.press('Enter')
  await expect(bankWord(page, 'cat')).toHaveAttribute('aria-pressed', 'true')
  await put(page, 'Animals').focus()
  await page.keyboard.press('Space')
  await expect(placed(page, 'Animals')).toHaveText(['cat'])

  // and with "apple" picked the order is the bank, per column "Put here" and its words, then
  // "Start again" and "Check"
  await bankWord(page, 'apple').focus()
  await page.keyboard.press('Space')
  await walk([
    ...order.filter((w) => w !== 'cat').map((w) => bankWord(page, w)),
    put(page, 'Animals'),
    placed(page, 'Animals').first(),
    put(page, 'Fruit'),
    again(page),
    sendButton(page),
  ])
  await expect(form(page).locator('[tabindex]')).toHaveCount(0)

  // and Enter on "Put here" places, Space on a placed word takes it back, Enter on "Start
  // again" clears, all without a send
  await put(page, 'Fruit').focus()
  await page.keyboard.press('Enter')
  await expect(placed(page, 'Fruit')).toHaveText(['apple'])
  await placed(page, 'Fruit').first().focus()
  await page.keyboard.press('Space')
  await expect(placed(page, 'Fruit')).toHaveCount(0)
  await again(page).focus()
  await page.keyboard.press('Enter')
  await expect(bankWords(page)).toHaveCount(4)
  await settle(page)
  expect(sent).toEqual([])
  expect(calls).toEqual([])
  await expect(form(page).locator('[aria-invalid]')).toHaveCount(0)

  // and only "Check" sends
  await placeAll(page, twoColumns)
  await send(page, 'en', 'Space')
  await expect(placed(page, 'Animals').first()).toHaveAccessibleDescription(
    en.studentLesson.result.correct,
  )
  expect(sent).toHaveLength(1)
})

for (const [variant, lang, catPlaced] of [
  ['nothing placed', 'en', false],
  ['nothing placed, in Russian', 'ru', false],
  ['"cat" placed', 'en', true],
] as const) {
  test(`[web-item-sort/R5-S4] Loose words stop the send, every one is marked under one message and the first takes focus (${variant})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a sort item
    const seeded = await seed(page, playwright, baseURL, [animals])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang)
    const calls = traceCalls(page)
    if (catPlaced) await place(page, 'cat', 'Animals', lang)
    const loose = await bankWords(page, lang).allTextContents()
    expect(loose).toHaveLength(catPlaced ? 3 : 4)
    const shapes = new Map<string, Awaited<ReturnType<typeof shapeOf>>>()
    for (const word of loose) {
      shapes.set(word, await shapeOf(bankWord(page, word, lang)))
    }

    // when the student presses "Check" from the keyboard
    await send(page, lang, 'Space')

    // then every loose word carries the danger border, at its old size, and names one message
    const strong = await borderWidthOf(page, '--border-width-strong')
    const colour = await tokenOf(page, 'color', '--color-danger-text')
    const ids = new Set<string | null>()
    for (const word of loose) {
      const button = bankWord(page, word, lang)
      await expect(button).toHaveAttribute('aria-invalid', 'true')
      await expect(button).toHaveCSS('border-top-width', strong)
      await expect(button).toHaveCSS('border-top-color', colour)
      ids.add(await button.getAttribute('aria-describedby'))
      const after = await shapeOf(button)
      const was = shapes.get(word)!
      for (const key of Object.keys(was) as (keyof typeof was)[]) {
        expect(Math.abs(after[key] - was[key]), `${word} ${key}`).toBeLessThan(
          0.5,
        )
      }
    }
    expect(ids.size).toBe(1)
    const message = await messageOf(page, bankWord(page, loose[0], lang))
    await expect(message).toHaveText(REQUIRED(lang))
    await expect(message.locator('svg')).toHaveCount(1)
    await expect(page.getByText(REQUIRED(lang), { exact: true })).toHaveCount(1)

    // and no column and no placed word is marked, no alert and no banner
    await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(
      loose.length,
    )
    await expect(form(page).getByRole('alert')).toHaveCount(0)
    await expect(
      page.getByText(copy(lang).studentLesson.sendFailed),
    ).toHaveCount(0)

    // and focus is on the first loose word, with its ring
    const first = bankWord(page, loose[0], lang)
    await expect(first).toBeFocused()
    expect(await first.evaluate((el) => el.matches(':focus-visible'))).toBe(
      true,
    )

    // and nothing is sent, "Check" is enabled with its label, the result region is empty
    await settle(page)
    expect(calls).toEqual([])
    await expect(sendButton(page, lang)).toBeEnabled()
    await expect(frameStatus(page)).toHaveText('')

    // and a hover keeps the danger border (desktop; the phones do not hover)
    if (await canHover(page)) {
      await withoutTransitions(page, first)
      for (const word of loose) {
        await bankWord(page, word, lang).hover()
        await expect(bankWord(page, word, lang)).toHaveCSS(
          'border-top-color',
          colour,
        )
      }
    }
  })
}

test('[web-item-sort/R5-S5] A picked marked word keeps the accent fill under the danger border', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the fill of a picked unmarked word
  const seeded = await seed(page, playwright, baseURL, [animals])
  await openLesson(page, seeded)
  const pear = bankWord(page, 'pear')
  await withoutTransitions(page, pear)
  await pear.click()
  await expect(pear).toHaveAttribute('aria-pressed', 'true')
  const fillColour = await pear.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  )
  expect(fillColour).toBe(
    await tokenOf(page, 'background-color', '--color-accent-subtle'),
  )
  await pear.click()
  await expect(pear).toHaveAttribute('aria-pressed', 'false')

  // when the send is refused and the marked word is picked
  await send(page)
  await expect(pear).toHaveAttribute('aria-invalid', 'true')
  await pear.click()

  // then the pick clears no mark: the fill of a picked word, the strong danger border
  await expect(pear).toHaveAttribute('aria-pressed', 'true')
  await expect(pear).toHaveAttribute('aria-invalid', 'true')
  await expect(pear).toHaveCSS('background-color', fillColour)
  await expect(pear).toHaveCSS(
    'border-top-width',
    await borderWidthOf(page, '--border-width-strong'),
  )
  await expect(pear).toHaveCSS(
    'border-top-color',
    await tokenOf(page, 'color', '--color-danger-text'),
  )
})

// The border colour of every word of the View, with the pointer away from them.
async function wordBorders(page: Page) {
  await page.mouse.move(0, 0)
  return form(page)
    .locator('ul button')
    .evaluateAll((nodes) =>
      nodes.map((node) => getComputedStyle(node).borderTopColor),
    )
}

// The disabled look of every button of the View: the opacity, the cursor, and under a hover no
// change of the border (the colour each word had while enabled).
async function expectDisabledLook(page: Page, borders: string[]) {
  const opacity = await tokenOf(page, 'opacity', '--opacity-disabled')
  const hovers = await canHover(page)
  for (const button of await viewButtons(page).all()) {
    await expect(button).toBeDisabled()
    await expect(button).toHaveCSS('opacity', opacity)
    await expect(button).toHaveCSS('cursor', 'not-allowed')
  }
  if (!hovers) return
  const all = await form(page).locator('ul button').all()
  expect(all).toHaveLength(borders.length)
  for (const [index, word] of all.entries()) {
    await word.hover({ force: true })
    await expect(word).toHaveCSS('border-top-color', borders[index])
  }
}

test('[web-item-sort/R5-S6] While the send and the re-read are held the View is disabled, and focus comes back to Send', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a sort item with every word placed
  const seeded = await seed(page, playwright, baseURL, [animals])
  await openLesson(page, seeded)
  const sent = sentAnswers(page)
  // one word of each column swapped, so the result is wrong and "Check" stays
  await placeAll(page, [
    { title: 'Animals', words: ['cat', 'apple'] },
    { title: 'Fruit', words: ['dog', 'pear'] },
  ])
  await withoutTransitions(page, placed(page, 'Animals').first())
  const idle = (await sendButton(page).boundingBox())!

  // `borders` and `marks`: what the words looked like before the send
  const busy = async (borders: string[], marks: number) => {
    await expectDisabledLook(page, borders)
    // the marks stay while disabled
    await expect(markedWords(page)).toHaveCount(marks)
    await expect(placed(page, 'Animals')).toHaveText(['cat', 'apple'])
    await expect(placed(page, 'Fruit')).toHaveText(['dog', 'pear'])
    const sending = form(page).getByRole('button', {
      name: en.studentLesson.checking,
    })
    await expect(sending).toBeDisabled()
    expect(Math.round((await sending.boundingBox())!.width)).toBe(
      Math.round(idle.width),
    )
  }

  // when "Check" is pressed with the PUT held and a second submit is dispatched in code
  const first = await hold(page, ANSWER_PUT, 'PUT')
  await expect(markedWords(page)).toHaveCount(0)
  const unchecked = await wordBorders(page)
  await send(page)
  await busy(unchecked, 0)
  await form(page).evaluate((node) => (node as HTMLFormElement).requestSubmit())
  await settle(page)
  first.release()
  await first.stop()

  // then one PUT only, the View is enabled with the same placements and focus is on "Check"
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  expect(sent).toHaveLength(1)
  await expect(placed(page, 'Animals').first()).toBeEnabled()
  await expect(again(page)).toBeEnabled()
  await expect(placed(page, 'Fruit')).toHaveText(['dog', 'pear'])
  await expect(sendButton(page)).toBeFocused()

  // and the same in the second run, the PUT answered and the re-read held
  const second = await hold(page, ANSWERS, 'GET')
  await expect(markedWords(page)).toHaveCount(4)
  const checked = await wordBorders(page)
  await send(page)
  await busy(checked, 4)
  second.release()
  await second.stop()
  await expect(placed(page, 'Animals').first()).toBeEnabled()
  await expect(sendButton(page)).toBeFocused()
  expect(sent).toHaveLength(2)
})

test('[web-item-sort/R5-S6] With the stored answers failing to load every word, "Put here", "Start again" and Send are held', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [animals])
  const calls = traceCalls(page)
  await page.route(ANSWERS, (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
    }),
  )
  await openLesson(page, seeded)
  await expect(page.getByText(en.studentLesson.answersFailed)).toBeVisible()
  await expect(bankWords(page)).toHaveCount(4)
  await expect(viewButtons(page)).toHaveCount(7)
  const control = await tokenOf(page, 'color', '--color-control-border')
  await expectDisabledLook(page, [control, control, control, control])
  await expect(sendButton(page)).toBeDisabled()
  await sendButton(page).click({ force: true })
  await settle(page)
  expect(calls.filter((call) => call.startsWith('PUT'))).toEqual([])
})

test('[web-item-sort/R5-S7] A 400 at a column marks that column at 360 and keeps its size', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a sort item with every word placed at 360 and a stubbed 400 at both columns
  const seeded = await seed(page, playwright, baseURL, [animals], 360)
  await openLesson(page, seeded)
  await placeAll(page, twoColumns)
  await stubInvalid(page, [
    ['answer[0]', 'INVALID_FORMAT'],
    ['answer[1]', 'INVALID_TYPE'],
  ])
  const before = [
    await sizeOf(column(page, 'Animals')),
    await sizeOf(column(page, 'Fruit')),
  ]

  // when the student sends
  await send(page)

  // then each named column has the strong danger border at its old size, its message below
  const strong = await borderWidthOf(page, '--border-width-strong')
  const colour = await tokenOf(page, 'color', '--color-danger-text')
  for (const [at, title] of ['Animals', 'Fruit'].entries()) {
    const box = column(page, title)
    await expect(box).toHaveAttribute('aria-invalid', 'true')
    await expect(box).toHaveAttribute('tabindex', '-1')
    await expect(box).toHaveCSS('border-top-width', strong)
    await expect(box).toHaveCSS('border-top-color', colour)
    const after = await sizeOf(box)
    expect(Math.abs(after.width - before[at].width), title).toBeLessThan(0.5)
    expect(Math.abs(after.height - before[at].height), title).toBeLessThan(0.5)
    const message = await messageOf(page, box)
    await expect(message).toHaveText(INVALID('en'))
    await expect(message.locator('svg')).toHaveCount(1)
    const boxRect = (await box.boundingBox())!
    expect((await message.boundingBox())!.y).toBeGreaterThanOrEqual(
      boxRect.y + boxRect.height,
    )
  }

  // and focus is on the first marked column, no word is marked, no alert and no banner
  await expect(column(page, 'Animals')).toBeFocused()
  await expect(form(page).locator('button[aria-invalid]')).toHaveCount(0)
  await expect(form(page).getByRole('alert')).toHaveCount(0)
  await expect(page.getByText(en.studentLesson.answerInvalid)).toHaveCount(0)
})

// --- R6: the result and the stored answer ---------------------------------------------------

test('[web-item-sort/R6-S1] At 1280 the icon, the word and its column stand on one line', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the item answered right, at 1280
  const seeded = await seed(page, playwright, baseURL, [animals], 1280)
  await putAnswer(
    page,
    seeded,
    0,
    twoColumns.map((one) => one.words),
  )

  // when the result is shown
  await openLesson(page, seeded, 'en', true)
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()

  // then there is no list, and each word has the icon inside its button, on the line of its text
  await expect(markedWords(page)).toHaveCount(4)
  await expect(rowsOf(page)).toHaveCount(0)
  const strong = await borderWidthOf(page, '--border-width-strong')
  const edge = await tokenOf(page, 'color', '--color-success-text')
  const fillColour = await tokenOf(
    page,
    'background-color',
    '--color-success-background',
  )
  const small = await tokenOf(page, 'width', '--icon-size-small')
  for (const word of words) {
    const button = wordButton(page, word)
    await expect(button).toHaveAccessibleDescription(
      en.studentLesson.result.correct,
    )
    await expect(button).toHaveCSS('border-top-width', strong)
    await expect(button).toHaveCSS('border-top-color', edge)
    await expect(button).toHaveCSS('background-color', fillColour)
    await expect(button.locator('svg')).toHaveCSS('width', small)
    const at = await button.evaluate((el) => {
      const text = el.firstElementChild!.getBoundingClientRect()
      const icon = el.querySelector('svg')!.getBoundingClientRect()
      return {
        top: text.top,
        bottom: text.bottom,
        right: text.right,
        middle: icon.top + icon.height / 2,
        left: icon.left,
      }
    })
    expect(at.middle).toBeGreaterThan(at.top)
    expect(at.middle).toBeLessThan(at.bottom)
    expect(at.left).toBeGreaterThanOrEqual(at.right)
  }
  await expect(form(page).locator('[role="group"][aria-invalid]')).toHaveCount(
    0,
  )

  // and on the teacher's results page the rows stay
  const rows = await openTeacherResults(page, seeded, 'en')
  await expect(rows).toHaveCount(4)

  // then the row of "cat" reads the word and its column on the line of its icon
  const row = rows.nth(0)
  const sent = fill(en.items.sort.result.yourColumn, 'title', 'Animals')
  await expect(row).toHaveText(new RegExp(`^Correct\\s*cat\\s*${sent}$`))
  await expect(row.locator('span[lang="en"]')).toHaveText(['cat', 'Animals'])
  const read = await row.evaluate((el) => {
    const icon = el.querySelector('svg')!.getBoundingClientRect()
    const body = el.lastElementChild!
    // every shown piece of text: the hidden result word is the first child
    const tops: number[] = []
    const bottoms: number[] = []
    const range = document.createRange()
    for (const node of [...body.childNodes].slice(1)) {
      range.selectNodeContents(node)
      for (const rect of range.getClientRects()) {
        tops.push(rect.top)
        bottoms.push(rect.bottom)
      }
    }
    return {
      pieces: tops.length,
      spread: Math.max(...tops) - Math.min(...tops),
      top: Math.min(...tops),
      bottom: Math.max(...bottoms),
      icon: icon.top + icon.height / 2,
    }
  })
  expect(read.pieces).toBeGreaterThanOrEqual(2)
  expect(read.spread).toBeLessThanOrEqual(2)
  expect(read.icon).toBeGreaterThan(read.top)
  expect(read.icon).toBeLessThan(read.bottom)
})

test('[web-item-sort/R6-S6] A reload shows the sent words in their columns in the order sent, and the result', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given two sort items, "dog" placed in "Animals" and the others in "Fruit" in the first
  const seeded = await seed(page, playwright, baseURL, [animals, animals])
  await openLesson(page, seeded)
  await place(page, 'dog', 'Animals')
  for (const word of ['cat', 'apple', 'pear']) {
    await place(page, word, 'Fruit')
  }
  await send(page)
  await expect(markedWords(page)).toHaveCount(4)

  // when the page is reloaded
  await page.reload()
  await expect(sendButton(page).first()).toBeVisible()
  await expect(markedWords(page)).toHaveCount(4)
  await settle(page)

  // then the first item shows the words in their columns, in order, and the result
  await expect(placed(page, 'Animals')).toHaveText(['dog'])
  await expect(placed(page, 'Fruit')).toHaveText(['cat', 'apple', 'pear'])
  await expect(bankWords(page)).toHaveCount(0)
  await expect(
    form(page).getByText(en.items.sort.view.bankEmpty, { exact: true }),
  ).toBeVisible()
  await expect(again(page)).toBeEnabled()
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expect(wordButton(page, 'cat')).toHaveAccessibleDescription(
    wrongSays('en', 'Animals'),
  )
  for (const word of ['dog', 'apple', 'pear']) {
    await expect(wordButton(page, word)).toHaveAccessibleDescription(
      en.studentLesson.result.correct,
    )
  }
  await expect(rowsOf(page)).toHaveCount(0)

  // and nothing is announced (the View's status and the frame's) and focus does not move
  await expect(form(page).locator('[role="status"]')).toHaveText(['', ''])
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe(
    'BODY',
  )

  // and the second item has every word in the bank and no result
  await expect(bankWords(page, 'en', 1)).toHaveCount(4)
  await expect(markedWords(page, 1)).toHaveCount(0)
  await expect(resultWord(page, en.studentLesson.result.wrong, 1)).toHaveCount(
    0,
  )
  await expect(
    resultWord(page, en.studentLesson.result.correct, 1),
  ).toHaveCount(0)
})

test('[web-item-sort/R6-S7] After the teacher edits the item it shows the note, the words that still exist and no rows', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item sent as [cat, apple], [dog, pear] through "Check"
  const seeded = await seed(page, playwright, baseURL, [animals])
  await openLesson(page, seeded)
  await place(page, 'cat', 'Animals')
  await place(page, 'apple', 'Animals')
  await place(page, 'dog', 'Fruit')
  await place(page, 'pear', 'Fruit')
  await send(page)
  await expect(markedWords(page)).toHaveCount(4)

  // when the teacher removes "apple" and adds "fig", and the page is shown again
  await teacherEdit(playwright, baseURL, seeded, 0, [
    { title: 'Animals', words: ['cat', 'dog'] },
    { title: 'Fruit', words: ['pear', 'fig'] },
  ])
  await page.reload()
  await expect(sendButton(page)).toBeVisible()
  const note = form(page)
    .getByRole('status')
    .filter({ hasText: en.studentLesson.itemChanged })
  await expect(note).toBeVisible()
  await settle(page)

  // then the note stands above the item result line, with no rows and no mark
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expect(rowsOf(page)).toHaveCount(0)
  await expect(markedWords(page)).toHaveCount(0)
  await expect(form(page).locator('ul button svg')).toHaveCount(0)
  await expect(form(page).getByText(/^Right answer:/)).toHaveCount(0)
  const noteBox = (await note.boundingBox())!
  const wordBox = (await resultWord(
    page,
    en.studentLesson.result.wrong,
  ).boundingBox())!
  expect(noteBox.y + noteBox.height).toBeLessThanOrEqual(wordBox.y)

  // and the words that still exist keep their columns, "fig" is loose, "apple" is nowhere
  await expect(placed(page, 'Animals')).toHaveText(['cat'])
  await expect(placed(page, 'Fruit')).toHaveText(['dog', 'pear'])
  await expect(bankWords(page)).toHaveText(['fig'])
  await expect(
    form(page).getByRole('button', { name: 'apple', exact: true }),
  ).toHaveCount(0)
})

// --- R5-S10, R6-S8: the phone ---------------------------------------------------------------

const hundred = (lang: Lang) => (lang === 'ru' ? 'я' : 'a').repeat(100)

// Ten columns of five words: the first word has 100 letters and the tenth title has too.
function many(lang: Lang): Column[] {
  return Array.from({ length: 10 }, (_, at) => ({
    title:
      at === 9
        ? hundred(lang)
        : `${lang === 'ru' ? 'Группа' : 'Group'} ${at + 1}`,
    words: Array.from({ length: 5 }, (__, word) =>
      at === 0 && word === 0
        ? hundred(lang)
        : `${lang === 'ru' ? 'слово' : 'word'}${at + 1}${'abcde'[word]}`,
    ),
  }))
}

// Each element's box inside the window's width and nothing of its content cut off.
async function expectFits(elements: Locator, width: number, what: string) {
  for (const [at, box] of (
    await elements.evaluateAll((nodes) =>
      nodes.map((node) => {
        const r = node.getBoundingClientRect()
        return {
          left: r.left,
          right: r.right,
          overflow: node.scrollWidth - node.clientWidth,
          clamp: getComputedStyle(node).textOverflow,
        }
      }),
    )
  ).entries()) {
    expect(box.left, `${what} ${at}: left`).toBeGreaterThanOrEqual(0)
    expect(box.right, `${what} ${at}: right`).toBeLessThanOrEqual(width)
    expect(box.overflow, `${what} ${at}: overflow`).toBeLessThanOrEqual(0)
    expect(box.clamp, `${what} ${at}: clamp`).toBe('clip')
  }
}

// The number of lines the element's text takes.
const linesOf = (locator: Locator) =>
  locator.evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    return new Set([...range.getClientRects()].map((r) => Math.round(r.top)))
      .size
  })

// The element lies whole in the window, above the tab bar, with a point of it on top.
async function expectInView(page: Page, locator: Locator, lang: Lang) {
  const bar = page.getByRole('navigation', { name: copy(lang).rail.label })
  await expect
    .poll(async () => {
      const box = (await locator.boundingBox())!
      const barTop = (await bar.boundingBox())!.y
      // a scroll to the element can leave a fraction of a pixel above the window
      return box.y >= -0.5 && box.y + box.height <= barTop + 0.5
    })
    .toBe(true)
  expect(await notHidden(locator)).toBe(true)
}

for (const width of [360, 320]) {
  for (const lang of ['en', 'ru'] as const) {
    test(`[web-item-sort/R5-S10] The marks, the messages and Send fit a phone at ${width} px in ${lang}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      test.setTimeout(90_000)
      // given ten columns and 50 words, one word and one title of 100 letters, nothing placed
      const columns = many(lang)
      const seeded = await seed(
        page,
        playwright,
        baseURL,
        [sort('Many', columns)],
        width,
      )
      if (lang === 'ru') await chooseLanguage(page, 'ru')
      await openLesson(page, seeded, lang)
      const loose = bankWords(page, lang)
      await expect(loose).toHaveCount(50)

      // when the student presses "Check" with the page scrolled to it
      await send(page, lang, 'Space')

      // then the words, the message and the columns wrap inside the width, nothing is clipped
      await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(50)
      const first = loose.first()
      await expect(first).toBeFocused()
      await expectFits(loose, width, 'word')
      const long = bankWord(page, hundred(lang), lang)
      expect(await linesOf(long)).toBeGreaterThan(1)
      const message = await messageOf(page, first)
      await expect(message).toHaveText(REQUIRED(lang))
      await expectFits(message, width, 'message')
      const groups = form(page).getByRole('group')
      await expect(groups).toHaveCount(10)
      await expectFits(groups, width, 'column')
      const title = form(page).getByRole('heading', {
        name: hundred(lang),
        exact: true,
      })
      expect(await linesOf(title)).toBeGreaterThan(1)
      await expectFits(title, width, 'title')
      await expectNoSideScroll(page, `${width} ${lang}`)

      // and the first loose word is in view, clear of the tab bar, and "Check" is full width
      await expectInView(page, first, lang)
      const sendBox = (await sendButton(page, lang).boundingBox())!
      expect(sendBox.width).toBeCloseTo(
        (await form(page).boundingBox())!.width,
        0,
      )

      // and in a further run every word is placed and a stubbed 400 names the tenth column
      await putAnswer(
        page,
        seeded,
        0,
        // each word in the column next to its own: a wrong result keeps "Check"
        columns.map((_, at) => columns[(at + 1) % 10].words),
      )
      await page.reload()
      await expect(markedWords(page)).toHaveCount(50)
      await settle(page)
      await stubInvalid(page, [['answer[9]', 'INVALID_FORMAT']])
      await send(page, lang, 'Space')
      const marked = form(page).locator('[role="group"][aria-invalid="true"]')
      await expect(marked).toHaveCount(1)
      await expect(marked).toBeFocused()
      // the words of the named column have no mark, the other 45 keep theirs
      await expect(marked.locator('ul button')).toHaveCount(5)
      await expect(marked.locator('ul button svg')).toHaveCount(0)
      await expect(marked.locator('li > span')).toHaveCount(0)
      await expect(markedWords(page)).toHaveCount(45)
      await expect(
        marked.getByRole('heading', { name: hundred(lang), exact: true }),
      ).toBeVisible()
      const invalid = await messageOf(page, marked)
      await expect(invalid).toHaveText(INVALID(lang))
      await expectFits(invalid, width, 'column message')
      await expectFits(groups, width, 'marked column')
      await expectNoSideScroll(page, `${width} ${lang} at a column`)
      await expectInView(page, marked, lang)
    })

    test(`[web-item-sort/R6-S8] The rows fit a phone screen at ${width} px in ${lang}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      // the student's page and then the teacher's, both with 50 words
      test.setTimeout(90_000)
      // given every one of the 50 words sent in the column next to its own
      const columns = many(lang)
      const seeded = await seed(
        page,
        playwright,
        baseURL,
        [sort('Many', columns)],
        width,
      )
      await putAnswer(
        page,
        seeded,
        0,
        columns.map((_, at) => columns[(at + 1) % 10].words),
      )
      if (lang === 'ru') await chooseLanguage(page, 'ru')

      // when the result is shown
      await openLesson(page, seeded, lang)
      const t = copy(lang)
      const word = resultWord(page, t.studentLesson.result.wrong)
      await expect(word).toBeVisible()

      // then the 50 words are marked wrong, with the icon in the button, and no rows
      await expect(markedWords(page)).toHaveCount(50)
      await expect(rowsOf(page, lang)).toHaveCount(0)
      await settle(page)
      const edge = await tokenOf(page, 'color', '--color-danger-text')
      expect(
        await markedWords(page).evaluateAll((nodes) =>
          nodes.map((node) => getComputedStyle(node).borderTopColor),
        ),
      ).toEqual(Array.from({ length: 50 }, () => edge))

      // and the words and their lines wrap, are not clipped and stay inside their column
      const lines = form(page).locator('[role="group"] li > span')
      await expect(lines).toHaveCount(50)
      await expectFits(markedWords(page), width, 'word')
      await expectFits(lines, width, 'right answer')
      const groups = form(page).getByRole('group')
      await expectFits(groups, width, 'column')
      const whole = (await form(page).boundingBox())!.width
      for (const group of await groups.all()) {
        expect((await group.boundingBox())!.width).toBeLessThanOrEqual(
          whole + 0.5,
        )
        expect(
          await group.evaluate((el) => {
            const own = el.getBoundingClientRect()
            return [...el.querySelectorAll('li > *')].every((child) => {
              const rect = child.getBoundingClientRect()
              return (
                rect.left >= own.left - 0.5 && rect.right <= own.right + 0.5
              )
            })
          }),
        ).toBe(true)
      }
      // the long word of the first column was sent in the tenth, under the long title
      const long = wordButton(page, hundred(lang))
      await expect(long).toHaveAccessibleDescription(
        wrongSays(lang, columns[0].title),
      )
      expect(await linesOf(long.locator('span').first())).toBeGreaterThan(1)
      const longTitle = lines
        .filter({ hasText: rightLine(lang, hundred(lang)) })
        .first()
      expect(
        await linesOf(longTitle.locator(':scope > span').last()),
      ).toBeGreaterThan(1)

      // and the item result wraps whole
      await expectFits(word.locator('xpath=..'), width, 'result line')
      await expectNoSideScroll(page, `${width} ${lang}`)

      // and on the teacher's results page the rows wrap and are not clipped
      const rows = await openTeacherResults(page, seeded, lang)
      await expect(rows).toHaveCount(50)
      await settle(page)
      await expectFits(rows, width, 'row')
      await expectFits(rows.locator('div'), width, 'row text')
      const yours = (title: string) =>
        fill(t.items.sort.result.yourColumn, 'title', title)
      const longRow = rows.filter({ hasText: yours(hundred(lang)) }).first()
      await expect(longRow).toContainText(hundred(lang))
      await expect(longRow).toContainText(rightLine(lang, columns[0].title))
      const label = longRow.getByText(hundred(lang), { exact: true }).first()
      expect(await linesOf(label)).toBeGreaterThan(1)
      const rightLong = rows
        .filter({ hasText: rightLine(lang, hundred(lang)) })
        .first()
        .locator('p')
      await expectFits(rightLong, width, 'teacher right answer')
      expect(await linesOf(rightLong)).toBeGreaterThan(1)
      await expectNoSideScroll(page, `${width} ${lang} teacher`)
    })
  }
}

// --- R6-S12, R6-S14: the marked look --------------------------------------------------------

// "cat" and "apple" in "Animals", "dog" and "pear" in "Fruit": one right and one wrong in each.
const mixed: Column[] = [
  { title: 'Animals', words: ['cat', 'apple'] },
  { title: 'Fruit', words: ['dog', 'pear'] },
]

test('[web-item-sort/R6-S14] The marked words keep their look under a hover and their focus ring, and stretch no neighbour', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given a sort item placed wrong, at 1280 CSS px
  const seeded = await seed(page, playwright, baseURL, [animals], 1280)
  await openLesson(page, seeded)
  await placeAll(page, mixed)
  const cat = wordButton(page, 'cat')
  const apple = wordButton(page, 'apple')
  await withoutTransitions(page, cat)
  await settle(page)
  // The first word in its column, so a scroll of the page does not count.
  const stands = async () => {
    const outer = (await column(page, 'Animals').boundingBox())!
    const inner = (await cat.boundingBox())!
    return [inner.x - outer.x, inner.y - outer.y, inner.height]
  }
  const before = await stands()

  // when the result is shown
  await send(page)
  await expect(markedWords(page)).toHaveCount(4)
  await settle(page)

  // then each placed word has the border colour and fill of its mark, also under a hover
  const strong = await borderWidthOf(page, '--border-width-strong')
  const hovers = await canHover(page)
  for (const [word, tone] of [
    ['cat', 'success'],
    ['apple', 'danger'],
    ['dog', 'danger'],
    ['pear', 'success'],
  ]) {
    const button = wordButton(page, word)
    const edge = await tokenOf(page, 'color', `--color-${tone}-text`)
    const fillColour = await tokenOf(
      page,
      'background-color',
      `--color-${tone}-background`,
    )
    if (hovers) await button.hover()
    await expect(button).toHaveCSS('border-top-width', strong)
    await expect(button).toHaveCSS('border-top-color', edge)
    await expect(button).toHaveCSS('background-color', fillColour)
  }

  // and the first word stands where it stood, at its old height, beside the wrong one
  await page.mouse.move(0, 0)
  const after = await stands()
  for (const [index, value] of before.entries()) {
    expect(Math.abs(after[index] - value), `stands ${index}`).toBeLessThan(0.5)
  }
  const own = (await apple.boundingBox())!
  expect(Math.abs((await cat.boundingBox())!.y - own.y)).toBeLessThan(0.5)
  // the wrong word's button is narrower than its right answer
  const line = rightLineOf(apple).locator(':scope > span').last()
  await expect(line).toHaveText(rightLine('en', 'Fruit'))
  expect(own.width).toBeLessThan((await line.boundingBox())!.width)

  // and the focus ring of a marked word is shown whole, inside its column
  await apple.focus()
  await page.keyboard.press(tabKey(browserName))
  await page.keyboard.press(`Shift+${tabKey(browserName)}`)
  await expect(apple).toBeFocused()
  await expect(apple).toHaveCSS('outline-style', 'solid')
  await expect(apple).toHaveCSS('outline-width', strong)
  const reach = await apple.evaluate((el) => {
    const style = getComputedStyle(el)
    return parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
  })
  const inner = (await apple.boundingBox())!
  const outer = (await column(page, 'Animals').boundingBox())!
  expect(inner.x - reach).toBeGreaterThanOrEqual(outer.x)
  expect(inner.y - reach).toBeGreaterThanOrEqual(outer.y)
  expect(inner.x + inner.width + reach).toBeLessThanOrEqual(
    outer.x + outer.width,
  )
  const beside = (await cat.boundingBox())!
  expect(beside.x + beside.width).toBeLessThanOrEqual(inner.x - reach)
  expect((await rightLineOf(apple).boundingBox())!.y).toBeGreaterThanOrEqual(
    inner.y + inner.height + reach,
  )
  expect(
    await apple.evaluate((el) => {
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

  // and a word taken back to the bank looks as an unchecked one
  await apple.click()
  const loose = bankWord(page, 'apple')
  await page.mouse.move(0, 0)
  await expect(loose.locator('svg')).toHaveCount(0)
  await expect(loose).toHaveCSS(
    'border-top-width',
    await borderWidthOf(page, '--border-width'),
  )
  await expect(loose).toHaveCSS(
    'border-top-color',
    await tokenOf(page, 'color', '--color-control-border'),
  )
  await expect(loose).toHaveCSS(
    'background-color',
    await tokenOf(page, 'background-color', '--color-surface'),
  )
})

test('[web-item-sort/R6-S12] A held send dims the marked words and not the right column lines', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a stored wrong answer
  const seeded = await seed(page, playwright, baseURL, [animals])
  await putAnswer(
    page,
    seeded,
    0,
    mixed.map((one) => one.words),
  )
  await openLesson(page, seeded)
  await expect(markedWords(page)).toHaveCount(4)

  // when the PUT is held after "Check"
  const held = await hold(page, ANSWER_PUT, 'PUT')
  await send(page)

  // then every marked word is dimmed whole
  const opacity = await tokenOf(page, 'opacity', '--opacity-disabled')
  await expect(markedWords(page)).toHaveCount(4)
  for (const button of await markedWords(page).all()) {
    await expect(button).toBeDisabled()
    await expect(button).toHaveCSS('opacity', opacity)
  }

  // and the right-answer lines are not
  const lines = form(page).getByText(/^Right answer:/)
  await expect(lines).toHaveCount(2)
  for (const line of await lines.all()) {
    expect(await notDimmed(line)).toBe(true)
  }
  held.release()
  await held.stop()
})
