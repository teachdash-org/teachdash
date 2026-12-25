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

// The student's lesson page sending a true-false answer: the frame's banners (web-item-true-false
// R5-S8) and the stored answer with its result (R6-S4, R6-S6, R6-S7), over the application
// registry and a stubbed backend.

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
  allowNotStated: true,
  statements: [
    { text: 'London is the capital of France.' },
    { text: 'Water boils at 100 degrees Celsius at sea level.' },
    { text: 'The guide speaks Italian.' },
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
            items: [{ id: 'i2', type: 'true-false', title: null, content }],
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
const puts = () =>
  fetchMock.mock.calls.filter(
    (call) => (call[1] as RequestInit | undefined)?.method === 'PUT',
  )
// The word checked in each statement, `null` where none is.
const checked = () =>
  sets().map(
    (set) =>
      Array.from(set.querySelectorAll('input'))
        .filter((input) => input.checked)
        .map((input) => input.closest('label')!.textContent)[0] ?? null,
  )
const pick = (statement: number, word: string) =>
  fireEvent.click(within(sets()[statement]).getByLabelText(word))
async function ready() {
  await screen.findByRole('group', { name: content.statements[0].text })
  await act(async () => {})
}
async function readyAndPickAll() {
  await ready()
  pick(0, 'False')
  pick(1, 'True')
  pick(2, 'Not stated')
  send().focus()
}

test('[web-item-true-false/R5-S8] A 400 at the answer is the changed-item banner and marks no statement', async () => {
  backend({
    [PUT]: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'answer', code: 'TOO_SHORT' },
      ]),
  })
  open()
  await readyAndPickAll()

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
      set.textContent!.includes(en.items.trueFalse.unitErrors.invalid),
    ),
  ).toBe(false)
  expect(checked()).toEqual(['False', 'True', 'Not stated'])
})

test('[web-item-true-false/R5-S7] A 400 naming both `answer` and `answer[i]` shows the banner only and marks no statement', async () => {
  backend({
    [PUT]: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'answer', code: 'TOO_SHORT' },
        { field: 'answer[1]', code: 'INVALID_FORMAT' },
      ]),
  })
  open()
  await readyAndPickAll()

  fireEvent.click(send())

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain(en.studentLesson.answerInvalid)
  expect(document.querySelector('[aria-invalid]')).toBeNull()
  expect(
    sets().some((set) =>
      set.textContent!.includes(en.items.trueFalse.unitErrors.invalid),
    ),
  ).toBe(false)
  expect(checked()).toEqual(['False', 'True', 'Not stated'])
})

test('[web-item-true-false/R5-S8] A locked answer, a too large body and any other failure are the frame banners and keep the picks', async () => {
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
    await readyAndPickAll()

    fireEvent.click(send())

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(text)
    expect(checked()).toEqual(['False', 'True', 'Not stated'])
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(
      sets().some((set) =>
        set.textContent!.includes(en.items.trueFalse.unitErrors.invalid),
      ),
    ).toBe(false)
    view.unmount()
    fetchMock.mockReset()
  }

  // the 409 run is the locked state of web-student-content R8-S8, with no banner
  backend({ [PUT]: () => problem(409, 'HOMEWORK_LOCKED') })
  const view = open()
  await readyAndPickAll()

  fireEvent.click(send())

  const line = await screen.findByText(en.studentLesson.locked)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(checked()).toEqual(['False', 'True', 'Not stated'])
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(
    sets().some((set) =>
      set.textContent!.includes(en.items.trueFalse.unitErrors.invalid),
    ),
  ).toBe(false)
  expect(screen.queryByRole('button', { name: 'Check' })).toBeNull()
  expect(document.activeElement).toBe(line.closest('[tabindex="-1"]'))
  view.unmount()
  fetchMock.mockReset()
})

// The stored answer and its result (web-item-true-false R6-S4, R6-S6, R6-S7).
const stored = (extra: Record<string, unknown> = {}) => ({
  itemId: 'i2',
  result: 'wrong',
  answer: ['true', null, 'not-stated'],
  marks: ['wrong', 'wrong', 'correct'],
  acceptedAnswers: [['false'], ['true'], ['not-stated']],
  itemChanged: false,
  ...extra,
})
const rowTexts = () =>
  within(
    screen.getByRole('list', { name: en.items.trueFalse.result.perStatement }),
  )
    .getAllByRole('listitem')
    .map((row) => row.textContent)
// The item result line: the visible word outside the rows.
const itemLine = (word: string) =>
  screen.getAllByText(word).filter((node) => !node.closest('ol'))

