import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { voiceRecordingEntry } from './entry'
import type { VoiceRecordingContent } from './project'

// The recorder states of the controlled View (web-item-voice-recording R2-S1 to R2-S6, R2-S8 to
// R2-S10, R2-S12, R2-S13). Nothing here uses a real microphone: `MediaRecorder`,
// `navigator.mediaDevices` and `URL.createObjectURL` are fakes. Of R2-S7, only the clear before
// a text and a newer text over a due write, both under a slow render, are checked here; its
// timer, its announcements by the clock and the shown times are Playwright tests with
// `page.clock` (itemVoiceRecording.spec).

const View = voiceRecordingEntry.View

class FakeTrack extends EventTarget {
  stop = vi.fn()
}

function fakeStream() {
  const track = new FakeTrack()
  const stream = { getTracks: () => [track] } as unknown as MediaStream
  return { track, stream }
}

class FakeRecorder extends EventTarget {
  static instances: FakeRecorder[] = []
  static supported = new Set(['audio/webm;codecs=opus', 'audio/mp4'])
  static isTypeSupported = vi.fn((type: string) =>
    FakeRecorder.supported.has(type),
  )
  static throwOn: 'constructor' | 'start' | null = null
  // The bytes the recorder hands over when it is stopped.
  static bytesOnStop = 1000
  state: 'inactive' | 'recording' = 'inactive'
  mimeType: string
  start = vi.fn((...args: unknown[]) => {
    void args
    if (FakeRecorder.throwOn === 'start') {
      throw new DOMException('no', 'InvalidStateError')
    }
    this.state = 'recording'
    this.dispatchEvent(new Event('start'))
  })
  stop = vi.fn(() => {
    if (this.state === 'inactive') {
      throw new DOMException('inactive', 'InvalidStateError')
    }
    this.state = 'inactive'
    if (FakeRecorder.bytesOnStop > 0) this.deliver(FakeRecorder.bytesOnStop)
    this.dispatchEvent(new Event('stop'))
  })
  constructor(
    public stream: MediaStream,
    public options: { mimeType: string },
  ) {
    super()
    if (FakeRecorder.throwOn === 'constructor') {
      throw new DOMException('no', 'NotSupportedError')
    }
    this.mimeType = options.mimeType
    FakeRecorder.instances.push(this)
  }
  deliver(size: number) {
    const event = new Event('dataavailable')
    Object.defineProperty(event, 'data', {
      value: new Blob([new Uint8Array(size)]),
    })
    this.dispatchEvent(event)
  }
}

const getUserMedia = vi.fn()
const createObjectURL = vi.fn((blob: Blob) => `blob:fake/${blob.size}`)
const revokeObjectURL = vi.fn()

function stubSupported() {
  vi.stubGlobal('MediaRecorder', FakeRecorder)
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia },
    configurable: true,
  })
}

beforeEach(async () => {
  await i18next.changeLanguage('en')
  FakeRecorder.instances = []
  FakeRecorder.throwOn = null
  FakeRecorder.bytesOnStop = 1000
  FakeRecorder.supported = new Set(['audio/webm;codecs=opus', 'audio/mp4'])
  FakeRecorder.isTypeSupported.mockClear()
  Object.assign(URL, { createObjectURL, revokeObjectURL })
  stubSupported()
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  getUserMedia.mockReset()
  createObjectURL.mockClear()
  revokeObjectURL.mockClear()
  Reflect.deleteProperty(navigator, 'mediaDevices')
  await i18next.changeLanguage('en')
})

const CONTENT: VoiceRecordingContent = {
  prompt: 'Describe your room.',
  text: 'My room is small.',
  timeLimitSeconds: 60,
}

type Props = {
  content?: VoiceRecordingContent
  answer?: unknown
  disabled?: boolean
}

function renderView(props: Props = {}, onAnswer = vi.fn()) {
  const ui = (p: Props) => (
    <View
      content={p.content ?? CONTENT}
      lang="en"
      answer={p.answer as never}
      onAnswer={onAnswer}
      disabled={p.disabled}
    />
  )
  const view = render(ui(props))
  return {
    onAnswer,
    view,
    update: (next: Props) => view.rerender(ui(next)),
  }
}

