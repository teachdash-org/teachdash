import {
  expect,
  test,
  type Locator,
  type Page,
  type PlaywrightWorkerArgs,
  type Request,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  chooseLanguage,
  createTeacherAndLoginInUi,
  fillChecked,
  loginInUi,
  tabKey,
} from './accounts'
import { settingsStops } from './itemSettingsStops'
import { expectTitleFocused, post } from './itemSetup'
import { settle } from './layout'
import {
  expectNoSideScroll,
  lessonUrl,
  seedStudent,
  type SeedItem,
  type Seeded,
} from './studentSetup'

// The Link item type (web-item-link R1 and R3) against the real backend: the draft flow and
// an edit, the student's lesson page, the teacher's preview, the outline rows, 360 CSS px and
// the keyboard. A test sets its own width. No request leaves the machine: the addresses the
// tests open are answered by the browser context.

type Lang = 'en' | 'ru'
const copy = (lang: Lang) => (lang === 'ru' ? ru : en)

const fill = (template: string, values: Record<string, string | number>) =>
  Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{{${key}}}`, String(value)),
    template,
  )

const opens = (title: string, lang: Lang = 'en') =>
  `${title} ${copy(lang).content.opensInNewTab}`

const stubExample = (page: Page) =>
  page.context().route('https://example.com/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Example</title>',
    }),
  )

// A teacher, a course, a lesson "Greetings" and one part "Vocabulary" through the API.
async function setup(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  courseLang: Lang = 'en',
) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const course = await post(page, 'teacher/courses', {
    title: 'English B1',
    instructionLanguage: courseLang,
    targetLanguage: null,
  })
  const lessons = `teacher/courses/${course.id}/lessons`
  const lesson = await post(page, lessons, { title: 'Greetings' })
  const part = await post(page, `${lessons}/${lesson.id}/parts`, {
    title: 'Vocabulary',
  })
  const itemsPath = `${lessons}/${lesson.id}/parts/${part.id}/items`
  const url = `/teacher/courses/${course.id}/lessons/${lesson.id}`
  await page.setViewportSize({ width: 1280, height: 800 })
  return {
    itemsPath,
    open: async (query = '') => {
      await page.goto(`${url}${query}`)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'Greetings',
      )
    },
  }
}

const pane = (page: Page, lang: Lang = 'en') =>
  page.getByRole('region', { name: copy(lang).items.editor.label })
const footerNote = (page: Page, text: string, lang: Lang = 'en') =>
  pane(page, lang).locator('footer').getByText(text, { exact: true })
const field = (
  page: Page,
  which: 'url' | 'title' | 'note',
  lang: Lang = 'en',
) =>
  pane(page, lang).getByRole('textbox', {
    name: copy(lang).items.link[`${which}Label`],
    exact: true,
  })
const saveButton = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: copy(lang).items.editor.save,
    exact: true,
  })
// The "How students see it" box with its heading.
const previewBox = (page: Page, lang: Lang = 'en') =>
  pane(page, lang)
    .getByRole('heading', { name: copy(lang).items.editor.preview.heading })
    .locator('xpath=ancestor::div[2]')
const rows = (page: Page, lang: Lang = 'en') =>
  page.getByRole('list', {
    name: fill(copy(lang).items.listLabel, { title: 'Vocabulary' }),
  })

async function pickLink(page: Page) {
  await page.getByRole('button', { name: en.items.add }).first().click()
  await page
    .getByRole('list', { name: en.items.picker.label })
    .getByRole('button', { name: /^Link/ })
    .click()
  await expect(page).toHaveURL(/\?item=new$/)
  await expectTitleFocused(page)
}

// Every write request of the API sent from now on.
function recordWrites(page: Page) {
  const sent: Request[] = []
  page.on('request', (request) => {
    if (request.url().includes('/api/') && request.method() !== 'GET')
      sent.push(request)
  })
  return sent
}

const savedResponse = (page: Page, method: 'POST' | 'PATCH') =>
  page.waitForResponse(
    (response) =>
      response.request().method() === method &&
      /\/items(\/[^/]+)?$/.test(new URL(response.url()).pathname),
  )

// --- R1: the round trip ---------------------------------------------------------------------

const creations = [
  {
    courseLang: 'en' as const,
    payload: {
      url: 'https://example.com/a?b=1',
      title: 'Dictionary',
      note: 'Use it daily.\nEvery day.',
    },
    row: 'Dictionary (example.com)',
  },
  {
    courseLang: 'ru' as const,
    payload: { url: 'https://пример.рф/статьи/ёлка', title: 'Словарь «ё»' },
    row: 'Словарь «ё» (пример.рф)',
  },
]

for (const run of creations) {
  test(`[web-item-link/R1-S3] The first Save creates the item with the fields as typed (${run.courseLang} course)`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a draft of a link in a part with no item
    const lesson = await setup(page, playwright, baseURL, run.courseLang)
    await lesson.open()
    await pickLink(page)
    const sent = recordWrites(page)

    // when the fields are filled, the item title left empty, and "Save" is pressed
    await fillChecked(field(page, 'url'), run.payload.url)
    await fillChecked(field(page, 'title'), run.payload.title)
    if (run.payload.note !== undefined)
      await fillChecked(field(page, 'note'), run.payload.note)
    const answer = savedResponse(page, 'POST')
    await saveButton(page).click()
    const response = await answer

    // then one POST carries exactly these strings, is answered 201 and the item is saved
    expect(response.status()).toBe(201)
    const { id } = (await response.json()) as { id: string }
    await expect(page).toHaveURL(new RegExp(`\\?item=${id}$`))
    await expect(footerNote(page, en.items.editor.note.saved)).toBeVisible()
    expect(sent.map((request) => request.method())).toEqual(['POST'])
    // (an empty item title is left out of a create, web-content-items R16)
    expect(sent[0].postDataJSON()).toStrictEqual({
      type: 'link',
      payload: run.payload,
    })
    await expect(
      rows(page).getByRole('button', {
        name: `${en.items.types.link.short}, ${run.row}`,
        exact: true,
      }),
    ).toBeVisible()
  })
}

test('[web-item-link/R1-S4] A stored item loads unchanged and an edit is sent with the version', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a stored link item of version 1
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'link',
    payload: {
      url: 'https://example.com/a',
      title: 'Old',
      note: 'Old note',
    },
  })
  const sent = recordWrites(page)

  // when the teacher opens it
  await lesson.open(`?item=${item.id}`)

  // then the fields hold the stored values and nothing is changed by the mount
  await expect(field(page, 'url')).toHaveValue('https://example.com/a')
  await expect(field(page, 'title')).toHaveValue('Old')
  await expect(field(page, 'note')).toHaveValue('Old note')
  await expect(footerNote(page, en.items.editor.note.saved)).toBeVisible()
  await settle(page)
  await expect(footerNote(page, en.items.editor.note.unsaved)).toHaveCount(0)
  expect(sent).toHaveLength(0)

  // when the link title is changed and "Save" is pressed
  await fillChecked(field(page, 'title'), 'New')
  await expect(footerNote(page, en.items.editor.note.unsaved)).toBeVisible()
  const answer = savedResponse(page, 'PATCH')
  await saveButton(page).click()
  expect((await answer).status()).toBe(200)

  // then one PATCH carries the version and the whole payload
  await expect(footerNote(page, en.items.editor.note.saved)).toBeVisible()
  expect(sent.map((request) => request.method())).toEqual(['PATCH'])
  expect(sent[0].postDataJSON()).toStrictEqual({
    version: 1,
    title: null,
    payload: {
      url: 'https://example.com/a',
      title: 'New',
      note: 'Old note',
    },
  })
  await expect(
    rows(page).getByRole('button', {
      name: `${en.items.types.link.short}, New (example.com)`,
      exact: true,
    }),
  ).toBeVisible()
})

// --- R3: the student, the preview, the rows --------------------------------------------------

const seedLinks = (
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
  items: SeedItem[],
) =>
  seedStudent(page, playwright, baseURL, [
    { title: 'Greetings', open: true, parts: [{ title: 'Warm-up', items }] },
  ])

async function openStudentLesson(page: Page, seeded: Seeded) {
  await page.goto(lessonUrl(seeded))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Greetings')
  await settle(page)
}

// The block of the item (title and View) that holds a link.
const itemOf = (link: Locator) => link.locator('xpath=ancestor::div[2]')

test('[web-item-link/R3-S5] The student page shows link items with no answer form', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a titled link item with a note and an untitled one without, seen by a student
  const seeded = await seedLinks(page, playwright, baseURL, [
    {
      type: 'link',
      title: 'Homework reading',
      payload: {
        url: 'https://example.com/a',
        title: 'Dictionary',
        note: 'Use it daily.\nEvery day.',
      },
    },
    {
      type: 'link',
      payload: { url: 'https://example.com/b', title: 'Grammar' },
    },
  ])
  await stubExample(page)

  // when the student opens the lesson
  await openStudentLesson(page, seeded)

  // then the first item has its h3, link with hint, host and note
  const main = page.getByRole('main')
  const first = main.getByRole('link', { name: opens('Dictionary') })
  await expect(first).toHaveAttribute('href', 'https://example.com/a')
  await expect(first.getByText(en.content.opensInNewTab)).toBeVisible()
  const one = itemOf(first)
  await expect(one.getByRole('heading', { level: 3 })).toHaveText(
    'Homework reading',
  )
  await expect(one.getByText('example.com', { exact: true })).toBeVisible()
  await expect(one.locator('p')).toHaveCount(2)
  await expect(one.locator('p').last()).toHaveText(
    'Use it daily.\nEvery day.',
    { useInnerText: true },
  )

  // and the second has no heading and no note
  const second = main.getByRole('link', { name: opens('Grammar') })
  const two = itemOf(second)
  await expect(two.getByRole('heading')).toHaveCount(0)
  await expect(two.getByText('example.com', { exact: true })).toBeVisible()
  await expect(two.locator('p')).toHaveCount(1)

  // and neither has "Check", a field, a result or a live region
  for (const item of [one, two]) {
    await expect(
      item.locator(
        'button, input, textarea, select, form, output, [aria-live], [role="status"], [role="alert"]',
      ),
    ).toHaveCount(0)
  }
  await expect(
    main.getByRole('button', {
      name: new RegExp(
        `${en.studentLesson.check}|${en.studentLesson.send}`,
        'i',
      ),
    }),
  ).toHaveCount(0)
  await expect(main.getByRole('textbox')).toHaveCount(0)

  // and activating a link opens a new tab while the lesson stays
  const popup = page.waitForEvent('popup')
  await first.click()
  const tab = await popup
  await expect(tab).toHaveURL('https://example.com/a')
  expect(await tab.evaluate(() => window.opener)).toBeNull()
  await expect(page).toHaveURL(new RegExp(`${lessonUrl(seeded)}$`))
  await expect(first).toBeVisible()
})

// The View of R3-S1 inside `box`.
async function expectDictionaryView(box: Locator) {
  const link = box.getByRole('link', { name: opens('Dictionary') })
  await expect(link).toHaveAttribute('href', 'https://example.com/a')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  await expect(link.getByText(en.content.opensInNewTab)).toBeVisible()
  const host = box.getByText('example.com', { exact: true })
  await expect(host).toHaveAttribute('dir', 'ltr')
  await expect(host).toHaveAttribute('translate', 'no')
  const note = box.getByText('Use it daily.')
  await expect(note).toHaveText('Use it daily.\nEvery day.', {
    useInnerText: true,
  })
  await expect(note).toHaveAttribute('lang', 'en')
}

test('[web-item-link/R3-S6] The preview box and the lesson preview page show the same View', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a stored link item open in the editor
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, {
    type: 'link',
    payload: {
      url: 'https://example.com/a',
      title: 'Dictionary',
      note: 'Use it daily.\nEvery day.',
    },
  })
  await lesson.open(`?item=${item.id}`)
  const box = previewBox(page)
  await expectDictionaryView(box)
  const sent = recordWrites(page)

  // when the address is replaced with an unusable one
  await fillChecked(field(page, 'url'), 'javascript:alert(1)')

  // then the preview shows the title as plain text, with no link
  await expect(box.getByRole('link')).toHaveCount(0)
  await expect(box.getByText('Dictionary', { exact: true })).toBeVisible()

  // when it is restored, the link is back and the preview has sent nothing
  await fillChecked(field(page, 'url'), 'https://example.com/a')
  await expectDictionaryView(box)
  expect(sent).toHaveLength(0)

  // and the lesson preview page shows the same View
  await page
    .getByRole('link', { name: 'Preview: Greetings', exact: true })
    .click()
  await expect(page).toHaveURL(/\/preview$/)
  await expectDictionaryView(page.getByRole('main'))
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-link/R3-S7] The outline rows show the link title and host (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given two stored link items
    const lesson = await setup(page, playwright, baseURL)
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    for (const payload of [
      { url: 'https://example.com/a', title: 'Dictionary' },
      { url: 'https://пример.рф', title: 'Словарь' },
    ]) {
      await post(page, lesson.itemsPath, { type: 'link', payload })
    }

    // when the rows are shown
    await lesson.open()

    // then each row has the icon, the short name and "title (host)", and is named so
    const short = copy(lang).items.types.link.short
    const texts = ['Dictionary (example.com)', 'Словарь (пример.рф)']
    const buttons = rows(page, lang).getByRole('button')
    await expect(buttons).toHaveCount(2)
    for (const [index, text] of texts.entries()) {
      const row = buttons.nth(index)
      await expect(row).toHaveAccessibleName(`${short}, ${text}`)
      await expect(row.getByText(short, { exact: true })).toBeVisible()
      await expect(row.getByText(text, { exact: true })).toBeVisible()
    }

    // and the row's icon is the one the picker shows for "Link"
    const icon = await buttons.first().locator('svg').innerHTML()
    await page
      .getByRole('button', { name: copy(lang).items.add })
      .first()
      .click()
    const entry = page
      .getByRole('list', { name: copy(lang).items.picker.label })
      .getByRole('button', { name: new RegExp(`^${short}`) })
    expect(await entry.locator('svg').innerHTML()).toBe(icon)
  })
}

// Each element is inside the window's width and hides none of its text.
async function expectFits(locator: Locator, what: string) {
  await expect(locator).toBeVisible()
  const read = await locator.evaluate((el) => {
    const box = el.getBoundingClientRect()
    const range = document.createRange()
    range.selectNodeContents(el)
    return {
      left: box.left,
      right: box.right,
      // the right edge of the furthest line of the text itself
      textRight: Math.max(
        ...[...range.getClientRects()].map((rect) => rect.right),
      ),
      clippedX: el.clientWidth > 0 && el.scrollWidth > el.clientWidth,
      clippedY: el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 1,
      lines: new Set(
        [...range.getClientRects()].map((rect) => Math.round(rect.top)),
      ).size,
    }
  })
  expect(read.left, `${what}: left`).toBeGreaterThanOrEqual(0)
  expect(read.right, `${what}: right`).toBeLessThanOrEqual(360)
  expect(read.textRight, `${what}: text`).toBeLessThanOrEqual(360)
  expect(read.clippedX, `${what}: clipped across`).toBe(false)
  expect(read.clippedY, `${what}: clipped down`).toBe(false)
  return read
}

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-link/R3-S8] The editor and the student page fit 360 CSS px (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a host and a link title of 100 letters with no space, and a long note
    const letter = lang === 'ru' ? 'ж' : 'w'
    const host = letter.repeat(100)
    const title = letter.toUpperCase().repeat(100)
    const note = `${letter.repeat(100)} ${'word '.repeat(150)}end`
    const seeded = await seedLinks(page, playwright, baseURL, [
      {
        type: 'link',
        payload: { url: `https://${host}/page`, title, note },
      },
    ])
    await page.setViewportSize({ width: 360, height: 800 })
    const t = copy(lang)
    // The View in `scope`: the link and host wrap, the note too.
    const expectViewFits = async (scope: Locator, where: string) => {
      const link = scope.getByRole('link', { name: opens(title, lang) })
      expect((await expectFits(link, `${where} link`)).lines).toBeGreaterThan(1)
      const hostText = scope.getByText(host, { exact: true })
      expect(
        (await expectFits(hostText, `${where} host`)).lines,
      ).toBeGreaterThan(1)
      await expectFits(
        scope.getByText(`${letter.repeat(100)} word`),
        `${where} note`,
      )
    }

    // when the teacher opens the editor with its preview box
    await page.context().clearCookies()
    await loginInUi(page, seeded.teacher, /\/teacher$/)
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await page.goto(
      `/teacher/courses/${seeded.courseId}/lessons/${seeded.lessons[0].id}?item=${seeded.lessons[0].itemIds[0]}`,
    )
    await expect(field(page, 'title', lang)).toHaveValue(title)
    await settle(page)
    await expectViewFits(previewBox(page, lang), 'preview')
    await expectNoSideScroll(page, `editor ${lang}`)

    // and the three messages of a failed Save are shown
    await fillChecked(field(page, 'url', lang), 'https://a b')
    await fillChecked(field(page, 'title', lang), 'T'.repeat(201))
    await fillChecked(field(page, 'note', lang), 'n'.repeat(1001))
    await saveButton(page, lang).click()

    // then they wrap inside the width, with nothing clipped and no horizontal scroll
    const max = (value: number) => new Intl.NumberFormat(lang).format(value)
    const messages = [
      t.items.link.errors.url.space,
      fill(t.items.link.errors.title.TOO_LONG, {
        'max, number': max(200),
      }),
      fill(t.items.link.errors.note.TOO_LONG, {
        'max, number': max(1000),
      }),
    ]
    for (const [index, text] of messages.entries()) {
      const message = pane(page, lang).getByText(text, { exact: true })
      const read = await expectFits(message, `message ${index + 1}`)
      expect(read.lines, `message ${index + 1}`).toBeGreaterThan(1)
    }
    await expectNoSideScroll(page, `editor errors ${lang}`)

    // when the student opens the lesson, then it fits as well
    // (the login page is read in English, so the stored UI language goes first)
    await page.evaluate(() => window.localStorage.clear())
    await page.context().clearCookies()
    await loginInUi(page, seeded.student, /\/student$/)
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await openStudentLesson(page, seeded)
    await expectViewFits(page.getByRole('main'), 'student page')
    await expectNoSideScroll(page, `student page ${lang}`)
  })
}

