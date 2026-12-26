import { expect, test, type Page } from '@playwright/test'
import { mountMediaUpload } from './fixtures/mountMediaUpload'

// Everything below is made in the page: a canvas draws the picture, `toBlob`
// encodes it, and small helpers add the EXIF block or cut the file. No image
// file is committed.
type Made = {
  kind: 'jpeg' | 'png' | 'webp' | 'gif' | 'cut-jpeg'
  width: number
  height: number
  orientation?: number
}

type Prepared =
  | {
      ok: true
      type: string
      width: number
      height: number
      hasExif: boolean
      // The input's own GPS or orientation entry, found in the output.
      copiedExif: boolean
      sameBytes: boolean
      inputType: string
    }
  | { ok: false; name: string; message: string }

// Runs `prepareImage` in the page on a generated file and describes the result.
function prepare(page: Page, made: Made): Promise<Prepared> {
  return page.evaluate(async (spec): Promise<Prepared> => {
    function canvasBlob(type: string, width: number, height: number) {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext('2d')!
      const gradient = context.createLinearGradient(0, 0, width, height)
      gradient.addColorStop(0, '#e63946')
      gradient.addColorStop(1, '#1d3557')
      context.fillStyle = gradient
      context.fillRect(0, 0, width, height)
      context.fillStyle = '#f1faee'
      context.fillRect(width / 8, height / 8, width / 4, height / 4)
      return new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error('no blob'))),
          type,
          0.9,
        ),
      )
    }
    // An APP1 "Exif" segment: a TIFF header, one IFD with the orientation tag
    // and a GPS IFD pointer, and a GPS IFD with a latitude reference.
    function exifSegment(orientation: number) {
      const tiff = new Uint8Array([
        0x4d,
        0x4d,
        0x00,
        0x2a,
        0x00,
        0x00,
        0x00,
        0x08, // big-endian header
        0x00,
        0x02, // IFD0: two entries
        0x01,
        0x12,
        0x00,
        0x03,
        0x00,
        0x00,
        0x00,
        0x01,
        0x00,
        orientation,
        0x00,
        0x00,
        0x88,
        0x25,
        0x00,
        0x04,
        0x00,
        0x00,
        0x00,
        0x01,
        0x00,
        0x00,
        0x00,
        0x26,
        0x00,
        0x00,
        0x00,
        0x00, // no next IFD
        0x00,
        0x01, // GPS IFD: one entry, GPSLatitudeRef "N"
        0x00,
        0x01,
        0x00,
        0x02,
        0x00,
        0x00,
        0x00,
        0x02,
        0x4e,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
      ])
      const body = new Uint8Array([0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff])
      const length = body.length + 2
      return new Uint8Array([0xff, 0xe1, length >> 8, length & 0xff, ...body])
    }
    function withExif(jpeg: Uint8Array, orientation: number) {
      const segment = exifSegment(orientation)
      const out = new Uint8Array(jpeg.length + segment.length)
      out.set(jpeg.subarray(0, 2))
      out.set(segment, 2)
      out.set(jpeg.subarray(2), 2 + segment.length)
      return out
    }
    // A GIF89a of the given size with a loop block and two 1 px frames: only
    // its first bytes matter, `prepareImage` must not decode it.
    function gif(width: number, height: number) {
      const frame = [
        0x21,
        0xf9,
        0x04,
        0x00,
        0x0a,
        0x00,
        0x00,
        0x00, // graphic control
        0x2c,
        0,
        0,
        0,
        0,
        1,
        0,
        1,
        0,
        0, // image descriptor
        0x02,
        0x02,
        0x44,
        0x01,
        0x00, // one pixel
      ]
      return new Uint8Array([
        0x47,
        0x49,
        0x46,
        0x38,
        0x39,
        0x61,
        width & 0xff,
        width >> 8,
        height & 0xff,
        height >> 8,
        0x80,
        0x00,
        0x00,
        0xff,
        0xff,
        0xff,
        0x00,
        0x00,
        0x00, // 2-colour table
        0x21,
        0xff,
        0x0b,
        0x4e,
        0x45,
        0x54,
        0x53,
        0x43,
        0x41,
        0x50,
        0x45,
        0x32,
        0x2e,
        0x30,
        0x03,
        0x01,
        0x00,
        0x00,
        0x00, // loop forever
        ...frame,
        ...frame,
        0x3b,
      ])
    }
    // A solid-colour lossless WebP of 3000 by 1000 px (170 bytes), made once with
    // `cwebp -lossless` from a generated PNG, so every browser decodes the same
    // picture (Safari cannot encode WebP).
    const bigWebp = Uint8Array.from(
      atob(
        'UklGRqIAAABXRUJQVlA4TJUAAAAvt8v5AAdQvKIUuf8BAUnS//9kRP8z/vOf//znP//5z3/+85///Oc///nPf/7zn//85z//+c9//vOf//znP//5z3/+85///Oc///nPf/7zn//85z//+c9//vOf//znP//5z3/+85///Oc///nPf/7zn//85z//+c9//vOf//znP//5z3/+85///Oc///nPf/7zn//HBAA=',
      ),
      (char) => char.charCodeAt(0),
    )

    let bytes: Uint8Array
    let name = 'photo'
    if (spec.kind === 'gif') {
      bytes = gif(spec.width, spec.height)
    } else if (spec.kind === 'webp') {
      bytes = bigWebp
    } else if (spec.kind === 'png') {
      const encoded = await canvasBlob('image/png', spec.width, spec.height)
      bytes = new Uint8Array(await encoded.arrayBuffer())
    } else {
      const encoded = await canvasBlob('image/jpeg', spec.width, spec.height)
      const plain = new Uint8Array(await encoded.arrayBuffer())
      bytes = withExif(plain, spec.orientation ?? 1)
      // Cut off inside the header, before any picture data.
      if (spec.kind === 'cut-jpeg') bytes = bytes.slice(0, 120)
    }
    const type = {
      jpeg: 'image/jpeg',
      'cut-jpeg': 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
      gif: 'image/gif',
    }[spec.kind]
    name += `.${spec.kind === 'cut-jpeg' ? 'jpg' : spec.kind}`
    const file = new File([bytes as BlobPart], name, { type })
    try {
      const prepared = await window.prepareImage(file)
      const out = new Uint8Array(await prepared.arrayBuffer())
      const bitmap = await createImageBitmap(prepared).catch(() => undefined)
      // "Exif" followed by two zero bytes, as in an APP1 segment.
      const hasExif = out.some(
        (value, index) =>
          value === 0x45 &&
          out[index + 1] === 0x78 &&
          out[index + 2] === 0x69 &&
          out[index + 3] === 0x66,
      )
      const has = (...sequence: number[]) =>
        out.some((_, index) => sequence.every((v, k) => out[index + k] === v))
      const copiedExif =
        has(0x88, 0x25, 0x00, 0x04) || has(0x01, 0x12, 0x00, 0x03)
      return {
        ok: true,
        type: prepared.type,
        width: bitmap?.width ?? 0,
        height: bitmap?.height ?? 0,
        hasExif,
        copiedExif,
        sameBytes:
          out.length === bytes.length && out.every((v, i) => v === bytes[i]),
        inputType: type,
      }
    } catch (error) {
      const failure = error as Error
      return { ok: false, name: failure.name, message: failure.message }
    }
  }, made)
}