// The hidden polite region of the recorder.
const live = () =>
  document.querySelector('div[lang] > [role="status"]') as HTMLElement
const button = (name: string | RegExp) =>
  screen.getByRole('button', { name }) as HTMLButtonElement
const press = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(button(name))
  })
}
const settle = () => act(async () => {})
// The visible copies of a text (outside the hidden region).
const visible = (text: string) =>
  screen.queryAllByText(text).filter((element) => !live().contains(element))
const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms))

const GRANTED = () => {
  const made = fakeStream()
  getUserMedia.mockResolvedValue(made.stream)
  return made
}
const recorder = () => FakeRecorder.instances[0]

const UNSUPPORTED_EN =
  'This browser cannot record audio. Open the lesson in an up-to-date Chrome, Edge, Firefox or Safari.'

test.each([
  ['no MediaRecorder', () => vi.stubGlobal('MediaRecorder', undefined)],
  [
    'no getUserMedia',
    () =>
      Object.defineProperty(navigator, 'mediaDevices', {
        value: {},
        configurable: true,
      }),
  ],
  [
    'neither format supported',
    () => {
      FakeRecorder.supported = new Set()
    },
  ],
])(
  '[web-item-voice-recording/R2-S1] With %s the recorder says so, with no button and no request',
  (_name, arrange) => {
    arrange()
    renderView()
    expect(screen.getByText(UNSUPPORTED_EN)).toBeTruthy()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(getUserMedia).not.toHaveBeenCalled()
  },
)

test('[web-item-voice-recording/R2-S1] The unsupported text is in Russian in the Russian UI', async () => {
  await i18next.changeLanguage('ru')
  FakeRecorder.supported = new Set()
  renderView()
  expect(
    screen.getByText(
      'Этот браузер не умеет записывать звук. Откройте урок в актуальной версии Chrome, Edge, Firefox или Safari.',
    ),
  ).toBeTruthy()
})

test('[web-item-voice-recording/R2-S1] isTypeSupported is asked for webm first and for mp4 only when webm is not supported, and nothing else', () => {
  renderView()
  expect(FakeRecorder.isTypeSupported.mock.calls).toEqual([
    ['audio/webm;codecs=opus'],
  ])
  cleanup()
  FakeRecorder.isTypeSupported.mockClear()
  FakeRecorder.supported = new Set(['audio/mp4'])
  renderView()
  expect(FakeRecorder.isTypeSupported.mock.calls).toEqual([
    ['audio/webm;codecs=opus'],
    ['audio/mp4'],
  ])
})

test('[web-item-voice-recording/R2-S2] The ready state shows the limit and "Record", asks for nothing and moves no focus', () => {
  const { onAnswer } = renderView()
  expect(screen.getByText('Describe your room.')).toBeTruthy()
  expect(screen.getByText('Read aloud')).toBeTruthy()
  expect(screen.getByText('You can record up to 1 minute.')).toBeTruthy()
  expect(button('Record').disabled).toBe(false)
  expect(button('Record').querySelector('svg')).toBeNull()
  expect(screen.queryByText(/already sent/)).toBeNull()
  expect(getUserMedia).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(document.body)
  expect(onAnswer).not.toHaveBeenCalled()
})

test.each([
  [180, 'Можно записать до 3\u00a0минут.'],
  [125, 'Можно записать до 2\u00a0минут 5\u00a0секунд.'],
  [60, 'Можно записать до 1\u00a0минуты.'],
  [21, 'Можно записать до 21\u00a0секунды.'],
  [1, 'Можно записать до 1\u00a0секунды.'],
])(
  '[web-item-voice-recording/R2-S2] In Russian a limit of %s seconds reads in the genitive after «до»',
  async (limit, line) => {
    await i18next.changeLanguage('ru')
    renderView({ content: { ...CONTENT, timeLimitSeconds: limit } })
    // `getByText` folds a no-break space into a plain one, so the exact text is read off the node
    const found = screen.getByText(line.replaceAll('\u00a0', ' '))
    expect(found.textContent).toBe(line)
  },
)

