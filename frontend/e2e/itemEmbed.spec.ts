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
import { LEARNING_APPS, STUB_BUTTON, stubEmbeds, WORDWALL } from './embedStub'
import { expectTitleFocused, post } from './itemSetup'
import { settle } from './layout'
import {
  expectNoSideScroll,
  lessonUrl,
  notHidden,
  seedStudent,
} from './studentSetup'

// The Embed item type (web-item-embed R1, R3, R4) against the real backend. The game is
// always the local stub (embedStub.ts), set before the first navigation; the "Open in a new
// tab" link is never followed.

let phone = false
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  phone = testInfo.project.name !== 'desktop-chromium'
})

type Lang = 'en' | 'ru'
type Copy = typeof en
const copy = (lang: Lang): Copy => (lang === 'ru' ? ru : en)

const ID = '0123456789abcdef0123456789abcdef'
const OTHER_ID = 'fedcba9876543210fedcba9876543210'
const APP = 'pn9r7abc5'
const WORDWALL_URL = `${WORDWALL}${ID}?themeId=1`
const WORDWALL_SRC = `${WORDWALL}${ID}`
const APP_URL = `https://learningapps.org/watch?app=${APP}`
const APP_SRC = `${LEARNING_APPS}${APP}`
const LONG_TITLE = `Past simple: ${'regular and irregular verbs, '.repeat(3)}${'x'.repeat(90)}`

// A teacher, a course, a lesson "Greetings" and one part "Vocabulary" through the API.
async function setup(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  lang: Lang = 'en',
) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  if (lang === 'ru') await chooseLanguage(page, 'ru')
  const course = await post(page, 'teacher/courses', {
    title: 'English B1',
    instructionLanguage: lang,
    targetLanguage: null,
  })
  const lessons = `teacher/courses/${course.id}/lessons`
  const lesson = await post(page, lessons, { title: 'Greetings' })
  const part = await post(page, `${lessons}/${lesson.id}/parts`, {
    title: 'Vocabulary',
  })
  const url = `/teacher/courses/${course.id}/lessons/${lesson.id}`
  return {
    url,
    itemsPath: `${lessons}/${lesson.id}/parts/${part.id}/items`,
  }
}

const embed = (url: string, title: string) => ({
  type: 'embed',
  payload: { url, title },
})

const pane = (page: Page, lang: Lang = 'en') =>
  page.getByRole('region', { name: copy(lang).items.editor.label })
const address = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('textbox', {
    name: copy(lang).items.embed.urlLabel,
    exact: true,
  })
const activityTitle = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('textbox', {
    name: copy(lang).items.embed.titleLabel,
    exact: true,
  })
const saveButton = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: copy(lang).items.editor.save,
    exact: true,
  })
const savedNote = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByText(copy(lang).items.editor.note.saved, {
    exact: true,
  })
// The content of the "How students see it" box.
const previewBox = (page: Page, lang: Lang = 'en') =>
  pane(page, lang)
    .getByRole('heading', { name: copy(lang).items.editor.preview.heading })
    .locator('xpath=../following-sibling::div[1]')
const openLink = (scope: Locator, lang: Lang = 'en') =>
  scope.getByRole('link', { name: copy(lang).items.embed.openNewTab })
// The hint of a recognised address, with the note on theme and language.
const recognised = (provider: string, lang: Lang) =>
  `${copy(lang).items.embed.recognised.replace('{{provider}}', provider)}. ${copy(lang).items.embed.note}`

// The iframe shows the stub, so its request was routed and nothing left the machine.
async function expectStubbed(frame: Locator) {
  await frame.scrollIntoViewIfNeeded()
  await expect(
    frame.contentFrame().getByRole('button', { name: STUB_BUTTON }),
  ).toBeVisible()
}

const rect = (locator: Locator) =>
  locator.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y, width: r.width, height: r.height }
  })

const near = (a: number, b: number, what: string) =>
  expect(Math.abs(a - b), `${what}: ${a} against ${b}`).toBeLessThanOrEqual(1)

function recordApi(page: Page) {
  const sent: Request[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) sent.push(request)
  })
  return sent
}

// ---- The keyboard in the editor (R1-S8) ----

