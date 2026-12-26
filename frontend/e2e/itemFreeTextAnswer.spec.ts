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

// The Written answer item on the student lesson page (web-item-free-text R5 and R6) against the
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

// A hover must not race a running transition: with reduced motion the field has none. This
// mirrors withoutTransitions in itemDropdownAnswer.spec.ts (issue #836 merges the copies).
const withoutTransitions = async (page: Page, item: Locator) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(item).toHaveCSS('transition-duration', '0s')
}

// The items ----------------------------------------------------------------------------------

type Payload = { prompt: string; minLength?: number; maxLength?: number }
const freeText = (title: string, payload: Partial<Payload> = {}): SeedItem => ({
  type: 'free-text',
  title,
  payload: { prompt: 'Describe your day.', ...payload },
})
// The limits 5 and 500 of most runs.
const day = (payload: Partial<Payload> = {}) =>
  freeText('Your day', { minLength: 5, maxLength: 500, ...payload })

async function seed(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  items: SeedItem[],
  options: { width?: number } = {},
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
    { targetLanguage: 'en' },
  )
}

// The page -----------------------------------------------------------------------------------

const form = (page: Page, index = 0) => page.locator('form').nth(index)
const area = (page: Page, lang: Lang = 'en', index = 0) =>
  form(page, index).getByRole('textbox', {
    name: copy(lang).items.freeText.view.answerLabel,
    exact: true,
  })
const sendButton = (page: Page, lang: Lang = 'en', index = 0) =>
  form(page, index).getByRole('button', {
    name: copy(lang).studentLesson.send,
    exact: true,
  })
// The frame's result line ("Waiting for the teacher"), not the hidden words of other texts.
const waiting = (page: Page, lang: Lang = 'en', index = 0) =>
  form(page, index)
    .locator('p > span')
    .filter({
      hasText: new RegExp(`^${copy(lang).studentLesson.result.unchecked}$`),
    })
const sent = (page: Page, lang: Lang = 'en', index = 0) =>
  form(page, index).getByRole('group', {
    name: copy(lang).items.freeText.result.sent,
    exact: true,
  })
const boxOf = (group: Locator) => group.locator(':scope > div')
// The sent-text box holding `text`.
const boxOfText = (page: Page, text: string) =>
  boxOf(sent(page)).filter({ hasText: text })

const textOf = (locator: Locator) =>
  locator.evaluate((el) => el.textContent ?? '')

async function openLesson(page: Page, seeded: Seeded, lang: Lang = 'en') {
  await page.goto(lessonUrl(seeded))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    seeded.lessons[0].title,
  )
  await expect(sendButton(page, lang)).toBeVisible()
  await settle(page)
}

// Presses Send the way a keyboard user does (Safari does not focus a button on a click).
async function send(page: Page, lang: Lang = 'en', index = 0) {
  const button = sendButton(page, lang, index)
  await button.focus()
  await page.keyboard.press('Enter')
}

// Sets the text of a field in code, as a paste or a script does: the field cannot take a NUL
// or a lone surrogate from a keyboard.
async function setText(field: Locator, text: string) {
  await field.evaluate((el, value) => {
    const textarea = el as HTMLTextAreaElement
    const setter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!
    setter.call(textarea, value)
    textarea.dispatchEvent(new Event('input', { bubbles: true }))
  }, text)
  await expect.poll(() => field.inputValue()).toBe(text)
}

// The texts of the elements the field names in `aria-describedby`, in that order, and the
// elements themselves.
async function describedBy(field: Locator) {
  await expect(field).toHaveAttribute('aria-describedby', /\S/)
  const ids = (await field.getAttribute('aria-describedby'))!.split(/\s+/)
  const page = field.page()
  return ids.map((id) => page.locator(`[id="${id}"]`))
}
async function describedTexts(field: Locator) {
  const parts = await describedBy(field)
  return Promise.all(parts.map((part) => textOf(part)))
}

const fillIn = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{\{(\w+)(?:, number)?\}\}/g, (_, key: string) =>
    String(values[key]),
  )
const num = (value: number, lang: Lang) =>
  value.toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US')
const mutedBoth = (n: number, max: number, min: number, lang: Lang = 'en') =>
  fillIn(copy(lang).items.freeText.counter.both, {
    n: num(n, lang),
    max: num(max, lang),
    min: num(min, lang),
  })
const overText = (n: number, max: number, lang: Lang = 'en') =>
  fillIn(copy(lang).items.freeText.counter.over, {
    n: num(n, lang),
    max: num(max, lang),
    over: num(n - max, lang),
  })
const shortText = (n: number, max: number, short: number, lang: Lang = 'en') =>
  fillIn(copy(lang).items.freeText.counter.short, {
    n: num(n, lang),
    max: num(max, lang),
    short: num(short, lang),
  })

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
  const item = items.find((one) => one.id === seeded.lessons[0].itemIds[0])!
  const edited = await context.patch(`${base}/${partId}/items/${item.id}`, {
    headers: await csrfHeaders(context),
    data: { version: item.version, title: item.title, payload },
  })
  expect(edited.status(), 'the teacher edits the item').toBe(200)
  await context.dispose()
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

// The border and the padding of a field add up, so a marked field's text does not move.
const insetOf = (field: Locator) =>
  field.evaluate((el) => {
    const style = getComputedStyle(el)
    return parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft)
  })

