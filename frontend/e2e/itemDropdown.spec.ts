import {
  expect,
  test,
  type Locator,
  type Page,
  type Request,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi, tabKey } from './accounts'
import { settingsStops } from './itemSettingsStops'
import { baselineOffset, expectLinesApart, tokenPx } from './inline'
import { expectTitleFocused, post } from './itemSetup'
import { settle } from './layout'

// The List choice item type (web-item-dropdown R1 and R2) against the real backend: the draft
// flow, the first Save, the limits the client does not check, the layout numbers. A run is
// 1280 CSS px wide on desktop-chromium and 360 on the two phone projects; a test that is for
// one kind says so in its first line.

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
    name: copy(lang).items.dropdown.label,
    exact: true,
  })
const titleField = (page: Page) =>
  pane(page).getByRole('textbox', { name: en.items.editor.titleLabel })
const saveButton = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: copy(lang).items.editor.save,
    exact: true,
  })
const backButton = (page: Page) =>
  page.getByRole('button', { name: 'Back: Greetings' })

// "Add item", then the entry "List choice" (or «Выбор из списка»).
async function pickDropdown(page: Page, lang: Lang = 'en') {
  await page
    .getByRole('button', { name: copy(lang).items.add })
    .first()
    .click()
  await page
    .getByRole('list', { name: copy(lang).items.picker.label })
    .getByRole('button', {
      name: new RegExp(copy(lang).items.types.dropdown.full),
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

const postItem = (page: Page) =>
  page.waitForResponse(
    (item) =>
      item.request().method() === 'POST' && item.url().endsWith('/items'),
  )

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

const catSegments = [
  { type: 'text', text: 'The cat ' },
  { type: 'gap', options: ['is', 'was', 'are'], correct: 1 },
  { type: 'text', text: ' here.' },
]

// The message list under the text area: marked, one `li` with the icon for each message, no
// live region. Returns the list.
async function expectMessages(
  page: Page,
  lang: Lang,
  messages: string[],
  danger = true,
) {
  const area = textArea(page, lang)
  await expect(area).toHaveAttribute('aria-invalid', 'true')
  const list = pane(page, lang).locator('ul', { hasText: messages[0] })
  await expect(list).toHaveCount(1)
  await expect(list.locator('li')).toHaveCount(messages.length)
  await expect(list.locator('li svg')).toHaveCount(messages.length)
  for (const [index, message] of messages.entries())
    await expect(list.locator('li').nth(index)).toHaveText(message)
  expect(await list.getAttribute('role')).toBeNull()
  if (danger) {
    // the danger border (the colour is eased in, so it is polled)
    const colour = await area.evaluate((el) => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--color-danger-text)'
      el.parentElement!.append(probe)
      const value = getComputedStyle(probe).color
      probe.remove()
      return value
    })
    await expect(area).toHaveCSS('border-top-color', colour)
  }
  return list
}

test('[web-item-dropdown/R1-S7] A pick of "List choice" opens the draft and the first Save creates the item', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a lesson with a part holding no item, the picker open
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await expect(outline(page).getByRole('button')).toHaveCount(0)
  const sent = recordRequests(page)

  // when the teacher activates "List choice"
  await pickDropdown(page)

  // then no request was sent, the editor shows the empty text area, the counter and the line
  await expect(textArea(page)).toHaveValue('')
  await expect(pane(page).getByText(/^Gaps: 0 of 25\./)).toBeVisible()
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
        name: 'List, Not saved yet',
        exact: true,
      }),
    ).toBeVisible()
  }

  // when the markup is typed and "Save" is pressed once
  await textArea(page).fill('The cat [is/was*/are] here.')
  expect(writes(sent)).toEqual([])
  const [response] = await Promise.all([
    postItem(page),
    saveButton(page).click(),
  ])

  // then exactly one POST was sent, with that body and no title key
  const posts = writes(sent)
  expect(posts).toHaveLength(1)
  expect(posts[0].postDataJSON()).toEqual({
    type: 'dropdown',
    payload: { segments: catSegments },
  })
  expect(Object.keys(posts[0].postDataJSON())).not.toContain('title')

  // and the 201 gives the new id in the address, the note, the box and one select, and the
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
      name: en.items.types.dropdown.full,
    }),
  ).toBeFocused()
  await expect(
    pane(page).getByText('The cat', { exact: false }).last(),
  ).toBeVisible()
  await expect(
    pane(page).getByRole('combobox', { name: 'Gap 1', exact: true }),
  ).toHaveCount(1)
  await expect(
    pane(page).getByRole('combobox', { name: /^Gap \d+$/ }),
  ).toHaveCount(1)

  // and the part holds exactly one row with the new id (at 360 after the back button)
  if (phone) {
    await expect(backButton(page)).toBeVisible()
    await backButton(page).click()
  }
  await expect(outline(page).getByRole('button')).toHaveCount(1)
  await expect(
    outline(page).getByRole('button', {
      name: 'List, The cat ___ here.',
      exact: true,
    }),
  ).toBeVisible()
  const listed = (await (
    await page.request.get(`/api/${lesson.itemsPath}`)
  ).json()) as { id: string | number }[]
  expect(listed.map((item) => item.id)).toEqual([created.id])
  expect(writes(sent)).toHaveLength(1)
})

