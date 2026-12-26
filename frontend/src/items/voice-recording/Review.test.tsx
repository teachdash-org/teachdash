import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../../App'
import { onCaughtError } from '../../caughtError'
import { setUiLanguage } from '../../i18n'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { setWide } from '../../test-viewport'
import { ITEM_TYPES, ItemTypesContext } from '../registry'
import { voiceRecordingEntry } from './entry'
import type { VoiceRecordingContent } from './project'

// The review, the upload, the attached state, the upload errors, the "Record again"
// confirmation and the value protocol (web-item-voice-recording R3-S1 to R3-S3, R3-S5 to R3-S7,
// R3-S9, R3-S12, and the upload parts of R2-S10). Nothing here uses a real microphone or a real
// request: `MediaRecorder`, `getUserMedia` and `XMLHttpRequest` are fakes, the page's own
// requests go through a stubbed `fetch`.

const View = voiceRecordingEntry.View

class FakeTrack extends EventTarget {
  stop = vi.fn()
}

class FakeRecorder extends EventTarget {
  static instances: FakeRecorder[] = []
  static isTypeSupported = vi.fn(
    (type: string) => type === 'audio/webm;codecs=opus',
  )
  static throwOnConstruct = false
  // The bytes the recorder hands over when it is stopped.
  static bytesOnStop = 1000
  state: 'inactive' | 'recording' = 'inactive'
  mimeType: string
  start = vi.fn(() => {
    this.state = 'recording'
    this.dispatchEvent(new Event('start'))
  })
  stop = vi.fn(() => {
    this.state = 'inactive'
    if (FakeRecorder.bytesOnStop > 0) {
      const event = new Event('dataavailable')
      Object.defineProperty(event, 'data', {
        value: new Blob([new Uint8Array(FakeRecorder.bytesOnStop)]),
      })
      this.dispatchEvent(event)
    }
    this.dispatchEvent(new Event('stop'))
  })
  constructor(
    public stream: MediaStream,
    options: { mimeType: string },
  ) {
    super()
    if (FakeRecorder.throwOnConstruct) {
      throw new DOMException('no', 'NotSupportedError')
    }
    this.mimeType = options.mimeType
    FakeRecorder.instances.push(this)
  }
}

class FakeXhr {
  static instances: FakeXhr[] = []
  aborted = false
  status = 0
  responseText = ''
  contentType: string | null = null
  headers: Record<string, string> = {}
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
  created(id = '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f70') {
    this.answer(
      201,
      JSON.stringify({
        id,
        kind: 'audio',
        contentType: 'audio/webm',
        sizeBytes: 1000,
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
}

const getUserMedia = vi.fn()
const createObjectURL = vi.fn((blob: Blob) => `blob:fake/${blob.size}`)
const revokeObjectURL = vi.fn()
const fetchMock = vi.fn()
const NOTE = 'Recording attached to your answer.'
const MEDIA_ID = '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f70'

let tracks: FakeTrack[] = []

function grantedStream() {
  const track = new FakeTrack()
  tracks.push(track)
  return { getTracks: () => [track] } as unknown as MediaStream
}

beforeEach(async () => {
  await setUiLanguage('en')
  FakeRecorder.instances = []
  FakeRecorder.throwOnConstruct = false
  FakeRecorder.bytesOnStop = 1000
  FakeXhr.instances = []
  tracks = []
  vi.stubGlobal('MediaRecorder', FakeRecorder)
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
  vi.stubGlobal('fetch', fetchMock)
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia },
    configurable: true,
  })
  Object.assign(URL, { createObjectURL, revokeObjectURL })
  getUserMedia.mockImplementation(() => Promise.resolve(grantedStream()))
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  document.cookie = 'XSRF-TOKEN=csrf-1'
  setWide(true)
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  getUserMedia.mockReset()
  createObjectURL.mockClear()
  revokeObjectURL.mockClear()
  fetchMock.mockReset()
  Reflect.deleteProperty(navigator, 'mediaDevices')
  document.cookie = 'XSRF-TOKEN=; max-age=0'
  await setUiLanguage('en')
})

const CONTENT: VoiceRecordingContent = {
  prompt: 'Describe your room.',
  text: 'My room is small.',
  timeLimitSeconds: 60,
}

function renderView(answer?: unknown, disabled?: boolean) {
  const onAnswer = vi.fn()
  const view = render(
    <View
      content={CONTENT}
      lang="en"
      answer={answer as never}
      onAnswer={onAnswer}
      disabled={disabled}
    />,
  )
  return { onAnswer, view }
}

const live = () =>
  document.querySelector('div[lang] > [role="status"]') as HTMLElement
const button = (name: string | RegExp) =>
  screen.getByRole('button', { name }) as HTMLButtonElement
const maybeButton = (name: string | RegExp) =>
  screen.queryByRole('button', { name }) as HTMLButtonElement | null
const press = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(button(name))
  })
}
const settle = () => act(async () => {})
const player = () => document.querySelector('audio') as HTMLAudioElement | null

