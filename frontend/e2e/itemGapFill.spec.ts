import {
  expect,
  test,
  type Locator,
  type Page,
  type Request,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  chooseLanguage,
  createTeacherAndLoginInUi,
  csrfHeaders,
} from './accounts'
import {
  baselineOffset,
  expectLinesApart,
  expectWhole,
  textRoom,
  tokenPx,
} from './inline'
import { expectTitleFocused, post } from './itemSetup'
import { settle } from './layout'
import { lessonUrl, seedStudent } from './studentSetup'

// The gap-fill item type (web-content-items R9-R11) against the real backend: the draft flow,
// the first Save, the layout numbers. A run is 1280 CSS px wide on desktop-chromium and 360 on
// the two phone projects; a test that is for one kind says so in its first line. The
// stubbed 400 of R10-S9 is the only mocked answer.

let phone = false
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  phone = testInfo.project.name !== 'desktop-chromium'
})

type Lang = 'en' | 'ru'

const copy = (lang: Lang) => (lang === 'ru' ? ru : en)

// A teacher, a course, a lesson "Greetings" and one part "Vocabulary" through the API, then the
// lesson page open at the width of the run.
async function setup(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  lang: Lang = 'en',
  width = phone ? 360 : 1280,
) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  if (lang === 'ru') await chooseLanguage(page, 'ru')
  const course = await post(page, 'teacher/courses', {
    title: 'English B1',
    instructionLanguage: lang === 'ru' ? 'ru' : 'en',
    targetLanguage: lang === 'ru' ? null : 'en',
  })
  const lessons = `teacher/courses/${course.id}/lessons`
  const lesson = await post(page, lessons, { title: 'Greetings' })
  const part = await post(page, `${lessons}/${lesson.id}/parts`, {
    title: 'Vocabulary',
  })
  const itemsPath = `${lessons}/${lesson.id}/parts/${part.id}/items`
  const url = `/teacher/courses/${course.id}/lessons/${lesson.id}`
  await page.setViewportSize({ width, height: 800 })
  return {
    itemsPath,
    url,
    open: async (query = '') => {
      await page.goto(`${url}${query}`)
      // an editor view at 360 has no "Add item"; the item's own pane is the sign
      if (query) await expect(pane(page, lang)).toBeVisible()
      else {
        await expect(
          page.getByRole('button', { name: copy(lang).items.add }).first(),
        ).toBeVisible()
      }
    },
  }
}

const pane = (page: Page, lang: Lang = 'en') =>
  page.getByRole('region', { name: copy(lang).items.editor.label })
const outline = (page: Page, lang: Lang = 'en') =>
  page.getByRole('list', {
    name: copy(lang).items.listLabel.replace('{{title}}', 'Vocabulary'),
  })
const textArea = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('textbox', {
    name: copy(lang).items.gapFill.label,
    exact: true,
  })
const saveButton = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: copy(lang).items.editor.save,
    exact: true,
  })
const backButton = (page: Page) =>
  page.getByRole('button', { name: 'Back: Greetings' })

// "Add item", then the entry "Gap fill" (or «Пропуски»).
async function pickGapFill(page: Page, lang: Lang = 'en') {
  await page
    .getByRole('button', { name: copy(lang).items.add })
    .first()
    .click()
  await page
    .getByRole('list', { name: copy(lang).items.picker.label })
    .getByRole('button', {
      // the name and the description, so "Gap fill with a word box" (or «Пропуски со списком
      // слов») is not matched
      name: new RegExp(
        `${copy(lang).items.types.gapFill.full}\\s*${copy(lang).items.types.gapFill.description}`,
      ),
    })
    .click()
  await expect(page).toHaveURL(/\?item=new$/)
  await expectTitleFocused(page, lang)
}

// Every request of the API sent from now on.
function recordRequests(page: Page) {
  const sent: Request[] = []
  page.on('request', (request) => {
    if (request.url().includes('/api/')) sent.push(request)
  })
  return sent
}

const writes = (sent: Request[]) =>
  sent.filter((request) => request.method() !== 'GET')

async function noSideScroll(page: Page) {
  await settle(page)
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0)
}

// Whether some point of `locator` that lies in the window is the topmost element there, so
// the element is not entirely hidden behind the footer, the tab bar or anything else.
function notHidden(locator: Locator) {
  return locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const x = r.x + Math.min(r.width / 2, 8)
    const top = Math.max(r.top, 0)
    const bottom = Math.min(r.bottom, window.innerHeight)
    for (let y = top + 1; y < bottom; y += 4) {
      const hit = document.elementFromPoint(x, y)
      if (hit !== null && (hit === el || el.contains(hit))) return true
    }
    return false
  })
}

const gapSegments = [
  { type: 'text', text: 'I have a ' },
  { type: 'gap', answers: ['kitty', 'cat'] },
  { type: 'text', text: '.' },
]

