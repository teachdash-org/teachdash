import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../../App'
import { onCaughtError } from '../../caughtError'
import { setUiLanguage } from '../../i18n'
import en from '../../i18n/en.json'
import { setWide } from '../../test-viewport'
import { ITEM_TYPES, ItemTypesContext } from '../registry'

// The photo list inside the answer frame, on the student's page over the application registry
// and a stubbed backend (web-item-photo-answer R2-S1, R2-S7 and R2-S14): the frame's own
// "Send", its check and its banner.

const fetchMock = vi.fn()
const LESSON = 'student/courses/11/lessons/5'
const PUT = `${LESSON}/items/i2/answer`
const A = '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f70'
const B = '1c9d1054-7b67-4b4a-8e1f-3b4d5e6f7081'

beforeEach(async () => {
  await setUiLanguage('en')
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  document.cookie = 'XSRF-TOKEN=csrf-1'
  setWide(true)
})

afterEach(async () => {
  cleanup()
  vi.unstubAllGlobals()
  fetchMock.mockReset()
  document.cookie = 'XSRF-TOKEN=; max-age=0'
  await setUiLanguage('en')
})

function backend(content: unknown, stored?: unknown, itemChanged = false) {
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
            items: [{ id: 'i2', type: 'photo-answer', title: null, content }],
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
                itemChanged,
              },
            ],
      ),
    [PUT]: () => Response.json({ itemId: 'i2', result: 'unchecked' }),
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

const puts = () =>
  fetchMock.mock.calls.filter(
    ([url, init]) => String(url).endsWith('/answer') && init?.method === 'PUT',
  )
const send = () => screen.getByRole('button', { name: /^(Send|Sending…)$/ })
const ready = () => screen.findByRole('button', { name: 'Take a photo' })

test('[web-item-photo-answer/R2-S1] In the frame the View mounts with the prompt, two pickers, the counter and the frame\'s "Send" as the one primary button', async () => {
  backend({ prompt: 'Photograph your notebook.', maxPhotos: 3 })
  open()
  await ready()

  expect(screen.getByText('Photograph your notebook.')).toBeTruthy()
  expect(screen.getByText('Photos: 0 of 3').getAttribute('tabindex')).toBe('-1')
  expect(
    screen.getByRole('button', { name: 'Take a photo' }).className,
  ).toContain('secondary')
  expect(send().className).toContain('primary')
  const primaries = screen
    .getAllByRole('button')
    .filter((one) => one.className.includes('primary'))
  expect(primaries).toEqual([send()])
  // mounting reported nothing: the frame's value is `undefined`, so "Send" is stopped
  // before any request
  fireEvent.click(send())
  await new Promise((resolve) => setTimeout(resolve))
  expect(puts()).toHaveLength(0)
})

test('[web-item-photo-answer/R2-S7] A stored answer over the limit is stopped by the check before any request', async () => {
  backend({ prompt: 'Photograph it.', maxPhotos: 1 }, { mediaIds: [A, B] })
  open()
  await ready()
  expect(screen.getByRole('button', { name: 'Take a photo' })).toHaveProperty(
    'disabled',
    true,
  )

  fireEvent.click(send())
  await new Promise((resolve) => setTimeout(resolve))

  expect(puts()).toHaveLength(0)
})

test('[web-item-photo-answer/R2-S7] The untouched View sends a stored answer with a hidden id as stored', async () => {
  const stored = { mediaIds: ['not-a-uuid', A.toUpperCase()] }
  backend({ prompt: 'Photograph it.', maxPhotos: 3 }, stored)
  open()
  await ready()
  expect(screen.getByText('Photos: 0 of 3')).toBeTruthy()

  fireEvent.click(send())

  await vi.waitFor(() => expect(puts()).toHaveLength(1))
  expect(JSON.parse(puts()[0][1].body as string)).toEqual(stored)
})

test("[web-item-photo-answer/R2-S14] A View with no usable limit ends a send with the frame's generic banner", async () => {
  backend({ prompt: 'Photograph it.' })
  open()
  await ready()
  expect(screen.getByRole('button', { name: 'Take a photo' })).toHaveProperty(
    'disabled',
    true,
  )
  expect(screen.queryByText(/^Photos: /)).toBeNull()

  fireEvent.click(send())

  expect(await screen.findByText(en.studentLesson.sendFailed)).toBeTruthy()
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(puts()).toHaveLength(0)
})

const sentGroup = () =>
  screen.queryByRole('group', { name: en.items.photoAnswer.result.label })
const waiting = () => screen.queryByText(en.studentLesson.result.unchecked)

test('[web-item-photo-answer/R4-S5] A stored answer shows "Waiting for the teacher" and the sent photos, never a verdict', async () => {
  backend({ prompt: 'Photograph it.', maxPhotos: 3 }, { mediaIds: [A, B] })
  open()
  await ready()

  expect(waiting()).toBeTruthy()
  expect(screen.queryByText(en.studentLesson.result.correct)).toBeNull()
  expect(screen.queryByText(en.studentLesson.result.wrong)).toBeNull()
  const links = within(sentGroup()!).getAllByRole('link')
  expect(links.map((a) => a.getAttribute('href'))).toEqual([
    `/api/media/${A}`,
    `/api/media/${B}`,
  ])
  // the View shows the same two photos as its own uploaded tiles
  expect(screen.getByText('Photos: 2 of 3')).toBeTruthy()
})

test('[web-item-photo-answer/R4-S5] With itemChanged the frame draws its own note and no AnswerResult, the View keeps its tiles', async () => {
  backend(
    { prompt: 'Photograph it.', maxPhotos: 3 },
    { mediaIds: [A, B] },
    true,
  )
  open()
  await ready()

  expect(screen.getByText(en.studentLesson.itemChanged)).toBeTruthy()
  expect(waiting()).toBeTruthy()
  expect(sentGroup()).toBeNull()
  expect(screen.queryByText(en.studentLesson.result.correct)).toBeNull()
  expect(screen.getByText('Photos: 2 of 3')).toBeTruthy()
  expect(
    screen.getAllByRole('button', { name: /^Remove photo \d of 2$/ }),
  ).toHaveLength(2)
})

test('[web-item-photo-answer/R4-S5] A teacher lowering maxPhotos keeps no AnswerResult and shows the over-limit note, the disabled pickers and "Remove photo"', async () => {
  backend(
    { prompt: 'Photograph it.', maxPhotos: 1 },
    { mediaIds: [A, B] },
    true,
  )
  open()
  await ready()

  expect(screen.getByText(en.studentLesson.itemChanged)).toBeTruthy()
  expect(waiting()).toBeTruthy()
  expect(sentGroup()).toBeNull()
  expect(
    screen.getByText(/The teacher lowered the number of photos/),
  ).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Take a photo' })).toHaveProperty(
    'disabled',
    true,
  )
  expect(
    screen.getAllByRole('button', { name: /^Remove photo \d of 2$/ }),
  ).toHaveLength(2)
})
