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
import { setWide } from '../../test-viewport'
import { AnswerResultItem } from '../../ui/AnswerResultItem'
import { LessonItemView } from '../../ui/LessonItemView'
import { ITEM_TYPES, ItemTypesContext, type MarkedViewProps } from '../registry'
import { sortEntry, type SortContent } from './entry'

// The student's lesson page showing the stored answer of a sort item with its placed words
// marked (web-item-sort R6, the page parts), over the application registry and a stubbed backend,
// and the marking View alone over checked data the page cannot hold.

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
  titles: ['Animals', 'Fruit'],
  words: ['pear', 'cat', 'apple', 'dog'],
}

const lesson =
  (...contents: unknown[]) =>
  () =>
    Response.json({
      id: '5',
      title: 'Greetings',
      parts: [
        {
          id: 'p1',
          title: 'Warm-up',
          items: contents.map((item, at) => ({
            id: `i${at + 2}`,
            type: 'sort',
            title: null,
            content: item,
          })),
        },
      ],
    })

const stored = (extra: Record<string, unknown> = {}) => ({
  itemId: 'i2',
  result: 'wrong',
  answer: [
    ['cat', 'apple'],
    ['dog', 'pear'],
  ],
  marks: ['correct', 'wrong', 'wrong', 'correct'],
  acceptedAnswers: [['Animals'], ['Fruit'], ['Animals'], ['Fruit']],
  itemChanged: false,
  ...extra,
})
const answers =
  (...entries: unknown[]) =>
  () =>
    Response.json(entries)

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
            items: [
              { id: 'i2', type: 'sort', title: null, content },
              { id: 'i3', type: 'sort', title: null, content },
            ],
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

// The first item of the page is the one every test works on.
const form = () => document.querySelector('form')!
const bankButtons = () =>
  Array.from(
    form().querySelectorAll<HTMLButtonElement>('ul[aria-label] button'),
  )
const columns = () =>
  Array.from(form().querySelectorAll<HTMLElement>('[role="group"]'))
const targets = () =>
  columns().map((group) => group.querySelector<HTMLButtonElement>('button')!)
const placed = (column: number) =>
  Array.from(
    columns()[column].querySelectorAll<HTMLButtonElement>('li button'),
  ).map((button) => button.textContent)
const word = (text: string) =>
  Array.from(form().querySelectorAll<HTMLButtonElement>('li button')).find(
    (button) => button.textContent === text,
  )!
const send = () =>
  Array.from(form().querySelectorAll('button')).find(
    (button) => button.type === 'submit',
  )!
const calls = (method: string) =>
  fetchMock.mock.calls.filter(
    (call) =>
      ((call[1] as RequestInit | undefined)?.method ?? 'GET') === method,
  )
const press = (button: HTMLButtonElement) => {
  act(() => button.focus())
  fireEvent.click(button)
}
const place = (text: string, column: number) => {
  press(word(text))
  press(targets()[column])
}
async function ready() {
  await waitFor(() => expect(columns()).toHaveLength(2))
  await act(async () => {})
}

const bank = () => bankButtons().map((button) => button.textContent)
const descriptionOf = (node: Element) => {
  const id = node.getAttribute('aria-describedby')
  return id ? document.getElementById(id)!.textContent!.trim() : null
}
const wordButtons = (root: ParentNode = form()) =>
  Array.from(root.querySelectorAll<HTMLButtonElement>('li button'))
// Each word that shows a mark, with what the mark says. A word without one names no
// description, unless it has an error.
const marked = (root: ParentNode = form()) =>
  wordButtons(root).flatMap((button) => {
    if (button.querySelector('svg')) {
      return [[button.textContent, descriptionOf(button)]]
    }
    if (!button.hasAttribute('aria-invalid')) {
      expect(button.hasAttribute('aria-describedby')).toBe(false)
    }
    return []
  })
// The frame's live region, not the View's.
const frameStatus = () => form().querySelector(':scope > [role="status"]')!
const announced = () => frameStatus().textContent
const resultWords = (word: string) =>
  Array.from(form().querySelectorAll('p')).filter(
    (node) => node.textContent === word,
  )
