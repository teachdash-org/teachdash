import { onTestFinished, vi } from 'vitest'

let marked = 0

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
