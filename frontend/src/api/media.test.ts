import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  ApiError,
  apiRequest,
  parseProblemResponse,
  setForbiddenHandler,
  setUnauthorizedHandler,
  startSessionEpoch,
} from './client'
import { ACCEPT } from './headers'
import { getMediaLimits, uploadMedia } from './media'

class FakeXhr {
  static instances: FakeXhr[] = []
  method = ''
  url = ''
  headers: Record<string, string> = {}
  body: unknown
  status = 0
  responseText = ''
  contentType: string | null = null
  aborted = false
  upload: { onprogress: ((event: unknown) => void) | null } = {
    onprogress: null,
  }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  onloadend: (() => void) | null = null

  constructor() {
    FakeXhr.instances.push(this)
  }
  open(method: string, url: string) {
    this.method = method
    this.url = url
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value
  }
  getResponseHeader(name: string) {
    return name === 'Content-Type' ? this.contentType : null
  }
  send(body: unknown) {
    this.body = body
  }
  abort() {
    this.aborted = true
  }
  answer(status: number, contentType: string | null, text: string) {
    this.status = status
    this.contentType = contentType
    this.responseText = text
    this.onload?.()
    this.onloadend?.()
  }
}

const PROBLEM = 'application/problem+json'
const RESULT = {
  id: 'm1',
  kind: 'image',
  contentType: 'image/png',
  sizeBytes: 123,
}

function lastXhr(): FakeXhr {
  return FakeXhr.instances[FakeXhr.instances.length - 1]
}

async function failureOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('expected a failure')
}

beforeEach(() => {
  FakeXhr.instances = []
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
  document.cookie = 'XSRF-TOKEN=abc; path=/'
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  setUnauthorizedHandler(undefined)
  setForbiddenHandler(undefined)
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
})

test('[web-media/R2-S1] uploadMedia sends the multipart request and returns the result', async () => {
  const runs: Array<[string, Blob]> = [
    ['/api/teacher/media', new File(['x'], 'a.png', { type: 'image/png' })],
    ['/api/student/media', new Blob(['y'], { type: 'image/png' })],
  ]
  for (const [endpoint, file] of runs) {
    const promise = uploadMedia(endpoint, file)
    const xhr = lastXhr()
    xhr.answer(201, 'application/json', JSON.stringify(RESULT))
    await expect(promise).resolves.toEqual(RESULT)
    expect(FakeXhr.instances.filter((x) => x.url === endpoint)).toHaveLength(1)
    expect(xhr.method).toBe('POST')
    expect(xhr.headers['X-XSRF-TOKEN']).toBe('abc')
    expect(xhr.headers.Accept).toBe(ACCEPT)
    const part = (xhr.body as FormData).get('file') as File
    expect(part).toBeInstanceOf(Blob)
    expect(part.name).toBeTruthy()
    expect(part.size).toBe(file.size)
  }
})

test('[web-media/R2-S2] uploadMedia reports progress', () => {
  const onProgress = vi.fn()
  void uploadMedia('/api/teacher/media', new Blob(['x']), { onProgress })
  const fire = lastXhr().upload.onprogress as (event: unknown) => void
  fire({ lengthComputable: true, loaded: 0, total: 1000 })
  fire({ lengthComputable: true, loaded: 420, total: 1000 })
  fire({ lengthComputable: false, loaded: 500, total: 0 })
  fire({ lengthComputable: true, loaded: 1000, total: 1000 })
  expect(onProgress.mock.calls).toEqual([
    [0, 1000],
    [420, 1000],
    [1000, 1000],
  ])
})

test('[web-client/R51-S10] A file upload and a live stream have no limit', async () => {
  // given an upload that is not finished
  vi.useFakeTimers()
  const settled = vi.fn()
  const promise = uploadMedia('/api/teacher/media', new Blob(['x']))
  void promise.then(settled, settled)

  // when more than 30 seconds pass
  await vi.advanceTimersByTimeAsync(10 * 60_000)

  // then it is not cancelled, shows no error, and completes when the server answers
  expect(lastXhr().aborted).toBe(false)
  expect(settled).not.toHaveBeenCalled()
  lastXhr().answer(201, 'application/json', JSON.stringify(RESULT))
  await expect(promise).resolves.toEqual(RESULT)
})

test('[web-media/R2-S3] The abort signal cancels the request', async () => {
  const controller = new AbortController()
  const promise = uploadMedia('/api/teacher/media', new Blob(['x']), {
    signal: controller.signal,
  })
  const xhr = lastXhr()
  controller.abort()
  const error = await failureOf(promise)
  expect(xhr.aborted).toBe(true)
  expect(error).not.toBeInstanceOf(ApiError)

  const before = FakeXhr.instances.length
  const early = new AbortController()
  early.abort()
  const second = await failureOf(
    uploadMedia('/api/teacher/media', new Blob(['x']), {
      signal: early.signal,
    }),
  )
  expect(FakeXhr.instances).toHaveLength(before)
  expect(second).not.toBeInstanceOf(ApiError)
})

