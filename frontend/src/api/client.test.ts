import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import i18n from '../i18n'
import {
  ApiError,
  apiRequest,
  errorMessage,
  messageForCode,
  parseProblemResponse,
  setForbiddenHandler,
  setUnauthorizedHandler,
} from './client'
import { extractDraft } from './imports'
import { translatePreviewItem, translateStudentItem } from './translate'

function problem(
  code: unknown,
  status = 401,
  contentType = 'application/problem+json',
) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': contentType },
  })
}

async function failureOf(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError)
    return error as ApiError
  }
  throw new Error('expected the request to fail')
}

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
})

test('[web-client/R4-S1] State-changing request carries the CSRF token', async () => {
  // given
  document.cookie = 'XSRF-TOKEN=abc; path=/'
  fetchMock.mockResolvedValue(new Response('{}', { status: 200 }))

  // when
  await apiRequest('auth/login', { method: 'POST', body: { email: 'a@b.c' } })

  // then
  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe('/api/auth/login')
  expect(init.method).toBe('POST')
  expect(init.headers['X-XSRF-TOKEN']).toBe('abc')
})

test('[web-client/R5-S1] Known problem code gives its translated message', async () => {
  // given
  fetchMock.mockResolvedValue(problem('WRONG_PASSWORD'))

  // when
  const error = await failureOf(apiRequest('auth/login', { method: 'POST' }))

  // then
  expect(error.message).toBe(en.errors.WRONG_PASSWORD)
  expect(error.message).not.toBe(en.errors.generic)
  expect(error.code).toBe('WRONG_PASSWORD')
  expect(error.status).toBe(401)
  expect(error.isProblem).toBe(true)
})

test('[web-client/R5-S4] Failed login message does not repeat the link hint', async () => {
  // given
  fetchMock.mockResolvedValue(problem('INVALID_CREDENTIALS'))

  // when
  const error = await failureOf(apiRequest('auth/login', { method: 'POST' }))

  // then
  expect(error.message).toBe(en.errors.INVALID_CREDENTIALS)
  expect(error.message).not.toMatch(/link|set a password|set password|forgot/i)
})