// Record, grant, Stop: the review.
async function toReview(ui = 'en') {
  const names = ui === 'en' ? ['Record', 'Stop'] : ['Записать', 'Остановить']
  await press(names[0])
  await settle()
  await press(names[1])
  await settle()
}

async function toUploading() {
  await toReview()
  await press('Use this recording')
  return FakeXhr.instances[0]
}

test('[web-item-voice-recording/R3-S1] Stopping shows the review with the label focused, the length, a player and two actions', async () => {
  vi.useFakeTimers()
  const { onAnswer } = renderView({ mediaId: 'stored' })
  const beforeUnload = vi.spyOn(window, 'addEventListener')
  fireEvent.click(button('Record'))
  await settle()
  // a recorded time of 42 seconds from the faked clock
  act(() => {
    vi.advanceTimersByTime(42_000)
  })
  await press('Stop')
  act(() => {
    vi.advanceTimersByTime(1)
  })

  const label = screen.getByText('Your recording', { selector: 'p' })
  expect(label.getAttribute('tabindex')).toBe('-1')
  expect(document.activeElement).toBe(label)
  expect(screen.getByText('Length 0:42')).toBeTruthy()
  const audio = player()!
  expect(audio.hasAttribute('controls')).toBe(true)
  expect(audio.getAttribute('preload')).toBe('metadata')
  expect(audio.getAttribute('src')).toBe('blob:fake/1000')
  expect(audio.getAttribute('aria-label')).toBe('Your recording')
  expect(audio.hasAttribute('autoplay')).toBe(false)
  expect(audio.hasAttribute('loop')).toBe(false)
  expect(button('Use this recording').className).toContain('primary')
  expect(button('Record again').className).toContain('secondary')
  expect(maybeButton('Stop')).toBeNull()
  expect(live().textContent).toBe('Recording stopped. 0:42 recorded.')
  // the value is the pending marker from the press of "Record" on, never the stored answer
  expect(onAnswer.mock.calls).toEqual([[{ pending: true }]])
  // no leave guard is registered for the take
  expect(
    beforeUnload.mock.calls.filter(([type]) => type === 'beforeunload'),
  ).toHaveLength(0)
})

test('[web-item-voice-recording/R3-S1] The length is the timer, never the duration of the player', async () => {
  renderView()
  await toReview()
  const audio = player()!
  Object.defineProperty(audio, 'duration', { value: Infinity })
  fireEvent(audio, new Event('durationchange'))
  expect(screen.getByText('Length 0:00')).toBeTruthy()
})

test('[web-item-voice-recording/R3-S1] The File that is uploaded has the base type of the format and a matching extension', async () => {
  renderView()
  await toReview()
  await press('Use this recording')
  const xhr = FakeXhr.instances[0]
  const file = (xhr.body as FormData).get('file') as File
  expect(file.name).toBe('recording.webm')
  expect(file.type).toBe('audio/webm')
  expect(file.size).toBe(1000)
})

test('[web-item-voice-recording/R3-S1] The review reads in Russian', async () => {
  await setUiLanguage('ru')
  renderView()
  await toReview('ru')
  expect(screen.getByText('Ваша запись', { selector: 'p' })).toBeTruthy()
  expect(screen.getByText('Длительность 0:00')).toBeTruthy()
  expect(button('Использовать эту запись')).toBeTruthy()
  expect(button('Записать заново')).toBeTruthy()
  await waitFor(() =>
    expect(live().textContent).toBe('Запись остановлена. Записано: 0:00.'),
  )
})

