import {
  expect,
  test,
  type Page,
  type PlaywrightWorkerArgs,
  type Request,
} from '@playwright/test'
import { ACCEPT } from '../src/api/headers'
import en from '../src/i18n/en.json' with { type: 'json' }
import { loginInUi, tabKey } from './accounts'
import { settingsStops } from './itemSettingsStops'
import { csrf, post, realLesson } from './itemSetup'
import {
  expectNoSideScroll,
  gapSegment,
  putAnswer,
  seedStudent,
  textSegment,
  widenText,
} from './studentSetup'

// The number of attempts and the hint of a saved item (web-content-items R25), on the real
// backend.

type Fixtures = {
  page: Page
  playwright: PlaywrightWorkerArgs['playwright']
  baseURL: string | undefined
}

const copy = en.items.answering

const gapFill = {
  type: 'gap-fill',
  payload: {
    segments: [textSegment('I have a '), gapSegment('cat'), textSegment('.')],
  },
}
const theory = { type: 'theory', payload: { text: 'Present simple.' } }
const dropdown = {
  type: 'dropdown',
  payload: {
    segments: [
      textSegment('The cat '),
      { type: 'gap', options: ['is', 'was'], correct: 0 },
      textSegment(' here.'),
    ],
  },
}

type Stored = {
  id: string | number
  title: string | null
  version: number
  hint: string | null
  maxAttempts: number | null
}

const pane = (page: Page) =>
  page.getByRole('region', { name: en.items.editor.label })
const hintField = (page: Page) =>
  pane(page).getByRole('textbox', { name: copy.hint, exact: true })
const limitField = (page: Page) =>
  pane(page).getByRole('combobox', { name: copy.attempts, exact: true })
// The settings' own form: the one with no footer.
const settingsForm = (page: Page) =>
  pane(page).locator('form:not(:has(footer))')
const button = (page: Page) =>
  settingsForm(page).locator('button[type="submit"]')
const note = (page: Page) =>
  settingsForm(page).locator('button[type="submit"] + p')
const announced = (page: Page) =>
  page.getByRole('status').filter({ hasText: en.items.editor.saved })

// A lesson holding one item made through the API, its editor open in the window of the
// project.
async function openItem(
  { page, playwright, baseURL }: Fixtures,
  item: { type: string; title?: string; payload: unknown },
  settings: { hint?: string; maxAttempts?: number } = {},
) {
  const size = page.viewportSize()!
  const lesson = await realLesson(page, playwright, baseURL, ['Warm-up'])
  const itemsPath = lesson.itemsPath(0)
  const id = String((await post(page, itemsPath, item)).id)
  for (const [path, data] of [
    ['hint', settings.hint && { text: settings.hint }],
    ['attempts', settings.maxAttempts && { maxAttempts: settings.maxAttempts }],
  ] as const) {
    if (!data) continue
    const response = await page.request.put(`/api/${itemsPath}/${id}/${path}`, {
      headers: await csrf(page),
      data,
    })
    expect(response.status(), path).toBe(200)
  }
  await lesson.open()
  const url = `${new URL(page.url()).pathname}?item=${id}`
  await page.setViewportSize(size)
  await page.goto(url)
  await expect(hintField(page)).toBeVisible()
  // What the backend holds now.
  const stored = async () => {
    const response = await page.request.get(`/api/${itemsPath}`, {
      headers: { Accept: ACCEPT },
    })
    expect(response.status(), 'the items').toBe(200)
    const items = (await response.json()) as Stored[]
    return items.find((each) => String(each.id) === id)!
  }
  return { id, itemsPath, url, stored }
}

// The calls that change something, from now on, as "METHOD last-segment" and the body.
function writes(page: Page) {
  const sent: { call: string; body: unknown }[] = []
  page.on('request', (request: Request) => {
    const { pathname } = new URL(request.url())
    if (!pathname.startsWith('/api/') || request.method() === 'GET') return
    const body = request.postData()
    sent.push({
      call: `${request.method()} ${pathname.split('/').at(-1)}`,
      body: body === null ? undefined : (JSON.parse(body) as unknown),
    })
  })
  return sent
}