test('[web-client/R5-S2] Unknown code or non-problem response gives the generic message', async () => {
  const cases: Array<
    [string, () => Response | Promise<never>, boolean, string]
  > = [
    [
      'unknown code',
      () => problem('NO_SUCH_CODE', 400),
      true,
      en.errors.generic,
    ],
    ['missing code', () => problem(undefined, 400), true, en.errors.generic],
    ['non-string code', () => problem(42, 400), true, en.errors.generic],
    [
      'prototype key as code',
      () => problem('constructor', 400),
      true,
      en.errors.generic,
    ],
    [
      'problem with charset and different case',
      () =>
        problem(
          'WRONG_PASSWORD',
          401,
          'Application/Problem+JSON; charset=UTF-8',
        ),
      true,
      en.errors.WRONG_PASSWORD,
    ],
    [
      'plain 502 page',
      () =>
        new Response('<html>Bad Gateway</html>', {
          status: 502,
          headers: { 'Content-Type': 'text/html' },
        }),
      false,
      en.errors.generic,
    ],
    [
      'plain JSON with a known code',
      () =>
        new Response(JSON.stringify({ code: 'WRONG_PASSWORD' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }),
      false,
      en.errors.generic,
    ],
    [
      'malformed problem body',
      () =>
        new Response('{not json', {
          status: 500,
          headers: { 'Content-Type': 'application/problem+json' },
        }),
      true,
      en.errors.generic,
    ],
    [
      'network failure',
      () => Promise.reject(new TypeError('Failed to fetch')),
      false,
      en.errors.generic,
    ],
  ]

  for (const [
    name,
    makeResponse,
    expectedIsProblem,
    expectedMessage,
  ] of cases) {
    // given
    fetchMock.mockImplementationOnce(async () => makeResponse())

    // when
    const error = await failureOf(apiRequest('me'))

    // then
    expect(error.message, name).toBe(expectedMessage)
    expect(error.isProblem, name).toBe(expectedIsProblem)
  }
})

test('CSRF cookie with a similar name is ignored', async () => {
  document.cookie = 'NOT_XSRF-TOKEN=x; path=/'
  fetchMock.mockResolvedValue(new Response('{}', { status: 200 }))

  await apiRequest('auth/login', { method: 'POST' })

  expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('X-XSRF-TOKEN')
  document.cookie =
    'NOT_XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
})

test('CSRF token containing = is sent whole', async () => {
  document.cookie = 'XSRF-TOKEN=a=b==; path=/'
  fetchMock.mockResolvedValue(new Response('{}', { status: 200 }))

  await apiRequest('auth/login', { method: 'POST' })

  expect(fetchMock.mock.calls[0][1].headers['X-XSRF-TOKEN']).toBe('a=b==')
})

test('CSRF token with a stray percent sign is sent as is', async () => {
  document.cookie = 'XSRF-TOKEN=50%; path=/'
  fetchMock.mockResolvedValue(new Response('{}', { status: 200 }))

  await apiRequest('auth/login', { method: 'POST' })

  expect(fetchMock.mock.calls[0][1].headers['X-XSRF-TOKEN']).toBe('50%')
})

test('GET request has no CSRF header', async () => {
  document.cookie = 'XSRF-TOKEN=abc; path=/'
  fetchMock.mockResolvedValue(new Response('{}', { status: 200 }))

  await apiRequest('me')

  expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('X-XSRF-TOKEN')
})

test('State-changing request without the cookie has no CSRF header', async () => {
  fetchMock.mockResolvedValue(new Response('{}', { status: 200 }))

  await apiRequest('auth/login', { method: 'POST' })

  expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('X-XSRF-TOKEN')
})

test('Request asks for problem and JSON responses', async () => {
  fetchMock.mockResolvedValue(new Response('{}', { status: 200 }))

  await apiRequest('me')

  const [, init] = fetchMock.mock.calls[0]
  expect(init.headers.Accept).toBe('application/problem+json, application/json')
})

test('A deliberate cancel is rethrown as the original AbortError', async () => {
  const controller = new AbortController()
  fetchMock.mockImplementation(
    (_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () =>
          reject(init.signal?.reason),
        )
      }),
  )

  const request = apiRequest('me', { signal: controller.signal })
  controller.abort()

  await expect(request).rejects.toMatchObject({ name: 'AbortError' })
  await expect(request).rejects.not.toBeInstanceOf(ApiError)
})

test('A cancel during the body read is rethrown as the original AbortError', async () => {
  const cancel = new DOMException('The operation was aborted', 'AbortError')
  const controller = new AbortController()
  controller.abort(cancel)
  const response = problem('WRONG_PASSWORD')
  vi.spyOn(response, 'text').mockRejectedValue(cancel)
  fetchMock.mockResolvedValue(response)

  await expect(apiRequest('me', { signal: controller.signal })).rejects.toBe(
    cancel,
  )
})

test('A failed body read becomes an ApiError that is not a problem and keeps the cause', async () => {
  const timeout = new DOMException('signal timed out', 'TimeoutError')
  const response = problem('WRONG_PASSWORD')
  vi.spyOn(response, 'text').mockRejectedValue(timeout)
  fetchMock.mockResolvedValue(response)

  const error = await failureOf(apiRequest('me'))

  expect(error.status).toBe(401)
  expect(error.code).toBeUndefined()
  expect(error.isProblem).toBe(false)
  expect(error.cause).toBe(timeout)
})

test('A complete body that is not valid JSON stays a problem with the generic message', async () => {
  fetchMock.mockResolvedValue(
    new Response('not json', {
      status: 401,
      headers: { 'Content-Type': 'application/problem+json' },
    }),
  )

  const error = await failureOf(apiRequest('me'))

  expect(error.isProblem).toBe(true)
  expect(error.code).toBeUndefined()
  expect(error.message).toBe(en.errors.generic)
})

test('A timeout becomes an ApiError that keeps the original error as cause', async () => {
  const timeout = new DOMException('signal timed out', 'TimeoutError')
  fetchMock.mockRejectedValue(timeout)

  const error = await failureOf(apiRequest('me'))

  expect(error.message).toBe(en.errors.generic)
  expect(error.status).toBeUndefined()
  expect(error.cause).toBe(timeout)
})

