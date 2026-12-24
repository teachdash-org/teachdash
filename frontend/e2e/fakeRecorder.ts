import type { Page } from '@playwright/test'

// The fake microphone of the Voice recording specs (web-item-voice-recording, design.md
// decision 10): an init script that replaces `MediaRecorder` and `navigator.mediaDevices
// .getUserMedia` in the page, so no test needs a real microphone, a prompt or a fake-device
// flag, and the three projects (desktop-chromium, phone-chrome, phone-safari) behave alike.
//
// The recorder hands over a real valid WebM or MP4 header followed by filler bytes, because the
// backend sniffs the first bytes of an upload (the part's own type is ignored). The format is
// WebM in Chromium and Firefox, MP4 in WebKit, as the real browsers record; `format` forces one.
//
// `window.__fakeMic` is the handle of a test: `mode` is read at every `getUserMedia` call, so a
// test switches it between two presses.

export type FakeMicMode =
  'ok' | 'denied' | 'nodevice' | 'pending' | 'unsupported'

export type FakeMicOptions = {
  mode?: FakeMicMode
  format?: 'webm' | 'mp4'
  // What `unsupported` leaves out: the recorder, `getUserMedia`, or both formats.
  missing?: 'recorder' | 'getUserMedia' | 'formats'
}

// The EBML header of a WebM (DocType "webm") and the `ftyp` box of an MP4 (brand "isom"), each
// followed by filler.
const FILLER = new Array<number>(64).fill(0)
export const WEBM_BYTES = [
  0x1a,
  0x45,
  0xdf,
  0xa3,
  0x87,
  0x42,
  0x82,
  0x84,
  0x77,
  0x65,
  0x62,
  0x6d,
  ...FILLER,
]
export const MP4_BYTES = [
  0x00,
  0x00,
  0x00,
  0x18,
  0x66,
  0x74,
  0x79,
  0x70,
  0x69,
  0x73,
  0x6f,
  0x6d,
  0x00,
  0x00,
  0x02,
  0x00,
  0x69,
  0x73,
  0x6f,
  0x6d,
  0x6d,
  0x70,
  0x34,
  0x32,
  ...FILLER,
]

// The handle on `window.__fakeMic`, as a test reads it.
export type FakeMic = {
  mode: FakeMicMode
  // The number of `getUserMedia` calls and the constraints of the last one.
  calls: number
  lastConstraints: unknown
  // The number of `stop()` calls on the tracks it handed out, and of tracks handed out.
  trackStops: number
  tracks: number
  // The `MediaRecorder` options of each recorder made, and the number of `start()` calls.
  recorderOptions: unknown[]
  starts: number
  // Settles every pending `getUserMedia` (mode `pending`) as granted.
  grant: () => void
  // Fires `ended` on the last track handed out.
  endTrack: () => void
}

type FakeWindow = {
  __fakeMic: FakeMic
  MediaRecorder: unknown
}

