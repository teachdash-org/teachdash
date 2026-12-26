// A stand-in for the browser's `EventSource`, which jsdom lacks. Stub it with
// `vi.stubGlobal('EventSource', FakeEventSource)` and reset `instances` before each test.
// Like the real one it delivers nothing once closed; `emitLate` and `errorLate` are the
// separate path for an event that was already queued when the stream was closed.
export class FakeEventSource extends EventTarget {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSED = 2
  static instances: FakeEventSource[] = []

  readonly url: string
  readyState: number = FakeEventSource.CONNECTING

  constructor(url: string) {
    super()
    this.url = url
    FakeEventSource.instances.push(this)
  }

  close() {
    this.readyState = FakeEventSource.CLOSED
  }

  // The server answered 200.
  open() {
    if (this.readyState === FakeEventSource.CLOSED) return
    this.readyState = FakeEventSource.OPEN
    this.dispatchEvent(new Event('open'))
  }

  emit(name: string, data: unknown) {
    this.emitRaw(name, JSON.stringify(data))
  }

  emitRaw(name: string, data: string) {
    if (this.readyState === FakeEventSource.CLOSED) return
    this.readyState = FakeEventSource.OPEN
    this.dispatchEvent(new MessageEvent(name, { data }))
  }

  // The connection ended and the browser retries by itself.
  drop() {
    if (this.readyState === FakeEventSource.CLOSED) return
    this.readyState = FakeEventSource.CONNECTING
    this.dispatchEvent(new Event('error'))
  }

  // The browser gives up.
  fail() {
    if (this.readyState === FakeEventSource.CLOSED) return
    this.readyState = FakeEventSource.CLOSED
    this.dispatchEvent(new Event('error'))
  }

  emitLate(name: string, data: unknown) {
    this.dispatchEvent(new MessageEvent(name, { data: JSON.stringify(data) }))
  }

  errorLate() {
    this.dispatchEvent(new Event('error'))
  }
}