const answerTo = (page: Page, segment: 'hint' | 'attempts') =>
  page.waitForResponse(
    (response) =>
      response.request().method() !== 'GET' &&
      response.url().endsWith(`/${segment}`),
  )

// Presses the settings button as a keyboard does.
async function press(page: Page) {
  await button(page).focus()
  await page.keyboard.press('Enter')
}

// Holds the requests to one setting until `release`, then lets them reach the backend.
async function hold(page: Page, segment: 'hint' | 'attempts') {
  let release!: () => void
  const gate = new Promise<void>((resolve) => (release = resolve))
  await page.route(`**/items/*/${segment}`, async (route) => {
    await gate
    await route.continue()
  })
  return release
}

test('[web-content-items/R25-S8] In a dropdown item Tab goes from "Save" through the number of attempts, the hint and their button into the preview box', async ({
  page,
  playwright,
  baseURL,
  browserName,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'a desktop run')
  // given at 80rem and wider a saved dropdown item with no unsaved changes
  await openItem({ page, playwright, baseURL }, dropdown)
  const discard = pane(page).getByRole('button', {
    name: en.items.editor.discard,
    exact: true,
  })
  await expect(discard).toBeDisabled()
  const box = pane(page)
    .getByRole('heading', { name: en.items.editor.preview.heading })
    .locator('xpath=../following-sibling::*[1]')

  // when focus is moved to "Save" of the item and Tab is pressed
  await pane(page)
    .getByRole('button', { name: en.items.editor.save, exact: true })
    .focus()

  // then the select, the textarea and the button take focus in turn, and only then the box
  for (const stop of settingsStops(pane(page), { autoChecked: true })) {
    await page.keyboard.press(tabKey(browserName))
    await expect(stop).toBeFocused()
  }
  await page.keyboard.press(tabKey(browserName))
  await expect(
    box.getByRole('combobox', { name: 'Gap 1', exact: true }),
  ).toBeFocused()
})

test('[web-content-items/R25-S9] Saving only the hint sends one PUT and shows the item of the answer', async ({
  page,
  playwright,
  baseURL,
}, testInfo) => {
  // given a gap-fill item with no limit and no hint, its title and text then changed in
  // another tab
  const item = await openItem({ page, playwright, baseURL }, gapFill)
  const renamed = await page.request.patch(
    `/api/${item.itemsPath}/${item.id}`,
    {
      headers: await csrf(page),
      data: {
        version: 1,
        title: 'Cats',
        payload: {
          segments: [
            textSegment('She has a '),
            gapSegment('dog'),
            textSegment('.'),
          ],
        },
      },
    },
  )
  expect(renamed.status()).toBe(200)
  await hintField(page).fill('Look at the verb')
  const sent = writes(page)

  // when the teacher presses the button and the backend answers 200
  const answered = answerTo(page, 'hint')
  await press(page)
  expect((await answered).status()).toBe(200)

  // then one request was sent, the note says "Saved" with its icon, it is announced once and
  // the button is enabled with focus on it
  await expect(note(page)).toHaveText(en.items.editor.note.saved)
  await expect(note(page).locator('svg')).toHaveCount(1)
  await expect(announced(page)).toHaveCount(1)
  await expect(button(page)).toBeEnabled()
  await expect(button(page)).toBeFocused()
  expect(sent).toEqual([
    { call: 'PUT hint', body: { text: 'Look at the verb' } },
  ])
  // and the head, the item form and the row show the item of the answer
  await expect(pane(page).getByRole('heading', { level: 2 })).toHaveText('Cats')
  await expect(
    pane(page).getByRole('textbox', { name: en.items.editor.titleLabel }),
  ).toHaveValue('Cats')
  await expect(
    pane(page).getByRole('textbox', { name: en.items.gapFill.label }),
  ).toHaveValue('She has a [dog].')
  if (testInfo.project.name === 'desktop-chromium') {
    // (a row shows the text of its item, not the title)
    await expect(page.locator(`[data-item-id="${item.id}"]`)).toContainText(
      'She has a',
    )
  }
  expect((await item.stored()).hint).toBe('Look at the verb')
  // and pressing the button again sends nothing: a later save is the next request
  await press(page)
  await hintField(page).fill('Look again')
  const next = answerTo(page, 'hint')
  await press(page)
  await next
  expect(sent.slice(1)).toEqual([
    { call: 'PUT hint', body: { text: 'Look again' } },
  ])
})