test('[web-item-dropdown/R1-S8] Discarding an edited dropdown draft sends nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given the draft open and edited with `The cat [is*/was`
  const lesson = await setup(page, playwright, baseURL)
  await lesson.open()
  await pickDropdown(page)
  const sent = recordRequests(page)
  await textArea(page).fill('The cat [is*/was')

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
  await expect(
    page.getByRole('button', { name: en.items.add }).first(),
  ).toBeFocused()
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

test('[web-item-dropdown/R1-S2] At 360 the hint and the limits line wrap with no clipping and no side scroll', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a saved dropdown item open in the editor at the width of the run
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'dropdown',
    payload: { segments: catSegments },
  })
  await lesson.open(`?item=${item.id}`)

  // then the text area holds the markup, has 12 rows and no maxlength, and carries the
  // content language
  await expect(textArea(page)).toHaveValue('The cat [is/was*/are] here.')
  await expect(textArea(page)).toHaveAttribute('rows', '12')
  await expect(textArea(page)).not.toHaveAttribute('maxlength', /.*/)
  await expect(textArea(page)).toHaveAttribute('lang', 'en')

  // and it is described by the hint and the limits line, which wrap inside the pane
  const ids = (await textArea(page).getAttribute('aria-describedby'))!.split(
    ' ',
  )
  expect(ids.length).toBeGreaterThanOrEqual(2)
  const [hint, limits] = ids.map((id) => page.locator(`[id="${id}"]`))
  await expect(hint).toHaveText(en.items.dropdown.hint)
  await expect(limits).toHaveText(
    'Gaps: 1 of 25. Each gap has 2 to 5 options of up to 100 characters. Text between gaps: up to 500 characters.',
  )
  expect(await limits.getAttribute('role')).toBeNull()
  expect(await limits.getAttribute('aria-live')).toBeNull()
  // the count is in tabular figures, and the text area keeps the body font and resizes in height
  await expect(limits).toHaveCSS('font-variant-numeric', 'tabular-nums')
  await expect(textArea(page)).toHaveCSS('resize', 'vertical')
  const bodyFont = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--font-body'),
  )
  expect(bodyFont.trim()).not.toBe('')
  expect(
    await textArea(page).evaluate((el, font) => {
      const probe = document.createElement('span')
      probe.style.fontFamily = font
      document.body.append(probe)
      const expected = getComputedStyle(probe).fontFamily
      probe.remove()
      return getComputedStyle(el).fontFamily === expected
    }, bodyFont.trim()),
  ).toBe(true)
  await expect(pane(page).getByText('51 segments')).toHaveCount(0)
  for (const line of [hint, limits]) {
    const measured = await line.evaluate((el) => {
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
  }
  await noSideScroll(page)
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-dropdown/R2-S4] The first Save of an untouched draft shows the "add a gap" message (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the draft open and untouched in a part with no item
    const lesson = await setup(page, playwright, baseURL, lang)
    await lesson.open()
    await pickDropdown(page, lang)
    const sent = recordRequests(page)

    // when the teacher presses "Save"
    const [response] = await Promise.all([
      postItem(page),
      saveButton(page, lang).click(),
    ])

    // then one POST is sent with no segments and the answer is the 400 of the backend
    const posts = writes(sent)
    expect(posts).toHaveLength(1)
    expect(posts[0].postDataJSON()).toEqual({
      type: 'dropdown',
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
    await expectMessages(page, lang, [copy(lang).items.dropdown.errors.noGap])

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

// One limit the client does not check: the text, what the backend answers, the message.
const limitCases = [
  {
    name: 'an option of 101 letters',
    text: `The cat [${'a'.repeat(101)}*/b] here.`,
    field: 'payload.segments[1].options[0]',
    message: `An option in gap 1 “[${'a'.repeat(101)}*/b]” is longer than 100 characters. Shorten it.`,
  },
  {
    name: 'a text of 501 letters',
    text: `${'a'.repeat(501)} [is*/was]`,
    field: 'payload.segments[0].text',
    message: en.items.gapFill.errors.textTooLong
      .replace('{{number}}', '1')
      .replace('{{max}}', '500'),
  },
  {
    name: '26 gaps',
    text: '[a*/b]'.repeat(26),
    field: 'payload.segments',
    message: en.items.gapFill.errors.tooManyGaps.replace('{{max}}', '25'),
  },
]

for (const limit of limitCases) {
  test(`[web-item-dropdown/R2-S6] A limit the client does not check comes back from the real backend: ${limit.name}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given the draft open with the text
    const lesson = await setup(page, playwright, baseURL)
    await lesson.open()
    await pickDropdown(page)
    const sent = recordRequests(page)
    await textArea(page).fill(limit.text)

    // when the teacher presses "Save"
    const [response] = await Promise.all([
      postItem(page),
      saveButton(page).click(),
    ])

    // then the check found no error and one POST was sent, and the answer is the 400
    expect(writes(sent)).toHaveLength(1)
    expect(response.status()).toBe(400)
    const problem = (await response.json()) as {
      code: string
      errors: { field: string; code: string }[]
    }
    expect(problem.code).toBe('VALIDATION_FAILED')
    expect(problem.errors).toEqual([
      expect.objectContaining({ field: limit.field, code: 'TOO_LONG' }),
    ])

    // and the text area shows the message, is marked and focused, the text stays, no row
    const list = await expectMessages(page, 'en', [limit.message])
    await expect(textArea(page)).toBeFocused()
    await expect(textArea(page)).toHaveValue(limit.text)
    const listed = (await (
      await page.request.get(`/api/${lesson.itemsPath}`)
    ).json()) as unknown[]
    expect(listed).toEqual([])
    await expect(page).toHaveURL(/\?item=new$/)

    // and the quote of 101 letters wraps inside its row, with no side scroll (the proof of
    // `overflow-wrap: anywhere` on the field error look)
    if (limit.name === 'an option of 101 letters') {
      const row = list.locator('li').first()
      const measured = await row.evaluate((el) => {
        const rect = el.getBoundingClientRect()
        return {
          right: rect.right,
          viewport: document.documentElement.clientWidth,
          clipped: el.scrollWidth - el.clientWidth,
          wrap: getComputedStyle(el.querySelector('span') ?? el).overflowWrap,
          lines: rect.height / parseFloat(getComputedStyle(el).lineHeight),
        }
      })
      expect(measured.right).toBeLessThanOrEqual(measured.viewport)
      expect(measured.clipped).toBeLessThanOrEqual(0)
      if (phone) {
        expect(measured.wrap).toBe('anywhere')
        expect(measured.lines).toBeGreaterThan(2.5)
      }
    }
    await noSideScroll(page)
  })
}

test('[web-item-dropdown/R2-S10] Twenty-five faulty gaps keep the footer and the focused text area reachable', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a stored item edited to 25 gaps of one option
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'dropdown',
    payload: { segments: catSegments },
  })
  await lesson.open(`?item=${item.id}`)
  const sent = recordRequests(page)
  await textArea(page).fill('[a*]'.repeat(25))

  // when the teacher presses "Save"
  await saveButton(page).click()

  // then the list shows 25 messages in order, the banner is added, focus is on the text area
  const list = pane(page).locator('ul', { hasText: 'Gap 1 “[a*]”' })
  await expect(list.locator('li')).toHaveCount(25)
  for (const index of [0, 24]) {
    await expect(list.locator('li').nth(index)).toHaveText(
      en.items.dropdown.errors.tooFewOptions
        .replace('{{number}}', String(index + 1))
        .replace('{{snippet}}', '[a*]')
        .replace('{{min}}', '2'),
    )
  }
  await expect(pane(page).getByRole('alert')).toHaveCount(1)
  await expect(textArea(page)).toBeFocused()
  // and no request was sent
  await settle(page)
  expect(writes(sent)).toEqual([])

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
  // at 1280 the focused text area is in the window right after the Save; at 360 the page brings
  // the banner into view (web-content-items R7), which scrolls the 25 messages and the text area
  // above it, so there the text area or the banner is in the window and the text area is checked once scrolled to
  if (phone) {
    const bannerShown = await pane(page)
      .getByRole('alert')
      .evaluate((el) => el.getBoundingClientRect().bottom > 0)
    expect(inWindow || bannerShown).toBe(true)
  } else expect(inWindow).toBe(true)
  if (inWindow) {
    for (const overlap of await overlaps())
      expect(overlap).toBeLessThanOrEqual(1)
  }
  // the banner is reachable: scrolled to, it is above the footer and the tab bar
  const banner = pane(page).getByRole('alert')
  await banner.scrollIntoViewIfNeeded()
  expect(await notHidden(banner)).toBe(true)
  // the text area scrolled to is in the window, clear of both
  await textArea(page).scrollIntoViewIfNeeded()
  await expect(textArea(page)).toBeFocused()
  expect(await notHidden(textArea(page))).toBe(true)
  for (const overlap of await overlaps()) expect(overlap).toBeLessThanOrEqual(1)
})

test('[web-item-dropdown/R2-S11] An item stored with an edge space or a no-break space saves unchanged until its text is edited', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'a desktop run')
  // given two items stored through the real API with the options `" go"` and U+00A0
  const lesson = await setup(page, playwright, baseURL)
  const stored = [
    {
      options: ['go', ' go'],
      correct: 0,
      message: 'Gap 1 “[go*/go]” lists an option twice. List each option once.',
    },
    {
      options: ['\u00A0', 'go'],
      correct: 1,
      message:
        'Gap 1 “[/go*]” has an empty option. Write the option or remove the extra slash.',
    },
  ].map((item) => ({
    ...item,
    segments: [
      { type: 'text', text: 'Say ' },
      { type: 'gap', options: item.options, correct: item.correct },
      { type: 'text', text: ' now.' },
    ],
  }))
  const ids: (string | number)[] = []
  for (const item of stored) {
    const created = await post(page, lesson.itemsPath, {
      type: 'dropdown',
      payload: { segments: item.segments },
    })
    ids.push(created.id)
  }

  for (const [index, item] of stored.entries()) {
    // when the teacher changes only the Title and presses "Save"
    await lesson.open(`?item=${ids[index]}`)
    const sent = recordRequests(page)
    await titleField(page).fill(`Title ${index + 1}`)
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'PATCH'),
      saveButton(page).click(),
    ])

    // then the check finds nothing: one PATCH with the stored payload unchanged, 200, "Saved"
    const patches = writes(sent)
    expect(patches).toHaveLength(1)
    expect(patches[0].postDataJSON().payload).toEqual({
      segments: item.segments,
    })
    expect(response.status()).toBe(200)
    await expect(
      pane(page).getByText(en.items.editor.note.saved, { exact: true }),
    ).toBeVisible()
    await expect(pane(page).getByRole('alert')).toHaveCount(0)

    // when a character is typed in the text area and deleted again, and "Save" is pressed
    await textArea(page).focus()
    await textArea(page).press('Control+End')
    await page.keyboard.type('x')
    await page.keyboard.press('Backspace')
    await saveButton(page).click()

    // then the first change made the payload what the text parses to: the check applies,
    // the message is shown and no request is sent
    await expectMessages(page, 'en', [item.message])
    await settle(page)
    expect(writes(sent)).toHaveLength(1)
  }
})

// ---- the view and the layout (web-item-dropdown R3 and R4) ----

// A value of a token for `property`, as the browser computes it (px for a length, rgb for a
// colour), through a probe element appended to `parent`.
function tokenOf(locator: Locator, property: string, token: string) {
  return locator.evaluate(
    (el, [prop, name]) => {
      const probe = document.createElement('span')
      probe.style.cssText = 'position: absolute; display: block;'
      probe.style.setProperty(prop, `var(${name})`)
      el.parentElement!.parentElement!.append(probe)
      const value = getComputedStyle(probe).getPropertyValue(prop)
      probe.remove()
      return value
    },
    [property, token],
  )
}

const gapSelects = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('combobox', {
    name: new RegExp(
      `^${copy(lang).items.gapFill.gapLabel.replace('{{number}}', '\\d+')}$`,
    ),
  })

const gapSegmentOf = (...options: string[]) => ({
  type: 'gap',
  options,
  correct: 0,
})

// The vertical overlap of an element with the sticky footer and, on a phone, the tab bar.
async function coverOverlaps(page: Page, target: Locator, lang: Lang = 'en') {
  const box = (await target.boundingBox())!
  const covers = [(await pane(page, lang).locator('footer').boundingBox())!]
  if (phone) {
    covers.push(
      (await page
        .getByRole('navigation', { name: copy(lang).rail.label })
        .boundingBox())!,
    )
  }
  return covers.map(
    (cover) =>
      Math.min(box.y + box.height, cover.y + cover.height) -
      Math.max(box.y, cover.y),
  )
}

// What the select of a gap measures: its wrapper with the margins against the line (the
// paragraph that holds it), the least width, the clipping of its text.
function measureSelect(select: Locator) {
  return select.evaluate((el) => {
    const wrap = el.parentElement!
    const line = wrap.parentElement!.getBoundingClientRect()
    const box = wrap.getBoundingClientRect()
    const style = getComputedStyle(wrap)
    return {
      width: box.width,
      margins:
        parseFloat(style.marginInlineStart) + parseFloat(style.marginInlineEnd),
      line: line.width,
      height: el.getBoundingClientRect().height,
      overflow: getComputedStyle(el).textOverflow,
      // how far the text of the picked option reaches past the room the select leaves it
      clipped: (() => {
        const own = getComputedStyle(el)
        const probe = document.createElement('span')
        probe.style.cssText = `position: absolute; white-space: nowrap; font: ${own.font};`
        probe.textContent = (el as HTMLSelectElement).selectedOptions[0].text
        document.body.append(probe)
        const text = probe.getBoundingClientRect().width
        probe.remove()
        const room =
          el.clientWidth -
          parseFloat(own.paddingLeft) -
          parseFloat(own.paddingRight)
        return text - room
      })(),
    }
  })
}

for (const lang of ['en', 'ru'] as const) {
  for (const width of [360, 1100]) {
    test(`[web-item-dropdown/R3-S4] A long option does not widen the page (${lang}, ${width})`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      test.skip(phone && width !== 360, 'the phone projects run at 360')
      // given a gap with the options "no" and one of 100 letters
      const lesson = await setup(page, playwright, baseURL, lang, width)
      const [short, letter] = lang === 'ru' ? ['нет', 'я'] : ['no', 'a']
      const long = letter.repeat(100)
      const item = await post(page, lesson.itemsPath, {
        type: 'dropdown',
        payload: {
          segments: [
            { type: 'text', text: 'Say ' },
            gapSegmentOf(short, long),
            { type: 'text', text: ' now.' },
          ],
        },
      })
      await lesson.open(`?item=${item.id}`)
      const select = gapSelects(page, lang).first()
      await expect(select).toBeVisible()
      const least = parseFloat(await tokenOf(select, 'width', '--answer-width'))
      const control = parseFloat(
        await tokenOf(select, 'width', '--control-height'),
      )
      const inline = parseFloat(
        await tokenOf(select, 'width', '--space-inline'),
      )

      // when the long option is picked and the select is focused
      await select.selectOption({ label: long })
      await select.focus()
      await settle(page)
      const picked = await measureSelect(select)

      // then it is wide enough, fits its line with its margins, is tall enough, cut with an
      // ellipsis, and the page does not scroll sideways
      expect(picked.width).toBeGreaterThanOrEqual(least - 0.5)
      expect(picked.margins).toBeCloseTo(2 * inline, 1)
      expect(picked.width + picked.margins).toBeLessThanOrEqual(
        picked.line + 0.5,
      )
      expect(picked.height).toBeGreaterThanOrEqual(control - 0.5)
      expect(picked.overflow).toBe('ellipsis')
      expect(picked.clipped).toBeGreaterThan(0)
      await noSideScroll(page)

      // and the width is kept when another option, or none, is picked
      for (const label of [short, copy(lang).items.dropdown.choose, long]) {
        await select.selectOption({ label })
        await settle(page)
        expect((await measureSelect(select)).width).toBeCloseTo(picked.width, 0)
      }
      await noSideScroll(page)

      // and the focused select is not hidden by the sticky footer or the tab bar
      // (blurred first: focusing the focused select would not scroll it into view)
      await select.blur()
      await page.evaluate(() => window.scrollTo(0, 0))
      await select.focus()
      await settle(page)
      expect(await notHidden(select)).toBe(true)
      for (const overlap of await coverOverlaps(page, select, lang))
        expect(overlap).toBeLessThanOrEqual(1)
    })
  }
}

test('[web-item-dropdown/R3-S4] 25 gaps and a word of 500 letters wrap, short options are shown whole', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given 25 gaps with short options after a text segment of 500 letters with no space
  const lesson = await setup(page, playwright, baseURL, 'en', 360)
  const segments: unknown[] = [{ type: 'text', text: 'a'.repeat(500) }]
  for (let index = 0; index < 25; index++) {
    segments.push(gapSegmentOf('no', 'yes'), { type: 'text', text: ' ' })
  }
  const item = await post(page, lesson.itemsPath, {
    type: 'dropdown',
    payload: { segments },
  })

  // when the preview is shown and the last select is focused
  await lesson.open(`?item=${item.id}`)
  const selects = gapSelects(page)
  await expect(selects).toHaveCount(25)
  const last = selects.last()
  await last.focus()
  await settle(page)

  // then the page has no horizontal scroll and the word wraps anywhere onto many lines
  await noSideScroll(page)
  const text = await last.evaluate((el) => {
    const p = el.parentElement!.parentElement!
    const style = getComputedStyle(p)
    return {
      wrap: style.overflowWrap,
      lines: p.getBoundingClientRect().height / parseFloat(style.lineHeight),
      right: p.getBoundingClientRect().right,
    }
  })
  expect(text.wrap).toBe('anywhere')
  expect(text.lines).toBeGreaterThan(8)
  expect(text.right).toBeLessThanOrEqual(360)

  // and every select shows its short options whole, is at least `--answer-width` wide and
  // inside its line, and wraps with the text (not all on one row)
  const least = parseFloat(await tokenOf(last, 'width', '--answer-width'))
  const tops = new Set<number>()
  for (const select of await selects.all()) {
    const measured = await measureSelect(select)
    expect(measured.clipped).toBeLessThanOrEqual(0)
    expect(measured.width).toBeGreaterThanOrEqual(least - 0.5)
    expect(measured.width + measured.margins).toBeLessThanOrEqual(
      measured.line + 0.5,
    )
    tops.add(Math.round((await select.boundingBox())!.y))
  }
  expect(tops.size).toBeGreaterThan(1)

  // and the focused select is not hidden by the footer or the tab bar
  expect(await notHidden(last)).toBe(true)
  for (const overlap of await coverOverlaps(page, last))
    expect(overlap).toBeLessThanOrEqual(1)
})

test('[web-item-dropdown/R3-S5] The select has the look of the other fields', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(phone, 'a desktop run at 1280')
  // given the preview of two gaps at 1280
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'dropdown',
    payload: {
      segments: [
        { type: 'text', text: 'The cat ' },
        gapSegmentOf('is', 'was', 'are'),
        { type: 'text', text: ' here and the ' },
        gapSegmentOf('dog', 'cat'),
        { type: 'text', text: ' there.' },
      ],
    },
  })
  await lesson.open(`?item=${item.id}`)
  const select = gapSelects(page).first()
  await expect(select).toBeVisible()
  const token = (property: string, name: string) =>
    tokenOf(select, property, name)

  // when it is measured, then the field look is there
  await expect(select).toHaveCSS(
    'min-height',
    await token('width', '--control-height'),
  )
  await expect(select).toHaveCSS(
    'border-top-width',
    await token('width', '--border-width'),
  )
  await expect(select).toHaveCSS('border-top-style', 'solid')
  await expect(select).toHaveCSS(
    'border-top-color',
    await token('color', '--color-control-border'),
  )
  await expect(select).toHaveCSS(
    'border-top-left-radius',
    await token('width', '--radius'),
  )
  await expect(select).toHaveCSS(
    'background-color',
    await token('color', '--color-surface'),
  )
  await expect(select).toHaveCSS('color', await token('color', '--color-text'))
  await expect(select).toHaveCSS(
    'font-size',
    await token('width', '--text-reading'),
  )
  expect(await select.evaluate((el) => getComputedStyle(el).appearance)).toBe(
    'none',
  )
  const geometry = await select.evaluate((el) => {
    const wrap = el.parentElement!
    const icon = el.nextElementSibling!.getBoundingClientRect()
    const style = getComputedStyle(wrap)
    return {
      inset: wrap.getBoundingClientRect().right - icon.right,
      before: parseFloat(style.marginInlineStart),
      after: parseFloat(style.marginInlineEnd),
      hidden: getComputedStyle(el.nextElementSibling!).pointerEvents,
    }
  })
  const inset =
    parseFloat(await token('width', '--border-width')) +
    parseFloat(await token('width', '--space-group'))
  expect(geometry.inset).toBeCloseTo(inset, 0)
  const inline = parseFloat(await token('width', '--space-inline'))
  expect(geometry.before).toBeCloseTo(inline, 1)
  expect(geometry.after).toBeCloseTo(inline, 1)
  expect(geometry.hidden).toBe('none')

  // and under a pointer the border is `--color-text-muted`
  await select.hover()
  await expect(select).toHaveCSS(
    'border-top-color',
    await token('color', '--color-text-muted'),
  )
  await page.mouse.move(0, 0)
  await expect(select).toHaveCSS(
    'border-top-color',
    await token('color', '--color-control-border'),
  )

  // and the keyboard focus shows the global focus ring
  await select.focus()
  await expect(select).toBeFocused()
  await expect(select).toHaveCSS('outline-style', 'solid')
  await expect(select).toHaveCSS(
    'outline-width',
    await token('width', '--border-width-strong'),
  )
  await expect(select).toHaveCSS(
    'outline-offset',
    await token('width', '--focus-offset'),
  )
  await expect(select).toHaveCSS(
    'outline-color',
    await token('color', '--color-focus-ring'),
  )
})

test('[web-item-dropdown/R3-S6] The Tab order and the native keys of the selects, with nothing of the page on Enter', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // given a saved item of two gaps, open in the editor, with the Title edited so that "Save"
  // and "Discard" are enabled
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'dropdown',
    payload: {
      segments: [
        { type: 'text', text: 'The cat ' },
        gapSegmentOf('is', 'was', 'are'),
        { type: 'text', text: ' here and the ' },
        gapSegmentOf('dog', 'cat'),
        { type: 'text', text: ' there.' },
      ],
    },
  })
  await lesson.open(`?item=${item.id}`)
  await titleField(page).fill('Cats')
  const sent = recordRequests(page)

  // when the teacher tabs from the Title field
  await titleField(page).focus()
  const tab = tabKey(browserName)
  const discard = pane(page).getByRole('button', {
    name: en.items.editor.discard,
    exact: true,
  })
  const gap1 = pane(page).getByRole('combobox', { name: 'Gap 1', exact: true })
  const gap2 = pane(page).getByRole('combobox', { name: 'Gap 2', exact: true })

  // then the order is the text area, Save, Discard, the settings, Gap 1, Gap 2
  for (const next of [
    textArea(page),
    saveButton(page),
    discard,
    ...settingsStops(pane(page), { autoChecked: true }),
    gap1,
    gap2,
  ]) {
    await page.keyboard.press(tab)
    await expect(next).toBeFocused()
  }

  // and the native keys change the select, with no key handler of the page: a recorder in the
  // bubble phase of the window sees each key arrive, and none of them has been prevented
  await gap1.focus()
  await page.keyboard.press('w')
  await expect(gap1).toHaveValue('1')
  await page.evaluate(() => {
    const seen: { key: string; prevented: boolean }[] = []
    ;(window as unknown as { seenKeys: typeof seen }).seenKeys = seen
    window.addEventListener('keydown', (e) =>
      seen.push({ key: e.key, prevented: e.defaultPrevented }),
    )
  })
  // Enter goes last: on Linux Chromium it opens the native list, which would take a later key
  // before the window sees it. Escape on the closed select reaches the window on every platform.
  const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End', 'Escape', 'Enter']
  for (const key of keys) await page.keyboard.press(key)
  // no key moved focus away from the select
  await expect(gap1).toBeFocused()
  // close the list the browser may have opened, without a recorded key, and focus the select again
  await gap1.blur()
  await gap1.focus()
  const seen = await page.evaluate(
    () =>
      (window as unknown as { seenKeys: { key: string; prevented: boolean }[] })
        .seenKeys,
  )
  expect(seen.map((entry) => entry.key)).toEqual(keys)
  expect(seen.filter((entry) => entry.prevented)).toEqual([])

  // and Enter and Escape do nothing of the page's: no dialog, no request, no submit
  await settle(page)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(writes(sent)).toEqual([])
  await expect(page).toHaveURL(new RegExp(`\\?item=${item.id}$`))
  await expect(titleField(page)).toHaveValue('Cats')
  await expect(
    pane(page).getByText(en.items.editor.note.unsaved, { exact: true }),
  ).toBeVisible()
  await expect(gap1).toBeFocused()
})

const rowRuns = [
  {
    lang: 'en' as const,
    short: 'List',
    shown:
      'The cat ___ here and the ___ there, and then they all went home together, even on holidays.',
    theory: 'Hello, my name is Anna.',
    parts: [
      'The cat ',
      ['is', 'was'],
      ' here and the ',
      ['dog', 'cat'],
      ' there, and then they all went home together, even on holidays.',
    ],
    heading: 'List choice',
  },
  {
    lang: 'ru' as const,
    short: 'Выбор',
    shown:
      'Кошка ___ дома, а собака ___ во дворе каждый день недели, даже в праздники.',
    theory: 'Привет, меня зовут Анна.',
    parts: [
      'Кошка ',
      ['спит', 'спят'],
      ' дома, а собака ',
      ['лает', 'лают'],
      ' во дворе каждый день недели, даже в праздники.',
    ],
    heading: 'Выбор из списка',
  },
]

for (const run of rowRuns) {
  test(`[web-item-dropdown/R4-S4] The row shows the icon, the short name and the wrapped text (${run.lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a part with a theory item and a dropdown item
    const lesson = await setup(page, playwright, baseURL, run.lang)
    await post(page, lesson.itemsPath, {
      type: 'theory',
      payload: { text: run.theory },
    })
    const item = await post(page, lesson.itemsPath, {
      type: 'dropdown',
      payload: {
        segments: run.parts.map((part) =>
          typeof part === 'string'
            ? { type: 'text', text: part }
            : gapSegmentOf(...part),
        ),
      },
    })

    // when the teacher opens the lesson page and chooses the dropdown row
    await lesson.open()
    const row = outline(page, run.lang).getByRole('button', {
      name: `${run.short}, ${run.shown}`,
      exact: true,
    })
    await expect(row).toBeVisible()

    // then the row has the icon, the short name which fits its column without a break, and
    // the text wrapped on several lines and never clamped
    const measured = await row.evaluate((el) => {
      const [icon, type, text] = [...el.children] as HTMLElement[]
      const line = parseFloat(getComputedStyle(text).lineHeight)
      const range = document.createRange()
      range.selectNodeContents(type)
      const probe = document.createElement('span')
      probe.style.width = 'var(--type-label-width)'
      el.append(probe)
      const column = probe.getBoundingClientRect().width
      probe.remove()
      return {
        icon: icon.querySelector('svg') !== null,
        short: type.textContent,
        lines: new Set(
          [...range.getClientRects()].map((r) => Math.round(r.top)),
        ).size,
        typeFits: type.scrollWidth <= type.getBoundingClientRect().width + 0.5,
        typeWidth: type.getBoundingClientRect().width,
        column,
        text: text.textContent,
        textLines: text.getBoundingClientRect().height / line,
        clamp: getComputedStyle(text).webkitLineClamp,
        clipped: text.scrollHeight - text.clientHeight,
        rowClipped: el.scrollWidth - el.clientWidth,
      }
    })
    expect(measured.icon).toBe(true)
    expect(measured.short).toBe(run.short)
    expect(measured.lines).toBe(1)
    expect(measured.typeFits).toBe(true)
    expect(measured.typeWidth).toBeCloseTo(measured.column, 0)
    expect(measured.text).toBe(run.shown)
    expect(measured.textLines).toBeGreaterThan(phone ? 3.5 : 1.5)
    expect(['none', '']).toContain(measured.clamp)
    expect(measured.clipped).toBeLessThanOrEqual(0)
    expect(measured.rowClipped).toBeLessThanOrEqual(0)

    // and the page has no horizontal scroll, also with the dropdown row chosen, which is
    // marked as the other rows are, and the editor heading is the full name
    await noSideScroll(page)
    await row.click()
    await expect(page).toHaveURL(new RegExp(`\\?item=${item.id}$`))
    if (!phone) {
      await expect(row).toHaveAttribute('aria-current', 'true')
      await expect(
        outline(page, run.lang).getByRole('button').first(),
      ).not.toHaveAttribute('aria-current', /.*/)
    }
    await expect(
      pane(page, run.lang).getByRole('heading', {
        level: 2,
        name: run.heading,
      }),
    ).toBeVisible()
    await noSideScroll(page)
  })
}

test('[web-item-dropdown/R4-S5] The lesson preview page shows the selects and sends nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a lesson with a dropdown item of two gaps and a theory item
  const lesson = await setup(page, playwright, baseURL)
  await post(page, lesson.itemsPath, {
    type: 'theory',
    payload: { text: 'Say hello.' },
  })
  await post(page, lesson.itemsPath, {
    type: 'dropdown',
    payload: {
      segments: [
        { type: 'text', text: 'The cat ' },
        gapSegmentOf('is', 'was', 'are'),
        { type: 'text', text: ' here and the ' },
        gapSegmentOf('dog', 'cat'),
        { type: 'text', text: ' there.' },
      ],
    },
  })

  // when the preview page is shown and the teacher picks an option in each select
  await page.goto(`${lesson.url}/preview`)
  const selects = page.getByRole('combobox', { name: /^Gap \d+$/ })
  await expect(selects).toHaveCount(2)
  await settle(page)
  const sent = recordRequests(page)
  await expect(selects.nth(0)).toHaveValue('')
  await expect(selects.nth(0).locator('option').first()).toHaveText(
    en.items.dropdown.choose,
  )
  await selects.nth(0).selectOption({ label: 'was' })
  await selects.nth(1).selectOption({ label: 'cat' })

  // then each select shows its pick, the text is in the reading column, and no heading
  // stands over the untitled item
  await expect(selects.nth(0)).toHaveValue('1')
  await expect(selects.nth(1)).toHaveValue('1')
  const item = await selects.first().evaluate((el) => {
    const line = el.parentElement!.parentElement!
    return {
      text: line.textContent,
      width: line.getBoundingClientRect().width,
      hasHeading: line.parentElement!.querySelector('h1, h2, h3, h4') !== null,
      extras: line.parentElement!.querySelectorAll(
        'button, form, [aria-live], [role="status"], [role="alert"]',
      ).length,
      html: line.parentElement!.outerHTML,
    }
  })
  expect(item.text).toContain('The cat ')
  expect(item.hasHeading).toBe(false)
  expect(item.width).toBeLessThanOrEqual(phone ? 360 : 1280)

  // and no request was sent for the picks, nothing is announced, there is no form or button
  // of the item, and the DOM holds no `correct`
  await settle(page)
  expect(sent.map((request) => request.url())).toEqual([])
  expect(item.extras).toBe(0)
  await expect(page.locator('form')).toHaveCount(0)
  expect(item.html).not.toContain('correct')
  expect(await page.locator('[aria-live]:not(:empty)').count()).toBe(0)
  await noSideScroll(page)
})

// ---- the selects in the line (web-item-dropdown R3-S7 and S8) ----

const textPart = (value: string) => ({ type: 'text', text: value })

// A dropdown item per payload on the lesson preview page, which shows the same `View` as the
// preview box in a wider column; `show` reloads it at a width.
async function dropdownPreview(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  lang: Lang,
  payloads: unknown[][],
) {
  const lesson = await setup(page, playwright, baseURL, lang)
  for (const segments of payloads) {
    await post(page, lesson.itemsPath, {
      type: 'dropdown',
      payload: { segments },
    })
  }
  const lines = page.locator('p', { has: page.locator('select') })
  return async (width: number) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto(`${lesson.url}/preview`)
    await expect(lines).toHaveCount(payloads.length)
    await settle(page)
    return lines
  }
}

for (const run of [
  {
    lang: 'en' as const,
    words: ['The cat ', ' here.'],
    options: ['is', 'was'],
  },
  { lang: 'ru' as const, words: ['Кот ', ' тут.'], options: ['был', 'есть'] },
]) {
  test(`[web-item-dropdown/R3-S7] A select's text stands on the baseline, and consecutive lines keep the selects apart (${run.lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given one gap between words, and 25 gaps between short words
    const many: unknown[] = []
    for (let at = 1; at <= 25; at++) {
      many.push(textPart(` w${at} `), gapSegmentOf(...run.options))
    }
    const show = await dropdownPreview(page, playwright, baseURL, run.lang, [
      [
        textPart(run.words[0]),
        gapSegmentOf(...run.options),
        textPart(run.words[1]),
      ],
      many,
    ])
    for (const width of [1280, 360]) {
      const lines = await show(width)
      const select = lines.first().locator('select')
      // then the baselines agree, with the empty option and with a pick
      expect(await baselineOffset(select)).toBeLessThanOrEqual(1)
      await select.selectOption({ index: 1 })
      expect(await baselineOffset(select)).toBeLessThanOrEqual(1)
      // and the lines of selects stand apart
      await expectLinesApart(lines.nth(1).locator('select'))
    }
  })
}

test('[web-item-dropdown/R3-S8] A select at a line start has no start margin', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given selects at the text start, between words, after a line break and after a select, and
  // one with a long option, and a second text that starts with that one
  const long = () => gapSegmentOf('a', 'W'.repeat(100))
  const short = () => gapSegmentOf('is', 'was')
  const show = await dropdownPreview(page, playwright, baseURL, 'en', [
    [
      short(),
      textPart(' then '),
      short(),
      textPart('. Next\n'),
      short(),
      short(),
      textPart(' and '),
      long(),
    ],
    [long()],
  ])
  for (const width of [360, 1100]) {
    const lines = await show(width)
    const selects = lines.first().locator('select')
    const alone = lines.nth(1).locator('select')
    const inline = await tokenPx(selects.first(), '--space-inline')

    // when the long option is picked
    await selects.nth(4).selectOption({ index: 2 })
    await alone.selectOption({ index: 2 })
    await settle(page)
    const read = (select: Locator) =>
      select.evaluate((el) => {
        const wrap = el.parentElement!
        const line = wrap.parentElement!.getBoundingClientRect()
        const box = wrap.getBoundingClientRect()
        const style = getComputedStyle(wrap)
        return {
          left: box.left - line.left,
          top: box.top,
          width: box.width,
          line: line.width,
          start: parseFloat(style.marginLeft),
          end: parseFloat(style.marginRight),
        }
      })
    const [a, b, c, d, e] = await Promise.all(
      [0, 1, 2, 3, 4].map((at) => read(selects.nth(at))),
    )

    // then A and C stand on the column edge with an end margin only, B and D keep both
    for (const atStart of [a, c]) {
      expect(Math.abs(atStart.left)).toBeLessThanOrEqual(0.5)
      expect(atStart.start).toBe(0)
      expect(atStart.end).toBeCloseTo(inline, 1)
    }
    for (const inside of [b, d]) {
      expect(inside.start).toBeCloseTo(inline, 1)
      expect(inside.end).toBeCloseTo(inline, 1)
    }
    // and E, wrapped by itself, keeps its margin and fits its line
    expect(e.top).toBeGreaterThan(d.top + 1)
    expect(Math.abs(e.left - inline)).toBeLessThanOrEqual(1)
    expect(e.width).toBeLessThanOrEqual(e.line - 2 * inline + 0.5)
    // and at a line start it may take the start margin's room
    const first = await read(alone)
    expect(first.start).toBe(0)
    expect(Math.abs(first.width - (first.line - inline))).toBeLessThanOrEqual(1)
    await noSideScroll(page)
  }
})
