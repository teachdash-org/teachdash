import { act, fireEvent } from '@testing-library/react'
import { onTestFinished, vi } from 'vitest'
import { FakeXhr } from './items/photo-answer/testKit'

// A photo and a recording for a page test. The test file also mocks `media/prepareImage`,
// as jsdom cannot read an image.

class FakeTrack extends EventTarget {
  stop = vi.fn()
}

class FakeRecorder extends EventTarget {
  static isTypeSupported = (type: string) => type === 'audio/webm;codecs=opus'
  state: 'inactive' | 'recording' = 'inactive'
  mimeType: string
  constructor(_stream: MediaStream, options: { mimeType: string }) {
    super()
    this.mimeType = options.mimeType
  }
  start() {
    this.state = 'recording'
    this.dispatchEvent(new Event('start'))
  }
  stop() {
    this.state = 'inactive'
    const event = new Event('dataavailable')
    Object.defineProperty(event, 'data', {
      value: new Blob([new Uint8Array(1000)]),
    })
    this.dispatchEvent(event)
    this.dispatchEvent(new Event('stop'))
  }
}

export const MEDIA = '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f70'

// Stubs the recorder, the camera's permission and the upload. Call it before the page opens.
export function fakeMedia() {
  FakeXhr.instances = []
  vi.stubGlobal('MediaRecorder', FakeRecorder)
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
  Object.assign(URL, {
    createObjectURL: () => 'blob:fake',
    revokeObjectURL: () => undefined,
  })
  Object.defineProperty(navigator, 'mediaDevices', {
    value: {
      getUserMedia: () =>
        Promise.resolve({ getTracks: () => [new FakeTrack()] }),
    },
    configurable: true,
  })
  onTestFinished(() => {
    Reflect.deleteProperty(navigator, 'mediaDevices')
  })
}

const uploaded = (kind: 'audio' | 'image') =>
  act(async () => {
    FakeXhr.instances.at(-1)!.answer(
      201,
      JSON.stringify({
        id: MEDIA,
        kind,
        contentType: kind === 'audio' ? 'audio/webm' : 'image/jpeg',
        sizeBytes: 5,
      }),
    )
  })

// Picks one photo in the photo item `block` and ends its upload.
export async function attachPhoto(block: HTMLElement) {
  const input =
    block.querySelectorAll<HTMLInputElement>('input[type="file"]')[1]
  await act(async () => {
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] },
    })
  })
  await act(async () => {})
  await uploaded('image')
}

// Records one take in the voice item `block`, chooses it and ends its upload.
export async function attachRecording(block: HTMLElement) {
  for (const name of ['Record', 'Stop', 'Use this recording']) {
    await act(async () => {
      fireEvent.click(
        [...block.querySelectorAll('button')].find(
          (button) => button.textContent === name,
        )!,
      )
    })
    await act(async () => {})
  }
  await uploaded('audio')
}
