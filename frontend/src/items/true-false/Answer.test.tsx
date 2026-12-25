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
// What `aria-describedby` reads, part by part.
const told = (node: Element) =>
  (node.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => document.getElementById(id)!.textContent!.trim())
const ICON = '[aria-hidden="true"] > svg'
// Per fieldset: whether the legend holds a mark icon, and the rows that hold one.
const icons = () =>
  sets().map((set) => ({
    legend: set.querySelector(`legend ${ICON}`) !== null,
    rows: Array.from(set.querySelectorAll('label'))
      .filter((label) => label.querySelector(ICON))
      .map((label) => label.textContent),
  }))
const none = { legend: false, rows: [] }
const atLegend = { legend: true, rows: [] }
const onRow = (text: string) => ({ legend: false, rows: [text] })
// The item result line: the visible word, not the hidden word of a mark, which has a `lang`.
const itemLine = (word: string) =>
  screen.getAllByText(word).filter((node) => !node.hasAttribute('lang'))

test('[web-item-true-false/R6-S6] A reload shows the stored picks and the result, and the View stays editable', async () => {
  backend({ [`${LESSON}/answers`]: () => Response.json([stored()]) })
  open()
  await ready()

  expect(checked()).toEqual(['True', null, 'Not stated'])
  expect(screen.queryByRole('alert')).toBeNull()
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(itemLine('Not correct')).toHaveLength(1)
  expect(screen.queryByRole('list', { name: /Result per/ })).toBeNull()
  // then a picked statement is marked on its box, the unanswered one at its legend
  expect(icons()).toEqual([onRow('True'), atLegend, onRow('Not stated')])
  expect(told(within(sets()[0]).getByLabelText('True'))).toEqual([
    'Not correct Right answer: False',
  ])
  expect(told(sets()[1])).toEqual(['Not correct Right answer: True'])
  expect(told(within(sets()[2]).getByLabelText('Not stated'))).toEqual([
    'Correct',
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
  // no mark on a statement whose stored code no box can show
  expect(icons()).toEqual([none, none, onRow('False')])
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
  expect(icons()).toEqual([none, none, none])
  expect(screen.queryByText(/Right answer/)).toBeNull()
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
  const marked = [onRow('True'), onRow('True'), onRow('False')]
  expect(icons()).toEqual(marked)

  pick(0, 'False')

  // only the changed statement loses its mark and right answer, and restoring brings them back
  expect(icons()).toEqual([none, ...marked.slice(1)])
  expect(sets()[0].textContent).not.toContain('Right answer')
  pick(0, 'True')
  expect(icons()).toEqual(marked)
  expect(sets()[0].textContent).toContain('Right answer: False')
  pick(0, 'False')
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
  expect(container.querySelector('div[aria-busy="true"]')).not.toBeNull()
  expect(icons()).toEqual([none, onRow('True'), none])

  held(Response.json({ itemId: 'i2', result: 'correct' }))
  await waitFor(() =>
    expect(icons()).toEqual([
      onRow('False'),
      onRow('True'),
      onRow('Not stated'),
    ]),
  )
  expect(container.querySelector('[aria-busy="true"]')).toBeNull()
  expect(screen.queryAllByText('Not correct')).toHaveLength(0)
  expect(screen.queryByText(/Right answer/)).toBeNull()
})

const answersOf =
  (extra: Record<string, unknown> = {}): Handler =>
  () =>
    Response.json([stored(extra)])

test.each(['en', 'ru'] as const)(
  '[web-item-true-false/R6-S1] A correct result marks the picked box of every statement, with no rows, UI language %s',
  async (ui) => {
    await setUiLanguage(ui)
    const t = ui === 'ru' ? ru : en
    backend({
      [`${LESSON}/answers`]: answersOf({
        result: 'correct',
        answer: ['false', 'true', 'not-stated'],
        marks: ['correct', 'correct', 'correct'],
      }),
    })
    open()
    await ready()

    const words = t.items.trueFalse.answer
    expect(screen.queryByRole('list', { name: /Result|Результат/ })).toBeNull()
    expect(icons()).toEqual([
      onRow(words.false),
      onRow(words.true),
      onRow(words.notStated),
    ])
    expect(itemLine(t.studentLesson.result.correct)).toHaveLength(1)
    expect(screen.queryByText(/Right answer|Правильный ответ/)).toBeNull()
  },
)

test.each(['en', 'ru'] as const)(
  '[web-item-true-false/R6-S2] A wrong result gives the right word under a wrong statement, UI language %s',
  async (ui) => {
    await setUiLanguage(ui)
    const t = ui === 'ru' ? ru : en
    backend({
      [`${LESSON}/answers`]: answersOf({
        answer: ['true', 'true', 'false'],
        marks: ['wrong', 'correct', 'wrong'],
      }),
    })
    open()
    await ready()

    const words = t.items.trueFalse.answer
    const line = (word: string) =>
      `${t.studentLesson.result.wrong} ${t.items.trueFalse.result.rightAnswer.replace('{{answer}}', word)}`
    const picked = (at: number, word: string) =>
      told(within(sets()[at]).getByLabelText(word))
    expect(picked(0, words.true)).toEqual([line(words.false)])
    expect(picked(1, words.true)).toEqual([t.studentLesson.result.correct])
    expect(picked(2, words.false)).toEqual([line(words.notStated)])
    expect(
      screen
        .getAllByText(new RegExp(words.notStated))
        .at(-1)!
        .getAttribute('lang'),
    ).toBe(ui)
  },
)

test('[web-item-true-false/R6-S3] An unknown right-answer code shows the mark and no right answer, never the code', async () => {
  backend({
    [`${LESSON}/answers`]: answersOf({
      answer: [null, 'false', 'true'],
      marks: ['wrong', 'correct', 'wrong'],
      acceptedAnswers: [['true'], ['false'], ['perhaps']],
    }),
  })
  open()
  await ready()

  expect(icons()).toEqual([atLegend, onRow('False'), onRow('True')])
  expect(told(sets()[0])).toEqual(['Not correct Right answer: True'])
  expect(told(within(sets()[2]).getByLabelText('True'))).toEqual([
    'Not correct',
  ])
  expect(document.body.textContent).not.toContain('perhaps')
})

test('[web-item-true-false/R6-S10] The mark is described on the checked radio or the statement, and a refused send hides it', async () => {
  backend({ [`${LESSON}/answers`]: answersOf() })
  open()
  await ready()

  const first = () => within(sets()[0]).getByLabelText('True')
  expect(told(first())).toEqual(['Not correct Right answer: False'])
  expect(told(sets()[0])).toEqual([])
  expect(told(sets()[1])).toEqual(['Not correct Right answer: True'])
  for (const set of sets()) {
    expect(
      within(set)
        .getAllByRole('radio')
        .map((radio) => radio.closest('label')!.textContent),
    ).toEqual(['True', 'False', 'Not stated'])
    expect(within(set).getByRole('radio', { name: 'True' })).toBeTruthy()
  }
  expect(document.querySelector('[aria-invalid]')).toBeNull()
  expect(document.querySelectorAll(ICON)).toHaveLength(3)

  fireEvent.click(send())
  expect(await screen.findByText('Choose an answer.')).toBeTruthy()
  expect(icons()).toEqual([onRow('True'), none, onRow('Not stated')])
  expect(told(sets()[1])).toEqual(['Choose an answer.'])
  expect(puts()).toHaveLength(0)
})

test('[web-item-true-false/R6-S10] A statement with a server error shows its message and no mark', async () => {
  backend({
    [`${LESSON}/answers`]: answersOf({
      answer: ['true', 'true', 'not-stated'],
      marks: ['wrong', 'correct', 'correct'],
    }),
    [PUT]: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'answer[0]', code: 'INVALID_FORMAT' },
      ]),
  })
  open()
  await ready()
  fireEvent.click(send())
  await screen.findByText(en.items.trueFalse.unitErrors.invalid)

  expect(icons()).toEqual([none, onRow('True'), onRow('Not stated')])
  expect(told(within(sets()[0]).getByLabelText('True'))).toEqual([])
})
