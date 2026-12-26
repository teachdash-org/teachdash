import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi } from './accounts'

// The import pages in a real browser (web-import). Every picture is drawn by the test.

const sideScroll = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )

const loaded = (image: Locator) =>
  image.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)

// An 80 by 40 JPEG of four coloured fields, with an Exif block that says to show it turned a
// quarter clockwise (orientation 6).
async function rotatedPhoto(page: Page) {
  const bytes = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 80
    canvas.height = 40
    const context = canvas.getContext('2d')!
    const fields: [string, number, number][] = [
      ['rgb(230, 30, 30)', 0, 0],
      ['rgb(30, 170, 60)', 40, 0],
      ['rgb(30, 60, 220)', 0, 20],
      ['rgb(250, 250, 250)', 40, 20],
    ]
    for (const [colour, x, y] of fields) {
      context.fillStyle = colour
      context.fillRect(x, y, 40, 20)
    }
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (made) => (made ? resolve(made) : reject(new Error('no blob'))),
        'image/jpeg',
        0.95,
      ),
    )
    const jpeg = new Uint8Array(await blob.arrayBuffer())
    // A big-endian TIFF header and one IFD with the orientation tag.
    const tiff = [
      0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, 0x00, 0x01, 0x01, 0x12,
      0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, 0x06, 0x00, 0x00, 0x00, 0x00,
      0x00, 0x00,
    ]
    const body = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff]
    const exif = [0xff, 0xe1, 0x00, body.length + 2, ...body]
    return [...jpeg.subarray(0, 2), ...exif, ...jpeg.subarray(2)]
  })
  return Buffer.from(bytes)
}

test('[web-import/R1-S20] A rotated photo is stored upright', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a teacher and a drawn JPEG of 80 by 40 pixels with Exif orientation 6
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await page.goto('/teacher/imports')
  const main = page.getByRole('main')
  await expect(
    main.getByRole('button', { name: en.imports.upload.choose }),
  ).toBeEnabled()
  const photo = await rotatedPhoto(page)

  // when the teacher uploads it with the file picker and opens it from the success line
  await main.locator('input[type="file"]').setInputFiles({
    name: 'photo.jpg',
    mimeType: 'image/jpeg',
    buffer: photo,
  })
  await expect(
    main.getByText(en.imports.upload.uploaded.replace('{{name}}', 'photo.jpg')),
  ).toBeVisible()
  await main
    .getByRole('link', { name: en.imports.upload.open, exact: true })
    .click()
  await expect(page).toHaveURL(/\/teacher\/imports\/[^/?]+$/)

  // then the viewer's image is 40 by 80 pixels, shown as stored
  const image = page.getByRole('img', {
    name: en.imports.viewer.pageOf
      .replace('{{page, number}}', '1')
      .replace('{{pages, number}}', '1'),
  })
  await expect
    .poll(() =>
      image.evaluate((el: HTMLImageElement) => [
        el.complete,
        el.naturalWidth,
        el.naturalHeight,
      ]),
    )
    .toEqual([true, 40, 80])
  await expect(image).toHaveCSS('image-orientation', 'none')
  // and its pixels are turned: the middle of each quarter has the colour that belongs there
  const colours = await image.evaluate((el: HTMLImageElement) => {
    const canvas = document.createElement('canvas')
    canvas.width = el.naturalWidth
    canvas.height = el.naturalHeight
    const context = canvas.getContext('2d')!
    context.drawImage(el, 0, 0)
    return [
      [10, 20],
      [30, 20],
      [10, 60],
      [30, 60],
    ].map(([x, y]) => [...context.getImageData(x, y, 1, 1).data.slice(0, 3)])
  })
  const upright = [
    [30, 60, 220],
    [230, 30, 30],
    [250, 250, 250],
    [30, 170, 60],
  ]
  for (const [quarter, expected] of upright.entries()) {
    for (const [channel, value] of expected.entries()) {
      expect(
        Math.abs(colours[quarter][channel] - value),
        `quarter ${quarter}, channel ${channel}: ${colours[quarter]}`,
      ).toBeLessThanOrEqual(50)
    }
  }

  // and when the teacher deletes it from the list, the list is empty
  await page.goto('/teacher/imports')
  const remove = main.getByRole('button', {
    name: new RegExp(`^${en.imports.delete.actionFor.split('{{date}}')[0]}`),
  })
  await expect(remove).toHaveCount(1)
  await remove.click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: en.imports.delete.confirm })
    .click()
  await expect(main.getByText(en.imports.list.empty)).toBeVisible()
  await expect(remove).toHaveCount(0)
})

// The visible texts under `root` that are cut or stand outside a window `width` wide. The
// visually hidden table header is left out.
const cutTexts = (root: Locator, width: number) =>
  root.evaluate(
    (element, limit) =>
      Array.from(
        element.querySelectorAll('a, button, p, h1, h2, td, span'),
      ).flatMap((el) => {
        const box = el.getBoundingClientRect()
        const unseen = getComputedStyle(el).visibility === 'hidden'
        if (el.closest('thead') || box.width <= 1 || unseen) return []
        const cut =
          (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) ||
          box.left < -0.5 ||
          box.right > limit + 0.5
        return cut ? [`${el.tagName} ${el.textContent}`] : []
      }),
    width,
  )

