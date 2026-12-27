import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import type { ComponentType } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../../App'
import { onCaughtError } from '../../caughtError'
import { setUiLanguage } from '../../i18n'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { waitForFocus } from '../../test-focus'
import { setWide } from '../../test-viewport'
import { AnswerResultItem } from '../../ui/AnswerResultItem'
import { LessonItemView } from '../../ui/LessonItemView'
import { ITEM_TYPES, ItemTypesContext, type MarkedViewProps } from '../registry'
import { reorderEntry, type ReorderContent } from './entry'

// The stored answer and the result of a reorder item on the student's lesson page and on the
// teacher's results page (web-item-reorder R6), over the application registry and a stubbed
// backend, and the marking View alone over checked data the page cannot hold.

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
    [PUT]: () =>
      Response.json({
        itemId: 'i2',
        result: 'wrong',
        submittedAt: '2026-01-01T00:00:00Z',
      }),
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
// The item result line: the visible word outside the rows and the live regions. The hidden
// word of a mark carries the UI language.
const itemLine = (word: string) =>
  screen
    .queryAllByText(word)
    .filter(
      (node) =>
        !node.closest('ol, [role="status"]') && !node.hasAttribute('lang'),
    )
// The answer box of every exercise, a group with the name of its line.
const boxes = (within_: HTMLElement = document.body) =>
  within(within_).getAllByRole('group', { name: /^(Your answer|Ваш ответ)$/ })
const descriptionOf = (node: Element) => {
  const id = node.getAttribute('aria-describedby')
  return id ? document.getElementById(id)!.textContent!.trim() : null
}
// Per box what its mark says, `null` for a box with none: no icon and no description.
const marked = (within_: HTMLElement = document.body) =>
  boxes(within_).map((box) => {
    if (box.querySelector('svg')) return descriptionOf(box)
    if (!box.hasAttribute('aria-invalid')) {
      expect(box.hasAttribute('aria-describedby')).toBe(false)
    }
    return null
  })
const noRightAnswer = () =>
  expect(document.body.textContent).not.toMatch(/Right answer|Правильный ответ/)
const frameStatusOf = (container: HTMLElement) =>
  container.querySelector('form > [role="status"]')!

const OK = 'Correct'
const WRONG_ONE = 'Not correct Right answer: I like green apples'

const View = reorderEntry.View as ComponentType<
  MarkedViewProps<ReorderContent, string[][]>
>
type Checked = {
  answer: unknown
  marks: unknown
  acceptedAnswers: unknown
}
// The View alone, controlled, over the given checked data.
const viewOf = (checked: Checked | undefined, answer: unknown, more = {}) => (
  <View
    content={two}
    lang="en"
    answer={answer as string[][]}
    onAnswer={vi.fn()}
    checked={checked as MarkedViewProps<ReorderContent, string[][]>['checked']}
    {...more}
  />
)
const checkedData = {
  answer: WRONG,
  marks: ['wrong', 'correct'],
  acceptedAnswers: RIGHT,
}

const UIS = [
  { ui: 'en' as const, copy: en },
  { ui: 'ru' as const, copy: ru },
]
const wordsOf = (copy: typeof en | typeof ru) => ({
  ok: copy.studentLesson.result.correct,
  bad: copy.studentLesson.result.wrong,
  right: (answer: string) =>
    copy.items.reorder.result.rightAnswer.replace('{{answer}}', () => answer),
})
const answers = (extra: Record<string, unknown> = {}) => ({
  [`${LESSON}/answers`]: () => Response.json([stored(extra)]),
})