test('[web-media/R2-S4] A 401 or a 403 FORBIDDEN from an upload calls the session handlers', async () => {
  const unauthorized = vi.fn()
  let forbiddenDone = false
  const forbidden = vi.fn(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
    forbiddenDone = true
  })
  setUnauthorizedHandler(unauthorized)
  setForbiddenHandler(forbidden)
  const body = (code: string) => JSON.stringify({ code })
  const sentFrom = {
    pathname: window.location.pathname,
    search: window.location.search,
  }

  const p401 = uploadMedia('/api/teacher/media', new Blob(['x']))
  lastXhr().answer(401, PROBLEM, body('UNAUTHENTICATED'))
  const e401 = (await failureOf(p401)) as ApiError
  expect(e401.status).toBe(401)
  expect(e401.code).toBe('UNAUTHENTICATED')
  expect(unauthorized).toHaveBeenCalledTimes(1)
  expect(unauthorized).toHaveBeenCalledWith(sentFrom)

  const p403 = uploadMedia('/api/teacher/media', new Blob(['x']))
  lastXhr().answer(403, PROBLEM, body('FORBIDDEN'))
  const e403 = (await failureOf(p403)) as ApiError
  expect(forbiddenDone).toBe(true)
  expect(e403.code).toBe('FORBIDDEN')
  expect(forbidden).toHaveBeenCalledTimes(1)
  expect(forbidden).toHaveBeenCalledWith(sentFrom)

  const csrf = uploadMedia('/api/teacher/media', new Blob(['x']))
  lastXhr().answer(403, PROBLEM, body('CSRF_INVALID'))
  await failureOf(csrf)
  expect(forbidden).toHaveBeenCalledTimes(1)

  unauthorized.mockClear()
  forbidden.mockClear()
  const moved401 = uploadMedia('/api/teacher/media', new Blob(['x']))
  const moved403 = uploadMedia('/api/teacher/media', new Blob(['x']))
  startSessionEpoch()
  FakeXhr.instances[FakeXhr.instances.length - 2].answer(
    401,
    PROBLEM,
    body('UNAUTHENTICATED'),
  )
  lastXhr().answer(403, PROBLEM, body('FORBIDDEN'))
  await failureOf(moved401)
  await failureOf(moved403)
  expect(unauthorized).not.toHaveBeenCalled()
  expect(forbidden).not.toHaveBeenCalled()
})

test('[web-media/R2-S5] Status 0 is a network error', async () => {
  const viaError = uploadMedia('/api/teacher/media', new Blob(['x']))
  lastXhr().onerror?.()
  const first = (await failureOf(viaError)) as ApiError
  expect(first).toBeInstanceOf(ApiError)
  expect(first.status).toBeUndefined()
  expect(first.isProblem).toBe(false)

  const viaEnd = uploadMedia('/api/teacher/media', new Blob(['x']))
  lastXhr().onloadend?.()
  const second = (await failureOf(viaEnd)) as ApiError
  expect(second).toBeInstanceOf(ApiError)
  expect(second.status).toBeUndefined()
  expect(second.isProblem).toBe(false)
})

test('[web-media/R2-S6] A failed answer becomes an ApiError like apiRequest builds it', async () => {
  const cases: Array<[number, string, string]> = [
    [413, PROBLEM, '{"code":"FILE_TOO_LARGE","limitBytes":10485760}'],
    [409, PROBLEM, '{"code":"MEDIA_QUOTA_EXCEEDED","limitBytes":1073741824}'],
    [415, PROBLEM, '{"code":"UNSUPPORTED_FILE_TYPE"}'],
    [413, 'text/html', '<html>too big</html>'],
  ]
  for (const [status, contentType, text] of cases) {
    const promise = uploadMedia('/api/teacher/media', new Blob(['x']))
    lastXhr().answer(status, contentType, text)
    const error = (await failureOf(promise)) as ApiError
    const expected = parseProblemResponse(status, contentType, text)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(status)
    expect(error.code).toBe(expected.code)
    expect(error.message).toBe(expected.message)
    expect(error.limitBytes).toBe(expected.limitBytes)
  }
  const bare = parseProblemResponse(413, 'text/html', '<html></html>')
  expect(bare.code).toBeUndefined()
  expect(bare.limitBytes).toBeUndefined()
  expect(
    parseProblemResponse(
      413,
      PROBLEM,
      '{"code":"FILE_TOO_LARGE","limitBytes":5}',
    ).limitBytes,
  ).toBe(5)
})

