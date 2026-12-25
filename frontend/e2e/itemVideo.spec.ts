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
import { expectTitleFocused, post } from './itemSetup'
import { settle } from './layout'
import {
  expectNoSideScroll,
  lessonUrl,
  notHidden,
  seedStudent,
} from './studentSetup'
import { EMBED, STUB_BUTTON, stubYouTube } from './youtubeStub'

// The Video item type (web-item-video R1, R3, R4) against the real backend. The player is
// always the local stub (youtubeStub.ts), set before the first navigation; the "Watch on
// YouTube" link is never followed.

let phone = false
// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  phone = testInfo.project.name !== 'desktop-chromium'
})

type Lang = 'en' | 'ru'
type Copy = typeof en
const copy = (lang: Lang): Copy => (lang === 'ru' ? ru : en)

const ID = 'dQw4w9WgXcQ'
const SHORT = `https://youtu.be/${ID}`
const LONG_TITLE = `Past simple: ${'regular and irregular verbs, '.repeat(4)}${'x'.repeat(60)}`
const playerSrc = (start?: number) =>
  `${EMBED}${ID}${start === undefined ? '' : `?start=${start}`}`
const watchUrl = (start?: number) =>
  `https://www.youtube.com/watch?v=${ID}${start === undefined ? '' : `&t=${start}s`}`
