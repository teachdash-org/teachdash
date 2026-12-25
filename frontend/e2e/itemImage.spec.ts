import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi, tabKey } from './accounts'
import { csrf, post } from './itemSetup'
import { settle } from './layout'
import { pngFile } from './pictureFiles'
import {
  expectNoSideScroll,
  lessonUrl,
  seedStudent,
  type SeedItem,
  type Seeded,
} from './studentSetup'

// The "Image" item type (web-item-image R1 to R4): the Editor,
// the student's View and the preview. Below, in the Editor: the first Save against the real
// backend, a pasted or dropped file with a held fake upload, the editor's image in its
// states with routed file requests, and the editor at 360 px.

type Lang = 'en' | 'ru'
const copy = (lang: Lang) => (lang === 'ru' ? ru : en)

async function setup(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  lang: Lang = 'en',
  width = 1280,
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
  const itemsPath = `${lessons}/${lesson.id}/parts/${part.id}/items`
  const url = `/teacher/courses/${course.id}/lessons/${lesson.id}`
  await page.setViewportSize({ width, height: 800 })
  return { itemsPath, url }
}

// A file in the library through the real backend; returns its id.
async function uploadPicture(
  page: Page,
  name: string,
  width = 320,
  height = 240,
) {
  const response = await page.request.post('/api/teacher/media', {
    headers: await csrf(page),
    multipart: { file: pngFile(name, [70, 130, 180], width, height) },
  })
  expect(response.status()).toBe(201)
  return ((await response.json()) as { id: string }).id
}

const pane = (page: Page, lang: Lang = 'en') =>
  page.getByRole('region', { name: copy(lang).items.editor.label })
// The control's own group is the second of the two groups named "Image file" (the first is the
// upload area around it).
const control = (page: Page, lang: Lang = 'en') =>
  pane(page, lang)
    .getByRole('group', { name: copy(lang).items.image.file })
    .last()
const choose = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: copy(lang).media.upload.choose,
    exact: true,
  })
const replace = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: copy(lang).items.image.replace,
    exact: true,
  })
const saveButton = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('button', {
    name: copy(lang).items.editor.save,
    exact: true,
  })
const caption = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('textbox', {
    name: copy(lang).items.image.caption,
    exact: true,
  })
const altText = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).getByRole('textbox', {
    name: copy(lang).items.image.alt,
    exact: true,
  })
// The Editor's image, not the one of "How students see it" beside the form.
const editorImage = (page: Page, lang: Lang = 'en') =>
  pane(page, lang).locator('form').locator('img')
const outline = (page: Page, lang: Lang = 'en') =>
  page.getByRole('list', {
    name: copy(lang).items.listLabel.replace('{{title}}', 'Vocabulary'),
  })

// The draft of an Image item: the picker's "Image", with focus on "Choose file".
async function openDraft(page: Page, url: string, lang: Lang = 'en') {
  await page.goto(url)
  await expect(page.getByText(copy(lang).items.empty)).toBeVisible()
  await page
    .getByRole('button', { name: copy(lang).items.add })
    .first()
    .click()
  await page
    .getByRole('list', { name: copy(lang).items.picker.label })
    .getByRole('button', {
      // a regular expression is not whitespace-normalised: a no-break space is a space
      name: new RegExp(
        copy(lang).items.types.image.full.replaceAll('\u00a0', ' '),
      ),
    })
    .click()
  await expect(choose(page, lang)).toBeFocused()
}

// A small JPEG drawn in the page, as bytes.
function jpegBytes(page: Page) {
  return page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 48
    const context = canvas.getContext('2d')!
    context.fillStyle = '#4682b4'
    context.fillRect(0, 0, 64, 48)
    const blob = await new Promise<Blob>((resolve) =>
      canvas.toBlob((made) => resolve(made!), 'image/jpeg'),
    )
    return Array.from(new Uint8Array(await blob.arrayBuffer()))
  })
}

// A fake upload endpoint that holds every `POST` until `release()`, then answers 201.
async function holdUploads(page: Page) {
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  let count = 0
  await page.route('**/api/teacher/media', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.fallback()
      return
    }
    count += 1
    await gate
    await route.fulfill({
      status: 201,
      json: {
        id: '11111111-1111-4111-8111-111111111111',
        kind: 'IMAGE',
        contentType: 'image/png',
        sizeBytes: 3,
      },
    })
  })
  return { release, count: () => count }
}

