import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import {
  StrictMode,
  useLayoutEffect,
  useState,
  type ComponentProps,
} from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest'
import { attachRecording, fakeMedia } from '../test-media'
import { ApiError } from '../api/client'
import type { SentAnswer, StoredAnswer } from '../api/studentLessons'
import { setUiLanguage } from '../i18n'
import { gapFillEntry } from '../items/gapFill/entry'
import { photoAnswerEntry } from '../items/photo-answer/entry'
import { FakeXhr } from '../items/photo-answer/testKit'
import type { AnyItemTypeEntry } from '../items/registry'
import { voiceRecordingEntry } from '../items/voice-recording/entry'
import { prepareImage } from '../media/prepareImage'
import { createAnswerStore } from '../pages/answerStore'
import { AnswerFrame } from './AnswerFrame'

// The optional props of the answer frame the homework page passes (change
// ui-student-homework-do, design.md "The answer frame"). Rendered under StrictMode.

vi.mock('../media/prepareImage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../media/prepareImage')>()),
  // A picked photo stays in "preparing": the take is pending.
  prepareImage: vi.fn(() => new Promise<Blob>(() => {})),
}))

beforeEach(async () => {
  await setUiLanguage('en')
  Element.prototype.scrollIntoView = vi.fn()
})

// A browser fires "close" in a later task, so StrictMode's second run of the dialog's effect
// finds it open again; the stub of `test-setup` fires it at once.
const close = HTMLDialogElement.prototype.close
beforeEach(() => {
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    if (!this.hasAttribute('open')) return
    this.removeAttribute('open')
    setTimeout(() => this.dispatchEvent(new Event('close')))
  }
})

afterEach(() => {
  cleanup()
  HTMLDialogElement.prototype.close = close
})

type FrameProps = ComponentProps<typeof AnswerFrame>
// The host holds the real store, as a page does. A `stored` entry, or its absence, is a read
// numbered at `at` (now by default); `reread` answers the list of the frame's own read.
type Props = Omit<FrameProps, 'record' | 'store' | 'reread'> & {
  stored?: StoredAnswer
  at?: number
  reread?: () => Promise<StoredAnswer[]>
  onSaved: (itemId: string, answer: SentAnswer) => void
  // What the page holds already as the frame mounts.
  seed?: (store: ReturnType<typeof createAnswerStore>) => void
}

const gaps = (count: number) => ({
  segments: [
    { type: 'text', text: 'I have a ' },
    ...Array.from({ length: count }, () => ({ type: 'gap' })),
  ],
})

const storedAnswer = (answer: unknown, locked = false): StoredAnswer => ({
  itemId: 'i1',
  result: 'unchecked',
  answer,
  submittedAt: '2026-03-01T10:00:00Z',
  itemChanged: false,
  locked,
  acceptedAnswers: null,
  marks: null,
  checkedAt: null,
  comment: null,
  commentedAt: null,
  previous: null,
})

const sent: SentAnswer = {
  itemId: 'i1',
  result: 'unchecked',
  submittedAt: '2026-03-02T10:00:00Z',
}

function setup(overrides: Partial<Props> = {}) {
  const onUnsavedChange = vi.fn<(itemId: string, unsaved: boolean) => void>()
  const onSaved = vi.fn<(itemId: string, answer: SentAnswer) => void>()
  let render_: () => void = () => {}
  const store = createAnswerStore(() => render_())
  // What the server holds after the last save: the default own read brings it.
  let saved: StoredAnswer[] = []
  const real = store.saved
  store.saved = (itemId, answer, value, start) => {
    saved = [
      { ...storedAnswer(value), submittedAt: answer.submittedAt },
    ] as StoredAnswer[]
    props.onSaved(itemId, { itemId, ...answer })
    real(itemId, answer, value, start)
  }
  const read = (stored: StoredAnswer | undefined, at = store.next()) =>
    store.applyRead(stored ? [stored] : [], at)
  let props: Props = {
    entry: gapFillEntry as unknown as AnyItemTypeEntry,
    itemId: 'i1',
    content: gaps(1),
    lang: 'en',
    send: vi.fn(() => Promise.resolve(sent)),
    remove: vi.fn(() => Promise.resolve()),
    reread: vi.fn(() => Promise.resolve(saved)),
    held: false,
    recheck: () => Promise.resolve('there' as const),
    probe: () => Promise.resolve('there' as const),
    onNotFound: vi.fn(),
    onReload: () => Promise.resolve(),
    read: 1,
    onUnsavedChange,
    onSaved,
    ...overrides,
  }
  if (props.stored) read(props.stored)
  props.seed?.(store)
  async function reread() {
    const start = store.next()
    const list = await (props.reread ?? (() => Promise.resolve(saved)))()
    store.applyOwn(
      'i1',
      list.find((answer) => answer.itemId === 'i1'),
      start,
    )
    return store.get('i1')
  }
  function Host({ frame }: { frame: Props }) {
    const [, setWrites] = useState(0)
    useLayoutEffect(() => {
      render_ = () => setWrites((count) => count + 1)
    }, [])
    return (
      <AnswerFrame
        {...frame}
        record={store.get('i1')}
        store={store}
        reread={reread}
      />
    )
  }
  const element = () => (
    <StrictMode>
      <MemoryRouter>
        <Host frame={props} />
      </MemoryRouter>
    </StrictMode>
  )
  const view = render(element())
  return {
    store,
    onSaved,
    onUnsavedChange,
    unmount: view.unmount,
    update: (next: Partial<Props>) => {
      props = { ...props, ...next }
      act(() => {
        if ('stored' in next) read(next.stored, next.at)
        view.rerender(element())
      })
    },
    // What the page holds: the last report, saved until the first.
    unsaved: () => onUnsavedChange.mock.lastCall?.[1] ?? false,
  }
}

const gap = (number = 1) =>
  screen.getByRole('textbox', { name: `Gap ${number}` }) as HTMLInputElement
const type = (text: string, number = 1) =>
  fireEvent.change(gap(number), { target: { value: text } })
const press = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }))
  })
}
const answerAgain = async () => {
  await press('Answer again')
  await act(async () => {
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Answer again',
      }),
    )
  })
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (cause: unknown) => void
  const promise = new Promise<T>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

test('the value reported while mounting is the saved one', () => {
  const frame = setup()
  expect(frame.onUnsavedChange).not.toHaveBeenCalled()
  cleanup()
  // A stored answer that no longer fits the content is refitted at mount.
  const refitted = setup({
    content: gaps(2),
    stored: storedAnswer(['car']),
  })
  expect(gap(2).value).toBe('')
  expect(refitted.onUnsavedChange).not.toHaveBeenCalled()
})

test('a change is unsaved and its undo is not', () => {
  const frame = setup()
  type('car')
  expect(frame.onUnsavedChange).toHaveBeenLastCalledWith('i1', true)
  type('')
  expect(frame.onUnsavedChange).toHaveBeenLastCalledWith('i1', false)
})

test('a frame that goes reports that it holds nothing unsaved', () => {
  const frame = setup()
  type('car')
  frame.unmount()
  expect(frame.onUnsavedChange).toHaveBeenLastCalledWith('i1', false)
})

test('a save stays unsaved until the 200, then the sent value is the saved one', async () => {
  const request = deferred<SentAnswer>()
  const frame = setup({ send: () => request.promise })
  type('car')
  await press('Check')
  expect(frame.unsaved()).toBe(true)
  expect(frame.onSaved).not.toHaveBeenCalled()
  await act(async () => request.resolve(sent))
  expect(frame.unsaved()).toBe(false)
  expect(frame.onSaved).toHaveBeenCalledWith('i1', sent)
  type('bus')
  expect(frame.unsaved()).toBe(true)
  type('car')
  expect(frame.unsaved()).toBe(false)
})

