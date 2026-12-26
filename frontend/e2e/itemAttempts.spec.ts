import {
  expect,
  test,
  type Page,
  type PlaywrightWorkerArgs,
  type Request,
} from '@playwright/test'
import { ACCEPT } from '../src/api/headers'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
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
  // A new auto-checked item has the default limit of 3.
  if (!settings.maxAttempts) {
    const cleared = await page.request.delete(
      `/api/${itemsPath}/${id}/attempts`,
      { headers: await csrf(page) },
    )
    expect(cleared.status(), 'removing the limit').toBe(200)
  }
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
      // (the page has taken the answer: the next press is not made while it is busy)
      await expect(note(page)).toHaveText(en.items.editor.note.saved)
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
    // (the same answer again is not counted)
    await putAnswer(page, seed, 0, itemId, [`dog ${attempt}`])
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

  // and two short lines, which would fit on one, stay one under the other
  await hintField(page).fill('ab\ncd')
  const short = previewBox(page).getByText(/^ab\s*cd$/)
  await expect(short).toHaveText('ab cd')
  const tops = await short.evaluate((el) => {
    const range = document.createRange()
    return [
      [0, 2],
      [3, 5],
    ].map(([from, to]) => {
      range.setStart(el.firstChild!, from)
      range.setEnd(el.firstChild!, to)
      const rect = range.getBoundingClientRect()
      return { top: rect.top, bottom: rect.bottom }
    })
  })
  expect(tops[1].top).toBeGreaterThanOrEqual(tops[0].bottom - 1)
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

// ---- Phones, keyboard and layout (web-content-items R29) ----

const texts = { en, ru }

// The page again in Russian or English.
async function reloadIn(page: Page, lang: 'en' | 'ru') {
  await page.evaluate(
    (value) => localStorage.setItem('teachdash.lang', value),
    lang,
  )
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', lang)
}

// The controls of the editor in the UI language `lang`.
function editorIn(page: Page, lang: 'en' | 'ru') {
  const t = texts[lang].items
  const editor = page.getByRole('region', { name: t.editor.label })
  const form = editor.locator('form:not(:has(footer))')
  const word = (text: string) =>
    editor.locator('button').filter({ hasText: new RegExp(`^${text}$`) })
  return {
    editor,
    form,
    limit: form.getByRole('combobox'),
    hint: form.getByRole('textbox'),
    save: form.locator('button[type="submit"]'),
    note: form.locator('button[type="submit"] + p'),
    footer: editor.locator('footer'),
    previewHeading: editor.getByRole('heading', {
      name: t.editor.preview.heading,
    }),
    box: editor
      .getByRole('heading', { name: t.editor.preview.heading })
      .locator('xpath=../following-sibling::*[1]'),
    itemSave: word(t.editor.save),
    discard: word(t.editor.discard),
    up: word(t.move.up),
    down: word(t.move.down),
    remove: word(t.delete.action),
  }
}

// Both settings are refused by the backend, as a format error each.
async function refuseSettings(page: Page) {
  for (const [segment, field] of [
    ['hint', 'text'],
    ['attempts', 'maxAttempts'],
  ]) {
    await page.route(`**/items/*/${segment}`, (route) =>
      route.fulfill({
        status: 400,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          status: 400,
          code: 'VALIDATION_FAILED',
          errors: [{ field, code: 'INVALID_FORMAT' }],
        }),
      }),
    )
  }
}

const longHint =
  'Look at the verb and at the time words around it, then think about who does it. '.repeat(
    5,
  )