test('A network failure keeps the original error as cause', async () => {
  const failure = new TypeError('Failed to fetch')
  fetchMock.mockRejectedValue(failure)

  const error = await failureOf(apiRequest('me'))

  expect(error.cause).toBe(failure)
})

function pendingUntilAborted() {
  fetchMock.mockImplementation(
    (_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () =>
          reject(init.signal?.reason),
        )
      }),
  )
}

test('A cancel with a custom reason is rethrown as it is', async () => {
  const controller = new AbortController()
  const reason = new Error('route changed')
  pendingUntilAborted()

  const request = apiRequest('me', { signal: controller.signal })
  controller.abort(reason)

  await expect(request).rejects.toBe(reason)
})

test('A timeout on the fetch path becomes an ApiError that is not a problem', async () => {
  const controller = new AbortController()
  const reason = new DOMException('', 'TimeoutError')
  pendingUntilAborted()

  const request = apiRequest('me', { signal: controller.signal })
  controller.abort(reason)

  const error = await failureOf(request)
  expect(error.isProblem).toBe(false)
  expect(error.cause).toBe(reason)
})

test('A cancel with a custom reason during the body read is rethrown as it is', async () => {
  const controller = new AbortController()
  const reason = new Error('route changed')
  fetchMock.mockImplementation(async () => {
    controller.abort(reason)
    const response = problem('WRONG_PASSWORD')
    vi.spyOn(response, 'text').mockRejectedValue(reason)
    return response
  })

  await expect(apiRequest('me', { signal: controller.signal })).rejects.toBe(
    reason,
  )
})

test('A timeout during the body read becomes an ApiError that is not a problem', async () => {
  const controller = new AbortController()
  const reason = new DOMException('', 'TimeoutError')
  fetchMock.mockImplementation(async () => {
    controller.abort(reason)
    const response = problem('WRONG_PASSWORD')
    vi.spyOn(response, 'text').mockRejectedValue(reason)
    return response
  })

  const error = await failureOf(apiRequest('me', { signal: controller.signal }))

  expect(error.isProblem).toBe(false)
  expect(error.cause).toBe(reason)
})

test('A network failure with a signal that is not aborted becomes an ApiError', async () => {
  const controller = new AbortController()
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

  const error = await failureOf(apiRequest('me', { signal: controller.signal }))

  expect(error.isProblem).toBe(false)
})

test('A non-problem error response has its body cancelled', async () => {
  const response = new Response('<html>Bad Gateway</html>', {
    status: 502,
    headers: { 'Content-Type': 'text/html' },
  })
  const cancel = vi.spyOn(response.body!, 'cancel')
  fetchMock.mockResolvedValue(response)

  const error = await failureOf(apiRequest('me'))

  expect(cancel).toHaveBeenCalledTimes(1)
  expect(error.status).toBe(502)
  expect(error.isProblem).toBe(false)
})

test('A body cancel that fails or hangs does not replace or delay the error', async () => {
  const cancels: Array<() => Promise<void>> = [
    () => Promise.reject(new TypeError('cancel failed')),
    () => new Promise<void>(() => undefined),
    () => {
      throw new TypeError('cancel threw')
    },
  ]
  for (const cancelBody of cancels) {
    const response = new Response('<html>Bad Gateway</html>', {
      status: 502,
      headers: { 'Content-Type': 'text/html' },
    })
    vi.spyOn(response.body!, 'cancel').mockImplementation(cancelBody)
    fetchMock.mockResolvedValueOnce(response)

    const error = await failureOf(apiRequest('me'))

    expect(error.status).toBe(502)
    expect(error.isProblem).toBe(false)
  }
})

test('Credentials are passed to fetch only when the caller sets them', async () => {
  fetchMock.mockResolvedValue(new Response('{}', { status: 200 }))

  await apiRequest('me', { credentials: 'omit' })
  await apiRequest('me')

  expect(fetchMock.mock.calls[0][1].credentials).toBe('omit')
  expect(fetchMock.mock.calls[1][1].credentials).toBeUndefined()
})

