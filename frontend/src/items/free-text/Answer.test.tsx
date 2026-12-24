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
import { AnswerResultItem } from '../../ui/AnswerResultItem'
import { setWide } from '../../test-viewport'
import { ITEM_TYPES, ItemTypesContext } from '../registry'

// The student's lesson page sending a free-text answer: the frame's banners for a failed send
// (web-item-free-text R5-S9) and the stored answer with its result (R6-S1, R6-S4 to R6-S6), over
// the application registry and a stubbed backend; and the results item over the entry (R6-S3,
// R6-S6).

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  await setUiLanguage('en')
})

const LESSON = 'student/courses/11/lessons/5'
const PUT = `${LESSON}/items/i2/answer`

const content = { prompt: 'Describe your room.', minLength: 5, maxLength: 500 }

function problem(status: number, code: string, errors?: unknown) {
  return new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

type Handler = () => Response | Promise<Response>

function backend(extra: Record<string, Handler> = {}) {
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
            items: [{ id: 'i2', type: 'free-text', title: null, content }],
          },
        ],
      }),
    [`${LESSON}/answers`]: () => Response.json([]),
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

const area = () =>
  screen.getByRole('textbox', { name: 'Your answer' }) as HTMLTextAreaElement
const send = () =>
  screen.getByRole('button', { name: /^(Send|Sending…|Отправить|Отправка…)$/ })
async function ready() {
  await screen.findByRole('textbox', { name: 'Your answer' })
  await act(async () => {})
}
async function typeAndFocusSend(text: string) {
  await ready()
  fireEvent.change(area(), { target: { value: text } })
  send().focus()
}
const stored = (extra: Record<string, unknown> = {}) => ({
  itemId: 'i2',
  result: 'unchecked',
  answer: 'First line\n\nSecond line',
  marks: null,
  acceptedAnswers: null,
  itemChanged: false,
  ...extra,
})
// The visible result line (the frame's live region repeats the word, hidden).
const waitingLines = () =>
  screen
    .getAllByText(en.studentLesson.result.unchecked)
    .filter((node) => !node.closest('[role="status"]'))
const sentGroup = () =>
  screen.queryByRole('group', { name: en.items.freeText.result.sent })

test('[web-item-free-text/R5-S9] A 400 at the answer, whatever its code, is the changed-item banner and marks no field', async () => {
  for (const code of [
    'REQUIRED',
    'TOO_SHORT',
    'TOO_LONG',
    'INVALID_FORMAT',
    'INVALID_TYPE',
  ]) {
    backend({
      [PUT]: () =>
        problem(400, 'VALIDATION_FAILED', [{ field: 'answer', code }]),
    })
    const view = open()
    await typeAndFocusSend('A longer text')

    fireEvent.click(send())

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(en.studentLesson.answerInvalid)
    expect(
      within(alert.closest('form')!).getByRole('button', {
        name: en.studentLesson.reload,
      }),
    ).toBeTruthy()
    // no field is marked, no field message, the typed text is kept, no result block is drawn
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(
      screen.queryByText(en.items.freeText.answerErrors.REQUIRED),
    ).toBeNull()
    expect(area().value).toBe('A longer text')
    expect(sentGroup()).toBeNull()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-item-free-text/R5-S9] A 404, a locked answer, a too large body and any other failure are the frame banners and change nothing of the entry', async () => {
  const runs: [Handler, string][] = [
    [() => problem(404, 'NOT_FOUND'), en.studentLesson.sendFailed],
    [() => problem(413, 'FILE_TOO_LARGE'), en.studentLesson.tooLarge],
    [() => problem(500, 'INTERNAL_ERROR'), en.studentLesson.sendFailed],
    [
      () => Promise.reject(new TypeError('network')) as never,
      en.studentLesson.sendFailed,
    ],
  ]
  for (const [reply, text] of runs) {
    backend({ [PUT]: reply })
    const view = open()
    await typeAndFocusSend('A longer text')

    fireEvent.click(send())

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(text)
    expect(area().value).toBe('A longer text')
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(sentGroup()).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(send()))
    view.unmount()
    fetchMock.mockReset()
  }

  // the 409 run is the locked state of web-student-content R8-S8, with no banner
  backend({ [PUT]: () => problem(409, 'HOMEWORK_LOCKED') })
  const view = open()
  await typeAndFocusSend('A longer text')

  fireEvent.click(send())

  const line = await screen.findByText(en.studentLesson.locked)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(area().value).toBe('A longer text')
  expect(area().disabled).toBe(true)
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(sentGroup()).toBeNull()
  expect(screen.queryByRole('button', { name: 'Send' })).toBeNull()
  expect(document.activeElement).toBe(line.closest('[tabindex="-1"]'))
  view.unmount()
  fetchMock.mockReset()
})

test('[web-item-free-text/R6-S1] After a send the item shows the waiting line and the sent text in a labelled group', async () => {
  let answers: unknown[] = []
  backend({ [`${LESSON}/answers`]: () => Response.json(answers) })
  open()
  await typeAndFocusSend('First line\n\nSecond line')
  expect(sentGroup()).toBeNull()

  answers = [stored()]
  fireEvent.click(send())

  const group = await screen.findByRole('group', {
    name: en.items.freeText.result.sent,
  })
  expect(group.textContent).toBe('Sent answerFirst line\n\nSecond line')
  expect(waitingLines()).toHaveLength(1)
  // the group is named by the visible label
  const label = screen.getByText(en.items.freeText.result.sent)
  expect(group.getAttribute('aria-labelledby')).toBe(label.id)
  // the field keeps the typed text and stays editable
  expect(area().value).toBe('First line\n\nSecond line')
  expect(area().disabled).toBe(false)
})