test('[web-content-items/R25-S10] Saving only the limit sends one PUT of the number', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a gap-fill item with no limit and a hint
  const item = await openItem({ page, playwright, baseURL }, gapFill, {
    hint: 'Look at the verb',
  })
  await expect(hintField(page)).toHaveValue('Look at the verb')
  const sent = writes(page)

  // when the teacher chooses "3" and presses the button
  await limitField(page).selectOption('3')
  const answered = answerTo(page, 'attempts')
  await press(page)
  expect((await answered).status()).toBe(200)

  // then one request was sent, the note says "Saved" and it is announced
  await expect(note(page)).toHaveText(en.items.editor.note.saved)
  await expect(announced(page)).toHaveCount(1)
  expect(sent).toEqual([{ call: 'PUT attempts', body: { maxAttempts: 3 } }])
  expect(await item.stored()).toMatchObject({
    maxAttempts: 3,
    hint: 'Look at the verb',
    version: 1,
  })
})

test('[web-content-items/R25-S11] Saving both sends the limit first and then the hint, and says "saved" once', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given "3" chosen and "Look" typed on an item with neither, both calls held
  const item = await openItem({ page, playwright, baseURL }, gapFill)
  await limitField(page).selectOption('3')
  await hintField(page).fill('Look')
  const releaseLimit = await hold(page, 'attempts')
  const releaseHint = await hold(page, 'hint')
  const sent = writes(page)

  // when the teacher presses the button
  await press(page)

  // then only the limit has been sent while its call is held
  await expect(button(page)).toHaveAttribute('aria-busy', 'true')
  await expect.poll(() => sent.length).toBe(1)
  expect(sent).toEqual([{ call: 'PUT attempts', body: { maxAttempts: 3 } }])

  // and the hint is sent after its answer, nothing announced yet
  releaseLimit()
  await expect.poll(() => sent.length).toBe(2)
  expect(sent[1]).toEqual({ call: 'PUT hint', body: { text: 'Look' } })
  await expect(announced(page)).toHaveCount(0)

  // and after the second answer both are shown as saved, announced once
  releaseHint()
  await expect(note(page)).toHaveText(en.items.editor.note.saved)
  await expect(announced(page)).toHaveCount(1)
  await expect(limitField(page)).toHaveValue('3')
  await expect(hintField(page)).toHaveValue('Look')
  expect(await item.stored()).toMatchObject({ maxAttempts: 3, hint: 'Look' })
})

test('[web-content-items/R25-S13] An emptied and a blank hint remove the stored one, also after a reload', async ({
  page,
  playwright,
  baseURL,
}) => {
  const item = await openItem({ page, playwright, baseURL }, theory, {
    hint: 'Look',
  })
  const sent = writes(page)
  for (const typed of ['', '  \n\u00a0']) {
    // given a theory item with the stored hint "Look"
    if ((await item.stored()).hint === null) {
      await hintField(page).fill('Look')
      const restored = answerTo(page, 'hint')
      await press(page)
      await restored
    }
    await expect(hintField(page)).toHaveValue('Look')
    sent.length = 0

    // when the teacher empties the textarea, or leaves blanks, and presses the button
    await hintField(page).fill(typed)
    const answered = answerTo(page, 'hint')
    await press(page)
    expect((await answered).status()).toBe(200)

    // then one DELETE with no body is sent, the textarea is empty and the note says "Saved"
    await expect(hintField(page)).toHaveValue('')
    await expect(note(page)).toHaveText(en.items.editor.note.saved)
    expect(sent).toEqual([{ call: 'DELETE hint', body: undefined }])
    expect((await item.stored()).hint).toBeNull()
    await page.reload()
    await expect(hintField(page)).toHaveValue('')
    await expect(note(page)).toHaveText('')
  }
})