test('[web-item-embed/R1-S8] The keyboard goes through the fields, the footer and then into the preview, and Enter saves', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  test.skip(phone, 'a desktop run: at 80rem and wider')
  const stub = await stubEmbeds(page)
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(
    page,
    lesson.itemsPath,
    embed(WORDWALL_URL, 'Past simple'),
  )
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(`${lesson.url}?item=${item.id}`)
  const frame = previewBox(page).locator('iframe')
  await expectStubbed(frame)
  await activityTitle(page).fill('Past simple, part 2')
  await expect(frame).toHaveAttribute('title', 'Past simple, part 2')

  await pane(page)
    .getByRole('textbox', { name: en.items.editor.titleLabel, exact: true })
    .focus()
  const key = tabKey(browserName)
  const discard = pane(page).getByRole('button', {
    name: en.items.editor.discard,
    exact: true,
  })
  for (const next of [
    address(page),
    activityTitle(page),
    saveButton(page),
    discard,
    ...settingsStops(pane(page), { autoChecked: false }),
  ]) {
    await page.keyboard.press(key)
    await expect(next).toBeFocused()
  }
  // then into the box: the frame, and after what is inside it the link
  await page.keyboard.press(key)
  await expect(frame).toBeFocused()
  await page.keyboard.press(key)
  await expect(openLink(previewBox(page))).toBeFocused()

  const sent = recordApi(page)
  const patched = () =>
    sent.filter((request) => request.method() === 'PATCH').length
  await address(page).press('Enter')
  await expect(savedNote(page)).toBeVisible()
  expect(patched()).toBe(1)
  await activityTitle(page).fill('Past simple, part 3')
  await activityTitle(page).press('Enter')
  await expect(savedNote(page)).toBeVisible()
  await expect.poll(patched).toBe(2)
  expect(stub.requests).toContain(WORDWALL_SRC)
})

// ---- The first Save (R1-S9) ----

