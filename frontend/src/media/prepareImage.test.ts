import { afterEach, expect, test, vi } from 'vitest'
import {
  browserImageEngine,
  prepareImageWith,
  sniffImageType,
  stripExif,
  targetSize,
  UnsupportedImageError,
  type ImageEngine,
} from './prepareImage'

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]
const WEBP = [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]
const GIF = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0, 0, 0]
const HEIC = [0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]

function file(bytes: number[], name: string, type = '') {
  return new File([new Uint8Array(bytes)], name, { type })
}

function engine(blobType = 'image/png') {
  const encode = vi.fn<ImageEngine['encode']>(() =>
    Promise.resolve(new Blob(['x'], { type: blobType })),
  )
  const decode = vi.fn<ImageEngine['decode']>(() =>
    Promise.resolve({ width: 3000, height: 1500 }),
  )
  const stub: ImageEngine = { decode, encode }
  return { stub, decode, encode }
}

test('[web-media/R4-S6] the type comes from the bytes, not the name or the declared type', async () => {
  expect(sniffImageType(new Uint8Array(PNG))).toBe('image/png')
  expect(sniffImageType(new Uint8Array(JPEG))).toBe('image/jpeg')
  expect(sniffImageType(new Uint8Array(WEBP))).toBe('image/webp')
  expect(sniffImageType(new Uint8Array(GIF))).toBe('image/gif')

  const png = engine('image/png')
  await prepareImageWith(file(PNG, 'a.jpg', ''), png.stub)
  expect(png.encode.mock.calls[0]?.[2]).toBe('image/png')
  const jpeg = engine('image/jpeg')
  await prepareImageWith(file(JPEG, 'a.png', 'image/png'), jpeg.stub)
  expect(jpeg.encode.mock.calls[0]?.[2]).toBe('image/jpeg')

  const none = engine()
  for (const refused of [
    file(HEIC, 'a.heic', 'image/heic'),
    new File(['hello world, not an image'], 'a.png', { type: 'image/png' }),
    new File([], 'empty.png', { type: 'image/png' }),
  ]) {
    await expect(prepareImageWith(refused, none.stub)).rejects.toBeInstanceOf(
      UnsupportedImageError,
    )
  }
  expect(none.decode).not.toHaveBeenCalled()
})

test('[web-media/R4-S7] a failed decode or a null encoding is refused with the unsupported-type error', async () => {
  const failing = engine()
  failing.decode.mockRejectedValue(new Error('cannot decode'))
  await expect(
    prepareImageWith(file(JPEG, 'a.jpg'), failing.stub),
  ).rejects.toBeInstanceOf(UnsupportedImageError)

  const nulled = engine()
  nulled.encode.mockResolvedValue(null as unknown as Blob)
  await expect(
    prepareImageWith(file(JPEG, 'a.jpg'), nulled.stub),
  ).rejects.toBeInstanceOf(UnsupportedImageError)
})

test('[web-media/R4-S9] the size maths, the quality and the output type', async () => {
  expect(targetSize(3000, 1500)).toEqual({ width: 2048, height: 1024 })
  expect(targetSize(1500, 3000)).toEqual({ width: 1024, height: 2048 })
  expect(targetSize(2048, 2048)).toEqual({ width: 2048, height: 2048 })
  expect(targetSize(2049, 100)).toEqual({ width: 2048, height: 100 })
  expect(targetSize(800, 600)).toEqual({ width: 800, height: 600 })
  expect(targetSize(1, 5000)).toEqual({ width: 1, height: 2048 })

  const jpeg = engine('image/jpeg')
  const out = await prepareImageWith(file(JPEG, 'a.jpg'), jpeg.stub)
  expect(jpeg.encode).toHaveBeenCalledWith(
    expect.anything(),
    { width: 2048, height: 1024 },
    'image/jpeg',
    0.85,
  )
  expect(out.type).toBe('image/jpeg')

  const png = engine('image/png')
  await prepareImageWith(file(PNG, 'a.png'), png.stub)
  expect(png.encode.mock.calls[0]?.[3]).toBeUndefined()

  const webp = engine('image/webp')
  expect((await prepareImageWith(file(WEBP, 'a.webp'), webp.stub)).type).toBe(
    'image/webp',
  )
  const fellBack = engine('image/png')
  const fallback = await prepareImageWith(file(WEBP, 'a.webp'), fellBack.stub)
  expect(fellBack.encode.mock.calls[0]?.[2]).toBe('image/webp')
  expect(fallback.type).toBe('image/png')

  const gif = file(GIF, 'a.gif', 'image/gif')
  const untouched = engine()
  expect(await prepareImageWith(gif, untouched.stub)).toBe(gif)
  expect(untouched.decode).not.toHaveBeenCalled()
})