test('[web-import/R2-S10] The list fits a phone', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given rows of every status, the UI language ru and a width of 360 CSS px
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Анна')
  await chooseLanguage(page, 'ru')
  await page.setViewportSize({ width: 360, height: 800 })
  await page.route(/\/api\/teacher\/imports\/limits$/, (route) =>
    route.fulfill({
      json: {
        types: [
          { contentType: 'image/jpeg', maxBytes: 10_485_760 },
          { contentType: 'image/png', maxBytes: 10_485_760 },
          { contentType: 'application/pdf', maxBytes: 52_428_800 },
        ],
        quotaBytes: 1_073_741_824,
        usedBytes: 536_870_912,
        maxImports: 100,
        usedImports: 3,
        retentionDays: 30,
      },
    }),
  )
  const row = (
    id: string,
    status: string,
    contentType: string,
    pageCount: number | null,
  ) => ({
    id,
    status,
    contentType,
    pageCount,
    createdAt: '2026-12-28T23:59:59Z',
    expiresAt: '2027-09-28T23:59:59Z',
  })
  await page.route(/\/api\/teacher\/imports\?/, (route) =>
    route.fulfill({
      json: {
        items: [
          row('a', 'ready', 'image/jpeg', 1),
          row('b', 'processing', 'application/pdf', null),
          row('c', 'failed', 'application/pdf', 40),
        ],
        total: 3,
      },
    }),
  )

  // when the page is shown
  await page.goto('/teacher/imports')
  const main = page.getByRole('main')
  const remove = main.getByRole('button', {
    name: new RegExp(`^${ru.imports.delete.actionFor.split('{{date}}')[0]}`),
  })
  await expect(remove).toHaveCount(3)

  // then every status reads, every text wraps and there is no horizontal scroll
  for (const status of Object.values(ru.imports.status)) {
    await expect(main.getByText(status, { exact: true })).toBeVisible()
  }
  await expect.poll(() => sideScroll(page)).toBeLessThanOrEqual(0)
  expect(await cutTexts(main, 360)).toEqual([])
  // and each "Delete" can be reached: it takes a press where it stands
  for (let index = 0; index < 3; index++) {
    await remove.nth(index).click({ trial: true })
  }

  // and then its delete dialog fits
  await remove.first().click()
  const dialog = page.getByRole('dialog')
  for (const name of [ru.imports.delete.keep, ru.imports.delete.confirm]) {
    await expect(dialog.getByRole('button', { name })).toBeInViewport()
  }
  await expect.poll(() => sideScroll(page)).toBeLessThanOrEqual(0)
  expect(await cutTexts(dialog, 360)).toEqual([])
})

// A plain picture with the shape of a stored page, ten times smaller.
async function drawnPage(page: Page, width: number, height: number) {
  const data = await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const context = canvas.getContext('2d')!
      context.fillStyle = 'white'
      context.fillRect(0, 0, w, h)
      context.fillStyle = 'black'
      context.fillRect(w / 8, h / 8, (w * 3) / 4, h / 16)
      return canvas.toDataURL('image/png').split(',')[1]
    },
    [width, height],
  )
  return Buffer.from(data, 'base64')
}