test('a 200 counts as saved when the re-read after it fails', async () => {
  const frame = setup({ reread: () => Promise.reject(new Error('offline')) })
  type('car')
  await press('Check')
  expect(frame.unsaved()).toBe(false)
  expect(frame.onSaved).toHaveBeenCalledWith('i1', sent)
})

test('a failed save stays unsaved', async () => {
  const frame = setup({
    send: () =>
      Promise.reject(new ApiError({ message: 'failed', status: 500 })),
  })
  type('car')
  await press('Check')
  expect(frame.unsaved()).toBe(true)
  expect(frame.onSaved).not.toHaveBeenCalled()
})

test('after "Answer again" the fitted value of the new view is the saved one', async () => {
  const frame = setup({ stored: storedAnswer(['car']) })
  await answerAgain()
  expect(gap().value).toBe('')
  expect(frame.unsaved()).toBe(false)
  // The removed answer is not the saved one, though `stored` still holds it.
  type('car')
  expect(frame.unsaved()).toBe(true)
  type('')
  expect(frame.unsaved()).toBe(false)
})

test.each([
  [
    'voice',
    voiceRecordingEntry,
    { prompt: 'Say it.', timeLimitSeconds: 60 },
    { mediaId: '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f70' },
  ],
  [
    'photo',
    photoAnswerEntry,
    { prompt: 'Photograph it.', maxPhotos: 3 },
    { mediaIds: ['0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f70'] },
  ],
])(
  'after "Answer again" an empty %s answer is not unsaved',
  async (_, entry, content, answer) => {
    const frame = setup({
      entry: entry as unknown as AnyItemTypeEntry,
      content,
      stored: storedAnswer(answer),
    })
    await answerAgain()
    expect(screen.queryByRole('button', { name: 'Answer again' })).toBeNull()
    expect(frame.unsaved()).toBe(false)
  },
)

test('a pending take is unsaved although its body is the empty one', async () => {
  const frame = setup({
    entry: photoAnswerEntry as unknown as AnyItemTypeEntry,
    content: { prompt: 'Photograph it.', maxPhotos: 3 },
  })
  expect(frame.unsaved()).toBe(false)
  const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' })
  await act(async () => {
    fireEvent.change(
      document.querySelectorAll<HTMLInputElement>('input[type="file"]')[1],
      { target: { files: [file] } },
    )
  })
  expect(frame.unsaved()).toBe(true)
  // New page data does not take the take for the saved value.
  frame.update({ read: 2 })
  expect(frame.unsaved()).toBe(true)
})

test.each([
  ['answered', storedAnswer(['car'])],
  ['unanswered', undefined],
])(
  'a refit of an untouched %s item on new content is not unsaved',
  (_, stored) => {
    const frame = setup({ stored })
    frame.update({
      content: gaps(2),
      stored: stored && { ...stored },
      read: 2,
    })
    expect(gap(2).value).toBe('')
    expect(frame.unsaved()).toBe(false)
    type('bus', 2)
    expect(frame.unsaved()).toBe(true)
  },
)

test.each([
  ['answered', storedAnswer(['car'])],
  ['unanswered', undefined],
])(
  'a change on an %s item after a new read with no refit is unsaved',
  (_, stored) => {
    const frame = setup({ stored })
    frame.update({ stored: stored && { ...stored }, read: 2 })
    type('bus')
    expect(frame.unsaved()).toBe(true)
  },
)

test('a refit does not make a typed change the saved one', () => {
  const frame = setup()
  type('car')
  frame.update({ content: gaps(2), read: 2 })
  expect(gap(1).value).toBe('car')
  expect(frame.unsaved()).toBe(true)
})

