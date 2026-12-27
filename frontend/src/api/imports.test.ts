import { afterEach, expect, test, vi } from 'vitest'
import { UnsupportedImageError } from '../media/prepareImage'
import {
  deleteImport,
  extractDraft,
  getImport,
  getImportLimits,
  ImportTypeError,
  listExtractors,
  listImports,
  pageImageUrl,
  prepareImportImage,
  uploadImport,
} from './imports'

const EXIF = [0xff, 0xe1, 0, 8, 0x45, 0x78, 0x69, 0x66, 0, 0]
const SCAN = [0xff, 0xda, 0, 2, 1, 2, 0xff, 0xd9]
const PLAIN_JPEG = [0xff, 0xd8, ...SCAN]
const EXIF_JPEG = [0xff, 0xd8, ...EXIF, ...SCAN]
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]
// An `eXIf` chunk after the signature.
const EXIF_PNG = [...PNG, 0, 0, 0, 2, 0x65, 0x58, 0x49, 0x66, 1, 2, 0, 0, 0, 0]
const GIF = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0, 0, 0]
const HEIC = [0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]
const PDF = [...'%PDF-1.7\nbody'].map((char) => char.charCodeAt(0))

function file(bytes: number[], name: string) {
  return new File([new Uint8Array(bytes)], name)
}

async function bytesOf(blob: Blob) {
  return [...new Uint8Array(await blob.arrayBuffer())]
}

class FakeXhr {
  static sent: { url: string; body: FormData }[] = []
  url = ''
  upload = {}
  open(_method: string, url: string) {
    this.url = url
  }
  setRequestHeader() {}
  send(body: FormData) {
    FakeXhr.sent.push({ url: this.url, body })
  }
  abort() {}
}

// The browser's decoder and canvas, which jsdom does not have: the decoder reports the size
// of the picture, the canvas writes an Exif segment into its JPEG.
function stubBrowserImaging() {
  const sizes = new Map<Blob, [number, number]>()
  const decode = vi.fn((blob: Blob) => {
    const [width, height] = sizes.get(blob)!
    return Promise.resolve({ width, height })
  })
  const encoded: {
    type: string | undefined
    quality: unknown
    width: number
    height: number
  }[] = []
  vi.stubGlobal('createImageBitmap', decode)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: () => {},
    fillRect: () => {},
  } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
    this: HTMLCanvasElement,
    done,
    type,
    quality,
  ) {
    encoded.push({
      type,
      quality,
      width: this.width,
      height: this.height,
    })
    const bytes = type === 'image/jpeg' ? EXIF_JPEG : PNG
    done(new Blob([new Uint8Array(bytes)], { type }))
  })
  return { sizes, decode, encoded }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  FakeXhr.sent = []
})

test('[web-import/R1-S6] an image is decoded upright, sent at most 4000 px long with no Exif block, and never under its own name', async () => {
  const { sizes, decode, encoded } = stubBrowserImaging()
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
  const picks = [
    // The names lie about the types.
    { picked: file(EXIF_JPEG, 'Anna.png'), size: [6000, 3000] },
    { picked: file(EXIF_PNG, 'big.jpg'), size: [6000, 3000] },
    { picked: file(EXIF_PNG, 'small.png'), size: [800, 600] },
  ] as const

  const prepared: Blob[] = []
  for (const { picked, size } of picks) {
    sizes.set(picked, [size[0], size[1]])
    const blob = await prepareImportImage(picked, ['image/jpeg', 'image/png'])
    prepared.push(blob)
    void uploadImport(blob)
  }

  expect(decode.mock.calls).toEqual(
    picks.map(({ picked }) => [picked, { imageOrientation: 'from-image' }]),
  )
  expect(encoded).toEqual([
    { type: 'image/jpeg', quality: 0.92, width: 4000, height: 2000 },
    { type: 'image/png', quality: undefined, width: 4000, height: 2000 },
    { type: 'image/png', quality: undefined, width: 800, height: 600 },
  ])
  expect(prepared.map((blob) => blob.type)).toEqual([
    'image/jpeg',
    'image/png',
    'image/png',
  ])
  expect(await bytesOf(prepared[0])).toEqual(PLAIN_JPEG)
  // The canvas's bytes, not the picked ones.
  expect(await bytesOf(prepared[1])).toEqual(PNG)
  expect(await bytesOf(prepared[2])).toEqual(PNG)
  expect(prepared.some((blob) => blob instanceof File)).toBe(false)
  expect(FakeXhr.sent.map((request) => request.url)).toEqual(
    Array(3).fill('/api/teacher/imports'),
  )
  for (const [index, { body }] of FakeXhr.sent.entries()) {
    expect([...body.keys()]).toEqual(['file'])
    const part = body.get('file') as File
    expect(part.name).toBe('upload')
    expect(await bytesOf(part)).toEqual(await bytesOf(prepared[index]))
  }
})