test('onUnauthorized is called on a 401 from an ordinary request', async () => {
  // given
  const handler = vi.fn()
  setUnauthorizedHandler(handler)
  fetchMock.mockResolvedValue(problem('UNAUTHENTICATED'))

  // when
  const error = await failureOf(apiRequest('courses'))

  // then
  setUnauthorizedHandler(undefined)
  expect(error.status).toBe(401)
  expect(handler).toHaveBeenCalledTimes(1)
  expect(handler).toHaveBeenCalledWith({ pathname: '/', search: '' })
})

test('onUnauthorized is not called on a request with sessionCheck: false', async () => {
  // given
  const handler = vi.fn()
  setUnauthorizedHandler(handler)
  fetchMock.mockImplementation(() =>
    Promise.resolve(problem('UNAUTHENTICATED')),
  )

  // when
  for (const path of ['auth/login', 'auth/logout', 'password-links']) {
    await failureOf(apiRequest(path, { method: 'POST', sessionCheck: false }))
  }
  await failureOf(apiRequest('me', { sessionCheck: false }))

  // then
  setUnauthorizedHandler(undefined)
  expect(handler).not.toHaveBeenCalled()
})

test('onUnauthorized is called on a 401 from any path without sessionCheck: false', async () => {
  // given
  const handler = vi.fn()
  setUnauthorizedHandler(handler)
  fetchMock.mockImplementation(() =>
    Promise.resolve(problem('UNAUTHENTICATED')),
  )

  // when
  for (const path of ['auth/login', 'auth/logout', 'password-links']) {
    await failureOf(apiRequest(path, { method: 'POST' }))
  }
  await failureOf(apiRequest('me'))

  // then
  setUnauthorizedHandler(undefined)
  expect(handler).toHaveBeenCalledTimes(4)
})

test('onUnauthorized is called on a 401 from PATCH me', async () => {
  // given
  const handler = vi.fn()
  setUnauthorizedHandler(handler)
  fetchMock.mockResolvedValue(problem('UNAUTHENTICATED'))

  // when
  await failureOf(apiRequest('me', { method: 'PATCH', body: {} }))

  // then
  setUnauthorizedHandler(undefined)
  expect(handler).toHaveBeenCalledTimes(1)
})

test('onUnauthorized is not called on a 401 from GET me with sessionCheck: false', async () => {
  // given
  const handler = vi.fn()
  setUnauthorizedHandler(handler)
  fetchMock.mockResolvedValue(problem('UNAUTHENTICATED'))

  // when
  await failureOf(apiRequest('me', { sessionCheck: false }))

  // then
  setUnauthorizedHandler(undefined)
  expect(handler).not.toHaveBeenCalled()
})

test('onUnauthorized is not called for other failures', async () => {
  // given
  const handler = vi.fn()
  setUnauthorizedHandler(handler)
  fetchMock.mockResolvedValue(problem('FORBIDDEN', 403))

  // when
  await failureOf(apiRequest('courses'))

  // then
  setUnauthorizedHandler(undefined)
  expect(handler).not.toHaveBeenCalled()
})

