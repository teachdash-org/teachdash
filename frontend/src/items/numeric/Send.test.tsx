import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../../App'
import { onCaughtError } from '../../caughtError'
import { setUiLanguage } from '../../i18n'
import { waitForFocus } from '../../test-focus'
import { setWide } from '../../test-viewport'
import {
  ITEM_TYPES,
  ItemTypesContext,
  type AnyItemTypeEntry,
} from '../registry'

// The student's lesson page sending a numeric answer (web-item-numeric R5-S5, R5-S6 and R5-S8,
// the component parts), over a stubbed backend and the application's registry. The rows are
// tested with the `AnswerResult` itself (AnswerResult.test.tsx, Answer.test.tsx).

const fetchMock = vi.fn()

const registry: readonly AnyItemTypeEntry[] = ITEM_TYPES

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
    { text: 'A train covers 120 km in 2 hours. How fast is it?', unit: 'km/h' },
    { text: 'Freezing point of the solution?' },
    { text: 'How many wheels does a car have?' },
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
            items: [{ id: 'i2', type: 'numeric', title: null, content }],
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
    <ItemTypesContext value={registry}>
      <MemoryRouter initialEntries={['/student/courses/11/lessons/5']}>
        <App />
      </MemoryRouter>
    </ItemTypesContext>,
    { onCaughtError },
  )
}

const fields = () => screen.getAllByRole('textbox') as HTMLInputElement[]
const type = (at: number, value: string) =>
  fireEvent.change(fields()[at], { target: { value } })
const send = () =>
  screen.getByRole('button', {
    name: /^(Check|Checking…|Проверить|Проверка…)$/,
  })
const puts = () =>
  fetchMock.mock.calls.filter(
    (call) => (call[1] as RequestInit | undefined)?.method === 'PUT',
  )
async function ready() {
  await screen.findAllByRole('textbox')
  await act(async () => {})
}

test('[web-item-numeric/R5-S5] Send sends the typed texts in the stored order, as typed', async () => {
  // given the item with three questions on the lesson page
  backend()
  open()
  await ready()

  // when the student types the texts and presses "Check"
  type(0, '58')
  type(1, ' -0,5 ')
  type(2, '4')
  fireEvent.click(send())

  // then one PUT carries the texts exactly as typed, in the stored order
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(String(puts()[0][0])).toBe(`/api/${PUT}`)
  expect(JSON.parse((puts()[0][1] as RequestInit).body as string)).toEqual({
    answer: ['58', ' -0,5 ', '4'],
  })
})

test.each([
  { ui: 'en', message: 'Enter a number.' },
  { ui: 'ru', message: 'Введите число.' },
])(
  '[web-item-numeric/R5-S6] A field that is not a number stops the send, is marked and takes focus, UI language $ui',
  async ({ ui, message }) => {
    // given 58 in question 1, nothing in question 2 and abc in question 3
    await setUiLanguage(ui)
    backend()
    open()
    await ready()
    type(0, '58')
    type(2, 'abc')
    const requests = fetchMock.mock.calls.length

    // when "Check" is pressed with the keyboard
    send().focus()
    fireEvent.click(send())

    // then questions 2 and 3 are marked with their message, question 1 is not
    const marks = await screen.findAllByText(message)
    expect(marks).toHaveLength(2)
    expect(fields().map((f) => f.getAttribute('aria-invalid'))).toEqual([
      null,
      'true',
      'true',
    ])
    expect(fields()[1].getAttribute('aria-describedby')).toBe(marks[0].id)
    expect(fields()[2].getAttribute('aria-describedby')).toBe(marks[1].id)
    expect(marks[0].closest('[role="alert"]')).toBeNull()

    // and focus is on question 2, the texts stay, no request and no banner
    await waitForFocus(fields()[1])
    expect(fields().map((f) => f.value)).toEqual(['58', '', 'abc'])
    expect(fetchMock.mock.calls).toHaveLength(requests)
    expect(screen.queryByRole('alert')).toBeNull()

    // when a number is typed into question 3 and "Check" is pressed again
    type(2, '4')
    fireEvent.click(send())

    // then question 2 alone is marked and focused, and nothing is sent
    await waitFor(() =>
      expect(fields().map((f) => f.getAttribute('aria-invalid'))).toEqual([
        null,
        'true',
        null,
      ]),
    )
    await waitForFocus(fields()[1])
    expect(puts()).toHaveLength(0)
  },
)

test('[web-item-numeric/R5-S6] A marked field changed to another invalid text stays marked and focused after Send', async () => {
  // given 58 and 5 in questions 1 and 2, abc in question 3, and "Check" pressed once
  backend()
  open()
  await ready()
  type(0, '58')
  type(1, '5')
  type(2, 'abc')
  fireEvent.click(send())
  await waitFor(() =>
    expect(fields()[2].getAttribute('aria-invalid')).toBe('true'),
  )
  await waitForFocus(fields()[2])

  // when the marked field is changed to another text that is not a number and "Check" is pressed
  type(2, 'abd')
  fireEvent.click(send())

  // then the field is marked again with its message and has focus, with no banner and no request
  await waitFor(() =>
    expect(screen.getAllByText('Enter a number.')).toHaveLength(1),
  )
  expect(fields()[2].getAttribute('aria-invalid')).toBe('true')
  await waitForFocus(fields()[2])
  expect(screen.queryByRole('alert')).toBeNull()
  expect(puts()).toHaveLength(0)
})

test.each([
  { ui: 'en', number: 'Enter a number.' },
  { ui: 'ru', number: 'Введите число.' },
])(
  '[web-item-numeric/R5-S8] A 400 at a question marks that field with its message and no banner, UI language $ui',
  async ({ ui, number }) => {
    // given a 400 with TOO_LONG, INVALID_TYPE and a code with no text at the three fields
    await setUiLanguage(ui)
    backend({
      [PUT]: () =>
        problem(400, 'VALIDATION_FAILED', [
          { field: 'answer[0]', code: 'TOO_LONG' },
          { field: 'answer[1]', code: 'INVALID_TYPE' },
          { field: 'answer[2]', code: 'NO_SUCH_CODE' },
        ]),
    })
    open()
    await ready()
    type(0, '1')
    type(1, '2')
    type(2, '3')

    // when "Check" is pressed and the 400 arrives
    fireEvent.click(send())

    // then each field is marked: the 32-character text, "Enter a number." twice
    const long =
      ui === 'en'
        ? 'Enter a number of at most 32 characters.'
        : 'Введите число не длиннее 32\u00a0символов.'
    await screen.findByText(long, { normalizer: (text) => text })
    expect(screen.getAllByText(number)).toHaveLength(2)
    expect(fields().map((f) => f.getAttribute('aria-invalid'))).toEqual([
      'true',
      'true',
      'true',
    ])
    for (const field of fields()) {
      const message = document.getElementById(
        field.getAttribute('aria-describedby') ?? '',
      )
      expect(message).not.toBeNull()
    }

    // and focus is on the first, the texts stay and no banner is shown
    await waitForFocus(fields()[0])
    expect(fields().map((f) => f.value)).toEqual(['1', '2', '3'])
    expect(screen.queryByRole('alert')).toBeNull()
  },
)
