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
  expectListsPlaced,
  expectWholeBesideNumber,
  longMatches,
} from './longMatch'
import {
  expectNoSideScroll,
  lessonUrl,
  notHidden,
  seedStudent,
  traceCalls,
  type SeedItem,
  type Seeded,
} from './studentSetup'

// The matching item on the student lesson page (web-item-matching R5 and R6) against the real
// backend: a teacher builds the course through the API and the page is logged in as the
// assigned student. A run is 1280 CSS px wide on desktop-chromium and 360 on the phones, and a
// test that is for a width says so in its title. The hover rules apply only under
// `@media (hover: hover)`, which the phone projects do not match, so the hover lines of a test
// run on desktop-chromium only (the test says which). The backend answers every request, a
// held request is only delayed.

type Lang = 'en' | 'ru'
const copy = (lang: Lang) => (lang === 'ru' ? ru : en)

let phone = false
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  phone = testInfo.project.name !== 'desktop-chromium'
})
const runWidth = () => (phone ? 360 : 1280)

type Pair = { left: string; right: string }
const matching = (title: string, pairs: Pair[]): SeedItem => ({
  type: 'matching',
  title,
  payload: { pairs },
})

// The content of the scenarios: "apple", "dog", "house" and "tree"; the right items stand in
// the order дерево, дом, собака, яблоко.
const threePairs: Pair[] = [
  { left: 'apple', right: 'яблоко' },
  { left: 'dog', right: 'собака' },
  { left: 'house', right: 'дом' },
]
const treePair: Pair = { left: 'tree', right: 'дерево' }
const fourPairs: Pair[] = [...threePairs, treePair]
// Two matches swapped: a wrong result, after which "Check" stays.
const wrongPairs: Pair[] = [
  { left: 'apple', right: 'дом' },
  { left: 'dog', right: 'собака' },
  { left: 'house', right: 'яблоко' },
]
const three = matching('Three', threePairs)
const four = matching('Four', fourPairs)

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

const form = (page: Page, index = 0) => page.locator('form').nth(index)
const leftList = (page: Page, lang: Lang = 'en', item = 0) =>
  form(page, item).getByRole('list', {
    name: copy(lang).items.matching.view.itemsHeading,
    exact: true,
  })
const rightList = (page: Page, lang: Lang = 'en', item = 0) =>
  form(page, item).getByRole('list', {
    name: copy(lang).items.matching.view.matchesHeading,
    exact: true,
  })
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const suffix = (lang: Lang) =>
  copy(lang)
    .items.matching.view.pairSuffix.split('{{number}}')
    .map(escape)
    .join('\\d+')
// An item by its text, paired or not (a paired item reads "text, pair n").
const anyItem = (list: Locator, text: string, lang: Lang = 'en') =>
  list.getByRole('button', {
    name: new RegExp(`^${escape(text)}(${suffix(lang)})?$`),
  })
// An unpaired item, by its exact name.
const unpaired = (list: Locator, text: string) =>
  list.getByRole('button', { name: text, exact: true })
// A paired item, by its text and its number.
const paired = (
  list: Locator,
  text: string,
  number: number,
  lang: Lang = 'en',
) =>
  list.getByRole('button', {
    name: `${text}${copy(lang).items.matching.view.pairSuffix.replace('{{number}}', String(number))}`,
    exact: true,
  })
const everyItem = (page: Page, item = 0) =>
  form(page, item).locator('ul button')
const sendButton = (page: Page, lang: Lang = 'en', item = 0) =>
  form(page, item).getByRole('button', {
    name: copy(lang).studentLesson.check,
    exact: true,
  })
// The result line of an item ("Not correct"), not the hidden words of the rows.
const resultWord = (page: Page, text: string, index = 0) =>
  form(page, index)
    .locator('p > span')
    .filter({ hasText: new RegExp(`^${text}$`) })
// The rows, which only the teacher's results page draws; a student page has none.
const rowsOf = (page: Page, lang: Lang = 'en') =>
  page.getByRole('list', { name: copy(lang).items.matching.result.perPair })
// A left item of a student page, whose description says what the check found.
const leftItem = (page: Page, text: string, lang: Lang = 'en', item = 0) =>
  anyItem(leftList(page, lang, item), text, lang)
// The list entry of a left item: its button and, under it, the right answer of a wrong one.
const entryOf = (button: Locator) => button.locator('xpath=..')
const starts = (word: string) => new RegExp(`^${escape(word)}`)
const rightLine = (lang: Lang, answer: string) =>
  copy(lang).items.matching.result.rightAnswer.replace(
    '{{answer}}',
    () => answer,
  )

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
const allStatuses = (page: Page, item = 0) =>
  form(page, item).locator('[role="status"]').allInnerTexts()

async function openLesson(page: Page, seeded: Seeded, lang: Lang = 'en') {
  await page.goto(lessonUrl(seeded))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    seeded.lessons[0].title,
  )
  await expect(sendButton(page, lang).first()).toBeVisible()
  await settle(page)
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

// Selects a left item and then its match.
async function pair(
  page: Page,
  left: string,
  right: string,
  lang: Lang = 'en',
  item = 0,
) {
  await anyItem(leftList(page, lang, item), left, lang).click()
  await anyItem(rightList(page, lang, item), right, lang).click()
}

async function pairAll(page: Page, pairs: Pair[], lang: Lang = 'en', item = 0) {
  for (const one of pairs) await pair(page, one.left, one.right, lang, item)
}

const stored = (pairs: Pair[]) => pairs.map((one) => one.right)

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

// The teacher replaces the pairs of an item of the lesson through the API (the page stays
// logged in as the student).
async function teacherEdit(
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  seeded: Seeded,
  itemIndex: number,
  pairs: Pair[],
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
    data: { version: item.version, title: item.title, payload: { pairs } },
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

const px = async (page: Page, token: string) =>
  parseFloat(await tokenOf(page, 'width', token))

// Whether the run's pointer hovers (the hover rules are under `@media (hover: hover)`).
const canHover = (page: Page) =>
  page.evaluate(() => matchMedia('(hover: hover)').matches)

// Switches the border and fill transition off (reduced motion), so that a colour read after a
// hover is the settled one and not the start of the 120 ms transition. An assertion "the
// colour did not change" would pass during the transition even without the rule it checks.
async function withoutTransitions(page: Page, item: Locator) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(item).toHaveCSS('transition-duration', '0s')
}

const REQUIRED = (lang: Lang) => copy(lang).items.matching.unitErrors.REQUIRED
const INVALID = (lang: Lang) => copy(lang).items.matching.unitErrors.invalid

// The message under a marked item: the element its `aria-describedby` names.
const messageOf = (page: Page, item: Locator) =>
  item
    .getAttribute('aria-describedby')
    .then((id) => page.locator(`[id="${id}"]`))

// The box of an item's text (its offset in the button) and the height of its button: the strong border takes one border
// width from the padding, so neither moves when an item is marked or pending.
function shapeOf(item: Locator) {
  return item.evaluate((el) => {
    const label = el.querySelector('span:last-child')!.getBoundingClientRect()
    const own = el.getBoundingClientRect()
    // the offset in the button, as the messages above move the buttons
    return {
      x: label.x - own.x,
      y: label.y - own.y,
      width: label.width,
      height: label.height,
      button: own.height,
    }
  })
}

// The distances, in CSS px, from a marked item's button to its message and from the message
// to the next item of its list (null for the last item).
function gapsOf(item: Locator) {
  return item.evaluate((el) => {
    const entry = el.closest('li')!
    const box = entry.querySelector('div')!.getBoundingClientRect()
    const own = el.getBoundingClientRect()
    const next = entry.nextElementSibling?.querySelector('button')
    return {
      below: box.top - own.bottom,
      toNext: next ? next.getBoundingClientRect().top - box.bottom : null,
    }
  })
}

// --- R5: the send ---------------------------------------------------------------------------