test('[web-media/R4-S1] an Exif APP1 segment the encoder wrote is removed, every other byte kept', async () => {
  const exif = [0xff, 0xe1, 0, 8, 0x45, 0x78, 0x69, 0x66, 0, 0]
  const jfif = [0xff, 0xe0, 0, 4, 0x4a, 0x46]
  const xmp = [0xff, 0xe1, 0, 6, 0x68, 0x74, 0x74, 0x70]
  const tail = [0xff, 0xda, 0, 2, 0x45, 0x78, 0x69, 0x66, 0, 0, 0xff, 0xd9]
  const withExif = new Uint8Array([
    0xff,
    0xd8,
    ...jfif,
    ...exif,
    ...xmp,
    ...tail,
  ])
  expect([...stripExif(withExif)]).toEqual([
    0xff,
    0xd8,
    ...jfif,
    ...xmp,
    ...tail,
  ])

  const plain = new Uint8Array([0xff, 0xd8, ...jfif, ...xmp, ...tail])
  expect(stripExif(plain)).toBe(plain)
  const notJpeg = new Uint8Array(PNG)
  expect(stripExif(notJpeg)).toBe(notJpeg)
  const cut = new Uint8Array([0xff, 0xd8, ...exif.slice(0, 7)])
  expect(stripExif(cut)).toBe(cut)

  const encoder = engine('image/jpeg')
  encoder.encode.mockResolvedValue(
    new Blob([withExif as BlobPart], { type: 'image/jpeg' }),
  )
  const out = await prepareImageWith(file(JPEG, 'a.jpg'), encoder.stub)
  expect([...new Uint8Array(await out.arrayBuffer())]).toEqual([
    0xff,
    0xd8,
    ...jfif,
    ...xmp,
    ...tail,
  ])
  expect(out.type).toBe('image/jpeg')
})

test('[web-media/R4-S1] the decoded bitmap is closed after a success, a null encode and a failed encode', async () => {
  const close = vi.fn()
  const bitmap = { width: 3000, height: 1500, close }

  const ok = engine()
  ok.decode.mockResolvedValue(bitmap)
  await prepareImageWith(file(PNG, 'a.png'), ok.stub)
  expect(close).toHaveBeenCalledTimes(1)

  const nothing = engine()
  nothing.decode.mockResolvedValue(bitmap)
  nothing.encode.mockResolvedValue(null)
  await expect(
    prepareImageWith(file(PNG, 'a.png'), nothing.stub),
  ).rejects.toBeInstanceOf(UnsupportedImageError)
  expect(close).toHaveBeenCalledTimes(2)

  const broken = engine()
  broken.decode.mockResolvedValue(bitmap)
  broken.encode.mockRejectedValue(new Error('encode failed'))
  await expect(
    prepareImageWith(file(PNG, 'a.png'), broken.stub),
  ).rejects.toBeInstanceOf(UnsupportedImageError)
  expect(close).toHaveBeenCalledTimes(3)
})

const LIMIT = 10485760

function blobOf(size: number, type: string) {
  return new Blob([new Uint8Array(size)], { type })
}

// A browser that cannot encode WebP: the first encode gives a PNG of `size`
// bytes, the second one `second`.
function fallingBack(size: number, second: Blob | null) {
  const close = vi.fn()
  const stubbed = engine()
  stubbed.decode.mockResolvedValue({ width: 3000, height: 1500, close })
  stubbed.encode
    .mockResolvedValueOnce(blobOf(size, 'image/png'))
    .mockResolvedValueOnce(second)
  return { ...stubbed, close }
}