// The field is marked: the attribute, the strong danger border and a message that is named by
// its description and carries the alert icon (no alert role).
async function expectMarked(page: Page, field: Locator, message?: string) {
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  await expect(field).toHaveCSS(
    'border-top-width',
    await strongBorderWidth(page),
  )
  await expect(field).toHaveCSS(
    'border-top-color',
    await tokenOf(page, 'color', '--color-danger-text'),
  )
  if (message !== undefined) {
    const parts = await describedBy(field)
    const last = parts[parts.length - 1]
    await expect(last).toHaveText(message)
    await expect(last.locator('svg')).toHaveCount(1)
  }
  await expect(page.getByRole('alert')).toHaveCount(0)
}
async function expectUnmarked(field: Locator) {
  await expect(field).not.toHaveAttribute('aria-invalid', /.*/)
}

// The frame's danger or neutral messages that must not be there.
const noBanner = async (page: Page, lang: Lang = 'en') => {
  const t = copy(lang).studentLesson
  for (const text of [t.answerInvalid, t.sendFailed, t.locked, t.tooLarge]) {
    await expect(page.getByText(text)).toHaveCount(0)
  }
}

// --- R5: the send ---------------------------------------------------------------------------

test('[web-item-free-text/R5-S4] Send sends the text as typed, and the item shows the result', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item with the limits 5 and 500 and a log of the requests
  const seeded = await seed(page, playwright, baseURL, [day()])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)
  const calls = traceCalls(page)
  const typed = '  First line\n\nSecond line, 😀  '
  await fillChecked(area(page), typed)

  // when the student presses "Send"
  await send(page)

  // then one PUT is sent with the text exactly as typed, followed by one read of the answers
  await expect.poll(() => calls.length).toBe(2)
  expect(bodies).toEqual([{ answer: typed }])
  expect(calls).toEqual(['PUT answer', 'GET answers'])
  await expect(waiting(page)).toBeVisible()
  expect(await textOf(boxOf(sent(page)))).toBe(typed)

  // and the field keeps what was typed, and the backend stored the text as sent
  await expect(area(page)).toHaveValue(typed)
  const stored = await page.request.get(
    `/api/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/answers`,
    { headers: { Accept: ACCEPT } },
  )
  const entries = (await stored.json()) as { itemId: string; answer: unknown }[]
  expect(
    entries.find((one) => one.itemId === seeded.lessons[0].itemIds[0])?.answer,
  ).toBe(typed)
})

const REFUSED = [
  { name: 'an empty field', text: '', code: 'REQUIRED' },
  { name: 'spaces and line breaks', text: ' \n  \n ', code: 'REQUIRED' },
  { name: 'a field of U+00A0', text: '\u00a0\u00a0', code: 'REQUIRED' },
  { name: 'a NUL', text: 'abc\u0000def', code: 'INVALID_FORMAT' },
  { name: 'a lone surrogate', text: 'abc\ud83dabc', code: 'INVALID_FORMAT' },
] as const

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-free-text/R5-S5] A blank text or a character that cannot be sent stops the send, is marked, and takes focus (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the item and a log of the requests
    const seeded = await seed(page, playwright, baseURL, [day()])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang)
    const t = copy(lang).items.freeText
    const bodies = sentBodies(page)
    const calls = traceCalls(page)
    const idle = await insetOf(area(page, lang))

    for (const run of REFUSED) {
      // when the text is set and the student presses "Send" with the keyboard
      await setText(area(page, lang), run.text)
      await expectUnmarked(area(page, lang))
      await send(page, lang)

      // then no request is sent and the field is marked with its message
      const message = t.answerErrors[run.code]
      await expectMarked(page, area(page, lang), message)
      expect(bodies, run.name).toEqual([])
      expect(
        calls.filter((call) => call.startsWith('PUT')),
        run.name,
      ).toEqual([])

      // and the counter stays the muted one, named before the message
      const texts = await describedTexts(area(page, lang))
      expect(texts, run.name).toEqual([
        mutedBoth(run.text.length, 500, 5, lang),
        message,
      ])
      const [counter] = await describedBy(area(page, lang))
      await expect(counter.locator('svg')).toHaveCount(0)

      // and the text does not move, focus is on the field, the text stays, no banner shows
      expect(await insetOf(area(page, lang))).toBeCloseTo(idle, 1)
      await expect(area(page, lang)).toBeFocused()
      await expect(area(page, lang)).toHaveValue(run.text)
      await noBanner(page, lang)

      // and a second press with the text unchanged is stopped again
      await send(page, lang)
      await expectMarked(page, area(page, lang), message)
      await expect(area(page, lang)).toBeFocused()
      await settle(page)
      expect(bodies, run.name).toEqual([])
    }
  })
}

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-free-text/R5-S6] A text under the minimum stops the send and the counter shows why (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the limits 50 and 500
    const seeded = await seed(page, playwright, baseURL, [
      day({ minLength: 50 }),
    ])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang)
    const bodies = sentBodies(page)
    const calls = traceCalls(page)

    // when the student types 12 characters
    await fillChecked(area(page, lang), 'a'.repeat(12))

    // then nothing is an error while typing: the muted counter and no mark
    expect(await describedTexts(area(page, lang))).toEqual([
      mutedBoth(12, 500, 50, lang),
    ])
    await expectUnmarked(area(page, lang))

    // when "Send" is pressed
    await send(page, lang)

    // then no request is sent, the counter slot is the error counter with the alert icon, and
    // focus is on the field with no banner
    const message = shortText(12, 500, 38, lang)
    await expectMarked(page, area(page, lang), message)
    expect(await describedTexts(area(page, lang))).toEqual([message])
    const [shortCounter] = await describedBy(area(page, lang))
    await expect(shortCounter).toHaveCSS('font-variant-numeric', /tabular-nums/)
    await expect(area(page, lang)).toBeFocused()
    await noBanner(page, lang)
    await settle(page)
    expect(bodies).toEqual([])

    // when the text grows to 60 characters
    await fillChecked(area(page, lang), 'a'.repeat(60))

    // then the muted counter returns at once and the second press sends one PUT
    expect(await describedTexts(area(page, lang))).toEqual([
      mutedBoth(60, 500, 50, lang),
    ])
    await expectUnmarked(area(page, lang))
    await send(page, lang)
    await expect.poll(() => calls.length).toBe(2)
    expect(bodies).toEqual([{ answer: 'a'.repeat(60) }])
  })
}

