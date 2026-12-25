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
import { waitForFocus } from '../../test-focus'
import { setWide } from '../../test-viewport'
import { ITEM_TYPES, ItemTypesContext } from '../registry'
import type { ReorderContent } from './entry'

// The stored answer and the result of a reorder item on the student's lesson page and on the
// teacher's results page (web-item-reorder R6-S1, R6-S4 and R6-S6 to R6-S8), over the
// application registry and a stubbed backend.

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

const two: ReorderContent = {
  mode: 'words',
  entries: [
    { units: ['apples', 'I', 'green', 'like'] },
    { units: ['books', 'She', 'reads'] },
  ],
}
const RIGHT = [
  ['I', 'like', 'green', 'apples'],
  ['She', 'reads', 'books'],
]
const WRONG = [['I', 'green', 'like', 'apples'], RIGHT[1]!]

function pending() {
  let finish!: (response: Response) => void
  const promise = new Promise<Response>((resolve) => {
    finish = resolve
  })
  return { promise, finish }
}

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

type Handler = () => Response | Promise<Response>

function serve(routes: Record<string, Handler>) {
  fetchMock.mockImplementation((url: string) => {
    const handler = routes[String(url).replace('/api/', '').split('?')[0]!]
    return Promise.resolve(
      handler ? handler() : problem(401, 'UNAUTHENTICATED'),
    )
  })
}

const user = (role: string) => () =>
  Response.json({
    id: '1',
    name: 'Sam Student',
    email: 's@example.com',
    role,
    timeZone: 'UTC',
    nativeLanguage: 'en',
  })
const languages = () => Response.json([{ code: 'en', content: false }])

const stored = (extra: Record<string, unknown> = {}) => ({
  itemId: 'i2',
  result: 'wrong',
  answer: WRONG,
  marks: ['wrong', 'correct'],
  acceptedAnswers: RIGHT,
  itemChanged: false,
  ...extra,
})

// The student's lesson of one or more reorder items (ids `i2`, `i3`, …).
function backend(
  contents: ReorderContent[],
  extra: Record<string, Handler> = {},
) {
  serve({
    me: user('STUDENT'),
    languages,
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
            items: contents.map((content, at) => ({
              id: `i${at + 2}`,
              type: 'reorder',
              title: null,
              content,
            })),
          },
        ],
      }),
    [`${LESSON}/answers`]: () => Response.json([]),
    [PUT]: () => Response.json({ itemId: 'i2', result: 'wrong' }),
    ...extra,
  })
}

async function open() {
  const view = render(
    <ItemTypesContext value={ITEM_TYPES}>
      <MemoryRouter initialEntries={['/student/courses/11/lessons/5']}>
        <App />
      </MemoryRouter>
    </ItemTypesContext>,
    { onCaughtError },
  )
  // A right answer has no "Check" (web-student-content R4-S21): wait for the part.
  await screen.findByText('Warm-up')
  await act(async () => {})
  return view
}

const lines = (within_: HTMLElement = document.body) =>
  within(within_).getAllByRole('list', { name: 'Your answer' })
const banks = (within_: HTMLElement = document.body) =>
  within(within_).getAllByRole('list', { name: /to choose from$/ })
const texts = (list: HTMLElement) =>
  within(list)
    .queryAllByRole('button')
    .map((button) => button.textContent)
const place = (at: number, ...names: string[]) => {
  for (const name of names) {
    fireEvent.click(within(banks()[at]!).getByRole('button', { name }))
  }
}
const startAgain = (at: number) =>
  screen.getAllByRole('button', { name: 'Start again' })[
    at
  ] as HTMLButtonElement
const send = () =>
  screen.getByRole('button', {
    name: /^(Check|Checking…)$/,
  }) as HTMLButtonElement
const puts = () =>
  fetchMock.mock.calls.filter(
    (call) => (call[1] as RequestInit | undefined)?.method === 'PUT',
  )
const body = (call: unknown[]) =>
  JSON.parse((call[1] as RequestInit).body as string)
const resultList = (name = 'Result per exercise') =>
  screen.queryByRole('list', { name })
const resultRows = () =>
  Array.from(resultList()?.children ?? []).map((row) => row.textContent)
// The item result line: the visible word outside the rows and the live regions.
const itemLine = (word: string) =>
  screen
    .getAllByText(word)
    .filter((node) => !node.closest('ol, [role="status"]'))

