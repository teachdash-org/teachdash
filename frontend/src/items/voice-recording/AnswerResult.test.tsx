import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../../App'
import { onCaughtError } from '../../caughtError'
import { setUiLanguage } from '../../i18n'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { setWide } from '../../test-viewport'
import { AnswerResultItem } from '../../ui/AnswerResultItem'
import {
  ITEM_TYPES,
  ItemTypesContext,
  type AnyItemTypeEntry,
} from '../registry'
import { VoiceRecordingAnswerResult } from './AnswerResult'
import { voiceRecordingEntry } from './entry'

// The stored recording (web-item-voice-recording R4-S1, R4-S3, R4-S4): the component alone, in
// `AnswerResultItem` and over the student's page frame. No player is ever played and no media
// request is made by these tests.

const MEDIA_ID = '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f70'
const Result = voiceRecordingEntry.AnswerResult!

beforeEach(async () => {
  await setUiLanguage('en')
})

afterEach(async () => {
  cleanup()
  await setUiLanguage('en')
})

function show(answer: unknown, lang = 'en') {
  return render(
    <Result
      content={{ prompt: 'Describe your room.', timeLimitSeconds: 60 }}
      answer={answer as never}
      marks={null}
      acceptedAnswers={null}
      lang={lang}
    />,
  )
}

test('[web-item-voice-recording/R4-S1] A stored recording is a group named by its visible label over a native player', async () => {
  for (const ui of ['en', 'ru']) {
    await setUiLanguage(ui)
    const label = ui === 'en' ? en : ru
    const name = label.items.voiceRecording.result.sent
    const { container } = show({ mediaId: MEDIA_ID })
    const group = screen.getByRole('group', { name })
    const visible = screen.getByText(name)
    expect(group.getAttribute('aria-labelledby')).toBe(visible.id)
    expect(visible.getAttribute('lang')).toBe(ui)
    const audio = container.querySelector('audio')!
    expect(container.querySelectorAll('audio')).toHaveLength(1)
    expect(audio.hasAttribute('controls')).toBe(true)
    expect(audio.getAttribute('preload')).toBe('metadata')
    expect(audio.getAttribute('src')).toBe(`/api/media/${MEDIA_ID}`)
    expect(audio.getAttribute('aria-label')).toBe(name)
    expect(audio.hasAttribute('autoplay')).toBe(false)
    expect(audio.hasAttribute('loop')).toBe(false)
    // no result line, no mark, no comment, no file name, no message or retry of its own
    expect(group.textContent).toBe(name)
    expect(
      container.querySelector('button, [role="alert"], [role="status"]'),
    ).toBeNull()
    expect(container.textContent).not.toContain(MEDIA_ID)
    cleanup()
  }
})

test('[web-item-voice-recording/R4-S1] A missing, wrong or non-canonical answer renders nothing and never throws', () => {
  const answers: unknown[] = [
    null,
    undefined,
    'text',
    {},
    { mediaId: 5 },
    { mediaId: '../x' },
    { mediaId: MEDIA_ID.toUpperCase() },
    [],
    [{ mediaId: MEDIA_ID }],
    5,
  ]
  for (const answer of answers) {
    for (const lang of ['en', 'ru', '']) {
      const { container, unmount } = show(answer, lang)
      expect(container.innerHTML).toBe('')
      unmount()
    }
  }
})

test('[web-item-voice-recording/R4-S1] It is exported, reads its props only and mounts with no router or frame', () => {
  const { container } = render(
    <VoiceRecordingAnswerResult
      content={null}
      answer={{ mediaId: MEDIA_ID }}
      marks={null}
      acceptedAnswers={null}
      lang=""
    />,
  )
  expect(container.querySelector('audio')).not.toBeNull()
  expect(container.querySelector('[lang=""]')).toBeNull()
})

const entryOf = (answer: unknown, registry: readonly AnyItemTypeEntry[]) => (
  <ItemTypesContext value={registry}>
    <AnswerResultItem
      type="voice-recording"
      title={null}
      payload={{ prompt: 'Describe your room.', timeLimitSeconds: 60 }}
      result="unchecked"
      answer={answer}
      marks={null}
      acceptedAnswers={null}
      lang="en"
    />
  </ItemTypesContext>
)

test('[web-item-voice-recording/R4-S3] The results item shows the heading, the result line and the player', () => {
  const { container } = render(entryOf({ mediaId: MEDIA_ID }, ITEM_TYPES), {
    onCaughtError,
  })
  expect(
    screen.getByRole('heading', { level: 2, name: 'Voice recording' }),
  ).toBeTruthy()
  expect(screen.getByText(en.studentLesson.result.unchecked)).toBeTruthy()
  expect(
    screen.getByRole('group', { name: en.items.voiceRecording.result.sent }),
  ).toBeTruthy()
  expect(container.querySelector('audio')!.getAttribute('src')).toBe(
    `/api/media/${MEDIA_ID}`,
  )
})

