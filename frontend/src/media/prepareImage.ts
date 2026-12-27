export const MAX_SIDE = 2048
export const JPEG_QUALITY = 0.85
// The server's image limit, `teachdash.media.image-max-bytes` and
// `teachdash.media.answer-max-bytes` in
// `backend/src/main/resources/application.properties`: a change of either has to
// look at this constant.
const MAX_IMAGE_BYTES = 10485760

export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'

// The one refusal of `prepareImage`: a file that is not a JPEG, PNG, WebP or GIF
// by its bytes, or one the browser cannot decode or encode. The control maps it
// to the unsupported-type message.
export class UnsupportedImageError extends Error {
  constructor(cause?: unknown) {
    super('The file is not a supported image.', { cause })
    this.name = 'UnsupportedImageError'
  }
}

const ENCODED_TYPES: readonly string[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
]

function startsWith(bytes: Uint8Array, signature: readonly number[], at = 0) {
  return signature.every((byte, index) => bytes[at + index] === byte)
}

// The image type from the first bytes, never from the declared type.
export function sniffImageType(bytes: Uint8Array): ImageType | undefined {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return 'image/png'
  }
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return 'image/webp'
  }
  if (
    startsWith(bytes, [0x47, 0x49, 0x46, 0x38]) &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return 'image/gif'
  }
  return undefined
}

// The size to draw: the longest side at most `maxSide`, the ratio kept, whole
// pixels of at least 1, never enlarged.
export function targetSize(width: number, height: number, maxSide = MAX_SIDE) {
  const scale = Math.min(1, maxSide / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

// The type and quality asked of the encoder; the Blob's own type tells what it
// produced.
export function encodingFor(type: ImageType, jpegQuality = JPEG_QUALITY) {
  return {
    type: type === 'image/gif' ? 'image/png' : type,
    quality: type === 'image/jpeg' ? jpegQuality : undefined,
  }
}

// The JPEG without its APP1 "Exif" segments: the segments after SOI are walked up
// to SOS and every other byte is kept. A non-JPEG, a truncated header or a JPEG
// with no Exif segment comes back as the same array.
export function stripExif(bytes: Uint8Array): Uint8Array {
  if (!startsWith(bytes, [0xff, 0xd8])) return bytes
  const exif = [0x45, 0x78, 0x69, 0x66, 0, 0]
  const kept: Uint8Array[] = []
  let copiedUpTo = 0
  let at = 2
  while (at + 4 <= bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1]
    if (marker === 0xda) break
    if (marker === 0xff) {
      at += 1
      continue
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      at += 2
      continue
    }
    const end = at + 2 + (bytes[at + 2] * 256 + bytes[at + 3])
    if (end > bytes.length) return bytes
    if (marker === 0xe1 && startsWith(bytes, exif, at + 4)) {
      kept.push(bytes.subarray(copiedUpTo, at))
      copiedUpTo = end
    }
    at = end
  }
  if (kept.length === 0) return bytes
  kept.push(bytes.subarray(copiedUpTo))
  const out = new Uint8Array(kept.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  for (const part of kept) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

async function withoutExif(blob: Blob): Promise<Blob> {
  if (blob.type !== 'image/jpeg') return blob
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const stripped = stripExif(bytes)
  return stripped === bytes
    ? blob
    : new Blob([stripped as BlobPart], { type: blob.type })
}

export type Bitmap = { width: number; height: number; close?: () => void }

export type ImageEngine = {
  decode(file: Blob): Promise<Bitmap>
  encode(
    bitmap: Bitmap,
    size: { width: number; height: number },
    type: string,
    quality: number | undefined,
  ): Promise<Blob | null>
}

export const browserImageEngine: ImageEngine = {
  // Upright: the Exif orientation is applied before the Exif is dropped.
  decode: (file) => createImageBitmap(file, { imageOrientation: 'from-image' }),
  encode: (bitmap, { width, height }, type, quality) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return Promise.resolve(null)
    // A JPEG has no transparency: without this, transparent pixels come out black.
    if (type === 'image/jpeg') {
      context.fillStyle = '#fff'
      context.fillRect(0, 0, width, height)
    }
    context.drawImage(bitmap as ImageBitmap, 0, 0, width, height)
    return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
  },
}

export async function prepareImageWith(
  file: Blob,
  engine: ImageEngine,
  {
    maxSide,
    quality,
  }: {
    maxSide?: number
    // Of a JPEG; a PNG or WebP takes none.
    quality?: number
  } = {},
): Promise<Blob> {
  let type: ImageType | undefined
  try {
    type = sniffImageType(new Uint8Array(await file.slice(0, 16).arrayBuffer()))
  } catch (error) {
    throw new UnsupportedImageError(error)
  }
  if (!type) throw new UnsupportedImageError()
  if (type === 'image/gif') return file
  let bitmap: Bitmap | undefined
  try {
    bitmap = await engine.decode(file)
    const wanted = encodingFor(type, quality)
    const size = targetSize(bitmap.width, bitmap.height, maxSide)
    let blob = await engine.encode(bitmap, size, wanted.type, wanted.quality)
    // A browser that cannot encode WebP gives a PNG, which may be over the limit.
    if (
      type === 'image/webp' &&
      blob?.type === 'image/png' &&
      blob.size > MAX_IMAGE_BYTES
    ) {
      const jpeg = encodingFor('image/jpeg', quality)
      blob = await engine.encode(bitmap, size, jpeg.type, jpeg.quality)
    }
    if (!blob || !ENCODED_TYPES.includes(blob.type)) {
      throw new UnsupportedImageError()
    }
    return await withoutExif(blob)
  } catch (error) {
    throw error instanceof UnsupportedImageError
      ? error
      : new UnsupportedImageError(error)
  } finally {
    bitmap?.close?.()
  }
}

// A JPEG, PNG or WebP of at most 2048 px on its longest side, re-encoded with no
// Exif segment (the browser's own one is removed too), or a GIF unchanged; anything else rejects with `UnsupportedImageError`.
// Where the browser cannot encode WebP, a WebP comes out as PNG, or as JPEG when
// that PNG is over the image limit.
// No `blob:` URL and no `<img>` are used, so the page's CSP is not touched.
export function prepareImage(file: Blob): Promise<Blob> {
  return prepareImageWith(file, browserImageEngine)
}