test.beforeEach(async ({ page }) => {
  await mountMediaUpload(page)
})

test('[web-media/R4-S1] a large JPEG is resized to 2048 by 1024 and loses its EXIF', async ({
  page,
}) => {
  const result = await prepare(page, {
    kind: 'jpeg',
    width: 3000,
    height: 1500,
    orientation: 1,
  })
  expect(result).toMatchObject({
    ok: true,
    type: 'image/jpeg',
    width: 2048,
    height: 1024,
    hasExif: false,
    copiedExif: false,
  })
})

test('[web-media/R4-S2] a small JPEG is re-encoded at its own size with no EXIF', async ({
  page,
}) => {
  const result = await prepare(page, {
    kind: 'jpeg',
    width: 800,
    height: 600,
    orientation: 1,
  })
  expect(result).toMatchObject({
    ok: true,
    type: 'image/jpeg',
    width: 800,
    height: 600,
    hasExif: false,
    copiedExif: false,
  })
})

test('[web-media/R4-S3] PNG and WebP keep their format', async ({
  page,
  browserName,
}) => {
  // What this engine itself encodes when asked for WebP, without `prepareImage`.
  const encoded = await page.evaluate(
    () =>
      new Promise<string | undefined>((resolve) => {
        const canvas = document.createElement('canvas')
        canvas.width = 4
        canvas.height = 4
        canvas.getContext('2d')!.fillRect(0, 0, 4, 4)
        canvas.toBlob((blob) => resolve(blob?.type), 'image/webp')
      }),
  )
  // Pinned per platform, so that the probe and the product cannot agree on a wrong type:
  // WebKit on macOS cannot encode WebP and falls back to PNG, WebKit on Linux can.
  expect(encoded).toBe(
    browserName === 'webkit' && process.platform === 'darwin'
      ? 'image/png'
      : 'image/webp',
  )

  const png = await prepare(page, { kind: 'png', width: 3000, height: 1000 })
  expect(png).toMatchObject({
    ok: true,
    type: 'image/png',
    width: 2048,
    height: 683,
  })
  const webp = await prepare(page, { kind: 'webp', width: 3000, height: 1000 })
  if (!webp.ok) throw new Error(webp.message)
  // The 3000 px WebP comes out as WebP where the browser encodes WebP, else as PNG, which
  // the server also takes (this one is small; a PNG over the image limit is R4-S11).
  expect(webp.type).toBe(encoded)
  expect([webp.width, webp.height]).toEqual([2048, 683])
})