test('[web-item-voice-recording/R2-S2] A student View with no usable limit shows no limit line and a Record that cannot be pressed', () => {
  const { prompt } = CONTENT
  renderView({ content: { prompt } })
  expect(screen.queryByText(/You can record up to/)).toBeNull()
  expect(button('Record').disabled).toBe(true)
  fireEvent.click(button('Record'))
  expect(getUserMedia).not.toHaveBeenCalled()
})

test.each([0, 2.5, '60', 181])(
  '[web-item-voice-recording/R2-S2] A student View with a stored limit of %j shows no limit line and a Record that cannot be pressed',
  (stored) => {
    const { prompt } = CONTENT
    renderView({
      content: {
        prompt,
        timeLimitSeconds: stored,
      } as unknown as VoiceRecordingContent,
    })
    expect(screen.queryByText(/You can record up to/)).toBeNull()
    expect(button('Record').disabled).toBe(true)
  },
)

test('[web-item-voice-recording/R2-S2] With a stored answer the Panel adds the note and "Record" starts at once, with no confirmation', async () => {
  getUserMedia.mockReturnValue(new Promise(() => {}))
  renderView({ answer: { mediaId: 'm1' } })
  expect(
    screen.getByText('You already sent a recording. A new one replaces it.'),
  ).toBeTruthy()
  await press('Record')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByText(/Waiting for the microphone/)).toBeTruthy()
})

test.each([
  [
    'en',
    'Record',
    'Waiting for the microphone. Allow it in the browser prompt.',
    'Cancel',
  ],
  [
    'ru',
    'Записать',
    'Ожидание микрофона. Разрешите его в запросе браузера.',
    'Отмена',
  ],
])(
  '[web-item-voice-recording/R2-S3] "Record" asks inside the press, "Cancel" is the way out (%s)',
  async (ui, record, asking, cancel) => {
    vi.useFakeTimers()
    await i18next.changeLanguage(ui)
    const made = fakeStream()
    let grant: (stream: MediaStream) => void = () => {}
    getUserMedia.mockReturnValue(
      new Promise<MediaStream>((resolve) => (grant = resolve)),
    )
    renderView()
    // the request is made inside the handler, before anything is awaited
    fireEvent.click(button(record))
    expect(getUserMedia).toHaveBeenCalledTimes(1)
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true })
    await settle()
    expect(visible(asking)).toHaveLength(1)
    expect(button(cancel)).toBe(document.activeElement)
    pass(1)
    expect(live().textContent).toBe(asking)
    await press(cancel)
    expect(button(record)).toBe(document.activeElement)
    // a stream that arrives after the cancel is stopped at once and nothing records
    await act(async () => grant(made.stream))
    expect(made.track.stop).toHaveBeenCalledTimes(1)
    expect(FakeRecorder.instances).toHaveLength(0)
  },
)

test('[web-item-voice-recording/R2-S7] A slow render does not lose the clear before a repeated text', async () => {
  vi.useFakeTimers()
  getUserMedia.mockReturnValue(new Promise(() => {}))
  renderView()
  const region = live()
  const log: string[] = []
  new MutationObserver(() => log.push(region.textContent ?? '')).observe(
    region,
    { childList: true, characterData: true, subtree: true },
  )
  const asking = 'Waiting for the microphone. Allow it in the browser prompt.'
  await press('Record')
  pass(10)
  await settle()
  expect(log).toEqual([asking])
  await press('Cancel')
  // one `act` around the press and the timers holds the renders until all timers due have run
  await act(async () => {
    fireEvent.click(button('Record'))
    vi.advanceTimersByTime(100)
  })
  for (let step = 0; step < 5; step++) {
    await act(async () => {
      vi.advanceTimersByTime(10)
    })
  }
  expect(log).toEqual([asking, '', asking])
})