test('[web-content-items/R25-S16] A hint of 500 UTF-16 units is stored whole and one of 501 is not sent', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a gap-fill item with no hint and no limit
  const item = await openItem({ page, playwright, baseURL }, gapFill)
  const sent = writes(page)

  // when 250 emoji (500 units) are saved, then 498 Cyrillic letters and one emoji
  for (const text of ['🙂'.repeat(250), `${'ё'.repeat(498)}𝄞`]) {
    expect(text.length).toBe(500)
    sent.length = 0
    await hintField(page).fill(text)
    const answered = answerTo(page, 'hint')
    await press(page)

    // then the hint is sent whole and stored
    expect((await answered).status()).toBe(200)
    expect(sent).toEqual([{ call: 'PUT hint', body: { text } }])
    expect((await item.stored()).hint).toBe(text)
    await page.reload()
    await expect(hintField(page)).toHaveValue(text)
  }

  // and when one more unit is typed with "3" chosen, nothing at all is sent
  const stored = (await item.stored()).hint!
  const long = `${'🙂'.repeat(250)}a`
  expect(long.length).toBe(501)
  sent.length = 0
  await limitField(page).selectOption('3')
  await hintField(page).fill(long)
  await press(page)
  await expect(hintField(page)).toBeFocused()
  await expect(hintField(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(
    settingsForm(page).getByText(copy.tooLong, { exact: true }),
  ).toBeVisible()
  await expect(hintField(page)).not.toHaveAttribute('maxlength')
  await expect(hintField(page)).toHaveValue(long)
  await expect(limitField(page)).toHaveValue('3')
  await expect(note(page)).toHaveText(en.items.editor.note.unsaved)
  expect(sent).toEqual([])
  // and the backend refuses that text too, so the page's limit is the backend's
  const refused = await page.request.put(
    `/api/${item.itemsPath}/${item.id}/hint`,
    { headers: await csrf(page), data: { text: long } },
  )
  expect(refused.status()).toBe(400)
  expect(await refused.json()).toMatchObject({
    code: 'VALIDATION_FAILED',
    errors: [{ field: 'text', code: 'TOO_LONG' }],
  })
  expect(await item.stored()).toMatchObject({
    hint: stored,
    maxAttempts: null,
  })
})

test('[web-content-items/R25-S17] The backend refuses a NUL and a lone surrogate, and the hint says so', async ({
  page,
  playwright,
  baseURL,
}) => {
  const item = await openItem({ page, playwright, baseURL }, theory)
  const sent = writes(page)
  for (const code of [0, 0xd800]) {
    // given a hint holding U+0000, and then a lone surrogate, put in by script (a lone
    // surrogate does not survive the way Playwright types)
    await page.reload()
    await expect(hintField(page)).toBeVisible()
    sent.length = 0
    await hintField(page).evaluate((el: HTMLTextAreaElement, unit) => {
      Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        'value',
      )!.set!.call(el, `a${String.fromCharCode(unit)}b`)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }, code)
    const text = `a${String.fromCharCode(code)}b`

    // when the teacher presses the button
    const answered = answerTo(page, 'hint')
    await press(page)
    const response = await answered

    // then the text was sent as typed and refused for its format
    expect(sent).toEqual([{ call: 'PUT hint', body: { text } }])
    expect(response.status()).toBe(400)
    expect(await response.json()).toMatchObject({
      code: 'VALIDATION_FAILED',
      errors: [{ field: 'text', code: 'INVALID_FORMAT' }],
    })
    // and the message stands under the textarea, which takes focus and keeps the text
    await expect(
      settingsForm(page).getByText(en.fieldErrors.INVALID_FORMAT, {
        exact: true,
      }),
    ).toBeVisible()
    await expect(hintField(page)).toBeFocused()
    await expect(hintField(page)).toHaveValue(text)
    await expect(note(page)).toHaveText(en.items.editor.note.unsaved)
    expect((await item.stored()).hint).toBeNull()
  }
})