test('[web-content-items/R9-S7] A pick of "Gap fill" opens the draft and the first Save creates the item', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a lesson with a part holding no item, the picker open
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await expect(outline(page).getByRole('button')).toHaveCount(0)
  const sent = recordRequests(page)

  // when the teacher activates "Gap fill"
  await pickGapFill(page)

  // then the editor shows the empty text area and the muted line, and no request was sent
  await expect(textArea(page)).toHaveValue('')
  await expect(pane(page).getByText(en.items.draft.preview)).toBeVisible()
  await expect(pane(page).getByText(en.items.draft.notSaved)).toBeVisible()
  await settle(page)
  expect(sent.map((request) => request.url())).toEqual([])
  if (phone) {
    // at 360 no draft row is shown, the outline is not
    await expect(
      page.getByRole('list', { name: en.parts.listLabel }),
    ).toHaveCount(0)
    await expect(backButton(page)).toBeVisible()
  } else {
    // at 1280 the part holds one row with the note
    await expect(outline(page).getByRole('button')).toHaveCount(1)
    await expect(
      outline(page).getByRole('button', {
        name: 'Gaps, Not saved yet',
        exact: true,
      }),
    ).toBeVisible()
  }

  // when the markup is typed and "Save" is pressed once
  await textArea(page).fill('I have a [kitty/cat].')
  expect(writes(sent)).toEqual([])
  const [response] = await Promise.all([
    page.waitForResponse(
      (item) =>
        item.request().method() === 'POST' && item.url().endsWith('/items'),
    ),
    saveButton(page).click(),
  ])

  // then exactly one POST was sent, with that body and no title key
  const posts = writes(sent)
  expect(posts).toHaveLength(1)
  expect(posts[0].postDataJSON()).toEqual({
    type: 'gap-fill',
    payload: { segments: gapSegments },
  })
  expect(Object.keys(posts[0].postDataJSON())).not.toContain('title')

  // and the 201 gives the new id in the address, the note, the box and one input, and the
  // focus is on the heading
  expect(response.status()).toBe(201)
  const created = (await response.json()) as { id: string | number }
  await expect(page).toHaveURL(new RegExp(`\\?item=${created.id}$`))
  await expect(
    pane(page).getByText(en.items.editor.note.saved, { exact: true }),
  ).toBeVisible()
  await expect(
    pane(page).getByRole('heading', {
      level: 2,
      name: en.items.types.gapFill.full,
    }),
  ).toBeFocused()
  await expect(
    pane(page).getByText('I have a', { exact: false }).last(),
  ).toBeVisible()
  await expect(
    pane(page).getByRole('textbox', { name: 'Gap 1', exact: true }),
  ).toHaveCount(1)
  await expect(
    pane(page).getByRole('textbox', { name: /^Gap \d+$/ }),
  ).toHaveCount(1)

  // and the part holds exactly one row with the new id (at 360 after the back button)
  if (phone) {
    await expect(backButton(page)).toBeVisible()
    await backButton(page).click()
  }
  await expect(outline(page).getByRole('button')).toHaveCount(1)
  await expect(
    outline(page).getByRole('button', {
      name: 'Gaps, I have a ___.',
      exact: true,
    }),
  ).toBeVisible()
  const listed = (await (
    await page.request.get(`/api/${lesson.itemsPath}`)
  ).json()) as { id: string | number }[]
  expect(listed.map((item) => item.id)).toEqual([created.id])
  expect(writes(sent)).toHaveLength(1)
})

test('[web-content-items/R9-S8] Discarding an edited gap-fill draft sends nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the draft open and edited with `I have a [kitty`
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await pickGapFill(page)
  const sent = recordRequests(page)
  await textArea(page).fill('I have a [kitty')

  // when the teacher presses "Discard"
  await pane(page)
    .getByRole('button', { name: en.items.editor.discard, exact: true })
    .click()

  // then "Discard changes?" is asked first
  const dialog = page.getByRole('dialog', { name: en.items.discard.title })
  await expect(dialog).toBeVisible()
  expect(sent.map((request) => request.url())).toEqual([])

  // and after "Discard changes" the draft is gone and focus is on "Add item"
  await dialog
    .getByRole('button', { name: en.items.discard.confirm, exact: true })
    .click()
  await expect(dialog).toHaveCount(0)
  const add = page.getByRole('button', { name: en.items.add }).first()
  await expect(add).toBeFocused()
  // (at 360 the outline is shown again)
  await expect(
    page.getByRole('list', { name: en.parts.listLabel }),
  ).toBeVisible()
  await expect(outline(page).getByRole('button')).toHaveCount(0)
  await expect(page).not.toHaveURL(/\?item=/)

  // and no POST and no other request of an item was sent during the run
  expect(writes(sent)).toEqual([])
  expect(
    sent.filter((request) => /\/items\/[^/?]+/.test(request.url())),
  ).toEqual([])
})

// The message of a field error: the list under the text area, no live region, the icon.
async function expectFieldMessage(page: Page, lang: Lang, message: string) {
  const area = textArea(page, lang)
  await expect(area).toHaveAttribute('aria-invalid', 'true')
  const list = pane(page, lang).locator('ul', { hasText: message })
  await expect(list).toHaveCount(1)
  await expect(list.locator('li')).toHaveCount(1)
  await expect(list.locator('li svg')).toHaveCount(1)
  expect(await list.getAttribute('role')).toBeNull()
  // the danger border (the colour is eased in, so it is polled)
  const danger = await area.evaluate((el) => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--color-danger-text)'
    el.parentElement!.append(probe)
    const colour = getComputedStyle(probe).color
    probe.remove()
    return colour
  })
  await expect(area).toHaveCSS('border-top-color', danger)
}

