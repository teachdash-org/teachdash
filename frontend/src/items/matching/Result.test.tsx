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

// The student's lesson page sending a matching answer and showing its result (web-item-matching
// R5-S2, R6-S1, R6-S3, R6-S5 and R6-S6, the page parts), over the application registry and a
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
  left: ['apple', 'dog', 'house', 'tree'],
  right: ['дерево', 'дом', 'собака', 'яблоко'],
}
const three = {
  left: ['apple', 'dog', 'house'],
  right: ['дом', 'яблоко', 'собака'],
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
              { id: 'i2', type: 'matching', title: null, content: itemContent },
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

// An item by its text, with or without its pair suffix.
const item = (name: string) =>
  screen.getByRole('button', { name: new RegExp(`^${name}(, .+)?$`) })
const press = (name: string) => fireEvent.click(item(name))
const pair = (left: string, right: string) => {
  press(left)
  press(right)
}
const send = () =>
  screen.getByRole('button', {
    name: /^(Check|Checking…|Проверить|Проверка…)$/,
  })
const items = () =>
  within(document.querySelector('form')!)
    .getAllByRole('list')
    .flatMap((list) => Array.from(list.querySelectorAll('button')))
const puts = () =>
  fetchMock.mock.calls.filter(
    (call) => (call[1] as RequestInit | undefined)?.method === 'PUT',
  )
const body = (call: unknown[]) =>
  JSON.parse((call[1] as RequestInit).body as string)
async function ready() {
  await screen.findByRole('button', { name: /^apple(, .+)?$/ })
  await act(async () => {})
}
const statuses = () => screen.getAllByRole('status').map((s) => s.textContent)
// The formatted pair number of an item: the suffix of its name, `null` when unpaired.
const numberOf = (name: string) =>
  item(name)
    .getAttribute('aria-label')
    ?.replace(/^.*, pair /, '') ?? null

// The stored answer and its result (web-item-matching R6-S1, R6-S3, R6-S5, R6-S6).
const stored = (extra: Record<string, unknown> = {}) => ({
  itemId: 'i2',
  result: 'wrong',
  answer: ['яблоко', null, 'дом', 'дерево'],
  marks: ['correct', 'wrong', 'correct', 'correct'],
  acceptedAnswers: [['яблоко'], ['собака'], ['дом'], ['дерево']],
  itemChanged: false,
  ...extra,
})
const resultRows = () =>
  Array.from(
    screen.queryByRole('list', { name: 'Result per pair' })?.children ?? [],
  ).map((row) => row.textContent)

test('[web-item-matching/R5-S2] Send sends the right text of each left item in the left order, through the frame', async () => {
  backend({}, three)
  const { container } = open()
  await ready()
  // paired in the order house, apple, dog
  pair('house', 'дом')
  pair('apple', 'яблоко')
  pair('dog', 'собака')
  // Enter or Space on an item is a press: nothing is sent by the presses
  expect(puts()).toHaveLength(0)
  // Tab order: the left items, the right items, then Check; no row or message is a tab stop
  const form = container.querySelector('form')!
  const stops = Array.from(
    form.querySelectorAll<HTMLElement>('button, [tabindex]'),
  ).map((node) => node.textContent)
  expect(stops).toHaveLength(7)
  expect(stops.slice(0, 3).map((t) => t?.replace(/\d/g, ''))).toEqual([
    'apple',
    'dog',
    'house',
  ])
  expect(stops[6]).toBe('Check')
  for (const button of Array.from(form.querySelectorAll('li button'))) {
    expect(button.getAttribute('type')).toBe('button')
  }

  fireEvent.click(send())

  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(String(puts()[0][0])).toBe(`/api/${PUT}`)
  expect(body(puts()[0])).toEqual({ answer: ['яблоко', 'собака', 'дом'] })
  // the 200 is followed by one more read of the answers, nothing for another item
  await waitFor(() => expect(send().textContent).toBe('Check'))
  const reads = fetchMock.mock.calls.filter(
    (call) => String(call[0]) === `/api/${LESSON}/answers`,
  )
  expect(reads).toHaveLength(2)
  expect(puts()).toHaveLength(1)
})

test('[web-item-matching/R6-S1] The page shows the item result once and the rows under it', async () => {
  backend(
    {
      [`${LESSON}/answers`]: () =>
        Response.json([
          stored({
            result: 'correct',
            answer: ['яблоко', 'собака', 'дом'],
            marks: ['correct', 'correct', 'correct'],
            acceptedAnswers: [['яблоко'], ['собака'], ['дом']],
          }),
        ]),
    },
    three,
  )
  const { container } = open()
  await ready()
  const form = container.querySelector('form')!
  const list = within(form).getByRole('list', { name: 'Result per pair' })
  expect(resultRows()).toEqual([
    'Correctapple' + 'Your match: яблоко',
    'Correctdog' + 'Your match: собака',
    'Correcthouse' + 'Your match: дом',
  ])
  // the visible word is the item result line alone
  const visible = within(form)
    .getAllByText('Correct')
    .filter((node) => !node.closest('ol'))
  expect(visible).toHaveLength(1)
  expect(list.querySelectorAll('button, [tabindex]')).toHaveLength(0)
})

test('[web-item-matching/R6-S3] A pair changes no row, the buttons carry no mark, and a new send replaces the rows', async () => {
  const held = pending()
  let count = 0
  backend(
    {
      [`${LESSON}/answers`]: () => {
        count += 1
        return Response.json([
          count === 1
            ? stored({
                answer: ['яблоко', null, 'дом'],
                marks: ['correct', 'wrong', 'wrong'],
                acceptedAnswers: [['яблоко'], ['собака'], ['дом']],
              })
            : stored({
                result: 'correct',
                answer: ['яблоко', 'собака', 'дом'],
                marks: ['correct', 'correct', 'correct'],
                acceptedAnswers: [['яблоко'], ['собака'], ['дом']],
              }),
        ])
      },
      [PUT]: () => held.promise as unknown as Response,
    },
    three,
  )
  const { container } = open()
  await ready()
  const before = resultRows()
  expect(before).toEqual([
    'Correctapple' + 'Your match: яблоко',
    'Not correctdogNot paired' + 'Right answer: собака',
    'Not correcthouse' + 'Your match: дом' + 'Right answer: дом',
  ])
  // the frame's live region (the result word) is not written by a pair: the View's own
  // announcement of the pair is the only change
  const frameOf = () =>
    statuses().filter(
      (text) => text !== '' && !/^(Pair|Selected)/.test(text ?? ''),
    )
  const live = frameOf()

  pair('dog', 'собака')

  expect(resultRows()).toEqual(before)
  expect(frameOf()).toEqual(live)
  // no result mark on a button: only the badge and the name
  for (const button of items()) {
    expect(button.querySelector('svg')).toBeNull()
    expect(button.hasAttribute('aria-invalid')).toBe(false)
  }
  expect(send().textContent).toBe('Check')
  expect((send() as HTMLButtonElement).disabled).toBe(false)
  expect(puts()).toHaveLength(0)

  fireEvent.click(send())
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(body(puts()[0])).toEqual({ answer: ['яблоко', 'собака', 'дом'] })
  expect(container.querySelector('[aria-busy="true"] ol')).not.toBeNull()
  expect(resultRows()).toEqual(before)

  held.finish(Response.json({ itemId: 'i2', result: 'correct' }))
  await waitFor(() =>
    expect(resultRows()).toEqual([
      'Correctapple' + 'Your match: яблоко',
      'Correctdog' + 'Your match: собака',
      'Correcthouse' + 'Your match: дом',
    ]),
  )
  expect(container.querySelector('[aria-busy="true"]')).toBeNull()
  // the frame's live region reads the new result word
  expect(frameOf()).toEqual(['Correct'])
})

test('[web-item-matching/R6-S5] A reload shows the stored pairs with numbers in left order and the result, and a pair made afterwards takes the lowest free number', async () => {
  const two = () =>
    Response.json({
      id: '5',
      title: 'Greetings',
      parts: [
        {
          id: 'p1',
          title: 'Warm-up',
          items: [
            { id: 'i2', type: 'matching', title: null, content },
            { id: 'i3', type: 'matching', title: null, content },
          ],
        },
      ],
    })
  backend(
    { [LESSON]: two, [`${LESSON}/answers`]: () => Response.json([stored()]) },
    content,
  )
  const { container } = open()
  await screen.findAllByRole('button', { name: /^apple(, .+)?$/ })
  await act(async () => {})
  const first = container.querySelectorAll('form')[0]
  const second = container.querySelectorAll('form')[1]
  const nameOf = (form: Element, text: string) =>
    within(form as HTMLElement)
      .getAllByRole('button', { name: new RegExp(`^${text}(, .+)?$`) })[0]
      .getAttribute('aria-label')
  expect(
    ['apple', 'dog', 'house', 'tree'].map((t) => nameOf(first, t)),
  ).toEqual(['apple, pair 1', null, 'house, pair 2', 'tree, pair 3'])
  expect(
    ['яблоко', 'дом', 'дерево', 'собака'].map((t) => nameOf(first, t)),
  ).toEqual(['яблоко, pair 1', 'дом, pair 2', 'дерево, pair 3', null])
  expect(
    first.querySelectorAll('[aria-invalid], [aria-pressed="true"]'),
  ).toHaveLength(0)
  expect(within(first as HTMLElement).queryByText('Pair this item.')).toBeNull()
  expect(
    within(first as HTMLElement).getByRole('list', { name: 'Result per pair' }),
  ).toBeTruthy()
  // no call from the View, no unsaved marker, the regions say nothing about pairs
  expect(puts()).toHaveLength(0)
  expect(screen.queryByText(/unsaved/i)).toBeNull()
  expect(statuses().filter((text) => /pair/i.test(text ?? ''))).toEqual([])
  // the other item has no entry: every item unpaired, no result
  expect(
    within(second as HTMLElement).queryByRole('list', {
      name: 'Result per pair',
    }),
  ).toBeNull()
  expect(
    Array.from(second.querySelectorAll('li button')).every(
      (button) => !button.hasAttribute('aria-label'),
    ),
  ).toBe(true)
  cleanup()

  // a pair made afterwards takes the lowest free number
  backend({ [`${LESSON}/answers`]: () => Response.json([stored()]) }, content)
  open()
  await ready()
  pair('dog', 'собака')
  expect(numberOf('dog')).toBe('4')
  // undo of pair 2 (house), then a new pair takes 2
  press('house')
  expect(numberOf('house')).toBeNull()
  pair('house', 'дом')
  expect(numberOf('house')).toBe('2')
})

test('[web-item-matching/R6-S5] With no stored answer every item is unpaired and no result is shown; failing answers hold the items and Send', async () => {
  backend({}, content)
  open()
  await ready()
  expect(
    items()
      .slice(0, 4)
      .every((b) => !b.hasAttribute('aria-label')),
  ).toBe(true)
  expect(screen.queryByRole('list', { name: 'Result per pair' })).toBeNull()
  expect(screen.queryByText(/unsaved/i)).toBeNull()
  cleanup()

  backend(
    { [`${LESSON}/answers`]: () => problem(500, 'INTERNAL_ERROR') },
    content,
  )
  open()
  await screen.findByRole('button', { name: /^apple(, .+)?$/ })
  await waitFor(() => expect(items().every((b) => b.disabled)).toBe(true))
  expect((send() as HTMLButtonElement).disabled).toBe(true)
})

test('[web-item-matching/R6-S6] A changed item shows the note and drops the pair that no longer exists, and Send finds it unpaired', async () => {
  const note = en.studentLesson.itemChanged
  const reworded = { left: three.left, right: ['дом', 'яблоко', 'пёс'] }
  backend(
    {
      [`${LESSON}/answers`]: () =>
        Response.json([
          stored({
            answer: ['яблоко', 'собака', 'дом'],
            itemChanged: true,
            marks: ['correct', 'wrong', 'correct'],
            acceptedAnswers: [['яблоко'], ['собака'], ['дом']],
          }),
        ]),
    },
    reworded,
  )
  const { container } = open()
  await ready()
  const status = screen.getByText(note).closest('[role="status"]')!
  expect(status).not.toBeNull()
  // the note stands inside the result block, above the item result line
  const line = within(container.querySelector('form')!)
    .getAllByText('Not correct')
    .find((node) => !node.closest('ol'))!
  expect(
    status.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect([numberOf('apple'), numberOf('dog'), numberOf('house')]).toEqual([
    '1',
    null,
    '2',
  ])
  expect(item('dog').hasAttribute('aria-invalid')).toBe(false)
  // no rows, although the units line up
  expect(screen.queryByRole('list', { name: 'Result per pair' })).toBeNull()

  fireEvent.click(send())
  await screen.findByText('Pair this item.')
  expect(puts()).toHaveLength(0)
  expect(item('dog').getAttribute('aria-invalid')).toBe('true')
  await waitForFocus(item('dog'))
  cleanup()

  // four pairs now
  backend(
    {
      [`${LESSON}/answers`]: () =>
        Response.json([
          stored({
            answer: ['яблоко', 'собака', 'дом'],
            itemChanged: true,
            marks: ['correct', 'correct', 'correct'],
            acceptedAnswers: [['яблоко'], ['собака'], ['дом']],
          }),
        ]),
    },
    content,
  )
  open()
  await ready()
  expect(screen.getByText(note)).toBeTruthy()
  expect(screen.getAllByText('Not correct')).toHaveLength(1)
  expect(screen.queryByRole('list', { name: 'Result per pair' })).toBeNull()
  cleanup()

  // two pairs now: they stay paired
  backend(
    {
      [`${LESSON}/answers`]: () =>
        Response.json([
          stored({
            answer: ['яблоко', 'собака', 'дом'],
            itemChanged: true,
            marks: ['correct', 'correct', 'correct'],
            acceptedAnswers: [['яблоко'], ['собака'], ['дом']],
          }),
        ]),
    },
    { left: ['apple', 'dog'], right: ['собака', 'яблоко'] },
  )
  open()
  await ready()
  expect(screen.getByText(note)).toBeTruthy()
  expect([numberOf('apple'), numberOf('dog')]).toEqual(['1', '2'])
  expect(screen.getByText('Not correct')).toBeTruthy()
  expect(screen.queryByRole('list', { name: 'Result per pair' })).toBeNull()
})