test('`readOnly` locks the item, and `hideLockLine` drops the locked line', () => {
  const line = 'This item is in homework you sent'
  const frame = setup({ readOnly: true })
  expect(gap().disabled).toBe(true)
  expect(screen.queryByRole('button', { name: 'Check' })).toBeNull()
  expect(screen.getByText(line, { exact: false })).toBeTruthy()
  frame.update({ hideLockLine: true })
  expect(screen.queryByText(line, { exact: false })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Check' })).toBeNull()
})

test('the submit button takes the label, busy label and variant of the page', async () => {
  setup({
    submitLabel: 'Save',
    submitBusyLabel: 'Saving…',
    submitVariant: 'secondary',
    send: () => new Promise<SentAnswer>(() => {}),
  })
  const button = screen.getByRole('button', { name: 'Save' })
  expect(button.className).toContain('secondary')
  await press('Save')
  expect(
    screen.getByRole('button', { name: 'Saving…' }).getAttribute('aria-busy'),
  ).toBe('true')
})

const messages = {
  sendFailed: 'Not saved, try again.',
  tooLarge: 'Too large to save.',
  answerInvalid: 'The item changed.',
  resultLoadFailed: 'Saved, no details.',
}

test.each([
  ['sendFailed', new ApiError({ message: 'failed', status: 500 })],
  ['tooLarge', new ApiError({ message: 'too large', status: 413 })],
  [
    'answerInvalid',
    new ApiError({
      message: 'invalid',
      status: 400,
      fieldErrors: [{ field: 'answer', code: 'INVALID_FORMAT' }],
    }),
  ],
] as const)('the page words its own %s message', async (key, failure) => {
  setup({ messages, send: () => Promise.reject(failure) })
  await press('Check')
  expect(screen.getByText(messages[key])).toBeTruthy()
})

test('the page words its own message for a result that did not load', async () => {
  setup({ messages, reread: () => Promise.reject(new Error('offline')) })
  await press('Check')
  expect(screen.getByText(messages.resultLoadFailed)).toBeTruthy()
})

test('a value that equals the stored answer is not unsaved: the response of its save was lost', async () => {
  const frame = setup({ send: () => Promise.reject(new TypeError('lost')) })
  type('car')
  await press('Check')
  expect(frame.unsaved()).toBe(true)
  // another read brings what the server did store
  frame.update({ stored: storedAnswer(['car']), read: 2 })
  expect(frame.unsaved()).toBe(false)
  type('bus')
  expect(frame.unsaved()).toBe(true)
})

test('the stored answer of a changed item does not count as saved', () => {
  const frame = setup()
  type('car')
  frame.update({
    stored: { ...storedAnswer(['car']), itemChanged: true },
    read: 2,
  })
  expect(frame.unsaved()).toBe(true)
})

test('a pending take is unsaved beside a stored answer', async () => {
  const frame = setup({
    entry: photoAnswerEntry as unknown as AnyItemTypeEntry,
    content: { prompt: 'Photograph it.', maxPhotos: 3 },
    stored: storedAnswer({
      mediaIds: ['0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f70'],
    }),
  })
  expect(frame.unsaved()).toBe(false)
  const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' })
  await act(async () => {
    fireEvent.change(
      document.querySelectorAll<HTMLInputElement>('input[type="file"]')[1],
      { target: { files: [file] } },
    )
  })
  expect(frame.unsaved()).toBe(true)
})

test('a read with the saved answer ends "the details could not be loaded"', async () => {
  const frame = setup({ reread: () => Promise.reject(new Error('offline')) })
  type('car')
  const older = frame.store.next()
  await press('Check')
  const retry = () => screen.queryByRole('button', { name: 'Try again' })
  expect(retry()).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Answer again' })).toBeNull()

  // a read older than the save keeps the state
  retry()!.focus()
  frame.update({ stored: storedAnswer(['bus']), at: older, read: 2 })
  expect(document.activeElement).toBe(retry())

  frame.update({
    stored: { ...storedAnswer(['car']), submittedAt: sent.submittedAt },
    read: 3,
  })
  expect(retry()).toBeNull()
  // focus was on the button that went: the result line takes it
  const line = document.activeElement!
  expect(line.getAttribute('tabindex')).toBe('-1')
  expect(line.textContent).not.toBe('')
  expect(screen.getByRole('button', { name: 'Answer again' })).toBeTruthy()
})

const notLoaded = () => screen.queryByText(/result could not be loaded/)

test('a read that ends "the details could not be loaded" leaves focus elsewhere where it is', async () => {
  const frame = setup({ reread: () => Promise.reject(new Error('offline')) })
  type('car')
  await press('Check')
  const elsewhere = document.body.appendChild(document.createElement('button'))
  onTestFinished(() => elsewhere.remove())
  elsewhere.focus()

  frame.update({
    stored: { ...storedAnswer(['car']), submittedAt: sent.submittedAt },
  })

  expect(notLoaded()).toBeNull()
  expect(document.activeElement).toBe(elsewhere)
})

test('[web-live-lesson/R6-S14] a removed save takes its unloaded result away, and no other one', async () => {
  const frame = setup({ reread: () => Promise.reject(new Error('offline')) })
  type('car')
  const older = frame.store.next()
  await press('Check')
  type('bus')
  expect(notLoaded()).not.toBeNull()

  frame.update({ stored: undefined, at: older })
  expect(notLoaded()).not.toBeNull()

  frame.update({ stored: undefined })
  expect(notLoaded()).toBeNull()
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  expect(gap().value).toBe('bus')
})

test('[web-live-lesson/R6-S14] a save removed during its re-read shows no result when the re-read fails', async () => {
  let fail: (failure: Error) => void = () => undefined
  const read = new Promise<never[]>((_, reject) => {
    fail = reject
  })
  const frame = setup({ reread: () => read })
  type('car')
  await press('Check')

  frame.update({ stored: undefined })
  await act(async () => fail(new Error('offline')))

  expect(notLoaded()).toBeNull()
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  expect(gap().value).toBe('car')
})

const locked = () =>
  screen.queryByText('This item is in homework you sent', { exact: false })
const refusal = (code: string) =>
  Promise.reject(new ApiError({ message: code, status: 409, code }))
const refused = () => refusal('NO_ATTEMPTS_LEFT')

test.each([
  ['removes', undefined],
  [
    'replaces',
    { ...storedAnswer(['bus']), submittedAt: '2026-03-03T10:00:00Z' },
  ],
])(
  '[web-live-lesson/R6-S14] a read that %s the entry ends the lock of a refused send',
  async (_, next) => {
    const frame = setup({ stored: storedAnswer(['car']), send: refused })
    type('bus')
    await press('Check')
    expect(gap().disabled).toBe(true)

    frame.update({ stored: next, read: 2 })

    expect(locked()).toBeNull()
    expect(gap().disabled).toBe(false)
    expect(screen.getByRole('button', { name: 'Check' })).toBeTruthy()
  },
)

test.each([
  ['NO_ATTEMPTS_LEFT', true],
  ['HOMEWORK_LOCKED', false],
])(
  '[web-live-lesson/R6-S14] a read of the same save keeps the lock of a %s refusal: %s',
  async (code, stays) => {
    const frame = setup({
      stored: storedAnswer(['car']),
      send: () => refusal(code),
    })
    type('bus')
    await press('Check')

    frame.update({ stored: storedAnswer(['car']), read: 2 })

    expect(locked() !== null).toBe(stays)
    expect(gap().disabled).toBe(stays)
  },
)

test('[web-live-lesson/R6-S14] a lock that the read still says stays', async () => {
  const frame = setup({
    stored: storedAnswer(['car']),
    send: () => refusal('HOMEWORK_LOCKED'),
  })
  type('bus')
  await press('Check')

  // Another save: the refusal alone would open the item, so only `locked` can keep it.
  frame.update({
    stored: {
      ...storedAnswer(['car'], true),
      submittedAt: '2026-03-03T10:00:00Z',
    },
    read: 2,
  })

  expect(locked()).not.toBeNull()
  expect(gap().disabled).toBe(true)
})

test('[web-live-lesson/R6-S14] the sent text left in the field is unsent after a reset', async () => {
  const frame = setup()
  type('car')
  await press('Check')
  frame.update({ stored: storedAnswer(['car']), read: 2 })
  expect(frame.unsaved()).toBe(false)

  frame.update({ stored: undefined, read: 3 })

  expect(gap().value).toBe('car')
  expect(frame.unsaved()).toBe(true)
  type('')
  expect(frame.unsaved()).toBe(false)
})

test('[web-live-lesson/R6-S14] an answer loaded with the page and left untouched is unsent after a reset', () => {
  const frame = setup({ stored: storedAnswer(['car']) })
  frame.update({ stored: undefined, read: 2 })
  expect(gap().value).toBe('car')
  expect(frame.unsaved()).toBe(true)
})

test('[web-live-lesson/R6-S14] the text of a save removed before any read had it is unsent', async () => {
  const frame = setup({ reread: () => Promise.reject(new Error('offline')) })
  type('car')
  await press('Check')
  expect(frame.unsaved()).toBe(false)

  frame.update({ stored: undefined })

  expect(frame.unsaved()).toBe(true)
})

const failedBanner = () =>
  screen.queryByText('The answer could not be sent. Try again.')
const lost = () => Promise.reject(new TypeError('lost'))

test('[web-live-lesson/R6-S14] "could not be sent" goes only when a read brings the sent value', async () => {
  const frame = setup({ send: lost })
  type('car')
  await press('Check')
  frame.update({ stored: storedAnswer(['bus']), read: 2 })
  expect(failedBanner()).not.toBeNull()
  frame.update({
    stored: { ...storedAnswer(['car']), itemChanged: true },
    read: 3,
  })
  expect(failedBanner()).not.toBeNull()

  frame.update({ stored: storedAnswer(['car']), read: 4 })

  expect(failedBanner()).toBeNull()
})

test.each([
  ['stored the sent value', ['car'], false],
  ['stored another value', ['bus'], true],
])(
  '[web-live-lesson/R6-S14] a send that fails after a read %s says so only if it was lost',
  async (_, answer, shown) => {
    let fail: (failure: Error) => void = () => undefined
    const request = new Promise<SentAnswer>((_, reject) => {
      fail = reject
    })
    const frame = setup({ send: () => request })
    type('car')
    await press('Check')
    frame.update({ stored: storedAnswer(answer), read: 2 })

    await act(async () => fail(new TypeError('lost')))

    expect(failedBanner() !== null).toBe(shown)
  },
)

const MEDIA = '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f70'
const OTHER = '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f71'

test('[web-live-lesson/R6-S14] a reset leaves a recording field empty', async () => {
  // A browser that records: only there the recorder says a stored answer is replaced.
  vi.stubGlobal('MediaRecorder', { isTypeSupported: () => true })
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia: vi.fn() },
    configurable: true,
  })
  const send = vi.fn(() => Promise.resolve(sent))
  const frame = setup({
    entry: voiceRecordingEntry as unknown as AnyItemTypeEntry,
    content: { prompt: 'Say it.', timeLimitSeconds: 60 },
    stored: storedAnswer({ mediaId: MEDIA }),
    send,
  })
  expect(screen.queryByText(/replaces it/)).not.toBeNull()

  frame.update({ stored: undefined, read: 2 })

  expect(screen.queryByText(/replaces it/)).toBeNull()
  expect(frame.unsaved()).toBe(false)
  await press('Send')
  expect(send).not.toHaveBeenCalled()
  Reflect.deleteProperty(navigator, 'mediaDevices')
  vi.unstubAllGlobals()
})