const noList = () => expect(form().querySelector('ol')).toBeNull()
const noRightAnswer = () =>
  expect(document.body.textContent).not.toMatch(/Right answer|Правильный ответ/)
const startAgain = () =>
  Array.from(form().querySelectorAll('button')).find(
    (button) => button.textContent === 'Start again',
  )!

const OK = 'Correct'
const BAD = 'Not correct'
const wrong = (title: string) => `${BAD} Right answer: ${title}`
// What the marks of `stored()` say, in the order of the page.
const STORED_MARKS = [
  ['cat', OK],
  ['apple', wrong('Fruit')],
  ['dog', wrong('Animals')],
  ['pear', OK],
]

const UIS = [
  { ui: 'en' as const, other: 'ru', copy: en },
  { ui: 'ru' as const, other: 'en', copy: ru },
]
const wordsOf = (copy: typeof en | typeof ru) => ({
  ok: copy.studentLesson.result.correct,
  bad: copy.studentLesson.result.wrong,
  right: (answer: string) =>
    copy.items.sort.result.rightAnswer.replace('{{answer}}', () => answer),
})
const one = (extra: Record<string, unknown> = {}) => ({
  [`${LESSON}/answers`]: answers(stored(extra)),
})

test.each(UIS)(
  '[web-item-sort/R6-S1] A correct result marks every placed word, with no list ($ui)',
  async ({ ui, copy }) => {
    await setUiLanguage(ui)
    backend(
      one({
        result: 'correct',
        answer: [
          ['cat', 'dog'],
          ['apple', 'pear'],
        ],
        marks: ['correct', 'correct', 'correct', 'correct'],
        acceptedAnswers: [['Animals'], ['Animals'], ['Fruit'], ['Fruit']],
      }),
    )
    open()
    await ready()
    const { ok } = wordsOf(copy)

    expect(marked()).toEqual([
      ['cat', ok],
      ['dog', ok],
      ['apple', ok],
      ['pear', ok],
    ])
    for (const button of wordButtons()) {
      expect(button.className).toMatch(/correct/)
      expect(
        button.querySelector('svg')!.closest('[aria-hidden]'),
      ).not.toBeNull()
    }
    noList()
    noRightAnswer()
    // no column is marked and the counts are unchanged
    for (const column of columns()) {
      expect(column.hasAttribute('aria-invalid')).toBe(false)
      expect(column.querySelectorAll('svg')).toHaveLength(2)
      expect(column.textContent).toMatch(ui === 'ru' ? /2\sслова/ : /2\swords/)
    }
    // the visible word is the item result line alone
    expect(resultWords(ok)).toHaveLength(1)
    // after the View's controls the only stop is "Answer again"
    const stops = Array.from(
      form().querySelectorAll<HTMLElement>(
        'a, button:not(:disabled), [tabindex="0"]',
      ),
    )
    expect(stops).toHaveLength(6)
    expect(stops[5]!.textContent).toBe(copy.studentLesson.restart.item.action)
  },
)

test.each(UIS)(
  '[web-item-sort/R6-S2] A wrong word is marked and followed by the right column ($ui)',
  async ({ ui, copy }) => {
    await setUiLanguage(ui)
    backend(one())
    open()
    await ready()
    const { ok, bad, right } = wordsOf(copy)

    expect(marked()).toEqual([
      ['cat', ok],
      ['apple', `${bad} ${right('Fruit')}`],
      ['dog', `${bad} ${right('Animals')}`],
      ['pear', ok],
    ])
    expect(word('cat').className).toMatch(/correct/)
    expect(word('apple').className).toMatch(/wrong/)
    noList()
    expect(resultWords(bad)).toHaveLength(1)
    // the line stands after the button, in the column, the title in the content language
    const entry = word('apple').parentElement!
    const title = within(entry).getByText('Fruit', {
      selector: 'span[lang="en"]',
    })
    expect(word('apple').contains(title)).toBe(false)
    expect(title.parentElement!.getAttribute('lang')).toBe(ui)
    expect(columns()[0].contains(title)).toBe(true)
  },
)