test('[web-item-voice-recording/R2-S7] A write already due does not overwrite a newer text that is not rendered yet', async () => {
  vi.useFakeTimers()
  const made = fakeStream()
  let grant: (stream: MediaStream) => void = () => {}
  getUserMedia.mockReturnValue(
    new Promise<MediaStream>((resolve) => (grant = resolve)),
  )
  renderView()
  const region = live()
  const log: string[] = []
  new MutationObserver(() => log.push(region.textContent ?? '')).observe(
    region,
    { childList: true, characterData: true, subtree: true },
  )
  await press('Record')
  // the write of the asking text is scheduled and has not run
  expect(vi.getTimerCount()).toBe(1)
  expect(log).toEqual([])
  // one `act`: the start text is said before the due write runs, and neither is rendered between
  await act(async () => {
    grant(made.stream)
    await Promise.resolve()
    await Promise.resolve()
    expect(recorder().start).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(100)
  })
  for (let step = 0; step < 5; step++) {
    await act(async () => {
      vi.advanceTimersByTime(10)
    })
  }
  expect(log).toEqual(['Recording started. You can record up to 1 minute.'])
})

test.each(['NotAllowedError', 'SecurityError'])(
  '[web-item-voice-recording/R2-S4] %s shows how to allow the microphone with "Try again" focused, and "Try again" asks again',
  async (name) => {
    getUserMedia.mockRejectedValueOnce(new DOMException('no', name))
    renderView()
    await press('Record')
    await settle()
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toBe(
      "The microphone is blocked for this site. Open the site settings next to the address, set Microphone to Allow, then press “Try again”. On a phone, also check the browser's microphone permission in the system settings.",
    )
    expect(button('Try again')).toBe(document.activeElement)
    GRANTED()
    await press('Try again')
    await settle()
    expect(getUserMedia).toHaveBeenCalledTimes(2)
    expect(button('Stop')).toBe(document.activeElement)
  },
)

test('[web-item-voice-recording/R2-S4] The denied text is in Russian in the Russian UI', async () => {
  await i18next.changeLanguage('ru')
  getUserMedia.mockRejectedValueOnce(new DOMException('no', 'NotAllowedError'))
  renderView()
  await press('Записать')
  await settle()
  expect(screen.getByRole('alert').textContent).toBe(
    'Микрофон заблокирован для этого сайта. Откройте настройки сайта рядом с адресом, разрешите микрофон и нажмите «Повторить попытку». На телефоне также проверьте разрешение микрофона для браузера в системных настройках.',
  )
})

const NO_MIC =
  'No microphone was found, or another app is using it. Connect a microphone or close the other app, then press “Try again”.'

test.each([
  ['NotFoundError', new DOMException('no', 'NotFoundError')],
  ['NotReadableError', new DOMException('no', 'NotReadableError')],
  ['OverconstrainedError', new DOMException('no', 'OverconstrainedError')],
  ['AbortError', new DOMException('no', 'AbortError')],
  ['a TypeError', new TypeError('no')],
])(
  '[web-item-voice-recording/R2-S5] %s shows the no-microphone text with "Try again" focused and reads no permission',
  async (_name, error) => {
    const query = vi.fn()
    Object.defineProperty(navigator, 'permissions', {
      value: { query },
      configurable: true,
    })
    getUserMedia.mockRejectedValueOnce(error)
    renderView()
    await press('Record')
    await settle()
    expect(screen.getByRole('alert').textContent).toBe(NO_MIC)
    expect(button('Try again')).toBe(document.activeElement)
    expect(query).not.toHaveBeenCalled()
    Reflect.deleteProperty(navigator, 'permissions')
    GRANTED()
    await press('Try again')
    await settle()
    expect(getUserMedia).toHaveBeenCalledTimes(2)
  },
)

test('[web-item-voice-recording/R2-S5] A getUserMedia that throws at once shows the no-microphone text', async () => {
  getUserMedia.mockImplementationOnce(() => {
    throw new TypeError('no')
  })
  renderView()
  await press('Record')
  await settle()
  expect(screen.getByRole('alert').textContent).toBe(NO_MIC)
})