test('[web-live-lesson/R6-S14] a reset drops the deleted photos and keeps a new one', async () => {
  FakeXhr.instances = []
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
  Object.assign(URL, {
    createObjectURL: () => 'blob:fake',
    revokeObjectURL: () => {},
  })
  vi.mocked(prepareImage).mockResolvedValueOnce(new Blob(['x']))
  const send = vi.fn(() => Promise.resolve(sent))
  const frame = setup({
    entry: photoAnswerEntry as unknown as AnyItemTypeEntry,
    content: { prompt: 'Photograph it.', maxPhotos: 3 },
    stored: storedAnswer({ mediaIds: [MEDIA] }),
    send,
  })
  const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' })
  await act(async () => {
    fireEvent.change(
      document.querySelectorAll<HTMLInputElement>('input[type="file"]')[1],
      { target: { files: [file] } },
    )
  })
  await act(async () => FakeXhr.instances[0].created(OTHER))

  frame.update({ stored: undefined, read: 2 })

  expect(screen.getAllByRole('button', { name: /^Remove photo/ })).toHaveLength(
    1,
  )
  expect(frame.unsaved()).toBe(true)
  await press('Send')
  expect(send).toHaveBeenCalledWith('i1', { mediaIds: [OTHER] })
  vi.unstubAllGlobals()
})

test('[web-live-lesson/R6-S14] a reset of a photo answer leaves the field empty', async () => {
  const send = vi.fn(() => Promise.resolve(sent))
  const frame = setup({
    entry: photoAnswerEntry as unknown as AnyItemTypeEntry,
    content: { prompt: 'Photograph it.', maxPhotos: 3 },
    stored: storedAnswer({ mediaIds: [MEDIA, OTHER] }),
    send,
  })

  frame.update({ stored: undefined, read: 2 })

  expect(
    screen.queryAllByRole('button', { name: /^Remove photo/ }),
  ).toHaveLength(0)
  expect(frame.unsaved()).toBe(false)
  await press('Send')
  expect(send).not.toHaveBeenCalled()
})

test('[web-live-lesson/R6-S14] a reset keeps a photo that is being prepared', async () => {
  const frame = setup({
    entry: photoAnswerEntry as unknown as AnyItemTypeEntry,
    content: { prompt: 'Photograph it.', maxPhotos: 3 },
    stored: storedAnswer({ mediaIds: [MEDIA] }),
  })
  const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' })
  await act(async () => {
    fireEvent.change(
      document.querySelectorAll<HTMLInputElement>('input[type="file"]')[1],
      { target: { files: [file] } },
    )
  })

  frame.update({ stored: undefined, read: 2 })

  expect(
    screen.queryAllByRole('button', { name: /^Remove photo/ }),
  ).toHaveLength(0)
  expect(screen.getByRole('button', { name: 'Cancel: photo 1' })).toBeTruthy()
  expect(frame.unsaved()).toBe(true)
})

test('[web-live-lesson/R6-S14] a removed save ends the lock of a refused send', async () => {
  const send = vi.fn(() => Promise.resolve(sent))
  const frame = setup({
    send,
    reread: () => Promise.reject(new Error('offline')),
  })
  type('car')
  await press('Check')
  send.mockImplementation(refused)
  type('bus')
  await press('Check')
  expect(gap().disabled).toBe(true)

  frame.update({ stored: undefined })

  expect(gap().disabled).toBe(false)
})

test('[web-live-lesson/R6-S14] a read sent before a refused send that lacks the save ends its lock', async () => {
  const send = vi.fn(() => Promise.resolve(sent))
  const frame = setup({
    send,
    reread: () => Promise.reject(new Error('offline')),
  })
  type('car')
  await press('Check')
  const older = frame.store.next()
  send.mockImplementation(refused)
  type('bus')
  await press('Check')
  expect(gap().disabled).toBe(true)

  frame.update({ stored: undefined, at: older })

  expect(gap().disabled).toBe(false)
})

// The send button by its type: its name changes while it is busy.
const checkButton = () =>
  document.querySelector<HTMLButtonElement>('button[type="submit"]')!
// A focus target inside the form that stays enabled during a send.
const resultWrapper = () =>
  document.querySelector<HTMLElement>('form [tabindex="-1"]')!

function outsideButton() {
  const button = document.body.appendChild(document.createElement('button'))
  onTestFinished(() => button.remove())
  return button
}

// Each send waits until the test ends it.
function heldSends() {
  const requests: ReturnType<typeof deferred<SentAnswer>>[] = []
  return {
    send: () => {
      requests.push(deferred<SentAnswer>())
      return requests.at(-1)!.promise
    },
    end: () => act(async () => requests.at(-1)!.resolve(sent)),
  }
}

test('[web-student-content/R4-S7] Focus is restored by a send after one the student left', async () => {
  const requests = heldSends()
  setup({ send: requests.send })
  const elsewhere = outsideButton()
  checkButton().focus()
  await press('Check')
  elsewhere.focus()
  await requests.end()
  expect(document.activeElement).toBe(elsewhere)

  type('bus')
  resultWrapper().focus()
  await press('Check')
  // As a browser does with the focus of a control that turns disabled: no `focusin`.
  resultWrapper().blur()
  expect(document.activeElement).toBe(document.body)
  await requests.end()

  expect(document.activeElement).toBe(resultWrapper())
})

test('[web-student-content/R4-S7] Focus is restored when the student left the form and came back', async () => {
  const requests = heldSends()
  setup({ send: requests.send, stored: storedAnswer(['car']) })
  const elsewhere = outsideButton()
  gap().focus()
  await press('Check')
  elsewhere.focus()
  resultWrapper().focus()
  expect(document.activeElement).toBe(resultWrapper())

  await requests.end()

  expect(document.activeElement).toBe(gap())
})

test('a focus move after a send has ended does not count against the next send', async () => {
  const requests = heldSends()
  setup({ send: requests.send })
  const elsewhere = outsideButton()
  await press('Check')
  await requests.end()

  elsewhere.focus()
  resultWrapper().focus()
  await press('Check')
  resultWrapper().blur()
  await requests.end()

  expect(document.activeElement).toBe(resultWrapper())
})

test('[web-student-content/R4-S7] An ancestor of the form focused during the send does not count as leaving', async () => {
  const requests = heldSends()
  setup({ send: requests.send })
  const ancestor = gap().closest('form')!.parentElement!
  ancestor.setAttribute('tabindex', '-1')
  checkButton().focus()
  await press('Check')
  ancestor.focus()
  expect(document.activeElement).toBe(ancestor)

  await requests.end()

  expect(document.activeElement).toBe(checkButton())
})

const spoken = () =>
  screen
    .getAllByRole('status')
    .map((region) => region.textContent)
    .join('')