test('[web-content-items/R25-S33] A limit below the attempts a student has used is accepted with no warning', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item with no limit for which a student has used 4 attempts
  const seed = await seedStudent(page, playwright, baseURL, [
    {
      title: 'Greetings',
      open: true,
      parts: [{ title: 'Warm-up', items: [gapFill] }],
    },
  ])
  const itemId = seed.lessons[0].itemIds[0]
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await putAnswer(page, seed, 0, itemId, ['dog'])
  }
  await page.context().clearCookies()
  await loginInUi(page, seed.teacher, /\/teacher$/)
  await page.goto(
    `/teacher/courses/${seed.courseId}/lessons/${seed.lessons[0].id}?item=${itemId}`,
  )
  await expect(hintField(page)).toBeVisible()

  // when the teacher chooses "2" and presses the button
  await limitField(page).selectOption('2')
  const answered = answerTo(page, 'attempts')
  await press(page)
  const response = await answered

  // then it is accepted, the note says "Saved" and no dialog or warning is shown
  expect(response.status()).toBe(200)
  expect(await response.json()).toMatchObject({ maxAttempts: 2 })
  await expect(note(page)).toHaveText(en.items.editor.note.saved)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(limitField(page)).toHaveValue('2')
  await expect(limitField(page)).toHaveAccessibleDescription(copy.attemptsHelp)
})

// ---- A preview taller than the pane (design.md decision 12) ----

const tallGapFill = {
  type: 'gap-fill',
  payload: {
    segments: Array.from({ length: 12 }, (_, at) => [
      textSegment(`Line ${at + 1}\n\nsecond line\n\nthird line `),
      gapSegment('cat'),
    ]).flat(),
  },
}

// Where the focused control stands against the window part of the pane, and the pane's scroll.
const focusInPane = (page: Page) =>
  pane(page).evaluate((el) => {
    const control = document.activeElement!.getBoundingClientRect()
    const top = el.getBoundingClientRect().top
    return {
      preview:
        el.contains(document.activeElement) &&
        document.activeElement!.closest('form, button') === null,
      above: top - control.top,
      below:
        control.bottom - Math.min(top + el.clientHeight, window.innerHeight),
      scroll: el.scrollTop,
    }
  })