test('[web-import/R1-S6] a listed PDF is sent as it is, typed by its bytes and without its name', async () => {
  const { decode } = stubBrowserImaging()
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
  // The signature may stand anywhere in the first 1024 bytes.
  const bytes = [...Array<number>(1019).fill(0x20), ...PDF]

  const blob = await prepareImportImage(file(bytes, 'Anna.jpg'), [
    'application/pdf',
  ])
  void uploadImport(blob)

  expect(blob).not.toBeInstanceOf(File)
  expect(blob.type).toBe('application/pdf')
  const part = FakeXhr.sent[0].body.get('file') as File
  expect(part.name).toBe('upload')
  expect(await bytesOf(part)).toEqual(bytes)
  expect(decode).not.toHaveBeenCalled()
})

test('[web-import/R1-S13] a file of another type is refused by its bytes, an image that cannot be read apart', async () => {
  const { decode } = stubBrowserImaging()
  const listed = ['image/jpeg', 'image/png']

  for (const [refused, types] of [
    [file(GIF, 'a.png'), listed],
    [file(HEIC, 'a.jpg'), listed],
    [new File(['not an image'], 'a.jpg', { type: 'image/jpeg' }), listed],
    [file(PDF, 'a.pdf'), listed],
    [
      file([...Array<number>(1020).fill(0x20), ...PDF], 'a.pdf'),
      ['application/pdf'],
    ],
  ] as const) {
    await expect(prepareImportImage(refused, types)).rejects.toBeInstanceOf(
      ImportTypeError,
    )
  }
  expect(decode).not.toHaveBeenCalled()

  decode.mockRejectedValue(new Error('cannot decode'))
  await expect(
    prepareImportImage(file(PLAIN_JPEG, 'a.jpg'), listed),
  ).rejects.toBeInstanceOf(UnsupportedImageError)
})