for (const lang of ['en', 'ru'] as const) {
  test(`[web-content-items/R10-S3] The first Save of an untouched draft shows the "add a gap" message (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the draft open and untouched in a part with no item
    const lesson = await setup(page, playwright, baseURL, lang)
    await lesson.open()
    await pickGapFill(page, lang)
    const sent = recordRequests(page)

    // when the teacher presses "Save"
    const [response] = await Promise.all([
      page.waitForResponse(
        (item) =>
          item.request().method() === 'POST' && item.url().endsWith('/items'),
      ),
      saveButton(page, lang).click(),
    ])

    // then one POST is sent with no segments and the answer is the 400 of the backend
    const posts = writes(sent)
    expect(posts).toHaveLength(1)
    expect(posts[0].postDataJSON()).toEqual({
      type: 'gap-fill',
      payload: { segments: [] },
    })
    expect(response.status()).toBe(400)
    const problem = (await response.json()) as {
      code: string
      errors: { field: string; code: string }[]
    }
    expect(problem.code).toBe('VALIDATION_FAILED')
    expect(problem.errors).toEqual([
      expect.objectContaining({ field: 'payload.segments', code: 'REQUIRED' }),
    ])

    // and the text area shows the message with the danger border and the alert icon
    await expectFieldMessage(page, lang, copy(lang).items.gapFill.errors.noGap)

    // and focus is on the text area, no banner, the note and "Save" are as before
    await expect(textArea(page, lang)).toBeFocused()
    await expect(pane(page, lang).getByRole('alert')).toHaveCount(0)
    await expect(
      pane(page, lang).getByText(copy(lang).items.draft.notSaved, {
        exact: true,
      }),
    ).toBeVisible()
    await expect(saveButton(page, lang)).toBeEnabled()
    // and no row with an id was added
    if (phone) {
      await expect(page).toHaveURL(/\?item=new$/)
      await expect(
        page.getByRole('list', { name: copy(lang).parts.listLabel }),
      ).toHaveCount(0)
    } else {
      await expect(outline(page, lang).getByRole('button')).toHaveCount(1)
    }
    const listed = (await (
      await page.request.get(`/api/${lesson.itemsPath}`)
    ).json()) as unknown[]
    expect(listed).toEqual([])
  })
}

test('[web-content-items/R10-S9] After the first Save of an untouched draft the message sits above the sticky footer', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the draft open and untouched
  const lesson = await setup(page, playwright, baseURL, 'en')
  await lesson.open()
  await pickGapFill(page, 'en')

  // when the teacher presses "Save" and the 400 is shown
  await Promise.all([
    page.waitForResponse(
      (item) =>
        item.request().method() === 'POST' && item.url().endsWith('/items'),
    ),
    saveButton(page, 'en').click(),
  ])
  await expectFieldMessage(page, 'en', copy('en').items.gapFill.errors.noGap)

  // then the message is wholly in the window, above the sticky footer
  const message = pane(page, 'en').getByText(
    copy('en').items.gapFill.errors.noGap,
    { exact: true },
  )
  await expect(textArea(page, 'en')).toBeFocused()
  await expect
    .poll(async () => {
      const box = (await message.boundingBox())!
      const footer = (await pane(page, 'en').locator('footer').boundingBox())!
      return box.y >= 0 && box.y + box.height <= footer.y + 1
    })
    .toBe(true)
})

test('[web-content-items/R9-S4] At 360 the hint wraps with no clipping and no side scroll', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the editor open (a draft) at the width of the run
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await pickGapFill(page)

  // then the text area is described by the hint, which wraps inside the pane
  const describedBy = await textArea(page).getAttribute('aria-describedby')
  expect(describedBy).toBeTruthy()
  const hint = page.locator(`[id="${describedBy!.split(' ')[0]}"]`)
  await expect(hint).toHaveText(en.items.gapFill.hint)
  const measured = await hint.evaluate((el) => {
    const rect = el.getBoundingClientRect()
    return {
      right: rect.right,
      clipped: el.scrollWidth - el.clientWidth,
      lines: rect.height / parseFloat(getComputedStyle(el).lineHeight),
    }
  })
  expect(measured.clipped).toBeLessThanOrEqual(0)
  expect(measured.right).toBeLessThanOrEqual(phone ? 360 : 1280)
  if (phone) expect(measured.lines).toBeGreaterThan(2.5)
  await noSideScroll(page)
})

// The size tokens as the browser computes them for an input in the preview box: a probe next to
// the input takes its font, so `ch` is measured as the input measures it.
function tokenSizes(input: Locator) {
  return input.evaluate((el) => {
    const style = getComputedStyle(el)
    const probe = document.createElement('div')
    probe.style.cssText = `position:absolute;visibility:hidden;box-sizing:border-box;width:var(--answer-width);height:var(--control-height);font-family:${style.fontFamily};font-size:${style.fontSize}`
    el.parentElement!.append(probe)
    const expected = probe.getBoundingClientRect()
    probe.remove()
    const actual = el.getBoundingClientRect()
    return {
      width: actual.width,
      height: actual.height,
      expectedWidth: expected.width,
      expectedHeight: expected.height,
    }
  })
}

const previewInput = (page: Page, name: string) =>
  pane(page).getByRole('textbox', { name, exact: true })

test('[web-content-items/R11-S1] Each preview input is --answer-width wide and --control-height high', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a saved gap-fill item with two gaps, open in the editor
  const lesson = await setup(page, playwright, baseURL)
  await post(page, lesson.itemsPath, {
    type: 'gap-fill',
    payload: {
      segments: [
        { type: 'text', text: 'I have a ' },
        { type: 'gap', answers: ['kitty', 'cat'] },
        { type: 'text', text: ' and a ' },
        { type: 'gap', answers: ['dog'] },
        { type: 'text', text: '.' },
      ],
    },
  })
  await lesson.open()
  await outline(page).getByRole('button').click()
  // below 64rem the editor heading takes focus late: wait, or that lands during the fill
  if (phone) {
    await expect(pane(page).getByRole('heading', { level: 2 })).toBeFocused()
  }

  // when the teacher types into the two inputs
  const first = previewInput(page, 'Gap 1')
  const second = previewInput(page, 'Gap 2')
  await first.fill('puppy')
  await second.fill('x')

  // then each input has the computed width and height of the tokens, and the typed text stays
  for (const input of [first, second]) {
    const sizes = await tokenSizes(input)
    expect(sizes.width).toBeCloseTo(sizes.expectedWidth, 0)
    expect(sizes.height).toBeCloseTo(sizes.expectedHeight, 0)
    await expect(input).toHaveAttribute('autocomplete', 'off')
    await expect(input).toHaveAttribute('spellcheck', 'false')
  }
  await expect(first).toHaveValue('puppy')
  // and no accepted answer is shown in the preview box
  const box = pane(page).locator('div:has(> div > h3) > div[lang]')
  await expect(box).toContainText('I have a')
  await expect(box).not.toContainText('kitty')
  await expect(box).not.toContainText('dog')
})

// 25 gaps between short words and one text of 500 letters with no space.
function longPreviewSegments() {
  const segments: unknown[] = [{ type: 'text', text: 'ы'.repeat(500) }]
  for (let index = 1; index <= 25; index++) {
    segments.push({ type: 'gap', answers: [`a${index}`] })
    segments.push({ type: 'text', text: ` word${index} ` })
  }
  return segments
}

test('[web-content-items/R11-S4] The preview fits with 25 gaps and a long word, and a focused input is not hidden', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a gap-fill item of 25 gaps and a text of 500 letters, at 360 (phones) or 1100
  const lesson = await setup(
    page,
    playwright,
    baseURL,
    'en',
    phone ? 360 : 1100,
  )
  await post(page, lesson.itemsPath, {
    type: 'gap-fill',
    payload: { segments: longPreviewSegments() },
  })
  await lesson.open()
  await outline(page).getByRole('button').click()
  // below 64rem the editor heading takes focus late: wait, or that takes focus from the input
  if (phone) {
    await expect(pane(page).getByRole('heading', { level: 2 })).toBeFocused()
  }

  // when the preview is shown and the last input is focused
  const inputs = pane(page).getByRole('textbox', { name: /^Gap \d+$/ })
  await expect(inputs).toHaveCount(25)
  const last = inputs.last()
  await last.focus()
  await expect(last).toBeFocused()

  // then the page has no horizontal scroll, the long word wraps inside the box
  await noSideScroll(page)
  const word = pane(page).getByText('ы'.repeat(500), { exact: false }).last()
  expect(
    await word.evaluate((el) => {
      const box = el.closest('[lang]') ?? el
      return box.scrollWidth - box.clientWidth
    }),
  ).toBeLessThanOrEqual(0)
  expect(await word.evaluate((el) => getComputedStyle(el).overflowWrap)).toBe(
    'anywhere',
  )
  // and the inputs of consecutive lines stand a margin above and below apart
  await expectLinesApart(inputs)
  // and every input is control-height high, and the focused one is not hidden by the sticky
  // footer or the tab bar
  for (const index of [0, 12, 24]) {
    const sizes = await tokenSizes(inputs.nth(index))
    expect(sizes.height).toBeCloseTo(sizes.expectedHeight, 0)
  }
  expect(await notHidden(last)).toBe(true)
})

test('[web-content-items/R10-S9] Twenty-five messages keep the sticky footer and the focused text area in view', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given an item with unsaved changes: 25 empty gaps, and a PATCH answered 400 with 25 errors
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'gap-fill',
    payload: { segments: gapSegments },
  })
  const sent = recordRequests(page)
  const patches: unknown[] = []
  await page.route(`**/api/${lesson.itemsPath}/${item.id}`, (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    patches.push(route.request().postDataJSON())
    return route.fulfill({
      status: 400,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        status: 400,
        code: 'VALIDATION_FAILED',
        errors: Array.from({ length: 25 }, (_, index) => ({
          field: `payload.segments[${index * 2}].answers[0]`,
          code: 'REQUIRED',
        })),
      }),
    })
  })
  await lesson.open(`?item=${item.id}`)
  await textArea(page).fill(Array(25).fill('[]').join(' '))

  // when the teacher presses "Save"
  await saveButton(page).click()

  // then the client sent the PATCH (an empty answer is not stopped by the syntax check)
  await expect.poll(() => patches.length).toBe(1)
  expect(writes(sent)).toHaveLength(1)

  // and the list shows 25 messages, the footer banner is added, focus is on the text area
  const list = pane(page).locator('ul', { hasText: 'Gap 1 “[]”' })
  await expect(list.locator('li')).toHaveCount(25)
  await expect(list.locator('li').first()).toContainText(
    'Gap 1 “[]” has no answer.',
  )
  await expect(list.locator('li').last()).toContainText(
    'Gap 25 “[]” has no answer.',
  )
  await expect(pane(page).getByRole('alert')).toHaveCount(1)
  await expect(textArea(page)).toBeFocused()

  // and the page has no horizontal scroll, the sticky footer keeps its place in the window,
  // and the focused text area is not hidden under it or under the tab bar
  await noSideScroll(page)
  await expect(saveButton(page)).toBeInViewport({ ratio: 1 })
  expect(await notHidden(saveButton(page))).toBe(true)
  const footer = pane(page).locator('footer')
  const box = (await footer.boundingBox())!
  const viewport = page.viewportSize()!
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)
  const tabBar = page.getByRole('navigation', { name: en.rail.label })
  // the focused text area after the Save, before this test scrolls anything: when it is in the
  // window, the footer and the tab bar do not cover it
  const overlaps = async () => {
    const area = (await textArea(page).boundingBox())!
    const covers = [(await footer.boundingBox())!]
    if (phone) covers.push((await tabBar.boundingBox())!)
    return covers.map(
      (cover) =>
        Math.min(area.y + area.height, cover.y + cover.height) -
        Math.max(area.y, cover.y),
    )
  }
  const inWindow = await textArea(page).evaluate((el) => {
    const r = el.getBoundingClientRect()
    return r.bottom > 0 && r.top < window.innerHeight
  })
  if (inWindow) {
    for (const overlap of await overlaps())
      expect(overlap).toBeLessThanOrEqual(1)
  }
  // the banner is reachable: scrolled to, it is above the footer and the tab bar, not under
  // them (the page also scrolls to it on its own in most runs; WebKit does not always)
  const banner = pane(page).getByRole('alert')
  await banner.scrollIntoViewIfNeeded()
  expect(await notHidden(banner)).toBe(true)
  // the page scrolls to the banner, which can leave the text area above the window with the 25
  // messages between; scrolled to, it is in the window clear of both
  await textArea(page).scrollIntoViewIfNeeded()
  await expect(textArea(page)).toBeFocused()
  expect(await notHidden(textArea(page))).toBe(true)
  for (const overlap of await overlaps()) expect(overlap).toBeLessThanOrEqual(1)
})

// A pointer over a preview input steps its border to the muted text colour, as other inputs do
// (design-code States, Hover); desktop only (a hover media query).
test('[web-content-items/R11-S1] A hovered preview input has the muted border and its padding is --space-group', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'hover is a desktop pointer state')
  // given a saved gap-fill item open in the editor
  const lesson = await setup(page, playwright, baseURL)
  await post(page, lesson.itemsPath, {
    type: 'gap-fill',
    payload: {
      segments: [
        { type: 'text', text: 'I have a ' },
        { type: 'gap', answers: ['kitty'] },
        { type: 'text', text: '.' },
      ],
    },
  })
  await lesson.open()
  await outline(page).getByRole('button').click()
  const input = previewInput(page, 'Gap 1')
  const token = (name: string, property: 'color' | 'width') =>
    page.evaluate(
      ([n, prop]) => {
        const probe = document.createElement('div')
        if (prop === 'color') probe.style.color = `var(${n})`
        else probe.style.width = `var(${n})`
        document.body.append(probe)
        const style = getComputedStyle(probe)
        const value = prop === 'color' ? style.color : style.width
        probe.remove()
        return value
      },
      [name, property],
    )
  await expect(input).toHaveCSS(
    'border-top-color',
    await token('--color-control-border', 'color'),
  )

  // when the pointer is over it
  await input.hover()

  // then the border is the muted text colour; the text padding is --space-group
  await expect(input).toHaveCSS(
    'border-top-color',
    await token('--color-text-muted', 'color'),
  )
  await expect(input).toHaveCSS(
    'padding-left',
    await token('--space-group', 'width'),
  )
})

// The selected gap-fill row is marked as the other rows are (web-content-items R11-S7, desktop:
// the accent fill and the bar from 64rem) and its type column fits the short name.
test('[web-content-items/R11-S7] At 1280 the selected gap-fill row has the accent fill and bar and the type name fits', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'the 360 run is in itemsPhone.spec.ts')
  // given a theory item and a gap-fill item, the gap-fill one open
  const lesson = await setup(page, playwright, baseURL)
  await post(page, lesson.itemsPath, {
    type: 'theory',
    payload: { text: 'Hello, my name is Anna.' },
  })
  await post(page, lesson.itemsPath, {
    type: 'gap-fill',
    payload: {
      segments: [
        { type: 'text', text: 'I have a ' },
        { type: 'gap', answers: ['kitty'] },
        { type: 'text', text: ' to school.' },
      ],
    },
  })
  await lesson.open()
  const rows = outline(page).getByRole('button')
  await rows.nth(1).click()

  // then it alone has aria-current, the accent fill and the 3px accent bar
  const selected = rows.nth(1)
  await expect(selected).toHaveAttribute('aria-current', 'true')
  await expect(rows.nth(0)).not.toHaveAttribute('aria-current', /.*/)
  const colour = (name: string) =>
    page.evaluate((n) => {
      const probe = document.createElement('div')
      probe.style.backgroundColor = `var(${n})`
      document.body.append(probe)
      const value = getComputedStyle(probe).backgroundColor
      probe.remove()
      return value
    }, name)
  await expect(selected).toHaveCSS(
    'background-color',
    await colour('--color-accent-subtle'),
  )
  const bar = await selected.evaluate((el) => {
    const style = getComputedStyle(el, '::before')
    return { width: style.width, colour: style.backgroundColor }
  })
  expect(bar).toEqual({ width: '3px', colour: await colour('--color-accent') })

  // and the type column holds "Gaps" whole and the page has no side scroll
  const type = selected.locator('span').nth(1)
  await expect(type).toHaveText(en.items.types.gapFill.short)
  expect(
    await type.evaluate(
      (el) =>
        el.getBoundingClientRect().height /
        parseFloat(getComputedStyle(el).lineHeight),
    ),
  ).toBeLessThan(1.5)
  await noSideScroll(page)
})

// ---- the inputs in the line (web-content-items R11-S8 to S12 and S14) ----

const text = (value: string) => ({ type: 'text', text: value })
const gap = (...answers: string[]) => ({ type: 'gap', answers })
const gaps = (page: Page) =>
  page.getByRole('textbox', { name: /^(Gap|Пропуск) \d+$/ })

// The paragraph of an input: its line width is what the input may grow to.
const lineWidth = (input: Locator) =>
  input.evaluate((el) => el.parentElement!.getBoundingClientRect().width)

// A gap-fill item on the lesson preview page, which shows the same `View` as the preview box in
// a wider column; `show` reloads it at a width.
async function gapPreview(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  lang: Lang,
  segments: unknown[],
) {
  const lesson = await setup(page, playwright, baseURL, lang)
  await post(page, lesson.itemsPath, {
    type: 'gap-fill',
    payload: { segments },
  })
  return async (width: number) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto(`${lesson.url}/preview`)
    await expect(gaps(page).first()).toBeVisible()
    await settle(page)
  }
}

for (const run of [
  {
    lang: 'en' as const,
    words: ['She ', ' it.'],
    answer: 'has never seen',
    typed: ['has never seen', 'it is still little in the city'],
  },
  {
    lang: 'ru' as const,
    words: ['Она ', ' это.'],
    answer: 'никогда не видела',
    typed: ['никогда не видела', 'если бы я знал это тогда'],
  },
]) {
  test(`[web-content-items/R11-S8] An input grows with the typed text and shrinks back (${run.lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the preview of one gap between words
    const show = await gapPreview(page, playwright, baseURL, run.lang, [
      text(run.words[0]),
      gap(run.answer),
      text(run.words[1]),
    ])
    for (const width of [1280, 360]) {
      await show(width)
      const input = gaps(page).first()
      const least = await tokenPx(input, '--answer-width')
      const control = await tokenPx(input, '--control-height')
      expect(
        Math.abs((await textRoom(input)).width - least),
      ).toBeLessThanOrEqual(0.5)

      // when the texts are typed, then each shows whole and the input is never narrower
      let grown = 0
      for (const value of run.typed) {
        await input.fill('')
        await input.pressSequentially(value)
        const read = await expectWhole(input)
        expect(read.width).toBeGreaterThanOrEqual(least - 0.5)
        expect(Math.abs(read.height - control)).toBeLessThanOrEqual(0.5)
        grown = read.width
      }
      expect(grown).toBeGreaterThan(least + 1)
      await noSideScroll(page)

      // and the cleared input is the minimum again
      await input.fill('')
      expect(
        Math.abs((await textRoom(input)).width - least),
      ).toBeLessThanOrEqual(0.5)
    }
  })
}

for (const [letter, lang] of [
  ['W', 'en'],
  ['Ш', 'ru'],
] as const) {
  test(`[web-content-items/R11-S9] An input grows no wider than its line (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a gap at the start of the text and one after words, at 360
    const show = await gapPreview(page, playwright, baseURL, lang, [
      gap('a'),
      text(' and then '),
      gap('a'),
      text('.'),
    ])
    await show(360)

    // when 200 letters are typed into each
    const [first, second] = [gaps(page).nth(0), gaps(page).nth(1)]
    await first.fill(letter.repeat(200))
    await second.fill(letter.repeat(200))

    // then each is as wide as its line less its margins, and its text scrolls inside it
    const inline = await tokenPx(first, '--space-inline')
    for (const [input, margins] of [
      [first, 1],
      [second, 2],
    ] as const) {
      const read = await textRoom(input)
      const line = await lineWidth(input)
      expect(
        Math.abs(read.width - (line - margins * inline)),
      ).toBeLessThanOrEqual(1)
      expect(read.text).toBeGreaterThan(read.room)
    }
    await noSideScroll(page)
  })
}

test('[web-content-items/R11-S10] The width never tells the right answer', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given two gaps with a short and a long right answer
  const show = await gapPreview(page, playwright, baseURL, 'en', [
    text('One '),
    gap('a'),
    text(' two '),
    gap('x'.repeat(60)),
    text('.'),
  ])
  await show(phone ? 360 : 1280)
  const [first, second] = [gaps(page).nth(0), gaps(page).nth(1)]
  const widths = async () => [
    (await textRoom(first)).width,
    (await textRoom(second)).width,
  ]

  // when both are read empty, then the widths are the minimum
  const least = await tokenPx(first, '--answer-width')
  for (const width of await widths())
    expect(Math.abs(width - least)).toBeLessThanOrEqual(0.5)

  // and after the same text they are equal and wider
  await first.fill('abcdefghijklmnopqrst')
  await second.fill('abcdefghijklmnopqrst')
  const [a, b] = await widths()
  expect(Math.abs(a - b)).toBeLessThanOrEqual(0.5)
  expect(a).toBeGreaterThan(least + 1)
})

for (const run of [
  { lang: 'en' as const, words: ['The cat ', ' here.'] },
  { lang: 'ru' as const, words: ['Кот ', ' тут.'] },
]) {
  test(`[web-content-items/R11-S11] The typed text stands on the baseline of the words around it (${run.lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the preview of one gap between words
    const show = await gapPreview(page, playwright, baseURL, run.lang, [
      text(run.words[0]),
      gap('is'),
      text(run.words[1]),
    ])
    for (const width of [1280, 360]) {
      await show(width)
      const input = gaps(page).first()
      // then the baselines agree, empty and typed
      expect(await baselineOffset(input)).toBeLessThanOrEqual(1)
      await input.fill('is')
      expect(await baselineOffset(input)).toBeLessThanOrEqual(1)
    }
  })
}

test('[web-content-items/R11-S12] Side margins keep the focus ring off the words, and a gap at a line start has no start margin', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given gaps at the text start, between words, after a line break and after a gap
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'gap-fill',
    payload: {
      segments: [
        gap('a'),
        text(' then '),
        gap('b'),
        text('. Next\n'),
        gap('c'),
        gap('d'),
        text(' end '),
        gap('e'),
      ],
    },
  })
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 })
    await lesson.open(`?item=${item.id}`)
    const inputs = gaps(page)
    await expect(inputs).toHaveCount(5)
    const [a, b, c, d, e] = [0, 1, 2, 3, 4].map((at) => inputs.nth(at))
    const inline = await tokenPx(a, '--space-inline')
    const measure = () =>
      inputs.evaluateAll((all) =>
        all.map((el) => {
          const box = el.getBoundingClientRect()
          const style = getComputedStyle(el)
          const left = el.parentElement!.getBoundingClientRect().left
          return {
            left: box.left - left,
            right: box.right - left,
            top: box.top,
            start: parseFloat(style.marginLeft),
            end: parseFloat(style.marginRight),
          }
        }),
      )
    // when the inputs are measured
    await settle(page)
    const boxes = await measure()

    // then A and C stand on the column edge and B keeps both margins
    expect(Math.abs(boxes[0].left)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(boxes[2].left)).toBeLessThanOrEqual(0.5)
    expect(boxes[1].start).toBeCloseTo(inline, 1)
    expect(boxes[1].end).toBeCloseTo(inline, 1)
    // where the text after B starts: a zero-size inline box put right before it, since WebKit
    // snaps the rects of a text range to whole pixels
    const stop = await b.evaluate((el) => {
      const range = document.createRange()
      range.setStart(el.nextSibling!.firstChild!, 0)
      range.setEnd(el.nextSibling!.firstChild!, 1)
      const box = el.getBoundingClientRect()
      const sameLine = range.getBoundingClientRect().top < box.bottom
      const mark = document.createElement('span')
      mark.style.cssText = 'display:inline-block;width:0;height:0'
      el.after(mark)
      const gap = mark.getBoundingClientRect().left - box.right
      mark.remove()
      return { gap, sameLine }
    })
    // in the narrow column the "." may wrap to the next line (`text-wrap: pretty`), and then
    // it is not beside B; in the wide one it is
    if (width === 1280) expect(stop.sameLine).toBe(true)
    if (stop.sameLine) expect(stop.gap).toBeGreaterThanOrEqual(inline - 0.5)
    // and D, directly after a gap, keeps its margin
    expect(Math.abs(boxes[3].top - boxes[2].top)).toBeLessThanOrEqual(1)
    expect(
      Math.abs(boxes[3].left - boxes[2].right - 2 * inline),
    ).toBeLessThanOrEqual(1)
    // and E, measured again when 200 letters wrap it onto a line of its own, keeps its margin
    await e.fill('W'.repeat(200))
    await settle(page)
    const [, , , above, last] = await measure()
    expect(last.top).toBeGreaterThan(above.top + 1)
    expect(Math.abs(last.left - inline)).toBeLessThanOrEqual(1)

    // and nothing that clips cuts the ring of A, focused with the keyboard
    await b.focus()
    await page.keyboard.press('Shift+Tab')
    await expect(a).toBeFocused()
    const clipped = await a.evaluate((el) => {
      const left = el.getBoundingClientRect().left
      const near: string[] = []
      for (let up = el.parentElement; up; up = up.parentElement) {
        const style = getComputedStyle(up)
        if (style.overflowX === 'visible' && style.overflowY === 'visible')
          continue
        if (left - up.getBoundingClientRect().left < 4) near.push(up.className)
      }
      return near
    })
    expect(clipped).toEqual([])
    expect(await c.isVisible()).toBe(true)
    expect(await d.isVisible()).toBe(true)
    await noSideScroll(page)
  }
})