test('[web-client/R5-S8] The upload builds the same ApiError as the request', async () => {
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  const answers: Array<[number, string, string]> = [
    [
      413,
      PROBLEM,
      JSON.stringify({
        code: 'VALIDATION_FAILED',
        errors: [{ field: 'file', code: 'TOO_LARGE' }],
        limitBytes: 99,
      }),
    ],
    [400, PROBLEM, '{not json'],
    [502, 'text/html', '<html></html>'],
  ]
  for (const [status, contentType, text] of answers) {
    fetchMock.mockResolvedValueOnce(
      new Response(text, { status, headers: { 'Content-Type': contentType } }),
    )
    const fromRequest = (await failureOf(
      apiRequest('x', { method: 'POST' }),
    )) as ApiError
    const promise = uploadMedia('/api/teacher/media', new Blob(['x']))
    lastXhr().answer(status, contentType, text)
    const fromUpload = (await failureOf(promise)) as ApiError
    const fromParser = parseProblemResponse(status, contentType, text)
    for (const error of [fromRequest, fromUpload]) {
      expect(error.status).toBe(fromParser.status)
      expect(error.code).toBe(fromParser.code)
      expect(error.message).toBe(fromParser.message)
      expect(error.fieldErrors).toEqual(fromParser.fieldErrors)
      expect(error.limitBytes).toBe(fromParser.limitBytes)
      expect(error.isProblem).toBe(fromParser.isProblem)
    }
  }
})

const LIMITS = {
  image: { maxBytes: 10485760, types: ['image/png'] },
  audio: { maxBytes: 31457280, types: ['audio/mpeg'] },
  usedBytes: 125829120,
  quotaBytes: 1073741824,
}

function answerLimits(text: string) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(text)))
}

test.each([
  ['the backend limits', LIMITS],
  ['limits of 0', { ...LIMITS, usedBytes: 0, quotaBytes: 0 }],
  ['a use above the quota', { ...LIMITS, usedBytes: 2000000000 }],
])('getMediaLimits takes %s', async (_name, body) => {
  answerLimits(JSON.stringify(body))
  await expect(getMediaLimits()).resolves.toEqual(body)
})

test.each<[string, unknown]>([
  ['null', null],
  ['an empty object', {}],
  ['no image', { ...LIMITS, image: undefined }],
  ['no audio', { ...LIMITS, audio: null }],
  [
    'an image maxBytes that is not a number',
    { ...LIMITS, image: { ...LIMITS.image, maxBytes: '1' } },
  ],
  ['no audio maxBytes', { ...LIMITS, audio: { types: LIMITS.audio.types } }],
  ['a usedBytes that is not a number', { ...LIMITS, usedBytes: '1' }],
  ['a quotaBytes that is not a number', { ...LIMITS, quotaBytes: null }],
  [
    'image types that are not a list',
    { ...LIMITS, image: { ...LIMITS.image, types: 'image/png' } },
  ],
  [
    'audio types that are not strings',
    { ...LIMITS, audio: { ...LIMITS.audio, types: ['audio/mpeg', 1] } },
  ],
])('getMediaLimits rejects %s', async (_name, body) => {
  answerLimits(JSON.stringify(body))
  await expect(getMediaLimits()).rejects.toThrow('not media limits')
})

test('getMediaLimits rejects a number that is not finite', async () => {
  answerLimits(JSON.stringify(LIMITS).replace('1073741824', '1e999'))
  await expect(getMediaLimits()).rejects.toThrow('not media limits')
})

test.each([
  ['a kind that is not a string', { ...RESULT, kind: 1 }, { kind: '' }],
  [
    'no contentType',
    { ...RESULT, contentType: undefined },
    { contentType: '' },
  ],
  ['a numeric id', { ...RESULT, id: 7 }, { id: '7' }],
])('uploadMedia takes %s', async (_name, body, expected) => {
  const promise = uploadMedia('/api/teacher/media', new Blob(['x']))
  lastXhr().answer(201, 'application/json', JSON.stringify(body))
  await expect(promise).resolves.toEqual({ ...RESULT, ...expected })
})

test.each([
  ['a body that is not JSON', '<html></html>'],
  ['a null body', 'null'],
  ['no id', JSON.stringify({ ...RESULT, id: undefined })],
  ['an empty id', JSON.stringify({ ...RESULT, id: '' })],
  ['no sizeBytes', JSON.stringify({ ...RESULT, sizeBytes: undefined })],
  [
    'a sizeBytes that is not a number',
    JSON.stringify({ ...RESULT, sizeBytes: '123' }),
  ],
  [
    'a sizeBytes that is not finite',
    JSON.stringify(RESULT).replace('123', '1e999'),
  ],
])('uploadMedia rejects %s with the status', async (_name, text) => {
  const promise = uploadMedia('/api/teacher/media', new Blob(['x']))
  lastXhr().answer(201, 'application/json', text)
  const error = (await failureOf(promise)) as ApiError
  expect(error).toBeInstanceOf(ApiError)
  expect(error.status).toBe(201)
})