for (const run of [
  {
    lang: 'en' as const,
    file: 'png',
    caption: 'A red bus in London',
    alt: 'A red double-decker bus',
  },
  { lang: 'ru' as const, file: 'jpeg', caption: 'Ворона на ёлке', alt: '' },
  { lang: 'en' as const, file: 'png', caption: '', alt: '' },
]) {
  test(`[web-item-image/R1-S5] The first Save creates the item, against the real backend (${run.lang}, ${run.file}, caption ${JSON.stringify(run.caption)})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const { itemsPath, url } = await setup(page, playwright, baseURL, run.lang)
    await openDraft(page, url, run.lang)
    const answer = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/teacher/media') &&
        response.request().method() === 'POST',
    )
    if (run.file === 'png') {
      await pane(page, run.lang)
        .locator('input[type=file]')
        .setInputFiles(pngFile('bus.png'))
    } else {
      const bytes = await jpegBytes(page)
      await pane(page, run.lang)
        .locator('input[type=file]')
        .setInputFiles({
          name: 'crow.jpg',
          mimeType: 'image/jpeg',
          buffer: Buffer.from(bytes),
        })
    }
    const uploaded = await answer
    expect(uploaded.status()).toBe(201)
    const mediaId = ((await uploaded.json()) as { id: string }).id
    await expect(replace(page, run.lang)).toBeVisible()
    if (run.caption !== '') await caption(page, run.lang).fill(run.caption)
    if (run.alt !== '') await altText(page, run.lang).fill(run.alt)

    const sent: unknown[] = []
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().includes(itemsPath)) {
        sent.push(request.postDataJSON())
      }
    })
    const created = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().includes(itemsPath),
    )
    await saveButton(page, run.lang).click()
    const response = await created
    expect(response.status()).toBe(201)
    expect(sent).toEqual([
      {
        type: 'image',
        payload: {
          mediaId,
          ...(run.caption === '' ? {} : { caption: run.caption }),
          ...(run.alt === '' ? {} : { alt: run.alt }),
        },
      },
    ])
    const { id } = (await response.json()) as { id: string }
    await expect(
      pane(page, run.lang).getByText(copy(run.lang).items.editor.note.saved, {
        exact: true,
      }),
    ).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`item=${id}`))
    await expect(editorImage(page, run.lang)).toHaveAttribute(
      'src',
      `/api/media/${mediaId}`,
    )
    const row = outline(page, run.lang).getByRole('listitem').first()
    await expect(row).toContainText(copy(run.lang).items.types.image.short)
    if (run.caption !== '') await expect(row).toContainText(run.caption)
    else {
      // the type name alone, with the row's hidden name of the action after it
      await expect(row).toHaveText(
        new RegExp(
          `^${copy(run.lang).items.types.image.short}\\s*${copy(run.lang).items.editor.skip}$`,
        ),
      )
    }
  })
}

// A paste or a drop built in the page: the browser cannot be given a real clipboard, so the
// handler is what these runs prove (the real path is a live check).
async function paste(page: Page, kind: 'image' | 'text') {
  const bytes = Array.from(pngFile('x.png').buffer)
  return page.evaluate(
    ({ kind, bytes }) => {
      const data = new DataTransfer()
      if (kind === 'image') {
        data.items.add(
          new File([new Uint8Array(bytes)], '', { type: 'image/png' }),
        )
      } else {
        data.setData('text/plain', 'some text')
      }
      const event = new ClipboardEvent('paste', {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
      })
      ;(document.activeElement ?? document.body).dispatchEvent(event)
      return event.defaultPrevented
    },
    { kind, bytes },
  )
}

async function expectUploading(page: Page) {
  await expect(control(page).getByRole('progressbar')).toBeVisible()
  await expect(saveButton(page)).toBeDisabled()
  await expect(
    pane(page).getByText(copy('en').items.editor.note.busy, { exact: true }),
  ).toBeVisible()
}

for (const start of ['the focus where it landed', 'the page body']) {
  test(`[web-item-image/R1-S3] A pasted screenshot is uploaded at once (${start})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const { url } = await setup(page, playwright, baseURL)
    const held = await holdUploads(page)
    await openDraft(page, url)
    if (start === 'the page body') {
      await page.evaluate(() => (document.activeElement as HTMLElement).blur())
      await expect(choose(page)).not.toBeFocused()
    }
    expect(await paste(page, 'image')).toBe(true)
    await expectUploading(page)
    await expect(control(page)).toContainText('screenshot.png')
    await expect.poll(() => held.count()).toBe(1)
    held.release()
    await expect(replace(page)).toBeVisible()
  })
}

test('[web-item-image/R1-S3] A dropped file is uploaded at once', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { url } = await setup(page, playwright, baseURL)
  const held = await holdUploads(page)
  await openDraft(page, url)
  const bytes = await jpegBytes(page)
  // the drop zone is the control's own area with `tabindex="-1"`
  await control(page)
    .locator('div[tabindex="-1"]')
    .evaluate((zone, bytes) => {
      const data = new DataTransfer()
      data.items.add(
        new File([new Uint8Array(bytes)], 'dropped.jpg', {
          type: 'image/jpeg',
        }),
      )
      for (const type of ['dragenter', 'dragover', 'drop']) {
        zone.dispatchEvent(
          new DragEvent(type, {
            dataTransfer: data,
            bubbles: true,
            cancelable: true,
          }),
        )
      }
    }, bytes)
  await expectUploading(page)
  await expect(control(page)).toContainText('dropped.jpg')
  held.release()
  await expect(replace(page)).toBeVisible()
})

test('[web-item-image/R1-S3] A paste of text starts nothing, and an image pasted in a field is not taken', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { url } = await setup(page, playwright, baseURL)
  const held = await holdUploads(page)
  await openDraft(page, url)
  await page.evaluate(() => (document.activeElement as HTMLElement).blur())
  expect(await paste(page, 'text')).toBe(false)
  for (const field of [
    pane(page).getByRole('textbox', {
      name: en.items.editor.titleLabel,
      exact: true,
    }),
    caption(page),
    altText(page),
  ]) {
    await field.focus()
    expect(await paste(page, 'image')).toBe(false)
  }
  // nothing was sent: give a started upload the time it would need to show
  await page.waitForTimeout(500)
  expect(held.count()).toBe(0)
  await expect(control(page).getByRole('progressbar')).toHaveCount(0)
  await expect(saveButton(page)).toBeEnabled()
})

// The size of `--thumbnail-width` in CSS pixels.
const thumbnailWidth = (page: Page) =>
  page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.inlineSize = 'var(--thumbnail-width)'
    document.body.append(probe)
    const width = probe.getBoundingClientRect().width
    probe.remove()
    return width
  })

// Opens a stored Image item whose file request is routed: held until `answer(...)`.
async function openRouted(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  payload: { caption?: string; alt?: string } = {},
) {
  const { itemsPath, url } = await setup(page, playwright, baseURL)
  const mediaId = await uploadPicture(page, 'real.png')
  const { id } = await post(page, itemsPath, {
    type: 'image',
    payload: { mediaId, ...payload },
  })
  let release: (answer: 'fail' | { width: number; height: number }) => void
  const gate = new Promise<'fail' | { width: number; height: number }>(
    (resolve) => {
      release = resolve
    },
  )
  let requests = 0
  let answer: () => Promise<'fail' | { width: number; height: number }> = () =>
    gate
  await page.route(`**/api/media/${mediaId}`, async (route) => {
    requests += 1
    const result = await answer()
    if (result === 'fail') {
      await route.abort('connectionfailed')
      return
    }
    const file = pngFile(
      'shown.png',
      [70, 130, 180],
      result.width,
      result.height,
    )
    await route.fulfill({
      status: 200,
      contentType: 'image/png',
      body: file.buffer,
    })
  })
  await page.goto(`${url}?item=${id}`)
  return {
    release: (result: 'fail' | { width: number; height: number }) =>
      release(result),
    // later requests are answered at once with this
    thenAnswer: (result: 'fail' | { width: number; height: number }) => {
      answer = () => Promise.resolve(result)
    },
    requests: () => requests,
  }
}