test('a failed read after a send says nothing when another read brought a later save', async () => {
  const read = deferred<StoredAnswer[]>()
  const frame = setup({
    reread: () => read.promise.then(() => Promise.reject(new Error('offline'))),
  })
  type('car')
  await press('Check')
  frame.update({
    stored: {
      ...storedAnswer(['bus']),
      result: 'correct',
      submittedAt: '2026-03-03T10:00:00Z',
    },
    read: 2,
  })

  await act(async () => read.resolve([]))

  expect(spoken()).toBe('')
})

test('a failed read after an unchanged resend leaves the result to the block of the send', async () => {
  setup({
    stored: {
      ...storedAnswer(['car']),
      result: 'wrong',
      submittedAt: sent.submittedAt,
    },
    reread: () => Promise.reject(new Error('offline')),
  })

  await press('Check')

  expect(notLoaded()).not.toBeNull()
  expect(spoken()).toBe('')
})

test('a read during a resend ends the busy block of the earlier send', async () => {
  const send = vi.fn(() => Promise.resolve(sent))
  const frame = setup({
    send,
    reread: () => Promise.reject(new Error('offline')),
  })
  type('car')
  await press('Check')
  send.mockImplementation(() => new Promise<SentAnswer>(() => {}))
  type('bus')
  await press('Check')
  expect(notLoaded()).not.toBeNull()

  frame.update({
    stored: { ...storedAnswer(['car']), submittedAt: sent.submittedAt },
    read: 2,
  })

  expect(notLoaded()).toBeNull()
})

test("a reset under focus is not the frame's own removal: it places no focus", () => {
  const focusAfterUnseenRemoval = vi.fn()
  const frame = setup({
    stored: storedAnswer(['car']),
    focusAfterUnseenRemoval,
  })
  act(() => screen.getByRole('button', { name: 'Answer again' }).focus())
  frame.update({ stored: undefined })

  expect(screen.queryByRole('button', { name: 'Answer again' })).toBeNull()
  expect(focusAfterUnseenRemoval).not.toHaveBeenCalled()
})

test('a resend of the stored value that fails says so', async () => {
  setup({
    stored: storedAnswer(['car']),
    send: () => Promise.reject(new Error('offline')),
  })

  await press('Check')

  expect(screen.getByRole('alert').textContent).toContain('could not be sent')
})

test('a read sent before a refused send was answered does not lift its lock', async () => {
  const request = deferred<SentAnswer>()
  const frame = setup({
    stored: storedAnswer(['car']),
    send: () => request.promise,
  })
  await press('Check')
  const start = frame.store.next()
  await act(async () =>
    request.reject(
      new ApiError({
        message: 'locked',
        status: 409,
        code: 'HOMEWORK_LOCKED',
      }),
    ),
  )

  frame.update({ stored: storedAnswer(['car']), at: start })

  expect(gap().matches(':disabled')).toBe(true)
})

test('a 200 after a reset seen during the send does not make the sent value the saved one', async () => {
  const request = deferred<SentAnswer>()
  const frame = setup({
    stored: storedAnswer(['bus']),
    send: () => request.promise,
    reread: offline,
  })
  type('car')
  await press('Check')
  frame.update({ stored: undefined })
  await act(async () => request.resolve(sent))

  // A changed item shows no result, so only the baseline says what is saved.
  frame.update({ stored: { ...storedAnswer(['car']), itemChanged: true } })

  expect(gap().value).toBe('car')
  expect(frame.unsaved()).toBe(true)
})

test('a 200 counts as saved while the own read runs', async () => {
  const request = deferred<SentAnswer>()
  const own = deferred<StoredAnswer[]>()
  const frame = setup({
    send: () => request.promise,
    reread: () => own.promise,
  })
  type('car')
  await press('Check')
  await act(async () => request.resolve(sent))

  expect(screen.getByRole('button', { name: 'Checking…' })).toBeTruthy()
  expect(frame.unsaved()).toBe(false)
})

test('a successful send that ended before the mount is not shown again', () => {
  const frame = setup({
    seed: (store) => {
      store.applyRead([storedAnswer(['car'])], store.next())
      const at = store.startSend('i1', ['bus'])!
      store.endSend('i1', at, {
        sent: { ...sent, submittedAt: storedAnswer(['car']).submittedAt },
      })
    },
  })

  expect(gap().value).toBe('car')
  expect(spoken()).toBe('')
  expect(frame.unsaved()).toBe(false)
})

// A frame mounted after the send of `value` failed with `cause` while no frame could show it.
function mountedAfterFailure(
  cause: unknown,
  value: unknown = ['car'],
  {
    before,
    after,
    ...overrides
  }: Partial<Props> & {
    // Writes of the store before the send, and between its start and its end.
    before?: (store: ReturnType<typeof createAnswerStore>) => void
    after?: (store: ReturnType<typeof createAnswerStore>) => void
  } = {},
) {
  return setup({
    ...overrides,
    seed: (store) => {
      before?.(store)
      const at = store.startSend('i1', value)!
      after?.(store)
      store.endSend('i1', at, { failure: { cause, at: store.next() } })
    },
  })
}

test('a mount after a failed send that nobody saw has its value, unsent, says the failure once and moves no focus', async () => {
  const send = vi.fn(() => Promise.resolve(sent))
  const frame = mountedAfterFailure(new Error('offline'), ['car'], {
    before: (store) => store.applyRead([storedAnswer(['bus'])], store.next()),
    send,
  })

  expect(gap().value).toBe('car')
  expect(frame.unsaved()).toBe(true)
  expect(screen.getAllByRole('alert')).toHaveLength(1)
  expect(screen.getByRole('alert').textContent).toContain('could not be sent')
  expect(document.activeElement).toBe(document.body)
  expect(frame.store.get('i1')?.ended).toBeUndefined()

  await press('Check')
  expect(send).toHaveBeenCalledWith('i1', { answer: ['car'] })
})

test('a mount after a 409 that nobody saw has the value and the lock', () => {
  mountedAfterFailure(
    new ApiError({ message: 'locked', status: 409, code: 'LOCKED' }),
  )

  expect(gap().value).toBe('car')
  expect(gap().matches(':disabled')).toBe(true)
  expect(screen.queryByRole('button', { name: 'Check' })).toBeNull()
  expect(document.activeElement).toBe(document.body)
})

test('a mount after a 400 with unit errors that nobody saw has the value and marks the unit', () => {
  mountedAfterFailure(unitProblem(0))

  expect(gap().value).toBe('car')
  expect(gap().getAttribute('aria-invalid')).toBe('true')
  expect(document.activeElement).toBe(document.body)
})

test('a mount after a failed send in a closed homework shows the stored answer, says nothing and takes the end out', () => {
  const frame = mountedAfterFailure(new Error('offline'), ['car'], {
    before: (store) => store.applyRead([storedAnswer(['bus'])], store.next()),
    takesNoAnswers: true,
  })

  expect(gap().value).toBe('bus')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(frame.unsaved()).toBe(false)
  expect(frame.store.get('i1')?.ended).toBeUndefined()
})

test('a mount after a failed send keeps a reset seen since the send started', () => {
  const frame = mountedAfterFailure(new Error('offline'), ['car'], {
    before: (store) => store.applyRead([storedAnswer(['bus'])], store.next()),
    after: (store) => {
      store.applyRead([], store.next())
      // A changed item shows no result, so only the baseline says what is saved.
      store.applyRead(
        [{ ...storedAnswer(['car']), itemChanged: true }],
        store.next(),
      )
    },
  })

  expect(gap().value).toBe('car')
  expect(frame.unsaved()).toBe(true)
})