test('[web-item-sort/R6-S2] A word and a title with markup stay literal text', async () => {
  const markup = '<b>y</b> $$z$$'
  backend({
    [LESSON]: lesson({
      titles: ['', markup],
      words: ['pear', '<b>x</b>', 'apple', 'dog'],
    }),
    ...one({
      answer: [
        ['<b>x</b>', 'apple'],
        ['dog', 'pear'],
      ],
      marks: ['correct', 'wrong', 'correct', 'correct'],
      acceptedAnswers: [[''], [markup], [markup], [markup]],
    }),
  })
  open()
  await ready()

  expect(marked()).toEqual([
    ['<b>x</b>', OK],
    ['apple', wrong(markup)],
    ['dog', OK],
    ['pear', OK],
  ])
  expect(form().querySelector('b, strong, .katex, math')).toBeNull()
})

test('[web-item-sort/R6-S3] A partly placed stored answer marks the placed words only', async () => {
  backend(
    one({
      answer: [null, ['apple']],
      marks: ['correct'],
      acceptedAnswers: [['Fruit']],
    }),
  )
  open()
  await ready()
  expect(placed(1)).toEqual(['apple'])
  expect(placed(0)).toEqual([])
  expect(bank()).toEqual(['pear', 'cat', 'dog'])
  expect(resultWords(BAD)).toHaveLength(1)
  expect(marked()).toEqual([['apple', OK]])
  noList()
  cleanup()

  backend(one({ answer: [[], []], marks: [], acceptedAnswers: [] }))
  open()
  await ready()
  expect(bank()).toEqual(content.words)
  expect(resultWords(BAD)).toHaveLength(1)
  expect(marked()).toEqual([])
  noList()
})

test('[web-item-sort/R6-S4] A moved word loses its mark, a returned one gets it back, and a new send replaces the marks', async () => {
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
              answer: [
                ['cat', 'dog'],
                ['pear', 'apple'],
              ],
              marks: ['correct', 'correct', 'correct', 'correct'],
              acceptedAnswers: [['Animals'], ['Animals'], ['Fruit'], ['Fruit']],
            }),
      ])
    },
    [PUT]: () => held.promise,
  })
  open()
  await ready()
  expect(marked()).toEqual(STORED_MARKS)
  const [apple, pear] = [word('apple'), word('pear')]
  const previous = () => screen.queryByText(en.studentLesson.previousResult)

  // "cat" goes back: "apple", now first in its column, keeps its own mark
  press(word('cat'))
  expect(marked()).toEqual([
    ['apple', wrong('Fruit')],
    ['dog', wrong('Animals')],
    ['pear', OK],
  ])
  // the mark came and went without a remount of the other words
  expect(word('apple')).toBe(apple)
  expect(word('pear')).toBe(pear)
  expect(document.activeElement).toBe(apple)

  // "apple" in the bank and then in the other column has none
  press(word('apple'))
  const rest = [
    ['dog', wrong('Animals')],
    ['pear', OK],
  ]
  expect(marked()).toEqual(rest)
  noRightAnswerFor('Fruit')
  place('apple', 1)
  expect(placed(1)).toEqual(['dog', 'pear', 'apple'])
  expect(marked()).toEqual(rest)

  // back in its checked column it has its mark again
  press(word('apple'))
  place('apple', 0)
  expect(marked()).toEqual([['apple', wrong('Fruit')], ...rest])

  // "cat" behind "apple": all four marks, while the order still differs
  place('cat', 0)
  expect(placed(0)).toEqual(['apple', 'cat'])
  expect(marked()).toEqual([['apple', wrong('Fruit')], ['cat', OK], ...rest])
  expect(previous()).not.toBeNull()

  press(word('apple'))
  press(word('dog'))
  place('apple', 1)
  place('dog', 0)
  expect(resultWords(BAD)).toHaveLength(1)
  expect(announced()).toBe('')
  expect(send().textContent).toBe('Check')
  expect(send().disabled).toBe(false)

  press(send())
  await waitFor(() => expect(calls('PUT')).toHaveLength(1))
  expect(
    JSON.parse((calls('PUT')[0][1] as RequestInit).body as string),
  ).toEqual({
    answer: [
      ['cat', 'dog'],
      ['pear', 'apple'],
    ],
  })
  expect(form().querySelector('[aria-busy="true"]')).not.toBeNull()
  expect(marked()).toEqual([
    ['cat', OK],
    ['pear', OK],
  ])

  held.finish(Response.json({ itemId: 'i2', result: 'correct' }))
  await waitFor(() => expect(announced()).toBe(OK))
  expect(marked()).toEqual([
    ['cat', OK],
    ['dog', OK],
    ['pear', OK],
    ['apple', OK],
  ])
  noRightAnswer()
  expect(resultWords(BAD)).toHaveLength(0)
  expect(form().querySelector('[aria-busy="true"]')).toBeNull()
})