const fill = (template: string, values: Record<string, string>) =>
  Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{{${key}}}`, value),
    template,
  )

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
    instructionLanguage: 'en',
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

const video = (url: string, title?: string) => ({
  type: 'video',
  payload: { url, ...(title === undefined ? {} : { title }) },
})

const pane = (page: Page, lang: Lang = 'en') =>
  page.getByRole('region', { name: copy(lang).items.editor.label })
const address = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('textbox', {
    name: copy(lang).items.video.urlLabel,
    exact: true,
  })
const videoTitle = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('textbox', {
    name: copy(lang).items.video.titleLabel,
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
const watchLink = (scope: Locator, lang: Lang = 'en') =>
  scope.getByRole('link', { name: copy(lang).items.video.watch })

// The iframe of `scope` shows the stub, so its request was routed and nothing left the machine.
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

test('[web-item-video/R1-S8] The keyboard goes through the fields, the footer and then into the preview, and Enter saves', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  test.skip(phone, 'a desktop run: at 80rem and wider')
  const stub = await stubYouTube(page)
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, video(SHORT, 'Past simple'))
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(`${lesson.url}?item=${item.id}`)
  const frame = previewBox(page).locator('iframe')
  await expectStubbed(frame)
  await videoTitle(page).fill('Past simple, part 2')
  await expect(frame).toHaveAttribute('title', 'Past simple, part 2')

  const title = pane(page).getByRole('textbox', {
    name: en.items.editor.titleLabel,
    exact: true,
  })
  await title.focus()
  const key = tabKey(browserName)
  const discard = pane(page).getByRole('button', {
    name: en.items.editor.discard,
    exact: true,
  })
  for (const next of [
    address(page),
    videoTitle(page),
    saveButton(page),
    discard,
    ...settingsStops(pane(page), { autoChecked: false }),
  ]) {
    await page.keyboard.press(key)
    await expect(next).toBeFocused()
  }
  // then into the box: the player, and after what is inside it the link
  await page.keyboard.press(key)
  await expect(frame).toBeFocused()
  await page.keyboard.press(key)
  await expect(watchLink(previewBox(page))).toBeFocused()

  const writes = recordApi(page)
  const patched = () =>
    writes.filter((request) => request.method() === 'PATCH').length
  await address(page).press('Enter')
  await expect(savedNote(page)).toBeVisible()
  expect(patched()).toBe(1)
  await videoTitle(page).fill('Past simple, part 3')
  await videoTitle(page).press('Enter')
  await expect(savedNote(page)).toBeVisible()
  await expect.poll(patched).toBe(2)
  expect(stub.requests).toContain(playerSrc())
})

// ---- The first Save (R1-S9) ----

test('[web-item-video/R1-S9] A new video item is created by the first Save, against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  const stub = await stubYouTube(page)
  const lesson = await setup(page, playwright, baseURL)
  await page.setViewportSize({ width: phone ? 360 : 1280, height: 800 })
  await page.goto(lesson.url)
  await page.getByRole('button', { name: en.items.add }).first().click()
  const sent = recordApi(page)
  await page
    .getByRole('list', { name: en.items.picker.label })
    .getByRole('button', { name: new RegExp(en.items.types.video.full) })
    .click()
  await expect(page).toHaveURL(/\?item=new$/)
  await expectTitleFocused(page)
  await settle(page)
  expect(sent.map((request) => request.url())).toEqual([])

  const typed = `${SHORT}?t=90`
  await address(page).fill(typed)
  await videoTitle(page).fill('Past simple')
  await expect(address(page)).toHaveAccessibleDescription(
    fill(en.items.video.recognisedAt, { id: ID, time: '1:30' }),
  )
  await saveButton(page).click()

  await expect(savedNote(page)).toBeVisible()
  await expect(page).toHaveURL(/\?item=(?!new)[^&]+$/)
  const posts = sent.filter((request) => request.method() === 'POST')
  expect(posts).toHaveLength(1)
  expect(posts[0].postDataJSON()).toEqual({
    type: 'video',
    payload: { url: typed, title: 'Past simple' },
  })
  if (phone) {
    await page.getByRole('button', { name: 'Back: Greetings' }).click()
  }
  await expect(
    page.getByRole('button', {
      name: `${en.items.types.video.short}, Past simple`,
      exact: true,
    }),
  ).toBeVisible()
  // the preview of the created item asked the stub, not YouTube
  await expect.poll(() => stub.requests).toContain(playerSrc(90))
})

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
  for (const input of [address(page, lang), videoTitle(page, lang)]) {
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

test('[web-item-video/R1-S10] The editor fits a phone in English and Russian, also with the address message', async ({
  page,
  playwright,
  baseURL,
}) => {
  const stub = await stubYouTube(page)
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(
    page,
    lesson.itemsPath,
    video(`${SHORT}?t=3723`, 'Past simple'),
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
    const words = copy(lang).items.video
    await expectStubbed(previewBox(page, lang).locator('iframe'))
    const label = (text: string) =>
      pane(page, lang).locator('label').getByText(text, { exact: true })
    await expectEditorFits(page, lang, [
      label(words.urlLabel),
      label(words.titleLabel),
      pane(page, lang).locator('p').filter({ hasText: '1:02:03' }).first(),
    ])

    await address(page, lang).fill('https://vimeo.com/76979871')
    await saveButton(page, lang).click()
    await expect(address(page, lang)).toHaveAttribute('aria-invalid', 'true')
    await expectEditorFits(page, lang, [
      label(words.urlLabel),
      pane(page, lang).getByText(words.urlHint, { exact: true }),
      pane(page, lang).getByText(words.errors.url.INVALID_FORMAT, {
        exact: true,
      }),
    ])
  }
  expect(stub.requests).toContain(playerSrc(3723))
})

// ---- The placeholder and reloading (R3-S4) ----

test('[web-item-video/R3-S4] The placeholder stands until the frame loads, only a new address reloads it, and one Back leaves the item', async ({
  page,
  playwright,
  baseURL,
}) => {
  const stub = await stubYouTube(page)
  const lesson = await setup(page, playwright, baseURL)
  await post(page, lesson.itemsPath, video(SHORT, 'Past simple'))
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(lesson.url)
  stub.hold()
  const row = page.getByRole('button', {
    name: `${en.items.types.video.short}, Past simple`,
    exact: true,
  })
  // the outline row's icon is the Video type's (`tVideo`); at 360 it leaves with the outline
  const typeIcon = await row.locator('svg').first().innerHTML()
  await row.click()
  await expect(page).toHaveURL(/\?item=/)

  const box = previewBox(page)
  const frame = box.locator('iframe')
  const placeholder = box
    .locator('iframe')
    .locator('xpath=preceding-sibling::*')
  await frame.scrollIntoViewIfNeeded()
  await expect.poll(() => stub.requests).toEqual([playerSrc()])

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
    await expect(watchLink(box)).toBeVisible()
  }
  await expectPlaceholder()
  expect(await placeholder.locator('> svg').innerHTML()).toBe(typeIcon)

  stub.release()
  await expect(placeholder).toHaveCount(0)
  await expectStubbed(frame)

  // typing the video title keeps the same iframe, changing its title only
  const first = (await frame.elementHandle())!
  await videoTitle(page).fill('Past simple, part 2')
  await expect(frame).toHaveAttribute('title', 'Past simple, part 2')
  expect(await first.evaluate((el) => el.isConnected)).toBe(true)
  await expect(placeholder).toHaveCount(0)
  expect(stub.requests).toEqual([playerSrc()])

  // a new start time is a new iframe with the placeholder again
  stub.hold()
  await address(page).fill(`${SHORT}?t=90`)
  await expect(frame).toHaveAttribute('src', playerSrc(90))
  expect(await first.evaluate((el) => el.isConnected)).toBe(false)
  await frame.scrollIntoViewIfNeeded()
  await expectPlaceholder()
  stub.release()
  await expect(placeholder).toHaveCount(0)
  await expectStubbed(frame)

  // one Back shows the outline, not an earlier video
  await page.goBack()
  await expect(page).not.toHaveURL(/\?item=/)
  await expect(
    page.getByRole('button', { name: en.items.add }).first(),
  ).toBeVisible()
  await expect(page.locator('iframe')).toHaveCount(0)
})

test('[web-item-video/R3-S4] With the player request aborted the link stays and no failure is claimed', async ({
  page,
  playwright,
  baseURL,
}) => {
  const stub = await stubYouTube(page)
  stub.abort()
  const lesson = await setup(page, playwright, baseURL)
  const item = await post(page, lesson.itemsPath, video(SHORT, 'Past simple'))
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`${lesson.url}?item=${item.id}`)
  const box = previewBox(page)
  await box.locator('iframe').scrollIntoViewIfNeeded()
  await expect.poll(() => stub.requests).toContain(playerSrc())
  await settle(page)
  await expect(watchLink(box)).toBeVisible()
  await expect(watchLink(box)).toHaveAttribute('href', watchUrl())
  await expect(box.getByRole('alert')).toHaveCount(0)
  await expect(box.getByRole('status')).toHaveCount(0)
  // the box holds the title and the link, and no other words
  await expect(box).toHaveText(
    `Past simple${en.items.video.watch} ${en.content.opensInNewTab}`,
  )
})

// ---- The frame's size (R3-S8) ----

// The frame is 16:9 and as wide as `column`; the title and the link stay inside it; the link
// is as wide as its text at the start edge; Tab goes from the frame to the link, whose focus
// ring is whole.
async function expectViewFits(
  page: Page,
  column: Locator,
  lang: Lang,
  title: string,
  browserName: string,
  where: string,
) {
  const frame = column.locator('iframe')
  const link = watchLink(column, lang)
  await expectStubbed(frame)
  await expectNoSideScroll(page, where)
  const outer = await rect(column)
  const player = await rect(frame)
  near(player.x, outer.x, `${where} frame x`)
  near(player.width, outer.width, `${where} frame width`)
  near(player.height, (player.width * 9) / 16, `${where} frame height`)

  const heading = column.getByText(title, { exact: true })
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
  near(linkBox.x, outer.x, `${where} link start`)
  near(linkBox.width, words, `${where} link width`)
  expect(linkBox.width, where).toBeLessThan(outer.width - 1)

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

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-video/R3-S8] The frame is 16:9 and full width on the student page and in the preview box (${lang})`, async ({
    page,
    playwright,
    baseURL,
    browserName,
  }) => {
    test.slow()
    const stub = await stubYouTube(page)
    const seed = await seedStudent(page, playwright, baseURL, [
      {
        title: 'Greetings',
        open: true,
        parts: [
          { title: 'Warm-up', items: [video(`${SHORT}?t=90`, LONG_TITLE)] },
        ],
      },
    ])
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    for (const width of [360, 1280]) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto(lessonUrl(seed))
      const column = page.locator('main iframe').locator('xpath=../..')
      await expectViewFits(
        page,
        column,
        lang,
        LONG_TITLE,
        browserName,
        `${lang} student page at ${width}`,
      )
    }

    // the preview box at 360, as the teacher
    const lesson = await setupTeacherAgain(page, playwright, baseURL, lang)
    const item = await post(
      page,
      lesson.itemsPath,
      video(`${SHORT}?t=90`, LONG_TITLE),
    )
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto(`${lesson.url}?item=${item.id}`)
    await expectViewFits(
      page,
      previewBox(page, lang).locator('iframe').locator('xpath=../..'),
      lang,
      LONG_TITLE,
      browserName,
      `${lang} preview box at 360`,
    )
    expect(stub.requests).toContain(playerSrc(90))
  })
}