test('a mount after a failed send of photos keeps the new one and drops the reset one', async () => {
  const [old, taken] = [
    '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f71',
    '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f72',
  ]
  const frame = mountedAfterFailure(
    new Error('offline'),
    { mediaIds: [old, taken] },
    {
      entry: photoAnswerEntry as unknown as AnyItemTypeEntry,
      content: { prompt: 'Photograph it.', maxPhotos: 3 },
      before: (store) =>
        store.applyRead([storedAnswer({ mediaIds: [old] })], store.next()),
      after: (store) => store.applyRead([], store.next()),
    },
  )
  await act(async () => {})

  expect(screen.getAllByRole('listitem')).toHaveLength(1)
  expect(frame.unsaved()).toBe(true)
  expect(screen.getAllByRole('alert')).toHaveLength(1)
})

test('a later save of another device applied before the 200 keeps the field unsent', async () => {
  const request = deferred<SentAnswer>()
  const later = {
    ...storedAnswer(['bus']),
    submittedAt: '2026-03-03T10:00:00Z',
  }
  const frame = setup({
    send: () => request.promise,
    reread: () => Promise.resolve([later]),
  })
  type('car')
  await press('Check')
  frame.update({ stored: later })

  await act(async () => request.resolve(sent))

  expect(gap().value).toBe('car')
  expect(frame.unsaved()).toBe(true)
})

test('a frame mounted during a send counts the drops since the send started', () => {
  const frame = setup({
    seed: (store) => {
      store.applyRead([storedAnswer(['bus'])], store.next())
      store.startSend('i1', ['car'])
      store.applyRead([], store.next())
      // A changed item shows no result, so only the baseline says what is saved.
      store.applyRead(
        [{ ...storedAnswer(['car']), itemChanged: true }],
        store.next(),
      )
    },
  })

  expect(gap().value).toBe('car')
  expect(frame.unsaved()).toBe(true)
})

test('a frame mounted during a send drops the reset photo and keeps the new one after a reset seen before its 200', async () => {
  const [old, taken] = [
    '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f71',
    '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f72',
  ]
  setup({
    entry: photoAnswerEntry as unknown as AnyItemTypeEntry,
    content: { prompt: 'Photograph it.', maxPhotos: 3 },
    seed: (store) => {
      store.applyRead([storedAnswer({ mediaIds: [old] })], store.next())
      const at = store.startSend('i1', { mediaIds: [old, taken] })!
      store.applyRead([], store.next())
      store.sendSaved('i1', at, sent)
    },
  })
  await act(async () => {})

  expect(screen.queryAllByRole('listitem')).toHaveLength(1)
})

test('a mount after a reset keeps the photos that are stored since', async () => {
  const [old, later] = [
    '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f71',
    '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f72',
  ]
  setup({
    entry: photoAnswerEntry as unknown as AnyItemTypeEntry,
    content: { prompt: 'Photograph it.', maxPhotos: 3 },
    seed: (store) => {
      store.applyRead([storedAnswer({ mediaIds: [old] })], store.next())
      store.applyRead([], store.next())
      store.applyRead([storedAnswer({ mediaIds: [later] })], store.next())
    },
  })
  await act(async () => {})

  expect(screen.getAllByRole('button', { name: /^Remove photo/ })).toHaveLength(
    1,
  )
})

test.each([
  ['with no send', false],
  ['during a send with no drop', true],
])('a frame mounted %s takes the stored answer as saved', (_, pending) => {
  const frame = setup({
    seed: (store) => {
      store.applyRead(
        [{ ...storedAnswer(['car']), itemChanged: true }],
        store.next(),
      )
      if (pending) store.startSend('i1', ['car'])
    },
  })

  expect(gap().value).toBe('car')
  expect(frame.unsaved()).toBe(false)
})

const offline = () => Promise.reject(new Error('offline'))

test('a failed send of a closed homework puts back the answer of an earlier send that no read holds', async () => {
  const send = vi.fn(() => Promise.resolve(sent))
  const frame = setup({ send, reread: offline })
  type('car')
  await press('Check')
  send.mockImplementation(offline)
  type('bus')
  frame.update({ takesNoAnswers: true })
  await press('Check')

  expect(gap().value).toBe('car')
})

test('a failed send of a closed homework takes the stored answer a later read brought', async () => {
  const changed = (value: string) => ({
    ...storedAnswer([value]),
    itemChanged: true,
  })
  const frame = setup({
    stored: changed('old'),
    send: offline,
    takesNoAnswers: true,
  })
  frame.update({ stored: changed('car') })
  type('bus')
  await press('Check')

  expect(gap().value).toBe('car')
  expect(frame.unsaved()).toBe(false)
})

// The tiles of the photo `View`, not the sent photos of the result.
const tiles = () =>
  screen
    .queryAllByRole('listitem')
    .filter((item) => item.closest('[role="group"]') === null)

test('a failed send of a closed homework brings the stored photos back', async () => {
  setup({
    entry: photoAnswerEntry as unknown as AnyItemTypeEntry,
    content: { prompt: 'Photograph it.', maxPhotos: 3 },
    stored: storedAnswer({
      mediaIds: [
        '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f71',
        '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f72',
      ],
    }),
    send: offline,
    takesNoAnswers: true,
  })
  await act(async () => {
    fireEvent.click(screen.getAllByRole('button', { name: /^Remove photo/ })[0])
  })
  expect(tiles()).toHaveLength(1)
  await press('Send')

  expect(tiles()).toHaveLength(2)
})

test('a resend after a failed own read keeps the earlier block and "Try again", busy', async () => {
  const send = vi.fn(() => Promise.resolve(sent))
  const reread = vi.fn<() => Promise<StoredAnswer[]>>(offline)
  setup({ send, reread })
  type('car')
  await press('Check')
  send.mockImplementation(() => new Promise<SentAnswer>(() => {}))
  type('bus')
  await press('Check')

  const retry = screen.getByRole('button', { name: 'Try again' })
  expect(retry.getAttribute('aria-disabled')).toBe('true')
  expect(retry.closest('[aria-busy="true"]')).not.toBeNull()
  await press('Try again')
  expect(reread).toHaveBeenCalledTimes(1)
})

// A frame that takes the place of one whose send is pending; `end` answers that send.
function mountedDuringSend() {
  let at = 0
  const frame = setup({
    seed: (store) => {
      at = store.startSend('i1', ['car'])!
    },
  })
  const end = (cause: unknown) =>
    act(async () =>
      frame.store.endSend('i1', at, {
        failure: { cause, at: frame.store.next() },
      }),
    )
  return { frame, end }
}

const unitProblem = (index: number) =>
  new ApiError({
    message: 'invalid',
    status: 400,
    fieldErrors: [{ field: `answer[${index}]`, code: 'TOO_LONG' }],
  })

test('a frame that did not start the send says "could not be sent" for units it does not draw, and moves no focus', async () => {
  const { end } = mountedDuringSend()

  await end(unitProblem(4))

  expect(screen.getByRole('alert').textContent).toContain('could not be sent')
  expect(document.activeElement).toBe(document.body)
})

test('a frame that did not start the send marks a drawn unit and moves no focus', async () => {
  const { end } = mountedDuringSend()

  await end(unitProblem(0))

  expect(gap().getAttribute('aria-invalid')).toBe('true')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(document.activeElement).toBe(document.body)
})

test('a frame that did not start the send shows the lock of a 409 and leaves focus', async () => {
  const { end } = mountedDuringSend()

  await end(new ApiError({ message: 'locked', status: 409, code: 'LOCKED' }))

  expect(gap().matches(':disabled')).toBe(true)
  expect(screen.queryByRole('button', { name: 'Check' })).toBeNull()
  expect(document.activeElement).toBe(document.body)
})