const noRightAnswerFor = (title: string) =>
  expect(form().textContent).not.toContain(`Right answer: ${title}`)

const View = sortEntry.View as ComponentType<
  MarkedViewProps<SortContent, string[][]>
>
type Checked = {
  answer: unknown
  marks: unknown
  acceptedAnswers: unknown
}
const SHOWN = [['cat'], ['apple']]
// The View alone, controlled, over the given checked data.
const viewOf = (
  checked: Checked | undefined,
  answer: unknown = SHOWN,
  more: Partial<MarkedViewProps<SortContent, string[][]>> = {},
) => (
  <View
    content={content}
    lang="en"
    answer={answer as string[][]}
    onAnswer={vi.fn()}
    checked={checked as MarkedViewProps<SortContent, string[][]>['checked']}
    {...more}
  />
)
const checkedData = {
  answer: SHOWN,
  marks: ['wrong', 'correct'],
  acceptedAnswers: [['Fruit'], ['Fruit']],
}
const threeMarks = ['correct', 'correct', 'correct']
const threeLists = [['Animals'], ['Animals'], ['Fruit']]

test.each([
  { name: 'marks null', marks: null },
  { name: 'marks of one element', marks: ['correct'] },
  { name: 'marks with a number', marks: ['correct', 5] },
  { name: 'acceptedAnswers of three lists', acceptedAnswers: threeLists },
  {
    name: 'acceptedAnswers with a string',
    acceptedAnswers: [['Animals'], 'Fruit'],
  },
  { name: 'answer null', answer: null },
  {
    name: 'answer a string',
    answer: 'cat',
    marks: threeMarks,
    acceptedAnswers: threeLists,
  },
  { name: 'answer with a number as a column', answer: [['cat'], 5] },
  {
    name: 'answer with a number as a word',
    answer: [['cat', 5], ['apple']],
    marks: threeMarks,
    acceptedAnswers: threeLists,
  },
  {
    name: 'answer of more columns than titles',
    answer: [['cat'], ['apple'], ['pear']],
    marks: threeMarks,
    acceptedAnswers: threeLists,
  },
  { name: 'all null', answer: null, marks: null, acceptedAnswers: null },
])(
  '[web-item-sort/R6-S5] Data that does not line up marks no word: $name',
  (broken) => {
    render(viewOf({ ...checkedData, ...broken }))

    expect(marked(document.body)).toEqual([])
    noRightAnswer()
  },
)

test('[web-item-sort/R6-S5] A repeated word of the answer has no mark, and a blank title no right answer', () => {
  render(
    viewOf({
      answer: [['cat', 'cat'], ['apple']],
      marks: ['wrong', 'wrong', 'wrong'],
      acceptedAnswers: [['Fruit'], ['Fruit'], ['Animals']],
    }),
  )
  expect(marked(document.body)).toEqual([['apple', wrong('Animals')]])
  cleanup()

  for (const accepted of [[''], []]) {
    render(viewOf({ ...checkedData, acceptedAnswers: [accepted, ['Fruit']] }))
    expect(marked(document.body)).toEqual([
      ['cat', BAD],
      ['apple', OK],
    ])
    noRightAnswer()
    cleanup()
  }
})