test('[web-item-free-text/R6-S1] The label reads in Russian', async () => {
  await setUiLanguage('ru')
  backend({
    [`${LESSON}/answers`]: () => Response.json([stored()]),
  })
  open()
  await screen.findByRole('textbox', { name: 'Ваш ответ' })
  await act(async () => {})
  expect(
    screen.getByRole('group', { name: ru.items.freeText.result.sent })
      .textContent,
  ).toBe('Отправленный ответFirst line\n\nSecond line')
})

test('[web-item-free-text/R6-S4] A reload shows the stored text in the field and the result under it', async () => {
  backend({
    [`${LESSON}/answers`]: () =>
      Response.json([stored({ answer: '  Stored text\nline two' })]),
  })
  open()
  await ready()

  expect(area().value).toBe('  Stored text\nline two')
  expect(area().disabled).toBe(false)
  expect(
    document.getElementById(area().getAttribute('aria-describedby')!)
      ?.textContent,
  ).toBe('22 of 500, at least 5')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(sentGroup()!.textContent).toBe('Sent answer  Stored text\nline two')
  // the hidden status of the View holds no text
  const statuses = screen
    .getAllByRole('status')
    .filter((node) => node.textContent === en.items.freeText.status.ok)
  expect(statuses).toHaveLength(0)
})

test('[web-item-free-text/R6-S4] A stored text that the check would refuse is shown as it is', async () => {
  const long = 'x'.repeat(501)
  backend({
    [`${LESSON}/answers`]: () => Response.json([stored({ answer: long })]),
  })
  open()
  await ready()

  expect(area().value).toBe(long)
  expect(
    document.getElementById(area().getAttribute('aria-describedby')!)
      ?.textContent,
  ).toBe('501 of 500, 1 too many')
  expect(sentGroup()!.textContent).toBe(`Sent answer${long}`)
})

test('[web-item-free-text/R6-S5] A new send replaces the box and an edit alone changes nothing', async () => {
  let answers: unknown[] = [stored({ answer: 'Old text here' })]
  backend({ [`${LESSON}/answers`]: () => Response.json(answers) })
  open()
  await ready()
  expect(sentGroup()!.textContent).toBe('Sent answerOld text here')

  fireEvent.change(area(), { target: { value: 'New text here' } })
  // an edit does not touch the box
  expect(sentGroup()!.textContent).toBe('Sent answerOld text here')
  expect(area().getAttribute('aria-invalid')).toBeNull()

  answers = [stored({ answer: 'New text here' })]
  fireEvent.click(send())

  await waitFor(() =>
    expect(sentGroup()!.textContent).toBe('Sent answerNew text here'),
  )
  expect(waitingLines()).toHaveLength(1)
})

test('[web-item-free-text/R6-S6] A changed item shows the note and no box, and the field keeps the stored text', async () => {
  const long = 'y'.repeat(600)
  backend({
    [`${LESSON}/answers`]: () =>
      Response.json([stored({ answer: long, itemChanged: true })]),
  })
  open()
  await ready()

  const note = screen.getByText(en.studentLesson.itemChanged)
  expect(note.closest('[role="status"]')).not.toBeNull()
  expect(waitingLines()).toHaveLength(1)
  expect(sentGroup()).toBeNull()
  expect(area().value).toBe(long)
  // the over-limit stored text shows the live error counter
  expect(
    document.getElementById(area().getAttribute('aria-describedby')!)
      ?.textContent,
  ).toBe('600 of 500, 100 too many')
})

const entryOf = (answer: unknown, lang: string) => (
  <ItemTypesContext value={ITEM_TYPES}>
    <AnswerResultItem
      type="free-text"
      title="Describe your room"
      payload={content}
      result="unchecked"
      answer={answer}
      marks={null}
      acceptedAnswers={null}
      lang={lang}
    />
  </ItemTypesContext>
)

test('[web-item-free-text/R6-S6] The results item shows the label and the box, and no lang attribute when the language is empty', () => {
  const view = render(entryOf('Two\n lines', ''), { onCaughtError })
  const group = screen.getByRole('group', {
    name: en.items.freeText.result.sent,
  })
  expect(group.textContent).toBe('Sent answerTwo\n lines')
  expect(group.hasAttribute('lang')).toBe(false)
  expect(group.querySelector('[lang=""]')).toBeNull()
  expect(
    screen.getByRole('heading', { level: 2, name: 'Describe your room' }),
  ).toBeTruthy()
  view.unmount()

  render(entryOf('Two\n lines', 'en'), { onCaughtError })
  expect(
    screen
      .getByRole('group', { name: en.items.freeText.result.sent })
      .getAttribute('lang'),
  ).toBe('en')
})

test.each([
  ['undefined', undefined],
  ['null', null],
  ['a number', 5],
  ['an array', ['a']],
])(
  '[web-item-free-text/R6-S3] The results item with %s as the answer shows the item line alone',
  (_name, answer) => {
    for (const lang of ['', 'en']) {
      const view = render(entryOf(answer, lang), { onCaughtError })
      expect(screen.queryByRole('group')).toBeNull()
      expect(screen.queryByText(en.items.freeText.result.sent)).toBeNull()
      expect(screen.getByText(en.studentLesson.result.unchecked)).toBeTruthy()
      view.unmount()
    }
  },
)
