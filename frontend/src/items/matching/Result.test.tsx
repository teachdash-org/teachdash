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
import { matchingEntry, type MatchingContent } from './entry'

// The student's lesson page sending a matching answer and showing its result (web-item-matching
// R5-S2 and R6, the page parts), over the application registry and a stubbed backend, and the
// marking View alone over checked data the page cannot hold.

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

type Handler = (init?: RequestInit) => Response | Promise<Response>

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
    [PUT]: () =>
      Response.json({
        itemId: 'i2',
        result: 'wrong',
        submittedAt: '2026-01-01T00:00:00Z',
      }),
    ...extra,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const handler = all[url.replace('/api/', '').split('?')[0]]
    return Promise.resolve(
      handler ? handler(init) : problem(401, 'UNAUTHENTICATED'),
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
  Array.from(document.querySelectorAll<HTMLButtonElement>('ul button'))

const View = matchingEntry.View as ComponentType<
  MarkedViewProps<MatchingContent, (string | null)[]>
>
// The View alone, controlled, with the given checked data.
function showView(
  checked: { answer: unknown; marks: unknown; acceptedAnswers: unknown },
  disabled = false,
) {
  render(
    <View
      content={three}
      lang="en"
      answer={checked.answer as (string | null)[]}
      onAnswer={vi.fn()}
      disabled={disabled}
      checked={{ ...checked, answer: checked.answer as (string | null)[] }}
    />,
  )
}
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

// The checked data of R6-S9 to R6-S11.
const checkedData = {
  answer: ['яблоко', 'дом', 'собака'],
  marks: ['correct', 'wrong', 'wrong'],
  acceptedAnswers: [['яблоко'], ['собака'], ['дом']],
}

const textOfButton = (button: Element) =>
  button.querySelector('span:not([aria-hidden])')!.textContent
const descriptionOf = (button: Element) => {
  const id = button.getAttribute('aria-describedby')
  return id ? document.getElementById(id)!.textContent!.trim() : null
}
// The marked items in the order of the lists, as "text: description". A button is marked when
// it holds the result icon.
const marked = (root: ParentNode = document) =>
  Array.from(root.querySelectorAll('li button'))
    .filter((button) => button.querySelector('svg'))
    .map((button) => `${textOfButton(button)}: ${descriptionOf(button)}`)
const noResultList = () =>
  expect(screen.queryByRole('list', { name: /Result per pair|по парам/ })).toBe(
    null,
  )
// The visible result word: the hidden word of a mark carries the UI language.
const resultLines = (word: string) =>
  screen.queryAllByText(word).filter((node) => !node.hasAttribute('lang'))

const ALL_RIGHT = {
  result: 'correct',
  answer: ['яблоко', 'собака', 'дом'],
  marks: ['correct', 'correct', 'correct'],
  acceptedAnswers: [['яблоко'], ['собака'], ['дом']],
}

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

test.each([
  { ui: 'en' as const, copy: en },
  { ui: 'ru' as const, copy: ru },
])(
  '[web-item-matching/R6-S1] A correct result marks every left item, with no list ($ui)',
  async ({ ui, copy }) => {
    await setUiLanguage(ui)
    backend(
      { [`${LESSON}/answers`]: () => Response.json([stored(ALL_RIGHT)]) },
      three,
    )
    const { container } = open()
    await ready()
    const word = copy.studentLesson.result.correct
    expect(marked()).toEqual([
      `apple: ${word}`,
      `dog: ${word}`,
      `house: ${word}`,
    ])
    noResultList()
    const form = container.querySelector('form')!
    for (const icon of Array.from(form.querySelectorAll('li button svg'))) {
      expect(icon.closest('[aria-hidden="true"]')).not.toBeNull()
    }
    expect(form.textContent).not.toMatch(
      /Right answer|Правильный ответ|Your match|Ваша пара/,
    )
    // the visible word is the item result line alone
    expect(resultLines(word)).toHaveLength(1)
    // the right items and the badges as before a check, the names as before
    const right = Array.from(form.querySelectorAll('ul'))[1]
    expect(right.querySelectorAll('svg, [aria-describedby]')).toHaveLength(0)
    expect(item('apple').querySelector('[aria-hidden]')?.textContent).toBe('1')
    // no mark is a tab stop: after the lists the only stop is "Answer again"
    const stops = Array.from(
      form.querySelectorAll<HTMLElement>(
        'a, button:not(:disabled), input, [tabindex="0"]',
      ),
    )
    expect(stops).toHaveLength(7)
    expect(stops[6].textContent).toBe(copy.studentLesson.restart.item.action)
  },
)

test.each([
  { ui: 'en' as const, copy: en },
  { ui: 'ru' as const, copy: ru },
])(
  '[web-item-matching/R6-S2] A wrong result marks each left item and gives the right pair under a wrong one ($ui)',
  async ({ ui, copy }) => {
    await setUiLanguage(ui)
    backend(
      {
        [`${LESSON}/answers`]: () =>
          Response.json([
            stored({
              answer: ['яблоко', null, 'собака'],
              marks: ['correct', 'wrong', 'wrong'],
              acceptedAnswers: [['яблоко'], ['собака'], ['дом']],
            }),
          ]),
      },
      three,
    )
    const { container } = open()
    await ready()
    const { correct, wrong } = copy.studentLesson.result
    const right = (text: string) =>
      copy.items.matching.result.rightAnswer.replace('{{answer}}', () => text)
    expect(marked()).toEqual([
      `apple: ${correct}`,
      `dog: ${wrong} ${right('собака')}`,
      `house: ${wrong} ${right('дом')}`,
    ])
    noResultList()
    expect(resultLines(wrong)).toHaveLength(1)
    // "dog" is unpaired: no badge
    expect(item('dog').textContent).toBe('dog')
    const form = container.querySelector('form')!
    expect(form.textContent).not.toMatch(
      /Your match|Ваша пара|Not paired|Без пары/,
    )
    // the right answer is content in a UI line
    const answer = within(form).getByText('собака', {
      selector: 'span[lang="en"]:not(button span)',
    })
    expect(answer.parentElement?.getAttribute('lang')).toBe(ui)
    expect(answer.closest('button')).toBeNull()
  },
)

test('[web-item-matching/R6-S2] Texts that look like markup stay literal on the buttons and in the right answers', async () => {
  const texts = ['<b>x</b>', '**a**', '$$a$$', '[l](u)']
  backend(
    {
      [`${LESSON}/answers`]: () =>
        Response.json([
          stored({
            answer: ['**a**', '<b>x</b>', '[l](u)', '$$a$$'],
            marks: ['wrong', 'wrong', 'wrong', 'wrong'],
            acceptedAnswers: texts.map((text) => [text]),
          }),
        ]),
    },
    { left: texts, right: texts },
  )
  const { container } = open()
  await screen.findAllByRole('button', { name: /pair 1$/ })
  await act(async () => {})
  const form = container.querySelector('form')!
  expect(marked()).toEqual(
    texts.map(
      (text) => `${text}: Not correct Right answer: ${text.toString()}`,
    ),
  )
  expect(form.querySelectorAll('b, strong, a, .katex, math')).toHaveLength(0)
})

test('[web-item-matching/R6-S3] A changed pair loses its mark, a restored one gets it back, and a new send replaces the result', async () => {
  const held = pending()
  let count = 0
  backend(
    {
      [`${LESSON}/answers`]: () => {
        count += 1
        return Response.json([
          count === 1
            ? stored({
                answer: ['яблоко', null, 'собака'],
                marks: ['correct', 'wrong', 'wrong'],
                acceptedAnswers: [['яблоко'], ['собака'], ['дом']],
              })
            : stored({
                result: 'wrong',
                answer: ['яблоко', 'дом', 'собака'],
                marks: ['correct', 'wrong', 'wrong'],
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
  const apple = 'apple: Correct'
  const dog = 'dog: Not correct Right answer: собака'
  const house = 'house: Not correct Right answer: дом'
  expect(marked()).toEqual([apple, dog, house])
  const previous = () => screen.queryByText(en.studentLesson.previousResult)
  const frameStatus = () =>
    container.querySelector('form > [role="status"]')!.textContent
  const live = frameStatus()

  // "house" is undone: it alone loses its mark, and leaves no space behind
  press('house')
  expect(marked()).toEqual([apple, dog])
  const entryOf = (name: string) => item(name).closest('li')!
  expect(entryOf('house').children).toHaveLength(1)
  expect(entryOf('house').className).toBe('')
  expect(previous()).not.toBeNull()
  // picking changes no mark
  press('dog')
  expect(marked()).toEqual([apple, dog])
  press('собака')
  expect(marked()).toEqual([apple])
  pair('house', 'дом')
  expect(marked()).toEqual([apple])

  // both undone, "house" back with "собака", "dog" unpaired: the marks are back
  press('dog')
  press('house')
  pair('house', 'собака')
  expect(marked()).toEqual([apple, dog, house])
  expect(previous()).toBeNull()
  expect(frameStatus()).toBe(live)
  expect(puts()).toHaveLength(0)
  expect(send().textContent).toBe('Check')
  expect((send() as HTMLButtonElement).disabled).toBe(false)

  pair('dog', 'дом')
  fireEvent.click(send())
  await waitFor(() => expect(puts()).toHaveLength(1))
  expect(body(puts()[0])).toEqual({ answer: ['яблоко', 'дом', 'собака'] })
  expect(
    container.querySelector('[aria-busy="true"] [tabindex]'),
  ).not.toBeNull()
  // "house" holds its checked match again, "dog" does not
  expect(marked()).toEqual([apple, house])

  held.finish(Response.json({ itemId: 'i2', result: 'wrong' }))
  await waitFor(() => expect(marked()).toEqual([apple, dog, house]))
  expect(container.querySelector('[aria-busy="true"]')).toBeNull()
  // the same result word is written again
  expect(frameStatus()).toBe('Not correct')
})

test('[web-item-matching/R6-S3] A mark that comes and goes remounts no button and keeps focus', () => {
  const viewOf = (
    answer: (string | null)[],
    checked?: MarkedViewProps<MatchingContent, (string | null)[]>['checked'],
  ) => (
    <View
      content={three}
      lang="en"
      answer={answer}
      onAnswer={vi.fn()}
      checked={checked}
    />
  )
  const checked = checkedData as NonNullable<
    MarkedViewProps<MatchingContent, (string | null)[]>['checked']
  >
  const view = render(viewOf(checkedData.answer))
  const house = item('house')
  house.focus()
  const sameFocused = () => {
    expect(item('house')).toBe(house)
    expect(document.activeElement).toBe(house)
  }

  view.rerender(viewOf(checkedData.answer, checked))
  expect(marked()).toHaveLength(3)
  sameFocused()

  // "house" is unpaired: its mark goes
  view.rerender(viewOf(['яблоко', 'дом', null], checked))
  expect(marked()).toHaveLength(2)
  sameFocused()

  // and paired again: its mark is back
  view.rerender(viewOf(checkedData.answer, checked))
  expect(marked()).toHaveLength(3)
  sameFocused()
})

test.each([
  { name: 'marks null', marks: null },
  { name: 'two marks', marks: ['correct', 'wrong'] },
  {
    name: 'four accepted lists',
    acceptedAnswers: [['a'], ['b'], ['c'], ['d']],
  },
  { name: 'two answers', answer: ['яблоко', 'дом'] },
  { name: 'marks not a list', marks: 'wrong' },
  { name: 'a mark that is a number', marks: ['correct', 5, 'wrong'] },
  {
    name: 'an accepted list that is a text',
    acceptedAnswers: [['a'], 'b', ['c']],
  },
  { name: 'a null answer', answer: null },
  { name: 'all null', answer: null, marks: null, acceptedAnswers: null },
])(
  '[web-item-matching/R6-S4] The View marks nothing and does not throw: $name',
  (broken) => {
    showView({ ...checkedData, ...broken })
    expect(items().length).toBe(6)
    expect(marked()).toEqual([])
    expect(document.body.textContent).not.toMatch(/Right answer/)
  },
)

test('[web-item-matching/R6-S4] The View marks aligned data, a stored null on its unpaired item, and no right answer for an empty accepted list', () => {
  showView({
    answer: ['яблоко', null, 'собака'],
    marks: ['correct', 'wrong', 'wrong'],
    acceptedAnswers: [['яблоко'], ['собака'], []],
  })
  expect(marked()).toEqual([
    'apple: Correct',
    'dog: Not correct Right answer: собака',
    'house: Not correct',
  ])
})

test('[web-item-matching/R6-S4] A stored element the View cannot show leaves its item unpaired with no mark', async () => {
  backend(
    {
      [`${LESSON}/answers`]: () =>
        Response.json([
          stored({ ...checkedData, answer: ['яблоко', 5, 'дом'] }),
        ]),
    },
    three,
  )
  open()
  await ready()
  expect(numberOf('dog')).toBeNull()
  await waitFor(() =>
    expect(marked()).toEqual([
      'apple: Correct',
      'house: Not correct Right answer: дом',
    ]),
  )
})

test('[web-item-matching/R6-S5] A reload shows the stored pairs with numbers in left order and the marks, and a pair made afterwards takes the lowest free number', async () => {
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
  expect(marked(first)).toEqual([
    'apple: Correct',
    'dog: Not correct Right answer: собака',
    'house: Correct',
    'tree: Correct',
  ])
  noResultList()
  // no call from the View, no unsaved marker, the regions say nothing about pairs
  expect(puts()).toHaveLength(0)
  expect(screen.queryByText(/unsaved/i)).toBeNull()
  expect(statuses().filter((text) => /pair/i.test(text ?? ''))).toEqual([])
  // the other item has no entry: every item unpaired, no mark, no result
  expect(marked(second)).toEqual([])
  expect(within(second as HTMLElement).queryByText('Not correct')).toBeNull()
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

test('[web-item-matching/R6-S5] With no stored answer every item is unpaired and unmarked; failing answers hold the items and Send', async () => {
  backend({}, content)
  open()
  await ready()
  expect(
    items()
      .slice(0, 4)
      .every((b) => !b.hasAttribute('aria-label')),
  ).toBe(true)
  noResultList()
  expect(marked()).toEqual([])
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
  expect(marked()).toEqual([])
})

test('[web-item-matching/R6-S6] A changed item shows the note, marks nothing and drops the pair that no longer exists, and Send finds it unpaired', async () => {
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
  open()
  await ready()
  const status = screen.getByText(note).closest('[role="status"]')!
  expect(status).not.toBeNull()
  // the note stands inside the result block, above the item result line
  const [line] = resultLines('Not correct')
  expect(
    status.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect([numberOf('apple'), numberOf('dog'), numberOf('house')]).toEqual([
    '1',
    null,
    '2',
  ])
  expect(item('dog').hasAttribute('aria-invalid')).toBe(false)
  // no rows and no mark, although the units line up
  noResultList()
  expect(marked()).toEqual([])

  fireEvent.click(send())
  await screen.findByText('Pair this item.')
  expect(puts()).toHaveLength(0)
  expect(item('dog').getAttribute('aria-invalid')).toBe('true')
  await waitForFocus(item('dog'))
  cleanup()

  // four pairs now
  const lined = {
    answer: ['яблоко', 'собака', 'дом'],
    itemChanged: true,
    marks: ['correct', 'correct', 'correct'],
    acceptedAnswers: [['яблоко'], ['собака'], ['дом']],
  }
  backend(
    { [`${LESSON}/answers`]: () => Response.json([stored(lined)]) },
    content,
  )
  open()
  await ready()
  expect(screen.getByText(note)).toBeTruthy()
  expect(resultLines('Not correct')).toHaveLength(1)
  noResultList()
  expect(marked()).toEqual([])
  cleanup()

  // two pairs now: they stay paired
  backend(
    { [`${LESSON}/answers`]: () => Response.json([stored(lined)]) },
    { left: ['apple', 'dog'], right: ['собака', 'яблоко'] },
  )
  open()
  await ready()
  expect(screen.getByText(note)).toBeTruthy()
  expect([numberOf('apple'), numberOf('dog')]).toEqual(['1', '2'])
  expect(resultLines('Not correct')).toHaveLength(1)
  noResultList()
  expect(marked()).toEqual([])
})

const storedChecked = (extra: Record<string, unknown> = {}) =>
  Response.json([stored({ ...checkedData, ...extra })])
const APPLE = 'apple: Correct'
const DOG = 'dog: Not correct Right answer: собака'
const HOUSE = 'house: Not correct Right answer: дом'

test('[web-item-matching/R6-S9] A left item with an error from the check shows no mark', async () => {
  backend({ [`${LESSON}/answers`]: () => storedChecked() }, three)
  open()
  await ready()
  press('dog')
  fireEvent.click(send())
  await screen.findByText('Pair this item.')
  expect(marked()).toEqual([APPLE, HOUSE])
  expect(item('dog').getAttribute('aria-invalid')).toBe('true')
  expect(item('dog').closest('li')!.textContent).not.toMatch(/Right answer/)
  await waitForFocus(item('dog'))
})

test('[web-item-matching/R6-S9] A left item with a 400 shows no mark, and gets it back when restored', async () => {
  backend(
    {
      [`${LESSON}/answers`]: () => storedChecked(),
      [PUT]: () =>
        problem(400, 'VALIDATION_FAILED', [
          { field: 'answer[1]', code: 'INVALID_FORMAT' },
        ]),
    },
    three,
  )
  open()
  await ready()
  fireEvent.click(send())
  await waitFor(() =>
    expect(item('dog').getAttribute('aria-invalid')).toBe('true'),
  )
  expect(marked()).toEqual([APPLE, HOUSE])
  press('dog')
  expect(item('dog').hasAttribute('aria-invalid')).toBe(false)
  expect(marked()).toEqual([APPLE, HOUSE])
  pair('dog', 'дом')
  expect(marked()).toEqual([APPLE, DOG, HOUSE])
})

test.each([
  { ui: 'en' as const, copy: en, lang: 'ru' },
  { ui: 'ru' as const, copy: ru, lang: 'en' },
])(
  '[web-item-matching/R6-S10] A marked left item has its name and a description, and the result is said once ($ui)',
  async ({ ui, copy, lang }) => {
    await setUiLanguage(ui)
    backend(
      {
        'student/courses': () =>
          Response.json([
            {
              id: '11',
              title: 'B1',
              instructionLanguage: ui,
              targetLanguage: lang,
            },
          ]),
        // "Check" sends the stored value again, so the save keeps its time.
        [`${LESSON}/answers`]: () =>
          storedChecked({ submittedAt: '2026-01-01T00:00:00Z' }),
      },
      three,
    )
    const { container } = open()
    await ready()
    const { correct, wrong } = copy.studentLesson.result
    const right = (text: string) =>
      copy.items.matching.result.rightAnswer.replace('{{answer}}', () => text)
    const pairName = (text: string, number: string) =>
      `${text}${copy.items.matching.view.pairSuffix.replace('{{number}}', number)}`
    const [apple, dog, house] = (
      [
        ['apple', '1'],
        ['dog', '2'],
        ['house', '3'],
      ] as const
    ).map(([text, number]) =>
      screen.getByRole('button', { name: pairName(text, number) }),
    )
    expect([apple, dog, house].map(descriptionOf)).toEqual([
      correct,
      `${wrong} ${right('собака')}`,
      `${wrong} ${right('дом')}`,
    ])
    const form = container.querySelector('form')!
    const rightList = form.querySelectorAll('ul')[1]
    expect(rightList.querySelectorAll('[aria-describedby]')).toHaveLength(0)
    const description = document.getElementById(
      apple.getAttribute('aria-describedby')!,
    )!
    expect(description.firstElementChild?.getAttribute('lang')).toBe(ui)
    const answer = within(form).getByText('собака', {
      selector: 'span:not(button span)',
    })
    expect(answer.getAttribute('lang')).toBe(lang)
    expect(answer.parentElement?.getAttribute('lang')).toBe(ui)
    expect(
      form.querySelectorAll('[aria-invalid], [role="alert"]'),
    ).toHaveLength(0)
    for (const icon of Array.from(form.querySelectorAll('li svg'))) {
      expect(icon.closest('[aria-hidden="true"]')).not.toBeNull()
    }
    // the only live regions are the View's and the frame's
    expect(form.querySelectorAll('[role="status"], [aria-live]')).toHaveLength(
      2,
    )

    const frameStatus = form.querySelector(':scope > [role="status"]')!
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
    send().focus()
    fireEvent.click(send())
    await waitFor(() => expect(frameStatus.textContent).toBe(wrong))
    await act(async () => {})
    observer.disconnect()
    expect(written).toEqual([wrong])
    expect(viewStatus.textContent).toBe('')
    await waitForFocus(send())
  },
)

test('[web-item-matching/R6-S11] A send in flight keeps the marks, also beside the banner of a 500', async () => {
  const held = pending()
  backend(
    {
      [`${LESSON}/answers`]: () => storedChecked(),
      [PUT]: () => held.promise as unknown as Response,
    },
    three,
  )
  open()
  await ready()
  fireEvent.click(send())
  await waitFor(() => expect(items().every((b) => b.disabled)).toBe(true))
  expect(marked()).toEqual([APPLE, DOG, HOUSE])
  held.finish(problem(500, 'INTERNAL_ERROR'))
  await screen.findByText(en.studentLesson.sendFailed)
  expect(marked()).toEqual([APPLE, DOG, HOUSE])
})

test('[web-item-matching/R6-S11] A locked item keeps the marks', async () => {
  backend(
    { [`${LESSON}/answers`]: () => storedChecked({ locked: true }) },
    three,
  )
  open()
  await ready()
  expect(items().every((b) => b.disabled)).toBe(true)
  expect(marked()).toEqual([APPLE, DOG, HOUSE])
})

test('[web-item-matching/R6-S11] A disabled View, as after the end of a live session, keeps the marks', () => {
  showView(checkedData, true)
  expect(items().every((b) => b.disabled)).toBe(true)
  expect(marked()).toEqual([APPLE, DOG, HOUSE])
})

test('[web-item-matching/R6-S12] A held-back result marks nothing', async () => {
  backend(
    {
      [`${LESSON}/answers`]: () =>
        storedChecked({ marks: null, acceptedAnswers: null }),
    },
    three,
  )
  open()
  await ready()
  expect(resultLines('Not correct')).toHaveLength(1)
  expect(marked()).toEqual([])
  expect(document.body.textContent).not.toMatch(/Right answer/)
})

test('[web-item-matching/R6-S12] A partial result marks nothing, and Try again brings the marks', async () => {
  let reads = 0
  backend(
    {
      [`${LESSON}/answers`]: () => {
        reads += 1
        return reads === 2 ? problem(500, 'INTERNAL_ERROR') : storedChecked()
      },
    },
    three,
  )
  open()
  await ready()
  expect(marked()).toEqual([APPLE, DOG, HOUSE])
  fireEvent.click(send())
  await screen.findByText(en.studentLesson.resultLoadFailed)
  expect(marked()).toEqual([])
  expect(document.body.textContent).not.toMatch(/Right answer/)
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  await waitFor(() => expect(marked()).toEqual([APPLE, DOG, HOUSE]))
})

test('[web-item-matching/R6-S12] A removed and a restarted answer mark nothing', async () => {
  let reads = 0
  backend(
    {
      [`${LESSON}/answers`]: () => {
        reads += 1
        return reads === 1 ? storedChecked() : Response.json([])
      },
    },
    three,
  )
  open()
  await ready()
  expect(marked()).toEqual([APPLE, DOG, HOUSE])
  fireEvent.click(send())
  await waitFor(() => expect(resultLines('Not correct')).toHaveLength(0))
  expect(marked()).toEqual([])
  cleanup()

  backend(
    {
      [`${LESSON}/answers`]: () => storedChecked(),
      [PUT]: () => new Response(null, { status: 204 }),
    },
    three,
  )
  open()
  await ready()
  expect(marked()).toEqual([APPLE, DOG, HOUSE])
  fireEvent.click(screen.getByRole('button', { name: /^Answer again/ }))
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Answer again',
    }),
  )
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(marked()).toEqual([])
  expect(resultLines('Not correct')).toHaveLength(0)
})

test('[web-item-matching/R6-S14] The previews and the teacher results page mark no item', () => {
  const payload = {
    pairs: three.left.map((left, at) => ({
      left,
      right: ['яблоко', 'собака', 'дом'][at],
    })),
  }
  const preview = render(
    <ItemTypesContext value={ITEM_TYPES}>
      <LessonItemView
        itemId="i2"
        type="matching"
        title={null}
        lang="en"
        source={{ payload }}
      />
    </ItemTypesContext>,
  )
  expect(items()).toHaveLength(6)
  expect(marked()).toEqual([])
  expect(preview.container.textContent).not.toMatch(/Correct|Right answer/)
  cleanup()

  render(
    <ItemTypesContext value={ITEM_TYPES}>
      <AnswerResultItem
        type="matching"
        title={null}
        payload={payload}
        result="wrong"
        lang="en"
        {...checkedData}
      />
    </ItemTypesContext>,
  )
  expect(screen.queryAllByRole('button')).toHaveLength(0)
  expect(
    within(screen.getByRole('list', { name: 'Result per pair' })).getAllByRole(
      'listitem',
    ),
  ).toHaveLength(3)
})