test.each(UIS)(
  '[web-item-reorder/R6-S1] A correct result marks the box of every exercise, with no list ($ui)',
  async ({ ui, copy }) => {
    await setUiLanguage(ui)
    const one: ReorderContent = { mode: 'words', entries: [two.entries[0]!] }
    backend(
      [one],
      answers({
        result: 'correct',
        answer: [RIGHT[0]],
        marks: ['correct'],
        acceptedAnswers: [RIGHT[0]],
      }),
    )
    const { container } = await open()
    const { ok } = wordsOf(copy)

    expect(marked()).toEqual([ok])
    const [box] = boxes()
    expect(box!.className).toMatch(/correct/)
    expect(box!.querySelector('svg')!.closest('[aria-hidden]')).not.toBeNull()
    expect(resultList()).toBeNull()
    expect(
      screen.queryByRole('list', { name: 'Результат по упражнениям' }),
    ).toBeNull()
    noRightAnswer()
    expect(container.querySelectorAll('li button svg')).toHaveLength(0)
    // the visible word is the item result line alone
    expect(itemLine(ok)).toHaveLength(1)
    // no mark is a tab stop: after the View's controls the only stop is "Answer again"
    const stops = Array.from(
      container.querySelectorAll<HTMLElement>(
        'form a, form button:not(:disabled), form [tabindex="0"]',
      ),
    )
    expect(stops).toHaveLength(6)
    expect(stops[5]!.textContent).toBe(copy.studentLesson.restart.item.action)
  },
)

