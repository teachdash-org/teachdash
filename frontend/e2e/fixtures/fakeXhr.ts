import type { Page } from '@playwright/test'

export type Sent = {
  method: string
  url: string
  headers: Record<string, string>
  fileName: string
  fileType: string
  fileSize: number
  aborted: boolean
}

// Replaces `XMLHttpRequest` in the page with a fake that records each request and holds it
// until the test answers: `xhrProgress`, `xhrAnswer` or `xhrFail`. Call before the page loads.
export async function installFakeXhr(page: Page) {
  await page.addInitScript(() => {
    type Fake = {
      method: string
      url: string
      headers: Record<string, string>
      file: File | null
      aborted: boolean
      status: number
      responseText: string
      contentType: string | null
      upload: { onprogress: ((event: unknown) => void) | null }
      onload: (() => void) | null
      onerror: (() => void) | null
      onloadend: (() => void) | null
    }
    const all: Fake[] = []
    class FakeXhr implements Fake {
      method = ''
      url = ''
      headers: Record<string, string> = {}
      file: File | null = null
      aborted = false
      status = 0
      responseText = ''
      contentType: string | null = null
      upload: { onprogress: ((event: unknown) => void) | null } = {
        onprogress: null,
      }
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      onloadend: (() => void) | null = null
      constructor() {
        all.push(this)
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
      send(body: FormData) {
        this.file = body.get('file') as File
      }
      abort() {
        this.aborted = true
      }
    }
    Object.assign(window, { __xhrs: all, XMLHttpRequest: FakeXhr })
  })
}

type FakeWindow = Window & {
  __xhrs: Array<{
    method: string
    url: string
    headers: Record<string, string>
    file: File | null
    aborted: boolean
    status: number
    responseText: string
    contentType: string | null
    upload: { onprogress: ((event: unknown) => void) | null }
    onload: (() => void) | null
    onerror: (() => void) | null
    onloadend: (() => void) | null
  }>
}

export function xhrCount(page: Page) {
  return page.evaluate(() => (window as unknown as FakeWindow).__xhrs.length)
}

export function xhrSent(page: Page, index: number): Promise<Sent> {
  return page.evaluate((i) => {
    const xhr = (window as unknown as FakeWindow).__xhrs[i]
    return {
      method: xhr.method,
      url: xhr.url,
      headers: xhr.headers,
      fileName: xhr.file?.name ?? '',
      fileType: xhr.file?.type ?? '',
      fileSize: xhr.file?.size ?? 0,
      aborted: xhr.aborted,
    }
  }, index)
}

export function xhrProgress(
  page: Page,
  index: number,
  loaded: number,
  total: number,
) {
  return page.evaluate(
    ([i, l, t]) => {
      ;(window as unknown as FakeWindow).__xhrs[i].upload.onprogress?.({
        lengthComputable: true,
        loaded: l,
        total: t,
      })
    },
    [index, loaded, total],
  )
}

export function xhrAnswer(
  page: Page,
  index: number,
  status: number,
  body: unknown,
  contentType = 'application/json',
) {
  return xhrAnswerText(page, index, status, JSON.stringify(body), contentType)
}

// The same with a body that need not be JSON.
export function xhrAnswerText(
  page: Page,
  index: number,
  status: number,
  text: string,
  contentType = 'application/json',
) {
  return page.evaluate(
    ([i, s, text, type]) => {
      const xhr = (window as unknown as FakeWindow).__xhrs[i as number]
      xhr.status = s as number
      xhr.contentType = type as string
      xhr.responseText = text as string
      xhr.onload?.()
      xhr.onloadend?.()
    },
    [index, status, text, contentType],
  )
}

export function xhrFail(page: Page, index: number) {
  return page.evaluate((i) => {
    const xhr = (window as unknown as FakeWindow).__xhrs[i]
    xhr.onerror?.()
    xhr.onloadend?.()
  }, index)
}