test('[web-item-free-text/R5-S6] A text over the maximum is stopped, and an unlimited field says how many characters are needed', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the limits 5 and 10 (the third run), only a minimum 50 (the fourth) and 5 and 10
  // again with spaces (the fifth)
  const seeded = await seed(page, playwright, baseURL, [
    day({ minLength: 5, maxLength: 10 }),
    freeText('Only a minimum', { minLength: 50 }),
    day({ minLength: 5, maxLength: 10 }),
  ])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)

  // when 11 characters are typed and "Send" is pressed
  await fillChecked(area(page, 'en', 0), 'a'.repeat(11))
  expect(await describedTexts(area(page, 'en', 0))).toEqual([overText(11, 10)])
  await send(page, 'en', 0)

  // then nothing is sent and focus is on the field
  await expectMarked(page, area(page, 'en', 0), overText(11, 10))
  // the over line stays the unchanged field error: no tabular figures (D28)
  const [overCounter] = await describedBy(area(page, 'en', 0))
  await expect(overCounter).not.toHaveCSS(
    'font-variant-numeric',
    /tabular-nums/,
  )
  await expect(area(page, 'en', 0)).toBeFocused()
  expect(bodies).toEqual([])

  // and after the deletion of one character the muted counter returns
  await page.keyboard.press('Backspace')
  expect(await describedTexts(area(page, 'en', 0))).toEqual([
    mutedBoth(10, 10, 5),
  ])
  await expectUnmarked(area(page, 'en', 0))

  // when 12 characters are typed into the item with no maximum and "Send" is pressed
  await fillChecked(area(page, 'en', 1), 'a'.repeat(12))
  await send(page, 'en', 1)

  // then the error counter shows no maximum
  const noMax = fillIn(en.items.freeText.counter.shortNoMax_other, {
    count: 12,
    short: 38,
  })
  await expectMarked(page, area(page, 'en', 1), noMax)
  await expect(area(page, 'en', 1)).toBeFocused()
  expect(bodies).toEqual([])

  // when 11 spaces are typed into the third item and "Send" is pressed
  await fillChecked(area(page, 'en', 2), ' '.repeat(11))
  await send(page, 'en', 2)

  // then the check follows the backend's order: the over counter stands as typed and the
  // message of an empty answer stands under it
  await expectMarked(
    page,
    area(page, 'en', 2),
    en.items.freeText.answerErrors.REQUIRED,
  )
  expect(await describedTexts(area(page, 'en', 2))).toEqual([
    overText(11, 10),
    en.items.freeText.answerErrors.REQUIRED,
  ])
  await expect(area(page, 'en', 2)).toBeFocused()
  expect(bodies).toEqual([])

  // when one more space is typed
  await page.keyboard.press('Space')

  // then the over counter stays and the message and the press mark clear
  expect(await describedTexts(area(page, 'en', 2))).toEqual([overText(12, 10)])
  await expect(
    form(page, 2).getByText(en.items.freeText.answerErrors.REQUIRED),
  ).toHaveCount(0)
})

test('[web-item-free-text/R5-S8] While busy the field is disabled, Send reads "Sending…", the old block is not dimmed, and focus comes back', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item with a stored answer and result, a new text typed, and the PUT held
  const seeded = await seed(page, playwright, baseURL, [day()])
  await putAnswer(page, seeded, 'Earlier text')
  await openLesson(page, seeded)
  await expect(waiting(page)).toBeVisible()
  const bodies = sentBodies(page)
  await fillChecked(area(page), 'A new text')
  const idle = (await sendButton(page).boundingBox())!
  const opacity = await tokenOf(page, 'opacity', '--opacity-disabled')
  const border = await area(page).evaluate(
    (el) => getComputedStyle(el).borderTopColor,
  )

  const busy = async () => {
    const field = area(page)
    await expect(field).toBeDisabled()
    await expect(field).toHaveCSS('opacity', opacity)
    await expect(field).toHaveCSS('cursor', 'not-allowed')
    await withoutTransitions(page, field)
    await field.hover({ force: true })
    await expect(field).toHaveCSS('border-top-color', border)
    // the typed text stays readable
    await expect(field).toHaveValue('A new text')
    // Send reads "Sending…" at its kept width
    const sending = page.getByRole('button', { name: en.studentLesson.sending })
    await expect(sending).toBeDisabled()
    expect(Math.round((await sending.boundingBox())!.width)).toBe(
      Math.round(idle.width),
    )
    // the old block waits under aria-busy and is not dimmed
    const block = form(page).locator('[aria-busy="true"]:has([role="group"])')
    await expect(block).toHaveCount(1)
    await expect(block).toHaveCSS('opacity', '1')
    expect(await textOf(boxOf(sent(page)))).toBe('Earlier text')
  }

  // when Send is pressed and a second submit is dispatched in code
  const first = await hold(page, ANSWER_PUT, 'PUT')
  await send(page)
  await busy()
  await form(page).evaluate((node) => (node as HTMLFormElement).requestSubmit())
  first.release()
  await first.stop()

  // then one PUT only was sent, the field is enabled, focus is on Send, the text stays
  await expect(boxOfText(page, 'A new text')).toBeVisible()
  expect(bodies).toEqual([{ answer: 'A new text' }])
  await expect(area(page)).toBeEnabled()
  await expect(sendButton(page)).toBeFocused()
  await expect(area(page)).toHaveValue('A new text')

  // when a submit comes from the field with the focus in it
  const second = await hold(page, ANSWER_PUT, 'PUT')
  await area(page).focus()
  await form(page).evaluate((node) => (node as HTMLFormElement).requestSubmit())
  await expect(area(page)).toBeDisabled()
  second.release()
  await second.stop()

  // then focus returns to the field
  await expect(area(page)).toBeEnabled()
  await expect(area(page)).toBeFocused()
})