test('[web-item-matching/R5-S2] Tab visits the left items, the right items and Send; Enter and Space on an item press it and never send', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given an item of three pairs, nothing paired
  const seeded = await seed(page, playwright, baseURL, [three])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)
  const calls = traceCalls(page)
  const buttons = form(page).getByRole('button')
  await expect(buttons).toHaveCount(7)
  await expect(form(page).locator('button[type="submit"]')).toHaveCount(1)

  // then Tab walks the left items, the right items, then "Check", and nothing else
  await buttons.nth(0).focus()
  for (let index = 1; index < 7; index++) {
    await page.keyboard.press(tabKey(browserName))
    await expect(buttons.nth(index)).toBeFocused()
  }
  await expect(sendButton(page)).toBeFocused()
  await expect(form(page).locator('[tabindex]')).toHaveCount(0)

  // and Enter on a left item and Space on a right item act as a press, and send nothing
  const left = leftList(page)
  const right = rightList(page)
  await unpaired(left, 'apple').focus()
  await page.keyboard.press('Enter')
  await expect(unpaired(left, 'apple')).toHaveAttribute('aria-pressed', 'true')
  await unpaired(right, 'яблоко').focus()
  await page.keyboard.press('Space')
  await expect(paired(left, 'apple', 1)).toBeVisible()
  await expect(paired(right, 'яблоко', 1)).toBeVisible()
  await settle(page)
  expect(bodies).toEqual([])
  expect(calls).toEqual([])

  // and Enter on a paired item undoes the pair, still sending nothing
  await paired(left, 'apple', 1).focus()
  await page.keyboard.press('Enter')
  await expect(unpaired(left, 'apple')).toBeVisible()
  await settle(page)
  expect(bodies).toEqual([])

  // and only "Check" sends: Space, then Enter, each send
  await pairAll(page, wrongPairs)
  await sendButton(page).focus()
  await page.keyboard.press('Space')
  await expect.poll(() => bodies.length).toBe(1)
  await expect(leftItem(page, 'apple')).toHaveAccessibleDescription(
    starts(en.studentLesson.result.wrong),
  )
  await sendButton(page).focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => bodies.length).toBe(2)
  expect(bodies[1]).toEqual({ answer: stored(wrongPairs) })
})

test('[web-item-matching/R5-S2] Send sends the right text of each left item in the left order', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item of three pairs and a theory item next to it, paired house, apple, dog
  const theory: SeedItem = {
    type: 'theory',
    title: 'Hello',
    payload: { text: 'Say **hello**.' },
  }
  const seeded = await seed(page, playwright, baseURL, [theory, three])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)
  const calls = traceCalls(page)
  await pair(page, 'house', 'дом')
  await pair(page, 'apple', 'яблоко')
  await pair(page, 'dog', 'собака')

  // when the student presses "Check"
  await send(page)

  // then exactly one PUT is sent with the right texts in the left order, then one read
  await expect.poll(() => calls.length).toBe(2)
  expect(bodies).toEqual([{ answer: ['яблоко', 'собака', 'дом'] }])
  expect(calls).toEqual(['PUT answer', 'GET answers'])
  await expect(leftItem(page, 'apple')).toHaveAccessibleDescription(
    starts(en.studentLesson.result.correct),
  )

  // and the backend stored and returns the same array
  const response = await page.request.get(
    `/api/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/answers`,
    { headers: { Accept: ACCEPT } },
  )
  const entries = (await response.json()) as {
    itemId: string
    answer: unknown
  }[]
  expect(
    entries.find((one) => one.itemId === seeded.lessons[0].itemIds[1])?.answer,
  ).toEqual(['яблоко', 'собака', 'дом'])
})