// Leaves the student and builds another teacher's lesson, in the UI language asked for.
async function setupTeacherAgain(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  lang: Lang,
) {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.context().clearCookies()
  await page.evaluate(() => localStorage.clear())
  return setup(page, playwright, baseURL, lang)
}

// ---- The lesson preview page (R4-S2) ----

test('[web-item-video/R4-S2] The lesson preview page shows the video and sends nothing', async ({
  page,
  playwright,
  baseURL,
}) => {
  const stub = await stubYouTube(page)
  const lesson = await setup(page, playwright, baseURL)
  await post(page, lesson.itemsPath, {
    ...video(`${SHORT}?t=90`, 'Past simple'),
    title: 'Watch this',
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

    const heading = main.getByRole('heading', { name: 'Watch this' })
    const title = main.getByText('Past simple', { exact: true })
    await expect(frame).toHaveAttribute('src', playerSrc(90))
    await expect(frame).toHaveAttribute('title', 'Past simple')
    await expect(watchLink(main)).toHaveAttribute('href', watchUrl(90))
    const tops = []
    for (const part of [heading, title, frame, watchLink(main)]) {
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
  expect(stub.requests).toContain(playerSrc(90))
})

// ---- The student's lesson page (R4-S3) ----

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-video/R4-S3] A student sees the video with no Send button (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const stub = await stubYouTube(page)
    const seed = await seedStudent(page, playwright, baseURL, [
      {
        title: 'Greetings',
        open: true,
        parts: [
          {
            title: 'Warm-up',
            items: [video(`${SHORT}?t=90`, 'Past simple'), video(SHORT)],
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
      expect(content).not.toContain('youtu.be')
      expect(content).not.toContain('https://')
      expect(content).not.toContain('"url"')

      const main = page.locator('main')
      const frames = main.locator('iframe')
      await expect(frames).toHaveCount(2)
      await expectStubbed(frames.nth(0))
      await expectStubbed(frames.nth(1))
      await expect(frames.nth(0)).toHaveAttribute('src', playerSrc(90))
      await expect(frames.nth(1)).toHaveAttribute('src', playerSrc())
      await expect(frames.nth(1)).toHaveAttribute(
        'title',
        copy(lang).items.video.frameTitle,
      )
      const links = watchLink(main, lang)
      await expect(links).toHaveCount(2)
      await expect(links.nth(0)).toHaveAttribute('href', watchUrl(90))
      await expect(links.nth(1)).toHaveAttribute('href', watchUrl())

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
    expect(stub.requests).toContain(playerSrc(90))
    expect(stub.requests).toContain(playerSrc())
  })
}