function problemWithBody(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 400,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

test('[web-client/R5-S5] Field errors reach the caller', async () => {
  // given
  fetchMock.mockResolvedValue(
    problemWithBody({
      status: 400,
      code: 'VALIDATION_FAILED',
      errors: [
        { field: 'email', code: 'INVALID_FORMAT' },
        { field: 'name', code: 'TOO_LONG' },
      ],
    }),
  )

  // when
  const error = await failureOf(apiRequest('teachers', { method: 'POST' }))

  // then
  expect(error.message).toBe(en.errors.VALIDATION_FAILED)
  expect(error.fieldErrors).toEqual([
    { field: 'email', code: 'INVALID_FORMAT' },
    { field: 'name', code: 'TOO_LONG' },
  ])
})

test('[web-client/R5-S6] Broken field errors are left out', async () => {
  const cases: [unknown, { field: string; code: string }[]][] = [
    [undefined, []],
    ['x', []],
    [[], []],
    [
      [
        { field: 1, code: 'REQUIRED' },
        { field: 'name' },
        { field: 'email', code: 'REQUIRED' },
      ],
      [{ field: 'email', code: 'REQUIRED' }],
    ],
  ]
  for (const [errors, expected] of cases) {
    // given
    fetchMock.mockResolvedValue(
      problemWithBody({ status: 400, code: 'VALIDATION_FAILED', errors }),
    )

    // when
    const error = await failureOf(apiRequest('teachers', { method: 'POST' }))

    // then
    expect(error.message).toBe(en.errors.VALIDATION_FAILED)
    expect(error.fieldErrors).toEqual(expected)
  }
})

test('[web-client/R2-S4] Deactivated target account has its own message', async () => {
  // given
  fetchMock.mockResolvedValue(problem('TARGET_ACCOUNT_DEACTIVATED', 409))

  // when
  const error = await failureOf(apiRequest('x', { method: 'POST' }))

  // then
  expect(error.message).toBe(
    'This account is deactivated, so a new link cannot be created.',
  )
  expect(error.message).toBe(en.errors.TARGET_ACCOUNT_DEACTIVATED)
  expect(error.message).not.toBe(en.errors.generic)
})

test('[web-client/R2-S5] Deactivated target account has its Russian message', async () => {
  // given
  await i18n.changeLanguage('ru')
  fetchMock.mockResolvedValue(problem('TARGET_ACCOUNT_DEACTIVATED', 409))

  try {
    // when
    const error = await failureOf(apiRequest('x', { method: 'POST' }))

    // then
    expect(error.message).toBe(
      'Эта учётная запись деактивирована, поэтому новую ссылку создать нельзя.',
    )
    expect(error.message).toBe(ru.errors.TARGET_ACCOUNT_DEACTIVATED)
    expect(error.message).not.toBe(en.errors.TARGET_ACCOUNT_DEACTIVATED)
    expect(error.message).not.toBe(en.errors.generic)
  } finally {
    await i18n.changeLanguage('en')
  }
})

test('errorMessage gives the message of an ApiError and the generic text otherwise', () => {
  expect(errorMessage(new ApiError({ message: 'Refused' }), i18n.t)).toBe(
    'Refused',
  )
  expect(errorMessage(new TypeError('boom'), i18n.t)).toBe(en.errors.generic)
})

test('[web-client/R5-S7] limitBytes reaches the caller', async () => {
  const ok = JSON.stringify({ code: 'FILE_TOO_LARGE', limitBytes: 10485760 })
  fetchMock.mockResolvedValueOnce(
    new Response(ok, {
      status: 413,
      headers: { 'Content-Type': 'application/problem+json' },
    }),
  )
  const first = await failureOf(apiRequest('x', { method: 'POST' }))
  expect(first.message).toBe(messageForCode('FILE_TOO_LARGE'))
  expect(first.code).toBe('FILE_TOO_LARGE')
  expect(first.limitBytes).toBe(10485760)

  const bodies = [
    '{"code":"FILE_TOO_LARGE","limitBytes":"x"}',
    '{"code":"FILE_TOO_LARGE","limitBytes":-5}',
    '{"code":"FILE_TOO_LARGE","limitBytes":1.5}',
    '{"code":"FILE_TOO_LARGE"}',
  ]
  for (const body of bodies) {
    fetchMock.mockResolvedValueOnce(
      new Response(body, {
        status: 413,
        headers: { 'Content-Type': 'application/problem+json' },
      }),
    )
    const error = await failureOf(apiRequest('x', { method: 'POST' }))
    expect(error.code, body).toBe('FILE_TOO_LARGE')
    expect(error.limitBytes, body).toBeUndefined()
  }

  fetchMock.mockResolvedValueOnce(
    new Response(ok, { status: 413, headers: { 'Content-Type': 'text/html' } }),
  )
  const plain = await failureOf(apiRequest('x', { method: 'POST' }))
  expect(plain.limitBytes).toBeUndefined()
  expect(plain.isProblem).toBe(false)
})

test('[web-client/R5-S8] The request and the parser build the same ApiError', async () => {
  const answers: Array<[number, string, string]> = [
    [
      400,
      'application/problem+json',
      JSON.stringify({
        code: 'VALIDATION_FAILED',
        errors: [{ field: 'name', code: 'TOO_LONG' }],
        limitBytes: 7,
      }),
    ],
    [400, 'application/problem+json', '{not json'],
    [502, 'text/html', '<html></html>'],
  ]
  for (const [status, contentType, text] of answers) {
    fetchMock.mockResolvedValueOnce(
      new Response(text, { status, headers: { 'Content-Type': contentType } }),
    )
    const fromRequest = await failureOf(apiRequest('x', { method: 'POST' }))
    const fromParser = parseProblemResponse(status, contentType, text)
    expect(fromRequest.status).toBe(fromParser.status)
    expect(fromRequest.code).toBe(fromParser.code)
    expect(fromRequest.message).toBe(fromParser.message)
    expect(fromRequest.fieldErrors).toEqual(fromParser.fieldErrors)
    expect(fromRequest.limitBytes).toBe(fromParser.limitBytes)
    expect(fromRequest.isProblem).toBe(fromParser.isProblem)
  }
})

// What a promise has come to, readable while the timers are moved by hand.
function watch<T>(promise: Promise<T>) {
  const outcome: { settled: boolean; value?: T; error?: unknown } = {
    settled: false,
  }
  promise.then(
    (value) => Object.assign(outcome, { settled: true, value }),
    (error: unknown) => Object.assign(outcome, { settled: true, error }),
  )
  return outcome
}

// The signal given to `fetch` for the request number `index`.
function sentSignal(index = 0): AbortSignal {
  return fetchMock.mock.calls[index][1].signal
}

// No answer until the signal is aborted, as `fetch` behaves.
function neverAnswered() {
  fetchMock.mockImplementation(
    (_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        const signal = init.signal as AbortSignal
        if (signal.aborted) {
          reject(signal.reason)
        }
        signal.addEventListener('abort', () => reject(signal.reason))
      }),
  )
}