test('[web-media/R4-S11] a WebP whose PNG is too large comes out as JPEG', async ({
  page,
}) => {
  // Noise of 2048 by 2048 px is encoded twice and decoded again.
  test.slow()
  const result = await page.evaluate(async () => {
    const side = 2048
    const corner = 256
    // The picture the WebP "decodes" to: noise, a transparent top left corner and
    // a solid bottom right one.
    const picture = document.createElement('canvas')
    picture.width = side
    picture.height = side
    const context = picture.getContext('2d')!
    const noise = context.createImageData(side, side)
    for (let at = 0; at < noise.data.length; at += 4) {
      noise.data[at] = Math.random() * 256
      noise.data[at + 1] = Math.random() * 256
      noise.data[at + 2] = Math.random() * 256
      noise.data[at + 3] = 255
    }
    context.putImageData(noise, 0, 0)
    context.clearRect(0, 0, corner, corner)
    context.fillStyle = '#1d3557'
    context.fillRect(side - corner, side - corner, corner, corner)

    const decode = window.createImageBitmap.bind(window)
    window.createImageBitmap = ((
      source: ImageBitmapSource,
      options?: ImageBitmapOptions,
    ) =>
      source instanceof Blob && source.type === 'image/webp'
        ? decode(picture)
        : decode(source, options)) as typeof window.createImageBitmap
    // As Safari: asked for WebP, the canvas gives PNG. Linux WebKit and Chromium
    // can encode WebP, so the fallback is forced here.
    let pngSize = 0
    const toBlob = HTMLCanvasElement.prototype.toBlob
    HTMLCanvasElement.prototype.toBlob = function (done, type, quality) {
      const asked = type === 'image/webp' ? 'image/png' : type
      toBlob.call(
        this,
        (blob) => {
          if (blob?.type === 'image/png') pngSize = blob.size
          done(blob)
        },
        asked,
        quality,
      )
    }

    // "RIFF....WEBP": enough to be read as a WebP, the decode is replaced above.
    const file = new File(
      [new Uint8Array([82, 73, 70, 70, 4, 0, 0, 0, 87, 69, 66, 80])],
      'photo.webp',
      { type: 'image/webp' },
    )
    const prepared = await window.prepareImage(file)
    const out = new Uint8Array(await prepared.arrayBuffer())
    const bitmap = await decode(prepared)
    const check = document.createElement('canvas')
    check.width = bitmap.width
    check.height = bitmap.height
    const drawn = check.getContext('2d')!
    drawn.drawImage(bitmap, 0, 0)
    const pixel = (x: number, y: number) =>
      Array.from(drawn.getImageData(x, y, 1, 1).data.slice(0, 3))
    return {
      pngSize,
      type: prepared.type,
      size: prepared.size,
      width: bitmap.width,
      height: bitmap.height,
      hasExif: out.some(
        (value, index) =>
          value === 0x45 &&
          out[index + 1] === 0x78 &&
          out[index + 2] === 0x69 &&
          out[index + 3] === 0x66 &&
          out[index + 4] === 0 &&
          out[index + 5] === 0,
      ),
      transparent: pixel(corner / 2, corner / 2),
      solid: pixel(side - corner / 2, side - corner / 2),
    }
  })

  expect(result.pngSize).toBeGreaterThan(10485760)
  expect(result).toMatchObject({
    type: 'image/jpeg',
    width: 2048,
    height: 2048,
    hasExif: false,
  })
  expect(result.size).toBeLessThanOrEqual(10485760)
  // White where it was transparent, and the solid #1d3557 kept, within JPEG loss.
  for (const channel of result.transparent) {
    expect(channel).toBeGreaterThanOrEqual(250)
  }
  for (const [index, expected] of [0x1d, 0x35, 0x57].entries()) {
    expect(Math.abs(result.solid[index]! - expected)).toBeLessThanOrEqual(8)
  }
})

