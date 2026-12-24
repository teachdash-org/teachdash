import {
  expect,
  test,
  type FileChooser,
  type Locator,
  type Page,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  installFakeXhr,
  xhrAnswer,
  xhrAnswerText,
  xhrCount,
  xhrFail,
  xhrProgress,
  xhrSent,
} from './fixtures/fakeXhr'
import type { ControlConfig, FixtureConfig } from './fixtures/mediaUpload'
import { mountMediaUpload } from './fixtures/mountMediaUpload'

const LIMITS = {
  image: {
    maxBytes: 10485760,
    types: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  },
  audio: { maxBytes: 31457280, types: ['audio/mpeg', 'audio/mp4'] },
  usedBytes: 125829120,
  quotaBytes: 1073741824,
}

// An object that is not limits stands for a malformed 200.
type Answer = typeof LIMITS | number | 'hold' | object

const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const PNG = Buffer.from(PNG_BASE64, 'base64')
const GIF = Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;', 'binary')

const png = (name = 'photo.png') => ({
  name,
  mimeType: 'image/png',
  buffer: PNG,
})
const mp3 = (name = 'clip.mp3') => ({
  name,
  mimeType: 'audio/mpeg',
  buffer: Buffer.alloc(1000, 1),
})
const pdf = (name = 'doc.pdf') => ({
  name,
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4 test'),
})

const IMAGE: ControlConfig = { kind: 'image', endpoint: 'teacher' }
const AUDIO: ControlConfig = { kind: 'audio', endpoint: 'teacher' }

const RESULT = {
  id: 'm1',
  kind: 'image',
  contentType: 'image/png',
  sizeBytes: 1258291,
}

// The limits request is answered from `answers` in order (the last one repeats): limits,
// a status code, or `hold`, which waits for `release`.
async function routeLimits(page: Page, answers: Answer[] = [LIMITS]) {
  let count = 0
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/api/teacher/media/limits', async (route) => {
    const answer = answers[Math.min(count, answers.length - 1)]
    count += 1
    if (answer === 'hold') {
      await gate
      return route.fulfill({ json: LIMITS })
    }
    if (typeof answer === 'number') {
      return route.fulfill({
        status: answer,
        contentType: 'application/problem+json',
        body: '{}',
      })
    }
    return route.fulfill({ json: answer })
  })
  return { count: () => count, release }
}

async function setup(
  page: Page,
  controls: ControlConfig[],
  options: {
    lang?: 'en' | 'ru'
    extras?: boolean
    limits?: Answer[]
  } = {},
) {
  await installFakeXhr(page)
  const limits = await routeLimits(page, options.limits)
  await mountMediaUpload(page, { lang: options.lang, served: true })
  const config: FixtureConfig = { controls, extras: options.extras }
  await page.evaluate((value) => window.renderFixture(value), config)
  return limits
}

const group = (page: Page, name: string) => page.getByRole('group', { name })
const choose = (control: Locator, name = en.media.upload.choose) =>
  control.getByRole('button', { name })
// The dashed zone is the parent of "Choose file".
const zoneOf = (control: Locator, name = en.media.upload.choose) =>
  choose(control, name).locator('..')
const fileInput = (control: Locator) => control.locator('input[type="file"]')
const cancelButton = (control: Locator) =>
  control.getByRole('button', { name: en.media.upload.cancel })

// Puts the starting point of Tab on the page's top left corner, outside every control.
async function startTabbing(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement).blur())
  await page.mouse.click(1, 1)
}

const log = (page: Page) => page.evaluate(() => window.fixtureLog)

// Holds the decoding of the next image until `releasePreparation` (`createImageBitmap` cannot
// be aborted, so a canceled preparation ends later).
async function holdPreparation(page: Page) {
  await page.evaluate(() => {
    const original = window.createImageBitmap.bind(window)
    const state = window as unknown as { __release?: () => void }
    window.createImageBitmap = ((...args: Parameters<typeof original>) =>
      new Promise((resolve, reject) => {
        state.__release = () => original(...args).then(resolve, reject)
      })) as typeof window.createImageBitmap
  })
}

function releasePreparation(page: Page) {
  return page.evaluate(async () => {
    const state = window as unknown as { __release?: () => void }
    state.__release?.()
    // the preparation ends, then a moment for anything it would wrongly change
    await new Promise((resolve) => setTimeout(resolve, 300))
  })
}

type Payload = {
  files?: Array<{ name: string; mimeType: string; buffer: Buffer }>
  data?: Record<string, string>
}

// A drag or drop event with the payload, dispatched on the element; tells whether the page
// prevented its default.
function fire(target: Locator, type: string, payload: Payload) {
  const files = (payload.files ?? []).map((file) => ({
    name: file.name,
    type: file.mimeType,
    base64: file.buffer.toString('base64'),
  }))
  return target.evaluate(
    (element, args) => {
      const transfer = new DataTransfer()
      for (const file of args.files) {
        const bytes = Uint8Array.from(atob(file.base64), (c) => c.charCodeAt(0))
        transfer.items.add(new File([bytes], file.name, { type: file.type }))
      }
      for (const [key, value] of Object.entries(args.data)) {
        transfer.setData(key, value)
      }
      const event = new DragEvent(args.type, {
        bubbles: true,
        cancelable: true,
        dataTransfer: transfer,
      })
      element.dispatchEvent(event)
      return event.defaultPrevented
    },
    { type, files, data: payload.data ?? {} },
  )
}

// A paste event with a clipboard of the items, dispatched on the element; tells whether the
// page prevented its default.
function paste(
  target: Locator,
  items: Array<
    { text: string } | { name: string; mimeType: string; buffer: Buffer }
  >,
) {
  const clipboard = items.map((item) =>
    'text' in item
      ? { kind: 'text' as const, text: item.text }
      : {
          kind: 'file' as const,
          name: item.name,
          type: item.mimeType,
          base64: item.buffer.toString('base64'),
        },
  )
  return target.evaluate((element, entries) => {
    const transfer = new DataTransfer()
    for (const entry of entries) {
      if (entry.kind === 'text') {
        transfer.setData('text/plain', entry.text)
      } else {
        const bytes = Uint8Array.from(atob(entry.base64), (c) =>
          c.charCodeAt(0),
        )
        transfer.items.add(new File([bytes], entry.name, { type: entry.type }))
      }
    }
    const event = new ClipboardEvent('paste', {
      clipboardData: transfer,
      bubbles: true,
      cancelable: true,
    })
    element.dispatchEvent(event)
    return event.defaultPrevented
  }, clipboard)
}

// macOS WebKit visits buttons only with Option+Tab.
function tabKey(browserName: string) {
  return browserName === 'webkit' && process.platform === 'darwin'
    ? 'Alt+Tab'
    : 'Tab'
}