test('[web-item-sort/R6-S5] A word the content repeats is marked where it is placed, not in the bank', () => {
  render(
    viewOf(checkedData, SHOWN, {
      content: { ...content, words: ['cat', 'cat', 'apple'] },
    }),
  )

  expect(marked(document.body)).toEqual([
    ['cat', wrong('Fruit')],
    ['apple', OK],
  ])
})

test('[web-item-sort/R6-S6] A reload shows the stored words in their columns, marked', async () => {
  backend({
    [LESSON]: lesson(content, content),
    [`${LESSON}/answers`]: answers(
      stored({
        answer: [['dog'], ['cat', 'apple']],
        marks: ['correct', 'wrong', 'correct'],
        acceptedAnswers: [['Animals'], ['Animals'], ['Fruit']],
      }),
    ),
  })
  open()
  await waitFor(() =>
    expect(document.querySelectorAll('form [role="group"]')).toHaveLength(4),
  )
  await waitFor(() => expect(marked()).toHaveLength(3))
  await act(async () => {})

  const [, second] = Array.from(document.querySelectorAll('form'))
  expect(placed(0)).toEqual(['dog'])
  expect(placed(1)).toEqual(['cat', 'apple'])
  expect(bank()).toEqual(['pear'])
  expect(startAgain().disabled).toBe(false)
  expect(resultWords(BAD)).toHaveLength(1)
  expect(marked()).toEqual([
    ['dog', OK],
    ['cat', wrong('Animals')],
    ['apple', OK],
  ])
  expect(announced()).toBe('')
  expect(document.activeElement?.closest('form') ?? null).toBeNull()

  expect(
    Array.from(
      second.querySelectorAll('ul[aria-label] button'),
      (button) => button.textContent,
    ),
  ).toEqual(content.words)
  expect(marked(second)).toEqual([])
  cleanup()

  backend()
  open()
  await ready()
  expect(bank()).toEqual(content.words)
  expect(marked()).toEqual([])
  expect(resultWords(BAD)).toHaveLength(0)
  cleanup()

  backend({ [`${LESSON}/answers`]: () => problem(500, 'INTERNAL_ERROR') })
  open()
  await ready()
  await waitFor(() => expect(send().disabled).toBe(true))
  expect(
    Array.from(form().querySelectorAll('button')).every((b) => b.disabled),
  ).toBe(true)
  expect(marked()).toEqual([])
})

test('[web-item-sort/R6-S7] A changed item shows the note, the words that still exist and no mark', async () => {
  const note = en.studentLesson.itemChanged
  // "apple" is removed and "fig" added
  const changed = {
    titles: ['Animals', 'Fruit'],
    words: ['pear', 'cat', 'fig', 'dog'],
  }
  let count = 0
  backend({
    [LESSON]: lesson(changed),
    [`${LESSON}/answers`]: () => {
      count += 1
      return Response.json([
        count === 1
          ? stored({
              answer: [['cat', 'apple'], ['dog']],
              itemChanged: true,
              marks: ['correct', 'wrong', 'wrong'],
              acceptedAnswers: [['Animals'], ['Fruit'], ['Animals']],
            })
          : stored({
              answer: [
                ['cat', 'pear'],
                ['dog', 'fig'],
              ],
            }),
      ])
    },
  })
  open()
  await ready()
  const status = screen.getByText(note)
  expect(status.closest('[role="status"]')).not.toBeNull()
  expect(
    status.compareDocumentPosition(resultWords(BAD)[0]) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  noList()
  expect(marked()).toEqual([])
  noRightAnswer()
  expect(placed(0)).toEqual(['cat'])
  expect(placed(1)).toEqual(['dog'])
  expect(bank()).toEqual(['pear', 'fig'])
  expect(form().textContent).not.toContain('apple')

  place('pear', 0)
  place('fig', 1)
  press(send())
  await waitFor(() => expect(marked()).toHaveLength(4))
  expect(screen.queryByText(note)).toBeNull()
  cleanup()

  // the item had three columns and now has two
  backend(
    one({
      answer: [['cat'], ['dog'], ['pear']],
      itemChanged: true,
      marks: ['correct', 'wrong', 'wrong'],
      acceptedAnswers: [['Animals'], ['Fruit'], ['Animals']],
    }),
  )
  open()
  await ready()
  expect(screen.getByText(note)).toBeTruthy()
  expect(placed(0)).toEqual(['cat'])
  expect(placed(1)).toEqual(['dog'])
  expect(bank()).toEqual(['pear', 'apple'])
  expect(marked()).toEqual([])
})

test('[web-item-sort/R6-S10] A column with an error hides the marks of its words', async () => {
  backend({
    ...one(),
    [PUT]: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'answer[1]', code: 'INVALID_FORMAT' },
      ]),
  })
  open()
  await ready()
  const dog = word('dog')

  press(send())
  await waitFor(() =>
    expect(columns()[1].getAttribute('aria-invalid')).toBe('true'),
  )
  expect(marked()).toEqual([
    ['cat', OK],
    ['apple', wrong('Fruit')],
  ])
  expect(columns()[1].querySelectorAll('li svg')).toHaveLength(0)
  noRightAnswerFor('Animals')

  press(word('pear'))
  expect(columns()[1].hasAttribute('aria-invalid')).toBe(false)
  expect(marked()).toEqual([
    ['cat', OK],
    ['apple', wrong('Fruit')],
    ['dog', wrong('Animals')],
  ])
  expect(word('dog')).toBe(dog)
})