test('[web-content-items/R11-S14] A stored, a disabled and a marked input keep the grown width', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a student's lesson with a stored answer, and a PUT that is held and answered 400
  await page.setViewportSize({ width: 1280, height: 800 })
  const seeded = await seedStudent(page, playwright, baseURL, [
    {
      title: 'Greetings',
      open: true,
      parts: [
        {
          title: 'Warm-up',
          items: [
            {
              type: 'gap-fill',
              payload: { segments: [text('She '), gap('a'), text(' it.')] },
            },
          ],
        },
      ],
    },
  ])
  const answer = `/api/student/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}/items/${seeded.lessons[0].itemIds[0]}/answer`
  const stored = await page.request.put(answer, {
    headers: await csrfHeaders(page.request),
    data: { answer: ['has never seen the sea'] },
  })
  expect(stored.status()).toBe(200)
  let release: () => void = () => undefined
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(`**${answer}`, async (route) => {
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
  await page.goto(lessonUrl(seeded))
  const input = gaps(page).first()
  await expect(input).toHaveValue('has never seen the sea')
  await settle(page)

  // then the stored text shows whole without typing
  const shown = await expectWhole(input)
  expect(shown.width).toBeGreaterThan(
    (await tokenPx(input, '--answer-width')) + 1,
  )

  // and the disabled and the marked input keep the width and the place
  const send = page.getByRole('button', {
    name: en.studentLesson.check,
    exact: true,
  })
  await send.focus()
  await page.keyboard.press('Enter')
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

// ---- "Ignore punctuation" (web-content-items R30 and R31) ----

const punctuation = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('checkbox', {
    name: copy(lang).items.gapFill.ignorePunctuation,
    exact: true,
  })

// Whether `locator` lies wholly clear of the sticky footer and of the phone tab bar.
async function clearOfBars(page: Page, locator: Locator, lang: Lang) {
  const box = (await locator.boundingBox())!
  const bars = [(await pane(page, lang).locator('footer').boundingBox())!]
  if (phone) {
    bars.push(
      (await page
        .getByRole('navigation', { name: copy(lang).rail.label })
        .boundingBox())!,
    )
  }
  return bars.every(
    (bar) => box.y + box.height <= bar.y + 1 || box.y >= bar.y + bar.height - 1,
  )
}

test('[web-content-items/R30-S3] The saved flag is there after a reload', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'the saved flag does not depend on the width')
  // given a saved gap-fill item without the flag
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'gap-fill',
    payload: { segments: gapSegments },
  })
  await lesson.open(`?item=${item.id}`)
  await expect(punctuation(page)).not.toBeChecked()

  const save = async () => {
    const [response] = await Promise.all([
      page.waitForResponse(
        (answer) => answer.request().method() === 'PATCH' && answer.ok(),
      ),
      saveButton(page).click(),
    ])
    return response.request().postDataJSON() as {
      payload: { segments: unknown[]; ignorePunctuation?: boolean }
    }
  }

  // when the teacher ticks, saves and reloads
  await punctuation(page).check()
  const first = await save()
  await page.reload()

  // then the PATCH held the flag and the box is ticked after the reload
  expect(first.payload.ignorePunctuation).toBe(true)
  await expect(punctuation(page)).toBeChecked()

  // and a text edit keeps it
  await textArea(page).fill('I have a [kitty/cat/pet].')
  const second = await save()
  await page.reload()
  expect(second.payload).toEqual({
    segments: [
      { type: 'text', text: 'I have a ' },
      { type: 'gap', answers: ['kitty', 'cat', 'pet'] },
      { type: 'text', text: '.' },
    ],
    ignorePunctuation: true,
  })
  await expect(punctuation(page)).toBeChecked()
  await expect(textArea(page)).toHaveValue('I have a [kitty/cat/pet].')
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-content-items/R31-S2] Label and hint fit at 360 CSS px (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    test.skip(!phone, 'a 360 CSS px case')
    // given a saved gap-fill item
    const lesson = await setup(page, playwright, baseURL, lang)
    const item = await post(page, lesson.itemsPath, {
      type: 'gap-fill',
      payload: { segments: gapSegments },
    })
    await lesson.open(`?item=${item.id}`)
    const box = punctuation(page, lang)

    // when the teacher scrolls the editor to the checkbox
    await box.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await settle(page)

    // then the label stands beside the box and the hint wraps under it, neither clipped
    const words = pane(page, lang).getByText(
      copy(lang).items.gapFill.ignorePunctuation,
      { exact: true },
    )
    const hintId = await box.getAttribute('aria-describedby')
    const hint = page.locator(`[id="${hintId}"]`)
    const boxRect = (await box.boundingBox())!
    const wordsRect = (await words.boundingBox())!
    const hintRect = (await hint.boundingBox())!
    expect(wordsRect.x).toBeGreaterThan(boxRect.x + boxRect.width)
    expect(wordsRect.y).toBeLessThan(boxRect.y + boxRect.height)
    expect(hintRect.y).toBeGreaterThanOrEqual(
      wordsRect.y + wordsRect.height - 1,
    )
    expect(
      await hint.evaluate(
        (el) =>
          el.getBoundingClientRect().height /
          parseFloat(getComputedStyle(el).lineHeight),
      ),
    ).toBeGreaterThan(1.5)
    for (const element of [words, hint]) {
      expect(
        await element.evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(0)
      expect(await clearOfBars(page, element, lang)).toBe(true)
    }
    await noSideScroll(page)
  })
}