// design.md decision 12
test('Tab and Shift+Tab keep every control of a preview taller than the pane in view, and a pointer press scrolls nothing', async ({
  page,
  playwright,
  baseURL,
  browserName,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'a desktop run')
  // given at 1600x800 a saved item whose preview is taller than the pane
  await page.setViewportSize({ width: 1600, height: 800 })
  await openItem({ page, playwright, baseURL }, tallGapFill)
  const boxes = settingsForm(page)
    .locator('xpath=../following-sibling::*[1]')
    .getByRole('textbox')
  await expect(boxes.last()).toBeAttached()
  const previewHeight = await boxes.evaluateAll(
    (all) =>
      all.at(-1)!.getBoundingClientRect().bottom -
      all[0].getBoundingClientRect().top,
  )
  expect(previewHeight).toBeGreaterThan(800)
  // and a form column far taller than the preview, so the preview stays stuck for long
  await hintField(page).evaluate((el: HTMLTextAreaElement) => (el.rows = 120))

  // when the pane is at its top, the preview stuck there, and focus goes from the settings
  // button into the preview with Tab, and on to its end
  await button(page).evaluate((el) => el.focus({ preventScroll: true }))
  await pane(page).evaluate((el) => (el.scrollTop = 0))
  const steps: Awaited<ReturnType<typeof focusInPane>>[] = []
  for (let step = 0; step < 40; step += 1) {
    await page.keyboard.press(tabKey(browserName))
    const at = await focusInPane(page)
    if (!at.preview) break
    steps.push(at)
  }
  // then each focused box is wholly in view
  expect(steps.length).toBeGreaterThanOrEqual(10)
  for (const [step, at] of steps.entries()) {
    expect(at.above, `Tab ${step}`).toBeLessThanOrEqual(0.5)
    expect(at.below, `Tab ${step}`).toBeLessThanOrEqual(0.5)
  }

  // and a jump to the last box, the preview stuck at the top, brings it into view
  await button(page).evaluate((el) => el.focus({ preventScroll: true }))
  await pane(page).evaluate((el) => (el.scrollTop = 250))
  await boxes.last().focus()
  const jumped = await focusInPane(page)
  expect(jumped.above).toBeLessThanOrEqual(0.5)
  expect(jumped.below).toBeLessThanOrEqual(0.5)

  // and the same on the way back with Shift+Tab from the last box, ending on the button
  for (let step = 0; step < 40; step += 1) {
    await page.keyboard.press(`Shift+${tabKey(browserName)}`)
    const at = await focusInPane(page)
    if (!at.preview) break
    expect(at.above, `Shift+Tab ${step}`).toBeLessThanOrEqual(0.5)
    expect(at.below, `Shift+Tab ${step}`).toBeLessThanOrEqual(0.5)
  }
  await expect(button(page)).toBeFocused()

  // and when a box that the bottom edge cuts is pressed with the pointer, nothing scrolls:
  // the preview is stuck, and the window is made to end in the middle of a box
  await pane(page).evaluate((el) => (el.scrollTop = 400))
  const box = boxes.nth(7)
  const top = (await box.boundingBox())!.y
  await page.setViewportSize({ width: 1600, height: Math.round(top) + 8 })
  const cut = (await box.boundingBox())!
  expect(cut.y + cut.height).toBeGreaterThan(Math.round(top) + 9)
  const before = await pane(page).evaluate((el) => el.scrollTop)
  await page.mouse.click(cut.x + cut.width / 2, cut.y + 3)
  await expect(box).toBeFocused()
  const at = await focusInPane(page)
  expect(at.below).toBeGreaterThan(0.5)
  expect(at.scroll).toBe(before)
})

// ---- The preview box (web-content-items R32) ----

// The sunken box of "How students see it".
const previewBox = (page: Page) =>
  pane(page)
    .getByRole('heading', { name: en.items.editor.preview.heading })
    .locator('xpath=../following-sibling::*[1]')
const showHint = (page: Page) =>
  previewBox(page).getByRole('button', { name: copy.showHint, exact: true })

test('[web-content-items/R32-S4] Pressing "Show hint" shows the typed hint and moves focus to it, sending nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item with the typed, unsaved hint
  await openItem({ page, playwright, baseURL }, gapFill)
  await expect(showHint(page)).toHaveCount(0)
  const sent = writes(page)
  await hintField(page).fill('Look at the verb')

  // when the teacher presses "Show hint" in the box
  await showHint(page).click()

  // then the button is gone, the text stands in its place with the focus, and nothing is sent
  await expect(showHint(page)).toHaveCount(0)
  const text = previewBox(page).getByText('Look at the verb', { exact: true })
  await expect(text).toBeFocused()
  expect(await text.evaluate((el) => el.tagName)).toBe('P')
  expect(sent).toEqual([])
})