test('[web-media/R4-S11] a WebP whose PNG is over the limit is encoded again as JPEG', async () => {
  const jpeg = new Blob([new Uint8Array(JPEG)], { type: 'image/jpeg' })
  const stubbed = fallingBack(LIMIT + 1, jpeg)
  const webp = file(WEBP, 'a.webp')

  const out = await prepareImageWith(webp, stubbed.stub)

  expect(stubbed.encode).toHaveBeenCalledTimes(2)
  expect(stubbed.encode.mock.calls[1]?.slice(1)).toEqual([
    { width: 2048, height: 1024 },
    'image/jpeg',
    0.85,
  ])
  expect(out).toBe(jpeg)
  expect(out).not.toBe(webp)
  expect(stubbed.close).toHaveBeenCalledTimes(1)
  expect(stubbed.close.mock.invocationCallOrder[0]).toBeGreaterThan(
    stubbed.encode.mock.invocationCallOrder[1]!,
  )
})

test('[web-media/R4-S11] a PNG of exactly the limit is kept', async () => {
  const stubbed = fallingBack(LIMIT, blobOf(1, 'image/jpeg'))

  const out = await prepareImageWith(file(WEBP, 'a.webp'), stubbed.stub)

  expect(stubbed.encode).toHaveBeenCalledTimes(1)
  expect([out.type, out.size]).toEqual(['image/png', LIMIT])
})

test('[web-media/R4-S11] a PNG input with a result over the limit stays PNG', async () => {
  const stubbed = fallingBack(LIMIT + 1, blobOf(1, 'image/jpeg'))

  const out = await prepareImageWith(file(PNG, 'a.png'), stubbed.stub)

  expect(stubbed.encode).toHaveBeenCalledTimes(1)
  expect([out.type, out.size]).toEqual(['image/png', LIMIT + 1])
})

test('[web-media/R4-S11] the Exif segment of the second JPEG is removed', async () => {
  const exif = [0xff, 0xe1, 0, 8, 0x45, 0x78, 0x69, 0x66, 0, 0]
  const tail = [0xff, 0xda, 0, 2, 0xff, 0xd9]
  const stubbed = fallingBack(
    LIMIT + 1,
    new Blob([new Uint8Array([0xff, 0xd8, ...exif, ...tail])], {
      type: 'image/jpeg',
    }),
  )

  const out = await prepareImageWith(file(WEBP, 'a.webp'), stubbed.stub)

  expect([...new Uint8Array(await out.arrayBuffer())]).toEqual([
    0xff,
    0xd8,
    ...tail,
  ])
})

test('[web-media/R4-S7] a null second encoding is refused and the bitmap closed once', async () => {
  const stubbed = fallingBack(LIMIT + 1, null)

  await expect(
    prepareImageWith(file(WEBP, 'a.webp'), stubbed.stub),
  ).rejects.toBeInstanceOf(UnsupportedImageError)
  expect(stubbed.encode).toHaveBeenCalledTimes(2)
  expect(stubbed.close).toHaveBeenCalledTimes(1)
})

test('[web-media/R4-S3] a WebP the browser encodes as WebP is kept, however large', async () => {
  const stubbed = engine()
  stubbed.encode.mockResolvedValue(blobOf(LIMIT + 1, 'image/webp'))

  const out = await prepareImageWith(file(WEBP, 'a.webp'), stubbed.stub)

  expect(stubbed.encode).toHaveBeenCalledTimes(1)
  expect([out.type, out.size]).toEqual(['image/webp', LIMIT + 1])
})

afterEach(() => vi.restoreAllMocks())

test('[web-media/R4-S11] the canvas paints white under the drawing for a JPEG only', async () => {
  const steps: unknown[][] = []
  const context = {
    fillStyle: '',
    fillRect(...args: number[]) {
      steps.push(['fillRect', this.fillStyle, ...args])
    },
    drawImage: () => steps.push(['drawImage']),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) =>
    done(new Blob(['x'])),
  )
  const paint = async (type: string) => {
    steps.length = 0
    await browserImageEngine.encode(
      { width: 40, height: 20 },
      { width: 40, height: 20 },
      type,
      undefined,
    )
    return [...steps]
  }

  expect(await paint('image/jpeg')).toEqual([
    ['fillRect', '#fff', 0, 0, 40, 20],
    ['drawImage'],
  ])
  expect(await paint('image/png')).toEqual([['drawImage']])
  expect(await paint('image/webp')).toEqual([['drawImage']])
})