test.each(['constructor', 'start'] as const)(
  '[web-item-voice-recording/R2-S5] A recorder that throws in its %s after a granted stream stops the tracks and shows the no-microphone text',
  async (where) => {
    vi.useFakeTimers()
    FakeRecorder.throwOn = where
    const made = GRANTED()
    renderView()
    await press('Record')
    await settle()
    expect(made.track.stop).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('alert').textContent).toBe(NO_MIC)
    expect(button('Try again')).toBe(document.activeElement)
    expect(screen.queryByText('Recording')).toBeNull()
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(document.querySelector('audio')).toBeNull()
    pass(1)
    pass(1)
    expect(vi.getTimerCount()).toBe(0)
  },
)

test('[web-item-voice-recording/R2-S6] A granted microphone starts the recording at once with the first format and no timeslice', async () => {
  vi.useFakeTimers()
  const made = GRANTED()
  renderView()
  await press('Record')
  await settle()
  expect(FakeRecorder.instances).toHaveLength(1)
  expect(recorder().options).toEqual({ mimeType: 'audio/webm;codecs=opus' })
  expect(recorder().stream).toBe(made.stream)
  expect(recorder().start).toHaveBeenCalledTimes(1)
  expect(recorder().start.mock.calls[0]).toEqual([])
  expect(screen.getByText('Recording')).toBeTruthy()
  expect(button('Stop')).toBe(document.activeElement)
  expect(button('Stop').querySelector('svg')).toBeNull()
  pass(12000)
  expect(screen.getByText('0:12')).toBeTruthy()
  expect(screen.getByText('0:48 left')).toBeTruthy()
  const bar = screen.getByRole('progressbar', { name: 'Time used' })
  expect(bar.getAttribute('value')).toBe('20')
  // the started text only; the timer is not a live region
  expect(live().textContent).toBe(
    'Recording started. You can record up to 1 minute.',
  )
  expect(screen.getByText('0:12').closest('[aria-live]')).toBeNull()
})

test('[web-item-voice-recording/R2-S6] In Russian the started text reads the limit in the genitive', async () => {
  vi.useFakeTimers()
  await i18next.changeLanguage('ru')
  GRANTED()
  renderView()
  await press('Записать')
  await settle()
  pass(1)
  expect(live().textContent).toBe(
    'Запись началась. Можно записать до 1\u00a0минуты.',
  )
})

test('[web-item-voice-recording/R2-S6] The format falls back to mp4', async () => {
  FakeRecorder.supported = new Set(['audio/mp4'])
  GRANTED()
  renderView()
  await press('Record')
  await settle()
  expect(recorder().options).toEqual({ mimeType: 'audio/mp4' })
})