// Headers after `afterMs` and a body that never ends: it fails only when the signal is
// aborted.
function stalledBody(
  afterMs: number,
  status = 200,
  contentType = 'application/json',
) {
  fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
    await new Promise((resolve) => setTimeout(resolve, afterMs))
    const signal = init.signal as AbortSignal
    const body = new ReadableStream({
      start(stream) {
        signal.addEventListener('abort', () => stream.error(signal.reason))
      },
    })
    return new Response(body, {
      status,
      headers: { 'Content-Type': contentType },
    })
  })
}

// Chromium rejects the readers of a body whose stream errored with its own `TypeError`,
// whatever error the stream holds. Node hands that error on. `arrayBuffer` is left as it
// is: `apiRequest` reads the answer of `fetch` with it, and there an abort gives its reason.
function readAsChromium() {
  const lost = () => {
    throw new TypeError('Failed to fetch')
  }
  for (const reader of ['json', 'text', 'blob'] as const) {
    const read = Response.prototype[reader]
    vi.spyOn(Response.prototype, reader).mockImplementation(function (
      this: Response,
    ) {
      return read.call(this).catch(lost)
    })
  }
}

function expectTimeout(failure: unknown, message = en.errors.timeout) {
  expect(failure).toBeInstanceOf(ApiError)
  const error = failure as ApiError
  expect(error.message).toBe(message)
  expect(error.status).toBeUndefined()
  expect(error.isTimeout).toBe(true)
}

