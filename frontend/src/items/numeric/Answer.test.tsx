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

// The student's lesson page with the numeric result and the failures of a send (web-item-numeric
// R5-S10, R6-S1, R6-S4, R6-S6 and R6-S7, the page parts), over the application registry and a
// stubbed backend.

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
    { text: 'A train covers 120 km in 2 hours. How fast is it?', unit: 'km/h' },
    { text: 'Freezing point of the solution?' },
    { text: 'How many wheels does a car have?' },
  ],
}

function pending() {
  let finish!: (response: Response) => void
  const promise = new Promise<Response>((resolve) => {
    finish = resolve
  })
  return { promise, finish }
}

function problem(status: number, code: string, errors?: unknown) {
  return new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

type Handler = () => Response | Promise<Response>

function backend(
  extra: Record<string, Handler> = {},
  itemContent: unknown = content,
) {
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
            items: [
              { id: 'i2', type: 'numeric', title: null, content: itemContent },
            ],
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
const rows = () => screen.queryAllByRole('listitem')
const rowTexts = () => rows().map((row) => row.textContent)
const nbsp = '\u00a0'

const stored = (extra: Record<string, unknown> = {}) => ({
  itemId: 'i2',
  result: 'wrong',
  answer: ['58', '-0,5', '5'],
  marks: ['wrong', 'correct', 'wrong'],
  acceptedAnswers: [['60 ± 0.5'], ['-0.5 ± 0.1'], ['4']],
  itemChanged: false,
  ...extra,
})

async function fillAll() {
  type(0, '58')
  type(1, '-0,5')
  type(2, '5')
}

test('[web-item-numeric/R5-S10] A 400 at the answer is the changed-item banner and marks no field', async () => {
  // given a send answered by a 400 at `answer`
  backend({
    [PUT]: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'answer', code: 'TOO_SHORT' },
      ]),
  })
  open()
  await ready()
  await fillAll()
  send().focus()

  // when the student presses "Check"
  fireEvent.click(send())

  // then the frame's banner with "Reload" shows, no field is marked, the texts stay
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain(en.studentLesson.answerInvalid)
  expect(
    within(alert.closest('form')!).getByRole('button', { name: 'Reload' }),
  ).toBeTruthy()
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(fields().map((field) => field.value)).toEqual(['58', '-0,5', '5'])
  expect(document.activeElement).toBe(send())
})

test('[web-item-numeric/R5-S10] A locked answer, a too large body, any other failure and a network error are the frame banners', async () => {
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
    await ready()
    await fillAll()
    send().focus()

    fireEvent.click(send())

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(text)
    expect(fields().map((field) => field.value)).toEqual(['58', '-0,5', '5'])
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(screen.queryByText(en.items.numeric.unitErrors.number)).toBeNull()
    expect(document.activeElement).toBe(send())
    view.unmount()
    fetchMock.mockReset()
  }

  // the 409 run is the locked state of web-student-content R8-S8, with no banner
  backend({ [PUT]: () => problem(409, 'HOMEWORK_LOCKED') })
  const view = open()
  await ready()
  await fillAll()
  send().focus()

  fireEvent.click(send())

  const line = await screen.findByText(en.studentLesson.locked)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(fields().map((field) => field.value)).toEqual(['58', '-0,5', '5'])
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(screen.queryByText(en.items.numeric.unitErrors.number)).toBeNull()
  expect(screen.queryByRole('button', { name: 'Check' })).toBeNull()
  expect(document.activeElement).toBe(line.closest('[tabindex="-1"]'))
  view.unmount()
  fetchMock.mockReset()
})

test('[web-item-numeric/R5-S10] A 404 on send reads the lesson again and shows the generic banner when the item is still there', async () => {
  backend({ [PUT]: () => problem(404, 'NOT_FOUND') })
  open()
  await ready()
  await fillAll()

  fireEvent.click(send())

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.studentLesson.sendFailed)
  expect(fields().map((field) => field.value)).toEqual(['58', '-0,5', '5'])
})

test.each([
  {
    ui: 'en',
    list: 'Result per question',
    ok: 'Correct',
    bad: 'Not correct',
    yours: 'Your answer: ',
    right: 'Right answer: ',
  },
  {
    ui: 'ru',
    list: 'Результат по вопросам',
    ok: 'Верно',
    bad: 'Неверно',
    yours: 'Ваш ответ: ',
    right: 'Правильный ответ: ',
  },
])(
  '[web-item-numeric/R6-S1] The page shows the item result once and the rows under it, UI language $ui',
  async ({ ui, list, ok, yours }) => {
    await setUiLanguage(ui)
    backend({
      [`${LESSON}/answers`]: () =>
        Response.json([
          stored({
            result: 'correct',
            answer: ['59,5', '-0,5', '4'],
            marks: ['correct', 'correct', 'correct'],
            acceptedAnswers: [['60 ± 0.5'], ['-0.5 ± 0.1'], ['4']],
          }),
        ]),
    })
    const { container } = open()
    await ready()
    const form = container.querySelector('form')!
    within(form).getByRole('list', { name: list })
    expect(rowTexts()).toEqual([
      `${ok}A train covers 120 km in 2 hours. How fast is it?${yours}59,5${nbsp}km/h`,
      `${ok}Freezing point of the solution?${yours}-0,5`,
      `${ok}How many wheels does a car have?${yours}4`,
    ])
    const visible = within(form)
      .getAllByText(ok)
      .filter((node) => !node.closest('ol'))
    expect(visible).toHaveLength(1)
  },
)