test('[web-content-items/R29-S2] At 360 CSS px with wider letters the fields are one column, the button wraps its words and nothing scrolls sideways', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the editor view at 360 CSS px of an auto-checked item with a long hint
  await page.setViewportSize({ width: 360, height: 800 })
  await openItem({ page, playwright, baseURL }, gapFill, {
    hint: longHint.trim(),
    maxAttempts: 3,
  })
  await refuseSettings(page)

  for (const lang of ['en', 'ru'] as const) {
    await reloadIn(page, lang)
    const at = editorIn(page, lang)
    const copyIn = texts[lang].items.answering
    await expect(at.hint).toHaveValue(longHint.trim())
    // (wide enough that the button's words cannot stand on one line in either language)
    await widenText(page, '0.5em')

    // when the form, an error under each field and the box with the hint shown are on screen
    await at.hint.fill(`${longHint}More.`)
    await at.limit.selectOption('2')
    await at.save.click()
    await expect(
      at.form.getByText(texts[lang].fieldErrors.INVALID_FORMAT),
    ).toHaveCount(2)
    await expect(at.save).toBeEnabled()
    await at.box.getByRole('button', { name: copyIn.showHint }).click()
    await expect(at.box.getByText('More.')).toBeFocused()

    // then the page has no horizontal scroll
    await expectNoSideScroll(page, lang)
    // and the fields are one column
    const limit = (await at.limit.boundingBox())!
    const hint = (await at.hint.boundingBox())!
    expect(hint.y, lang).toBeGreaterThanOrEqual(limit.y + limit.height)
    expect(Math.abs(hint.x - limit.x), lang).toBeLessThanOrEqual(0.5)
    expect(Math.abs(hint.width - limit.width), lang).toBeLessThanOrEqual(0.5)
    // and the button's words take more than one line and are not cut
    const words = await at.save.evaluate((el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      const range = document.createRange()
      range.selectNodeContents(walker.nextNode()!)
      const rects = [...range.getClientRects()]
      const own = el.getBoundingClientRect()
      return {
        lines: new Set(rects.map((rect) => Math.round(rect.top))).size,
        cut: rects.some(
          (rect) =>
            rect.left < own.left - 0.5 ||
            rect.right > own.right + 0.5 ||
            rect.top < own.top - 0.5 ||
            rect.bottom > own.bottom + 0.5,
        ),
        right: own.right,
      }
    })
    expect(words.lines, lang).toBeGreaterThan(1)
    expect(words.cut, lang).toBe(false)
    expect(words.right, lang).toBeLessThanOrEqual(limit.x + limit.width + 0.5)
    // and the note stands on its own line, under the button
    const save = (await at.save.boundingBox())!
    const note = (await at.note.boundingBox())!
    await expect(at.note).not.toBeEmpty()
    expect(note.y, lang).toBeGreaterThanOrEqual(save.y + save.height)
    // and the help texts and errors are shown in full
    for (const line of await at.form.locator('p').all()) {
      const over = await line.evaluate((el) => el.scrollWidth - el.clientWidth)
      expect(over, `${lang} ${await line.textContent()}`).toBeLessThanOrEqual(0)
    }
    // and each control is at least 24 CSS px high
    for (const control of [at.limit, at.hint, at.save]) {
      expect(
        (await control.boundingBox())!.height,
        lang,
      ).toBeGreaterThanOrEqual(24)
    }
  }
})

