import { onTestFinished, vi } from 'vitest'

let marked = 0

type Read = (this: Response) => Promise<unknown>
const kinds = ['json', 'text'] as const

// Taken before any spy, so that the spy below does not call itself.
const originals: Record<(typeof kinds)[number], Read> = {
  json: Response.prototype.json,
  text: Response.prototype.text,
}

const records = new Map<string, () => void>()

// Tells `onRead` the URL of an answer once a `json` or `text` read of its body has ended
// well: the caller's read of the new response that `apiRequest` hands on, and for a refused
// answer the read by `apiRequest` itself. Call it in the test, once per mock backend; what it
// returns marks an answer before it is sent.
export function watchCallerReads(onRead: (url: string) => void) {
  for (const kind of kinds) {
    const spy = vi.spyOn(
      Response.prototype as unknown as Record<typeof kind, Read>,
      kind,
    )
    spy.mockImplementation(async function (this: Response) {
      const body = await originals[kind].call(this)
      records.get(this.headers.get('X-Test-Backend-Answer') ?? '')?.()
      return body
    })
    onTestFinished(() => spy.mockRestore())
  }
  return (answer: Response, url: string) => {
    const mark = String(++marked)
    answer.headers.set('X-Test-Backend-Answer', mark)
    records.set(mark, () => onRead(url))
    return answer
  }
}

// `apiRequest` reads a successful body itself and hands the caller a new response with the
// same headers, so the mock's own response cannot show the caller's read. A header marks
// that answer, and the read of it, and of no other, is seen on `Response.prototype`. Call it
// before the answer is sent; what it returns gives the caller's read once it has started.
// The body of a refused answer is read by `apiRequest` itself, on the mock's response.
export function watchCallerRead(answer: Response) {
  if (!answer.ok) {
    return () => (answer.bodyUsed ? Promise.resolve() : undefined)
  }
  const mark = String(++marked)
  answer.headers.set('X-Test-Answer', mark)
  const json = vi.spyOn(Response.prototype, 'json')
  onTestFinished(() => json.mockRestore())
  return () => {
    const at = json.mock.contexts.findIndex(
      (read) => (read as Response).headers.get('X-Test-Answer') === mark,
    )
    return at < 0
      ? undefined
      : (json.mock.results[at].value as Promise<unknown>)
  }
}