for (const run of [
  {
    lang: 'en',
    url: WORDWALL_URL,
    title: 'Past simple',
    provider: 'Wordwall',
    src: WORDWALL_SRC,
  },
  {
    lang: 'ru',
    url: APP_URL,
    title: 'Падежи',
    provider: 'LearningApps',
    src: APP_SRC,
  },
] as const) {
  test(`[web-item-embed/R1-S9] A new embed item is created by the first Save, against the real backend (${run.lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const { lang } = run
    const words = copy(lang).items
    const stub = await stubEmbeds(page)
    const lesson = await setup(page, playwright, baseURL, lang)
    await page.setViewportSize({ width: phone ? 360 : 1280, height: 800 })
    await page.goto(lesson.url)
    await page.getByRole('button', { name: words.add }).first().click()
    const sent = recordApi(page)
    await page
      .getByRole('list', { name: words.picker.label })
      .getByRole('button', { name: new RegExp(`^${words.types.embed.full}`) })
      .click()
    await expect(page).toHaveURL(/\?item=new$/)
    await expectTitleFocused(page, lang)
    await settle(page)
    expect(sent.map((request) => request.url())).toEqual([])

    await address(page, lang).fill(run.url)
    await activityTitle(page, lang).fill(run.title)
    await expect(address(page, lang)).toHaveAccessibleDescription(
      recognised(run.provider, lang).replace(/\u00a0/g, ' '),
    )
    await saveButton(page, lang).click()

    await expect(savedNote(page, lang)).toBeVisible()
    await expect(page).toHaveURL(/\?item=(?!new)[^&]+$/)
    const posts = sent.filter((request) => request.method() === 'POST')
    expect(posts).toHaveLength(1)
    expect(posts[0].postDataJSON()).toEqual({
      type: 'embed',
      payload: { url: run.url, title: run.title },
    })
    if (phone) {
      await page
        .getByRole('button', {
          name: words.editor.back.replace('{{lesson}}', 'Greetings'),
        })
        .click()
    }
    await expect(
      page.getByRole('button', {
        name: `${words.types.embed.short}, ${run.title} (${run.provider})`,
        exact: true,
      }),
    ).toBeVisible()
    // the preview of the created item asked the stub, not the provider
    await expect.poll(() => stub.requests).toContain(run.src)
  })
}

// ---- The editor on a phone (R1-S10) ----

// Every text of the editor and both inputs stay in the column of the form, and a focused
// field is not behind the sticky footer or the tab bar.
async function expectEditorFits(page: Page, lang: Lang, texts: Locator[]) {
  await expectNoSideScroll(page, lang)
  const form = pane(page, lang).locator('form:has(footer)')
  const column = await rect(address(page, lang).locator('xpath=..'))
  const formBox = await rect(form)
  expect(column.x + column.width).toBeLessThanOrEqual(
    formBox.x + formBox.width + 1,
  )
  for (const text of texts) {
    await expect(text).toBeVisible()
    const box = await rect(text)
    expect(box.x, `${lang} ${await text.innerText()}`).toBeGreaterThanOrEqual(
      column.x - 1,
    )
    expect(box.x + box.width).toBeLessThanOrEqual(column.x + column.width + 1)
    expect(
      await text.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(0)
  }
  for (const input of [address(page, lang), activityTitle(page, lang)]) {
    near((await rect(input)).width, column.width, `${lang} input width`)
    await input.focus()
    await expect(input).toBeFocused()
    await expect.poll(() => notHidden(input)).toBe(true)
    // the middle of the field is clear of whatever is stuck to the bottom
    await expect
      .poll(() =>
        input.evaluate((el) => {
          const r = el.getBoundingClientRect()
          return el.contains(
            document.elementFromPoint(
              r.x + r.width / 2,
              r.y + r.height / 2,
            ) as Node,
          )
        }),
      )
      .toBe(true)
  }
}

test('[web-item-embed/R1-S10] The editor fits a phone in English and Russian, also with the address message', async ({
  page,
  playwright,
  baseURL,
}) => {
  const stub = await stubEmbeds(page)
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(
    page,
    lesson.itemsPath,
    embed(WORDWALL_URL, 'Past simple'),
  )
  await page.setViewportSize({ width: 360, height: 640 })
  for (const lang of ['en', 'ru'] as const) {
    if (lang === 'ru') {
      await page.setViewportSize({ width: 1280, height: 800 })
      await page.goto(lesson.url)
      await chooseLanguage(page, 'ru')
      await page.setViewportSize({ width: 360, height: 640 })
    }
    await page.goto(`${lesson.url}?item=${item.id}`)
    const words = copy(lang).items.embed
    await expectStubbed(previewBox(page, lang).locator('iframe'))
    const label = (text: string) =>
      pane(page, lang).locator('label').getByText(text, { exact: true })
    await expectEditorFits(page, lang, [
      label(words.urlLabel),
      label(words.titleLabel),
      pane(page, lang).getByText(recognised('Wordwall', lang), { exact: true }),
    ])

    await address(page, lang).fill('https://miro.com/1')
    await saveButton(page, lang).click()
    await expect(address(page, lang)).toHaveAttribute('aria-invalid', 'true')
    await expectEditorFits(page, lang, [
      label(words.urlLabel),
      pane(page, lang).getByText(`${words.urlHint} ${words.note}`, {
        exact: true,
      }),
      pane(page, lang).getByText(words.errors.url.INVALID_FORMAT, {
        exact: true,
      }),
    ])
  }
  expect(stub.requests).toContain(WORDWALL_SRC)
})

// ---- The placeholder and reloading (R3-S4) ----

test('[web-item-embed/R3-S4] The placeholder stands until the frame loads, only a new address reloads it, and one Back leaves the item', async ({
  page,
  playwright,
  baseURL,
}) => {
  const stub = await stubEmbeds(page)
  const lesson = await setup(page, playwright, baseURL)
  await post(page, lesson.itemsPath, embed(WORDWALL_URL, 'Past simple'))
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(lesson.url)
  stub.hold()
  const row = page.getByRole('button', {
    name: `${en.items.types.embed.short}, Past simple (Wordwall)`,
    exact: true,
  })
  // the outline row's icon is the Embed type's (`tEmbed`); at 360 it leaves with the outline
  const typeIcon = await row.locator('svg').first().innerHTML()
  await row.click()
  await expect(page).toHaveURL(/\?item=/)

  const box = previewBox(page)
  const frame = box.locator('iframe')
  const placeholder = frame.locator('xpath=preceding-sibling::*')
  await frame.scrollIntoViewIfNeeded()
  await expect.poll(() => stub.requests).toEqual([WORDWALL_SRC])

  // held: the muted placeholder with the type's icon fills the frame under the iframe
  const expectPlaceholder = async () => {
    await expect(placeholder).toBeVisible()
    await expect(placeholder).toHaveAttribute('aria-hidden', 'true')
    await expect(placeholder).toHaveText('')
    await expect(placeholder.locator('> *')).toHaveCount(1)
    await expect(placeholder.locator('> svg')).toBeVisible()
    await expect(frame).toBeVisible()
    const under = await rect(placeholder)
    const over = await rect(frame)
    near(under.x, over.x, 'x')
    near(under.y, over.y, 'y')
    near(under.width, over.width, 'width')
    near(under.height, over.height, 'height')
    const paint = await frame.evaluate((el) => ({
      visibility: getComputedStyle(el).visibility,
      opacity: getComputedStyle(el).opacity,
    }))
    expect(paint).toEqual({ visibility: 'visible', opacity: '1' })
    await expect(openLink(box)).toBeVisible()
  }
  await expectPlaceholder()
  expect(await placeholder.locator('> svg').innerHTML()).toBe(typeIcon)

  stub.release()
  await expect(placeholder).toHaveCount(0)
  await expectStubbed(frame)

  // typing the activity title keeps the same iframe, changing its title only
  const first = (await frame.elementHandle())!
  await activityTitle(page).fill('Past simple, part 2')
  await expect(frame).toHaveAttribute('title', 'Past simple, part 2')
  expect(await first.evaluate((el) => el.isConnected)).toBe(true)
  await expect(placeholder).toHaveCount(0)
  expect(stub.requests).toEqual([WORDWALL_SRC])

  // another game is a new iframe with the placeholder again
  stub.hold()
  await address(page).fill(`${WORDWALL}${OTHER_ID}`)
  await expect(frame).toHaveAttribute('src', `${WORDWALL}${OTHER_ID}`)
  expect(await first.evaluate((el) => el.isConnected)).toBe(false)
  await frame.scrollIntoViewIfNeeded()
  await expectPlaceholder()
  stub.release()
  await expect(placeholder).toHaveCount(0)
  await expectStubbed(frame)

  // one Back shows the outline, not an earlier game
  await page.goBack()
  await expect(page).not.toHaveURL(/\?item=/)
  await expect(
    page.getByRole('button', { name: en.items.add }).first(),
  ).toBeVisible()
  await expect(page.locator('iframe')).toHaveCount(0)
})

test('[web-item-embed/R3-S4] With the frame request aborted the link stays and no failure is claimed', async ({
  page,
  playwright,
  baseURL,
}) => {
  const stub = await stubEmbeds(page)
  stub.abort()
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(
    page,
    lesson.itemsPath,
    embed(WORDWALL_URL, 'Past simple'),
  )
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`${lesson.url}?item=${item.id}`)
  const box = previewBox(page)
  await box.locator('iframe').scrollIntoViewIfNeeded()
  await expect.poll(() => stub.requests).toContain(WORDWALL_SRC)
  await settle(page)
  await expect(openLink(box)).toBeVisible()
  await expect(openLink(box)).toHaveAttribute('href', WORDWALL_SRC)
  await expect(box.getByRole('alert')).toHaveCount(0)
  await expect(box.getByRole('status')).toHaveCount(0)
  // the box holds the title, the link and its hidden title suffix, and no other words
  await expect(box).toHaveText(
    `Past simple${en.items.embed.openNewTab}: Past simple`,
  )
})

// ---- The frame's size (R3-S8) ----

// The frame is 4:3 and as wide as `column`; the title and the link stay inside it; the link
// is as wide as its text, directly below the frame at the start edge; Tab goes from the frame
// to the link, whose focus ring is whole.
async function expectViewFits(
  page: Page,
  column: Locator,
  lang: Lang,
  title: string,
  browserName: string,
  where: string,
) {
  const frame = column.locator('iframe')
  const link = openLink(column, lang)
  await expectStubbed(frame)
  await expectNoSideScroll(page, where)
  const outer = await rect(column)
  const player = await rect(frame)
  near(player.x, outer.x, `${where} frame x`)
  near(player.width, outer.width, `${where} frame width`)
  near(player.height, (player.width * 3) / 4, `${where} frame height`)

  // the paragraph, not its inline text, so its overflow can be measured
  const heading = column.locator('p')
  await expect(heading).toHaveText(title)
  for (const text of [heading, link]) {
    const box = await rect(text)
    expect(box.x + box.width, where).toBeLessThanOrEqual(
      outer.x + outer.width + 1,
    )
  }
  expect(
    await heading.evaluate((el) => el.scrollWidth - el.clientWidth),
    where,
  ).toBeLessThanOrEqual(0)

  const linkBox = await rect(link)
  const words = await link.evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el.firstChild!)
    return range.getBoundingClientRect().width
  })
  const under = await rect(frame)
  near(linkBox.x, outer.x, `${where} link start`)
  near(linkBox.width, words, `${where} link width`)
  expect(linkBox.width, where).toBeLessThan(outer.width - 1)
  const gap = linkBox.y - (under.y + under.height)
  expect(gap, `${where} link below the frame`).toBeGreaterThanOrEqual(0)
  expect(gap, `${where} link directly below`).toBeLessThanOrEqual(16)

  // backwards from the link is the frame, and forwards from it the link again
  const key = tabKey(browserName)
  await link.focus()
  await page.keyboard.press(`Shift+${key}`)
  await expect(frame).toBeFocused()
  await page.keyboard.press(key)
  await expect(link).toBeFocused()
  const ring = await link.evaluate((el) => {
    const style = getComputedStyle(el)
    const reach =
      parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
    const r = el.getBoundingClientRect()
    const clipped = []
    for (let up = el.parentElement; up; up = up.parentElement) {
      const overflow = getComputedStyle(up)
      if (overflow.overflowX === 'visible' && overflow.overflowY === 'visible')
        continue
      if (up === document.body || up === document.documentElement) continue
      const box = up.getBoundingClientRect()
      if (r.left - reach < box.left || r.right + reach > box.right) {
        clipped.push(up.tagName)
      }
    }
    return {
      style: style.outlineStyle,
      width: parseFloat(style.outlineWidth),
      left: r.left - reach,
      right: r.right + reach,
      viewport: document.documentElement.clientWidth,
      clipped,
    }
  })
  expect(ring.style, where).toBe('solid')
  expect(ring.width, where).toBeGreaterThanOrEqual(2)
  expect(ring.left, where).toBeGreaterThanOrEqual(0)
  expect(ring.right, where).toBeLessThanOrEqual(ring.viewport)
  expect(ring.clipped, where).toEqual([])
}

// The column of one view: the parent of the frame's box.
const viewOf = (scope: Locator) =>
  scope.locator('iframe').locator('xpath=../..')

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-embed/R3-S8] The frame is 4:3 and full width on the student page and in the preview box (${lang})`, async ({
    page,
    playwright,
    baseURL,
    browserName,
  }) => {
    test.slow()
    const stub = await stubEmbeds(page)
    const items = [
      embed(WORDWALL_URL, `${LONG_TITLE} W`),
      embed(APP_URL, `${LONG_TITLE} L`),
    ]
    const seed = await seedStudent(page, playwright, baseURL, [
      {
        title: 'Greetings',
        open: true,
        parts: [{ title: 'Warm-up', items }],
      },
    ])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    for (const width of [360, 1280]) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto(lessonUrl(seed))
      const columns = viewOf(page.locator('main'))
      await expect(columns).toHaveCount(2)
      for (const [index, item] of items.entries()) {
        await expectViewFits(
          page,
          columns.nth(index),
          lang,
          item.payload.title,
          browserName,
          `${lang} student page at ${width}, item ${index + 1}`,
        )
      }
    }

    // the preview box at 360, as the teacher
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.context().clearCookies()
    await page.evaluate(() => localStorage.clear())
    const lesson = await setup(page, playwright, baseURL, lang)
    for (const item of items) {
      const created = await post(page, lesson.itemsPath, item)
      await page.setViewportSize({ width: 360, height: 800 })
      await page.goto(`${lesson.url}?item=${created.id}`)
      await expectViewFits(
        page,
        viewOf(previewBox(page, lang)),
        lang,
        item.payload.title,
        browserName,
        `${lang} preview box at 360`,
      )
    }
    expect(stub.requests).toContain(WORDWALL_SRC)
    expect(stub.requests).toContain(APP_SRC)
  })
}