test('[web-item-free-text/R5-S8] The stored answers fail to load, so the field and Send are held with no busy label', async ({
  page,
  playwright,
  baseURL,
}) => {
  const seeded = await seed(page, playwright, baseURL, [day()])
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
  await expect(area(page)).toBeDisabled()
  await expect(sendButton(page)).toBeDisabled()
  await expect(
    page.getByRole('button', { name: en.studentLesson.sending }),
  ).toHaveCount(0)
  await sendButton(page).click({ force: true })
  await settle(page)
  expect(calls.filter((call) => call.startsWith('PUT'))).toEqual([])
})

test('[web-item-free-text/R5-S9] A 400 at the answer is the changed-item banner with "Reload", no field is marked, and the text stays until Reload', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a stored answer "Earlier text" and a longer text typed
  const seeded = await seed(page, playwright, baseURL, [day()])
  await putAnswer(page, seeded, 'Earlier text')
  await openLesson(page, seeded)
  const typed = 'A much longer text than the stored one'
  await fillChecked(area(page), typed)

  // when the teacher lowers the maximum below the typed text and the student sends
  await teacherEdit(playwright, baseURL, seeded, {
    prompt: 'Describe your day.',
    minLength: 5,
    maxLength: 20,
  })
  await send(page)

  // then the banner shows with "Reload", no field is marked and no message is shown
  const banner = page.getByText(en.studentLesson.answerInvalid)
  await expect(banner).toBeVisible()
  await expect(form(page).locator('[aria-invalid="true"]')).toHaveCount(0)
  await expect(
    form(page).getByText(en.items.freeText.answerErrors.REQUIRED),
  ).toHaveCount(0)
  await expect(sendButton(page)).toBeFocused()

  // and the typed text stays
  await expect(area(page)).toHaveValue(typed)

  // and "Reload" shows the stored text under the new limits
  await page.getByRole('button', { name: en.studentLesson.reload }).click()
  await expect(banner).toHaveCount(0)
  await expect(area(page)).toHaveValue('Earlier text')
  expect(await describedTexts(area(page))).toEqual([mutedBoth(12, 20, 5)])
})

test('[web-item-free-text/R5-S10] Enter is a line break, Tab goes on to Send, a paste lands as pasted, and Send is the one button', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given the item and a log of the requests
  const seeded = await seed(page, playwright, baseURL, [day()])
  await openLesson(page, seeded)
  const bodies = sentBodies(page)

  // when the student types, presses Enter, pastes and tabs on
  await area(page).focus()
  await page.keyboard.type('first')
  await page.keyboard.press('Enter')
  await page.keyboard.type('second')
  await page.keyboard.insertText(' pasted\n  indented ')
  await expect(area(page)).toHaveValue('first\nsecond pasted\n  indented ')
  await page.keyboard.press(tabKey(browserName))

  // then Enter inserted a line break and sent nothing, Tab went to Send, and Send is the one
  // button of the form
  await expect(sendButton(page)).toBeFocused()
  await settle(page)
  expect(bodies).toEqual([])
  await expect(form(page).getByRole('button')).toHaveCount(1)
})

// --- R6: the result and the stored answer ---------------------------------------------------

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-free-text/R6-S1] After a send the item shows the waiting line and the sent text (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the item and a text of two lines with an empty one between them
    const seeded = await seed(page, playwright, baseURL, [day()])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang)
    const t = copy(lang)
    await expect(sent(page, lang)).toHaveCount(0)
    const typed = 'First line\n\nSecond line'
    await fillChecked(area(page, lang), typed)

    // when the student sends the text and the re-read comes back
    await send(page, lang)
    await expect(waiting(page, lang)).toBeVisible()

    // then the frame's line shows the clock icon and the waiting word, and under it stands a
    // group named by its visible label over a box with the text
    const line = waiting(page, lang).locator('xpath=..')
    await expect(line.locator('svg')).toHaveCount(1)
    const group = sent(page, lang)
    await expect(group).toBeVisible()
    const label = group.locator(':scope > span')
    await expect(label).toHaveText(t.items.freeText.result.sent)
    await expect(label).toHaveCSS('font-weight', '600')
    expect(await textOf(boxOf(group))).toBe(typed)
    const labelBox = (await label.boundingBox())!
    const lineBox = (await line.boundingBox())!
    expect(labelBox.y).toBeGreaterThan(lineBox.y + lineBox.height - 1)

    // and the field keeps the typed text and stays editable, and a further edit changes
    // neither the box nor the line
    await expect(area(page, lang)).toBeEnabled()
    await expect(area(page, lang)).toHaveValue(typed)
    await area(page, lang).focus()
    await page.keyboard.type(' more')
    expect(await textOf(boxOf(group))).toBe(typed)
    await expect(waiting(page, lang)).toBeVisible()

    // and the box and the label are no live region of their own
    await expect(group.locator('[aria-live], [role="status"]')).toHaveCount(0)
  })
}

