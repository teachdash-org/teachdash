import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../../i18n'
import { App } from '../../App'
import { onCaughtError } from '../../caughtError'
import { setUiLanguage } from '../../i18n'
import { setWide } from '../../test-viewport'
import { ITEM_TYPES, ItemTypesContext } from '../registry'

// The preview of a voice recording item (web-item-voice-recording R1-S7): the View without
// `onAnswer` in "How students see it" and on the lesson preview page, over the application's
// registry. The colour and size values are Playwright assertions (`itemVoiceRecording.spec.ts`).

const fetchMock = vi.fn()
const getUserMedia = vi.fn()
const recorder = vi.fn()

beforeEach(async () => {
  await i18next.changeLanguage('en')
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('MediaRecorder', recorder)
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia },
    configurable: true,
  })
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  getUserMedia.mockReset()
  recorder.mockReset()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'mediaDevices')
  await setUiLanguage('en')
})

const P = 'teacher/courses/c1/lessons/l1/parts'
const item = (payload: unknown) => ({
  id: 'v1',
  type: 'voice-recording',
  title: 'Your room',
  payload,
  position: 1,
  version: 1,
  createdAt: '',
  updatedAt: '',
})

function backend(payload: unknown) {
  const all: Record<string, () => Response> = {
    me: () =>
      Response.json({
        id: '1',
        name: 'Tess Teacher',
        email: 't@example.com',
        role: 'TEACHER',
        timeZone: 'UTC',
        nativeLanguage: 'en',
      }),
    languages: () => Response.json([{ code: 'en', content: false }]),
    'teacher/courses/c1': () =>
      Response.json({
        id: 'c1',
        title: 'English B1',
        instructionLanguage: 'en',
        targetLanguage: 'en',
      }),
    'teacher/courses/c1/lessons': () =>
      Response.json([{ id: 'l1', title: 'Present Simple', position: 1 }]),
    [P]: () =>
      Response.json([
        {
          id: 'p1',
          title: 'Warm-up',
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
      ]),
    [`${P}/p1/items`]: () => Response.json([item(payload)]),
  }
  fetchMock.mockImplementation((url: string) => {
    const handler = all[String(url).replace('/api/', '').split('?')[0]]
    return Promise.resolve(
      handler
        ? handler()
        : new Response(
            JSON.stringify({ status: 401, code: 'UNAUTHENTICATED' }),
            {
              status: 401,
              headers: { 'Content-Type': 'application/problem+json' },
            },
          ),
    )
  })
}

function open(path: string) {
  render(
    <ItemTypesContext value={ITEM_TYPES}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </ItemTypesContext>,
    { onCaughtError },
  )
}

const pane = () => screen.getByRole('region', { name: /^(Item|Элемент)$/ })
const previewBox = () =>
  pane().querySelector('[data-surface="sunken"]') as HTMLElement
const notRecording = () => {
  expect(getUserMedia).not.toHaveBeenCalled()
  expect(recorder).not.toHaveBeenCalled()
}

const FULL = {
  prompt: 'Describe your room.',
  text: 'My room is small.',
  timeLimitSeconds: 60,
}

test('[web-item-voice-recording/R1-S7] "How students see it" shows the task, the text, the limit, a disabled Record and a note, and never asks for the microphone', async () => {
  backend(FULL)
  open('/teacher/courses/c1/lessons/l1?item=v1')
  await within(await screen.findByRole('region', { name: 'Item' })).findByRole(
    'textbox',
    { name: 'Task' },
  )
  const box = previewBox()
  await waitFor(() =>
    expect(within(box).getByText('Describe your room.')).toBeTruthy(),
  )
  expect(within(box).getByText('Read aloud').tagName).toBe('P')
  expect(within(box).getByText('My room is small.')).toBeTruthy()
  expect(within(box).getByText('You can record up to 1 minute.')).toBeTruthy()
  const record = within(box).getByRole('button', {
    name: 'Record',
  }) as HTMLButtonElement
  expect(record.disabled).toBe(true)
  expect(
    within(box).getByText('Students record their answer here.'),
  ).toBeTruthy()
  // a press on the disabled button does nothing
  fireEvent.click(record)
  notRecording()

  // the preview follows the typed task, text and limit after the preview delay
  fireEvent.change(
    screen.getByRole('textbox', { name: 'Time limit in seconds' }),
    {
      target: { value: '90' },
    },
  )
  await waitFor(() =>
    expect(
      within(box).getByText('You can record up to 1 minute 30 seconds.'),
    ).toBeTruthy(),
  )
  fireEvent.change(
    screen.getByRole('textbox', { name: 'Text to read aloud (optional)' }),
    { target: { value: '' } },
  )
  await waitFor(() => expect(within(box).queryByText('Read aloud')).toBeNull())
  notRecording()

  // a blank task shows the muted line alone
  fireEvent.change(screen.getByRole('textbox', { name: 'Task' }), {
    target: { value: '  ' },
  })
  await waitFor(() =>
    expect(
      within(previewBox()).getByText(
        'The text appears here as students will see it.',
      ),
    ).toBeTruthy(),
  )
  expect(within(previewBox()).queryByRole('button')).toBeNull()
  notRecording()
})

test('[web-item-voice-recording/R1-S7] The limit line is in words in Russian and a limit that is not usable leaves the line out', async () => {
  await setUiLanguage('ru')
  backend({ prompt: 'Опишите комнату.', timeLimitSeconds: 125 })
  open('/teacher/courses/c1/lessons/l1?item=v1')
  const box = await waitFor(() => {
    const found = document.querySelector('[data-surface="sunken"]')
    expect(found).not.toBeNull()
    return found as HTMLElement
  })
  const nbsp = '\u00a0'
  await waitFor(() =>
    expect(
      Array.from(box.querySelectorAll('p')).map((line) => line.textContent),
    ).toContain(`Можно записать до 2${nbsp}минуты 5${nbsp}секунд.`),
  )
  expect(within(box).queryByText('Прочитайте вслух')).toBeNull()
  expect(
    (within(box).getByRole('button', { name: 'Записать' }) as HTMLButtonElement)
      .disabled,
  ).toBe(true)
  cleanup()

  backend({ prompt: 'Опишите комнату.', timeLimitSeconds: 0 })
  open('/teacher/courses/c1/lessons/l1?item=v1')
  const again = await waitFor(() => {
    const found = document.querySelector('[data-surface="sunken"]')
    expect(found).not.toBeNull()
    return found as HTMLElement
  })
  await waitFor(() =>
    expect(within(again).getByText('Опишите комнату.')).toBeTruthy(),
  )
  expect(within(again).queryByText(/Можно записать/)).toBeNull()
})

test.each([{ wide: true }, { wide: false }])(
  '[web-item-voice-recording/R1-S7] The lesson preview page shows the same View with a disabled Record, wide $wide',
  async ({ wide }) => {
    backend(FULL)
    setWide(wide)
    open('/teacher/courses/c1/lessons/l1/preview')
    const record = (await screen.findByRole('button', {
      name: 'Record',
    })) as HTMLButtonElement
    expect(record.disabled).toBe(true)
    expect(screen.getByText('Describe your room.')).toBeTruthy()
    expect(screen.getByText('Read aloud')).toBeTruthy()
    expect(screen.getByText('My room is small.')).toBeTruthy()
    expect(screen.getByText('You can record up to 1 minute.')).toBeTruthy()
    expect(screen.getByText('Students record their answer here.')).toBeTruthy()
    fireEvent.click(record)
    notRecording()
  },
)