// ---- The lesson preview page (R4-S2) ----

test('[web-item-embed/R4-S2] The lesson preview page shows the game and sends nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  const stub = await stubEmbeds(page)
  const lesson = await setup(page, playwright, baseURL)
  await post(page, lesson.itemsPath, {
    ...embed(WORDWALL_URL, 'Past simple'),
    title: 'Play this',
  })
  const sent = recordApi(page)
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto(`${lesson.url}/preview`)
    const main = page.locator('main')
    const frame = main.locator('iframe')
    await expectStubbed(frame)
    await settle(page)
    const reads = sent.length

    const heading = main.getByRole('heading', { name: 'Play this' })
    const title = main.getByText('Past simple', { exact: true }).first()
    await expect(frame).toHaveAttribute('src', WORDWALL_SRC)
    await expect(frame).toHaveAttribute('title', 'Past simple')
    await expect(openLink(main)).toHaveAttribute('href', WORDWALL_SRC)
    const tops = []
    for (const part of [heading, title, frame, openLink(main)]) {
      tops.push((await rect(part)).y)
    }
    expect(tops).toEqual([...tops].sort((a, b) => a - b))
    expect(new Set(tops).size).toBe(4)

    await expect(
      main.getByRole('button', {
        name: new RegExp(
          `${en.studentLesson.check}|${en.studentLesson.send}`,
          'i',
        ),
      }),
    ).toHaveCount(0)
    await expect(main.locator('form')).toHaveCount(0)
    await expectNoSideScroll(page, `preview page at ${width}`)
    await settle(page)
    expect(sent.length, `no request after the reads at ${width}`).toBe(reads)
  }
  expect(sent.filter((request) => request.method() !== 'GET')).toEqual([])
  expect(stub.requests).toContain(WORDWALL_SRC)
})