test.each(UIS)(
  '[web-item-reorder/R6-S2] A wrong exercise is marked and followed by the right order ($ui)',
  async ({ ui, copy }) => {
    await setUiLanguage(ui)
    backend([two], answers())
    const { container } = await open()
    const { ok, bad, right } = wordsOf(copy)

    expect(marked()).toEqual([`${bad} ${right('I like green apples')}`, ok])
    const [first, second] = boxes()
    expect(first!.className).toMatch(/wrong/)
    expect(second!.className).toMatch(/correct/)
    expect(resultList()).toBeNull()
    expect(itemLine(bad)).toHaveLength(1)
    // the right order stands after the box, in the content language inside the UI line
    const units = within(container).getByText('I like green apples', {
      selector: 'span[lang="en"]',
    })
    expect(units.parentElement!.getAttribute('lang')).toBe(ui)
    expect(first!.contains(units)).toBe(false)
    expect(
      first!.compareDocumentPosition(units) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  },
)

test('[web-item-reorder/R6-S2] Letters are joined with no space and markup stays literal', async () => {
  const letters: ReorderContent = {
    mode: 'letters',
    entries: [{ units: ['t', 'ch', 'a'] }],
  }
  backend(
    [letters],
    answers({
      answer: [['a', 'ch', 't']],
      marks: ['wrong'],
      acceptedAnswers: [['ch', 'a', 't']],
    }),
  )
  await open()
  expect(marked()).toEqual(['Not correct Right answer: chat'])
  cleanup()

  const units = ['<b>x</b>', '**a**', '$$a$$', '[l](u)']
  backend(
    [{ mode: 'words', entries: [{ units }] }],
    answers({
      answer: [[...units].reverse()],
      marks: ['wrong'],
      acceptedAnswers: [units],
    }),
  )
  const { container } = await open()
  expect(marked()).toEqual([`Not correct Right answer: ${units.join(' ')}`])
  expect(
    container.querySelectorAll('form :is(b, strong, a, .katex, math)'),
  ).toHaveLength(0)
})

test('[web-item-reorder/R6-S2] A stored null entry has an empty line and no mark', async () => {
  backend([two], answers({ answer: [null, RIGHT[1]] }))
  await open()

  await screen.findByText(en.studentLesson.previousResult)
  expect(lines().map(texts)).toEqual([[], RIGHT[1]])
  expect(marked()).toEqual([null, OK])
  noRightAnswer()
})

test.each(UIS)(
  '[web-item-reorder/R6-S3] Each sentence of the right order stands on a line of its own ($ui)',
  async ({ ui, copy }) => {
    await setUiLanguage(ui)
    const right = ['Wash the rice.', 'Add water.', 'Boil it.']
    backend(
      [{ mode: 'sentences', entries: [{ units: right }] }],
      answers({
        answer: [[...right].reverse()],
        marks: ['wrong'],
        acceptedAnswers: [right],
      }),
    )
    await open()
    const words = wordsOf(copy)

    // a space between the spans, so the description never runs two sentences together
    expect(marked()).toEqual([`${words.bad} ${words.right(right.join(' '))}`])
    const id = boxes()[0]!.getAttribute('aria-describedby')!
    const description = document.getElementById(id)!
    const sentences = Array.from(
      description.querySelectorAll('span[class*="sentence"]'),
    )
    expect(sentences.map((node) => node.textContent)).toEqual(right)
    for (const node of sentences) {
      expect(node.querySelector('[lang="en"]')).not.toBeNull()
    }
    expect(description.querySelectorAll('div, ul, ol, li, p')).toHaveLength(0)
  },
)

test('[web-item-reorder/R6-S4] A changed line loses its mark, a restored one gets it back, and a new send replaces the result', async () => {
  // given the wrong result on the page
  const reread = pending()
  let reads = 0
  backend([two], {
    [`${LESSON}/answers`]: () =>
      ++reads === 1
        ? Response.json([stored({ submittedAt: '2025-12-31T00:00:00Z' })])
        : reread.promise,
  })
  const { container } = await open()
  expect(marked()).toEqual([WRONG_ONE, OK])
  const previous = () => screen.queryByText(en.studentLesson.previousResult)
  const live = frameStatusOf(container).textContent

  // when "Start again" is pressed in exercise 1, its mark and right order go at once
  fireEvent.click(startAgain(0))
  expect(marked()).toEqual([null, OK])
  noRightAnswer()
  // no reserved space: nothing stands under the box
  expect(boxes()[0]!.parentElement!.parentElement!.children).toHaveLength(1)
  expect(boxes()[0]!.className).not.toMatch(/correct|wrong/)
  expect(previous()).not.toBeNull()
  place(0, 'apples', 'green', 'like', 'I')
  expect(marked()).toEqual([null, OK])
  // moving focus changes no mark
  within(lines()[1]!).getByRole('button', { name: 'She' }).focus()
  expect(marked()).toEqual([null, OK])

  // and the checked order made again brings them back with no request
  fireEvent.click(startAgain(0))
  place(0, ...WRONG[0]!)
  expect(marked()).toEqual([WRONG_ONE, OK])
  expect(previous()).toBeNull()
  fireEvent.click(within(lines()[0]!).getByRole('button', { name: 'apples' }))
  expect(marked()).toEqual([null, OK])
  place(0, 'apples')
  expect(marked()).toEqual([WRONG_ONE, OK])
  expect(frameStatusOf(container).textContent).toBe(live)
  expect(itemLine('Not correct')).toHaveLength(1)
  expect(send().textContent).toBe('Check')
  expect(send().disabled).toBe(false)
  expect(puts()).toHaveLength(0)

  // then another order: no unit carries a mark, and "Check" sends it
  fireEvent.click(startAgain(0))
  place(0, 'apples', 'green', 'like', 'I')
  for (const button of [...lines(), ...banks()].flatMap((list) =>
    within(list).queryAllByRole('button'),
  )) {
    expect(button.querySelector('svg')).toBeNull()
    expect(button.hasAttribute('aria-invalid')).toBe(false)
    expect(button.getAttribute('class')).not.toMatch(/right|wrong|success/i)
  }
  fireEvent.click(send())
  await waitFor(() => expect(reads).toBe(2))
  expect(body(puts()[0]!)).toEqual({
    answer: [['apples', 'green', 'like', 'I'], RIGHT[1]],
  })
  const busy = container.querySelector('div[aria-busy="true"]')
  expect(busy).not.toBeNull()
  expect(busy!.textContent).toContain('Not correct')
  expect(marked()).toEqual([null, OK])

  // and after the re-read the line and the marks come from it, and the word is announced
  await act(async () => {
    reread.finish(
      Response.json([
        stored({
          submittedAt: '2026-01-01T00:00:00Z',
          result: 'correct',
          answer: [['apples', 'green', 'like', 'I'], RIGHT[1]],
          marks: ['correct', 'correct'],
        }),
      ]),
    )
  })
  await waitFor(() => expect(marked()).toEqual([OK, OK]))
  noRightAnswer()
  expect(itemLine('Correct')).toHaveLength(1)
  expect(container.querySelector('[aria-busy="true"]')).toBeNull()
  expect(frameStatusOf(container).textContent).toBe('Correct')
})

test('[web-item-reorder/R6-S4] Two equal units that changed places give the same order', async () => {
  backend(
    [{ mode: 'words', entries: [{ units: ['a', 'b', 'a'] }] }],
    answers({
      answer: [['a', 'a', 'b']],
      marks: ['wrong'],
      acceptedAnswers: [['a', 'b', 'a']],
    }),
  )
  await open()
  const wrong = ['Not correct Right answer: a b a']
  expect(marked()).toEqual(wrong)

  fireEvent.click(startAgain(0))
  expect(marked()).toEqual([null])
  const unit = (at: number) =>
    within(banks()[0]!).getAllByRole('button', { name: 'a' })[at]!
  // the second "a" first
  fireEvent.click(unit(1))
  fireEvent.click(unit(0))
  place(0, 'b')
  expect(marked()).toEqual(wrong)
})

test('[web-item-reorder/R6-S4] A mark that comes and goes remounts no box or unit and keeps focus', () => {
  const view = render(viewOf(undefined, WRONG))
  const box = boxes()[0]!
  const unit = within(lines()[0]!).getByRole('button', { name: 'green' })
  unit.focus()

  view.rerender(viewOf(checkedData, WRONG))
  expect(marked()).toEqual([WRONG_ONE, OK])
  expect(boxes()[0]).toBe(box)
  expect(within(lines()[0]!).getByRole('button', { name: 'green' })).toBe(unit)
  expect(document.activeElement).toBe(unit)

  view.rerender(viewOf(undefined, WRONG))
  expect(marked()).toEqual([null, null])
  expect(within(lines()[0]!).getByRole('button', { name: 'green' })).toBe(unit)
  expect(document.activeElement).toBe(unit)
})

test.each([
  { name: 'marks null', broken: { marks: null } },
  { name: 'one mark', broken: { marks: ['wrong'] } },
  { name: 'marks not a list', broken: { marks: 'wrong' } },
  { name: 'a mark that is a number', broken: { marks: ['correct', 5] } },
  {
    name: 'three accepted lists',
    broken: { acceptedAnswers: [['a'], ['b'], ['c']] },
  },
  {
    name: 'an accepted list that is a text',
    broken: { acceptedAnswers: [['a'], 'b'] },
  },
  { name: 'one answer', broken: { answer: [WRONG[0]] } },
  { name: 'a null answer', broken: { answer: null } },
  {
    name: 'all null',
    broken: { answer: null, marks: null, acceptedAnswers: null },
  },
])(
  '[web-item-reorder/R6-S5] Data that does not line up draws no row and no mark: $name',
  ({ broken }) => {
    const data = { ...checkedData, ...broken }
    const AnswerResult = reorderEntry.AnswerResult!
    render(
      <AnswerResult
        content={two}
        answer={data.answer as string[][]}
        marks={data.marks as ('correct' | 'wrong')[]}
        acceptedAnswers={data.acceptedAnswers as string[][]}
        lang="en"
      />,
    )
    expect(document.body.textContent).toBe('')
    cleanup()

    render(viewOf(data, data.answer))
    expect(boxes()).toHaveLength(2)
    expect(marked()).toEqual([null, null])
    noRightAnswer()
  },
)

test('[web-item-reorder/R6-S5] An entry that is not a list of texts is not marked, and an empty accepted list gives no right answer', () => {
  render(viewOf({ ...checkedData, answer: [null, 'x'] }, [null, 'x']))
  expect(marked()).toEqual([null, null])
  cleanup()

  render(viewOf({ ...checkedData, acceptedAnswers: [[], RIGHT[1]] }, WRONG))
  expect(marked()).toEqual(['Not correct', OK])
  noRightAnswer()
})

test('[web-item-reorder/R6-S6] A reload restores the lines, the banks and the result', async () => {
  // given the first item answered and the second not
  backend([two, two], answers())
  const { container } = await open()

  const [first, second] = Array.from(
    container.querySelectorAll<HTMLElement>('form'),
  ) as [HTMLElement, HTMLElement]
  expect(lines(first).map(texts)).toEqual(WRONG)
  expect(banks(first).map(texts)).toEqual([[], []])
  for (const button of within(first).getAllByRole('button', {
    name: 'Start again',
  })) {
    expect((button as HTMLButtonElement).disabled).toBe(false)
  }
  expect(itemLine('Not correct')).toHaveLength(1)
  expect(marked(first)).toEqual([WRONG_ONE, OK])
  expect(resultList()).toBeNull()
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
  expect(marked(second)).toEqual([null, null])
  expect(within(second).queryByText('Not correct')).toBeNull()
  expect(puts()).toHaveLength(0)
})

test('[web-item-reorder/R6-S6] With no stored answer the items are empty and have no result; failing answers hold the units and Send', async () => {
  backend([two])
  await open()
  expect(lines().map(texts)).toEqual([[], []])
  expect(banks().map(texts)).toEqual(two.entries.map((e) => e.units))
  expect(resultList()).toBeNull()
  expect(marked()).toEqual([null, null])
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
  expect(marked()).toEqual([null, null])
})

const changed = () =>
  Response.json([
    stored({
      itemChanged: true,
      answer: RIGHT,
      marks: ['correct', 'correct'],
    }),
  ])

test('[web-item-reorder/R6-S7] A reworded unit: the note, the kept units, no mark, and Send finds the entry incomplete', async () => {
  const reworded: ReorderContent = {
    mode: 'words',
    entries: [{ units: ['pears', 'I', 'green', 'like'] }, two.entries[1]!],
  }
  backend([reworded], { [`${LESSON}/answers`]: changed })
  await open()

  const note = screen.getByText(en.studentLesson.itemChanged)
  const status = note.closest('[role="status"]')!
  expect(status).not.toBeNull()
  const [line] = itemLine('Not correct')
  expect(
    status.compareDocumentPosition(line!) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(resultList()).toBeNull()
  expect(marked()).toEqual([null, null])
  noRightAnswer()
  expect(lines().map(texts)).toEqual([['I', 'like', 'green'], RIGHT[1]])
  expect(banks().map(texts)).toEqual([['pears'], []])
  expect(screen.queryByText('Place all the parts.')).toBeNull()

  // when "Check" is pressed, nothing is sent: exercise 1 is marked and focused
  fireEvent.click(send())
  await screen.findByText('Place all the parts.')
  expect(boxes().map((box) => box.getAttribute('aria-invalid'))).toEqual([
    'true',
    null,
  ])
  await waitForFocus(boxes()[0]!)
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
  '[web-item-reorder/R6-S7] A changed item with $name shows the note, the kept orders and no mark',
  async ({ content, held }) => {
    backend([content as unknown as ReorderContent], {
      [`${LESSON}/answers`]: changed,
    })
    await open()

    expect(screen.getByText(en.studentLesson.itemChanged)).toBeTruthy()
    expect(resultList()).toBeNull()
    expect(marked()).toEqual(held.map(() => null))
    noRightAnswer()
    expect(lines().map(texts)).toEqual(held)
  },
)

test('[web-item-reorder/R6-S10] An exercise with an error from the check shows no mark', async () => {
  backend([two], answers())
  await open()

  fireEvent.click(within(lines()[0]!).getByRole('button', { name: 'apples' }))
  fireEvent.click(send())
  await screen.findByText('Place all the parts.')

  const [first] = boxes()
  expect(first!.getAttribute('aria-invalid')).toBe('true')
  expect(descriptionOf(first!)).toBe('Place all the parts.')
  expect(first!.className).not.toMatch(/correct|wrong/)
  expect(first!.querySelector('svg')).toBeNull()
  noRightAnswer()
  expect(marked()[1]).toBe(OK)
  await waitForFocus(first!)
})

test('[web-item-reorder/R6-S10] An exercise with a 400 shows no mark, and gets it back when restored', async () => {
  backend([two], {
    ...answers(),
    [PUT]: () =>
      new Response(
        JSON.stringify({
          status: 400,
          code: 'VALIDATION_FAILED',
          errors: [{ field: 'answer[0]', code: 'INVALID_FORMAT' }],
        }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/problem+json' },
        },
      ),
  })
  await open()

  fireEvent.click(send())
  await waitFor(() =>
    expect(boxes()[0]!.getAttribute('aria-invalid')).toBe('true'),
  )
  expect(boxes()[0]!.querySelector('svg')).toBeNull()
  noRightAnswer()
  expect(marked()[1]).toBe(OK)

  fireEvent.click(within(lines()[0]!).getByRole('button', { name: 'apples' }))
  expect(boxes()[0]!.hasAttribute('aria-invalid')).toBe(false)
  expect(marked()).toEqual([null, OK])
  place(0, 'apples')
  expect(marked()).toEqual([WRONG_ONE, OK])
})

test.each(UIS.map((run) => ({ ...run, lang: run.ui === 'en' ? 'ru' : 'en' })))(
  '[web-item-reorder/R6-S11] A marked box has its name and a description, and the result is said once ($ui)',
  async ({ ui, copy, lang }) => {
    await setUiLanguage(ui)
    // "Check" sends the stored value again, so the save keeps its time.
    backend([two], {
      ...answers({ submittedAt: '2026-01-01T00:00:00Z' }),
      'student/courses': () =>
        Response.json([
          {
            id: '11',
            title: 'B1',
            instructionLanguage: ui,
            targetLanguage: lang,
          },
        ]),
    })
    const { container } = await open()
    const { ok, bad, right } = wordsOf(copy)
    const form = container.querySelector('form')!

    const groups = within(form).getAllByRole('group', {
      name: copy.items.reorder.view.answerName,
    })
    expect(groups.map(descriptionOf)).toEqual([
      `${bad} ${right('I like green apples')}`,
      ok,
    ])
    // the unit buttons are named by their texts and described by nothing
    for (const button of Array.from(form.querySelectorAll('li button'))) {
      expect(button.hasAttribute('aria-label')).toBe(false)
      expect(button.hasAttribute('aria-describedby')).toBe(false)
    }
    const description = document.getElementById(
      groups[0]!.getAttribute('aria-describedby')!,
    )!
    expect(description.firstElementChild!.getAttribute('lang')).toBe(ui)
    const units = within(description).getByText('I like green apples', {
      selector: 'span',
    })
    expect(units.getAttribute('lang')).toBe(lang)
    expect(units.parentElement!.getAttribute('lang')).toBe(ui)
    for (const icon of Array.from(form.querySelectorAll('svg'))) {
      expect(icon.closest('[aria-hidden="true"]')).not.toBeNull()
    }
    expect(
      form.querySelectorAll('[aria-invalid], [role="alert"]'),
    ).toHaveLength(0)
    // the only live regions are the View's and the frame's, no box is a tab stop
    expect(form.querySelectorAll('[role="status"], [aria-live]')).toHaveLength(
      2,
    )
    expect(groups.map((box) => box.getAttribute('tabindex'))).toEqual([
      '-1',
      '-1',
    ])

    const frameStatus = frameStatusOf(container)
    const viewStatus = form.querySelector('div [role="status"]')!
    const written: string[] = []
    const observer = new MutationObserver(() => {
      if (frameStatus.textContent) written.push(frameStatus.textContent)
    })
    observer.observe(frameStatus, {
      childList: true,
      characterData: true,
      subtree: true,
    })
    const check = within(form).getByRole('button', {
      name: copy.studentLesson.check,
    })
    check.focus()
    fireEvent.click(check)
    await waitFor(() => expect(frameStatus.textContent).toBe(bad))
    await act(async () => {})
    observer.disconnect()
    expect(written).toEqual([bad])
    expect(viewStatus.textContent).toBe('')
    await waitForFocus(check)
  },
)

test('[web-item-reorder/R6-S12] A send in flight keeps the marks, also beside the banner of a 500', async () => {
  const held = pending()
  backend([two], { ...answers(), [PUT]: () => held.promise })
  await open()
  const disabled = () =>
    [...lines(), ...banks()]
      .flatMap((list) => within(list).queryAllByRole('button'))
      .concat(screen.getAllByRole('button', { name: 'Start again' }))
      .every((button) => (button as HTMLButtonElement).disabled)

  fireEvent.click(send())
  await waitFor(() => expect(disabled()).toBe(true))
  expect(marked()).toEqual([WRONG_ONE, OK])
  await act(async () => held.finish(problem(500, 'INTERNAL_ERROR')))
  await screen.findByText(en.studentLesson.sendFailed)
  expect(marked()).toEqual([WRONG_ONE, OK])
})

test('[web-item-reorder/R6-S12] A locked item keeps the marks', async () => {
  backend([two], answers({ locked: true }))
  await open()

  for (const button of lines().flatMap((list) =>
    within(list).getAllByRole('button'),
  )) {
    expect((button as HTMLButtonElement).disabled).toBe(true)
  }
  expect(marked()).toEqual([WRONG_ONE, OK])
})

test('[web-item-reorder/R6-S12] A disabled View, as after the end of a live session, keeps the marks', () => {
  render(viewOf(checkedData, WRONG, { disabled: true }))

  for (const button of lines().flatMap((list) =>
    within(list).getAllByRole('button'),
  )) {
    expect((button as HTMLButtonElement).disabled).toBe(true)
  }
  expect(marked()).toEqual([WRONG_ONE, OK])
})

test('[web-item-reorder/R6-S13] A held-back result marks nothing', async () => {
  backend([two], answers({ marks: null, acceptedAnswers: null }))
  await open()

  expect(itemLine('Not correct')).toHaveLength(1)
  expect(marked()).toEqual([null, null])
  noRightAnswer()
})

test('[web-item-reorder/R6-S13] A partial result marks nothing, and Try again brings the marks', async () => {
  let reads = 0
  backend([two], {
    [`${LESSON}/answers`]: () =>
      ++reads === 2
        ? problem(500, 'INTERNAL_ERROR')
        : Response.json([stored()]),
  })
  await open()
  expect(marked()).toEqual([WRONG_ONE, OK])

  fireEvent.click(send())
  await screen.findByText(en.studentLesson.resultLoadFailed)
  expect(marked()).toEqual([null, null])
  noRightAnswer()
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  await waitFor(() => expect(marked()).toEqual([WRONG_ONE, OK]))
})

test('[web-item-reorder/R6-S13] A removed and a restarted answer mark nothing', async () => {
  let reads = 0
  backend([two], {
    [`${LESSON}/answers`]: () => Response.json(++reads === 1 ? [stored()] : []),
  })
  await open()
  expect(marked()).toEqual([WRONG_ONE, OK])
  fireEvent.click(send())
  await waitFor(() => expect(itemLine('Not correct')).toHaveLength(0))
  expect(marked()).toEqual([null, null])
  cleanup()

  backend([two], {
    ...answers(),
    [PUT]: () => new Response(null, { status: 204 }),
  })
  await open()
  expect(marked()).toEqual([WRONG_ONE, OK])
  fireEvent.click(screen.getByRole('button', { name: /^Answer again/ }))
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Answer again',
    }),
  )
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(marked()).toEqual([null, null])
  expect(itemLine('Not correct')).toHaveLength(0)
  noRightAnswer()
})

test('[web-item-reorder/R6-S15] The previews and the teacher results page mark no exercise', () => {
  const payload = {
    mode: 'words' as const,
    entries: RIGHT.map((units) => ({ units })),
  }
  const preview = render(
    <ItemTypesContext value={ITEM_TYPES}>
      <LessonItemView
        itemId="i2"
        type="reorder"
        title={null}
        lang="en"
        source={{ payload }}
      />
    </ItemTypesContext>,
  )
  expect(banks()).toHaveLength(2)
  expect(preview.container.querySelectorAll('svg')).toHaveLength(0)
  expect(preview.container.textContent).not.toMatch(/Correct|Right answer/)
  expect(resultList()).toBeNull()
  cleanup()

  render(
    <ItemTypesContext value={ITEM_TYPES}>
      <AnswerResultItem
        type="reorder"
        title={null}
        payload={payload}
        result="wrong"
        lang="en"
        {...checkedData}
      />
    </ItemTypesContext>,
  )
  expect(screen.queryAllByRole('button')).toHaveLength(0)
  expect(screen.queryAllByRole('group')).toHaveLength(0)
  expect(resultList()!.children).toHaveLength(2)
})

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
