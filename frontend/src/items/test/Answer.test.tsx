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
  expect(screen.queryByRole('list', { name: /Result per/ })).toBeNull()
  // then the single pick is marked on its row, the others at the legend
  expect(icons()).toEqual([onRow('table'), atLegend, atLegend])
  expect(told(screen.getByLabelText('table'))).toEqual([
    'Not correct Right answer: run',
  ])
  expect(told(sets()[1])).toEqual([
    en.items.test.view.hintMany,
    'Not correct Right answer: red and blue',
  ])
  expect(told(sets()[2])).toEqual([en.items.test.view.hintOne, 'Correct'])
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
  // no mark on a question whose stored picks the View cannot show
  expect(icons()).toEqual([none, none, none])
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
  expect(icons()).toEqual([none, none, none])
  expect(screen.queryByText(/Right answer/)).toBeNull()
  expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
})

async function ready() {
  await screen.findByLabelText('run')
  await act(async () => {})
}
const press = (name: string) => fireEvent.click(screen.getByLabelText(name))
const answersOf =
  (...reads: Record<string, unknown>[]): Handler =>
  () =>
    Response.json([reads.length > 1 ? reads.shift() : reads[0]])
const right = {
  result: 'correct',
  answer: [[0], [0, 2], []],
  marks: ['correct', 'correct', 'correct'],
}

test.each(['en', 'ru'] as const)(
  '[web-item-test/R6-S1] A correct result marks the picked option or the legend, with no rows, UI language %s',
  async (ui) => {
    await setUiLanguage(ui)
    const t = ui === 'ru' ? ru : en
    backend({ [`${LESSON}/answers`]: answersOf(stored(right)) })
    open()
    await ready()

    expect(itemLine(t.studentLesson.result.correct)).toHaveLength(1)
    expect(screen.queryByRole('list', { name: /Result|Результат/ })).toBeNull()
    expect(icons()).toEqual([onRow('run'), atLegend, atLegend])
    expect(told(screen.getByLabelText('run'))).toEqual([
      t.studentLesson.result.correct,
    ])
    expect(screen.queryByText(/Right answer|Правильный ответ/)).toBeNull()
  },
)