// ---- The student's lesson page (R4-S3) ----

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-embed/R4-S3] A student sees the game with no Send button (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const stub = await stubEmbeds(page)
    const seed = await seedStudent(page, playwright, baseURL, [
      {
        title: 'Greetings',
        open: true,
        parts: [
          {
            title: 'Warm-up',
            items: [
              embed(
                `https://wordwall.net/ru/embed/${ID}?themeId=22`,
                'Past simple',
              ),
              embed(APP_URL, 'Падежи'),
            ],
          },
        ],
      },
    ])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    const sent = recordApi(page)
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 })
      const read = page.waitForResponse((response) => {
        const { pathname } = new URL(response.url())
        return (
          pathname.startsWith('/api/') &&
          pathname.endsWith(`/lessons/${seed.lessons[0].id}`)
        )
      })
      await page.goto(lessonUrl(seed))
      const content = await (await read).text()
      expect(content).toContain(ID)
      expect(content).toContain(APP)
      expect(content).not.toContain('themeId')
      expect(content).not.toContain('https://')
      expect(content).not.toContain('"url"')

      const main = page.locator('main')
      const frames = main.locator('iframe')
      await expect(frames).toHaveCount(2)
      await expectStubbed(frames.nth(0))
      await expectStubbed(frames.nth(1))
      await expect(frames.nth(0)).toHaveAttribute('src', WORDWALL_SRC)
      await expect(frames.nth(1)).toHaveAttribute('src', APP_SRC)
      const links = openLink(main, lang)
      await expect(links).toHaveCount(2)
      await expect(links.nth(0)).toHaveAttribute('href', WORDWALL_SRC)
      await expect(links.nth(1)).toHaveAttribute('href', APP_SRC)

      await expect(
        main.getByRole('button', {
          name: new RegExp(
            `${copy(lang).studentLesson.check}|${copy(lang).studentLesson.send}`,
            'i',
          ),
        }),
      ).toHaveCount(0)
      await expect(main.locator('form')).toHaveCount(0)
      for (const result of Object.values(copy(lang).studentLesson.result)) {
        await expect(page.getByText(result, { exact: true })).toHaveCount(0)
      }
      await expect(
        page.getByText(copy(lang).studentLesson.unsupported),
      ).toHaveCount(0)
      await expectNoSideScroll(page, `${lang} student page at ${width}`)
    }
    expect(sent.filter((request) => request.method() === 'PUT')).toEqual([])
    expect(stub.requests).toContain(WORDWALL_SRC)
    expect(stub.requests).toContain(APP_SRC)
  })
}