test('[web-item-free-text/R6-S2] The box keeps the whitespace and the line breaks, shows the text literally, and its look is the sunken box', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given two items answered with an indented text and a text with markup in it
  const seeded = await seed(page, playwright, baseURL, [
    day(),
    freeText('Markup', { minLength: 5, maxLength: 500 }),
  ])
  const indented = '  indented\n\nthree lines\n    and spaces'
  const markup =
    '<b>bold</b> & <script>x</script> **not strong** # not a heading'
  await putAnswer(page, seeded, indented, 0)
  await putAnswer(page, seeded, markup, 1)

  // when the page is shown
  await openLesson(page, seeded)

  // then the text is drawn exactly as plain text, with no element made from the markup
  const first = boxOf(sent(page, 'en', 0))
  const second = boxOf(sent(page, 'en', 1))
  expect(await textOf(first)).toBe(indented)
  expect(await textOf(second)).toBe(markup)
  await expect(second.locator('*')).toHaveCount(0)
  await expect(first.locator('br')).toHaveCount(0)

  // and the box is the sunken box of the tokens, one column as wide as the field, with no
  // border or shadow and no clamp
  await expect(first).toHaveCSS('white-space', 'pre-wrap')
  await expect(first).toHaveCSS('overflow-wrap', 'anywhere')
  await expect(first).toHaveCSS(
    'background-color',
    await tokenOf(page, 'background-color', '--color-surface-sunken'),
  )
  await expect(first).toHaveCSS('border-top-width', '0px')
  await expect(first).toHaveCSS('box-shadow', 'none')
  await expect(first).toHaveCSS('overflow', 'visible')
  await expect(first).toHaveCSS('max-height', 'none')
  await expect(first).toHaveCSS(
    'border-top-left-radius',
    await tokenOf(page, 'border-top-left-radius', '--radius'),
  )
  const space = `${await pxOf(page, '--space-group')}px`
  await expect(first).toHaveCSS('padding-top', space)
  await expect(first).toHaveCSS('padding-left', space)
  await expect(first).toHaveCSS(
    'font-size',
    `${await pxOf(page, '--text-base')}px`,
  )
  const fieldBox = (await area(page).boundingBox())!
  const boxBox = (await first.boundingBox())!
  expect(Math.abs(boxBox.width - fieldBox.width)).toBeLessThanOrEqual(1)

  // and the label stands one adjacent space above the box
  const label = (await sent(page).locator(':scope > span').boundingBox())!
  expect(boxBox.y - (label.y + label.height)).toBeCloseTo(
    await pxOf(page, '--space-adjacent'),
    0,
  )

  // and the group and the box carry the content language, the label the UI language
  await expect(sent(page)).toHaveAttribute('lang', 'en')
  await expect(first).toHaveAttribute('lang', 'en')
  await expect(sent(page).locator(':scope > span')).toHaveAttribute(
    'lang',
    'en',
  )
})

test('[web-item-free-text/R6-S4] A reload shows the stored text in the field, editable, and the result under it', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a stored answer with two leading spaces and a line break
  const seeded = await seed(page, playwright, baseURL, [day()])
  const stored = '  Stored text\nline two'
  await putAnswer(page, seeded, stored)
  const calls = traceCalls(page)

  // when the page is shown
  await openLesson(page, seeded)

  // then the field holds the stored text exactly, is editable, and the counter counts it
  await expect(area(page)).toHaveValue(stored)
  await expect(area(page)).toBeEnabled()
  expect(await describedTexts(area(page))).toEqual([mutedBoth(22, 500, 5)])

  // and no mark, no banner and no announcement are shown
  await expectUnmarked(area(page))
  await noBanner(page)
  await expect(form(page).getByRole('status').first()).toHaveText('')
  expect(
    await form(page)
      .getByRole('status')
      .evaluateAll((nodes) => nodes.map((node) => node.textContent ?? '')),
  ).toEqual(['', ''])

  // and the result block is as stored: the waiting line and the box
  await expect(waiting(page)).toBeVisible()
  expect(await textOf(boxOf(sent(page)))).toBe(stored)
  expect(calls.filter((call) => call.startsWith('PUT'))).toEqual([])

  // when the page is reloaded
  await page.reload()
  await expect(sendButton(page)).toBeVisible()

  // then the same is shown
  await expect(area(page)).toHaveValue(stored)
  expect(await textOf(boxOf(sent(page)))).toBe(stored)
})