test('[web-client/R51-S1] A request with no answer is given up after 30 seconds', async () => {
  for (const [language, message] of [
    [
      'en',
      'The server did not answer in time. Your change may or may not have been saved. Reload the page to check.',
    ],
    [
      'ru',
      'Сервер не ответил вовремя. Изменение могло сохраниться, а могло и нет. Обновите страницу и проверьте.',
    ],
  ]) {
    // given
    await i18n.changeLanguage(language)
    vi.useFakeTimers()
    fetchMock.mockReset()
    let answerLate: (response: Response) => void = () => undefined
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((resolve, reject) => {
          answerLate = resolve
          init.signal?.addEventListener('abort', () =>
            reject(init.signal?.reason),
          )
        }),
    )

    // when
    const outcome = watch(apiRequest('courses', { method: 'POST' }))
    await vi.advanceTimersByTimeAsync(29_999)

    // then
    expect(outcome.settled).toBe(false)
    expect(sentSignal().aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expectTimeout(outcome.error, message)
    expect(sentSignal().aborted).toBe(true)
    answerLate(new Response('{}'))
    await vi.advanceTimersByTimeAsync(30_000)
    expectTimeout(outcome.error, message)
    expect(outcome.value).toBeUndefined()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  }
  await i18n.changeLanguage('en')
  // The unit tests read plain spaces after one-letter words: the raw file has U+00A0.
  const raw = JSON.parse(
    readFileSync(`${import.meta.dirname}/../i18n/ru.json`, 'utf8'),
  ) as typeof ru
  expect(raw.errors.timeout).toBe(
    'Сервер не ответил вовремя. Изменение могло сохраниться, а\u00a0могло и\u00a0нет. Обновите страницу и\u00a0проверьте.',
  )
})

test('[web-client/R51-S2] A successful answer whose body stalls', async () => {
  // given
  vi.useFakeTimers()
  readAsChromium()
  stalledBody(20_000)

  // when
  const reading = watch(apiRequest('courses').then((r) => r.json()))
  const notReading = watch(apiRequest('courses', { method: 'POST' }))
  await vi.advanceTimersByTimeAsync(29_999)

  // then
  expect(reading.settled).toBe(false)
  expect(notReading.settled).toBe(false)
  await vi.advanceTimersByTimeAsync(1)
  expectTimeout(reading.error)
  expect(sentSignal(0).aborted).toBe(true)
  expect(notReading.error).toBeUndefined()
  expect(notReading.value?.ok).toBe(true)
  for (const reader of ['text', 'arrayBuffer', 'blob'] as const) {
    expectTimeout(
      await notReading.value?.[reader]().catch((error: unknown) => error),
    )
  }
})

test('[web-client/R51-S3] A stalled 401 or 403 runs no session handling', async () => {
  for (const status of [401, 403]) {
    // given
    vi.useFakeTimers()
    const unauthorized = vi.fn()
    const forbidden = vi.fn(async () => undefined)
    setUnauthorizedHandler(unauthorized)
    setForbiddenHandler(forbidden)
    fetchMock.mockReset()
    stalledBody(0, status, 'application/problem+json')

    // when
    const outcome = watch(apiRequest('courses'))
    await vi.advanceTimersByTimeAsync(30_000)

    // then
    setUnauthorizedHandler(undefined)
    setForbiddenHandler(undefined)
    expectTimeout(outcome.error)
    expect(unauthorized).not.toHaveBeenCalled()
    expect(forbidden).not.toHaveBeenCalled()
    vi.useRealTimers()
  }
})

test('[web-client/R51-S4] The calls that wait for the language model have 150 seconds', async () => {
  // given
  vi.useFakeTimers()
  neverAnswered()
  const body = { selection: 'word', context: 'a word' }
  const request = {
    courseId: 'c1',
    rect: { x: 0, y: 0, width: 1, height: 1 },
    type: 'gap_fill',
  }

  // when
  const outcomes = [
    watch(
      translateStudentItem(
        'c1',
        'l1',
        'i1',
        body,
        new AbortController().signal,
      ),
    ),
    watch(
      translatePreviewItem(
        'c1',
        'l1',
        'p1',
        'i1',
        body,
        new AbortController().signal,
      ),
    ),
    watch(extractDraft('i1', 1, request)),
  ]

  // then
  await vi.advanceTimersByTimeAsync(30_000)
  for (const [index, outcome] of outcomes.entries()) {
    expect(outcome.settled).toBe(false)
    expect(sentSignal(index).aborted).toBe(false)
  }
  await vi.advanceTimersByTimeAsync(119_999)
  expect(outcomes.map((outcome) => outcome.settled)).toEqual([
    false,
    false,
    false,
  ])
  await vi.advanceTimersByTimeAsync(1)
  for (const [index, outcome] of outcomes.entries()) {
    expectTimeout(outcome.error)
    expect(sentSignal(index).aborted).toBe(true)
  }
})