test('[web-item-numeric/R6-S4] A change in a field changes no row, a new send replaces the result block', async () => {
  const held = pending()
  let count = 0
  backend({
    [`${LESSON}/answers`]: () => {
      count += 1
      return Response.json([
        count === 1
          ? stored()
          : stored({
              result: 'correct',
              answer: ['60', '-0,5', '4'],
              marks: ['correct', 'correct', 'correct'],
              acceptedAnswers: [['60 ± 0.5'], ['-0.5 ± 0.1'], ['4']],
            }),
      ])
    },
    [PUT]: () => held.promise as unknown as Response,
  })
  const { container } = open()
  await ready()
  const before = rowTexts()
  expect(before).toHaveLength(3)
  expect(before[0]).toContain('Not correct')

  type(0, '60')

  expect(rowTexts()).toEqual(before)
  expect(fields()[0].value).toBe('60')
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(send().textContent).toBe('Check')

  fireEvent.click(send())
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(JSON.parse((puts()[0][1] as RequestInit).body as string)).toEqual({
    answer: ['60', '-0,5', '5'],
  })
  expect(container.querySelector('[aria-busy="true"] ol')).not.toBeNull()
  expect(rowTexts()).toEqual(before)

  held.finish(Response.json({ itemId: 'i2', result: 'correct' }))
  await waitFor(() => expect(rowTexts()[0]).toContain('Correct'))
  expect(rowTexts().every((text) => text.startsWith('Correct'))).toBe(true)
  expect(container.querySelector('[aria-busy="true"]')).toBeNull()
})

test.each([
  { ui: 'en', none: 'No answer' },
  { ui: 'ru', none: 'Нет ответа' },
])(
  '[web-item-numeric/R6-S6] A reload shows the stored texts and the result, UI language $ui',
  async ({ ui, none }) => {
    await setUiLanguage(ui)
    backend({
      [`${LESSON}/answers`]: () =>
        Response.json([
          stored({
            answer: ['59,5', '-0.5', ''],
            marks: ['correct', 'correct', 'wrong'],
            acceptedAnswers: [['60 ± 0.5'], ['-0.5 ± 0.1'], ['4']],
          }),
        ]),
    })
    open()
    await ready()

    // the fields hold the stored texts exactly as typed, nothing is marked or announced
    expect(fields().map((field) => field.value)).toEqual(['59,5', '-0.5', ''])
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    // the result block is as stored, the third row reading "No answer"
    expect(rows()).toHaveLength(3)
    expect(rows()[2].textContent).toContain(none)
    expect(rows()[2].textContent).not.toMatch(/Your answer|Ваш ответ/)
    // the View is editable
    expect(fields().every((field) => !field.disabled)).toBe(true)
    type(2, 'abc')
    expect(fields()[2].value).toBe('abc')
  },
)

test.each([
  { ui: 'en', note: en.studentLesson.itemChanged },
  { ui: 'ru', note: ru.studentLesson.itemChanged },
])(
  '[web-item-numeric/R6-S7] A changed item shows the note and no rows, and the fields keep their stored index, UI language $ui',
  async ({ ui, note }) => {
    await setUiLanguage(ui)
    // a question added at the end
    backend({
      [`${LESSON}/answers`]: () =>
        Response.json([
          stored({
            answer: ['58', '-0,5'],
            marks: ['wrong', 'correct'],
            acceptedAnswers: [['60'], ['-0.5']],
            itemChanged: true,
          }),
        ]),
    })
    open()
    await ready()
    expect(screen.getByText(note).closest('[role="status"]')).not.toBeNull()
    expect(fields().map((field) => field.value)).toEqual(['58', '-0,5', ''])
    expect(rows()).toHaveLength(0)
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
    cleanup()

    // the last question removed: the stored third slot is dropped
    backend(
      {
        [`${LESSON}/answers`]: () =>
          Response.json([stored({ itemChanged: true })]),
      },
      { questions: content.questions.slice(0, 2) },
    )
    open()
    await ready()
    expect(screen.getByText(note)).toBeTruthy()
    expect(fields().map((field) => field.value)).toEqual(['58', '-0,5'])
    expect(rows()).toHaveLength(0)
  },
)