test('[web-item-link/R3-S9] The item is filled, saved and opened by keyboard alone', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  test.skip(browserName === 'webkit', 'Tab does not reach links in WebKit')
  const tab = tabKey(browserName)
  // given a link draft at 1280 CSS px, focus on "Title (optional)"
  const lesson = await setup(page, playwright, baseURL)
  await stubExample(page)
  await lesson.open()
  await pickLink(page)
  const discard = pane(page).getByRole('button', {
    name: en.items.editor.discard,
    exact: true,
  })

  // when the teacher tabs through the fields and types
  await page.keyboard.press(tab)
  await expect(field(page, 'url')).toBeFocused()
  await page.keyboard.type('https://example.com/a')
  await page.keyboard.press(tab)
  await expect(field(page, 'title')).toBeFocused()
  await page.keyboard.type('Dictionary')
  await page.keyboard.press(tab)
  await expect(field(page, 'note')).toBeFocused()
  await page.keyboard.type('Use it daily.')
  await page.keyboard.press(tab)
  await expect(saveButton(page)).toBeFocused()
  await page.keyboard.press(tab)
  await expect(discard).toBeFocused()

  // and moves back to "Link title" and presses Enter
  for (let step = 0; step < 3; step++) await page.keyboard.press(`Shift+${tab}`)
  await expect(field(page, 'title')).toBeFocused()
  const answer = savedResponse(page, 'POST')
  await page.keyboard.press('Enter')

  // then the item is saved
  expect((await answer).status()).toBe(201)
  await expect(page).toHaveURL(/\?item=(?!new)/)
  await expect(footerNote(page, en.items.editor.note.saved)).toBeVisible()

  // when the teacher tabs on, then the preview's link is reached after the footer and the
  // hint field and its button (web-content-items R25)
  const [hintField, hintSave] = settingsStops(pane(page), {
    autoChecked: false,
  })
  const focused = (stop: Locator) =>
    stop.evaluate((el) => el === document.activeElement)
  const link = previewBox(page).getByRole('link', {
    name: opens('Dictionary'),
  })
  await expect(link).toBeVisible()
  const visited: string[] = []
  for (let step = 0; step < 20; step++) {
    await page.keyboard.press(tab)
    if (await focused(link)) break
    const inFooter = await page.evaluate(
      () => document.activeElement?.closest('footer') !== null,
    )
    if (inFooter) visited.push('footer')
    else if (await focused(hintField)) visited.push('hint')
    else if (await focused(hintSave)) visited.push('save hint')
    else visited.push('other')
  }
  await expect(link).toBeFocused()
  expect(visited.slice(-3), 'the stops before the link').toEqual([
    'footer',
    'hint',
    'save hint',
  ])

  // with a visible focus ring
  await expect(link).toHaveCSS('outline-style', 'solid')
  await expect(link).toHaveCSS('outline-width', '2px')

  // and Enter on it opens a new tab
  const popup = page.waitForEvent('popup')
  await page.keyboard.press('Enter')
  await expect(await popup).toHaveURL('https://example.com/a')
})