// design.md decision 12: the hint button ends the preview box.
test('Pressing "Show hint" at the end of a preview taller than the pane scrolls nothing, by keyboard or pointer', async ({
  page,
  playwright,
  baseURL,
  browserName,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'a desktop run')
  await page.setViewportSize({ width: 1600, height: 800 })
  await openItem({ page, playwright, baseURL }, tallGapFill, {
    hint: 'Look at the verb',
  })
  const text = previewBox(page).getByText('Look at the verb', { exact: true })
  const scroll = () => pane(page).evaluate((el) => el.scrollTop)
  // what of the focused text is outside the window part of the pane
  const inView = async () => {
    const at = await focusInPane(page)
    expect(at.above).toBeLessThanOrEqual(0.5)
    expect(at.below).toBeLessThanOrEqual(0.5)
  }
  // a form column far taller than the preview, so the preview stays stuck for long
  const tall = () =>
    hintField(page).evaluate((el: HTMLTextAreaElement) => (el.rows = 120))

  // when Tab goes from the settings button to "Show hint", and Enter presses it
  await tall()
  await button(page).evaluate((el) => el.focus({ preventScroll: true }))
  await pane(page).evaluate((el) => (el.scrollTop = 0))
  for (let step = 0; step < 40; step += 1) {
    await page.keyboard.press(tabKey(browserName))
    if (await showHint(page).evaluate((el) => el === document.activeElement))
      break
  }
  await expect(showHint(page)).toBeFocused()
  await inView()
  const byKey = await scroll()
  await page.keyboard.press('Enter')

  // then the text has the focus and the pane has not moved
  await expect(text).toBeFocused()
  await inView()
  expect(await scroll()).toBe(byKey)

  // and the same with the pointer, the pane at its end
  await page.reload()
  await expect(showHint(page)).toBeAttached()
  await tall()
  await pane(page).evaluate((el) => (el.scrollTop = el.scrollHeight))
  await expect(showHint(page)).toBeInViewport({ ratio: 1 })
  const byPointer = await scroll()
  const place = (await showHint(page).boundingBox())!
  await page.mouse.click(place.x + place.width / 2, place.y + place.height / 2)
  await expect(text).toBeFocused()
  await inView()
  expect(await scroll()).toBe(byPointer)
})

test('[web-content-items/R32-S8] At 360 CSS px the shown hint keeps its line break, wraps a long word and shows the asterisks', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given at 360 CSS px a hint of two lines, the second a 300-letter word, holding "**x**"
  await page.setViewportSize({ width: 360, height: 800 })
  await openItem({ page, playwright, baseURL }, gapFill)
  const hint = `Look at **x**\n${'a'.repeat(300)}`
  await hintField(page).fill(hint)
  await widenText(page, '0.05em')

  // when the teacher presses "Show hint"
  await showHint(page).click()

  // then the text is as typed
  const text = previewBox(page).getByText('Look at **x**')
  await expect(text).toBeFocused()
  expect(await text.evaluate((el) => el.textContent)).toBe(hint)
  expect(await text.locator('*').count()).toBe(0)
  // and the two lines stand apart, and the word wraps inside the box
  const lines = await text.evaluate((el) => {
    const node = el.firstChild!
    const all = node.textContent!
    const rectsOf = (from: number, to: number) => {
      const range = document.createRange()
      range.setStart(node, from)
      range.setEnd(node, to)
      return [...range.getClientRects()].filter((rect) => rect.width > 0)
    }
    const at = all.indexOf('\n')
    const first = rectsOf(0, at)
    const second = rectsOf(at + 1, all.length)
    return {
      firstBottom: Math.max(...first.map((rect) => rect.bottom)),
      secondTop: Math.min(...second.map((rect) => rect.top)),
      wordLines: second.length,
      right: Math.max(...second.map((rect) => rect.right)),
    }
  })
  expect(lines.secondTop).toBeGreaterThanOrEqual(lines.firstBottom - 1)
  expect(lines.wordLines).toBeGreaterThan(1)
  const box = (await previewBox(page).boundingBox())!
  expect(lines.right).toBeLessThanOrEqual(box.x + box.width + 0.5)
  // and the page has no horizontal scroll
  await expectNoSideScroll(page, 'the hint shown')
})

// ---- Leaving with typed settings (web-content-items R33) ----

