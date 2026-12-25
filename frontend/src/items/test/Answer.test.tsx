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
import { setWide } from '../../test-viewport'
import { ITEM_TYPES, ItemTypesContext } from '../registry'

// The student's lesson page sending a test answer: the 400 at a question and the frame's banners
// (web-item-test R5-S5 and R5-S7), over the application registry and a stubbed backend.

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

const content = {
  questions: [
    {
      text: 'Which word is a verb?',
      multiple: false,
      options: [{ text: 'run' }, { text: 'table' }],
    },
    {
      text: 'Pick the colours',
      multiple: true,
      options: [{ text: 'red' }, { text: 'dog' }, { text: 'blue' }],
    },
    { text: 'Say hello', multiple: false, options: [{ text: 'hi' }] },
  ],
}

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
            items: [{ id: 'i2', type: 'test', title: null, content }],
          },
        ],
      }),
    [`${LESSON}/answers`]: () => Response.json([]),
    [PUT]: () => Response.json({ itemId: 'i2', result: 'wrong' }),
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

const sets = () =>
  Array.from(document.querySelectorAll('fieldset')) as HTMLFieldSetElement[]
const send = () =>
  screen.getByRole('button', {
    name: /^(Check|Checking…|Проверить|Проверка…)$/,
  })
const checked = () =>
  Array.from(document.querySelectorAll('input'))
    .filter((input) => input.checked)
    .map((input) => input.closest('label')!.textContent)
async function readyAndPick() {
  await screen.findByLabelText('run')
  await act(async () => {})
  fireEvent.click(screen.getByLabelText('run'))
  fireEvent.click(screen.getByLabelText('red'))
  fireEvent.click(screen.getByLabelText('blue'))
  fireEvent.click(screen.getByLabelText('hi'))
  send().focus()
}

test('[web-item-test/R5-S5] A 400 at a question marks its fieldset, shows its message and keeps the picks', async () => {
  backend({
    [PUT]: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'answer[1]', code: 'INVALID_FORMAT' },
      ]),
  })
  open()
  await readyAndPick()

  fireEvent.click(send())

  // only question 2 is marked, with the not-valid text under its options and focus on it
  await waitFor(() =>
    expect(sets()[1].getAttribute('aria-invalid')).toBe('true'),
  )
  expect(sets()[0].hasAttribute('aria-invalid')).toBe(false)
  expect(sets()[2].hasAttribute('aria-invalid')).toBe(false)
  expect(sets()[1].textContent).toContain(en.items.test.unitErrors.invalid)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(document.activeElement).toBe(sets()[1])
  expect(checked()).toEqual(['run', 'red', 'blue', 'hi'])

  // a change of that question clears the mark
  fireEvent.click(screen.getByLabelText('dog'))
  expect(sets()[1].hasAttribute('aria-invalid')).toBe(false)
  expect(sets()[1].textContent).not.toContain(en.items.test.unitErrors.invalid)
})

test('[web-item-test/R5-S7] A 400 at the answer is the changed-item banner and marks no question', async () => {
  backend({
    [PUT]: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'answer', code: 'TOO_SHORT' },
      ]),
  })
  open()
  await readyAndPick()

  fireEvent.click(send())

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain(en.studentLesson.answerInvalid)
  expect(
    within(alert.closest('form')!).getByRole('button', {
      name: en.studentLesson.reload,
    }),
  ).toBeTruthy()
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(
    sets().some((set) =>
      set.textContent!.includes(en.items.test.unitErrors.invalid),
    ),
  ).toBe(false)
  expect(checked()).toEqual(['run', 'red', 'blue', 'hi'])
})

test('[web-item-test/R5-S7] A locked answer, a too large body and any other failure are the frame banners and keep the picks', async () => {
  const runs: [Handler, string][] = [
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
    await readyAndPick()

    fireEvent.click(send())

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(text)
    expect(checked()).toEqual(['run', 'red', 'blue', 'hi'])
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
    view.unmount()
    fetchMock.mockReset()
  }

  // the 409 run is the locked state of web-student-content R8-S8, with no banner
  backend({ [PUT]: () => problem(409, 'HOMEWORK_LOCKED') })
  const view = open()
  await readyAndPick()

  fireEvent.click(send())

  const line = await screen.findByText(en.studentLesson.locked)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(checked()).toEqual(['run', 'red', 'blue', 'hi'])
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Check' })).toBeNull()
  expect(document.activeElement).toBe(line.closest('[tabindex="-1"]'))
  view.unmount()
  fetchMock.mockReset()
})

// The stored answer and its result (web-item-test R6-S6, R6-S7).
const stored = (extra: Record<string, unknown> = {}) => ({
  itemId: 'i2',
  result: 'wrong',
  answer: [[1], [0, 1], []],
  marks: ['wrong', 'wrong', 'correct'],
  acceptedAnswers: [['run'], ['red', 'blue'], []],
  itemChanged: false,
  ...extra,
})
const rowTexts = () =>
  within(screen.getByRole('list', { name: en.items.test.result.perQuestion }))
    .getAllByRole('listitem')
    .map((row) => row.textContent)
// The item result line: the visible word outside the rows.
const itemLine = (word: string) =>
  screen.getAllByText(word).filter((node) => !node.closest('ol'))

test('[web-item-test/R6-S6] A reload shows the stored picks and the result, and the View stays editable', async () => {
  backend({
    [`${LESSON}/answers`]: () => Response.json([stored()]),
  })
  open()
  await screen.findByLabelText('run')
  await act(async () => {})

  expect(checked()).toEqual(['table', 'red', 'dog'])
  expect(screen.queryByRole('alert')).toBeNull()
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(itemLine('Not correct')).toHaveLength(1)
  expect(
    screen.getByRole('list', { name: en.items.test.result.perQuestion }),
  ).toBeTruthy()
  expect(rowTexts()).toEqual([
    'Not correctWhich word is a verb?Your answer: tableRight answer: run',
    'Not correctPick the coloursYour answer: red and dogRight answer: red and blue',
    'CorrectSay helloNo answer',
  ])
  const fetches = fetchMock.mock.calls.length
  fireEvent.click(screen.getByLabelText('run'))
  expect(checked()).toEqual(['run', 'red', 'dog'])
  expect(sets().every((set) => !set.disabled)).toBe(true)
  expect(fetchMock.mock.calls).toHaveLength(fetches)
})

test('[web-item-test/R6-S6] A stored answer whose indexes no longer exist is fitted by dropping them, with no message', async () => {
  backend({
    [`${LESSON}/answers`]: () =>
      Response.json([stored({ answer: [[0, 1], [9, 2], [4]] })]),
  })
  open()
  await screen.findByLabelText('run')
  await act(async () => {})
  expect(checked()).toEqual(['table', 'blue'])
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-item-test/R6-S7] A changed item shows the note and no rows, and the picks that no longer exist are dropped', async () => {
  backend({
    [`${LESSON}/answers`]: () =>
      Response.json([
        stored({ answer: [[1], [0, 4], [3]], itemChanged: true }),
      ]),
  })
  open()
  await screen.findByLabelText('run')
  await act(async () => {})

  const note = screen.getByText(en.studentLesson.itemChanged)
  expect(note.closest('[role="status"]')).not.toBeNull()
  expect(itemLine('Not correct')).toHaveLength(1)
  expect(
    screen.queryByRole('list', { name: en.items.test.result.perQuestion }),
  ).toBeNull()
  expect(checked()).toEqual(['table', 'red'])
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
})