test.each(['en', 'ru'] as const)(
  '[web-item-test/R6-S2] A wrong result gives the right options under a wrong question, UI language %s',
  async (ui) => {
    await setUiLanguage(ui)
    backend({ [`${LESSON}/answers`]: answersOf(stored()) })
    open()
    await ready()

    const lines = Array.from(
      document.querySelectorAll('[id] > span[lang]'),
    ).filter((line) => line.querySelector('[lang]'))
    // the UI words with the UI language, the options with the content language
    expect(lines.map((line) => line.getAttribute('lang'))).toEqual([ui, ui])
    expect(
      lines.map((line) => line.querySelector('[lang]')!.textContent),
    ).toEqual(['run', 'red and blue'])
    expect(
      lines.map((line) => line.querySelector('[lang]')!.getAttribute('lang')),
    ).toEqual(['en', 'en'])
    // the right answer stands under the options
    expect(
      sets()[0].querySelector('ul')!.compareDocumentPosition(lines[0]) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  },
)

test('[web-item-test/R6-S3] No pick is marked at the legend and a question with no correct option reads "no option"', async () => {
  backend({
    [`${LESSON}/answers`]: answersOf(
      stored({
        answer: [[0], [], [0]],
        marks: ['correct', 'wrong', 'wrong'],
        acceptedAnswers: [['run'], ['red', 'blue'], []],
      }),
    ),
  })
  open()
  await ready()

  expect(icons()).toEqual([onRow('run'), atLegend, onRow('hi')])
  expect(told(sets()[1])[1]).toBe('Not correct Right answer: red and blue')
  expect(told(screen.getByLabelText('hi'))).toEqual([
    `Not correct ${en.items.test.result.rightAnswerNone}`,
  ])
})

test('[web-item-test/R6-S4] A changed question loses its mark, and a new send replaces the marks', async () => {
  backend({
    [`${LESSON}/answers`]: answersOf(stored(), stored(right)),
  })
  open()
  await ready()

  press('run')
  expect(icons()).toEqual([none, atLegend, atLegend])
  expect(screen.queryByText('Right answer:', { exact: false })).not.toBeNull()
  expect(sets()[0].textContent).not.toContain('Right answer')
  press('table')
  expect(icons()).toEqual([onRow('table'), atLegend, atLegend])
  press('run')
  press('dog')
  press('blue')
  fireEvent.click(send())
  await waitFor(() =>
    expect(icons()).toEqual([onRow('run'), atLegend, atLegend]),
  )
  expect(screen.queryAllByText('Not correct')).toHaveLength(0)
  expect(screen.queryByText(/Right answer/)).toBeNull()
})

// Two single-choice questions and a several-answers one.
const marksContent = {
  questions: [
    content.questions[0],
    {
      text: 'Say goodbye',
      multiple: false,
      options: [{ text: 'hi' }, { text: 'bye' }],
    },
    content.questions[1],
  ],
}
const marksLesson = () =>
  Response.json({
    id: '5',
    title: 'Greetings',
    parts: [
      {
        id: 'p1',
        title: 'Warm-up',
        items: [{ id: 'i2', type: 'test', title: null, content: marksContent }],
      },
    ],
  })
const marksStored = (extra: Record<string, unknown> = {}) =>
  stored({
    answer: [[], [0], [0, 1]],
    marks: ['wrong', 'wrong', 'wrong'],
    acceptedAnswers: [['run'], ['bye'], ['red', 'blue']],
    ...extra,
  })

test('[web-item-test/R6-S10] The mark is described at the legend or the checked radio and follows the picks', async () => {
  backend({
    [LESSON]: marksLesson,
    [`${LESSON}/answers`]: answersOf(marksStored()),
  })
  open()
  await ready()

  expect(icons()).toEqual([atLegend, onRow('hi'), atLegend])
  expect(told(sets()[0])).toEqual([
    en.items.test.view.hintOne,
    'Not correct Right answer: run',
  ])
  expect(told(screen.getByLabelText('hi'))).toEqual([
    'Not correct Right answer: bye',
  ])
  expect(told(sets()[1])).toEqual([en.items.test.view.hintOne])
  expect(told(sets()[2])[1]).toBe('Not correct Right answer: red and blue')
  // the names are unchanged, nothing is invalid and every icon is hidden
  for (const name of ['run', 'table', 'hi', 'bye', 'red', 'dog', 'blue']) {
    const role = ['red', 'dog', 'blue'].includes(name) ? 'checkbox' : 'radio'
    expect(screen.getByRole(role, { name })).toBeTruthy()
  }
  expect(document.querySelector('[aria-invalid]')).toBeNull()
  expect(document.querySelectorAll(ICON)).toHaveLength(3)

  press('run')
  expect(icons()[0]).toEqual(none)
  fireEvent.click(
    within(sets()[0]).getByRole('button', { name: en.items.test.view.clear }),
  )
  expect(icons()[0]).toEqual(atLegend)

  press('red')
  expect(icons()[2]).toEqual(none)
  expect(told(sets()[2])).toEqual([en.items.test.view.hintMany])
  press('red')
  expect(icons()[2]).toEqual(atLegend)
  expect(told(sets()[2])[1]).toBe('Not correct Right answer: red and blue')
})

test('[web-item-test/R6-S10] A question with a server error shows its message and no mark', async () => {
  backend({
    [LESSON]: marksLesson,
    [`${LESSON}/answers`]: answersOf(marksStored()),
    [PUT]: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'answer[1]', code: 'INVALID_FORMAT' },
      ]),
  })
  open()
  await ready()
  fireEvent.click(send())
  await screen.findByText(en.items.test.unitErrors.invalid)

  expect(icons()).toEqual([atLegend, none, atLegend])
  expect(told(sets()[1])).toEqual([
    en.items.test.view.hintOne,
    en.items.test.unitErrors.invalid,
  ])
  expect(told(screen.getByLabelText('hi'))).toEqual([])
})