test('[web-content-items/R31-S3] Keyboard use of the checkbox', async ({
  page,
  playwright,
  baseURL,
}, testInfo) => {
  // (Mobile WebKit moves no focus with Tab)
  test.skip(testInfo.project.name === 'phone-safari', 'no Tab focus')
  // given a saved gap-fill item with focus in the text area
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'gap-fill',
    payload: { segments: gapSegments },
  })
  await lesson.open(`?item=${item.id}`)
  await textArea(page).focus()
  const sent = recordRequests(page)

  // when the teacher presses Tab
  await page.keyboard.press('Tab')

  // then focus is on the checkbox, named and described, its ring visible and not covered
  const box = punctuation(page)
  await expect(box).toBeFocused()
  await expect(box).toHaveAccessibleDescription(
    en.items.gapFill.ignorePunctuationHint,
  )
  await expect(box).toHaveCSS('outline-style', 'solid')
  await settle(page)
  expect(await clearOfBars(page, box, 'en')).toBe(true)

  // and Space ticks it, a second Space unticks it, and no request was sent
  await page.keyboard.press('Space')
  await expect(box).toBeChecked()
  await page.keyboard.press('Space')
  await expect(box).not.toBeChecked()
  expect(writes(sent)).toEqual([])
})

test('[web-content-items/R31-S4] The label and the box are one hit target', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a saved gap-fill item
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'gap-fill',
    payload: { segments: gapSegments },
  })
  await lesson.open(`?item=${item.id}`)
  const box = punctuation(page)
  const words = pane(page).getByText(en.items.gapFill.ignorePunctuation, {
    exact: true,
  })
  const press = () => (phone ? words.tap() : words.click())

  // when the words of the label are pressed, then the checkbox toggles
  await press()
  await expect(box).toBeChecked()
  await press()
  await expect(box).not.toBeChecked()

  // and the label with its box is high enough for the pointer of the run
  const height = await box.evaluate(
    (el) => el.closest('label')!.getBoundingClientRect().height,
  )
  expect(height).toBeGreaterThanOrEqual((phone ? 44 : 32) - 0.5)
})