test('[web-import/R3-S14] The viewer fits a phone and a wide screen', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a ready import of 30 pages, portrait and landscape, the last narrower than the
  // image column, and a failed one, in ru
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Анна')
  await chooseLanguage(page, 'ru')
  const portrait = { width: 600, height: 800 }
  const landscape = { width: 1200, height: 700 }
  const narrow = { width: 240, height: 320 }
  const sizeOf = (n: number) =>
    n === 30 ? narrow : n % 2 === 0 ? landscape : portrait
  const pictures = new Map<number, Buffer>()
  for (const { width, height } of [portrait, landscape, narrow]) {
    pictures.set(width, await drawnPage(page, width / 10, height / 10))
  }
  const read = {
    pageCount: 30,
    createdAt: '2026-12-01T10:00:00Z',
    expiresAt: '2027-01-01T10:00:00Z',
  }
  await page.route(/\/api\/teacher\/imports\/i1$/, (route) =>
    route.fulfill({
      json: {
        ...read,
        id: 'i1',
        status: 'ready',
        pages: Array.from({ length: 30 }, (_, at) => ({
          n: at + 1,
          ...sizeOf(at + 1),
        })),
      },
    }),
  )
  await page.route(/\/api\/teacher\/imports\/i1\/drafts$/, (route) =>
    route.fulfill({ json: { drafts: [], draftedPages: [] } }),
  )
  await page.route(/\/api\/teacher\/imports\/i2$/, (route) =>
    route.fulfill({
      json: {
        ...read,
        id: 'i2',
        status: 'failed',
        pages: [],
        failureCode: 'PDF_ENCRYPTED',
      },
    }),
  )
  await page.route(
    /\/api\/teacher\/imports\/i1\/pages\/\d+\/image$/,
    (route) => {
      const n = Number(/pages\/(\d+)\//.exec(route.request().url())![1])
      return route.fulfill({
        contentType: 'image/png',
        body: pictures.get(sizeOf(n).width)!,
      })
    },
  )

  const image = (n: number) =>
    page.getByRole('img', {
      name: ru.imports.viewer.pageOf
        .replace('{{page, number}}', String(n))
        .replace('{{pages, number}}', '30'),
    })
  const strip = page
    .getByRole('list', { name: ru.imports.viewer.thumbnails })
    .locator('xpath=..')
  // The drawn width of the image and of the column it stands in.
  const widths = (n: number) =>
    image(n).evaluate((el) => ({
      image: el.getBoundingClientRect().width,
      column: el.closest('[role="group"]')!.parentElement!.clientWidth,
    }))
  // Where the current thumbnail is, and how far the document is scrolled.
  const current = () =>
    strip.evaluate((box) => {
      const thumb = box
        .querySelector('[aria-current="true"]')!
        .getBoundingClientRect()
      const outer = box.getBoundingClientRect()
      const within = (
        top: number,
        right: number,
        bottom: number,
        left: number,
      ) =>
        thumb.top >= top - 1 &&
        thumb.right <= right + 1 &&
        thumb.bottom <= bottom + 1 &&
        thumb.left >= left - 1
      return {
        inStrip: within(outer.top, outer.right, outer.bottom, outer.left),
        inWindow: within(0, window.innerWidth, window.innerHeight, 0),
        scrollY: window.scrollY,
      }
    })

  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 })

    // when it is opened with n=30
    await page.goto('/teacher/imports/i1?n=30')
    await expect.poll(() => loaded(image(30))).toBe(true)

    // then the current thumbnail is visible inside its strip, the document not scrolled
    await expect
      .poll(current, { message: `${width}` })
      .toEqual({ inStrip: true, inWindow: true, scrollY: 0 })
    // and the narrow page is drawn at its stored width, with no horizontal scroll
    expect((await widths(30)).image, `${width}`).toBeCloseTo(narrow.width, 0)
    await expect.poll(() => sideScroll(page)).toBeLessThanOrEqual(0)

    // and a wider page is no wider than its column or than its stored width
    for (const [n, size] of [
      [1, portrait],
      [2, landscape],
    ] as const) {
      await page.goto(`/teacher/imports/i1?n=${n}`)
      await expect.poll(() => loaded(image(n))).toBe(true)
      const shown = await widths(n)
      expect(shown.image, `${width}, page ${n}`).toBeLessThanOrEqual(
        Math.min(shown.column, size.width) + 0.5,
      )
      await expect.poll(() => sideScroll(page)).toBeLessThanOrEqual(0)
    }

    const column = await strip.evaluate((box) => {
      const rect = box.getBoundingClientRect()
      return {
        rows: new Set(
          [...box.querySelectorAll('li')].map((slot) =>
            Math.round(slot.getBoundingClientRect().top),
          ),
        ).size,
        height: rect.height,
        bottom: rect.bottom,
        right: rect.right,
        overflow: [
          getComputedStyle(box).overflowX,
          getComputedStyle(box).overflowY,
        ],
        scrollsX: box.scrollWidth > box.clientWidth,
        scrollsY: box.scrollHeight > box.clientHeight,
      }
    })
    if (width === 360) {
      // and the thumbnails are one row that scrolls by itself
      expect(column.rows).toBe(1)
      expect(column.scrollsX).toBe(true)
      expect(column.overflow[0]).toBe('auto')
      expect(column.right).toBeLessThanOrEqual(width + 0.5)
      continue
    }
    // and at 1280 the column is no higher than the window and scrolls by itself
    expect(column.rows).toBe(30)
    expect(column.height).toBeLessThanOrEqual(800)
    expect(column.bottom).toBeLessThanOrEqual(800.5)
    expect(column.scrollsY).toBe(true)
    expect(column.overflow[1]).toBe('auto')

    // and it stays in view while the document scrolls
    await page.goto('/teacher/imports/i1')
    await expect.poll(() => loaded(image(1))).toBe(true)
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    )
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(0)
    const stuck = await strip.evaluate((box) => box.getBoundingClientRect())
    expect(stuck.top).toBeGreaterThanOrEqual(0)
    expect(stuck.bottom).toBeLessThanOrEqual(800.5)
  }

  // and in a second run the failed import says why, with no horizontal scroll
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/teacher/imports/i2')
    await expect(page.getByRole('alert')).toHaveText(
      ru.imports.failure.PDF_ENCRYPTED,
    )
    await expect(page.getByRole('main').locator('img')).toHaveCount(0)
    await expect.poll(() => sideScroll(page)).toBeLessThanOrEqual(0)
  }
})
