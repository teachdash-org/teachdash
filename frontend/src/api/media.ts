import i18n from '../i18n'
import {
  ApiError,
  apiRequest,
  callSessionHandlers,
  currentSessionEpoch,
  parseProblemResponse,
  readCookie,
} from './client'
import { ACCEPT } from './headers'
import { toId } from './toId'

export type UploadedMedia = {
  id: string
  kind: string
  contentType: string
  sizeBytes: number
}

export type MediaLimits = {
  image: { maxBytes: number; types: string[] }
  audio: { maxBytes: number; types: string[] }
  usedBytes: number
  quotaBytes: number
}

function isTypeLimits(value: unknown): boolean {
  const limits = value as Record<string, unknown> | null | undefined
  return (
    Number.isFinite(limits?.maxBytes) &&
    Array.isArray(limits?.types) &&
    limits.types.every((type) => typeof type === 'string')
  )
}

// No range check: the backend may answer 0, or a use above the quota.
function toLimits(value: unknown): MediaLimits {
  const body = value as Record<string, unknown> | null | undefined
  if (
    !isTypeLimits(body?.image) ||
    !isTypeLimits(body?.audio) ||
    !Number.isFinite(body?.usedBytes) ||
    !Number.isFinite(body?.quotaBytes)
  ) {
    throw new Error('Response is not media limits')
  }
  return body as MediaLimits
}

export async function getMediaLimits(
  signal?: AbortSignal,
): Promise<MediaLimits> {
  const response = await apiRequest('teacher/media/limits', { signal })
  return toLimits(await response.json())
}

function abortError(signal: AbortSignal): unknown {
  const reason: unknown = signal.reason
  return reason ?? new DOMException('The upload was aborted.', 'AbortError')
}

function networkError(cause?: unknown): ApiError {
  return new ApiError({ message: i18n.t('errors.generic'), cause })
}

function toUploaded(text: string): UploadedMedia {
  const body = JSON.parse(text) as Record<string, unknown> | null
  const id = toId(body?.id)
  const sizeBytes = body?.sizeBytes
  if (id === undefined || !Number.isFinite(sizeBytes)) {
    throw new Error('Response is not uploaded media')
  }
  const { kind, contentType } = body as Record<string, unknown>
  return {
    id,
    kind: typeof kind === 'string' ? kind : '',
    contentType: typeof contentType === 'string' ? contentType : '',
    sizeBytes: sizeBytes as number,
  }
}

// Sends one file as multipart part `file`. XHR, because `fetch` reports no upload progress.
// Rejects with the abort reason (not an `ApiError`) on abort, and with the shared `ApiError`
// otherwise; no status means the network failed. A 2xx that is not the media carries its status:
// the file arrived, so it must not read as a lost connection.
export function uploadMedia(
  endpoint: string,
  file: Blob,
  options: {
    onProgress?: (loaded: number, total: number) => void
    signal?: AbortSignal
  } = {},
): Promise<UploadedMedia> {
  const { onProgress, signal } = options
  return new Promise<UploadedMedia>((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError(signal))
      return
    }
    const epoch = currentSessionEpoch()
    const { pathname, search } = window.location
    const xhr = new XMLHttpRequest()
    let settled = false
    const onAbort = () => {
      if (settled) {
        return
      }
      settled = true
      xhr.abort()
      reject(abortError(signal as AbortSignal))
    }
    const finish = (action: () => void) => {
      if (settled) {
        return
      }
      settled = true
      signal?.removeEventListener('abort', onAbort)
      action()
    }

    xhr.open('POST', endpoint)
    xhr.setRequestHeader('Accept', ACCEPT)
    const token = readCookie('XSRF-TOKEN')
    if (token) {
      xhr.setRequestHeader('X-XSRF-TOKEN', token)
    }
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress?.(event.loaded, event.total)
      }
    }
    xhr.onerror = () => finish(() => reject(networkError()))
    xhr.onloadend = () => {
      if (xhr.status === 0) {
        finish(() => reject(networkError()))
      }
    }
    xhr.onload = () => {
      if (settled || xhr.status === 0) {
        return
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const uploaded = toUploaded(xhr.responseText)
          finish(() => resolve(uploaded))
        } catch (cause) {
          finish(() =>
            reject(
              new ApiError({
                message: i18n.t('errors.generic'),
                status: xhr.status,
                cause,
              }),
            ),
          )
        }
        return
      }
      settled = true
      signal?.removeEventListener('abort', onAbort)
      const error = parseProblemResponse(
        xhr.status,
        xhr.getResponseHeader('Content-Type'),
        xhr.responseText,
      )
      callSessionHandlers(error, epoch, { pathname, search }).then(
        () => reject(error),
        () => reject(error),
      )
    }
    signal?.addEventListener('abort', onAbort, { once: true })

    const body = new FormData()
    body.append('file', file, file instanceof File ? file.name : 'upload')
    xhr.send(body)
  })
}