test.each(UIS)(
  '[web-item-sort/R6-S11] A marked word is named by itself and described by its result ($ui)',
  async ({ ui, other, copy }) => {
    await setUiLanguage(ui)
    // "Check" sends the stored value again, so the save keeps its time.
    backend({
      ...one({ submittedAt: '2026-01-01T00:00:00Z' }),
      'student/courses': () =>
        Response.json([
          {
            id: '11',
            title: 'English B1',
            instructionLanguage: ui,
            targetLanguage: other,
          },
        ]),
    })
    open()
    await ready()
    const { ok, bad, right } = wordsOf(copy)

    const cat = within(form()).getByRole('button', { name: 'cat' })
    const apple = within(form()).getByRole('button', { name: 'apple' })
    expect(descriptionOf(cat)).toBe(ok)
    expect(descriptionOf(apple)).toBe(`${bad} ${right('Fruit')}`)
    const description = document.getElementById(
      apple.getAttribute('aria-describedby')!,
    )!
    expect(within(description).getByText(bad).getAttribute('lang')).toBe(ui)
    const title = within(description).getByText('Fruit')
    expect(title.getAttribute('lang')).toBe(other)
    expect(title.parentElement!.getAttribute('lang')).toBe(ui)
    for (const icon of form().querySelectorAll('li svg')) {
      expect(icon.closest('[aria-hidden="true"]')).not.toBeNull()
    }
    expect(form().querySelector('[aria-invalid], [role="alert"]')).toBeNull()
    expect(description.closest('[aria-live], [role="status"]')).toBeNull()
    expect(description.querySelector('[tabindex], button, a')).toBeNull()

    const said: string[] = []
    const observer = new MutationObserver(() => {
      if (announced()) said.push(announced()!)
    })
    observer.observe(frameStatus(), {
      subtree: true,
      childList: true,
      characterData: true,
    })
    press(send())
    await waitFor(() => expect(announced()).toBe(bad))
    await act(async () => {})
    observer.disconnect()
    expect(said).toEqual([bad])
    // the View's own status says nothing about the result
    for (const status of form().querySelectorAll('[role="status"]')) {
      if (status !== frameStatus()) expect(status.textContent).toBe('')
    }
    expect(document.activeElement).toBe(send())
  },
)

const allDisabled = () =>
  Array.from(
    form().querySelectorAll<HTMLButtonElement>('button[type="button"]'),
  )
    .filter((button) => button.closest('[role="group"], ul'))
    .every((button) => button.disabled)

test('[web-item-sort/R6-S12] A send in flight keeps the marks, also beside the banner of a 500', async () => {
  const held = pending()
  backend({ ...one(), [PUT]: () => held.promise })
  open()
  await ready()
  expect(allDisabled()).toBe(false)

  press(send())
  await waitFor(() => expect(allDisabled()).toBe(true))
  expect(startAgain().disabled).toBe(true)
  expect(marked()).toEqual(STORED_MARKS)
  await act(async () => held.finish(problem(500, 'INTERNAL_ERROR')))
  await screen.findByText(en.studentLesson.sendFailed)
  expect(marked()).toEqual(STORED_MARKS)
})