test.describe('MediaUpload', () => {
  test('[web-media/R1-S1] Choose file opens the picker with the right accept list', async ({
    page,
    browserName,
  }) => {
    // One listener for the whole test: `waitForEvent` turns the chooser interception off and
    // on around each press, and a key press could come before it is on again.
    const choosers: FileChooser[] = []
    page.on('filechooser', (chooser) => choosers.push(chooser))
    let presses = 0
    let fileClicks = () => Promise.resolve(0)
    // Each press opens exactly one picker, of an input without `multiple`.
    const expectOneMorePicker = async () => {
      presses += 1
      await expect.poll(() => choosers.length).toBe(presses)
      // the chooser event can come late, the input's click fires during the press
      expect(await fileClicks()).toBe(presses)
      expect(choosers[presses - 1].isMultiple()).toBe(false)
    }

    // given the image and the audio control and a limits answer
    const held = await setup(page, [IMAGE, AUDIO], { limits: ['hold'] })
    const counter = await page.evaluateHandle(() => {
      const count = { clicks: 0 }
      document.addEventListener(
        'click',
        (event) => {
          const target = event.target
          if (target instanceof HTMLInputElement && target.type === 'file') {
            count.clicks += 1
          }
        },
        true,
      )
      return count
    })
    fileClicks = () => counter.evaluate((count) => count.clicks)
    const image = group(page, en.media.upload.labelImage)
    const audio = group(page, en.media.upload.labelAudio)

    // while the limits request runs, accept is the constants
    await expect(fileInput(image)).toHaveAttribute(
      'accept',
      'image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif',
    )
    await expect(fileInput(audio)).toHaveAttribute(
      'accept',
      'audio/mpeg,audio/mp4,audio/x-m4a,.mp3,.m4a',
    )
    held.release()
    // with the answer, accept is its types plus the extensions
    await expect(fileInput(image)).toHaveAttribute(
      'accept',
      'image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif',
    )
    await expect(fileInput(audio)).toHaveAttribute(
      'accept',
      'audio/mpeg,audio/mp4,.mp3,.m4a',
    )

    // when the person presses "Choose file" with the mouse, Enter and Space
    for (const control of [image, audio]) {
      const button = choose(control)
      await button.click()
      // then each press opens the picker of one input without multiple
      await expectOneMorePicker()
      for (const key of ['Enter', 'Space']) {
        await button.focus()
        await page.keyboard.press(key)
        await expectOneMorePicker()
      }
      await expect(fileInput(control)).toHaveCount(1)
      await expect(fileInput(control)).not.toHaveAttribute('multiple')
    }
    // two controls, three presses each
    expect(choosers).toHaveLength(6)
    expect(await fileClicks()).toBe(6)

    // and "Choose file" is the only tab stop of an idle control
    await startTabbing(page)
    await page.keyboard.press(tabKey(browserName))
    await expect(choose(image)).toBeFocused()
    await page.keyboard.press(tabKey(browserName))
    await expect(image.locator(':focus')).toHaveCount(0)
    await expect(choose(audio)).toBeFocused()
  })

  test('[web-media/R1-S1] The accept list stays the constants after a failed limits request', async ({
    page,
  }) => {
    await setup(page, [IMAGE], { limits: [500] })
    await expect(
      group(page, en.media.upload.labelImage).getByText(
        'JPEG, PNG, WebP or GIF.',
        { exact: true },
      ),
    ).toBeVisible()
    await expect(
      fileInput(group(page, en.media.upload.labelImage)),
    ).toHaveAttribute(
      'accept',
      'image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif',
    )
  })

  test('[web-media/R1-S2] A picked file is taken like a dropped or pasted one', async ({
    page,
  }) => {
    await setup(page, [IMAGE])
    const control = group(page, en.media.upload.labelImage)
    const sent = []

    // when a PNG is picked, in a second run dropped, in a third pasted
    await fileInput(control).setInputFiles(png())
    await expect(control.getByText('photo.png', { exact: true })).toBeVisible()
    await expect(control.getByRole('progressbar')).toBeVisible()
    sent.push(await xhrSent(page, 0))
    await cancelButton(control).click()

    await zoneOf(control).drop({ files: png() })
    await expect(control.getByText('photo.png', { exact: true })).toBeVisible()
    await expect(control.getByRole('progressbar')).toBeVisible()
    sent.push(await xhrSent(page, 1))
    await cancelButton(control).click()

    await paste(zoneOf(control), [png()])
    await expect(control.getByText('photo.png', { exact: true })).toBeVisible()
    await expect(control.getByRole('progressbar')).toBeVisible()
    sent.push(await xhrSent(page, 2))

    // then the same request is sent each time
    expect(sent[0]).toMatchObject({
      method: 'POST',
      url: '/api/teacher/media',
      fileType: 'image/png',
    })
    expect(sent[1]).toEqual(sent[0])
    expect(sent[2]).toEqual(sent[0])
  })

  test('[web-media/R1-S3] A file dragged over the zone shows the highlighted state', async ({
    page,
  }) => {
    await setup(page, [IMAGE, AUDIO])
    for (const label of [
      en.media.upload.labelImage,
      en.media.upload.labelAudio,
    ]) {
      const control = group(page, label)
      const zone = zoneOf(control)
      const button = choose(control)
      const before = await zone.boundingBox()
      const textBefore = await control.getByText(/drop/).boundingBox()

      // when a drag that holds files enters the zone, then the button inside it
      await fire(zone, 'dragenter', { files: [png()] })
      // then the zone shows a 2 px solid accent edge and a changed fill
      await expect(zone).toHaveCSS('border-top-width', '2px')
      await expect(zone).toHaveCSS('border-top-style', 'solid')
      await expect(zone).toHaveCSS('border-top-color', 'rgb(21, 87, 112)')
      await expect(zone).toHaveCSS('background-color', 'rgb(217, 235, 244)')
      await fire(button, 'dragenter', { files: [png()] })
      await fire(zone, 'dragleave', { files: [png()] })
      // and it stays through the child, with no change of size or text position
      await expect(zone).toHaveCSS('border-top-style', 'solid')
      expect(await zone.boundingBox()).toEqual(before)
      expect(await control.getByText(/drop/).boundingBox()).toEqual(textBefore)

      // when the drag leaves, the zone is as before
      await fire(button, 'dragleave', { files: [png()] })
      await expect(zone).toHaveCSS('border-top-style', 'dashed')

      // and a drag that holds only text shows no highlight
      await fire(zone, 'dragenter', { data: { 'text/plain': 'hello' } })
      await expect(zone).toHaveCSS('border-top-style', 'dashed')
      await fire(zone, 'dragleave', { data: { 'text/plain': 'hello' } })

      // and a drop ends the highlight
      await fire(zone, 'dragenter', { files: [png()] })
      await expect(zone).toHaveCSS('border-top-style', 'solid')
      await fire(zone, 'drop', { data: { 'text/plain': 'x' } })
      await expect(zone).toHaveCSS('border-top-style', 'dashed')
    }
  })

  test('[web-media/R1-S3] A drag that enters during an upload leaves the next highlight working', async ({
    page,
  }) => {
    await setup(page, [IMAGE])
    const control = group(page, en.media.upload.labelImage)
    const zone = zoneOf(control)
    await fileInput(control).setInputFiles(png())
    await expect.poll(() => xhrCount(page)).toBe(1)

    // when a drag enters the zone while busy, then the upload ends and the drag leaves
    await fire(zone, 'dragenter', { files: [png()] })
    await expect(zone).toHaveCSS('border-top-style', 'dashed')
    await xhrAnswer(page, 0, 201, RESULT)
    await expect(control.getByText(/Uploaded: /)).toBeVisible()
    await fire(zone, 'dragleave', { files: [png()] })

    // then the next drag shows the highlight and ends it
    await fire(zone, 'dragenter', { files: [png()] })
    await expect(zone).toHaveCSS('border-top-style', 'solid')
    await fire(zone, 'dragleave', { files: [png()] })
    await expect(zone).toHaveCSS('border-top-style', 'dashed')
  })

  test('[web-media/R1-S4] A drop is taken inside the zone only', async ({
    page,
  }) => {
    await setup(page, [IMAGE, AUDIO], { extras: true })
    const image = group(page, en.media.upload.labelImage)
    const audio = group(page, en.media.upload.labelAudio)
    const outside = page.getByText('Text outside the zone')

    // when a file is dropped on the zone, the file is taken
    await zoneOf(image).drop({ files: png() })
    await expect(image.getByText('photo.png', { exact: true })).toBeVisible()
    await cancelButton(image).click()
    // and its dragover and drop are default-prevented, also with no file
    expect(await fire(zoneOf(image), 'dragover', { files: [png()] })).toBe(true)
    expect(
      await fire(zoneOf(image), 'dragover', { data: { 'text/plain': 'a' } }),
    ).toBe(true)
    expect(
      await fire(zoneOf(image), 'drop', { data: { 'text/plain': 'a' } }),
    ).toBe(true)

    // when a file is dropped outside the zone, the control does not take it
    expect(await fire(outside, 'dragover', { files: [png()] })).toBe(false)
    expect(await fire(outside, 'drop', { files: [png()] })).toBe(false)
    await expect(cancelButton(image)).toHaveCount(0)
    expect(await xhrCount(page)).toBe(1)

    // and a drop on the audio zone is taken the same way
    await zoneOf(audio).drop({ files: mp3() })
    await expect(audio.getByText('clip.mp3', { exact: true })).toBeVisible()
    expect(await xhrCount(page)).toBe(2)
    await cancelButton(audio).click()
    expect(
      await fire(zoneOf(audio), 'dragover', { data: { 'text/plain': 'a' } }),
    ).toBe(true)
  })

  for (const lang of ['en', 'ru'] as const) {
    test(`[web-media/R1-S5] Several files give the first and a notice (${lang})`, async ({
      page,
    }) => {
      const text = lang === 'en' ? en.media.upload : ru.media.upload
      await setup(page, [IMAGE, AUDIO], { lang })
      const image = group(page, text.labelImage)
      const audio = group(page, text.labelAudio)

      // when three files are dropped on the image zone
      await zoneOf(image, text.choose).drop({
        files: [png('a.png'), png('b.png'), png('c.png')],
      })
      // then only the first is taken and the notice shows
      await expect(image.getByText('a.png', { exact: true })).toBeVisible()
      await expect(image.getByText(text.oneFile)).toBeVisible()
      expect(await xhrCount(page)).toBe(1)
      await image.getByRole('button', { name: text.cancel }).click()

      // and a clipboard with three image files gives the first and the notice
      await paste(zoneOf(image, text.choose), [
        png('p1.png'),
        png('p2.png'),
        png('p3.png'),
      ])
      await expect(image.getByText('p1.png', { exact: true })).toBeVisible()
      await expect(image.getByText(text.oneFile)).toBeVisible()
      await image.getByRole('button', { name: text.cancel }).click()

      // and the audio control gives the first of three dropped files
      await zoneOf(audio, text.choose).drop({
        files: [mp3('one.mp3'), mp3('two.mp3'), mp3('three.mp3')],
      })
      await expect(audio.getByText('one.mp3', { exact: true })).toBeVisible()
      await expect(audio.getByText(text.oneFile)).toBeVisible()
      await audio.getByRole('button', { name: text.cancel }).click()

      // and the notice stays only until the next pick: one file clears it
      await fileInput(audio).setInputFiles(mp3('solo.mp3'))
      await expect(audio.getByText('solo.mp3', { exact: true })).toBeVisible()
      await expect(audio.getByText(text.oneFile)).toHaveCount(0)
    })
  }

  test('[web-media/R1-S6] A drop or paste with no file is ignored', async ({
    page,
  }) => {
    await setup(page, [IMAGE])
    const control = group(page, en.media.upload.labelImage)
    const zone = zoneOf(control)
    await expect(control.getByText(/^Library/)).toBeVisible()
    const before = await control.innerText()

    // when text, a link and a pasted text arrive
    const textDrop = await fire(zone, 'drop', {
      data: { 'text/plain': 'hello' },
    })
    const textOver = await fire(zone, 'dragover', {
      data: { 'text/plain': 'hello' },
    })
    const linkDrop = await fire(zone, 'drop', {
      data: {
        'text/uri-list': 'https://example.com/',
        'text/plain': 'https://example.com/',
      },
    })
    const linkOver = await fire(zone, 'dragover', {
      data: { 'text/uri-list': 'https://example.com/' },
    })
    const pasted = await paste(zone, [{ text: 'hello' }])

    // then nothing starts, nothing shows and nothing changes
    expect(await xhrCount(page)).toBe(0)
    await expect(control.getByRole('alert')).toHaveCount(0)
    await expect(control.getByRole('progressbar')).toHaveCount(0)
    expect(await control.innerText()).toBe(before)
    // and the drag and drop events are prevented, so the page is not left
    expect([textDrop, textOver, linkDrop, linkOver]).toEqual([
      true,
      true,
      true,
      true,
    ])
    // and the paste is not
    expect(pasted).toBe(false)
  })

  test('[web-media/R1-S7] An image pasted into the control is taken', async ({
    page,
  }) => {
    await setup(page, [IMAGE, AUDIO])
    const control = group(page, en.media.upload.labelImage)
    const zone = zoneOf(control)
    const text = { text: 'some text' }

    // with focus on "Choose file": a text and a PNG named image.png, the first image is taken
    await choose(control).focus()
    expect(await paste(choose(control), [text, png('image.png')])).toBe(true)
    await expect(control.getByText('image.png', { exact: true })).toBeVisible()
    await cancelButton(control).click()

    // a PNG with an empty name is called screenshot.png
    expect(await paste(choose(control), [png('')])).toBe(true)
    await expect(
      control.getByText('screenshot.png', { exact: true }),
    ).toBeVisible()
    await cancelButton(control).click()

    // a PNG with no type and a .png name is taken
    expect(
      await paste(choose(control), [{ ...png('plain.png'), mimeType: '' }]),
    ).toBe(true)
    await expect(control.getByText('plain.png', { exact: true })).toBeVisible()
    await cancelButton(control).click()

    // a paste of text only, and of a PDF only, is not prevented and starts nothing
    expect(await paste(choose(control), [text])).toBe(false)
    expect(await paste(choose(control), [pdf()])).toBe(false)
    expect(await xhrCount(page)).toBe(3)
    await expect(control.getByRole('alert')).toHaveCount(0)

    // after a click on the empty part of the zone, which has tabindex -1, a paste there is taken
    await expect(zone).toHaveAttribute('tabindex', '-1')
    await zone.click({ position: { x: 4, y: 4 } })
    await expect(zone).toBeFocused()
    expect(await paste(page.locator('*:focus'), [png('clicked.png')])).toBe(
      true,
    )
    await expect(
      control.getByText('clicked.png', { exact: true }),
    ).toBeVisible()
    await cancelButton(control).click()

    // the audio control takes no paste, shows no paste text and its zone has no tabindex
    const audio = group(page, en.media.upload.labelAudio)
    expect(await paste(choose(audio), [png('nope.png')])).toBe(false)
    await expect(audio.getByText('nope.png')).toHaveCount(0)
    await expect(audio.getByText(/paste/i)).toHaveCount(0)
    await expect(zoneOf(audio)).not.toHaveAttribute('tabindex')
    expect(await xhrCount(page)).toBe(4)
  })

  test('[web-media/R1-S8] A page-wide paste works only when the host asks for it', async ({
    page,
  }) => {
    await setup(
      page,
      [
        { ...IMAGE, pageWidePaste: true, label: 'Page paste' },
        { ...IMAGE, label: 'Local paste' },
      ],
      { extras: true },
    )
    const wide = group(page, 'Page paste')
    const local = group(page, 'Local paste')

    // when a PNG is pasted with focus on <body> and on a link, the page-wide control takes it
    expect(await paste(page.locator('body'), [png('body.png')])).toBe(true)
    await expect(wide.getByText('body.png', { exact: true })).toBeVisible()
    await expect(local.getByText('body.png')).toHaveCount(0)
    await cancelButton(wide).click()
    expect(
      await paste(page.getByRole('link', { name: 'A link' }), [
        png('link.png'),
      ]),
    ).toBe(true)
    await expect(wide.getByText('link.png', { exact: true })).toBeVisible()
    await cancelButton(wide).click()

    // in the text input and in the editable element it takes nothing and does not prevent
    expect(
      await paste(page.getByLabel('Other field'), [png('field.png')]),
    ).toBe(false)
    expect(
      await paste(page.getByLabel('Editable'), [png('editable.png')]),
    ).toBe(false)
    await expect(cancelButton(wide)).toHaveCount(0)
    await expect(cancelButton(local)).toHaveCount(0)
    expect(await xhrCount(page)).toBe(2)

    // the control without the option takes a paste only inside it, and the other never both
    expect(await paste(choose(local), [png('local.png')])).toBe(true)
    await expect(local.getByText('local.png', { exact: true })).toBeVisible()
    await expect(wide.getByText('local.png')).toHaveCount(0)
    await expect(cancelButton(wide)).toHaveCount(0)
    expect(await xhrCount(page)).toBe(3)
  })

  test('[web-media/R1-S11] The control fits 360 px', async ({ page }) => {
    // given the image control in Russian at 360 px
    await page.setViewportSize({ width: 360, height: 800 })
    const longName = `${'a'.repeat(76)}.png`
    await setup(page, [IMAGE], { lang: 'ru' })
    const control = group(page, ru.media.upload.labelImage)
    const noScroll = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      )
    const untruncated = (locator: Locator) =>
      locator.evaluate((element) => element.scrollWidth <= element.clientWidth)

    // when it is idle, the hint wraps under the button and the control is full width
    await expect(control.getByText(ru.media.upload.hintImage)).toBeVisible()
    const button = await choose(control, ru.media.upload.choose).boundingBox()
    const hint = await control
      .getByText(ru.media.upload.hintImage)
      .boundingBox()
    expect(hint!.y).toBeGreaterThanOrEqual(button!.y + button!.height)
    const box = await control.boundingBox()
    const viewport = page.viewportSize()!.width
    expect(box!.width).toBeGreaterThanOrEqual(viewport - 32)
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport)
    expect(await noScroll()).toBe(true)

    // while uploading a file with an 80-character name, nothing is cut or overflows
    await fileInput(control).setInputFiles(png(longName))
    const name = control.getByText(longName, { exact: true })
    await expect(name).toBeVisible()
    expect(await untruncated(name)).toBe(true)
    expect(await noScroll()).toBe(true)
    const cancel = control.getByRole('button', { name: ru.media.upload.cancel })
    const cancelBox = await cancel.boundingBox()
    expect(cancelBox!.x + cancelBox!.width).toBeLessThanOrEqual(viewport)
    await cancel.click()

    // and an error wraps inside the control
    await fileInput(control).setInputFiles(pdf(longName))
    const alert = control.getByRole('alert')
    await expect(alert).toHaveText(ru.media.upload.errorUnsupportedImage)
    expect(await untruncated(alert)).toBe(true)
    expect(await noScroll()).toBe(true)
  })

  test('[web-media/R1-S12] A dropped file of another type is refused like a picked one', async ({
    page,
  }) => {
    await setup(page, [IMAGE])
    const control = group(page, en.media.upload.labelImage)

    // when a PDF is dropped on the zone, the drop is prevented and the alert shows
    expect(await fire(zoneOf(control), 'drop', { files: [pdf()] })).toBe(true)
    await expect(control.getByRole('alert')).toHaveText(
      en.media.upload.errorUnsupportedImage,
    )
    // and nothing is sent
    expect(await xhrCount(page)).toBe(0)

    // when a PDF is pasted, it is ignored and not prevented
    await fileInput(control).setInputFiles(png())
    await cancelButton(control).click()
    await expect(control.getByRole('alert')).toHaveCount(0)
    expect(await paste(choose(control), [pdf()])).toBe(false)
    await expect(control.getByRole('alert')).toHaveCount(0)
    await expect(cancelButton(control)).toHaveCount(0)
    expect(await xhrCount(page)).toBe(1)
  })

  test('[web-media/R1-S13] A drop or paste while busy is ignored', async ({
    page,
  }) => {
    await setup(page, [IMAGE])
    const control = group(page, en.media.upload.labelImage)
    const zone = zoneOf(control)

    const ignoredWhileBusy = async (first: Locator) => {
      // when a PNG is dropped, pasted and a text dropped
      const second = png('second.png')
      expect(await fire(zone, 'drop', { files: [second] })).toBe(true)
      await paste(zone, [second])
      expect(await fire(zone, 'drop', { data: { 'text/plain': 'x' } })).toBe(
        true,
      )
      // then no second file is taken and the first stays
      await expect(first).toBeVisible()
      await expect(control.getByText('second.png')).toHaveCount(0)
      await expect(control.getByText(en.media.upload.oneFile)).toHaveCount(0)
    }

    // with the upload held
    await fileInput(control).setInputFiles(png())
    await expect(control.getByRole('progressbar')).toBeVisible()
    await ignoredWhileBusy(control.getByText('photo.png', { exact: true }))
    expect(await xhrCount(page)).toBe(1)
    await cancelButton(control).click()

    // and while an image is prepared
    await holdPreparation(page)
    await fileInput(control).setInputFiles(png('prep.png'))
    await expect(control.getByText('Preparing prep.png…')).toBeVisible()
    await ignoredWhileBusy(control.getByText('Preparing prep.png…'))
    expect(await xhrCount(page)).toBe(1)
  })

  for (const lang of ['en', 'ru'] as const) {
    test(`[web-media/R1-S14] The student endpoint has its own format lists (${lang})`, async ({
      page,
    }) => {
      const text = lang === 'en' ? en.media.upload : ru.media.upload
      const limits = await setup(
        page,
        [
          { kind: 'image', endpoint: 'student' },
          { kind: 'audio', endpoint: 'student' },
        ],
        { lang },
      )
      const image = group(page, text.labelImage)
      const audio = group(page, text.labelAudio)

      // then the accept lists and the texts are the student lists
      await expect(fileInput(image)).toHaveAttribute(
        'accept',
        'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp',
      )
      await expect(fileInput(audio)).toHaveAttribute(
        'accept',
        'audio/webm,audio/mp4,.webm,.mp4',
      )
      const formatsImage =
        lang === 'en' ? 'JPEG, PNG or WebP.' : 'JPEG, PNG или WebP.'
      const formatsAudio = lang === 'en' ? 'WebM or MP4.' : 'WebM или MP4.'
      await expect(image.getByText(formatsImage, { exact: true })).toBeVisible()
      await expect(audio.getByText(formatsAudio, { exact: true })).toBeVisible()

      // and no size, no library line and no limits request
      await expect(image.getByText(/MB|МБ/)).toHaveCount(0)
      await expect(page.getByText(/Library|Библиотека/)).toHaveCount(0)
      expect(limits.count()).toBe(0)

      // when a GIF is picked on the image control, it is refused with no request
      await fileInput(image).setInputFiles({
        name: 'anim.gif',
        mimeType: 'image/gif',
        buffer: GIF,
      })
      await expect(image.getByRole('alert')).toHaveText(
        text.errorUnsupportedImageStudent,
      )
      expect(await xhrCount(page)).toBe(0)

      // and a 415 on the student audio control reads the student audio text
      await fileInput(audio).setInputFiles(mp3('clip.mp4'))
      await expect.poll(() => xhrCount(page)).toBe(1)
      await xhrAnswer(page, 0, 415, { code: 'UNSUPPORTED_FILE_TYPE' }, PROBLEM)
      await expect(audio.getByRole('alert')).toHaveText(
        text.errorUnsupportedAudioStudent,
      )
    })
  }

  test('[web-media/R2-S7] A picked file shows its name and a progress bar with percent', async ({
    page,
  }) => {
    await setup(page, [IMAGE], { extras: true })
    const control = group(page, en.media.upload.labelImage)

    // when a PNG is picked with focus on "Choose file"
    await choose(control).focus()
    await fileInput(control).setInputFiles(png())
    await expect(control.getByRole('progressbar')).toBeVisible()
    await expect.poll(() => xhrCount(page)).toBe(1)
    await xhrProgress(page, 0, 420, 1000)

    // then the name, the bar named after it at 42 of 100, the percent and "Cancel" show
    await expect(control.getByText('photo.png', { exact: true })).toBeVisible()
    const bar = control.getByRole('progressbar', {
      name: 'Upload progress: photo.png',
    })
    await expect(bar).toHaveAttribute('value', '42')
    await expect(bar).toHaveAttribute('max', '100')
    await expect(control.getByText('42%')).toBeVisible()
    await expect(cancelButton(control)).toBeVisible()
    // and "Choose file" is dimmed and natively disabled
    await expect(choose(control)).toBeDisabled()
    await expect(choose(control)).toHaveCSS('opacity', '0.6')
    // and focus moved to "Cancel"
    await expect(cancelButton(control)).toBeFocused()
    // and the host was told it is busy
    expect((await log(page)).busy).toEqual([{ index: 0, busy: true }])
    await cancelButton(control).click()

    // when focus was on another control, it did not move
    await page.getByLabel('Other field').focus()
    await fileInput(control).setInputFiles(png('other.png'))
    await expect(control.getByRole('progressbar')).toBeVisible()
    await expect(page.getByLabel('Other field')).toBeFocused()
    await expect.poll(() => xhrCount(page)).toBe(2)
    await xhrProgress(page, 1, 100, 1000)
    await cancelButton(control).click()
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    await expect(page.locator('body')).toBeFocused()

    // when focus was on <body>, it did not move either
    await fileInput(control).setInputFiles(png('body.png'))
    await expect(control.getByRole('progressbar')).toBeVisible()
    await expect(cancelButton(control)).not.toBeFocused()
    await cancelButton(control).click()

    // while an image is prepared the bar shows 0% and the preparing line
    await holdPreparation(page)
    await fileInput(control).setInputFiles(png())
    await expect(control.getByText('Preparing photo.png…')).toBeVisible()
    await expect(
      control.getByRole('progressbar', { name: 'Upload progress: photo.png' }),
    ).toHaveAttribute('value', '0')
    await expect(control.getByText('0%')).toBeVisible()
  })

  test('[web-media/R2-S8] Cancel aborts the upload', async ({
    page,
    browserName,
  }) => {
    await setup(page, [IMAGE])
    const control = group(page, en.media.upload.labelImage)

    for (const key of ['Enter', 'Space', 'click'] as const) {
      const index = await xhrCount(page)
      await fileInput(control).setInputFiles(png())
      await expect(control.getByRole('progressbar')).toBeVisible()
      await expect.poll(() => xhrCount(page)).toBe(index + 1)

      // while the upload runs "Cancel" is the only tab stop of the control
      await startTabbing(page)
      await page.keyboard.press(tabKey(browserName))
      await expect(cancelButton(control)).toBeFocused()
      await page.keyboard.press(tabKey(browserName))
      await expect(control.locator(':focus')).toHaveCount(0)
      await cancelButton(control).focus()

      // when the person presses "Cancel"
      if (key === 'click') {
        await cancelButton(control).click()
      } else {
        await page.keyboard.press(key)
      }

      // then the request is aborted and the rows are gone
      expect((await xhrSent(page, index)).aborted).toBe(true)
      await expect(control.getByRole('progressbar')).toHaveCount(0)
      await expect(control.getByText('photo.png')).toHaveCount(0)
      // and a neutral status shows, with no error
      await expect(
        control
          .getByRole('status')
          .filter({ hasText: en.media.upload.canceled }),
      ).toBeVisible()
      await expect(control.getByRole('alert')).toHaveCount(0)
      await expect(choose(control)).toBeEnabled()
    }
    const calls = await log(page)
    expect(calls.uploaded).toEqual([])
    expect(calls.busy).toEqual([
      { index: 0, busy: true },
      { index: 0, busy: false },
      { index: 0, busy: true },
      { index: 0, busy: false },
      { index: 0, busy: true },
      { index: 0, busy: false },
    ])
  })

  test('[web-media/R2-S9] On success the result goes to the host', async ({
    page,
  }) => {
    // given the teacher image control and a second limits answer
    const limits = await setup(page, [IMAGE], {
      limits: [LIMITS, { ...LIMITS, usedBytes: 127139411 }],
    })
    const control = group(page, en.media.upload.labelImage)
    await expect(control.getByText('Library: 120 MB of 1 GB')).toBeVisible()

    // when the upload ends with 201
    await fileInput(control).setInputFiles(png())
    await expect(control.getByRole('progressbar')).toBeVisible()
    await expect.poll(() => xhrCount(page)).toBe(1)
    await xhrAnswer(page, 0, 201, RESULT)

    // then the host got exactly the result once and was told it is idle
    await expect(
      control.getByText('Uploaded: photo.png, 1.2 MB.'),
    ).toBeVisible()
    expect(await log(page)).toEqual({
      uploaded: [{ index: 0, media: RESULT }],
      busy: [
        { index: 0, busy: true },
        { index: 0, busy: false },
      ],
    })
    // and "Choose file" is enabled with its label unchanged
    await expect(choose(control)).toBeEnabled()
    // and the limits were asked again and the library line shows the new used size
    await expect(control.getByText('Library: 121.2 MB of 1 GB')).toBeVisible()
    expect(limits.count()).toBe(2)
  })

  test('[web-media/R2-S9] The student endpoint makes no limits request', async ({
    page,
  }) => {
    const limits = await setup(page, [{ kind: 'image', endpoint: 'student' }])
    const control = group(page, en.media.upload.labelImage)
    await fileInput(control).setInputFiles(png())
    await expect.poll(() => xhrCount(page)).toBe(1)
    expect((await xhrSent(page, 0)).url).toBe('/api/student/media')
    await xhrAnswer(page, 0, 201, RESULT)
    await expect(
      control.getByText('Uploaded: photo.png, 1.2 MB.'),
    ).toBeVisible()
    expect(limits.count()).toBe(0)
  })

  test('[web-media/R2-S10] Focus returns to the button only when it would otherwise be lost', async ({
    page,
  }) => {
    await setup(page, [{ ...IMAGE, pageWidePaste: true }], { extras: true })
    const control = group(page, en.media.upload.labelImage)
    const ends = [
      async () => xhrAnswer(page, (await xhrCount(page)) - 1, 201, RESULT),
      // a script click leaves focus where it is, as a keyboard-free press elsewhere would
      async () =>
        cancelButton(control).evaluate((button) =>
          (button as HTMLElement).click(),
        ),
      async () => xhrAnswer(page, (await xhrCount(page)) - 1, 500, {}),
    ]

    // a pick, and the wait for its request to be held
    const begin = async (pick: () => Promise<unknown>) => {
      const before = await xhrCount(page)
      await pick()
      await expect.poll(() => xhrCount(page)).toBe(before + 1)
    }

    for (const end of ends) {
      // with focus on "Choose file", then on "Cancel", the end puts it on "Choose file"
      await choose(control).focus()
      await begin(() => fileInput(control).setInputFiles(png()))
      await expect(cancelButton(control)).toBeFocused()
      await end()
      await expect(choose(control)).toBeFocused()

      // with focus on <body> after a page-wide paste, it stays there and moves at the end
      await page.evaluate(() => (document.activeElement as HTMLElement).blur())
      await begin(() => paste(page.locator('body'), [png()]))
      await expect(cancelButton(control)).toBeVisible()
      await expect(page.locator('body')).toBeFocused()
      await end()
      await expect(choose(control)).toBeFocused()

      // with focus moved to a text field outside, it stays there
      await choose(control).focus()
      await begin(() => fileInput(control).setInputFiles(png()))
      await expect(cancelButton(control)).toBeVisible()
      await page.getByLabel('Other field').focus()
      await end()
      await expect(choose(control)).toBeEnabled()
      await expect(page.getByLabel('Other field')).toBeFocused()
    }
  })

  test('[web-media/R2-S10] Focus moved while an image is prepared is not pulled back', async ({
    page,
  }) => {
    await setup(page, [IMAGE], { extras: true })
    const control = group(page, en.media.upload.labelImage)
    await holdPreparation(page)
    await choose(control).focus()
    await fileInput(control).setInputFiles(png())
    await expect(cancelButton(control)).toBeFocused()

    // when the person moves to a text field and the upload then starts
    await page.getByLabel('Other field').focus()
    await releasePreparation(page)
    await expect.poll(() => xhrCount(page)).toBe(1)

    // then focus stays there, not back on "Cancel"
    await expect(page.getByLabel('Other field')).toBeFocused()
  })

  test('[web-media/R2-S11] Progress and results are announced without the percent', async ({
    page,
  }) => {
    await setup(page, [IMAGE])
    const control = group(page, en.media.upload.labelImage)
    // the status regions exist before their text changes: notice, result, start
    const regions = control.locator('[role="status"]')
    await expect(regions).toHaveCount(3)
    const result = (await regions.nth(1).elementHandle())!
    const start = (await regions.nth(2).elementHandle())!
    expect(await start.textContent()).toBe('')

    // when a file is taken and the upload runs
    await fileInput(control).setInputFiles(png())
    await expect(control.getByRole('progressbar')).toBeVisible()
    await expect.poll(() => xhrCount(page)).toBe(1)
    // then the start is announced by that same region
    expect(await start.textContent()).toBe('Uploading photo.png…')
    for (const [loaded, percent] of [
      [0, '0%'],
      [420, '42%'],
      [1000, '100%'],
    ] as const) {
      await xhrProgress(page, 0, loaded, 1000)
      // and the percent text is hidden from assistive technology
      await expect(control.getByText(percent)).toHaveAttribute(
        'aria-hidden',
        'true',
      )
    }
    // and the progress regions stay quiet
    expect(await start.textContent()).toBe('Uploading photo.png…')

    // when it ends, the result is written to the region that was already there
    await xhrAnswer(page, 0, 201, RESULT)
    await expect(
      control.getByText('Uploaded: photo.png, 1.2 MB.'),
    ).toBeVisible()
    expect(await result.textContent()).toMatch(
      /^Uploaded: photo\.png, 1\.2\sMB\.$/,
    )
    expect(await start.textContent()).toBe('')

    // and a cancel is announced the same way
    await fileInput(control).setInputFiles(png())
    await cancelButton(control).click()
    expect(await result.textContent()).toBe('Upload canceled.')

    // and an error is an alert
    await fileInput(control).setInputFiles(pdf())
    await expect(control.getByRole('alert')).toBeVisible()
  })

  test('[web-media/R2-S12] Cancel while an image is prepared sends nothing', async ({
    page,
  }) => {
    await setup(page, [IMAGE])
    const control = group(page, en.media.upload.labelImage)
    await holdPreparation(page)
    await fileInput(control).setInputFiles(png())
    await expect(control.getByText('Preparing photo.png…')).toBeVisible()

    // when the person presses "Cancel", the canceled status shows at once
    await cancelButton(control).click()
    await expect(
      control.getByRole('status').filter({ hasText: en.media.upload.canceled }),
    ).toBeVisible()
    expect((await log(page)).busy).toEqual([
      { index: 0, busy: true },
      { index: 0, busy: false },
    ])

    // and when the preparation ends, nothing changes and no request is sent
    await releasePreparation(page)
    expect(await xhrCount(page)).toBe(0)
    await expect(control.getByRole('alert')).toHaveCount(0)
    await expect(control.getByRole('progressbar')).toHaveCount(0)
    await expect(
      control.getByRole('status').filter({ hasText: en.media.upload.canceled }),
    ).toBeVisible()
    const calls = await log(page)
    expect(calls.uploaded).toEqual([])
    expect(calls.busy).toHaveLength(2)
  })

  test('[web-media/R2-S13] Unmounting the control during an upload aborts it', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.on('pageerror', (error) => errors.push(error.message))
    await setup(page, [AUDIO])
    const control = group(page, en.media.upload.labelAudio)
    await fileInput(control).setInputFiles(mp3())
    await expect(control.getByRole('progressbar')).toBeVisible()

    // when the host unmounts the control
    await page.evaluate(() => window.renderFixture({ controls: [] }))
    // then the request is aborted
    await expect.poll(async () => (await xhrSent(page, 0)).aborted).toBe(true)
    // and its end later calls nothing and logs nothing
    await xhrAnswer(page, 0, 201, { ...RESULT, kind: 'audio' })
    await page.waitForTimeout(200)
    const calls = await log(page)
    expect(calls.uploaded).toEqual([])
    expect(calls.busy).toEqual([{ index: 0, busy: true }])
    expect(errors).toEqual([])
  })

  test('[web-media/R2-S14] The late end of an aborted upload does not touch a new file', async ({
    page,
  }) => {
    await setup(page, [AUDIO])
    const control = group(page, en.media.upload.labelAudio)

    for (const [late, names] of [
      ['success', ['a.mp3', 'b.mp3']],
      ['failure', ['c.mp3', 'd.mp3']],
    ] as const) {
      const first = await xhrCount(page)
      // given a.mp3 canceled while its request ends only later, and b.mp3 picked meanwhile
      await fileInput(control).setInputFiles(mp3(names[0]))
      await expect.poll(() => xhrCount(page)).toBe(first + 1)
      await cancelButton(control).click()
      await fileInput(control).setInputFiles(mp3(names[1]))
      await expect.poll(() => xhrCount(page)).toBe(first + 2)
      await xhrProgress(page, first + 1, 300, 1000)
      await expect(control.getByText('30%')).toBeVisible()

      // when the request of a.mp3 ends late
      if (late === 'success') {
        await xhrAnswer(page, first, 201, { ...RESULT, id: 'late' })
      } else {
        await xhrFail(page, first)
      }
      await page.waitForTimeout(200)

      // then b.mp3 and its progress stay and nothing of a.mp3 shows
      await expect(control.getByText(names[1], { exact: true })).toBeVisible()
      await expect(control.getByText('30%')).toBeVisible()
      await expect(control.getByRole('alert')).toHaveCount(0)
      await expect(control.getByText(/Uploaded/)).toHaveCount(0)
      await expect(control.getByText(en.media.upload.canceled)).toHaveCount(0)
      expect((await log(page)).uploaded.map((u) => u.media.id)).not.toContain(
        'late',
      )

      // and b.mp3 ends on its own result
      await xhrAnswer(page, first + 1, 201, { ...RESULT, id: names[1] })
      await expect(control.getByText(/Uploaded: /)).toContainText(names[1])
    }
    expect((await log(page)).uploaded.map((u) => u.media.id)).toEqual([
      'b.mp3',
      'd.mp3',
    ])
  })

  test('[web-media/R4-S10] The control shows and checks the resized file', async ({
    page,
  }) => {
    await setup(page, [IMAGE])
    const control = group(page, en.media.upload.labelImage)
    // a large JPEG drawn in the page
    const picked = await page.evaluate(async () => {
      const canvas = document.createElement('canvas')
      canvas.width = 3000
      canvas.height = 2000
      const context = canvas.getContext('2d')!
      for (let i = 0; i < 6000; i += 1) {
        context.fillStyle = `hsl(${(i * 37) % 360} 70% ${20 + ((i * 11) % 60)}%)`
        context.fillRect((i * 97) % 3000, (i * 53) % 2000, 120, 80)
      }
      const blob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.95),
      )
      const bytes = new Uint8Array(await blob.arrayBuffer())
      let binary = ''
      for (const byte of bytes) binary += String.fromCharCode(byte)
      return btoa(binary)
    })
    const buffer = Buffer.from(picked, 'base64')

    // when the JPEG is picked
    await fileInput(control).setInputFiles({
      name: 'big.jpg',
      mimeType: 'image/jpeg',
      buffer,
    })
    await expect.poll(() => xhrCount(page)).toBe(1)

    // then the prepared Blob is sent, never the picked file
    const sent = await xhrSent(page, 0)
    expect(sent.fileType).toBe('image/jpeg')
    expect(sent.fileSize).toBeGreaterThan(0)
    expect(sent.fileSize).toBeLessThan(buffer.length)
    // and the control shows that size after resizing
    const megabytes = sent.fileSize / 1048576
    const shown =
      megabytes >= 1
        ? `${Number(megabytes.toFixed(1))} MB`
        : `${Math.max(1, Math.round(sent.fileSize / 1024))} kB`
    await expect(
      control.getByText(`${shown} after resizing`, { exact: true }),
    ).toBeVisible()
  })
})

