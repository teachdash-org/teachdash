import { vi } from 'vitest'

// A late answer: each JSON body arrives 50 ms after it could, so a test that does not wait
// for what follows a request fails here and not only on a loaded machine.
const DELAY_MS = 50

type Read = (this: Response) => Promise<unknown>
type Originals = { json: Read; text: Read }

// `Response` is shared by the files of a worker: the originals are kept, so that each file
// wraps them again and the delay does not stack.
const key = Symbol.for('teachdash.lateResponse')
const prototype = Response.prototype as unknown as Originals & {
  [key]?: Originals
}
const originals = (prototype[key] ??= {
  json: prototype.json,
  text: prototype.text,
})

// Taken before a test installs fake timers.
const later = setTimeout

function late(read: Read, isJson: (body: unknown) => boolean): Read {
  return async function (this: Response) {
    const body = await read.call(this)
    // Under fake timers the answer is not delayed: only the test moves their time.
    if (!vi.isFakeTimers() && isJson(body)) {
      await new Promise((resolve) => later(resolve, DELAY_MS))
    }
    return body
  }
}

function parses(body: unknown) {
  try {
    JSON.parse(body as string)
    return true
  } catch {
    return false
  }
}

prototype.json = late(originals.json, () => true)
prototype.text = late(originals.text, parses)
