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
import en from '../../i18n/en.json'
import { setWide } from '../../test-viewport'
import { ITEM_TYPES, ItemTypesContext } from '../registry'

// The student's lesson page showing the stored answer and result of a sort item (web-item-sort
// R6-S1, R6-S3, R6-S4, R6-S6 and R6-S7, the page parts), over the application registry and a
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
const rows = () => screen.queryAllByRole('listitem').filter(inResult)
const inResult = (node: HTMLElement) => node.parentElement!.tagName === 'OL'
const rowTexts = () => rows().map((row) => row.textContent)
// The frame's live region, not the View's.
const announced = () =>
  form().querySelector(':scope > [role="status"]')!.textContent
const resultWords = (word: string) =>
  Array.from(form().querySelectorAll('p')).filter(
    (node) => node.textContent === word,
  )

test('[web-item-sort/R6-S1] The page shows the item result once and the rows under it', async () => {
  backend({
    [`${LESSON}/answers`]: answers(
      stored({
        result: 'correct',
        answer: [
          ['cat', 'dog'],
          ['apple', 'pear'],
        ],
        marks: ['correct', 'correct', 'correct', 'correct'],
        acceptedAnswers: [['Animals'], ['Animals'], ['Fruit'], ['Fruit']],
      }),
    ),
  })
  open()
  await ready()
  expect(rowTexts()).toEqual([
    'Correctcat Your column: Animals',
    'Correctdog Your column: Animals',
    'Correctapple Your column: Fruit',
    'Correctpear Your column: Fruit',
  ])
  expect(resultWords('Correct')).toHaveLength(1)
  expect(form().querySelector('ol [tabindex], ol button')).toBeNull()
})

test('[web-item-sort/R6-S3] A partly placed stored answer has rows for the placed words only', async () => {
  backend({
    [`${LESSON}/answers`]: answers(
      stored({
        answer: [null, ['apple']],
        marks: ['correct'],
        acceptedAnswers: [['Fruit']],
      }),
    ),
  })
  open()
  await ready()
  expect(placed(1)).toEqual(['apple'])
  expect(placed(0)).toEqual([])
  expect(bank()).toEqual(['pear', 'cat', 'dog'])
  expect(resultWords('Not correct')).toHaveLength(1)
  expect(rowTexts()).toEqual(['Correctapple Your column: Fruit'])
  cleanup()

  backend({
    [`${LESSON}/answers`]: answers(
      stored({ answer: [[], []], marks: [], acceptedAnswers: [] }),
    ),
  })
  open()
  await ready()
  expect(bank()).toEqual(content.words)
  expect(resultWords('Not correct')).toHaveLength(1)
  expect(form().querySelector('ol')).toBeNull()
})

test('[web-item-sort/R6-S4] After a result the View stays editable and a new send replaces the rows', async () => {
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
  const before = rowTexts()
  expect(before).toHaveLength(4)

  press(word('apple'))
  press(word('dog'))
  place('apple', 1)
  place('dog', 0)

  // nothing of the result changes before the send
  expect(rowTexts()).toEqual(before)
  expect(resultWords('Not correct')).toHaveLength(1)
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
  expect(form().querySelector('[aria-busy="true"] ol')).not.toBeNull()
  expect(rowTexts()).toEqual(before)

  held.finish(Response.json({ itemId: 'i2', result: 'correct' }))
  await waitFor(() => expect(announced()).toBe('Correct'))
  expect(rowTexts()).toEqual([
    'Correctcat Your column: Animals',
    'Correctdog Your column: Animals',
    'Correctpear Your column: Fruit',
    'Correctapple Your column: Fruit',
  ])
  expect(resultWords('Not correct')).toHaveLength(0)
  expect(form().querySelector('[aria-busy="true"]')).toBeNull()
})

test('[web-item-sort/R6-S6] A reload shows the stored words in their columns and the result', async () => {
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
  await waitFor(() => expect(rows()).toHaveLength(3))
  await act(async () => {})

  const [first, second] = Array.from(document.querySelectorAll('form'))
  expect(placed(0)).toEqual(['dog'])
  expect(placed(1)).toEqual(['cat', 'apple'])
  expect(bank()).toEqual(['pear'])
  expect(startAgain().disabled).toBe(false)
  expect(first.querySelectorAll('ol li')).toHaveLength(3)
  expect(announced()).toBe('')
  expect(document.activeElement?.closest('form') ?? null).toBeNull()

  expect(
    Array.from(
      second.querySelectorAll('ul[aria-label] button'),
      (button) => button.textContent,
    ),
  ).toEqual(content.words)
  expect(second.querySelector('ol')).toBeNull()
  cleanup()

  backend()
  open()
  await ready()
  expect(bank()).toEqual(content.words)
  expect(form().querySelector('ol')).toBeNull()
  cleanup()

  backend({ [`${LESSON}/answers`]: () => problem(500, 'INTERNAL_ERROR') })
  open()
  await ready()
  await waitFor(() => expect(send().disabled).toBe(true))
  expect(
    Array.from(form().querySelectorAll('button')).every((b) => b.disabled),
  ).toBe(true)
})

const startAgain = () =>
  Array.from(form().querySelectorAll('button')).find(
    (button) => button.textContent === 'Start again',
  )!

test('[web-item-sort/R6-S7] A changed item shows the note, the words that still exist and no rows', async () => {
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
    status.compareDocumentPosition(resultWords('Not correct')[0]) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(form().querySelector('ol')).toBeNull()
  expect(placed(0)).toEqual(['cat'])
  expect(placed(1)).toEqual(['dog'])
  expect(bank()).toEqual(['pear', 'fig'])
  expect(form().textContent).not.toContain('apple')

  place('pear', 0)
  place('fig', 1)
  press(send())
  await waitFor(() => expect(rows()).toHaveLength(4))
  expect(screen.queryByText(note)).toBeNull()
  cleanup()

  // the item had three columns and now has two
  backend({
    [`${LESSON}/answers`]: answers(
      stored({
        answer: [['cat'], ['dog'], ['pear']],
        itemChanged: true,
        marks: ['correct', 'wrong', 'wrong'],
        acceptedAnswers: [['Animals'], ['Fruit'], ['Animals']],
      }),
    ),
  })
  open()
  await ready()
  expect(screen.getByText(note)).toBeTruthy()
  expect(placed(0)).toEqual(['cat'])
  expect(placed(1)).toEqual(['dog'])
  expect(bank()).toEqual(['pear', 'apple'])
  expect(form().querySelector('ol')).toBeNull()
})