test('[web-item-free-text/R6-S5] A new send replaces the box and the line goes back to waiting', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a stored result of an earlier send
  const seeded = await seed(page, playwright, baseURL, [day()])
  await putAnswer(page, seeded, 'Old text')
  await openLesson(page, seeded)
  expect(await textOf(boxOf(sent(page)))).toBe('Old text')

  // when the student edits the text and presses "Send", the PUT held for a moment
  await fillChecked(area(page), ' New text\nin two lines ')
  const held = await hold(page, ANSWER_PUT, 'PUT')
  await send(page)

  // then the old block stays with the old text while the request runs
  await expect(
    form(page).locator('[aria-busy="true"]:has([role="group"])'),
  ).toHaveCount(1)
  expect(await textOf(boxOf(sent(page)))).toBe('Old text')
  held.release()
  await held.stop()

  // and after the re-read the box shows the new text as sent and the line waits
  await expect(boxOfText(page, 'New text')).toBeVisible()
  expect(await textOf(boxOf(sent(page)))).toBe(' New text\nin two lines ')
  await expect(waiting(page)).toBeVisible()

  // and an edit made after the send changes neither, and the field carries no result mark
  await area(page).focus()
  await page.keyboard.type('!')
  expect(await textOf(boxOf(sent(page)))).toBe(' New text\nin two lines ')
  await expectUnmarked(area(page))

  // and a reload shows the same box, untrimmed
  await page.reload()
  await expect(sendButton(page)).toBeVisible()
  expect(await textOf(boxOf(sent(page)))).toBe(' New text\nin two lines ')
  await expect(area(page)).toHaveValue(' New text\nin two lines ')
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-free-text/R6-S6] A changed item shows the note and no box, and the field keeps the stored text (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a stored answer and the teacher changing the prompt
    const seeded = await seed(page, playwright, baseURL, [day()])
    await putAnswer(page, seeded, 'Stored answer text')
    await teacherEdit(playwright, baseURL, seeded, {
      prompt: 'Describe your week.',
      minLength: 5,
      maxLength: 500,
    })
    if (lang === 'ru') await chooseLanguage(page, 'ru')

    // when the page is shown
    await openLesson(page, seeded, lang)
    const t = copy(lang)

    // then the note stands above the waiting line and no box is drawn
    const note = form(page)
      .getByRole('status')
      .filter({ hasText: t.studentLesson.itemChanged })
    await expect(note).toBeVisible()
    await expect(note.locator('svg')).toHaveCount(1)
    await expect(waiting(page, lang)).toBeVisible()
    expect((await note.boundingBox())!.y).toBeLessThan(
      (await waiting(page, lang).boundingBox())!.y,
    )
    await expect(sent(page, lang)).toHaveCount(0)

    // and the field holds the stored text, with nothing marked or announced
    await expect(area(page, lang)).toHaveValue('Stored answer text')
    await expectUnmarked(area(page, lang))
    await expect(
      form(page).getByRole('status').filter({ hasText: /\S/ }),
    ).toHaveCount(1)

    // when the teacher then lowers the maximum below the stored text
    await teacherEdit(playwright, baseURL, seeded, {
      prompt: 'Describe your week.',
      minLength: 5,
      maxLength: 10,
    })
    await page.reload()
    await expect(sendButton(page, lang)).toBeVisible()

    // then the field shows the stored text with the live over counter, and no box
    await expect(area(page, lang)).toHaveValue('Stored answer text')
    expect(await describedTexts(area(page, lang))).toEqual([
      overText(18, 10, lang),
    ])
    await expect(sent(page, lang)).toHaveCount(0)
  })
}

// The teacher's results page ------------------------------------------------------------------

for (const width of [1280, 360]) {
  for (const lang of ['en', 'ru'] as const) {
    for (const courseRead of ['failed', 'read'] as const) {
      test(`[web-item-free-text/R6-S6] The teacher's results page shows the label and the box, the course read ${courseRead} (${width} in ${lang})`, async ({
        page,
        playwright,
        baseURL,
      }) => {
        // given a student's answer to a written item
        const seeded = await seed(page, playwright, baseURL, [day()], {
          width,
        })
        const answer = '  Sent text\n\nin three lines'
        await putAnswer(page, seeded, answer)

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
        const group = page.getByRole('group', {
          name: t.items.freeText.result.sent,
          exact: true,
        })
        await expect(group).toBeVisible()

        // then the item heading, the item line and the labelled box are shown, with no View
        const section = page.locator('main section', {
          has: page.getByRole('heading', { level: 2, name: 'Your day' }),
        })
        await expect(section).toBeVisible()
        await expect(
          section.locator('p > span').filter({
            hasText: new RegExp(`^${t.studentLesson.result.unchecked}$`),
          }),
        ).toBeVisible()
        expect(await textOf(boxOf(group))).toBe(answer)
        await expect(page.getByRole('textbox')).toHaveCount(0)

        // and the content has no lang attribute when the course read failed, else `en`
        if (courseRead === 'failed') {
          await expect(group).not.toHaveAttribute('lang', /.*/)
          await expect(boxOf(group)).not.toHaveAttribute('lang', /.*/)
        } else {
          await expect(group).toHaveAttribute('lang', 'en')
          await expect(boxOf(group)).toHaveAttribute('lang', 'en')
        }
        await expectNoSideScroll(page, `results ${width} ${lang}`)
      })
    }
  }
}