test('[web-media/R4-S4] a GIF is returned unchanged', async ({ page }) => {
  const result = await prepare(page, { kind: 'gif', width: 3000, height: 1000 })
  expect(result).toMatchObject({ ok: true, type: 'image/gif', sameBytes: true })
})

test('[web-media/R4-S5] a photo with EXIF orientation 6 comes out upright', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name === 'phone-safari',
    'Safari orientation is live check LC3, not a proof',
  )
  const result = await prepare(page, {
    kind: 'jpeg',
    width: 2000,
    height: 1000,
    orientation: 6,
  })
  expect(result).toMatchObject({
    ok: true,
    type: 'image/jpeg',
    width: 1000,
    height: 2000,
    hasExif: false,
    copiedExif: false,
  })
})

test('[web-media/R4-S7] a JPEG cut off after its header is refused', async ({
  page,
}) => {
  const result = await prepare(page, {
    kind: 'cut-jpeg',
    width: 800,
    height: 600,
  })
  expect(result).toMatchObject({ ok: false, name: 'UnsupportedImageError' })
})

test('[web-media/R4-S8] no blob URL and no image element are used', async ({
  page,
}) => {
  await page.evaluate(() => {
    const w = window as unknown as { used: string[] }
    w.used = []
    const create = URL.createObjectURL.bind(URL)
    URL.createObjectURL = (...args) => {
      w.used.push('createObjectURL')
      return create(...args)
    }
    const element = document.createElement.bind(document)
    document.createElement = ((
      tag: string,
      options?: ElementCreationOptions,
    ) => {
      if (tag.toLowerCase() === 'img') w.used.push('img')
      return element(tag, options)
    }) as typeof document.createElement
    const Original = window.Image
    window.Image = function (...args: [number?, number?]) {
      w.used.push('Image')
      return new Original(...args)
    } as unknown as typeof Image
  })
  const jpeg = await prepare(page, {
    kind: 'jpeg',
    width: 3000,
    height: 1500,
    orientation: 1,
  })
  const png = await prepare(page, { kind: 'png', width: 3000, height: 1000 })
  expect(jpeg.ok && png.ok).toBe(true)
  const used = await page.evaluate(
    () => (window as unknown as { used: string[] }).used,
  )
  expect(used).toEqual([])
})