test('[web-item-voice-recording/R3-S2] "Use this recording" sends one request with the CSRF header and shows progress, a "Cancel" and the busy button', async () => {
  const { onAnswer } = renderView()
  await toReview()
  await press('Use this recording')

  expect(FakeXhr.instances).toHaveLength(1)
  const xhr = FakeXhr.instances[0]
  expect(xhr.url).toBe('/api/student/media')
  expect(xhr.headers['X-XSRF-TOKEN']).toBe('csrf-1')
  act(() => xhr.progress(40, 100))

  const bar = screen.getByRole('progressbar', {
    name: 'Uploading the recording…',
  })
  expect(bar.getAttribute('value')).toBe('40')
  expect(screen.getByText('40%')).toBeTruthy()
  expect(
    screen.getAllByText('Uploading the recording…').length,
  ).toBeGreaterThan(0)
  expect(button('Cancel')).toBe(document.activeElement)
  const use = button('Uploading…')
  expect(use.disabled).toBe(true)
  expect(use.getAttribute('aria-busy')).toBe('true')
  expect(button('Record again').disabled).toBe(true)
  await waitFor(() =>
    expect(live().textContent).toBe('Uploading the recording…'),
  )
  // the take stays playable and the value is still the pending marker
  expect(player()).not.toBeNull()
  expect(onAnswer).toHaveBeenLastCalledWith({ pending: true })
  expect(onAnswer).toHaveBeenCalledTimes(1)
})

test('[web-item-voice-recording/R3-S3] "Cancel" aborts the request and returns to the review with no message, and a new press sends a new request', async () => {
  const { onAnswer } = renderView()
  const xhr = await toUploading()

  await press('Cancel')

  expect(xhr.aborted).toBe(true)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByRole('progressbar')).toBeNull()
  const use = button('Use this recording')
  expect(use.disabled).toBe(false)
  expect(use).toBe(document.activeElement)
  expect(player()).not.toBeNull()
  expect(onAnswer).toHaveBeenLastCalledWith({ pending: true })

  await press('Use this recording')
  expect(FakeXhr.instances).toHaveLength(2)
  expect(
    ((FakeXhr.instances[1].body as FormData).get('file') as File).size,
  ).toBe(1000)
})

test('[web-item-voice-recording/R3-S4] A finished upload attaches the recording: the note, no player, no "Use this recording", and the value is the media id', async () => {
  const { onAnswer } = renderView()
  const xhr = await toUploading()

  await act(async () => xhr.created())
  await waitFor(() => expect(live().textContent).toBe(NOTE))

  expect(onAnswer).toHaveBeenLastCalledWith({ mediaId: MEDIA_ID })
  const label = screen.getByText('Your recording', { selector: 'p' })
  expect(document.activeElement).toBe(label)
  expect(screen.getByText(NOTE, { selector: 'span' })).toBeTruthy()
  expect(player()).toBeNull()
  expect(maybeButton('Use this recording')).toBeNull()
  expect(button('Record again').disabled).toBe(false)
  expect(screen.queryByText(/^Length/)).toBeNull()
})

test.each([
  [
    '413 with a limit',
    (xhr: FakeXhr) =>
      xhr.problem(413, 'FILE_TOO_LARGE', { limitBytes: 10485760 }),
    'The recording is larger than 10\u00a0MB. Record again and keep it shorter.',
  ],
  [
    '413 with no limit',
    (xhr: FakeXhr) => xhr.problem(413, 'FILE_TOO_LARGE'),
    'The recording is too large. Record again and keep it shorter.',
  ],
  [
    '409',
    (xhr: FakeXhr) => xhr.problem(409, 'MEDIA_QUOTA_EXCEEDED'),
    'There is no space left for your answer files. Tell your teacher.',
  ],
  [
    '415',
    (xhr: FakeXhr) => xhr.problem(415, 'UNSUPPORTED_MEDIA_TYPE'),
    "This browser's recording format is not accepted. Record again, or open the lesson in another browser.",
  ],
  [
    'a network failure',
    (xhr: FakeXhr) => xhr.onerror?.(),
    'The connection was lost. The recording was not uploaded. Press “Use this recording” to try again.',
  ],
  [
    '404',
    (xhr: FakeXhr) => xhr.problem(404, 'NOT_FOUND'),
    'This lesson is closed or no longer available to you. Reload the page to see what changed.',
  ],
  [
    '500',
    (xhr: FakeXhr) => xhr.problem(500, 'INTERNAL_ERROR'),
    'The recording could not be uploaded. Press “Use this recording” to try again.',
  ],
])(
  '[web-item-voice-recording/R3-S5] %s shows its message under the buttons, keeps the review and focuses "Use this recording"',
  async (_name, respond, text) => {
    const { onAnswer } = renderView()
    const xhr = await toUploading()

    await act(async () => respond(xhr))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(text)
    expect(alert.querySelector('svg')).not.toBeNull()
    expect(player()).not.toBeNull()
    expect(screen.getByText('Length 0:00')).toBeTruthy()
    expect(button('Record again').disabled).toBe(false)
    const use = button('Use this recording')
    expect(use.disabled).toBe(false)
    expect(use).toBe(document.activeElement)
    expect(onAnswer).toHaveBeenLastCalledWith({ pending: true })
    expect(maybeButton('Try again')).toBeNull()
  },
)

