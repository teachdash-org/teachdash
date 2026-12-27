import { configure, getConfig } from '@testing-library/react'
import { afterEach, vi } from 'vitest'
import { installViewportStub, resetViewport } from './test-viewport'

// Every signed-in student page reads the running live lesson (web-live-lesson R4): by default
// there is none, so a test need not answer it. A test of that read calls `vi.unmock`.
vi.mock('./api/liveSessions', async (importActual) => ({
  ...(await importActual<object>()),
  getStudentLiveSession: () => Promise.resolve(null),
}))

// Every signed-in student page reads whether the navigation shows "Dictionary" (web-client
// R36): by default it does, so a test need not answer it. A test of that read calls
// `vi.unmock`.
vi.mock('./api/dictionaryEntry', () => ({
  readDictionaryEntry: () => Promise.resolve(true),
}))

// jsdom does not implement the modal methods of <dialog>; this stub is enough for the
// components: showModal opens it, close closes it and fires "close" like a browser.
if (typeof HTMLDialogElement !== 'undefined') {
  HTMLDialogElement.prototype.showModal = function showModal(
    this: HTMLDialogElement,
  ) {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (this.hasAttribute('open')) {
      this.removeAttribute('open')
      this.dispatchEvent(new Event('close'))
    }
  }
}

// `matchMedia` answers only the 64rem query: narrow (the header) unless a test calls
// `setWide(true)` from `./test-viewport`. Every other query reports no match, so
// `Tooltip`'s hover logic runs and sees `(hover: hover)` as false.
installViewportStub()
afterEach(resetViewport)

// `findBy*` and `waitFor` return after React's commit but before its passive effects, and
// under load RTL's own `setTimeout(0)` drain can run before them. One `setImmediate` more
// lets the effects run first. It is captured here, so fake timers cannot swallow it.
const prev = getConfig().asyncWrapper
const later = setImmediate
configure({
  asyncWrapper: (cb) =>
    prev(async () => {
      const r = await cb()
      await new Promise((res) => later(res))
      return r
    }),
})