for (const [variant, lang, run] of [
  ['one pair made, one right item pending', 'en', 'pending right'],
  ['one pair made, one right item pending, in Russian', 'ru', 'pending right'],
  ['no pair made, a left item pending', 'en', 'pending left'],
] as const) {
  test(`[web-item-matching/R5-S3] Unpaired left items stop the send and every one is marked (${variant})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given four pairs, "apple" paired (or nothing paired) and one item pending
    const seeded = await seed(page, playwright, baseURL, [four])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang)
    const calls = traceCalls(page)
    const left = leftList(page, lang)
    const right = rightList(page, lang)
    let marked: string[]
    if (run === 'pending right') {
      await pair(page, 'apple', 'яблоко', lang)
      await unpaired(right, 'дом').click()
      marked = ['dog', 'house', 'tree']
    } else {
      await unpaired(left, 'dog').click()
      marked = ['apple', 'dog', 'house', 'tree']
    }
    const before = await allStatuses(page)
    const shapes = new Map<string, Awaited<ReturnType<typeof shapeOf>>>()
    for (const text of marked) {
      shapes.set(text, await shapeOf(unpaired(left, text)))
    }

    // when the student presses "Check" from the keyboard
    await send(page, lang, 0, 'Space')

    // then no request is sent and the unpaired left items carry the danger mark
    const strong = await borderWidthOf(page, '--border-width-strong')
    const colour = await tokenOf(page, 'color', '--color-danger-text')
    for (const text of marked) {
      const item = unpaired(left, text)
      await expect(item).toHaveAttribute('aria-invalid', 'true')
      await expect(item).toHaveCSS('border-top-width', strong)
      await expect(item).toHaveCSS('border-top-color', colour)
      const message = await messageOf(page, item)
      await expect(message).toHaveText(REQUIRED(lang))
      await expect(message.locator('svg')).toHaveCount(1)
    }
    await settle(page)
    expect(calls).toEqual([])
    if (run === 'pending right') {
      const apple = paired(left, 'apple', 1, lang)
      await expect(apple).not.toHaveAttribute('aria-invalid', /.*/)
      await expect(apple).not.toHaveAttribute('aria-describedby', /.*/)
      await expect(apple).toHaveCSS(
        'border-top-width',
        await borderWidthOf(page, '--border-width'),
      )
    }
    await expect(form(page).getByRole('alert')).toHaveCount(0)

    // and the text does not move and the button keeps its height, for a marked item and for
    // the marked and pending one
    for (const text of marked) {
      const after = await shapeOf(unpaired(left, text))
      const was = shapes.get(text)!
      for (const key of Object.keys(was) as (keyof typeof was)[]) {
        expect(Math.abs(after[key] - was[key]), `${text} ${key}`).toBeLessThan(
          0.5,
        )
      }
    }

    // and focus is on the first marked item, with its ring
    const first = unpaired(left, marked[0])
    await expect(first).toBeFocused()
    expect(await first.evaluate((el) => el.matches(':focus-visible'))).toBe(
      true,
    )

    // and Check stays enabled with its label, no banner, the live regions are not written, and
    // the pending pick stays
    await expect(sendButton(page, lang)).toBeEnabled()
    await expect(
      page.getByText(copy(lang).studentLesson.sendFailed),
    ).toHaveCount(0)
    expect(await allStatuses(page)).toEqual(before)
    if (run === 'pending right') {
      await expect(unpaired(right, 'дом')).toHaveAttribute(
        'aria-pressed',
        'true',
      )
    } else {
      // a marked and pending item keeps the accent fill and takes the danger border
      const dog = unpaired(left, 'dog')
      await expect(dog).toHaveAttribute('aria-pressed', 'true')
      await expect(dog).toHaveCSS(
        'background-color',
        await tokenOf(page, 'background-color', '--color-accent-subtle'),
      )
      await expect(dog).toHaveCSS('border-top-color', colour)
      await expect(dog).toHaveCSS('border-top-width', strong)
    }

    // and the message stands --space-inline below its item, --space-group in total above the
    // next item
    const inline = await px(page, '--space-inline')
    const group = await px(page, '--space-group')
    const dogGaps = await gapsOf(unpaired(left, 'dog'))
    expect(Math.abs(dogGaps.below - inline)).toBeLessThanOrEqual(1)
    expect(Math.abs(dogGaps.toNext! - group)).toBeLessThanOrEqual(1)
    const houseGaps = await gapsOf(unpaired(left, 'house'))
    expect(Math.abs(houseGaps.toNext! - group)).toBeLessThanOrEqual(1)
    expect((await gapsOf(unpaired(left, 'tree'))).toNext).toBeNull()

    // and under a hover a marked item keeps its danger border and an unmarked one the hover
    // border (desktop; the phones do not hover)
    if (await canHover(page)) {
      await withoutTransitions(page, unpaired(left, marked[0]))
      for (const text of marked) {
        await unpaired(left, text).hover()
        await expect(unpaired(left, text)).toHaveCSS('border-top-color', colour)
      }
      const plain = unpaired(right, 'собака')
      await plain.hover()
      await expect(plain).toHaveCSS(
        'border-top-color',
        await tokenOf(page, 'color', '--color-text-muted'),
      )
    }
  })
}

test('[web-item-matching/R5-S5] While busy or held the items are disabled and focus comes back', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given an item with every left item paired, the PUT held
  const seeded = await seed(page, playwright, baseURL, [three])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)
  await pairAll(page, wrongPairs)
  const idle = (await sendButton(page).boundingBox())!
  const opacity = await tokenOf(page, 'opacity', '--opacity-disabled')
  const hovers = await canHover(page)
  await withoutTransitions(page, paired(leftList(page), 'apple', 1))
  // What the items look like before a send: a marked one has its status border and icon.
  const look = async () => {
    await page.mouse.move(0, 0)
    return {
      borders: await everyItem(page).evaluateAll((nodes) =>
        nodes.map((node) => getComputedStyle(node).borderTopColor),
      ),
      marks: await everyItem(page).locator('svg').count(),
    }
  }

  const busy = async (before: Awaited<ReturnType<typeof look>>) => {
    await expect(everyItem(page)).toHaveCount(6)
    for (const button of await everyItem(page).all()) {
      await expect(button).toBeDisabled()
      await expect(button).toHaveCSS('opacity', opacity)
      await expect(button).toHaveCSS('cursor', 'not-allowed')
      // a paired item keeps its badge and has no aria-pressed
      await expect(button).not.toHaveAttribute('aria-pressed', /.*/)
      await expect(
        button
          .locator('span[aria-hidden="true"]')
          .filter({ hasText: /^[123]$/ }),
      ).toHaveCount(1)
    }
    // the marks stay while disabled
    await expect(everyItem(page).locator('svg')).toHaveCount(before.marks)
    for (const [index, button] of (await everyItem(page).all()).entries()) {
      if (hovers) await button.hover({ force: true })
      await expect(button).toHaveCSS('border-top-color', before.borders[index])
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
  const unchecked = await look()
  expect(unchecked.marks).toBe(0)
  await send(page)
  await busy(unchecked)
  await form(page).evaluate((node) => (node as HTMLFormElement).requestSubmit())
  first.release()
  await first.stop()

  // then one PUT only was sent, the items are enabled with the same badges, focus is on Check
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  expect(bodies).toHaveLength(1)
  await expect(everyItem(page).first()).toBeEnabled()
  await expect(paired(leftList(page), 'house', 3)).toBeEnabled()
  await expect(paired(rightList(page), 'собака', 2)).toBeEnabled()
  await expect(sendButton(page)).toBeFocused()

  // and the second run: the PUT answered, the re-read held
  const second = await hold(page, ANSWERS, 'GET')
  await expect(everyItem(page).locator('svg')).toHaveCount(3)
  const checked = await look()
  await send(page)
  await busy(checked)
  second.release()
  await second.stop()
  await expect(paired(leftList(page), 'apple', 1)).toBeEnabled()
  await expect(sendButton(page)).toBeFocused()
  expect(bodies).toHaveLength(2)

  // and a submit from an item returns focus to that item
  const third = await hold(page, ANSWER_PUT, 'PUT')
  await paired(leftList(page), 'dog', 2).focus()
  await form(page).evaluate((node) => (node as HTMLFormElement).requestSubmit())
  await expect(paired(leftList(page), 'dog', 2)).toBeDisabled()
  third.release()
  await third.stop()
  await expect(paired(leftList(page), 'dog', 2)).toBeEnabled()
  await expect(paired(leftList(page), 'dog', 2)).toBeFocused()

  // and Tab skips the disabled items while the PUT is held
  const fourth = await hold(page, ANSWER_PUT, 'PUT')
  await expect(everyItem(page).locator('svg')).toHaveCount(3)
  const again = await look()
  await send(page)
  await busy(again)
  for (let index = 0; index < 3; index++) {
    await page.keyboard.press(tabKey(browserName))
    await expect(form(page).locator('ul button:focus')).toHaveCount(0)
  }
  fourth.release()
  await fourth.stop()
  await expect(paired(leftList(page), 'apple', 1)).toBeEnabled()

  // and an item pressed while the item shows its result is enabled and editable
  await paired(leftList(page), 'apple', 1).click()
  await expect(unpaired(leftList(page), 'apple')).toBeVisible()
})

test('[web-item-matching/R5-S5] The stored answers fail to load, so the items and Send are held', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [three])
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
  await expect(everyItem(page)).toHaveCount(6)
  for (const button of await everyItem(page).all()) {
    await expect(button).toBeDisabled()
  }
  await expect(sendButton(page)).toBeDisabled()
  await sendButton(page).click({ force: true })
  await settle(page)
  expect(calls.filter((call) => call.startsWith('PUT'))).toEqual([])
})

test('[web-item-matching/R5-S6] A 400 at a left item is shown at that item and an undone pair loses its message', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given three pairs, every left item paired
  const seeded = await seed(page, playwright, baseURL, [three])
  await openLesson(page, seeded)
  await pairAll(page, threePairs)
  const left = leftList(page)

  // when the teacher rewords the right texts of "apple" and "house" and the student sends
  await teacherEdit(playwright, baseURL, seeded, 0, [
    { left: 'apple', right: 'яблочко' },
    { left: 'dog', right: 'собака' },
    { left: 'house', right: 'домик' },
  ])
  await send(page)

  // then both items are marked with the not-valid message, focus is on "apple", pairs stay
  const apple = paired(left, 'apple', 1)
  const house = paired(left, 'house', 3)
  await expect(apple).toHaveAttribute('aria-invalid', 'true')
  await expect(house).toHaveAttribute('aria-invalid', 'true')
  await expect(await messageOf(page, apple)).toHaveText(INVALID('en'))
  await expect(await messageOf(page, house)).toHaveText(INVALID('en'))
  await expect(apple).toBeFocused()
  await expect(paired(left, 'dog', 2)).not.toHaveAttribute('aria-invalid', /.*/)
  await expect(page.getByText(en.studentLesson.sendFailed)).toHaveCount(0)
  await expect(page.getByText(en.studentLesson.answerInvalid)).toHaveCount(0)

  // and pressing the right partner of "apple" undoes its pair: its mark, message and badge
  // go, "house" stays marked
  await paired(rightList(page), 'яблоко', 1).click()
  await expect(unpaired(left, 'apple')).toBeVisible()
  await expect(unpaired(left, 'apple')).not.toHaveAttribute(
    'aria-invalid',
    /.*/,
  )
  await expect(page.getByText(INVALID('en'))).toHaveCount(1)
  await expect(house).toHaveAttribute('aria-invalid', 'true')
})

test('[web-item-matching/R5-S6] A pair added by the teacher gives the changed item banner and no marked item', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given three pairs, every left item paired
  const seeded = await seed(page, playwright, baseURL, [three])
  await openLesson(page, seeded)
  await pairAll(page, threePairs)

  // when the teacher adds a pair and the student sends
  await teacherEdit(playwright, baseURL, seeded, 0, fourPairs)
  await send(page)

  // then the banner with "Reload" shows, no item is marked, focus stays on "Check"
  const banner = page.getByText(en.studentLesson.answerInvalid)
  await expect(banner).toBeVisible()
  await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(0)
  await expect(page.getByText(INVALID('en'))).toHaveCount(0)
  await expect(sendButton(page)).toBeFocused()
  await expect(paired(leftList(page), 'apple', 1)).toBeVisible()

  // and "Reload" shows the lesson with the new content
  await page.getByRole('button', { name: en.studentLesson.reload }).click()
  await expect(everyItem(page)).toHaveCount(8)
  await expect(banner).toHaveCount(0)
})

test('[web-item-matching/R5-S6] A pair removed by the teacher gives the changed item banner and no marked item', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given three pairs, every left item paired
  const seeded = await seed(page, playwright, baseURL, [three])
  await openLesson(page, seeded)
  await pairAll(page, threePairs)

  // when the teacher removes a pair and the student sends the longer body
  await teacherEdit(playwright, baseURL, seeded, 0, threePairs.slice(0, 2))
  await send(page)

  // then the banner with "Reload" shows, no item is marked, the pairs stay
  const banner = page.getByText(en.studentLesson.answerInvalid)
  await expect(banner).toBeVisible()
  await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(0)
  await expect(sendButton(page)).toBeFocused()
  await expect(paired(leftList(page), 'apple', 1)).toBeVisible()
  await expect(paired(leftList(page), 'house', 3)).toBeVisible()

  // and "Reload" shows the lesson with the two pairs
  await page.getByRole('button', { name: en.studentLesson.reload }).click()
  await expect(everyItem(page)).toHaveCount(4)
  await expect(banner).toHaveCount(0)
})

test('[web-item-matching/R5-S9] A marked item reads its state and its message, and the hover leaves marked and disabled items alone', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given item A (apple paired, "дом" pending) after a failed send, and item B marked by a 400
  const seeded = await seed(page, playwright, baseURL, [four, three])
  await openLesson(page, seeded)
  await pair(page, 'apple', 'яблоко', 'en', 0)
  await unpaired(rightList(page, 'en', 0), 'дом').click()
  await pairAll(page, threePairs, 'en', 1)
  await teacherEdit(playwright, baseURL, seeded, 1, [
    { left: 'apple', right: 'яблочко' },
    ...threePairs.slice(1),
  ])
  await send(page, 'en', 0, 'Space')
  await send(page, 'en', 1)
  const dog = unpaired(leftList(page, 'en', 0), 'dog')
  const second = paired(leftList(page, 'en', 1), 'apple', 1)
  await expect(dog).toHaveAttribute('aria-invalid', 'true')
  await expect(second).toHaveAttribute('aria-invalid', 'true')

  // then the description of each marked item is its message, and it is a native button
  for (const item of [dog, second]) {
    const text = item === dog ? REQUIRED('en') : INVALID('en')
    await expect(item).toHaveAccessibleDescription(text)
    await expect(item).toHaveRole('button')
    expect(
      await item.evaluate((el) => [el.tagName, el.hasAttribute('role')]),
    ).toEqual(['BUTTON', false])
  }

  // and the state is never colour alone: the strong border, the message with its icon
  const strong = await borderWidthOf(page, '--border-width-strong')
  const normal = await borderWidthOf(page, '--border-width')
  const danger = await tokenOf(page, 'color', '--color-danger-text')
  const accent = await tokenOf(page, 'color', '--color-accent')
  for (const item of [dog, second]) {
    await expect(item).toHaveCSS('border-top-width', strong)
    await expect(item).toHaveCSS('border-top-color', danger)
    await expect((await messageOf(page, item)).locator('svg')).toHaveCount(1)
  }

  // and an unmarked item, a pending one and a marked one differ by attribute and border
  const plain = unpaired(rightList(page, 'en', 0), 'собака')
  const pending = unpaired(rightList(page, 'en', 0), 'дом')
  const apple = paired(leftList(page, 'en', 0), 'apple', 1)
  await expect(plain).not.toHaveAttribute('aria-invalid', /.*/)
  await expect(plain).toHaveCSS('border-top-width', normal)
  await expect(apple).toHaveCSS('border-top-width', normal)
  await expect(pending).toHaveAttribute('aria-pressed', 'true')
  await expect(pending).not.toHaveAttribute('aria-invalid', /.*/)
  await expect(pending).toHaveCSS('border-top-width', strong)
  await expect(pending).toHaveCSS('border-top-color', accent)

  // and under a hover a marked item keeps its danger border (desktop)
  const hovers = await canHover(page)
  if (hovers) {
    await withoutTransitions(page, dog)
    for (const item of [dog, second]) {
      await item.hover()
      await expect(item).toHaveCSS('border-top-color', danger)
    }
  }

  // and a disabled item changes nothing under a hover: item B sends again, held
  const border = await paired(leftList(page, 'en', 1), 'dog', 2).evaluate(
    (el) => getComputedStyle(el).borderTopColor,
  )
  const held = await hold(page, ANSWER_PUT, 'PUT')
  await send(page, 'en', 1)
  const disabled = paired(leftList(page, 'en', 1), 'dog', 2)
  await expect(disabled).toBeDisabled()
  if (hovers) {
    await disabled.hover({ force: true })
    await expect(disabled).toHaveCSS('border-top-color', border)
  }
  held.release()
  await held.stop()
})

// --- R6: the result and the stored answer ----------------------------------------------------

test('[web-item-matching/R6-S1] A correct result has a row for every left item', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item of three pairs answered through the page
  const seeded = await seed(page, playwright, baseURL, [three])
  await openLesson(page, seeded)
  await pairAll(page, threePairs)

  // when the result is shown
  await send(page)
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()

  // then there is no list, and every left item is marked correct, with the icon in its button
  const small = await tokenOf(page, 'width', '--icon-size-small')
  const strong = await borderWidthOf(page, '--border-width-strong')
  const success = await tokenOf(page, 'color', '--color-success-text')
  for (const one of threePairs) {
    const button = leftItem(page, one.left)
    await expect(button).toHaveAccessibleDescription(
      en.studentLesson.result.correct,
    )
    await expect(button.locator('svg')).toHaveCount(1)
    await expect(button.locator('svg')).toHaveCSS('width', small)
    await expect(button).toHaveCSS('border-top-width', strong)
    await expect(button).toHaveCSS('border-top-color', success)
  }
  await expect(rowsOf(page)).toHaveCount(0)
  await expect(rightList(page).locator('svg')).toHaveCount(0)

  // and there is no "Right answer" line, the result word is the only one visible
  await expect(form(page).getByText('Right answer')).toHaveCount(0)
  await expect(
    form(page)
      .locator('p > span')
      .filter({ hasText: /^Correct$/ }),
  ).toHaveCount(1)

  // and the teacher's results page has a list named "Result per pair" of three rows, in the
  // left order
  const rows = await openTeacherResults(page, seeded, 'en')
  await expect(rows).toHaveCount(3)
  for (const [at, one] of threePairs.entries()) {
    const row = rows.nth(at)
    await expect(row.locator('svg')).toHaveCount(1)
    await expect(row.locator('svg')).toHaveCSS('width', small)
    await expect(row).toHaveText(
      new RegExp(`^Correct\\s*${one.left}\\s*Your match: ${one.right}$`),
    )
    await expect(row.getByText(one.left, { exact: true })).toHaveCSS(
      'font-weight',
      '600',
    )
    await expect(row.locator('span[lang="en"]')).toHaveText([
      one.left,
      one.right,
    ])
    expect(await row.locator('a, button, [tabindex]').count()).toBe(0)
  }
  await expect(rowsOf(page).getByText('Right answer')).toHaveCount(0)
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-matching/R6-S2] A wrong result marks each left item and gives the right pair under a wrong one (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given an item answered ["яблоко", null, "собака"]
    const seeded = await seed(page, playwright, baseURL, [three])
    await putAnswer(page, seeded, 0, ['яблоко', null, 'собака'])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang)
    const t = copy(lang)

    // when the result is shown
    await expect(resultWord(page, t.studentLesson.result.wrong)).toBeVisible()

    // then there is no list: each left item says its result, a wrong one with the right
    // answer under its button, muted, the answer in the content language
    const muted = await tokenOf(page, 'color', '--color-text-muted')
    const ok = t.studentLesson.result.correct
    const bad = t.studentLesson.result.wrong
    await expect(leftItem(page, 'apple', lang)).toHaveAccessibleDescription(ok)
    await expect(entryOf(leftItem(page, 'apple', lang))).not.toContainText(
      /Right answer|Правильный/,
    )
    for (const [text, answer] of [
      ['dog', 'собака'],
      ['house', 'дом'],
    ]) {
      const button = leftItem(page, text, lang)
      await expect(button).toHaveAccessibleDescription(
        `${bad} ${rightLine(lang, answer)}`,
      )
      const entry = entryOf(button)
      for (const content of [text, answer]) {
        await expect(entry.getByText(content, { exact: true })).toHaveAttribute(
          'lang',
          'en',
        )
      }
      const line = entry
        .locator(`span[lang="${lang}"]`)
        .filter({ hasText: rightLine(lang, answer) })
      await expect(line).toHaveCSS('color', muted)
      const block = line.locator('xpath=..')
      expect(
        await block.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true)
      const under = (await block.boundingBox())!
      const own = (await button.boundingBox())!
      expect(under.y).toBeGreaterThanOrEqual(own.y + own.height)
    }
    await expect(rightList(page, lang).locator('svg')).toHaveCount(0)
    await expect(rowsOf(page, lang)).toHaveCount(0)
    await expect(
      form(page).getByText(t.items.matching.result.notPaired),
    ).toHaveCount(0)

    // and the teacher's results page has the rows as the scenario gives them
    const rows = await openTeacherResults(page, seeded, lang)
    await expect(rows).toHaveCount(3)
    const match = (text: string) =>
      t.items.matching.result.yourMatch.replace('{{match}}', () => text)
    const right = (text: string) => rightLine(lang, text)
    await expect(rows.nth(0)).toHaveText(
      new RegExp(`^${ok}\\s*apple\\s*${match('яблоко')}$`),
    )
    await expect(rows.nth(1)).toHaveText(
      new RegExp(
        `^${bad}\\s*dog\\s*${t.items.matching.result.notPaired}\\s*${right('собака')}$`,
      ),
    )
    await expect(rows.nth(2)).toHaveText(
      new RegExp(`^${bad}\\s*house\\s*${match('собака')}\\s*${right('дом')}$`),
    )

    // and the texts are in spans with the content language, never clipped, and the right
    // answer is muted
    await expect(rows.nth(1).locator('span[lang="en"]')).toHaveText([
      'dog',
      'собака',
    ])
    await expect(rows.nth(2).locator('span[lang="en"]')).toHaveText([
      'house',
      'собака',
      'дом',
    ])
    for (const at of [1, 2]) {
      const line = rows.nth(at).locator('p').last()
      await expect(line).toHaveCSS('color', muted)
      await expect(line).toHaveCSS('text-overflow', 'clip')
      expect(
        await line.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true)
    }
    await expect(rows.nth(0).getByText(/Right answer|Правильный/)).toHaveCount(
      0,
    )
    expect(await rows.nth(0).locator('p').count()).toBe(2)
  })
}

test('[web-item-matching/R6-S2] Texts that look like markup show as literal text in the rows', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given four pairs whose texts look like markup, answered wrong
  const pairs: Pair[] = [
    { left: '<b>x</b>', right: '<i>y</i>' },
    { left: '**a**', right: '__b__' },
    { left: '$$a$$', right: '$$b$$' },
    { left: '[l](u)', right: '[m](v)' },
  ]
  const seeded = await seed(page, playwright, baseURL, [
    matching('Markup', pairs),
  ])
  await putAnswer(page, seeded, 0, [
    pairs[1].right,
    pairs[0].right,
    pairs[3].right,
    pairs[2].right,
  ])

  // when the result is shown
  await openLesson(page, seeded)
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()

  // then the buttons and the right answers hold the texts as they are, with no element made
  // of them
  for (const one of pairs) {
    await expect(leftItem(page, one.left)).toHaveAccessibleDescription(
      `${en.studentLesson.result.wrong} ${rightLine('en', one.right)}`,
    )
  }
  const markup = 'b, strong, a, i, em, .katex, math'
  await expect(form(page).locator(markup)).toHaveCount(0)

  // and so do the rows of the teacher's results page
  const rows = await openTeacherResults(page, seeded, 'en')
  await expect(rows).toHaveCount(4)
  await expect(rows.nth(0)).toContainText(
    `<b>x</b>Your match: __b__Right answer: <i>y</i>`,
  )
  await expect(rows.nth(1)).toContainText('**a**')
  await expect(rows.nth(2)).toContainText('$$a$$')
  await expect(rows.nth(3)).toContainText('[l](u)')
  await expect(rowsOf(page).locator(markup)).toHaveCount(0)
})

test('[web-item-matching/R6-S3] After a result the lists stay editable, the rows belong to the stored answer and a new send replaces them', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the item of R6-S2 shown with its result
  const seeded = await seed(page, playwright, baseURL, [three])
  await putAnswer(page, seeded, 0, ['яблоко', null, 'собака'])
  await openLesson(page, seeded)
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  const bodies = sentBodies(page)
  const { correct, wrong } = en.studentLesson.result
  const described = async (word: string, text: string) =>
    expect(leftItem(page, text)).toHaveAccessibleDescription(starts(word))
  const unmarked = async (text: string) => {
    const button = leftItem(page, text)
    await expect(button.locator('svg')).toHaveCount(0)
    await expect(button).not.toHaveAttribute('aria-describedby', /.*/)
    await expect(entryOf(button)).not.toContainText('Right answer')
  }
  const announced = await frameStatus(page).allInnerTexts()
  const left = leftList(page)

  // when the student pairs "dog" with "собака" without sending (undoing "house" first, which
  // holds "собака")
  await paired(left, 'house', 2).click()
  await pair(page, 'dog', 'собака')
  await pair(page, 'house', 'дом')

  // then the changed items have no mark, "apple" keeps its own, and the result and the button
  // do not change
  await unmarked('dog')
  await unmarked('house')
  await described(correct, 'apple')
  await expect(rightList(page).locator('svg')).toHaveCount(0)
  await expect(page.getByText(en.studentLesson.previousResult)).toBeVisible()
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await expect(sendButton(page)).toBeEnabled()
  await expect(sendButton(page)).toHaveText(en.studentLesson.check)
  expect(await frameStatus(page).allInnerTexts()).toEqual(announced)
  expect(bodies).toEqual([])

  // when both pairs are undone and "house" holds "собака" again, "dog" nothing
  await paired(left, 'dog', 2).click()
  await left.getByRole('button', { name: /^house/ }).click()
  await pair(page, 'house', 'собака')

  // then the marks are back with no request, and the "previous answer" line is gone
  await described(wrong, 'dog')
  await described(wrong, 'house')
  await expect(page.getByText(en.studentLesson.previousResult)).toHaveCount(0)
  expect(bodies).toEqual([])

  // and the new pairs once more
  await left.getByRole('button', { name: /^house/ }).click()
  await pair(page, 'dog', 'собака')
  await pair(page, 'house', 'дом')

  // when the student presses "Check" with the PUT held
  const held = await hold(page, ANSWER_PUT, 'PUT')
  await send(page)

  // then the second PUT carries the new pairs and the old block waits under aria-busy
  await expect.poll(() => bodies.length).toBe(1)
  expect(bodies).toEqual([{ answer: ['яблоко', 'собака', 'дом'] }])
  const busyResult = form(page).locator('div[aria-busy="true"]')
  await expect(busyResult).toHaveCount(1)
  await described(correct, 'apple')
  await unmarked('dog')

  // and the re-read replaces the item result and the marks together
  held.release()
  await held.stop()
  await expect(busyResult).toHaveCount(0)
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()
  await described(correct, 'dog')
  await described(correct, 'house')
  await expect(form(page).getByText('Right answer')).toHaveCount(0)

  // and the frame's live region reads the new result word after the re-read
  await expect(frameStatus(page)).toHaveText(en.studentLesson.result.correct)

  // and, the right answer having no button, a changed answer is sent; the right pairs keep
  // theirs on the server, so the result stays right and the changed items have no mark
  await expect(form(page).locator('button[type="submit"]')).toHaveCount(0)
  await left.getByRole('button', { name: /^apple/ }).click()
  await left.getByRole('button', { name: /^house/ }).click()
  await pair(page, 'apple', 'дом')
  await pair(page, 'house', 'яблоко')
  const reread = page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' &&
      response.url().endsWith('/answers'),
  )
  await send(page)
  await reread
  await expect(sendButton(page)).toBeEnabled()
  expect(bodies.at(-1)).toEqual({ answer: ['дом', 'собака', 'яблоко'] })
  await expect(frameStatus(page)).toHaveText(en.studentLesson.result.correct)
  await expect(page.getByText(en.studentLesson.previousResult)).toBeVisible()
  await unmarked('apple')
  await unmarked('house')
  await described(correct, 'dog')

  // and a send with the same result clears the region and reads the word again
  const again = await hold(page, ANSWER_PUT, 'PUT')
  await send(page)
  await expect(
    page.getByRole('button', { name: en.studentLesson.checking }),
  ).toBeDisabled()
  await expect(frameStatus(page)).toHaveText('')
  again.release()
  await again.stop()
  await expect(frameStatus(page)).toHaveText(en.studentLesson.result.correct)
})

test('[web-item-matching/R6-S5] A reload shows the stored pairs with numbers in left order and the result', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a first item answered with three pairs and a second item with no entry
  const seeded = await seed(page, playwright, baseURL, [four, four])
  await putAnswer(page, seeded, 0, ['яблоко', null, 'дом', 'дерево'])

  // when the page is shown after a load and after a reload
  await openLesson(page, seeded)
  await page.reload()
  await expect(sendButton(page).first()).toBeVisible()
  await settle(page)

  // then the paired items carry 1, 2 and 3 in left order on both items of a pair
  const left = leftList(page)
  const right = rightList(page)
  await expect(paired(left, 'apple', 1)).toBeVisible()
  await expect(paired(left, 'house', 2)).toBeVisible()
  await expect(paired(left, 'tree', 3)).toBeVisible()
  await expect(paired(right, 'яблоко', 1)).toBeVisible()
  await expect(paired(right, 'дом', 2)).toBeVisible()
  await expect(paired(right, 'дерево', 3)).toBeVisible()

  // and the unpaired ones are plain: no message, none pending, nothing announced about pairs
  await expect(unpaired(left, 'dog')).toHaveAttribute('aria-pressed', 'false')
  await expect(unpaired(right, 'собака')).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await expect(form(page, 0).locator('[aria-invalid="true"]')).toHaveCount(0)
  await expect(form(page, 0).locator('[aria-pressed="true"]')).toHaveCount(0)
  expect((await allStatuses(page, 0)).join('')).not.toMatch(/Pair \d|Selected/)

  // and the result block is shown, the items marked as the stored answer was checked
  await expect(resultWord(page, en.studentLesson.result.wrong, 0)).toBeVisible()
  for (const text of ['apple', 'house', 'tree']) {
    await expect(leftItem(page, text)).toHaveAccessibleDescription(
      en.studentLesson.result.correct,
    )
  }
  await expect(leftItem(page, 'dog')).toHaveAccessibleDescription(
    `${en.studentLesson.result.wrong} ${rightLine('en', 'собака')}`,
  )
  await expect(rowsOf(page)).toHaveCount(0)

  // and the second item shows every item unpaired, no result and no "unsaved" marker
  await expect(everyItem(page, 1)).toHaveCount(8)
  await expect(everyItem(page, 1).locator('[aria-hidden="true"]')).toHaveCount(
    0,
  )
  await expect(everyItem(page, 1).locator('svg')).toHaveCount(0)
  await expect(resultWord(page, en.studentLesson.result.wrong, 1)).toHaveCount(
    0,
  )
  await expect(page.getByText(/unsaved/i)).toHaveCount(0)

  // and a pair made afterwards takes the lowest free number: "dog" with "собака" is 4
  await pair(page, 'dog', 'собака')
  await expect(paired(left, 'dog', 4)).toBeVisible()
  await expect(paired(right, 'собака', 4)).toBeVisible()

  // and after the undo of pair 2 the next pair takes 2
  await paired(left, 'house', 2).click()
  await pair(page, 'house', 'дом')
  await expect(paired(left, 'house', 2)).toBeVisible()
  await expect(paired(right, 'дом', 2)).toBeVisible()
})

test('[web-item-matching/R6-S6] A changed item shows the note and drops the pair whose right text is gone; Send then marks that item', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item answered with three pairs and the teacher rewording "собака" to "пёс"
  const seeded = await seed(page, playwright, baseURL, [three])
  await putAnswer(page, seeded, 0, stored(threePairs))
  await teacherEdit(playwright, baseURL, seeded, 0, [
    threePairs[0],
    { left: 'dog', right: 'пёс' },
    threePairs[2],
  ])
  const calls = traceCalls(page)

  // when the page is shown
  await openLesson(page, seeded)

  // then the note with the info icon stands above the item result line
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
        item.textContent?.startsWith('Correct'),
      )!
      return !!(
        noteNode.compareDocumentPosition(line) &
        Node.DOCUMENT_POSITION_FOLLOWING
      )
    }),
  ).toBe(true)

  // and "dog" is unpaired, the other pairs keep the numbers 1 and 2
  const left = leftList(page)
  await expect(unpaired(left, 'dog')).toHaveAttribute('aria-pressed', 'false')
  await expect(unpaired(left, 'dog')).not.toHaveAttribute('aria-invalid', /.*/)
  await expect(paired(left, 'apple', 1)).toBeVisible()
  await expect(paired(left, 'house', 2)).toBeVisible()
  await expect(paired(rightList(page), 'яблоко', 1)).toBeVisible()
  await expect(paired(rightList(page), 'дом', 2)).toBeVisible()

  // and no rows are drawn and no item is marked, although the units line up
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()
  await expect(rowsOf(page)).toHaveCount(0)
  await expect(everyItem(page).locator('svg')).toHaveCount(0)

  // when the student presses "Check", "dog" is unpaired: nothing is sent and it is marked
  const before = calls.length
  await send(page)
  await expect(unpaired(left, 'dog')).toHaveAttribute('aria-invalid', 'true')
  await expect(unpaired(left, 'dog')).toBeFocused()
  await expect(await messageOf(page, unpaired(left, 'dog'))).toHaveText(
    REQUIRED('en'),
  )
  await settle(page)
  expect(calls.slice(before)).toEqual([])
})

test('[web-item-matching/R6-S6] An item with a pair added shows the note, the result line and no rows', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item answered with three pairs and the teacher adding a fourth
  const seeded = await seed(page, playwright, baseURL, [three])
  await putAnswer(page, seeded, 0, stored(threePairs))
  await teacherEdit(playwright, baseURL, seeded, 0, fourPairs)

  // when the page is shown
  await openLesson(page, seeded)

  // then the note and the item line stay, no rows are drawn, the stored pairs are kept
  await expect(
    form(page).getByRole('status').filter({
      hasText: en.studentLesson.itemChanged,
    }),
  ).toBeVisible()
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()
  await expect(rowsOf(page)).toHaveCount(0)
  await expect(everyItem(page)).toHaveCount(8)
  await expect(everyItem(page).locator('svg')).toHaveCount(0)
  await expect(paired(leftList(page), 'apple', 1)).toBeVisible()
  await expect(paired(leftList(page), 'dog', 2)).toBeVisible()
  await expect(paired(leftList(page), 'house', 3)).toBeVisible()
  await expect(unpaired(leftList(page), 'tree')).toBeVisible()
})

test('[web-item-matching/R6-S6] An item with a pair removed shows the two pairs that remain and no rows', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item answered with three pairs and the teacher removing "house" and "дом"
  const seeded = await seed(page, playwright, baseURL, [three])
  await putAnswer(page, seeded, 0, stored(threePairs))
  await teacherEdit(playwright, baseURL, seeded, 0, threePairs.slice(0, 2))

  // when the page is shown
  await openLesson(page, seeded)

  // then the two pairs show with the numbers 1 and 2, the note stays, no rows are drawn
  await expect(everyItem(page)).toHaveCount(4)
  await expect(paired(leftList(page), 'apple', 1)).toBeVisible()
  await expect(paired(leftList(page), 'dog', 2)).toBeVisible()
  await expect(paired(rightList(page), 'яблоко', 1)).toBeVisible()
  await expect(paired(rightList(page), 'собака', 2)).toBeVisible()
  await expect(
    form(page).getByRole('status').filter({
      hasText: en.studentLesson.itemChanged,
    }),
  ).toBeVisible()
  await expect(resultWord(page, en.studentLesson.result.correct)).toBeVisible()
  await expect(rowsOf(page)).toHaveCount(0)
  await expect(everyItem(page).locator('svg')).toHaveCount(0)
})

// --- R6-S11, R6-S13: the marked look ----------------------------------------------------

test('[web-item-matching/R6-S13] The marked look holds under a hover and a focus, and no text jumps', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given an item paired wrong, at 1280 CSS px
  const seeded = await seed(page, playwright, baseURL, [three], 1280)
  await openLesson(page, seeded)
  await pairAll(page, wrongPairs)
  const names = ['apple', 'dog', 'house']
  // Where the badge and the text start in their button, and the button's height.
  const startsOf = (text: string) =>
    leftItem(page, text).evaluate((el) => {
      const own = el.getBoundingClientRect()
      const badge = el.querySelector('span[aria-hidden]')!
      const label = el.querySelector('span:not([aria-hidden])')!
      return [badge, label]
        .map((node) => node.getBoundingClientRect())
        .flatMap((box) => [box.x - own.x, box.y - own.y])
        .concat(own.height)
    })
  const before = new Map<string, number[]>()
  for (const text of names) before.set(text, await startsOf(text))

  // when the result is shown
  await send(page)
  await expect(resultWord(page, en.studentLesson.result.wrong)).toBeVisible()
  await withoutTransitions(page, leftItem(page, 'apple'))

  // then each left item has the border colour and fill of its mark
  const strong = await borderWidthOf(page, '--border-width-strong')
  const hovers = await canHover(page)
  for (const [text, tone] of [
    ['apple', 'danger'],
    ['dog', 'success'],
    ['house', 'danger'],
  ]) {
    const button = leftItem(page, text)
    const edge = await tokenOf(page, 'color', `--color-${tone}-text`)
    await expect(button).toHaveCSS('border-top-width', strong)
    await expect(button).toHaveCSS('border-top-color', edge)
    await expect(button).toHaveCSS(
      'background-color',
      await tokenOf(page, 'background-color', `--color-${tone}-background`),
    )
    // and under a hover keeps its status border
    if (hovers) {
      await button.hover()
      await expect(button).toHaveCSS('border-top-color', edge)
    }
  }

  // and the badge and the text start where they started before the check
  for (const text of names) {
    const after = await startsOf(text)
    for (const [index, value] of before.get(text)!.entries()) {
      expect(Math.abs(after[index] - value), `${text} ${index}`).toBeLessThan(
        0.5,
      )
    }
  }

  // and the focus ring of a focused marked item is whole around it
  const apple = leftItem(page, 'apple')
  await apple.focus()
  await page.keyboard.press(tabKey(browserName))
  await page.keyboard.press(`Shift+${tabKey(browserName)}`)
  await expect(apple).toBeFocused()
  await expect(apple).toHaveCSS('outline-style', 'solid')
  await expect(apple).toHaveCSS('outline-width', strong)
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
})

test('[web-item-matching/R6-S11] A held send dims the marked buttons and not the right answers', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a stored wrong answer
  const seeded = await seed(page, playwright, baseURL, [three])
  await putAnswer(page, seeded, 0, stored(wrongPairs))
  await openLesson(page, seeded)
  await expect(everyItem(page).locator('svg')).toHaveCount(3)

  // when the PUT is held after "Check"
  const held = await hold(page, ANSWER_PUT, 'PUT')
  await send(page)

  // then each marked left button is dimmed, its icon with it
  const opacity = await tokenOf(page, 'opacity', '--opacity-disabled')
  for (const text of ['apple', 'dog', 'house']) {
    const button = leftItem(page, text)
    await expect(button).toBeDisabled()
    await expect(button).toHaveCSS('opacity', opacity)
    await expect(button.locator('svg')).toHaveCount(1)
  }

  // and each right-answer line is not dimmed
  const lines = form(page).getByText(/^Right answer:/)
  await expect(lines).toHaveCount(2)
  for (const line of await lines.all()) {
    expect(await notDimmed(line)).toBe(true)
  }
  held.release()
  await held.stop()
})

// --- R5-S8, R6-S7: the phone ----------------------------------------------------------------

const LONG_LEFT = 'q'.repeat(100)
const LONG_RIGHT = 'r'.repeat(100)

// 25 pairs; the third has a left of 100 letters with no space and the fifth a right of the same.
function manyPairs(): Pair[] {
  return Array.from({ length: 25 }, (_, at) => ({
    left: at === 2 ? LONG_LEFT : `left ${at + 1}`,
    right: at === 4 ? LONG_RIGHT : `right ${at + 1}`,
  }))
}

for (const width of [360, 320]) {
  for (const lang of ['en', 'ru'] as const) {
    test(`[web-item-matching/R5-S8] The messages and Send fit a phone at ${width} px in ${lang}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      // given 25 pairs with sides of 100 letters, nothing paired
      const seeded = await seed(
        page,
        playwright,
        baseURL,
        [matching('Many', manyPairs())],
        width,
      )
      if (lang === 'ru') await chooseLanguage(page, 'ru')
      await openLesson(page, seeded, lang)
      const t = copy(lang)

      // when the student presses "Check"
      await send(page, lang, 0, 'Space')

      // then the 25 messages wrap inside the block and none is clipped
      const lines = form(page).locator('p', {
        hasText: new RegExp(`^${escape(REQUIRED(lang))}$`),
      })
      await expect(lines).toHaveCount(25)
      const fit = await lines.evaluateAll((nodes) =>
        nodes.map((node) => ({
          right: node.getBoundingClientRect().right,
          left: node.getBoundingClientRect().left,
          clipped: node.scrollWidth > node.clientWidth,
          wrap: getComputedStyle(node).overflowWrap,
        })),
      )
      for (const line of fit) {
        expect(line.right).toBeLessThanOrEqual(width)
        expect(line.left).toBeGreaterThanOrEqual(0)
        expect(line.clipped).toBe(false)
        expect(line.wrap).toBe('anywhere')
      }

      // and no item is wider than the box, and the page has no side scroll
      await expect(leftList(page, lang).getByRole('button')).toHaveCount(25)
      for (const box of await everyItem(page).evaluateAll((nodes) =>
        nodes.map((node) => ({
          ...node.getBoundingClientRect().toJSON(),
          clipped: node.scrollWidth > node.clientWidth,
        })),
      )) {
        expect(box.right).toBeLessThanOrEqual(width)
        expect(box.left).toBeGreaterThanOrEqual(0)
        expect(box.clipped).toBe(false)
      }
      await expectNoSideScroll(page, `${width} ${lang}`)

      // and focus is on the first item, clear of the tab bar, its ring clear of the message
      const first = leftList(page, lang).getByRole('button').first()
      await expect(first).toBeFocused()
      await expect.poll(() => notHidden(first)).toBe(true)
      const bar = (await page
        .getByRole('navigation', { name: t.rail.label })
        .boundingBox())!
      const firstBox = (await first.boundingBox())!
      expect(firstBox.y + firstBox.height / 2).toBeLessThanOrEqual(bar.y)
      const ring = await first.evaluate((el) => {
        const style = getComputedStyle(el)
        return parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
      })
      const message = (await messageOf(page, first)).locator('xpath=..')
      const messageBox = (await message.boundingBox())!
      expect(firstBox.y + firstBox.height + ring).toBeLessThanOrEqual(
        messageBox.y + 0.5,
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
      expect(sendBox.y + sendBox.height).toBeLessThanOrEqual(bar.y + 1)
    })

    test(`[web-item-matching/R6-S7] The rows fit a phone screen at ${width} px in ${lang}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      // given 25 wrong pairs, each answer the right text of the next left item
      const pairs = manyPairs()
      const seeded = await seed(
        page,
        playwright,
        baseURL,
        [matching('Many', pairs)],
        width,
      )
      await putAnswer(
        page,
        seeded,
        0,
        pairs.map((_, at) => pairs[(at + 1) % 25].right),
      )
      if (lang === 'ru') await chooseLanguage(page, 'ru')

      // when the result is shown
      await openLesson(page, seeded, lang)
      const t = copy(lang)
      await expect(resultWord(page, t.studentLesson.result.wrong)).toBeVisible()

      // then every left item is marked, its icon inside its button on the text's first line
      const buttons = leftList(page, lang).getByRole('button')
      await expect(buttons.locator('svg')).toHaveCount(25)
      await expect(rowsOf(page, lang)).toHaveCount(0)
      const icons = await buttons.evaluateAll((nodes) =>
        nodes.map((node) => {
          const own = node.getBoundingClientRect()
          const icon = node.querySelector('svg')!.getBoundingClientRect()
          const label = node.querySelector('span:not([aria-hidden])')!
          const style = getComputedStyle(label)
          return {
            inside: icon.left >= own.left && icon.right <= own.right,
            middle:
              icon.top + icon.height / 2 - label.getBoundingClientRect().top,
            line: parseFloat(style.lineHeight),
          }
        }),
      )
      for (const icon of icons) {
        expect(icon.inside).toBe(true)
        expect(icon.middle).toBeGreaterThan(0)
        expect(icon.middle).toBeLessThan(icon.line)
      }

      // and the texts and the right answers wrap anywhere and are not clipped, each line
      // directly under its button, the next item --space-group below it
      await expect(
        form(page).getByText(rightLine(lang, LONG_RIGHT)),
      ).toBeVisible()
      const inline = await px(page, '--space-inline')
      const group = await px(page, '--space-group')
      const lines = await buttons.evaluateAll((nodes) =>
        nodes.map((node) => {
          const entry = node.parentElement!
          const line = entry.querySelector(':scope > span')!
          const box = line.getBoundingClientRect()
          const next = entry.nextElementSibling?.querySelector('button')
          return {
            right: box.right,
            clipped:
              line.scrollWidth > line.clientWidth ||
              node.scrollWidth > node.clientWidth,
            wrap: getComputedStyle(line).overflowWrap,
            focusable: line.querySelectorAll('a, button, [tabindex]').length,
            below: box.top - node.getBoundingClientRect().bottom,
            toNext: next ? next.getBoundingClientRect().top - box.bottom : null,
          }
        }),
      )
      expect(lines).toHaveLength(25)
      for (const line of lines) {
        expect(line.right).toBeLessThanOrEqual(width)
        expect(line.clipped).toBe(false)
        expect(line.wrap).toBe('anywhere')
        expect(line.focusable).toBe(0)
        expect(Math.abs(line.below - inline)).toBeLessThanOrEqual(1)
        if (line.toNext !== null) {
          expect(Math.abs(line.toNext - group)).toBeLessThanOrEqual(1)
        }
      }

      // and the item result word wraps whole, the page has no side scroll
      const word = resultWord(page, t.studentLesson.result.wrong)
      const wordBox = (await word.boundingBox())!
      const lineHeight = parseFloat(
        await word.evaluate((el) => getComputedStyle(el).lineHeight),
      )
      expect(wordBox.height).toBeLessThanOrEqual(lineHeight * 1.5)
      await expectNoSideScroll(page, `${width} ${lang}`)

      // and on the teacher's results page the rows wrap and are not clipped, none is a tab
      // stop
      const rows = await openTeacherResults(page, seeded, lang)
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
      await expect(rows.nth(2)).toContainText(LONG_LEFT)
      await expect(rows.nth(3)).toContainText(
        t.items.matching.result.yourMatch.replace(
          '{{match}}',
          () => LONG_RIGHT,
        ),
      )
      await expect(rows.nth(4)).toContainText(
        t.items.matching.result.rightAnswer.replace(
          '{{answer}}',
          () => LONG_RIGHT,
        ),
      )

      await expectNoSideScroll(page, `results ${width} ${lang}`)

      // and the rows stand --space-group apart and the lines of a row at most
      // --space-adjacent apart
      const adjacent = await px(page, '--space-adjacent')
      const spacing = await rows.evaluateAll((nodes) =>
        nodes.map((node, at) => {
          const box = node.getBoundingClientRect()
          const next = nodes[at + 1]?.getBoundingClientRect()
          const lines = [...node.querySelectorAll('p')].map((line) =>
            line.getBoundingClientRect(),
          )
          return {
            toNext: next ? next.top - box.bottom : null,
            between: lines
              .slice(1)
              .map((line, index) => line.top - lines[index].bottom),
          }
        }),
      )
      for (const row of spacing) {
        if (row.toNext !== null) {
          expect(Math.abs(row.toNext - group)).toBeLessThanOrEqual(1)
        }
        for (const gap of row.between) {
          expect(gap).toBeLessThanOrEqual(adjacent + 1)
        }
      }
    })
  }
}

// --- R7 and R8: the extra right items ---------------------------------------------------------

const extraContents = [
  {
    lang: 'en',
    pairs: threePairs,
    extra: 'велосипед',
  },
  {
    lang: 'ru',
    pairs: [
      { left: 'кот', right: 'мяукает' },
      { left: 'пёс', right: 'лает' },
      { left: 'дом', right: 'стоит' },
    ],
    extra: 'летает',
  },
] as const

// A student of a course in the content language, the UI in the same language.
async function seedContent(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  lang: Lang,
  item: SeedItem,
  width = runWidth(),
) {
  await page.setViewportSize({ width, height: 800 })
  const seeded = await seedStudent(
    page,
    playwright,
    baseURL,
    [
      {
        title: 'Greetings',
        open: true,
        parts: [{ title: 'Vocabulary', items: [item] }],
      },
    ],
    {
      instructionLanguage: lang,
      targetLanguage: lang === 'en' ? 'en' : null,
    },
  )
  if (lang === 'ru') await chooseLanguage(page, 'ru')
  return seeded
}

for (const { lang, pairs, extra } of extraContents) {
  test(`[web-item-matching/R7-S13] A chosen extra comes back paired and is marked wrong (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const t = copy(lang)
    // given a matching item with an extra and no attempt limit
    const seeded = await seedContent(page, playwright, baseURL, lang, {
      type: 'matching',
      title: 'Extra',
      payload: { pairs, extraRights: [extra] },
    })
    await openLesson(page, seeded, lang)
    await expect(rightList(page, lang).getByRole('button')).toHaveCount(4)
    const bodies = sentBodies(page)
    const [first, second, third] = pairs

    // when the student pairs one left item with the extra and the others correctly, sends
    // and reloads the page
    await pair(page, first.left, extra, lang)
    await pair(page, second.left, second.right, lang)
    await pair(page, third.left, third.right, lang)
    await send(page, lang)
    await expect(resultWord(page, t.studentLesson.result.wrong)).toBeVisible()
    expect(bodies).toEqual([{ answer: [extra, second.right, third.right] }])
    await page.reload()

    // then the pair with the extra is shown paired with its number
    await expect(resultWord(page, t.studentLesson.result.wrong)).toBeVisible()
    await expect(
      paired(leftList(page, lang), first.left, 1, lang),
    ).toBeVisible()
    await expect(paired(rightList(page, lang), extra, 1, lang)).toBeVisible()

    // and that left item is marked wrong with its right text, the others correct
    await expect(leftItem(page, first.left, lang)).toHaveAccessibleDescription(
      `${t.studentLesson.result.wrong} ${rightLine(lang, first.right)}`,
    )
    for (const one of [second, third]) {
      await expect(leftItem(page, one.left, lang)).toHaveAccessibleDescription(
        t.studentLesson.result.correct,
      )
    }
  })
}