for (const size of [
  { name: 'portrait', width: 600, height: 900 },
  { name: 'landscape', width: 900, height: 300 },
  { name: 'small', width: 40, height: 30 },
]) {
  test(`[web-item-image/R1-S13] The editor's image shows a placeholder, then the image at its own ratio (${size.name})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const file = await openRouted(page, playwright, baseURL)
    const picture = editorImage(page)
    const cap = await thumbnailWidth(page)

    // while held: the 4:3 frame with the icon, the image there but invisible
    await expect(picture).toBeAttached()
    await expect(picture).toHaveCSS('opacity', '0')
    const frame = (await picture.locator('xpath=..').boundingBox())!
    expect(frame.width).toBeLessThanOrEqual(cap + 0.5)
    expect(frame.width / frame.height).toBeCloseTo(4 / 3, 1)
    await expect(picture.locator('xpath=..').locator('svg')).toBeVisible()

    // once loaded: its own ratio, at most the cap wide, never upscaled
    file.release({ width: size.width, height: size.height })
    await expect(picture).toHaveCSS('opacity', '1')
    await expect
      .poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBe(size.width)
    const box = (await picture.boundingBox())!
    expect(box.width).toBeLessThanOrEqual(cap + 0.5)
    // the edge is an inset outline: the box is the size of the file
    const inner = await picture.evaluate((img: HTMLImageElement) => [
      img.clientWidth,
      img.clientHeight,
    ])
    expect(inner[0] / inner[1]).toBeCloseTo(size.width / size.height, 1)
    if (size.name === 'small') {
      expect(
        await picture.evaluate((img: HTMLImageElement) => img.clientWidth),
      ).toBe(40)
    }
    await expect(picture).toHaveCSS('outline-style', 'solid')
    await expect(picture).toHaveCSS(
      'outline-color',
      await tokenValue(page, 'outline-color', '--color-divider'),
    )
    await expect(picture).toHaveCSS(
      'border-top-left-radius',
      await tokenValue(page, 'border-top-left-radius', '--radius'),
    )
    await expect(picture.locator('xpath=..').locator('svg')).toHaveCount(0)
  })
}

test('[web-item-image/R1-S13] A failed file shows the message and "Try again" loads it again', async ({
  page,
  playwright,
  baseURL,
}) => {
  const file = await openRouted(page, playwright, baseURL, { alt: 'A red bus' })
  const form = pane(page).locator('form')
  file.release('fail')
  const message = form.getByText(en.items.image.loadFailed, {
    exact: true,
  })
  await expect(message).toBeVisible()
  await expect(form.getByRole('alert')).toContainText(en.items.image.loadFailed)
  // the frame keeps the icon and the alt text
  await expect(form.getByText('A red bus').first()).toBeVisible()
  const retry = form.getByRole('button', {
    name: en.ui.tryAgain,
    exact: true,
  })
  await expect(retry).toBeVisible()
  await expect(replace(page)).toBeEnabled()

  const before = file.requests()
  file.thenAnswer({ width: 300, height: 200 })
  await retry.click()
  await expect(message).toHaveCount(0)
  expect(file.requests()).toBeGreaterThan(before)
  await expect(editorImage(page)).toHaveCSS('opacity', '1')
  // focus left the button that went: it is on "Replace image", never <body>
  await expect(replace(page)).toBeFocused()
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-image/R1-S14] The editor fits 360 px, UI language ${lang}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const { itemsPath, url } = await setup(page, playwright, baseURL, lang, 360)
    const mediaId = await uploadPicture(page, 'tall.png', 300, 450)
    const stored = await post(page, itemsPath, {
      type: 'image',
      payload: {
        mediaId,
        caption: 'c'.repeat(300),
        alt: `${'x'.repeat(100)} ${'word '.repeat(10).trim()}`,
      },
    })
    const sideScroll = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      )

    await page.goto(`${url}?item=${stored.id}`)
    await expect(replace(page, lang)).toBeVisible()
    await expect(editorImage(page, lang)).toHaveCSS('opacity', '1')
    await settle(page)
    // one column: the area, the image, then the two fields, each inside the pane
    const boxes = [
      await replace(page, lang).boundingBox(),
      await editorImage(page, lang).boundingBox(),
      await caption(page, lang).boundingBox(),
      await altText(page, lang).boundingBox(),
    ].map((box) => box!)
    boxes.forEach((box, at) => {
      expect(box.x, `box ${at}`).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width, `box ${at}`).toBeLessThanOrEqual(360)
      if (at > 0) {
        expect(box.y, `box ${at}`).toBeGreaterThanOrEqual(
          boxes[at - 1].y + boxes[at - 1].height,
        )
      }
    })
    expect(await sideScroll()).toBeLessThanOrEqual(0)

    // the draft with the control open: the hint wraps under "Choose file"
    await pane(page, lang)
      .getByRole('button', { name: copy(lang).items.image.replace })
      .click()
    await expect(choose(page, lang)).toBeVisible()
    await settle(page)
    const chooseBox = (await choose(page, lang).boundingBox())!
    const hint = control(page, lang).getByText(
      copy(lang).media.upload.hintImage,
      {
        exact: false,
      },
    )
    const hintBox = (await hint.boundingBox())!
    expect(hintBox.y).toBeGreaterThanOrEqual(chooseBox.y + chooseBox.height - 1)
    expect(hintBox.x + hintBox.width).toBeLessThanOrEqual(360)
    expect(await sideScroll()).toBeLessThanOrEqual(0)
  })
}

// ---- R2: missing images and server errors ---------------------------------------------------

// The messages of the three controls under it, by their `aria-describedby`.
async function messagesOf(control: Locator) {
  return control.evaluate((element) =>
    (element.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id))
      .filter(
        (each) =>
          each !== null &&
          (each.tagName === 'UL' || each.id.endsWith('-error')),
      )
      .map((each) => each!.textContent ?? ''),
  )
}
const group = (page: Page, lang: Lang = 'en') =>
  pane(page, lang)
    .getByRole('group', { name: copy(lang).items.image.file })
    .first()
// "1,000" in English, "1 000" with U+00A0 in Russian
const limit = (lang: Lang, text: string, max: number) =>
  text.replace(
    '{{max}}',
    new Intl.NumberFormat(lang).format(max).replace('\u202f', '\u00a0'),
  )

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-image/R2-S3] A 400 puts each message at its field, against the real backend (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const { itemsPath, url } = await setup(page, playwright, baseURL, lang)
    await openDraft(page, url, lang)
    await pane(page, lang)
      .locator('input[type=file]')
      .setInputFiles(pngFile('bus.png'))
    await expect(replace(page, lang)).toBeVisible()
    await caption(page, lang).fill('a'.repeat(1001))
    await altText(page, lang).fill('a'.repeat(301))

    const answer = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().includes(itemsPath),
    )
    await saveButton(page, lang).click()
    const response = await answer
    expect(response.status()).toBe(400)
    const body = (await response.json()) as {
      code: string
      errors: { field: string; code: string }[]
    }
    expect(body.code).toBe('VALIDATION_FAILED')
    expect(body.errors).toEqual(
      expect.arrayContaining([
        { field: 'payload.caption', code: 'TOO_LONG' },
        { field: 'payload.alt', code: 'TOO_LONG' },
      ]),
    )

    const errors = copy(lang).items.image.errors
    await expect(caption(page, lang)).toBeFocused()
    await expect(caption(page, lang)).toHaveAttribute('aria-invalid', 'true')
    await expect(altText(page, lang)).toHaveAttribute('aria-invalid', 'true')
    expect(await messagesOf(caption(page, lang))).toEqual([
      limit(lang, errors.caption.TOO_LONG, 1000),
    ])
    expect((await messagesOf(altText(page, lang))).at(-1)).toBe(
      limit(lang, errors.alt.TOO_LONG, 300),
    )
    await expect(group(page, lang)).not.toHaveAttribute('aria-invalid')
    await expect(caption(page, lang)).toHaveValue('a'.repeat(1001))
    await expect(altText(page, lang)).toHaveValue('a'.repeat(301))
    await expect(
      page.getByText(copy(lang).errors.VALIDATION_FAILED),
    ).toHaveCount(0)
  })
}

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-image/R2-S6] The messages fit 360 px, UI language ${lang}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const { itemsPath, url } = await setup(page, playwright, baseURL, lang, 360)
    const mediaId = await uploadPicture(page, 'tall.png', 300, 450)
    const stored = await post(page, itemsPath, {
      type: 'image',
      payload: { mediaId, caption: 'A bus', alt: 'A red bus' },
    })
    await page.route(`**/api/${itemsPath}/${stored.id}`, (route) =>
      route.request().method() === 'PATCH'
        ? route.fulfill({
            status: 400,
            contentType: 'application/problem+json',
            body: JSON.stringify({
              status: 400,
              code: 'VALIDATION_FAILED',
              errors: [
                { field: 'payload.mediaId', code: 'INVALID_FORMAT' },
                { field: 'payload.caption', code: 'TOO_LONG' },
                { field: 'payload.alt', code: 'TOO_LONG' },
              ],
            }),
          })
        : route.continue(),
    )
    await page.goto(`${url}?item=${stored.id}`)
    await expect(replace(page, lang)).toBeVisible()
    await caption(page, lang).fill('A bus with a longer caption')
    await saveButton(page, lang).click()
    await expect(group(page, lang)).toHaveAttribute('aria-invalid', 'true')
    await expect(caption(page, lang)).toHaveAttribute('aria-invalid', 'true')
    await expect(altText(page, lang)).toHaveAttribute('aria-invalid', 'true')
    await settle(page)

    // every message sits inside the viewport, wraps whole and is not clipped
    const items = pane(page, lang).locator('ul > li, [id$="-error"]')
    const count = await items.count()
    expect(count).toBeGreaterThanOrEqual(3)
    for (let at = 0; at < count; at++) {
      const item = items.nth(at)
      const box = (await item.boundingBox())!
      expect(box.x, `message ${at}`).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width, `message ${at}`).toBeLessThanOrEqual(360)
      expect(
        await item.evaluate(
          (element) => element.scrollWidth - element.clientWidth,
        ),
        `message ${at}`,
      ).toBeLessThanOrEqual(0)
    }
    const errors = copy(lang).items.image.errors
    await expect(
      pane(page, lang).getByText(errors.mediaId.INVALID_FORMAT),
    ).toBeVisible()
    await expect(
      pane(page, lang).getByText(limit(lang, errors.caption.TOO_LONG, 1000)),
    ).toBeVisible()
    await expect(
      pane(page, lang).getByText(limit(lang, errors.alt.TOO_LONG, 300)),
    ).toBeVisible()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(0)
  })
}

// ---- The student's View (R3) and the preview (R4) ----

type Answer = 'fail' | { width: number; height: number }

// Image items of a student's lesson, each with a file of its own in the teacher's library;
// `ids` fills with the media ids in the order of the items.
function imageItems(
  specs: { caption?: string; alt?: string; title?: string }[],
  ids: string[],
): SeedItem[] {
  return specs.map(({ title, ...texts }) => ({
    type: 'image',
    title,
    payload: async (page: Page) => {
      const mediaId = await uploadPicture(page, 'real.png', 8, 6)
      ids.push(mediaId)
      return { mediaId, ...texts }
    },
  }))
}

// A route for a media file that asks `answer` for each request, in order.
async function routeFile(
  page: Page,
  id: string,
  answer: (request: number) => Promise<Answer> | Answer,
) {
  let requests = 0
  await page.route(`**/api/media/${id}`, async (route) => {
    requests += 1
    const result = await answer(requests)
    if (result === 'fail') {
      await route.abort('connectionfailed')
      return
    }
    await route.fulfill({
      status: 200,
      contentType: 'image/png',
      body: pngFile('shown.png', [70, 130, 180], result.width, result.height)
        .buffer,
    })
  })
  return { requests: () => requests }
}

function gate<T = void>() {
  let open: (value: T) => void = () => undefined
  const closed = new Promise<T>((resolve) => {
    open = resolve
  })
  return { closed, open }
}

const lessonOf = (items: SeedItem[], first: SeedItem[] = []) => [
  {
    title: 'Greetings',
    open: true,
    parts: [{ title: 'Warm-up', items: [...first, ...items] }],
  },
]

const main = (page: Page) => page.locator('main')
const figures = (page: Page) => main(page).locator('figure')
const openFull = (scope: Page | Locator, lang: Lang = 'en') =>
  scope.getByRole('link', { name: copy(lang).items.image.openFull })
// The frame of an image that has not loaded: the box the placeholder or the failure is in.
const frameOf = (figure: Locator) =>
  figure.locator('svg').first().locator('xpath=../..')
const tryAgain = (scope: Page | Locator, lang: Lang = 'en') =>
  scope.getByRole('button', { name: copy(lang).ui.tryAgain })

// The computed value of a CSS property for a token, through a probe element.
const tokenValue = (page: Page, property: string, token: string) =>
  page.evaluate(
    ([name, value]) => {
      const probe = document.createElement('div')
      probe.style.setProperty(name, `var(${value})`)
      document.body.append(probe)
      const computed = getComputedStyle(probe).getPropertyValue(name)
      probe.remove()
      return computed
    },
    [property, token],
  )
const tokenLength = async (page: Page, token: string) => {
  const probe = await page.evaluate((name) => {
    const element = document.createElement('div')
    element.style.inlineSize = `var(${name})`
    document.body.append(element)
    const width = element.getBoundingClientRect().width
    element.remove()
    return width
  }, token)
  return probe
}

const naturalWidth = (img: Locator) =>
  img.evaluate((node: HTMLImageElement) => node.naturalWidth)

async function openStudent(page: Page, seed: Seeded, width = 1280) {
  await page.setViewportSize({ width, height: 800 })
  await page.goto(lessonUrl(seed))
}

test('[web-item-image/R3-S2] The 4:3 placeholder stands until the image has loaded', async ({
  page,
  playwright,
  baseURL,
}) => {
  const ids: string[] = []
  const seed = await seedStudent(
    page,
    playwright,
    baseURL,
    lessonOf(imageItems([{ caption: 'A red bus' }], ids)),
  )
  const held = gate()
  const file = await routeFile(page, ids[0], async () => {
    await held.closed
    return { width: 300, height: 200 }
  })
  await openStudent(page, seed)

  // while held: the 4:3 sunken frame with the muted icon, the image over it and invisible, and
  // the caption and the link already shown
  const figure = figures(page).first()
  const img = figure.locator('img')
  await expect(img).toBeAttached()
  await expect.poll(file.requests).toBe(1)
  await expect(img).toHaveCSS('opacity', '0')
  await expect(img).toHaveCSS('position', 'absolute')
  const frame = frameOf(figure)
  const frameBox = (await frame.boundingBox())!
  expect(frameBox.width / frameBox.height).toBeCloseTo(4 / 3, 1)
  const imgBox = (await img.boundingBox())!
  expect(imgBox.width).toBeGreaterThan(0)
  expect(imgBox.height).toBeGreaterThan(0)
  await expect(frame).toHaveCSS(
    'background-color',
    await tokenValue(page, 'background-color', '--color-surface-sunken'),
  )
  await expect(frame).toHaveCSS('border-top-style', 'solid')
  await expect(frame).toHaveCSS(
    'border-top-left-radius',
    await tokenValue(page, 'border-top-left-radius', '--radius'),
  )
  const icon = figure.locator('svg')
  await expect(icon).toBeVisible()
  await expect(icon).toHaveAttribute('aria-hidden', 'true')
  const size = await tokenLength(page, '--icon-size-placeholder')
  expect((await icon.boundingBox())!.width).toBeCloseTo(size, 0)
  await expect(icon).toHaveCSS(
    'color',
    await tokenValue(page, 'color', '--color-text-muted'),
  )
  const caption = figure.locator('figcaption')
  await expect(caption).toHaveText('A red bus')
  await expect(caption).toHaveCSS(
    'color',
    await tokenValue(page, 'color', '--color-text-muted'),
  )
  await expect(caption).toHaveCSS(
    'font-size',
    await tokenValue(page, 'font-size', '--text-base'),
  )
  await expect(openFull(main(page))).toBeVisible()

  // when the request is answered, the frame is gone and the image is shown with no icon
  held.open()
  await expect(img).toHaveCSS('opacity', '1')
  expect(await naturalWidth(img)).toBe(300)
  await expect(figure.locator('svg')).toHaveCount(0)
  await expect(img).toHaveCSS('position', 'static')
})

test('[web-item-image/R3-S2] An image below the fold is requested when it nears the viewport, and the placeholder ends once it has loaded', async ({
  page,
  playwright,
  baseURL,
}) => {
  const ids: string[] = []
  const filler = (index: number): SeedItem => ({
    type: 'theory',
    title: `Filler ${index}`,
    payload: {
      text: Array(30).fill('A paragraph of filler text.').join('\n\n'),
    },
  })
  const seed = await seedStudent(
    page,
    playwright,
    baseURL,
    lessonOf(
      imageItems([{ caption: 'Far below' }], ids),
      [1, 2, 3, 4].map(filler),
    ),
  )
  const held = gate()
  const file = await routeFile(page, ids[0], async () => {
    await held.closed
    return { width: 300, height: 200 }
  })
  await page.goto(lessonUrl(seed))
  const figure = figures(page).first()
  const img = figure.locator('img')
  await expect(img).toBeAttached()

  // while the item is far below the viewport nothing is requested
  await settle(page)
  expect(file.requests()).toBe(0)
  await expect(frameOf(figure).locator('svg')).toBeAttached()

  // when it nears the viewport the request starts and the placeholder stays while it is held
  await figure.scrollIntoViewIfNeeded()
  await expect.poll(file.requests).toBeGreaterThan(0)
  await expect(figure.locator('svg')).toBeAttached()

  // and ends once the image has loaded
  held.open()
  await expect(figure.locator('svg')).toHaveCount(0)
  await expect(img).toHaveCSS('opacity', '1')
  expect(await naturalWidth(img)).toBe(300)
})

test('[web-item-image/R3-S3] A loaded image keeps its own ratio and is never wider than the column nor upscaled', async ({
  page,
  playwright,
  baseURL,
}) => {
  const ids: string[] = []
  const sizes = [
    { width: 600, height: 1200 },
    { width: 1600, height: 1000 },
    { width: 200, height: 100 },
    { width: 800, height: 1400 },
  ]
  const seed = await seedStudent(
    page,
    playwright,
    baseURL,
    lessonOf(
      imageItems(
        sizes.map((size) => ({ caption: `${size.width}` })),
        ids,
      ),
    ),
  )
  for (const [index, size] of sizes.entries()) {
    await routeFile(page, ids[index], () => size)
  }
  await openStudent(page, seed)
  const column = await tokenLength(page, '--reading-width')
  expect(column).toBe(640)

  const expected = [
    [600, 1200],
    [640, 400],
    [200, 100],
    [640, 1120],
  ]
  for (const [index, size] of sizes.entries()) {
    const figure = figures(page).nth(index)
    const img = figure.locator('img')
    await figure.scrollIntoViewIfNeeded()
    await expect.poll(() => naturalWidth(img)).toBe(size.width)
    await expect(img).toHaveCSS('opacity', '1')
    const box = (await img.boundingBox())!
    const area = (await figure.boundingBox())!
    const where = `${size.width} by ${size.height}`
    // its own ratio to within a pixel, at most the column, never upscaled, left-aligned
    expect(Math.abs(box.width - expected[index][0]), where).toBeLessThanOrEqual(
      1,
    )
    expect(
      Math.abs(box.height - expected[index][1]),
      where,
    ).toBeLessThanOrEqual(1)
    expect(
      Math.abs(box.height - (box.width * size.height) / size.width),
      where,
    ).toBeLessThanOrEqual(1)
    expect(box.width, where).toBeLessThanOrEqual(column + 0.5)
    expect(box.width, where).toBeLessThanOrEqual(size.width + 0.5)
    expect(Math.abs(box.x - area.x), where).toBeLessThanOrEqual(1)
    await expect(img, where).toHaveCSS('outline-style', 'solid')
    await expect(img, where).toHaveCSS(
      'outline-color',
      await tokenValue(page, 'outline-color', '--color-divider'),
    )
    await expect(img, where).toHaveCSS(
      'border-top-left-radius',
      await tokenValue(page, 'border-top-left-radius', '--radius'),
    )
  }
  await expectNoSideScroll(page, 'the student page at 1280')
})

for (const run of [
  { lang: 'en' as const, alt: 'A red double-decker bus' },
  { lang: 'en' as const, alt: '' },
  { lang: 'ru' as const, alt: 'Красный двухэтажный автобус' },
  { lang: 'en' as const, alt: 'A red double-decker bus', caption: false },
]) {
  test(`[web-item-image/R3-S5] A failed load shows the alt text, the message and "Try again" (${run.lang}, alt ${JSON.stringify(run.alt)}${run.caption === false ? ', no caption' : ''})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const { lang, alt } = run
    const ids: string[] = []
    const seed = await seedStudent(
      page,
      playwright,
      baseURL,
      lessonOf(
        imageItems(
          [
            {
              ...(run.caption === false ? {} : { caption: 'A red bus' }),
              ...(alt === '' ? {} : { alt }),
            },
          ],
          ids,
        ),
      ),
      { instructionLanguage: lang },
    )
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    const failure = gate()
    await routeFile(page, ids[0], async () => {
      await failure.closed
      return 'fail' as const
    })
    await openStudent(page, seed)
    const figure = figures(page).first()
    const frame = frameOf(figure)
    await expect(figure.locator('svg')).toBeVisible()
    const before = (await frame.boundingBox())!

    // when the load fails
    failure.open()

    // then the frame stays the same size, with the alt text in the course language, or the
    // icon alone
    const alert = main(page).getByRole('alert')
    await expect(alert).toHaveText(copy(lang).items.image.loadFailed)
    await expect(main(page).getByRole('alert')).toHaveCount(1)
    const after = (await frame.boundingBox())!
    expect(Math.abs(after.width - before.width)).toBeLessThanOrEqual(1)
    expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(1)
    await expect(frame.locator('svg')).toBeVisible()
    if (alt === '') {
      await expect(frame.locator('p')).toHaveCount(0)
    } else {
      const text = frame.locator('p')
      await expect(text).toHaveText(alt)
      await expect(text).toHaveAttribute('lang', lang)
      await expect(text).toHaveCSS('text-align', 'start')
      const box = (await text.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(after.x)
      // start-aligned: the text begins at the frame's padding edge, not centred
      expect(box.x - after.x).toBeLessThanOrEqual(14)
      expect(box.x + box.width).toBeLessThanOrEqual(after.x + after.width + 0.5)
      expect(box.y + box.height).toBeLessThanOrEqual(
        after.y + after.height + 0.5,
      )
      expect(
        await text.evaluate((node) => node.scrollWidth <= node.clientWidth),
      ).toBe(true)
    }

    // and the message, with its icon and the UI language, and the secondary button stand,
    // under the frame, and the caption and the link stay
    await expect(alert.locator('svg')).toBeVisible()
    await expect(alert).toHaveCSS(
      'color',
      await tokenValue(page, 'color', '--color-danger-text'),
    )
    const retry = tryAgain(main(page), lang)
    await expect(retry).toBeVisible()
    expect((await retry.boundingBox())!.y).toBeGreaterThan(
      after.y + after.height,
    )
    if (run.caption === false) {
      // with no caption, "Open full size" is a new group after "Try again"
      await expect(figure.locator('figcaption')).toHaveCount(0)
      const retryBox = (await retry.boundingBox())!
      const linkBox = (await openFull(main(page), lang).boundingBox())!
      expect(
        linkBox.y - (retryBox.y + retryBox.height),
        'the link below "Try again"',
      ).toBeGreaterThanOrEqual((await tokenLength(page, '--space-block')) - 0.5)
    } else {
      await expect(figure.locator('figcaption')).toHaveText('A red bus')
    }
    await expect(openFull(main(page), lang)).toBeVisible()
    await expect(figure.locator('img')).toHaveCount(0)
  })
}