// Runs in the page: no reference to anything outside this function.
function fakeMicScript(
  given: FakeMicOptions & { webm: number[]; mp4: number[] },
) {
  const w = window as unknown as FakeWindow
  // Options a test left in `sessionStorage` for the next load win over the installed ones; the
  // order of several init scripts is not the same in every browser, so a test installs once.
  let stored: FakeMicOptions = {}
  try {
    stored = JSON.parse(sessionStorage.getItem('__fakeMicOptions') ?? '{}')
  } catch {
    // Not valid JSON: the installed options stand.
  }
  const options = { ...given, ...stored }
  const mode = options.mode ?? 'ok'
  const kind: 'webm' | 'mp4' =
    options.format ??
    (/Safari/.test(navigator.userAgent) &&
    !/Chrome|Chromium|CriOS|FxiOS/.test(navigator.userAgent)
      ? 'mp4'
      : 'webm')
  const bytes = new Uint8Array(kind === 'webm' ? options.webm : options.mp4)
  const type = kind === 'webm' ? 'audio/webm' : 'audio/mp4'
  const supportedType = kind === 'webm' ? 'audio/webm;codecs=opus' : 'audio/mp4'
  const missing =
    mode === 'unsupported' ? (options.missing ?? 'recorder') : null
  const pending: Array<(stream: unknown) => void> = []
  const lastTracks: EventTarget[] = []

  const fake: FakeMic = {
    mode: mode === 'unsupported' ? 'ok' : mode,
    calls: 0,
    lastConstraints: undefined,
    trackStops: 0,
    tracks: 0,
    recorderOptions: [],
    starts: 0,
    grant: () => {
      pending.splice(0).forEach((resolve) => resolve(makeStream()))
    },
    endTrack: () => {
      const track = lastTracks[lastTracks.length - 1]
      if (track) track.dispatchEvent(new Event('ended'))
    },
  }

  function makeStream() {
    const track = new EventTarget() as EventTarget & { stop: () => void }
    track.stop = () => {
      fake.trackStops++
    }
    fake.tracks++
    lastTracks.push(track)
    return { getTracks: () => [track], getAudioTracks: () => [track] }
  }

  class FakeRecorder extends EventTarget {
    static isTypeSupported(candidate: string) {
      return missing === 'formats' ? false : candidate === supportedType
    }
    state: 'inactive' | 'recording' = 'inactive'
    mimeType: string
    constructor(_stream: unknown, recorderOptions?: { mimeType?: string }) {
      super()
      fake.recorderOptions.push(recorderOptions)
      this.mimeType = recorderOptions?.mimeType ?? ''
    }
    start() {
      if (this.state !== 'inactive') {
        throw new DOMException('already recording', 'InvalidStateError')
      }
      this.state = 'recording'
      fake.starts++
      // Like a real recorder: the event arrives after the call returns.
      Promise.resolve().then(() => this.dispatchEvent(new Event('start')))
    }
    stop() {
      if (this.state === 'inactive') {
        throw new DOMException('not recording', 'InvalidStateError')
      }
      this.state = 'inactive'
      Promise.resolve().then(() => {
        const data = new Event('dataavailable')
        Object.defineProperty(data, 'data', {
          value: new Blob([bytes], { type }),
        })
        this.dispatchEvent(data)
        this.dispatchEvent(new Event('stop'))
      })
    }
  }

  const getUserMedia = (constraints: unknown) => {
    fake.calls++
    fake.lastConstraints = constraints
    if (fake.mode === 'denied') {
      return Promise.reject(
        new DOMException('Permission denied', 'NotAllowedError'),
      )
    }
    if (fake.mode === 'nodevice') {
      return Promise.reject(
        new DOMException('Requested device not found', 'NotFoundError'),
      )
    }
    if (fake.mode === 'pending') {
      return new Promise((resolve) => pending.push(resolve))
    }
    return Promise.resolve(makeStream())
  }

  w.__fakeMic = fake
  w.MediaRecorder = missing === 'recorder' ? undefined : FakeRecorder
  if (missing === 'getUserMedia') {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {},
      configurable: true,
    })
  } else {
    // An own property of `navigator` holding a plain object, never a patch of the browser's own
    // `MediaDevices`: WebKit may drop the wrapper of that object, and the patch with it, so the
    // real (denying) `getUserMedia` answered a click now and then.
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia },
      configurable: true,
    })
  }
}

// Installs the fake for every page load that follows; call it once per test.
export async function installFakeMic(page: Page, options: FakeMicOptions = {}) {
  await page.addInitScript(fakeMicScript, {
    ...options,
    webm: WEBM_BYTES,
    mp4: MP4_BYTES,
  })
}

// The counters of the handle in the page.
export type FakeMicCounters = Pick<
  FakeMic,
  | 'calls'
  | 'lastConstraints'
  | 'trackStops'
  | 'tracks'
  | 'recorderOptions'
  | 'starts'
>

export function fakeMic(page: Page): Promise<FakeMicCounters> {
  return page.evaluate(() => {
    const mic = (window as unknown as FakeWindow).__fakeMic
    return {
      calls: mic.calls,
      lastConstraints: mic.lastConstraints,
      trackStops: mic.trackStops,
      tracks: mic.tracks,
      recorderOptions: mic.recorderOptions,
      starts: mic.starts,
    }
  })
}

// Settles the pending `getUserMedia` calls as granted.
export function grantFakeMic(page: Page) {
  return page.evaluate(() =>
    (window as unknown as FakeWindow).__fakeMic.grant(),
  )
}

// Fires `ended` on the last track the fake handed out.
export function endFakeTrack(page: Page) {
  return page.evaluate(() =>
    (window as unknown as FakeWindow).__fakeMic.endTrack(),
  )
}

// Sets the mode of the next `getUserMedia` call.
export function setFakeMode(
  page: Page,
  mode: Exclude<FakeMicMode, 'unsupported'>,
) {
  return page.evaluate((next) => {
    ;(window as unknown as FakeWindow).__fakeMic.mode = next
  }, mode)
}

// The options of the next load of the page (a reload follows): the same init script reads them.
export function nextFakeMic(page: Page, options: FakeMicOptions) {
  return page.evaluate(
    (next) => sessionStorage.setItem('__fakeMicOptions', JSON.stringify(next)),
    options,
  )
}