test('[web-item-voice-recording/R3-S5] The messages are in Russian, with the limit in Russian too', async () => {
  await setUiLanguage('ru')
  renderView()
  await press('Записать')
  await settle()
  await press('Остановить')
  await settle()
  await press('Использовать эту запись')
  const xhr = FakeXhr.instances[0]

  await act(async () =>
    xhr.problem(413, 'FILE_TOO_LARGE', { limitBytes: 10485760 }),
  )

  expect((await screen.findByRole('alert')).textContent).toBe(
    ru.items.voiceRecording.errors.tooLarge.replace('{{limit}}', '10\u00a0МБ'),
  )
  expect(document.activeElement).toBe(button('Использовать эту запись'))
})

test('[web-item-voice-recording/R3-S5] After an error "Use this recording" tries again with the same take', async () => {
  const { onAnswer } = renderView()
  const xhr = await toUploading()
  await act(async () => xhr.onerror?.())
  await screen.findByRole('alert')

  await press('Use this recording')

  expect(screen.queryByRole('alert')).toBeNull()
  expect(FakeXhr.instances).toHaveLength(2)
  await act(async () => FakeXhr.instances[1].created())
  expect(onAnswer).toHaveBeenLastCalledWith({ mediaId: MEDIA_ID })
})

test('[web-item-voice-recording/R3-S7] "Record again" asks first; "Keep recording" and Escape keep the take and return focus', async () => {
  renderView()
  await toReview()
  const again = button('Record again')

  await press('Record again')

  const dialog = screen.getByRole('dialog', { name: 'Record again?' })
  expect(dialog.tagName).toBe('DIALOG')
  expect(dialog.textContent).toContain(
    'This recording is removed from the page. A recording you already sent stays until you send a new one.',
  )
  const keep = within(dialog).getByRole('button', { name: 'Keep recording' })
  const discard = within(dialog).getByRole('button', {
    name: 'Discard and record again',
  })
  expect(keep.className).toContain('secondary')
  expect(discard.className).toContain('danger')
  expect(document.activeElement).toBe(keep)

  fireEvent.click(keep)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(again)
  expect(player()).not.toBeNull()

  await press('Record again')
  fireEvent(
    screen.getByRole('dialog', { name: 'Record again?' }),
    new Event('cancel', { cancelable: true }),
  )
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(again)
  expect(player()).not.toBeNull()
  expect(revokeObjectURL).not.toHaveBeenCalled()
})

test('[web-item-voice-recording/R3-S7] The attached state asks too, and the discard goes to ready, focuses "Record", revokes the URL and reports null', async () => {
  const { onAnswer } = renderView({ mediaId: 'stored' })
  const xhr = await toUploading()
  await act(async () => xhr.created())
  const before = FakeRecorder.instances.length
  const trackStops = tracks.map((track) => track.stop.mock.calls.length)

  await press('Record again')
  await press('Discard and record again')

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(button('Record'))
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:fake/1000')
  expect(onAnswer).toHaveBeenLastCalledWith(null)
  // nothing started, and no track was stopped a second time by the discard
  expect(FakeRecorder.instances).toHaveLength(before)
  expect(getUserMedia).toHaveBeenCalledTimes(1)
  expect(tracks.map((track) => track.stop.mock.calls.length)).toEqual(
    trackStops,
  )
  expect(player()).toBeNull()
})

test('[web-item-voice-recording/R3-S7] The confirmation reads in Russian', async () => {
  await setUiLanguage('ru')
  renderView()
  await press('Записать')
  await settle()
  await press('Остановить')
  await settle()
  await press('Записать заново')
  const dialog = screen.getByRole('dialog', { name: 'Записать заново?' })
  expect(dialog.textContent).toContain(ru.items.voiceRecording.dialog.body)
  expect(
    within(dialog).getByRole('button', { name: 'Оставить запись' }),
  ).toBeTruthy()
  expect(
    within(dialog).getByRole('button', { name: 'Удалить и записать заново' }),
  ).toBeTruthy()
})

