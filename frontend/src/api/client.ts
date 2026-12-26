import type { TFunction } from 'i18next'
import i18n from '../i18n'
import { ACCEPT } from './headers'

const API_PREFIX = '/api'
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])
// How long a request may take, headers and body together.
const REQUEST_TIMEOUT_MS = 30_000
// For the calls that wait for the language model.
export const MODEL_TIMEOUT_MS = 150_000

export type FieldError = { field: string; code: string }

export class ApiError extends Error {
  readonly status: number | undefined
  readonly code: string | undefined
  readonly fieldErrors: readonly FieldError[]
  readonly isProblem: boolean
  readonly limitBytes: number | undefined
  // Set only when the time limit of `apiRequest` ended the request.
  readonly isTimeout: boolean

  constructor(options: {
    message: string
    status?: number
    code?: string
    fieldErrors?: readonly FieldError[]
    isProblem?: boolean
    limitBytes?: number
    isTimeout?: boolean
    cause?: unknown
  }) {
    super(options.message, { cause: options.cause })
    this.name = 'ApiError'
    this.status = options.status
    this.code = options.code
    this.fieldErrors = options.fieldErrors ?? []
    this.isProblem = options.isProblem ?? false
    this.limitBytes = options.limitBytes
    this.isTimeout = options.isTimeout ?? false
  }
}

// The address the page had when a request was sent.
export type SentFrom = { pathname: string; search: string }

type UnauthorizedHandler = (sentFrom: SentFrom) => void

let unauthorizedHandler: UnauthorizedHandler | undefined

// Set by AuthProvider; called on a 401 from a request that checks the session (see
// `sessionCheck`) and was sent by the current session.
export function setUnauthorizedHandler(
  handler: UnauthorizedHandler | undefined,
) {
  unauthorizedHandler = handler
}

type ForbiddenHandler = (sentFrom: SentFrom) => Promise<void>

let forbiddenHandler: ForbiddenHandler | undefined

// Set by AuthProvider; awaited on a 403 `FORBIDDEN` of the current session, so the pressed
// control stays busy while who is logged in is checked (web-auth R2).
export function setForbiddenHandler(handler: ForbiddenHandler | undefined) {
  forbiddenHandler = handler
}

// Not `CSRF_INVALID` or another 403: the backend refused what this person may do.
export function isForbidden(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 403 &&
    error.code === 'FORBIDDEN'
  )
}

// Moves when the session is replaced: a 401 to a request of an older epoch is that
// request's failure only, not the end of the current session.
let sessionEpoch = 0

export function currentSessionEpoch(): number {
  return sessionEpoch
}

export function startSessionEpoch() {
  sessionEpoch += 1
}

export function messageForCode(code: string | undefined): string {
  if (code && i18n.exists(`errors.${code}`)) {
    return i18n.t(`errors.${code}`)
  }
  return i18n.t('errors.generic')
}

// The text to show for a failed request. An `ApiError` message is already translated.
export function errorMessage(failure: unknown, t: TFunction): string {
  return failure instanceof ApiError ? failure.message : t('errors.generic')
}

// A cancel is deliberate when the caller's signal is aborted for any reason except a timeout.
function isDeliberateCancel(signal: AbortSignal | undefined): boolean {
  if (!signal?.aborted) {
    return false
  }
  const reason: unknown = signal.reason
  return !(
    typeof reason === 'object' &&
    reason !== null &&
    'name' in reason &&
    reason.name === 'TimeoutError'
  )
}

export function readCookie(name: string): string | undefined {
  for (const part of document.cookie.split(';')) {
    const separator = part.indexOf('=')
    if (separator < 0) {
      continue
    }
    if (part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim()
    }
  }
  return undefined
}

function isProblemContentType(contentType: string | null | undefined) {
  const mediaType = (contentType ?? '').split(';')[0].trim().toLowerCase()
  return mediaType === 'application/problem+json'
}

function isFieldError(entry: unknown): entry is FieldError {
  return (
    typeof entry === 'object' &&
    entry !== null &&
    'field' in entry &&
    typeof entry.field === 'string' &&
    'code' in entry &&
    typeof entry.code === 'string'
  )
}

function parseProblemBody(text: string): {
  code: string | undefined
  fieldErrors: FieldError[]
  limitBytes: number | undefined
} {
  try {
    const body: unknown = JSON.parse(text)
    if (typeof body === 'object' && body !== null) {
      const code =
        'code' in body && typeof body.code === 'string' ? body.code : undefined
      const errors: unknown = 'errors' in body ? body.errors : undefined
      const fieldErrors = Array.isArray(errors)
        ? errors
            .filter(isFieldError)
            .map(({ field, code }) => ({ field, code }))
        : []
      const limit: unknown = 'limitBytes' in body ? body.limitBytes : undefined
      const limitBytes =
        typeof limit === 'number' && Number.isInteger(limit) && limit >= 0
          ? limit
          : undefined
      return { code, fieldErrors, limitBytes }
    }
  } catch {
    // A complete body that is not valid JSON is a problem without a code.
  }
  return { code: undefined, fieldErrors: [], limitBytes: undefined }
}

// The one rule that turns a failed answer into an `ApiError`, for `fetch` and XHR alike.
export function parseProblemResponse(
  status: number,
  contentType: string | null | undefined,
  text: string,
): ApiError {
  if (!isProblemContentType(contentType)) {
    return new ApiError({
      message: messageForCode(undefined),
      status,
      isProblem: false,
    })
  }
  const { code, fieldErrors, limitBytes } = parseProblemBody(text)
  return new ApiError({
    message: messageForCode(code),
    status,
    code,
    fieldErrors,
    isProblem: true,
    limitBytes,
  })
}