test('[web-client/R51-S5] A cancel by the caller stays silent', async () => {
  const runs = ['before it is sent', 'awaiting headers', 'reading the body']
  readAsChromium()
  for (const run of runs) {
    // given
    vi.useFakeTimers()
    fetchMock.mockReset()
    if (run === 'reading the body') {
      stalledBody(0)
    } else {
      neverAnswered()
    }
    const controller = new AbortController()
    const reason = new Error('route changed')
    if (run === 'before it is sent') {
      controller.abort(reason)
    }

    // when
    const outcome = watch(
      apiRequest('courses', { signal: controller.signal }).then((r) =>
        r.json(),
      ),
    )
    await vi.advanceTimersByTimeAsync(5_000)
    controller.abort(reason)
    await vi.advanceTimersByTimeAsync(30_000)

    // then
    expect(outcome.error, run).toBe(reason)
    expect(sentSignal().reason, run).toBe(reason)
    vi.useRealTimers()
  }
})

test('[web-client/R51-S6] An answer in time leaves nothing behind', async () => {
  // As in a browser: a 204 has a body stream, though an empty one.
  const noContent = new Response(null, { status: 204 })
  Object.defineProperty(noContent, 'body', {
    value: new ReadableStream({ start: (stream) => stream.close() }),
  })
  const runs: Array<[Response, number, unknown]> = [
    [Response.json({ id: 7 }), 200, { id: 7 }],
    [noContent, 204, undefined],
  ]
  for (const [response, status, expected] of runs) {
    // given
    vi.useFakeTimers()
    fetchMock.mockReset()
    fetchMock.mockResolvedValue(response)
    const controller = new AbortController()

    // when
    const answer = await apiRequest('courses', { signal: controller.signal })

    // then
    expect(answer.status).toBe(status)
    if (expected !== undefined) {
      expect(await answer.json()).toEqual(expected)
      expect(answer.headers.get('Content-Type')).toBe('application/json')
    }
    expect(sentSignal().aborted).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
    controller.abort()
    expect(sentSignal().aborted).toBe(false)
    vi.useRealTimers()
  }
})

test("[web-client/R51-S12] A caller's shorter limit is unchanged", async () => {
  // given
  vi.useFakeTimers()
  neverAnswered()
  const controller = new AbortController()
  setTimeout(
    () => controller.abort(new DOMException('', 'TimeoutError')),
    10_000,
  )

  // when
  const outcome = watch(apiRequest('me', { signal: controller.signal }))
  await vi.advanceTimersByTimeAsync(10_000)

  // then
  expect(outcome.error).toBeInstanceOf(ApiError)
  const error = outcome.error as ApiError
  expect(error.message).toBe(en.errors.generic)
  expect(error.status).toBeUndefined()
  expect(error.isTimeout).toBe(false)
})

test('[web-client/R51-S13] The check after a 403 is outside the limit', async () => {
  // given
  vi.useFakeTimers()
  fetchMock.mockImplementation(async (url: string) => {
    const isCheck = url === '/api/me'
    await new Promise((resolve) =>
      setTimeout(resolve, isCheck ? 8_000 : 25_000),
    )
    return isCheck ? new Response('{}') : problem('FORBIDDEN', 403)
  })
  setForbiddenHandler(async () => {
    await apiRequest('me')
  })

  // when
  const outcome = watch(apiRequest('courses', { method: 'POST' }))
  await vi.advanceTimersByTimeAsync(32_999)

  // then
  expect(outcome.settled).toBe(false)
  await vi.advanceTimersByTimeAsync(1)
  setForbiddenHandler(undefined)
  expect(outcome.error).toBeInstanceOf(ApiError)
  const error = outcome.error as ApiError
  expect(error.status).toBe(403)
  expect(error.code).toBe('FORBIDDEN')
  expect(error.isTimeout).toBe(false)
  expect(sentSignal().aborted).toBe(false)
})