for (const run of [
  { name: 'mouse', via: 'mouse' as const, fails: 1 },
  { name: 'keyboard', via: 'keyboard' as const, fails: 1 },
  { name: 'a second failure', via: 'mouse' as const, fails: 2 },
]) {
  test(`[web-item-image/R3-S6] "Try again" loads the file again and focus stays on a named target (${run.name})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const ids: string[] = []
    const seed = await seedStudent(
      page,
      playwright,
      baseURL,
      lessonOf(imageItems([{ caption: 'A red bus' }], ids)),
    )
    const retried = gate()
    const file = await routeFile(page, ids[0], async (request) => {
      if (request === 1) return 'fail'
      await retried.closed
      return run.fails === 2 ? ('fail' as const) : { width: 300, height: 200 }
    })
    await openStudent(page, seed)
    const retry = tryAgain(main(page))
    await expect(retry).toBeVisible()

    // when "Try again" is pressed
    if (run.via === 'mouse') await retry.click()
    else {
      await retry.focus()
      await page.keyboard.press('Enter')
    }

    // then a new request is sent for the same URL, the button keeps its label and focus and
    // is aria-disabled, and a second press sends nothing
    await expect.poll(file.requests).toBe(2)
    await expect(retry).toHaveAttribute('aria-disabled', 'true')
    await expect(retry).toBeFocused()
    await expect(retry).toHaveText(copy('en').ui.tryAgain)
    // an aria-disabled button is not "enabled" for the click, so it is forced
    if (run.via === 'mouse') await retry.click({ force: true })
    else await page.keyboard.press('Enter')
    await settle(page)
    expect(file.requests()).toBe(2)
    await expect(retry).toBeFocused()

    retried.open()
    if (run.fails === 1) {
      // and on success the frame, the message and the button are gone, the image is shown and
      // focus is on "Open full size"
      const img = figures(page).first().locator('img')
      await expect(img).toHaveCSS('opacity', '1')
      expect(await naturalWidth(img)).toBe(300)
      await expect(main(page).getByRole('alert')).toHaveCount(0)
      await expect(retry).toHaveCount(0)
      await expect(figures(page).first().locator('svg')).toHaveCount(0)
      await expect(openFull(main(page))).toBeFocused()
    } else {
      // and after a failed retry the message and the button stay and focus stays on the button
      await expect(retry).not.toHaveAttribute('aria-disabled', 'true')
      await expect(main(page).getByRole('alert')).toHaveText(
        copy('en').items.image.loadFailed,
      )
      await expect(retry).toBeFocused()
    }
  })
}

test('[web-item-image/R3-S7] "Open full size" opens the file in a new tab, against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  const ids: string[] = []
  const seed = await seedStudent(
    page,
    playwright,
    baseURL,
    lessonOf(imageItems([{ caption: 'A red bus' }], ids)),
  )
  await openStudent(page, seed)
  const link = openFull(main(page))
  await expect(link).toHaveAttribute('href', `/api/media/${ids[0]}`)
  const lessonAddress = page.url()

  // when the link is pressed, a new tab opens at the file of the same origin
  const [tab] = await Promise.all([page.waitForEvent('popup'), link.click()])
  await tab.waitForLoadState()
  const target = new URL(tab.url())
  expect(target.pathname).toBe(`/api/media/${ids[0]}`)
  expect(target.origin).toBe(new URL(page.url()).origin)
  const file = await page.request.get(`/api/media/${ids[0]}`)
  expect(file.status()).toBe(200)
  expect(file.headers()['content-type']).toMatch(/^image\//)

  // and the lesson tab stays as it was
  expect(page.url()).toBe(lessonAddress)
  await expect(figures(page).first()).toBeVisible()
  await tab.close()
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-image/R3-S8] The student page shows the item with no answer form, against the real backend (${lang})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const text = lang === 'ru' ? 'Ворона на ёлке' : 'A red bus in London'
    const ids: string[] = []
    const seed = await seedStudent(
      page,
      playwright,
      baseURL,
      lessonOf(
        imageItems(
          [{ caption: text, alt: lang === 'ru' ? 'Ворона' : 'A bus' }],
          ids,
        ),
      ),
      { instructionLanguage: lang },
    )
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    const answered = page.waitForResponse((response) =>
      response.url().endsWith(`/api/media/${ids[0]}`),
    )
    await openStudent(page, seed)
    expect((await answered).status()).toBe(200)

    // then the figure shows the loaded image, the caption character by character and the link
    const figure = figures(page).first()
    const img = figure.locator('img')
    await expect(img).toHaveAttribute('src', `/api/media/${ids[0]}`)
    await expect.poll(() => naturalWidth(img)).toBeGreaterThan(0)
    const shown = (await figure.locator('figcaption').textContent())!
    expect([...shown].map((c) => c.codePointAt(0))).toEqual(
      [...text].map((c) => c.codePointAt(0)),
    )
    await expect(openFull(main(page), lang)).toHaveAttribute(
      'href',
      `/api/media/${ids[0]}`,
    )

    // and there is no "Check", no answer field and no result
    await expect(
      main(page).getByRole('button', {
        name: new RegExp(
          `${copy(lang).studentLesson.check}|${copy(lang).studentLesson.send}`,
          'i',
        ),
      }),
    ).toHaveCount(0)
    await expect(main(page).locator('form')).toHaveCount(0)
    await expect(main(page).getByRole('textbox')).toHaveCount(0)
    for (const result of Object.values(copy(lang).studentLesson.result)) {
      await expect(page.getByText(result, { exact: true })).toHaveCount(0)
    }
  })
}

for (const lang of ['en', 'ru'] as const) {
  test(`[web-item-image/R3-S9] The student view fits 360 px, UI language ${lang}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const ids: string[] = []
    const word = 'Ы'.repeat(100)
    const longCaption = `${'Подпись к рисунку '.repeat(10).slice(0, 190)} ${word} конец`
    const longAlt = `${'Длинное описание '.repeat(10)}${word}`
    const seed = await seedStudent(
      page,
      playwright,
      baseURL,
      lessonOf(
        imageItems(
          [
            { caption: 'Portrait page' },
            { caption: 'Wide strip' },
            { caption: longCaption },
            { caption: 'Broken', alt: longAlt },
          ],
          ids,
        ),
      ),
      { instructionLanguage: lang },
    )
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await routeFile(page, ids[0], () => ({ width: 800, height: 1400 }))
    await routeFile(page, ids[1], () => ({ width: 3000, height: 200 }))
    await routeFile(page, ids[2], () => ({ width: 40, height: 30 }))
    await routeFile(page, ids[3], () => 'fail')
    await openStudent(page, seed, 360)

    for (let index = 0; index < 4; index += 1) {
      const figure = figures(page).nth(index)
      await figure.scrollIntoViewIfNeeded()
      if (index < 3) {
        await expect
          .poll(() => naturalWidth(figure.locator('img')))
          .toBeGreaterThan(0)
      } else {
        await expect(main(page).getByRole('alert')).toBeVisible()
      }
    }
    const column = (await figures(page).first().boundingBox())!
    for (let index = 0; index < 3; index += 1) {
      const box = (await figures(page).nth(index).locator('img').boundingBox())!
      expect(box.width, `image ${index}`).toBeLessThanOrEqual(
        column.width + 0.5,
      )
      expect(box.x + box.width, `image ${index}`).toBeLessThanOrEqual(360)
    }
    for (let index = 0; index < 4; index += 1) {
      const area = figures(page).nth(index)
      for (const part of [
        area.locator('figcaption'),
        frameOf(area).locator('p'),
      ]) {
        if ((await part.count()) === 0) continue
        expect(
          await part.evaluate((node) => node.scrollWidth <= node.clientWidth),
          `text ${index}`,
        ).toBe(true)
      }
    }
    const failed = figures(page).nth(3)
    const frameBox = (await frameOf(failed).boundingBox())!
    expect(frameBox.width).toBeLessThanOrEqual(column.width + 0.5)
    const message = main(page).getByRole('alert')
    await expect(message).toHaveText(copy(lang).items.image.loadFailed)
    expect(
      await message.evaluate((node) => node.scrollWidth <= node.clientWidth),
    ).toBe(true)
    const links = openFull(main(page), lang)
    await expect(links).toHaveCount(4)
    for (let index = 0; index < 4; index += 1) {
      const box = (await links.nth(index).boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(360)
    }
    await expectNoSideScroll(page, `${lang} student page at 360`)
  })
}