test("[web-item-free-text/R6-S6] The teacher's results page shows the item line alone for an answer that is not a string", async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a stored answer, served as a number
  const seeded = await seed(page, playwright, baseURL, [day()])
  await putAnswer(page, seeded, 'Sent text')
  await page.context().clearCookies()
  await loginInUi(page, seeded.teacher, /\/teacher$/)
  const path = `**/api/teacher/courses/${seeded.courseId}/students/${seeded.studentId}/lessons/${seeded.lessons[0].id}/answers`
  await page.route(path, async (route) => {
    const response = await route.fetch()
    const list = (await response.json()) as { answer: unknown }[]
    await route.fulfill({
      response,
      json: list.map((entry) => ({ ...entry, answer: 5 })),
    })
  })

  // when the results page is shown
  await page.goto(
    `/teacher/courses/${seeded.courseId}/students/${seeded.studentId}/lessons/${seeded.lessons[0].id}`,
  )

  // then the item line stands alone
  await expect(
    page.locator('main section p > span').filter({
      hasText: new RegExp(`^${en.studentLesson.result.unchecked}$`),
    }),
  ).toBeVisible()
  await expect(page.getByRole('group')).toHaveCount(0)
})

// --- The layout claims jsdom cannot prove ---------------------------------------------------

// 2,000 characters in several lines with a word of 60 letters in the first.
const LETTER = 'w'
function longText(total: number) {
  const lines: string[] = [`Line one ${LETTER.repeat(60)} ends here.`]
  let length = lines[0].length
  while (length < total) {
    const line = `More words of the sent answer, line ${lines.length + 1}.`
    lines.push(line)
    length += line.length + 1
  }
  return lines.join('\n').slice(0, total)
}

// The element holds its text inside its box: nothing is cut off or scrolled.
const fits = (locator: Locator) =>
  locator.evaluate((el) => ({
    scrollW: el.scrollWidth,
    clientW: el.clientWidth,
    scrollH: el.scrollHeight,
    clientH: el.clientHeight,
    overflow: getComputedStyle(el).textOverflow,
  }))

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-free-text/R5-S10] The text area, the counters, the messages and Send fit the screen, with the refused-press states shown (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.setTimeout(90_000)
    // given the item with a text of 2,000 characters in several lines with a long word
    const seeded = await seed(page, playwright, baseURL, [
      day({ minLength: 50, maxLength: 5000 }),
    ])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang)
    const t = copy(lang)
    const width = runWidth()
    const field = area(page, lang)
    await fillChecked(field, longText(2000))
    await settle(page)

    // then the text area is as wide as the item column, Send is full width below 64rem, and the
    // page has no horizontal scroll
    const column = (await form(page).boundingBox())!.width
    expect((await field.boundingBox())!.width).toBeCloseTo(column, 0)
    const sendBox = (await sendButton(page, lang).boundingBox())!
    if (width < 1024) expect(sendBox.width).toBeCloseTo(column, 0)
    else expect(sendBox.width).toBeLessThan(column)
    await expectNoSideScroll(page, `${width} ${lang} long text`)

    // when the field is emptied and "Send" is pressed
    await setText(field, '')
    await send(page, lang)

    // then the message wraps between words and is never truncated, focus is on the text area,
    // and it is not hidden by the tab bar, the ring is complete
    await expectMarked(page, field, t.items.freeText.answerErrors.REQUIRED)
    const message = (await describedBy(field)).at(-1)!
    const shape = await fits(message)
    expect(shape.scrollW).toBeLessThanOrEqual(shape.clientW)
    expect(shape.overflow).not.toBe('ellipsis')
    await expect(field).toBeFocused()
    await expect.poll(() => notHidden(field)).toBe(true)
    await expect(field).toHaveCSS('outline-style', 'solid')
    await expect(field).toHaveCSS('outline-width', '2px')
    const box = (await field.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(2)
    expect(box.x + box.width + 2).toBeLessThanOrEqual(width)
    if (phone) {
      const bar = (await page
        .getByRole('navigation', { name: t.rail.label })
        .boundingBox())!
      expect(box.y + box.height / 2).toBeLessThanOrEqual(bar.y)
    }
    await expectNoSideScroll(page, `${width} ${lang} blank`)

    // when a short text is typed and "Send" is pressed
    await fillChecked(field, 'a'.repeat(12))
    await send(page, lang)

    // then the error counter wraps and is never truncated, and nothing scrolls sideways
    const counterText = shortText(12, 5000, 38, lang)
    await expectMarked(page, field, counterText)
    const counter = (await describedBy(field)).at(-1)!
    const counterShape = await fits(counter)
    expect(counterShape.scrollW).toBeLessThanOrEqual(counterShape.clientW)
    await expect(field).toBeFocused()
    await expectNoSideScroll(page, `${width} ${lang} short`)
  })
}