test('[web-item-voice-recording/R3-S7] In the ready state with only a stored recording "Record" starts with no confirmation', async () => {
  renderView({ mediaId: 'stored' })
  await press('Record')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(getUserMedia).toHaveBeenCalledTimes(1)
})

test('[web-item-voice-recording/R2-S10] A confirmed "Record again" revokes the blob URL, and a new take is revoked on the unmount', async () => {
  const { view } = renderView()
  await toReview()
  await press('Record again')
  await press('Discard and record again')
  expect(revokeObjectURL).toHaveBeenCalledTimes(1)
  await toReview()
  expect(createObjectURL).toHaveBeenCalledTimes(2)

  view.unmount()

  expect(revokeObjectURL).toHaveBeenCalledTimes(2)
})

test('[web-item-voice-recording/R2-S10] Unmounting during an upload aborts it and its late success calls no onAnswer', async () => {
  const { onAnswer, view } = renderView()
  const xhr = await toUploading()
  onAnswer.mockClear()

  view.unmount()
  expect(xhr.aborted).toBe(true)
  await act(async () => xhr.created())

  expect(onAnswer).not.toHaveBeenCalled()
})

test('[web-item-voice-recording/R2-S12] While disabled "Use this recording" and "Record again" are natively disabled and "Cancel" of the upload stays enabled', async () => {
  const { view, onAnswer } = renderView()
  await toUploading()
  view.rerender(
    <View
      content={CONTENT}
      lang="en"
      onAnswer={onAnswer}
      disabled
      answer={undefined as never}
    />,
  )
  expect(button('Record again').disabled).toBe(true)
  expect(button('Cancel').disabled).toBe(false)
})

// The student's page over the application registry and a stubbed backend.

const LESSON = 'student/courses/11/lessons/5'
const PUT = `${LESSON}/items/i2/answer`