test('nothing says the details are missing while the own read of a 200 runs', async () => {
  setup({ reread: () => new Promise<StoredAnswer[]>(() => {}) })
  type('car')
  await press('Check')

  expect(screen.getByRole('button', { name: 'Checking…' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
})

// The browser can record.
function stubRecorder() {
  vi.stubGlobal('MediaRecorder', { isTypeSupported: () => true })
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia: vi.fn() },
    configurable: true,
  })
  onTestFinished(() => {
    Reflect.deleteProperty(navigator, 'mediaDevices')
    vi.unstubAllGlobals()
  })
}

// A voice item that takes the place of one whose send of the take `MEDIA` is pending.
function recorderDuringSend(
  stored?: StoredAnswer,
  overrides: Partial<Props> = {},
) {
  stubRecorder()
  let at = 0
  const frame = setup({
    entry: voiceRecordingEntry as unknown as AnyItemTypeEntry,
    content: { prompt: 'Say it.', timeLimitSeconds: 60 },
    seed: (store) => {
      if (stored) store.applyRead([stored], store.next())
      at = store.startSend('i1', { mediaId: MEDIA })!
    },
    ...overrides,
  })
  const note = () => screen.queryByText(/replaces it/)
  const fail = () =>
    act(async () =>
      frame.store.endSend('i1', at, {
        failure: { cause: new Error('offline'), at: frame.store.next() },
      }),
    )
  const succeed = () =>
    act(async () => {
      frame.store.sendSaved('i1', at, sent)
      frame.store.endSend('i1', at, { sent })
    })
  return { note, fail, succeed }
}

test.each([
  ['no stored recording', undefined],
  ['an older one', storedAnswer({ mediaId: OTHER })],
])(
  'no recorder note for a take that is not stored, with %s: pending and after a failed send',
  async (_, stored) => {
    const { note, fail } = recorderDuringSend(stored)
    expect(note()).toBeNull()

    await fail()

    expect(screen.getByRole('alert')).toBeTruthy()
    expect(note()).toBeNull()
  },
)

test('no recorder note for a take whose send failed before the mount', () => {
  stubRecorder()
  mountedAfterFailure(
    new Error('offline'),
    { mediaId: MEDIA },
    {
      entry: voiceRecordingEntry as unknown as AnyItemTypeEntry,
      content: { prompt: 'Say it.', timeLimitSeconds: 60 },
      before: (store) =>
        store.applyRead([storedAnswer({ mediaId: OTHER })], store.next()),
    },
  )

  expect(screen.getByRole('alert')).toBeTruthy()
  expect(screen.queryByText(/replaces it/)).toBeNull()
})

test('the recorder note is shown once the record holds the take', async () => {
  const { note, succeed } = recorderDuringSend()
  expect(note()).toBeNull()

  await succeed()

  expect(note()).not.toBeNull()
})

test('the recorder note is shown for a stored recording sent again', () => {
  const { note } = recorderDuringSend(storedAnswer({ mediaId: MEDIA }))

  expect(note()).not.toBeNull()
})

test('a closed homework shows the note of the stored recording after a failed send', async () => {
  const { note, fail } = recorderDuringSend(storedAnswer({ mediaId: OTHER }), {
    takesNoAnswers: true,
  })

  await fail()

  expect(note()).not.toBeNull()
})

test('nothing is sent while "Try again" is pending', async () => {
  const send = vi.fn(() => Promise.resolve(sent))
  const reread = vi.fn<() => Promise<StoredAnswer[]>>(offline)
  setup({ send, reread })
  type('car')
  await press('Check')
  reread.mockImplementation(() => new Promise<StoredAnswer[]>(() => {}))
  await press('Try again')
  type('bus')
  await press('Check')

  expect(send).toHaveBeenCalledTimes(1)
})

test('a send answered 404 for a lesson that is gone says nothing at the item', async () => {
  setup({
    send: () => Promise.reject(new ApiError({ message: 'gone', status: 404 })),
    recheck: () => Promise.resolve('gone' as const),
  })
  type('car')
  await press('Check')

  expect(screen.getByRole('button', { name: 'Check' })).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  expect(gap().value).toBe('car')
})

test('a read after a send that finds the item locked tells the page', async () => {
  const onStoredChange = vi.fn()
  setup({
    onStoredChange,
    reread: () => Promise.resolve([storedAnswer(['car'], true)]),
  })
  type('car')
  await press('Check')

  expect(onStoredChange).toHaveBeenCalledWith('i1', 'locked')
})

test('a frame that did not start the send leaves focus when the item turns out locked', async () => {
  const { frame } = mountedDuringSend()
  await act(async () => {
    const at = frame.store.get('i1')!.sending!.at
    frame.store.applyOwn(
      'i1',
      { ...storedAnswer(['car'], true), submittedAt: sent.submittedAt },
      frame.store.next(),
    )
    frame.store.endSend('i1', at, { sent })
  })

  expect(screen.queryByRole('button', { name: 'Check' })).toBeNull()
  expect(document.activeElement).toBe(document.body)
})

test.each([
  ['whose own read failed', sent, true],
  ['that stored nothing', { ...sent, submittedAt: null as never }, false],
])(
  'a frame that did not start the send shows the end of a 200 %s',
  async (_, answered, detailsMissing) => {
    const { frame } = mountedDuringSend()
    await act(async () => {
      const at = frame.store.get('i1')!.sending!.at
      frame.store.sendSaved('i1', at, answered)
      frame.store.endSend('i1', at, { sent: answered })
    })

    expect(screen.queryByRole('button', { name: 'Try again' }) !== null).toBe(
      detailsMissing,
    )
    expect(screen.queryByRole('alert') !== null).toBe(detailsMissing)
    expect(gap().value).toBe('car')
    expect(gap().matches(':disabled')).toBe(false)
    expect(frame.unsaved()).toBe(false)
  },
)

test('a resend counts as saved while its own read runs', async () => {
  const reread = vi.fn<() => Promise<StoredAnswer[]>>(offline)
  const later = { ...sent, submittedAt: '2026-03-03T10:00:00Z' }
  const send = vi.fn(() => Promise.resolve(sent))
  const frame = setup({ send, reread })
  type('car')
  await press('Check')
  reread.mockImplementation(() => new Promise<StoredAnswer[]>(() => {}))
  send.mockImplementation(() => Promise.resolve(later))
  type('bus')
  await press('Check')

  expect(frame.unsaved()).toBe(false)
})

test('a frame mounted during a resend does not count what is sent as saved', () => {
  const frame = setup({
    seed: (store) => {
      store.saved('i1', sent, ['car'], store.next())
      store.startSend('i1', ['bus'])
    },
  })

  expect(gap().value).toBe('bus')
  expect(frame.unsaved()).toBe(true)
})

test('the page hears of a save also when the frame that sent it is gone', async () => {
  const request = deferred<SentAnswer>()
  const onStoredChange = vi.fn()
  const frame = setup({ send: () => request.promise, onStoredChange })
  type('car')
  await press('Check')
  frame.unmount()

  await act(async () => request.resolve(sent))

  expect(onStoredChange).toHaveBeenCalledWith('i1', 'answered')
})

// A read that brings a save of another device.
const otherSave = (answer: unknown) => ({
  ...storedAnswer(answer),
  submittedAt: '2026-03-03T10:00:00Z',
})