test('[web-item-voice-recording/R2-S8] The limit stops the recording once, keeps it and shows the review with its note', async () => {
  vi.useFakeTimers()
  const made = GRANTED()
  renderView()
  await press('Record')
  await settle()
  pass(60000)
  expect(recorder().stop).toHaveBeenCalledTimes(1)
  expect(made.track.stop).toHaveBeenCalled()
  const note = 'Time limit reached. Your recording is kept.'
  expect(visible(note)).toHaveLength(1)
  expect(screen.getByText('Length 1:00')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull()
  expect(document.activeElement).toBe(
    screen.getByText('Your recording', { selector: 'p' }),
  )
  expect(button('Use this recording')).toBeTruthy()
  pass(1)
  expect(live().textContent).toBe(note)
  // no timer runs after it
  pass(1)
  expect(vi.getTimerCount()).toBe(0)
})

test('[web-item-voice-recording/R2-S8] "Stop" at 59.6 seconds shows the floor 0:59, and the timer never stops an inactive recorder', async () => {
  vi.useFakeTimers()
  GRANTED()
  renderView()
  await press('Record')
  await settle()
  pass(59600)
  await press('Stop')
  expect(screen.getByText('Length 0:59')).toBeTruthy()
  expect(visible('Time limit reached. Your recording is kept.')).toHaveLength(0)
  pass(5000)
  expect(recorder().stop).toHaveBeenCalledTimes(1)
})

test('[web-item-voice-recording/R2-S8] A stop the timer asks for on an inactive recorder does not throw', async () => {
  vi.useFakeTimers()
  GRANTED()
  renderView()
  await press('Record')
  await settle()
  // the browser stopped the recorder by itself without an event yet
  recorder().state = 'inactive'
  recorder().deliver(500)
  expect(() => pass(60000)).not.toThrow()
  expect(recorder().stop).not.toHaveBeenCalled()
  expect(screen.getByText('Length 1:00')).toBeTruthy()
})

test('[web-item-voice-recording/R2-S9] A track that ends mid-recording keeps what was recorded', async () => {
  vi.useFakeTimers()
  FakeRecorder.bytesOnStop = 0
  const made = GRANTED()
  renderView()
  await press('Record')
  await settle()
  for (let second = 0; second < 20; second++) {
    pass(1000)
    recorder().deliver(100)
  }
  act(() => {
    made.track.dispatchEvent(new Event('ended'))
  })
  expect(screen.getByText('Length 0:20')).toBeTruthy()
  expect(
    visible('The microphone stopped working. The part you recorded is kept.'),
  ).toHaveLength(1)
  expect(made.track.stop).toHaveBeenCalled()
})

test('[web-item-voice-recording/R2-S9] A recorder error keeps the data, and with no data the no-microphone text shows', async () => {
  vi.useFakeTimers()
  GRANTED()
  renderView()
  await press('Record')
  await settle()
  pass(3000)
  act(() => {
    recorder().dispatchEvent(new Event('error'))
  })
  expect(screen.getByText('Length 0:03')).toBeTruthy()
  cleanup()

  FakeRecorder.instances = []
  FakeRecorder.bytesOnStop = 0
  const made = GRANTED()
  renderView()
  await press('Record')
  await settle()
  act(() => {
    made.track.dispatchEvent(new Event('ended'))
  })
  expect(screen.getByRole('alert').textContent).toBe(NO_MIC)
  expect(button('Try again')).toBe(document.activeElement)
  expect(document.querySelector('audio')).toBeNull()
  expect(made.track.stop).toHaveBeenCalled()
})

test('[web-item-voice-recording/R2-S9] An empty blob is no data', async () => {
  FakeRecorder.bytesOnStop = 0
  GRANTED()
  renderView()
  await press('Record')
  await settle()
  await press('Stop')
  expect(screen.getByRole('alert').textContent).toBe(NO_MIC)
})

test('[web-item-voice-recording/R2-S10] Every way out releases the microphone and revokes the blob URL', async () => {
  vi.useFakeTimers()
  // Stop: tracks stopped, the URL is revoked on the unmount
  let made = GRANTED()
  let shown = renderView()
  await press('Record')
  await settle()
  await press('Stop')
  expect(made.track.stop).toHaveBeenCalled()
  expect(createObjectURL).toHaveBeenCalledTimes(1)
  expect(revokeObjectURL).not.toHaveBeenCalled()
  shown.view.unmount()
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:fake/1000')
  pass(1)
  expect(vi.getTimerCount()).toBe(0)

  // the unmount while recording
  made = GRANTED()
  shown = renderView()
  await press('Record')
  await settle()
  expect(vi.getTimerCount()).toBeGreaterThan(0)
  shown.view.unmount()
  expect(made.track.stop).toHaveBeenCalled()
  pass(1)
  expect(vi.getTimerCount()).toBe(0)

  // "Cancel" in the asking state, and a stream that settles after the unmount
  let grant: (stream: MediaStream) => void = () => {}
  getUserMedia.mockReturnValue(
    new Promise<MediaStream>((resolve) => (grant = resolve)),
  )
  FakeRecorder.instances = []
  shown = renderView()
  await press('Record')
  shown.view.unmount()
  const late = fakeStream()
  await act(async () => grant(late.stream))
  expect(late.track.stop).toHaveBeenCalledTimes(1)
  expect(FakeRecorder.instances).toHaveLength(0)
  pass(1)
  expect(vi.getTimerCount()).toBe(0)
})

test('[web-item-voice-recording/R2-S10] The limit stop releases the microphone, and StrictMode adds no recorder', async () => {
  vi.useFakeTimers()
  const made = GRANTED()
  render(
    <StrictMode>
      <View content={CONTENT} lang="en" onAnswer={vi.fn()} />
    </StrictMode>,
  )
  await press('Record')
  await settle()
  expect(FakeRecorder.instances).toHaveLength(1)
  pass(60000)
  expect(made.track.stop).toHaveBeenCalled()
})

test('[web-item-voice-recording/R2-S12] No recorder button submits the form, and "disabled" holds the buttons that start a take', async () => {
  const submit = vi.fn((event: { preventDefault: () => void }) =>
    event.preventDefault(),
  )
  const ui = (disabled: boolean) => (
    <form onSubmit={submit}>
      <View
        content={CONTENT}
        lang="en"
        onAnswer={vi.fn()}
        disabled={disabled}
      />
    </form>
  )
  const view = render(ui(true))
  expect(button('Record').disabled).toBe(true)
  view.rerender(ui(false))
  expect(button('Record').type).toBe('button')
  getUserMedia.mockReturnValue(new Promise(() => {}))
  await press('Record')
  expect(button('Cancel').type).toBe('button')
  view.rerender(ui(true))
  expect(button('Cancel').disabled).toBe(false)
  await press('Cancel')
  expect(button('Record').disabled).toBe(true)

  view.rerender(ui(false))
  getUserMedia.mockReset()
  GRANTED()
  await press('Record')
  await settle()
  view.rerender(ui(true))
  expect(button('Stop').disabled).toBe(false)
  expect(button('Stop').type).toBe('button')
  await press('Stop')
  expect(button('Use this recording').disabled).toBe(true)
  expect(button('Record again').disabled).toBe(true)
  expect(button('Use this recording').type).toBe('button')
  expect(button('Record again').type).toBe('button')
  expect(submit).not.toHaveBeenCalled()
  expect(document.activeElement).not.toBe(document.body)
})

test('[web-item-voice-recording/R2-S12] "Try again" is natively disabled while disabled is true', async () => {
  getUserMedia.mockRejectedValueOnce(new DOMException('no', 'NotFoundError'))
  const { update } = renderView()
  await press('Record')
  await settle()
  update({ disabled: true })
  expect(button('Try again').disabled).toBe(true)
})

test('[web-item-voice-recording/R2-S13] Two Voice recording Views are independent', async () => {
  getUserMedia.mockImplementation(() => Promise.resolve(fakeStream().stream))
  render(
    <>
      <View content={CONTENT} lang="en" onAnswer={vi.fn()} />
      <View content={CONTENT} lang="en" onAnswer={vi.fn()} />
    </>,
  )
  const records = () => screen.getAllByRole('button', { name: 'Record' })
  await act(async () => fireEvent.click(records()[0]))
  await settle()
  await press('Stop')
  expect(screen.getAllByText('Your recording', { selector: 'p' })).toHaveLength(
    1,
  )
  await act(async () => fireEvent.click(records()[0]))
  await settle()
  // the first keeps its review while the second records
  expect(screen.getByText('Your recording', { selector: 'p' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy()
  expect(FakeRecorder.instances).toHaveLength(2)
})

// The value protocol that the states report (design.md decision 6); the check over it is
// group 4's.
test('The press of "Record" reports a pending value and a return to ready reports the answer the View was mounted with', async () => {
  getUserMedia.mockRejectedValueOnce(new DOMException('no', 'NotFoundError'))
  const { onAnswer } = renderView({ answer: { mediaId: 'm1' } })
  await press('Record')
  expect(onAnswer).toHaveBeenNthCalledWith(1, { pending: true })
  await settle()
  expect(onAnswer).toHaveBeenNthCalledWith(2, { mediaId: 'm1' })
  getUserMedia.mockReturnValue(new Promise(() => {}))
  await press('Try again')
  expect(onAnswer).toHaveBeenNthCalledWith(3, { pending: true })
  await press('Cancel')
  expect(onAnswer).toHaveBeenNthCalledWith(4, { mediaId: 'm1' })
})