function problem(status: number, code: string, errors?: unknown) {
  return new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

type Handler = () => Response | Promise<Response>

function backend(stored?: unknown, extra: Record<string, Handler> = {}) {
  const all: Record<string, Handler> = {
    me: () =>
      Response.json({
        id: '1',
        name: 'Sam Student',
        email: 's@example.com',
        role: 'STUDENT',
        timeZone: 'UTC',
        nativeLanguage: 'en',
      }),
    languages: () =>
      Response.json([
        { code: 'en', content: false },
        { code: 'ru', content: false },
      ]),
    'student/courses': () =>
      Response.json([
        {
          id: '11',
          title: 'English B1',
          instructionLanguage: 'ru',
          targetLanguage: 'en',
        },
      ]),
    [LESSON]: () =>
      Response.json({
        id: '5',
        title: 'Greetings',
        parts: [
          {
            id: 'p1',
            title: 'Warm-up',
            items: [
              {
                id: 'i2',
                type: 'voice-recording',
                title: null,
                content: CONTENT,
              },
            ],
          },
        ],
      }),
    [`${LESSON}/answers`]: () =>
      Response.json(
        stored === undefined
          ? []
          : [
              {
                itemId: 'i2',
                result: 'unchecked',
                answer: stored,
                marks: null,
                acceptedAnswers: null,
                itemChanged: false,
              },
            ],
      ),
    [PUT]: () => Response.json({ itemId: 'i2', result: 'unchecked' }),
    ...extra,
  }
  fetchMock.mockImplementation((url: string) => {
    const handler = all[url.replace('/api/', '').split('?')[0]]
    return Promise.resolve(
      handler ? handler() : problem(401, 'UNAUTHENTICATED'),
    )
  })
}

function open() {
  return render(
    <ItemTypesContext value={ITEM_TYPES}>
      <MemoryRouter initialEntries={['/student/courses/11/lessons/5']}>
        <App />
      </MemoryRouter>
    </ItemTypesContext>,
    { onCaughtError },
  )
}

const puts = () =>
  fetchMock.mock.calls.filter(
    ([url, init]) => String(url).endsWith('/answer') && init?.method === 'PUT',
  )
const send = () => button(/^(Send|Sending…)$/)
async function ready() {
  await screen.findByRole('button', { name: 'Record' })
  await act(async () => {})
}
const invalid = () => document.querySelector('[aria-invalid="true"]')

const SEND_REQUIRED = 'Record your answer, then press “Use this recording”.'
const SEND_NOT_ATTACHED =
  'Press “Use this recording” to attach your recording, then send.'

test('[web-item-voice-recording/R3-S6] Send with no take is stopped with REQUIRED: the message under the recorder, "Record" marked and focused, and no PUT', async () => {
  backend()
  open()
  await ready()

  fireEvent.click(send())

  await screen.findByText(SEND_REQUIRED)
  const record = button('Record')
  expect(invalid()).toBe(record)
  expect(record.getAttribute('aria-describedby')).toBe(
    screen.getByText(SEND_REQUIRED).closest('p')!.id,
  )
  await waitFor(() => expect(document.activeElement).toBe(record))
  expect(puts()).toHaveLength(0)
})

test('[web-item-voice-recording/R3-S6] The mark and its message leave at the next recorder action', async () => {
  backend()
  open()
  await ready()
  fireEvent.click(send())
  await screen.findByText(SEND_REQUIRED)

  await press('Record')

  expect(screen.queryByText(SEND_REQUIRED)).toBeNull()
  expect(invalid()).toBeNull()
})

test('[web-item-voice-recording/R3-S6] Send with a take in review is stopped with NOT_ATTACHED and "Use this recording" is marked and focused', async () => {
  backend()
  open()
  await ready()
  await toReview()

  fireEvent.click(send())

  await screen.findByText(SEND_NOT_ATTACHED)
  const use = button('Use this recording')
  expect(invalid()).toBe(use)
  await waitFor(() => expect(document.activeElement).toBe(use))
  expect(puts()).toHaveLength(0)
})

test('[web-item-voice-recording/R3-S6] Send while an upload runs is stopped with NOT_ATTACHED and the running upload\'s "Cancel" is marked', async () => {
  backend()
  open()
  await ready()
  await toUploading()

  fireEvent.click(send())

  await screen.findByText(SEND_NOT_ATTACHED)
  expect(invalid()).toBe(button('Cancel'))
  expect(puts()).toHaveLength(0)
})

test('[web-item-voice-recording/R3-S6] With a stored recording and no new take Send sends the stored media id', async () => {
  backend({ mediaId: MEDIA_ID })
  open()
  await ready()

  fireEvent.click(send())

  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(JSON.parse(puts()[0][1].body as string)).toEqual({
    mediaId: MEDIA_ID,
  })
  expect(invalid()).toBeNull()
})

test('[web-item-voice-recording/R3-S6] An upload that finishes after Send ends the mark, and no instruction is left in the View', async () => {
  backend()
  open()
  await ready()
  const xhr = await toUploading()
  fireEvent.click(send())
  await screen.findByText(SEND_NOT_ATTACHED)

  await act(async () => xhr.created())

  await waitFor(() => expect(screen.getByText(NOTE)).toBeTruthy())
  expect(screen.queryByText(SEND_NOT_ATTACHED)).toBeNull()
  expect(invalid()).toBeNull()
  expect(puts()).toHaveLength(0)
})

test('[web-item-voice-recording/R3-S6] An upload that fails after Send ends the mark and shows only the upload error', async () => {
  backend()
  open()
  await ready()
  const xhr = await toUploading()
  fireEvent.click(send())
  await screen.findByText(SEND_NOT_ATTACHED)

  await act(async () => xhr.problem(500, 'INTERNAL_ERROR'))

  await screen.findByRole('alert')
  expect(screen.queryByText(SEND_NOT_ATTACHED)).toBeNull()
  expect(invalid()).toBeNull()
})

test("[web-item-voice-recording/R3-S6] In the not-supported state Send marks the recorder's group and moves the focus to it", async () => {
  backend()
  vi.stubGlobal('MediaRecorder', undefined)
  open()
  const group = await screen.findByRole('group', { name: 'Record' })

  fireEvent.click(send())

  await screen.findByText(SEND_REQUIRED)
  expect(group.getAttribute('aria-invalid')).toBe('true')
  expect(group.getAttribute('tabindex')).toBe('-1')
  expect(group.getAttribute('aria-describedby')).toBe(
    screen.getByText(SEND_REQUIRED).closest('p')!.id,
  )
  expect(invalid()).toBe(group)
  await waitFor(() => expect(document.activeElement).toBe(group))
  expect(puts()).toHaveLength(0)
})

test('[web-item-voice-recording/R3-S12] Send while the microphone is asked for or recording is stopped with "Finish the recording first." on Cancel or Stop', async () => {
  backend({ mediaId: MEDIA_ID })
  let grant: (stream: MediaStream) => void = () => {}
  getUserMedia.mockReturnValueOnce(
    new Promise<MediaStream>((resolve) => (grant = resolve)),
  )
  open()
  await ready()
  await press('Record')

  fireEvent.click(send())

  await screen.findByText('Finish the recording first.')
  expect(invalid()).toBe(button('Cancel'))
  await waitFor(() => expect(document.activeElement).toBe(button('Cancel')))
  expect(puts()).toHaveLength(0)

  await act(async () => grant(grantedStream()))
  fireEvent.click(send())
  await waitFor(() => expect(invalid()).toBe(button('Stop')))
  expect(screen.getByText('Finish the recording first.')).toBeTruthy()
  expect(puts()).toHaveLength(0)
})

test.each([
  ['Cancel', async () => press('Cancel')],
  [
    'a denied microphone',
    async () => {
      await settle()
    },
  ],
])(
  '[web-item-voice-recording/R3-S12] After %s the View hands back the stored answer, so Send sends the stored media id',
  async (name, leave) => {
    backend({ mediaId: MEDIA_ID })
    if (name === 'Cancel') {
      getUserMedia.mockReturnValueOnce(new Promise(() => {}))
    } else {
      getUserMedia.mockRejectedValueOnce(
        new DOMException('no', 'NotAllowedError'),
      )
    }
    open()
    await ready()
    await press('Record')
    await leave()

    fireEvent.click(send())

    await waitFor(() => expect(puts()).toHaveLength(1))
    expect(JSON.parse(puts()[0][1].body as string)).toEqual({
      mediaId: MEDIA_ID,
    })
  },
)

test('[web-item-voice-recording/R3-S12] With no stored answer a recorder that gave up hands back nothing, so Send says REQUIRED on "Try again"', async () => {
  backend()
  getUserMedia.mockRejectedValueOnce(new DOMException('no', 'NotFoundError'))
  open()
  await ready()
  await press('Record')
  await settle()

  fireEvent.click(send())

  await screen.findByText(SEND_REQUIRED)
  expect(invalid()).toBe(button('Try again'))
  expect(puts()).toHaveLength(0)
})

test('[web-item-voice-recording/R3-S12] A confirmed "Record again" clears the remembered stored answer, so a later Cancel and Send never send it', async () => {
  backend({ mediaId: MEDIA_ID })
  open()
  await ready()
  await toReview()
  await press('Record again')
  await press('Discard and record again')
  getUserMedia.mockReturnValueOnce(new Promise(() => {}))
  await press('Record')
  await press('Cancel')

  fireEvent.click(send())

  await screen.findByText(SEND_REQUIRED)
  expect(puts()).toHaveLength(0)
})

async function sendsStored() {
  fireEvent.click(send())
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(JSON.parse(puts()[0][1].body as string)).toEqual({
    mediaId: MEDIA_ID,
  })
}

test('[web-item-voice-recording/R3-S12] A recorder that throws at its construction hands back the stored answer, so Send sends the stored media id', async () => {
  backend({ mediaId: MEDIA_ID })
  FakeRecorder.throwOnConstruct = true
  open()
  await ready()
  await press('Record')
  await settle()
  expect(button('Try again')).toBeTruthy()

  await sendsStored()
})

test('[web-item-voice-recording/R3-S12] A track that ends with no data hands back the stored answer, so Send sends the stored media id', async () => {
  backend({ mediaId: MEDIA_ID })
  FakeRecorder.bytesOnStop = 0
  open()
  await ready()
  await press('Record')
  await settle()
  act(() => {
    tracks[0].dispatchEvent(new Event('ended'))
  })
  expect(button('Try again')).toBeTruthy()

  await sendsStored()
})

test.each([
  ['a denied microphone', 'NotAllowedError'],
  ['no microphone', 'NotFoundError'],
])(
  '[web-item-voice-recording/R3-S12] After a confirmed "Record again" and %s a later Send never sends the stored answer',
  async (_name, error) => {
    backend({ mediaId: MEDIA_ID })
    open()
    await ready()
    await toReview()
    await press('Record again')
    await press('Discard and record again')
    getUserMedia.mockRejectedValueOnce(new DOMException('no', error))
    await press('Record')
    await settle()
    expect(button('Try again')).toBeTruthy()

    fireEvent.click(send())

    await screen.findByText(SEND_REQUIRED)
    expect(invalid()).toBe(button('Try again'))
    expect(puts()).toHaveLength(0)
  },
)

test('[web-item-voice-recording/R3-S9] A rejected media id shows the frame banner, keeps the recording, and "Record again" with a new take makes a media id that is accepted', async () => {
  backend(undefined, {
    [PUT]: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'mediaId', code: 'INVALID_FORMAT' },
      ]),
  })
  open()
  await ready()
  await toUploading()
  await act(async () => FakeXhr.instances[0].created('first'))
  await waitFor(() => expect(button('Record again')).toBeTruthy())

  fireEvent.click(send())

  const alert = await screen.findByText(en.studentLesson.sendFailed)
  expect(alert).toBeTruthy()
  expect(screen.getByText(NOTE, { selector: 'span' })).toBeTruthy()
  expect(JSON.parse(puts()[0][1].body as string)).toEqual({ mediaId: 'first' })

  // a second press fails the same way; "Record again", a new take and its upload recover
  fireEvent.click(send())
  await waitFor(() => expect(puts()).toHaveLength(2))
  backend(undefined)
  await press('Record again')
  await press('Discard and record again')
  await toReview()
  await press('Use this recording')
  await act(async () => FakeXhr.instances[1].created('second'))
  fireEvent.click(send())
  await waitFor(() => expect(puts()).toHaveLength(3))
  expect(JSON.parse(puts()[2][1].body as string)).toEqual({
    mediaId: 'second',
  })
})