test('[web-content-items/R29-S3] By keyboard the limit is chosen, the hint typed, saved and shown', async ({
  page,
  playwright,
  baseURL,
  browserName,
}, testInfo) => {
  // (Mobile WebKit moves no focus with Tab)
  test.skip(testInfo.project.name === 'phone-safari', 'no Tab focus')
  if (testInfo.project.name !== 'desktop-chromium') {
    await page.setViewportSize({ width: 360, height: 800 })
  }
  // given an auto-checked item
  const item = await openItem({ page, playwright, baseURL }, gapFill)
  const sent = writes(page)
  const tab = () => page.keyboard.press(tabKey(browserName))

  // when the teacher tabs from the item form's "Save"
  await pane(page)
    .getByRole('button', { name: en.items.editor.save, exact: true })
    .focus()
  await tab()

  // then the select is next, and a limit is chosen with the keys
  await expect(limitField(page)).toBeFocused()
  await page.keyboard.press('3')
  await expect(limitField(page)).toHaveValue('3')
  // and Enter on the closed select sends nothing
  await page.keyboard.press('Enter')
  await expect(button(page)).not.toHaveAttribute('aria-busy')
  expect(sent).toEqual([])
  // (where Enter opens the list, close it)
  await page.keyboard.press('Escape')
  await limitField(page).focus()

  // and the textarea follows, where Enter only adds a line
  await tab()
  await expect(hintField(page)).toBeFocused()
  await page.keyboard.type('Look at')
  await page.keyboard.press('Enter')
  await page.keyboard.type('the verb')
  await expect(hintField(page)).toHaveValue('Look at\nthe verb')
  await expect(button(page)).not.toHaveAttribute('aria-busy')
  expect(sent).toEqual([])

  // and then the button, which sends and keeps the focus after the answers
  await tab()
  await expect(button(page)).toBeFocused()
  const answered = answerTo(page, 'hint')
  await page.keyboard.press('Enter')
  await answered
  await expect(note(page)).toHaveText(en.items.editor.note.saved)
  await expect(button(page)).toBeFocused()
  expect(sent).toEqual([
    { call: 'PUT attempts', body: { maxAttempts: 3 } },
    { call: 'PUT hint', body: { text: 'Look at\nthe verb' } },
  ])
  expect(await item.stored()).toMatchObject({
    maxAttempts: 3,
    hint: 'Look at\nthe verb',
  })

  // and Tab goes on into the box, to "Show hint", whose press moves focus to the text
  for (let step = 0; step < 10; step += 1) {
    await tab()
    expect(
      await previewBox(page).evaluate((el) =>
        el.contains(document.activeElement),
      ),
      `Tab ${step} after the button`,
    ).toBe(true)
    if (await showHint(page).evaluate((el) => el === document.activeElement))
      break
  }
  await expect(showHint(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(previewBox(page).getByText('Look at')).toBeFocused()
  expect(sent).toHaveLength(2)
})

test('[web-content-items/R29-S6] The note coming and going moves neither the settings button, the box nor the footer and the head buttons', async ({
  page,
  playwright,
  baseURL,
}, testInfo) => {
  const desktop = testInfo.project.name === 'desktop-chromium'
  if (!desktop) await page.setViewportSize({ width: 360, height: 800 })
  // given an auto-checked item with a stored limit and hint, so that the box keeps its lines
  await openItem({ page, playwright, baseURL }, gapFill, {
    hint: 'Stored',
    maxAttempts: 3,
  })
  const widths = desktop ? [1280, 360] : [360]
  for (const lang of ['en', 'ru'] as const) {
    for (const width of widths) {
      const where = `${lang} at ${width}`
      await page.setViewportSize({ width, height: 800 })
      await reloadIn(page, lang)
      const at = editorIn(page, lang)
      const t = texts[lang].items.editor
      await expect(at.hint).toHaveValue('Stored')
      // scrolled to the end of the page
      await at.box.evaluate((el) => el.scrollIntoView({ block: 'end' }))
      const places = async () => {
        const all: Record<string, unknown> = {}
        for (const [name, locator] of Object.entries({
          button: at.save,
          box: at.previewHeading,
          footer: at.footer,
          itemSave: at.itemSave,
          discard: at.discard,
          up: at.up,
          down: at.down,
          remove: at.remove,
        })) {
          await expect(locator, `${where} ${name}`).toHaveCount(1)
          const box = (await locator.boundingBox())!
          all[name] = [box.x, box.y, box.width, box.height].map(Math.round)
        }
        return all
      }
      // the pointer stays over the button
      await at.save.hover()
      const before = await places()
      const stays = async (state: string) =>
        expect(await places(), `${where}: ${state}`).toEqual(before)
      await expect(at.note).toHaveText('')

      // when the note goes to "Unsaved changes"
      await at.hint.evaluate((el: HTMLElement) =>
        el.focus({ preventScroll: true }),
      )
      await page.keyboard.press('ControlOrMeta+a')
      await page.keyboard.insertText('Typed')
      await expect(at.note).toHaveText(t.note.unsaved)
      await stays('unsaved')

      // and while the save runs
      const release = await hold(page, 'hint')
      await at.save.click()
      await expect(at.save).toHaveAttribute('aria-busy', 'true')
      await stays('busy')

      // and to "Saved"
      release()
      await expect(at.note).toHaveText(t.note.saved)
      await expect(at.save).toBeEnabled()
      await stays('saved')
      await page.unroute('**/items/*/hint')

      // and to absent
      await at.hint.evaluate((el: HTMLElement) =>
        el.focus({ preventScroll: true }),
      )
      await page.keyboard.press('ControlOrMeta+a')
      await page.keyboard.insertText('Other')
      await expect(at.note).toHaveText(t.note.unsaved)
      await page.keyboard.press('ControlOrMeta+a')
      await page.keyboard.insertText('Typed')
      await expect(at.note).toHaveText('')
      await stays('absent')

      // and with a refused save, whose error stands under the field: the item form's footer
      // and buttons, above that field, stay when the error comes and when it goes (the
      // settings button, under the error, may move)
      const itemForm = async () => {
        const all = await places()
        return ['footer', 'itemSave', 'discard', 'up', 'down', 'remove'].map(
          (name) => [name, all[name]],
        )
      }
      // (no locator scroll between the reading and the comparisons)
      const retype = async (text: string) => {
        await at.hint.evaluate((el: HTMLElement) =>
          el.focus({ preventScroll: true }),
        )
        await page.keyboard.press('ControlOrMeta+a')
        await page.keyboard.insertText(text)
      }
      const error = at.form.getByText(texts[lang].fieldErrors.INVALID_FORMAT)
      await refuseSettings(page)
      await retype('Refused')
      const unfailed = await itemForm()
      await at.save.click()
      await expect(error).toBeVisible()
      await expect(at.save).toBeEnabled()
      expect(await itemForm(), `${where}: the error comes`).toEqual(unfailed)
      await page.unroute('**/items/*/hint')
      await page.unroute('**/items/*/attempts')

      // and the stored hint again, for the next run
      await retype('Stored')
      const restored = answerTo(page, 'hint')
      await at.save.click()
      await restored
      await expect(at.note).toHaveText(t.note.saved)
      await expect(error).toHaveCount(0)
      expect(await itemForm(), `${where}: the error goes`).toEqual(unfailed)
    }
  }
})

test('[web-content-items/R29-S7] With an item form taller than the window no settings control is hidden by the footer or the tab bar', async ({
  page,
  playwright,
  baseURL,
}, testInfo) => {
  const desktop = testInfo.project.name === 'desktop-chromium'
  if (!desktop) await page.setViewportSize({ width: 360, height: 640 })
  // given an item with a textarea taller than the window
  await openItem({ page, playwright, baseURL }, gapFill)
  for (const [width, height] of desktop
    ? [
        [1280, 800],
        [360, 640],
      ]
    : [[360, 640]]) {
    await page.setViewportSize({ width, height })
    await page.reload()
    await expect(hintField(page)).toBeVisible()
    const itemText = pane(page).getByRole('textbox', {
      name: en.items.gapFill.label,
    })
    await itemText.evaluate((el: HTMLTextAreaElement) => (el.rows = 60))
    expect((await itemText.boundingBox())!.height).toBeGreaterThan(height)
    for (const [name, control] of [
      ['select', limitField(page)],
      ['textarea', hintField(page)],
      ['button', button(page)],
    ] as const) {
      // when it is focused, coming from above, from below, and after it was scrolled to the
      // window's end itself, where the footer and the tab bar stand
      for (const from of ['above', 'below', 'end'] as const) {
        const edge =
          from === 'above'
            ? itemText
            : from === 'below'
              ? previewBox(page).locator('xpath=..').last()
              : control
        await edge.evaluate(
          (el, block) => el.scrollIntoView({ block }),
          from === 'above' ? ('start' as const) : ('end' as const),
        )
        await control.focus()
        await expect(control).toBeFocused()
        // then nothing lies over it: every point of it that is probed is its own
        const hidden = await control.evaluate((el) => {
          const own = el.getBoundingClientRect()
          const over: string[] = []
          for (const x of [own.left + 6, own.left + own.width / 2]) {
            for (const y of [
              own.top + 3,
              own.top + own.height / 2,
              own.bottom - 3,
            ]) {
              const hit = document.elementFromPoint(x, y)
              if (hit === null || !(hit === el || el.contains(hit)))
                over.push(`${Math.round(x)},${Math.round(y)}: ${hit?.tagName}`)
            }
          }
          return over
        })
        expect(hidden, `${name} from ${from} at ${width}`).toEqual([])
      }
    }
  }
})