test('[web-item-sort/R6-S12] A locked item keeps the marks', async () => {
  backend(one({ locked: true }))
  open()
  await ready()

  expect(allDisabled()).toBe(true)
  expect(marked()).toEqual(STORED_MARKS)
})

test('[web-item-sort/R6-S12] A disabled View, as after the end of a live session, keeps the marks', () => {
  render(viewOf(checkedData, SHOWN, { disabled: true }))

  for (const button of wordButtons(document.body)) {
    expect(button.disabled).toBe(true)
  }
  expect(marked(document.body)).toEqual([
    ['cat', wrong('Fruit')],
    ['apple', OK],
  ])
})

test('[web-item-sort/R6-S13] A held-back result marks nothing', async () => {
  backend(one({ marks: null, acceptedAnswers: null }))
  open()
  await ready()

  expect(resultWords(BAD)).toHaveLength(1)
  expect(marked()).toEqual([])
  noRightAnswer()
})

test('[web-item-sort/R6-S13] A partial result marks nothing, and Try again brings the marks', async () => {
  let reads = 0
  backend({
    [`${LESSON}/answers`]: () =>
      ++reads === 2
        ? problem(500, 'INTERNAL_ERROR')
        : Response.json([stored()]),
  })
  open()
  await ready()
  expect(marked()).toEqual(STORED_MARKS)

  press(send())
  await screen.findByText(en.studentLesson.resultLoadFailed)
  expect(marked()).toEqual([])
  noRightAnswer()
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  await waitFor(() => expect(marked()).toEqual(STORED_MARKS))
})

test('[web-item-sort/R6-S13] A removed and a restarted answer mark nothing', async () => {
  let reads = 0
  backend({
    [`${LESSON}/answers`]: () => Response.json(++reads === 1 ? [stored()] : []),
  })
  open()
  await ready()
  expect(marked()).toEqual(STORED_MARKS)
  press(send())
  await waitFor(() => expect(resultWords(BAD)).toHaveLength(0))
  expect(marked()).toEqual([])
  noRightAnswer()
  cleanup()

  backend({ ...one(), [PUT]: () => new Response(null, { status: 204 }) })
  open()
  await ready()
  expect(marked()).toEqual(STORED_MARKS)
  fireEvent.click(screen.getByRole('button', { name: /^Answer again/ }))
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Answer again',
    }),
  )
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(marked()).toEqual([])
  expect(resultWords(BAD)).toHaveLength(0)
  noRightAnswer()
})

test('[web-item-sort/R6-S15] The previews and the teacher results page mark no word', () => {
  const payload = {
    columns: [
      { title: 'Animals', words: ['cat', 'dog'] },
      { title: 'Fruit', words: ['apple', 'pear'] },
    ],
  }
  const preview = render(
    <ItemTypesContext value={ITEM_TYPES}>
      <LessonItemView
        itemId="i2"
        type="sort"
        title={null}
        lang="en"
        source={{ payload }}
      />
    </ItemTypesContext>,
  )
  expect(wordButtons(preview.container)).toHaveLength(4)
  expect(marked(preview.container)).toEqual([])
  expect(preview.container.textContent).not.toMatch(/Correct|Right answer/)
  expect(preview.container.querySelector('ol')).toBeNull()
  cleanup()

  const results = render(
    <ItemTypesContext value={ITEM_TYPES}>
      <AnswerResultItem
        type="sort"
        title={null}
        payload={payload}
        result="wrong"
        lang="en"
        {...checkedData}
      />
    </ItemTypesContext>,
  )
  expect(screen.queryAllByRole('button')).toHaveLength(0)
  expect(results.container.querySelectorAll('[aria-describedby]')).toHaveLength(
    0,
  )
  expect(
    within(screen.getByRole('list', { name: 'Result per word' })).getAllByRole(
      'listitem',
    ),
  ).toHaveLength(2)
})