for (const run of [
  { lang: 'en', width: 1280, desktop: true },
  { lang: 'en', width: 360, desktop: false },
  { lang: 'en', width: 320, desktop: false },
  { lang: 'ru', width: 1280, desktop: true },
  { lang: 'ru', width: 360, desktop: false },
  { lang: 'ru', width: 320, desktop: false },
] as const) {
  test(`[web-item-matching/R8-S3] A long match is whole on the student page (${run.width} in ${run.lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.skip(
      run.desktop === phone,
      run.desktop ? 'a desktop run' : 'a phone run',
    )
    const lang: Lang = run.lang
    // given an item with a 500-character match and a 500-letter word among its extras
    const pairs = extraContents.find((one) => one.lang === lang)!.pairs
    const long = longMatches(lang)
    const matches = [long.sentence, long.word]
    const seeded = await seedContent(
      page,
      playwright,
      baseURL,
      lang,
      {
        type: 'matching',
        title: 'Long',
        payload: { pairs: pairs.slice(0, 2), extraRights: matches },
      },
      run.width,
    )
    await openLesson(page, seeded, lang)
    const left = leftList(page, lang)
    const right = rightList(page, lang)
    await expect(right.getByRole('button')).toHaveCount(4)

    // when each long match is paired
    for (const [index, match] of matches.entries()) {
      await unpaired(left, pairs[index].left).press('Enter')
      await unpaired(right, match).press('Enter')
    }

    // then each shows whole and wrapped beside its number, the lists stand side by side at
    // 1280 and stacked on a phone, and the page has no side scroll
    for (const [index, match] of matches.entries()) {
      await expectWholeBesideNumber(
        paired(right, match, index + 1, lang),
        match,
        index + 1,
      )
    }
    await expectListsPlaced(left, right, run.width === 1280)
    await expectNoSideScroll(page, `${run.width} ${lang}`)
  })
}