test('[web-content-items/R33-S1] A typed hint asks "Discard changes?" on the way out, and the answer covers it', async ({
  page,
  playwright,
  baseURL,
}, testInfo) => {
  // given B open with only a typed hint unsaved, beside another item
  const item = await openItem({ page, playwright, baseURL }, theory, {
    hint: 'Stored',
  })
  await post(page, item.itemsPath, theory)
  await page.reload()
  await expect(hintField(page)).toHaveValue('Stored')
  await hintField(page).fill('Typed')
  const phone = testInfo.project.name !== 'desktop-chromium'
  // the way out: another row, on a phone the title bar's back button
  const leave = () =>
    phone
      ? page.getByRole('button', { name: /^Back: / }).click()
      : page.locator('[data-item-id]').nth(1).click()
  const dialog = page.getByRole('dialog', { name: en.items.discard.title })
  const sent = writes(page)

  // when the teacher leaves and keeps editing
  await leave()
  await expect(dialog).toHaveCount(1)
  await dialog.getByRole('button', { name: en.items.discard.cancel }).click()

  // then the hint is kept
  await expect(dialog).toHaveCount(0)
  await expect(hintField(page)).toHaveValue('Typed')
  await expect(note(page)).toHaveText(en.items.editor.note.unsaved)

  // and after "Discard changes" the page is left, and B shows the stored hint again
  await leave()
  await dialog.getByRole('button', { name: en.items.discard.confirm }).click()
  if (phone) await expect(hintField(page)).toHaveCount(0)
  await page.locator(`[data-item-id="${item.id}"]`).click()
  await expect(hintField(page)).toHaveValue('Stored')
  await expect(note(page)).toHaveText('')
  expect(sent).toEqual([])
})

test('[web-content-items/R33-S4] Closing or reloading the tab asks while the limit is unsaved alone', async ({
  page,
  playwright,
  baseURL,
}) => {
  await openItem({ page, playwright, baseURL }, gapFill)
  const cancelled = () =>
    page.evaluate(
      () =>
        !window.dispatchEvent(new Event('beforeunload', { cancelable: true })),
    )
  expect(await cancelled()).toBe(false)

  // when only the limit is chosen, the page cancels the event and shows no dialog of its own
  await limitField(page).selectOption('3')
  expect(await cancelled()).toBe(true)
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // and after a save nothing is asked
  const answered = answerTo(page, 'attempts')
  await press(page)
  await answered
  await expect(note(page)).toHaveText(en.items.editor.note.saved)
  expect(await cancelled()).toBe(false)
})

test('[web-content-items/R33-S18] The width switch keeps the typed values, the focus and the selection', async ({
  page,
  playwright,
  baseURL,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'a desktop run')
  // given a chosen limit and a typed hint unsaved, three letters selected, at 1100
  await page.setViewportSize({ width: 1100, height: 800 })
  await openItem({ page, playwright, baseURL }, gapFill)
  await limitField(page).selectOption('3')
  await hintField(page).fill('Typed')
  await hintField(page).evaluate((el: HTMLTextAreaElement) => {
    el.focus()
    el.setSelectionRange(1, 4)
  })
  const sent = writes(page)

  // when the window is narrowed to 1000 and widened again
  for (const width of [1000, 1100]) {
    await page.setViewportSize({ width, height: 800 })
    await expect(page.getByRole('button', { name: /^Back: / })).toHaveCount(
      width < 1024 ? 1 : 0,
    )
    // then the values, the focus and the selection are kept
    await expect(hintField(page)).toBeFocused()
    expect(
      await hintField(page).evaluate((el: HTMLTextAreaElement) => [
        el.value,
        el.selectionStart,
        el.selectionEnd,
      ]),
    ).toEqual(['Typed', 1, 4])
    await expect(limitField(page)).toHaveValue('3')
    await expect(note(page)).toHaveText(en.items.editor.note.unsaved)
  }
  expect(sent).toEqual([])
})