test('[web-item-image/R3-S10] The link is reached and activated by keyboard with a visible focus ring', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  test.skip(
    browserName === 'webkit',
    'WebKit Tab does not reach links by default',
  )
  const ids: string[] = []
  const seed = await seedStudent(
    page,
    playwright,
    baseURL,
    lessonOf(imageItems([{ caption: 'A red bus' }], ids)),
  )
  await openStudent(page, seed)
  const link = openFull(main(page))
  await expect(link).toBeVisible()

  // when the student tabs to the link
  for (let step = 0; step < 60; step += 1) {
    await page.keyboard.press(tabKey(browserName))
    if (await link.evaluate((node) => node === document.activeElement)) break
  }
  await expect(link).toBeFocused()

  // then it shows the focus ring
  await expect(link).toHaveCSS('outline-style', 'solid')
  expect(
    parseFloat(
      await link.evaluate((node) => getComputedStyle(node).outlineWidth),
    ),
  ).toBeCloseTo(await tokenLength(page, '--border-width-strong'), 1)
  await expect(link).toHaveCSS(
    'outline-color',
    await tokenValue(page, 'outline-color', '--color-focus-ring'),
  )
  expect(
    parseFloat(
      await link.evaluate((node) => getComputedStyle(node).outlineOffset),
    ),
  ).toBeCloseTo(await tokenLength(page, '--focus-offset'), 1)

  // and Enter opens the new tab of R3-S7
  const [tab] = await Promise.all([
    page.waitForEvent('popup'),
    page.keyboard.press('Enter'),
  ])
  await tab.waitForLoadState()
  expect(new URL(tab.url()).pathname).toBe(`/api/media/${ids[0]}`)
  await tab.close()
})