test.each([
  { ui: 'en', name: 'Result per exercise', ok: 'Correct', send: 'Check' },
  {
    ui: 'ru',
    name: 'Результат по упражнениям',
    ok: 'Верно',
    send: 'Проверить',
  },
])(
  '[web-item-reorder/R6-S1] The page shows the item result once and the rows under it, UI language $ui',
  async ({ ui, name, ok }) => {
    await setUiLanguage(ui)
    backend([two], {
      [`${LESSON}/answers`]: () =>
        Response.json([
          stored({
            result: 'correct',
            answer: RIGHT,
            marks: ['correct', 'correct'],
          }),
        ]),
    })
    const { container } = await open()

    const form = container.querySelector('form')!
    const list = within(form).getByRole('list', { name })
    expect(list.children).toHaveLength(2)
    expect(itemLine(ok)).toHaveLength(1)
    expect(
      itemLine(ok)[0]!.compareDocumentPosition(list) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(list.querySelector('span[lang="en"]')).not.toBeNull()
    expect(list.querySelectorAll('button, [tabindex]')).toHaveLength(0)
  },
)

test('[web-item-reorder/R6-S4] After a result the lines stay editable, and a new send replaces the rows', async () => {
  // given the wrong result on the page
  const reread = pending()
  let reads = 0
  backend([two], {
    [`${LESSON}/answers`]: () =>
      ++reads === 1 ? Response.json([stored()]) : reread.promise,
  })
  const { container } = await open()
  const before = resultRows()
  expect(before).toEqual([
    'Not correctExercise 1Your answer: I green like applesRight answer: I like green apples',
    'CorrectExercise 2Your answer: She reads books',
  ])

  // when the order of exercise 1 is made anew without sending
  fireEvent.click(startAgain(0))
  place(0, 'apples', 'green', 'like', 'I')

  // then the rows, the marks and the item line stand, no unit carries a mark
  expect(resultRows()).toEqual(before)
  expect(itemLine('Not correct')).toHaveLength(1)
  for (const button of [...lines(), ...banks()].flatMap((list) =>
    within(list).queryAllByRole('button'),
  )) {
    expect(button.querySelector('svg')).toBeNull()
    expect(button.hasAttribute('aria-invalid')).toBe(false)
    expect(button.getAttribute('class')).not.toMatch(/right|wrong|success/i)
  }
  expect(send().textContent).toBe('Check')
  expect(send().disabled).toBe(false)
  expect(puts()).toHaveLength(0)

  // and "Check" sends the new order, the old block staying busy while held
  fireEvent.click(send())
  await waitFor(() => expect(reads).toBe(2))
  expect(body(puts()[0]!)).toEqual({
    answer: [['apples', 'green', 'like', 'I'], RIGHT[1]],
  })
  const busy = container.querySelector('[aria-busy="true"] ol')
  expect(busy).not.toBeNull()
  expect(resultRows()).toEqual(before)

  // and after the re-read the line and the rows are replaced together and announced
  await act(async () => {
    reread.finish(
      Response.json([
        stored({
          result: 'correct',
          answer: RIGHT,
          marks: ['correct', 'correct'],
        }),
      ]),
    )
  })
  await waitFor(() =>
    expect(resultRows()).toEqual([
      'CorrectExercise 1Your answer: I like green apples',
      'CorrectExercise 2Your answer: She reads books',
    ]),
  )
  expect(itemLine('Correct')).toHaveLength(1)
  expect(container.querySelector('[aria-busy="true"]')).toBeNull()
  expect(screen.getAllByRole('status').map((s) => s.textContent)).toContain(
    'Correct',
  )
})

test('[web-item-reorder/R6-S6] A reload restores the lines, the banks and the result', async () => {
  // given the first item answered and the second not
  backend([two, two], {
    [`${LESSON}/answers`]: () =>
      Response.json([
        stored({
          result: 'correct',
          answer: RIGHT,
          marks: ['correct', 'correct'],
        }),
      ]),
  })
  const { container } = await open()

  const [first, second] = Array.from(
    container.querySelectorAll<HTMLElement>('form'),
  ) as [HTMLElement, HTMLElement]
  expect(lines(first).map(texts)).toEqual(RIGHT)
  expect(banks(first).map(texts)).toEqual([[], []])
  for (const button of within(first).getAllByRole('button', {
    name: 'Start again',
  })) {
    expect((button as HTMLButtonElement).disabled).toBe(false)
  }
  expect(
    within(first).getByRole('list', { name: 'Result per exercise' }),
  ).toBeTruthy()
  expect(first.querySelectorAll('[aria-invalid]')).toHaveLength(0)
  expect(screen.queryByText('Place all the parts.')).toBeNull()
  expect(
    screen
      .getAllByRole('status')
      .map((s) => s.textContent)
      .filter((text) => text !== ''),
  ).toEqual([])
  // the other item has empty lines, full banks in the received order and no result
  expect(lines(second).map(texts)).toEqual([[], []])
  expect(banks(second).map(texts)).toEqual(two.entries.map((e) => e.units))
  expect(
    within(second).queryByRole('list', { name: 'Result per exercise' }),
  ).toBeNull()
  expect(puts()).toHaveLength(0)
})

test('[web-item-reorder/R6-S6] With no stored answer the items are empty and have no result; failing answers hold the units and Send', async () => {
  backend([two])
  await open()
  expect(lines().map(texts)).toEqual([[], []])
  expect(banks().map(texts)).toEqual(two.entries.map((e) => e.units))
  expect(resultList()).toBeNull()
  cleanup()

  backend([two], {
    [`${LESSON}/answers`]: () => problem(500, 'INTERNAL_ERROR'),
  })
  await open()
  await screen.findByText(en.studentLesson.answersFailed)
  for (const list of banks()) {
    for (const button of within(list).getAllByRole('button')) {
      expect((button as HTMLButtonElement).disabled).toBe(true)
    }
  }
  expect(send().disabled).toBe(true)
  expect(resultList()).toBeNull()
})

const changed = () =>
  Response.json([
    stored({
      itemChanged: true,
      answer: RIGHT,
      marks: ['correct', 'correct'],
    }),
  ])

test('[web-item-reorder/R6-S7] A reworded unit: the note, the kept units, no rows, and Send finds the entry incomplete', async () => {
  const reworded: ReorderContent = {
    mode: 'words',
    entries: [{ units: ['pears', 'I', 'green', 'like'] }, two.entries[1]!],
  }
  backend([reworded], { [`${LESSON}/answers`]: changed })
  const { container } = await open()

  const note = screen.getByText(en.studentLesson.itemChanged)
  const status = note.closest('[role="status"]')!
  expect(status).not.toBeNull()
  const line = within(container.querySelector('form')!)
    .getAllByText('Not correct')
    .find((node) => !node.closest('ol'))!
  expect(
    status.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(resultList()).toBeNull()
  expect(lines().map(texts)).toEqual([['I', 'like', 'green'], RIGHT[1]])
  expect(banks().map(texts)).toEqual([['pears'], []])
  expect(screen.queryByText('Place all the parts.')).toBeNull()

  // when "Check" is pressed, nothing is sent: exercise 1 is marked and focused
  fireEvent.click(send())
  await screen.findByText('Place all the parts.')
  const boxes = screen.getAllByRole('group', { name: 'Your answer' })
  expect(boxes.map((box) => box.getAttribute('aria-invalid'))).toEqual([
    'true',
    null,
  ])
  await waitForFocus(boxes[0]!)
  expect(puts()).toHaveLength(0)
})

test.each([
  {
    name: 'the second entry removed',
    content: { mode: 'words', entries: [two.entries[0]!] },
    held: [RIGHT[0]],
  },
  {
    name: 'a third entry added',
    content: {
      mode: 'words',
      entries: [...two.entries, { units: ['went', 'we'] }],
    },
    held: [...RIGHT, []],
  },
] as const)(
  '[web-item-reorder/R6-S7] A changed item with $name shows the note, the kept orders and no rows',
  async ({ content, held }) => {
    backend([content as unknown as ReorderContent], {
      [`${LESSON}/answers`]: changed,
    })
    await open()

    expect(screen.getByText(en.studentLesson.itemChanged)).toBeTruthy()
    expect(resultList()).toBeNull()
    expect(lines().map(texts)).toEqual(held)
  },
)

const ADDRESS = '/teacher/courses/c1/students/s1/lessons/l1'

test.each([
  { run: 'the course language en', failed: false },
  { run: 'no content language', failed: true },
])(
  '[web-item-reorder/R6-S8] The teacher results page shows the same rows, $run',
  async ({ failed }) => {
    serve({
      me: user('TEACHER'),
      languages,
      'teacher/courses/c1': () =>
        failed
          ? problem(500, 'INTERNAL_ERROR')
          : Response.json({
              id: 'c1',
              title: 'English B1',
              instructionLanguage: 'ru',
              targetLanguage: 'en',
            }),
      'teacher/courses/c1/students/s1/lessons/l1/answers': () =>
        Response.json([
          {
            ...stored({ answer: [null, RIGHT[1]], itemChanged: true }),
            submittedAt: '2026-12-02T10:00:00Z',
            checkedAt: null,
            comment: null,
            commentedAt: null,
            previous: null,
            item: {
              type: 'reorder',
              title: null,
              payload: {
                mode: 'words',
                entries: [
                  { units: RIGHT[0], hint: 'Say what Anna likes' },
                  { units: RIGHT[1] },
                ],
              },
            },
          },
        ]),
      'teacher/courses/c1/students/s1/answers/unchecked': () =>
        Response.json([]),
    })
    setWide(true)
    render(
      <MemoryRouter initialEntries={[ADDRESS]}>
        <App />
      </MemoryRouter>,
      { onCaughtError },
    )

    await screen.findByRole('heading', { level: 2, name: 'Ordering' })
    await waitFor(() => expect(resultList()).not.toBeNull())
    expect(itemLine('Not correct')).toHaveLength(1)
    expect(resultRows()).toEqual([
      'Not correctExercise 1Right answer: I like green apples',
      'CorrectExercise 2Your answer: She reads books',
    ])
    const list = resultList()!
    const marked = Array.from(list.querySelectorAll('[lang]'))
    if (failed) expect(marked).toHaveLength(0)
    else {
      expect(marked.map((node) => node.getAttribute('lang'))).toEqual([
        'en',
        'en',
      ])
    }
    expect(screen.queryByText('Say what Anna likes')).toBeNull()
    expect(list.querySelectorAll('ul, ol')).toHaveLength(0)
    expect(screen.queryByText(en.studentLesson.itemChanged)).toBeNull()
  },
)