function answer(body: unknown, status = 200) {
  const fetchStub = vi.fn<typeof fetch>(() =>
    Promise.resolve(
      new Response(status === 204 ? null : JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  )
  vi.stubGlobal('fetch', fetchStub)
  return fetchStub
}

const CREATED = '2026-12-01T10:15:30Z'
const EXPIRES = '2026-12-15T10:15:30Z'
const SUMMARY = {
  id: 'i1',
  contentType: 'application/pdf',
  status: 'processing',
  createdAt: CREATED,
  expiresAt: EXPIRES,
}
const DETAIL = {
  id: 'i1',
  status: 'ready',
  pageCount: 1,
  pages: [{ n: 1, width: 1240, height: 1754 }],
  createdAt: CREATED,
  expiresAt: EXPIRES,
}

test('[web-import/R1-S16] the limits are read, and a body without them throws', async () => {
  const limits = {
    types: [{ contentType: 'image/png', maxBytes: 10 }],
    quotaBytes: 200,
    usedBytes: 12,
    maxImports: 100,
    usedImports: 3,
    retentionDays: 14,
  }
  const fetchStub = answer(limits)
  expect(await getImportLimits()).toEqual(limits)
  expect(fetchStub.mock.calls[0][0]).toBe('/api/teacher/imports/limits')

  for (const broken of [
    { ...limits, maxImports: undefined },
    { ...limits, types: [{ contentType: 'image/png' }] },
    { ...limits, types: 'image/png' },
    null,
  ]) {
    answer(broken)
    await expect(getImportLimits()).rejects.toThrow()
  }
})

test('[web-import/R2-S1] a page of the list is asked for and read, an absent page count as null', async () => {
  const fetchStub = answer({ items: [SUMMARY], total: 41 })

  expect(await listImports({ page: 2, size: 20 })).toEqual({
    items: [{ ...SUMMARY, pageCount: null }],
    total: 41,
  })
  expect(fetchStub.mock.calls[0][0]).toBe('/api/teacher/imports?page=2&size=20')
})

test('[web-import/R2-S2] a list with an unknown status or another malformed item throws', async () => {
  for (const broken of [
    { items: [{ ...SUMMARY, status: 'queued' }], total: 1 },
    { items: [SUMMARY, { ...SUMMARY, id: '' }], total: 2 },
    { items: [{ ...SUMMARY, contentType: undefined }], total: 1 },
    { items: [{ ...SUMMARY, pageCount: '3' }], total: 1 },
    { items: [{ ...SUMMARY, createdAt: 'yesterday' }], total: 1 },
    { items: [{ ...SUMMARY, expiresAt: undefined }], total: 1 },
    { items: [SUMMARY] },
    {},
  ]) {
    answer(broken)
    await expect(listImports({ page: 0, size: 20 })).rejects.toThrow()
  }
})

test('[web-import/R3-S1] a ready import is read with the stored size of its pages', async () => {
  const fetchStub = answer(DETAIL)

  expect(await getImport('a/b')).toEqual(DETAIL)
  expect(fetchStub.mock.calls[0][0]).toBe('/api/teacher/imports/a%2Fb')
  expect(pageImageUrl('a/b', 2)).toBe(
    '/api/teacher/imports/a%2Fb/pages/2/image',
  )
})

test('[web-import/R3-S7] a detail with an unknown status or broken pages throws', async () => {
  const page = DETAIL.pages[0]
  for (const broken of [
    { ...DETAIL, status: 'queued' },
    { ...DETAIL, pages: undefined },
    { ...DETAIL, pages: [] },
    { ...DETAIL, pages: [{ ...page, n: 0 }] },
    { ...DETAIL, pages: [{ ...page, width: 1.5 }] },
    { ...DETAIL, pages: [{ ...page, height: '1754' }] },
  ]) {
    answer(broken)
    await expect(getImport('i1')).rejects.toThrow()
  }
})

test('[web-import/R3-S9] a processing import is read without its pages, the count only when it is a number', async () => {
  const processing = {
    ...DETAIL,
    status: 'processing',
    pageCount: undefined,
    pages: 'not read',
  }
  answer({ ...processing, pagesRendered: 4 })
  expect(await getImport('i1')).toEqual({
    ...processing,
    pageCount: null,
    pages: [],
    pagesRendered: 4,
  })

  answer({ ...processing, pagesRendered: '4' })
  expect(await getImport('i1')).not.toHaveProperty('pagesRendered')
})

test('[web-import/R3-S10] the failure code of a failed import is kept only when it is a text', async () => {
  const failed = { ...DETAIL, status: 'failed', pages: undefined }
  answer({ ...failed, failureCode: 'PDF_ENCRYPTED' })
  expect((await getImport('i1')).failureCode).toBe('PDF_ENCRYPTED')

  for (const failureCode of [undefined, null, 7]) {
    answer({ ...failed, failureCode })
    expect(await getImport('i1')).not.toHaveProperty('failureCode')
  }
})

test('[web-import/R2-S4] a delete sends one DELETE', async () => {
  const fetchStub = answer(null, 204)

  await deleteImport('a/b')

  expect(fetchStub).toHaveBeenCalledTimes(1)
  expect(fetchStub.mock.calls[0][0]).toBe('/api/teacher/imports/a%2Fb')
  expect(fetchStub.mock.calls[0][1]?.method).toBe('DELETE')
})

// Answers every request with `body`.
function answering(body: unknown) {
  const fetchMock = vi.fn(() =>
    Promise.resolve(new Response(JSON.stringify(body), { status: 200 })),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

test('[web-import/R5-S6] the types that can be extracted are read, and a body without them throws', async () => {
  answering({ types: ['gap-fill', 'theory'] })

  await expect(listExtractors()).resolves.toEqual(['gap-fill', 'theory'])

  for (const body of [null, {}, { types: 'theory' }, { types: [1] }]) {
    answering(body)
    await expect(listExtractors()).rejects.toThrow(
      'Response is not a list of extractors',
    )
  }
})

test('[web-import/R5-S6] a region is posted to its page and the draft is read, a malformed one throws', async () => {
  const request = {
    courseId: 'c1',
    rect: { x: 0.1, y: 0.1, width: 0.4, height: 0.2 },
    type: 'theory',
  }
  const payload = { text: 'A house by the river.' }
  const fetchMock = answering({
    type: 'theory',
    payload,
    title: 'Read the text.',
    answerSource: 'suggested',
  })

  await expect(extractDraft('i 1', 2, request)).resolves.toEqual({
    type: 'theory',
    payload,
    title: 'Read the text.',
    answerSource: 'suggested',
  })
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/teacher/imports/i%201/pages/2/extract',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify(request),
    }),
  )

  for (const [answerSource, read] of [
    ['page', 'page'],
    [null, null],
    [undefined, null],
  ]) {
    answering({ type: 'theory', payload, answerSource })
    await expect(extractDraft('i1', 1, request)).resolves.toEqual({
      type: 'theory',
      payload,
      title: null,
      answerSource: read,
    })
  }

  for (const body of [
    null,
    { payload },
    { type: 'theory' },
    { type: 'theory', payload: null },
    { type: 'theory', payload: 'text' },
    { type: 'theory', payload: [] },
    { type: 'theory', payload, answerSource: 'guessed' },
  ]) {
    answering(body)
    await expect(extractDraft('i1', 1, request)).rejects.toThrow(
      'Response is not a draft',
    )
  }
})