for (const width of [360, 320]) {
  for (const lang of ['en', 'ru'] as const) {
    for (const size of [2000, 10_000]) {
      test(`[web-item-free-text/R6-S7] A long sent text of ${size} characters fits a phone screen at ${width} px in ${lang}`, async ({
        page,
        playwright,
        baseURL,
      }) => {
        test.setTimeout(120_000)
        // given a stored answer in several lines with a word of 60 letters
        const seeded = await seed(
          page,
          playwright,
          baseURL,
          [freeText('Long answer', { minLength: 5 })],
          { width },
        )
        const text = longText(size)
        await putAnswer(page, seeded, text)
        if (lang === 'ru') await chooseLanguage(page, 'ru')

        // when the result is shown
        await openLesson(page, seeded, lang)
        const group = sent(page, lang)
        await expect(group).toBeVisible()
        const box = boxOf(group)
        expect(await textOf(box)).toBe(text)

        // then the box is one column as wide as the item column, and its text wraps and is
        // never clamped, truncated or made a scroll area
        const column = (await form(page).boundingBox())!
        const boxBox = (await box.boundingBox())!
        expect(Math.abs(boxBox.width - column.width)).toBeLessThanOrEqual(1)
        expect(boxBox.x + boxBox.width).toBeLessThanOrEqual(width)
        const shape = await fits(box)
        expect(shape.scrollW).toBeLessThanOrEqual(shape.clientW)
        expect(shape.scrollH).toBeLessThanOrEqual(shape.clientH)
        await expect(box).toHaveCSS('overflow', 'visible')
        await expect(box).toHaveCSS('max-height', 'none')

        // and the label and the waiting line wrap between words, never cut
        for (const part of [
          group.locator(':scope > span'),
          waiting(page, lang).locator('xpath=..'),
        ]) {
          const partShape = await fits(part)
          expect(partShape.scrollW).toBeLessThanOrEqual(partShape.clientW)
        }

        // and the text of the line starts after its icon, and Send is full width
        const line = waiting(page, lang).locator('xpath=..')
        const icon = (await line.locator('svg').boundingBox())!
        const word = (await waiting(page, lang).boundingBox())!
        expect(word.x).toBeGreaterThanOrEqual(icon.x + icon.width)
        expect((await sendButton(page, lang).boundingBox())!.width).toBeCloseTo(
          column.width,
          0,
        )

        // and the page has no horizontal scroll, and scrolls as a page, not inside the box
        await expectNoSideScroll(page, `${width} ${lang} ${size}`)
        if (size === 10_000) {
          const scrolls = await page.evaluate(
            () =>
              document.documentElement.scrollHeight >
              document.documentElement.clientHeight,
          )
          expect(scrolls).toBe(true)
          expect(boxBox.height).toBeGreaterThan(800)
        }
      })
    }
  }
}

// The readable measure --------------------------------------------------------------------------

// An answer of about 900 characters in several lines.
const LONG_ANSWER = Array(5)
  .fill(
    'Yesterday I walked along the river with my sister and our dog, and after breakfast I studied English for an hour.\nIn the evening I watched a film and went to bed early.',
  )
  .join('\n')

// The box's width, its computed paddings and 50ch in its own font.
const measureOf = (box: Locator) =>
  box.evaluate((node) => {
    const style = getComputedStyle(node)
    const probe = document.createElement('div')
    probe.style.cssText = 'position:absolute;visibility:hidden'
    probe.style.font = style.font
    probe.style.inlineSize = '50ch'
    document.body.append(probe)
    const cap = probe.getBoundingClientRect().width
    probe.remove()
    return {
      cap,
      width: node.getBoundingClientRect().width,
      start: parseFloat(style.paddingLeft),
      end: parseFloat(style.paddingRight),
      top: parseFloat(style.paddingTop),
      bottom: parseFloat(style.paddingBottom),
    }
  })

// The box is as wide as `column`, its text is 50ch wide, and on a 360 px window, where the
// column is narrower than the cap, the end padding is the group space again.
async function expectReadableBox(page: Page, box: Locator, column: Locator) {
  await settle(page)
  const space = await pxOf(page, '--space-group')
  const wide = await measureOf(box)
  expect((await column.boundingBox())!.width).toBeGreaterThan(
    wide.cap + 2 * space,
  )
  expect(
    Math.abs(wide.width - wide.start - wide.end - wide.cap),
  ).toBeLessThanOrEqual(0.5)
  expect(
    Math.abs(wide.width - (await column.boundingBox())!.width),
  ).toBeLessThanOrEqual(1)
  expect([wide.start, wide.top, wide.bottom]).toEqual([space, space, space])

  await page.setViewportSize({ width: 360, height: 800 })
  await expect.poll(async () => (await measureOf(box)).end).toBe(space)
  const narrow = await measureOf(box)
  expect(narrow.width).toBeLessThan(narrow.cap + 2 * space)
  await page.setViewportSize({ width: 1280, height: 800 })
}

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-free-text/R6-S8] A long sent text keeps a readable line length in a box as wide as the column (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a stored answer of about 900 characters
    const seeded = await seed(
      page,
      playwright,
      baseURL,
      [day({ maxLength: 5000 })],
      { width: 1280 },
    )
    await putAnswer(page, seeded, LONG_ANSWER)

    // when the student's lesson page shows the box
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openLesson(page, seeded, lang)

    // then the text is at most 50ch wide in a box as wide as the text area
    await expectReadableBox(page, boxOf(sent(page, lang)), area(page, lang))

    // when the teacher's results page of the lesson shows it (the login page is read in
    // English, so the stored language is dropped first)
    await page.context().clearCookies()
    await page.evaluate(() => localStorage.clear())
    await loginInUi(page, seeded.teacher, /\/teacher$/)
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await page.goto(
      `/teacher/courses/${seeded.courseId}/students/${seeded.studentId}/lessons/${seeded.lessons[0].id}`,
    )
    const group = page.getByRole('group', {
      name: copy(lang).items.freeText.result.sent,
      exact: true,
    })
    await expect(group).toBeVisible()

    // then the same holds in a box as wide as the item's section
    const section = page.locator('main section', {
      has: page.getByRole('heading', { level: 2, name: 'Your day' }),
    })
    await expectReadableBox(page, boxOf(group), section)
  })
}