test('[web-item-true-false/R6-S6] A reload shows the stored picks and the result, and the View stays editable', async () => {
  backend({ [`${LESSON}/answers`]: () => Response.json([stored()]) })
  open()
  await ready()

  expect(checked()).toEqual(['True', null, 'Not stated'])
  expect(screen.queryByRole('alert')).toBeNull()
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(itemLine('Not correct')).toHaveLength(1)
  expect(rowTexts()).toEqual([
    `Not correct${content.statements[0].text}Your answer: TrueRight answer: False`,
    `Not correct${content.statements[1].text}No answerRight answer: True`,
    `Correct${content.statements[2].text}Your answer: Not stated`,
  ])
  const fetches = fetchMock.mock.calls.length
  pick(1, 'False')
  expect(checked()).toEqual(['True', 'False', 'Not stated'])
  expect(sets().every((set) => !set.disabled)).toBe(true)
  expect(fetchMock.mock.calls).toHaveLength(fetches)
  expect(puts()).toHaveLength(0)
})

test('[web-item-true-false/R6-S6] A stored code that is not offered is fitted to no pick with no message', async () => {
  const lesson = () =>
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
              type: 'true-false',
              title: null,
              content: { ...content, allowNotStated: false },
            },
          ],
        },
      ],
    })
  backend({
    [LESSON]: lesson,
    [`${LESSON}/answers`]: () =>
      Response.json([stored({ answer: ['not-stated', 'maybe', 'false'] })]),
  })
  open()
  await ready()
  expect(checked()).toEqual([null, null, 'False'])
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-item-true-false/R6-S7] A changed item shows the note and no rows, and the picks that no longer exist are dropped', async () => {
  const lesson = () =>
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
              type: 'true-false',
              title: null,
              content: { ...content, allowNotStated: false },
            },
          ],
        },
      ],
    })
  backend({
    [LESSON]: lesson,
    [`${LESSON}/answers`]: () => Response.json([stored({ itemChanged: true })]),
  })
  open()
  await ready()

  const note = screen.getByText(en.studentLesson.itemChanged)
  expect(note.closest('[role="status"]')).not.toBeNull()
  expect(itemLine('Not correct')).toHaveLength(1)
  expect(
    screen.queryByRole('list', {
      name: en.items.trueFalse.result.perStatement,
    }),
  ).toBeNull()
  expect(checked()).toEqual(['True', null, null])
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-item-true-false/R6-S4] After a result the picks stay editable and a new send replaces the rows', async () => {
  let held: (response: Response) => void = () => {}
  const pending = new Promise<Response>((resolve) => {
    held = resolve
  })
  let count = 0
  backend({
    [`${LESSON}/answers`]: () => {
      count += 1
      return Response.json([
        count === 1
          ? stored({
              answer: ['true', 'true', 'false'],
              marks: ['wrong', 'correct', 'wrong'],
              acceptedAnswers: [['false'], ['true'], ['not-stated']],
            })
          : stored({
              result: 'correct',
              answer: ['false', 'true', 'not-stated'],
              marks: ['correct', 'correct', 'correct'],
              acceptedAnswers: [['false'], ['true'], ['not-stated']],
            }),
      ])
    },
    [PUT]: () => pending,
  })
  const { container } = open()
  await ready()
  const before = rowTexts()
  expect(before).toHaveLength(3)

  pick(0, 'False')

  // the rows, the line and the boxes are unchanged by a pick: no mark on a box, no message
  expect(rowTexts()).toEqual(before)
  expect(itemLine('Not correct')).toHaveLength(1)
  expect(checked()).toEqual(['False', 'True', 'False'])
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(puts()).toHaveLength(0)

  pick(2, 'Not stated')
  fireEvent.click(send())
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(JSON.parse((puts()[0][1] as RequestInit).body as string)).toEqual({
    answer: ['false', 'true', 'not-stated'],
  })
  expect(container.querySelector('[aria-busy="true"] ol')).not.toBeNull()
  expect(rowTexts()).toEqual(before)

  held(Response.json({ itemId: 'i2', result: 'correct' }))
  await waitFor(() =>
    expect(rowTexts()).toEqual([
      `Correct${content.statements[0].text}Your answer: False`,
      `Correct${content.statements[1].text}Your answer: True`,
      `Correct${content.statements[2].text}Your answer: Not stated`,
    ]),
  )
  expect(container.querySelector('[aria-busy="true"]')).toBeNull()
  expect(screen.queryAllByText('Not correct')).toHaveLength(0)
})