// The "How students see it" box of the editor.
const previewBox = (page: Page, lang: Lang = 'en') =>
  pane(page, lang)
    .getByRole('heading', { name: copy(lang).items.editor.preview.heading })
    .locator('xpath=../..')

test('[web-item-image/R4-S2] The preview box follows the editor and sends no request', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { itemsPath, url } = await setup(page, playwright, baseURL)
  // the draft shows the shared line until its first Save, with no figure
  await openDraft(page, url)
  await expect(
    pane(page).getByText(en.items.draft.preview, { exact: true }),
  ).toBeVisible()
  await expect(pane(page).locator('figure')).toHaveCount(0)

  const mediaId = await uploadPicture(page, 'real.png')
  const created = (await post(page, itemsPath, {
    type: 'image',
    payload: {
      mediaId,
      caption: 'A red bus',
      alt: 'A red double-decker bus',
    },
  })) as { id: string; version: number }

  // a stored item at 1280, with a fake upload and the new file held
  const F9 = '99999999-9999-4999-8999-999999999999'
  await page.route('**/api/teacher/media', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    await route.fulfill({
      status: 201,
      json: { id: F9, kind: 'IMAGE', contentType: 'image/png', sizeBytes: 3 },
    })
  })
  const held = gate()
  await routeFile(page, F9, async () => {
    await held.closed
    return { width: 120, height: 80 }
  })
  await page.goto(`${url}?item=${created.id}`)
  const box = previewBox(page)
  await expect(box.locator('img')).toHaveAttribute(
    'src',
    `/api/media/${mediaId}`,
  )
  await expect(box.locator('figcaption')).toHaveText('A red bus')
  const sent: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (!pathname.startsWith('/api/')) return
    if (request.method() === 'GET' && pathname.startsWith('/api/media/')) return
    // the upload control's own requests: the file and the library limits
    if (
      (request.method() === 'POST' && pathname === '/api/teacher/media') ||
      (request.method() === 'GET' && pathname === '/api/teacher/media/limits')
    )
      return
    sent.push(`${request.method()} ${pathname}`)
  })

  // when the teacher types, changes the alt text and uploads a new image
  await caption(page).click()
  await page.keyboard.press('End')
  await page.keyboard.type(' more')
  await altText(page).fill('A black cab')

  // then the box shows the View over the typed values
  await expect(box.locator('figcaption')).toHaveText('A red bus more')
  await expect(box.locator('img')).toHaveAttribute('alt', 'A black cab')
  await replace(page).click()
  await pane(page).locator('input[type=file]').setInputFiles(pngFile('cab.png'))
  await expect(box.locator('img')).toHaveAttribute('src', `/api/media/${F9}`)
  // the new image has its own placeholder, none is kept from the old one
  await expect(box.locator('svg')).toBeAttached()
  held.open()
  await expect(box.locator('svg')).toHaveCount(0)
  expect(await naturalWidth(box.locator('img'))).toBe(120)

  // and the preview sent no request except the file read (the upload control's own are left out)
  expect(sent).toEqual([])

  // and "Discard" brings the box back to the stored image
  await pane(page)
    .getByRole('button', { name: en.items.editor.discard, exact: true })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: en.items.discard.confirm, exact: true })
    .click()
  await expect(box.locator('img')).toHaveAttribute(
    'src',
    `/api/media/${mediaId}`,
  )
  await expect(box.locator('figcaption')).toHaveText('A red bus')
  await expect(box.locator('img')).toHaveAttribute(
    'alt',
    'A red double-decker bus',
  )

  // and so does "Load saved version" after a change elsewhere
  await caption(page).fill('Mine')
  const elsewhere = await page.request.patch(
    `/api/${itemsPath}/${created.id}`,
    {
      headers: await csrf(page),
      data: {
        payload: { mediaId, caption: 'Elsewhere' },
        version: created.version,
      },
    },
  )
  expect(elsewhere.status()).toBe(200)
  await expect(box.locator('figcaption')).toHaveText('Mine')
  await saveButton(page).click()
  // the button sends nothing while the list is read; the row's new text shows it was
  const load = pane(page).getByRole('button', {
    name: en.items.editor.conflict.load,
    exact: true,
  })
  await expect(outline(page)).toContainText('Elsewhere')
  await load.click()
  // it asks before it drops the typed text
  await page
    .getByRole('dialog')
    .getByRole('button', { name: en.items.discard.confirm, exact: true })
    .click()
  await expect(caption(page)).toHaveValue('Elsewhere')
  await expect(box.locator('figcaption')).toHaveText('Elsewhere')
  await expect(box.locator('img')).toHaveAttribute(
    'src',
    `/api/media/${mediaId}`,
  )
})

test('[web-item-image/R4-S3] The lesson preview page shows the same View, against the real backend', async ({
  page,
  playwright,
  baseURL,
}) => {
  const { itemsPath, url } = await setup(page, playwright, baseURL)
  const mediaId = await uploadPicture(page, 'real.png')
  await post(page, itemsPath, {
    type: 'image',
    payload: { mediaId, caption: 'A red bus', alt: 'A red double-decker bus' },
  })
  await page.goto(`${url}/preview`)
  const figure = figures(page).first()
  const img = figure.locator('img')
  await expect(img).toHaveAttribute('src', `/api/media/${mediaId}`)
  await expect(img).toHaveAttribute('alt', 'A red double-decker bus')
  await expect.poll(() => naturalWidth(img)).toBeGreaterThan(0)
  await expect(figure.locator('figcaption')).toHaveText('A red bus')
  await expect(openFull(main(page))).toHaveAttribute(
    'href',
    `/api/media/${mediaId}`,
  )
  await expect(figure.locator('svg')).toHaveCount(0)
  await expect(
    main(page).getByRole('button', {
      name: new RegExp(
        `${en.studentLesson.check}|${en.studentLesson.send}`,
        'i',
      ),
    }),
  ).toHaveCount(0)
})