// Not awaited: a slow body must not delay the error, and a cancel failure must not replace it.
export function discardBody(response: Response): void {
  try {
    response.body?.cancel().catch(() => undefined)
  } catch {
    // Nothing to release.
  }
}

async function toApiError(
  response: Response,
  signal: AbortSignal | undefined,
): Promise<ApiError> {
  const contentType = response.headers.get('Content-Type')
  if (!isProblemContentType(contentType)) {
    discardBody(response)
    return parseProblemResponse(response.status, contentType, '')
  }
  let text: string
  try {
    text = await response.text()
  } catch (error) {
    if (isDeliberateCancel(signal)) {
      throw error
    }
    // The body never arrived completely, so this is not a usable problem response.
    return new ApiError({
      message: messageForCode(undefined),
      status: response.status,
      isProblem: false,
      cause: error,
    })
  }
  return parseProblemResponse(response.status, contentType, text)
}

// The 401 and 403 rules of a failed request, shared by `apiRequest` and the upload.
export async function callSessionHandlers(
  error: ApiError,
  epoch: number,
  sentFrom: SentFrom,
  options: { sessionCheck?: boolean; isMeRead?: boolean } = {},
): Promise<void> {
  if (
    error.status === 401 &&
    options.sessionCheck !== false &&
    epoch === sessionEpoch
  ) {
    unauthorizedHandler?.(sentFrom)
  }
  if (isForbidden(error) && !options.isMeRead && epoch === sessionEpoch) {
    await forbiddenHandler?.(sentFrom)
  }
}

function timeoutError(cause: unknown): ApiError {
  return new ApiError({
    message: i18n.t('errors.timeout'),
    isTimeout: true,
    cause,
  })
}

// Reads a successful body while the time limit still runs, and gives it back as a new
// response. A failed read does not fail the request: the response then has no body and its
// own readers reject, so only a caller that reads it fails. An errored stream as the body
// would not do: Chromium rejects its readers with its own `TypeError`, not with the error.
async function readWithin(
  response: Response,
  failure: (cause: unknown) => unknown,
): Promise<Response> {
  const { status, statusText, headers } = response
  // By the status too: in a browser a 204 has a body that is not null.
  if (status === 204 || status === 205 || !response.body) {
    return response
  }
  const init = { status, statusText, headers }
  let bytes: ArrayBuffer
  try {
    bytes = await response.arrayBuffer()
  } catch (error) {
    const reported = failure(error)
    // Made on each call, so a response that nobody reads leaves no unhandled rejection.
    const read = { value: () => Promise.reject(reported) }
    return Object.defineProperties(new Response(null, init), {
      json: read,
      text: read,
      arrayBuffer: read,
      blob: read,
    })
  }
  return new Response(bytes, init)
}

export async function apiRequest(
  path: string,
  options: {
    method?: string
    body?: unknown
    signal?: AbortSignal
    credentials?: RequestCredentials
    // 401 only: pass false when a 401 answers the request itself and is not a sign that
    // the session ended. The 403 check does not depend on it.
    sessionCheck?: boolean
    timeoutMs?: number
  } = {},
): Promise<Response> {
  const method = (options.method ?? 'GET').toUpperCase()
  const headers: Record<string, string> = {
    Accept: ACCEPT,
  }

  if (!SAFE_METHODS.has(method)) {
    const token = readCookie('XSRF-TOKEN')
    if (token) {
      headers['X-XSRF-TOKEN'] = token
    }
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  const epoch = sessionEpoch
  const { pathname, search } = window.location

  // Not `AbortSignal.any`: older phones do not have it.
  const controller = new AbortController()
  const { signal } = options
  const forward = () => controller.abort(signal?.reason)
  if (signal?.aborted) {
    forward()
  } else {
    signal?.addEventListener('abort', forward, { once: true })
  }
  // A flag, not the name of the rejection: an older WebKit may not reject with the reason,
  // and a caller's own `TimeoutError` is not this limit.
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort(new DOMException('', 'TimeoutError'))
  }, options.timeoutMs ?? REQUEST_TIMEOUT_MS)

  let failed: ApiError
  try {
    let response: Response
    try {
      response = await fetch(`${API_PREFIX}/${path}`, {
        method,
        headers,
        body:
          options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: controller.signal,
        credentials: options.credentials,
      })
    } catch (error) {
      if (isDeliberateCancel(signal)) {
        throw error
      }
      if (timedOut) {
        throw timeoutError(error)
      }
      throw new ApiError({ message: i18n.t('errors.generic'), cause: error })
    }

    if (response.ok) {
      return await readWithin(response, (error) =>
        !isDeliberateCancel(signal) && timedOut ? timeoutError(error) : error,
      )
    }
    failed = await toApiError(response, signal)
    // A problem body cut by the limit says nothing: no session handling follows.
    if (timedOut) {
      throw timeoutError(failed.cause)
    }
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', forward)
  }

  await callSessionHandlers(
    failed,
    epoch,
    { pathname, search },
    {
      sessionCheck: options.sessionCheck,
      // The check itself reads `me`, so a refused read of it asks for no other one.
      isMeRead: method === 'GET' && path === 'me',
    },
  )
  throw failed
}