test('[web-item-voice-recording/R4-S3] An answer that is not a media id leaves the heading and the result line only', () => {
  const { container } = render(entryOf('text', ITEM_TYPES), { onCaughtError })
  expect(
    screen.getByRole('heading', { level: 2, name: 'Voice recording' }),
  ).toBeTruthy()
  expect(screen.getByText(en.studentLesson.result.unchecked)).toBeTruthy()
  expect(screen.queryByRole('group')).toBeNull()
  expect(container.querySelector('audio')).toBeNull()
})

test('[web-item-voice-recording/R4-S3] A failing AnswerResult leaves the heading and the result line only', () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
  const failing: AnyItemTypeEntry = {
    ...voiceRecordingEntry,
    AnswerResult: () => {
      throw new Error('boom')
    },
  } as AnyItemTypeEntry
  const { container } = render(entryOf({ mediaId: MEDIA_ID }, [failing]), {
    onCaughtError,
  })
  expect(
    screen.getByRole('heading', { level: 2, name: 'Voice recording' }),
  ).toBeTruthy()
  expect(screen.getByText(en.studentLesson.result.unchecked)).toBeTruthy()
  expect(container.querySelector('audio')).toBeNull()
  logged.mockRestore()
})

// The student's page over the application registry and a stubbed backend.

const fetchMock = vi.fn()
const LESSON = 'student/courses/11/lessons/5'

function backend(itemChanged: boolean) {
  const all: Record<string, () => Response> = {
    me: () =>
      Response.json({
        id: '1',
        name: 'Sam Student',
        email: 's@example.com',
        role: 'STUDENT',
        timeZone: 'UTC',
        nativeLanguage: 'en',
      }),
    languages: () => Response.json([{ code: 'en', content: false }]),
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
                content: {
                  prompt: 'Describe your room.',
                  timeLimitSeconds: 60,
                },
              },
            ],
          },
        ],
      }),
    [`${LESSON}/answers`]: () =>
      Response.json([
        {
          itemId: 'i2',
          result: 'unchecked',
          answer: { mediaId: MEDIA_ID },
          marks: null,
          acceptedAnswers: null,
          submittedAt: '2026-12-02T10:00:00Z',
          itemChanged,
        },
      ]),
  }
  fetchMock.mockImplementation((url: string) => {
    const handler = all[url.replace('/api/', '').split('?')[0]]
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

async function ready() {
  await screen.findByRole('button', { name: 'Record' })
  await act(async () => {})
}

// The visible result line (the frame's live region repeats the word, hidden).
const waitingLines = () =>
  screen
    .getAllByText(en.studentLesson.result.unchecked)
    .filter((node) => !node.closest('[role="status"]'))

class StubRecorder extends EventTarget {
  static isTypeSupported = () => true
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('MediaRecorder', StubRecorder)
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia: vi.fn() },
    configurable: true,
  })
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
})

afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'mediaDevices')
})

test('[web-item-voice-recording/R4-S4] The frame shows "Waiting for the teacher" and the player, and never a right or not-quite line', async () => {
  backend(false)
  open()
  await ready()

  expect(waitingLines()).toHaveLength(1)
  const group = screen.getByRole('group', {
    name: en.items.voiceRecording.result.sent,
  })
  expect(group.querySelector('audio')!.getAttribute('src')).toBe(
    `/api/media/${MEDIA_ID}`,
  )
  expect(screen.queryByText(en.studentLesson.result.correct)).toBeNull()
  expect(screen.queryByText(en.studentLesson.result.wrong)).toBeNull()
  // the View keeps its own player out of the ready state: the page has one player only
  expect(document.querySelectorAll('audio')).toHaveLength(1)
  expect(screen.getByText(en.items.voiceRecording.view.replaces)).toBeTruthy()
})

test('[web-item-voice-recording/R4-S4] With itemChanged the frame shows its own status and no player, and the View keeps the stored note', async () => {
  backend(true)
  open()
  await ready()

  const note = screen.getByText(en.studentLesson.itemChanged)
  expect(note.closest('[role="status"]')).not.toBeNull()
  expect(waitingLines()).toHaveLength(1)
  expect(
    screen.queryByRole('group', { name: en.items.voiceRecording.result.sent }),
  ).toBeNull()
  expect(document.querySelectorAll('audio')).toHaveLength(0)
  expect(screen.getByText(en.items.voiceRecording.view.replaces)).toBeTruthy()
})
