// The request stand-in of the photo answer tests: what `uploadMedia` drives through
// `XMLHttpRequest`, held by the test (`ui/MediaUpload.test.tsx` has the same shape).
export class FakeXhr {
  static instances: FakeXhr[] = []
  aborted = false
  status = 0
  responseText = ''
  contentType: string | null = null
  body: unknown = undefined
  upload = { onprogress: null as ((event: unknown) => void) | null }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  onloadend: (() => void) | null = null
  url = ''
  constructor() {
    FakeXhr.instances.push(this)
  }
  open(_method: string, url: string) {
    this.url = url
  }
  headers: Record<string, string> = {}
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
  progress(loaded: number, total: number) {
    this.upload.onprogress?.({ lengthComputable: true, loaded, total })
  }
  answer(status: number, text: string, contentType: string | null = null) {
    this.status = status
    this.responseText = text
    this.contentType = contentType
    this.onload?.()
    this.onloadend?.()
  }
  created(id: string) {
    this.answer(
      201,
      JSON.stringify({
        id,
        kind: 'image',
        contentType: 'image/jpeg',
        sizeBytes: 5,
      }),
    )
  }
  problem(status: number, code: string, extra: Record<string, unknown> = {}) {
    this.answer(
      status,
      JSON.stringify({ status, code, ...extra }),
      'application/problem+json',
    )
  }
  fail() {
    this.onerror?.()
    this.onloadend?.()
  }
}