const PROBLEM = 'application/problem+json'
const STUDENT_IMAGE: ControlConfig = { kind: 'image', endpoint: 'student' }

// A 3000 x 2000 JPEG of colored blocks drawn in the page, optionally padded after its end
// marker (a decoder ignores the padding) to a size in bytes.
async function bigJpeg(page: Page, padTo = 0) {
  const base64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 3000
    canvas.height = 2000
    const context = canvas.getContext('2d')!
    for (let i = 0; i < 6000; i += 1) {
      context.fillStyle = `hsl(${(i * 37) % 360} 70% ${20 + ((i * 11) % 60)}%)`
      context.fillRect((i * 97) % 3000, (i * 53) % 2000, 120, 80)
    }
    const blob = await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.95),
    )
    const bytes = new Uint8Array(await blob.arrayBuffer())
    let binary = ''
    for (const byte of bytes) binary += String.fromCharCode(byte)
    return btoa(binary)
  })
  const jpeg = Buffer.from(base64, 'base64')
  return padTo > jpeg.length
    ? Buffer.concat([jpeg, Buffer.alloc(padTo - jpeg.length)])
    : jpeg
}

const alertOf = (control: Locator) => control.getByRole('alert')

test.describe('web-media R3 errors and limits', () => {
  test('[web-media/R3-S1] An audio file over the limit is refused before sending', async ({
    page,
  }) => {
    await setup(page, [AUDIO])
    const control = group(page, en.media.upload.labelAudio)
    await expect(control.getByText('Library: 120 MB of 1 GB')).toBeVisible()
    const audio = (size: number) => ({
      name: 'big.mp3',
      mimeType: 'audio/mpeg',
      buffer: Buffer.alloc(size, 1),
    })

    // when a file one byte over is picked
    await fileInput(control).setInputFiles(audio(31457281))

    // then no request is sent and the alert names the limit
    await expect(alertOf(control)).toHaveText('The file is larger than 30 MB')
    expect(await xhrCount(page)).toBe(0)

    // and a file at the limit is sent
    await fileInput(control).setInputFiles(audio(31457280))
    await expect.poll(() => xhrCount(page)).toBe(1)
    expect((await xhrSent(page, 0)).fileSize).toBe(31457280)
    await expect(alertOf(control)).toHaveCount(0)
  })

  test('[web-media/R3-S2] An image is checked as resized, a GIF as picked', async ({
    page,
  }) => {
    await setup(page, [IMAGE])
    const control = group(page, en.media.upload.labelImage)

    // when a 15 MB JPEG that is small after resizing is picked
    const padded = await bigJpeg(page, 15 * 1048576)
    await fileInput(control).setInputFiles({
      name: 'big.jpg',
      mimeType: 'image/jpeg',
      buffer: padded,
    })

    // then it is sent and the control shows the resized size
    await expect.poll(() => xhrCount(page)).toBe(1)
    const sent = await xhrSent(page, 0)
    expect(sent.fileSize).toBeLessThan(10485760)
    await expect(control.getByText(/after resizing/)).toBeVisible()
    await xhrAnswer(page, 0, 201, RESULT)
    await expect(control.getByText(/Uploaded: /)).toBeVisible()

    // and a 12 MB GIF is checked as picked, and refused with no request
    const gif = Buffer.concat([GIF, Buffer.alloc(12 * 1048576)])
    await fileInput(control).setInputFiles({
      name: 'a.gif',
      mimeType: 'image/gif',
      buffer: gif,
    })
    await expect(alertOf(control)).toHaveText('The file is larger than 10 MB')
    expect(await xhrCount(page)).toBe(1)

    // and a small GIF is sent unchanged
    await fileInput(control).setInputFiles({
      name: 's.gif',
      mimeType: 'image/gif',
      buffer: GIF,
    })
    await expect.poll(() => xhrCount(page)).toBe(2)
    expect((await xhrSent(page, 1)).fileSize).toBe(GIF.length)
  })

  test('[web-media/R3-S2] An image still over the limit after resizing is refused', async ({
    page,
  }) => {
    // a limit small enough that the resized JPEG is over it
    await setup(page, [IMAGE], {
      limits: [{ ...LIMITS, image: { ...LIMITS.image, maxBytes: 51200 } }],
    })
    const control = group(page, en.media.upload.labelImage)
    await expect(control.getByText(/up to 50\skB/)).toBeVisible()
    await fileInput(control).setInputFiles({
      name: 'big.jpg',
      mimeType: 'image/jpeg',
      buffer: await bigJpeg(page),
    })
    await expect(alertOf(control)).toHaveText('The file is larger than 50 kB')
    expect(await xhrCount(page)).toBe(0)
  })

  for (const mode of ['failed', 'held'] as const) {
    test(`[web-media/R3-S3] A ${mode} limits request does not block an upload`, async ({
      page,
    }) => {
      // given the limits request answering 500, or held while the file is picked
      const limits = await setup(page, [IMAGE], {
        limits: [mode === 'failed' ? 500 : 'hold'],
      })
      const control = group(page, en.media.upload.labelImage)
      await expect.poll(() => limits.count()).toBe(1)

      // when a file is picked
      await fileInput(control).setInputFiles(png())

      // then it is sent with no size check, and the text names the formats only
      await expect.poll(() => xhrCount(page)).toBe(1)
      await expect(control.getByText('JPEG, PNG, WebP or GIF.')).toBeVisible()
      await expect(control.getByText(/up to /)).toHaveCount(0)
      await expect(control.getByText(/Library/)).toHaveCount(0)
      await expect(alertOf(control)).toHaveCount(0)

      // and the server's answer still applies
      await xhrAnswer(page, 0, 413, {}, 'text/html')
      await expect(alertOf(control)).toHaveText('The file is too large')
    })
  }

  const notLimits: Array<[string, object]> = [
    ['an empty object', {}],
    [
      'a maxBytes that is not a number',
      { ...LIMITS, image: { ...LIMITS.image, maxBytes: '10485760' } },
    ],
    ['a usedBytes that is not a number', { ...LIMITS, usedBytes: '1' }],
    ['a quotaBytes that is not a number', { ...LIMITS, quotaBytes: null }],
    [
      'types that are not a list of strings',
      { ...LIMITS, image: { ...LIMITS.image, types: [1, 2] } },
    ],
  ]

  // Lets the page take an answered limits request.
  const settleLimits = (page: Page) =>
    page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 300)))

  for (const [what, body] of notLimits) {
    test(`[web-media/R3-S3] A limits answer with ${what} does not block an upload`, async ({
      page,
    }) => {
      // given the limits request answering 200 with a body that is not limits
      const answered = page.waitForResponse('**/api/teacher/media/limits')
      await setup(page, [IMAGE], { limits: [body] })
      const control = group(page, en.media.upload.labelImage)
      await answered
      await settleLimits(page)

      // then the text names the formats only, with no banner and no library line
      await expect(
        control.getByText('JPEG, PNG, WebP or GIF.', { exact: true }),
      ).toBeVisible()
      await expect(control.getByText(/Library/)).toHaveCount(0)
      await expect(alertOf(control)).toHaveCount(0)

      // and a picked file is sent, and the server's answer still applies
      await fileInput(control).setInputFiles(png())
      await expect.poll(() => xhrCount(page)).toBe(1)
      await xhrAnswer(page, 0, 413, {}, 'text/html')
      await expect(alertOf(control)).toHaveText('The file is too large')
    })

    test(`[web-media/R3-S3] A limits refresh answered with ${what} keeps the last line and limits`, async ({
      page,
    }) => {
      const limits = await setup(page, [IMAGE], { limits: [LIMITS, body] })
      const control = group(page, en.media.upload.labelImage)
      await expect(control.getByText('Library: 120 MB of 1 GB')).toBeVisible()

      // when an upload succeeds and the limits are requested again
      const answered = page.waitForResponse('**/api/teacher/media/limits')
      await fileInput(control).setInputFiles(png())
      await expect.poll(() => xhrCount(page)).toBe(1)
      await xhrAnswer(page, 0, 201, RESULT)
      await answered
      await settleLimits(page)
      expect(limits.count()).toBe(2)

      // then the success line, the last library line and the last limits stay
      await expect(control.getByText(/Uploaded: photo.png/)).toBeVisible()
      await expect(control.getByText('Library: 120 MB of 1 GB')).toBeVisible()
      await expect(control.getByText(/up to 10\sMB/)).toBeVisible()
      await expect(fileInput(control)).toHaveAttribute(
        'accept',
        'image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif',
      )
      await expect(alertOf(control)).toHaveCount(0)
    })
  }

  for (const lang of ['en', 'ru'] as const) {
    const texts = {
      en: { image: 'Use JPEG, PNG, WebP or GIF', audio: 'Use MP3 or M4A' },
      ru: {
        image: 'Выберите JPEG, PNG, WebP или GIF',
        audio: 'Выберите MP3 или M4A',
      },
    }[lang]
    const labels = lang === 'en' ? en.media.upload : ru.media.upload
    test(`[web-media/R3-S4] An unsupported type shows the fix for its kind (${lang})`, async ({
      page,
    }) => {
      await setup(page, [IMAGE, AUDIO], { lang })
      for (const [kind, name, file] of [
        ['image', labels.labelImage, png()],
        ['audio', labels.labelAudio, mp3()],
      ] as const) {
        const control = group(page, name)
        const before = await xhrCount(page)
        await choose(control, labels.choose).focus()
        await fileInput(control).setInputFiles(file)
        await expect.poll(() => xhrCount(page)).toBe(before + 1)
        await xhrAnswer(
          page,
          before,
          415,
          { code: 'UNSUPPORTED_FILE_TYPE' },
          PROBLEM,
        )

        // then the alert reads the fix, the file row is gone and focus is on "Choose file"
        await expect(alertOf(control)).toHaveText(texts[kind])
        await expect(control.getByText(file.name)).toHaveCount(0)
        await expect(
          control.getByRole('button', { name: labels.choose }),
        ).toBeFocused()
      }
    })
  }

  test('[web-media/R3-S5] A file too large shows the limit', async ({
    page,
  }) => {
    await setup(page, [IMAGE])
    const control = group(page, en.media.upload.labelImage)
    await expect(control.getByText(/up to 10\sMB/)).toBeVisible()
    const run = async (
      index: number,
      body: unknown,
      type: string,
      text: string,
    ) => {
      await fileInput(control).setInputFiles(png())
      await expect.poll(() => xhrCount(page)).toBe(index + 1)
      await xhrAnswer(page, index, 413, body, type)
      await expect(alertOf(control)).toHaveText(text)
    }
    // with `limitBytes` the alert uses that number
    await run(
      0,
      { code: 'FILE_TOO_LARGE', limitBytes: 5242880 },
      PROBLEM,
      'The file is larger than 5 MB',
    )
    // a bare 413, and one without `limitBytes`, use the limits request
    await run(1, {}, 'text/html', 'The file is larger than 10 MB')
    await run(
      2,
      { code: 'FILE_TOO_LARGE' },
      PROBLEM,
      'The file is larger than 10 MB',
    )
  })

  test('[web-media/R3-S5] Without any number the alert reads "too large"', async ({
    page,
  }) => {
    // the limits request failed
    await setup(page, [IMAGE], { limits: [500] })
    const teacher = group(page, en.media.upload.labelImage)
    await fileInput(teacher).setInputFiles(png())
    await expect.poll(() => xhrCount(page)).toBe(1)
    await xhrAnswer(page, 0, 413, { code: 'FILE_TOO_LARGE' }, PROBLEM)
    await expect(alertOf(teacher)).toHaveText('The file is too large')
  })

  test('[web-media/R3-S5] The student endpoint reads "too large" with no number', async ({
    page,
  }) => {
    await setup(page, [STUDENT_IMAGE])
    const control = group(page, en.media.upload.labelImage)
    await fileInput(control).setInputFiles(png())
    await expect.poll(() => xhrCount(page)).toBe(1)
    await xhrAnswer(page, 0, 413, { code: 'FILE_TOO_LARGE' }, PROBLEM)
    await expect(alertOf(control)).toHaveText('The file is too large')
  })

  for (const lang of ['en', 'ru'] as const) {
    test(`[web-media/R3-S6] A full library shows the quota (${lang})`, async ({
      page,
    }) => {
      await setup(page, [IMAGE], {
        lang,
        limits: [{ ...LIMITS, usedBytes: 1072693248 }],
      })
      const labels = lang === 'en' ? en.media.upload : ru.media.upload
      const control = group(page, labels.labelImage)
      await fileInput(control).setInputFiles(png())
      await expect.poll(() => xhrCount(page)).toBe(1)
      await xhrAnswer(
        page,
        0,
        409,
        { code: 'MEDIA_QUOTA_EXCEEDED', limitBytes: 1073741824 },
        PROBLEM,
      )
      await expect(alertOf(control)).toHaveText(
        lang === 'en'
          ? 'Your library is full: 1023 MB of 1 GB. New files cannot be added.'
          : 'Библиотека заполнена: 1023 МБ из 1 ГБ. Новые файлы добавить нельзя.',
      )
      // the alert wraps inside the viewport with no sideways scroll
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      )
      expect(overflow).toBeLessThanOrEqual(0)
    })
  }

  test('[web-media/R3-S6] An unknown used size reads "library is full"', async ({
    page,
  }) => {
    await setup(page, [IMAGE], { limits: [500] })
    const control = group(page, en.media.upload.labelImage)
    await fileInput(control).setInputFiles(png())
    await expect.poll(() => xhrCount(page)).toBe(1)
    await xhrAnswer(
      page,
      0,
      409,
      { code: 'MEDIA_QUOTA_EXCEEDED', limitBytes: 1073741824 },
      PROBLEM,
    )
    await expect(alertOf(control)).toHaveText('Your library is full.')
  })

  test('[web-media/R3-S7] On the student endpoint both 409 answers read one message', async ({
    page,
  }) => {
    await setup(page, [STUDENT_IMAGE])
    const control = group(page, en.media.upload.labelImage)
    const bodies = [
      { code: 'MEDIA_QUOTA_EXCEEDED', limitBytes: 5242880 },
      { code: 'MEDIA_QUOTA_EXCEEDED' },
    ]
    for (const [index, body] of bodies.entries()) {
      await fileInput(control).setInputFiles(png())
      await expect.poll(() => xhrCount(page)).toBe(index + 1)
      await xhrAnswer(page, index, 409, body, PROBLEM)
      await expect(alertOf(control)).toHaveText(
        'There is no space left for answer files',
      )
    }
  })

  async function countPreparations(page: Page) {
    await page.evaluate(() => {
      const original = window.createImageBitmap.bind(window)
      const state = window as unknown as { __decoded: number }
      state.__decoded = 0
      window.createImageBitmap = ((...args: Parameters<typeof original>) => {
        state.__decoded += 1
        return original(...args)
      }) as typeof window.createImageBitmap
    })
  }

  // The THEN of web-media/R3-S8, the same whenever the request fails.
  async function expectKeptForRetry(
    page: Page,
    browserName: string,
    control: Locator,
  ) {
    // then the name and the error with "Try again" show, focus is on "Choose file"
    await expect(control.getByText('photo.png', { exact: true })).toBeVisible()
    await expect(alertOf(control)).toHaveText(
      'The connection was lost. The file was not uploaded.',
    )
    const retry = control.getByRole('button', { name: en.ui.tryAgain })
    await expect(choose(control)).toBeFocused()
    // and "Try again" is the next tab stop
    await page.keyboard.press(tabKey(browserName))
    await expect(retry).toBeFocused()

    // and "Try again" sends the same prepared file again with no second preparation
    const first = await xhrSent(page, 0)
    await page.keyboard.press('Enter')
    await expect.poll(() => xhrCount(page)).toBe(2)
    expect((await xhrSent(page, 1)).fileSize).toBe(first.fileSize)
    expect(
      await page.evaluate(
        () => (window as unknown as { __decoded: number }).__decoded,
      ),
    ).toBe(1)
    await xhrAnswer(page, 1, 201, RESULT)
    await expect(
      control.getByText('Uploaded: photo.png, 1.2 MB.'),
    ).toBeVisible()
    await expect(alertOf(control)).toHaveCount(0)
  }

  test('[web-media/R3-S8] A network failure keeps the file for a retry', async ({
    page,
    browserName,
  }) => {
    await setup(page, [IMAGE])
    await countPreparations(page)
    const control = group(page, en.media.upload.labelImage)
    await fileInput(control).setInputFiles(png())
    await expect.poll(() => xhrCount(page)).toBe(1)

    // when the request fails with status 0
    await xhrFail(page, 0)

    await expectKeptForRetry(page, browserName, control)
  })

  test('[web-media/R3-S8] A request that fails as soon as the file shows as uploading keeps the file for a retry', async ({
    page,
    browserName,
  }) => {
    await setup(page, [IMAGE])
    await countPreparations(page)
    const control = group(page, en.media.upload.labelImage)

    // when the request fails as soon as the row of the uploading file appears, before the
    // passive effects of that render run (a MutationObserver callback is a microtask, they
    // wait for a later task)
    await page.evaluate(() => {
      const observer = new MutationObserver(() => {
        const uploading = [...document.querySelectorAll('p')].some(
          (p) => p.textContent === 'photo.png',
        )
        if (!uploading) return
        observer.disconnect()
        const [xhr] = (
          window as unknown as {
            __xhrs: Array<{ onerror: () => void; onloadend: () => void }>
          }
        ).__xhrs
        xhr.onerror()
        xhr.onloadend()
      })
      observer.observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
      })
    })
    await fileInput(control).setInputFiles(png())

    await expectKeptForRetry(page, browserName, control)
  })

  test('[web-media/R3-S9] Any other failure shows a generic error with a retry', async ({
    page,
  }) => {
    await setup(page, [IMAGE])
    const control = group(page, en.media.upload.labelImage)
    const answers: Array<[number, unknown, string]> = [
      [500, {}, PROBLEM],
      [400, { code: 'VALIDATION_FAILED' }, PROBLEM],
      [404, 'nothing', 'text/html'],
    ]
    for (const [index, [status, body, type]] of answers.entries()) {
      await fileInput(control).setInputFiles(png())
      await expect.poll(() => xhrCount(page)).toBe(index * 2 + 1)
      await xhrAnswer(page, index * 2, status, body, type)

      // then the name stays and the alert reads the generic text, never the code
      await expect(
        control.getByText('photo.png', { exact: true }),
      ).toBeVisible()
      await expect(alertOf(control)).toHaveText(
        'The file could not be uploaded. Try again.',
      )
      await expect(control.getByText('VALIDATION_FAILED')).toHaveCount(0)

      // and "Try again" sends the same Blob again
      const first = await xhrSent(page, index * 2)
      await control.getByRole('button', { name: en.ui.tryAgain }).click()
      await expect.poll(() => xhrCount(page)).toBe(index * 2 + 2)
      expect((await xhrSent(page, index * 2 + 1)).fileSize).toBe(first.fileSize)
      await xhrAnswer(page, index * 2 + 1, 201, RESULT)
      await expect(control.getByText(/Uploaded: /)).toBeVisible()
    }
  })

  for (const [what, text] of [
    ['is not JSON', '<html></html>'],
    ['has no id', JSON.stringify({ ...RESULT, id: undefined })],
    ['has an empty id', JSON.stringify({ ...RESULT, id: '' })],
    [
      'has a sizeBytes that is not a number',
      JSON.stringify({ ...RESULT, sizeBytes: '1258291' }),
    ],
  ]) {
    test(`[web-media/R3-S9] A 201 whose body ${what} shows the generic error with a retry`, async ({
      page,
    }) => {
      await setup(page, [IMAGE])
      const control = group(page, en.media.upload.labelImage)
      await fileInput(control).setInputFiles(png())
      await expect.poll(() => xhrCount(page)).toBe(1)

      // when the answer is a 201 that is not the uploaded media
      await xhrAnswerText(page, 0, 201, text)

      // then the generic error shows, not the lost connection, and nothing is done
      await expect(alertOf(control)).toHaveText(
        'The file could not be uploaded. Try again.',
      )
      await expect(
        control.getByText('photo.png', { exact: true }),
      ).toBeVisible()
      await expect(control.getByText(en.media.upload.errorNetwork)).toHaveCount(
        0,
      )
      await expect(control.getByText(/Uploaded: /)).toHaveCount(0)
      expect((await log(page)).uploaded).toEqual([])

      // and "Try again" sends the same Blob again and ends in the success
      const first = await xhrSent(page, 0)
      await control.getByRole('button', { name: en.ui.tryAgain }).click()
      await expect.poll(() => xhrCount(page)).toBe(2)
      expect((await xhrSent(page, 1)).fileSize).toBe(first.fileSize)
      await xhrAnswer(page, 1, 201, RESULT)
      await expect(control.getByText(/Uploaded: /)).toBeVisible()
      expect((await log(page)).uploaded).toHaveLength(1)
    })
  }

  test('[web-media/R3-S10] An error clears when the next file is taken', async ({
    page,
  }) => {
    await setup(page, [AUDIO])
    const control = group(page, en.media.upload.labelAudio)
    const settle = [
      async (i: number) => xhrAnswer(page, i, 415, {}, PROBLEM),
      async (i: number) => xhrAnswer(page, i, 201, RESULT),
      async () => cancelButton(control).click(),
    ]
    for (const [index, end] of settle.entries()) {
      await fileInput(control).setInputFiles(mp3(`f${index}.mp3`))
      await expect.poll(() => xhrCount(page)).toBe(index + 1)
      // the previous message is gone and the new state shows alone
      await expect(alertOf(control)).toHaveCount(0)
      await expect(control.getByText(/Uploaded: |canceled/)).toHaveCount(0)
      await expect(
        control.getByText(`f${index}.mp3`, { exact: true }),
      ).toBeVisible()
      await end(index)
      await expect(
        control.getByRole('alert').or(control.getByText(/Uploaded: |canceled/)),
      ).toBeVisible()
    }

    // and after the cancel the next pick clears "Upload canceled."
    await expect(control.getByText(en.media.upload.canceled)).toBeVisible()
    await fileInput(control).setInputFiles(mp3('after.mp3'))
    await expect.poll(() => xhrCount(page)).toBe(4)
    await expect(control.getByText(en.media.upload.canceled)).toHaveCount(0)
    await expect(control.getByText('after.mp3', { exact: true })).toBeVisible()
  })

  test('[web-media/R4-S7] A cut-off JPEG shows the unsupported alert and sends nothing', async ({
    page,
  }) => {
    await setup(page, [IMAGE])
    const control = group(page, en.media.upload.labelImage)
    const jpeg = await bigJpeg(page)
    await fileInput(control).setInputFiles({
      name: 'cut.jpg',
      mimeType: 'image/jpeg',
      buffer: jpeg.subarray(0, 120),
    })
    await expect(alertOf(control)).toHaveText('Use JPEG, PNG, WebP or GIF')
    expect(await xhrCount(page)).toBe(0)
  })

  for (const lang of ['en', 'ru'] as const) {
    test(`[web-media/R3-S11] The teacher sees the library line (${lang})`, async ({
      page,
    }) => {
      await setup(page, [IMAGE, STUDENT_IMAGE], {
        lang,
        limits: [LIMITS, { ...LIMITS, usedBytes: 127139411 }],
      })
      const labels = lang === 'en' ? en.media.upload : ru.media.upload
      const [teacher, student] = [
        page.getByRole('group', { name: labels.labelImage }).first(),
        page.getByRole('group', { name: labels.labelImage }).nth(1),
      ]
      const before =
        lang === 'en' ? 'Library: 120 MB of 1 GB' : 'Библиотека: 120 МБ из 1 ГБ'
      const after =
        lang === 'en'
          ? 'Library: 121.2 MB of 1 GB'
          : 'Библиотека: 121,2 МБ из 1 ГБ'
      await expect(teacher.getByText(before)).toBeVisible()
      await expect(student.getByText(/ibrary|иблиотека/)).toHaveCount(0)
      await fileInput(teacher).setInputFiles(png())
      await expect.poll(() => xhrCount(page)).toBe(1)
      await xhrAnswer(page, 0, 201, RESULT)
      await expect(teacher.getByText(after)).toBeVisible()
    })
  }

  test('[web-media/R3-S11] With the limits request failed no library line shows', async ({
    page,
  }) => {
    await setup(page, [IMAGE], { limits: [500] })
    const control = group(page, en.media.upload.labelImage)
    await expect(control.getByText('JPEG, PNG, WebP or GIF.')).toBeVisible()
    await expect(control.getByText(/Library/)).toHaveCount(0)
  })

  test('[web-media/R3-S12] A failed limits refresh after a success keeps the last library line', async ({
    page,
  }) => {
    const limits = await setup(page, [AUDIO], { limits: [LIMITS, 500] })
    const control = group(page, en.media.upload.labelAudio)
    await expect(control.getByText('Library: 120 MB of 1 GB')).toBeVisible()

    await fileInput(control).setInputFiles(mp3())
    await expect.poll(() => xhrCount(page)).toBe(1)
    await xhrAnswer(page, 0, 201, { ...RESULT, kind: 'audio' })

    // the success line shows, the callback ran once, the library line is unchanged
    await expect(control.getByText(/Uploaded: clip.mp3/)).toBeVisible()
    await expect.poll(() => limits.count()).toBe(2)
    expect((await log(page)).uploaded).toHaveLength(1)
    await expect(control.getByText('Library: 120 MB of 1 GB')).toBeVisible()
    await expect(alertOf(control)).toHaveCount(0)

    // the size check still uses the last known limits
    await fileInput(control).setInputFiles({
      name: 'big.mp3',
      mimeType: 'audio/mpeg',
      buffer: Buffer.alloc(31457281, 1),
    })
    await expect(alertOf(control)).toHaveText('The file is larger than 30 MB')
    await expect(control.getByText(/Uploaded: /)).toHaveCount(0)
  })

  test('[web-media/R3-S12] A late older limits answer does not replace a newer one', async ({
    page,
  }) => {
    // given the first limits request is held and the refresh after an upload answers at once
    const limits = await setup(page, [AUDIO], {
      limits: ['hold', { ...LIMITS, usedBytes: 127139411 }],
    })
    const control = group(page, en.media.upload.labelAudio)
    await fileInput(control).setInputFiles(mp3())
    await expect.poll(() => xhrCount(page)).toBe(1)
    await xhrAnswer(page, 0, 201, { ...RESULT, kind: 'audio' })
    await expect(control.getByText('Library: 121.2 MB of 1 GB')).toBeVisible()
    expect(limits.count()).toBe(2)

    // when the held first answer lands, then the library line keeps the newer value
    limits.release()
    await page.evaluate(
      () => new Promise((resolve) => setTimeout(resolve, 300)),
    )
    await expect(control.getByText('Library: 121.2 MB of 1 GB')).toBeVisible()
    await expect(control.getByText('Library: 120 MB of 1 GB')).toHaveCount(0)
  })
})