test('a field the student emptied takes a save of another device as the saved one', () => {
  const frame = setup({ stored: storedAnswer(['car']) })
  type('')

  frame.update({ stored: otherSave(['bus']) })
  type('car')

  expect(gap().value).toBe('car')
  expect(frame.unsaved()).toBe(true)
})

test('text typed before the first answer arrives stays, and is unsent', () => {
  const frame = setup()
  type('car')

  frame.update({ stored: otherSave(['bus']) })

  expect(gap().value).toBe('car')
  expect(frame.unsaved()).toBe(true)
})

test('a read that shows the own save before the `PUT` answers leaves a kept unit saved after the end', async () => {
  const put = deferred<SentAnswer>()
  const reread = vi.fn(() => Promise.resolve([storedAnswer(['car'])]))
  const frame = setup({ send: () => put.promise, reread })
  type('bus')
  await press('Check')

  // The server kept the old value of a finished unit.
  const own = { ...storedAnswer(['car']), submittedAt: sent.submittedAt! }
  reread.mockImplementation(() => Promise.resolve([own]))
  frame.update({ stored: own })
  expect(frame.unsaved()).toBe(true)
  await act(async () => put.resolve(sent))

  expect(gap().value).toBe('bus')
  expect(frame.unsaved()).toBe(false)
})

const [A, B, C, D] = ['1', '2', '3', '4'].map(
  (last) => `0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f8${last}`,
)
const photoFrame = (overrides: Partial<Props> = {}) =>
  setup({
    entry: photoAnswerEntry as unknown as AnyItemTypeEntry,
    content: { prompt: 'Photograph it.', maxPhotos: 3 },
    ...overrides,
  })
const storedPhotos = (...mediaIds: string[]) => storedAnswer({ mediaIds })

test('two reads that fall into one render lose no replaced photo', async () => {
  const frame = photoFrame({ stored: storedPhotos(A, B) })

  await act(async () => {
    const { store } = frame
    store.applyRead([otherSave({ mediaIds: [A, C] })], store.next())
    const last = { ...otherSave({ mediaIds: [D] }), submittedAt: '2026-03-04' }
    store.applyRead([last], store.next())
  })

  expect(tiles()).toHaveLength(0)
})

test('a frame mounted during a send drops a photo that another device deleted meanwhile', async () => {
  photoFrame({
    seed: (store) => {
      store.applyRead([storedPhotos(A, B)], store.next())
      store.startSend('i1', { mediaIds: [A, B] })
      store.applyRead([otherSave({ mediaIds: [A, C] })], store.next())
    },
  })
  await act(async () => {})

  expect(tiles()).toHaveLength(1)
})

test('a later save that a read brought before the 200 takes the sent photo from the field', async () => {
  let at = 0
  const frame = photoFrame({
    seed: (store) => {
      store.applyRead([storedPhotos(A)], store.next())
      at = store.startSend('i1', { mediaIds: [A, B] })!
    },
  })
  // Another device removed the just sent B, and the read came before the 200.
  await act(async () => frame.update({ stored: otherSave({ mediaIds: [A] }) }))
  expect(tiles()).toHaveLength(2)

  await act(async () => frame.store.sendSaved('i1', at, sent))

  expect(tiles()).toHaveLength(1)
})

test("a read of the frame's own save drops no photo of the field", async () => {
  const put = deferred<SentAnswer>()
  const frame = photoFrame({
    stored: storedPhotos(A, B),
    send: () => put.promise,
  })
  await act(async () => {
    fireEvent.click(screen.getAllByRole('button', { name: /^Remove photo/ })[1])
  })
  await press('Send')

  frame.update({
    stored: { ...storedPhotos(A), submittedAt: sent.submittedAt! },
  })

  expect(tiles()).toHaveLength(1)
})

test('a stored recording that another device sends again stays in the field', async () => {
  stubRecorder()
  const frame = setup({
    entry: voiceRecordingEntry as unknown as AnyItemTypeEntry,
    content: { prompt: 'Say it.', timeLimitSeconds: 60 },
    stored: storedAnswer({ mediaId: MEDIA }),
  })

  await act(async () => frame.update({ stored: otherSave({ mediaId: MEDIA }) }))

  expect(frame.unsaved()).toBe(false)
})

test('a reset after a replaced recording takes the recorder note away', async () => {
  stubRecorder()
  const frame = setup({
    entry: voiceRecordingEntry as unknown as AnyItemTypeEntry,
    content: { prompt: 'Say it.', timeLimitSeconds: 60 },
    stored: storedAnswer({ mediaId: MEDIA }),
  })
  await act(async () => frame.update({ stored: otherSave({ mediaId: OTHER }) }))
  expect(screen.queryByText(/replaces it/)).not.toBeNull()

  await act(async () => frame.update({ stored: undefined }))

  expect(screen.queryByText(/replaces it/)).toBeNull()
})

test('the recorder note comes back once a later take of the same frame is stored', async () => {
  stubRecorder()
  let at = 0
  const frame = setup({
    entry: voiceRecordingEntry as unknown as AnyItemTypeEntry,
    content: { prompt: 'Say it.', timeLimitSeconds: 60 },
    seed: (store) => {
      at = store.startSend('i1', { mediaId: OTHER })!
    },
  })
  await act(async () =>
    frame.store.endSend('i1', at, {
      failure: { cause: new Error('offline'), at: frame.store.next() },
    }),
  )
  fakeMedia()
  await attachRecording(document.querySelector('form')!)
  await press('Send')

  await press('Record again')
  await press('Discard and record again')

  expect(screen.queryByText(/replaces it/)).not.toBeNull()
})

test.each([
  ['an answer that the student emptied', storedAnswer(['car'])],
  ['a blank answer that is stored blank', storedAnswer([''])],
  ['an item with no stored answer', undefined],
])('a blank value is sent: %s', async (_, stored) => {
  const send = vi.fn(() => Promise.resolve(sent))
  setup({ stored, send })
  type('x')
  type('')

  await press('Check')

  expect(send).toHaveBeenCalledWith('i1', { answer: [''] })
})

test('an untouched empty field is not sent over an answer the record holds', async () => {
  const send = vi.fn(() => Promise.resolve(sent))
  const frame = setup({ send })
  // Before the frame renders the read: the record alone says what is stored.
  await act(async () => {
    frame.store.applyRead([storedAnswer(['car'])], frame.store.next())
    fireEvent.submit(gap().closest('form')!)
  })

  expect(send).not.toHaveBeenCalled()
})

test('typed text is sent over an answer that the field never held', async () => {
  const send = vi.fn(() => Promise.resolve(sent))
  const frame = setup({ send })
  frame.update({ stored: storedAnswer(['car']) })
  type('bus')

  await press('Check')

  expect(send).toHaveBeenCalledWith('i1', { answer: ['bus'] })
})

test('a read refused as older takes no photo from the field', async () => {
  const frame = photoFrame({ stored: storedPhotos(A, B) })

  await act(async () => frame.update({ stored: undefined, at: 0 }))

  expect(tiles()).toHaveLength(2)
})

test('a reset and the 200 of a new save in one render keep the recorder note', async () => {
  stubRecorder()
  const frame = setup({
    entry: voiceRecordingEntry as unknown as AnyItemTypeEntry,
    content: { prompt: 'Say it.', timeLimitSeconds: 60 },
    stored: storedAnswer({ mediaId: MEDIA }),
  })

  await act(async () => {
    const { store } = frame
    store.applyRead([], store.next())
    store.saved('i1', sent, { mediaId: OTHER }, store.next())
  })

  expect(screen.queryByText(/replaces it/)).not.toBeNull()
})