test('[web-item-voice-recording/R3-S5] An upload that ends while the student is in another control leaves the focus there', async () => {
  const { view } = renderView()
  const xhr = await toUploading()
  const other = document.createElement('input')
  document.body.append(other)
  other.focus()

  await act(async () => xhr.problem(500, 'INTERNAL_ERROR'))
  await screen.findByRole('alert')

  expect(document.activeElement).toBe(other)
  other.remove()
  view.unmount()
})

// A reset of the answer: the View is told which files the server deleted.
function renderRemovable(answer?: unknown) {
  const onAnswer = vi.fn()
  const ui = (removed?: unknown[]) => (
    <View
      content={CONTENT}
      lang="en"
      answer={answer as never}
      onAnswer={onAnswer}
      {...{ removed }}
    />
  )
  const view = render(ui())
  const remove = (mediaId: string) =>
    act(async () => view.rerender(ui([{ mediaId }])))
  return { onAnswer, remove }
}

test('[web-live-lesson/R6-S14] a take attached and then deleted on the server leaves the recorder empty', async () => {
  const { onAnswer, remove } = renderRemovable()
  const xhr = await toUploading()
  await act(async () => xhr.created(MEDIA_ID))
  expect(onAnswer).toHaveBeenLastCalledWith({ mediaId: MEDIA_ID })
  button('Record again').focus()

  await remove(MEDIA_ID)

  expect(onAnswer).toHaveBeenLastCalledWith(null)
  expect(maybeButton('Record again')).toBeNull()
  expect(document.activeElement).toBe(button('Record'))
})

test('[web-live-lesson/R6-S14] a newer unsent take stays when the stored file is deleted, and nothing of the old one returns', async () => {
  const { onAnswer, remove } = renderRemovable({ mediaId: MEDIA_ID })
  await toReview()
  onAnswer.mockClear()

  await remove(MEDIA_ID)

  expect(button('Use this recording')).toBeTruthy()
  expect(onAnswer).not.toHaveBeenCalled()
  await press('Record again')
  await press('Discard and record again')
  expect(onAnswer).toHaveBeenLastCalledWith(null)
  expect(screen.queryByText(/replaces it/)).toBeNull()
})

test('[web-live-lesson/R6-S14] the note of a stored recording goes at a reset after "Record again"', async () => {
  const { remove } = renderRemovable({ mediaId: MEDIA_ID })
  await toReview()
  await press('Record again')
  await press('Discard and record again')
  expect(screen.queryByText(/replaces it/)).not.toBeNull()

  await remove(MEDIA_ID)

  expect(screen.queryByText(/replaces it/)).toBeNull()
  expect(button('Record')).toBeTruthy()
})
